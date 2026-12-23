# Upgrades

The **Upgrade Book** holds opt-in runbooks for improving or migrating **existing** repository, build, compiler, caching, and CI infrastructure.

It is the sibling of [recipes/](../recipes/README.md):

- **Recipes** stand a system up once from scratch (`recipes/<name>/RECIPE.md`).
- **Upgrades** take an existing repo and measurably improve or migrate one layer (`upgrades/<name>/UPGRADE.md`).

Each upgrade lives at `upgrades/<name>/UPGRADE.md`. Keep it tiered from safest universal wins to opt-in structural or preview migrations, with **measure first**, **verify**, and **undo** sections.

## How to use an upgrade

1. Measure the current baseline first (real CI logs or local cold/warm timings).
2. Open `upgrades/<name>/UPGRADE.md` and pick the lowest tier that clears the bottleneck.
3. Check blast radius (Dockerfiles, Alpine compatibility, branch-protection check names, lockfiles, peer deps).
4. Verify end-to-end and record before/after timings in the PR.

When someone asks to speed up CI, typechecks, builds, or migrate build/infra tooling in an existing repo, read [skills/upgrades/SKILL.md](../skills/upgrades/SKILL.md), then this index, then the matching upgrade.

## Index

| Upgrade | What it improves |
| --- | --- |
| [`ts-typecheck-ci`](ts-typecheck-ci/UPGRADE.md) | TypeScript monorepo typecheck & CI build speed: deduplicated `tsc`/build passes, `.turbo/cache`, opt-in `tsgo` (`@typescript/native-preview`), Project References, and parallel CI jobs |
