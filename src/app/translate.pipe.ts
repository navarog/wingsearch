import { Injectable, Pipe, PipeTransform, computed, inject, signal } from '@angular/core'
import { Store } from '@ngrx/store'
import { AppState } from './store/app.interfaces'
import { DEFAULT_LANGUAGE } from './store/languages'

/** The values a text's `{name}` places are filled with. */
export type Fill = { [name: string]: string | number }

export { phrase } from './phrase'

// The kinds of space a key of a language file can be written with. In the table each is a plain
// space, so a text finds its row whichever of them the translators' workbook has.
const SPACES = /[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g

/**
 * The words of the language the site is shown in, by their English text: one table, which every
 * pipe, every directive and every component reads.
 *
 * A template makes a pipe for every `| translate` it holds, and a list makes one for every row.
 * Each pipe used to keep a table of its own. It built the table when it was made and again
 * whenever a language file arrived, for as long as the page was open, and it built it by copying
 * the table once for every row of the file. In another language the list of plate credits, a few
 * hundred pipes, took seconds to appear for that alone. The table is built here instead: once
 * for a language file, in one pass over its rows.
 */
@Injectable({ providedIn: 'root' })
class TranslatedWords {
  // Signals, so that whatever reads them while a template is drawn is drawn again when the language
  // file arrives: a component's `words()`, a directive's effect, the symbols' names in IconizePipe.
  // The `| translate` pipe itself is pure and only re-runs when its input changes.
  readonly table = signal<{ [key: string]: string }>({})
  /** The code of the language the table's words are in. */
  readonly language = signal(DEFAULT_LANGUAGE)
  /** Another object once the language or its words have changed, the same one until then. */
  readonly answersFrom = computed(() => ({ language: this.language(), texts: this.table() }))

  constructor() {
    // Two subscriptions, which last as long as the store they listen to.
    const store = inject<Store<{ app: AppState }>>(Store)
    store.select(({ app }) => app.translatedContent)
      .subscribe(translatedContent => {
        this.table.set(Object.fromEntries(Object.entries(translatedContent ?? {})
          .map(([key, row]) => [key.replace(SPACES, ' '), row?.Translated])))
      })
    store.select(({ app }) => app.language)
      .subscribe(language => this.language.set(language || DEFAULT_LANGUAGE))
  }
}

/**
 * The lookup: every text of the interface, by its English text, in the language the site is shown in.
 *
 * A text is a row of the `Other` sheet of the translators' workbooks (i18n/README.md), keyed by the
 * English. A row without a translation, and a text that is no row at all, come back in English, so a
 * new text breaks nothing; `inEnglish()` says when that has happened in another language, and the
 * element that shows the text is then marked `lang="en" dir="ltr"` (the directives in
 * words.directive.ts do both).
 *
 * Templates do not use this class as a pipe. The pipe is pure, so it does not run again when the
 * language file arrives, which on a card's own address is after the page is drawn, and a pipe cannot
 * mark the element it stands in. A template says `appWords="…"`, `appAlt="…"`, `appLabel="…"`,
 * `appTip="…"` or `appSentence="…"`, or calls its component's `words('…')` where it needs a plain
 * string; test/interface-words.test.mjs fails on a text that is written any other way.
 *
 * However many of these there are, they read the one table above: none builds a table of its own.
 *
 * It is provided in the root injector, so that a component, a directive or a pipe can ask for it
 * wherever it is drawn: a spec that draws a symbol or a ruling's source does not have to know that
 * their names are looked up.
 */
@Injectable({ providedIn: 'root' })
@Pipe({
  standalone: false,
  name: 'translate'
})
export class TranslatePipe implements PipeTransform {
  private readonly words = inject(TranslatedWords)

  /**
   * `value` in the site's language, in English where the language has no text for it. Each `{name}`
   * in the text is replaced by `fill[name]`; a place `fill` does not name stays as written.
   */
  transform(value: string, fill?: Fill): string {
    const text = this.words.table()[value] || value
    return fill ? text.replace(/\{(\w+)\}/g, (place, name) => name in fill ? String(fill[name]) : place) : text
  }

  /** Whether `value` is shown in English inside another language: the site has no translation of it. */
  inEnglish(value: string): boolean {
    return this.words.language() !== DEFAULT_LANGUAGE && !this.words.table()[value]
  }

  /** The code of the language the site is shown in. */
  language(): string {
    return this.words.language()
  }

  /**
   * What the lookup answers from, for whoever keeps an answer of its own: another object once the
   * language or its texts have changed, the same one until then.
   */
  texts(): unknown {
    return this.words.answersFrom()
  }
}
