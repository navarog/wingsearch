import { Component, Input, inject } from '@angular/core'
import { BonusCard, englishOnly } from '../../store/app.interfaces'
import { TranslatePipe } from '../../translate.pipe'

/**
 * The bonus cards a bird fits, on the bird's page: each card as the app draws it, with its name, its
 * average and its condition in text under it. Side by side on a wide screen; on a phone one row that
 * scrolls sideways inside itself.
 */
@Component({
  standalone: false,
  selector: 'app-bonus-strip',
  templateUrl: './bonus-strip.component.html',
  styleUrls: ['./bonus-strip.component.scss']
})
export class BonusStripComponent {
  private translate = inject(TranslatePipe)

  /** Whether a text of a card is the English one, because the language's file has none for it. */
  readonly englishOnly = englishOnly

  @Input()
  cards: BonusCard[]

  /** Whether the row scrolls sideways. What scrolls has to be reachable from the keyboard. */
  @Input()
  scrolls = false

  /** A text of the interface in the site's language, where the template needs it as a string. */
  words(text: string): string {
    return this.translate.transform(text)
  }
}
