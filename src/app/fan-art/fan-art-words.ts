// The words of the "Fan art" part of a bird's page that are not written in its template, and the
// address of the form a player sends a picture with.
//
// This file imports nothing, on purpose: the tests that run under `node --test` read it as it stands,
// to hold the pages written at build time (tools/card-pages) and the language files to it.

/**
 * What a player's picture can come under, by the record's word (the two choices of the form, as
 * `scripts/bird-art` writes them into a record), and what a credit shows for each.
 * `CC-BY-4.0` is a licence: the credit shows its name, which leads to the licence's own page.
 * `Wingsearch-only` is no licence. It is the artist's permission for this site alone, so a credit
 * prints no licence's name for it and says `PERMISSION_CREDIT` in that place.
 */
export const LICENCES: Record<string, { name: string, href: string } | null> = {
  'CC-BY-4.0': { name: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' },
  'Wingsearch-only': null,
}

/** What a credit says where the artist gave this site a permission and nobody a licence. A key of the `Other` sheet. */
export const PERMISSION_CREDIT = 'The picture is the artist\'s own and is used with permission'

/** Who helped Robbie, and where the site's credit has always linked the name to. */
export const ROBBIE_HELPER = { name: 'nightpool', href: 'https://github.com/nightpool' }

// ---- the sentences with a place in them ----

// The sentences of the part that have a place in them: keys of the `Other` translation sheet, like the
// part's other words, which its template hands over as they stand. A name in braces is a place: what
// stands there is put in after the translation, so a language can have it wherever its grammar wants it.
export const PICTURE_TEXT = '{bird}, fan art by {artist}'
export const ROBBIE_CREDIT = 'Drawn by Robbie with the help from {name}'
export const PLAYER_CREDIT = 'By {artist}'

const places = (text: string): string[] => text.match(/\{[a-z]+\}/g) ?? []

/**
 * A sentence with its places, in the visitor's language: the translation when it still has every
 * place of the English sentence exactly once, the English sentence otherwise. A translation that
 * lost a place would lose a name.
 */
export const withPlaces = (english: string, translated: string): string =>
  places(english).every(place => translated.split(place).length === 2) ? translated : english

/**
 * A sentence with each of its places filled in. In one pass: what is put in is not read again, so
 * a name that holds a place's name stays the name it is.
 */
export const filled = (english: string, translated: string, values: Record<string, string>): string =>
  withPlaces(english, translated).replace(/\{([a-z]+)\}/g, (place, name) => Object.hasOwn(values, name) ? values[name] : place)

/**
 * The words before and after a sentence's one place, where what stands in the place is a link or a
 * name set apart and so cannot be part of the text.
 */
export const around = (english: string, translated: string): [string, string] => {
  const [before, after] = withPlaces(english, translated).split(places(english)[0])
  return [before, after]
}

// ---- the way to send a picture ----

/** The issue form a picture is sent with: `.github/ISSUE_TEMPLATE/bird-art.yml` of the site's repository. */
export const SUBMIT_FORM = 'https://github.com/navarog/wingsearch/issues/new'
export const SUBMIT_TEMPLATE = 'bird-art.yml'
/** What the issue's title begins with. */
export const SUBMIT_TITLE = 'Bird art: '

// Every character but letters, digits and `-._~` as a percent escape: `encodeURIComponent` leaves
// `!'()*` as they are, and an apostrophe is in 39 of the birds' names.
const escaped = (text: string): string =>
  encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())

/**
 * The address that opens the form for one bird, with the bird's name and the card's id filled in:
 * `title` is the issue's title, `bird` and `card` are the ids of the form's two fields.
 * It holds the card and nothing of the visitor: not their language, their settings or the page they are on.
 */
export const submitArtUrl = (englishName: string, id: number): string =>
  `${SUBMIT_FORM}?template=${escaped(SUBMIT_TEMPLATE)}&title=${escaped(SUBMIT_TITLE + englishName)}`
    + `&bird=${escaped(englishName)}&card=${escaped(String(id))}`
