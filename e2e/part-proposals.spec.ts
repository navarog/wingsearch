import { readFileSync } from 'node:fs'
import { BrowserContext, Locator, Page } from '@playwright/test'
import { CORRECT_TEMPLATE } from '../src/app/bird-page-forms/bird-page-forms'
import { PART_WORDS, PROPOSE_FORM, PROPOSE_LINK } from '../src/app/bird-side/part-words'
import { events, leave as leaveAnalytics, visitor } from './analytics-stand-in'
import { staysHere } from './controls-walk'
import { isCard, isLanguage, isMember, isMet, member } from './count-names'
import { CONTROL_NAMES, counted, leave } from './count-stand-in'
import { test, expect, expectPath, drawsCard, pressesMissed } from './fixtures'
import { fromOwnServer } from './own-server'
import { layoutFaults } from './part-layout'

// A part of a bird's page that is not written yet, and the way to propose it (src/app/bird-side).
//
// Where nothing was found for a part, the page shows the part's heading and one fixed line in the
// part's place. The page's file holds no address. The site's frame of the part puts a link after
// the line, to the form that corrects or adds to a bird's page, with the card filled in.
//
// Which pages show such a part changes with every batch of pages, so no test names a bird: each
// takes its pages by the files the build ships, and is skipped, saying so, on a build that has no
// such page. One test makes such a part up from a page of the build, so that the link is held on
// any build. No test follows the link: every request that leaves the site is refused (fixtures.ts).

