---
name: settle-review
description: "Settle a pull request end to end: resolve merge conflicts against the base branch, fetch and address every review comment (fix or decline), verify, push, and reply in thread. Use when the user says address all comments, settle the review, or similar."
---
# Settle review

When the user asks to "address all comments" or "settle the review" on a PR, follow this workflow end to end. Resolve merge conflicts first (GitHub often skips CI and review bots while a PR is conflicting), then handle every comment — don't stop after fixing the code; replying to each comment is part of the task.

## 1) Check and resolve merge conflicts

```bash
gh pr view <pr> --json mergeable,mergeStateStatus,baseRefName
```

- If `mergeable` is `CONFLICTING` or `mergeStateStatus` is `DIRTY`:
  1. Fetch the PR's base branch: `git fetch origin <baseRefName>`.
  2. Merge it into the PR branch: `git merge origin/<baseRefName>` (avoid force-pushing unless explicitly asked).
  3. Resolve every conflict cleanly, preserving both newer base-branch changes and the PR's intent. Check auto-merged files whose contracts or types changed on the base branch.
  4. If lockfiles or dependencies changed on the base branch, reinstall dependencies before verifying.
  5. Note which base branch was merged and which files were resolved so you can include it in the final report.
- If the PR is already `MERGEABLE` / clean, skip straight to step 2.

## 2) Fetch the comments

```bash
# Review (inline) comments — include id, author, path, and threading info
gh api repos/<owner>/<repo>/pulls/<pr>/comments --paginate \
  -q '.[] | "[\(.id)] \(.user.login) (in_reply_to: \(.in_reply_to_id // "none")) path:\(.path)\n\(.body)\n---"'

# Also check top-level review bodies and issue comments if relevant
gh pr view <pr> --comments
```

- Skip comments that are replies in an already-resolved thread.
- Triage each comment: fix needed / already addressed by other changes / disagree (explain why instead of changing code).

## 3) Address each comment

- Fix at the cause, not the symptom.
- It's valid to *decline* a suggestion (e.g. bot suggestions that are harmless no-ops, already-handled cases, stale-diff suggestions) — but you must justify it in the reply.
- Never apply a bot's inline suggestion blindly; verify it against the current code (bot suggestions are often based on stale diffs).

## 4) Verify

- Run typecheck (`yarn tsc --noEmit` / `yarn typecheck`).
- Run the test files related to the changed code; add/update tests when a fix changes behavior.
- Commit and push to the PR branch (if merge conflicts were resolved, commit the merge and push even when there were no review comments).
- When conflicts were resolved, re-check `gh pr view <pr> --json mergeable,mergeStateStatus` to confirm the PR is no longer `CONFLICTING` / `DIRTY`.

## 5) Reply to every comment

Reply in-thread to each addressed comment using the review-comment reply endpoint:

```bash
gh api repos/<owner>/<repo>/pulls/<pr>/comments \
  -f body="<what was done>" -F in_reply_to=<comment_id>
```

Reply content guidelines:
- Start with a status: `Fixed`, `Already addressed`, or `Won't fix`.
- One or two sentences on *what* was done and *where* (file/function), referencing the commit when useful.
- For declined suggestions, explain the reasoning concretely.

## 6) Report back

- If merge conflicts were resolved, report the base branch merged, the resolved files, and the updated mergeability status.
- Summarize per comment: status + what was done (or note `0` review comments if none were posted).
- Include the PR link in the final response.
