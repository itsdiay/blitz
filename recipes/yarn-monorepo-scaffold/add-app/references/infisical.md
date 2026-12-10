# Infisical injection

Copy the canonical inject scripts. Do not write a new injector, a dotenv-only boot, or a build step that bakes app secrets into the image.

Canonical source (named once): the canonical reference repo. Full files are not in blitz. Copy these path shapes from one app:

- `scripts/infisical-dev.sh`
- `scripts/strip-empty-env.sh`
- `scripts/apply-local-env-override.cjs` (called by `strip-empty-env.sh`)
- `apps/<app>/start.sh` and, when that app migrates, `apps/<app>/migrate.sh`

Docker `CMD` is `./apps/<app>/start.sh`. Some images also set `ENTRYPOINT` to `tini`. The migrate Job overrides the command to `migrate.sh`. It is not the image default.

## Local dev

`yarn dev` in an app package calls the wrapper, then a dotenv-free script:

```json
"dev": "../../scripts/infisical-dev.sh apps/<name> yarn run dev:dotenv"
```

`dev:staging` and `dev:prod` set `INFISICAL_ENVIRONMENT` and `LOCAL_ENV_FILE` (`.env.staging` or `.env.prod`) and call the same wrapper. `dev:head` on a web app, when that script exists, uses `INFISICAL_ENVIRONMENT=prod` and `LOCAL_ENV_FILE=.env.head`.

`scripts/infisical-dev.sh <app-dir> <command> [args...]`:

1. Read `<app-dir>/.infisical.json`. That committed file supplies `workspaceId` (the Infisical project id, not a secret) and `defaultEnvironment`. A missing file or a `REPLACE_WITH_*` workspace id fails the script. Each app has its own `.infisical.json`. Do not point a new app at another app's project.
2. Require the Infisical CLI on `PATH`.
3. Auth is the logged-in user CLI session (`~/.infisical/infisical-config.json`). The canonical local wrapper does not use machine-identity universal-auth. If there is no logged-in profile and stdin/stdout are a TTY, it runs `infisical login`. A non-interactive shell with no session exits and tells you to run `yarn infisical:login`. Do not probe with `infisical user get token`. That CLI starts a login TUI and hangs under yarn.
4. Resolve the env slug. First match wins: `INFISICAL_ENVIRONMENT` already in the process, else the same key in `<app-dir>/.env.dev`, else `<app-dir>/.env`, else `defaultEnvironment` from `.infisical.json`, else `dev`.
5. Domain, only when self-hosted: `INFISICAL_API_URL`, else `INFISICAL_DOMAIN`, else `INFISICAL_SITE_URL`, else the domain stored on the user CLI profile.
6. Pick one local overlay file. `LOCAL_ENV_FILE` if set (relative paths resolve under the app dir). Else `prod` or `production` uses `.env.prod`, `staging` uses `.env.staging`, and every other slug uses `.env.dev`.
7. `cd` to the app dir and exec:

```bash
infisical run \
  --project-config-dir "$CONFIG_DIR" \
  --env "$ENV_SLUG" \
  --recursive \
  --silent \
  -- "$REPO_ROOT/scripts/strip-empty-env.sh" "$@"
```

Pass `--domain` only when `INFISICAL_API_URL` is set.

`strip-empty-env.sh` then:

1. Unset every env var whose value is an empty string. Infisical blank placeholders (`DATABASE_URL=""`) would otherwise block the local file.
2. If `INFISICAL_REMOTE_OPS` is `1`, `true`, or `yes`: skip the local overlay, force `USE_INTERNAL_NETWORK=false`, and exec the command. That path is for laptop ops against a remote Infisical stage (`yarn db:migrate:prod`). It keeps Infisical connection URLs.
3. Otherwise exec `scripts/apply-local-env-override.cjs` on that one stage file, then call the same helper again for `<app-dir>/.env.local` when that file exists.

