import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Browser, BrowserContext, Locator, Page } from '@playwright/test'
import { events, leave, visitor } from './analytics-stand-in'
import { test, expect, expectPath, drawsCard, pressesMissed } from './fixtures'
import { fromOwnServer } from './own-server'

// The two places of a bird's page that lead to an issue form (src/app/bird-page-forms).
//
// A bird or a hummingbird the site has no part "The bird" for: after what the card says and before
// the fan art, under that part's heading, the sentence that there is no page about the bird yet and
// the link to the form that proposes one. A bird that has the part: one line after the part's sources, inside the part's
// element and no part of its markup, with the link to the form that corrects it.
//
// Which birds have the part changes with every batch of pages, so no test names a bird for having
// it or not: each takes the first bird of its kind by the files the build ships.
// No test follows a link to a form: every request that leaves the site is refused (fixtures.ts).

interface Card { id: number, name: string }
type Row = Record<string, unknown> & { id: number }
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
const ROWS: Row[] = [...data('master.json'), ...data('hummingbirds.json')].sort((a: Row, b: Row) => a.id - b.id)
const BONUS: Row[] = data('bonus.json')
// The birds whose page ends with the part about the bird itself, by their scientific names.
const SIDES: Record<string, unknown> = data('bird-side/index.json').birds
const PLATES: Record<string, unknown> = data('extra-assets.json').plates
// The birds whose page has a map of recorded sightings. Without the part such a page ends with the map
// alone, in the element a part would stand in, and asks for what a map is drawn with.
const SEEN: Record<string, unknown> = data('bird-sightings/index.json').birds
const hasMap = (card: Card) => String(ROWS.find(row => row.id === card.id)?.['Scientific name']) in SEEN
const nameOf = (row: Row) => String(row['Common name'])
const hasPart = (row: Row) => String(row['Scientific name']) in SIDES
const first = (fits: (row: Row) => boolean): Card | null => {
  const row = ROWS.find(fits)
  return row ? { id: row.id, name: nameOf(row) } : null
}
const bird = (row: Row) => row.CardType === 'Bird'
// A bird with the part, on the page of which the site has a plate, and one whose page has none.
const WITH_PART = first(row => bird(row) && hasPart(row) && row.id in PLATES)
const WITH_PART_ALONE = first(row => bird(row) && hasPart(row) && !(row.id in PLATES))
// Birds without the part: a name with an apostrophe on a page without a plate, a name with a letter
// outside the plain Latin ones on a page with a plate; and a hummingbird.
const APOSTROPHE = first(row => bird(row) && !hasPart(row) && nameOf(row).includes('\'') && !(row.id in PLATES))
const OTHER_LETTER = first(row => bird(row) && !hasPart(row) && /[^\x20-\x7e]/.test(nameOf(row)) && row.id in PLATES)
const HUMMINGBIRD = first(row => row.CardType === 'Hummingbird' && !hasPart(row))
const none = (what: string) => `the build has no ${what}`

const FORMS = 'https://github.com/navarog/wingsearch/issues/new'
const NONE = 'There is no page about this bird yet. Anyone can propose one.'
const PROPOSE = 'Propose a page for this bird'
const NOTE = 'You need a GitHub account. Write the facts in your own words and say where each is from.'
const ASK = 'Something wrong or missing here?'
const CORRECT = 'Correct or add to this page'
const OPENS = 'opens GitHub in a new tab'

// The address as the site writes it: every character but letters, digits and `-._~` as a percent escape.
const escaped = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
const address = (template: string, title: string, card: Card) =>
  `${FORMS}?template=${template}&title=${escaped(title + card.name)}&bird=${escaped(card.name)}&card=${card.id}`
const proposes = (card: Card) => address('bird-page.yml', 'Bird page: ', card)
const corrects = (card: Card) => address('bird-page-correction.yml', 'Bird page correction: ', card)

// ---- the page ----

