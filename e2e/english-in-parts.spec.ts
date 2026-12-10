import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { COUNTS, LINE, MORE, PUZZLE_ROW, QUESTION, SAYS } from './count-lines'
import { test, expect, openFilters } from './fixtures'
import { fromOwnServer } from './own-server'
import { workbookOnly } from './workbook-only'

// English inside another language says that it is English, in the parts of the site that say
// their texts through their component: one view of each, in German. The German file is answered
// here with a few rows set, so that each view has a text the language has, which carries no mark,
// beside texts it lacks, which are marked `lang="en" dir="ltr"`; the rows no language has today
// are emptied by name, so that the test is the same on the day a translator fills one.
// (The daily puzzle's sentences are held by daily-languages.spec.ts, the plates' older lines by
// plates.spec.ts.) The part about the bird is the other way round: the whole part says that it
// is English, and a word of the site's in it that the language has says the site's language.
// The buttons of the filter rows and the line about a plate's upscaled picture say their names
// and words through a directive and a method, and are held here with the others.

type Rows = { [text: string]: string | null }

/**
 * The build's German file as the German workbook has it (workbook-only.ts), with `rows` set: a text
 * for a row the language has, `null` for one it lacks.
 */
const germanWith = (context: BrowserContext, rows: Rows) =>
  context.route('**/assets/data/i18n/de.json', async route => {
    const response = await fromOwnServer(route)
    if (!response) return
    const file = workbookOnly(await response.json())
    for (const [text, Translated] of Object.entries(rows)) file.other[text] = { Translated }
    await route.fulfill({ response, json: file })
  })

