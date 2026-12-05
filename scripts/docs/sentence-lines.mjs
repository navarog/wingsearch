#!/usr/bin/env node
// Puts CLAUDE.md and e2e/README.md into lines that two pull requests can change at once.
//
// Git merges by lines. A paragraph written as one long line is one line to git, so two pull
// requests that each add a sentence to it cannot be merged one after the other without a
// conflict. This script rewrites the two files so that unrelated changes fall on different lines:
//
//   - every sentence of a paragraph or of a list item begins a line of its own;
//   - a sentence longer than LONG characters is broken after every comma, semicolon and colon
//     that stands outside brackets and quotation marks, and a part that is still longer than LONG
//     is broken the same way inside its brackets, and so on inwards;
//   - the lines after the first are indented as far as the text of their list item, so they stay
//     in it.
//
// A line break inside a paragraph is a space to Markdown, so the page reads as before. Nothing
// else is touched: no word, no code span, no link, and headings, fenced blocks, tables, quotes and
// HTML are left exactly as they are. A line is only ever broken at a space that follows
// punctuation, never inside a code span or a link, and lines are never joined across a blank
// line. The same text always gives the same lines, and running the script on its own output
// changes nothing.
//
//   npm run docs:lines                                    # rewrite the two files
//   node scripts/docs/sentence-lines.mjs --check          # change nothing; exit 1 and name the first line that would change
//   node scripts/docs/sentence-lines.mjs [--check] a.md   # the same for other files
//
// test/docs-lines.test.mjs holds the two files to this form in `npm run test:data`.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** The files kept in this form, from the top of the repository. */
export const FILES = ['CLAUDE.md', 'e2e/README.md']

/** A sentence, or a part of one, longer than this many characters is broken into its parts. */
export const LONG = 200

/** What to run when a file is not in this form. */
export const COMMAND = 'npm run docs:lines'

// ---- Which lines are paragraphs ----

const ITEM = /^( *)([-+*]|(\d{1,9})([.)]))( +)(?=\S)/
const MARKERS = /^(?:(?:[-+*]|\d{1,9}[.)]) +)+/
const RULE = /^[-=*_|: ]+$/
const HEADING = /^#{1,6}( |$)/

// Whether a line with this text, indentation aside, can begin something other than the next line
// of a paragraph: a list item, a heading, a quote, a fenced block, a table, HTML, a link
// definition, a rule or the underline of a heading. Deliberately wider than Markdown's own rules
// (an ordered item that does not begin with 1 cannot interrupt a paragraph, for one): the reader
// below ends a paragraph at such a line and the writer never begins a line with one, so the two
// cannot disagree, and a line the reader is unsure of is left where it is.
function opensBlock(text) {
  return /^([-+*]|\d{1,9}[.)])( |$)/.test(text)
    || HEADING.test(text)
    || /^[>|<]/.test(text)
    || /^(`{3,}|~{3,})/.test(text)
    || /^\[[^\]]*\]:/.test(text)
    || RULE.test(text)
}

// The marks a fenced block opens with, if this text opens one: three or more backticks or
// tildes, and behind backticks no further backtick on the line.
function fenceOf(text) {
  const [, marks, rest] = /^(`{3,}|~{3,})(.*)$/.exec(text) ?? []
  return marks && !(marks[0] === '`' && rest.includes('`')) ? marks : null
}

// HTML that a blank line does not end, and what does end it (CommonMark 4.6, kinds 1 to 5).
const HTML_SPANS = [
  [/^<(pre|script|style|textarea)([ >]|$)/i, /<\/(pre|script|style|textarea)>/i],
  [/^<!--/, /-->/],
  [/^<\?/, /\?>/],
  [/^<![A-Za-z]/, />/],
  [/^<!\[CDATA\[/, /\]\]>/],
]
// What ends the HTML that this text opens, if it is of those kinds and does not end on its own line.
const htmlSpan = text => HTML_SPANS.find(([opens, ends]) => opens.test(text) && !ends.test(text))?.[1] ?? null

// Two spaces or a backslash at the end of a line are a line break the page shows.
const hardBreak = line => / {2,}$/.test(line) || /\\$/.test(line)

