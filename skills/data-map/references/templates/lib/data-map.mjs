/**
 * Data Map generator internals. Parse schema files. Never open DATABASE_URL.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, relative } from 'node:path'

export const DEFAULT_EXCLUDE_TABLES = [
  '__drizzle_migrations',
  '_prisma_migrations',
  'schema_migrations',
  'knex_migrations',
  'knex_migrations_lock',
  'mikro_orm_migrations',
  'typeorm_migrations',
  'flyway_schema_history',
  'atlas_schema_revisions',
  'goose_db_version',
]

/**
 * @typedef {{
 *   source: string,
 *   schemaFiles: string[],
 *   migrationsDir: string,
 *   mapDir: string,
 *   excludeTables: string[],
 * }} DataMapConfig
 *
 * @typedef {{
 *   name: string,
 *   type: string,
 *   pk?: boolean,
 *   nullable?: boolean,
 *   unique?: boolean,
 * }} Column
 *
 * @typedef {{
 *   columns: string[],
 *   refTable: string,
 *   refColumns: string[],
 * }} ForeignKey
 *
 * @typedef {{
 *   name: string,
 *   columns: string[],
 *   unique?: boolean,
 * }} Index
 *
 * @typedef {{
 *   columns: Column[],
 *   primaryKey: string[],
 *   foreignKeys: ForeignKey[],
 *   indexes: Index[],
 * }} Table
 *
 * @typedef {{
 *   source: string,
 *   schemaFiles: string[],
 *   migrationsDir: string,
 *   tables: Record<string, Table>,
 * }} Inventory
 */

export function stableStringify(value) {
  return JSON.stringify(value, (_, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
    }
    return v
  }, 2)
}

export function writeGenerated(outDir, inventory) {
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'inventory.json'), stableStringify(inventory) + '\n')
  writeFileSync(
    join(outDir, 'README.md'),
    [
      '# Generated inventory',
      '',
      'Machine-written. Do not edit. Shape only: columns, types, PKs, FKs, indexes.',
      'Meaning lives in the sibling domain markdown files.',
      '',
      `Source: \`${inventory.source}\`.`,
      '',
      'Regenerate: `node scripts/generate-data-map.mjs`',
      '',
    ].join('\n'),
  )
}

function walkFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git' || entry === 'dist') continue
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) walkFiles(full, acc)
    else acc.push(full)
  }
  return acc
}

function read(path) {
  return readFileSync(path, 'utf8')
}

function rel(root, path) {
  return relative(root, path).split('\\').join('/')
}

function globSqlMigrations(dir) {
  return walkFiles(dir)
    .filter((p) => p.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b))
}

function firstExisting(root, candidates) {
  for (const c of candidates) {
    const full = join(root, c)
    if (existsSync(full)) return c
  }
  return ''
}

/**
 * @param {string} repoRoot
 * @param {DataMapConfig} config
 * @returns {DataMapConfig}
 */
