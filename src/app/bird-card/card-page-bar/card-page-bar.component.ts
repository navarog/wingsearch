import { Component, Input, inject } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'

/**
 * What the page is closed with by "All cards". `DisplayComponent` then goes to the list; closed in
 * any other way, a card goes back to where it was opened from.
 */
export const TO_THE_LIST = 'list'

/**
 * What the way back reads on a card that was opened from a rules question. English in every
 * language and not a row of the translation sheets, like every string of the page it leads to
 * (see "The rules question page" in CLAUDE.md).
 */
export const BACK_TO_THE_QUESTION = 'Back to the question'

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
  private translate = inject(TranslatePipe)

  readonly toTheList = TO_THE_LIST
  readonly backToTheQuestion = BACK_TO_THE_QUESTION

  @Input()
  name: string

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

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the page is drawn before it has.
  words(text: string): string {
    return this.translate.transform(text)
  }
}
