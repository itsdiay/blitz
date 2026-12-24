import { AsyncLocalStorage } from "node:async_hooks";
import type { LoggerContext } from "@<scope>/logger";

export type ProcessRole = "api" | "worker" | "all";

export type AmbientLogContext = {
  requestId?: string;
  flow?: string;
  flowId?: string;
  errorRef?: string;
  processRole?: ProcessRole;
  release?: string;
  route?: string;
};

const storage = new AsyncLocalStorage<{ explicit: AmbientLogContext }>();
let defaultProcessRole: ProcessRole = "api";

const ERROR_REF_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ERROR_REF_RE = /^ERR-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

export function setDefaultProcessRole(role: ProcessRole): void {
  defaultProcessRole = role;
}

export function releaseShaFromEnv(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const raw = env.RAILWAY_GIT_COMMIT_SHA || env.GIT_COMMIT_SHA || "";
  const cleaned = String(raw).trim();
  return cleaned ? cleaned.slice(0, 8) : undefined;
}

export function mintServerErrorReference(random: () => number = Math.random): string {
  const chunk = () =>
    Array.from(
      { length: 4 },
      () => ERROR_REF_ALPHABET[Math.floor(random() * ERROR_REF_ALPHABET.length)] ?? "0",
    ).join("");
  return `ERR-${chunk()}-${chunk()}`;
}

export function isServerErrorReference(value: unknown): value is string {
  return typeof value === "string" && ERROR_REF_RE.test(value.trim());
}

export function withLogContext<T>(patch: AmbientLogContext, fn: () => T): T {
  const parent = storage.getStore();
  return storage.run({ explicit: { ...(parent?.explicit ?? {}), ...patch } }, fn);
}

export function patchLogContext(patch: AmbientLogContext): void {
  const store = storage.getStore();
  if (!store) return;
  for (const [key, value] of Object.entries(patch) as Array<[keyof AmbientLogContext, unknown]>) {
    if (value !== undefined) {
      (store.explicit as Record<string, unknown>)[key] = value;
    }
  }
}

export function currentLogContext(): LoggerContext {
  const store = storage.getStore();
  const release = releaseShaFromEnv();
  const base: AmbientLogContext = {
    processRole: defaultProcessRole,
    ...(release ? { release } : {}),
  };
  return store ? { ...base, ...store.explicit } : base;
}
