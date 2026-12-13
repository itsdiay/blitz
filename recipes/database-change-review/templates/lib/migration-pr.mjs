/**
 * PR-body gate for migration SQL. No database and no secrets.
 *
 * When a file under MIGRATIONS_DIR changes, ## Database change must use the
 * headings in .cursor/rules/pull-request-body.mdc. CREATE TABLE / VIEW /
 * SCHEMA / ROLE, GRANT, and REVOKE also need a mermaid erDiagram and flowchart.
 *
 * Fill MIGRATIONS_DIR with this repo's migration folder (trailing slash).
 */

export const MIGRATIONS_DIR = "migrations/";

export const RULE_PATH = ".cursor/rules/pull-request-body.mdc";

export const SMALL_HEADINGS = ["Objects", "Checked"];

export const FULL_HEADINGS = [
  "Summary",
  "Objects",
  "Additive and rollback",
  "Growth and retention",
  "Links",
];

const BIG_RE =
  /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:MATERIALIZED\s+)?(?:TEMP(?:ORARY)?\s+)?(?:UNLOGGED\s+)?(?:TABLE|VIEW|SCHEMA|ROLE)\b|\bGRANT\b|\bREVOKE\b/i;

export function sqlMigrationFiles(changedFiles) {
  return (changedFiles || []).filter(
    (file) => file.startsWith(MIGRATIONS_DIR) && file.endsWith(".sql"),
  );
}

