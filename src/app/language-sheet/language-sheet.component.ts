import { HttpClient } from '@angular/common/http'
import { ChangeDetectionStrategy, Component, InjectionToken, computed, inject, signal } from '@angular/core'
import { LANGUAGE_WORDS } from '../language-words'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { SHEET_TYPE, isWorkbook, sheetAddress, sheetFileName } from './language-sheet-address'

/**
 * Hands a file to the browser to save under a name. A token, so that a spec can put a spy in its
 * place: a spec must not save a file on the machine it runs on.
 *
 * The file is saved through a link that is in no document. A press on a link of the page can be
 * heard by whatever listens on the page for presses on links, and a tag that reports a link to a
 * file would be told the file's name, which holds the language. This link is never in the page, so
 * its press is heard by nothing, and its address is one the browser made up for the bytes.
 */
export const SAVE_FILE = new InjectionToken<(bytes: ArrayBuffer, name: string) => void>('save file', {
  providedIn: 'root',
  factory: () => (bytes: ArrayBuffer, name: string) => {
    const address = URL.createObjectURL(new Blob([bytes], { type: SHEET_TYPE }))
    const link = document.createElement('a')
    link.href = address
    link.download = name
    link.click()
    // The browser has the bytes once the press is over; the address is given back a little later.
    setTimeout(() => URL.revokeObjectURL(address), 10_000)
  },
})

/**
 * "All texts in this language as a spreadsheet": fetches the workbook of the language the page is
 * shown in and hands it to the browser to save. The workbook has every text of the language, a row
 * a text, with who wrote it (scripts/i18n/sheets.mjs).
 *
 * A button, and never a link: no element of the page holds the file's address, so nothing that
 * reads the links of a page learns which language a visitor reads. The file is asked for when the
 * button is pressed and not before, from the site itself.
 *
 * English has no workbook, so on an English page the button is not drawn. Where the file cannot be
 * had (without a connection, or on a server that has none) a line under the button says so.
 */
@Component({
  standalone: false,
  selector: 'app-language-sheet',
  templateUrl: './language-sheet.component.html',
  styleUrls: ['./language-sheet.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSheetComponent {
  private translate = inject(TranslatePipe)
  private http = inject(HttpClient)
  private save = inject(SAVE_FILE)

  readonly WORDS = LANGUAGE_WORDS.sheet
  /** The language whose texts the button fetches: the one the page is shown in. */
  readonly language = computed(() => this.translate.language())
  readonly shown = computed(() => this.language() !== DEFAULT_LANGUAGE)
  /** Whether a workbook is on its way: a second press does not ask for it a second time. */
  readonly fetching = signal(false)
  /** The language whose workbook could not be had, until the next press or another language. */
  private readonly lost = signal<string | null>(null)
  readonly failed = computed(() => this.lost() === this.language())

  // Through the pipe's own function: the button can be on screen before a language file arrives.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether a text of the button is shown in English inside another language. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  /** What the line under the button says: nothing until a workbook could not be had. */
  told(): string {
    return this.failed() ? this.words(this.WORDS.failed) : ''
  }

  toldInEnglish(): boolean {
    return this.failed() && this.english(this.WORDS.failed)
  }

  fetch() {
    if (this.fetching())
      return
    const language = this.language()
    this.fetching.set(true)
    this.lost.set(null)
    this.http.get(sheetAddress(language), { responseType: 'arraybuffer' }).subscribe({
      next: bytes => {
        this.fetching.set(false)
        // A server that has no such file can answer with a page: that is no workbook to save.
        if (isWorkbook(bytes))
          this.save(bytes, sheetFileName(language))
        else
          this.lost.set(language)
      },
      error: () => {
        this.fetching.set(false)
        this.lost.set(language)
      },
    })
  }
}
