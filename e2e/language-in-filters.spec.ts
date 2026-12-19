import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import {
  test, expect, tiles, openFilters, closeFilters, filtersButton, filtersFrame, filtersOpen,
  languageButton, languagePanel, languageRow, searchBox, firstPage,
} from './fixtures'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The language picker stands among the filters, where the language select stood. Nothing above the
// filters holds anything of the language: not the page's band, not the search row, which holds the
// search field, and not the row under it, which holds the button that shows and hides the filters,
// the number of cards and Reset. So a press on that button shows or hides the filters, every time.
// These tests are of the build as it is, with its own list of languages (i18n/languages.json);
// language-picker.spec.ts has the picker with a list of 72.
//
// The filters stand beside the list in a window from 1080px wide (src/app/search/filters-beside.ts),
// where they are shown when the page opens, and in the list's place in a narrower one, where they are
// hidden then.

const LANGUAGES: { code: string, name: string }[] = JSON.parse(readFileSync('i18n/languages.json', 'utf8'))
const SITE = process.env.E2E_SITE || 'dist/wingsearch'

/** A text of the interface as the build's file of a language has it: the language's words, or the English text where it has none. */
const wordsOf = (code: string, text: string): string =>
  (JSON.parse(readFileSync(`${SITE}/assets/data/i18n/${code}.json`, 'utf8')).other[text]?.Translated as string | null) || text

// A row of the picker is one line: the flag, both names and the mark of a language that is partly
// there. A language whose names and mark are longer than a column is wide is named here with the
// screens on which its row takes two lines, and is held to two there.
type Screen = 'desktop' | 'phone'
const TWO_LINES: { [code: string]: Screen[] } = {
  nb: ['desktop'],
  'pt-PT': ['desktop', 'phone'],
  'zh-Hans': ['desktop'],
  'zh-Hant': ['desktop'],
}
// The rows that take two lines on the narrowest phone, 320px wide, where a row has less room than
// on the phone project's 390px: there a row of two lines is 59.7px tall and a row of one 46px.
const TWO_LINES_AT_320 = ['nb', 'pt-PT', 'zh-Hans', 'zh-Hant']
const EDGE = 8
// The room between the picker's panel and its button (language-picker.component.ts).
const GAP = 6

test.beforeEach(async ({ context, baseURL }) => {
  // A visitor who has answered the cookie question; language-picker.spec.ts has the first visit.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

async function start(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await page.evaluate(() => document.fonts.ready)
}

/** Whether the filters stand beside the list in this window. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

/** The page has drawn what the last press changed: two frames, which its next pass comes before. */
const rested = (page: Page) =>
  page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/** How much wider than its window the page is: what a visitor could scroll sideways. */
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** The open picker's panel, its button and the window. */
const measured = (page: Page) => page.evaluate(() => {
  const box = (el: Element) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height } }
  const panel = document.querySelector<HTMLElement>('app-language-picker .panel')
  return {
    kind: panel.dataset.kind,
    side: panel.dataset.side,
    panel: box(panel),
    button: box(document.querySelector('app-language-picker .language-button')),
    window: { wide: document.documentElement.clientWidth, tall: innerHeight },
  }
})

async function openPicker(page: Page) {
  await openFilters(page)
  await languageButton(page).click()
  await expect(languagePanel(page)).toBeVisible()
  await expect(page.locator('app-language-picker .row').first()).toBeVisible()
}

