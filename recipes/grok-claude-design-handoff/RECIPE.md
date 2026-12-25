# Recipe: Grok ↔ Claude design handoff

End-to-end flow: **Claude Design** edits and publishes canvases; it hands work off into the **app repo** under `.design/handoff/updates/` only when the user says a feature is ready (one numbered sync, one dated folder per app section, README ledger, branch + docs-only PR). While that sync PR is still unmerged, a later sync for the same batch is another commit on the same branch. After it merges, the next sync is a new folder unless the user explicitly says to update that merged batch — and even then, a folder marked 🟡, ◐, or ✅ is left alone. A **Grok** coding agent (or other Cursor agent with Blitz) watches that ledger on `main` and implements each folder with `implement-design`. The agent keeps a **local clone** of the app repo so ledger triage uses `git` / `rg` instead of slow, truncated GitHub connector reads.

This is not “install a Claude plugin” alone. The plugin is one piece. The recipe covers the in-repo handoff tree, the designer plugin, repo write access for design sync PRs, and the agent-side skill/rule so coding agents actually pick up work.

```text
Claude Design canvas
        │ every message: pull → edit → check → publish
        │ handoff only when user says ready (Sync <D Mon> #<n>)
        ▼
App repo .design/handoff/updates/
  README.md  (ledger)
  YYYY-MM-DD-NN-<section-slug>/  (prompt, changes.md, optional backend.md, boards/, shots.json, previews/)
  via branch design/sync-<d>-<mon>-<n> → docs-only PR (ci-gate skips heavy CI on .design/**)
  unmerged: later syncs commit onto that same branch (no second PR)
  merged: next sync is a new folder, unless the user names that batch
         (never edit a folder marked 🟡, ◐, or ✅)
        │ merge to main
        ▼
Grok / Cursor agent
  git pull main · local clone of <OWNER>/<repo>
  Blitz implement-design skill (+ always-on rule)
  builds app UI from boards/; side-by-side vs previews/
```

## What it sets up

