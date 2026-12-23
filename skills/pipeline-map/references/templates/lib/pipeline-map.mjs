/**
 * Structural validation and diff-based CI enforcement for Pipeline Map docs
 * (`.agents/skills/pipeline-map/references/pipelines/<pipeline-id>/README.md`).
 *
 * Pure Node (zero external dependencies).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "../..");
export const PIPELINES_REL_DIR = ".agents/skills/pipeline-map/references/pipelines";

export const VALID_PIPELINE_STATUSES = ["production", "dark-launch", "design", "deprecated"];

export const REQUIRED_PIPELINE_HEADINGS = [
  "## Purpose & Scope",
  "## Decision Tree",
  "## Models & Tiers",
  "## Inputs & Outputs",
  "## Artifacts & Evals",
];

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "target", ".turbo", "coverage"]);

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function stripQuotes(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

/**
 * Parses minimal YAML frontmatter from a markdown string.
 * Supports scalar keys (`key: value`), inline arrays (`key: [a, b]`), and block lists (`key:\n  - item`).
 */
export function parsePipelineFrontmatter(markdown) {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { ok: false, error: "missing opening YAML frontmatter delimiter (---)", data: null };
  }
  const endIdx = normalized.indexOf("\n---\n", 4);
  const endEof = normalized.endsWith("\n---") ? normalized.length - 4 : -1;
  const closeIdx = endIdx >= 0 ? endIdx : endEof;
  if (closeIdx < 0) {
    return { ok: false, error: "missing closing YAML frontmatter delimiter (---)", data: null };
  }

  const raw = normalized.slice(4, closeIdx);
  const data = {};
  let activeListKey = null;

  for (const rawLine of raw.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const listMatch = /^\s+-\s+(.+)$/.exec(rawLine);
    if (listMatch && activeListKey) {
      data[activeListKey].push(stripQuotes(listMatch[1].trim()));
      continue;
    }

    const kvMatch = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(rawLine);
    if (!kvMatch) {
      return {
        ok: false,
        error: `invalid frontmatter line: "${rawLine}"`,
        data: null,
      };
    }

    const key = kvMatch[1];
    const value = kvMatch[2].trim();
    if (value === "") {
      data[key] = [];
      activeListKey = key;
    } else if (value.startsWith("[") && value.endsWith("]")) {
      const inner = value.slice(1, -1).trim();
      data[key] = inner
        ? inner
            .split(",")
            .map((item) => stripQuotes(item.trim()))
            .filter(Boolean)
        : [];
      activeListKey = null;
    } else {
      data[key] = stripQuotes(value);
      activeListKey = null;
    }
  }

  return { ok: true, error: null, data };
}

/**
 * Converts a POSIX file glob supporting exact paths, `*`, `?`, and `**` into a RegExp.
 */
export function globToRegExp(glob) {
  const normalized = glob.trim().replace(/^\.\//, "");
  let pattern = "^";
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          pattern += "(?:.*/)?";
          i += 2;
        } else {
          pattern += ".*";
          i += 1;
        }
      } else {
        pattern += "[^/]*";
      }
    } else if (ch === "?") {
      pattern += "[^/]";
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      pattern += `\\${ch}`;
    } else {
      pattern += ch;
    }
  }
  pattern += "$";
  return new RegExp(pattern);
}

export function matchesGlob(filePath, glob) {
  return globToRegExp(glob).test(toPosix(filePath).replace(/^\.\//, ""));
}

export function isTestOrEvalFile(filePath) {
  const norm = toPosix(filePath);
  if (/(^|\/)__evals__(\/|$)/.test(norm)) return true;
  if (/(^|\/)__tests__(\/|$)/.test(norm)) return true;
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(norm)) return true;
  return false;
}

function walkRepoFiles(dir, rootDir, out) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkRepoFiles(abs, rootDir, out);
    } else if (entry.isFile()) {
      out.push(toPosix(path.relative(rootDir, abs)));
    }
  }
}

export function listRepoFiles(repoRoot = REPO_ROOT) {
  const out = [];
  walkRepoFiles(repoRoot, repoRoot, out);
  return out;
}

export function listPipelineDocs(repoRoot = REPO_ROOT) {
  const pipelinesAbsDir = path.join(repoRoot, PIPELINES_REL_DIR);
  if (!fs.existsSync(pipelinesAbsDir)) return [];

  const entries = fs.readdirSync(pipelinesAbsDir, { withFileTypes: true });
  const docs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const readmeRel = `${PIPELINES_REL_DIR}/${entry.name}/README.md`;
    const readmeAbs = path.join(repoRoot, readmeRel);
    if (!fs.existsSync(readmeAbs)) continue;
    const content = fs.readFileSync(readmeAbs, "utf8");
    const parsed = parsePipelineFrontmatter(content);
    docs.push({
      id: entry.name,
      relPath: readmeRel,
      absPath: readmeAbs,
      content,
      frontmatter: parsed,
    });
  }
  return docs.sort((a, b) => a.id.localeCompare(b.id));
}

