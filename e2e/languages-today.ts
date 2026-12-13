import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// What each language of the site is today, by name: test/languages-today.json, which the data tests
// hold the list of languages and the built files to. A browser test of the build as it is reads it
// here, so that a language that changes its state changes its line of that file and no test:
// the tests of a kind of language are made for the languages that are of that kind today.

/** What a visitor whose browser asks for a language gets on a first visit (the file says each in words). */
export type FirstVisit = 'shown' | 'offered' | 'english'

/** A language's line of test/languages-today.json. */
export interface Today {
  firstVisit: FirstVisit
  /** Whether the language's built files hold texts that a machine translated. */
  machineTexts: boolean
  /** Why the language is only listed although its texts are there, where it is held back. */
  heldBack?: string
}

/** A language's line of i18n/languages.json, as far as these tests read it. */
export interface Listed {
  code: string
  name: string
  english: string
  offer?: string
}

const read = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', file), 'utf8'))

/** Every language but English, by its code. */
export const TODAY: Record<string, Today> = read('test/languages-today.json').languages

/** The list of languages, in its order. */
export const LISTED: Listed[] = read('i18n/languages.json')

/** The languages that are of a kind today, in the list's order. */
export const languagesThat = (is: (today: Today) => boolean): Listed[] =>
  LISTED.filter(language => language.code !== 'en' && is(TODAY[language.code]))

/** The first language of the list that a first visit is shown, is offered, or gets English for; undefined where there is none. */
export const firstWith = (firstVisit: FirstVisit): Listed | undefined => languagesThat(today => today.firstVisit === firstVisit)[0]
