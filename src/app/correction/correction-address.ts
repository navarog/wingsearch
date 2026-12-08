// The address of the form for a better translation: a new issue of the site's repository, with the
// form's fields filled from what the reader was looking at (.github/ISSUE_TEMPLATE/translation.yml;
// GitHub fills a form's fields from the address by their ids). Plain functions that import nothing,
// so that the data test can read this file as it is (test/translation-form.test.mjs).
//
// The address is put together when the button is pressed and is never an element's: a tag that
// reports the address of a clicked link would be told the language, the card and the text with it
// (correction.component.ts).

/** Where a new issue of the repository is opened. */
export const CORRECTION_ISSUES = 'https://github.com/navarog/wingsearch/issues/new'
/** The form's file in the repository. */
export const CORRECTION_FORM = 'translation.yml'
/**
 * The text as it is shown is handed over only while the whole address is shorter than this: a long
 * ruling in a script that takes many bytes a letter would make an address that a browser or the
 * server cuts off.
 */
export const ADDRESS_LIMIT = 2000

/** What the form is told. Every part but the language may be left out. */
export interface Correction {
  /** The language's code. */
  language: string
  /** What the card, or the ruling, is called in English: the issue's title after the language. */
  title?: string
  /** The card's id, or the ruling's (`ruling 20201003`). */
  card?: string | number
  /** Which text of it. */
  field?: string
  /** The text as the site shows it. */
  current?: string
}

// Every character but letters, digits and `-._~` as a percent escape: `encodeURIComponent` leaves
// `!'()*` as they are, and an apostrophe is in many of the birds' names.
const escaped = (text: string): string =>
  encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())

/**
 * The address of a new issue with the form's fields filled: `template` and `title` are GitHub's
 * own, every other name is the id of a field of the form.
 */
export function correctionAddress({ language, title = '', card = '', field = '', current = '' }: Correction): string {
  const address = (withCurrent: boolean) => [
    ['template', CORRECTION_FORM],
    ['title', `[${language}] ${title}`.trim()],
    ['language', language],
    ['card', String(card)],
    ['field', field],
    ['current', withCurrent ? current : ''],
  ].filter(([name, value]) => name === 'template' || name === 'title' || name === 'language' || value !== '')
    .map(([name, value]) => `${name}=${escaped(value)}`).join('&')
  const whole = `${CORRECTION_ISSUES}?${address(true)}`
  return whole.length < ADDRESS_LIMIT ? whole : `${CORRECTION_ISSUES}?${address(false)}`
}

// A text without its markup, as a reader sees it: a ruling's links and its bold and italic words are tags.
const plain = (text: string): string => text.replace(/<[^<>]*>/g, '').replace(/\s+/g, ' ').trim()

/**
 * What the form is told of a ruling that is shown in translation. A ruling's id can stand on
 * several texts (a ruling filed under several cards, in each card's words), so the form is told
 * which text by the first words of the English one, and the translation as it is read.
 */
export function rulingCorrection(language: string, id: string, english: string, translation: string): Correction {
  return { language, title: `Ruling ${id}`, card: `ruling ${id}`, field: beginning(english), current: plain(translation) }
}

/** The first words of a text, without its markup: enough to tell one text of a ruling from another. */
export function beginning(text: string, most = 60): string {
  const words = plain(text)
  if (words.length <= most)
    return words
  const cut = words.slice(0, most + 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), most / 2)).trim()}…`
}
