import { Page } from '@playwright/test'
import {
  test, expect, tiles, openFilters, closeFilters, showList, filtersButton, languageButton, languagePanel, languageRow, searchBox,
} from './fixtures'
import { manyLanguages, withLanguages } from './made-up-languages'
import { QUESTION } from './count-lines'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The language picker: a button among the filters, where the language select stood, and the panel
// it opens. It is made for sixty languages and more, and the site's own list has twelve, so these
// tests show the build with a list of 72 (made-up-languages.ts): the site's twelve as they are and
// sixty more that are only listed. language-in-filters.spec.ts has the build as it is: the rows
// above the filters, which hold nothing of the language, and the flags.
//
// The filters stand beside the list in a window from 1080px wide (src/app/search/filters-beside.ts),
// at the page's left, and in the list's place in a narrower one.
//
// A size has a test of its own, so that a size more is a test more and no test gets longer
// (README, "How long a test may take").

const LIST = manyLanguages()
const EDGE = 8
// The panel's width where the window has the room (language-picker.component.ts).
const WIDE = 640

/** The picker's panel and its parts, where they are in the window. */
const measured = (page: Page) => page.evaluate(() => {
  const box = (el: Element) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height } }
  const panel = document.querySelector('app-language-picker .panel')
  const scroll = panel.querySelector('.scroll')
  const rows = Array.from(panel.querySelectorAll('.rows.all .row'))
  return {
    kind: (panel as HTMLElement).dataset.kind,
    side: (panel as HTMLElement).dataset.side,
    panel: box(panel),
    button: box(document.querySelector('app-language-picker .language-button')),
    window: { wide: document.documentElement.clientWidth, tall: innerHeight },
    // How tall the rows are together, and how tall the box they scroll in.
    listHeight: scroll.scrollHeight,
    boxHeight: scroll.clientHeight,
    rows: rows.map(box),
    names: rows.map(row => row.querySelector('.own').textContent),
    focus: document.activeElement?.matches('app-language-picker .find input') ?? false,
    // Whether the page itself can be scrolled sideways.
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }
})

/**
 * Where the panel begins when it hangs from its button: its far edge at the button's, and never
 * nearer than its margin to either edge of the window.
 */
const farEdgeAtTheButtons = (now: { panel: { width: number }, button: { right: number }, window: { wide: number } }) =>
  Math.max(EDGE, Math.min(now.button.right - now.panel.width, now.window.wide - EDGE - now.panel.width))

/** How many columns the rows stand in, and whether they read across and then down. */
function columns(rows: { left: number, top: number }[]) {
  const lefts = [...new Set(rows.map(row => Math.round(row.left)))].sort((a, b) => a - b)
  const across = rows.every((row, at) => at === 0 || row.top > rows[at - 1].top - 0.5
    && (Math.round(row.left) > Math.round(rows[at - 1].left) || row.top > rows[at - 1].top + 0.5))
  return { count: lefts.length, across }
}

/** The elements of the page that hold an address of the site with a language in it, or name a language for a link. */
const withLanguage = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('[href], [hreflang]'))
  .filter(el => el.hasAttribute('hreflang') || (url => url.origin === location.origin && url.searchParams.has('lang'))(new URL(el.getAttribute('href'), location.href)))
  .map(el => el.outerHTML.slice(0, 120)))

async function open(page: Page, address = './') {
  const made = await withLanguages(page, LIST)
  await page.goto(address)
  await expect(tiles(page)).toHaveCount(18)
  expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
  await openFilters(page)
  await languageButton(page).click()
  await expect(languagePanel(page)).toBeVisible()
  // The rows are drawn a moment after the panel is shown: a key that came before them would find none.
  await expect(page.locator('app-language-picker .row').first()).toBeVisible()
}

