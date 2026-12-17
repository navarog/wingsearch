import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page, expect } from '@playwright/test'
import { dateOf, keyOfDay, poolOf } from '../src/app/daily/daily-schedule'

// What the tests of the daily puzzle share: which bird is a day's, a clock held at a day, and the
// few moves a player makes.

type Bird = {
  'Common name': string, 'Scientific name': string, id: number, Set: string, CardType: string,
  Color: string | null, Wingspan: string | number,
}
const birds: Bird[] = JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'master.json'), 'utf8'))
const pool = poolOf(birds as never)

/** The tests' own time zone, set with `test.use`: the page reads the visitor's clock. */
export const ZONE = { timezoneId: 'Europe/Bratislava', locale: 'en-GB' }

/** The day the tests play: puzzle No. 8, 12 December 2026. */
export const TODAY = 8

const answers = new Map<number, typeof birds[number]>()

/** The bird of puzzle No. `number`. */
export function answerOf(number = TODAY) {
  if (!answers.has(number)) {
    const key = keyOfDay(pool, number)
    answers.set(number, birds.find(bird => bird['Scientific name'] === key))
  }
  return answers.get(number)
}

/**
 * Birdle's hint sentences, as the repository's file has them (src/app/daily/daily-hints.json):
 * a test reads the sentence it expects there and types none.
 */
let hintFile: { hints: Record<string, string>, own: Record<string, string> }
const hints = () => hintFile ??= JSON.parse(readFileSync(join(__dirname, '..', 'src', 'app', 'daily', 'daily-hints.json'), 'utf8'))

/** The sentence that is the first hint of puzzle No. `number`, or undefined where its bird has none. */
export const sentenceOf = (number = TODAY): string | undefined => hints().hints[answerOf(number)['Scientific name']]

/** Whether the flavour text of a language (`de`) is itself that hint: the file lists the bird for the language. */
export const ownSentenceIn = (code: string, number = TODAY): boolean =>
  (hints().own[answerOf(number)['Scientific name']] ?? '').split(' ').includes(code)

/** The longest sentence of the file, and the bird it is of. */
export function longestSentence(): { sentence: string, bird: string } {
  const [key, sentence] = Object.entries<string>(hints().hints).reduce((longest, entry) => entry[1].length > longest[1].length ? entry : longest)
  return { sentence, bird: birds.find(bird => bird['Scientific name'] === key)['Common name'] }
}

/**
 * The first puzzle whose bird `fits`, among the days up to the one the tests play: a day that is
 * past, so no test names the bird of a day to come. Fails where no such day has one.
 */
export function dayThat(fits: (number: number) => boolean, what: string): number {
  for (let number = 1; number <= TODAY; number++)
    if (fits(number)) return number
  throw new Error(`No puzzle up to No. ${TODAY} has a bird ${what}.`)
}

/** Birds of the pool that are not the day's, to guess wrong with. */
export function wrongGuesses(count: number, number = TODAY): string[] {
  const answer = answerOf(number)
  return birds.filter(bird => !bird.Set.startsWith('promo') && bird !== answer).slice(40, 40 + count).map(bird => bird['Common name'])
}

/** The first bird of the pool that is not the day's and that `shows` what a test wants on the board. */
export function wrongGuessThat(shows: (bird: Bird) => boolean, number = TODAY): string {
  const answer = answerOf(number)
  return birds.find(bird => !bird.Set.startsWith('promo') && bird !== answer && shows(bird))['Common name']
}

/** The card of a bird, by the name a player types. */
export const birdNamed = (name: string) => birds.find(bird => bird['Common name'] === name)

/** A moment of the day of puzzle No. `number`, in the tests' zone (UTC+1 in December). */
export const at = (number = TODAY, time = '10:00:00') => new Date(`${dateOf(number)}T${time}+01:00`)

/**
 * The band's door "Cards": the one way from the puzzle to the list. The band stands above the
 * puzzle as above the list, and the puzzle's page has no link to the list of its own.
 */
export const cardsDoor = (page: Page) => page.locator('app-site-band nav.doors > a.door')
/** Birdle's door of the band: the way from the list to the puzzle, and on the puzzle the door of the page a visitor is on. */
export const birdleDoor = (page: Page) => page.locator('app-site-band nav.doors > app-daily-link > a')

export const guessBox = (page: Page) => page.locator('#daily-guess')
export const rows = (page: Page) => page.locator('app-daily-row')
export const reveal = (page: Page) => page.locator('app-daily-reveal')
export const helpSheet = (page: Page) => page.locator('app-daily-help dialog')

/** Opens the puzzle with the page's clock held at `now`. A newcomer's how-to-play sheet is closed unless `keepHelp`. */
export async function openDaily(page: Page, now = at(), { keepHelp = false, path = 'birdle' } = {}) {
  await page.clock.install({ time: now })
  const response = await page.goto(path)
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
  if (!keepHelp && await helpSheet(page).evaluate((sheet: HTMLDialogElement) => sheet.open))
    await helpSheet(page).getByRole('button', { name: 'Start guessing' }).click()
  return response
}