test('the search row holds the search field, the row under it the filters\' button and Reset, and neither holds anything of the language, which stands among the filters', async ({ page, isMobile }) => {
  await start(page)
  const [SEARCH, UNDER] = ['app-search .fieldrow', 'app-search .found']
  // Everything that is drawn in a row and takes a press or the keyboard for itself, by its name:
  // what it is labelled with, or its words without its symbol. (From 1024px of window the search row
  // has the head's thin form laid out in it, which is shown down the list and not at the page's top:
  // header-hop.spec.ts. What is laid out and not shown is not drawn.)
  const controls = (row: string) => page.locator(row).locator('button, [role="button"], a[href], select, input, textarea, [aria-haspopup]')
    .evaluateAll(els => els.filter(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden').map(el => {
      const words = [...el.childNodes].filter(node => !(node instanceof Element && node.matches('mat-icon'))).map(node => node.textContent)
      return el.getAttribute('aria-label') || words.join('').trim() || el.tagName
    }))
  expect(await controls(SEARCH)).toEqual(['Search birds and bonus cards'])
  // The filters are shown beside the list when the page opens, and hidden where they would take its place.
  expect(await controls(UNDER)).toEqual([beside(page) ? 'Hide filters' : 'Filters', 'Reset'])
  // One button shows and hides the filters, and says which of the two it will do.
  await expect(filtersButton(page)).toHaveCount(1)
  await expect(filtersButton(page)).toHaveAttribute('aria-controls', 'site-filters')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(beside(page)))
  await expect(filtersFrame(page)).toHaveAttribute('id', 'site-filters')
  // Nothing of the language in the page's band, in the search row or in the row under it.
  await expect(page.locator(`app-site-band, ${SEARCH}, ${UNDER}`)).toHaveCount(3)
  await expect(page.locator(`app-site-band, ${SEARCH}, ${UNDER}`)
    .locator('app-language-picker, [aria-label^="Language"], img[src*="icons/i18n"]')).toHaveCount(0)
  // With a text in the field, the field's own button to clear it.
  await searchBox(page).fill('heron')
  await expect.poll(() => controls(SEARCH)).toEqual(['Search birds and bonus cards', 'Clear'])
  await searchBox(page).fill('')
  await expect.poll(() => controls(SEARCH)).toEqual(['Search birds and bonus cards'])

  // The picker: in a group of its own inside the filters, named by its heading, after the group of
  // the bonus cards and before the expansions.
  const place = await page.evaluate(() => {
    const picker = document.querySelector('app-language-picker')
    const own = picker.closest('section.fgroup')
    const heading = (section: Element | null) => section?.getAttribute('aria-labelledby') ?? ''
    return {
      pickers: document.querySelectorAll('app-language-picker').length,
      group: heading(own),
      named: document.getElementById(heading(own))?.textContent.trim(),
      before: heading(own?.previousElementSibling ?? null),
      after: heading(own?.nextElementSibling ?? null),
      inFilters: !!picker.closest('app-search aside.filters .filters-form'),
    }
  })
  expect(place.pickers).toBe(1)
  expect(place.group).toBe('fg-language')
  expect(place.named).toBe('Language')
  expect(place.before).toBe('fg-bonus')
  expect(place.after).toBe('fg-expansions')
  expect(place.inFilters).toBe(true)

  // With the filters hidden the button is not there to see or to press; shown, it is, with the flag
  // and the name of the language in use, whole, and one name for a screen reader.
  if (await filtersOpen(page)) await closeFilters(page)
  await expect(languageButton(page)).toBeHidden()
  await openFilters(page)
  const button = languageButton(page)
  await button.scrollIntoViewIfNeeded()
  await expect(button).toBeVisible()
  await expect(button).toHaveAccessibleName('Language: English')
  await expect(button.locator('.name')).toHaveText('English')
  await expect(button.locator('img')).toHaveAttribute('src', 'assets/icons/i18n/en.webp')
  await expect(button.locator('img')).toHaveAttribute('alt', '')
  const at = await page.evaluate(() => {
    const box = (selector: string) => { const b = document.querySelector(selector).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height } }
    const name = document.querySelector('app-language-picker .language-button .name')
    return {
      button: box('app-language-picker .language-button'), flag: box('app-language-picker .language-button img'), name: box('app-language-picker .language-button .name'),
      filters: box('app-search aside.filters'), head: box('app-search .found'),
      cut: name.scrollWidth - name.clientWidth,
    }
  })
  // Under the row that holds the filters' button, and inside the filters.
  expect(at.button.top).toBeGreaterThanOrEqual(at.head.bottom)
  expect(at.button.left).toBeGreaterThanOrEqual(at.filters.left)
  expect(at.button.right).toBeLessThanOrEqual(at.filters.right)
  expect(at.button.bottom).toBeLessThanOrEqual(at.filters.bottom)
  // The flag before the name, 16px high, and the name whole.
  expect(at.flag.height).toBe(16)
  expect(at.flag.right).toBeLessThanOrEqual(at.name.left)
  expect(at.cut).toBe(0)
  expect(at.name.right).toBeLessThanOrEqual(at.button.right + 0.5)
  // A finger gets 44 by 44 pixels.
  if (isMobile) {
    expect(at.button.width).toBeGreaterThanOrEqual(44)
    expect(at.button.height).toBeGreaterThanOrEqual(44)
  }
})

