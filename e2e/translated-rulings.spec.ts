import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, birdTile } from './fixtures'

// A language's translated rulings: a file of its own, which the site asks for when a ruling is
// first shown in a language that has one (src/app/ruling-texts.service.ts), and not before.
//
// No language of the site has such a file yet. So the language of these tests is made up: its
// memory is lines written here, the repository's own builder (scripts/i18n/build.mjs, run as the
// command it is) makes its language file and its rulings file from them, and the tests answer the
// requests for the German files with the two. It stands in no file of the repository and in no build.
//
// The last tests are about the build as it is: a language asks for a rulings file exactly when its
// language file says that it has one, which today is no language. They are a test a language, so
// that a language more is a test more and no test gets longer (README, "How long a test may take").

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
// The cards and the rulings of the build under test.
const json = (file: string) => JSON.parse(readFileSync(join(SITE, 'assets', 'data', file), 'utf8'))
/** The parameter of a language file that says the language has a rulings file (scripts/i18n/rulings.mjs). */
const HAS_RULINGS = 'Translated rulings'

type Ruling = { id: string, text: string, name?: string }
const general: Ruling[] = Object.values(json('general.json'))
const BIRD = json('master.json').find(card => card['Common name'] === 'European Honey Buzzard')
const BONUS = json('bonus.json').find(card => card['Bonus card'] === 'Rodentologist')
// A hummingbird's page shows no ruling.
const HUMMINGBIRD = json('hummingbirds.json')[0]
const OWN: Ruling[] = BIRD.rulings
const SHARED: Ruling[] = BIRD.additionalRulings.map((row: number) => general[row])
// The first ruling the rules question page shows for this question, and a ruling of the list's view.
const QUESTION = 'Can I look through the discard pile'
const DISCARD = 'Players may look through the discard pile at any time.'
const REROLL = general.filter(ruling => /reroll/i.test(ruling.text))

const NAME = 'Zzz Bussard'
// The made-up language's translations, by the English text: one ruling of each place, and two headings.
// (A heading stands over several rulings, and one ruling can be shown in several places.)
const TEXTS = new Map<string, string>()
const HEADINGS = new Map<string, string>()
const translate = (table: Map<string, string>, english: string, translation: string) =>
  table.get(english) ?? table.set(english, translation).get(english)
const TRANSLATED = {
  own: translate(TEXTS, OWN[0].text, 'Zzz: die eigene Regel dieser Karte.'),
  shared: translate(TEXTS, SHARED[0].text, 'Zzz: eine Regel, die viele Karten teilen.'),
  heading: translate(HEADINGS, SHARED[0].name, 'Zzz Kopf'),
  bonus: translate(TEXTS, BONUS.rulings[0].text, 'Zzz: die Regel einer Bonuskarte.'),
  discard: translate(TEXTS, DISCARD, 'Zzz: der Ablagestapel darf jederzeit durchgesehen werden.'),
  listed: translate(TEXTS, REROLL[0].text, 'Zzz: eine Regel der Liste.'),
  listedHeading: translate(HEADINGS, REROLL[0].name, 'Zzz Kopf der Liste'),
}
const KNOWN = new Set([...TEXTS.values(), ...HEADINGS.values()])

