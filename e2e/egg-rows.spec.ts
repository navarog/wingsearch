import { readFileSync } from 'node:fs'
import { Locator } from '@playwright/test'
import { birdTile, expect, searchBox, test } from './fixtures'
import { shows } from './open-page'
import { start } from './search-row'

// A bird's card draws one egg for each egg the bird can hold, under its nest, and lays them two to
// a row: six eggs are three rows of two, and five are two rows of two and one egg alone.
// The rule is the card's own (`.eggs .egg` in bird-card.component.scss): an egg takes up to three
// tenths of the column's width and keeps a twentieth free on either side, so two eggs fill four
// fifths of a row and a third finds no room in it. Nothing held the card to that: a rule that gives
// an egg a smaller share lays three to a row, and no test saw it.
//
// So this file reads the eggs where a browser draws them, on the cards with the most eggs: for each
// number of eggs from three to six the first two birds of the build's card data that hold that many,
// by their card numbers. No bird is named here, so a bird that joins the data or leaves it changes
// which cards are read and no line of this file. Each card is read twice, in its tile of the list
// and on its own page, which draw it at different sizes.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))

interface Bird { id: number, name: string, eggs: number }
const BIRDS: Bird[] = (data('master.json') as Record<string, unknown>[])
  .map(card => ({ id: Number(card.id), name: String(card['Common name']), eggs: Number(card['Egg limit']) }))
  .sort((a, b) => a.id - b.id)
/** The cards whose page shows a historical plate: such a page is whole once the plate's credit is there. */
const PLATES: Record<string, unknown> = data('plates.json').plates

const EGGS = [['six', 6], ['five', 5], ['four', 4], ['three', 3]] as const
const NTH = ['first', 'second']

interface Box { left: number, right: number, top: number, bottom: number }
/** A card as a browser drew it: its own box, the box of each egg's picture, and how many of those pictures have not arrived. */
interface Drawn { card: Box, eggs: Box[], waiting: number }

/** Two eggs whose tops are no further apart than this stand in one row. */
const ONE_ROW = 2
/** What a box may reach past another before it counts: a browser lays boxes out in fractions of a pixel. */
const SLACK = 0.5

/** What is wrong with the eggs of a card whose bird holds `limit` eggs, in sentences. Nothing for a card that is right. */
function faults(limit: number, { card, eggs }: Drawn): string[] {
  const found: string[] = []
  if (eggs.length !== limit) found.push(`the card draws ${eggs.length} eggs for a bird that holds ${limit}`)
  eggs.forEach((egg, at) => {
    if (egg.right - egg.left < 1 || egg.bottom - egg.top < 1) found.push(`egg ${at + 1} takes no room`)
    if (egg.left < card.left - SLACK || egg.right > card.right + SLACK || egg.top < card.top - SLACK || egg.bottom > card.bottom + SLACK)
      found.push(`egg ${at + 1} reaches out of the card`)
  })
  const rows: Box[][] = []
  for (const egg of [...eggs].sort((a, b) => a.top - b.top)) {
    const row = rows.find(row => Math.abs(row[0].top - egg.top) <= ONE_ROW)
    if (row) row.push(egg)
    else rows.push([egg])
  }
  rows.forEach((row, at) => {
    if (row.length > 2) found.push(`row ${at + 1} holds ${row.length} eggs`)
  })
  eggs.forEach((egg, at) => eggs.slice(at + 1).forEach((other, further) => {
    const wide = Math.min(egg.right, other.right) - Math.max(egg.left, other.left)
    const high = Math.min(egg.bottom, other.bottom) - Math.max(egg.top, other.top)
    if (wide > SLACK && high > SLACK) found.push(`egg ${at + 1} lies over egg ${at + further + 2}`)
  }))
  return found
}

const drawn = (card: Locator): Promise<Drawn> => card.evaluate(element => {
  const box = (of: Element) => {
    const b = of.getBoundingClientRect()
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }
  }
  const pictures = [...element.querySelectorAll<HTMLImageElement>('.eggs .egg img')]
  return { card: box(element), eggs: pictures.map(box), waiting: pictures.filter(picture => !picture.complete || !picture.naturalWidth).length }
})

/**
 * The eggs of a card once they stand where they stay: an egg takes no room until its picture is
 * here, so the pictures are waited for, and then two frames in which the card is laid out with them.
 */
