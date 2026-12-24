---
name: shop-talk
description: >-
  Show how professionals in the field talk and think about whatever the user
  is describing: the words they use, how they frame it, and what an expert
  would advise. Works for a question, a task, or thinking out loud. Use for
  /shop-talk, "what is this called", "how do pros think about this", or when
  the user describes something without its name.
---

# Shop talk

Show the user how people in the trade talk about the thing they are describing, and how they think about it. The user should leave knowing what to call it, what experts look at first, and what an expert would tell them.

This skill ships in Blitz. It does not install into an app. It runs in chat, on anything: a question, an idea, a design, or a passing remark.

`/bro` explains a thing from the ground up. This skill connects what the user already said to how the industry says it. `/go-deeper` rewrites a task before you do it. This skill rewrites nothing.

## When

- `/shop-talk`, on its own or with a topic. On its own, it covers what the user just said.
- "What is this called?" or "How do professionals think about this?"
- The user describes a thing by how it looks, feels, or behaves because they don't have its name.

## Order

1. **Name it.** Start with the one term a professional would use for what they described, and what it means in one plain sentence. If they asked a question, answer it here, using the term.
   - If it could be two different things, give both names and the sign that tells them apart.
   - If the field has no settled term, say so. Give the closest one and where it falls short.
2. **The words around it.** Three to six more terms, the most useful first. For each: the word, its plain meaning, and the part of what the user said that it names.
3. **How they think about it.** What professionals look at first, the trade-off they weigh, and where good ones disagree.
4. **Expert guidance.** What an experienced person would tell the user about their case: what they have right, what they are missing, and the common beginner mistake.
5. **Say it like they would.** The user's own thought in one or two sentences, in the trade's words, so they can hear the difference.

Name the field you are speaking from. If another field has a better word for it, add it with one line on why.

## Keep it cheap

- Work in this chat. Do not start other agents.
- Answer from what you know when the terms are well established. Do one round of searches, and open at most 4 pages, when the field is new, changes fast, or you are not sure.
- Mark a term you could not confirm. Never invent one.
- Fit it on about one phone screen. Go further only when asked.

## Shape

Labeled example. Copy the shape, not the settings case.

```markdown
You said: "Some settings save right away and others need the button, and people lose their changes."

Product designers call this an **inconsistent save model**. The save model is the rule for when a change becomes permanent.

- **Autosave:** each change is kept as you make it. Your "save right away".
- **Explicit save:** nothing is kept until you press a button. Your "need the button".
- **Dirty state:** there are changes that aren't saved yet. This is what people are losing.

How they think about it: they pick one model per page. Autosave suits small, easily reversed changes. Explicit save suits changes that belong together or are risky. The trade-off is speed against control.

What an expert would tell you: you found the right problem. The mistake is adding a warning when people leave the page. That treats the symptom and keeps two models.

How they'd say it: "Settings mixes autosave and explicit save, so users lose dirty state. Let's move the page to one save model."
```

## Do not

- Turn what the user said into a task, a plan, or a prompt, unless they ask.
- List terms to look thorough. Cut any term that would not help them talk or think about it.
- Use one new word to explain another.
- Correct how they said it. Their words were clear enough to find the term.
- Present one school of thought as the whole field.

Adapted from [reframe](https://github.com/cursor/plugins/blob/main/pstack/skills/reframe/SKILL.md) in pstack by Lauren Tan (MIT). Blitz's own `/reframe` is a different skill, for breaking out of repeated bad fixes.
