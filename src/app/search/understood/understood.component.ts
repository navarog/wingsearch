import { Component, EventEmitter, Input, Output, inject } from '@angular/core'
import { Understood } from '../../store/app.interfaces'
import { TranslatePipe } from '../../translate.pipe'

/**
 * How a search that found nothing was read as a sentence (see sentence-search.ts): one chip for each
 * phrase that became a filter, then the words that went to the text search. Removing a chip leaves its
 * words to the text search instead; the search component does that, and moves the focus.
 */
@Component({
  standalone: false,
  selector: 'app-understood',
  templateUrl: './understood.component.html',
  styleUrls: ['./understood.component.scss']
})
export class UnderstoodComponent {
  private translate = inject(TranslatePipe)

  @Input() read: Understood

  // The words of the chip that was removed, and its place in the row.
  @Output() removed = new EventEmitter<{ words: string, index: number }>()

  t(text: string): string {
    return this.translate.transform(text)
  }

  // A label is made of parts: the ones with a key are rows of the `Other` sheet (`food cost`), the
  // others are the same in every language (`≤ 1`).
  labelOf(chip: Understood['chips'][number]): string {
    return chip.label.map(part => part.key ? this.t(part.key) : part.text).join(' ')
  }

  // What a screen reader calls the chip: what it is, then what pressing it does.
  nameOf(chip: Understood['chips'][number]): string {
    return `${this.t('Filter understood')}: ${this.labelOf(chip)}. ${this.t('Remove')}.`
  }

  // Enter and Space come with the button; Delete and Backspace are what a chip is removed with elsewhere.
  onKeyDown(event: KeyboardEvent, words: string, index: number) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      this.removed.emit({ words, index })
    }
  }
}
