import { Browser, BrowserContext, Page } from '@playwright/test'
import { ZONE, answerOf, at, guess, helpSheet, reveal, wrongGuesses } from './daily'
import {
  test, expect, searchBox, tiles, firstPage, birdTile, birdCount, openFilters, closeFilters, showList, filtersButton, filtersFrame, pressesMissed, pickLanguage,
} from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { group, setNumber, tile, tileState } from './filter-controls'
import { workbooksAlone } from './workbook-only'

// A search read as a sentence (src/app/store/sentence-search.ts) in the real build: the chips above
// the list, what they are called, and what removing one does. The second half is the sentence
// beside the rest of the search form: the view in the address, Enter in the field, the guess for a
// misspelt name, the filters and the word `images`. The guard in fixtures.ts applies here too.
//
// The chips are a row above the list, across the list's column. The filters stand beside the list in
// a window from 1080px wide (src/app/search/filters-beside.ts), where they are shown when the page
// opens. In a narrower one they are hidden then, and shown they stand in the list's place: the list
// and the chips above it are not drawn until they are hidden again.

const SENTENCE = 'cheap wetland birds that tuck cards'
// The sentence in the address: the text as it was typed, and nothing for the filters it was read as.
const FIND = '?find=cheap%20wetland%20birds%20that%20tuck%20cards'

const row = (page: Page) => page.locator('app-understood .understood')
const chip = (page: Page, label: string) =>
  page.getByRole('button', { name: `Filter understood: ${label}. Remove.`, exact: true })
const note = (page: Page) => page.locator('.suggestion-note')
/** The steps of the food cost that are pressed: none while every cost is in the list. */
const costSteps = (page: Page) => group(page, 'cost').locator('button.step[aria-pressed="true"]')
/** Whether the filters stand beside the list in this window. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE
/**
 * The room the list keeps above its first row while a row of chips stands above it and not without
 * one, in px: 20px from the width at which the filters stand beside the list, where the first row
 * otherwise begins on the line the filters begin on (filters-row.spec.ts), and none in a narrower
 * window, where the list keeps its 20px with a row above it and without.
 */
const keptUnderTheRow = (page: Page) => beside(page) ? 20 : 0

/** The address without the site's own start: `?find=owl`, `card/182?find=owl`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')

/**
 * What a visitor would compare between two windows: the figures on the six tiles that count the list, the cards in order,
 * the chips by their names and the notes beside them.
 */
const shown = async (page: Page) => ({
  figures: (await page.locator('app-search .filters-form .stats-entry .tile-n').allTextContents()).map(text => text.trim()),
  names: (await tiles(page).locator('.title').allTextContents()).map(text => text.trim()),
  chips: await row(page).locator('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))),
  notes: (await row(page).locator('.understood-note').allTextContents()).map(text => text.trim()),
})

/** Another browser profile with nothing stored, kept off every other host like the first. */
async function freshVisitor(browser: Browser, baseURL: string): Promise<BrowserContext> {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  const context = await browser.newContext({ viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block', baseURL })
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  await workbooksAlone(context, 'de')
  return context
}

// German is here for what an address carries of a language and for the names the cards print, not for
// how much of the site is translated: every visitor of these tests gets the language as its workbook
// has it (workbook-only.ts), so the tests are the same whatever a translation run has added.
test.beforeEach(({ context }) => workbooksAlone(context, 'de'))

/** Opens `url` as someone else would, and hands back what they see once the list has `cards` cards. */
async function seenBySomeoneElse(browser: Browser, baseURL: string, url: string, cards: number) {
  const other = await freshVisitor(browser, baseURL)
  const theirs = await other.newPage()
  const errors: string[] = []
  theirs.on('pageerror', error => errors.push(error.message))
  await theirs.goto(url)
  await expect(tiles(theirs)).toHaveCount(cards)
  const seen = { ...await shown(theirs), url: theirs.url(), typed: await searchBox(theirs).inputValue() }
  expect(errors, 'uncaught errors in the other window').toEqual([])
  await other.close()
  return seen
}

/**
 * The list is the sentence's. The sentence finds 18 birds, and the first page of any longer list is
 * 18 tiles too, so the tiles alone do not say whose list it is: the stats bar, which counts every
 * bird that was found, is asked first.
 */
async function sentenceListed(page: Page) {
  await expect.poll(() => birdCount(page)).toBe(18)
  await expect(tiles(page)).toHaveCount(18)
}

/** The page has drawn what it did with the last key: two frames, which its next pass comes before. */
async function settled(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))))
}

