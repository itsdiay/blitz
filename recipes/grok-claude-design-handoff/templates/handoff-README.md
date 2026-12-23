# Design handoff

Shared contract between design (Claude Design) and development (coding agent). Live path in the app repo: `.design/handoff/updates/`.

**Authority:** this file wins when it disagrees with a skill. Design owns section folders and Design notes (and may set ⏭ Superseded on ⬜ / ❔ rows). Development owns Status, Done, Commit / PR, and Dev notes only. Never reorder or delete ledger rows. Edit this file in git only. On a normal sync, neither side rewrites the instructions above the ledger. When the handoff layout or workflow changes, design may update "How updates arrive", "Folder layout", "Status marks", and "Updating the ledger" in the sync PR, say so in the PR body, and give the user a short note for the developer side to update `implement-design`. Development does not rewrite those sections on its own.

## How updates arrive

1. Design edits and publishes the canvas only. Feedback rounds stay on the canvas and in a "Waiting for handoff" list until the user says the work is ready.
2. On handoff, design creates one numbered sync (`Sync <D Mon> #<n>`) and **one dated folder per app section** the sync touches (slug = section only, e.g. `admin-evals`), never one per feature, message, or board. Same-sync folders never cover the same pages, so they can be built in parallel.
3. Each sync is one commit (sync tag in the subject, ledger edit in that same commit) on a branch `design/sync-<d>-<mon>-<n>` and a docs-only PR. The PR touches only `.design/handoff/updates/` (and a pointer README, if the repo has one, only when its pointer changes). CI should skip `.design/**`. While that PR has not been merged to `main`, a later sync for the same batch revises the folder on that same branch (a new commit with the new sync tag) instead of opening a second PR. Developers build only from `main` after that PR merges. Pull `main` before starting a folder. `.github/workflows/design-screenshots.yml` shows the sync's previews in the PR description; neither side edits that section by hand.
4. Design appends one ledger row per section folder (⬜ To do), with Design notes starting with the sync tag and change ids (C1…). Design may revise that folder in place only while its sync PR has not been merged to `main`. A ⬜ row already on `main` is not revised in place: the next sync is a new folder with "Replaces:", unless the user explicitly says to put the update into that merged batch. Even then, design never changes a folder whose status is 🟡 In progress, ◐ Partly done, or ✅ Done.
5. Development collects every actionable ⬜ To do row on `main` (skipping deferred/won't-do rows), spins off parallel processes in isolated worktrees across unblocked updates (followed by `Depends on` waves), and ships **one PR per update (`YYYY-MM-DD-NN-<section-slug>`)**. Each worker pulls `main` right before starting, sets 🟡 In progress on only its own row, builds from `boards/` (and shared `backend.md` once per sync when linked), re-reads `changes.md` if a newer sync tag appeared, uploads screenshots under `pr-<update-id>/...`, evaluates side by side against `previews/`, then marks ✅ Done or ◐ Partly done with Commit / PR and Dev notes. Status edits ride in the build PR; 🟡 may go in that PR or straight to `main`.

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
- **Design side** appends rows and edits Update, What, Canvas, and Design notes; may set ⏭ Superseded on ⬜ / ❔ rows. A revise-in-place (unmerged sync PR, or a merged batch the user explicitly named) adds the new sync tag and change ids to that row's Design notes and changes nothing else in the row.
- Each row is one line. On conflict, rebase on `main` and keep both sides' cells.
- If an older Drive (or other shared-storage) folder was used before, treat it as a read-only archive for legacy rows; do not write there.

## Ledger

| Update | What | Canvas | Status | Done | Commit / PR | Design notes | Dev notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
