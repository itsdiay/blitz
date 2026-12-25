---
name: "design-sync"
description: "Use when changing a product Claude Design canvas; hand the work off to developers as an update folder under .design/handoff/updates/ in the app repo only when the user says a feature is ready."
---

# Design change → canvas → handoff update

**Every message** that changes a design does steps 1–4 only, and nothing in the handoff folder:

1. Pull the latest canvas.
2. Edit the boards.
3. Check them.
4. Publish to the canvas.

**Handoff** (steps 5–6) happens only when the user says the work is ready, e.g. "hand this off", "sync it", "send it to the coding agent", "ready to go". Each handoff is one numbered **sync** ("Sync 7 Dec #1", "Sync 7 Dec #2"):

5. Build **one folder per app section** the sync touches (e.g. `admin-evals`), never one per feature, per message or per board. Each folder holds the prompt, a list of changes, previews and only the changed screens.
6. Commit those folders plus ledger rows — one commit per sync, sync tag in the subject — on a branch `design/sync-<d>-<mon>-<n>` and open a docs-only PR touching only `<handoff path>` (and a pointer README, if the repo has one, only when its pointer changes). While that PR is not merged to `main`, a later sync for the same batch pushes another commit on that same branch instead of opening a second PR.

Why: one handoff per message made each turn slow and produced many small prompts in one round. Design rounds are batched: several messages of feedback on one feature become **one** update at the end. Never hand off on your own, not even at the end of a long round. If a feature looks finished, say in one line that it is ready to hand off when the user wants.

The developer side (a coding agent) works from the README ledger on `main` after the sync PR merges, one folder at a time, and marks each one done in the ledger. Folders from the same sync never cover the same pages, so it can build them in parallel without two agents editing the same screens. Loose copies of every changed file are **not** synced to a project-latest mirror as part of an update.

Older projects may still have **legacy per-feature folders** (or rows that still link into a former Drive archive). Treat those as section folders for the section they touch. While they are ⬜ To do, a new change for that section may fold them under "Depends on" in a new section folder, or merge them into it (then mark them ⏭ Superseded) when the user asks.

Fill every placeholder in **Fixed references** before first use. See the parent recipe for how.

## Fixed references

Start by reading the project doc that lists canvases (`<project canvas map doc>`). If the project also has `<project handoff channel doc>`, read that too. They are the source of truth for the canvas list, the repo, and any archive folders; if they disagree with this skill, follow the docs. When both exist, `<project handoff channel doc>` wins over the canvas map's Drive/handoff section.

- **Canvases** (split across one or more; read mode is `public` unless `get_artifact` says otherwise):

| Canvas | Slug | URL | Notes |
|---|---|---|---|
| `<canvas name>` | `<canvas slug>` | `<canvas url>` | `<optional snapshot note>` |

Add one row per canvas. Use each canvas's live title from `get_artifact` as `artifact_title` when publishing. Use `<canvas url>` when linking a board or page in a reply (see Report back).

- **App repo handoff (live):**
  - Path: `<handoff path>` (default `.design/handoff/updates/`).
  - It holds `README.md` (instructions for the developer side, plus the ledger) and one subfolder per section folder.
  - Attach the repo with `add_repo owner=<owner> repo=<repo> access=push`, then clone with `git clone --depth 1 https://github.com/<owner>/<repo> <design clone dir>`. Never clone into `<design workspace>` (that is the design workspace). If the clone already exists, run `git fetch --depth=50 origin main` and branch from `origin/main`.
  - Open PRs with `gh api repos/<owner>/<repo>/pulls -f title=… -f head=… -f base=main -F body=@<file>`. `gh pr create` uses GraphQL, which is blocked in Claude's environment.
  - Touch nothing outside `<handoff path>` (and a pointer README, if the repo has one, only if the pointer changes). The developer side owns the rest of the repo, including its `implement-design` skill.
  - One commit per sync, on branch `design/sync-<d>-<mon>-<n>`, docs-only PR. CI should skip `.design/**`.
  - Developers build only from `main` after the sync PR merges.
- **Optional Drive (or other shared storage) archive:** if a Drive handoff folder was used before, keep it read-only for older ledger rows. Do not upload handoff files there any more. Optional project-latest snapshot zips (`<product>-<canvas>-latest.zip`) may still live outside the repo when the user asks — never as part of a normal sync.
- **Repo access:** this skill needs write access to the app repo (push the sync branch and open the PR). It does not need Drive write access for handoffs.

