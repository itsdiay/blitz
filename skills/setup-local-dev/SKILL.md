---
name: setup-local-dev
description: >-
  Get the app in the current workspace running locally and write
  .agents/rules/local-dev.md. Use for /setup-local-dev, first-time local
  setup, missing Infisical cloud-agent secrets, or when feature-map,
  visual-qa, or pull-request cannot find the local-dev rule.
---

# Set up local dev

Run the **app in this workspace** until it is actually up, then write how to do that so the next agent (and a human) can repeat it. Do not add start scripts or a driver CLI. Do not write secret values anywhere in git.

This skill does not run against Blitz. Blitz is the plugin. If the workspace is this plugin, stop.

For cloud-agent bootstrap (`.cursor/environment.json`, verify, seed/login, headed screenshots, DB guards), follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) instead of reinventing those scripts here. After it is installed, use the app's `.agents/skills/verify`, `.agents/skills/shot`, and the other skills that recipe wrote.

The rule path is [repo-rules](../../rules/repo-rules.mdc): `.agents/rules/local-dev.md`. Infisical detail is [infisical.md](../../recipes/yarn-monorepo-scaffold/add-app/references/infisical.md) (local inject, overlay order, and cloud-agent machine identity). Do not duplicate those steps here.

## Order

1. **Existing rule.** If `.agents/rules/local-dev.md` exists, follow it. Only keep going through the later steps when it is missing, stale, or the commands in it fail.
2. **How this repo starts.** Read README, `package.json` scripts, Makefile, docker-compose, `.infisical.json`, and sibling `.agents/rules`. Note the dev command, ports, seed data, and extra services. Use that repo's commands. Do not invent a second injector; apps copied from the canonical reference repo use `scripts/infisical-dev.sh` as in [infisical.md](../../recipes/yarn-monorepo-scaffold/add-app/references/infisical.md).
3. **Infisical on a cloud agent.** Derive `<APP>` from the git repo name (or the directory name) in SCREAMING_SNAKE_CASE (`acme` → `ACME`, `my-app` → `MY_APP`). Require these environment variables, names only:
   - `<APP>_INFISICAL_CLIENT_ID`
   - `<APP>_INFISICAL_CLIENT_SECRET`
   - `<APP>_INFISICAL_SITE_URL`
   If any is missing in a non-interactive cloud agent, **stop**. Ask the user to create a machine identity and set the three secrets. Point them at the **Cloud agent machine identity** section of [infisical.md](../../recipes/yarn-monorepo-scaffold/add-app/references/infisical.md). Do not guess values. Do not write placeholders into `.env.local`.
   On a laptop with a TTY, `yarn infisical:login` / `infisical login` is enough; the three `<APP>_` vars are not required there.
4. **Start the app.** Use tmux on a cloud agent. On a desktop agent shell, prefer the user's interactive terminal ([long-running-dev-servers](../../rules/long-running-dev-servers.mdc)). One listener per port. Wait until the UI or health endpoint is actually usable. Map the three `<APP>_` vars onto the session-only names the wrapper already understands (`INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET`, `INFISICAL_SITE_URL` / `INFISICAL_API_URL`) when using universal-auth. Never echo secrets. Never commit them.
5. **Blocked.** If something else stops you (Docker down, empty database, missing `.env.local` keys, a port fight, Infisical 403), say exactly what failed, what you tried, and what the user must do. Work with them. Do not skip to a fake "running" state.
6. **Write the rule.** Create or update `.agents/rules/local-dev.md` with `trigger: always_on` and `alwaysApply: true`, and symlink `.cursor/rules/local-dev.mdc` → `../../.agents/rules/local-dev.md`. Include:
   - prerequisites (Node, Yarn, Infisical CLI, Docker if needed)
   - Infisical: laptop login vs cloud-agent `<APP>_INFISICAL_*` **names** (no values)
   - commands and ports that actually worked
   - `.env.local` keys that must exist (names only), seeds, sidecar services
   - anything surprising you hit
   Never write secret values, tokens, or a real `workspaceId`.

## After

`/feature-map`, `/visual-qa`, and `/pull-request` read this rule to start the app. Keep it true.
