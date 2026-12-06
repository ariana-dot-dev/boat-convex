import { v } from "convex/values";
import { action, type ActionCtx } from "./_generated/server.js";
import { boat, pick, sandboxPath } from "./boat.js";
import { requireLinked } from "./lifecycle.js";

const identity = { ownerId: v.string(), key: v.string() };
type Ref = { ownerId: string; key: string };
type Options = Parameters<typeof boat>[2];

/** One boat call on the sandbox behind (ownerId, key). */
async function call<T = Record<string, any>>(ctx: ActionCtx, ref: Ref, method: string, suffix: string, options?: Options) {
  const { sandboxId } = await requireLinked(ctx, ref.ownerId, ref.key);
  return await boat<T>(method, sandboxPath(sandboxId, suffix), options);
}

// ---- Commands ----

const commandInput = {
  ...identity,
  command: v.string(),
  cwd: v.optional(v.string()),
  /** Variables for this command only. */
  env: v.optional(v.record(v.string(), v.string())),
  /** Linux user, for example "root". Default: the sandbox user. */
  user: v.optional(v.string()),
};

const commandOutput = {
  exitCode: v.union(v.number(), v.null()),
  stdout: v.string(),
  stderr: v.string(),
  signal: v.optional(v.union(v.string(), v.null())),
  oomKilled: v.optional(v.boolean()),
  stdoutTruncated: v.optional(v.boolean()),
  stderrTruncated: v.optional(v.boolean()),
};
const outputKeys = ["exitCode", "stdout", "stderr", "signal", "oomKilled", "stdoutTruncated", "stderrTruncated"] as const;

/** Run a shell command and wait for it. Default timeout 30 s, at most 600 s. For a longer command, use `spawn`. */
export const exec = action({
  args: { ...commandInput, stdin: v.optional(v.string()), timeoutSeconds: v.optional(v.number()) },
  returns: v.object({ ...commandOutput, timedOut: v.boolean(), commandId: v.optional(v.string()) }),
  handler: async (ctx, { ownerId, key, ...body }) => {
    const r = await call(ctx, { ownerId, key }, "POST", "/commands", { body });
    return { ...pick(r, [...outputKeys, "commandId"]), timedOut: Boolean(r.timedOut) } as any;
  },
});

/** Start a command in the background (server, long build, eval run). It has no time limit. Follow it with `commandStatus`. */
export const spawn = action({
  args: commandInput,
  returns: v.object({ processId: v.number(), commandId: v.optional(v.string()) }),
  handler: async (ctx, { ownerId, key, ...body }) => {
    const r = await call(ctx, { ownerId, key }, "POST", "/commands", { body: { ...body, detached: true } });
    return pick(r, ["processId", "commandId"]) as any;
  },
});

/**
 * State and output of a spawned command. Without offsets: the tail of the output. With `stdoutOffset` and
 * `stderrOffset` (start at 0, then pass `stdoutNextOffset` and `stderrNextOffset`): only the output written
 * since, with no gap and no repeat.
 */
export const commandStatus = action({
  args: {
    ...identity,
    processId: v.number(),
    tailBytes: v.optional(v.number()),
    stdoutOffset: v.optional(v.number()),
    stderrOffset: v.optional(v.number()),
  },
  returns: v.object({
    ...commandOutput,
    status: v.string(),
    running: v.boolean(),
    stdoutNextOffset: v.optional(v.number()),
    stderrNextOffset: v.optional(v.number()),
    more: v.optional(v.boolean()),
  }),
  handler: async (ctx, { ownerId, key, processId, ...query }) => {
    const r = await call(ctx, { ownerId, key }, "GET", `/commands/${Math.floor(processId)}`, { query });
    return pick(r, [...outputKeys, "status", "running", "stdoutNextOffset", "stderrNextOffset", "more"]) as any;
  },
});

/** Stop a spawned command and every process that it started. */
export const stopCommand = action({
  args: { ...identity, processId: v.number() },
  returns: v.object({ signaled: v.boolean() }),
  handler: async (ctx, { processId, ...ref }) => {
    const r = await call(ctx, ref, "DELETE", `/commands/${Math.floor(processId)}`);
    return { signaled: Boolean(r.signaled) };
  },
});

