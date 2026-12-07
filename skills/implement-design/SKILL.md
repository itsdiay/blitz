---
name: implement-design
description: >-
  Implement a design handoff update into the existing React app with pixel
  fidelity. Use when the user points at a shared handoff folder, a ledger
  README, an update subfolder (prompt.md, boards/, shots.json), a .dc.html
  board, or asks to build or match a designed screen — not only when they say
  pixel, to the tee, or match design.
---

# Implement a design

A design handoff is a visual spec. Port it into the existing React app. Do not ship the HTML as the product UI.

**Default fidelity:** pixel-accurate unless the user explicitly lowers the bar. Do not ask whether fidelity applies, and do not wait on the user to say "pixel" or "match design". State the assumption in the PR (`design fidelity: pixel`).

**Authority:** the shared handoff folder's top-level `README.md` is the working contract. Read it first. When that README and this skill disagree, follow the README.

**Handoff not set up yet?** Drive folders, the Claude design-sync plugin, connectors, and this agent-side skill/rule are one recipe: [recipes/grok-claude-design-handoff/RECIPE.md](../../recipes/grok-claude-design-handoff/RECIPE.md). This skill is the developer-side consumer of that flow.

## Two phases

1. **Build from source.** Read the update's `boards/` export — `.dc.html` boards, every dc-imported component, `support.js`, CSS/tokens, and `_blob/<id>` assets. Port the real structure, CSS values and tokens, every animation and transition, and the exact icons from those files. Never invent layout, motion, or icons by eyeballing a bitmap. `previews/` PNGs are for checking only.
2. **Evaluate with screenshots.** Drive in-app captures from `shots.json` (route, role, theme, viewport, fixtures, steps, capture target). Compare each capture **side by side** against the matching file under `previews/`. Fix gaps; re-shoot and re-compare until they match (or mark the ledger row `◐ Partly done` with a Dev note). Comparison pairs are a working tool for this run — **do not** put them in the PR body.

Before marking an update done, complete the source / motion / icons / side-by-side steps in [references/checklist.md](references/checklist.md).

## Handoff layout

A shared handoff folder (for example in Google Drive) holds:

```text
handoff/
├── README.md                          # instructions + ledger (read first)
└── YYYY-MM-DD-NN-<slug>/              # one folder per design update
    ├── prompt.md
    ├── shots.json
    ├── fixtures.json                  # synthetic sample data only
    ├── previews/<Board>.png
    └── boards/                        # source of truth for the port
        ├── *.dc.html
        ├── support.js
        ├── (dc-imported components)
        └── _blob/<id>/                # assets
```

Older projects may still list **legacy** flat files as ledger rows. Treat those rows like any other update: follow the README ledger, then use whatever files that row points at. Prefer the dated subfolder layout above for new work.

### Ledger (`README.md`)

The top of `README.md` holds working instructions. Below that, a ledger of every design update:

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

**Design notes** hold a short summary plus dependency lines: `Depends on`, and `Replaces` / `Changed by <id>` when an update supersedes another.

An orchestrating agent with storage access may own ledger edits while a coding agent without access builds one handed-over update folder. Coordinate so Status / Done / Commit / PR / Dev notes stay accurate.

### Update folder files

**`prompt.md`** — header fields: Title, Update, Canvas, Depends on, Replaces. Body sections: What changed, Spec, Do checklist, Removed screens, Screens table, Test IDs, Not decided yet.

**`shots.json`** — array of shot specs. Each entry may include: `board`, `preview`, `route`, `role`, `theme`, `viewport`, `flags`, `fixture`, `steps` (click / fill / waitfor by `data-testid`), `capture` (`page` | `modal` | `element:<testid>`), and optional `forcedBy` fixture. Implement and screenshot **only** the screens this file lists. Reuse the boards' `data-testid` values.

**`fixtures.json`** — synthetic sample data keyed by id. Use these fixtures only; never invent production-like personal data.

**`previews/`** — reference PNGs for side-by-side checking. Not a build source.

**`boards/`** — the build source: changed `.dc.html` boards, every dc-imported component, `support.js`, and `_blob/<id>` assets.

## Developer workflow

### 1. First run only — triage ❔ rows

For every ledger row still marked ❔ Not checked:

1. Read that row's **Design notes** first (summary, Depends on, Replaces / Changed by).
2. Check the code against those notes.
3. Set Status to ✅ Done, ◐ Partly done, ⬜ To do, or ⏭ Superseded, with a short **Dev note**.
4. Report a triage summary before building anything.

