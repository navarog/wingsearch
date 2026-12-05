#!/usr/bin/env node
// Bird art sent by players: the mechanical part of the review, and the way into the pack.
//
//   node scripts/bird-art/bird-art.mjs check <picture> --issue-body <file> [--card <id>] [--title <text>]
//   node scripts/bird-art/bird-art.mjs import <picture> --issue <n> --issue-body <file> [--date YYYY-MM-DD]
//                                             [--card <id>] [--title <text>] [--swap] [--accept 2,4,5]
//   node scripts/bird-art/bird-art.mjs preview <picture> --card <id> [--build dist/wingsearch] [--out <file.png>]
//   node scripts/bird-art/bird-art.mjs remove <id>
//   node scripts/bird-art/bird-art.mjs rename <id> [--name <text>] [--link <address> | --no-link]
//
// Every command works on local files and asks no server for anything. README.md beside this file
// says what each row of the review means and what the script cannot see.
//
// It ends with 0 when it did what was asked, with 1 when a row of the review failed (nothing is
// written then), and with 2 when it refuses: a sentence says why.

import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { clearZone } from './card-window.mjs'
import { LABELS, Refusal, checkDate, checkLink, checkName, describeCard, findCard, loadCards, parseIssueBody, show, uploads } from './form.mjs'
import {
  COMPARE, NEAR, SAME, STORED, background, distance, drawn, fitToCard, frame, inspect, mirrored, readPicture, sizeAndShape,
  takeOutBackground, thumbnail, underPrint,
} from './picture.mjs'
import { PACK_DIR, RECORD_FILE, addPicture, changeCredit, checkPack, readRecords, removePicture, requireSoundPack } from './pack.mjs'
import { PICTURE_PARTS, webpInfo } from './webp.mjs'

const USAGE = `  node scripts/bird-art/bird-art.mjs check <picture> --issue-body <file> [--card <id>] [--title <text>]
  node scripts/bird-art/bird-art.mjs import <picture> --issue <n> --issue-body <file> [--date YYYY-MM-DD]
                                            [--card <id>] [--title <text>] [--swap] [--accept 2,4,5]
  node scripts/bird-art/bird-art.mjs preview <picture> --card <id> [--build dist/wingsearch] [--out <file.png>]
  node scripts/bird-art/bird-art.mjs remove <id>
  node scripts/bird-art/bird-art.mjs rename <id> [--name <text>] [--link <address> | --no-link]`

/** More of the drawing than this under the card's print fails row 2; less is for the eye. */
export const HIDDEN_MOST = 0.03

/** The rows of the review the script makes, by their numbers in the review of a submission (README.md). */
const ROWS = {
  1: 'The file',
  2: 'Clear of the card\'s print',
  3: 'Background',
  4: 'Not sent before',
  5: 'Marks in the file',
  10: 'Licence and statements',
}

/** The rows a look by the maintainer may overrule on import. The others are not a matter of the eye. */
const MAY_ACCEPT = [2, 4, 5]

const percent = value => `${(100 * value).toFixed(value > 0 && value < 0.0995 ? 1 : 0)}%`
const number = value => value.toLocaleString('en-US')

/** Every picture the site has, by pack: the cards' own and the packs', the community's among them. */
function sitePictures(root) {
  const cards = join(root, 'src', 'assets', 'cards')
  return readdirSync(cards).filter(name => name === 'birds' || name.startsWith('birds-')).sort().flatMap(pack =>
    readdirSync(join(cards, pack)).filter(name => name.endsWith('.webp')).sort((a, b) => parseInt(a) - parseInt(b))
      .map(name => ({ pack, name, path: join(cards, pack, name) })))
}

/** The sent file as pixels. A file that has the first bytes of a picture and is not one is refused. */
async function decodeSent(codec, bytes, file) {
  try {
    return await codec.decode(bytes, file.type)
  } catch (error) {
    if (error.code !== 'UNDECODABLE') throw error
    throw new Refusal(`The file begins as a ${file.kind} and cannot be decoded as one: it is broken or cut short.`)
  }
}

