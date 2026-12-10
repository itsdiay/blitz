# Recipe: Grok cloud-agent toolkit

End-to-end setup that installs cloud-agent efficiency tooling **into an app repo** (a [Yarn monorepo](../yarn-monorepo-scaffold/RECIPE.md) app, or a standalone service). One installer writes the bootstrap, local verify, seed/login, headed screenshots, production-DB guards, and a secrets wrapper. Grok and other Cursor agents then use the copies under that app's `.cursor/`, not these Blitz files.

```text
Blitz recipes/grok-cloud-agent-toolkit/
  agent-efficiency/scripts/install.mjs
        │ copies scripts + short usage skills
        ▼
App repo
  .cursor/agent-efficiency.json
  .cursor/environment.json          bash install, then bash start
  .cursor/rules/cloud-agent.mdc
  .cursor/skills/<tool>/scripts/    verify, shot, seed-login, db-safety, secrets-exec
  .cursor/cloud-agent.md
  scripts/cloud-agent-install.sh
  scripts/cloud-agent-start.sh
  package.json aliases              yarn verify, yarn shot, …
```

## What it sets up

Installed paths in the **app** stay `.cursor/…`. Do not rename them. The installer and the unit tests depend on those paths.

| In the app | Purpose |
| --- | --- |
| `.cursor/agent-efficiency.json` | Ports, roles, DB hosts, checks, secrets kind. No secrets |
| `.cursor/environment.json` | Cloud-agent `install` / `start` (`bash`, not `sh`) |
| `.cursor/cloud-agent.md` | Snapshot notes |
| `.cursor/rules/cloud-agent.mdc` | Always-on contract |
| `.cursor/skills/verify/scripts/` | `yarn verify` and `yarn verify:changed` |
| `.cursor/skills/seed-login/scripts/` | `yarn seed:local`, `yarn login --as <role>` |
| `.cursor/skills/shot/scripts/` | Headed PR screenshots, real address bar |
| `.cursor/skills/db-safety/scripts/` | `yarn db:readonly` (SELECT only) |
| `.cursor/skills/secrets-exec/scripts/` | `yarn secrets:exec` |
| `.cursor/skills/agent-efficiency/scripts/lib/` | Shared helpers the scripts import |
| `scripts/cloud-agent-install.sh`, `scripts/cloud-agent-start.sh` | Bootstrap |
| `AGENTS.md` section `Cloud agent contract` | Short rules so briefs can drop boilerplate |

Components in this recipe (siblings, so `install.mjs` can see them):

| Piece | When |
| --- | --- |
| [agent-efficiency](agent-efficiency/SKILL.md) | The whole set. This is the installer |
| [cloud-agent-env](cloud-agent-env/SKILL.md) | `.cursor/environment.json` and the bash scripts only |
| [verify](verify/SKILL.md) | Local typecheck/lint/test/build so agents do not poll GitHub Actions |
| [seed-login](seed-login/SKILL.md) | One local user per role |
| [shot](shot/SKILL.md) | Headed screenshots on orphan `pr-screenshots` |
| [db-safety](db-safety/SKILL.md) | Refuse production writes; hosted reads are SELECT-only |
| [secrets-exec](secrets-exec/SKILL.md) | One secrets-manager login per session |

Do not copy these Blitz `SKILL.md` files into the app. The installer writes a short usage skill per tool from each `references/target-SKILL.md`.

## Prerequisites