interface Shown { id: number, name: string, slug: string, parts: { key: string, title: string }[], standing: string[] }
type Row = Record<string, unknown> & { id: number }
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
const ROWS: Row[] = [...data('master.json'), ...data('hummingbirds.json')]
const SIDES: Record<string, string> = data('bird-side/index.json').birds
const SECTION = /<section class="part[^"]*" id="([a-z]+)"([^>]*)>([\s\S]*?)<\/section>/g
/** Every page of the build with the part about the bird: its card, the parts it marks as not written and the parts that stand. */
const PAGES: Shown[] = Object.entries(SIDES).map(([bird, slug]) => {
  const row = ROWS.find(r => r['Scientific name'] === bird)
  const sections = Array.from(String(data(`bird-side/${slug}.json`).part).matchAll(SECTION))
  const marked = sections.filter(([, , marks]) => / data-unwritten="/.test(marks))
  return {
    id: row.id, name: String(row['Common name']), slug,
    parts: marked.map(([, key, , holds]) => ({ key, title: /<h2[^>]*>([^<]*)<\/h2>/.exec(holds)[1] })),
    standing: sections.filter(found => !marked.includes(found)).map(([, key]) => key),
  }
})
const SHOWING = PAGES.filter(shown => shown.parts.length)
// A page with one such part, the page with the most of them, and a page whose parts all stand.
const ONE = SHOWING.find(shown => shown.parts.length === 1) ?? null
const MOST = SHOWING.length ? SHOWING.reduce((most, shown) => shown.parts.length > most.parts.length ? shown : most) : null
const WHOLE = PAGES.find(shown => !shown.parts.length && shown.standing.length === 11) ?? PAGES.find(shown => !shown.parts.length)
const NO_PAGE = 'the build has no page that shows a part as not written'

const FORMS = 'https://github.com/navarog/wingsearch/issues/new'
const LINE = 'Not written yet: no free source was found for this part.'
const PROPOSE = PART_WORDS.propose
const OPENS = PART_WORDS.opens
// The address as the site writes it: every character but letters, digits and `-._~` as a percent escape.
const escaped = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
const corrects = (card: { id: number, name: string }) =>
  `${FORMS}?template=${CORRECT_TEMPLATE}&title=${escaped('Bird page correction: ' + card.name)}&bird=${escaped(card.name)}&card=${card.id}`

const side = (page: Page) => page.locator('.card-page .sheet > app-bird-side')
const links = (page: Page) => side(page).locator(`a.${PROPOSE_LINK}`)
const part = (page: Page, key: string) => side(page).locator(`section[data-unwritten="${key}"]`)

/** A visitor who has answered the cookie question, with whatever else they have stored. */
const returning = (context: BrowserContext, baseURL: string, more: Record<string, string> = {}) =>
  context.addCookies(Object.entries({ consent: 'denied', ...more }).map(([name, value]) => ({ name, value, url: baseURL })))

/** The card's page is open and shows what it holds, and the part about the bird is drawn. */
async function open(page: Page, card: { id: number }) {
  await page.goto(`card/${card.id}`)
  await expectPath(page, `card/${card.id}`)
  await drawsCard(page, card.id)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(side(page).locator('#sources')).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
}

/** What a link says of itself: where it leads, taken apart, and how it opens. */
const linkOf = (link: Locator) => link.evaluate((a: HTMLAnchorElement) => {
  const url = new URL(a.href)
  return {
    href: a.getAttribute('href'), page: url.origin + url.pathname, names: [...url.searchParams.keys()],
    template: url.searchParams.get('template'), bird: url.searchParams.get('bird'), card: url.searchParams.get('card'),
    hash: url.hash, target: a.target, rel: a.rel.split(' ').sort().join(' '),
  }
})

/** How a part that is not written stands: what its section holds, in order, and where the link lies in it. */
const standsAs = (page: Page, key: string) => part(page, key).evaluate((section: HTMLElement, link: string) => {
  const box = (el: Element) => {
    const { left, top, right, bottom, height } = el.getBoundingClientRect()
    return { left, top, right, bottom, height }
  }
  const a = section.querySelector(`a.${link}`)
  const style = getComputedStyle(a)
  return {
    holds: Array.from(section.children).map(child => `${child.localName}.${child.className}`),
    line: section.querySelector('.sx-unwritten-line').textContent,
    section: box(section), lineBox: box(section.querySelector('.sx-unwritten-line')), link: box(a),
    underlined: style.textDecorationLine, colour: style.color, shown: style.visibility === 'visible' && style.display !== 'none',
    // No name in the row of names at the part's head, and nothing of the page's own that leads anywhere.
    named: !!section.closest('main').querySelector(`nav.sx-jump a[href$="#${section.id}"]`),
    controls: section.querySelectorAll('a, button').length,
  }
}, PROPOSE_LINK)

/** Every such part of a page, held to its link: where it leads, what a screen reader is told, where it stands. */
async function holdsItsLinks(page: Page, shown: Shown) {
  await expect(links(page)).toHaveCount(shown.parts.length)
  for (const { key, title } of shown.parts) {
    const here = `${shown.slug}, ${key}`
    const link = part(page, key).locator(`a.${PROPOSE_LINK}`)
    await expect(link, here).toHaveCount(1)
    await expect(link, here).toHaveText(PROPOSE)
    await expect(link, here).toHaveAccessibleName(`${PROPOSE}: ${title} (${OPENS})`)
    expect(await linkOf(link), here).toEqual({
      href: corrects(shown), page: FORMS, names: ['template', 'title', 'bird', 'card'], template: CORRECT_TEMPLATE,
      bird: shown.name, card: String(shown.id), hash: '', target: '_blank', rel: 'noopener noreferrer',
    })
    const at = await standsAs(page, key)
    // The part's heading, the page's own line, and then the frame's line with the link: nothing else.
    expect(at.holds, here).toEqual(['h2.', 'p.sx-unwritten-line', 'p.part-proposal'])
    expect(at.line, here).toBe(LINE)
    expect(at.controls, here).toBe(1)
    expect(at.named, `${here}: the row of names leads to the part`).toBe(false)
    // Under the line, inside its part, underlined as a link of the part's sources is, and tall enough for a finger.
    expect(at.shown, here).toBe(true)
    expect(at.link.top, here).toBeGreaterThanOrEqual(at.lineBox.bottom - 0.5)
    expect(at.link.bottom, here).toBeLessThanOrEqual(at.section.bottom + 0.5)
    expect(at.link.left, here).toBeGreaterThanOrEqual(at.section.left - 0.5)
    expect(at.link.right, here).toBeLessThanOrEqual(at.section.right + 0.5)
    expect(at.link.height, here).toBeGreaterThanOrEqual(44)
    expect(at.underlined, here).toBe('underline')
  }
  // A part that stands has no such link, and neither has anything outside the part.
  await expect(page.locator(`a.${PROPOSE_LINK}`)).toHaveCount(shown.parts.length)
  const standing = 'section:not([data-unwritten])'
  await expect(side(page).locator(`${standing} a.${PROPOSE_LINK}, ${standing} .part-proposal`)).toHaveCount(0)
  // The page is no wider than its window, and nothing of the part reaches past the sheet or is cut.
  expect(await layoutFaults(page), shown.slug).toEqual([])
}

// ---- a page of the build ----

for (const [what, pick] of [['one such part', () => ONE], ['the most such parts', () => MOST]] as [string, () => Shown | null][]) {
  test(`a page that shows a part as not written (${what}) has the link to the form after the page's line`, async ({
    page, context, baseURL,
  }) => {
    const shown = pick()
    test.skip(!shown, NO_PAGE)
    await returning(context, baseURL)
    await open(page, shown)
    await holdsItsLinks(page, shown)
    // The line after the part's sources still leads to the same form, and is the page's other way to it.
    await expect(side(page).locator('> app-correct-page a')).toHaveAttribute('href', corrects(shown))
  })
}

// Every page that shows such a part, some pages a test: each part has its link, and the page stands
// inside its window with it. The pages come from the build's files, so a batch brings tests and no line.
const A_TEST = 5
for (let from = 0; from < SHOWING.length; from += A_TEST) {
  const some = SHOWING.slice(from, from + A_TEST)
  test(`every part that is not written has its link: pages ${from + 1} to ${from + some.length} of ${SHOWING.length} (${some[0].slug} …)`,
    async ({ page, context, baseURL }) => {
      await returning(context, baseURL)
      for (const shown of some) {
        await open(page, shown)
        await holdsItsLinks(page, shown)
      }
    })
}

test('a page whose parts all stand has no such link', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await open(page, WHOLE)
  await expect(page.locator(`a.${PROPOSE_LINK}, .part-proposal`)).toHaveCount(0)
  await expect(side(page).locator('> app-correct-page a')).toHaveCount(1)
})

