import fs from "node:fs";
import path from "node:path";

const CONFIG_NAME = "agent-efficiency.json";

export function isDir(filePath) {
  try {
    return fs.statSync(filePath).isDirectory();
  } catch {
    return false;
  }
}

export function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

export function configPath(root) {
  return path.join(root, ".cursor", CONFIG_NAME);
}

export function findRepoRoot(start = process.cwd()) {
  let current = path.resolve(start);
  while (true) {
    if (isFile(configPath(current))) return current;
    if (isFile(path.join(current, "package.json")) && isDir(path.join(current, ".git"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error(
    "Could not find the app repo root (looked for .cursor/agent-efficiency.json or package.json + .git).",
  );
}

export function pluginSkillsRoot(fromScriptsDir) {
  return path.resolve(fromScriptsDir, "../..");
}
