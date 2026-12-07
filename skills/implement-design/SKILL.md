---
name: implement-design
description: >-
  Implement any design spec, Claude Design handoff, board, or .dc.html export
  into the existing React app with pixel fidelity. Use when the user attaches
  a design file, references a handoff folder or zip, shares design screenshots
  or boards, or asks to build or match a designed screen — not only when they
  say pixel, to the tee, or match design.
---

# Implement a design

A design handoff is a visual spec. Port it into the existing React app. Do not ship the HTML as the product UI.

**Default fidelity:** pixel-accurate unless the user explicitly lowers the bar. Do not ask whether fidelity applies, and do not wait on the user to say "pixel" or "match design". State the assumption in the PR (`design fidelity: pixel`).

## Two phases

1. **Build from source.** Read the design tool's export — markup (HTML boards), CSS/tokens, scripts, component files, and assets. Port the real structure, CSS values and tokens, every animation and transition, and the exact icons from those files. Never invent layout, motion, or icons by eyeballing a bitmap.
2. **Evaluate with screenshots.** For every changed screen or state, screenshot the running app and compare it **side by side** against the matching design render. Fix gaps; re-shoot and re-compare until they match (or mark `not done` with a reason). Comparison pairs are a working tool for this run — **do not** put them in the PR body.

Before marking work done, complete the source / motion / icons / side-by-side steps in [references/checklist.md](references/checklist.md).

## Inputs

Require these before writing UI:

1. A path to the design artifact in the workspace, Downloads, or an attached file.
2. A complete inventory of boards, screens, states, and variants in the handoff (see [Coverage and compare](#coverage-and-compare)).

Prefer inputs in this order:

1. A design `.zip` or an unpacked handoff under `.design/handoff/<slug>/` (README, HTML, tokens, boards, scripts, components, assets).
2. Interactive `.dc.html` or standalone HTML, plus `support.js` and assets, so the prototype can be opened.
3. Screenshots or exported board PNGs alone are not enough to build from when HTML or zip source exists. If only bitmaps exist, say so and get source before claiming pixel fidelity. Bitmaps are for the evaluate phase.

Avoid PDF or PPTX as the only source. When the export is large, implement one screen or one shell per pass — still list every board in the coverage table.

## Stack

Implement in React and TypeScript (`.tsx` / `.ts` only). Do not add a new application `.js`, `.jsx`, or standalone `.html` file as the product UI.

If the repo already has a web app, implement inside it. Use its routing, providers, styling, and components. Do not drop a static file next to a server.

If the repo has no web app, scaffold Next.js with React and TypeScript. Do not serve the raw Claude HTML from `GET /` or `express.static`.

## Coverage and compare

Do this **before** substantive UI code and keep it updated until the PR ships. Background agents cannot ask mid-flight — missing boards stay explicit in the table, not omitted.

Design board renders and side-by-side pairs are **development-only**. Use them in this run to evaluate. **Do not** attach board renders, handoff captures, or side-by-side comparison images to the PR.

1. **Inventory every board.** From the zip README, `spec.json`, HTML, and any `boards/` or export list, build a coverage table (see [references/checklist.md](references/checklist.md)). One row per board, screen, state, or variant. Columns: id, name, route or trigger, status (`verified` | `not done`), reason if not done.
2. **Inventory source artifacts.** List components/regions, `@keyframes` / transitions / motion tokens, and icon assets from the handoff source. Keep these lists next to the coverage table; they feed the checklist verification steps.
3. **Render each design board (local only).** Use the consuming repo's `design-boards` skill when installed; otherwise `yarn design-boards` when `package.json` defines it; otherwise open the handoff HTML or static board export and capture a PNG. Keep renders in the workspace or `/opt/cursor/artifacts/` for compare during this run — not in the PR.
4. **Capture matching app state.** Use `/shot` or `yarn shot` with local or seeded data so the app shows the same state as the board (role, theme, route, fixtures). Same viewport width as the board when practical. These app shots are what go in the PR.
5. **Side-by-side compare (required).** For each changed screen/state, view the design render and the app screenshot together in this run (viewer, canvas, or split panes). Fix visual differences; re-render the board and re-shoot the app; repeat until aligned or mark `not done` with a reason. Do not put combined or side-by-side images in the PR.
6. **Never claim a match without that side-by-side compare.** Do not self-grade from memory or from checklist boxes alone. The compare confirms the port; it does not replace reading the source.

Every board is either **verified** or **not done** with a reason. None may be left out of the table.

## Order

1. **Inventory.** Read the HTML, zip README, `spec.json`, scripts, component files, assets, and `design-tokens.json` when they exist. Do not stop after the first 100 lines. Note fonts, palette hex values, layout regions, motion (keyframes, transitions, durations, easing), interactive states, and icon files. Record that inventory in working notes and in the coverage table.
2. **Tokens.** Put the design colors, fonts, radii, and gaps into the app token file (`globals.css` or the equivalent). Match the design hex values. Map the design body font to body text and the display font to headings only when the HTML does that.
3. **Shell.** Build the React layout from the source structure before live data: chrome, columns, cards, lists, drawers, and modals, with placeholder copy from the design. Keep region geometry, hairline borders, type scale, and control chrome. Port every animation and transition from the source. Use the exact icons from the handoff assets (SVG paths or files), not near-lookalikes. Do not add pills if the design has none.
4. **Data.** Bind API fields into the designed slots. If the API cannot feed a panel yet, keep that panel in a designed empty or disabled state. Do not delete the panel or move it into a catch-all sidebar.
5. **Check.** Satisfy every item in [references/checklist.md](references/checklist.md): source / motion / icons lists with diffs; required side-by-side compare for every changed screen/state; in the PR, cite **implemented-app screenshots only**. Run [Coverage and compare](#coverage-and-compare) again after substantive changes.

Backend work may omit UI, or add hidden dev-only hooks. It must not leave a divergent stub as the final UI.

If a designed control cannot be supported by the API, keep the control disabled with honest copy. Do not redesign the page around the missing API. Mark related boards `not done` if the designed state cannot be shown yet.

## PR body

When opening or updating a PR that changed UI screens against a design, add `## Design fidelity` using the template in [references/checklist.md](references/checklist.md#design-fidelity-pr-body). Omit the section when this PR did not implement or match screens. Include the coverage table, the source / motion / icons verification lists, a note that side-by-side compare was done locally, and **only** screenshots of the implemented app (one per verified screen/state, or reuse the same shots under `/pull-request` `## Evidence`). Each screenshot gets a **one-line caption**. Do not include design boards, handoff exports, or side-by-side compares in the PR.

## Stacked work

- First change: tokens and the layout shell with mocks. It may sit behind auth or a feature gate. Still run coverage for in-scope boards and verify locally what exists.
- Later changes: bind data into that shell; re-shoot and re-compare side by side locally.
- Do not merge a divergent stub as the final UI and promise to match the design later, unless the user accepted a scheduled layout change.
