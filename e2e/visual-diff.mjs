// Screenshots the same fixed list of views in two builds of the site and compares them pixel by
// pixel, so a pull request shows what it changed on screen.
//
//   node e2e/visual-diff.mjs <base-site> <head-site> [out=visual-diff]
//
// VISUAL_DIFF_VIEWS=home-desktop,filters-phone shoots only the views named (the names are in
// VIEWS below); VISUAL_DIFF_PORT moves the two local servers from ports 4180 and 4181.
//
// <base-site> and <head-site> are `npm run build-pages` outputs (dist/wingsearch). Both are shot
// here, in one browser, one after the other, which is why no baseline images are committed: a
// screenshot taken on another machine differs in font rasterization before anything has changed.
//
// Writes <out>/index.html (side by side, with the changed pixels highlighted), <out>/summary.md
// (the table CI prints into the job summary) and <out>/summary.json. It reports; it never fails
// because something changed, since an intended visual change must not block a pull request. It
// exits non-zero when it could not take the screenshots at all, and when a page of either build
// asked another host for something.
//
// The site serves everything it shows, its fonts included, and none of these views accepts
// cookies, so no page here has a reason to ask any other host, the analytics hosts included.
// Every such request is refused, as in the browser tests (e2e/fixtures.ts): nothing this script
// does reaches another server. A page that tried is named in the report, and the script then
// ends with an error after writing it, because the pictures of that build are not what a
// visitor sees (a font or a picture from another host is missing from them).
import { readFileSync, writeFileSync } from 'node:fs'
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { serve } from './pages-server.mjs'

const [baseSite, headSite, outDir = 'visual-diff'] = process.argv.slice(2)
if (!baseSite || !headSite) {
  console.error('usage: node e2e/visual-diff.mjs <base-site> <head-site> [out-dir]')
  process.exit(2)
}
const PORT = Number(process.env.VISUAL_DIFF_PORT || 4180)
const ATTEMPTS = 3
/** True for an address the browser has to ask a server for (not `data:`, `blob:` or `about:`). */
const fetched = url => /^(https?|wss?):/.test(url)

const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
// Same scale as the smoke tests' phone project in playwright.config.ts.
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
// Without an answer the banner covers the bottom of the grid, so only the first-visit views keep it.
// `denied` is an answer that loads no analytics. The page keeps the banner away for `1` too, but
// only the one-button banner it replaced did that, which is the base of the pull request that
// brought in the two-button one; `cookiesFor` sends both so that comparison is banner-free as well.
const CONSENT = { consent: 'denied' }

// The filters are shown by the button of the row under the search row, which says whether they
// are open: beside the list they are open when the page opens. A build from before that button
// has the filters in a panel, whose header opens them; the two builds of a comparison can differ
// in this, so each is opened by what it has.
const openFilters = async page => {
  const button = page.locator('app-search .found .filters-toggle')
  if (await button.count()) {
    if (await button.getAttribute('aria-expanded') !== 'true') {
      await button.focus()
      await button.press('Enter')
    }
    await page.locator('app-search .found .filters-toggle[aria-expanded="true"]').waitFor()
    return
  }
  const header = page.locator('mat-expansion-panel-header')
  await header.focus()
  await header.press('Enter')
  await page.locator('mat-expansion-panel-header[aria-expanded="true"]').waitFor()
}
const search = text => async page => {
  await page.getByRole('textbox', { name: 'Search birds and bonus cards' }).fill(text)
}
// The daily puzzle shows a newcomer how to play, in a sheet over the page. The sheet is closed by
// its one button, as a visitor closes it, so that the picture is of the puzzle's page: the band,
// the head, the guess field and what the tiles say. The puzzle is the one of the day the pictures
// are taken on, the same in both builds, and an empty game names no bird.
const startGuessing = async page => {
  const start = page.locator('app-daily-help dialog[open] button.done')
  await start.waitFor()
  await start.click()
  await page.locator('app-daily-help dialog:not([open])').waitFor({ state: 'attached' })
}
// The suggestions of the bonus cards field, open: the filters shown, then a press on the field,
// which brings the field into the window. The list is shot as it opens, its first rows.
const bonusList = async page => {
  await openFilters(page)
  await page.locator('mat-form-field.long-field').click()
  await page.locator('mat-option.bonus-card-option').first().waitFor()
}

// The list scrolled down: in a window from 1024px wide the head of the page is then its thin form,
// the search row with the site's name, the logo's bird and the doors in it (src/app/band/head-form.ts).
const scrolledDown = async page => {
  await page.evaluate(() => window.scrollTo(0, 600))
}

