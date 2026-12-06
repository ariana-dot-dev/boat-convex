import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const nullableString = v.optional(v.union(v.string(), v.null()));

/** What a sandbox may connect to, and who may connect to it. */
export const networkInfo = v.object({
  mode: v.optional(v.string()),
  allow: v.optional(v.array(v.string())),
  /** "enforced", "pending" or "none" (mode open). */
  status: v.optional(v.string()),
  inbound: v.optional(v.string()),
  inboundAllow: v.optional(v.array(v.string())),
  updatedAt: nullableString,
});

/** What the component caches about a boat sandbox. Refreshed by every call, by the webhook and by the settle poll. */
export const sandboxInfo = v.object({
  id: v.string(),
  name: v.string(),
  state: v.string(),
  type: v.optional(v.string()),
  vcpu: v.optional(v.number()),
  memoryGB: v.optional(v.number()),
  url: nullableString,
  ip: nullableString,
  sshEndpoint: nullableString,
  subdomain: nullableString,
  archiveAfter: nullableString,
  ttlSeconds: v.optional(v.union(v.number(), v.null())),
  createdAt: nullableString,
  updatedAt: nullableString,
  stoppedAt: nullableString,
  labels: v.optional(v.record(v.string(), v.string())),
  network: v.optional(networkInfo),
  snapshotAvailable: v.optional(v.boolean()),
  snapshotCompletedAt: nullableString,
  setupStatus: nullableString,
  setupError: nullableString,
  /** False when created with snapshots off: it cannot be resumed or forked. */
  snapshots: v.optional(v.boolean()),
  monitoring: v.optional(v.boolean()),
  /** Information only. Run commands at `ready`; never wait for this. */
  hydrated: v.optional(v.boolean()),
  /** "degraded": the machine is alive but boat cannot fully reach it. The sandbox keeps running. */
  health: v.optional(v.string()),
  healthReason: nullableString,
  degradedSince: nullableString,
  /** Why boat stopped, failed or cancelled the sandbox. */
  error: nullableString,
  environment: nullableString,
  /** Organization sandboxes: who created it, who can use it, and what this API key may do with it. */
  createdBy: nullableString,
  createdById: nullableString,
  access: v.optional(v.string()),
  visibility: nullableString,
});

export default defineSchema({
  sandboxes: defineTable({
    ownerId: v.string(),
    key: v.string(),
    /** Sent as boat's Idempotency-Key, so a retried create never bills a second sandbox. */
    token: v.string(),
    sandboxId: v.optional(v.string()),
    /**
     * "creating" until boat returns an id, then boat's own state. "cancelled" (boat had no machine for the
     * create or fork) and "deleted" (boat no longer has the sandbox) are final: destroy, then create.
     */
    state: v.string(),
    sandbox: v.optional(sandboxInfo),
    lastError: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_owner_key", ["ownerId", "key"])
    .index("by_sandbox", ["sandboxId"]),
});
