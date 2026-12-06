import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import { action, env, internalAction, type ActionCtx } from "./_generated/server.js";
import {
  boat,
  boatErrorData,
  errorMessage,
  GONE,
  isNotFound,
  network,
  pick,
  sandboxPath,
  summarize,
  TRANSITIONAL,
  type BoatSandbox,
} from "./boat.js";
import { publicRecord, sandboxRecord, toPublic } from "./sandboxes.js";
import { networkInfo } from "./schema.js";

// Explicit types below break the cycle: this module's functions are part of `internal`'s type.
type SandboxRecord = typeof sandboxRecord.type;
type PublicRecord = typeof publicRecord.type;
type Linked = SandboxRecord & { sandboxId: string };

const machineType = v.optional(v.union(v.literal("small"), v.literal("default"), v.literal("large"), v.literal("xlarge")));
const ttlSeconds = v.optional(v.union(v.number(), v.null()));
const strings = v.optional(v.record(v.string(), v.string()));

/** `mode: "allow"` needs `allow`. boat applies a policy only for an API key with the `network.write` action. */
export const networkPolicy = v.object({
  mode: v.optional(v.union(v.literal("open"), v.literal("deny"), v.literal("allow"), v.literal("environment"))),
  /** Domains (`github.com`, `*.github.com`), public IPs or CIDR ranges. At most 100. */
  allow: v.optional(v.array(v.string())),
  inbound: v.optional(v.union(v.literal("open"), v.literal("boat-only"))),
  inboundAllow: v.optional(v.array(v.string())),
});

/** Options that create, fork and resume share. */
const startOptions = {
  type: machineType,
  ttlSeconds,
  env: strings,
  environment: v.optional(v.string()),
  noEnv: v.optional(v.boolean()),
  /** true: answer in ~1.5 s, or throw 503 no_ready_machine with nothing created or billed. */
  failFast: v.optional(v.boolean()),
};
/** Options that create and fork share. */
const newOptions = {
  ...startOptions,
  labels: strings,
  network: v.optional(networkPolicy),
  monitoring: v.optional(v.boolean()),
  keepFiles: v.optional(v.boolean()),
};

export const createOptions = v.object({
  ...newOptions,
  name: v.optional(v.string()),
  setupScript: v.optional(v.string()),
  /** Written before the sandbox reports ready. At most 32 files and 256 KB. */
  files: v.optional(
    v.array(
      v.object({
        path: v.string(),
        content: v.string(),
        encoding: v.optional(v.union(v.literal("utf8"), v.literal("base64"))),
      }),
    ),
  ),
  /** A saved snapshot name or a share code. */
  from: v.optional(v.string()),
  /** false: never snapshot. Cheaper, but stop erases the disk and it cannot be resumed or forked. */
  snapshots: v.optional(v.boolean()),
  visibility: v.optional(v.union(v.literal("private"), v.literal("shared"))),
  /** Bill an organization, by id or name. */
  org: v.optional(v.string()),
});
export const forkOptions = v.object(newOptions);
export const resumeOptions = v.object(startOptions);

const identity = { ownerId: v.string(), key: v.string() };

/** The linked record for (ownerId, key), or a clear error. */
export async function requireLinked(ctx: ActionCtx, ownerId: string, key: string): Promise<Linked> {
  const record: SandboxRecord | null = await ctx.runQuery(internal.sandboxes.find, { ownerId, key });
  if (!record) throw new Error(`No boat sandbox for key ${JSON.stringify(key)}`);
  if (GONE.has(record.state)) {
    throw new Error(`boat sandbox ${JSON.stringify(key)} is ${record.state}: ${record.lastError}. Destroy it to start over`);
  }
  if (!record.sandboxId) throw new Error(`boat sandbox ${JSON.stringify(key)} is still being created`);
  return record as Linked;
}

async function getSandbox(sandboxId: string) {
  return (await boat<{ sandbox: BoatSandbox }>("GET", sandboxPath(sandboxId))).sandbox;
}

async function store(ctx: ActionCtx, record: SandboxRecord, sandbox: BoatSandbox): Promise<SandboxRecord> {
  const synced: SandboxRecord | null = await ctx.runMutation(internal.sandboxes.sync, {
    id: record._id,
    sandbox: summarize(sandbox, record.sandbox?.name),
  });
  if (!synced) throw new Error(`boat sandbox ${JSON.stringify(record.key)} was destroyed meanwhile`);
  return synced;
}

/** Without a webhook the poll is the only follower, so it is fast. With one it is only the safety net. */
function settleDelay(attempt: number) {
  return env.BOAT_WEBHOOK_SECRET ? 30_000 : attempt < 30 ? 2_000 : 10_000;
}

