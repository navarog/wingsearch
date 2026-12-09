// The icons of the installed app: what a phone puts on its home screen and on the splash when the
// site is installed. They are named by src/manifest.webmanifest and, for iOS, by the
// `apple-touch-icon` link of src/index.html, and made by scripts/images/pwa-icons.mjs.
//
//   npm run test:data
//
// The logo is black on nothing. Until December 2026 every icon of the manifest was that logo on a
// transparent ground and said `"purpose": "maskable"` alone. A browser lays a maskable icon's
// transparent pixels "onto a solid fill (e.g., white) of the user agent's choice" (W3C, Web
// Application Manifest, "Icon masks and safe zone", https://www.w3.org/TR/appmanifest/), so on a
// fill that is dark the logo was one black shape. Chromium found no icon it could take for any
// other purpose (`manifest-missing-suitable-icon`), and iOS took none either: it shows a manifest
// icon only "when either "purpose": "any" is present or the "purpose" key isn't present at all"
// (Apple, Safari 15.4 Release Notes), and the page named no `apple-touch-icon`.
//
// So this holds every icon a platform can take to being opaque, on the one ground the manifest
// names, with the logo where a mask cannot cut it, and to being what the script makes.
// Nothing here was seen on a phone: these are the documents' rules, read from the files.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { FOLDER, ICONS, LOGO, make } from '../scripts/images/pwa-icons.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = file => readFileSync(join(root, file), 'utf8')

// The sizes a manifest is asked for today: "For Chromium, you must provide at least a 192x192 pixel
// icon and a 512x512 pixel icon" (web.dev, "Add a web app manifest"), and "Maskable icons should be
// 512 by 512 at least" (web.dev, Learn PWA, "Web app manifest"), which also calls the other Android
// sizes "no longer necessary". Each size is there for both purposes, so that a browser that wants
// one of them finds it in the purpose it takes.
const SIZES = [192, 512]
// One purpose an entry, two entries for two files: "We don't recommend using multiple purposes for
// maskable icons" (web.dev, "Adaptive icon support in PWAs with maskable icons"). A maskable picture
// keeps the logo small; shown unmasked it is a small logo with a wide margin.
const PURPOSES = ['any', 'maskable']
// "The icon is 180x180 pixels or 192x192 pixels" and "The background of the icon is not transparent"
// (Chrome for Developers, Lighthouse, "Does not provide a valid apple-touch-icon").
const TOUCH_SIZE = 180
// The safe zone of a maskable icon: a circle about its middle with a radius of two fifths of its width.
const SAFE = 0.4

