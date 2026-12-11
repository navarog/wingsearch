import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { events, heard, leave, visitor } from './analytics-stand-in'
import { at, birdNamed, drawn, guess, guessBox, helpSheet, rows, wrongGuesses, ZONE } from './daily'
import { test, expect, tiles, languageButton, languageName, openFilters, pressesMissed } from './fixtures'
import { firstWith } from './languages-today'
import { manyLanguages, withLanguages } from './made-up-languages'
import { workbookFile } from './workbook-only'

// A first visit that does not start on the list. The site shows a browser's language by itself
// where the language has shipped with a printed edition behind it, and says so in one line with
// the way to English. That line stands under the search panel of the list's form, and the language
// picker among that form's filters. The daily puzzle is drawn in the form's place, and a card's
// page and the rules question page lie over it: a page view that opens there has neither in
// reach. So such a page view is English, for a visitor who keeps no choice at an address that
// names no language, and the browser's language is shown, with its line, from the moment the
// list is seen in that page view. A choice that is kept and a language the address names are
// followed on every page.
//
// Which of the site's own languages has shipped changes a language at a time, so these tests show
// the build with a list of their own (made-up-languages.ts): German shipped, which has an edition
// behind it, and Arabic shipped as a machine translation, which is offered and never shown by
// itself. That list answers German's file as German's workbook alone has it (workbook-only.ts), so
// the German names these tests expect are read the same way. The build as it is has tests of its
// own, made from what test/languages-today.json says of its languages. The list's own first visit
// is first-visit.spec.ts.
//
// The rules question page is one of those pages only while the site has it
// (src/app/store/rules-page.ts). Without it its address is the list's: a first visit there is a
// first visit to the list, and one test holds that.

test.use(ZONE)

const OFFER = 'هذا الموقع متاح أيضًا بالعربية، بترجمة آلية.'
const LIST = manyLanguages({ de: { state: 'shipped' }, ar: { state: 'shipped', offer: OFFER } })
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const GERMAN = workbookFile('de')
/** A bird's name on a German page, by its English name. */
const inGermanFile = (english: string): string => (GERMAN.birds[String(birdNamed(english).id)]?.['Common name'] as string) || english

const GERMAN_BROWSER = ['de-DE', 'de', 'en']
// The first card of the list, by its name: the lists are sorted by the names of their language.
const FIRST_IN_GERMAN = 'Abbott-Tölpel'
const FIRST_IN_ENGLISH = 'Abbott\'s Booby'
// A bird's card and a bonus card, by their addresses and their names in the two languages.
const BIRD = { path: 'card/182', english: 'Osprey', german: 'Fischadler' }
const BONUS = { path: 'card/1000', english: 'Anatomist', german: 'Morphologe' }
const SENTENCE = 'Shown in German, the language of your browser.'

const banner = (page: Page) => page.locator('app-consent mat-card')
const line = (page: Page) => page.locator('app-first-visit .first-visit')
const way = (page: Page, name: string) => line(page).getByRole('button', { name, exact: true })
const html = (page: Page) => page.locator('html')
const firstName = (page: Page) => tiles(page).first().locator('.title')
const cardName = (page: Page) => page.locator('#bird-dialog-title, #bonus-dialog-title')
/** The cross of a bird's page, of a bonus card's dialog and of the rules question page. */
const cross = (page: Page) => page.locator('app-card-page-bar button.close, app-bonus-card-detail button.close, .finder-close')
const open = (page: Page) => page.locator('mat-dialog-container, .cdk-dialog-container')
const rowNames = (page: Page) => rows(page).locator('.name')
/** The birds the puzzle's box lists for what is typed, each as the list prints it. */
const listed = (page: Page) => page.locator('#daily-options li[role=option]')
/** The address without the site's own start: `card/182`, `?lang=en`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')
const kept = async (context: BrowserContext) => Object.fromEntries((await context.cookies()).map(cookie => [cookie.name, cookie.value]))

/** The language files a page asks for, in the order it asks: `de.json`. */
function languageFiles(page: Page): string[] {
  const asked: string[] = []
  page.on('request', request => {
    const file = /\/assets\/data\/i18n\/([^?]+)/.exec(request.url())
    if (file) asked.push(file[1])
  })
  return asked
}

/** What was asked for has arrived and is drawn: a language file that was on its way is on the page. */
async function settled(page: Page) {
  await page.waitForLoadState('networkidle')
  await drawn(page)
}