test.beforeEach(async ({ context, baseURL }) => {
  // A visitor who has answered the cookie question; the tests of a first visit take the cookie away.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

/**
 * How many pixels of the search field's own words are cut off. The field says what it searches in
 * the place of what is typed into it, and hides what runs out of it: the words are as wide as the
 * field's face draws them, and the room is the field's width inside.
 */
const labelLoses = (page: Page) => page.evaluate(() => {
  const field = document.querySelector<HTMLInputElement>('app-search input.main-field')
  if (field.placeholder !== 'Search birds and bonus cards') throw new Error(`the search field says "${field.placeholder}"`)
  const [own, words] = [getComputedStyle(field), getComputedStyle(field, '::placeholder')]
  const pen = document.createElement('canvas').getContext('2d')
  pen.font = `${words.fontStyle} ${words.fontWeight} ${words.fontSize} ${words.fontFamily}`
  const room = field.clientWidth - parseFloat(own.paddingLeft) - parseFloat(own.paddingRight)
  return Math.max(0, Math.round((pen.measureText(field.placeholder).width - room) * 10) / 10)
})

/**
 * The picker's button in the open filters: its box, its name's, and whether the name is cut. `head`
 * is the row above the filters, which holds the button that shows and hides them.
 */
const buttonNow = (page: Page) => page.evaluate(() => {
  const box = (selector: string) => { const b = document.querySelector(selector).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom } }
  const name = document.querySelector('app-language-picker .language-button .name')
  return {
    button: box('app-language-picker .language-button'), name: box('app-language-picker .language-button .name'),
    filters: box('app-search aside.filters'), head: box('app-search .found'),
    cut: name.scrollWidth - name.clientWidth,
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }
})

test('the button stands among the filters, names the language, and opens the picker over the open filters', async ({ page, isMobile }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  // One picker, among the filters: the band, the search row and the row under it hold none.
  await expect(page.locator('app-language-picker')).toHaveCount(1)
  await expect(page.locator('app-search aside.filters app-language-picker')).toHaveCount(1)
  await openFilters(page)
  const button = languageButton(page)
  await expect(button).toHaveAccessibleName('Language: English')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  // The flag and the language's own name, whole, on a wide window and on a narrow one.
  await expect(button.locator('img')).toHaveAttribute('src', 'assets/icons/i18n/en.webp')
  await expect(button.locator('.name')).toBeVisible()
  await expect(button.locator('.name')).toHaveText('English')
  await expect(button.locator('mat-icon')).toHaveCount(0)

  await button.scrollIntoViewIfNeeded()
  const at = await buttonNow(page)
  expect(at.button.top).toBeGreaterThanOrEqual(at.head.bottom)
  expect(at.button.left).toBeGreaterThanOrEqual(at.filters.left)
  expect(at.button.right).toBeLessThanOrEqual(at.filters.right)
  expect(at.button.bottom).toBeLessThanOrEqual(at.filters.bottom)
  expect(at.cut).toBe(0)
  // The search field's own words are whole in the search row, which holds no button of the language beside the field.
  expect(await labelLoses(page), 'pixels of the search field\'s words that are cut off').toBeLessThan(0.5)
  // A finger gets 44 by 44 pixels.
  if (isMobile) {
    expect(at.button.bottom - at.button.top).toBeGreaterThanOrEqual(44)
    expect(at.button.right - at.button.left).toBeGreaterThanOrEqual(44)
  }
  // A press opens the picker and leaves the filters as they are. A second press closes it; on a
  // phone the sheet's veil lies over the button, and the sheet has a button of its own for that.
  await button.click()
  await expect(languagePanel(page)).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await (isMobile ? languagePanel(page).getByRole('button', { name: 'Close' }) : button).click()
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
})

// The narrowest phones. The search row holds the search field and nothing of the language, so the
// field's own words are whole there; the button stands in the filters, in a row that wraps, with
// its name whole. (The widths were six while the button stood beside the search field, around a
// rule for 343px that left with it.)
for (const width of [320, 340, 360]) {
  test(`on a phone ${width}px wide the search field's own words are whole, and the language's button is a finger's size with its name whole`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s width')
    await page.setViewportSize({ width, height: 700 })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await page.evaluate(() => document.fonts.ready)
    expect(await labelLoses(page), 'pixels of the search field\'s words that are cut off').toBeLessThan(0.5)
    await openFilters(page)
    const button = languageButton(page)
    await button.scrollIntoViewIfNeeded()
    await expect(button.locator('.name')).toHaveText('English')
    const at = await buttonNow(page)
    // The button inside the filters, a finger's size, its name whole, and nothing wider than the window.
    expect(at.button.left).toBeGreaterThanOrEqual(at.filters.left)
    expect(at.button.right).toBeLessThanOrEqual(at.filters.right)
    expect(at.button.right - at.button.left).toBeGreaterThanOrEqual(44)
    expect(at.button.bottom - at.button.top).toBeGreaterThanOrEqual(44)
    expect(at.cut).toBe(0)
    expect(at.name.right).toBeLessThanOrEqual(at.button.right + 0.5)
    expect(at.sideways).toBe(0)
    // A press on it opens the picker and leaves the filters open.
    await button.click()
    await expect(languagePanel(page)).toBeVisible()
    await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    expect((await buttonNow(page)).sideways).toBe(0)

    // The search row has a button of its own to the filters once the page's band has scrolled away
    // and the filters are hidden. It stands beside the field and takes the field's room: the field's
    // own words are whole beside it from 360px of window (by 1px there), and in a narrower one they
    // are longer than the field (by 39px at 320px, by 19px at 340px) and end in an ellipsis, not in
    // the middle of a letter.
    await page.keyboard.press('Escape')
    await expect(languagePanel(page)).toHaveCount(0)
    await closeFilters(page)
    await page.evaluate(() => window.scrollTo(0, 500))
    await expect(page.locator('app-search .fieldrow').getByRole('button', { name: 'Filters', exact: true })).toBeVisible()
    const beside = await labelLoses(page)
    if (width >= 360) expect(beside, 'pixels of the search field\'s words that are cut off beside the search row\'s own button to the filters').toBeLessThan(0.5)
    else {
      expect(beside, 'pixels the search field\'s words are longer than the field beside the search row\'s own button').toBeLessThan(45)
      expect(await page.locator('app-search input.main-field').evaluate(field =>
        [getComputedStyle(field).textOverflow, getComputedStyle(field, '::placeholder').textOverflow]),
      'how the field ends words that are longer than it: its own, and the words it says in the place of what is typed').toEqual(['ellipsis', 'ellipsis'])
    }
  })
}

