import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { test, expect, searchBox, tiles, birdTile } from './fixtures'
import { visitor, leave, events, heard } from './analytics-stand-in'
import { FORM_ADDRESS, form, noTabs, tabs, takesPress } from './correction-form'
import { beginning } from '../src/app/correction/correction-address'

// A language's translated rulings: a file of its own, which the site asks for when a ruling is
// first shown in a language that has one (src/app/ruling-texts.service.ts), and not before.
//
// No language of the site has such a file yet. So the language of these tests is made up: its
// memory is lines written here, the repository's own builder (scripts/i18n/build.mjs, run as the
// command it is) makes its language file and its rulings file from them, and the tests answer the
// requests for the German files with the two. It stands in no file of the repository and in no build.
//
// A ruling that is shown in translation has a button under it, "English original", which opens the
// English text beneath it, and its note says that it is a translation, by whom, and has the button
// to the form for a better wording. The tests of both are a place a test.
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
const PLAYERS = 'Vogelfreunde Köln'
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
  // One ruling, the bonus card's, is a translation by players, who are named.
  const writer = (en: string) => en === BONUS.rulings[0].text ? { from: 'community', by: PLAYERS } : machine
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
      ...[...TEXTS].map(([en, t]) => ({ kind: about.has(en) ? 'ruling' : 'ruling.general', en, t, ...writer(en) })),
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
  expect(JSON.parse(MADE_UP.rulings).rulings[BONUS.rulings[0].text]).toEqual({ t: TRANSLATED.bonus, c: PLAYERS })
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
  // The pointer still rests where the bird's tile was pressed, and on the page that opened that can
  // be the line of the note on the card's texts, whose box shows under the mouse and takes the first
  // Escape for itself. It is taken off the page's text, so that Escape is the card's.
  await page.mouse.move(2, 2)
  await expect(dialog(page).locator('app-translation-note .box.shown')).toHaveCount(0)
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

// ---- "English original", and the note of a translated ruling ----

const ORIGINAL = 'English original'
const OFFICIAL = 'Translated from the English ruling. The English text is the official one.'
const BY_MACHINE = 'It is shown here in a machine translation, which may be wrong.'
const BY_PLAYERS = `It is shown here in a translation by players (${PLAYERS}).`
const SUGGEST = 'Suggest a better translation'
/** The English text of a translation of the made-up language, and the id of the ruling that has that text. */
const ENGLISH_OF = new Map([...TEXTS].map(([english, translation]) => [translation, english]))
const EVERY: Ruling[] = [...general, ...[...json('master.json'), ...json('bonus.json')].flatMap(card => card.rulings ?? [])]
const idOf = (english: string) => EVERY.find(ruling => ruling.text === english).id
/** A ruling's text as a page draws it: its symbols are pictures, and its markup is gone. */
const drawn = (text: string) => text.replace(/\[[^\]]+\]/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

// The address of each place with the language in it, which shows the place in the language to a
// visitor who has answered the cookie question and to one who has not.
const WHERE: { [place: string]: string } = {
  'a bird\'s page': `./card/${BIRD.id}?lang=de`,
  'a bonus card\'s dialog': `./card/${BONUS.id}?lang=de`,
  'the list': './?find=reroll&rulings=on&lang=de',
  'the rules question page': `./rulings?ask=${encodeURIComponent(QUESTION)}&lang=de`,
}

/** The made-up language in the place of German, for any visitor: answered by the test, with no cookie of its own. */
async function madeUpSite(context: BrowserContext) {
  await context.route(LANGUAGE_FILE, route => route.fulfill({ contentType: 'application/json', body: MADE_UP.language }))
  await context.route(DE_RULINGS, route => route.fulfill({ contentType: 'application/json', body: MADE_UP.rulings }))
}

/**
 * Opens a place in the made-up language and gives the "English original" of each ruling that is
 * shown in translation there, with the ruling it stands in.
 */
