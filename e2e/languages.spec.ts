import { Locator } from '@playwright/test'
import { test, expect, tiles, birdTile, searchBox, openFilters, pickLanguage } from './fixtures'
import { PUZZLE, PUZZLE_ROW, QUESTION, SAYS } from './count-lines'
import { workbookFile, workbooksAlone } from './workbook-only'

// The languages, in a browser. The page says which language it is shown in (`<html lang>` and
// `<html dir>`), and what is English inside another language says so of itself. A link and a cookie
// from before Danish and Japanese took the codes browsers know them by still show their language:
// the site wrote `dk` and `jp` for years, into links people have kept and into a cookie that lasts
// 180 days.
//
// What is English inside another language is shown with a language as its workbook has it
// (workbook-only.ts): German lacks the search field's label there and Turkish the words under a
// slider, whatever a translation run has added to either since.

/** The language file a visit asked for, by its name: `de.json`. */
const languageFiles = (requests: string[]) =>
  requests.filter(url => /\/assets\/data\/i18n\//.test(url)).map(url => new URL(url).pathname.split('/').pop())

/**
 * The sentences of the cookie question's line about the count that the German file has no words
 * for, as this build shows them: in English. The line's sentences are rows of their own, and a
 * build says the ones its two count lines switch on (count-lines.ts), so this follows the file
 * and the build: it is no sentence on a site that counts nothing, and none once German has them all.
 */
function englishInTheGermanQuestion(): string[] {
  const { other } = workbookFile('de')
  return SAYS.sentences.filter(sentence => {
    const row = sentence === PUZZLE ? PUZZLE_ROW : sentence
    const translated = other[row]?.Translated
    // A translation that has lost the place of the puzzle's name is not used.
    return !translated || translated.includes('{name}') !== row.includes('{name}')
  })
}

test('the page says which language it is shown in, and marks what is English inside another one', async ({ page, context }) => {
  await workbooksAlone(context, 'de')
  const html = page.locator('html')
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(html).toHaveAttribute('lang', 'en')
  await expect(html).toHaveAttribute('dir', 'ltr')
  // On the English site nothing says its own language: the page has said it for everything.
  await expect(page.locator('app-root [lang]')).toHaveCount(0)

  await pickLanguage(page, 'Deutsch')
  await expect(html).toHaveAttribute('lang', 'de')
  await expect(html).toHaveAttribute('dir', 'ltr')
  // What the German file has is German and unmarked: the cookie question and the cards' names.
  // Of the question, the one thing German can lack is a sentence about the count, and each such
  // sentence says for itself that it is English.
  await expect(page.locator('app-consent')).not.toContainText(QUESTION)
  const english = englishInTheGermanQuestion()
  const marked = page.locator('app-consent [lang]')
  await expect(marked).toHaveCount(english.length)
  const says = await marked.evaluateAll(all =>
    all.map(element => [element.textContent.trim(), element.getAttribute('lang'), element.getAttribute('dir')]))
  expect(says).toEqual(english.map(sentence => [sentence, 'en', 'ltr']))
  await expect(tiles(page).first().locator('app-bird-card .title')).not.toBeEmpty()
  await expect(tiles(page).first().locator('app-bird-card .title [lang]')).toHaveCount(0)
  // What it has not is shown in English, and says so.
  await expect(page.locator('[lang="en"][dir="ltr"]', { hasText: /^\s*Search birds and bonus cards\s*$/ }).first()).toBeAttached()

  await pickLanguage(page, 'English')
  await expect(html).toHaveAttribute('lang', 'en')
  await expect(page.locator('app-root [lang]')).toHaveCount(0)
})

test('a link from before Japanese was `ja` opens in Japanese', async ({ page, guard }) => {
  // The Common Emerald Dove, by its Japanese name.
  await page.goto(`./?find=${encodeURIComponent('キンバト')}&lang=jp`)

  await expect(birdTile(page, 'キンバト')).toBeVisible()
  // The file is asked for under the language's code; the guard fails the test on one the site has not.
  expect(languageFiles(guard.requests)).toEqual(['ja.json'])
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
})

test('a cookie from before Danish was `da` shows Danish', async ({ page, context, guard, baseURL }) => {
  // The site reads the language cookie only once the cookie question has been answered.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'dk', url: baseURL }])
  await page.goto('./')

  // Danish for Osprey.
  await searchBox(page).fill('Fiskeørn')
  await expect(birdTile(page, 'Fiskeørn')).toBeVisible()
  expect(languageFiles(guard.requests)).toEqual(['da.json'])
  await expect(page.locator('html')).toHaveAttribute('lang', 'da')
})

test('a name is set in the capitals of the language it is in', async ({ page, context, baseURL }) => {
  // Turkish has two letters i, and the capital of the dotted one keeps its dot. A browser makes
  // capitals by the language a text is said to be in, so the page has to say Turkish, and a name the
  // cards have in English only has to say English. `innerText` is the text as it is drawn.
  await workbooksAlone(context, 'tr')
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'tr', url: baseURL }])
  const name = page.locator('#bird-dialog-title')
  const drawn = () => name.evaluate((el: HTMLElement) => el.innerText)

  // The American Avocet has a Turkish name.
  await page.goto('./card/3')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(name).toHaveText('Amerikan Kılıçgagası')
  expect(await name.getAttribute('lang')).toBeNull()
  expect(await page.locator('.bar-name').getAttribute('lang')).toBeNull()
  expect(await drawn()).toBe('AMERİKAN KILIÇGAGASI')

  // The Amazon Kingfisher has none.
  await page.goto('./card/599')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(name).toHaveAttribute('lang', 'en')
  await expect(name).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('.bar-name')).toHaveAttribute('lang', 'en')
  expect(await drawn()).toBe('AMAZON KINGFISHER')
})

test('an English word under a slider keeps English capitals on the Turkish site', async ({ page, context, baseURL }) => {
  // The two ends of the wingspan slider are words set in capitals, and the Turkish file has a word
  // for neither. The slider draws them as plain text, which cannot say it is English, so capitals
  // made by the stylesheet followed the page's language: `MİN`.
  await workbooksAlone(context, 'tr')
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'tr', url: baseURL }])
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await openFilters(page)

  const slider = page.locator('ngx-slider').filter({ has: page.getByRole('slider', { name: 'Smallest wingspan' }) })
  const ticks = slider.locator('.ngx-slider-tick-value')
  await expect(ticks.first()).toBeVisible()
  const drawn = (tick: Locator) => tick.evaluate((el: HTMLElement) => el.innerText.trim())
  expect(await drawn(ticks.first())).toBe('MIN')
  expect(await drawn(ticks.last())).toBe('MAX')
  // The numbers between them are as they were.
  expect(await drawn(ticks.nth(1))).toMatch(/^\d+$/)
})