`apply-local-env-override.cjs` loads the file with override. A key present in the file replaces the Infisical value. A key absent from the file stays the Infisical value. If the file sets a private URL (`DATABASE_URL`, `REDIS_URL`, and the other private URL keys that script already clears) and does not set the `*_PUBLIC_URL` twin, the helper deletes the Infisical public twin so `USE_INTERNAL_NETWORK=false` does not keep a remote public host.

The second call loads `.env.local` the same way. A key present in `.env.local` replaces the Infisical or stage-file value. A key absent from `.env.local` stays as it was. Do not add a second override helper.

### Overlay order

1. Process env that was already non-empty (the wrapper only fills empty Infisical bootstrap keys from dotenv).
2. `infisical run` for the resolved slug.
3. Empty strings stripped.
4. One slim stage file wins for the keys it contains: `.env.dev`, `.env.staging`, `.env.prod`, or `LOCAL_ENV_FILE`.
5. `<app-dir>/.env.local`, when the file exists. Keys it sets win over Infisical and the stage file.

Slim stage files hold ports, `INFISICAL_ENVIRONMENT`, `USE_INTERNAL_NETWORK=false`, and local database or Redis URLs. `.env.local` holds per-machine overrides such as which backend origin to use. Secrets stay in Infisical. Commit `apps/<app>/.env.local.example` with those override keys and local defaults. The live `.env.local` stays gitignored.

### Set a secret

Create or update a secret with the Infisical CLI. Do not use the Infisical website, and do not commit the value. `PROJECT_ID` is `workspaceId` from `apps/<app>/.infisical.json`. Write the value to a `0600` temp file so it is not on the command line. Flags below are the ones the CLI invocation uses (`--projectId`, `--env`, `--path`, `--silent`):

```bash
file=$(mktemp)
chmod 600 "$file"
printf '%s' "$VALUE" >"$file"
infisical secrets set "DATABASE_URL=@${file}" \
  --projectId "$PROJECT_ID" \
  --env prod \
  --path / \
  --silent
rm -f "$file"
```

Do not echo `$VALUE`. If this repo already has `scripts/infisical-secret.sh`, call that instead. It runs the same `infisical secrets set`. Do not add that script to a repo that does not have it:

```bash
./scripts/infisical-secret.sh set apps/<app> DATABASE_URL="$VALUE" --env prod
```

Local inject stays `scripts/infisical-dev.sh`. Login for that path is `yarn infisical:login` (`infisical login`). Read a secret with `infisical secrets get <NAME> --projectId "$PROJECT_ID" --env prod --recursive --plain --silent`. Do not print the result into git, a workflow, or an image.

### Never commit

- `.env`, `.env.dev`, `.env.staging`, `.env.prod`, `.env.head`, `.env.local` (the live files). Commit the `*.example` twins only, including `.env.local.example`.
- `INFISICAL_CLIENT_SECRET`, signing keys, database passwords, or a copied production workspace id inside an example.
- `.infisical.json` is committed. `workspaceId` is a project id. Still do not paste a real id into a skill, a doc, or an example. Use a placeholder until `infisical init` in that app directory.

## Cloud agent machine identity

Laptop local-dev uses the user CLI session (`yarn infisical:login` / `infisical login`). Cloud agents have no TTY for that login. They use an Infisical machine identity with universal-auth.

Do not put machine-identity credentials in git, `.env.local`, `.env.local.example`, or `.cursor/rules`. Do not use the unprefixed pod names (`INFISICAL_CLIENT_ID`, …) as cloud-agent secret names. Those five unprefixed names are container bootstrap for `start.sh`.

### Secret names

On the Cursor cloud environment that runs this app, set:

- `<APP>_INFISICAL_CLIENT_ID`
- `<APP>_INFISICAL_CLIENT_SECRET`
- `<APP>_INFISICAL_SITE_URL`

