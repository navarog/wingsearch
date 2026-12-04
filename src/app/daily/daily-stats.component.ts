import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core'
import { Stats } from './daily-progress'
import { useWords } from './daily-translate'
import { WORDS } from './daily-words'

/**
 * The visitor's own results: played, won, the streak, and how many guesses the wins took. It says
 * where they are kept (this browser, whatever was answered about cookies) and can remove them.
 */
@Component({
  selector: 'app-daily-stats',
  templateUrl: './daily-stats.component.html',
  styleUrls: ['./daily-stats.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyStatsComponent {
  readonly stats = input.required<Stats>()
  /** False where the browser refuses to keep anything: the sheet then says the streak cannot be kept. */
  readonly kept = input(true)
  readonly cleared = output<void>()

  readonly w = useWords()
  readonly words = WORDS
  readonly asking = signal(false)
  readonly done = signal(false)
  /** The longest bar is the most frequent number of guesses. */
  readonly most = computed(() => Math.max(1, ...this.stats().spread))

  private readonly sheet = viewChild.required<ElementRef<HTMLDialogElement>>('sheet')

  open() {
    this.asking.set(false)
    this.done.set(false)
    const sheet = this.sheet().nativeElement
    if (!sheet.open)
      sheet.showModal()
  }

  close() {
    this.sheet().nativeElement.close()
  }

  onClick(event: MouseEvent) {
    if (event.target === this.sheet().nativeElement)
      this.close()
  }

  clear() {
    this.asking.set(false)
    this.done.set(true)
    this.cleared.emit()
  }
}
