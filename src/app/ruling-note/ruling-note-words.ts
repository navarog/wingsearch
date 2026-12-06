/**
 * The words of the note beside a ruling. Each is a row of the `Other` sheets, which
 * scripts/rulings/add-strings.py adds from this file; the file imports nothing, so that the script
 * and the data test can read it as it is.
 *
 * The sentences say no more than holds for every ruling they stand on. `summary` stands on all of
 * them. `model` stands only on a ruling that came with the rulings pipeline and whose text the
 * repository's records show a language model to have worded; `edited` only on a ruling that stood
 * before the pipeline and whose words the records show a model to have changed since
 * (scripts/rulings/drafted.py has the records). Neither says anything of the other rulings.
 */
export const NOTE_WORDS = {
  /** The mark's name for a screen reader. */
  name: 'About this text',
  /** The box's heading. */
  title: 'Summary',
  summary: 'This text is the site\'s summary of the ruling.',
  model: 'It was drafted with a language model.',
  edited: 'It was edited with a language model.',
  /** Before the link to a source that is an address. */
  original: 'The original',
  /** Before the name of a source that is a document. */
  source: 'Source',
}
