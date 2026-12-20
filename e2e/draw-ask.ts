import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Locator, Page } from '@playwright/test'
import { CONTINUE, PLACE_FRAGMENT, SIGN_WORDS } from '../src/app/art-wanted/draw-ask-words'
import { expect, tiles } from './fixtures'
import { shows } from './open-page'

// What art-wanted.spec.ts and draw-ask.spec.ts share: the cards they take, each by the list of the
// birds for which no free painted plate was found (src/app/art-wanted/art-wanted.json) and by the
// files of the build, and how they find the sign under a card and the place the sign opens.
//
// No test names a bird for being on the list or for having no plate: each takes the first card of
// its kind, so that a list that changes changes no test. And no test needs a card that the pack may
// not have: a bird without a plate that is not on the list is no card of a pack in which every bird
// has a plate or carries the sign, so a test that needs one makes it, from a bird that carries the
// sign, on a visit whose list lacks that bird (TAKEN_OFF_THE_LIST).

export interface Card { id: number, name: string, hummingbird: boolean }
type Row = Record<string, unknown> & { id: number }
export const SITE = process.env.E2E_SITE || 'dist/wingsearch'
export const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
export const ROWS: Row[] = [...data('master.json'), ...data('hummingbirds.json')].sort((a: Row, b: Row) => a.id - b.id)
export const PLATES: Record<string, unknown> = data('extra-assets.json').plates
export const cardOf = (row: Row): Card => ({ id: row.id, name: String(row['Common name']), hummingbird: row.CardType === 'Hummingbird' })
/** The list as the repository has it: its ids, which the build holds in its script and nowhere else, and each id's name. */
export const FILE: { ids: number[], birds: Record<string, string> } =
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'app', 'art-wanted', 'art-wanted.json'), 'utf8'))
export const IDS = FILE.ids
export const LISTED = new Set(IDS)

/** The cards that carry the sign on their page: on the list, and without a plate. */
export const CARRYING: Card[] = ROWS.filter(row => LISTED.has(row.id) && !(row.id in PLATES)).map(cardOf)
export const BIRD = CARRYING.find(card => !card.hummingbird)
export const SECOND = CARRYING.filter(card => !card.hummingbird)[1]
export const HUMMINGBIRD = CARRYING.find(card => card.hummingbird)
/**
 * The bird a test takes off the list: the last bird that carries the sign. It has no plate and is on
 * the list as the repository has it. On a visit whose list lacks it (`withList()` in
 * art-wanted.spec.ts) it is a bird without a plate that is not on the list, which the pack itself
 * need not have.
 */
export const TAKEN_OFF_THE_LIST = CARRYING.filter(card => !card.hummingbird).at(-1)
/** A bird that has a plate and is not on the list. */
export const WITH_PLATE = cardOf(ROWS.find(row => row.CardType === 'Bird' && !LISTED.has(row.id) && row.id in PLATES))
/** The first bonus card, and a number that is no card's. */
export const BONUS: Row = data('bonus.json')[0]
export const NO_CARD = 99999

export const WORDS = SIGN_WORDS
export const GO_ON = CONTINUE
export const OPENS = 'opens GitHub in a new tab'
export const FORM = 'https://github.com/navarog/wingsearch/issues/new'
// The form's address as the site writes it: every character but letters, digits and `-._~` as a percent escape.
const escaped = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
export const formOf = (card: Card) => `${FORM}?template=bird-art.yml&title=${escaped('Bird art: ' + card.name)}&bird=${escaped(card.name)}&card=${card.id}`
/** The place's address for a card, from the site's own folder: the card's address and the place's name after a `#`. */
export const placeOf = (card: Pick<Card, 'id'> | number) => `card/${typeof card === 'number' ? card : card.id}#${PLACE_FRAGMENT}`

const exact = (name: string) => new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`)
/** A card's tile in the list, by the name printed on the card. */
export const tileOf = (page: Page, card: Pick<Card, 'name'>) =>
  tiles(page).filter({ has: page.locator('app-bird-card .title, app-hummingbird-card .title', { hasText: exact(card.name) }) })
/** The sign, wherever it is drawn inside `within`. */
export const sign = (within: Locator | Page) => within.locator('app-art-wanted a.art-wanted')
/** What holds the card on its page: the card's place, the sign's line under it, and the links to the species. */
export const wrapper = (page: Page) => page.locator('.card-page .sheet .card-wrapper')
/** The card's place on its page: the card and nothing else. */
export const face = (page: Page) => page.locator('.card-page .sheet .card-content')
/** The place the sign opens, and the panel it lies in over the card's page. */
export const ask = (page: Page) => page.locator('app-draw-ask')
export const askPanel = (page: Page) => page.locator('.cdk-overlay-pane.draw-ask-panel')

export const frames = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/** The list with one card searched for, at rest. */
export async function find(page: Page, card: Card) {
  await page.goto(`./?find=${encodeURIComponent(card.name)}`)
  await expect(tileOf(page, card)).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
  return tileOf(page, card)
}

/** The card's page, opened by its address, whole and at rest. It answers with what holds the card there. */
export async function open(page: Page, card: Card) {
  await page.goto(`card/${card.id}`)
  await shows(page, card.id, { plate: card.id in PLATES })
  return wrapper(page)
}

/**
 * Waits until the place is open and at rest: it is drawn, it has opened to its size, and the
 * keyboard is with it, which the dialog sees to once it has opened.
 */
export async function placeOpen(page: Page) {
  await expect(ask(page)).toHaveCount(1)
  await expect(ask(page)).toBeVisible()
  await expect(page.locator('.draw-ask-panel .mat-mdc-dialog-container')).toBeFocused()
  await expect.poll(() => page.locator('.draw-ask-panel .mat-mdc-dialog-surface').evaluate(surface =>
    ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(surface).transform)), { message: 'the place has opened to its size' }).toBe(true)
}

/** Waits until no place is open, and the page under it has been drawn again. */
export async function placeGone(page: Page) {
  await expect(ask(page)).toHaveCount(0)
  await frames(page)
}
