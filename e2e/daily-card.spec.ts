import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { DAILY_TITLE } from '../src/app/daily/daily-route'
import {
  TODAY, ZONE, answerOf, at, atRest, birdNamed, guess, guessBox, openDaily, reveal, rows, stored, wrongGuessThat, wrongGuesses,
} from './daily'
import { test, expect, expectPath, tabToBack, tiles } from './fixtures'

// A bird's card over Birdle. A guess's row has one button, the bird's picture with the name as
// its label, and once the game is over the day's bird is drawn as its card, which is a button too.
// Either opens the page the list opens for a card, over the puzzle: the address stays the
// puzzle's, and the open card is one more entry of the history, told by a mark in its state. Its
// bar is the bar every card's page has, and "Back" in it, Escape and the browser's Back lead to
// the puzzle as it was (way-back.spec.ts walks the three from every place a card is opened). The
// guard of fixtures.ts is on every page, so each test also fails on an error, a failed request or
// a request to another host.

test.use(ZONE)

const ANSWER = answerOf()
const NAME = ANSWER['Common name']

const cardPage = (page: Page) => page.locator('.card-page-panel')
/** The button of a bird's row, by the name a screen reader says. */
const opener = (page: Page, bird: string) => rows(page).getByRole('button', { name: `Open the card of ${bird}`, exact: true })
/** The day's bird's card in the reveal, which is a button of the same name. */
const revealCard = (page: Page) => reveal(page).getByRole('button', { name: `Open the card of ${NAME}`, exact: true })

/** The card's page is open and whole, for this bird. */
async function expectCard(page: Page, bird: string) {
  await expect(cardPage(page).locator('h1')).toHaveText(bird)
  await expect(cardPage(page).locator('.card-page')).not.toHaveClass(/arriving/)
  // A dialog opens at four fifths of its size and grows for 150 ms.
  await expect(page.locator('.mat-mdc-dialog-surface')).toHaveCSS('transform', 'none')
}

const expectNoCard = (page: Page) => expect(cardPage(page)).toHaveCount(0)

/**
 * The bar of the open card has one way out, "Back", which does not say where it leads: nothing in the
 * bar names the puzzle. Its other controls are the pair of a bird's page and, in a window from 860px
 * wide, the link to the list.
 */
async function expectOneBack(page: Page) {
  const bar = cardPage(page).locator('app-card-page-bar')
  const wide = page.viewportSize().width >= 860
  await expect(bar.getByRole('button')).toHaveText(['Back', 'Card', 'Bird'])
  await expect(bar.locator(':is(button, a, [role="button"], [tabindex]):visible')).toHaveCount(wide ? 4 : 3)
  await expect(bar.getByRole('link')).toHaveCount(wide ? 1 : 0)
  await expect(bar).not.toContainText('Birdle')
  await expect(bar).not.toContainText('All cards')
}

/**
 * What is laid over the page while a card is open: the `innerHTML` of a copy of it in which each
 * tag's attributes were put in the order of their names, so everything `innerHTML` holds but that
 * order. `innerHTML` writes a tag's attributes in the order the element first had them, and that
 * order is not the page's alone: a browser writes an element's `style` down as an attribute only
 * when something first asks for its attributes. The dialog's is set by a script as the dialog is
 * made, a step before the page draws and gives the dialog its id and its role. So `style` stands
 * before those when something read the dialog's attributes in between, as the snapshot Playwright
 * takes for its trace after the click does when it comes before that drawing, and after them when
 * nothing did. The copy stands in a document of its own, which asks for no picture and runs nothing.
 */
const laidOver = (page: Page) => page.locator('.cdk-overlay-container').evaluate(overlay => {
  const copy = document.implementation.createHTMLDocument('').importNode(overlay, true)
  const inOrder = (within: ParentNode) => {
    for (const element of within.querySelectorAll('*')) {
      const attributes = [...element.attributes].sort((one, other) => Number(one.name > other.name) - Number(one.name < other.name))
      for (const attribute of attributes) element.removeAttributeNode(attribute)
      for (const attribute of attributes) element.setAttributeNode(attribute)
      if (element instanceof HTMLTemplateElement) inOrder(element.content)
    }
  }
  inOrder(copy)
  return copy.innerHTML
})

interface Place {
  /** Which entry of the tab's history the browser is on, and how many there are. */
  at: number
  of: number
  /** The bird the entry's state names, if it names one. */
  mark: number | null
  address: string
  title: string
}

