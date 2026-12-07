# Recipe: Grok GitHub read token

End-to-end flow: give a **Grok Bot** agent fast, cheap, **read-only** git access to a user’s or org’s GitHub repos so code reads and triage run as local `git` and `rg` on a clone — not dozens of GitHub connector file reads.

Connector reads come back truncated on big files, cost a model round trip each, and are slow. A real triage dropped from many connector calls to a few local searches. Pushing and PRs stay with cloud agents; this recipe is clone + pull only.

```text
GitHub (<OWNER> repos)
        │ fine-grained PAT (Contents: Read-only)
        ▼
Secrets manager  (e.g. Infisical /github/GITHUB_TOKEN_<OWNER>)
        │ infisical_get.sh → mode-600 token file
        ▼
Agent box
  credential helper (per <OWNER>)
  /workspace/repos/<repo>   git clone --filter=blob:none
        │
        ▼
Local triage: git pull · rg · read files
```

## What it sets up

1. **Org / account PAT policy** so fine-grained tokens work (and pending approvals when required).
2. **Fine-grained personal access token** (read-only Contents) for one resource owner.
3. **Secret storage** (team secrets manager or the bot’s masked secret request) — never paste into chat.
4. **Fetch helper** on the agent box (`infisical_get.sh`) that writes the token to a mode-`600` file without printing it.
5. **Per-owner git credential helper** so `https://github.com/<OWNER>/…` uses that token.
6. **Persistent local clones** under a workspace folder; agent memory/behavior note to prefer the clone.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/infisical_get.sh`](templates/infisical_get.sh) | Fetch one Infisical secret to a local file (no value printed) |
| [`templates/github-credential-helper.sh`](templates/github-credential-helper.sh) | Git credential helper: `username=x-access-token`, password from token file |

## Prerequisites

- GitHub org or user that owns the repos the agent must read.
- For an org: permission to open **Organization settings → Personal access tokens** (or an owner who will).
- Person whose account creates the token (often the same owner).
- Agent host with durable disk for clones and mode-`600`/`700` secret files.
- Optional: Infisical (or equivalent) machine identity the agent box can use; otherwise use the bot’s masked secret request and skip the Infisical fetch script.
- Owner approval before creating tokens or storing them in a shared secrets project.

## Secrets and where they live (names only)

Never print values. Never paste tokens into chat, PRs, logs, or routine prompts.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `GITHUB_TOKEN_<OWNER>` | Secrets manager folder `/github` (or bot masked secret) + mode-`600` file on the box | Credential helper / `git clone` |
| `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` / `INFISICAL_PROJECT_ID` | Operator / agent env | Optional `infisical_get.sh` |

`<OWNER>` in the secret name is the GitHub login or org slug, **uppercase**, with dashes turned into underscores (example: org `acme-labs` → `GITHUB_TOKEN_ACME_LABS`).

## Ordered steps

### A. Org PAT settings (org-owned repos)

In the org: **Settings → Personal access tokens**.

1. Keep **Allow access via fine-grained personal access tokens** on.
2. **Require administrator approval** may stay on. An owner’s own token may be approved right away; otherwise approve it under **Pending requests**.

Skip this section for a personal account that is itself the resource owner.

### B. Create the fine-grained token

From the person’s own account: [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new).

| Field | Value |
| --- | --- |
| Token name | `<agent> read-only` (or similar) |
| Expiration | about one year |
| Resource owner | the org (or user) whose repos the agent must read |
| Repository access | **All repositories** |
| Repository permissions → **Contents** | **Read-only** (Metadata is added automatically) |

A fine-grained token covers **only one** resource owner. Personal repos under a different login need a second token. A classic token with `repo` scope covers all owners but can also push — prefer read-only fine-grained tokens. Pushing and opening PRs stay with cloud agents.

### C. Store the token (do not paste into chat)

Put the value in the team secrets manager, not in Slack or the agent chat.

Example (Infisical shared infra project):

- Folder: `/github`
- Name: `GITHUB_TOKEN_<OWNER>` (uppercase; dashes → underscores)

Alternative: the bot’s masked secret request, then write the value once to a mode-`600` file on the box and skip step D’s Infisical call.

### D. Fetch onto the agent box without printing

Copy [`templates/infisical_get.sh`](templates/infisical_get.sh) onto the host. It logs in with an Infisical machine identity (universal-auth; client id/secret from env), `GET`s `/api/v3/secrets/raw/<NAME>`, writes `.secret.secretValue` to the outfile under `umask 077`, and prints only `ok` plus byte count — or `not found`.

```bash
export INFISICAL_CLIENT_ID=… INFISICAL_CLIENT_SECRET=… INFISICAL_PROJECT_ID=…
# optional: INFISICAL_SITE_URL INF_ENV (default prod)