async function eggsOf(card: Locator, where: string): Promise<Drawn> {
  await expect(card, `${where}: the card is drawn once`).toHaveCount(1)
  await expect.poll(async () => (await drawn(card)).waiting, `${where}: the eggs' pictures that have not arrived`).toBe(0)
  await card.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return drawn(card)
}

/** A name as `birdTile` takes it: that helper reads its name as a pattern. */
const asPattern = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

for (const [word, limit] of EGGS) {
  NTH.forEach((nth, at) => {
    test(`a card with ${word} eggs lays them two to a row, in the list and on its page: the ${nth} such card`, async ({ page }) => {
      const bird = BIRDS.filter(card => card.eggs === limit)[at]
      expect(bird, `the build's card data has a ${nth} bird that holds ${limit} eggs`).toBeTruthy()

      await start(page)
      await searchBox(page).fill(bird.name)
      const tile = birdTile(page, asPattern(bird.name))
      await expect(tile, `the list shows the tile of ${bird.name} (card ${bird.id}) once`).toHaveCount(1)
      const inList = await eggsOf(tile.locator('app-bird-card'), `${bird.name} (card ${bird.id}) in the list`)
      // A card that is wrong in the list is read on its page all the same, so that one run names both places.
      expect.soft(faults(limit, inList), `the eggs of ${bird.name} (card ${bird.id}) in the list`).toEqual([])

      await tile.locator('mat-card').click()
      await shows(page, bird.id, { plate: bird.id in PLATES })
      const onPage = await eggsOf(page.locator('.card-page .sheet .card-content app-bird-card'), `${bird.name} (card ${bird.id}) on its page`)
      expect(faults(limit, onPage), `the eggs of ${bird.name} (card ${bird.id}) on its page`).toEqual([])
    })
  })
}

// The reading itself, on boxes that are made up: a card 200 by 300px whose eggs are 12 by 16px.
test('the reading of a card\'s eggs names a third egg in a row, an egg over another, an egg out of the card and an egg too few', () => {
  const card: Box = { left: 0, right: 200, top: 0, bottom: 300 }
  const egg = (left: number, top: number): Box => ({ left, right: left + 12, top, bottom: top + 16 })
  const twoToARow = [egg(20, 100), egg(40, 100), egg(20, 120), egg(40, 120), egg(20, 140), egg(40, 140)]
  expect(faults(6, { card, eggs: twoToARow, waiting: 0 })).toEqual([])
  expect(faults(5, { card, eggs: twoToARow.slice(0, 5), waiting: 0 })).toEqual([])
  // Two eggs of one row that a browser put a pixel and a half apart in height are still one row.
  expect(faults(3, { card, eggs: [egg(20, 100), egg(40, 101.5), egg(20, 120)], waiting: 0 })).toEqual([])

  const threeToARow = [egg(20, 100), egg(34, 100), egg(48, 100), egg(20, 120), egg(34, 120), egg(48, 120)]
  expect(faults(6, { card, eggs: threeToARow, waiting: 0 })).toEqual(['row 1 holds 3 eggs', 'row 2 holds 3 eggs'])
  // A third egg that stands a pixel lower than the two before it is in their row all the same.
  expect(faults(3, { card, eggs: [egg(20, 100), egg(34, 100), egg(48, 101)], waiting: 0 })).toEqual(['row 1 holds 3 eggs'])
  expect(faults(2, { card, eggs: [egg(20, 100), egg(26, 108)], waiting: 0 })).toEqual(['egg 1 lies over egg 2'])
  expect(faults(2, { card, eggs: [egg(20, 100), egg(195, 100)], waiting: 0 })).toEqual(['egg 2 reaches out of the card'])
  expect(faults(2, { card, eggs: [egg(20, 100), egg(40, 290)], waiting: 0 })).toEqual(['egg 2 reaches out of the card'])
  expect(faults(4, { card, eggs: twoToARow.slice(0, 3), waiting: 0 })).toEqual(['the card draws 3 eggs for a bird that holds 4'])
  expect(faults(1, { card, eggs: [{ left: 20, right: 20, top: 100, bottom: 100 }], waiting: 0 })).toEqual(['egg 1 takes no room'])
})