test('72 languages: the panel hangs from the button with two columns that read across, then down, and scrolls by itself', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel; the phone has the sheet')
  await open(page)
  const now = await measured(page)
  expect(now.names).toHaveLength(72)
  expect(now.kind).toBe('panel')
  expect(now.panel.width).toBe(WIDE)
  expect(now.focus, 'the search field has the keyboard').toBe(true)
  expect(columns(now.rows)).toEqual({ count: 2, across: true })
  // More rows than the box shows: they scroll in the panel, and the page does not move for them.
  expect(now.listHeight).toBeGreaterThan(now.boxHeight)
  // In the open filters the button stands low in a window 800px tall, so the panel stands over it.
  expect(now.side).toBe('above')
  expect(now.panel.top).toBeGreaterThanOrEqual(EDGE)
  expect(now.panel.bottom).toBeLessThanOrEqual(now.button.top)
  // The panel ends where the button ends wherever the window has the room for that. Beside the
  // list the filters stand at the page's left, where it has not: there the panel begins at the
  // window's margin and reaches over the button's whole width.
  expect(Math.round(now.panel.left)).toBe(Math.round(farEdgeAtTheButtons(now)))
  expect(now.button.right, 'the filters stand at the page\'s left').toBeLessThan(WIDE + EDGE)
  expect(now.panel.left).toBe(EDGE)
  expect(now.panel.left).toBeLessThanOrEqual(now.button.left)
  expect(now.panel.right).toBeGreaterThanOrEqual(now.button.right)
  expect(now.overflow).toBe(0)
  // Every row begins with a flag, and the panel holds no other picture.
  await expect(languagePanel(page).locator('.row > img.flag:first-child')).toHaveCount(73)
  await expect(languagePanel(page).locator('picture, svg, img:not(.flag)')).toHaveCount(0)
})

test('72 languages on a phone: a sheet from the bottom over 86% of the height, one column, rows 46px high', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the phone\'s sheet; the desktop has the panel')
  await open(page)
  const now = await measured(page)
  expect(now.names).toHaveLength(72)
  expect(now.kind).toBe('sheet')
  expect(now.panel.left).toBe(0)
  expect(now.panel.right).toBe(now.window.wide)
  expect(Math.round(now.panel.bottom)).toBe(now.window.tall)
  expect(now.panel.height / now.window.tall).toBeCloseTo(0.86, 2)
  expect(now.focus, 'the search field has the keyboard').toBe(true)
  expect(columns(now.rows)).toEqual({ count: 1, across: true })
  for (const row of now.rows.slice(0, 10)) expect(row.height).toBeGreaterThanOrEqual(46)
  expect(now.listHeight).toBeGreaterThan(now.boxHeight)
  expect(now.overflow).toBe(0)
  // The page behind takes no press while the sheet is up: a press beside the sheet, where the
  // search row is, closes the sheet, leaves the filters open and types nothing into the field.
  await page.touchscreen.tap(now.window.wide / 2, 40)
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(searchBox(page)).not.toBeFocused()
})

