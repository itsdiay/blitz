# Enforcement

Install these on **Initial** only. Scoped and Full reuse them. Copy the files in [templates/](templates/); fill `dataMapConfig` and the workflow `paths:` from what you detected. Do not invent a second pipeline.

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
Fix: run `node scripts/generate-data-map.mjs` and commit `.cursor/skills/data-map/references/domains/_generated/`.
```

```text
data-map coverage: table `orders` is in the schema but in no domain file.
Fix: add it to a domain file's Tables section (or create a domain) and run `/data-map orders`.
```

`check-data-map.mjs --pr-body` reads `github.event.pull_request.body` from `GITHUB_EVENT_PATH` (or stdin). Used only by the PR-body job.

## CI workflow

Copy `templates/ci.yml` to `.github/workflows/data-map.yml` unless the app already has a Checks workflow you should add two jobs to instead. One extra workflow is fine: it is path-filtered, so it does not run on every PR.

Triggers:

- `pull_request` types: `opened`, `synchronize`, `reopened`, `edited`. Keep `edited` only because `data-map-pr-body` reads the PR body; the inventory job skips `edited` (`if: github.event.action != 'edited'`). On `edited`, run the body job only when `github.event.changes.body` is set and the change is data-map-relevant (see `templates/ci.yml`).
- `push` to the default branch, same paths (catches main-branch drift).
- `concurrency` with `cancel-in-progress: true` keyed on PR number or ref; `timeout-minutes: 5` on each job.

`paths:` must include the schema files, the migration folder, the data-map directory, and the two scripts. Fill those globs from detection. Do not use a repo-wide `paths` miss that runs this on every frontend-only PR.

Jobs:

1. **`data-map`.** Skip on `edited`. Checkout. `node scripts/check-data-map.mjs`. No Postgres service. No `DATABASE_URL`. No `yarn db:migrate`.
2. **`data-map-pr-body`.** Only on `pull_request`, and on `edited` only when the body change is data-map-relevant. First: if the PR diff against base does **not** touch schema or migrations, exit 0. Then: `node scripts/check-data-map.mjs --pr-body`. Require a `## Database changes` heading. When the map was updated, the section must include `data-map: updated <domain(s)>`. When the map was not updated (for example index-only), omit the `data-map:` line. PRs with no data changes need nothing.

Permissions: `contents: read`, `pull-requests: read`.

## PR template

If `.github/pull_request_template.md` (or `PULL_REQUEST_TEMPLATE.md`) exists, append the HTML comment from `templates/pull_request_template.md`. If none exists, create `.github/pull_request_template.md` with that comment (it already reminds authors to open with a plain summary and add sections only when relevant).

The Database changes section stays **inside an HTML comment** so it does not render on PRs that are not data changes. The comment tells the author to copy the section into the real body only when schema or migrations change, and includes a filled example.

Do not put a live `## Database changes` heading in the template outside the comment.

## AGENTS.md pointer and rule-enforcement row

Create `AGENTS.md` if the app has none. Otherwise edit the existing file.

1. **Pointer.** A short bullet or sentence that the database map lives at `.cursor/skills/data-map/references/domains/` (or the path this repo already uses), sibling of the feature map. Link the README.
2. **Rule-enforcement row.** If the file has a table of rules and how they are enforced, add a row. If it does not, add this table (keep any existing rows):

```markdown
## Rule enforcement

| Rule | Enforced by |
| --- | --- |
| Data map stays current with the schema | `scripts/check-data-map.mjs` in `.github/workflows/data-map.yml` (path-filtered, not a required branch-protection check). Schema/migration PRs must include `## Database changes`; when the map was updated, include `data-map: updated <domain(s)>`. |
```

If a Feature map row is missing and the repo has a feature map, add that too (CI is not required for feature-map; when map files change, the PR body gets a `## Feature map` section with links).

## Stale architecture / table docs

Search `docs/`, `README.md`, and wiki-style `ARCHITECTURE.md` for table lists, ER dumps, or "database schema" sections that duplicate the map.

- Replace the dump with a pointer to `.cursor/skills/data-map/references/domains/README.md`.
- Leave surrounding unique guidance (how to run a backfill, how prod restore works).
- Do not delete a doc whose only remaining content is still useful; if the file becomes a pointer plus nothing else, delete the file and point from the parent README.

## What CI must not do

- No `DATABASE_URL`, Docker Postgres, or pglite that opens a socket.
- No `yarn db:migrate` / `prisma migrate deploy` / `drizzle-kit migrate`.
- No required status check on `main`.
- No second generator besides `scripts/generate-data-map.mjs`.

Those limits are for this data-map workflow. [Database change review](../../../recipes/database-change-review/RECIPE.md) is a separate path-filtered workflow that applies the project's migration runner on throwaway Postgres. It does not replace this check, and it does not use a hosted database.
