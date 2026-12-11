/**
 * The texts of a part about the bird, and their translations.
 *
 * A part is English: it was made, read and passed where its sources are, and no word of it is
 * changed here. A language can have translations of its texts beside it, built by
 * `scripts/i18n/pages.mjs` from the language's pages memory into a file for each bird
 * (`assets/data/bird-texts/<language>/<bird>.json`). A translation is found by the English text it was
 * made from, as that text stands in the part today, and is shown in that text's place and nowhere
 * else: a statement that was reworded is shown in English until its translation has followed.
 *
 * This file reads a drawn part the way the builder reads a part's markup (`textsOf` there), and
 * holds a translation to the rule the builder holds it to (`unfitText` there), because the file is
 * data. The two are held to one list of examples, `bird-texts.fixture.json`.
 */
import { fits } from '../ruling-texts.service'

/** The marks of a text that can have a translation (`MARKS` in scripts/i18n/pages.mjs). */
export const TEXT_MARKS = [
  'fact', 'label', 'source', 'credit', 'whose', 'conv', 'numlabel', 'area', 'frame', 'mapnote', 'looked', 'wd', 'wikidata'
]
/** The marks of the source's own words, which are shown as they were written in every language (`NEVER.marks` there). */
export const NEVER_MARKS = ['passage', 'licence', 'card']
/** The elements a text can hold (`INLINE` there). An element that holds any other is no text. */
export const INLINE = ['b', 'i', 'small']

const EVERY_MARK = [...TEXT_MARKS, ...NEVER_MARKS]
const TAG = /<[^<>]*>/g

/** A translated text: the text, and who translated it where it is not a publisher. */
export interface TranslatedText {
  t: string
  /** A machine translated it. */
  m?: true
  /** People translated it: their credit. */
  c?: string
}

/** `assets/data/bird-texts/<language>/<bird>.json`: a bird's texts in a language, by their mark and their English text. */
export interface BirdTextsFile {
  /** The bird's scientific name. */
  bird: string
  /** How many texts of the part that can have a translation have none. */
  rest: number
  texts: { [mark: string]: { [english: string]: TranslatedText } }
}

/** A bird's texts in a language, as the part reads them. */
export interface BirdTextsRead {
  language: string
  rest: number
  texts: ReadonlyMap<string, ReadonlyMap<string, TranslatedText>>
}

/** A text of a drawn part: its element, its mark, and what the element holds, written the one way. */
export interface PartText {
  element: Element
  mark: string
  english: string
}

const asText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const asValue = (text: string) => asText(text).replace(/"/g, '&quot;')

/**
 * What an element holds, written the one way a line of a pages memory has it: the text with `&`, `<`
 * and `>` as `&amp;`, `&lt;` and `&gt;`, and each element inside it as its tag, with its attributes in
 * their order, and its end.
 */
export function markupOf(element: Element): string {
  return Array.from(element.childNodes).map(node => {
    if (node.nodeType === Node.TEXT_NODE)
      return asText((node as Text).data)
    if (node.nodeType !== Node.ELEMENT_NODE)
      return ''
    const inner = node as Element
    const attributes = Array.from(inner.attributes).map(attribute => ` ${attribute.name}="${asValue(attribute.value)}"`).join('')
    return `<${inner.localName}${attributes}>${markupOf(inner)}</${inner.localName}>`
  }).join('')
}

const marksOf = (element: Element): string[] => Array.from(element.attributes)
  .filter(attribute => attribute.name.startsWith('data-') && EVERY_MARK.includes(attribute.name.slice('data-'.length)))
  .map(attribute => attribute.name.slice('data-'.length))

/**
 * The texts of a part that is about to be drawn, in its order: each element that carries one mark of
 * a text and holds nothing but text and what makes a part of it small, bold or slanted.
 */
export function textsIn(nodes: ParentNode): PartText[] {
  const texts: PartText[] = []
  for (const element of Array.from(nodes.querySelectorAll('*'))) {
    const marks = marksOf(element)
    if (marks.length !== 1 || element.localName === 'svg')
      continue
    const inside = Array.from(element.querySelectorAll('*'))
    if (inside.some(inner => !INLINE.includes(inner.localName) || marksOf(inner).length))
      continue
    const english = markupOf(element)
    if (english.trim())
      texts.push({ element, mark: marks[0], english })
  }
  return texts
}

/**
 * Whether a translation may be shown in the place of its English text: it has the tags of its
 * English text and no other, each as often, opened and closed in turn, no `<` that is no part of such
 * a tag, and no symbol its English text does not have. The builder's rule (`unfitText` in
 * scripts/i18n/pages.mjs), looked at again here.
 */
export function fitsText(english: string, translation: string): boolean {
  if (!fits(english, translation))
    return false
  const tags = (text: string) => (text.match(TAG) ?? []).sort().join('\u0000')
  if (tags(english) !== tags(translation))
    return false
  const open: string[] = []
  for (const tag of translation.match(TAG) ?? []) {
    const name = tag.match(/^<\/?([A-Za-z0-9-]*)/)[1]
    if (!tag.startsWith('</'))
      open.push(name)
    else if (open.pop() !== name)
      return false
  }
  return !open.length
}

/** A bird's file as the part reads it. What is no translated text is left out: the file is data. */
export function readTexts(language: string, file: BirdTextsFile | null | undefined): BirdTextsRead {
  const parts = file?.texts && typeof file.texts === 'object' ? file.texts : {}
  const texts = new Map(Object.entries(parts)
    .filter(([mark, rows]) => TEXT_MARKS.includes(mark) && rows && typeof rows === 'object')
    .map(([mark, rows]): [string, ReadonlyMap<string, TranslatedText>] => [mark, new Map(Object.entries(rows)
      .filter(([, row]) => typeof row?.t === 'string' && !!row.t.trim()))]))
  return { language, rest: Number(file?.rest) > 0 ? Number(file.rest) : 0, texts }
}
