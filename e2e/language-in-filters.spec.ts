import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters, languageButton, languagePanel, languageRow, searchBox } from './fixtures'

// The language picker stands among the filters, where the language select stood, and the header of
// the filter panel holds nothing of the language: the search field, the counts where they fit, and
// the arrow. So a press on the header outside the search field opens or closes the filters, every
// time. These tests are of the build as it is, with its own list of languages (i18n/languages.json);
// language-picker.spec.ts has the picker with a list of 72.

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
}
const EDGE = 8

test.beforeEach(async ({ context, baseURL }) => {
  // A visitor who has answered the cookie question; language-picker.spec.ts has the first visit.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

async function start(page: Page) {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await page.evaluate(() => document.fonts.ready)
}

const header = (page: Page) => page.locator('mat-expansion-panel-header')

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

test('the header holds the search field and the arrow and nothing of the language, which stands among the filters', async ({ page, isMobile }) => {
  await start(page)
  // Everything in the header that takes a press or the keyboard for itself: the search field, and
  // on the desk the six counts, which are buttons and stand in the header there. A count is told
  // by its own class, so that nothing else can pass for one.
  const controls = () => header(page).locator('button, [role="button"], a[href], select, input, textarea, [aria-haspopup]')
    .evaluateAll(els => els.map(el => el.matches('app-stats button.stats-entry') ? 'count'
      : el.getAttribute('aria-label') || (el as HTMLInputElement).type || el.tagName))
  const counts = Array(isMobile ? 0 : 6).fill('count')
  expect(await controls()).toEqual(['text', ...counts])
  await expect(header(page).locator('.mat-expansion-indicator')).toHaveCount(1)
  await expect(header(page).locator('app-language-picker, [aria-label^="Language"], img[src*="icons/i18n"]')).toHaveCount(0)
  // With a text in the field, the field's own button to clear it.
  await searchBox(page).fill('heron')
  await expect.poll(controls).toEqual(['text', 'Clear', ...counts])
  await searchBox(page).fill('')

  // The picker: after the beaks, before the expansions, inside the filters.
  const place = await page.evaluate(() => {
    const picker = document.querySelector('app-language-picker')
    return {
      pickers: document.querySelectorAll('app-language-picker').length,
      before: picker.previousElementSibling?.className ?? '',
      after: picker.nextElementSibling?.className ?? '',
      inFilters: !!picker.closest('mat-expansion-panel .mat-expansion-panel-body'),
    }
  })
  expect(place.pickers).toBe(1)
  expect(place.before).toContain('beak-wrapper')
  expect(place.after).toContain('expansion-wrapper')
  expect(place.inFilters).toBe(true)

  // With the filters closed the button is not there to see or to press; open, it is, with the flag
  // and the name of the language in use, whole, and one name for a screen reader.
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
      filters: box('mat-expansion-panel .mat-expansion-panel-body'), head: box('mat-expansion-panel-header'),
      cut: name.scrollWidth - name.clientWidth,
    }
  })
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

test('twenty presses in a row at the arrow and at three more places of the header outside the search field each open or close the filters', async ({ page, isMobile }) => {
  await start(page)
  const points = await page.evaluate(() => {
    const head = document.querySelector('mat-expansion-panel-header')
    const h = head.getBoundingClientRect()
    const field = document.querySelector('mat-panel-title > mat-form-field').getBoundingClientRect()
    const arrow = head.querySelector('.mat-expansion-indicator').getBoundingClientRect()
    const counts = Array.from(head.querySelectorAll('.stats-entry')).map(el => el.getBoundingClientRect()).filter(box => box.width > 0)
    const last = Math.max(field.right, ...counts.map(box => box.right))
    const middle = h.top + h.height / 2
    const all = [
      { name: 'the arrow', x: arrow.left + arrow.width / 2, y: arrow.top + arrow.height / 2 },
      { name: 'between the last thing of the row and the arrow', x: (last + arrow.left) / 2, y: middle },
      // A finger's tap that lands within a few pixels of the search field is the field's, by the
      // browser's own doing, so this place is as far from the field as the header goes.
      { name: 'before the search field', x: h.left + 6, y: middle },
      { name: 'after the arrow', x: (arrow.right + h.right) / 2, y: middle },
    ]
    return all.map(point => {
      const hit = document.elementFromPoint(point.x, point.y)
      return { ...point, inHeader: !!hit && head.contains(hit), keeps: !!hit?.closest('mat-form-field, .stats-entry, app-language-picker') }
    })
  })
  expect(points.map(point => point.name)).toHaveLength(4)
  for (const point of points) {
    expect(point.inHeader, `${point.name} is a place of the header`).toBe(true)
    expect(point.keeps, `${point.name} is outside the search field and the counts`).toBe(false)
  }
  let open = false
  await expect(header(page)).toHaveAttribute('aria-expanded', 'false')
  for (const point of points) {
    for (let press = 1; press <= 20; press++) {
      if (isMobile) await page.touchscreen.tap(point.x, point.y)
      else await page.mouse.click(point.x, point.y)
      open = !open
      await expect(header(page), `press ${press} at ${point.name}`).toHaveAttribute('aria-expanded', String(open))
    }
  }
  // Four times twenty presses: the filters are closed again, and nothing but the filters was opened.
  expect(open).toBe(false)
  await expect(languagePanel(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

// The usual size of each project, and the narrowest phone.
for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
  test(`at ${size.width}x${size.height} no page is wider than its window with the filters closed, open and with the picker open, and the picker is inside the window`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (size.width < 600), 'a phone\'s size in the phone project, the other in the desktop project')
    await page.setViewportSize(size)
    await start(page)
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
      // The panel: 8px from every edge of the window, its far edge at its button's, on one side of the button.
      expect(now.kind).toBe('panel')
      expect(now.panel.left).toBeGreaterThanOrEqual(EDGE)
      expect(now.panel.right).toBeLessThanOrEqual(now.window.wide - EDGE)
      expect(now.panel.top).toBeGreaterThanOrEqual(EDGE)
      expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
      expect(Math.round(now.panel.right)).toBe(Math.round(now.button.right))
      if (now.side === 'above') expect(now.panel.bottom).toBeLessThanOrEqual(now.button.top)
      else expect(now.panel.top).toBeGreaterThanOrEqual(now.button.bottom)
    }
    // The filters stay open under the picker, and after it.
    await page.keyboard.press('Escape')
    await expect(languagePanel(page)).toHaveCount(0)
    await expect(header(page)).toHaveAttribute('aria-expanded', 'true')
  })
}

test('with the page scrolled until the button is near the window\'s top, the panel hangs under it and goes with it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop\'s panel; the phone has the sheet wherever the button is')
  await start(page)
  await openFilters(page)
  await page.evaluate(() => scrollBy(0, document.querySelector('app-language-picker .language-button').getBoundingClientRect().top - 60))
  await languageButton(page).click()
  await expect(languagePanel(page)).toBeVisible()
  const now = await measured(page)
  expect(Math.round(now.button.top)).toBe(60)
  expect(now.kind).toBe('panel')
  expect(now.side).toBe('below')
  expect(now.panel.top).toBeGreaterThanOrEqual(now.button.bottom)
  expect(now.panel.bottom).toBeLessThanOrEqual(now.window.tall - EDGE)
  // The page scrolled under the open panel: the panel is where its button is.
  await page.mouse.move(100, 700)
  await page.mouse.wheel(0, -40)
  await expect.poll(async () => Math.round((await measured(page)).button.top)).toBe(100)
  await expect.poll(async () => { const then = await measured(page); return Math.round(then.panel.top - then.button.bottom) }).toBe(6)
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
  await expect(header(page)).toHaveAttribute('aria-expanded', 'true')
  // And back.
  await button.click()
  await languageRow(page, 'English').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(button.locator('img')).toHaveAttribute('src', 'assets/icons/i18n/en.webp')
  await expect(header(page)).toHaveAttribute('aria-expanded', 'true')
})
