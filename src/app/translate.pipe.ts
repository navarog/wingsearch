import { Pipe, PipeTransform, computed, inject, signal } from '@angular/core'
import { Store } from '@ngrx/store'
import { AppState } from './store/app.interfaces'
import { DEFAULT_LANGUAGE } from './store/languages'

/** The values a text's `{name}` places are filled with. */
export type Fill = { [name: string]: string | number }

export { phrase } from './phrase'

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
 */
@Pipe({
  standalone: false,
  name: 'translate'
})
export class TranslatePipe implements PipeTransform {
  private store = inject<Store<{
    app: AppState;
}>>(Store)

  // Signals, so that whatever reads them while a template is drawn is drawn again when the language
  // file arrives: a component's `words()`, a directive's effect, the symbols' names in IconizePipe.
  private readonly translatedContent = signal<{ [key: string]: string }>({})
  private readonly shown = signal(DEFAULT_LANGUAGE)
  private readonly answersFrom = computed(() => ({ language: this.shown(), texts: this.translatedContent() }))

  /**
   * `value` in the site's language, in English where the language has no text for it. Each `{name}`
   * in the text is replaced by `fill[name]`; a place `fill` does not name stays as written.
   */
  transform(value: string, fill?: Fill): string {
    const text = this.translatedContent()[value] || value
    return fill ? text.replace(/\{(\w+)\}/g, (place, name) => name in fill ? String(fill[name]) : place) : text
  }

  /** Whether `value` is shown in English inside another language: the site has no translation of it. */
  inEnglish(value: string): boolean {
    return this.shown() !== DEFAULT_LANGUAGE && !this.translatedContent()[value]
  }

  /** The code of the language the site is shown in. */
  language(): string {
    return this.shown()
  }

  /**
   * What the lookup answers from, for whoever keeps an answer of its own: another object once the
   * language or its texts have changed, the same one until then.
   */
  texts(): unknown {
    return this.answersFrom()
  }

  constructor() {
    const store = this.store

    store.select(({ app }) => app.translatedContent)
      .subscribe(translatedContent => {
        this.translatedContent.set(Object.entries(translatedContent ?? {}).reduce((acc, val) =>
          ({ ...acc, [val[0].replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ')]: val[1]?.Translated }),
          {}))
      })
    store.select(({ app }) => app.language)
      .subscribe(language => this.shown.set(language || DEFAULT_LANGUAGE))
  }
}
