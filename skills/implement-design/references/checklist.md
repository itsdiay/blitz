# Design fidelity checklist

Satisfy every item before calling the UI done. **During implementation:** port from source, then compare each app screenshot against its design board locally at pixel fidelity before marking a row `verified`. **In the PR:** each checked layout item cites which **implemented-app screenshot** proves it. Do not tick boxes without that app shot in the PR. Do not attach design boards or side-by-side compares to the PR.

## Coverage table (working copy)

Maintain this table in the PR `## Design fidelity` section and in working notes. Update status as you verify locally.

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | (example) Dashboard default | `/` as admin | verified | app shot in Evidence |
| 2 | (example) Settings drawer open | `/settings` + open drawer | not done | API missing |

Rules:

- One row per board, screen, state, or variant in the handoff.
- `status` is `verified` or `not done` only.
- Local board compare proves `verified`; the PR lists only the matching **app** screenshot (see template below).

## Source port (required)

Port from HTML, scripts, components, CSS, tokens, and assets. Screenshots check the result; they are not the source.

- [ ] **Structure** — regions and components come from the source DOM/files, not from a bitmap guess — _list ported pieces; diff vs source: …_
- [ ] **CSS and tokens** — colors, fonts, radii, gaps, and other values match the source — _list tokens/values; diff vs source: …_
- [ ] **Animations and transitions** — every `@keyframes`, transition, duration, easing, and delay in scope is ported — _list each; diff vs source: …_
- [ ] **Icons** — exact source SVGs or asset files (paths, viewBoxes, sizes), not approximations — _list each icon; diff vs source: …_

If a list or diff is missing, the related boards stay `not done`.

## Layout and stack (evidence per item)

- [ ] React and TypeScript inside the existing web app (or new Next.js if none exists) — _app shot: …_
- [ ] No product UI is a static HTML file or a vanilla `.js` app file — _app shot: …_
- [ ] Same major regions in the same places — _app shot: …_
- [ ] Same fonts for body and display — _app shot: …_
- [ ] Same background and border language, no extra gradient theme — _app shot: …_
- [ ] Header and KPI treatment match — _app shot: …_
- [ ] List density matches (row height, columns, badges) — _app shot: …_
- [ ] Primary workflows use designed surfaces (drawer or modal), not an improvised form strip — _app shot: …_
- [ ] No temporary layout is left as the only UI — _app shot: …_

If any item lacks an app shot in the PR, fix the layout, re-compare locally against the board, or mark the relevant row `not done` before adding features.

## Forbidden without an explicit yes

- Implementing from PNGs or screenshots when HTML, scripts, components, or assets are available
- Skipping or approximating animations, transitions, or icons from the source
- A permanent ops stub, temporary shell, functional toolbar, or admin table that rearranges regions
- A new color theme, gradient, radius system, or font stack that diverges from the design
- A feature change that only adds controls onto a non-design shell when a design file was provided for that surface
- Treating the design as a feature checklist instead of a layout contract
- Vanilla JS or standalone HTML as the product UI when a design file was provided
- Claiming design match without source lists/diffs and a local board-vs-app compare for that screen in this run
- Design board images, handoff captures, or side-by-side / paired comparison images in the PR

## Allowed differences

- React instead of design template syntax or mock scripts
- Accessibility changes that do not change the visual layout
- Empty and error states that reuse the same chrome

## Design fidelity PR body

Add this section to the PR description only when UI screens were matched to a design (after the plain opening summary from `/pull-request`). Replace placeholders. **Screenshots below are implemented app only** — same files as `## Evidence` when you reuse them.

```markdown
## Design fidelity

design fidelity: pixel

### Coverage

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | … | … | verified / not done | … |

### Source verification

- Structure ported: … (diff vs source: …)
- CSS / tokens: … (diff vs source: …)
- Animations / transitions: … (diff vs source: …)
- Icons: … (diff vs source: …)

### Implemented screens

One app screenshot per `verified` row. No design boards. No side-by-side or paired images.

#### (screen / state name)

![](<app-blob-url?raw=true>)

One-line caption: what this shows and what to check.

[GitHub](<app-blob-url>)

#### …

### Checklist evidence

- Regions: (name) — app shot above
- Typography: (name) — app shot above
- Motion: (name) — listed above
- Icons: (name) — listed above
- …
```

Incomplete boards stay in the coverage table as `not done` with a reason; do not omit them from the PR.