umask 077
./infisical_get.sh github GITHUB_TOKEN_<OWNER> /path/to/secrets/GITHUB_TOKEN_<OWNER>
chmod 600 /path/to/secrets/GITHUB_TOKEN_<OWNER>
```

Never `cat`, `echo`, or log the outfile. Keep the secrets directory mode `700`.

### E. Git credential helper (scoped per owner)

Copy [`templates/github-credential-helper.sh`](templates/github-credential-helper.sh). On `get` it prints `username=x-access-token` and `password=<token from file, newline stripped>`; `store` / `erase` are no-ops.

```bash
git config --global credential.https://github.com.useHttpPath true
git config --global credential.https://github.com/<OWNER>.helper \
  '!/path/to/github-credential-helper.sh /path/to/secrets/GITHUB_TOKEN_<OWNER>'
```

`useHttpPath` is what lets each owner use its own token: Git includes the URL path when looking up helpers, so `credential.https://github.com/<OWNER>.helper` applies only to that owner’s repos. The `!` form passes the token-file path as an argument (Git otherwise only appends `get` / `store` / `erase`).

Repeat the helper line for each `<OWNER>` that has a token.

### F. Clone into a persistent workspace folder

Use a durable path (example: `/workspace/repos/<repo>`). **Do not** put clones under folders named `build`, `dist`, `out`, `target`, `coverage`, or dot-cache names — those get wiped when the box is replaced.

```bash
mkdir -p /workspace/repos
cd /workspace/repos
GIT_TERMINAL_PROMPT=0 git clone --filter=blob:none https://github.com/<OWNER>/<repo>.git
```

Before each use: `git -C /workspace/repos/<repo> pull --ff-only` (or equivalent). Partial clone (`--filter=blob:none`) keeps the first fetch light; blobs come on demand.

### G. Agent memory / behavior note

Tell the agent to save a memory or behavior note so future runs:

1. Prefer the local clone under `/workspace/repos/<repo>` (or your chosen root) for code reads and triage.
2. Run `git pull` before searching or reading.
3. Use local `rg` / file reads instead of the GitHub connector for file contents.
4. Leave push / PR / write operations to cloud agents (this token is read-only).

## Security notes

- Never echo, print, or log the token (including in routine output, Slack, or Linear).
- Token and secrets-dir modes: files `600`, directories `700`.
- Rotate on expiry; create a new fine-grained token and overwrite the secret + local file.
- Revoke the token at GitHub if the box is reset or accessed by someone else.
- Prefer fine-grained read-only over classic `repo` so a leaked token cannot push.

## How to verify it works

- [ ] Org allows fine-grained PATs; token shows approved if approval is required.
- [ ] Secrets manager has `GITHUB_TOKEN_<OWNER>` under `/github` (or bot secret is present); value never appears in chat history.
- [ ] `infisical_get.sh …` prints `ok <bytes>` (or the masked path wrote a mode-`600` file); `ls -l` shows `-rw-------`.
- [ ] `GIT_TERMINAL_PROMPT=0 git ls-remote https://github.com/<OWNER>/<repo>.git` succeeds with the helper configured.
- [ ] Clone exists under the persistent workspace path; `git pull` works.
- [ ] Agent note exists; a triage uses local `rg` / file reads, not a stack of connector file fetches.

## How to undo it

1. Revoke the fine-grained token in GitHub (account → Developer settings → Fine-grained tokens, or org → Pending / active tokens).
2. Delete `GITHUB_TOKEN_<OWNER>` from the secrets manager and remove the local token file.
3. `git config --global --unset credential.https://github.com/<OWNER>.helper` (and clear `useHttpPath` only if no other owners remain).
4. Remove local clones if the owner asks; clear the agent memory/behavior note.
