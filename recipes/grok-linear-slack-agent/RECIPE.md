# Recipe: Grok Linear ↔ Slack agent

End-to-end flow: people message a **Grok**-owned Slack app; a **Cloudflare Worker** relays events to Grok; work becomes **Linear** tickets; a Linear pipeline routine works opted-in tickets (cloud agents, PRs, prod verify) and posts progress back into the Slack thread.

```text
Slack (@mention / DM)
        │ Events API
        ▼
Cloudflare Worker  <agent>-slack-relay
  verify signature · drop retries · 👀
  POST {source:"slack-relay", payload} + Bearer
        ▼
Grok routine: slack-inbound
  question → inline reply
  task → Linear ticket + thread reply + ticket_threads.jsonl
        ▼
Linear (agent-pipeline label)
        │ cron / webhook / status events
        ▼
Grok routine: linear-pipeline  (+ lock.sh)
  stages → cloud agent → PR → owner merge → verify
  Slack milestones; chat.update ticket-link reply when done
```

## What it sets up

1. **Slack app** for the agent (bot user, event subscriptions).
2. **Cloudflare Worker** Slack relay (and optionally a Linear webhook relay) on the Workers free tier.
3. **Grok routines:** Slack inbound webhook + Linear pipeline (cron + optional webhook + Linear events).
4. **Linear team config:** pipeline labels/statuses, bug template, agent app delegation, playbook + locks.
5. **Helpers:** reply script, secrets helpers, Worker secret push script.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/slack-relay/`](templates/slack-relay/) | **Cloudflare Worker** source, Slack `manifest.template.json`, `wrangler.toml` |
| [`templates/agent_slack.sh`](templates/agent_slack.sh) | Slack Web API as the agent bot |
| [`templates/lock.sh`](templates/lock.sh) | Run lock + per-ticket lock |
| [`templates/secrets_put.sh`](templates/secrets_put.sh) | Upsert a secret file into Infisical (optional) |
| [`templates/set_worker_secrets.sh`](templates/set_worker_secrets.sh) | `wrangler secret put` for the relay |
| [`templates/linear-pipeline-playbook.md`](templates/linear-pipeline-playbook.md) | Pipeline playbook the Linear routine follows |
| [`templates/linear-bug-template.md`](templates/linear-bug-template.md) | Linear bug template |
| [`templates/routine-prompts.md`](templates/routine-prompts.md) | Slack inbound + Linear pipeline prompts and trigger shapes |

**Linear relay Worker:** no Worker source shipped with the accessible trees for this recipe. For webhook wakes (beyond cron + Linear connector events), add a small Worker that verifies Linear’s signature and POSTs `{source:"linear-relay", linearEvent, linearDelivery, payload}` to the pipeline routine. The playbook and routine prompt already describe that body shape.

## Prerequisites

- Slack workspace where you can create apps (or an admin will install).
- **Cloudflare** account that can deploy Workers (`wrangler`, account id, API token).
- Linear team you control (labels, statuses, optional agent app).
- **Grok Bot** (or equivalent agent host) with: webhook-triggered routines, cron routines, mode-`600` secrets files, ability to launch Cursor cloud agents, WakeParent (or equivalent) to the owner chat.
- App repo with PR / Linear workflow rules (`AGENTS.md` and a Linear workflow doc, or equivalents).
- Owner approval before any Worker deploy, spending, or infra change.

## Secrets and where they live (names only)

Never print values. Never paste secrets into Slack, Linear, PRs, or logs.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `SLACK_SIGNING_SECRET` | `AGENT_SECRETS_DIR` file + **Worker secret** | Relay HMAC |
| `SLACK_BOT_TOKEN` | `AGENT_SECRETS_DIR` file + **Worker secret** | 👀 + `agent_slack.sh` |
| `AGENT_WEBHOOK_SECRET` | **Worker secret** + Grok webhook auth | Bearer on forwards |
| `AGENT_WEBHOOK_URL` | Worker **`[vars]`** in `wrangler.toml` | Forward target (Grok inbound webhook URL) |
| `CLOUDFLARE_API_TOKEN` | Operator env / secrets manager | `wrangler deploy` / `secret put` |
| `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` / `INFISICAL_PROJECT_ID` | Operator env | Optional `secrets_put.sh` |
| Slack app config access/refresh (optional) | Secrets manager `/slack` | `apps.manifest.*` only |

Agent bot token and signing secret stay with that agent and its Worker. Do not put them in a shared org folder unless the team deliberately chooses that.

## Ordered steps

### A. Placeholders and agent-data layout

Copy `templates/` into the agent-data / infra tree. Fill:

- `<agent>`, `<handle>`, `<App name>`, `<product>`, `<owner>`
- `<team key>`, `<workspace>`, `<repo url>`, `<timezone>`
- Cloudflare: `<account>` subdomain piece for `*.workers.dev`
- Grok inbound webhook URL → `AGENT_WEBHOOK_URL`
- Paths: `AGENT_SECRETS_DIR`, `PIPELINE_LOCK_DIR`, `SLACK_RELAY_DIR`, playbook path on the host

Suggested layout (adjust to the host):

```text
<agent-data>/
├── secrets/                 # mode 600: slack_bot_token, slack_signing_secret, …
├── slack-app/
│   ├── agent_slack.sh
│   ├── ticket_threads.jsonl
│   └── set_worker_secrets.sh
├── linear-pipeline/
│   ├── playbook.md
│   ├── lock.sh
│   └── locks/
└── (repo checkout of slack-relay Worker sources)
```

### B. Linear team

1. **Labels** (Pipeline, multi-select): `agent-pipeline`, `agent-hold`, `needs-human`, `cannot-reproduce`, `verification-failed`, `prod-change-needed`. Keep Bug / Feature / Improvement if you use them.
2. **Statuses** (names exact): `Needs Info`, `Reproducing`, `Diagnosed`, `Implementing`, `Shipped`, `Verified`, plus Todo / Backlog / In Review / Done / Canceled / Duplicate.
3. Paste [`templates/linear-bug-template.md`](templates/linear-bug-template.md) into Team settings → Templates.
4. Install the Linear **agent app** for `<agent>` (scopes: read, write, `app:assignable`, `app:mentionable`). Delegation (`delegateId`) is how the agent takes a ticket; do not overwrite a human `assigneeId` except as the playbook allows.
5. Optional: team webhook → Linear relay Worker (if you build one). Events that matter: Issue, Comment, IssueLabel, AgentSessionEvent, PermissionChange.
6. Install the playbook and `lock.sh`; set `PIPELINE_LOCK_DIR`.

### C. Cloudflare Worker (Slack relay) — required

The Slack Events API must hit a public HTTPS endpoint. This recipe’s relay is a **Cloudflare Worker**.

1. Copy [`templates/slack-relay/`](templates/slack-relay/) to `SLACK_RELAY_DIR`.
2. Fill `wrangler.toml`:
   - `name = "<agent>-slack-relay"`
   - `[vars] AGENT_WEBHOOK_URL = "<Grok inbound webhook URL>"`
3. Fill `manifest.template.json` `request_url` with the eventual Worker URL:  
   `https://<agent>-slack-relay.<account>.workers.dev/slack/events`