async function sync(ctx: ActionCtx, record: SandboxRecord, sandbox: BoatSandbox): Promise<PublicRecord> {
  const synced = await store(ctx, record, sandbox);
  if (TRANSITIONAL.has(synced.state)) {
    await ctx.scheduler.runAfter(settleDelay(0), internal.lifecycle.settle, { id: record._id, attempt: 0 });
  }
  return toPublic(synced);
}

/**
 * Run a boat call for a record. A failure is written to the record so reactive UIs see it. `own`: the call
 * targets the record's own sandbox, so a 404 means that boat no longer has it.
 */
async function tracked<T>(ctx: ActionCtx, record: SandboxRecord, call: () => Promise<T>, own = true) {
  try {
    return await call();
  } catch (error) {
    await ctx.runMutation(internal.sandboxes.fail, {
      id: record._id,
      error: errorMessage(error),
      gone: own && isNotFound(error),
    });
    throw error;
  }
}

/** A boat call on the linked sandbox that answers the sandbox, stored in the record. */
async function transition(ctx: ActionCtx, args: { ownerId: string; key: string }, method: string, suffix: string, body?: unknown) {
  const record = await requireLinked(ctx, args.ownerId, args.key);
  return await tracked(ctx, record, async () => {
    const r = await boat<{ sandbox: BoatSandbox }>(method, sandboxPath(record.sandboxId, suffix), { body });
    return { ...r, record: await sync(ctx, record, r.sandbox) };
  });
}

/** POST with boat's Idempotency-Key, waiting out a concurrent first attempt. */
async function idempotentPost(path: string, token: string, body: unknown) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await boat<{ sandbox: BoatSandbox }>("POST", path, { body, headers: { "Idempotency-Key": token } });
    } catch (error) {
      if (boatErrorData(error)?.code !== "idempotency_in_progress" || attempt >= 10) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
}

/**
 * Create (or fork) into the record for (ownerId, key). The record is reserved first and its token is
 * boat's Idempotency-Key, so a retry after a lost response gets the same sandbox, never a second one.
 */
async function provision(ctx: ActionCtx, ownerId: string, key: string, path: string, body: object): Promise<PublicRecord> {
  const record: SandboxRecord = await ctx.runMutation(internal.sandboxes.reserve, {
    ownerId,
    key,
    token: crypto.randomUUID(),
  });
  if (GONE.has(record.state)) return toPublic(record);
  if (record.sandboxId) {
    const sandboxId = record.sandboxId;
    return await tracked(ctx, record, async () => sync(ctx, record, await getSandbox(sandboxId)));
  }
  return await tracked(ctx, record, async () => sync(ctx, record, (await idempotentPost(path, record.token, body)).sandbox), false);
}

export const create = action({
  args: { ...identity, options: v.optional(createOptions) },
  returns: publicRecord,
  handler: async (ctx, args): Promise<PublicRecord> =>
    await provision(ctx, args.ownerId, args.key, "/sandboxes", args.options ?? {}),
});

/** Disk-level copy of a sandbox into a new record under `newKey`. Safe to retry: same newKey, same fork. */
export const fork = action({
  args: { ...identity, newKey: v.string(), options: v.optional(forkOptions) },
  returns: publicRecord,
  handler: async (ctx, args): Promise<PublicRecord> => {
    const source = await requireLinked(ctx, args.ownerId, args.key);
    return await provision(ctx, args.ownerId, args.newKey, sandboxPath(source.sandboxId, "/fork"), args.options ?? {});
  },
});

export const refresh = action({
  args: identity,
  returns: publicRecord,
  handler: async (ctx, args): Promise<PublicRecord> => (await transition(ctx, args, "GET", "")).record,
});

/** Rename, move the auto-stop to now + `ttlSeconds` (null: never), or rename the subdomain. */
export const update = action({
  args: { ...identity, name: v.optional(v.string()), ttlSeconds, subdomain: v.optional(v.string()) },
  returns: publicRecord,
  handler: async (ctx, { ownerId, key, ...body }): Promise<PublicRecord> =>
    (await transition(ctx, { ownerId, key }, "PATCH", "", body)).record,
});

export const stop = action({
  args: { ...identity, force: v.optional(v.boolean()) },
  returns: publicRecord,
  handler: async (ctx, args): Promise<PublicRecord> =>
    (await transition(ctx, args, "POST", "/stop", args.force ? { force: true } : {})).record,
});

export const resume = action({
  args: { ...identity, options: v.optional(resumeOptions) },
  returns: publicRecord,
  handler: async (ctx, args): Promise<PublicRecord> =>
    (await transition(ctx, args, "POST", "/resume", args.options ?? {})).record,
});

/**
 * Let every member of the paying organization use this sandbox. `restartRequired`: it was running and holds
 * the creator's logins, so it stays view-only for teammates until stop + resume, which wipes them.
 */