// Reads the text line by line and writes it out again: paragraphs in their sentences, everything
// else as it is. Where it cannot tell what a line begins, it stops reading: that line and all
// after it are written as they are, and `stopped` is the line's number.
//
// What it must never get wrong is where a fenced block or HTML begins and ends, because the text
// inside is not prose: taking a block's last line for the first line of the next would lay out
// the code between them as sentences. Both depend on which list item a line is in, which is not
// always certain here (the reader takes more lines for the start of an item than Markdown does,
// and does not look inside quotes and tables). So it keeps count of what it is sure of: a fence
// or a comment is read as one only when every reading of the lines before agrees that it is one,
// as not one only when every reading agrees on that, and otherwise the reader stops.
function layOut(text) {
  // A file with other line endings is not ours to lay out.
  if (text.includes('\r')) return { text, stopped: 1 }
  const out = []
  let para = null          // the paragraph being read: { first, rest, texts, raw, asIs }
  let fence = null         // inside a fenced block: { closes, least, most }
  let html = null          // inside HTML that a blank line does not end: { ends, least, most }
  let asIs = null          // inside something that is copied as it is, up to the next blank line: 'block', 'html' or 'tab'
  let unsure = false       // list items may have begun inside something that was copied as it is
  let blankBefore = true
  let stopped = null
  const items = []         // the open list items: { offset: how far the text is indented, indent: how far the marker is, kind, doubt }

  const flush = () => {
    if (!para) return
    if (para.asIs) out.push(...para.raw)
    else {
      const parts = inParts(para.texts.join(' '))
      out.push(para.first + parts[0], ...parts.slice(1).map(part => para.rest + part))
    }
    para = null
  }
  const copy = line => { flush(); out.push(line) }

  const read = (line, number) => {
    const words = line.trimStart()
    const indent = line.length - words.length
    const stop = () => { copy(line); stopped = number }

    if (fence) {
      if (words !== '' && indent < fence.least) fence = null   // its list item has ended, and the block with it
      else if (words !== '' && indent < fence.most) return stop()
      else if (fence.closes.test(words) && indent <= fence.least + 3) return void (out.push(line), fence = null)
      else if (fence.closes.test(words) && indent <= fence.most + 3) return stop()
      else return void out.push(line)
    }
    if (html) {
      if (words !== '' && indent < html.least) html = null
      else if (words !== '' && indent < html.most) return stop()
      else {
        out.push(line)
        if (html.ends.test(line)) { html = null; asIs = 'block' }
        return
      }
    }
    if (words === '') {
      copy(line)
      asIs = null
      return
    }
    // A line at the margin after a blank line is inside no list item.
    if (blankBefore && indent === 0) unsure = false
    const next = para && !asIs && !line.includes('\t') && !opensBlock(words)
    // A line that is not the next line of a paragraph closes every list item it is not inside.
    let sibling = null
    if (!next) while (items.length && items.at(-1).offset > indent) {
      const closed = items.pop()
      if (closed.indent === indent) sibling ??= closed
    }
    // How much further the line is indented than the text of the list item it is in:
    // going by every item the reader has open, and going only by those it is sure of.
    const far = indent - (items.at(-1)?.offset ?? 0)
    const farSure = indent - (items.findLast(item => !item.doubt)?.offset ?? 0)
    const inner = words.replace(MARKERS, '')

    if (line.includes('\t')) {
      // With a tab nobody can say how far a line is indented: it and its paragraph stay as they are.
      if (fenceOf(inner) || htmlSpan(inner)) return stop()
      if (para) para.asIs = true
      copy(line)
      asIs = 'tab'
      unsure = true
    } else if (fenceOf(words) || htmlSpan(words)) {
      // Four spaces further in than the text around it, this is code or a line of a paragraph.
      if (asIs === 'html' || asIs === 'tab') return stop()
      if (farSure >= 4 && (far < 4 || unsure)) return stop()
      copy(line)
      if (farSure >= 4) return
      asIs = null
      // Its list item's text is indented this far at least, and at most.
      const within = { least: indent - farSure, most: unsure ? indent : indent - far }
      const marks = fenceOf(words)
      if (marks) fence = { closes: new RegExp(`^${marks[0]}{${marks.length},} *$`), ...within }
      else html = { ends: htmlSpan(words), ...within }
    } else if (words.startsWith('<')) {
      // HTML that ends at the next blank line, or a paragraph that begins with a tag.
      copy(line)
      asIs = 'html'
      unsure = true
    } else if (asIs) {
      // A fenced block or a comment behind a list marker, in something the reader does not look inside.
      if (fenceOf(inner) || htmlSpan(inner)) return stop()
      out.push(line)
      unsure = true
    } else if (!para && farSure >= 4) {
      // Four more spaces than the text around it, and no paragraph to continue: a code block.
      out.push(line)
    } else if (RULE.test(words)) {
      // A row of dashes under a paragraph makes it a heading or the head of a table.
      if (para) para.asIs = true
      copy(line)
      asIs = 'block'
      unsure = true
    } else if (ITEM.test(line)) {
      flush()
      const [, , marker, start, delimiter, gap] = ITEM.exec(line)
      const kind = delimiter ?? marker
      // Markdown may read this line as the next line of the paragraph before it, and not as an
      // item: when it is indented like code, or numbered other than 1 with no item before it.
      const doubt = farSure >= 4 || (start !== undefined && Number(start) !== 1 && !blankBefore && sibling?.kind !== kind)
      const code = gap.length > 4
      const offset = indent + marker.length + (code ? 1 : gap.length)
      items.push({ offset, indent, kind, doubt })
      const content = line.slice(indent + marker.length + gap.length)
      if (code) {
        out.push(line)
        asIs = 'block'
      } else if (fenceOf(content) && !doubt) {
        out.push(line)
        fence = { closes: new RegExp(`^${content[0]}{${fenceOf(content).length},} *$`), least: offset, most: offset }
      } else if (fenceOf(inner) || htmlSpan(inner)) return stop()
      else if (opensBlock(content)) {
        out.push(line)
        asIs = content.startsWith('<') ? 'html' : 'block'
        unsure = true
      } else para = { first: line.slice(0, offset), rest: ' '.repeat(offset), texts: [content.trimEnd()], raw: [line], asIs: hardBreak(line) }
    } else if (opensBlock(words)) {
      // A heading, a quote, a row of a table, a link definition, an item with nothing in it.
      copy(line)
      if (!HEADING.test(words)) { asIs = 'block'; unsure = true }
    } else if (para) {
      para.texts.push(words.trimEnd())
      para.raw.push(line)
      if (hardBreak(line)) para.asIs = true
    } else {
      const margin = line.slice(0, indent)
      para = { first: margin, rest: margin, texts: [words.trimEnd()], raw: [line], asIs: hardBreak(line) }
    }
  }

  text.split('\n').forEach((line, i) => {
    if (stopped) out.push(line)
    else read(line, i + 1)
    blankBefore = line.trim() === ''
  })
  flush()
  return { text: out.join('\n'), stopped }
}

