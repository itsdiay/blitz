---
name: shot
description: >-
  Install a headed-browser screenshot command that shows the real localhost
  address bar, pushes PNGs to an orphan pr-screenshots branch, and prints
  PR markdown. Part of grok-cloud-agent-toolkit. Use for PR screenshots,
  or instead of computerUse / composited address bars.
---

# Shot

This is the screenshot step of [grok-cloud-agent-toolkit](../RECIPE.md). It is not a loaded Blitz skill.

Install `shot` into the **app you are working in**. Do not copy this `SKILL.md` into the app. The copy agents run lives at `.cursor/skills/shot/` in that app.

PR-body screenshots must include the **real browser chrome address bar** showing the local origin. Do not crop it. Do not composite a fake bar. Do not use headless Playwright `page.screenshot()` for PR embeds. Do not spawn a computerUse subagent for this.

## Order

1. **Stop if this is Blitz.**
2. **Install.** Needs [seed-login](../seed-login/SKILL.md) (or `--mock-api`) for auth and [cloud-agent-env](../cloud-agent-env/SKILL.md) for `scrot` / headed Chromium.

   ```bash
   node ../agent-efficiency/scripts/install.mjs --root <app-repo> --yes --skills shot
   ```

   Run from this skill folder.

3. **Using**

   ```bash
   yarn shot --pr 12 --name settings --url /settings --as admin --theme light,dark --mobile --caption "Settings save: green toast. Check localhost and the route."
   ```

   What it does: log in via the seed helper (or `--mock-api`), open headed Chromium on `DISPLAY=:1`, capture the **window** with `scrot -u`, write PNGs to `/opt/cursor/artifacts/`, push to `pr-screenshots` at `pr-<n>/` with git plumbing (no worktree), print embed markdown (visible label, then `blob/...?raw=true`, then `[Cursor] · [GitHub]` when a cloud artifact id exists).

4. **Captions** are one visible plain-text line above the image (GitHub does not display alt text): what it is of, and what to look out for. `[Cursor] · [GitHub]` stay under the image. Same contract as the pull-request skill's [visual evidence](../../../skills/pull-request/references/visual-evidence.md).
5. **Report** files written and whether push was skipped (`--no-push`).

## Do not

- Fake the address bar.
- Commit screenshots onto the PR branch.
- `git checkout pr-screenshots` in the PR worktree.
- Use `raw.githubusercontent.com` URLs.
