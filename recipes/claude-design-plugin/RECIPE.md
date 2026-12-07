# Recipe: Claude design-sync plugin

Sets up the designer-side Claude plugin that publishes handoff **update folders** and the handoff **README ledger** consumed by Blitz `skills/implement-design`.

## What it sets up

A Claude plugin named `design-sync` with:

- [`.claude-plugin/plugin.json`](templates/.claude-plugin/plugin.json)
- [`skills/design-sync/SKILL.md`](templates/skills/design-sync/SKILL.md) — the canvas → publish → update-folder → ledger loop

After install, the designer's Claude follows that skill when editing product canvases. Coding agents keep using Blitz `implement-design` on the shared handoff folder.

## Prerequisites

- Access to Claude with plugins (paid plan per Anthropic: Pro, Max, Ultra, Team, or Enterprise). See [Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude).
- Shared handoff storage the designer and developers can both reach (typically Google Drive via a Claude connector).
- Canvas map / project doc that lists canvases and folder ids (you will paste those into the skill as placeholders).
- Owner approval before connecting Drive or sharing org plugins.

## Secrets and where they live (names only)

This recipe does not ship API secrets. Connector auth (for example Google Drive) lives in the Claude account's connectors. Folder ids in the skill are **identifiers**, not secrets — still replace them with your own placeholders; never commit another project's ids into a public fork without scrubbing.

## Ordered steps

### 1. Copy the template and fill placeholders

1. Copy `templates/` to a working folder, for example `design-sync-plugin/`:

   ```text
   design-sync-plugin/
   ├── .claude-plugin/plugin.json
   └── skills/design-sync/SKILL.md
   ```

2. In `skills/design-sync/SKILL.md`, replace every placeholder, including:

   | Placeholder | Fill with |
   | --- | --- |
   | `<project canvas map doc>` | Path or title of your canvas map doc |
   | `<canvas name>` / `<canvas slug>` | One row per canvas |
   | `<snapshot folder id>` | Drive folder id for that canvas's snapshots |
   | `<handoff folder id>` | Drive folder that holds `README.md` + update subfolders |
   | `<project-latest folder id>` | Snapshot root folder |
   | `<files-to-delete folder id>` | Folder used instead of trashing |
   | `<product>` | Short product slug used in snapshot zip names |
   | `<local handoff root>` | Local path Claude uses while assembling an update |

3. Optionally rename the plugin in `plugin.json` if you need a product-specific package name; keep the skill folder name in sync with how you want `/plugin-name:skill` to read in Claude Code.

### 2. Package as a zip

Anthropic accepts a folder, a `.zip`, or a `.plugin` file. Zip either the plugin folder itself or its contents; both work as long as the archive holds one `.claude-plugin/plugin.json` ([Plugins overview](https://claude.com/docs/plugins/overview)).

Example from the parent of the plugin folder:

```bash
cd design-sync-plugin
zip -r ../design-sync.plugin.zip .claude-plugin skills
# or: zip -r ../design-sync.plugin.zip .
```

Do not include secrets, Drive exports, or canvas dumps in the zip — only the plugin metadata and skill markdown.

### 3. Install in claude.ai / Claude desktop (Chat and Cowork)

Steps from Anthropic's current docs ([Plugins overview](https://claude.com/docs/plugins/overview), [Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)):

1. Open **Customize** in the left sidebar (on the web: [claude.ai/customize](https://claude.ai/customize)). In the desktop app, if the sidebar shows **Plugins**, open that; if it shows **Customize**, open Customize → Plugins.
2. Open the **Plugins** tab.
3. Choose **Add → Upload plugin**.
4. Upload the folder or the `.zip` / `.plugin` file from step 2.
5. Confirm the plugin appears under your plugins. Connect any bundled connectors it needs (this template has none; Drive is usually a separate connector on the account).
6. In **Cowork**, open the Cowork tab first, then Customize, if you are installing from there (help center note).

Plugins you add are saved to your Claude account for that organization, so they are available in chat, Cowork, and (when signed in with the same account) Claude Code sync.

**Team / Enterprise:** an Owner may restrict uploads, marketplaces, or require scanning. If **Upload plugin** is missing, ask an Owner — do not guess an alternate UI path.

### 4. Use from Claude Code

Two supported paths (do not mix their mental models):

**A. Synced from the Claude account** ([Use plugins in Claude](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)):

- Sign in to Claude Code with the same Claude account that has the plugin.
- Needs Claude Code **v2.1.273 or later** for account sync.
- Plugins sync once each time Claude Code starts. Run `/reload-plugins` in the session to load, or restart Claude Code.
- Sync is one-way (account → local). Plugins installed only via the Claude Code CLI are **not** written back to the claude.ai account.

**B. Marketplace / CLI install** ([Install and manage plugins](https://code.claude.com/docs/en/plugins/install)):

- For a plugin published in a marketplace you added: `/plugin install <plugin>@<marketplace>`, review the details pane, choose user / project / local scope, then follow the install summary (`Plugin is now active.` or `/reload-plugins`).
- This recipe's zip is an **upload** to claude.ai first; CLI marketplace install applies only after you put the plugin in a git marketplace repo and add that marketplace. If you have not done that, prefer path A.

If a UI label differs slightly between web and desktop (Plugins vs Customize → Plugins), follow the overview's branching note rather than inventing clicks.

### 5. Point developers at Blitz `implement-design`

Developers do not need this Claude plugin. They need the shared handoff folder and Blitz [`skills/implement-design`](../../skills/implement-design/SKILL.md). When the designer side is missing, that skill points back here.

## How to verify it works

- [ ] Plugin appears under Customize → Plugins after upload.
- [ ] In chat, `/` lists the `design-sync` skill (or `plugin-name:design-sync`).
- [ ] Asking Claude to change a canvas and hand off an update causes it to read the skill and write an update folder + ledger row (with Drive connected).
- [ ] A coding agent using `implement-design` can open the new ledger row and build from `boards/` + `shots.json`.
- [ ] Claude Code (same account, supported version) shows the plugin after sync / `/reload-plugins`.

## How to undo it

1. Customize → Plugins → open the plugin → menu → **Remove** ([Plugins overview](https://claude.com/docs/plugins/overview)).
2. In Claude Code, disable or uninstall the synced/local copy via `/plugin` (Installed tab) if it remains.
3. Delete local zip / working copies of the plugin template if you no longer need them.
4. Leave handoff Drive data in place unless the owner asks to archive it; do not trash — move retired files to the files-to-delete folder per the skill.
