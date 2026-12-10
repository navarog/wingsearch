import { Page } from '@playwright/test'
import { test, expect, tiles, languageButton, languagePanel, languageRow, searchBox } from './fixtures'
import { manyLanguages, withLanguages } from './made-up-languages'
import { QUESTION } from './count-lines'

// The language picker: a button at the end of the search row, before the arrow that opens the
// filters, and the panel it opens. It is made for sixty languages and more, so these tests show the
// build with a list of 72 (made-up-languages.ts), whatever the site's own list holds: the twelve
// languages the site had when the picker was built, as they were listed then, and sixty more that
// are only listed.
//
// A size has a test of its own, so that a size more is a test more and no test gets longer
// (README, "How long a test may take").

const LIST = manyLanguages()
const EDGE = 8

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
 * How many pixels of the search field's label are cut off: where its words end against where the
 * field, which hides what runs out of it, ends. The label's own box says nothing: it ends with its field.
 */
const labelLoses = (page: Page) => page.evaluate(() => {
  const field = document.querySelector('mat-panel-title > mat-form-field')
  const label = field.querySelector('label')
  const words = document.createRange()
  words.selectNodeContents(label)
  let edge = field.getBoundingClientRect().right
  for (let el: Element = label; el !== field; el = el.parentElement) {
    const style = getComputedStyle(el)
    if (style.overflowX !== 'visible' || style.textOverflow === 'ellipsis') edge = Math.min(edge, el.getBoundingClientRect().right)
  }
  return Math.max(0, Math.round((words.getBoundingClientRect().right - edge) * 10) / 10)
})

test('the button is at the end of the search row, before the arrow, and names the language', async ({ page, isMobile }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  const button = languageButton(page)
  await expect(button).toHaveAccessibleName('Language: English')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  // A globe and the language's own name on a wide row; the globe and the code on a narrow one.
  await expect(button.locator('mat-icon')).toHaveText('language')
  await expect(button.locator('.name')).toBeVisible({ visible: !isMobile })
  await expect(button.locator('.code')).toBeVisible({ visible: isMobile })
  await expect(button.locator(isMobile ? '.code' : '.name')).toHaveText(isMobile ? 'EN' : 'English')

  const at = await page.evaluate(() => {
    const box = (selector: string) => { const b = document.querySelector(selector).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom } }
    return { button: box('app-language-picker .language-button'), field: box('mat-panel-title mat-form-field'), arrow: box('.mat-expansion-indicator'),
      label: box('mat-panel-title mat-form-field label'), row: box('mat-expansion-panel-header') }
  })
  expect(at.button.left).toBeGreaterThanOrEqual(at.field.right)
  expect(at.button.right).toBeLessThanOrEqual(at.arrow.left)
  // The field's label is whole beside it.
  expect(at.label.right).toBeLessThanOrEqual(at.button.left)
  expect(await labelLoses(page), 'pixels of the label\'s words that are cut off').toBeLessThan(0.5)
  expect(at.button.top).toBeGreaterThanOrEqual(at.row.top)
  expect(at.button.bottom).toBeLessThanOrEqual(at.row.bottom)
  // A finger gets 44 by 44 pixels.
  if (isMobile) {
    expect(at.button.bottom - at.button.top).toBeGreaterThanOrEqual(44)
    expect(at.button.right - at.button.left).toBeGreaterThanOrEqual(44)
  }
  // A press opens the picker and not the filters. A second press closes it; on a phone the sheet's
  // veil lies over the button, and the sheet has a button of its own for that.
  await button.click()
  await expect(languagePanel(page)).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await (isMobile ? languagePanel(page).getByRole('button', { name: 'Close' }) : button).click()
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.locator('mat-expansion-panel-header')).toHaveAttribute('aria-expanded', 'false')
})

// The narrowest phones. Below 344px the button is the globe alone, and the row gives the field the
// margins it keeps on a wider one: the label of the search field was whole there before the button came.
for (const width of [320, 325, 330, 343, 344, 360]) {
  test(`on a phone ${width}px wide the search field's label is whole beside the language's button`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s width')
    await page.setViewportSize({ width, height: 700 })
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await page.evaluate(() => document.fonts.ready)
    const button = languageButton(page)
    await expect(button.locator('mat-icon')).toHaveText('language')
    await expect(button.locator('.code')).toBeVisible({ visible: width >= 344 })
    expect(await labelLoses(page), 'pixels of the label\'s words that are cut off').toBeLessThan(0.5)

    const at = await page.evaluate(() => {
      const box = (selector: string) => { const b = document.querySelector(selector).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom } }
      return { button: box('app-language-picker .language-button'), field: box('mat-panel-title mat-form-field'), arrow: box('.mat-expansion-indicator'),
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    // The field, the button and the arrow one after the other, the button a finger's size, and nothing wider than the window.
    expect(at.button.left).toBeGreaterThanOrEqual(at.field.right)
    expect(at.button.right).toBeLessThanOrEqual(at.arrow.left)
    expect(at.button.right - at.button.left).toBeGreaterThanOrEqual(44)
    expect(at.button.bottom - at.button.top).toBeGreaterThanOrEqual(44)
    expect(at.sideways).toBe(0)
    // A press on it opens the picker and not the filters.
    await button.click()
    await expect(languagePanel(page)).toBeVisible()
    await expect(page.locator('mat-expansion-panel-header')).toHaveAttribute('aria-expanded', 'false')
  })
}

test('72 languages: the panel hangs from the button with two columns that read across, then down, and scrolls by itself', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel; the phone has the sheet')
  await open(page)
  const now = await measured(page)
  expect(now.names).toHaveLength(72)
  expect(now.kind).toBe('panel')
  expect(now.panel.width).toBe(560)
  expect(now.focus, 'the search field has the keyboard').toBe(true)
  expect(columns(now.rows)).toEqual({ count: 2, across: true })
  // More rows than the box shows: they scroll in the panel, and the page does not move for them.
  expect(now.listHeight).toBeGreaterThan(now.boxHeight)
  expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
  expect(now.panel.top).toBeGreaterThanOrEqual(now.button.bottom)
  expect(Math.round(now.panel.right)).toBe(Math.round(now.button.right))
  expect(now.overflow).toBe(0)
  // No flag, and no picture of any kind.
  await expect(languagePanel(page).locator('img, picture, svg')).toHaveCount(0)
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
  // The page behind takes no press while the sheet is up: a press beside the sheet closes it.
  await page.touchscreen.tap(now.window.wide / 2, 40)
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.locator('mat-expansion-panel-header')).toHaveAttribute('aria-expanded', 'false')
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
  // Nothing typed here is a search of the site: the address and the list are as they were.
  expect(new URL(page.url()).search).toBe('')
  await expect(tiles(page)).toHaveCount(18)
})

