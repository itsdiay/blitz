import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson } from "./root.mjs";

export function readPackageJson(root) {
  return readJson(path.join(root, "package.json"));
}

export function addPackageScripts(root, scripts) {
  const file = path.join(root, "package.json");
  const pkg = readJson(file);
  pkg.scripts = pkg.scripts || {};
  const added = [];
  const skipped = [];
  for (const [name, command] of Object.entries(scripts)) {
    if (pkg.scripts[name] && pkg.scripts[name] !== command) {
      skipped.push({ name, existing: pkg.scripts[name], wanted: command });
      continue;
    }
    if (!pkg.scripts[name]) added.push(name);
    pkg.scripts[name] = command;
  }
  writeJson(file, pkg);
  return { added, skipped };
}

export function hasScript(pkg, name) {
  return Boolean(pkg?.scripts?.[name]);
}

export function pickScript(pkg, names) {
  return names.find((name) => hasScript(pkg, name)) || null;
}

export function detectPackageManager(root) {
  if (fs.existsSync(path.join(root, "yarn.lock")) || fs.existsSync(path.join(root, ".yarnrc.yml"))) {
    return "yarn";
  }
  if (fs.existsSync(path.join(root, "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(root, "bun.lockb")) || fs.existsSync(path.join(root, "bun.lock"))) {
    return "bun";
  }
  if (fs.existsSync(path.join(root, "package-lock.json"))) return "npm";
  return "npm";
}

export function dependencyNames(pkg) {
  return new Set([
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
    ...Object.keys(pkg.optionalDependencies || {}),
  ]);
}