Save `README.md` as soon as each status changes (see [Ledger edits](#ledger-edits)).

### 2. Build the next ⬜ update

1. Take the **oldest** ⬜ To do whose `Depends on` updates are done.
2. Set Status to 🟡 In progress; save the ledger.
3. Build from that update's `prompt.md` and `boards/` source (structure, CSS, tokens, animations/transitions, exact icons). Follow [Order](#order).
4. Capture in-app screenshots driven by `shots.json`; compare each against `previews/`; fix until they match.
5. Set ✅ Done or ◐ Partly done with the date, Commit / PR link, and Dev notes; save the ledger.

### 3. Ledger edits

In `README.md`, edit **only** Status, Done, Commit / PR, and Dev notes. Never edit update folders. Never reorder or delete ledger rows. Save `README.md` as soon as a status changes.

### 4. Storage connectors that cannot overwrite

If the storage connector cannot overwrite files: upload a new `README.md`, move the old one into a `files to delete` folder (do not trash it), then confirm exactly one `README.md` remains at the handoff root.

### 5. Sample data

Use synthetic sample data from `fixtures.json` only.

## Stack

Implement in React and TypeScript (`.tsx` / `.ts` only). Do not add a new application `.js`, `.jsx`, or standalone `.html` file as the product UI.

If the repo already has a web app, implement inside it. Use its routing, providers, styling, and components. Do not drop a static file next to a server.

If the repo has no web app, scaffold Next.js with React and TypeScript. Do not serve the raw design HTML from `GET /` or `express.static`.

## Coverage and compare

Do this for the update being built and keep it updated until the PR ships. Background agents cannot ask mid-flight — missing `shots.json` entries stay explicit in the coverage table, not omitted.

Design previews and side-by-side pairs are **development-only**. Use them in this run to evaluate. **Do not** attach previews, handoff captures, or side-by-side comparison images to the PR.

1. **Scope from `shots.json`.** One coverage row per shot entry (see [references/checklist.md](references/checklist.md)). Columns: id, board / screen / state, route or trigger, status (`verified` | `not done`), reason if not done.
2. **Inventory source artifacts.** From `boards/`, list components/regions, `@keyframes` / transitions / motion tokens, and icon assets. Keep these lists next to the coverage table; they feed the checklist verification steps.
3. **Use `previews/` for compare (local only).** Do not regenerate boards as the fidelity target when preview PNGs already ship with the update. Keep working copies in the workspace or `/opt/cursor/artifacts/` — not in the PR.
4. **Capture matching app state.** Drive `/shot` or `yarn shot` from each `shots.json` entry (route, role, theme, viewport, fixture, steps, capture). Seed from `fixtures.json` only. Same viewport as the shot when practical. These app shots are what go in the PR.
5. **Side-by-side compare (required).** For each shot, view the `previews/` image and the app screenshot together in this run (viewer, canvas, or split panes). Fix visual differences; re-shoot the app; repeat until aligned or mark the ledger `◐ Partly done` / coverage `not done` with a reason. Do not put combined or side-by-side images in the PR.
6. **Never claim a match without that side-by-side compare.** Do not self-grade from memory or from checklist boxes alone. The compare confirms the port; it does not replace reading `boards/`.

Every `shots.json` entry is either **verified** or **not done** with a reason. None may be left out of the table. Do not implement or screenshot screens outside `shots.json` for this update.

## Order

1. **Read the ledger and the update.** Open the handoff `README.md`, then this update's `prompt.md`, `shots.json`, `fixtures.json`, and everything under `boards/`. Do not stop after the first 100 lines. Note fonts, palette hex values, layout regions, motion (keyframes, transitions, durations, easing), interactive states, test ids, and icon files.
2. **Tokens.** Put the design colors, fonts, radii, and gaps into the app token file (`globals.css` or the equivalent). Match the design hex values. Map the design body font to body text and the display font to headings only when the boards do that.
3. **Shell.** Build the React layout from the `boards/` structure before live data: chrome, columns, cards, lists, drawers, and modals, with placeholder copy from the design. Keep region geometry, hairline borders, type scale, and control chrome. Port every animation and transition from the source. Use the exact icons from board assets (SVG paths or `_blob` files), not near-lookalikes. Reuse the boards' `data-testid` values. Do not add pills if the design has none.
4. **Data.** Bind API fields into the designed slots. For local shots, load synthetic sample data from `fixtures.json` only. If the API cannot feed a panel yet, keep that panel in a designed empty or disabled state. Do not delete the panel or move it into a catch-all sidebar.
5. **Check.** Satisfy every item in [references/checklist.md](references/checklist.md): source / motion / icons lists with diffs; required side-by-side compare for every `shots.json` entry; in the PR, cite **implemented-app screenshots only**. Update the ledger Status / Done / Commit / PR / Dev notes.

Backend work may omit UI, or add hidden dev-only hooks. It must not leave a divergent stub as the final UI.

If a designed control cannot be supported by the API, keep the control disabled with honest copy. Do not redesign the page around the missing API. Mark related shots `not done` / ledger `◐ Partly done` if the designed state cannot be shown yet.

## PR body

When opening or updating a PR that changed UI screens against a design update, add `## Design fidelity` using the template in [references/checklist.md](references/checklist.md#design-fidelity-pr-body). Omit the section when this PR did not implement or match screens. Include the coverage table (from `shots.json`), the source / motion / icons verification lists, a note that side-by-side compare was done locally against `previews/`, and **only** screenshots of the implemented app (one per verified shot, or reuse the same shots under `/pull-request` `## Evidence`). Each screenshot gets a **one-line caption**. Do not include design boards, preview PNGs, or side-by-side compares in the PR.

## Stacked work

- First change: tokens and the layout shell with mocks from `fixtures.json`. It may sit behind auth or a feature gate. Still run coverage for in-scope shots and verify locally what exists.
- Later changes: bind data into that shell; re-shoot and re-compare side by side locally.
- Do not merge a divergent stub as the final UI and promise to match the design later, unless the user accepted a scheduled layout change.
- Prefer one ledger update (one dated folder) per PR when Depends on allows it.
