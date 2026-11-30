---
name: cloud-agent-env
description: >-
  Wire .cursor/environment.json plus install/start scripts so cloud agents
  boot with deps, Playwright Chromium, scrot, and local Postgres instead of
  rediscovering setup. Use for /cloud-agent-env, missing environment.json,
  or slow agent bootstrap.
---

# Cloud agent environment

Install Cursor cloud-agent bootstrap into the **app you are working in**. This skill ships in Blitz. Do not copy this `SKILL.md` into the app.

## Order

1. **Stop if this is Blitz.**
2. **Detect or reuse** `.cursor/agent-efficiency.json`. If it is missing, run `/agent-efficiency` (or this skill's installer still calls detect through the orchestrator).
3. **Install.**

   ```bash
   node ../agent-efficiency/scripts/install.mjs --root <app-repo> --yes --skills cloud-agent-env
   ```

   Run from this skill folder. The orchestrator lives at `skills/agent-efficiency/`.

4. **Check** `.cursor/environment.json` uses **bash** (not `sh`) for `scripts/cloud-agent-install.sh` and `scripts/cloud-agent-start.sh`. Snapshot steps land in `.cursor/cloud-agent.md`.
5. **Report** install/start paths, terminals, and whether an existing custom start script was skipped (no generated-file marker).

## What install does

- Package-manager install (`yarn --immutable` / `npm ci` / `pnpm` / `bun`).
- Playwright Chromium when the app depends on Playwright.
- `scrot` and `xdotool` for headed screenshots.
- Local Postgres client/server if `psql` is missing.
- Infisical CLI only when `secrets.kind` is `infisical`.

Start writes gitignored `.env.local` overlays from config, refuses a non-localhost database URL, seeds, then tmux-starts each `start.services` entry.

## Do not

- Use `sh scripts/cloud-agent-*.sh`. The scripts are bash.
- Point start at a hosted `DATABASE_URL`.
- Bake secret values into `environment.json` or the snapshot doc.
