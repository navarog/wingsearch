import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page, Route } from '@playwright/test'
import { test, expect } from './fixtures'

// The maps of recorded sightings on the build as it is: a bird's page as the files that were taken in draw
// it, with nothing answered in the build's place. (The frame's own tests, map-two-views.spec.ts, answer
// their pages with made-up maps, and hold everything the frame does; these hold what the real files give.)
//
// The birds are chosen by rule from the build's own lists, so that another download changes the birds and
// no line here. Of the bird and hummingbird cards in the order of their scientific names:
//   BOTH        the first and the last that have a map of sightings and the part about the bird
//   ALONE       the first and the last that have a map of sightings and no part
//   RANGE_ONLY  the first that has the part and no map of sightings (its records were too few, or it has none)
//   NEITHER     the first that has neither
//   REGION      every card that has a map and whose records are filed under a name that the table of names
//               (scripts/bird-side/sightings/names.tsv) joins for one region alone
//   OTHER_NAME  every card that has a map while its own name waits for a person's yes in that table: its map is
//               drawn from another name of the card's bird, which a person confirmed. Such a card is opened as
//               a bird with both maps or with the sightings alone, as it has the part or not.
// A kind the lists have no bird of has no test, and the last test says which kinds there are.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const ROOT = join(__dirname, '..')
const built = (file: string) => JSON.parse(readFileSync(join(SITE, file), 'utf8'))
const repo = (file: string) => readFileSync(join(ROOT, file), 'utf8')

interface Bird { id: number, name: string, scientific: string }
const CARDS: Bird[] = [...built('assets/data/master.json'), ...built('assets/data/hummingbirds.json')]
  .map((card: Record<string, string | number>) => ({ id: Number(card.id), name: String(card['Common name']), scientific: String(card['Scientific name']) }))
  .sort((a, b) => a.scientific < b.scientific ? -1 : a.scientific > b.scientific ? 1 : a.id - b.id)
const SEEN: Record<string, string> = built('assets/data/bird-sightings/index.json').birds
const PARTS: Record<string, string> = built('assets/data/bird-side/index.json').birds
const ends = (birds: Bird[]) => birds.length > 1 ? [birds[0], birds[birds.length - 1]] : birds
const once = (birds: Bird[]) => [...new Map(birds.map(bird => [bird.id, bird])).values()]
const RANGE_ONLY = CARDS.filter(bird => !(bird.scientific in SEEN) && bird.scientific in PARTS).slice(0, 1)
const NEITHER = CARDS.filter(bird => !(bird.scientific in SEEN) && !(bird.scientific in PARTS)).slice(0, 1)
// The legend's line of a name that is joined for a region: the name with its first word cut to a letter, and
// the region's short word, as the tool writes it (sightings_words.py) and as the data test makes it.
const [HEAD, ...ROWS] = repo('scripts/bird-side/sightings/names.tsv').split('\n').filter(row => row).map(row => row.split('\t'))
const REGIONS = ROWS.map(row => Object.fromEntries(HEAD.map((column, at) => [column, row[at] ?? '']))).filter(row => row.region)
const lineOf = (row: Record<string, string>) => {
  const [, short] = repo('scripts/bird-side/sightings/sightings_region.py').match(new RegExp(`^    '${row.region}': \\('([^']+)', `, 'm')) ?? []
  if (!short) throw new Error(`sightings_region.py has no short word for the region "${row.region}"`)
  const [genus, ...others] = row.name.split(' ')
  return `records filed under ${genus[0]}. ${others.join(' ')}, ${short} only`
}
const REGION = CARDS.filter(bird => bird.scientific in SEEN && REGIONS.some(row => row.scientific_name === bird.scientific))
const WAITS = new Set(ROWS.filter(row => row[HEAD.indexOf('kind')] === 'card' && row[HEAD.indexOf('joined')] === 'to be confirmed')
  .map(row => row[HEAD.indexOf('scientific_name')]))
