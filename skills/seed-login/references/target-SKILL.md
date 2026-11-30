---
name: seed-login
description: Seed deterministic local users (one per role) and sign in without SQL hacks. Use for yarn seed:local, yarn login, empty local DB, or screenshot auth.
---

# Local seed and login

Local Postgres only. Refuses any `DATABASE_URL` that is not localhost.

## Users

| Key | Email | Role |
| --- | --- | --- |
{{rolesTable}}

Password is `LOCAL_FIXTURE_PASSWORD` in `scripts/users.mjs`. **Do not print it.** Fill `scripts/fixtures.mjs` with owner-scoped rows so main screens are not empty.

## Commands

```bash
{{seedCommand}}
{{loginCommand}} --as admin
```

Never add preview/auth-bypass modes to product code for screenshots. Use these users or `{{shotCommand}} --mock-api`.
