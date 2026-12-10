---
name: seed-login
description: >-
  Install deterministic local seed data (one user per role, each owning
  fixture rows) and a login --as <role> helper so agents do not reinvent
  auth or empty-DB setup. Part of grok-cloud-agent-toolkit. Use for an empty
  local DB or screenshot auth.
---

# Seed and login

This is the seed step of [grok-cloud-agent-toolkit](../RECIPE.md). It is not a loaded Blitz skill.

Install local seed + `login --as <role>` into the **app you are working in**. Do not copy this `SKILL.md` into the app. The copy agents run lives at `.cursor/skills/seed-login/` in that app.

Default roles are `admin`, `member`, and `viewer`. Override emails and table/column names in `.cursor/agent-efficiency.json`. Seed and migrate refuse any `DATABASE_URL` that is not localhost.

## Order

1. **Stop if this is Blitz.**
2. **Install** (creates users helper, generic SQL upsert, and a no-op `fixtures.mjs`).

   ```bash
   node ../agent-efficiency/scripts/install.mjs --root <app-repo> --yes --skills seed-login
   ```

   Run from this skill folder.

3. **Fill fixtures.** Edit `.cursor/skills/seed-login/scripts/fixtures.mjs` so each role owns enough rows to render main screens. Do not encode product-specific tables in Blitz.
4. **Login kind.** `http-password` (default), `verify-code` (start → debug code → verify, then password), or `hook` (`.cursor/skills/seed-login/scripts/hooks/login.mjs`).
5. **Using**

   ```bash
   yarn seed:local
   yarn login --as admin
   ```

   `login` writes Playwright `storageState` under `login.authDir` (default `/tmp/app-auth`). Never print the password.
6. **Report** roles, login kind, and whether seed is localhost-guarded.

## Do not

- Seed a hosted database.
- Add preview or auth-bypass query params to product code for screenshots.
- Print `LOCAL_FIXTURE_PASSWORD` or session tokens.
