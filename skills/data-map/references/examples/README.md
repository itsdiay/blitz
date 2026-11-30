# Data map (example)

Labeled example. Table names here are store-flavored (`customers`, `orders`, `items`) so an online catalog is easy to picture. Copy the **shape**, not the names. A real map uses this app's tables.

## Regenerate and check

No live database. No `DATABASE_URL`.

```bash
node scripts/generate-data-map.mjs   # writes references/domains/_generated/
node scripts/check-data-map.mjs      # regen to a temp dir, diff, coverage
```

`generate` parses the schema source in-process (here: Drizzle `schema.ts`). `check` fails if `_generated/` drifted or if a table is missing from every `## Tables` section.

Migrations run in deploy, not in these commands.

## ID conventions

- Primary keys are `uuid`, stored as `id`. Never reuse an `id`.
- Foreign keys are `<singular>_id` (`customer_id` → `customers.id`).
- Soft-delete, when present, is `archived_at timestamptz` null means live. Do not add a boolean `deleted` next to it.
- JSON columns are documented on the table entry that owns them, not in `_generated/`.

If this repo already has an ID conventions doc, link it from here and keep this section as a pointer plus anything the doc does not say.

## Contract

Every table in the schema (minus migration-ledger tables) appears in **exactly one** domain file's `Tables` list. The checker unions those lists and diffs them against `_generated/inventory.json`.

Handwritten files hold meaning. `_generated/` holds shape. Do not paste columns into a domain file.

## Domains

```mermaid
flowchart LR
  catalog[catalog]
  billing[billing]
  catalog --> billing
```

Edges are cross-domain FKs, not columns.

- [catalog](./catalog.md) — customers, orders, and catalog items
- [billing](./billing.md) — invoices that point at orders (file omitted in this example)

## Generated inventory

Machine-written: [`_generated/inventory.json`](./_generated/inventory.json). Do not edit it. Commit it.
