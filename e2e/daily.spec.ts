import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page } from '@playwright/test'
import { DAILY_TITLE } from '../src/app/daily/daily-route'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { GUESS_LIMIT } from '../src/app/daily/daily-clues'
import { numberOn } from '../src/app/daily/daily-schedule'
import { DENSE_SCREEN } from '../src/app/page-plate/plate-frame'
import { Told, events, heard, leave, visitor } from './analytics-stand-in'
import { CONTROL_NAMES, Counted, VIEWS, VISITS, counted, kept, leave as leaveCounted } from './count-stand-in'
import { membersOf } from './count-names'
import {
  CONTROLS, TODAY, ZONE, answerOf, at, atRest, birdNamed, drawn, expectFigures, guess, guessBox, helpSheet, openDaily, reveal, rows,
  stored, tabTo, taps, wrongGuessThat, wrongGuesses,
} from './daily'
import { test, expect, expectPath, openFilters, searchBox, tabToBack, tiles, firstPage } from './fixtures'
import { QUESTION } from './count-lines'

// Birdle, the daily puzzle at /birdle: played through the way a visitor plays it, at
// both sizes, with the page's clock held at a day so the bird is known. The guard of fixtures.ts
// is on every page, so each test also fails on an error, a failed request or a request to another
// host.

test.use(ZONE)

const ANSWER = answerOf()
const NAME = ANSWER['Common name']
const SQUARES = /^(🟩|🟨|⬛){7}$/u
/** The link on the list, as a screen reader names it: the puzzle's name, what it is, and what the link does. */
const LINK = 'Birdle Guess today\'s bird Play'
const ADDRESS = 'https://navarog.github.io/wingsearch/birdle'

/** The bird's own picture, in any of the picture packs: the one request that tells which bird it is. */
const pictureOf = (bird: { id: number }) => new RegExp(`/assets/cards/birds[^/]*/${bird.id}\\.webp`)

/** The page says a text was copied, and the clipboard has it. */
async function shared(page: Page): Promise<string[]> {
  await expect(reveal(page).locator('.share-note')).toHaveText('Copied. Paste it wherever you like.')
  return (await page.evaluate(() => navigator.clipboard.readText())).split('\n')
}

