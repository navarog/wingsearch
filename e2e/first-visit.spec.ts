import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { events, heard, leave, visitor } from './analytics-stand-in'
import { test, expect, tiles, birdTile, languageButton, languageName, openFilters, pickLanguage, pressesMissed } from './fixtures'
import { LISTED, TODAY } from './languages-today'
import { manyLanguages, withLanguages } from './made-up-languages'
import { workbookOnly } from './workbook-only'

// A first visit and its language. Without a choice the site goes by the browser's languages: a
// language that has shipped with a printed edition or a reader behind it is shown by itself, with
// one line that says so and the way to English; any other shipped language is offered in one line
// while the page stays English; a language that is only listed is neither. And what is remembered:
// a choice, English like any other, in the `language` cookie once the cookie question has an
// answer, and in the address until then.
//
// Which of the site's own languages is of which kind today changes a language at a time, so these
// tests show the build with a list of their own (made-up-languages.ts): German shipped, which has
// an edition behind it; Arabic shipped as a machine translation, with the sentence that offers it;
// Finnish the same without the sentence. The build has German's files, and the tests read German as
// its workbook alone has it (workbook-only.ts), which has no word of the line; an Arabic or Finnish
// page is the site with an empty language file. The last tests are of the build as it is: what a
// browser that asks for each of the site's languages gets today (test/languages-today.json).

const OFFER = 'هذا الموقع متاح أيضًا بالعربية، بترجمة آلية.'
const LIST = manyLanguages({
  de: { state: 'shipped' },
  ar: { state: 'shipped', offer: OFFER },
  fi: { state: 'shipped' },
})
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
/** The title every page of the list has, in every language. */
const TITLE = /<title>([^<]*)<\/title>/.exec(readFileSync(join(SITE, 'index.html'), 'utf8'))[1]