const sheet = (page: Page) => page.locator('.card-page .sheet')
const block = (page: Page) => page.locator('.card-page .sheet app-propose-page')
const side = (page: Page) => page.locator('.card-page .sheet app-bird-side')
const line = (page: Page) => side(page).locator('> app-correct-page')

/** A visitor who has answered the cookie question, with whatever else they have stored. */
const returning = (context: BrowserContext, baseURL: string, more: Record<string, string> = {}) =>
  context.addCookies(Object.entries({ consent: 'denied', ...more }).map(([name, value]) => ({ name, value, url: baseURL })))

/** The card's page is open and shows what it holds; on a bird with the part, the part is there too. */
async function open(page: Page, card: Card, part = false) {
  await page.goto(`card/${card.id}`)
  await expectPath(page, `card/${card.id}`)
  // Before the page is drawn nothing in it waits for its links and it is not held back yet.
  await drawsCard(page, card.id)
  await expect(sheet(page).locator('.rail.links-pending')).toHaveCount(0)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  if (part) await expect(side(page).locator('#sources')).toBeAttached()
  if (card.id in PLATES) await expect(sheet(page).locator('app-page-plate figcaption .credit')).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
}

/** What a link says of itself: where it leads, taken apart, and how it opens. */
const linkOf = (link: Locator) => link.evaluate((a: HTMLAnchorElement) => {
  const url = new URL(a.href)
  return {
    href: a.getAttribute('href'), page: url.origin + url.pathname, names: [...url.searchParams.keys()],
    template: url.searchParams.get('template'), title: url.searchParams.get('title'), bird: url.searchParams.get('bird'),
    card: url.searchParams.get('card'), hash: url.hash, target: a.target, rel: a.rel.split(' ').sort().join(' '),
  }
})

/** Where the two places and what is around them stand, and whether anything scrolls sideways. */
const places = (page: Page) => page.evaluate(() => {
  const paper = document.querySelector('.card-page .sheet')
  const scroller = document.querySelector('.card-page')
  const box = (el: Element | null) => {
    if (!el) return null
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect()
    return { left, top, right, bottom, width, height }
  }
  // What the page has of the bird stands in its container "Bird", the sheet's last: inside that
  // container's edge and the room it keeps at its sides.
  const bird = paper.querySelector(':scope > .bird-box')
  const one = (selector: string) => box(bird.querySelector(selector))
  const pad = parseFloat(getComputedStyle(bird).paddingLeft) + parseFloat(getComputedStyle(bird).borderLeftWidth)
  const part = bird.querySelector(':scope > app-bird-side')
  // The head and the two containers, and then what the container "Bird" holds.
  const all = Array.from(paper.querySelectorAll(':scope > *, :scope > .bird-box > *'))
  return {
    page: [scroller.scrollWidth, scroller.clientWidth], window: [document.documentElement.scrollWidth, innerWidth],
    inside: { left: bird.getBoundingClientRect().left + pad, right: bird.getBoundingClientRect().right - pad },
    parts: all.map(el => el.localName.startsWith('app-') ? el.localName : el.classList[0]),
    fanArt: one(':scope > app-fan-art'), block: one(':scope > app-propose-page .propose'), blockLink: one(':scope > app-propose-page a'),
    // The last thing before the block that has a box of its own: the heading of the container the block stands in.
    above: box(Array.from(bird.children).filter(el => el.compareDocumentPosition(bird.querySelector(':scope > app-propose-page') ?? el)
      & Node.DOCUMENT_POSITION_FOLLOWING && el.getBoundingClientRect().height > 0).at(-1) ?? null),
    card: box(paper.querySelector(':scope > .card-box')),
    plate: one(':scope > app-page-plate'), main: one(':scope > app-bird-side > main.bird'), sources: one(':scope > app-bird-side #sources'),
    line: one(':scope > app-bird-side > app-correct-page'), lineLink: one(':scope > app-bird-side > app-correct-page a'),
    partEnds: part ? Array.from(part.children).filter(el => !el.matches('[popover]')).map(el => el.localName) : [],
    lastOfPart: part?.lastElementChild?.localName ?? null,
  }
})

