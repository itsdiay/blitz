import fs from "node:fs";
import path from "node:path";
import { defaultConfig, mergeConfig } from "./config.mjs";
import { detectGitHub } from "./github.mjs";
import { dependencyNames, detectPackageManager, hasScript, pickScript, readPackageJson } from "./package-json.mjs";
import { isDir, isFile, readJson } from "./root.mjs";

function walkFiles(root, { max = 400, ignore = defaultIgnore() } = {}) {
  const out = [];
  const stack = [root];
  while (stack.length && out.length < max) {
    const current = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (ignore.has(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        out.push(path.relative(root, full));
      }
    }
  }
  return out;
}

function defaultIgnore() {
  return new Set([
    ".git",
    "node_modules",
    "dist",
    "build",
    ".next",
    "coverage",
    ".turbo",
    ".yarn",
    "vendor",
  ]);
}

function readMaybe(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

function envPrefixFromName(name) {
  const slug = String(name || "APP")
    .replace(/@.*\//, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toUpperCase();
  return slug || "APP";
}

function findInfisicalAppDir(root, files) {
  const hits = files.filter((file) => file.endsWith(".infisical.json"));
  if (!hits.length) return null;
  const preferred = hits.find((file) => file.includes("apps/") && !file.startsWith("apps/web"));
  const chosen = preferred || hits[0];
  const dir = path.dirname(chosen);
  return dir === "." ? "." : dir;
}

function detectPorts(root, files, pkg) {
  const text = [
    readMaybe(path.join(root, "vite.config.ts")),
    readMaybe(path.join(root, "vite.config.js")),
    readMaybe(path.join(root, "vite.config.mjs")),
    ...files
      .filter((file) => /vite\.config\.(ts|js|mjs|cjs)$/.test(file))
      .slice(0, 4)
      .map((file) => readMaybe(path.join(root, file))),
    JSON.stringify(pkg.scripts || {}),
    readMaybe(path.join(root, ".env.example")),
    readMaybe(path.join(root, ".env.local.example")),
  ].join("\n");

  const ports = [...text.matchAll(/\bport['":=\s]+(\d{2,5})/gi)].map((match) => Number(match[1]));
  const webFromVite = ports.find((port) => port === 5173 || port === 5000 || port === 3000);
  const apiFromEnv = Number((text.match(/\bAPI_PORT=(\d+)/) || [])[1] || 0);
  const webPort = webFromVite || ports[0] || 5173;
  const apiPort = apiFromEnv || (webPort === 3000 ? 3001 : 3000);
  return { webPort, apiPort };
}

function detectSchemaPaths(files) {
  const paths = [];
  for (const file of files) {
    if (/(^|\/)schema\.prisma$/.test(file)) paths.push(file);
    if (/(^|\/)drizzle\.config\.(ts|js|mjs)$/.test(file)) {
      const dir = path.dirname(file);
      paths.push(file);
      paths.push(path.join(dir, "schema.ts"));
    }
    if (/(^|\/)db\/schema\.(ts|js)$/.test(file)) paths.push(file);
    if (/(^|\/)migrations\/.+\.(sql|ts)$/.test(file) && paths.filter((row) => row.includes("migrations")).length < 1) {
      paths.push(path.join(path.dirname(file), "**"));
    }
  }
  return [...new Set(paths)];
}

function detectWorkspaces(root, pkg, files) {
  const workspaces = [];
  const globs = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages || [];
  const dirs = new Set();
  if (isDir(path.join(root, "apps"))) {
    for (const name of fs.readdirSync(path.join(root, "apps"))) {
      if (isFile(path.join(root, "apps", name, "package.json"))) dirs.add(`apps/${name}`);
    }
  }
  for (const glob of globs) {
    const prefix = String(glob).replace(/\/\*$/, "");
    if (isDir(path.join(root, prefix))) {
      for (const name of fs.readdirSync(path.join(root, prefix))) {
        if (isFile(path.join(root, prefix, name, "package.json"))) dirs.add(`${prefix}/${name}`);
      }
    }
  }
  for (const dir of dirs) {
    const child = readJson(path.join(root, dir, "package.json"));
    workspaces.push({
      id: path.basename(dir),
      pathPrefix: `${dir}/`,
      typecheck: hasScript(child, "typecheck") ? `workspace:${dir}:typecheck` : null,
      test: hasScript(child, "test") ? `workspace:${dir}:test` : null,
    });
  }
  if (!workspaces.length && files.some((file) => file.startsWith("packages/"))) {
    workspaces.push({ id: "packages", pathPrefix: "packages/", typecheck: null, test: null });
  }
  return workspaces;
}

function detectOrm(files, deps) {
  if ([...files, ...deps].some((value) => String(value).includes("drizzle"))) return "drizzle";
  if (files.some((file) => file.endsWith("schema.prisma")) || deps.has("@prisma/client") || deps.has("prisma")) {
    return "prisma";
  }
  if (deps.has("typeorm")) return "typeorm";
  if (deps.has("@mikro-orm/core")) return "mikroorm";
  return null;
}

function detectFramework(files, deps) {
  if (deps.has("next") || files.some((file) => file.startsWith("app/") && file.endsWith("page.tsx"))) return "next";
  if (deps.has("vite") || files.some((file) => /vite\.config\./.test(file))) return "vite";
  if (deps.has("express")) return "express";
  if (deps.has("fastify")) return "fastify";
  return null;
}

function detectUsersTable(files, root) {
  const schemaFiles = files.filter((file) => /schema\.(ts|js|prisma)$/.test(file) || /models?\/.+\.(ts|js)$/.test(file));
  const blob = schemaFiles.slice(0, 8).map((file) => readMaybe(path.join(root, file))).join("\n");
  if (/\busers\b/.test(blob)) return "users";
  if (/\buser\b/.test(blob)) return "user";
  if (/\baccounts\b/.test(blob)) return "accounts";
  return "users";
}

function detectPlaywright(root, pkg, files) {
  const deps = dependencyNames(pkg);
  if (deps.has("playwright") || deps.has("@playwright/test") || deps.has("playwright-core")) return true;
  return files.some((file) => /playwright\.config\./.test(file));
}

function detectStartServices(pkg, ports) {
  const services = [];
  if (pickScript(pkg, ["dev:api", "dev:server", "start:api"])) {
    services.push({
      name: "api",
      port: ports.apiPort,
      command: `npm run ${pickScript(pkg, ["dev:api", "dev:server", "start:api"])}`,
      log: "/tmp/app-api.log",
    });
  }
  if (pickScript(pkg, ["dev:web", "dev:frontend", "start:web", "dev"])) {
    const webScript = pickScript(pkg, ["dev:web", "dev:frontend", "start:web"]) || "dev";
    services.push({
      name: "web",
      port: ports.webPort,
      command: `npm run ${webScript}`,
      log: "/tmp/app-web.log",
    });
  }
  return services;
}

export function detectStack(root) {
  const pkg = isFile(path.join(root, "package.json")) ? readPackageJson(root) : { scripts: {} };
  const files = walkFiles(root);
  const deps = dependencyNames(pkg);
  const packageManager = detectPackageManager(root);
  const ports = detectPorts(root, files, pkg);
  const github = detectGitHub(root);
  const infisicalDir = findInfisicalAppDir(root, files);
  const schemaPaths = detectSchemaPaths(files);
  const lint = pickScript(pkg, ["lint:errors", "lint"]);
  const extra = ["data-map:check", "maps:check", "compliance-tracker:check"].filter((name) => hasScript(pkg, name));
  const envPrefix = envPrefixFromName(pkg.name || path.basename(root));
  const orm = detectOrm(files, deps);
  const framework = detectFramework(files, deps);
  const usersTable = detectUsersTable(files, root);

  const config = mergeConfig(defaultConfig(), {
    packageManager,
    webOrigin: `http://localhost:${ports.webPort}`,
    apiOrigin: `http://localhost:${ports.apiPort}`,
    github,
    database: {
      localUrl: `postgresql://${process.env.USER || "ubuntu"}@127.0.0.1:5432/app_dev`,
    },
    seed: { usersTable },
    secrets: infisicalDir
      ? { kind: "infisical", appDir: infisicalDir, envPrefix }
      : isFile(path.join(root, ".env.example"))
        ? { kind: "dotenv", appDir: ".", envPrefix }
        : { kind: "none", appDir: ".", envPrefix },
    checks: {
      extra,
      typecheck: pickScript(pkg, ["typecheck", "tsc"]) || "typecheck",
      lint: lint || "lint",
      test: pickScript(pkg, ["test"]) || "test",
      build: pickScript(pkg, ["build"]) || "build",
    },
    workspaces: detectWorkspaces(root, pkg, files),
    schemaPaths,
    start: {
      services: detectStartServices(pkg, ports).map((service) => ({
        ...service,
        command: service.command.replace(/^npm run /, packageManager === "yarn" ? "yarn " : packageManager === "pnpm" ? "pnpm run " : packageManager === "bun" ? "bun run " : "npm run "),
      })),
    },
    envLocal: [
      {
        path: infisicalDir ? path.join(infisicalDir, ".env.local") : ".env.local",
        keys: {
          DATABASE_URL: `postgresql://${process.env.USER || "ubuntu"}@127.0.0.1:5432/app_dev`,
          PORT: String(ports.apiPort),
        },
      },
    ],
  });

  const questions = [];
  if (!config.database.productionHosts.length) {
    questions.push({
      id: "productionHosts",
      prompt: "Production Postgres host substring(s) to refuse for seed/migrate (comma-separated). Leave empty to refuse every non-localhost host.",
      path: "database.productionHosts",
    });
  }
  questions.push({
    id: "roles",
    prompt: "Local fixture roles (default admin/member/viewer). Override emails if this app uses a different domain.",
    path: "roles",
  });
  questions.push({
    id: "ports",
    prompt: `Web origin (${config.webOrigin}) and API origin (${config.apiOrigin}).`,
    path: "webOrigin",
  });

  return {
    config,
    found: {
      packageManager,
      framework,
      orm,
      playwright: detectPlaywright(root, pkg, files),
      infisical: Boolean(infisicalDir),
      github,
      schemaPaths,
      files: files.length,
    },
    questions,
  };
}