/** Where the tab is in its history, by the browser's own account, and what its entry says. */
const place = (page: Page): Promise<Place> => page.evaluate(() => {
  const { navigation } = window as unknown as { navigation: { currentEntry: { index: number }, entries(): unknown[] } }
  return {
    at: navigation.currentEntry.index,
    of: navigation.entries().length,
    mark: (history.state as { birdleCard?: number } | null)?.birdleCard ?? null,
    address: location.pathname + location.search + location.hash,
    title: document.title,
  }
})

/** The game as the page shows it and as the browser keeps it: the rows with their clues, what is typed, the place on the page. */
const game = (page: Page) => page.evaluate(() => ({
  rows: [...document.querySelectorAll('app-daily-row .row')].map(row => row.getAttribute('aria-label')),
  tiles: [...document.querySelectorAll('app-daily-row app-daily-tile')].map(tile => `${tile.className.replace(/ng-\S+/g, '').trim()} ${tile.textContent.trim()}`),
  typed: document.querySelector<HTMLInputElement>('#daily-guess')?.value ?? null,
  count: document.querySelector('.count')?.textContent ?? null,
  result: document.querySelector('app-daily-reveal .result')?.textContent ?? null,
  next: document.querySelector('app-daily-reveal .next')?.textContent ?? null,
  squares: document.querySelector('app-daily-reveal .squares')?.innerHTML ?? null,
  scrolled: Math.round(scrollY),
  kept: localStorage.getItem('wingsearch.daily'),
  held: document.body.style.width,
}))

/** What has the keyboard: its tag, id and first class. */
const focused = (page: Page) => page.evaluate(() => {
  const element = document.activeElement
  return element ? `${element.tagName.toLowerCase()}${element.id ? '#' + element.id : ''}.${element.classList[0] ?? ''}` : null
})

test('a guess\'s row has one button, the picture and the name, that opens the bird\'s card: by tap or click, by the name, Enter and Space', async ({
  page, isMobile,
}) => {
  await openDaily(page)
  const [first, second, third] = wrongGuesses(3)
  for (const name of [first, second, third]) await guess(page, name)

  // One button a row, named after the bird; the clues are not in it.
  await expect(rows(page).getByRole('button')).toHaveCount(3)
  for (const name of [first, second, third]) {
    const button = opener(page, name)
    await expect(button).toHaveCount(1)
    await expect(button.locator('img.thumb')).toHaveCount(1)
    await expect(button.locator('app-daily-tile')).toHaveCount(0)
    const row = rows(page).filter({ has: page.getByRole('button', { name: `Open the card of ${name}`, exact: true }) })
    await expect(row.locator('label.name')).toHaveText(name)
    expect(await row.locator('label.name').evaluate((label: HTMLLabelElement) => label.control?.id)).toBe(await button.getAttribute('id'))
    await expect(row.locator('.tiles app-daily-tile')).toHaveCount(7)
    await expect(row.locator('a')).toHaveCount(0)
  }
  // The day's bird has no button anywhere before the game is over.
  await expect(page.getByRole('button', { name: `Open the card of ${NAME}` })).toHaveCount(0)

  const before = await place(page)
  // The picture, pressed the way the device presses.
  if (isMobile) await opener(page, first).tap()
  else await opener(page, first).click()
  await expectCard(page, first)
  await expect(page.locator('mat-dialog-container')).toBeFocused()
  await expectOneBack(page)
  // The address and the title are the puzzle's, on one more entry of the history.
  expect(await place(page)).toEqual({ ...before, at: before.at + 1, of: before.of + 1, mark: birdNamed(first).id })
  await page.goBack()
  await expectNoCard(page)
  expect(await place(page)).toEqual({ ...before, of: before.of + 1 })

  // The name.
  const name = rows(page).locator('label.name', { hasText: new RegExp(`^${second}$`) })
  if (isMobile) await name.tap()
  else await name.click()
  await expectCard(page, second)
  await page.goBack()
  await expectNoCard(page)

  // The keyboard: the button is one stop of the Tab key, after its row, and Enter and Space press it.
  await rows(page).filter({ has: page.locator(`#daily-open-${birdNamed(third).id}`) }).locator('.row').focus()
  await page.keyboard.press('Tab')
  await expect(opener(page, third)).toBeFocused()
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key)
    await expectCard(page, third)
    await page.keyboard.press('Escape')
    await expectNoCard(page)
    await expect(opener(page, third), `the keyboard after ${key} and Escape`).toBeFocused()
  }
  // The next stop is the next row, not the name or a clue.
  await page.keyboard.press('Tab')
  expect(await focused(page)).toBe('div.row')
  expect(await place(page)).toEqual({ ...before, of: before.of + 1 })
})