1. **GitHub access** on the agent box (and write access for the design side): fine-grained PAT or equivalent, secrets-manager fetch, per-owner credential helper, persistent local clone; design can push `design/sync-*` branches and open PRs.
2. **In-repo handoff tree:** `.design/handoff/updates/` with ledger `README.md`, `ci-gate` `CI_GATE_SKIP_PATHS` for `.design/**` (or `paths-ignore` when Checks are not required), and a PR-template Design fidelity comment that says Claude Design update PRs (not Drive).
3. **Claude plugin** `design-sync` so the designer’s Claude follows canvas-only turns, then (on request) sync → section folders → ledger → sync branch/PR.
4. **Screenshots in sync PRs:** a GitHub Action that shows every committed preview in the sync PR's description, with a link under each for GitHub Mobile. It adds no images.
5. **Agent side:** Blitz `implement-design` skill, the always-on `implement-design` rule, and a skills-index line so Grok loads the workflow when a handoff folder appears. Orchestrating agents need repo access only — not Drive.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/infisical_get.sh`](templates/infisical_get.sh) | Fetch one Infisical secret to a local file (no value printed) |
| [`templates/github-credential-helper.sh`](templates/github-credential-helper.sh) | Git credential helper: `username=x-access-token`, password from token file |
| [`templates/.claude-plugin/plugin.json`](templates/.claude-plugin/plugin.json) | Claude plugin manifest |
| [`templates/skills/design-sync/SKILL.md`](templates/skills/design-sync/SKILL.md) | Designer-side handoff skill (placeholders for repo paths / canvas map) |
| [`templates/handoff-README.md`](templates/handoff-README.md) | Seed ledger README to commit as `.design/handoff/updates/README.md` |
| [`templates/design-screenshots.yml`](templates/design-screenshots.yml) | GitHub Action that shows a sync's `previews/` in its PR description |
| [`templates/ui-design-guard.yml`](templates/ui-design-guard.yml) | Single-job path-filtered CI workflow combining screenshot and design-fidelity PR-body checks |
| [`templates/motion-guard.yml`](templates/motion-guard.yml) | GitHub Action that plays an animated design in the app and compares it with the design's recording |

Developer-side skill and rule already ship in this Blitz plugin: [`skills/implement-design/SKILL.md`](../../skills/implement-design/SKILL.md), [`rules/implement-design.mdc`](../../rules/implement-design.mdc).

## Prerequisites

- Claude with plugins (Pro, Max, Ultra, Team, or Enterprise). See [Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude).
- Product Claude Design canvases (or a plan to create them) and a short **canvas map** doc listing which canvas owns which area.
- GitHub org or user that owns the app repo; agent host with durable disk for clones and mode-`600`/`700` secret files.
- Design-side identity that can push branches and open PRs on that repo (Contents write + Pull requests write, or equivalent).
- Optional: Infisical (or equivalent) machine identity; otherwise use the bot’s masked secret request for the GitHub token.
- Blitz installed for the coding agent (`~/.cursor/plugins/local/blitz` or equivalent), or the `implement-design` skill/rule copied into the app repo.
- Owner approval before creating tokens or sharing org plugins.
- Optional: a former Google Drive handoff folder kept as a **read-only archive** for older ledger rows. New syncs do not write to Drive.

## Secrets and where they live (names only)

Never print values. Never paste tokens into chat, PRs, logs, or routine prompts. Folder ids and paths in the skill are identifiers — use your own; never commit another project’s ids into a public fork.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `GITHUB_TOKEN_<OWNER>` | Secrets manager folder `/github` (or bot masked secret) + mode-`600` file on the box | Credential helper / `git clone` / pull (coding agent triage) |
| Design-side GitHub credentials | Designer’s Claude / Claude Code / host auth | Push `design/sync-*` + open docs-only PRs |
| `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` / `INFISICAL_PROJECT_ID` | Operator / agent env | Optional `infisical_get.sh` |

`<OWNER>` in the secret name is the GitHub login or org slug, **uppercase**, with dashes turned into underscores (example: org `acme-labs` → `GITHUB_TOKEN_ACME_LABS`).

## Ordered steps

### A. Give agents GitHub access to the repo

The coding agent needs a local clone so ledger triage can check the app with `git` and `rg` instead of dozens of GitHub connector file reads (connector reads truncate big files, cost a round trip each, and are slow). Design needs write access to land sync PRs. Coding-agent status edits ride in build PRs (cloud agents or a write-capable workflow); a triage-only token may stay Contents: Read-only.

1. **Org PAT settings** (org-owned repos): Org → **Settings → Personal access tokens**. Keep **Allow access via fine-grained personal access tokens** on. **Require administrator approval** may stay on — an owner’s own token may be approved right away; otherwise approve under **Pending requests**. Skip for a personal account that is itself the resource owner.

2. **Coding-agent token** (triage clone): Create a fine-grained token from the person’s account: [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new). Name like `<agent> read-only`; expiry about a year; Resource owner = the org (or user); Repository access = **All repositories** or the app repo; Repository permissions → **Contents: Read-only** (Metadata is added automatically). A fine-grained token covers **only one** owner — personal repos under a different login need a second token.

3. **Design-side write access:** grant the designer’s Claude (or its GitHub identity) **Contents: Read and write** and **Pull requests: Read and write** on the app repo (fine-grained token, GitHub App, or Claude Code login). That identity pushes `design/sync-<d>-<mon>-<n>` and opens the docs-only PR. It does not need Drive write access for handoffs.

   Claude attaches the repo with `add_repo owner=<owner> repo=<repo> access=push`, then shallow-clones it: `git clone --depth 1 https://github.com/<owner>/<repo> <design clone dir>`. Never clone into `<design workspace>`. If the clone already exists, `git fetch --depth=50 origin main` and branch from `origin/main`. Push with `git -c push.negotiate=true push -u origin <branch>`. Open the PR with the REST API, `gh api repos/<owner>/<repo>/pulls -f title=… -f head=… -f base=main -F body=@<file>`, because `gh pr create` uses GraphQL, which is blocked in Claude's environment. The PR body says what each folder covers and what it supersedes. One commit per sync (ledger edit in that same commit, sync tag in the subject). While the PR is unmerged, a later sync pushes another commit on that branch instead of a second PR. Once it is merged, the next sync is a new folder unless the user explicitly says to update that batch, and a 🟡 / ◐ / ✅ folder is never edited. Before each commit, file counts and sizes must match the local copy, and `support.js` must be present and non-empty. The next folder `NN`, and today's sync number `n`, must be free on `origin/main`, in the ledger, and on open `design/sync-*` branches: `git ls-remote origin 'refs/heads/design/sync-*'`, then read each branch's handoff folders so an `NN` that exists only on an unmerged PR is not reused.

