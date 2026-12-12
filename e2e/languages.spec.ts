import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator } from '@playwright/test'
import { test, expect, tiles, birdTile, searchBox, openFilters, pickLanguage } from './fixtures'
import { QUESTION } from './count-lines'
import { tile } from './filter-controls'

// The languages, in a browser. The page says which language it is shown in (`<html lang>` and
// `<html dir>`), and what is English inside another language says so of itself. A link and a cookie
// from before Danish and Japanese took the codes browsers know them by still show their language:
// the site wrote `dk` and `jp` for years, into links people have kept and into a cookie that lasts
// 180 days.

/** The language file a visit asked for, by its name: `de.json`. */
const languageFiles = (requests: string[]) =>
  requests.filter(url => /\/assets\/data\/i18n\//.test(url)).map(url => new URL(url).pathname.split('/').pop())

/**
 * The texts of the cookie question that the German file has no words for, as this build shows
 * them: in English. The question is its one line and its two choices, each a row of the file, so
 * this follows the file: it is no text while German has all three.
 */
function englishInTheGermanQuestion(): string[] {
  const { other }: { other: Record<string, { Translated: string | null }> } =
    JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'i18n', 'de.json'), 'utf8'))
  return [QUESTION, 'Accept', 'Decline'].filter(text => !other[text]?.Translated)
}

test('the page says which language it is shown in, and marks what is English inside another one', async ({ page }) => {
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
  // A text of the question that German lacks says for itself that it is English.
  await expect(page.locator('app-consent')).not.toContainText(QUESTION)
  const english = englishInTheGermanQuestion()
  const marked = page.locator('app-consent [lang]')
  await expect(marked).toHaveCount(english.length)
  const says = await marked.evaluateAll(all =>
    all.map(element => [element.textContent.trim(), element.getAttribute('lang'), element.getAttribute('dir')]))
  expect(says).toEqual(english.map(sentence => [sentence, 'en', 'ltr']))
  await expect(tiles(page).first().locator('app-bird-card .title')).not.toBeEmpty()
  await expect(tiles(page).first().locator('app-bird-card .title [lang]')).toHaveCount(0)
  // What it has not is shown in English, and says so: the line under the search field. The field's
  // own words are its name and what it shows while it is empty, which no element says.
  await expect(page.locator('app-search .hintrow [lang="en"][dir="ltr"]', { hasText: /^\s*Name, scientific name or power text\.\s*$/ })).toBeVisible()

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
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'tr', url: baseURL }])
  const name = page.locator('#bird-dialog-title')
  const drawn = () => name.evaluate((el: HTMLElement) => el.innerText)

  // The American Avocet has a Turkish name.
  await page.goto('./card/3')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(name).toHaveText('Amerikan Kılıçgagası')
  expect(await name.getAttribute('lang')).toBeNull()
  expect(await page.locator('.bar-name').getAttribute('lang')).toBeNull()
  // The text as it is drawn, and a card's page is drawn once it is whole: until then it is in the page and not in sight.
  await expect.poll(drawn).toBe('AMERİKAN KILIÇGAGASI')

  // The Amazon Kingfisher has none.
  await page.goto('./card/599')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(name).toHaveAttribute('lang', 'en')
  await expect(name).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('.bar-name')).toHaveAttribute('lang', 'en')
  await expect.poll(drawn).toBe('AMAZON KINGFISHER')
})

test('an English word under a tile of the filters keeps an English capital on the Turkish site', async ({ page, context, baseURL }) => {
  // The word under a tile is a row of the sheets in small letters, and the stylesheet makes its
  // first letter a capital. The Turkish file has no word for "invertebrate". A capital made by the
  // stylesheet follows the language a text says it is in, so a word that did not say that it is
  // English would begin with the Turkish capital of its letter: `İnvertebrate`.
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'tr', url: baseURL }])
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await openFilters(page)

  const word = tile(page, 'invertebrate').locator('.tile-name')
  await expect(word).toBeVisible()
  await expect(word).toHaveAttribute('lang', 'en')
  await expect(word).toHaveAttribute('dir', 'ltr')
  const drawn = (text: Locator) => text.evaluate((el: HTMLElement) => el.innerText.trim())
  expect(await drawn(word)).toBe('Invertebrate')
  // The numbers beside the words are as they were: the steps of the eggs say 0 to 6.
  expect(await page.locator('app-search section.fgroup[aria-labelledby="fg-eggs"] .step-n').allInnerTexts()).toEqual(['0', '1', '2', '3', '4', '5', '6'])
})
