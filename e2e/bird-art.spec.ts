import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { Page, chromium } from '@playwright/test'
import { test, expect } from './fixtures'

// scripts/bird-art/bird-art.mjs is the maintainer's tool for a bird picture a player sent: it
// checks the picture, takes its background out, fits it to the card and writes it into the
// community pack with its record. It is not part of the site. It is tested here, and not with
// the other checks of the pack in test/bird-art.test.mjs, because it decodes and encodes pictures
// with the browser these tests run in, and draws its preview on the card of the build under test.
//
// Every picture in this file is a plain shape that the test draws on a canvas when it runs. None
// is read from a file of the repository or kept after the test, and the commands write into a
// copy of the checkout in the temporary folder, never into the repository.

const ROOT = join(__dirname, '..')
const SITE = resolve(ROOT, process.env.E2E_SITE || 'dist/wingsearch')
const CLI = join('scripts', 'bird-art', 'bird-art.mjs')
const PACK = join('src', 'assets', 'cards', 'birds-community')
const RECORDS = join('src', 'assets', 'data', 'community-art.json')

/** Runs a few lines of JavaScript beside the script, in a process of their own; resolves to what they print, read as JSON. */
const beside = (code: string, ...args: string[]) =>
  JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code, ...args], { cwd: ROOT, encoding: 'utf8' }))

interface Box { what?: string, left: number, right: number, top: number, bottom: number }
interface Window { art: { size: number, x: number, y: number }, hidden: Box[], marks: Box[], nameRow: number, below: number }

// The script's own words for the form, and its numbers for the cards, so that nothing is written down twice.
interface Script {
  labels: Record<string, string>, licences: string[], statements: string[], windows: Record<string, Window>, noSandbox: string
}
const SCRIPT: Script = beside(`
  import { NO_SANDBOX } from './scripts/bird-art/bird-art.mjs'
  import { LABELS, LICENCES, STATEMENTS } from './scripts/bird-art/form.mjs'
  import { WINDOWS } from './scripts/bird-art/card-window.mjs'
  console.log(JSON.stringify({
    labels: LABELS, licences: Object.keys(LICENCES), statements: STATEMENTS, windows: WINDOWS, noSandbox: NO_SANDBOX,
  }))`)

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

interface Ran { code: number, out: string, err: string }

/** Runs the script; `checkout` is the copy of the repository it reads and writes (the repository itself when left out). */
const birdArt = (args: string[], checkout?: string) => new Promise<Ran>(done => {
  execFile(process.execPath, [CLI, ...args, ...(checkout ? ['--checkout', checkout] : [])], { cwd: ROOT }, (error, out, err) => {
    // A number for an exit code; a failure to start at all has none.
    done({ code: !error ? 0 : typeof error.code === 'number' ? error.code : -1, out, err })
  })
})

/** `check` and `import` in a place, for a picture and the text of its issue; anything more is passed on as it is. */
const check = (place: Place, picture: string, body: string, ...more: string[]) =>
  birdArt(['check', picture, '--issue-body', body, ...more], place.checkout)
const bring = (place: Place, picture: string, number: number, body: string, ...more: string[]) =>
  birdArt(['import', picture, '--issue', String(number), '--issue-body', body, ...more], place.checkout)

/** One row of the review as the script printed it. */
function row(ran: Ran, number: number) {
  const found = new RegExp(`^ ?${number}  .{26} (pass|FAIL|for the eye) +(.*)$`, 'm').exec(ran.out)
  expect(found, `row ${number} in:\n${ran.out}\n${ran.err}`).not.toBeNull()
  return { verdict: found[1], text: found[2] }
}

interface Place { checkout: string, inbox: string }

/**
 * A place to work in: `checkout` is what the script reads of a checkout (the card data) with an
 * empty pack, and `inbox` is where the test puts the pictures and the issue's text. Both are in
 * the temporary folder and go when the test is over.
 */
async function inPlace(work: (place: Place) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'bird-art-'))
  const place = { checkout: join(dir, 'checkout'), inbox: join(dir, 'inbox') }
  try {
    const data = join(place.checkout, 'src', 'assets', 'data')
    mkdirSync(join(place.checkout, PACK), { recursive: true })
    mkdirSync(data, { recursive: true })
    mkdirSync(place.inbox)
    for (const file of ['master.json', 'hummingbirds.json', 'i18n']) {
      cpSync(join(ROOT, 'src', 'assets', 'data', file), join(data, file), { recursive: true })
    }
    const { about } = JSON.parse(readFileSync(join(ROOT, RECORDS), 'utf8'))
    writeFileSync(join(place.checkout, RECORDS), JSON.stringify({ about, pictures: {} }, null, 2) + '\n')
    await work(place)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Every file under a folder with the hash of its content: what a command changed is what differs between two of these. */
function files(dir: string, under = dir): Record<string, string> {
  return Object.fromEntries(readdirSync(under).sort().flatMap(name => {
    const path = join(under, name)
    return statSync(path).isDirectory() ? Object.entries(files(dir, path)) : [[relative(dir, path), sha256(readFileSync(path))]]
  }))
}

const changed = (before: Record<string, string>, after: Record<string, string>) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(path => before[path] !== after[path]).sort()

const records = (place: Place) => JSON.parse(readFileSync(join(place.checkout, RECORDS), 'utf8')).pictures

/** What the script's own check of the pack says about a checkout: an empty list when it holds together. */
const packProblems = (checkout: string): string[] => beside(`
  import { checkPack } from './scripts/bird-art/pack.mjs'
  console.log(JSON.stringify(checkPack(process.argv[1])))`, checkout)

interface Answers {
  bird?: string, card?: string, picture?: string, name?: string, link?: string, licence?: string, statements?: string
}

/** The address GitHub gives a file that was dragged into a text box of an issue; the script prints it and never asks for it. */
const UPLOADED = 'https://github.com/user-attachments/assets/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'

/** The text of an issue as the form writes it, saved in the inbox. Returns where it is. */
function issue(place: Place, answers: Answers = {}, unticked: number[] = []) {
  const all = {
    bird: 'Acorn Woodpecker (Melanerpes formicivorus)',
    card: '_No response_',
    picture: `![picture](${UPLOADED})`,
    name: 'Jane Example',
    link: '_No response_',
    licence: SCRIPT.licences[0],
    statements: SCRIPT.statements.map((statement, index) => `- [${unticked.includes(index) ? ' ' : 'X'}] ${statement}`).join('\n'),
    ...answers,
  }
  const path = join(place.inbox, `issue-${readdirSync(place.inbox).length}.md`)
  writeFileSync(path, Object.keys(SCRIPT.labels).map(key => `### ${SCRIPT.labels[key]}\n\n${all[key]}\n`).join('\n'))
  return path
}

const BLUE = [40, 90, 160]
/** A body and a head: two ellipses, each [centre across, centre down, half width, half height] in parts of the picture. */
const BIRD = [[0.5, 0.47, 0.25, 0.2], [0.68, 0.33, 0.08, 0.05]]
const OTHER_BIRD = [[0.45, 0.5, 0.15, 0.22], [0.35, 0.3, 0.07, 0.07]]

interface Drawing {
  width?: number, height?: number, shapes?: number[][],
  /** A colour, 'gradient', or nothing for a transparent ground. */
  ground?: string,
  type?: 'image/png' | 'image/jpeg' | 'image/webp', quality?: number,
}

/** Draws plain shapes on a canvas of the test's page and saves them as a file of the inbox. Returns where it is. */
async function draw(page: Page, place: Place, name: string, drawing: Drawing = {}) {
  const base64 = await page.evaluate(async ({ width = 1000, height = 1500, shapes, ground, type = 'image/png', quality, colour }) => {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (ground === 'gradient') {
      // A sheet of paper photographed under a lamp: white at the top, falling off to blue-grey.
      const fall = context.createLinearGradient(0, 0, 0, height)
      fall.addColorStop(0, 'rgb(255, 255, 255)')
      fall.addColorStop(1, 'rgb(150, 190, 230)')
      context.fillStyle = fall
    } else if (ground) context.fillStyle = ground
    if (ground) context.fillRect(0, 0, width, height)
    context.fillStyle = colour
    for (const [x, y, across, down] of shapes) {
      context.beginPath()
      context.ellipse(x * width, y * height, across * width, down * height, 0, 0, 2 * Math.PI)
      context.fill()
    }
    const blob = await canvas.convertToBlob({ type, quality })
    const url = await new Promise<string>(read => {
      const reader = new FileReader()
      reader.onload = () => read(reader.result as string)
      reader.readAsDataURL(blob)
    })
    return url.slice(url.indexOf(',') + 1)
  }, { shapes: BIRD, ...drawing, colour: `rgb(${BLUE.join(', ')})` })
  const path = join(place.inbox, name)
  writeFileSync(path, Buffer.from(base64, 'base64'))
  return path
}

/** A picture file as the browser decodes it: its size and the [red, green, blue, opacity] of some of its pixels. */
function look(page: Page, bytes: Buffer, type: string, points: number[][]) {
  return page.evaluate(async ({ base64, type, points }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], { type }))
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    context.drawImage(bitmap, 0, 0)
    return { width: bitmap.width, height: bitmap.height, at: points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]) }
  }, { base64: bytes.toString('base64'), type, points })
}

