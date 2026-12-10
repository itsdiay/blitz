---
name: pull-request
description: >-
  Create or update a pull request with Blitz title and description conventions,
  a conditional feature-map section, a conditional data-map Database changes
  section, a conditional state-map section, and inline GitHub screenshots of
  any user-visible change. Use for /pull-request, opening a PR, or updating
  a PR description.
---

# Create or update a pull request

Follow [rules/pull-requests.mdc](../../rules/pull-requests.mdc) for title emoji, conventional type, description structure, branch safety, and typecheck. This skill adds the feature-map gate, the conditional data-map gate, the conditional state-map gate, visual evidence (including `/visual-qa` before/after), and a Before vs After table when `/web-perf-investigate` ran. Use it whenever you open or update a PR, not only when the user types `/pull-request`.

There was no create/update PR skill in this plugin before; this is that skill. Title and merge rules stay in the rule file so they apply even when this skill is not loaded.

## Order

1. **Typecheck.** If the repo has `yarn typecheck` (or the equivalent in its README), run it and fix failures. This plugin has no `package.json`; skip typecheck here and say so.
2. **Feature-map decision.** Look at the diff.
   - **Updates a user-visible feature** (adds, changes, or removes something a user can reach: a route, control, screen, or documented behavior). Run `/feature-map <scope>` in this same PR against the **target app repo**. Scope is the feature, area, route, or path. Do not run a full sweep unless the change is cross-cutting. Do not write a map into this plugin. Then add `## Feature map` with a one- or two-sentence note and a markdown link to every changed feature-map file on the PR branch.
   - **Does not.** Bug fix, refactor, infra, internal-only change, or work in this plugin (Blitz has no product UI). Do not touch the map. Omit the Feature map section entirely.
3. **Data-map decision.** Look at the diff again. Only if it touches schema files or migrations:
   - **Needs a map update** (adds, changes, or drops a table, column, FK, or JSON meaning). Run `/data-map <scope>` in this same PR against the **target app repo**. Scope is the domain, table, or path. Do not run a full sweep unless the change is cross-cutting. Do not write a map into this plugin. Under `## Database changes`, include `data-map: updated <domain(s)>`.
   - **Does not.** Index-only, comment-only SQL, ledger-table only, or a migration that does not change meaning. Do not touch the map. Still write `## Database changes` with the migration facts a reviewer needs, and omit any `data-map:` line.
   Write `## Database changes` with the migration filename (when a migration is in the diff), tables added/changed/dropped when any exist, the `data-map: updated` line when the map changed, and any diagram lines that changed. Omit bullets that would only say "none". PRs that do not touch schema or migrations get no such section.