async function originals(page: Page, place: string) {
  // The rules question page is a place only while the site has it: without it a test of that place is skipped.
  test.skip(place === 'the rules question page' && !RULES_PAGE, 'the site has no rules question page (src/app/store/rules-page.ts)')
  await noTabs(page)
  await page.goto(WHERE[place])
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const all = page.locator('app-ruling-original')
  await expect(all).toHaveCount(SHOWN[place].texts.length)
  // A card's page is held back until it is whole, and what is not shown takes no focus and no press.
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  // On a phone the rulings a card shares are folded under their heading: opened, as a reader opens them.
  for (const line of await page.locator('details.related:not([open]) > summary').all()) await line.click()
  const of = (at: number) => {
    const original = all.nth(at)
    const ruling = original.locator('xpath=..')
    return {
      original, ruling,
      button: original.getByRole('button'),
      english: original.locator('.english'),
      // The ruling's text as the place shows it: the translation.
      text: ruling.locator('.ruling-text, :scope > span:not(.marks)').first(),
      note: ruling.locator('app-ruling-note'),
    }
  }
  return { all, of }
}

/**
 * The note of the first translated ruling of a place, opened with the ruling's English text closed
 * and then open. Its box never lies over the ruling's "English original" (the button, and the
 * English text when that is open), which keeps its press. Where the window has the box's room on
 * a side of the ruling it lies over none of the ruling: not over its heading, its translation or
 * its marks either. With the English text closed the window always has that room here.
 */
async function noteClearOfItsRuling(page: Page, place: string) {
  const { of } = await originals(page, place)
  const { ruling, original, button, english, note } = of(0)
  const mark = note.locator('button.mark')
  const box = note.locator('.box')
  const lies = async () => box.evaluate((el, [held, under]) => {
    const a = el.getBoundingClientRect()
    const english = under.getBoundingClientRect()
    // The ruling: from where its holder begins to the end of its "English original".
    const whole = { top: held.getBoundingClientRect().top, bottom: english.bottom }
    const over = (top: number, bottom: number) => Math.max(0, Math.round(Math.min(a.bottom, bottom) - Math.max(a.top, top)))
    // The room over the ruling begins under the bar of a card's page, where the place has one.
    const bar = held.closest('.card-page')?.querySelector('app-card-page-bar').getBoundingClientRect().bottom
    return {
      overTheOriginal: over(english.top, english.bottom),
      overTheRuling: over(whole.top, whole.bottom),
      room: whole.top - 4 - a.height >= (bar ? bar + 4 : 8) || whole.bottom + 4 + a.height <= innerHeight - 8,
      insideTheWindow: a.left >= 0 && a.top >= 0 && a.right <= document.documentElement.clientWidth && a.bottom <= innerHeight,
    }
  }, [await ruling.elementHandle(), await original.elementHandle()])
  for (const text of ['closed', 'open']) {
    if (text === 'open') {
      await button.click()
      await expect(english).toBeVisible()
    }
    // The ruling in the middle of the window, where it has the least room on either side of it.
    await ruling.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await mark.click()
    await expect(box).toBeVisible()
    const at = await lies()
    expect({ overTheOriginal: at.overTheOriginal, insideTheWindow: at.insideTheWindow }, `the note's box, with the English text ${text}`)
      .toEqual({ overTheOriginal: 0, insideTheWindow: true })
    if (text === 'closed') expect(at.room, 'the window has room on a side of the ruling').toBe(true)
    if (at.room) expect(at.overTheRuling, `rows of the ruling under the note's box, with the English text ${text}`).toBe(0)
    expect(await takesPress(button), `"English original" takes a press under the open note, with its text ${text}`).toBe(true)
    await mark.click()
    await expect(box).toBeHidden()
  }
}

// A card's page has a bar that stays at its top, with the cross that leaves the card, and a note's
// box is drawn over everything: over the bar it would take the presses that are meant for the cross.

/** How the open box of a note stands to the bar of its card's page, and what a press at the middle of the bar's cross would meet. */
const byTheBar = (box: Locator) => box.evaluate(el => {
  const bar = document.querySelector('app-card-page-bar').getBoundingClientRect()
  const cross = document.querySelector('app-card-page-bar button')
  const middle = cross.getBoundingClientRect()
  const met = document.elementFromPoint(middle.left + middle.width / 2, middle.top + middle.height / 2)
  const open = el.matches(':popover-open')
  const a = el.getBoundingClientRect()
  return {
    open,
    overTheBar: open ? Math.max(0, Math.round(bar.bottom - a.top)) : 0,
    atTheCross: cross.contains(met) ? 'the cross' : el.contains(met) ? 'the note\'s box' : met?.tagName ?? 'nothing',
  }
})

