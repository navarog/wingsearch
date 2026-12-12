import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core'
import { SearchQuery } from '../../store/app.interfaces'
import {
  FLIGHTLESS_PRESSED, Held, RANGE_PILLS, RangeKey, Said, TypedFields, rangeLine, readFields, settled, toFields, toQuery
} from '../../store/typed-range'
import { Members } from '../../count-families'
import { CountService } from '../../count.service'
import { TranslatePipe, phrase } from '../../translate.pipe'
import { enterOnce } from '../three-states'
import { saidInEnglish, sayIt } from '../what-is-set'

type Range = SearchQuery['wingspan']
type Pill = typeof RANGE_PILLS['points'][number]

// The fixed words of the two ranges, each a text of the translators' sheet.
const WORDS = {
  points: {
    unit: phrase('points'),
    pills: phrase('Points: ranges the cards hold'),
    pill: phrase('Points {lo} to {hi}'),
    note: phrase('Any number can be typed. An empty field leaves that end open.'),
  },
  wingspan: {
    unit: phrase('cm'),
    pills: phrase('Wingspan: ranges the cards hold'),
    pill: phrase('Wingspan {lo} to {hi} cm'),
    // eslint-disable-next-line max-len
    note: phrase('A flightless bird’s wingspan is printed as *. A typed range keeps those birds in the list; press * to take them out, or press * alone to see only them.'),
  },
}

/**
 * A filter of a lowest and a highest number, which a visitor types: points, and wingspan. Two
 * fields, and under them the ranges the cards hold, each a button that fills both fields. The
 * wingspan has one button more, for the flightless birds, whose wingspan is printed as `*`.
 *
 * The fields keep what was typed, letter for letter; what the list is filtered by is the query's
 * range (store/typed-range.ts). A range the form is handed from outside (an address, a chip that
 * was pressed) is put into the fields, unless it is what the fields say already. Reset empties
 * them whatever they hold (`empty()`).
 *
 * The fields hold nothing that does not show: what was said of `*` is kept only while it is not
 * what `*` is when it is left alone (`settled()`).
 *
 * What a visitor types goes to the form and nowhere else. The count is told that a field was
 * used, and of a pill its own fixed label: never a number that was typed.
 */
@Component({
  standalone: false,
  selector: 'app-filter-range',
  templateUrl: './filter-range.component.html',
  styleUrls: ['./filter-range.component.scss'],
})
export class FilterRangeComponent implements OnChanges {
  private translate = inject(TranslatePipe)
  private count = inject(CountService)

  @Input({ required: true }) key: RangeKey
  /** The range the query holds. */
  @Input({ required: true }) value: Range
  /** What the site's birds hold, for the line that says so. */
  @Input({ required: true }) held: Held
  /** The range the fields say now, and whether a button set it: a pill, the star, the cross, the swap. Typing is no press. */
  @Output() changed = new EventEmitter<{ range: Range, pressed: boolean }>()

  readonly fields = signal<TypedFields>({ from: '', to: '', star: null })
  /**
   * The range the form holds as far as this component knows: the one it was last handed, or the
   * one it has told the form since. `value` follows the form only at the page's next pass, and a
   * second press or letter can come before that pass: held against `value`, a press that takes
   * back what the press before it set was a press that changed nothing, and was lost.
   */
  private told: Range | null = null

  ngOnChanges(): void {
    this.told = this.value
    if (!same(toQuery(this.key, this.fields()), this.value))
      this.fields.set(toFields(this.key, this.value))
  }

  get words() {
    return WORDS[this.key]
  }

  get pills(): readonly Pill[] {
    return RANGE_PILLS[this.key]
  }

  /** The fields as a range: its ends, whether an end is no number, whether `*` is on. */
  read() {
    return readFields(this.key, this.fields())
  }

  /** Something was typed into a field. */
  type(end: 'from' | 'to', text: string) {
    this.tell()
    this.set({ ...this.fields(), [end]: text }, false)
  }

