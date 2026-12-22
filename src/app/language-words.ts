import type { Phrases } from './phrase'

/**
 * The words of the language picker, of the first visit's line, of the note on a card's texts that
 * are not the printed edition's, of the button that suggests a better translation, of "English
 * original" under a translated ruling, and of the button that fetches every text of a language as
 * a spreadsheet.
 *
 * Each is a row of the `Other` sheets, which scripts/languages/add-strings.py adds from this file.
 * The file imports nothing but a type, which is gone before the file runs, so that the script and
 * the data tests can read it as it is; `satisfies Phrases` says that every string of the table is a
 * text handed to the lookup.
 *
 * A language's own name ("Deutsch", "English") is no text of the interface: it comes from the list
 * of languages and is the same in every language.
 */
export const LANGUAGE_WORDS = {
  picker: {
    /** The button's name for a screen reader; `{name}` is the name of the language in use. */
    name: 'Language: {name}',
    /** The panel's name. */
    panel: 'Language',
    find: 'Search languages',
    yours: 'Your languages',
    all: 'All languages',
    /** The tag of a language that is only partly there. */
    partly: 'partly translated',
    none: 'No language found.',
    /** The way to the page about helping with a language. */
    about: 'More about language support',
    close: 'Close',
  },
  firstVisit: {
    /** The page is in the browser's language by itself. Said in that language; `{language}` is its name. */
    shown: 'Shown in {language}, the language of your browser.',
    keep: 'Keep {language}',
    /** The page is English and offers the browser's language, where the list has no sentence of the language's own. */
    offered: 'This site is also in {language}, as a machine translation.',
  },
  note: {
    /** The mark's name for a screen reader, and the box's heading. */
    name: 'About this translation',
    /** What a text of a card is called in its row. */
    texts: {
      name: 'Name',
      power: 'Power text',
      flavor: 'Flavor text',
      note: 'Appendix entry',
      condition: 'Condition',
      explanation: 'Explanatory text',
      points: 'Points',
    },
    /** Where a text is from. */
    machine: 'machine translation',
    wikidata: 'the bird\'s usual name in this language, from Wikidata',
    players: 'translated by players ({name})',
    /** A visitor's own wording, sent with the form for a better translation; `{issue}` is the number of its issue. */
    visitor: 'a visitor\'s own wording (issue #{issue}), not from a published list',
    /** Under the rows: said where a machine translated one of the named texts. */
    byMachine: 'A machine translated the texts named here, not the publisher. They may be wrong. When in doubt, the English text counts.',
    /** Under the rows where no named text is a machine's. */
    notPublisher: 'The texts named here are not the publisher\'s. They may be wrong. When in doubt, the English text counts.',
    /** Where the card also has texts of the printed edition. */
    others: 'The other texts on this card are from the printed edition.',
    showEnglish: 'Show the English text',
    hideEnglish: 'Hide the English text',
  },
  /** The button that opens the form for a better translation. */
  suggest: 'Suggest a better translation',
  ruling: {
    /** The button under a translated ruling. */
    original: 'English original',
    /** Over the English text it opens. */
    official: 'Translated from the English ruling. The English text is the official one.',
    /** In the note beside a translated ruling: who translated it. */
    machine: 'It is shown here in a machine translation, which may be wrong.',
    players: 'It is shown here in a translation by players ({name}).',
    translated: 'It is shown here in translation.',
  },
  footer: {
    /** `{mark}` is drawn as the mark of a card's note. */
    // eslint-disable-next-line max-len
    sentence: 'Card names and texts come from the printed edition where one exists. Everything else is machine translation. Open a card: its {mark} says which texts.',
  },
  sheet: {
    /** The button that fetches the workbook of every text of the language the page is shown in. */
    all: 'All texts in this language as a spreadsheet',
    /** Under the button, where the workbook could not be had. */
    failed: 'The spreadsheet could not be fetched.',
  },
} satisfies Phrases
