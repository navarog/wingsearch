import { Injectable } from '@angular/core'

@Injectable()
export class CookiesService {

  constructor() { }

  public deleteCookie(name, ignoreConsent = false) {
    this.setCookie(name, '', -1, ignoreConsent)
  }

  public getCookie(name: string) {
    return this.getCookies(name)[0] ?? ''
  }

  /**
   * Every value stored under `name`, most specific path first (the order the browser lists them).
   *
   * There can be more than one: a cookie written without a `path` lands on the directory of the
   * page it was written from, so a banner answered on `/wingsearch/card/12` stored its cookie
   * under `/wingsearch/card` and one answered on the front page under `/wingsearch`.
   */
  public getCookies(name: string): string[] {
    const cookieName = `${name}=`
    return this.readDocumentCookie().split(';')
      .map(c => c.replace(/^\s+/g, ''))
      .filter(c => c.indexOf(cookieName) === 0)
      .map(c => c.substring(cookieName.length))
  }

  public setCookie(name: string, value: string, expireDays: number, ignoreConsent = false, path: string = '', domain: string = '') {
    if (!ignoreConsent && !this.hasConsent()) return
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

  /**
   * Whether the visitor has answered the cookie banner, either way, so preferences (language,
   * expansions, asset pack) may be remembered. This is deliberately not the analytics decision:
   * a visitor who declines analytics still gets their filter settings saved, as the banner says.
   * `'1'` is what the old one-button banner stored; see AnalyticsService for what it means there.
   */
  public hasConsent(): boolean {
    return this.getCookies('consent').some(v => v === '1' || v === 'granted' || v === 'denied')
  }

  private readDocumentCookie(): string {
    try {
      return decodeURIComponent(document.cookie)
    } catch {
      return ''
    }
  }
}