function walkSql(sql, options) {
  const text = String(sql || "");
  const blankDollars = Boolean(options?.blankDollars);
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "-" && text[i + 1] === "-") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl;
      continue;
    }
    if (text[i] === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      out += " ";
      continue;
    }
    if (text[i] === "'") {
      out += text[i];
      i += 1;
      while (i < text.length) {
        out += text[i];
        if (text[i] === "'") {
          if (text[i + 1] === "'") {
            out += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    const tag = text.slice(i).match(/^\$[A-Za-z0-9_]*\$/);
    if (text[i] === "$" && tag) {
      const end = text.indexOf(tag[0], i + tag[0].length);
      if (end === -1) {
        out += text.slice(i);
        break;
      }
      if (blankDollars) out += " ";
      else out += text.slice(i, end + tag[0].length);
      i = end + tag[0].length;
      continue;
    }
    out += text[i];
    i += 1;
  }
  return out;
}

export function stripSqlComments(sql) {
  return walkSql(sql, { blankDollars: false });
}

export function addedSqlFromUnifiedDiff(diff) {
  return String(diff || "")
    .split("\n")
    .filter((line) => (line.startsWith("+") || line.startsWith("-")) && !line.startsWith("+++") && !line.startsWith("---"))
    .map((line) => line.slice(1))
    .join("\n");
}

function sqlStatements(sql) {
  return walkSql(sql, { blankDollars: true })
    .split(";")
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

function isSmallStatement(statement) {
  if (/^CREATE (UNIQUE )?INDEX\b/i.test(statement)) return true;
  if (/^COMMENT ON\b/i.test(statement)) return true;
  if (/^CREATE EXTENSION\b/i.test(statement)) return true;
  if (/^ALTER TABLE\b/i.test(statement)) {
    if (/\b(DROP|RENAME|ALTER COLUMN|ADD CONSTRAINT)\b/i.test(statement)) return false;
    if (/\bREFERENCES\b|\bFOREIGN KEY\b/i.test(statement)) return false;
    return /\bADD\b/i.test(statement);
  }
  return false;
}

/**
 * @returns {"small" | "standard" | "big"}
 */
export function classifyMigrationSql(sql) {
  const stripped = stripSqlComments(sql);
  if (BIG_RE.test(stripped)) return "big";
  const statements = sqlStatements(sql);
  if (statements.length === 0) return "small";
  if (statements.every(isSmallStatement)) return "small";
  return "standard";
}

function stripHtmlComments(text) {
  return String(text || "").replace(/<!--[\s\S]*?-->/g, "");
}

export function extractDatabaseChangeSection(body) {
  const text = stripHtmlComments(body).replace(/\r\n/g, "\n");
  const match = text.match(/^## Database change\s*$/m);
  if (!match || match.index == null) return { hasSection: false, section: "" };
  const start = match.index + match[0].length;
  const rest = text.slice(start);
  const next = rest.search(/\n## [^#]/);
  const section = (next < 0 ? rest : rest.slice(0, next)).trim();
  return { hasSection: true, section };
}

function headingBlocks(section) {
  const matches = [...section.matchAll(/^### (.+)\s*$/gm)];
  const blocks = new Map();
  for (let i = 0; i < matches.length; i += 1) {
    const title = matches[i][1].trim();
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : section.length;
    if (!blocks.has(title)) blocks.set(title, section.slice(start, end).trim());
  }
  return blocks;
}

function hasMarkdownTable(text) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const hasSep = lines.some((line) => /\|\s*:?-{3,}:?\s*\|/.test(line));
  const hasRow = lines.some((line) => line.startsWith("|") && line.endsWith("|") && !/^\|?\s*:?-{3,}/.test(line));
  return hasSep && hasRow;
}

function mermaidBodies(section) {
  return [...section.matchAll(/```mermaid\s*\n([\s\S]*?)```/gi)].map((match) => match[1]);
}

function substantive(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^data-map:\s+updated\b/i.test(line))
    .join(" ")
    .length > 0;
}

/**
 * @param {{ body?: string, changedFiles?: string[], addedSql?: string }} input
 */
export function checkMigrationPrBody({ body, changedFiles, addedSql }) {
  const files = sqlMigrationFiles(changedFiles);
  if (!files.length) {
    return { ok: true, skipped: true, errors: [], tier: null, files: [] };
  }

  const tier = classifyMigrationSql(addedSql || "");
  const errors = [];
  const { hasSection, section } = extractDatabaseChangeSection(body);
  if (!hasSection) {
    errors.push(
      `This PR changes migration SQL (${files.join(", ")}), so the PR body needs a ## Database change section. See ${RULE_PATH}.`,
    );
    return { ok: false, skipped: false, errors, tier, files };
  }

  const blocks = headingBlocks(section);
  const required = tier === "small" ? SMALL_HEADINGS : FULL_HEADINGS;
  const missing = required.filter((title) => !blocks.has(title) || !substantive(blocks.get(title) || ""));
  if (missing.length) {
    errors.push(
      `## Database change is missing ### ${missing.join(", ### ")} for a ${tier} migration. See ${RULE_PATH}.`,
    );
  }
  const objects = blocks.get("Objects") || "";
  if (blocks.has("Objects") && substantive(objects) && !hasMarkdownTable(objects)) {
    errors.push(
      `### Objects must be a markdown table of what changed (type, nullable, who can read, notes). See ${RULE_PATH}.`,
    );
  }
  if (tier !== "small") {
    const links = blocks.get("Links") || "";
    if (blocks.has("Links") && substantive(links)) {
      if (!links.includes(MIGRATIONS_DIR)) {
        errors.push(`### Links must include the migration file path under ${MIGRATIONS_DIR}. See ${RULE_PATH}.`);
      }
      if (!/data-map/i.test(links)) {
        errors.push(`### Links must include the data map entry. See ${RULE_PATH}.`);
      }
    }
  }
  if (tier === "big") {
    const bodies = mermaidBodies(section);
    const joined = bodies.join("\n");
    if (!bodies.length || !/\berDiagram\b/.test(joined) || !/\bflowchart\b/.test(joined)) {
      errors.push(
        `This PR adds a CREATE TABLE, CREATE VIEW, CREATE SCHEMA, CREATE ROLE, GRANT, or REVOKE, so ## Database change needs a mermaid erDiagram and a mermaid flowchart. See ${RULE_PATH}. Do not paste \\d output, query plans, or sample rows.`,
      );
    }
  }

  return { ok: errors.length === 0, skipped: false, errors, tier, files };
}
