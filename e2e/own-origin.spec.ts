import { Page } from '@playwright/test'
import { LIVE, LIVE_ORIGIN, counted, leave } from './count-stand-in'
import { test, expect, tiles, openFilters, showList, searchBox } from './fixtures'
import { COUNTER_ORIGINS, QUESTION, loads, uses } from './count-lines'
import { cardOf } from './count-names'

// The site serves its own fonts (src/_fonts.scss). Jost, Open Sans, Pangolin and Material Icons
// used to come from Google's font host, so every visit told Google the visitor's address before
// the cookie banner had been answered, and whatever the answer. The banner asks only whether
// Google Analytics may count the visit; the note at the top of index.html goes further and says
// that until the visitor accepts, nothing is requested from Google. With the fonts it was.
//
// The guard in fixtures.ts refuses and reports a request to another host in every test. These
// tests look at the first visit itself and at the fonts: that the text really is drawn in each
// family, from a file the site served.
//
// One request does leave the published site on a first visit, and says so on the page: the count
// of the visit, to the counter (src/app/count.service.ts). The first test shows the build under
// the published name for that, with the counter answered by a stand-in, and holds the first visit
// to that one request: no script, no font and no picture of the counter's or of anybody else's.
// What the count is follows the build's two count lines (count-lines.ts): a build with a views
// address also sends the view of each page, and one with no visits address sends nothing at all.

const FAMILIES = ['Jost', 'Open Sans', 'Pangolin', 'Material Icons']

const banner = (page: Page) => page.getByRole('region', { name: QUESTION })

/** Waits until nothing is still arriving: the fonts the text on the page needs, then the network. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

/** The font files the page's style sheets declare, with the family each belongs to. */
const declaredFonts = (page: Page) => page.evaluate(() => {
  const faces: { family: string, url: string }[] = []
  // A style sheet from another host cannot be read from the page, and must not be there at all.
  const unreadable: string[] = []
  const read = (sheet: CSSStyleSheet) => {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      unreadable.push(sheet.href)
      return
    }
    for (const rule of rules) {
      if (rule instanceof CSSImportRule && rule.styleSheet) read(rule.styleSheet)
      if (!(rule instanceof CSSFontFaceRule)) continue
      const family = rule.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '')
      for (const match of rule.style.getPropertyValue('src').matchAll(/url\((["']?)(.*?)\1\)/g)) {
        faces.push({ family, url: new URL(match[2], sheet.href || document.baseURI).href })
      }
    }
  }
  for (const sheet of document.styleSheets) read(sheet)
  return { faces, unreadable }
})

/**
 * For each font family the page's text asks for first, how many glyphs the browser drew from a
 * web font (a file an @font-face named) and how many from a font of the system. This is the
 * browser's own account of what it painted (DevTools' "Rendered Fonts"), not the stylesheet's wish.
 */
async function drawnFonts(page: Page): Promise<Record<string, { web: number, system: number }>> {
  const families = await page.evaluate(() => {
    const seen = new Set<string>()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement
      if (!node.textContent.trim() || !el.getClientRects().length) continue
      const family = getComputedStyle(el).fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '')
      el.setAttribute('data-drawn-in', family)
      seen.add(family)
    }
    return [...seen]
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const drawn: Record<string, { web: number, system: number }> = {}
  for (const family of families) {
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: `[data-drawn-in="${family}"]` })
    drawn[family] = { web: 0, system: 0 }
    for (const nodeId of nodeIds) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
      for (const font of fonts) drawn[family][font.isCustomFont ? 'web' : 'system'] += font.glyphCount
    }
  }
  await cdp.detach()
  return drawn
}

