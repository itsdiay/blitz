# Enforcement

Install these in any mode when they are missing. Later runs reuse them. Copy the files in [templates/](templates/); fill `dataMapConfig` and the workflow `paths:` from what you detected. Do not invent a second pipeline.

Migrations still run wherever this repo already deploys them. Do not add a migrate step to this workflow.

Do not add these jobs as required checks on branch protection. They must still **fail the job** when drift exists, with an error that names the fix, so the PR shows the failure. Humans and agents decide whether to merge.

## Scripts

Copy into the app:

| Template | App path |
| --- | --- |
| `templates/generate-data-map.mjs` | `scripts/generate-data-map.mjs` |
| `templates/check-data-map.mjs` | `scripts/check-data-map.mjs` |
| `templates/lib/data-map.mjs` | `scripts/lib/data-map.mjs` |

Fill `dataMapConfig` at the top of `generate-data-map.mjs`. The check script imports it.

If the app has `package.json`, add:

```json
"data-map:generate": "node scripts/generate-data-map.mjs",
"data-map:check": "node scripts/check-data-map.mjs"
```

Yarn if the repo is Yarn. Do not add a new package manager.

`generate-data-map.mjs --out <dir>` writes `_generated/` to that dir (used by check). Default `--out` is the map's `_generated/` folder.

`check-data-map.mjs` regenerates to a temp dir, diffs against committed `_generated/`, then asserts the union of every domain `## Tables` section equals the inventory tables. On drift:

```text
data-map drift: _generated/inventory.json is stale.
Fix: run `node scripts/generate-data-map.mjs` and commit `.agents/skills/data-map/references/domains/_generated/`.
```

```text
data-map coverage: table `orders` is in the schema but in no domain file.
Fix: add it to a domain file's Tables section (or create a domain) and run `/data-map orders`.
```

`check-data-map.mjs --pr-body` reads `github.event.pull_request.body` from `GITHUB_EVENT_PATH` (or stdin). Used only by the PR-body job.

## CI workflow

Copy `templates/ci.yml` to `.github/workflows/database-guard.yml` (or `.github/workflows/data-map.yml` if data-map-only). Collapse schema SQL, immutability, data-map inventory, PR-body, and any optional migration-apply checks into **one path-filtered job** rather than splitting them into 2–6 separate jobs.

Why one job:

- **One row in the PR checks list** instead of 4–6 separate database rows.
- **No wasted 1-minute runner minimums or duplicate checkouts.**
- **Zero package install for static checks:** run plain `node` / `bash` steps and keep guard unit tests inside the main CI workflow. Emit `::error::` annotations when `GITHUB_ACTIONS=true` so the exact failing check surfaces inline on the PR.

Triggers:

- `pull_request` types: `opened`, `synchronize`, `reopened`, `edited`. Every run checks everything, including on `edited`. Do not skip steps or the job on `edited`: the newest run for a commit is the one people see, so a skipped run hides a failed one.
- `push` to the default branch, same paths (catches main-branch drift).
- `concurrency` with `cancel-in-progress: true` keyed on PR number or ref; `timeout-minutes: 15` (or `5` when data-map-only).

`paths:` must include the schema files, the migration folder, the data-map directory, and the guard scripts. Fill those globs from detection. Do not use a repo-wide `paths` miss that runs this on every frontend-only PR.

Steps inside the single `database-guard` job:

1. **Optional schema & immutability steps**: `check-schema-migration.sh` (new numbered SQL when `schema.ts` changes) and `check-migration-immutability.sh` (SHA-256 `ledger_checksums.json`).
2. **Inventory & coverage**: `node scripts/check-data-map.mjs`. No Postgres, no `DATABASE_URL`, no migrations.
3. **PR-body checks** (`pull_request` only): `node scripts/check-data-map.mjs --pr-body --base HEAD^1` (each domain named after `data-map: updated` must have changed in this PR; require `## Database change` / `## Database changes` and `data-map: updated <domain(s)>` when schema or migration SQL changed; skip metadata-only files such as `ledger_checksums.json`), plus optional `node scripts/check-migration-pr.mjs` for tiered headings (`small` / `standard` / `big` with `mermaid` `erDiagram` + `flowchart`).
4. **Optional fresh-Postgres migration verification** (only when SQL or runner files changed): the data-map check itself never opens a database connection. If a repo also wants CI to prove migrations apply cleanly and idempotently from an empty database, start a throwaway local `docker run -p 127.0.0.1:5433:5432 postgres:16` container conditionally inside this same job (never `services: postgres:`, which boots on every run, and never a hosted or secret `DATABASE_URL`), strictly refuse non-localhost URLs in `ci-migrate-fresh.sh`, and clean up the container with `if: always()`.

The checkout takes two commits and no images: a pull request is checked out as its merge commit, so `HEAD^1...HEAD` is exactly its own changes. The reasons behind each choice are in [recipes/pr-maps-guard](../../../recipes/pr-maps-guard/RECIPE.md#why-it-is-built-this-way).

Permissions: `contents: read`, `pull-requests: read`.

### Self-teaching error messages

Every database guard failure should be actionable on its own for both humans and coding agents:

- Prefix failure lines with `::error::` when `GITHUB_ACTIONS=true` so they surface directly on the PR.
- State **what failed** and the **exact fix command** (for example `node scripts/generate-data-map.mjs`, or updating the migration ledger checksums).
- Point directly to the repo docs where the rules and workflow live: `.agents/skills/data-map/SKILL.md`, `.agents/skills/data-map/references/domains/README.md`, `.agents/rules/pull-request-body.md`, and `.github/PULL_REQUEST_TEMPLATE.md`.

## PR template

If `.github/pull_request_template.md` (or `PULL_REQUEST_TEMPLATE.md`) exists, append the HTML comment from `templates/pull_request_template.md`. If none exists, create `.github/pull_request_template.md` with that comment (it already reminds authors to open with a plain summary and add sections only when relevant).

The Database changes section stays **inside an HTML comment** so it does not render on PRs that are not data changes. The comment tells the author to copy the section into the real body only when schema or migrations change, and includes a filled example.

Do not put a live `## Database changes` heading in the template outside the comment.

## AGENTS.md pointer and rule-enforcement row

Create `AGENTS.md` if the app has none. Otherwise edit the existing file.

1. **Pointer.** A short bullet or sentence that the database map lives at `.agents/skills/data-map/references/domains/` (or the path this repo already uses), sibling of the feature map. Link the README.
2. **Rule-enforcement row.** If the file has a table of rules and how they are enforced, add a row. If it does not, add this table (keep any existing rows):

```markdown
## Rule enforcement

| Rule | Enforced by |
| --- | --- |
| Data map stays current with the schema | `scripts/check-data-map.mjs` in `.github/workflows/data-map.yml` (path-filtered, not a required branch-protection check). Schema/migration PRs must include `## Database changes`; when the map was updated, include `data-map: updated <domain(s)>`. |
```

If the repo has a feature map or a state map and no check for it, follow [recipes/pr-maps-guard](../../../recipes/pr-maps-guard/RECIPE.md), which adds that row too.

## Stale architecture / table docs

Search `docs/`, `README.md`, and wiki-style `ARCHITECTURE.md` for table lists, ER dumps, or "database schema" sections that duplicate the map.

- Replace the dump with a pointer to `.agents/skills/data-map/references/domains/README.md`.
- Leave surrounding unique guidance (how to run a backfill, how prod restore works).
- Do not delete a doc whose only remaining content is still useful; if the file becomes a pointer plus nothing else, delete the file and point from the parent README.

## What CI must not do

- No `DATABASE_URL`, Docker Postgres, or pglite that opens a socket.
- No `yarn db:migrate` / `prisma migrate deploy` / `drizzle-kit migrate`.
- No required status check on `main`.
- No second generator besides `scripts/generate-data-map.mjs`.
