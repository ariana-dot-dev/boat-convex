import { httpRouter } from "convex/server";
import { internal } from "./_generated/api.js";
import { env, httpAction } from "./_generated/server.js";

/** boat signs `<delivery id>.<timestamp>.<raw body>` with HMAC-SHA256 and sends it as `v1=<hex>`. */
export async function verify(secret: string, delivery: string, timestamp: string, body: string, signature: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "verify",
  ]);
  const bytes = new Uint8Array((signature.replace(/^v1=/, "").match(/../g) ?? []).map((pair) => parseInt(pair, 16)));
  return await crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(`${delivery}.${timestamp}.${body}`));
}

const http = httpRouter();

/**
 * boat calls this when a sandbox changes state (ready, archived, error, degraded, recovered, hydrated).
 * The event only names the sandbox: the record is read again from boat, so order and repeats do not matter.
 * A failure answers 500 and boat sends the event again.
 */
http.route({
  path: "/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Several secrets, separated by commas, are accepted: a rotation needs the old and the new one for a time.
    const secrets = (env.BOAT_WEBHOOK_SECRET ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!secrets.length) return new Response("BOAT_WEBHOOK_SECRET is not set", { status: 503 });
    const body = await request.text();
    const header = (name: string) => request.headers.get(`x-ascii-${name}`) ?? "";
    // The timestamp is in the signature, so a captured request cannot be replayed later.
    const fresh = Math.abs(Date.now() / 1000 - Number(header("timestamp"))) < 300;
    let valid = false;
    for (const secret of secrets) {
      valid ||= await verify(secret, header("delivery"), header("timestamp"), body, header("signature"));
    }
    if (!valid || !fresh) return new Response("bad signature", { status: 401 });
    const sandboxId = JSON.parse(body)?.data?.sandbox?.id;
    if (typeof sandboxId === "string") await ctx.runAction(internal.lifecycle.pull, { sandboxId });
    return new Response(null, { status: 204 });
  }),
});

export default http;