test('"Your languages" come first: the one in use, the browser\'s that the site has, and English', async ({ page, context, baseURL }) => {
  // A browser set to Finnish, then Arabic of Egypt, then a language the site does not have.
  await page.addInitScript(() => Object.defineProperty(navigator, 'languages', { get: () => ['fi-FI', 'ar-EG', 'tlh'] }))
  await context.addCookies([{ name: 'language', value: 'de', url: baseURL }])
  await open(page)
  const yours = page.locator('app-language-picker .rows.yours .row .own')
  await expect(yours).toHaveText(['Deutsch', 'suomi', 'العربية', 'English'])
  // All languages follow, by their own names, each script together, with the English name beside each.
  const all = await page.locator('app-language-picker .rows.all .row').evaluateAll(rows =>
    rows.map(row => ({ own: row.querySelector('.own').textContent, english: row.querySelector('.english')?.textContent ?? null, lang: row.querySelector('.own').getAttribute('lang') })))
  const sorted = [...all].sort((a, b) => new Intl.Collator('und').compare(a.own, b.own))
  expect(all.map(row => row.own)).toEqual(sorted.map(row => row.own))
  expect(all.find(row => row.lang === 'ko')).toEqual({ own: '한국어', english: 'Korean', lang: 'ko' })
  expect(all.find(row => row.lang === 'en').english, 'English is written once').toBeNull()
  // The language in use is marked in both groups.
  await expect(page.locator('app-language-picker .row[aria-current="true"] .own')).toHaveText(['Deutsch', 'Deutsch'])
})

test('the search field finds a language by its own name, its English name or its code', async ({ page }) => {
  await open(page)
  const names = page.locator('app-language-picker .rows.all .row .own')
  const find = page.getByRole('searchbox', { name: 'Search languages' })
  await expect(find).toBeFocused()
  // How many cards the list has, as the row above the filters says it, and the card it begins with.
  const found = page.locator('app-search .found h1.count')
  await expect(found).toHaveText('808 cards')
  const first = tiles(page).first().locator('mat-card')
  const begins = await first.getAttribute('aria-label')
  expect(begins).toBeTruthy()
  await page.keyboard.type('po')
  await expect(names).toHaveText(['Polski', 'Português'])
  await expect(page.locator('app-language-picker .rows.yours')).toHaveCount(0)
  await find.fill('korean')
  await expect(names).toHaveText(['한국어'])
  await find.fill('zh-hant')
  await expect(names).toHaveCount(1)
  await find.fill('qqqq')
  await expect(names).toHaveCount(0)
  await expect(languagePanel(page).getByRole('status')).toHaveText('No language found.')
  // Nothing typed here is a search of the site: the address, the site's own search field and the
  // list are as they were. (The list may have taken its next cards while the page was brought to
  // the button, so it is held to the cards it has and not to the eighteen it began with.)
  expect(new URL(page.url()).search).toBe('')
  await expect(searchBox(page)).toHaveValue('')
  await expect(found).toHaveText('808 cards')
  await expect(first).toHaveAttribute('aria-label', begins)
})

test('a language that is only partly there says so, and one that has shipped does not', async ({ page }) => {
  const made = await withLanguages(page, manyLanguages({ de: { state: 'shipped' }, fi: { state: 'shipped', read: 'a reader' } }))
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  expect(made.times()).toBe(1)
  await openFilters(page)
  await languageButton(page).click()
  for (const name of ['Deutsch', 'suomi', 'English']) await expect(languageRow(page, name).locator('.partly')).toHaveCount(0)
  await expect(languageRow(page, 'Polski').locator('.partly')).toHaveText('partly translated')
  await expect(page.locator('app-language-picker .rows.all .partly')).toHaveCount(69)
})

