/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    account: {
      deleteSnapshot: FunctionReference<
        "action",
        "internal",
        { name: string },
        null,
        Name
      >;
      getSnapshot: FunctionReference<
        "action",
        "internal",
        { name: string },
        {
          createdAt?: string;
          error?: string;
          name: string;
          sizeBytes?: number;
          sourceSandboxId?: string;
          status: string;
          type?: string;
        },
        Name
      >;
      limits: FunctionReference<"action", "internal", {}, any, Name>;
      listRemote: FunctionReference<
        "action",
        "internal",
        {
          cursor?: string;
          labels?: Record<string, string>;
          limit?: number;
          namePrefix?: string;
          state?: string;
        },
        {
          nextCursor: string | null;
          sandboxes: Array<{
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          }>;
        },
        Name
      >;
      listSnapshots: FunctionReference<
        "action",
        "internal",
        { namePrefix?: string },
        Array<{
          createdAt?: string;
          error?: string;
          name: string;
          sizeBytes?: number;
          sourceSandboxId?: string;
          status: string;
          type?: string;
        }>,
        Name
      >;
      saveSnapshot: FunctionReference<
        "action",
        "internal",
        { key: string; name: string; ownerId: string },
        {
          createdAt?: string;
          error?: string;
          name: string;
          sizeBytes?: number;
          sourceSandboxId?: string;
          status: string;
          type?: string;
        },
        Name
      >;
    };
    exec: {
      commandHistory: FunctionReference<
        "action",
        "internal",
        {
          cursor?: string;
          key: string;
          limit?: number;
          ownerId: string;
          q?: string;
        },
        { commands: Array<any>; nextCursor: string | null },
        Name
      >;
      commandLogs: FunctionReference<
        "action",
        "internal",
        {
          commandId: string;
          key: string;
          limit?: number;
          offset?: number;
          ownerId: string;
          stream?: "stdout" | "stderr";
        },
        {
          data: string;
          done: boolean;
          nextOffset: number;
          offset: number;
          size: number;
        },
        Name
      >;
      commandStatus: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          ownerId: string;
          processId: number;
          stderrOffset?: number;
          stdoutOffset?: number;
          tailBytes?: number;
        },
        {
          exitCode: number | null;
          more?: boolean;
          oomKilled?: boolean;
          running: boolean;
          signal?: string | null;
          status: string;
          stderr: string;
          stderrNextOffset?: number;
          stderrTruncated?: boolean;
          stdout: string;
          stdoutNextOffset?: number;
          stdoutTruncated?: boolean;
        },
        Name
      >;
      conversations: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        Array<any>,
        Name
      >;
      deleteFile: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; path: string; recursive?: boolean },
        null,
        Name
      >;
      downloadUrl: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; path: string; ttlSeconds?: number },
        { expiresAt: string; method: string; path: string; url: string },
        Name
      >;
      events: FunctionReference<
        "action",
        "internal",
        {
          conversation?: string;
          cursor?: string;
          key: string;
          limit?: number;
          ownerId: string;
          type?: string;
        },
        { events: Array<any>; nextCursor: string | null },
        Name
      >;
      exec: FunctionReference<
        "action",
        "internal",
        {
          command: string;
          cwd?: string;
          env?: Record<string, string>;
          key: string;
          ownerId: string;
          stdin?: string;
          timeoutSeconds?: number;
          user?: string;
        },
        {
          commandId?: string;
          exitCode: number | null;
          oomKilled?: boolean;
          signal?: string | null;
          stderr: string;
          stderrTruncated?: boolean;
          stdout: string;
          stdoutTruncated?: boolean;
          timedOut: boolean;
        },
        Name
      >;
      fileInfo: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; path: string },
        {
          isDir: boolean;
          isSymlink: boolean;
          mode: string;
          modifiedAt: string;
          name: string;
          path: string;
          size: number;
        },
        Name
      >;
      host: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          ownerId: string;
          port: number;
          public?: boolean;
          title?: string;
        },
        { url: string },
        Name
      >;
      interrupt: FunctionReference<
        "action",
        "internal",
        { conversation?: string; key: string; ownerId: string },
        null,
        Name
      >;
      listFiles: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; path?: string },
        {
          files: Array<{
            isDir: boolean;
            isSymlink: boolean;
            mode: string;
            modifiedAt: string;
            name: string;
            path: string;
            size: number;
          }>;
          path: string;
          truncated: boolean;
        },
        Name
      >;
      makeFolder: FunctionReference<
        "action",
        "internal",
        { key: string; mode?: string; ownerId: string; path: string },
        null,
        Name
      >;
      moveFile: FunctionReference<
        "action",
        "internal",
        {
          destination: string;
          key: string;
          overwrite?: boolean;
          ownerId: string;
          source: string;
        },
        null,
        Name
      >;
      processes: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        { live: boolean; processes: Array<any>; total: number },
        Name
      >;
      prompt: FunctionReference<
        "action",
        "internal",
        {
          conversationId?: string;
          fast?: boolean;
          key: string;
          model?: string;
          newConversation?: boolean;
          ownerId: string;
          prompt: string;
          provider?: string;
          reasoningEffort?: string;
          speed?: "standard" | "fast" | "ultrafast";
        },
        { conversationId: string | null; promptId: string },
        Name
      >;
      promptStatus: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; promptId: string },
        any,
        Name
      >;
      readFile: FunctionReference<
        "action",
        "internal",
        {
          encoding?: "utf8" | "base64";
          key: string;
          ownerId: string;
          path: string;
        },
        string,
        Name
      >;
      spawn: FunctionReference<
        "action",
        "internal",
        {
          command: string;
          cwd?: string;
          env?: Record<string, string>;
          key: string;
          ownerId: string;
          user?: string;
        },
        { commandId?: string; processId: number },
        Name
      >;
      steer: FunctionReference<
        "action",
        "internal",
        {
          conversation?: string;
          key: string;
          message: string;
          ownerId: string;
        },
        any,
        Name
      >;
      stopCommand: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; processId: number },
        { signaled: boolean },
        Name
      >;
      uploadUrl: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; path: string; ttlSeconds?: number },
        { expiresAt: string; method: string; path: string; url: string },
        Name
      >;
      writeFile: FunctionReference<
        "action",
        "internal",
        {
          content: string;
          encoding?: "utf8" | "base64";
          key: string;
          ownerId: string;
          path: string;
        },
        null,
        Name
      >;
    };
    lifecycle: {
      create: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          options?: {
            env?: Record<string, string>;
            environment?: string;
            failFast?: boolean;
            files?: Array<{
              content: string;
              encoding?: "utf8" | "base64";
              path: string;
            }>;
            from?: string;
            keepFiles?: boolean;
            labels?: Record<string, string>;
            monitoring?: boolean;
            name?: string;
            network?: {
              allow?: Array<string>;
              inbound?: "open" | "boat-only";
              inboundAllow?: Array<string>;
              mode?: "open" | "deny" | "allow" | "environment";
            };
            noEnv?: boolean;
            org?: string;
            setupScript?: string;
            snapshots?: boolean;
            ttlSeconds?: number | null;
            type?: "small" | "default" | "large" | "xlarge";
            visibility?: "private" | "shared";
          };
          ownerId: string;
        },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      destroy: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        null,
        Name
      >;
      fork: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          newKey: string;
          options?: {
            env?: Record<string, string>;
            environment?: string;
            failFast?: boolean;
            keepFiles?: boolean;
            labels?: Record<string, string>;
            monitoring?: boolean;
            network?: {
              allow?: Array<string>;
              inbound?: "open" | "boat-only";
              inboundAllow?: Array<string>;
              mode?: "open" | "deny" | "allow" | "environment";
            };
            noEnv?: boolean;
            ttlSeconds?: number | null;
            type?: "small" | "default" | "large" | "xlarge";
          };
          ownerId: string;
        },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      getNetwork: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        {
          allow?: Array<string>;
          inbound?: string;
          inboundAllow?: Array<string>;
          mode?: string;
          status?: string;
          updatedAt?: string | null;
        },
        Name
      >;
      recover: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        null,
        Name
      >;
      refresh: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      resume: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          options?: {
            env?: Record<string, string>;
            environment?: string;
            failFast?: boolean;
            noEnv?: boolean;
            ttlSeconds?: number | null;
            type?: "small" | "default" | "large" | "xlarge";
          };
          ownerId: string;
        },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      setNetwork: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          ownerId: string;
          policy: {
            allow?: Array<string>;
            inbound?: "open" | "boat-only";
            inboundAllow?: Array<string>;
            mode?: "open" | "deny" | "allow" | "environment";
          };
        },
        {
          allow?: Array<string>;
          inbound?: string;
          inboundAllow?: Array<string>;
          mode?: string;
          status?: string;
          updatedAt?: string | null;
        },
        Name
      >;
      share: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        {
          restartRequired: boolean;
          sandbox: {
            key: string;
            lastError?: string;
            ownerId: string;
            sandbox?: {
              access?: string;
              archiveAfter?: string | null;
              createdAt?: string | null;
              createdBy?: string | null;
              createdById?: string | null;
              degradedSince?: string | null;
              environment?: string | null;
              error?: string | null;
              health?: string;
              healthReason?: string | null;
              hydrated?: boolean;
              id: string;
              ip?: string | null;
              labels?: Record<string, string>;
              memoryGB?: number;
              monitoring?: boolean;
              name: string;
              network?: {
                allow?: Array<string>;
                inbound?: string;
                inboundAllow?: Array<string>;
                mode?: string;
                status?: string;
                updatedAt?: string | null;
              };
              setupError?: string | null;
              setupStatus?: string | null;
              snapshotAvailable?: boolean;
              snapshotCompletedAt?: string | null;
              snapshots?: boolean;
              sshEndpoint?: string | null;
              state: string;
              stoppedAt?: string | null;
              subdomain?: string | null;
              ttlSeconds?: number | null;
              type?: string;
              updatedAt?: string | null;
              url?: string | null;
              vcpu?: number;
              visibility?: string | null;
            };
            sandboxId?: string;
            state: string;
            updatedAt: number;
          };
        },
        Name
      >;
      stop: FunctionReference<
        "action",
        "internal",
        { force?: boolean; key: string; ownerId: string },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      unshare: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      update: FunctionReference<
        "action",
        "internal",
        {
          key: string;
          name?: string;
          ownerId: string;
          subdomain?: string;
          ttlSeconds?: number | null;
        },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        },
        Name
      >;
      usage: FunctionReference<
        "action",
        "internal",
        { key: string; ownerId: string; since?: string; until?: string },
        {
          billingMultiplier: number;
          dollars: number;
          running: boolean;
          sandboxType: string;
          seconds: number;
          secondsPerDollar: number;
          since: string;
          until: string;
        },
        Name
      >;
    };
    sandboxes: {
      get: FunctionReference<
        "query",
        "internal",
        { key: string; ownerId: string },
        {
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        } | null,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { labels?: Record<string, string>; limit?: number; ownerId: string },
        Array<{
          key: string;
          lastError?: string;
          ownerId: string;
          sandbox?: {
            access?: string;
            archiveAfter?: string | null;
            createdAt?: string | null;
            createdBy?: string | null;
            createdById?: string | null;
            degradedSince?: string | null;
            environment?: string | null;
            error?: string | null;
            health?: string;
            healthReason?: string | null;
            hydrated?: boolean;
            id: string;
            ip?: string | null;
            labels?: Record<string, string>;
            memoryGB?: number;
            monitoring?: boolean;
            name: string;
            network?: {
              allow?: Array<string>;
              inbound?: string;
              inboundAllow?: Array<string>;
              mode?: string;
              status?: string;
              updatedAt?: string | null;
            };
            setupError?: string | null;
            setupStatus?: string | null;
            snapshotAvailable?: boolean;
            snapshotCompletedAt?: string | null;
            snapshots?: boolean;
            sshEndpoint?: string | null;
            state: string;
            stoppedAt?: string | null;
            subdomain?: string | null;
            ttlSeconds?: number | null;
            type?: string;
            updatedAt?: string | null;
            url?: string | null;
            vcpu?: number;
            visibility?: string | null;
          };
          sandboxId?: string;
          state: string;
          updatedAt: number;
        }>,
        Name
      >;
    };
  };
