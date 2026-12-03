import { Component, EventEmitter, Input, Output } from '@angular/core'
import { Understood } from '../../store/app.interfaces'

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
  @Input() read: Understood

  // The words of the chip that was removed, and its place in the row.
  @Output() removed = new EventEmitter<{ words: string, index: number }>()

  // Enter and Space come with the button; Delete and Backspace are what a chip is removed with elsewhere.
  onKeyDown(event: KeyboardEvent, words: string, index: number) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      this.removed.emit({ words, index })
    }
  }
}
