---
name: in-your-own-words
description: >-
  Say back what the user wants and why, in plain words, before doing any of
  it, so a wrong reading costs one message. Use for /in-your-own-words, a
  long or spoken request, a noisy report, or an ask that could mean two
  different things.
---

# In your own words

Say back what you think the user is after and the problem behind it. Then stop, so they can correct you.

This skill ships in Blitz. It does not install into an app. It runs in chat, before any work.

`/go-deeper` raises the standard of a task you already understand. This skill checks that you understand it.

## When

- `/in-your-own-words` or `/in-your-own-words <task>`.
- The request is long, spoken, or changes direction halfway through.
- The ask could mean two different jobs.
- The user says you misread them. Restate before you try again.

## Order

1. **Read what they gave you.** Their message, and any file, link, or screenshot in it. Nothing else.
2. **The goal.** One or two sentences: what they want to be true when this is done.
3. **The problem.** What is wrong or missing today that makes them ask.
4. **What they care about.** The limits and tastes they stated. Keep their meaning, change the words.
5. **What you filled in.** Each thing you assumed, marked as a guess. If the ask has two readings, give both and say which one you would take.
6. **Stop.** Ask one question: is this right? If they correct you, restate only the part that changed.

Keep it under 150 words.

## Shape

Labeled example. Copy the shape, not the export case.

```markdown
You want people to get their data out without asking support. Today they email you, and someone runs a query by hand.

You care that it takes one click and that it works for large accounts.

My guesses: "data" means their orders and not their messages, and a CSV is enough.

Is that right?
```

## Do not

- Repeat their sentences back. If you can only quote it, you have not understood it.
- Propose a solution, a plan, or a list of steps.
- Hide a guess inside the goal.
- Search the codebase or the web, or start another agent. This is one message.
- Start the work in the same turn.

Adapted from [in-your-own-words](https://github.com/cursor/plugins/blob/main/pstack/skills/in-your-own-words/SKILL.md) in pstack by Lauren Tan (MIT).
