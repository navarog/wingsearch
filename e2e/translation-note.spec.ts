import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator, Page } from '@playwright/test'
import { test, expect, tiles, birdTile, drawsCard, searchBox } from './fixtures'
import { FORM_ADDRESS, form, noTabs, tabs, takesPress } from './correction-form'
import { LISTED, TODAY } from './languages-today'
import { languageFile, withLanguages } from './made-up-languages'
import { BEHAVIORIST, CUCKOO, FINCH, HUMMINGBIRD, LIST, MACAW, OSPREY, OWL, PUBLISHER, TEXTS, WEAVER, WORDS, change, german } from './translated-cards'

// The note on a card's texts that are not a printed edition's. A language can hold a machine's
// translation, a name from Wikidata or from a published list of names, or a wording by players, and
// a card with such a text has one
// mark on its own view, a bird's page or a bonus card's dialog: on the mouse over it, on the
// keyboard's focus and on a press it shows a box that names each such text with what it is and a
// button to the form for a better wording, says whether a machine wrote them, and has a button that
// shows the English text in their place. While the box is open the named texts are tinted.
//
// Which texts of which language are such texts in the build changes with the translations, so these
// tests answer the request for the German file with one of their own (translated-cards.ts): German
// as its workbook has it, and one card of each kind laid over it. The tests of the build as it is,
// a test a language, go by what test/languages-today.json says of each language.
//
// The form is on GitHub and no test goes there: the page's `window.open` is the test's own, which
// writes down what it was asked to open (correction-form.ts). One test lets the browser open the
// tab, in a browser of its own where the address is answered by the test.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const FILE = JSON.parse(german().de)
const ENGLISH: { [id: number]: { [text: string]: string } } = Object.fromEntries(
  ['master.json', 'hummingbirds.json', 'bonus.json'].flatMap(file => JSON.parse(readFileSync(join(SITE, 'assets', 'data', file), 'utf8')))
    .map((card: { id: number }) => [card.id, card as unknown as { [text: string]: string }]))
// The ids of the form's fields, from the form itself: a press may fill in those and nothing else.
const FORM_IDS = [...readFileSync(join('.github', 'ISSUE_TEMPLATE', 'translation.yml'), 'utf8').matchAll(/^\s+id: "?([a-z-]+)"?\s*$/gm)]
  .map(found => found[1])

const MACHINE = WORDS['machine translation']
const WIKIDATA = WORDS['the bird\'s usual name in this language, from Wikidata']
const LIST_NAME = WORDS['the bird\'s name in this language, from {name}'].replace('{name}', PUBLISHER)
const PLAYERS = WORDS['translated by players ({name})'].replace('{name}', 'Vogelfreunde Köln')
const BY_MACHINE = WORDS['A machine translated the texts named here, not the publisher. They may be wrong. When in doubt, the English text counts.']
const NOT_PUBLISHER = WORDS['The texts named here are not the publisher\'s. They may be wrong. When in doubt, the English text counts.']
const OTHERS = WORDS['The other texts on this card are from the printed edition.']
const SUGGEST = WORDS['Suggest a better translation']
const SHOW = WORDS['Show the English text']
const HIDE = WORDS['Hide the English text']
const NAME = WORDS['About this translation']
const APPENDIX = WORDS['Appendix entry']
const TINT = 'rgb(255, 241, 184)'

/** A row of the box: the card's text, its label, what it is, and the form's field and present wording. */
interface Row { text: string, label: string, what: string, field: string, current: string }
interface Kind { id: number, english: string, rows: Row[], says: string[], tints: string[] }

const row = (text: string, label: string, what: string, current: string, field = text): Row => ({ text, label, what, field, current })

const KINDS: { [kind: string]: Kind } = {
  'a bird whose name is Wikidata\'s and whose other texts are a machine\'s': {
    id: MACAW, english: 'Blue-and-Yellow Macaw', says: [BY_MACHINE], tints: ['name', 'power', 'flavor'],
    rows: [
      row('Common name', WORDS.Name, WIKIDATA, TEXTS.macaw.name),
      row('Power text', WORDS['Power text'], MACHINE, TEXTS.macaw.power),
      row('Flavor text', WORDS['Flavor text'], MACHINE, TEXTS.macaw.flavor),
    ],
  },
  'a bird that is printed but for its appendix entry, which is a machine\'s': {
    id: CUCKOO, english: 'Common Cuckoo', says: [BY_MACHINE, OTHERS], tints: ['note'],
    rows: [row('Note', APPENDIX, MACHINE, TEXTS.cuckoo.note)],
  },
  'a bird whose flavor text players translated': {
    id: WEAVER, english: 'Baya Weaver', says: [NOT_PUBLISHER, OTHERS], tints: ['flavor'],
    rows: [row('Flavor text', WORDS['Flavor text'], PLAYERS, TEXTS.weaver.flavor)],
  },
  'a bird whose name is a published list\'s, credited to the list\'s publisher': {
    id: FINCH, english: 'Vampire Ground-Finch', says: [NOT_PUBLISHER], tints: ['name'],
    rows: [row('Common name', WORDS.Name, LIST_NAME, TEXTS.finch.name)],
  },
  'a bird none of whose four texts is printed, which is the longest box': {
    id: OWL, english: 'Eurasian Eagle-Owl', says: [BY_MACHINE], tints: ['name', 'power', 'flavor', 'note'],
    rows: [
      row('Common name', WORDS.Name, WIKIDATA, FILE.birds[OWL]['Common name']),
      row('Power text', WORDS['Power text'], MACHINE, FILE.birds[OWL]['Power text']),
      row('Flavor text', WORDS['Flavor text'], PLAYERS, FILE.birds[OWL]['Flavor text']),
      row('Note', APPENDIX, MACHINE, TEXTS.owl.note),
    ],
  },
  'a hummingbird with a name from Wikidata': {
    id: HUMMINGBIRD, english: ENGLISH[HUMMINGBIRD]['Common name'], says: [NOT_PUBLISHER], tints: ['name'],
    rows: [row('Common name', WORDS.Name, WIKIDATA, TEXTS.hummingbird.name)],
  },
  'a bonus card whose condition and explanatory text are a machine\'s': {
    id: BEHAVIORIST, english: 'Behaviorist', says: [BY_MACHINE, OTHERS], tints: ['condition', 'explanation'],
    rows: [
      row('Condition', WORDS.Condition, MACHINE, TEXTS.behaviorist.condition),
      row('Explanatory text', WORDS['Explanatory text'], MACHINE, TEXTS.behaviorist.explanation),
    ],
  },
}
const BIRD = KINDS['a bird whose name is Wikidata\'s and whose other texts are a machine\'s']
const MIXED = KINDS['a bird that is printed but for its appendix entry, which is a machine\'s']
const BONUS = KINDS['a bonus card whose condition and explanatory text are a machine\'s']

