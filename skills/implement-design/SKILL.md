---
name: implement-design
description: >-
  Implement a design handoff section folder into the existing React app with
  pixel fidelity. Use when the user points at `.design/handoff/updates/`, a ledger
  README, a section subfolder (prompt.md, changes.md, boards/, shots.json), a
  .dc.html board, or asks to build or match a designed screen — not only when
  they say pixel, to the tee, or match design.
---

# Implement a design

A design handoff is a visual spec. Port it into the existing React app. Do not ship the HTML as the product UI.

**Default fidelity:** pixel-accurate unless the user explicitly lowers the bar. Do not ask whether fidelity applies, and do not wait on the user to say "pixel" or "match design". State the assumption in the PR (`design fidelity: pixel`).

**Authority:** `.design/handoff/updates/README.md` on `main` is the working contract. Read it first. When that README and this skill disagree, follow the README.

**Handoff not set up yet?** In-repo handoff folder, the Claude design-sync plugin, repo write access for sync PRs, and this agent-side skill/rule are one recipe: [recipes/grok-claude-design-handoff/RECIPE.md](../../recipes/grok-claude-design-handoff/RECIPE.md). This skill is the developer-side consumer of that flow.

## Three phases

1. **Build from source.** Read the update's `boards/` export — `.dc.html` boards, every dc-imported component, `support.js`, CSS/tokens, and `_blob/<id>` assets. Port the real structure, CSS values and tokens, every animation and transition, and the exact icons from those files. Never invent layout, motion, or icons by eyeballing a bitmap. `previews/` PNGs are for checking only.
2. **Evaluate with screenshots.** Drive in-app captures from `shots.json` (route, role, theme, viewport, fixtures, steps, capture target). Compare each capture with the [checklist compare method](references/checklist.md#compare-method-required-before-matches): same viewport and theme, stitch design left / build right, inspect the stitch **at full size** (never a thumbnail), run the control-by-control audit, and sample primary CTA / accent fills (left, centre, right on gradients) with [scripts/fidelity-compare.py](scripts/fidelity-compare.py). Fix gaps; re-shoot and re-compare until the coverage row is `matches` (or `differs: <what>` / `not checked`, and mark the ledger `◐ Partly done` with a Dev note). Comparison composites are a working tool for this run — **do not** put them in the PR body.

3. **Play the animations.** If the folder has a `motion.json`, add the app's check file and run `pnpm motion:check <folder>` until it passes. See [references/motion.md](references/motion.md). A script does the comparing, so do not film or review animations yourself.

Before marking an update done, complete the source / motion / icons / compare-method / control-audit steps in [references/checklist.md](references/checklist.md).

## Handoff layout

Live handoffs live in the app repo:

```text
.design/handoff/updates/
├── README.md                          # instructions + ledger (read first, on main)
└── YYYY-MM-DD-NN-<section-slug>/      # one folder per app section in a sync
    ├── prompt.md
    ├── changes.md                     # Id | Sync | Change | Pages | Boards | …
    ├── backend.md                     # optional; only in the sync's first folder
    ├── shots.json
    ├── fixtures.json                  # synthetic sample data only
    ├── motion.json                    # optional; what moves, recorded from the design
    ├── previews/<Board>.png
    └── boards/                        # source of truth for the port
        ├── *.dc.html
        ├── support.js
        ├── (dc-imported components)
        └── _blob/<id>/                # assets
```

Each handoff is a numbered **sync** (`Sync <D Mon> #<n>`). Design batches feedback into one sync and creates **one folder per app section** (slug = section only, e.g. `admin-evals`), never per feature, message, or board. Delivery is one commit per sync (sync tag in the subject, ledger edit in that commit) on a branch `design/sync-<d>-<mon>-<n>` and a docs-only PR touching only `.design/handoff/updates/` (CI should skip `.design/**`). **Build only from `main` after that sync PR merges.** Folders from the same sync never cover the same pages, so they can be built in parallel. Design revises a folder in place only while its sync PR is still unmerged (another commit on that same branch, new sync tag on the row). After the PR is merged, the next sync is a new folder with "Replaces:", unless the user explicitly asked design to update that merged batch. Design never revises a folder once Status is 🟡, ◐, or ✅.

If a former Drive (or other shared-storage) handoff folder exists, treat it as a **read-only archive** for older ledger rows that still link there. Do not write to it. Prefer the in-repo dated section-folder layout above for new work.

### Ledger (`README.md`)

The top of `README.md` holds working instructions. Below that, a ledger of every design section folder:

| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
| --- | --- | --- | --- | --- | --- | --- | --- |

**Status values:**

| Mark | Meaning |
| --- | --- |
| ❔ | Not checked |
| ⬜ | To do |
| 🟡 | In progress |
| ◐ | Partly done |
| ✅ | Done |
| ⏭ | Superseded |

**Design notes** start with the sync tag and change ids (C1…), then dependency lines: `Depends on`, and `Replaces` / `Changed by <id>` when a folder supersedes another. A revise-in-place adds a new sync tag (and new change ids) to the same row. That happens on an unmerged sync PR, or on a merged batch only when the user explicitly asked design to update it.

**Ownership:** development owns Status, Done, Commit / PR, and Dev notes. Design appends rows and edits Update, What, Canvas, and Design notes; it may set ⏭ Superseded on ⬜ / ❔ rows. Status edits ride in the build PR; 🟡 may go in that PR or straight to `main`. Each row is one line — on conflict, rebase on `main` and keep both sides' cells.

On a normal sync, leave the instructions above the ledger alone. When the handoff layout or workflow changes, design may edit "How updates arrive", "Folder layout", "Status marks", and "Updating the ledger" in the sync PR, say so in the PR body, and ask the user to update this skill. Do not rewrite those sections yourself unless the user asks. Edit `README.md` in git only.

Any agent with the repo can read the ledger and the folders. Orchestrating agents do not need Drive access.

### Update folder files

**`prompt.md`** — header fields: Update, Sync, Section, Canvas, Changes, Backend, Depends on, Replaces. Body: What changed (by change id), Spec **by page/tab** with change tags, Do checklist, Removed screens, Screens table, Test IDs, Not decided yet.

**`changes.md`** — table of changes in the folder: Id | Sync | Change | Pages | Boards | Depends on / Replaces. Ids run C1, C2…; revise-in-place continues numbering.

**`backend.md`** — shared backend/data work for the sync, written once in the sync's first folder (alphabetical by slug). Other folders link to it from the prompt header. Build that work once; do not re-implement it per folder.

**`shots.json`** — array of shot specs. Each entry may include: `board`, `preview`, `route`, `role`, `theme`, `viewport`, `flags`, `fixture`, `steps` (click / fill / waitfor by `data-testid`), `capture` (`page` | `modal` | `element:<testid>`), and optional `forcedBy` fixture. Implement and screenshot **only** the screens this file lists. Reuse the boards' `data-testid` values.

**`fixtures.json`** — synthetic sample data keyed by id. Use these fixtures only; never invent production-like personal data.

**`motion.json`** — each animated sequence, with the order and timing a script measured from the design. Port the motion from the source, then prove it with `pnpm motion:check`. Never edit the recording.

**`previews/`** — reference PNGs for side-by-side checking. Not a build source.

**`boards/`** — the build source: changed `.dc.html` boards, every dc-imported component, `support.js`, and `_blob/<id>` assets.

## Developer workflow

### 1. First run only — triage ❔ rows

For every ledger row still marked ❔ Not checked:

1. Read that row's **Design notes** first (sync tag, change ids, Depends on, Replaces / Changed by).
2. Check the code against those notes.
3. Set Status to ✅ Done, ◐ Partly done, ⬜ To do, or ⏭ Superseded, with a short **Dev note**.
4. Report a triage summary before building anything.

Save `README.md` as soon as each status changes (see [Ledger edits](#ledger-edits)).

### 2. Build all actionable ⬜ folders (parallel processes, one PR per update)

1. Collect all actionable `⬜ To do` rows on `main` (skip rows explicitly marked deferred or won't-do in Dev notes), unless the user asked for one specific folder. Group them into dependency waves by `Depends on` (and shared `backend.md` when not split into independent per-section blocks).
2. When more than one `⬜ To do` folder is unblocked in a wave, **spin off parallel subagents / processes** (`invoke_subagent` or background agent workers, each in an isolated git worktree and feature branch) rather than building one folder at a time and stopping. When a wave finishes, immediately launch the next newly-unblocked wave (branching from `origin/main` if merged, or stacking onto the dependency's branch if still open) until zero actionable `⬜ To do` rows remain.
3. **One PR per update (`YYYY-MM-DD-NN-<section-slug>`):** each worker builds exactly one update folder and opens one dedicated PR — never bundle multiple ledger updates into a single PR.
4. **Pull `main`** right before each worker starts. After a sync PR merges, design does not revise that folder again unless the user explicitly asked for the update to land in that merged batch, and only while the row is not 🟡, ◐, or ✅. Set Status to `🟡 In progress` on **only** that worker's single row in `README.md` (in the build PR, or straight to `main` when branch rules allow; on conflict, rebase and keep both sides' row cells). Do this before building so an explicit revise cannot land under you.
5. Read `prompt.md`, `changes.md`, and `boards/`. If Design notes or `changes.md` show a newer sync tag than you expected, re-read `changes.md` and `prompt.md` for the added rows, then continue. Build from `boards/` (structure, CSS, tokens, animations/transitions, exact icons). If the prompt links a `backend.md`, do that shared work **once** per sync (independent per-folder sections in each PR, or in the owning folder's wave-1 PR with sibling folders stacked on it). Follow [Order](#order).
6. Capture in-app screenshots driven by `shots.json` into an update-scoped `pr-screenshots` prefix (`pr-<update-id>/...`, fetching + rebasing/retrying if a sibling worker pushed concurrently); run the compare method against `previews/` (full-size stitch, control audit, colour samples); fix until each row is `matches` (never `paired`).
7. Set `✅ Done` or `◐ Partly done` with the date, Commit / PR link, and Dev notes on that single row; save the ledger in the update's PR.

### 3. Ledger edits

In `README.md`, edit **only** Status, Done, Commit / PR, and Dev notes. Never edit section folders. Never reorder or delete ledger rows. Do not rewrite the instructions above the ledger yourself. Design may update those sections in a sync PR when the layout or workflow changes (called out in that PR); follow that text, and update this skill when the user passes on design's note. Save `README.md` as soon as a status changes. Keep the other side's formatting. Edit in git; do not use a Drive upload / files-to-delete write path.

### 4. Sample data

Use synthetic sample data from `fixtures.json` only.

## Stack

Implement in React and TypeScript (`.tsx` / `.ts` only). Do not add a new application `.js`, `.jsx`, or standalone `.html` file as the product UI.

If the repo already has a web app, implement inside it. Use its routing, providers, styling, and components. Do not drop a static file next to a server.

If the repo has no web app, scaffold Next.js with React and TypeScript. Do not serve the raw design HTML from `GET /` or `express.static`.

## Coverage and compare

Do this for the update being built and keep it updated until the PR ships. Background agents cannot ask mid-flight — missing `shots.json` entries stay explicit in the coverage table, not omitted.

Design previews and side-by-side pairs are **development-only**. Use them in this run to evaluate. **Do not** attach previews, handoff captures, or side-by-side comparison images to the PR.

1. **Scope from `shots.json`.** One coverage row per shot entry (see [references/checklist.md](references/checklist.md)). Columns: id, board / screen / state, route or trigger, status (`matches` | `differs: <what>` | `not checked`). Never `paired`.
2. **Inventory source artifacts.** From `boards/`, list components/regions, `@keyframes` / transitions / motion tokens, and icon assets. Keep these lists next to the coverage table; they feed the checklist verification steps.
3. **Use `previews/` for compare (local only).** Do not regenerate boards as the fidelity target when preview PNGs already ship with the update. Keep working copies in the workspace or `/opt/cursor/artifacts/` — not in the PR.
4. **Capture matching app state.** Drive the app's installed `shot` (`yarn shot`, `.agents/skills/shot`) from each `shots.json` entry (route, role, theme, viewport, fixture, steps, capture). If `shot` is not installed yet, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) first. Seed from `fixtures.json` only. Same viewport and theme as the shot. These app shots are what go in the PR.
5. **Compare method (required before `matches`).** For each shot, render design and build at the same viewport and theme, stitch them side by side (design left, build right) with [scripts/fidelity-compare.py](scripts/fidelity-compare.py), and inspect the stitched PNG **at full size** — never as a thumbnail. Run the control-by-control audit (every button, CTA, pill, tab, link, active/selected state, and accent: primary vs secondary vs ghost, gradient vs solid). Sample each primary CTA and accent fill at the same spot in both images (left, centre, and right for gradients); fail when Δ exceeds `--tolerance` (default 18). Fix, re-shoot, repeat. Mark `differs: <what>` or `not checked` (and the ledger `◐ Partly done`) when a gap remains. Do not put combined or side-by-side images in the PR.
6. **Never claim `matches` without that compare.** Do not self-grade from memory, from checklist boxes alone, or from a thumbnail. A screenshot existing is not `matches`. The compare confirms the port; it does not replace reading `boards/`.

### Hard guards (required on every design PR)

- **Thin-Shell Board Rule:** When a handoff exports a multi-section HTML shell (`source/index.html` and/or `source/templates/*.dc.html`), read the entire file(s) end to end — every section, stylesheet, script, and theme — and port the real DOM structure, CSS, and interactive logic verbatim. Never invent simplified layouts or skip below-the-fold sections.
- **No-Sampling Rule:** Every row marked `matches` in `## Design fidelity` MUST have its own full-size side-by-side stitch inspected in the same run (including below-the-fold sections, light & dark modes, and mobile states). If you did not stitch and inspect a screen at full size, mark it `not checked` — never extrapolate from a sample.
- **Motion Rule:** An update with a `motion.json` is not ✅ or ◐ until `pnpm motion:check <folder>` passes. Animations are never `not checked`. If the repo has no such script yet, set it up in the same PR ([references/motion.md](references/motion.md#set-up-an-app-repo-once)).
- **No Dummy Data in Product Code Rule:** Product code under `src/` must use real auth and real backend APIs (with honest loading/empty/error states). Keep synthetic fixtures strictly inside `fixtures.json` / `scripts/shot-fixtures.json` passed to `shot --mock-api` during screenshot capture.
- **Private-Repo Screenshot URL Guard:** Never emit `raw.githubusercontent.com` URLs in PR bodies or screenshot tools (they break on private repositories). Always embed `https://github.com/<owner>/<repo>/blob/pr-screenshots/<path>?raw=true` with a visible plain-text label above the image and `[GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<path>)` underneath.
- **Zero Undefined CSS Tokens Rule:** Run `node <skill>/scripts/check-css-tokens.mjs --tokens <tokens.css> --src <src>` (and wire it into the repo's `verify` / `lint` script) so undefined `var(--...)` references fail CI immediately instead of silently degrading to inherited or broken colors.
- **Interactive, Empty, & Viewport-Pinning Rule:** Pre-seeded `shots.json` fixtures alone are not sufficient for conversational, streaming, or multi-state surfaces. Also verify transient/interactive states (empty/initial state before primary cards exist, loading/streaming/progress state ordered below user input, clean error state without raw JSON dumps, and reload/hydration without clobbering optimistic user content), fixed-viewport inner scroll (`100vh`/`100dvh` so pinned composers/footers stay visible above mobile bottom bars, and full-height side rails beside headers when designed), `:focus:not(:focus-visible)` ring hygiene, and non-wrapping mobile CTAs (`white-space: nowrap`).
- **Repo-Local Skill Sync Rule:** If the app repo carries a local `.agents/skills/implement-design/SKILL.md`, keep its hard guards aligned with this skill so abbreviated summaries do not silently drop required checks.

Every `shots.json` entry is `matches`, `differs: <what>`, or `not checked`. None may be left out of the table. Do not implement or screenshot screens outside `shots.json` for this update.

## Order

1. **Read the ledger and the folder.** Open `.design/handoff/updates/README.md` on `main`, then this folder's `prompt.md`, `changes.md`, any linked `backend.md`, `shots.json`, `fixtures.json`, and everything under `boards/`. Do not stop after the first 100 lines. Note sync/change ids, fonts, palette hex values, layout regions, motion (keyframes, transitions, durations, easing), interactive states, test ids, and icon files.
2. **Tokens.** Put the design colors, fonts, radii, and gaps into the app token file (`globals.css` or the equivalent). Match the design hex values. Map the design body font to body text and the display font to headings only when the boards do that.
3. **Shell.** Build the React layout from the `boards/` structure before live data: chrome, columns, cards, lists, drawers, and modals, with placeholder copy from the design. Keep region geometry, hairline borders, type scale, and control chrome. Port every animation and transition from the source. Use the exact icons from board assets (SVG paths or `_blob` files), not near-lookalikes. Reuse the boards' `data-testid` values. Do not add pills if the design has none.
4. **Data.** Bind API fields into the designed slots. For local shots, load synthetic sample data from `fixtures.json` only. If the API cannot feed a panel yet, keep that panel in a designed empty or disabled state. Do not delete the panel or move it into a catch-all sidebar.
5. **Check.** Satisfy every item in [references/checklist.md](references/checklist.md): source / motion / icons lists with diffs; compare method (full-size stitch, control audit, colour samples) for every `shots.json` entry; in the PR, cite **implemented-app screenshots only**. Update the ledger Status / Done / Commit / PR / Dev notes.

Backend work may omit UI, or add hidden dev-only hooks. It must not leave a divergent stub as the final UI.

If a designed control cannot be supported by the API, keep the control disabled with honest copy. Do not redesign the page around the missing API. Mark related shots `differs:` / `not checked` and the ledger `◐ Partly done` if the designed state cannot be shown yet.

## PR body

When opening or updating a PR that changed UI screens against a design update, add `## Design fidelity` using the template in [references/checklist.md](references/checklist.md#design-fidelity-pr-body). Omit the section when this PR did not implement or match screens. Include the coverage table (from `shots.json`; status `matches` / `differs: <what>` / `not checked` only — never `paired`), the source / motion / icons verification lists, the control + colour audit, a note that the compare method was run locally against `previews/`, and **only** screenshots of the implemented app (one per `matches` shot, or reuse the same shots under `/pull-request` `## Evidence`). Directly above every screenshot, a visible plain-text line that says what it shows and what to check (GitHub does not display alt text). Keep `[Cursor](…) · [GitHub](…)` under the image. Do not include design boards, preview PNGs, or side-by-side compares in the PR.

## Stacked work

- First change: tokens and the layout shell with mocks from `fixtures.json`. It may sit behind auth or a feature gate. Still run coverage for in-scope shots and verify locally what exists.
- Later changes: bind data into that shell; re-shoot and re-run the compare method locally.
- Do not merge a divergent stub as the final UI and promise to match the design later, unless the user accepted a scheduled layout change.
- **One PR per ledger update (`YYYY-MM-DD-NN-<section-slug>`):** never bundle multiple updates into one PR. When multiple updates are unblocked, spin off parallel subagents in isolated worktrees to open separate PRs in parallel; stack dependent updates onto their `Depends on` branch when upstream PRs are still open (or branch from `origin/main` once merged).
