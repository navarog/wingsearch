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

  it('has no way to ask whether a question was answered', () => {
    expect('hasConsent' in cookies).toBe(false)
  })
})
