# Biome

Canonical source, named once: the canonical reference repo. The config file is the repo-root `biome.json`. There is no `biome.jsonc`. Do not add `apps/<name>/biome.json` when the repo already has that root file.

## Scripts

Root `package.json`:

```json
"lint": "biome lint --config-path ./biome.json apps packages",
"lint:errors": "biome lint --config-path ./biome.json --diagnostic-level=error apps packages",
"lint:fix": "biome lint --config-path ./biome.json --write apps packages"
```

There is no `format` script. Formatter settings live in `biome.json`. `lint:fix` is the write command.

Each app package copies the sibling:

```json
"lint": "biome lint ."
```

That command walks up to the root config. CI does not call the app script. CI runs `yarn lint:errors`.

## Config keys

Copy the root file. Keys that decide whether a new app is linted:

- `$schema` pinned to the `@biomejs/biome` version in the root `devDependencies` (currently the 2.4.12 schema).
- `vcs.enabled`, `vcs.clientKind` `git`, `vcs.useIgnoreFile` true.
- `files.ignoreUnknown` true.
- `files.includes` is an allowlist. A path that is not listed is not linted, even though the script passes `apps packages`. Add this app's glob beside the globs already there, for example `apps/<name>/**`, and keep the existing negations (`!**/node_modules`, `!**/dist`, `!**/.next`, `!**/*.test.ts`, `!yarn.lock`).
- `formatter`: `indentStyle` `space`, `indentWidth` 2, `lineWidth` 100, `lineEnding` `lf`.
- `javascript.formatter`: `quoteStyle` `single`, `jsxQuoteStyle` `double`, `semicolons` `asNeeded`, `trailingCommas` `es5`.
- `linter.enabled` true, `linter.rules.recommended` false. `nursery.noFloatingPromises` is `error`. Other rules in the file are `warn`. Copy them. Do not flip `recommended` to true.

`@biomejs/biome` stays a root devDependency. Do not add a second copy under the app unless the sibling app already has one.

## App B deviations

- `apps/web/biome.json` exists with `"root": false`. CI Lint also runs `yarn workspace @<scope>/web lint:errors`. Leave that file. A new app still goes on the root `files.includes` list and does not get its own config.