const dialog = (page: Page) => page.getByRole('dialog')
const note = (page: Page) => page.locator('.cdk-overlay-container app-translation-note')
const mark = (page: Page) => note(page).locator('button.mark')
const box = (page: Page) => note(page).locator('.box')
const rows = (page: Page) => box(page).locator('.rows li')
const swap = (page: Page) => box(page).locator('button.swap')
const words = async (part: Locator) => (await part.textContent()).replace(/\s+/g, ' ').trim()
/** A text of the card data as a page draws it: its symbols are pictures, and its markup is gone. */
const drawn = (text: string) => text.replace(/\[[^\]]+\]/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

/**
 * The page scrolled until the mark stands near the page's bar, as far as the page goes. Under the
 * mouse alone nothing is moved for the box, and a box that has no room under its mark is not shown:
 * the mark ends what the card says in words, which is some way down the page. The mark keeps 60px
 * free over itself where it is brought into view, so it is put further under the bar than that.
 */
const markUnderTheBar = (page: Page) => mark(page).evaluate(async el => {
  const scroller = el.closest('.card-page')
  scroller.scrollTop += el.getBoundingClientRect().top - scroller.querySelector('app-card-page-bar').getBoundingClientRect().bottom - 96
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
})

const formOf = (kind: Kind, found: Row) => ({
  at: FORM_ADDRESS, template: 'translation.yml', title: `[de] ${kind.english}`,
  language: 'de', card: String(kind.id), field: found.field, current: found.current,
})

/** Opens a card's own view in the made-up German, with the note's words in German or left English, or in a German of the test's own. */
async function open(page: Page, id: number, german_ = true, files = german(german_)) {
  const made = await withLanguages(page, LIST, files)
  await noTabs(page)
  await page.goto(`./card/${id}?lang=de`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(dialog(page)).toBeVisible()
  // A bird's or a hummingbird's page is in the document before it is drawn and marked as held back.
  // A bonus card's page is not held back, and its card has no picture that names it.
  if (!await dialog(page).locator('.card-page .card-content app-bonus-card').count()) await drawsCard(page, id)
  await expect(dialog(page).locator('.card-page.arriving')).toHaveCount(0)
  expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
}

/** Which texts are tinted: every tinted element of the open card by the text it is, or as it stands where it is none. */
const tinted = (page: Page) => page.evaluate(tint => {
  const TEXTS: { [text: string]: string } = {
    name: 'h1.name, .card-content .title > span, .card-content app-bonus-card .title',
    power: '.card-content app-bird-card .power .text > span:last-child, app-card-tiles .power-text > span',
    flavor: '.card-content app-bird-card .footer-flavor .text',
    note: '.note > div',
    condition: '.card-content app-bonus-card .description',
    explanation: '.card-content app-bonus-card .explanation',
    points: '.card-content app-bonus-card .points',
  }
  return Array.from(document.querySelectorAll('.cdk-overlay-container *'))
    .filter(el => getComputedStyle(el).backgroundColor === tint)
    .map(el => Object.keys(TEXTS).find(text => el.matches(TEXTS[text])) ?? el.outerHTML.slice(0, 80))
}, TINT)

/** Where the open box is, whether it is whole, and what of the tinted texts and of the window it lies over. */
const placed = (page: Page) => page.evaluate(tint => {
  const box = document.querySelector('.cdk-overlay-container app-translation-note .box')
  const at = box.getBoundingClientRect()
  const over = Array.from(document.querySelectorAll('.cdk-overlay-container *'))
    .filter(el => getComputedStyle(el).backgroundColor === tint)
    // What is drawn of them: not what a closed fold holds, and not a heading for screen readers
    // alone, which is a pixel in a corner.
    .filter(el => el.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }))
    .map(el => ({ el, box: el.getBoundingClientRect() }))
    .filter(found => found.box.width > 2 && found.box.height > 2)
    .filter(found => found.box.left < at.right && found.box.right > at.left && found.box.top < at.bottom && found.box.bottom > at.top)
    .map(found => found.el.outerHTML.slice(0, 80))
  return {
    inside: at.left >= 0 && at.top >= 0 && at.right <= document.documentElement.clientWidth && at.bottom <= innerHeight,
    whole: box.scrollHeight <= box.clientHeight,
    over,
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }
}, TINT)

