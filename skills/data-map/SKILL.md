---
name: data-map
description: >-
  Build or update a Poteto-style Data Map of the app in the current workspace:
  detect the schema source, generate a column inventory without a live database,
  group tables into domain files, and keep the map in the same PR as a schema
  change. Use for /data-map, /data-map <scope>, /data-map init, cataloging
  tables, or keeping the map current.
---

# Data map

A Data Map is a glanceable, agent-friendly inventory of every table in the **app you are working in**: what it is for, how it relates, which rules the schema cannot say, and which feature-map files use it.

This skill ships in Blitz. It does **not** map Blitz. Blitz is the plugin. The map belongs in the target app repo, default:

`.cursor/skills/data-map/references/domains/`

If that repo already keeps a data map next to a feature map (or another existing path), update that map instead of starting a second one. Never write a Data Map into this plugin repo. Do not copy this `SKILL.md` into the app; a local copy would shadow this skill.

Handwritten files hold meaning. Generated files hold shape. Never dump columns into a domain file.

## Modes

- **Initial.** `/data-map init`, or `/data-map` when no map exists yet. Detect the schema source and migration folder. Generate `_generated/`. Propose a domain grouping. Write the README and every domain file. Install generate/check scripts, a path-filtered CI job, a conditional PR-body gate, a PR-template comment, and an AGENTS.md pointer.
- **Scoped.** `/data-map <scope>` where `<scope>` is a domain, table, or path. Default when `/pull-request` sees a schema or migration diff. Update only the affected domain file(s), assign new tables, run the check, and write `## Database changes` on that same PR. Leave every other domain file alone.
- **Full.** `/data-map` with no argument when a map already exists. Regenerate `_generated/`. Re-read every domain file against the schema. Rebuild README links. Remove domain files whose tables are gone (after moving any remaining tables). Do not run a full sweep from a narrow schema PR.

Reruns are idempotent: the same domain overwrites the same markdown file. Do not create `foo-2.md`.

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop: do not create a map here.
2. **Find the map.** Default path above. If a map already exists, Initial becomes Full unless the user asked for `init`.
3. **Detect the schema.** Authoritative source, in this order: Drizzle `schema.ts` / `drizzle.config.*`, Prisma `schema.prisma`, TypeORM/MikroORM/Medusa entities, else plain SQL migrations. Record the migration folder too. Details: [references/schema-sources.md](references/schema-sources.md). Never open `DATABASE_URL`. Never load secrets. Never import a schema module that reads env. Parse files in-process.
4. **Generate `_generated/`.** Copy the templates in [references/templates/](references/templates/) if the app does not have them yet. Run `node scripts/generate-data-map.mjs`. The inventory is columns, types, PKs, FKs, and indexes. It is not the map.
5. **Write meaning.** Initial: propose domains from table-name prefixes and FK clusters, then write README + one file per domain. Scoped: read the diff, update only hit domains, assign each new table to a domain (or create a domain and link it from the README). Full: re-verify every domain. Follow the contracts below. Examples: [references/examples/](references/examples/).
6. **Enforce (Initial only).** Install generate/check scripts, the path-filtered CI job, the conditional PR-body gate, the PR-template HTML comment, and the AGENTS.md pointer. Turn stale architecture/table docs into pointers. Do not add the job as a required branch-protection check. Migrations run wherever the project already deploys them, never from this CI. Details: [references/enforcement.md](references/enforcement.md).
7. **Check.** Run `node scripts/check-data-map.mjs`. Drift fails with an error that names the fix. The union of every `Tables` section must equal the schema tables, minus migration-ledger tables.
8. **PR body (Scoped, on a schema/migration PR).** Write `## Database changes` with the migration filename (when a migration is in the diff), tables added/changed/dropped when any exist, `data-map: updated <domain(s)>` when the map was updated, and the diagram lines that changed. Omit bullets that would only say "none". When the map was not updated (for example index-only), omit the `data-map:` line. PRs that do not touch schema or migrations get no such section. Sample: [references/examples/pr-body.md](references/examples/pr-body.md).
9. **Report.** List source detected, domains written or updated, tables assigned, check result, and every skip with the blocker.

## README index

The README is the map. It has: how to regenerate and check (no live DB), a link to every domain file, a small mermaid overview of the **domains only** (no columns), the contract that every table belongs to exactly one domain file, and links to ID conventions.

Do not paste `_generated/` into the README.

## Domain file contract

Every domain file uses these H2s, in this order:

1. `Tables` — a bullet list of table names in backticks. The checker unions these lists. One table, one domain.
2. `How they relate` — one small mermaid `erDiagram` for this domain. Tables and relationship lines only. No columns.
3. `Table entries` — one `### \`<table>\`` per table: purpose in one line, PK/ID style, key FKs, JSON column meaning, the feature-map files that use it. No column dumps.
4. `Invariants` — rules the schema cannot say (soft-delete vs hard-delete, which FK is authoritative, what "active" means).
5. `Gotchas` — traps that waste an agent's time (name collisions, generated columns, tables that look unused).

Encode lessons in structure: if a correction repeats, put it in `Invariants` or `Gotchas` of the domain that owns the table, not in a second prose doc.

## Generated inventory

`references/domains/_generated/` is machine-written. Do not edit it by hand. Commit it so CI can diff.

The generator derives shape from the schema source in-process. It must not require `DATABASE_URL`, a running database, or any secret. Templates cover Drizzle and plain SQL migrations; Prisma is a file parse of `schema.prisma` (notes in schema-sources). TypeORM / MikroORM / Medusa: parse entities the same way, or replay their SQL migrations.

Migration-ledger tables (`__drizzle_migrations`, `_prisma_migrations`, `schema_migrations`, `knex_migrations`, `mikro_orm_migrations`, `typeorm_migrations`, `flyway_schema_history`, `atlas_schema_revisions`, `goose_db_version`) are excluded from coverage.

## What not to do

- Do not run migrations in the data-map CI job. Deploy already does that. [Database change review](../../recipes/database-change-review/RECIPE.md) is a separate path-filtered workflow: it applies migration SQL on throwaway Postgres and does not replace this check.
- Do not introspect a live database to build the map.
- Do not keep a second table list in `docs/architecture.md` or a wiki. Replace those with a pointer to this map.
- Do not put column inventories in handwritten files.
- Do not invent tables you did not see in the schema source.