// The fixed list. Each is a path, a device, cookies set before load, and an optional action;
// `puzzle` says that the view is the daily puzzle's page and not the list's.
// Card order is the reducer's own sort, which only the data changes, so the grid is stable.
const VIEWS = [
  { name: 'home-desktop', title: 'First visit, desktop', device: DESKTOP, path: './' },
  { name: 'home-phone', title: 'First visit, phone', device: PHONE, path: './' },
  { name: 'grid-desktop', title: 'Card grid, desktop', device: DESKTOP, path: './', cookies: CONSENT },
  { name: 'grid-phone', title: 'Card grid, phone', device: PHONE, path: './', cookies: CONSENT },
  { name: 'grid-scrolled-desktop', title: 'Card grid scrolled down, desktop', device: DESKTOP, path: './', cookies: CONSENT, act: scrolledDown },
  { name: 'filters-desktop', title: 'Filter panel open, desktop', device: DESKTOP, path: './', cookies: CONSENT, act: openFilters },
  { name: 'filters-phone', title: 'Filter panel open, phone', device: PHONE, path: './', cookies: CONSENT, act: openFilters },
  { name: 'search-desktop', title: 'Search "hawk", desktop', device: DESKTOP, path: './', cookies: CONSENT, act: search('hawk') },
  { name: 'bird-desktop', title: 'Bird detail (Osprey), desktop', device: DESKTOP, path: 'card/182', cookies: CONSENT },
  { name: 'bird-phone', title: 'Bird detail (Osprey), phone', device: PHONE, path: 'card/182', cookies: CONSENT },
  { name: 'bonus-desktop', title: 'Bonus detail (Anatomist), desktop', device: DESKTOP, path: 'card/1000', cookies: CONSENT },
  { name: 'hummingbird-desktop', title: 'Hummingbird detail, desktop', device: DESKTOP, path: 'card/2000', cookies: CONSENT },
  { name: 'german-desktop', title: 'German, desktop', device: DESKTOP, path: './', cookies: { ...CONSENT, language: 'de' } },
  { name: 'birdle-desktop', title: 'Birdle, an empty game, desktop', device: DESKTOP, path: 'birdle', puzzle: true, act: startGuessing },
  { name: 'birdle-phone', title: 'Birdle, an empty game, phone', device: PHONE, path: 'birdle', puzzle: true, act: startGuessing },
  { name: 'bonus-list-desktop', title: 'Bonus cards field, list open, desktop', device: DESKTOP, path: './', cookies: CONSENT, act: bonusList },
  { name: 'bonus-list-phone', title: 'Bonus cards field, list open, phone', device: PHONE, path: './', cookies: CONSENT, act: bonusList },
]

const only = process.env.VISUAL_DIFF_VIEWS?.split(',').map(name => name.trim()).filter(Boolean)
const unknown = (only || []).filter(name => !VIEWS.some(view => view.name === name))
if (unknown.length) {
  console.error(`VISUAL_DIFF_VIEWS names no such view: ${unknown.join(', ')}. The views are ${VIEWS.map(view => view.name).join(', ')}`)
  process.exit(2)
}
const views = only ? VIEWS.filter(view => only.includes(view.name)) : VIEWS

// Animations and transitions off, the text caret hidden: everything that depends on when the
// shot happens to be taken rather than on what the page is.
const FREEZE = `*, *::before, *::after {
  animation-duration: 0s !important; animation-delay: 0s !important;
  transition-duration: 0s !important; transition-delay: 0s !important;
  caret-color: transparent !important;
}`

/** Waits until nothing on screen is still arriving: network, fonts, and every image and
 *  background image in the document. */
async function settle(page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await document.fonts.ready
    const urls = new Set()
    for (const el of document.querySelectorAll('*')) {
      const bg = getComputedStyle(el).backgroundImage
      for (const m of bg.matchAll(/url\("?(.*?)"?\)/g)) urls.add(m[1])
    }
    await Promise.all([
      ...[...document.images].filter(img => img.loading !== 'lazy' || img.getBoundingClientRect().top < innerHeight)
        .map(img => img.decode().catch(() => undefined)),
      ...[...urls].map(src => new Promise(done => {
        const img = new Image()
        img.onload = img.onerror = done
        img.src = src
      })),
    ])
  })
  await page.waitForLoadState('networkidle')
  // Two frames, so layout triggered by the last image to arrive has been painted.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

/**
 * The view's cookies for `origin`. A `consent` answer also goes in as the old banner's `1`, on the
 * app's own path so a build that only knows `1` reads that copy first (the browser lists the more
 * specific path first). A build that knows `denied` prefers it to `1`, so both stay banner-free.
 */
