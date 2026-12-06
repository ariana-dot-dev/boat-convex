// TEST HARNESS for scripts/e2e.mjs. It exposes every component function to any caller: never copy it into an app.
import { v } from "convex/values";
import { Boat, boatError } from "@boatdev/convex";
import { components } from "./_generated/api.js";
import { action, query } from "./_generated/server.js";

const boat = new Boat(components.boat);

export const get = query({
  args: { ownerId: v.string(), key: v.string() },
  handler: async (ctx, args) => boat.get(ctx, args),
});

export const list = query({
  args: { ownerId: v.string(), labels: v.optional(v.record(v.string(), v.string())) },
  handler: async (ctx, args) => boat.list(ctx, args),
});

type Method = Exclude<keyof Boat, "component" | "get" | "list">;

export const call = action({
  args: { method: v.string(), args: v.optional(v.any()) },
  handler: async (ctx, { method, args }): Promise<any> => await (boat[method as Method] as any)(ctx, args),
});

/** The same call, with a boat error caught on the server: proves that app code can branch on `code`. */
export const caught = action({
  args: { method: v.string(), args: v.optional(v.any()) },
  handler: async (ctx, { method, args }): Promise<any> => {
    try {
      return { ok: true, value: await (boat[method as Method] as any)(ctx, args) };
    } catch (error) {
      const data = boatError(error);
      if (!data) throw error;
      return { ok: false, error: data };
    }
  },
});
