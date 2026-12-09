import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test, expect } from './fixtures'

// The site's logo is one drawing, scripts/images/logo.svg, and every file that shows it (the icons
// of the installed app and the tab's icon) is made of it by scripts/images/pwa-icons.mjs, which
// reads the drawing's shapes and draws them itself. test/pwa-icons.test.mjs holds each file to the
// script, byte for byte. That says nothing of whether the script reads the drawing as a browser
// does, and a browser is the one other program here that draws an SVG. So this takes each file
// of the build, as this browser decodes it, and the drawing, as this browser draws it, and holds
// the two to each other pixel for pixel.
//
// A browser smooths an edge in coarse steps: drawn at the file's own size, its picture is up to
// 64 of 255 away from the script's at single pixels along the curves, and nowhere else. So the
// browser draws the drawing FINER times as wide and a pixel is the plain average of its finer
// pixels, which is what the script's pixel is as well. Measured that way on 9 Dec 2026, the
// largest difference of any channel at any pixel was 13 (in the icon of 512 px for any purpose)
// and 7 or less in the seven other pictures. LIMIT is less than twice that. A shape that the
// script drew a quarter of a pixel off, left out or gave another colour is past it: the test
// tries that on itself below.
//
// It asks the tests' server for nothing: the files are read from the build's folder and handed to
// the page as bytes. A page under test cannot fetch the tab's icon at all: where a context has a
// route, as every test's has, Playwright ends a request for a favicon.ico before it is sent.
const ROOT = join(__dirname, '..')
const SITE = resolve(ROOT, process.env.E2E_SITE || 'dist/wingsearch')
const FINER = 8
const LIMIT = 24

