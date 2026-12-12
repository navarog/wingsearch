import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BrowserContext, Route } from '@playwright/test'

// A made-up language's texts of the part "The bird".
//
// No language of the site has texts of the part: a language gets them with a pages memory
// (i18n/tm/<code>.pages.jsonl), and the repository has none. So the language of the tests that show
// a part in another language is made up. Its pages memory is lines written here, one for a text of a
// bird's page as the repository's own builder lists them (scripts/i18n/pages.mjs --texts); the
// builders, run as the commands they are, make its language file and a file for each bird of it; and
// a test answers the requests for German's files with those. The language stands in no file of the
// repository and in no build.
//
// A made-up text is its English text with made-up words among its words, so that it is about a third
// longer, as a translation is, and holds letters of three alphabets: Latin letters with marks,
// Cyrillic letters with the ones Ukrainian adds, and Greek. What stands in a tag stays in its tag.

/** The language whose files the made-up ones are answered in the place of. */
export const IN_PLACE_OF = 'de'
/** The parameter of a language file that names the birds whose part has texts (scripts/i18n/pages.mjs). */
export const HAS_PAGES = 'Translated bird pages'
/** Who a place's name of the map's own data set is by, in a made-up memory. */
export const PLACES_BY = 'Natural Earth'

export const LETTERS = {
  latin: ['größer', 'später', 'über', 'weiß', 'Äste', 'Öl', 'Übung'],
  cyrillic: ['птах', 'їжак', 'єдність', 'ґанок', 'іній', 'жовтий', 'щука'],
  greek: ['πουλί', 'ωραία', 'άνθος', 'ψάρι', 'ήλιος'],
}
/** The alphabets the made-up texts hold letters of. */
export const ALPHABETS = Object.keys(LETTERS) as (keyof typeof LETTERS)[]
/**
 * The alphabets whose letters the site's own faces draw, in a statement of the part and in a heading
 * (bird-texts.spec.ts measures it). This is the one place that says which they are: a language whose
 * alphabet is not here has letters of the part that a font of the visitor's device draws.
 */
export const READY_ALPHABETS: (keyof typeof LETTERS)[] = ['latin', 'cyrillic', 'greek']
/**
 * Words in a script that no face of the site has. They stand in no made-up text. The test of the letters
 * sets them beside the alphabets' letters, so that its look is held to finding a letter that the device
 * draws now that every alphabet of the made-up texts is ready.
 */
export const NO_FACE = { armenian: ['թռչուն', 'ծառ'] }
const WORDS = [0, 1, 2, 3, 4, 5, 6].flatMap(k => [LETTERS.latin[k], LETTERS.cyrillic[k], LETTERS.greek[k % LETTERS.greek.length]])

/** A text of a bird's page that can have a line, as the builder lists it. */
export interface PageText {
  /** The name of the bird's files. */
  bird: string
  /** The English name of the bird's card. */
  card: string
  /** `page.` and the mark of the text's element. */
  kind: string
  /** What the element holds, written the one way a line has it. */
  en: string
}

/** A line of the made-up memory: the text, its translation and who made it. */
export interface MadeUpLine extends PageText {
  t: string
  from: 'machine' | 'community'
}

/**
 * The made-up translation of an English text: after every second word a made-up word, the `n`th of
 * the list and on from there. A tag is kept as it is, and so is what holds no letter.
 */
export function madeUpText(en: string, n: number): string {
  let at = n
  let words = 0
  return en.split(/(<[^<>]*>|&[a-z]+;)/).map(piece => /^(?:<|&[a-z]+;$)/.test(piece) ? piece : piece.replace(/[\p{L}\p{M}]+/gu, word =>
    ++words % 2 ? `${word} ${WORDS[at++ % WORDS.length]}` : word)).join('')
}

