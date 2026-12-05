import { ChangeDetectionStrategy, Component } from '@angular/core'
import { WordsModule } from '../words.directive'
import { useWords } from './daily-translate'
import { MARKS } from './daily-tiles'
import { WORDS } from './daily-words'

/** What the five marks of a tile mean: beside the board on a wide screen, and in the how-to-play sheet. */
@Component({
  selector: 'app-daily-legend',
  imports: [WordsModule],
  templateUrl: './daily-legend.component.html',
  styleUrls: ['./daily-legend.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyLegendComponent {
  readonly w = useWords()
  readonly words = WORDS
  readonly marks = MARKS
}
