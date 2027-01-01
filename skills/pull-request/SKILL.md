---
name: pull-request
description: >-
  Commit, push, and create or update a pull request without waiting on local
  typecheck or lint. After the PR is up, run typecheck, lint, and CI; if a
  check fails, fix it and push a fixup commit. Also covers branch and PR-state
  safety, conventional titles with an emoji prefix, a plain opening summary,
  conditional Feature map / Database changes / State map sections, and visual
  evidence for user-visible UI. Use when committing or pushing to a PR, for
  /pull-request, or when opening or updating a PR.
---

# Commit, push, and open or update a pull request

This is the workflow for committing, pushing, and opening or updating a PR. Follow it whenever you do that work, not only when the user types `/pull-request`.

Always-on invariants are also in [rules/pull-requests.mdc](../../rules/pull-requests.mdc): never push directly to `main` without explicit confirmation, never merge without an explicit ask in that turn, and do not block the push or the PR on local typecheck or lint. The steps below are the full procedure.

## Order

1. **PR state.** Before any push, check the branch's PR. See [Branch and PR state](#branch-and-pr-state).
2. **Map gates.** Apply [Feature map](#feature-map), [Data map](#data-map), and [State map](#state-map). Omit each section when that gate does not apply.
3. **Visual evidence.** When the change is user-visible, read [references/visual-evidence.md](references/visual-evidence.md) and follow it: start the app, capture headed-browser shots, upload to the orphan `pr-screenshots` branch, and embed them. Directly above every screenshot, a visible plain-text line that says what it shows and what to check (GitHub does not display alt text). Keep `[Cursor](…) · [GitHub](…)` under the image. When there is no UI change, omit `## Evidence`. If the repo has no check for this, add it: see [Screenshots check](#screenshots-check).
4. **Stage, commit, and push.** Do this as soon as the change is committed. Do not wait for typecheck or lint. See [Stage, commit, and push](#stage-commit-and-push).
5. **Title and description.** See [Title](#title) and [Description](#description). Include both unless the user explicitly asks to skip one.
6. **Open or update.** Do this immediately after the push so CI starts. See [Open or update](#open-or-update).
7. **Read it back.** Read the saved description and confirm every image shows. See [Read the saved description back](#read-the-saved-description-back).
8. **Reply.** After a commit is pushed, include a clickable PR link whose label is `<repo> -> <PR title> #<PR number>`.
9. **Checks.** After the push and the PR create or update, run typecheck, lint, and watch CI. If a check fails, fix it and push a fixup commit. See [Checks after the push](#checks-after-the-push).

Never merge a PR unless the user explicitly asks to merge in that turn. See [Merge](#merge).

## Checks after the push

Push and open or update the PR before local typecheck or lint. Do not hold the branch or the PR for those commands. CI should start as soon as the PR exists.

Right after the push and the PR create or update:

1. Start `yarn typecheck` in the repo that was pushed. If the README names an equivalent, run that. Start the repo's lint command in the same pass (`yarn lint`, or `yarn lint:errors` when that is the script the repo uses).
2. Run those locally in the background, or monitor CI on the PR branch, or both. Do not delay the push, the PR, or the reply until they finish.
3. If a local check or a CI check fails, fix the errors and push a fixup commit to the same PR branch (`git push -u origin HEAD`). Repeat until the checks are clean.
4. This still applies when the diff is only tests or a small follow-up. CI TypeChecks includes those files.

This plugin has no `package.json`. When the repo being pushed is this plugin, skip local typecheck and lint and say so. The check that applies here is the repo's test workflow.

## Branch and PR state

Never push directly to `main`. Before any direct push to `main`, explicitly confirm with the user that this is what they want. Never force-push to `main`.

Preferred workflow: create or use a feature branch, push that branch, then open a PR. Do not open the PR on the GitHub website.

When adding commits to a branch that already has (or had) a PR, check PR state before any push:

```bash
gh pr view --json state,headRefName,url,title
```

| PR state | Action |
| --- | --- |
| **OPEN** | Commit, then push to the same branch. If the scope changed, update the title and body. |
| **MERGED** or **CLOSED** | Do not push expecting that PR to update. Checkout `main`, pull latest, create a new branch from `main`, cherry-pick or re-apply the commits, push, and open a new PR. |
| **No PR found** | Push the branch, then open a PR. |

## Stage, commit, and push

Only after the PR state is **OPEN** or there is no PR yet. Do not run typecheck or lint before this push.

```bash
git add <paths>
git commit -m "<message>"
git push -u origin HEAD
```

Do not stage ephemeral screenshots onto the PR branch. Those go to `pr-screenshots` ([visual evidence](references/visual-evidence.md)).

Confirm the current branch is not `main` before pushing. If it is `main`, stop and confirm with the user.

## Title

Use conventional-commit style, matching existing titles:

- `type(scope): short summary`
- `type: short summary` when no scope is needed

Keep the type lowercase and the summary concise and imperative.

Preferred types: `feat`, `fix`, `chore`, `refactor`, `perf`, `docs`, `test`, `ci`.

Every PR title starts with an emoji, then the conventional title.

| Type | Emoji |
| --- | --- |
| `feat(...)` | any emoji that matches the feature (the full emoji set is allowed); `✨` when none is a clear fit |
| `fix(...)` | `🐛` |
| `chore(...)` | `🧹` |
| `refactor(...)` | `♻️` |
| `perf(...)` | `⚡` |
| `docs(...)` | `📝` |
| `test(...)` | `✅` |
| `ci(...)` | `🔧` |

Example: `🐛 fix(checkout): keep StockPoller fallback wired when trackItem fails`

## Description

Open with one or two sentences on what the change is and why. No heading on that summary.

After it, add only the sections that apply. Omit every section that does not. Never write filler such as "N/A", "not relevant", "not required", "none", or "no migrations". Do not invent empty headings.

Sections when relevant:

- `## Test plan` — concrete verification steps, only when there is something to verify beyond the summary
- `## Scope` — only when `/scope-and-ship` ran for this PR ([its shape](../scope-and-ship/SKILL.md#4-ship))
- `## Feature map` — only when this PR changes feature-map files ([Feature map](#feature-map))
- `## Database changes` — only when the diff touches schema or migrations ([Data map](#data-map)); a Migration bullet only when a migration file is in the diff
- `## State map` — only when this PR changes state-map files ([State map](#state-map))
- `## Evidence` — only when there are user-visible shots ([visual evidence](references/visual-evidence.md))
- `## Design fidelity` — Claude Design update PRs only, when UI screens were implemented or matched to a design (`implement-design`)
- `## Before vs After` — only when `/web-perf-investigate` ran for this PR
- Eval before/after tables — only when a live LLM eval ran (`llm-inference-testing`)

```markdown
One or two sentences on what this PR changes and why.

## Test plan
- [ ] Concrete verification step

## Feature map
One or two sentences on what was added, removed, or changed.
- [path/to/feature.md](https://github.com/<owner>/<repo>/blob/<branch>/path/to/feature.md)

## Database changes
- Migration: `<file>`
- Tables added: `<name>`
- Tables changed: `<name>`
- data-map: updated <domain(s)>
- Diagram: `<erDiagram line>`
# Omit ## Database changes when the diff does not touch schema or migrations.
# Omit any bullet that would only say "none". Omit the data-map line when the map was not updated.

## State map
One or two sentences on which scopes changed.
- [states/README.md](https://github.com/<owner>/<repo>/blob/<branch>/.agents/skills/state-map/references/states/README.md)
- [states/orders.md](https://github.com/<owner>/<repo>/blob/<branch>/.agents/skills/state-map/references/states/orders.md)
# Omit when the state map was not changed.

## Evidence
# Only for a user-visible UI change. Follow references/visual-evidence.md.
# Visible plain-text line above every image (GitHub does not show alt text).
# [Cursor](…) · [GitHub](…) on the line under the image.
# Omit this heading when there is no UI to show.

Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.

![Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[Cursor](<artifact-url>) · [GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)

## Design fidelity
# Claude Design update PRs — only when implement-design ran / UI screens were matched to a design
# ../implement-design/references/checklist.md

## Before vs After
# only when /web-perf-investigate ran this PR. Table shape:
# ../web-perf-investigate/references/examples/pr-body.md
```

## Map gates

Run these against the **target app repo** in this same PR. Do not write a feature map, data map, or state map into this plugin.

### Feature map

When the change adds, changes, or removes a user-visible feature in the app (a route, screen, control, or documented user path or documented behavior), run `/feature-map <scope>`. Scope is the feature, area, route, or path. Do not run a full sweep unless the change is cross-cutting. Keep `.agents/skills/feature-map/references/features/` current (or the map path that repo already uses).

Skip the map for a bug fix, refactor, infra, internal-only change, or work in this plugin (Blitz has no product UI). Bug fixes and internal-only changes that do not change a feature skip the update. Do not touch the map.

Only when this PR changes feature-map files, include `## Feature map`: one or two sentences on what was added, removed, or changed, plus a markdown link to every changed feature-map file on the PR branch (`https://github.com/<owner>/<repo>/blob/<branch>/<path>`, or the PR's Files-changed anchor). If the feature map was not changed, omit the section. Do not write a placeholder.

When screen code changed but nothing the map says or shows did, and the repo has the [maps guard](../../recipes/pr-maps-guard/RECIPE.md), write one line in the description: `Feature map not needed: <why>`, with the real reason.

### Data map

When the change adds, changes, or drops a table, column, FK, or JSON meaning, run `/data-map <scope>`. Scope is the domain, table, or path. Do not run a full sweep unless the change is cross-cutting. Keep `.agents/skills/data-map/references/domains/` current (or the map path that repo already uses). Under `## Database changes`, include `data-map: updated <domain(s)>`.

Index-only SQL, comment-only SQL, a ledger-table-only change, or a migration that does not change meaning: do not touch the map. Still write `## Database changes` with the migration facts a reviewer needs, and omit the `data-map:` line.

Write `## Database changes` only when the diff touches schema or migrations. Include the migration filename when a migration file is in the diff, tables added, changed, or dropped when any exist, the `data-map: updated` line when the map changed, and any diagram lines that changed. Omit any bullet that would only say "none". PRs that do not touch schema or migrations omit the heading.

The guards that read the description run again on `edited`. They are cheap. Do not trigger full Checks on description edits.

### State map

When this PR changes the app's living state map, keep `.agents/skills/state-map/references/states/` current (or the path that repo already uses): the index plus the scope files the change touches. Run `/state-map <scope>` for those machines.

Only when those files change, include `## State map`: one or two sentences on which scopes changed, plus a markdown link to every changed file on the PR branch (the index and each scope file). When the PR fixes a confirmed bug from that map, the test plan names the regression test. If the state map was not changed, omit the section.

When machine code changed but no state, invariant or transition did, and the repo has the maps guard, write `State map not needed: <why>` with the real reason.

## What is user-visible

User-visible means a new or changed route, screen, button, copy, or empty or error state a person can reach in the app. Read [references/visual-evidence.md](references/visual-evidence.md) and include `## Evidence`.

Not user-visible: passing tests, type-only changes, comment-only diffs, CI config, refactors that preserve behavior, secret or env plumbing with no UI change, or edits to this plugin's skills and rules. Omit `## Evidence`.

## Open or update

- Cloud agent: `ManagePullRequest` (`create_pr` / `update_pr`) with `branch_name` and `base_branch`. Do not use `gh pr create` there.
- Local, new PR: `gh pr create --title "<title>" --body "<body>"`.
- Local, existing open PR, when the title or description changes: `gh pr edit --title "<title>" --body "<body>"`.

```bash
# new PR:
gh pr create --title "<title>" --body "<body>"
# existing open PR, when the description changes:
gh pr edit --title "<title>" --body "<body>"
```

## Read the saved description back

Do this after every create and every description edit, before you reply. What you sent is not always what was saved: some tools and proxies rewrite images, for example by putting backticks around the address, and GitHub then shows text.

```bash
gh api "repos/$OWNER/$REPO/pulls/$N" --jq .body > /tmp/saved-body.md
node scripts/check-pr-screenshots.mjs --body-file /tmp/saved-body.md   # when the repo has it
gh api "repos/$OWNER/$REPO/pulls/$N" -H "Accept: application/vnd.github.html+json" --jq .body_html | grep -o '<img [^>]*>'
```

1. The saved text matches what you sent, and every section is there.
2. The last command prints one `<img>` for each screenshot. That is GitHub's own rendering, so a missing one means the page shows text.
3. Each screenshot has its title above and its link under it, and each link opens the right file.

If something was changed, fix it and read it back again. If it still does not survive, say so in the reply, with the links. Never drop a title, a link, or an image to make the description save, and never copy the layout of an older PR instead.

## Screenshots check

When a PR has screenshots, look for `scripts/check-pr-screenshots.mjs`, or another CI job that checks screenshots in the description. If there is none, follow [recipes/pr-screenshots-guard](../../recipes/pr-screenshots-guard/RECIPE.md) in this same PR. It is part of this skill, so do it without being asked, do not design another workflow, and mention it in one line of the description. It also adds the pointer to this skill in `AGENTS.md` and the example in the PR template. Skip it in a repo the user does not own or maintain.

## Merge

Never merge a PR (`gh pr merge`, a GitHub UI merge via the API, a merge commit into `main`, or the equivalent) unless the user explicitly asks to merge in that turn.

Creating a PR, pushing commits, waiting for CI, or fixing review comments does not imply permission to merge. Do not treat an earlier "merge when green" or "merge after typecheck" as standing authorization for a later PR.

When the work is ready to land, stop after opening or updating the PR and linking it. Ask whether to merge if it seems useful. Do not merge proactively.

## Reply

Whenever a commit is created and pushed, include a clickable PR link in the response.

Label format: `<repo> -> <PR title> #<PR number>`

Example label: `<repo> -> 🧹 chore(cursor-rules): standardize PR title and description conventions #130`
