---
name: verify
description: Run the local Checks stand-in (typecheck, lint, test, build, PR-body/migration gates). Use before opening a PR or for yarn verify / yarn verify:changed.
---

# Verify

If GitHub Actions is unavailable, do not poll `gh pr checks`. Run the local command and paste the result in the PR.

## Commands

```bash
{{verifyCommand}}
{{verifyChangedCommand}}
{{verifyCommand}} --body-file /tmp/pr.md --base origin/main
```

Scripts live in this skill folder. `package.json` aliases call them.

`--body-file` lints `## Database changes` when the diff touches: {{schemaPaths}}. Other PRs omit that section.

## Do not

- Connect to hosted Postgres from these checks.
- Treat a skipped GitHub required check as a signal to wait.