## Board runtime files (support.js and _blob)

Every board (`.dc.html`) loads a shared runtime with `<script src="./support.js"></script>`. A board without it renders blank.

- **support.js:** not a project file; the canvas tool generates it. To get it, call `emulator_type_files` for the canvas, unpack the zip, and take the `supportJs:` template literal from `artifact-type/app.js`. It sits next to `reactUmd` and `reactDomUmd`, starts `// GENERATED from dc-runtime/src/*.ts`, and is about 80–85 KB. It changes when the canvas tool updates, so take a fresh copy for each update. It loads React 18.3.1 and ReactDOM from jsDelivr. Fonts come from Google Fonts. Both need internet.
- **Canvas images:** boards reference images and videos as absolute `/_blob/<32-hex id>` paths. They live in the canvas's asset store, not its project files, so `list_files` never shows them.
  - Get them with `list_assets` (sha256, size, content type) and `read_asset` (slug, id, `max_bytes: 4194304`). Check each file's sha256 against `list_assets`. If several canvases hold the same file (same sha), read it once and reuse it.
  - An id that `list_assets` doesn't have is a broken reference. Name the board that uses it in the report.

## 1. Pull the latest canvas first

Other sessions and the user edit the canvases too. Work on the canvas that owns the area being changed. A component used by several canvases is copied into each one: edit its source-of-truth copy first, then copy it to the others.

1. For each canvas you touch, call `get_artifact` (live version), then `list_files`.
2. Compare each `project/*` sha256 with a local cache per canvas (`/tmp/shas-<canvas>.json`, path → sha). Note files that are new or removed remotely.
   - A large drop in file count usually means boards moved to another canvas. Check `list_artifacts` and the project doc before treating them as removed.
3. Read every changed or new file with `read_file paths=[...]` (up to 32 per call) and copy it over your local copy before editing. This includes `canvas.json`.
4. Rebuild the sha cache.

## 2. Edit the boards

- Boards are `.dc.html` files. Markup goes inside `<x-dc>`; logic goes in `class Component extends DCLogic { renderVals() }`.
- Do not remove or rename `support.js` or any other file the boards reference.
- Template syntax:
  - `{{binding}}`, `sc-if`, `sc-for` (items must be objects).
  - `dc-import name=… prop-kebab=…`, with props declared in `data-props` JSON.
  - A `style` attribute must be a single binding or plain CSS.
- Add `data-testid` to everything a user clicks or types into, and use the same names in `shots.json`. Interactive boards put the same testid on the board element, so the board and the app share names.
- `canvas.json` holds `boards {x,y,w,h,title,page}`, `order`, `notes` and `pages`. Update board titles when content changes.
- When a canvas has one page per nav section, put new boards on their section's page. Page ids live in `<project canvas map doc>` or `<project handoff channel doc>`.
- Every board's `boards` entry needs `"is_interactive": true`. Without it the board can't be played (Play) on the canvas.
- **The canvas holds 512 files at most.** Remove retired boards (via `remove`) before adding many. Put images in assets with `upload_asset`; assets don't count.
- **Concepts:** remove rejected concepts before handing off. Only chosen designs go into an update.
- **Brand and product copy:** follow the project doc. Sample data is synthetic only. Never real personal or health data.

## 3. Check before publishing

- Run a syntax check and a render check on every changed component and board. Reuse the check scripts already in the design workspace when they exist — for example `jscheck.py` (syntax) and `smoke.py` (render values: `SHOW='[expr]' python3 smoke.py File.dc.html '{props}'`). Rebuild them if this session is new.
- For SVG and logo work, render with a converter, or headless Chrome when CSS variables are involved.
- Render the changed boards (Playwright with a local Chrome, served from a local folder with `support.js` next to the boards) and look at them.
- Validate `shots.json`: it is valid JSON, every changed board has an entry, and every testid used in a step exists in that board's markup.

## 4. Publish

Call `publish_files` with these arguments:

- `slug`
- `base_version` = the live version
- `shared_live: "public"`
- `artifact_title` = that canvas's live title from `get_artifact`. Never reuse one canvas's title for another, and never hardcode a title: a wrong one renames the canvas.
- `files: [{as: "project/<File>", path: <abs path>}]`
- `remove: [...]` when needed
- `mode: "patch"`

Only send files you changed. On HTTP 409, check the `changed` list. If none of your files are in it, retry with `base_version` = live. Otherwise re-read those files and merge first. After publishing, update the sha cache.

