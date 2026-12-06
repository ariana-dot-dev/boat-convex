/// <reference types="vite/client" />
// Offline checks for the paths that real boat cannot produce on demand (no machine, a cancelled create).
// Everything else is proven against real sandboxes by scripts/e2e.mjs.
import { createHmac } from "node:crypto";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api.js";
import schema from "./schema.js";

const modules = import.meta.glob("./**/*.ts");
const owner = { ownerId: "user-1", key: "main" };
const ID = "bx_23456789";

type Call = { method: string; path: string; headers: Record<string, string>; body: any };
/** What the fake boat does next. */
let mode: { busy?: boolean; cancel?: "reported" | "missed"; state?: string } = {};

/** A fake boat with one sandbox, provisioning on its first GET and idle after. */
function fakeBoat() {
  const calls: Call[] = [];
  let gets = 0;
  const sandbox = (state: string) => ({ id: ID, name: "main", state, labels: { run: "1" }, health: "ok", type: "small" });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const notFound = () => json({ ok: false, code: "not_found", message: "Sandbox not found" }, 404);
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit) => {
    const url = new URL(input);
    if (!url.href.startsWith("https://boat.dev/api/v1/")) return new Response("<h1>Not Found</h1>", { status: 404 });
    const path = url.pathname.replace("/api/v1", "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method ?? "GET", path, headers: init.headers as Record<string, string>, body });
    if (body?.failFast && mode.busy) return json({ error: "no_ready_machine", message: "No small machine is ready" }, 503);
    if (init.method === "POST" && path === "/sandboxes") return json({ ok: true, sandbox: sandbox("provisioning") }, 202);
    if (init.method === "GET" && path === `/sandboxes/${ID}`) {
      gets++;
      if (mode.cancel === "reported" && gets === 1) return json({ ok: true, sandbox: { id: ID, state: "cancelled", error: "No machine available" } });
      if (mode.cancel) return notFound();
      return json({ ok: true, sandbox: sandbox(mode.state ?? (gets > 1 ? "idle" : "provisioning")) });
    }
    if (init.method === "DELETE") return mode.cancel ? notFound() : json({ ok: true }, 202);
    return notFound();
  });
  return calls;
}

describe("boat component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("BOAT_API_KEY", "boat_test");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    mode = {};
  });

  test("create is one POST per key, sends the options, and the poll settles the record", async () => {
    const calls = fakeBoat();
    const t = convexTest(schema, modules);
    const options = { name: "main", labels: { run: "1" }, network: { mode: "deny" as const } };
    expect(await t.action(api.lifecycle.create, { ...owner, options })).toMatchObject({ sandboxId: ID, state: "provisioning" });
    await t.action(api.lifecycle.create, { ...owner, options });
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual(options);
    expect(posts[0].headers["Idempotency-Key"]).toMatch(/[0-9a-f-]{36}/);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const record = await t.query(api.sandboxes.get, owner);
    expect(record).toMatchObject({ state: "idle", sandbox: { labels: { run: "1" }, type: "small" } });
    expect(record).not.toHaveProperty("token");
    expect(await t.query(api.sandboxes.list, { ownerId: owner.ownerId, labels: { run: "2" } })).toHaveLength(0);
  });

  test("failFast 503 carries status and code, creates nothing, and a retry reuses the idempotency key", async () => {
    const calls = fakeBoat();
    const t = convexTest(schema, modules);
    mode.busy = true;
    const options = { failFast: true };
    await expect(t.action(api.lifecycle.create, { ...owner, options })).rejects.toMatchObject({
      data: { boat: true, status: 503, code: "no_ready_machine" },
    });
    expect(await t.query(api.sandboxes.get, owner)).toMatchObject({ state: "creating", lastError: expect.stringMatching(/503 no_ready_machine/) });
    mode.busy = false;
    expect(await t.action(api.lifecycle.create, { ...owner, options })).toMatchObject({ sandboxId: ID });
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts[1].headers["Idempotency-Key"]).toBe(posts[0].headers["Idempotency-Key"]);
  });

  test.each(["reported", "missed"] as const)("a create that boat cancels (%s) ends cancelled and the poll stops", async (how) => {
    const calls = fakeBoat();
    const t = convexTest(schema, modules);
    mode.cancel = how;
    await t.action(api.lifecycle.create, owner);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(api.sandboxes.get, owner)).toMatchObject({
      state: "cancelled",
      lastError: how === "reported" ? "No machine available" : expect.stringMatching(/404 not_found/),
    });
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(1);
    // A retry and any other call do not ask boat about a sandbox that it removed.
    expect(await t.action(api.lifecycle.create, owner)).toMatchObject({ state: "cancelled" });
    await expect(t.action(api.exec.exec, { ...owner, command: "id" })).rejects.toThrow(/is cancelled/);
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(1);
    await t.action(api.lifecycle.destroy, owner);
    expect(await t.query(api.sandboxes.get, owner)).toBeNull();
  });

  test("a 404 that is not boat's, such as a wrong BOAT_API_URL, ends nothing", async () => {
    fakeBoat();
    const t = convexTest(schema, modules);
    await t.action(api.lifecycle.create, owner);
    vi.stubEnv("BOAT_API_URL", "https://boat.dev/api");
    await expect(t.action(api.lifecycle.refresh, owner)).rejects.toMatchObject({ data: { status: 404, code: "boat_api_error" } });
    await expect(t.action(api.lifecycle.destroy, owner)).rejects.toThrow();
    expect(await t.query(api.sandboxes.get, owner)).toMatchObject({ state: "provisioning" });
  });

  test("destroy confirms the exact id and forgets the record", async () => {
    const calls = fakeBoat();
    const t = convexTest(schema, modules);
    await t.action(api.lifecycle.create, owner);
    await t.action(api.lifecycle.destroy, owner);
    expect(calls.find((c) => c.method === "DELETE")!.headers["X-Ascii-Confirm-Delete"]).toBe(ID);
    expect(await t.query(api.sandboxes.get, owner)).toBeNull();
  });

  test("the webhook checks the signature, then reads the sandbox again from boat", async () => {
    fakeBoat();
    vi.stubEnv("BOAT_WEBHOOK_SECRET", "whsec_old, whsec_new");
    const t = convexTest(schema, modules);
    await t.action(api.lifecycle.create, owner);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    mode.state = "archived"; // the sandbox stopped by itself: no call told the component
    const send = (secret: string, timestamp = Math.floor(Date.now() / 1000)) => {
      const body = JSON.stringify({ id: "evt_1", type: "sandbox.archived", data: { sandbox: { id: ID } } });
      const signature = createHmac("sha256", secret).update(`evt_1.${timestamp}.${body}`).digest("hex");
      return t.fetch("/webhook", {
        method: "POST",
        body,
        headers: { "x-ascii-delivery": "evt_1", "x-ascii-timestamp": String(timestamp), "x-ascii-signature": `v1=${signature}` },
      });
    };
    expect((await send("whsec_wrong")).status).toBe(401);
    expect((await send("whsec_new", 1_000)).status).toBe(401);
    expect(await t.query(api.sandboxes.get, owner)).toMatchObject({ state: "idle" });
    expect((await send("whsec_new")).status).toBe(204);
    expect(await t.query(api.sandboxes.get, owner)).toMatchObject({ state: "archived" });
  });
});
