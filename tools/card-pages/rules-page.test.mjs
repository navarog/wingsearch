// The rules question page (/rulings) is behind one flag, `RULES_PAGE` in
// src/app/store/rules-page.ts. The app's doors are held by src/app/rules-page.spec.ts; this holds
// the page tool's: the file the build has for the page's address, and the page's line of the
// sitemap. Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// The first tests need no build: they run the tool's pieces both ways, whatever the flag says. The
// last ones read the build and hold it to the state the flag's line says, so they do not change
// when the line does.
//
// With the page, the build is what it was: rulings.html is the page's own file and the sitemap
// lists its address. Without it, rulings.html is the list's page under that name, so that a link
// from before is answered with status 200 and the app shows the list; the sitemap does not list
// the address, and no page, manifest or list of the build leads to it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SITE, RULINGS_FILE, RULINGS_URL, RULINGS_TITLE, DAILY_FILE, DAILY_URL, RULES_PAGE_SOURCE, cardUrl, generate, loadCards,
  readRulesPage, renderRulingsGonePage, renderRulingsPage, rulesPageIn, sitemapUrls,
} from './card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const cards = loadCards(join(root, 'src', 'assets', 'data'))
const first = (html, pattern) => (html.match(pattern) || [])[1] ?? ''
const locs = xml => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1])

// A stand-in for the built index.html, with everything the generator rewrites in a page.
const SHELL = `<!doctype html>
<html lang="en">
<head>
  <title>Wingsearch - Wingspan cards search</title>
  <base href="/wingsearch/">
  <meta name="description" content="Browse all cards of popular board game Wingspan">
  <meta property="og:image" content="https://navarog.github.io/wingsearch/assets/ogimage.jpg">
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:description" content="Not sure how to play a card?" />
</head>
<body><app-root></app-root></body>
</html>`

const CANONICAL_HOME = '  <link rel="canonical" href="https://navarog.github.io/wingsearch/">'

// ---- the tool's pieces, both ways ----

test('the tool reads the flag from its one line of the app\'s source', () => {
  assert.equal(RULES_PAGE_SOURCE, 'src/app/store/rules-page.ts')
  const source = readFileSync(join(root, RULES_PAGE_SOURCE), 'utf8')
  const lines = source.split('\n').filter(line => /^export const RULES_PAGE\b/.test(line))
  assert.equal(lines.length, 1, 'one line of the file sets the flag')
  assert.equal(readRulesPage(), lines[0].endsWith('= true'), 'what the tool reads is what that line says')

  assert.equal(rulesPageIn('export const RULES_PAGE: boolean = true'), true)
  assert.equal(rulesPageIn('/** About it. */\nexport const RULES_PAGE: boolean = false\n\nlet shown = RULES_PAGE\n'), false)
  // A line the tool cannot read is an error, never a guess: the build stops.
  for (const unread of ['', 'export const RULES_PAGE = true', 'export const RULES_PAGE: boolean = !0',
    '// export const RULES_PAGE: boolean = true', 'export const RULES_PAGE: boolean = true // for now',
    'export const RULES_PAGE: boolean = location.search.includes(\'rules\')'])
    assert.throws(() => rulesPageIn(unread), /RULES_PAGE/, unread)
})

test('the sitemap lists the page\'s address with the page and not without it', () => {
  const withPage = sitemapUrls(cards, true)
  const without = sitemapUrls(cards, false)
  assert.deepEqual(withPage, [SITE, RULINGS_URL, DAILY_URL, ...cards.map(c => cardUrl(c.id))])
  assert.deepEqual(without, [SITE, DAILY_URL, ...cards.map(c => cardUrl(c.id))])
  assert.deepEqual(withPage.filter(url => !without.includes(url)), [RULINGS_URL], 'the two differ by that one address')
  assert.equal(without.filter(url => /rulings/.test(url)).length, 0)
})

