# Recipes

A **recipe** is a one-time setup runbook for a specific thing: create the app, deploy the relay, fill the placeholders, wire the webhook, verify, done. It is not a skill. Skills are loaded often and apply broadly; recipes are followed once (or rarely) to stand a system up.

Each recipe lives at `recipes/<name>/RECIPE.md`. Templates it deploys sit next to that file under `templates/`.

## How to use a recipe

1. Open `recipes/<name>/RECIPE.md`.
2. Fill every placeholder (`<agent>`, `<team key>`, `<owner>`, …) for your project. Never leave a production id or secret in the templates you commit elsewhere.
3. Follow the ordered steps. Do not skip verify.
4. Use the undo section if you need to tear it down.

When someone asks to "set up" Slack, Linear, a design plugin, or similar one-shot wiring, read [skills/recipes/SKILL.md](../skills/recipes/SKILL.md), then this index, then the matching recipe.

## Index

| Recipe | Sets up |
| --- | --- |
| [`slack-linear-agent`](slack-linear-agent/RECIPE.md) | Agent-owned Slack app + relay Worker, Slack→Linear ticket flow, Linear agent pipeline (labels, statuses, locks, routines, playbook) |
| [`claude-design-plugin`](claude-design-plugin/RECIPE.md) | Claude plugin that publishes design handoff update folders and the README ledger consumed by `implement-design` |
