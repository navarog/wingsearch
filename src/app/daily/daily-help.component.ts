import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core'
import { CountService } from '../count.service'
import { WordsModule } from '../words.directive'
import { GUESS_LIMIT } from './daily-clues'
import { HINT_AFTER } from './daily-game'
import { DailyLegendComponent } from './daily-legend.component'
import { DAILY_NAME } from './daily-route'
import { useWords } from './daily-translate'
import { WORDS } from './daily-words'

/**
 * How to play Birdle, as a sheet over the page: shown by itself to a visitor until they have closed it
 * once in this browser, and from the button in the page's head after that. It is the browser's own
 * modal dialog, so the keyboard stays inside it and Escape closes it. The page hears of each of its
 * three ways out (the button, a click beside the sheet, Escape) as `closed`.
 */
@Component({
  selector: 'app-daily-help',
  imports: [DailyLegendComponent, WordsModule],
  templateUrl: './daily-help.component.html',
  styleUrls: ['./daily-help.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyHelpComponent {
  /** Whether the browser keeps the results; the sheet says which. */
  readonly kept = input(true)
  readonly closed = output<void>()

  readonly w = useWords()
  readonly words = WORDS
  readonly name = DAILY_NAME
  /** Whether a game is counted without cookies, which it is wherever visits are: the sheet says so only where it is. */
  readonly countsGames = inject(CountService).countsVisits
  readonly limit = GUESS_LIMIT
  /** When the first hint may be asked for and when the last: the sheet's sentence names the two. */
  readonly hintAfter = [HINT_AFTER[0], HINT_AFTER.at(-1)]
  /** Opened by itself for a newcomer: the button then says "Start guessing". */
  readonly welcome = signal(false)

  private readonly sheet = viewChild.required<ElementRef<HTMLDialogElement>>('sheet')

  open(welcome = false) {
    this.welcome.set(welcome)
    const sheet = this.sheet().nativeElement
    if (!sheet.open)
      sheet.showModal()
  }

  close() {
    this.sheet().nativeElement.close()
  }

  /** A click beside the sheet, on what dims the page, closes it. */
  onClick(event: MouseEvent) {
    if (event.target === this.sheet().nativeElement)
      this.close()
  }
}