// The puzzle's name where a visitor meets it on its own page: the tab, the page as it is served
// (which is what a link preview and a search engine read) and the page's head, with the line under
// the name that says what it is. The list's link, the help and the shared text are further down.
test('the built page answers with status 200 and is called Birdle: in the tab, as it is served and at its head', async ({ page }) => {
  const response = await openDaily(page)
  expect(response.status()).toBe(200)
  const served = await response.text()
  expect(DAILY_TITLE).toBe('Birdle – a daily Wingspan puzzle | Wingsearch')
  expect(served).toContain(`<title>${DAILY_TITLE}</title>`)
  expect(served).toContain(`<meta property="og:title" content="${DAILY_TITLE}">`)
  expect(served).toMatch(/<h1>Birdle<\/h1>\s*<p>Guess today&#39;s bird<\/p>/)
  await expect(page).toHaveTitle(DAILY_TITLE)
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  await expect(page.locator('app-daily-page .what')).toHaveText('Guess today\'s bird')
  await expect(page.locator('.number')).toHaveText(`No. ${TODAY}`)
})

// While it was being built the puzzle was at /daily. It was never public there, and nothing is kept
// for that address: it does what any address does that the site has no page and no route for. The
// host answers with 404.html, which is the app; the router finds no route, says so in the console,
// and the app shows the list at the site's own address.
for (const path of ['daily', 'no-such-page']) {
  test(`/${path} is no address of the site: the list opens, at the site's own address`, async ({ page, guard }) => {
    guard.maySay.push(new RegExp(`NG04002: '${path}'`))
    const response = await page.goto(path)
    expect(response.status()).toBe(404)
    await expect(tiles(page).first()).toBeVisible()
    await expectPath(page, '')
    await expect(page).toHaveTitle('Wingsearch - Wingspan cards search')
    await expect(page.locator('app-daily-page')).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // The puzzle is one click away, at its own address.
    await page.getByRole('link', { name: LINK, exact: true }).click()
    await expectPath(page, 'birdle')
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  })
}

test('a first visit is shown how to play, and the cookie question is on the page', async ({ page }) => {
  await openDaily(page, at(), { keepHelp: true })
  await expect(helpSheet(page).getByRole('heading', { name: 'How to play Birdle', exact: true })).toBeVisible()
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  await expect(helpSheet(page)).toBeHidden()

  // The question about counting visits is asked here as on the list, and is not laid over the board.
  const question = page.getByRole('region', { name: QUESTION })
  await expect(question).toBeVisible()
  const box = await guessBox(page).boundingBox()
  const asked = await question.boundingBox()
  expect(asked.y >= box.y + box.height || asked.x >= box.x + box.width, 'the question is beside or below the guess box').toBe(true)
  await question.getByRole('button', { name: 'Decline' }).click()
  await expect(question).toHaveCount(0)

  // Someone who has played is not shown the sheet again, and can still open it.
  await guess(page, wrongGuesses(1)[0])
  await page.reload()
  await expect(rows(page)).toHaveCount(1)
  await expect(helpSheet(page)).toBeHidden()
  await page.locator('.open-help').click()
  await expect(helpSheet(page).getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(helpSheet(page)).toBeHidden()
})

test('a whole game is won by keyboard alone, from the first key to the share button', async ({ page, context, baseURL, guard, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await openDaily(page, at(), { keepHelp: true })

  // The sheet's one button has the focus; Enter starts the game.
  await expect(helpSheet(page).locator('.done')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(helpSheet(page)).toBeHidden()
  // With a mouse or a trackpad the page puts the keyboard in the box itself when the sheet closes.
  // On a touch screen it does not, because that would bring up the on-screen keyboard over half
  // the page, and Tab leads there. (Tab is not pressed where the page moves the focus itself: a
  // Tab that lands just after that move would walk on from the box.)
  if (isMobile) await tabTo(page, '#daily-guess')
  await expect(guessBox(page)).toBeFocused()

  const [first, second] = wrongGuesses(2)
  await page.keyboard.type(first)
  await page.keyboard.press('Enter')
  await expect(rows(page)).toHaveCount(1)
  await expect(guessBox(page)).toBeFocused()
  await expect(guessBox(page)).toHaveValue('')

  // The arrow keys walk the list: the second bird is picked from what two letters bring up, where
  // it is not the first. The list is read once the page has drawn it for both letters.
  await page.keyboard.type(second.slice(0, 2))
  await drawn(page)
  const offered = await page.locator('#daily-options li[role=option] .option-name').allTextContents()
  const place = offered.map(name => name.trim()).indexOf(second)
  expect(place, `"${second}" is offered for "${second.slice(0, 2)}", after other birds: ${offered.join(', ')}`).toBeGreaterThanOrEqual(1)
  for (let press = 0; press < place; press++) await page.keyboard.press('ArrowDown')
  await expect(guessBox(page)).toHaveAttribute('aria-activedescendant', `daily-option-${place}`)
  await page.keyboard.press('Enter')
  await expect(rows(page)).toHaveCount(2)
  // The newest guess is the first row, and each row is one stop of the Tab key with the whole row as its name.
  await expect(rows(page).first().locator('.name')).toHaveText(second)
  await expect(rows(page).first().locator('.row')).toHaveAttribute('aria-label', /^Guess 2: .+\. Habitat: .+ Power: .+\.$/)
  expect(await rows(page).first().locator('.row').getAttribute('aria-label')).toContain(`Guess 2: ${second}. `)
  await expect(page.locator('.said')).toContainText('Habitat: ')

  // Nothing so far has told which bird it is: not the address, not the title, not a request.
  await expectPath(page, 'birdle')
  expect(new URL(page.url()).search).toBe('')
  await expect(page).toHaveTitle(DAILY_TITLE)
  expect(guard.requests.filter(url => pictureOf(ANSWER).test(url)), 'requests for the day\'s bird\'s picture before the end').toEqual([])
  expect(await page.content()).not.toContain(NAME)

  await page.keyboard.type(NAME)
  await page.keyboard.press('Enter')
  const result = reveal(page).locator('.result')
  await expect(result).toHaveText('Solved in 3!')
  await expect(result).toBeFocused()
  await expect(reveal(page).locator('.name')).toHaveText(NAME)
  // The bird is drawn as its card, the list's own, and only now is its picture asked for.
  await expect(reveal(page).locator('.card app-bird-card .title')).toHaveText(NAME)
  await expect.poll(() => guard.requests.filter(url => pictureOf(ANSWER).test(url)).length, { message: 'requests for the bird\'s picture' })
    .toBe(1)

  // The card is the first stop after the result, and the share button the next.
  await page.keyboard.press('Tab')
  await expect(reveal(page).getByRole('button', { name: `Open the card of ${NAME}` })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(reveal(page).locator('button.share')).toBeFocused()
  await page.keyboard.press('Enter')
  const text = await shared(page)
  // The text begins as such puzzles are shared, with the puzzle's name, its number and the count.
  // Then it is what the page says is shared, and nothing more: the squares and the link.
  await expect(reveal(page).locator('.says'))
    .toHaveText('What is shared: the squares, the number of the puzzle and the link. No names and no clues.')
  expect(text[0]).toBe(`Birdle #${TODAY} 3/8`)
  expect(text.slice(1, 4).every(line => SQUARES.test(line)), text.join(' / ')).toBe(true)
  expect(text[3]).toBe('🟩'.repeat(7))
  expect(text.slice(4)).toEqual([ADDRESS])
  for (const name of [NAME, first, second]) expect(text.join('\n')).not.toContain(name)

  // The game never wrote to the address, the title stayed the page's own, and nothing typed went
  // into any request: the guess box is not the site's search.
  await expectPath(page, 'birdle')
  expect(new URL(page.url()).search).toBe('')
  await expect(page).toHaveTitle(DAILY_TITLE)
  const typed = [first, second, NAME].map(name => encodeURIComponent(name.split(' ')[0]).toLowerCase())
  expect(guard.requests.filter(url => /[?&]find=/.test(url) || typed.some(word => url.toLowerCase().includes(word)))).toEqual([])
})

test('eight wrong guesses end the game: the bird is shown, with its clues and without applause', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openDaily(page)
  const wrong = wrongGuesses(8)
  for (const [index, name] of wrong.entries()) {
    await expect(page.locator('.moves .count')).toHaveText(`Guess ${index + 1} of 8`)
    await guess(page, name)
  }
  await expect(reveal(page).locator('.result')).toHaveText('Out of guesses')
  await expect(reveal(page).locator('.name')).toHaveText(NAME)
  await expect(reveal(page).locator('.values app-daily-tile')).toHaveCount(7)
  await expect(guessBox(page)).toHaveCount(0)
  await expect(rows(page)).toHaveCount(8)

  await reveal(page).locator('button.share').click()
  const text = await shared(page)
  expect(text[0]).toBe(`Birdle #${TODAY} X/8`)
  expect(text.length).toBe(10)

  await reveal(page).locator('button.results').click()
  await expectFigures(page, [1, 0, 0, 0])
})

test('giving up asks first, and then shows the bird', async ({ page }) => {
  await openDaily(page)
  // Not before a guess: a game that was never started is not one to give up.
  await expect(page.locator('.give-up')).toHaveCount(0)
  await guess(page, wrongGuesses(1)[0])

  await page.locator('.give-up').click()
  await expect(page.locator('.give-no')).toBeFocused()
  await page.locator('.give-no').click()
  await expect(page.locator('.sure')).toHaveCount(0)
  await expect(reveal(page)).toHaveCount(0)

  await page.locator('.give-up').click()
  await page.locator('.give-yes').click()
  await expect(reveal(page).locator('.result')).toHaveText('Not this time')
  await expect(reveal(page).locator('.result')).toBeFocused()
  await expect(reveal(page).locator('.name')).toHaveText(NAME)
  await expect(reveal(page).locator('.values app-daily-tile')).toHaveCount(7)
  await reveal(page).locator('button.results').click()
  await expectFigures(page, [1, 0, 0, 0])
})

test('a reload keeps the game, hints included, and what the browser keeps names no bird', async ({ page }) => {
  await openDaily(page)
  const wrong = wrongGuesses(3)
  await expect(page.locator('.hint-later')).toHaveText('You can ask for a hint after 3 guesses.')
  for (const name of wrong) await guess(page, name)
  await page.locator('button.hint').click()
  await expect(page.locator('.hints li')).toHaveText([/^Today's bird is from: /])
  const hint = await page.locator('.hints li').first().textContent()
  const names = await rows(page).locator('.name').allTextContents()
  expect(names.map(name => name.trim())).toEqual([...wrong].reverse())
  const marks = await rows(page).locator('app-daily-tile').evaluateAll(all => all.map(tile => tile.className))

  const kept = await stored(page)
  for (const text of [NAME, ANSWER['Scientific name'], ...wrong]) expect(kept).not.toContain(text)
  // Numbers and a few short keys: no word, so no name in any language.
  expect(kept).toMatch(/^[\x20-\x7e]+$/)
  expect(kept).not.toMatch(/[a-z]{5,}/i)

  await page.reload()
  await expect(rows(page)).toHaveCount(3)
  expect((await rows(page).locator('.name').allTextContents()).map(name => name.trim())).toEqual([...wrong].reverse())
  expect(await rows(page).locator('app-daily-tile').evaluateAll(all => all.map(tile => tile.className))).toEqual(marks)
  await expect(page.locator('.hints li')).toHaveText([hint])
  await expect(page.locator('.moves .count')).toHaveText('Guess 4 of 8')
  await expect(helpSheet(page)).toBeHidden()

  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
  await page.reload()
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
  await expect(reveal(page).locator('.name')).toHaveText(NAME)
  await expect(guessBox(page)).toHaveCount(0)
  await expect(rows(page)).toHaveCount(4)
})

test('the next day arrives while the page is open: a new bird, and the streak goes on', async ({ page }) => {
  await openDaily(page, at(TODAY, '23:57:10'))
  await guess(page, wrongGuesses(1)[0])
  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
  await expect(reveal(page).locator('.next')).toHaveText('Next bird in 0 h 3 min')

  // Three minutes on, with the page left open: it is the visitor's next day.
  await page.clock.fastForward('03:00')
  await expect(page.locator('.number')).toHaveText(`No. ${TODAY + 1}`)
  await expect(page.locator('.new-day')).toHaveText('A new day, a new bird.')
  await expect(reveal(page)).toHaveCount(0)
  await expect(rows(page)).toHaveCount(0)
  await expect(guessBox(page)).toBeVisible()

  await guess(page, answerOf(TODAY + 1)['Common name'])
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 1!')
  await reveal(page).locator('button.results').click()
  await expectFigures(page, [2, 2, 2, 2])
})

// The night the clocks go forward in the tests' zone (28 March 2027) makes a day of 23 hours. The
// number is the date's, so it changes at the visitor's midnight and not 24 hours after the last one.
test('a day of 23 hours has one number, and the next begins at the visitor\'s midnight', async ({ page }) => {
  const short = numberOn({ year: 2027, month: 3, day: 28 })
  await openDaily(page, new Date('2027-03-28T23:50:00+02:00'))
  await expect(page.locator('.number')).toHaveText(`No. ${short}`)
  await page.clock.fastForward('20:00')
  await expect(page.locator('.number')).toHaveText(`No. ${short + 1}`)
  await expect(page.locator('.new-day')).toHaveText('A new day, a new bird.')
})

test('the list links to the puzzle, and Back returns to the list as it was left', async ({ page }) => {
  await page.clock.install({ time: at() })
  await page.goto('./?find=heron')
  await expect(tiles(page).first()).toBeVisible()
  const listed = await tiles(page).locator('.title').allTextContents()

  await page.getByRole('link', { name: LINK, exact: true }).click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  // The puzzle's address is the one people share: it carries nothing of the list's search.
  await expectPath(page, 'birdle')
  expect(new URL(page.url()).search).toBe('')
  await expect(page).toHaveTitle(DAILY_TITLE)
  await expect(tiles(page)).toHaveCount(0)
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  await guess(page, NAME)

  // From the solved page to the bird's page, which opens over the puzzle, and back to the solved page.
  await reveal(page).getByRole('button', { name: `Open the card of ${NAME}` }).click()
  await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText(NAME)
  await expectPath(page, 'birdle')
  await page.goBack()
  await expectPath(page, 'birdle')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 1!')

  await page.goBack()
  await expect(tiles(page).first()).toBeVisible()
  expect(new URL(page.url()).search).toBe('?find=heron')
  await expect(searchBox(page)).toHaveValue('heron')
  expect(await tiles(page).locator('.title').allTextContents()).toEqual(listed)
  await expect(page.locator('app-daily-page')).toHaveCount(0)

  await page.goForward()
  await expectPath(page, 'birdle')
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 1!')
  // "All cards" leads to the list.
  await page.locator('.daily a.back').click()
  await expectPath(page, '')
  await expect(tiles(page).first()).toBeVisible()
})

// The puzzle draws its birds in the visitor's "Bird display", on the reveal's card as beside a
// guess, and a visitor who has chosen nothing is shown the historical plates. A card has no place
// for a plate's credit; the bird's page has, and that page shows the bird's plate with its credit
// to every visitor. So on a day whose bird has a plate, a visitor who chose nothing sees the plate
// on the reveal's card, as on a card of the list, and the card opens the page where the plate
// stands with its credit; so does a visitor whose stored choice is the plates. A visitor who chose
// the silhouettes is sent nothing of the plates while the game is played and at its reveal: no
// plate's file, and not the file of the plates' credits. The bird's own page then shows the plate
// whole with its credit under it, beside a card that is still the silhouette.
test.describe('on a day whose bird has a historical plate', () => {
  const PLATES: Record<string, unknown> =
    JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'extra-assets.json'), 'utf8')).plates
  const hasPlate = (bird: { id: number }) => !!PLATES[bird.id]
  /** The first such day of the puzzle's first weeks. */
  const DAY = Array.from({ length: 30 }, (_, index) => index + 1).find(number => hasPlate(answerOf(number)))
  const BIRD = answerOf(DAY)
  const WITH_PLATE = wrongGuessThat(hasPlate, DAY)
  const WITHOUT = wrongGuessThat(bird => !hasPlate(bird), DAY)
  const OF_THE_PLATES = /\/assets\/cards\/birds-plates\/|\/assets\/data\/plates\.json/
  const silhouette = (bird: { id: number }) => `assets/cards/birds/${bird.id}.webp`
  const plate = (bird: { id: number }) => `assets/cards/birds-plates/${bird.id}.webp`
  /**
   * The picture a bird's page draws its plate from: the card's picture, and on a screen with more
   * device pixels the plate's larger picture where the plate has one (plate-large.spec.ts holds which
   * screen is given which; here it is the one picture of the page that is not the card's on every screen).
   */
  const LARGER = join(__dirname, '..', 'src', 'assets', 'cards', 'birds-plates', 'large')
  const onItsPage = (bird: { id: number }, dense: boolean) =>
    dense && existsSync(join(LARGER, `${bird.id}.webp`)) ? `assets/cards/birds-plates/large/${bird.id}.webp` : plate(bird)

  /**
   * Plays the day to its end in three guesses, and answers with the picture the reveal's card is
   * painted with, once the page has asked for all it shows. The card paints its bird as a
   * background, as a card of the list does.
   */
  async function solve(page: Page) {
    await openDaily(page, at(DAY))
    await guess(page, WITH_PLATE)
    await guess(page, WITHOUT)
    await guess(page, BIRD['Common name'])
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 3!')
    const card = reveal(page).locator('.card app-bird-card')
    await expect(card.locator('.title')).toHaveText(BIRD['Common name'])
    await page.waitForLoadState('networkidle')
    const painted = await card.locator('.content-wrapper').evaluate(wrapper => getComputedStyle(wrapper).backgroundImage)
    return new URL(painted.replace(/^url\("(.*)"\)$/, '$1')).pathname.replace(/^\/wingsearch\//, '')
  }
  /** The reveal's card, as the button it is. */
  const openCard = (page: Page) => reveal(page).getByRole('button', { name: `Open the card of ${BIRD['Common name']}` })
  /** The pictures beside the guesses, newest first. */
  const thumbs = (page: Page) => rows(page).locator('img.thumb')
    .evaluateAll((pictures: HTMLImageElement[]) => pictures.map(picture => picture.getAttribute('src')))

  /** A visitor who has answered the cookie question and whose stored choice of a display is `pack`. */
  async function chose(context: BrowserContext, baseURL: string, pack: string) {
    const { hostname } = new URL(baseURL)
    await context.addCookies(Object.entries({ consent: 'denied', assetPack: pack })
      .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
  }

  test('a visitor who chose the silhouettes is sent nothing of the plates by the game and its reveal, and the bird\'s page shows the plate with its credit',
    async ({ page, context, baseURL, guard }) => {
      await chose(context, baseURL, 'silhouette')
      const ofThePlates = () => guard.requests.filter(url => OF_THE_PLATES.test(url)).map(url => url.replace(/^.*\/assets\//, 'assets/'))
      expect(DAY, 'a day of the first thirty whose bird has a plate').toBeGreaterThan(0)
      expect(await solve(page)).toBe(silhouette(BIRD))
      expect(await thumbs(page)).toEqual([BIRD, birdNamed(WITHOUT), birdNamed(WITH_PLATE)].map(silhouette))
      // The whole game and its reveal: no plate's file and no credits.
      expect(ofThePlates(), 'requests for a plate or for the plates\' credits before the bird\'s page is opened').toEqual([])
      // The same list does hold the day's bird as the reveal drew it, so it is the list to look in.
      expect(guard.requests.filter(url => url.endsWith('/' + silhouette(BIRD))).length).toBeGreaterThan(0)

      // The bird's page: the plate whole with its credit, and the page's own card still the silhouette.
      await openCard(page).click()
      await expectPath(page, 'birdle')
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('app-bird-card .title')).toHaveText(BIRD['Common name'])
      await expect(dialog.locator('.card-content .content-wrapper').first()).toHaveAttribute('style', new RegExp(silhouette(BIRD)))
      await expect(dialog.locator('.card-content .beak.printed')).toHaveCount(0)
      const whole = dialog.locator('app-page-plate')
      await whole.locator('.frame').scrollIntoViewIfNeeded()
      const dense = await page.evaluate(screen => matchMedia(screen).matches, DENSE_SCREEN)
      await expect(whole.getByRole('img')).toHaveAttribute('src', new RegExp(`${onItsPage(BIRD, dense)}$`))
      await expect(whole.locator('figcaption .credit')).toHaveText(/\S/)
      await page.waitForLoadState('networkidle')
      // Of the plates the page asked for the credits and for one picture, the one it draws.
      expect(ofThePlates().sort()).toEqual([onItsPage(BIRD, dense), 'assets/data/plates.json'].sort())

      // Behind the page the reveal's card and the guesses are as they were.
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      const painted = await reveal(page).locator('.card app-bird-card .content-wrapper').evaluate(card => getComputedStyle(card).backgroundImage)
      expect(painted).toContain(silhouette(BIRD))
      expect(await thumbs(page)).toEqual([BIRD, birdNamed(WITHOUT), birdNamed(WITH_PLATE)].map(silhouette))
    })

  for (const [who, stored] of [['chose nothing', ''], ['has the plates stored as their choice', 'plates']]) test(
    `a visitor who ${who} sees the plate on the reveal's card, and its credit on the bird's page`, async ({ page, context, baseURL, guard }) => {
    if (stored) await chose(context, baseURL, stored)
    expect(DAY, 'a day of the first thirty whose bird has a plate').toBeGreaterThan(0)
    expect(await solve(page)).toBe(plate(BIRD))
    // The game asked for the plates of its birds and never for the file of the plates' credits.
    expect(guard.requests.filter(url => /\/assets\/data\/plates\.json/.test(url)), 'requests for the plates\' credits by the game').toEqual([])
    // The plate's file arrived, and the card says which way the printed card faces, as a card of the list does.
    expect(guard.requests.filter(url => url.endsWith('/' + plate(BIRD))).length).toBeGreaterThan(0)
    await expect(reveal(page).locator('.card app-bird-card .beak.printed')).toHaveCount(1)
    // Beside a guess: the plate of a bird that has one, the silhouette of one that has none.
    expect(await thumbs(page)).toEqual([plate(BIRD), silhouette(birdNamed(WITHOUT)), plate(birdNamed(WITH_PLATE))])
    await expect(reveal(page).locator('figcaption, .credit')).toHaveCount(0)

    await openCard(page).click()
    await expectPath(page, 'birdle')
    const whole = page.getByRole('dialog').locator('app-page-plate')
    await whole.locator('.frame').scrollIntoViewIfNeeded()
    const dense = await page.evaluate(screen => matchMedia(screen).matches, DENSE_SCREEN)
    await expect(whole.getByRole('img')).toHaveAttribute('src', new RegExp(`${onItsPage(BIRD, dense)}$`))
    await expect(whole.locator('figcaption .credit')).toHaveText(/\S/)
  })
})

test('with storage refused the game is played, and the page says nothing can be kept', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('The operation is insecure.', 'SecurityError') },
    })
  })
  await openDaily(page)
  const notKept = 'This browser does not let the page keep anything, so your results and streak last only until the page is closed.'
  await expect(page.locator('.not-kept')).toHaveText(notKept)
  await guess(page, wrongGuesses(1)[0])
  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
  await reveal(page).locator('button.results').click()
  await expectFigures(page, [1, 1, 1, 1])
  await expect(page.locator('app-daily-stats .kept')).toHaveText(notKept)
  await page.locator('app-daily-stats .done').click()

  // Nothing was kept: a reload is a first visit again.
  await page.reload()
  await expect(helpSheet(page).getByRole('button', { name: 'Start guessing' })).toBeVisible()
  await expect(rows(page)).toHaveCount(0)
})

