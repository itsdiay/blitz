import fs from "node:fs";
import path from "node:path";
import { configPath, readJson, writeJson } from "./root.mjs";

export const DEFAULT_ROLES = [
  { key: "admin", email: "admin@local.test", role: "admin", firstName: "Ada", lastName: "Admin" },
  { key: "member", email: "member@local.test", role: "member", firstName: "Morgan", lastName: "Member" },
  { key: "viewer", email: "viewer@local.test", role: "viewer", firstName: "Vic", lastName: "Viewer" },
];

export function defaultConfig() {
  return {
    packageManager: "npm",
    webOrigin: "http://localhost:5173",
    apiOrigin: "http://localhost:3000",
    github: { owner: "", repo: "" },
    roles: DEFAULT_ROLES.map((row) => ({ ...row })),
    database: {
      localUrl: "postgresql://127.0.0.1:5432/app_dev",
      productionHosts: [],
      hostedMigrateAllowEnv: ["RENDER"],
      countsTables: ["users"],
      migrationsTable: "schema_migrations",
    },
    seed: {
      usersTable: "users",
      emailColumn: "email",
      roleColumn: "role",
      firstNameColumn: "first_name",
      lastNameColumn: "last_name",
      passwordColumn: null,
    },
    login: {
      kind: "http-password",
      passwordPath: "/api/auth/login",
      startPath: "/api/auth/start",
      verifyPath: "/api/auth/verify-code",
      sessionPath: "/api/auth",
      authDir: "/tmp/app-auth",
    },
    secrets: {
      kind: "none",
      appDir: ".",
      envPrefix: "",
    },
    checks: {
      extra: [],
      typecheck: "typecheck",
      lint: "lint",
      test: "test",
      build: "build",
    },
    workspaces: [],
    schemaPaths: [],
    shot: {
      themeStorageKey: null,
      signedInReady: null,
      artifactsDir: "/opt/cursor/artifacts",
      desktop: { width: 1440, height: 900 },
      mobile: { width: 390, height: 844 },
    },
    start: {
      services: [],
    },
    envLocal: [],
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function mergeConfig(base, overlay) {
  if (Array.isArray(overlay)) return overlay.slice();
  if (!isPlainObject(overlay)) return overlay === undefined ? base : overlay;
  const out = isPlainObject(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(overlay)) {
    out[key] = mergeConfig(out[key], value);
  }
  return out;
}

export function loadConfig(root) {
  const file = configPath(root);
  if (!fs.existsSync(file)) {
    throw new Error(`Missing ${path.relative(root, file)}. Run /agent-efficiency first.`);
  }
  return mergeConfig(defaultConfig(), readJson(file));
}

export function saveConfig(root, config) {
  writeJson(configPath(root), config);
}

export function getPath(object, dotted) {
  return String(dotted || "")
    .split(".")
    .filter(Boolean)
    .reduce((current, key) => (current == null ? current : current[key]), object);
}

export function runCommandFor(packageManager, scriptName, extraArgs = []) {
  const args = extraArgs.map((part) => JSON.stringify(part)).join(" ");
  const suffix = args ? ` -- ${args}` : "";
  switch (packageManager) {
    case "yarn":
      return extraArgs.length ? `yarn ${scriptName} ${extraArgs.join(" ")}` : `yarn ${scriptName}`;
    case "pnpm":
      return `pnpm run ${scriptName}${suffix}`;
    case "bun":
      return `bun run ${scriptName}${suffix}`;
    default:
      return `npm run ${scriptName}${suffix}`;
  }
}

export function packageManagerInstall(packageManager) {
  switch (packageManager) {
    case "yarn":
      return "corepack enable && yarn install --immutable";
    case "pnpm":
      return "corepack enable && pnpm install --frozen-lockfile";
    case "bun":
      return "bun install --frozen-lockfile";
    default:
      return "npm ci";
  }
}
