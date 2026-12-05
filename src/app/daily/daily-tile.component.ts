import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { Tile } from './daily-tiles'

/**
 * One tile: a clue of a guessed bird, and the mark of how it compares with the day's bird. To a
 * screen reader it is one picture with a sentence for a name (`Tile.spoken`).
 */
@Component({
  selector: 'app-daily-tile',
  templateUrl: './daily-tile.component.html',
  styleUrls: ['./daily-tile.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'tile().spoken', '[class]': 'tile().state' },
})
export class DailyTileComponent {
  readonly tile = input.required<Tile>()
}
