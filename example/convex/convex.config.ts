import { defineApp } from "convex/server";
import { v } from "convex/values";
import boat from "@boatdev/convex/convex.config.js";

const app = defineApp({
  env: { BOAT_API_KEY: v.string(), BOAT_WEBHOOK_SECRET: v.optional(v.string()) },
});
// httpPrefix mounts the component's webhook route at <CONVEX_SITE_URL>/boat/webhook.
app.use(boat, {
  httpPrefix: "/boat/",
  env: { BOAT_API_KEY: app.env.BOAT_API_KEY, BOAT_WEBHOOK_SECRET: app.env.BOAT_WEBHOOK_SECRET },
});
export default app;