test('a sentence becomes chips for its filters and a text search for the rest', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(row(page)).toHaveCount(0)

  await searchBox(page).fill(SENTENCE)
  await expect(chip(page, 'food cost ≤ 1')).toBeVisible()
  await expect(chip(page, 'Wetland')).toBeVisible()
  await expect(row(page).locator('button')).toHaveCount(2)
  await expect(row(page).locator('.understood-note')).toHaveText('Searched for “tuck”')
  await expect(page.locator('app-understood [role="status"]')).toHaveText('Filter understood: food cost ≤ 1, Wetland')
  expect(await birdCount(page)).toBe(18)
  await expect(tiles(page)).toHaveCount(18)
  await expect(birdTile(page, 'Barn Swallow')).toBeVisible()
})

test('a chip is big enough to tap and sits under the search box', async ({ page, isMobile }) => {
  await page.goto('./')
  await searchBox(page).fill(SENTENCE)

  const wetland = await chip(page, 'Wetland').boundingBox()
  const box = await searchBox(page).boundingBox()
  // 44px on a phone; a mouse pointer gets by with less.
  expect(wetland.height).toBeGreaterThanOrEqual(isMobile ? 44 : 36)
  expect(wetland.y).toBeGreaterThan(box.y + box.height)
  // In view without scrolling or opening the filter panel.
  expect(wetland.y + wetland.height).toBeLessThan(page.viewportSize().height)
})

test('a row of chips stands above the cards, across the list\'s column, and the cards start under it', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  const round = (n: number) => Math.round(n * 10) / 10
  const before = (await tiles(page).first().boundingBox()).y

  await searchBox(page).fill(SENTENCE)
  await expect(chip(page, 'Wetland')).toBeVisible()
  await sentenceListed(page)
  await settled(page)
  const chips = await row(page).boundingBox()
  const column = await page.locator('app-search section.results').boundingBox()
  const after = (await tiles(page).first().boundingBox()).y

  // The row is in the flow of the page at every width: it begins the list's column and is as wide
  // as it, and the cards start lower by the row's height, and beside the filters by the room the
  // list keeps under a row.
  expect(round(chips.y), 'the row begins where the list\'s column begins').toBe(round(column.y))
  expect([round(chips.x), round(chips.width)], 'the row is as wide as the list\'s column').toEqual([round(column.x), round(column.width)])
  expect(round(after - before), 'how far the first card went down').toBe(round(chips.height + keptUnderTheRow(page)))
  expect(chips.y + chips.height).toBeLessThanOrEqual(after)
})

// Twelve chips, which find three birds.
const TWELVE = 'forest birds from the base game with a brown power and a bowl nest that eat seeds and fruit'
  + ' worth at least 2 points with at least 3 eggs facing left under 40cm that cost at least 1 food and are not predators'

test('twelve chips, which take more than one line, push the cards down, with the filters shown as they are typed', async ({ page }) => {
  await page.goto('./')
  await openFilters(page)
  await searchBox(page).fill(TWELVE)
  await expect(row(page).locator('button')).toHaveCount(12)
  await expect(tiles(page)).toHaveCount(3)
  // Beside the list the filters leave the chips and the cards in sight. In the list's place they
  // are drawn and the chips and the cards are not, until the filters are hidden again.
  await expect(row(page)).toBeVisible({ visible: beside(page) })
  await showList(page)
  await expect(row(page)).toBeVisible()

  const lines = await row(page).locator('button')
    .evaluateAll(chips => new Set(chips.map(each => Math.round(each.getBoundingClientRect().top))).size)
  expect(lines, 'lines of chips').toBeGreaterThan(1)
  await expect.poll(async () => {
    const chips = await row(page).boundingBox()
    const first = await tiles(page).first().boundingBox()
    return first.y - (chips.y + chips.height)
  }).toBeGreaterThanOrEqual(0)
})