const OTHER_NAME = CARDS.filter(bird => bird.scientific in SEEN && WAITS.has(bird.scientific))
const BOTH = once([...ends(CARDS.filter(bird => bird.scientific in SEEN && bird.scientific in PARTS)), ...OTHER_NAME.filter(bird => bird.scientific in PARTS)])
const ALONE = once([...ends(CARDS.filter(bird => bird.scientific in SEEN && !(bird.scientific in PARTS))), ...OTHER_NAME.filter(bird => !(bird.scientific in PARTS))])
const WITH_A_MAP = once([...BOTH, ...ALONE, ...REGION])

const side = (page: Page) => page.locator('app-bird-side')
const frame = (page: Page) => side(page).locator('.map-frame')
const SEEN_MAP = 'svg.seenmap'
const RANGE_MAP = 'svg.rangemap:not(.seenmap)'
const OF_THE_FRAME = '.map-frame, .mf-chips, .mf-chip, .mf-arrow, .mf-view, .mf-said, svg.seenmap, .seen'
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

/** A visitor who has answered the cookie question with No. */
async function visitor(context: BrowserContext, baseURL: string) {
  const { hostname } = new URL(baseURL)
  await context.addCookies([{ name: 'consent', value: 'denied', domain: hostname, path: '/wingsearch' }])
}

/** A card's page by its address, shown and standing still. */
async function open(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(page.locator('.card-page .sheet')).toBeVisible()
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

/** The same page for a visitor to a site whose list of sightings names no bird: the page before there were maps. */
async function openWithoutMaps(page: Page, context: BrowserContext, id: number) {
  const empty = (route: Route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ about: '', birds: {} }) })
  await context.route('**/assets/data/bird-sightings/index.json', empty)
  await open(page, id)
  await context.unroute('**/assets/data/bird-sightings/index.json', empty)
}

/** The frame, under the page's bar: where a reader has it who scrolled to the map. */
async function toFrame(page: Page) {
  await expect(frame(page)).toBeAttached()
  await page.evaluate(() => {
    const [the, scroller] = [document.querySelector('app-bird-side .map-frame'), document.querySelector('.card-page')]
    const bar = scroller.querySelector('app-card-page-bar').getBoundingClientRect().height
    scroller.scrollTop += the.getBoundingClientRect().top - bar - 12
  })
  await twoFrames(page)
}

const landsIn = (page: Page, map: string) => side(page).locator(`${map} g.rm-b path`).count()
const landsArrive = (page: Page, map: string) => expect.poll(() => landsIn(page, map), { message: `the lands in ${map}` }).toBeGreaterThan(100)
/** Which view is on: what the chips say, and what is drawn. */
const state = (page: Page) => frame(page).evaluate(the => ({
  pressed: Array.from(the.querySelectorAll('.mf-chip')).map(button => `${button.textContent}: ${button.getAttribute('aria-pressed')}`),
  drawn: Array.from(the.querySelectorAll<HTMLElement>('.mf-view')).filter(view => view.checkVisibility()).map(view => view.classList[1]),
  maps: Array.from(the.querySelectorAll('svg.rangemap')).filter(map => map.checkVisibility()).map(map => map.id),
}))
/** What a page asked for of the sightings and of the part, by the files' names under `assets/`. */
const asked = (requests: string[], what: RegExp) => requests.filter(url => what.test(url)).map(url => url.split('/assets/')[1])
const SIGHTINGS = /\/assets\/data\/bird-sightings\//
const THE_PART = /\/assets\/(?:data\/)?bird-side\//

/** The piece of recorded sightings as the file the build serves has it, read by the browser as the page reads it. */
async function servedPiece(page: Page, slug: string) {
  const file = await (await page.request.get(`assets/data/bird-sightings/${slug}.json`)).json() as { bird: string, slug: string, labels: string[], piece: string }
  const markup = await page.evaluate(piece => Array.from(new DOMParser().parseFromString(piece, 'text/html').body.children, e => e.outerHTML).join('\n'), file.piece)
  return { file, markup }
}