// ---- the keyboard ----

/** Keeps a press of the link from leaving the site, and counts the presses that reached it. */
const keepHere = (page: Page) => page.evaluate(selector => {
  Object.assign(window, { partPresses: 0 })
  addEventListener('click', event => {
    if (!(event.target as Element).closest(selector)) return
    event.preventDefault()
    ;(window as unknown as { partPresses: number }).partPresses++
  }, true)
}, `a.${PROPOSE_LINK}`)
const presses = (page: Page) => page.evaluate(() => (window as unknown as { partPresses: number }).partPresses)

test('the keyboard reaches the link in the order of the page, shows where it is, and Enter presses it', async ({
  page, context, baseURL,
}) => {
  test.skip(!ONE, NO_PAGE)
  await returning(context, baseURL)
  await open(page, ONE)
  await keepHere(page)
  const link = links(page)
  // The stops of the part, in the order of the page: the link stands between the last stop before its part and the first after it.
  const order = await side(page).evaluate((host, selector) => {
    const stops = Array.from(host.querySelectorAll<HTMLElement>('main a[href], main button'))
      .filter(el => el.tabIndex === 0 && el.getClientRects().length)
    const at = stops.findIndex(el => el.matches(selector))
    stops.forEach((el, k) => el.setAttribute('data-stop', String(k)))
    return { at, stops: stops.length }
  }, `a.${PROPOSE_LINK}`)
  expect(order.at).toBeGreaterThan(0)
  expect(order.at).toBeLessThan(order.stops - 1)
  await side(page).locator(`[data-stop="${order.at - 1}"]`).focus()
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
  await expect(link).toHaveAccessibleName(`${PROPOSE}: ${ONE.parts[0].title} (${OPENS})`)
  // The keyboard's place shows on it, as on a link of the part's sources: a ring, and the underline stays.
  expect(await link.evaluate(a => a.matches(':focus-visible') && getComputedStyle(a).boxShadow !== 'none')).toBe(true)
  await page.keyboard.press('Enter')
  expect(await presses(page)).toBe(1)
  await page.keyboard.press('Tab')
  await expect(side(page).locator(`[data-stop="${order.at + 1}"]`)).toBeFocused()
  // No press opened a tab, and the page is where it was.
  expect(context.pages()).toHaveLength(1)
  await expectPath(page, `card/${ONE.id}`)
})