/** The made-up language as the builder makes it: its language file and its rulings file. */
function madeUp(): { language: string, rulings: string } {
  const machine = { from: 'machine', by: 'a model', run: 'a run', glossary: 1 }
  // A memory is a header and a line for every text (scripts/i18n/memory.mjs).
  const memoryOf = (header: object, lines: object[]) =>
    [{ tm: 1, site: 'wingsearch', language: 'zz', ...header }, ...lines].map(row => `${JSON.stringify(row)}\n`).join('')
  // A ruling written about a card and a general one are two kinds of line.
  const about = new Set([...OWN, ...BONUS.rulings].map(ruling => ruling.text))
  const folder = mkdtempSync(join(tmpdir(), 'translated-rulings-'))
  try {
    const memories = join(folder, 'tm'), out = join(folder, 'out')
    mkdirSync(memories)
    writeFileSync(join(memories, 'zz.jsonl'), memoryOf({ parameters: { 'Show bonus cards match symbols': { Value: false } } }, [
      { kind: 'name', en: BIRD['Common name'], t: NAME, ...machine },
    ]))
    writeFileSync(join(memories, 'zz.rulings.jsonl'), memoryOf({ part: 'rulings' }, [
      ...[...TEXTS].map(([en, t]) => ({ kind: about.has(en) ? 'ruling' : 'ruling.general', en, t, ...machine })),
      ...[...HEADINGS].map(([en, t]) => ({ kind: 'ruling.heading', en, t, ...machine })),
    ]))
    const builder = [join('scripts', 'i18n', 'build.mjs'), 'zz', '--tm', memories, '--out', out]
    const ran = spawnSync(process.execPath, builder, { encoding: 'utf8' })
    if (ran.status !== 0) throw new Error(`the builder did not build the made-up language:\n${ran.stdout}${ran.stderr}`)
    return { language: readFileSync(join(out, 'zz.json'), 'utf8'), rulings: readFileSync(join(out, 'rulings', 'zz.json'), 'utf8') }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
const MADE_UP = madeUp()

const RULINGS_FILE = /\/assets\/data\/rulings\/[^/]+\.json$/
const LANGUAGE_FILE = '**/assets/data/i18n/de.json'
const DE_RULINGS = '**/assets/data/rulings/de.json'

/** A visitor who reads the site in `language` and has answered the cookie question. */
async function reads(context: BrowserContext, baseURL: string, language: string) {
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', language })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** The made-up language in the place of German: its language file, and its rulings file as `rulings` answers. */
async function madeUpVisitor(context: BrowserContext, baseURL: string, rulings: Parameters<BrowserContext['route']>[1] = route =>
  route.fulfill({ contentType: 'application/json', body: MADE_UP.rulings })) {
  await context.route(LANGUAGE_FILE, route => route.fulfill({ contentType: 'application/json', body: MADE_UP.language }))
  await context.route(DE_RULINGS, rulings)
  await reads(context, baseURL, 'de')
}

const dialog = (page: Page) => page.getByRole('dialog')
/** What an element says of its language: `en ltr` for English inside another language, nothing for the site's own. */
const says = (locator: Locator) => locator.evaluate(element =>
  [element.getAttribute('lang'), element.getAttribute('dir')].filter(Boolean).join(' '))
const said = (locator: Locator) => locator.evaluate(element => element.textContent.replace(/\s+/g, ' ').trim())

/**
 * The four places a ruling is shown: each opens its place for a visitor who reads the site in
 * `language`, and gives the texts of the rulings in it, and their headings.
 */
const PLACES: { [name: string]: (page: Page, language: string) => Promise<{ texts: Locator, headings: Locator }> } = {
  'a bird\'s page': async page => {
    await page.goto(`./card/${BIRD.id}`)
    await expect(dialog(page).locator('.card-page')).not.toHaveClass(/arriving/)
    const rulings = dialog(page).locator('.rulings .ruling')
    await expect(rulings).toHaveCount(OWN.length + SHARED.length)
    return { texts: rulings.locator('> span:not(.marks)'), headings: rulings.locator('> h3') }
  },
  'a bonus card\'s dialog': async page => {
    await page.goto(`./card/${BONUS.id}`)
    const rulings = dialog(page).locator('.rulings .ruling')
    await expect(rulings).toHaveCount(BONUS.rulings.length)
    return { texts: rulings.locator('> span:not(.marks)'), headings: rulings.locator('> h3') }
  },
  'the list': async (page, language) => {
    // An address that says anything is read in English unless it names the language.
    await page.goto(`./?find=reroll&rulings=on&lang=${language}`)
    const rulings = page.locator('app-ruling-card')
    // The rulings are English in every language, so the word finds them in every language; cards
    // it finds only where their text is English.
    await expect(rulings.first()).toBeAttached()
    return { texts: rulings.locator('.ruling-text'), headings: rulings.locator('.ruling-header > h2') }
  },
  'the rules question page': async page => {
    // A place only while the site has the page: without it the test of this place is skipped.
    test.skip(!RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts)')
    await page.goto(`./rulings?ask=${encodeURIComponent(QUESTION)}`)
    const finder = page.getByRole('dialog', { name: 'Rules questions' })
    await expect(finder.locator('.finder-status')).not.toHaveClass(/waiting/)
    const rulings = finder.locator('li.ruling')
    await expect(rulings.first()).toBeAttached()
    return { texts: rulings.locator('.ruling-text'), headings: rulings.locator('.ruling-header h3 > span') }
  },
}
/** What each place shows in the made-up language: these translated texts and headings, and other rulings in English. */
const SHOWN: { [place: string]: { texts: string[], headings: string[] } } = {
  'a bird\'s page': { texts: [TRANSLATED.own, TRANSLATED.shared], headings: [TRANSLATED.heading] },
  'a bonus card\'s dialog': { texts: [TRANSLATED.bonus], headings: [] },
  'the list': { texts: [TRANSLATED.listed], headings: [TRANSLATED.listedHeading] },
  'the rules question page': { texts: [TRANSLATED.discard], headings: [] },
}

/** Every element of `all` with what it says and what it says of its language. */
const read = async (all: Locator) => Promise.all((await all.all()).map(async one => ({ text: await said(one), says: await says(one) })))

test('the made-up language has a ruling with a translation and one without in each place', () => {
  expect(OWN.length).toBeGreaterThan(1)
  expect(SHARED.length).toBeGreaterThan(1)
  expect(SHARED[0].name).toBeTruthy()
  expect(BONUS.rulings.length).toBeGreaterThan(1)
  expect(REROLL.length).toBeGreaterThan(1)
  expect(REROLL[0].name).toBeTruthy()
  expect(general.some(ruling => ruling.text === DISCARD)).toBe(true)
  expect(HUMMINGBIRD.rulings ?? []).toEqual([])
  // What the builder made of it: the parameter in the language file, and the translations by their English text.
  expect(JSON.parse(MADE_UP.language).parameters[HAS_RULINGS]).toEqual({ Value: true })
  expect(JSON.parse(MADE_UP.rulings).rulings[OWN[0].text]).toEqual({ t: TRANSLATED.own, m: true })
  expect(JSON.parse(MADE_UP.rulings).headings[SHARED[0].name]).toEqual({ t: TRANSLATED.heading, m: true })
})

test('a language\'s rulings file is asked for when a ruling is first shown, once, and not before', async ({
  page, context, baseURL, guard,
}) => {
  // The file is held back until the page has drawn its rulings in English.
  let arrive: () => void
  const held = new Promise<void>(done => arrive = done)
  await madeUpVisitor(context, baseURL, async route => {
    await held
    await route.fulfill({ contentType: 'application/json', body: MADE_UP.rulings })
  })
  const asked = () => guard.requests.filter(url => RULINGS_FILE.test(url)).map(url => new URL(url).pathname)

  // The list, a search, and a card's page that shows no ruling: no rulings file.
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(tiles(page).first()).toBeVisible()
  await page.goto(`./card/${HUMMINGBIRD.id}`)
  await expect(dialog(page).locator('.card-page')).not.toHaveClass(/arriving/)
  await expect(dialog(page).locator('.rulings')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await searchBox(page).fill(NAME)
  await expect(birdTile(page, NAME)).toBeVisible()
  expect(asked(), 'before a ruling is shown').toEqual([])

  // The bird's page, from its tile: its rulings are drawn, and the file is asked for.
  await birdTile(page, NAME).click()
  await expect(dialog(page).locator('.card-page')).not.toHaveClass(/arriving/)
  const rulings = dialog(page).locator('.rulings .ruling')
  await expect(rulings).toHaveCount(OWN.length + SHARED.length)
  await expect.poll(asked, 'when the first ruling is shown').toEqual(['/wingsearch/assets/data/rulings/de.json'])
  // Until the file is here every ruling is in English, and says so.
  const first = rulings.first().locator('> span:not(.marks)')
  expect(await said(first)).not.toContain('Zzz')
  expect(await says(first)).toBe('en ltr')

  arrive()
  await expect(first).toHaveText(TRANSLATED.own)
  expect(await says(first), 'a translated ruling is in the page\'s language').toBe('')
  await expect(rulings.nth(1).locator('> span:not(.marks)')).not.toContainText('Zzz')
  expect(await says(rulings.nth(1).locator('> span:not(.marks)')), 'a ruling without a translation').toBe('en ltr')

  // More rulings, in other places of the same visit: the file is not asked for again.
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await searchBox(page).fill(BONUS['Bonus card'])
  const bonus = tiles(page).filter({ has: page.locator('app-bonus-card') }).first()
  await bonus.click()
  await expect(dialog(page).locator('.rulings .ruling').first().locator('> span:not(.marks)')).toHaveText(TRANSLATED.bonus)
  expect(asked(), 'after more rulings were shown').toEqual(['/wingsearch/assets/data/rulings/de.json'])
})

for (const [place, open] of Object.entries(PLACES)) {
  test(`${place}: a translated ruling is shown in the language, and a ruling without a translation in English, marked`, async ({
    page, context, baseURL,
  }) => {
    await madeUpVisitor(context, baseURL)
    const { texts, headings } = await open(page, 'de')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    const wanted = SHOWN[place]
    await expect(texts.filter({ hasText: wanted.texts[0] })).toHaveCount(1)

    for (const [what, all, translated] of [['text', texts, wanted.texts], ['heading', headings, wanted.headings]] as const) {
      const shown = await read(all)
      // Each translation is there, and says nothing of its language: it is the page's.
      for (const text of translated) expect(shown.map(one => one.text), `the ${what}s shown`).toContain(text)
      const inLanguage = shown.filter(one => KNOWN.has(one.text))
      expect(inLanguage.filter(one => one.says !== '').map(one => one.text), `a translated ${what} that says it is English`).toEqual([])
      // Everything else is English and says so.
      const english = shown.filter(one => !KNOWN.has(one.text))
      expect(english.filter(one => one.text.includes('Zzz') || !one.text), `a ${what} that is nobody's translation`).toEqual([])
      expect(english.filter(one => one.says !== 'en ltr').map(one => one.text), `a ${what} in English that does not say so`).toEqual([])
      if (what === 'text') expect(english.length, 'rulings without a translation').toBeGreaterThan(0)
    }
  })
}

for (const [how, answer] of [
  ['without a connection', route => route.abort('internetdisconnected')],
  ['where the server has no such file', route => route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>404</h1>' })],
  ['where the file is not a rulings file', route => route.fulfill({ contentType: 'application/json', body: '"nothing"' })],
] as [string, Parameters<BrowserContext['route']>[1]][]) {
  test(`${how} the rulings are shown in English, and say so`, async ({ page, context, baseURL, guard }) => {
    guard.mayFail.push(RULINGS_FILE)
    await madeUpVisitor(context, baseURL, answer)
    const { texts, headings } = await PLACES['a bird\'s page'](page, 'de')
    // The language is the made-up one: the page is headed by the name it has for the bird.
    await expect(dialog(page)).toHaveAccessibleName(NAME)
    await expect.poll(() => guard.requests.filter(url => RULINGS_FILE.test(url)).length, 'the file was asked for').toBe(1)

    for (const all of [texts, headings]) {
      const shown = await read(all)
      expect(shown.length).toBeGreaterThan(0)
      expect(shown.filter(one => one.text.includes('Zzz') || !one.text), 'a ruling that is not its English text').toEqual([])
      expect(shown.filter(one => one.says !== 'en ltr').map(one => one.text), 'a ruling in English that does not say so').toEqual([])
    }
    // The note and the source beside each ruling are there as ever.
    await expect(dialog(page).locator('.rulings app-ruling-note')).toHaveCount(OWN.length + SHARED.length)
  })
}

test('a rulings file with a tag that is opened and not closed: its ruling is shown in English, and the page holds no such tag', async ({
  page, context, baseURL, guard,
}) => {
  // A rulings file is data, and the builder, which refuses such a line, is not the only thing that
  // can write one. The tag holds no `>`; the picture the page draws in the place of the symbol
  // after it would bring one, and the page would then hold the tag and run what it says.
  const pictured = OWN.find(ruling => /\[[a-z-]+\]/.test(ruling.text) && ruling.text !== OWN[0].text)
  expect(pictured, 'a ruling of the bird that names a symbol').toBeDefined()
  const [symbol] = pictured.text.match(/\[[a-z-]+\]/)
  const file = JSON.parse(MADE_UP.rulings)
  file.rulings[pictured.text] = { t: `Zzz <img src=not-closed onerror=window.ranFromARuling=1 ${symbol}`, m: true }
  await madeUpVisitor(context, baseURL, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(file) }))

  const { texts } = await PLACES['a bird\'s page'](page, 'de')
  // The file was read: the ruling it has a translation of that fits is shown in the language.
  await expect(texts.filter({ hasText: TRANSLATED.own })).toHaveCount(1)
  const shown = await read(texts)
  expect(shown.filter(one => one.text.includes('Zzz')).map(one => one.text).sort()).toEqual([TRANSLATED.own, TRANSLATED.shared].sort())
  // Every other ruling, the one with the tag among them, is its English text and says so.
  expect(shown.filter(one => !KNOWN.has(one.text) && one.says !== 'en ltr').map(one => one.text)).toEqual([])
  expect(shown.filter(one => !KNOWN.has(one.text)).length).toBe(OWN.length + SHARED.length - 2)
  // Nothing of the tag is on the page, nothing was asked for in its name and nothing ran.
  await expect(texts.locator('img:not(.icon-image), [onerror]')).toHaveCount(0)
  expect(await dialog(page).evaluate(element => element.innerHTML.includes('not-closed'))).toBe(false)
  expect(guard.requests.filter(url => url.includes('not-closed'))).toEqual([])
  expect(await page.evaluate(() => 'ranFromARuling' in window)).toBe(false)
})

// ---- the build as it is ----

/** The languages of the build under test, read when the tests are listed, so that the tests follow them. */
const LANGUAGES = readdirSync(join(SITE, 'assets', 'data', 'i18n')).filter(file => file.endsWith('.json'))
  .map(file => file.slice(0, -'.json'.length))
/** Whether a language's file says that the language has a rulings file. */
const has = (code: string) => !!json(`i18n/${code}.json`).parameters?.[HAS_RULINGS]?.Value

test('the build has a rulings file for exactly the languages whose language file says that they have one', () => {
  expect(LANGUAGES.length).toBeGreaterThan(5)
  const files = (() => {
    try {
      return readdirSync(join(SITE, 'assets', 'data', 'rulings')).map(file => file.slice(0, -'.json'.length)).sort()
    } catch {
      return []
    }
  })()
  expect(files).toEqual(LANGUAGES.filter(has).sort())
})

// English and German in each of the four places, every other language on a bird's page: four pages
// or one a test. (One test walked all of them until there was a rule about a test's time: eighteen
// pages, 18 to 22 s on a busy machine on 7 Dec 2026, and a page more with every language.)
for (const code of ['en', ...LANGUAGES]) {
  // The rules question page is one of the places only while the site has it.
  const everywhere = Object.keys(PLACES).filter(place => RULES_PAGE || place !== 'the rules question page')
  const places = ['en', 'de'].includes(code) ? everywhere : ['a bird\'s page']
  test(`the build, ${code}: the site asks for a rulings file exactly when the language's file says that it has one`, async ({
    page, context, baseURL, guard,
  }) => {
    for (const place of places) {
      await reads(context, baseURL, code)
      const before = guard.requests.length
      const { texts } = await PLACES[place](page, code)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      expect(await texts.count(), `${place}: rulings are shown`).toBeGreaterThan(0)
      const asked = guard.requests.slice(before).filter(url => RULINGS_FILE.test(url)).map(url => new URL(url).pathname)
      expect(asked, `${place}: the rulings files asked for`)
        .toEqual(code !== 'en' && has(code) ? [`/wingsearch/assets/data/rulings/${code}.json`] : [])
    }
  })
}