/** The text in its lines: one sentence a line, a long sentence one part a line. */
export const sentenceLines = text => layOut(text).text

/** The number of the line from which the text was left as it is, because the script could not tell what the line begins. Null if it read all of it. */
export const unreadFrom = text => layOut(text).stopped

// ---- Where a paragraph is broken ----

// Words whose full stop ends no sentence even before a capital letter, a number or a code span.
// (Before a small letter no full stop ends a sentence, so most abbreviations need no entry.)
const ABBREVIATIONS = new Set(['cf', 'vs', 'viz', 'approx', 'ca', 'al'])
const CLOSERS = new Set([')', ']', '"', '\'', '”', '’', '*', '_'])

/** A paragraph's text, given on one line, as the lines it is written in. */
export function inParts(text) {
  const whole = wholes(text)
  const parts = []
  let from = 0
  for (const end of [...sentenceEnds(text, whole), text.length]) {
    parts.push(...partsOf(text, whole, from, end))
    from = end
  }
  const lines = parts.map(part => part.trim()).filter(Boolean)
  // A line that would begin like a list item, a heading or the like stays on the line before it.
  for (let i = 1; i < lines.length; i++) {
    if (opensBlock(lines[i])) lines.splice(--i, 2, `${lines[i]} ${lines[i + 1]}`)
  }
  return lines.length ? lines : ['']
}

