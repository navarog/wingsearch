// The site's logo, in every place it stands: the icons of the installed app (what a phone puts on
// its home screen and on the splash when the site is installed) and the tab's icon. The icons are
// named by src/manifest.webmanifest and, for iOS, by the `apple-touch-icon` link of src/index.html;
// the tab's icon is src/favicon.ico. scripts/images/pwa-icons.mjs makes them all from one drawing,
// scripts/images/logo.svg: a round bird sitting on a search field, on a ground of its own.
//
//   npm run test:data
//
// Until December 2026 the logo was a black shape on nothing, and every icon of the manifest was
// that logo on a transparent ground and said `"purpose": "maskable"` alone. A browser lays a
// maskable icon's transparent pixels "onto a solid fill (e.g., white) of the user agent's choice"
// (W3C, Web Application Manifest, "Icon masks and safe zone", https://www.w3.org/TR/appmanifest/),
// so on a fill that is dark the logo was one black shape. Chromium found no icon it could take for
// any other purpose (`manifest-missing-suitable-icon`), and iOS took none either: it shows a
// manifest icon only "when either "purpose": "any" is present or the "purpose" key isn't present at
// all" (Apple, Safari 15.4 Release Notes), and the page named no `apple-touch-icon`.
//
// So this holds every icon a platform can take to being opaque, on the one ground the manifest
// names, with the drawing where a mask cannot cut it. And it holds every place of the logo to the
// drawing: each file is what the script makes of the drawing, the drawing is a plain one (shapes in
// flat colours and nothing else), and no file is one of the logo the site had before.
// Nothing here was seen on a phone: these are the documents' rules, read from the files.
//
// The tab's icon is the other way round. A tab strip is light in one browser and dark in the next,
// and a square of the drawing's ground sits on neither, so the tab's icon has no ground: its four
// corners are clear in each of its three pictures, and nothing shows beside the drawing's shapes
// and the outline about them. The outline is what tells the brown bird from a dark strip, and this
// holds each picture to being told on a light strip and on a dark one alike. The strips' colours
// here are approximations of a browser's two themes: no tab strip was measured.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { FAVICON, FOLDER, ICONS, LOGO, TAB, compose, drawing, drawn, ico, make, onNothing } from '../scripts/images/pwa-icons.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = file => readFileSync(join(root, file), 'utf8')
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

// The sizes a manifest is asked for today: "For Chromium, you must provide at least a 192x192 pixel
// icon and a 512x512 pixel icon" (web.dev, "Add a web app manifest"), and "Maskable icons should be
// 512 by 512 at least" (web.dev, Learn PWA, "Web app manifest"), which also calls the other Android
// sizes "no longer necessary". Each size is there for both purposes, so that a browser that wants
// one of them finds it in the purpose it takes.
const SIZES = [192, 512]
// One purpose an entry, two entries for two files: "We don't recommend using multiple purposes for
// maskable icons" (web.dev, "Adaptive icon support in PWAs with maskable icons"). A maskable picture
// keeps the drawing small; shown unmasked it is a small drawing with a wide margin.
const PURPOSES = ['any', 'maskable']
// "The icon is 180x180 pixels or 192x192 pixels" and "The background of the icon is not transparent"
// (Chrome for Developers, Lighthouse, "Does not provide a valid apple-touch-icon").
const TOUCH_SIZE = 180
// The safe zone of a maskable icon: a circle about its middle with a radius of two fifths of its width.
const SAFE = 0.4
// The tab's icon is one file of three pictures, in the sizes it had with the logo before.
const TAB_SIZES = [16, 32, 48]
// What a tab's icon lies on: an active tab and the strip behind the tabs, in a browser's light theme
// and in its dark one. Approximations, written down from what such themes use; no strip was measured.
const STRIPS = { 'a light tab': '#ffffff', 'a light tab strip': '#dee1e6', 'a dark tab': '#35363a', 'a dark tab strip': '#202124' }
// A ground darker than any of those: pure black. In the picture of 16 px the outline is 0.8 of a
// pixel wide, so the pixel beside the bird is part outline and part ground, and the measure falls
// as the ground gets darker. On the darkest strip above it is 0.11 over the line of 3 to 1, and on
// black it is under it. Both numbers are written here and in the guide ("The site's logo"), so
// that nobody takes the icon for more than it is, and whoever changes the outline's width or the
// drawing's size in the tab (TAB in the script) meets them: a heavier outline that is over the
// line on black puts black among the strips above, and these two numbers go.
const AT_16_PX = { 'a dark tab strip': '3.11', black: '2.96' }
// The icons of the installed app and the manifest, byte for byte, as they were when the tab's icon
// lost its square ground: that change was the tab's alone. Whoever changes an icon of the
// installed app, or the manifest, changes its line here with it, on purpose.
const APP_FILES = {
  'src/assets/icons/pwa/180-apple-touch-icon-perch.png': 'a7a433dcfffe89fb2ad717217aeb2d6b247e83fb5166b22364c2947987fb53a8',
  'src/assets/icons/pwa/192-any-perch.png': '89e6cac4d607afb353c7e9ec303db14595f287331105033373902fba153d273b',
  'src/assets/icons/pwa/192-maskable-perch.png': 'a912fbe75407e5df4ff31ac7a27186769f383d0190584d690f400cdcc1b662a7',
  'src/assets/icons/pwa/512-any-perch.png': '8723d50d3da7b391df2845cf631321a7e195d1b904e1a7cd68b9d2c7353b15f8',
  'src/assets/icons/pwa/512-maskable-perch.png': '86f4af4948c13b9b606f4908ec188cc7b12136e303a89aaa7ee9c3009a8ddd34',
  'src/manifest.webmanifest': '594fbd2553487ddb4ff2a2816680ea7e5868d5ca3a465a5e3e5e3372551bbe5e',
}
// The drawing that was chosen, byte for byte: it is shown as it was chosen and not drawn anew.
// Whoever changes the drawing changes this line with it, on purpose.
const CHOSEN = 'a99832e3eb87a9e7ad370ff8eeb12ec6bbc5f08d75c9ec90325fedd5d1e4adca'
// The files of the logo the site had before, by their SHA-256.
const BEFORE = JSON.parse(read('scripts/images/logo-before.json')).files

/** Every picture file that could be a logo's (a PNG or an .ico) under a folder of the repository, as paths from the root. */
function pictures(folder) {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry => {
    const path = `${folder}/${entry.name}`
    return entry.isDirectory() ? pictures(path) : /\.(?:png|ico)$/.test(entry.name) ? [path] : []
  })
}

/**
 * Every file under `folder` that has the bytes of `drawing`, whatever its name, as paths from `base`.
 * A file's length is asked first, so that no file is read that cannot be the drawing.
 */
function copies(drawing, folder, base = root) {
  return readdirSync(join(base, folder), { withFileTypes: true }).flatMap(entry => {
    const path = `${folder}/${entry.name}`
    if (entry.isDirectory()) return copies(drawing, path, base)
    return entry.isFile() && statSync(join(base, path)).size === drawing.length && readFileSync(join(base, path)).equals(drawing) ? [path] : []
  })
}

/** The repository as this test reads it. The tests below ask the same of copies with one fault each. */
function repository() {
  const files = new Map() // a file is read once, so that what was found in its bytes can be kept for them
  return {
    manifest: JSON.parse(read('src/manifest.webmanifest')),
    page: read('src/index.html'),
    angular: JSON.parse(read('angular.json')),
    /** The bytes of a file under src/, or null. */
    file: name => {
      if (!files.has(name)) files.set(name, existsSync(join(root, 'src', name)) ? readFileSync(join(root, 'src', name)) : null)
      return files.get(name)
    },
    /** The PNG files of the icons' folder, by name. */
    folder: readdirSync(join(root, FOLDER)).filter(name => name.endsWith('.png')),
    /** The drawing, as text. */
    source: read(LOGO),
    /** What the script makes of the drawing, by path. */
    made: make(root),
    /** Every PNG and .ico under src/ and beside the script, with its SHA-256. */
    hashes: new Map([...pictures('src'), ...pictures('scripts/images')].map(path => [path, sha256(readFileSync(join(root, path)))])),
    /** Every file under src/ that is the drawing itself, byte for byte, under whatever name. */
    copies: copies(readFileSync(join(root, LOGO)), 'src'),
  }
}

