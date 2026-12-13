import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { TODAY, ZONE, answerOf, at, atRest, drawn as hasDrawn, guess, guessBox, openDaily, reveal, rows, wrongGuesses } from './daily'
import { test, expect, birdTile, tiles } from './fixtures'

// The reveal of a finished game draws the day's bird as its card: the component the list draws a
// card with, at a size of its own. Held here: that it is that card and whole at every width, that
// nothing of it is on the page or asked for before the game is over, that the page stands still
// while it arrives, and that the text a game shares is what it was before the card.

test.use(ZONE)

const ANSWER = answerOf()
const NAME = ANSWER['Common name']
const ADDRESS = 'https://navarog.github.io/wingsearch/birdle'
const card = (page: Page) => reveal(page).locator('.card')
// The picture a visitor who has chosen no "Bird display" is shown of the day's bird: its historical
// plate where the site has one (the index the site reads says so), and its silhouette otherwise.
const WITH_PLATE: Record<string, boolean> =
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'extra-assets.json'), 'utf8')).plates
const PICTURE = `/assets/cards/${WITH_PLATE[ANSWER.id] ? 'birds-plates' : 'birds'}/${ANSWER.id}.webp`

/** Ends the game in one of its three ways, after `wrong` wrong guesses. */
async function finish(page: Page, how: 'win' | 'loss' | 'give-up') {
  if (how === 'win') {
    for (const name of wrongGuesses(2)) await guess(page, name)
    await guess(page, NAME)
  } else if (how === 'loss') {
    for (const name of wrongGuesses(8)) await guess(page, name)
  } else {
    await guess(page, wrongGuesses(1)[0])
    await page.locator('.give-up').click()
    await page.locator('.give-yes').click()
  }
  await expect(reveal(page).locator('.result')).toHaveText({ win: 'Solved in 3!', loss: 'Out of guesses', 'give-up': 'Not this time' }[how])
}