  /** A pill fills both fields with its range; pressed again, it empties them. */
  press(pill: Pill) {
    this.tell(pill.label)
    this.set(this.pressed(pill)
      ? { ...this.fields(), from: '', to: '' }
      : { ...this.fields(), from: String(pill.min), to: String(pill.max) })
  }

  /** Whether the fields hold exactly a pill's range. */
  pressed(pill: Pill): boolean {
    const { lo, hi, badFrom, badTo } = this.read()
    return !badFrom && !badTo && lo === pill.min && hi === pill.max
  }

  /** The flightless birds: a press says them the other way than they are said now. */
  pressStar() {
    this.tell(FLIGHTLESS_PRESSED)
    this.set({ ...this.fields(), star: !this.read().star })
  }

  /** The two numbers change places, and the keyboard goes to the first field. */
  swap(first: HTMLElement) {
    const { from, to } = this.fields()
    this.set({ ...this.fields(), from: to.trim(), to: from.trim() })
    first.focus({ preventScroll: true })
  }

  /** The range is taken away, and the keyboard goes to the first field: the cross goes with what it cleared. */
  clear(first: HTMLElement) {
    this.set({ from: '', to: '', star: null })
    first.focus({ preventScroll: true })
  }

  /**
   * Reset: the fields are as a page that was just opened has them. The form has taken the range
   * out of its query already, so nothing is told. What was typed and is no number goes too.
   */
  empty() {
    const fields: TypedFields = { from: '', to: '', star: null }
    this.fields.set(fields)
    this.told = toQuery(this.key, fields)
  }

  private set(typed: TypedFields, pressed = true) {
    const fields = settled(this.key, typed)
    this.fields.set(fields)
    const range = toQuery(this.key, fields)
    if (!same(range, this.told ?? this.value)) {
      this.told = range
      this.changed.emit({ range, pressed })
    }
  }

  /** The count is told which of the two ranges was used, and of a pill its fixed label. Nothing typed. */
  private tell(member?: string) {
    // A member is a word of the family's own list, which the service looks it up in: a pill of the
    // other range, or anything else, is told as the range's name alone.
    const ofPoints = member as Members['filter-points']
    const ofWingspan = member as Members['filter-wingspan']
    if (this.key === 'points')
      this.count.used('filter-points', ofPoints)
    else
      this.count.used('filter-wingspan', ofWingspan)
  }

  /** What the line under the fields says, and whether the two numbers can change places. */
  line(): { said: Said, swap: boolean } | null {
    return rangeLine(this.key, this.fields(), this.held)
  }

  say(said: Said): string {
    return sayIt(said, this.translate)
  }

  saidEnglish(said: Said): boolean {
    return saidInEnglish(said, this.translate)
  }

  /** What a pill shows: its two numbers, or its words where it is open at one end. */
  pillWord(pill: Pill): string {
    return pill.low ? this.translate.transform('up to {n}', { n: pill.max })
      : pill.high ? this.translate.transform('over {n}', { n: pill.min - 1 })
      : `${pill.min}–${pill.max}`
  }

  pillEnglish(pill: Pill): boolean {
    return pill.low ? this.translate.inEnglish('up to {n}') : pill.high ? this.translate.inEnglish('over {n}') : false
  }

  /** A pill's name for a screen reader, which says its range and whether it is on. */
  pillName(pill: Pill): string {
    return this.on(this.translate.transform(this.words.pill, { lo: pill.min, hi: pill.max }), this.pressed(pill))
  }

  starName(): string {
    return this.on(this.translate.transform('Wingspan printed as a star: flightless birds'), this.read().star)
  }

  private on(name: string, on: boolean): string {
    return on ? `${name}, ${this.translate.transform('on')}` : name
  }

  text(text: string): string {
    return this.translate.transform(text)
  }

  once(event: Event) {
    enterOnce(event)
  }
}

const same = (a: Range, b: Range) => a.min === b.min && a.max === b.max && a.flightless === b.flightless