// A glob of an `assets` entry of angular.json as a pattern, as far as these lines need it.
function globToRegex(glob) {
  const name = part => part.replace(/\[!?[^\]]+\]|[.+^${}()|[\]\\*?]/g,
    m => m === '*' ? '[^/]*' : m === '?' ? '[^/]' : m.length > 1 ? m.replace(/^\[!/, '[^') : `\\${m}`)
  const parts = glob.split('/')
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1
    if (part === '**') return last ? '.*' : '(?:.+\\/)?'
    return name(part) + (last ? '' : '\\/')
  }).join('') + '$')
}
/** Whether a list of `assets` copies a file of src/assets (a path inside that folder) into the build. */
const ships = (assets, file) => assets.some(line => typeof line === 'object' && line.input === 'src/assets'
  && globToRegex(line.glob).test(file) && !(line.ignore || []).some(left => globToRegex(left).test(file)))
/** Every list of `assets` a build can be made with: the build's own and each configuration's. */
function assetLists(angular) {
  const build = angular.projects.wingsearch.architect.build
  return [['the build', build.options.assets], ...Object.entries(build.configurations || {})
    .filter(([, c]) => c.assets).map(([name, c]) => [`the configuration ${name}`, c.assets])]
}

const hex = text => /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text)?.slice(1).map(pair => parseInt(pair, 16)) ?? null
/** How bright a colour is, and how far two are apart, as WCAG 2 reckons it. */
const light = ([r, g, b]) => [r, g, b].map(c => c / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)

/**
 * What is wrong with one picture of the logo: RGBA, a square of `size` that should stand on `ground`.
 * `behind` is who puts a colour of their own behind a pixel that is not opaque.
 */
function pictureFaults(what, picture, size, ground, { masked, behind }) {
  const faults = []
  if (picture.width !== size || picture.height !== size) {
    return [`${what}: is ${picture.width}x${picture.height}, and its entry says ${size}x${size}`]
  }
  let clear = 0, pastZone = 0, seen = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4, pixel = [picture.data[at], picture.data[at + 1], picture.data[at + 2]]
      if (picture.data[at + 3] !== 255) clear++
      const onGround = pixel.every((c, i) => c === ground[i])
      if (!onGround && Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > SAFE * size) pastZone++
      if (!onGround && contrast(pixel, ground) >= 3) seen++
    }
  }
  if (clear) faults.push(`${what}: ${clear} pixel(s) are not opaque. ${behind} puts a colour of its own behind them, and the drawing was chosen on its own ground`)
  if (masked && pastZone) {
    faults.push(`${what}: ${pastZone} pixel(s) outside the safe zone (a circle about the middle with a radius of ${SAFE} of the width) are not the ground's colour: a mask may cut the drawing there`)
  }
  // The drawing has to be seen on its ground. Its brown is what tells it from the ground (the bird's
  // body, the field's rim); its beak and its teal are close to the ground and are not counted.
  if (seen < size * size / 20) {
    faults.push(`${what}: the drawing does not stand out from the ground (${seen} of ${size * size} pixels are 3 to 1 or more away from it)`)
  }
  return faults
}

/** What was found in a file's bytes, kept for those bytes and that question: the faults below ask the same of the same file many times. */
const answers = new WeakMap()
function once(bytes, question, find) {
  if (!answers.has(bytes)) answers.set(bytes, new Map())
  const kept = answers.get(bytes)
  if (!kept.has(question)) kept.set(question, find())
  return kept.get(question)
}

/** What is wrong with one icon file: `bytes` of a PNG that should be a square of `size` on `ground`. */
function iconFaults(what, bytes, size, ground, { masked }) {
  if (!bytes) return [`${what}: there is no such file`]
  return once(bytes, [what, size, ground, masked].join(), () => {
    let picture
    try { picture = PNG.sync.read(bytes) } catch (error) { return [`${what}: not a PNG that can be read (${error.message})`] }
    return pictureFaults(what, picture, size, ground, { masked, behind: 'A platform' })
  })
}

/**
 * The pictures of an .ico file, each as RGBA from its top line down. This test's own reading of the
 * format, beside the script's: a picture is a PNG or a plain bitmap of 32 bits a pixel.
 */
function tabPictures(bytes) {
  if (bytes.length < 6 || bytes.readUInt16LE(0) !== 0 || bytes.readUInt16LE(2) !== 1) throw new Error('it does not begin as an .ico file')
  return Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i
    const body = bytes.subarray(bytes.readUInt32LE(entry + 12), bytes.readUInt32LE(entry + 12) + bytes.readUInt32LE(entry + 8))
    if (body.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return PNG.sync.read(body)
    if (body.readUInt32LE(0) !== 40 || body.readUInt16LE(14) !== 32 || body.readUInt32LE(16) !== 0) {
      throw new Error(`its picture ${i + 1} is neither a PNG nor a plain bitmap of 32 bits a pixel`)
    }
    const width = body.readInt32LE(4), height = body.readInt32LE(8) / 2 // the height counts the mask's lines too
    const data = Buffer.alloc(width * height * 4)
    for (let y = 0; y < height; y++) { // the lowest line first, and blue before red
      for (let x = 0; x < width; x++) {
        const from = 40 + ((height - 1 - y) * width + x) * 4, to = (y * width + x) * 4
        data.set([body[from + 2], body[from + 1], body[from], body[from + 3]], to)
      }
    }
    return { width, height, data }
  })
}

/**
 * The drawing's shapes alone, without an outline, as large as they are in a picture of the tab's
 * icon `size` pixels wide: RGBA, or null where the script does not read the drawing. Drawing the
 * shapes takes the longest, so they are drawn once for a text.
 */
const shapesDrawn = new Map()
function shapesInTab(source, size) {
  if (!shapesDrawn.has(source)) {
    let picture = null
    try { picture = drawn(drawing(source).areas) } catch { /* the drawing's own faults say why */ }
    shapesDrawn.set(source, picture)
  }
  const picture = shapesDrawn.get(source)
  return picture && onNothing(picture, size, size * TAB.scale[0] / TAB.scale[1])
}

/** A pixel of a picture (RGBA) as it is seen on a ground. */
const seenOn = (data, at, ground) => [0, 1, 2].map(c => Math.round((data[at + c] * data[at + 3] + ground[c] * (255 - data[at + 3])) / 255))

/**
 * How far the drawing's outer edge is from what is around it, in a picture of the tab's icon as
 * it is seen on a ground: for every pair of neighbouring pixels of which one is the shapes' (they
 * cover half of it or more) and the other is not, how far apart the two are; the middle one of
 * those numbers. What is around the shapes is the outline where the picture has one, and the
 * ground where it has none.
 */
function edgeOn(picture, shapes, size, ground) {
  const theirs = (x, y) => x >= 0 && y >= 0 && x < size && y < size && shapes[(y * size + x) * 4 + 3] >= 128
  const steps = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!theirs(x, y)) continue
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (theirs(nx, ny)) continue
        const beside = nx < 0 || ny < 0 || nx >= size || ny >= size ? ground : seenOn(picture.data, (ny * size + nx) * 4, ground)
        steps.push(contrast(seenOn(picture.data, (y * size + x) * 4, ground), beside))
      }
    }
  }
  return steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 1
}

