import {
  ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostBinding, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges,
  ViewChild, inject,
} from '@angular/core'
import { Correction } from '../correction/correction-address'
import { LANGUAGE_WORDS } from '../language-words'
import { NoteBox } from '../note-box'
import { directionOf } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { BIRD_TEXTS_WORDS } from './bird-texts-words'

let notes = 0

/**
 * The note on a part about the bird that is shown in a machine's translation: one small mark at the
 * part's head, and the box it shows. The box says that a machine translated the texts and what in
 * them no machine wrote, that texts without a translation are shown in English, where the part has
 * such, and what was checked against what; it has a button that shows the English texts in place,
 * and back, and the button to the form for a better wording, with the language, the card and the
 * part's name filled in.
 *
 * It is the site's own, made by `BirdSideComponent` and put at the part's head only while the part
 * has a machine's text to show: nothing of it is in a part's markup, and a part that is English has
 * no such element. The part around it says that it is English; the note's words are the site's, so
 * its element says the site's language, and a word the language lacks says that it is English, as
 * everywhere on the site.
 *
 * How the box opens and closes is `NoteBox`, the way of the note beside a ruling and of the note on
 * a card's texts: the mouse over it, the keyboard's focus, a press that pins it, Escape.
 */
@Component({
  standalone: false,
  selector: 'app-bird-texts-note',
  templateUrl: './bird-texts-note.component.html',
  styleUrls: ['./bird-texts-note.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BirdTextsNoteComponent implements OnChanges, OnDestroy {
  private translate = inject(TranslatePipe)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)

  /** The language the part's texts are shown in. */
  @Input()
  language = ''

  /** Whether the part also has texts that are not translated, and are shown in English. */
  @Input()
  rest = false

  /** Whether the part shows its English texts now. */
  @Input()
  english = false

  /** What the form for a better wording is told. */
  @Input()
  form: Correction

  /** The button of the box was pressed: whether the English texts are to be shown. */
  @Output()
  englishChange = new EventEmitter<boolean>()

  @ViewChild('mark', { static: true })
  private mark: ElementRef<HTMLButtonElement>

  @ViewChild('box', { static: true })
  private box: ElementRef<HTMLElement>

  readonly WORDS = BIRD_TEXTS_WORDS
  readonly NOTE = LANGUAGE_WORDS.note
  readonly id = `bird-texts-note-${notes++}`

  private readonly note = new NoteBox({
    host: this.host.nativeElement,
    mark: () => this.mark.nativeElement,
    box: () => this.box.nativeElement,
  })
  readonly open = this.note.open

  // The note's words are in the site's language, inside a part that says it is English.
  @HostBinding('attr.lang') get lang() { return this.language || null }
  @HostBinding('attr.dir') get dir() { return this.language ? directionOf(this.language) : null }

  // Through the pipe's own function and not `| translate`: the pipe is pure, and the note can be
  // drawn before a language file is here.
  words(text: string): string {
    return this.translate.transform(text)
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

  @HostListener('focusin')
  onFocus() {
    this.note.focusIn()
  }

  @HostListener('focusout', ['$event'])
  onBlur(event: FocusEvent) {
    this.note.focusOut(event)
  }

  ngOnChanges(changes: SimpleChanges) {
    // Another language's texts stand in the part: the box closes, as for another card's texts.
    if (changes.language && !changes.language.firstChange)
      this.note.another()
  }

  /** What the box holds has changed: it is put in its place again. */
  again() {
    this.note.again()
  }

  ngOnDestroy() {
    this.note.destroy()
  }
}