/** The names of the parts of a WebP file, in their order. */
function parts(webp: Buffer) {
  expect(webp.toString('latin1', 0, 4) + webp.toString('latin1', 8, 12)).toBe('RIFFWEBP')
  expect(webp.readUInt32LE(4)).toBe(webp.length - 8)
  const found: string[] = []
  for (let at = 12; at < webp.length;) {
    found.push(webp.toString('latin1', at, at + 4))
    const size = webp.readUInt32LE(at + 4)
    at += 8 + size + (size & 1)
  }
  return found
}

/** A PNG with more chunks put in after its header: what a drawing program or a camera writes beside the picture. */
function withChunks(png: Buffer, chunks: [string, string][]) {
  const made = chunks.map(([type, text]) => {
    const body = Buffer.from(text, 'latin1')
    const chunk = Buffer.alloc(12 + body.length)
    chunk.writeUInt32BE(body.length, 0)
    chunk.write(type, 4, 'latin1')
    body.copy(chunk, 8)
    chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + body.length)), 8 + body.length)
    return chunk
  })
  return Buffer.concat([png.subarray(0, 33), ...made, png.subarray(33)])
}

/** One process of the script's browser, as the machine lists it. */
interface Seen { type: string, unconfined: boolean, seccomp: string | null }
/** One check: how it ended, how often and where it said the browser was not confined, how much it said, and the browser it had open. */
interface Opened {
  code: number | null, refused: string | null, said: number, first: boolean, lines: number, sandboxed: boolean, seen: Seen[]
}

const near = (pixel: number[], colour: number[], within = 14) =>
  colour.every((value, channel) => Math.abs(pixel[channel] - value) <= within)

