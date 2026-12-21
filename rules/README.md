## Rules

| Rule | Applies |
| --- | --- |
| `principles` | every turn. Fix the cause, not the symptom. |
| `implement-design` | every turn. Build handoff updates from `boards/` source; evaluate with required side-by-side screenshots vs `previews/` (not in the PR). Follow the `implement-design` skill. |
| `code-organization` | `**/*.ts`, `**/*.tsx`. Where code belongs. |
| `documentation` | `**/*.ts`, `**/*.tsx`, `**/*.md`. Comments and READMEs. |
| `domain-errors` | `**/*.ts`, `**/*.tsx`. Custom errors extend DomainError. |
| `jsdoc` | `**/*.ts`, `**/*.tsx`. Function comments are JSDoc with `@description`. |
| `typescript` | `**/*.ts`, `**/*.tsx`. Avoid `any`. |
| `package-manager` | `**/package.json`, `**/yarn.lock`. Use Yarn. |
| `packages-no-process-env` | `packages/**`. Packages never read `process.env`. |
| `state-management` | `**/*.ts`, `**/*.tsx`. Choose frontend state. |
| `processing-lists` | `**/*.ts`, `**/*.tsx`. Async work over a list. |
| `testing` | `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`, `**/*.spec.tsx`. When to add tests. |
| `testing-writing-tests` | `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`, `**/*.spec.tsx`. Vitest structure, mocks, and assertions. |
| `testing-raw-sql` | `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`, `**/*.spec.tsx`. Raw SQL tests hit a real database. |
| `pull-requests` | when relevant, not every turn. Never push to `main` or merge without an explicit ask; push the PR first and fix if checks fail. Full workflow: `skills/pull-request`. |
| `prod-debugging` | when relevant, not every turn. Pull logs first before speculating from code; Loki read creds live in org `infra` Infisical (`/grafana`); fall back to platform logs if Loki has no streams. Full workflow: `skills/prod-debug`. |
| `repo-rules` | when relevant, not every turn. Where app repos keep agent rules (`local-dev.md`, optional `cloud-agent.md`, optional `skills-index.md`). |
| `long-running-dev-servers` | when relevant, not every turn. Do not start `yarn dev` in an agent shell. |
| `technologies/bigquery` | `src/lib/bigquery/**/*`, `src/models/listings/**/*.ts`, `scripts/tasks/validateCdc*.ts`, `scripts/tasks/rebuildServeTables.ts`, `scripts/tasks/benchServeTables.ts`, `scripts/tasks/retireActiveListings.ts`, `scripts/sql/serve/**/*`, `@types/node.d.ts`. BigQuery CDC and serve tables. |
| `technologies/graphql-server` | when relevant, not every turn. GraphQL schemas, resolvers, queries, and codegen. |
| `technologies/graphql-web` | when relevant, not every turn. Web GraphQL queries, documents, and codegen. |
| `technologies/prisma-migrations` | `prisma/schema.prisma`, `prisma/migrations/**`. Create schema migrations with `yarn db:migrate`. |
| `technologies/prisma-postgresql` | when relevant, not every turn. Prisma and PostgreSQL queries. |
| `technologies/workers` | when relevant, not every turn. Background workers. |
| `technologies/redux` | when relevant, not every turn. Redux state, actions, and logic. |
| `technologies/styled-components` | when relevant, not every turn. Styling and theming React components. |
| `technologies/zustand` | `app/stores/zustand/**`. Zustand store layout and usage. |
| `technologies/zustand/json-serializable-state` | `app/stores/zustand/**`. Persisted Zustand state must be JSON-serializable. |
| `technologies/zustand/no-aggregate-hooks` | every turn (`app/stores/zustand/**`). Call store actions directly and use specific selectors. |
| `technologies/zustand/normalized-store-lists` | every turn. Pass list ids and read each entity in the row. |
| `technologies/zustand/zustand-considerations` | `app/stores/zustand/**`. Zustand performance trade-offs. |
| `technologies/zustand/zustand-conventions` | `app/stores/zustand/**`. Conventions for implementing Zustand stores. |
