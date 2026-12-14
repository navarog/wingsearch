import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import { fromOwnServer } from './own-server'
import { workbookOnly } from './workbook-only'

// The site's list of languages is i18n/languages.json, which the build puts into its script. The
// picker is made for sixty languages and more, and a first visit goes by what a language's entry
// says of it (`state`, `edition`, `read`, `offer`). What the site's own languages are today changes
// a language at a time (test/languages-today.json), and these tests are about the picker and about
// each kind of first visit, whichever languages are of that kind today. So they bring a list of
// their own, which is the same list whatever the site's list says.
//
// The build has no door for one: a door would be a way for an address or a stored value to change
// the site's languages. The test answers the request for the site's script itself, with the script
// as the build made it but for the one list in it. The list is found by its first entry, as the
// build wrote it, and a test fails where it is not found exactly once.

/** An entry of i18n/languages.json (src/app/store/languages.ts). */
export interface Language {
  code: string
  name: string
  english: string
  dir: 'ltr' | 'rtl'
  state: 'shipped' | 'listed'
  formerly?: string[]
  edition?: string
  read?: string
  offer?: string
}

const SITE = process.env.E2E_SITE || 'dist/wingsearch'

/** The list as the repository has it: the languages the build under test has files for. */
export const SITE_LANGUAGES: Language[] = JSON.parse(readFileSync(join('i18n', 'languages.json'), 'utf8'))

// The twelve languages the site had when the picker was built, as its list had them then: English
// shipped and the others only listed, ten of them with the publisher of their printed edition. A
// language that has shipped since, or has another code since, is still this entry here.
const THE_TWELVE: Language[] = [
  { code: 'de', name: 'Deutsch', english: 'German', dir: 'ltr', state: 'listed', edition: 'Feuerland' },
  { code: 'da', name: 'dansk', english: 'Danish', dir: 'ltr', formerly: ['dk'], state: 'listed', edition: 'Asmodee Nordics' },
  { code: 'en', name: 'English', english: 'English', dir: 'ltr', state: 'shipped' },
  { code: 'es', name: 'Español', english: 'Spanish', dir: 'ltr', state: 'listed', edition: 'Maldito Games' },
  { code: 'fr', name: 'Français', english: 'French', dir: 'ltr', state: 'listed', edition: 'Matagot' },
  { code: 'ja', name: '日本語', english: 'Japanese', dir: 'ltr', formerly: ['jp'], state: 'listed', edition: 'Arclight' },
  { code: 'lt', name: 'lietuvių', english: 'Lithuanian', dir: 'ltr', state: 'listed', edition: 'Brain Games' },
  { code: 'nl', name: 'Nederlands', english: 'Dutch', dir: 'ltr', state: 'listed', edition: '999 Games' },
  { code: 'pl', name: 'Polski', english: 'Polish', dir: 'ltr', state: 'listed', edition: 'Rebel' },
  { code: 'pt', name: 'Português', english: 'Portuguese', dir: 'ltr', state: 'listed' },
  { code: 'tr', name: 'Türkçe', english: 'Turkish', dir: 'ltr', state: 'listed', edition: 'Troy Games' },
  { code: 'uk', name: 'українська', english: 'Ukrainian', dir: 'ltr', state: 'listed', edition: 'Igromag/Tower Rex' },
]

// Languages a wave of translations could bring, by their codes. Their names come from the test
// machine's own tables, as a browser has them, so nothing here is a list of names typed by hand.
const MORE = [
  'af', 'ar', 'az', 'be', 'bg', 'bn', 'bs', 'ca', 'cs', 'cy', 'el', 'et', 'eu', 'fa', 'fi', 'fil', 'ga', 'gl', 'gu', 'he',
  'hi', 'hr', 'hu', 'hy', 'id', 'is', 'it', 'ka', 'kk', 'km', 'kn', 'ko', 'lv', 'mk', 'ml', 'mn', 'mr', 'ms', 'my', 'nb',
  'ne', 'pa', 'ro', 'ru', 'si', 'sk', 'sl', 'sq', 'sr', 'sv', 'sw', 'ta', 'te', 'th', 'ur', 'uz', 'vi', 'zh-Hans', 'zh-Hant', 'zu',
]
const RIGHT_TO_LEFT = new Set(['ar', 'fa', 'he', 'ur'])

/** A language by its code alone: its own name, its English name and its direction. */
export const languageOf = (code: string, more: Partial<Language> = {}): Language => ({
  code,
  name: new Intl.DisplayNames([code], { type: 'language' }).of(code),
  english: new Intl.DisplayNames(['en'], { type: 'language' }).of(code),
  dir: RIGHT_TO_LEFT.has(code.split('-')[0]) ? 'rtl' : 'ltr',
  state: 'listed',
  ...more,
})

/**
 * A list of 72 languages: the twelve above, and sixty more that are only listed.
 * `change` says something else of a language, by its code (`{ de: { state: 'shipped' } }`), and a
 * code that is not in the list joins it.
 */
export function manyLanguages(change: { [code: string]: Partial<Language> } = {}): Language[] {
  const list = [...THE_TWELVE.map(language => ({ ...language })), ...MORE.map(code => languageOf(code))]
  for (const [code, more] of Object.entries(change)) {
    const at = list.findIndex(language => language.code === code)
    if (at < 0) list.push(languageOf(code, more))
    else list[at] = { ...list[at], ...more }
  }
  return list
}

