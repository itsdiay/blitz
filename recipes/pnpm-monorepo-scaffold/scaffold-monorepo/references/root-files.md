# Root files for a pnpm monorepo

Create each file at the repository root. Replace `<product>` and `<scope>` with this repo's name. Do not commit live URLs, passwords, or Infisical IDs.

## `pnpm-workspace.yaml`

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

## `package.json`

```json
{
  "name": "<product>",
  "private": true,
  "packageManager": "pnpm@10.6.5",
  "engines": {
    "node": ">=22.13"
  },
  "scripts": {
    "build": "turbo run build",
    "typecheck": "turbo run build --filter=./packages/* && turbo run typecheck --filter=./apps/*",
    "test": "turbo run test",
    "lint": "biome check .",
    "lint:fix": "biome check --write .",
    "verify": "pnpm lint && pnpm typecheck && pnpm test",
    "infisical:exec": "bash scripts/infisical-dev.sh"
  },
  "devDependencies": {
    "@biomejs/biome": "^1.9.4",
    "@types/node": "^22.13.10",
    "turbo": "^2.4.4",
    "typescript": "^5.8.2",
    "vitest": "^3.1.1"
  }
}
```

Add `dev:<app>` scripts (e.g. `pnpm --filter @<scope>/api dev`) and database scripts (`db:generate`, `db:migrate`) as apps and packages are added. Individual `packages/*` workspaces keep their own `"typecheck"` script for single-package runs, while root `pnpm typecheck` builds `packages/*` once (which already full-typechecks them) and then typechecks `apps/*` to avoid running `tsc` twice on every library package.

## `.nvmrc` and Corepack

- `.nvmrc`: `22.15.1` (Node 22 LTS).
- In non-interactive shells, set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` so Corepack fetches the pinned `pnpm` version without waiting on a prompt.
- CI uses `pnpm/action-setup@v4` followed by `actions/setup-node@v4` with `node-version-file: .nvmrc` and `cache: pnpm`, then `pnpm install --frozen-lockfile`.

## `tsconfig.base.json`

```json
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2023"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "resolveJsonModule": true,
    "isolatedModules": true
  }
}
```

Backend apps and packages keep `NodeNext`. Frontend Vite apps override `module: "ESNext"`, `moduleResolution: "Bundler"`, `jsx: "react-jsx"`, and `noEmit: true`.

## `turbo.json`

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "@<scope>/web#build": {
      "dependsOn": ["^build"],
      "env": ["VITE_API_URL"],
      "outputs": ["dist/**"]
    },
    "typecheck": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["^build"],
      "passThroughEnv": ["DATABASE_URL"]
    }
  }
}
```

## `biome.json`

```json
{
  "$schema": "https://biomejs.dev/schemas/1.9.4/schema.json",
  "vcs": {
    "enabled": true,
    "clientKind": "git",
    "useIgnoreFile": true
  },
  "files": {
    "ignoreUnknown": true,
    "ignore": ["dist", "node_modules", ".turbo", ".design", ".railway"]
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "style": {
        "useImportType": "error",
        "noNonNullAssertion": "warn"
      },
      "suspicious": {
        "noExplicitAny": "error"
      }
    }
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "double",
      "semicolons": "always"
    }
  }
}
```

## Local data, CI, and docs

- `docker-compose.yml`: Include only services the repo actually uses (e.g. `postgres:16-alpine` on `5432`, `redis:7-alpine` on `6379`) with healthchecks and named volumes.
- `scripts/infisical-dev.sh`: Reads `<app-dir>/.infisical.json` and runs `infisical run --projectId=... --env=... -- <cmd>`. If `.infisical.json` does not exist yet, warn and exec with local env so fresh repos still run locally.
- `.github/scripts/ci-gate.mjs`: Copy from [`templates/ci-gate.mjs`](../../templates/ci-gate.mjs).
- `.github/workflows/ci.yml`: `ci-gate` job + `ts-verify` job (`pnpm install --frozen-lockfile`, `actions/cache@v4` on `.turbo/cache` with `key: ${{ runner.os }}-turbo-${{ github.sha }}` and `restore-keys: ${{ runner.os }}-turbo-`, `pnpm verify`, then `pnpm exec turbo run build --filter=@<scope>/api... --filter=@<scope>/web...` instead of raw `pnpm --filter ... build`, so upstream packages reuse Turbo cache instead of rebuilding a third time). List every build-time `VITE_*` env var in `@<scope>/web#build.env` in `turbo.json`. Do not put deploy jobs in CI when deploying via Railway GitHub source.
- `.gitignore`: Ignore `node_modules`, `dist`, `.turbo`, `.env`, `.env.local`, `apps/*/.env.local`, `coverage`, `*.log`, `.DS_Store`. Keep `*.example` committed.
- `AGENTS.md` and `.agents/rules/local-dev.md`: Short instructions on layout, `@<scope>/*` packages, zero `process.env` in `packages/`, and local startup commands.