// The row of chips and the list under it, with every chip taking its own presses: with the filters
// hidden and with the filters shown, at the project's size and at a width between 850 and 1080px,
// where the filters stand in the list's place. The links that stood under the search form are doors
// of the band at the page's head now, far from the row, and take their presses beside it.
// chips-and-links.spec.ts has the row and the doors at more widths.
for (const size of [null, { width: 900, height: 700 }]) {
  test.describe(`the row of chips and the list under it${size ? ', at 900px wide' : ''}`, () => {
    if (size) test.use({ viewport: size })

    const round = (n: number) => Math.round(n * 10) / 10
    // The doors of the band: the list's and the daily puzzle's, and the rules question page's while the site has it.
    const DOORS = 'app-site-band .doors a'

    async function opened(page: Page) {
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await page.evaluate(() => document.fonts.ready)
    }

    /** The row and the cards one under the other, and every chip and every door of the band taking its own presses. */
    async function expectOneUnderTheOther(page: Page, chips: number) {
      const boxes = {
        row: await row(page).boundingBox(),
        column: await page.locator('app-search section.results').boundingBox(),
        card: await tiles(page).first().boundingBox(),
      }
      expect(boxes.card.y, 'the cards start below the row').toBeGreaterThanOrEqual(boxes.row.y + boxes.row.height)
      expect([round(boxes.row.x), round(boxes.row.y), round(boxes.row.width)], 'the row begins the list\'s column and is as wide as it')
        .toEqual([round(boxes.column.x), round(boxes.column.y), round(boxes.column.width)])
      const doors = await page.locator(DOORS).evaluateAll(links => links.filter(link => link.getClientRects().length > 0).length)
      expect(doors, 'doors of the band').toBeGreaterThanOrEqual(2)
      const pressed = await pressesMissed(page, `app-understood .understood-chip, ${DOORS}`)
      expect(pressed.tried, 'the middle and both ends of every chip and of every door').toBe(3 * (chips + doors))
      expect(pressed.missed, 'presses that would miss').toEqual([])
      return boxes
    }

    test('with the filters hidden the list is under the row, and goes down by the row\'s height and the room under it when chips appear', async ({ page }) => {
      await opened(page)
      // Beside the list the filters are shown when the page opens: they are hidden first there.
      await closeFilters(page)
      const before = await tiles(page).first().boundingBox()

      await searchBox(page).fill(SENTENCE)
      await expect(row(page).locator('button')).toHaveCount(2)
      await sentenceListed(page)
      await settled(page)
      const { row: chips, card: after } = await expectOneUnderTheOther(page, 2)

      // In the flow: the row took the head of the list's column and pushed the cards down by its own
      // height, and from the width of the filters beside the list by the room the list keeps under a row.
      expect(round(after.y - before.y), 'how far the first card went down').toBe(round(chips.height + keptUnderTheRow(page)))
    })

    test('with the filters shown the row is above the list beside them, or is drawn with the list once they are hidden', async ({ page }) => {
      await opened(page)
      await openFilters(page)
      await searchBox(page).fill(TWELVE)
      await expect(row(page).locator('button')).toHaveCount(12)
      await expect(tiles(page)).toHaveCount(3)
      await settled(page)

      if (beside(page)) {
        // Beside the list: the filters, and beside them the row over the list.
        const { row: chips } = await expectOneUnderTheOther(page, 12)
        const filters = await filtersFrame(page).boundingBox()
        expect(chips.x, 'the row begins after the filters').toBeGreaterThanOrEqual(filters.x + filters.width)
      } else {
        // In the list's place: neither the row nor the list is drawn, and no press finds a chip,
        // until the filters are hidden again.
        await expect(row(page)).toBeHidden()
        await expect(page.locator('app-display')).toBeHidden()
        await closeFilters(page)
        await expectOneUnderTheOther(page, 12)
      }
    })
  })
}

test('removing a chip searches its words as plain text and leaves the other chip', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill(SENTENCE)
  await sentenceListed(page)

  await chip(page, 'Wetland').click()
  await expect(chip(page, 'Wetland')).toHaveCount(0)
  await expect(chip(page, 'food cost ≤ 1')).toBeVisible()
  await expect(row(page).locator('.understood-note')).toHaveText('Searched for “wetland tuck”')
  // The one cheap bird whose power text has both words.
  await expect(tiles(page)).toHaveCount(1)
  await expect(birdTile(page, 'Common Teal')).toBeVisible()
  // The words stay in the box, and the focus goes to the chip that is left.
  await expect(searchBox(page)).toHaveValue(SENTENCE)
  await expect(chip(page, 'food cost ≤ 1')).toBeFocused()
})