test('the row\'s button is large enough for a finger, shows where the keyboard is and that it can be pressed, and moves nothing', async ({
  page, isMobile,
}) => {
  await openDaily(page)
  for (const name of wrongGuesses(3)) await guess(page, name)
  await atRest(page)
  const button = rows(page).first().locator('button.open')
  const box = await button.boundingBox()
  expect(box.height, 'the height of the button').toBeGreaterThanOrEqual(44)
  expect(box.width, 'the width of the button').toBeGreaterThanOrEqual(44)
  // The button reaches the row's edge: a tap anywhere on the picture's side of the row is its.
  const row = await rows(page).first().locator('.row').boundingBox()
  expect([box.x, box.y, box.y + box.height].map(Math.round)).toEqual([row.x, row.y, row.y + row.height].map(Math.round))

  /** Every box of the list of guesses: a hover or a ring may change a colour and no place. */
  const boxes = () => page.locator('ol.rows').evaluate(list => [...list.querySelectorAll('*')].map(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x, y, width, height].map(number => Math.round(number * 100) / 100).join(' ')
  }))
  const still = await boxes()
  const look = () => button.evaluate(element => {
    const style = getComputedStyle(element)
    const name = getComputedStyle(element.closest('.row').querySelector('.name'))
    const ring = style.outlineStyle === 'none' ? 'none' : `${style.outlineStyle} ${style.outlineWidth}`
    return { ground: style.backgroundColor, ring, cursor: style.cursor, under: name.textDecorationThickness }
  })
  const plain = await look()
  expect(plain).toEqual({ ground: 'rgba(0, 0, 0, 0)', ring: 'none', cursor: 'pointer', under: '1px' })
  // The name is underlined all the time: a finger has no hover to learn from.
  expect(await rows(page).first().locator('.name').evaluate(name => getComputedStyle(name).textDecorationLine)).toBe('underline')

  // The keyboard on it: a ring inside the button's own box.
  await rows(page).first().locator('.row').focus()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  const ringed = await look()
  expect(ringed.ring).toBe('solid 3px')
  expect(ringed.under).toBe('2px')
  expect(await button.evaluate(element => getComputedStyle(element).outlineOffset)).toBe('-3px')
  expect(await boxes(), 'with the keyboard on the button').toEqual(still)
  await button.blur()

  if (!isMobile) {
    await button.hover()
    const hovered = await look()
    expect(hovered.ground, 'the button\'s ground under the pointer').not.toBe(plain.ground)
    expect(hovered.under).toBe('2px')
    expect(await boxes(), 'with the pointer on the button').toEqual(still)
    // The name says the same of the button it is the label of.
    await rows(page).first().locator('.name').hover()
    expect((await look()).ground, 'the button\'s ground with the pointer on the name').toBe(hovered.ground)
    expect(await boxes(), 'with the pointer on the name').toEqual(still)
  }
})

// The row's button and the name's label are new; the picture, the name and the seven tiles are
// where they were. Held here without the build before: with the button's box taken away and the
// picture placed as it used to be, in the row's grid itself, every box is where it is with the button.
const WIDTHS = [[320, 700, true], [390, 844, true], [768, 900, false], [1280, 800, false], [1920, 1080, false]] as const
for (const [width, height, phone] of WIDTHS) {
  test(`at ${width}px the row's button takes no room: the picture, the name and the tiles are where they are without it`, async ({
    page, isMobile,
  }) => {
    test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
    await page.setViewportSize({ width, height })
    await openDaily(page)
    for (const name of wrongGuesses(4)) await guess(page, name)
    await guessBox(page).blur()
    await atRest(page)
    const PARTS = '.row, img.thumb, .who, .label, .name, .tiles, app-daily-tile, app-daily-tile *'
    const cells = () => page.locator('ol.rows').evaluate((list, parts: string) => [...list.querySelectorAll(parts)]
      .map(element => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const box = [x, y, width, height].map(number => Math.round(number * 100) / 100).join(' ')
        return `${element.tagName.toLowerCase()}.${element.classList[0] ?? ''} ${box}`
      }), PARTS)
    const withButton = await cells()
    expect(withButton.length).toBeGreaterThan(4 * 20)
    await page.addStyleTag({ content: `
      app-daily-row .open { display: contents !important }
      app-daily-row .thumb { grid-area: thumb; align-self: center }` })
    expect(await cells()).toEqual(withButton)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(wide, 'the page is no wider than the screen').toBeLessThanOrEqual(width)
  })
}

