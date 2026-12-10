import { BrowserContext, Locator, Page } from '@playwright/test'
import { test, expect, searchBox, tiles, openFilters, ANALYTICS } from './fixtures'
import { MADE_UP_1955_CREDIT, flatPicture } from './made-up-plate.mjs'
import {
  ATTRIBUTION_CREDIT, EDITED_CREDIT, LICENSED_CREDIT, LICENSED_ID, OWN_WORK_CREDIT, SPEAKS_AS_HOLDER_CREDIT, WAIVED_CREDIT,
} from './made-up-licensed-plate.mjs'
import { QUESTION } from './count-lines'

// A historical plate whose scan is under a licence that asks for credit (src/app/plates/,
// src/app/page-plate/, scripts/plates/), in the real build. The credit under the plate on the
// bird's page and the bird's row in the list of credits name the licence, with a link to its text,
// and whom the licence asks to be named, and say what this site changed in the picture. Where the
// licence is a ShareAlike one they also name the licence this site's picture is offered under, with
// a link to that licence's text. No plate of the pack is under such a licence, so those tests serve
// the credits of made-up pictures (e2e/made-up-licensed-plate.mjs). Each test
// runs at 1280x800 and at 390x844. The guard in fixtures.ts applies here too: a page that asks
// another host for anything fails its test. So the licence's link is followed in a browser profile
// the test opens itself, where the licence's address is answered by the test and reaches no server.
// plates.spec.ts holds everything else about the plates.

// American Avocet: its scan is a file the Biodiversity Heritage Library put on Flickr under
// CC BY 2.0, and the plate itself is in the public domain, so its credit has both lines.
const AVOCET = {
  id: 3,
  scientific: 'Recurvirostra americana',
  name: 'American Avocet',
  credit: 'John James Audubon · The Birds of America · 1843',
  scan: 'Scan: Biodiversity Heritage Library, via Wikimedia Commons',
  licence: 'Adapted (cut to the card) from a scan by Biodiversity Heritage Library under CC BY 2.0.',
  ground: 'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago',
  page: 'https://commons.wikimedia.org/wiki/File:The_birds_of_America_(Pl._353)_(8592710314).jpg',
}
const CC_BY = { name: 'CC BY 2.0', address: 'https://creativecommons.org/licenses/by/2.0/' }
const CC_BY_4 = { name: 'CC BY 4.0', address: 'https://creativecommons.org/licenses/by/4.0/' }
const CC_BY_SA = { name: 'CC BY-SA 4.0', address: 'https://creativecommons.org/licenses/by-sa/4.0/' }
const CC_BY_SA_3 = { name: 'CC BY-SA 3.0', address: 'https://creativecommons.org/licenses/by-sa/3.0/' }
// The made-up plate of e2e/made-up-licensed-plate.mjs, which rests on a licence alone: a museum's
// scan under CC BY-SA 4.0. This site's picture of it is offered under that licence, which the
// credit names a second time, as the licence of the adapted picture.
const MADE_UP = {
  name: 'American Bittern',
  credit: 'Ann Example · A Made-Up History of Shore Birds · 1862',
  source: 'Source: Example Museum',
  licence: 'Adapted (cut to the card) from a scan by Pat Sample, Example Museum under CC BY-SA 4.0. '
    + 'This adapted picture is offered under CC BY-SA 4.0.',
  page: 'https://museum.example/objects/123/plate-12',
}
// A person's own picture of our own time, on the same card: its page offers it under an older
// version of the ShareAlike licence, gives it a title and carries a copyright notice. The credit
// names that version, and for this site's picture the newest one. It never says "the same licence".
const OWN = {
  name: 'American Bittern',
  credit: 'Pat Sample · 2011',
  source: 'Source: Example Bird Art',
  licence: 'Adapted (cut to the card) from "Bittern in the Reeds", a picture by Pat Sample, under CC BY-SA 3.0. '
    + '© 2011 Pat Sample. This adapted picture is offered under CC BY-SA 4.0.',
  page: 'https://birdart.example/pictures/bittern-in-the-reeds',
}
// The same picture, edited after the cut: what was done stands in the licence's line, in the edit tool's words.
const EDITED = {
  ...OWN,
  licence: 'Adapted (cut to the card, background removed, edges softened) from "Bittern in the Reeds", a picture by Pat Sample, '
    + 'under CC BY-SA 3.0. © 2011 Pat Sample. This adapted picture is offered under CC BY-SA 4.0.',
}

// A made-up plate on the ground that rests on two years that were read: its painter died in 1941, less than
// 100 years ago and not later than 1955, and its book is of 1912, before 1929. The line about the ground says
// who painted it and both years.
const TWO_YEARS = {
  name: 'American Bittern',
  credit: 'Cora Example · A Made-Up Book of the Birds of the Straits · 1912',
  source: 'Scan: Example Town Library, via Internet Archive',
  ground: 'Public domain: Cora Example died in 1941, more than 70 years ago, and the plate was published in 1912, before 1929',
  page: 'https://archive.org/details/madeupbirdsofthestraits/page/n77/mode/1up',
}
// A made-up old plate whose page speaks as the holder of the file, and names that holder only as the account
// that put the file there. The plate stands on a ground of its own; the credit names the library the scan
// comes from, the account and the licence the page states, and the licence this site's picture is offered under.
const HOLDER = {
  name: 'American Bittern',
  credit: 'Ann Example · A Made-Up History of Shore Birds · 1862',
  source: 'Scan: Example National Library, via Example Picture Commons',
  licence: 'Adapted (cut to the card) from a scan by Platekeeper under CC BY-SA 3.0. This adapted picture is offered under CC BY-SA 4.0.',
  ground: 'Public domain: the artist died more than 100 years ago (Ann Example, 1890)',
  page: 'https://pictures.example/file/shore-birds-plate-12',
}