test('"Clear my results" asks first and forgets everything', async ({ page }) => {
  await openDaily(page)
  await guess(page, NAME)
  await reveal(page).locator('button.results').click()
  await expectFigures(page, [1, 1, 1, 1])
  await expect(page.locator('app-daily-stats .kept'))
    .toHaveText('Your results and streak are kept in this browser, whatever you answered about cookies.')
  // The last of the sheet's sentences about counting: a build that counts games without cookies says that first.
  await expect(page.locator('app-daily-stats .counted').last()).toContainText('If you accepted cookies, Google Analytics counts')
  await page.locator('app-daily-stats .clear').click()
  await page.locator('app-daily-stats .clear-no').click()
  await expectFigures(page, [1, 1, 1, 1])
  await page.locator('app-daily-stats .clear').click()
  await page.locator('app-daily-stats .clear-yes').click()
  await expect(page.locator('app-daily-stats .note')).toHaveText('Cleared.')
  await expectFigures(page, [0, 0, 0, 0])
  expect(await stored(page)).toBeNull()
})

// The question takes the place of the button that asked it, and its answers go when it is answered:
// each time the focus would be left on the page's body. So it is moved, and read here after every key.
test('"Clear my results" by keyboard alone: the focus is on a control after every key', async ({ page }) => {
  /** What has the focus: the tag and the first class of `document.activeElement`. */
  const focusIs = (wanted: string, after: string) => expect.poll(() => page.evaluate(() => {
    const active = document.activeElement
    return active ? active.tagName.toLowerCase() + (active.classList.length ? '.' + active.classList[0] : '') : 'nothing'
  }), { message: `what has the focus after ${after}` }).toBe(wanted)
  const press = async (key: string, wanted: string, after = key) => {
    await page.keyboard.press(key)
    await focusIs(wanted, after)
  }
  const sheet = page.locator('app-daily-stats dialog')

  await openDaily(page)
  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 1!')
  await reveal(page).locator('button.results').focus()
  await focusIs('button.results', 'the focus was put on "Your results"')

  // A sheet gives the focus back to the button that opened it.
  await press('Enter', 'button.done', 'Enter on "Your results"')
  await expect(sheet).toBeVisible()
  await press('Escape', 'button.results')
  await expect(sheet).toBeHidden()
  await press('Enter', 'button.done', 'Enter on "Your results", again')
  await press('Shift+Tab', 'button.clear')

  // The question: the focus is on its safe answer, and both answers are in a group that it names.
  await press('Enter', 'button.clear-no', 'Enter on "Clear my results"')
  const question = page.getByRole('group', { name: 'Clear every result and the streak?' })
  await expect(question.getByRole('button')).toHaveText(['Yes, clear', 'Keep them'])
  await press('Enter', 'button.clear', 'Enter on "Keep them"')
  await expect(question).toHaveCount(0)
  await expectFigures(page, [1, 1, 1, 1])

  // Escape at the question leaves it without an answer. It is put away before the sheet is shown
  // again, so the focus is on "Close" as at any other opening, not on an answer that then goes.
  await press('Enter', 'button.clear-no', 'Enter on "Clear my results", to leave the question unanswered')
  await press('Escape', 'button.results', 'Escape at the question')
  await expect(sheet).toBeHidden()
  await press('Enter', 'button.done', 'Enter on "Your results", the question left unanswered')
  await expect(question).toHaveCount(0)
  await expectFigures(page, [1, 1, 1, 1])
  await press('Shift+Tab', 'button.clear')

  await press('Enter', 'button.clear-no', 'Enter on "Clear my results", again')
  await press('Shift+Tab', 'button.clear-yes')
  await press('Enter', 'button.clear', 'Enter on "Yes, clear"')
  await expect(page.locator('app-daily-stats .note')).toHaveText('Cleared.')
  expect(await stored(page)).toBeNull()

  // "Your results" went with the cleared game, so the sheet cannot give the focus back to it. The
  // other button that opens the sheet takes it: "Results" in the page's head, which is always there.
  await press('Escape', 'button.open-stats')
  await expect(sheet).toBeHidden()
  await expect(reveal(page)).toHaveCount(0)
  await press('Enter', 'button.done', 'Enter on "Results"')
  await press('Escape', 'button.open-stats')
})

// The question can be left without an answer: Escape, or a click beside the sheet, closes the sheet
// with the question still in it. The browser gives the focus to a control the sheet holds at the
// moment it is shown. Shown as it was left, that was "Yes, clear", which the next drawing took
// away: the sheet had no ring, Enter did nothing, and a second press that came at once cleared the
// results. So the sheet is drawn without the question before it is shown.
for (const small of [false, true]) {
  const where = small ? ', on a small phone' : ''
  test(`a question left unanswered is put away before the results sheet is shown again${where}`, async ({ page, isMobile }) => {
    test.skip(small && !isMobile, 'the phone\'s layout')
    if (small)
      await page.setViewportSize({ width: 320, height: 568 })
    const focused = () => page.evaluate(() => {
      const active = document.activeElement
      return active ? active.tagName.toLowerCase() + (active.classList.length ? '.' + active.classList[0] : '') : 'nothing'
    })
    const focusIs = (wanted: string, after: string) => expect.poll(focused, { message: `what has the focus after ${after}` }).toBe(wanted)
    const sheet = page.locator('app-daily-stats dialog')
    const question = page.getByRole('group', { name: 'Clear every result and the streak?' })
    /** Opens the sheet from the button that has the focus, asks the question and leaves it there. */
    const askAndLeave = async (leave: string) => {
      await page.keyboard.press('Enter')
      await focusIs('button.done', 'Enter on the button that opens the sheet')
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Enter')
      await focusIs('button.clear-no', 'Enter on "Clear my results"')
      if (leave === 'Escape') {
        await page.keyboard.press('Escape')
      } else {
        const box = await sheet.boundingBox()
        expect(Math.min(box.x, box.y), 'the room beside the sheet').toBeGreaterThan(5)
        await page.mouse.click(5, 5)
      }
      await expect(sheet).toBeHidden()
    }

    await openDaily(page)
    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 1!')
    for (const [opener, called] of [['button.results', '"Your results"'], ['button.open-stats', '"Results"']]) {
      for (const leave of ['Escape', 'a click beside the sheet']) {
        const after = `Enter on ${called}, the question left by ${leave}`
        await page.locator(opener).focus()
        await askAndLeave(leave)
        await focusIs(opener, `${leave} at the question, opened from ${called}`)

        await page.keyboard.press('Enter')
        await focusIs('button.done', after)
        await expect(question).toHaveCount(0)
        await expect(sheet.getByRole('button')).toHaveText(['Clear my results', 'Close'])
        await expectFigures(page, [1, 1, 1, 1])
        // Enter is the press of "Close", as at every other opening.
        await page.keyboard.press('Enter')
        await expect(sheet).toBeHidden()
        await focusIs(opener, `Enter on "Close", ${after}`)
      }

      // Two presses with nothing between them: the second goes to what has the focus as the sheet
      // opens. That is "Close", so the sheet is closed again and nothing is cleared.
      await askAndLeave('Escape')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      await expect(sheet).toBeHidden()
      await focusIs(opener, `two presses of Enter on ${called}, the question left unanswered`)
      expect(await stored(page), 'what is kept after two presses of Enter').not.toBeNull()

      // The same in one task, where no drawing can come between the two: a press of the button, and
      // a press of whatever has the focus when the first returns.
      await askAndLeave('Escape')
      await page.locator(opener).evaluate((button: HTMLElement) => {
        button.click();
        (document.activeElement as HTMLElement).click()
      })
      await expect(sheet).toBeHidden()
      expect(await stored(page), 'what is kept after two presses in one task').not.toBeNull()
      await page.locator(opener).focus()
      await page.keyboard.press('Enter')
      await expectFigures(page, [1, 1, 1, 1])
      await page.keyboard.press('Enter')
      await expect(sheet).toBeHidden()
    }
  })
}

// On a screen this small the results sheet is higher than the screen and scrolls. The question is
// two lines where the button was one, so asked with the button at the sheet's lower edge its answers
// opened under that edge. The focus goes to an answer, and the sheet scrolls to what takes the focus.
test('on a small phone the question and both answers are whole on the sheet, wherever it was scrolled to', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the phone\'s layout')
  await page.setViewportSize({ width: 320, height: 568 })
  await openDaily(page)
  await guess(page, NAME)
  await reveal(page).locator('button.results').click()
  await expectFigures(page, [1, 1, 1, 1])
  const clear = page.locator('app-daily-stats .clear')
  const room = await clear.evaluate(button => {
    const sheet = button.closest('dialog')
    const most = sheet.scrollHeight - sheet.clientHeight
    // What a finger does: the sheet moved until the button's lower edge is the sheet's.
    sheet.scrollTop -= sheet.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom
    return most
  })
  expect(room, 'how far the sheet scrolls').toBeGreaterThan(0)
  await clear.tap()
  await expect(page.locator('app-daily-stats .clear-no')).toBeFocused()
  // An answer with the focus is drawn with a ring around it, 3px wide and 2px off the button.
  const RING = 5
  const cut = await page.evaluate(ring => {
    const sheet = document.querySelector('app-daily-stats dialog')
    const edge = sheet.getBoundingClientRect()
    return [...sheet.querySelectorAll('.actions .sure, .actions button')]
      .filter(part => part.getBoundingClientRect().top < edge.top || part.getBoundingClientRect().bottom + ring > edge.bottom)
      .map(part => part.textContent.trim())
  }, RING)
  expect(cut, 'past the sheet\'s edge, or with no room for the ring').toEqual([])
})

