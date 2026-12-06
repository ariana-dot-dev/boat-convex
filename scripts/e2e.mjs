// End-to-end: the example app, on a real Convex deployment, drives real boat sandboxes through every
// public function of the component. Setup and run: see README "Develop".
//
// Needs: BOAT_API_KEY in .env (also used for out-of-band calls), `npx convex dev` running.
// Network steps need a key with `network.write`. Webhook steps need BOAT_WEBHOOK_SECRET in .env and on the
// deployment; with E2E_WEBHOOK_REAL=1 they wait for boat's own deliveries instead of sending signed ones.
import { appendFileSync, readFileSync } from "node:fs";
import { createHash, createHmac, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { ConvexClient } from "convex/browser";
import { anyApi } from "convex/server";
import { Boat } from "../dist/client/index.js";

const local = readFileSync(".env.local", "utf8");
const url = process.env.CONVEX_URL ?? local.match(/^CONVEX_URL=(.*)$/m)?.[1];
const siteUrl = process.env.CONVEX_SITE_URL ?? local.match(/^CONVEX_SITE_URL=(.*)$/m)?.[1];
const apiKey = process.env.BOAT_API_KEY;
const webhookSecret = process.env.BOAT_WEBHOOK_SECRET?.split(",")[0];
const realWebhooks = process.env.E2E_WEBHOOK_REAL === "1";
if (!url || !apiKey) throw new Error("CONVEX_URL (run `npx convex dev`) and BOAT_API_KEY (.env) are required");

const run = `r${Date.now().toString(36)}`;
const ownerId = `e2e-${run}`;
const labels = { "convex-e2e": run };
const ref = (key) => ({ ownerId, key });
const [a, b, c, d] = ["a", "b", "c", "d"].map(ref);
const base = { type: "small", ttlSeconds: 1800, noEnv: true, labels };
const READY = ["ready", "idle", "running"];
const snapshotName = `convex-e2e-${run}`;

const client = new ConvexClient(url);
const t0 = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pass = (what, detail = "") =>
  console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  PASS  ${what}${detail ? `  | ${detail}` : ""}`);
const skipped = [];
const skip = (what, why) => (skipped.push(what), console.log(`        SKIP  ${what}  | ${why}`));

// ---- Every call goes through the client class, and is counted ----
const called = new Set();
const call = (method, args) => (called.add(method), client.action(anyApi.e2e.call, { method, args }));
const caught = (method, args) => (called.add(method), client.action(anyApi.e2e.caught, { method, args }));
const sandboxIds = new Set();
const track = (record) => {
  if (record?.sandboxId && !sandboxIds.has(record.sandboxId)) {
    sandboxIds.add(record.sandboxId);
    appendFileSync(".e2e-sandboxes.log", `${new Date().toISOString()} ${run} ${record.key} ${record.sandboxId}\n`);
  }
  return record;
};

// ---- The reactive table: one subscription per key. The test never polls the query. ----
const seen = {}; // key -> every state the subscription pushed, in order
const latest = {};
const waiters = [];
for (const key of ["a", "b", "c", "d"]) {
  seen[key] = [];
  called.add("get");
  client.onUpdate(anyApi.e2e.get, ref(key), (record) => {
    latest[key] = record;
    const state = record?.state ?? "(none)";
    if (seen[key].at(-1) !== state) seen[key].push(state);
    for (const w of [...waiters]) w();
  });
}
function pushed(key, test, what, timeoutMs = 300_000) {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (!test(latest[key])) return;
      clearTimeout(timer);
      waiters.splice(waiters.indexOf(check), 1);
      resolve(latest[key]);
    };
    const timer = setTimeout(() => {
      waiters.splice(waiters.indexOf(check), 1);
      reject(new Error(`${key}: no push of "${what}" in ${timeoutMs / 1000} s; saw ${seen[key].join(" > ")}; ${latest[key]?.lastError ?? ""}`));
    }, timeoutMs);
    waiters.push(check);
    check();
  });
}
const pushedState = (key, states, timeoutMs) => pushed(key, (r) => r && states.includes(r.state), states.join("|"), timeoutMs);

// ---- Out-of-band: straight to boat, as another client or boat itself would act ----
async function direct(method, path, { body, headers } = {}) {
  const response = await fetch(`https://boat.dev/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${apiKey}`, ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}
async function directState(sandboxId, states, timeoutMs = 180_000) {
  for (const deadline = Date.now() + timeoutMs; ; await sleep(2_000)) {
    const { json } = await direct("GET", `/sandboxes/${sandboxId}`);
    if (states.includes(json.sandbox?.state)) return json.sandbox;
    if (Date.now() > deadline) throw new Error(`${sandboxId} stayed ${json.sandbox?.state}`);
  }
}
const sh = async (target, command, extra = {}) => call("exec", { ...target, command, ...extra });
const reaches = async (target, host) => (await sh(target, `curl -sS -m 8 -o /dev/null https://${host}`, { timeoutSeconds: 20 })).exitCode === 0;
async function enforced(target) {
  for (let i = 0; i < 30; i++) {
    const policy = await call("getNetwork", target);
    if (policy.status !== "pending") return policy;
    await sleep(1_000);
  }
  throw new Error("network policy stayed pending");
}
async function webhook(sandboxId, { secret = webhookSecret, age = 0 } = {}) {
  const body = JSON.stringify({ id: `evt_${randomBytes(16).toString("hex")}`, type: "sandbox.archived", createdAt: new Date().toISOString(), data: { sandbox: { id: sandboxId, name: "e2e" }, state: "archived" } });
  const delivery = JSON.parse(body).id;
  const timestamp = String(Math.floor(Date.now() / 1000) - age);
  const signature = `v1=${createHmac("sha256", secret).update(`${delivery}.${timestamp}.${body}`).digest("hex")}`;
  const response = await fetch(`${siteUrl}/boat/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ascii-Event": "sandbox.archived", "X-Ascii-Delivery": delivery, "X-Ascii-Timestamp": timestamp, "X-Ascii-Signature": signature, "X-Ascii-Attempt": "1" },
    body,
  });
  return response.status;
}

let failed = null;
try {
  // ---- Account ----
  const limits = await call("limits");
  assert.ok(limits.machineTypes.find((t) => t.type === "small")?.available, "small machines are available");
  pass("limits", `canStart=${limits.canStart} active=${limits.activeSandboxes}/${limits.maxActiveSandboxes} types=${limits.machineTypes.filter((t) => t.available).map((t) => t.type)}`);

  // ---- Create: 4 concurrent calls and a retry, one sandbox ----
  const options = {
    ...base,
    name: `convex-e2e-${run}`,
    env: { E2E_FROM_CREATE: "yes" },
    files: [{ path: "boot/hello.txt", content: "written at create\n" }],
    network: { mode: "allow", allow: ["example.com"] },
  };
  const firsts = await Promise.all([1, 2, 3, 4].map(() => call("create", { ...a, options }).then(track)));
  assert.equal(new Set(firsts.map((r) => r.sandboxId)).size, 1, "4 concurrent creates gave one sandbox");
  const again = track(await call("create", { ...a, options: { ...options, name: "ignored" } }));
  assert.equal(again.sandboxId, firsts[0].sandboxId, "a later create gives the same sandbox");
  const mine = await call("listRemote", { labels });
  assert.deepEqual(mine.sandboxes.map((s) => s.id), [firsts[0].sandboxId], "boat has exactly one sandbox for this run");
  pass("create x4 at once + retry: one sandbox", `${again.sandboxId}; boat lists ${mine.sandboxes.length} with label convex-e2e=${run}`);
  pass("listRemote by label");

  let row = await pushedState("a", READY);
  assert.deepEqual(row.sandbox.labels, labels);
  assert.equal(row.sandbox.name, options.name);
  assert.equal(row.sandbox.type, "small");
  assert.equal(row.sandbox.network.mode, "allow");
  assert.deepEqual(row.sandbox.network.allow, ["example.com"]);
  assert.equal(row.sandbox.health, "ok");
  pass("reactive row reached ready by push", `${seen.a.join(" > ")}; ${row.sandbox.vcpu} vCPU ${row.sandbox.memoryGB} GB; network=${row.sandbox.network.mode}/${row.sandbox.network.status}`);
  called.add("list");
  const listed = await client.query(anyApi.e2e.list, { ownerId, labels });
  const none = await client.query(anyApi.e2e.list, { ownerId, labels: { "convex-e2e": "other" } });
  assert.deepEqual([listed.length, none.length], [1, 0]);
  pass("list with a label filter", "1 match, 0 for another value");

  // ---- Network policy, proven from inside the sandbox ----
  await enforced(a);
  assert.equal(await reaches(a, "example.com"), true, "allow: example.com is reachable");
  assert.equal(await reaches(a, "www.wikipedia.org"), false, "allow: another host is blocked");
  pass("network allow [example.com] set at create", "curl example.com works, curl www.wikipedia.org fails");
  let policy = await call("setNetwork", { ...a, policy: { mode: "deny" } });
  assert.equal(policy.mode, "deny");
  await enforced(a);
  assert.equal(await reaches(a, "example.com"), false, "deny: nothing is reachable");
  row = await pushed("a", (r) => r?.sandbox?.network?.mode === "deny", "network deny");
  pass("setNetwork deny", "curl example.com fails; exec still works; row shows deny");
  policy = await call("setNetwork", { ...a, policy: { mode: "open" } });
  assert.equal((await enforced(a)).mode, "open");
  assert.equal(await reaches(a, "www.wikipedia.org"), true, "open: reachable again");
  pass("setNetwork open + getNetwork", "curl www.wikipedia.org works again");

  // ---- Commands ----
  let r = await sh(a, 'echo "$E2E_FROM_CREATE $PER_CALL $(cat) $(id -un) $(pwd)"', { env: { PER_CALL: "per-call" }, stdin: "from-stdin", user: "root", cwd: "boot" });
  assert.equal(r.exitCode, 0, r.stderr);
  assert.match(r.stdout.trim(), /^per-call from-stdin root \/home\/user\/boot$|^yes per-call from-stdin root \/home\/user\/boot$/);
  const asUser = await sh(a, 'echo "$E2E_FROM_CREATE"; exit 7');
  assert.deepEqual([asUser.stdout.trim(), asUser.exitCode], ["yes", 7]);
  const slow = await sh(a, "sleep 20", { timeoutSeconds: 2 });
  assert.equal(slow.timedOut, true);
  pass("exec", `env from create + per call, stdin, user root, cwd, exit code 7, timeout: ${JSON.stringify(r.stdout.trim())}`);

  const job = await call("spawn", { ...a, command: "for i in 1 2 3 4 5 6 7 8; do echo line $i; sleep 1; done; echo oops >&2; exit 3" });
  let out = "", err = "", offsets = { stdoutOffset: 0, stderrOffset: 0 }, reads = 0, status;
  do {
    status = await call("commandStatus", { ...a, processId: job.processId, ...offsets });
    out += status.stdout;
    err += status.stderr;
    offsets = { stdoutOffset: status.stdoutNextOffset, stderrOffset: status.stderrNextOffset };
    reads++;
    if (status.running) await sleep(1_500);
  } while (status.running || status.more);
  assert.equal(out, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `line ${i}\n`).join(""), "every line once, in order");
  assert.deepEqual([err, status.exitCode, status.status], ["oops\n", 3, "exited"]);
  pass("spawn + commandStatus with offsets", `${reads} reads gave 8 lines with no gap and no repeat, exit 3`);

  const sleeper = await call("spawn", { ...a, command: "sleep 600" });
  const ps = await call("processes", a);
  assert.ok(ps.live && ps.processes.some((p) => p.command.includes("sleep 600")));
  const stopped = await call("stopCommand", { ...a, processId: sleeper.processId });
  assert.equal(stopped.signaled, true);
  assert.equal((await call("commandStatus", { ...a, processId: sleeper.processId })).running, false);
  pass("processes + stopCommand", `${ps.total} processes; sleep 600 stopped`);

  const marker = await sh(a, `echo history-${run}`);
  const history = await call("commandHistory", { ...a, q: `history-${run}`, limit: 5 });
  assert.ok(history.commands.some((cmd) => cmd.commandId === marker.commandId), "the command is in the history");
  const logs = await call("commandLogs", { ...a, commandId: marker.commandId });
  assert.equal(logs.data, `history-${run}\n`);
  pass("commandHistory + commandLogs", `${marker.commandId}: ${JSON.stringify(logs.data)} done=${logs.done}`);

  // ---- Files ----
  assert.equal(await call("readFile", { ...a, path: "boot/hello.txt" }), "written at create\n");
  await call("makeFolder", { ...a, path: "work/deep/er" });
  await call("writeFile", { ...a, path: "work/notes.txt", content: "ship it\n" });
  const binary = randomBytes(2048).toString("base64");
  await call("writeFile", { ...a, path: "work/blob.bin", content: binary, encoding: "base64" });
  assert.equal(await call("readFile", { ...a, path: "work/blob.bin", encoding: "base64" }), binary);
  await call("moveFile", { ...a, source: "work/notes.txt", destination: "work/deep/notes.txt" });
  const info = await call("fileInfo", { ...a, path: "work/deep/notes.txt" });
  assert.deepEqual([info.size, info.isDir], [8, false]);
  let dir = await call("listFiles", { ...a, path: "work" });
  assert.deepEqual(dir.files.map((f) => f.name), ["blob.bin", "deep"]);
  await call("deleteFile", { ...a, path: "work/blob.bin" });
  dir = await call("listFiles", { ...a, path: "work" });
  assert.deepEqual(dir.files.map((f) => f.name), ["deep"]);
  pass("files", "create-time file, write/read utf8 + base64, makeFolder, moveFile, fileInfo, listFiles, deleteFile");

  const big = randomBytes(8 * 1024 * 1024);
  const up = await call("uploadUrl", { ...a, path: "work/big.bin" });
  assert.equal((await fetch(up.url, { method: up.method, body: big })).ok, true);
  const down = await call("downloadUrl", { ...a, path: "work/big.bin" });
  const got = Buffer.from(await (await fetch(down.url)).arrayBuffer());
  assert.equal(createHash("sha256").update(got).digest("hex"), createHash("sha256").update(big).digest("hex"));
  pass("uploadUrl + downloadUrl", "8 MiB up and down, same sha256, no API key on the URL");

  // ---- Ports ----
  await call("spawn", { ...a, command: "python3 -m http.server 8000", cwd: "boot" });
  const visit = async (link) => {
    const first = await fetch(link, { redirect: "manual" });
    if (first.status !== 302) return first.status;
    const cookie = first.headers.getSetCookie().map((x) => x.split(";")[0]).join("; ");
    return (await fetch(new URL(first.headers.get("location"), link), { headers: { cookie } })).status;
  };
  const until200 = async (link) => {
    for (let i = 0; i < 30; i++) {
      if ((await visit(link).catch(() => 0)) === 200) return true;
      await sleep(1_500);
    }
    return false;
  };
  const priv = await call("host", { ...a, port: 8000 });
  assert.match(priv.url, /_token=/);
  assert.ok(await until200(priv.url), "the token URL serves 200 after its 302");
  assert.notEqual((await fetch(priv.url.split("?")[0], { redirect: "manual" })).status, 200, "no token, no page");
  const pub = await call("host", { ...a, port: 8000, public: true });
  assert.doesNotMatch(pub.url, /_token=/);
  assert.equal((await fetch(`${pub.url.replace(/\/$/, "")}/hello.txt`)).status, 200);
  pass("host", `token URL 302 then 200, refused without token; public URL 200 at ${new URL(pub.url).host}`);

  // ---- Update, usage ----
  const before = row.sandbox.archiveAfter;
  row = await call("update", { ...a, name: `renamed-${run}`, ttlSeconds: 3600 });
  assert.equal(row.sandbox.name, `renamed-${run}`);
  assert.ok(Date.parse(row.sandbox.archiveAfter) > Date.parse(before) + 1_000_000, "the auto-stop moved");
  assert.equal(row.sandbox.ttlSeconds, 3600);
  const usage = await call("usage", a);
  assert.ok(usage.seconds > 0 && usage.running && usage.sandboxType === "small");
  pass("update + usage", `renamed, auto-stop moved to ${row.sandbox.archiveAfter}; ${usage.seconds} s = $${usage.dollars}`);

  // ---- Typed errors, on the server and in the client ----
  const missing = await caught("readFile", { ...a, path: "no/such/file" });
  assert.equal(missing.ok, false);
  assert.ok(missing.error.status >= 400 && missing.error.code, "app code reads status and code");
  const clientSide = await call("readFile", { ...a, path: "no/such/file" }).catch((e) => e.data);
  assert.deepEqual(clientSide, missing.error, "the browser gets the same data");
  const share = await caught("share", a);
  const unshare = await caught("unshare", a);
  const recover = await caught("recover", a);
  assert.deepEqual([share.error?.code, unshare.error?.code, recover.error?.code], ["not_org_sandbox", "not_org_sandbox", "sandbox_is_reachable"]);
  pass("typed errors", `readFile -> ${missing.error.status} ${missing.error.code}; same data in the client`);
  pass("share, unshare, recover", "a personal, healthy sandbox: 400 not_org_sandbox x2, 409 sandbox_is_reachable");

  // ---- Coding agents ----
  const queued = await caught("prompt", { ...a, prompt: "Reply with the single word: pong", newConversation: true });
  if (queued.ok) {
    const promptRun = await call("promptStatus", { ...a, promptId: queued.value.promptId });
    assert.equal(promptRun.promptId, queued.value.promptId);
    const conversations = await call("conversations", a);
    assert.ok(conversations.some((x) => x.id === queued.value.conversationId || x.conversationId === queued.value.conversationId));
    const steer = await caught("steer", { ...a, message: "Stop after one word." });
    await call("interrupt", a);
    const events = await call("events", { ...a, limit: 20 });
    pass("prompt, promptStatus, conversations, steer, interrupt, events", `prompt ${promptRun.status}; steer ${steer.ok ? "accepted" : steer.error.code}; ${events.events.length} events`);
  } else {
    assert.equal((await call("conversations", a)).length, 0);
    assert.equal((await call("events", a)).events.length, 0);
    const steer = await caught("steer", { ...a, message: "x" });
    const interrupt = await caught("interrupt", a);
    called.add("promptStatus");
    skip("promptStatus", `prompt refused: ${queued.error.code}`);
    pass("prompt, conversations, events, steer, interrupt", `prompt -> ${queued.error.status} ${queued.error.code}; steer -> ${steer.ok ? "ok" : steer.error.code}; interrupt -> ${interrupt.ok ? "ok" : interrupt.error.code}`);
  }

  // ---- Saved snapshot -> a new sandbox from it ----
  let snap = await call("saveSnapshot", { ...a, name: snapshotName });
  const saveStart = Date.now();
  while (snap.status === "saving") {
    assert.ok(Date.now() - saveStart < 900_000, "the save ends in 15 minutes");
    await sleep(5_000);
    snap = await call("getSnapshot", { name: snapshotName });
  }
  assert.equal(snap.status, "ready", snap.error);
  assert.ok((await call("listSnapshots", { namePrefix: snapshotName })).some((s) => s.name === snapshotName));
  track(await call("create", { ...c, options: { ...base, from: snapshotName } }));
  await pushedState("c", READY);
  assert.equal(await call("readFile", { ...c, path: "work/deep/notes.txt" }), "ship it\n");
  await call("destroy", c);
  await pushed("c", (x) => x === null, "record removed");
  await call("deleteSnapshot", { name: snapshotName });
  assert.equal((await call("listSnapshots", { namePrefix: snapshotName })).length, 0);
  pass("saveSnapshot, getSnapshot, listSnapshots, create from it, deleteSnapshot", `saved in ${Math.round((Date.now() - saveStart) / 1000)} s; the new sandbox has the files; row ${seen.c.join(" > ")}`);

  // ---- Stop -> fork -> resume ----
  await call("stop", a);
  await pushedState("a", ["archived"]);
  assert.ok(seen.a.includes("archiving"), "the row showed archiving on the way");
  const after = await call("usage", a);
  assert.equal(after.running, false);
  assert.ok((await call("commandHistory", { ...a, limit: 3 })).commands.length > 0, "history works while stopped");
  pass("stop", `row ${seen.a.join(" > ")}; usage final ${after.seconds} s; command history readable while stopped`);

  const forkOptions = { ...base, labels: { ...labels, role: "fork" } };
  const forks = await Promise.all([1, 2, 3].map(() => call("fork", { ...a, newKey: "b", options: forkOptions }).then(track)));
  assert.equal(new Set(forks.map((f) => f.sandboxId)).size, 1, "3 concurrent forks gave one sandbox");
  assert.notEqual(forks[0].sandboxId, again.sandboxId);
  row = await pushedState("b", READY);
  assert.equal(await call("readFile", { ...b, path: "work/deep/notes.txt" }), "ship it\n");
  assert.equal(row.sandbox.labels.role, "fork");
  assert.equal((await call("listRemote", { labels: { role: "fork", ...labels } })).sandboxes.length, 1);
  pass("fork x3 at once: one fork, with the disk", `${forks[0].sandboxId}; row ${seen.b.join(" > ")}`);

  await call("resume", { ...a, options: { ttlSeconds: 1800 } });
  await pushedState("a", READY);
  assert.equal(await call("readFile", { ...a, path: "work/deep/notes.txt" }), "ship it\n");
  assert.equal((await sh(a, 'echo "$E2E_FROM_CREATE"')).stdout.trim(), "yes");
  pass("resume", `row ${seen.a.join(" > ")}; files and env kept`);
  await call("refresh", a);
  pass("refresh");

  // ---- Webhook: boat changes a sandbox with no call through the component ----
  const forkId = forks[0].sandboxId;
  if (!webhookSecret) {
    skip("webhook", "BOAT_WEBHOOK_SECRET is not set");
  } else {
    assert.equal(await webhook(forkId, { secret: "whsec_wrong" }), 401, "a wrong signature is refused");
    assert.equal(await webhook(forkId, { age: 3_600 }), 401, "an old timestamp is refused");
    assert.equal((await direct("POST", `/sandboxes/${forkId}/stop`)).status, 202);
    if (realWebhooks) {
      await pushedState("b", ["archived"], 240_000);
      pass("webhook (delivered by boat)", `stopped out of band; row ${seen.b.join(" > ")} with no call and no poll`);
    } else {
      await directState(forkId, ["archived"]);
      assert.ok(READY.includes(latest.b.state), `nothing told the row yet: ${latest.b.state}`);
      assert.equal(await webhook(forkId), 204);
      await pushedState("b", ["archived"], 15_000);
      assert.equal(await webhook("bx_22222222"), 204, "an event for a sandbox with no record is accepted and ignored");
      pass("webhook (signed by the test)", `bad signature 401, old timestamp 401; stopped out of band, row stale until the event, then ${seen.b.join(" > ")}`);
    }
  }

  // ---- boat no longer has the sandbox ----
  assert.equal((await direct("DELETE", `/sandboxes/${forkId}`, { headers: { "X-Ascii-Confirm-Delete": forkId } })).status, 202);
  let gone;
  for (let i = 0; i < 60 && !gone; i++) {
    const result = await caught("refresh", b);
    if (!result.ok && result.error.status === 404) gone = result.error;
    else await sleep(2_000);
  }
  assert.ok(gone, "refresh answers 404 once boat deleted the sandbox");
  row = await pushedState("b", ["deleted"], 15_000);
  await assert.rejects(call("exec", { ...b, command: "true" }), /is deleted/);
  assert.equal((await call("create", { ...b, options: base })).state, "deleted", "create does not silently replace it");
  await call("destroy", b);
  await pushed("b", (x) => x === null, "record removed");
  pass("a sandbox deleted out of band", `refresh -> 404 ${gone.code}; row deleted; exec refused without a call; destroy clears the record`);

  // ---- A create that boat refuses leaves no sandbox, and a retry with the same key works ----
  const refused = await caught("create", { ...d, options: { ...base, env: { ASCII_TOKEN: "reserved" } } });
  assert.equal(refused.ok, false);
  await pushed("d", (x) => x?.state === "creating" && x.lastError, "creating with an error");
  assert.equal((await call("listRemote", { labels })).sandboxes.filter((s) => s.id !== again.sandboxId).length, 0);
  await call("destroy", d);
  pass("create refused by boat", `${refused.error.status} ${refused.error.code}; the row shows the error; boat made no sandbox`);
} catch (error) {
  failed = error;
  console.error(`\nFAILED: ${error.stack ?? error}`);
} finally {
  // ---- Zero leftovers: by key, then by every recorded id, then asked from boat ----
  for (const key of [a, b, c, d]) await call("destroy", key).catch((e) => console.error(`destroy ${key.key}: ${e.message}`));
  for (const id of sandboxIds) {
    const { status } = await direct("DELETE", `/sandboxes/${id}`, { headers: { "X-Ascii-Confirm-Delete": id } });
    if (![202, 404].includes(status)) console.error(`delete ${id}: ${status}`);
  }
  await direct("DELETE", `/saved-snapshots/${snapshotName}`);
  let left = [];
  for (let i = 0; i < 30; i++) {
    left = (await direct("GET", `/sandboxes?label=${encodeURIComponent(`convex-e2e=${run}`)}`)).json.sandboxes ?? [];
    if (!left.length) break;
    await sleep(2_000);
  }
  if (left.length) failed ??= new Error(`LEFTOVER sandboxes: ${left.map((s) => `${s.id} ${s.state}`).join(", ")}`);
  else pass("destroy + zero leftovers", `${sandboxIds.size} sandboxes made (${[...sandboxIds].join(" ")}), boat lists 0 for this run`);
  await client.close();
}

if (!failed) {
  const methods = Object.getOwnPropertyNames(Boat.prototype).filter((m) => m !== "constructor");
  const missed = methods.filter((m) => !called.has(m));
  if (missed.length) failed = new Error(`not exercised: ${missed.join(", ")}`);
  else console.log(`\nE2E PASSED: ${methods.length}/${methods.length} public functions, ${skipped.length} skipped${skipped.length ? ` (${skipped.join(", ")})` : ""}`);
}
if (failed) {
  console.error(`\nE2E FAILED: ${failed.message}`);
  process.exit(1);
}
