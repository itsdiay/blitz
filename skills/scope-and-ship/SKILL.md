---
name: scope-and-ship
description: >-
  Take a task from request to open pull request in one run: scope it, define
  a testable "done", plan the units, build and verify each one, then open the
  PR and get its checks passing. Use for /scope-and-ship, "scope this and
  build it", "take this all the way to a PR", or a large or unusual change no
  narrower skill covers.
---

# Scope and ship

Scope the task, do all of it, and hand back a pull request. One run, with no approval stop between the plan and the work.

This skill ships in Blitz. It does not install into an app.

To stop for approval first, use `/in-your-own-words` (did you understand me?) or `/go-deeper` (is the standard high enough?).

## Required outcomes

The run is finished only when all four are true:

1. **Scoped.** "Done" is written as something that can be checked and fail, with what is in and what is out.
2. **Built.** Every unit in the plan is done. None is left as a follow-up unless the user agreed to it.
3. **Proven.** "Done" was checked on the real product or artifact, and the result is recorded.
4. **In a PR.** The pull request is open, its description carries the scope and the proof, and its checks pass.

A plan, a local branch, or a PR with failing checks is not the end. If something outside your control blocks an outcome, say which one, what blocks it, and what you need. Never report it as done.

Invoking this skill is the user's ask to push a branch and open a PR. It is not permission to merge or to push to `main`.

## When to stop and ask

Keep going through anything that can be undone. Stop only for:

- a step that cannot be undone, such as deleting data, changing production, or messaging someone outside the team;
- two readings of the request that lead to different products, when the code and the conversation do not settle it;
- access you do not have.

Ask one question with a recommendation, and continue with the parts that do not depend on the answer.

## 1. Scope

Read the code and the raw source first. Then post this in chat and keep going:

- **Done means:** one or more checks that can fail. "Export downloads a CSV with every order, tested at 10,000 rows", not "export works".
- **In / out:** what this PR changes, and the nearby things it leaves alone.
- **Unknowns:** what could break the plan, riskiest first.
- **Rigor:** more checks where a mistake is expensive or hard to reverse, fewer where it is cheap.

## 2. Plan

- Split the work into units that can each be verified alone. Put the riskiest unknown first.
- Set up the check before the change, and record what it says today, so the result reads as old against new.
- Run `/architect` for a structural decision that is expensive to reverse. Skip it when the shape is settled.
- When a Blitz skill already covers a unit, name it and follow it: `/implement-design`, `/design-pipeline`, `/visual-qa`, `/web-perf-investigate`. Its own approval stops still apply.
- Write the units as a todo list. The last items are always: verify the whole, open the PR, get its checks passing.

## 3. Build

For each unit:

1. Say what you expect the change to do.
2. Make the smallest change that does it.
3. Check the real result, not a summary of it. If it passes too easily, doubt the check first.
4. Keep it if it moved toward "done". Revert it if it did not.
5. Commit it before starting the next unit.

Mark each result **verified**, **not verified**, or **inconclusive**. Inconclusive is not a pass. If the check itself is wrong, fix the check in its own commit. Do not work around it.

Note each real decision as you make it: what you chose, why, and the evidence. If the scope has to change, update "Done means" in chat and say why. Do not shrink it quietly to finish.

## 4. Ship

1. Check the whole change against "Done means" on the real product, not only the tests.
2. Follow [`/pull-request`](../pull-request/SKILL.md) to push, open the PR, and fix failing checks. Its rules for map gates and evidence apply.
3. Add a `## Scope` section to the PR description:

```markdown
## Scope
**Done means**
- Export downloads a CSV with every order. Verified: 10,000 rows in, 10,000 rows out (`export.test.ts`).

**Left out**
- Scheduled exports.

**Decisions**
- Stream the file instead of building it in memory, because the largest account runs out of memory today (`trace link`).
```

Labeled example. Copy the shape, not the export case. Omit a part that would be empty.

## 5. Hand back

Reply with the PR link, what is verified against "Done means", and anything still open. The user should not need to read the run to trust it.

## Do not

- Stop after the plan to ask whether to start.
- Widen the task. A second project goes under **Left out**.
- Batch all the checking at the end.
- Hide a failed or inconclusive check.
- Merge.

Adapted from [figure-it-out](https://github.com/cursor/plugins/blob/main/pstack/skills/figure-it-out/SKILL.md) in pstack by Lauren Tan (MIT).