// The pack's strings, as the site prints them in English.
const PLATES_NAME = 'Historical plates'
const CREDITS_NAME = 'Plate credits'
// The paragraph of the list of credits that says what such a credit holds and what "adapted" means.
const LIST_ON_LICENCES = 'Where the page of a scan or of a picture states a licence that asks for credit, the credit names the licence, '
  + 'with a link to its text, whom the licence asks to be named, and the title where the page gives one. '
  + 'Such a picture is an adapted one: it was cut to the card, and its credit says what else this site did to it. '
  + 'Nothing in it was drawn, filled, repainted, recoloured or mirrored. '
  + 'Where the licence is a ShareAlike licence, this site offers its adapted picture under the licence that the credit names for it, '
  + 'and nothing else of the site changes licence with it.'

const PLATE = /\/assets\/cards\/birds-plates\/(\d+)\.webp$/
const CREDITS = /\/assets\/data\/plates\.json$/

interface Named { name: string, version: string, url: string }
interface Credit {
  edited?: string[]
  licence?: Named & { author: string, of?: string, title?: string, notice?: string, offered?: Named }
}

/**
 * The line of a licensed plate as the site prints it in English, from the plate's credit in the
 * build's file: what this site changed, the title where the page gives one, whose scan or picture
 * it is, the licence, the page's copyright notice, and for a ShareAlike licence the licence this
 * site's picture is offered under.
 */
const lineOf = ({ licence, edited = [] }: Credit) => {
  const what = ['cut to the card', ...edited].join(', ')
  const kind = licence.of === 'picture' ? 'picture' : 'scan'
  const from = licence.title ? `from "${licence.title}", a ${kind} by ${licence.author}, under` : `from a ${kind} by ${licence.author} under`
  return `Adapted (${what}) ${from} ${licence.name} ${licence.version}.`
    + (licence.notice ? ` ${licence.notice}${/[.!?]$/.test(licence.notice) ? '' : '.'}` : '')
    + (licence.offered ? ` This adapted picture is offered under ${licence.offered.name} ${licence.offered.version}.` : '')
}

