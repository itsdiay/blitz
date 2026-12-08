---
name: "design-sync"
description: "Use when changing a product Claude Design canvas; hand the work off to developers as an update folder in shared storage (for example Google Drive) only when the user says a feature is ready."
---

# Design change → canvas → handoff update

**Every message** that changes a design does steps 1–4 only, and nothing in the handoff storage:

1. Pull the latest canvas.
2. Edit the boards.
3. Check them.
4. Publish to the canvas.

**Handoff** (steps 5–6) happens only when the user says the work is ready, e.g. "hand this off", "sync it", "send it to the coding agent", "ready to go". Each handoff is one numbered **sync** ("Sync 7 Dec #1", "Sync 7 Dec #2"):

5. Build **one folder per app section** the sync touches (e.g. `admin-evals`), never one per feature, per message or per board. Each folder holds the prompt, a list of changes, previews and only the changed screens.
6. Add one row per section folder to the handoff **README ledger**, tagged with the sync.

Why: one storage update per message made each turn slow and produced many small prompts in one round. Design rounds are batched: several messages of feedback on one feature become **one** update at the end. Never hand off on your own, not even at the end of a long round. If a feature looks finished, say in one line that it is ready to hand off when the user wants.

The developer side (a coding agent) works from the README ledger, one folder at a time, and marks each one done in the ledger. Folders from the same sync never cover the same pages, so it can build them in parallel without two agents editing the same screens. Loose copies of every changed file are **not** synced to a project-latest mirror as part of an update.

Older projects may still have **legacy per-feature folders**. Treat those as section folders for the section they touch. While they are ⬜ To do, a new change for that section may fold them under "Depends on" in a new section folder, or merge them into it (then mark them ⏭ Superseded) when the user asks.

Fill every placeholder in **Fixed references** before first use. See the parent recipe for how.

## Fixed references

Start by reading the project doc that lists canvases and Drive folders (`<project canvas map doc>`). It is the source of truth for the canvas list and folders; if it disagrees with this skill, follow the doc.

- **Canvases** (split across one or more; read mode is `public` unless `get_artifact` says otherwise):

| Canvas | Slug | Snapshot folder (in project-latest) |
|---|---|---|
| `<canvas name>` | `<canvas slug>` | `<snapshot folder label>` `<snapshot folder id>` |

Add one row per canvas. Use each canvas's live title from `get_artifact` as `artifact_title` when publishing.

- **Drive (or equivalent shared storage):**
  - **Handoff folder** (updates): `<handoff folder id>`.
    - It holds `README.md` (instructions for the developer side, plus the ledger) and one subfolder per section folder.
    - Older projects may list legacy flat `.md` / `.shots.json` / `.fixtures.json` files at the handoff top level. They are listed in the ledger as legacy rows.
  - project-latest: `<project-latest folder id>`. Per-canvas snapshots only (`<product>-<canvas>-latest.zip`), rebuilt when the user asks, never as part of an update.
  - Optional asset folders inside project-latest: `<asset folder id>` (for example logos).
  - Agreements / other reference folders: `<agreements folder id>` as needed.
  - **files to delete:** `<files-to-delete folder id>`.
  - Any retired mirror folder id: never upload there.
- **Rule: never trash anything in Drive.** Move anything replaced or no longer needed into "files to delete" with `update_file parentId=<files-to-delete folder id>`.
- **Drive uploads:** `create_file` with:
  - `base64Content: "sha256:<hash>:<abs path>"` (the file must be under the Claude session home, not `/tmp`)
  - `disableConversionToGoogleType: true`
  - the right `contentMimeType`: text/html, text/javascript, application/json, text/markdown, image/png, or the asset's own type for `_blob` files

  The connector can't overwrite a file's content. To replace a file, upload the new one, then move the old one to "files to delete".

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
- Every board's `boards` entry needs `"is_interactive": true`. Without it the board can't be played (Play) on the canvas.
- **The canvas holds 512 files at most.** Remove retired boards (via `remove`) before adding many. Put images in assets with `upload_asset`; assets don't count.
- **Concepts:** remove rejected concepts before handing off. Only chosen designs go into an update.
- **Brand and product copy:** follow the project doc. Sample data is synthetic only. Never real personal or health data.

## 3. Check before publishing

- Run a syntax check and a render check on every changed component and board.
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

- **Sync tag:** `Sync <D Mon> #<n>`, e.g. "Sync 7 Dec #1". The date is the project's timezone. n counts that day's syncs: read the ledger's Design notes for today's tags and take the next number. Several syncs in one day are normal.
- **One folder per app section.** A section is one item of the app's nav, with every page, tab, modal and phone layout under it. Examples of section slugs: `admin-evals`, `admin-users`, `app-home`, `create-flow`, `patient-web`. A section is **not** a whole canvas (one canvas may hold many unrelated sections) and **not** a board. If unsure, pick the level a developer would build as one piece of work, usually one nav item.
- **Group** every change waiting for handoff by the section whose screens show it. Most syncs touch 1 or 2 sections.
- **A change that shows in more than one section** gets a line in each folder's `changes.md`. Each folder specifies only its own screens.
- **Backend or data work** (storage, an API, a migration, a job) is written **once**, in `backend.md` in the sync's first folder (alphabetical by slug). Other folders link to it ("Backend: see `<folder>/backend.md`, section <name>"). Never describe the same backend work in two folders.
- **Revise in place:** if the section already has a folder whose ledger status is still ⬜ To do, add this sync's changes to that folder instead of making a new one:
  - rewrite `prompt.md` so it describes the section's final state;
  - append the new changes to `changes.md`, tagged with this sync;
  - replace previews and boards;
  - move replaced files to "files to delete";
  - add the new sync tag to the row's Design notes.
