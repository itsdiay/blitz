# Design handoff

Shared contract between design (Claude Design) and development (coding agent).

**Authority:** this file wins when it disagrees with a skill. Design owns section folders and Design notes. Development owns Status, Done, Commit / PR, and Dev notes only. Never reorder or delete ledger rows. Never trash Drive files — move retired files to the files-to-delete folder. Neither side rewrites the instructions above the ledger on its own: if the layout changes, design gives the user text for the developer side to paste. When replacing this file, keep the other side's formatting; if a stray duplicate README can't be moved, merge its rows and ask the user to move it.

## How updates work

1. Design edits and publishes the canvas only. Feedback rounds stay on the canvas and in a "Waiting for handoff" list until the user says the work is ready.
2. On handoff, design creates one numbered sync (`Sync <D Mon> #<n>`) and **one dated folder per app section** the sync touches (slug = section only, e.g. `admin-evals`), never one per feature, message, or board. Same-sync folders never cover the same pages, so they can be built in parallel.
3. Design appends one ledger row per section folder (⬜ To do), with Design notes starting with the sync tag and change ids (C1…). While a row is still ⬜, design may revise that folder in place and add a new sync tag to the row. Design never changes a folder once Status is 🟡, ◐, or ✅.
4. Development re-downloads the folder right before starting, sets 🟡 In progress, builds from `boards/` (and shared `backend.md` once when linked), re-reads `changes.md` if a newer sync tag appeared, evaluates side by side against `previews/`, then marks ✅ Done or ◐ Partly done with Commit / PR and Dev notes.

## Folder layout

```text
YYYY-MM-DD-NN-<section-slug>/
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

## Ledger

| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
