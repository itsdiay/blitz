# Recipe: Grok ↔ Claude design handoff

End-to-end flow: **Claude Design** publishes visual updates into a **Google Drive** handoff folder (README ledger + dated update folders); a **Grok** coding agent (or other Cursor agent with Blitz) watches that ledger and implements each update with `implement-design`.

This is not “install a Claude plugin” alone. The plugin is one piece. The recipe covers Drive layout, the designer plugin, connectors, and the agent-side skill/rule so coding agents actually pick up work.

```text
Claude Design canvas
        │ publish + export
        ▼
Google Drive handoff/
  README.md  (ledger)
  YYYY-MM-DD-NN-<slug>/  (prompt, boards/, shots.json, previews/)
        │
        ▼
Grok / Cursor agent
  Blitz implement-design skill (+ always-on rule)
  builds app UI from boards/; side-by-side vs previews/
```

## What it sets up

1. **Google Drive** handoff tree: handoff root with ledger `README.md`, per-canvas snapshot folders under project-latest, and a files-to-delete folder (never trash).
2. **Claude plugin** `design-sync` so the designer’s Claude follows the canvas → publish → update-folder → ledger loop.
3. **Connectors** so Claude can read/write Drive (and the coding agent can too, or receive a handed-over folder).
4. **Agent side:** Blitz `implement-design` skill, the always-on `implement-design` rule, and a skills-index line so Grok loads the workflow when a handoff update appears.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/.claude-plugin/plugin.json`](templates/.claude-plugin/plugin.json) | Claude plugin manifest |
| [`templates/skills/design-sync/SKILL.md`](templates/skills/design-sync/SKILL.md) | Designer-side handoff skill (placeholders for folder/canvas ids) |
| [`templates/handoff-README.md`](templates/handoff-README.md) | Seed ledger README to upload as the handoff root `README.md` |

Developer-side skill and rule already ship in this Blitz plugin: [`skills/implement-design/SKILL.md`](../../skills/implement-design/SKILL.md), [`rules/implement-design.mdc`](../../rules/implement-design.mdc).

## Prerequisites

- Google account / Shared Drive the designer and the coding agent can both reach.
- Claude with plugins (Pro, Max, Ultra, Team, or Enterprise). See [Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude).
- Google Drive connector available to Claude (and, if the coding agent reads Drive directly, to that agent host too).
- Product Claude Design canvases (or a plan to create them) and a short **canvas map** doc listing which canvas owns which area.
- Blitz installed for the coding agent (`~/.cursor/plugins/local/blitz` or equivalent), or the `implement-design` skill/rule copied into the app repo.
- Owner approval before connecting Drive or sharing org plugins.

## Secrets and where they live (names only)

No API secrets ship in this recipe. Drive OAuth lives in Claude’s (and the agent host’s) connectors. Folder ids in the skill are identifiers — use your own; never commit another project’s ids into a public fork.

## Ordered steps

### A. Google Drive folders

Create (or reuse) this tree. Record every folder id for the placeholders table in step C.

```text
<product>-design/
├── handoff/                    → <handoff folder id>
│   └── README.md               (seed from templates/handoff-README.md)
├── project-latest/             → <project-latest folder id>
│   ├── <canvas-a>/             → <snapshot folder id> …
│   └── <canvas-b>/
└── files-to-delete/            → <files-to-delete folder id>
```

Rules:

- **Handoff** holds only the ledger `README.md` and dated update subfolders (plus any legacy flat rows you still list in the ledger).
- **project-latest** holds optional full-canvas snapshot zips when someone asks — never as part of a normal update.
- **files-to-delete** is the only place replaced files go. Never trash.
- Share the parent (or each folder) with every designer Claude account and every coding-agent identity that must read or write it.

Upload [`templates/handoff-README.md`](templates/handoff-README.md) as `handoff/README.md` (empty ledger table ready for the first row).

### B. Canvas map doc

Write a short project doc (in Drive or the repo) that lists:

- Each canvas name, slug, and which product area it owns
- The Drive folder ids from step A
- Brand / sample-data rules (synthetic data only; no personal or health data)

Point the design-sync skill at that doc as `<project canvas map doc>`.

### C. Fill the Claude plugin template

1. Copy this recipe’s `templates/.claude-plugin/` and `templates/skills/` into a working folder, for example `design-sync-plugin/`.
2. In `skills/design-sync/SKILL.md`, replace every placeholder:

   | Placeholder | Fill with |
   | --- | --- |
   | `<project canvas map doc>` | Title/path of the canvas map doc |
   | `<canvas name>` / `<canvas slug>` | One table row per canvas |
   | `<snapshot folder id>` | Drive id for that canvas’s project-latest subfolder |
   | `<handoff folder id>` | Drive id of `handoff/` |
   | `<project-latest folder id>` | Drive id of `project-latest/` |
   | `<files-to-delete folder id>` | Drive id of `files-to-delete/` |
   | `<product>` | Short slug for snapshot zip names |
   | `<local handoff root>` | Local path Claude uses while assembling an update |

3. Keep `plugin.json` name/`description` aligned with the skill (or rename both together for a product-specific package).

### D. Package and install the Claude plugin

Anthropic accepts a folder, `.zip`, or `.plugin` file as long as the archive holds one `.claude-plugin/plugin.json` ([Plugins overview](https://claude.com/docs/plugins/overview)).

```bash
cd design-sync-plugin
zip -r ../design-sync.plugin.zip .claude-plugin skills
```

Install on claude.ai / desktop ([Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)):

1. Open **Customize** (web: [claude.ai/customize](https://claude.ai/customize)). Desktop: **Plugins**, or **Customize → Plugins**.
2. **Plugins** tab → **Add → Upload plugin** → upload the zip/folder.
3. Confirm the plugin lists. Connect **Google Drive** under Connectors if it is not already Connected (this template does not bundle a connector; Drive is usually account-level).
4. Cowork: open the Cowork tab first, then Customize, when installing from there.

Claude Code (same Claude account, v2.1.273+): plugins sync on session start; run `/reload-plugins` or restart. Account → local only. Marketplace `/plugin install` applies only after you publish the plugin to a git marketplace — otherwise prefer upload + sync ([Install and manage plugins](https://code.claude.com/docs/en/plugins/install)).

Team/Enterprise Owners may hide Upload; ask an Owner rather than guessing another path.

### E. Agent side (Grok / Cursor + Blitz)

The coding agent does **not** use the Claude plugin. It consumes the Drive handoff.

1. **Install Blitz** for that agent (this repo as a Cursor plugin), or ensure these files are available:
   - Skill: `skills/implement-design/SKILL.md` (+ `references/checklist.md`)
   - Rule: `rules/implement-design.mdc` (`alwaysApply: true` in Blitz)
2. **App repo skills index** (recommended): add an always-on `.cursor/rules/skills-index.mdc` line:

   ```markdown
   - `implement-design` — handoff ledger `README.md`, update folder, `.dc.html` boards, or UI that must match a spec (build from `boards/`; side-by-side vs `previews/`)
   ```

3. **Drive access for the agent:** connect Google Drive (or equivalent) on the agent host so it can read the handoff folder and update the ledger, **or** have an orchestrating agent download one update folder and pass it to a coding agent that has no Drive. The skill allows both; ledger Status / Done / Commit / PR / Dev notes must stay accurate either way.
4. **How the agent “listens”:** there is no webhook. On a design-implement request (or a routine that polls the ledger), the agent:
   - Opens handoff `README.md` first
   - Triages ❔ rows if needed
   - Takes the oldest ⬜ with Depends-on satisfied
   - Sets 🟡, builds from `boards/`, compares to `previews/`, marks ✅ / ◐
5. Tell the owner (and designers) the handoff folder URL and that coding work starts from ledger rows, not from chat screenshots alone.

### F. Safety rules (keep as-is)

- Synthetic sample data only in fixtures and boards. No personal data or PHI in Drive, prompts, PRs, or screenshots.
- Never trash Drive files; move replacements to files-to-delete.
- Pixel fidelity is the default for `implement-design` unless the owner lowers it.
- Do not invent layout from `previews/` when `boards/` exist.

## How to verify it works

- [ ] Drive tree exists; handoff `README.md` ledger is readable by designer and agent identities.
- [ ] Claude plugin appears under Customize → Plugins; `/` shows `design-sync`.
- [ ] Drive connector shows Connected for the designer Claude account.
- [ ] A small canvas edit → publish → new update folder + ledger ⬜ row appears in Drive.
- [ ] Grok/Cursor with Blitz loads `implement-design` (rule or skills-index) when pointed at the handoff.
- [ ] Agent can mark the row 🟡 → build from `boards/` → ✅ with a Commit / PR note (or ◐ with a Dev note).
- [ ] Replacing a file moves the old copy to files-to-delete; exactly one handoff `README.md` remains.

## How to undo it

1. Remove the Claude plugin (Customize → Plugins → Remove); disable synced copies in Claude Code if present.
2. Disconnect Drive from Claude / the agent host only if nothing else needs it.
3. Archive or stop sharing the Drive folders if the owner asks; prefer files-to-delete over trash.
4. Remove the skills-index line / local copies of `implement-design` only if the app no longer does design handoffs. Leave Blitz installed if other skills remain.
