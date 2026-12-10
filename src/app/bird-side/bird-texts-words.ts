import type { Phrases } from '../phrase'

/**
 * The sentences of the note on a part about the bird that is shown in a machine's translation: the
 * box behind the small mark at the part's head. The mark's name and the two buttons of the box are
 * the words of the note on a card's texts (`LANGUAGE_WORDS` in language-words.ts).
 *
 * Each is a row of the `Other` sheets, which scripts/bird-side/add-strings.py adds from this file.
 * The file imports nothing but a type, which is gone before the file runs, so that the script and
 * the data tests can read it as it is; `satisfies Phrases` says that every string of the table is a
 * text handed to the lookup.
 */
export const BIRD_TEXTS_WORDS = {
  /** What the translated texts are, and what in them no machine wrote. */
  machine: 'A machine translated these texts about the bird. They may be wrong. Names, quoted words and figures are the sources\' own.',
  /** Said where the part shows texts in the language and texts in English. */
  rest: 'Texts not yet translated are shown in English.',
  /** What was checked against what. */
  checked: 'The English texts were checked against their sources; the translation was checked against the English only, by machines.',
} satisfies Phrases

/** The part's name, as the form for a better translation is told it: the part's own first word on every page. */
export const PART_NAME = 'The bird'
