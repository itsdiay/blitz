# Design fidelity checklist

Satisfy every item before calling a handoff update done.

**Build:** port from the update's `boards/` source (`.dc.html`, dc-imported components, `support.js`, CSS/tokens, `_blob` assets). **Evaluate:** drive in-app screenshots from `shots.json` and compare each to the matching file under `previews/` with the [compare method](#compare-method-required-before-matches) below; fix and repeat until they `matches`.

**In the PR:** each checked layout item cites which **implemented-app screenshot** proves it. Do not tick boxes without that app shot in the PR. Do not attach preview PNGs or side-by-side comparison composites to the PR — those are a working tool only. Embed app shots using private-repo-safe `https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true` URLs (plus a `[GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)` fallback link) — never `raw.githubusercontent.com`, which returns 404 on private repos.

**Ledger:** before and after the build, keep `.design/handoff/updates/README.md` Status / Done / Commit / PR / Dev notes current. Edit only those columns. Never edit section folders; never reorder or delete ledger rows. Pull `main` right before starting; set 🟡 before building; re-read `changes.md` if a newer sync tag appeared; build linked `backend.md` once.

## Coverage table (working copy)

Maintain this table in the PR `## Design fidelity` section and in working notes. One row per `shots.json` entry. Update status as you compare locally.

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | (example) Orders list default | `/orders` as admin | matches | app shot in Evidence; full-size stitch vs previews/ done locally |
| 2 | (example) Order drawer empty | `/orders` + open drawer | differs: empty state missing | API missing |
| 3 | (example) Items catalog loading | `/items` as member | not checked | — |

Rules:

