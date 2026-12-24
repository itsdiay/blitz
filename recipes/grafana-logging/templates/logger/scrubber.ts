export const SENSITIVE_LOG_KEYS: ReadonlySet<string> = new Set([
  "email",
  "useremail",
  "phone",
  "phonenumber",
  "ssn",
  "sin",
  "password",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
  "setcookie",
  "secret",
  "secretaccesskey",
  "apikey",
  "clientsecret",
  "privatekey",
  "databaseurl",
  "redisurl",
]);

const DEFAULT_MAX_TEXT_LENGTH = 400;
const STACK_MAX_LENGTH = 2000;
const MAX_DEPTH = 5;
const REDACTED = "[redacted]";
const TRUNCATED_SUFFIX = "… [truncated]";

const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]+/g;
const API_KEY_PREFIX_PATTERN = /\b(?:sk|glc|rk|pk)_[A-Za-z0-9_-]{12,}/g;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SSN_SIN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/g;
const PHONE_PATTERN = /(?<!\d)(?:\+?1[-.\s]?)?(?:\(\d{3}\)[-.\s]?|\d{3}[-.\s])\d{3}[-.\s]\d{4}\b/g;

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[_-]/g, "");
}

export function scrubText(input: string, options?: { maxLength?: number }): string {
  const maxLength =
    typeof options?.maxLength === "number" && options.maxLength > 0
      ? options.maxLength
      : DEFAULT_MAX_TEXT_LENGTH;

  const scrubbed = input
    .replace(BEARER_PATTERN, "Bearer [redacted]")
    .replace(JWT_PATTERN, "[redacted-jwt]")
    .replace(API_KEY_PREFIX_PATTERN, "[redacted-key]")
    .replace(EMAIL_PATTERN, "[redacted-email]")
    .replace(SSN_SIN_PATTERN, "[redacted-id]")
    .replace(PHONE_PATTERN, "[redacted-phone]");

  return scrubbed.length > maxLength ? `${scrubbed.slice(0, maxLength)}${TRUNCATED_SUFFIX}` : scrubbed;
}

function scrubValue(key: string, value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (key && SENSITIVE_LOG_KEYS.has(normalizeKey(key))) {
    return value === undefined ? undefined : REDACTED;
  }
  if (typeof value === "string") {
    return scrubText(value, key === "stack" ? { maxLength: STACK_MAX_LENGTH } : undefined);
  }
  if (value === null || typeof value !== "object" || value instanceof Date) return value;
  if (seen.has(value)) return "[circular]";
  if (depth > MAX_DEPTH) return "[truncated-depth]";

  seen.add(value);
  try {
    if (value instanceof Error) {
      return {
        name: scrubText(value.name),
        message: scrubText(value.message),
        ...(value.stack ? { stack: scrubText(value.stack, { maxLength: STACK_MAX_LENGTH }) } : {}),
      };
    }
    if (Array.isArray(value)) {
      return value.map((item) => scrubValue("", item, depth + 1, seen));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = scrubValue(k, v, depth + 1, seen);
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

export function scrubContext(context: Record<string, unknown>): Record<string, unknown> {
  const seen = new WeakSet<object>();
  seen.add(context);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    out[key] = scrubValue(key, value, 1, seen);
  }
  return out;
}
