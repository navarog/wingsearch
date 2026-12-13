import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, tiles, firstPage } from './fixtures'

// The text search in a script other than the Latin one, on the build. The index used to know the
// letters a to z and no others: a Japanese word was no word, and a Ukrainian word with an о in it was
// searched as the Latin letter o, which nearly every card has. Here a visitor types what the cards
// print, in Ukrainian and in Japanese, and the list is the cards that have it; and an English word
// lists the cards it listed before, in their order (src/app/store/cards-search.controls.json).

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))

type Translated = { [id: string]: { [field: string]: string } }

/** The birds and hummingbirds a language's file has a name for, each with its name and its text. */
const birds = (language: string): { name: string, text: string }[] =>
  Object.values(data(`i18n/${language}.json`).birds as Translated)
    .map(bird => ({ name: (bird['Common name'] || '').trim(), text: bird['Power text'] || '' })).filter(bird => bird.name)

/** A name or a text in small letters and without the stress mark that some Ukrainian names are printed with. */
const plain = (text: string): string => text.toLowerCase().replace(/\u0301/g, '')
const has = (text: string, parts: string[]): boolean => parts.every(part => plain(text).includes(plain(part)))

/**
 * The names that have every one of these parts in them. What a test expects is read from the build's
 * language file with this, so a name that a translator adds is expected with the others.
 */
const namesWith = (language: string, ...parts: string[]): string[] =>
  birds(language).filter(bird => has(bird.name, parts)).map(bird => bird.name).sort()

/** The names of the birds that have every one of these parts in their name or in their text. */
const namesOrTextsWith = (language: string, ...parts: string[]): string[] =>
  birds(language).filter(bird => has(bird.name, parts) || has(bird.text, parts)).map(bird => bird.name).sort()

/** The names of the birds whose name or text has these characters, for a script that is written without spaces. */
const namesOfBirdsWith = (language: string, part: string): string[] =>
  birds(language).filter(bird => bird.name.includes(part) || bird.text.includes(part)).map(bird => bird.name).sort()

/** The most cards a test expects of a query whose cards it reads from the tiles: the first screen of the list. */
const FIRST_SCREEN = 18

// The site's search field, named by its place in the search row. (The language picker has a search
// field of its own, which is in the page while its panel is closed: it stands in the filters.)
const box = (page: Page) => page.locator('app-search .fieldrow input.main-field')
const note = (page: Page) => page.locator('.suggestion-note')
const chips = (page: Page) => page.locator('app-understood .understood-chip')

/**
 * The three figures of the tiles of the kinds of card, at the head of the filters. The pictures
 * tell them apart: their words follow the language. A tile holds its word, its number and, while
 * it is on, that word, so the number is read from its own element.
 */
const counters = (page: Page) => page.evaluate(() => {
  const figure = (picture: string) => {
    const entry = Array.from(document.querySelectorAll('.stats-entry')).find(el => el.querySelector(`img[src$="${picture}"]`))
    return Number(entry.querySelector('.tile-n').textContent.trim())
  }
  return {
    birds: figure('icons/png/bird.webp'),
    hummingbirds: figure('hummingbird-background.webp'),
    bonus: figure('bonus-background.webp'),
  }
})

/** The cards on screen, by the name each tile's button is called by. */
const shown = async (page: Page): Promise<string[]> =>
  tiles(page).locator('mat-card').evaluateAll(els => els.map(el => el.getAttribute('aria-label').trim()))

/** The site in a language, for a visitor who has answered the cookie question: the language is a cookie. */
async function openIn(page: Page, baseURL: string, language: string) {
  await page.context().addCookies([
    { name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: language, url: baseURL },
  ])
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(box(page)).toHaveCount(1)
}

/** Types a query and waits for the figures it should give. */
async function ask(page: Page, query: string, figures: { birds: number, hummingbirds: number, bonus: number }) {
  await box(page).fill(query)
  await expect.poll(() => counters(page), `the figures for "${query}"`).toEqual(figures)
  // What is listed is what was found: no note that says the cards are a guess, and no sentence read.
  await expect(note(page)).toHaveCount(0)
  await expect(chips(page)).toHaveCount(0)
}

/**
 * Types a query in Ukrainian and waits for the list that fits it: every bird whose name has the parts is
 * listed, no card is listed whose name and text are both without them, and the figures are the tiles'.
 * The search reads a card's text as well as its name, so a bird whose text has the parts may be listed
 * or not (a text is found by the start of a word); none was, when this was written.
 */
async function askInUkrainian(page: Page, query: string, ...parts: string[]): Promise<string[]> {
  const named = namesWith('uk', ...parts)
  const holders = namesOrTextsWith('uk', ...parts)
  expect(holders.length, `the birds that have "${query}" fit the first screen of the list`).toBeLessThanOrEqual(FIRST_SCREEN)
  await box(page).fill(query)
  await expect.poll(async () => {
    const [listed, figures] = [await shown(page), await counters(page)]
    return {
      'named and not listed': named.filter(name => !listed.includes(name)),
      'listed without it': listed.filter(name => !holders.includes(name)),
      // A hummingbird has a name too where the language has one for it, and is a tile like a bird.
      figures: figures.birds + figures.hummingbirds === listed.length && !figures.bonus ? 'the tiles' : figures,
    }
  }, `the list for "${query}"`).toEqual({ 'named and not listed': [], 'listed without it': [], figures: 'the tiles' })
  // What is listed is what was found: no note that says the cards are a guess, and no sentence read.
  await expect(note(page)).toHaveCount(0)
  await expect(chips(page)).toHaveCount(0)
  return named
}

