import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { DAILY_TITLE } from '../src/app/daily/daily-route'
import { VISITS, counted, leave } from './count-stand-in'
import {
  TODAY, ZONE, answerOf, at, atRest, birdNamed, dayThat, drawn, guess, guessBox, helpSheet, longestSentence, openDaily, ownSentenceIn,
  reveal, rows, sentenceOf, stored, wrongGuesses,
} from './daily'
import { test, expect } from './fixtures'

// Birdle's hints. The first is a sentence about the day's bird: the flavour text its card prints,
// with the bird's own name taken out (src/app/daily/daily-hints.json, which a script makes and a
// data test holds). The expansion and the first letter of the name come after it, where they
// always were: the sentence and the expansion may be asked for after the third guess, the letter
// after the fifth. A bird without a sentence has the two hints every bird had.
//
// Every sentence a test expects is read from that file or from the card data, for a day that is
// past: the day the tests play (puzzle No. 8) or an earlier one. None is typed here.

test.use(ZONE)

const lines = (page: Page) => page.locator('ul.hints li')
const hintButton = (page: Page) => page.locator('button.hint')
const later = (page: Page) => page.locator('.moves .hint-later')
const ENGLISH = { lang: 'en', dir: 'ltr' }

/** Presses "Show a hint" and waits for the line it brings. */
async function showHint(page: Page) {
  const before = await lines(page).count()
  await hintButton(page).click()
  await expect(lines(page)).toHaveCount(before + 1)
}

/** Guesses `count` wrong birds of the day and shows every hint that is offered on the way. Answers how many hints that was. */
async function playWithHints(page: Page, count: number, number = TODAY): Promise<number> {
  let shown = 0
  for (const name of wrongGuesses(count, number)) {
    await guess(page, name)
    await drawn(page)
    while (await hintButton(page).count()) {
      await showHint(page)
      await drawn(page)
      shown++
    }
  }
  return shown
}

const PLAIN = ['a', 'an', 'and', 'in', 'of', 'the', 'bird', 'birds']
const small = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** The words of the names, in small letters without accents: every word but the plain ones, and no possessive's "s". */
const wordsOfNames = (...names: string[]) => [...new Set(names.flatMap(name => small(name).match(/\p{L}+/gu) ?? []))]
  .filter(word => word.length > 1 && !PLAIN.includes(word))
/** The words of `names` that `text` holds as words, in the singular or with a plural's ending. */
function named(text: string, ...names: string[]): string[] {
  const held = new Set(small(text).match(/\p{L}+/gu) ?? [])
  return wordsOfNames(...names).filter(word => held.has(word) || held.has(word + 's') || held.has(word + 'es'))
}

/** Everything of the page a script or a reader could find a name in: its whole markup, its address, its title and what the browser keeps. */
const everything = async (page: Page) => [
  await page.evaluate(() => document.documentElement.outerHTML), page.url(), await page.title(), await stored(page) ?? '',
].join('\n')

test('the first hint is a sentence about the day\'s bird, as the hints\' file has it, and not the bird\'s expansion', async ({ page }) => {
  const sentence = sentenceOf()
  expect(sentence, 'the bird of the day the tests play has a sentence').toBeTruthy()
  await openDaily(page)
  for (const name of wrongGuesses(3)) await guess(page, name)
  // Until it is asked for, the sentence is not in the page.
  await expect(hintButton(page)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.outerHTML)).not.toContain(sentence)
  await showHint(page)
  await expect(lines(page)).toHaveText([sentence])
  await expect(lines(page).first()).not.toContainText('Today\'s bird is from')
})

