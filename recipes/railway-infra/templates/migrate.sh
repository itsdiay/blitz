#!/bin/sh
# One-shot migrations. Same five bootstrap vars as start.sh. The migrate
# command runs under `infisical run`, so DATABASE_URL comes from Infisical.
set -e

# Repo root, so `yarn workspace` resolves. This file lives in apps/<app>/.
cd "$(dirname "$0")/../.."

for var in INFISICAL_SITE_URL INFISICAL_CLIENT_ID INFISICAL_CLIENT_SECRET INFISICAL_PROJECT_ID INFISICAL_ENVIRONMENT; do
  eval "value=\$$var"
  if [ -z "$value" ]; then
    echo "ERROR: $var is required to bootstrap Infisical but is unset" >&2
    exit 1
  fi
done

export INFISICAL_API_URL="$INFISICAL_SITE_URL"

export INFISICAL_UNIVERSAL_AUTH_CLIENT_ID="$INFISICAL_CLIENT_ID"
export INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET="$INFISICAL_CLIENT_SECRET"

INFISICAL_TOKEN=$(infisical login --method=universal-auth --plain --silent)

if [ -z "$INFISICAL_TOKEN" ]; then
  echo "ERROR: infisical login returned an empty token - check INFISICAL_CLIENT_ID/SECRET and INFISICAL_SITE_URL" >&2
  exit 1
fi
export INFISICAL_TOKEN

unset INFISICAL_UNIVERSAL_AUTH_CLIENT_ID INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET
unset INFISICAL_CLIENT_ID INFISICAL_CLIENT_SECRET

echo "migrate: INFISICAL_ENVIRONMENT=${INFISICAL_ENVIRONMENT}"

exec infisical run \
  --token "$INFISICAL_TOKEN" \
  --projectId "$INFISICAL_PROJECT_ID" \
  --env "$INFISICAL_ENVIRONMENT" \
  --recursive \
  -- yarn workspace @<scope>/<app> db:migrate