/** The repository as this test reads it. The tests below ask the same of copies with one fault each. */
function repository() {
  return {
    manifest: JSON.parse(read('src/manifest.webmanifest')),
    page: read('src/index.html'),
    angular: JSON.parse(read('angular.json')),
    /** The bytes of a file under src/, or null. */
    file: name => existsSync(join(root, 'src', name)) ? readFileSync(join(root, 'src', name)) : null,
    /** The PNG files of the icons' folder, by name. */
    folder: readdirSync(join(root, FOLDER)).filter(name => name.endsWith('.png')),
    made: make(root),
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

/** What is wrong with one icon file: `bytes` of a PNG that should be a square of `size` on `ground`. */
function iconFaults(what, bytes, size, ground, { masked }) {
  if (!bytes) return [`${what}: there is no such file`]
  let picture
  try { picture = PNG.sync.read(bytes) } catch (error) { return [`${what}: not a PNG that can be read (${error.message})`] }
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
  if (clear) faults.push(`${what}: ${clear} pixel(s) are not opaque. A platform puts a colour of its own behind them, and the logo is black`)
  if (masked && pastZone) {
    faults.push(`${what}: ${pastZone} pixel(s) outside the safe zone (a circle about the middle with a radius of ${SAFE} of the width) are not the ground's colour: a mask may cut the logo there`)
  }
  // The logo has to be seen on its ground: a black logo on a dark ground is the fault this is about.
  if (seen < size * size / 20) {
    faults.push(`${what}: the logo does not stand out from the ground (${seen} of ${size * size} pixels are 3 to 1 or more away from it)`)
  }
  return faults
}

/** Everything that is wrong with the installed app's icons in `state`, as sentences. */
function faults(state) {
  const { manifest, page, angular, file, folder, made } = state
  const found = []
  const ground = hex(manifest.background_color)
  if (!ground) return [`the manifest's background_color is ${JSON.stringify(manifest.background_color)}, not a colour written #rrggbb: it is the ground of every icon`]
  const named = new Map() // a file of src/, and what names it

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
  const links = [...page.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(link => /\brel="apple-touch-icon"/.test(link))
  if (links.length !== 1) found.push(`src/index.html has ${links.length} apple-touch-icon links, not one: without it iOS takes none of the logo's files`)
  for (const link of links) {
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
  for (const [name, bytes] of made) {
    const there = file(prefix + name)
    if (!named.has(prefix + name)) found.push(`${FOLDER}/${name} is made by scripts/images/pwa-icons.mjs and neither the manifest nor the page names it`)
    if (!there || !there.equals(bytes)) {
      found.push(`${FOLDER}/${name} is not what scripts/images/pwa-icons.mjs makes of ${LOGO} and the manifest's background_color: run the script and commit its files`)
    }
  }
  for (const src of named.keys()) {
    if (src.startsWith(prefix) && !made.has(src.slice(prefix.length))) found.push(`${src} is named and scripts/images/pwa-icons.mjs does not make it`)
  }
  return found
}

test('every icon the manifest and the page name is opaque, on the manifest\'s ground, in the sizes and purposes a platform asks for, and what the script makes', () => {
  assert.deepEqual(faults(repository()), [])
})

test('the script makes the same bytes twice, and each file holds the logo and nothing else', () => {
  const first = make(root), second = make(root)
  assert.deepEqual([...first.keys()], ICONS.map(icon => icon.name))
  for (const [name, bytes] of first) assert.ok(bytes.equals(second.get(name)), name)
  // Every pixel of an icon is the ground, or lies where the scaled logo's picture lies.
  const ground = hex(JSON.parse(read('src/manifest.webmanifest')).background_color)
  for (const { name, size, logo } of ICONS) {
    const picture = PNG.sync.read(first.get(name)), edge = (size - logo) / 2
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const at = (y * size + x) * 4
        const inLogo = x + 1 > edge && x < size - edge && y + 1 > edge && y < size - edge
        assert.ok(inLogo || ground.every((c, i) => picture.data[at + i] === c), `${name}: the pixel ${x},${y} is beside the logo's picture and is not the ground`)
      }
    }
  }
})

// ---- The check is tried on copies with one fault each ----

/** A copy of a PNG with something done to its pixels: `change(data, width)` gets RGBA. */
function changed(bytes, change) {
  const picture = PNG.sync.read(bytes)
  change(picture.data, picture.width)
  return PNG.sync.write(picture)
}
/** `state` with other bytes for one file. */
const withFile = (state, name, bytes) => ({ ...state, file: asked => asked === name ? bytes : state.file(asked) })
const says = (found, words) => assert.ok(found.some(fault => words.every(word => fault.includes(word))),
  `no fault says ${JSON.stringify(words)}:\n  ${found.join('\n  ') || '(nothing found)'}`)

test('a fault of each kind is found', () => {
  const state = repository()
  assert.deepEqual(faults(state), [], 'the faults below are tried on a repository without one')
  const maskable = 'assets/icons/pwa/512-maskable.png', plain = 'assets/icons/pwa/192-any.png', touch = 'assets/icons/pwa/180-apple-touch-icon.png'
  const manifest = change => { const copy = structuredClone(state.manifest); change(copy); return { ...state, manifest: copy } }

  // A transparent pixel, in each kind of file.
  for (const name of [maskable, plain, touch]) {
    says(faults(withFile(state, name, changed(state.file(name), data => { data[3] = 0 }))), [name, 'not opaque'])
  }
  // The icons as they were: the logo on a transparent ground.
  says(faults(withFile(state, maskable, PNG.sync.write(PNG.sync.read(readFileSync(join(root, LOGO)))))), [maskable, 'not opaque'])
  // A logo that reaches past the safe zone: one dark pixel in a corner of a maskable file, and the same in a plain one, which may have it.
  const corner = data => { data[0] = data[1] = data[2] = 0 }
  says(faults(withFile(state, maskable, changed(state.file(maskable), corner))), [maskable, 'outside the safe zone', 'with a radius of 0.4 of the width'])
  assert.ok(!faults(withFile(state, plain, changed(state.file(plain), corner))).some(fault => fault.includes('safe zone')))
  // A ground that is not the manifest's, and a ground as dark as the logo: opaque, inside the zone, and nothing to see.
  says(faults(manifest(m => { m.background_color = '#000000' })), ['not the ground\'s colour'])
  const dark = data => { for (let at = 0; at < data.length; at += 4) data[at] = data[at + 1] = data[at + 2] = 0 }
  const allDark = faults({ ...manifest(m => { m.background_color = '#000000' }), file: name => changed(state.file(name), dark) })
  for (const name of [maskable, plain, touch]) says(allDark, [name, 'does not stand out'])
  says(faults(manifest(m => { m.background_color = 'white' })), ['background_color', '#rrggbb'])
  // A missing purpose, a missing size, and two purposes on one entry.
  says(faults(manifest(m => { m.icons.forEach(icon => { icon.purpose = 'maskable' }) })), ['no icon of 512x512 with the purpose any'])
  says(faults(manifest(m => { m.icons.forEach(icon => { delete icon.purpose }) })), ['purpose is undefined'])
  says(faults(manifest(m => { m.icons = m.icons.filter(icon => icon.sizes !== '192x192') })), ['no icon of 192x192 with the purpose maskable'])
  says(faults(manifest(m => { m.icons[0].purpose = 'any maskable' })), ['purpose is "any maskable"'])
  // A size that is not the file's, a file that is not there, a file the build does not copy.
  says(faults(manifest(m => { m.icons[0].sizes = '256x256' })), [m0(state), 'its entry says 256x256'])
  says(faults(withFile(state, plain, null)), [plain, 'no such file'])
  says(faults(manifest(m => { m.icons[0].src = 'assets/icons/pwa/original.png' })), ['original.png', 'does not copy it'])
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
  assert.ok(!faults({ ...state, folder: [...state.folder, 'older.png'] }).length, 'a file the build does not copy may lie in the folder, as the logo does')
  says(faults(manifest(m => { m.icons = m.icons.filter(icon => icon.src !== plain) })), ['192-any.png is made', 'names it'])
})

/** The first icon of the manifest, as a fault names it. */
function m0(state) { return state.manifest.icons[0].src }
