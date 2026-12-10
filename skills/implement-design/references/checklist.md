# Design fidelity checklist

Satisfy every item before calling a handoff update done.

**Build:** port from the update's `boards/` source (`.dc.html`, dc-imported components, `support.js`, CSS/tokens, `_blob` assets). **Evaluate:** drive in-app screenshots from `shots.json` and compare each side by side to the matching file under `previews/`; fix and repeat until they match.

**In the PR:** each checked layout item cites which **implemented-app screenshot** proves it. Do not tick boxes without that app shot in the PR. Do not attach preview PNGs or side-by-side comparison pairs to the PR — those are a working tool only.

**Ledger:** before and after the build, keep `.design/handoff/updates/README.md` Status / Done / Commit / PR / Dev notes current. Edit only those columns. Never edit section folders; never reorder or delete ledger rows. Pull `main` right before starting; set 🟡 before building; re-read `changes.md` if a newer sync tag appeared; build linked `backend.md` once.

## Coverage table (working copy)

Maintain this table in the PR `## Design fidelity` section and in working notes. One row per `shots.json` entry. Update status as you verify locally.

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | (example) Dashboard default | `/` as admin | verified | app shot in Evidence; side-by-side vs previews/ done locally |
| 2 | (example) Settings drawer open | `/settings` + open drawer | not done | API missing |

Rules:

- One row per entry in this update's `shots.json` (implement and screenshot only those screens).
- `status` is `verified` or `not done` only.
- A local side-by-side compare (app shot vs `previews/` file named by the shot) proves `verified`; the PR lists only the matching **app** screenshot (see template below).
- Reuse the boards' `data-testid` values in app code and in shot steps.

## Source port (required)

Port from `boards/`. Bitmaps under `previews/` are not the build source.

- [ ] **Structure** — regions and components come from the board DOM/files, not from a bitmap guess — _list ported pieces; diff vs boards/: …_
- [ ] **CSS and tokens** — colors, fonts, radii, gaps, and other values match the source — _list tokens/values; diff vs boards/: …_
- [ ] **Animations and transitions** — every `@keyframes`, transition, duration, easing, and delay in scope is ported — _list each; diff vs boards/: …_
- [ ] **Icons** — exact source SVGs or `_blob` asset files (paths, viewBoxes, sizes), not approximations — _list each icon; diff vs boards/: …_
- [ ] **Test IDs** — boards' `data-testid` values reused in the app and in `shots.json` steps — _list each: …_

If a list or diff is missing, the related shots stay `not done`.

## Side-by-side evaluate (required)

Required after the source port. For every `shots.json` entry:

- [ ] **App screenshot** of that screen/state in the running app (driven by the shot: route, role, theme, viewport, fixture, steps, capture) — _path or Evidence name: …_
- [ ] **Preview** of the matching board under `previews/` — _path (local/working only): …_
- [ ] **Side-by-side compare** of those two images in this run; gaps fixed and re-compared until they match (or row stays `not done`) — _compared: yes; remaining gaps: none / …_
- [ ] **Fixtures** — synthetic sample data from `fixtures.json` only — _fixture ids used: …_

Comparison pairs stay in the workspace or `/opt/cursor/artifacts/`. Never put them in the PR body.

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

If any item lacks an app shot in the PR, fix the layout, re-compare side by side against `previews/`, or mark the relevant row `not done` before adding features.

## Ledger hygiene

- [ ] `.design/handoff/updates/README.md` on `main` read first; its instructions override this skill on conflict
- [ ] First-run triage of ❔ rows done (or not applicable) before building
- [ ] `main` pulled right before start; Design notes / `changes.md` checked for newer sync tags
- [ ] This folder was a ⬜ whose Depends on were done (parallel same-sync folders OK when pages do not overlap); Status moved 🟡 → ✅ / ◐ with date (status edits in the build PR; 🟡 may go straight to `main`)
- [ ] Linked `backend.md` built once for the sync (or N/A)
- [ ] Only Status, Done, Commit / PR, and Dev notes were edited in the ledger
- [ ] `README.md` saved in git as soon as Status changed; formatting of the other side kept; no Drive upload / files-to-delete write path

## Forbidden without an explicit yes

- Implementing from PNGs or screenshots when `boards/` markup, scripts, components, or assets are available
- Skipping the side-by-side evaluate step for a `shots.json` entry
- Implementing or screenshotting screens outside this update's `shots.json`
- Skipping or approximating animations, transitions, or icons from `boards/`
- Inventing sample data instead of using `fixtures.json` (synthetic sample data only)
- Editing section folders, or reordering / deleting ledger rows
- Rewriting the README instructions above the ledger on your own (design may update them in a sync PR when the layout or workflow changes; follow that text)
- A permanent ops stub, temporary shell, functional toolbar, or admin table that rearranges regions
- A new color theme, gradient, radius system, or font stack that diverges from the design
- A feature change that only adds controls onto a non-design shell when a design update was provided for that surface
- Treating the design as a feature checklist instead of a layout contract
- Vanilla JS or standalone HTML as the product UI when a design update was provided
- Claiming design match without source lists/diffs and a local side-by-side compare for that shot in this run
- Preview PNGs, handoff board captures, or side-by-side / paired comparison images in the PR

## Allowed differences

- React instead of design template syntax or mock scripts
- Accessibility changes that do not change the visual layout
- Empty and error states that reuse the same chrome

## Design fidelity PR body

Add this section to the PR description only for Claude Design update PRs that matched UI screens to a design update (after the plain opening summary from `/pull-request`). Replace placeholders. **Screenshots below are implemented app only** — same files as `## Evidence` when you reuse them. Side-by-side pairs and `previews/` stay out of the body.

```markdown
## Design fidelity

design fidelity: pixel

handoff update: YYYY-MM-DD-NN-<section-slug>
sync: Sync <D Mon> #<n> (from Design notes / prompt.md)
changes: C1–C<n> (from changes.md)

### Coverage

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | … | … | verified / not done | … |

### Source verification

- Structure ported: … (diff vs boards/: …)
- CSS / tokens: … (diff vs boards/: …)
- Animations / transitions: … (diff vs boards/: …)
- Icons: … (diff vs boards/: …)
- Test IDs reused: …

### Side-by-side evaluate

Local only (not attached): every `verified` row was compared app-shot vs `previews/`; gaps fixed or noted under Coverage.

### Implemented screens

One app screenshot per `verified` row. No preview PNGs. No side-by-side or paired images.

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
- Side-by-side: done locally for verified rows
- Ledger: Status / Done / Commit / PR / Dev notes updated
- …
```

Incomplete shots stay in the coverage table as `not done` with a reason; do not omit them from the PR. Mirror partial completion on the ledger as `◐ Partly done` with a Dev note.