/** A press at the middle of the cross of the open card's page, which has to leave the card. */
async function crossLeavesTheCard(page: Page, isMobile: boolean) {
  const cross = await page.locator('app-card-page-bar button').boundingBox()
  const middle = [cross.x + cross.width / 2, cross.y + cross.height / 2] as const
  if (isMobile) await page.touchscreen.tap(...middle)
  else await page.mouse.click(...middle)
  await expect(page).not.toHaveURL(/\/card\//)
  await expect(page.locator('.card-page')).toHaveCount(0)
}

/**
 * A window's height more at the end of the open card's page, as a longer card's page has: every
 * ruling of the page can then be scrolled up to the bar and under it.
 */
const goesOn = (page: Page) => page.locator('.card-page').evaluate(el => {
  const more = document.createElement('div')
  more.style.cssText = 'flex: none; height: 100vh; pointer-events: none'
  el.appendChild(more)
})

/**
 * Puts a ruling of a card's page with its beginning `down` pixels under the window's top; true
 * where its mark is then in sight under the bar.
 */
const putUnderTheTop = (ruling: Locator, down: number) => ruling.evaluate(async (el, down) => {
  const scroller = el.closest('.card-page')
  scroller.scrollTop += el.getBoundingClientRect().top - down
  await new Promise(requestAnimationFrame)
  const mark = el.querySelector('app-ruling-note button.mark').getBoundingClientRect()
  return mark.top >= scroller.querySelector('app-card-page-bar').getBoundingClientRect().bottom && mark.bottom <= innerHeight
}, down)

/** Where a ruling's beginning is put under the window's top: near the bar, and where a box over the ruling would reach up to the bar. */
const UNDER_THE_TOP = [60, 120, 180, 200, 220, 235, 250, 300]

/**
 * The note of each translated ruling of a bird's page, opened with the ruling at each of those
 * places and its English text closed and open. The box never begins over the bar's foot, and the
 * cross is what a press at its middle meets. With the last note open, that press leaves the card.
 */
async function noteKeepsOffTheBar(page: Page, isMobile: boolean) {
  const { all, of } = await originals(page, 'a bird\'s page')
  await goesOn(page)
  const press = (mark: Locator) => isMobile ? mark.tap() : mark.click()
  let looks = 0
  for (let at = 0; at < await all.count(); at++) {
    const { ruling, button, english, note } = of(at)
    const mark = note.locator('button.mark')
    const box = note.locator('.box')
    for (const text of ['closed', 'open']) {
      if (text === 'open') {
        await button.click()
        await expect(english).toBeVisible()
      }
      for (const down of UNDER_THE_TOP) {
        if (!await putUnderTheTop(ruling, down)) continue
        await press(mark)
        await expect(box).toBeVisible()
        expect(await byTheBar(box), `the note of ruling ${at}, its English text ${text}, its beginning ${down}px under the window's top`)
          .toEqual({ open: true, overTheBar: 0, atTheCross: 'the cross' })
        looks++
        // Escape, and not a second press on the mark: where the window has room on neither side of
        // a ruling the box stands over the ruling's beginning, and its mark can be under it.
        await page.keyboard.press('Escape')
        await expect(box).toBeHidden()
      }
    }
  }
  expect(looks, 'notes that were opened under the bar').toBe(await all.count() * 2 * UNDER_THE_TOP.length)
  // The cross with a note open, which is what leaves the card in one step.
  const last = of(await all.count() - 1)
  await putUnderTheTop(last.ruling, 220)
  await press(last.note.locator('button.mark'))
  await expect(last.note.locator('.box')).toBeVisible()
  await crossLeavesTheCard(page, isMobile)
}

/** Where the beginning of a ruling with its English text open is put under the window's top: every 20px from the bar down. */
const WITH_ITS_ENGLISH_OPEN = Array.from({ length: 13 }, (_, at) => 60 + 20 * at)

/**
 * The note of each translated ruling of a bird's page, opened with the ruling's English text open
 * and the ruling at each of those places. Near the bar the window can lack the room for a box that
 * is clear of "English original" as a whole. The box then stands under the button, over the English
 * text the button has opened: the button takes its press wherever it is in sight, and the box is
 * inside the window and not over the bar.
 */
async function noteLeavesTheButtonItsPress(page: Page, isMobile: boolean) {
  const { all, of } = await originals(page, 'a bird\'s page')
  await goesOn(page)
  let looks = 0
  for (let at = 0; at < await all.count(); at++) {
    const { ruling, button, english, note } = of(at)
    const mark = note.locator('button.mark')
    const box = note.locator('.box')
    await button.click()
    await expect(english).toBeVisible()
    for (const down of WITH_ITS_ENGLISH_OPEN) {
      if (!await putUnderTheTop(ruling, down)) continue
      if (isMobile) await mark.tap()
      else await mark.click()
      await expect(box).toBeVisible()
      const seen = await button.evaluate((el, note) => {
        const bar = document.querySelector('app-card-page-bar').getBoundingClientRect().bottom
        const at = el.getBoundingClientRect()
        const a = note.getBoundingClientRect()
        const inSight = at.top >= bar && at.bottom <= innerHeight
        const met = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
        return {
          button: !inSight || el.contains(met) ? 'takes its press' : 'is under the note\'s box',
          overTheBar: Math.max(0, Math.round(bar - a.top)),
          insideTheWindow: a.left >= 0 && a.right <= document.documentElement.clientWidth && a.bottom <= innerHeight,
        }
      }, await box.elementHandle())
      expect(seen, `the note of ruling ${at} with its English text open, the ruling's beginning ${down}px under the window's top`)
        .toEqual({ button: 'takes its press', overTheBar: 0, insideTheWindow: true })
      looks++
      // Escape, and not a second press on the mark, which can be under the box.
      await page.keyboard.press('Escape')
      await expect(box).toBeHidden()
    }
  }
  expect(looks, 'notes that were opened').toBe(await all.count() * WITH_ITS_ENGLISH_OPEN.length)
}

/**
 * A note that is open while its page is scrolled: the box goes with its ruling, never over the
 * bar, and closes when its mark goes under the bar. The cross then leaves the card.
 */
async function noteClosesUnderTheBar(page: Page, isMobile: boolean, ruling: Locator) {
  const mark = ruling.locator('app-ruling-note button.mark')
  const box = ruling.locator('app-ruling-note .box')
  await goesOn(page)
  expect(await putUnderTheTop(ruling, 200), 'the mark is in sight').toBe(true)
  if (isMobile) await mark.tap()
  else await mark.click()
  await expect(box).toBeVisible()
  let gone = false
  for (let step = 0; step < 40 && !gone; step++) {
    // The page a little further, and the frame in which the box follows.
    const under = await mark.evaluate(async el => {
      const scroller = el.closest('.card-page')
      scroller.scrollTop += 12
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      return Math.round(scroller.querySelector('app-card-page-bar').getBoundingClientRect().bottom - el.getBoundingClientRect().bottom)
    })
    const at = await byTheBar(box)
    expect({ overTheBar: at.overTheBar, atTheCross: at.atTheCross }, `after ${step + 1} steps`)
      .toEqual({ overTheBar: 0, atTheCross: 'the cross' })
    // `under`: by how much the mark's foot is above the bar's. A mark is a finger's size at the most.
    if (under > 0) expect(at.open, 'the box of a mark that has gone under the bar').toBe(false)
    if (under < -44) expect(at.open, 'the box of a mark that is whole under the bar\'s foot').toBe(true)
    gone = under > 20
  }
  expect(gone, 'the mark went under the bar').toBe(true)
  await expect(box).toBeHidden()
  await expect(mark).toHaveAttribute('aria-expanded', 'false')
  await crossLeavesTheCard(page, isMobile)
}

/**
 * A card of the list asks for its bird's picture when it comes near the window, in the pass after the scroll that
 * brought it there. This waits until every card of the list that stands within a window's height of the window
 * is painted, and then for the frame in which the browser asks for what the pass painted.
 */
async function nearCardsHaveAsked(page: Page) {
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.card-grid .card-tile')].filter(tile => {
    const { top, bottom } = tile.getBoundingClientRect()
    const art = tile.querySelector<HTMLElement>('app-bird-card .content-wrapper, app-hummingbird-card .content-wrapper')
    // Within 40px of that line a card is asked nothing of, as in the tests of the wait itself.
    return art && !/\/\d+\.webp/.test(art.style.backgroundImage) && top < 2 * innerHeight - 40 && bottom > -innerHeight + 40
  }).length), 'cards of the list near the window that have not asked for their picture').toBe(0)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