// The text is the game's rows as squares, under the puzzle's name, number and count, and the
// puzzle's address. These are the texts the same three games shared before the reveal drew a card
// (read from a build of the commit before); they hold as long as the eight birds guessed here keep
// their values, and a change of the card data that moves a square is corrected here by hand.
const SHARED = {
  win: ['Birdle #8 3/8', '🟩⬛⬛⬛⬛🟩🟩', '⬛⬛⬛⬛⬛⬛🟩', '🟩🟩🟩🟩🟩🟩🟩', ADDRESS],
  loss: ['Birdle #8 X/8', '🟩⬛⬛⬛⬛🟩🟩', '⬛⬛⬛⬛⬛⬛🟩', '🟨⬛⬛⬛🟩⬛🟩', '⬛⬛⬛⬛⬛🟨🟩', '🟩🟨⬛⬛⬛🟨⬛', '🟩⬛⬛⬛⬛🟩🟩', '⬛🟨⬛🟨🟩⬛⬛',
    '🟩⬛⬛🟨🟩🟩🟩', ADDRESS],
  'give-up': ['Birdle #8 X/8', '🟩⬛⬛⬛⬛🟩🟩', ADDRESS],
}
for (const how of ['win', 'loss', 'give-up'] as const) {
  test(`a ${how} shares the text it always shared, with nothing of the bird in it`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    expect(TODAY).toBe(8)
    await openDaily(page)
    await finish(page, how)
    await reveal(page).locator('button.share').click()
    await expect(reveal(page).locator('.share-note')).toHaveText('Copied. Paste it wherever you like.')
    const text = await page.evaluate(() => navigator.clipboard.readText())
    expect(text).toBe(SHARED[how].join('\n'))
    // Not the bird's name, its Latin name, its id or the address of its picture or card.
    for (const part of [NAME, ...NAME.split(/[\s'-]+/).filter(word => word.length > 3), ANSWER['Scientific name'], String(ANSWER.id), '.webp',
      'assets', 'card/']) expect(text.toLowerCase(), `"${part}" in the shared text`).not.toContain(part.toLowerCase())
  })
}

test('the reveal draws the day\'s bird as the card the list draws for it', async ({ page, context }) => {
  await openDaily(page)
  await finish(page, 'win')
  await atRest(page)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  /** A card as its component drew it, without the sizes its texts were fitted to, and what it is painted with. */
  const drawn = (bird: ReturnType<Page['locator']>) => bird.evaluate(element => ({
    parts: element.innerHTML.replace(/ style="[^"]*"/g, '').replace(/<!--[^>]*-->/g, ''),
    text: (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
    painted: getComputedStyle(element.querySelector('.content-wrapper')).backgroundImage,
    symbols: [...element.querySelectorAll('img')]
      .map(picture => `${picture.getAttribute('src')} ${picture.complete && picture.naturalWidth > 0}`),
    // The text a card takes from the box it stands in, where it sets none of its own.
    inherits: ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align']
      .map(name => `${name}: ${getComputedStyle(element).getPropertyValue(name)}`),
    // Where every part stands on the card: its box, counted from the card's corner.
    places: [...element.querySelectorAll('*')].map(part => {
      const [frame, box] = [element.getBoundingClientRect(), part.getBoundingClientRect()]
      return {
        part: [`${part.tagName.toLowerCase()}.${part.getAttribute('class') ?? ''}`, part.getAttribute('src')].filter(Boolean).join(' '),
        left: box.left - frame.left, top: box.top - frame.top, width: box.width, height: box.height,
      }
    }),
    size: { width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height },
  }))
  const inTheReveal = await drawn(card(page).locator('app-bird-card'))
  // What the card says: the bird's values, in the card's own words.
  expect(inTheReveal.text.toUpperCase()).toContain(NAME.toUpperCase())
  expect(inTheReveal.text).toContain(ANSWER['Scientific name'])
  expect(inTheReveal.text).toContain(`${ANSWER.Wingspan}cm`)
  expect(inTheReveal.painted).toContain(PICTURE)
  expect(inTheReveal.symbols.length).toBeGreaterThan(5)
  expect(inTheReveal.symbols.filter(symbol => !symbol.endsWith(' true')), 'symbols of the card that did not arrive').toEqual([])
  // The words around the card are the reveal's own, as they were.
  await expect(reveal(page).locator('.kicker')).toHaveText('Today\'s bird')
  await expect(reveal(page).locator('.name')).toHaveText(NAME)
  await expect(reveal(page).locator('.latin')).toHaveText(ANSWER['Scientific name'])
  await expect(reveal(page).locator('.actions button')).toHaveText(['Share', 'Your results'])
  await expect(reveal(page).locator('.next')).toHaveText(/^Next bird in \d+ h \d+ min$/)

  // The same bird on the list, in a second tab of the same browser: the same card, part for part.
  const list = await context.newPage()
  await list.goto(`./?find=${encodeURIComponent(NAME)}`)
  await expect(birdTile(list, NAME)).toHaveCount(1)
  await expect(tiles(list)).toHaveCount(1)
  await list.waitForLoadState('networkidle')
  // The tile is made as large as the reveal's card (a tile is two pixels taller than the card in
  // it), so that the two cards can be laid one over the other.
  const { width, height } = inTheReveal.size
  await list.addStyleTag({ content: `.card-grid { grid-template-columns: ${width}px !important }
    .card-tile { aspect-ratio: auto !important; height: ${height + 2}px !important }` })
  const tile = birdTile(list, NAME).locator('app-bird-card')
  await expect.poll(() => tile.evaluate(element => element.getBoundingClientRect().height)).toBeCloseTo(height, 1)
  await list.evaluate(() => document.fonts.ready)
  await list.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 100)))))
  const onTheList = await drawn(tile)
  expect({ ...inTheReveal, places: [] }).toEqual({ ...onTheList, places: [] })
  // And every part at its place, to half a pixel. The card puts its wingspan's symbol against the
  // nearest box above it that has a place of its own, and counts the room between some of its
  // parts in the text size of the box it stands in: in a box that gave it neither, as a tile
  // does, the symbol stood beside the card and the eggs a few pixels higher than on the list.
  expect(inTheReveal.places.map(place => place.part)).toEqual(onTheList.places.map(place => place.part))
  const moved = inTheReveal.places.flatMap((place, index) => (['left', 'top', 'width', 'height'] as const)
    .filter(side => Math.abs(place[side] - onTheList.places[index][side]) > 0.5)
    .map(side => `${place.part}: ${side} ${place[side].toFixed(1)} in the reveal, ${onTheList.places[index][side].toFixed(1)} on the list`))
  expect(moved, 'parts of the card that are not where the list\'s card has them').toEqual([])
  // Every symbol is on the card.
  const beside = inTheReveal.places.filter(place => place.part.startsWith('img.') && (place.left < -0.5 || place.top < -0.5
    || place.left + place.width > width + 0.5 || place.top + place.height > height + 0.5)).map(place => place.part)
  expect(beside, 'symbols that reach out of the card').toEqual([])
  await list.close()
})

