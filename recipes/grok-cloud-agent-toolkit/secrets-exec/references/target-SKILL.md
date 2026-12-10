---
name: secrets-exec
description: Run a command with secrets injected (Infisical or dotenv). Use instead of rebuilding secrets-manager login inline.
---

# Secrets exec

Kind: {{secretsKind}}. Prefix: `{{envPrefix}}_INFISICAL_*`. Do not rebuild `infisical login --plain` inline. Never print the token, client secret, or `DATABASE_URL`.

## Command

```bash
{{secretsCommand}} -- <cmd>
{{secretsCommand}} --env prod -- <cmd>
```

Auth (Infisical, first match): `{{envPrefix}}_INFISICAL_CLIENT_ID` / `SECRET` machine identity, else `INFISICAL_TOKEN`, else the logged-in CLI session.
