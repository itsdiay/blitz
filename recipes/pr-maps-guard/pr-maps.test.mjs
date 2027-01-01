import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { globToRegExp, isSupportFile, mentionsRoute, routeOf, skipReason } from './templates/lib/pr-maps.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'pr-maps-'))
after(() => rmSync(tmp, { recursive: true, force: true }))

const FEATURES = '.agents/skills/feature-map/references/features'
const STATES = '.agents/skills/state-map/references/states'
const PAGE = 'apps/web/src/app/[locale]/(shop)/orders/page.tsx'
const STATUS = 'apps/server/src/orders/status.ts'
const SHIPPING = 'apps/server/src/orders/shipping.ts'

const machine = (id, owner, row) => `## ${id}

### Where

Explicit. \`${owner}:3\`. [Orders](../../../feature-map/references/features/orders.md)

### States

- open

### Invariants

- One at a time.

### Transitions

| From | Event | To | Where |
| --- | --- | --- | --- |
${row}
`

const BASE = {
  [PAGE]: 'export default () => null\n',
  'apps/web/src/app/layout.tsx': 'export default () => null\n',
  [STATUS]: 'export type OrderStatus = "placed" | "shipped"\n',
  [SHIPPING]: 'export const ship = () => {}\n',
  'apps/server/src/orders/helper.ts': 'export const a = 1\n',
  [`${FEATURES}/README.md`]: '# Features\n\n- [Orders](orders.md)\n',
  [`${FEATURES}/orders.md`]: `# Orders

## Sub-features

## How to get to it (user POV)

Open \`/en/orders\`.

## Driving it with Playwright

\`\`\`bash
## not a heading
\`\`\`

## Screenshots

![List](screenshots/orders/default.png)

## Gotchas
`,
  [`${FEATURES}/screenshots/orders/default.png`]: 'png',
  [`${STATES}/README.md`]: '| File | Machines |\n| --- | --- |\n| [orders](orders.md) | `order-status` |\n| [shipping](shipping.md) | `shipment` |\n',
  [`${STATES}/orders.md`]: `Orders.\n\n${machine('order-status', STATUS, '| placed | ship | shipped | [shipping](shipping.md#shipment) |')}`,
  [`${STATES}/shipping.md`]: `Shipping.\n\n${machine('shipment', SHIPPING, '| open | ship | sent | [orders](orders.md#order-status) |')}`,
}

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

const write = (root, files) => {
  for (const [file, text] of Object.entries(files)) {
    if (text === null) rmSync(join(root, file))
    else {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), text)
    }
  }
}

const templates = join(here, 'templates')
const config = readFileSync(join(templates, 'pr-maps.config.mjs'), 'utf8')
  .replace('globs: []', "globs: ['apps/web/src/app/**']")
  .replace('globs: []', "globs: ['apps/server/src/orders/**']")
  .replace('pages: []', "pages: [{ dir: 'apps/web/src/app', prefix: '' }]")
  .replace('ignoreSegments: []', "ignoreSegments: ['[locale]']")
  .replace('localePrefixes: []', "localePrefixes: ['en']")

const app = join(tmp, 'app')
mkdirSync(join(app, 'scripts'), { recursive: true })
git(app, 'init', '-q', '-b', 'main')
cpSync(join(templates, 'check-pr-maps.mjs'), join(app, 'scripts/check-pr-maps.mjs'))
cpSync(join(templates, 'lib'), join(app, 'scripts/lib'), { recursive: true })
write(app, {
  ...BASE,
  'scripts/pr-maps.config.mjs': config,
  '.github/workflows/pr-maps-guard.yml': readFileSync(join(templates, 'pr-maps-guard.yml'), 'utf8'),
})
git(app, 'add', '-A')
git(app, 'commit', '-qm', 'base')
git(app, 'config', 'uploadpack.allowFilter', 'true')
git(app, 'config', 'uploadpack.allowAnySHA1InWant', 'true')