export function detectSource(repoRoot, config) {
  const filled = {
    source: config.source,
    schemaFiles: [...(config.schemaFiles ?? [])],
    migrationsDir: config.migrationsDir,
    mapDir: config.mapDir || '.agents/skills/data-map/references/domains',
    excludeTables: [
      ...new Set([...(config.excludeTables ?? []), ...DEFAULT_EXCLUDE_TABLES]),
    ],
  }
  if (filled.source && (filled.schemaFiles.length || filled.migrationsDir)) {
    return filled
  }

  const drizzleConfig = firstExisting(repoRoot, [
    'drizzle.config.ts',
    'drizzle.config.js',
    'drizzle.config.mjs',
  ])
  const prismaSchema = firstExisting(repoRoot, [
    'prisma/schema.prisma',
    'schema.prisma',
  ])

  const allFiles = walkFiles(repoRoot)
  const drizzleSchema = allFiles.filter((p) => {
    if (!p.endsWith('.ts') && !p.endsWith('.js')) return false
    if (p.includes('node_modules')) return false
    const text = read(p)
    return /\b(pgTable|mysqlTable|sqliteTable)\s*\(/.test(text)
  })

  if (drizzleConfig || drizzleSchema.length) {
    filled.source = filled.source || 'drizzle'
    if (!filled.schemaFiles.length) {
      filled.schemaFiles = drizzleSchema.map((p) => rel(repoRoot, p))
    }
    if (!filled.migrationsDir) {
      const cfgPath = drizzleConfig ? join(repoRoot, drizzleConfig) : ''
      const cfgText = cfgPath ? read(cfgPath) : ''
      const out = cfgText.match(/\bout\s*:\s*['"]([^'"]+)['"]/)
      filled.migrationsDir =
        out?.[1] ||
        firstExisting(repoRoot, ['drizzle', 'apps/api/drizzle', 'src/db/migrations']) ||
        'drizzle'
    }
    return filled
  }

  if (prismaSchema) {
    filled.source = filled.source || 'prisma'
    if (!filled.schemaFiles.length) filled.schemaFiles = [prismaSchema]
    if (!filled.migrationsDir) {
      filled.migrationsDir = prismaSchema.startsWith('prisma/')
        ? 'prisma/migrations'
        : 'migrations'
    }
    return filled
  }

  const migrationDir = firstExisting(repoRoot, [
    'migrations',
    'db/migrations',
    'supabase/migrations',
    'sql',
    'apps/api/migrations',
  ])
  if (migrationDir) {
    filled.source = filled.source || 'sql'
    filled.migrationsDir = filled.migrationsDir || migrationDir
    return filled
  }

  const entityHint = allFiles.find((p) => {
    if (!/\.(ts|js)$/.test(p) || p.includes('node_modules')) return false
    const text = read(p)
    return (
      /@Entity\s*\(/.test(text) ||
      /@Entity\(\{/.test(text) ||
      /model\.define\s*\(/.test(text)
    )
  })
  if (entityHint) {
    throw new Error(
      `data-map: found ORM entities (${rel(repoRoot, entityHint)}) but no SQL migrations to replay. Prefer that ORM's migrations folder, or extend scripts/lib/data-map.mjs. See schema-sources.md.`,
    )
  }

  throw new Error(
    'data-map: no schema source found. Set dataMapConfig.source and schemaFiles or migrationsDir in scripts/generate-data-map.mjs.',
  )
}

/**
 * @param {string} repoRoot
 * @param {DataMapConfig} config
 * @returns {Inventory}
 */
export function generateInventory(repoRoot, config) {
  const source = config.source
  /** @type {Record<string, Table>} */
  let tables = {}
  if (source === 'drizzle') tables = parseDrizzle(repoRoot, config.schemaFiles)
  else if (source === 'prisma') tables = parsePrisma(repoRoot, config.schemaFiles)
  else if (source === 'sql') tables = parseSqlMigrations(repoRoot, config.migrationsDir)
  else {
    throw new Error(
      `data-map: source "${source}" has no parser in the template. Parse SQL migrations or extend scripts/lib/data-map.mjs. See schema-sources.md.`,
    )
  }

  const exclude = new Set(config.excludeTables)
  const kept = Object.fromEntries(
    Object.entries(tables)
      .filter(([name]) => !exclude.has(name))
      .sort(([a], [b]) => a.localeCompare(b)),
  )
  return {
    source,
    schemaFiles: [...config.schemaFiles].sort(),
    migrationsDir: config.migrationsDir || '',
    tables: kept,
  }
}

function emptyTable() {
  return { columns: [], primaryKey: [], foreignKeys: [], indexes: [] }
}

function ensureTable(tables, name) {
  if (!tables[name]) tables[name] = emptyTable()
  return tables[name]
}

function colIndex(table, name) {
  return table.columns.findIndex((c) => c.name === name)
}

function upsertColumn(table, col) {
  const i = colIndex(table, col.name)
  if (i === -1) table.columns.push(col)
  else table.columns[i] = { ...table.columns[i], ...col }
}

function stripIdent(raw) {
  if (!raw) return ''
  const t = raw.trim()
  if (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith("'") && t.endsWith("'")) ||
    (t.startsWith('`') && t.endsWith('`'))
  ) {
    return t.slice(1, -1)
  }
  return t.toLowerCase()
}

// --- Drizzle ---------------------------------------------------------------

function parseDrizzle(repoRoot, schemaFiles) {
  /** @type {Record<string, Table>} */
  const tables = {}
  for (const file of schemaFiles) {
    const text = read(join(repoRoot, file))
    parseDrizzleTables(text, tables)
  }
  return tables
}

function parseDrizzleTables(text, tables) {
  const tableCall =
    /\b(?:pgTable|mysqlTable|sqliteTable)\s*\(\s*(['"`])([^'"`]+)\1\s*,/g
  let match
  while ((match = tableCall.exec(text))) {
    const tableName = match[2]
    const table = ensureTable(tables, tableName)
    const start = match.index + match[0].length
    const body = sliceBalanced(text, start)
    if (!body) continue
    parseDrizzleColumns(body.inner, table)
    if (body.afterExtras) parseDrizzleExtras(body.afterExtras, table, tableName)
  }
}

function sliceBalanced(text, start) {
  let i = start
  while (i < text.length && /\s/.test(text[i])) i++
  const open = text[i]
  if (open !== '{' && open !== '(') return null
  const close = open === '{' ? '}' : ')'
  let depth = 0
  let extrasStart = -1
  for (let j = i; j < text.length; j++) {
    const ch = text[j]
    if (ch === '"' || ch === "'" || ch === '`') {
      j = endOfString(text, j)
      continue
    }
    if (ch === open) depth++
    else if (ch === close) {
      depth--
      if (depth === 0) {
        const inner = text.slice(i + 1, j)
        const rest = text.slice(j + 1)
        const extras = rest.match(/^\s*,\s*/)
        if (extras) extrasStart = j + 1 + extras[0].length
        return {
          inner,
          afterExtras: extrasStart >= 0 ? sliceToCallEnd(text, extrasStart) : '',
        }
      }
    }
  }
  return null
}

function sliceToCallEnd(text, start) {
  let depth = 0
  for (let j = start; j < text.length; j++) {
    const ch = text[j]
    if (ch === '"' || ch === "'" || ch === '`') {
      j = endOfString(text, j)
      continue
    }
    if (ch === '(' || ch === '{' || ch === '[') depth++
    else if (ch === ')' || ch === '}' || ch === ']') {
      if (depth === 0 && ch === ')') return text.slice(start, j)
      if (depth === 0) return text.slice(start, j)
      depth--
    }
  }
  return text.slice(start)
}

function endOfString(text, i) {
  const q = text[i]
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === '\\') {
      j++
      continue
    }
    if (text[j] === q) return j
  }
  return text.length - 1
}

function parseDrizzleColumns(inner, table) {
  const callbackCols =
    /^\s*(?:\(t\)|t)\s*=>\s*\{([\s\S]*)\}\s*$/m.exec(inner.trim()) ||
    /^\s*(?:\(t\)|t)\s*=>\s*\((\{[\s\S]*\})\)\s*$/m.exec(inner.trim())
  const body = callbackCols ? callbackCols[1] : inner

  for (const prop of splitObjectProps(body)) {
    const m = prop.match(/^(\w+)\s*:\s*(?:t\.)?(\w+)\s*\(/)
    if (!m) continue
    const key = m[1]
    const helper = m[2]
    if (helper === 'primaryKey' || helper === 'index' || helper === 'uniqueIndex') continue
    const argsStart = prop.indexOf('(', m[0].length - 1)
    const args = sliceParens(prop, argsStart)
    if (args == null) continue
    const chain = prop.slice(args.end + 1)
    const strArg = args.inner.match(/['"`]([^'"`]+)['"`]/)
    const name = strArg ? strArg[1] : camelToSnake(key)
    const pk = /\.primaryKey\s*\(/.test(chain)
    const nullable = !pk && !/\.notNull\s*\(/.test(chain)
    const unique = /\.unique\s*\(/.test(chain)
    upsertColumn(table, {
      name,
      type: helper,
      pk: pk || undefined,
      nullable,
      unique: unique || undefined,
    })
    if (pk && !table.primaryKey.includes(name)) table.primaryKey.push(name)
    const ref = chain.match(
      /\.references\s*\(\s*\(\s*\)\s*=>\s*(\w+)\.(\w+)/,
    )
    if (ref) {
      table.foreignKeys.push({
        columns: [name],
        refTable: guessTableFromExport(ref[1]),
        refColumns: [camelToSnake(ref[2])],
      })
    }
  }
}

function splitObjectProps(body) {
  const parts = []
  let cur = ''
  let depth = 0
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      const end = endOfString(body, i)
      cur += body.slice(i, end + 1)
      i = end
      continue
    }
    if (ch === '{' || ch === '(' || ch === '[') depth++
    else if (ch === '}' || ch === ')' || ch === ']') depth--
    if (ch === ',' && depth === 0) {
      const t = cur.trim()
      if (t) parts.push(t)
      cur = ''
      continue
    }
    cur += ch
  }
  const t = cur.trim()
  if (t) parts.push(t)
  return parts
}

function sliceParens(text, openIndex) {
  if (text[openIndex] !== '(') return null
  let depth = 0
  for (let j = openIndex; j < text.length; j++) {
    const ch = text[j]
    if (ch === '"' || ch === "'" || ch === '`') {
      j = endOfString(text, j)
      continue
    }
    if (ch === '(') depth++
    else if (ch === ')') {
      depth--
      if (depth === 0) return { inner: text.slice(openIndex + 1, j), end: j }
    }
  }
  return null
}

function parseDrizzleExtras(extras, table, tableName) {
  const pk = extras.match(/primaryKey\s*\(\s*\{([^}]*)\}/)
  if (pk) {
    const cols = [...pk[1].matchAll(/(\w+)\.(\w+)/g)].map((x) => camelToSnake(x[2]))
    if (cols.length) table.primaryKey = cols
    for (const c of cols) {
      upsertColumn(table, { name: c, type: table.columns.find((x) => x.name === c)?.type || 'unknown', pk: true })
    }
  }
  const fkRe = /foreignKey\s*\(\s*\{([\s\S]*?)\}\s*\)/g
  let fk
  while ((fk = fkRe.exec(extras))) {
    const block = fk[1]
    const cols = [...block.matchAll(/columns\s*:\s*\[([^\]]+)\]/)]
      .flatMap((x) => [...x[1].matchAll(/\.(\w+)/g)].map((y) => camelToSnake(y[1])))
    const refs = [...block.matchAll(/foreignColumns\s*:\s*\[([^\]]+)\]/)]
    const refCols = refs.flatMap((x) =>
      [...x[1].matchAll(/(\w+)\.(\w+)/g)].map((y) => ({
        table: guessTableFromExport(y[1]),
        col: camelToSnake(y[2]),
      })),
    )
    if (cols.length && refCols.length) {
      table.foreignKeys.push({
        columns: cols,
        refTable: refCols[0].table,
        refColumns: refCols.map((r) => r.col),
      })
    }
  }
  const indexRe =
    /\b(uniqueIndex|unique|index)\s*\(\s*(['"`])([^'"`]+)\2\s*\)\s*\.on\s*\(([^)]*)\)/g
  let idx
  while ((idx = indexRe.exec(extras))) {
    const unique = idx[1] === 'uniqueIndex' || idx[1] === 'unique'
    const name = idx[3]
    const columns = [...idx[4].matchAll(/\.(\w+)/g)].map((x) => camelToSnake(x[1]))
    table.indexes.push({ name, columns, unique: unique || undefined })
  }
}

function guessTableFromExport(ident) {
  return camelToSnake(ident)
}

function camelToSnake(s) {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()
}

// --- Prisma ----------------------------------------------------------------

function parsePrisma(repoRoot, schemaFiles) {
  /** @type {Record<string, Table>} */
  const tables = {}
  for (const file of schemaFiles) {
    const text = read(join(repoRoot, file))
    const models = text.split(/\bmodel\s+/).slice(1)
    for (const chunk of models) {
      const header = chunk.match(/^(\w+)\s*\{/)
      if (!header) continue
      const modelName = header[1]
      const body = chunk.slice(header[0].length).split(/\n\}/)[0]
      const map = body.match(/@@map\s*\(\s*"([^"]+)"\s*\)/)
      const tableName = map ? map[1] : modelName
      const table = ensureTable(tables, tableName)
      const lines = body.split('\n').map((l) => l.trim()).filter(Boolean)
      /** @type {Record<string, string>} */
      const fieldToCol = {}
      for (const line of lines) {
        if (line.startsWith('//') || line.startsWith('@@') || line.startsWith('@')) continue
        const field = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?/)
        if (!field) continue
        const [, name, type, isList, optional] = field
        const native = isPrismaScalar(type)
        const colMap = line.match(/@map\s*\(\s*"([^"]+)"\s*\)/)
        const colName = colMap ? colMap[1] : name
        fieldToCol[name] = colName
        if (!native || isList) continue
        const pk = /@id\b/.test(line)
        const unique = /@unique\b/.test(line)
        upsertColumn(table, {
          name: colName,
          type: prismaType(type, line),
          pk: pk || undefined,
          nullable: Boolean(optional),
          unique: unique || undefined,
        })
        if (pk && !table.primaryKey.includes(colName)) table.primaryKey.push(colName)
        const rel = line.match(
          /@relation\s*\([^)]*fields\s*:\s*\[([^\]]+)\][^)]*references\s*:\s*\[([^\]]+)\]/,
        )
        if (rel) {
          // Relation on a scalar line is unusual; handled below via paired lines.
        }
      }
      for (const line of lines) {
        const rel = line.match(
          /@relation\s*\([^)]*fields\s*:\s*\[([^\]]+)\][^)]*references\s*:\s*\[([^\]]+)\]/,
        )
        if (!rel) continue
        const fields = rel[1].split(',').map((s) => fieldToCol[s.trim()] || s.trim())
        const refs = rel[2].split(',').map((s) => s.trim())
        const target = line.match(/^(\w+)\s+(\w+)/)
        const refTable = target && !isPrismaScalar(target[2]) ? prismaTableName(tables, target[2], text) : guessRefModel(line, text)
        table.foreignKeys.push({
          columns: fields,
          refTable: refTable || camelToSnake(target?.[2] || 'unknown'),
          refColumns: refs.map((r) => r),
        })
      }
      const id = body.match(/@@id\s*\(\s*\[([^\]]+)\]\s*\)/)
      if (id) {
        table.primaryKey = id[1].split(',').map((s) => fieldToCol[s.trim()] || s.trim())
      }
      const unique = body.matchAll(/@@unique\s*\(\s*\[([^\]]+)\]/g)
      for (const u of unique) {
        const columns = u[1].split(',').map((s) => fieldToCol[s.trim()] || s.trim())
        table.indexes.push({ name: `${tableName}_${columns.join('_')}_key`, columns, unique: true })
      }
      const indexes = body.matchAll(/@@index\s*\(\s*\[([^\]]+)\]/g)
      for (const u of indexes) {
        const columns = u[1].split(',').map((s) => fieldToCol[s.trim()] || s.trim())
        table.indexes.push({ name: `${tableName}_${columns.join('_')}_idx`, columns })
      }
    }
  }
  return tables
}

