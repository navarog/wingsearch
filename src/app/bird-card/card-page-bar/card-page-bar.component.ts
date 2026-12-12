import { DOCUMENT } from '@angular/common'
import { Component, EventEmitter, Input, Output, inject } from '@angular/core'
import { enterPressesOnce } from '../../held-enter'
import { TranslatePipe } from '../../translate.pipe'
import { PagePart } from '../card-page-parts'

/**
 * The picture the bar draws the logo's bird from: an icon of the installed app, which shows the
 * logo on the band's own colour. The stylesheet lays it so that the bird alone is in sight.
 */
export const LOGO = 'url(assets/icons/pwa/192-any-perch.png)'

/**
 * The bar that stays at the top of a card's page. From a wide window on, the logo's bird and the
 * site's name, a link to the list. "Back", which leaves the card. On a bird's page the pair "Card"
 * and "Bird", which lead to the page's two containers. And the card's name, once the page's own
 * heading has left the screen.
 */
@Component({
  standalone: false,
  selector: 'app-card-page-bar',
  templateUrl: './card-page-bar.component.html',
  styleUrls: ['./card-page-bar.component.scss']
})
export class CardPageBarComponent {
  private document = inject(DOCUMENT)
  private translate = inject(TranslatePipe)

  readonly logo = LOGO

  @Input()
  name: string

  /**
   * Whether the name is English inside another language: the cards have no name for it there. A
   * browser breaks and spaces a text by the rules of the language the text is said to be in.
   */
  @Input()
  english = false

  /** Whether the name is shown. It keeps its place either way, so showing it moves nothing. */
  @Input()
  named = false

  /** Whether the page has the two containers "Card" and "Bird", and so the pair that leads to them. */
  @Input()
  pair = false

  /** The container that has reached the bar, whose button is marked. Neither, when the page opens. */
  @Input()
  at: PagePart | null = null

  /**
   * "Back" was pressed, with the press itself. The bar closes nothing: the page it is the bar of
   * leaves the card, for where the visitor came from (the list, a rules question, the daily puzzle,
   * another card), where Escape, a click beside the page and the browser's Back lead as well.
   */
  @Output()
  readonly left = new EventEmitter<MouseEvent>()

  /** A button of the pair was pressed: the page brings that container under the bar. */
  @Output()
  readonly jump = new EventEmitter<PagePart>()

  /** A text of the interface in the site's language, where the template needs it as a string. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /**
   * A key on "Back". An Enter that pressed it presses nothing else while it is held, or a held
   * Enter would go a step at every repeat: see `enterPressesOnce()`.
   */
  onKey(key: KeyboardEvent) {
    enterPressesOnce(key, this.document.defaultView)
  }
}