test.describe('"English original"', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await madeUpSite(context)
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  })

  for (const place of Object.keys(PLACES)) {
    test(`${place}: is under each ruling that is shown in translation and under no other, and opens that ruling's English text`, async ({
      page, guard,
    }) => {
      const { all, of } = await originals(page, place)
      const first = of(0)
      const translation = await said(first.text)
      expect(SHOWN[place].texts).toContain(translation)

      // A button, closed, under the ruling's text; its words are English in a language that has none of them.
      await first.button.scrollIntoViewIfNeeded()
      await expect(first.button).toHaveText(ORIGINAL)
      await expect(first.button).toHaveAttribute('aria-expanded', 'false')
      expect(await says(first.button)).toBe('en ltr')
      await expect(first.english).toBeHidden()
      const before = { text: await first.text.boundingBox(), button: await first.button.boundingBox() }
      expect(before.button.y).toBeGreaterThanOrEqual(before.text.y + before.text.height - 1)
      // The scroll to the button can bring cards of the list near the window, and such a card asks for its bird's
      // picture in the page's next pass. The network has rested once by now, so the wait for that is over at once:
      // those pictures are asked for before the requests are counted.
      await nearCardsHaveAsked(page)
      await page.waitForLoadState('networkidle')
      const asked = guard.requests.length

      await first.button.click()
      await expect(first.button).toHaveAttribute('aria-expanded', 'true')
      await expect(first.english).toBeVisible()
      // Which of the two counts, and then the English text, said to be English.
      await expect(first.english.locator('.official')).toHaveText(OFFICIAL)
      expect(await says(first.english.locator('.text'))).toBe('en ltr')
      expect(await said(first.english.locator('.text'))).toBe(drawn(ENGLISH_OF.get(translation)))
      // Beneath the button, inside the window from side to side, with the translation still over it.
      const open = { button: await first.button.boundingBox(), english: await first.english.boundingBox() }
      expect(open.english.y).toBeGreaterThanOrEqual(open.button.y + open.button.height - 1)
      expect(open.english.x).toBeGreaterThanOrEqual(0)
      expect(open.english.x + open.english.width).toBeLessThanOrEqual(page.viewportSize().width)
      expect(await said(first.text)).toBe(translation)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
      // It asked no server for anything: the English text is the card data's.
      expect(guard.requests.slice(asked)).toEqual([])

      // Each ruling has its own: the next one's is still closed.
      for (let at = 1; at < await all.count(); at++) {
        await expect(of(at).button).toHaveAttribute('aria-expanded', 'false')
        await expect(of(at).english).toBeHidden()
      }

      await first.button.click()
      await expect(first.button).toHaveAttribute('aria-expanded', 'false')
      await expect(first.english).toBeHidden()
    })

    test(`${place}: the note of a translated ruling says who translated it, and its button fills the form with that ruling`, async ({ page }) => {
      const { of } = await originals(page, place)
      const { ruling, text, note } = of(0)
      const translation = await said(text)
      const english = ENGLISH_OF.get(translation)

      await note.locator('button.mark').scrollIntoViewIfNeeded()
      await note.locator('button.mark').click()
      const box = note.locator('.box')
      await expect(box).toBeVisible()
      // After what the text is: that it is a translation, and whose.
      await expect(box.locator('.translation')).toHaveText(place === 'a bonus card\'s dialog' ? BY_PLAYERS : BY_MACHINE)
      expect(await says(box.locator('.translation'))).toBe('en ltr')
      const within = await box.evaluate(el => {
        const at = el.getBoundingClientRect()
        return at.left >= 0 && at.top >= 0 && at.right <= document.documentElement.clientWidth && at.bottom <= innerHeight
      })
      expect(within, 'the box is inside the window').toBe(true)

      // The button to the form, filled with the ruling, the first words of its English text and the translation.
      const suggest = box.getByRole('button', { name: SUGGEST })
      await expect(suggest).toBeVisible()
      await suggest.click()
      expect((await tabs(page)).map(tab => form(tab[0]))).toEqual([{
        at: FORM_ADDRESS, template: 'translation.yml', title: `[de] Ruling ${idOf(english)}`, language: 'de',
        card: `ruling ${idOf(english)}`, field: beginning(english), current: translation,
      }])
      // No element of the page holds the form's address. The press draws nothing that could be waited
      // for, so the page's next pass is: it comes before the second frame, and what it could write is read after it.
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      expect(await page.evaluate(() => document.documentElement.outerHTML.includes('translation.yml'))).toBe(false)
      await expect(ruling).toBeVisible()

      // A ruling that is shown in English says nothing of a translation and has no such button.
      const inEnglish = await page.evaluate(() => Array.from(document.querySelectorAll('app-ruling-note'))
        .filter(found => !found.parentElement.closest('.ruling, .ruling-wrapper').querySelector('app-ruling-original'))
        .map(found => found.querySelectorAll('.translation, app-correction').length))
      expect(inEnglish.length, 'rulings shown in English in this place').toBeGreaterThan(0)
      expect(inEnglish.every(count => count === 0)).toBe(true)
    })

    test(`${place}: the open note of a translated ruling lies over none of that ruling, and "English original" keeps its press`, async ({
      page,
    }) => {
      await noteClearOfItsRuling(page, place)
    })

    test(`${place}: on a first visit "English original" and the note's button to the form take a press at their middle`, async ({
      page, context,
    }) => {
      await context.clearCookies()
      const { of } = await originals(page, place)
      const { button, english, note } = of(0)
      await expect(page.locator('app-consent mat-card')).toBeVisible()

      await button.scrollIntoViewIfNeeded()
      expect(await takesPress(button), '"English original" takes a press at its middle').toBe(true)
      await button.click()
      await expect(english).toBeVisible()
      await button.scrollIntoViewIfNeeded()
      expect(await takesPress(button), 'and again once the English text is open').toBe(true)

      await note.locator('button.mark').scrollIntoViewIfNeeded()
      await note.locator('button.mark').click()
      const suggest = note.locator('.box').getByRole('button', { name: SUGGEST })
      await expect(suggest).toBeVisible()
      expect(await takesPress(suggest), 'the button to the form takes a press at its middle').toBe(true)
      // The question is still there, unanswered, and no cookie was written.
      await expect(page.locator('app-consent mat-card')).toBeVisible()
      expect(await context.cookies()).toEqual([])
    })
  }

  test('the rules question page: a mouse that crosses the mark on its way to "English original" finds it free, and its press opens the text', async ({
    page, isMobile,
  }) => {
    test.skip(isMobile, 'a mouse')
    const { of } = await originals(page, 'the rules question page')
    const { ruling, button, english, note } = of(0)
    const box = note.locator('.box')
    await ruling.evaluate(el => el.scrollIntoView({ block: 'center' }))
    // The mouse itself, step by step: a hover that waits for its target would wait the note away.
    const middle = async (of: Locator) => {
      const at = await of.boundingBox()
      return [at.x + at.width / 2, at.y + at.height / 2] as const
    }
    const from = await middle(note.locator('button.mark'))
    await page.mouse.move(...from)
    await expect(box).toBeVisible()
    const to = await middle(button)
    // The button stands where a box that hung under the mark, centred on it, would lie.
    expect(Math.abs(to[0] - from[0]), 'the button\'s middle is within half a box of the mark\'s').toBeLessThan((await box.boundingBox()).width / 2)
    expect(to[1], 'the button is under the mark').toBeGreaterThan(from[1])
    await page.mouse.move(...to, { steps: 8 })
    expect(await takesPress(button), '"English original" under the mouse that came from the mark').toBe(true)
    await page.mouse.down()
    await page.mouse.up()
    await expect(english).toBeVisible()
    await expect(box).toBeHidden()
  })

  test('a bird\'s page: a mouse on its way from the mark to a box that stands under the ruling\'s open English text arrives in it', async ({
    page, isMobile,
  }) => {
    test.skip(isMobile, 'a mouse')
    const { of } = await originals(page, 'a bird\'s page')
    await goesOn(page)
    const { ruling, button, english, note } = of(0)
    const mark = note.locator('button.mark')
    const box = note.locator('.box')
    await button.click()
    await expect(english).toBeVisible()
    // The ruling at the bar: the window has no room over it, so the box stands under the English text.
    expect(await putUnderTheTop(ruling, 60), 'the mark is in sight').toBe(true)
    const over = async () => {
      const at = await mark.boundingBox()
      const from = [at.x + at.width / 2, at.y + at.height / 2] as const
      await page.mouse.move(2, 400)
      await page.mouse.move(...from, { steps: 3 })
      await expect(box).toBeVisible()
      return from
    }
    let from = await over()
    const at = await box.boundingBox()
    // The nearest place of the box's first line.
    const to = [Math.min(Math.max(from[0], at.x + 12), at.x + at.width - 12), at.y + 14] as const
    const far = Math.hypot(to[0] - from[0], to[1] - from[1])
    expect(far, 'the box stands away from its mark, under the open English text').toBeGreaterThan(150)
    // The page's clock is the test's, so that the page has the time the test says and no other,
    // however busy the machine is. The mouse is seen 50px further every 200 ms: 250px a second.
    await page.clock.install({ time: new Date(Date.UTC(2026, 0, 1, 8)) })
    await page.clock.pauseAt(new Date(Date.UTC(2026, 0, 1, 9)))
    const steps = Math.floor(far / 50)
    expect(steps, 'the way is longer than the moment a box waits for the mouse').toBeGreaterThanOrEqual(3)
    for (let step = 1; step <= steps; step++) {
      await page.mouse.move(from[0] + (to[0] - from[0]) * step * 50 / far, from[1] + (to[1] - from[1]) * step * 50 / far)
      await page.clock.runFor(200)
      await expect(box, `the box after ${step * 50}px of the way and ${step * 200} ms`).toBeVisible()
    }
    await page.mouse.move(...to)
    await page.clock.runFor(1000)
    await expect(box, 'the box with the mouse in it').toBeVisible()
    expect(await takesPress(box.getByRole('button', { name: SUGGEST })), 'the box\'s button to the form').toBe(true)
    // Out of the box and away from it: the box goes when its moment is over.
    await page.mouse.move(to[0], at.y + at.height + 60)
    await page.clock.runFor(250)
    await expect(box).toBeVisible()
    await page.clock.runFor(60)
    await expect(box).toBeHidden()
    // A mouse that sets out for the box and rests on its way is not waited for.
    await page.clock.resume()
    from = await over()
    await page.clock.pauseAt(new Date(Date.UTC(2026, 0, 1, 10)))
    await page.mouse.move(from[0] + (to[0] - from[0]) * 50 / far, from[1] + (to[1] - from[1]) * 50 / far)
    await page.clock.runFor(250)
    await expect(box).toBeVisible()
    await page.clock.runFor(60)
    await expect(box).toBeHidden()
  })

  // Where a ruling's column is narrow its last line is short, and the mark stands near the column's start.
  for (const [width, height] of [[1000, 800], [768, 1024]]) {
    test.describe(`at ${width}x${height}`, () => {
      test.use({ viewport: { width, height } })
      for (const place of Object.keys(PLACES)) {
        test(`${place}: the open note of a translated ruling lies over none of that ruling`, async ({ page, isMobile }) => {
          test.skip(isMobile, 'a window of this width is a desktop\'s')
          await noteClearOfItsRuling(page, place)
        })
      }
    })
  }

  // The sizes at which the box of such a note was measured over the bar of a card's page, and over its cross.
  const UNDER_A_BAR = [[320, 568, true], [360, 740, true], [390, 844, true], [768, 1024, true], [1000, 800, false], [1280, 800, false]] as const
  for (const [width, height, phone] of UNDER_A_BAR) {
    test.describe(`at ${width}x${height}`, () => {
      test.use({ viewport: { width, height } })

      test('a bird\'s page: the open note of a translated ruling keeps off the page\'s bar, and the cross leaves the card with the note open', async ({
        page, isMobile,
      }) => {
        test.skip(isMobile !== phone, phone ? 'a finger\'s window' : 'a mouse\'s window')
        await noteKeepsOffTheBar(page, isMobile)
      })

      test('a bird\'s page: the open note of a ruling whose English text is open leaves "English original" its press near the bar', async ({
        page, isMobile,
      }) => {
        test.skip(isMobile !== phone, phone ? 'a finger\'s window' : 'a mouse\'s window')
        await noteLeavesTheButtonItsPress(page, isMobile)
      })

      test('a bird\'s page: the open note of a translated ruling closes when the page is scrolled until its mark is under the bar', async ({
        page, isMobile,
      }) => {
        test.skip(isMobile !== phone, phone ? 'a finger\'s window' : 'a mouse\'s window')
        const { of } = await originals(page, 'a bird\'s page')
        await noteClosesUnderTheBar(page, isMobile, of(0).ruling)
      })

      test('a bird\'s page: the open note of a ruling that is shown in English closes under the bar in the same way', async ({ page, isMobile }) => {
        test.skip(isMobile !== phone, phone ? 'a finger\'s window' : 'a mouse\'s window')
        await originals(page, 'a bird\'s page')
        const inEnglish = page.locator('.card-page .ruling:not(:has(app-ruling-original))').filter({ visible: true }).first()
        await noteClosesUnderTheBar(page, isMobile, inEnglish)
      })
    })
  }

  test.describe('at 1000px wide', () => {
    test.use({ viewport: { width: 1000, height: 800 } })
    for (const place of Object.keys(PLACES)) {
      test(`${place}: on a first visit "English original" and the note's button to the form take a press at their middle`, async ({
        page, context, isMobile,
      }) => {
        test.skip(isMobile, 'a window of this width is a desktop\'s')
        await context.clearCookies()
        const { of } = await originals(page, place)
        const { button, english, note } = of(0)
        await expect(page.locator('app-consent mat-card')).toBeVisible()
        await button.scrollIntoViewIfNeeded()
        expect(await takesPress(button)).toBe(true)
        await button.click()
        await expect(english).toBeVisible()
        await note.locator('button.mark').scrollIntoViewIfNeeded()
        await note.locator('button.mark').click()
        const suggest = note.locator('.box').getByRole('button', { name: SUGGEST })
        await expect(suggest).toBeVisible()
        expect(await takesPress(suggest)).toBe(true)
      })
    }
  })

  test('a bird\'s page: the keyboard opens and closes the English text, and the focus stays on the button', async ({ page }) => {
    const { of } = await originals(page, 'a bird\'s page')
    const { button, english, note } = of(0)
    // Tab reaches it after the ruling's note: from the mark through the note's box, whose link and
    // button are written after the mark, and then on to "English original", with the box closed again.
    await note.locator('button.mark').focus()
    const focused = () => button.evaluate(el => el === document.activeElement)
    for (let presses = 0; presses < 4 && !await focused(); presses++) await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await expect(note.locator('.box')).toBeHidden()
    await page.keyboard.press('Enter')
    await expect(english).toBeVisible()
    await expect(button).toBeFocused()
    await page.keyboard.press('Space')
    await expect(english).toBeHidden()
    await expect(button).toBeFocused()
    // The card's page is still open: Escape was not needed, and nothing closed it.
    await expect(dialog(page)).toBeVisible()
  })
})