/** The plate on a card's page, the credit under it and the credit's lines above the sentence about the beak. */
const pagePlate = (dialog: Locator) => dialog.locator('app-page-plate')
const credit = (dialog: Locator) => pagePlate(dialog).locator('figcaption')
const lines = (dialog: Locator) => credit(dialog).locator('.credit, .source, .licence, .edited, .ground')
/** The list of every plate's credit, and a bird's row in it. */
const creditsList = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })
const rowOf = (page: Page, bird: string) =>
  creditsList(page).locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${bird}$`) }) })
/**
 * The question about counting the visit, which a first visit has not answered. By its place in the
 * page and not by its role: behind an open dialog everything else is hidden from a screen reader.
 */
const question = (page: Page) => page.locator('app-consent', { hasText: QUESTION })
const outside = (baseURL: string) => (url: string) => /^(https?|wss?):/.test(url) && !url.startsWith(new URL(baseURL).origin)

/**
 * The words of each line, as a reader has them. A link ends with the picture of an arrow, whose
 * file holds line breaks between its parts; a browser draws none of them, and the text of the
 * element still has them, so the pictures are left out before the words are read.
 */
const said = (lines: Locator) => lines.evaluateAll(all => all.map(line => {
  const copy = line.cloneNode(true) as Element
  copy.querySelectorAll('mat-icon').forEach(icon => icon.remove())
  return copy.textContent.replace(/\s+/g, ' ').trim()
}))

/** A visitor who has answered the cookie question and chosen the plates. */
async function withPlates(context: BrowserContext, baseURL: string) {
  const { hostname } = new URL(baseURL)
  const cookies = { consent: 'denied', assetPack: 'plates' }
  await context.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** Opens a card by its own address and waits for the credit under its page's plate. */
async function openCard(page: Page, id: number) {
  await page.goto(`card/${id}`)
  const dialog = page.getByRole('dialog')
  await expect(credit(dialog).locator('.credit')).toBeVisible()
  await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  return dialog
}

/** Opens the list of credits from the button under the page's plate. */
async function openList(page: Page, dialog: Locator) {
  await credit(dialog).getByRole('button', { name: CREDITS_NAME }).click()
  await expect(creditsList(page).getByRole('heading', { name: CREDITS_NAME })).toBeVisible()
}

/**
 * Where a press on a link lands. A link in running text can go over two lines, and the middle of
 * the box around both is then on neither, so each line of the link is pressed at its own middle.
 * Answers with what was hit in the place of the link, for every line that would miss it.
 */
async function misses(link: Locator): Promise<string[]> {
  await link.scrollIntoViewIfNeeded()
  return link.evaluate(a => [...a.getClientRects()].filter(line => line.width && line.height).map(line => {
    const x = (line.left + line.right) / 2
    const y = (line.top + line.bottom) / 2
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return `(${Math.round(x)}, ${Math.round(y)}) is not on screen`
    const hit = document.elementFromPoint(x, y)
    return a.contains(hit) ? '' : `<${hit?.tagName.toLowerCase()} class="${hit?.getAttribute('class')}">`
  }).filter(Boolean))
}

/**
 * On how many lines a link stands. The name of a ShareAlike licence has a hyphen in it, where a line
 * may end: on a phone the list's row read "CC BY-" and "SA 3.0" under it.
 */
const linesOf = (link: Locator) => link.evaluate(a =>
  new Set([...a.getClientRects()].filter(line => line.width && line.height).map(line => Math.round(line.top))).size)

/** What of a credit's or a row's words reaches past the box it stands in, sideways. */
const cut = (box: Locator) => box.evaluate(holder => {
  const edges = holder.getBoundingClientRect()
  const range = document.createRange()
  return [...holder.querySelectorAll('span, a, button')].filter(part => {
    range.selectNodeContents(part)
    return [...range.getClientRects()].some(line => line.left < edges.left - 0.5 || line.right > edges.right + 0.5)
  }).map(part => part.textContent.trim())
})

test('the credit under a plate names the licence of its scan, with a link to its text, and whom to name, and says it was cut', async ({
  page, context, baseURL, guard,
}) => {
  await withPlates(context, baseURL)
  const dialog = await openCard(page, AVOCET.id)
  await expect(dialog.locator('app-bird-card .title')).toHaveText(AVOCET.name)

  // The artist and the work as on every plate, where the scan is from, the licence, the ground.
  await expect.poll(() => said(lines(dialog))).toEqual([AVOCET.credit, AVOCET.scan, AVOCET.licence, AVOCET.ground])
  // Two links: the source's name leads to the scan's page, the licence's name to the licence's text.
  const links = credit(dialog).getByRole('link')
  await expect(links).toHaveText(['Wikimedia Commons', CC_BY.name])
  await expect(links.first()).toHaveAttribute('href', AVOCET.page)
  for (const link of [links.first(), links.last()]) {
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', /\bnoopener\b/)
  }
  await expect(links.last()).toHaveAttribute('href', CC_BY.address)

  // The line is inside the credit and the credit inside the page, with nothing over either link.
  await credit(dialog).locator('.licence').scrollIntoViewIfNeeded()
  expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])
  const fit = await credit(dialog).evaluate(caption => {
    const box = caption.getBoundingClientRect()
    const frame = caption.closest('app-page-plate').querySelector('.frame').getBoundingClientRect()
    const held = parseFloat(getComputedStyle(caption).minHeight) || 0
    return {
      underThePlate: box.top >= frame.bottom - 0.5 && Math.abs(box.left - frame.left) < 1 && Math.abs(box.right - frame.right) < 1,
      inScreen: box.left >= 0 && box.right <= innerWidth,
      // Where the plate has a column of its own the page holds the credit's room before it arrives.
      inItsRoom: !held || box.height <= held + 0.5,
      pageWider: document.documentElement.scrollWidth - innerWidth,
      sheetWider: caption.closest('.card-page').scrollWidth - caption.closest('.card-page').clientWidth,
    }
  })
  expect(fit).toEqual({ underThePlate: true, inScreen: true, inItsRoom: true, pageWider: 0, sheetWider: 0 })
  expect(await misses(links.first()), 'a press on the link to the scan\'s page').toEqual([])
  expect(await misses(links.last()), 'a press on the link to the licence').toEqual([])

  // The licence and the scan's page are plain links: showing them asks neither site for anything.
  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(outside(baseURL)), 'requests that left the site').toEqual([])
})

test('the bird\'s row in the list of credits has the same line, and the list says what was done to such a picture', async ({
  page, context, baseURL, request, guard,
}) => {
  const manifest: Record<string, Credit> = (await (await request.get('assets/data/plates.json')).json()).plates
  await withPlates(context, baseURL)
  const dialog = await openCard(page, AVOCET.id)
  const [underThePlate] = await said(credit(dialog).locator('.licence'))
  expect(underThePlate).toBe(AVOCET.licence)
  await openList(page, dialog)

  const row = rowOf(page, AVOCET.name)
  await expect(row.locator('.credit')).toHaveText(AVOCET.credit)
  await expect(row.locator('.source')).toHaveText(AVOCET.scan)
  expect(await said(row.locator('.licence'))).toEqual([underThePlate])
  await expect(row.locator('.ground')).toHaveText(AVOCET.ground)
  const links = row.getByRole('link')
  await expect(links).toHaveText(['Wikimedia Commons', CC_BY.name])
  await expect(links.first()).toHaveAttribute('href', AVOCET.page)
  await expect(links.last()).toHaveAttribute('href', CC_BY.address)
  await expect(links.last()).toHaveAttribute('target', '_blank')
  await expect(links.last()).toHaveAttribute('rel', /\bnoopener\b/)
  expect(await cut(row), 'words of the row that reach past it').toEqual([])
  expect(await misses(links.last()), 'a press on the row\'s link to the licence').toEqual([])

  // What "adapted" means is said once, above the rows.
  await expect(creditsList(page).locator('.plate-credits > p')).toHaveCount(4)
  await expect(creditsList(page).locator('.plate-credits > p').nth(2)).toHaveText(LIST_ON_LICENCES)

  // Every plate whose credit holds a licence has the line in its row, with that licence's own
  // address behind its name, and after it, for a ShareAlike licence, the licence its picture is
  // offered under with that licence's address; no other row has such a line.
  const licensed = Object.values(manifest).filter(plate => plate.licence)
  expect(licensed.length, 'plates of the pack under a licence').toBeGreaterThan(0)
  const withLine = creditsList(page).locator('li').filter({ has: page.locator('.licence') })
  const said_ = await said(withLine.locator('.licence'))
  const named = await withLine.locator('.licence').evaluateAll(spans => spans.map(span => [...span.querySelectorAll('a')].map(link => {
    const copy = link.cloneNode(true) as Element
    copy.querySelectorAll('mat-icon').forEach(icon => icon.remove())
    return { name: copy.textContent.trim(), address: link.getAttribute('href') }
  })))
  const rows = said_.map((line, at) => ({ line, links: named[at] }))
  const written = licensed.map(plate => ({
    line: lineOf(plate),
    links: [plate.licence, ...(plate.licence.offered ? [plate.licence.offered] : [])].map(licence => ({
      name: `${licence.name} ${licence.version}`, address: licence.url,
    })),
  }))
  const inOrder = (list: typeof rows) => list.map(entry => JSON.stringify(entry)).sort()
  expect(inOrder(rows)).toEqual(inOrder(written))

  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(outside(baseURL)), 'requests that left the site').toEqual([])
})

// Following the link asks another site for a page, which the guard of fixtures.ts counts against a
// test. So this test opens a browser profile of its own, in which every address of another host is
// answered here: the press and the new tab are real, and no request reaches Creative Commons.
test('the link to the licence opens the licence\'s address in a new tab, and nothing leaves the site before it is pressed', async ({
  browser, baseURL,
}) => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  const context = await browser.newContext({ viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block', baseURL })
  const leaves = outside(baseURL)
  const left: string[] = []
  await context.route(url => leaves(url.href), route => ANALYTICS.test(route.request().url())
    ? route.abort('blockedbyclient')
    : route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>A stand-in for another site</title>' }))
  context.on('request', request => {
    if (leaves(request.url())) left.push(request.url())
  })
  await withPlates(context, baseURL)
  const page = await context.newPage()

  const dialog = await openCard(page, AVOCET.id)
  const underThePlate = credit(dialog).getByRole('link', { name: CC_BY.name })
  await underThePlate.scrollIntoViewIfNeeded()
  await page.waitForLoadState('networkidle')
  expect(left, 'requests to another host before the link was pressed').toEqual([])

  const [tab] = await Promise.all([context.waitForEvent('page'), underThePlate.click()])
  await tab.waitForLoadState()
  expect(tab.url()).toBe(CC_BY.address)
  // The tab cannot reach the page it was opened from.
  expect(await tab.evaluate(() => window.opener)).toBeNull()
  await tab.close()
  // The site's own page stayed where it was.
  await expect(page).toHaveURL(url => url.pathname === `/wingsearch/card/${AVOCET.id}`)

  await openList(page, dialog)
  const inTheList = rowOf(page, AVOCET.name).getByRole('link', { name: CC_BY.name })
  await inTheList.scrollIntoViewIfNeeded()
  const [second] = await Promise.all([context.waitForEvent('page'), inTheList.click()])
  await second.waitForLoadState()
  expect(second.url()).toBe(CC_BY.address)
  await second.close()

  // One request for each press, to the licence's address and to nothing else.
  expect(left).toEqual([CC_BY.address, CC_BY.address])
  await context.close()
})

/** Answers the page with the credit of a made-up picture on the made-up plates' card, and with a flat picture for it. */
async function serveMadeUp(page: Page, made: unknown) {
  await page.route(CREDITS, route => route.fulfill({ json: { plates: { [LICENSED_ID]: made } } }))
  await page.route(new RegExp(`/assets/cards/birds-plates/(large/)?${LICENSED_ID}\\.webp$`),
    route => route.fulfill({ contentType: 'image/webp', body: flatPicture() }))
}

/** The names and the addresses of a credit's or a row's links, as they are read from the links themselves. */
const linksOf = (box: Locator) => box.locator('a').evaluateAll(links => links.map(link => {
  const copy = link.cloneNode(true) as Element
  copy.querySelectorAll('mat-icon').forEach(icon => icon.remove())
  return { name: copy.textContent.trim(), address: link.getAttribute('href'), target: link.getAttribute('target'), rel: link.getAttribute('rel') }
}))
const link = (name: string, address: string) => ({ name, address, target: '_blank', rel: 'noopener noreferrer' })

/** Whether the credit stands under its plate, inside the screen and inside the room the page holds for it. */
const fitOf = (caption: Locator) => caption.evaluate(box => {
  const edges = box.getBoundingClientRect()
  const frame = box.closest('app-page-plate').querySelector('.frame').getBoundingClientRect()
  const held = parseFloat(getComputedStyle(box).minHeight) || 0
  return {
    underThePlate: edges.top >= frame.bottom - 0.5 && Math.abs(edges.left - frame.left) < 1 && Math.abs(edges.right - frame.right) < 1,
    inScreen: edges.left >= 0 && edges.right <= innerWidth,
    inItsRoom: !held || edges.height <= held + 0.5,
    pageWider: document.documentElement.scrollWidth - innerWidth,
    sheetWider: box.closest('.card-page').scrollWidth - box.closest('.card-page').clientWidth,
  }
})
const FITS = { underThePlate: true, inScreen: true, inItsRoom: true, pageWider: 0, sheetWider: 0 }

// Every licensed plate of the pack is also in the public domain and under a licence that asks for
// credit only. The made-up plate of e2e/made-up-licensed-plate.mjs is neither: it rests on its
// licence alone, and that licence asks that a changed picture is offered under a ShareAlike
// licence too. test/plates.test.mjs puts its record through the import; this test serves what the
// import wrote.
test('a plate that rests on a licence alone names no ground, and its credit names the licence its picture is offered under, with a link', async ({
  page, context, baseURL,
}) => {
  await withPlates(context, baseURL)
  await serveMadeUp(page, LICENSED_CREDIT)
  const dialog = await openCard(page, Number(LICENSED_ID))

  await expect.poll(() => said(lines(dialog))).toEqual([MADE_UP.credit, MADE_UP.source, MADE_UP.licence])
  await expect(credit(dialog).locator('.ground')).toHaveCount(0)
  // Three links: the source, the licence of the scan, and the licence the adapted picture is offered under.
  expect(await linksOf(credit(dialog))).toEqual([
    link('Example Museum', MADE_UP.page), link(CC_BY_SA.name, CC_BY_SA.address), link(CC_BY_SA.name, CC_BY_SA.address),
  ])
  await credit(dialog).locator('.licence').scrollIntoViewIfNeeded()
  expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])
  expect(await fitOf(credit(dialog))).toEqual(FITS)
  for (const pressed of await credit(dialog).locator('.licence a').all())
    expect(await misses(pressed), 'a press on a link of the licence\'s line').toEqual([])

  // The list of credits says the same, and has no ground to name either.
  await openList(page, dialog)
  await expect(creditsList(page).locator('li')).toHaveCount(1)
  const row = rowOf(page, MADE_UP.name)
  await expect(row.locator('.credit')).toHaveText(MADE_UP.credit)
  await expect(row.locator('.source')).toHaveText(MADE_UP.source)
  expect(await said(row.locator('.licence'))).toEqual([MADE_UP.licence])
  await expect(row.locator('.ground')).toHaveCount(0)
  expect(await linksOf(row.locator('.licence'))).toEqual([link(CC_BY_SA.name, CC_BY_SA.address), link(CC_BY_SA.name, CC_BY_SA.address)])
  expect(await cut(row), 'words of the row that reach past it').toEqual([])
})

// A person's own picture under an older version of the ShareAlike licence, as it is cut and as it
// is edited after the cut. Under the plate and in the bird's row of the list the credit shows who
// made the picture, its title, the licence it is under as a link to that licence's own text, the
// copyright notice of its page, what this site changed, and the licence this site's picture is
// offered under as a link to the text of that one. The addresses are read from the links.
for (const [what, made, shown] of [
  ['as it is cut', OWN_WORK_CREDIT, OWN],
  ['edited after the cut', EDITED_CREDIT, EDITED],
] as const) {
  test(`a person's own picture under CC BY-SA 3.0, ${what}: its credit names its maker, its title, its licence and the licence it is offered under, under the plate and in the list`,
    async ({ page, context, baseURL, guard }) => {
      await withPlates(context, baseURL)
      await serveMadeUp(page, made)
      const dialog = await openCard(page, Number(LICENSED_ID))

      await expect.poll(() => said(lines(dialog))).toEqual([shown.credit, shown.source, shown.licence])
      // What was done after the cut is said once, in the licence's line: the plate has no line "Edited for Wingsearch".
      await expect(credit(dialog).locator('.edited')).toHaveCount(0)
      await expect(credit(dialog).locator('.ground')).toHaveCount(0)
      await expect(credit(dialog)).not.toContainText('same licence')
      const three = [link('Example Bird Art', shown.page), link(CC_BY_SA_3.name, CC_BY_SA_3.address), link(CC_BY_SA.name, CC_BY_SA.address)]
      expect(await linksOf(credit(dialog))).toEqual(three)

      // Nothing of it is cut off, it stands under its plate in the room the page holds for a credit,
      // and each link takes a press at the middle of each of its lines.
      await credit(dialog).locator('.licence').scrollIntoViewIfNeeded()
      expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])
      expect(await fitOf(credit(dialog))).toEqual(FITS)
      for (const pressed of await credit(dialog).locator('a').all())
        expect(await misses(pressed), 'a press on a link of the credit').toEqual([])
      for (const name of await credit(dialog).locator('.licence a').all())
        expect(await linesOf(name), 'the lines the name of a licence stands on, under the plate').toBe(1)

      // The bird's row in the list of credits: the same line, to the letter, with the same links.
      const [underThePlate] = await said(credit(dialog).locator('.licence'))
      await openList(page, dialog)
      const row = rowOf(page, shown.name)
      await expect(row.locator('.credit')).toHaveText(shown.credit)
      await expect(row.locator('.source')).toHaveText(shown.source)
      expect(await said(row.locator('.licence'))).toEqual([underThePlate])
      await expect(row.locator('.edited')).toHaveCount(0)
      await expect(row.locator('.ground')).toHaveCount(0)
      expect(await linksOf(row)).toEqual(three)
      expect(await cut(row), 'words of the row that reach past it').toEqual([])
      for (const pressed of await row.locator('a').all())
        expect(await misses(pressed), 'a press on a link of the row').toEqual([])
      for (const name of await row.locator('.licence a').all())
        expect(await linesOf(name), 'the lines the name of a licence stands on, in the list').toBe(1)

      await page.waitForLoadState('networkidle')
      expect(guard.requests.filter(outside(baseURL)), 'requests that left the site').toEqual([])
    })
}

