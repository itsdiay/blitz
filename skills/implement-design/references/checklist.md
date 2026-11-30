# Design fidelity checklist

Pass every item before calling the UI done. Compare the app with the design screenshot and the live HTML.

- [ ] Implemented in React and TypeScript inside the existing web app, or in a new Next.js app if none exists
- [ ] No product UI is a static HTML file or a vanilla `.js` app file
- [ ] Same major regions in the same places
- [ ] Same fonts for body and display
- [ ] Same background and border language, with no extra gradient theme
- [ ] Header and KPI treatment match
- [ ] List density matches the design (row height, columns, badges)
- [ ] Primary workflows use the designed surfaces (drawer or modal), not an improvised form strip
- [ ] No temporary layout is left as the only UI

If any item fails, fix the layout before adding features.

## Forbidden without an explicit yes

- A permanent ops stub, temporary shell, functional toolbar, or admin table that rearranges regions
- A new color theme, gradient, radius system, or font stack that diverges from the design
- A feature change that only adds controls onto a non-design shell when a design file was provided for that surface
- Treating the design as a feature checklist instead of a layout contract
- Vanilla JS or standalone HTML as the product UI when a design file was provided

## Allowed differences

- React instead of design template syntax or mock scripts
- Accessibility changes that do not change the visual layout
- Empty and error states that reuse the same chrome
