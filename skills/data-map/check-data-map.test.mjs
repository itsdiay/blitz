import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const templates = join(dirname(fileURLToPath(import.meta.url)), 'references/templates')
const root = mkdtempSync(join(tmpdir(), 'data-map-'))
after(() => rmSync(root, { recursive: true, force: true }))

const MAP = '.agents/skills/data-map/references/domains'
const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: root })
const node = (args, body) => {
  const event = join(root, 'event.json')
  writeFileSync(event, JSON.stringify({ pull_request: { body } }))
  const run = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true', GITHUB_EVENT_PATH: event } })
  return { ok: run.status === 0, out: run.stdout + run.stderr }
}

mkdirSync(join(root, 'scripts'))
mkdirSync(join(root, 'migrations'))
mkdirSync(join(root, MAP), { recursive: true })
for (const file of ['generate-data-map.mjs', 'check-data-map.mjs', 'lib']) cpSync(join(templates, file), join(root, 'scripts', file), { recursive: true })
writeFileSync(join(root, 'migrations/0001_orders.sql'), 'CREATE TABLE orders (id text PRIMARY KEY);\n')
writeFileSync(join(root, MAP, 'billing.md'), '# Billing\n\n## Tables\n\n- `orders`\n')
git('init', '-q', '-b', 'main')
assert.ok(node(['scripts/generate-data-map.mjs']).ok)
git('add', '-A')
git('commit', '-qm', 'base')

test('a new table fails until it is generated and assigned', () => {
  assert.ok(node(['scripts/check-data-map.mjs']).ok)
  writeFileSync(join(root, 'migrations/0002_notes.sql'), 'CREATE TABLE notes (id text PRIMARY KEY);\n')
  const stale = node(['scripts/check-data-map.mjs'])
  assert.ok(!stale.ok)
  assert.equal(stale.out.match(/::error::/g).length, 1)
  assert.match(stale.out, /_generated\/ is stale\.%0A/)
  node(['scripts/generate-data-map.mjs'])
  assert.match(node(['scripts/check-data-map.mjs']).out, /table `notes` is in the schema but in no domain file/)
  appendFileSync(join(root, MAP, 'billing.md'), '- `notes`\n')
  assert.ok(node(['scripts/check-data-map.mjs']).ok)
  git('add', '-A')
  git('commit', '-qm', 'notes')
})

test('the description must name domains this pull request changed', () => {
  const check = (body) => node(['scripts/check-data-map.mjs', '--pr-body', '--base', 'HEAD^1'], body)
  assert.ok(check('## Database changes\n\n- data-map: updated billing\n').ok)
  assert.ok(check('## Database changes\n\n- Migration: `0002_notes.sql`\n').ok)
  assert.ok(!check('Nothing').ok)
  const wrong = check('## Database changes\n\n- data-map: updated billing, orders\n')
  assert.ok(!wrong.ok)
  assert.match(wrong.out, /domains\/orders\.md did not change/)
})