/** A language file of the build. */
const fileOf = (code: string) => JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${code}.json`), 'utf8'))
/** German as its workbook alone has it, which is what these tests take for German. */
const GERMAN = workbookOnly(fileOf('de'))

const GERMAN_BROWSER = ['de-DE', 'de', 'en']
// The first card of the list, by its name: the lists are sorted by the names of their language.
const FIRST_IN_GERMAN = 'Abbott-Tölpel'
const FIRST_IN_ENGLISH = 'Abbott\'s Booby'

// The cookie question, and its two answers by their place: on a German page its words are German.
const banner = (page: Page) => page.locator('app-consent mat-card')
const answer = (page: Page, which: 'Accept' | 'Decline') => page.locator('app-consent button.choice').nth(which === 'Accept' ? 0 : 1).click()
const line = (page: Page) => page.locator('app-first-visit .first-visit')
const way = (page: Page, name: string) => line(page).getByRole('button', { name, exact: true })
const html = (page: Page) => page.locator('html')
const firstName = (page: Page) => tiles(page).first().locator('.title')
/** The address without the site's own start: `?lang=en`, or nothing. */
const address = (page: Page) => page.url().replace(/^.*\/wingsearch\//, '')
/** What the browser keeps for the site, by name. */
const kept = async (context: BrowserContext) => Object.fromEntries((await context.cookies()).map(cookie => [cookie.name, cookie.value]))

/** The site with the made-up list, in a browser that asks for `wanted`. */
async function arrive(page: Page, wanted: string[], at = './', files: { [code: string]: string } = {}) {
  await page.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), wanted)
  const made = await withLanguages(page, LIST, files)
  await page.goto(at)
  await expect(tiles(page).first()).toBeVisible()
  expect(made.times(), 'the list of languages was put into the site\'s script').toBe(1)
}

/** The page is in German: it says so, and its cards have their German names. */
async function inGerman(page: Page) {
  await expect(html(page)).toHaveAttribute('lang', 'de')
  await expect(firstName(page)).toHaveText(FIRST_IN_GERMAN)
}

async function inEnglish(page: Page) {
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await expect(firstName(page)).toHaveText(FIRST_IN_ENGLISH)
}

test.describe('a browser whose language the site shows by itself', () => {
  test('is shown that language on a first visit, with one line that says so and offers English', async ({ page, context }) => {
    await arrive(page, GERMAN_BROWSER)
    await inGerman(page)
    await expect(line(page)).toHaveAttribute('role', 'status')
    // German has no words for the sentence yet, so it is said in English and says so.
    const sentence = line(page).locator('p')
    await expect(sentence).toHaveText('Shown in German, the language of your browser.')
    await expect(sentence).toHaveAttribute('lang', 'en')
    await expect(line(page).getByRole('button')).toHaveText(['English', 'Keep German'])
    await expect(way(page, 'English')).toHaveAttribute('lang', 'en')
    for (const button of await line(page).getByRole('button').all())
      expect((await button.boundingBox()).height, 'a finger\'s size').toBeGreaterThanOrEqual(44)
    // The picker's button names the language too.
    await expect(languageName(page)).toHaveText('Deutsch')
    // The question is still there to answer, nothing is kept and the address says nothing.
    await expect(banner(page)).toBeVisible()
    expect(await kept(context)).toEqual({})
    expect(address(page)).toBe('')
    // The tab's title is the one every language has.
    expect(await page.title()).toBe(TITLE)
  })

  test('is told so in its own language where the language has the words', async ({ page }) => {
    const german = structuredClone(GERMAN)
    german.other['Shown in {language}, the language of your browser.'] = { Translated: 'Angezeigt auf {language}, der Sprache deines Browsers.' }
    german.other['Keep {language}'] = { Translated: '{language} behalten' }
    await arrive(page, GERMAN_BROWSER, './', { de: JSON.stringify(german) })
    await inGerman(page)
    const sentence = line(page).locator('p')
    await expect(sentence).toHaveText('Angezeigt auf Deutsch, der Sprache deines Browsers.')
    expect(await sentence.getAttribute('lang')).toBeNull()
    await expect(line(page).getByRole('button')).toHaveText(['English', 'Deutsch behalten'])
    expect(await page.title()).toBe(TITLE)
  })

  // The design's table of what is remembered, row by row. Rows one to three are "tap English,
  // reload, still English" in the three states of the cookie question: unanswered, answered after
  // the tap, answered before it.
  test.describe('and taps "English"', () => {
    test('with the question unanswered: nothing is kept, the address carries the pick, and a reload is still English', async ({ page, context }) => {
      await arrive(page, GERMAN_BROWSER)
      await inGerman(page)
      await way(page, 'English').click()
      await inEnglish(page)
      await expect(line(page)).toHaveCount(0)
      await expect.poll(() => address(page)).toBe('?lang=en')
      expect(await kept(context)).toEqual({})

      await page.reload()
      await inEnglish(page)
      await expect(line(page)).toHaveCount(0)
      expect(address(page)).toBe('?lang=en')
      await expect(banner(page)).toBeVisible()
      expect(await kept(context)).toEqual({})
    })

    for (const [which, consent] of [['Decline', 'denied'], ['Accept', 'granted']] as const) {
      test(`then answers the question with ${which} in the same page view: the pick is kept and the address goes plain`, async ({ page, context }) => {
        await arrive(page, GERMAN_BROWSER)
        await way(page, 'English').click()
        await expect.poll(() => address(page)).toBe('?lang=en')
        await answer(page, which)
        await expect.poll(() => address(page)).toBe('')
        expect(await kept(context)).toEqual({ consent, language: 'en' })
        await inEnglish(page)

        await page.reload()
        await inEnglish(page)
        await expect(line(page)).toHaveCount(0)
        expect(address(page)).toBe('')
        expect(await kept(context)).toEqual({ consent, language: 'en' })
      })
    }

    test('after answering the question: the pick is kept at once, the address stays plain, and a link in another language changes nothing kept', async ({ page, context }) => {
      await arrive(page, GERMAN_BROWSER)
      await answer(page, 'Decline')
      // An answer is no choice of a language: the page is still German, with its line.
      await inGerman(page)
      await expect(line(page)).toBeVisible()
      expect(await kept(context)).toEqual({ consent: 'denied' })

      await way(page, 'English').click()
      await inEnglish(page)
      await expect(line(page)).toHaveCount(0)
      expect(address(page)).toBe('')
      expect(await kept(context)).toEqual({ consent: 'denied', language: 'en' })

      await page.reload()
      await inEnglish(page)
      await expect(line(page)).toHaveCount(0)
      expect(address(page)).toBe('')

      // Someone's link in French: French for that view, and English again without it.
      await page.goto('./?lang=fr')
      await expect(html(page)).toHaveAttribute('lang', 'fr')
      await expect(line(page)).toHaveCount(0)
      expect(await kept(context)).toEqual({ consent: 'denied', language: 'en' })
      await page.goto('./')
      await inEnglish(page)
    })

    test('reloads, never answers and comes back by the plain address: the browser\'s language and the line again', async ({ page, context }) => {
      await arrive(page, GERMAN_BROWSER)
      await way(page, 'English').click()
      await expect.poll(() => address(page)).toBe('?lang=en')
      await page.reload()
      await inEnglish(page)

      await page.goto('./')
      await inGerman(page)
      await expect(line(page)).toBeVisible()
      await expect(way(page, 'English')).toBeVisible()
      expect(await kept(context)).toEqual({})
    })
  })

  test.describe('and taps "Keep German"', () => {
    test('with the question unanswered: the address says it, and the line is gone after a reload too', async ({ page, context }) => {
      await arrive(page, GERMAN_BROWSER)
      await inGerman(page)
      await way(page, 'Keep German').click()
      await expect(line(page)).toHaveCount(0)
      await expect.poll(() => address(page)).toBe('?lang=de')
      await inGerman(page)
      expect(await kept(context)).toEqual({})

      await page.reload()
      await inGerman(page)
      await expect(line(page)).toHaveCount(0)
      expect(address(page)).toBe('?lang=de')
      expect(await kept(context)).toEqual({})
    })

    test('after answering the question: German is kept as a choice, and the address stays plain', async ({ page, context }) => {
      await arrive(page, GERMAN_BROWSER)
      await answer(page, 'Decline')
      await way(page, 'Keep German').click()
      await expect(line(page)).toHaveCount(0)
      expect(address(page)).toBe('')
      expect(await kept(context)).toEqual({ consent: 'denied', language: 'de' })

      await page.reload()
      await inGerman(page)
      await expect(line(page)).toHaveCount(0)
    })
  })

  test('picks another language in the picker: that is a choice too, and the line goes', async ({ page, context }) => {
    await arrive(page, GERMAN_BROWSER)
    await expect(line(page)).toBeVisible()
    await pickLanguage(page, 'Français')
    await expect(html(page)).toHaveAttribute('lang', 'fr')
    await expect(line(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('?lang=fr')
    expect(await kept(context)).toEqual({})
  })

  test('opens a link with a search text and no language: the link is read in English, and nothing is said of German', async ({ page }) => {
    // Every link with a search text made until today looks for English words.
    await arrive(page, GERMAN_BROWSER, './?find=osprey')
    await expect(birdTile(page, 'Osprey')).toBeVisible()
    await expect(html(page)).toHaveAttribute('lang', 'en')
    await expect(line(page)).toHaveCount(0)
    await expect(languageName(page)).toHaveText('English')
    expect(address(page)).toBe('?find=osprey')
  })

  test('opens a link with filters and no search text: the link is shown in the browser\'s language, with the line', async ({ page }) => {
    await arrive(page, GERMAN_BROWSER, './?nest=platform')
    await expect(html(page)).toHaveAttribute('lang', 'de')
    await expect(line(page)).toBeVisible()
    expect(address(page)).toBe('?nest=platform')
  })

  test('opens a link that names a language: that language, and no line', async ({ page }) => {
    await arrive(page, GERMAN_BROWSER, './?lang=fr')
    await expect(html(page)).toHaveAttribute('lang', 'fr')
    await expect(line(page)).toHaveCount(0)
  })
})

test.describe('a browser whose language has shipped as a machine translation', () => {
  test('gets the English site and one line that offers the language, in that language', async ({ page, context }) => {
    await arrive(page, ['ar-EG', 'en-US'])
    await inEnglish(page)
    await expect(html(page)).toHaveAttribute('dir', 'ltr')
    // The line says whose words it holds and which way they run.
    await expect(line(page)).toHaveAttribute('role', 'status')
    await expect(line(page)).toHaveAttribute('lang', 'ar')
    await expect(line(page)).toHaveAttribute('dir', 'rtl')
    await expect(line(page).locator('p')).toHaveText(OFFER)
    // One button, and its word is the language's own name.
    await expect(line(page).getByRole('button')).toHaveText(['العربية'])
    await expect(way(page, 'العربية')).toHaveAttribute('lang', 'ar')
    expect((await way(page, 'العربية').boundingBox()).height).toBeGreaterThanOrEqual(44)
    await expect(banner(page)).toBeVisible()
    expect(await kept(context)).toEqual({})
    expect(address(page)).toBe('')

    // The button is a choice: the page is in that language, and the line goes.
    await way(page, 'العربية').click()
    await expect(html(page)).toHaveAttribute('lang', 'ar')
    await expect(html(page)).toHaveAttribute('dir', 'rtl')
    await expect(line(page)).toHaveCount(0)
    await expect.poll(() => address(page)).toBe('?lang=ar')
    expect(await kept(context)).toEqual({})
    expect(await page.title()).toBe(TITLE)
  })

  test('is offered it in English where the list has no sentence in the language', async ({ page }) => {
    await arrive(page, ['fi-FI'])
    await inEnglish(page)
    await expect(line(page).locator('p')).toHaveText('This site is also in Finnish, as a machine translation.')
    // An English sentence on the English page: only the button says another language.
    expect(await line(page).getAttribute('lang')).toBeNull()
    await expect(line(page).getByRole('button')).toHaveText(['suomi'])
    await expect(page.locator('app-root [lang]')).toHaveCount(1)
    await expect(way(page, 'suomi')).toHaveAttribute('lang', 'fi')
  })
})

test.describe('no line is shown', () => {
  test('to a browser set to English', async ({ page }) => {
    await arrive(page, ['en-GB', 'de'])
    await inEnglish(page)
    await expect(line(page)).toHaveCount(0)
    // And nothing of the English page says a language of its own.
    await expect(page.locator('app-root [lang]')).toHaveCount(0)
  })

  test('to a browser whose language is only listed: the site is English, and the language is in the picker', async ({ page }) => {
    await arrive(page, ['pl-PL'])
    await inEnglish(page)
    await expect(line(page)).toHaveCount(0)
    await openFilters(page)
    await languageButton(page).click()
    const polish = page.locator('app-language-picker .rows.yours .row', { hasText: 'Polski' })
    await expect(polish.locator('.partly')).toHaveText('partly translated')
  })
})

// ---- the build as it is ----
//
// What a browser that asks for one of the site's languages gets today, a test a language. Which of
// the three it is, is said by name in test/languages-today.json, so a language that ships changes
// its line there and no line here.
test.describe('on the build as it is', () => {
  /** The build in a browser that asks for `code` and then for English, on a first visit. */
  async function firstVisitOf(page: Page, code: string) {
    await page.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), [code, 'en'])
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
  }
  /** A sentence of the line as the language's file has it, or in English where it has none: its words, and whether they are English. */
  const said = (code: string, text: string, language: { name: string, english: string }) => {
    const translated = fileOf(code).other[text]?.Translated?.trim()
    return { words: (translated || text).replace('{language}', translated ? language.name : language.english), english: !translated }
  }

  for (const language of LISTED.filter(one => one.code !== 'en')) {
    const { firstVisit } = TODAY[language.code]

    if (firstVisit === 'english') {
      test(`to a browser that asks for ${language.english} (${language.code}): the language is only listed, so the site is English and says nothing of it`, async ({ page, context }) => {
        await firstVisitOf(page, language.code)
        await inEnglish(page)
        await expect(line(page)).toHaveCount(0)
        await expect(page.locator('app-root [lang]')).toHaveCount(0)
        expect(await kept(context)).toEqual({})
        expect(address(page)).toBe('')
      })
    }

    if (firstVisit === 'shown') {
      test(`to a browser that asks for ${language.english} (${language.code}): the site is shown in it by itself, with the line that says so`, async ({ page, context }) => {
        await firstVisitOf(page, language.code)
        await expect(html(page)).toHaveAttribute('lang', language.code)
        const shown = said(language.code, 'Shown in {language}, the language of your browser.', language)
        const keep = said(language.code, 'Keep {language}', language)
        const sentence = line(page).locator('p')
        await expect(sentence).toHaveText(shown.words)
        expect(await sentence.getAttribute('lang')).toBe(shown.english ? 'en' : null)
        await expect(line(page).getByRole('button')).toHaveText(['English', keep.words])
        await expect(languageName(page)).toHaveText(language.name)
        // Nothing is kept and the address says nothing: the visitor has not chosen.
        await expect(banner(page)).toBeVisible()
        expect(await kept(context)).toEqual({})
        expect(address(page)).toBe('')
        // The way back to English is one press, and it is kept in the address until the question is answered.
        await way(page, 'English').click()
        await inEnglish(page)
        await expect(line(page)).toHaveCount(0)
        await expect.poll(() => address(page)).toBe('?lang=en')
      })
    }

    if (firstVisit === 'offered') {
      test(`to a browser that asks for ${language.english} (${language.code}): the site is English and offers the language in its own sentence`, async ({ page, context }) => {
        await firstVisitOf(page, language.code)
        await inEnglish(page)
        expect(language.offer, 'the sentence of the list').toBeTruthy()
        await expect(line(page)).toHaveAttribute('lang', language.code)
        await expect(line(page).locator('p')).toHaveText(language.offer)
        await expect(line(page).getByRole('button')).toHaveText([language.name])
        await expect(banner(page)).toBeVisible()
        expect(await kept(context)).toEqual({})
        expect(address(page)).toBe('')
        // One press shows the site in the language.
        await way(page, language.name).click()
        await expect(html(page)).toHaveAttribute('lang', language.code)
        await expect(line(page)).toHaveCount(0)
      })
    }
  }
})

// The line stands in the row under the search panel: beside the cookie question on a wide window,
// before it on a phone, and never under it.
const SIZES: [number, number][] = [[1280, 800], [1000, 800], [390, 844]]
const KINDS: [string, string[], string][] = [
  ['the line of a language shown by itself', GERMAN_BROWSER, 'de'],
  ['the line that offers a language', ['ar-EG'], 'en'],
]
for (const [width, height] of SIZES) {
  for (const [kind, wanted, shown] of KINDS) {
    test(`with the question unanswered, ${kind} and everything beside it take their own presses at ${width}x${height}`, async ({ page, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s size in the phone project, the desktop\'s in the desktop project')
      await page.setViewportSize({ width, height })
      await arrive(page, wanted)
      await expect(html(page)).toHaveAttribute('lang', shown)
      await expect(line(page)).toBeVisible()
      await expect(banner(page)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)

      // (The language picker's button is not beside the line: it stands in the filters, and
      // language-picker.spec.ts presses it there with the question unanswered.)
      const presses = await pressesMissed(page, 'app-first-visit .way, app-consent button, .list-links a')
      // The least there is beside a line, each pressed at three points: one way of the line, the
      // question's two buttons and the links of the row under the form, which are the puzzle's and,
      // while the site has that page, the rules question page's before it.
      expect(presses.tried).toBeGreaterThanOrEqual(3 * (RULES_PAGE ? 5 : 4))
      expect(presses.missed).toEqual([])

      // The line and the question share no room, the line is whole inside the window, and the page
      // does not scroll sideways for it.
      const boxes = await page.evaluate(() => {
        const box = (selector: string) => { const b = document.querySelector(selector).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom } }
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
      await expect(banner(page)).toHaveCount(1)
    })
  }
}

// From 850px the line stands in the room the panel keeps under it, so the list does not move when
// the line goes.
for (const answered of [false, true]) {
  test(`the list stays where it is when the line goes, with the question ${answered ? 'answered' : 'unanswered'}`, async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile, 'on a phone the line is in the flow, and the list follows it')
    if (answered) await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
    await arrive(page, GERMAN_BROWSER)
    await inGerman(page)
    await expect(line(page)).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const top = () => page.locator('.card-grid').evaluate(grid => grid.getBoundingClientRect().top)
    const before = await top()
    await way(page, 'Keep German').click()
    await expect(line(page)).toHaveCount(0)
    expect(await top()).toBeCloseTo(before, 0)
  })
}

// Nothing new reaches Analytics: nothing at all before an answer and after Decline, and after
// Accept no address with a language in it, no change of the address heard, and one title.
test.describe('what Analytics is told of a first visit\'s language', () => {
  /** A visitor of the stand-in's own browser, with the made-up list and a German browser. */
  async function german(browser: Parameters<typeof visitor>[0], baseURL: string, consent?: 'granted' | 'denied') {
    const told = await visitor(browser, baseURL, consent)
    await told.context.addInitScript(languages => Object.defineProperty(navigator, 'languages', { get: () => languages }), GERMAN_BROWSER)
    await withLanguages(told.context, LIST)
    return told
  }

  test('is nothing at all before an answer and after Decline: the line, its buttons, the picker, a reload', async ({ browser, baseURL }) => {
    const told = await german(browser, baseURL)
    const page = told.page
    await page.goto('./')
    await inGerman(page)
    await way(page, 'English').click()
    await inEnglish(page)
    await pickLanguage(page, 'Deutsch')
    await inGerman(page)
    await page.reload()
    await inGerman(page)
    await page.waitForLoadState('networkidle')
    expect(told.attempts).toEqual([])

    await answer(page, 'Decline')
    await pickLanguage(page, 'English')
    await inEnglish(page)
    await page.reload()
    await inEnglish(page)
    await page.waitForLoadState('networkidle')
    expect(told.attempts).toEqual([])
    await leave(told)
  })

  test('after Accept has no address with a language in it, hears of no change of the address, and has one title', async ({ browser, baseURL }) => {
    const told = await german(browser, baseURL)
    const page = told.page
    await page.goto('./')
    await inGerman(page)
    // A pick before the answer rides in the address.
    await way(page, 'Keep German').click()
    await expect.poll(() => address(page)).toBe('?lang=de')
    await answer(page, 'Accept')
    await expect.poll(() => events(told)).toEqual(['page_view'])
    await expect.poll(() => address(page)).toBe('')
    await pickLanguage(page, 'English')
    await inEnglish(page)
    await page.goto('./?lang=fr')
    await expect(html(page)).toHaveAttribute('lang', 'fr')
    await expect.poll(() => events(told).filter(name => name === 'page_view').length).toBe(2)
    await page.waitForLoadState('networkidle')

    expect(heard(told.hits), 'changes of the address the stand-in heard of').toEqual([])
    for (const url of told.attempts)
      expect(decodeURIComponent(url), 'a request to an analytics host').not.toMatch(/[?&]lang=/)
    for (const referrer of told.referrers)
      expect(referrer, 'the Referer header of a request to an analytics host').not.toContain('?')
    for (const hit of told.hits)
      expect(hit.get('dl'), `the address of ${hit.get('en')}`).not.toContain('?')
    // The title does not follow the language: German, English and French pages have the one.
    expect([...new Set(told.hits.map(hit => hit.get('dt')))]).toEqual([TITLE])
    await leave(told)
  })
})