/**
 * The pixels of a picture of the tab's icon that are not the drawing's shapes over the outline's
 * one colour, each as x and y. `shapes` are the shapes alone at the picture's size (RGBA).
 * As a pixel is seen, a channel is the shapes' own for as much of the pixel as the shapes cover
 * and the outline's for the rest of what shows, so: its colour times how much of it shows is the
 * shapes' colour times how much they cover, and the outline's colour times the rest. A pixel
 * holds its colour as it is: a file whose colours are multiplied by how much shows, which is how
 * some pictures are kept, does not fit, and a browser would draw its edges too dark. Each of the
 * four numbers is rounded once, which comes to under 3 of 255 (in the file as it is: 1.1).
 */
function notTheShapes(picture, shapes, size) {
  const outline = hex(TAB.outline.colour), found = []
  for (let at = 0; at < size * size * 4; at += 4) {
    const shows = picture.data[at + 3], theirs = shapes[at + 3]
    const fits = shows >= theirs - 1 && [0, 1, 2].every(c =>
      Math.abs(picture.data[at + c] * shows - (shapes[at + c] * theirs + outline[c] * (shows - theirs))) <= 3 * 255)
    if (!fits) found.push([at / 4 % size, Math.floor(at / 4 / size)])
  }
  return found
}

/** What is wrong with the tab's icon: `bytes` of an .ico whose pictures should show the shapes of the drawing `source` on nothing. */
function tabFaults(bytes, source) {
  if (!bytes) return [`${FAVICON}: there is no such file`]
  return once(bytes, `the tab's icon of ${source}`, () => tabFaultsIn(bytes, source))
}
function tabFaultsIn(bytes, source) {
  let inIt
  try { inIt = tabPictures(bytes) } catch (error) { return [`${FAVICON}: ${error.message}`] }
  const faults = []
  if (inIt.map(picture => picture.width).join() !== TAB_SIZES.join()) {
    faults.push(`${FAVICON}: its pictures are ${inIt.map(picture => picture.width).join(', ') || 'none'} pixels wide, not ${TAB_SIZES.join(', ')}: the tab's icon keeps the sizes it had`)
  }
  for (const picture of inIt) {
    const size = picture.width, what = `${FAVICON}, its picture of ${size} px`
    if (picture.height !== size) { faults.push(`${what}: is ${size}x${picture.height}, not a square`); continue }
    // No square ground: a tab strip shows in the picture's four corners.
    const corners = [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]].filter(([x, y]) => picture.data[(y * size + x) * 4 + 3] !== 0)
    if (corners.length) {
      faults.push(`${what}: ${corners.length} of its four corners are not clear. The tab's icon has no square ground: a tab strip, light or dark, shows beside the drawing`)
    }
    // The drawing has to be told on a light strip and on a dark one: its outer edge is 3 to 1 or
    // more from what is around it (WCAG 2.1 asks that much of the parts of a graphic, 1.4.11).
    const shapes = shapesInTab(source, size)
    for (const [strip, colour] of Object.entries(shapes ? STRIPS : {})) {
      const edge = edgeOn(picture, shapes, size, hex(colour))
      if (edge < 3) {
        faults.push(`${what}: the drawing is not told on ${strip} (${colour}): its outer edge is ${edge.toFixed(2)} to 1 from what is around it there, and 3 to 1 is the least`)
      }
    }
    // Nothing is in the picture but the drawing's shapes and the outline's one colour, each as it is.
    const off = shapes ? notTheShapes(picture, shapes, size) : []
    if (off.length) {
      faults.push(`${what}: ${off.length} of its pixels are not the drawing's shapes over the outline's colour ${TAB.outline.colour}, the first at ${off[0].join(',')}. `
        + 'A pixel of the tab\'s icon holds a colour of the drawing as it is: not mixed with a ground, and not multiplied by how much of the pixel shows')
    }
  }
  return faults
}

/**
 * What in the drawing's file is not a plain drawing. This is the test's own reading of the text,
 * beside the script's reader, which stops at the same things: the file is an <svg> of rects,
 * circles and paths in flat colours. No picture, no script, no text, no style, no font and no
 * address of any kind has a place in it, so that nothing in it can run, fetch or change with the
 * device it is drawn on.
 */