test('a chip can be removed from the keyboard, and the focus ends in the search box', async ({ page }) => {
  await page.goto('./')
  await searchBox(page).fill('wetland birds under 30cm')
  await expect(chip(page, 'Wetland')).toBeVisible()
  await expect(chip(page, '< 30 cm')).toBeVisible()

  await chip(page, 'Wetland').focus()
  await page.keyboard.press('Delete')
  await expect(chip(page, 'Wetland')).toHaveCount(0)
  await expect(chip(page, '< 30 cm')).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(row(page)).toHaveCount(0)
  await expect(searchBox(page)).toBeFocused()
  // Both phrases are plain text now, which no card has: what this search showed before.
  await expect(tiles(page)).toHaveCount(0)

  // Typed again from an empty box, the words are filters again.
  await searchBox(page).fill('')
  await searchBox(page).fill('wetland birds under 30cm')
  await expect(chip(page, 'Wetland')).toBeVisible()
})

test('after a tap on the last chip the search box is left alone, where a phone would open its keyboard', async ({ page, isMobile }) => {
  await page.goto('./')
  await searchBox(page).fill('wetland birds under 30cm')
  // A finger on the phone, the mouse on the desktop.
  const press = (label: string) => isMobile ? chip(page, label).tap() : chip(page, label).click()

  await press('Wetland')
  await expect(chip(page, '< 30 cm')).toBeFocused()
  await press('< 30 cm')
  await expect(row(page)).toHaveCount(0)

  if (isMobile) await expect(searchBox(page)).not.toBeFocused()
  else await expect(searchBox(page)).toBeFocused()
})

test('a search that already finds cards is left alone', async ({ page }) => {
  await page.goto('./')
  // `wetland` is in the power text of 28 cards, which is what this search has always shown.
  await searchBox(page).fill('wetland')
  // 24 birds and 4 bonus cards.
  await expect.poll(() => birdCount(page)).toBe(24)
  await expect(row(page)).toHaveCount(0)
})

