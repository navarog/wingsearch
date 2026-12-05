import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core'
import { WordsModule } from '../words.directive'
import { DailyTileComponent } from './daily-tile.component'
import { Tile } from './daily-tiles'

/**
 * One guess: the bird's picture and name and its seven tiles. The row can take the keyboard focus
 * and then says the whole row; each tile says its own sentence too.
 */
@Component({
  selector: 'app-daily-row',
  imports: [DailyTileComponent, WordsModule],
  templateUrl: './daily-row.component.html',
  styleUrls: ['./daily-row.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyRowComponent {
  /** "Guess 3", or "Today's bird" for the row of the day's bird itself. */
  readonly label = input.required<string>()
  readonly name = input.required<string>()
  readonly picture = input.required<string>()
  readonly tiles = input.required<Tile[]>()
  /** The row in one sentence. */
  readonly spoken = input.required<string>()
  /** A line under the name, for a guess that matches on every clue and is not the day's bird. */
  readonly note = input('')
  /** Which of the label, the name and the note are English shown in another language: each then says so. */
  readonly english = input({ label: false, name: false, note: false })
  /** The row has just been guessed: its tiles turn over one after another. */
  readonly fresh = input(false)
  /**
   * The picture did not arrive: without a connection the service worker has only the birds this
   * browser has been shown. Nothing is drawn in its place, as on a card of the list.
   */
  readonly pictureLost = signal(false)
}
