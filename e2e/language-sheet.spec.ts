import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Download, Locator, Page } from '@playwright/test'
import { test, expect, tiles, drawsCard, pressesMissed, openFilters, showList, languageButton } from './fixtures'
import { STAND_IN, TAG, events, heard, leave, visitor } from './analytics-stand-in'
import { languageFile, manyLanguages, withLanguages, SITE_LANGUAGES } from './made-up-languages'

// "All texts in this language as a spreadsheet": a button that fetches the workbook of the language
// the page is shown in and hands it to the browser to save. The build's last step writes a workbook
// for every language of the list but English (scripts/i18n/sheets.mjs, translations/<code>.xlsx), and
// nobody is sent one who has not pressed the button. The button stands in three places: at the
// start of the line of the note on a card's texts that are not printed, on a line of its own under
// the footer's sentence about such texts, and at the foot of the language picker's panel.
//
// The note and the footer's sentence are there only in a language that says of a text that it is
// not printed, which no language of the build does. So these tests answer the request for a
// language's file with the build's own file in which one name is said to be a machine's, and show
// the build with a list of languages of their own (made-up-languages.ts). Which language that is,
// is read from the build: the first of the list that the build has a workbook for. Nothing here
// names a language.
//
// Two tests let the service worker register, as offline-fonts.spec.ts and offline-pictures.spec.ts
// do, with the build's own list and files: a handler of the test would stand between the worker
// and the server.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const FOLDER = 'translations'
const ALL = 'All texts in this language as a spreadsheet'
const FAILED = 'The spreadsheet could not be fetched.'

const MADE = existsSync(join(SITE, FOLDER)) ? readdirSync(join(SITE, FOLDER)) : []
/** The language these tests read the site in: the first of the list that the build has a workbook for. */
const LANGUAGE = SITE_LANGUAGES.find(language => MADE.includes(`${language.code}.xlsx`))
/** The list the tests show the build with, and a language of it that the build has no workbook for. */
const LIST = manyLanguages()
const WITHOUT = [...LIST].reverse().find(language => !MADE.includes(`${language.code}.xlsx`) && !SITE_LANGUAGES.includes(language))

