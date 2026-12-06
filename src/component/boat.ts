import { ConvexError } from "convex/values";
import { env } from "./_generated/server.js";

export const DEFAULT_API_URL = "https://boat.dev/api/v1";

/** `error.data` of every failed boat call. A ConvexError keeps its data across the component boundary and to clients. */
export type BoatErrorData = { boat: true; status: number; code: string; message: string };

export function boatError(status: number, code: string, message: string) {
  return new ConvexError<BoatErrorData>({ boat: true, status, code, message });
}

/** The boat error data of a thrown value, or null when boat did not cause it. */
export function boatErrorData(error: unknown): BoatErrorData | null {
  const data = error instanceof ConvexError ? (error.data as Partial<BoatErrorData> | undefined) : undefined;
  return data && typeof data === "object" && data.boat === true ? (data as BoatErrorData) : null;
}

export type BoatSandbox = {
  id: string;
  /** Absent on a `cancelled` sandbox, which boat reports with only id, state and error. */
  name?: string;
  state: string;
  [key: string]: unknown;
};

type Query = Record<string, string | number | boolean | string[] | undefined>;

/** Calls the boat public API. Reads the key per call: module scope runs at deploy analysis, where env is unset. */
export async function boat<T = Record<string, unknown>>(
  method: string,
  path: string,
  options: { body?: unknown; headers?: Record<string, string>; query?: Query } = {},
): Promise<T> {
  const url = new URL((env.BOAT_API_URL ?? DEFAULT_API_URL).replace(/\/$/, "") + path);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) url.searchParams.append(key, String(item));
    }
  }
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${env.BOAT_API_KEY}`,
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { message: text.slice(0, 500) };
  }
  if (!response.ok || json.ok === false) {
    // boat answers either { code, message } or { error: "code", message } or { error: { code, message } }.
    const error = (typeof json.error === "object" && json.error ? json.error : {}) as Record<string, unknown>;
    throw boatError(
      response.status,
      String(json.code ?? error.code ?? (typeof json.error === "string" ? json.error : "boat_api_error")),
      String(json.message ?? error.message ?? response.statusText),
    );
  }
  return json as T;
}

export const sandboxPath = (sandboxId: string, suffix = "") =>
  `/sandboxes/${encodeURIComponent(sandboxId)}${suffix}`;

/** Copy the named keys that are not undefined. boat payloads are extensible and Convex validators are strict. */
export function pick<K extends string>(source: Record<string, unknown>, keys: readonly K[]) {
  const out: Record<string, unknown> = {};
  for (const key of keys) if (source[key] !== undefined) out[key] = source[key];
  return out as { [P in K]?: any };
}

const STRINGS = [
  "url",
  "ip",
  "sshEndpoint",
  "subdomain",
  "archiveAfter",
  "createdAt",
  "updatedAt",
  "stoppedAt",
  "snapshotCompletedAt",
  "setupStatus",
  "setupError",
  "healthReason",
  "degradedSince",
  "createdBy",
  "createdById",
  "error",
  "environment",
  "visibility",
] as const;
/** Never null in the cache: null from boat means unset. */
const ENUMS = ["type", "health", "access"] as const;
const BOOLEANS = ["snapshotAvailable", "snapshots", "monitoring", "hydrated"] as const;
const NUMBERS = ["vcpu", "memoryGB"] as const;

/**
 * Keep only the fields the schema caches. `cachedName` stands in for the name that boat leaves out of a
 * `cancelled` sandbox.
 */
export function summarize(sandbox: BoatSandbox, cachedName = "") {
  const out: Record<string, unknown> = {
    id: sandbox.id,
    name: typeof sandbox.name === "string" ? sandbox.name : cachedName,
    state: sandbox.state,
  };
  for (const key of STRINGS) {
    if (typeof sandbox[key] === "string" || sandbox[key] === null) out[key] = sandbox[key];
  }
  for (const key of ENUMS) if (typeof sandbox[key] === "string") out[key] = sandbox[key];
  for (const key of BOOLEANS) if (typeof sandbox[key] === "boolean") out[key] = sandbox[key];
  for (const key of NUMBERS) if (typeof sandbox[key] === "number") out[key] = sandbox[key];
  if (typeof sandbox.ttlSeconds === "number" || sandbox.ttlSeconds === null) out.ttlSeconds = sandbox.ttlSeconds;
  if (sandbox.labels && typeof sandbox.labels === "object") out.labels = sandbox.labels;
  if (sandbox.network && typeof sandbox.network === "object") out.network = network(sandbox.network);
  return out as { id: string; name: string; state: string } & Record<string, any>;
}

/** The cached shape of a network policy. */
export function network(policy: object) {
  return pick(policy as Record<string, unknown>, ["mode", "allow", "status", "inbound", "inboundAllow", "updatedAt"]);
}

/** States of a create, fork or resume on its way to a machine. boat cancels a create or fork with no machine. */
export const STARTING = new Set(["init", "provisioning", "provisioned", "cloning"]);

/** States a sandbox passes through on its way to a settled one. */
export const TRANSITIONAL = new Set(["creating", ...STARTING, "archiving"]);

/** Component states of a record whose sandbox boat no longer has. Only `destroy` works on them. */
export const GONE = new Set(["cancelled", "deleted"]);

/** boat has no such sandbox. Any other 404, such as one from a wrong BOAT_API_URL, says nothing about it. */
export function isNotFound(error: unknown) {
  const data = boatErrorData(error);
  return data?.status === 404 && (data.code === "not_found" || data.code === "sandbox_not_found");
}

export function errorMessage(error: unknown): string {
  const data = boatErrorData(error);
  const message = data ? `boat API ${data.status} ${data.code}: ${data.message}` : String((error as Error)?.message ?? error);
  return message.slice(0, 2_000);
}