function isPrismaScalar(type) {
  return /^(String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json|Bytes|Uuid)$/.test(type)
}

function prismaType(type, line) {
  const native = line.match(/@db\.(\w+)/)
  if (native) return native[1].toLowerCase()
  if (type === 'String' && /@default\s*\(\s*uuid\s*\(/i.test(line)) return 'uuid'
  const map = {
    String: 'text',
    Int: 'integer',
    BigInt: 'bigint',
    Float: 'double precision',
    Decimal: 'decimal',
    Boolean: 'boolean',
    DateTime: 'timestamptz',
    Json: 'jsonb',
    Bytes: 'bytea',
    Uuid: 'uuid',
  }
  return map[type] || type.toLowerCase()
}

function prismaTableName(tables, modelName, schemaText) {
  const block = schemaText.split(/\bmodel\s+/).find((c) => c.startsWith(modelName + ' ') || c.startsWith(modelName + '{') || c.startsWith(modelName + '\n'))
  if (!block) return modelName
  const map = block.match(/@@map\s*\(\s*"([^"]+)"\s*\)/)
  return map ? map[1] : modelName
}

function guessRefModel(line, schemaText) {
  const m = line.match(/^(\w+)\s+(\w+)/)
  if (!m || isPrismaScalar(m[2])) return 'unknown'
  return prismaTableName({}, m[2], schemaText)
}

// --- SQL migrations --------------------------------------------------------

function parseSqlMigrations(repoRoot, migrationsDir) {
  /** @type {Record<string, Table>} */
  const tables = {}
  const files = globSqlMigrations(join(repoRoot, migrationsDir))
  for (const file of files) {
    const statements = splitSqlStatements(stripSqlComments(read(file)))
    for (const stmt of statements) applySql(tables, stmt)
  }
  return tables
}

function stripSqlComments(sql) {
  let out = ''
  for (let i = 0; i < sql.length; i++) {
    if (sql[i] === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++
      out += '\n'
      continue
    }
    if (sql[i] === '/' && sql[i + 1] === '*') {
      i += 2
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++
      i++
      continue
    }
    if (sql[i] === "'" || sql[i] === '"') {
      const q = sql[i]
      out += q
      i++
      while (i < sql.length) {
        out += sql[i]
        if (sql[i] === q && sql[i + 1] === q) {
          out += sql[i + 1]
          i += 2
          continue
        }
        if (sql[i] === q) break
        i++
      }
      continue
    }
    out += sql[i]
  }
  return out
}

function splitSqlStatements(sql) {
  const stmts = []
  let cur = ''
  let i = 0
  while (i < sql.length) {
    const ch = sql[i]
    if (ch === "'" || ch === '"') {
      const q = ch
      cur += q
      i++
      while (i < sql.length) {
        cur += sql[i]
        if (sql[i] === q && sql[i + 1] === q) {
          cur += sql[i + 1]
          i += 2
          continue
        }
        if (sql[i] === q) break
        i++
      }
      i++
      continue
    }
    if (ch === ';') {
      const s = cur.trim()
      if (s) stmts.push(s)
      cur = ''
      i++
      continue
    }
    cur += ch
    i++
  }
  const tail = cur.trim()
  if (tail) stmts.push(tail)
  return stmts
}

function applySql(tables, stmt) {
  const s = stmt.replace(/\s+/g, ' ').trim()
  const create = s.match(/^CREATE TABLE(?: IF NOT EXISTS)?\s+([^\s(]+)\s*\((.*)\)\s*$/i)
  if (create) {
    const name = stripIdent(create[1].split('.').pop())
    const table = ensureTable(tables, name)
    parseCreateBody(create[2], table, name)
    return
  }
  const dropTable = s.match(/^DROP TABLE(?: IF EXISTS)?\s+([^\s;]+)/i)
  if (dropTable) {
    delete tables[stripIdent(dropTable[1].split('.').pop())]
    return
  }
  const renameTable = s.match(/^ALTER TABLE\s+([^\s]+)\s+RENAME TO\s+([^\s]+)/i)
  if (renameTable) {
    const from = stripIdent(renameTable[1].split('.').pop())
    const to = stripIdent(renameTable[2].split('.').pop())
    if (tables[from]) {
      tables[to] = tables[from]
      delete tables[from]
    }
    return
  }
  const alter = s.match(/^ALTER TABLE\s+([^\s]+)\s+(.*)$/i)
  if (alter) {
    const table = ensureTable(tables, stripIdent(alter[1].split('.').pop()))
    applyAlter(table, alter[2], stripIdent(alter[1].split('.').pop()))
    return
  }
  const createIndex = s.match(
    /^CREATE (UNIQUE )?INDEX(?: IF NOT EXISTS)?\s+([^\s]+)\s+ON\s+([^\s(]+)\s*\(([^)]+)\)/i,
  )
  if (createIndex) {
    const table = ensureTable(tables, stripIdent(createIndex[3].split('.').pop()))
    table.indexes.push({
      name: stripIdent(createIndex[2]),
      columns: createIndex[4].split(',').map((c) => stripIdent(c.trim().split(' ')[0])),
      unique: createIndex[1] ? true : undefined,
    })
    return
  }
  const dropIndex = s.match(/^DROP INDEX(?: IF EXISTS)?\s+([^\s]+)/i)
  if (dropIndex) {
    const iname = stripIdent(dropIndex[1])
    for (const table of Object.values(tables)) {
      table.indexes = table.indexes.filter((x) => x.name !== iname)
    }
  }
}

function splitCreateParts(body) {
  const parts = []
  let cur = ''
  let depth = 0
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim())
      cur = ''
      continue
    }
    cur += ch
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

function parseCreateBody(body, table, tableName) {
  for (const part of splitCreateParts(body)) {
    const upper = part.toUpperCase()
    if (upper.startsWith('PRIMARY KEY')) {
      const cols = part.match(/\(([^)]+)\)/)
      if (cols) {
        table.primaryKey = cols[1].split(',').map((c) => stripIdent(c.trim()))
        for (const c of table.primaryKey) {
          const existing = table.columns.find((x) => x.name === c)
          if (existing) existing.pk = true
        }
      }
      continue
    }
    if (upper.startsWith('FOREIGN KEY') || upper.includes('FOREIGN KEY')) {
      parseInlineFk(part, table)
      continue
    }
    if (upper.startsWith('UNIQUE')) {
      const cols = part.match(/\(([^)]+)\)/)
      if (cols) {
        const columns = cols[1].split(',').map((c) => stripIdent(c.trim()))
        table.indexes.push({
          name: `${tableName}_${columns.join('_')}_key`,
          columns,
          unique: true,
        })
      }
      continue
    }
    if (upper.startsWith('CONSTRAINT') || upper.startsWith('CHECK') || upper.startsWith('EXCLUDE')) {
      if (/FOREIGN KEY/i.test(part)) parseInlineFk(part, table)
      continue
    }
    const col = part.match(/^([^\s]+)\s+(.+)$/)
    if (!col) continue
    const name = stripIdent(col[1])
    const rest = col[2]
    const type = rest.split(/\s+(NOT NULL|NULL|DEFAULT|PRIMARY|UNIQUE|REFERENCES|CONSTRAINT|CHECK)/i)[0].trim()
    const pk = /PRIMARY KEY/i.test(rest)
    const nullable = !/NOT NULL/i.test(rest) && !pk
    const unique = /\bUNIQUE\b/i.test(rest)
    upsertColumn(table, { name, type: type.toLowerCase(), pk: pk || undefined, nullable, unique: unique || undefined })
    if (pk && !table.primaryKey.includes(name)) table.primaryKey.push(name)
    const ref = rest.match(/REFERENCES\s+([^\s(]+)\s*(?:\(([^)]+)\))?/i)
    if (ref) {
      table.foreignKeys.push({
        columns: [name],
        refTable: stripIdent(ref[1].split('.').pop()),
        refColumns: ref[2] ? ref[2].split(',').map((c) => stripIdent(c.trim())) : ['id'],
      })
    }
  }
}