// The tiles of a new row turn over and the reveal arrives; for a visitor who asked their device for
// less motion, nothing on the page moves at all.
test.describe('motion', () => {
  /** The animations and transitions on the page at this moment, the ones that wait for their turn among them. */
  const moving = (page: Page) => page.evaluate(() => document.getAnimations().length)

  /**
   * From here on the page writes down every animation and transition that starts in it. A look at
   * what is moving "straight after a guess" can come too late, since a row has turned over within
   * a second, and can come between two movements; what has started stays written down.
   */
  const noteMotion = (page: Page) => page.evaluate(() => {
    const started: string[] = (window as unknown as { started: string[] }).started = []
    // A component's stylesheet may give its animations a name with the component's mark before it.
    document.addEventListener('animationstart', event => started.push(event.animationName.split('_').pop()), true)
    document.addEventListener('transitionrun', event => started.push(`a transition of ${event.propertyName}`), true)
  })
  const started = (page: Page) => page.evaluate(() => (window as unknown as { started: string[] }).started)

  test('a new row and the reveal move', async ({ page }) => {
    await openDaily(page)
    await noteMotion(page)
    await guess(page, wrongGuesses(1)[0])
    // The row's seven tiles turn over, one after another.
    await expect.poll(() => started(page), { message: 'what moved after a guess' }).toEqual(Array(7).fill('turn'))
    await guess(page, NAME)
    // The last row turns over too, the picture rises, the words appear and the result bounces.
    await expect.poll(async () => [...new Set((await started(page)).slice(7))].sort(), { message: 'what moved after the last guess' })
      .toEqual(['appear', 'cheer', 'rise', 'turn'])
  })

  test('nothing moves for a visitor who asked for reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openDaily(page)
    await noteMotion(page)
    await guess(page, wrongGuesses(1)[0])
    expect(await moving(page), 'animations straight after a guess').toBe(0)
    await page.locator('.open-stats').click()
    await expect(page.locator('app-daily-stats dialog')).toBeVisible()
    expect(await moving(page), 'animations as the results sheet opens').toBe(0)
    await page.locator('app-daily-stats .done').click()
    await guess(page, NAME)
    expect(await moving(page), 'animations straight after the last guess').toBe(0)
    // The reveal is there at once, whole.
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    expect(await reveal(page).locator('.card').evaluate(card => getComputedStyle(card).opacity)).toBe('1')
    // And nothing started and ended between those looks.
    await drawn(page)
    expect(await started(page), 'what started to move during the game').toEqual([])
  })
})

test('on a phone with its keyboard up, the box, the birds it lists and the newest row are on screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the phone\'s layout')
  await openDaily(page)
  await guess(page, wrongGuesses(1)[0])
  // What an on-screen keyboard leaves of an 844px screen.
  const height = 470
  await page.setViewportSize({ width: 390, height })
  await guessBox(page).tap()
  // The page brings the box to the top of the screen as it takes the focus, and draws the list of
  // birds a moment after the last letter: both are waited for before anything is measured.
  await expect(guessBox(page)).toBeFocused()
  await page.keyboard.type('gre')
  await drawn(page)
  const onScreen = async (selector: string) => {
    const { top, bottom } = await page.locator(selector).first().evaluate(element => {
      const box = element.getBoundingClientRect()
      return { top: box.top, bottom: box.bottom }
    })
    expect(top, `${selector}: top`).toBeGreaterThanOrEqual(0)
    expect(bottom, `${selector}: bottom`).toBeLessThanOrEqual(height)
  }
  await onScreen('#daily-guess')
  await onScreen('button.go')
  for (const option of [0, 1, 2]) await onScreen(`#daily-option-${option}`)

  // A tap on a bird of the list is the guess, and its row is where the eye is: under the box, on screen.
  await page.locator('#daily-option-1').tap()
  await expect(rows(page)).toHaveCount(2)
  await expect(guessBox(page)).toBeFocused()
  await onScreen('#daily-guess')
  await onScreen('app-daily-row .tiles')
  // Nothing of the page is wider than the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  // A player who has scrolled down to read the older rows: the box has stayed at the top of the
  // screen, and the row of the next guess is added above what they are looking at. The page brings
  // it to just under the box, whole, with the names of the clues over it.
  const guessWhenScrolled = async (name: string, screen: number) => {
    await page.evaluate(() => window.scrollBy(0, 250))
    expect(await page.evaluate(() => window.scrollY), 'how far the page is scrolled before the guess').toBeGreaterThanOrEqual(250)
    const before = await rows(page).count()
    await page.keyboard.type(name)
    await page.locator('#daily-options li[role=option]', { hasText: new RegExp(`^\\s*${name}\\s*$`) }).tap()
    await expect(rows(page)).toHaveCount(before + 1)
    await expect(rows(page).first().locator('.name')).toHaveText(name)
    const place = await page.evaluate(() => {
      const edges = (selector: string) => document.querySelector(selector).getBoundingClientRect()
      return { box: edges('.guess').bottom, labels: edges('.labels').top, top: edges('app-daily-row').top, bottom: edges('app-daily-row').bottom }
    })
    expect(place.labels, 'the names of the clues begin under the box').toBeGreaterThanOrEqual(place.box)
    expect(place.top, 'the newest row begins under the box').toBeGreaterThan(place.labels)
    expect(place.top - place.box, 'the room between the box and the newest row').toBeLessThan(60)
    expect(place.bottom, 'the newest row ends on the screen').toBeLessThanOrEqual(screen)
    await onScreen('#daily-guess')
  }
  const [third, fourth, fifth, sixth] = wrongGuesses(6).filter(name => /^[A-Za-z -]+$/.test(name)).slice(2)
  await guess(page, third)
  await guess(page, fourth)
  await guessWhenScrolled(fifth, height)
  // The same with the keyboard put away, on the whole screen.
  await page.setViewportSize({ width: 390, height: 844 })
  await guessWhenScrolled(sixth, 844)
})

// The gap between two tiles of a row. The names of the clues stand over the tiles, one over each,
// and must stand at least that far apart: closer than the tiles they name, two names read as one.
const NAMES_APART = 4

/**
 * What is wrong with the page on a screen `width` px wide, in words; nothing where all is well.
 * The page is no wider than the screen (a phone draws a wider page zoomed out, with everything
 * smaller than it was made). No button, field, link, row or tile reaches beyond the screen. Two
 * neighbouring names of clues stand apart. And what a tile prints is whole: a word or a number on
 * one line, no wider than the room a tile has with its heaviest border, whichever border this
 * tile happens to have (2px of border and 2px of padding on either side, 2px of border for a mark).
 */
const tooNarrow = (page: Page, width: number): Promise<string[]> => page.evaluate(({ width, apart }) => {
  const wrong: string[] = []
  const inked = (element: Element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return { box: range.getBoundingClientRect(), lines: new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size }
  }
  const called = (element: Element) => `${element.tagName.toLowerCase()} "${element.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}"`
  const round = (length: number) => Math.round(length * 100) / 100

  if (innerWidth !== width) wrong.push(`the browser draws the page ${innerWidth}px wide`)
  if (document.documentElement.scrollWidth > width) wrong.push(`the page is ${document.documentElement.scrollWidth}px wide`)
  for (const element of document.querySelectorAll('app-daily-page :is(button, input, a, app-daily-row, app-daily-tile)')) {
    const box = element.getBoundingClientRect()
    if (box.width && (box.left < -0.5 || box.right > width + 0.5))
      wrong.push(`${called(element)} reaches from ${round(box.left)}px to ${round(box.right)}px`)
  }

  const names = [...document.querySelectorAll('.labels-tiles span')].map(name => ({ name: name.textContent.trim(), box: inked(name).box }))
  names.slice(1).forEach((next, before) => {
    const gap = next.box.left - names[before].box.right
    if (gap < apart) wrong.push(`"${names[before].name}" and "${next.name}" stand ${round(gap)}px apart`)
  })

  for (const tile of document.querySelectorAll('app-daily-tile')) {
    const wide = tile.getBoundingClientRect().width
    if (!wide) continue
    for (const printed of tile.querySelectorAll('.text, .mark')) {
      const { box, lines } = inked(printed)
      const room = wide - (printed.matches('.mark') ? 4 : 8)
      const text = printed.textContent.trim()
      if (lines > 1) wrong.push(`"${text}" is broken over ${lines} lines`)
      else if (box.width > room + 0.5) wrong.push(`"${text}" is ${round(box.width)}px wide and a tile has room for ${round(room)}px`)
    }
  }
  return wrong
}, { width, apart: NAMES_APART })

// 320px is the narrowest screen the page is made for; 344 and 360 are phones many people have; at
// 375 and 390 nothing is smaller than it is on a larger phone. The board holds the widest of
// everything a tile prints: a bird of every colour of power, so each of the five words, and the
// two wingspans that are widest in print.
for (const width of [320, 344, 360, 375, 390]) {
  const fits = `on a screen ${width}px wide the page fits, the names of the clues stand apart and no tile breaks what it prints`
  test(fits, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the phone\'s layout')
    const widest = [
      ...['brown', 'pink', 'teal', 'yellow', 'white'].map(colour => wrongGuessThat(bird => bird.Color === colour)),
      ...['200', '204'].map(wingspan => wrongGuessThat(bird => String(bird.Wingspan) === wingspan)),
    ]
    expect(new Set(widest).size, 'seven different birds').toBe(7)
    await page.setViewportSize({ width, height: 780 })

    await openDaily(page, at(), { keepHelp: true })
    await expect(helpSheet(page).getByRole('button', { name: 'Start guessing' })).toBeVisible()
    expect(await tooNarrow(page, width), 'with the how-to-play sheet open').toEqual([])
    await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
    await expect(helpSheet(page)).toBeHidden()
    expect(await tooNarrow(page, width), 'before the first guess').toEqual([])

    for (const name of widest) await guess(page, name)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.labels-tiles span')).toHaveText(['Habitat', 'Food', 'Nest', 'Wingspan', 'Points', 'Eggs', 'Power'])
    // The newest row's tiles are still turning over; the board is measured once they lie flat.
    await atRest(page)
    // The newest row is the first.
    const printed = (clue: string) => rows(page).locator(`.${clue} .text`).allTextContents().then(all => all.map(text => text.trim()))
    expect((await printed('power')).slice(-5), 'the five words of a power').toEqual(['white', 'yellow', 'teal', 'pink', 'brown'])
    expect((await printed('wingspan')).slice(0, 2), 'the widest wingspans').toEqual(['204', '200'])
    expect(await tooNarrow(page, width), 'with seven guesses on the board').toEqual([])

    // From 380px the names, the numbers and the power's word are the size they are on any phone.
    if (width >= 380) {
      const sizes = await page.evaluate(() => ['.labels-tiles span', 'app-daily-row .wingspan .text', 'app-daily-row .power .text']
        .map(selector => getComputedStyle(document.querySelector(selector)).fontSize))
      expect(sizes).toEqual(['9.5px', '15px', '10px'])
    }

    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 8!')
    // The reveal arrives with a movement, and its result line is for a moment larger than it stays.
    await atRest(page)
    expect(await tooNarrow(page, width), 'on the solved page').toEqual([])
    await reveal(page).locator('button.results').click()
    await expect(page.locator('app-daily-stats .done')).toBeVisible()
    expect(await tooNarrow(page, width), 'with the results sheet open').toEqual([])
  })
}