test('twenty presses in a row at each of four places of the filters\' button each show or hide the filters', async ({ page, isMobile }) => {
  // Eighty presses, and the list is laid out anew at each: beside the list it changes its width, and
  // in a narrower window it is drawn again when the filters leave its place.
  test.slow()
  await start(page)
  const PLACES = ['its middle', 'just inside its left end', 'just inside its right end', 'just inside its lower edge'] as const
  // Where a place of the button is now, and whether a press there is the button's own. It is read
  // before every press: the button says "Filters" or "Hide filters" and is as wide as its words, and
  // where the filters take the list's place the page is brought to the button's row when they open.
  const point = (place: typeof PLACES[number]) => filtersButton(page).evaluate((button, place) => {
    const box = button.getBoundingClientRect()
    const [midX, midY] = [box.left + box.width / 2, box.top + box.height / 2]
    const at = {
      'its middle': { x: midX, y: midY },
      'just inside its left end': { x: box.left + 3, y: midY },
      'just inside its right end': { x: box.right - 3, y: midY },
      'just inside its lower edge': { x: midX, y: box.bottom - 3 },
    }[place]
    const hit = document.elementFromPoint(at.x, at.y)
    return { ...at, own: !!hit && button.contains(hit), inWindow: at.x > 0 && at.x < innerWidth && at.y > 0 && at.y < innerHeight }
  }, place)

  // The filters are shown beside the list when the page opens, and hidden where they would take its place.
  let open = beside(page)
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', String(open))
  for (const place of PLACES) {
    for (let press = 1; press <= 20; press++) {
      const at = await point(place)
      expect(at.inWindow, `press ${press}: ${place} is in the window`).toBe(true)
      expect(at.own, `press ${press}: ${place} is the button's own`).toBe(true)
      if (isMobile) await page.touchscreen.tap(at.x, at.y)
      else await page.mouse.click(at.x, at.y)
      open = !open
      await expect(filtersButton(page), `press ${press} at ${place}`).toHaveAttribute('aria-expanded', String(open))
      await rested(page)
    }
    // What the button says of the filters is what is drawn: its words, and the filters themselves.
    await expect(filtersButton(page), `after twenty presses at ${place}`).toHaveText(open ? 'Hide filters' : 'Filters')
    await expect(filtersFrame(page), `after twenty presses at ${place}`).toBeVisible({ visible: open })
  }
  // Four times twenty presses: the filters are as the page opened them, and nothing but the filters was opened.
  expect(open).toBe(beside(page))
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(searchBox(page)).toHaveValue('')
  expect(new URL(page.url()).search).toBe('')
})

// The usual size of each project, and the narrowest phone.
for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
  test(`at ${size.width}x${size.height} no page is wider than its window with the filters closed, open and with the picker open, and the picker is inside the window`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (size.width < 600), 'a phone\'s size in the phone project, the other in the desktop project')
    await page.setViewportSize(size)
    await start(page)
    // Beside the list the filters are shown when the page opens: they are hidden first there.
    if (await filtersOpen(page)) await closeFilters(page)
    await expect(filtersFrame(page)).toBeHidden()
    expect(await sideways(page), 'with the filters closed').toBe(0)
    await openFilters(page)
    expect(await sideways(page), 'with the filters open').toBe(0)
    await languageButton(page).click()
    await expect(languagePanel(page)).toBeVisible()
    await expect(page.locator('app-language-picker .row').first()).toBeVisible()
    expect(await sideways(page), 'with the picker open').toBe(0)
    const now = await measured(page)
    if (isMobile) {
      // The sheet: from the window's foot, as wide as the window.
      expect(now.kind).toBe('sheet')
      expect(now.panel.left).toBe(0)
      expect(now.panel.right).toBe(now.window.wide)
      expect(Math.round(now.panel.bottom)).toBe(now.window.tall)
      expect(now.panel.top).toBeGreaterThan(0)
    } else {
      // The panel: 8px from every edge of the window, on one side of the button. Its far edge is
      // at its button's where the window has the room for that. Beside the list the filters stand
      // at the page's left, where it has not: there the panel begins at the window's margin.
      expect(now.kind).toBe('panel')
      expect(now.panel.left).toBeGreaterThanOrEqual(EDGE)
      expect(now.panel.right).toBeLessThanOrEqual(now.window.wide - EDGE)
      expect(now.panel.top).toBeGreaterThanOrEqual(EDGE)
      expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
      expect(Math.round(now.panel.left))
        .toBe(Math.round(Math.max(EDGE, Math.min(now.button.right - now.panel.width, now.window.wide - EDGE - now.panel.width))))
      expect(now.panel.left).toBeLessThanOrEqual(now.button.left)
      expect(now.panel.right).toBeGreaterThanOrEqual(now.button.right)
      if (now.side === 'above') expect(now.panel.bottom).toBeLessThanOrEqual(now.button.top)
      else expect(now.panel.top).toBeGreaterThanOrEqual(now.button.bottom)
    }
    // The filters stay open under the picker, and after it.
    await page.keyboard.press('Escape')
    await expect(languagePanel(page)).toHaveCount(0)
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(filtersFrame(page)).toBeVisible()
  })
}