// For every character, whether it is inside something that is one thing and is never broken:
// a code span, a link with its address, an address or a tag in angle brackets.
function wholes(text) {
  const whole = new Uint8Array(text.length)
  for (let i = 0; i < text.length;) {
    const end = text[i] === '\\' ? -1
      : text[i] === '`' ? codeSpanEnd(text, i)
      : text[i] === '[' ? linkEnd(text, i)
      : text[i] === '<' ? i + (/^<[^\s<>]+>/.exec(text.slice(i))?.[0].length ?? 0)
      : -1
    if (end > i) {
      whole.fill(1, i, end)
      i = end
    } else i += text[i] === '\\' ? 2 : text[i] === '`' ? ticks(text, i) : 1
  }
  return whole
}

// How many backticks stand together at `at`.
function ticks(text, at) {
  let run = 0
  while (text[at + run] === '`') run++
  return run
}

// Where the code span that opens at `at` ends: after the next run of as many backticks as
// opened it. -1 if there is none, and the backticks are then only backticks.
function codeSpanEnd(text, at) {
  const opened = ticks(text, at)
  for (let i = at + opened; i < text.length; i++) {
    if (text[i] !== '`') continue
    const run = ticks(text, i)
    if (run === opened) return i + run
    i += run - 1
  }
  return -1
}

// Where the link that opens with the bracket at `at` ends: after its `](address)` or `][name]`,
// or after the closing bracket when neither follows. -1 if the bracket is never closed.
function linkEnd(text, at) {
  const close = closing(text, at, '[', ']')
  if (close < 0) return -1
  const end = text[close + 1] === '(' ? closing(text, close + 1, '(', ')')
    : text[close + 1] === '[' ? closing(text, close + 1, '[', ']')
    : -1
  return (end < 0 ? close : end) + 1
}

// The place of the bracket that closes the one at `at`, with code spans and escapes stepped over.
function closing(text, at, open, close) {
  let depth = 0
  for (let i = at; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === '`') i = (codeSpanEnd(text, i) > 0 ? codeSpanEnd(text, i) : i + ticks(text, i)) - 1
    else if (text[i] === open) depth++
    else if (text[i] === close && --depth === 0) return i
  }
  return -1
}

// The places where the next sentence begins: after a full stop, a question mark or an
// exclamation mark, with whatever closes behind it (a bracket, a quotation mark, the stars of
// bold type), where a space follows and what comes then is not a small letter.
function sentenceEnds(text, whole) {
  const ends = []
  for (let i = 0; i < text.length; i++) {
    if (whole[i] || !'.!?'.includes(text[i])) continue
    let after = i + 1
    while (CLOSERS.has(text[after]) && !whole[after]) after++
    if (text[after] !== ' ') continue
    while (text[after] === ' ') after++
    if (after >= text.length || /\p{Ll}/u.test(text[after])) continue
    if (text[i] === '.' && !endsSentence(text, whole, i, text[after])) continue
    ends.push(after)
  }
  return ends
}

