---
name: recipes
description: >-
  Find and follow a one-time setup runbook (recipe) for a multi-tool flow
  or a stack. Use when the user asks to set up Grok Linear↔Slack, a
  Claude↔repo↔Grok design handoff, a relay Worker, a Yarn monorepo,
  GCP/GKE, Railway, the cloud-agent toolkit, or a database change
  review (PR section plus throwaway-Postgres migration CI) — not for
  day-to-day coding workflows.
---

# Recipes

A recipe is a one-time setup runbook. It is not a skill you keep loading every turn.

1. Open [recipes/README.md](../../recipes/README.md) for what a recipe is and the index table.
2. Open the matching `recipes/<name>/RECIPE.md`.
3. Copy templates from that recipe's `templates/` folder. Fill placeholders. Do not invent a parallel design.
4. Follow the ordered steps, then the verify section. Use undo only when tearing the setup down.

Do not deploy, call live APIs, or create accounts unless the person running the recipe asked for that and approved spending or infra changes.
