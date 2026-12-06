import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
  GenericActionCtx,
  GenericDataModel,
  GenericQueryCtx,
} from "convex/server";
import { ConvexError } from "convex/values";
import type { ComponentApi } from "../component/_generated/component.js";

type QueryCtx = Pick<GenericQueryCtx<GenericDataModel>, "runQuery">;
type ActionCtx = Pick<GenericActionCtx<GenericDataModel>, "runAction">;

/** Every sandbox call names a sandbox by (ownerId, key). Your app picks both; derive ownerId from ctx.auth, never from the browser. */
export type SandboxRef = { ownerId: string; key: string };

type Ref = FunctionReference<"action" | "query", "internal">;
type Api = ComponentApi;
type A<F extends Ref> = FunctionArgs<F>;
type R<F extends Ref> = Promise<FunctionReturnType<F>>;

/** `error.data` of a failed boat call: the HTTP status, boat's error code and its message. */
export type BoatErrorData = { boat: true; status: number; code: string; message: string };

/**
 * The boat error behind a thrown value, or null. Works in your Convex functions and in the browser:
 *
 *   try { await boat.create(ctx, ...) } catch (e) { if (boatError(e)?.code === "no_ready_machine") ... }
 */
export function boatError(error: unknown): BoatErrorData | null {
  const data = error instanceof ConvexError ? (error.data as Partial<BoatErrorData> | undefined) : undefined;
  return data && typeof data === "object" && data.boat === true ? (data as BoatErrorData) : null;
}

/**
 * boat sandboxes from Convex. Keep one instance in your `convex/` folder:
 *
 *   export const boat = new Boat(components.boat);
 *
 * `get` and `list` are reactive queries. Everything else runs from actions.
 */
export class Boat {
  constructor(public readonly component: ComponentApi) {}

  // ---- Reactive state ----
  get(ctx: QueryCtx, args: SandboxRef): R<Api["sandboxes"]["get"]> {
    return ctx.runQuery(this.component.sandboxes.get, args);
  }
  /** The owner's sandboxes. `labels` keeps the ones that carry every label. */
  list(ctx: QueryCtx, args: A<Api["sandboxes"]["list"]>): R<Api["sandboxes"]["list"]> {
    return ctx.runQuery(this.component.sandboxes.list, args);
  }

  // ---- Life cycle ----
  /** Create, or return the sandbox already created for this key. Retry-safe. */
  create(ctx: ActionCtx, args: A<Api["lifecycle"]["create"]>): R<Api["lifecycle"]["create"]> {
    return ctx.runAction(this.component.lifecycle.create, args);
  }
  /** Copy a sandbox, disk and all, into a new one under `newKey`. Retry-safe. */
  fork(ctx: ActionCtx, args: A<Api["lifecycle"]["fork"]>): R<Api["lifecycle"]["fork"]> {
    return ctx.runAction(this.component.lifecycle.fork, args);
  }
  /** Read the sandbox from boat into the table now. */
  refresh(ctx: ActionCtx, args: SandboxRef): R<Api["lifecycle"]["refresh"]> {
    return ctx.runAction(this.component.lifecycle.refresh, args);
  }
  /** Rename, move the auto-stop to now + `ttlSeconds`, or rename the subdomain. */
  update(ctx: ActionCtx, args: A<Api["lifecycle"]["update"]>): R<Api["lifecycle"]["update"]> {
    return ctx.runAction(this.component.lifecycle.update, args);
  }
  /** Snapshot the disk and stop billing. `resume` brings it back exactly as it was. */
  stop(ctx: ActionCtx, args: A<Api["lifecycle"]["stop"]>): R<Api["lifecycle"]["stop"]> {
    return ctx.runAction(this.component.lifecycle.stop, args);
  }
  resume(ctx: ActionCtx, args: A<Api["lifecycle"]["resume"]>): R<Api["lifecycle"]["resume"]> {
    return ctx.runAction(this.component.lifecycle.resume, args);
  }
  /** Let the members of the paying organization use the sandbox. */
  share(ctx: ActionCtx, args: SandboxRef): R<Api["lifecycle"]["share"]> {
    return ctx.runAction(this.component.lifecycle.share, args);
  }
  /** Make a shared organization sandbox private again. */
  unshare(ctx: ActionCtx, args: SandboxRef): R<Api["lifecycle"]["unshare"]> {
    return ctx.runAction(this.component.lifecycle.unshare, args);
  }
  /** Power-cycle a sandbox that stopped answering. */
  recover(ctx: ActionCtx, args: SandboxRef): R<Api["lifecycle"]["recover"]> {
    return ctx.runAction(this.component.lifecycle.recover, args);
  }
  /** Permanently delete the sandbox and its snapshots. Irreversible. */
  destroy(ctx: ActionCtx, args: SandboxRef): R<Api["lifecycle"]["destroy"]> {
    return ctx.runAction(this.component.lifecycle.destroy, args);
  }
  /** Machine time and its list price. Works after a stop. */
  usage(ctx: ActionCtx, args: A<Api["lifecycle"]["usage"]>): R<Api["lifecycle"]["usage"]> {
    return ctx.runAction(this.component.lifecycle.usage, args);
  }