/** A visitor who reads the site in German and has answered the cookie question, with a choice of "Bird display". */
async function german(context: BrowserContext, baseURL: string, assetPack?: string) {
  const { hostname } = new URL(baseURL)
  const cookies = { consent: 'denied', language: 'de', ...(assetPack ? { assetPack } : {}) }
  await context.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** What an element says of its language: `en ltr` for English inside another language, nothing for the site's own. */
const says = (locator: Locator) => locator.evaluate(element =>
  [element.getAttribute('lang'), element.getAttribute('dir')].filter(Boolean).join(' '))
const english = (locator: Locator, what?: string) => expect.poll(() => says(locator), what).toBe('en ltr')
const own = (locator: Locator, what?: string) => expect.poll(() => says(locator), what).toBe('')
const text = (locator: Locator) => locator.evaluate(element => element.textContent.replace(/\s+/g, ' ').trim())

/** A card's page, opened at its own address, once it is shown and its language file is in. */
async function openCard(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  return dialog
}

test('in German the chips of a search read as a sentence say which of their words are English', async ({
  page, context, baseURL,
}) => {
  await germanWith(context, {
    Wetland: 'Feuchtgebiet', 'food cost': null, 'Filter understood': null,
    'Searched for': null, 'Searched for any of': null, 'Not used': null,
  })
  await german(context, baseURL)
  // A search text in the address is read in English unless the address names the language.
  await page.goto('?find=cheap%20wetland%20birds%20that%20tuck%20cards&lang=de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  const labels = page.locator('app-understood .understood-label')
  const wetland = labels.filter({ hasText: /^\s*Feuchtgebiet\s*$/ })
  const cheap = labels.filter({ hasText: /^\s*food cost/ })
  await expect(wetland).toHaveCount(1)
  await expect(cheap).toHaveCount(1)
  await own(wetland, 'a chip the language has')
  await english(cheap, 'a chip the language lacks')
  // What the search did with the other words is a note, in words the language lacks.
  const notes = page.locator('app-understood .understood-note')
  expect(await notes.count()).toBeGreaterThan(0)
  for (const note of await notes.all()) await english(note, await text(note))
  // The line a screen reader is told has words of both languages, and says neither.
  await own(page.locator('app-understood [role="status"]'))
})

test('in German a ruling of the rules question page and the note beside it say that they are English', async ({
  page, context, baseURL,
}) => {
  await germanWith(context, {
    Summary: 'Zusammenfassung', 'About this text': null, 'This text is the site\'s summary of the ruling.': null,
    'It was drafted with a language model.': null, 'It was edited with a language model.': null, 'The original': null,
  })
  await german(context, baseURL)
  await page.goto('./rulings?ask=' + encodeURIComponent('Can the Bronzed Cowbird hold any eggs?'))
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  const ruling = page.locator('.ruling-finder-panel li.ruling').first()
  await expect(ruling).toBeVisible()
  await english(ruling.locator('.ruling-text'), 'the ruling\'s text')
  // The mark holds an icon and no word of its own, so its name says its language.
  const mark = ruling.locator('app-ruling-note .mark')
  await expect(mark).toHaveAttribute('aria-label', 'About this text')
  await english(mark, 'the mark\'s name')

  await mark.click()
  const box = ruling.locator('app-ruling-note .box')
  await expect(box).toBeVisible()
  await expect(box.locator('.title')).toHaveText('Zusammenfassung')
  await own(box.locator('.title'), 'the title, which the language has')
  await english(box.locator('.line.summary'), 'the sentence about the summary')
  for (const line of await box.locator('.line.model, .line.edited').all()) await english(line, 'the sentence about a language model')
  await english(box.locator('.origin'), 'the line of the source')
})

test('in German a bird\'s page marks the line about the pack card\'s beak, the power in words and the "Fan art" part', async ({
  page, context, baseURL, request,
}) => {
  // Abbott's Booby: its Fan Art Pack card faces the other way, and nobody has drawn it for the site.
  const BOOBY = 263
  await germanWith(context, {
    'Beak direction': 'Schnabelrichtung', 'Fan Art card': null, 'Regular card': null, 'The beak filter uses the regular card.': null,
    'WHEN PLAYED': null,
    'Fan art': 'Fankunst', 'No fan art for this bird yet.': null, 'Submit your art': null,
    'You need a GitHub account. The picture must be your own work and not made with AI.': null,
  })
  await german(context, baseURL)
  const dialog = await openCard(page, BOOBY)

  const beak = dialog.locator('app-pack-beak')
  await expect(beak.locator('.beak-label')).toHaveText('Schnabelrichtung')
  await own(beak.locator('.beak-label'), 'the line the language has')
  expect(await beak.locator('.direction').count()).toBe(2)
  for (const direction of await beak.locator('.direction').all()) await english(direction, await text(direction))
  await english(beak.locator('.beak-note'))

  // The power in words, under the fold: the words of its kind are a row, its text is the card's.
  const power = dialog.locator('app-card-tiles .power')
  await expect(power.locator('.kind')).toHaveText('WHEN PLAYED:')
  await english(power.locator('.kind'), 'the words of the power\'s kind')
  const file = await (await request.get('assets/data/i18n/de.json')).json()
  expect(file.birds[BOOBY]['Power text'], 'the German file has this card\'s power').toBeTruthy()
  await own(power.locator('.kind + span'), 'the power\'s text, which the German file has')

  const art = dialog.locator('app-fan-art')
  await expect(art.locator('h2')).toHaveText('Fankunst')
  await own(art.locator('h2'), 'the heading, which the language has')
  await expect(art.locator('.none')).toHaveText('No fan art for this bird yet.')
  await english(art.locator('.none'))
  await english(art.locator('.submit a'))
  await english(art.locator('.submit-note'))
})

test('in German the credit of Robbie\'s drawing says that it is English', async ({ page, context, baseURL }) => {
  await germanWith(context, { 'Fan art': null })
  await german(context, baseURL)
  // American Redstart, which Robbie has drawn.
  const dialog = await openCard(page, 10)
  const art = dialog.locator('app-fan-art')
  await english(art.locator('h2'))
  await expect(art.locator('figcaption .by')).toContainText('Robbie')
  await english(art.locator('figcaption .by'))
  await expect(art.locator('.none')).toHaveCount(0)
})

test('in German a bonus card of the Asia expansion marks the English points line, and no line the German card has', async ({
  page, context, baseURL,
}) => {
  await germanWith(context, { 'Official rulings': null, 'Ruling source: {source}': null, 'Appendix entry': 'Anhang' })
  await german(context, baseURL)
  const card = page.locator('.card-detail-panel .card-content > app-bonus-card')

  // No German points line: the card shows the English one, and says so.
  await page.goto('card/1039')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(card.locator('.condition').first()).toBeVisible()
  for (const line of await card.locator('.condition').all()) await english(line, await text(line))
  await own(card.locator('.title'))
  await own(page.locator('.card-detail-panel .note > div').last(), 'the German appendix entry')

  // A points line read on a German card, and a ruling, which is English, with its source's name.
  await page.goto('card/1040')
  await expect(card.locator('.condition').first()).toBeVisible()
  await expect(card.locator('.title')).toHaveText('Bewahrer gefährdeter Arten')
  for (const line of await card.locator('.condition').all()) await own(line, await text(line))
  const rulings = page.locator('.card-detail-panel .rulings')
  await english(rulings.locator('h2'), 'the heading, which the language lacks')
  const source = rulings.locator('.ruling > .marks > a').first()
  await expect(source).toHaveAttribute('aria-label', /^Ruling source: \S/)
  await english(source, 'the name of the source')
  await english(rulings.locator('.ruling > span:not(.marks)').first(), 'the ruling\'s text')
})

test('in German a plate\'s credit marks the lines no language has, under the plate and in the list of credits', async ({
  page, context, baseURL, request,
}) => {
  test.setTimeout(120_000)
  const plates = (await (await request.get('assets/data/plates.json')).json()).plates
  const first = (has: (credit: { [key: string]: unknown }) => unknown) => Number(Object.keys(plates).find(id => has(plates[id])))
  const [EDITED, SCENE, LICENSED] = [first(credit => credit.edited), first(credit => credit.scene), first(credit => credit.licence)]
  expect([EDITED, SCENE, LICENSED].every(Number.isFinite), 'a plate of each kind').toBe(true)
  // German as its workbook has it, which lacks these lines.
  await germanWith(context, {})
  await german(context, baseURL, 'plates')
  const credit = (dialog: Locator) => dialog.locator('app-page-plate figcaption')
  const shown = async (id: number) => {
    const dialog = await openCard(page, id)
    await expect(credit(dialog).getByRole('button')).toBeVisible()
    return credit(dialog)
  }

  // Edited after the cut: the line that says so came without translations; the ground has one.
  const edited = await shown(EDITED)
  await expect(edited.locator('.edited')).toContainText('Edited for Wingsearch')
  await english(edited.locator('.edited'))
  await own(edited.locator('.ground').first(), 'the ground, which the language has')
  await own(edited.getByRole('button'), 'the button to the list')

  const scene = await shown(SCENE)
  await expect(scene.locator('.scene-removed')).toHaveText('Edited for Wingsearch: painted scene removed.')
  await english(scene.locator('.scene-removed'))

  const licensed = await shown(LICENSED)
  await expect(licensed.locator('.licence')).toContainText('Adapted (cut to the card)')
  await english(licensed.locator('.licence'))

  // The list: its first paragraph was reworded and no language has the new one; the second it has.
  await licensed.getByRole('button').click()
  const list = page.locator('.plate-credits')
  const paragraphs = list.locator('> p')
  await expect(paragraphs.first()).toBeVisible()
  await expect(paragraphs.first()).toContainText('The bird pictures are plates from old bird books')
  await english(paragraphs.first(), 'the first paragraph')
  await own(paragraphs.nth(1), 'the second paragraph')
  const row = list.locator('li', { has: page.locator('.scene-removed') }).first()
  await english(row.locator('.scene-removed'), 'a row\'s line about a painted scene')
})

// Two texts of the plates that German has: the sentence that a plate's book names its bird by a
// name first given to another bird, and the second paragraph of the list of credits. With the
// build's file they are German and say nothing; with their rows emptied they are English and say so.
test('in German the sentence about a book\'s name for the bird and the list\'s second paragraph follow the language file', async ({
  page, context, baseURL, request,
}) => {
  test.setTimeout(120_000)
  const plates = (await (await request.get('assets/data/plates.json')).json()).plates
  const NAMED = Number(Object.keys(plates).find(id => plates[id].nameOfAnother))
  expect(Number.isFinite(NAMED), 'a plate whose book names its bird by another bird\'s name').toBe(true)
  const { other } = await (await request.get('assets/data/i18n/de.json')).json()
  const SENTENCE = 'The book names this bird {name}, a name that was first given to another bird.'
  const PARAGRAPH = Object.keys(other).find(key => key.startsWith('The scans are files of Wikimedia Commons'))
  for (const key of [SENTENCE, PARAGRAPH]) expect(other[key]?.Translated, `the German for "${key}"`).toBeTruthy()
  const name: string = plates[NAMED].nameOfAnother
  const rows: Rows = {}
  await germanWith(context, rows)
  await german(context, baseURL, 'plates')
  const shown = async () => {
    const dialog = await openCard(page, NAMED)
    const credit = dialog.locator('app-page-plate figcaption')
    await expect(credit.getByRole('button')).toBeVisible()
    return credit
  }

  let credit = await shown()
  await expect(credit.locator('.fact')).toHaveText(other[SENTENCE].Translated.replace('{name}', name))
  await own(credit.locator('.fact'), 'the sentence, which the language has')
  await credit.getByRole('button').click()
  const list = page.locator('.plate-credits')
  await expect(list.locator('> p').nth(1)).toHaveText(other[PARAGRAPH].Translated)
  await own(list.locator('> p').nth(1), 'the second paragraph, which the language has')
  await own(list.locator('li .fact', { hasText: name }), 'the sentence in the bird\'s row')

  rows[SENTENCE] = null
  rows[PARAGRAPH] = null
  credit = await shown()
  const inEnglish = SENTENCE.replace('{name}', name)
  await expect(credit.locator('.fact')).toHaveText(inEnglish)
  await english(credit.locator('.fact'), 'the sentence without a German row')
  await credit.getByRole('button').click()
  await expect(list.locator('> p').nth(1)).toHaveText(PARAGRAPH)
  await english(list.locator('> p').nth(1), 'the second paragraph without a German row')
  await expect(list.locator('li .fact', { hasText: name })).toHaveText(inEnglish)
  await english(list.locator('li .fact', { hasText: name }), 'the sentence in the bird\'s row without a German row')
})

test('in German the lines about the count without cookies are marked sentence by sentence, each where the language lacks it', async ({ page, context }) => {
  test.skip(!COUNTS.visits, 'this build counts nothing without cookies, and says nothing of a count')
  // The sentences of the line, each an element of its own, with what each says of its language.
  const marks = (line: Locator) => line.locator('> span').evaluateAll(sentences => sentences.map(sentence =>
    [sentence.getAttribute('lang'), sentence.getAttribute('dir')].filter(Boolean).join(' ')))
  // The sentences that came after the first are rows no language has today: emptied by name, so
  // that the test is the same on the day a translator fills one.
  await germanWith(context, { [MORE]: null, [PUZZLE_ROW]: null })
  // A first visit by a link that names the language: the question is on the page.
  await page.goto('?lang=de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const question = page.locator('app-consent')
  // The footer has the same line for good, above "Cookie settings".
  const footer = page.locator('span.counted')
  await expect(question.locator('.counted')).toBeVisible()
  await expect(footer).toHaveCount(1)
  // The German file has the heading and the line's first sentence: neither is marked. A sentence
  // it lacks is English in the middle of that line, and says so by itself.
  await own(question.locator('#consent-heading'))
  const later = SAYS.sentences.slice(1)
  for (const line of [question.locator('.counted'), footer]) {
    await expect(line.locator('> span')).toHaveCount(SAYS.sentences.length)
    await expect(line.locator('> span').first()).not.toHaveText(LINE)
    await expect(line.locator('> span').last()).toHaveText(later.at(-1))
    await expect.poll(() => marks(line)).toEqual(['', ...later.map(() => 'en ltr')])
    // The line itself says nothing: a mark on it would be the language of the German sentence too.
    await own(line)
  }

  // The same visit in a German that lacks them all. The puzzle's name is put into its sentence
  // after the translation, so that sentence's row is the sentence with the name's place.
  await germanWith(context, { [QUESTION]: null, [LINE]: null, [MORE]: null, [PUZZLE_ROW]: null })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(question.locator('#consent-heading')).toHaveText(QUESTION)
  await english(question.locator('#consent-heading'))
  for (const line of [question.locator('.counted'), footer]) {
    await expect(line.locator('> span')).toHaveText(SAYS.sentences)
    await expect(line).toHaveText(SAYS.line)
    await expect.poll(() => marks(line)).toEqual(SAYS.sentences.map(() => 'en ltr'))
  }
  // The sentence under them is a row the language still has.
  await own(question.locator('.text'))
})

test('in German the part about the bird says that it is English, and a word of the site\'s in it that German has says German', async ({
  page, context, baseURL,
}) => {
  const repo = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', file), 'utf8'))
  type Card = { id: number, 'Common name': string }
  const SWAN = (repo('src/assets/data/master.json') as Card[]).find(card => card['Common name'] === 'Trumpeter Swan').id
  await germanWith(context, { Range: 'Verbreitung', Close: null })
  await german(context, baseURL)
  const dialog = await openCard(page, SWAN)
  const part = dialog.locator('app-bird-side')
  await expect(part.locator('#sources')).toBeAttached()
  await expect(part).toHaveAttribute('lang', 'en')

  const language = (locator: Locator) => locator.evaluate(element => element.getAttribute('lang'))
  // A word of the site's that the language has: in the section's heading and in the row of names.
  await expect(part.locator('#range h2')).toHaveText('Verbreitung')
  await expect.poll(() => language(part.locator('#range h2'))).toBe('de')
  await expect(part.locator('.sx-jump a[href$="#range"]')).toHaveText('Verbreitung')
  await expect.poll(() => language(part.locator('.sx-jump a[href$="#range"]'))).toBe('de')
  // A word it lacks, and the page's own title, are English like the part around them.
  await expect(part.locator('[popover] button.shut').first()).toHaveText('Close')
  expect(await language(part.locator('[popover] button.shut').first())).toBeNull()
  expect(await language(part.locator('#lead h2'))).toBeNull()
  // Nothing else in the part says German.
  const inGerman = part.locator('[lang="de"]')
  expect(await inGerman.evaluateAll(all => [...new Set(all.map(element => element.textContent.trim()))])).toEqual(['Verbreitung'])
})

test('in German the buttons of the filter rows say which of their names are English', async ({ page, context, baseURL }) => {
  await germanWith(context, {
    'brown power': 'braune Fähigkeit', 'pink power': null, fish: 'Fisch', seed: null, '{food} excluded': null,
    'ground nest': null, 'Show all nest types': null, 'beak pointing left': null,
    '{pack} promo pack': 'Promo-Set {pack}', 'Birds of Canada': null, 'Promo packs': null,
    'Toggle birds with a specific power color': null,
  })
  await german(context, baseURL)
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await openFilters(page)
  const panel = page.locator('mat-expansion-panel')
  const named = (name: string) => panel.locator(`[aria-label="${name}"]`)
  const one = async (name: string) => {
    await expect(named(name), name).toHaveCount(1)
    return named(name)
  }

  // A name the language has is said in it and carries no mark; one it lacks is English and says so.
  await own(await one('braune Fähigkeit'), 'a colour the language has')
  await english(await one('pink power'), 'a colour the language lacks')
  await own(await one('Fisch'), 'a food the language has')
  await english(await one('seed'), 'a food the language lacks')
  await english(await one('ground nest'))
  await english(await one('beak pointing left'))
  // A pack's name stands in a sentence the language has: the sentence says nothing, whatever fills it.
  await own(await one('Promo-Set Birds of Canada'), 'a pack, in a sentence the language has')
  // A group holds its buttons, so its English name cannot say a language.
  await own(await one('Toggle birds with a specific power color'), 'a group of buttons')
  await own(await one('Promo packs'), 'the group of the packs')

  // A food that must not be there: the food is the language's, the sentence round it is English.
  await (await one('Fisch')).click()
  await (await one('Fisch')).click()
  await expect(named('Fisch excluded')).toHaveAttribute('aria-pressed', 'true')
  await english(named('Fisch excluded'), 'the sentence about an excluded food')
  // The way back of a row that filters is a button with an icon and no word: its name says its language.
  await (await one('ground nest')).click()
  await english(await one('Show all nest types'), 'the way back of the nests\' row')
})

test.describe('on a screen with two device pixels to a CSS pixel', () => {
  test.use({ deviceScaleFactor: 2 })

  test('in German the line about an upscaled picture is marked, under the plate and in the list of credits', async ({
    page, context, baseURL, request,
  }) => {
    test.setTimeout(120_000)
    // No plate of the pack was enlarged by an upscaler. The build's file of credits is answered
    // with one plate that has a larger picture from its scan said to be upscaled: that word is
    // all the page knows of an upscaler, and the picture is the plate's own.
    type Credit = { large?: string, licence?: unknown, edited?: unknown, scene?: unknown }
    const plates: { [id: string]: Credit } = (await (await request.get('assets/data/plates.json')).json()).plates
    const PLATE = Number(Object.keys(plates).find(id => plates[id].large === 'scan' && !plates[id].licence))
    expect(Number.isFinite(PLATE), 'a plate with a larger picture').toBe(true)
    await context.route('**/assets/data/plates.json', async route => {
      const response = await fromOwnServer(route)
      if (!response) return
      const file = await response.json()
      file.plates[PLATE].large = 'upscaled'
      await route.fulfill({ response, json: file })
    })
    await germanWith(context, { 'Upscaled for Wingsearch': null })
    await german(context, baseURL, 'plates')

    const dialog = await openCard(page, PLATE)
    const credit = dialog.locator('app-page-plate figcaption')
    await expect(credit.getByRole('button')).toBeVisible()
    await expect(credit.locator('.upscaled')).toHaveText('Upscaled for Wingsearch')
    await english(credit.locator('.upscaled'), 'under the plate')
    await own(credit.locator('.ground').first(), 'the ground, which the language has')

    await expect(credit.getByRole('button')).toHaveCount(1)
    await credit.getByRole('button').click()
    const row = page.locator('.plate-credits li', { has: page.locator('.upscaled') })
    await expect(row).toHaveCount(1)
    await expect(row.locator('.upscaled')).toHaveText('Upscaled for Wingsearch')
    await english(row.locator('.upscaled'), 'in the plate\'s row of the list')
  })
})
