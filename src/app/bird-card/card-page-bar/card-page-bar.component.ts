import { Component, Input, inject } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'

/**
 * What the page is closed with by "All cards". `DisplayComponent` then goes to the list, wherever the
 * card was opened from; closed in any other way, a card goes back to where it was opened from.
 */
export const TO_THE_LIST = 'list'

/**
 * The bar that stays at the top of a card's page: the way back to the list, the card's name once the
 * page's own heading has left the screen, and Close.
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

  @Input()
  name: string

  /** Whether the name is shown. It keeps its place either way, so showing it moves nothing. */
  @Input()
  named = false

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the page is drawn before it has.
  words(text: string): string {
    return this.translate.transform(text)
  }
}