// The two freer kinds, which come first where a bird has both. A person's own picture under CC BY
// asks for credit and for no licence on a changed picture: its credit has the licence's line and
// names no licence that the picture is offered under. A picture under CC0 asks for nothing: its
// credit has a ground, that its maker waived all rights in it, and no line about a licence.
test('a person\'s own picture under CC BY 4.0 names no offered licence, and a picture under CC0 says that its maker waived all rights in it', async ({
  page, context, baseURL,
}) => {
  await withPlates(context, baseURL)
  await serveMadeUp(page, ATTRIBUTION_CREDIT)
  let dialog = await openCard(page, Number(LICENSED_ID))
  await expect.poll(() => said(lines(dialog))).toEqual([
    'Pat Sample · 2020', 'Source: Example Bird Art', 'Adapted (cut to the card) from a picture by Pat Sample under CC BY 4.0.',
  ])
  expect(await linksOf(credit(dialog))).toEqual([
    link('Example Bird Art', 'https://birdart.example/pictures/bittern-calling'), link(CC_BY_4.name, CC_BY_4.address),
  ])
  await expect(credit(dialog).locator('.licence .offered')).toHaveCount(0)
  await expect(credit(dialog)).not.toContainText('offered under')
  expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])

  await page.unrouteAll({ behavior: 'wait' })
  await serveMadeUp(page, WAIVED_CREDIT)
  dialog = await openCard(page, Number(LICENSED_ID))
  await expect.poll(() => said(lines(dialog))).toEqual([
    'Pat Sample · 2022', 'Source: Example Bird Art', 'Public domain: its maker waived all rights in it (CC0 1.0)',
  ])
  await expect(credit(dialog).locator('.licence')).toHaveCount(0)
  expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])
  await openList(page, dialog)
  const row = rowOf(page, 'American Bittern')
  await expect(row.locator('.ground')).toHaveText('Public domain: its maker waived all rights in it (CC0 1.0)')
  await expect(row.locator('.licence')).toHaveCount(0)
})