/** The commands that ran in the sandbox, newest first. Works while the sandbox is stopped. */
export const commandHistory = action({
  args: { ...identity, q: v.optional(v.string()), limit: v.optional(v.number()), cursor: v.optional(v.string()) },
  returns: v.object({ commands: v.array(v.any()), nextCursor: v.union(v.string(), v.null()) }),
  handler: async (ctx, { ownerId, key, ...query }) => {
    const r = await call(ctx, { ownerId, key }, "GET", "/command-history", { query });
    return { commands: r.commands ?? [], nextCursor: r.nextCursor ?? null };
  },
});

/** The stored output of one command, by its `commandId`. Read on from `nextOffset` until `done`. */
export const commandLogs = action({
  args: {
    ...identity,
    commandId: v.string(),
    stream: v.optional(v.union(v.literal("stdout"), v.literal("stderr"))),
    offset: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  returns: v.object({ data: v.string(), offset: v.number(), nextOffset: v.number(), size: v.number(), done: v.boolean() }),
  handler: async (ctx, { ownerId, key, commandId, ...query }) => {
    const r = await call(ctx, { ownerId, key }, "GET", `/command-history/${encodeURIComponent(commandId)}/logs`, { query });
    return pick(r, ["data", "offset", "nextOffset", "size", "done"]) as any;
  },
});

/** The processes in the sandbox, busiest first. A stopped sandbox gives its last stored sample. */
export const processes = action({
  args: identity,
  returns: v.object({ live: v.boolean(), total: v.number(), processes: v.array(v.any()) }),
  handler: async (ctx, args) => pick(await call(ctx, args, "GET", "/processes"), ["live", "total", "processes"]) as any,
});

// ---- Files. Paths resolve under /home/user (relative) or /tmp. ----

const encoding = v.optional(v.union(v.literal("utf8"), v.literal("base64")));
const fileEntry = v.object({
  name: v.string(),
  path: v.string(),
  isDir: v.boolean(),
  isSymlink: v.boolean(),
  size: v.number(),
  mode: v.string(),
  modifiedAt: v.string(),
});
const entryKeys = ["name", "path", "isDir", "isSymlink", "size", "mode", "modifiedAt"] as const;
const signedUrl = v.object({ url: v.string(), method: v.string(), path: v.string(), expiresAt: v.string() });
const urlKeys = ["url", "method", "path", "expiresAt"] as const;

/** Files up to 5 MiB. For a larger file, use `downloadUrl`. */
export const readFile = action({
  args: { ...identity, path: v.string(), encoding },
  returns: v.string(),
  handler: async (ctx, { ownerId, key, ...query }) =>
    (await call<{ content: string }>(ctx, { ownerId, key }, "GET", "/files", { query })).content,
});

/** Files up to 5 MiB. Missing folders are created. For a larger file, use `uploadUrl`. */
export const writeFile = action({
  args: { ...identity, path: v.string(), content: v.string(), encoding },
  returns: v.null(),
  handler: async (ctx, { ownerId, key, ...body }) => {
    await call(ctx, { ownerId, key }, "PUT", "/files", { body });
    return null;
  },
});

/** One level of a directory, sorted by name. Default: /home/user. */
export const listFiles = action({
  args: { ...identity, path: v.optional(v.string()) },
  returns: v.object({ path: v.string(), files: v.array(fileEntry), truncated: v.boolean() }),
  handler: async (ctx, { ownerId, key, ...query }) => {
    const r = await call(ctx, { ownerId, key }, "GET", "/files/list", { query });
    return { path: r.path, truncated: Boolean(r.truncated), files: r.files.map((f: object) => pick(f as any, entryKeys)) };
  },
});

export const fileInfo = action({
  args: { ...identity, path: v.string() },
  returns: fileEntry,
  handler: async (ctx, { ownerId, key, ...query }) =>
    pick(await call(ctx, { ownerId, key }, "GET", "/files/info", { query }), entryKeys) as any,
});

/** A directory needs `recursive: true`. */
export const deleteFile = action({
  args: { ...identity, path: v.string(), recursive: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { ownerId, key, ...query }) => {
    await call(ctx, { ownerId, key }, "DELETE", "/files", { query });
    return null;
  },
});

/** Missing parent directories are created. An existing directory is not an error. */
export const makeFolder = action({
  args: { ...identity, path: v.string(), mode: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { ownerId, key, ...body }) => {
    await call(ctx, { ownerId, key }, "POST", "/files/folder", { body });
    return null;
  },
});

export const moveFile = action({
  args: { ...identity, source: v.string(), destination: v.string(), overwrite: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { ownerId, key, ...body }) => {
    await call(ctx, { ownerId, key }, "POST", "/files/move", { body });
    return null;
  },
});

/** A signed URL that takes the file as the body of a PUT, with no API key. Any size. Treat it as a secret. */
export const uploadUrl = action({
  args: { ...identity, path: v.string(), ttlSeconds: v.optional(v.number()) },
  returns: signedUrl,
  handler: async (ctx, { ownerId, key, ...body }) =>
    pick(await call(ctx, { ownerId, key }, "POST", "/files/upload-url", { body }), urlKeys) as any,
});

/** A signed URL that gives the file to a GET, with no API key. Any size. Treat it as a secret. */
export const downloadUrl = action({
  args: { ...identity, path: v.string(), ttlSeconds: v.optional(v.number()) },
  returns: signedUrl,
  handler: async (ctx, { ownerId, key, ...body }) =>
    pick(await call(ctx, { ownerId, key }, "POST", "/files/download-url", { body }), urlKeys) as any,
});

// ---- Ports ----

/** Public HTTPS URL for a port inside the sandbox. Token-gated unless `public: true`. */
export const host = action({
  args: { ...identity, port: v.number(), public: v.optional(v.boolean()), title: v.optional(v.string()) },
  returns: v.object({ url: v.string() }),
  handler: async (ctx, { ownerId, key, ...body }) => {
    const r = await call(ctx, { ownerId, key }, "POST", "/host", { body: { ...body, public: body.public ?? false } });
    return { url: r.url };
  },
});

// ---- Coding agents inside the sandbox ----

/** Queue a task for a coding agent (Claude Code, Codex, pi, OpenCode, ...). Omit `provider` for the dashboard default. */
export const prompt = action({
  args: {
    ...identity,
    prompt: v.string(),
    provider: v.optional(v.string()),
    model: v.optional(v.string()),
    reasoningEffort: v.optional(v.string()),
    /** Fast mode: same model, faster output, billed at the provider's fast rate. */
    fast: v.optional(v.boolean()),
    speed: v.optional(v.union(v.literal("standard"), v.literal("fast"), v.literal("ultrafast"))),
    conversationId: v.optional(v.string()),
    newConversation: v.optional(v.boolean()),
  },
  returns: v.object({ promptId: v.string(), conversationId: v.union(v.string(), v.null()) }),
  handler: async (ctx, { ownerId, key, newConversation, ...body }) => {
    const r = await call(ctx, { ownerId, key }, "POST", "/prompt", {
      body: { ...body, ...(newConversation ? { new: true } : {}) },
    });
    return { promptId: r.promptId, conversationId: r.conversationId ?? null };
  },
});

export const promptStatus = action({
  args: { ...identity, promptId: v.string() },
  returns: v.any(),
  handler: async (ctx, { promptId, ...ref }) =>
    (await call(ctx, ref, "GET", `/prompts/${encodeURIComponent(promptId)}`)).promptRun,
});

/** The agent's work (prompts, responses, tool calls), oldest first from `cursor`. `type`: for example "prompt,response". */
export const events = action({
  args: {
    ...identity,
    cursor: v.optional(v.string()),
    limit: v.optional(v.number()),
    conversation: v.optional(v.string()),
    type: v.optional(v.string()),
  },
  returns: v.object({ events: v.array(v.any()), nextCursor: v.union(v.string(), v.null()) }),
  handler: async (ctx, { ownerId, key, ...query }) => {
    const r = await call(ctx, { ownerId, key }, "GET", "/events", {
      query: { sort: "asc", ...query, limit: Math.floor(query.limit ?? 100) },
    });
    return { events: r.events ?? [], nextCursor: r.pageInfo?.nextCursor ?? null };
  },
});

export const conversations = action({
  args: identity,
  returns: v.array(v.any()),
  handler: async (ctx, args) => (await call(ctx, args, "GET", "/conversations")).conversations ?? [],
});

/** Give a running turn a new message. The agent keeps what it was doing. */
export const steer = action({
  args: { ...identity, message: v.string(), conversation: v.optional(v.string()) },
  returns: v.any(),
  handler: async (ctx, { ownerId, key, ...body }) => await call(ctx, { ownerId, key }, "POST", "/steer", { body }),
});

/** Discard the running turn. */
export const interrupt = action({
  args: { ...identity, conversation: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { ownerId, key, ...query }) => {
    await call(ctx, { ownerId, key }, "POST", "/interrupt", { query });
    return null;
  },
});
