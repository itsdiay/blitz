import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkScreenshots, fileExists, githubFile } from './templates/check-pr-screenshots.mjs'

const templates = join(dirname(fileURLToPath(import.meta.url)), 'templates')
const script = join(templates, 'check-pr-screenshots.mjs')
const tmp = mkdtempSync(join(tmpdir(), 'pr-screenshots-'))
after(() => rmSync(tmp, { recursive: true, force: true }))

const FILE = 'https://github.com/acme/app/blob/pr-screenshots/pr-1/orders.png'
const TITLE = 'Orders list, admin. Check: the Save button is blue.'
const IMAGE = `![${TITLE}](${FILE}?raw=true)`
const LINK = `[GitHub](${FILE})`
const GOOD = `Summary.\n\n## Evidence\n\n${TITLE}\n\n${IMAGE}\n${LINK}\n`

const problems = (body) => checkScreenshots(body).problems
const only = (body, pattern) => {
  const found = problems(body)
  assert.equal(found.length, 1, JSON.stringify(found))
  assert.match(found[0], pattern)
}

test('passes the layout the skill asks for, and its variants', () => {
  for (const body of [
    GOOD,
    GOOD.replaceAll('\n', '\r\n'),
    GOOD.replace(`${IMAGE}\n`, `${IMAGE}\n\n`),
    GOOD.replace(LINK, `[Cursor](https://cursor.com/agents/x) · ${LINK}`),
    GOOD.replace(IMAGE, `<img src="${FILE}?raw=true" width="300" alt="Orders">`),
    GOOD.replace(IMAGE, `<img\n  src="${FILE}?raw=true"\n  alt="Orders"\n>`),
    `<details open>\n<summary>Orders</summary>\n\n${TITLE}\n\n${IMAGE}\n${LINK}\n\n</details>`,
    `${TITLE}\n\n${IMAGE.replace('/blob/', '/raw/')}\n${LINK}`,
  ]) {
    const { screenshots, problems: found } = checkScreenshots(body)
    assert.deepEqual(found, [], body)
    assert.equal(screenshots.length, 1)
  }
})

test('ignores descriptions without screenshots, badges, comments and code', () => {
  for (const body of [
    null,
    '',
    '![CI](https://img.shields.io/x.png)',
    `<!--\n${IMAGE}\n-->`,
    `\`\`\`md\n${IMAGE}\n\`\`\``,
    `Write \`${IMAGE}\` in the description.`,
  ]) {
    assert.deepEqual(checkScreenshots(body), { screenshots: [], problems: [] }, String(body))
  }
})

test('needs a title that is a short line of text', () => {
  const titled = (title) => GOOD.replace(`${TITLE}\n\n!`, `${title}\n\n!`)
  only(GOOD.replace(`${TITLE}\n\n!`, '!'), /is a heading/)
  only(`${IMAGE}\n${LINK}`, /add a line of text/)
  only(titled('- [x] Typecheck'), /list item/)
  only(titled('**After**'), /does not say what it shows/)
  only(titled('x'.repeat(201)), /is a paragraph/)
  only(titled('<!-- hidden title -->'), /is a heading/)
})

test('a second screenshot cannot borrow the first one’s title', () => {
  only(`${GOOD}\n${IMAGE.replaceAll('orders', 'users')}\n${LINK.replaceAll('orders', 'users')}`, /users\.png: add a line of text/)
})

test('needs a link to the same file', () => {
  only(GOOD.replace(LINK, ''), /add a link to the same file/)
  only(GOOD.replace(LINK, LINK.replace('orders', 'users')), /add a link/)
  only(GOOD.replace(LINK, `[GitHub](${FILE}?raw=true)`), /add a link/)
  only(GOOD.replace(LINK, `Text.\n\n${LINK}`), /add a link/)
  assert.match(problems(GOOD.replace(LINK, ''))[0], /\[GitHub\]\(https:\/\/github\.com\/acme\/app\/blob\/pr-screenshots\/pr-1\/orders\.png\)$/)
})

test('catches addresses and images that were saved as code', () => {
  only(GOOD.replace(`${FILE}?raw=true`, `\`${FILE}?raw=true\``), /saved as code/)
  only(GOOD.replace(IMAGE, `<img src="\`${FILE}?raw=true\`" width="300">`), /saved as code/)
  only(GOOD.replace(IMAGE, `\`${IMAGE}\``), /saved as code/)
  assert.ok(problems(GOOD.replace(FILE + ')', `\`${FILE}\`)`)).some((problem) => /saved as code/.test(problem)))
})

