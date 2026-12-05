import { inject } from '@angular/core'
import { TranslatePipe } from '../translate.pipe'
import { fill } from './daily-words'

/**
 * A component's way to the words of `daily-words.ts`: the sentence in the site's language, with its
 * places filled in. Called from templates, so a language file that arrives later is shown
 * (TranslatePipe keeps its words in a signal).
 */
export type Words = (text: string, values?: Record<string, string | number>) => string

/**
 * `w`, and with it whether what it says is English shown in another language: the site's language
 * has no row for any of `texts`. The element that shows them then says so, as every other text of
 * the site does: `<p [appEnglish]="w.english(words.heading)">{{ w(words.heading) }}</p>`. A sentence
 * of which the language has one part and not another is marked as neither.
 */
export interface SaidWords extends Words {
  english(...texts: string[]): boolean
}

export function useWords(): SaidWords {
  const pipe = inject(TranslatePipe)
  const w = ((text, values) => fill(pipe.transform(text), values)) as SaidWords
  w.english = (...texts) => texts.every(text => pipe.inEnglish(text))
  return w
}