test('the arrow keys go through the rows, and Escape closes the panel and gives the keyboard back to the button', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a keyboard')
  await open(page)
  const focused = () => page.evaluate(() => (document.activeElement as HTMLElement).dataset.code ?? document.activeElement.tagName)
  await page.keyboard.press('ArrowDown')
  // "Your languages" is the one row, English; the rows of all languages follow.
  expect(await focused()).toBe('en')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  const second = await focused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowDown')
  expect(await focused()).toBe(second)
  for (let step = 0; step < 4; step++) await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('searchbox', { name: 'Search languages' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(languageButton(page)).toBeFocused()
  // Enter on the button opens the picker and leaves the filters open; Enter on a row picks it.
  await page.keyboard.press('Enter')
  await expect(languagePanel(page)).toBeVisible()
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.type('deutsch')
  // The rows follow the typing a moment later, and the test's keys come faster than a hand's: an
  // arrow key that came before the rows had followed went to a row that was then taken away.
  await expect(page.locator('app-language-picker .row')).toHaveCount(1)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(languageButton(page)).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(languageButton(page)).toHaveAccessibleName('Language: Deutsch')
})

test('a row is a button: no element of the page holds an address with a language in it', async ({ page }) => {
  await open(page)
  await expect(page.locator('app-language-picker .row').first()).toBeVisible()
  expect(await page.locator('app-language-picker .row').evaluateAll(rows => rows.every(row => row.tagName === 'BUTTON'))).toBe(true)
  await expect(page.locator('app-language-picker a, app-language-picker [href]')).toHaveCount(0)
  expect(await withLanguage(page)).toEqual([])
  // A pick shows the language and closes the panel.
  await languageRow(page, 'Deutsch').click()
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  // The language is written when its file arrives, and the page is drawn in it in its next pass: two
  // frames in the page, which that pass comes before, and then the read that nothing holds such an address.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await withLanguage(page)).toEqual([])
})

test('with a language that reads right to left in use, the panel is still inside the window', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'language', value: 'ar', url: baseURL }])
  await open(page)
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const now = await measured(page)
  expect(now.panel.left).toBeGreaterThanOrEqual(0)
  expect(now.panel.right).toBeLessThanOrEqual(now.window.wide)
  expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall)
  expect(now.overflow).toBe(0)
  await expect(page.locator('app-language-picker .rows.yours .row .own')).toHaveText(['العربية', 'English'])
})

test('the way to the page about helping with a language is at the foot of the panel', async ({ page }) => {
  await open(page)
  const about = languagePanel(page).getByRole('button', { name: 'More about language support' })
  await about.scrollIntoViewIfNeeded()
  await about.click()
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Contribute to your language' })).toBeVisible()
})

// ---- The panel stays inside the window, at every size ----

const SIZES = [
  ...Array.from({ length: 16 }, (_, step) => ({ width: 600 + 20 * step, height: 800 })),
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
]

for (const size of SIZES) {
  test(`at ${size.width}x${size.height} the open panel is inside the window, 8px from its edges, and takes its own presses`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'the sizes of a desktop window')
    await page.setViewportSize(size)
    await open(page)
    const now = await measured(page)
    expect(now.kind).toBe('panel')
    expect(now.panel.left).toBeGreaterThanOrEqual(EDGE)
    expect(now.panel.right).toBeLessThanOrEqual(now.window.wide - EDGE)
    expect(now.panel.top).toBeGreaterThanOrEqual(EDGE)
    expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
    // As wide as it is made to be, or as the window leaves it between its two margins.
    expect(now.panel.width).toBe(Math.min(WIDE, size.width - 2 * EDGE))
    expect(now.focus).toBe(true)
    expect(now.overflow).toBe(0)
    // The first rows and the search field take a press at their middle, and the button itself is whole in the filters.
    const missed = await page.evaluate(() => {
      const controls = [document.querySelector('app-language-picker .find input'), ...Array.from(document.querySelectorAll('app-language-picker .row')).slice(0, 5)]
      return controls.filter(control => {
        const box = control.getBoundingClientRect()
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return !(hit === control || control.contains(hit))
      }).map(control => control.textContent.trim() || control.tagName)
    })
    expect(missed).toEqual([])
    const at = await buttonNow(page)
    expect(at.button.left).toBeGreaterThanOrEqual(at.filters.left)
    expect(at.button.right).toBeLessThanOrEqual(at.filters.right)
    expect(at.cut).toBe(0)
  })
}

