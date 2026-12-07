import { Component, Input } from '@angular/core'
import { phrase } from '../../phrase'

/**
 * What the page is closed with by "All cards". `DisplayComponent` then goes to the list; closed in
 * any other way, a card goes back to where it was opened from.
 */
export const TO_THE_LIST = 'list'

/**
 * What the way back reads on a card that was opened from a rules question. A row of the translation
 * sheets, like every text of the page it leads to (see "The rules question page" in CLAUDE.md):
 * English, and marked so, until a language has it.
 */
export const BACK_TO_THE_QUESTION = phrase('Back to the question')

/**
 * The bar that stays at the top of a card's page: the way back, the card's name once the page's own
 * heading has left the screen, and Close.
 */
@Component({
  standalone: false,
  selector: 'app-card-page-bar',
  templateUrl: './card-page-bar.component.html',
  styleUrls: ['./card-page-bar.component.scss']
})
export class CardPageBarComponent {
  readonly toTheList = TO_THE_LIST
  readonly backToTheQuestion = BACK_TO_THE_QUESTION

  @Input()
  name: string

  /**
   * Whether the name is English inside another language: the cards have no name for it there. The
   * name is set in capitals, and a browser makes capitals by the rules of the language the text is
   * said to be in.
   */
  @Input()
  english = false

  /** Whether the name is shown. It keeps its place either way, so showing it moves nothing. */
  @Input()
  named = false

  /**
   * Whether the card was opened from a rules question. The way back then leads to the question, as
   * Close does, and says so; from any other card it leads to the list.
   */
  @Input()
  fromQuestion = false

  /**
   * For a card that was opened from a place with a name of its own, the daily puzzle: what the way
   * back reads, in the language in use. It then leads back there, as Close does.
   */
  @Input()
  wayBack?: () => string

  /** Whether the words of that way back are English inside another language, which they then say. */
  @Input()
  wayBackEnglish?: () => boolean
}