/** The credit under the map of sightings: it is text and no link, and names its downloads as GBIF asks. */
async function credit(page: Page) {
  const line = side(page).locator('.mf-seen .seen-credit')
  await expect(line).toHaveCount(1)
  await expect(line.locator('a, button, [href], [onclick]')).toHaveCount(0)
  await expect(side(page).locator('.mf-seen a')).toHaveCount(0)
  const text = (await line.textContent()).replace(/\s+/g, ' ').trim()
  const cited = text.match(/Sightings: GBIF\.org \(\d{2} [A-Z][a-z]+ \d{4}\) GBIF Occurrence Download https:\/\/doi\.org\/10\.\d+\/[\w.]+\. Licence: CC [\w-]+ [\d.]+ \(http[^)]+\)\./g) ?? []
  expect(cited.length, text).toBeGreaterThan(0)
  expect(text.replace(/^(?:Sightings: GBIF\.org .*?\(http[^)]+\)\. )+/, '')).toBe('This site uses the counts for no commercial purpose. Counted by half-degree square. Coast: Natural Earth, public domain.')
  return cited
}

/**
 * How wide every element of the part is and how far from the part's left edge it stands, in the document's
 * order, but for what `inside` holds; and how large `view` is. (A map's lands are left out: some hundreds of paths.)
 */
const widths = (page: Page, inside: string, view: string) => side(page).evaluate((part, { inside, view }) => {
  const main = part.querySelector('main.bird')
  const left = main.getBoundingClientRect().left
  const round = (n: number) => Math.round(n * 10) / 10
  const held = main.querySelector(inside)
  const box = main.querySelector(view).getBoundingClientRect()
  return {
    around: Array.from(main.querySelectorAll('*')).filter(el => el !== held && !held.contains(el) && !el.closest('g.rm-b'))
      .map(el => { const at = el.getBoundingClientRect(); return `${el.localName}${el.id ? '#' + el.id : ''} ${round(at.left - left)} ${round(at.width)}` }),
    view: [round(box.width), round(box.height)],
  }
}, { inside, view })

/** Nothing of the page reaches sideways, and the frame is no wider than the sheet. */
async function noSidewaysScroll(page: Page) {
  const wide = await page.evaluate(() => {
    const scroller = document.querySelector('.card-page')
    const [the, sheet] = [document.querySelector('app-bird-side .map-frame .mf-views').getBoundingClientRect(), document.querySelector('.card-page .sheet').getBoundingClientRect()]
    return { page: scroller.scrollWidth - scroller.clientWidth, left: the.left - sheet.left, right: sheet.right - the.right }
  })
  expect(wide.page, 'the page scrolls sideways').toBeLessThanOrEqual(0)
  expect(Math.min(wide.left, wide.right), 'the views reach past the sheet').toBeGreaterThanOrEqual(-0.5)
}

/**
 * The page is the one box that scrolls. A box of the dialog around it that holds more than it shows scrolls beside
 * the page: a second scrollbar at the window's edge in a browser that draws its scrollbars, and a page that can be
 * scrolled out of its window. The frame's line for a screen reader is taken out of the flow, so it has to be laid
 * out against a box of the page, which the frame is.
 */
async function oneScroller(page: Page) {
  const beside = await page.evaluate(() => {
    const out: string[] = []
    for (let up = document.querySelector('.card-page').parentElement; up && !up.matches('.cdk-overlay-container'); up = up.parentElement)
      if (up.scrollHeight > up.clientHeight + 1) out.push(`${up.localName}.${up.className} holds ${up.scrollHeight}px in ${up.clientHeight}px`)
    return out
  })
  expect(beside, 'a box around the page scrolls beside it').toEqual([])
}

