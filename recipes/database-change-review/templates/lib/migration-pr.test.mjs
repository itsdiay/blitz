import assert from "node:assert/strict";
import test from "node:test";
import {
  addedSqlFromUnifiedDiff,
  checkMigrationPrBody,
  classifyMigrationSql,
  MIGRATIONS_DIR,
  RULE_PATH,
} from "./migration-pr.mjs";

const SMALL_BODY = `## Summary

Adds a column.

## Database change

### Objects

| Object | Change | Type / nullable | Who can read | Notes |
| --- | --- | --- | --- | --- |
| \`orders.notes_count\` | add column | \`integer\`, nullable | same as \`orders\` | Optional count. Empty stays null. |

### Checked

Migration CI applies the file on throwaway Postgres.

data-map: updated catalog
`;

const FULL_BODY = `## Database change

### Summary

Records when an order note was accepted.

### Objects

| Object | Change | Type / nullable | Who can read | Notes |
| --- | --- | --- | --- | --- |
| \`order_notes.accepted_at\` | add column | \`timestamptz\`, nullable | order owner | Set when the note is accepted. |

### Additive and rollback

Additive. Roll back with a new migration that drops the column.

### Growth and retention

One timestamp per note. Kept with the note row.

### Links

- Migration: \`${MIGRATIONS_DIR}0160_note_accepted_at.sql\`
- Data map: \`.cursor/skills/data-map/references/domains/catalog.md\`

data-map: updated catalog
`;

const BIG_DIAGRAMS = `
### Diagrams

\`\`\`mermaid
erDiagram
  orders ||--o{ order_notes : order_id
\`\`\`

\`\`\`mermaid
flowchart LR
  checkout[Checkout] --> notesApi["POST /api/order-notes"]
  notesApi --> notes[(order_notes)]
\`\`\`
`;

test("classifyMigrationSql treats add column and index as small", () => {
  assert.equal(
    classifyMigrationSql("ALTER TABLE orders ADD COLUMN notes_count integer;\n"),
    "small",
  );
  assert.equal(
    classifyMigrationSql(`
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX orders_name_trgm ON orders USING gin (name gin_trgm_ops);
COMMENT ON INDEX orders_name_trgm IS 'order search';
`),
    "small",
  );
  assert.equal(
    classifyMigrationSql("-- GRANT nothing here\nALTER TABLE orders ADD COLUMN note text;\n"),
    "small",
  );
});

test("classifyMigrationSql treats structural DDL and grants as big, including inside DO blocks", () => {
  assert.equal(classifyMigrationSql("CREATE TABLE order_notes (id varchar PRIMARY KEY);\n"), "big");
  assert.equal(classifyMigrationSql("CREATE OR REPLACE VIEW analytics.orders AS SELECT id FROM orders;\n"), "big");
  assert.equal(classifyMigrationSql("CREATE SCHEMA analytics;\n"), "big");
  assert.equal(
    classifyMigrationSql(`
DO $$
BEGIN
  CREATE ROLE analytics_reader NOLOGIN;
END $$;
GRANT SELECT ON analytics.orders TO analytics_reader;
`),
    "big",
  );
  assert.equal(classifyMigrationSql("REVOKE ALL ON SCHEMA analytics FROM PUBLIC;\n"), "big");
});

test("classifyMigrationSql keeps a function or a new foreign key out of the small tier", () => {
  assert.equal(
    classifyMigrationSql("CREATE OR REPLACE FUNCTION public.hook(event jsonb) RETURNS jsonb AS $$ BEGIN RETURN '{}'::jsonb; END $$;\n"),
    "standard",
  );
  assert.equal(
    classifyMigrationSql("ALTER TABLE order_notes ADD COLUMN order_id varchar REFERENCES orders(id);\n"),
    "standard",
  );
});

