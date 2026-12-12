import {
  ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal,
  viewChild,
} from '@angular/core'
import { WordsModule } from '../words.directive'
import { CountDirective } from '../count.directive'
import { CountService } from '../count.service'
import { Stats } from './daily-progress'
import { useWords } from './daily-translate'
import { WORDS } from './daily-words'

/**
 * The visitor's own results: played, won, the streak, and how many guesses the wins took. It says
 * where they are kept (this browser, whatever was answered about cookies) and can remove them.
 */
@Component({
  selector: 'app-daily-stats',
  imports: [WordsModule, CountDirective],
  templateUrl: './daily-stats.component.html',
  styleUrls: ['./daily-stats.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyStatsComponent {
  readonly stats = input.required<Stats>()
  /** False where the browser refuses to keep anything: the sheet then says the streak cannot be kept. */
  readonly kept = input(true)
  readonly cleared = output<void>()
  /** The sheet has closed and the button that opened it is no longer on the page: the focus has nowhere to return to. */
  readonly openerGone = output<void>()

  readonly w = useWords()
  readonly words = WORDS
  /** Whether a game is counted without cookies, which it is wherever visits are: the sheet says so only where it is. */
  readonly countsGames = inject(CountService).countsVisits
  readonly asking = signal(false)
  readonly done = signal(false)
  /** The longest bar is the most frequent number of guesses. */
  readonly most = computed(() => Math.max(1, ...this.stats().spread))

  private readonly sheet = viewChild.required<ElementRef<HTMLDialogElement>>('sheet')
  private readonly keep = viewChild<ElementRef<HTMLButtonElement>>('keep')
  private readonly clearButton = viewChild<ElementRef<HTMLButtonElement>>('clearButton')
  private readonly injector = inject(Injector)
  private readonly view = inject(ChangeDetectorRef)
  /** What had the focus when the sheet was opened. The browser gives the focus back to it when the sheet closes. */
  private opener: Element | null = null

  /**
   * Shows the sheet as it is at every opening: no question asked, nothing said of a clearing.
   *
   * The question can be left without an answer, by Escape or by a click beside the sheet, and the
   * closed sheet then still holds it and its two answers. The browser gives the focus to a control
   * the sheet holds at the moment it is shown. So the sheet is drawn first: shown as it was left,
   * the focus went to "Yes, clear", which the next drawing took away, and with it the focus.
   */
  open() {
    this.asking.set(false)
    this.done.set(false)
    const sheet = this.sheet().nativeElement
    if (!sheet.open) {
      this.opener = sheet.ownerDocument.activeElement
      this.view.detectChanges()
      sheet.showModal()
    }
  }

  close() {
    this.sheet().nativeElement.close()
  }

  onClick(event: MouseEvent) {
    if (event.target === this.sheet().nativeElement)
      this.close()
  }

  /**
   * The sheet has closed, by its button, by Escape or by a click beside it. "Your results" on the
   * solved page goes with a cleared game, and a button that is gone cannot take the focus back.
   *
   * The browser sends this event a moment after the sheet has closed, and a key pressed in that
   * moment is handled first. So the sheet may be open again by now, with a new opener: nothing is
   * forgotten here, and a sheet that is open is not one that has just closed.
   */
  onClosed() {
    if (!this.sheet().nativeElement.open && this.opener && !this.opener.isConnected)
      this.openerGone.emit()
  }

  /** The question takes the place of the button that was pressed, so the focus goes to its safe answer. */
  ask() {
    this.asking.set(true)
    this.done.set(false)
    afterNextRender(() => this.keep()?.nativeElement.focus(), { injector: this.injector })
  }

  keepThem() {
    this.asking.set(false)
    this.backToButton()
  }

  clear() {
    this.asking.set(false)
    this.done.set(true)
    this.cleared.emit()
    this.backToButton()
  }

  /** The answers go with the question: the focus returns to the button that asked it. */
  private backToButton() {
    afterNextRender(() => this.clearButton()?.nativeElement.focus(), { injector: this.injector })
  }
}
