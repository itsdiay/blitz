#!/usr/bin/env bash
# Puts SLACK_SIGNING_SECRET / SLACK_BOT_TOKEN / AGENT_WEBHOOK_SECRET on the <agent>-slack-relay Worker from secrets files. Prints no secrets.
set -euo pipefail
S=${AGENT_SECRETS_DIR:?set AGENT_SECRETS_DIR}
RELAY_DIR=${SLACK_RELAY_DIR:?set SLACK_RELAY_DIR}
# Expect CLOUDFLARE_API_TOKEN (and account id if needed) already in the environment.
[ -n "${CLOUDFLARE_API_TOKEN:-}" ] || { echo "no CLOUDFLARE_API_TOKEN" >&2; exit 1; }
cd "$RELAY_DIR"
put() { if [ -s "$S/$2" ]; then tr -d '\n' < "$S/$2" | npx wrangler secret put "$1" 2>&1 | grep -iE "success|error" | sed -E 's/[A-Za-z0-9_-]{30,}/REDACTED/g'; else echo "skip $1: $S/$2 missing"; fi; }
put SLACK_SIGNING_SECRET slack_signing_secret
put SLACK_BOT_TOKEN slack_bot_token
put AGENT_WEBHOOK_SECRET agent_webhook_secret
