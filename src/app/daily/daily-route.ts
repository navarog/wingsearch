import type { Phrases } from '../phrase'

/**
 * The puzzle's name. It is a name and not a sentence: the same in every language, so it is no row
 * of the translation sheets and nothing hands it to the translation. A sentence that holds it has
 * a place for it (`How to play {name}`), filled in after the translation.
 */
export const DAILY_NAME = 'Birdle'

/**
 * The address of Birdle: `/birdle`. People share it, so it does not change.
 * tools/card-pages writes the real page for it (`birdle.html`) with the title below.
 *
 * The files, the classes and the entry in the browser's storage were named when the puzzle had no
 * name and its address was `/daily`; they keep those names. That address was never public and
 * nothing is kept for it: it is answered as any address the site does not have.
 */
export const DAILY_PATH = 'birdle'

/**
 * The tab's title on the puzzle page. It names no bird. Like the list's title it is English in
 * every language: the Analytics tag reads the title, and one that followed the site's language
 * would tell it the language.
 */
export const DAILY_TITLE = 'Birdle – a daily Wingspan puzzle | Wingsearch'

/** Whether an address of the app, as the router writes it (`/birdle`), is the puzzle page. */
export const isDailyUrl = (url: string): boolean => new RegExp(`^/${DAILY_PATH}(?:[/?#]|$)`).test(url || '')

/**
 * The words the list page and the shell show for the puzzle beside its name. The page's own are
 * in `daily-words.ts`, which arrives with the page. `heading` is the line that says in plain words
 * what Birdle is; it was the puzzle's heading before the puzzle had a name.
 */
export const SHELL_WORDS = {
  heading: 'Guess today\'s bird',
  play: 'Play',
  failed: 'The puzzle could not be loaded.',
  retry: 'Try again',
} satisfies Phrases
