---
name: reflect
description: >-
  After a session or incident, mine corrections, late discoveries, skipped
  checks, and skills that should have fired for lessons that will still hold
  in six months. Prefer a structural fix over a skill edit. Present
  Accepted, Rejected, and Backlog, and wait for approval. Use for /reflect
  or a postmortem on the work you just did.
---

# Reflect

Mine the session you just finished for lessons that will still be true in six months, then pick the fix that makes each mistake hardest to repeat.

This skill ships in Blitz. The fix lands where the mistake lives: the app repo for product code, this plugin for a Blitz skill or rule that every app hits. Do not edit a skill when a lint rule can name the right alternative.

A skill-edit-only pass is the last resort here, not the method.

## Mine

Read the session for these, and quote the evidence (the user's correction, the command that failed, the skill you opened late):

1. Corrections the user gave.
2. Quirks you had to discover by trying.
3. Context that was already in the repo, a tool, or a skill, and that you fetched late or never.
4. Checks you skipped, or ran on a substitute instead of the real artifact (a cropped shot, a mock, a typecheck that missed the file). The app's installed `verify` and `shot` (`.cursor/skills/verify`, `.cursor/skills/shot`; [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) if they are not installed yet) and `/pull-request` evidence are the usual misses.
5. Skills that matched the task and were not opened. Descriptions live on `/visual-qa`, `/state-map`, `/web-perf-investigate`, `/go-deeper`, `/bro`, `/feature-map`, `/data-map`, `/pull-request`, `/setup-local-dev`.

## Keep or drop

Keep a lesson that will still hold in six months: a second writer of the same fact, a bad state the types allow, a check that does not run on the real artifact, a skill the agent cannot see when it should.

Drop one-offs and drifting details: a line number, a temporary flag, this PR's typo, a person's preference about one review, a transient outage. Those go in **Rejected** with the reason. Do not promote them to a rule.

## Level

Walk this list from the top. Stop at the first level that removes the mistake. In the writeup, say why each higher level does not fit. "A doc edit is faster" is not a reason.

1. **Restructure.** One owner, one supported path, hide the internals, one source of truth, delete the copyable dead pattern. The old path is gone.
2. **Types.** The bad state does not typecheck. Show that on the real mistake.
3. **Lint or CI.** The error names the right alternative. The check fails on a fixture cut from the real mistake (the real diff or a minimal copy of that code), and passes after the fix.
4. **Behavior test.** Fails on the old behavior, passes after. Same bar as `/state-map`: run the failing side before you fix. Use the repo's runner. In an app, `yarn verify` when `.cursor/skills/verify` exists ([grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) if it does not). In this plugin, `node --test`.
5. **Cursor rule.** An always-on or glob rule, only when the code cannot express it. App quirk: `.cursor/rules/<name>.mdc` in that app ([repo-rules](../../rules/repo-rules.mdc)). A convention every Blitz app hits: `rules/*.mdc` in this plugin.
6. **Skill or doc.** A `SKILL.md` change, including a description tuned so the skill fires next time, or a README line. Last.

Prove a new check on the real past mistake. A green test you never saw fail does not count. A rule or a skill edit has no fake unit test; the writeup quotes the miss.

## Present, then wait

Post this and stop. Do not edit in the same turn.

```markdown
## Accepted
- Problem: <what happened, with the quote or the failing command>
- Fix: <the change>
- Level: restructure | types | lint | test | rule | skill
- Why not higher: <why each level above this one does not remove the mistake>

## Rejected
- <candidate>: <one-off, drifting, already enforced, or no evidence>

## Backlog
- <durable, and not in this round>: <why it waits>
```

**Accepted** is what you recommend applying. **Rejected** is dropped on purpose. **Backlog** is real and durable, and too big for a small commit or blocked on a person. Do not park rejects in Backlog.

Wait for approval. The user names which Accepted items to apply. "Do them all" applies every Accepted item. Silence is not approval. A correction moves an item; present the list again and wait.

## Apply

After approval, one small commit per item. The message names the level and the mistake. Do not mix a lint rule and a skill tweak in one commit. Do not apply a Backlog item. Do not apply something the user dropped.

If this workspace is Blitz and the fix belongs in an app, leave it on Backlog with the target repo. Do not restructure the plugin to stand in for that app.

## Do not

- Edit the skill that should have fired when a type or a lint can make the mistake impossible.
- Add a check that passes on the first run and call that proof.
- Write a lesson that names today's file layout, a person, or a one-time incident.
- Apply the list in the turn that presents it.
