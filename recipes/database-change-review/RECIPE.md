# Recipe: Database change review

Install a **Database change** pull-request section and a migration-only CI check into an app repo. The section scales with risk. The CI job applies that project's real migration runner on throwaway Postgres. It never uses Infisical or a hosted database.

This is not the data-map job. [Data map](../../skills/data-map/SKILL.md) still checks the map from files and does not apply SQL. This recipe is a second, path-filtered workflow for when migration SQL changes. Do not add either job as a required branch-protection check. A skipped required check fails the PR.

```text
pull request (migration SQL in the diff)
        │
        ├─ PR body has database change
        │     headings scale with the SQL (small / standard / big)
        │
        └─ Migrations apply on fresh Postgres
              only when a migration *.sql file changed
              postgres:16 service on 127.0.0.1
              the repo's own migrate command, twice
```

## The section

Copy [templates/pull-request-section.md](templates/pull-request-section.md) into the app's pull-request rule (`.cursor/rules/pull-request-body.mdc`, or the rule that already says when to write a database section). One heading: `## Database change`. Omit it when the diff does not add or edit migration SQL and does not change roles or grants.

| Tier | When | Headings |
| --- | --- | --- |
| Small | Add a column or an index, plus `CREATE EXTENSION` or `COMMENT ON` for that index. No new relationship. Not a sensitive table. | `### Objects` (markdown table), `### Checked` |
| Standard | Anything else that is not big | Summary, Objects, Additive and rollback, Growth and retention, Links |
| Big | `CREATE TABLE`, `CREATE VIEW`, `CREATE SCHEMA`, `CREATE ROLE`, `GRANT`, or `REVOKE` in the migration diff | The standard headings, plus a mermaid `erDiagram` and a mermaid `flowchart` |

CI classifies the diff with those keywords. A new foreign key, or a column on a table that holds sensitive data (health, payment, or anything this app treats as sensitive), still needs both diagrams. The keyword check does not infer that. Write the diagrams anyway.

`data-map: updated <domain-id>` stays in the section when the map was updated. Omit that line when it was not (index-only or comment-only). Do not write `data-map: not required`.

Do not paste `\d` output, query plans, or sample rows.

## What CI does

1. **PR body has database change.** On pull requests that touch the migration folder or these scripts. `node --test` on the gate, then `node scripts/check-migration-pr.mjs`. No Postgres. On `edited`, it runs only when the body change mentions `Database change`.
2. **Migrations apply on fresh Postgres.** Only when a `*.sql` file under the migration folder is in the diff, and not on a body-only edit. GitHub Actions service `postgres:16`, user `postgres`, password `postgres`, database name you choose. That password is the throwaway service. It is not a secret and not a hosted database. `scripts/ci-migrate-fresh.sh` refuses any URL whose host is not `127.0.0.1` or `localhost`, then runs the project's migrate command. The first run must print the fresh mark. The second run must print the noop mark (the ledger skips files it already applied).

The script does not print the URL. It does not call Infisical.

If numbered SQL is not a closed bootstrap (later files `ALTER` relations they never `CREATE`, or `GRANT` to roles that exist only on the hosted database), copy [templates/ci-migrate-prelude.sql](templates/ci-migrate-prelude.sql) to `scripts/ci-migrate-prelude.sql` and fill the missing objects. The prelude runs only on the throwaway database, after the URL check. Do not edit checksummed history. Do not run the prelude against a hosted database. Leave the file out when the numbered SQL already bootstraps itself.

## Templates

| Path | Copy to |
| --- | --- |
| [`templates/pull-request-section.md`](templates/pull-request-section.md) | The app's pull-request rule |
| [`templates/migration-pr-guard.yml`](templates/migration-pr-guard.yml) | `.github/workflows/migration-pr-guard.yml` |
| [`templates/check-migration-pr.mjs`](templates/check-migration-pr.mjs) | `scripts/check-migration-pr.mjs` |
| [`templates/lib/migration-pr.mjs`](templates/lib/migration-pr.mjs) | `scripts/lib/migration-pr.mjs` |
| [`templates/lib/migration-pr.test.mjs`](templates/lib/migration-pr.test.mjs) | `scripts/lib/migration-pr.test.mjs` |
| [`templates/ci-migrate-fresh.sh`](templates/ci-migrate-fresh.sh) | `scripts/ci-migrate-fresh.sh` (`chmod +x`) |
| [`templates/ci-migrate-prelude.sql`](templates/ci-migrate-prelude.sql) | `scripts/ci-migrate-prelude.sql` only when the numbered SQL is not a closed bootstrap |

## Ordered steps

1. Find the migration folder (the directory of `*.sql` files the runner applies). Call it `<migrations-dir>` with no trailing slash, for example `migrations` or `apps/server/migrations`. Find the command that applies them on a real deploy (`<migrate-command>`). Read one successful log and one second-run log so you can copy `<fresh-mark>` and `<noop-mark>`. The noop mark must not be a substring of a successful first-run log.
2. Copy the templates in the table. In `scripts/lib/migration-pr.mjs`, set `MIGRATIONS_DIR` to `"<migrations-dir>/"` (trailing slash). The test file imports that constant. Do not hardcode another repo's folder.
3. In `.github/workflows/migration-pr-guard.yml`, replace every `<placeholder>`: migrations dir, database name, install command, migrate command, fresh mark, noop mark. Point `setup-node` at the version file this repo already uses (`.nvmrc`, `.node-version`, or a pinned `node-version`). Keep the apply job's `DATABASE_URL` on `127.0.0.1`.
4. `chmod +x scripts/ci-migrate-fresh.sh`.
5. Paste the pull-request section into the app rule. If an older `## Database changes` bullet list is the only database section, replace it with this one so CI and authors share one heading.
6. Add the prelude only when step 1 shows the numbered files are not a closed bootstrap.
7. If `AGENTS.md` has a rule-enforcement table, add a row: migration SQL PRs include `## Database change`, and `migration-pr-guard` applies that SQL on throwaway Postgres (not a required check).

## Verify

From the app repo, with no hosted `DATABASE_URL`:

```bash
node --test scripts/lib/migration-pr.test.mjs
```

On a machine with local Postgres only, export `DATABASE_URL` as `postgres://postgres:postgres@127.0.0.1:<port>/<database>` plus `MIGRATE_CMD`, `CI_MIGRATE_FRESH_MARK`, and `CI_MIGRATE_NOOP_MARK`, then:

```bash
bash scripts/ci-migrate-fresh.sh
bash scripts/ci-migrate-fresh.sh
```

The first command applies from empty and the second is a no-op only when you point it at an empty database the first time. A second invocation against the same database should fail the fresh-mark check, which is what you want: the script refuses to treat an already-migrated database as a fresh apply. CI runs it once per job, against a new service, and the script itself runs the runner twice.

A hosted URL must exit non-zero and must not print the URL or the password.

## Undo

Delete `.github/workflows/migration-pr-guard.yml`, `scripts/check-migration-pr.mjs`, `scripts/lib/migration-pr.mjs`, `scripts/lib/migration-pr.test.mjs`, `scripts/ci-migrate-fresh.sh`, and `scripts/ci-migrate-prelude.sql` if you added it. Remove the Database change section from the pull-request rule. Leave the data-map check in place.