test.describe('where the filters stand in the list\'s place', () => {
  // Lower than the usual window, so that the page is long enough to bring the button to its top.
  test.use({ viewport: { width: 1000, height: 600 } })

  test('with the page scrolled until the button is near the window\'s top, the panel hangs under it and goes with it', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the desktop\'s panel; the phone has the sheet wherever the button is')
    await start(page)
    await openFilters(page)
    // Near the window's top is under the search row, which stays there: 64px of it.
    await page.evaluate(() => scrollBy(0, document.querySelector('app-language-picker .language-button').getBoundingClientRect().top - 100))
    await languageButton(page).click()
    await expect(languagePanel(page)).toBeVisible()
    const now = await measured(page)
    expect(Math.round(now.button.top)).toBe(100)
    expect(now.kind).toBe('panel')
    expect(now.side).toBe('below')
    expect(now.panel.top).toBeGreaterThanOrEqual(now.button.bottom)
    expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
    // The page scrolled under the open panel: the panel is where its button is. The wheel is turned
    // over the page beside the panel, which begins at the button's left: over the panel it would be the panel's own.
    expect(now.panel.right, 'the window has room beside the panel').toBeLessThan(now.window.wide - 40)
    await page.mouse.move(now.panel.right + 20, 560)
    await page.mouse.wheel(0, -40)
    await expect.poll(async () => Math.round((await measured(page)).button.top)).toBe(140)
    await expect.poll(async () => { const then = await measured(page); return Math.round(then.panel.top - then.button.bottom) }).toBe(GAP)
  })
})

test('beside the list the filters scroll by themselves, and the open panel goes with its button when they do', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel; the phone has the sheet wherever the button is')
  await start(page)
  await openFilters(page)
  // The filters are taller than the room they have beside the list in a window 800px tall. They are
  // scrolled, with the page at its top, until the button is in the window, low in it: the
  // expansions and the promo packs follow the button, so that is not the filters' end.
  const room = await filtersFrame(page).evaluate(filters => {
    const button = filters.querySelector('app-language-picker .language-button')
    // A control that is brought into view keeps 72px free under itself, for the filters' foot: the
    // button stands a little higher than that, so that the press on it moves nothing.
    filters.scrollTop += button.getBoundingClientRect().bottom - (innerHeight - 80)
    return { scrolled: filters.scrollTop, y: scrollY, low: innerHeight - button.getBoundingClientRect().bottom }
  })
  expect(room.low, 'from the button\'s foot to the window\'s lower edge').toBeCloseTo(80, 0)
  expect(room.scrolled, 'the filters scroll by themselves').toBeGreaterThan(40)
  expect(room.y).toBe(0)
  await languageButton(page).click()
  await expect(languagePanel(page)).toBeVisible()
  const now = await measured(page)
  expect(await page.evaluate(() => scrollY), 'the page did not move for the press').toBe(0)
  expect(now.kind).toBe('panel')
  expect(now.side).toBe('above')
  expect(Math.round(now.button.top - now.panel.bottom)).toBe(GAP)
  // The wheel over the filters scrolls them and not the page, and the panel is where its button is.
  await page.mouse.move(now.button.left + 20, now.button.top + 20)
  await page.mouse.wheel(0, -40)
  await expect.poll(async () => Math.round((await measured(page)).button.top)).toBe(Math.round(now.button.top) + 40)
  await expect.poll(async () => { const then = await measured(page); return Math.round(then.button.top - then.panel.bottom) }).toBe(GAP)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  expect(await filtersFrame(page).evaluate(filters => filters.scrollTop)).toBe(room.scrolled - 40)
})