const BUILT = LANGUAGE && JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${LANGUAGE.code}.json`), 'utf8'))
/** A bird whose name the language has: the tests say of that name that a machine wrote it. */
const [CARD, NAME] = BUILT
  ? Object.entries(BUILT.birds as { [id: string]: { [text: string]: string } }).filter(([, entry]) => entry['Common name'])
    .map(([id, entry]) => [id, entry['Common name']])[0]
  : []
/** A bonus card whose name the language has: said to be a machine's, the card's dialog has the note and its line the button. */
const BONUS = BUILT
  ? Object.entries((BUILT.bonuses ?? {}) as { [id: string]: { [text: string]: string } }).filter(([, entry]) => entry.Name)
    .map(([id]) => id)[0]
  : undefined
/** The language's file with that card's name said to be a machine's. */
const bonusFiles = () => ({ [LANGUAGE.code]: languageFile(LANGUAGE.code, { bonuses: { [BONUS]: { m: ['Name'] } } }) })
/** The language's file with one text that is not printed, which is what brings the note and the footer's sentence. */
const files = () => ({ [LANGUAGE.code]: languageFile(LANGUAGE.code, { birds: { [CARD]: { m: ['Common name'] } } }) })

const workbook = (code: string) => readFileSync(join(SITE, FOLDER, `${code}.xlsx`))
const here = (page: Page, path = '') => `./${path}?lang=${LANGUAGE.code}`

/** Requests for a workbook, or for anything of the folder the workbooks are in. */
const forWorkbooks = (requests: string[]) => requests.filter(url => /\.xlsx(\?|$)/.test(url) || url.includes(`/${FOLDER}/`))

const note = (page: Page) => page.locator('.cdk-overlay-container app-translation-note')
const onTheLine = (page: Page) => note(page).locator('app-language-sheet button')
const underTheList = (page: Page) => page.locator('footer .all-texts app-language-sheet button')
const panel = (page: Page) => page.locator('app-language-picker .panel')
const inThePicker = (page: Page) => panel(page).locator('app-language-sheet button')
const failed = (button: Locator) => button.locator('xpath=..').locator('.failed')

/** The list in the tests' language, cut down to the card whose name is not printed, so that the footer is near. */
async function openList(page: Page, list = LIST) {
  const made = await withLanguages(page, list, files())
  await page.goto(`${here(page)}&find=${encodeURIComponent(NAME)}`)
  await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
  await expect(tiles(page)).not.toHaveCount(0)
  expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
}

/** The page of the card whose name is not printed, in the tests' language. */
async function openCard(page: Page) {
  const made = await withLanguages(page, LIST, files())
  await page.goto(here(page, `card/${CARD}`))
  await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
  // The language is written when its file arrives, before the page is drawn and marked as held back.
  await drawsCard(page, CARD)
  await expect(page.getByRole('dialog').locator('.card-page.arriving')).toHaveCount(0)
  expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
}

/** The picker's button stands among the filters: they are opened for it, and its panel with a press on it. */
async function openPicker(page: Page, buttons = 1) {
  await openFilters(page)
  await expect(languageButton(page)).toHaveCount(1)
  await languageButton(page).click()
  await expect(panel(page)).toBeVisible()
  await expect(inThePicker(page)).toHaveCount(buttons)
}

/** Presses the button and takes what the browser is handed to save. */
async function saved(page: Page, button: Locator, press: () => Promise<unknown> = () => button.click()): Promise<Download> {
  await expect(button).toHaveCount(1)
  await button.scrollIntoViewIfNeeded()
  const [download] = await Promise.all([page.waitForEvent('download'), press()])
  return download
}

/** The saved file is the build's workbook of the tests' language, under a name that says where it is from. */
async function isTheBuilt(download: Download, code = LANGUAGE.code) {
  expect(download.suggestedFilename()).toBe(`wingsearch-${code}.xlsx`)
  const bytes = readFileSync(await download.path())
  expect(bytes.length).toBeGreaterThan(1000)
  expect(bytes.equals(workbook(code)), `the saved file is ${FOLDER}/${code}.xlsx of the build, byte for byte`).toBe(true)
}

test.beforeAll(() => {
  expect(LANGUAGE, `a language of the list with a workbook in ${SITE}/${FOLDER}, which the end of build-pages makes`).toBeTruthy()
  expect(WITHOUT, 'a language of the tests\' list that the build has no workbook for').toBeTruthy()
  expect(CARD, 'a bird whose name the language has').toBeTruthy()
})

test.beforeEach(async ({ context, baseURL }) => {
  // A visitor who has answered the cookie question; the tests of a first visit take the cookie away.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
})

test('on the line of a card\'s note: a button, named, that fetches the one file, opens no box and closes an open one', async ({
  page, guard, baseURL,
}) => {
  await openCard(page)
  const button = onTheLine(page)
  await expect(button).toHaveCount(1)
  await expect(note(page).getByRole('button', { name: ALL, exact: true })).toHaveCount(1)
  // English until the language has the row, and said to be English.
  await expect(button).toHaveText(ALL)
  await expect(button).toHaveAttribute('lang', 'en')
  // A button and never a link: no element of the page holds the file's address.
  await expect(page.locator(`a[href*="${FOLDER}/"], a[href$=".xlsx"], [download]`)).toHaveCount(0)
  // It begins the note's line, the mark ends it, and the two do not touch.
  const mark = note(page).locator('button.mark')
  await button.scrollIntoViewIfNeeded()
  const [at, markAt] = [await button.boundingBox(), await mark.boundingBox()]
  expect(at.x + at.width).toBeLessThanOrEqual(markAt.x)
  expect(at.x).toBeGreaterThanOrEqual(0)
  expect(markAt.x + markAt.width).toBeLessThanOrEqual(page.viewportSize().width)

  await page.waitForLoadState('networkidle')
  expect(forWorkbooks(guard.requests), 'requests for a workbook before the button is pressed').toEqual([])

  await isTheBuilt(await saved(page, button))
  expect(forWorkbooks(guard.requests)).toEqual([`${baseURL}${FOLDER}/${LANGUAGE.code}.xlsx`])
  // The button is no part of the note: its press opens no box, and the card stays.
  await expect(note(page).locator('.box')).toBeHidden()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(failed(button)).toHaveText('')
  // With the box open a press on the button is a press elsewhere on the page: the file is saved and the box is closed.
  await mark.click()
  await expect(note(page).locator('.box')).toBeVisible()
  expect((await saved(page, button)).suggestedFilename()).toBe(`wingsearch-${LANGUAGE.code}.xlsx`)
  expect(forWorkbooks(guard.requests).length, 'one request a press').toBe(2)
  await expect(note(page).locator('.box')).toBeHidden()
  await expect(mark).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('under the list: a line of its own under the footer\'s sentence, whose button fetches the one file', async ({
  page, guard, baseURL,
}) => {
  await openList(page)
  const button = underTheList(page)
  await expect(button).toHaveCount(1)
  await expect(page.locator('footer').getByRole('button', { name: ALL, exact: true })).toHaveCount(1)
  // The sentence keeps its one button, to the form; this one stands under it.
  await expect(page.locator('footer .translated').getByRole('button')).toHaveCount(1)
  await button.scrollIntoViewIfNeeded()
  const [sentence, at] = [await page.locator('footer .translated').boundingBox(), await button.boundingBox()]
  expect(at.y).toBeGreaterThanOrEqual(sentence.y + sentence.height - 1)
  expect(at.x).toBeGreaterThanOrEqual(0)
  expect(at.x + at.width).toBeLessThanOrEqual(page.viewportSize().width)

  await page.waitForLoadState('networkidle')
  expect(forWorkbooks(guard.requests), 'requests for a workbook before the button is pressed').toEqual([])
  await isTheBuilt(await saved(page, button))
  expect(forWorkbooks(guard.requests)).toEqual([`${baseURL}${FOLDER}/${LANGUAGE.code}.xlsx`])
  await expect(failed(button)).toHaveText('')
})

test('in the picker: at the panel\'s foot, before the way to the page about languages, and the panel stays open', async ({
  page, guard, baseURL,
}) => {
  await openList(page)
  await openPicker(page)
  const button = inThePicker(page)
  await expect(panel(page).getByRole('button', { name: ALL, exact: true })).toHaveCount(1)
  // The part under the rows: the button, and after it the button the part always had.
  const foot = panel(page).locator('.about')
  await expect(foot.getByRole('button')).toHaveCount(2)
  await expect(foot.getByRole('button').first()).toHaveText(ALL)
  await button.scrollIntoViewIfNeeded()
  const [at, around] = [await button.boundingBox(), await panel(page).boundingBox()]
  expect(at.x).toBeGreaterThanOrEqual(around.x)
  expect(at.x + at.width).toBeLessThanOrEqual(around.x + around.width)

  expect(forWorkbooks(guard.requests), 'requests for a workbook with the picker open').toEqual([])
  await isTheBuilt(await saved(page, button))
  expect(forWorkbooks(guard.requests)).toEqual([`${baseURL}${FOLDER}/${LANGUAGE.code}.xlsx`])
  await expect(panel(page)).toBeVisible()
  await expect(failed(button)).toHaveText('')
})

test('the keyboard: Tab comes to the button after the note\'s mark and after the picker\'s rows, and Enter fetches the file', async ({
  page, isMobile,
}) => {
  test.skip(isMobile, 'a phone has no Tab key')
  await openCard(page)
  const mark = note(page).locator('button.mark')
  await mark.focus()
  // The mark's box opens for the keyboard, and Tab goes through its buttons before it leaves it.
  await expect(note(page).locator('.box')).toBeVisible()
  const inTheBox = await note(page).locator('.box button').count()
  for (let step = 0; step < inTheBox; step++) await page.keyboard.press('Tab')
  expect(await note(page).locator('.box').evaluate(box => box.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Tab')
  await expect(onTheLine(page)).toBeFocused()
  await expect(note(page).locator('.box')).toBeHidden()
  await isTheBuilt(await saved(page, onTheLine(page), () => page.keyboard.press('Enter')))
  await expect(onTheLine(page)).toBeFocused()
  // Shift+Tab goes back into the note, whose box opens again.
  await page.keyboard.press('Shift+Tab')
  const inTheNote = (el: Element) => el.contains(document.activeElement) && !document.activeElement.closest('app-language-sheet')
  expect(await note(page).evaluate(inTheNote)).toBe(true)

  await page.keyboard.press('Escape')
  await page.goto(here(page))
  await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
  await openPicker(page)
  // The panel's search field has the keyboard; the language's own name leaves few rows to go through.
  await page.keyboard.type(LANGUAGE.name)
  // The rows follow the typing in the page's next pass: "Your languages" are gone once they have.
  await expect(panel(page).locator('.rows.yours')).toHaveCount(0)
  const rows = await panel(page).locator('button.row').count()
  expect(rows).toBeGreaterThan(0)
  // The rows, and after the last of them the button.
  const last = panel(page).locator('button.row').last()
  for (let step = 0; step <= rows && !await last.evaluate(row => row === document.activeElement); step++) await page.keyboard.press('Tab')
  expect(await last.evaluate(row => row === document.activeElement), 'Tab comes to the last row').toBe(true)
  await page.keyboard.press('Tab')
  await expect(inThePicker(page)).toBeFocused()
  await isTheBuilt(await saved(page, inThePicker(page), () => page.keyboard.press('Enter')))
  await expect(panel(page)).toBeVisible()
  await expect(inThePicker(page)).toBeFocused()
  await page.keyboard.press('Tab')
  expect(await panel(page).locator('.about > button').evaluate(about => about === document.activeElement)).toBe(true)
  // Escape closes the panel and gives the keyboard back to the picker's button, as before.
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(languageButton(page)).toBeFocused()
})

test('an English page has no such button, in the picker or under the list, and asks for no workbook', async ({ page, guard }) => {
  const made = await withLanguages(page, LIST, files())
  await page.goto(`./?find=${encodeURIComponent(BUILT.birds[CARD]['English name'])}`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(tiles(page)).not.toHaveCount(0)
  expect(made.times()).toBe(1)
  await openPicker(page, 0)
  await expect(panel(page).locator('.about').getByRole('button')).toHaveCount(1)
  await expect(page.locator('app-language-sheet button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: ALL })).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  expect(forWorkbooks(guard.requests)).toEqual([])
})

test('a language the build has no workbook for: the line under the button says that the file could not be fetched', async ({
  page, guard,
}) => {
  guard.mayFail.push(new RegExp(`/${FOLDER}/${WITHOUT.code}\\.xlsx$`))
  const made = await withLanguages(page, LIST)
  await page.goto(`./?lang=${WITHOUT.code}`)
  await expect(page.locator('html')).toHaveAttribute('lang', WITHOUT.code)
  expect(made.times()).toBe(1)
  await openPicker(page)
  const button = inThePicker(page)
  const downloads: Download[] = []
  page.on('download', download => downloads.push(download))
  await expect(failed(button)).toHaveText('')
  await expect(failed(button)).toBeHidden()
  await button.scrollIntoViewIfNeeded()
  await button.click()
  await expect(failed(button)).toHaveText(FAILED)
  await expect(failed(button)).toHaveAttribute('role', 'status')
  await expect(failed(button)).toHaveAttribute('lang', 'en')
  await failed(button).scrollIntoViewIfNeeded()
  await expect(failed(button)).toBeVisible()
  expect(forWorkbooks(guard.requests).length).toBe(1)
  expect(downloads, 'nothing is saved').toEqual([])
  await expect(panel(page)).toBeVisible()
})

test('without a connection a press says that the file could not be fetched, and saves nothing', async ({ page, context, guard }) => {
  guard.mayFail.push(new RegExp(`/${FOLDER}/[^/]+\\.xlsx$`))
  await openList(page)
  const button = underTheList(page)
  await button.scrollIntoViewIfNeeded()
  const downloads: Download[] = []
  page.on('download', download => downloads.push(download))
  await context.setOffline(true)
  await button.click()
  await expect(failed(button)).toHaveText(FAILED)
  await expect(failed(button)).toBeVisible()
  expect(downloads).toEqual([])
  // With the connection back the next press fetches it, and the line is gone.
  await context.setOffline(false)
  await isTheBuilt(await saved(page, button))
  await expect(failed(button)).toHaveText('')
})

// A bonus card's dialog: the note's line is an item of a column there, and the column can be full,
// which it is in a window some 850px wide. The dialog's card is narrow in such a window, so the
// button's words take two lines. The line is as tall as its button all the same: squeezed to the
// height of its mark, it let the button's two lines reach out of it above and below.
test.describe('in a bonus card\'s dialog', () => {
  const sizes: [string, { width: number, height: number } | undefined][] =
    [['at the project\'s size', undefined], ['at 850x800', { width: 850, height: 800 }]]
  for (const [name, viewport] of sizes) {
    test.describe(name, () => {
      if (viewport) test.use({ viewport })

      test('the button is inside the note\'s line, nothing else of the dialog reaches into the line, and a press fetches the file', async ({
        page, isMobile,
      }) => {
        test.skip(!!viewport && isMobile, 'a window of that width is a desktop\'s')
        test.skip(!BONUS, 'the language has no name of a bonus card')
        const made = await withLanguages(page, LIST, bonusFiles())
        await page.goto(here(page, `card/${BONUS}`))
        await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
        await expect(page.getByRole('dialog')).toBeVisible()
        expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
        const button = onTheLine(page)
        await expect(button).toHaveCount(1)
        await button.scrollIntoViewIfNeeded()
        const at = await button.evaluate(node => {
          const line = node.closest('app-translation-note')
          const words = document.createRange()
          words.selectNodeContents(node)
          const edges = (element: Element) => (({ top, bottom }) => ({ top, bottom }))(element.getBoundingClientRect())
          return {
            button: edges(node), line: edges(line), mark: edges(line.querySelector('button.mark')),
            lines: new Set([...words.getClientRects()].map(rect => Math.round(rect.top))).size,
            above: line.previousElementSibling ? edges(line.previousElementSibling).bottom : null,
            below: line.nextElementSibling ? edges(line.nextElementSibling).top : null,
          }
        })
        // The window of 850px is here for the two lines: without them the test would hold nothing new.
        if (viewport) expect(at.lines, 'the lines the button\'s words take in a dialog this narrow').toBe(2)
        for (const [what, part] of Object.entries({ button: at.button, mark: at.mark })) {
          expect(part.top, `the ${what}'s top, inside the note's line`).toBeGreaterThanOrEqual(at.line.top - 0.5)
          expect(part.bottom, `the ${what}'s foot, inside the note's line`).toBeLessThanOrEqual(at.line.bottom + 0.5)
        }
        if (at.above !== null) expect(at.above, 'what stands above the line ends above it').toBeLessThanOrEqual(at.line.top + 0.5)
        if (at.below !== null) expect(at.below, 'what stands under the line begins under it').toBeGreaterThanOrEqual(at.line.bottom - 0.5)
        expect(await pressesMissed(page, '.cdk-overlay-container app-translation-note app-language-sheet button'))
          .toEqual({ tried: 3, missed: [] })
        await isTheBuilt(await saved(page, button))
        await expect(page.getByRole('dialog')).toBeVisible()
      })
    })
  }
})

// A first visit: the cookie question is unanswered and lies in the page. Every one of the three
// buttons takes a press at its middle and just inside each end, the press fetches the file, and
// nothing is kept of it: no cookie is written.
test.describe('a first visit, with the cookie question unanswered', () => {
  const sizes: [string, { width: number, height: number } | undefined][] =
    [['at the project\'s size', undefined], ['at 1000x800', { width: 1000, height: 800 }]]
  for (const [name, viewport] of sizes) {
    test.describe(name, () => {
      if (viewport) test.use({ viewport })

      test('asks for no workbook, and each of the three buttons takes its press and fetches the file', async ({
        page, context, guard, isMobile,
      }) => {
        test.skip(!!viewport && isMobile, 'the size between the two is a desktop\'s')
        await context.clearCookies()
        await openList(page)
        await expect(page.locator('app-consent mat-card')).toBeVisible()
        await page.waitForLoadState('networkidle')

        await underTheList(page).scrollIntoViewIfNeeded()
        expect((await pressesMissed(page, 'footer .all-texts app-language-sheet button'))).toEqual({ tried: 3, missed: [] })
        await openPicker(page)
        expect((await pressesMissed(page, 'app-language-picker .panel app-language-sheet button'))).toEqual({ tried: 3, missed: [] })
        expect(forWorkbooks(guard.requests), 'requests for a workbook on a first visit, the picker open, the footer in sight').toEqual([])
        await isTheBuilt(await saved(page, inThePicker(page)))
        await page.keyboard.press('Escape')
        await expect(panel(page)).toBeHidden()
        // Where the filters stand in the list's place the question is not drawn while they are
        // shown: they are hidden again, and the question is in the page as it was.
        await showList(page)
        await isTheBuilt(await saved(page, underTheList(page)))
        await expect(page.locator('app-consent mat-card')).toBeVisible()

        await page.goto(here(page, `card/${CARD}`))
        await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
        await drawsCard(page, CARD)
        await expect(page.getByRole('dialog').locator('.card-page.arriving')).toHaveCount(0)
        await page.waitForLoadState('networkidle')
        expect(forWorkbooks(guard.requests).length, 'the card\'s page asks for none').toBe(2)
        await onTheLine(page).scrollIntoViewIfNeeded()
        expect((await pressesMissed(page, '.cdk-overlay-container app-translation-note app-language-sheet button')))
          .toEqual({ tried: 3, missed: [] })
        await isTheBuilt(await saved(page, onTheLine(page)))
        expect(forWorkbooks(guard.requests).length).toBe(3)
        expect(await context.cookies(), 'cookies written on a first visit').toEqual([])
        expect(await page.evaluate(() => Object.keys(localStorage)), 'what the page keeps').toEqual([])
      })
    })
  }
})

// With the service worker. The workbooks are in no list of the worker's: it fetches none when it
// installs, passes a request for one on to the server, and keeps nothing of the answer.
test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' })

  /** The files the build's worker manifest tells the worker to fetch by itself, as addresses. */
  const upFront = (baseURL: string) => {
    const manifest = JSON.parse(readFileSync(join(SITE, 'ngsw.json'), 'utf8'))
    return (manifest.assetGroups as { installMode: string, urls: string[] }[]).filter(group => group.installMode === 'prefetch')
      .flatMap(group => group.urls).map(url => new URL(url, baseURL).href)
  }
  /** Everything in the worker's stores, of every kind, as addresses. */
  const kept = (page: Page) => page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) urls.push(request.url)
    return urls
  })

  test('the worker fetches no workbook when it installs, passes a press on to the server, and keeps nothing of the file', async ({
    page, context, guard, baseURL,
  }) => {
    // The worker registers when the app is stable, or after 30 s at the latest.
    test.setTimeout(120_000)
    guard.mayFail.push(new RegExp(`/${FOLDER}/[^/]+\\.xlsx$`), /\/ngsw\.json\?ngsw-cache-bust=/)
    const byWorker: string[] = []
    context.on('request', request => { if (request.serviceWorker()) byWorker.push(request.url()) })

    // The build's own list and files: no handler of the test stands between the worker and the server.
    await page.goto(here(page))
    await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
    await expect(tiles(page)).not.toHaveCount(0)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 })
    const lists = upFront(baseURL)
    expect(lists.length).toBeGreaterThan(50)
    await expect.poll(async () => { const has = await kept(page); return lists.filter(url => !has.includes(url)) },
      { message: 'files the worker has yet to fetch by itself', timeout: 60_000 }).toEqual([])

    expect(byWorker.length, 'requests the worker made by itself').toBeGreaterThan(50)
    expect(forWorkbooks(guard.requests), 'requests for a workbook, by the page or by the worker, with the worker installed').toEqual([])
    expect(forWorkbooks(await kept(page)), 'workbooks in the worker\'s stores').toEqual([])

    // A press, with a connection: the page asks, the worker passes it on, and the file is the build's.
    await openPicker(page)
    const answers: number[] = []
    page.on('response', response => { if (forWorkbooks([response.url()]).length) answers.push(response.status()) })
    await isTheBuilt(await saved(page, inThePicker(page)))
    expect(forWorkbooks(guard.requests).every(url => url === `${baseURL}${FOLDER}/${LANGUAGE.code}.xlsx`)).toBe(true)
    expect(forWorkbooks(guard.requests).length, 'the page\'s request and the worker\'s for it').toBeLessThanOrEqual(2)
    expect(answers).toEqual([200])
    expect(forWorkbooks(await kept(page)), 'workbooks in the worker\'s stores after a press').toEqual([])

    // Without a connection the worker has no file to answer with: it answers 504, and the line says so.
    const downloads: Download[] = []
    page.on('download', download => downloads.push(download))
    await context.setOffline(true)
    await inThePicker(page).click()
    await expect(failed(inThePicker(page))).toHaveText(FAILED)
    expect(answers).toEqual([200, 504])
    expect(downloads, 'nothing is saved without a connection').toEqual([])
    expect(forWorkbooks(await kept(page))).toEqual([])
    await context.setOffline(false)
  })
})

// What Analytics is told of a press: nothing. The stand-in for Google's tag is the one of
// view-address.spec.ts with one thing more, which the tag of a property that counts file downloads
// does: it listens for clicks on links, and reports one to a file by the file's address. A button
// is no link, and the link the file is saved through is in no document, so no click on it is heard.
// The last press of each visit is on a link that the test puts into the page, to the same file:
// that one the stand-in has to report, or it would not have heard the others either.
const HEARS_LINKS = `(() => {
  const heard = event => {
    const link = event.target instanceof Element && event.target.closest('a[href]')
    if (!link) return
    const hit = new URLSearchParams({ v: '2', tid: 'G-STANDIN000', en: /\\.xlsx$/.test(link.pathname) ? 'file_download' : 'click',
      dl: location.href, 'ep.link_url': link.href })
    fetch('https://www.google-analytics.com/g/collect?' + hit, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {})
  }
  document.addEventListener('click', heard, true)
})()`

for (const consent of [undefined, 'denied', 'granted'] as const) {
  test(`Analytics is told nothing of a press on any of the three buttons: ${consent ?? 'unanswered'}`, async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, consent)
    await told.context.route(TAG, route => {
      told.attempts.push(route.request().url())
      return route.fulfill({ contentType: 'text/javascript', body: `${STAND_IN};${HEARS_LINKS}` })
    })
    const { page } = told
    const address = `${baseURL}${FOLDER}/${LANGUAGE.code}.xlsx`
    const asked: string[] = []
    told.context.on('request', request => { if (request.url() === address) asked.push(request.url()) })

    await openList(page)
    // A list that still has cards to take tells Analytics that it was scrolled: the footer is brought into sight
    // before the count begins, so that such an event is not taken for a press's.
    await underTheList(page).scrollIntoViewIfNeeded()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    let before = { attempts: told.attempts.length, events: events(told) }
    if (consent === 'granted') expect(before.events[0]).toBe('page_view')
    else expect(told.attempts, 'nothing reaches an analytics host without a yes').toEqual([])

    await isTheBuilt(await saved(page, underTheList(page)))
    await openPicker(page)
    await isTheBuilt(await saved(page, inThePicker(page)))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    expect(asked.length).toBe(2)
    expect(told.attempts.length, 'requests to an analytics host because of a press, on the list').toBe(before.attempts)
    expect(events(told)).toEqual(before.events)

    await page.goto(here(page, `card/${CARD}`))
    await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE.code)
    await drawsCard(page, CARD)
    await expect(page.getByRole('dialog').locator('.card-page.arriving')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    before = { attempts: told.attempts.length, events: events(told) }
    await isTheBuilt(await saved(page, onTheLine(page)))
    await page.waitForTimeout(300)
    expect(asked.length).toBe(3)
    expect(told.attempts.length, 'requests to an analytics host because of a press, on a card\'s page').toBe(before.attempts)
    expect(events(told)).toEqual(before.events)
    expect(heard(told.hits), 'changes of the address the tag heard of').toEqual([])
    expect(told.attempts.filter(url => /xlsx|translations/.test(decodeURIComponent(url))), 'a request to an analytics host that names the file').toEqual([])

    // The control: a link to the same file, in the page, pressed. With a yes the stand-in reports it.
    await page.evaluate(href => {
      const link = Object.assign(document.createElement('a'), { href, textContent: 'a link of the test', id: 'planted' })
      link.addEventListener('click', event => event.preventDefault())
      document.body.append(link)
    }, address)
    // The card's page lies over everything else in the page, so the press is the link's own `click()`,
    // which goes up through the document like any press.
    await expect(page.locator('#planted')).toHaveCount(1)
    await page.locator('#planted').evaluate((link: HTMLElement) => link.click())
    await page.waitForTimeout(300)
    if (consent === 'granted') {
      expect(events(told)).toEqual([...before.events, 'file_download'])
      expect(told.hits.at(-1).get('ep.link_url')).toBe(address)
    } else {
      expect(told.attempts, 'nothing reaches an analytics host without a yes').toEqual([])
    }
    await leave(told)
  })
}
