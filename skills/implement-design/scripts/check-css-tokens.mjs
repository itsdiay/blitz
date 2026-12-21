#!/usr/bin/env node
/**
 * Check that every CSS custom property referenced with `var(--...)` exists in
 * design token stylesheets or scanned CSS files.
 *
 * App-agnostic, Node stdlib only. Exit 0 if clean, 1 on undefined tokens, 2 on usage error.
 *
 * Usage:
 *   node check-css-tokens.mjs --tokens src/styles/tokens.css --src src [--prefix --ui-] [--allow-fallback] [--json]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set(["node_modules", "dist", ".next", "build", "coverage", ".git"]);
const SCAN_EXTS = new Set([".css", ".scss", ".ts", ".tsx", ".js", ".jsx", ".html"]);
const DECL_RE = /(--[a-zA-Z0-9_-]+)\s*:/g;
const VAR_RE = /var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,([^)]+))?\s*\)/g;

function walkFiles(targetPath, out = []) {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    out.push(targetPath);
    return out;
  }
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walkFiles(path.join(targetPath, entry.name), out);
    } else if (SCAN_EXTS.has(path.extname(entry.name))) {
      out.push(path.join(targetPath, entry.name));
    }
  }
  return out;
}

function collectDeclaredTokens(content, set) {
  for (const match of content.matchAll(DECL_RE)) {
    set.add(match[1]);
  }
}

function inferPrefixes(tokens) {
  const counts = new Map();
  for (const tok of tokens) {
    const m = tok.match(/^(--[a-zA-Z0-9]+-)/);
    if (!m) continue;
    counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, n]) => n >= 3).map(([p]) => p);
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function suggestClosest(missing, definedList) {
  let best = null;
  let bestDist = 7;
  for (const candidate of definedList) {
    const d = levenshtein(missing, candidate);
    if (d < bestDist) {
      bestDist = d;
      best = candidate;
    }
  }
  return best;
}

export function checkCssTokens({
  tokens = [],
  src = [],
  prefixes = [],
  allowFallback = false,
  cwd = process.cwd(),
}) {
  const tokenFiles = tokens.map((p) => path.resolve(cwd, p));
  const srcPaths = src.map((p) => path.resolve(cwd, p));
  const declaredFromTokens = new Set();
  const declaredAll = new Set();

  for (const file of tokenFiles) {
    const content = fs.readFileSync(file, "utf8");
    collectDeclaredTokens(content, declaredFromTokens);
    collectDeclaredTokens(content, declaredAll);
  }

  const scannedFiles = [];
  for (const target of srcPaths) {
    walkFiles(target, scannedFiles);
  }
  const uniqueScanned = [...new Set(scannedFiles)].sort();

  for (const file of uniqueScanned) {
    if (path.extname(file) === ".css" || path.extname(file) === ".scss") {
      collectDeclaredTokens(fs.readFileSync(file, "utf8"), declaredAll);
    }
  }

  const activePrefixes = prefixes.length > 0 ? prefixes : inferPrefixes(declaredFromTokens);
  const definedList = [...declaredAll].sort();
  const errors = [];

  for (const file of uniqueScanned) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const match of line.matchAll(VAR_RE)) {
        const token = match[1];
        const fallback = match[2];
        if (allowFallback && fallback && fallback.trim().length > 0) continue;
        if (activePrefixes.length > 0 && !activePrefixes.some((p) => token.startsWith(p))) {
          continue;
        }
        if (!declaredAll.has(token)) {
          errors.push({
            file: path.relative(cwd, file),
            line: i + 1,
            token,
            suggestion: suggestClosest(token, definedList),
          });
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    prefixes: activePrefixes,
    definedCount: declaredAll.size,
    scannedCount: uniqueScanned.length,
    errors,
  };
}

function parseArgs(argv) {
  const opts = { tokens: [], src: [], prefixes: [], allowFallback: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--tokens") {
      const val = argv[++i];
      if (!val) throw new Error("--tokens requires a file path");
      opts.tokens.push(val);
    } else if (arg === "--src") {
      const val = argv[++i];
      if (!val) throw new Error("--src requires a directory or file path");
      opts.src.push(val);
    } else if (arg === "--prefix") {
      const val = argv[++i];
      if (!val) throw new Error("--prefix requires a value (e.g. --ui-)");
      opts.prefixes.push(val);
    } else if (arg === "--allow-fallback") {
      opts.allowFallback = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`check-css-tokens: ${err.message}`);
    process.exit(2);
  }
  if (opts.help || opts.tokens.length === 0 || opts.src.length === 0) {
    console.log(
      "Usage: node check-css-tokens.mjs --tokens <file> --src <dir> [--prefix <pfx>] [--allow-fallback] [--json]",
    );
    process.exit(opts.help ? 0 : 2);
  }

  let result;
  try {
    result = checkCssTokens(opts);
  } catch (err) {
    console.error(`check-css-tokens: ${err.message}`);
    process.exit(2);
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.ok) {
    const pfx = result.prefixes.length ? result.prefixes.join(", ") : "all";
    console.log(
      `check-css-tokens: passed (${result.scannedCount} files, ${result.definedCount} defined tokens, prefixes: ${pfx}).`,
    );
  } else {
    console.error(`check-css-tokens: found ${result.errors.length} undefined CSS token reference(s):`);
    for (const e of result.errors) {
      const hint = e.suggestion ? ` (did you mean ${e.suggestion}?)` : "";
      console.error(`  ${e.file}:${e.line} ${e.token}${hint}`);
    }
  }

  process.exit(result.ok ? 0 : 1);
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntry) {
  main();
}