// ---- a bird without the part ----

const WITHOUT: [string, Card | null][] = [
  ['a name with an apostrophe, no plate', APOSTROPHE],
  ['a letter outside the plain Latin ones, a plate', OTHER_LETTER],
  ['a hummingbird', HUMMINGBIRD],
]
for (const [what, card] of WITHOUT) {
  test(`a card without the part "The bird" (${what}) has the block before the fan art, with the link to the proposing form`,
    async ({ page, context, baseURL }) => {
      test.skip(!card, none(`card of this kind without the part: ${what}`))
      await returning(context, baseURL)
      await open(page, card)

      // The part's heading, the sentence, the link and the line under it, and nothing else.
      const said = block(page).locator('.propose > *')
      await expect(said).toHaveText(['The bird', NONE, PROPOSE, NOTE])
      await expect(block(page).getByRole('heading', { level: 2 })).toHaveText('The bird')
      await expect(block(page).locator('img, picture, svg:not(mat-icon svg)')).toHaveCount(0)
      const link = block(page).getByRole('link')
      await expect(link).toHaveCount(1)
      expect(await linkOf(link)).toEqual({
        href: proposes(card), page: FORMS, names: ['template', 'title', 'bird', 'card'],
        template: 'bird-page.yml', title: `Bird page: ${card.name}`, bird: card.name, card: String(card.id), hash: '',
        target: '_blank', rel: 'noopener noreferrer',
      })
      // A screen reader hears what the link does.
      await expect(link).toHaveAccessibleName(`${PROPOSE} (${OPENS})`)
      // Nothing of the other form, and nothing of a part the site does not have: where the bird has a
      // map of recorded sightings, the part's element is there for the map alone, under its own heading.
      await expect(page.locator('.card-page app-correct-page')).toHaveCount(0)
      await expect(side(page)).toHaveCount(hasMap(card) ? 1 : 0)
      await expect(side(page).locator('#sources, main.bird > :not(section.sx-seen)')).toHaveCount(0)

      const at = await places(page)
      // After what the card says, first in the container "Bird" under its heading, and before the fan art,
      // which the plate follows where the page has one, and then the map of the bird's recorded sightings
      // where it has one.
      const here = at.parts.indexOf('app-propose-page')
      expect(at.parts.slice(0, here)).toEqual(['app-card-page-head', 'box', 'box', 'box-title'])
      expect(at.parts.slice(here + 1)).toEqual(
        ['app-fan-art', ...(card.id in PLATES ? ['app-page-plate'] : []), ...(hasMap(card) ? ['app-bird-side'] : [])])
      expect(at.block.top, 'under the container of what the card says').toBeGreaterThanOrEqual(at.card.bottom - 0.5)
      expect(at.block.top).toBeGreaterThanOrEqual(at.above.bottom - 0.5)
      expect(at.fanArt.top).toBeGreaterThanOrEqual(at.block.bottom - 0.5)
      // On no part of the page, inside the sheet's margins, and the page does not scroll sideways.
      // The plate is beside the block and the fan art from 860px and under the fan art below that: never on the block.
      const clear = !at.plate || at.plate.top >= at.block.bottom - 0.5 || at.plate.bottom <= at.block.top + 0.5
        || at.plate.left >= at.block.right - 0.5 || at.plate.right <= at.block.left + 0.5
      expect(clear, 'the plate is clear of the block').toBe(true)
      expect(at.block.left).toBeGreaterThanOrEqual(at.inside.left - 0.5)
      expect(at.block.right).toBeLessThanOrEqual(at.inside.right + 0.5)
      expect(at.page[0], 'the page is no wider than its window').toBeLessThanOrEqual(at.page[1])
      expect(at.window[0], 'the window does not scroll sideways').toBeLessThanOrEqual(at.window[1])
      // Tall enough for a finger.
      expect(at.blockLink.height).toBeGreaterThanOrEqual(44)
    })
}