/**
 * Rows 1 to 5 for one picture and one card, and the picture as the pack would store it. `bytes`
 * is the sent file and `file` what its header says (inspect), both read before the browser was
 * opened. `replacing` is the id of a card whose own community picture is not compared with (a swap).
 */
async function examine(codec, root, { bytes, file }, card, { replacing } = {}) {
  const decoded = await decodeSent(codec, bytes, file)
  const { natural } = decoded
  const sides = [natural.width, natural.height].sort().join()
  if (sides !== [file.width, file.height].sort().join()) {
    throw new Refusal(`The file's header says ${file.width} x ${file.height} pixels and the picture decodes to ${natural.width} x ${natural.height}.`)
  }
  const rows = {}

  const wrongSize = sizeAndShape(natural.width, natural.height)
  rows[1] = {
    verdict: wrongSize.length ? 'fail' : 'pass',
    text: `${file.kind}, ${natural.width} x ${natural.height} pixels, ${number(file.bytes)} bytes` + (wrongSize.length ? `: ${wrongSize.join('; ')}` : ''),
  }

  // Row 3 before row 2: what is drawn is only known once the background is.
  const ground = background(decoded)
  let image = decoded
  const changes = []
  if (ground.kind === 'transparent') rows[3] = { verdict: 'pass', text: 'transparent; kept as sent' }
  else if (ground.kind === 'mixed') {
    rows[3] = { verdict: 'eye', text: `${ground.clear} of the 4 corners are clear and the others are not: the file has transparency of its own; kept as sent` }
  } else if (ground.kind === 'plain') {
    const taken = takeOutBackground(decoded, ground.colour)
    image = taken.image
    changes.push('background taken out')
    rows[3] = {
      verdict: 'eye',
      text: `one plain colour (${ground.colour.join(', ')}); taken out, ${percent(taken.removed / (image.width * image.height))} of the picture: look at the result`,
    }
  } else {
    rows[3] = {
      verdict: 'fail',
      text: `the corners differ by ${ground.spread} levels of 255: not one plain colour (a gradient, a scan of paper, a scene); `
        + 'it cannot be taken out, and the card would show it as a box: ask for a transparent file',
    }
  }
  const mark = drawn(image)
  if (rows[3].verdict !== 'fail') {
    const notes = []
    if (mark.count === 0) rows[3] = { verdict: 'fail', text: rows[3].text + '; nothing is left: the picture is all background' }
    if (mark.edge > 0) notes.push(`${number(mark.edge)} drawn pixels lie on the picture's edge (a frame, a background that is not plain, or a drawing that runs out of the picture)`)
    if (mark.share > 0.5) notes.push(`${percent(mark.share)} of the picture is drawn: more a scene than a bird on a clear ground`)
    if (notes.length) rows[3] = { verdict: rows[3].verdict === 'pass' ? 'eye' : rows[3].verdict, text: `${rows[3].text}; ${notes.join('; ')}` }
  }

  if (wrongSize.some(problem => !problem.startsWith('it is smaller'))) {
    rows[2] = { verdict: 'eye', text: 'not measured: the picture does not have the card\'s shape (row 1)' }
  } else if (rows[3].verdict === 'fail') {
    rows[2] = { verdict: 'eye', text: 'not measured: the drawing cannot be told from its background (row 3)' }
  } else {
    const fitted = frame(image)
    const across = x => percent((x + fitted.left) / fitted.width)
    const down = y => percent((y + fitted.top) / fitted.height)
    const zone = clearZone(card.kind)
    const under = underPrint(image, card.kind, { paintedPower: card.paintedPower })
    const hidden = under.hidden.reduce((sum, box) => sum + box.share, 0) + under.cut
    const parts = [
      ...under.hidden.filter(box => box.share > 0).map(box => `${percent(box.share)} of it is under ${box.what}`),
      ...(under.cut > 0 ? [`${percent(under.cut)} of it is cut off by the card's edge`] : []),
      ...under.marks.filter(box => box.share > 0).map(box => `${percent(box.share)} of it lies where ${box.what} is printed`),
    ]
    rows[2] = {
      verdict: hidden > HIDDEN_MOST ? 'fail' : parts.length ? 'eye' : 'pass',
      text: `the drawing lies ${across(mark.box.left)} to ${across(mark.box.right)} across and ${down(mark.box.top)} to ${down(mark.box.bottom)} down; `
        + `on ${card.kind === 'Bird' ? 'a bird card' : 'a hummingbird card'} the name row ends at ${percent(zone.top)}`
        + (zone.bottom < 1 ? ` and ${card.kind === 'Bird' ? 'the power begins' : 'the card\'s lower edge cuts the picture'} at ${percent(zone.bottom)}` : '')
        + (parts.length ? `; ${parts.join(', ')}` : '; nothing of it is under the card\'s print'),
    }
  }

  // Row 4: the same picture again, among every picture the site has.
  const mine = thumbnail(decoded)
  const flipped = mirrored(mine)
  let closest = null
  let compared = 0
  const others = sitePictures(root).filter(picture => !(picture.pack === 'birds-community' && picture.name === `${replacing}.webp`))
  for (let from = 0; from < others.length; from += 100) {
    const batch = others.slice(from, from + 100)
    const decodedBatch = await codec.decodeAll(batch.map(picture => readFileSync(picture.path)), 'image/webp', COMPARE)
    decodedBatch.forEach((picture, index) => {
      const other = thumbnail(picture)
      const [straight, turned] = [distance(mine, other), distance(flipped, other)]
      compared++
      if (!closest || Math.min(straight, turned) < closest.distance) {
        closest = { ...batch[index], distance: Math.min(straight, turned), turned: turned < straight }
      }
    })
  }
  if (!closest) rows[4] = { verdict: 'pass', text: 'the site has no picture to compare with' }
  else {
    const label = `${closest.pack}/${closest.name}` + (closest.turned ? ', flipped left to right' : '')
    const whose = closest.pack === 'birds-community' ? 'an earlier submission' : 'one of the site\'s own pictures'
    const measure = `${closest.distance.toFixed(1)} apart, where the same picture is under ${SAME} and a different one over ${NEAR}`
    rows[4] = closest.distance < SAME
      ? { verdict: 'fail', text: `it is ${whose} again: ${label} (${measure})` }
      : closest.distance < NEAR
        ? { verdict: 'eye', text: `it is close to ${whose}, ${label} (${measure}): look at the two side by side` }
        : { verdict: 'pass', text: `compared with ${number(compared)} ${compared === 1 ? 'picture' : 'pictures'}; the closest is ${label} (${measure})` }
  }

  const carried = file.carries.length ? `the file carries ${file.carries.join(', ')}` : 'the file carries nothing but the picture'
  const editors = file.editors.length ? `; it names ${file.editors.join(', ')}` : ''
  // A file whose packed text was not all unpacked has not been read through: that is for the eye, not a pass.
  rows[5] = file.aiMarks.length
    ? { verdict: 'fail', text: `the file names ${file.aiMarks.join(' and ')}: ask how the picture was made (${carried})` }
    : file.unread
      ? { verdict: 'eye', text: `no mark of an AI tool in what was read, and not all of the file's text was read; ${carried}${editors}` }
      : { verdict: 'pass', text: `no mark of an AI tool, which proves nothing; ${carried}${editors}` }

  if (!wrongSize.length) changes.push('resized')
  changes.push('WebP')
  return { rows, image, changes: changes.join(', ') }
}

