// Checks, in a real production build, that the site's logo is where a browser and a phone ask for it:
// the tab's icon and the icons of the installed app.
// Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// test/pwa-icons.test.mjs holds the logo's files in the source: opaque, in the sizes and purposes a
// platform asks for, made by scripts/images/pwa-icons.mjs of one drawing. Four things it cannot see
// are in the build alone. A PNG is copied only where a line of angular.json says so. A visit can
// begin on any page (the list, a card's page, the rules question page, Birdle's), each a copy of the
// shell, and a browser reads the tab's icon, the manifest and the Home Screen icon for iOS from the
// page it is on, against that page's <base href>. The service worker must not fetch for every
// visitor an icon that no page draws, has to fetch the one icon that the band at the head of the
// list's page draws its bird from, and has to fetch the tab's icon with every version, because
// its address never changes. And no file of what is published may be one of the logo the site had
// before, whatever its name or folder.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const pages = ['index.html', '404.html', 'rulings.html', 'birdle.html', ...readdirSync(join(dist, 'card')).map(file => `card/${file}`)]
  .filter(file => file.endsWith('.html'))

/** The tags of a page's head that say where the tab's icon, the app's icons and the colour are, as written. */
const tags = html => [...html.matchAll(/<(?:link|meta)\b[^>]*>/g)].map(m => m[0])
  .filter(tag => /\brel="(?:icon|manifest|apple-touch-icon)"|\bname="theme-color"/.test(tag))
const attribute = (tag, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
const source = tags(readFileSync(join(root, 'src', 'index.html'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'))

test('the build has every icon the manifest names, as the source has it', () => {
  assert.equal(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'), readFileSync(join(root, 'src', 'manifest.webmanifest'), 'utf8'))
  assert.ok(manifest.icons.length > 0)
  for (const icon of manifest.icons) {
    assert.ok(existsSync(join(dist, icon.src)), `the build has no ${icon.src}: angular.json copies a PNG of that folder only if its name begins with a digit`)
    assert.ok(readFileSync(join(dist, icon.src)).equals(readFileSync(join(root, 'src', icon.src))), `${icon.src} is not the source's file`)
  }
})

test('every page names the tab\'s icon, the manifest, the Home Screen icon for iOS and the colour as src/index.html does, and each address is a file under the site\'s own folder', () => {
  assert.deepEqual(source.map(tag => attribute(tag, 'rel') ?? attribute(tag, 'name')), ['icon', 'manifest', 'apple-touch-icon', 'theme-color'])
  assert.equal(attribute(source[0], 'href'), 'favicon.ico', 'the tab\'s icon keeps its address')
  assert.equal(attribute(source[3], 'content').toLowerCase(), manifest.theme_color.toLowerCase())
  assert.ok(pages.length > 800, `only ${pages.length} pages found`)
  const wrong = []
  for (const page of pages) {
    const html = readFileSync(join(dist, page), 'utf8')
    if (JSON.stringify(tags(html)) !== JSON.stringify(source)) { wrong.push(`${page}: ${tags(html).join(' ') || 'no such tag'}`); continue }
    // A card's page is /wingsearch/card/<id>: without the base, `assets/...` would be asked for under card/.
    const base = /<base href="([^"]*)">/.exec(html)?.[1]
    if (!base || !base.startsWith('/') || !base.endsWith('/')) { wrong.push(`${page}: its <base href> is ${base}`); continue }
    for (const tag of tags(html).slice(0, 3)) {
      const path = new URL(attribute(tag, 'href'), `https://site.invalid${base}`).pathname
      if (!path.startsWith(base) || !existsSync(join(dist, path.slice(base.length)))) wrong.push(`${page}: ${attribute(tag, 'href')} is ${path}, which is no file of the build`)
    }
  }
  assert.deepEqual(wrong, [])
})

// Two icons of the installed app are also pictures of a page. The bar of a card's page shows the
// logo's bird from one, in a window from 860px wide, and the band at the head of the list's page
// draws its bird from the other (BAND_LOGO in src/app/band/band.component.ts). A picture that a
// page draws is fetched by the worker itself, so that the page has it without a connection
// (test/offline-pictures.test.mjs).
const DRAWN_BY_A_CARDS_PAGE = 'assets/icons/pwa/192-any-perch.png'

test('the service worker fetches the manifest with every version, and of the installed app\'s icons only those a page draws', () => {
  const worker = JSON.parse(readFileSync(join(dist, 'ngsw.json'), 'utf8'))
  const base = /<base href="([^"]*)">/.exec(readFileSync(join(dist, 'index.html'), 'utf8'))[1]
  const band = /BAND_LOGO = '([^']+)'/.exec(readFileSync(join(root, 'src', 'app', 'band', 'band.component.ts'), 'utf8'))?.[1]
  assert.ok(band && manifest.icons.some(icon => icon.src === band), `the band's picture, ${band}, is no icon the manifest names`)
  const drawn = [DRAWN_BY_A_CARDS_PAGE, band].map(src => base + src).sort()
  const icons = [...manifest.icons.map(icon => icon.src), attribute(source[2], 'href')].map(src => base + src)
  const fetched = worker.assetGroups.filter(group => group.installMode === 'prefetch').flatMap(group => group.urls)
  assert.ok(fetched.includes(base + band), 'the picture of the band\'s bird is not among the files the worker fetches by itself')
  assert.ok(fetched.includes(`${base}manifest.webmanifest`), 'the manifest is no longer among the files the worker fetches by itself')
  // The tab's icon keeps its address, so a visitor whose worker has the site is shown a changed one
  // only because the worker fetches the file of each version by its hash.
  assert.ok(fetched.includes(`${base}favicon.ico`), 'the tab\'s icon is no longer among the files the worker fetches by itself')
  assert.deepEqual(icons.filter(icon => fetched.includes(icon)).sort(), drawn,
    'of the icons, every visitor\'s worker downloads the one a card\'s page draws and the one the band draws, and no other: no page draws another')
  // Each is still a file the worker knows, so that it serves the one of its version once a phone has asked for it.
  const known = worker.assetGroups.flatMap(group => group.urls)
  assert.deepEqual(icons.filter(icon => !known.includes(icon)), [])
})

test('the tab\'s icon is the source\'s file, and no file of the build is one of the logo the site had before or the drawing itself', () => {
  const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
  const before = JSON.parse(readFileSync(join(root, 'scripts', 'images', 'logo-before.json'), 'utf8')).files
  // The drawing is a file of the tools: the build holds the pictures made of it, and not the drawing.
  const drawing = sha256(readFileSync(join(root, 'scripts', 'images', 'logo.svg')))
  const files = folder => readdirSync(join(dist, folder), { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? files(join(folder, entry.name)) : [join(folder, entry.name)])
  const all = files('')
  assert.ok(all.length > 3000, `only ${all.length} files found in the build`)
  const wrong = []
  if (!readFileSync(join(dist, 'favicon.ico')).equals(readFileSync(join(root, 'src', 'favicon.ico')))) wrong.push('favicon.ico is not the source\'s file')
  for (const file of all) {
    const hash = sha256(readFileSync(join(dist, file)))
    if (before[hash]) wrong.push(`${file} is a file of the logo the site had until December 2026, ${before[hash]}`)
    if (hash === drawing) wrong.push(`${file} is the drawing the logo's files are made of: it is not published`)
  }
  assert.deepEqual(wrong, [])
})
