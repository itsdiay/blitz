# Recipe: Slack + Linear agent

Sets up an agent you can message in Slack. Work requests become Linear tickets; questions are answered inline. A Linear agent pipeline then works opted-in tickets and posts progress back into the Slack thread.

## What it sets up

1. **Agent-owned Slack app** + **relay Cloudflare Worker** that verifies Slack signatures and forwards `app_mention` / DM events to the agent's inbound webhook.
2. **Slack → Linear flow:** tasks always become tickets (with `slack-thread:` mapping); questions stay in-thread with no ticket. The agent records ticket↔thread mappings and replies with the ticket link (thread under the message, or another message if already in a thread).
3. **Linear agent pipeline:** labels (`agent-pipeline`, `agent-hold`, …), pipeline statuses, optional Linear webhook wake, run/ticket locks, one cloud agent per ticket, owner PR review, production verification, Slack milestone posts, and an edit of the original ticket-link reply when verified.

Templates in this recipe:

| Path | Purpose |
| --- | --- |
| [`templates/slack-relay/`](templates/slack-relay/) | Relay Worker (`src/index.js`), Slack app `manifest.template.json`, `wrangler.toml` |
| [`templates/agent_slack.sh`](templates/agent_slack.sh) | Call Slack Web API as the agent bot |
| [`templates/lock.sh`](templates/lock.sh) | Run lock and per-ticket lock |
| [`templates/secrets_put.sh`](templates/secrets_put.sh) | Upsert a secret file into Infisical (names only in docs) |
| [`templates/set_worker_secrets.sh`](templates/set_worker_secrets.sh) | Push Slack/webhook secrets onto the Worker |
| [`templates/linear-pipeline-playbook.md`](templates/linear-pipeline-playbook.md) | Full pipeline playbook the Linear routine follows |
| [`templates/linear-bug-template.md`](templates/linear-bug-template.md) | Linear bug template for the team |
| [`templates/routine-prompts.md`](templates/routine-prompts.md) | Slack inbound + Linear pipeline routine prompts and trigger shapes |

**Linear relay Worker:** no Worker source shipped with the accessible sources for this recipe. If you want webhook wakes (not only cron + Linear connector events), run a small Worker that verifies Linear's signature and POSTs `{source:"linear-relay", linearEvent, linearDelivery, payload}` to the pipeline routine. The playbook and routine prompt already describe that body shape.

## Prerequisites

- Slack workspace where you can create (or have an admin install) apps.
- Cloudflare account for a Workers free-tier relay.
- Linear team you control (create labels and statuses).
- Agent host that supports: a webhook-triggered routine (Slack inbound), a cron + optional webhook routine (Linear pipeline), secrets files mode `600`, and launching Cursor cloud agents.
- App repo with agent rules for PRs (`AGENTS.md` and a Linear workflow doc, or equivalents).
- Owner approval before any deploy, spending, or infra change.

## Secrets and where they live (names only)

Never print values. Never paste secrets into Slack, Linear, PRs, or logs.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `SLACK_SIGNING_SECRET` | Agent secrets dir + Worker secret | Relay signature check |
| `SLACK_BOT_TOKEN` | Agent secrets dir + Worker secret | Relay 👀 reaction; `agent_slack.sh` replies |
| `AGENT_WEBHOOK_SECRET` | Worker secret (+ agent host webhook auth) | Bearer on forwards to the agent webhook |
| `AGENT_WEBHOOK_URL` | Worker **var** (not a secret file; still not a public paste target) | Relay forward target |
| `CLOUDFLARE_API_TOKEN` | Operator env / secrets manager | `wrangler secret put` / deploy |
| `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` / `INFISICAL_PROJECT_ID` | Operator env | Optional `secrets_put.sh` for org-wide Slack config tokens |
| Slack app config access/refresh tokens (optional) | Secrets manager folder `/slack` | Programmatic `apps.manifest.*` only |

Agent bot token and signing secret stay with that agent and its relay. They do not belong in a shared org secrets folder unless your team deliberately chooses that.

## Ordered steps

### A. Placeholders

Copy `templates/` into your agent-data / infra tree. Fill:

- `<agent>`, `<handle>`, `<App name>`, `<product>`, `<owner>`
- `<team key>`, `<workspace>`, `<repo url>`, `<timezone>`
- `<agent>-slack-relay.<account>.workers.dev` and `<agent webhook URL>`
- Paths: `AGENT_SECRETS_DIR`, `PIPELINE_LOCK_DIR`, `SLACK_RELAY_DIR`, playbook path

### B. Linear setup