  // ---- Network policy ----
  getNetwork(ctx: ActionCtx, args: SandboxRef): R<Api["lifecycle"]["getNetwork"]> {
    return ctx.runAction(this.component.lifecycle.getNetwork, args);
  }
  /** Replace what the sandbox may connect to, and who may connect to it. Needs a key with `network.write`. */
  setNetwork(ctx: ActionCtx, args: A<Api["lifecycle"]["setNetwork"]>): R<Api["lifecycle"]["setNetwork"]> {
    return ctx.runAction(this.component.lifecycle.setNetwork, args);
  }

  // ---- Commands ----
  /** Run a command and wait for it: 30 s by default, at most 600 s. */
  exec(ctx: ActionCtx, args: A<Api["exec"]["exec"]>): R<Api["exec"]["exec"]> {
    return ctx.runAction(this.component.exec.exec, args);
  }
  /** Start a command in the background, with no time limit. */
  spawn(ctx: ActionCtx, args: A<Api["exec"]["spawn"]>): R<Api["exec"]["spawn"]> {
    return ctx.runAction(this.component.exec.spawn, args);
  }
  /** State and output of a spawned command. Pass the offsets to read only the new output. */
  commandStatus(ctx: ActionCtx, args: A<Api["exec"]["commandStatus"]>): R<Api["exec"]["commandStatus"]> {
    return ctx.runAction(this.component.exec.commandStatus, args);
  }
  stopCommand(ctx: ActionCtx, args: A<Api["exec"]["stopCommand"]>): R<Api["exec"]["stopCommand"]> {
    return ctx.runAction(this.component.exec.stopCommand, args);
  }
  /** The commands that ran in the sandbox. Works while it is stopped. */
  commandHistory(ctx: ActionCtx, args: A<Api["exec"]["commandHistory"]>): R<Api["exec"]["commandHistory"]> {
    return ctx.runAction(this.component.exec.commandHistory, args);
  }
  /** The stored output of one command. Works while the sandbox is stopped. */
  commandLogs(ctx: ActionCtx, args: A<Api["exec"]["commandLogs"]>): R<Api["exec"]["commandLogs"]> {
    return ctx.runAction(this.component.exec.commandLogs, args);
  }
  processes(ctx: ActionCtx, args: SandboxRef): R<Api["exec"]["processes"]> {
    return ctx.runAction(this.component.exec.processes, args);
  }

