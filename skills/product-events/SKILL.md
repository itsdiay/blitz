---
name: product-events
description: >-
  Instrument a business/product event with structured logging and team
  notifications (Slack by default). Use when adding signup, order, deposit,
  checkout, or cancellation logging/notifications, setting up the repo's
  logger/Slack scaffolding, or auditing logging in a flow.
---

# Product events

Instrument a meaningful business event in the **app you are working in**: structured logs plus a team notification. Slack is the default notification channel. This is not Grafana/OTLP metrics and not an error-alert webhook.

This skill ships in Blitz. It does not instrument Blitz.

Copy-ready Slack `mrkdwn` examples: [references/slack-message-patterns.md](references/slack-message-patterns.md).

## When to use

- A user/product flow needs a notification or a business-event log: new user signup, order created/filled/failed, deposit, checkout, cancellation, subscription.
- The repo has no logging or Slack notification scaffolding yet, or the existing path is an incoming webhook used for error alerts.
- Auditing logging in a flow: missing milestones, `console.log`, secrets in context, or a notifier that can fail the request.

Do not use this skill for dashboards, traces, or OTLP/Grafana metrics.

## Order

1. **Find the logger.** Use the repo's structured logger. Add a namespaced logger for this domain if one is missing (`Auth`, `Orders`, `SlackUsers`). Never `console.log` / `console.error`.
2. **Find Slack wiring.** Prefer an existing `packages/slack` + `apps/<app>/src/lib/slack/`. If the repo has no Slack client, add one (package layout below). Do not reuse `SLACK_WEBHOOK_URL`.
3. **Env names.** Document `SLACK_TOKEN` and `SLACK_<EVENT>_CHANNEL_ID` in `apps/<app>/.env.example`. Put real values in Infisical. Never commit the bot token.
4. **Infisical preflight.** Before finishing, check whether `SLACK_TOKEN` and the event's `SLACK_<EVENT>_CHANNEL_ID` exist in Infisical (**names/existence only — never print values**). If either is missing, stop and prompt the user with the setup steps below. Do not invent values. Do not skip the prompt.
5. **Log the flow.** Entry, milestone transitions, external side effects, recoverable vs fatal failures. Business events at `highlight` (or an explicit event name like `user_registered`).
6. **Notify Slack.** Formatters in a domain repository. Fire-and-forget delivery. Stable `messageId`s. Threaded `*… Details*` reply. Missing token/channel: log and return, do not throw.
7. **Unit tests.** Formatting, missing-env no-op, swallowed notifier errors, dedupe (new user fires once, not on repeat logins).
8. **End-to-end Slack proof.** Trigger the real event against the local DB and Infisical/dev secrets so the notification lands in its channel. Screenshot the parent (and thread, if any). Commit that shot to the feature map and embed a copy on the PR via `/pull-request` (`pr-screenshots`).
9. **Report.** What was instrumented, which env names were added, whether Infisical had the keys (present/missing only), and the Slack screenshot paths (feature map + `## Evidence`).

## Structured logging

Always the repo's structured logger. If the logger already defines levels, use those. Default hierarchy, most to least verbose:

`debug` < `info` < `warn` < `error` < `highlight` < `critical`

Some loggers insert `ok` after `debug`, or place `highlight` next to `warn`. A smaller set (`info` / `warn` / `error`) is fine: map `highlight` onto the highest non-fatal event the logger has (`info` plus an `event` key, or `warn` if that is the only standout level).

| Level | Use |
| --- | --- |
| `debug` | Flow detail, local-only payloads |
| `info` | Entry, milestone, successful side effect |
| `warn` | Recoverable: missing Slack config, rate limit, retry |
| `error` | Operation failed; request may still return |
| `highlight` | High-value business event: signup, order filled, deposit |
| `critical` | Process cannot continue: data loss, auth bypass |

Reusable namespaced loggers per domain (`Slack`, `SlackUsers`, `Auth`, `Orders`). Spawn a child logger for request/flow context when the logger supports `spawn`. Do not create one-off loggers inline in handlers.

```typescript
ordersLogger.highlight("Order filled", {
  order_id: order.id,
  user_id: order.userId,
  status: order.status,
})
```

Rules:

