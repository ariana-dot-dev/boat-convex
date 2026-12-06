# boat Convex component

Give each user, job or agent of your Convex app its own [boat](https://boat.dev) sandbox. A sandbox is a full root
Ubuntu VM. It stops to a snapshot and resumes where it was.

- **Reactive.** The sandbox state is in a Convex table. `useQuery` shows `provisioning`, `ready`, `archived` live.
  A boat webhook or a poll moves the row. Your app does not poll.
- **Retry-safe.** There is one sandbox per `(ownerId, key)`. A retried or concurrent `create` or `fork` gives the same
  sandbox.
- **The key stays on the server.** `BOAT_API_KEY` is a component variable. Your app code and the browser never get it.
- **Locked down when you need it.** `noEnv` gives a sandbox none of your secrets. A network policy sets what it can
  connect to.

## Install

```sh
npm install @boatdev/convex
```

```ts
// convex/convex.config.ts
import { defineApp } from "convex/server";
import { v } from "convex/values";
import boat from "@boatdev/convex/convex.config.js";

const app = defineApp({ env: { BOAT_API_KEY: v.string() } });
app.use(boat, { env: { BOAT_API_KEY: app.env.BOAT_API_KEY } });
export default app;
```

```sh
boat api-key create my-app --preset ci     # prints the key once
npx convex env set BOAT_API_KEY boat_...
```

The `ci` preset is enough for all functions except the network policy. See [Network policy](#network-policy).

## Use

```ts
// convex/workspace.ts
import { Boat, boatError } from "@boatdev/convex";
import { components } from "./_generated/api";
import { action, query } from "./_generated/server";
import { v } from "convex/values";

const boat = new Boat(components.boat);

async function owner(ctx: { auth: { getUserIdentity(): Promise<{ subject: string } | null> } }) {
  const user = await ctx.auth.getUserIdentity();
  if (!user) throw new Error("Not signed in");
  return user.subject;
}

export const status = query({
  args: {},
  handler: async (ctx) => boat.get(ctx, { ownerId: await owner(ctx), key: "workspace" }),
});

export const start = action({
  args: {},
  handler: async (ctx) =>
    boat.create(ctx, {
      ownerId: await owner(ctx),
      key: "workspace",
      options: { type: "small", ttlSeconds: 1800, noEnv: true, labels: { app: "my-app" } },
    }),
});

export const run = action({
  args: { command: v.string() },
  handler: async (ctx, { command }) => boat.exec(ctx, { ownerId: await owner(ctx), key: "workspace", command }),
});
```

```tsx
const sandbox = useQuery(api.workspace.status); // live: provisioning -> ready -> archived
```

Get `ownerId` from `ctx.auth`. Do not take it from client arguments. The component has no auth of its own.

## Functions

Each sandbox function takes `{ ownerId, key }` and the arguments below.

| Function | What it does |
|---|---|
| `get`, `list({ labels? })` | Reactive reads of the table (queries). `labels` keeps the sandboxes that have each label. |
| `create({ options })` | Creates the sandbox, or returns the one that this key has. Options: `name`, `type` (`small`, `default`, `large`, `xlarge`), `ttlSeconds` (auto-stop; `null` = never), `labels`, `env`, `noEnv`, `environment`, `network`, `files`, `setupScript`, `from` (saved snapshot), `snapshots`, `monitoring`, `failFast`, `visibility`, `org`. |
| `fork({ newKey, options? })` | Copies the sandbox and its disk into a new sandbox under `newKey`. |
| `stop({ force? })`, `resume({ options? })` | Stop saves the disk. Resume brings the sandbox back with its files. |
| `update({ name?, ttlSeconds? })` | Renames the sandbox, or moves its auto-stop to now + `ttlSeconds`. |
| `refresh` | Reads the sandbox from boat into the table now. |
| `destroy` | Deletes the sandbox and its snapshots for good, then removes the row. |
| `usage({ since?, until? })` | Machine seconds and their list price. It works after a stop. |
| `getNetwork`, `setNetwork({ policy })` | Reads or replaces the network policy. |
| `exec({ command, cwd?, env?, stdin?, user?, timeoutSeconds? })` | Runs a command and waits: 30 s by default, 600 s at most. |
| `spawn({ command, cwd?, env?, user? })` | Starts a command in the background, with no time limit. |
| `commandStatus({ processId, stdoutOffset?, stderrOffset? })` | State, exit code and output of a spawned command. |
| `stopCommand({ processId })`, `processes` | Stops a spawned command and its children. Lists the processes. |
| `commandHistory({ q?, limit?, cursor? })`, `commandLogs({ commandId })` | Past commands and their stored output. They work while the sandbox is stopped. |
| `readFile`, `writeFile` | `utf8` or `base64`, 5 MiB at most. Paths are under `/home/user` (relative) or `/tmp`. |
| `listFiles`, `fileInfo`, `makeFolder`, `moveFile`, `deleteFile` | Directory and file operations. |
| `uploadUrl({ path })`, `downloadUrl({ path })` | A signed URL for a file of any size. Send the bytes with `fetch`, with no API key. |
| `host({ port, public? })` | A public HTTPS URL for a port. It has a token unless `public: true`. |
| `prompt`, `promptStatus`, `events`, `conversations`, `steer`, `interrupt` | Gives a task to a coding agent in the sandbox (Claude Code, Codex, pi, OpenCode and others) and follows it. |
| `share`, `unshare` | Organization sandboxes: lets all members use the sandbox, or makes it private again. |
| `recover` | Power-cycles a sandbox that stopped answering. |

These functions are for the whole boat account, not for one `ownerId`. Call them only from functions that you protect.

| Function | What it does |
|---|---|
| `saveSnapshot({ ownerId, key, name })`, `getSnapshot({ name })`, `listSnapshots({ namePrefix? })`, `deleteSnapshot({ name })` | Saves a sandbox under a name. Then `create({ options: { from: name } })` starts sandboxes from it. |
| `limits()` | Remaining starts, active sandboxes, and the machine types that the account can create now. |
| `listRemote({ labels?, state?, namePrefix? })` | The sandboxes that boat has for the key, read from boat. Use it to find sandboxes that no row follows. |

## The reactive row

`get` returns `{ ownerId, key, sandboxId, state, sandbox, lastError, updatedAt }`.

- `state` is boat's state: `provisioning`, `ready`, `idle`, `running`, `archiving`, `archived`, `error`. The component
  adds three: `creating` (no sandbox id yet), `cancelled` (boat had no machine for the create or fork) and `deleted`
  (boat no longer has the sandbox).
- On a `cancelled` or `deleted` row, only `destroy` works. `create` returns the row as it is. Call `destroy`, then
  `create`.
- `sandbox` holds `name`, `type`, `vcpu`, `memoryGB`, `labels`, `network`, `url`, `ip`, `archiveAfter`, `health`,
  `error` and more.
- `lastError` holds the last failed life cycle call.

## Webhooks

Without a webhook, the component polls boat after `create`, `fork`, `resume` and `stop` until the sandbox settles. It
does not see a change that boat makes later, for example an auto-stop. Call `refresh`, or add the webhook:

```ts
// convex/convex.config.ts
const app = defineApp({ env: { BOAT_API_KEY: v.string(), BOAT_WEBHOOK_SECRET: v.optional(v.string()) } });
app.use(boat, {
  httpPrefix: "/boat/",
  env: { BOAT_API_KEY: app.env.BOAT_API_KEY, BOAT_WEBHOOK_SECRET: app.env.BOAT_WEBHOOK_SECRET },
});
```

```sh
boat webhook create https://<your-deployment>.convex.site/boat/webhook   # prints whsec_... once
npx convex env set BOAT_WEBHOOK_SECRET whsec_...
```

- The component checks the signature of each event, then reads the sandbox from boat into its row.
- Events for sandboxes that have no row are ignored.
- The poll stays as a safety net, one read each 30 s, because a delivery can be lost.
- Set the secret only when the webhook exists. With a secret and no deliveries, a change shows up to 30 s late.
- To rotate the secret, set `BOAT_WEBHOOK_SECRET` to `old,new`, rotate, then set it to the new secret.

## Errors

A failed boat call throws a `ConvexError`. Its `data` is `{ boat: true, status, code, message }`. It is the same in
your Convex functions and in the browser. `boatError(error)` returns that data, or `null` for other errors.

```ts
try {
  await boat.create(ctx, { ownerId, key, options: { failFast: true } });
} catch (error) {
  if (boatError(error)?.code !== "no_ready_machine") throw error;
  // No machine is ready now. Nothing was created or billed. A retry with the same key is safe.
}
```

## Network policy

```ts
await boat.create(ctx, { ownerId, key, options: { network: { mode: "allow", allow: ["github.com", "*.npmjs.org"] } } });
await boat.setNetwork(ctx, { ownerId, key, policy: { mode: "deny" } });
```

- `mode` is `open`, `deny` or `allow` (only the `allow` entries). The policy has the same fields as the boat API.
- `exec` and the file functions work in every mode.
- The API key needs the `network.write` action. The `ci` preset does not have it:

```sh
boat api-key create my-app --actions sandbox.create,sandbox.read,sandbox.update,sandbox.stop,sandbox.resume,sandbox.fork,sandbox.delete-own,exec,file.read,file.write,host,snapshot.read,snapshot.write,account.read,agent.prompt,network.write
```

## Long commands

An action cannot stream. Start the command with `spawn`, then read only the new output on each call:

```ts
const { processId } = await boat.spawn(ctx, { ownerId, key, command: "npm test" });
let offsets = { stdoutOffset: 0, stderrOffset: 0 };
// In a scheduled function, until `running` is false:
const s = await boat.commandStatus(ctx, { ownerId, key, processId, ...offsets });
offsets = { stdoutOffset: s.stdoutNextOffset!, stderrOffset: s.stderrNextOffset! };
```

## Sandboxes for your users

By default a sandbox gets the secrets and repositories of your boat account. For a sandbox that your users control,
pass `noEnv: true`. Give it only what it needs through `env`.

## Develop

```sh
npm install
CONVEX_AGENT_MODE=anonymous npx convex dev     # local backend + the example app; keep it running
npx convex env set BOAT_API_KEY boat_...       # in a second terminal; also put BOAT_API_KEY=... in .env
npm run build:codegen                          # after a change in src/component
npm run e2e                                    # real sandboxes, about 2 minutes, all deleted at the end
npm test                                       # offline, boat mocked
```

`npm run e2e` calls every public function on real sandboxes. The network steps need a key with `network.write`. The
webhook steps need `BOAT_WEBHOOK_SECRET` in `.env` and on the deployment.

## License

MIT