test.describe('the commands, on pictures the test draws', () => {
  // Once is enough: the script does not know the window's size.
  test.skip(({ isMobile }) => isMobile, 'runs in the desktop project only')
  // Each command starts a browser of its own, and some tests run a dozen of them.
  test.describe.configure({ timeout: 300_000 })

  test('a shape on white is checked, then imported: the white goes, and the pack has the picture and its record', async ({ page }) => {
    await inPlace(async place => {
      const picture = await draw(page, place, 'woodpecker.png', { ground: 'white' })
      const body = issue(place)
      const before = files(place.checkout)

      const checked = await check(place, picture, body)
      expect(checked.err).toBe('')
      expect(checked.code).toBe(0)
      expect(checked.out).toContain('"woodpecker.png" for card 2, Acorn Woodpecker (Melanerpes formicivorus), a bird card')
      expect(row(checked, 1)).toEqual({ verdict: 'pass', text: expect.stringMatching(/^PNG, 1000 x 1500 pixels, [\d,]+ bytes$/) })
      expect(row(checked, 2)).toEqual({ verdict: 'pass', text: expect.stringContaining('nothing of it is under the card\'s print') })
      expect(row(checked, 2).text).toContain('the drawing lies 25% to 76% across and 27% to 67% down')
      expect(row(checked, 2).text).toContain('on a bird card the name row ends at 16% and the power begins at 74%')
      expect(row(checked, 3)).toEqual({
        verdict: 'for the eye', text: expect.stringContaining('one plain colour (255, 255, 255); taken out'),
      })
      expect(row(checked, 4)).toEqual({ verdict: 'pass', text: 'the site has no picture to compare with' })
      expect(row(checked, 5)).toEqual({
        verdict: 'pass', text: 'no mark of an AI tool, which settles nothing; the file carries nothing but the picture',
      })
      expect(row(checked, 10)).toEqual({
        verdict: 'pass',
        text: `CC-BY-4.0; 3 boxes ticked; name "Jane Example" (12 characters); no link; picture in the issue "${UPLOADED}"`,
      })
      expect(checked.out).toContain('Nothing failed.\nFor the eye: row 3.')
      expect(changed(before, files(place.checkout)), 'a check writes nothing').toEqual([])

      const imported = await bring(place, picture, 12, body, '--date', '2026-12-01')
      expect(imported.err).toBe('')
      expect(imported.code).toBe(0)
      expect(imported.out).toMatch(/Written: src\/assets\/cards\/birds-community\/2\.webp \([\d,]+ bytes, background taken out, resized, WebP\)/)
      expect(imported.out).toContain('The record\'s date is 2026-12-01.')
      // The picture and the record, and nothing else: no file left over from the writing.
      expect(changed(before, files(place.checkout))).toEqual([join(PACK, '2.webp'), RECORDS])

      const stored = readFileSync(join(place.checkout, PACK, '2.webp'))
      expect(records(place)).toEqual({
        2: {
          bird: 'Acorn Woodpecker', scientific: 'Melanerpes formicivorus', name: 'Jane Example', licence: 'CC-BY-4.0',
          date: '2026-12-01', issue: 12, changes: 'background taken out, resized, WebP', sha256: sha256(stored),
        },
      })
      expect(packProblems(place.checkout)).toEqual([])

      // The pack's size and shape, transparent where the white was, the drawing where it was.
      expect(parts(stored)).toEqual(['VP8X', 'ALPH', 'VP8 '])
      const seen = await look(page, stored, 'image/webp', [[0, 0], [679, 0], [0, 1019], [679, 1019], [340, 479], [462, 337], [340, 150]])
      expect([seen.width, seen.height]).toEqual([680, 1020])
      for (const corner of seen.at.slice(0, 4)) expect(corner[3]).toBe(0)
      expect(seen.at[6][3], 'above the drawing').toBe(0)
      for (const inside of seen.at.slice(4, 6)) expect(near(inside, [...BLUE, 255]), `${inside}`).toBe(true)
    })
  })

  test('a shape on a transparent ground is kept as it was sent, and a record without --date takes today and says so', async ({ page }) => {
    await inPlace(async place => {
      const picture = await draw(page, place, 'avocet.png')
      // The form's second licence, and the card's number as a link fills it in.
      const body = issue(place, { bird: 'American Avocet', card: '3', link: 'https://example.org/jane', licence: SCRIPT.licences[1] })
      const today = [new Date().toISOString().slice(0, 10)]
      const imported = await bring(place, picture, 3, body)
      today.push(new Date().toISOString().slice(0, 10))
      expect(imported.err).toBe('')
      expect(imported.code).toBe(0)
      expect(row(imported, 3)).toEqual({ verdict: 'pass', text: 'transparent; kept as sent' })
      expect(row(imported, 10)).toEqual({
        verdict: 'pass',
        text: 'Wingsearch-only; 3 boxes ticked; name "Jane Example" (12 characters); link "https://example.org/jane"; '
          + `picture in the issue "${UPLOADED}"`,
      })
      expect(imported.out).toContain('Nothing failed.\n')
      expect(imported.out).not.toContain('For the eye')
      expect(imported.out).toMatch(/The record's date is \d{4}-\d\d-\d\d, today: give the day the form was sent with --date if it was another\./)

      const stored = readFileSync(join(place.checkout, PACK, '3.webp'))
      const record = records(place)[3]
      expect(today).toContain(record.date)
      expect(record).toEqual({
        bird: 'American Avocet', scientific: 'Recurvirostra americana', name: 'Jane Example', link: 'https://example.org/jane',
        licence: 'Wingsearch-only', date: record.date, issue: 3, changes: 'resized, WebP', sha256: sha256(stored),
      })
      const seen = await look(page, stored, 'image/webp', [[0, 0], [679, 1019], [340, 479]])
      expect([seen.width, seen.height]).toEqual([680, 1020])
      expect(seen.at[0][3]).toBe(0)
      expect(seen.at[1][3]).toBe(0)
      expect(near(seen.at[2], [...BLUE, 255])).toBe(true)
      expect(packProblems(place.checkout)).toEqual([])
    })
  })

  test('a shape on a gradient is not taken: its ground is not one colour, and nothing is written', async ({ page }) => {
    await inPlace(async place => {
      const picture = await draw(page, place, 'on-paper.png', { ground: 'gradient' })
      const body = issue(place)
      const before = files(place.checkout)
      const imported = await bring(place, picture, 12, body)
      expect(imported.code).toBe(1)
      expect(row(imported, 3)).toEqual({ verdict: 'FAIL', text: expect.stringMatching(/^the corners differ by 105 levels of 255: not one plain colour/) })
      expect(row(imported, 2)).toEqual({
        verdict: 'for the eye', text: 'not measured: the drawing cannot be told from its background (row 3)',
      })
      expect(imported.out).toContain('Failed: row 3. Nothing was written.')
      expect(changed(before, files(place.checkout))).toEqual([])
      // The background is not a matter of the eye: the card would show the picture as a box.
      const pressed = await bring(place, picture, 12, body, '--accept', '3')
      expect(pressed.code).toBe(2)
      expect(pressed.err).toContain('Only rows 2, 4, 5 can be accepted by eye; not 3.')
      expect(changed(before, files(place.checkout))).toEqual([])
    })
  })

  test('a drawing that reaches the clear zone is measured against the card it is for', async ({ page }) => {
    await inPlace(async place => {
      // Its top is at 18% of the picture's height: below the name row of a bird card, which ends at
      // 15.7%, and inside the name box of a hummingbird card, which reaches 19.8%.
      const touching = await draw(page, place, 'touching.png', { shapes: [[0.6, 0.38, 0.2, 0.2]] })
      const onBird = await check(place, touching, issue(place))
      expect(row(onBird, 2)).toEqual({ verdict: 'pass', text: expect.stringContaining('40% to 80% across and 18% to 58% down') })
      const hummingbird = issue(place, { bird: 'Amethyst Woodstar' })
      const onHummingbird = await check(place, touching, hummingbird)
      expect(onHummingbird.out).toContain('for card 2000, Amethyst Woodstar (Calliphlox amethystina), a hummingbird card')
      expect(row(onHummingbird, 2)).toEqual({
        verdict: 'for the eye',
        text: expect.stringMatching(/the name row ends at 20% and the card's lower edge cuts the picture at 89%; \d\.\d% of it is under the name box$/),
      })
      expect(onHummingbird.out).toContain('For the eye: row 2.')
      expect(onHummingbird.code).toBe(0)

      // Well into it: a fifth of the drawing would be under the name box. That fails, unless the
      // person who looked at the preview says the picture works all the same.
      const under = await draw(page, place, 'under.png', { shapes: [[0.6, 0.3, 0.2, 0.2]] })
      const before = files(place.checkout)
      const refused = await bring(place, under, 5, hummingbird)
      expect(refused.code).toBe(1)
      expect(row(refused, 2)).toEqual({ verdict: 'FAIL', text: expect.stringMatching(/1\d% of it is under the name box$/) })
      expect(refused.out).toContain('Failed: row 2. Nothing was written.')
      expect(changed(before, files(place.checkout))).toEqual([])
      const accepted = await bring(place, under, 5, hummingbird, '--accept', '2')
      expect(accepted.code).toBe(0)
      expect(accepted.out).toContain('Accepted by eye (--accept) although the script failed it: row 2.')
      expect(changed(before, files(place.checkout))).toEqual([join(PACK, '2000.webp'), RECORDS])
      expect(records(place)[2000].bird).toBe('Amethyst Woodstar')
      expect(packProblems(place.checkout)).toEqual([])
    })
  })

  test('a picture that is too small, or not the card\'s shape, fails the first row', async ({ page }) => {
    await inPlace(async place => {
      const body = issue(place)
      const before = files(place.checkout)
      const small = await bring(place, await draw(page, place, 'small.png', { width: 600, height: 900 }), 1, body)
      expect(small.code).toBe(1)
      expect(row(small, 1)).toEqual({ verdict: 'FAIL', text: expect.stringMatching(/^PNG, 600 x 900 pixels, [\d,]+ bytes: it is smaller than 900 x 1350/) })
      expect(small.out).toContain('Failed: row 1. Nothing was written.')

      const square = await check(place, await draw(page, place, 'square.png', { width: 1400, height: 1400 }), body)
      expect(square.code).toBe(1)
      expect(row(square, 1)).toEqual({ verdict: 'FAIL', text: expect.stringContaining('not upright') })
      expect(row(square, 2)).toEqual({ verdict: 'for the eye', text: 'not measured: the picture does not have the card\'s shape (row 1)' })

      const tall = await check(place, await draw(page, place, 'tall.png', { width: 1000, height: 2000 }), body)
      expect(tall.code).toBe(1)
      expect(row(tall, 1).text).toContain('not 2 wide by 3 tall (it is 1.50 wide by 3 tall)')

      // The smallest that is taken.
      const least = await check(place, await draw(page, place, 'least.png', { width: 900, height: 1350 }), body)
      expect(least.code).toBe(0)
      expect(row(least, 1).verdict).toBe('pass')
      expect(changed(before, files(place.checkout))).toEqual([])
    })
  })

  test('a phone\'s photograph, stored on its side with a note to turn it, is read and stored upright', async ({ page }) => {
    await inPlace(async place => {
      const body = issue(place)
      // The bird lies on its side in the file, so that it stands once the picture is turned a quarter turn to the right.
      const lying = BIRD.map(([x, y, across, down]) => [y, 1 - x, down, across])
      const onItsSide = await draw(page, place, 'on-its-side.jpg', {
        width: 1500, height: 1000, shapes: lying, ground: 'white', type: 'image/jpeg', quality: 0.9,
      })
      const asStored = await check(place, onItsSide, body)
      expect(asStored.code).toBe(1)
      expect(row(asStored, 1)).toEqual({ verdict: 'FAIL', text: expect.stringMatching(/^JPEG, 1500 x 1000 pixels, .*not upright/) })

      // The same file with the note a camera writes: Exif, orientation 6, "the top of the picture is on the right".
      const jpeg = readFileSync(onItsSide)
      const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]
      const exif = Buffer.from([0xff, 0xe1, 0, 2 + 6 + tiff.length, ...Buffer.from('Exif\0\0', 'latin1'), ...tiff])
      const photo = join(place.inbox, 'photo.jpg')
      writeFileSync(photo, Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]))

      const ran = await bring(place, photo, 1, body)
      expect(ran.code, ran.out + ran.err).toBe(0)
      expect(row(ran, 1)).toEqual({ verdict: 'pass', text: expect.stringMatching(/^JPEG, 1000 x 1500 pixels, [\d,]+ bytes$/) })
      expect(row(ran, 2).text).toContain('the drawing lies 25% to 76% across and 27% to 67% down')
      expect(row(ran, 5).text).toContain('the file carries Exif')

      // The stored picture stands, turned the right way: the head is on the right, and the note is not in the file.
      const stored = readFileSync(join(place.checkout, PACK, '2.webp'))
      expect(parts(stored)).toEqual(['VP8X', 'ALPH', 'VP8 '])
      const seen = await look(page, stored, 'image/webp', [[340, 479], [496, 316], [184, 316], [340, 150]])
      expect([seen.width, seen.height]).toEqual([680, 1020])
      expect(near(seen.at[0], [...BLUE, 255]), 'the body').toBe(true)
      expect(near(seen.at[1], [...BLUE, 255]), 'the head, right of the body').toBe(true)
      expect(seen.at[2][3], 'left of the body, where the head would be in a picture turned the other way or flipped').toBe(0)
      expect(seen.at[3][3], 'above the drawing').toBe(0)
    })
  })

  test('a file that is not what its name says is refused, and so is one that is broken', async ({ page }) => {
    await inPlace(async place => {
      const body = issue(place)
      const before = files(place.checkout)
      const refusal = async (picture: string, says: RegExp) => {
        const ran = await bring(place, picture, 1, body)
        expect(ran.err).toMatch(says)
        expect(ran.code, ran.err).toBe(2)
        // Nothing but, where Chromium's sandbox does not start, the line that says so, for the file the browser was handed.
        expect(ran.out.replace(SCRIPT.noSandbox + '\n', ''), 'no review of a file that is not a picture').toBe('')
        expect(changed(before, files(place.checkout))).toEqual([])
      }
      const jpeg = await draw(page, place, 'really-a-jpeg.png', { ground: 'white', type: 'image/jpeg', quality: 0.9 })
      await refusal(jpeg, /"really-a-jpeg\.png" is named as a PNG, but its content is JPEG: the file is not what its name says\./)
      await refusal(await draw(page, place, 'really-a-png.jpg'), /is named as a JPEG, but its content is PNG/)
      await refusal(await draw(page, place, 'really-a-webp.png', { type: 'image/webp' }), /is not a PNG or a JPEG by its content: it is a WebP/)

      // A PNG whose picture data was overwritten: the header is whole, the picture is not.
      const whole = readFileSync(await draw(page, place, 'whole.png'))
      const data = whole.indexOf('IDAT', 0, 'latin1')
      whole.fill(0x55, data + 4, data + 4 + whole.readUInt32BE(data - 4))
      writeFileSync(join(place.inbox, 'spoilt.png'), whole)
      await refusal(join(place.inbox, 'spoilt.png'), /The file begins as a PNG and cannot be decoded as one: it is broken or cut short\./)

      // The same file cut off halfway.
      const half = readFileSync(join(place.inbox, 'whole.png'))
      writeFileSync(join(place.inbox, 'half.png'), half.subarray(0, half.length >> 1))
      await refusal(join(place.inbox, 'half.png'), /The file is a broken PNG/)

      // A header that promises more than will be unpacked, in a file of a few thousand bytes.
      const huge = readFileSync(join(place.inbox, 'whole.png'))
      huge.writeUInt32BE(20_000, 16)
      huge.writeUInt32BE(30_000, 20)
      writeFileSync(join(place.inbox, 'huge.png'), huge)
      await refusal(join(place.inbox, 'huge.png'), /would unpack to 20,000 x 30,000 pixels; nothing above 40,000,000 pixels/)
      await refusal(join(place.inbox, 'nothing.png'), /nothing\.png is not a file\./)
    })
  })

  test('a picture sent again is found, resized, saved again or flipped; a second picture for a bird waits for a swap', async ({ page }) => {
    await inPlace(async place => {
      const first = await draw(page, place, 'first.png', { ground: 'white' })
      expect((await bring(place, first, 12, issue(place), '--date', '2026-12-01')).code).toBe(0)
      const before = files(place.checkout)

      // The same drawing, smaller, saved again as a JPEG on an off-white ground, for another bird.
      const avocet = issue(place, { bird: 'American Avocet', name: 'Someone Else' })
      const again = await draw(page, place, 'again.jpg', {
        width: 900, height: 1350, ground: 'rgb(252, 250, 244)', type: 'image/jpeg', quality: 0.8,
      })
      const sentAgain = await bring(place, again, 20, avocet)
      expect(sentAgain.code).toBe(1)
      expect(row(sentAgain, 4)).toEqual({
        verdict: 'FAIL',
        text: expect.stringMatching(/^it is an earlier submission again: birds-community\/2\.webp \([01]\.\d apart, where the same picture is under 4\.5/),
      })
      expect(sentAgain.out).toContain('Failed: row 4. Nothing was written.')

      const turned = await draw(page, place, 'turned.png', { shapes: BIRD.map(([x, ...rest]) => [1 - x, ...rest]) })
      const sentTurned = await check(place, turned, avocet)
      expect(sentTurned.code).toBe(1)
      expect(row(sentTurned, 4)).toEqual({
        verdict: 'FAIL', text: expect.stringContaining('it is an earlier submission again: birds-community/2.webp, flipped left to right'),
      })

      // Another drawing is not the same picture.
      const other = await draw(page, place, 'other.png', { shapes: OTHER_BIRD })
      const sentOther = await check(place, other, avocet)
      expect(sentOther.code).toBe(0)
      expect(row(sentOther, 4)).toEqual({
        verdict: 'pass', text: expect.stringMatching(/^compared with 1 picture; the closest is birds-community\/2\.webp(, flipped left to right)? \(\d\d\.\d apart/),
      })
      expect(changed(before, files(place.checkout))).toEqual([])

      // A second picture for the bird that has one: the first stays, until the owner decides.
      // The check already says so, before the review and not after it.
      const second = issue(place, { name: 'Someone Else' })
      const has = 'Card 2, Acorn Woodpecker, has a community picture already (issue #12, by "Jane Example"): '
        + 'the first stays unless you decide a swap, and an import needs --swap.'
      const told = await check(place, other, second)
      expect(told.code).toBe(0)
      expect(told.out).toContain(has)
      expect(sentOther.out).not.toContain('has a community picture already')
      const waiting = await bring(place, other, 31, second)
      expect(waiting.code).toBe(2)
      expect(waiting.err).toContain('Card 2, Acorn Woodpecker, has a picture already (issue #12, by "Jane Example").')
      expect(waiting.err).toContain('--swap')
      expect(changed(before, files(place.checkout))).toEqual([])

      const swapped = await bring(place, other, 31, second, '--date', '2026-12-03', '--swap')
      expect(swapped.err).toBe('')
      expect(swapped.code).toBe(0)
      expect(swapped.out).toContain('Swapped: the picture of issue #12, by "Jane Example", and its record are gone.')
      expect(swapped.out).not.toContain('has a community picture already')
      const after = files(place.checkout)
      expect(changed(before, after)).toEqual([join(PACK, '2.webp'), RECORDS])
      expect(records(place)).toEqual({
        2: {
          bird: 'Acorn Woodpecker', scientific: 'Melanerpes formicivorus', name: 'Someone Else', licence: 'CC-BY-4.0',
          date: '2026-12-03', issue: 31, changes: 'resized, WebP', sha256: after[join(PACK, '2.webp')],
        },
      })
      expect(packProblems(place.checkout)).toEqual([])
    })
  })

  test('nothing the file carried is in the stored picture, and a mark of an AI tool fails the fifth row', async ({ page }) => {
    await inPlace(async place => {
      const plain = readFileSync(await draw(page, place, 'plain.png'))
      const camera = 'Exif\0\0MM\0*\0\0\0\x08 taken at 48.1486 N 17.1077 E by a-name-in-the-file'
      writeFileSync(join(place.inbox, 'carrying.png'), withChunks(plain, [
        ['tEXt', 'Software\0Krita 5.2.2'], ['tEXt', 'Comment\0a-comment-in-the-file'], ['eXIf', camera.slice(6)],
        ['iTXt', 'XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta><dc:creator>a-name-in-the-file</dc:creator></x:xmpmeta>'],
      ]))
      const carrying = await bring(place, join(place.inbox, 'carrying.png'), 8, issue(place))
      expect(carrying.err).toBe('')
      expect(carrying.code).toBe(0)
      expect(row(carrying, 5)).toEqual({
        verdict: 'pass',
        text: 'no mark of an AI tool, which settles nothing; the file carries PNG text "Software", PNG text "Comment", Exif, '
          + 'PNG text "XML:com.adobe.xmp"; it names krita',
      })
      const stored = readFileSync(join(place.checkout, PACK, '2.webp'))
      expect(parts(stored)).toEqual(['VP8X', 'ALPH', 'VP8 '])
      for (const word of ['a-name-in-the-file', 'a-comment-in-the-file', 'Krita', '48.1486', 'xmp', 'Exif', 'ICC']) {
        expect(stored.includes(word), word).toBe(false)
      }

      // The same in a JPEG, where a camera or a phone writes it.
      const jpeg = readFileSync(await draw(page, place, 'photo.jpg', {
        ground: 'white', type: 'image/jpeg', quality: 0.92, shapes: OTHER_BIRD,
      }))
      const segment = Buffer.concat([Buffer.from([0xff, 0xe1, 0, camera.length + 2]), Buffer.from(camera, 'latin1')])
      writeFileSync(join(place.inbox, 'photo.jpg'), Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]))
      const avocet = issue(place, { bird: 'American Avocet' })
      const photo = await bring(place, join(place.inbox, 'photo.jpg'), 9, avocet)
      expect(photo.err).toBe('')
      expect(photo.code).toBe(0)
      expect(row(photo, 1).text).toMatch(/^JPEG, 1000 x 1500 pixels/)
      expect(row(photo, 5).text).toContain('the file carries Exif')
      const fromJpeg = readFileSync(join(place.checkout, PACK, '3.webp'))
      expect(parts(fromJpeg)).toEqual(['VP8X', 'ALPH', 'VP8 '])
      expect(fromJpeg.includes('a-name-in-the-file') || fromJpeg.includes('48.1486')).toBe(false)

      // What a Stable Diffusion program writes into its pictures.
      const settings = 'parameters\0a small bird, watercolour\nNegative prompt: blurry\n'
        + 'Steps: 20, Sampler: Euler a, CFG scale: 7, Seed: 1234'
      writeFileSync(join(place.inbox, 'marked.png'), withChunks(readFileSync(await draw(page, place, 'unmarked.png', {
        shapes: [[0.5, 0.5, 0.12, 0.2]],
      })), [['tEXt', settings]]))
      const redstart = issue(place, { bird: 'American Redstart' })
      const before = files(place.checkout)
      const marked = await bring(place, join(place.inbox, 'marked.png'), 10, redstart)
      expect(marked.code).toBe(1)
      expect(row(marked, 5)).toEqual({
        verdict: 'FAIL', text: expect.stringMatching(/^the file names the settings of an image generator \(steps, sampler, seed\): for the maintainer's look \(/),
      })
      expect(marked.out).toContain('Failed: row 5. Nothing was written.')
      expect(changed(before, files(place.checkout))).toEqual([])

      // The same words where a tool that signs its pictures puts them: a PNG's content credentials.
      writeFileSync(join(place.inbox, 'signed.png'), withChunks(readFileSync(join(place.inbox, 'unmarked.png')), [
        ['caBX', 'jumb c2pa digitalSourceType http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'],
      ]))
      const signed = await check(place, join(place.inbox, 'signed.png'), redstart)
      expect(signed.code).toBe(1)
      expect(row(signed, 5)).toEqual({ verdict: 'FAIL', text: expect.stringContaining('trainedAlgorithmicMedia') })

      // More packed text than the script unpacks: what it did not read it cannot vouch for, and it says so.
      const packed = Buffer.concat([Buffer.from('Comment\0\0', 'latin1'), deflateSync(Buffer.alloc(200_000, 'a'))]).toString('latin1')
      writeFileSync(join(place.inbox, 'packed.png'), withChunks(readFileSync(join(place.inbox, 'unmarked.png')),
        Array.from({ length: 12 }, (): [string, string] => ['zTXt', packed])))
      const unread = await check(place, join(place.inbox, 'packed.png'), redstart)
      expect(unread.err).toBe('')
      expect(unread.code).toBe(0)
      expect(row(unread, 5)).toEqual({
        verdict: 'for the eye', text: expect.stringMatching(/^no mark of an AI tool in what was read, and not all of the file's text was read/),
      })
      expect(row(unread, 5).text).toMatch(/\d+ more packed texts \(left packed/)
      expect(changed(before, files(place.checkout))).toEqual([])
      expect(packProblems(place.checkout)).toEqual([])
    })
  })

  test('three issues as the form makes them: one complete, one with a box left open, one changed by hand', async ({ page }) => {
    await inPlace(async place => {
      const picture = await draw(page, place, 'woodpecker.png')
      // The text is made from the form's own file (.github/ISSUE_TEMPLATE/bird-art.yml),
      // the way GitHub makes an issue's text from the answers.
      const made = (answers: object, byHand = (text: string) => text) => {
        const text: string = beside(`
          import { issueText, readForm } from './scripts/bird-art/issue-form.mjs'
          console.log(JSON.stringify(issueText(readForm(process.cwd()), JSON.parse(process.argv[1]))))`, JSON.stringify(answers))
        const path = join(place.inbox, `issue-${readdirSync(place.inbox).length}.md`)
        writeFileSync(path, byHand(text))
        return path
      }
      const complete = {
        bird: 'Acorn Woodpecker', card: '2', picture: `![woodpecker.png](${UPLOADED})`,
        name: 'Jane Example', link: 'https://example.org/jane', licence: SCRIPT.licences[1], statements: [true, true, true],
      }
      const before = files(place.checkout)

      const reviewed = await check(place, picture, made(complete))
      expect(reviewed.err).toBe('')
      expect(reviewed.code).toBe(0)
      expect(reviewed.out).toContain('"woodpecker.png" for card 2, Acorn Woodpecker (Melanerpes formicivorus), a bird card')
      expect(row(reviewed, 10)).toEqual({
        verdict: 'pass',
        text: 'Wingsearch-only; 3 boxes ticked; name "Jane Example" (12 characters); link "https://example.org/jane"; '
          + `picture in the issue "${UPLOADED}"`,
      })
      expect(reviewed.out).toContain('Nothing failed.\n')
      // The same issue written with the typographic apostrophe, in the heading and in the box that hold one, is the same issue.
      const curly = await check(place, picture, made(complete, text => text.replaceAll('\'', '\u2019')))
      expect([curly.err, curly.code]).toEqual(['', 0])
      expect(row(curly, 10)).toEqual(row(reviewed, 10))

      // Refused in a sentence that can be quoted in the issue, before the picture is opened.
      const open = await check(place, picture, made({ ...complete, statements: [true, false, true] }))
      expect(open.err).toBe('This box is not ticked: "It is not AI-generated". The picture can only be used when all 3 are.\n')
      expect([open.code, open.out]).toEqual([2, ''])
      const unlicensed = await check(place, picture, made({ ...complete, licence: '' }))
      expect(unlicensed.err).toBe('No licence is chosen. The picture can only be used under one of the two the form offers.\n')
      expect([unlicensed.code, unlicensed.out]).toEqual([2, ''])
      const byHand = await check(place, picture, made(complete, text => text.replace('### Name to show with the picture', '### Credit')))
      expect(byHand.err).toBe('The issue\'s text has no heading "Name to show with the picture": it was not made with the form, or it was changed.\n')
      expect([byHand.code, byHand.out]).toEqual([2, ''])
      const otherBox = (text: string) => text.replace('- [X] It is not AI-generated', '- [X] It is AI-generated')
      const reworded = await check(place, picture, made(complete, otherBox))
      expect(reworded.err).toBe('The boxes under "Your statements" are not the form\'s 3, word for word: the text was changed.\n')
      expect([reworded.code, reworded.out]).toEqual([2, ''])

      expect(changed(before, files(place.checkout))).toEqual([])
    })
  })

  test('a name and a link from a stranger are data: stored as typed, printed in quotes, never a path or a command', async ({ page }) => {
    await inPlace(async place => {
      const picture = await draw(page, place, 'picture.png')
      const before = files(place.checkout)
      const inbox = () => readdirSync(place.inbox).filter(name => !name.startsWith('issue-'))
      const name = '<img src=x onerror=alert(1)>$(touch pwned);`touch pwned` ../../pwned'
      const link = 'https://example.org/?a=$(touch%20pwned)&b=%3Cscript%3E'
      const hostile = issue(place, { name, link })
      const imported = await bring(place, picture, 4, hostile, '--title', 'x; touch pwned')
      expect(imported.err).toBe('')
      expect(imported.code).toBe(0)
      expect(row(imported, 10)).toEqual({ verdict: 'for the eye', text: expect.stringContaining('the name holds characters of markup') })
      expect(row(imported, 10).text).toContain(`name ${JSON.stringify(name)} (${name.length} characters)`)
      expect(records(place)[2].name).toBe(name)
      expect(records(place)[2].link).toBe(link)
      expect(changed(before, files(place.checkout))).toEqual([join(PACK, '2.webp'), RECORDS])
      expect(inbox()).toEqual(['picture.png'])
      expect(existsSync(join(ROOT, 'pwned'))).toBe(false)
      expect(packProblems(place.checkout)).toEqual([])

      // What the eye cannot see is said, and is not printed as it is.
      const mirror = String.fromCodePoint(0x202e)
      // (Another drawing: the first is in the pack by now, and would be found there.)
      const other = await draw(page, place, 'other.png', { shapes: OTHER_BIRD })
      const turned = await check(place, other, issue(place, { bird: 'American Avocet', name: `Jane${mirror}elpmaxE` }))
      expect(turned.code).toBe(0)
      expect(row(turned, 10)).toEqual({
        verdict: 'for the eye', text: expect.stringContaining('the name holds characters that change the direction of text (U+202E)'),
      })
      expect(turned.out).toContain('name "Jane\\u{202e}elpmaxE" (12 characters)')
      expect(turned.out).not.toContain(mirror)

      // What is refused, before any picture is opened.
      const after = files(place.checkout)
      const refused: [Answers | number[], RegExp][] = [
        [{ name: 'x'.repeat(81) }, /The name to credit is 81 characters long; at most 80/],
        [{ name: 'Jane\nExample' }, /under "Name to show with the picture" is more than one line/],
        [{ name: `Jane${String.fromCodePoint(0x1b)}[31m` }, /line break or a control character/],
        [{ link: 'javascript:alert(1)' }, /does not begin with https/],
        [{ link: 'http://example.org/' }, /does not begin with https/],
        [{ link: 'https://user:secret@example.org/' }, /user name or a password/],
        [{ link: 'https://example.org/"onmouseover="alert(1)' }, /not one plain address/],
        [{ link: 'https://example.org/?b=<script>' }, /not one plain address/],
        [{ link: `https://example.org/${'a'.repeat(200)}` }, /at most 200/],
        // 60 characters as typed, and 260 as they would be stored.
        [{ link: `https://example.org/${'ř'.repeat(40)}` }, /60 characters long as typed and 260 as a browser writes it/],
        [{ bird: '../../../etc/passwd' }, /no card of the site goes by that name/],
        [{ bird: 'Dodo' }, /no card of the site goes by that name/],
        [{ licence: 'CC BY-NC 4.0' }, /The licence is not one of the two the form offers: "CC BY-NC 4\.0"/],
        [{ licence: 'CC0 1.0 (public domain)' }, /The licence is not one of the two the form offers/],
        [{ licence: '_No response_' }, /No licence is chosen/],
        [{ picture: `![picture](${UPLOADED})\n\nInk.\n\n### Licence\n\n${SCRIPT.licences[0]}` }, /has the heading "Licence" 2 times/],
        [{ picture: `![picture](${UPLOADED})\n\n### Name to show with the picture\n\nSomeone Else` }, /has the heading "Name to show with the picture" 2 times/],
        // The form's card number is another bird than the form's name: 2 is the Acorn Woodpecker.
        [{ card: '2' }, /the form's card number says card 2, Acorn Woodpecker .* They must be the same card/],
        [{ card: '999999' }, /no bird or hummingbird card with the id "999999" \(from the form's card number\)/],
        [[2], /This box is not ticked: "I'm 13 or over"\. The picture can only be used when all 3 are\./],
        [[0, 1], /These boxes are not ticked: "I made this myself", "It is not AI-generated"\./],
      ]
      for (const [what, says] of refused) {
        const avocet = { bird: 'American Avocet' }
        const ran = await bring(place, other, 6, Array.isArray(what) ? issue(place, avocet, what) : issue(place, { ...avocet, ...what }))
        expect(ran.err, JSON.stringify(what)).toMatch(says)
        expect(ran.code).toBe(2)
        expect(ran.out).toBe('')
      }
      expect(changed(after, files(place.checkout))).toEqual([])
      expect(inbox()).toEqual(['other.png', 'picture.png'])
    })
  })

  test('a name is changed without touching the picture; a take-down removes the picture and its record in one step', async ({ page }) => {
    await inPlace(async place => {
      const empty = files(place.checkout)
      const picture = await draw(page, place, 'picture.png')
      expect((await bring(place, picture, 12, issue(place), '--date', '2026-12-01')).code).toBe(0)
      const imported = files(place.checkout)

      const renamed = await birdArt(['rename', '2', '--name', 'J. E.', '--link', 'https://example.org/je'], place.checkout)
      expect(renamed.err).toBe('')
      expect(renamed.code).toBe(0)
      expect(renamed.out).toContain('Card 2, Acorn Woodpecker: the name was "Jane Example" and is "J. E."; '
        + 'the link was none and is "https://example.org/je".')
      expect(changed(imported, files(place.checkout))).toEqual([RECORDS])
      expect(records(place)[2]).toEqual({
        bird: 'Acorn Woodpecker', scientific: 'Melanerpes formicivorus', name: 'J. E.', link: 'https://example.org/je',
        licence: 'CC-BY-4.0', date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: imported[join(PACK, '2.webp')],
      })
      // A link in other letters is stored as a browser writes it, and the pack still holds together.
      const accented = await birdArt(['rename', '2', '--link', 'https://example.org/umělkyně/obrázky'], place.checkout)
      expect(accented.err).toBe('')
      expect(accented.code).toBe(0)
      expect(records(place)[2].link).toBe('https://example.org/um%C4%9Blkyn%C4%9B/obr%C3%A1zky')
      expect(packProblems(place.checkout)).toEqual([])
      // One that is too long once stored is refused, and nothing is written.
      const beforeLong = files(place.checkout)
      const long = await birdArt(['rename', '2', '--link', `https://example.org/${'キ'.repeat(40)}`], place.checkout)
      expect(long.code).toBe(2)
      expect(long.err).toMatch(/60 characters long as typed and 380 as a browser writes it/)
      expect(changed(beforeLong, files(place.checkout))).toEqual([])
      expect(packProblems(place.checkout)).toEqual([])
      expect((await birdArt(['rename', '2', '--link', 'https://example.org/je'], place.checkout)).code).toBe(0)

      const unnamed = await birdArt(['rename', '2', '--name', 'two\nlines'], place.checkout)
      expect(unnamed.code).toBe(2)
      expect(unnamed.err).toContain('line break or a control character')
      expect(records(place)[2].name).toBe('J. E.')

      const removed = await birdArt(['remove', '2'], place.checkout)
      expect(removed.err).toBe('')
      expect(removed.code).toBe(0)
      expect(removed.out).toContain('Removed: src/assets/cards/birds-community/2.webp and its record '
        + '(Acorn Woodpecker, issue #12, by "J. E.").')
      // The checkout is as it was before the picture came, to the byte.
      expect(files(place.checkout)).toEqual(empty)
      expect(packProblems(place.checkout)).toEqual([])
      const twice = await birdArt(['remove', '2'], place.checkout)
      expect(twice.code).toBe(2)
      expect(twice.err).toContain('Card 2 has no picture in the pack.')
      const elsewhere = await birdArt(['remove', '../../../etc/passwd'], place.checkout)
      expect(elsewhere.code).toBe(2)
      expect(elsewhere.err).toContain('A card id is a whole number')
    })
  })

  test('preview draws the picture on the site\'s own card, from the build', async ({ page }) => {
    await inPlace(async place => {
      const before = files(place.checkout)
      const picture = await draw(page, place, 'picture.png', { ground: 'white', shapes: [[0.5, 0.45, 0.3, 0.24]] })
      // Where the middle of the picture falls on a card that is 800 x 1248 in the preview.
      const middle = (kind: string) => {
        const { size, x, y } = SCRIPT.windows[kind].art
        const height = size * 1.5 * 400 / 624
        return [Math.round(800 * ((1 - size) * x + size * 0.5)), Math.round(1248 * ((1 - height) * y + height * 0.45))]
      }
      for (const [id, kind] of [['2', 'Bird'], ['2000', 'Hummingbird']]) {
        const out = join(place.inbox, `preview-${id}.png`)
        const ran = await birdArt(['preview', picture, '--card', id, '--build', SITE, '--out', out], place.checkout)
        expect(ran.err).toBe('')
        expect(ran.code).toBe(0)
        expect(ran.out).toContain('The plain background (255, 255, 255) was taken out, as the import would.')
        const [across, down] = middle(kind)
        // Left of the drawing and above it the picture is clear, so the card's own paper shows there, not the picture's white.
        const seen = await look(page, readFileSync(out), 'image/png', [[across, down], [across + 180, down], [across, down - 380]])
        expect([seen.width, seen.height], `the card of ${kind}`).toEqual([800, 1248])
        expect(near(seen.at[0], [...BLUE, 255]), `the middle of the drawing on the ${kind} card: ${seen.at[0]}`).toBe(true)
        expect(near(seen.at[1], [...BLUE, 255]), `${seen.at[1]}`).toBe(true)
        expect(near(seen.at[2], [...BLUE, 255]), 'above the drawing').toBe(false)
      }
      expect(changed(before, files(place.checkout)), 'a preview writes its one picture and nothing else').toEqual([])
      expect(readdirSync(place.inbox).sort()).toEqual(['picture.png', 'preview-2.png', 'preview-2000.png'])

      // Not told where to write, it writes to a new folder of the temporary one and says where:
      // not into the folder it was started in, which is the repository here, where "git add"
      // would take a stranger's picture.
      const here = () => readdirSync(ROOT).filter(name => /preview/i.test(name) && name.endsWith('.png'))
      const inRoot = here()
      const ran = await birdArt(['preview', picture, '--card', '2', '--build', SITE], place.checkout)
      expect(ran.err).toBe('')
      expect(ran.code).toBe(0)
      const target = /^Preview of "picture\.png" on .*: (.+)$/m.exec(ran.out)?.[1]
      expect(target, ran.out).toBeTruthy()
      try {
        expect(basename(target)).toBe('card-2.png')
        expect(basename(dirname(target))).toMatch(/^bird-art-preview-/)
        expect(resolve(dirname(dirname(target)))).toBe(resolve(tmpdir()))
        expect(relative(ROOT, target).startsWith('..'), `${target} is outside the repository`).toBe(true)
        expect(readFileSync(target).equals(readFileSync(join(place.inbox, 'preview-2.png')))).toBe(true)
        // The folder is this user's alone.
        if (process.platform !== 'win32') expect(statSync(dirname(target)).mode & 0o077).toBe(0)
      } finally {
        if (target && /^bird-art-preview-/.test(basename(dirname(target)))) rmSync(dirname(target), { recursive: true, force: true })
      }
      expect(here()).toEqual(inRoot)
      expect(changed(before, files(place.checkout))).toEqual([])
    })
  })

  test('one of the site\'s own pictures is found among them, and a check writes nothing into the repository', async ({ page }) => {
    await inPlace(async place => {
      const state = () => [readFileSync(join(ROOT, RECORDS), 'utf8'), readdirSync(join(ROOT, PACK))]
      const before = state()
      // The repository itself this time, read only: the lossless master of the Acorn Woodpecker's own picture.
      const own = await birdArt(['check', join('src', 'assets', 'cards', 'birds', '2.png'), '--issue-body', issue(place)])
      expect(own.code).toBe(1)
      expect(row(own, 4)).toEqual({ verdict: 'FAIL', text: expect.stringMatching(/^it is one of the site's own pictures again: birds\/2\.webp \(/) })
      expect(row(own, 1).verdict).toBe('FAIL')

      const drawn = await birdArt(['check', await draw(page, place, 'drawn.png'), '--issue-body', issue(place)])
      expect(row(drawn, 4)).toEqual({ verdict: 'pass', text: expect.stringMatching(/^compared with [\d,]{5,} pictures; the closest is birds/) })
      expect(state()).toEqual(before)
    })
  })

  test('the browser that reads a picture is in Chromium\'s sandbox where that starts; where not, the command says so', async ({ page }) => {
    test.skip(process.platform === 'win32', 'reads the machine\'s list of processes with ps')
    // Whether the sandbox starts on this machine at all, found out without the script.
    const starts = await chromium.launch({ chromiumSandbox: true }).then(async browser => {
      try {
        return await (await browser.newPage()).evaluate(() => true)
      } finally {
        await browser.close()
      }
    }, () => false)

    await inPlace(async place => {
      const picture = await draw(page, place, 'picture.png')
      // The same picture with its data overwritten: the header is whole, so the browser is
      // opened and handed the file, and its decoder cannot read it.
      const spoilt = join(place.inbox, 'spoilt.png')
      const bytes = readFileSync(picture)
      const data = bytes.indexOf('IDAT', 0, 'latin1')
      bytes.fill(0x55, data + 4, data + 4 + bytes.readUInt32BE(data - 4))
      writeFileSync(spoilt, bytes)
      // Three checks in a process of their own: one with the browser as the script opens it, and
      // two with the browser opened without its sandbox, of which the second is given the file
      // that does not decode. While each is open, the browser's processes are read from the
      // machine's list: every process that descends from this one.
      const { runs }: { runs: Opened[] } = beside(`
        import { execFileSync } from 'node:child_process'
        import { readFileSync } from 'node:fs'
        import { NO_SANDBOX, run } from './scripts/bird-art/bird-art.mjs'
        import { openCodec } from './scripts/bird-art/browser.mjs'
        const [picture, spoilt, body, checkout] = process.argv.slice(1)
        function processes() {
          const listed = execFileSync('ps', ['-e', '-ww', '-o', 'pid=,ppid=,args='], { encoding: 'utf8', maxBuffer: 1 << 28 })
          const all = listed.split('\\n').map(text => /^\\s*(\\d+)\\s+(\\d+)\\s+(.*)$/.exec(text)).filter(Boolean)
            .map(([, pid, parent, args]) => ({ pid, parent, args }))
          const under = pid => all.filter(one => one.parent === pid).flatMap(one => [one, ...under(one.pid)])
          // The browser is the process under this one that was given the rule about host names;
          // the processes it started are under it, the one that decodes among them.
          const mine = under(String(process.pid))
          const browser = mine.find(one => one.args.includes('--host-resolver-rules') && !one.args.includes('--type='))
          return [browser, ...under(browser.pid)].map(one => {
            let seccomp = null
            // Linux's own account of the process: 2 when system calls are filtered, which the sandbox does to a renderer.
            try { seccomp = /^Seccomp:\\s*(\\d)/m.exec(readFileSync('/proc/' + one.pid + '/status', 'utf8'))?.[1] ?? null } catch {}
            const type = /--type=([\\w-]+)/.exec(one.args)?.[1] ?? 'browser'
            return { type, unconfined: one.args.includes('--no-sandbox'), seccomp }
          })
        }
        const runs = []
        for (const [options, file] of [[undefined, picture], [{ sandbox: false }, picture], [{ sandbox: false }, spoilt]]) {
          const lines = []
          let state
          const ended = await run(['check', file, '--issue-body', body, '--checkout', checkout], {
            out: text => lines.push(text),
            open: async () => {
              const codec = await openCodec(options)
              state = { sandboxed: codec.sandboxed, seen: processes() }
              return codec
            },
          }).then(code => ({ code, refused: null }), error => ({ code: null, refused: error.message }))
          const said = lines.filter(text => text === NO_SANDBOX).length
          runs.push({ ...ended, said, first: lines[0] === NO_SANDBOX, lines: lines.length, ...state })
        }
        console.log(JSON.stringify({ runs }))`, picture, spoilt, issue(place), place.checkout)

      const [asOpened, without, undecoded] = runs
      for (const one of runs) {
        expect(one.seen.map(process => process.type), 'the browser and the process that decodes are among them')
          .toEqual(expect.arrayContaining(['browser', 'renderer']))
      }
      expect([asOpened.refused, asOpened.code, without.refused, without.code]).toEqual([null, 0, null, 0])
      // As the script opens it: in the sandbox exactly where the sandbox starts.
      expect(asOpened.sandboxed).toBe(starts)
      expect(asOpened.seen.filter(process => process.unconfined), 'processes started with --no-sandbox')
        .toEqual(starts ? [] : asOpened.seen)
      expect([asOpened.said, asOpened.first]).toEqual(starts ? [0, false] : [1, true])
      if (starts && process.platform === 'linux') {
        expect(asOpened.seen.filter(process => process.type === 'renderer').map(process => process.seccomp)).toEqual(['2'])
      }
      // Opened without it, the browser says so of itself, and the command says it once, before
      // anything else: before the browser has the file.
      expect(without.sandboxed).toBe(false)
      expect(without.seen.filter(process => !process.unconfined)).toEqual([])
      expect([without.said, without.first]).toEqual([1, true])
      expect(without.lines).toBeGreaterThan(1)
      // The file the decoder cannot read was handed to a decoder that was not confined. The
      // command refuses the file, and the line is all it has said: it is the file the line is for.
      expect(undecoded.refused).toMatch(/begins as a PNG and cannot be decoded as one/)
      expect(undecoded.sandboxed).toBe(false)
      expect(undecoded.seen.filter(process => !process.unconfined)).toEqual([])
      expect([undecoded.said, undecoded.first, undecoded.lines]).toEqual([1, true, 1])
      expect(SCRIPT.noSandbox).toMatch(/runs without Chromium's sandbox/)

      // The command as the maintainer runs it says the same as the browser it opened, for the
      // picture and for the file that is refused.
      const ran = await check(place, picture, issue(place))
      expect(ran.err).toBe('')
      expect(ran.out.startsWith(SCRIPT.noSandbox + '\n')).toBe(!starts)
      const refused = await check(place, spoilt, issue(place))
      expect(refused.code).toBe(2)
      expect(refused.err).toMatch(/begins as a PNG and cannot be decoded as one/)
      expect(refused.out).toBe(starts ? '' : SCRIPT.noSandbox + '\n')
    })
  })

  test('the browser the script works in can ask no server for anything', async () => {
    // "A server" is one this test starts on the same machine and counts requests on: nothing
    // leaves the machine whether the script's browser refuses the request or not.
    const asked: string[] = []
    const server = createServer((request, response) => {
      asked.push(request.url)
      response.end('answered')
    })
    await new Promise<void>(listening => server.listen(0, '127.0.0.1', listening))
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
      const result = beside(`
        import { openCodec } from './scripts/bird-art/browser.mjs'
        const codec = await openCodec()
        const fetched = await codec.page.evaluate(url => fetch(url).then(() => 'answered', () => 'refused'), process.argv[1])
        const drawn = await codec.page.evaluate(url => new Promise(done => {
          Object.assign(new Image(), { onload: () => done('answered'), onerror: () => done('refused'), src: url + 'picture.png' })
        }), process.argv[1])
        const closed = await codec.close().then(() => 'closed without a word', error => error.message)
        console.log(JSON.stringify({ fetched, drawn, attempted: codec.attempted, closed }))`, url)
      expect(result).toEqual({
        fetched: 'refused', drawn: 'refused', attempted: [url, `${url}picture.png`],
        closed: expect.stringContaining(`The browser tried to ask for ${url}`),
      })
      expect(asked).toEqual([])
    } finally {
      await new Promise(closed => server.close(closed))
    }
  })
})

// Not the script but the build: the pack's folder is kept in the repository by an empty file,
// which angular.json keeps out of the build by name (Angular leaves such a file out by itself
// only at the top of an assets folder). What reaches the build is the pack's pictures and the
// credit file, and nothing else.
test('the pack reaches the build as its pictures and its credit file, without the file that keeps its folder', async ({ isMobile }) => {
  test.skip(isMobile, 'the build is the same at both sizes')
  expect(existsSync(join(ROOT, PACK, '.gitkeep')), 'the folder is kept by a .gitkeep').toBe(true)
  const built = Object.keys(files(SITE))
  expect(built.length).toBeGreaterThan(1000)
  expect(built.filter(path => basename(path).startsWith('.git'))).toEqual([])
  expect(readFileSync(join(SITE, 'ngsw.json'), 'utf8')).not.toContain('.gitkeep')
  // The credit file is served as it is in the repository, and the folder holds one picture for each of its records.
  const credits = readFileSync(join(ROOT, RECORDS))
  expect(readFileSync(join(SITE, 'assets', 'data', 'community-art.json')).equals(credits)).toBe(true)
  const folder = join('assets', 'cards', 'birds-community')
  expect(built.filter(path => dirname(path) === folder).sort())
    .toEqual(Object.keys(JSON.parse(credits.toString()).pictures).map(id => join(folder, `${id}.webp`)).sort())
})

// The script's numbers for what a card prints over its picture were measured on the built site.
// This measures them again on the build under test, at both window sizes, so that a change to a
// card's layout fails here and not in a maintainer's review of a picture.
test('a card prints over its bird picture where the import script says it does', async ({ page }) => {
  for (const [id, kind, tag, classes] of [
    ['2', 'Bird', 'app-bird-card', { 'the habitat box': '.grey-square', 'the name box': '.title-border', 'the power': '.power-row' }],
    ['2000', 'Hummingbird', 'app-hummingbird-card', {
      'the group box': '.green-square', 'the name box': '.title-border', 'the two symbols': '.lower-column',
    }],
  ] as [string, string, string, Record<string, string>][]) {
    await page.goto(`card/${id}`)
    const wrapper = page.locator(`.card-detail-panel ${tag} .content-wrapper`)
    await wrapper.waitFor()
    await page.evaluate(() => document.fonts.ready)
    const measured = await wrapper.evaluate((element, selectors) => {
      const card = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      const box = (selector: string) => {
        const part = element.querySelector(selector).getBoundingClientRect()
        return {
          left: (part.left - card.left) / card.width, right: (part.right - card.left) / card.width,
          top: (part.top - card.top) / card.height, bottom: (part.bottom - card.top) / card.height,
        }
      }
      return {
        shape: card.height / card.width, size: style.backgroundSize, position: style.backgroundPosition, picture: style.backgroundImage,
        boxes: Object.fromEntries(Object.entries(selectors).map(([what, selector]) => [what, box(selector)])),
        upperRow: box('.upper-row').bottom,
        wingspan: element.querySelector('.wingspan-value')
          ? { ...box('.wingspan-icon'), top: box('.wingspan-value').top } : null,
      }
    }, classes)

    const window = SCRIPT.windows[kind]
    expect(measured.picture, 'the picture is a background of the card').toContain(`/${id}.webp`)
    expect(measured.shape).toBeCloseTo(624 / 400, 2)
    expect(measured.size).toBe(`${Math.round(window.art.size * 100)}% auto`)
    expect(measured.position).toBe(`${window.art.x * 100}% ${window.art.y * 100}%`)
    // Half a percent of the card: two pixels of the 400 a panel's card is wide.
    const same = (found: Box, written: Box, what: string) => {
      for (const side of ['left', 'right', 'top', 'bottom']) {
        // The power runs to the card's lower edge in the script's numbers; the row itself ends above the footer.
        if (what === 'the power' && side === 'bottom') continue
        expect(Math.abs(found[side] - written[side]), `${kind} card, ${what}, ${side}: ${found[side]} on the page`).toBeLessThan(0.005)
      }
    }
    for (const written of [...window.hidden, ...(kind === 'Hummingbird' ? window.marks : [])]) {
      same(measured.boxes[written.what], written, written.what)
    }
    if (kind === 'Bird') {
      same(measured.wingspan, window.marks[0], 'the wingspan')
      expect(Math.abs(measured.upperRow - window.nameRow)).toBeLessThan(0.005)
      expect(Math.abs(measured.boxes['the power'].top - window.below)).toBeLessThan(0.005)
    } else {
      expect(Math.abs(measured.boxes['the name box'].bottom - window.nameRow)).toBeLessThan(0.005)
    }
  }
})