test.beforeEach(async ({ context, baseURL }) => {
  // A visitor who has answered the cookie question; the tests of a first visit take the cookie away.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

for (const [name, kind] of Object.entries(KINDS)) {
  test(`${name}: one mark, whose box names each such text, says what it is and fills the form for it`, async ({ page, guard }) => {
    await open(page, kind.id)

    // One mark, closed, named for a screen reader and described by the box's sentences.
    await expect(mark(page)).toHaveCount(1)
    await expect(mark(page)).toHaveAccessibleName(NAME)
    await expect(mark(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(mark(page).locator('mat-icon')).toHaveText('info_outline')
    await expect(box(page)).toBeHidden()
    expect(await tinted(page), 'texts tinted while the box is closed').toEqual([])
    // Nothing of it is in the card's frame.
    await expect(dialog(page).locator('.card-content app-translation-note, .card-content .mark')).toHaveCount(0)

    await page.waitForLoadState('networkidle')
    const asked = guard.requests.length
    await mark(page).click()
    await expect(box(page)).toBeVisible()
    await expect(mark(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(box(page).locator('.title')).toHaveText(NAME)

    // A row for each text that is not printed, in the card's order, and no other.
    await expect(rows(page)).toHaveCount(kind.rows.length)
    expect(await rows(page).evaluateAll(found => found.map(li => (li as HTMLElement).dataset.text))).toEqual(kind.rows.map(found => found.text))
    for (const [at, found] of kind.rows.entries()) {
      expect(await words(rows(page).nth(at).locator('.row'))).toBe(`${found.label}: ${found.what}`)
      await expect(rows(page).nth(at).getByRole('button')).toHaveText(SUGGEST)
    }
    // What they are together, and that the others are printed where the card has others.
    expect(await box(page).locator('.says p').allTextContents()).toEqual(kind.says)
    // In German, so nothing in the box says that it is English.
    await expect(box(page).locator('[lang]')).toHaveCount(0)

    // The named texts are tinted, and no other.
    const marked = await tinted(page)
    expect([...new Set(marked)].sort()).toEqual([...kind.tints].sort())
    // The box is whole, inside the window and over none of the texts it names.
    expect(await placed(page)).toEqual({ inside: true, whole: true, over: [], sideways: 0 })

    // Each row's button asks for the form with that text filled in.
    for (const at of kind.rows.keys()) await rows(page).nth(at).getByRole('button').click()
    const opened = await tabs(page)
    expect(opened.map(tab => form(tab[0]))).toEqual(kind.rows.map(found => formOf(kind, found)))
    expect(opened.every(tab => tab[1] === '_blank' && tab[2] === 'noopener,noreferrer'), 'each in a tab that cannot reach this page').toBe(true)
    for (const tab of opened) {
      const filled = Object.keys(form(tab[0])).filter(part => !['at', 'template', 'title'].includes(part))
      expect(filled.filter(part => !FORM_IDS.includes(part)), 'parameters that are no field of the form').toEqual([])
    }
    // Nothing on the page holds the form's address, and the box holds no link at all. The presses draw
    // nothing that could be waited for, so the page's next pass is: it comes before the second frame,
    // and what it could write is read after it.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await expect(box(page).locator('a, [href]')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.outerHTML.includes('translation.yml'))).toBe(false)
    // The box is still open, and none of this asked a server for anything.
    await expect(box(page)).toBeVisible()
    expect(guard.requests.slice(asked), 'requests made by the note').toEqual([])

    // A press on the mark puts the box away, and the tint with it.
    await mark(page).click()
    await expect(box(page)).toBeHidden()
    // The box is put away inside the press, and the tint is taken off in the page's next pass.
    await expect.poll(() => tinted(page)).toEqual([])
  })
}

test('a bird that is printed throughout has no mark, and neither has a bonus card that is', async ({ page }) => {
  await open(page, OSPREY)
  await expect(dialog(page).locator('h1.name')).toHaveText(FILE.birds[OSPREY]['Common name'])
  await expect(note(page)).toHaveCount(0)
  await expect(page.locator('[data-names]')).toHaveCount(0)

  // Anatomist, as the build's German has it.
  await page.goto('./card/1000?lang=de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(dialog(page)).toHaveAccessibleName(FILE.bonuses[1000]['Bonus card'] ?? FILE.bonuses[1000].Name)
  await expect(note(page)).toHaveCount(0)
})

test('no tile of the list has a mark, also of a card whose page has one', async ({ page }) => {
  const made = await withLanguages(page, LIST, german())
  await page.goto(`./?lang=de&find=${encodeURIComponent(TEXTS.macaw.name)}`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(tiles(page)).toHaveCount(1)
  await expect(birdTile(page, TEXTS.macaw.name)).toBeVisible()
  expect(made.times()).toBe(1)
  await expect(page.locator('app-translation-note')).toHaveCount(0)
  await expect(page.locator('.card-grid .mark, .card-grid [popover]')).toHaveCount(0)
})

// ---- the build as it is ----
//
// Whether a language has texts that a machine translated is said by name in
// test/languages-today.json, a language at a time. A language that has none shows no mark on any
// card and no sentence in its footer; one that has some shows the mark on the page of a card whose
// file names such a text, with a row for each text the file names, and the footer's sentence.
// A test a language: two pages in a language without such texts, two or three in one with them.
for (const { code, english } of LISTED.filter(language => language.code !== 'en')) {
  const file = JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${code}.json`), 'utf8'))
  /** The fields of a card's entry that the file says are not the printed text of the card, where they hold a text. */
  const named = (entry: { [field: string]: unknown, m?: string[], c?: { [field: string]: string } } = {}) =>
    [...(entry.m ?? []), ...Object.keys(entry.c ?? {})].filter(field => String(entry[field] ?? '').trim())

  if (!TODAY[code].machineTexts) {
    test(`the build as it is, ${english} (${code}): no card has a mark and the footer no sentence about translations`, async ({ page }) => {
      await page.goto(`./card/${MACAW}?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      // No mark is true of a page that is not drawn yet: the page first draws the card, and is then shown.
      await drawsCard(page, MACAW)
      await expect(dialog(page).locator('.card-page.arriving')).toHaveCount(0)
      await expect(page.locator('app-translation-note')).toHaveCount(0)
      await expect(page.locator('footer .translated')).toHaveCount(0)
      await page.goto(`./card/${BEHAVIORIST}?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(dialog(page)).toBeVisible()
      await expect(page.locator('app-translation-note')).toHaveCount(0)
    })
    continue
  }

  // The first bird and the first bonus card, by id, that the file names such a text of, and the
  // first bird that it names none of, where there is one.
  const firstOf = (sheet: { [id: string]: { [field: string]: unknown } }, has: boolean, ids: (id: number) => boolean) =>
    Object.keys(sheet).map(Number).filter(ids).sort((a, b) => a - b).find(id => (named(sheet[id]).length > 0) === has)
  const bird = firstOf(file.birds, true, id => id < 1000)
  const bonus = firstOf(file.bonuses, true, () => true)
  const printed = firstOf(file.birds, false, id => id < 1000 && String(file.birds[id]['Common name'] ?? '').trim() !== '')

  test(`the build as it is, ${english} (${code}): a card with a text that is not printed has the mark, with a row for each such text, and the footer its sentence`, async ({ page }) => {
    expect(bird, 'a bird with a text that is not printed').toBeDefined()
    for (const [id, entry] of [[bird, file.birds[bird]], ...(bonus === undefined ? [] : [[bonus, file.bonuses[bonus]]])] as [number, { [field: string]: unknown }][]) {
      await page.goto(`./card/${id}?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(dialog(page)).toBeVisible()
      await expect(dialog(page).locator('.card-page.arriving')).toHaveCount(0)
      await expect(mark(page)).toHaveCount(1)
      await mark(page).click()
      await expect(box(page)).toBeVisible()
      await expect(rows(page), `card ${id}: a row for each text the file names`).toHaveCount(named(entry).length)
      await page.keyboard.press('Escape')
      await expect(box(page)).toBeHidden()
    }
    await expect(page.locator('footer .translated')).toHaveCount(1)
    if (printed !== undefined) {
      await page.goto(`./card/${printed}?lang=${code}`)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      // As above: no mark is true of a page that is not drawn yet.
      await drawsCard(page, printed)
      await expect(dialog(page).locator('.card-page.arriving')).toHaveCount(0)
      await expect(page.locator('app-translation-note'), `card ${printed} is printed throughout`).toHaveCount(0)
    }
  })
}

// ---- the build as it is: the Danish birds that had no Danish name until December 2026 ----
//
// Six Danish birds showed their English names. Each has the name of a published list now: four the
// name Wikidata gives the species, two the name of the Danish list of the world's birds, whose
// publisher the note names in a row of its own. One bird of each kind is opened here, by the roles
// and the names a visitor meets, in the words the build's Danish file has.
{
  const danish = JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', 'da.json'), 'utf8'))
  /** A text of the interface as the build's Danish says it: the Danish words, or the English ones where it has none. */
  const said = (text: string): string => danish.other[text]?.Translated ?? text
  const NAMED: { id: number, from: string, what: () => string }[] = [
    { id: 653, from: 'Wikidata', what: () => said('the bird\'s usual name in this language, from Wikidata') },
    { id: 698, from: PUBLISHER, what: () => said('the bird\'s name in this language, from {name}').replace('{name}', PUBLISHER) },
  ]

  for (const { id, from, what } of NAMED) {
    test(`the build as it is, Danish: card ${id} has its Danish name, and its note says that the name is from ${from}`, async ({ page }) => {
      const name: string = danish.birds[id]['Common name']
      const english = ENGLISH[id]['Common name']
      expect(name && name !== english, 'the bird has a Danish name').toBeTruthy()
      expect(danish.birds[id].c, 'who the file credits the name to').toEqual({ 'Common name': from })

      await noTabs(page)
      await page.goto(`./card/${id}?lang=da`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'da')
      await drawsCard(page, id)
      await expect(dialog(page).locator('.card-page.arriving')).toHaveCount(0)
      // The page is named by the Danish name, which nothing says is English.
      const heading = dialog(page).getByRole('heading', { level: 1 })
      await expect(dialog(page)).toHaveAccessibleName(name)
      await expect(heading).toHaveText(name)
      await expect(heading).not.toHaveAttribute('lang', 'en')
      await expect(dialog(page).locator('.card-content .title > span')).toHaveText(name)

      // The mark, by its name; its box has the name's row first, with where the name is from.
      const about = dialog(page).getByRole('button', { name: said('About this translation'), exact: true })
      await expect(about).toHaveCount(1)
      await about.click()
      await expect(box(page)).toBeVisible()
      await expect(rows(page).first()).toHaveAttribute('data-text', 'Common name')
      expect(await words(rows(page).first().locator('.row'))).toBe(`${said('Name')}: ${what()}`)

      // The row's button asks for the form with the name as the site shows it.
      await rows(page).first().getByRole('button', { name: said('Suggest a better translation'), exact: true }).click()
      expect((await tabs(page)).map(tab => form(tab[0]))).toEqual([{
        at: FORM_ADDRESS, template: 'translation.yml', title: `[da] ${english}`, language: 'da', card: String(id), field: 'Common name', current: name,
      }])

      // The English name is one press away, in place, and the Danish one a press after it.
      await box(page).getByRole('button', { name: said('Show the English text'), exact: true }).click()
      await expect(heading).toHaveText(english)
      await expect(heading).toHaveAttribute('lang', 'en')
      await expect(dialog(page)).toHaveAccessibleName(english)
      await box(page).getByRole('button', { name: said('Hide the English text'), exact: true }).click()
      await expect(heading).toHaveText(name)
      await expect(heading).not.toHaveAttribute('lang', 'en')
      await expect(dialog(page)).toHaveAccessibleName(name)
    })
  }

  test('the build as it is, Danish: a name of each kind that is typed into the search finds its bird', async ({ page }) => {
    await page.goto('./?lang=da')
    await expect(page.locator('html')).toHaveAttribute('lang', 'da')
    for (const { id } of NAMED) {
      const name: string = danish.birds[id]['Common name']
      await searchBox(page).fill(name)
      await expect(tiles(page), name).toHaveCount(1)
      await expect(birdTile(page, name)).toBeVisible()
    }
  })
}

test('the note\'s words are English, and say so, in a language that has none of them', async ({ page }) => {
  await open(page, MIXED.id, false)
  await expect(mark(page)).toHaveAccessibleName('About this translation')
  await mark(page).click()
  await expect(box(page)).toBeVisible()
  expect(await words(rows(page).first().locator('.row'))).toBe('Appendix entry: machine translation')
  for (const part of [box(page).locator('.title'), rows(page).first().locator('.label'), rows(page).first().locator('.what'), box(page).locator('.says .may'),
    box(page).locator('.says .others'), rows(page).first().getByRole('button'), swap(page)]) {
    await expect(part).toHaveAttribute('lang', 'en')
    await expect(part).toHaveAttribute('dir', 'ltr')
  }
  await expect(swap(page)).toHaveText('Show the English text')
})

test.describe('"Show the English text"', () => {
  /** The texts beside and on the card that the test looks at, as they are drawn: their words and what they say of their language. */
  const texts = (page: Page, parts: { [text: string]: string }) => page.evaluate(selectors => Object.fromEntries(
    Object.entries(selectors).map(([text, selector]) => {
      const el = document.querySelector(`.cdk-overlay-container ${selector}`)
      return [text, el ? [el.textContent.replace(/\s+/g, ' ').trim(), el.getAttribute('lang'), el.getAttribute('dir')] : null]
    })), parts)

  test('puts the English appendix entry in the place of a machine\'s, and leaves the printed texts as they are', async ({ page }) => {
    await open(page, MIXED.id)
    const parts = { name: 'h1.name', title: '.card-content .title > span', note: '.note > div',
      flavor: '.card-content app-bird-card .footer-flavor .text' }
    const before = await texts(page, parts)
    expect(before.note).toEqual([drawn(TEXTS.cuckoo.note), null, null])
    expect(before.name).toEqual([FILE.birds[CUCKOO]['Common name'], null, null])

    await mark(page).click()
    await expect(swap(page)).toHaveText(SHOW)
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'false')
    await swap(page).click()

    // The English text, marked as English; the texts of the printed edition are what they were.
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(swap(page)).toHaveText(HIDE)
    const shown = await texts(page, parts)
    expect(shown.note).toEqual([drawn(ENGLISH[CUCKOO].Note), 'en', 'ltr'])
    expect({ ...shown, note: null }).toEqual({ ...before, note: null })
    // The box stays, with the same row, the tint on the same text, and still over none of it.
    await expect(box(page)).toBeVisible()
    expect(await words(rows(page).first().locator('.row'))).toBe(`${APPENDIX}: ${MACHINE}`)
    expect([...new Set(await tinted(page))]).toEqual(['note'])
    expect((await placed(page)).over).toEqual([])
    expect((await placed(page)).inside).toBe(true)
    // The form is still about the language's wording.
    await rows(page).first().getByRole('button').click()
    expect(form((await tabs(page))[0][0])).toEqual(formOf(MIXED, MIXED.rows[0]))

    // And back.
    await swap(page).click()
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await texts(page, parts)).toEqual(before)
  })

  test('puts English in the place of a bird\'s name, power and flavor text, on the card and beside it', async ({ page }) => {
    await open(page, BIRD.id)
    const parts = { name: 'h1.name', title: '.card-content .title > span', flavor: '.card-content app-bird-card .footer-flavor .text',
      power: '.card-content app-bird-card .power .text > span:last-child' }
    const before = await texts(page, parts)
    expect(before.name).toEqual([TEXTS.macaw.name, null, null])
    expect(before.flavor[0]).toBe(TEXTS.macaw.flavor)

    await mark(page).click()
    await swap(page).click()
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
    const shown = await texts(page, parts)
    expect(shown.name).toEqual([ENGLISH[MACAW]['Common name'], 'en', 'ltr'])
    expect(shown.title[0]).toBe(ENGLISH[MACAW]['Common name'])
    expect(shown.flavor[0]).toBe(drawn(ENGLISH[MACAW]['Flavor text']))
    expect(shown.power[0]).toBe(drawn(ENGLISH[MACAW]['Power text']))
    // The page is the same page: the box is open and the dialog still named, now in English.
    await expect(box(page)).toBeVisible()
    await expect(dialog(page)).toHaveAccessibleName(ENGLISH[MACAW]['Common name'])

    // The next card begins in the language again.
    await page.goBack()
    await page.goto(`./card/${MIXED.id}?lang=de`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(dialog(page).locator('.note > div')).toHaveText(drawn(TEXTS.cuckoo.note))
  })

  test('puts the English name in the place of a name from a published list, and the list\'s name back', async ({ page }) => {
    await open(page, FINCH)
    const heading = dialog(page).getByRole('heading', { level: 1 })
    const title = dialog(page).locator('.card-content .title > span')
    await expect(heading).toHaveText(TEXTS.finch.name)
    await expect(title).toHaveText(TEXTS.finch.name)
    expect(await heading.getAttribute('lang'), 'the list\'s name is no English').toBeNull()

    await mark(page).click()
    await swap(page).click()
    // The English name, marked as English, in the page's heading and on the card; the box stays open.
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(swap(page)).toHaveText(HIDE)
    await expect(heading).toHaveText(ENGLISH[FINCH]['Common name'])
    await expect(heading).toHaveAttribute('lang', 'en')
    await expect(title).toHaveText(ENGLISH[FINCH]['Common name'])
    await expect(dialog(page)).toHaveAccessibleName(ENGLISH[FINCH]['Common name'])
    await expect(box(page)).toBeVisible()
    // The row still names the text and where it is from.
    expect(await words(rows(page).first().locator('.row'))).toBe(`${WORDS.Name}: ${LIST_NAME}`)

    // And back: the list's name, with nothing that says English.
    await swap(page).click()
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(swap(page)).toHaveText(SHOW)
    await expect(heading).toHaveText(TEXTS.finch.name)
    await expect(heading).not.toHaveAttribute('lang', 'en')
    await expect(title).toHaveText(TEXTS.finch.name)
    await expect(dialog(page)).toHaveAccessibleName(TEXTS.finch.name)
  })

  test('puts English in the place of a bonus card\'s condition and explanatory text, and leaves its name', async ({ page }) => {
    await open(page, BONUS.id)
    const parts = { title: '.card-content app-bonus-card .title', condition: '.card-content app-bonus-card .description',
      explanation: '.card-content app-bonus-card .explanation' }
    const before = await texts(page, parts)
    expect(before.condition[0]).toBe(drawn(TEXTS.behaviorist.condition))

    await mark(page).click()
    await swap(page).click()
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
    const shown = await texts(page, parts)
    expect(shown.condition[0]).toBe(drawn(ENGLISH[BEHAVIORIST].Condition))
    expect(shown.explanation[0]).toBe(drawn(ENGLISH[BEHAVIORIST]['Explanatory text']))
    expect(shown.title).toEqual(before.title)
    expect([...new Set(await tinted(page))].sort()).toEqual(['condition', 'explanation'])

    await swap(page).click()
    await expect.poll(() => texts(page, parts)).toEqual(before)
  })
})

// The mock-up's walk with the keyboard and the mouse, on a bird's page and in a bonus card's dialog.
for (const [place, kind] of Object.entries({ 'a bird\'s page': BIRD, 'a bonus card\'s dialog': BONUS })) {
  test(`${place}: the keyboard opens the note, reaches its buttons, and Escape closes it and not the card`, async ({ page, guard }) => {
    await open(page, kind.id)
    await page.waitForLoadState('networkidle')
    const asked = guard.requests.length
    await expect(box(page)).toBeHidden()

    // The focus comes to the mark by Tab, and the box opens.
    await mark(page).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(box(page)).toBeHidden()
    await page.keyboard.press('Tab')
    await expect(mark(page)).toBeFocused()
    await expect(box(page)).toBeVisible()
    expect((await placed(page)).inside).toBe(true)

    // Escape closes the box, keeps the focus on the mark and leaves the card open.
    await page.keyboard.press('Escape')
    await expect(box(page)).toBeHidden()
    await expect(mark(page)).toBeFocused()
    await expect(dialog(page)).toBeVisible()

    // Enter opens it again; Tab goes to the first row's button, which opens the form for that text.
    await page.keyboard.press('Enter')
    await expect(box(page)).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(rows(page).first().getByRole('button')).toBeFocused()
    await page.keyboard.press('Enter')
    expect((await tabs(page)).map(tab => form(tab[0]))).toEqual([formOf(kind, kind.rows[0])])
    await expect(box(page)).toBeVisible()

    // Tab past the other rows' buttons reaches "Show the English text", which works from the keyboard and keeps the focus.
    for (let at = 1; at < kind.rows.length; at++) await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(swap(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(swap(page)).toBeFocused()
    await expect(box(page)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(swap(page)).toBeFocused()

    // The box closes when the focus leaves the note, and the card stays.
    await page.keyboard.press('Tab')
    await expect(swap(page)).not.toBeFocused()
    await expect(box(page)).toBeHidden()
    await expect(dialog(page)).toBeVisible()
    expect(guard.requests.slice(asked), 'requests made by the note').toEqual([])
  })

  test(`${place}: the mouse over the mark shows the note, which stays while the mouse is in it and goes after`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a finger does not hover; the next test is its')
    await open(page, kind.id)
    await markUnderTheBar(page)
    const before = await dialog(page).locator('.card-content').boundingBox()

    await mark(page).hover()
    await expect(box(page)).toBeVisible()
    // Under the mouse nothing on the page moves: the box is drawn over it.
    expect(await dialog(page).locator('.card-content').boundingBox()).toEqual(before)
    // From the mark into the box, as a hand moves it, and a wait longer than the box waits for the mouse.
    const to = await box(page).locator('.says').boundingBox()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
    await page.waitForTimeout(600)
    await expect(box(page)).toBeVisible()
    // Away from both.
    await page.mouse.move(8, 300, { steps: 6 })
    await expect(box(page)).toBeHidden()
    await expect(dialog(page)).toBeVisible()
  })

  test(`${place}: a tap on the mark opens the note, a tap elsewhere or a second tap closes it, and the mark is a finger's size`,
    async ({ page, hasTouch }) => {
      test.skip(!hasTouch, 'the mouse has the test before this one')
      await open(page, kind.id)
      await mark(page).scrollIntoViewIfNeeded()
      await expect(box(page)).toBeHidden()

      // A button of 28px with 44px around it that take the press.
      const size = await mark(page).evaluate(el => {
        const at = el.getBoundingClientRect()
        const reach = (dx: number, dy: number) => el.contains(document.elementFromPoint(at.left + at.width / 2 + dx, at.top + at.height / 2 + dy))
        return { wide: at.width, tall: at.height, area: [reach(-21, 0), reach(21, 0), reach(0, -21), reach(0, 21)], past: reach(-24, 0) }
      })
      expect(size).toEqual({ wide: 28, tall: 28, area: [true, true, true, true], past: false })

      await mark(page).tap()
      await expect(box(page)).toBeVisible()
      expect(await placed(page)).toEqual({ inside: true, whole: true, over: [], sideways: 0 })
      // A tap on the box's own words leaves it open.
      await box(page).locator('.says').tap()
      await expect(box(page)).toBeVisible()
      // A tap elsewhere on the card's view closes it, and the card stays.
      await dialog(page).locator('.card-content').tap({ position: { x: 20, y: 20 } })
      await expect(box(page)).toBeHidden()
      await expect(dialog(page)).toBeVisible()
      // A tap opens it, and the next tap closes it.
      await mark(page).tap()
      await expect(box(page)).toBeVisible()
      await mark(page).tap()
      await expect(box(page)).toBeHidden()
    })
}

// On a first visit every control the note adds takes its own press at its middle: at the two
// usual sizes here, and at 1000px wide below.
const FIRST_VISIT = { 'a bird\'s page': KINDS['a bird none of whose four texts is printed, which is the longest box'], 'a bonus card\'s dialog': BONUS }

async function pressesOnAFirstVisit(page: Page, kind: Kind) {
  await page.context().clearCookies()
  await open(page, kind.id)
  await mark(page).scrollIntoViewIfNeeded()
  expect(await takesPress(mark(page)), 'the mark takes a press at its middle').toBe(true)
  await mark(page).click()
  await expect(box(page)).toBeVisible()
  expect(await placed(page)).toEqual({ inside: true, whole: true, over: [], sideways: 0 })
  for (const control of [...await box(page).getByRole('button').all()]) {
    expect(await takesPress(control), `"${await words(control)}" takes a press at its middle`).toBe(true)
  }
  expect(await box(page).getByRole('button').count()).toBe(kind.rows.length + 1)
  // No cookie was written.
  expect(await page.context().cookies()).toEqual([])
}

for (const [place, kind] of Object.entries(FIRST_VISIT)) {
  test(`${place}: on a first visit the mark and every button of its box take a press at their middle`, async ({ page }) => {
    await pressesOnAFirstVisit(page, kind)
  })
}

test.describe('at 1000px wide', () => {
  test.use({ viewport: { width: 1000, height: 800 } })
  for (const [place, kind] of Object.entries(FIRST_VISIT)) {
    test(`${place}: on a first visit the mark and every button of its box take a press at their middle`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'a window of this width is a desktop\'s')
      await pressesOnAFirstVisit(page, kind)
    })
  }
})

// From 860px the card stands beside what it says, and up to 877px the column beside the card is
// narrower than the box. The box keeps to that column: it lies over none of the drawn card, whose
// texts it names.
const overTheCard = (page: Page) => page.evaluate(() => {
  const box = document.querySelector('.cdk-overlay-container app-translation-note .box').getBoundingClientRect()
  const card = document.querySelector('.cdk-overlay-container .card-wrapper .card-content').getBoundingClientRect()
  const wide = Math.min(box.right, card.right) - Math.max(box.left, card.left)
  const tall = Math.min(box.bottom, card.bottom) - Math.max(box.top, card.top)
  return wide > 0 && tall > 0 ? Math.round(wide * 10) / 10 : 0
})
const BESIDE_THE_CARD = [
  'a bird whose name is Wikidata\'s and whose other texts are a machine\'s',
  'a bird none of whose four texts is printed, which is the longest box',
  'a hummingbird with a name from Wikidata',
]

for (const [width, height] of [[860, 800], [864, 1024], [870, 800], [877, 800]]) {
  test.describe(`at ${width}x${height}, where the column beside the card is narrower than the box`, () => {
    test.use({ viewport: { width, height } })
    for (const name of BESIDE_THE_CARD) {
      test(`${name}: the open box lies over none of the drawn card, and its buttons take a press`, async ({ page, isMobile }) => {
        test.skip(isMobile, 'a window of this width is a desktop\'s')
        const kind = KINDS[name]
        await open(page, kind.id)
        await mark(page).click()
        await expect(box(page)).toBeVisible()
        expect(await overTheCard(page), 'pixels of the drawn card\'s width under the box').toBe(0)
        expect(await placed(page)).toEqual({ inside: true, whole: true, over: [], sideways: 0 })
        for (const control of await box(page).getByRole('button').all()) {
          expect(await takesPress(control), `"${await words(control)}" takes a press at its middle`).toBe(true)
        }
      })
    }
  })
}

// The plate of a bird's page stands in the page's second container, under everything the card
// says, and nothing of the page stands beside the column of the card's texts but the card. So in a
// window too low for the box under its mark the box has no room beside the mark to go to, where it
// once lay over a plate's column: it hangs under its mark, and for a press or the keyboard the page
// is moved up by what the box lacks. Under the mouse alone nothing is moved.
const scrolled = (page: Page) => page.locator('.cdk-overlay-container .card-page').evaluate(el => el.scrollTop)
/** How much of the plate's frame and of its credit is under the open box, where the page has a plate. */
const overThePlate = (page: Page) => page.evaluate(() => {
  const box = document.querySelector('.cdk-overlay-container app-translation-note .box').getBoundingClientRect()
  const under = (part: Element | null) => {
    if (!part) return 'none'
    const at = part.getBoundingClientRect()
    const wide = Math.min(box.right, at.right) - Math.max(box.left, at.left)
    const tall = Math.min(box.bottom, at.bottom) - Math.max(box.top, at.top)
    return wide > 0 && tall > 0 ? `${Math.round(wide)}x${Math.round(tall)}` : 'none'
  }
  const plate = document.querySelector('.cdk-overlay-container app-page-plate')
  return { frame: under(plate?.querySelector('.frame') ?? null), credit: under(plate?.querySelector('figcaption') ?? null) }
})

for (const [width, height] of [[1536, 730], [1920, 880]]) {
  test.describe(`at ${width}x${height}, where the window is too low for the box under its mark`, () => {
    test.use({ viewport: { width, height } })
    for (const how of ['a press', 'the keyboard', 'the mouse alone']) {
      test(`the bird with four such texts, its box opened by ${how}: the box hangs under its mark, over none of the plate`, async ({
        page, isMobile,
      }) => {
        test.skip(isMobile, 'a window of this width is a desktop\'s')
        await open(page, KINDS['a bird none of whose four texts is printed, which is the longest box'].id)
        // The plate with its credit, which arrives after the page is drawn.
        await expect(dialog(page).locator('app-page-plate figcaption a').first()).toBeAttached()
        // The mark at the window's foot, with less than the box's room under it.
        await mark(page).evaluate(async el => {
          const scroller = el.closest('.card-page')
          scroller.scrollTop += el.getBoundingClientRect().bottom - (innerHeight - 160)
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        })
        const before = await scrolled(page)
        if (how === 'a press') {
          await mark(page).click()
        } else if (how === 'the mouse alone') {
          await mark(page).hover()
        } else {
          for (let tab = 0; tab < 40 && !(await mark(page).evaluate(el => el === document.activeElement)); tab++) await page.keyboard.press('Tab')
          await expect(mark(page)).toBeFocused()
        }
        await expect(box(page)).toBeVisible()
        expect(await overThePlate(page)).toEqual({ frame: 'none', credit: 'none' })
        // Under its mark, in the column of the card's texts.
        const at = await box(page).boundingBox()
        const from = await mark(page).boundingBox()
        expect(at.y, 'the box begins under its mark').toBeGreaterThanOrEqual(from.y + from.height - 4)
        expect(await overTheCard(page), 'pixels of the drawn card\'s width under the box').toBe(0)
        if (how === 'the mouse alone') {
          // Under the mouse alone nothing is moved: the box is cut to the room the window has under the mark.
          expect(await scrolled(page)).toBe(before)
          expect((await placed(page)).inside).toBe(true)
        } else {
          expect(await placed(page)).toEqual({ inside: true, whole: true, over: [], sideways: 0 })
          if (how === 'a press') expect(await scrolled(page), 'the page was moved up for the box').toBeGreaterThan(before)
          for (const control of await box(page).getByRole('button').all()) {
            expect(await takesPress(control), `"${await words(control)}" takes a press at its middle`).toBe(true)
          }
        }
      })
    }
  })
}

// A bonus card's page is laid out as a bird's: the rulings follow what holds the card's texts, in
// the same column, and nothing stands beside it. In a window too low for the box under its mark the
// box hangs under its mark there too, and a press moves the page up by what the box lacks.
test.describe('at 1536x730, on a bonus card\'s page', () => {
  test.use({ viewport: { width: 1536, height: 730 } })
  test('the open box hangs under its mark, whole inside the window, and over none of the card', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window of this width is a desktop\'s')
    await open(page, BONUS.id)
    await mark(page).scrollIntoViewIfNeeded()
    await mark(page).click()
    await expect(box(page)).toBeVisible()
    const at = await box(page).boundingBox()
    const from = await mark(page).boundingBox()
    expect(at.y, 'the box begins under its mark').toBeGreaterThanOrEqual(from.y + from.height - 4)
    expect(Math.abs(at.x + at.width - (from.x + from.width)), 'pixels between the box\'s far edge and its mark\'s').toBeLessThanOrEqual(8)
    expect(await overTheCard(page), 'pixels of the drawn card\'s width under the box').toBe(0)
    expect(await placed(page)).toEqual({ inside: true, whole: true, over: [], sideways: 0 })
    for (const control of await box(page).getByRole('button').all()) {
      expect(await takesPress(control), `"${await words(control)}" takes a press at its middle`).toBe(true)
    }
  })
})

// On a hummingbird's page the mark ends the lines beside the card, and the keyboard comes to it from
// the links under the card, further down: in a window that is wide and low the page has scrolled for
// those, and the browser brings the mark back into view. How it does that goes by what the scroll
// for the links has left of the mark. A mark that is wholly out of what scrolls is put in the
// window's middle. A mark of which something is still inside is brought in by the nearer edge, and
// the browser stops as soon as the mark is inside what scrolls, whose top is under the page's bar;
// a mark that the bar hides has no box. So the mark keeps the bar's room free over itself, and is in
// sight under the bar and shows its box either way.
//
// Which of the two a page gives goes by how tall it is. A page that ends soon after the links cannot
// scroll far, and the mark is left half under the bar. A page that goes on with the part about the
// bird is tall enough for the links to be put in the window's middle, and the mark is then out of
// sight. Which cards have that part changes with every batch of it, so neither test goes by what a
// named card's page holds. The first holds the stand-in's hummingbird to the outcome, whatever the
// browser does on its page. The second has the mark half under the bar when the keyboard comes to
// it: on a hummingbird's page that ends before the part, while the build has one, where the browser
// leaves it so by itself, and wherever it does not, the test moves the page there.
const data = (...file: string[]) => JSON.parse(readFileSync(join(SITE, 'assets', 'data', ...file), 'utf8'))
/** The cards whose page goes on with the part about the bird, by scientific name, as the build's list has them. */
const PART: { [scientific: string]: string } = data('bird-side', 'index.json').birds
/** The hummingbirds of the build whose page ends before that part, by id. */
const ENDS_SOON = (data('hummingbirds.json') as { id: number, 'Scientific name': string }[])
  .filter(card => !(card['Scientific name'] in PART)).map(card => card.id).sort((a, b) => a - b)
/** What of the mark's height stands above the foot of the page's bar, in pixels, and whether any of the mark is inside what scrolls. */
const atTheBar = (page: Page) => mark(page).evaluate(el => {
  const scroller = el.closest('.card-page')
  const bar = scroller.querySelector('app-card-page-bar').getBoundingClientRect().bottom
  const at = el.getBoundingClientRect()
  return { underTheBar: Math.max(0, Math.round(bar - at.top)), inside: at.bottom > scroller.getBoundingClientRect().top }
})

test.describe('at 1536x730, with the keyboard', () => {
  test.use({ viewport: { width: 1536, height: 730 } })
  test('a hummingbird\'s page: Tab comes to the mark in sight under the page\'s bar, and its box opens', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a window of this width is a desktop\'s')
    await open(page, HUMMINGBIRD)
    for (let tab = 0; tab < 20 && !(await mark(page).evaluate(el => el === document.activeElement)); tab++) await page.keyboard.press('Tab')
    await expect(mark(page)).toBeFocused()
    // Wherever the browser has put the page for it, the mark is whole under the bar's foot, in the window.
    expect((await atTheBar(page)).underTheBar, 'pixels of the mark above the bar\'s foot').toBe(0)
    await expect(mark(page)).toBeInViewport({ ratio: 1 })
    await expect(box(page)).toBeVisible()
    expect((await placed(page)).inside).toBe(true)
  })

  test('a hummingbird\'s page with the mark half under its bar: Tab brings the mark under the bar\'s foot, and its box opens', async ({
    page, isMobile,
  }) => {
    test.skip(isMobile, 'a window of this width is a desktop\'s')
    // A hummingbird whose page ends before the part about the bird, with a name from Wikidata as the stand-in's own has.
    const id = ENDS_SOON[0] ?? HUMMINGBIRD
    const made = change()
    await open(page, id, true, { de: languageFile('de', { ...made, birds: { ...made.birds, [id]: made.birds[HUMMINGBIRD] } }) })
    // The keyboard to the last link under the card, for which the page scrolls.
    const last = dialog(page).locator('app-species-links a').last()
    for (let tab = 0; tab < 20 && !(await last.evaluate(el => el === document.activeElement)); tab++) await page.keyboard.press('Tab')
    await expect(last).toBeFocused()
    // Where that scroll has left the mark half under the bar, the page is as the browser left it. Where it has
    // not, the page is moved there as a wheel moves it, with room lent at its end, as a longer page has.
    const half = async () => { const at = await atTheBar(page); return at.underTheBar > 0 && at.inside }
    if (!(await half())) {
      await mark(page).evaluate(el => {
        const scroller = el.closest('.card-page')
        const more = document.createElement('div')
        more.style.cssText = 'flex: none; height: 100vh; pointer-events: none'
        scroller.appendChild(more)
        const at = el.getBoundingClientRect()
        scroller.scrollTop += at.top - (scroller.querySelector('app-card-page-bar').getBoundingClientRect().bottom - at.height / 2)
      })
    }
    expect(await half(), 'the mark is half under the bar when the keyboard comes to it').toBe(true)
    await page.keyboard.press('Tab')
    await expect(mark(page)).toBeFocused()
    expect((await atTheBar(page)).underTheBar, 'pixels of the mark above the bar\'s foot').toBe(0)
    await expect(mark(page)).toBeInViewport({ ratio: 1 })
    await expect(box(page)).toBeVisible()
    expect((await placed(page)).inside).toBe(true)
  })
})

// A card's page has a bar that stays at its top, with "Back", which leaves the card, and the box is
// drawn over everything. An open box goes with its mark while the page is scrolled, never over the
// bar, and closes when its mark goes under the bar. "Back" then leaves the card.
for (const name of ['a bird whose name is Wikidata\'s and whose other texts are a machine\'s', 'a hummingbird with a name from Wikidata']) {
  test(`${name}: the open box closes when the page is scrolled until its mark is under the page's bar, and "Back" leaves the card`, async ({
    page, isMobile,
  }) => {
    await open(page, KINDS[name].id)
    // A window's height more at the page's end, as a longer card's page has: the mark can then be scrolled under the bar.
    await page.locator('.card-page').evaluate(el => {
      const more = document.createElement('div')
      more.style.cssText = 'flex: none; height: 100vh; pointer-events: none'
      el.appendChild(more)
    })
    await mark(page).scrollIntoViewIfNeeded()
    if (isMobile) await mark(page).tap()
    else await mark(page).click()
    await expect(box(page)).toBeVisible()
    let gone = false
    for (let step = 0; step < 80 && !gone; step++) {
      // The page a little further, and the frame in which the box follows.
      const at = await mark(page).evaluate(async el => {
        const scroller = el.closest('.card-page')
        scroller.scrollTop += 12
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const bar = scroller.querySelector('app-card-page-bar').getBoundingClientRect()
        const back = scroller.querySelector('app-card-page-bar button.back')
        const middle = back.getBoundingClientRect()
        const box = el.closest('app-translation-note').querySelector('.box')
        const open = box.matches(':popover-open')
        return {
          // By how much the mark's foot is above the bar's.
          under: Math.round(bar.bottom - el.getBoundingClientRect().bottom),
          open,
          overTheBar: open ? Math.max(0, Math.round(bar.bottom - box.getBoundingClientRect().top)) : 0,
          backFree: back.contains(document.elementFromPoint(middle.left + middle.width / 2, middle.top + middle.height / 2)),
        }
      })
      expect({ overTheBar: at.overTheBar, backFree: at.backFree }, `after ${step + 1} steps`).toEqual({ overTheBar: 0, backFree: true })
      if (at.under > 0) expect(at.open, 'the box of a mark that has gone under the bar').toBe(false)
      if (at.under < -44) expect(at.open, 'the box of a mark that is whole under the bar\'s foot').toBe(true)
      gone = at.under > 20
    }
    expect(gone, 'the mark went under the bar').toBe(true)
    await expect(box(page)).toBeHidden()
    await expect(mark(page)).toHaveAttribute('aria-expanded', 'false')
    const back = await page.locator('app-card-page-bar button.back').boundingBox()
    if (isMobile) await page.touchscreen.tap(back.x + back.width / 2, back.y + back.height / 2)
    else await page.mouse.click(back.x + back.width / 2, back.y + back.height / 2)
    await expect(page).not.toHaveURL(/\/card\//)
    await expect(page.locator('.card-page')).toHaveCount(0)
  })
}

test.describe('the footer', () => {
  const sentence = (page: Page) => page.locator('footer .translated')

  test('says where the texts come from in a language that has a machine\'s text, with a button to the form for the language', async ({ page }) => {
    const made = await withLanguages(page, LIST, german())
    await noTabs(page)
    await page.goto(`./?lang=de&find=${encodeURIComponent(TEXTS.macaw.name)}`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(tiles(page)).toHaveCount(1)
    expect(made.times()).toBe(1)

    const [before, after] = WORDS['Card names and texts come from the printed edition where one exists. Everything else is machine translation. '
      + 'Open a card: its {mark} says which texts.'].split('{mark}')
    await expect(sentence(page)).toBeVisible()
    expect(await words(sentence(page).locator('span').first())).toBe(`${before.trim()} info_outline ${after.trim()}`.replace(' :', ':'))
    // The mark in the sentence is the picture of the card's mark, named as that is, and no control.
    await expect(sentence(page).getByRole('img')).toHaveAccessibleName(NAME)
    await expect(sentence(page).locator('a, [href]')).toHaveCount(0)
    await expect(sentence(page).getByRole('button')).toHaveText(SUGGEST)

    await sentence(page).getByRole('button').scrollIntoViewIfNeeded()
    expect(await takesPress(sentence(page).getByRole('button'))).toBe(true)
    await sentence(page).getByRole('button').click()
    // The language alone: no card and no text.
    expect((await tabs(page)).map(tab => form(tab[0]))).toEqual([
      { at: FORM_ADDRESS, template: 'translation.yml', title: '[de]', language: 'de' }])
  })

  test('says nothing of translations in English', async ({ page }) => {
    await withLanguages(page, LIST, german())
    await page.goto('./?find=osprey')
    await expect(tiles(page)).toHaveCount(1)
    await expect(sentence(page)).toHaveCount(0)
  })

  test('takes a press on its button on a first visit', async ({ page, context }) => {
    await context.clearCookies()
    await withLanguages(page, LIST, german())
    await noTabs(page)
    await page.goto(`./?lang=de&find=${encodeURIComponent(TEXTS.macaw.name)}`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(tiles(page)).toHaveCount(1)
    await sentence(page).getByRole('button').scrollIntoViewIfNeeded()
    expect(await takesPress(sentence(page).getByRole('button'))).toBe(true)
    await sentence(page).getByRole('button').click()
    expect((await tabs(page)).length).toBe(1)
    await expect(searchBox(page)).toBeVisible()
  })
})

// The one test that lets the browser open the tab: in a browser of its own, where GitHub's address
// is answered by the test and every other request that leaves the site is refused.
test('a press on a row\'s button opens the form in a tab of its own, which cannot reach the page', async ({ browser, baseURL }) => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  const context = await browser.newContext({ viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block', baseURL })
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  const left: string[] = []
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => {
    left.push(route.request().url())
    return route.request().url().startsWith(`${FORM_ADDRESS}?`)
      ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>A stand-in for the form</title>' })
      : route.abort('blockedbyclient')
  })
  await withLanguages(context, LIST, german())
  const page = await context.newPage()
  await page.goto(`./card/${MIXED.id}?lang=de`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await mark(page).click()
  await expect(box(page)).toBeVisible()
  expect(left, 'requests to another host before the button was pressed').toEqual([])

  const [tab] = await Promise.all([context.waitForEvent('page'), rows(page).first().getByRole('button').click()])
  await tab.waitForLoadState()
  expect(form(tab.url())).toEqual(formOf(MIXED, MIXED.rows[0]))
  expect(await tab.evaluate(() => window.opener)).toBeNull()
  await tab.close()
  // One request, to the form, and the site's own page where it was.
  expect(left.length).toBe(1)
  await expect(page).toHaveURL(url => url.pathname === `/wingsearch/card/${MIXED.id}`)
  await expect(box(page)).toBeVisible()
  await context.close()
})