// How wide the card is, and that it is whole: 60% of a phone's screen and at most 250px (192px on
// a screen 320px wide, 234px at 390px), and 280px from 700px, where it stands beside the words.
const SIZES: [number, number, boolean, number][] = [
  [320, 700, true, 192], [390, 844, true, 234], [768, 900, false, 280], [1280, 800, false, 280],
]
for (const [width, height, phone, wide] of SIZES) {
  for (const how of ['win', 'give-up'] as const) {
    test(`at ${width}px the card of a ${how} is whole, ${wide}px wide, with nothing over it and nothing under it`, async ({ page, isMobile }) => {
      test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
      await page.setViewportSize({ width, height })
      await openDaily(page)
      await finish(page, how)
      await atRest(page)
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => document.fonts.ready)

      const scrolls = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(scrolls, 'the page is no wider than the screen').toBeLessThanOrEqual(width)
      const box = await card(page).evaluate(element => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x, y, width, height }
      })
      expect(Math.round(box.width)).toBe(wide)
      expect(box.height / box.width, 'the shape of a card of the list').toBeCloseTo(43 / 28, 2)
      expect(box.x, 'the card\'s left edge').toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, 'the card\'s right edge').toBeLessThanOrEqual(width)

      const found = await card(page).evaluate(element => {
        const frame = element.getBoundingClientRect()
        const inside = (box: DOMRect) => box.left >= frame.left - 0.5 && box.right <= frame.right + 0.5
          && box.top >= frame.top - 0.5 && box.bottom <= frame.bottom + 0.5
        // Every part of the card that holds a text or a symbol is inside the card.
        const PARTS = '.title-border, .grey-square, .left-column > *, .right-column > *, .power-row, .footer > *'
        const out = [...element.querySelectorAll(PARTS)]
          .filter(part => part.getBoundingClientRect().width && !inside(part.getBoundingClientRect()))
          .map(part => `${part.className} reaches out of the card`)
        // A text that does not fit its own box.
        const cut = [...element.querySelectorAll<HTMLElement>('.title, .scientific, .power .text, .flavor, .wingspan-value, .points')]
          .filter(part => part.scrollWidth > part.clientWidth + 1 || part.scrollHeight > part.clientHeight + 1)
          .map(part => `${part.className}: ${part.scrollWidth}x${part.scrollHeight} in ${part.clientWidth}x${part.clientHeight}`)
        // Nothing is drawn over the card: a grid of points across it, each of which is the card's.
        element.scrollIntoView({ block: 'center', behavior: 'instant' })
        const now = element.getBoundingClientRect()
        const covered: string[] = []
        for (let column = 1; column < 6; column++) for (let line = 1; line < 8; line++) {
          const [x, y] = [now.left + now.width * column / 6, now.top + now.height * line / 8]
          if (y < 0 || y >= innerHeight) continue
          const hit = document.elementFromPoint(x, y)
          if (!hit || !element.contains(hit))
            covered.push(`${Math.round(x)},${Math.round(y)}: ${hit?.tagName.toLowerCase()}.${hit?.className}`)
        }
        // And the card is over nothing: no other part of the reveal shares a pixel with it.
        const under = [...element.closest('.reveal').querySelectorAll('.result, .about > *')].filter(part => {
          const box = part.getBoundingClientRect()
          return box.width && box.height && box.left < now.right && box.right > now.left && box.top < now.bottom && box.bottom > now.top
        }).map(part => `${part.className} lies under the card`)
        const sizes = [...element.querySelectorAll<HTMLElement>('.title, .scientific, .power .text, .flavor, .wingspan-value')]
          .map(part => parseFloat(getComputedStyle(part.querySelector('span') ?? part).fontSize))
        return { out, cut, covered, under, smallest: Math.min(...sizes) }
      })
      expect(found.out).toEqual([])
      expect(found.covered).toEqual([])
      expect(found.under).toEqual([])
      // Nothing on the card is set smaller than the smallest the card's own fitting allows.
      expect(found.smallest, 'the smallest text on the card, in px').toBeGreaterThanOrEqual(7)
      // The rows of the game follow the reveal, under it.
      const [revealBox, rowsBox] = [await reveal(page).locator('.reveal').boundingBox(), await page.locator('ol.rows').boundingBox()]
      expect(rowsBox.y, 'the rows start under the reveal').toBeGreaterThanOrEqual(revealBox.y + revealBox.height)
    })
  }
}