// The view in the address (view-address.spec.ts). A sentence is the search text, so it is `find`, as
// it was typed; the filters it was read as are not written, because the sentence sets none of the
// panel's controls. A chip the visitor removed is `plain`, beside it.
test.describe('a sentence and the address', () => {
  test('the address holds the sentence as it was typed: one step however many letters, and no filter of the panel', async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    // Letter by letter: on the way the box is read as other sentences, as a name and as nothing.
    await searchBox(page).click()
    await page.keyboard.type(SENTENCE)
    await expect(chip(page, 'Wetland')).toBeVisible()
    await sentenceListed(page)
    await expect.poll(() => address(page)).toBe(FIND)
    const typed = await shown(page)
    expect(typed.chips).toEqual(['Filter understood: food cost ≤ 1. Remove.', 'Filter understood: Wetland. Remove.'])

    // The filters' own controls are where they were: no step of the food cost is pressed, no
    // habitat's tile is on, and the button that shows the filters counts nothing as set.
    await openFilters(page)
    await expect(costSteps(page)).toHaveCount(0)
    expect(await tileState(tile(page, 'wetland birds'))).toBe(0)
    expect(await setNumber(page)).toBe(0)
    expect(address(page)).toBe(FIND)

    await page.reload()
    await sentenceListed(page)
    await expect(searchBox(page)).toHaveValue(SENTENCE)
    expect(await shown(page)).toEqual(typed)
    expect(address(page)).toBe(FIND)

    // One step back is the list before the sentence, and one more leaves the site.
    await page.goBack()
    await expect.poll(() => address(page)).toBe('')
    await expect(row(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.goForward()
    await expect.poll(() => address(page)).toBe(FIND)
    await sentenceListed(page)
    await expect(searchBox(page)).toHaveValue(SENTENCE)
    expect(await shown(page)).toEqual(typed)
    await page.goBack()
    await page.goBack()
    expect(page.url()).toBe('about:blank')
  })

  test('a link that carries a sentence opens the same cards and the same chips for someone else', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    await searchBox(page).fill(SENTENCE)
    await sentenceListed(page)
    await expect.poll(() => address(page)).toBe(FIND)
    const mine = await shown(page)
    expect(mine.chips.length).toBe(2)
    expect(mine.notes).toEqual(['Searched for “tuck”'])

    expect(await seenBySomeoneElse(browser, baseURL, page.url(), 18)).toEqual({ ...mine, url: page.url(), typed: SENTENCE })
  })

  // The language is in the address beside a search text that is not English. A site that starts in English
  // reads the text with the English words first, then the language file arrives and it is read again.
  test('a sentence in a translated label carries its language, and the link opens the same chips for a visitor whose site is English',
    async ({ page, browser, baseURL }) => {
      await page.goto('./')
      await pickLanguage(page, 'Deutsch')
      await expect(tiles(page).first().locator('.title')).toHaveText('Abbott-Tölpel')
      // Beside the list the picker's button stands low among the filters, under the window's lower
      // edge while the page is at its top, so the pick has scrolled the page, and a list whose end
      // is near takes its next cards. The link is read from the top of the page, as it is opened.
      await page.evaluate(() => window.scrollTo(0, 0))
      await searchBox(page).fill('1x zwischen deinen Zügen')
      await expect(chip(page, 'pink power')).toBeVisible()
      await expect.poll(() => address(page)).toBe('?find=1x%20zwischen%20deinen%20Z%C3%BCgen&lang=de')
      await expect.poll(() => birdCount(page)).toBe(51)
      await expect(tiles(page)).toHaveCount(firstPage(page))
      const mine = await shown(page)

      expect(await seenBySomeoneElse(browser, baseURL, page.url(), firstPage(page)))
        .toEqual({ ...mine, url: page.url(), typed: '1x zwischen deinen Zügen' })
    })

  test('a removed chip is in the address: it survives a reload, travels with the link, and Back puts the chip back',
    async ({ page, browser, baseURL }) => {
      await page.goto('./')
      await searchBox(page).fill(SENTENCE)
      await sentenceListed(page)
      await chip(page, 'Wetland').click()
      await expect(tiles(page)).toHaveCount(1)
      await expect.poll(() => address(page)).toBe(`${FIND}&plain=wetland`)
      const removed = await shown(page)
      expect(removed.chips).toEqual(['Filter understood: food cost ≤ 1. Remove.'])
      expect(removed.notes).toEqual(['Searched for “wetland tuck”'])
      expect(removed.names).toEqual(['Common Teal'])

      await page.reload()
      await expect(birdTile(page, 'Common Teal')).toBeVisible()
      await expect(tiles(page)).toHaveCount(1)
      await expect(searchBox(page)).toHaveValue(SENTENCE)
      expect(await shown(page)).toEqual(removed)
      expect(address(page)).toBe(`${FIND}&plain=wetland`)

      expect(await seenBySomeoneElse(browser, baseURL, page.url(), 1)).toEqual({ ...removed, url: page.url(), typed: SENTENCE })

      await page.goBack()
      await expect.poll(() => address(page)).toBe(FIND)
      await expect(chip(page, 'Wetland')).toBeVisible()
      await sentenceListed(page)
      await page.goForward()
      await expect.poll(() => address(page)).toBe(`${FIND}&plain=wetland`)
      await expect(chip(page, 'Wetland')).toHaveCount(0)
      await expect(tiles(page)).toHaveCount(1)
      expect(await shown(page)).toEqual(removed)

      // Its words edited out of the box, the chip is forgotten, in the address as well. That is part of the
      // typing that took them out: one step Back undoes the whole edit, and the chip is removed as before it.
      await searchBox(page).press('End')
      await searchBox(page).pressSequentially('xy')
      await expect.poll(() => address(page)).toBe(`${FIND}xy&plain=wetland`)
      await searchBox(page).fill('cheap forest birds that tuck cards')
      await expect.poll(() => address(page)).toBe('?find=cheap%20forest%20birds%20that%20tuck%20cards')
      await expect(chip(page, 'Forest')).toBeVisible()
      await page.goBack()
      await expect.poll(() => address(page)).toBe(`${FIND}&plain=wetland`)
      await expect(chip(page, 'Wetland')).toHaveCount(0)
      await expect(tiles(page)).toHaveCount(1)
      expect(await shown(page)).toEqual(removed)
    })

  // The daily puzzle (daily.spec.ts) is a page of its own, at the address people share, and it is no
  // view of the list: its address holds nothing of a search. The list's entry in the history keeps the
  // sentence and the removed chip, so the way back finds both, and the list's address has heard
  // nothing of the game that was played in between.
  test.describe('and the daily puzzle', () => {
    test.use(ZONE)

    test('the puzzle\'s address has nothing of the sentence, and Back finds the sentence, its chips and its cards again',
      async ({ page, guard }) => {
        const bird = answerOf()['Common name']
        const [wrong] = wrongGuesses(1)
        await page.clock.install({ time: at() })
        await page.goto('./')
        await searchBox(page).fill(SENTENCE)
        await sentenceListed(page)
        const sentence = await shown(page)
        expect(sentence.chips).toEqual(['Filter understood: food cost ≤ 1. Remove.', 'Filter understood: Wetland. Remove.'])
        await chip(page, 'Wetland').click()
        await expect(tiles(page)).toHaveCount(1)
        await expect.poll(() => address(page)).toBe(`${FIND}&plain=wetland`)
        const left = await shown(page)
        expect(left.chips).toEqual(['Filter understood: food cost ≤ 1. Remove.'])

        // To the puzzle by its link on the list: no `find` and no `plain` in its address, and no chip on its page.
        await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
        await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
        await expect.poll(() => address(page)).toBe('birdle')
        await expect(row(page)).toHaveCount(0)
        await expect(tiles(page)).toHaveCount(0)

        // A game, a wrong guess and the right one: nothing typed there is written to the address.
        await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
        await guess(page, wrong)
        expect(address(page)).toBe('birdle')
        await guess(page, bird)
        await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
        expect(address(page)).toBe('birdle')

        // Back: the list as it was left, with the sentence in the box, the chip that was kept, the
        // chip that was removed still removed, and an address that names no bird of the game.
        await page.goBack()
        await expect(searchBox(page)).toHaveValue(SENTENCE)
        await expect.poll(() => address(page)).toBe(`${FIND}&plain=wetland`)
        await expect(tiles(page)).toHaveCount(1)
        expect(await shown(page)).toEqual(left)
        await expect(page.locator('app-daily-page')).toHaveCount(0)
        for (const name of [bird, wrong]) expect(decodeURIComponent(page.url())).not.toContain(name.split(' ')[0])

        // One more step back is the sentence before the chip was removed, and Forward twice is the
        // puzzle as it was left, at its own address.
        await page.goBack()
        await expect.poll(() => address(page)).toBe(FIND)
        await sentenceListed(page)
        expect(await shown(page)).toEqual(sentence)
        await page.goForward()
        await expect.poll(() => address(page)).toBe(`${FIND}&plain=wetland`)
        await page.goForward()
        await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
        expect(address(page)).toBe('birdle')
        await expect(row(page)).toHaveCount(0)

        // No request of the visit carried the search in its query, or a word of it (the path of a
        // picture may hold one: the site has a symbol named wetland).
        expect(guard.requests.filter(url => /find|plain|cheap|wetland|tuck/i.test(decodeURIComponent(new URL(url).search)))).toEqual([])
      })

    test('a link to the puzzle that carries a sentence opens the puzzle at its plain address, with no chip', async ({ page }) => {
      await page.clock.install({ time: at() })
      await page.goto(`birdle${FIND}&plain=wetland`)
      await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
      await expect.poll(() => address(page)).toBe('birdle')
      await expect(row(page)).toHaveCount(0)
      await expect(tiles(page)).toHaveCount(0)
    })
  })

  test('Back and Forward step through a sentence, a filter beside it and a card, and the chips follow', async ({ page }) => {
    await page.goto('./')
    await searchBox(page).fill(SENTENCE)
    await sentenceListed(page)
    const sentence = await shown(page)

    await openFilters(page)
    // The first click in the nests' row keeps the nest that was clicked: the wild nest, which Barn Swallow has.
    await page.getByRole('button', { name: 'wild nest', exact: true }).click()
    await expect.poll(() => address(page)).toBe(`${FIND}&nest=wild`)
    await expect(tiles(page)).toHaveCount(2)
    const narrowed = await shown(page)
    expect(narrowed.chips).toEqual(sentence.chips)

    // A card over the list, closed with Back: the list and the chips are as they were. (Where the
    // filters stand in the list's place they are hidden first, which is no step of the history.)
    await showList(page)
    expect(address(page)).toBe(`${FIND}&nest=wild`)
    await birdTile(page, 'Barn Swallow').locator('mat-card').click()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect.poll(() => address(page)).toMatch(new RegExp(`^card/\\d+\\${FIND}&nest=wild$`))
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => address(page)).toBe(`${FIND}&nest=wild`)
    expect(await shown(page)).toEqual(narrowed)

    await page.goBack()
    await expect.poll(() => address(page)).toBe(FIND)
    await sentenceListed(page)
    expect(await shown(page)).toEqual(sentence)
    await page.goBack()
    await expect.poll(() => address(page)).toBe('')
    await expect(row(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await page.goForward()
    await expect(chip(page, 'Wetland')).toBeVisible()
    await sentenceListed(page)
    await expect(searchBox(page)).toHaveValue(SENTENCE)
    expect(await shown(page)).toEqual(sentence)
    await page.goForward()
    await expect.poll(() => address(page)).toBe(`${FIND}&nest=wild`)
    await expect(tiles(page)).toHaveCount(2)
    expect(await shown(page)).toEqual(narrowed)
  })
})

// The search field stands in the search row, and the button that shows and hides the filters in the
// row under it: no key in the field reaches that button (enter-in-search.spec.ts). The chips are
// above the list.
test.describe('Enter and Space, with a sentence in the search field', () => {
  test('Enter in the field leaves the chips, the list, the address and the filters as they were', async ({ page, hasTouch }) => {
    await page.goto('./')
    await searchBox(page).click()
    await page.keyboard.type(SENTENCE)
    await sentenceListed(page)
    const view = async () => {
      await settled(page)
      return {
        ...await shown(page),
        address: address(page),
        expanded: await filtersButton(page).getAttribute('aria-expanded'),
        firstCard: await tiles(page).first().boundingBox(),
        wetland: await chip(page, 'Wetland').boundingBox(),
      }
    }
    const before = await view()
    // Shown beside the list when the page opens, and hidden where they would take the list's place.
    expect(before.expanded).toBe(String(beside(page)))
    expect(before.chips.length).toBe(2)

    await page.keyboard.press('Enter')

    expect(await view()).toEqual(before)
    await expect(searchBox(page)).toHaveValue(SENTENCE)
    // On a phone the field gives up the focus, which puts the on-screen keyboard away: the chips and
    // the list are what it was pressed to see. On a desktop the field keeps it.
    if (hasTouch) await expect(searchBox(page)).not.toBeFocused()
    else await expect(searchBox(page)).toBeFocused()
    await expect(chip(page, 'Wetland')).toBeInViewport()
  })

  test('Space and Enter on a chip remove it and leave the filters as they are, hidden or shown', async ({ page }) => {
    await page.goto('./')
    await searchBox(page).fill('wetland birds under 30cm')
    await expect(chip(page, 'Wetland')).toBeVisible()
    // Hidden first: beside the list the filters are shown when the page opens.
    await closeFilters(page)
    const scrollY = await page.evaluate(() => window.scrollY)

    await chip(page, 'Wetland').focus()
    await page.keyboard.press('Space')
    await expect(chip(page, 'Wetland')).toHaveCount(0)
    await settled(page)
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(filtersFrame(page)).toBeHidden()
    // Space removed the chip; it did not also scroll the page.
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)

    await openFilters(page)
    if (beside(page)) {
      // Shown beside the list, the filters leave the chips where they are.
      await chip(page, '< 30 cm').focus()
      await page.keyboard.press('Enter')
      await expect(row(page)).toHaveCount(0)
      await settled(page)
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
      await expect(filtersFrame(page)).toBeVisible()
    } else {
      // Shown in the list's place, the filters take the chips out of sight with the list, and no
      // key reaches a chip until they are hidden again.
      await expect(chip(page, '< 30 cm')).toBeHidden()
      await closeFilters(page)
      await chip(page, '< 30 cm').focus()
      await page.keyboard.press('Enter')
      await expect(row(page)).toHaveCount(0)
      await settled(page)
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(filtersFrame(page)).toBeHidden()
    }
  })
})