- One row per entry in this update's `shots.json` (implement and screenshot only those screens).
- `status` is `matches`, `differs: <what>`, or `not checked` only. Never `paired`.
- `matches` requires the [compare method](#compare-method-required-before-matches) plus the [control-by-control audit](#control-by-control-audit-required-before-matches) for that shot. A screenshot existing, or a thumbnail that "looks close", is not `matches`.
- The PR lists only the matching **app** screenshot for `matches` rows (see template below). Composites stay local.
- Reuse the boards' `data-testid` values in app code and in shot steps.

## Source port (required)

Port from `boards/`. Bitmaps under `previews/` are not the build source.

- [ ] **Structure** — regions and components come from the board DOM/files, not from a bitmap guess — _list ported pieces; diff vs boards/: …_
- [ ] **CSS and tokens** — colors, fonts, radii, gaps, and other values match the source — _list tokens/values; diff vs boards/: …_
- [ ] **Zero undefined CSS tokens** — run `node scripts/check-css-tokens.mjs --tokens <tokens.css> --src <src>` (and wire into the repo's `verify` / `lint` script) and confirm exit 0 — _command output: …_
- [ ] **Viewport pinning, focus hygiene, & overflow** — fixed-height inner scroll (`100vh`/`100dvh`) keeps pinned composers/footers above mobile bottom bars; full-height side rails sit beside headers when designed; `:focus:not(:focus-visible) { outline: none }` prevents stray mouse-click rings; primary CTAs use `white-space: nowrap` on narrow viewports; multi-chip rows use fade masks rather than hard clipping — _checked on desktop & phone: yes_
- [ ] **Animations and transitions** — every `@keyframes`, transition, duration, easing, and delay in scope is ported. With a `motion.json`, `pnpm motion:check <folder>` passes ([motion.md](motion.md)) — _command output, or without a `motion.json`: list each; diff vs boards/: …_
- [ ] **Icons** — exact source SVGs or `_blob` asset files (paths, viewBoxes, sizes), not approximations — _list each icon; diff vs boards/: …_
- [ ] **Test IDs** — boards' `data-testid` values reused in the app and in `shots.json` steps — _list each: …_

If a list or diff is missing, the related shots stay `not checked`.

## Compare method (required before `matches`)

Do this for every `shots.json` entry you claim `matches`. Thumbnail glances and "a screenshot exists" are not enough.

- [ ] **Same viewport + theme** — design preview and app shot share the shot's viewport, theme, role, and state — _viewport: …; theme: …; role: …_
- [ ] **App screenshot** of that screen/state in the running app (driven by the shot: route, role, theme, viewport, fixture, steps, capture) — _path or Evidence name: …_
- [ ] **Preview** of the matching board under `previews/` — _path (local/working only): …_
- [ ] **Stitch** — design left, build right, one PNG. Crop headed chrome from the build when the shot has an address bar (`--app-chrome-top`). Script: [../scripts/fidelity-compare.py](../scripts/fidelity-compare.py) — _out path: …_
- [ ] **Full-size inspect** — open the stitched PNG at 100% (image viewer / artifacts). Never a GitHub, chat, or PR thumbnail — _opened at full size: yes_
- [ ] **Control audit** — every row in the control-by-control table is `matches` (or this shot is not `matches`)
- [ ] **Colour samples** — each primary CTA and accent sampled at the same spot in both images. Gradients: left, centre, and right. Fail when Δ > tolerance (default 18, configurable `--tolerance`) — _script output: …_
- [ ] **Fixtures** — synthetic sample data from `fixtures.json` only — _fixture ids used: …_
- [ ] **Transient & empty states** — for conversational, streaming, or multi-state surfaces, verify empty/initial state before primary cards exist, loading/streaming/progress indicators positioned below the triggering user message, calm error states without raw JSON leaks, and reload hydration that does not clobber optimistic user messages — _states checked: …_

```bash
python3 scripts/fidelity-compare.py \
  --design .design/handoff/updates/<update>/previews/Orders-Admin-Dark.png \
  --build /opt/cursor/artifacts/orders-admin-dark.png \
  --out /tmp/orders-admin-dark-pair.png \
  --app-chrome-top 90 \
  --design-span 120,40,200 \
  --build-span 118,36,196 \
  --tolerance 18 \
  --json
```

Run that from this skill folder (`skills/implement-design/`, or `.agents/skills/implement-design/` when the skill is installed in an app). Optional app alias: `"fidelity-compare": "python3 .agents/skills/implement-design/scripts/fidelity-compare.py"`.

`--span y,x0,x1` samples left, centre, right on both images when layouts already align after chrome crop. `--design-point` / `--build-point` (repeatable) sample arbitrary coordinates. Coords are pixels, or 0..1 if both x and y are in that range. Build coords are after `--app-chrome-top`.

Comparison composites stay in the workspace or `/opt/cursor/artifacts/`. Never put them in the PR body.

A row that fails colour samples or the control audit is `differs: <what>`. A row you did not run this method on is `not checked`.

## Control-by-control audit (required before `matches`)

Work every control on the screen. One row per control. Do not skip a type because the layout "looks close".

For each kind that appears on the design (mark N/A only when the board has none):

- [ ] **Primary buttons / CTAs** — variant and fill token (primary vs secondary vs ghost; gradient vs solid fill) — _board: …; build: …; L/C/R: …; status: …_
- [ ] **Secondary buttons** — variant and fill token — _board: …; build: …; status: …_
- [ ] **Ghost / tertiary buttons** — variant and fill token — _board: …; build: …; status: …_
- [ ] **Pills / chips** — variant, fill, selected vs idle — _board: …; build: …; status: …_
- [ ] **Tabs** — idle and selected / active — _board: …; build: …; status: …_
- [ ] **Links** — colour, weight, underline — _board: …; build: …; status: …_
- [ ] **Active / selected states** — rows, nav items, toggles, segmented controls — _board: …; build: …; status: …_
- [ ] **Accents** — badges, highlights, progress, focus rings, or any fill that uses the accent token — _board: …; build: …; L/C/R: …; status: …_

Put the audit in the PR (table is fine). Status per row is `matches`, `differs: <what>`, or `not checked` only — never `paired`.

| Control | Kind | Board variant / token | Build variant / token | Board L/C/R | Build L/C/R | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Save order | primary CTA | primary, gradient | primary, solid | `rgb(40, 80, 200)` / `rgb(120, 60, 110)` / `rgb(200, 40, 20)` | `rgb(80, 200, 140)` / `rgb(80, 200, 140)` / `rgb(80, 200, 140)` | differs: solid vs gradient |
| Cancel | ghost | ghost | ghost | — | — | matches |
| Paid | pill | accent, solid | accent, solid | `rgb(40, 140, 90)` | `rgb(40, 140, 90)` | matches |
| Items | tab selected | selected accent | selected accent | `rgb(40, 90, 160)` | `rgb(40, 90, 160)` | matches |

Fail the shot (`differs:`) if any required row is `differs:` or `not checked`. A primary CTA that is a flat accent where the design is a gradient cannot be `matches`.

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

If any item lacks an app shot in the PR, fix the layout, re-run the compare method against `previews/`, or mark the relevant row `differs:` / `not checked` before adding features.

## Ledger hygiene

- [ ] `.design/handoff/updates/README.md` on `main` read first; its instructions override this skill on conflict
- [ ] First-run triage of ❔ rows done (or not applicable) before building
- [ ] `main` pulled right before start; Design notes / `changes.md` checked for newer sync tags
- [ ] One PR per update (`YYYY-MM-DD-NN-<section-slug>`); when multiple actionable ⬜ rows are unblocked, parallel subagents/processes run in isolated worktrees (followed by `Depends on` waves); Status moved 🟡 → ✅ / ◐ with date on only this update's row (status edits in the build PR; 🟡 may go straight to `main`); `pr-screenshots` uploads use `pr-<update-id>/...`
- [ ] Linked `backend.md` built once for the sync (or N/A)
- [ ] Only Status, Done, Commit / PR, and Dev notes were edited in the ledger
- [ ] `README.md` saved in git as soon as Status changed; formatting of the other side kept; no Drive upload / files-to-delete write path

## Forbidden without an explicit yes

- Implementing from PNGs or screenshots when `boards/` markup, scripts, components, or assets are available
- Skipping the compare method (full-size stitch, control audit, colour samples) for a `shots.json` entry claimed as `matches`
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
- Claiming `matches` from memory, from checklist boxes alone, or from thumbnail-size compares
- Using `paired` as a coverage status (use `matches` / `differs: <what>` / `not checked`)
- Preview PNGs, handoff board captures, or side-by-side comparison images in the PR
- Claiming `matches` for a sampled/uninspected below-the-fold section, theme, or mobile state (**No-Sampling Rule**)
- Guessing layout or skipping sections instead of reading `source/index.html` / `source/templates/*.dc.html` end to end (**Thin-Shell Board Rule**)
- Shipping hardcoded `DEMO_*` dummy data or fake auth/API fallbacks in product code instead of real auth/APIs + `shot --mock-api` (**No Dummy Data Rule**)
- Using `raw.githubusercontent.com` URLs for PR screenshots instead of `blob/pr-screenshots/...?raw=true` + `[GitHub](...)` (**Private-Repo URL Guard**)
- Leaving undefined CSS custom properties (`var(--...)` absent from tokens/CSS) instead of passing `scripts/check-css-tokens.mjs` (**Zero Undefined CSS Tokens Rule**)
- Shipping unverified transient/empty/error states or broken mobile viewport pinning (**Interactive, Empty, & Viewport-Pinning Rule**)

## Allowed differences

- React instead of design template syntax or mock scripts
- Accessibility changes that do not change the visual layout
- Empty and error states that reuse the same chrome

## Design fidelity PR body

Add this section to the PR description only for Claude Design update PRs that matched UI screens to a design update (after the plain opening summary from `/pull-request`). Replace placeholders. **Screenshots below are implemented app only** — same files as `## Evidence` when you reuse them. Side-by-side composites and `previews/` stay out of the body.

GitHub does not display alt text. Put a **visible plain-text line directly above every screenshot** (what it shows and what to check). Keep `[Cursor](…) · [GitHub](…)` (or `[GitHub](…)` only) on the line under the image.

```markdown
## Design fidelity

design fidelity: pixel

handoff update: YYYY-MM-DD-NN-<section-slug>
sync: Sync <D Mon> #<n> (from Design notes / prompt.md)
changes: C1–C<n> (from changes.md)

### Coverage

| id | board / screen / state | route or trigger | status | notes |
| --- | --- | --- | --- | --- |
| 1 | … | … | matches / differs: <what> / not checked | … |

Only `matches` rows need a shot embed. `matches` means source port + source diff + full-size stitch + control audit + colour samples passed. Never `paired`.

### Source verification

- Structure ported: … (diff vs boards/: …)
- CSS / tokens: … (diff vs boards/: …)
- Animations / transitions: `motion:check` passed for M1–M<n> (or, without a `motion.json`: … (diff vs boards/: …))
- Icons: … (diff vs boards/: …)
- Test IDs reused: …

### Compare method

Local only (not attached): every `matches` row was stitched design|build at the same viewport/theme, inspected at full size, control-audited, and colour-sampled (`fidelity-compare.py`). Gaps are `differs:` or `not checked` under Coverage.

### Control + colour audit

| Control | Kind | Board variant / token | Build variant / token | Board L/C/R | Build L/C/R | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Save order | primary CTA | primary, gradient | primary, gradient | `rgb(…)` / `rgb(…)` / `rgb(…)` | `rgb(…)` / `rgb(…)` / `rgb(…)` | matches |

### Implemented screens

One app screenshot per `matches` row. No preview PNGs. No side-by-side composites.

#### Orders list, admin, dark

Orders list, admin, dark. Check: Save order uses the primary gradient, not a solid fill.

![](<app-blob-url?raw=true>)

[Cursor](<artifact-url>) · [GitHub](<app-blob-url>)

#### …

### Checklist evidence

- Regions: (name) — app shot above
- Typography: (name) — app shot above
- Motion: (name) — listed above
- Icons: (name) — listed above
- Compare method: full-size stitch + control audit + colour samples, local, for `matches` rows
- Ledger: Status / Done / Commit / PR / Dev notes updated
- …
```

Incomplete shots stay in the coverage table as `differs: <what>` or `not checked` with a reason; do not omit them from the PR. Mirror partial completion on the ledger as `◐ Partly done` with a Dev note.
