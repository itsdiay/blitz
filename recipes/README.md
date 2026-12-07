# Recipes

A **recipe** is a one-time setup runbook for a specific **flow** (not just a technology): create the folders or apps, deploy the relays, fill the placeholders, wire the webhooks, install the skills or rules the agent needs, verify, done. It is not a skill. Skills are loaded often and apply broadly; recipes are followed once (or rarely) to stand a system up.

Each recipe lives at `recipes/<name>/RECIPE.md`. Templates it deploys sit next to that file under `templates/`.

Recipe names describe the flow (who talks to whom), not a single product. Example: `grok-claude-design-handoff` is Claude Design → Google Drive → Grok coding agent, not “install a Claude plugin” alone.

## How to use a recipe

1. Open `recipes/<name>/RECIPE.md`.
2. Fill every placeholder (`<agent>`, `<team key>`, `<owner>`, …) for your project. Never leave a production id or secret in the templates you commit elsewhere.
3. Follow the ordered steps end to end (infra, product config, agent host, and the skills/rules the agent needs). Do not skip verify.
4. Use the undo section if you need to tear it down.

When someone asks to "set up" Slack↔Linear, a design handoff, a GitHub read-only clone, a relay Worker, or similar one-shot wiring, read [skills/recipes/SKILL.md](../skills/recipes/SKILL.md), then this index, then the matching recipe.

## Index

| Recipe | Flow |
| --- | --- |
| [`grok-linear-slack-agent`](grok-linear-slack-agent/RECIPE.md) | Slack ↔ Grok ↔ Linear: agent Slack app, Cloudflare relay Workers, ticket-from-Slack, Linear pipeline routines, locks, PR review, Slack thread updates |
| [`grok-claude-design-handoff`](grok-claude-design-handoff/RECIPE.md) | Claude Design → Google Drive handoff ledger → Grok `implement-design`: Drive folders, Claude plugin, agent skill/rule so coding agents pick up updates |
| [`grok-github-read-token`](grok-github-read-token/RECIPE.md) | Grok Bot ↔ GitHub read-only: fine-grained PAT, secrets-manager fetch, per-owner credential helper, persistent local clones for `git`/`rg` triage |
