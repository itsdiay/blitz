# Visual evidence

Read this when a PR has a user-visible UI change. The decision to open it is [the pull-request skill](../SKILL.md). Upload and embed rules for `pr-screenshots` live here.

If there is no UI to capture, omit `## Evidence` entirely. Do not attach a toy image or write a placeholder.

## What is user-visible

User-visible: a new or changed route, screen, button, copy, or empty/error state a person can reach in the app.

Not user-visible: passing tests, type-only changes, comment-only diffs, CI config, refactors that preserve behavior, secret/env plumbing with no UI change, or edits to this plugin's skills and rules.

## Start the app

Start the target app from `.agents/rules/local-dev.md` (see [repo-rules](../../../rules/repo-rules.mdc)). If that file is missing, follow `/setup-local-dev` first.

Capture PNGs of the new or changed feature. Living feature-map screenshots stay committed with the map under the target repo's `.agents/skills/feature-map/references/features/screenshots/` (see `/feature-map`). They are not this step. Do not put those on `pr-screenshots`. Do not put PR verification shots into the feature-map tree.

## Inline screenshots

Ephemeral PR verification shots (before/after, a new screen, an error state) live on an **orphan** `pr-screenshots` branch in the **same** GitHub repo. Never commit them on the PR branch. Never merge `pr-screenshots` into `main`. Never open a PR from that branch.

GitHub web renders the `?raw=true` image with the viewer's repo permissions, public or private. GitHub Mobile and some PR viewers (including Cursor's) often do not. Each image therefore has a short fallback link line immediately under it.

Embed each shot under `## Evidence` (or an equivalent screenshots section the PR already uses). GitHub does **not** display image alt text in the PR body. Put a **visible plain-text line directly above every screenshot** that says what it shows and what the reviewer should check. Keep the inline image. Keep `[Cursor](…) · [GitHub](…)` (or `[GitHub](…)` only) on the line **under** the image. Always add `[GitHub](...)` (blob URL, no `?raw=true` — that page is clickable in GitHub Mobile). Link text is the host name only. Do not write "view in GitHub" or similar.

```markdown
Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.

![Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

Blitz users may not be using Cursor. Add a host link **only** when this run actually has a hosted screenshot/artifact URL:

- Cursor, with an artifact URL (cloud agents: copy the PNG to `/opt/cursor/artifacts/` so the PR tool can rewrite a cited path): `[Cursor](<artifact-url>) · [GitHub](...)`
- Another agent/interface with its own hosted viewer: `[<Host>](<url>) · [GitHub](...)` using that host's short name
- No hosted viewer: `[GitHub](...)` only. Do not invent a `[Cursor]` link.

```markdown
Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.

![Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[Cursor](<artifact-url>) · [GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

`<folder>` is the PR number (`pr-12`) when the PR already exists, otherwise the current branch slug (`/` → `-`). `<name>` is a short kebab file stem (`after-save.png`). PNG only for inline evidence.

A short recording may sit in the same folder as a linked file. GitHub will not play it inline. The caption is the link text. Do not push those videos through `shot`'s PNG-only pusher.

Do not use `raw.githubusercontent.com` URLs. They break on private repos.

Do not embed a file from a folder whose name starts with a dot, such as a feature-map image under `.agents/`. Claude's cloud GitHub access saves those addresses as code, so the page shows text. Upload a copy to `pr-screenshots` and embed that.

Do not use a Cursor/artifact URL or an `/opt/cursor/artifacts/` path as the `![](...)` image src. GitHub's camo proxy cannot fetch those, so the inline image breaks. They are fine as the `[Cursor]` (or other host) fallback href.

## Captions

GitHub does not display `![alt](…)` as visible copy. Every screenshot in the PR description needs a **plain-text line directly above the image** that states **what it is of** (the screen, route, state, role, theme, or flow) and **what the reviewer should check** (the change, fix, or verification signal). Keep it **one short line**, not a paragraph. Repeat the same words as the image alt. Keep `[Cursor](…) · [GitHub](…)` (or `[GitHub](…)` only) on the line under the image.

```markdown
Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.

![Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[Cursor](<artifact-url>) · [GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

One screenshot per title. Do not put screenshots in a table or two on one line: there is no room for a title and a link each.

The [screenshots guard](../../../recipes/pr-screenshots-guard/RECIPE.md) checks this layout in CI. After saving the description, [read it back](../SKILL.md#read-the-saved-description-back) and confirm the images show.

## Address bar

Web-app / local-build shots must include the **real browser chrome** with the address bar visible: `http://localhost:<port>/...` and the current route. Reviewers use that to confirm the shot is a running local build, not a static design mock, and to see which URL is on screen. A cropped viewport-only capture fails this.

Capture the browser window (OS screenshot, headed browser, browser-tool window capture). Headless Playwright has no native chrome — do not ship `page.screenshot()` of the viewport as PR evidence. Switch to headed and capture the real window, or frame a shot that already shows the real address bar. Prefer real browser chrome. Do not draw or overlay a fake bar.

## Do not

- Use a Cursor/artifact URL or `/opt/cursor/artifacts/` path as the `![](...)` image src.
- Crop a web-app shot to the viewport only, or draw a fake address bar.
- Write a paragraph caption, omit what the shot is of / what to check, or omit the visible plain-text line above the image (alt text alone does not show on GitHub).
- Commit ephemeral PR shots onto the PR branch.
- Merge `pr-screenshots` into `main`, open a PR from it, or `git checkout pr-screenshots` in the PR worktree.
- Use `raw.githubusercontent.com` URLs.
- Spawn a computerUse subagent, or draw a fake address bar.

## Upload (stay on the PR branch)

If the app has `yarn shot` (or `npm run shot`) from its installed `shot` skill (`.agents/skills/shot`), use that. It captures the headed window (address bar included), pushes with git plumbing, and prints this markdown. If `shot` is not installed yet, follow [grok-cloud-agent-toolkit](../../../recipes/grok-cloud-agent-toolkit/RECIPE.md) first.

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

## Layout shift, responsive stills, and interaction lag

When `/visual-qa` fixed a layout shift, `## Evidence` also lists what changed and why (one line per fix) and links a before video and an after video in that same folder. GitHub will not play them inline. Link the file; do not inline it.

Responsive fixes are stills from the app's installed `shot` (`yarn shot`, `.agents/skills/shot`), before and after. If `shot` is not installed yet, follow [grok-cloud-agent-toolkit](../../../recipes/grok-cloud-agent-toolkit/RECIPE.md) first.

Interaction lag stays in `## Before vs After` from `/web-perf-investigate`. Omit that section when the harness did not run. Table shape: [pr-body.md](../../web-perf-investigate/references/examples/pr-body.md).