test('a first visit asks no other host for anything while the cookie banner waits, but the counter for what the build counts of the visit', async ({ browser, baseURL, isMobile }) => {
  const told = await counted(browser, baseURL, { asBuilt: true })
  const { page } = told
  const requests: string[] = []
  told.context.on('request', request => {
    if (/^(https?|wss?):/.test(request.url())) requests.push(request.url())
  })
  await page.goto('./')
  await expect(banner(page)).toBeVisible()
  await expect(tiles(page)).toHaveCount(18)
  // The filters hold the icons and most of the labels; the footer is set in Jost.
  await openFilters(page)
  await page.locator('footer').scrollIntoViewIfNeeded()
  await settled(page)

  // A card's own page, still without an answer. The open dialog hides the rest of the page from
  // assistive technology, the banner with it, so the banner is found by its element here.
  await page.goto('card/182')
  await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText('Osprey')
  await expect(page.locator('app-consent')).toBeVisible()
  await settled(page)

  const hosts = [...new Set(requests.map(url => new URL(url).origin))]
  test.info().annotations.push({ type: 'requests', description: `${requests.length} requests, to ${hosts.join(', ')}` })
  // It did ask for things: the page, its scripts and styles, the card data and art, the fonts.
  expect(requests.length).toBeGreaterThan(40)
  expect(requests.filter(url => /\.(woff2|otf)$/.test(url)).length).toBeGreaterThanOrEqual(FAMILIES.length)
  expect(hosts.sort(), 'every host asked before the banner was answered').toEqual([LIVE_ORIGIN, ...COUNTER_ORIGINS].sort())
  // Of the counter, what this build counts of each of the two pages that were loaded (the visit,
  // the language, the screen, and for the card's page the card) and of the filters that a press
  // opened on the first, which is on a phone (beside the list they are open with the page, which
  // is counted as nothing), and nothing else. Of Google, nothing.
  const counts = [...loads('list'), ...(isMobile ? uses('filters-opened') : []), ...loads('card', cardOf(182))].sort()
  // No more than four requests leave in a second, so the last of the card's page follows a second later.
  await expect.poll(() => told.counts.length, { timeout: 10_000 }).toBe(counts.length)
  expect(requests.filter(url => !url.startsWith(LIVE)).sort(), 'every request that left the site').toEqual(counts)
  expect(told.counts.map(({ method, url }) => `${method} ${url}`).sort()).toEqual(counts.map(url => `POST ${url}`))
  expect(told.google).toEqual([])
  await leave(told)
})

// The same visit on a build that is not the published site, which is every other test's: there the
// count is not sent, and no host but the site's is asked for anything.
test('on a build that is not the published site a first visit asks no other host for anything', async ({ page, guard, baseURL }) => {
  const site = new URL(baseURL).origin
  await page.goto('./')
  await expect(banner(page)).toBeVisible()
  await expect(tiles(page)).toHaveCount(18)
  await openFilters(page)
  await page.locator('footer').scrollIntoViewIfNeeded()
  await settled(page)
  await page.goto('card/182')
  await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText('Osprey')
  await settled(page)

  const hosts = [...new Set(guard.requests.map(url => new URL(url).origin))]
  expect(guard.requests.length).toBeGreaterThan(40)
  expect(hosts, 'every host asked before the banner was answered').toEqual([site])
  expect(guard.blockedAnalytics).toEqual([])
})