/** After a command has written: the pack must hold together still. If it does not, the script is at fault, and says what it left. */
function stillSound(root, written) {
  const problems = checkPack(root)
  if (problems.length) throw new Error(`${written}, and the pack does not hold together now:\n  ${problems.join('\n  ')}`)
}

/** Row 10, and what of the form goes into the record. Refuses what cannot be taken at all. */
function readForm(root, options) {
  if (!options['issue-body']) throw new Refusal('Say where the issue\'s text is: --issue-body <file>.')
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(options['issue-body']))
  } catch (error) {
    throw new Refusal(`The issue's text cannot be read as UTF-8 text (${error.code || error.message}).`)
  }
  const answers = parseIssueBody(text)
  const given = options.card === undefined ? undefined : cardId(options.card)
  const { card, byName } = findCard(loadCards(root), answers.bird, { given, written: answers.card, title: options.title })
  const name = checkName(answers.name)
  const link = answers.link ? checkLink(answers.link) : null
  // What the issue's text says of the picture and of how it was made. Both are a stranger's
  // free text: an address is printed only when it is one of GitHub's for an uploaded file.
  const pictures = answers.pictures.length === 1 ? `picture in the issue ${show(answers.pictures[0], 200)}`
    : answers.pictures.length ? `${answers.pictures.length} files uploaded under "${LABELS.picture}"` : `no file uploaded under "${LABELS.picture}"`
  const more = uploads(answers.how).length
  const how = answers.how
    ? `notes on how it was made (${[...answers.how].length} characters` + (more ? `, ${more} ${more === 1 ? 'file' : 'files'} uploaded with them)` : ')')
    : 'no notes on how it was made'
  const notes = [
    ...name.notes.map(note => `the name holds ${note}`),
    ...(link ? link.notes.map(note => `the link: ${note}`) : []),
    ...(byName ? [] : [`the form's bird, ${show(answers.bird)}, is not a name the site knows; the card is the one given with --card`]),
    ...(answers.card !== undefined && answers.card !== card.id
      ? [`the form's card number is ${answers.card}; the card is the one given with --card`] : []),
    ...(answers.cardNotRead !== undefined ? [`the form's card number, ${show(answers.cardNotRead)}, is not a number and was not used`] : []),
    ...(answers.pictures.length === 1 ? [] : ['the form asks for one picture: see which file the issue means']),
  ]
  const row = {
    verdict: notes.length ? 'eye' : 'pass',
    text: `${answers.licence}; ${answers.ticked} boxes ticked; name ${show(name.name)} (${name.length} characters); `
      + (link ? `link ${show(link.href, 200)}` : 'no link') + `; ${pictures}; ${how}` + (notes.length ? `; ${notes.join('; ')}` : ''),
  }
  return { card, row, record: { name: name.name, ...(link ? { link: link.href } : {}), licence: answers.licence } }
}

