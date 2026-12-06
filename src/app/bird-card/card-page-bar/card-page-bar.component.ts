import { DOCUMENT } from '@angular/common'
import { Component, EventEmitter, Input, Output, inject } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'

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
  private translate = inject(TranslatePipe)
  private document = inject(DOCUMENT)

  @Input()
  name: string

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
   * Enter on the cross. A browser clicks the button or the link that has the keyboard at every
   * repeat of an Enter that is held down, and such a click says nothing of the key it came from.
   * The first Enter leaves the card. By the time the key repeats, the keyboard is on the cross of
   * the card before, or back on what the card was opened with (a guess's row of the daily puzzle):
   * a repeat would go a step further, or open the card again. So an Enter that pressed the cross
   * presses nothing else while it is held: its repeats are cancelled wherever they land, until a
   * key is let go. Space clicks once, when it is let go, and is left alone.
   */
  onEnter(key: Event) {
    if ((key as KeyboardEvent).repeat)
      return key.preventDefault()
    const view = this.document.defaultView
    const spent = (later: KeyboardEvent) => {
      if (later.key === 'Enter' && later.repeat)
        later.preventDefault()
    }
    // On the window, before anything in the page hears the key, and beyond the bar's own time: the
    // bar is gone with its card when the repeats come.
    view.addEventListener('keydown', spent, true)
    view.addEventListener('keyup', () => view.removeEventListener('keydown', spent, true), { capture: true, once: true })
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the page is drawn before it has.
  words(text: string): string {
    return this.translate.transform(text)
  }
}
