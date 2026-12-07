#!/bin/bash
# Usage (via git credential.helper with !):
#   git config --global credential.https://github.com/<OWNER>.helper \
#     '!/path/to/github-credential-helper.sh /path/to/GITHUB_TOKEN_<OWNER>'
# On get: prints username=x-access-token and password=<token file, newline stripped>.
# store / erase: no-op. Never logs the token.
set -euo pipefail
TOKEN_FILE=${1:?token file}
OP=${2:-}
if [ -z "$OP" ]; then
  read -r OP || true
fi
case "$OP" in
  get)
    if [ ! -f "$TOKEN_FILE" ]; then
      exit 0
    fi
    token=$(tr -d '\n\r' < "$TOKEN_FILE")
    printf 'username=x-access-token\npassword=%s\n' "$token"
    ;;
  store|erase)
    ;;
  *)
    ;;
esac