// ---- a first visit ----

// With the cookie question unanswered. The link is a control like any other: it has to take a
// press at its middle and just inside both ends, wherever on the screen it stands.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit at ${width}x${height} each link of a part that is not written takes its own presses`, async ({
    page, isMobile,
  }) => {
    test.skip(isMobile !== (width === 390), 'this size is the other project\'s')
    test.skip(!MOST, NO_PAGE)
    await page.setViewportSize({ width, height })

    for (const shown of ONE === MOST ? [MOST] : [ONE, MOST]) {
      await open(page, shown)
      // The question is unanswered: it stands in the list, which a screen reader is not shown while a page is open.
      await expect(page.getByRole('button', { name: 'Accept', includeHidden: true })).toHaveCount(1)
      const { tried, missed } = await pressesMissed(page, `.card-page a.${PROPOSE_LINK}`)
      expect(missed, shown.slug).toEqual([])
      expect(tried, shown.slug).toBe(3 * shown.parts.length)
      // The page stands inside its window with the links in it.
      expect(await layoutFaults(page), shown.slug).toEqual([])
    }
    // Nothing is written for it: the question is still unanswered, and nothing is kept in the browser.
    expect(await page.evaluate(() => document.cookie)).not.toContain('consent')
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => /form|part|propos/i.test(key)))).toEqual([])
  })
}

// ---- what the count is told, and what Analytics is not ----

// The link stands inside the part's own element, whose one listener tells the count without
// cookies of a press on a link of the part. It leads to the form that corrects a page, as the line
// after the part does: it is no source, and a press on it says what a press on that line's link
// says, the one name of the page's ways to a form and after it which form. Shown under the
// published name, where alone anything is counted, with the counter answered by a stand-in.
test('a press on the link tells the count without cookies the forms\' name and which form, once, and never a source; a source of the same part pressed after it is told as one', async ({
  browser, baseURL,
}) => {
  test.skip(!ONE, NO_PAGE)
  const told = await counted(browser, baseURL)
  const { page } = told
  await staysHere(told.context)
  /** The names that were sent since the page was loaded. */
  const sinceLoad = () => {
    const all = told.arrived.map(address => new URL(address).searchParams.get('p'))
    return all.slice(all.lastIndexOf('/') + 1)
  }
  /** Of them the controls' names, and the names that say which one of a control's own things it was. */
  const pressed = () => sinceLoad().filter(name => CONTROL_NAMES.includes(name))
  const which = () => sinceLoad().filter(name => isMember(name) && !isCard(name) && !isLanguage(name) && !isMet(name))

  await page.goto(`./card/${ONE.id}`)
  const link = page.locator(`app-bird-side a.${PROPOSE_LINK}`)
  await expect(link).toBeVisible()
  await link.click()
  // A control's name leaves at its press, or a second and a tenth later where the page's own names have just left,
  // and which one it was after that.
  await expect.poll(pressed, { timeout: 10_000 }).toEqual(['bird-page-form'])
  await expect.poll(which, { timeout: 10_000 }).toEqual([member('bird-page-form', PROPOSE_FORM)])
  // A second press says nothing more: a name is sent once for a page load.
  await link.click()

  // The part's listener still hears the part: a source at its end, pressed after the link, is told, as a source.
  await page.locator('app-bird-side main a[target="_blank"]:not(nav.sx-links a):visible').last().click()
  await expect.poll(pressed, { timeout: 10_000 }).toEqual(['bird-page-form', 'link-source'])
  await expect.poll(which, { timeout: 10_000 }).toEqual([member('bird-page-form', PROPOSE_FORM), member('link-source', 'bird-part')])
  // Nothing of the form's address is in anything that was sent: not its host, not its file, not the bird.
  const ofTheForm = (address: string) => /github|issues|template|title=|propos|correction/i.test(address) || address.includes(escaped(ONE.name))
  expect(told.arrived.filter(ofTheForm)).toEqual([])
  expect(told.others).toEqual([])
  await leave(told)
})