// A first visit: the cookie question is on the page and has not been answered. On the list it lies
// in the room under the closed search panel from 850px, where the links to the rules question page
// and to the puzzle go too once the question is answered; on the puzzle's page it is in the side
// column, or under the board in a window narrower than 1180px. Nothing there may lie over anything
// else. So with the question unanswered, the two links, the question's two buttons and every control
// of the puzzle's page are tapped at their middle, as the page stands and scrolled to the screen's
// lower edge: at the two sizes of the other tests and at a width between them. For the list that is
// two widths: 850px is the narrowest window in which the question is in that room, so the one in
// which the links and the question are nearest to each other.
const ON_THE_LIST: [number, number, boolean][] = [[1280, 800, false], [960, 800, false], [850, 800, false], [390, 844, true]]
const ON_THE_PUZZLE: [number, number, boolean][] = [[1280, 800, false], [960, 800, false], [390, 844, true]]
test.describe('on a first visit, with the cookie question unanswered', () => {
  const question = (page: Page) => page.getByRole('region', { name: QUESTION })
  const ASKED = ['button.choice', 'button.choice']

  for (const [width, height, phone] of ON_THE_LIST) {
    const size = `${width}x${height}`
    test(`at ${size} the links on the list and the question's two buttons each take their own taps`, async ({ page, isMobile }) => {
      test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
      await page.setViewportSize({ width, height })
      await page.clock.install({ time: at() })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(question(page)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const BOTH = 'app-consent button, .list-links a'
      const all = { looked: [...ASKED, ...(RULES_PAGE ? ['a.finder-link'] : []), 'a.daily-link'], missed: [] }
      /** Where a link and the question lie over each other, if they do anywhere: a tap at the middle of each can miss that. */
      const shared = () => page.evaluate(() => {
        const asked = document.querySelector('app-consent mat-card').getBoundingClientRect()
        const lying = Array.from(document.querySelectorAll('.list-links a'), link => {
          const box = link.getBoundingClientRect()
          const wide = Math.min(box.right, asked.right) - Math.max(box.left, asked.left)
          const high = Math.min(box.bottom, asked.bottom) - Math.max(box.top, asked.top)
          return wide > 0 && high > 0 ? `${Math.round(wide)}px by ${Math.round(high)}px of a.${link.className} lie on the question` : ''
        }).filter(Boolean)
        return lying.length ? lying.join('; ') : 'nothing'
      })

      // All four are on the first screen, and each is on top where it is.
      expect(await taps(page, BOTH), 'on the first screen').toEqual(all)
      expect(await shared(), 'what the links and the question share of the screen').toBe('nothing')
      expect(await taps(page, BOTH, true), 'each scrolled to the screen\'s lower edge').toEqual(all)
      // With the filter panel open the room under it is a third of what it was.
      await page.evaluate(() => scrollTo(0, 0))
      await openFilters(page)
      expect(await taps(page, BOTH, true), 'under the open filter panel').toEqual(all)
      expect(await shared(), 'what the links and the question share under the open filter panel').toBe('nothing')

      // The link leads to the puzzle, where the question is still to be answered.
      await page.getByRole('link', { name: LINK, exact: true }).click()
      await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
      await expectPath(page, 'birdle')
      await expect(question(page)).toHaveCount(1)
    })
  }

  // The two links between the search panel and the cards are one row where both fit. From 850px
  // that row is in the foot of the room the closed panel keeps free, so the cards start where they
  // start without the links. With the question unanswered they start there too: the question is
  // one line and two buttons in the corner of that room, which is as tall with it as without, and
  // the cards stay where they are at the answer (question-leaves.spec.ts reads every frame of
  // it). On a phone the two links do not fit side by side: they are two rows of 48px, the cards
  // start that much lower than without them, and move up at the answer by what the question took.
  // While the site has no rules question page (src/app/store/rules-page.ts) the puzzle's link has
  // the row alone, which is one row of 48px on a phone.
  for (const [width, height, phone] of ON_THE_LIST.filter(([wide]) => wide !== 960)) {
    const cost = phone ? (RULES_PAGE ? 'two rows' : 'one row') : 'no room'
    test(`at ${width}x${height} the links between the search panel and the cards cost the cards ${cost}`, async (
      { page, isMobile },
    ) => {
      test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
      await page.setViewportSize({ width, height })
      await page.clock.install({ time: at() })
      /** Where the two links and the first card start, and where that card starts with the row of links taken away. */
      const places = () => page.evaluate(() => {
        const top = (selector: string) => Math.round(document.querySelector(selector).getBoundingClientRect().top * 10) / 10
        const row = document.querySelector<HTMLElement>('.list-links')
        const here = { rules: top('.list-links a'), puzzle: top('app-daily-link a'), card: top('.card-grid .card-tile') }
        row.style.display = 'none'
        const without = top('.card-grid .card-tile')
        row.style.removeProperty('display')
        return { ...here, without }
      })
      const rows = phone ? (RULES_PAGE ? 96 : 48) : 0

      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(question(page)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const asked = await places()
      await question(page).getByRole('button', { name: 'Decline' }).click()
      await expect(question(page)).toHaveCount(0)
      const answered = await places()
      await page.reload()
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await page.evaluate(() => document.fonts.ready)
      const later = await places()

      const times = [['with the question unanswered', asked], ['once it is answered', answered], ['on a later visit', later]] as const
      for (const [when, at] of times) {
        // Alone in its row the puzzle's link is the row's first link: there is no second link to stand under or beside.
        if (!RULES_PAGE) break
        if (phone) expect(at.puzzle - at.rules, `the puzzle's link under the rules link, ${when}`).toBe(48)
        else expect(at.puzzle, `the two links in one row, ${when}`).toBe(at.rules)
      }
      expect(answered.card - answered.without, 'what the links cost the cards once the question is answered').toBe(rows)
      expect(later, 'a later visit against the page just after the answer').toEqual(answered)
      // The cards move up at the answer on a phone, where the question was in the flow above the
      // links. On a desk it stood in the room under the panel, which is as tall without it, and
      // the cards do not move.
      if (phone) expect(asked.card, 'the cards move up at the answer').toBeGreaterThan(answered.card)
      else expect(asked.card, 'the cards stay where they are at the answer').toBe(answered.card)
    })
  }

  for (const [width, height, phone] of ON_THE_PUZZLE) {
    test(`at ${width}x${height} every control of the puzzle's page takes its own taps`, async ({ page, isMobile }) => {
      test.skip(isMobile !== phone, phone ? 'a phone\'s screen' : 'a window on a desk')
      await page.setViewportSize({ width, height })
      const ON_THE_PAGE = `app-daily-page :is(${CONTROLS})`
      const HEAD = ['a.back', 'button.open-help', 'button.open-stats']
      // A guess's row is a stop of its own and holds one button, which opens the bird's card.
      const ROW = ['div.row', 'button.open']
      /** In this state of the page, the controls `selector` finds are exactly `wanted`, and each takes a tap at its middle. */
      const everyTap = async (state: string, selector: string, wanted: string[]) => {
        await atRest(page)
        expect((await taps(page, selector)).missed, `${state}, as the page stands`).toEqual([])
        expect(await taps(page, selector, true), `${state}, each control scrolled to the screen's lower edge`)
          .toEqual({ looked: wanted, missed: [] })
        await page.evaluate(() => scrollTo(0, 0))
      }

      // Each state is waited for by something only that state shows: the app draws a moment after
      // an event, and a look straight after a tap can still see the controls of the state before.
      await openDaily(page, at(), { keepHelp: true })
      await expect(question(page)).toHaveCount(1)
      await expect(helpSheet(page).getByRole('button', { name: 'Start guessing' })).toBeFocused()
      await everyTap('the how-to-play sheet', `app-daily-help dialog :is(${CONTROLS})`, ['button.done'])
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
      await expect(helpSheet(page)).toBeHidden()
      await expect(question(page)).toBeVisible()
      await everyTap('the empty board', ON_THE_PAGE, [...HEAD, 'input', 'button.go', ...ASKED])

      // The birds the box lists lie over what is under the box, the question too on a phone.
      await guessBox(page).fill('gre')
      await expect(page.locator('#daily-option-3')).toBeVisible()
      const listed = await taps(page, '#daily-options [role="option"]', true)
      expect(listed.looked.length, 'birds listed for "gre"').toBeGreaterThan(3)
      expect(listed.missed, 'the list of birds').toEqual([])
      await guessBox(page).fill('')
      await page.evaluate(() => scrollTo(0, 0))

      for (const name of wrongGuesses(3)) await guess(page, name)
      await expect(page.locator('button.hint')).toBeVisible()
      await everyTap('three guesses', ON_THE_PAGE, [...HEAD, 'input', 'button.go', 'button.hint', 'button.give-up',
        ...ROW, ...ROW, ...ROW, ...ASKED])

      await page.locator('button.hint').click()
      await expect(page.locator('.hints li')).toHaveCount(1)
      await page.locator('.give-up').click()
      await expect(page.locator('.give-no')).toBeFocused()
      await everyTap('a hint and the give-up question', ON_THE_PAGE, [...HEAD, 'input', 'button.go', 'button.give-no', 'button.give-yes',
        ...ROW, ...ROW, ...ROW, ...ASKED])
      await page.locator('.give-no').click()
      await expect(page.locator('.sure')).toHaveCount(0)

      await guess(page, NAME)
      await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
      // The day's bird's card is one button, before the words beside it.
      await everyTap('the solved page', ON_THE_PAGE, [...HEAD, 'div.card', 'button.share', 'button.results',
        ...ROW, ...ROW, ...ROW, ...ROW, ...ASKED])

      // A bird's card over the puzzle: the controls of its bar, "Back" and the pair, with the link to the list before
      // them in a window that has the room, and then the puzzle as it was.
      await rows(page).last().locator('button.open').click()
      await expect(page.locator('.card-page-panel app-card-page-bar button.back')).toHaveText('Back')
      await expect(page.locator('.mat-mdc-dialog-surface')).toHaveCSS('transform', 'none')
      await everyTap('a card over the puzzle', `.card-page-panel app-card-page-bar :is(${CONTROLS})`,
        [...(phone ? [] : ['a.home']), 'button.back', 'button.to-card', 'button.to-bird'])
      await page.locator('.card-page-panel app-card-page-bar .back').click()
      await expect(page.locator('.card-page-panel')).toHaveCount(0)
      await expect(question(page)).toBeVisible()

      await reveal(page).locator('button.results').click()
      await expect(page.locator('app-daily-stats dialog')).toBeVisible()
      const ON_THE_SHEET = `app-daily-stats dialog :is(${CONTROLS})`
      await everyTap('the results sheet', ON_THE_SHEET, ['button.clear', 'button.done'])
      await page.locator('app-daily-stats .clear').click()
      await expect(page.locator('app-daily-stats .clear-yes')).toBeVisible()
      await everyTap('the results sheet asking', ON_THE_SHEET, ['button.clear-yes', 'button.clear-no'])
      await page.locator('app-daily-stats .clear-no').click()
      await page.locator('app-daily-stats .done').click()
      await expect(page.locator('app-daily-stats dialog')).toBeHidden()

      // After all that the question is where it was, and is answered by a tap.
      await question(page).getByRole('button', { name: 'Decline' }).click()
      await expect(question(page)).toHaveCount(0)
    })
  }
})

/**
 * The texts of the puzzle's page that the browser drew, in whole or in part, with a font the site
 * did not serve: each with that font, by the browser's own account (the one DevTools shows as
 * "Rendered Fonts"). The cookie question is the shell's and is left out, and so is what only a
 * screen reader gets (a heading and the live region that are on the page and not on the screen).
 */
async function leftToTheDevice(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector('app-daily-page'), NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement
      if (node.textContent.trim() && element.getClientRects().length && !element.closest('.question, .visually-hidden'))
        element.setAttribute('data-own-text', element.textContent.trim().slice(0, 40))
    }
  })
  await page.evaluate(() => document.fonts.ready)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-own-text]' })
  expect(nodeIds.length, 'texts on the page').toBeGreaterThan(20)
  const left: string[] = []
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    const device = fonts.filter(font => !font.isCustomFont)
    if (!device.length) continue
    const { attributes } = await cdp.send('DOM.getAttributes', { nodeId })
    const text = attributes[attributes.indexOf('data-own-text') + 1]
    left.push(`"${text}": ${device.map(font => `${font.glyphCount} in ${font.familyName}`).join(', ')}`)
  }
  await cdp.detach()
  await page.evaluate(() => document.querySelectorAll('[data-own-text]').forEach(element => element.removeAttribute('data-own-text')))
  return left
}

