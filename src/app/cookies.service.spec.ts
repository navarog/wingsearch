import { CookiesService } from './cookies.service'

// A preference is stored from the moment the visitor sets it. Until December 2026 nothing was
// written before the visitor had answered a cookie question; the site asks none now. These run
// against the test browser's real `document.cookie`.
describe('CookiesService', () => {
  const expire = (name: string) => document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  const clearCookies = () => {
    for (const name of document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(Boolean))
      expire(name)
  }
  let cookies: CookiesService

  beforeEach(() => {
    clearCookies()
    cookies = new CookiesService()
  })
  afterEach(clearCookies)

  it('stores a preference in a browser that holds nothing else: nothing is asked first', () => {
    expect(document.cookie).toBe('')

    cookies.setCookie('language', 'de', 180, '/')

    expect(document.cookie).toBe('language=de')
    expect(cookies.getCookie('language')).toBe('de')
  })

  it('stores each preference by itself, and reads back what was stored', () => {
    cookies.setCookie('language', 'de', 180, '/')
    cookies.setCookie('expansion.asia', '0', 365, '/')
    cookies.setCookie('assetPack', 'silhouette', 180, '/')

    expect(cookies.getCookie('language')).toBe('de')
    expect(cookies.getCookie('expansion.asia')).toBe('0')
    expect(cookies.getCookie('assetPack')).toBe('silhouette')
    expect(cookies.getCookie('expansion.core')).toBe('')
  })

  it('writes nothing by being asked for a cookie', () => {
    expect(cookies.getCookie('language')).toBe('')
    expect(cookies.getCookies('expansion.core')).toEqual([])

    expect(document.cookie).toBe('')
  })

  it('takes a stored preference away again', () => {
    cookies.setCookie('assetPack', 'robbie', 180)
    expect(cookies.getCookie('assetPack')).toBe('robbie')

    cookies.deleteCookie('assetPack')

    expect(cookies.getCookie('assetPack')).toBe('')
  })

  // A browser left to itself puts a cookie on the folder of the address the page was loaded at, so
  // a pick made on a page that was loaded at a card's address lay where the list's own address
  // does not look. The specs' own page is at the root of its host, where the two folders are one,
  // so these two write down what the service hands the browser.
  describe('where a preference is written', () => {
    let written: string[]
    const runsOut = (cookie: string) => new Date(/expires=([^;]+)/.exec(cookie)[1]).getTime()
    const days = (cookie: string) => Math.round((runsOut(cookie) - Date.now()) / (24 * 60 * 60 * 1000))

    beforeEach(() => {
      written = []
      spyOnProperty(document, 'cookie', 'set').and.callFake((cookie: string) => { written.push(cookie) })
    })

    it('is the folder the site is served from, and a copy on the page\'s own folder is taken away first', () => {
      spyOnProperty(document, 'baseURI', 'get').and.returnValue('https://navarog.github.io/wingsearch/')

      cookies.setCookie('language', 'de', 180)

      expect(written.length).toBe(2)
      expect(written[0]).toMatch(/^language=; expires=[^;]+; SameSite=Lax$/)
      expect(runsOut(written[0])).toBeLessThan(Date.now())
      expect(written[1]).toMatch(/^language=de; expires=[^;]+; path=\/wingsearch; SameSite=Lax$/)
      expect(days(written[1])).toBe(180)
    })

    it('is the root for a site that is served from the root', () => {
      spyOnProperty(document, 'baseURI', 'get').and.returnValue('http://localhost:4200/')

      cookies.setCookie('expansion.asia', '0', 365)

      expect(written[1]).toMatch(/^expansion\.asia=0; expires=[^;]+; path=\/; SameSite=Lax$/)
      expect(days(written[1])).toBe(365)
    })

    it('is exactly the folder or the host that is named, with nothing taken away beside it', () => {
      spyOnProperty(document, 'baseURI', 'get').and.returnValue('https://navarog.github.io/wingsearch/')

      cookies.setCookie('consent', '', -1, '/wingsearch/card')
      cookies.setCookie('_ga', '', -1, '/', '.navarog.github.io')

      expect(written.length).toBe(2)
      expect(written[0]).toMatch(/^consent=; expires=[^;]+; path=\/wingsearch\/card; SameSite=Lax$/)
      expect(written[1]).toMatch(/^_ga=; expires=[^;]+; path=\/; domain=\.navarog\.github\.io; SameSite=Lax$/)
    })

    it('is both folders for a preference that is taken away: the page\'s own and the site\'s', () => {
      spyOnProperty(document, 'baseURI', 'get').and.returnValue('https://navarog.github.io/wingsearch/')

      cookies.deleteCookie('assetPack')

      expect(written.length).toBe(2)
      expect(written[0]).toMatch(/^assetPack=; expires=[^;]+; SameSite=Lax$/)
      expect(written[1]).toMatch(/^assetPack=; expires=[^;]+; path=\/wingsearch; SameSite=Lax$/)
      expect(written.every(cookie => runsOut(cookie) < Date.now())).toBe(true)
    })
  })

  it('has no way to ask whether a question was answered', () => {
    expect('hasConsent' in cookies).toBe(false)
  })
})
