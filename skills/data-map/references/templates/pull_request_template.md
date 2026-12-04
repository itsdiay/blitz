<!--
Open with a one- or two-sentence plain summary (no heading). Add ## Test plan,
## Feature map, ## Database changes, ## Evidence, ## Design fidelity, and other
sections only when they apply. Never write N/A, "not required", "none", or
empty headings.

Include the following section in the PR body ONLY when this PR changes schema
or migrations. Leave this comment as-is otherwise so the section does not
render. CI reads github.event.pull_request.body and re-runs on body-relevant edited events.

Copy everything between the next line and "end example" into the live PR body:

## Database changes

- Migration: `drizzle/0021_add_order_items.sql`
- Tables added: `order_items`
- Tables changed: `orders` (added `item_count`)
- data-map: updated billing
- Diagram: `orders ||--o{ order_items : has`

# When the schema/migration change does not need a map edit, omit the
# data-map: line and list only the migration facts that apply.

end example
-->
