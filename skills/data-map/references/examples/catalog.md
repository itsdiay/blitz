# catalog

Labeled store-domain example. Copy the **shape**, not the table names.

Customers who place orders, the orders they place, and the catalog items those orders reference.

## Tables

- `customers`
- `orders`
- `items`

## How they relate

```mermaid
erDiagram
  customers ||--o{ orders : places
  items ||--o{ orders : appears_in
```

## Table entries

### `customers`

- Purpose: one row per person who can place orders.
- PK/ID: `id` uuid, assigned at insert, never reused.
- Key FKs: none in this domain. `org_id` (if present) lives on this row and points at an orgs table in another domain.
- JSON: `metadata` is `{ preferredName?: string, flags?: string[] }`. It is not a copy of the row.
- Feature map: [customers](../../../feature-map/references/features/customers.md)

### `orders`

- Purpose: one purchase. Quantity plus which catalog item was selected.
- PK/ID: `id` uuid.
- Key FKs: `customer_id` → `customers`. `item_id` → `items` (nullable when the cart is still empty).
- JSON: `details` is `{ notes?: string, source?: string }` captured at checkout, not a running history.
- Feature map: [orders](../../../feature-map/references/features/orders.md)

### `items`

- Purpose: one catalog product. Orders point here; this table does not list purchases.
- PK/ID: `id` uuid.
- Key FKs: none. `sku` is unique in the schema.
- JSON: `attrs` is `{ color?: string, size?: string }`. Status of the item itself is `status` (enum in the schema), not a flag inside `attrs`.
- Feature map: [items](../../../feature-map/references/features/items.md)

## Invariants

- Archiving a customer sets `customers.archived_at`. Orders and items stay. Queries that mean "active shopper" must filter `archived_at is null`; the schema does not.
- `orders.item_id` may be null. An order with an item must have that item's `status` live at insert. No check constraint says that.
- An item `sku` is unique. Unique index is easy to miss; do not add a second item with the same sku.

## Gotchas

- `orders` is the purchase, not a work-queue job. Background-job tables, if any, are a different domain.
- `items.attrs` looks like it might store inventory. It does not. Stock is a column.
- Dropping a customer is not a thing this app does. Hard-delete is a backfill script, not a user path.