function sourceFaults(text) {
  const faults = []
  const say = why => faults.push(`${LOGO} ${why}`)
  for (const [, mark] of text.matchAll(/<(![A-Za-z[]+|\?[\w-]*)/g)) say(`holds ${JSON.stringify('<' + mark)}: a drawing has no document type, no entity, no CDATA and no instruction`)
  if (text.includes('&')) say('holds an "&": a drawing writes no entity')
  const plain = text.replace(/<!--[\s\S]*?-->/g, '')
  for (const [, element] of plain.matchAll(/<\/?\s*([A-Za-z][\w:.-]*)/g)) {
    if (!['svg', 'rect', 'circle', 'path'].includes(element)) say(`holds a <${element}>: a drawing is rects, circles and paths`)
  }
  const MAY_SAY = ['xmlns', 'viewBox', 'x', 'y', 'width', 'height', 'rx', 'cx', 'cy', 'r', 'd', 'fill', 'stroke', 'stroke-width', 'stroke-linecap']
  for (const [, tag] of plain.matchAll(/<([^<>]*)>/g)) {
    for (const [, name, value] of tag.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g)) {
      if (!MAY_SAY.includes(name)) say(`says ${name}="${value}": a shape says where it is and its flat colours`)
      if ((name === 'fill' || name === 'stroke') && !/^(?:none|#[0-9a-f]{6})$/.test(value)) say(`says ${name}="${value}": a colour is none or written #rrggbb`)
    }
  }
  if (plain.replace(/<[^<>]*>/g, '').trim()) say(`holds text between its shapes: ${JSON.stringify(plain.replace(/<[^<>]*>/g, '').trim().slice(0, 40))}`)
  // The one address a drawing has is the name of what it is, on its first line. Nothing else names a place.
  const beyond = text.replace('<svg xmlns="http://www.w3.org/2000/svg"', '<svg')
  for (const [found] of beyond.matchAll(/https?:|data:|javascript:|url\(|href|@import|\/\/[\w.-]+/gi)) say(`holds ${JSON.stringify(found)}: a drawing names no address`)
  if (/font/i.test(beyond)) say('names a font: a drawing sets no text')
  return faults
}

/** Everything that is wrong with the logo's places in `state`, as sentences. */
function faults(state) {
  const { manifest, page, angular, file, folder, source, made, hashes, copies: ofTheDrawing } = state
  const found = []
  const ground = hex(manifest.background_color)
  if (!ground) return [`the manifest's background_color is ${JSON.stringify(manifest.background_color)}, not a colour written #rrggbb: it is the ground of every icon`]
  const named = new Map() // a file of src/, and what names it

  // ---- The drawing ----
  found.push(...sourceFaults(source))
  try {
    const own = drawing(source).ground
    if (own !== manifest.background_color.toLowerCase()) {
      found.push(`the manifest's background_color is ${manifest.background_color} and the ground of ${LOGO} is ${own}: `
        + 'the icons stand on the drawing\'s ground and the splash on the manifest\'s, so they are one colour')
    }
  } catch (error) {
    found.push(error.message)
  }

  // ---- The manifest's icons ----
  const icons = Array.isArray(manifest.icons) ? manifest.icons : []
  for (const icon of icons) {
    const what = `manifest icon ${icon.src}`
    const size = /^(\d+)x\1$/.exec(icon.sizes ?? '')?.[1]
    if (!size) { found.push(`${what}: its sizes are ${JSON.stringify(icon.sizes)}, not one square size`); continue }
    if (icon.type !== 'image/png') found.push(`${what}: its type is ${JSON.stringify(icon.type)}, not image/png`)
    if (!PURPOSES.includes(icon.purpose)) {
      found.push(`${what}: its purpose is ${JSON.stringify(icon.purpose)}. Each entry says one purpose, ${PURPOSES.join(' or ')}`)
    }
    if (!/^assets\//.test(icon.src ?? '')) { found.push(`${what}: is not a file under assets/`); continue }
    named.set(icon.src, what)
    found.push(...iconFaults(what, file(icon.src), Number(size), ground, { masked: icon.purpose !== 'any' }))
  }
  for (const purpose of PURPOSES) {
    for (const size of SIZES) {
      if (!icons.some(icon => icon.purpose === purpose && icon.sizes === `${size}x${size}`)) {
        found.push(`the manifest has no icon of ${size}x${size} with the purpose ${purpose}`)
      }
    }
  }

  // ---- The page's icon for iOS, and its colour ----
  const links = rel => [...page.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(link => new RegExp(`\\brel="${rel}"`).test(link))
  const touch = links('apple-touch-icon')
  if (touch.length !== 1) found.push(`src/index.html has ${touch.length} apple-touch-icon links, not one: without it iOS takes none of the logo's files`)
  for (const link of touch) {
    const href = /\bhref="([^"]*)"/.exec(link)?.[1] ?? ''
    const what = `the apple-touch-icon ${href}`
    // Without a slash at its start, so that <base href="/wingsearch/"> puts it under the site's own folder.
    if (!/^assets\//.test(href)) { found.push(`${what}: has to be written from assets/ on, without a slash before it`); continue }
    const sizes = /\bsizes="([^"]*)"/.exec(link)?.[1]
    if (sizes !== undefined && sizes !== `${TOUCH_SIZE}x${TOUCH_SIZE}`) found.push(`${what}: its link says sizes="${sizes}"`)
    named.set(href, what)
    found.push(...iconFaults(what, file(href), TOUCH_SIZE, ground, { masked: false }))
  }
  const theme = /<meta\b[^>]*\bname="theme-color"[^>]*>/.exec(page)?.[0]
  const themeColour = theme && /\bcontent="([^"]*)"/.exec(theme)?.[1]
  if (!themeColour || themeColour.toLowerCase() !== String(manifest.theme_color).toLowerCase()) {
    found.push(`the page's theme-color is ${themeColour ?? 'not there'} and the manifest's theme_color is ${manifest.theme_color}: `
      + 'the page\'s wins where both are read, so they are one colour')
  }

  // ---- The tab's icon ----
  // Its address stays as it was: a browser asks for it again by itself, and the service worker fetches it with every version.
  const tab = links('(?:shortcut )?icon').map(link => /\bhref="([^"]*)"/.exec(link)?.[1] ?? '')
  if (tab.join() !== 'favicon.ico') {
    found.push(`src/index.html names the tab's icon ${tab.length ? `as ${tab.join(' and ')}` : 'nowhere'}, not once as favicon.ico: the tab's icon keeps its address`)
  }
  for (const [where, assets] of assetLists(angular)) {
    if (!assets.includes(FAVICON)) found.push(`${FAVICON}: ${where} does not copy it (angular.json)`)
  }
  found.push(...tabFaults(file('favicon.ico'), source))

  // ---- What the build copies, and what the script makes ----
  for (const [src, what] of named) {
    const inAssets = src.replace(/^assets\//, '')
    for (const [where, assets] of assetLists(angular)) {
      if (!ships(assets, inAssets)) found.push(`${what}: ${where} does not copy it (angular.json; a PNG of that folder is copied only if its name begins with a digit)`)
    }
  }
  const prefix = FOLDER.replace(/^src\//, '') + '/'
  for (const name of folder) {
    const copied = assetLists(angular).some(([, assets]) => ships(assets, prefix.replace(/^assets\//, '') + name))
    if (copied && !named.has(prefix + name)) found.push(`${FOLDER}/${name} is copied into the build and nothing names it`)
  }
  for (const [path, bytes] of made) {
    const inSrc = path.replace(/^src\//, ''), there = file(inSrc)
    if (path !== FAVICON && !named.has(inSrc)) found.push(`${path} is made by scripts/images/pwa-icons.mjs and neither the manifest nor the page names it`)
    if (!there || !there.equals(bytes)) {
      found.push(`${path} is not what scripts/images/pwa-icons.mjs makes of ${LOGO}: run the script and commit its files`)
    }
  }
  for (const src of named.keys()) {
    if (src.startsWith(prefix) && !made.has(`src/${src}`)) found.push(`${src} is named and scripts/images/pwa-icons.mjs does not make it`)
  }

  // ---- The drawing itself, where a build takes files from ----
  // The build copies src/assets whole, an SVG among it: there the drawing would be a file of the
  // site that nothing asks for, and one more line of the list every visitor's service worker downloads.
  for (const path of ofTheDrawing) {
    found.push(`${path} is the drawing itself, a copy of ${LOGO}: the drawing is a file of the tools and lies under no folder a build takes files from`)
  }

  // ---- The logo the site had before ----
  for (const [path, hash] of hashes) {
    if (BEFORE[hash]) found.push(`${path} is a file of the logo the site had until December 2026, ${BEFORE[hash]}: every place shows the drawing of ${LOGO}`)
  }
  return found
}

test('every place of the logo shows the drawing: each icon is opaque, on the manifest\'s ground, in the sizes and purposes a platform asks for, the tab\'s icon has no ground and is told on a light and on a dark tab strip, and each is what the script makes of the drawing', () => {
  assert.deepEqual(faults(repository()), [])
})

test('the icons of the installed app and the manifest are the files they were with the square tab\'s icon', () => {
  for (const [path, hash] of Object.entries(APP_FILES)) {
    assert.equal(sha256(readFileSync(join(root, path))), hash, `${path} is not the file it was when the tab's icon lost its ground. `
      + 'A change of the tab\'s icon leaves it alone; a change that is meant for it changes its line of APP_FILES in this test with it')
  }
  assert.deepEqual(Object.keys(APP_FILES).sort(), [...ICONS.map(icon => `${FOLDER}/${icon.name}`), 'src/manifest.webmanifest'].sort())
})

test('at 16 px the tab\'s icon is close to the line: 3.11 to 1 on the dark strip and 2.96 on pure black, and at 32 and 48 px it is over it on black too', () => {
  const text = read(LOGO), inIt = tabPictures(readFileSync(join(root, FAVICON)))
  const edge = (size, ground) => edgeOn(inIt.find(picture => picture.width === size), shapesInTab(text, size), size, hex(ground))
  const written = 'The guide ("The site\'s logo") and AT_16_PX in this test give this number: a changed icon changes both'
  assert.equal(edge(16, STRIPS['a dark tab strip']).toFixed(2), AT_16_PX['a dark tab strip'], `the picture of 16 px on the dark strip. ${written}`)
  assert.equal(edge(16, '#000000').toFixed(2), AT_16_PX.black, `the picture of 16 px on pure black. ${written}`)
  // The line the strips are held to is 3 to 1: on black the picture of 16 px is under it, which is why black is none of them.
  assert.ok(Number(AT_16_PX.black) < 3 && Number(AT_16_PX['a dark tab strip']) >= 3)
  // In the two larger pictures the outline is wider than a pixel, and what the bird stands against is the outline whatever the ground is.
  for (const size of [32, 48]) {
    assert.ok(edge(size, '#000000') >= 3, `the picture of ${size} px on pure black`)
    assert.equal(edge(size, '#000000').toFixed(2), edge(size, '#ffffff').toFixed(2), `the picture of ${size} px: the same on black and on white`)
  }
})

test('the tab\'s icon shows nothing in its corners, and something of the drawing at every side', () => {
  const inIt = tabPictures(readFileSync(join(root, FAVICON)))
  assert.deepEqual(inIt.map(picture => picture.width), TAB_SIZES)
  for (const { width: size, data } of inIt) {
    const alpha = (x, y) => data[(y * size + x) * 4 + 3]
    for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
      assert.deepEqual([...data.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)], [0, 0, 0, 0], `the picture of ${size} px: its corner ${x},${y}`)
    }
    // A pixel shows wholly, partly or not at all; where it shows nothing it holds nothing.
    let clear = 0, whole = 0
    for (let at = 0; at < data.length; at += 4) {
      if (data[at + 3] === 0) { clear++; assert.deepEqual([data[at], data[at + 1], data[at + 2]], [0, 0, 0], `the picture of ${size} px: a clear pixel with a colour`) }
      if (data[at + 3] === 255) whole++
    }
    // Without a ground a third of the tile or more is clear, and the drawing itself is still most of what is left.
    assert.ok(clear >= size * size / 3, `the picture of ${size} px: only ${clear} of ${size * size} pixels are clear`)
    assert.ok(whole >= size * size / 3, `the picture of ${size} px: only ${whole} of ${size * size} pixels show wholly`)
    // The drawing fills its tile from side to side: the first and the last column show something of it.
    for (const x of [0, size - 1]) {
      assert.ok(Array.from({ length: size }, (_, y) => alpha(x, y)).some(a => a > 0), `the picture of ${size} px: nothing shows in its column ${x}`)
    }
  }
})

test('the drawing is the one that was chosen, and it lies where no build takes it from', () => {
  assert.equal(sha256(readFileSync(join(root, LOGO))), CHOSEN, `${LOGO} is not the drawing that was chosen, byte for byte. `
    + 'It is shown as it was chosen: a changed drawing is a new choice, and then this line changes with it')
  // An SVG under src/assets is copied into the build, where nothing would ask for it, and is one
  // more line of the list every visitor's service worker downloads. The drawing is a file of the
  // tools: the build has the pictures made of it. That holds for a copy of it as well, under
  // whatever name: the first test fails on a file under src/ that has the drawing's bytes.
  assert.ok(!LOGO.startsWith('src/'), `${LOGO} lies under src/, where a build would copy it`)
  assert.deepEqual(repository().copies, [], 'a file under src/ is the drawing itself')
})

// What the drawing shows at some of its places, in its own units (it is 512 wide): the colour, and
// how much room the place has around it. These are the chosen drawing's colours, written here as
// they were looked at, so that a file made of another drawing is not taken for it.
const PLACES = [
  ['the bird\'s body', [300, 185], '#62430f', 19],
  ['the bird\'s eye', [346, 190], '#f5f6f1', 12],
  ['the bird\'s beak', [392, 205], '#ff9439', 10],
  ['the bird\'s wing', [314, 232], '#26a69a', 18],
  ['the bird\'s tail', [249, 173], '#62430f', 14],
  ['the rim of the search field', [256, 290], '#62430f', 9],
  ['the search field', [360, 336], '#f5f6f1', 30],
  ['the word typed into it', [256, 336], '#26a69a', 8],
  ['the ring of the magnifying glass', [150, 314], '#62430f', 7],
  ['the middle of the magnifying glass', [150, 334], '#f5f6f1', 11],
]

/** Every picture the script makes, as what it is called, its pixels (RGBA), its width and the scale of the drawing in it. */
function madePictures(made) {
  return [
    ...ICONS.map(({ name, size, scale }) => ({ what: name, size, scale, data: PNG.sync.read(made.get(`${FOLDER}/${name}`)).data })),
    ...tabPictures(made.get(FAVICON)).map(picture => ({ what: `${FAVICON}, its picture of ${picture.width} px`, size: picture.width, scale: TAB.scale, data: picture.data, onNothing: true })),
  ]
}
/** Where a point of the drawing lies in a picture `size` pixels wide in which the drawing is `above / below` times its size, about the middle. */
const inPicture = (unit, size, [above, below]) => ((unit - 256) * above / below + 256) * size / 512

test('each picture shows the chosen drawing: its colours at its places, on its ground or, in the tab\'s icon, on nothing, and nothing beside it', () => {
  const made = make(root), text = read(LOGO)
  const ground = hex(drawing(text).ground)
  assert.deepEqual(ground, hex('#67c1b8'), 'the ground of the drawing that was chosen')
  // The box the drawing's shapes lie in, in its own units.
  const boxes = drawing(text).areas.map(area => area.box)
  const box = [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))]
  const looked = {}
  for (const { what, size, scale, data, onNothing: inTab } of madePictures(made)) {
    const pixel = (x, y) => [0, 1, 2].map(c => data[(y * size + x) * 4 + c])
    looked[what] = 0
    for (const [place, [ux, uy], colour, room] of PLACES) {
      // A pixel shows one colour of the drawing only where the place is wider than the pixel, whichever way the pixel lies on it.
      if (room * scale[0] / scale[1] * size / 512 < 1.5) continue
      const x = Math.floor(inPicture(ux, size, scale)), y = Math.floor(inPicture(uy, size, scale))
      assert.deepEqual(pixel(x, y), hex(colour), `${what}: ${place} is not ${colour} at the pixel ${x},${y}`)
      assert.equal(data[(y * size + x) * 4 + 3], 255, `${what}: ${place} does not show wholly at the pixel ${x},${y}`)
      looked[what]++
    }
    // In the tab's icon the shapes have an outline about them, and what is beside that is clear; in an icon it is the ground.
    const about = inTab ? TAB.outline.width : 0
    const [left, top, right, bottom] = [box[0] - about, box[1] - about, box[2] + about, box[3] + about].map(unit => inPicture(unit, size, scale))
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const beside = x + 1 <= left || x >= right || y + 1 <= top || y >= bottom
        if (beside && inTab) assert.deepEqual([...pixel(x, y), data[(y * size + x) * 4 + 3]], [0, 0, 0, 0], `${what}: the pixel ${x},${y} is beside the drawing and its outline, and is not clear`)
        else if (beside) assert.deepEqual(pixel(x, y), ground, `${what}: the pixel ${x},${y} is beside the drawing and is not the ground`)
      }
    }
  }
  // Every place is looked at in every icon. In the tab's icon a place is narrower than a pixel at 16 px,
  // and some are at 32 and 48 px: there the picture is held to the script by its bytes alone.
  for (const { name } of ICONS) assert.equal(looked[name], PLACES.length, name)
  assert.deepEqual(TAB_SIZES.map(size => looked[`${FAVICON}, its picture of ${size} px`]), [0, 2, 4])
})

