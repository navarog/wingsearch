import { DOCUMENT } from '@angular/common'
import { Component, EventEmitter, Input, Output, inject } from '@angular/core'
import { enterPressesOnce } from '../../held-enter'

/**
 * The bar that stays at the top of a card's page: the card's name once the page's own heading has
 * left the screen, and at its right end the cross that leaves the card.
 */
@Component({
  standalone: false,
  selector: 'app-card-page-bar',
  templateUrl: './card-page-bar.component.html',
  styleUrls: ['./card-page-bar.component.scss']
})
export class CardPageBarComponent {
  private document = inject(DOCUMENT)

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
   * The cross was pressed, with the press itself. The bar closes nothing: the page it is the bar of
   * leaves the card, for where the visitor came from (the list, a rules question, the daily puzzle,
   * another card), where Escape, a click beside the sheet and the browser's Back lead as well.
   */
  @Output()
  readonly left = new EventEmitter<MouseEvent>()

  /**
   * A key on the cross. An Enter that pressed the cross presses nothing else while it is held, or a
   * held Enter would go a step at every repeat: see `enterPressesOnce()`.
   */
  onKey(key: KeyboardEvent) {
    enterPressesOnce(key, this.document.defaultView)
  }
}
