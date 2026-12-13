import { Component, EventEmitter, Input, Output, inject } from '@angular/core'
import { Said } from '../../store/typed-range'
import { TranslatePipe } from '../../translate.pipe'
import { enterOnce } from '../three-states'
import { SetFilter, saidInEnglish, sayIt } from '../what-is-set'

/**
 * What the filters have set, over the list: a chip for each filter, which a press takes off. Or,
 * with `line`, the same as words at the head of a group of the filters: what is set there, or
 * "any".
 *
 * The chips are a group named "What is set". They are not the chips of a search that was read as
 * a sentence (understood.component), which stand elsewhere under another name.
 */
@Component({
  standalone: false,
  selector: 'app-filter-chips',
  templateUrl: './filter-chips.component.html',
  styleUrls: ['./filter-chips.component.scss'],
})
export class FilterChipsComponent {
  private translate = inject(TranslatePipe)

  @Input({ required: true }) set: SetFilter[] = []
  /** As a line of words at the head of a group, and no chips. */
  @Input() line = false
  /** A chip was pressed: the filter, its place among the chips, and whether a finger pressed it. */
  @Output() removed = new EventEmitter<{ filter: SetFilter, index: number, touch: boolean }>()

  private touched = false

  /** A finger's press says so before its click does. */
  onPointerDown(event: PointerEvent) {
    this.touched = event.pointerType === 'touch'
  }

  remove(filter: SetFilter, index: number) {
    this.removed.emit({ filter, index, touch: this.touched })
    this.touched = false
  }

  say(said: Said): string {
    return sayIt(said, this.translate)
  }

  english(said: Said): boolean {
    return saidInEnglish(said, this.translate)
  }

  /** A chip's name for a screen reader: what it says, and what a press does. */
  name(filter: SetFilter): string {
    const not = filter.out ? `${this.translate.transform('not')} ` : ''
    return `${not}${this.say(filter.said)}. ${this.translate.transform('Remove')}.`
  }

  text(text: string): string {
    return this.translate.transform(text)
  }

  once(event: Event) {
    enterOnce(event)
  }
}