test('a Ukrainian word finds the birds that have it, not every card with an o', async ({ page, baseURL }) => {
  await openIn(page, baseURL, 'uk')

  // The Acorn Woodpecker, among the names as `plain` reads them (a name can be printed with a stress mark).
  const ACORN_WOODPECKER = 'гіла чорновола'

  // The first word of several names (three, when this was written).
  const first = await askInUkrainian(page, 'Гіла', 'Гіла')
  expect(first.map(plain)).toContain(ACORN_WOODPECKER)
  expect(first.length).toBeGreaterThan(1)

  // The second word of one of them. It has three о in it, and was searched as the letter o:
  // the list was 692 birds, 38 hummingbirds and 60 bonus cards. Now it is the birds with the word
  // in their name (one, when this was written).
  const second = await askInUkrainian(page, 'чорновола', 'чорновола')
  expect(second.map(plain)).toContain(ACORN_WOODPECKER)
  expect(second.length).toBeLessThan(first.length)

  // Four letters from inside that word, which other names have too.
  const inside = await askInUkrainian(page, 'орно', 'орно')
  expect(inside.length).toBeGreaterThan(second.length)

  // Both words.
  const both = await askInUkrainian(page, 'Гіла чорновола', 'Гіла', 'чорновола')
  expect(both.map(plain)).toContain(ACORN_WOODPECKER)
})

test('a Japanese name is found by its start and by letters inside it, and a text by three characters', async ({ page, baseURL }) => {
  const BAYA_WEAVER = 'キムネコウヨウジャク'
  await openIn(page, baseURL, 'ja')

  // The whole name, its first three letters, four from inside it and three of those: each lists the
  // birds whose name or text has the characters (the one bird, when this was written).
  for (const query of [BAYA_WEAVER, 'キムネ', 'コウヨウ', 'コウヨ']) {
    const holders = namesOfBirdsWith('ja', query)
    expect(holders, query).toContain(BAYA_WEAVER)
    expect(holders.length, query).toBeLessThanOrEqual(FIRST_SCREEN)
    await ask(page, query, { birds: holders.length, hummingbirds: 0, bonus: 0 })
    expect((await shown(page)).sort(), query).toEqual(holders)
  }

  // Three characters that many texts have ("this bird"). A Japanese sentence has no spaces, so they
  // stand in the middle of what the index used to take for nothing at all.
  const names = namesOfBirdsWith('ja', 'この鳥')
  expect(names.length).toBeGreaterThan(FIRST_SCREEN)
  await ask(page, 'この鳥', { birds: names.length, hummingbirds: 0, bonus: 0 })
  const listed = await shown(page)
  expect(listed.length).toBe(firstPage(page))
  expect(listed.filter(name => !names.includes(name)), 'cards on screen whose text does not have the characters').toEqual([])
})

test('an English word finds the cards it found, in their order', async ({ page }) => {
  // What the search answered for "tuck" before it read any script but the Latin one.
  const controls = JSON.parse(readFileSync(join(__dirname, '..', 'src/app/store/cards-search.controls.json'), 'utf8'))
  const ids: number[] = controls.english.find((entry: { query: string }) => entry.query === 'tuck').ids
  const named = (file: string, field: string) =>
    new Map<number, string>((data(file) as { id: number, [field: string]: unknown }[]).map(card => [card.id, String(card[field])]))
  const birds = named('master.json', 'Common name')
  const hummingbirds = named('hummingbirds.json', 'Common name')
  const bonus = named('bonus.json', 'Bonus card')
  const nameOf = (id: number) => birds.get(id) || hummingbirds.get(id) || bonus.get(id)
  expect(ids.length).toBeGreaterThan(firstPage(page))
  expect(ids.map(nameOf).filter(name => !name)).toEqual([])

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(box(page)).toHaveCount(1)
  await ask(page, 'tuck', {
    birds: ids.filter(id => birds.has(id)).length,
    hummingbirds: ids.filter(id => hummingbirds.has(id)).length,
    bonus: ids.filter(id => bonus.has(id)).length,
  })
  // The first page of the list, as its cards were and in their order.
  expect(await shown(page)).toEqual(ids.slice(0, firstPage(page)).map(nameOf))
})

test('a Cyrillic word finds nothing among the English cards', async ({ page }) => {
  // It used to find nearly every card, here as in every language: no English card has the letters.
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(box(page)).toHaveCount(1)
  await ask(page, 'чорновола', { birds: 0, hummingbirds: 0, bonus: 0 })
  await expect(tiles(page)).toHaveCount(0)
})
