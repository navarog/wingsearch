import { Component, Input, inject } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'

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
  private wayBack = inject(WayBackService)

  @Input()
  name: string

  /** Whether the name is shown. It keeps its place either way, so showing it moves nothing. */
  @Input()
  named = false

  // Back to where the visitor came from: the list, a rules question, the daily puzzle, another
  // card. Escape, a click beside the sheet and the browser's Back lead to the same place.
  leave(press: MouseEvent) {
    this.wayBack.leave(press)
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the page is drawn before it has.
  words(text: string): string {
    return this.translate.transform(text)
  }
}