/** The texts of these birds' pages that can have a line, in the pages' order. */
export function pageTexts(birds: string[]): PageText[] {
  const ran = spawnSync(process.execPath, [join('scripts', 'i18n', 'pages.mjs'), '--texts', ...birds], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (ran.status !== 0) throw new Error(`the builder did not list the texts of ${birds.join(', ')}:\n${ran.stdout}${ran.stderr}`)
  return ran.stdout.split('\n').filter(Boolean).map(line => JSON.parse(line))
}

/** A marked text of a bird's page as the builder's reader finds it, and whether a line can be written for it there. */
export interface MarkedText {
  /** The mark of the text's element. */
  mark: string
  /** What the element holds, written the one way a line has it. */
  en: string
  /** Whether the text can have a line on this page: not the source's own words, a figure or a fixed word. */
  line: boolean
}

/** Every marked text of these birds' pages as the builder's reader finds it, in each page's order, by the name of the bird's files. */
export function markedTexts(birds: string[]): Map<string, MarkedText[]> {
  const ran = spawnSync(process.execPath, [join('scripts', 'i18n', 'pages.mjs'), '--marked', ...birds], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (ran.status !== 0) throw new Error(`the builder did not read the pages of ${birds.join(', ')}:\n${ran.stdout}${ran.stderr}`)
  return new Map(ran.stdout.split('\n').filter(Boolean).map(line => JSON.parse(line)).map(({ bird, texts }) => [bird, texts] as [string, MarkedText[]]))
}

export interface MadeUp {
  /** The made-up language's file, which names the birds that have texts. */
  language: string
  /** Each bird's file of texts, by the name of the bird's files. */
  files: Map<string, string>
  /** The lines of the memory. */
  lines: MadeUpLine[]
  /** The texts that were given no line. */
  rest: PageText[]
}

/**
 * The made-up language as the builders make it. Every text of `birds` has a line by a machine, but: a
 * place of the map, whose name is a line by people, and the texts `without` picks, which have none.
 */
export function madeUp(birds: string[], without: (text: PageText) => boolean = () => false): MadeUp {
  const machine = { from: 'machine' as const, by: 'a model', run: 'a run', glossary: 1 }
  const people = { from: 'community' as const, by: PLACES_BY, licence: 'public domain' }
  const lines: MadeUpLine[] = []
  const rest: PageText[] = []
  const seen = new Set<string>()
  pageTexts(birds).forEach((text, k) => {
    // A line is its bird's own (`ctx`): a plain line would be the text of every bird's page that has its English,
    // and the made-up language has texts of these birds alone.
    const key = `${text.kind}\u0000${text.en}\u0000${text.card}`
    if (without(text)) rest.push(text)
    else if (!seen.has(key)) lines.push({ ...text, t: madeUpText(text.en, k), from: text.kind === 'page.area' ? 'community' : 'machine' })
    seen.add(key)
  })
  const memoryOf = (header: object, rows: object[]) =>
    [{ tm: 1, site: 'wingsearch', language: 'zz', ...header }, ...rows].map(row => `${JSON.stringify(row)}\n`).join('')
  const folder = mkdtempSync(join(tmpdir(), 'bird-texts-'))
  try {
    const memories = join(folder, 'tm'), out = join(folder, 'out'), pages = join(folder, 'pages')
    mkdirSync(memories)
    writeFileSync(join(memories, 'zz.jsonl'), memoryOf({ parameters: { 'Show bonus cards match symbols': { Value: false } } }, []))
    writeFileSync(join(memories, 'zz.pages.jsonl'), memoryOf({ part: 'pages' },
      lines.map(({ kind, en, card, t, from }) => ({ kind, en, ctx: card, t, ...(from === 'machine' ? machine : people) }))))
    for (const [builder, to] of [['build.mjs', out], ['pages.mjs', pages]]) {
      const ran = spawnSync(process.execPath, [join('scripts', 'i18n', builder), 'zz', '--tm', memories, '--out', to], { encoding: 'utf8' })
      if (ran.status !== 0) throw new Error(`${builder} did not build the made-up language:\n${ran.stdout}${ran.stderr}`)
    }
    const files = new Map(readdirSync(join(pages, 'zz')).map(name =>
      [name.replace(/\.json$/, ''), readFileSync(join(pages, 'zz', name), 'utf8')] as [string, string]))
    return { language: readFileSync(join(out, 'zz.json'), 'utf8'), files, lines, rest }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

const LANGUAGE_FILE = `**/assets/data/i18n/${IN_PLACE_OF}.json`
/** A bird's file of texts in the language the made-up one stands in for. */
export const TEXTS_FILE = new RegExp(`/assets/data/bird-texts/${IN_PLACE_OF}/([a-z0-9-]+)\\.json$`)
/** Any bird's file of texts in any language. */
export const ANY_TEXTS_FILE = /\/assets\/data\/bird-texts\//

/**
 * A visitor who reads the site in the made-up language: the requests for German's language file and for
 * German's texts of a bird are answered with the made-up ones. `texts` answers the second in another
 * way, where a test holds a file back or has it fail. The language is the visitor's kept choice, but
 * where `kept` is false: a visitor who has not answered the cookie question has nothing kept, and the
 * test then names the language in the address.
 */
export async function reads(
  context: BrowserContext, baseURL: string, made: MadeUp, texts?: (route: Route, file: string | undefined) => unknown, kept = true,
) {
  const { hostname } = new URL(baseURL)
  await context.route(LANGUAGE_FILE, route => route.fulfill({ contentType: 'application/json', body: made.language }))
  await context.route(TEXTS_FILE, route => {
    const file = made.files.get(route.request().url().match(TEXTS_FILE)[1])
    if (texts) return texts(route, file)
    return file ? route.fulfill({ contentType: 'application/json', body: file }) : route.fulfill({ status: 404, body: '' })
  })
  if (kept) await context.addCookies([{ name: 'language', value: IN_PLACE_OF, domain: hostname, path: '/wingsearch' }])
}
