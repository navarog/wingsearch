import { Component, Input } from '@angular/core'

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
}
