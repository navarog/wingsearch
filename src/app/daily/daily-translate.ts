import { inject } from '@angular/core'
import { TranslatePipe } from '../translate.pipe'
import { fill } from './daily-words'

/**
 * A component's way to the words of `daily-words.ts`: the sentence in the site's language, with its
 * places filled in. Called from templates, so a language file that arrives later is shown
 * (TranslatePipe keeps its words in a signal).
 */
export type Words = (text: string, values?: Record<string, string | number>) => string

export function useWords(): Words {
  const pipe = inject(TranslatePipe)
  return (text, values) => fill(pipe.transform(text), values)
}
