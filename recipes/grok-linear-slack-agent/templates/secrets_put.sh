#!/bin/bash
# Usage: secrets_put.sh <folder e.g. slack> <SECRET_NAME> <file>
# Upserts into an Infisical project (default env prod) at /<folder>. Prints no values.
set -e
F=$1; N=$2; V=$(cat "$3")
D=${INFISICAL_SITE_URL:-https://app.infisical.com}
P=${INFISICAL_PROJECT_ID:?set INFISICAL_PROJECT_ID}
E=${INF_ENV:-prod}
CLIENT_ID=${INFISICAL_CLIENT_ID:?set INFISICAL_CLIENT_ID}
CLIENT_SECRET=${INFISICAL_CLIENT_SECRET:?set INFISICAL_CLIENT_SECRET}
T=$(curl -s -X POST "$D/api/v1/auth/universal-auth/login" -H 'content-type: application/json' -d "{\"clientId\":\"$CLIENT_ID\",\"clientSecret\":\"$CLIENT_SECRET\"}" | jq -r .accessToken)
curl -s -o /dev/null -X POST "$D/api/v1/folders" -H "Authorization: Bearer $T" -H 'content-type: application/json' -d "{\"workspaceId\":\"$P\",\"environment\":\"$E\",\"name\":\"$F\",\"path\":\"/\"}" || true
body=$(jq -n --arg w "$P" --arg e "$E" --arg p "/$F" --arg v "$V" '{workspaceId:$w,environment:$e,secretPath:$p,secretValue:$v,type:"shared"}')
c=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$D/api/v3/secrets/raw/$N" -H "Authorization: Bearer $T" -H 'content-type: application/json' -d "$body")
[ "$c" = 200 ] || c=$(curl -s -o /dev/null -w '%{http_code}' -X PATCH "$D/api/v3/secrets/raw/$N" -H "Authorization: Bearer $T" -H 'content-type: application/json' -d "$body")
echo "$N -> /$F ($E): HTTP $c"