test('pressing the link tells Analytics nothing', async ({ browser, baseURL }) => {
  test.skip(!ONE, NO_PAGE)
  const told = await visitor(browser, baseURL, 'granted')
  const { page } = told
  await open(page, ONE)
  await expect.poll(() => events(told)).toEqual(['page_view'])
  await keepHere(page)
  await links(page).click()
  expect(await presses(page)).toBe(1)
  // An event the site sends is with the stand-in in the same task as the press. This waits all the same.
  await page.waitForTimeout(500)
  expect(events(told), 'what Analytics was told of').toEqual(['page_view'])
  expect(told.attempts.filter(url => /github|issues|bird-page|Bird%20page/i.test(url))).toEqual([])
  expect(page.context().pages()).toHaveLength(1)
  await leaveAnalytics(told)
})

// ---- another language ----

type Rows = { [text: string]: string | null }
/** The build's German file with `rows` set: a text for a row the language has, `null` for one it lacks. */
const germanWith = (context: BrowserContext, rows: Rows) =>
  context.route('**/assets/data/i18n/de.json', async route => {
    const response = await fromOwnServer(route)
    if (!response) return
    const file = await response.json()
    for (const [text, Translated] of Object.entries(rows)) file.other[text] = { Translated }
    await route.fulfill({ response, json: file })
  })
const says = (locator: Locator) => locator.evaluate(element =>
  [element.getAttribute('lang'), element.getAttribute('dir')].filter(Boolean).join(' '))

for (const [what, rows, words, mark] of [
  ['lacks the words', { [PROPOSE]: null, [OPENS]: null }, PROPOSE, ''],
  ['has the words', { [PROPOSE]: 'Diesen Teil vorschlagen', [OPENS]: null }, 'Diesen Teil vorschlagen', 'de'],
] as [string, Rows, string, string][]) {
  const how = mark ? 'them in the language' : 'them in English, inside the part that says English'
  test(`in a language that ${what} the link says ${how}; its address is the same`,
    async ({ page, context, baseURL }) => {
      test.skip(!ONE, NO_PAGE)
      // The part's own line and its heading stay as the language has them, which today is English: emptied by name all the same.
      await germanWith(context, { ...rows, [LINE]: null, [ONE.parts[0].title]: null })
      await returning(context, baseURL, { language: 'de' })
      await page.goto(`card/${ONE.id}`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'de')
      await drawsCard(page, ONE.id)
      await expect(side(page).locator('#sources')).toBeAttached()

      const link = links(page)
      await expect(link).toHaveText(words)
      await expect(side(page)).toHaveAttribute('lang', 'en')
      await expect.poll(() => says(link)).toBe(mark)
      await expect(link).toHaveAccessibleName(`${words}: ${ONE.parts[0].title} (${OPENS})`)
      // The address names the card as the English card prints it, and nothing of the visitor's language.
      await expect(link).toHaveAttribute('href', corrects(ONE))
      expect(corrects(ONE)).not.toMatch(/lang|=de\b/)
      await expect(part(page, ONE.parts[0].key).locator('.sx-unwritten-line')).toHaveText(LINE)
      expect(await layoutFaults(page)).toEqual([])
    })
}

// ---- paper ----