test('the outline of the tab\'s icon is the drawing\'s own light colour, and the shapes with it fill the tile and stay inside it', () => {
  const text = read(LOGO), { areas } = drawing(text)
  assert.ok(areas.some(area => area.colour.join() === hex(TAB.outline.colour).join()), `${TAB.outline.colour} is no colour of a shape of ${LOGO}: the outline brings no colour of its own`)
  // A shape of another colour in the outline's place is refused by the script.
  assert.throws(() => make(root, text.replaceAll(TAB.outline.colour, '#f5f6f2')), /no shape of scripts\/images\/logo\.svg has that colour/)
  // On a light strip the outline is next to nothing, and on a dark one it is what the brown bird is told by.
  const light = hex(TAB.outline.colour), brown = hex('#62430f')
  assert.ok(contrast(light, hex(STRIPS['a light tab'])) < 1.25 && contrast(light, hex(STRIPS['a light tab strip'])) < 1.25)
  assert.ok(contrast(light, hex(STRIPS['a dark tab'])) >= 7 && contrast(light, hex(STRIPS['a dark tab strip'])) >= 7)
  assert.ok(contrast(brown, hex(STRIPS['a dark tab'])) < 3 && contrast(brown, hex(STRIPS['a dark tab strip'])) < 3, 'brown alone is not told on a dark strip')
  assert.ok(contrast(brown, light) >= 7)
  // With its outline the drawing reaches nearly to the tile's sides and not past them, in its own units (the tile is 512 wide).
  const reach = Math.max(...areas.flatMap(area => area.grown(TAB.outline.width).box).map(edge => Math.abs(edge - 256))) * TAB.scale[0] / TAB.scale[1]
  assert.ok(reach <= 256 && reach >= 0.95 * 256, `the shapes reach ${reach} units from the middle with their outline`)
  // An outline is as wide as it says: a shape grown by it holds a point that far outside the shape and none further.
  const body = areas.find(area => area.box.join() === '250,146,386,282') // the bird's body, a circle about 318,214
  const grown = body.grown(TAB.outline.width)
  assert.ok(body.holds(318, 146.5) && !body.holds(318, 145.5))
  assert.ok(grown.holds(318, 146.5 - TAB.outline.width) && !grown.holds(318, 145.5 - TAB.outline.width))
  // The beak is a path: grown, it reaches the outline's width past its tip and is round there.
  const beak = areas.find(area => area.colour.join() === hex('#ff9439').join()).grown(TAB.outline.width)
  assert.ok(beak.holds(420 + TAB.outline.width - 0.5, 204) && !beak.holds(420 + TAB.outline.width + 0.5, 204))
  assert.ok(!beak.holds(420 + TAB.outline.width - 0.5, 204 + TAB.outline.width - 0.5), 'the outline is round about the beak\'s tip')
})