4. **Store the coding-agent token** in the team secrets manager (do not paste into chat). Example Infisical shared infra project: folder `/github`, name `GITHUB_TOKEN_<OWNER>`. Alternative: the bot’s masked secret request, then write once to a mode-`600` file and skip the Infisical fetch below.

5. **Fetch onto the agent box without printing.** Copy [`templates/infisical_get.sh`](templates/infisical_get.sh). It logs in with an Infisical machine identity (universal-auth; client id/secret from env), `GET`s `/api/v3/secrets/raw/<NAME>`, writes `.secret.secretValue` to the outfile under `umask 077`, and prints only `ok` plus byte count — or `not found`.

   ```bash
   export INFISICAL_CLIENT_ID=… INFISICAL_CLIENT_SECRET=… INFISICAL_PROJECT_ID=…
   umask 077
   ./infisical_get.sh github GITHUB_TOKEN_<OWNER> /path/to/secrets/GITHUB_TOKEN_<OWNER>
   chmod 600 /path/to/secrets/GITHUB_TOKEN_<OWNER>
   ```

6. **Per-owner git credential helper.** Copy [`templates/github-credential-helper.sh`](templates/github-credential-helper.sh). On `get` it prints `username=x-access-token` and `password=<token from file, newline stripped>`; `store` / `erase` are no-ops.

   ```bash
   git config --global credential.https://github.com.useHttpPath true
   git config --global credential.https://github.com/<OWNER>.helper \
     '!/path/to/github-credential-helper.sh /path/to/secrets/GITHUB_TOKEN_<OWNER>'
   ```

   `useHttpPath` lets each owner use its own token. The `!` form passes the token-file path (Git otherwise only appends `get` / `store` / `erase`).

7. **Clone into a persistent workspace folder** (example: `/workspace/repos/<repo>`). Do **not** use folders named `build`, `dist`, `out`, `target`, `coverage`, or dot-cache names — those get wiped when the box is replaced.

   ```bash
   mkdir -p /workspace/repos
   GIT_TERMINAL_PROMPT=0 git clone --filter=blob:none https://github.com/<OWNER>/<repo>.git /workspace/repos/<repo>
   ```

   Before each use: `git -C /workspace/repos/<repo> pull --ff-only` (or equivalent).

8. **Agent memory / behavior note:** prefer the local clone for code reads and triage; `git pull` on `main` before searching or starting a folder; use local `rg` / file reads instead of the GitHub connector for file contents.

**Security:** never echo or log the token; keep files mode `600` / dirs `700`; rotate on expiry; revoke if the box is reset or accessed by someone else.

### B. In-repo handoff folder and CI skip

1. Commit a seed tree on `main` (or via a one-time docs PR):

   ```text
   .design/handoff/updates/
   └── README.md               (seed from templates/handoff-README.md)
   ```

2. Ensure Checks skip design assets so sync PRs stay docs-only and green. Prefer passing `.design/**` in `CI_GATE_SKIP_PATHS` to `.github/scripts/ci-gate.mjs` so heavy jobs still start and report green even when Checks are required branch-protection checks (see Blitz `recipes/yarn-monorepo-scaffold/add-app/references/ci-checks.md`). Use workflow-level `paths-ignore` for `.design/**` only when Checks are not required checks.

