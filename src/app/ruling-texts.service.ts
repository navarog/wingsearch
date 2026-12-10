import { HttpClient } from '@angular/common/http'
import { Injectable, inject, signal, untracked } from '@angular/core'
import { Store } from '@ngrx/store'
import { AppState, Writer } from './store/app.interfaces'

/** A failed request for a rulings file is made again when a ruling is drawn this much later. */
export const RETRY_AFTER = 10_000

/** A translated text of a rulings file: the text, and who translated it where it is not a publisher. */
export interface TranslatedRuling {
  t: string
  /** A machine translated it. */
  m?: true
  /** People translated it: their credit. */
  c?: string
}

/** `assets/data/rulings/<language>.json`, built by scripts/i18n/build.mjs: translations by their English text. */
export interface RulingsFile {
  rulings: { [english: string]: TranslatedRuling }
  headings: { [english: string]: TranslatedRuling }
}

type Part = keyof RulingsFile
type Texts = { [part in Part]: ReadonlyMap<string, TranslatedRuling> }

// A tag: a `<`, the next `>`, and no other `<` between the two.
const TAG = /<[^<>]*>/g
const SYMBOL = /\[[^\]\s]+\]/g

/**
 * Whether a translation may be shown in the place of its English text.
 *
 * A ruling is drawn as the markup it holds, so a translation may have the tags of its English text
 * and no other. Nor may it hold a `<` that is no part of such a tag: a tag that is opened and not
 * closed is closed by what is written after it, which is the picture of the next symbol, and is then
 * markup like any other. A `>` alone opens nothing (">65 cm"). And it may name the symbols of its
 * English text and no other: a name that is no symbol is a broken picture.
 *
 * It is the builder's rule (`unfit` in scripts/i18n/rulings.mjs), and the two are held to one list of
 * examples, ruling-texts.fixture.json.
 */
export const fits = (english: string, translation: string): boolean => {
  const itsOwn = (pattern: RegExp) => {
    const allowed = new Set(english.match(pattern) ?? [])
    return (translation.match(pattern) ?? []).every(found => allowed.has(found))
  }
  return itsOwn(TAG) && !translation.replace(TAG, '').includes('<') && itsOwn(SYMBOL)
}

/**
 * The rows of a part that the page can show. The builder refuses a line that does not fit its
 * English text; the page looks again, because the file is data.
 */
const rows = (part: unknown): ReadonlyMap<string, TranslatedRuling> =>
  new Map(Object.entries(part && typeof part === 'object' ? part as RulingsFile[Part] : {})
    .filter(([english, row]) => typeof row?.t === 'string' && !!row.t && fits(english, row.t)))

/**
 * The rulings in the language the site is shown in.
 *
 * The rulings are English in the card data, and a language can have a file of translations beside
 * them, by their English text. The file is not part of the language file: it is asked for when a
 * ruling is first drawn in a language that has one, and not before, so a visit that shows no ruling
 * never downloads it. A language says in its language file whether it has one (the parameter
 * `Translated rulings`), and the file of no other language is ever asked for.
 *
 * Until the file is there, when it cannot be fetched and for a ruling it has no translation of, the
 * ruling is shown in English, and `inEnglish()` says so, for the mark on its element
 * (`[appEnglish]`, words.directive.ts). A translation is found by the English text as it is today:
 * a ruling whose English was changed is shown in English until its translation has followed.
 *
 * The four places that draw a ruling ask here, as they are drawn:
 *
 *     <span [appEnglish]="rulingTexts.inEnglish(ruling.text)" [innerHTML]="rulingTexts.text(ruling.text) | iconize | safe">
 *
 * What is read here are signals, so a place that was drawn before the file arrived is drawn again.
 */
@Injectable({ providedIn: 'root' })
export class RulingTexts {
  private readonly http = inject(HttpClient)

  /** The language whose rulings file the site reads: empty in English and in a language without one. */
  private readonly language = signal('')
  /** The files that have arrived, by language. Another Map with every arrival. */
  private readonly files = signal<ReadonlyMap<string, Texts>>(new Map())
  /** The languages whose file was asked for: `true` while the request is out, else when it failed. */
  private readonly asked = new Map<string, true | number>()

  constructor() {
    // The parameter is written by the builder of the language files (HAS_RULINGS in
    // scripts/i18n/rulings.mjs) for a language whose rulings memory builds anything.
    inject<Store<{ app: AppState }>>(Store)
      .select(({ app }) => app?.parameters?.['Translated rulings']?.Value ? app.language : '')
      .subscribe(language => this.language.set(language || ''))
  }

  /** A ruling's text in the site's language, or `english` itself where there is no translation to show. */
  text(english: string): string {
    return this.translated('rulings', english)?.t ?? english
  }

  /** Whether `text(english)` is the English text. */
  inEnglish(english: string): boolean {
    return !this.translated('rulings', english)
  }

  /**
   * Who wrote the translation that `text(english)` shows: a machine, or people, with their credit.
   * Null where the file names nobody for it, and where the ruling is shown in English. No ruling is
   * printed in another language, so a translation without a writer is one whose writer is not known.
   */
  writer(english: string): Writer | null {
    const translation = this.translated('rulings', english)
    if (typeof translation?.c === 'string' && translation.c)
      return { by: 'people', credit: translation.c }
    return translation?.m ? { by: 'machine' } : null
  }

  /**
   * A general ruling's heading in the site's language. The list joins the headings of one ruling
   * that stands under several (`A / B`): such a heading is translated when each of its parts is.
   */
  heading(english: string): string {
    return this.headingParts(english)?.join(' / ') ?? english
  }

  /** Whether `heading(english)` is the English heading. */
  headingInEnglish(english: string): boolean {
    return !this.headingParts(english)
  }

  private headingParts(english: string): string[] | undefined {
    const whole = this.translated('headings', english)
    if (whole)
      return [whole.t]
    const parts = (english ?? '').split(' / ')
    const translated = parts.length > 1 ? parts.map(part => this.translated('headings', part)?.t) : []
    return translated.length && translated.every(Boolean) ? translated : undefined
  }

  private translated(part: Part, english: string): TranslatedRuling | undefined {
    const language = this.language()
    if (!language)
      return undefined
    const file = this.files().get(language)
    if (!file)
      // A template is being drawn: the request is none of what it is drawn from.
      untracked(() => this.ask(language))
    return file?.[part].get(english)
  }

  private ask(language: string): void {
    const asked = this.asked.get(language)
    if (asked === true || (asked !== undefined && Date.now() - asked < RETRY_AFTER))
      return
    this.asked.set(language, true)
    this.http.get<RulingsFile>(`assets/data/rulings/${language}.json`).subscribe({
      next: file => {
        this.asked.delete(language)
        this.files.update(files => new Map(files).set(language, { rulings: rows(file?.rulings), headings: rows(file?.headings) }))
      },
      // Without the file the rulings are in English. A ruling drawn later asks again.
      error: () => this.asked.set(language, Date.now()),
    })
  }
}