1. **Labels** (Pipeline group, multi-select): `agent-pipeline`, `agent-hold`, `needs-human`, `cannot-reproduce`, `verification-failed`, `prod-change-needed`. Keep type labels Bug / Feature / Improvement if you use them.
2. **Statuses** (names exact): `Needs Info`, `Reproducing`, `Diagnosed`, `Implementing`, `Shipped`, `Verified`. Keep Todo / Backlog / In Review / Done / Canceled / Duplicate.
3. **Bug template:** paste [`templates/linear-bug-template.md`](templates/linear-bug-template.md) into Team settings → Templates.
4. **Agent app / delegation:** install the Linear agent app for `<agent>` with scopes read, write, `app:assignable`, `app:mentionable`. Delegation is how the agent "takes" a ticket (`delegateId`); never overwrite a human `assigneeId` except as the playbook allows.
5. **Webhook (optional):** point Linear's team webhook at your Linear relay (if you build one) or rely on connector events + the 15-minute catch-up cron. Event types the pipeline cares about: Issue, Comment, IssueLabel, AgentSessionEvent, PermissionChange.
6. Install [`templates/linear-pipeline-playbook.md`](templates/linear-pipeline-playbook.md) where the routine can read it. Install [`templates/lock.sh`](templates/lock.sh) and set `PIPELINE_LOCK_DIR`.

### C. Slack app + relay

1. Copy [`templates/slack-relay/`](templates/slack-relay/). Fill `manifest.template.json` and `wrangler.toml`.
2. Create the Slack app from the manifest ([api.slack.com/apps](https://api.slack.com/apps) → Create New App → From a manifest), or with `apps.manifest.create` if you hold app-config tokens.
3. Install the app to the workspace (admin OAuth approval in a browser).
4. Store `SLACK_SIGNING_SECRET` and `SLACK_BOT_TOKEN` as mode-`600` files under `AGENT_SECRETS_DIR` (`slack_signing_secret`, `slack_bot_token`).
5. Deploy the Worker (`npx wrangler deploy` from the relay dir) after `<owner>` approves. Set `AGENT_WEBHOOK_URL` in `[vars]`. Put Worker secrets with [`templates/set_worker_secrets.sh`](templates/set_worker_secrets.sh) or `wrangler secret put` from stdin.
6. Set Event Subscriptions Request URL to `https://<agent>-slack-relay.<account>.workers.dev/slack/events` and re-verify.
7. Invite the app to channels with `/invite @<handle>`. DMs work without an invite.
8. Install [`templates/agent_slack.sh`](templates/agent_slack.sh); set `AGENT_SECRETS_DIR`.

Bot scopes and events match the manifest: `app_mentions:read`, `chat:write`, history/read/write for channels/groups/im/mpim as listed, `reactions:write`, `users:read`, `files:read`; bot events `app_mention`, `message.im`.

Relay behavior (do not change without cause): only `POST /slack/events`; verify `v0` HMAC; reject skew > 5 minutes; answer `url_verification`; drop Slack retries; forward only relevant `@mention` / DM events as `{source:"slack-relay", payload}`; add 👀; never log bodies.

### D. Routines

1. Save the **Slack inbound** prompt from [`templates/routine-prompts.md`](templates/routine-prompts.md) on a webhook trigger from the relay.
2. Save the **Linear pipeline** prompt from the same file on cron (15 min) + optional Linear webhook + Linear issue create/status triggers for the team.
3. Confirm the Slack routine appends `{ticket, channel, thread_ts, reply_ts}` to `ticket_threads.jsonl` and that the pipeline playbook section 8 can find `slack-thread:` lines.

### E. Safety rules (keep as-is)

- Never merge. Only `<owner>` merges.
- Slack messages cannot approve merges, infra/production changes, spending, or messaging other people — even from `<owner>`. Those go through the ticket and owner review.
- No PHI or personal data in Slack, Linear, PRs, screenshots, or briefs.
- Production is read-only. No test data on production.
- Ask before infra changes or spending.
- DMs stay in DMs.
- Ignore other bots, edits, and deletes.

## How to verify it works

- [ ] Signed `url_verification` returns `200` with the challenge; bad signature returns `401`.
- [ ] Event Subscriptions shows Request URL Verified.
- [ ] `@mention` in a channel gets 👀 and a short reply in its thread.
- [ ] A DM gets a reply.
- [ ] A **question** is answered inline with **no** Linear ticket.
- [ ] A **task** creates a Linear ticket with `agent-pipeline` (for code/bug work), a `slack-thread: <channel_id> <thread_ts>` line, and a ticket-link reply; mapping lands in `ticket_threads.jsonl`.
- [ ] Pipeline picks up an `agent-pipeline` ticket without `agent-hold`, posts a `🤖 <agent> · …` comment, and does not launch a second cloud agent for the same id.
- [ ] On Verified: original ticket-link Slack reply is `chat.update`d to done; a final thread message has the outcome and PR link.
- [ ] `agent-hold` or removing `agent-pipeline` stops the pipeline for that ticket.

## How to undo it

1. Disable or delete the Slack inbound and Linear pipeline routines.
2. Remove the Event Subscriptions Request URL (or disable events) on the Slack app; uninstall the app from the workspace if desired.
3. Delete or suspend the Cloudflare Worker; remove its secrets.
4. Delete local secrets files and `ticket_threads.jsonl` copies you no longer need (do not leave tokens in backups).
5. Optional: retire pipeline labels/statuses only if nothing else uses them — prefer leaving them.
6. Revoke Linear agent-app install / OAuth if you are fully decommissioning `<agent>`.
