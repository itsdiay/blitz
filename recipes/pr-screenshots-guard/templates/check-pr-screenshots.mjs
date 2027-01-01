#!/usr/bin/env node
/**
 * Checks the screenshots in a pull request description. Each one needs:
 *   - a plain line of text above it that says what it shows
 *   - a link to the same file under it, for phones that do not show the image
 *   - an address GitHub can show, for a file that exists
 *
 *   node scripts/check-pr-screenshots.mjs --body-file body.md
 *
 * In CI the description comes from GITHUB_EVENT_PATH. No install.
 * With GITHUB_TOKEN or GH_TOKEN it also looks up each file in this repo.
 */
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Their descriptions quote other projects' release notes, images included. */
const SKIPPED_AUTHORS = ['dependabot[bot]', 'renovate[bot]']
const BADGE = /shields\.io|badge|\.svg(?:[?#]|$)/i
const IMAGE_ADDRESS = /^https?:\/\/[^\s<>]+\.(?:png|jpe?g|gif|webp)(?:\?[^\s<>]*)?$/i
const MAX_TITLE = 200

// Comments, fenced code and inline code, whichever starts first.
const HIDDEN =
  /<!--[\s\S]*?(?:-->|(?![\s\S]))|^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S]))|(?<!`)(`+)(?!`)([^\n]*?[^`\n])\2(?!`)/gm
const IMAGES =
  /!\[((?:[^[\]\\]|\\.|\[[^\]]*\])*)\]\(\s*<?([^\s)>]+)>?(?:\s+["'][^)]*["'])?\s*\)|<img\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)[^>]*>/gi

const decode = (text) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** The parts of a github.com file address, or null. `rest` is the branch and path together. */
export function githubFile(address) {
  const match = address.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/(blob|raw)\/([^?#]+)(\?[^#]*)?/i)
  return match && { repo: match[1].toLowerCase(), view: match[2].toLowerCase(), rest: decode(match[3]), query: match[4] ?? '' }
}

function addressProblem(address) {
  if (!/^https?:\/\//i.test(address)) return 'its address is not a web address, so GitHub cannot show it. Upload the file first.'
  if (/^https?:\/\/raw\.githubusercontent\.com\//i.test(address)) {
    return 'raw.githubusercontent.com images break in private repos. Use https://github.com/<owner>/<repo>/blob/<branch>/<file>?raw=true.'
  }
  if (/^https?:\/\/(?:[\w-]+\.)*(?:cursor\.com|claude\.ai|localhost|127\.0\.0\.1)(?:[:/]|$)/i.test(address)) {
    return 'GitHub cannot load images from that address. Upload the file to the repo first.'
  }
  const file = githubFile(address)
  if (file?.view === 'blob' && !/[?&]raw=(?:true|1)\b/.test(file.query)) return 'add ?raw=true to its address, or GitHub shows a broken image.'
  return null
}

function titleProblem(line) {
  const missing = 'add a line of text directly above it that says what it shows and what to check.'
  if (line === undefined || /^\s*(?:\||[-*_]{3,}\s*$)/.test(line)) return missing
  if (/^\s*#{1,6}\s/.test(line)) return `the line above it is a heading. ${missing[0].toUpperCase()}${missing.slice(1)}`
  if (/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) return `the line above it is a list item. ${missing[0].toUpperCase()}${missing.slice(1)}`
  const words = line
    .replace(IMAGES, ' ')
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/<[^>]+>|https?:\/\/\S+/g, ' ')
    .replace(/[*_>]/g, ' ')
    .trim()
  if (!/\p{L}{2}/u.test(words)) return missing
  if (/^(?:screen ?shots?|images?|before|after|desktop|mobile|phone)\b[\W\d]*$/i.test(words)) {
    return `"${words}" does not say what it shows. Name the screen and what to check.`
  }
  if (words.length > MAX_TITLE) return `the text above it is a paragraph. Add one short line (under ${MAX_TITLE} characters) that says what it shows.`
  return null
}

function linkProblem(line, address) {
  const wanted = githubFile(address)
  const links = line?.match(/https?:\/\/[^\s)"'<>\]]+/g) ?? []
  const found = links.some((link) => {
    const file = githubFile(link)
    if (!wanted) return link.split('?')[0] === address.split('?')[0]
    return file?.view === 'blob' && !/[?&]raw=/.test(file.query) && file.repo === wanted.repo && file.rest === wanted.rest
  })
  if (found) return null
  const target = wanted ? address.replace(/[?#].*$/, '').replace(/^(https:\/\/github\.com\/[^/]+\/[^/]+)\/raw\//i, '$1/blob/') : address
  return `add a link to the same file on the line under it, for phones: [GitHub](${target})`
}

/** Returns { screenshots: [address], problems: [text] }. */
export function checkScreenshots(body) {
  const problems = []
  const source = (body ?? '').replace(/\r\n?/g, '\n')
  const lineAt = (index) => source.slice(0, index).split('\n').length - 1

  const text = source.replace(HIDDEN, (match, fence, ticks, code, index) => {
    if (ticks) {
      const alone = source.split('\n')[lineAt(index)].trim() === match
      // Some tools put the closing bracket of the link inside the code too.
      const shown = code.trim().replace(/^(https?:\S*)\)$/, '$1')
      if (IMAGE_ADDRESS.test(shown) || (alone && /^(?:!\[[^\]]*\]\([^)]+\)|<img\b[^>]*>)$/i.test(shown))) {
        problems.push(`Line ${lineAt(index) + 1}: this was saved as code, so GitHub shows text and not the image. Remove the backticks: ${shown}`)
      }
    }
    return match.replace(/[^\n]/g, ' ')
  })

  const images = [...text.matchAll(IMAGES)]
    .map((match) => ({
      address: (match[2] ?? match[3]).replace(/&amp;/g, '&'),
      first: lineAt(match.index),
      last: lineAt(match.index + match[0].length),
    }))
    .filter(({ address }) => !BADGE.test(address))

  const lines = text.split('\n')
  // Lines that are only tags, such as <details> or <p align="center">, show nothing.
  const shows = (line) => line.replace(/<(?!img\b|a\b)[^>]+>/gi, '').trim() !== ''
  for (const { address, first, last } of images) {
    const say = (problem) => problems.push(`Line ${first + 1}: ${decode(address).split('?')[0].split('/').pop()}: ${problem}`)
    const wrongAddress = addressProblem(address)
    if (wrongAddress) say(wrongAddress)

    if (/^\s*\||<t[dh]\b/i.test(lines[first])) {
      say('take it out of the table. Put its title on the line above it and its link on the line under it.')
      continue
    }
    if (images.some((other) => other.first === first && other.address !== address)) {
      say('put each screenshot on its own line, with its own title and link.')
      continue
    }
    const wrongTitle = titleProblem(lines.slice(0, first).findLast(shows))
    if (wrongTitle) say(wrongTitle)
    const wrongLink = wrongAddress ? null : linkProblem(lines.slice(last + 1).find(shows), address)
    if (wrongLink) say(wrongLink)
  }
  return { screenshots: [...new Set(images.map(({ address }) => address))], problems }
}

/** True, false, or null when it could not be looked up. A branch name can contain slashes, so each split is tried. */
export async function fileExists({ repo, rest }, { token, api = 'https://api.github.com', request = fetch }) {
  const parts = rest.split('/')
  for (let at = 1; at < parts.length; at += 1) {
    const path = parts.slice(at).map(encodeURIComponent).join('/')
    const ref = encodeURIComponent(parts.slice(0, at).join('/'))
    try {
      const response = await request(`${api}/repos/${repo}/contents/${path}?ref=${ref}`, {
        method: 'HEAD',
        headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github.object+json' },
        signal: AbortSignal.timeout(15_000),
      })
      if (response.ok) return true
      if (response.status !== 404) return null
    } catch {
      return null
    }
  }
  return false
}

/** One annotation per message, with its line breaks kept. */
function report(level, message) {
  const text = message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
  console.log(process.env.GITHUB_ACTIONS === 'true' ? `::${level}::${text}` : message)
}

async function main() {
  const at = process.argv.indexOf('--body-file')
  const event = process.env.GITHUB_EVENT_PATH
  if (at === -1 && !event) throw new Error('Pass --body-file <file> with the saved description.')
  const pull = at === -1 ? (JSON.parse(readFileSync(event, 'utf8')).pull_request ?? {}) : { body: readFileSync(process.argv[at + 1], 'utf8') }
  if (SKIPPED_AUTHORS.includes(pull.user?.login)) return console.log(`Skipped: opened by ${pull.user.login}.`)

  const { screenshots, problems } = checkScreenshots(pull.body)

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  const here = process.env.GITHUB_REPOSITORY?.toLowerCase()
  for (const address of token ? screenshots : []) {
    const file = githubFile(address)
    // The token in CI can only see this repo.
    if (!file || (here && file.repo !== here)) continue
    const exists = await fileExists(file, { token, api: process.env.GITHUB_API_URL })
    if (exists === false) problems.push(`${file.rest}: no such file in ${file.repo}, so the image is broken. Push it, or fix the address.`)
    if (exists === null) report('warning', `${file.rest}: could not look this file up, so it was not checked.`)
  }

  if (problems.length) {
    report(
      'error',
      [
        'Screenshots in the description need fixing:',
        ...problems.slice(0, 25).map((problem) => `  ${problem}`),
        ...(problems.length > 25 ? [`  and ${problems.length - 25} more`] : []),
        'Each one looks like this:',
        '  Orders list, admin. Check: the Save button is blue.',
        '',
        '  ![Orders list, admin. Check: the Save button is blue.](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png?raw=true)',
        '  [GitHub](https://github.com/<owner>/<repo>/blob/pr-screenshots/<folder>/<name>.png)',
        'Fix: edit the description (/blitz:pull-request has the full rule). Saving it runs this check again.',
      ].join('\n'),
    )
    process.exitCode = 1
  } else {
    console.log(screenshots.length ? `Screenshots: ${screenshots.length} ok` : 'No screenshots in the description.')
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