test('the script makes the same bytes twice', () => {
  const text = read(LOGO)
  const first = make(root), second = make(root)
  assert.deepEqual([...first.keys()], [...ICONS.map(icon => `${FOLDER}/${icon.name}`), FAVICON])
  for (const [path, bytes] of first) assert.ok(bytes.equals(second.get(path)), path)
  // The script keeps the drawing's shapes as it drew them first, so they are drawn here twice more.
  assert.ok(Buffer.from(drawn(drawing(text).areas).data).equals(Buffer.from(drawn(drawing(text).areas).data)), 'the shapes, drawn twice')
})

// ---- The check is tried on copies with one fault each ----

/** A copy of a PNG with something done to its pixels: `change(data, width)` gets RGBA. */
function changed(bytes, change) {
  const picture = PNG.sync.read(bytes)
  change(picture.data, picture.width)
  return PNG.sync.write(picture)
}
/**
 * A copy of the tab's icon with something done to the bytes of one picture's pixels (the first, of 16 px,
 * unless `which` says another), which are blue, green, red, alpha from the lowest line up.
 */
function changedTab(bytes, change, which = 0) {
  const copy = Buffer.from(bytes), entry = 6 + 16 * which, at = copy.readUInt32LE(entry + 12) + 40
  change(copy.subarray(at, at + 4 * copy[entry] * copy[entry]))
  return copy
}
/** The tab's icon as it was until it lost its ground: the drawing's shapes on a square of the drawing's ground, 11/8 of their size. */
const SQUARE_TAB = { scale: [11, 8], sha256: '3831bcab33968100f5e4f2a5611747fbffbb0ca9ac132f43ec135c75fe805a0e' }
function squarePicture(shapes, size, ground) {
  const rgb = compose(shapes, size, size * SQUARE_TAB.scale[0] / SQUARE_TAB.scale[1], ground), rgba = new Uint8Array(size * size * 4).fill(255)
  for (let at = 0; at < size * size; at++) rgba.set(rgb.subarray(at * 3, at * 3 + 3), at * 4)
  return rgba
}
/** `state` with other bytes for one file. */
const withFile = (state, name, bytes) => ({ ...state, file: asked => asked === name ? bytes : state.file(asked) })
const says = (found, words) => assert.ok(found.some(fault => words.every(word => fault.includes(word))),
  `no fault says ${JSON.stringify(words)}:\n  ${found.join('\n  ') || '(nothing found)'}`)

