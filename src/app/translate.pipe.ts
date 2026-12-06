import { Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core'
import { Store } from '@ngrx/store'
import { AppState } from './store/app.interfaces'

// The kinds of space a key of a language file can be written with. In the table each is a plain
// space, so a text finds its row whichever of them the translators' workbook has.
const SPACES = /[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g

/**
 * The words of the language the site is shown in, by their English text: one table, which every
 * pipe reads.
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
  // A signal so that a template calling `transform` through a component method (the cookie
  // banner, which is on screen before the language file arrives) is refreshed when it does.
  // The `| translate` pipe itself is pure and only re-runs when its input changes.
  readonly table = signal<{ [key: string]: string }>({})

  constructor() {
    // One subscription, which lasts as long as the store it listens to.
    inject<Store<{ app: AppState }>>(Store)
      .select(({ app }) => app.translatedContent)
      .subscribe(translatedContent => {
        this.table.set(Object.fromEntries(Object.entries(translatedContent)
          .map(([key, row]) => [key.replace(SPACES, ' '), row.Translated])))
      })
  }
}

@Pipe({
  standalone: false,
  name: 'translate'
})
export class TranslatePipe implements PipeTransform {
  private readonly words = inject(TranslatedWords).table

  transform(value: string): string {
    return this.words()[value] || value
  }
}