test('then the expansion, after the same guess, and the first letter after the fifth guess; no hint before the third', async ({ page }) => {
  const answer = answerOf()
  await openDaily(page)
  const wrong = wrongGuesses(5)
  await expect(later(page)).toHaveText('You can ask for a hint after 3 guesses.')
  await expect(hintButton(page)).toHaveCount(0)
  for (const name of wrong.slice(0, 2)) {
    await guess(page, name)
    await expect(later(page)).toHaveText('You can ask for a hint after 3 guesses.')
    await expect(hintButton(page)).toHaveCount(0)
  }
  await expect(lines(page)).toHaveCount(0)

  // The third guess: the sentence, and the button is still there for the expansion.
  await guess(page, wrong[2])
  await expect(hintButton(page)).toHaveText('Show a hint')
  await showHint(page)
  await expect(lines(page)).toHaveText([sentenceOf()])
  await expect(hintButton(page)).toHaveText('Show a hint')
  await expect(later(page)).toHaveCount(0)
  await showHint(page)
  await expect(lines(page)).toHaveText([sentenceOf(), /^Today's bird is from: \S/])
  // Now the sentence about the fifth guess stands in the button's place.
  await expect(hintButton(page)).toHaveCount(0)
  await expect(later(page)).toHaveText('You can ask for a hint after 5 guesses.')

  await guess(page, wrong[3])
  await expect(later(page)).toHaveText('You can ask for a hint after 5 guesses.')
  await expect(hintButton(page)).toHaveCount(0)

  // The fifth guess: the first letter of the name, as the third and last hint.
  await guess(page, wrong[4])
  await expect(hintButton(page)).toHaveText('Show a hint')
  await showHint(page)
  await expect(lines(page)).toHaveText([sentenceOf(), /^Today's bird is from: \S/, `Its name begins with “${answer['Common name'][0]}”.`])
  await expect(hintButton(page)).toHaveCount(0)
  await expect(later(page)).toHaveCount(0)
  await expect(page.locator('ul.hints')).toHaveAttribute('aria-label', 'Hints')
})

test('with every hint shown, nothing names the bird: not the page\'s markup, the address, the title or what the browser keeps, and no press asks a server for anything', async ({ page, guard }) => {
  const answer = answerOf()
  const names = [answer['Common name'], answer['Scientific name']]
  await openDaily(page)
  const wrong = wrongGuesses(5)
  // The birds that are guessed share no word with the day's bird, or the board itself would hold one.
  expect(named(wrong.join(' '), ...names), 'the wrong guesses of this story').toEqual([])
  const atPresses: number[] = []
  for (const name of wrong) {
    await guess(page, name)
    await drawn(page)
    while (await hintButton(page).count()) {
      await page.waitForLoadState('networkidle')
      const before = guard.requests.length
      await showHint(page)
      await drawn(page)
      await page.waitForLoadState('networkidle')
      atPresses.push(guard.requests.length - before)
    }
  }
  await expect(lines(page)).toHaveText([sentenceOf(), /^Today's bird is from: /, /^Its name begins with/])
  expect(atPresses, 'requests at each press of "Show a hint"').toEqual([0, 0, 0])

  // The whole markup, with every attribute, and beside it the address, the title and the kept entry.
  expect(named(await everything(page), ...names), 'words of the bird\'s name or of its scientific name').toEqual([])
  const address = new URL(page.url())
  expect([address.pathname, address.search, address.hash]).toEqual(['/wingsearch/birdle', '', ''])
  await expect(page).toHaveTitle(DAILY_TITLE)
  // What the browser keeps is numbers and a few short keys: how many hints were shown, never which.
  const kept = await stored(page)
  expect(kept).toMatch(/^[\x20-\x7e]+$/)
  expect(kept).not.toMatch(/[a-z]{5,}/i)
  expect(JSON.parse(kept).days[TODAY].h).toBe(3)
  // A hint is its words: no picture and no symbol of the bird, and nothing in an attribute but
  // what Angular writes on every element of the page.
  await expect(page.locator('ul.hints').locator('img, picture, svg, canvas, a, button')).toHaveCount(0)
  const attributes = await lines(page).evaluateAll(all => all.flatMap(line => line.getAttributeNames().filter(name => !name.startsWith('_ng'))))
  expect(attributes).toEqual([])
})

test('a bird without a sentence has the two hints every bird had: the expansion after the third guess, the first letter after the fifth, and no third', async ({ page }) => {
  // The first of the past days whose bird has no sentence in the hints' file.
  const number = dayThat(day => !sentenceOf(day), 'without a sentence')
  const answer = answerOf(number)
  await openDaily(page, at(number))
  const wrong = wrongGuesses(5, number)
  for (const name of wrong.slice(0, 3)) await guess(page, name)
  await showHint(page)
  await expect(lines(page)).toHaveText([/^Today's bird is from: \S/])
  await expect(hintButton(page)).toHaveCount(0)
  await expect(later(page)).toHaveText('You can ask for a hint after 5 guesses.')
  await guess(page, wrong[3])
  await expect(hintButton(page)).toHaveCount(0)
  await guess(page, wrong[4])
  await showHint(page)
  await expect(lines(page)).toHaveText([/^Today's bird is from: \S/, `Its name begins with “${answer['Common name'][0]}”.`])
  await expect(hintButton(page)).toHaveCount(0)
  await expect(later(page)).toHaveCount(0)
  expect(JSON.parse(await stored(page)).days[number].h).toBe(2)
})

// Another language. The build's own language file is read here as the page reads it: the list of
// the birds whose text in a language is the hint was made from that file.
test.describe('in another language', () => {
  type Texts = { birds: Record<string, Record<string, string>> }
  const language = (code: string): Texts => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'i18n', `${code}.json`), 'utf8'))

  /** The puzzle of a day for a visitor who keeps a language, with a newcomer's sheet closed by its one button. */
  async function openIn(page: Page, baseURL: string, code: string, number: number) {
    await page.context().addCookies([{ name: 'language', value: code, url: baseURL }])
    await openDaily(page, at(number), { keepHelp: true })
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await helpSheet(page).locator('button.done').click()
    await expect(helpSheet(page)).toBeHidden()
  }

  /** Guesses a bird by its English name, which the list knows in every language. */
  async function guessIn(page: Page, name: string) {
    const before = await rows(page).count()
    await guessBox(page).fill(name)
    const exactly = new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`)
    await page.locator('#daily-options li[role=option]').filter({ has: page.locator('.option-name, .option-also', { hasText: exactly }) }).click()
    await expect(rows(page)).toHaveCount(before + 1)
  }

  test('a bird whose German flavour text holds no word of its name: the hint is that text, in German, and names the bird in neither language', async ({ page, baseURL }) => {
    const number = dayThat(day => ownSentenceIn('de', day), 'whose German text is its hint')
    const answer = answerOf(number)
    const german = language('de').birds[answer.id]
    expect(german['Common name'], 'the German file names the bird').toBeTruthy()
    await openIn(page, baseURL, 'de', number)
    for (const name of wrongGuesses(3, number)) await guessIn(page, name)
    await showHint(page)
    await expect(lines(page)).toHaveText([german['Flavor text'].trim()])
    // The page is German and so is the line: nothing calls it English.
    await expect(lines(page).first()).not.toHaveAttribute('lang')
    await expect(page.locator('p.said')).toHaveText(german['Flavor text'].trim())
    await expect(page.locator('p.said')).not.toHaveAttribute('lang')
    expect(named(await everything(page), german['Common name'], answer['Common name'], answer['Scientific name']),
      'words of the bird\'s German name, of its English name or of its scientific name').toEqual([])
  })

  test('a bird whose German flavour text does not pass: the hint is the English sentence, and says that it is English', async ({ page, baseURL }) => {
    const number = dayThat(day => !!sentenceOf(day) && !ownSentenceIn('de', day), 'with a sentence that German does not have as its own')
    await openIn(page, baseURL, 'de', number)
    for (const name of wrongGuesses(3, number)) await guessIn(page, name)
    await showHint(page)
    await expect(lines(page)).toHaveText([sentenceOf(number)])
    for (const [name, value] of Object.entries(ENGLISH)) await expect(lines(page).first()).toHaveAttribute(name, value)
    await expect(page.locator('p.said')).toHaveText(sentenceOf(number))
    for (const [name, value] of Object.entries(ENGLISH)) await expect(page.locator('p.said')).toHaveAttribute(name, value)
  })

  test('Japanese, which sets no spaces between its words: the English sentence for every bird, marked as English', async ({ page, baseURL }) => {
    expect(ownSentenceIn('ja')).toBe(false)
    await openIn(page, baseURL, 'ja', TODAY)
    for (const name of wrongGuesses(3)) await guessIn(page, name)
    await showHint(page)
    await expect(lines(page)).toHaveText([sentenceOf()])
    for (const [name, value] of Object.entries(ENGLISH)) await expect(lines(page).first()).toHaveAttribute(name, value)
  })
})

test('by the keyboard: the field, "Guess", the hint\'s button and "Give up" in that order; Enter shows the hint, the field has the keyboard again and a screen reader is told the newest hint', async ({ page }) => {
  await openDaily(page)
  for (const name of wrongGuesses(3)) await guess(page, name)
  // "Guess" is a stop of the Tab key once the field lists a bird.
  await guessBox(page).click()
  await guessBox(page).fill('ba')
  await expect(page.locator('button.go')).toBeEnabled()
  await expect(guessBox(page)).toBeFocused()
  for (const stop of ['button.go', 'button.hint', 'button.give-up']) {
    await page.keyboard.press('Tab')
    await expect(page.locator(`.guess ${stop}`)).toBeFocused()
    // The list of birds is put away once the field has lost the keyboard, in the page's next pass:
    // a Tab pressed before that pass would find the list still there.
    await expect(page.locator('#daily-options')).toBeHidden()
  }
  await page.keyboard.press('Shift+Tab')
  await expect(hintButton(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(lines(page)).toHaveCount(1)
  await expect(guessBox(page)).toBeFocused()
  const newest = (await lines(page).last().textContent()).trim()
  expect(newest.length).toBeGreaterThan(10)
  await expect(page.locator('p.said')).toHaveText(newest)
  await expect(page.locator('p.said')).toHaveAttribute('role', 'status')
  // And once more, where a second hint is offered at the same guess: the line told is the newest one.
  if (await hintButton(page).count()) {
    await guessBox(page).fill('ba')
    await expect(page.locator('button.go')).toBeEnabled()
    await page.keyboard.press('Tab')
    await expect(page.locator('#daily-options')).toBeHidden()
    await page.keyboard.press('Tab')
    await expect(hintButton(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(lines(page)).toHaveCount(2)
    await expect(guessBox(page)).toBeFocused()
    await expect(page.locator('p.said')).toHaveText((await lines(page).last().textContent()).trim())
    await expect(page.locator('p.said')).not.toHaveText(newest)
  }
})

test('the count is told that a hint was shown once for a page load, however many hints are shown, and never which', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { more: ZONE })
  const { page } = told
  await page.clock.install({ time: at() })
  await page.goto('birdle')
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  const shown = await playWithHints(page, 5)
  expect(shown).toBeGreaterThanOrEqual(2)
  await expect(lines(page)).toHaveCount(shown)
  // Four requests leave in a second, so the names that wait leave as the page's clock goes on:
  // until the fifth guess, which was made after the last hint, has been told.
  await expect.poll(async () => {
    await page.clock.runFor(1500)
    return told.plain().some(count => count.endsWith('p=birdle-try-5-unsuccessful e=true'))
  }).toBe(true)
  await page.clock.runFor(6000)
  expect(told.controls(), 'the names of controls that were told').toEqual(['birdle-hint'])
  // Beside it only what a page load and a game say: the language, and nothing of a hint.
  expect(told.uses().filter(name => name !== 'language-shown-en')).toEqual(['birdle-hint'])
  expect(told.counts.filter(count => /hint/.test(count.url)).map(count => count.fields.p)).toEqual(['birdle-hint'])
  // Every count went to the stand-in's visits address: none to a real counter, and none anywhere else.
  expect([...new Set(told.counts.map(count => count.to))]).toEqual([VISITS])
  await leave(told)
})

test('after a game with every hint shown the shared text says how many, and the reveal shows the card\'s flavour text as printed, with the name in it', async ({ page }) => {
  // The first of the past days whose bird's sentence is not its printed text: the name was taken out of it.
  const number = dayThat(day => !!sentenceOf(day) && sentenceOf(day) !== String(birdNamed(answerOf(day)['Common name'])['Flavor text']).trim(),
    'whose sentence is not its printed text')
  const answer = answerOf(number)
  const printed = String(birdNamed(answer['Common name'])['Flavor text']).trim()
  // A browser that will not copy: the page then shows the text to be copied by hand.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refused')) } })
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
  })
  await openDaily(page, at(number))
  const shown = await playWithHints(page, 5, number)
  await expect(lines(page).first()).toHaveText(sentenceOf(number))
  expect(named(sentenceOf(number), answer['Common name'], answer['Scientific name'])).toEqual([])
  await guess(page, answer['Common name'])
  await expect(reveal(page).locator('.flavour')).toHaveText(printed)
  expect(named(printed, answer['Common name']).length, 'the printed text names the bird').toBeGreaterThan(0)
  await reveal(page).locator('button.share').click()
  const text = (await reveal(page).locator('textarea.share-text').inputValue()).split('\n')
  expect(text[0]).toBe(`Birdle #${number} 6/8`)
  expect(text.at(-2)).toBe(`💡 ${shown} hints`)
  expect(text.at(-2)).toBe('💡 3 hints')
})

// The look. The guess box stays at the window's top, and the list of hints is its last part. What
// the box holds beside that list is not taller than it was before the first hint was a sentence:
// the numbers are the tallest the box was, less its list, with that count of guesses on the build
// before (measured at these three sizes), where the row under the field takes a second line while
// it says when the next hint may be asked for.
const BEFORE: Record<number, Record<number, number>> = {
  1280: { 3: 148.2, 4: 148.2, 5: 148.2 },
  390: { 3: 176.4, 4: 176.4, 5: 148.2 },
  320: { 3: 173.7, 4: 173.7, 5: 148.2 },
}
for (const [width, height] of [[1280, 800], [390, 844], [320, 568]]) {
  test(`at ${width}px, with one hint, two and all of them: the row and the list stay inside the page, the longest sentence wraps inside its panel, and the guess box beside its list is no taller than it was`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width < 1280), 'the wide window is the desktop\'s, the two narrow ones the phone\'s')
    await page.setViewportSize({ width, height })
    await openDaily(page)
    await page.evaluate(() => document.fonts.ready)

    /** Where the row and the list lie, how tall the box is beside its list, and what reaches out. */
    const look = () => page.evaluate(() => {
      const box = (element: Element) => element.getBoundingClientRect()
      const guess = box(document.querySelector('.guess'))
      const list = document.querySelector('ul.hints')
      const taken = list ? box(list).height + parseFloat(getComputedStyle(list).marginTop) : 0
      const out: string[] = []
      for (const part of document.querySelectorAll('.moves, .moves > *, ul.hints, ul.hints li')) {
        const { left, right } = box(part)
        if (left < -0.5 || right > innerWidth + 0.5) out.push(`${part.className || part.tagName}: ${left.toFixed(1)} to ${right.toFixed(1)}`)
      }
      for (const line of document.querySelectorAll('ul.hints li')) {
        if (line.scrollWidth > line.clientWidth + 1) out.push(`a hint is cut: ${line.textContent.slice(0, 30)}`)
        if (box(line).left < box(list).left - 0.5 || box(line).right > box(list).right + 0.5) out.push(`a hint leaves its panel: ${line.textContent.slice(0, 30)}`)
      }
      return {
        out, rest: guess.height - taken, sideways: document.documentElement.scrollWidth - innerWidth,
        lineHeights: [...document.querySelectorAll('ul.hints li')].map(line => box(line).height),
      }
    })

    let hints = 0
    const wrong = wrongGuesses(5)
    for (let made = 1; made <= 5; made++) {
      await guess(page, wrong[made - 1])
      await atRest(page)
      for (;;) {
        const found = await look()
        const when = `${made} guesses, ${hints} hints`
        expect(found.out, `${when}: what reaches out of the window or of the panel`).toEqual([])
        expect(found.sideways, `${when}: the page is wider than its window by`).toBeLessThanOrEqual(0)
        if (made >= 3) expect(found.rest, `${when}: the guess box beside its list of hints, in px`).toBeLessThanOrEqual(BEFORE[width][made] + 0.5)
        if (!await hintButton(page).count()) break
        await showHint(page)
        await drawn(page)
        hints++
      }
    }
    expect(hints).toBeGreaterThanOrEqual(2)

    // The longest sentence the file has, in the first hint's place: it takes more lines and stays inside its panel.
    const { sentence, bird } = longestSentence()
    expect(sentence.length, `the longest sentence is ${bird}'s`).toBeGreaterThan(100)
    const oneLine = (await look()).lineHeights.at(-1)
    await lines(page).first().evaluate((line, text) => { line.textContent = text }, sentence)
    const long = await look()
    expect(long.out, `the longest sentence (${bird}'s): what reaches out`).toEqual([])
    expect(long.sideways).toBeLessThanOrEqual(0)
    if (width < 1280) expect(long.lineHeights[0], 'the longest sentence takes more than one line on a phone').toBeGreaterThan(oneLine * 1.5)
  })
}