test('catches the form Claude’s GitHub access saves, with the ! removed and the bracket inside the code', () => {
  const found = problems(`${TITLE}\n\n[x](\`\` ${FILE}?raw=true) \`\`\n[GitHub](\`\`\` ${FILE}) \`\`\``)
  assert.equal(found.length, 2)
  assert.match(found[0], /saved as code.*orders\.png\?raw=true$/)
  assert.match(found[1], /saved as code.*orders\.png$/)
})

test('catches addresses GitHub cannot show', () => {
  const at = (address) => `${TITLE}\n\n![x](${address})\n${LINK}`
  only(at('/opt/cursor/artifacts/orders.png'), /not a web address/)
  only(at('https://raw.githubusercontent.com/acme/app/main/orders.png'), /private repos/)
  only(at('https://cursor.com/agents/x/orders.png'), /cannot load/)
  only(at(FILE), /\?raw=true/)
})

test('tables and shared lines cannot hold a title and a link', () => {
  only(`| Desktop |\n| --- |\n| ${IMAGE} |`, /out of the table/)
  const both = problems(`${TITLE}\n\n${IMAGE} ${IMAGE.replaceAll('orders', 'users')}\n${LINK}`)
  assert.equal(both.length, 2)
  assert.match(both[0], /its own line/)
})

test('looks up files on branches whose names contain slashes', async () => {
  const asked = []
  const request = (status) => async (url) => {
    asked.push(url)
    return { ok: url.endsWith('ref=feat%2Fx'), status }
  }
  const file = githubFile('https://github.com/acme/app/blob/feat/x/a%20b.png?raw=true')
  assert.equal(await fileExists(file, { token: 't', request: request(404) }), true)
  assert.equal(asked.at(-1), 'https://api.github.com/repos/acme/app/contents/a%20b.png?ref=feat%2Fx')
  assert.equal(await fileExists(githubFile(FILE), { token: 't', request: request(404) }), false)
  assert.equal(await fileExists(githubFile(FILE), { token: 't', request: request(500) }), null)
  assert.equal(await fileExists(githubFile(FILE), { token: 't', request: async () => { throw new Error('offline') } }), null)
})

test('the command reads the event, fails with one annotation, and skips Dependabot', () => {
  const run = (pull_request, args = []) => {
    const event = join(tmp, 'event.json')
    writeFileSync(event, JSON.stringify({ pull_request }))
    const env = { PATH: process.env.PATH, GITHUB_ACTIONS: 'true', GITHUB_EVENT_PATH: event }
    return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env })
  }
  const failed = run({ body: GOOD.replace(LINK, '') })
  assert.equal(failed.status, 1, failed.stderr)
  assert.equal(failed.stdout.trim().split('\n').length, 1)
  assert.match(failed.stdout, /^::error::.*%0A.*orders\.png/)
  assert.equal(run({ body: GOOD }).status, 0)
  assert.equal(run({ body: null }).status, 0)
  assert.equal(run({ body: IMAGE, user: { login: 'dependabot[bot]' } }).status, 0)
  writeFileSync(join(tmp, 'body.md'), IMAGE)
  assert.equal(run({ body: GOOD }, ['--body-file', join(tmp, 'body.md')]).status, 1)
})

test('the workflow runs on every edit and push, and never skips', () => {
  const workflow = readFileSync(join(templates, 'pr-screenshots-guard.yml'), 'utf8')
  assert.match(workflow, /types: \[opened, synchronize, reopened, edited\]/)
  assert.doesNotMatch(workflow, /^\s*(?:paths|if):/m)
  assert.match(workflow, /contents: read/)
  assert.doesNotMatch(workflow, /pull_request\.body/)
})

test('the template example is hidden, and passes once filled in', () => {
  const template = readFileSync(join(templates, 'pull_request_template.md'), 'utf8')
  assert.deepEqual(checkScreenshots(template), { screenshots: [], problems: [] })
  const { screenshots, problems: found } = checkScreenshots(template.replace(/<!--|-->/g, ''))
  assert.equal(screenshots.length, 1)
  assert.deepEqual(found, [])
})
