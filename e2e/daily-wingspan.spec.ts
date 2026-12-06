import { Page } from '@playwright/test'
import { ZONE, answerOf, atRest, guess, guessBox, openDaily, rows, wrongGuessThat } from './daily'
import { test, expect } from './fixtures'

// The three numbers of a guess's row: the points under the feather, the eggs under the egg and the
// wingspan under the wings. The wings are a flat picture, five times as wide as they are high, and
// while their box was as high as they are the wingspan's number stood a third of a line above the
// other two. The box is as high as the feather and the egg now, so the three numbers are on one
// line, in every state a tile can be in and with a wingspan of three figures.

test.use(ZONE)

const SPAN = Number(answerOf().Wingspan)
const wide = (bird: { Wingspan: string | number }) => Number(bird.Wingspan)
/** One guess for each thing the wingspan's tile can say, with the mark it then shows. */
const STATES: [string, string, (bird: { Wingspan: string | number }) => boolean][] = [
  ['a match', '=', bird => wide(bird) === SPAN],
  ['close, the day\'s bird\'s is larger', '↑', bird => wide(bird) < SPAN && SPAN - wide(bird) <= 10],
  ['close, the day\'s bird\'s is smaller', '↓', bird => wide(bird) > SPAN && wide(bird) - SPAN <= 10],
  ['far, the day\'s bird\'s is larger', '↑↑', bird => SPAN - wide(bird) > 10],
  ['far, the day\'s bird\'s is smaller, in three figures', '↓↓', bird => wide(bird) >= 190],
]
const NUMBERS = ['points', 'eggs', 'wingspan']

interface Stand { tile: number, top: number, baseline: number, size: number, lines: number, says: string, mark: string, symbols: number }

/** How the numbers of the newest row stand: each one's tile, its baseline, and the box of the symbols over it. */
const stand = (page: Page): Promise<Record<string, Stand>> => rows(page).first().evaluate((row, keys) => {
  const round = (number: number) => Math.round(number * 100) / 100
  const frame = row.querySelector('.row').getBoundingClientRect()
  return Object.fromEntries(keys.map(key => {
    const face = row.querySelector(`.face.${key}`)
    const tile = face.closest('app-daily-tile')
    const text = face.querySelector<HTMLElement>('.text')
    // The baseline of the number: where an empty inline box put after it stands.
    const probe = document.createElement('span')
    probe.style.cssText = 'display:inline-block;width:0;height:0'
    text.appendChild(probe)
    const baseline = probe.getBoundingClientRect().bottom
    probe.remove()
    const size = parseFloat(getComputedStyle(text).fontSize)
    return [key, {
      tile: round(tile.getBoundingClientRect().height),
      top: round(tile.getBoundingClientRect().top - frame.top),
      baseline: round(baseline - frame.top),
      size,
      lines: Math.round(text.getBoundingClientRect().height / (size * 1.1)),
      says: text.textContent,
      mark: tile.querySelector('.mark').textContent,
      symbols: round(face.querySelector('.icons').getBoundingClientRect().height),
    }]
  }))
}, NUMBERS)

for (const [width, height, phone] of [[320, 700, true], [390, 844, true], [1280, 800, false]] as const) {
  test(`at ${width}px the wingspan's number stands on the line of the points and the eggs, in every state of its tile`, async ({
    page, isMobile,
  }) => {
    test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
    await page.setViewportSize({ width, height })
    await openDaily(page)
    for (const [state, mark, shows] of STATES) {
      await guess(page, wrongGuessThat(shows))
      await guessBox(page).blur()
      await atRest(page)
      const { points, eggs, wingspan } = await stand(page)
      expect(wingspan.mark, `${state}: the tile's mark`).toBe(mark)
      const lines = [points.baseline, eggs.baseline, wingspan.baseline]
      expect(Math.max(...lines) - Math.min(...lines), `${state}: the three baselines ${lines.join(', ')}`).toBeLessThanOrEqual(0.5)
      const tiles = [points.tile, eggs.tile, wingspan.tile]
      expect(Math.max(...tiles) - Math.min(...tiles), `${state}: the three tiles' heights ${tiles.join(', ')}`).toBeLessThanOrEqual(0.5)
      expect([points.top, eggs.top], `${state}: the three tiles start on one line`).toEqual([wingspan.top, wingspan.top])
      // The number is as large as its neighbours' and on one line; the symbols' boxes are one height.
      expect(wingspan.size, `${state}: the size of the wingspan's number`).toBe(points.size)
      expect(wingspan.lines, `${state}: "${wingspan.says}" on one line`).toBe(1)
      expect([points.symbols, eggs.symbols], `${state}: the boxes of the feather, the egg and the wings`)
        .toEqual([wingspan.symbols, wingspan.symbols])
    }
    expect((await stand(page)).wingspan.says).toMatch(/^\d{3}$/)
    await expect(rows(page)).toHaveCount(STATES.length)
  })
}
