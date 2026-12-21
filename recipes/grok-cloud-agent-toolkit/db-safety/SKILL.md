---
name: db-safety
description: >-
  Install production-DB guards: seed and migrate refuse the production
  host, and db:readonly runs queries in a read-only transaction after
  refusing writes. Part of grok-cloud-agent-toolkit. Use for yarn db:readonly
  or hosted SQL checks.
---

# Database safety

This is the database-guard step of [grok-cloud-agent-toolkit](../RECIPE.md). It is not a loaded Blitz skill.

Install localhost-only write guards and `db:readonly` into the **app you are working in**. Do not copy this `SKILL.md` into the app. The copy agents run lives at `.agents/skills/db-safety/` in that app.

Any non-localhost `DATABASE_URL` is treated as hosted. `database.productionHosts` documents known prod hostnames; it is not required for the refuse-writes default. Hosted migrate is allowed only when an env flag in `hostedMigrateAllowEnv` is true (default `RENDER`).

## Order

1. **Stop if this is Blitz.**
2. **Ask or detect** production host substrings (for example `db.YOUR_PROJECT.example.com` or `.rds.amazonaws.com`). Put them in `.agents/agent-efficiency.json`.
3. **Install.**

   ```bash
   node ../agent-efficiency/scripts/install.mjs --root <app-repo> --yes --skills db-safety
   ```

   Run from this skill folder.

4. **Using**

   ```bash
   yarn db:readonly --env prod --counts
   yarn db:readonly --env prod --migrations
   yarn db:readonly --sql 'select 1'
   ```

   The script parses SQL and **refuses** INSERT/UPDATE/DELETE/DDL, then `BEGIN READ ONLY`. Never prints the URL, password, or JWT. Optional `DATABASE_URL_READONLY` is used when present.
5. **Wire seed/migrate.** Import `assertLocalDatabaseUrl` / `assertMigrationAllowed` from `.agents/skills/agent-efficiency/scripts/lib/db-url.mjs` at those command entrypoints if the app does not already guard them.
6. **Report** hosts configured and a passing refuse-write check (`--sql INSERT…` must fail before connecting).

## Do not

- Seed, drizzle-kit push, prisma migrate, or SQL apply against hosted Postgres from a laptop or cloud agent.
- Log connection strings.

For the collapsed single-job CI pattern (`.github/workflows/database-guard.yml` with optional conditional throwaway Postgres apply), see [`skills/data-map/references/enforcement.md`](../../../skills/data-map/references/enforcement.md).