## Between handoffs: keep a pending list

After each publish, keep the project doc's **"Waiting for handoff"** list current. Group it by **app section** (the folder each change will go to). Under each section, use one line per feature: the feature, its canvas section, the boards that are new or changed, and the decisions made this round. Note any backend work a feature needs, and which other sections it also shows in. Edit the line for that feature rather than adding a new one each message. That list is what the next handoff (in this chat or another) builds from. When a feature is handed off, remove its line.

## 5. Build the sync (only when the user asks to hand off)

### 5a. Sync number, sections, new or revised?

- **Sync tag:** `Sync <D Mon> #<n>`, e.g. "Sync 7 Dec #1". The date is the project's timezone. n counts that day's syncs: read the ledger's Design notes for today's tags and the open `design/sync-<d>-<mon>-*` branches (5b), then take the next number. A tag already used on an unmerged sync PR is not free. Several syncs in one day are normal.
- **Branch name:** `design/sync-<d>-<mon>-<n>` (lowercase month abbreviation), e.g. `design/sync-7-dec-1`.
- **One folder per app section.** A section is one item of the app's nav, with every page, tab, modal and phone layout under it. Examples of section slugs: `admin-evals`, `admin-users`, `app-home`, `create-flow`, `patient-web`. A section is **not** a whole canvas (one canvas may hold many unrelated sections) and **not** a board. If unsure, pick the level a developer would build as one piece of work, usually one nav item.
- **Group** every change waiting for handoff by the section whose screens show it. Most syncs touch 1 or 2 sections.
- **A change that shows in more than one section** gets a line in each folder's `changes.md`. Each folder specifies only its own screens.
- **Backend or data work** (storage, an API, a migration, a job) is written **once**, in `backend.md` in the sync's first folder (alphabetical by slug). Other folders link to it ("Backend: see `<folder>/backend.md`, section <name>"). Never describe the same backend work in two folders.
- **Revise in place only while the sync PR is unmerged.** A ⬜ status on `main` is not enough. If this section's folder lives on a sync PR that has **not** been merged to `main`, add this sync's changes to that folder on **that same branch** (a new commit with the new sync tag) instead of opening a second PR:
  - rewrite `prompt.md` so it describes the section's final state;
  - append the new changes to `changes.md`, tagged with this sync (continue C-numbers; never renumber);
  - replace previews and boards (`git rm` any the revision drops);
  - add the new sync tag and the new change ids to the row's Design notes. Change nothing else in the row.
- **Once that sync PR is merged to `main`, do not revise the folder in place.** Create a new folder for the new sync. Its prompt starts with "Replaces: <folder id> (<which part>)" and describes the change from what was built.
- **Explicit exception:** put the update into a batch that is already merged to `main` only when the user explicitly says to. Apply the same folder edits as an unmerged revise (rewrite `prompt.md`, append `changes.md`, `git rm` dropped files, tag the existing Design notes). Land that edit as a new branch and docs-only PR from current `origin/main` (the earlier PR is already merged). Even then, **never** change a folder whose ledger status is 🟡 In progress, ◐ Partly done, or ✅ Done — make a new folder for that section instead.
- **Never** change a folder whose status is 🟡 In progress, ◐ Partly done, or ✅ Done, merged or not.
- If more design changes are made after a handoff, don't touch the handoff folder until the user asks to hand off again.
- **Legacy per-feature folders:** while they are ⬜ To do, a new change for that section may either be folded into a new section-slug folder that lists them under "Depends on", or, if the user asks, merged into it (then mark them ⏭ Superseded).

### 5b. Pick the id

