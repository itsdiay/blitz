# Screenshots guard

One GitHub Actions job that fails a pull request when a screenshot in its description breaks the [visual evidence](../../skills/pull-request/references/visual-evidence.md) rules. It also leaves a pointer in `AGENTS.md`, so an agent working in the repo loads `/blitz:pull-request` before it opens a pull request. `/pull-request` runs this recipe for you when a repo has no check.

## What it catches

- No line of text directly above the image that says what it shows. A heading, a list item, a long paragraph, or a bare "After" does not count.
- No link to the same file under it. GitHub Mobile often does not show the image, so the link is the only way to see it on a phone.
- An image or address saved as code, so the page shows text. Some tools add backticks when they save a description.
- An address GitHub cannot show: `raw.githubusercontent.com`, a local path, an agent's own artifact page, or a `/blob/` address without `?raw=true`.
- A file that is not in the repo.
- Two screenshots on one line, or screenshots in a table. There is no room there for a title and a link each.

It cannot tell whether a title is accurate, whether the picture is the right one, or whether a pull request that changed a screen should have had screenshots. Review does that.

## Install

1. **Look first.** If the repo already has a job that checks screenshots in the description, keep that job and its filename. Add this script as a step in it, and give it the triggers below if they are missing. Never leave two jobs.
2. **Copy the templates.** There is nothing to fill in.

   | Template | App path |
   | --- | --- |
   | [check-pr-screenshots.mjs](templates/check-pr-screenshots.mjs) | `scripts/check-pr-screenshots.mjs` |
   | [pr-screenshots-guard.yml](templates/pr-screenshots-guard.yml) | `.github/workflows/pr-screenshots-guard.yml` |

   The tests stay here.
3. **PR template.** Append [pull_request_template.md](templates/pull_request_template.md) to the repo's template, inside its HTML comment. Create `.github/pull_request_template.md` if there is none.
4. **AGENTS.md.** Add the pointer near the top, and a row to the rule enforcement table (create the table if needed):

   ```markdown
   ## Pull requests

   Before you open or edit a pull request, load the `blitz:pull-request` skill and follow it. If it is not available, follow the screenshot example in [the pull request template](.github/pull_request_template.md). Do not copy the layout of an older pull request.
   ```

   ```markdown
   | Rule | Enforced by |
   | --- | --- |
   | Each screenshot in a pull request has a title above it and a link under it | `scripts/check-pr-screenshots.mjs` in `.github/workflows/pr-screenshots-guard.yml`. Edit the description to fix it; saving runs the check again. |
   ```
5. **Other rule files.** If the repo has its own pull request rules, such as `.cursor/rules`, make them agree with the skill or point to it.

## Verify

- `node scripts/check-pr-screenshots.mjs --body-file <saved description>` passes.
- On the pull request, **Screenshots** runs and finishes in seconds. Remove one link from the description and it fails. Put it back and it passes.

## Why it is built this way

It follows the [maps guard](../pr-maps-guard/RECIPE.md#why-it-is-built-this-way): no install, a sparse checkout, one annotation that says what to do, the description read from the event file, and no `if:` that could hide a failed run. Two things differ.

- **No path filter.** Any pull request can hold a screenshot, and the check depends on the description and not on the diff. Because it always runs, it can be a required check.
- **It runs on every push too.** A result belongs to one commit. Without `synchronize`, pushing a commit would clear a failure without fixing it.

## Undo

Delete the two copied files, the template comment, and the two AGENTS.md additions.