test('without the page, the file of its address is the list\'s page: the shell, and the list\'s address as the canonical one', () => {
  const html = renderRulingsGonePage(SHELL)
  // The shell and one line more, before the end of the head.
  const shell = SHELL.split('\n')
  const added = html.split('\n').filter(line => !shell.includes(line))
  assert.deepEqual(added, [CANONICAL_HOME])
  assert.equal(html.replace(CANONICAL_HOME + '\n', ''), SHELL)
  assert.match(html, /<link rel="canonical" href="https:\/\/navarog\.github\.io\/wingsearch\/">\n<\/head>/)
  // The list's own title and description, nothing drawn before the app starts, and no word of the rules page.
  assert.equal(first(html, /<title>([^<]*)<\/title>/), 'Wingsearch - Wingspan cards search')
  assert.equal(first(html, /<meta name="description" content="([^"]*)">/), 'Browse all cards of popular board game Wingspan')
  assert.ok(html.includes('<app-root></app-root>'), 'an empty <app-root>')
  assert.doesNotMatch(html, /rulings|Rules question/i)
  assert.throws(() => renderRulingsGonePage(SHELL.replace('</head>', '')), /<\/head>/)
})

// The generator itself, on a stand-in build in a folder of temporary files: the shell above and
// the data files of the repository that the generator reads, the index of the part about the bird
// among them.
test('the generator writes the page\'s file and the sitemap as it is told, and everything else the same', t => {
  const build = on => {
    const dir = mkdtempSync(join(tmpdir(), 'rules-page-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    mkdirSync(join(dir, 'assets', 'data', 'bird-side'), { recursive: true })
    writeFileSync(join(dir, 'index.html'), SHELL)
    for (const file of [
      'master.json', 'hummingbirds.json', 'bonus.json', 'community-art.json', 'extra-assets.json',
      join('bird-side', 'index.json'),
    ])
      cpSync(join(root, 'src', 'assets', 'data', file), join(dir, 'assets', 'data', file))
    assert.equal(generate(dir, on), cards.length)
    return dir
  }
  const [withPage, without] = [build(true), build(false)]
  const read = (dir, file) => readFileSync(join(dir, file), 'utf8')

  assert.equal(read(withPage, RULINGS_FILE), renderRulingsPage(SHELL))
  assert.ok(read(withPage, RULINGS_FILE).includes(`<title>${RULINGS_TITLE}</title>`), 'the page\'s own title')
  assert.deepEqual(locs(read(withPage, 'sitemap.xml')).slice(0, 4), [SITE, RULINGS_URL, DAILY_URL, cardUrl(cards[0].id)])
  assert.equal(locs(read(withPage, 'sitemap.xml')).length, cards.length + 3)

  assert.equal(read(without, RULINGS_FILE), renderRulingsGonePage(SHELL))
  assert.deepEqual(locs(read(without, 'sitemap.xml')).slice(0, 3), [SITE, DAILY_URL, cardUrl(cards[0].id)])
  assert.equal(locs(read(without, 'sitemap.xml')).length, cards.length + 2)
  assert.doesNotMatch(read(without, 'sitemap.xml'), /rulings/)

  // The two builds have the same files, and but for those two each file is the same in both.
  const files = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(dir.length + 1)).sort()
  assert.deepEqual(files(without), files(withPage))
  assert.ok(files(without).length > cards.length + 5, `only ${files(without).length} files`)
  const differ = files(without).filter(file => read(without, file) !== read(withPage, file))
  assert.deepEqual(differ, [RULINGS_FILE, 'sitemap.xml'])
})

// ---- the build, held to the state the flag's line says ----

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const rulesPage = readRulesPage()
const state = rulesPage ? 'the site has the rules question page' : 'the site has no rules question page'
const built = file => readFileSync(join(dist, file), 'utf8')
const shell = built('index.html')

test(`${state}: the build's file for the page's address is ${rulesPage ? 'the page\'s own' : 'the list\'s page'}`, () => {
  assert.ok(existsSync(join(dist, RULINGS_FILE)), `${RULINGS_FILE} is not in the build: Pages would answer the address with status 404`)
  // The file is named after the route the app declares, with the page or without it.
  const router = readFileSync(join(root, 'src', 'app', 'store', 'router.ts'), 'utf8')
  assert.equal(`${router.match(/export const RULINGS_PATH = '([^']*)'/)[1]}.html`, RULINGS_FILE)

  const rulings = built(RULINGS_FILE)
  assert.equal(rulings, rulesPage ? renderRulingsPage(shell) : renderRulingsGonePage(shell))
  if (rulesPage) {
    assert.match(first(rulings, /<title>([^<]*)<\/title>/), /^Rules questions/)
    assert.ok(rulings.includes(`<link rel="canonical" href="${RULINGS_URL}">`), 'its own address as the canonical one')
  } else {
    assert.equal(first(rulings, /<title>([^<]*)<\/title>/), first(shell, /<title>([^<]*)<\/title>/), 'the list\'s title')
    assert.equal(first(rulings, /<meta name="description" content="([^"]*)">/), first(shell, /<meta name="description" content="([^"]*)">/))
    assert.ok(rulings.includes(`<link rel="canonical" href="${SITE}">`), 'the list\'s address as the canonical one')
    assert.equal(rulings.split('<link rel="canonical"').length - 1, 1)
    assert.ok(rulings.includes('<app-root></app-root>'), 'nothing is drawn in it before the app starts')
    assert.doesNotMatch(rulings, /Rules question|rules question|closest rulings/, 'the file speaks of the rules question page')
  }
})

test(`${state}: the sitemap ${rulesPage ? 'lists' : 'does not list'} the page's address`, () => {
  const listed = locs(built('sitemap.xml'))
  assert.equal(listed.includes(RULINGS_URL), rulesPage)
  assert.deepEqual(listed.filter(url => /\/rulings\b/.test(url)), rulesPage ? [RULINGS_URL] : [])
  assert.equal(listed.length, cards.length + (rulesPage ? 3 : 2))
})

// A link is an address in an attribute of a page that a browser, a crawler or a link preview
// follows or reads as the page's own: `href`, `src`, and `content` (the canonical address, og:url).
// The app's own links are drawn when it runs; the browser tests hold those (e2e/rules-page.spec.ts).
test(`${state}: ${rulesPage ? 'only the page\'s own file names its address' : 'no page, manifest or list of the build leads to the page'}`, () => {
  const pages = ['index.html', '404.html', RULINGS_FILE, DAILY_FILE, ...readdirSync(join(dist, 'card')).map(file => `card/${file}`)]
  assert.ok(pages.length > cards.length, `only ${pages.length} pages looked through`)
  const base = shell.match(/<base href="([^"]*)">/)[1]
  const leads = html => [...html.matchAll(/\s(?:href|src|content)="([^"]*)"/g)].map(m => m[1])
    .filter(ref => /^(https?:)?[^\s:]*$/.test(ref) || ref.startsWith(SITE))
    .map(ref => new URL(ref, 'https://navarog.github.io' + base).href)
    .filter(url => /^https:\/\/navarog\.github\.io\/wingsearch\/rulings(\.html)?(?:[?#]|$)/.test(url))
  const naming = pages.filter(page => leads(built(page)).length)
  assert.deepEqual(naming, rulesPage ? [RULINGS_FILE] : [])

  // The page's own address and file, under the site's folder, and nothing else: a language's
  // translated rulings are files of another folder (assets/data/rulings/) and are no way to the page.
  const thePage = url => /^\/wingsearch\/rulings(\.html)?\/?$/.test(new URL(url, 'https://navarog.github.io' + base).pathname)

  // The installed app: no shortcut, start address or other address of the manifest opens the page.
  // (A shortcut to another page, such as the puzzle's, is none of this test's business.)
  const named = []
  const walk = (value, key) => {
    if (typeof value === 'string') {
      if (/^(start_url|scope|id|url|action)$/.test(key) && thePage(value)) named.push(`${key}: ${value}`)
    } else if (value && typeof value === 'object')
      for (const [name, inner] of Object.entries(value)) walk(inner, Array.isArray(value) ? key : name)
  }
  walk(JSON.parse(built('manifest.webmanifest')), '')
  assert.deepEqual(named, [], 'the manifest names the page\'s address: the installed app would open the page whatever the flag says')

  // Nor does the service worker keep the page's file, with the page or without: every file it
  // lists, by group and by hash.
  const worker = JSON.parse(built('ngsw.json'))
  const listed = [...worker.assetGroups.flatMap(group => group.urls), ...Object.keys(worker.hashTable)]
  assert.ok(listed.length > 100, `only ${listed.length} files read from the worker's lists`)
  assert.deepEqual([...new Set(listed.filter(thePage))], [],
    'the service worker lists the rules question page\'s file: it would keep the page and answer its address by itself')
  // And robots.txt has no line about the address.
  const robots = built('robots.txt').split('\n').filter(line => /\/rulings(\.html)?\/?\s*$/.test(line))
  assert.deepEqual(robots, [], 'robots.txt has a line about the page\'s address')
})
