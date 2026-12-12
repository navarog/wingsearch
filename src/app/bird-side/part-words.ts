import type { PageForm } from '../count-families'
import type { Phrases } from '../phrase'

/**
 * The words the frame of the part about the bird writes into a part itself. A part's own words are
 * the build's: where nothing was found for a part, the page shows the part's heading and one fixed
 * line, and the frame adds the way to propose the part after that line.
 *
 * Each is a row of the `Other` sheets. The file imports nothing but types, which are gone before the
 * file runs, so that the data tests can read it as it is; `satisfies Phrases` says that every string
 * of the table is a text handed to the lookup.
 */
export const PART_WORDS = {
  /** The link under the fixed line of a part that is not written: it leads to the form such a part is proposed on. */
  propose: 'Propose this part',
  /** How that link's name ends for a screen reader, as the names of the page's other links to a form end. */
  opens: 'opens GitHub in a new tab',
} satisfies Phrases

/** The class of the link, by which the frame knows it for its own: it leads to a form and is no source of the part. */
export const PROPOSE_LINK = 'part-proposal-link'

/**
 * The form the link leads to, in the word the count without cookies has for it: the form that corrects
 * a page, as the line after the part leads to it. The link is made in code and has no template to say
 * the word in, so the frame says it when the link is pressed.
 */
export const PROPOSE_FORM = 'correct' satisfies PageForm