let count = 0
/** Commits `files` on a branch, merges it into a moved main, and checks it the way the workflow does. */
function pullRequest(files, { body = '', main = {} } = {}) {
  const id = ++count
  git(app, 'checkout', '-q', '-B', `pr-${id}`, 'main')
  write(app, files)
  git(app, 'add', '-A')
  git(app, 'commit', '-qm', 'change', '--allow-empty')
  git(app, 'checkout', '-q', '-B', `base-${id}`, 'main')
  write(app, main)
  git(app, 'add', '-A')
  git(app, 'commit', '-qm', 'main moved', '--allow-empty')
  git(app, 'checkout', '-q', '-B', `merge-${id}`)
  git(app, 'merge', '-q', '--no-ff', '--no-edit', `pr-${id}`)
  git(app, 'checkout', '-q', 'main')

  const ci = join(tmp, `ci-${id}`)
  git(tmp, 'clone', '-q', '--no-checkout', '--depth=2', '--filter=blob:none', '-b', `merge-${id}`, pathToFileURL(app).href, ci)
  const workflow = readFileSync(join(templates, 'pr-maps-guard.yml'), 'utf8')
  const patterns = workflow.split('sparse-checkout: |\n')[1].split('\n\n')[0].split('\n').map((line) => line.trim())
  git(ci, 'sparse-checkout', 'set', '--no-cone', ...patterns)
  git(ci, 'checkout', '-q')
  const event = join(tmp, `event-${id}.json`)
  writeFileSync(event, JSON.stringify({ pull_request: { body } }))
  const run = spawnSync(process.execPath, ['scripts/check-pr-maps.mjs', '--base', 'HEAD^1'], {
    cwd: ci,
    encoding: 'utf8',
    env: { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GITHUB_ACTIONS: 'true', GITHUB_EVENT_PATH: event },
  })
  return { ok: run.status === 0, out: run.stdout + run.stderr }
}

const passes = (result) => assert.ok(result.ok, result.out)
const fails = (result, ...patterns) => {
  assert.ok(!result.ok, result.out)
  for (const pattern of patterns) assert.match(result.out, pattern)
}

test('a pull request that touches nothing mapped passes', () => {
  const result = pullRequest({ 'README.md': 'hi\n' })
  passes(result)
  assert.match(result.out, /feature map: ok\nstate map: ok/)
})

test('a changed screen needs the feature map, or a reason', () => {
  const change = { [PAGE]: 'export default () => 1\n' }
  fails(pullRequest(change), /^::error::These screens changed/m, /%0A {2}apps\/web\/src\/app/, /Feature map not needed: <why>/)
  passes(pullRequest({ ...change, [`${FEATURES}/orders.md`]: `${BASE[`${FEATURES}/orders.md`]}\nNew.\n` }))
  const reason = pullRequest(change, { body: 'Text\n\nFeature map not needed: a rename only' })
  passes(reason)
  assert.match(reason.out, /::notice::feature map left alone: a rename only/)
  fails(pullRequest(change, { body: 'State map not needed: wrong map' }), /These screens changed/)
})

test('screens that only changed on main are not blamed on the pull request', () => {
  passes(pullRequest({ 'README.md': 'hi\n' }, { main: { [PAGE]: 'export default () => 2\n' } }))
})

test('a new page must be written in the map', () => {
  const page = 'apps/web/src/app/[locale]/returns/page.tsx'
  fails(pullRequest({ [page]: 'x\n' }, { body: 'Feature map not needed: no' }), /The page \/returns /)
})

test('changed machine code needs its own scope file', () => {
  const change = { [STATUS]: 'export type OrderStatus = "placed"\n' }
  fails(pullRequest(change), /Update order-status in .*orders\.md/)
  fails(
    pullRequest({ ...change, [`${STATES}/shipping.md`]: `${BASE[`${STATES}/shipping.md`]}\nMore.\n` }),
    /Update order-status in .*orders\.md/,
  )
  passes(pullRequest({ ...change, [`${STATES}/orders.md`]: `${BASE[`${STATES}/orders.md`]}\nMore.\n` }))
  passes(pullRequest(change, { body: '- **State map not needed:** type order only' }))
})

