# Recipe: Grok ↔ Claude design handoff

End-to-end flow: **Claude Design** edits and publishes canvases; it hands work off to a **Google Drive** handoff folder only when the user says a feature is ready (one numbered sync, one dated folder per app section, README ledger). A **Grok** coding agent (or other Cursor agent with Blitz) watches that ledger and implements each folder with `implement-design`. The agent keeps a **local read-only clone** of the app repo so ledger triage uses `git` / `rg` instead of slow, truncated GitHub connector reads.

This is not “install a Claude plugin” alone. The plugin is one piece. The recipe covers Drive layout, the designer plugin, connectors, read-only GitHub access for the agent host, and the agent-side skill/rule so coding agents actually pick up work.

```text
Claude Design canvas
        │ every message: pull → edit → check → publish
        │ handoff only when user says ready (Sync <D Mon> #<n>)
        ▼
Google Drive handoff/
  README.md  (ledger)
  YYYY-MM-DD-NN-<section-slug>/  (prompt, changes.md, optional backend.md, boards/, shots.json, previews/)
        │
        ▼
Grok / Cursor agent
  local clone of <OWNER>/<repo>  (git pull · rg)
  Blitz implement-design skill (+ always-on rule)
  builds app UI from boards/; side-by-side vs previews/
```

## What it sets up

