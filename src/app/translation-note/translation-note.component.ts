import {
  ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild,
  inject,
} from '@angular/core'
import { Correction } from '../correction/correction-address'
import { LANGUAGE_WORDS } from '../language-words'
import { NoteBox } from '../note-box'
import { BirdCard, BonusCard, Writer, isBonusCard, notPrinted, writerOf } from '../store/app.interfaces'
import { englishText } from '../store/english-card'
import { Fill, TranslatePipe } from '../translate.pipe'

const WORDS = LANGUAGE_WORDS.note

/**
 * The publishers of the published lists of bird names that a language's names are taken from, each
 * as its lines of the translation memory credit it. A bird's name with such a credit is the list's,
 * and its row says so with the publisher. Wikidata has a row of its own, and every other credit is a
 * translation by players. Since December 2026.
 */
export const NAME_LISTS: readonly string[] = ['Dansk Ornitologisk Forening, Navnegruppen']

/**
 * A card's texts as the note names them: the row's label, the word the page is told for the tint,
 * and the field's name in the language's file, which the form is handed (a bonus card's name is
 * `Name` there).
 */
const TEXTS: { [text: string]: { label: string, tint: string, field?: string } } = {
  'Common name': { label: WORDS.texts.name, tint: 'name' },
  'Bonus card': { label: WORDS.texts.name, tint: 'name', field: 'Name' },
  'Power text': { label: WORDS.texts.power, tint: 'power' },
  'Flavor text': { label: WORDS.texts.flavor, tint: 'flavor' },
  Note: { label: WORDS.texts.note, tint: 'note' },
  Condition: { label: WORDS.texts.condition, tint: 'condition' },
  'Explanatory text': { label: WORDS.texts.explanation, tint: 'explanation' },
  VP: { label: WORDS.texts.points, tint: 'points' },
}

/** One text of the card that is not a printed edition's. */
export interface NoteRow {
  /** The card's field. */
  text: string
  label: string
  /** What the text is, and what fills that sentence's places. */
  says: string
  fill?: Fill
  /** What the form for a better wording is told of it. */
  form: Correction
}

let notes = 0

/**
 * The note on a card's own view, where at least one text of the card is not a printed edition's:
 * one mark, and a box that names each such text, says what it is, and has a button to the form for
 * a better wording of it. Under the rows, that those texts may be wrong and that the English text
 * counts; that the card's other texts are printed, where it has such; and a button that shows the
 * named texts in English, in place, and back.
 *
 * A card that is printed throughout has no note: whoever draws the card asks `notPrinted()` first
 * and leaves this element out. Nothing is added to the card itself. While the box is open the note
 * tells its page which texts it names (`names`), and the page tints them, on the card and beside
 * it, so that the eye finds them.
 *
 * How the box opens and closes is `NoteBox`, the way of the note beside a ruling. The box opens
 * downward only: the note stands under the card's texts, and a box over its mark would cover them.
 */
