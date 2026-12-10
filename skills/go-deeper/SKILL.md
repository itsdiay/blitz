---
name: go-deeper
description: >-
  Make a task deeper, not bigger. Before doing it, name the professional
  move the user did not ask for, the raw source, the methods and tools, and
  the external check, then rewrite the prompt to that standard and wait for
  acceptance. Use for /go-deeper or when the ask would ship on a summary.
---

# Go deeper

Raise the standard of evidence for the task in front of you. The outcome stays the one the user asked for. The work gets closer to what a top professional would accept as proof.

This skill ships in Blitz. It does not install into an app. It runs before you do the task, in chat.

`/bro` is how you explain a thing. This skill is how you aim the task before any of that.

## When

- `/go-deeper` or `/go-deeper <task>`.
- The ask would be answered from a blog post, a dashboard summary, or a recollection, when a primary source is sitting there.
- You are about to widen the task into a second project. Stop and use this skill instead of adding scope.

## Order

Do not edit, test, or run the task in this turn. Reading the source so you can name it is allowed. Doing the work is not.

1. **The professional move.** What a top person in this field would do here that the user is not asking for. One concrete action, not a list of disciplines.
2. **The raw source.** The earliest material they would open, instead of an already-digested summary. The schema file, the trace, the design file, the production row, the spec. Name the path or the tool that holds it. A recap of that source does not count.
3. **Methods and tools.** The specific ones they would use. If a Blitz skill already is that method, name it and do not restate it: `/visual-qa` for shift and broken widths, `/web-perf-investigate` for interaction lag, `/state-map` for illegal states, `/feature-map` and `/data-map` for what the app already is, the app's installed `shot` (`.cursor/skills/shot`; [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) when it is not installed yet) and `/pull-request` for evidence a reviewer can open.
4. **Who else can show it is right.** Something other than you and other than the user. A test that fails before the fix, a measurement, a trace, a screenshot of the running app, a real user's path. "I checked" is not this step.
5. **Rewrite the prompt.** Same outcome, higher standard. The rewrite names the raw source, the method, and the external check. It asks for exactly that.
6. **Wait.** Stop. The user accepts the rewritten prompt, edits it, or declines. Silence is not acceptance. On a decline, do the original ask. On an edit, show the new prompt and wait again.

After they accept, do the rewritten prompt. When it names a skill, follow that skill.

## Deeper, not bigger

Point 1 may be a different project. Say it there. Leave it out of the rewritten prompt unless the original outcome is false without it.

A settings page that "feels janky" stays a settings-page fix. It does not become a performance program, a redesign, and a state-map of the whole app. The professional split (shift vs input delay) goes into the prompt because the outcome is "this page feels right" and the two causes need different proof.

## Shape

Labeled example. Copy the shape, not the settings page.

```markdown
1. A top front-end engineer would separate a layout shift from a slow click before changing code. You asked to "make settings less janky," which skips that split.
2. Raw source: a cold load of `/settings` with cache disabled, and the layout-shift entries from that load. Not a Lighthouse score.
3. Methods: `/visual-qa layout-shift` for movement, `/web-perf-investigate` only if a control is slow and nothing moves. Playwright already in the repo. Slow 3G, mobile and desktop.
4. External check: a before and after video of the shift on `pr-screenshots`, and the perf harness before/after table if there is lag.

Rewritten prompt:
On `/settings`, find layout shifts with `/visual-qa layout-shift` (cache disabled, Slow 3G, mobile and desktop, including after the save click). Fix causes (reserved boxes, image dimensions, tabular-nums). Prove each fix with a before and after video. If a control is slow and nothing moves, follow `/web-perf-investigate` and report the before/after table. Do not redesign the page.
```

## Do not

- Start the work in the turn that asks for acceptance.
- Change the outcome into a larger project inside the rewritten prompt.
- Name a summary (a blog, a score, a secondhand recap) as the raw source when the primary artifact is available.
- Invent a method this repo already has a skill for.
- Treat your own confidence as the external check.