function parseInlineFk(part, table) {
  const m = part.match(
    /FOREIGN KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*(?:\(([^)]+)\))?/i,
  )
  if (!m) return
  table.foreignKeys.push({
    columns: m[1].split(',').map((c) => stripIdent(c.trim())),
    refTable: stripIdent(m[2].split('.').pop()),
    refColumns: m[3] ? m[3].split(',').map((c) => stripIdent(c.trim())) : ['id'],
  })
}

function applyAlter(table, action, tableName) {
  const addCol = action.match(/^ADD COLUMN(?: IF NOT EXISTS)?\s+(.+)$/i)
  if (addCol) {
    parseCreateBody(addCol[1], table, tableName)
    return
  }
  const dropCol = action.match(/^DROP COLUMN(?: IF EXISTS)?\s+([^\s,]+)/i)
  if (dropCol) {
    const name = stripIdent(dropCol[1])
    table.columns = table.columns.filter((c) => c.name !== name)
    table.primaryKey = table.primaryKey.filter((c) => c !== name)
    table.foreignKeys = table.foreignKeys.filter((fk) => !fk.columns.includes(name))
    return
  }
  const renameCol = action.match(/^RENAME COLUMN\s+([^\s]+)\s+TO\s+([^\s]+)/i)
  if (renameCol) {
    const from = stripIdent(renameCol[1])
    const to = stripIdent(renameCol[2])
    const col = table.columns.find((c) => c.name === from)
    if (col) col.name = to
    table.primaryKey = table.primaryKey.map((c) => (c === from ? to : c))
    return
  }
  if (/^ADD\b/i.test(action) && /FOREIGN KEY/i.test(action)) {
    parseInlineFk(action, table)
    return
  }
  const dropFk = action.match(/^DROP CONSTRAINT(?: IF EXISTS)?\s+([^\s]+)/i)
  if (dropFk) {
    // Name-only drop: leave FKs unless we tracked constraint names.
    return
  }
}