function cookiesFor(values, origin) {
  const cookies = Object.entries(values).map(([name, value]) => ({ name, value, url: origin }))
  if (values.consent && values.consent !== '1')
    cookies.push({ name: 'consent', value: '1', domain: new URL(origin).hostname, path: '/wingsearch/' })
  return cookies
}

/** Shoots one view of the build served at `origin`; resolves to the requests the page made to any other host, all refused. */
async function shoot(browser, origin, view, file) {
  const context = await browser.newContext({ ...view.device, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const own = url => new URL(url).origin === origin
  const offSite = []
  await context.route(url => fetched(url.href) && !own(url.href), route => route.abort('blockedbyclient'))
  context.on('request', request => {
    if (fetched(request.url()) && !own(request.url())) offSite.push(request.url())
  })
  const url = new URL(view.path, `${origin}/wingsearch/`).href
  const cookies = cookiesFor(view.cookies || {}, origin)
  if (cookies.length) await context.addCookies(cookies)
  const page = await context.newPage()
  try {
    await page.goto(url)
    await page.addStyleTag({ content: FREEZE })
    // What a view is there with: the puzzle's own page, which draws neither the search form nor
    // the list, or the search form with a card's dialog or the list's first card.
    if (view.puzzle) await page.locator('app-daily-page').waitFor()
    else {
      await page.locator('app-search').waitFor()
      if (view.path.startsWith('card/')) await page.getByRole('dialog').waitFor()
      else await page.locator('.card-grid .card-tile').first().waitFor()
    }
    if (view.act) await view.act(page)
    await settle(page)
    // FitTextDirective refits from a ResizeObserver, so text can still be moving after the
    // network is quiet. Take shots until two in a row agree, as toHaveScreenshot does.
    let shot = await page.screenshot({ animations: 'disabled', caret: 'hide' })
    for (let attempt = 0; attempt < 10; attempt++) {
      await page.waitForTimeout(150)
      const next = await page.screenshot({ animations: 'disabled', caret: 'hide' })
      if (next.equals(shot)) break
      shot = next
    }
    await writeFile(file, shot)
  } finally {
    await context.close()
  }
  return offSite
}

/** Compares two PNGs, padding the smaller one so a size change counts as changed pixels. */
function compare(baseFile, headFile, diffFile) {
  const a = readPng(baseFile)
  const b = readPng(headFile)
  const width = Math.max(a.width, b.width)
  const height = Math.max(a.height, b.height)
  const pad = img => {
    if (img.width === width && img.height === height) return img.data
    const out = new PNG({ width, height })
    PNG.bitblt(img, out, 0, 0, img.width, img.height, 0, 0)
    return out.data
  }
  const diff = new PNG({ width, height })
  const changed = pixelmatch(pad(a), pad(b), diff.data, width, height, { threshold: 0.1 })
  writePng(diffFile, diff)
  return { changed, total: width * height, resized: a.width !== b.width || a.height !== b.height }
}

const readPng = file => PNG.sync.read(readFileSync(file))
const writePng = (file, png) => writeFileSync(file, PNG.sync.write(png))

const escape = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const percent = r => (100 * r.changed / r.total).toFixed(2) + '%'

function report(results) {
  const rows = results.map(r => `
  <section class="${r.changed || r.offSite.base.length || r.offSite.head.length ? 'changed' : 'same'}">
    <h2>${escape(r.title)} <span>${percent(r)} of pixels changed${r.resized ? ', size changed' : ''}</span></h2>${
  ['base', 'head'].filter(build => r.offSite[build].length).map(build => `
    <p class="off-site">The ${build} build asked another host, and was refused: ${r.offSite[build].map(escape).join(', ')}</p>`).join('')}
    <div class="row">
      <figure><figcaption>base</figcaption><a href="${r.name}/base.png"><img src="${r.name}/base.png"></a></figure>
      <figure><figcaption>head</figcaption><a href="${r.name}/head.png"><img src="${r.name}/head.png"></a></figure>
      <figure><figcaption>changed pixels in red</figcaption><a href="${r.name}/diff.png"><img src="${r.name}/diff.png"></a></figure>
    </div>
  </section>`).join('')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Wingsearch visual comparison</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 16px; }
  section { border-top: 1px solid #ccc; padding: 8px 0; }
  section.same { opacity: .55; }
  .off-site { color: #b00020; overflow-wrap: anywhere; }
  h2 { font-size: 16px; } h2 span { font-weight: normal; color: #555; }
  .row { display: flex; gap: 8px; align-items: flex-start; }
  figure { margin: 0; flex: 1; min-width: 0; } img { max-width: 100%; border: 1px solid #ddd; }
  figcaption { color: #555; }
  @media (max-width: 700px) { .row { flex-direction: column; } }
</style></head><body>
<h1>Visual comparison: base vs head</h1>
<p>${results.filter(r => r.changed).length} of ${results.length} views changed. Both builds were shot in the same browser,
one after the other.</p>
${rows}
</body></html>
`
}

function summary(results) {
  const lines = [
    '### Visual comparison against the base branch',
    '',
    '| View | Changed pixels |',
    '|---|---|',
    ...results.map(r => `| ${r.title} | ${r.changed ? '**' + percent(r) + '**' : '0.00%'}${r.resized ? ' (size changed)' : ''} |`),
    '',
    `${results.filter(r => r.changed).length} of ${results.length} views changed. ` +
      'Download the `visual-diff` artifact and open `index.html` for the side-by-side images.',
    '',
  ]
  const asked = offSiteRequests(results)
  if (asked.length) {
    lines.push('**A page asked another host for something.** The site serves everything it shows, so each of ' +
      'these was refused, and the pictures of that build lack whatever it was:', '',
      ...asked.map(a => `- ${a.build} build: \`${a.url}\` (${a.views.length} of ${results.length} views)`), '')
  }
  return lines.join('\n')
}

/** Every address on another host that a page of either build asked for, with the views that asked. */
function offSiteRequests(results) {
  const asked = new Map()
  for (const r of results) {
    for (const build of ['base', 'head']) {
      for (const url of r.offSite[build]) {
        const key = `${build} ${url}`
        if (!asked.has(key)) asked.set(key, { build, url, views: [] })
        asked.get(key).views.push(r.title)
      }
    }
  }
  return [...asked.values()]
}

async function main() {
  const out = resolve(outDir)
  const sites = { base: resolve(baseSite), head: resolve(headSite) }
  const servers = {
    base: await serve(sites.base, PORT),
    head: await serve(sites.head, PORT + 1),
  }
  const browser = await chromium.launch()
  const results = []
  try {
    for (const view of views) {
      const dir = join(out, view.name)
      await mkdir(dir, { recursive: true })
      // A view that differs is shot again, up to ATTEMPTS times, and the closest pair is kept.
      // A real change survives every attempt; a one-off (FitTextDirective occasionally settles
      // on a smaller size for the same text) does not.
      let result
      const offSite = { base: new Set(), head: new Set() }
      for (let attempt = 1; attempt <= ATTEMPTS && !(result?.changed === 0); attempt++) {
        const files = ['base', 'head', 'diff'].map(n => join(dir, `${n}-${attempt}.png`))
        for (const url of await shoot(browser, `http://127.0.0.1:${PORT}`, view, files[0])) offSite.base.add(url)
        for (const url of await shoot(browser, `http://127.0.0.1:${PORT + 1}`, view, files[1])) offSite.head.add(url)
        const next = { ...compare(...files), files }
        if (!result || next.changed < result.changed) result = next
      }
      for (const [i, n] of ['base', 'head', 'diff'].entries()) await rename(result.files[i], join(dir, `${n}.png`))
      for (const file of await readdir(dir)) if (/-\d+\.png$/.test(file)) await rm(join(dir, file))
      delete result.files
      result = { name: view.name, title: view.title, ...result, offSite: { base: [...offSite.base], head: [...offSite.head] } }
      results.push(result)
      const refused = offSite.base.size + offSite.head.size
      console.log(`${view.name.padEnd(22)} ${percent(result).padStart(7)}${result.resized ? '  (size changed)' : ''}` +
        (refused ? `  (${refused} request${refused === 1 ? '' : 's'} to another host, refused)` : ''))
    }
  } finally {
    await browser.close()
    for (const server of Object.values(servers)) server.close()
  }
  await writeFile(join(out, 'index.html'), report(results))
  await writeFile(join(out, 'summary.md'), summary(results))
  await writeFile(join(out, 'summary.json'), JSON.stringify(results, null, 2) + '\n')
  console.log(`\n${results.filter(r => r.changed).length} of ${results.length} views changed. Report: ${join(out, 'index.html')}`)
  const asked = offSiteRequests(results)
  if (asked.length) {
    console.error(`\nA page asked another host for something. Each request was refused:\n` +
      asked.map(a => `  ${a.build} build: ${a.url}\n    in ${a.views.join('; ')}`).join('\n') +
      '\nThe site serves everything it shows; see e2e/README.md, "Visual comparison".')
    process.exitCode = 1
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