/**
 * The site at `path`, in a browser that asks for `wanted`: with the made-up list, or as it is built
 * (`list: null`). The page's clock is held at the day the puzzle's tests play. Answers the language
 * files the page asks for from here on.
 */
async function arrive(page: Page, path: string, { wanted = GERMAN_BROWSER, list = LIST as typeof LIST | null } = {}) {
  await page.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), wanted)
  const made = list ? await withLanguages(page, list) : null
  const asked = languageFiles(page)
  await page.clock.install({ time: at() })
  await page.goto(path)
  await settled(page)
  if (made)
    expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
  await newcomer(page)
  return asked
}

/** A newcomer to the puzzle is shown how to play: the sheet is closed, as a player closes it. */
async function newcomer(page: Page) {
  if (await helpSheet(page).count() && await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open))
    await helpSheet(page).locator('button').last().click()
}

async function inGerman(page: Page) {
  await expect(html(page)).toHaveAttribute('lang', 'de')
  await expect(firstName(page)).toHaveText(FIRST_IN_GERMAN)
}

async function inEnglish(page: Page) {
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await expect(firstName(page)).toHaveText(FIRST_IN_ENGLISH)
}

/** The list is seen as a first visit to the list is: in German, with the line and its two ways. */
async function listWithItsLine(page: Page) {
  await expect(open(page)).toHaveCount(0)
  await inGerman(page)
  await expect(line(page).locator('p')).toHaveText(SENTENCE)
  await expect(line(page).getByRole('button')).toHaveText(['English', 'Keep German'])
  await expect(languageName(page)).toHaveText('Deutsch')
}

/** What a page shows of its language: the name it draws, by the kind of page. */
async function shown(page: Page, path: string): Promise<string> {
  if (path.startsWith('birdle')) {
    await guessBox(page).fill('osprey')
    await expect(listed(page).first()).toBeVisible()
    const first = (await listed(page).first().innerText()).replace(/\s+/g, ' ').trim()
    await guessBox(page).fill('')
    return first
  }
  if (path.startsWith('card')) {
    await expect(cardName(page)).toHaveCount(1)
    return (await cardName(page).textContent()).trim()
  }
  // The rules question page lies over the list: the list behind it says the language.
  await expect(page.locator('.cdk-dialog-container')).toHaveCount(1)
  return (await firstName(page).textContent()).trim()
}

// The pages off the list: the puzzle, a bird's page, a bonus card and, while the site has it, the rules question page.
const PAGES = ['birdle', BIRD.path, BONUS.path, ...(RULES_PAGE ? ['rulings'] : [])]
// What `shown` answers on each of them. The puzzle's list prints a bird's English name after its own.
const IN_ENGLISH = ['Osprey', BIRD.english, BONUS.english, FIRST_IN_ENGLISH].slice(0, PAGES.length)
const IN_GERMAN = ['Fischadler Osprey', BIRD.german, BONUS.german, FIRST_IN_GERMAN].slice(0, PAGES.length)
/** Those pages in words, for a test's name. */
const OFF_THE_LIST = `the puzzle, a bird's page${RULES_PAGE ? ', a bonus card and the rules question page' : ' and a bonus card'}`
const NO_RULES_PAGE = 'the site has no rules question page (src/app/store/rules-page.ts)'

