#!/usr/bin/env node
/**
 * Checks the feature map and the state map.
 *
 *   node scripts/check-pr-maps.mjs
 *     The maps themselves: links, headings, index, pages, file paths.
 *   node scripts/check-pr-maps.mjs --base origin/main [--body-file body.md]
 *     Also that code changed since <base> has its map updated, or a reason.
 *
 * In CI the description comes from GITHUB_EVENT_PATH. No install, no secrets.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  configProblems,
  featureMapGaps,
  featureMapProblems,
  skipReason,
  stateMapGaps,
  stateMapProblems,
} from './lib/pr-maps.mjs'
import config from './pr-maps.config.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const inActions = process.env.GITHUB_ACTIONS === 'true'

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const list = (...args) => git(...args).split('\0').filter(Boolean)
const read = (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : '')
const option = (name) => {
  const at = process.argv.indexOf(name)
  return at === -1 ? '' : (process.argv[at + 1] ?? '')
}

/** One annotation per message, with its line breaks kept. */
function report(level, message) {
  const text = inActions
    ? `::${level}::${message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`
    : message
  console.log(text)
}

function description() {
  if (option('--body-file')) return readFileSync(option('--body-file'), 'utf8')
  const event = process.env.GITHUB_EVENT_PATH
  return event ? (JSON.parse(readFileSync(event, 'utf8')).pull_request?.body ?? '') : ''
}

// The index knows every file, including the ones a sparse checkout leaves out.
const deleted = new Set(list('ls-files', '-z', '--deleted'))
const files = new Set(
  list('ls-files', '-z', '--cached', '--others', '--exclude-standard').filter((file) => !deleted.has(file)),
)

const base = option('--base')
if (process.argv.includes('--base') && !base) throw new Error('--base needs a commit, such as origin/main.')
const changed = base ? list('diff', '--name-only', '--no-renames', '-z', `${base}...HEAD`) : []
const body = base ? description() : ''
const addedLines = (file) =>
  git('diff', '--unified=0', '--no-renames', '--no-ext-diff', `${base}...HEAD`, '--', `:(literal)${file}`)
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1))

const MAPS = {
  feature: {
    problems: featureMapProblems,
    gaps: featureMapGaps,
    stale: 'These screens changed, but the feature map did not:',
  },
  state: {
    problems: stateMapProblems,
    gaps: stateMapGaps,
    stale: 'This code changed, but the state map did not:',
  },
}

/** Annotations are cut off when they get long. */
const LIMIT = 25
const indented = (lines) => [
  ...lines.slice(0, LIMIT).map((line) => `  ${line}`),
  ...(lines.length > LIMIT ? [`  and ${lines.length - LIMIT} more`] : []),
]

let failed = false
const fail = (message) => {
  failed = true
  report('error', message)
}

for (const [name, map] of Object.entries(MAPS)) {
  const settings = config[name]
  const docs = Object.fromEntries(
    [...files]
      .filter((file) => file.startsWith(`${settings.dir}/`) && file.endsWith('.md'))
      .map((file) => [file, read(file)]),
  )
  if (!settings.globs.length && !Object.keys(docs).length) {
    console.log(`${name} map: this repo has none, skipped.`)
    continue
  }

  const workflow = { workflowFile: config.workflow, workflowText: read(config.workflow) }
  const problems = [
    ...configProblems({ name, config: settings, files, ...workflow }),
    ...map.problems({ config: settings, files, docs }),
  ]
  if (problems.length) {
    fail([`The ${name} map has problems:`, ...indented(problems), `Fix: run /blitz:${name}-map for the files named above.`].join('\n'))
  }

  const gaps = base ? map.gaps({ config: settings, changed, docs, addedLines }) : []
  const reason = gaps.length ? skipReason(body, name) : null
  if (reason) report('notice', `${name} map left alone: ${reason}`)
  else if (gaps.length) {
    const title = name[0].toUpperCase() + name.slice(1)
    fail(
      [
        map.stale,
        ...indented(gaps),
        `Fix: update ${settings.dir} in this pull request (/blitz:${name}-map <scope>).`,
        `If nothing the map says has changed, add this line to the description: "${title} map not needed: <why>".`,
      ].join('\n'),
    )
  }
  if (!problems.length && (!gaps.length || reason)) console.log(`${name} map: ok`)
}

process.exit(failed ? 1 : 0)