// Analytics hears nothing of either: the rules question page is the place whose rulings report the
// most (a source that is followed, a card's link), so it is the place that is walked. While the site
// has no such page the list is walked, the other place whose rulings report a source that is followed.
const WALKED = RULES_PAGE ? 'the rules question page' : 'the list'
for (const consent of [undefined, 'denied', 'granted'] as const) {
  test(`Analytics is told nothing of "English original" and of the note's button to the form: ${consent ?? 'unanswered'}`, async ({
    browser, baseURL,
  }) => {
    const told = await visitor(browser, baseURL, consent)
    await madeUpSite(told.context)
    const { of } = await originals(told.page, WALKED)
    const { button, english, note } = of(0)
    await told.page.waitForLoadState('networkidle')
    const before = { attempts: told.attempts.length, events: events(told) }

    await button.click()
    await expect(english).toBeVisible()
    await note.locator('button.mark').click()
    await note.locator('.box').getByRole('button', { name: SUGGEST }).click()
    await told.page.keyboard.press('Escape')
    await button.click()
    await expect(english).toBeHidden()
    await told.page.waitForTimeout(300)

    expect((await tabs(told.page)).length).toBe(1)
    expect(told.attempts.length, 'requests to an analytics host because of them').toBe(before.attempts)
    expect(events(told)).toEqual(before.events)
    if (consent !== 'granted') expect(told.attempts, 'nothing reaches an analytics host without a yes').toEqual([])
    expect(heard(told.hits), 'changes of the address the tag heard of').toEqual([])
    await leave(told)
  })
}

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
      // The language is written when its file arrives, and the rulings are drawn in it, and their file asked for,
      // in the page's next pass: two frames in the page, which that pass comes before.
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      expect(await texts.count(), `${place}: rulings are shown`).toBeGreaterThan(0)
      const asked = guard.requests.slice(before).filter(url => RULINGS_FILE.test(url)).map(url => new URL(url).pathname)
      expect(asked, `${place}: the rulings files asked for`)
        .toEqual(code !== 'en' && has(code) ? [`/wingsearch/assets/data/rulings/${code}.json`] : [])
      // A language without translated rulings has no "English original" anywhere, and no note says anything of a translation.
      if (code === 'en' || !has(code)) await expect(page.locator('app-ruling-original, app-ruling-note .translation, app-ruling-note app-correction')).toHaveCount(0)
    }
  })
}
