---
name: secrets-exec
description: >-
  Install a secrets-manager wrapper (Infisical machine identity with one
  login per session, or dotenv) so agents do not rebuild login --plain
  inline. Part of grok-cloud-agent-toolkit. Use for yarn secrets:exec or
  repeated CLI logins.
---

# Secrets exec

This is the secrets-wrapper step of [grok-cloud-agent-toolkit](../RECIPE.md). It is not a loaded Blitz skill.

Install a single wrapper that injects secrets into a command. Do not copy this `SKILL.md` into the app.

Do not rebuild `infisical login --method=universal-auth … --plain` inline. One machine-identity login is cached per session (mode 600 under `/tmp`). Never print the token, client secret, password, JWT, or `DATABASE_URL`.

## Order

1. **Stop if this is Blitz.**
2. **Detect** `.infisical.json` (kind `infisical`), else `.env.example` (kind `dotenv`), else `none`. Prefix is the repo name in `SCREAMING_SNAKE_CASE` (`acme` → `ACME`).
3. **Install.**

   ```bash
   node ../agent-efficiency/scripts/install.mjs --root <app-repo> --yes --skills secrets-exec
   ```

   Run from this skill folder.

4. **Cloud agent machine identity** (Infisical): require `<APP>_INFISICAL_CLIENT_ID`, `<APP>_INFISICAL_CLIENT_SECRET`, `<APP>_INFISICAL_SITE_URL` as Cursor secrets. Names only in git. Detail: [infisical.md](../../yarn-monorepo-scaffold/add-app/references/infisical.md).
5. **Using**

   ```bash
   yarn secrets:exec apps/server -- <cmd>
   yarn secrets:exec apps/server --env prod -- <cmd>
   ```

   `none` execs the command as-is. `dotenv` loads the first existing `.env.local` / `.env` without overriding already-set keys.
6. **Report** kind, app dir, and prefix.

## Do not

- Commit machine-identity values.
- Probe Infisical with `infisical user get token` (it can start a TUI and hang).
- Use hosted `DATABASE_URL` from a secrets inject for seed or migrate. Use [db-safety](../db-safety/SKILL.md).