test('a fault of each kind is found', () => {
  const state = repository()
  assert.deepEqual(faults(state), [], 'the faults below are tried on a repository without one')
  const maskable = 'assets/icons/pwa/512-maskable-perch.png', plain = 'assets/icons/pwa/192-any-perch.png'
  const touch = 'assets/icons/pwa/180-apple-touch-icon-perch.png', tab = 'favicon.ico'
  const manifest = change => { const copy = structuredClone(state.manifest); change(copy); return { ...state, manifest: copy } }

  // A transparent pixel, in each kind of file.
  for (const name of [maskable, plain, touch]) {
    says(faults(withFile(state, name, changed(state.file(name), data => { data[3] = 0 }))), [name, 'not opaque'])
  }
  // The drawing's shapes without their ground: an icon on nothing, which is what every icon was before.
  const shapes = drawn(drawing(state.source).areas), bare = new PNG({ width: shapes.width, height: shapes.height })
  bare.data.set(shapes.data)
  says(faults(withFile(state, maskable, PNG.sync.write(bare))), [maskable, 'is 2048x2048'])
  const small = new PNG({ width: 512, height: 512 })
  for (let at = 0; at < small.data.length; at += 4) small.data.set(shapes.data.subarray(at * 16, at * 16 + 4), at) // every fourth pixel of every fourth line
  says(faults(withFile(state, maskable, PNG.sync.write(small))), [maskable, 'not opaque'])

  // ---- The tab's icon: a ground, a corner, no outline ----
  // The tab's icon as it was with its square ground, which is the file the site had: no corner is clear.
  const teal = hex(drawing(state.source).ground)
  const square = ico(TAB_SIZES.map(size => [size, squarePicture(shapes, size, teal)]))
  assert.equal(sha256(square), SQUARE_TAB.sha256, 'the tab\'s icon with its square ground, as the site had it')
  const onItsSquare = faults(withFile(state, tab, square))
  for (const size of TAB_SIZES) says(onItsSquare, [FAVICON, `picture of ${size} px`, '4 of its four corners are not clear'])
  says(onItsSquare, [FAVICON, 'is not what scripts/images/pwa-icons.mjs makes'])
  // One picture left as it was, the one a screen with two device pixels to a CSS pixel shows.
  const made = tabPictures(state.file(tab))
  const oneLeft = faults(withFile(state, tab, ico(made.map(({ width, data }) => [width, width === 32 ? squarePicture(shapes, 32, teal) : data]))))
  says(oneLeft, [FAVICON, 'picture of 32 px', '4 of its four corners are not clear'])
  assert.ok(!oneLeft.some(fault => /picture of (?:16|48) px/.test(fault)), 'the two other pictures are as they were made')
  // The file put together again from its own pictures is the file: the plants above and below change what they say they change.
  assert.ok(ico(made.map(({ width, data }) => [width, data])).equals(state.file(tab)))
  // One corner that shows something: the lowest line comes first in the file, so this is the corner at the lower left.
  says(faults(withFile(state, tab, changedTab(state.file(tab), data => { data[3] = 255 }))), [FAVICON, 'picture of 16 px', '1 of its four corners are not clear'])
  says(faults(withFile(state, tab, changedTab(state.file(tab), data => { data[3] = 1 }, 2))), [FAVICON, 'picture of 48 px', '1 of its four corners are not clear'])
  // The shapes without their outline, where they are: told on a light strip, and not on a dark one.
  const noOutline = faults(withFile(state, tab, ico(TAB_SIZES.map(size => [size, onNothing(shapes, size, size * TAB.scale[0] / TAB.scale[1])]))))
  for (const size of TAB_SIZES) {
    says(noOutline, [FAVICON, `picture of ${size} px`, 'is not told on a dark tab (#35363a)'])
    says(noOutline, [FAVICON, `picture of ${size} px`, 'is not told on a dark tab strip (#202124)'])
  }
  assert.ok(!noOutline.some(fault => fault.includes('a light tab') || fault.includes('corners')), 'without its outline the drawing is told on a light strip, and its corners are clear')
  // The tab's icon as it was with the logo before: a black shape on nothing.
  const blackShape = data => {
    for (let at = 0; at < data.length; at += 4) data.set(data[at + 3] ? [0, 0, 0, 255] : [0, 0, 0, 0], at)
  }
  const asItWas = faults(withFile(state, tab, changedTab(state.file(tab), blackShape)))
  says(asItWas, [FAVICON, 'picture of 16 px', 'is not told on a dark tab strip (#202124)'])
  says(asItWas, [FAVICON, 'is not what scripts/images/pwa-icons.mjs makes'])
  // The colours multiplied by how much of each pixel shows, which is how some pictures are kept: every edge would be drawn too dark.
  const multiplied = data => {
    for (let at = 0; at < data.length; at += 4) for (let c = 0; c < 3; c++) data[at + c] = Math.round(data[at + c] * data[at + 3] / 255)
  }
  for (const [which, size] of TAB_SIZES.entries()) {
    const found = faults(withFile(state, tab, changedTab(state.file(tab), multiplied, which)))
    says(found, [FAVICON, `picture of ${size} px`, 'are not the drawing\'s shapes over the outline\'s colour', 'not multiplied by how much of the pixel shows'])
    assert.ok(!found.some(fault => fault.includes('corners')), 'its corners are clear all the same')
  }
  // An outline in a colour that is not the outline's: the drawing's ground, where the file has the light colour (blue comes first in the file).
  const light = hex(TAB.outline.colour), tealOutline = data => {
    for (let at = 0; at < data.length; at += 4) if (data[at] === light[2] && data[at + 1] === light[1] && data[at + 2] === light[0]) data.set([teal[2], teal[1], teal[0]], at)
  }
  says(faults(withFile(state, tab, changedTab(state.file(tab), tealOutline))), [FAVICON, 'picture of 16 px', 'are not the drawing\'s shapes over the outline\'s colour'])
  // The shapes without their outline are the drawing's shapes: that check says nothing of them, and the edge above does.
  assert.ok(!noOutline.some(fault => fault.includes('over the outline\'s colour')))
  // A drawing that reaches past the safe zone: one dark pixel in a corner of a maskable file, and the same in a plain one, which may have it.
  const corner = data => { data[0] = data[1] = data[2] = 0 }
  says(faults(withFile(state, maskable, changed(state.file(maskable), corner))), [maskable, 'outside the safe zone', 'with a radius of 0.4 of the width'])
  assert.ok(!faults(withFile(state, plain, changed(state.file(plain), corner))).some(fault => fault.includes('safe zone')))
  // A ground that is not the manifest's, and a ground as dark as the drawing's lines: opaque, inside the zone, and nothing to see.
  says(faults(manifest(m => { m.background_color = '#000000' })), ['not the ground\'s colour'])
  says(faults(manifest(m => { m.background_color = '#000000' })), ['background_color is #000000', 'the ground of scripts/images/logo.svg is #67c1b8'])
  const dark = data => { for (let at = 0; at < data.length; at += 4) data[at] = data[at + 1] = data[at + 2] = 0 }
  const allDark = faults({
    ...manifest(m => { m.background_color = '#000000' }),
    file: name => name.endsWith('.png') ? changed(state.file(name), dark) : name === tab ? changedTab(state.file(name), dark) : state.file(name),
  })
  for (const name of [maskable, plain, touch]) says(allDark, [name, 'does not stand out'])
  says(allDark, [FAVICON, 'picture of 16 px', 'is not told on a dark tab strip (#202124)'])
  says(faults(manifest(m => { m.background_color = 'white' })), ['background_color', '#rrggbb'])
  // A missing purpose, a missing size, and two purposes on one entry.
  says(faults(manifest(m => { m.icons.forEach(icon => { icon.purpose = 'maskable' }) })), ['no icon of 512x512 with the purpose any'])
  says(faults(manifest(m => { m.icons.forEach(icon => { delete icon.purpose }) })), ['purpose is undefined'])
  says(faults(manifest(m => { m.icons = m.icons.filter(icon => icon.sizes !== '192x192') })), ['no icon of 192x192 with the purpose maskable'])
  says(faults(manifest(m => { m.icons[0].purpose = 'any maskable' })), ['purpose is "any maskable"'])
  // A size that is not the file's, a file that is not there, a file the build does not copy.
  says(faults(manifest(m => { m.icons[0].sizes = '256x256' })), [m0(state), 'its entry says 256x256'])
  says(faults(withFile(state, plain, null)), [plain, 'no such file'])
  says(faults(manifest(m => { m.icons[0].src = 'assets/icons/pwa/logo.png' })), ['logo.png', 'does not copy it'])
  // A second colour.
  says(faults({ ...state, page: state.page.replace(/(name="theme-color" content=")[^"]*/, '$1#1976d2') }), ['theme-color is #1976d2'])
  says(faults(manifest(m => { m.theme_color = '#1976d2' })), ['theme_color is #1976d2'])
  // The page without its link, with two, and with one that <base href> would not put under the site's folder.
  const link = /<link\b[^>]*\brel="apple-touch-icon"[^>]*>/.exec(state.page)[0]
  says(faults({ ...state, page: state.page.replace(link, '') }), ['0 apple-touch-icon links'])
  says(faults({ ...state, page: state.page.replace(link, link + link) }), ['2 apple-touch-icon links'])
  says(faults({ ...state, page: state.page.replace(link, link.replace('href="assets/', 'href="/assets/')) }), ['without a slash before it'])
  says(faults(withFile(state, touch, state.file(plain))), [touch, 'is 192x192'])
  // A file that is not the script's, a file left in the folder, and a file the script makes that nothing names.
  says(faults(withFile(state, plain, changed(state.file(plain), () => {}))), [plain.replace('assets/', 'src/assets/'), 'is not what scripts/images/pwa-icons.mjs makes'])
  says(faults({ ...state, folder: [...state.folder, '72x72.png'] }), ['72x72.png is copied into the build and nothing names it'])
  assert.ok(!faults({ ...state, folder: [...state.folder, 'older.png'] }).length, 'a file the build does not copy may lie in the folder')
  says(faults(manifest(m => { m.icons = m.icons.filter(icon => icon.src !== plain) })), ['192-any-perch.png is made', 'names it'])

  // ---- The tab's icon: its address, its sizes, a file that is not the script's ----
  const tabLink = /<link\b[^>]*\brel="icon"[^>]*>/.exec(state.page)[0]
  says(faults({ ...state, page: state.page.replace(tabLink, '') }), ['names the tab\'s icon nowhere'])
  says(faults({ ...state, page: state.page.replace(tabLink, tabLink.replace('favicon.ico', 'assets/icons/pwa/tab-perch.ico')) }), ['tab-perch.ico', 'keeps its address'])
  says(faults({ ...state, page: state.page.replace(tabLink, tabLink + tabLink) }), ['favicon.ico and favicon.ico'])
  says(faults(withFile(state, tab, null)), [FAVICON, 'no such file'])
  says(faults(withFile(state, tab, state.file(plain))), [FAVICON, 'does not begin as an .ico file'])
  const twoPictures = Buffer.from(state.file(tab))
  twoPictures.writeUInt16LE(2, 4)
  says(faults(withFile(state, tab, twoPictures)), [FAVICON, 'its pictures are 16, 32 pixels wide, not 16, 32, 48'])
  says(faults(withFile(state, tab, changedTab(state.file(tab), data => { data[0] ^= 1 }))), [FAVICON, 'is not what scripts/images/pwa-icons.mjs makes'])

  // ---- A file of another drawing ----
  // An icon the same script makes of a drawing with one colour a shade off: opaque, on the ground, inside the zone, and not the drawing's.
  const other = state.source.replace('#ff9439', '#ff9438')
  assert.notEqual(other, state.source)
  const ofOther = make(root, other)
  says(faults(withFile(state, maskable, ofOther.get(`src/${maskable}`))), [maskable, `is not what scripts/images/pwa-icons.mjs makes of ${LOGO}`])
  says(faults(withFile(state, tab, ofOther.get(FAVICON))), [FAVICON, `is not what scripts/images/pwa-icons.mjs makes of ${LOGO}`])
  // The drawing changed and the script not run: no file is the drawing's any more.
  const stale = faults({ ...state, source: other, made: ofOther })
  for (const path of ofOther.keys()) says(stale, [path, 'is not what scripts/images/pwa-icons.mjs makes'])

  // ---- The logo the site had before, back in one place ----
  const [hashBefore, whatBefore] = Object.entries(BEFORE)[0]
  says(faults({ ...state, hashes: new Map([...state.hashes, ['src/assets/icons/pwa/original.png', hashBefore]]) }),
    ['src/assets/icons/pwa/original.png is a file of the logo the site had until December 2026', whatBefore])
  for (const [hash, what] of Object.entries(BEFORE)) {
    says(faults({ ...state, hashes: new Map([['src/favicon.ico', hash]]) }), ['src/favicon.ico is a file of the logo the site had', what])
  }
  // One of its icons named again: the file is gone, and the script does not make it.
  const again = faults(manifest(m => { m.icons[0].src = 'assets/icons/pwa/192-any.png' }))
  says(again, ['assets/icons/pwa/192-any.png', 'no such file'])
  says(again, ['assets/icons/pwa/192-any.png is named and scripts/images/pwa-icons.mjs does not make it'])

  // ---- The drawing itself under src/, where a build would copy it ----
  says(faults({ ...state, copies: ['src/assets/logo.svg'] }), ['src/assets/logo.svg is the drawing itself', `a copy of ${LOGO}`])
})