`<APP>` is the git repo name (or the directory name) in SCREAMING_SNAKE_CASE. Hyphens become underscores. Examples: repo `acme` → `ACME_INFISICAL_CLIENT_ID`; repo `my-app` → `MY_APP_INFISICAL_CLIENT_ID`. If `.cursor/rules/local-dev.mdc` already names a prefix, use that.

`<APP>_INFISICAL_SITE_URL` is the Infisical instance (`https://app.infisical.com` or the self-hosted origin). It is not a secret in the Infisical sense, but it still lives with the other two as a cloud-agent env var so the agent does not hardcode a host.

If any of the three is missing on a cloud agent, stop and ask the user to set them. Do not invent values.

### What the user does

1. In Infisical: Organization → Access Control → Machine Identities → Create. Name it for this app and "cloud agent".
2. Add **Universal Auth** on that identity. Copy the client id and client secret once. The secret is shown once.
3. Grant the identity access to the Infisical project in `apps/<app>/.infisical.json` (`workspaceId`) and the **dev** environment, with permission to read secrets.
4. In the Cursor dashboard, open the cloud environment for this repo and add the three env vars under that environment's secrets. Not GitHub Actions secrets. Not a file in the repo.

### What the agent does (session only)

When the three vars are set, export them onto the names an existing wrapper already understands, then run the repo's own dev command. Do not write these exports into a committed file. Use bash indirect expansion so you copy **values**, not the names:

```bash
# APP is ACME, MY_APP, … — the SCREAMING_SNAKE repo slug
id_var="${APP}_INFISICAL_CLIENT_ID"
secret_var="${APP}_INFISICAL_CLIENT_SECRET"
site_var="${APP}_INFISICAL_SITE_URL"
export INFISICAL_CLIENT_ID="${!id_var}"
export INFISICAL_CLIENT_SECRET="${!secret_var}"
export INFISICAL_SITE_URL="${!site_var}"
export INFISICAL_API_URL="$INFISICAL_SITE_URL"
```

If this repo's `scripts/infisical-dev.sh` already tries universal-auth when `INFISICAL_CLIENT_ID` and `INFISICAL_CLIENT_SECRET` are set, `yarn dev:<app>` is enough after those exports.

If the wrapper is the canonical user-session-only script, log in once in the agent session, then wrap the same dev command:

```bash
INFISICAL_TOKEN=$(infisical login \
  --method=universal-auth \
  --client-id="$INFISICAL_CLIENT_ID" \
  --client-secret="$INFISICAL_CLIENT_SECRET" \
  --plain --silent)
if [ -z "$INFISICAL_TOKEN" ]; then
  echo "ERROR: infisical login returned an empty token" >&2
  exit 1
fi
export INFISICAL_TOKEN
# then this repo's infisical run / yarn dev:<app>, using --token when the wrapper needs it
```

Fail if login returns an empty token. Never print the token, client secret, or client id into git, a PR, or a rule file.

## Cursor rules