export const share = action({
  args: identity,
  returns: v.object({ sandbox: publicRecord, restartRequired: v.boolean() }),
  handler: async (ctx, args): Promise<{ sandbox: PublicRecord; restartRequired: boolean }> => {
    const r = await transition(ctx, args, "POST", "/share");
    return { sandbox: r.record, restartRequired: Boolean((r as { restartRequired?: boolean }).restartRequired) };
  },
});

/** Make a shared organization sandbox private again. */
export const unshare = action({
  args: identity,
  returns: publicRecord,
  handler: async (ctx, args): Promise<PublicRecord> => (await transition(ctx, args, "POST", "/unshare")).record,
});

/** Power-cycle a sandbox that stopped answering. The disk is not touched. */
export const recover = action({
  args: identity,
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const record = await requireLinked(ctx, args.ownerId, args.key);
    await tracked(ctx, record, () => boat("POST", sandboxPath(record.sandboxId, "/recover")));
    return null;
  },
});

export const getNetwork = action({
  args: identity,
  returns: networkInfo,
  handler: async (ctx, args): Promise<typeof networkInfo.type> => {
    const { sandboxId } = await requireLinked(ctx, args.ownerId, args.key);
    const r = await boat<{ network: object }>("GET", sandboxPath(sandboxId, "/network"), {
      query: { include: "inboundAllow" },
    });
    return network(r.network);
  },
});

/** Replace the policy, on a running or a stopped sandbox. Needs an API key with the `network.write` action. */
export const setNetwork = action({
  args: { ...identity, policy: networkPolicy },
  returns: networkInfo,
  handler: async (ctx, args): Promise<typeof networkInfo.type> => {
    const record = await requireLinked(ctx, args.ownerId, args.key);
    const r = await boat<{ network: object }>("PUT", sandboxPath(record.sandboxId, "/network"), {
      body: args.policy,
      query: { include: "inboundAllow" },
    });
    await tracked(ctx, record, async () => sync(ctx, record, await getSandbox(record.sandboxId)));
    return network(r.network);
  },
});

/** Machine time and its list price. Works after a stop. `since`, `until`: ISO 8601 times. */
export const usage = action({
  args: { ...identity, since: v.optional(v.string()), until: v.optional(v.string()) },
  returns: v.object({
    sandboxType: v.string(),
    billingMultiplier: v.number(),
    since: v.string(),
    until: v.string(),
    seconds: v.number(),
    dollars: v.number(),
    secondsPerDollar: v.number(),
    running: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const { sandboxId } = await requireLinked(ctx, args.ownerId, args.key);
    const r = await boat("GET", sandboxPath(sandboxId, "/usage"), { query: { since: args.since, until: args.until } });
    return pick(r, ["sandboxType", "billingMultiplier", "since", "until", "seconds", "dollars", "secondsPerDollar", "running"]) as any;
  },
});

/** Permanently delete the sandbox and its snapshots, then forget the record. */
export const destroy = action({
  args: identity,
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const record: SandboxRecord | null = await ctx.runQuery(internal.sandboxes.find, args);
    if (!record) return null;
    if (record.sandboxId) {
      const sandboxId = record.sandboxId;
      await tracked(ctx, record, async () => {
        try {
          await boat("DELETE", sandboxPath(sandboxId), { headers: { "X-Ascii-Confirm-Delete": sandboxId } });
        } catch (error) {
          if (!isNotFound(error)) throw error;
        }
      });
    }
    await ctx.runMutation(internal.sandboxes.remove, { id: record._id });
    return null;
  },
});

/** Read one sandbox from boat into its record. The webhook calls it. False: no record follows this sandbox. */
export const pull = internalAction({
  args: { sandboxId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args): Promise<boolean> => {
    const record: SandboxRecord | null = await ctx.runQuery(internal.sandboxes.bySandbox, args);
    if (!record) return false;
    try {
      await tracked(ctx, record, async () => store(ctx, record, await getSandbox(args.sandboxId)));
    } catch (error) {
      if (!isNotFound(error)) throw error; // recorded as gone: a retry would change nothing
    }
    return true;
  },
});

/** Follows a sandbox through provisioning and archiving, so `get` and `list` stay live without the app polling. */
export const settle = internalAction({
  args: { id: v.id("sandboxes"), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const record: SandboxRecord | null = await ctx.runQuery(internal.sandboxes.byId, { id: args.id });
    if (!record?.sandboxId || !TRANSITIONAL.has(record.state)) return null;
    const sandboxId = record.sandboxId;
    let state = record.state;
    try {
      state = (await tracked(ctx, record, async () => store(ctx, record, await getSandbox(sandboxId)))).state;
    } catch (error) {
      if (isNotFound(error)) return null; // polling cannot bring it back
    }
    if (TRANSITIONAL.has(state) && args.attempt < 120) {
      await ctx.scheduler.runAfter(settleDelay(args.attempt), internal.lifecycle.settle, {
        id: args.id,
        attempt: args.attempt + 1,
      });
    }
    return null;
  },
});