// ---- a bird with the part ----

for (const [what, card] of [['a plate', WITH_PART], ['no plate', WITH_PART_ALONE]] as [string, Card | null][]) {
  test(`a bird with the part "The bird" (${what}) has one line after the part's sources, with the link to the correcting form`,
    async ({ page, context, baseURL }) => {
      test.skip(!card, none(`bird with the part and ${what}`))
      await returning(context, baseURL)
      await open(page, card, true)

      await expect(line(page)).toHaveCount(1)
      await expect(line(page).locator('.correct-page > *')).toHaveText([ASK, CORRECT])
      await expect(line(page).locator('h1, h2, h3, h4, img, picture')).toHaveCount(0)
      // The line brings no id into the part's element: an id of the part stands once in a page.
      await expect(line(page).locator('svg, [id]')).toHaveCount(0)
      expect(await side(page).evaluate(part => {
        const all = Array.from(document.querySelectorAll('[id]')).map(element => element.id)
        const ofThePart = new Set(Array.from(part.querySelectorAll('[id]')).map(element => element.id))
        return [...new Set(all.filter((id, at) => all.indexOf(id) !== at))].filter(id => ofThePart.has(id))
      }), 'ids of the part that stand twice in the page').toEqual([])
      const link = line(page).getByRole('link')
      await expect(link).toHaveCount(1)
      expect(await linkOf(link)).toEqual({
        href: corrects(card), page: FORMS, names: ['template', 'title', 'bird', 'card'],
        template: 'bird-page-correction.yml', title: `Bird page correction: ${card.name}`, bird: card.name, card: String(card.id), hash: '',
        target: '_blank', rel: 'noopener noreferrer',
      })
      await expect(link).toHaveAccessibleName(`${CORRECT} (${OPENS})`)
      // A bird that has the part is not offered the form that proposes one.
      await expect(page.locator('.card-page app-propose-page')).toHaveCount(0)

      const at = await places(page)
      // The part is still the last of the sheet, and the line is the last thing in the part's element:
      // after the part's own markup, of which it is no part.
      expect(at.parts.at(-1)).toBe('app-bird-side')
      expect(at.partEnds).toEqual(['main', 'app-correct-page'])
      expect(at.lastOfPart).toBe('app-correct-page')
      await expect(side(page).locator('main app-correct-page')).toHaveCount(0)
      // Under the sources, which end the part.
      expect(at.line.top).toBeGreaterThanOrEqual(at.sources.bottom - 0.5)
      expect(at.line.top).toBeGreaterThanOrEqual(at.main.bottom - 0.5)
      // One quiet line: no taller than a question and a link that a finger can press, each on a line of its own.
      expect(at.line.height).toBeLessThanOrEqual(90)
      expect(at.lineLink.height).toBeGreaterThanOrEqual(44)
      expect(at.line.left).toBeGreaterThanOrEqual(at.inside.left - 0.5)
      expect(at.line.right).toBeLessThanOrEqual(at.inside.right + 0.5)
      expect(at.page[0], 'the page is no wider than its window').toBeLessThanOrEqual(at.page[1])
      expect(at.window[0], 'the window does not scroll sideways').toBeLessThanOrEqual(at.window[1])
    })
}

// ---- nothing arrives later, and nothing is asked for ----

interface Frame { held: boolean, block: number | null, part: boolean, line: boolean }

