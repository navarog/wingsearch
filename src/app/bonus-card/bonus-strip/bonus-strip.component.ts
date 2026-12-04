import { Component, Input } from '@angular/core'
import { BonusCard } from '../../store/app.interfaces'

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
  @Input()
  cards: BonusCard[]

  /** Whether the row scrolls sideways. What scrolls has to be reachable from the keyboard. */
  @Input()
  scrolls = false
}