// A plate whose painter died by 1955 and that was published before 1929 (answered on 10 December 2026). No such
// plate need be in the pack for this: the made-up one of e2e/made-up-plate.mjs goes through the import in
// test/plates.test.mjs, and this test serves the credit the import wrote. Under the plate and in the bird's row
// of the list the credit names the painter, the year of her death and the year the plate was published, and
// links the scan's page.
test('a plate that rests on two years says who painted it, when the painter died and when it was published, under the plate and in the list', async ({
  page, context, baseURL, guard,
}) => {
  await withPlates(context, baseURL)
  await serveMadeUp(page, MADE_UP_1955_CREDIT)
  const dialog = await openCard(page, Number(LICENSED_ID))

  await expect.poll(() => said(lines(dialog))).toEqual([TWO_YEARS.credit, TWO_YEARS.source, TWO_YEARS.ground])
  const ground = credit(dialog).locator('.ground')
  await expect(ground).toHaveCount(1)
  for (const part of ['Cora Example', '1941', '1912', '1929']) await expect(ground).toContainText(part)
  await expect(credit(dialog)).not.toContainText(/[{}]/)
  await expect(credit(dialog).locator('.licence')).toHaveCount(0)
  expect(await linksOf(credit(dialog))).toEqual([link('Internet Archive', TWO_YEARS.page)])

  // Nothing of it is cut off, it stands under its plate in the room the page holds for a credit, and the
  // link takes a press at the middle of each of its lines.
  await ground.scrollIntoViewIfNeeded()
  expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])
  expect(await fitOf(credit(dialog))).toEqual(FITS)
  for (const pressed of await credit(dialog).locator('a').all())
    expect(await misses(pressed), 'a press on the link of the credit').toEqual([])

  // The bird's row in the list of credits: the same lines, with the same link.
  await openList(page, dialog)
  await expect(creditsList(page).locator('li')).toHaveCount(1)
  const row = rowOf(page, TWO_YEARS.name)
  await expect(row.locator('.credit')).toHaveText(TWO_YEARS.credit)
  await expect(row.locator('.source')).toHaveText(TWO_YEARS.source)
  await expect(row.locator('.ground')).toHaveText(TWO_YEARS.ground)
  await expect(row).not.toContainText(/[{}]/)
  expect(await linksOf(row)).toEqual([link('Internet Archive', TWO_YEARS.page)])
  expect(await cut(row), 'words of the row that reach past it').toEqual([])
  for (const pressed of await row.locator('a').all())
    expect(await misses(pressed), 'a press on the link of the row').toEqual([])

  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(outside(baseURL)), 'requests that left the site').toEqual([])
})