test('a new machine in unmapped code is caught, other edits are not', () => {
  const helper = 'apps/server/src/orders/helper.ts'
  passes(pullRequest({ [helper]: 'export const a = 2\n' }))
  fails(pullRequest({ [helper]: 'type RefundStatus = "asked" | "paid"\n' }), /helper\.ts adds a state machine.*RefundStatus/)
})

test('a deleted or renamed source file fails until the map names the new one', () => {
  fails(pullRequest({ [SHIPPING]: null, 'apps/server/src/orders/ship.ts': BASE[SHIPPING] }), /names .*shipping\.ts, which does not exist/, /Update shipment/)
})

test('a broken map fails', () => {
  fails(
    pullRequest({
      [`${FEATURES}/orders.md`]: '## Sub-features\n\n[x](gone.md)\n',
      [`${FEATURES}/screenshots/old/default.png`]: 'png',
      [`${FEATURES}/lost.md`]: BASE[`${FEATURES}/orders.md`].replace('screenshots/orders/default.png', 'screenshots/none.png'),
      [`${STATES}/shipping.md`]: machine('shipment', SHIPPING, '| open | ship | sent | here |').replace('### States', '### Stages'),
    }),
    /links to gone\.md, which does not exist/,
    /orders\.md needs these headings/,
    /screenshots\/old\/default\.png is not shown/,
    /lost\.md is not linked from README/,
    /screenshots\/none\.png, which does not exist/,
    /shipping\.md \(shipment\) needs these headings/,
    /no row pointing back/,
  )
})

test('a glob the workflow does not watch fails', () => {
  fails(
    pullRequest({ 'scripts/pr-maps.config.mjs': config.replace("'apps/web/src/app/**'", "'apps/web/src/app/**', 'apps/mail/**'") }),
    /glob "apps\/mail\/\*\*" matches no file/,
    /pr-maps-guard\.yml: add "apps\/mail\/\*\*" to paths/,
  )
})

test('a repo with only one of the maps skips the other', () => {
  const one = Object.fromEntries(Object.keys(BASE).filter((file) => file.startsWith(STATES)).map((file) => [file, null]))
  const result = pullRequest({ ...one, 'scripts/pr-maps.config.mjs': config.replace("globs: ['apps/server/src/orders/**']", 'globs: []') })
  passes(result)
  assert.match(result.out, /state map: this repo has none/)
})

test('the reason must be real', () => {
  assert.equal(skipReason('<!--\nFeature map not needed: why\n-->', 'feature'), null)
  assert.equal(skipReason('<!--\nFeature map not needed: why', 'feature'), null)
  assert.equal(skipReason('Feature map not needed: <why>', 'feature'), null)
  assert.equal(skipReason('Feature map not needed:\n\nMore', 'feature'), null)
  assert.equal(skipReason(readFileSync(join(templates, 'pull_request_template.md'), 'utf8'), 'state'), null)
  assert.equal(skipReason('- **State map not needed:** a helper moved', 'state'), 'a helper moved')
})

test('globs, routes and support files', () => {
  assert.ok(globToRegExp('a/**').test('a/b/c.ts'))
  assert.ok(globToRegExp('a/**/c.ts').test('a/c.ts'))
  assert.ok(!globToRegExp('a/*.ts').test('a/b/c.ts'))
  assert.ok(!globToRegExp('a/**').test('ab/c.ts'))
  assert.equal(routeOf('(main)/account/@side/orders/[id]/page.tsx'), '/account/orders/[id]')
  assert.ok(mentionsRoute('see `/orders/42`', '/orders/[id]'))
  assert.ok(!mentionsRoute('see `/orders-old`', '/orders'))
  assert.ok(!mentionsRoute('see `/admin/orders`', '/orders'))
  assert.ok(mentionsRoute('see `/docs/a/b`', '/docs/[...slug]'))
  assert.ok(isSupportFile('a/b.test.tsx') && isSupportFile('a/__mocks__/b.ts') && !isSupportFile('a/latest.ts'))
})