test('a copy of the drawing under a folder is found under any name, and a file that is not the drawing is not', t => {
  const drawing = readFileSync(join(root, LOGO))
  const folder = mkdtempSync(join(tmpdir(), 'pwa-icons-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const put = (path, bytes) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), bytes) }
  // As the repository is: the drawing beside the script, and nothing of it under src/.
  put(LOGO, drawing)
  put('src/assets/icons/svg/food-cost.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>\n')
  assert.deepEqual(copies(drawing, 'src', folder), [])
  // A file as long as the drawing with one byte changed, and the drawing with a line more: neither is the drawing.
  const shade = Buffer.from(drawing)
  shade[shade.length - 2] ^= 1
  put('src/assets/one-byte-off.svg', shade)
  put('src/assets/a-line-more.svg', Buffer.concat([drawing, Buffer.from('\n')]))
  assert.deepEqual(copies(drawing, 'src', folder), [])
  // The drawing under its own name where the build copies it, and under another name some folders down.
  put('src/assets/logo.svg', drawing)
  put('src/assets/icons/pwa/deep/down/mark.bin', drawing)
  assert.deepEqual(copies(drawing, 'src', folder).sort(), ['src/assets/icons/pwa/deep/down/mark.bin', 'src/assets/logo.svg'])
})

test('a drawing that is more than shapes in flat colours is refused, by this test\'s reading and by the script\'s', () => {
  const source = read(LOGO)
  assert.deepEqual(sourceFaults(source), [])
  const after = (mark, more) => { assert.ok(source.includes(mark), mark); return source.replace(mark, mark + more) }
  const ground = '<rect width="512" height="512" fill="#67c1b8"/>'
  const planted = {
    'a picture': [after(ground, '\n  <image width="512" height="512" href="data:image/png;base64,iVBORw0KGgo="/>'), '<image>'],
    'a picture at an address': [after(ground, '\n  <image width="512" height="512" href="https://example.invalid/logo.png"/>'), '"https:"'],
    'a script': [after(ground, '\n  <script>fetch("/")</script>'), '<script>'],
    'a handler': [source.replace('<circle cx="346"', '<circle onclick="go()" cx="346"'), 'onclick'],
    'text': [after(ground, '\n  <text x="20" y="40">Wingsearch</text>'), '<text>'],
    'bare words': [after(ground, '\n  Wingsearch'), 'text between its shapes'],
    'a style sheet with a font': [after(ground, '\n  <style>@font-face { font-family: f; src: url(https://example.invalid/f.woff2) }</style>'), 'names a font'],
    'a font on a shape': [source.replace('<circle cx="346"', '<circle font-family="Jost" cx="346"'), 'font-family'],
    'a style on a shape': [source.replace('<circle cx="346"', '<circle style="fill: red" cx="346"'), 'style='],
    'a link': [after(ground, '\n  <a href="https://example.invalid/"><circle cx="20" cy="20" r="4" fill="#62430f"/></a>'), '<a>'],
    'a shape drawn from elsewhere': [after(ground, '\n  <use href="#bird"/>'), '<use>'],
    'a page in the drawing': [after(ground, '\n  <foreignObject width="10" height="10"/>'), '<foreignObject>'],
    'a paint from elsewhere': [source.replace('fill="#ff9439"', 'fill="url(#sun)"'), 'a colour is none or written #rrggbb'],
    'a named colour': [source.replace('fill="#ff9439"', 'fill="orange"'), 'a colour is none or written #rrggbb'],
    'an entity': [source.replace('<svg ', '<!DOCTYPE svg [<!ENTITY bird "bird">]>\n<svg '), '<!DOCTYPE'],
    'an instruction': [source.replace('<svg ', '<?xml-stylesheet href="look.css"?>\n<svg '), '<?xml-stylesheet'],
    'a second namespace': [source.replace(' viewBox', ' xmlns:xlink="http://www.w3.org/1999/xlink" viewBox'), 'xmlns:xlink'],
  }
  const state = repository()
  for (const [what, [text, words]] of Object.entries(planted)) {
    assert.notEqual(text, source, what)
    says(sourceFaults(text), [LOGO, words])
    assert.throws(() => drawing(text), new RegExp(`^Error: pwa-icons: ${LOGO} `), `the script draws ${what}`)
    says(faults({ ...state, source: text }), [LOGO, words])
  }
  // What the script does not draw as a browser would, it refuses as well: it never draws something else than the file says.
  for (const [what, text] of Object.entries({
    'a path with a small letter': source.replace('M165 349 L174 358', 'M165 349 l9 9'),
    'an arc': source.replace('M165 349 L174 358', 'M165 349 A9 9 0 0 1 174 358'),
    'a stroked curve': source.replace('M165 349 L174 358', 'M165 349 C165 349 174 358 174 358'),
    'a line with square ends': source.replace(' stroke-linecap="round" d="M165', ' d="M165'),
    'a shape that is moved': source.replace('<circle cx="346"', '<circle transform="translate(4 0)" cx="346"'),
    'a see-through shape': source.replace('<circle cx="346"', '<circle opacity="0.5" cx="346"'),
    'another size of the drawing': source.replace('viewBox="0 0 512 512"', 'viewBox="0 0 256 256"'),
    'no ground': source.replace(ground + '\n', ''),
  })) {
    assert.notEqual(text, source, what)
    assert.throws(() => drawing(text), new RegExp(`^Error: pwa-icons: ${LOGO} `), `the script draws ${what}`)
  }
})

/** The first icon of the manifest, as a fault names it. */
function m0(state) { return state.manifest.icons[0].src }