// The script's own names and numbers, so that nothing is written down twice.
interface Script {
  logo: string, folder: string, tab: string, tabSizes: number[], tabScale: [number, number]
  icons: { name: string, size: number, scale: [number, number] }[]
}
const SCRIPT: Script = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
  import { FAVICON, FOLDER, ICONS, LOGO, TAB } from './scripts/images/pwa-icons.mjs'
  const inBuild = path => path.replace(/^src\\//, '')
  const script = { logo: LOGO, folder: inBuild(FOLDER), tab: inBuild(FAVICON), tabSizes: TAB.sizes, tabScale: TAB.scale, icons: ICONS }
  console.log(JSON.stringify(script))
`], { cwd: ROOT, encoding: 'utf8' }))

/**
 * The pictures of an .ico file, each as an .ico file of its own with the picture's bytes unchanged.
 * A browser shows a page the largest picture of such a file and no other.
 */
function tabPictures(ico: Buffer): { size: number, bytes: Buffer }[] {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const entry = ico.subarray(6 + 16 * i, 22 + 16 * i), length = entry.readUInt32LE(8), at = entry.readUInt32LE(12)
    const head = Buffer.alloc(22)
    head.writeUInt16LE(1, 2)
    head.writeUInt16LE(1, 4)
    entry.copy(head, 6)
    head.writeUInt32LE(head.length, 18)
    return { size: entry[0], bytes: Buffer.concat([head, ico.subarray(at, at + length)]) }
  })
}

interface Look { file: string, type: string, shapes: string, ground: string, k: number, finer: number }
interface Seen { width: number, height: number, clear: number, largest: number }

/**
 * In the page: a file as the browser decodes it, against the drawing's shapes as it draws them
 * on their ground, `k` times their size about the middle.
 */
async function look({ file, type, shapes, ground, k, finer }: Look): Promise<Seen> {
  const picture = async (src: string) => {
    const image = new Image()
    image.src = src
    await image.decode()
    return image
  }
  const canvas = (width: number) => {
    const made = document.createElement('canvas')
    made.width = made.height = width
    return made.getContext('2d', { willReadFrequently: true })
  }
  const theirs = await picture(`data:${type};base64,${file}`), size = theirs.naturalWidth
  const shown = canvas(size)
  shown.drawImage(theirs, 0, 0)
  const pixels = shown.getImageData(0, 0, size, size).data
  const wide = size * finer, fine = canvas(wide)
  fine.fillStyle = ground
  fine.fillRect(0, 0, wide, wide)
  const drawing = await picture('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(shapes))
  fine.drawImage(drawing, (wide - wide * k) / 2, (wide - wide * k) / 2, wide * k, wide * k)
  const drawn = fine.getImageData(0, 0, wide, wide).data
  let largest = 0, clear = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4
      if (pixels[at + 3] !== 255) clear++
      for (let c = 0; c < 3; c++) {
        let sum = 0
        for (let dy = 0; dy < finer; dy++) {
          const row = ((y * finer + dy) * wide + x * finer) * 4 + c
          for (let dx = 0; dx < finer; dx++) sum += drawn[row + dx * 4]
        }
        largest = Math.max(largest, Math.abs(Math.round(sum / (finer * finer)) - pixels[at + c]))
      }
    }
  }
  return { width: theirs.naturalWidth, height: theirs.naturalHeight, clear, largest }
}

test('each file of the logo in the build is what this browser draws of the drawing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'once: the files and the drawing are the same for a phone')
  const text = readFileSync(join(ROOT, SCRIPT.logo), 'utf8')
  // The drawing begins with its ground, a square of one colour; what follows are its shapes.
  const groundLine = /^ *<rect width="512" height="512" fill="(#[0-9a-f]{6})"\/>\n/m.exec(text)
  expect(groundLine, `${SCRIPT.logo} begins with its ground`).not.toBeNull()
  const shapes = text.replace(groundLine[0], ''), ground = groundLine[1]

  const inTab = tabPictures(readFileSync(join(SITE, SCRIPT.tab)))
  expect(inTab.map(picture => picture.size), `the pictures of ${SCRIPT.tab}`).toEqual(SCRIPT.tabSizes)
  const pictures = [
    ...SCRIPT.icons.map(({ name, size, scale }) => ({
      what: `${SCRIPT.folder}/${name}`, type: 'image/png', bytes: readFileSync(join(SITE, SCRIPT.folder, name)), size, scale,
    })),
    ...inTab.map(({ size, bytes }) => ({
      what: `${SCRIPT.tab}, its picture of ${size} px`, type: 'image/x-icon', bytes, size, scale: SCRIPT.tabScale,
    })),
  ]
  const seenIn = (picture: typeof pictures[number], drawing: string) => page.evaluate(look, {
    file: picture.bytes.toString('base64'), type: picture.type, shapes: drawing, ground,
    k: picture.scale[0] / picture.scale[1], finer: FINER,
  })
  for (const picture of pictures) {
    const seen = await seenIn(picture, shapes)
    expect([seen.width, seen.height], `${picture.what}: its size as the browser decodes it`).toEqual([picture.size, picture.size])
    expect(seen.clear, `${picture.what}: pixels that are not opaque`).toBe(0)
    expect(seen.largest, `${picture.what}: the largest difference of a channel at one pixel from what the browser draws of ${SCRIPT.logo}`)
      .toBeLessThanOrEqual(LIMIT)
  }

  // The look finds a file that is not the drawing's: the same files against the drawing with its
  // eye a quarter of a unit to the right (a quarter of a pixel in the largest icon), with its beak
  // left out, and with its wing in the body's colour.
  const moved = shapes.replace('<circle cx="346" cy="190"', '<circle cx="346.25" cy="190"')
  const noBeak = shapes.replace(/^ *<path fill="#ff9439"[^\n]*\n/m, '')
  const brownWing = shapes.replace('<path fill="#26a69a" d="M272 222', '<path fill="#62430f" d="M272 222')
  for (const other of [moved, noBeak, brownWing]) expect(other).not.toBe(shapes)
  const icon = (name: string) => pictures.find(picture => picture.what.endsWith(name))
  const large = icon('512-maskable-perch.png'), small = icon('192-maskable-perch.png'), tab = icon('picture of 48 px')
  expect((await seenIn(large, moved)).largest, 'the eye a quarter of a pixel off').toBeGreaterThan(LIMIT)
  expect((await seenIn(small, noBeak)).largest, 'no beak').toBeGreaterThan(2 * LIMIT)
  expect((await seenIn(small, brownWing)).largest, 'a wing in the body\'s colour').toBeGreaterThan(2 * LIMIT)
  expect((await seenIn(tab, noBeak)).largest, 'no beak, in the tab\'s icon').toBeGreaterThan(2 * LIMIT)
})
