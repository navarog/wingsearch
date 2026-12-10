import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { expect } from './fixtures'
import { bonusSearchMap } from '../src/app/store/bonus-search-map'

// The texts of a drawn bonus card, read where a browser has laid them, and the measure that says
// when one of them lies on another or leaves the card. room-on-a-bonus-card.spec.ts asks it of
// every bonus card in every place the site draws one.
//
// A text of a card is its title, its condition, each of its scoring lines, its explanation and its
// share of cards ("(25% of cards)").
//
// WHAT IS READ. For every run of letters that the browser laid on one line, its box
// (Range.getClientRects() over each text node). Such a box is the font's own: from its ascent to its
// descent, which in the card's faces is taller than the letters and taller than the line the text
// is set in. And the box of every picture in a text (a symbol of the condition, the feather of a
// scoring line).
//
// ON ANOTHER TEXT. Two boxes of letters of two different texts share what their rectangles have in
// common. They count when they share more than 1 px across and more than half the height of the less
// tall of the two (`HALF`). Half, because the boxes are taller than the letters: two lines that read
// clean share up to 0.4 of a box (the English Forest Ranger's condition and its first scoring line do,
// in the list), and the first card that did not read clean, before the condition was fitted, shared
// three quarters.
//
// OUTSIDE THE CARD. A line of letters whose line (its box less the half-leading above and under it,
// as fit-text.spec.ts takes a line) ends more than 1 px outside the card, on any side, and a picture
// that does.
//
// WHAT IT CANNOT SEE. The letters themselves: two boxes can share less than half while a descender
// touches a capital, and more than half is counted where the letters happen not to touch. A text
// that something around the card cuts off (a tile of the list hides what leaves it: such a text is
// outside the card, and is counted for that). A text that is not drawn at all. A text that is too
// small to read: what a fit ended at is held by the sizes the spec lists, not by this measure.

export const HALF = 0.5

/** left, top, right, bottom, in px from the card's top left corner. */
type Box = [number, number, number, number]

export interface Text {
  /** `title`, `condition`, `points 1`…, `explanation`, `share`. */
  name: string
  /** The size its letters are set in, and the size a fit wrote on it ('' where the stylesheet's stands). */
  size: number
  fitted: string
  /** Each run of letters on one line, with the height of the line it is set in. */
  runs: [...Box, number][]
  pictures: Box[]
}

export interface Drawn {
  /** The card's name as drawn, and its condition's letters: together they say which card it is. */
  name: string
  words: string
  width: number
  height: number
  texts: Text[]
}

/** Reads every bonus card under `selector`, in the page. Self-contained: it is sent to the browser as it is written. */
export const readCards = (selector: string): Drawn[] => [...document.querySelectorAll(selector)].map(card => {
  const wrapper = card.querySelector('.content-wrapper')
  const frame = wrapper.getBoundingClientRect()
  const px = (n: number) => Math.round(n * 100) / 100
  const box = (r: DOMRect): [number, number, number, number] =>
    [px(r.left - frame.left), px(r.top - frame.top), px(r.right - frame.left), px(r.bottom - frame.top)]
  const texts: Text[] = []
  const add = (name: string, el: HTMLElement | null) => {
    if (!el) return
    const runs: Text['runs'] = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue
      const line = parseFloat(getComputedStyle(node.parentElement).lineHeight)
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        if (rect.width >= 0.01 && rect.height >= 0.01) runs.push([...box(rect), px(line)])
      }
    }
    texts.push({
      name, size: px(parseFloat(getComputedStyle(el).fontSize)), fitted: el.style.fontSize, runs,
      pictures: [...el.querySelectorAll('img')].map(img => box(img.getBoundingClientRect())),
    })
  }
  add('title', wrapper.querySelector(':scope > .title'))
  const condition = wrapper.querySelector<HTMLElement>(':scope > .description')
  add('condition', condition)
  wrapper.querySelectorAll<HTMLElement>(':scope > .points > .condition').forEach((line, i) => add(`points ${i + 1}`, line))
  add('explanation', wrapper.querySelector(':scope > .explanation'))
  add('share', wrapper.querySelector(':scope > .percentage'))
  return {
    name: (wrapper.querySelector(':scope > .title')?.textContent || '').replace(/\s+/g, ' ').trim(),
    words: condition?.textContent || '',
    width: px(frame.width), height: px(frame.height), texts,
  }
})

/**
 * Waits, in the page, until the cards under `selector` stand still: the fonts are in, no picture
 * of a card is outstanding and nothing over the page is moving, and then two frames, in which the
 * cards' texts are fitted. Says how many cards there are.
 */