3. If the app has a PR template Design fidelity comment that says “Only for Drive Claude Design update PRs”, change it to “Claude Design update PRs”.

4. Copy [`templates/ui-design-guard.yml`](templates/ui-design-guard.yml) to `.github/workflows/ui-design-guard.yml` (if the app enforces screenshot and design-fidelity PR-body checks). Keep both checks collapsed into **one** path-filtered job using plain `node` with zero package install (~10s, one PR check row, no duplicate 1-minute runner minimums). Keep the guard scripts' unit tests inside the main CI workflow. Emit `::error::` annotations when `GITHUB_ACTIONS=true` so GitHub surfaces the failing check inline without digging through logs. Make `screenshots-pr-body` and `design-fidelity-pr-body` **reject `raw.githubusercontent.com` image URLs** (which 404 on private repos) and require `https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true`. Make every failure message point directly to the repo's rule docs, how-to skills, and capture command (`.agents/rules/pr-screenshots.md`, `.agents/skills/shot/SKILL.md`, `.agents/skills/implement-design/SKILL.md`, `.agents/rules/pull-request-body.md`) so humans and agents immediately know where to learn how to fix it. Do not add path-filtered guard workflows to required branch protection.

5. Copy [`templates/design-screenshots.yml`](templates/design-screenshots.yml) to `.github/workflows/design-screenshots.yml` as part of every setup, and set `DEFAULT_THEME`. It must be on `main` before the first sync PR. When a PR touches `.design/handoff/updates/`, it writes a `## Screenshots` section into the description: a visible label, the inline image, then a `[GitHub]` link for GitHub Mobile, grouped by screen. It links to the previews the sync already committed, so it adds no files and does not use `pr-screenshots` (that branch is for shots of the built app).
   - An Action writes this section because Claude's cloud GitHub access removes images from PR text it posts.
   - It needs `pull-requests: write`, which the workflow already asks for. If the organization blocks that for workflows, an owner allows it in the repo's **Settings → Actions → General**.
   - A PR description holds 65,536 characters, about 130 previews. Above that, only `DEFAULT_THEME` shows as images and other themes become links. A very large sync gets links to its `previews/` folders.
   - For a sync PR opened before the Action existed, run it by hand: `gh workflow run design-screenshots.yml -f pr=<number>`, or **Actions → Design screenshots → Run workflow**.
   - Do not add it to required branch protection. PRs from forks are skipped.

