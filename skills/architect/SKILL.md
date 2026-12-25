---
name: architect
description: >-
  Decide the shape of a change before writing it: trace every system it
  touches, sketch two different designs as types, signatures, and module
  boundaries, pick one, then hold the code to it. Use for /architect,
  "architect this", "design the structure", or non-trivial work where
  jumping to code would lock in the wrong shape.
---

# Architect

Choose the structure before the code, then keep the code honest to it.

This skill ships in Blitz. It does not install into an app. It is about code structure. `/prototype` is for how a screen looks and behaves.

## When

- `/architect` or `/architect <task>`.
- `/scope-and-ship` reaches a structural decision that is expensive to reverse.
- The change adds a module, a data shape, or an API that other code will depend on.

Skip it when the shape is already settled: a small fix, a copy change, or one more case of an existing pattern.

## Order

1. **Trace.** Read every system the change touches: callers, stored data, jobs, and other apps. Name the files. Use the app's feature, data, state, and pipeline maps when they exist, and check them against the code.
2. **Sketch two shapes.** Types, signatures, and module boundaries only, no bodies. They must differ in where state lives or where a boundary falls. Two namings of one design count as one.
3. **Pick one.** Take the shape where each piece of state has one owner, each task has one way to do it, and callers need to know the least. Say in one sentence why the other lost.
4. **Show it.** Give the chosen sketch, the files it touches, and the rejected shape. When the user asked only for a design, stop here. When they asked for the change too, or another skill called this one, continue.
5. **Hold the shape.** Compare the code with the sketch as each part lands. If the same workaround appears twice, the shape is wrong: return to step 2 and redesign instead of patching.

## Do not

- Write function bodies before a shape is picked.
- Offer a weak second sketch so the first one wins.
- Start other agents to compete on the design. One agent sketches both.
- Add a layer, an option, or an abstraction that nothing in this task uses.

Adapted from [architect](https://github.com/cursor/plugins/blob/main/pstack/skills/architect/SKILL.md) in pstack by Lauren Tan (MIT).
