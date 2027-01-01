# Maps guard

One GitHub Actions job that fails a pull request when it changes a screen or a state machine and leaves the [feature map](../../skills/feature-map/SKILL.md) or the [state map](../../skills/state-map/SKILL.md) behind. Those skills run this recipe for you whenever the repo has a map and no guard. Follow it directly to add the guard to a repo that already has maps.

The data map has its own job, because it watches the schema and may run migrations: [data-map enforcement](../../skills/data-map/references/enforcement.md). The same rules under [Why it is built this way](#why-it-is-built-this-way) apply there. Do not design another workflow for any of these maps.

## What it catches

| Map | Fails when |
| --- | --- |
| Feature | A file in `feature.globs` changed and nothing under the map did. A Next.js page is not written in the map. |
| State | A file named under a machine's `### Where` changed and that machine's scope file did not. An added line defines a status type, enum or reducer in code the map does not name. |
| Both | A link, screenshot or source path is broken. A file is missing from the index. Headings do not match the skill. A glob matches nothing, or the workflow does not watch it. |

It cannot tell whether the words are right. Review does that.

When the map is still true after the change, one line in the pull request description passes the check and shows the reason on the run: `Feature map not needed: only renamed a component` or `State map not needed: moved a helper, same states`. It does not excuse a broken map.

## Install

1. **Look first.** If the repo already has a job that checks these maps, update it from these templates and keep its filename (set `workflow` in the config). Never leave two.
2. **Copy the templates.**

   | Template | App path |
   | --- | --- |
   | [check-pr-maps.mjs](templates/check-pr-maps.mjs) | `scripts/check-pr-maps.mjs` |
   | [lib/pr-maps.mjs](templates/lib/pr-maps.mjs) | `scripts/lib/pr-maps.mjs` |
   | [pr-maps.config.mjs](templates/pr-maps.config.mjs) | `scripts/pr-maps.config.mjs` |
   | [pr-maps-guard.yml](templates/pr-maps-guard.yml) | `.github/workflows/pr-maps-guard.yml` |

   Only the config and the workflow `paths:` change per repo. The tests stay here.
3. **Fill the config** for the maps this repo has. Leave the other map's `globs` empty; its skill fills them later.
   - `feature.globs`: folders of routes, components, emails and admin screens. Leave out hooks, API handlers and shared utilities.
   - `feature.pages`: each Next.js App Router root. Leave it empty for other routers.
   - `state.globs`: the folders that own statuses, reducers and workflow flags. Keep them narrow. `src/**` starts the job on every pull request.
   - `dir`: only when the map is not at the default path. Then add that folder to the workflow's sparse checkout too.
4. **Fill the workflow `paths:`** with the same globs. The check names any that are missing. Use the repo's default branch under `push`.
5. **Add `maps:check`** to `package.json`: `"maps:check": "node scripts/check-pr-maps.mjs"`. Add it to `verify` if the repo has one.
6. **PR template.** Append [pull_request_template.md](templates/pull_request_template.md) to the repo's template, inside its HTML comment. Create `.github/pull_request_template.md` if there is none.
7. **AGENTS.md.** Link each map's README, and add a row to the rule enforcement table (create the table if needed):

   ```markdown
   | Rule | Enforced by |
   | --- | --- |
   | The feature map and state map match the code | `scripts/check-pr-maps.mjs` in `.github/workflows/pr-maps-guard.yml`. Update the map in the same pull request, or write `Feature map not needed: <why>` / `State map not needed: <why>` in the description. Runs only when those files change, so it is not a required check. |
   ```
8. **Fix what it reports** on the existing map in this same pull request, so the next author does not inherit the failures.

## Verify

- `node scripts/check-pr-maps.mjs` passes.
- On a throwaway commit that changes one mapped screen, `node scripts/check-pr-maps.mjs --base origin/main` fails and names the file. Do the same with a file under a machine's `Where`. Drop the commit.
- On the pull request, **Maps** runs and finishes in seconds.

## Why it is built this way

Keep these when you adapt it.

- **One job per domain.** GitHub bills each job at least a minute, and each one adds a row to the pull request. Maps share one job. Schema checks share another.
- **No install.** The scripts use only Node, which is already on the runner. No `setup-node`, package cache or `yarn install`.
- **Two commits, not the whole history.** A pull request is checked out as a merge commit, so `HEAD^1...HEAD` is exactly its own changes, even when the base branch has moved. That replaces `fetch-depth: 0` and the base SHA.
- **Only the files it reads.** `filter: blob:none` with a sparse checkout skips app code and every screenshot. Git's index still lists them all, so names and links are checked without downloading anything.
- **Path filters, and not a required check.** Other pull requests never start it. GitHub leaves a required check pending forever when its workflow is filtered out, which blocks the merge.
- **Every run checks everything, including on `edited`.** Do not add `if: github.event.action != 'edited'`, or skip when the edit looks unrelated. The newest run for a commit is the one people see, so a skipped run hides a failed one, and `cancel-in-progress` can stop the real run first. The job is cheap enough to repeat.
- **`concurrency` with `cancel-in-progress`**, a 5 minute timeout, a pinned runner image, and read-only permissions.
- **The description is read from the event file**, never pasted into a shell command.
- **Errors say what to do.** One annotation per problem, with the files, the map folder, the skill to run and the line that passes the check.
- **Heavy app jobs are a different case.** Typecheck, test and build need caches, shards and a gate that reuses a pull request's result on `main`: see [ci-checks.md](../yarn-monorepo-scaffold/add-app/references/ci-checks.md) and [ts-typecheck-ci](../../upgrades/ts-typecheck-ci/UPGRADE.md).

## Undo

Delete the four copied files, the `maps:check` script, the template comment and the AGENTS.md row. The maps stay.
