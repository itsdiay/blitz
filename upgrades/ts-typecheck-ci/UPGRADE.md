# Upgrade: TypeScript typecheck & CI build speed

Tiered playbook for speeding up TypeScript typechecks and CI builds in a pnpm/Yarn + Turborepo monorepo. Start at Tier 1 and stop once CI is fast enough — do not take on preview-compiler or workflow-split complexity you do not need.

## 0. Measure first

Never guess where CI time goes. Pull real step timings from the most recent CI run:

```bash
gh run list --workflow=ci.yml --limit 5
gh run view <run-id> --json jobs --jq '.jobs[] | {name, startedAt, completedAt, steps: [.steps[] | {name, conclusion, startedAt, completedAt}]}'
gh run view --job=<job-id> --log | grep -E '(Tasks:|Cached:|  Time:|Test Files|Duration|built in)'
```

Record a local cold baseline before editing:

```bash
time pnpm exec turbo run typecheck --force
```

---

## Tier 1: Deduplicate passes & cache Turborepo (safe everywhere)

These fixes have zero preview dependencies and belong in every Turborepo monorepo.

1. **Stop typechecking `packages/*` twice.** If every library package's `build` runs `tsc -p tsconfig.json` (which already full-typechecks while emitting `dist/`) and `turbo.json` gives `typecheck` `"dependsOn": ["^build"]`, then `turbo run typecheck` runs `tsc` **twice** per library package.
   - Change root `package.json`:
     ```json
     "typecheck": "turbo run build --filter=./packages/* && turbo run typecheck --filter=./apps/*"
     ```
   - Keep each `packages/*/package.json` `"typecheck"` script so single-package `pnpm --filter <pkg> typecheck` continues to work.
2. **Stop running `tsc --noEmit` inside Vite `build`.** For Vite web apps, change:
   ```json
   "build": "vite build"
   ```
   Typechecking stays in the dedicated `typecheck` Turbo task.
3. **Run CI app builds through Turbo (not raw `pnpm --filter`).** Replace separate `pnpm --filter @<scope>/api... build` and `pnpm --filter @<scope>/web... build` steps with:
   ```yaml
   - name: Build apps
     env:
       VITE_API_URL: ""
     run: pnpm exec turbo run build --filter=@<scope>/api... --filter=@<scope>/web...
   ```
   Upstream `packages/*` become instant cache hits instead of rebuilding a third time.
4. **Key build-time env vars and DB passthrough in `turbo.json`.**
   ```json
   {
     "$schema": "https://turbo.build/schema.json",
     "tasks": {
       "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
       "@<scope>/web#build": {
         "dependsOn": ["^build"],
         "env": ["VITE_API_URL"],
         "outputs": ["dist/**"]
       },
       "typecheck": { "dependsOn": ["^build"] },
       "test": { "dependsOn": ["^build"], "passThroughEnv": ["DATABASE_URL"] }
     }
   }
   ```
   List every `VITE_*` var consumed at build time in `@<scope>/web#build.env` so Vite bundles are never served with stale env values from cache.
5. **Cache `.turbo/cache` in GitHub Actions.** Add right after `pnpm install --frozen-lockfile`:
   ```yaml
   - name: Cache Turborepo
     uses: actions/cache@v4
     with:
       path: .turbo/cache
       key: ${{ runner.os }}-turbo-${{ github.sha }}
       restore-keys: |
         ${{ runner.os }}-turbo-
   ```

---

## Tier 2: Adopt `tsgo` (`@typescript/native-preview`) (opt-in compiler upgrade)

Typical gain: **3–5× faster** cold typechecks and package builds. Because `@typescript/native-preview` is a `7.0.0-dev.*` preview until TypeScript 7 GA, verify compatibility on the real repo before shipping.

1. **Install as a root devDependency** (pin exact version; keep `typescript` installed for editor tooling and peer deps):
   ```bash
   pnpm add -D -w @typescript/native-preview
   ```
2. **Check binary linking for Alpine Dockerfiles.** If any Dockerfile uses `node:*-alpine` (musl), verify the Linux ELF binary is statically linked before putting `tsgo` in `build` scripts:
   ```bash
   ELF=$(find node_modules/.pnpm -path '*native-preview-linux-x64*' -name tsgo -type f | head -n 1)
   file "$ELF"
   ```
   - `statically linked` → safe for both `build` and `typecheck` in Alpine and Debian containers.
   - Dynamically linked against glibc → keep `build` scripts on `tsc` (so Alpine Docker builds never break) and use `tsgo` for `typecheck` only.
3. **Switch workspace scripts from `tsc` to `tsgo`.** Update `build` (if static) and `typecheck` in `packages/*/package.json` and `apps/*/package.json`. Leave `apps/web` `build` as `"vite build"`.
4. **Benchmark and verify parity.**
   - Cold: `time (pnpm exec turbo run build --filter=./packages/* --force && pnpm exec turbo run typecheck --filter=./apps/* --only --force)`
   - Warm: `time pnpm typecheck`
   - Full check: `pnpm verify` plus app builds (confirm zero type errors, passing tests with `tsgo`-emitted `dist/`, and clean Vite bundle).
5. **Commit the updated lockfile** (`pnpm-lock.yaml` / `yarn.lock`) so CI and Docker `--frozen-lockfile` installs succeed.

---

## Tier 3: Structural upgrades (when still slow)

Reach for these once Tiers 1–2 are in place and CI or local runs are still bottlenecked:

1. **TypeScript Project References (`composite: true` + `tsc -b`).** A root solution `tsconfig.json` lets one process parse shared `node_modules` once and emit `.tsbuildinfo` incremental caches instead of spawning separate processes per workspace.
2. **Split monolithic `ts-verify` into parallel CI jobs.** Run Postgres-free `lint + typecheck + build` in parallel with `test` (which owns the Postgres service container). If branch protection expects one required check name, keep a lightweight aggregator job (`needs: [...]`) with that exact check name.

---

## How to verify it works

- [ ] Cold and warm `pnpm typecheck` timings recorded before and after.
- [ ] `pnpm verify` passes (lint, boundaries, typecheck, unit tests, script guards).
- [ ] CI Turbo app build step hits cache on upstream `packages/*`.
- [ ] `actions/cache@v4` saves `.turbo/cache` in CI post-job.
- [ ] If using `tsgo`: lockfile committed, `typescript` retained, and Alpine Docker compatibility checked with `file`.
- [ ] All PR CI checks pass and before/after timings are noted in the PR summary.

## How to undo it

- **Revert `tsgo`:** change `tsgo` back to `tsc` in workspace `package.json` scripts, remove `@typescript/native-preview` from root `devDependencies`, reinstall, and commit the lockfile.
- **Revert Turbo dedup / CI cache:** revert the root `package.json`, `turbo.json`, `apps/web/package.json`, and `.github/workflows/ci.yml` edits.