test('on paper the page keeps its line and has no link to press', async ({ page, context, baseURL }) => {
  test.skip(!ONE, NO_PAGE)
  await returning(context, baseURL)
  await open(page, ONE)
  await page.emulateMedia({ media: 'print' })
  const section = part(page, ONE.parts[0].key)
  await expect(section.locator('.part-proposal')).toBeHidden()
  await expect(section.locator('.sx-unwritten-line')).toBeVisible()
  await page.emulateMedia({ media: 'screen' })
  await expect(section.locator('.part-proposal')).toBeVisible()
})

// ---- a made-up part ----

// A page of the build whose parts all stand, answered with two of its parts made into parts that are
// not written, the way the build of the pages writes one: the part's heading and the fixed line in
// a section that says which part it is and names the form's file, and no name in the row of names.
// So the link is held on a build that has no such page, and a section that names another form's
// file is held to having none.
const madeUp = (file: { part: string, labels: string[], sheets: string[] }, keys: string[], forms: string[]) => {
  let made = file.part
  keys.forEach((key, k) => {
    const found = new RegExp(`<section class="part[^"]*" id="${key}"[^>]*>([\\s\\S]*?)</section>`).exec(made)
    const title = /<h2[^>]*>([^<]*)<\/h2>/.exec(found[1])[1]
    made = made.replace(found[0], `<section class="part sx-part sx-${key} sx-unwritten" id="${key}" data-unwritten="${key}" `
      + `data-propose="${forms[k]}"><h2 data-label>${title}</h2><p class="sx-unwritten-line"><span data-label>${LINE}</span></p></section>`)
    made = made.replace(new RegExp(`<a href="#${key}" data-label>[^<]*</a>`), '')
  })
  return { ...file, part: made, labels: [...file.labels, LINE], sheets: [...new Set([...file.sheets, 'sheet-sections-unwritten'])] }
}

test('a made-up part gets a link in each section that is not written and names the site\'s form, none in one that names another', async ({
  page, context, baseURL,
}) => {
  const keys = ['habitat', 'food', 'nesting', 'behaviour'].filter(key => WHOLE.standing.includes(key)).slice(0, 3)
  expect(keys.length, `${WHOLE.slug} has three parts to make up`).toBe(3)
  const titles: string[] = []
  await context.route(`**/assets/data/bird-side/${WHOLE.slug}.json`, async route => {
    const response = await fromOwnServer(route)
    if (!response) return
    const file = await response.json()
    for (const key of keys)
      titles.push(/<h2[^>]*>([^<]*)<\/h2>/.exec(new RegExp(`<section class="part[^"]*" id="${key}"[^>]*>([\\s\\S]*?)</section>`).exec(file.part)[1])[1])
    await route.fulfill({ response, json: madeUp(file, keys, [CORRECT_TEMPLATE, CORRECT_TEMPLATE, 'bird-page.yml']) })
  })
  const failed: string[] = []
  page.on('console', message => { if (message.type() === 'error') failed.push(message.text()) })
  await returning(context, baseURL)
  await open(page, WHOLE)

  // The part is drawn: it was let in whole, with its three made-up sections.
  await expect(side(page).locator('section[data-unwritten]')).toHaveCount(3)
  expect(failed).toEqual([])
  await expect(links(page)).toHaveCount(2)
  for (const [k, key] of keys.slice(0, 2).entries()) {
    const link = part(page, key).locator(`a.${PROPOSE_LINK}`)
    await expect(link).toHaveAccessibleName(`${PROPOSE}: ${titles[k]} (${OPENS})`)
    await expect(link).toHaveAttribute('href', corrects(WHOLE))
    expect((await standsAs(page, key)).holds).toEqual(['h2.', 'p.sx-unwritten-line', 'p.part-proposal'])
  }
  // The section that names another form's file shows its line alone.
  await expect(part(page, keys[2]).locator('> *')).toHaveCount(2)
  await expect(part(page, keys[2]).locator('.sx-unwritten-line')).toHaveText(LINE)
  expect(await layoutFaults(page)).toEqual([])
})
