#!/usr/bin/env node
/**
 * Write the Data Map generated inventory from schema files.
 *
 * Usage:
 *   node scripts/generate-data-map.mjs
 *   node scripts/generate-data-map.mjs --out /tmp/data-map-generated
 *
 * No DATABASE_URL. No live database. Parse files in-process.
 *
 * Initial build fills dataMapConfig. Leave a field empty to auto-detect.
 */

import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  DEFAULT_EXCLUDE_TABLES,
  detectSource,
  generateInventory,
  writeGenerated,
} from './lib/data-map.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')

/** @type {import('./lib/data-map.mjs').DataMapConfig} */
export const dataMapConfig = {
  source: '',
  schemaFiles: [],
  migrationsDir: '',
  mapDir: '.cursor/skills/data-map/references/domains',
  excludeTables: [...DEFAULT_EXCLUDE_TABLES],
}

function parseArgs(argv) {
  const outIndex = argv.indexOf('--out')
  return {
    outDir:
      outIndex >= 0 && argv[outIndex + 1]
        ? argv[outIndex + 1]
        : join(repoRoot, dataMapConfig.mapDir, '_generated'),
  }
}

function isMain() {
  const entry = process.argv[1]
  if (!entry) return false
  return import.meta.url === pathToFileURL(resolve(entry)).href
}

if (isMain()) {
  const { outDir } = parseArgs(process.argv.slice(2))
  const detected = detectSource(repoRoot, dataMapConfig)
  const inventory = generateInventory(repoRoot, detected)

  writeGenerated(outDir, inventory)

  const tables = Object.keys(inventory.tables)
  process.stderr.write(
    `data-map: wrote ${tables.length} tables from ${inventory.source} to ${outDir}\n`,
  )
}
