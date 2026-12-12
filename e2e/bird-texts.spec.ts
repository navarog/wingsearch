import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { visitor, leave, events, heard } from './analytics-stand-in'
import { FORM_ADDRESS, form, noTabs, tabs, takesPress } from './correction-form'
import {
  ALPHABETS, ANY_TEXTS_FILE, IN_PLACE_OF, LETTERS, MadeUp, READY_ALPHABETS, TEXTS_FILE, madeUp, markedTexts, reads,
} from './made-up-bird-texts'
import { goOnTo } from './open-page'
import { layoutFaults } from './part-layout'

// The part "The bird" of a card's page in a language that has its texts.
//
// A part is English. A language can have translations of a part's texts (a pages memory,
// i18n/tm/<code>.pages.jsonl, built into a file a bird), and the site then shows each text that has
// one in the place of its English text, with one small mark at the part's head whose box says that
// a machine translated them. No language of the site has such texts, so the language of these tests
// is made up (made-up-bird-texts.ts): its texts are written when a test runs, the repository's own
// builders make its files, and the tests answer German's files with them. Three birds have texts in
// it, the three that stand for the others in bird-side.spec.ts: a long page, a page with a plate and
// a short one. On the first two the citations have no line, so those parts show both languages; the
// third has a line for every text.
//
// What is held: every text the bird's file has is shown in its place and says its language, and
// every other text is as the part was passed; one request for a bird's texts, and none for a bird
// the language has no texts of or in English; the mark, its box, the keyboard and the way out; the
// English texts in place and back, with nothing asked for; a file that comes late, and one that does
// not come; nothing past its box at the widths where the part's layout changes; a first visit; that
// Analytics hears nothing; which face draws the letters of each alphabet; and, on every bird that has
// the part, that the site finds the texts the builder finds, each written the same way.
//
// No test is a test a language: the languages are a list, and a language more adds no test here.

const ROOT = join(__dirname, '..')
const repo = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const CARDS: { id: number, 'Common name': string, 'Scientific name': string }[] = ['master.json', 'hummingbirds.json']
  .flatMap(file => JSON.parse(repo(`src/assets/data/${file}`)))
const BIRDS = Object.entries(JSON.parse(repo('src/assets/data/bird-side/index.json')).birds as Record<string, string>).map(([bird, slug]) => {
  const card = CARDS.find(c => c['Scientific name'] === bird)
  return { bird, slug, id: card.id, name: card['Common name'] }
})
const the = (slug: string) => BIRDS.find(bird => bird.slug === slug)
const THREE = [the('trumpeter-swan'), the('red-junglefowl'), the('sri-lanka-frogmouth')]
/** A bird that has the part, and no texts in the made-up language. */
const WITHOUT = BIRDS.find(bird => !THREE.includes(bird))

// The made-up language, made when a test first asks for it: the builders read every bird's page.
let made: MadeUp
const MADE = () => made ??= madeUp(THREE.map(bird => bird.slug), text => text.kind === 'page.source' && text.bird !== THREE[2].slug)
type TextsFile = { bird: string, rest: number, texts: Record<string, Record<string, { t: string, m?: true, c?: string }>> }
const fileOf = (slug: string): TextsFile => JSON.parse(MADE().files.get(slug))

const SENTENCES = {
  machine: 'A machine translated these texts about the bird. They may be wrong. Names, quoted words and figures are the sources\' own.',
  rest: 'Texts not yet translated are shown in English.',
  checked: 'The English texts were checked against their sources; the translation was checked against the English only, by machines.',
}

const side = (page: Page) => page.locator('app-bird-side')
/**
 * The part as the page holds it, without the line the site puts after it: that line is the site's and no
 * text of the part, and it says its own language once the language has its words.
 */
const partAsDrawn = (page: Page) => side(page).evaluate(part => {
  const copy = part.cloneNode(true) as Element
  copy.querySelectorAll(':scope > app-correct-page').forEach(line => line.remove())
  return copy.innerHTML
})
const note = (page: Page) => side(page).locator('app-bird-texts-note')
const mark = (page: Page) => note(page).locator('.texts-mark')
const box = (page: Page) => note(page).locator('.texts-box')
const swap = (page: Page) => note(page).locator('.texts-swap')
const suggest = (page: Page) => note(page).locator('app-correction button')
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

/** A visitor who has answered the cookie question with No. */
async function answered(context: BrowserContext, baseURL: string) {
  const { hostname } = new URL(baseURL)
  await context.addCookies([{ name: 'consent', value: 'denied', domain: hostname, path: '/wingsearch' }])
}

/** A bird's page with its part drawn, and shown: in the made-up language when `translated`, with the mark there. */
async function open(page: Page, id: number, translated = true, address = `card/${id}`) {
  await page.goto(address)
  await expect(side(page).locator('#sources')).toBeAttached()
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  if (translated) await expect(mark(page)).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
}

/**
 * The page of a card inside the page that is open, as a link in a page leads to it (open-page.ts), with
 * its part drawn. A hummingbird's page takes the place of a bird's, and the other way round: the helper
 * waits until one page is open and it is this card's.
 */
async function goOn(page: Page, id: number) {
  await goOnTo(page, id)
  await expect(side(page).locator('#sources')).toBeAttached()
}

type Text = { mark: string, markup: string, lang: string | null, dir: string | null }
/**
 * Every marked text of the part, in the part's order: its mark, what its element holds, written the one
 * way a line of a pages memory has it (scripts/i18n/pages.mjs), and what the element says of its language.
 *
 * A bird that has a map of recorded sightings shows it in one frame with its range map, in the part's Range
 * section. The view of sightings is no text of the part: it is a piece of its own, from a file of its own, and its
 * marked words are the site's fixed words, which no builder of a bird's texts reads. So it is left out here. The
 * range view is the part's own, and is read whichever view is on.
 */
