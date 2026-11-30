const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export class DatabaseUrlGuardError extends Error {
  constructor(message) {
    super(message);
    this.name = "DatabaseUrlGuardError";
  }
}

export function parseDatabaseUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch {
    return null;
  }
}

export function hostnameFromDatabaseUrl(url) {
  return parseDatabaseUrl(url)?.hostname?.toLowerCase() || null;
}

export function isLocalDatabaseUrl(url) {
  const trimmed = String(url || "").trim();
  if (!trimmed) return false;
  if (/127\.0\.0\.1|localhost|host=\/var\/run\/postgresql|host=\/run\/postgresql/i.test(trimmed)) {
    const parsed = parseDatabaseUrl(trimmed);
    if (!parsed) return true;
    const host = (parsed.hostname || "").toLowerCase();
    const socket = parsed.searchParams.get("host") || "";
    if (LOCAL_HOSTS.has(host) || host === "" || socket.startsWith("/")) return true;
  }
  const parsed = parseDatabaseUrl(trimmed);
  if (!parsed) return false;
  const host = (parsed.hostname || "").toLowerCase();
  const socket = parsed.searchParams.get("host") || "";
  if (LOCAL_HOSTS.has(host)) return true;
  if (
    !host
    && (socket.startsWith("/var/run/postgresql")
      || socket.startsWith("/run/postgresql")
      || socket === ""
      || socket === "/tmp")
  ) {
    return true;
  }
  return false;
}

export function hostMatches(host, patterns) {
  const value = String(host || "").toLowerCase();
  if (!value) return false;
  return (patterns || []).some((pattern) => {
    const needle = String(pattern || "").toLowerCase().trim();
    if (!needle) return false;
    if (needle.startsWith(".")) return value.endsWith(needle) || value.includes(needle);
    return value === needle || value.endsWith(`.${needle}`) || value.includes(needle);
  });
}

export function isProductionDatabaseUrl(url, productionHosts = []) {
  const trimmed = String(url || "").trim();
  if (!trimmed) return false;
  if (isLocalDatabaseUrl(trimmed)) return false;
  const host = hostnameFromDatabaseUrl(trimmed) || "";
  if (hostMatches(host, productionHosts)) return true;
  return Boolean(host);
}

export function hostedMigrateAllowed(allowEnv = ["RENDER"]) {
  return (allowEnv || []).some((name) => {
    const value = String(process.env[name] || "").toLowerCase();
    return value === "1" || value === "true";
  });
}

export function resolveDatabaseUrl(url) {
  return String(
    url || process.env.DATABASE_URL_READONLY || process.env.DATABASE_URL || process.env.DATABASE_DIRECT_URL || "",
  ).trim();
}

export function assertLocalDatabaseUrl(url, productionHosts = []) {
  const trimmed = resolveDatabaseUrl(url);
  if (!trimmed) {
    throw new DatabaseUrlGuardError("DATABASE_URL is required.");
  }
  if (!isLocalDatabaseUrl(trimmed) || isProductionDatabaseUrl(trimmed, productionHosts)) {
    throw new DatabaseUrlGuardError(
      "Refusing write: DATABASE_URL is not localhost. Seed, migrate, and schema push run against local Postgres only.",
    );
  }
  return trimmed;
}

export function assertMigrationAllowed(url, { productionHosts = [], hostedMigrateAllowEnv = ["RENDER"] } = {}) {
  const trimmed = resolveDatabaseUrl(url);
  if (!trimmed) {
    throw new DatabaseUrlGuardError("DATABASE_URL is required for migrations.");
  }
  if (isLocalDatabaseUrl(trimmed)) return trimmed;
  if (hostedMigrateAllowed(hostedMigrateAllowEnv)) return trimmed;
  throw new DatabaseUrlGuardError(
    "Refusing migrate: host is not localhost. Hosted SQL runs only when a deploy env flag is set (see hostedMigrateAllowEnv).",
  );
}

export function databaseNameFromUrl(url) {
  const parsed = parseDatabaseUrl(url);
  if (!parsed) return "app_dev";
  return decodeURIComponent(parsed.pathname.replace(/^\//, "") || "app_dev").split("?")[0] || "app_dev";
}

export function databaseUserFromUrl(url) {
  const parsed = parseDatabaseUrl(url);
  if (!parsed) return process.env.USER || "ubuntu";
  return decodeURIComponent(parsed.username || process.env.USER || "ubuntu");
}

export function databasePortFromUrl(url) {
  const parsed = parseDatabaseUrl(url);
  return Number(parsed?.port || 5432);
}
