---
trigger: always_on
alwaysApply: true
---

# Local development

Use pnpm, pinned by `packageManager` in `package.json`, and the Node.js version in `.nvmrc`. Enable pnpm with `corepack enable pnpm`. Commit `pnpm-lock.yaml` when dependencies change.

- Install: `pnpm install --frozen-lockfile`
- Check: `pnpm run verify`
- Build the macOS app: `bash scripts/build-macos.sh`
- Start the app: `<start command>`

<ports, environment variable names, and macOS permissions>
