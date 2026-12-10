# Environment files

Each app owns its stage files. Shared secrets live in Infisical. Slim stage files are bootstrap only: ports, local database and Redis URLs, `INFISICAL_ENVIRONMENT`, and `USE_INTERNAL_NETWORK=false`.

Copied from the canonical reference repo file `.cursor/rules/conventions/env-files.mdc`. The rules in this file are what to follow. Inject scripts and overlay order are [infisical.md](infisical.md).

There is no required app list. Copy the stage files the sibling app already ships.

## Rules

1. Do not add a monorepo-root `.env` for application config. A root `.env.example`, when one exists, only points at per-app examples.
2. Do not load env by walking `import.meta.url` to the repo root. Workspace scripts run with `cwd` = `apps/<app>`. Use `import "dotenv/config"` or `dotenv.config()` with no path. Prefer `.env.dev` as the local file.
3. A new app ships `apps/<app>/.env.dev.example`, the other `*.example` stage files that sibling already has, `apps/<app>/.env.local.example`, and `apps/<app>/.infisical.json`. Document `cp apps/<app>/.env.dev.example apps/<app>/.env.dev`. `.env.local.example` lists only the override keys (no secrets). Copy it to `.env.local` for this machine.
4. Never commit a stage `.env`, `.env.dev`, `.env.staging`, `.env.prod`, or `.env.local`. Commit examples only, including `.env.local.example`. `.infisical.json` is committed. `workspaceId` is not a secret.
5. `packages/` never read `process.env`. The rule is [packages-no-process-env](../../../../rules/packages-no-process-env.mdc). The app validates required vars in `apps/<app>/src/env.ts` and passes config in. `yarn workspace @<scope>/<app> env:check` imports that module.
6. Do not add a `.env.sandbox` (or a second env tree) for a flavor. Stage files are the deploy surface. The app selects a catalog at runtime.
7. Secrets stay in Infisical. Do not put signing keys, admin account lists, or observability tokens in a slim example. The dotenv escape hatch is the repo's existing `dev:dotenv` script, not a new secret file.
8. `USE_INTERNAL_NETWORK` selects private vs public connection URLs at the app boundary. Unset means private URLs (in-cluster). Every local stage file sets `false`. When false, prefer `DATABASE_PUBLIC_URL`, `REDIS_PUBLIC_URL`, and the other `*_PUBLIC_URL` twins, and fall back to the private var when the public one is unset. Local Infisical inject overrides keys present in the slim stage file, then keys present in `.env.local`. Keys absent from both keep the Infisical value.

## Local file

Active local file for `yarn dev` is `apps/<app>/.env.dev`. Staging and prod overlays are `apps/<app>/.env.staging` and `apps/<app>/.env.prod`. One Infisical project per app, bound by that app's `.infisical.json`.

`apps/<app>/.env.local` is the gitignored per-machine override. The inject path applies it after the stage file. A key in `.env.local` replaces the Infisical or stage-file value. A key absent from `.env.local` stays as it was. Commit `apps/<app>/.env.local.example` with those keys and local defaults. Do not put secrets in either file.

Do not point a new app at another app's Infisical project.

## Cursor rules

When you add or wire an app, write or update `.cursor/rules/local-dev.mdc` with `alwaysApply: true` (name and path: [repo-rules](../../../../rules/repo-rules.mdc). State:

- the root `dev:<app>` command and `yarn infisical:login` on a laptop
- cloud-agent Infisical: `<APP>_INFISICAL_CLIENT_ID`, `<APP>_INFISICAL_CLIENT_SECRET`, `<APP>_INFISICAL_SITE_URL` (names only)
- local inject is `scripts/infisical-dev.sh` with the user CLI session and that app's `.infisical.json`
- pod start is `start.sh` universal-auth with the five bootstrap env vars
- which slim stage files exist and that they override only keys they set
- `.env.local` is the gitignored per-machine override, applied after the stage file. Keys it sets win. Commit `.env.local.example` only
- never commit live env files or secret values

The inject behavior is [infisical.md](infisical.md). Copy that. Do not invent a second injector. Do not paste a secret value or a real `workspaceId` into the rule.