export const atRest = async (selector: string): Promise<number> => {
  const frame = () => new Promise(done => requestAnimationFrame(done))
  await document.fonts.ready
  await frame()
  await frame()
  const since = performance.now()
  for (;;) {
    const waiting = [...document.querySelectorAll(selector)]
      .reduce((n, card) => n + [...card.querySelectorAll('img')].filter(img => !img.complete).length, 0)
    const moving = document.querySelector('.cdk-overlay-container')?.getAnimations({ subtree: true }).length || 0
    if ((!waiting && !moving) || performance.now() - since > 10_000) break
    await frame()
  }
  await document.fonts.ready
  await frame()
  await frame()
  return document.querySelectorAll(selector).length
}

const tall = (box: number[]) => box[3] - box[1]

/** The lines of a text: its runs of letters, gathered where one's middle lies inside another's height. */
export function linesOf(text: Text): Box[] {
  const lines: Box[] = []
  for (const run of [...text.runs].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    const middle = (run[1] + run[3]) / 2
    const line = lines.find(l => middle > l[1] && middle < l[3])
    if (line) {
      line[0] = Math.min(line[0], run[0]); line[1] = Math.min(line[1], run[1])
      line[2] = Math.max(line[2], run[2]); line[3] = Math.max(line[3], run[3])
    } else lines.push([run[0], run[1], run[2], run[3]])
  }
  return lines
}

export interface Verdict {
  /** What is wrong with the card, a sentence each; empty when nothing is. */
  faults: string[]
  /** The most two texts' boxes of letters share, as a part of the less tall box, and between which texts. */
  most: { part: number, px: number, between: string }
}

/** The measure, of one drawn card. */
export function judge(card: Drawn): Verdict {
  const faults: string[] = []
  let most = { part: 0, px: 0, between: '' }
  card.texts.forEach((a, i) => card.texts.slice(i + 1).forEach(b => {
    const kinds: [string, number[][], number[][]][] = [
      ['', a.runs, b.runs], ['a picture of ', a.pictures, [...b.runs, ...b.pictures]], ['a picture under ', a.runs, b.pictures],
    ]
    for (const [kind, upper, lower] of kinds) {
      let worst: { part: number, px: number } = null
      for (const x of upper) for (const y of lower) {
        const across = Math.min(x[2], y[2]) - Math.max(x[0], y[0])
        const down = Math.min(x[3], y[3]) - Math.max(x[1], y[1])
        if (across <= 1 || down <= 0) continue
        const part = down / Math.min(tall(x), tall(y))
        if (!worst || part > worst.part) worst = { part, px: down }
      }
      if (!worst) continue
      if (!kind && worst.part > most.part) {
        most = { part: +worst.part.toFixed(3), px: +worst.px.toFixed(2), between: `${a.name} / ${b.name}` }
      }
      if (worst.part > HALF) faults.push(`${kind}${a.name} on ${b.name}`)
    }
  }))
  for (const text of card.texts) {
    let by = 0
    for (const run of text.runs) {
      const halfLeading = Math.max(0, (tall(run) - run[4]) / 2)
      by = Math.max(by, -run[0], run[2] - card.width, -(run[1] + halfLeading), run[3] - halfLeading - card.height)
    }
    for (const p of text.pictures) by = Math.max(by, -p[0], p[2] - card.width, -p[1], p[3] - card.height)
    if (by > 1) faults.push(`${text.name} outside the card`)
  }
  return { faults: [...new Set(faults)], most }
}

// Which card a drawn card is. A drawn card says its name and its condition and no id, and two cards
// of a language can share a name (the French file names 1025 and 1044 alike), so the condition's
// letters go with the name.

