import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { expect, openFilters } from './fixtures'
import { Drawn, judge, linesOf, Text } from './card-texts'
// Where a step of a scoring ends: the app's own rule, from a file that imports nothing.
import { STEP_END } from '../src/app/bonus-card/step-end'

// The suggestions of the bonus cards field, read where a browser has laid them, and the measure
// that says what is wrong with a row. bonus-options.spec.ts asks it of every card, in every
// language, at several widths of the open list.
//
// A row is a bonus card: its name, what it asks for (the condition), every step of its scoring and
// its note, one under the other over the row's whole width. A step is one block: its words and its
// number with the feather beside them, on one line of text.
//
// WHAT IS READ. For every part of a row its box, the box of every run of letters that the browser
// laid on one line (Range.getClientRects() over each text node) and the box of every picture in
// it; what the part holds beside what it shows (`scrollHeight` beside `clientHeight`); and the
// rules a cut is made with. Every box is in px from the row's own top left corner, so a row that is
// scrolled out of the open list is read like one in it.
//
// WHAT COUNTS AS LYING ON ANOTHER is card-texts.ts's measure (`judge`), handed a row in the place of
// a card: two boxes of two parts that share more than 1 px across and more than half the height of
// the less tall of the two. The parts are the name, the condition, the words of each step, the
// number of each step with its feather, and the note as far as it is shown. A step's number and its
// feather are one part: the feather is tucked against the number, as the card draws it.
//
// WHAT IT CANNOT SEE. The letters themselves, as card-texts.ts says of its measure. And the
// ellipsis of a note that is cut: no page says where one is drawn. A note is held to the rule that
// draws one (two lines, then the cut), to the lines it has and the lines it shows, and one test
// looks at the pixels at the end of a cut note (bonus-options.spec.ts).

/** A row of the open list. */
export const OPTION = 'mat-option.bonus-card-option'
/** The open list. */
export const PANEL = '.mat-mdc-autocomplete-panel'
/** The field the list hangs from. */
export const FIELD = 'mat-form-field.long-field'

type Box = [number, number, number, number]
type Run = [...Box, number]

/** What an element holds beside what it shows, and the rules that cut a text. */
export interface Holds {
  clientW: number, scrollW: number, clientH: number, scrollH: number
  clamp: string, textOverflow: string, overflow: string
}

/** A part of a row that is a text: the name, the condition, the note. */
export interface Block extends Holds {
  box: Box
  runs: Run[]
  pictures: Box[]
  /** Its text, spaces made one. */
  text: string
  size: number
}

/** A piece of a step: words, or a number with its feather. */
export interface Piece { point: boolean, text: string, runs: Run[], pictures: Box[], size: number }

/** A step of the scoring: one block. */
export interface Step extends Holds {
  box: Box
  text: string
  /** The pictures it draws, by the names of their files, in order. */
  marks: string[]
  pieces: Piece[]
}

export interface Row {
  index: number
  name: Block
  condition: Block
  /** The scoring line; null where the row has none. */
  points: (Holds & { box: Box }) | null
  steps: Step[]
  note: Block | null
  w: number
  h: number
  /** The row less its own room at the sides: where its texts begin and end. */
  inner: [number, number]
  /** The room the row keeps above and under what it holds, and the line at its top. */
  room: [number, number]
  edge: number
  holds: Holds
  active: boolean
  /** Where the row is in the window. */
  at: Box
}

export interface OpenList {
  window: [number, number]
  /** The open list in the window, and what it holds beside what it shows. */
  panel: { box: Box, clientW: number, scrollW: number, clientH: number, scrollH: number, scrollTop: number }
  /** The field's own box, which the list hangs from. */
  field: Box
  rows: Row[]
}