4. **State-map decision.** If this PR changes the living state map (`.cursor/skills/state-map/references/states/`, or the path that repo already uses), include `## State map`: one or two sentences, plus a markdown link to every changed file on the PR branch (the index and each scope file). The workflow that updates the files is `/state-map`. When this PR fixes a confirmed bug from that map, the test plan names the regression test. If the map was not changed, omit the section. Do not write a map into this plugin.
5. **Visual evidence.** If the change is user-visible, start the target app from `.cursor/rules/local-dev.mdc` (path: [repo-rules](../../rules/repo-rules.mdc)). If that rule is missing, follow `/setup-local-dev` first. Capture PNGs of the new or changed feature. For a web app / local build, include the **real browser address bar** (`localhost:...` and the current route)—not a cropped viewport. Upload them to the orphan `pr-screenshots` branch ([Inline screenshots](#inline-screenshots)) and embed each shot in `## Evidence` as the `blob/...?raw=true` image plus a short fallback link line. Caption each shot in one short phrase: what it is of, and what to look out for. Living feature-map screenshots stay committed with the map; they are not this step. If there is no UI to show, omit `## Evidence` entirely. When `/visual-qa` fixed a layout shift, `## Evidence` also lists what changed and why (one line per fix) and links a before video and an after video in that same folder. Responsive fixes are stills from the app's installed `shot` (`yarn shot`, `.cursor/skills/shot`), before and after. If `shot` is not installed yet, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md). Interaction lag stays in `## Before vs After` from `/web-perf-investigate`.
6. **Open or update.**
   - Cloud agent: `ManagePullRequest` (`create_pr` / `update_pr`) with `branch_name` and `base_branch`. Do not use `gh pr create` there.
   - Local: `gh pr create` / `gh pr edit` as in the rule.
   - Never push to `main`. Never merge unless the user explicitly asks in this turn.
7. **Reply.** Include the PR link as `<repo> -> <PR title> #<number>`.

## Description

Open with a one- or two-sentence plain summary (no heading). Then add **only** the sections that apply — never empty headings, never "N/A" / "not required" / "none" filler:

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
- [states/README.md](https://github.com/<owner>/<repo>/blob/<branch>/.cursor/skills/state-map/references/states/README.md)
- [states/orders.md](https://github.com/<owner>/<repo>/blob/<branch>/.cursor/skills/state-map/references/states/orders.md)
# Omit when the state map was not changed.

## Evidence
![After /settings save: green toast, no error banner](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
# Layout-shift videos from /visual-qa are links in this section, not inline images.
# One line per fix: what changed and why.

## Design fidelity
# Claude Design update PRs — only when implement-design ran / UI screens were matched to a design
# ../implement-design/references/checklist.md

## Before vs After
# only when /web-perf-investigate ran this PR. Table shape:
# ../web-perf-investigate/references/examples/pr-body.md
```

## Inline screenshots

Ephemeral PR verification shots (before/after, a new screen, an error state) live on an **orphan** `pr-screenshots` branch in the **same** GitHub repo. GitHub web renders the `?raw=true` image with the viewer's repo permissions, public or private. GitHub Mobile and some PR viewers (including Cursor's) often do not; each image therefore has a short fallback link line immediately under it.

Feature-map screenshots are separate. They stay committed with the code under the target repo's `.cursor/skills/feature-map/references/features/screenshots/` (see `/feature-map`). Do not put those on `pr-screenshots`. Do not put PR verification shots into the feature-map tree.

Each shot is two lines. Always keep the inline image. The alt text is the caption ([Captions](#captions)). Always add `[GitHub](...)` on the next line (blob URL, no `?raw=true` — that page is clickable in GitHub Mobile). Link text is the host name only; do not write "view in GitHub" or similar.

```markdown
![After /settings save: green toast, no error banner](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

Blitz users may not be using Cursor. Add a host link **only** when this run actually has a hosted screenshot/artifact URL:

- Cursor, with an artifact URL (cloud agents: copy the PNG to `/opt/cursor/artifacts/` so the PR tool can rewrite a cited path): `[Cursor](<artifact-url>) · [GitHub](...)`
- Another agent/interface with its own hosted viewer: `[<Host>](<url>) · [GitHub](...)` using that host's short name
- No hosted viewer: `[GitHub](...)` only. Do not invent a `[Cursor]` link.

```markdown
![After /settings save: green toast, no error banner](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[Cursor](<artifact-url>) · [GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

`<folder>` is the PR number (`pr-12`) when the PR already exists, otherwise the current branch slug (`/` → `-`). `<name>` is a short kebab file stem (`after-save.png`). PNG only for inline evidence. A short recording may sit in the same folder as a linked file; GitHub will not play it inline. Layout-shift before/after videos from `/visual-qa` use that linked-file shape. The caption is the link text. Do not push those videos through `shot`'s PNG-only pusher.

### Captions

Every screenshot in the PR description needs a caption that states **what it is of** (the screen, route, state, or flow) and **what to look out for** (the change, fix, or verification signal). Keep it **one short line or phrase**, not a paragraph.

```markdown
![After /settings save: green toast, no error banner](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
```

### Address bar

Web-app / local-build shots must include the **real browser chrome** with the address bar visible: `http://localhost:<port>/...` and the current route. Reviewers use that to confirm the shot is a running local build, not a static design mock, and to see which URL is on screen. A cropped viewport-only capture fails this.

Capture the browser window (OS screenshot, headed browser, browser-tool window capture). Headless Playwright has no native chrome — do not ship `page.screenshot()` of the viewport as PR evidence. Switch to headed and capture the real window, or frame a shot that already shows the real address bar. Prefer real browser chrome. Do not draw or overlay a fake bar.

**Do not:**

- Use a Cursor/artifact URL or `/opt/cursor/artifacts/` path as the `![](...)` image src. GitHub's camo proxy cannot fetch those, so the inline image breaks. They are fine as the `[Cursor]` (or other host) fallback href.
- Crop a web-app shot to the viewport only, or draw a fake address bar.
- Write a paragraph caption, or omit what the shot is of / what to check.
- Commit ephemeral PR shots onto the PR branch.
- Merge `pr-screenshots` into `main`, open a PR from it, or `git checkout pr-screenshots` in the PR worktree.
- Use `raw.githubusercontent.com` URLs. They break on private repos.

### Upload (stay on the PR branch)

If the app has `yarn shot` (or `npm run shot`) from its installed `shot` skill (`.cursor/skills/shot`), use that. It captures the headed window (address bar included), pushes with git plumbing, and prints this markdown. If `shot` is not installed yet, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) first. Do not spawn a computerUse subagent or draw a fake bar.

Otherwise Git 2.40+ (`git worktree add --orphan`). Fetch `origin/pr-screenshots` first so parallel PRs keep each other's folders. Retry push races with fetch + rebase. Copy the PNGs into the worktree; do not add them in this worktree. If `worktree add` fails because a leftover worktree holds `pr-screenshots`, `git worktree list` and `git worktree remove --force` that path.

```bash
OWNER=$(gh repo view --json owner --jq .owner.login)
REPO=$(gh repo view --json name --jq .name)
BRANCH=$(git rev-parse --abbrev-ref HEAD)
FOLDER=$(gh pr view --json number --jq '"pr-\(.number)"' 2>/dev/null \
  || echo "$BRANCH" | tr '/._' '-')
WT=$(mktemp -d /tmp/pr-screenshots.XXXXXX)
SHOTS=/tmp/pr-shots   # PNGs already captured here

if git ls-remote --exit-code origin refs/heads/pr-screenshots >/dev/null 2>&1; then
  git fetch origin pr-screenshots
  git worktree add -B pr-screenshots "$WT" origin/pr-screenshots
else
  git branch --delete --force pr-screenshots 2>/dev/null || true
  git worktree add --orphan -b pr-screenshots "$WT"
fi

mkdir -p "$WT/$FOLDER"
cp "$SHOTS"/*.png "$WT/$FOLDER/"
git -C "$WT" add "$FOLDER"
git -C "$WT" commit -m "docs(pr-screenshots): $FOLDER"

n=0
until git -C "$WT" push origin HEAD:refs/heads/pr-screenshots; do
  n=$((n + 1))
  [ "$n" -le 3 ] || { git worktree remove --force "$WT"; exit 1; }
  git fetch origin pr-screenshots
  git -C "$WT" rebase origin/pr-screenshots \
    || { git -C "$WT" rebase --abort; git worktree remove --force "$WT"; exit 1; }
done

git worktree remove "$WT"
git branch --delete --force pr-screenshots 2>/dev/null || true
```

Confirm HEAD is still `$BRANCH` and the PR worktree has no screenshot files. In `## Evidence`, embed the `?raw=true` image and the fallback link line, then open or update the PR.

One-file alternative once `origin/pr-screenshots` exists: `gh api --method PUT "repos/$OWNER/$REPO/contents/$FOLDER/$NAME.png" -f branch=pr-screenshots -f message="docs(pr-screenshots): $FOLDER/$NAME" -f content="$(base64 < "$PNG" | tr -d '\n')"`. On `409` / `422`, refetch and retry. Creating the orphan branch the first time still uses the worktree sequence above.

Optional, repo-by-repo: delete folders on `pr-screenshots` older than 30–60 days, commit, and push, if the tip tree should stay small. History still holds the blobs until someone rewrites that branch.

## What is user-visible

User-visible: a new or changed route, screen, button, copy, or empty/error state a person can reach in the app.

Not user-visible: passing tests, type-only changes, comment-only diffs, CI config, refactors that preserve behavior, secret/env plumbing with no UI change, or edits to this plugin's skills and rules.
