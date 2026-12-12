#!/usr/bin/env node
// Holds the front README and the two pages it sends its readers to, docs/plates.md and docs/credits.md,
// to what GitHub is known to show of a Markdown file. GitHub draws these files with a renderer of its
// own, which nothing here can ask, so the three files keep to a short list of things, and this check
// fails on anything else:
//
//   - an HTML tag, or an attribute of one, that is not in the list below (TAGS). No `style`, no `class`,
//     no `id`, no script, no comment: what GitHub's renderer takes out of a page, it takes out silently;
//   - a picture that is no file of the repository, or that comes from another host;
//   - a picture with no `width`, or whose file is more than twice as wide as the width it is shown at;
//   - a relative link that leads to no file, or to no heading of the file it names. A heading's address
//     is made as GitHub makes it (`anchor`, as in test/count.test.mjs);
//   - an absolute link to a file of this repository, where a relative one does;
//   - a line of HTML with a line of Markdown straight after it: Markdown is read as Markdown again only
//     after a blank line, so the line after `<summary>…</summary>` has to be blank;
//   - a heading that stands twice in one file, because then its address is no longer its own.
//
//   node scripts/readme/check.mjs            # the three files; says what it counted
//   node scripts/readme/check.mjs a.md b.md  # other files, from the folder it is started in
//
// It reads files of the repository and nothing else: no request is made. `npm run test:data` runs it
// (test/readme.test.mjs), on the files as they are and on copies with one fault each.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The files that are held, from the top of the repository. */
export const FILES = ['README.md', 'docs/plates.md', 'docs/credits.md']