6. If the product has animations, set up the motion check: [`motion.md`](../../skills/implement-design/references/motion.md#set-up-an-app-repo-once).

7. If a Google Drive (or other) handoff folder was used before, leave it as a **read-only archive** for older ledger rows. Do not upload new section folders or replace the Drive README. Point legacy row links at that archive if needed.

### C. Canvas map doc

Write a short project doc (in the repo) that lists:

- Each canvas name, slug, URL (`<canvas url>`), and which product area it owns
- The handoff path (`.design/handoff/updates/`) and sync branch/PR rules (revise in place only while the sync PR is unmerged; after merge, a new folder unless the user explicitly names that batch; never edit a 🟡 / ◐ / ✅ folder)
- Brand / sample-data rules (synthetic data only; no personal or health data)
- A **"Waiting for handoff"** list (grouped by app section) that design keeps current between syncs
- When a canvas has one page per nav section, the page ids, so new boards land on their section's page
- Optional: archive location for older Drive rows / project-latest snapshots

Point the design-sync skill at that doc as `<project canvas map doc>`.

Optional second doc `<project handoff channel doc>`: when the project has one, the skill reads it too, and it wins over the canvas map's Drive/handoff section. Leave that placeholder out of the filled skill when there is no such doc.

### D. Fill the Claude plugin template

1. Copy this recipe’s `templates/.claude-plugin/` and `templates/skills/` into a working folder, for example `design-sync-plugin/`.
2. In `skills/design-sync/SKILL.md`, replace every placeholder:

   | Placeholder | Fill with |
   | --- | --- |
   | `<project canvas map doc>` | Title/path of the canvas map doc |
   | `<project handoff channel doc>` | Optional second project doc. When both exist, it wins over the canvas map's Drive/handoff section. Remove that sentence from the filled skill if the project has no such doc. |
   | `<canvas name>` / `<canvas slug>` / `<canvas url>` | One table row per canvas. `<canvas url>` is the live canvas link used for `#artboard-`, `#page-`, and `#play-` deep links |
   | `<handoff path>` | Usually `.design/handoff/updates/` |
   | `<owner>` / `<repo>` | GitHub owner and repo for `add_repo` and `gh api` |
   | `<design clone dir>` | Where Claude shallow-clones the app repo |
   | `<design workspace>` | The design workspace. Never clone the app repo here |
   | `<product>` | Short slug for optional snapshot zip names |
   | `<local handoff root>` | Local path Claude uses while assembling an update (not the clone) |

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
3. Confirm the plugin lists. Confirm the design identity can push to the app repo and open PRs (GitHub connector / Claude Code auth). A Google Drive connector is **not** required for handoffs.
4. Cowork: open the Cowork tab first, then Customize, when installing from there.

Claude Code (same Claude account, v2.1.273+): plugins sync on session start; run `/reload-plugins` or restart. Account → local only. Marketplace `/plugin install` applies only after you publish the plugin to a git marketplace — otherwise prefer upload + sync ([Install and manage plugins](https://code.claude.com/docs/en/plugins/install)).

Team/Enterprise Owners may hide Upload; ask an Owner rather than guessing another path.

### F. Agent side (Grok / Cursor + Blitz)

The coding agent does **not** use the Claude plugin. It consumes `.design/handoff/updates/` on `main` and checks the app on the local clone from step A.

1. **Install Blitz** for that agent (this repo as a Cursor plugin), or ensure these files are available:
   - Skill: `skills/implement-design/SKILL.md` (+ `references/checklist.md`, `scripts/fidelity-compare.py`)
   - Rule: `rules/implement-design.mdc` (`alwaysApply: true` in Blitz)
2. **App repo skills index** (recommended): add an always-on `.agents/rules/skills-index.md` line:

   ```markdown
   - `implement-design` — `.design/handoff/updates/README.md` ledger, section folder, `.dc.html` boards, or UI that must match a spec (build from `boards/`; full-size design|build stitch, control audit, colour samples vs `previews/`)
   ```

3. **No Drive required:** any agent with the repo can read the ledger and section folders. Ledger Status / Done / Commit / PR / Dev notes stay accurate via git (usually in the build PR).
4. **How the agent “listens”:** there is no webhook. On a design-implement request (or a routine that polls the ledger), the agent:
   - Opens `.design/handoff/updates/README.md` on `main` first
   - Triages ❔ rows if needed — against the local clone with `git pull` then `rg` / file reads (not the GitHub connector)
   - Takes every actionable ⬜ row (skipping rows deferred or marked won't-do in Dev notes) and groups them into `Depends on` waves; when multiple ⬜ updates are unblocked, **spins off parallel processes in isolated worktrees** and launches dependent waves once upstream branches/PRs are ready, shipping **one PR per update (`YYYY-MM-DD-NN-<section-slug>`)**
   - Pulls `main` right before each worker starts, sets 🟡 on only that worker's row, builds from `boards/` (and linked `backend.md` once per sync), re-reads `changes.md` if a newer sync tag appeared, uploads screenshots under `pr-<update-id>/...` (rebasing/retrying on push races), compares to `previews/`, marks ✅ / ◐
   - Expects design to revise a folder in place only while its sync PR is unmerged (another commit on that branch). After merge, the next sync is a new folder unless the user explicitly asked to update that batch. A 🟡 / ◐ / ✅ folder is never edited in place.
5. Tell the owner (and designers) that coding work starts from ledger rows on `main` after an explicit handoff sync PR merges, not from every canvas message or chat screenshots alone.

### G. Safety rules (keep as-is)

- Synthetic sample data only in fixtures and boards. No personal data or PHI in handoff files, prompts, PRs, or screenshots.
- Do not write new handoffs to a former Drive folder; treat it as read-only archive if present.
- Pixel fidelity is the default for `implement-design` unless the owner lowers it.
- Do not invent layout from `previews/` when `boards/` exist.
- Never echo or log the GitHub token; rotate on expiry; revoke if the box is reset by someone else.

## How to verify it works

- [ ] Fine-grained PAT approved if required; `infisical_get.sh` (or masked secret) left a mode-`600` token file; `GIT_TERMINAL_PROMPT=0 git ls-remote https://github.com/<OWNER>/<repo>.git` works with the helper.
- [ ] Design identity can push a branch and open a PR on the app repo.
- [ ] Persistent clone exists; `git pull` on `main` works; agent note prefers local `rg` over connector reads.
- [ ] `.design/handoff/updates/README.md` exists on `main`; Checks skip `.design/**` via `ci-gate` `CI_GATE_SKIP_PATHS` (or `paths-ignore` when Checks are not required).
- [ ] Optional PR-body guard (`.github/workflows/ui-design-guard.yml`) runs screenshot and design-fidelity checks in one path-filtered job with no package install (not a required branch-protection check).
- [ ] `.github/workflows/design-screenshots.yml` is on `main`. A sync PR's description gets a `## Screenshots` section with one image and one `[GitHub]` link per preview, and the PR contains no extra image files.
- [ ] Claude plugin appears under Customize → Plugins; `/` shows `design-sync`.
- [ ] A canvas edit → publish updates the canvas and the Waiting-for-handoff list only (no sync PR yet).
- [ ] An explicit handoff shallow-clones into `<design clone dir>` (never `<design workspace>`), branches `design/sync-<d>-<mon>-<n>` from a fresh `origin/main`, and lands one section folder (with `prompt.md` + `changes.md`) plus the ledger row in one commit whose subject contains the sync tag. The ledger row is ⬜ and its Design notes start with the sync tag. The docs-only PR is opened with `gh api repos/<owner>/<repo>/pulls` (not `gh pr create`), and its body says what each folder covers and what it supersedes. The PR touches only the handoff folder (and a pointer README only if its pointer changes). The next `NN` for today is free on `origin/main`, in the ledger, and on open `design/sync-*` branches (`git ls-remote origin 'refs/heads/design/sync-*'`, then that branch's handoff folders).
- [ ] A later handoff while that PR is still unmerged pushes another commit with the new sync tag onto the same branch and does not open a second PR. After the PR is merged, the next handoff is a new folder unless the user explicitly asks to update that merged batch. A folder marked 🟡, ◐, or ✅ is never edited in place.
- [ ] A canvas reply links each change's name to the board that shows it (`<canvas url>#artboard-<path>`, `<path>` = filename without `.dc.html`, non-alphanumeric characters replaced by `-`), and can link the page (`#page-<page id>`) or play mode (`#play-<path>`). A change on many boards links one example board and its page.
- [ ] After that PR merges, Grok/Cursor with Blitz loads `implement-design` (rule or skills-index) when pointed at the handoff on `main`.
- [ ] Agent triages ledger rows against the local clone, pulls `main`, then can mark 🟡 → build from `boards/` → ✅ with a Commit / PR note (or ◐ with a Dev note).
- [ ] Ledger edits happen in git (no Drive upload / files-to-delete write path).

## How to undo it

1. Revoke the fine-grained GitHub tokens; delete `GITHUB_TOKEN_<OWNER>` from the secrets manager and the local file; unset `credential.https://github.com/<OWNER>.helper`; remove the clone if the owner asks; revoke design write access if it was added only for this flow.
2. Remove the Claude plugin (Customize → Plugins → Remove); disable synced copies in Claude Code if present.
3. Delete `.github/workflows/design-screenshots.yml`. Leave or delete `.design/handoff/` as the owner prefers; keep any Drive archive read-only or stop sharing it if asked.
4. Remove the skills-index line / local copies of `implement-design` only if the app no longer does design handoffs. Leave Blitz installed if other skills remain.
