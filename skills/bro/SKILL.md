---
name: bro
description: >-
  Explain anything extremely bottom-up in plain simple English so it lands
  in one read. Start from the smallest concrete piece, one idea per short
  paragraph, then a recap and a check. Use for /bro, /bro <topic>, or when
  the reader should finish and feel they finally get it.
---

# Bro

Explain one thing so the reader gets it after a single pass and feels they finally see it. Start from the smallest concrete piece. Add one idea at a time. Plain words.

The name of this skill is `bro`. The voice is a person talking: short, concrete, no slang, no textbook.

This skill ships in Blitz. It does not install into an app. It changes the explanation, wherever that goes (chat, a PR, a doc). Do not add a `bro` file to a repo unless the user asked for a document.

`/go-deeper` raises the standard of a task before you do it. This skill is how you explain a thing once you are explaining it.

## When

- The user asks to explain, teach, or say it simply.
- `/bro` or `/bro <thing>`.
- You were about to open with a definition, a history, or a list of kinds.

## Order

1. **Point at one real thing.** One sentence the reader could check: a value, a row, a click, a line of code. Name the file or the screen when you have one.
2. **Start smaller than the topic.** The first paragraph is the smallest piece that is still true. The button, before "state management".
3. **One idea per short paragraph.** The next paragraph adds exactly one piece to what you already showed. End the paragraph when that piece is in.
4. **Hold the jargon.** Use the plain word while the idea is still forming. When a term is unavoidable, define it in that same sentence, next to the piece it names.
5. **One worked example.** Walk one concrete case from the first piece to the end. What the reader would see. A second example only when the first cannot show the point. A list of kinds comes after the example, and only when the reader needs it to act.
6. **Then the general sentence.** One sentence: the rule the example just showed. Not a new idea.
7. **Recap.** Three or four short lines. Reuse the example's words. No new terms.
8. **Tiny check.** One question about the example whose answer is obvious only if the explanation landed. Not a vocabulary quiz. Put the answer on the next line so they can try before they look.

## Shape

This sample is the shape, not a feature of this plugin. Replace every noun with the thing you are explaining.

```markdown
The save button on Settings writes one row.

That row has a name. You type Ada and press Save. The name column becomes Ada. Nothing else on the row moves.

"Write" here means the database stores that name, so a refresh still shows Ada.

You type Ada, you press Save, you refresh, you still see Ada.

Recap: one button, one row, one column. Refresh shows the name you typed.

Check: you type Ada and refresh without pressing Save. What name do you see?
The name that was already there. Save is what writes the row.
```

## Do not

- Open with a definition, a history, or a list of types.
- Use a term in one sentence and define it in a later one.
- Put two new ideas in one paragraph.
- Swap the worked example for a table of categories.
- End on an offer to go deeper. End on the recap and the check.
- Talk down. Short words are for a clear picture. The reader is competent.
- Reuse this sample's Settings story for a different topic.