The id is `YYYY-MM-DD-NN-<slug>` (date in the project's timezone).

- NN runs per day across all canvases and chats. Right before creating the folder, fetch `origin/main`, list `<handoff path>` on `origin/main` (subfolders and any legacy files), and read the ledger in `<handoff path>/README.md`. Also list open sync branches with `git ls-remote origin 'refs/heads/design/sync-*'`. For each of those branches, fetch it and list its `<handoff path>` folder ids and Design notes. Take the next free `NN` for today. A number already used on `origin/main`, in the ledger, or on an unmerged sync PR is not free. Use the same pass for today's sync number `n`: a `design/sync-<d>-<mon>-<n>` ref, or that tag in an open branch's Design notes, is not free.
- The slug is the **section only**, short and lowercase: `admin-evals`, `create-flow`, `patient-web`. Never put the list of changes in the name; it goes in `changes.md`.

### 5c. Assemble it locally

Assemble under a local handoff work dir `<local handoff root>/<id>/`:

```
prompt.md                         the section's spec: what to build, organised by page
changes.md                        the list of changes in this folder (C1, C2…), by sync
backend.md                        only in the sync's first folder, and only when there is shared backend work
shots.json
fixtures.json
motion.json                       only when something moves (5h)
previews/<Board>.png
boards/<Board>.dc.html            new or changed boards only
boards/<Component>.dc.html        every component they dc-import, all levels deep
boards/support.js
boards/_blob/<id>                 only the blob ids these files reference
```

- **Which boards:** every board in this section that is new or looks different because of any change in the folder. List each board once, even when several changes show on it. A component change shows on many boards; include the boards that show the change, not every board that imports the component.
- **Components:** walk `dc-import name="…"` recursively from the chosen boards and copy every component reached. Include an unchanged component too, because the boards can't render without it.
- **Blobs:** grep the copied files for `/_blob/([0-9a-f]{32})` and fetch those ids only. Name each file by its bare id, with no extension.
- **Previews:**
  - **How:** serve `boards/` as the web root and screenshot each board with Playwright at its `canvas.json` size (w × h, full page), with deviceScaleFactor 1. Use 2 for phone boards narrower than 500 px.
  - **Settle first:** wait for fonts and a short settle.
  - **Live animations:** freeze them through the board's own props where the board has them.
  - **Check:** open every PNG and look at it. If a board can't be rendered, say so in the prompt and the report. Never ship a blank preview.
- **Standalone check:** with only `boards/` served, every board must load with no 404 and no console errors.

### 5d. Write prompt.md

The prompt must stand alone: a developer or another agent can build from it without this chat. Start with this header:

```
# <Section>: <short summary>
Update: <id>
Sync: <sync tag(s), e.g. "Sync 7 Dec #1", later "Sync 7 Dec #1, Sync 8 Dec #2">
Section: <app section> · pages: <pages and tabs this folder touches>
Canvas: <canvas> · page <page> · canvas sections "<title>", "<title>"
Changes: C1–C<n> (see changes.md)
Backend: <"see <folder>/backend.md" or "none">
Depends on: <folder ids that must be built first, or "none">
Replaces: <folder ids and which part, or "none">
```

Then these sections:

- **What changed:** one short paragraph per change, each starting with its id from `changes.md` ("C2 · Label on Compare: …").
- **Spec:** organised **by page and tab**, not by change, so each screen's final state is described once even when several changes touch it. Colours, sizes, geometry, copy, states and behaviour. Tag each part with the change ids it comes from ("(C1, C3)").
- **Do:** a checklist for the developers.
- **Removed screens:** screens or concepts this update takes away, if any.
- **Screens:** one row per board: board file, preview file, route, role, theme, viewport. Each row matches its `shots.json` entry.
- **Test IDs:** every `data-testid` with the element it belongs to.
- **Not decided yet:** open questions.

Then write `changes.md`: a table with one row per change in the folder:

```
| Id | Sync | Change | Pages | Boards | Depends on / Replaces |
```

- Ids run C1, C2… per folder. When revising in place, continue the numbering and never renumber.
- Sync is the tag the change arrived in. Rows run oldest first.
- Change is one line, in plain words.
- Boards lists the board files that show it.

When the sync has shared backend work, write `backend.md` in its first folder: one heading per piece of work (data to store, API, migration, job), what it is for, which sections and change ids need it, and the exact fields.

### 5e. Write shots.json and fixtures.json

`shots.json` is a JSON array with one object per board in the update. For example:

```json
{
  "board": "Example-Detail-Dark.dc.html",
  "title": "Example, item open",
  "preview": "previews/Example-Detail-Dark.png",
  "route": "/example/item-1",
  "role": "clinician",
  "theme": "dark",
  "viewport": "desktop",
  "flags": ["example"],
  "fixture": "fixtures.json#item-1",
  "steps": [
    {"do": "click", "testid": "example-new-button"},
    {"do": "fill", "testid": "example-name-input", "value": "Sample name"},
    {"do": "waitfor", "text": "Sample name"}
  ],
  "capture": "page"
}
```

Field values:

- `title`: the screen and state in plain words. It labels the screenshots in the PR (5g).
- `role`: product roles as your app defines them (for example `admin`, `clinician`, `patient`, `logged-out`).
- `theme`: `light` or `dark`.
- `viewport`: `desktop` (1440×960) or `mobile` (390×844).
- `flags`: feature flags that must be on.
- `fixture`: a key in `fixtures.json`.
- `steps`: ordered, using `click`, `fill`, `waitfor`.
- `capture`: `page`, `modal` or `element:<testid>`.

Rules:

- Every board gets an entry, including empty, error, hover, modal and mobile states. Its steps must reach that exact state from a fresh page load.
- Use stable testids, never button text or CSS classes.
- A state that steps can't reach (a time delay, a server error) gets `"forcedBy": "fixture"` and a fixture that forces it.
- No prose in `shots.json` other than `title`.

`fixtures.json` holds the exact sample data the boards show, keyed by id.

### 5f. Commit on a sync branch

Work in `<design clone dir>` (see Fixed references). Never commit from `<design workspace>`.

1. If the clone does not exist yet, shallow-clone it as in Fixed references. If it does, run `git fetch --depth=50 origin main`.
2. For a new sync, create `design/sync-<d>-<mon>-<n>` from that fresh `origin/main`. When revising a sync whose PR is not merged yet (5a), fetch that branch and check it out instead of creating a new one.
3. Copy each assembled `<id>/` tree into `<handoff path>/<id>/` (create `previews/`, `boards/`, and `boards/_blob/` as needed). When revising in place, replace the folder's contents and `git rm` any preview or board the revision drops.
4. Before committing, check file counts and sizes against the local assembled copy. `support.js` must be present and non-empty (size above zero). Do not commit a folder that fails this check.
5. Edit the ledger (step 6) in the **same commit** as the folders. One commit per sync.
6. Commit with the sync tag in the subject, plus any attribution lines the environment's system reminder asks for. Push with `git -c push.negotiate=true push -u origin <branch>`.
7. Open a docs-only PR with `gh api repos/<owner>/<repo>/pulls -f title=… -f head=… -f base=main -F body=@<file>`. Do not use `gh pr create`: it uses GraphQL, which is blocked in Claude's environment. The body says what each folder covers and what it supersedes, and calls out any edit to the README instruction sections. When this sync revises an unmerged PR, the new commit is the update — do not open a second PR. Give the user the PR link; they merge it, and the developer side builds from `main`.
8. Check that the screenshots show in the PR (5g).

### 5g. Screenshots in the PR

Every sync PR shows its previews in a `## Screenshots` section of the description: a label, the image, then a `[GitHub]` link for GitHub Mobile. The images are the files already committed in `previews/`. Never add image files for this, and do not use the `pr-screenshots` branch, which is for shots of the built app.

**The repo's `.github/workflows/design-screenshots.yml` writes that section, not you.** Claude's cloud GitHub access removes images from PR text, so do not write or paste the section by hand.

- Shortly after opening the PR, read its description and check that the section between `<!-- design-screenshots:start -->` and `<!-- design-screenshots:end -->` is there. A new commit refreshes it.
- When you edit the description later, leave that whole section out of what you send. The workflow adds it back.
- If the repo has no such workflow, put one plain link to each `previews/` folder in the description, and offer once to add the workflow from the Blitz `grok-claude-design-handoff` recipe in its own PR. It is not part of a sync, so it needs the user's yes.

### 5h. Animations

Screenshots can't show movement, and a written timing gets built in the wrong order. So if anything in the section moves, record it with Blitz's script, and let the same script check the app later. No AI compares animations, and nobody writes them out by hand. The format is in Blitz: `skills/implement-design/references/motion.md`.

1. **List the sequences.** Search the design's source for `animate(`, `@keyframes`, `transition`, `requestAnimationFrame` and `setTimeout`, so none is forgotten. Cover arriving, going back, things that change place or value, and movement that never stops. Skip plain hover and press effects.
2. **Write `motion.json`:** one entry per sequence, with the steps that start it and the 3 to 8 things to watch. Watch what the order depends on, such as the new look, the first and last item, and the answer. Add a phone version when it differs, and one with reduced motion.
3. **Record it** from inside the repo: `node <blitz>/skills/implement-design/scripts/motion-check.mjs record <folder>`. Use the repo's own `scripts/motion-check.mjs` if it has one. The design must open from the folder's `source/` or `boards/`.
4. **Read the printed table once.** The order must be what you see when you play the design. "Never shows" means a wrong selector or steps that don't start it.
5. **In `prompt.md`:** say in one or two sentences what each sequence should feel like, name its id, and add to "Do": "`pnpm motion:check <folder>` passes". Don't repeat the timings.

If the script isn't available, say so in the report. Don't replace it with a long written spec.

## 6. Update the README ledger

`README.md` at `<handoff path>/README.md` holds instructions for the developer side, then the ledger table:

```
| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
```

**The developer side edits this file too**: it owns Status, Done, Commit / PR and Dev notes. So:

1. **Read first.** Fetch `origin/main` right before editing, and edit the README from that (or from the unmerged sync branch when revising it). Never start from a stale local copy.
2. **Add the rows.** Append one row per new section folder at the bottom:
   - **Update:** `<id>` without the slug.
   - **What:** `[<Section>: <short summary>](<folder>/prompt.md)`.
   - **Canvas.**
   - **Status:** ⬜ To do.
   - **Done** and **Commit / PR:** empty.
   - **Design notes:** start with the sync tag, then the changes by id, then "Depends on" and "Replaces". For example: "Sync 7 Dec #1 · C1 errors banner, C2 label on Compare, C3 cached costs · Backend: admin-evals/backend.md · Depends on: 2026-12-07-06."
   - **Dev notes:** empty.
   - **Revised in place:** add the new sync tag and the new change ids to the existing row's Design notes. Change nothing else in the row. This is allowed while that sync PR is unmerged, and after merge only when the user explicitly says to put the update into that merged batch (5a). Still never touch a row whose status is 🟡, ◐, or ✅.
3. **Earlier rows** this update replaces:
   - Add "Changed by <id>" to their Design notes.
   - Set ⏭ Superseded only if the whole earlier update is replaced *and* its status is ⬜ To do or ❔ Not checked.
   - Never change Status, Done, Commit / PR or Dev notes otherwise.
4. **Leave the ledger alone otherwise.** Never delete or reorder rows. On a normal sync, do not rewrite the instructions above the ledger.
5. **Same commit as the folders.**
   - The ledger edit is in the same commit as the section folders (see 5f): one commit per sync, sync tag in the subject. While the sync PR is unmerged, a later sync adds another commit on that branch instead of a second PR.
   - If the README changed on `main` since you branched, rebase and keep both sides' cells (each row is one line, so a conflict is one row).
   - Keep the developer side's formatting (it may pad the table).
   - Commit only files under `<handoff path>`, plus a pointer README if the repo has one and only when its pointer changes. Do not touch app code.
6. **Keep the instructions current.** The README's "How updates arrive", "Folder layout", "Status marks", and "Updating the ledger" sections must match this skill. On a normal sync, leave them alone. If the handoff layout or workflow changes, edit those sections in the sync PR, say so in the PR body, and give the user a short note for the developer side to update its `implement-design` skill.

## 7. Snapshots (only when asked)

If the user asks for a full copy of a canvas, rebuild `<product>-<canvas>-latest.zip` from the live files plus `support.js` and `_blob/`. Store it where the project doc says (optional Drive project-latest, or another archive). Updates never depend on these snapshots.

## 8. Report back

**Link every change to the board that shows it.** Make the name of each change in the reply a link to that board, rather than listing the changes and adding one link to the whole canvas at the end.

- **Board:** `<canvas url>#artboard-<path>`. `<path>` is the filename without `.dc.html`, with every non-alphanumeric character replaced by `-`. Example: `[the detail panel](<canvas url>#artboard-Example-Detail-Dark)`.
- **Page:** `<canvas url>#page-<page id>`.
- **Play mode:** `<canvas url>#play-<path>` (same `<path>` as a board link).
- A change that shows on many boards: link one clear example board and its page.
- When a canvas has one page per nav section, put new boards on their section's page.

After a canvas-only message, report what changed on the canvas (each change name linked to its board), open decisions, and whether the feature looks ready to hand off. Say nothing about the handoff folder.

After a handoff, keep the report short:

- What changed on the canvas, with each change name linked to its board.
- The sync tag, branch name, PR link, and each section folder: its id, path under `<handoff path>`, change ids, and the number of previews, boards and blobs. Say which folders were new and which were revised in place.
- The ledger rows that were added or tagged, and any earlier rows marked as changed or superseded.
- Anything that couldn't be rendered or exported.
- Open decisions for the user.

Send downloadable bundles (for example a zip of SVGs) with `SendUserFile`.
