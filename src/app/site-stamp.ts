/**
 * The stamp of the build that the page's scripts are of: the build's day and minute in UTC and,
 * where the build knew it, the short id of the commit ("2026-12-13 17:24 UTC, be40cd5"). The page's
 * foot shows it as the version a visitor is on.
 *
 * Every script of package.json that builds the site hands it to the builder as the value of
 * `SITE_STAMP` (`ng build --define`, from tools/site-stamp.mjs), so it is in no file of the
 * repository and no file is changed once the build is written. The development server and the
 * specs build without it, and say so.
 */
declare const SITE_STAMP: string | undefined

/** What a build without a stamp says of itself: the development server's, and the one the specs run in. */
export const NO_STAMP = 'dev'

export const SITE_BUILD: string = typeof SITE_STAMP === 'string' && SITE_STAMP ? SITE_STAMP : NO_STAMP
