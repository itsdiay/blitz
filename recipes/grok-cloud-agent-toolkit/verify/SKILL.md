---
name: verify
description: >-
  Install a local verify command (typecheck, lint, test, build, PR-body and
  migration gates, plus a changed-files variant) so agents do not poll GitHub
  Actions. Part of grok-cloud-agent-toolkit. Use for yarn verify or
  billing-blocked CI.
---

# Verify

This is the local-checks step of [grok-cloud-agent-toolkit](../RECIPE.md). It is not a loaded Blitz skill.

Install `verify` / `verify:changed` into the **app you are working in**. Do not copy this `SKILL.md` into the app. The copy agents run lives at `.agents/skills/verify/` in that app.

After install, agents run the app alias (`yarn verify` or `npm run verify`) instead of polling `gh pr checks`.

## Order

1. **Stop if this is Blitz.**
2. If `.agents/skills/verify/scripts/verify.mjs` already exists in the app, skip to **Using** unless the user asked to refresh.
3. **Install.**

   ```bash
   node ../agent-efficiency/scripts/install.mjs --root <app-repo> --yes --skills verify
   ```

   Run from this skill folder.

   Detect fills `checks` from `package.json` (`typecheck`, `lint:errors` or `lint`, `test`, `build`, plus `data-map:check` and `maps:check` when present) and `schemaPaths` from Drizzle/Prisma/SQL migrations.
4. **Using**

   ```bash
   yarn verify
   yarn verify:changed
   yarn verify --body-file /tmp/pr.md --base origin/main
   ```

   `--body-file` lints `## Database changes` the same way CI would when schema/migration paths change. Other PRs omit that section entirely (no placeholder).
5. **Report** which scripts ran and which were skipped because they are absent from `package.json`.

## Do not

- Connect to hosted Postgres from these checks (repo files only, except the app's own unit tests).
- Treat a skipped GitHub required check as a signal to wait. Report `verify` instead.
