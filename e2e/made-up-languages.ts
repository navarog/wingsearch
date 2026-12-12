import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'
import { fromOwnServer } from './own-server'

// The site's list of languages is i18n/languages.json, which the build puts into its script. The
// picker is made for sixty languages and more, and a first visit goes by what a language's entry
// says of it (`state`, `edition`, `read`, `offer`), and the list of today has twelve languages, none
// of which has shipped but English. So these tests bring a list of their own.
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
 * A list of 72 languages: the site's twelve as they are, and sixty more that are only listed.
 * `change` says something else of a language, by its code (`{ de: { state: 'shipped' } }`), and a
 * code that is not in the list joins it.
 */
export function manyLanguages(change: { [code: string]: Partial<Language> } = {}): Language[] {
  const list = [...SITE_LANGUAGES, ...MORE.filter(code => !SITE_LANGUAGES.some(language => language.code === code)).map(code => languageOf(code))]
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

/**
 * Shows the build with `list` in the place of its list of languages. A language the build has no
 * files for is answered with `files[code]` as its language file, or with one that holds no text,
 * with the English species links, and with the build's flag of English in the place of the flag
 * the picker asks for: a language that joins the site's list brings its own (test/languages.test.mjs),
 * and a made-up one has none.
 *
 * Call it before the page is loaded. The answer says how often the list was put in: a test asks it
 * once the page is there (`await expect.poll(made.times).toBe(1)`), because a build whose script
 * holds the list in another form would otherwise be tested with its own twelve languages.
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
  const has = (code: string) => SITE_LANGUAGES.some(language => language.code === code)
  for (const { code } of list) {
    if (code in files || !has(code)) {
      await context.route(new RegExp(`/assets/data/i18n/${code}\\.json(\\?|$)`), route =>
        route.fulfill({ contentType: 'application/json; charset=utf-8', body: files[code] ?? EMPTY_FILE }))
    }
    if (!has(code)) {
      await context.route(new RegExp(`/assets/data/species/${code}\\.json(\\?|$)`), route =>
        route.fulfill({ contentType: 'application/json; charset=utf-8', body: readFileSync(join(SITE, 'assets', 'data', 'species', 'en.json'), 'utf8') }))
      await context.route(new RegExp(`/assets/icons/i18n/${code}\\.webp(\\?|$)`), route =>
        route.fulfill({ contentType: 'image/webp', body: readFileSync(join(SITE, 'assets', 'icons', 'i18n', 'en.webp')) }))
    }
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
 * The build's language file of `code` with `change` laid over it, entry by entry and field by
 * field: a card's other texts stay what the build has. A word of `other` can be written as its
 * translation alone. For a language file that says of some texts who wrote them (`m`, `c`), which
 * no file of the build does.
 */
export function languageFile(code: string, change: FileChange): string {
  const file = JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${code}.json`), 'utf8'))
  for (const sheet of ['birds', 'bonuses'] as const) {
    for (const [id, entry] of Object.entries(change[sheet] ?? {})) file[sheet][id] = { ...file[sheet][id], ...entry }
  }
  for (const [english, entry] of Object.entries(change.other ?? {})) {
    file.other[english] = { ...file.other[english], ...(typeof entry === 'string' ? { Translated: entry } : entry) }
  }
  return JSON.stringify(file)
}