/** The HTML these files may hold: each tag with the attributes it may have, and for `align` the one value. */
export const TAGS = {
  p: ['align'], h1: ['align'], div: ['align'],
  a: ['href'],
  img: ['src', 'alt', 'width', 'height'],
  picture: [], source: ['media', 'srcset'],
  details: ['open'], summary: [],
  br: [], sub: [], sup: [], kbd: [], b: [], i: [], em: [], strong: [], code: [],
}
/** A line that begins with one of these is a block of HTML to Markdown, up to the next blank line. */
const BLOCKS = ['p', 'h1', 'div', 'details', 'summary', 'picture', 'source']
/** No picture file is wider than this many times the width it is shown at. */
export const SHARPEST = 2
/** This repository on GitHub: a link to one of its files is written from the file it stands in. */
const OWN_FILE = /^https?:\/\/(?:github\.com\/navarog\/wingsearch\/(?:blob|tree|raw)\/|raw\.githubusercontent\.com\/navarog\/wingsearch\/|github\.com\/navarog\/wingsearch\/?(?:#|$))/i

/** The fragment GitHub gives a heading: small letters, a hyphen for each space, nothing for what is neither a letter, a digit nor a hyphen. */
export const anchor = heading => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')

/** A Markdown text with its fenced blocks and its code spans blanked, line for line, so that what is quoted as code is not read as markup. */
function withoutCode(text) {
  let fenced = false
  return text.split('\n').map(line => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced
      return ''
    }
    return fenced ? '' : line.replace(/`[^`\n]*`/g, span => ' '.repeat(span.length))
  })
}

/** The headings of a Markdown text, each with the address GitHub gives it: a second heading of the same words gets `-1` after it. */
export function headingsOf(text) {
  const seen = new Map()
  const headings = []
  withoutCode(text).forEach((line, index) => {
    const words = /^#{1,6} +(.*?)\s*#*\s*$/.exec(line)?.[1] ?? /^\s*<h[1-6]\b[^>]*>(.*?)<\/h[1-6]>\s*$/i.exec(line)?.[1]
    if (words === undefined) return
    const plain = words.replace(/<[^>]+>/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    const base = anchor(plain)
    const times = seen.get(base) ?? 0
    seen.set(base, times + 1)
    headings.push({ line: index + 1, words: plain, anchor: times ? `${base}-${times}` : base, again: times > 0 })
  })
  return headings
}

/** The attributes of a tag as written: name and value, a bare name with the value `true`. */
function attributesOf(written) {
  const found = []
  for (const [, name, , double, single, bare] of written.matchAll(/([^\s"'=<>/]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g))
    found.push([name.toLowerCase(), double ?? single ?? bare ?? true])
  return found
}

/** What the tree holds at a path from the top of the repository: 'file', 'folder' or nothing; and a PNG's width from its first chunk. */
export const treeAt = root => ({
  kind: path => !existsSync(join(root, path)) ? null : statSync(join(root, path)).isDirectory() ? 'folder' : 'file',
  text: path => readFileSync(join(root, path), 'utf8'),
  width: path => {
    const bytes = readFileSync(join(root, path))
    return bytes.subarray(1, 4).toString('latin1') === 'PNG' ? bytes.readUInt32BE(16) : null
  },
})

/**
 * What is wrong with one file, as sentences that name the file and the line, and what was counted in it.
 * `tree` answers for the files around it, so that a test can hand over a file that is not on the disk.
 */
export function checkFile(path, text, tree) {
  const faults = []
  const counted = { lines: 0, headings: 0, links: 0, relative: 0, pictures: 0, tags: {} }
  const say = (line, words) => faults.push(`${path}, line ${line}: ${words}`)
  const lines = withoutCode(text)
  counted.lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  const folder = dirname(path) === '.' ? '' : dirname(path)
  /** A relative address as a path from the top of the repository; one that begins with a slash starts there. */
  const fromTop = address => normalize(address.startsWith('/') ? address.slice(1) : join(folder, address)).replace(/\/$/, '')

  const headings = headingsOf(text)
  counted.headings = headings.length
  for (const heading of headings.filter(each => each.again))
    say(heading.line, `the heading "${heading.words}" stands a second time in this file, so its address is no longer its own`)

  /** A link's address: where it leads, or what is wrong with it. */
  const link = (line, address) => {
    counted.links++
    if (/^https?:\/\//i.test(address)) {
      if (OWN_FILE.test(address)) say(line, `${address} is a file of this repository: write the link from this file (a relative link), so that it also leads there in a clone and on a branch`)
      return
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(address)) return say(line, `${address} is neither a web address nor a file of the repository`)
    counted.relative++
    const [file, fragment] = address.split('#')
    const target = file ? fromTop(decodeURIComponent(file)) : path
    if (target.startsWith('..')) return say(line, `the link ${address} leads out of the repository`)
    const kind = tree.kind(target)
    if (!kind) return say(line, `the link ${address} leads to ${target}, which is no file of the repository`)
    if (fragment === undefined || fragment === '') return
    if (kind !== 'file' || !target.endsWith('.md')) return say(line, `the link ${address} names a heading, and ${target} is no Markdown file`)
    const there = headingsOf(target === path ? text : tree.text(target)).map(heading => heading.anchor)
    if (!there.includes(decodeURIComponent(fragment))) say(line, `the link ${address} names the heading #${fragment}, and ${target} has no heading with that address`)
  }
  /** A picture: a file of the repository, shown no narrower than half its own width. */
  const picture = (line, address, width) => {
    counted.pictures++
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(address) || /^data:/i.test(address)) return say(line, `the picture ${address.slice(0, 80)} is no file of this repository: every picture these files show is one`)
    const target = fromTop(decodeURIComponent(address.split('#')[0]))
    if (target.startsWith('..') || tree.kind(target) !== 'file') return say(line, `the picture ${address} is no file of the repository`)
    if (width === undefined) return say(line, `the picture ${address} has no width: write it as <img src="…" alt="…" width="…">, so that it is shown at a size this check can hold`)
    if (!/^\d+$/.test(String(width))) return say(line, `the picture ${address} has the width "${width}", which is no number of pixels`)
    const wide = tree.width(target)
    if (wide === null) return say(line, `the picture ${address} is no PNG, and this check reads the width of a PNG only`)
    if (wide > SHARPEST * Number(width)) say(line, `the picture ${address} is ${wide} pixels wide and is shown ${width} wide: a file more than ${SHARPEST} times as wide as it is shown is bytes that nobody sees`)
  }

  lines.forEach((written, index) => {
    const line = index + 1
    // Markdown's own pictures and links. A picture written that way has no width.
    for (const [, bang, , address] of written.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      if (bang) picture(line, address, undefined)
      else link(line, address)
    }
    if (/<!--/.test(written)) say(line, 'an HTML comment: these files hold none')
    for (const [whole, closing, name, rest] of written.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s[^<>]*)?)\/?>/g)) {
      const tag = name.toLowerCase()
      counted.tags[tag] = (counted.tags[tag] ?? 0) + (closing ? 0 : 1)
      if (!(tag in TAGS)) {
        say(line, `the tag <${tag}> is not one of the tags these files keep to (${Object.keys(TAGS).join(', ')})`)
        continue
      }
      if (closing) continue
      const attributes = attributesOf(rest.replace(/\/$/, ''))
      for (const [attribute, value] of attributes) {
        if (!TAGS[tag].includes(attribute)) say(line, `<${tag}> has the attribute ${attribute}, and may have ${TAGS[tag].length ? `only ${TAGS[tag].join(', ')}` : 'none'}: ${whole.slice(0, 80)}`)
        else if (attribute === 'align' && value !== 'center') say(line, `<${tag} align="${value}">: the one value these files use is "center"`)
      }
      const of = attribute => attributes.find(([each]) => each === attribute)?.[1]
      if (tag === 'a') {
        if (typeof of('href') === 'string') link(line, of('href'))
        else say(line, `a link without an address: ${whole.slice(0, 80)}`)
      }
      if (tag === 'img') {
        if (typeof of('src') !== 'string') say(line, `a picture without a file: ${whole.slice(0, 80)}`)
        else picture(line, of('src'), of('width'))
        if (typeof of('alt') !== 'string' || !of('alt').trim()) say(line, `the picture ${of('src')} has no words for a reader who cannot see it (alt)`)
      }
      if (tag === 'source') {
        if (typeof of('srcset') !== 'string') say(line, `a <source> without a file: ${whole.slice(0, 80)}`)
        else for (const each of of('srcset').split(',')) picture(line, each.trim().split(/\s+/)[0], 'as its <img>')
      }
    }
    // A block of HTML ends at a blank line, and what follows it before that is not read as Markdown.
    const block = /^\s*<\/?([a-zA-Z][a-zA-Z0-9]*)\b/.exec(written)?.[1]?.toLowerCase()
    const next = lines[index + 1]
    if (block && BLOCKS.includes(block) && next !== undefined && next.trim() !== '' && !/^\s*</.test(next))
      say(line + 1, `a line of Markdown straight after a line of HTML (<${block}>): leave a blank line between the two, or the Markdown is shown as it is written`)
  })
  return { faults, counted }
}