/** Reads the open list, in the page. Self-contained: it is sent to the browser as it is written. */
export const readOptions = (): OpenList => {
  const px = (n: number) => Math.round(n * 100) / 100
  const panel = document.querySelector<HTMLElement>('.mat-mdc-autocomplete-panel')
  const whole = (r: DOMRect): Box => [px(r.left), px(r.top), px(r.right), px(r.bottom)]
  const holds = (el: HTMLElement) => {
    const s = getComputedStyle(el)
    return {
      clientW: el.clientWidth, scrollW: el.scrollWidth, clientH: el.clientHeight, scrollH: el.scrollHeight,
      clamp: s.webkitLineClamp, textOverflow: s.textOverflow, overflow: s.overflowY,
    }
  }
  const rows = [...panel.querySelectorAll<HTMLElement>('mat-option.bonus-card-option')].map((option, index) => {
    const frame = option.getBoundingClientRect()
    const style = getComputedStyle(option)
    const box = (r: DOMRect): Box => [px(r.left - frame.left), px(r.top - frame.top), px(r.right - frame.left), px(r.bottom - frame.top)]
    const drawn = (el: HTMLElement) => {
      const runs: Run[] = []
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue
        const line = parseFloat(getComputedStyle(node.parentElement).lineHeight)
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const rect of range.getClientRects()) if (rect.width >= 0.01 && rect.height >= 0.01) runs.push([...box(rect), px(line)])
      }
      return {
        // A picture that is in the row and has no size is not drawn.
        runs, pictures: [...el.querySelectorAll('img')].map(img => img.getBoundingClientRect()).filter(r => r.width >= 0.01 && r.height >= 0.01).map(box),
        text: el.textContent.replace(/\s+/g, ' ').trim(), size: px(parseFloat(getComputedStyle(el).fontSize)),
      }
    }
    const block = (el: HTMLElement | null) => el ? { box: box(el.getBoundingClientRect()), ...drawn(el), ...holds(el) } : null
    const points = option.querySelector<HTMLElement>('.points')
    const host = option.querySelector<HTMLElement>('app-bonus-card-option')
    const hostStyle = getComputedStyle(host)
    return {
      index,
      name: block(option.querySelector('.name')),
      condition: block(option.querySelector('.description')),
      points: points ? { box: box(points.getBoundingClientRect()), ...holds(points) } : null,
      steps: [...option.querySelectorAll<HTMLElement>('.points .condition')].map(step => ({
        box: box(step.getBoundingClientRect()),
        text: step.textContent.replace(/\s+/g, ' ').trim(),
        marks: [...step.querySelectorAll('img')].map(img => /([a-z\-_]+)\.webp$/.exec(img.getAttribute('src'))?.[1] ?? img.getAttribute('src')),
        pieces: [...step.querySelectorAll<HTMLElement>('.part')].map(part => ({ point: part.classList.contains('point'), ...drawn(part) })),
        ...holds(step),
      })),
      note: block(option.querySelector('.explanation')),
      w: px(frame.width), h: px(frame.height),
      inner: [px(parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)),
        px(frame.width - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth))] as [number, number],
      room: [px(parseFloat(hostStyle.paddingTop)), px(parseFloat(hostStyle.paddingBottom))] as [number, number],
      edge: px(parseFloat(style.borderTopWidth)),
      holds: holds(option),
      active: option.classList.contains('mat-mdc-option-active'),
      at: whole(frame),
    }
  })
  return {
    window: [innerWidth, innerHeight],
    panel: {
      box: whole(panel.getBoundingClientRect()), clientW: panel.clientWidth, scrollW: panel.scrollWidth,
      clientH: panel.clientHeight, scrollH: panel.scrollHeight, scrollTop: panel.scrollTop,
    },
    field: whole(document.querySelector('mat-form-field.long-field .mat-mdc-text-field-wrapper').getBoundingClientRect()),
    rows,
  }
}

/**
 * Waits, in the page, until the open list stands still: the fonts are in, no picture of a row is
 * outstanding, nothing over the page is moving, and the list's own box has been the same for ten
 * frames. The list opens with a movement of its own, and a row read during it is smaller than it is.
 */
