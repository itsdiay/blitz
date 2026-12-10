---
name: agent-efficiency
description: >-
  Install repo-level cloud-agent efficiency tooling in the current app:
  environment bootstrap, yarn verify, seed/login, headed screenshots,
  production-DB guards, and a secrets-manager wrapper. Part of
  grok-cloud-agent-toolkit. Use when installing that toolkit, or when
  agents reinvent login, screenshots, or CI locally.
---

# Agent efficiency

This is the installer for [grok-cloud-agent-toolkit](../RECIPE.md). It is not a loaded Blitz skill.

Stand up the tooling that gets a cloud agent from boot to a real local screenshot without reinventing setup. This component ships in Blitz. It does **not** install into Blitz. The scripts belong in the **app you are working in**.

Target layout (pstack): `.cursor/skills/<name>/SKILL.md` plus `scripts/`. The app's `package.json` gets thin aliases (`verify`, `shot`, `seed:local`, `login`, `db:readonly`, `secrets:exec`) that point at those scripts.

Do not copy this Blitz `SKILL.md` into the app. The installer writes a short usage skill per tool. A local copy of this file would shadow the installer.

## When to use

- Agents spend minutes rediscovering install, login, seed, or PR screenshots.
- There is no `.cursor/environment.json`, no `verify`, or no headed `shot`.
- You want one PR that wires the whole set.

Run a sibling component instead when you only need one piece: [cloud-agent-env](../cloud-agent-env/SKILL.md), [verify](../verify/SKILL.md), [seed-login](../seed-login/SKILL.md), [shot](../shot/SKILL.md), [db-safety](../db-safety/SKILL.md), [secrets-exec](../secrets-exec/SKILL.md).

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop.
2. **Existing install.** If `.cursor/agent-efficiency.json` exists, read it. Only reinstall when it is missing, stale, or the user asked to refresh (`--force`).
3. **Detect.** From this component folder:

   ```bash
   node scripts/install.mjs --root <app-repo> --yes
   ```

   Run that from this component folder (`recipes/grok-cloud-agent-toolkit/agent-efficiency/`). `--yes` writes detected defaults. The installer asks (via the `questions` list it prints) for production DB hosts, roles, and ports when they are not in the repo. Pass `--config overlay.json` to set them without a prompt.

   Detection covers package manager, workspaces, typecheck/lint/test/build scripts, Vite/Next/Express, Drizzle/Prisma, Playwright, Infisical, git remote, and schema/migration paths. Non-localhost `DATABASE_URL` is refused for writes even if `productionHosts` is empty.
4. **Confirm config.** Open `.cursor/agent-efficiency.json`. Fill `database.productionHosts` (hostname substrings), `roles` (default `admin` / `member` / `viewer`), `webOrigin` / `apiOrigin`, `login.kind`, and `secrets.kind`. Re-run the installer with `--config` if you changed them.
5. **App-specific fixtures.** Edit `.cursor/skills/seed-login/scripts/fixtures.mjs` so each seeded role owns enough rows to render main screens. Do not add preview or auth-bypass modes to product code.
6. **Snapshot.** After a green `bash scripts/cloud-agent-install.sh` on a cloud agent, take a Cursor environment snapshot. Notes: `.cursor/cloud-agent.md`.
7. **Prove.** From the app repo:

   ```bash
   yarn verify
   yarn seed:local --dry-run
   yarn login --as admin --dry-run
   yarn db:readonly --sql 'select 1'   # must refuse INSERT
   ```

   `yarn shot` needs headed Chrome, `scrot`, and a running local UI. If this environment cannot open a display, run the unit tests in this skill instead and say so.
8. **Report.** Stack detected, files written, aliases added, anything skipped.

## What the installer writes

| In the app | Purpose |
| --- | --- |
| `.cursor/agent-efficiency.json` | Ports, roles, DB hosts, checks, secrets kind |
| `.cursor/environment.json` | Cloud-agent `install` / `start` |
| `.cursor/rules/cloud-agent.mdc` | Always-on contract |
| `.cursor/skills/<tool>/scripts/` | Commands. `package.json` aliases point here |
| `scripts/cloud-agent-install.sh`, `scripts/cloud-agent-start.sh` | Bootstrap |
| `AGENTS.md` `## Cloud agent contract` | Short rules so briefs can drop boilerplate |

## Do not

- Hardcode a client, host, or role set. Detect or ask.
- Install into this plugin.
- Print passwords, tokens, JWTs, or `DATABASE_URL`.
- Composite a fake browser address bar, or spawn a computerUse subagent for PR screenshots, once `shot` is installed.
- Write to a hosted database from seed, migrate, or schema push.