- Context keys are `snake_case` (`user_id`, `order_id`, `channel_id`). Nested objects passed through keep their own keys; the top-level key is still `snake_case`.
- Error objects go through structured helpers (`logError` / `warnError` / `logCritical`, or `errorMeta` / `extractErrorDetails` if that is what the logger exports). Do not concatenate `error` into the message string.
- Never log secrets, tokens, passwords, authorization headers, or unnecessary sensitive PII (full payment PAN, session cookies). Email/handle is allowed on a signup event when the product already shows it to the team.
- Never dump huge raw objects or payloads. Pick the fields that matter. Full blobs only at `debug`.
- Do not log inside tight loops.
- Logging and notification errors must not break the user flow. Catch, `logError`/`warnError`, return.

Log these points in a flow:

1. **Entry** — request accepted, with ids.
2. **Milestones** — state transitions (`pending` → `filled`).
3. **Side effects** — Slack enqueue, email, fulfillment enqueue.
4. **Recoverable failure** — `warn` / `warnError`, then continue.
5. **Fatal failure** — `logError` or `logCritical`, then the domain error the handler already throws.

## Slack package and wiring

Product events use a Slack Bot (`SLACK_TOKEN`, `xoxb-...`) with `chat:write`. Do not overload an error-alert incoming webhook (`SLACK_WEBHOOK_URL`).

**Yarn workspace.** Thin `@slack/web-api` `WebClient` wrapper in `packages/slack`. Rate-limit retry. 4,000-character sanitization. **The package never reads `process.env`.** The app injects `token` and `logger` at startup. Follow [add-package](../../recipes/yarn-monorepo-scaffold/add-package/SKILL.md) and [packages-no-process-env](../../rules/packages-no-process-env.mdc). Copy `packages/slack` from this repo if it exists. If this repo has no slack package yet, the canonical source is the canonical reference repo: copy `packages/slack` only, not that repo's full package list. Keep this repo's npm scope (`@<scope>/slack`).

App wiring:

```text
apps/<app>/src/lib/slack/client.ts          # SlackService({ token, logger })
apps/<app>/src/lib/slack/slack.repository.ts # notifyX, buildXMessage
apps/<app>/src/lib/slack/<event>Message.ts   # mrkdwn formatters
apps/<app>/src/lib/loggers.ts                # Slack, SlackUsers, SlackOrders, …
apps/<app>/src/env.ts                        # reads process.env, passes config in
```

```typescript
export const slackService = new SlackService({
  token: env.slackToken,
  logger: slackLogger,
})
```

The repository owns event formatters and send/enqueue. The package posts/edits/deletes. Domain code calls `SlackRepository.notifyUserCreated(user)` (or the equivalent) and does not talk to `WebClient`.

**No workspace yet.** Put the same thin wrapper under `src/lib/slack/` and inject `token` + `logger` from the app. Still no `process.env` inside the wrapper.

If the repo already has a Slack client, keep it. Do not add a second one.

## Env vars and Infisical

| Var | Role |
| --- | --- |
| `SLACK_TOKEN` | Bot token (`xoxb-...`). Empty disables every product-event notify. |
| `SLACK_<EVENT>_CHANNEL_ID` | Per-event channel, e.g. `SLACK_USERS_CHANNEL_ID`, `SLACK_ORDERS_CHANNEL_ID`, `SLACK_DEPOSITS_CHANNEL_ID`. |
| `SLACK_SEND_SYNC` | Optional. `true` sends in-process for test/dev when a queue worker exists. |

Document every name in `apps/<app>/.env.example` (or the stage `*.example` this app already ships). Values live in Infisical. Channel ids in examples are placeholders. Never commit `xoxb-`. Infisical inject and `infisical secrets set`: [infisical.md](../../recipes/yarn-monorepo-scaffold/add-app/references/infisical.md). Do not use the Infisical website.

`env.ts` treats these as optional. Missing token or channel must not fail boot.

### Preflight (required before finish)

`PROJECT_ID` is `workspaceId` from `apps/<app>/.infisical.json`. Env slug is `INFISICAL_ENVIRONMENT`, else `defaultEnvironment`, else `dev`. Check existence only; discard the value:

```bash
present() {
  name="$1"
  if infisical secrets get "$name" \
      --projectId "$PROJECT_ID" --env "$ENV_SLUG" --path / \
      --plain --silent >/dev/null 2>&1; then
    echo "$name: present"
  else
    echo "$name: missing"
  fi
}
present SLACK_TOKEN
present SLACK_<EVENT>_CHANNEL_ID
```

Never echo `--plain` output. Never paste a token, channel id, or `workspaceId` into a PR, log, or rule file.

If a name is missing, Infisical is unreachable, or the app has no Infisical project, **prompt the user** with these steps. Do not proceed as if Slack were configured.