- **Never** change a folder whose status is 🟡 In progress, ◐ Partly done or ✅ Done. Make a new folder for that section. Its prompt starts with "Replaces: <folder id> (<which part>)" and describes the change from what was built.
- If more design changes are made after a handoff and the folder is still ⬜ To do, don't touch the handoff storage until the user asks to hand off again.
- **Legacy per-feature folders:** while they are ⬜ To do, a new change for that section may either be folded into a new section-slug folder that lists them under "Depends on", or, if the user asks, merged into it (then mark them ⏭ Superseded).

### 5b. Pick the id

The id is `YYYY-MM-DD-NN-<slug>` (date in the project's timezone).

- NN runs per day across all canvases and chats. Right before creating the folder, list the handoff folder (subfolders and legacy files) and the README ledger, and take the next free number for today.
- The slug is the **section only**, short and lowercase: `admin-evals`, `create-flow`, `patient-web`. Never put the list of changes in the name; it goes in `changes.md`.

### 5c. Assemble it locally

Assemble under a local handoff work dir `<local handoff root>/<id>/`:

```
prompt.md                         the section's spec: what to build, organised by page
changes.md                        the list of changes in this folder (C1, C2…), by sync
backend.md                        only in the sync's first folder, and only when there is shared backend work
shots.json
fixtures.json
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
- No prose in `shots.json`.

`fixtures.json` holds the exact sample data the boards show, keyed by id.

### 5f. Upload

1. Create the folder `<id>` in the handoff folder (`create_file`, mimeType `application/vnd.google-apps.folder`). Inside it, create `previews/` and `boards/`, and `boards/_blob/` if there are blobs.
2. Upload every file into its folder.
3. List the section folder and check the counts and sizes against the local copy, including `support.js` with a size above zero.
4. When revising in place (5a), move each replaced file to "files to delete" after uploading its new copy, and remove any preview or board the revision dropped the same way.

## 6. Update the README ledger

`README.md` at the top of the handoff folder holds instructions for the developer side, then the ledger table:

```
| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
```

**The developer side edits this file too**: it owns Status, Done, Commit / PR and Dev notes. So:

1. **Read first.** Download the current README right before editing. Never start from a local copy.
2. **Add the rows.** Append one row per new section folder at the bottom:
   - **Update:** `<id>` without the slug.
   - **What:** `[<Section>: <short summary>](<folder>/prompt.md)`.
   - **Canvas.**
   - **Status:** ⬜ To do.
   - **Done** and **Commit / PR:** empty.
   - **Design notes:** start with the sync tag, then the changes by id, then "Depends on" and "Replaces". For example: "Sync 7 Dec #1 · C1 errors banner, C2 label on Compare, C3 cached costs · Backend: admin-evals/backend.md · Depends on: 2026-12-07-06."
   - **Dev notes:** empty.
   - **Revised in place:** add the new sync tag and the new change ids to the existing row's Design notes. Change nothing else in the row.
3. **Earlier rows** this update replaces:
   - Add "Changed by <id>" to their Design notes.
   - Set ⏭ Superseded only if the whole earlier update is replaced *and* its status is ⬜ To do or ❔ Not checked.
   - Never change Status, Done, Commit / PR or Dev notes otherwise.
4. **Leave the rest alone.** Never delete or reorder rows, and never rewrite the instructions above the ledger unless the user asks.
5. **Replace the file.**
   - Read the README again; if it changed since step 1, merge your rows into the new text. Keep the developer side's formatting (it may pad the table).
   - Upload the new `README.md`, then move the old one to "files to delete".
   - Check that exactly one `README.md` is left in the handoff folder. If another copy exists that the connector can't move (one the developer side made with its own tool), merge its rows first, then ask the user to move it to "files to delete" by hand.
6. **Keep the instructions current.** The README's "Folder layout" and "How to build" sections must match this skill. If the layout changes, give the user the new text for the developer side to paste in place, rather than rewriting the instructions yourself while the developer side may be editing the file.

## 7. Snapshots (only when asked)

If the user asks for a full copy of a canvas, rebuild `<product>-<canvas>-latest.zip` from the live files plus `support.js` and `_blob/`. Upload it to that canvas's folder in project-latest, and move the old zip to "files to delete". Updates never depend on these snapshots.

## 8. Report back

After a canvas-only message, report what changed on the canvas, open decisions, and whether the feature looks ready to hand off. Say nothing about the handoff storage.

After a handoff, keep the report short:

- What changed on the canvas.
- The sync tag, and each section folder: its id, folder path, change ids, and the number of previews, boards and blobs. Say which folders were new and which were revised in place.
- The ledger rows that were added or tagged, and any earlier rows marked as changed or superseded.
- Anything that couldn't be rendered or exported.
- Open decisions for the user.