// Until the last guess the page holds no card and has asked for nothing of the day's bird; the
// card is made, and its picture asked for, by the reveal.
test('nothing of the card is on the page or asked for before the game is over', async ({ page, guard }) => {
  const ofTheBird = new RegExp(`/assets/cards/birds[^/]*/${ANSWER.id}\\.webp`)
  await openDaily(page)
  for (const name of wrongGuesses(4)) await guess(page, name)
  await page.locator('button.hint').click()
  await guessBox(page).fill(NAME.slice(0, 2))
  await atRest(page)
  await page.waitForLoadState('networkidle')
  await expect(page.locator('app-bird-card')).toHaveCount(0)
  await expect(page.locator('app-daily-reveal')).toHaveCount(0)
  const held = await page.locator('app-daily-page').evaluate(puzzle => puzzle.innerHTML + (puzzle as HTMLElement).innerText)
  for (const part of [ANSWER['Scientific name'], `/${ANSWER.id}.webp`, `card/${ANSWER.id}`, `daily-open-${ANSWER.id}`])
    expect(held, `"${part}" on the page before the end`).not.toContain(part)
  // The name is on the page only as a bird the box lists for the two letters typed, among others.
  // The page puts that list away when it next draws, a moment after the box is emptied and not
  // within the key: read before that, the page still holds the list of the two letters.
  await guessBox(page).fill('')
  await hasDrawn(page)
  expect(await page.locator('app-daily-page').evaluate(puzzle => puzzle.innerHTML)).not.toContain(NAME)
  expect(guard.requests.filter(url => ofTheBird.test(url)), 'requests for the day\'s bird\'s picture before the end').toEqual([])
  const before = guard.requests.length

  await guess(page, NAME)
  await expect(card(page).locator('app-bird-card .title')).toHaveText(NAME)
  await page.waitForLoadState('networkidle')
  const atTheEnd = guard.requests.slice(before).filter(url => ofTheBird.test(url))
  expect(atTheEnd.length, 'requests for the bird\'s picture at the end').toBeGreaterThan(0)
})

// The reveal takes the guess box's place, and the card has its room from the first moment: its
// picture, its symbols and its fonts arrive later and move nothing. Each part's place is read in
// every frame from the one the reveal is first in, by the layout's own numbers, which a movement
// that only draws a part elsewhere for a moment (the card rises as it arrives) does not change.
for (const motion of ['no-preference', 'reduce'] as const) {
  test(`the page stands still while the reveal arrives${motion === 'reduce' ? ', and nothing moves for a visitor who asked for reduced motion' : ''}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion })
    await openDaily(page)
    for (const name of wrongGuesses(2)) await guess(page, name)
    await atRest(page)
    await page.evaluate(() => {
      const places: Record<string, string>[] = []
      const moving: number[] = []
      const top = (element: HTMLElement) => {
        let y = 0
        for (let part = element; part; part = part.offsetParent as HTMLElement) y += part.offsetTop
        return y
      }
      const read = () => {
        const reveal = document.querySelector<HTMLElement>('app-daily-reveal .reveal')
        if (reveal) {
          const place = (selector: string) => {
            const part = document.querySelector<HTMLElement>(selector)
            return `${top(part)} ${part.offsetLeft} ${part.offsetWidth} ${part.offsetHeight}`
          }
          places.push({
            reveal: place('app-daily-reveal .reveal'), card: place('app-daily-reveal .card'), about: place('app-daily-reveal .about'),
            share: place('app-daily-reveal button.share'), rows: place('ol.rows'), firstRow: place('app-daily-row .row'),
            page: `${document.documentElement.scrollHeight} ${Math.round(scrollY)}`,
          })
          moving.push(document.getAnimations().length)
        }
        requestAnimationFrame(read)
      }
      requestAnimationFrame(read)
      Object.assign(window, { places, moving })
    })
    await guess(page, NAME)
    await expect(card(page).locator('app-bird-card .title')).toHaveText(NAME)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await atRest(page)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const { places, moving } = await page.evaluate(() => {
      const read = window as unknown as { places: Record<string, string>[], moving: number[] }
      return { places: read.places, moving: read.moving }
    })
    expect(places.length, 'frames with the reveal on the page').toBeGreaterThan(3)
    for (const part of Object.keys(places[0]))
      expect([...new Set(places.map(place => place[part]))], `the places of "${part}" over ${places.length} frames`).toHaveLength(1)
    if (motion === 'reduce') expect(Math.max(...moving), 'movements running in any frame').toBe(0)
    else expect(Math.max(...moving), 'the reveal arrives with a movement').toBeGreaterThan(0)
    await expect(rows(page)).toHaveCount(3)
  })
}

test('a finished game loaded again shows the same reveal, there at once', async ({ page }) => {
  const shown = () => reveal(page).evaluate(element => ({
    text: (element as HTMLElement).innerText.replace(/Next bird in .*/, ''),
    card: element.querySelector('app-bird-card').innerHTML.replace(/ style="[^"]*"/g, ''),
    painted: getComputedStyle(element.querySelector('.content-wrapper')).backgroundImage,
  }))
  await openDaily(page, at(TODAY, '09:00:00'))
  await finish(page, 'give-up')
  await atRest(page)
  await page.evaluate(() => document.fonts.ready)
  const first = await shown()
  // The text as it is drawn: the reveal's title is set in capitals.
  expect(first.text).toMatch(/Not this time/i)
  await page.reload()
  await expect(card(page).locator('app-bird-card .title')).toHaveText(NAME)
  await atRest(page)
  await page.evaluate(() => document.fonts.ready)
  expect(await shown()).toEqual(first)
  // Loaded again, the reveal is there at once: it does not arrive a second time.
  await expect(reveal(page).locator('.reveal')).not.toHaveClass(/arriving/)
})