// Back, Escape, "Back" in the card's bar (by a press, and by Enter and Space with the keyboard
// on it) and, where the screen has room beside the sheet, a click there: each closes the card and
// ends on the puzzle's own entry, the one before the card's, with nothing added to the history.
// The game, what is typed, the place on the page and the keyboard are where they were.
test('every way out of the card ends on the puzzle\'s entry, with the game, the typed text, the place and the keyboard as they were', async ({
  page, isMobile,
}) => {
  // From the list, so that the step before the puzzle is known.
  await page.clock.install({ time: at() })
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await page.locator('app-site-band a.daily-link').click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
  const guesses = wrongGuesses(5)
  for (const name of guesses) await guess(page, name)
  const bird = guesses[2]

  // Something typed and not guessed, the list of birds put away, and the page scrolled.
  await guessBox(page).fill('gre')
  await page.keyboard.press('Escape')
  await atRest(page)
  await page.evaluate(() => scrollTo(0, 180))
  const before = await game(page)
  expect(before.typed).toBe('gre')
  expect(before.scrolled).toBe(180)
  expect(before.rows).toHaveLength(5)
  const start = await place(page)
  expect(start).toEqual({ at: start.at, of: start.at + 1, mark: null, address: '/wingsearch/birdle', title: DAILY_TITLE })

  const ways: [string, () => Promise<unknown>][] = [
    ['Back', () => page.goBack()],
    ['Escape', () => page.keyboard.press('Escape')],
    ['the bar\'s "Back"', () => cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()],
    // Tab goes from the card's dialog to "Back", past the bar's link to the list where the bar has one.
    ['Enter on the bar\'s "Back"', async () => {
      await expect(page.locator('mat-dialog-container')).toBeFocused()
      await tabToBack(page)
      await page.keyboard.press('Enter')
    }],
    ['Space on the bar\'s "Back"', async () => {
      await expect(page.locator('mat-dialog-container')).toBeFocused()
      await tabToBack(page)
      await page.keyboard.press('Space')
    }],
  ]
  // On a phone the sheet is as wide as the screen and there is nothing beside it to click on.
  if (!isMobile) ways.push(['a click beside the sheet', async () => {
    // The page of a bird with a plate has a wider sheet, and the room beside it is then the page's own margin, 24px.
    const paper = await cardPage(page).locator('.sheet').boundingBox()
    expect(paper.x, 'the room beside the sheet').toBeGreaterThan(20)
    await page.mouse.click(paper.x / 2, 400)
  }])

  for (const [way, leave] of ways) {
    await opener(page, bird).click()
    await expectCard(page, bird)
    // One entry more than the puzzle's, at the puzzle's address and under its title.
    expect(await place(page), `the open card before ${way}`)
      .toEqual({ ...start, at: start.at + 1, of: start.at + 2, mark: birdNamed(bird).id })
    expect(await page.evaluate(() => document.body.style.width), 'the puzzle is held at its width behind the card').not.toBe('')

    await leave()
    await expectNoCard(page)
    // The puzzle's entry again; the card's is the one Forward leads to, and nothing else was added.
    expect(await place(page), `after ${way}`).toEqual({ ...start, of: start.at + 2 })
    expect(await game(page), `the game after ${way}`).toEqual(before)
    expect(await focused(page), `the keyboard after ${way}`).toBe(`button#daily-open-${birdNamed(bird).id}.open`)
  }

  // Forward opens the card again, and Back closes it.
  await page.goForward()
  await expectCard(page, bird)
  expect(await place(page)).toEqual({ ...start, at: start.at + 1, of: start.at + 2, mark: birdNamed(bird).id })
  await page.goBack()
  await expectNoCard(page)
  expect(await game(page)).toEqual(before)

  // One more Back leaves the puzzle: however the card was closed, no entry was left between.
  await page.goBack()
  await expectPath(page, '')
  await expect(tiles(page).first()).toBeVisible()
  await expect(page.locator('app-daily-page')).toHaveCount(0)
})

