import {
  ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild, computed, inject, signal
} from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { CountService } from '../count.service'
import { LANGUAGE_WORDS } from '../language-words'
import { LanguageDialogComponent } from '../search/language-dialog/language-dialog.component'
import { allByName, found, partly, yours } from '../store/language-choice'
import { DEFAULT_LANGUAGE, Language } from '../store/languages'
import { Fill, TranslatePipe } from '../translate.pipe'
import { BROWSER_LANGUAGES, SITE_LANGUAGES } from '../view-address.service'

/** The room kept between the panel and the edge of the window, and between the panel and its button. */
export const EDGE = 8
export const GAP = 6
/**
 * What a panel under the button needs, to show its search field, the visitor's own languages and a
 * few rows of all. With less room there it stands on the side of the button that has more.
 */
export const LEAST = 320
/**
 * The panel's width and its greatest height, where it hangs from the button. The width is what a
 * row of one of its two columns needs for a flag, both names and the mark of a language that is
 * only partly there, in one line.
 */
export const WIDE = 640
export const TALL = 600
/** A window narrower than this gets a sheet that rises from the bottom, over most of the window. */
export const SHEET_UNDER = 600

/** A box of the window, as `getBoundingClientRect()` gives it. */
export interface Box { top: number, bottom: number, left: number, right: number }

/** Where the open panel stands. */
export type Place =
  | { kind: 'sheet' }
  | { kind: 'panel', side: 'below' | 'above', left: number, width: number, top: number | null, bottom: number | null, room: number }

/**
 * Where the panel stands for a button at `button` in a window of `wide` by `tall` pixels.
 *
 * It hangs under the button, its far edge at the button's, and is no taller than the window has room
 * under the button, so that it scrolls by itself and not with the page. Where that room is less than
 * the panel needs and there is more above the button, it stands above. Sideways it is moved by as
 * much as an edge of the window would cut off, and keeps `EDGE` from both. A narrow window, and a
 * window too low for a panel on either side of the button, gets the sheet.
 */
export function place(button: Box, wide: number, tall: number): Place {
  const below = tall - button.bottom - GAP - EDGE
  const above = button.top - GAP - EDGE
  if (wide < SHEET_UNDER || Math.max(below, above) < LEAST)
    return { kind: 'sheet' }
  const up = below < LEAST && above > below
  const width = Math.min(WIDE, wide - 2 * EDGE)
  const left = Math.max(EDGE, Math.min(button.right - width, wide - EDGE - width))
  return {
    kind: 'panel',
    side: up ? 'above' : 'below',
    left: Math.round(left),
    width,
    top: up ? null : Math.round(button.bottom + GAP),
    bottom: up ? Math.round(tall - button.top + GAP) : null,
    room: Math.floor(Math.min(TALL, up ? above : below)),
  }
}

let pickers = 0

/**
 * The language picker: a button with the flag and the name of the language in use, which stands
 * among the filters, and the panel it opens.
 *
 * The panel has a search field on top, which takes the keyboard when the panel opens and finds a
 * language by its own name, its English name or its code. Under it "Your languages": the one in use,
 * the browser's languages the site has, and English, always. Then every language by its own name,
 * with its English name beside it, so that a name in a script the device cannot draw can still be
 * read. Every row begins with the language's flag, `assets/icons/i18n/<code>.webp`, which every
 * language of the list has (test/languages.test.mjs). A language that is only partly there says so.
 *
 * On a wide window the panel hangs from the button, with two columns that read across and then down.
 * On a narrow one it is a sheet that rises from the bottom. Either way it is a `popover`, so the
 * browser draws it over everything else in the window's own coordinates, and nothing of the filters
 * the button stands in can cut it off (`place()` says where it stands).
 *
 * The arrow keys go through the rows, Escape closes the panel and gives the keyboard back to the
 * button, and so does a pick. A row is a button and not a link: no element of the page holds an
 * address with a language in it. The pick is handed to whoever drew the picker (`pick`).
 */