const texts = (page: Page): Promise<Text[]> => side(page).evaluate(part => {
  const MARKS = ['fact', 'label', 'source', 'credit', 'whose', 'conv', 'numlabel', 'area', 'frame', 'mapnote', 'looked', 'wd', 'wikidata', 'passage', 'licence', 'card']
  const INLINE = ['b', 'i', 'small']
  const text = (written: string) => written.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const markup = (element: Element): string => Array.from(element.childNodes).map(node => {
    if (node.nodeType === Node.TEXT_NODE) return text(node.textContent)
    if (node.nodeType !== Node.ELEMENT_NODE) return ''
    const inner = node as Element
    return `<${inner.localName}${Array.from(inner.attributes).map(a => ` ${a.name}="${text(a.value).replace(/"/g, '&quot;')}"`).join('')}>${markup(inner)}</${inner.localName}>`
  }).join('')
  const marksOf = (element: Element) => Array.from(element.attributes).map(a => a.name).filter(name => name.startsWith('data-') && MARKS.includes(name.slice(5)))
  const apart = 'app-bird-texts-note, .map-frame .mf-seen'
  return Array.from(part.querySelectorAll('*')).filter(element => !element.closest(apart) && element.localName !== 'svg').flatMap(element => {
    const marks = marksOf(element)
    if (marks.length !== 1 || Array.from(element.querySelectorAll('*')).some(inner => !INLINE.includes(inner.localName) || marksOf(inner).length)) return []
    return [{ mark: marks[0].slice(5), markup: markup(element), lang: element.getAttribute('lang'), dir: element.getAttribute('dir') }]
  })
})

/** Where every element of the page's sheet stands, but the note: to see that nothing has moved. */
const places = (page: Page, within = '.card-page .sheet') => page.evaluate(within => Array.from(document.querySelectorAll(`${within} *`))
  .filter(element => !element.closest('app-bird-texts-note') && element.getClientRects().length)
  .map(element => {
    const at = element.getBoundingClientRect()
    return `${element.localName}.${element.getAttribute('class') ?? ''} ${[at.left, at.top + document.querySelector('.card-page').scrollTop, at.width, at.height].map(n => Math.round(n * 2) / 2).join(' ')}`
  }), within)

/**
 * What of the page is neither the part nor holds it: the head, the container "Card", and in the
 * container "Bird" what stands before the part. (The container itself grows with the part.)
 */
const ABOVE_THE_PART = '.card-page .sheet :not(app-bird-side, app-bird-side *, :has(app-bird-side))'

// ---- the texts ----