test.describe('a first visit that opens off the list, in a browser whose language the site shows by itself', () => {
  test('on the daily puzzle is English: the birds by their English names, and no language file asked for', async ({ page, context }) => {
    const asked = await arrive(page, 'birdle')

    await expect(html(page)).toHaveAttribute('lang', 'en')
    expect(await shown(page, 'birdle')).toBe('Osprey')
    const [wrong] = wrongGuesses(1)
    await guess(page, wrong)
    await expect(rowNames(page)).toHaveText([wrong])
    // The puzzle is drawn in the place of the list's form: the page has no line and no picker.
    await expect(line(page)).toHaveCount(0)
    await expect(languageButton(page)).toHaveCount(0)
    expect(asked).toEqual([])
    expect(await kept(context)).toEqual({})
    expect(address(page)).toBe('birdle')
  })

  for (const answered of [false, true]) {
    test(`on a card's own address is English, a bird's page and a bonus card's dialog, with the cookie question ${answered ? 'answered' : 'unanswered'}`, async ({ page, context, baseURL }) => {
      if (answered) await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
      const asked = await arrive(page, BIRD.path)

      await expect(html(page)).toHaveAttribute('lang', 'en')
      expect(await shown(page, BIRD.path)).toBe(BIRD.english)
      // The line is not on the page while the page is English, and the picker is among the list's filters, under the card.
      await expect(line(page)).toHaveCount(0)
      await expect(banner(page)).toHaveCount(answered ? 0 : 1)

      await page.goto(BONUS.path)
      await settled(page)
      await expect(html(page)).toHaveAttribute('lang', 'en')
      expect(await shown(page, BONUS.path)).toBe(BONUS.english)
      expect(asked).toEqual([])
      expect(await kept(context)).toEqual(answered ? { consent: 'denied' } : {})
      expect(address(page)).toBe(BONUS.path)
    })
  }

  test('on the rules question page is English, and so is the list behind it', async ({ page }) => {
    test.skip(!RULES_PAGE, NO_RULES_PAGE)
    const asked = await arrive(page, 'rulings')

    await expect(html(page)).toHaveAttribute('lang', 'en')
    expect(await shown(page, 'rulings')).toBe(FIRST_IN_ENGLISH)
    await expect(line(page)).toHaveCount(0)
    expect(asked).toEqual([])
    expect(address(page)).toBe('rulings')
  })

  // Without the page its address shows the list at the list's own address, so the visit opens
  // on the list: nothing is held back, and the line and the picker are in reach.
  test('at the address the rules question page had, while the site has no such page, is a first visit to the list: the browser\'s language with its line', async ({ page, context }) => {
    test.skip(RULES_PAGE, 'the site has the rules question page: the test before this one runs')
    const asked = await arrive(page, 'rulings')

    await listWithItsLine(page)
    await expect(banner(page)).toBeVisible()
    expect(asked).toEqual(['de.json'])
    expect(await kept(context)).toEqual({})
    expect(address(page)).toBe('')
  })

  test('is shown the browser\'s language when the card is closed: the list with its line, and the language file asked for then', async ({ page, context }) => {
    const asked = await arrive(page, BIRD.path)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)
    expect(asked).toEqual([])

    await cross(page).click()

    await listWithItsLine(page)
    await expect(banner(page)).toBeVisible()
    expect(asked).toEqual(['de.json'])
    // Seeing the list is no choice: nothing is kept and the address says nothing.
    expect(await kept(context)).toEqual({})
    expect(address(page)).toBe('')

    // From here on the page view is as one that opened on the list: a card from it is German.
    await tiles(page).first().click()
    await expect(cardName(page)).toHaveText(FIRST_IN_GERMAN)
    await expect(html(page)).toHaveAttribute('lang', 'de')
    await page.keyboard.press('Escape')
    await listWithItsLine(page)
    expect(asked).toEqual(['de.json'])
  })

  test('with the question answered is shown it in the same way, and no language is kept: seeing the list is no choice', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    const asked = await arrive(page, BIRD.path)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)

    await cross(page).click()

    await listWithItsLine(page)
    await expect(banner(page)).toHaveCount(0)
    expect(await kept(context)).toEqual({ consent: 'denied' })
    expect(address(page)).toBe('')
    // The list loaded again is a first visit to the list, as it always was.
    await page.reload()
    await listWithItsLine(page)
    expect(await kept(context)).toEqual({ consent: 'denied' })
    expect(asked).toEqual(['de.json', 'de.json'])
  })

  test(`is shown it when a bonus card is closed with Escape${RULES_PAGE ? ', and when the rules question page is closed' : ''}`, async ({ page }) => {
    const asked = await arrive(page, BONUS.path)
    expect(await shown(page, BONUS.path)).toBe(BONUS.english)
    await page.keyboard.press('Escape')
    await listWithItsLine(page)
    expect(asked).toEqual(['de.json'])
    // The rules question page lies over the list as a card does, while the site has it.
    if (!RULES_PAGE) return

    await page.goto('rulings')
    await settled(page)
    expect(await shown(page, 'rulings')).toBe(FIRST_IN_ENGLISH)
    await cross(page).click()
    await listWithItsLine(page)
    expect(asked).toEqual(['de.json', 'de.json'])
  })

  test('goes from the puzzle to the list and back: the list is German with its line, and the puzzle after it names its birds in German', async ({ page, context }) => {
    const asked = await arrive(page, 'birdle')
    const guessed = wrongGuesses(2)
    for (const name of guessed)
      await guess(page, name)
    // The newest guess is the first row.
    const board = [...guessed].reverse()
    await expect(rowNames(page)).toHaveText(board)
    expect(asked).toEqual([])

    // The puzzle's link to the list.
    await page.locator('app-daily-page a.back').click()
    await listWithItsLine(page)
    expect(asked).toEqual(['de.json'])
    expect(address(page)).toBe('')

    // The list's link to the puzzle: the game is as it was left, under the names of the language.
    await page.locator('app-daily-link a').click()
    await expect(rowNames(page)).toHaveText(board.map(inGermanFile))
    await expect(html(page)).toHaveAttribute('lang', 'de')
    expect(await shown(page, 'birdle')).toBe('Fischadler Osprey')

    // Back to the list, and Back again to the puzzle's entry as the visit opened it.
    await page.goBack()
    await listWithItsLine(page)
    await page.goBack()
    await expect(rowNames(page)).toHaveText(board.map(inGermanFile))
    await expect(html(page)).toHaveAttribute('lang', 'de')
    expect(asked).toEqual(['de.json'])
    expect(await kept(context)).toEqual({})
  })

  test('starts again in English with a reload off the list: nothing is kept that says the list was seen', async ({ page, context }) => {
    const asked = await arrive(page, 'birdle')
    const [wrong] = wrongGuesses(1)
    await guess(page, wrong)
    await page.locator('app-daily-page a.back').click()
    await listWithItsLine(page)

    // A card from the list, loaded again: a page view that opens on a card.
    await tiles(page).first().click()
    await expect(cardName(page)).toHaveText(FIRST_IN_GERMAN)
    await page.reload()
    await settled(page)
    await expect(cardName(page)).toHaveText(FIRST_IN_ENGLISH)
    await expect(html(page)).toHaveAttribute('lang', 'en')
    expect(await kept(context)).toEqual({})
    // Its cross leads to the list it was opened from, which is seen once more.
    await cross(page).click()
    await listWithItsLine(page)

    // The puzzle, loaded again: English, with the game as it was.
    await page.locator('app-daily-link a').click()
    await expect(rowNames(page)).toHaveText([inGermanFile(wrong)])
    await page.reload()
    await settled(page)
    await expect(rowNames(page)).toHaveText([wrong])
    await expect(html(page)).toHaveAttribute('lang', 'en')
    expect(asked).toEqual(['de.json', 'de.json'])
  })

  test('taps "English" on the list that is seen after a card: a pick, as on a first visit to the list', async ({ page, context }) => {
    await arrive(page, BIRD.path)
    await cross(page).click()
    await listWithItsLine(page)

    await way(page, 'English').click()

    await inEnglish(page)
    await expect(line(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('?lang=en')
    expect(await kept(context)).toEqual({})
  })

  test('taps "Keep German" there: the address says it, and a card loaded again is German', async ({ page, context }) => {
    await arrive(page, BIRD.path)
    await cross(page).click()
    await listWithItsLine(page)

    await way(page, 'Keep German').click()

    await expect(line(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('?lang=de')
    await tiles(page).first().click()
    await expect(cardName(page)).toHaveText(FIRST_IN_GERMAN)
    await page.reload()
    await settled(page)
    await expect(cardName(page)).toHaveText(FIRST_IN_GERMAN)
    await expect(html(page)).toHaveAttribute('lang', 'de')
    expect(await kept(context)).toEqual({})
  })

  test('opens a card\'s address with filters alone: the card is English, and the list behind it is German with the filters once it is seen', async ({ page }) => {
    const asked = await arrive(page, `${BIRD.path}?nest=platform`)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)
    expect(asked).toEqual([])

    await cross(page).click()

    await expect(open(page)).toHaveCount(0)
    await expect(html(page)).toHaveAttribute('lang', 'de')
    await expect(line(page).locator('p')).toHaveText(SENTENCE)
    expect(address(page)).toBe('?nest=platform')
    expect(asked).toEqual(['de.json'])
  })

  test('opens a card\'s address with a search text: English on the card and on the list, as a link with a text always was', async ({ page }) => {
    const asked = await arrive(page, `${BIRD.path}?find=osprey`)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)

    await cross(page).click()

    await expect(open(page)).toHaveCount(0)
    await expect(firstName(page)).toHaveText(BIRD.english)
    await settled(page)
    await expect(html(page)).toHaveAttribute('lang', 'en')
    await expect(line(page)).toHaveCount(0)
    expect(address(page)).toBe('?find=osprey')
    expect(asked).toEqual([])
  })
})

