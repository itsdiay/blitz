# `.cursor/agent-efficiency.json`

Written by the [grok-cloud-agent-toolkit](../../RECIPE.md) installer. Scripts in `.cursor/skills/*/scripts/` read it. Do not put secrets here.

| Field | Meaning |
| --- | --- |
| `packageManager` | `yarn` / `npm` / `pnpm` / `bun` |
| `webOrigin` / `apiOrigin` | Local URLs (`http://localhost:<port>`) |
| `github.owner` / `github.repo` | From `origin` |
| `roles` | Fixture users. Default `admin`, `member`, `viewer` |
| `database.localUrl` | Local Postgres URL |
| `database.productionHosts` | Hostname substrings to call out as prod. Empty still refuses every non-localhost write |
| `database.hostedMigrateAllowEnv` | Env flags that allow hosted migrate (default `RENDER`) |
| `database.countsTables` / `migrationsTable` | `db:readonly --counts` / `--migrations` |
| `seed.*` | Users table and column names |
| `login.kind` | `http-password` / `verify-code` / `hook` |
| `secrets.kind` | `infisical` / `dotenv` / `none` |
| `checks` | Script names for `verify` |
| `workspaces` | Path prefixes for `verify:changed` |
| `schemaPaths` | PR-body gate |
| `shot.themeStorageKey` / `signedInReady` | Optional localStorage key and ready-text |
| `start.services` | `{ name, port, command, log }` |
| `envLocal` | Gitignored overlay files start writes |