// A character that none of the site's fonts holds is drawn by a font of the visitor's device, in
// another shape and weight than its neighbours. The marks on the tiles are the game's main signal,
// so each is a character a font of the site has; the same goes for every word on the page.
test('every word and mark of the page is drawn in a font the site serves', async ({ page }) => {
  await openDaily(page, at(), { keepHelp: true })
  await expect(helpSheet(page)).toBeVisible()
  expect(await leftToTheDevice(page), 'the how-to-play sheet over the empty board').toEqual([])
  await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()

  for (const name of wrongGuesses(5)) await guess(page, name)
  await page.locator('button.hint').click()
  await page.locator('button.hint').click()
  await expect(page.locator('.hints li')).toHaveCount(2)
  // The five marks, each on a tile or in the legend.
  const marks = (await page.locator('app-daily-page .mark').allTextContents()).join('').replace(/\s/g, '')
  expect([...new Set(marks)].sort()).toEqual(['=', '×', '≈', '↑', '↓'].sort())
  expect(await leftToTheDevice(page), 'the board after five guesses and two hints').toEqual([])

  await page.locator('.open-stats').click()
  await expect(page.locator('app-daily-stats dialog')).toBeVisible()
  expect(await leftToTheDevice(page), 'the results sheet').toEqual([])
  await page.locator('app-daily-stats .done').click()

  await guess(page, NAME)
  await expect(reveal(page).locator('.result')).toHaveText('Solved in 6!')
  expect(await leftToTheDevice(page), 'the solved page').toEqual([])
})

// What Google Analytics learns of the puzzle: six events, each with the puzzle's number and at most
// one more whole number, and nothing else. The analytics hosts are answered by the stand-in for
// the tag (analytics-stand-in.ts), so nothing reaches Google.
test.describe('what Analytics is told', () => {
  const PAGE = 'http://127.0.0.1/wingsearch/birdle'
  const ALLOWED = ['v', 'tid', 'en', 'dl', 'dr', 'dt', 'ul', 'ep.category', 'ep.label', 'ep.heard',
    'epn.puzzle_number', 'epn.guess_number', 'epn.guesses']

  /** Each hit since `from` as its name and its numbers: `puzzle_guess number=8 guess_number=2`. */
  const said = (told: Told, from = 0) => told.hits.slice(from).map(hit => [hit.get('en'),
    ...[...hit].filter(([key]) => key.startsWith('epn.')).map(([key, value]) => `${key.slice(4)}=${value}`)].join(' '))

  /** Every hit is made of the allowed fields, whole numbers and the page's own address and title, and names no bird. */
  function expectOnlyNumbers(told: Told, birds: string[]) {
    for (const hit of told.hits) {
      const name = hit.get('en')
      expect([...hit.keys()].filter(key => !ALLOWED.includes(key)), `${name}: fields`).toEqual([])
      for (const [key, value] of hit) {
        if (key.startsWith('epn.')) expect(value, `${name}: ${key}`).toMatch(/^\d+$/)
        for (const bird of birds) expect(value.toLowerCase(), `${name}: ${key}`).not.toContain(bird.toLowerCase())
      }
      if (!name.startsWith('puzzle_')) continue
      expect(hit.get('dl'), `${name}: the page`).toBe(PAGE)
      expect(hit.get('dt'), `${name}: the title`).toBe(DAILY_TITLE)
      expect([hit.get('ep.category'), hit.get('ep.label')], `${name}: category and label`).toEqual(['', ''])
    }
    for (const url of told.attempts) {
      for (const bird of birds)
        expect(decodeURIComponent(url).toLowerCase(), 'a request to an analytics host').not.toContain(bird.toLowerCase())
    }
  }

  /** The control every test here ends with: the stand-in is on the page and hears what the page does not keep from it. */
  async function speaks(told: Told) {
    const from = told.hits.length
    await told.page.evaluate(() => history.pushState(null, '', '?seen=yes'))
    await expect.poll(() => told.hits.slice(from).map(hit => hit.get('ep.heard'))).toEqual(['pushState'])
  }

  const quiet = (page: Page) => page.waitForLoadState('networkidle')

  test('is nothing before a choice and nothing after Decline, through a whole game', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, undefined, ZONE)
    await told.context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openDaily(told.page)
    await guess(told.page, wrongGuesses(1)[0])
    await told.page.getByRole('region', { name: QUESTION }).getByRole('button', { name: 'Decline' }).click()
    await guess(told.page, NAME)
    await reveal(told.page).locator('button.share').click()
    await shared(told.page)
    await told.page.reload()
    await expect(reveal(told.page).locator('.result')).toHaveText('Solved in 2!')
    await quiet(told.page)
    expect(told.attempts).toEqual([])
    await leave(told)
  })

  test('is each of the six events once, with the puzzle\'s number and a count and nothing else', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted', ZONE)
    await told.context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { page } = told
    const wrong = wrongGuesses(3)

    await openDaily(page, at(TODAY, '23:50:00'))
    await expect.poll(() => said(told)).toEqual(['page_view', `puzzle_view puzzle_number=${TODAY}`])
    // Typing is not told, nor is opening the two sheets.
    await guessBox(page).fill('gre')
    await page.locator('.open-help').click()
    await helpSheet(page).locator('.done').click()
    await guess(page, wrong[0])
    await guess(page, wrong[1])
    await guess(page, wrong[2])
    // A hint is not told either.
    await page.locator('button.hint').click()
    await expect(page.locator('.hints li')).toHaveCount(1)
    await guess(page, NAME)
    await reveal(page).locator('button.share').click()
    await shared(page)
    // A second share of the same game is not a second event.
    await reveal(page).locator('button.share').click()
    await reveal(page).locator('button.results').click()
    await page.locator('app-daily-stats .done').click()
    const game = [
      'page_view',
      `puzzle_view puzzle_number=${TODAY}`,
      `puzzle_start puzzle_number=${TODAY}`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=1`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=2`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=3`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=4`,
      `puzzle_solved puzzle_number=${TODAY} guesses=4`,
      `puzzle_share puzzle_number=${TODAY}`,
    ]
    await expect.poll(() => said(told)).toEqual(game)

    // The solved page opened again sends its page view and none of the puzzle's events a second time.
    await page.reload()
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
    await expect.poll(() => said(told)).toEqual([...game, 'page_view'])
    await reveal(page).locator('button.share').click()
    await shared(page)

    // The next day, with the page left open: a new puzzle is shown, started, and given up.
    await page.clock.fastForward('10:00')
    await expect(page.locator('.number')).toHaveText(`No. ${TODAY + 1}`)
    await guess(page, wrong[0])
    await page.locator('.give-up').click()
    await page.locator('.give-yes').click()
    await reveal(page).locator('button.share').click()
    await shared(page)
    await quiet(page)
    expect(said(told)).toEqual([...game, 'page_view',
      `puzzle_view puzzle_number=${TODAY + 1}`,
      `puzzle_start puzzle_number=${TODAY + 1}`,
      `puzzle_guess puzzle_number=${TODAY + 1} guess_number=1`,
      `puzzle_gave_up puzzle_number=${TODAY + 1}`,
      `puzzle_share puzzle_number=${TODAY + 1}`,
    ])
    expectOnlyNumbers(told, [NAME, ANSWER['Scientific name'], answerOf(TODAY + 1)['Common name'], ...wrong, 'gre'])
    expect(heard(told.hits), 'changes of the address the stand-in heard of').toEqual([])
    await speaks(told)
    await leave(told)
  })

  test('counts the puzzle from the moment of Accept, and only a game it saw start', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, undefined, ZONE)
    const { page } = told
    await openDaily(page)
    await guess(page, wrongGuesses(1)[0])
    await quiet(page)
    expect(told.attempts).toEqual([])

    await page.getByRole('region', { name: QUESTION }).getByRole('button', { name: 'Accept' }).click()
    await expect.poll(() => said(told)).toEqual(['page_view', `puzzle_view puzzle_number=${TODAY}`])
    // This game began before the answer, so its start was not counted, and neither is the rest of it:
    // a solved game without a start would spoil the rate of games solved.
    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    await quiet(page)
    expect(said(told)).toEqual(['page_view', `puzzle_view puzzle_number=${TODAY}`])
    expectOnlyNumbers(told, [NAME])
    await speaks(told)
    await leave(told)
  })

  test('hears nothing of the list\'s view, of the way to the puzzle, or of the way to the bird\'s card', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted', ZONE)
    const { page } = told
    await page.clock.install({ time: at() })
    await page.goto('./?find=heron')
    await expect(tiles(page).first()).toBeVisible()
    await expect.poll(() => said(told)).toEqual(['page_view'])

    // The link on the list is a link: no event of its own. The puzzle counts its own showing.
    await page.getByRole('link', { name: LINK, exact: true }).click()
    await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
    await expect.poll(() => said(told)).toEqual(['page_view', `puzzle_view puzzle_number=${TODAY}`])
    await guess(page, NAME)
    const game = ['page_view', `puzzle_view puzzle_number=${TODAY}`, `puzzle_start puzzle_number=${TODAY}`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=1`, `puzzle_solved puzzle_number=${TODAY} guesses=1`]
    await expect.poll(() => said(told)).toEqual(game)

    // The bird's card pressed, its page open over the puzzle, and Back: nothing is sent, so the bird is not named.
    await reveal(page).getByRole('button', { name: `Open the card of ${NAME}` }).click()
    await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText(NAME)
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 1!')
    await page.goBack()
    await expect(searchBox(page)).toHaveValue('heron')
    await quiet(page)
    expect(said(told)).toEqual(game)
    expect(heard(told.hits), 'changes of the address the stand-in heard of').toEqual([])
    expect(told.hits.map(hit => hit.get('dl'))).toEqual(['http://127.0.0.1/wingsearch/', PAGE, PAGE, PAGE, PAGE])
    for (const url of told.attempts) expect(decodeURIComponent(url)).not.toMatch(/find=|heron/)
    for (const referrer of told.referrers) expect(referrer).not.toContain('?')
    expectOnlyNumbers(told, [NAME, 'heron'])
    await speaks(told)
    await leave(told)
  })

  // A bird's card over the puzzle is one more entry of the history at the puzzle's own address, and
  // no event. So a tag learns nothing of it in any way it can learn of a page: (a) the address it is
  // given with each hit, (b) the address bar when it starts, (c) the history's two functions and
  // Back and Forward, (d) a page shown again from the back/forward cache, (e) the page the visitor
  // came from.
  test('hears nothing of a card that is opened over the puzzle, in any way a tag can hear of a page', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted', ZONE)
    const { page } = told
    const [first, second] = wrongGuesses(2)
    const card = page.locator('.card-page-panel')
    const open = async (name: string) => {
      await rows(page).getByRole('button', { name: `Open the card of ${name}`, exact: true }).click()
      await expect(card.locator('h1')).toHaveText(name)
    }
    await openDaily(page)
    await guess(page, first)
    await guess(page, second)
    const game = ['page_view', `puzzle_view puzzle_number=${TODAY}`, `puzzle_start puzzle_number=${TODAY}`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=1`, `puzzle_guess puzzle_number=${TODAY} guess_number=2`]
    await expect.poll(() => said(told)).toEqual(game)

    // (c) Opened by the row's button, closed by Escape, by "Back" in its bar, pressed and from the
    // keyboard; Back and Forward.
    await open(first)
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)
    await open(second)
    await card.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(card).toHaveCount(0)
    await open(first)
    // The dialog takes the keyboard a moment after it opens; Tab goes from there to "Back".
    await expect(page.locator('mat-dialog-container')).toBeFocused()
    await tabToBack(page)
    await page.keyboard.press('Enter')
    await expect(card).toHaveCount(0)
    await page.goForward()
    await expect(card.locator('h1')).toHaveText(first)
    await page.goBack()
    await expect(card).toHaveCount(0)
    await page.goForward()
    await expect(card.locator('h1')).toHaveText(first)
    await quiet(page)
    expect(said(told), 'after the cards').toEqual(game)

    // (d) The browser shows the page again as it was left, with the card open: here the event alone, sent by hand.
    const from = told.hits.length
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await expect.poll(() => told.hits.slice(from).map(hit => hit.get('ep.heard'))).toEqual(['bfcache'])
    // What a tag reads then is the puzzle's address, which holds nothing of the card, as it always did.
    const again = new URL(told.hits[from].get('dl'))
    expect([again.pathname, again.search, again.hash]).toEqual(['/wingsearch/birdle', '', ''])

    // (b), (e) Loaded again with the card open: the tag starts anew, with the address bar and the referrer to read.
    await page.reload()
    await expect(card.locator('h1')).toHaveText(first)
    await expect.poll(() => said(told, from + 1)).toEqual(['page_view'])
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)

    // The end of the game, the day's bird's card from the reveal, and Back.
    await guess(page, NAME)
    await reveal(page).getByRole('button', { name: `Open the card of ${NAME}` }).click()
    await expect(card.locator('h1')).toHaveText(NAME)
    await page.goBack()
    await expect(card).toHaveCount(0)
    await quiet(page)
    expect(said(told, from + 1)).toEqual(['page_view',
      `puzzle_guess puzzle_number=${TODAY} guess_number=3`, `puzzle_solved puzzle_number=${TODAY} guesses=3`])

    // (a) Every hit names the puzzle's own address and title; (c) the stand-in heard of no change of the address.
    expect(heard(told.hits), 'changes of the address the stand-in heard of').toEqual([`bfcache ${again.href}`])
    for (const hit of told.hits) {
      const [address, cameFrom] = [new URL(hit.get('dl')), hit.get('dr')]
      expect([address.pathname, address.search, address.hash], `${hit.get('en')}: the page`).toEqual(['/wingsearch/birdle', '', ''])
      expect(cameFrom === '' || new URL(cameFrom).search === '', `${hit.get('en')}: the page before, ${cameFrom}`).toBe(true)
      expect(hit.get('dt')).toBe(DAILY_TITLE)
      // Not the mark, and no number that is a bird's id.
      for (const [key, value] of hit) expect(value, `${hit.get('en')}: ${key}`).not.toMatch(/birdleCard|birdleReveal/)
    }
    for (const referrer of told.referrers) expect(referrer).not.toContain('?')
    expectOnlyNumbers(told, [NAME, ANSWER['Scientific name'], first, second])
    expect(events(told).filter(name => !/^(page_view|puzzle_(view|start|guess|solved))$/.test(name)), 'events that are not the puzzle\'s').toEqual([])
    await speaks(told)
    await leave(told)
  })

  test('is given the puzzle\'s plain address when a link to it carries a search', async ({ browser, baseURL }) => {
    const told = await visitor(browser, baseURL, 'granted', ZONE)
    const { page } = told
    await openDaily(page, at(), { path: 'birdle?find=heron&utm_source=flyer' })
    // The puzzle keeps nothing of the list's view in its address; a campaign's tag stays.
    await expect.poll(() => new URL(page.url()).search).toBe('?utm_source=flyer')
    await expect.poll(() => said(told)).toEqual(['page_view', `puzzle_view puzzle_number=${TODAY}`])
    expect(told.hits.map(hit => hit.get('dl'))).toEqual([`${PAGE}?utm_source=flyer`, `${PAGE}?utm_source=flyer`])
    for (const url of told.attempts) expect(decodeURIComponent(url)).not.toMatch(/find=|heron/)
    await speaks(told)
    await leave(told)
  })
})