// --- Domain Tables coverage ------------------------------------------------

/**
 * @param {string} domainsDir
 * @returns {{ tables: Map<string, string[]>, order: string[] }}
 */
export function parseDomainTables(domainsDir) {
  /** @type {Map<string, string[]>} */
  const tables = new Map()
  if (!existsSync(domainsDir)) return { tables, order: [] }
  const files = readdirSync(domainsDir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('_'))
    .sort()
  for (const file of files) {
    const text = read(join(domainsDir, file))
    const section = text.split(/^## Tables\s*$/m)[1]
    if (!section) continue
    const body = section.split(/^## /m)[0]
    for (const line of body.split('\n')) {
      const m = line.match(/^\s*[-*]\s+`([^`]+)`/)
      if (m) {
        const name = m[1]
        const owners = tables.get(name) ?? []
        owners.push(file)
        tables.set(name, owners)
      }
    }
  }
  return { tables, order: files }
}

/**
 * @param {Inventory} inventory
 * @param {{ tables: Map<string, string[]> }} listed
 * @param {string[]} excludeTables
 */
export function checkCoverage(inventory, listed, excludeTables) {
  const exclude = new Set(excludeTables)
  const schema = new Set(
    Object.keys(inventory.tables).filter((t) => !exclude.has(t)),
  )
  const map = new Set([...listed.tables.keys()])
  const missingInMap = [...schema].filter((t) => !map.has(t)).sort()
  const extraInMap = [...map].filter((t) => !schema.has(t)).sort()
  const duplicates = [...listed.tables.entries()]
    .filter(([, owners]) => owners.length > 1)
    .map(([name]) => name)
    .sort()
  return { missingInMap, extraInMap, duplicates }
}

export function diffGenerated(committedDir, tmpDir) {
  const left = join(committedDir, 'inventory.json')
  const right = join(tmpDir, 'inventory.json')
  if (!existsSync(left)) {
    return ['missing committed _generated/inventory.json']
  }
  const a = read(left)
  const b = read(right)
  if (a === b) return []
  return ['inventory.json differs from a fresh generate']
}

const DATA_MAP_UPDATED = /data-map:\s*updated\s+\S+/i
const DATA_MAP_ANY = /data-map:\s*/i

/**
 * @param {string} body
 * @param {{ mapDir: string, changed: string[] }} [diff] also check that the named domain files changed
 * @returns {{ ok: boolean, error?: string }}
 */
export function checkPrBody(body, diff) {
  const text = body || ''
  const heading = /^## Database changes\s*$/m
  if (!heading.test(text)) {
    return {
      ok: false,
      error:
        'PR body missing `## Database changes`.\nFix: add that heading with the migration facts a reviewer needs, and `data-map: updated <domain>` when the map was updated. Schema/migration PRs only.\nDocs: .agents/rules/pull-request-body.md, .github/PULL_REQUEST_TEMPLATE.md, and .agents/skills/data-map/SKILL.md.',
    }
  }
  const after = text.split(/^## Database changes\s*$/m)[1] ?? ''
  const section = after.split(/^## /m)[0]
  if (DATA_MAP_ANY.test(section) && !DATA_MAP_UPDATED.test(section)) {
    return {
      ok: false,
      error:
        'PR body `## Database changes` has a malformed `data-map:` line.\nFix: use `data-map: updated <domain(s)>` when the map changed, or omit the line when it did not.',
    }
  }
  const named = section.match(/data-map:\s*updated\s+([^\n]+)/i)?.[1] ?? ''
  const domains = named.split(/,|\band\b/).map((name) => name.replace(/[`*.]/g, '').trim()).filter(Boolean)
  const untouched = diff ? domains.filter((name) => !diff.changed.includes(`${diff.mapDir}/${name}.md`)) : []
  if (untouched.length) {
    return {
      ok: false,
      error: `PR body says \`data-map: updated ${untouched.join(', ')}\`, but ${untouched.map((name) => `${diff.mapDir}/${name}.md`).join(', ')} did not change.\nFix: update that domain file, or name only the domains this pull request changed.`,
    }
  }
  return { ok: true }
}
