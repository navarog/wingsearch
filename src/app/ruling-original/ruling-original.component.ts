import { ChangeDetectionStrategy, Component, Input, OnChanges, SimpleChanges, inject, signal } from '@angular/core'
import { LANGUAGE_WORDS } from '../language-words'
import { TranslatePipe } from '../translate.pipe'

let originals = 0

/**
 * "English original": under a ruling that is shown in translation, the way to the English text.
 *
 * The rulings are English, and a translation of one is nobody's official wording. So a translated
 * ruling has a button under it, always in sight, that opens the English text beneath it, marked as
 * English, under a line that says which of the two counts. Each ruling has its own, closed at first.
 *
 * A place that draws a ruling puts it under the text where the ruling is not shown in English
 * (`RulingTexts.inEnglish()`), and nowhere else: a ruling in English has no element of it.
 */
@Component({
  standalone: false,
  selector: 'app-ruling-original',
  templateUrl: './ruling-original.component.html',
  styleUrls: ['./ruling-original.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RulingOriginalComponent implements OnChanges {
  private translate = inject(TranslatePipe)

  /** The ruling's English text, as the card data has it. */
  @Input()
  text: string

  readonly WORDS = LANGUAGE_WORDS.ruling
  readonly id = `ruling-original-${originals++}`
  readonly open = signal(false)

  // Through the pipe's own function: a ruling can be on screen before a language file arrives.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether such a text is shown in English inside another language: the element that shows it says so. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  toggle(event: Event) {
    // The list's panel and a card's page have presses of their own around a ruling.
    event.stopPropagation()
    this.open.update(open => !open)
  }

  ngOnChanges(changes: SimpleChanges) {
    // A page is used again for the next card: another ruling in this place begins closed.
    if (changes.text && !changes.text.firstChange) this.open.set(false)
  }
}
