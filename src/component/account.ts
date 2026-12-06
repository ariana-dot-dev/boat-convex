import { v } from "convex/values";
import { action } from "./_generated/server.js";
import { boat, pick, summarize, type BoatSandbox } from "./boat.js";
import { requireLinked } from "./lifecycle.js";
import { sandboxInfo } from "./schema.js";

// Account-wide calls. They are not scoped to an ownerId: gate them in your own functions.

const savedSnapshot = v.object({
  name: v.string(),
  /** "saving", "ready" or "failed". */
  status: v.string(),
  error: v.optional(v.string()),
  sourceSandboxId: v.optional(v.string()),
  type: v.optional(v.string()),
  sizeBytes: v.optional(v.number()),
  createdAt: v.optional(v.string()),
});
const snapshot = (s: object) => pick(s as any, ["name", "status", "error", "sourceSandboxId", "type", "sizeBytes", "createdAt"]) as any;
const snapshotPath = (name: string) => `/saved-snapshots/${encodeURIComponent(name)}`;

/**
 * Freeze the sandbox under a name. Answers at once with status "saving": read `getSnapshot` until "ready".
 * Then `create({ options: { from: name } })` starts a sandbox from it. An existing name is replaced.
 */
export const saveSnapshot = action({
  args: { ownerId: v.string(), key: v.string(), name: v.string() },
  returns: savedSnapshot,
  handler: async (ctx, args) => {
    const { sandboxId } = await requireLinked(ctx, args.ownerId, args.key);
    return snapshot((await boat<{ snapshot: object }>("POST", "/saved-snapshots", { body: { sandboxId, name: args.name } })).snapshot);
  },
});

export const getSnapshot = action({
  args: { name: v.string() },
  returns: savedSnapshot,
  handler: async (_ctx, args) => snapshot((await boat<{ snapshot: object }>("GET", snapshotPath(args.name))).snapshot),
});

export const listSnapshots = action({
  args: { namePrefix: v.optional(v.string()) },
  returns: v.array(savedSnapshot),
  handler: async (_ctx, query) => (await boat<{ snapshots: object[] }>("GET", "/saved-snapshots", { query })).snapshots.map(snapshot),
});

/** Sandboxes already created from it are not affected. */
export const deleteSnapshot = action({
  args: { name: v.string() },
  returns: v.null(),
  handler: async (_ctx, args) => {
    await boat("DELETE", snapshotPath(args.name));
    return null;
  },
});

/** Plan limits: remaining starts, active sandboxes, and which machine types the account can create now. */
export const limits = action({
  args: {},
  returns: v.any(),
  handler: async () => {
    const { ok, type, ...rest } = await boat("GET", "/limits");
    return rest;
  },
});

/**
 * The sandboxes that boat has for this API key, read from boat and not from the table. Use it to find
 * sandboxes that no record follows. `labels`: keep the sandboxes that carry every one of them.
 */
export const listRemote = action({
  args: {
    labels: v.optional(v.record(v.string(), v.string())),
    /** Comma-separated states, for example "ready,idle,running". */
    state: v.optional(v.string()),
    namePrefix: v.optional(v.string()),
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  returns: v.object({ sandboxes: v.array(sandboxInfo), nextCursor: v.union(v.string(), v.null()) }),
  handler: async (_ctx, { labels, ...query }) => {
    const r = await boat<{ sandboxes: BoatSandbox[]; pageInfo?: { nextCursor?: string | null } }>("GET", "/sandboxes", {
      query: { ...query, label: Object.entries(labels ?? {}).map(([name, value]) => `${name}=${value}`) },
    });
    return { sandboxes: r.sandboxes.map((s) => summarize(s)), nextCursor: r.pageInfo?.nextCursor ?? null };
  },
});