/** Runs in the page before anything of it does, and writes every frame of a card's page down as `window.formFrames`. */
const watchTheForms = () => {
  const frames: Frame[] = []
  Object.assign(window, { formFrames: frames })
  const look = () => {
    const page = document.querySelector('.card-page')
    if (page) {
      const section = page.querySelector<HTMLElement>('app-propose-page .propose')
      const part = page.querySelector('app-bird-side')
      frames.push({
        held: page.classList.contains('arriving'),
        // Where the block begins in the page, by the layout and not by how large the opening dialog is drawn.
        block: section ? section.offsetTop : null,
        part: !!part?.querySelector('main.bird'),
        line: !!part?.querySelector('app-correct-page'),
      })
    }
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}
const frames = (page: Page) => page.evaluate(() => (window as unknown as { formFrames: Frame[] }).formFrames)

test('the block is drawn with the page, stays where it is, and asks for nothing', async ({ page, context, baseURL }) => {
  test.skip(!OTHER_LETTER, none('bird without the part whose page has a plate'))
  await returning(context, baseURL)
  const asked: string[] = []
  page.on('request', request => asked.push(request.url()))
  await page.addInitScript(watchTheForms)
  await open(page, OTHER_LETTER)
  // The plate's credit has arrived by now; a second and more, for anything else that could still come.
  await page.waitForTimeout(1200)

  const seen = await frames(page)
  // A page is put into the document a frame before it is drawn for the first time: its parts are not
  // made yet, and nothing of it is seen. From the first frame that holds it back on, every frame counts.
  const drawn = seen.findIndex(frame => frame.held)
  expect(drawn, 'the page was held back before it was shown').toBeGreaterThanOrEqual(0)
  const without = seen.slice(drawn).filter(frame => frame.block === null)
  expect(without.length, 'frames of the page, held back or shown, without the block').toBe(0)
  const shown = seen.slice(drawn).filter(frame => !frame.held)
  expect(shown.length).toBeGreaterThan(10)
  // The block is at one place in every frame that shows the page.
  expect([...new Set(shown.map(frame => frame.block))].length, 'the places the block was drawn at').toBe(1)
  // The block is known from the list in the bundle: no file of the part about the bird, and nothing of a form.
  // A bird with a map of recorded sightings asks for what its map is drawn with, the part's style sheet
  // and the lands of the world, and still for no bird's file of the part.
  const forThePart = hasMap(OTHER_LETTER)
    ? /data\/bird-side\/|bird-page|issues|github/ : /bird-side|part\.css|map-base|bird-page|issues|github/
  expect(asked.filter(url => forThePart.test(url))).toEqual([])
})

test('the line comes with the part: no frame has one without the other', async ({ page, context, baseURL }) => {
  test.skip(!WITH_PART, none('bird with the part and a plate'))
  await returning(context, baseURL)
  await page.addInitScript(watchTheForms)
  await open(page, WITH_PART, true)
  await page.waitForTimeout(600)

  const seen = await frames(page)
  expect(seen.some(frame => frame.part && frame.line)).toBe(true)
  expect(seen.filter(frame => frame.part !== frame.line).length, 'frames with the part and no line, or the line and no part').toBe(0)
  expect(seen.filter(frame => frame.block !== null).length, 'frames with the block of a bird that has no part').toBe(0)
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
/** What an element says of its language: `en ltr` for English inside another language, nothing for the site's own. */
const says = (locator: Locator) => locator.evaluate(element =>
  [element.getAttribute('lang'), element.getAttribute('dir')].filter(Boolean).join(' '))

async function openInGerman(page: Page, card: Card, part = false) {
  await page.goto(`card/${card.id}`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await drawsCard(page, card.id)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  if (part) await expect(side(page).locator('#sources')).toBeAttached()
}

test('in another language the words are English, and say so, until the language has them; the addresses are the same', async ({
  page, context, baseURL,
}) => {
  test.skip(!APOSTROPHE || !WITH_PART, none('bird of each kind'))
  // No language has these rows today. They are emptied by name all the same, and two are given a
  // text, so that the test is the same on the day a translator fills one.
  await germanWith(context, {
    'The bird': null, [NONE]: 'Über diesen Vogel gibt es noch keine Seite.', [PROPOSE]: null, [NOTE]: null, [OPENS]: null,
    [ASK]: null, [CORRECT]: 'Diese Seite berichtigen oder ergänzen',
  })
  await returning(context, baseURL, { language: 'de' })

  await openInGerman(page, APOSTROPHE)
  const said = block(page).locator('.propose > *')
  await expect(said).toHaveText(['The bird', 'Über diesen Vogel gibt es noch keine Seite.', PROPOSE, NOTE])
  // The rows the language lacks are English and say so; the one it has says nothing.
  await expect.poll(() => says(block(page).locator('h2'))).toBe('en ltr')
  await expect.poll(() => says(block(page).locator('.propose-none'))).toBe('')
  await expect.poll(() => says(block(page).getByRole('link'))).toBe('en ltr')
  await expect.poll(() => says(block(page).locator('.propose-note'))).toBe('en ltr')
  // The address names the card as the English card prints it, and nothing of the visitor's language.
  await expect(block(page).getByRole('link')).toHaveAttribute('href', proposes(APOSTROPHE))
  expect(proposes(APOSTROPHE)).not.toMatch(/lang|=de\b/)

  await openInGerman(page, WITH_PART, true)
  // The part says that it is English, so the text the language lacks says nothing more, and the one
  // it has says German, as a word of the site's inside the part does.
  await expect(side(page)).toHaveAttribute('lang', 'en')
  await expect(line(page).locator('.correct-page > *')).toHaveText([ASK, 'Diese Seite berichtigen oder ergänzen'])
  await expect.poll(() => says(line(page).getByRole('link'))).toBe('de')
  expect(await says(line(page).locator('.correct-ask'))).toBe('')
  expect(await says(line(page))).toBe('')
  await expect(line(page).getByRole('link')).toHaveAttribute('href', corrects(WITH_PART))
  await expect(line(page).getByRole('link')).toHaveAccessibleName(`Diese Seite berichtigen oder ergänzen (${OPENS})`)
})

// Every other language of the site, as the build has it: a test a language, made from the site's list
// of languages when this file is read, so that a language more is a test more and no test gets longer.
// It was one test that loaded the page once for every language inside the one limit a test has, and in
// the workflow it ran out of that limit in its last language.
const OTHER_LANGUAGES: string[] = (JSON.parse(readFileSync(join(__dirname, '..', 'i18n', 'languages.json'), 'utf8')) as { code: string }[])
  .map(language => language.code).filter(code => code !== 'en')

test('the site has more than five languages beside English, each with a test of the block\'s words', () => {
  expect(OTHER_LANGUAGES.length).toBeGreaterThan(5)
})

for (const code of OTHER_LANGUAGES) {
  test(`in another language of the site, as the build has it, the words are English and say so (${code})`, async ({
    page, context, baseURL,
  }) => {
    test.skip(!HUMMINGBIRD, none('hummingbird without the part'))
    const other: Record<string, { Translated: string | null }> = data(`i18n/${code}.json`).other
    await returning(context, baseURL, { language: code })
    await page.goto(`card/${HUMMINGBIRD.id}`)
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await drawsCard(page, HUMMINGBIRD.id)
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    // Each text in the language's words where its file has them, and in English, saying so, where it has not.
    for (const [selector, text] of [['h2', 'The bird'], ['.propose-none', NONE], ['a', PROPOSE], ['.propose-note', NOTE]]) {
      const translated = other[text]?.Translated
      await expect(block(page).locator(selector), `${code}: ${text}`).toHaveText(translated || text)
      await expect.poll(() => says(block(page).locator(selector)), `${code}: ${text}`).toBe(translated ? '' : 'en ltr')
    }
    await expect(block(page).getByRole('link'), code).toHaveAttribute('href', proposes(HUMMINGBIRD))
    const at = await places(page)
    expect(at.page[0], `${code}: the page is no wider than its window`).toBeLessThanOrEqual(at.page[1])
  })
}

// ---- the keyboard ----

/** Keeps a press of a link from leaving the site, and counts the presses that reached it. */
const keepHere = (page: Page, selector: string) => page.evaluate(selector => {
  Object.assign(window, { formPresses: 0 })
  addEventListener('click', event => {
    if (!(event.target as Element).closest(selector)) return
    event.preventDefault()
    ;(window as unknown as { formPresses: number }).formPresses++
  }, true)
}, selector)
const presses = (page: Page) => page.evaluate(() => (window as unknown as { formPresses: number }).formPresses)

test('the keyboard reaches each link after what stands before it, and Enter presses it', async ({ page, context, baseURL }) => {
  test.skip(!APOSTROPHE || !WITH_PART, none('bird of each kind'))
  await returning(context, baseURL)

  // A bird without the part: the link that proposes a page is the stop before the first of the fan art.
  await open(page, APOSTROPHE)
  await keepHere(page, 'app-propose-page a')
  const propose = block(page).getByRole('link')
  const next = page.locator('.card-page app-fan-art a[href]').first()
  await next.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(propose).toBeFocused()
  await expect(propose).toHaveAccessibleName(`${PROPOSE} (${OPENS})`)
  // The keyboard's place shows on it, as on the link under it.
  expect(await propose.evaluate(link => link.matches(':focus-visible') && getComputedStyle(link).textDecorationLine)).toBe('underline')
  await page.keyboard.press('Enter')
  expect(await presses(page)).toBe(1)
  // The block has one stop: Tab goes on to the fan art.
  await page.keyboard.press('Tab')
  await expect(next).toBeFocused()

  // A bird with the part: the line's link is the last stop of the part, after the last link of the sources.
  await open(page, WITH_PART, true)
  await keepHere(page, 'app-correct-page a')
  const correct = line(page).getByRole('link')
  const before = side(page).locator('main a[href], main button').last()
  await before.focus()
  await page.keyboard.press('Tab')
  await expect(correct).toBeFocused()
  await expect(correct).toHaveAccessibleName(`${CORRECT} (${OPENS})`)
  expect(await correct.evaluate(link => link.matches(':focus-visible') && getComputedStyle(link).textDecorationLine)).toBe('underline')
  await page.keyboard.press('Enter')
  expect(await presses(page)).toBe(1)
  // No press opened a tab, and the page is where it was.
  expect(context.pages()).toHaveLength(1)
  await expectPath(page, `card/${WITH_PART.id}`)
})

// ---- a first visit ----

// With the cookie question unanswered. The question stands in the list, behind the page of a card,
// and each link is a control like any other: it has to take a press at its middle and just inside
// both ends, also at the foot of the screen.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit at ${width}x${height} each link takes its own presses`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width === 390), 'this size is the other project\'s')
    test.skip(!APOSTROPHE || !OTHER_LETTER || !WITH_PART, none('bird of each kind'))
    await page.setViewportSize({ width, height })

    for (const card of [APOSTROPHE, OTHER_LETTER]) {
      await open(page, card)
      // The question is unanswered: it stands in the list, which a screen reader is not shown while a page is open.
      await expect(page.getByRole('button', { name: 'Accept', includeHidden: true })).toHaveCount(1)
      const { tried, missed } = await pressesMissed(page, '.card-page app-propose-page a')
      expect(missed, card.name).toEqual([])
      expect(tried).toBe(3)
    }

    await open(page, WITH_PART, true)
    await expect(page.getByRole('button', { name: 'Accept', includeHidden: true })).toHaveCount(1)
    const { tried, missed } = await pressesMissed(page, '.card-page app-correct-page a')
    expect(missed).toEqual([])
    expect(tried).toBe(3)
    // Nothing is written for it: the question is still unanswered, and nothing is kept in the browser.
    expect(await page.evaluate(() => document.cookie)).not.toContain('consent')
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => /form|page|propos|correct/i.test(key)))).toEqual([])
  })
}

