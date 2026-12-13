import { Page } from '@playwright/test'
import { test, expect, tiles, firstPage } from './fixtures'

// A tile of the list is its card (src/app/display/). The card prints its name, and until December
// 2026 a line under the card said the name a second time in a window narrower than 660px: a tile
// was then taller than its card by that line, 24px for a name of one line and 42px for one of two,
// and two rows of cards stood 36 to 54px apart. The line is gone at every width. What a press
// opens holds the card's place and nothing else, the tile ends where the card ends, and the card's
// name is the control's name for a screen reader, once. Two rows then stand apart by the list's own
// room alone, which under 660px is wider than the room between two cards of a row, so that a row
// reads as a row.
//
// The file is red on a build whose tile has the line under its card.

/** Each size of window, with the room between two rows there and between two cards of a row. */
const SIZES = [
  { width: 390, height: 844, rows: 16, cards: 10 },
  { width: 520, height: 900, rows: 16, cards: 10 },
  // The filters stand open beside the list: four cards in a row, as before.
  { width: 1280, height: 800, rows: 18, cards: 16 },
] as const
const LISTS = [
  ['birds', './', 'app-bird-card'],
  ['hummingbirds', './?kind=hummingbird', 'app-hummingbird-card'],
  ['bonus cards', './?kind=bonus', 'app-bonus-card'],
] as const

/** Every tile of the list: what its control holds and says, and where the tile, the control and the card lie. */
const stand = (page: Page) => page.evaluate(() => {
  const grid = document.querySelector('.card-grid')
  const style = getComputedStyle(grid)
  return {
    rowGap: parseFloat(style.rowGap),
    columnGap: parseFloat(style.columnGap),
    tiles: [...grid.querySelectorAll('.card-tile')].map(tile => {
      const opens = tile.querySelector('mat-card')
      const card = tile.querySelector('.card-face').getBoundingClientRect()
      const within = tile.getBoundingClientRect()
      const control = opens.getBoundingClientRect()
      return {
        said: opens.getAttribute('aria-label'),
        role: opens.getAttribute('role'),
        // What the control holds: its elements, and any text that stands in it beside them.
        holds: [...opens.children].map(child => child.className),
        words: [...opens.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent.trim()).join(''),
        card: opens.querySelector('.card-face')?.firstElementChild?.localName ?? null,
        // Any element of the tile that ends under the card's foot.
        under: [...tile.querySelectorAll('*')].filter(part => {
          const box = part.getBoundingClientRect()
          return box.height > 0 && box.bottom > card.bottom + 0.5
        }).map(part => part.localName + (part.className ? `.${part.className}` : '')),
        tileFoot: within.bottom - card.bottom,
        controlFoot: control.bottom - card.bottom,
        top: card.top, foot: card.bottom, left: card.left, right: card.right,
      }
    }),
  }
})

for (const { width, height, rows, cards } of SIZES) {
  for (const [kind, at, element] of LISTS) {
    const title = `at ${width}x${height} a tile of the ${kind} ends where its card ends, what a press opens holds the card alone, `
      + `and two rows stand ${rows}px apart`
    test(title, async ({ page, isMobile }) => {
      test.skip(isMobile !== (width < 500), 'the phone\'s size in the phone project, the others in the desktop project')
      await page.setViewportSize({ width, height })
      await page.goto(at)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(tiles(page).first().locator(element)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)

      const list = await stand(page)
      expect(list.tiles.length, 'tiles in the list').toBe(firstPage(page))
      for (const tile of list.tiles) {
        // The control: a button named after the card, which holds the card's place and nothing else.
        expect(tile.role, `${tile.said}: what its control is`).toBe('button')
        expect(tile.said.length, `a name (${tile.said})`).toBeGreaterThan(1)
        expect(tile.holds, `${tile.said}: what its control holds`).toEqual(['card-face'])
        expect(tile.words, `${tile.said}: words in its control beside the card`).toBe('')
        expect(tile.card, `${tile.said}: the card in its place`).toBe(element)
        // The tile is exactly as tall as the card: nothing of it stands under the card's foot.
        expect(Math.abs(tile.tileFoot), `${tile.said}: from its card's foot to its tile's foot`).toBeLessThan(0.05)
        expect(Math.abs(tile.controlFoot), `${tile.said}: from its card's foot to its control's foot`).toBeLessThan(0.05)
        expect(tile.under, `${tile.said}: what of its tile ends under its card`).toEqual([])
      }
      // Each name once among what a screen reader is told of the list.
      for (const tile of list.tiles.slice(0, 4))
        await expect(page.locator('.card-grid').getByRole('button', { name: tile.said, exact: true })).toHaveCount(1)

      // The rows, by the cards' tops, and the room between each row and the next: the list's own
      // room between two rows and nothing more, which is wider than the room between two cards.
      const tops = [...new Set(list.tiles.map(tile => Math.round(tile.top * 10) / 10))].sort((one, other) => one - other)
      expect(tops.length, 'rows of cards').toBeGreaterThan(2)
      const row = (top: number) => list.tiles.filter(tile => Math.abs(tile.top - top) < 0.5)
      for (const [index, top] of tops.slice(0, -1).entries()) {
        const foot = Math.max(...row(top).map(tile => tile.foot))
        expect(tops[index + 1] - foot, `between row ${index + 1} and row ${index + 2}`).toBeCloseTo(rows, 1)
      }
      const firstRow = row(tops[0]).sort((one, other) => one.left - other.left)
      expect(firstRow.length, 'cards in the first row').toBeGreaterThan(1)
      expect(firstRow[1].left - firstRow[0].right, 'between two cards of a row').toBeCloseTo(cards, 1)
      expect(list.rowGap, 'the room between two rows is wider than the room between two cards of a row').toBeGreaterThan(list.columnGap)
    })
  }
}