export const listAtRest = async (): Promise<void> => {
  const frame = () => new Promise(done => requestAnimationFrame(done))
  const box = () => {
    const panel = document.querySelector('.mat-mdc-autocomplete-panel')
    const r = panel?.getBoundingClientRect()
    return r ? [r.left, r.top, r.width, r.height, panel.scrollHeight].join(' ') : ''
  }
  await document.fonts.ready
  let same = 0
  let last = ''
  for (const since = performance.now(); performance.now() - since < 15_000;) {
    const waiting = [...document.querySelectorAll<HTMLImageElement>('mat-option.bonus-card-option img')].filter(img => !img.complete).length
    const moving = document.querySelector('.cdk-overlay-container')?.getAnimations({ subtree: true }).length || 0
    const now = box()
    same = !waiting && !moving && now && now === last ? same + 1 : 0
    last = now
    if (same >= 10) break
    await frame()
  }
  await document.fonts.ready
  await frame()
  await frame()
}

/**
 * Opens the list of the bonus cards field and waits until it stands still. By a press on the
 * field, where a visitor presses it, or by the keyboard: the keyboard is put on the field, which
 * opens the list, and a key that moves nothing says that the keyboard works it.
 */
export async function openBonusList(page: Page, by: 'press' | 'keys' = 'press') {
  await openFilters(page)
  const field = page.locator(FIELD)
  if (by === 'press') await field.click()
  else {
    await field.locator('input').focus()
    await page.keyboard.press('Shift')
  }
  await expect(page.locator(OPTION).first()).toBeVisible()
  await page.evaluate(listAtRest)
}

// What a row has to say: the card as the site has it in a language.

