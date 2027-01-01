#!/usr/bin/env node
/**
 * Check the Data Map: regenerate to a temp dir, diff _generated/, cover Tables.
 *
 * Usage:
 *   node scripts/check-data-map.mjs
 *   node scripts/check-data-map.mjs --pr-body [--base origin/main]
 *
 * --pr-body reads github.event.pull_request.body from GITHUB_EVENT_PATH or stdin.
 * With --base, the domains it names must have changed since that commit.
 * No DATABASE_URL. Does not run migrations.
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dataMapConfig } from './generate-data-map.mjs'
import {
  checkCoverage,
  checkPrBody,
  detectSource,
  diffGenerated,
  generateInventory,
  parseDomainTables,
  writeGenerated,
} from './lib/data-map.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')

function readPrBody() {
  const path = process.env.GITHUB_EVENT_PATH
  if (path) {
    let raw
    try {
      raw = readFileSync(path, 'utf8')
    } catch {
      fail(
        `data-map: could not read GITHUB_EVENT_PATH (${path}).\nFix: run \`check-data-map.mjs --pr-body\` on a pull_request job so the event payload exists.`,
      )
    }
    try {
      const event = JSON.parse(raw)
      return event.pull_request?.body ?? event.issue?.body ?? ''
    } catch {
      fail(
        'data-map: GITHUB_EVENT_PATH is not JSON.\nFix: run this job on pull_request (GitHub sets GITHUB_EVENT_PATH) or pipe a payload on stdin without GITHUB_EVENT_PATH.',
      )
    }
  }
  return readFileSync(0, 'utf8')
}

function fail(message) {
  // One annotation, with its line breaks kept.
  const text =
    process.env.GITHUB_ACTIONS === 'true'
      ? `::error::${String(message).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`
      : message
  process.stderr.write(`${text}\n`)
  process.exit(1)
}

if (process.argv.includes('--pr-body')) {
  const baseAt = process.argv.indexOf('--base')
  const base = baseAt === -1 ? '' : process.argv[baseAt + 1]
  if (baseAt !== -1 && !base) fail('data-map: --base needs a commit, such as origin/main.')
  const diff = base && {
    mapDir: detectSource(repoRoot, dataMapConfig).mapDir,
    changed: execFileSync('git', ['diff', '--name-only', '-z', `${base}...HEAD`], { cwd: repoRoot, encoding: 'utf8' }).split('\0'),
  }
  const result = checkPrBody(readPrBody(), diff || undefined)
  if (!result.ok) fail(result.error)
  process.stderr.write('data-map: PR body ok\n')
  process.exit(0)
}

const detected = detectSource(repoRoot, dataMapConfig)
const inventory = generateInventory(repoRoot, detected)
const committedDir = join(repoRoot, detected.mapDir, '_generated')
const tmpDir = mkdtempSync(join(tmpdir(), 'data-map-'))

try {
  writeGenerated(tmpDir, inventory)
  const drift = diffGenerated(committedDir, tmpDir)
  if (drift.length) {
    fail(
      [
        'data-map drift: _generated/ is stale.',
        ...drift.map((line) => `  ${line}`),
        'Fix: run `node scripts/generate-data-map.mjs` and commit `.agents/skills/data-map/references/domains/_generated/`.',
        'Docs: .agents/skills/data-map/SKILL.md & .agents/skills/data-map/references/domains/README.md.',
      ].join('\n'),
    )
  }

  const listed = parseDomainTables(join(repoRoot, detected.mapDir))
  const coverage = checkCoverage(inventory, listed, detected.excludeTables)
  if (
    coverage.missingInMap.length ||
    coverage.extraInMap.length ||
    coverage.duplicates.length
  ) {
    const lines = ['data-map coverage: Tables sections do not match the schema.']
    for (const table of coverage.missingInMap) {
      lines.push(
        `data-map coverage: table \`${table}\` is in the schema but in no domain file.`,
        'Fix: add it to a domain file\'s Tables section (or create a domain) and run `/data-map ' +
          table +
          '`.',
      )
    }
    for (const table of coverage.extraInMap) {
      lines.push(
        `data-map coverage: table \`${table}\` is listed in a domain file but not in the schema.`,
        'Fix: remove it from that domain or restore the table.',
      )
    }
    for (const table of coverage.duplicates) {
      lines.push(
        `data-map coverage: table \`${table}\` is listed in more than one domain file.`,
        'Fix: keep it in exactly one domain.',
      )
    }
    lines.push(
      'Docs: .agents/skills/data-map/SKILL.md & .agents/skills/data-map/references/domains/README.md.',
    )
    fail(lines.join('\n'))
  }
} finally {
  rmSync(tmpDir, { recursive: true, force: true })
}

process.stderr.write('data-map: check ok\n')