function sectionHasMermaidBlock(markdown, heading) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const startIdx = lines.findIndex((line) => line.trim() === heading);
  if (startIdx < 0) return false;
  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) {
      endIdx = i;
      break;
    }
  }
  const section = lines.slice(startIdx + 1, endIdx).join("\n");
  return /```mermaid\b/.test(section);
}

/**
 * Validates all Pipeline Map docs, index links, required headings, Mermaid trees, and live globs.
 */
export function validatePipelineMap(options = {}) {
  const repoRoot = options.repoRoot || REPO_ROOT;
  const errors = [];
  const indexRel = `${PIPELINES_REL_DIR}/README.md`;
  const indexAbs = path.join(repoRoot, indexRel);

  if (!fs.existsSync(indexAbs)) {
    return {
      ok: false,
      checkedPipelines: 0,
      errors: [`missing Pipeline Map index at ${indexRel}`],
    };
  }

  const indexContent = fs.readFileSync(indexAbs, "utf8");
  const docs = listPipelineDocs(repoRoot);
  if (docs.length === 0) {
    errors.push(`no pipeline README.md docs found under ${PIPELINES_REL_DIR}/<pipeline-id>/`);
  }

  const repoFiles = options.repoFiles ?? listRepoFiles(repoRoot);

  for (const doc of docs) {
    if (!indexContent.includes(doc.id)) {
      errors.push(`${indexRel}: missing reference to pipeline "${doc.id}"`);
    }

    if (!doc.frontmatter.ok) {
      errors.push(`${doc.relPath}: ${doc.frontmatter.error}`);
      continue;
    }

    const fm = doc.frontmatter.data;
    if (fm.pipeline_id !== doc.id) {
      errors.push(
        `${doc.relPath}: frontmatter pipeline_id ("${fm.pipeline_id ?? ""}") must match folder name "${doc.id}"`,
      );
    }
    if (!fm.version || typeof fm.version !== "string") {
      errors.push(`${doc.relPath}: frontmatter requires non-empty "version"`);
    }
    if (!VALID_PIPELINE_STATUSES.includes(fm.status)) {
      errors.push(
        `${doc.relPath}: frontmatter "status" ("${fm.status ?? ""}") must be one of: ${VALID_PIPELINE_STATUSES.join(", ")}`,
      );
    }
    if (!Array.isArray(fm.globs) || fm.globs.length === 0) {
      errors.push(`${doc.relPath}: frontmatter requires a non-empty "globs" list`);
    } else {
      for (const glob of fm.globs) {
        const hasMatch = repoFiles.some((f) => matchesGlob(f, glob));
        if (!hasMatch) {
          errors.push(`${doc.relPath}: glob "${glob}" matches zero files in repo`);
        }
      }
    }

    for (const heading of REQUIRED_PIPELINE_HEADINGS) {
      if (!doc.content.replace(/\r\n/g, "\n").split("\n").some((l) => l.trim() === heading)) {
        errors.push(`${doc.relPath}: missing required heading "${heading}"`);
      }
    }

    if (!sectionHasMermaidBlock(doc.content, "## Decision Tree")) {
      errors.push(
        `${doc.relPath}: "## Decision Tree" section must include a fenced \`\`\`mermaid diagram`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    checkedPipelines: docs.length,
    errors,
  };
}

/**
 * Verifies that whenever a non-test, non-__evals__ file matching a pipeline's `globs:`
 * changes, that pipeline's `README.md` is updated in the same change set.
 */
export function checkPipelineMapDiff(options = {}) {
  const repoRoot = options.repoRoot || REPO_ROOT;
  const changedFiles = (options.changedFiles || [])
    .map((f) => toPosix(f).trim())
    .filter(Boolean);
  const changedSet = new Set(changedFiles);
  const logicChanges = changedFiles.filter((f) => !isTestOrEvalFile(f));
  const docs = listPipelineDocs(repoRoot);
  const errors = [];
  const matchedPipelines = [];

  for (const doc of docs) {
    if (!doc.frontmatter.ok || !Array.isArray(doc.frontmatter.data?.globs)) continue;
    const globs = doc.frontmatter.data.globs;
    const touched = logicChanges.filter((file) => globs.some((glob) => matchesGlob(file, glob)));
    if (touched.length === 0) continue;

    matchedPipelines.push({ id: doc.id, docPath: doc.relPath, touched });
    if (!changedSet.has(doc.relPath)) {
      const sample = touched.slice(0, 5).join(", ");
      const extra = touched.length > 5 ? ` (+${touched.length - 5} more)` : "";
      errors.push(
        `pipeline "${doc.id}" logic changed (${sample}${extra}) without updating ${doc.relPath}`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    matchedPipelines,
    errors,
  };
}