const read = (path: string) => JSON.parse(readFileSync(join(__dirname, '..', path), 'utf8'))
const plain = (name: string) => name.replace(/\[.*?\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
/** A text by its letters and digits alone: its markup, the marks of its pictures, its spaces and its signs taken out. */
export const letters = (text: string) => text.replace(/<[^>]*>/g, '').replace(/\[.*?\]/g, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
/** A text of the data as a row says it: the marks of its pictures and its markup taken out, spaces made one. */
export const said = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\[[a-z\-_]+\]/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
/** The pictures a text of the data asks for, by the names of their marks, in order. */
export const marksOf = (text: string) => [...text.matchAll(/\[([a-z\-_]+)\]/g)].map(mark => mark[1])

interface BonusData { id: number, 'Bonus card': string, Condition: string, 'Explanatory text': string | null, VP: string | null }

/** Every bonus card of the site's data. */
export const BONUS_CARDS: BonusData[] = read('src/assets/data/bonus.json')

export interface CardFacts {
  id: number
  /** The card's English name, for a message. */
  english: string
  name: string
  condition: string
  /** Every step of its scoring, as the data writes it, in the data's order. */
  steps: string[]
  note: string
}

/**
 * The bonus cards as the site has them in a language: a text the language's file has, and the
 * English one where it has none (`translateBonuses` in the reducer).
 */
export function cardsIn(code: string): CardFacts[] {
  const file = code === 'en' ? {} : read(`src/assets/data/i18n/${code}.json`).bonuses ?? {}
  return BONUS_CARDS.map(card => {
    const own = file[card.id] ?? {}
    const text = (key: string, english: string | null) => String(own[key] ?? '').trim() || String(english ?? '')
    return {
      id: card.id, english: card['Bonus card'], name: text('Name', card['Bonus card']), condition: text('Condition', card.Condition),
      steps: text('VP', card.VP).split(STEP_END).filter(step => step.trim()), note: text('Explanatory text', card['Explanatory text']),
    }
  })
}

/** Which card a row is: a row says its name and its condition and no id, and two cards of a language can share a name. */
export function cardOf(row: Row, cards: CardFacts[]): CardFacts | undefined {
  const named = cards.filter(card => plain(card.name) === plain(row.name.text))
  return named.length > 1 ? named.find(card => letters(card.condition) === letters(row.condition.text)) : named[0]
}

// The measure.

/** What can be wrong with a row, each a list of sentences: empty where nothing is. */
export interface Faults {
  /** (a) A part of the row lies on another: the name, the condition, a step's words, a step's number, the note. */
  onEachOther: string[]
  /** (b) Something of the row lies outside it, or the row is wider than the list. */
  outside: string[]
  /** (c) The row is not as tall as what it holds: a part holds more than it shows, or the room above or under is not the row's own. */
  height: string[]
  /** (d) A step of the card's scoring is not in the row, whole and in the data's order; or the name, the condition or the note is not the card's. */
  steps: string[]
  /** (e) A number does not stand beside its step's words, on their line. */
  number: string[]
  /** (f) The name, the condition or the note has less than the row's whole width. */
  width: string[]
  /** The note is not whole where it has two lines or fewer, or not cut after two lines where it has more. */
  note: string[]
  /** A text other than the note is cut. */
  cut: string[]
}

const tall = (box: number[]) => box[3] - box[1]
const middle = (box: number[]) => (box[1] + box[3]) / 2
const NEAR = 0.6
const far = (a: number, b: number) => Math.abs(a - b) > NEAR
const linesIn = (runs: number[][], pictures: number[][]): Box[] =>
  linesOf({ name: '', size: 0, fitted: '', runs: [...runs, ...pictures.map(p => [...p, 0])] as Text['runs'], pictures: [] })

/** The lines of a note, and those of them that it shows: a line counts as shown when its middle lies inside the note's own box. */
export function noteLines(note: Block): { whole: number, shown: number } {
  const lines = linesIn(note.runs, note.pictures)
  return { whole: lines.length, shown: lines.filter(line => middle(line) > note.box[1] && middle(line) < note.box[3]).length }
}

/** How many lines of a note a row shows before it cuts. */
export const NOTE_LINES = 2

/** What is wrong with a row, by what it has to say (`card`) and by the list it stands in. */
export function faultsOf(row: Row, card: CardFacts | undefined, list: OpenList): Faults {
  const faults: Faults = { onEachOther: [], outside: [], height: [], steps: [], number: [], width: [], note: [], cut: [] }

  // (a) and (b): card-texts.ts's measure, with the row in the card's place.
  const shownOf = (note: Block): Pick<Text, 'runs' | 'pictures'> => ({
    runs: note.runs.filter(run => middle(run) > note.box[1] && middle(run) < note.box[3]),
    pictures: note.pictures.filter(picture => middle(picture) > note.box[1] && middle(picture) < note.box[3]),
  })
  const text = (name: string, size: number, part: Pick<Text, 'runs' | 'pictures'>): Text => ({ name, size, fitted: '', ...part })
  const texts: Text[] = [text('the name', row.name.size, row.name), text('the condition', row.condition.size, row.condition)]
  row.steps.forEach((step, i) => {
    const words = step.pieces.filter(piece => !piece.point)
    const numbers = step.pieces.filter(piece => piece.point)
    if (words.length) texts.push(text(`the words of step ${i + 1}`, words[0].size,
      { runs: words.flatMap(piece => piece.runs), pictures: words.flatMap(piece => piece.pictures) }))
    if (numbers.length) texts.push(text(`the number of step ${i + 1}`, numbers[0].size,
      { runs: numbers.flatMap(piece => piece.runs), pictures: numbers.flatMap(piece => piece.pictures) }))
  })
  if (row.note) texts.push(text('the note', row.note.size, shownOf(row.note)))
  const drawn: Drawn = { name: row.name.text, words: row.condition.text, width: row.w, height: row.h, texts }
  for (const fault of judge(drawn).faults) {
    if (fault.endsWith(' outside the card')) faults.outside.push(fault.replace(' outside the card', ' outside the row'))
    else faults.onEachOther.push(fault)
  }
  if (row.w > list.panel.clientW + NEAR) faults.outside.push(`the row is ${row.w}px wide in a list of ${list.panel.clientW}px`)
  if (row.holds.scrollW > row.holds.clientW) faults.outside.push(`the row holds ${row.holds.scrollW}px across and shows ${row.holds.clientW}px`)

  // (c) As tall as what it holds.
  const parts: [string, Holds][] = [['the name', row.name], ['the condition', row.condition],
    ...(row.points ? [['the scoring line', row.points] as [string, Holds]] : []),
    ...row.steps.map((step, i) => [`step ${i + 1}`, step] as [string, Holds])]
  for (const [name, part] of parts) {
    if (part.scrollH > part.clientH + 1 || part.scrollW > part.clientW + 1)
      faults.height.push(`${name} holds ${part.scrollW}x${part.scrollH}px and shows ${part.clientW}x${part.clientH}px`)
  }
  if (row.holds.scrollH > row.holds.clientH + 1) faults.height.push(`the row holds ${row.holds.scrollH}px down and shows ${row.holds.clientH}px`)
  const last = row.note ?? row.points ?? row.condition
  const [above, under] = [row.name.box[1] - row.edge, row.h - last.box[3]]
  if (far(above, row.room[0])) faults.height.push(`${above.toFixed(1)}px above the name, where the row's own room is ${row.room[0]}px`)
  if (far(under, row.room[1])) faults.height.push(`${under.toFixed(1)}px under the last part, where the row's own room is ${row.room[1]}px`)

  // (d) What the row says is the card.
  if (!card) faults.steps.push(`no card of the language has the name "${row.name.text}" with this condition`)
  else {
    // The condition and the note by their letters: two conditions are tables, whose cells a text runs together.
    if (letters(row.condition.text) !== letters(card.condition)) faults.steps.push(`the condition reads "${row.condition.text}", the card's is "${said(card.condition)}"`)
    if (row.steps.length !== card.steps.length) faults.steps.push(`${row.steps.length} steps drawn, the card has ${card.steps.length}: ${card.steps.join(';')}`)
    row.steps.forEach((step, i) => {
      const wanted = card.steps[i]
      if (wanted === undefined) return
      if (step.text !== said(wanted)) faults.steps.push(`step ${i + 1} reads "${step.text}", the card's is "${said(wanted)}"`)
      if (step.marks.join(' ') !== marksOf(wanted).join(' ')) faults.steps.push(`step ${i + 1} draws [${step.marks}], the card's has [${marksOf(wanted)}]`)
      if (!step.pieces.some(piece => piece.runs.length + piece.pictures.length)) faults.steps.push(`step ${i + 1} is in the row's text and is not drawn`)
    })
    if (!card.steps.length && row.points) faults.steps.push('a scoring line on a card without scoring')
    if (!!row.note !== !!card.note.trim()) faults.steps.push(row.note ? 'a note on a card without one' : 'no note on a card that has one')
    else if (row.note && letters(row.note.text) !== letters(card.note)) faults.steps.push(`the note's element holds "${row.note.text}", the card's is "${said(card.note)}"`)
  }

  // (e) A number beside its step's words: on the line of the word next to it, after the words before it.
  row.steps.forEach((step, i) => step.pieces.forEach((piece, at) => {
    if (!piece.point) return
    const digit = piece.runs[0]
    if (!digit) return void faults.number.push(`step ${i + 1}: a number that is not drawn`)
    const has = (other: Piece) => !other.point && other.runs.length + other.pictures.length > 0
    const before = step.pieces.slice(0, at).reverse().find(has)
    const after = step.pieces.slice(at + 1).find(has)
    if (before) {
      const lines = linesIn(before.runs, before.pictures)
      const line = lines[lines.length - 1]
      if (middle(digit) <= line[1] || middle(digit) >= line[3])
        faults.number.push(`step ${i + 1}: the number (${digit[1]} to ${digit[3]}px down the row) is not on the line of "${before.text}" (${line[1]} to ${line[3]}px)`)
      else if (digit[0] < line[2] - 1) faults.number.push(`step ${i + 1}: the number begins at ${digit[0]}px, before "${before.text}" ends (${line[2]}px)`)
    } else if (after) {
      const [line] = linesIn(after.runs, after.pictures)
      if (middle(digit) <= line[1] || middle(digit) >= line[3])
        faults.number.push(`step ${i + 1}: the number (${digit[1]} to ${digit[3]}px down the row) is not on the line of "${after.text}" (${line[1]} to ${line[3]}px)`)
      else if (line[0] < digit[2] - 1) faults.number.push(`step ${i + 1}: "${after.text}" begins at ${line[0]}px, before the number ends (${digit[2]}px)`)
    }
    // The feather stands with its number.
    for (const feather of piece.pictures) {
      if (middle(feather) <= digit[1] || middle(feather) >= digit[3] || feather[0] < digit[0])
        faults.number.push(`step ${i + 1}: the feather (${feather}) is not beside its number (${digit.slice(0, 4)})`)
    }
  }))

  // (f) No column: the texts have the row's whole width.
  for (const [name, part] of [['the name', row.name], ['the condition', row.condition], ['the note', row.note]] as [string, Block | null][]) {
    if (part && (far(part.box[0], row.inner[0]) || far(part.box[2], row.inner[1])))
      faults.width.push(`${name} lies from ${part.box[0]} to ${part.box[2]}px, the row's own width from ${row.inner[0]} to ${row.inner[1]}px`)
  }

  // The note: whole where it has two lines or fewer, two lines and the cut where it has more.
  if (row.note) {
    const { whole, shown } = noteLines(row.note)
    const cuts = row.note.scrollH > row.note.clientH + 1
    if (row.note.clamp !== String(NOTE_LINES) || row.note.overflow !== 'hidden')
      faults.note.push(`the note is not cut by the rule that draws an ellipsis after ${NOTE_LINES} lines (line-clamp ${row.note.clamp}, overflow ${row.note.overflow})`)
    if (whole > NOTE_LINES && (shown !== NOTE_LINES || !cuts))
      faults.note.push(`a note of ${whole} lines shows ${shown} of them${cuts ? '' : ' and holds no more than it shows'}`)
    if (whole <= NOTE_LINES && (shown !== whole || cuts))
      faults.note.push(`a note of ${whole} lines shows ${shown} of them${cuts ? ' and holds more than it shows' : ''}`)
  }

  // No other text is cut, or made for a cut.
  for (const [name, part] of parts) {
    if (part.clamp !== 'none' || part.textOverflow !== 'clip' || part.overflow !== 'visible')
      faults.cut.push(`${name} is made to be cut (line-clamp ${part.clamp}, text-overflow ${part.textOverflow}, overflow ${part.overflow})`)
  }
  return faults
}

/** The keys of `Faults`, in the order of the statements. */
export const STATEMENTS: (keyof Faults)[] = ['onEachOther', 'outside', 'height', 'steps', 'number', 'width', 'note', 'cut']

/** What each of them says of a list in which it finds nothing. */
export const SAYS: Record<keyof Faults, string> = {
  onEachOther: 'rows in which a part lies on another (the name, the condition, a step\'s words, a step\'s number, the note)',
  outside: 'rows of which something lies outside the row, or that are wider than the list',
  height: 'rows that are not as tall as what they hold',
  steps: 'rows that do not say their card: its condition, every step of its scoring in the data\'s order, its note',
  number: 'rows in which a number does not stand beside its step\'s words, on their line',
  width: 'rows whose name, condition or note has less than the row\'s whole width',
  note: 'rows whose note is not whole where it has two lines or fewer, or not cut after two lines where it has more',
  cut: 'rows in which a text other than the note is cut',
}

/** Every row of a list judged: for each statement the rows it finds something in, a sentence a row. */
export function judgeList(list: OpenList, cards: CardFacts[]): Record<keyof Faults, string[]> {
  const found = Object.fromEntries(STATEMENTS.map(statement => [statement, [] as string[]])) as Record<keyof Faults, string[]>
  for (const row of list.rows) {
    const card = cardOf(row, cards)
    const faults = faultsOf(row, card, list)
    for (const statement of STATEMENTS) {
      if (faults[statement].length) found[statement].push(`${card ? `${card.english} (${card.id})` : row.name.text}: ${faults[statement].join('; ')}`)
    }
  }
  if (list.panel.scrollW > list.panel.clientW) found.outside.push(`the list scrolls sideways: it holds ${list.panel.scrollW}px and shows ${list.panel.clientW}px`)
  return found
}