4. From `SLACK_RELAY_DIR`, after owner approval:

   ```bash
   npx wrangler deploy
   ```

5. Put Worker secrets (stdin only, never argv):

   ```bash
   export AGENT_SECRETS_DIR=… SLACK_RELAY_DIR=… CLOUDFLARE_API_TOKEN=…
   ./set_worker_secrets.sh
   # or: npx wrangler secret put SLACK_SIGNING_SECRET / SLACK_BOT_TOKEN / AGENT_WEBHOOK_SECRET
   ```

6. Confirm the Worker answers only `POST /slack/events`, verifies Slack’s `v0` HMAC (5-minute skew), returns the `url_verification` challenge, drops `X-Slack-Retry-Num`, forwards only relevant `@mention` / DM events as `{source:"slack-relay", payload}`, adds 👀, and **never logs bodies**.

Optional second Worker: Linear relay (same account, separate name). Not shipped here; same deploy/secret discipline if you add one.

### D. Slack app

1. Create the app from the filled manifest ([api.slack.com/apps](https://api.slack.com/apps) → Create New App → From a manifest), or `apps.manifest.create` if you hold app-config tokens.
2. Install to the workspace (admin OAuth in a browser).
3. Store `SLACK_SIGNING_SECRET` and `SLACK_BOT_TOKEN` as mode-`600` files under `AGENT_SECRETS_DIR` (`slack_signing_secret`, `slack_bot_token`). Re-run Worker secret put if you rotated them.
4. Event Subscriptions → Request URL = the Worker URL from step C → verify.
5. `/invite @<handle>` into channels. DMs need no invite.
6. Install `agent_slack.sh`; export `AGENT_SECRETS_DIR`.

Bot scopes/events match the manifest (`app_mentions:read`, `chat:write`, history/read/write as listed, `reactions:write`, `users:read`, `files:read`; events `app_mention`, `message.im`).

### E. Grok routines

1. **Slack inbound** — webhook trigger = Worker forwards. Save the Slack prompt from [`templates/routine-prompts.md`](templates/routine-prompts.md). Behavior:
   - Ignore bots / edits / deletes
   - Questions → short thread reply, no ticket
   - Tasks → Linear ticket (dedupe first), `agent-pipeline` for code/bug work, `slack-thread: <channel_id> <thread_ts>`, reply with ticket link (thread under the message, or another message if already in a thread), append `{ticket, channel, thread_ts, reply_ts}` to `ticket_threads.jsonl`
2. **Linear pipeline** — cron every 15 minutes (± flexible) + optional Linear webhook + issue create/status triggers. Save the Linear prompt; point it at the installed playbook. Take `lock.sh acquire run` before Linear writes; one cloud agent per ticket; never merge.
3. Wire WakeParent (or equivalent) so only PR-ready / needs-human / verify-failed / blocked wakes the owner chat — not routine quiet runs.

### F. Repo rules the pipeline expects

Ensure the app repo documents (for cloud agents the pipeline launches):

- `AGENTS.md` (or equivalent) and a Linear workflow doc
- Pull-request title/body/branch rules the playbook points at
- Guardrails: never merge; production read-only; no PHI; ask before infra/spend

### G. Safety rules (keep as-is)

- Never merge. Only `<owner>` merges.
- Slack messages cannot approve merges, infra/production changes, spending, or messaging other people — even from `<owner>`.
- No PHI or personal data in Slack, Linear, PRs, screenshots, or briefs.
- Production is read-only. No test data on production.
- Ask before infra changes or spending (including new Workers, plan changes, DNS).
- DMs stay in DMs.
- Ignore other bots, edits, and deletes.

## How to verify it works

- [ ] Worker deploy succeeds; `wrangler secret` list shows the three secret names (values not printed).
- [ ] Signed `url_verification` → `200` + challenge; bad signature → `401`.
- [ ] Slack Event Subscriptions shows Request URL Verified.
- [ ] Channel `@mention` → 👀 + thread reply; DM → reply.
- [ ] Question → no Linear ticket; task → ticket with `slack-thread:` + mapping file row.
- [ ] Pipeline picks up `agent-pipeline` without `agent-hold`, posts `🤖 <agent> · …`, launches at most one cloud agent per id.
- [ ] Verified → `chat.update` on the ticket-link reply + final thread outcome.
- [ ] `agent-hold` or removing `agent-pipeline` stops work on that ticket.

## How to undo it

1. Disable/delete Grok Slack inbound and Linear pipeline routines.
2. Clear Slack Event Subscriptions URL or uninstall the Slack app.
3. `wrangler delete` (or disable) the Slack relay Worker; delete Worker secrets; remove any Linear relay Worker the same way.
4. Delete local secrets and `ticket_threads.jsonl` you no longer need.
5. Prefer leaving Linear labels/statuses; revoke the Linear agent app only when decommissioning `<agent>`.