1. Create or pick a Slack Bot app. Bot token scope: `chat:write`. Copy the bot token (`xoxb-...`).
2. Create a channel named `#<product>-<event-plural>`: `#<product>-new-users`, `#<product>-orders`, `#<product>-deposits`.
3. Invite the bot: `/invite @BotName` in that channel. Copy the channel id (`C…`).
4. Store both in Infisical (`infisical secrets set`, value in a `0600` file, `--projectId`, `--env`, `--path /`, `--silent`). Names: `SLACK_TOKEN` and `SLACK_<EVENT>_CHANNEL_ID`.

## Delivery and resilience

Never fail or delay the user's request because Slack is down, unconfigured, or slow.

- Queue worker when the repo has one (BullMQ `notify-slack`). Otherwise `void notify(...).catch(...)`.
- Optional `SLACK_SEND_SYNC=true` runs the send in-process for tests/dev. Default stays async.
- If `SLACK_TOKEN` or the event channel id is unset: log `debug` or `warn`, return. Do not throw.
- The notify function catches its own errors, logs them, and returns.
- `unfurlLinks: false`. `unfurlMedia: false` when the wrapper accepts it.
- Stable `messageId`s so lifecycle updates edit in place: `user-created-${id}`, `order-created-${id}`, `credit-${id}`.
- Secondary metadata in a threaded `*… Details*` reply (`user-details-${id}`, `order-details-${id}`). Delay ~2s when queued so the parent exists first.
- Call notify only from the create/transition path. A login must not enqueue `user-created-${id}` again. The stable id also makes a repeat enqueue an edit, not a second post, when the worker upserts by `messageId`.

## Slack message craft

Clean Slack `mrkdwn` **text**. Not Block Kit JSON. Not legacy attachments. Desktop and mobile must scan in one glance.

Lead with an expressive emoji + concise bold headline. Then emoji-prefixed `*Label:* value` lines. Values are **plain text** — names, emails, roles, handles, statuses. Do not wrap those in backticks; a channel full of inline code is harder to scan than bold labels plus ordinary text. Reserve `` `code` `` spans only for raw tokens or JSON snippets (ids, hashes, account ids, error fences). `<url|label>` for links. `compact` / `.filter(Boolean)` so empty optional fields disappear. Never print `N/A` or `undefined`.

Semantic emojis:

| Domain | Emojis |
| --- | --- |
| Users / signups | `👋` new user, `🏷️` role/kind, `📧` email, `👤` name, `🔑` auth method |
| Orders / commerce | `💰` / `💥` headline, `🟢` purchase, `🔴` return, `💵` value, `📊` totals, `📈` / `📉` total, `📍` platform, `🔗` ids/links |
| Statuses | `🆕` open, `⏳` pending, `✅` fulfilled/success, `❌` / `⛔️` failed, `🗑️` cancelled |

Cancelled: strike the parent lines with `~…~`. Failure details: fenced code block, truncated. Parent stays short; ids, hashes, and timestamps go in the thread.

Examples to copy: [references/slack-message-patterns.md](references/slack-message-patterns.md).

## Unit tests

Vitest, next to the formatters / repository. Typed factories, no `as` casts ([testing](../../rules/testing.mdc)).

Cover:

- **Formatting.** Parent + `*User Details*` / `*Order Details*` match the expected `mrkdwn`. Optional fields omitted when null. Cancelled lines struck through. Failure text in a code fence. Parent values (name, email, role, handle) are plain text, not backticked.
- **Missing env.** Unset `SLACK_TOKEN` or channel id: no post, no throw.
- **Error swallowing.** Mocked Slack/queue rejection does not reject the caller (signup/order still succeeds).
- **Dedupe.** `notifyUserCreated` (or equivalent) runs from the create path only. A second login does not enqueue another parent. Repeat notify with the same `messageId` is an edit, not a second post, when the worker supports it.

## End-to-end Slack proof

Matching `mrkdwn` in Vitest is not proof the notification works. Every new or changed product event must land a **real Slack message** in its channel before the PR is opened. Treat that Slack post as user-visible evidence for `/pull-request` even though it is not an in-app screen.

1. Start the target app from `.cursor/rules/local-dev.mdc` (path: [repo-rules](../../rules/repo-rules.mdc)). Use the local DB and Infisical/dev secrets (`SLACK_TOKEN`, `SLACK_<EVENT>_CHANNEL_ID`). If a queue worker exists, set `SLACK_SEND_SYNC=true` so the post happens in-process. Do not mock Slack for this step.
2. Drive the real flow (signup, place order, deposit, cancel). Confirm the parent appears in `#<product>-<event-plural>` and the `*… Details*` thread reply appears when the event has one.
3. Screenshot what Slack actually rendered: the parent message, and the expanded thread if there is one. Capture Slack itself (desktop app or `slack.com`), not a mock, not the `mrkdwn` source. PNG only. The `/pull-request` address-bar rule applies to web-app / local-build shots of the product UI, not to Slack.
4. Put that screenshot in **both** places — they are not interchangeable. The same capture is two files: one committed with the map, one uploaded to `pr-screenshots`.