When you add or wire an app, write or update `.cursor/rules/local-dev.mdc` with `alwaysApply: true` (name and path: [repo-rules](../../../../rules/repo-rules.mdc). State:

- the root `dev:<app>` command and `yarn infisical:login` on a laptop
- cloud-agent Infisical: `<APP>_INFISICAL_CLIENT_ID`, `<APP>_INFISICAL_CLIENT_SECRET`, `<APP>_INFISICAL_SITE_URL` (names only; see Cloud agent machine identity above)
- local inject is `scripts/infisical-dev.sh` with the user CLI session and that app's `.infisical.json`
- pod start is `start.sh` universal-auth with the five bootstrap env vars
- which slim stage files exist and that they override only keys they set
- `.env.local` is the gitignored per-machine override, applied after the stage file. Keys it sets win. Commit `.env.local.example` only
- never commit live env files or secret values

Copy this inject behavior. Do not invent a second injector. Do not paste a secret value or a real `workspaceId` into the rule.

## Production pods

`start.sh` and `migrate.sh` are the container entry. They do not read the slim stage files and they do not call `infisical-dev.sh`. The image has no app secrets. The five bootstrap variables are plain container env (Kubernetes Secret or the platform's service env), names only:

- `INFISICAL_SITE_URL`
- `INFISICAL_CLIENT_ID`
- `INFISICAL_CLIENT_SECRET`
- `INFISICAL_PROJECT_ID`
- `INFISICAL_ENVIRONMENT`

Fail the process if any of those is unset. Then:

```sh
export INFISICAL_API_URL="$INFISICAL_SITE_URL"

INFISICAL_TOKEN=$(infisical login \
  --method=universal-auth \
  --client-id="$INFISICAL_CLIENT_ID" \
  --client-secret="$INFISICAL_CLIENT_SECRET" \
  --plain --silent)

# `export VAR=$(cmd)` hides a failed login. Capture, then test the token.
if [ -z "$INFISICAL_TOKEN" ]; then
  echo "ERROR: infisical login returned an empty token" >&2
  exit 1
fi
export INFISICAL_TOKEN

exec infisical run \
  --token "$INFISICAL_TOKEN" \
  --projectId "$INFISICAL_PROJECT_ID" \
  --env "$INFISICAL_ENVIRONMENT" \
  --recursive \
  -- yarn workspace @<scope>/<name> start
```

`migrate.sh` uses the same login and `infisical run`, then the app migrate script (`yarn workspace ... db:migrate`). The migrate script prefers `DATABASE_URL_MIGRATE` when that key is set after inject, otherwise `DATABASE_URL`. The GKE Job command is `/app/apps/<app>/migrate.sh`, not `start.sh`.

A web app's `start.sh` asserts the public keys the browser needs after inject, then starts Next. The root layout writes `window.ENV`. Do not pass `NEXT_PUBLIC_*` as Docker build-args for GKE.

Copy the sibling's `start.sh` and `migrate.sh` when you add an app. Point `INFISICAL_PROJECT_ID` at that app's Infisical project (the same id as `.infisical.json` `workspaceId`).

## How CI deploy relates

The GKE workflow builds and pushes the image. It does not export app secrets, Infisical client credentials, or `NEXT_PUBLIC_*` into the image or into workflow env. At pod start, `start.sh` logs in with the bootstrap env and pulls the rest. The GKE workflow shape is [gcp-gke-infra CI](../../../gcp-gke-infra/references/ci.md). A Railway service uses the same five bootstrap names and the same injector. App secrets stay in Infisical on both platforms. See [railway-infra](../../../railway-infra/RECIPE.md). This file is the injector.

## When this repo already differs

Copy the canonical scripts unless the repo already uses a different injector. Do not mix the two, and do not rename the repo onto the canonical scripts.

- One `scripts/strip-empty-env.sh` applies `apps/<app>/.env` and then `apps/<app>/.env.dev`. `.env.dev` wins. Either file alone is enough. The canonical script applies one stage file (`.env.dev`, `.env.staging`, or `.env.prod`), not `.env` then `.env.dev`.
- One local `scripts/infisical-dev.sh` tries machine-identity universal-auth when both `INFISICAL_CLIENT_ID` and `INFISICAL_CLIENT_SECRET` are set, then the user CLI session, then an interactive login. The canonical local wrapper is the user CLI session only. Universal-auth on the canonical path is `start.sh` / `migrate.sh`.
- One app selects public URLs with `USE_PUBLIC_NETWORKING=true`. The canonical flag is `USE_INTERNAL_NETWORK` (default true, laptop stage files set `false`).
- Root `package.json` `dev:*` calls `./scripts/infisical-dev.sh apps/<app> yarn workspace ...`. One web image still inlines `NEXT_PUBLIC_*` at image build. The canonical web image leaves those empty at build and injects them at pod start.
