import { v } from "convex/values";
import { Boat, boatError } from "@boatdev/convex";
import { components } from "./_generated/api.js";
import { action, query } from "./_generated/server.js";

const boat = new Boat(components.boat);

// Demo only: a real app derives ownerId from ctx.auth, never from the client.
const ref = { ownerId: v.string(), key: v.string() };

/** Reactive: provisioning -> ready -> archived shows up here without polling. */
export const status = query({
  args: ref,
  handler: async (ctx, args) => boat.get(ctx, args),
});

/** One sandbox per key, with none of the account's secrets, stopped after 30 minutes. */
export const start = action({
  args: ref,
  handler: async (ctx, args) => {
    const options = {
      name: `workspace-${args.key}`,
      type: "small" as const,
      ttlSeconds: 1800,
      noEnv: true,
      labels: { app: "example", owner: args.ownerId },
      failFast: true,
    };
    try {
      return await boat.create(ctx, { ...args, options });
    } catch (error) {
      // No machine is ready right now: nothing was created. Wait for one instead.
      if (boatError(error)?.code !== "no_ready_machine") throw error;
      return await boat.create(ctx, { ...args, options: { ...options, failFast: false } });
    }
  },
});

export const run = action({
  args: { ...ref, command: v.string() },
  handler: async (ctx, args) => boat.exec(ctx, args),
});

/** Start a web server in the sandbox and return a shareable URL for it. */
export const preview = action({
  args: ref,
  handler: async (ctx, args) => {
    await boat.spawn(ctx, { ...args, command: "python3 -m http.server 8000" });
    return boat.host(ctx, { ...args, port: 8000 });
  },
});

export const pause = action({
  args: ref,
  handler: async (ctx, args) => boat.stop(ctx, args),
});

export const wake = action({
  args: ref,
  handler: async (ctx, args) => boat.resume(ctx, args),
});

export const destroy = action({
  args: ref,
  handler: async (ctx, args) => boat.destroy(ctx, args),
});