test('Jost, Open Sans, Pangolin and Material Icons are drawn from files the site serves', async ({ page, guard, baseURL }) => {
  const answered = new Map<string, number>()
  page.on('response', response => answered.set(response.url(), response.status()))

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await openFilters(page)
  await settled(page)

  const { faces, unreadable } = await declaredFonts(page)
  expect(unreadable, 'style sheets from another host').toEqual([])
  expect(faces.filter(face => !face.url.startsWith(baseURL)), '@font-face files that are not the site\'s own').toEqual([])

  // What the page draws with the filters open and, where they stand in the list's place and hide
  // the cards, what it draws once they are closed again: the cards are what is set in Open Sans.
  const icons = () => page.locator('mat-icon.material-icons').evaluateAll(els => els.filter(el => el.getClientRects().length).length)
  const looks = [{ fonts: await drawnFonts(page), icons: await icons() }]
  if (!(await tiles(page).first().isVisible())) {
    await showList(page)
    await expect(tiles(page).first()).toBeVisible()
    await settled(page)
    looks.push({ fonts: await drawnFonts(page), icons: await icons() })
  }
  // Pangolin is the face of a bonus card's name, and the list's first cards are birds: a bonus card
  // is found by its name, and what the page draws then is one look more.
  await searchBox(page).fill('Anatomist')
  await expect(tiles(page)).toHaveCount(1)
  await expect(tiles(page).locator('app-bonus-card')).toBeVisible()
  await settled(page)
  looks.push({ fonts: await drawnFonts(page), icons: await icons() })
  const drawn: Record<string, { web: number, system: number }> = {}
  for (const { fonts } of looks) {
    for (const [family, { web, system }] of Object.entries(fonts))
      drawn[family] = { web: (drawn[family]?.web ?? 0) + web, system: (drawn[family]?.system ?? 0) + system }
  }
  for (const family of FAMILIES) {
    const files = faces.filter(face => face.family === family).map(face => face.url)
    expect(files.length, `@font-face rules for ${family}`).toBeGreaterThan(0)
    const loaded = files.filter(url => guard.requests.includes(url))
    expect(loaded.length, `files of ${family} the page asked for`).toBeGreaterThan(0)
    for (const url of loaded) expect(answered.get(url), url).toBe(200)
    // The text set in this family was painted with a web font, not with a system font standing in.
    expect(drawn[family]?.web ?? 0, `glyphs of ${family} text drawn from a web font`).toBeGreaterThan(0)
  }
  // Open Sans and Pangolin have every character the English page sets in them.
  expect(drawn['Open Sans'].system, 'Open Sans text drawn in a system font').toBe(0)
  expect(drawn['Pangolin'].system, 'Pangolin text drawn in a system font').toBe(0)
  // An icon is one glyph. In a system font it would be its name, spelt out.
  const drawnIcons = looks.reduce((sum, look) => sum + look.icons, 0)
  expect(drawnIcons).toBeGreaterThan(0)
  expect(drawn['Material Icons']).toEqual({ web: drawnIcons, system: 0 })
})

// A language whose letters are in another subset file than English: the file comes from the site
// too, and the text does not fall back to a system font. Jost is not held to that here: the
// footer is set in it and has a heart in it, which no text font has. Its text outside the footer
// is held to it in ukrainian-letters.spec.ts.
// The site reads the language cookie only once the banner has been answered, so this visitor has
// declined: nothing may leave the site for them at all.
for (const { language, name, subset } of [
  { language: 'pl', name: 'Polish', subset: 'latin-ext' },
  { language: 'uk', name: 'Ukrainian', subset: 'cyrillic' },
]) {
  test(`${name} text is drawn from the site's own ${subset} files`, async ({ page, context, guard, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: language, url: baseURL }])
    const translation = page.waitForResponse(response => response.url().endsWith(`assets/data/i18n/${language}.json`))
    // The Anatomist bonus card over the grid: its name is in Pangolin and its text in Jost, and
    // the birds behind it have their powers in Open Sans.
    await page.goto('card/1000')
    await translation
    // The card in the dialog, not the other bonus cards in the carousel under it.
    await expect(page.locator('.card-detail-panel .card-content > app-bonus-card')).toBeVisible()
    await expect(tiles(page)).toHaveCount(18)
    await settled(page)

    const fontFiles = guard.requests.filter(url => /\.(woff2|otf)$/.test(url))
    expect(fontFiles.filter(url => !url.startsWith(baseURL))).toEqual([])
    for (const family of ['jost', 'open-sans']) {
      expect(fontFiles.filter(url => url.includes(`/media/${family}-${subset}-`)), `the ${subset} file of ${family}`).not.toEqual([])
    }
    const drawn = await drawnFonts(page)
    expect(drawn['Jost'].web).toBeGreaterThan(0)
    expect(drawn['Open Sans'].web).toBeGreaterThan(0)
    expect(drawn['Open Sans'].system, 'Open Sans text drawn in a system font').toBe(0)
    expect(drawn['Pangolin'].web).toBeGreaterThan(0)
    expect(drawn['Pangolin'].system, 'Pangolin text drawn in a system font').toBe(0)
  })
}
