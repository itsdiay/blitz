/**
 * Keeps the feature map and the state map in step with the code.
 *
 * Pure functions over file lists and text, so the check needs no package install,
 * no database and no running app. Screenshots are checked by name only, which lets
 * CI skip downloading them.
 */
import path from 'node:path'

const posix = path.posix

const FEATURE_HEADINGS = [
  'Sub-features',
  'How to get to it (user POV)',
  'Driving it',
  'Screenshots',
  'Gotchas',
]
const MACHINE_HEADINGS = ['Where', 'States', 'Invariants', 'Transitions']

export function globToRegExp(glob) {
  const source = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\/|\*\*|\*|\?/g, (token) =>
      ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[token],
    )
  return new RegExp(`^${source}$`)
}

const matchesAny = (file, globs) => globs.some((glob) => globToRegExp(glob).test(file))

/** Tests, stories and fixtures never change what a map says. */
export function isSupportFile(file) {
  return (
    /(^|\/)(__tests__|__mocks__|__fixtures__|__evals__)\//.test(file) ||
    /\.(test|spec|stories|story)\.[cm]?[jt]sx?$/.test(file)
  )
}

/** The reason on a "<Map> map not needed: ..." line in the description, outside HTML comments. */
export function skipReason(body, map) {
  const visible = (body ?? '').replace(/<!--[\s\S]*?(-->|$)/g, '')
  const line = new RegExp(`^[\\s>*_-]*${map} map not needed:[ \\t*_]*(\\S.*)$`, 'im')
  const reason = visible.match(line)?.[1].trim()
  return reason && !/^<.*>\.?$/.test(reason) ? reason : null
}

const withoutFences = (text) => text.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1[ \t]*$/gm, '')

/** Splits markdown on one heading level: [{ title, text }]. */
function sections(text, level) {
  const marker = '#'.repeat(level)
  return withoutFences(text.replace(/\r\n/g, '\n'))
    .split(new RegExp(`^${marker} `, 'm'))
    .slice(1)
    .map((part) => {
      const [title, ...rest] = part.split('\n')
      return { title: title.trim(), text: rest.join('\n') }
    })
}

const slug = (title) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')

/** Relative links in a map file, resolved to repo paths. */
function localLinks(text, file) {
  return [...withoutFences(text).matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^([a-z][a-z\d+.-]*:|\/\/)/i.test(target))
    .map((target) => {
      const [link, anchor] = target.split('#')
      let decoded = link
      try {
        decoded = decodeURIComponent(link)
      } catch {
        // A stray % is part of the name.
      }
      return {
        target,
        anchor,
        file: link ? posix.normalize(posix.join(posix.dirname(file), decoded)) : file,
      }
    })
}

function missingLinks(docs, files) {
  const exists = (file) => {
    const clean = file.replace(/\/$/, '')
    return files.has(clean) || [...files].some((known) => known.startsWith(`${clean}/`))
  }
  return Object.entries(docs).flatMap(([file, text]) =>
    localLinks(text, file)
      .filter((link) => !exists(link.file))
      .map((link) => `${file} links to ${link.target}, which does not exist.`),
  )
}

function unindexed(docs, dir) {
  const index = `${dir}/README.md`
  if (docs[index] === undefined) return [`${index} is missing. It is the index of the map.`]
  const linked = new Set(localLinks(docs[index], index).map((link) => link.file))
  return Object.keys(docs)
    .filter((file) => file !== index && !linked.has(file))
    .map((file) => `${file} is not linked from README.md.`)
}

