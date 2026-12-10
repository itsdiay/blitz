#!/bin/sh
# Container entry. The five INFISICAL_* names are plain Railway (or GKE
# Secret) env. App secrets are injected from that app's Infisical project.
# This script does not read .env files.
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

# The CLI reads INFISICAL_API_URL for the Infisical domain.
export INFISICAL_API_URL="$INFISICAL_SITE_URL"

# Env credentials so the client secret is not on process argv (ps, /proc).
export INFISICAL_UNIVERSAL_AUTH_CLIENT_ID="$INFISICAL_CLIENT_ID"
export INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET="$INFISICAL_CLIENT_SECRET"

# `export VAR=$(cmd)` masks the command's exit code, so a failed login would
# pass `set -e` and boot with an empty token. Capture, then check.
INFISICAL_TOKEN=$(infisical login --method=universal-auth --plain --silent)

if [ -z "$INFISICAL_TOKEN" ]; then
  echo "ERROR: infisical login returned an empty token - check INFISICAL_CLIENT_ID/SECRET and INFISICAL_SITE_URL" >&2
  exit 1
fi
export INFISICAL_TOKEN

unset INFISICAL_UNIVERSAL_AUTH_CLIENT_ID INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET
unset INFISICAL_CLIENT_ID INFISICAL_CLIENT_SECRET

echo "boot: PORT=${PORT:-<port>} PROCESS_ROLE=${PROCESS_ROLE:-} INFISICAL_ENVIRONMENT=${INFISICAL_ENVIRONMENT}"

exec infisical run \
  --token "$INFISICAL_TOKEN" \
  --projectId "$INFISICAL_PROJECT_ID" \
  --env "$INFISICAL_ENVIRONMENT" \
  --recursive \
  -- yarn workspace @<scope>/<app> start
