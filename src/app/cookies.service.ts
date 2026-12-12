import { Injectable } from '@angular/core'

@Injectable()
export class CookiesService {

  constructor() { }

  public deleteCookie(name: string) {
    this.setCookie(name, '', -1)
  }

  public getCookie(name: string) {
    return this.getCookies(name)[0] ?? ''
  }

  /**
   * Every value stored under `name`, most specific path first (the order the browser lists them).
   *
   * There can be more than one: a cookie written without a `path` lands on the directory of the
   * page it was written from, so one written on `/wingsearch/card/12` is stored under
   * `/wingsearch/card` and one written on the front page under `/wingsearch`.
   */
  public getCookies(name: string): string[] {
    const cookieName = `${name}=`
    return this.readDocumentCookie().split(';')
      .map(c => c.replace(/^\s+/g, ''))
      .filter(c => c.indexOf(cookieName) === 0)
      .map(c => c.substring(cookieName.length))
  }

  /**
   * Stores a preference the visitor has just set: a picked language, an expansion switched on or
   * off, a display. It is kept from the moment it is set. Nothing is written for a visitor who
   * sets nothing.
   *
   * Without a `path` the cookie is written on the folder the site is served from, so that every
   * page of the site reads it. A browser left to itself puts a cookie on the folder of the address
   * the page was loaded at: a language picked on a page that was loaded at a card's address then
   * lay on the folder of the cards, where the list's own address does not look. A copy on the
   * page's own folder is taken away first, because it would hide the site's from this page.
   * With a `path` or a `domain` the cookie is written exactly there.
   */
  public setCookie(name: string, value: string, expireDays: number, path: string = '', domain: string = '') {
    if (path || domain)
      return this.write(name, value, expireDays, path, domain)
    this.write(name, '', -1, '', '')
    this.write(name, value, expireDays, this.siteFolder(), '')
  }

  /**
   * The folder the site is served from, as a browser names the folder of a page loaded at the
   * site's own address: `/wingsearch` for `<base href="/wingsearch/">`, and `/` for a site at the root.
   */
  private siteFolder(): string {
    try {
      return new URL('.', document.baseURI).pathname.replace(/(.)\/$/, '$1')
    } catch {
      return '/'
    }
  }

  private write(name: string, value: string, expireDays: number, path: string, domain: string) {
    const d: Date = new Date()
    d.setTime(d.getTime() + expireDays * 24 * 60 * 60 * 1000)
    const expires = `expires=${d.toUTCString()}`
    const cpath = path ? `; path=${path}` : ''
    const cdomain = domain ? `; domain=${domain}` : ''
    try {
      document.cookie = `${name}=${value}; ${expires}${cpath}${cdomain}; SameSite=Lax`
    } catch {
      // A sandboxed document throws on cookie access instead of ignoring it. Nothing to store then.
    }
  }

  private readDocumentCookie(): string {
    try {
      return decodeURIComponent(document.cookie)
    } catch {
      return ''
    }
  }
}
