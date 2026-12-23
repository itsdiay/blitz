---
name: upgrades
description: >-
  Find and follow an opt-in upgrade recipe to improve or migrate existing
  repo, build, compiler, caching, or CI infrastructure (e.g. speeding up
  typechecks, CI builds, test runs, or adopting tsgo / Project References /
  parallel CI jobs). Not for from-scratch setups (use recipes) and not for
  runtime UI click-lag (use web-perf-investigate).
---

# Upgrades

An **upgrade** improves or migrates existing repository, build, or CI infrastructure. It is the sibling of [recipes](../recipes/SKILL.md) (which covers one-time from-scratch setups).

1. **Measure first.** Pull real CI step timings (`gh run view --log`) or record local cold and warm baselines before changing anything. Never guess where time goes.
2. **Open the Upgrade Book.** Read [upgrades/README.md](../../upgrades/README.md) and open the matching `upgrades/<name>/UPGRADE.md`.
3. **Check blast radius.** Confirm Dockerfile base images (e.g. Alpine static linking for native binaries), branch-protection required check names, lockfile updates, and peer dependencies before editing.
4. **Verify and report before/after.** Run the repo's full verification (`pnpm verify` / `yarn verify`) and relevant builds, then put a before/after timing table in the PR description.

Do not force preview compilers or infra changes onto every repo blindly. Follow the matching upgrade guide and report tradeoffs clearly.
