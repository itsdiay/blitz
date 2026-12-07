#!/bin/bash
# Usage: infisical_get.sh <folder e.g. github> <SECRET_NAME> <outfile>
# Fetches one secret from an Infisical project (default env prod) at /<folder>.
# Writes the value to <outfile> under umask 077. Prints only "ok <bytes>" or "not found".
set -euo pipefail
F=${1:?folder}; N=${2:?name}; OUT=${3:?outfile}
D=${INFISICAL_SITE_URL:-https://app.infisical.com}
P=${INFISICAL_PROJECT_ID:?set INFISICAL_PROJECT_ID}
E=${INF_ENV:-prod}
CLIENT_ID=${INFISICAL_CLIENT_ID:?set INFISICAL_CLIENT_ID}
CLIENT_SECRET=${INFISICAL_CLIENT_SECRET:?set INFISICAL_CLIENT_SECRET}
T=$(curl -sS -X POST "$D/api/v1/auth/universal-auth/login" \
  -H 'content-type: application/json' \
  -d "{\"clientId\":\"$CLIENT_ID\",\"clientSecret\":\"$CLIENT_SECRET\"}" | jq -r .accessToken)
umask 077
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
code=$(curl -sS -o "$tmp" -w '%{http_code}' \
  -H "Authorization: Bearer $T" \
  "$D/api/v3/secrets/raw/$N?workspaceId=$P&environment=$E&secretPath=/$F")
if [ "$code" != 200 ]; then
  echo "not found"
  exit 1
fi
jq -er '.secret.secretValue' "$tmp" > "$OUT"
chmod 600 "$OUT"
bytes=$(wc -c < "$OUT" | tr -d ' ')
echo "ok $bytes"
