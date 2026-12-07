# Design handoff

Shared contract between design (Claude Design) and development (coding agent).

**Authority:** this file wins when it disagrees with a skill. Design owns update folders and Design notes. Development owns Status, Done, Commit / PR, and Dev notes only. Never reorder or delete ledger rows. Never trash Drive files — move retired files to the files-to-delete folder.

## How updates work

1. Design publishes a canvas change, then creates one dated update folder under this handoff root.
2. Design appends a ledger row (⬜ To do) below.
3. Development takes the oldest ⬜ whose Depends-on rows are done, sets 🟡 In progress, builds from that folder's `boards/` (not from `previews/` alone), evaluates side by side against `previews/`, then marks ✅ Done or ◐ Partly done with Commit / PR and Dev notes.

## Update folder layout

```text
YYYY-MM-DD-NN-<slug>/
├── prompt.md
├── shots.json
├── fixtures.json          # synthetic sample data only
├── previews/<Board>.png
└── boards/
    ├── *.dc.html
    ├── support.js
    └── _blob/<id>
```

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
