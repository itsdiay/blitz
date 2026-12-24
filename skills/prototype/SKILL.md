---
name: prototype
description: >-
  Explore a design by building a few clearly different, clickable versions
  side by side, recommend one, then narrow it down in rounds with the user.
  Nothing reaches the real designs or the app until they approve it. Use for
  /prototype, "explore this", "give me some options", "try some
  alternatives", or a layout, interaction, or behavior nobody has settled.
---

# Prototype

Answer a design question with things the user can click, not with a description. Go wide first, then narrow. The user picks. You recommend.

This skill ships in Blitz. It does not install into an app. Everything it makes is throwaway until the user approves it.

When the design is approved and handed off, `/implement-design` builds it.

## When

- `/prototype` or `/prototype <question>`.
- The user says explore, options, alternatives, variations, or "try a few things".
- The choice depends on how something feels, or on seeing it run.

Skip it for a direct change, such as renaming a button. Make that change.

## Round 1: go wide

1. **Name the question.** One sentence: what will the user be able to decide after seeing this? If you can't write it, ask one question.
2. **Look at what is there.** Today's design, the user's screenshots, and past decisions in the repo or project notes. Something they already rejected does not come back.
3. **Look outside only when the field is open.** Study two or three references. Skip this when the user gave one, and stay close to theirs.
4. **Choose 3 or 4 directions.** Each is a different answer to the question, not a different color. If two could be described by the same sentence, replace one.
   - The user's own idea is always one of them, built the way they described it.
   - At least one is something they did not ask for.
   - For a phone app, use `/mobile-design` to choose the parts each direction is made of.
5. **Build them side by side, away from the real designs.** Use a new canvas or a scratch folder. Label them A, B, C, D and put today's version next to them. Build only the piece in question, not the whole app around it.
6. **Make them work.** Clicks, opening and closing, and the states that change the design. Use the product's real words, realistic data, and existing components.
7. **Try each one yourself.** Click the main path in every version and fix what is broken.
8. **Show them and recommend one.** Then stop and wait for the pick.

## Next rounds: narrow

The user will rarely just say "B". Expect "I like A and C, but quieter", or a part of one inside another.

- Keep what they liked and change only what they named.
- Combine the parts they liked into one version. Redesign it so the parts belong together. Do not paste them side by side.
- Remove what they rejected, so the page shows only live options.
- When they ask for a matter of degree, such as quieter or smaller, show 3 to 5 steps of it.
- When they like one direction, make it deeper: every part opens, and the hard states are there (empty, too much, something wrong).
- When they say it all looks the same or feels off, stop making versions. Ask up to four short questions about what is off, then go wide again.

## When they approve one

1. Finish it to the project's standard: every state, light and dark, desktop and phone, or whatever the project asks for.
2. Move it to where the project keeps approved designs. Leave the exploration as a record.
3. Write down what was picked, what was rejected, and why, in the project's notes.

Approval of a design is not approval to build it in the app. Wait for that ask.

## Questions about behavior or timing

The same rounds work for a question you answer by running something, such as which approach is faster. Write the smallest script that shows the difference, run each option the same way, and show the real output in place of the clickable version.

## Keep it cheap

- One agent builds every version. Do not start other agents, run several models on the same brief, or add a judge.
- Start with 3 or 4 versions. Make more only when the user asks.
- Share one base between the versions, and change only what differs.
- In round 1, show one theme and one screen size, unless the project or the question needs more. Fill in the rest for the version they pick.
- Check each version once, on its main path. Recheck only what you changed.
- No tests, no production framework, no cleanup of throwaway code.

## Reply

Keep it short enough to read on a phone:

- the link
- one or two lines for each version: what it is, and what it is best at
- your pick and the reason
- anything you made up, such as sample data or behavior

## Do not

- Show one version and call it exploring.
- Show versions that differ only in finish.
- Describe a version you did not build.
- Touch the approved designs or the app before the user says yes.
- Average the versions into a safe middle one.

Adapted from the [Prototype playbook](https://github.com/cursor/plugins/blob/main/pstack/skills/poteto-mode/playbooks/prototype.md) in pstack by Lauren Tan (MIT).