/** Problems with the globs themselves: unset, matching nothing, or not watched by the workflow. */
export function configProblems({ name, config, files, workflowFile, workflowText }) {
  if (!config.globs.length) {
    return [`scripts/pr-maps.config.mjs: ${name}.globs is empty. List the code the ${name} map describes.`]
  }
  const watched = new Set(
    [...workflowText.matchAll(/^\s*-\s+(['"]?)([^'"\s#]+)\1\s*(?:#.*)?$/gm)].map((match) => match[2]),
  )
  const problems = []
  for (const glob of config.globs) {
    const pattern = globToRegExp(glob)
    if (![...files].some((file) => pattern.test(file))) {
      problems.push(`scripts/pr-maps.config.mjs: ${name} glob "${glob}" matches no file.`)
    }
  }
  for (const glob of [...config.globs, `${config.dir}/**`]) {
    if (!watched.has(glob)) problems.push(`${workflowFile}: add "${glob}" to paths, or the ${name} map check will not run for it.`)
  }
  return problems
}

/** "[locale]/(shop)/orders/[id]/page.tsx" is "/orders/[id]". */
export function routeOf(file, { prefix = '', ignoreSegments = [] } = {}) {
  const parts = file
    .split('/')
    .slice(0, -1)
    .filter((part) => !/^(\(.*\)|@.*)$/.test(part) && !ignoreSegments.includes(part))
  return [prefix, ...parts].join('/') || '/'
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** True when the map names the route. A dynamic segment matches any value. */
export function mentionsRoute(text, route, localePrefixes = []) {
  const pattern = route
    .split('/')
    .map((part) => {
      if (/^\[\[\.\.\..+\]\]$/.test(part)) return '[^\\s`)]*'
      if (/^\[\.\.\..+\]$/.test(part)) return '[^\\s`)]+'
      return part.startsWith('[') ? '[^/\\s`)]+' : escape(part)
    })
    .join('/')
  const locale = localePrefixes.length ? `(?:/(?:${localePrefixes.map(escape).join('|')}))?` : ''
  return new RegExp(`(?<![\\w/-])${locale}${pattern}(?![\\w/-])`).test(text)
}

/** Everything wrong with the feature map itself. `docs` is { repoPath: text }. */
export function featureMapProblems({ config, files, docs }) {
  const { dir, pages = [], ignoreSegments = [], localePrefixes = [] } = config
  const problems = [...unindexed(docs, dir), ...missingLinks(docs, files)]

  for (const [file, text] of Object.entries(docs)) {
    if (file === `${dir}/README.md`) continue
    const headings = sections(text, 2).map(({ title }) => (title.startsWith('Driving it') ? 'Driving it' : title))
    if (headings.join('|') !== FEATURE_HEADINGS.join('|')) {
      problems.push(`${file} needs these headings, in this order: ${FEATURE_HEADINGS.join(', ')}.`)
    }
  }

  const all = Object.values(docs).join('\n')
  for (const file of files) {
    if (file.startsWith(`${dir}/screenshots/`) && !all.includes(file.slice(dir.length + 1))) {
      problems.push(`${file} is not shown in any map file.`)
    }
  }

  for (const { dir: root, prefix } of pages) {
    for (const file of files) {
      if (!file.startsWith(`${root}/`) || !/(^|\/)page\.[jt]sx?$/.test(file)) continue
      const route = routeOf(file.slice(root.length + 1), { prefix, ignoreSegments })
      if (route !== '/' && !mentionsRoute(all, route, localePrefixes)) {
        problems.push(`The page ${route} (${file}) is not in any map file.`)
      }
    }
  }
  return problems
}

/** Screens that changed while the feature map did not. */
export function featureMapGaps({ config, changed }) {
  if (changed.some((file) => file.startsWith(`${config.dir}/`))) return []
  return changed.filter((file) => matchesAny(file, config.globs) && !isSupportFile(file))
}

/** Repo paths in backticks or links, without a :line suffix. */
function pathsIn(text, file) {
  const ticks = [...text.matchAll(/`([^`\s]+\/[^`\s]+\.[a-z]+)(?::\d+(?:-\d+)?)?`/gi)].map((match) => match[1])
  return [...ticks, ...localLinks(text, file).map((link) => link.file)]
}

/** Every machine in the state map, with the source files that own it. */
export function machinesIn({ docs, dir }) {
  return Object.entries(docs)
    .filter(([file]) => file !== `${dir}/README.md`)
    .flatMap(([file, text]) =>
      sections(text, 2).map((machine) => {
        const parts = sections(machine.text, 3)
        const where = parts.find(({ title }) => title === 'Where')?.text ?? ''
        return {
          file,
          id: machine.title,
          headings: parts.map(({ title }) => title),
          owners: [...new Set(pathsIn(where, file).filter((owner) => !owner.endsWith('.md')))],
          transitions: parts.find(({ title }) => title === 'Transitions')?.text ?? '',
        }
      }),
    )
}

/** Everything wrong with the state map itself. */
export function stateMapProblems({ config, files, docs }) {
  const { dir, globs } = config
  const problems = [...unindexed(docs, dir), ...missingLinks(docs, files)]
  const machines = machinesIn({ docs, dir })
  const index = docs[`${dir}/README.md`] ?? ''

  const seen = new Map()
  for (const machine of machines) {
    const at = `${machine.file} (${machine.id})`
    if (seen.has(machine.id)) problems.push(`${at} is also in ${seen.get(machine.id)}. One machine belongs to one file.`)
    seen.set(machine.id, machine.file)

    if (!index.includes(`\`${machine.id}\``)) problems.push(`${at} is not in the README.md table.`)
    const required = machine.headings.filter((title) => title !== 'Confirmed bugs')
    if (required.join('|') !== MACHINE_HEADINGS.join('|')) {
      problems.push(`${at} needs these headings, in this order: ${MACHINE_HEADINGS.join(', ')}.`)
    }
    if (!machine.owners.length) {
      problems.push(`${at} names no source file under Where. Write each one as a path from the repo root, in backticks.`)
    }
    for (const owner of machine.owners) {
      if (!files.has(owner)) problems.push(`${at} names ${owner}, which does not exist.`)
      else if (!matchesAny(owner, globs)) {
        problems.push(`${at} names ${owner}, which no state glob covers. Add its folder to scripts/pr-maps.config.mjs and the workflow paths.`)
      }
    }

    for (const link of localLinks(machine.transitions, machine.file)) {
      if (!link.anchor || docs[link.file] === undefined || link.file === machine.file) continue
      const other = machines.find(({ file, id }) => file === link.file && slug(id) === link.anchor)
      if (!other) problems.push(`${at} links to ${link.target}, but that file has no such machine.`)
      else if (!localLinks(other.transitions, other.file).some((back) => back.file === machine.file)) {
        problems.push(`${at} has a transition into ${link.target}, but that machine has no row pointing back.`)
      }
    }
  }
  return problems
}

/**
 * Machine code that changed while its map did not.
 * `addedLines(file)` returns the lines a pull request added to a file.
 */
export function stateMapGaps({ config, changed, docs, addedLines }) {
  const { dir, globs, signals = [] } = config
  const touched = new Set(changed)
  const machines = machinesIn({ docs, dir })
  const owned = new Set(machines.flatMap(({ owners }) => owners))
  const code = changed.filter((file) => !isSupportFile(file))
  const gaps = []

  for (const file of code) {
    const stale = machines.filter((machine) => machine.owners.includes(file) && !touched.has(machine.file))
    for (const scope of new Set(stale.map((machine) => machine.file))) {
      const ids = stale.filter((machine) => machine.file === scope).map(({ id }) => id)
      gaps.push(`${file} changed. Update ${ids.join(', ')} in ${scope}.`)
    }
  }

  if (!changed.some((file) => file.startsWith(`${dir}/`))) {
    for (const file of code) {
      if (owned.has(file) || !matchesAny(file, globs)) continue
      const line = addedLines(file).find((added) => signals.some((signal) => signal.test(added)))
      if (line) gaps.push(`${file} adds a state machine that is not in the map: ${line.trim().slice(0, 100)}`)
    }
  }
  return gaps
}