// ---- nothing is counted ----

// The links leave the site, and the site counts nothing for them: no event when one is pressed, and
// nothing new in what a page view says. Pressed here with the press kept from going anywhere.
test('pressing the two links tells Analytics nothing', async ({ browser, baseURL }) => {
  test.skip(!APOSTROPHE || !WITH_PART, none('bird of each kind'))
  const told = await visitor(browser, baseURL, 'granted')
  const { page } = told

  await open(page, APOSTROPHE)
  await expect.poll(() => events(told)).toEqual(['page_view'])
  await keepHere(page, 'app-propose-page a')
  await block(page).getByRole('link').click()
  expect(await presses(page)).toBe(1)

  await open(page, WITH_PART, true)
  await expect.poll(() => events(told)).toEqual(['page_view', 'page_view'])
  await keepHere(page, 'app-correct-page a')
  await line(page).getByRole('link').click()
  expect(await presses(page)).toBe(1)

  // An event the site sends is with the stand-in in the same task as the press. This waits all the same.
  await page.waitForTimeout(500)
  expect(events(told), 'what Analytics was told of').toEqual(['page_view', 'page_view'])
  expect(told.hits.map(hit => [...hit.keys()].filter(key => key.startsWith('ep')).join()), 'parameters of the page views').toEqual(['', ''])
  // Nothing of a form is in what was sent.
  expect(told.attempts.filter(url => /github|issues|bird-page|Bird%20page/i.test(url))).toEqual([])
  expect(page.context().pages()).toHaveLength(1)
  await leave(told)
})