// An old plate whose page speaks as the holder of the file (answered on 10 December 2026): the record holds the
// plate's ground and the licence the page states together. Under the plate and in the bird's row the credit
// names the library the scan comes from, the account that put the file there and the licence, whose name is
// the link to its text, and the licence this site's picture is offered under. The addresses are read from the
// links, and the ground stands after the licence's line as on every licensed plate.
test('an old plate whose page speaks as the holder: the credit names the library, the account and the licence with its link, under the plate and in the list', async ({
  page, context, baseURL, guard,
}) => {
  await withPlates(context, baseURL)
  await serveMadeUp(page, SPEAKS_AS_HOLDER_CREDIT)
  const dialog = await openCard(page, Number(LICENSED_ID))

  await expect.poll(() => said(lines(dialog))).toEqual([HOLDER.credit, HOLDER.source, HOLDER.licence, HOLDER.ground])
  // The three names: the library, the account, the licence.
  await expect(credit(dialog).locator('.source')).toContainText('Example National Library')
  await expect(credit(dialog).locator('.licence')).toContainText('Platekeeper')
  await expect(credit(dialog)).not.toContainText('same licence')
  const three = [link('Example Picture Commons', HOLDER.page), link(CC_BY_SA_3.name, CC_BY_SA_3.address), link(CC_BY_SA.name, CC_BY_SA.address)]
  expect(await linksOf(credit(dialog))).toEqual(three)

  await credit(dialog).locator('.ground').scrollIntoViewIfNeeded()
  expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])
  expect(await fitOf(credit(dialog))).toEqual(FITS)
  for (const pressed of await credit(dialog).locator('a').all())
    expect(await misses(pressed), 'a press on a link of the credit').toEqual([])
  for (const name of await credit(dialog).locator('.licence a').all())
    expect(await linesOf(name), 'the lines the name of a licence stands on, under the plate').toBe(1)

  const [underThePlate] = await said(credit(dialog).locator('.licence'))
  await openList(page, dialog)
  const row = rowOf(page, HOLDER.name)
  await expect(row.locator('.credit')).toHaveText(HOLDER.credit)
  await expect(row.locator('.source')).toHaveText(HOLDER.source)
  expect(await said(row.locator('.licence'))).toEqual([underThePlate])
  await expect(row.locator('.ground')).toHaveText(HOLDER.ground)
  expect(await linksOf(row)).toEqual(three)
  expect(await cut(row), 'words of the row that reach past it').toEqual([])
  for (const pressed of await row.locator('a').all())
    expect(await misses(pressed), 'a press on a link of the row').toEqual([])
  for (const name of await row.locator('.licence a').all())
    expect(await linesOf(name), 'the lines the name of a licence stands on, in the list').toBe(1)

  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(outside(baseURL)), 'requests that left the site').toEqual([])
})

