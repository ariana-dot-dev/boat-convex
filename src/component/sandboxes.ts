import { v } from "convex/values";
import { internalMutation, internalQuery, query } from "./_generated/server.js";
import { STARTING } from "./boat.js";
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

export const get = query({
  args: { ownerId: v.string(), key: v.string() },
  returns: v.union(publicRecord, v.null()),
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("sandboxes")
      .withIndex("by_owner_key", (q) => q.eq("ownerId", args.ownerId).eq("key", args.key))
      .unique();
    return record ? toPublic(record) : null;
  },
});

export const list = query({
  args: { ownerId: v.string(), limit: v.optional(v.number()) },
  returns: v.array(publicRecord),
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(Math.floor(args.limit ?? 100), 500));
    const records = await ctx.db
      .query("sandboxes")
      .withIndex("by_owner_key", (q) => q.eq("ownerId", args.ownerId))
      .take(limit);
    return records.map(toPublic);
  },
});

export const find = internalQuery({
  args: { ownerId: v.string(), key: v.string() },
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

export const reserve = internalMutation({
  args: { ownerId: v.string(), key: v.string(), token: v.string() },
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
 * Store Boat's latest view of the sandbox. Linking a new sandbox id is only allowed from "creating".
 * A cancelled record stays as it is: an answer Boat gave before it cancelled cannot revive it.
 */
export const sync = internalMutation({
  args: { id: v.id("sandboxes"), sandbox: sandboxInfo },
  returns: v.union(sandboxRecord, v.null()),
  handler: async (ctx, args) => {
    const record = await ctx.db.get(args.id);
    if (!record || record.state === "cancelled") return record;
    if (record.sandboxId && record.sandboxId !== args.sandbox.id) {
      throw new Error(`Record ${record.key} is linked to ${record.sandboxId}, not ${args.sandbox.id}`);
    }
    await ctx.db.patch(args.id, {
      sandboxId: args.sandbox.id,
      state: args.sandbox.state,
      sandbox: args.sandbox,
      // Boat removed a create or fork it could not get a machine for: keep why on the record.
      lastError: args.sandbox.state === "cancelled" ? (args.sandbox.error ?? "Boat cancelled the sandbox") : undefined,
      updatedAt: Date.now(),
    });
    return (await ctx.db.get(args.id))!;
  },
});

/**
 * Record a failed Boat call. A cancelled record keeps Boat's reason. `gone`: Boat answered 404 not_found, so a
 * start or stop in flight ends. A start was cancelled, and another call read Boat's one-time report. A stop
 * deleted the sandbox (zero data retention does that) or another client did, so it stays stopped.
 */
export const fail = internalMutation({
  args: { id: v.id("sandboxes"), error: v.string(), gone: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const record = await ctx.db.get(args.id);
    if (!record || record.state === "cancelled") return null;
    let state = record.state;
    if (args.gone && STARTING.has(state)) state = "cancelled";
    if (args.gone && state === "archiving") state = "archived";
    await ctx.db.patch(args.id, {
      state,
      lastError: state === record.state ? args.error : `Boat no longer has this sandbox (${args.error})`,
      updatedAt: Date.now(),
    });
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