@Component({
  standalone: false,
  selector: 'app-translation-note',
  templateUrl: './translation-note.component.html',
  styleUrls: ['./translation-note.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranslationNoteComponent implements OnChanges, OnDestroy {
  private translate = inject(TranslatePipe)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)

  /** The card as the language has it, also while the page shows its named texts in English. */
  @Input()
  card: BirdCard | BonusCard

  /** Whether the page shows the named texts in English now. */
  @Input()
  english = false

  /** The button under the rows was pressed: whether the named texts are to be shown in English. */
  @Output()
  englishChange = new EventEmitter<boolean>()

  /** The texts the open box names, as words (`name power`); nothing once it is closed. */
  @Output()
  names = new EventEmitter<string>()

  @ViewChild('mark', { static: true })
  private mark: ElementRef<HTMLButtonElement>

  @ViewChild('box', { static: true })
  private box: ElementRef<HTMLElement>

  /** The button to the language's spreadsheet, which stands on the note's line. */
  @ViewChild('sheet', { static: true, read: ElementRef })
  private sheet: ElementRef<HTMLElement>

  readonly WORDS = WORDS
  readonly id = `translation-note-${notes++}`

  private readonly note = new NoteBox({
    host: this.host.nativeElement,
    mark: () => this.mark.nativeElement,
    box: () => this.box.nativeElement,
    side: 'below',
    // The note is the last line of what holds the card's texts, and its mark stands inside that
    // one's edge: a box beside the mark begins where the texts' holder ends.
    clear: () => this.host.nativeElement.parentElement ?? this.mark.nativeElement,
    changed: open => this.names.emit(open ? this.tints() : ''),
    apart: () => this.sheet?.nativeElement,
  })
  readonly open = this.note.open

  /** A row for each text of the card that is not a printed edition's, in the card's order. */
  get rows(): NoteRow[] {
    const name = isBonusCard(this.card) ? 'Bonus card' : 'Common name'
    return notPrinted(this.card).filter(text => text in TEXTS).map(text => ({
      text,
      label: TEXTS[text].label,
      ...this.said(text, writerOf(this.card, text)),
      form: {
        language: this.translate.language(),
        title: englishText(this.card.id, name),
        card: this.card.id,
        field: TEXTS[text].field ?? text,
        current: String(this.card[text] ?? ''),
      },
    }))
  }

  /** Whether a machine translated one of the named texts: the sentence under the rows says so only then. */
  get byMachine(): boolean {
    return notPrinted(this.card).some(text => writerOf(this.card, text)?.by === 'machine')
  }

  /** Whether the card also has texts of the printed edition. */
  get printedToo(): boolean {
    return (this.card.translated ?? []).some(text => writerOf(this.card, text) === null)
  }

  // Through the pipe's own function and not `| translate`: the pipe is pure, and a card's page can
  // be drawn before its language file is here.
  words(text: string, fill?: Fill): string {
    return this.translate.transform(text, fill)
  }

  /** Whether such a text is shown in English inside another language: the element that shows it says so. */
  inEnglish(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  press() {
    this.note.press()
  }

  toggle() {
    this.englishChange.emit(!this.english)
  }

  @HostListener('pointerenter', ['$event'])
  onEnter(event: PointerEvent) {
    this.note.enter(event)
  }

  @HostListener('pointerleave', ['$event'])
  onLeave(event: PointerEvent) {
    this.note.leave(event)
  }

  @HostListener('focusin', ['$event'])
  onFocus(event: FocusEvent) {
    // The keyboard on the button to the spreadsheet is not the keyboard on the note: it opens no box.
    if (this.sheet.nativeElement.contains(event.target as Node)) return
    this.note.focusIn()
  }

  @HostListener('focusout', ['$event'])
  onBlur(event: FocusEvent) {
    this.note.focusOut(event)
  }

  ngOnChanges(changes: SimpleChanges) {
    const change = changes.card
    if (!change || change.firstChange) return
    // The same card with the same texts as a new object is the same card.
    const before: BirdCard | BonusCard | undefined = change.previousValue
    const same = before && this.card && before.id === this.card.id
      && notPrinted(before).join('|') === notPrinted(this.card).join('|')
      && notPrinted(before).every(text => before[text] === this.card[text])
    if (!same) this.note.another()
  }

  ngOnDestroy() {
    this.note.destroy()
  }

  private tints(): string {
    return notPrinted(this.card).filter(text => text in TEXTS).map(text => TEXTS[text].tint).join(' ')
  }

  /** What a text is, by who wrote it. */
  private said(text: string, writer: Writer): { says: string, fill?: Fill } {
    if (writer.by === 'machine') return { says: WORDS.machine }
    // A bird's usual name in the language is Wikidata's label of the species.
    if (text === 'Common name' && writer.credit === 'Wikidata') return { says: WORDS.wikidata }
    // A bird's name from a published list of names is the list's, and the row names its publisher.
    if (text === 'Common name' && NAME_LISTS.includes(writer.credit)) return { says: WORDS.list, fill: { name: writer.credit } }
    return { says: WORDS.players, fill: { name: writer.credit } }
  }
}
