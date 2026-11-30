# Schema sources

The generator parses files. It never connects to a database and never reads `DATABASE_URL`.

Do not `import()` a Drizzle/Prisma/TypeORM module to "be more accurate." Those modules often load env at import time. Parse source text.

## Detect, in this order

1. **Drizzle.** `drizzle.config.ts`, `drizzle.config.js`, or `pgTable` / `mysqlTable` / `sqliteTable` in a `schema.ts` (or `db/schema.ts`, `src/db/schema/*.ts`). Authoritative: the schema files. Record the `out` folder from drizzle config as the migration folder.
2. **Prisma.** `prisma/schema.prisma` or `schema.prisma`. Authoritative: that file. Record `prisma/migrations/` as the migration folder. Prisma notes below.
3. **TypeORM / MikroORM / Medusa.** Entity files (`@Entity()`, `model.define`, `Entity()`) if there is no Drizzle/Prisma schema. Prefer replaying that ORM's SQL migrations when those exist; entity metadata is a fallback. Medusa is MikroORM underneath.
4. **Plain SQL migrations.** A `migrations/` folder (or `db/migrations/`, `supabase/migrations/`, `sql/`) of `*.sql` with `CREATE TABLE` / `ALTER TABLE`. Authoritative: replay every migration in filename order into an in-memory catalog.

If more than one matches, pick the earliest in that list and say so. Do not merge two sources into one inventory.

Write the choice into `scripts/generate-data-map.mjs` as `dataMapConfig` so later runs do not re-guess.

## Drizzle

Parse `pgTable('name', { ... })`, `mysqlTable`, `sqliteTable`, and the callback form `pgTable('name', (t) => ({ ... }))`.

- Column DB name: first string argument of the column helper (`uuid('id')`), else the object key.
- Type: helper name (`uuid`, `text`, `jsonb`, `timestamp`, …).
- PK: `.primaryKey()` or a `primaryKey({ columns })` in the third-argument extras.
- FK: `.references(() => other.id)` and `foreignKey({ columns, foreignColumns })`.
- Index / unique: `index('name').on(...)`, `uniqueIndex`, `unique` in extras.

The schema is authoritative. Do not also replay Drizzle SQL. The migration folder is still recorded so Scoped mode can name the file that changed.

## Prisma

Poteto has no Prisma-specific data-map. Treat `schema.prisma` as a file, not a live `prisma db pull`.

- Table name: `@@map("name")` on the model, else the model name.
- Column name: `@map("name")` on the field, else the field name.
- Skip `datasource` / `generator` blocks. Skip `view` models. Skip fields that are relation-only (no native type, only `Model` / `Model[]`) — those become FKs from `@relation` fields that do have a native type (`userId String` plus `user User @relation(...)`).
- PK: `@id` or `@@id([a, b])`.
- Unique: `@unique` or `@@unique`.
- Index: `@@index`.
- FK: a scalar field listed in `@relation(fields: [userId], references: [id])`.

Do not run `prisma migrate` from this skill. Do not run `prisma generate` to build the map. `getDMMF` is allowed only if it is given the schema file bytes and no datasource URL; the template parser does not need it.

## TypeORM / MikroORM / Medusa

If SQL migrations exist, replay those (same as plain SQL). Entity classes drift from what actually ran.

If there are no SQL files:

- TypeORM: `@Entity('name')` / `@Entity({ name: 'name' })`, `@Column`, `@PrimaryColumn`, `@ManyToOne` + `@JoinColumn`.
- MikroORM: `@Entity({ tableName })`, `@PrimaryKey`, `@Property`, `@ManyToOne`.
- Medusa: `model.define('name', { ... })` plus Mikro migrations under `src/modules/<mod>/migrations/`.

Extend `scripts/lib/data-map.mjs` in the app rather than inventing a second generator. Until that parser exists, say so in the Initial report and fall back to SQL migrations.

## Plain SQL

Replay statements in filename order (then in-file order). Keep a catalog of tables, columns, PKs, FKs, and indexes. Apply `ALTER` / `DROP` / `RENAME` onto that catalog. Ignore `INSERT` / `UPDATE` / `DELETE` / `GRANT` / `COMMENT ON`.

Parse `CREATE TABLE` and `ALTER TABLE`. Do not require pglite. `pg-query-parser` / pglite is an optional upgrade when this repo's SQL is too dialect-heavy for the template parser; it still must run in-process with no `DATABASE_URL`.

Identifier rules: strip quotes (`"users"`, `` `users` ``). Lowercase unquoted names. Keep quoted names as written except the surrounding quotes.

## Migration folder vs schema

| Source | Shape comes from | Diff for Scoped mode also reads |
| --- | --- | --- |
| Drizzle | schema files | `drizzle/` (or config `out`) |
| Prisma | `schema.prisma` | `prisma/migrations/` |
| ORM entities | entities, or SQL if present | that ORM's `migrations/` |
| SQL | the migration files themselves | the same folder |

Migrations **run** in the app's deploy path (GKE Job, `migrate.sh`, Railway release, …). This skill never applies them. CI never applies them.

## Ledger tables (always exclude)

`__drizzle_migrations`, `_prisma_migrations`, `schema_migrations`, `knex_migrations`, `knex_migrations_lock`, `mikro_orm_migrations`, `typeorm_migrations`, `flyway_schema_history`, `atlas_schema_revisions`, `goose_db_version`.
