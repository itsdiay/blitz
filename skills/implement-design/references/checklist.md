# Design fidelity checklist

Satisfy every item before calling the UI done. **Evidence required:** each checked item must cite the pair link or side-by-side image that proves it (board-left / app-right for that screen). Do not tick boxes without that link.

## Coverage table (working copy)

Maintain this table in the PR `## Design fidelity` section and in working notes. Update status as pairs land.

| id | board / screen / state | route or trigger | status | pair |
| --- | --- | --- | --- | --- |
| 1 | (example) Dashboard default | `/` as admin | paired | [pair-1](...) |
| 2 | (example) Settings drawer open | `/settings` + open drawer | not done | API missing |

Rules:

- One row per board, screen, state, or variant in the handoff.
- `status` is `paired` or `not done` only.
- `pair` is a link or embedded image for `paired`; for `not done`, put the reason in the status column or an adjacent notes column.

## Layout and stack (evidence per item)

- [ ] React and TypeScript inside the existing web app (or new Next.js if none exists) — _pair: …_
- [ ] No product UI is a static HTML file or a vanilla `.js` app file — _pair: …_
- [ ] Same major regions in the same places — _pair: …_
- [ ] Same fonts for body and display — _pair: …_
- [ ] Same background and border language, no extra gradient theme — _pair: …_
- [ ] Header and KPI treatment match — _pair: …_
- [ ] List density matches (row height, columns, badges) — _pair: …_
- [ ] Primary workflows use designed surfaces (drawer or modal), not an improvised form strip — _pair: …_
- [ ] No temporary layout is left as the only UI — _pair: …_

If any item lacks a pair, fix the layout or mark the relevant board `not done` before adding features.

## Forbidden without an explicit yes

- A permanent ops stub, temporary shell, functional toolbar, or admin table that rearranges regions
- A new color theme, gradient, radius system, or font stack that diverges from the design
- A feature change that only adds controls onto a non-design shell when a design file was provided for that surface
- Treating the design as a feature checklist instead of a layout contract
- Vanilla JS or standalone HTML as the product UI when a design file was provided
- Claiming design match without a viewed board/app pair for that screen

## Allowed differences

- React instead of design template syntax or mock scripts
- Accessibility changes that do not change the visual layout
- Empty and error states that reuse the same chrome

## Design fidelity PR body

Add this section to the PR description (with `/pull-request` summary and test plan). Replace placeholders.

```markdown
## Design fidelity

design fidelity: pixel

### Coverage

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | … | … | paired / not done | … |

### Compare pairs

For each `paired` row, embed board-left and app-right (or one combined image). Caption: what differs if anything was fixed after the first compare.

#### Pair 1: (name)

| Design | App |
| --- | --- |
| ![board](<board-png-url>) | ![app](<app-png-url>) |

[GitHub board](<board-blob-url>) · [GitHub app](<app-blob-url>)

#### Pair 2: …

### Checklist evidence

- Regions: Pair 1
- Typography: Pair 1
- …
```

Incomplete boards stay in the coverage table as `not done` with a reason; do not omit them from the PR.