---
name: feature-map
description: >-
  Build or update a Poteto-style Feature Map of the app in the current
  workspace: learn how that repo runs, start it, explore every page and
  control, review the code, write the map with screenshots. Use for
  /feature-map, /feature-map <scope>, cataloging features, or keeping the
  map current.
---

# Feature map

A Feature Map is a searchable markdown inventory of every user-facing feature in the **app you are working in**: what it does, how a user gets there, how to drive it, and a screenshot of each named state.

This skill ships in Blitz. It does **not** map Blitz. Blitz is the plugin. The map belongs in the target app repo, default:

`.agents/skills/feature-map/references/features/`

If that repo already keeps a map next to a verify skill (or another existing path), update that map instead of starting a second one. Never write a Feature Map into this plugin repo.

## Modes

- **Full.** `/feature-map` with no argument. Catalog every reachable feature. Recapture screenshots. Update every feature file. Rebuild README links. Remove files and screenshots whose features no longer exist.
- **Scoped.** `/feature-map <scope>` where `<scope>` is a feature, area, route, or path. Update only that part of the map and its screenshots. Rebuild README links so they still resolve. Leave every other feature file and screenshot alone.

Reruns are idempotent: the same feature id overwrites the same markdown file and `screenshots/<id>/<state>.png`. Do not create `foo-2.md`.

## Order

1. **Start from local-dev.** If `.agents/rules/local-dev.md` exists, follow it (path: [repo-rules](../../rules/repo-rules.mdc)). If it is missing, follow `/setup-local-dev` first, then continue. Do not add a start script, preview server, or driver CLI.
2. **Start it.** Use the commands in `local-dev.md`. Cloud agent: tmux. Desktop: the user's terminal when the long-running-dev-servers rule applies. One listener per port. Wait until the UI is actually usable. If auth or secrets are missing, skip those surfaces in the map and say why. Never commit `.env` values.
3. **Explore.** Drive every page, route, and reachable button, tab, link, and menu the way a user would (browser tools, Playwright already in the repo, or the repo's own verify skill). Skip logout, delete, deploy, and anything that needs unpaid external APIs or secrets. Review routes, components, and handlers in source so nothing reachable is missed. Do not invent behavior you did not see.
4. **Write the map** at `.agents/skills/feature-map/references/features/` (or the existing map path). README is the index. One file per feature area. Screenshots next to the map: `screenshots/<feature-id>/<state>.png`. Default state is `default.png`. These are living map docs, committed with the code on the PR branch. Ephemeral PR before/after shots do not go here — they go on the orphan `pr-screenshots` branch (`/pull-request`). Full mode deletes map files and screenshot dirs whose features are gone. Scoped mode does not.
5. **Install the check.** In every mode, look for `scripts/check-pr-maps.mjs`, or another CI job that already checks this map. If there is none, follow [recipes/pr-maps-guard](../../recipes/pr-maps-guard/RECIPE.md) in this same PR. It is part of this skill, so do it without being asked, and do not design another workflow. If the script exists but `feature.globs` is empty, fill it and the workflow `paths:`. When a new folder of screens appears, add it to both. Then run `node scripts/check-pr-maps.mjs` and fix what it names.
6. **Report.** List areas mapped, screenshots taken, the check result, and every skip with the blocker. If the current workspace is this plugin (no product app), stop: do not create a map here.
7. **PR body.** When this PR changes feature-map files, `/pull-request` adds a `## Feature map` section: one or two sentences on what changed, plus a markdown link to every changed map file on the PR branch. If the map was not changed, that section is omitted entirely. If screens changed but nothing the map says or shows did, write `Feature map not needed: <why>` instead, with the real reason.

## README index

The README is the map. It has baseline preconditions, proof and skip reporting, a full-sweep note, grouped links (one section per area), multi-surface journeys, and the entry contract below. Keep skip notes honest. Do not claim a skipped path was verified by a different path.

## Entry contract

Every feature file uses these H2s, in this order:

1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with <harness>` — name the target repo's actual harness (Playwright, a `verify-*` skill, browser tools). If it has none, use `Driving it` and write the URLs and clicks you used.
4. `Screenshots`
5. `Gotchas`

## Proof and skips

- A screenshot of the idle screen is not proof of a mutation. Capture the trigger and the end state.
- Unreachable path: name it, say whether auth, OS, entitlement, missing secrets, or the driver blocks it, and cover the closest real path. Write that in `Gotchas` and in the README skip notes.
- Dynamic routes (`:id`) wait for a concrete fixture.
- Do not mock past a production boundary just to fill a screenshot.
