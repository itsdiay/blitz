# Sample PR body (database changes)

Labeled store-domain example (`orders`, `order_notes`, domain `catalog`). Copy the **shape**. A real PR uses this app's migration filenames and domains.

Use this block on a PR whose diff touches schema or migrations. Omit the whole heading on every other PR.

The pull-request skill writes this. The CI job `data-map-pr-body` reads `github.event.pull_request.body` and re-runs on `edited`.

## When the map was updated

```markdown
## Database changes

- Migration: `drizzle/0021_add_order_notes.sql`
- Tables added: `order_notes`
- Tables changed: `orders` (added `notes_count`)
- Tables dropped: none
- data-map: updated catalog
- Diagram: `orders ||--o{ order_notes : has`
```

Several domains: `data-map: updated catalog, billing`.

## When a data change does not need a map edit

Index-only, comment-only SQL, or a ledger-table change:

```markdown
## Database changes

- Migration: `drizzle/0022_index_orders_customer.sql`
- Tables added: none
- Tables changed: `orders` (index `orders_customer_id_idx` only)
- Tables dropped: none
- data-map: not required (index-only; no table/column/FK/JSON meaning change)
```

`not required` still needs a reason in parentheses. A bare `data-map: not required` fails the check.

## What not to write

- Do not add `## Database changes` when the PR does not touch schema or migrations.
- Do not put this block only inside the PR-template HTML comment. The comment is the reminder; the live heading must be in the PR body for the gate to see it.
- Do not list column dumps. The map's `_generated/` already has shape.