- An app repo with `package.json`. This recipe does not install into the Blitz plugin.
- Node on the operator machine (the installer is plain Node; the app's own package manager is detected).
- For screenshots later: headed Chrome, `scrot`, `xdotool`, and a running local UI. The install script prepares those on a cloud agent.
- Owner approval before writing `.cursor/` into a repo you do not own, and before any snapshot of a cloud-agent environment.

## Secrets and where they live (names only)

`.cursor/agent-efficiency.json` holds hostnames, ports, and role emails. It does not hold passwords, tokens, or `DATABASE_URL`.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `<APP>_INFISICAL_CLIENT_ID` / `<APP>_INFISICAL_CLIENT_SECRET` / `<APP>_INFISICAL_SITE_URL` | Cursor cloud-agent secrets, when `secrets.kind` is `infisical` | [secrets-exec](secrets-exec/SKILL.md) and the start script |
| `LOCAL_FIXTURE_PASSWORD` | Process env for seed/login, never git | [seed-login](seed-login/SKILL.md) |
| App stage secrets | Infisical or `.env.local` (gitignored) | The app, via `yarn secrets:exec` or the existing inject script |

Infisical machine-identity detail: [infisical.md](../yarn-monorepo-scaffold/add-app/references/infisical.md).

## Ordered steps

### A. Install the whole set

From a Blitz checkout (the plugin tree, or this repo):

```bash
node recipes/grok-cloud-agent-toolkit/agent-efficiency/scripts/install.mjs \
  --root <app-repo> --yes
```

`--yes` writes detected defaults. Pass `--config overlay.json` to set production DB hosts, roles, and ports without a prompt. `--skills verify,shot` installs a subset. `--force` refreshes generated files.

The installer finds sibling components because it lives at `agent-efficiency/scripts/` and the other six directories sit next to `agent-efficiency/`. Do not split them into another folder.

Detection covers package manager, workspaces, typecheck/lint/test/build scripts, Vite/Next/Express, Drizzle/Prisma, Playwright, Infisical, git remote, and schema/migration paths. Non-localhost `DATABASE_URL` is refused for writes even when `productionHosts` is empty.

### B. Confirm config and fixtures

1. Open `.cursor/agent-efficiency.json`. Fill `database.productionHosts` (hostname substrings), `roles` (default `admin` / `member` / `viewer`), `webOrigin` / `apiOrigin`, `login.kind`, and `secrets.kind`. Schema: [agent-efficiency/references/config.schema.md](agent-efficiency/references/config.schema.md).
2. Edit `.cursor/skills/seed-login/scripts/fixtures.mjs` so each seeded role owns enough rows to render main screens. Do not add preview or auth-bypass modes to product code.
3. If `.cursor/agent-efficiency.json` already exists, read it. Reinstall only when it is missing, stale, or the user asked to refresh.

### C. One piece only

Run the same installer with `--skills` from that component's folder, or pass the Blitz path above. Examples:

```bash
node recipes/grok-cloud-agent-toolkit/agent-efficiency/scripts/install.mjs \
  --root <app-repo> --yes --skills verify

node recipes/grok-cloud-agent-toolkit/agent-efficiency/scripts/install.mjs \
  --root <app-repo> --yes --skills cloud-agent-env
```

`cloud-agent-env` also writes `scripts/cloud-agent-install.sh`, `scripts/cloud-agent-start.sh`, `.cursor/environment.json`, and `.cursor/cloud-agent.md`.

### D. Snapshot

After a green `bash scripts/cloud-agent-install.sh` on a cloud agent, take a Cursor environment snapshot so the next boot reuses Playwright Chromium, `scrot`, and local Postgres. Notes land in `.cursor/cloud-agent.md`.

## How to verify it works

From the app repo:

```bash
yarn verify
yarn seed:local --dry-run
yarn login --as admin --dry-run
yarn db:readonly --sql 'insert into users(id) values (1)'    # must refuse before connecting
```

- [ ] `.cursor/environment.json` `install` and `start` are `bash scripts/cloud-agent-*.sh`, not `sh`.
- [ ] `package.json` aliases point at `.cursor/skills/<tool>/scripts/…` (see the table above).
- [ ] Seed and migrate refuse a non-localhost `DATABASE_URL`.
- [ ] `yarn shot` is only claimed when a headed display is available. Otherwise say so. The unit tests in `agent-efficiency/scripts/` cover the markdown and the guards.
- [ ] No password, token, JWT, or `DATABASE_URL` was printed.

In this Blitz repo, the toolkit tests are:

```bash
node --test $(find recipes/grok-cloud-agent-toolkit -name '*.test.mjs')
```

## How to undo it

1. In the app repo, remove the generated files: `.cursor/agent-efficiency.json`, `.cursor/environment.json`, `.cursor/cloud-agent.md`, `.cursor/rules/cloud-agent.mdc`, `.cursor/skills/{agent-efficiency,verify,seed-login,shot,db-safety,secrets-exec}/`, and `scripts/cloud-agent-install.sh` / `scripts/cloud-agent-start.sh` when they still contain the generated-file marker.
2. Remove the `verify`, `verify:changed`, `shot`, `seed:local`, `login`, `db:readonly`, and `secrets:exec` aliases from `package.json` if nothing else calls them.
3. Remove the `## Cloud agent contract` section from `AGENTS.md`.
4. Leave product fixtures and schema guards you edited by hand until the owner asks. Those are app code, not the installer output.

## Do not

- Install this toolkit into the Blitz plugin checkout (no product `package.json` target).
- Rename `.cursor/skills/`, `.cursor/environment.json`, `.cursor/rules/cloud-agent.mdc`, or `.cursor/agent-efficiency.json` in the app. Runtime scripts look those paths up.
- Composite a fake browser address bar, or spawn a computerUse subagent for PR screenshots, once `shot` is installed.
- Write to a hosted database from seed, migrate, or schema push.
- Hardcode a client, host, or role set. Detect or ask.
