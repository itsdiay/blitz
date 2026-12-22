---
name: reframe
description: >-
  Stop a negative iteration or oscillating fix loop before making another patch.
  Reconstruct the pendulum from raw git/PR/spec history, build the Complete Goal
  Matrix across every prior attempt, name the conflated boundary, propose a
  structural architecture with a regression lock, and wait for alignment. Use
  for /reframe or when a feature has gone through 2+ bad or whack-a-mole fixes.
---

# Reframe

Break a negative iteration spiral by zooming out to the whole problem before touching code again. Instead of trading the latest complaint against an older requirement, reconcile every real goal behind a cleaner boundary.

This skill ships in Blitz. It does not install into an app. It runs mid-spiral, before the next edit.

The three timing skills fit together:
- `/go-deeper` — **before** a task: raise the standard of evidence.
- `/reframe` — **mid-spiral** (2+ oscillating or whack-a-mole fixes): stop patching, reconcile all goals, fix the abstraction.
- `/reflect` — **after** a session: pick durable 6-month fixes.

## When

- `/reframe` or `/reframe <area>`.
- The user says *"we've gone through this several times"*, *"this broke again"*, *"negative iterations"*, or *"stop patching and look at the architecture"*.
- A recent fix solved Complaint B by silently regressing Goal A from an earlier PR or design spec.

## Order

Do not edit, write tests, or ship a patch in this turn. Read-only inspection of history, PRs, code, and specs is allowed.

1. **Freeze edits.** Acknowledge you are stopping patch-mode until the full problem is mapped.
2. **Trace the pendulum from raw history.** Open actual commits, PR descriptions, diffs, and design specs for every prior attempt on this area — never rely on memory or a recap. Summarize each turn as:
   *Attempt → Pain it fixed → Goal it broke.*
3. **Build the Complete Goal Matrix.** List every requirement that must hold simultaneously: today's explicit ask, every legitimate goal from earlier attempts, latency/UX rules, edge cases (deep links, revisits, auth transitions), and error/recovery behavior.
4. **Name the conflated boundary.** Identify the single wrong abstraction or false dichotomy that kept forcing fixes to trade Goal A against Goal B.
5. **Propose a structural architecture + regression lock.**
   - Split the conflated responsibilities so 100% of the Goal Matrix holds at once.
   - Do not propose band-aid flags (`if (isFirstLoad)`, retry counters, special-case booleans) when the boundary itself is wrong.
   - Delete the footgun API if one exists, and name the behavior/regression test that proves the pendulum cannot swing back.
6. **Wait for alignment.** Present the Goal Matrix, proposed architecture, and any real tradeoffs, then stop. Silence is not acceptance. Only edit once the user confirms no goal is missing and picks the scope.

## Shape

Labeled example. Copy the shape, not the loader case.

```markdown
## 1. Pendulum (from git/PR history)
- PR #71 (orb): fixed blank flash → felt slow and overlapped content.
- PR #79/#84 (skeletons): removed orb, added scoped skeletons → cold load popped in multiple waves.
- PR #93 (global wordmark barrier): hid multi-wave boot → hijacked in-app navigation with a full-screen curtain.

## 2. Complete Goal Matrix
- G1: Zero wrong-theme flash pre-bundle.
- G2: Whole-shell first arrival on cold load / refresh.
- G3: Full-page loader never returns during in-app navigation.
- G4: Structural guarantee, not an `isFirstLoad` flag.
- G5: Zero minimum delay; fast revisits via cache / SWR.
- ...

## 3. Conflated boundary
A single global ref-counted overlay (`useFullScreenLoading`) mixed two unrelated lifecycles:
*Session Bootstrap* and *Route/Entity Data Loading*.

## 4. Proposed architecture + lock
- Layer 1 (outer Session Bootstrap gate): owns the full-page loader exclusively; mounts the shell only when `"ready"`.
- Layer 2 (inside shell): scoped route skeletons + parallel fetches + SWR cache; no access to Layer 1.
- Lock: delete the global route-callable barrier API + add a navigation regression test asserting the boot loader stays absent across route clicks.

Does this Goal Matrix capture everything? Any rows to add or cut before I implement?
```

## Do not

- Edit code or open a fix PR in the turn that runs `/reframe`.
- Patch around the symptom with state flags like `hasLoadedOnce` or `isFirstNavigation`.
- Solve only the user's latest sentence while silently dropping goals from earlier attempts.
- Guess what past PRs tried when `git log`, `gh pr view`, or design specs are right there.
- Add unrequested process overhead or speculative abstractions beyond what satisfies the Goal Matrix.
