/**
 * The address of "Guess today's bird": `/daily`. People share it, so it does not change.
 * tools/card-pages writes the real page for it (`daily.html`) with the title below.
 */
export const DAILY_PATH = 'daily'

/** The tab's title on the puzzle page. It names no bird. */
export const DAILY_TITLE = 'Guess today\'s bird – a daily Wingspan puzzle | Wingsearch'

/** Whether an address of the app, as the router writes it (`/daily`), is the puzzle page. */
export const isDailyUrl = (url: string): boolean => new RegExp(`^/${DAILY_PATH}(?:[/?#]|$)`).test(url || '')

/**
 * The words the list page and the shell show for the puzzle. The page's own are in
 * `daily-words.ts`, which arrives with the page.
 */
export const SHELL_WORDS = {
  heading: 'Guess today\'s bird',
  play: 'Play',
  failed: 'The puzzle could not be loaded.',
  retry: 'Try again',
}
