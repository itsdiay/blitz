---
name: implement-design
description: >-
  Implement a Claude Design handoff to the tee from a .dc.html file, design
  zip, or handoff folder. Use when the user attaches a design file or says
  pixel, to the tee, or match design.
---

# Implement a design

A Claude Design export is a visual spec. Port it into the existing React app. Do not ship the HTML as the product UI.

## Inputs

Require these before writing UI:

1. A path to the design artifact in the workspace or Downloads.
2. At least one screenshot of the default state. Add screenshots of other states when those states are in scope.
3. Fidelity language (`pixel`, `to the tee`, or `match design`). If a design file is attached and that language is missing, ask once. Do not treat a stub as acceptable.

Prefer inputs in this order:

1. A design `.zip` or an unpacked handoff under `.design/handoff/<slug>/` (README, HTML, tokens).
2. Interactive `.dc.html` or standalone HTML, plus `support.js` and assets, so the prototype can be opened.
3. Screenshots of the default state and key states, only when no HTML or zip exists.

Avoid PDF or PPTX as the only source. When the export is large, implement one screen or one shell per pass.

## Stack

Implement in React and TypeScript (`.tsx` / `.ts` only). Do not add a new application `.js`, `.jsx`, or standalone `.html` file as the product UI.

If the repo already has a web app, implement inside it. Use its routing, providers, styling, and components. Do not drop a static file next to a server.

If the repo has no web app, scaffold Next.js with React and TypeScript. Do not serve the raw Claude HTML from `GET /` or `express.static`.

## Order

1. **Inventory.** Read the HTML, and the zip README, `spec.json`, and `design-tokens.json` when they exist. Do not stop after the first 100 lines. Note fonts, palette hex values, layout regions, motion, and interactive states. Record that inventory in working notes.
2. **Tokens.** Put the design colors, fonts, radii, and gaps into the app token file (`globals.css` or the equivalent). Match the design hex values. Map the design body font to body text and the display font to headings only when the HTML does that.
3. **Shell.** Build the React layout before live data: chrome, columns, cards, lists, drawers, and modals, with placeholder copy from the design. Keep region geometry, hairline borders, type scale, and control chrome. Do not add pills if the design has none.
4. **Data.** Bind API fields into the designed slots. If the API cannot feed a panel yet, keep that panel in a designed empty or disabled state. Do not delete the panel or move it into a catch-all sidebar.
5. **Check.** Pass every item in [references/checklist.md](references/checklist.md) before calling the UI done. If scope is tight, ask whether to cut features or fidelity. Do not cut fidelity silently.

Backend work may omit UI, or add hidden dev-only hooks. It must not leave a divergent stub as the final UI.

If a designed control cannot be supported by the API, keep the control disabled with honest copy, or ask. Do not redesign the page around the missing API.

## Stacked work

- First change: tokens and the layout shell with mocks. It may sit behind auth or a feature gate.
- Later changes: bind data into that shell.
- Do not merge a divergent stub as the final UI and promise to match the design later, unless the user accepted a scheduled layout change.