test('the panel stands above its button where less than 320px are free under it and more above', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel')
  // The button stands at the foot of the open filters: in a window 800px tall that is low.
  await open(page)
  const now = await measured(page)
  expect(now.window.tall - now.button.bottom).toBeLessThan(320 + EDGE)
  expect(now.kind).toBe('panel')
  expect(now.side).toBe('above')
  expect(now.panel.bottom).toBeLessThanOrEqual(now.button.top)
  expect(now.panel.top).toBeGreaterThanOrEqual(EDGE)
  expect(now.focus).toBe(true)
})

test('the panel hangs under its button where the window has the room there', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel')
  // The button stands at the foot of the filters, some 900px down the page beside the list: the
  // window that has the room under it is taller than that by the panel's least height and more.
  await page.setViewportSize({ width: 1280, height: 1400 })
  await open(page)
  const now = await measured(page)
  expect(now.window.tall - now.button.bottom).toBeGreaterThanOrEqual(320 + EDGE + 6)
  expect(now.kind).toBe('panel')
  expect(now.side).toBe('below')
  expect(now.panel.top).toBeGreaterThanOrEqual(now.button.bottom)
  expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
  expect(now.focus).toBe(true)
})

// ---- A first visit: the button and the panel with the cookie question unanswered ----

for (const size of [{ width: 1280, height: 800 }, { width: 1000, height: 800 }, { width: 390, height: 844 }]) {
  test(`with the cookie question unanswered at ${size.width}x${size.height}, the button, its neighbours in the filters and every part of the open picker take a press at their middle`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== (size.width < 600), 'a phone\'s size in the phone project, the others in the desktop project')
    await context.clearCookies()
    await page.setViewportSize(size)
    const made = await withLanguages(page, LIST)
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    expect(made.times()).toBe(1)
    const question = page.getByRole('region', { name: QUESTION })
    await expect(question).toBeVisible()
    await openFilters(page)
    // Beside the list the filters leave the question in sight. In the list's place they are drawn
    // and the question, which stands over the list, is not, until they are hidden again.
    const besideTheList = size.width >= FILTERS_BESIDE
    await expect(question).toBeVisible({ visible: besideTheList })

    // What a press at the middle of each such control would hit instead of it. A control outside a
    // list that scrolls is first brought on screen; a row counts where its middle is in the part of
    // the list that the panel shows.
    const missed = (selector: string) => page.evaluate(selector => {
      const controls = Array.from(document.querySelectorAll(selector))
      return { tried: controls.length, missed: controls.filter(control => {
        const list = control.closest('.scroll')
        if (!list) control.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        const box = control.getBoundingClientRect()
        const within = list?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight }
        const y = box.top + box.height / 2
        if (!box.width || (list && (y <= within.top || y >= within.bottom))) return false
        const hit = document.elementFromPoint(box.left + box.width / 2, y)
        return !(hit === control || control.contains(hit))
      }).map(control => control.getAttribute('aria-label') || control.textContent.trim().replace(/\s+/g, ' ') || control.tagName) }
    }, selector)

    // The button, and what stands beside it in the filters: the field of the bonus cards before it,
    // the five tiles of the expansions after it.
    const beside = 'app-language-picker .language-button, section.fgroup[aria-labelledby="fg-bonus"] mat-form-field, '
      + 'section.fgroup[aria-labelledby="fg-expansions"] button.tile'
    expect(await missed(beside)).toEqual({ tried: 7, missed: [] })
    await languageButton(page).click()
    await expect(languagePanel(page)).toBeVisible()
    await expect(page.locator('app-language-picker .row').first()).toBeVisible()
    const parts = await missed('app-language-picker .find input, app-language-picker .find button, app-language-picker .row')
    expect(parts.tried).toBeGreaterThan(70)
    expect(parts.missed).toEqual([])
    // With the panel closed again the button, its neighbours and the search field are where a press
    // finds them, and so is the question: beside the filters, or once they are hidden again.
    await page.keyboard.press('Escape')
    await expect(languagePanel(page)).toHaveCount(0)
    await expect(languageButton(page)).toBeFocused()
    expect(await missed(`${beside}, app-search input.main-field`)).toEqual({ tried: 5, missed: [] })
    await showList(page)
    await expect(question).toBeVisible()
    expect(await missed('app-consent button, app-search input.main-field')).toEqual({ tried: 3, missed: [] })
    await expect(searchBox(page)).toBeEditable()
    // Nothing was stored by looking: the question is still unanswered and no language is kept.
    expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
  })
}