test('a page loaded again with a card open shows the card over the day\'s guesses, and closing it returns to them', async ({ page }) => {
  await openDaily(page)
  const guesses = wrongGuesses(3)
  for (const name of guesses) await guess(page, name)
  const kept = await stored(page)
  const start = await place(page)
  await opener(page, guesses[1]).click()
  await expectCard(page, guesses[1])

  await page.reload()
  await expectCard(page, guesses[1])
  await expect(page.locator('mat-dialog-container')).toBeFocused()
  expect(await place(page)).toEqual({ ...start, at: start.at + 1, of: start.at + 2, mark: birdNamed(guesses[1]).id })
  // The day's guesses are behind it, and in the browser's keeping, as they were.
  await expect(rows(page)).toHaveCount(3)
  expect(await rows(page).locator('.name').allTextContents()).toEqual([...guesses].reverse())
  expect(await stored(page)).toBe(kept)
  await expect(page.locator('app-daily-help dialog')).toBeHidden()

  await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
  await expectNoCard(page)
  expect(await place(page)).toEqual({ ...start, of: start.at + 2 })
  await expect(opener(page, guesses[1])).toBeFocused()
  await expect(rows(page)).toHaveCount(3)
  // The game goes on.
  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')

  // Loaded again on the entry of the day's bird's card, opened from the reveal.
  await revealCard(page).click()
  await expectCard(page, NAME)
  await page.reload()
  await expectCard(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
  await page.keyboard.press('Escape')
  await expectNoCard(page)
  await expect(revealCard(page)).toBeFocused()
})

test('a finished game stays finished: the reveal\'s card and the bird\'s row open the same card, and the countdown and the shared text are as before', async ({
  page, context, isMobile,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const share = async () => {
    await reveal(page).locator('button.share').click()
    await expect(reveal(page).locator('.share-note')).toHaveText('Copied. Paste it wherever you like.')
    return page.evaluate(() => navigator.clipboard.readText())
  }
  await openDaily(page)
  const [first, second] = wrongGuesses(2)
  await guess(page, first)
  await guess(page, second)
  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 3!')
  await atRest(page)
  const text = await share()
  const before = await game(page)
  expect(before.next).toMatch(/^Next bird in \d+ h \d+ min$/)
  const start = await place(page)

  // The day's bird's card is one button, with the name the bird's row gives its own.
  const card = revealCard(page)
  await expect(card).toHaveCount(1)
  await expect(card).toHaveAttribute('aria-haspopup', 'dialog')
  await expect(card.locator('a, button, [tabindex]')).toHaveCount(0)
  await expect(opener(page, NAME)).toHaveCount(1)

  const presses: [string, () => Promise<unknown>][] = [
    [isMobile ? 'a tap' : 'a click', () => isMobile ? card.tap() : card.click()],
    ['Enter', async () => { await card.focus(); await page.keyboard.press('Enter') }],
    ['Space', async () => { await card.focus(); await page.keyboard.press('Space') }],
  ]
  for (const [press, open] of presses) {
    await open()
    await expectCard(page, NAME)
    expect(await place(page), `the card opened by ${press}`).toEqual({ ...start, at: start.at + 1, of: start.at + 2, mark: ANSWER.id })
    await expectOneBack(page)
    await page.keyboard.press('Escape')
    await expectNoCard(page)
    await expect(card, `the keyboard after ${press} and Escape`).toBeFocused()
    expect(await game(page), `the game after ${press}`).toEqual(before)
  }

  // The bird's own row opens the same card, and gets the keyboard back itself. The rows are
  // further down the page than the reveal: the page is where the reader brought it to press.
  await opener(page, NAME).scrollIntoViewIfNeeded()
  const atTheRows = await game(page)
  expect({ ...atTheRows, scrolled: before.scrolled }).toEqual(before)
  await opener(page, NAME).click()
  await expectCard(page, NAME)
  await page.goBack()
  await expectNoCard(page)
  await expect(opener(page, NAME)).toBeFocused()
  expect(await game(page), 'the game after the card of the bird\'s row').toEqual(atTheRows)
  // And the row of a wrong guess opens that bird's, as before the end.
  await opener(page, first).scrollIntoViewIfNeeded()
  const atTheFirst = await game(page)
  await opener(page, first).click()
  await expectCard(page, first)
  await cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()
  await expectNoCard(page)

  expect(await game(page)).toEqual(atTheFirst)
  expect(await place(page)).toEqual({ ...start, of: start.at + 2 })
  expect(await share(), 'the shared text after the cards').toBe(text)
  // A reload shows the same reveal.
  await page.reload()
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 3!')
  await expect(reveal(page).locator('.card app-bird-card .title')).toHaveText(NAME)
  const again = await game(page)
  expect({ ...again, scrolled: 0 }).toEqual({ ...before, scrolled: 0 })
})

// The same bird guessed on two days with different birds to find: its card is the same card, at
// the same address, under the same title, and opening it keeps nothing. So a card says nothing of
// the day it was opened on.
test('the card of the same bird on two days with different answers is the same: what is drawn, the address, the title, what is kept', async ({
  page, context,
}) => {
  const bird = wrongGuessThat(candidate => candidate !== answerOf(TODAY + 1) && candidate.Set === 'core', TODAY)
  expect(answerOf(TODAY + 1)['Common name']).not.toBe(NAME)

  /** What opening the bird's card shows and leaves, on the day of puzzle No. `number`. */
  async function opened(tab: Page, number: number) {
    await openDaily(tab, at(number))
    await guess(tab, bird)
    await atRest(tab)
    const keptBefore = await tab.evaluate(() => [localStorage.getItem('wingsearch.daily'), sessionStorage.length, document.cookie])
    await opener(tab, bird).click()
    await expectCard(tab, bird)
    await expect(cardPage(tab).locator('app-species-links').getByRole('navigation')).toBeVisible()   // the species links, so the page is whole
    await tab.waitForLoadState('networkidle')
    const seen = {
      drawn: await laidOver(tab),
      text: await cardPage(tab).evaluate(panel => (panel as HTMLElement).innerText),
      place: await place(tab),
      state: await tab.evaluate(() => JSON.stringify(history.state)),
    }
    await tab.keyboard.press('Escape')
    await expectNoCard(tab)
    const keptAfter = await tab.evaluate(() => [localStorage.getItem('wingsearch.daily'), sessionStorage.length, document.cookie])
    expect(keptAfter, `what the browser keeps after the card, on day ${number}`).toEqual(keptBefore)
    return seen
  }

  const today = await opened(page, TODAY)
  const second = await context.newPage()
  const errors: string[] = []
  second.on('pageerror', error => errors.push(error.message))
  await second.evaluate(() => 0)
  const tomorrow = await opened(second, TODAY + 1)
  expect(errors).toEqual([])

  expect(today.place).toEqual({
    at: today.place.at, of: today.place.at + 1, mark: birdNamed(bird).id, address: '/wingsearch/birdle', title: DAILY_TITLE,
  })
  expect(tomorrow.place.address).toBe(today.place.address)
  expect(tomorrow.place.title).toBe(today.place.title)
  expect(tomorrow.state).toBe(today.state)
  // The bird, and the mark every entry has that the site added itself (browser-history.ts), which
  // is the same on every day and for every bird.
  expect(today.state).toBe(JSON.stringify({ birdleCard: birdNamed(bird).id, fromSite: true }))
  expect(tomorrow.text).toBe(today.text)
  expect(tomorrow.drawn).toBe(today.drawn)
  // Neither day's bird is named on it.
  for (const name of [NAME, answerOf(TODAY + 1)['Common name']]) expect(today.text).not.toContain(name)
})

// Until the game is over, what the change adds knows the day's bird as it knows any bird that was
// not guessed: no button, and a history entry that names it opens nothing and asks for nothing,
// exactly like an entry that names another bird.
test('before the game is over the day\'s bird cannot be told from a bird that was not guessed', async ({ page, guard }) => {
  await openDaily(page)
  for (const name of wrongGuesses(2)) await guess(page, name)
  await atRest(page)
  const stranger = birdNamed(wrongGuesses(6)[5])

  /** The page loaded again on an entry whose state names `id`: what it shows, and what it asked for. */
  async function loadedOn(id: number) {
    // The test's own write: an entry marked as the card of this bird.
    await page.evaluate(mark => history.replaceState({ birdleCard: mark }, ''), id)
    const from = guard.requests.length
    await page.reload()
    await expect(rows(page)).toHaveCount(2)
    await page.waitForLoadState('networkidle')
    await atRest(page)
    await expectNoCard(page)
    return {
      shown: await page.locator('app-daily-page').evaluate(puzzle => puzzle.innerHTML),
      overlays: await page.evaluate(() => document.querySelector('.cdk-overlay-container')?.childElementCount ?? 0),
      // Which files, not how often: a browser may ask for a font a second time.
      asked: [...new Set(guard.requests.slice(from))].sort(),
      held: await page.evaluate(() => document.body.style.width),
    }
  }
  const forTheAnswer = await loadedOn(ANSWER.id)
  const forAStranger = await loadedOn(stranger.id)
  expect(forTheAnswer).toEqual(forAStranger)
  expect(forTheAnswer.overlays).toBe(0)
  expect(forTheAnswer.held).toBe('')
  expect(forTheAnswer.asked.filter(url => new RegExp(`/${ANSWER.id}\\.webp`).test(url))).toEqual([])
  expect(forTheAnswer.shown).not.toContain(NAME)
  expect(forTheAnswer.shown).not.toContain(`daily-open-${ANSWER.id}`)
  await expect(page.locator('app-bird-card')).toHaveCount(0)

  // Back and Forward to such an entry open nothing either.
  await page.evaluate(() => history.pushState(null, ''))
  await page.goBack()
  await expectNoCard(page)
  // Once the bird is found, the same mark is its card's.
  await guess(page, NAME)
  await page.reload()
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 3!')
  await expectNoCard(page)
  await page.evaluate(mark => history.replaceState({ birdleCard: mark }, ''), ANSWER.id)
  await page.reload()
  await expectCard(page, NAME)
})

// What a card's page links to. A ruling can name another card: that link leaves the puzzle for
// the other card's own address, where the list opens it. That card was opened on the site, so its
// "Back", Escape and the browser's Back are each the step back to the card over the puzzle, and none of them
// ends at the list, which this visitor never opened. The links to the species' pages elsewhere
// open in a new tab and are not followed here.
test('a link in the card to another card leads to that card\'s address; its "Back", Escape and the browser\'s Back each lead back to the puzzle\'s card',
  async ({ page }) => {
  const cards: { id: number, 'Common name': string, Set: string, rulings?: { text: string }[] }[] =
    JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'master.json'), 'utf8'))
  const linkIn = (card: typeof cards[number]) => (card.rulings ?? []).flatMap(ruling => [...ruling.text.matchAll(/applink="\/card\/(\d+)"/g)])
    .map(match => Number(match[1])).find(id => id !== card.id && cards.some(other => other.id === id))
  const from = cards.find(card => !card.Set.startsWith('promo') && card !== (ANSWER as unknown) && linkIn(card))
  const to = cards.find(card => card.id === linkIn(from))

  await openDaily(page)
  await guess(page, wrongGuesses(1)[0])
  await guess(page, from['Common name'])
  const start = await place(page)
  await opener(page, from['Common name']).click()
  await expectCard(page, from['Common name'])
  // The other sites' links are there, as on a card of the list, each for a new tab.
  const outside = cardPage(page).locator('app-species-links').getByRole('navigation').locator('a')
  expect(await outside.count()).toBeGreaterThan(0)
  for (const link of await outside.all()) await expect(link).toHaveAttribute('target', '_blank')

  const ways: [string, () => Promise<unknown>][] = [
    ['Back', () => page.goBack()],
    ['the bar\'s "Back"', () => cardPage(page).getByRole('button', { name: 'Back', exact: true }).click()],
    ['Escape', () => page.keyboard.press('Escape')],
  ]
  for (const [way, leave] of ways) {
    await cardPage(page).locator(`.rulings [applink="/card/${to.id}"]`).first().click()
    await expectPath(page, `card/${to.id}`)
    await expect(page.locator('app-daily-page')).toHaveCount(0)
    // The puzzle's card is gone once it has finished closing; the one page left is the list's.
    await expect(page.locator('.card-page-panel')).toHaveCount(1)
    await expectCard(page, to['Common name'])
    // The list's own card, with the same bar.
    await expectOneBack(page)
    // The page behind it is held by this card now, not by the one that closed.
    expect(await page.evaluate(() => document.documentElement.classList.contains('cdk-global-scrollblock'))).toBe(true)
    expect(await place(page), `the linked card before ${way}`).toMatchObject({ at: start.at + 2, of: start.at + 3, mark: null })

    await leave()
    await expectPath(page, 'birdle')
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expect(page.locator('.card-page-panel')).toHaveCount(1)
    await expectCard(page, from['Common name'])
    await expectOneBack(page)
    // The entry of the card over the puzzle, with the linked card's as the one Forward leads to.
    expect(await place(page), `after ${way}`).toEqual({ ...start, at: start.at + 1, of: start.at + 3, mark: from.id })
    await expect(rows(page)).toHaveCount(2)
  }
  await page.goBack()
  await expectNoCard(page)
  expect(await place(page)).toEqual({ ...start, of: start.at + 3 })
  await expect(rows(page)).toHaveCount(2)
  // The puzzle scrolls again: nothing holds the page.
  expect(await page.evaluate(() => [document.documentElement.classList.contains('cdk-global-scrollblock'), document.body.style.width]))
    .toEqual([false, ''])
})