1. **Read-only GitHub access** on the agent box: fine-grained PAT, secrets-manager fetch, per-owner credential helper, persistent local clone for triage against the app code.
2. **Google Drive** handoff tree: handoff root with ledger `README.md`, per-canvas snapshot folders under project-latest, and a files-to-delete folder (never trash).
3. **Claude plugin** `design-sync` so the designer’s Claude follows canvas-only turns, then (on request) sync → section folders → ledger.
4. **Connectors** so Claude can read/write Drive (and the coding agent can too, or receive a handed-over folder).
5. **Agent side:** Blitz `implement-design` skill, the always-on `implement-design` rule, and a skills-index line so Grok loads the workflow when a handoff folder appears.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/infisical_get.sh`](templates/infisical_get.sh) | Fetch one Infisical secret to a local file (no value printed) |
| [`templates/github-credential-helper.sh`](templates/github-credential-helper.sh) | Git credential helper: `username=x-access-token`, password from token file |
| [`templates/.claude-plugin/plugin.json`](templates/.claude-plugin/plugin.json) | Claude plugin manifest |
| [`templates/skills/design-sync/SKILL.md`](templates/skills/design-sync/SKILL.md) | Designer-side handoff skill (placeholders for folder/canvas ids) |
| [`templates/handoff-README.md`](templates/handoff-README.md) | Seed ledger README to upload as the handoff root `README.md` |

Developer-side skill and rule already ship in this Blitz plugin: [`skills/implement-design/SKILL.md`](../../skills/implement-design/SKILL.md), [`rules/implement-design.mdc`](../../rules/implement-design.mdc).

## Prerequisites

- Google account / Shared Drive the designer and the coding agent can both reach.
- Claude with plugins (Pro, Max, Ultra, Team, or Enterprise). See [Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude).
- Google Drive connector available to Claude (and, if the coding agent reads Drive directly, to that agent host too).
- Product Claude Design canvases (or a plan to create them) and a short **canvas map** doc listing which canvas owns which area.
- GitHub org or user that owns the app repo; agent host with durable disk for clones and mode-`600`/`700` secret files.
- Optional: Infisical (or equivalent) machine identity; otherwise use the bot’s masked secret request for the GitHub token.
- Blitz installed for the coding agent (`~/.cursor/plugins/local/blitz` or equivalent), or the `implement-design` skill/rule copied into the app repo.
- Owner approval before connecting Drive, creating tokens, or sharing org plugins.

## Secrets and where they live (names only)

Never print values. Never paste tokens into chat, PRs, logs, or routine prompts. Drive OAuth lives in Claude’s (and the agent host’s) connectors. Folder ids in the skill are identifiers — use your own; never commit another project’s ids into a public fork.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `GITHUB_TOKEN_<OWNER>` | Secrets manager folder `/github` (or bot masked secret) + mode-`600` file on the box | Credential helper / `git clone` |
| `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` / `INFISICAL_PROJECT_ID` | Operator / agent env | Optional `infisical_get.sh` |

`<OWNER>` in the secret name is the GitHub login or org slug, **uppercase**, with dashes turned into underscores (example: org `acme-labs` → `GITHUB_TOKEN_ACME_LABS`).

## Ordered steps

### A. Give the agent read access to the repo

The coding agent needs a local clone so ledger triage can check the app with `git` and `rg` instead of dozens of GitHub connector file reads (connector reads truncate big files, cost a round trip each, and are slow). Pushing and PRs stay with cloud agents; this token is clone + pull only.

1. **Org PAT settings** (org-owned repos): Org → **Settings → Personal access tokens**. Keep **Allow access via fine-grained personal access tokens** on. **Require administrator approval** may stay on — an owner’s own token may be approved right away; otherwise approve under **Pending requests**. Skip for a personal account that is itself the resource owner.

2. **Create a fine-grained token** from the person’s account: [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new). Name like `<agent> read-only`; expiry about a year; Resource owner = the org (or user); Repository access = **All repositories**; Repository permissions → **Contents: Read-only** (Metadata is added automatically). A fine-grained token covers **only one** owner — personal repos under a different login need a second token. A classic `repo` token covers all owners but can also push; prefer read-only fine-grained tokens.

3. **Store the token** in the team secrets manager (do not paste into chat). Example Infisical shared infra project: folder `/github`, name `GITHUB_TOKEN_<OWNER>`. Alternative: the bot’s masked secret request, then write once to a mode-`600` file and skip the Infisical fetch below.

4. **Fetch onto the agent box without printing.** Copy [`templates/infisical_get.sh`](templates/infisical_get.sh). It logs in with an Infisical machine identity (universal-auth; client id/secret from env), `GET`s `/api/v3/secrets/raw/<NAME>`, writes `.secret.secretValue` to the outfile under `umask 077`, and prints only `ok` plus byte count — or `not found`.

   ```bash
   export INFISICAL_CLIENT_ID=… INFISICAL_CLIENT_SECRET=… INFISICAL_PROJECT_ID=…
   umask 077
   ./infisical_get.sh github GITHUB_TOKEN_<OWNER> /path/to/secrets/GITHUB_TOKEN_<OWNER>
   chmod 600 /path/to/secrets/GITHUB_TOKEN_<OWNER>
   ```

5. **Per-owner git credential helper.** Copy [`templates/github-credential-helper.sh`](templates/github-credential-helper.sh). On `get` it prints `username=x-access-token` and `password=<token from file, newline stripped>`; `store` / `erase` are no-ops.

   ```bash
   git config --global credential.https://github.com.useHttpPath true
   git config --global credential.https://github.com/<OWNER>.helper \
     '!/path/to/github-credential-helper.sh /path/to/secrets/GITHUB_TOKEN_<OWNER>'
   ```

   `useHttpPath` lets each owner use its own token. The `!` form passes the token-file path (Git otherwise only appends `get` / `store` / `erase`).

6. **Clone into a persistent workspace folder** (example: `/workspace/repos/<repo>`). Do **not** use folders named `build`, `dist`, `out`, `target`, `coverage`, or dot-cache names — those get wiped when the box is replaced.

   ```bash
   mkdir -p /workspace/repos
   GIT_TERMINAL_PROMPT=0 git clone --filter=blob:none https://github.com/<OWNER>/<repo>.git /workspace/repos/<repo>
   ```

   Before each use: `git -C /workspace/repos/<repo> pull --ff-only` (or equivalent).

7. **Agent memory / behavior note:** prefer the local clone for code reads and triage; `git pull` before searching; use local `rg` / file reads instead of the GitHub connector for file contents; leave push / PR to cloud agents.

**Security:** never echo or log the token; keep files mode `600` / dirs `700`; rotate on expiry; revoke if the box is reset or accessed by someone else.

### B. Google Drive folders

Create (or reuse) this tree. Record every folder id for the placeholders table in step D.

```text
<product>-design/
├── handoff/                    → <handoff folder id>
│   └── README.md               (seed from templates/handoff-README.md)
├── project-latest/             → <project-latest folder id>
│   ├── <canvas-a>/             → <snapshot folder id> …
│   └── <canvas-b>/
└── files-to-delete/            → <files-to-delete folder id>
```

Rules:

- **Handoff** holds only the ledger `README.md` and dated section folders (plus any legacy flat or per-feature rows you still list in the ledger). Folder slug = app section only (e.g. `admin-evals`), never a feature or board name.
- **project-latest** holds optional full-canvas snapshot zips when someone asks — never as part of a normal handoff.
- **files-to-delete** is the only place replaced files go. Never trash.
- Share the parent (or each folder) with every designer Claude account and every coding-agent identity that must read or write it.

Upload [`templates/handoff-README.md`](templates/handoff-README.md) as `handoff/README.md` (empty ledger table ready for the first row).

### C. Canvas map doc

Write a short project doc (in Drive or the repo) that lists:

- Each canvas name, slug, and which product area it owns
- The Drive folder ids from step B
- Brand / sample-data rules (synthetic data only; no personal or health data)
- A **"Waiting for handoff"** list (grouped by app section) that design keeps current between syncs

Point the design-sync skill at that doc as `<project canvas map doc>`.

### D. Fill the Claude plugin template

1. Copy this recipe’s `templates/.claude-plugin/` and `templates/skills/` into a working folder, for example `design-sync-plugin/`.
2. In `skills/design-sync/SKILL.md`, replace every placeholder:

   | Placeholder | Fill with |
   | --- | --- |
   | `<project canvas map doc>` | Title/path of the canvas map doc |
   | `<canvas name>` / `<canvas slug>` | One table row per canvas |
   | `<snapshot folder id>` | Drive id for that canvas’s project-latest subfolder |
   | `<handoff folder id>` | Drive id of `handoff/` |
   | `<project-latest folder id>` | Drive id of `project-latest/` |
   | `<files-to-delete folder id>` | Drive id of `files-to-delete/` |
   | `<product>` | Short slug for snapshot zip names |
   | `<local handoff root>` | Local path Claude uses while assembling an update |

3. Keep `plugin.json` name/`description` aligned with the skill (or rename both together for a product-specific package).

### E. Package and install the Claude plugin

Anthropic accepts a folder, `.zip`, or `.plugin` file as long as the archive holds one `.claude-plugin/plugin.json` ([Plugins overview](https://claude.com/docs/plugins/overview)).

```bash
cd design-sync-plugin
zip -r ../design-sync.plugin.zip .claude-plugin skills
```

Install on claude.ai / desktop ([Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)):

1. Open **Customize** (web: [claude.ai/customize](https://claude.ai/customize)). Desktop: **Plugins**, or **Customize → Plugins**.
2. **Plugins** tab → **Add → Upload plugin** → upload the zip/folder.
3. Confirm the plugin lists. Connect **Google Drive** under Connectors if it is not already Connected (this template does not bundle a connector; Drive is usually account-level).
4. Cowork: open the Cowork tab first, then Customize, when installing from there.

Claude Code (same Claude account, v2.1.273+): plugins sync on session start; run `/reload-plugins` or restart. Account → local only. Marketplace `/plugin install` applies only after you publish the plugin to a git marketplace — otherwise prefer upload + sync ([Install and manage plugins](https://code.claude.com/docs/en/plugins/install)).

Team/Enterprise Owners may hide Upload; ask an Owner rather than guessing another path.

### F. Agent side (Grok / Cursor + Blitz)

The coding agent does **not** use the Claude plugin. It consumes the Drive handoff and checks the app on the local clone from step A.

1. **Install Blitz** for that agent (this repo as a Cursor plugin), or ensure these files are available:
   - Skill: `skills/implement-design/SKILL.md` (+ `references/checklist.md`)
   - Rule: `rules/implement-design.mdc` (`alwaysApply: true` in Blitz)
2. **App repo skills index** (recommended): add an always-on `.cursor/rules/skills-index.mdc` line:

   ```markdown
   - `implement-design` — handoff ledger `README.md`, section folder, `.dc.html` boards, or UI that must match a spec (build from `boards/`; side-by-side vs `previews/`)
   ```

3. **Drive access for the agent:** connect Google Drive (or equivalent) on the agent host so it can read the handoff folder and update the ledger, **or** have an orchestrating agent download one update folder and pass it to a coding agent that has no Drive. The skill allows both; ledger Status / Done / Commit / PR / Dev notes must stay accurate either way.
4. **How the agent “listens”:** there is no webhook. On a design-implement request (or a routine that polls the ledger), the agent:
   - Opens handoff `README.md` first
   - Triages ❔ rows if needed — against the local clone with `git pull` then `rg` / file reads (not the GitHub connector)
   - Takes ⬜ rows whose Depends-on are satisfied (same-sync section folders never share pages, so they may run in parallel)
   - Re-downloads the folder right before starting, sets 🟡, builds from `boards/` (and linked `backend.md` once), re-reads `changes.md` if a newer sync tag appeared, compares to `previews/`, marks ✅ / ◐
5. Tell the owner (and designers) the handoff folder URL and that coding work starts from ledger rows after an explicit handoff, not from every canvas message or chat screenshots alone.

### G. Safety rules (keep as-is)

- Synthetic sample data only in fixtures and boards. No personal data or PHI in Drive, prompts, PRs, or screenshots.
- Never trash Drive files; move replacements to files-to-delete.
- Pixel fidelity is the default for `implement-design` unless the owner lowers it.
- Do not invent layout from `previews/` when `boards/` exist.
- Never echo or log the GitHub token; rotate on expiry; revoke if the box is reset by someone else.

## How to verify it works

- [ ] Fine-grained PAT approved if required; `infisical_get.sh` (or masked secret) left a mode-`600` token file; `GIT_TERMINAL_PROMPT=0 git ls-remote https://github.com/<OWNER>/<repo>.git` works with the helper.
- [ ] Persistent clone exists; `git pull` works; agent note prefers local `rg` over connector reads.
- [ ] Drive tree exists; handoff `README.md` ledger is readable by designer and agent identities.
- [ ] Claude plugin appears under Customize → Plugins; `/` shows `design-sync`.
- [ ] Drive connector shows Connected for the designer Claude account.
- [ ] A canvas edit → publish updates the canvas and the Waiting-for-handoff list only (no Drive folder yet).
- [ ] An explicit handoff creates a numbered sync, one section folder (with `prompt.md` + `changes.md`), and a ledger ⬜ row whose Design notes start with the sync tag.
- [ ] Grok/Cursor with Blitz loads `implement-design` (rule or skills-index) when pointed at the handoff.
- [ ] Agent triages ledger rows against the local clone, re-downloads the folder, then can mark 🟡 → build from `boards/` → ✅ with a Commit / PR note (or ◐ with a Dev note).
- [ ] Replacing a file moves the old copy to files-to-delete; exactly one handoff `README.md` remains.

## How to undo it

1. Revoke the fine-grained GitHub token; delete `GITHUB_TOKEN_<OWNER>` from the secrets manager and the local file; unset `credential.https://github.com/<OWNER>.helper`; remove the clone if the owner asks.
2. Remove the Claude plugin (Customize → Plugins → Remove); disable synced copies in Claude Code if present.
3. Disconnect Drive from Claude / the agent host only if nothing else needs it.
4. Archive or stop sharing the Drive folders if the owner asks; prefer files-to-delete over trash.
5. Remove the skills-index line / local copies of `implement-design` only if the app no longer does design handoffs. Leave Blitz installed if other skills remain.