test.describe('a visitor who has said which language they want is followed on every page', () => {
  for (const [choice, names] of [['de', IN_GERMAN], ['en', IN_ENGLISH]] as const) {
    test(`a choice that is kept, ${choice === 'de' ? 'German' : 'English'}: ${OFF_THE_LIST}`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: choice, url: baseURL }])
      const asked = await arrive(page, PAGES[0])

      for (const [index, path] of PAGES.entries()) {
        if (index) {
          await page.goto(path)
          await settled(page)
        }
        await expect(html(page), path).toHaveAttribute('lang', choice)
        expect(await shown(page, path), path).toBe(names[index])
        await expect(line(page), path).toHaveCount(0)
      }
      expect(asked).toEqual(choice === 'de' ? PAGES.map(() => 'de.json') : [])
      expect(await kept(context)).toEqual({ consent: 'denied', language: choice })
    })
  }

  test(`a language the address names: ${OFF_THE_LIST}`, async ({ page, context }) => {
    const asked = await arrive(page, `${PAGES[0]}?lang=de`)

    for (const [index, path] of PAGES.entries()) {
      if (index) {
        await page.goto(`${path}?lang=de`)
        await settled(page)
      }
      await expect(html(page), path).toHaveAttribute('lang', 'de')
      expect(await shown(page, path), path).toBe(IN_GERMAN[index])
    }
    expect(asked).toEqual(PAGES.map(() => 'de.json'))
    expect(await kept(context)).toEqual({})
  })

  test('German named by a card\'s address, with the question answered: the address goes plain, as it did when the browser\'s language was shown there', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    const asked = await arrive(page, `${BIRD.path}?lang=de`)

    expect(await shown(page, BIRD.path)).toBe(BIRD.german)
    // German is this visitor's own language, the browser's: nothing is held back, so the address
    // need not say it, and the list behind the card is German with no line, because the address named it.
    await expect.poll(() => address(page)).toBe(BIRD.path)
    await cross(page).click()
    await expect(open(page)).toHaveCount(0)
    await inGerman(page)
    await expect(line(page)).toHaveCount(0)
    expect(address(page)).toBe('')
    expect(asked).toEqual(['de.json'])
    expect(await kept(context)).toEqual({ consent: 'denied' })
  })

  test('English named by the address of a card, with the question answered, is English on the list behind it too, with no line', async ({ page, context, baseURL }) => {
    // With the question answered the address says the language only because the view is not in the
    // visitor's own: a page view that held German back here would let the address go plain, and the
    // list would then be German.
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    const asked = await arrive(page, `${BIRD.path}?lang=en`)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)
    await expect.poll(() => address(page)).toBe(`${BIRD.path}?lang=en`)

    await cross(page).click()

    await inEnglish(page)
    await settled(page)
    await expect(html(page)).toHaveAttribute('lang', 'en')
    await expect(line(page)).toHaveCount(0)
    expect(address(page)).toBe('?lang=en')
    expect(asked).toEqual([])
    expect(await kept(context)).toEqual({ consent: 'denied' })
  })
})

