import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { BrowserContext } from '@playwright/test'
import { DAILY_TITLE, SHELL_WORDS } from '../src/app/daily/daily-route'
import { WORDS } from '../src/app/daily/daily-words'
import { leave, visitor } from './analytics-stand-in'
import { TODAY, ZONE, answerOf, birdNamed, guessBox, helpSheet, openDaily, reveal, rows, stored, wrongGuesses } from './daily'
import { test, expect } from './fixtures'
import { fromOwnServer } from './own-server'
import { workbookOnly } from './workbook-only'

// Birdle in another language. Its sentences are rows of the translation sheets that no language
// has yet, so in German they are shown in English, and each says so of itself (`lang="en"
// dir="ltr"`) as English does everywhere else on the site; a bird's German name does not. And the
// translation tells nobody which bird it is: not the request for the language file, not the
// address, not the title, not an event. The tab's title is the puzzle's name and the site's with
// words between them, and those words are a row as well.

test.use(ZONE)

type Sheet = { [text: string]: { Translated?: string } }
// German as its workbook has it: the tests below are about a language that names some birds and
// not others and has a few of the puzzle's sentences, whatever else the German file holds today.
const german: { birds: { [id: string]: { [field: string]: string } }, other: Sheet } =
  workbookOnly(JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'i18n', 'de.json'), 'utf8')))
const inGerman = (bird: { id: number }, field = 'Common name') => german.birds[bird.id]?.[field]

const ANSWER = answerOf()
/** Two birds to guess wrong with: one the German file names, one it does not, so the board lists it by its English name. */
const NAMED = wrongGuesses(8).map(birdNamed).find(bird => inGerman(bird))
const UNNAMED = wrongGuesses(8).map(birdNamed).find(bird => !inGerman(bird))
const THIRD = wrongGuesses(8).map(birdNamed).find(bird => bird !== NAMED && bird !== UNNAMED)

const ENGLISH = '[lang="en"][dir="ltr"]'
/** The words of the tab's title between the puzzle's name and the site's. */
const TITLE_WORDS = SHELL_WORDS.title

/** Every sentence of the puzzle: the strings of its two tables. */
const strings = (table: object): string[] => Object.values(table).flatMap(value => typeof value === 'string' ? [value] : strings(value))
const SENTENCES = [...strings(SHELL_WORDS), ...strings(WORDS)]

/**
 * German as the puzzle has it today: the build's own German file with no sentence of the puzzle
 * translated, and then with `rows` filled in as a translator would. The file is answered here so
 * that these tests stay what they are on the day a translation of the puzzle arrives.
 */
const germanWith = (context: BrowserContext, rows: { [text: string]: string } = {}) =>
  context.route('**/assets/data/i18n/de.json', async route => {
    const response = await fromOwnServer(route)
    if (!response) return
    const file = workbookOnly(await response.json())
    // With them the name of the cross of a card's page, which a guessed bird's card has in its bar.
    for (const text of [...SENTENCES, 'Close']) file.other[text] = { Translated: null }
    for (const [text, Translated] of Object.entries(rows)) file.other[text] = { Translated }
    await route.fulfill({ response, json: file })
  })
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The site in German, for a visitor who has answered the cookie question (the language cookie is read only then). */
const inGermanFor = (page: Page, baseURL: string) =>
  page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'de', url: baseURL }])

/** Guesses a bird by the name the list shows first for it, which is its name in the site's language where it has one. */
async function guessAs(page: Page, name: string) {
  const before = await rows(page).count()
  await guessBox(page).fill(name)
  await page.locator('#daily-options li[role=option]')
    .filter({ has: page.locator('.option-name', { hasText: new RegExp(`^\\s*${escaped(name)}\\s*$`) }) }).click()
  await expect(rows(page)).toHaveCount(before + 1)
}

/**
 * The words of the puzzle's page that nothing says are English: every run of text with a letter
 * in it that stands in no element marked `lang`, so that it is read as the page's language. The
 * line told to a screen reader is left out: it is one sentence with a bird's name in it, and is
 * looked at by itself. So is the card in the reveal, which is the list's own card and says of its
 * texts what a card of the list says.
 */
const unmarked = (page: Page) => page.evaluate(() => {
  const found = new Set<string>()
  const walker = document.createTreeWalker(document.querySelector('app-daily-page'), NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim().replace(/\s+/g, ' ')
    const element = walker.currentNode.parentElement
    if (/\p{L}/u.test(text) && !element.closest('app-daily-page [lang], .said, app-daily-reveal .card')) found.add(text)
  }
  return [...found].sort()
})