for (const { slug, id, name } of THREE) {
  test(`the part shows every text the language has, in its place and in the language it says, and every other text as it was passed (${name})`, async ({
    page, context, baseURL, guard,
  }) => {
    const file = fileOf(slug)
    await answered(context, baseURL)
    await reads(context, baseURL, MADE())
    await open(page, id)
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(IN_PLACE_OF)
    // The part goes on saying that it is English: every text of it that is shown in the language says so itself.
    await expect(side(page)).toHaveAttribute('lang', 'en')
    const shown = await texts(page)
    // Quoted words are the source's own: while the language's texts are shown, no statement that the page
    // sets between quotation marks says the language.
    const quoted = await side(page).evaluate(part => {
      const beside = (node: Node | null) => node?.nodeType === Node.TEXT_NODE ? node.textContent : ''
      return Array.from(part.querySelectorAll('[data-fact]'))
        .filter(element => /“[^”]*$/.test(beside(element.previousSibling)) || /^[^“]*”/.test(beside(element.nextSibling)))
        .map(element => ({ words: element.textContent, lang: element.getAttribute('lang') }))
    })
    expect(quoted.length, 'statements between quotation marks').toBeGreaterThan(0)
    expect(quoted.filter(text => text.lang), 'statements between quotation marks that are shown in the language').toEqual([])

    // The English texts, in place: what each text was before a translation stood there.
    await mark(page).click()
    await swap(page).click()
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
    const english = await texts(page)
    expect(english.filter(text => text.lang || text.dir), 'texts that say a language while the English texts are shown').toEqual([])
    expect(shown.length).toBe(english.length)

    const wrong: string[] = []
    const found = new Set<string>()
    let translated = 0
    english.forEach((text, k) => {
      const has = file.texts[text.mark]?.[text.markup]
      const here = shown[k]
      if (has) {
        translated++
        found.add(`${text.mark}\u0000${text.markup}`)
        if (here.markup !== has.t) wrong.push(`${text.mark} “${text.markup}” is shown as “${here.markup}” and its translation is “${has.t}”`)
        if (here.lang !== IN_PLACE_OF || here.dir !== 'ltr') wrong.push(`${text.mark} “${here.markup}” says ${here.lang} ${here.dir}`)
      } else {
        if (here.markup !== text.markup) wrong.push(`${text.mark} “${text.markup}” has no translation and is shown as “${here.markup}”`)
        if (here.lang || here.dir) wrong.push(`${text.mark} “${here.markup}” has no translation and says ${here.lang} ${here.dir}`)
      }
    })
    expect(wrong).toEqual([])
    // Every text of the bird's file stands on the page, and the page is mostly in the language.
    const built = Object.entries(file.texts).flatMap(([kind, of]) => Object.keys(of).map(en => `${kind}\u0000${en}`))
    expect(built.filter(key => !found.has(key)), 'texts of the bird’s file that the page shows nowhere').toEqual([])
    expect(translated).toBeGreaterThan(80)
    // A place of the map is a line by people, from the map's own data set: shown like any other, and no machine's.
    for (const place of Object.values(file.texts.area ?? {})) expect(place).toEqual({ t: place.t, c: 'Natural Earth' })
    // The source's own words are as they were written: no passage and no licence's name says the language.
    expect(shown.filter(text => ['passage', 'licence', 'card'].includes(text.mark) && text.lang)).toEqual([])
    expect(shown.some(text => text.mark === 'passage')).toBe(true)

    // The box says what the part shows: that texts are left in English only where some are.
    const says = await box(page).locator('.texts-says p').allTextContents()
    expect(says).toEqual(file.rest ? [SENTENCES.machine, SENTENCES.rest, SENTENCES.checked] : [SENTENCES.machine, SENTENCES.checked])
    expect(file.rest > 0, 'the third bird has a line for every text').toBe(slug !== THREE[2].slug)

    // And back: the translations again, each where it stood.
    await swap(page).click()
    await expect(swap(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await texts(page)).toEqual(shown)

    // One request for the bird's texts, whatever was shown and hidden.
    expect(guard.requests.filter(url => ANY_TEXTS_FILE.test(url)).map(url => url.match(TEXTS_FILE)?.[1])).toEqual([slug])
    expect(await layoutFaults(page)).toEqual([])
  })
}

// ---- the two readers, on every bird ----
//
// A translation is found by the English text it was made from. The builder reads that text in a part's
// markup and the site in the part's elements, so the two have to find the same texts and write each the
// same way: where they do not, a text stays English and nothing says so. The examples the two share are
// one made-up piece of markup. Here every bird's part is read. The builder says which marked texts its
// reader finds on the page (`pages.mjs --marked`); the made-up language has a line for every one of them
// that can have a line; and the page has to show each of those in the language, and every other marked
// text as the part has it. The readers read a part the same on every screen, so these run on the desktop
// alone, some birds a test: the first bird's page is loaded, and the others follow inside the open page,
// as a link in a page leads to them. A test ends with its first bird once more, reached that way, so
// every run reads some birds on both roads and holds the two to the same texts.
const BIRDS_A_TEST = 14
for (let from = 0; from < BIRDS.length; from += BIRDS_A_TEST) {
  const some = BIRDS.slice(from, from + BIRDS_A_TEST)
  test(`the site finds on a bird’s page the texts the builder finds there, each written the same way (birds ${from + 1} to ${from + some.length} of the list)`, async ({
    page, context, baseURL, isMobile,
  }) => {
    test.skip(isMobile, 'the two readers read a part the same on every screen')
    // The builders' runs and the first bird's load took about 7 s and a bird inside the open page under a second:
    // 16 to 20 s a test of fourteen birds, and 28 to 33 s a test of twenty-eight (four workers, a machine at
    // a load of 80 to 90, 11 Dec 2026). So fourteen: a test stays well under half of its limit.
    test.setTimeout(30_000 + some.length * 2_000)
    const slugs = some.map(bird => bird.slug)
    const built = madeUp(slugs)
    const marked = markedTexts(slugs)
    await answered(context, baseURL)
    await reads(context, baseURL, built)
    const written = (text: Text) => `${text.mark} “${text.markup}”${text.lang ? ` in ${text.lang} ${text.dir}` : ''}`
    let translated = 0
    // What the page of a bird has to show: every marked text the builder read there, in the language where a line can be written for it.
    const expectedOn = ({ slug, name }: typeof some[number]) => {
      const file: TextsFile = JSON.parse(built.files.get(slug))
      return marked.get(slug).map(({ mark, en, line }): Text => {
        const has = line ? file.texts[mark]?.[en] : undefined
        expect(!!has, `${name}: a line ${line ? 'can' : 'cannot'} be written for ${mark} “${en}”`).toBe(line)
        return has ? { mark, markup: has.t, lang: IN_PLACE_OF, dir: 'ltr' } : { mark, markup: en, lang: null, dir: null }
      })
    }
    // What the page shows against what the builder read, as two heaps of texts: the boxes stand elsewhere in a
    // drawn page. Asked until the two are alike, because the part of the bird before stands there for a moment.
    const alike = async (bird: typeof some[number], expected: Text[]) => {
      const unlike = async () => {
        const left = new Map<string, number>()
        for (const text of expected) left.set(written(text), (left.get(written(text)) ?? 0) + 1)
        const wrong: string[] = []
        for (const text of await texts(page).catch((): Text[] => [])) {
          if (left.get(written(text))) left.set(written(text), left.get(written(text)) - 1)
          else wrong.push(`the page shows ${written(text)}, which the builder did not read so`)
        }
        for (const [text, times] of left) if (times) wrong.push(`the builder read ${text}${times > 1 ? `, ${times} times` : ''}, which the page does not show so`)
        return wrong.slice(0, 8)
      }
      await expect.poll(unlike, { timeout: 10_000, message: `${bird.name}: texts that the two readers do not read alike` }).toEqual([])
    }
    for (const bird of some) {
      const expected = expectedOn(bird)
      translated += expected.filter(text => text.lang).length
      if (bird === some[0]) await open(page, bird.id)
      else await goOn(page, bird.id)
      await alike(bird, expected)
    }
    // The first bird once more, now inside the open page: what was read on its loaded page is read on that road too.
    if (some.length > 1) {
      await goOn(page, some[0].id)
      await alike(some[0], expectedOn(some[0]))
    }
    // Most of what a part says in words can have a line: the look above is of texts in the language.
    expect(translated).toBeGreaterThan(80 * some.length)
  })
}

test('a bird the language has no texts of, and the English site, ask for nothing of the texts and show the part as it was passed', async ({
  page, context, baseURL, guard,
}) => {
  await answered(context, baseURL)
  // English first: the part as every visitor has it today.
  await open(page, WITHOUT.id, false)
  const passed = await partAsDrawn(page)
  await open(page, THREE[0].id, false)
  const swan = await partAsDrawn(page)

  await reads(context, baseURL, MADE())
  await open(page, WITHOUT.id, false)
  expect(await page.evaluate(() => document.documentElement.lang)).toBe(IN_PLACE_OF)
  await page.waitForLoadState('networkidle')
  expect(await partAsDrawn(page), 'the part of a bird without texts, in the language').toBe(passed)
  await expect(note(page)).toHaveCount(0)
  expect(guard.requests.filter(url => ANY_TEXTS_FILE.test(url))).toEqual([])

  // The same visitor on the English site: the part of a bird the language has texts of is the English part.
  await context.clearCookies({ name: 'language' })
  await open(page, THREE[0].id, false)
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')
  expect(await partAsDrawn(page)).toBe(swan)
  expect(guard.requests.filter(url => ANY_TEXTS_FILE.test(url))).toEqual([])
})

// ---- the mark ----

test('the mark at the part’s head: one, the site’s own, with a box under it that the keyboard opens, uses and closes before the page', async ({
  page, context, baseURL,
}) => {
  const { id, name } = THREE[0]
  await answered(context, baseURL)
  await reads(context, baseURL, MADE())
  await noTabs(page)
  await open(page, id)

  // One mark, before the part's first line and at that line's end, where nothing else of the part stands.
  await expect(side(page).locator('main.bird > :first-child')).toHaveJSProperty('localName', 'app-bird-texts-note')
  await expect(mark(page)).toHaveAttribute('aria-label', 'About this translation')
  await expect(mark(page)).toHaveAttribute('aria-expanded', 'false')
  // The made-up language has no word for the note: its name is English, and says so; the note says the site's language.
  expect(await mark(page).evaluate(el => [el.getAttribute('lang'), el.closest('app-bird-texts-note').getAttribute('lang')])).toEqual(['en', IN_PLACE_OF])
  // It is the site's icon, a glyph of the icon font, and not the letter a part writes for its small "i".
  expect(await mark(page).locator('mat-icon').evaluate(icon => [icon.textContent, getComputedStyle(icon).fontFamily])).toEqual(['info_outline', '"Material Icons"'])
  const [at, first] = [await mark(page).boundingBox(), await side(page).locator('main.bird > p.kicker').boundingBox()]
  expect(at.y + at.height / 2, 'the mark stands on the part’s first line').toBeGreaterThan(first.y)
  expect(at.y + at.height / 2).toBeLessThan(first.y + first.height)
  expect(Math.abs(at.x + at.width - (first.x + first.width)), 'at that line’s end').toBeLessThan(1)

  // With the mark, every text of the part stands where it stands without it.
  const withMark = await places(page, 'app-bird-side')
  await page.evaluate(() => {
    const away = document.head.appendChild(document.createElement('style'))
    away.setAttribute('data-test', '')
    away.textContent = 'app-bird-texts-note { display: none !important }'
  })
  expect(await places(page, 'app-bird-side')).toEqual(withMark)
  await page.evaluate(() => document.querySelector('style[data-test]').remove())

  // The keyboard: the focus shows the box, Enter keeps it, Tab goes into it.
  await mark(page).focus()
  await expect(box(page)).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(box(page)).toBeVisible()
  await expect(mark(page)).toHaveAttribute('aria-expanded', 'true')
  const [under, window] = [await box(page).boundingBox(), page.viewportSize()]
  const marked = await mark(page).boundingBox()
  expect(under.y, 'the box stands under its mark').toBeGreaterThanOrEqual(marked.y + marked.height - 1)
  expect(under.x >= 0 && under.x + under.width <= window.width && under.y + under.height <= window.height, 'the box is inside the window').toBe(true)
  await expect(box(page).locator('.texts-title')).toHaveText('About this translation')

  await page.keyboard.press('Tab')
  await expect(swap(page)).toBeFocused()
  await expect(swap(page)).toHaveText('Show the English text')
  await page.keyboard.press('Enter')
  await expect(swap(page)).toHaveText('Hide the English text')
  await expect(side(page).locator(`[lang="${IN_PLACE_OF}"]:not(app-bird-texts-note)`)).toHaveCount(0)
  await expect(box(page)).toBeVisible()
  await expect(swap(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(side(page).locator(`#lead h2[lang="${IN_PLACE_OF}"]`)).toHaveCount(1)

  // The button to the form: a button and no link, which hands over the language, the card and the part's name.
  await page.keyboard.press('Tab')
  await expect(suggest(page)).toBeFocused()
  await expect(suggest(page)).toHaveText('Suggest a better translation')
  await page.keyboard.press('Enter')
  const opened = await tabs(page)
  expect(opened.length).toBe(1)
  expect(form(opened[0][0])).toEqual({ at: FORM_ADDRESS, template: 'translation.yml', title: `[${IN_PLACE_OF}] ${name}`, language: IN_PLACE_OF, card: String(id), field: 'The bird' })
  expect(opened[0].slice(1)).toEqual(['_blank', 'noopener,noreferrer'])
  expect(await note(page).locator('a, [href]').count()).toBe(0)

  // Escape closes the box, gives the keyboard back to the mark and leaves the page; the next Escape leaves the card.
  await page.keyboard.press('Escape')
  await expect(box(page)).toBeHidden()
  await expect(mark(page)).toBeFocused()
  await expect(page.locator('.card-page')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
})

test('the mark’s box under the mouse and under a press, on paper, and a press beside the sheet with the box open', async ({ page, context, baseURL, isMobile }) => {
  const { id } = THREE[2]
  await answered(context, baseURL)
  await reads(context, baseURL, MADE())
  await open(page, id)
  if (!isMobile) {
    // A mouse shows the box and can cross to it.
    await mark(page).hover()
    await expect(box(page)).toBeVisible()
    await swap(page).hover()
    await expect(box(page)).toBeVisible()
    await page.mouse.move(5, 400)
    await expect(box(page)).toBeHidden()
  }
  // A press pins it, and the next press closes it.
  await mark(page).click()
  await expect(box(page)).toBeVisible()
  await mark(page).click()
  await expect(box(page)).toBeHidden()
  await mark(page).click()
  await expect(box(page)).toBeVisible()
  // A press on a statement of the part closes the box and nothing else.
  await side(page).locator('[data-fact]').first().click()
  await expect(box(page)).toBeHidden()
  await expect(page.locator('.card-page')).toHaveCount(1)
  const ground = await page.evaluate(() => {
    const beside = [[4, innerHeight / 2], [12, innerHeight / 2], [innerWidth - 4, innerHeight / 2]]
    return beside.find(([x, y]) => document.elementFromPoint(x, y)?.matches('.card-page')) ?? null
  })
  // On paper there is no mark: paper opens no box.
  await page.emulateMedia({ media: 'print' })
  await expect(mark(page)).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  await expect(mark(page)).toBeVisible()
  // A press on the page's ground beside the sheet leaves a card. With the mark's box open the one press closes the box
  // and leaves the card, as with the note beside a ruling and the note on a card's texts: a press anywhere else closes a
  // note, and the page then has nothing open. (A box of the part behind a small "i" keeps the page for one press.)
  if (!isMobile) {
    expect(ground, 'the page’s ground beside the sheet').not.toBeNull()
    await mark(page).click()
    await expect(box(page)).toBeVisible()
    await page.mouse.click(ground[0], ground[1])
    await expect(page.locator('.card-page')).toHaveCount(0)
    await expect(page).toHaveURL(url => !/\/card\//.test(url.pathname))
  }
})

// ---- a file that comes late, and one that does not come ----

test('a part waits three seconds for its texts and is then drawn in English, and texts that come later are shown where they stand', async ({
  page, context, baseURL,
}) => {
  test.setTimeout(60_000)
  const { id, slug, name } = THREE[1]
  await answered(context, baseURL)
  let arrive = () => {}
  const held = new Promise<void>(done => { arrive = done })
  await reads(context, baseURL, MADE(), async (route, file) => {
    await held
    await route.fulfill({ contentType: 'application/json', body: file })
  })
  // A page inside a visit that reads the language: the language's file is here, so the bird's texts are asked for
  // with the bird's file and the part waits for them. (On a card's own address the language's file comes after the
  // part was asked for, and the part is drawn in English at once: the next test.)
  await open(page, WITHOUT.id, false)
  expect(await page.evaluate(() => document.documentElement.lang)).toBe(IN_PLACE_OF)
  const asked = Date.now()
  await page.evaluate(path => {
    history.pushState(null, '', path)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, `card/${id}`)
  await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
  // The part of this bird, by the id of one of its boxes: there after the page's three seconds, and not much later.
  await expect(side(page).locator(`[id^="p-${slug}-"]`).first()).toBeAttached({ timeout: 8_000 })
  const waited = Date.now() - asked
  expect(waited, 'how long the part waited for its texts, in ms').toBeGreaterThan(2_900)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  // In English, as it was passed, and without the mark.
  await expect(side(page).locator(`[lang="${IN_PLACE_OF}"]`)).toHaveCount(0)
  await expect(note(page)).toHaveCount(0)
  const title = await side(page).locator('#lead h2').textContent()
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  const above = await places(page, ABOVE_THE_PART)
  expect(above.length).toBeGreaterThan(50)

  arrive()
  await expect(mark(page)).toHaveCount(1)
  await expect(side(page).locator('#lead h2')).toHaveAttribute('lang', IN_PLACE_OF)
  expect(await side(page).locator('#lead h2').textContent()).not.toBe(title)
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  // Nothing above the part moves for them.
  expect(await places(page, ABOVE_THE_PART)).toEqual(above)
  expect(await layoutFaults(page)).toEqual([])
})

test('the language’s file can come after the part is drawn: its texts are asked for then, and shown', async ({ page, context, baseURL, guard }) => {
  const { id, slug } = THREE[2]
  await answered(context, baseURL)
  await reads(context, baseURL, MADE())
  let arrive = () => {}
  const held = new Promise<void>(done => { arrive = done })
  // After `reads`, so that this handler is the one asked: the made-up file, once the part is there.
  await context.route(`**/assets/data/i18n/${IN_PLACE_OF}.json`, async route => {
    await held
    await route.fulfill({ contentType: 'application/json', body: MADE().language })
  })
  await page.goto(`card/${id}`, { waitUntil: 'commit' })
  await expect(side(page).locator('#sources')).toBeAttached()
  await expect(note(page)).toHaveCount(0)
  expect(guard.requests.filter(url => ANY_TEXTS_FILE.test(url))).toEqual([])
  arrive()
  await expect(mark(page)).toHaveCount(1)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  expect(guard.requests.filter(url => ANY_TEXTS_FILE.test(url)).map(url => url.match(TEXTS_FILE)?.[1])).toEqual([slug])
  const file = fileOf(slug)
  const shown = await texts(page)
  expect(shown.filter(text => text.lang === IN_PLACE_OF).length).toBeGreaterThan(50)
  expect(shown.filter(text => text.lang === IN_PLACE_OF && !Object.values(file.texts[text.mark] ?? {}).some(has => has.t === text.markup))).toEqual([])
})

test('texts that cannot be had leave the part English, with no mark, and the next page asks again', async ({ page, context, baseURL, guard }) => {
  const [first, second] = THREE
  await answered(context, baseURL)
  let there = false
  guard.mayFail.push(ANY_TEXTS_FILE)
  await reads(context, baseURL, MADE(), (route, file) => there ? route.fulfill({ contentType: 'application/json', body: file }) : route.abort('internetdisconnected'))
  await open(page, first.id, false)
  await page.waitForLoadState('networkidle')
  await expect(note(page)).toHaveCount(0)
  await expect(side(page).locator('[lang]')).toHaveCount(0)
  await expect(side(page)).toHaveAttribute('lang', 'en')
  const asked = () => guard.requests.filter(url => ANY_TEXTS_FILE.test(url)).map(url => url.match(TEXTS_FILE)?.[1])
  expect(asked()).toEqual([first.slug])

  // The next page, of another bird and with the connection back: its texts. And the first bird's page again: asked again.
  there = true
  await goOn(page, second.id)
  await expect(mark(page)).toHaveCount(1)
  await goOn(page, first.id)
  await expect(mark(page)).toHaveCount(1)
  await expect(side(page).locator('#lead h2')).toHaveAttribute('lang', IN_PLACE_OF)
  expect(asked()).toEqual([first.slug, second.slug, first.slug])
  // And once here, a bird's texts are asked for no more in that visit.
  await goOn(page, second.id)
  await expect(mark(page)).toHaveCount(1)
  expect(asked().length).toBe(3)
})

// ---- the widths ----

for (const { slug, id, name } of THREE) {
  test(`nothing of the part in the language reaches past its box at the widths where the part’s layout changes (${name})`, async ({
    page, context, baseURL, isMobile,
  }) => {
    // The widths of bird-side.spec.ts, on both sides of each change of the layout, and the ends: a second a width.
    const widths = isMobile ? [320, 344, 360, 390, 430, 600, 760] : [761, 788, 789, 928, 929, 1000, 1028, 1029, 1199, 1200, 1280, 1423, 1440, 1920]
    test.setTimeout(20_000 + widths.length * 3_000)
    await answered(context, baseURL)
    await reads(context, baseURL, MADE())
    await open(page, id)
    const { height } = page.viewportSize()
    // The made-up texts are about a third longer than the English ones, as a translation is.
    const longer = Object.values(fileOf(slug).texts).flatMap(of => Object.entries(of)).reduce((sum, [en, { t }]) => sum + t.length / en.length, 0)
      / Object.values(fileOf(slug).texts).reduce((sum, of) => sum + Object.keys(of).length, 0)
    expect(longer).toBeGreaterThan(1.2)
    for (const width of widths) {
      await page.setViewportSize({ width, height })
      await twoFrames(page)
      expect(await layoutFaults(page), `${name} at ${width}px`).toEqual([])
      // The mark stays on the part's first line, inside the sheet.
      const [at, first] = [await mark(page).boundingBox(), await side(page).locator('main.bird > p.kicker').boundingBox()]
      expect(at.x >= first.x && at.x + at.width <= first.x + first.width + 0.5, `${name} at ${width}px: the mark inside the part`).toBe(true)
    }
    // The open box at the narrowest and at the widest: inside the window, whole.
    for (const width of [widths[0], widths[widths.length - 1]]) {
      await page.setViewportSize({ width, height })
      await twoFrames(page)
      await mark(page).scrollIntoViewIfNeeded()
      await mark(page).click()
      await expect(box(page)).toBeVisible()
      const at = await box(page).boundingBox()
      expect(at.x >= 0 && at.x + at.width <= width && at.y >= 0 && at.y + at.height <= height, `${name} at ${width}px: the box inside the window`).toBe(true)
      expect(await box(page).evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), 'and whole').toBe(true)
      await mark(page).click()
      await expect(box(page)).toBeHidden()
    }
  })
}

// ---- a first visit ----

// With the cookie question unanswered nothing is kept and nothing kept is read, so the language is the address's.
const firstVisit = async (page: Page, context: BrowserContext, baseURL: string) => {
  const { id } = THREE[0]
  await reads(context, baseURL, MADE(), undefined, false)
  await noTabs(page)
  await open(page, id, true, `card/${id}?lang=${IN_PLACE_OF}`)
  expect(await page.evaluate(() => document.cookie)).toBe('')
  // The mark as the page opens with it, at the end of the part, takes a press at its middle; so does each control of its box.
  await mark(page).scrollIntoViewIfNeeded()
  expect(await takesPress(mark(page)), 'the mark takes a press at its middle').toBe(true)
  const size = await mark(page).boundingBox()
  await mark(page).click()
  await expect(box(page)).toBeVisible()
  for (const control of [swap(page), suggest(page)]) {
    expect(await control.count()).toBe(1)
    expect(await takesPress(control), `“${await control.textContent()}” takes a press at its middle`).toBe(true)
  }
  await swap(page).click()
  await expect(swap(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(side(page).locator(`#lead h2[lang="${IN_PLACE_OF}"]`)).toHaveCount(0)
  await suggest(page).click()
  expect((await tabs(page)).length).toBe(1)
  await swap(page).click()
  await expect(side(page).locator(`#lead h2[lang="${IN_PLACE_OF}"]`)).toHaveCount(1)
  // The question is still to be answered, and nothing was kept.
  expect(await page.evaluate(() => document.cookie)).toBe('')
  await expect(page.locator('app-consent')).toHaveCount(1)
  return size
}

test('on a first visit, with the cookie question unanswered, the mark and each control of its box take a press at their middle', async ({
  page, context, baseURL, isMobile,
}) => {
  const size = await firstVisit(page, context, baseURL)
  // A finger has 44 by 44 pixels to aim at around the mark.
  if (isMobile) {
    const reach = await mark(page).evaluate(el => {
      const at = getComputedStyle(el, '::after')
      return [parseFloat(at.width), parseFloat(at.height)]
    })
    expect(reach[0]).toBeGreaterThanOrEqual(44)
    expect(reach[1]).toBeGreaterThanOrEqual(44)
  } else {
    expect(size.width).toBeGreaterThanOrEqual(24)
  }
})

test.describe('at 1000x800', () => {
  test.use({ viewport: { width: 1000, height: 800 } })
  test('on a first visit the mark and each control of its box take a press at their middle', async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile, 'a window of this width is a desktop’s')
    await firstVisit(page, context, baseURL)
  })
})

// ---- what the part tells nobody ----

for (const consent of [undefined, 'denied', 'granted'] as const) {
  test(`Analytics is told nothing of the texts, the mark, its buttons and the English texts: ${consent ?? 'unanswered'}`, async ({ browser, baseURL }) => {
    const { id, name } = THREE[2]
    const told = await visitor(browser, baseURL, consent)
    await reads(told.context, baseURL, MADE(), undefined, false)
    await noTabs(told.page)
    await told.page.goto(`./card/${id}?lang=${IN_PLACE_OF}`)
    await expect(mark(told.page)).toHaveCount(1)
    await expect(told.page.locator('.card-page.arriving')).toHaveCount(0)
    await told.page.waitForLoadState('networkidle')
    const before = { attempts: told.attempts.length, events: events(told) }

    await mark(told.page).click()
    await expect(box(told.page)).toBeVisible()
    await swap(told.page).click()
    await expect(swap(told.page)).toHaveAttribute('aria-pressed', 'true')
    await suggest(told.page).click()
    await swap(told.page).click()
    await told.page.keyboard.press('Escape')
    await expect(box(told.page)).toBeHidden()
    await told.page.waitForTimeout(300)

    expect(told.attempts.length, 'requests to an analytics host because of the texts').toBe(before.attempts)
    expect(events(told)).toEqual(before.events)
    if (consent !== 'granted') expect(told.attempts, 'nothing reaches an analytics host without a yes').toEqual([])
    expect(heard(told.hits), 'changes of the address the tag heard of').toEqual([])
    // No request the tag was sent names the texts' folder, and the page's title is the card's, as in every language.
    expect(told.attempts.filter(url => /bird-texts/.test(url))).toEqual([])
    expect(await told.page.title()).toMatch(new RegExp(`^${name} .* \\| Wingsearch$`))
    expect(told.errors).toEqual([])
    await leave(told)
  })
}

// ---- the letters ----

// A translation brings letters the English part does not have. The part sets a statement in the site's text
// faces and a heading in the site's faces for headings, and neither list was made for every alphabet. So the
// made-up texts hold Latin letters with marks, Cyrillic letters with the ones Ukrainian adds, and Greek, and the
// browser is asked which face drew each, in a statement and in a heading. A letter that a font of the visitor's
// device draws stands in another shape and weight among its neighbours, or is not drawn at all.
//
// READY_ALPHABETS (made-up-bird-texts.ts) is the list of the alphabets whose letters the site's own faces draw
// in both places. A letter of such an alphabet that the device draws fails here. An alphabet that is not on the
// list is held to what was measured: where the device draws it. When that is no longer so, the test says that
// the alphabet can join the list.
test('which face draws the letters of each alphabet, in a statement and in a heading: the site’s own for the alphabets that are ready', async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(isMobile, 'the faces are the same on a phone')
  await answered(context, baseURL)
  await reads(context, baseURL, MADE())
  await open(page, THREE[0].id)
  // A statement and a heading that are shown in the language: a probe for each alphabet is set as the text itself is.
  const PLACES = { statement: `#lead .sx-line.big [data-fact][lang="${IN_PLACE_OF}"]`, heading: `#lead h2[lang="${IN_PLACE_OF}"]` }
  for (const selector of Object.values(PLACES)) await expect(side(page).locator(selector)).toHaveCount(1)
  await side(page).evaluate((part, { places, letters }) => {
    for (const [place, selector] of Object.entries(places)) {
      const text = part.querySelector(selector)
      for (const [alphabet, words] of Object.entries(letters)) {
        // Every letter of the alphabet's made-up words, small and as a capital, and those the text itself has.
        const signs = new Set([...words.join(''), ...words.join('').toUpperCase()])
        for (const sign of signs) {
          const probe = text.appendChild(document.createElement('span'))
          probe.setAttribute('data-letter', `${place} ${alphabet} U+${sign.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} ${sign}`)
          probe.textContent = sign
        }
      }
    }
  }, { places: PLACES, letters: LETTERS })
  await twoFrames(page)
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  const cdp = await context.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'app-bird-side [data-letter]' })
  const drawn = await Promise.all(nodeIds.map(async nodeId => {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    const { attributes } = await cdp.send('DOM.getAttributes', { nodeId })
    const [place, alphabet, code, sign] = attributes[attributes.indexOf('data-letter') + 1].split(' ')
    return { place, alphabet, code, sign, fonts: fonts.map(font => font.familyName), device: fonts.filter(font => !font.isCustomFont).map(font => font.familyName) }
  }))
  await cdp.detach()
  expect(drawn.filter(letter => !letter.fonts.length).map(letter => `${letter.place}: ${letter.code}`), 'letters that no font drew').toEqual([])
  expect(drawn.length).toBeGreaterThan(120)

  const byDevice = (alphabet: string, place: string) => drawn.filter(letter => letter.alphabet === alphabet && letter.place === place && letter.device.length)
    .map(letter => `${letter.code} “${letter.sign}” (${letter.device.join(', ')})`)
  const faces = (alphabet: string, place: string) => [...new Set(drawn.filter(letter => letter.alphabet === alphabet && letter.place === place && !letter.device.length)
    .flatMap(letter => letter.fonts))].sort()
  for (const alphabet of ALPHABETS) {
    for (const place of Object.keys(PLACES)) {
      const left = byDevice(alphabet, place)
      test.info().annotations.push({ type: `${alphabet}, a ${place}`, description: left.length ? `a font of the device draws ${left.join(', ')}` : `drawn by ${faces(alphabet, place).join(', ')}` })
      if (READY_ALPHABETS.includes(alphabet))
        expect(left, `${alphabet} is on the list of the alphabets that are ready, and a font of the device draws a letter of it in a ${place}`).toEqual([])
    }
    if (!READY_ALPHABETS.includes(alphabet))
      expect(Object.keys(PLACES).filter(place => byDevice(alphabet, place).length).length,
        `the site’s own faces draw every ${alphabet} letter in both places now: ${alphabet} can join READY_ALPHABETS in made-up-bird-texts.ts`).toBeGreaterThan(0)
  }
  // Latin is where the list starts: the letters with marks among them, each drawn by a face of the site's.
  expect(READY_ALPHABETS[0]).toBe('latin')
  expect(drawn.filter(letter => 'äöüßÄÖÜ'.includes(letter.sign) && !letter.device.length).length).toBe(14)
  // The look finds a letter that no face of the site has: a letter of another script, in the statement.
  expect(drawn.some(letter => letter.device.length) || !ALPHABETS.every(alphabet => READY_ALPHABETS.includes(alphabet))).toBe(true)
})

// ---- an English part and the headings' faces ----

// The headings' list of faces ends with the site's second face for headings, for the letters the first has none
// of. That face is declared for every character, so a browser asks for its file as soon as a text that is set
// in the list has a character the faces before it lack. An English part has to have none: it asked for no such
// file before the face joined the list, and a file more would be a download for the readers of every bird's page.
// A page a bird would be hundreds of loads. So every character that any bird's English part sets in the
// headings' faces is drawn here once, in those faces, on one page: the page must then ask for no file of the
// second face, and no character may be left to a font of the device. The parts are the repository's files,
// which the build serves byte for byte (tools/card-pages/bird-side.test.mjs).
test('no bird’s English part sets a character in the headings’ faces that the first of them lacks, so none asks for the site’s second face', async ({
  page, context, baseURL, guard, isMobile,
}) => {
  test.skip(isMobile, 'the faces are the same on a phone')
  const SECOND = /AmaticSC[^/]*\.woff2$/
  // Which texts the part's sheet sets in the headings' faces: the rules that name the list.
  const rules = [...repo('src/assets/bird-side/part.css').matchAll(/([^{}]+)\{[^{}]*var\(--head\)[^{}]*\}/g)]
    .map(([rule, selectors]) => ({ rule, selectors: selectors.split(',').map(selector => selector.trim().replace(/^app-bird-side\S*\s+/, '')) }))
  const selectors = rules.flatMap(rule => rule.selectors)
  expect(selectors.length).toBeGreaterThanOrEqual(6)
  // A text the sheet writes itself, before an element, is a number it counts: digits.
  const itsOwn = rules.filter(rule => rule.selectors.some(selector => selector.includes('::')))
  for (const { rule } of itsOwn) expect(rule).toMatch(/content:\s*counter\(/)
  const elements = selectors.filter(selector => !selector.includes('::'))

  await answered(context, baseURL)
  await open(page, THREE[0].id, false)
  const used = new Set<string>(itsOwn.length ? '0123456789' : '')
  const EACH = 40
  for (let first = 0; first < BIRDS.length; first += EACH) {
    const parts = BIRDS.slice(first, first + EACH).map(({ slug }) => {
      const file = JSON.parse(repo(`src/assets/data/bird-side/${slug}.json`))
      return `${file.part}${file.boxes}`
    })
    const found = await page.evaluate(({ parts, elements }) => {
      const signs = new Set<string>()
      for (const part of parts) {
        const read = new DOMParser().parseFromString(part, 'text/html')
        for (const element of read.querySelectorAll(elements.join(', '))) for (const sign of element.textContent) signs.add(sign)
      }
      return [...signs]
    }, { parts, elements })
    found.forEach(sign => used.add(sign))
  }
  // As written and as capitals: the sheet sets some of these texts in capitals.
  const signs = [...new Set([...used].flatMap(sign => [sign, ...sign.toUpperCase()]))].filter(sign => !/\s/u.test(sign) || sign === '\u00a0').sort()
  expect(signs.length, 'characters the English parts set in the headings’ faces').toBeGreaterThan(60)

  const draw = (drawn: string[]) => side(page).evaluate((part, drawn) => {
    for (const sign of drawn) {
      const probe = part.querySelector('main.bird').appendChild(document.createElement('span'))
      probe.setAttribute('data-head-sign', `U+${sign.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
      probe.style.cssText = 'font: 20px var(--head); text-transform: none'
      probe.textContent = sign
    }
    return document.fonts.ready.then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  }, drawn)
  await draw(signs)
  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(url => SECOND.test(url)), 'requests for the second face, with every character of every English part drawn').toEqual([])
  const cdp = await context.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'app-bird-side [data-head-sign]' })
  expect(nodeIds.length).toBe(signs.length)
  const byDevice: string[] = []
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    const { attributes } = await cdp.send('DOM.getAttributes', { nodeId })
    const device = fonts.filter(font => !font.isCustomFont).map(font => font.familyName)
    if (device.length || !fonts.length) byDevice.push(`${attributes[attributes.indexOf('data-head-sign') + 1]} (${device.join(', ') || 'no font'})`)
  }
  await cdp.detach()
  expect(byDevice, 'characters of an English part’s headings that a font of the device draws').toEqual([])

  // The look sees the second face: a letter the first has none of brings its file.
  await draw(['ж'])
  await expect.poll(() => guard.requests.filter(url => SECOND.test(url)).length).toBe(1)
})