/** Where the array literal that begins at `start` ends in `script`: the index after its `]`. */
function endOfList(script: string, start: number): number {
  let depth = 0
  for (let at = start; at < script.length; at++) {
    const letter = script[at]
    if (letter === '"') {
      // A text of the list: to its closing quote, past whatever is escaped in it.
      for (at++; script[at] !== '"'; at++) if (script[at] === '\\') at++
    } else if (letter === '[') depth++
    else if (letter === ']' && --depth === 0) return at + 1
  }
  throw new Error('the list of languages in the site\'s script does not end')
}

/** A language file with no text in it: every card and every word of the site stays English. */
const EMPTY_FILE = JSON.stringify({ birds: {}, bonuses: {}, goals: {}, other: {}, parameters: { 'Show bonus cards match symbols': { Value: false } } })

/** The code under which the build has the files of one of the twelve: its code today, which can be another than it had then. */
const filesOf = (code: string): string | undefined =>
  THE_TWELVE.some(language => language.code === code)
    ? SITE_LANGUAGES.find(language => language.code === code || language.formerly?.includes(code))?.code
    : undefined
const built = (folder: string, code: string) => readFileSync(join(SITE, 'assets', 'data', folder, `${code}.json`), 'utf8')
const flagOf = (code: string) => join(SITE, 'assets', 'icons', 'i18n', `${code}.webp`)

/**
 * Shows the build with `list` in the place of its list of languages, and answers the files of every
 * language of that list by one rule, whatever the site's own list holds today:
 *   - `files[code]` as its language file, where the test gives one;
 *   - for one of the twelve languages above, the build's language file as the language's workbook
 *     alone has it (workbook-only.ts), and the build's species links of that language;
 *   - for any other language a language file that holds no text, and the English species links,
 *     also where the site has come to have files under that code;
 *   - as the flag the picker asks for, the build's flag under that code or under the code the
 *     language has today, and the build's flag of English where the build has neither: a language
 *     that joins the site's list brings its own (test/languages.test.mjs), and a made-up one has none.
 *
 * Call it before the page is loaded. The answer says how often the list was put in: a test asks it
 * once the page is there (`await expect.poll(made.times).toBe(1)`), because a build whose script
 * holds the list in another form would otherwise be tested with its own languages.
 *
 * A test that shows the build under another name than the tests' own server's (the published
 * one, for the count: count-stand-in.ts) says where the build is really served (`served`, an
 * origin): the script is then asked there, and never at the name the page is shown under.
 */
export async function withLanguages(context: BrowserContext | Page, list: Language[], files: { [code: string]: string } = {}, served = '') {
  const opening = `[{code:${JSON.stringify(SITE_LANGUAGES[0].code)},name:`
  let times = 0
  await context.route(/\/wingsearch\/[^/?]+\.js(\?|$)/, async route => {
    const asked = new URL(route.request().url())
    const response = await fromOwnServer(route, served ? { url: served + asked.pathname + asked.search, maxRedirects: 0 } : undefined)
    if (!response) return
    const script = await response.text()
    const start = script.indexOf(opening)
    if (start < 0) return route.fulfill({ response, body: script })
    if (script.indexOf(opening, start + 1) >= 0) throw new Error(`${route.request().url()} holds the list of languages twice`)
    times++
    await route.fulfill({ response, body: script.slice(0, start) + JSON.stringify(list) + script.slice(endOfList(script, start)) })
  })
  const json = { contentType: 'application/json; charset=utf-8' }
  for (const { code } of list) {
    if (code === 'en') continue
    const has = filesOf(code)
    const file = files[code] ?? (has ? JSON.stringify(workbookOnly(JSON.parse(built('i18n', has)))) : EMPTY_FILE)
    const links = built('species', has ?? 'en')
    const flag = readFileSync([code, has ?? 'en', 'en'].map(flagOf).find(existsSync)!)
    await context.route(new RegExp(`/assets/data/i18n/${code}\\.json(\\?|$)`), route => route.fulfill({ ...json, body: file }))
    await context.route(new RegExp(`/assets/data/species/${code}\\.json(\\?|$)`), route => route.fulfill({ ...json, body: links }))
    await context.route(new RegExp(`/assets/icons/i18n/${code}\\.webp(\\?|$)`), route => route.fulfill({ contentType: 'image/webp', body: flag }))
  }
  return { times: () => times }
}

/** What a language file says of a card or of a word of the site: its texts, and who wrote those that are not printed. */
export interface Entry { [text: string]: unknown }

/** Entries to lay over a language file: cards by their id, the site's words by their English text. */
export interface FileChange {
  birds?: { [id: string]: Entry }
  bonuses?: { [id: string]: Entry }
  other?: { [english: string]: Entry | string }
}

/**
 * The build's language file of `code`, as the language's workbook alone has it (workbook-only.ts),
 * with `change` laid over it, entry by entry and field by field: a card's other texts stay what the
 * workbook has. A word of `other` can be written as its translation alone. For a language file that
 * says of exactly the texts a test names who wrote them (`m`, `c`), whatever the build's own file
 * says of its texts today.
 */
export function languageFile(code: string, change: FileChange): string {
  const file = workbookOnly(JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${code}.json`), 'utf8')))
  for (const sheet of ['birds', 'bonuses'] as const) {
    for (const [id, entry] of Object.entries(change[sheet] ?? {})) file[sheet][id] = { ...file[sheet][id], ...entry }
  }
  for (const [english, entry] of Object.entries(change.other ?? {})) {
    file.other[english] = { ...file.other[english], ...(typeof entry === 'string' ? { Translated: entry } : entry) }
  }
  return JSON.stringify(file)
}
