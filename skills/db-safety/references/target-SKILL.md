---
name: db-safety
description: Run a read-only SQL query against hosted Postgres. Forces a read-only transaction and refuses writes. Use for yarn db:readonly. Never for seed or migrate.
---

# Hosted DB (read-only)

Production hosts: {{productionHosts}}. Do not migrate, seed, or schema-push those hosts.

## Command

```bash
{{readonlyCommand}} --env prod --counts
{{readonlyCommand}} --env prod --migrations
{{readonlyCommand}} --sql 'select 1'
```

Parses SQL and refuses INSERT/UPDATE/DELETE/DDL, then `BEGIN READ ONLY`. Never prints the URL, password, or JWT.

Writes belong on local Postgres through cloud-agent start / `{{seedCommand}}`.