  // ---- Files ----
  readFile(ctx: ActionCtx, args: A<Api["exec"]["readFile"]>): R<Api["exec"]["readFile"]> {
    return ctx.runAction(this.component.exec.readFile, args);
  }
  writeFile(ctx: ActionCtx, args: A<Api["exec"]["writeFile"]>): R<Api["exec"]["writeFile"]> {
    return ctx.runAction(this.component.exec.writeFile, args);
  }
  listFiles(ctx: ActionCtx, args: A<Api["exec"]["listFiles"]>): R<Api["exec"]["listFiles"]> {
    return ctx.runAction(this.component.exec.listFiles, args);
  }
  fileInfo(ctx: ActionCtx, args: A<Api["exec"]["fileInfo"]>): R<Api["exec"]["fileInfo"]> {
    return ctx.runAction(this.component.exec.fileInfo, args);
  }
  deleteFile(ctx: ActionCtx, args: A<Api["exec"]["deleteFile"]>): R<Api["exec"]["deleteFile"]> {
    return ctx.runAction(this.component.exec.deleteFile, args);
  }
  makeFolder(ctx: ActionCtx, args: A<Api["exec"]["makeFolder"]>): R<Api["exec"]["makeFolder"]> {
    return ctx.runAction(this.component.exec.makeFolder, args);
  }
  moveFile(ctx: ActionCtx, args: A<Api["exec"]["moveFile"]>): R<Api["exec"]["moveFile"]> {
    return ctx.runAction(this.component.exec.moveFile, args);
  }
  /** A signed URL to PUT a file of any size, with no API key. */
  uploadUrl(ctx: ActionCtx, args: A<Api["exec"]["uploadUrl"]>): R<Api["exec"]["uploadUrl"]> {
    return ctx.runAction(this.component.exec.uploadUrl, args);
  }
  /** A signed URL to GET a file of any size, with no API key. */
  downloadUrl(ctx: ActionCtx, args: A<Api["exec"]["downloadUrl"]>): R<Api["exec"]["downloadUrl"]> {
    return ctx.runAction(this.component.exec.downloadUrl, args);
  }

  // ---- Ports ----
  /** Public HTTPS URL for a port. Token-gated unless `public: true`. */
  host(ctx: ActionCtx, args: A<Api["exec"]["host"]>): R<Api["exec"]["host"]> {
    return ctx.runAction(this.component.exec.host, args);
  }

  // ---- Coding agents inside the sandbox ----
  prompt(ctx: ActionCtx, args: A<Api["exec"]["prompt"]>): R<Api["exec"]["prompt"]> {
    return ctx.runAction(this.component.exec.prompt, args);
  }
  promptStatus(ctx: ActionCtx, args: A<Api["exec"]["promptStatus"]>): R<Api["exec"]["promptStatus"]> {
    return ctx.runAction(this.component.exec.promptStatus, args);
  }
  events(ctx: ActionCtx, args: A<Api["exec"]["events"]>): R<Api["exec"]["events"]> {
    return ctx.runAction(this.component.exec.events, args);
  }
  conversations(ctx: ActionCtx, args: SandboxRef): R<Api["exec"]["conversations"]> {
    return ctx.runAction(this.component.exec.conversations, args);
  }
  steer(ctx: ActionCtx, args: A<Api["exec"]["steer"]>): R<Api["exec"]["steer"]> {
    return ctx.runAction(this.component.exec.steer, args);
  }
  interrupt(ctx: ActionCtx, args: A<Api["exec"]["interrupt"]>): R<Api["exec"]["interrupt"]> {
    return ctx.runAction(this.component.exec.interrupt, args);
  }

  // ---- Account-wide. Not scoped to an ownerId: gate these in your own functions. ----
  /** Freeze a sandbox under a name. `create({ options: { from: name } })` starts sandboxes from it. */
  saveSnapshot(ctx: ActionCtx, args: A<Api["account"]["saveSnapshot"]>): R<Api["account"]["saveSnapshot"]> {
    return ctx.runAction(this.component.account.saveSnapshot, args);
  }
  getSnapshot(ctx: ActionCtx, args: A<Api["account"]["getSnapshot"]>): R<Api["account"]["getSnapshot"]> {
    return ctx.runAction(this.component.account.getSnapshot, args);
  }
  listSnapshots(ctx: ActionCtx, args: A<Api["account"]["listSnapshots"]> = {}): R<Api["account"]["listSnapshots"]> {
    return ctx.runAction(this.component.account.listSnapshots, args);
  }
  deleteSnapshot(ctx: ActionCtx, args: A<Api["account"]["deleteSnapshot"]>): R<Api["account"]["deleteSnapshot"]> {
    return ctx.runAction(this.component.account.deleteSnapshot, args);
  }
  /** Remaining starts, active sandboxes, and the machine types the account can create now. */
  limits(ctx: ActionCtx): R<Api["account"]["limits"]> {
    return ctx.runAction(this.component.account.limits, {});
  }
  /** The sandboxes boat has for this API key, read from boat and not from the table. */
  listRemote(ctx: ActionCtx, args: A<Api["account"]["listRemote"]> = {}): R<Api["account"]["listRemote"]> {
    return ctx.runAction(this.component.account.listRemote, args);
  }
}
