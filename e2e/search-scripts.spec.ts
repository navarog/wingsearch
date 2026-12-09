import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, tiles } from './fixtures'

// The text search in a script other than the Latin one, on the build. The index used to know the
// letters a to z and no others: a Japanese word was no word, and a Ukrainian word with an о in it was
// searched as the Latin letter o, which nearly every card has. Here a visitor types what the cards
// print, in Ukrainian and in Japanese, and the list is the cards that have it; and an English word
// lists the cards it listed before, in their order (src/app/store/cards-search.controls.json).

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))

type Translated = { [id: string]: { [field: string]: string } }

/** The names a language's file has for the birds. */
const birdNames = (language: string): string[] =>
  Object.values(data(`i18n/${language}.json`).birds as Translated).map(bird => (bird['Common name'] || '').trim()).filter(Boolean)

/** The names that have every one of these parts in them. */
const namesWith = (language: string, ...parts: string[]): string[] =>
  birdNames(language).filter(name => parts.every(part => name.toLowerCase().includes(part.toLowerCase()))).sort()

const box = (page: Page) => page.locator('mat-expansion-panel-header input')
const note = (page: Page) => page.locator('.suggestion-note')
const chips = (page: Page) => page.locator('app-understood .understood-chip')

/** The three figures of the stats bar. The pictures tell them apart: their names follow the language. */
const counters = (page: Page) => page.evaluate(() => {
  const figure = (picture: string) => {
    const entry = Array.from(document.querySelectorAll('.stats-entry')).find(el => el.querySelector(`img[src$="${picture}"]`))
    return Number(entry.textContent.trim())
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
  await expect(tiles(page)).toHaveCount(18)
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

test('a Ukrainian word finds the birds that have it, not every card with an o', async ({ page, baseURL }) => {
  await openIn(page, baseURL, 'uk')

  // The first word of three names.
  const first = namesWith('uk', 'Гіла')
  expect(first).toEqual(['Гіла каролінська', 'Гіла червоноголова', 'Гіла чорновола'])
  await ask(page, 'Гіла', { birds: 3, hummingbirds: 0, bonus: 0 })
  expect((await shown(page)).sort()).toEqual(first)

  // The second word of one of them. It has three о in it, and was searched as the letter o:
  // the list was 692 birds, 38 hummingbirds and 60 bonus cards.
  await ask(page, 'чорновола', { birds: 1, hummingbirds: 0, bonus: 0 })
  expect(await shown(page)).toEqual(['Гіла чорновола'])

  // Four letters from inside that word, which other names have too.
  const inside = namesWith('uk', 'орно')
  expect(inside.length).toBeGreaterThan(1)
  expect(inside.length).toBeLessThanOrEqual(18)
  await ask(page, 'орно', { birds: inside.length, hummingbirds: 0, bonus: 0 })
  expect((await shown(page)).sort()).toEqual(inside)

  // Both words.
  await ask(page, 'Гіла чорновола', { birds: 1, hummingbirds: 0, bonus: 0 })
  expect(await shown(page)).toEqual(['Гіла чорновола'])
})

test('a Japanese name is found by its start and by letters inside it, and a text by three characters', async ({ page, baseURL }) => {
  const BAYA_WEAVER = 'キムネコウヨウジャク'
  await openIn(page, baseURL, 'ja')

  // The whole name, its first three letters, four from inside it and three of those.
  for (const query of [BAYA_WEAVER, 'キムネ', 'コウヨウ', 'コウヨ']) {
    expect(namesWith('ja', query), query).toEqual([BAYA_WEAVER])
    await ask(page, query, { birds: 1, hummingbirds: 0, bonus: 0 })
    expect(await shown(page), query).toEqual([BAYA_WEAVER])
  }

  // Three characters that many texts have ("this bird"). A Japanese sentence has no spaces, so they
  // stand in the middle of what the index used to take for nothing at all.
  const texts = Object.values(data('i18n/ja.json').birds as Translated).filter(bird => (bird['Power text'] || '').includes('この鳥'))
  expect(texts.length).toBeGreaterThan(18)
  await ask(page, 'この鳥', { birds: texts.length, hummingbirds: 0, bonus: 0 })
  const listed = await shown(page)
  expect(listed.length).toBe(18)
  const names = texts.map(bird => (bird['Common name'] || '').trim())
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
  expect(ids.length).toBeGreaterThan(18)
  expect(ids.map(nameOf).filter(name => !name)).toEqual([])

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(box(page)).toHaveCount(1)
  await ask(page, 'tuck', {
    birds: ids.filter(id => birds.has(id)).length,
    hummingbirds: ids.filter(id => hummingbirds.has(id)).length,
    bonus: ids.filter(id => bonus.has(id)).length,
  })
  // The first screen of the list: the first eighteen, as they were.
  expect(await shown(page)).toEqual(ids.slice(0, 18).map(nameOf))
})

test('a Cyrillic word finds nothing among the English cards', async ({ page }) => {
  // It used to find nearly every card, here as in every language: no English card has the letters.
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(box(page)).toHaveCount(1)
  await ask(page, 'чорновола', { birds: 0, hummingbirds: 0, bonus: 0 })
  await expect(tiles(page)).toHaveCount(0)
})
