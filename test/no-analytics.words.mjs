// What Google Analytics goes by in a file: a host of Google's, the names of its tag on a page, and
// the id of a property. Two tests read files for them and hold the files to having none:
// test/no-analytics.test.mjs what the site is built from, and tools/card-pages/no-analytics.test.mjs
// a build.

/**
 * A host of Google's that a page can ask: the tag's own, the hosts a tag reports to, and the ones
 * fonts and other files are served from. A dot may be written as a pattern writes it (`\.`).
 * A name with `google` in it on another host is none (`github.com/googlefonts/…`).
 */
export const GOOGLE_HOST = /(?<![a-z0-9-])(?:[a-z0-9-]+\\?\.)*(?:google(?:-analytics|tagmanager|apis|syndication|adservices|usercontent)?\\?\.(?:com|net)|gstatic\\?\.com|doubleclick\\?\.net)(?![a-z0-9-])/gi

/** The names the tag goes by on a page: its function, the list it reads, and what the tags before it left on the window. */
export const TAG = /\bgtag\b|\bdataLayer\b|\bGoogleAnalyticsObject\b|\bgoogle_tag_manager\b/g

/** The id of a property, of a container or of an account of the tag's, by its shape. */
export const TAG_ID = /\bG-[A-Z0-9]{10}\b|\bUA-\d{4,10}-\d{1,4}\b|\bGTM-[A-Z0-9]{5,8}\b|\bAW-\d{8,12}\b/g

/** What a text holds of the three, as `kind: what was found`, each thing once. */
export function found(text) {
  const of = (pattern, kind) => [...new Set(text.match(pattern) ?? [])].map(what => `${kind}: ${what}`)
  return [...of(GOOGLE_HOST, 'a host of Google'), ...of(TAG, 'the tag'), ...of(TAG_ID, 'an id')]
}

/** Files that are no text: pictures, fonts, workbooks. */
export const NO_TEXT = /\.(webp|png|jpe?g|gif|ico|woff2?|ttf|otf|xlsx|pdf|zip|gz)$/i
