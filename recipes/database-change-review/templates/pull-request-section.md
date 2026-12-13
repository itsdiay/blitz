# Database change

Include `## Database change` when the PR adds or edits a migration SQL file, or changes database roles or grants. Omit it otherwise. There is no separate Migration section and no `data-map: not required` line.

Update the affected data-map domain file in the same PR. Put `data-map: updated <domain-id>` in this section (comma-separated if more than one).

Do not add a proof section. Do not paste `\d` output, `EXPLAIN` plans, or sample rows. The migration-only CI job applies the migration files on a throwaway Postgres when they change. It does not use a hosted database.

The section scales with risk. Use the headings below so the CI check can see them.

## Every migration that is not a small change

Use these headings:

- `### Summary` — plain language: what changes and why.
- `### Objects` — a markdown table of objects added or changed. Cover tables and views, columns (type, nullable, notes), indexes, constraints, and grants (who can read).
- `### Additive and rollback` — whether the change is additive, and how to roll it back (a forward migration, not an edit of the applied file).
- `### Growth and retention` — expected row growth and how long the data is kept.
- `### Links` — the migration file path and the data-map domain file.

## Bigger changes

Also include two mermaid fences in the section (not images):

- an `erDiagram` of the affected tables and relations
- a `flowchart` of where the data is written from and who reads it

A change is bigger when it adds a table, view, schema, or role, adds or changes a relationship, changes permissions or grants, or touches a table that holds sensitive data (health, payment, or anything this app treats as sensitive). CI requires the two mermaid fences when the migration diff adds `CREATE TABLE`, `CREATE VIEW`, `CREATE SCHEMA`, `CREATE ROLE`, `GRANT`, or `REVOKE`. A new foreign key, or a column on a sensitive table, still needs both diagrams even when those keywords are absent. The checker does not infer those cases.

Draw the `erDiagram` from the domain file (or from foreign keys in the schema). Write the flowchart by hand. The data map does not know which code writes or reads a table.

## Small changes

A small change only adds a column or an index (and, if needed, `CREATE EXTENSION` or `COMMENT ON` for that index). It does not add a table, view, schema, role, grant, revoke, or relationship, and it does not touch a sensitive table.

Use only:

- `### Objects` — the same change table as above
- `### Checked` — one line on how it was checked

Still include `data-map: updated <domain-id>` in the section when the map was updated. Omit that line when the map was not updated (index-only or comment-only).

## Example (small)

```md
## Database change

### Objects

| Object | Change | Type / nullable | Who can read | Notes |
| --- | --- | --- | --- | --- |
| `orders.notes_count` | add column | `integer`, nullable | same as `orders` | Optional count. Empty stays null. |

### Checked

Migration CI applies the new file on throwaway Postgres and runs the runner again to confirm the ledger skips it.

data-map: updated catalog
```

A bigger change uses Summary, Objects, Additive and rollback, Growth and retention, and Links, then both diagrams. Shape:

````md
### Diagrams

```mermaid
erDiagram
  orders ||--o{ order_notes : order_id
```

```mermaid
flowchart LR
  checkout[Checkout] --> notesApi["POST /api/order-notes"]
  notesApi --> notes[(order_notes)]
```
````