const read = (path: string) => JSON.parse(readFileSync(join(__dirname, '..', path), 'utf8'))
const plain = (name: string) => name.replace(/\[.*?\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
const letters = (text: string) => text.replace(/<[^>]*>/g, '').replace(/\[.*?\]/g, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

interface BonusData { id: number, 'Bonus card': string, Condition: string, 'VP Average': number }
interface BirdData { id: number }

export const BONUS: BonusData[] = read('src/assets/data/bonus.json')
const BIRDS: BirdData[] = read('src/assets/data/master.json')
const HUMMINGBIRDS: BirdData[] = read('src/assets/data/hummingbirds.json')

/** The languages of the site, read from its one list: English, which has no file, and every other code. */
export const LANGUAGES: string[] = read('i18n/languages.json').map((language: { code: string }) => language.code)

export interface LanguageFacts {
  /** The id of a drawn card, or undefined where no card of the language has that name and condition. */
  idOf(card: Drawn): number | undefined
  /** The cards a bird's page can show among its compatible bonus cards. */
  inStrip: number[]
  /** Birds whose pages together show every one of them, fewest first tried. */
  birds: number[]
  /** The cards in the row beside a bonus card's own card: every other card with an average of points that shares a bird with it. */
  beside(id: number): number[]
}

/** What a language's file says that the spec needs: its cards' names and conditions, and which birds its name cards count. */
export function factsOf(code: string): LanguageFacts {
  const file = code === 'en' ? { birds: {}, bonuses: {} } : read(`src/assets/data/i18n/${code}.json`)
  const names = new Map<string, { id: number, words: string }[]>()
  for (const card of BONUS) {
    const own = file.bonuses?.[card.id] || {}
    const name = plain(String(own.Name || '').trim() || card['Bonus card'])
    if (!names.has(name)) names.set(name, [])
    names.get(name).push({ id: card.id, words: letters(String(own.Condition || '').trim() || card.Condition) })
  }
  // A bird as the site has it in the language, as far as a bonus card asks (`translateBirds` in the
  // reducer). The four cards that go by a bird's name go by the names of the language (see "Why the
  // language handlers re-run the search" in CLAUDE.md): the file has each bird's own answer for them.
  // And one card, the Pellet Dissector, goes by words of the power text, which the site reads in the
  // text the language has: the cards it counts there are not the cards it counts in English.
  const inLanguage = (bird: BirdData) => {
    const own = file.birds?.[bird.id]
    if (code === 'en' || !own) return bird
    const power = String(own['Power text'] ?? '').trim()
    return {
      ...bird, ...(power ? { 'Power text': power } : {}),
      Anatomist: own.Anatomist, Cartographer: own.Cartographer, Historian: own.Historian, Photographer: own.Photographer,
    }
  }
  const candidates = BONUS.filter(card => card['VP Average'])
  // The birds each bonus card counts, hummingbirds among them, as the row beside a card asks it
  // (`relatedBonusCards` in carousel-bonuses.ts).
  const counts = new Map(BONUS.map(card => [card.id, new Set([...BIRDS, ...HUMMINGBIRDS].map(inLanguage)
    .filter(bird => bonusSearchMap[card.id].callbackfn(bird as never)).map(bird => bird.id))]))
  const shows = new Map(BIRDS.map(bird => [bird.id, candidates.filter(card => counts.get(card.id).has(bird.id)).map(card => card.id)]))
  const inStrip = [...new Set([...shows.values()].flat())].sort((a, b) => a - b)
  const wanted = new Set(inStrip)
  const birds: number[] = []
  while (wanted.size) {
    let best: { bird: number, gain: number, cards: number[] } = null
    for (const [bird, cards] of shows) {
      const gain = cards.filter(id => wanted.has(id)).length
      if (!best || gain > best.gain) best = { bird, gain, cards }
    }
    birds.push(best.bird)
    best.cards.forEach(id => wanted.delete(id))
  }
  return {
    idOf: card => {
      const cards = names.get(plain(card.name)) || []
      return (cards.length > 1 ? cards.find(candidate => candidate.words === letters(card.words)) : cards[0])?.id
    },
    inStrip, birds,
    beside: id => candidates.filter(card => card.id !== id && [...counts.get(card.id)].some(bird => counts.get(id).has(bird)))
      .map(card => card.id).sort((a, b) => a - b),
  }
}

/** The card a bonus card's own address opens. */
export const OWN_CARD = '.card-detail-panel .card-content > app-bonus-card'
/** The compatible cards beside it (under it on a phone). */
export const ROW_CARDS = '.card-detail-panel .carousel app-bonus-card'
/** A bonus card's tile in the list. */
export const TILES = '.card-grid .card-tile app-bonus-card'
/** The compatible bonus cards on a bird's page. */
export const STRIP_CARDS = 'app-bonus-strip app-bonus-card'

/** Waits until the page shows the language: its file has arrived and the cards are drawn in it. */
export const inLanguage = (page: Page, language: string) =>
  page.waitForFunction(code => document.documentElement.lang === code, language)

/**
 * Shows the bonus card `id` and waits until its own card is drawn and stands still. With `loadIn` it
 * loads the card's address and waits for that language; without, it goes on to the card inside the
 * open page, the way Back and Forward do. `named` says whether a drawn card is this card.
 * The order matters: first the card is this card, then the page comes to rest, and only then is
 * anything read, so that a card is never read between its being drawn and its being fitted.
 */
export async function showBonusCard(page: Page, id: number, named: (card: Drawn) => boolean, loadIn?: string) {
  if (loadIn) {
    await page.goto(`card/${id}`)
    await inLanguage(page, loadIn)
  } else await page.evaluate(id => {
    history.pushState(null, '', new URL(`card/${id}`, document.baseURI).pathname)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, id)
  await page.locator(OWN_CARD).waitFor()
  await expect(async () => {
    const [card] = await page.evaluate(readCards, OWN_CARD)
    expect(!!card && named(card), `the open page shows bonus card ${id}`).toBe(true)
  }).toPass({ intervals: [10, 20, 40, 80], timeout: 15_000 })
  await page.evaluate(atRest, '.card-detail-panel app-bonus-card')
}
