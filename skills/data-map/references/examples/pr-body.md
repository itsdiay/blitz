# Sample PR body (database changes)

Labeled store-domain example (`orders`, `order_notes`, domain `catalog`). Copy the **shape**. A real PR uses this app's migration filenames and domains.

Use this block on a PR whose diff touches schema or migrations. Omit the whole heading on every other PR. Open the PR with a one- or two-sentence plain summary first (see `/pull-request`); the samples below are only the Database changes section.

The pull-request skill writes this. The database guard reads the description and runs again when it is edited. Each domain after `data-map: updated` must be a domain file this PR changed.

## When the map was updated

```markdown
## Database changes

- Migration: `drizzle/0021_add_order_notes.sql`
- Tables added: `order_notes`
- Tables changed: `orders` (added `notes_count`)
- data-map: updated catalog
- Diagram: `orders ||--o{ order_notes : has`
```

Several domains: `data-map: updated catalog, billing`.

## When a data change does not need a map edit

Index-only, comment-only SQL, or a ledger-table change. Keep `## Database changes` with the migration facts. Omit the `data-map:` line — do not write a placeholder.

```markdown
## Database changes

- Migration: `drizzle/0022_index_orders_customer.sql`
- Tables changed: `orders` (index `orders_customer_id_idx` only)
```

## What not to write

- Do not add `## Database changes` when the PR does not touch schema or migrations.
- Do not put this block only inside the PR-template HTML comment. The comment is the reminder; the live heading must be in the PR body for the gate to see it.
- Do not list column dumps. The map's `_generated/` already has shape.
- Do not write filler bullets (`none`, "no migrations") or a `data-map: not required` line.