/**
 * From the puzzle to the cards by the band's door "Cards" and back by Birdle's. The puzzle's page
 * is made anew when it is come back to, as it is at every visit: what it does by itself when it
 * opens, it does again.
 */
export async function awayAndBack(page: Page) {
  await cardsDoor(page).click()
  await expect(page.locator('app-daily-page')).toHaveCount(0)
  await birdleDoor(page).click()
  await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Guesses a bird the way a player with a pointer does: types its name and picks it from the list. */
export async function guess(page: Page, name: string) {
  const before = await rows(page).count()
  await guessBox(page).fill(name)
  await page.locator('#daily-options li[role=option]', { hasText: new RegExp(`^\\s*${escaped(name)}\\s*$`) }).click()
  await expect(rows(page)).toHaveCount(before + 1)
}

/**
 * Waits until the page has drawn what the last keys changed. The app draws a moment after an
 * event, not within it, so a list read straight after typing can still be the list of the
 * letters before. Its drawing is queued for the next frame or the next task, whichever comes
 * first; a frame and then a task queued after it come after both.
 */
export const drawn = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => setTimeout(done))))

/**
 * Waits until a puzzle's page that was just made has done what it does by itself once it is first
 * drawn: opened the how-to-play sheet, or left it closed. The page decides in the pass that draws
 * it, so a test that holds the sheet to staying closed waits for that pass and the one after it
 * before it looks; a sheet that is still closed then was not opened.
 */
export async function settled(page: Page) {
  await drawn(page)
  await drawn(page)
}

/**
 * Waits until nothing on the page is moving: a new row's tiles have turned over, the reveal has
 * arrived. What is measured while it moves is not where, or as large as, it will be.
 */
export const atRest = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.getAnimations().length), { message: 'movements still running on the page' }).toBe(0)

/** The results sheet is open and shows these four figures: played, won, streak, best streak. */
export async function expectFigures(page: Page, figures: [number, number, number, number]) {
  await expect(page.locator('app-daily-stats dialog')).toBeVisible()
  await expect(page.locator('app-daily-stats .figures dd')).toHaveText(figures.map(String))
}

/** What a visitor can press on the puzzle's page: its links, buttons and fields, a row of clues, a bird of the list. */
export const CONTROLS = 'a[href], button, input, textarea, [tabindex="0"], [role="option"]'

/**
 * Of the controls `selector` finds: the ones that were looked at, each by its tag and first class,
 * and the ones among them that a tap at the middle would not reach, because something else is
 * drawn over that point. As the page stands, or with `scroll`, after each control has been
 * scrolled to the lower edge of the screen, which is where scrolling down to it, or the Tab key,
 * leaves it. A control whose middle is not on the screen is not looked at. This is the check
 * e2e/consent-placement.spec.ts makes for the filter panel.
 */
export function taps(page: Page, selector: string, scroll = false): Promise<{ looked: string[], missed: string[] }> {
  return page.evaluate(([selector, scroll]) => {
    const kind = (element: Element) => element.tagName.toLowerCase()
      + (typeof element.className === 'string' && element.className.trim() ? '.' + element.className.trim().split(/\s+/)[0] : '')
    const called = (element: Element) => `${kind(element)} "${(element.getAttribute('aria-label') || element.textContent
      || element.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`
    const looked: string[] = []
    const missed: string[] = []
    for (const element of document.querySelectorAll(selector)) {
      if (scroll) element.scrollIntoView({ block: 'end', behavior: 'instant' })
      const box = element.getBoundingClientRect()
      if (!box.width || !box.height || getComputedStyle(element).visibility === 'hidden') continue
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
      looked.push(kind(element))
      const hit = document.elementFromPoint(x, y)
      if (!hit || !(element === hit || element.contains(hit)))
        missed.push(`${called(element)}, at ${Math.round(x)},${Math.round(y)}: a tap there reaches ${hit ? called(hit) : 'nothing'}`)
    }
    return { looked, missed }
  }, [selector, scroll] as const)
}

/** What the browser keeps for the puzzle, as text. */
export const stored = (page: Page) => page.evaluate(() => localStorage.getItem('wingsearch.daily'))

/**
 * Presses Tab until `selector` has the focus.
 *
 * From the closed how-to-play sheet the keyboard goes through the footer first, whose links and
 * buttons each take a press, and then round to the page's top, through the band's doors and the
 * two buttons of the puzzle's head: seventeen presses to the guess box on a phone, with the
 * footer's eleven links and buttons of today. The limit only ends a walk that never arrives.
 */
export async function tabTo(page: Page, selector: string, most = 24) {
  for (let presses = 0; presses < most; presses++) {
    if (await page.evaluate(wanted => document.activeElement?.matches(wanted), selector)) return
    await page.keyboard.press('Tab')
  }
  expect(await page.evaluate(wanted => document.activeElement?.matches(wanted), selector), `Tab reaches ${selector}`).toBe(true)
}