// The order is the text search, then the closest names for the whole text, then the sentence
// (typo-search.spec.ts has the note). A misspelt name alone never reaches the sentence.
test.describe('a misspelt name and a sentence', () => {
  test('a misspelt name alone is guessed as before and gets no chips, from a link too', async ({ page }) => {
    await page.goto('./?find=ospray')
    await expect(note(page)).toHaveText('No card matches “ospray”. Showing the closest names instead.')
    await expect(tiles(page)).toHaveCount(1)
    await expect(birdTile(page, 'Osprey')).toBeVisible()
    await expect(row(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('ospray')
    expect(address(page)).toBe('?find=ospray')
  })

  test('a misspelt name beside a filter word shows the bird under the chip and the note, and the link does the same', async ({ page }) => {
    await page.goto('./')
    await searchBox(page).fill('wetland ospray')
    await expect(chip(page, 'Wetland')).toBeVisible()
    await expect(note(page)).toHaveText('No card matches “ospray”. Showing the closest names instead.')
    await expect(tiles(page)).toHaveCount(1)
    await expect(birdTile(page, 'Osprey')).toBeVisible()
    await expect.poll(() => address(page)).toBe('?find=wetland%20ospray')
    const typed = await shown(page)

    // The chips end above the note, and the note above the card.
    const chips = await row(page).boundingBox()
    const guess = await note(page).boundingBox()
    const card = await tiles(page).first().boundingBox()
    expect(chips.y + chips.height).toBeLessThanOrEqual(guess.y)
    expect(guess.y + guess.height).toBeLessThanOrEqual(card.y)

    await page.reload()
    await expect(birdTile(page, 'Osprey')).toBeVisible()
    await expect(note(page)).toHaveText('No card matches “ospray”. Showing the closest names instead.')
    expect(await shown(page)).toEqual(typed)
  })
})

// The panel always wins and is never written to: a sentence narrows what the panel shows, for that
// search, and the address says the panel's filters and the sentence side by side.
test.describe('a sentence beside filters of the panel', () => {
  // Out of the list: the nests have a pick, and this nest is not it.
  const switchedOff = async (page: Page, name: string) => await tileState(tile(page, `${name} nest`)) !== 1

  test('a link with both shows the cards that fit both, and deleting the sentence gives the panel\'s own list back', async ({ page }) => {
    await page.goto('./?find=cheap%20birds%20that%20tuck&habitat=forest&nest=bowl')
    await expect(chip(page, 'food cost ≤ 1')).toBeVisible()
    await expect(row(page).locator('button')).toHaveCount(1)
    await expect(tiles(page)).toHaveCount(3)
    expect((await shown(page)).names.sort()).toEqual(['American Robin', 'Common Chaffinch', 'Yellow-Rumped Warbler'])

    // The form says what the panel filters, and nothing of the sentence.
    await openFilters(page)
    expect(await switchedOff(page, 'bowl')).toBe(false)
    expect(await switchedOff(page, 'cavity')).toBe(true)
    await expect(costSteps(page)).toHaveCount(0)
    expect(address(page)).toBe('?find=cheap%20birds%20that%20tuck&habitat=forest&nest=bowl')

    await searchBox(page).fill('')
    await expect.poll(() => address(page)).toBe('?habitat=forest&nest=bowl')
    await expect(row(page)).toHaveCount(0)
    // The forest birds with a bowl nest, and the bonus cards.
    await expect.poll(() => birdCount(page)).toBe(110)
    await expect(tiles(page)).toHaveCount(firstPage(page))
    expect(await switchedOff(page, 'cavity')).toBe(true)
  })

  test('a filter of the panel that the sentence contradicts wins: an empty list, with the chips saying what was read', async ({ page }) => {
    await page.goto(`./${FIND}&habitat=-wetland`)
    await expect(chip(page, 'Wetland')).toBeVisible()
    await expect(chip(page, 'food cost ≤ 1')).toBeVisible()
    await expect(tiles(page)).toHaveCount(0)
    expect(address(page)).toBe(`${FIND}&habitat=-wetland`)
    await expect(searchBox(page)).toHaveValue(SENTENCE)
  })
})

// The filter panel used to show the "Bird display" select only while the search text was exactly
// `images`. The select is in the panel whatever is typed now (ai-pack.spec.ts), and `images` is a
// word like any other: alone it finds no card and names no filter, so it is not read.
test.describe('the word images', () => {
  const select = (page: Page) => page.getByRole('combobox', { name: 'Bird display' })

  test('alone finds no card and gets no chips, typed or from a link; in a sentence it is a word not used; '
    + 'the picture select is in the panel either way', async ({ page }) => {
    await page.goto('./')
    await openFilters(page)
    await expect(select(page)).toBeVisible()
    await searchBox(page).fill('images')
    await expect(select(page)).toBeVisible()
    await expect(row(page)).toHaveCount(0)
    await expect(tiles(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('?find=images')

    await page.reload()
    await expect(searchBox(page)).toHaveValue('images')
    await openFilters(page)
    await expect(select(page)).toBeVisible()
    await expect(row(page)).toHaveCount(0)
    await expect(tiles(page)).toHaveCount(0)

    await searchBox(page).fill('images of wetland birds')
    await expect(select(page)).toBeVisible()
    await expect.poll(() => birdCount(page)).toBe(336)
    // The chip and the note stand above the list: where the filters stand in the list's place they
    // are drawn once the filters are hidden.
    await showList(page)
    await expect(chip(page, 'Wetland')).toBeVisible()
    await expect(row(page).locator('.understood-note')).toHaveText('Not used: “images”')
  })
})
