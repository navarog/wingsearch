import { Component, Input } from '@angular/core'
import { BonusCard, englishOnly } from '../store/app.interfaces'
import { STEP_END } from '../bonus-card/step-end'

/** A piece of a scoring step: its words, with the marks of their pictures, or a number with its feather. */
export interface Piece { value: string, point: boolean }

/** Pieces that follow each other in a step. Those of a run that is `kept` stay on one line. */
export interface Run { kept: boolean, pieces: Piece[] }

/** A number of points, as the card data writes it. */
const NUMBER = /([0-9]+\[point\])/

/**
 * A word that is longer than this is no word of a language that writes with spaces: a text in
 * Japanese is one run of letters. Of such a run only its end stays with the number. The mark of a
 * picture counts as one letter, and is never parted.
 */
const LONGEST_WORD = 12
const ENDS = 2

/** What a word is drawn as, one thing after the other: its letters, and the mark of a picture as one thing. */
const things = (word: string): string[] => word.match(/\[[a-z\-_]+\]|[\s\S]/gu) ?? []

/** The words up to their last word, and that word with the space after it. */
function lastWord(words: string): [string, string] {
  const found = /^([\s\S]*\s)?(\S+\s*)$/.exec(words)
  if (!found) return [words, '']
  const [before = '', word] = found.slice(1)
  const letters = word.trimEnd()
  const drawn = things(letters)
  if (drawn.length <= LONGEST_WORD) return [before, word]
  const end = drawn.slice(-ENDS).join('')
  return [before + letters.slice(0, letters.length - end.length), end + word.slice(letters.length)]
}

/** The first word, with the space before it, and the words after it. */
function firstWord(words: string): [string, string] {
  const found = /^(\s*\S+)([\s\S]*)$/.exec(words)
  if (!found) return ['', words]
  const [word, after] = found.slice(1)
  const letters = word.trimStart()
  const drawn = things(letters)
  if (drawn.length <= LONGEST_WORD) return [word, after]
  const start = drawn.slice(0, ENDS).join('')
  return [word.slice(0, word.length - letters.length) + start, letters.slice(start.length) + after]
}

/**
 * The scoring of a card as its row draws it: every step of `VP`, in the data's order, and of each
 * step every word and every number.
 *
 * A step is its words and its number, "2 to 3 birds: 3[point]", or the number first, "2[point] per
 * bird", or words alone. The number stays on the line of the word next to it: of the last word
 * before it, or, where no word stands before it, of the first word after it. The words before that
 * can break like any text where the row is narrower than the step.
 */
export function scoringSteps(vp: unknown): Run[][] {
  if (vp === null || vp === undefined) return []
  return String(vp).split(STEP_END).filter(step => step.trim()).map(step => {
    const pieces: Piece[] = step.split(NUMBER).filter(value => value !== '').map(value => ({ value, point: NUMBER.test(value) }))
    const runs: Run[] = []
    const words = (value: string) => { if (value) runs.push({ kept: false, pieces: [{ value, point: false }] }) }
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]
      const next = pieces[i + 1]
      if (!piece.point && next?.point) {
        const [before, word] = lastWord(piece.value)
        words(before)
        runs.push({ kept: true, pieces: word ? [{ value: word, point: false }, next] : [next] })
        i++
      } else if (!piece.point) {
        words(piece.value)
      } else if (next && !next.point) {
        const [word, after] = firstWord(next.value)
        runs.push({ kept: true, pieces: word ? [piece, { value: word, point: false }] : [piece] })
        // What follows the first word is looked at in its turn: a number can follow it.
        if (after) pieces[i + 1] = { value: after, point: false }
        else i++
      } else {
        runs.push({ kept: true, pieces: [piece] })
      }
    }
    return runs
  })
}

/**
 * A suggestion of the bonus cards field: the card's name, what it asks for, every step of its
 * scoring and its note, one under the other.
 */
@Component({
  standalone: false,
  selector: 'app-bonus-card-option',
  templateUrl: './bonus-card-option.component.html',
  styleUrls: ['./bonus-card-option.component.scss']
})
export class BonusCardOptionComponent {

  @Input()
  card: BonusCard

  /** Whether a text of the card is the English one, because the language's file has none for it. */
  readonly englishOnly = englishOnly

  /** The scoring of the card that was read last, so that a pass that changes nothing reads nothing. */
  private read: { vp: unknown, steps: Run[][] } | null = null

  /** Every step of the card's scoring, as `scoringSteps` reads it. */
  get steps(): Run[][] {
    const vp = this.card?.VP
    if (!this.read || this.read.vp !== vp) this.read = { vp, steps: scoringSteps(vp) }
    return this.read.steps
  }
}
