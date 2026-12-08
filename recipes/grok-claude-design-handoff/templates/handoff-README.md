# Design handoff

Shared contract between design (Claude Design) and development (coding agent). Live path in the app repo: `.design/handoff/updates/`.

**Authority:** this file wins when it disagrees with a skill. Design owns section folders and Design notes (and may set ⏭ Superseded on ⬜ / ❔ rows). Development owns Status, Done, Commit / PR, and Dev notes only. Never reorder or delete ledger rows. Edit this file in git only. Neither side rewrites the instructions above the ledger on its own: if the layout changes, design gives the user text for the developer side to paste.

## How updates arrive

1. Design edits and publishes the canvas only. Feedback rounds stay on the canvas and in a "Waiting for handoff" list until the user says the work is ready.
2. On handoff, design creates one numbered sync (`Sync <D Mon> #<n>`) and **one dated folder per app section** the sync touches (slug = section only, e.g. `admin-evals`), never one per feature, message, or board. Same-sync folders never cover the same pages, so they can be built in parallel.
3. Each sync lands as a branch `design/sync-<d>-<mon>-<n>` with one commit and a docs-only PR touching only `.design/handoff/updates/`. CI should skip `.design/**`. Developers build only from `main` after that PR merges. Pull `main` before starting a folder.
4. Design appends one ledger row per section folder (⬜ To do), with Design notes starting with the sync tag and change ids (C1…). While a row is still ⬜, design may revise that folder in place in a later sync PR and add a new sync tag to the row. Design never changes a folder once Status is 🟡, ◐, or ✅ — those changes arrive as a new update with "Replaces:".
5. Development pulls `main` right before starting, sets 🟡 In progress, builds from `boards/` (and shared `backend.md` once when linked), re-reads `changes.md` if a newer sync tag appeared, evaluates side by side against `previews/`, then marks ✅ Done or ◐ Partly done with Commit / PR and Dev notes. Status edits ride in the build PR; 🟡 may go in that PR or straight to `main`.

## Folder layout

```text
.design/handoff/updates/
├── README.md                          # this file: instructions + ledger
└── YYYY-MM-DD-NN-<section-slug>/
    ├── prompt.md              # header: Update, Sync, Section, Canvas, Changes, Backend, Depends on, Replaces
    ├── changes.md             # Id | Sync | Change | Pages | Boards | Depends on / Replaces
    ├── backend.md             # only in the sync's first folder when there is shared backend work
    ├── shots.json
    ├── fixtures.json          # synthetic sample data only
    ├── previews/<Board>.png
    └── boards/
        ├── *.dc.html
        ├── support.js
        └── _blob/<id>
```

Other folders in the same sync link to that `backend.md` instead of repeating it.

## Status marks

| Mark | Meaning |
| --- | --- |
| ❔ | Not checked |
| ⬜ | To do |
| 🟡 | In progress |
| ◐ | Partly done |
| ✅ | Done |
| ⏭ | Superseded |

## Updating the ledger

- **Developer side** edits only Status, Done, Commit / PR, and Dev notes.
- **Design side** appends rows and edits Update, What, Canvas, and Design notes; may set ⏭ Superseded on ⬜ / ❔ rows.
- Each row is one line. On conflict, rebase on `main` and keep both sides' cells.
- If an older Drive (or other shared-storage) folder was used before, treat it as a read-only archive for legacy rows; do not write there.

## Ledger

| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