test("addedSqlFromUnifiedDiff keeps added and removed SQL and drops diff headers", () => {
  const diff = [
    `diff --git a/${MIGRATIONS_DIR}0160_x.sql b/${MIGRATIONS_DIR}0160_x.sql`,
    `+++ b/${MIGRATIONS_DIR}0160_x.sql`,
    `--- a/${MIGRATIONS_DIR}0160_x.sql`,
    "+CREATE TABLE order_notes (id varchar);",
    "-CREATE INDEX old ON order_notes (id);",
  ].join("\n");
  const sql = addedSqlFromUnifiedDiff(diff);
  assert.match(sql, /CREATE TABLE order_notes/);
  assert.match(sql, /CREATE INDEX old/);
  assert.doesNotMatch(sql, /diff --git|\+\+\+|---/);
  assert.equal(classifyMigrationSql(sql), "big");
});

test("PR body gate skips when no migration SQL changed", () => {
  const gate = checkMigrationPrBody({
    body: "## Summary\n\nDocs only.\n",
    changedFiles: [`${MIGRATIONS_DIR}holds.json`, ".cursor/rules/pull-request-body.mdc"],
    addedSql: "",
  });
  assert.equal(gate.ok, true);
  assert.equal(gate.skipped, true);
});

test("small migration needs the change table and a checked line", () => {
  const files = [`${MIGRATIONS_DIR}0160_order_note.sql`];
  const missing = checkMigrationPrBody({
    body: "## Summary\n\nAdded a column.\n",
    changedFiles: files,
    addedSql: "ALTER TABLE orders ADD COLUMN note text;\n",
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.tier, "small");
  assert.match(missing.errors.join("\n"), /## Database change/);
  assert.match(missing.errors.join("\n"), new RegExp(RULE_PATH.replaceAll(".", "\\.")));

  const commented = checkMigrationPrBody({
    body: `<!--\n## Database change\n\n### Objects\n\n| a | b |\n| --- | --- |\n| x | y |\n\n### Checked\n\nok\n-->\n## Summary\n\nnope\n`,
    changedFiles: files,
    addedSql: "ALTER TABLE orders ADD COLUMN note text;\n",
  });
  assert.equal(commented.ok, false);

  const ok = checkMigrationPrBody({
    body: SMALL_BODY,
    changedFiles: files,
    addedSql: "ALTER TABLE orders ADD COLUMN notes_count integer;\n",
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.tier, "small");
});

test("standard migration needs the full headings and links", () => {
  const files = [`${MIGRATIONS_DIR}0160_note_accepted_at.sql`];
  const sql = "ALTER TABLE order_notes ADD COLUMN accepted_at timestamptz;\nUPDATE order_notes SET accepted_at = created_at;\n";
  assert.equal(classifyMigrationSql(sql), "standard");
  const thin = checkMigrationPrBody({ body: SMALL_BODY, changedFiles: files, addedSql: sql });
  assert.equal(thin.ok, false);
  assert.match(thin.errors.join("\n"), /### Summary/);
  const ok = checkMigrationPrBody({ body: FULL_BODY, changedFiles: files, addedSql: sql });
  assert.equal(ok.ok, true, ok.errors.join("\n"));
  assert.equal(ok.tier, "standard");
});

test("create table or grant requires both mermaid diagrams", () => {
  const files = [`${MIGRATIONS_DIR}0161_analytics.sql`];
  const sql = "CREATE SCHEMA analytics;\nGRANT USAGE ON SCHEMA analytics TO analytics_reader;\n";
  const noDiagram = checkMigrationPrBody({
    body: FULL_BODY,
    changedFiles: files,
    addedSql: sql,
  });
  assert.equal(noDiagram.tier, "big");
  assert.match(noDiagram.errors.join("\n"), /erDiagram/);
  assert.match(noDiagram.errors.join("\n"), /flowchart/);
  assert.match(noDiagram.errors.join("\n"), /pull-request-body\.mdc/);

  const oneFence = checkMigrationPrBody({
    body: `${FULL_BODY}\n\`\`\`mermaid\nerDiagram\n  orders ||--o{ order_notes : order_id\n\`\`\`\n`,
    changedFiles: files,
    addedSql: sql,
  });
  assert.equal(oneFence.ok, false);

  const ok = checkMigrationPrBody({
    body: `${FULL_BODY}\n${BIG_DIAGRAMS}`,
    changedFiles: files,
    addedSql: sql,
  });
  assert.equal(ok.ok, true, ok.errors.join("\n"));
});