function cardId(text) {
  if (!/^[1-9]\d{0,5}$/.test(String(text))) throw new Refusal(`A card id is a whole number: ${show(String(text))}.`)
  return Number(text)
}

function report(out, title, rows) {
  const verdicts = { pass: 'pass', fail: 'FAIL', eye: 'for the eye' }
  out(title)
  out('')
  for (const [row, label] of Object.entries(ROWS)) {
    if (rows[row]) out(`${row.padStart(2)}  ${label.padEnd(26)} ${verdicts[rows[row].verdict].padEnd(12)} ${rows[row].text}`)
  }
  out('')
}

const rowsWith = (rows, verdict) => Object.keys(ROWS).filter(row => rows[row]?.verdict === verdict)

/** What a command says before it hands the picture to a browser that is not confined. */
export const NO_SANDBOX = 'The browser that reads the picture runs without Chromium\'s sandbox, which does not start on this machine: '
  + 'a fault in its decoder is not confined.'

/**
 * Runs one command. Returns the exit code; writes what it has to say through `out`. `open` opens
 * the browser, for a test that opens it another way.
 */
export async function run(argv, { out = console.log, root: defaultRoot, open } = {}) {
  const [command, ...rest] = argv
  const { values: options, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      'issue-body': { type: 'string' }, issue: { type: 'string' }, card: { type: 'string' }, title: { type: 'string' },
      date: { type: 'string' }, swap: { type: 'boolean' }, accept: { type: 'string' }, build: { type: 'string' },
      out: { type: 'string' }, name: { type: 'string' }, link: { type: 'string' }, 'no-link': { type: 'boolean' },
      checkout: { type: 'string' },
    },
  })
  const root = resolve(options.checkout || defaultRoot || fileURLToPath(new URL('../../', import.meta.url)))
  const one = what => {
    if (positionals.length !== 1) throw new Refusal(`Give ${what}.\n\n${USAGE}`)
    return positionals[0]
  }
  // The browser is only opened by the commands that look at a picture, and only once a refusal
  // that needs no picture is out of the way.
  const withCodec = async work => {
    const codec = await (open ?? (await import('./browser.mjs')).openCodec)()
    try {
      // Said before the browser is handed the file, so that it has been said whatever becomes of
      // the file there. A file the decoder cannot read is refused, a fault ends the command, and
      // those are the files the line is for; said after the work, it was not said for them.
      if (!codec.sandboxed) out(NO_SANDBOX)
      return await work(codec)
    } finally {
      await codec.close()
    }
  }

  if (command === 'check' || command === 'import') {
    const picture = one('one picture')
    const importing = command === 'import'
    let issue, date, accepted = []
    if (importing) {
      if (!/^[1-9]\d{0,9}$/.test(options.issue ?? '')) throw new Refusal('Say which issue the picture came with: --issue <number>.')
      issue = Number(options.issue)
      date = checkDate(options.date ?? new Date().toISOString().slice(0, 10))
      accepted = (options.accept ?? '').split(',').filter(Boolean).map(Number)
      const not = accepted.filter(row => !MAY_ACCEPT.includes(row))
      if (not.length) throw new Refusal(`Only rows ${MAY_ACCEPT.join(', ')} can be accepted by eye; not ${not.join(', ')}.`)
      requireSoundPack(root)
    }
    const form = readForm(root, options)
    const { card } = form
    const existing = readRecords(root).pictures[card.id]
    if (importing && existing && !options.swap) {
      throw new Refusal(`Card ${card.id}, ${card.name}, has a picture already (issue #${existing.issue}, by ${show(existing.name)}). `
        + 'The first stays unless you decide a swap; then tell its artist first, and run this again with --swap.')
    }
    // The file is read and its header judged before the browser is started: a file that is
    // refused is never handed to a decoder, and a refusal needs no browser.
    const bytes = readPicture(picture)
    const sent = { bytes, file: inspect(bytes, picture) }
    return withCodec(async codec => {
      const { rows, image, changes } = await examine(codec, root, sent, card, { replacing: importing && options.swap ? card.id : undefined })
      rows[10] = form.row
      report(out, `Bird art: ${show(basename(picture))} for ${describeCard(card)}`, rows)
      // Said with the check, so that it is known before the review and not when the import refuses.
      if (existing && !(importing && options.swap)) {
        out(`Card ${card.id}, ${card.name}, has a community picture already (issue #${existing.issue}, by ${show(existing.name)}): `
          + 'the first stays unless you decide a swap, and an import needs --swap.')
      }
      const failed = rowsWith(rows, 'fail')
      const eye = rowsWith(rows, 'eye')
      const standing = failed.filter(row => !accepted.includes(Number(row)))
      if (standing.length) {
        out(`Failed: ${standing.length > 1 ? 'rows' : 'row'} ${standing.join(', ')}.` + (importing ? ' Nothing was written.' : ''))
        return 1
      }
      if (failed.length) out(`Accepted by eye (--accept) although the script failed it: ${failed.length > 1 ? 'rows' : 'row'} ${failed.join(', ')}.`)
      else out('Nothing failed.')
      if (eye.length) out(`For the eye: ${eye.length > 1 ? 'rows' : 'row'} ${eye.join(', ')}.`)
      if (!importing) return 0

      const stored = fitToCard(image)
      const bytes = await codec.encode(stored)
      // What the pack's check would find wrong with the file is found before anything is written.
      const written = webpInfo(bytes)
      if (!written || written.width !== STORED.width || written.height !== STORED.height) {
        throw new Error(`The picture came out as ${written?.width} x ${written?.height}, not ${STORED.width} x ${STORED.height}; nothing was written.`)
      }
      const more = written.chunks.filter(type => !PICTURE_PARTS.includes(type))
      if (more.length) throw new Error(`The picture came out carrying more than the picture (${more.join(', ')}); nothing was written.`)
      addPicture(root, card.id, bytes, {
        bird: card.name, scientific: card.scientific, ...form.record, date, issue, changes,
      }, { replace: !!options.swap })
      stillSound(root, `${PACK_DIR}/${card.id}.webp and its record were written`)
      out('')
      if (existing) out(`Swapped: the picture of issue #${existing.issue}, by ${show(existing.name)}, and its record are gone.`)
      out(`Written: ${PACK_DIR}/${card.id}.webp (${number(bytes.length)} bytes, ${changes}) and its record in ${RECORD_FILE}.`)
      out(`The record's date is ${date}` + (options.date ? '.' : ', today: give the day the form was sent with --date if it was another.'))
      return 0
    })
  }

  if (command === 'preview') {
    const picture = one('one picture')
    if (options.card === undefined) throw new Refusal('Say which card: --card <id>.')
    const id = cardId(options.card)
    const card = loadCards(root).find(candidate => candidate.id === id)
    if (!card) throw new Refusal(`There is no bird or hummingbird card with the id ${id}.`)
    const build = resolve(options.build || join(root, 'dist', 'wingsearch'))
    try {
      readFileSync(join(build, 'index.html'))
    } catch {
      throw new Refusal(`There is no build of the site at ${build}. Make one with npm run build-pages, or say where it is with --build.`)
    }
    const bytes = readPicture(picture)
    const file = inspect(bytes, picture)
    return withCodec(async codec => {
      const decoded = await decodeSent(codec, bytes, file)
      const ground = background(decoded)
      const image = ground.kind === 'plain' ? takeOutBackground(decoded, ground.colour).image : decoded
      const { drawOnCard } = await import('./browser.mjs')
      const webp = await codec.encode(fitToCard(image))
      const onCard = await drawOnCard(codec, build, card, webp, 'image/webp')
      // Without --out the preview goes to a new folder of the system's temporary one, which only
      // this user can read: a stranger's picture is not left in the checkout, where the next
      // "git add" would take it.
      const target = options.out ? resolve(options.out) : join(mkdtempSync(join(tmpdir(), 'bird-art-preview-')), `card-${id}.png`)
      writeFileSync(target, onCard)
      out(`Preview of ${show(basename(picture))} on ${describeCard(card)}: ${target}`)
      out(ground.kind === 'plain' ? `The plain background (${ground.colour.join(', ')}) was taken out, as the import would.`
        : ground.kind === 'uneven' ? 'The background is not one plain colour and was left in: the import would refuse this picture.'
          : 'The picture\'s own transparency was kept.')
      return 0
    })
  }

  if (command === 'remove') {
    const id = cardId(one('one card id'))
    const record = removePicture(root, id)
    out(record ? `Removed: ${PACK_DIR}/${id}.webp and its record (${record.bird}, issue #${record.issue}, by ${show(record.name)}).`
      : `Removed: ${PACK_DIR}/${id}.webp, which had no record.`)
    const problems = checkPack(root)
    if (problems.length) throw new Refusal(`The pack still does not hold together:\n  ${problems.join('\n  ')}`)
    return 0
  }

  if (command === 'rename') {
    const id = cardId(one('one card id'))
    if (options.name === undefined && options.link === undefined && !options['no-link']) {
      throw new Refusal('Say what to change: --name <text>, --link <address> or --no-link.')
    }
    if (options.link !== undefined && options['no-link']) throw new Refusal('Give --link or --no-link, not both.')
    requireSoundPack(root)
    const name = options.name === undefined ? undefined : checkName(options.name)
    const link = options['no-link'] ? null : options.link === undefined ? undefined : checkLink(options.link)
    const { before, after } = changeCredit(root, id, { name: name?.name, link: link === null ? null : link?.href })
    stillSound(root, `The record of card ${id} was changed`)
    out(`Card ${id}, ${after.bird}: the name was ${show(before.name)} and is ${show(after.name)}; `
      + `the link was ${before.link ? show(before.link, 200) : 'none'} and is ${after.link ? show(after.link, 200) : 'none'}.`)
    for (const note of [...(name?.notes ?? []).map(note => `the name holds ${note}`), ...(link?.notes ?? []).map(note => `the link: ${note}`)]) {
      out(`For the eye: ${note}.`)
    }
    return 0
  }

  throw new Refusal(USAGE)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await run(process.argv.slice(2))
  } catch (error) {
    // A refusal is a sentence for the person at the keyboard; anything else is a fault of the script's.
    const refused = error instanceof Refusal || error.code?.startsWith?.('ERR_PARSE_ARGS')
    console.error(refused ? error.message : error.stack)
    process.exitCode = refused ? 2 : 3
  }
}
