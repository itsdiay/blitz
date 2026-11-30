#!/usr/bin/env node
import { findRepoRoot } from "./root.mjs";
import { getPath, loadConfig } from "./config.mjs";

const root = process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot();
const config = loadConfig(root);
const dotted = process.argv[2];
if (!dotted) {
  process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
  process.exit(0);
}
const value = getPath(config, dotted);
if (value == null) process.exit(2);
if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
  process.stdout.write(`${value}\n`);
} else {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}