test('a language that is only partly there says so, and one that has shipped does not', async ({ page }) => {
  const made = await withLanguages(page, manyLanguages({ de: { state: 'shipped' }, fi: { state: 'shipped', read: 'a reader' } }))
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  expect(made.times()).toBe(1)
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
  // Enter on the button opens the picker and not the filters; Enter on a row picks it.
  await page.keyboard.press('Enter')
  await expect(languagePanel(page)).toBeVisible()
  await expect(page.locator('mat-expansion-panel-header')).toHaveAttribute('aria-expanded', 'false')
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
    expect(now.panel.width).toBe(560)
    expect(now.focus).toBe(true)
    expect(now.overflow).toBe(0)
    // The button itself is whole in the row, and the first rows and the search field take a press at their middle.
    const missed = await page.evaluate(() => {
      const controls = [document.querySelector('app-language-picker .find input'), ...Array.from(document.querySelectorAll('app-language-picker .row')).slice(0, 5)]
      return controls.filter(control => {
        const box = control.getBoundingClientRect()
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return !(hit === control || control.contains(hit))
      }).map(control => control.textContent.trim() || control.tagName)
    })
    expect(missed).toEqual([])
    const row = await page.evaluate(() => {
      const box = (selector: string) => { const b = document.querySelector(selector).getBoundingClientRect(); return { left: b.left, right: b.right } }
      return { button: box('app-language-picker .language-button'), arrow: box('.mat-expansion-indicator'), content: box('mat-expansion-panel-header .mat-content') }
    })
    expect(row.button.right).toBeLessThanOrEqual(row.arrow.left)
    expect(row.button.right).toBeLessThanOrEqual(row.content.right + 0.5)
  })
}

test('the panel stands above its button where less than 320px are free under it and more above', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel')
  // The search row is near the top of every page of the site, so the test moves it down itself.
  await page.setViewportSize({ width: 1280, height: 1000 })
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.body.style.paddingTop = '400px' }))
  await open(page)
  const now = await measured(page)
  expect(now.window.tall - now.button.bottom).toBeLessThan(320 + EDGE)
  expect(now.kind).toBe('panel')
  expect(now.side).toBe('above')
  expect(now.panel.bottom).toBeLessThanOrEqual(now.button.top)
  expect(now.panel.top).toBeGreaterThanOrEqual(EDGE)
  expect(now.focus).toBe(true)
})

// ---- A first visit: the button and the panel with the cookie question unanswered ----

for (const size of [{ width: 1280, height: 800 }, { width: 1000, height: 800 }, { width: 390, height: 844 }]) {
  test(`with the cookie question unanswered at ${size.width}x${size.height}, the button and every part of the open picker take a press at their middle`, async ({ page, context, isMobile }) => {
    test.skip(isMobile !== (size.width < 600), 'a phone\'s size in the phone project, the others in the desktop project')
    await context.clearCookies()
    await page.setViewportSize(size)
    const made = await withLanguages(page, LIST)
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    expect(made.times()).toBe(1)
    await expect(page.getByRole('region', { name: QUESTION })).toBeVisible()

    // A row counts where its middle is in the part of the list that the panel shows.
    const missed = (selector: string) => page.evaluate(selector => Array.from(document.querySelectorAll(selector)).filter(control => {
      const box = control.getBoundingClientRect()
      const within = control.closest('.scroll')?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight }
      const y = box.top + box.height / 2
      if (!box.width || y <= within.top || y >= within.bottom) return false
      const hit = document.elementFromPoint(box.left + box.width / 2, y)
      return !(hit === control || control.contains(hit))
    }).map(control => control.textContent.trim().replace(/\s+/g, ' ') || control.tagName), selector)

    expect(await missed('app-language-picker .language-button')).toEqual([])
    await languageButton(page).click()
    await expect(languagePanel(page)).toBeVisible()
    expect(await missed('app-language-picker .find input, app-language-picker .find button, app-language-picker .row')).toEqual([])
    // With the panel closed again the question and the search field are where a press finds them.
    await page.keyboard.press('Escape')
    await expect(languagePanel(page)).toHaveCount(0)
    expect(await missed('app-consent button, mat-panel-title mat-form-field, app-language-picker .language-button')).toEqual([])
    await expect(searchBox(page)).toBeEditable()
    await expect(page.getByRole('region', { name: QUESTION })).toBeVisible()
    // Nothing was stored by looking: the question is still unanswered and no language is kept.
    expect((await context.cookies()).map(cookie => cookie.name)).toEqual([])
  })
}