test('every language has its flag in the open picker, loaded, before its name, and the rows stand still', async ({ page, isMobile }) => {
  await start(page)
  await openPicker(page)
  const flags = page.locator('app-language-picker .row img')
  // Every language of the list, and English once more under "Your languages".
  await expect(flags).toHaveCount(LANGUAGES.length + 1)
  await expect.poll(() => flags.evaluateAll(imgs => imgs.every(img => (img as HTMLImageElement).complete))).toBe(true)
  const rows = await page.locator('app-language-picker .row').evaluateAll(rows => rows.map(row => {
    const img = row.querySelector('img')
    const box = img.getBoundingClientRect()
    const own = row.querySelector('.own').getBoundingClientRect()
    return {
      code: (row as HTMLElement).dataset.code, all: !!row.closest('.rows.all'),
      src: img.getAttribute('src'), alt: img.getAttribute('alt'), natural: img.naturalWidth,
      first: row.firstElementChild === img, width: box.width, height: box.height,
      beforeName: box.right <= own.left, tall: row.getBoundingClientRect().height,
    }
  }))
  expect(rows.filter(row => row.all).map(row => row.code).sort()).toEqual(LANGUAGES.map(language => language.code).sort())
  for (const row of rows) {
    expect(row.src, row.code).toBe(`assets/icons/i18n/${row.code}.webp`)
    expect(row.natural, `the flag of ${row.code} has loaded`).toBeGreaterThan(0)
    expect(row.alt, row.code).toBe('')
    expect(row.first, row.code).toBe(true)
    expect([row.width, row.height], row.code).toEqual([32, 16])
    expect(row.beforeName, `the flag of ${row.code} stands before the name`).toBe(true)
    // A row is one line: the flag, both names and the mark of a language that is partly there.
    // (TWO_LINES names the rows that take two.)
    const line = isMobile ? 47 : 41
    if ((TWO_LINES[row.code] ?? []).includes(isMobile ? 'phone' : 'desktop')) {
      expect(row.tall, `the row of ${row.code} takes two lines`).toBeGreaterThan(line)
      expect(row.tall, `the row of ${row.code} takes no more than two lines`).toBeLessThanOrEqual(isMobile ? 61 : 57)
    } else expect(row.tall, `the row of ${row.code}`).toBeLessThanOrEqual(line)
  }
  // The flags are the panel's only pictures.
  await expect(languagePanel(page).locator('picture, svg, img:not(.flag)')).toHaveCount(0)
})

test('on the narrowest phone, 320px wide, the rows that take two lines are the ones the spec names, and no row takes more', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone\'s size in the phone project')
  await page.setViewportSize({ width: 320, height: 640 })
  await start(page)
  await openPicker(page)
  const rows = page.locator('app-language-picker .rows.all .row')
  await expect(rows).toHaveCount(LANGUAGES.length)
  const tall = () => rows.evaluateAll(rows => rows.map(row => ({ code: (row as HTMLElement).dataset.code, tall: row.getBoundingClientRect().height })))
  // A row's lines follow its letters' widths, so the rows are read until the faces have drawn them.
  await expect.poll(async () => (await tall()).filter(row => row.tall > 47).map(row => row.code).sort(), 'the rows of more than one line')
    .toEqual([...TWO_LINES_AT_320].sort())
  for (const row of await tall()) {
    expect(row.tall, `the row of ${row.code} takes no more than two lines`).toBeLessThanOrEqual(61)
  }
})

test('a pick by its row shows the page in that language and its flag on the button, and leaves the filters open', async ({ page }) => {
  await start(page)
  await openPicker(page)
  await languageRow(page, 'Deutsch').click()
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const button = languageButton(page)
  // The button's name is one sentence, in German's words where the build's German file has them.
  await expect(button).toHaveAccessibleName(wordsOf('de', 'Language: {name}').replace('{name}', 'Deutsch'))
  await expect(button.locator('.name')).toHaveText('Deutsch')
  await expect(button.locator('img')).toHaveAttribute('src', 'assets/icons/i18n/de.webp')
  await expect.poll(() => button.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(filtersFrame(page)).toBeVisible()
  // And back.
  await button.click()
  await languageRow(page, 'English').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(button.locator('img')).toHaveAttribute('src', 'assets/icons/i18n/en.webp')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(filtersFrame(page)).toBeVisible()
})