/** The check of several files: every fault, and what was counted in each file. */
export function check(root, files = FILES, tree = treeAt(root)) {
  const faults = []
  const counted = {}
  for (const path of files) {
    if (tree.kind(path) !== 'file') {
      faults.push(`${path} is not there`)
      continue
    }
    const found = checkFile(path, tree.text(path), tree)
    faults.push(...found.faults)
    counted[path] = found.counted
  }
  return { faults, counted }
}

/** Whether the script was started as a command: also by a path that has a link in it, which Node resolves for the script and not for the argument. */
function startedAsCommand() {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (process.argv[1] && startedAsCommand()) {
  const named = process.argv.slice(2)
  const root = named.length ? process.cwd() : join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const { faults, counted } = check(root, named.length ? named : FILES)
  for (const [path, found] of Object.entries(counted)) {
    const tags = Object.entries(found.tags).filter(([, times]) => times).map(([tag, times]) => `${times} <${tag}>`).join(', ')
    console.log(`${path}: ${found.lines} lines, ${found.headings} headings, ${found.links} links (${found.relative} of them to files and headings of the repository), ${found.pictures} pictures; HTML: ${tags || 'none'}`)
  }
  for (const fault of faults) console.error(fault)
  if (faults.length) {
    console.error(`${faults.length} ${faults.length === 1 ? 'fault' : 'faults'}`)
    process.exit(1)
  }
  console.log('no fault')
}