// A bird of a promo pack can be guessed and is never the day's bird; a flightless bird has no
// number for a wingspan. Their rows open their cards like any other row.
test('a bird of a promo pack and a flightless bird open their cards like any other', async ({ page }) => {
  const cards: { 'Common name': string, Set: string, Wingspan: string | number }[] =
    JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'master.json'), 'utf8'))
  const promo = cards.find(card => card.Set.startsWith('promo'))['Common name']
  const flightless = cards.find(card => card.Wingspan === '*' && !card.Set.startsWith('promo'))['Common name']
  await openDaily(page)
  for (const name of [promo, flightless]) {
    await guess(page, name)
    await opener(page, name).click()
    await expectCard(page, name)
    await expect(cardPage(page).locator('app-bird-card .title')).toHaveText(name)
    await page.keyboard.press('Escape')
    await expectNoCard(page)
    await expect(opener(page, name)).toBeFocused()
  }
  await expect(rows(page)).toHaveCount(2)
})

// What a card's page holds that leads somewhere, when the page is open over the puzzle. A ruling's
// link to another card is followed above. The links to other sites open a tab of their own, as on
// the list. And on the page of a bird that has a historical plate, the plate's credit has a button
// to the list of every credit, which opens over the card. (The visitor of this test has chosen the
// plates: the page shows the plate whatever is chosen, and the cards are then painted with it too.)
test('with the plates chosen the list of plate credits opens over the card: Escape closes the list alone, and Back closes both', async ({
  page, context, baseURL,
}) => {
  const data = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', file), 'utf8'))
  const plates: Record<string, unknown> = data('extra-assets.json').plates
  const cards: { id: number, 'Common name': string, Set: string }[] = data('master.json')
  const bird = cards.find(card => plates[card.id] && !card.Set.startsWith('promo') && card['Common name'] !== NAME)['Common name']
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', assetPack: 'plates' })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
  await openDaily(page)
  await guess(page, bird)
  await opener(page, bird).click()
  await expectCard(page, bird)

  const dialogs = page.locator('mat-dialog-container')
  const credits = cardPage(page).locator('app-page-plate figcaption').getByRole('button', { name: 'Plate credits' })
  await credits.click()
  await expect(dialogs).toHaveCount(2)
  await expect(dialogs.nth(1).locator('h1, h2').first()).toHaveText(/^Plate credits/)
  // The list is no step of the history: the tab is on the card's entry.
  expect(await place(page)).toMatchObject({ at: 1, of: 2, mark: birdNamed(bird).id, address: '/wingsearch/birdle' })
  await page.keyboard.press('Escape')
  await expect(dialogs).toHaveCount(1)
  await expectCard(page, bird)
  await expect(credits).toBeFocused()
  expect(await place(page)).toMatchObject({ at: 1, of: 2, mark: birdNamed(bird).id })

  // The links to other sites: each opens a tab of its own and hands that site nothing of this one.
  // A link may say more of itself after that: under a player's picture the licence's link says
  // `license` and the artist's `nofollow ugc`. The bird is found by its plate, and it may have such
  // a picture, so that a player's picture of any bird can be taken in by one green commit.
  const outside = await cardPage(page).locator('a[href^="http"]').evaluateAll((links: HTMLAnchorElement[]) =>
    links.map(link => `${new URL(link.href).host} ${link.target} ${link.rel}`))
  expect(outside.length).toBeGreaterThan(0)
  for (const link of outside) expect(link).toMatch(/ _blank noopener noreferrer( |$)/)

  // Back with the list open closes the list and the card, and the keyboard is on the row's button.
  await credits.click()
  await expect(dialogs).toHaveCount(2)
  await page.goBack()
  await expect(dialogs).toHaveCount(0)
  expect(await place(page)).toMatchObject({ at: 0, of: 2, mark: null, address: '/wingsearch/birdle' })
  await expect(opener(page, bird)).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.classList.contains('cdk-global-scrollblock')), 'the page is held').toBe(false)
  await expect(rows(page)).toHaveCount(1)
})