// ---- the page a card's address is served with ----

async function withoutScripts(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  const plain = await context.newPage()
  return { context, plain, summary: plain.locator('.card-summary') }
}

test('a browser that runs no script is told the same by the address of a card without the part, and nothing by any other', async ({
  browser, baseURL,
}) => {
  test.skip(!APOSTROPHE || !HUMMINGBIRD || !WITH_PART, none('card of each kind'))
  const { context, plain, summary } = await withoutScripts(browser, baseURL)

  for (const card of [APOSTROPHE, HUMMINGBIRD]) {
    expect((await plain.goto(`card/${card.id}`)).status()).toBe(200)
    const text = (await summary.innerText()).replace(/\s+/g, ' ')
    // The sentence, the link and the line under it, before the fan art.
    expect(text, card.name).toContain(`${NONE} ${PROPOSE} (${OPENS}) ${NOTE} Fan art`)
    const link = summary.getByRole('link', { name: PROPOSE })
    await expect(link).toHaveCount(1)
    await expect(link).toHaveAttribute('href', proposes(card))
    await expect(link).toHaveAttribute('target', '_blank')
    expect((await link.getAttribute('rel')).split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
    // No wider than the window it is read in.
    expect(await plain.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }

  // A bird that has the part: the page served for it holds nothing of the part, so nothing is to be proposed or corrected.
  expect((await plain.goto(`card/${WITH_PART.id}`)).status()).toBe(200)
  await expect(summary.getByRole('heading', { level: 1 })).toHaveText(WITH_PART.name)
  await expect(summary.locator('a[href*="bird-page"]')).toHaveCount(0)
  expect(await summary.innerText()).not.toContain('no page about this bird')
  // And a bonus card has no such page at all.
  expect((await plain.goto(`card/${BONUS[0].id}`)).status()).toBe(200)
  await expect(summary.getByRole('heading', { level: 1 })).toHaveText(String(BONUS[0]['Bonus card']))
  await expect(summary.locator('a[href*="issues/new"]')).toHaveCount(0)
  await context.close()
})

test('a bonus card\'s dialog has neither the block nor the line', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await page.goto(`card/${BONUS[0].id}`)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('app-bonus-card-detail, .card-detail-panel app-bonus-card').first()).toBeVisible()
  await expect(page.locator('app-propose-page, app-correct-page')).toHaveCount(0)
  await expect(page.locator('a[href*="bird-page"]')).toHaveCount(0)
})