/** A browser that will not copy: the page then shows the text to be copied by hand. */
const refuseToCopy = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refused')) } })
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
})

const marked = 'in German the puzzle says which of its words are English: on the board, in "How to play", in the results and where the bird is shown'
test(marked, async ({ page, context, baseURL }) => {
  await germanWith(context)
  await inGermanFor(page, baseURL)
  await refuseToCopy(page)
  await openDaily(page, undefined, { keepHelp: true })
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  // The words of the tab's title are a row too; without a German text for them the title is the English one.
  await expect(page).toHaveTitle(DAILY_TITLE)
  // Every sentence of the puzzle is a row of the German file, and the tables are read whole.
  expect(SENTENCES.length).toBeGreaterThan(100)
  expect(SENTENCES.filter(text => !(text in german.other)), 'sentences without a row').toEqual([])

  // "How to play": the heading, every paragraph, the key to the marks and the button.
  await expect(helpSheet(page).locator('h2')).toHaveText('How to play Birdle')
  for (const part of ['h2', 'p', 'app-daily-legend li', 'button']) {
    const parts = helpSheet(page).locator(part)
    expect(await parts.count(), `"How to play": ${part}`).toBeGreaterThan(0)
    await expect(helpSheet(page).locator(`${part}:not(${ENGLISH})`), `"How to play": ${part} not marked as English`).toHaveCount(0)
  }
  // The puzzle's name is a name: it is the one thing on the page that is not said to be English.
  expect(await unmarked(page)).toEqual(['Birdle'])
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()

  // The board.
  for (const part of ['.back', '.what', '.number', '.open-help', '.open-stats', 'label[for=daily-guess]', '.go', '.count', '.start',
    '#daily-legend-title'])
    await expect(page.locator(`app-daily-page ${part}`), part).toHaveAttribute('lang', 'en')
  await expect(page.locator('app-daily-page h1')).not.toHaveAttribute('lang')
  // What is typed into the box is a bird's name in the site's language, so the box is not marked.
  await expect(guessBox(page)).not.toHaveAttribute('lang')

  // A bird the German file does not name is listed, and guessed, by its English name, which says so.
  await guessBox(page).fill(UNNAMED['Common name'])
  await expect(page.locator('#daily-options .option-name').first()).toHaveText(UNNAMED['Common name'])
  await expect(page.locator('#daily-options .option-name').first()).toHaveAttribute('lang', 'en')
  await guessAs(page, UNNAMED['Common name'])
  await expect(rows(page).first().locator('.name')).toHaveAttribute('lang', 'en')
  await expect(rows(page).first().locator('.label')).toHaveText('Guess 1')
  await expect(rows(page).first().locator('.label')).toHaveAttribute('lang', 'en')
  // Each tile is read out as an English sentence.
  await expect(rows(page).first().locator(`app-daily-tile${ENGLISH}`)).toHaveCount(7)
  await expect(page.locator(`.labels-tiles span${ENGLISH}`)).toHaveCount(7)
  // What a screen reader is told of the guess is all English.
  await expect(page.locator('.said')).toContainText(`Guess 1: ${UNNAMED['Common name']}`)
  await expect(page.locator('.said')).toHaveAttribute('lang', 'en')

  // A bird the file names is listed by its German name, with the English one beside it.
  await guessBox(page).fill(inGerman(NAMED))
  const option = page.locator('#daily-options li[role=option]').first()
  await expect(option.locator('.option-name')).toHaveText(inGerman(NAMED))
  await expect(option.locator('.option-name')).not.toHaveAttribute('lang')
  await expect(option.locator('.option-also')).toHaveText(NAMED['Common name'])
  await expect(option.locator('.option-also')).toHaveAttribute('lang', 'en')
  await guessAs(page, inGerman(NAMED))
  await expect(rows(page).first().locator('.name')).toHaveText(inGerman(NAMED))
  await expect(rows(page).first().locator('.name')).not.toHaveAttribute('lang')
  // A sentence is English by its own words, whatever fills its places: here a German name.
  await expect(page.locator('.said')).toContainText(`Guess 2: ${inGerman(NAMED)}`)
  await expect(page.locator('.said')).toHaveAttribute('lang', 'en')
  expect(await unmarked(page)).toEqual(['Birdle', inGerman(NAMED)].sort())

  // A row's button holds a picture and no word: its name, English words round the bird's name, says its language.
  await expect(rows(page).first().locator('button.open')).toHaveAttribute('aria-label', `Open the card of ${inGerman(NAMED)}`)
  await expect(rows(page).first().locator('button.open')).toHaveAttribute('lang', 'en')
  // A guessed bird's card, opened over the puzzle: its bar has one control, the cross, and no way
  // back in words. The cross's name is a row the language lacks, and says that it is English.
  await rows(page).first().locator('button.open').click()
  const cross = page.locator('.card-page-panel app-card-page-bar button.close')
  await expect(page.locator('.card-page-panel app-card-page-bar button')).toHaveCount(1)
  await expect(cross).toHaveAttribute('aria-label', 'Close')
  await expect(cross).toHaveAttribute('lang', 'en')
  await expect(cross).toHaveAttribute('dir', 'ltr')
  await cross.click()
  await expect(page.locator('.card-page-panel')).toHaveCount(0)

  // The results.
  await page.locator('.open-stats').click()
  const results = page.locator('app-daily-stats dialog')
  await expect(results).toBeVisible()
  for (const part of ['h2', 'dt', 'h3', 'p.kept', 'p.counted', 'button']) {
    expect(await results.locator(part).count(), `the results: ${part}`).toBeGreaterThan(0)
    await expect(results.locator(`${part}:not(${ENGLISH})`), `the results: ${part} not marked as English`).toHaveCount(0)
  }
  await results.locator('.done').click()

  // The bird, shown: its German name and the German sentence about it are German, the rest says it is English.
  await page.locator('.give-up').click()
  await page.locator('.give-yes').click()
  await expect(reveal(page).locator('.result')).toHaveText('Not this time')
  await expect(reveal(page).locator('.name')).toHaveText(inGerman(ANSWER))
  await expect(reveal(page).locator('.name')).not.toHaveAttribute('lang')
  await expect(reveal(page).locator('.flavour')).not.toHaveAttribute('lang')
  for (const part of ['.result', '.kicker', '.share', '.results', '.says', '.next'])
    await expect(reveal(page).locator(part), part).toHaveAttribute('lang', 'en')
  // The bird's card is one button with the card in it: its name is English words round a German
  // name, on an element with content of its own, so it carries no mark (the card inside has its own).
  await expect(reveal(page).locator('.card')).toHaveAttribute('aria-label', `Open the card of ${inGerman(ANSWER)}`)
  await expect(reveal(page).locator('.card')).not.toHaveAttribute('lang')
  // "X/8" is the score of a game that was not won: a mark and a figure, as in the text to share.
  expect(await unmarked(page)).toEqual(
    ['Birdle', inGerman(NAMED), inGerman(ANSWER), ANSWER['Scientific name'], inGerman(ANSWER, 'Flavor text'), 'X/8'].sort())

  // The text to share is plain text: the puzzle's name, figures, squares and the address. It has
  // no words to translate here, and where it is shown to be copied by hand the box is named in
  // English and says so.
  await reveal(page).locator('button.share').click()
  await expect(reveal(page).locator('.share-note')).toHaveText('Could not copy. Select the text below and copy it.')
  await expect(reveal(page).locator('.share-note')).toHaveAttribute('lang', 'en')
  const box = reveal(page).locator('textarea.share-text')
  expect((await box.inputValue()).split('\n')).toEqual(
    [`Birdle #${TODAY} X/8`, expect.stringMatching(/^(🟩|🟨|⬛){7}$/u), expect.stringMatching(/^(🟩|🟨|⬛){7}$/u),
      'https://navarog.github.io/wingsearch/birdle'])
  await expect(box).toHaveAttribute('aria-label', 'The text to share')
  await expect(box).toHaveAttribute('lang', 'en')
  await expect(box).toHaveAttribute('dir', 'ltr')
})

