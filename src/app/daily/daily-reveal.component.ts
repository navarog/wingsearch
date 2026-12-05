import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core'
import { RouterLink } from '@angular/router'
import { BirdCard } from '../store/app.interfaces'
import { ClueRow, GUESS_LIMIT } from './daily-clues'
import { BirdPicture } from './daily-picture'
import { Result } from './daily-progress'
import { DailyTileComponent } from './daily-tile.component'
import { Tile } from './daily-tiles'
import { useWords } from './daily-translate'
import { WORDS } from './daily-words'

/**
 * The day's bird, once the game is over: its picture, its name, the card's own flavour text, a
 * link to the whole card, the result and the share button. This is the only place the page shows
 * which bird it was. A game that was lost or given up gets the same reveal without the applause.
 */
@Component({
  selector: 'app-daily-reveal',
  imports: [RouterLink, DailyTileComponent],
  templateUrl: './daily-reveal.component.html',
  styleUrls: ['./daily-reveal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyRevealComponent {
  readonly answer = input.required<BirdCard>()
  readonly picture = input.required<BirdPicture>()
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
  readonly shareFallback = input('')

  readonly share = output<void>()
  readonly results = output<void>()

  readonly w = useWords()
  readonly words = WORDS
  readonly clues = Object.keys(WORDS.clue)

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading')

  readonly title = computed(() => {
    const result = this.result()
    return result === 'won' ? this.w(WORDS.solvedIn, { n: this.rows().length })
      : this.w(result === 'lost' ? WORDS.outOfGuesses : WORDS.gaveUp)
  })
  readonly score = computed(() => `${this.result() === 'won' ? this.rows().length : 'X'}/${GUESS_LIMIT}`)
  readonly next = computed(() => ({ h: Math.floor(this.minutesLeft() / 60), m: this.minutesLeft() % 60 }))
  /** The card's own flavour text, in the site's language where the card data has it. */
  readonly flavour = computed(() => String(this.answer()['Flavor text'] ?? '').trim())
  /**
   * The picture did not arrive: without a connection the service worker has only the birds this
   * browser has been shown. The picture's place stays, empty, as a card of the list is drawn without
   * its bird.
   */
  readonly pictureLost = signal(false)

  /** Puts the keyboard and a screen reader at the result. */
  focus() {
    this.heading()?.nativeElement.focus()
  }
}
