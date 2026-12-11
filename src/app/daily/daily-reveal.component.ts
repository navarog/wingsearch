import { NgComponentOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, viewChild } from '@angular/core'
import { BirdCardComponent } from '../bird-card/bird-card.component'
import { BirdCard, englishOnly } from '../store/app.interfaces'
import { CountDirective } from '../count.directive'
import { WordsModule } from '../words.directive'
import { ClueRow, GUESS_LIMIT } from './daily-clues'
import { Result } from './daily-progress'
import { hintWords } from './daily-share'
import { DailyTileComponent } from './daily-tile.component'
import { Tile } from './daily-tiles'
import { useWords } from './daily-translate'
import { WORDS, endWords } from './daily-words'

/**
 * The day's bird, once the game is over: its card, its name, the card's own flavour text, the
 * result and the share button. This is the only place the page shows which bird it was. A game
 * that was lost or given up gets the same reveal without the applause.
 *
 * The card is the list's own (`BirdCardComponent`), so it is what the list shows for the bird: the
 * picture of the visitor's "Bird display", the names and the power in the site's language, fitted
 * the card's way. That component belongs to the list's module, which the puzzle's code cannot
 * take in, so it is made by its class. It is one button: a press opens the card's page over the
 * puzzle, as the button of a guess's row does, and under the same name.
 */
@Component({
  selector: 'app-daily-reveal',
  imports: [NgComponentOutlet, DailyTileComponent, WordsModule, CountDirective],
  templateUrl: './daily-reveal.component.html',
  styleUrls: ['./daily-reveal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyRevealComponent {
  readonly answer = input.required<BirdCard>()
  /** What the card is called as a button: "Open the card of Barn Owl", the name a row's button has. */
  readonly opens = input.required<string>()
  readonly result = input.required<Result>()
  /** The rows of the game, oldest first: the reveal draws them small, as what the share text holds. */
  readonly rows = input.required<ClueRow[]>()
  /** The day's bird's own seven values, for a game that did not find them. */
  readonly tiles = input.required<Tile[]>()
  readonly hints = input(0)
  /** Minutes until the next bird: the visitor's next midnight, or the end of the first day before it. */
  readonly minutesLeft = input.required<number>()
  /** The game ended while the page was open, so the reveal arrives with a movement. */
  readonly arriving = input(false)
  /** What the share button did, in a sentence, and the text itself where it could not be copied. */
  readonly shareNote = input('')
  /** Whether that sentence is English shown in another language. */
  readonly shareNoteEnglish = input(false)
  readonly shareFallback = input('')

  readonly share = output<void>()
  readonly results = output<void>()
  /** The card was pressed. */
  readonly open = output<void>()

  readonly w = useWords()
  readonly words = WORDS
  readonly clues = Object.keys(WORDS.clue)
  readonly englishOnly = englishOnly

  readonly cardPart = BirdCardComponent

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading')
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card')

  /** The title's sentence, by which the heading says whether it is English shown in another language. */
  readonly titleWords = computed(() => endWords(this.result()))
  readonly title = computed(() => {
    const result = this.result()
    return result === 'won' ? this.w(WORDS.solvedIn, { n: this.rows().length })
      : this.w(result === 'lost' ? WORDS.outOfGuesses : WORDS.gaveUp)
  })
  /**
   * Whether the box that shows the text to share holds English in another language: its name, and
   * the text's one line of words where a hint was shown. The rest of the text is the puzzle's name,
   * figures, squares and an address.
   */
  readonly shareTextEnglish = computed(() => this.w.english(WORDS.shareText, ...hintWords(this.hints())))
  readonly score = computed(() => `${this.result() === 'won' ? this.rows().length : 'X'}/${GUESS_LIMIT}`)
  readonly next = computed(() => ({ h: Math.floor(this.minutesLeft() / 60), m: this.minutesLeft() % 60 }))
  /** The card's own flavour text, in the site's language where the card data has it. */
  readonly flavour = computed(() => String(this.answer()['Flavor text'] ?? '').trim())

  /** Puts the keyboard and a screen reader at the result. */
  focus() {
    this.heading()?.nativeElement.focus()
  }

  /** Puts the keyboard back on the card, which its page was opened from; the page stays where it is. */
  focusCard() {
    this.card().nativeElement.focus({ preventScroll: true })
  }

  /** Enter and Space press the card, as they press a card of the list: once for each press of the key. */
  press(event: Event) {
    if ((event as KeyboardEvent).repeat)
      return
    // Space would otherwise scroll the puzzle behind the page it opens.
    event.preventDefault()
    this.open.emit()
  }
}