test('a sentence of the puzzle the language has is shown in it and is not called English, in the text to share too', async ({
  page, context, baseURL,
}) => {
  await germanWith(context, {
    [TITLE_WORDS]: 'ein tägliches Wingspan-Rätsel', [WORDS.guessButton]: 'Raten', [WORDS.guessNumber]: 'Versuch {n}',
    [WORDS.shareHint]: '1 Tipp', Close: 'Schließen',
  })
  await inGermanFor(page, baseURL)
  await refuseToCopy(page)
  await openDaily(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  // The tab's title keeps its two names, and the words between them are the language's.
  await expect(page).toHaveTitle('Birdle – ein tägliches Wingspan-Rätsel | Wingsearch')
  await expect(page.locator('.go')).toHaveText('Raten')
  await expect(page.locator('.go')).not.toHaveAttribute('lang')
  await expect(page.locator('.count')).toHaveAttribute('lang', 'en')
  for (const bird of [UNNAMED, NAMED, THIRD]) await guessAs(page, inGerman(bird) || bird['Common name'])
  await expect(rows(page).first().locator('.label')).toHaveText('Versuch 3')
  await expect(rows(page).first().locator('.label')).not.toHaveAttribute('lang')

  // The cross of a guessed bird's card has its name in the language, and is not called English.
  await rows(page).first().locator('button.open').click()
  const cross = page.locator('.card-page-panel app-card-page-bar button.close')
  await expect(cross).toHaveAttribute('aria-label', 'Schließen')
  await expect(cross).not.toHaveAttribute('lang')
  await cross.click()
  await expect(page.locator('.card-page-panel')).toHaveCount(0)

  await page.locator('button.hint').click()
  await expect(page.locator('.hints li')).toHaveCount(1)
  await page.locator('.give-up').click()
  await page.locator('.give-yes').click()
  await reveal(page).locator('button.share').click()
  // The line about the hint is the one line of words the text has, and it is German. The box is
  // then English by its name and German by its text, and is called neither.
  const box = reveal(page).locator('textarea.share-text')
  expect((await box.inputValue()).split('\n')[4]).toBe('💡 1 Tipp')
  await expect(box).not.toHaveAttribute('lang')
})

test('in German as in English, nothing says which bird it is before the game is over', async ({ browser, baseURL }) => {
  const told = await visitor(browser, baseURL, 'granted', ZONE)
  const { page, context } = told
  await germanWith(context)
  await context.addCookies([{ name: 'language', value: 'de', url: baseURL }])
  const requests: string[] = []
  context.on('request', request => requests.push(decodeURIComponent(request.url())))

  const guesses = [UNNAMED, NAMED, THIRD]
  const names = [ANSWER, ...guesses].flatMap(bird => [bird['Common name'], inGerman(bird), bird['Scientific name']]).filter(Boolean)
  const ofTheAnswer = [ANSWER['Common name'], inGerman(ANSWER), ANSWER['Scientific name']]
  const holds = (text: string, words: string[]) => words.filter(word => text.toLowerCase().includes(word.toLowerCase()))

  /** What the visit has told anyone so far: its requests, its address, its title and what the stand-in for the tag was sent. */
  async function expectNothingTold(when: string) {
    const languageFiles = requests.filter(url => /\/assets\/data\/i18n\//.test(url)).map(url => url.split('/').pop())
    expect(languageFiles, `${when}: language files`).toEqual(['de.json'])
    const address = new URL(page.url())
    expect([address.pathname, address.search, address.hash], `${when}: the address`).toEqual(['/wingsearch/birdle', '', ''])
    expect(await page.title(), `${when}: the title`).toBe(DAILY_TITLE)
    for (const hit of told.hits) {
      expect(hit.get('dt'), `${when}: the title in ${hit.get('en')}`).toBe(DAILY_TITLE)
      expect(hit.get('dl'), `${when}: the address in ${hit.get('en')}`).toBe('http://127.0.0.1/wingsearch/birdle')
      for (const [field, value] of hit) expect(holds(value, names), `${when}: ${field} of ${hit.get('en')}`).toEqual([])
    }
    for (const url of told.attempts)
      expect(holds(decodeURIComponent(url), names), `${when}: a request to an analytics host`).toEqual([])
  }

  await openDaily(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  for (const bird of guesses) await guessAs(page, inGerman(bird) || bird['Common name'])
  await page.locator('button.hint').click()
  await expect(page.locator('.hints li')).toHaveCount(1)
  await expect.poll(() => told.hits.filter(hit => hit.get('en') === 'puzzle_guess').length).toBe(3)

  // The game is still on: the bird is in no request, not on the page and not in what the browser keeps.
  await expectNothingTold('before the end')
  for (const url of requests) {
    expect(holds(url, ofTheAnswer), `a request before the end: ${url}`).toEqual([])
    expect(url, 'the bird\'s own picture, before the end').not.toMatch(new RegExp(`/assets/cards/birds[^/]*/${ANSWER.id}\\.webp`))
  }
  expect(holds(await page.evaluate(() => document.documentElement.outerHTML), ofTheAnswer), 'the page before the end').toEqual([])
  expect(holds(await stored(page), ofTheAnswer), 'what the browser keeps').toEqual([])

  // Over: the page shows the bird by its German name, and still tells nobody.
  await page.locator('.give-up').click()
  await page.locator('.give-yes').click()
  await expect(reveal(page).locator('.name')).toHaveText(inGerman(ANSWER))
  await expect.poll(() => told.hits.filter(hit => hit.get('en') === 'puzzle_gave_up').length).toBe(1)
  await page.waitForLoadState('networkidle')
  await expectNothingTold('after the end')
  await leave(told)
})
