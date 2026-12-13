import { DOCUMENT } from '@angular/common'
import { Injectable, inject } from '@angular/core'
import { CookiesService } from './cookies.service'

/**
 * The cookie that held the answer to the cookie question, which the site asked until December 2026:
 * `granted` or `denied`, or `1` from the one-button banner before that.
 */
export const ANSWER = 'consent'

/**
 * The cookies Google's tag wrote while the site used Google Analytics, for a visitor who had
 * accepted: `_ga`, `_ga_<id>`, and the `_gid` and `_gat…` of the tag before it. They are what
 * "Decline" removed.
 */
export const TAG_COOKIES = /^_ga($|_)|^_gid$|^_gat/

/**
 * Removes from a returning visitor's browser what the site no longer uses: the stored answer to the
 * cookie question, and the cookies Google Analytics left. Asked on 12 Dec 2026: Google Analytics
 * left the site, and the question with it.
 *
 * It runs when the app starts, looks at the cookies the page can see and removes what it finds.
 * It keeps no mark that it has run: once the cookies are gone it finds nothing. No preference and
 * nothing of Birdle is touched.
 *
 * - **The answer** lies on the folder the site is served from, where the question wrote it. The
 *   banner before the question wrote it without a path, so a copy can lie on the folder of the
 *   page it was answered on: the site's own folder, or the folder of a card's address
 *   (`…/card`). An answer the page can see is removed from each of them. A page reads the cookies
 *   of the address it was loaded at, so from any page but a card's the folder of a card's address
 *   is out of sight, and a cookie has to be named with its path to be removed: there one cookie
 *   that has already run out is written to that folder at every start, which removes a copy that
 *   lies there and stores nothing where none does.
 * - **Google's cookies** lie on the path `/` of the host, where its tag wrote them, for the host
 *   itself or for the host with a dot before it. That path is every site's on this host, not this
 *   site's alone.
 *
 * The answer was kept for 180 days and Google's cookies for as long as its tag gave them (two years,
 * not checked): after 12 Dec 2028 no browser holds one that this could find, and it can go. The
 * answer's half can go after 10 June 2027. (A browser whose service worker still shows the page
 * from before can be given an answer, or Google's cookies, once more on that one load. What is
 * left after those days lies there until it runs out, and nothing reads it.)
 */
@Injectable({ providedIn: 'root' })
export class LeftBehind {
  private document = inject(DOCUMENT)
  private cookies = inject(CookiesService)

  clear() {
    const names = this.names()
    for (const path of this.answerFolders(names.includes(ANSWER)))
      this.cookies.setCookie(ANSWER, '', -1, path)
    const host = this.document.location?.hostname || ''
    for (const name of new Set(names.filter(name => TAG_COOKIES.test(name))))
      for (const domain of ['', host, `.${host}`])
        this.cookies.setCookie(name, '', -1, '/', domain)
  }

  /**
   * The folders to remove the answer from. `seen` says that the page can see one: then every
   * folder it can lie on, the page's own among them (the empty path). Otherwise only the folder
   * of a card's address, and only from a page that cannot look into it.
   */
  private answerFolders(seen: boolean): string[] {
    const base = this.basePath()
    const card = `${base}card`
    if (seen)
      return [...new Set(['', base, base.replace(/(.)\/$/, '$1'), card])]
    return this.pagePath().startsWith(`${card}/`) ? [] : [card]
  }

  /** The names of the cookies the page can see. */
  private names(): string[] {
    try {
      return this.document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(Boolean)
    } catch {
      // A sandboxed document throws on cookie access: nothing to look at, and nothing to remove.
      return []
    }
  }

  /** The folder the site is served from, as `<base href>` names it: `/wingsearch/`. */
  private basePath(): string {
    try {
      return new URL('.', this.document.baseURI).pathname
    } catch {
      return '/'
    }
  }

  private pagePath(): string {
    return this.document.location?.pathname || '/'
  }
}