// A licensed plate's credit is the longest there is: it has a line more than the others. From
// 1200px the plate has a column of its own and the page holds the credit's room before the file
// of credits arrives, so that nothing under the column moves when it does. plates.spec.ts measures
// that on plates without a licence; these are the bird and the hummingbird whose licensed credits
// are the tallest, at the two widths of that column.
const TALLEST = [269, 2017]
for (const [width, height] of [[1200, 800], [1424, 900]]) {
  test(`nothing in the page of a licensed plate moves when its credit arrives after the page is drawn, ${width}px wide`,
    async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile, 'a wide screen: on a phone the plate is the last part of the page')
      await page.setViewportSize({ width, height })
      await withPlates(context, baseURL)
      let arrive = () => {}
      await page.route(CREDITS, async route => {
        await new Promise<void>(done => arrive = done)
        await route.continue()
      })
      /** Where every part of the sheet begins, from the sheet's own top, and how tall the sheet is. */
      const parts = () => page.locator('.card-page .sheet').evaluate(sheet => {
        const top = sheet.getBoundingClientRect().top
        const at = (el: Element) => Math.round((el.getBoundingClientRect().top - top) * 10) / 10
        return {
          parts: [...sheet.children].map(part => [part.tagName.toLowerCase() + '.' + part.className, at(part)]),
          sheet: Math.round(sheet.getBoundingClientRect().height * 10) / 10,
        }
      })
      const twoFrames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

      for (const id of TALLEST) {
        await page.goto(`card/${id}`)
        const dialog = page.getByRole('dialog')
        // The page is complete but for the credit: the plate's place is held, with nothing in it.
        await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
        await expect(dialog.locator('app-bonus-strip li').first()).toBeVisible()
        await expect(pagePlate(dialog).locator('.frame')).toHaveCount(1)
        await expect(credit(dialog)).toBeEmpty()
        await page.evaluate(() => document.fonts.ready)
        await twoFrames()
        const before = await parts()

        arrive()
        await expect(credit(dialog).locator('.licence')).toBeVisible()
        await twoFrames()
        expect(await parts(), `card ${id}: where the parts of the page are once the credit is there`).toEqual(before)
        const room = await credit(dialog).evaluate(caption => ({
          held: parseFloat(getComputedStyle(caption).minHeight),
          lines: Math.max(...[...caption.children].map(line => line.getBoundingClientRect().bottom)) - caption.getBoundingClientRect().top,
        }))
        expect(room.lines, `card ${id}: the credit in the ${room.held}px held for it`).toBeLessThanOrEqual(room.held + 0.5)
      }
    })
}