@Component({
  standalone: false,
  selector: 'app-language-picker',
  templateUrl: './language-picker.component.html',
  styleUrls: ['./language-picker.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguagePickerComponent implements OnDestroy {
  private translate = inject(TranslatePipe)
  private dialog = inject(MatDialog)
  private count = inject(CountService)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly list = inject(SITE_LANGUAGES)
  private readonly browser = inject(BROWSER_LANGUAGES)

  private readonly inUse = signal(DEFAULT_LANGUAGE)

  /** The code of the language the site is shown in. */
  @Input()
  set language(code: string) {
    this.inUse.set(code || DEFAULT_LANGUAGE)
  }
  get language(): string {
    return this.inUse()
  }

  /** The code of the language a visitor picked. */
  @Output()
  pick = new EventEmitter<string>()

  @ViewChild('button', { static: true })
  private button: ElementRef<HTMLButtonElement>

  @ViewChild('panel', { static: true })
  private panel: ElementRef<HTMLElement>

  @ViewChild('veil', { static: true })
  private veil: ElementRef<HTMLElement>

  @ViewChild('find', { static: true })
  private find: ElementRef<HTMLInputElement>

  readonly WORDS = LANGUAGE_WORDS.picker
  readonly partly = partly
  readonly id = `language-panel-${pickers++}`
  readonly open = signal(false)
  /** What is typed into the search field. */
  readonly finding = signal('')
  /** Whether the open panel is the sheet. */
  readonly sheet = signal(false)

  readonly current = computed(() => this.list.find(language => language.code === this.inUse())
    ?? this.list.find(language => language.code === DEFAULT_LANGUAGE))
  /** Whether the page is in another language than the one whose name the button shows. */
  readonly elsewhere = computed(() => this.translate.language() !== this.current().code)
  /** "Your languages"; not shown while a search narrows the list. */
  readonly mine = computed(() => this.finding().trim() ? [] : yours(this.inUse(), this.browser, this.list))
  readonly all = computed(() => found(allByName(this.list), this.finding()))

  private frame = 0
  private readonly follow = () => {
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.fit())
  }
  private readonly pressElsewhere = (event: Event) => {
    const target = event.target as Node
    // The veil takes a press whole, and closes with its click, so that nothing under it is pressed too.
    if (this.host.nativeElement.contains(target))
      return
    this.close(false)
  }
  /**
   * Escape, heard on the document while the panel is open and before the page hears it. Stopped
   * and not cancelled: see the note beside a ruling, which hears the key the same way.
   */
  private readonly escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape')
      return
    event.stopPropagation()
    this.close(true)
  }

  // Through the pipe's own function: the picker is on screen before a language file arrives.
  words(text: string, fill?: Fill): string {
    return this.translate.transform(text, fill)
  }

  /** Whether such a text is shown in English inside another language: the element that shows it says so. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  // The picker's clicks are its own: nothing it stands in hears a press on its button, its veil or a row.
  @HostListener('click', ['$event'])
  onClick(event: Event) {
    event.stopPropagation()
  }

  toggle() {
    if (this.open())
      this.close(false)
    else
      this.show()
  }

  choose(language: Language) {
    this.close(true)
    this.pick.emit(language.code)
  }

  /** The page about helping with a language. */
  about() {
    this.close(false)
    this.dialog.open(LanguageDialogComponent, { closeOnNavigation: true, maxWidth: 'min(700px, 80vw)' })
  }

  typed(text: string) {
    this.finding.set(text)
    // The count is told that a typed text found a language, once for a page load: never the text,
    // and not which language it found.
    if (text.trim() && this.all().length)
      this.count.used('language-searched')
  }

  /** The arrow keys go through the rows; above the first row is the search field. */
  onKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
      return
    const rows = Array.from(this.panel.nativeElement.querySelectorAll<HTMLElement>('.row'))
    const at = rows.indexOf(document.activeElement as HTMLElement)
    const next = event.key === 'ArrowDown' ? Math.min(rows.length - 1, at + 1) : at - 1
    event.preventDefault()
    if (next < 0)
      this.find.nativeElement.focus()
    else
      rows[next]?.focus()
  }

  /** The keyboard left the picker for something else on the page. */
  @HostListener('focusout', ['$event'])
  onBlur(event: FocusEvent) {
    const to = event.relatedTarget as Node | null
    if (this.open() && to && !this.host.nativeElement.contains(to))
      this.close(false)
  }

  ngOnDestroy() {
    this.close(false)
  }

  private show() {
    this.open.set(true)
    this.finding.set('')
    this.fit()
    const panel = this.panel.nativeElement
    // A browser from before 2024 has no popover: there the panel is shown by its class alone.
    if (this.sheet() && typeof this.veil.nativeElement.showPopover === 'function')
      this.veil.nativeElement.showPopover()
    if (typeof panel.showPopover === 'function')
      panel.showPopover()
    panel.classList.add('shown')
    this.find.nativeElement.value = ''
    this.find.nativeElement.focus({ preventScroll: true })
    window.addEventListener('scroll', this.follow, { capture: true, passive: true })
    window.addEventListener('resize', this.follow, { passive: true })
    document.addEventListener('pointerdown', this.pressElsewhere, true)
    document.addEventListener('keydown', this.escape, true)
  }

  /** `giveBack`: the keyboard goes back to the button. */
  private close(giveBack: boolean) {
    if (!this.open())
      return
    this.open.set(false)
    this.finding.set('')
    const panel = this.panel.nativeElement
    const veil = this.veil.nativeElement
    panel.classList.remove('shown')
    if (typeof panel.hidePopover === 'function' && panel.matches(':popover-open'))
      panel.hidePopover()
    if (typeof veil.hidePopover === 'function' && veil.matches(':popover-open'))
      veil.hidePopover()
    cancelAnimationFrame(this.frame)
    window.removeEventListener('scroll', this.follow, { capture: true })
    window.removeEventListener('resize', this.follow)
    document.removeEventListener('pointerdown', this.pressElsewhere, true)
    document.removeEventListener('keydown', this.escape, true)
    if (giveBack)
      this.button.nativeElement.focus({ preventScroll: true })
  }

  /** Puts the panel where `place()` says, for the button and the window as they are now. */
  private fit() {
    if (!this.open())
      return
    const where = place(this.button.nativeElement.getBoundingClientRect(), document.documentElement.clientWidth, window.innerHeight)
    const panel = this.panel.nativeElement
    const wasSheet = this.sheet()
    this.sheet.set(where.kind === 'sheet')
    panel.dataset.kind = where.kind
    if (where.kind === 'sheet') {
      for (const side of ['left', 'top', 'bottom', 'width', 'max-height'])
        panel.style.removeProperty(side)
      delete panel.dataset.side
    } else {
      panel.dataset.side = where.side
      panel.style.left = `${where.left}px`
      panel.style.width = `${where.width}px`
      panel.style.top = where.top === null ? 'auto' : `${where.top}px`
      panel.style.bottom = where.bottom === null ? 'auto' : `${where.bottom}px`
      panel.style.maxHeight = `${where.room}px`
    }
    // A window made narrower or wider under an open panel: the veil comes and goes with the sheet.
    const veil = this.veil.nativeElement
    if (wasSheet !== this.sheet() && typeof veil.showPopover === 'function' && panel.matches(':popover-open')) {
      if (this.sheet()) {
        // Shown before the panel, so that the panel lies over it.
        panel.hidePopover()
        veil.showPopover()
        panel.showPopover()
      } else if (veil.matches(':popover-open')) {
        veil.hidePopover()
      }
    }
  }
}