for (const bird of BOTH) {
  test(`a bird with both maps opens with its recorded sightings, and its range view is the map of its own file (${bird.name})`, async ({
    page, context, baseURL, guard,
  }) => {
    await visitor(context, baseURL)
    const slug = SEEN[bird.scientific]
    // The page before there were maps: the part as the bird's own file gives it.
    await openWithoutMaps(page, context, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    await expect(side(page).locator(OF_THE_FRAME)).toHaveCount(0)
    const before = await side(page).evaluate(part => ({ view: part.querySelector('section.sx-range > div.sx-map').outerHTML, part: part.innerHTML }))
    const laidBefore = await widths(page, 'section.sx-range > div.sx-map', 'section.sx-range > div.sx-map')

    guard.requests.length = 0
    await open(page, bird.id)
    await expect(frame(page)).toHaveCount(1)
    await expect(frame(page)).not.toHaveClass(/mf-alone/)
    expect(await state(page)).toEqual({ pressed: ['Sightings: true', 'Range (books): false'], drawn: ['mf-seen'], maps: [`map-${slug}-seen`] })
    expect(asked(guard.requests, SIGHTINGS)).toEqual(['data/bird-sightings/index.json', `data/bird-sightings/${slug}.json`])
    // One frame, in the Range section, right after the section's heading.
    expect(await side(page).locator('section.sx-range').evaluate(section => Array.from(section.children).slice(0, 2).map(e => e.localName + '.' + e.className)))
      .toEqual(['h2.', 'div.map-frame'])
    // The view of sightings is the piece the build serves for the bird, and the range view the markup of the bird's own file.
    const { file, markup } = await servedPiece(page, slug)
    expect([file.bird, file.slug]).toEqual([bird.scientific, slug])
    const now = await side(page).evaluate(part => {
      const copy = part.cloneNode(true) as HTMLElement
      copy.querySelector('.map-frame').replaceWith(copy.querySelector('.mf-range > div.sx-map'))
      return { seen: part.querySelector('.mf-seen').innerHTML, view: part.querySelector('.mf-range > div.sx-map').outerHTML, part: copy.innerHTML }
    })
    expect(now.seen).toBe(markup)
    expect(now.view).toBe(before.view)
    expect(now.part, 'the part around the frame').toBe(before.part)

    await toFrame(page)
    await landsArrive(page, SEEN_MAP)
    expect(await side(page).locator(`${SEEN_MAP} g.hexagons path`).count()).toBeGreaterThan(0)
    await credit(page)
    await noSidewaysScroll(page)
    await oneScroller(page)
    // The other view is one press away, and the sightings one press back.
    const chips = frame(page).locator('.mf-chip')
    await expect(chips).toHaveCount(2)
    await chips.nth(1).click()
    expect(await state(page)).toEqual({ pressed: ['Sightings: false', 'Range (books): true'], drawn: ['mf-range'], maps: [`map-${PARTS[bird.scientific]}`] })
    await landsArrive(page, RANGE_MAP)
    expect(await landsIn(page, SEEN_MAP)).toBe(0)
    await noSidewaysScroll(page)
    await oneScroller(page)
    // The frame takes no room from the part around it: every element there is as wide, and as far from the left,
    // as on the page without sightings, and the range view in the frame is as large as the range map was alone.
    await expect(frame(page).locator('.from-left, .from-right')).toHaveCount(0)
    const laid = await widths(page, '.map-frame', '.mf-range > div.sx-map')
    expect(laid.around).toEqual(laidBefore.around)
    expect(laid.view).toEqual(laidBefore.view)
    await chips.nth(0).click()
    expect(await state(page)).toEqual({ pressed: ['Sightings: true', 'Range (books): false'], drawn: ['mf-seen'], maps: [`map-${slug}-seen`] })
    // Nothing was asked of another host, and nothing more of the sightings.
    expect(guard.requests.filter(url => !url.startsWith(new URL(baseURL).origin))).toEqual([])
    expect(asked(guard.requests, SIGHTINGS)).toEqual(['data/bird-sightings/index.json', `data/bird-sightings/${slug}.json`])
  })
}

for (const bird of ALONE) {
  test(`a bird without the part about the bird has the map of its recorded sightings alone, at the end of its page (${bird.name})`, async ({
    page, context, baseURL, guard,
  }) => {
    await visitor(context, baseURL)
    const slug = SEEN[bird.scientific]
    await open(page, bird.id)
    // The last thing on the page, under a small heading, with no chip and no arrow: there is no second map.
    // It is the last part of the container "Bird", which is the sheet's last.
    await expect(frame(page)).toHaveCount(1)
    await expect(frame(page)).toHaveClass(/mf-alone/)
    expect(await page.locator('.card-page .sheet > .bird-box:last-child').evaluate(box => box.lastElementChild.localName)).toBe('app-bird-side')
    await expect(side(page).locator('.mf-chips, .mf-chip, .mf-arrow, .mf-said, .mf-range')).toHaveCount(0)
    await expect(side(page).locator(RANGE_MAP)).toHaveCount(0)
    await expect(side(page).locator('main.bird > section')).toHaveCount(1)
    await expect(side(page).locator('main.bird > section > h2')).toHaveText('Sightings')
    await expect(side(page).locator(SEEN_MAP)).toHaveCount(1)
    await expect(side(page).locator(SEEN_MAP)).toHaveAttribute('id', `map-${slug}-seen`)
    const { file, markup } = await servedPiece(page, slug)
    expect([file.bird, file.slug]).toEqual([bird.scientific, slug])
    expect(await side(page).locator('.mf-seen').evaluate(view => view.innerHTML)).toBe(markup)

    await toFrame(page)
    await landsArrive(page, SEEN_MAP)
    await expect(side(page).locator(SEEN_MAP)).toBeVisible()
    await credit(page)
    await noSidewaysScroll(page)
    await oneScroller(page)
    // The page asks for the list, the bird's file, the part's style sheet and the lands, and for nothing of a part.
    expect(asked(guard.requests, SIGHTINGS)).toEqual(['data/bird-sightings/index.json', `data/bird-sightings/${slug}.json`])
    expect(asked(guard.requests, THE_PART).sort()).toEqual(['bird-side/map-base.svg', 'bird-side/part.css'])
    expect(guard.requests.filter(url => !url.startsWith(new URL(baseURL).origin))).toEqual([])
  })
}

for (const bird of RANGE_ONLY) {
  test(`a bird whose recorded sightings give no map has its range map alone, and its part is the part it had, to the letter (${bird.name})`, async ({
    page, context, baseURL, guard,
  }) => {
    await visitor(context, baseURL)
    await openWithoutMaps(page, context, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    const before = await side(page).evaluate(part => part.innerHTML)

    guard.requests.length = 0
    await open(page, bird.id)
    await expect(side(page).locator('#sources')).toBeAttached()
    await expect(side(page).locator(OF_THE_FRAME)).toHaveCount(0)
    await expect(side(page).locator(RANGE_MAP)).toHaveCount(1)
    expect(await side(page).evaluate(part => part.innerHTML)).toBe(before)
    // The site reads the outcome from the list: the bird is not on it, and no file of its sightings is asked for.
    expect(asked(guard.requests, SIGHTINGS)).toEqual(['data/bird-sightings/index.json'])
  })
}

for (const bird of NEITHER) {
  test(`a card without a map and without the part has the page it had before there were maps (${bird.name})`, async ({
    page, context, baseURL, guard,
  }) => {
    await visitor(context, baseURL)
    const read = async () => {
      // Read down to its end, so that everything the page asks for late is there, and brought back to its top.
      await page.evaluate(async () => {
        const scroller = document.querySelector('.card-page')
        for (let at = 0; at < scroller.scrollHeight; at += scroller.clientHeight / 2) {
          scroller.scrollTop = at
          await new Promise(done => requestAnimationFrame(done))
        }
        scroller.scrollTop = 0
      })
      await page.waitForLoadState('networkidle')
      await twoFrames(page)
      return page.locator('.card-page .sheet').evaluate(sheet => sheet.innerHTML)
    }
    // The files a load asks for, each once and in one order: a browser can ask for a font twice when two texts
    // want it at one moment, and how often it does is the moment's and not the page's.
    const files = () => [...new Set(guard.requests.map(url => new URL(url).pathname))].sort()
    await openWithoutMaps(page, context, bird.id)
    const before = await read()
    const askedBefore = files()

    guard.requests.length = 0
    await open(page, bird.id)
    expect(await read()).toBe(before)
    await expect(side(page)).toHaveCount(0)
    await expect(page.locator(OF_THE_FRAME)).toHaveCount(0)
    // The same files, the list among them, and none of a bird's sightings, of a part or of the lands.
    expect(files()).toEqual(askedBefore)
    expect(asked(guard.requests, SIGHTINGS)).toEqual(['data/bird-sightings/index.json'])
    expect(asked(guard.requests, THE_PART)).toEqual([])
  })
}

for (const bird of REGION) {
  const lines = REGIONS.filter(row => row.scientific_name === bird.scientific).map(lineOf)
  test(`the legend of a bird whose records are filed under a name of one region alone says so (${bird.name}: “${lines.join('”, “')}”)`, async ({
    page, context, baseURL,
  }) => {
    await visitor(context, baseURL)
    await open(page, bird.id)
    await toFrame(page)
    await landsArrive(page, SEEN_MAP)
    // Under the legend's title, in the legend's own small letters, whole inside the window's width.
    const said = side(page).locator('.mf-seen .seen-key-title', { hasText: 'records filed under' })
    await expect(said).toHaveCount(lines.length)
    expect(await said.allTextContents()).toEqual(lines)
    for (const line of await said.all()) {
      await line.scrollIntoViewIfNeeded()
      await expect(line).toBeVisible()
      const box = await line.boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width)
    }
    await credit(page)
    await noSidewaysScroll(page)
  })
}

for (const bird of WITH_A_MAP.filter(other => !REGION.includes(other))) {
  test(`the legend of any other bird says nothing of the name its records are filed under (${bird.name})`, async ({ page, context, baseURL }) => {
    await visitor(context, baseURL)
    await open(page, bird.id)
    await expect(frame(page)).toHaveCount(1)
    await expect(side(page).locator('.mf-seen .seen-key-title')).toHaveCount(1)
    await expect(side(page).getByText('records filed under')).toHaveCount(0)
  })
}

test('the build’s lists give the kinds of page these tests open', () => {
  const kinds = { both: BOTH.length, alone: ALONE.length, rangeOnly: RANGE_ONLY.length, neither: NEITHER.length, region: REGION.length, otherName: OTHER_NAME.length }
  test.info().annotations.push({ type: 'the birds', description: JSON.stringify({ kinds, birds: [...WITH_A_MAP, ...RANGE_ONLY, ...NEITHER].map(bird => `${bird.id} ${bird.name}`) }) })
  // Every bird of the list is a card, and a bird that has a map has a file of that name in the build.
  const cards = new Set(CARDS.map(bird => bird.scientific))
  expect(Object.keys(SEEN).filter(name => !cards.has(name))).toEqual([])
  for (const bird of WITH_A_MAP) expect(built(`assets/data/bird-sightings/${SEEN[bird.scientific]}.json`).bird).toBe(bird.scientific)
  // With maps in the build there is a bird of every kind that has one; a build without maps has none, and these tests say nothing of it.
  if (Object.keys(SEEN).length) expect(kinds.both + kinds.alone).toBeGreaterThan(0)
})
