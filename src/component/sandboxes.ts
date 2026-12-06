import { v } from "convex/values";
import { internalMutation, internalQuery, query } from "./_generated/server.js";
import { GONE, STARTING } from "./boat.js";
import schema, { sandboxInfo } from "./schema.js";

export const sandboxRecord = schema.tables.sandboxes.validator.extend({
  _id: v.id("sandboxes"),
  _creationTime: v.number(),
});

/** The public shape: the idempotency token stays inside the component. */
export const publicRecord = v.object({
  ownerId: v.string(),
  key: v.string(),
  sandboxId: v.optional(v.string()),
  state: v.string(),
  sandbox: v.optional(sandboxInfo),
  lastError: v.optional(v.string()),
  updatedAt: v.number(),
});

type Record_ = typeof sandboxRecord.type;

export function toPublic(record: Record_): typeof publicRecord.type {
  const { _id, _creationTime, token, ...rest } = record;
  return rest;
}

const identity = { ownerId: v.string(), key: v.string() };

export const get = query({
  args: identity,
  returns: v.union(publicRecord, v.null()),
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("sandboxes")
      .withIndex("by_owner_key", (q) => q.eq("ownerId", args.ownerId).eq("key", args.key))
      .unique();
    return record ? toPublic(record) : null;
  },
});

/** The owner's sandboxes, by key. `labels`: keep only the sandboxes that carry every one of them. */
export const list = query({
  args: { ownerId: v.string(), labels: v.optional(v.record(v.string(), v.string())), limit: v.optional(v.number()) },
  returns: v.array(publicRecord),
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(Math.floor(args.limit ?? 100), 500));
    const wanted = Object.entries(args.labels ?? {});
    const out = [];
    for await (const record of ctx.db
      .query("sandboxes")
      .withIndex("by_owner_key", (q) => q.eq("ownerId", args.ownerId))) {
      if (!wanted.every(([name, value]) => record.sandbox?.labels?.[name] === value)) continue;
      if (out.push(toPublic(record)) >= limit) break;
    }
    return out;
  },
});

export const find = internalQuery({
  args: identity,
  returns: v.union(sandboxRecord, v.null()),
  handler: async (ctx, args) =>
    await ctx.db
      .query("sandboxes")
      .withIndex("by_owner_key", (q) => q.eq("ownerId", args.ownerId).eq("key", args.key))
      .unique(),
});

export const byId = internalQuery({
  args: { id: v.id("sandboxes") },
  returns: v.union(sandboxRecord, v.null()),
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const bySandbox = internalQuery({
  args: { sandboxId: v.string() },
  returns: v.union(sandboxRecord, v.null()),
  handler: async (ctx, args) =>
    await ctx.db
      .query("sandboxes")
      .withIndex("by_sandbox", (q) => q.eq("sandboxId", args.sandboxId))
      .first(),
});

export const reserve = internalMutation({
  args: { ...identity, token: v.string() },
  returns: sandboxRecord,
  handler: async (ctx, args) => {
    if (!args.ownerId.trim() || !args.key.trim()) throw new Error("ownerId and key must not be empty");
    const existing = await ctx.db
      .query("sandboxes")
      .withIndex("by_owner_key", (q) => q.eq("ownerId", args.ownerId).eq("key", args.key))
      .unique();
    if (existing) return existing;
    const id = await ctx.db.insert("sandboxes", {
      ...args,
      state: "creating",
      updatedAt: Date.now(),
    });
    return (await ctx.db.get(id))!;
  },
});

/**
 * Store boat's latest view of the sandbox. Linking a new sandbox id is only allowed from "creating".
 * A record that is gone stays as it is: an answer that boat gave earlier cannot revive it.
 */
export const sync = internalMutation({
  args: { id: v.id("sandboxes"), sandbox: sandboxInfo },
  returns: v.union(sandboxRecord, v.null()),
  handler: async (ctx, args) => {
    const record = await ctx.db.get(args.id);
    if (!record || GONE.has(record.state)) return record;
    if (record.sandboxId && record.sandboxId !== args.sandbox.id) {
      throw new Error(`Record ${record.key} is linked to ${record.sandboxId}, not ${args.sandbox.id}`);
    }
    await ctx.db.patch(args.id, {
      sandboxId: args.sandbox.id,
      state: args.sandbox.state,
      sandbox: args.sandbox,
      lastError: args.sandbox.state === "cancelled" ? (args.sandbox.error ?? "boat cancelled the sandbox") : undefined,
      updatedAt: Date.now(),
    });
    return (await ctx.db.get(args.id))!;
  },
});

/**
 * Record a failed boat call. `gone`: boat answered 404 for the sandbox. A start that boat no longer has was
 * cancelled; any other sandbox was deleted (by another client, or by zero data retention at its stop).
 */
export const fail = internalMutation({
  args: { id: v.id("sandboxes"), error: v.string(), gone: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const record = await ctx.db.get(args.id);
    if (!record || GONE.has(record.state)) return null;
    const state = !args.gone ? record.state : STARTING.has(record.state) ? "cancelled" : "deleted";
    await ctx.db.patch(args.id, { state, lastError: args.error, updatedAt: Date.now() });
    return null;
  },
});

export const remove = internalMutation({
  args: { id: v.id("sandboxes") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.id)) await ctx.db.delete(args.id);
    return null;
  },
});