// The count without cookies (src/app/count.service.ts) is told of Birdle, for every visitor: that
// Birdle was opened, on a line of its own (`/birdle`), and of a game each guess by its number and by
// whether it solved the puzzle, and how a game ended that no guess solved. All of it goes to the
// address the visit goes to. The names hold no bird, no puzzle's number and no day. Each game here
// is played under the site's published name, where alone anything is counted, with the counter
// answered by a stand-in; count.spec.ts plays one on the build as it is.
test.describe('what the count without cookies is told', () => {
  test.skip(({ isMobile }) => isMobile, 'what is sent does not depend on the window: the desktop project')

  const visit = `${VISITS} p=/ b=153`
  const opened = `${VISITS} p=/birdle b=153`
  const tried = (number: number, solved = false) => `${VISITS} p=birdle-try-${number}-${solved ? 'successful' : 'unsuccessful'} e=true b=153`
  const solvedAt = (number: number) => tried(number, true)
  const upTo = (number: number) => Array.from({ length: number }, (_, at) => tried(at + 1))
  const OUT_OF_TRIES = `${VISITS} p=birdle-out-of-tries e=true b=153`
  const GAVE_UP = `${VISITS} p=birdle-gave-up e=true b=153`
  /**
   * Every name a game can send, made from the game's limit of guesses, the names of the
   * controls, which a player presses on the way (a sheet, a hint, Share), which sheet it was and
   * how a result went out, by the words the code has for them, and the language the
   * page is shown in, which every page that is loaded says, Birdle's too: the lists of these tests
   * leave those out (count-stand-in.ts), count-controls.spec.ts holds which control says which,
   * count-met.spec.ts which sheet and which way, and count-usage.spec.ts the language. Birdle is no
   * screen of the count's, and no card that is opened over it is told: no name of a screen or of
   * a card is among them.
   */
  const EVERY_NAME = ['/', '/birdle', 'birdle-out-of-tries', 'birdle-gave-up',
    ...Array.from({ length: GUESS_LIMIT }, (_, at) => [`birdle-try-${at + 1}-unsuccessful`, `birdle-try-${at + 1}-successful`]).flat(),
    ...CONTROL_NAMES, ...membersOf('birdle-sheet'), ...membersOf('birdle-share'), 'language-shown-en']

  const player = (browser: Parameters<typeof counted>[0], baseURL: string, consent?: 'granted' | 'denied', views = '') =>
    counted(browser, baseURL, { views, consent, more: ZONE })

  /** Nothing more is on its way: a count leaves when it is made, or within the next second and a tenth. */
  const quiet = (told: Counted) => told.page.waitForTimeout(1500)
  /** What was sent, in the order it was sent. No more than four requests leave in a second, so the last can follow a little later. */
  const sent = (told: Counted, expected: string[]) => expect.poll(told.inOrder, { timeout: 10_000 }).toEqual(expected)

  /** A page that was loaded again by a browser that has no record of a visit: the how-to-play sheet opens by itself, and is closed. */
  async function loadedAnew(page: Page) {
    await page.reload()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expect(rows(page)).toHaveCount(0)
    if (await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open))
      await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  }

  /** Clears the results in their sheet, as a visitor does, from the button that opens the sheet. */
  async function clearResults(page: Page, opener: string) {
    await page.locator(opener).click()
    await page.locator('app-daily-stats .clear').click()
    await page.locator('app-daily-stats .clear-yes').click()
    await expect(page.locator('app-daily-stats .note')).toHaveText('Cleared.')
    await page.locator('app-daily-stats .done').click()
    // The button that opened the sheet can have gone with the cleared game, so the page hands the
    // focus to "Results" in its head once the browser has drawn the closed sheet. A name typed
    // before that loses the box's focus to it, and with the focus the list of names it is picked from.
    await expect(page.locator('.open-stats')).toBeFocused()
    await expect(rows(page)).toHaveCount(0)
  }

  /**
   * Every request is a path or one of the fixed names, with the two marks the counter reads (an
   * event, an automated browser): nothing else, so no word of the game. And no name holds a number
   * but the number of a guess: not the puzzle's, which the page shows, and no day.
   */
  function expectOnlyNames(told: Counted, words: string[]) {
    expect(told.counts.length, 'every request that arrived has been read').toBe(told.arrived.length)
    for (const count of told.counts) {
      expect(count.method).toBe('POST')
      expect(count.body).toBeNull()
      expect(count.to).toBe(VISITS)
      expect(Object.keys(count.fields).filter(name => !['p', 'e', 'b'].includes(name)), `fields of ${count.url}`).toEqual([])
      expect(EVERY_NAME, count.url).toContain(count.fields.p)
      expect(count.fields.e, count.url).toBe(count.fields.p.startsWith('/') ? undefined : 'true')
      expect(Object.keys(count.headers)).not.toContain('cookie')
      expect(Object.keys(count.headers)).not.toContain('referer')
      const whole = (decodeURIComponent(count.url) + JSON.stringify(count.headers)).toLowerCase()
      for (const word of words) expect(whole, count.url).not.toContain(word.toLowerCase())
    }
  }

  for (const consent of [undefined, 'denied'] as const) {
    const who = consent ? 'a visitor who declined' : 'a visitor who has not answered'

    test(`${who}, a game that is won at the fourth guess: Birdle's own line, each guess by its number, the last as the one that solved it, nothing else`, async ({ browser, baseURL }) => {
      const told = await player(browser, baseURL, consent)
      await told.context.grantPermissions(['clipboard-read', 'clipboard-write'])
      const { page } = told
      const wrong = wrongGuesses(3)

      await openDaily(page)
      await sent(told, [visit, opened])
      await expect(page.locator('.number')).toHaveText(`No. ${TODAY}`)
      // Opening the page, typing and the two sheets are told of by nothing.
      await guessBox(page).fill('gre')
      await page.locator('.open-help').click()
      await helpSheet(page).locator('.done').click()
      await page.locator('.open-stats').click()
      await page.locator('app-daily-stats .done').click()
      await quiet(told)
      expect(told.inOrder()).toEqual([visit, opened])

      await guess(page, wrong[0])
      await sent(told, [visit, opened, tried(1)])
      await guess(page, wrong[1])
      await sent(told, [visit, opened, tried(1), tried(2)])
      // A page loaded again in the middle of the game is a visit to Birdle, and tells nothing of the
      // game it draws: the next guess is the third.
      await page.reload()
      await expect(rows(page)).toHaveCount(2)
      await sent(told, [visit, opened, tried(1), tried(2), visit, opened])
      await quiet(told)
      expect(told.inOrder()).toEqual([visit, opened, tried(1), tried(2), visit, opened])
      await guess(page, wrong[2])
      await page.locator('button.hint').click()
      await expect(page.locator('.hints li')).toHaveCount(1)
      await sent(told, [visit, opened, tried(1), tried(2), visit, opened, tried(3)])

      await guess(page, NAME)
      await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
      const game = [visit, opened, tried(1), tried(2), visit, opened, tried(3), solvedAt(4)]
      await sent(told, game)
      // Sharing, the results and the finished game loaded again tell nothing more of the game: a
      // solved game has no end but its last guess.
      await reveal(page).locator('button.share').click()
      await shared(page)
      await reveal(page).locator('button.results').click()
      await page.locator('app-daily-stats .done').click()
      await page.reload()
      await expect(reveal(page).locator('.result')).toHaveText('Solved in 4!')
      await quiet(told)
      expect(told.inOrder()).toEqual([...game, visit, opened])
      expectOnlyNames(told, [NAME, ANSWER['Scientific name'], ...wrong, 'gre', 'solved', 'won'])
      // The one digit of a name is the number of a guess, 1 to 4 in this game: not the puzzle's number, which is 8.
      expect(TODAY).toBeGreaterThan(4)
      expect([...new Set(told.counts.flatMap(count => count.fields.p.match(/\d+/g) ?? []))].sort()).toEqual(['1', '2', '3', '4'])

      // What the browser keeps is the game, and the answer about cookies where one was given. The
      // game's record has no mark of anything sent: those are Google Analytics', after Accept.
      const has = await kept(told)
      expect(has.cookies).toEqual(consent ? ['consent=denied (navarog.github.io/wingsearch/)'] : [])
      expect([has.localStorage, has.sessionStorage, has.indexedDB, has.caches]).toEqual([['wingsearch.daily'], [], [], []])
      const record = JSON.parse(await stored(page))
      expect(Object.values(record.days).map((day: { e?: number }) => day.e)).toEqual([undefined])
      expect(told.google).toEqual([])
      await leaveCounted(told)
    })
  }

  test('a game lost at the limit: every guess as one that did not solve it and, after the last, that the game ran out; the next day\'s game by the same names', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    const { page } = told
    const wrong = wrongGuesses(GUESS_LIMIT + 1)

    await openDaily(page)
    for (const name of wrong.slice(0, GUESS_LIMIT)) await guess(page, name)
    await expect(reveal(page).locator('.result')).toBeVisible()
    const lost = [visit, opened, ...upTo(GUESS_LIMIT), OUT_OF_TRIES]
    await sent(told, lost)
    // The last wrong guess and the end it brought are two requests, the guess first.
    expect(told.arrived.slice(-2).map(url => new URL(url).searchParams.get('p')))
      .toEqual([`birdle-try-${GUESS_LIMIT}-unsuccessful`, 'birdle-out-of-tries'])
    await quiet(told)
    expect(told.inOrder()).toEqual(lost)

    // The next day, with the page left open: a new puzzle, begun and given up. Its first guess has
    // the name the first guess of the day before had: nothing tells the two days apart, and Birdle's
    // own line is not sent again, because no page was loaded.
    await page.clock.fastForward('24:00:00')
    await expect(page.locator('.number')).toHaveText(`No. ${TODAY + 1}`)
    await guess(page, wrong[0])
    await sent(told, [...lost, tried(1)])
    await page.locator('.give-up').click()
    await page.locator('.give-yes').click()
    await expect(reveal(page).locator('.result')).toBeVisible()
    await sent(told, [...lost, tried(1), GAVE_UP])
    await quiet(told)
    expect(told.inOrder()).toEqual([...lost, tried(1), GAVE_UP])
    expectOnlyNames(told, [NAME, answerOf(TODAY + 1)['Common name'], ...wrong, 'lost'])
    await leaveCounted(told)
  })

  test('a game given up after two guesses: the two, and that it was given up; before the first guess the page offers no way to give up', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    const { page } = told
    const wrong = wrongGuesses(2)
    await openDaily(page)
    await sent(told, [visit, opened])
    // A game is given up after a guess or not at all: the button is drawn with the first row.
    await expect(guessBox(page)).toBeVisible()
    await expect(page.locator('.give-up')).toHaveCount(0)
    await guess(page, wrong[0])
    await guess(page, wrong[1])
    await page.locator('.give-up').click()
    await page.locator('.give-yes').click()
    await expect(reveal(page).locator('.result')).toBeVisible()
    await sent(told, [visit, opened, tried(1), tried(2), GAVE_UP])
    // The finished game loaded again tells nothing of it.
    await page.reload()
    await expect(reveal(page).locator('.result')).toBeVisible()
    await quiet(told)
    expect(told.inOrder()).toEqual([visit, opened, tried(1), tried(2), GAVE_UP, visit, opened])
    expectOnlyNames(told, [NAME, ...wrong])
    await leaveCounted(told)
  })

  test('after Accept Google Analytics is told its six events as before, and the count is told what it is told without', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL, 'granted')
    await told.context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { page } = told
    const wrong = wrongGuesses(1)

    await openDaily(page)
    await guess(page, wrong[0])
    await guess(page, NAME)
    await reveal(page).locator('button.share').click()
    await shared(page)
    await quiet(told)

    expect(told.inOrder()).toEqual([visit, opened, tried(1), solvedAt(2)])
    expect(told.hits.map(hit => [hit.get('en'), ...[...hit].filter(([key]) => key.startsWith('epn.')).map(([key, value]) => `${key.slice(4)}=${value}`)]
      .join(' '))).toEqual([
      'page_view',
      `puzzle_view puzzle_number=${TODAY}`,
      `puzzle_start puzzle_number=${TODAY}`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=1`,
      `puzzle_guess puzzle_number=${TODAY} guess_number=2`,
      `puzzle_solved puzzle_number=${TODAY} guesses=2`,
      `puzzle_share puzzle_number=${TODAY}`,
    ])
    // Neither is told of the other: no hit names the counter, and no count holds what a hit holds.
    for (const hit of told.hits) expect(hit.toString()).not.toMatch(/count\.invalid|goatcounter|birdle-(try|gave|out)/)
    expectOnlyNames(told, [NAME, ...wrong, 'puzzle_', 'guess'])
    await leaveCounted(told)
  })

  // Nothing new goes to the address for page views: with one set, it is sent the view of Birdle's
  // page as before, and the game goes where the visit goes.
  test('with a views address too, a game goes to the visits address and the views address is sent the view of the page alone', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL, 'denied', VIEWS)
    const { page } = told
    await openDaily(page)
    await guess(page, wrongGuesses(1)[0])
    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    await sent(told, [visit, opened, `${VIEWS} p=wingsearch-view-birdle e=true b=153`, tried(1), solvedAt(2)])
    await quiet(told)
    expect(told.counts.filter(count => count.to === VIEWS).map(count => count.fields.p)).toEqual(['wingsearch-view-birdle'])
    await leaveCounted(told)
  })

  // The game is then kept in memory and is gone with the page: a page loaded again has no record
  // to know the game by, and the game played on it is told from its first guess.
  test('with storage refused the game is played and counted, and counted again from its first guess once the page is loaded again', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    await told.context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('The operation is insecure.', 'SecurityError') },
      })
    })
    const { page } = told
    const wrong = wrongGuesses(1)
    await openDaily(page)
    await guess(page, wrong[0])
    await sent(told, [visit, opened, tried(1)])

    // A newcomer again, to a browser that kept nothing.
    await loadedAnew(page)
    await guess(page, wrong[0])
    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    await sent(told, [visit, opened, tried(1), visit, opened, tried(1), solvedAt(2)])
    await quiet(told)
    expect(told.inOrder()).toEqual([visit, opened, tried(1), visit, opened, tried(1), solvedAt(2)])
    await leaveCounted(told)
  })

  test('results cleared and the day\'s game played again on the same page: nothing of it is told a second time', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    const { page } = told
    await openDaily(page)
    await guess(page, wrongGuesses(1)[0])
    await guess(page, NAME)
    await sent(told, [visit, opened, tried(1), solvedAt(2)])

    await clearResults(page, 'app-daily-reveal button.results')
    await guess(page, wrongGuesses(2)[1])
    await guess(page, wrongGuesses(1)[0])
    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 3!')
    await quiet(told)

    expect(told.inOrder()).toEqual([visit, opened, tried(1), solvedAt(2)])
    await leaveCounted(told)
  })

  // The game is the one that was begun: its first guesses were told, and no number of a guess is told twice.
  test('results cleared in the middle of a game: played on, on the same page, it tells the guesses beyond those it had told, and how it ends', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    const { page } = told
    const wrong = wrongGuesses(4)
    await openDaily(page)
    await guess(page, wrong[0])
    await guess(page, wrong[1])
    await sent(told, [visit, opened, tried(1), tried(2)])

    await clearResults(page, '.open-stats')
    // The first two guesses of the game played again have numbers that were told.
    await guess(page, wrong[2])
    await guess(page, wrong[3])
    await quiet(told)
    expect(told.inOrder()).toEqual([visit, opened, tried(1), tried(2)])
    await guess(page, wrong[0])
    await sent(told, [visit, opened, tried(1), tried(2), tried(3)])
    await page.locator('.give-up').click()
    await page.locator('.give-yes').click()
    await expect(reveal(page).locator('.result')).toBeVisible()
    await sent(told, [visit, opened, tried(1), tried(2), tried(3), GAVE_UP])
    await quiet(told)
    expect(told.inOrder()).toEqual([visit, opened, tried(1), tried(2), tried(3), GAVE_UP])
    await leaveCounted(told)
  })

  // Nothing is kept for the count, so a page that is loaded again knows a game only by its record,
  // and the record is what "Clear my results" removes: the game played after that is a game.
  test('results cleared and the page loaded again: the game played then is told from its first guess, because nothing is kept that could say', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    const { page } = told
    const wrong = wrongGuesses(1)
    await openDaily(page)
    await guess(page, wrong[0])
    await sent(told, [visit, opened, tried(1)])
    await clearResults(page, '.open-stats')
    await loadedAnew(page)
    await guess(page, wrong[0])
    await guess(page, NAME)
    await expect(reveal(page).locator('.result')).toHaveText('Solved in 2!')
    await sent(told, [visit, opened, tried(1), visit, opened, tried(1), solvedAt(2)])
    await quiet(told)
    expect(told.inOrder()).toEqual([visit, opened, tried(1), visit, opened, tried(1), solvedAt(2)])
    await leaveCounted(told)
  })

  // A tab that goes out of sight in the middle of a game was counted when it was first seen, and
  // what is told of the game goes on: a guess is a guess wherever the window is. (A page that was
  // never in sight tells nothing, of itself or of a game: count.service.spec.ts.)
  test('a guess made while the page is out of sight is told like any other, once the page has been seen', async ({ browser, baseURL }) => {
    const told = await player(browser, baseURL)
    await told.context.addInitScript(() => {
      let hidden = false
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible' })
      Object.assign(window, { goOutOfSight: () => { hidden = true; document.dispatchEvent(new Event('visibilitychange')) } })
    })
    const { page } = told
    await openDaily(page)
    await sent(told, [visit, opened])
    await page.evaluate(() => (window as never as { goOutOfSight(): void }).goOutOfSight())
    expect(await page.evaluate(() => document.visibilityState)).toBe('hidden')
    await guess(page, wrongGuesses(1)[0])
    await guess(page, NAME)
    await sent(told, [visit, opened, tried(1), solvedAt(2)])
    await leaveCounted(told)
  })

  // What the counter makes of a name it is sent again by the same browser name behind the same
  // internet address is the counter's own, and no test of this site can show it: the visits
  // address counts such a name once in eight hours. What is held here is what leaves the site:
  // each browser sends its own requests, the same names, each event marked as one.
  test('two browsers with one name each send their own requests, by the same names, each event marked as one', async ({ browser, baseURL }) => {
    const players = [await player(browser, baseURL), await player(browser, baseURL, 'denied')]
    for (const told of players) {
      await openDaily(told.page)
      await guess(told.page, wrongGuesses(1)[0])
      await guess(told.page, NAME)
      await expect(reveal(told.page).locator('.result')).toHaveText('Solved in 2!')
      await quiet(told)
    }

    const [one, other] = players.map(told => told.counts)
    expect(players.map(told => told.inOrder())).toEqual([[visit, opened, tried(1), solvedAt(2)], [visit, opened, tried(1), solvedAt(2)]])
    expect(one.map(count => count.headers['user-agent'])).toEqual(other.map(count => count.headers['user-agent']))
    for (const count of [...one, ...other].filter(({ fields }) => !fields.p.startsWith('/'))) {
      expect(count.fields.e).toBe('true')
      expect(Object.keys(count.fields)).not.toContain('ns')
    }
    for (const told of players) await leaveCounted(told)
  })
})