// Whether the full stop at `at` can end a sentence: not one of an ellipsis, and not the stop of
// an abbreviation. Those are letters with stops between them (e.g., i.e.), a capital letter
// alone (the initial of a name), a small letter or "No." before a number (p. 4, No. 1; but
// "30 s." ends a sentence), and the ones listed above.
function endsSentence(text, whole, at, next) {
  if (text[at - 1] === '.' || text[at + 1] === '.') return false
  let start = at
  while (start > 0 && text[start - 1] !== ' ' && !whole[start - 1]) start--
  const word = text.slice(start, at).replace(/^[("'“‘*_[]+/, '')
  if (/^(\p{L}\.)+\p{L}$/u.test(word) || /^\p{Lu}$/u.test(word)) return false
  if (/^(\p{Ll}|Nos?)$/u.test(word) && /\d/.test(next)) return false
  return !ABBREVIATIONS.has(word)
}

// The sentence from `from` to `to` as the parts it is written in: itself if it is not long,
// else its parts between the commas, semicolons and colons that stand outside every bracket,
// and each part that is still long between those one bracket further in.
function partsOf(text, whole, from, to) {
  const depth = depths(text, whole, from, to)
  const breaks = []
  for (let i = from; i < to; i++) {
    if (whole[i] || !',;:'.includes(text[i])) continue
    let after = i + 1
    while ((text[after] === '*' || text[after] === '_') && !whole[after]) after++
    if (text[after] !== ' ') continue
    while (text[after] === ' ') after++
    if (after < to) breaks.push({ at: after, depth: depth[i - from] })
  }
  const deepest = Math.max(0, ...breaks.map(b => b.depth))
  const split = (start, end, level) => {
    if (level > deepest || text.slice(start, end).trim().length <= LONG) return [text.slice(start, end)]
    const cuts = breaks.filter(b => b.depth === level && b.at > start && b.at < end).map(b => b.at)
    return [start, ...cuts].flatMap((cut, i) => split(cut, cuts[i] ?? end, level + 1))
  }
  return split(from, to, 0)
}

// For every character of the sentence, how many brackets and quotation marks are open around it.
function depths(text, whole, from, to) {
  const depth = new Uint8Array(to - from)
  const open = []
  for (let i = from; i < to; i++) {
    const c = whole[i] ? '' : text[i]
    if (c === '(' || c === '“') open.push(c)
    else if (c === ')' && open.includes('(')) open.length = open.lastIndexOf('(')
    else if (c === '”' && open.includes('“')) open.length = open.lastIndexOf('“')
    else if (c === '"' && open.at(-1) === '"') open.pop()
    else if (c === '"') open.push(c)
    depth[i - from] = open.length
  }
  return depth
}

// ---- Saying what would change ----

/** Null if the text is in its lines already, else the first line that is not, and what would stand there. */
export function firstChange(text) {
  const now = text.split('\n')
  const then = sentenceLines(text).split('\n')
  const at = now.findIndex((line, i) => line !== then[i])
  if (at < 0 && now.length === then.length) return null
  const line = at < 0 ? now.length : at
  return { line: line + 1, now: now[line] ?? '', then: then[line] ?? '' }
}

/** What a person is told when a file is not in its lines. */
export function complaint(name, change) {
  // Both lines from a little before the place where they part, so that the place is in view.
  let same = 0
  while (same < change.now.length && change.now[same] === change.then[same]) same++
  const from = Math.max(0, same - 60)
  const shown = line => `    ${from ? '…' : ''}${line.slice(from, from + 110)}${line.length > from + 110 ? '…' : ''}`
  return `${name} is not written one sentence a line, from line ${change.line} on. That line reads\n`
    + `${shown(change.now)}\nand would read\n${shown(change.then)}\n`
    + `Run \`${COMMAND}\`: it rewrites the lines of ${FILES.join(' and ')} and changes no word.`
}

/** What a person is told when the script stopped reading a file. */
export function unreadComplaint(name, line) {
  return `${name} line ${line}: the script cannot tell what this line begins, and has left it and everything after it as it is. `
    + 'It reads a fenced block or an HTML comment only where it is sure which list item the line is in: '
    + 'begin it at the margin or at the text of its list item, after a blank line, and not inside a quote or behind two list markers.'
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const named = args.filter(arg => arg !== '--check')
  const files = named.length ? named.map(file => [file, file]) : FILES.map(file => [file, join(root, file)])
  let failed = false
  for (const [name, file] of files) {
    const text = readFileSync(file, 'utf8')
    const change = firstChange(text)
    const unread = unreadFrom(text)
    if (!change) console.log(`${name}: one sentence a line already`)
    else if (check) console.error(complaint(name, change))
    else {
      writeFileSync(file, sentenceLines(text))
      console.log(`${name}: rewritten, from line ${change.line} on`)
    }
    if (unread) console.error(unreadComplaint(name, unread))
    if (unread || (change && check)) failed = true
  }
  if (failed) process.exit(1)
}
