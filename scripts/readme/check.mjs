#!/usr/bin/env node
// Holds the front README and the two pages it sends its readers to, docs/plates.md and docs/credits.md,
// to what GitHub is known to show of a Markdown file. GitHub draws these files with a renderer of its
// own, which nothing here can ask, so the three files keep to a short list of things, and this check
// fails on anything else:
//
//   - an HTML tag, or an attribute of one, that is not in the list below (TAGS). No `style`, no `class`,
//     no `id`, no script, no comment: what GitHub's renderer takes out of a page, it takes out silently;
//   - a picture that is no file of the repository, or that comes from another host;
//   - a picture with no `width`, or whose file is more than twice as wide as the width it is shown at.
//     A picture written the Markdown way (`![words](file)`) has no width, so every `![` is a fault,
//     also inside a link (a badge) and with its address in a list of references;
//   - what this check cannot read where it stands, because it reads a line at a time: a list of
//     references (`[name]: address`), a link or a picture whose words or whose address are on another
//     line, and a `<` that begins a tag which does not end on its line or is written in a way the list
//     does not know (a value with a `>` in it, an attribute twice);
//   - code that is written in another way than the plainest: a span is one backtick, words, one backtick,
//     on one line, and a block is a line of three backticks, its lines, a line of three backticks. What
//     is quoted as code is not read as markup, so a check that took for code what GitHub draws would pass
//     a picture written there; whatever else could be code is a fault, and is read as markup. In a block
//     of HTML nothing is code to GitHub, and a tag between backticks there is read as a tag;
//   - a relative link that leads to no file, or to no heading of the file it names. A heading's address
//     is made as GitHub makes it (`anchor`, as in test/count.test.mjs);
//   - an absolute link to a file of this repository, where a relative one does, also where the address
//     stands bare in the text or between `<` and `>`;
//   - a line of HTML with a line of Markdown straight after it: Markdown is read as Markdown again only
//     after a blank line, so the line after `<summary>…</summary>` has to be blank;
//   - a heading that stands twice in one file, because then its address is no longer its own. A heading
//     is a line that begins with `#`, a line with `=` or `-` under it, or an `<h1>`.
//
//   node scripts/readme/check.mjs            # the three files; says what it counted
//   node scripts/readme/check.mjs a.md b.md  # other files, from the folder it is started in
//
// It reads files of the repository and nothing else: no request is made. `npm run test:data` runs it
// (test/readme.test.mjs), on the files as they are and on copies with one fault each.
//
// What it does not do: it is no reader of Markdown as GitHub's is. It takes more for markup than GitHub
// does (a line indented as code, a bracket or a tag after a backslash, a line that begins with a tag of
// a few words), which is a fault too many. It is written to pass nothing that GitHub draws as a picture or
// a link without having read it; that was tried on the forms test/readme.test.mjs plants, against no reader
// of GitHub's own, so a form nobody thought of can still pass. It opens no link to another site, and
// it reads the width of a PNG only.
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
const OWN_FILE = /^https?:\/\/(?:www\.)?(?:github\.com\/navarog\/wingsearch\/(?:blob|tree|raw)\/|raw\.githubusercontent\.com\/navarog\/wingsearch\/|github\.com\/navarog\/wingsearch\/?(?:[?#]|$))/i

/** The fragment GitHub gives a heading: small letters, a hyphen for each space, nothing for what is neither a letter, a digit nor a hyphen. */
export const anchor = heading => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')

/** A heading that begins with `#`: at the line's start, at most three spaces in, or as an item of a list or in a quotation, where GitHub gives it an address all the same. */
const HEADING = /^(?: {0,3}|(?:[ \t]*(?:[-*+>]|\d+[.)]))+[ \t]*)#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/
/** A line of `=` or `-` makes a heading of the line of words above it; a list's item, a table's row, a quotation and a line of HTML are no such words. */
const UNDERLINE = /^ {0,3}(?:=+|-+)[ \t]*$/
const UNDERLINED = /^ {0,3}(?![#|>=<]|[-*+] |\d+[.)] |-+[ \t]*$)\S/

/**
 * The lines of a Markdown text, each with whether it is a line of a fenced block of code. A block opens with a
 * line of three or more backticks or tildes and ends with a line of as many of the same or more. `odd` is told
 * of a block that is written in another way than the plain one, three backticks at the line's start with at
 * most a word after them, and of one that does not end. Nothing may stand before the three backticks, no space
 * either: a block that is opened some spaces in, in an item of a list, ends for GitHub where the item ends.
 */
function fencesOf(text, odd = () => {}) {
  let open = null
  const lines = text.split('\n').map((line, index) => {
    if (open) {
      if (new RegExp(`^\\s*${open.mark[0]}{${open.mark.length},}[ \\t]*$`).test(line)) open = null
      return { line, code: true }
    }
    const [, indent, mark, after] = /^(\s*)(`{3,}|~{3,})(.*)$/.exec(line) ?? []
    if (!mark || (mark[0] === '`' && after.includes('`'))) return { line, code: false }
    if (indent.length > 0 || mark !== '```' || !/^[ \t]*[\w+-]*[ \t]*$/.test(after))
      odd(index + 1, `a block of code that is opened by "${line.trim().slice(0, 30)}": write three backticks at the line's start, with at most a word after them`)
    open = { mark, line: index + 1 }
    return { line, code: true }
  })
  if (open) odd(open.line, 'a block of code that does not end: every line after it is code to GitHub')
  return lines
}

/** A blank line, as Markdown has it: nothing, or spaces and tabs. A line of another white character is a line of text to it. */
const BLANK = /^[ \t]*$/

/** A whole tag on one line, and an address between `<` and `>`, which Markdown makes a link of. */
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s[^<>]*)?)\/?>/g
const POINTED = /<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*)>/g
const TAG_HERE = new RegExp(TAG.source, 'y')
/** Anything between `<` and `>` without a space in it: a tag without attributes, or an address, a letter's too, which Markdown makes a link of. */
const POINTED_HERE = /<[^\s<>]+>/y
/** The tag, or the address between `<` and `>`, that begins at a place of a line. */
function tagAt(line, at) {
  TAG_HERE.lastIndex = POINTED_HERE.lastIndex = at
  return (TAG_HERE.exec(line) ?? POINTED_HERE.exec(line))?.[0]
}

/**
 * A line with its code spans blanked. A span is one backtick, words without a backtick, one backtick; a tag
 * that begins before a backtick is a tag, as it is to Markdown. `odd` is told of every backtick that is written
 * in another way, and such a backtick blanks nothing: what a check takes for code and GitHub does not is not looked at.
 */
function withoutSpans(line, odd) {
  let out = ''
  for (let at = 0; at < line.length;) {
    const sign = line[at]
    if (sign === '\\') {
      if (line[at + 1] === '`') odd('a backtick after a backslash: write code between two single backticks, and no backtick elsewhere')
      out += line.slice(at, at + 2)
      at += 2
    } else if (sign === '<' && tagAt(line, at)) {
      const tag = tagAt(line, at)
      if (tag.includes('`')) odd(`a backtick inside a tag (${tag.slice(0, 40)}): write code between two single backticks, and no backtick elsewhere`)
      out += tag
      at += tag.length
    } else if (sign === '`') {
      const close = line.indexOf('`', at + 1)
      if (line[at + 1] === '`' || close < 0 || line[close + 1] === '`') {
        const run = /^`+/.exec(line.slice(at))[0].length
        odd(run > 1 || close < 0 ? `${run > 1 ? `${run} backticks in a row` : 'a backtick that opens code which does not end on its line'}: write code between two single backticks, on one line`
          : 'code that holds a backtick: write code between two single backticks, with no backtick in it')
        out += ' '.repeat(run)
        at += run
      } else {
        out += ' '.repeat(close + 1 - at)
        at = close + 1
      }
    } else {
      out += sign
      at++
    }
  }
  return out
}

/**
 * A Markdown text, line for line, with what is quoted as code blanked, so that it is not read as markup. In a
 * block of HTML nothing is code: GitHub reads the lines of such a block as they are written, up to the next
 * blank line, so a tag between backticks there is a tag. A block is taken to begin at every line that begins
 * with a tag, also as an item of a list or in a quotation, which is more than GitHub takes for one: so a tag is
 * read wherever it may be one. `odd` is told, with the line, of code that is written in a way this check does
 * not read as code.
 */
function withoutCode(text, odd) {
  let html = false
  let shown = false
  return fencesOf(text, odd).map(({ line, code }, index) => {
    if (code) {
      if (html && !shown) odd(index + 1, 'a block of code straight after a line of HTML: leave a blank line between the two, or GitHub reads the code as it reads the HTML')
      shown ||= html
      return shown ? line : ''
    }
    shown = false
    if (BLANK.test(line)) html = false
    else if (/^(?:\s|[-*+>]|\d+[.)])*<[a-zA-Z/!?]/.test(line)) html = true
    return html ? line : withoutSpans(line, words => odd(index + 1, words))
  })
}

/** The headings of a Markdown text, each with the address GitHub gives it: a second heading of the same words gets `-1` after it. */
export function headingsOf(text) {
  const seen = new Map()
  const headings = []
  const lines = fencesOf(text).map(({ line, code }) => code ? '' : line)
  lines.forEach((line, index) => {
    const words = HEADING.exec(line)?.[1] ?? /^\s*<h[1-6]\b[^>]*>(.*?)<\/h[1-6]>\s*$/i.exec(line)?.[1]
      ?? (UNDERLINE.test(lines[index + 1] ?? '') && UNDERLINED.test(line) ? line.trim() : undefined)
    if (words === undefined) return
    const plain = words.replace(/`/g, '').replace(/<[^>]+>/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    const base = anchor(plain)
    const times = seen.get(base) ?? 0
    seen.set(base, times + 1)
    headings.push({ line: index + 1, words: plain, anchor: times ? `${base}-${times}` : base, again: times > 0 })
  })
  return headings
}

/** After `](`, an address: between `<` and `>`, where it may hold spaces, or up to the first space, with round brackets in it in pairs; then a title. */
const ADDRESS = /\]\(\s*(?:<([^<>]*)>|((?:[^()\s]|\((?:[^()\s]|\([^()\s]*\))*\))*))(?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\)/g
/** An address that stands bare in the text, which GitHub makes a link of. */
const BARE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi

/** Where the square bracket opens that closes at `close`, in a line, or -1 where it opens on no place of the line. */
function opensAt(written, close) {
  let depth = 0
  for (let at = close - 1; at >= 0; at--) {
    if (written[at] === ']') depth++
    else if (written[at] === '[' && depth-- === 0) return at
  }
  return -1
}

/** An address with its `%xx` read, or as it is written where they cannot be read. */
function decoded(address) {
  try {
    return decodeURIComponent(address)
  } catch {
    return address
  }
}

/** The attributes of a tag as written: name and value, a bare name with the value `true`. */
const ATTRIBUTE = /([^\s"'=<>/]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
function attributesOf(written) {
  const found = []
  for (const [, name, , double, single, bare] of written.matchAll(ATTRIBUTE))
    found.push([name.toLowerCase(), double ?? single ?? bare ?? true, bare !== undefined])
  return found
}
/** The width of the first `<img>` of some lines, before a `<picture>` ends in them: the width a `<source>` of that picture is shown at. */
function widthOfPicture(lines) {
  for (const line of lines) {
    const img = /<img\b([^<>]*)>/i.exec(line)
    const end = line.search(/<\/picture\b/i)
    if (img && (end < 0 || img.index < end)) return attributesOf(img[1].replace(/\/$/, '')).find(([name]) => name === 'width')?.[1]
    if (end >= 0) return undefined
  }
  return undefined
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
  const lines = withoutCode(text, say)
  counted.lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  const folder = dirname(path) === '.' ? '' : dirname(path)
  /** A relative address as a path from the top of the repository; one that begins with a slash starts there. */
  const fromTop = address => normalize(address.startsWith('/') ? address.slice(1) : join(folder, address)).replace(/\/$/, '')

  // A carriage return that does not end its line with a line feed ends a line for GitHub and none for this check.
  text.split('\n').forEach((raw, index) => {
    if (raw.replace(/\r$/, '').includes('\r')) say(index + 1, 'a carriage return inside a line: GitHub begins a new line there, and this check reads on')
  })

  const headings = headingsOf(text)
  counted.headings = headings.length
  for (const heading of headings.filter(each => each.again))
    say(heading.line, `the heading "${heading.words}" stands a second time in this file, so its address is no longer its own`)

  /** The addresses that were read as a link's, each with its line, so that one that also stands bare in its line is not read twice. */
  const read = new Set()
  const own = (line, address) => say(line, `${address} is a file of this repository: write the link from this file (a relative link), so that it also leads there in a clone and on a branch`)
  /** A link's address: where it leads, or what is wrong with it. */
  const link = (line, address) => {
    counted.links++
    read.add(`${line} ${address}`)
    if (/^https?:\/\//i.test(address)) {
      if (OWN_FILE.test(address)) own(line, address)
      return
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(address)) return say(line, `${address} is neither a web address nor a file of the repository`)
    counted.relative++
    const [file, fragment] = address.split('#')
    const target = file ? fromTop(decoded(file)) : path
    if (target.startsWith('..')) return say(line, `the link ${address} leads out of the repository`)
    const kind = tree.kind(target)
    if (!kind) return say(line, `the link ${address} leads to ${target}, which is no file of the repository`)
    if (fragment === undefined || fragment === '') return
    if (kind !== 'file' || !target.endsWith('.md')) return say(line, `the link ${address} names a heading, and ${target} is no Markdown file`)
    const there = headingsOf(target === path ? text : tree.text(target)).map(heading => heading.anchor)
    if (!there.includes(decoded(fragment))) say(line, `the link ${address} names the heading #${fragment}, and ${target} has no heading with that address`)
  }
  /** A picture: a file of the repository, shown no narrower than half its own width. */
  const picture = (line, address, width) => {
    counted.pictures++
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(address) || /^data:/i.test(address)) return say(line, `the picture ${address.slice(0, 80)} is no file of this repository: every picture these files show is one`)
    const target = fromTop(decoded(address.split('#')[0]))
    if (target.startsWith('..') || tree.kind(target) !== 'file') return say(line, `the picture ${address} is no file of the repository`)
    if (width === undefined) return say(line, `the picture ${address} has no width: write it as <img src="…" alt="…" width="…">, so that it is shown at a size this check can hold`)
    if (!/^\d+$/.test(String(width))) return say(line, `the picture ${address} has the width "${width}", which is no number of pixels`)
    const wide = tree.width(target)
    if (wide === null) return say(line, `the picture ${address} is no PNG, and this check reads the width of a PNG only`)
    if (wide > SHARPEST * Number(width)) say(line, `the picture ${address} is ${wide} pixels wide and is shown ${width} wide: a file more than ${SHARPEST} times as wide as it is shown is bytes that nobody sees`)
  }

  lines.forEach((written, index) => {
    const line = index + 1
    // Markdown's own links and pictures: every `](address)`, with the bracket it closes. A picture written
    // that way has no width; inside a link, which is how a badge is written, it is a picture all the same.
    const closed = new Set()
    const pictures = new Set()
    for (const found of written.matchAll(ADDRESS)) {
      closed.add(found.index)
      const address = found[1] ?? found[2]
      const opens = opensAt(written, found.index)
      if (opens < 0) say(line, `a link or a picture whose words begin on another line (…](${address.slice(0, 60)})): write it on one line, so that this check reads which of the two it is`)
      else if (written[opens - 1] === '!') {
        pictures.add(opens)
        picture(line, address, undefined)
      } else link(line, address)
    }
    for (const found of written.matchAll(/!\[/g))
      if (!pictures.has(found.index + 1)) say(line, `a picture written as ![…] whose address this check cannot read where it stands (${written.slice(found.index, found.index + 40)}): write a picture as <img src="…" alt="…" width="…">, on one line`)
    for (const found of written.matchAll(/\]\(/g))
      if (!closed.has(found.index) && written[opensAt(written, found.index) - 1] !== '!')
        say(line, `a link whose address this check cannot read where it stands (${written.slice(found.index, found.index + 40)}): write the address straight after the bracket, on the same line, without a space in it`)
    if (/^(?:\s|[-*+>]|\d+[.)])*\[[^\]]+\]:/.test(written)) say(line, `a list of references (${written.trim().slice(0, 40)}): write the address of a link where the link stands, so that this check reads it there`)
    for (const found of written.matchAll(/\]:/g))
      if (opensAt(written, found.index) < 0) say(line, `a list of references whose name begins on another line (${written.trim().slice(0, 40)}): write the address of a link where the link stands, so that this check reads it there`)
    if (/<!--/.test(written)) say(line, 'an HTML comment: these files hold none')
    for (const found of written.matchAll(TAG)) {
      const [whole, closing, name, rest] = found
      const tag = name.toLowerCase()
      counted.tags[tag] = (counted.tags[tag] ?? 0) + (closing ? 0 : 1)
      if (!(tag in TAGS)) {
        say(line, `the tag <${tag}> is not one of the tags these files keep to (${Object.keys(TAGS).join(', ')})`)
        continue
      }
      if (closing) continue
      const attributes = attributesOf(rest.replace(/\/$/, ''))
      // What is left of a tag beside its attributes is a quote that does not close: a value that holds a ">" ends the tag for this check and not for a browser.
      if (rest.replace(ATTRIBUTE, '').replace(/[\s/]/g, '')) say(line, `a tag that this check cannot read to its end (${whole.slice(0, 60)}): write every value between two quotes, with no "<" and no ">" in it`)
      for (const [attribute, value, bare] of attributes) {
        if (bare) say(line, `<${tag}> has the value of ${attribute} without quotes: write every value between two quotes (${whole.slice(0, 80)})`)
        if (attributes.filter(([each]) => each === attribute).length > 1 && attributes.find(([each]) => each === attribute)[1] === value) say(line, `<${tag}> has the attribute ${attribute} twice: ${whole.slice(0, 80)}`)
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
        // A <source> is shown at the width of its picture's <img>, which stands after it, on its line or on a later one.
        const shown = widthOfPicture([written.slice(found.index + whole.length), ...lines.slice(index + 1)])
        if (typeof of('srcset') !== 'string') say(line, `a <source> without a file: ${whole.slice(0, 80)}`)
        else if (shown === undefined) say(line, `a <source> with no <img width="…"> after it in its <picture>: the picture is shown as wide as that <img> (${whole.slice(0, 80)})`)
        else for (const each of of('srcset').split(',')) picture(line, each.trim().split(/\s+/)[0], shown)
      }
    }
    // An address between `<` and `>` is a link, and so is one that stands bare in the text.
    for (const [, address] of written.matchAll(POINTED)) link(line, address)
    for (const [found] of written.matchAll(BARE)) {
      const address = found.replace(/[.,;:!?)\]]+$/, '')
      if (OWN_FILE.test(address.replace(/^www\./i, 'https://www.')) && !read.has(`${line} ${address}`)) own(line, address)
    }
    // What is left of a `<` that begins a tag is a tag this check did not read: one that ends on another line, or one written in a way it does not know.
    const blank = found => ' '.repeat(found.length)
    for (const found of written.replace(TAG, blank).replace(POINTED, blank).replace(ADDRESS, blank).matchAll(/<(?!!--)[a-zA-Z/!?][^\s<>]*/g))
      say(line, `${found[0].slice(0, 40)} begins a tag that this check cannot read: write a tag whole on one line, as <name attribute="value">, and a "<" that is no tag as &lt;`)
    // A block of HTML ends at a blank line, and what follows it before that is not read as Markdown.
    const block = /^\s*<\/?([a-zA-Z][a-zA-Z0-9]*)\b/.exec(written)?.[1]?.toLowerCase()
    const next = lines[index + 1]
    if (block && BLOCKS.includes(block) && next !== undefined && !BLANK.test(next) && !/^\s*</.test(next))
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