// The licence's link is a control the pack adds, so it is tried on a first visit too: the question
// about counting the visit is still unanswered, and the plates are chosen the way a visitor
// chooses them, since nothing is stored before the question is answered.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit, with the cookie question unanswered, the licence's link takes its own press in both places, ${width}px wide`,
    async ({ page, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the others on the desktop')
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      await expect(question(page)).toBeVisible()

      // The search text `images` shows the "Bird display" select; the pack's note opens when the plates are chosen.
      await searchBox(page).fill('images')
      await openFilters(page)
      await page.locator('.assetPack-select mat-select').click()
      await page.getByRole('option', { name: PLATES_NAME, exact: true }).click()
      const note = page.getByRole('dialog').filter({ hasText: 'You just selected a hidden asset pack!' })
      await note.getByRole('button', { name: 'Close' }).click()
      await expect(note).toHaveCount(0)

      await searchBox(page).fill(AVOCET.scientific)
      await expect(tiles(page)).toHaveCount(1)
      await tiles(page).first().click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('app-bird-card .title')).toHaveText(AVOCET.name)
      await expect.poll(() => said(lines(dialog))).toEqual([AVOCET.credit, AVOCET.scan, AVOCET.licence, AVOCET.ground])
      await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
      await page.evaluate(() => document.fonts.ready)

      const underThePlate = credit(dialog).getByRole('link', { name: CC_BY.name })
      expect(await misses(underThePlate), 'a press on the licence\'s link under the plate').toEqual([])
      const scan = credit(dialog).getByRole('link', { name: 'Wikimedia Commons' })
      expect(await misses(scan), 'a press on the link to the scan\'s page').toEqual([])
      await expect(question(page)).toHaveCount(1)

      await openList(page, dialog)
      const inTheList = rowOf(page, AVOCET.name).getByRole('link', { name: CC_BY.name })
      expect(await misses(inTheList), 'a press on the licence\'s link in the list of credits').toEqual([])
      // The question is still there to answer, and nothing was stored: the choice lasts as long as the page.
      await expect(question(page)).toHaveCount(1)
      expect((await page.context().cookies()).map(cookie => cookie.name)).toEqual([])
    })
}

// The link to the licence a picture is offered under is one more control, which only the credit of
// a picture under a ShareAlike licence has. A bird's page shows its plate to every visitor, so a
// first visit by the card's address meets it with the question about counting the visit still
// unanswered: each link of the credit and of the bird's row takes a press at the middle of each of
// its lines, and the question is still there to answer afterwards.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit, with the cookie question unanswered, both licence links of a ShareAlike credit take their own press in both places, ${width}px wide`,
    async ({ page, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the others on the desktop')
      await page.setViewportSize({ width, height })
      await serveMadeUp(page, EDITED_CREDIT)
      const dialog = await openCard(page, Number(LICENSED_ID))
      await expect(question(page)).toHaveCount(1)
      await expect.poll(() => said(lines(dialog))).toEqual([EDITED.credit, EDITED.source, EDITED.licence])

      const underThePlate = credit(dialog).locator('a')
      await expect(underThePlate).toHaveCount(3)
      for (const pressed of await underThePlate.all())
        expect(await misses(pressed), `a press on "${await pressed.textContent()}" under the plate`).toEqual([])
      expect(await cut(credit(dialog)), 'words of the credit that reach past it').toEqual([])

      await openList(page, dialog)
      const inTheList = rowOf(page, EDITED.name).locator('a')
      await expect(inTheList).toHaveCount(3)
      for (const pressed of await inTheList.all())
        expect(await misses(pressed), `a press on "${await pressed.textContent()}" in the list of credits`).toEqual([])
      // The question is still there to answer, and nothing was stored.
      await expect(question(page)).toHaveCount(1)
      expect((await page.context().cookies()).map(cookie => cookie.name)).toEqual([])
    })
}

// A bird's page shows its plate to every visitor, whatever they chose as "Bird display". A picture
// under such a licence is never shown without its credit, so the line that names the licence and
// whom it asks to be named is on that page for every visitor as well.
test('with the silhouettes chosen, the page of a bird whose plate is under a licence shows the plate with the licence\'s line, and its card stays the silhouette',
  async ({ page, context }) => {
    const seen = { plates: [] as string[], credits: [] as string[] }
    context.on('request', request => {
      if (PLATE.test(request.url())) seen.plates.push(request.url())
      if (CREDITS.test(request.url())) seen.credits.push(request.url())
    })
    const dialog = await openCard(page, AVOCET.id)
    await expect(dialog.locator('app-bird-card .title')).toHaveText(AVOCET.name)
    await expect.poll(() => said(lines(dialog))).toEqual([AVOCET.credit, AVOCET.scan, AVOCET.licence, AVOCET.ground])
    await expect(credit(dialog).getByRole('link', { name: CC_BY.name })).toHaveAttribute('href', CC_BY.address)
    await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
    await expect.poll(() => pagePlate(dialog).getByRole('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
      .catch(() => false)).toBe(true)
    await expect(dialog.locator('app-bird-card .content-wrapper').first())
      .toHaveAttribute('style', new RegExp(`assets/cards/birds/${AVOCET.id}\\.webp`))

    await page.waitForLoadState('networkidle')
    expect(seen.credits.length, 'the file of credits is asked for by the page that shows a plate').toBe(1)
    // A screen with more device pixels is given the plate's larger picture, which is not among these.
    expect(seen.plates.filter(url => !url.endsWith(`/birds-plates/${AVOCET.id}.webp`)), 'pictures of other plates').toEqual([])
  })