### Feature map (living)

Commit the shot with the map on the PR branch so reviewers and future agents can see the real Slack format. Path: the target repo's `.cursor/skills/feature-map/references/features/screenshots/<feature-id>/<state>.png` (see `/feature-map`). Typical states: `slack-parent.png`, `slack-thread.png`. Update that feature file's `Screenshots` section. Scoped `/feature-map` for this event. These stay with the code; they are not ephemeral. Do not use the feature-map path as the PR `![](...)` src.

### PR description (ephemeral)

Follow `/pull-request` [Inline screenshots](../pull-request/SKILL.md#inline-screenshots) exactly. Copy the Slack PNG onto `pr-screenshots` for the PR embed. The living map shot stays committed with the map; do not use that path as the `![](...)` src.

Ephemeral PR verification shots live on an **orphan** `pr-screenshots` branch in the **same** GitHub repo. GitHub web renders the `?raw=true` image with the viewer's repo permissions, public or private. GitHub Mobile and some PR viewers (including Cursor's) often do not; each image therefore has a short fallback link line immediately under it.

Feature-map screenshots are separate. They stay committed with the code under the target repo's `.cursor/skills/feature-map/references/features/screenshots/` (see `/feature-map`). Do not put those on `pr-screenshots`. Do not put PR verification shots into the feature-map tree. That separation is where each *file* lives: copy the same Slack PNG into both trees. Do not use the feature-map path as the PR `![](...)` src.

Each shot is two lines. Always keep the inline image. Always add `[GitHub](...)` on the next line (blob URL, no `?raw=true` — that page is clickable in GitHub Mobile). Link text is the host name only; do not write "view in GitHub" or similar. Embed in `## Evidence`:

```markdown
![caption](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

Blitz users may not be using Cursor. Add a host link **only** when this run actually has a hosted screenshot/artifact URL:

- Cursor, with an artifact URL (cloud agents: copy the PNG to `/opt/cursor/artifacts/` so the PR tool can rewrite a cited path): `[Cursor](<artifact-url>) · [GitHub](...)`
- Another agent/interface with its own hosted viewer: `[<Host>](<url>) · [GitHub](...)` using that host's short name
- No hosted viewer: `[GitHub](...)` only. Do not invent a `[Cursor]` link.

```markdown
![caption](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)
[Cursor](<artifact-url>) · [GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)
```

`<folder>` is the PR number (`pr-12`) when the PR already exists, otherwise the current branch slug (`/` → `-`). `<name>` is a short kebab file stem (`slack-new-user.png`). PNG only for inline evidence.

Upload procedure, worktree sequence, and the `Do not` list: [pull-request Inline screenshots](../pull-request/SKILL.md#inline-screenshots). Copy the PNG into a `pr-screenshots` worktree; do not add it in the PR worktree. **Do not** use a Cursor/artifact URL or `/opt/cursor/artifacts/` path as the `![](...)` image src. GitHub's camo proxy cannot fetch those, so the inline image breaks. They are fine as the `[Cursor]` (or other host) fallback href. Do not use `raw.githubusercontent.com` URLs. They break on private repos. Do not commit ephemeral PR shots onto the PR branch. Do not merge `pr-screenshots` into `main`.

Skip this proof only when Infisical preflight already stopped the work (missing `SLACK_TOKEN` / channel id). Do not skip because unit tests passed. Do not ship a synthetic or mock screenshot as proof the notification works.

## Anti-patterns

- `console.log` / `console.error` in app or package code.
- `packages/slack` (or any wrapper) reading `process.env`.
- Product events posted to `SLACK_WEBHOOK_URL`.
- `await notifySlack()` on the request path with no queue and no `void`/`catch`.
- Throwing when Slack is unset.
- Block Kit JSON for a product event.
- `N/A` / `undefined` lines.
- Logging the bot token, a raw webhook payload, or a full request body.
- Firing "new user" on every session create.
- A second Slack client beside the one this repo already has.
- Backticks around names, emails, roles, or handles in Slack `mrkdwn`.
- Opening a product-event PR without a real Slack screenshot in the feature map and in `## Evidence`.
