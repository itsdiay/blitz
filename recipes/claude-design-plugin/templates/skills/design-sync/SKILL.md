---
name: "design-sync"
description: "Use when changing a product Claude Design canvas and handing the result off to developers as an update folder in shared storage (for example Google Drive)."
---

# Design change → canvas → handoff update

The loop for every design change:

1. Pull the latest canvas.
2. Edit the boards.
3. Check them.
4. Publish.
5. Build an **update folder** in the handoff storage with the prompt, previews and only the changed screens.
6. Add a row to the handoff **README ledger**.

The developer side (a coding agent) works from the README ledger, one update folder at a time, and marks each update done in the ledger. Loose copies of every changed file are **not** synced to a project-latest mirror as part of an update.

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
    - It holds `README.md` (instructions for the developer side, plus the ledger) and one subfolder per update.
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

## 5. Build the update folder

### 5a. New update or revision?

- **New update** (the normal case): the change gets its own folder.
- **Revise in place** only when the update's ledger status is still ⬜ To do *and* it was written in this same chat.
- **Never** change the files of an update whose status is 🟡 In progress, ◐ Partly done or ✅ Done. Write a new update instead. Its prompt starts with "Replaces: <update id> (<which part>)" and describes the change from what was built.

### 5b. Pick the id

The id is `YYYY-MM-DD-NN-<slug>` (date in the project's timezone).

- NN runs per day across all canvases and chats. Right before creating the folder, list the handoff folder (subfolders and legacy files) and the README ledger, and take the next free number for today.
- The slug is short and lowercase, e.g. `evals-runs-compare`.

### 5c. Assemble it locally

Assemble under a local handoff work dir `<local handoff root>/<id>/`:

```
prompt.md
shots.json
fixtures.json
previews/<Board>.png
boards/<Board>.dc.html            new or changed boards only
boards/<Component>.dc.html        every component they dc-import, all levels deep
boards/support.js
boards/_blob/<id>                 only the blob ids these files reference
```

- **Which boards:** every board that is new or looks different because of this update. A component change shows on many boards; include the boards that show the change, not every board that imports the component.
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
# <Title>
Update: <id>
Canvas: <canvas> · page <page> · section "<section title>"
Depends on: <update ids that must be built first, or "none">
Replaces: <update ids and which part, or "none">
```

Then these sections:

- **What changed:** in plain words.
- **Spec:** colours, sizes, geometry, copy, states and behaviour.
- **Do:** a checklist for the developers.
- **Removed screens:** screens or concepts this update takes away, if any.
- **Screens:** one row per board: board file, preview file, route, role, theme, viewport. Each row matches its `shots.json` entry.
- **Test IDs:** every `data-testid` with the element it belongs to.
- **Not decided yet:** open questions.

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
3. List the update folder and check the counts and sizes against the local copy, including `support.js` with a size above zero.
4. When revising in place (5a), move each replaced file to "files to delete" after uploading its new copy, and remove any preview or board the revision dropped the same way.

## 6. Update the README ledger

`README.md` at the top of the handoff folder holds instructions for the developer side, then the ledger table:

```
| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
```

**The developer side edits this file too**: it owns Status, Done, Commit / PR and Dev notes. So:

1. **Read first.** Download the current README right before editing. Never start from a local copy.
2. **Add the row.** Append one row per new update at the bottom:
   - **Update:** `<id>` without the slug.
   - **What:** `[Title](<folder>/prompt.md)`.
   - **Canvas.**
   - **Status:** ⬜ To do.
   - **Done** and **Commit / PR:** empty.
   - **Design notes:** a one-line summary, plus "Depends on" and "Replaces".
   - **Dev notes:** empty.
3. **Earlier rows** this update replaces:
   - Add "Changed by <id>" to their Design notes.
   - Set ⏭ Superseded only if the whole earlier update is replaced *and* its status is ⬜ To do or ❔ Not checked.
   - Never change Status, Done, Commit / PR or Dev notes otherwise.
4. **Leave the rest alone.** Never delete or reorder rows, and never rewrite the instructions above the ledger unless the user asks.
5. **Replace the file.**
   - Read the README again; if it changed since step 1, merge your rows into the new text.
   - Upload the new `README.md`, then move the old one to "files to delete".
   - Check that exactly one `README.md` is left in the handoff folder.

## 7. Snapshots (only when asked)

If the user asks for a full copy of a canvas, rebuild `<product>-<canvas>-latest.zip` from the live files plus `support.js` and `_blob/`. Upload it to that canvas's folder in project-latest, and move the old zip to "files to delete". Updates never depend on these snapshots.

## 8. Report back

Keep the report short:

- What changed on the canvas.
- The update id and its folder, with the number of previews, boards and blobs.
- The ledger row that was added, and any earlier rows marked as changed or superseded.
- Anything that couldn't be rendered or exported.
- Open decisions for the user.
