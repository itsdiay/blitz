#!/usr/bin/env bash
# Usage: agent_slack.sh <method> '<json>'  -> calls https://slack.com/api/<method> as the agent bot; prints the JSON response.
set -euo pipefail
F=${AGENT_SECRETS_DIR:?set AGENT_SECRETS_DIR}/slack_bot_token
[ -s "$F" ] || { echo "missing $F" >&2; exit 1; }
curl -s -X POST "https://slack.com/api/$1" -H "Authorization: Bearer $(tr -d '\n' < "$F")" \
  -H 'content-type: application/json; charset=utf-8' --data "${2:-{\}}"
echo
