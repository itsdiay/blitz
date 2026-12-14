---
name: shot
description: Capture a real headed-browser screenshot of the local app with the address bar showing localhost, push it to the orphan pr-screenshots branch, and print PR markdown.
---

# Shot

PR-body screenshots must include the **real browser chrome address bar** showing `{{webOrigin}}`. Do not crop it. Do not composite a fake bar. Do not use headless Playwright page screenshots for PR embeds. Do not spawn a computerUse subagent for this.

## Command

```bash
{{shotCommand}} --pr 12 --name settings --url /settings --as admin --theme light,dark --mobile --caption "Settings save: green toast. Check the address bar and the route."
```

Logs in with the seed-login helper (`--as admin|member|viewer`) or stubs routes from `--mock-api fixtures.json`. Captures the **window** with `scrot -u`. Pushes to `pr-screenshots` at `pr-<n>/` with git plumbing. Prints embed markdown with a visible plain-text label above the image (GitHub does not display alt text) and `[Cursor] · [GitHub]` under it.

`--no-push` skips the orphan-branch update. `--bc` sets the Cursor artifact id (otherwise `CURSOR_CLOUD_BC_ID`).