test.describe('a browser whose language is offered and not shown by itself', () => {
  test('gets English off the list and the offer on the list, as it always did', async ({ page }) => {
    const asked = await arrive(page, BIRD.path, { wanted: ['ar-EG', 'en-US'] })
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)

    await cross(page).click()

    await inEnglish(page)
    await expect(line(page).locator('p')).toHaveText(OFFER)

    await page.goto('birdle')
    await settled(page)
    await newcomer(page)
    expect(await shown(page, 'birdle')).toBe('Osprey')
    await page.locator('app-daily-page a.back').click()
    await inEnglish(page)
    await expect(line(page).locator('p')).toHaveText(OFFER)
    expect(asked).toEqual([])
  })
})

// What a browser that asks for one of the site's languages gets off the list today. Which language
// is shown by itself, offered or only listed is said by name in test/languages-today.json, so a
// language that changes its state changes its line there and no line here: a test is made for the
// first language of the list of each kind that the list has a language of.
test.describe('the build as it is', () => {
  /** Each page that is off the list, in a browser that asks for `code`: English. Answers the language files asked for. */
  async function offTheList(page: Page, code: string) {
    const asked = await arrive(page, PAGES[0], { wanted: [code, 'en'], list: null })
    for (const [index, path] of PAGES.entries()) {
      if (index) {
        await page.goto(path)
        await settled(page)
      }
      await expect(html(page), path).toHaveAttribute('lang', 'en')
      expect(await shown(page, path), path).toBe(IN_ENGLISH[index])
    }
    return asked
  }
  /** A sentence of the line as the build's file of the language has it, or in English where it has none. */
  const said = (code: string, text: string, language: { name: string, english: string }) => {
    const translated = JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${code}.json`), 'utf8')).other[text]?.Translated?.trim()
    return (translated || text).replace('{language}', translated ? language.name : language.english)
  }

  const onlyListed = firstWith('english')
  if (onlyListed) {
    test(`is English on every page for a browser that asks for ${onlyListed.english} (${onlyListed.code}), which is only listed`, async ({ page, context }) => {
      const asked = await offTheList(page, onlyListed.code)
      // The list, when it is seen: English, and no line.
      await cross(page).click()
      await inEnglish(page)
      await settled(page)
      await expect(html(page)).toHaveAttribute('lang', 'en')
      await expect(line(page)).toHaveCount(0)
      expect(asked).toEqual([])
      expect(await kept(context)).toEqual({})
    })
  }

  const offered = firstWith('offered')
  if (offered) {
    test(`is English on every page for a browser that asks for ${offered.english} (${offered.code}), and the list that is seen offers the language`, async ({ page, context }) => {
      const asked = await offTheList(page, offered.code)
      // The list, when it is seen: English, with the line that offers the language in its own sentence.
      await cross(page).click()
      await inEnglish(page)
      await settled(page)
      await expect(line(page)).toHaveAttribute('lang', offered.code)
      await expect(line(page).locator('p')).toHaveText(offered.offer)
      expect(asked).toEqual([])
      expect(await kept(context)).toEqual({})
    })
  }

  const byItself = firstWith('shown')
  if (byItself) {
    test(`is English off the list for a browser that asks for ${byItself.english} (${byItself.code}), and the list that is seen is shown in it with its line`, async ({ page, context }) => {
      const asked = await offTheList(page, byItself.code)
      expect(asked).toEqual([])

      // The list, when it is seen: the language, with the line that says so, and its file asked for then.
      await cross(page).click()
      await expect(open(page)).toHaveCount(0)
      await expect(html(page)).toHaveAttribute('lang', byItself.code)
      await settled(page)
      await expect(line(page).locator('p')).toHaveText(said(byItself.code, 'Shown in {language}, the language of your browser.', byItself))
      await expect(line(page).getByRole('button')).toHaveText(['English', said(byItself.code, 'Keep {language}', byItself)])
      await expect(languageName(page)).toHaveText(byItself.name)
      expect(asked).toEqual([`${byItself.code}.json`])
      // Seeing the list is no choice: nothing is kept and the address says nothing.
      expect(await kept(context)).toEqual({})
      expect(address(page)).toBe('')
    })
  }
})

// The line arrives on a list that was English a moment ago, beside the cookie question: each of
// them, and everything beside them, has to take its own presses.
const SIZES: [number, number][] = [[1280, 800], [1000, 800], [390, 844]]
for (const [width, height] of SIZES) {
  test(`with the question unanswered, the line of a list that is seen after a card and everything beside it take their own presses at ${width}x${height}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width < 600), 'a phone\'s size in the phone project, the desktop\'s in the desktop project')
    await page.setViewportSize({ width, height })
    await arrive(page, BIRD.path)
    await cross(page).click()
    await listWithItsLine(page)
    await expect(banner(page)).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    // (The language picker's button is not beside the line: it stands in the filters, and is
    // pressed there at the end of this test.)
    const presses = await pressesMissed(page, 'app-first-visit .way, app-consent button, .list-links a')
    expect(presses.tried).toBeGreaterThanOrEqual(3 * 5)
    expect(presses.missed).toEqual([])

    const boxes = await page.evaluate(() => {
      const box = (selector: string) => {
        const { left, right, top, bottom } = document.querySelector(selector).getBoundingClientRect()
        return { left, right, top, bottom }
      }
      return {
        line: box('app-first-visit .first-visit'),
        question: box('app-consent mat-card'),
        cards: box('.card-grid'),
        wide: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    const apart = boxes.line.right <= boxes.question.left || boxes.line.bottom <= boxes.question.top
      || boxes.question.right <= boxes.line.left || boxes.question.bottom <= boxes.line.top
    expect(apart, 'the line and the question lie apart').toBe(true)
    expect(boxes.line.left).toBeGreaterThanOrEqual(0)
    expect(boxes.line.right).toBeLessThanOrEqual(boxes.wide)
    expect(boxes.line.bottom, 'the line ends above the cards').toBeLessThanOrEqual(boxes.cards.top)
    expect(boxes.overflow).toBe(0)

    // The picker is in reach on this list as on any: among the filters, once they are open.
    await openFilters(page)
    await expect(languageName(page)).toHaveText('Deutsch')
    const picker = await pressesMissed(page, 'app-language-picker .language-button')
    expect(picker.tried).toBe(3)
    expect(picker.missed).toEqual([])
    await expect(banner(page)).toHaveCount(1)
  })
}

// Nothing new reaches Analytics: nothing at all before an answer and after Decline, and after
// Accept the language it was always told (English until the visitor picks or keeps one), no
// address with a language in it and no change of the address.
test.describe('what Analytics is told of a first visit that opens off the list', () => {
  /** A visitor of the stand-in's own browser, with the made-up list and a German browser. */
  async function german(browser: Parameters<typeof visitor>[0], baseURL: string, consent?: 'granted' | 'denied') {
    const told = await visitor(browser, baseURL, consent, ZONE)
    await told.context.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), GERMAN_BROWSER)
    await withLanguages(told.context, LIST)
    return told
  }

  test('is nothing at all before an answer and after Decline: a card, the list when it is seen, the puzzle, a reload', async ({ browser, baseURL }) => {
    const told = await german(browser, baseURL)
    const page = told.page
    await page.goto(BIRD.path)
    await settled(page)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)
    await cross(page).click()
    await listWithItsLine(page)
    await page.locator('app-daily-link a').click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await page.reload()
    await settled(page)
    await expect(html(page)).toHaveAttribute('lang', 'en')
    expect(told.attempts).toEqual([])

    await newcomer(page)
    await page.locator('app-consent button.choice').nth(1).click()
    await page.locator('app-daily-page a.back').click()
    await listWithItsLine(page)
    await page.goto(BIRD.path)
    await settled(page)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)
    expect(told.attempts).toEqual([])
    await leave(told)
  })

  test('after Accept is the language it was always told, English until a pick, with no language in any address', async ({ browser, baseURL }) => {
    const told = await german(browser, baseURL, 'granted')
    const page = told.page
    await page.goto(BIRD.path)
    await settled(page)
    expect(await shown(page, BIRD.path)).toBe(BIRD.english)
    await expect.poll(() => events(told)).toEqual(['page_view'])

    // The list is seen, in German: a card opened from it is an event, and still told as English.
    await cross(page).click()
    await listWithItsLine(page)
    await tiles(page).first().click()
    await expect(cardName(page)).toHaveText(FIRST_IN_GERMAN)
    await expect.poll(() => events(told).length).toBe(2)
    await page.keyboard.press('Escape')
    await listWithItsLine(page)
    // "Keep German" is a pick: from here on Analytics is told German.
    await way(page, 'Keep German').click()
    await expect(line(page)).toHaveCount(0)
    await tiles(page).first().click()
    await expect(cardName(page)).toHaveText(FIRST_IN_GERMAN)
    await expect.poll(() => events(told).length).toBe(3)
    await page.waitForLoadState('networkidle')

    expect(told.hits.map(hit => hit.get('ul')), 'the language of each hit').toEqual(['en', 'en', 'de'])
    expect(heard(told.hits), 'changes of the address the stand-in heard of').toEqual([])
    for (const url of told.attempts)
      expect(decodeURIComponent(url), 'a request to an analytics host').not.toMatch(/[?&]lang=/)
    for (const referrer of told.referrers)
      expect(referrer, 'the Referer header of a request to an analytics host').not.toContain('?')
    for (const hit of told.hits)
      expect(hit.get('dl'), `the address of ${hit.get('en')}`).not.toContain('?')
    await leave(told)
  })
})
