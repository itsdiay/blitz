---
name: settle-review
description: "Settle every pull request comment: fetch, fix or decline, verify, and reply in thread. Use when the user says address all comments, settle the review, or similar."
---
# Settle review

When the user asks to "address all comments" on a PR, follow this workflow end to end. Don't stop after fixing the code — replying to each comment is part of the task.

## 1) Fetch the comments

```bash
# Review (inline) comments — include id, author, path, and threading info
gh api repos/<owner>/<repo>/pulls/<pr>/comments --paginate \
  -q '.[] | "[\(.id)] \(.user.login) (in_reply_to: \(.in_reply_to_id // "none")) path:\(.path)\n\(.body)\n---"'

# Also check top-level review bodies and issue comments if relevant
gh pr view <pr> --comments
```

- Skip comments that are replies in an already-resolved thread.
- Triage each comment: fix needed / already addressed by other changes / disagree (explain why instead of changing code).

## 2) Address each comment

- Fix at the cause, not the symptom.
- It's valid to *decline* a suggestion (e.g. bot suggestions that are harmless no-ops, already-handled cases, stale-diff suggestions) — but you must justify it in the reply.
- Never apply a bot's inline suggestion blindly; verify it against the current code (bot suggestions are often based on stale diffs).

## 3) Verify

- Run typecheck (`yarn tsc --noEmit` / `yarn typecheck`).
- Run the test files related to the changed code; add/update tests when a fix changes behavior.
- Commit and push to the PR branch.

## 4) Reply to every comment

Reply in-thread to each addressed comment using the review-comment reply endpoint:

```bash
gh api repos/<owner>/<repo>/pulls/<pr>/comments \
  -f body="<what was done>" -F in_reply_to=<comment_id>
```

Reply content guidelines:
- Start with a status: `Fixed`, `Already addressed`, or `Won't fix`.
- One or two sentences on *what* was done and *where* (file/function), referencing the commit when useful.
- For declined suggestions, explain the reasoning concretely.

## 5) Report back

Summarize per comment: status + what was done, and include the PR link in the final response.
