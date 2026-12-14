import { DOCUMENT } from '@angular/common'
import { TestBed } from '@angular/core/testing'
import { CookiesService } from './cookies.service'
import { STORAGE_KEY } from './daily/daily-progress'
import { ANSWER, LeftBehind, TAG_COOKIES } from './left-behind'
import { KEPT_KEY } from './new-version/new-version.service'

// What the site removes from a returning visitor's browser when it starts: the stored answer to
// the cookie question it asked until December 2026, and the cookies Google Analytics left there.
// The first part runs against the test browser's real `document.cookie`, as the specs of the
// preferences do: the specs' page is at the root of its server, so the folder the site is served
// from is `/` here, and a page can only read the cookies of the address it was loaded at. The
// second part hands the service a page at an address of the published site, and holds it to the
// folders and the hosts it names; the browser tests (e2e/returning-visitor.spec.ts) read every
// folder of a browser that the built site was loaded in.
describe('LeftBehind', () => {
  const expire = (name: string) => document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  const names = () => document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(Boolean)
  const clearCookies = () => names().forEach(name => expire(name))
  /** What the browser holds, as a visit before this one left it. */
  const keep = (name: string, value: string) => document.cookie = `${name}=${value}; path=/`
  /** Everything the browser keeps for the page besides cookies, by name. */
  const stores = () => ({ local: Object.keys(localStorage).sort(), session: Object.keys(sessionStorage).sort() })

  describe('in the browser', () => {
    let cookies: CookiesService
    let written: jasmine.Spy

    const start = () => {
      TestBed.resetTestingModule()
      TestBed.configureTestingModule({ providers: [CookiesService] })
      cookies = TestBed.inject(CookiesService)
      written = spyOn(cookies, 'setCookie').and.callThrough()
      TestBed.inject(LeftBehind).clear()
    }

    beforeEach(clearCookies)
    afterEach(clearCookies)
    afterEach(() => localStorage.removeItem(STORAGE_KEY))
    afterEach(() => sessionStorage.removeItem(KEPT_KEY))

    for (const answer of ['granted', 'denied', '1'])
      it(`removes the answer to the cookie question, whatever it was (${answer})`, () => {
        keep(ANSWER, answer)
        expect(names()).toEqual([ANSWER])

        start()

        expect(document.cookie).toBe('')
      })

    it('removes the cookies Google Analytics left, each by its name', () => {
      keep('_ga', 'GA1.1.1.1')
      keep('_ga_ABC123XYZ', 'GS1.1.1')
      keep('_gid', 'GA1.1.2.2')
      keep('_gat', '1')
      keep('_gat_UA_1_1', '1')
      expect(names().sort()).toEqual(['_ga', '_ga_ABC123XYZ', '_gat', '_gat_UA_1_1', '_gid'])

      start()

      expect(document.cookie).toBe('')
    })

    it('goes by exactly those names: a cookie that only looks like one stays', () => {
      for (const name of ['_gab', '_gid2', 'my_ga', '_g', 'ga', '_GA'])
        keep(name, '1')
      const before = document.cookie

      start()

      expect(document.cookie).toBe(before)
      expect(['_ga', '_ga_ABC', '_gid', '_gat', '_gat_x'].every(name => TAG_COOKIES.test(name))).toBe(true)
    })

    it('touches no preference, nothing of Birdle and not the tab\'s note of a page that loaded itself anew for a new version', () => {
      const game = '{"v":1,"days":{"8":{"g":[5],"r":"won"}}}'
      localStorage.setItem(STORAGE_KEY, game)
      const note = '{"taken":["0123456789abcdef0123456789abcdef01234567"],"kind":"new-version","at":1797184800000}'
      sessionStorage.setItem(KEPT_KEY, note)
      keep(ANSWER, 'granted')
      keep('_ga', 'GA1.1.1.1')
      keep('language', 'de')
      keep('expansion.asia', '0')
      keep('expansion.promoNZ', '0')
      keep('assetPack', 'silhouette')

      start()

      expect(names().sort()).toEqual(['assetPack', 'expansion.asia', 'expansion.promoNZ', 'language'])
      expect(document.cookie).toContain('language=de')
      expect(document.cookie).toContain('expansion.asia=0')
      expect(document.cookie).toContain('assetPack=silhouette')
      expect(localStorage.getItem(STORAGE_KEY)).toBe(game)
      expect(sessionStorage.getItem(KEPT_KEY)).toBe(note)
    })

    it('keeps no mark that it has run: no cookie and nothing in a store', () => {
      keep(ANSWER, 'denied')
      keep('_ga', 'GA1.1.1.1')
      keep('language', 'de')
      const before = stores()

      start()

      expect(document.cookie).toBe('language=de')
      expect(stores()).toEqual(before)
    })

    it('stores and removes nothing the second time, and nothing on a first visit', () => {
      keep(ANSWER, 'granted')
      keep('_gid', 'GA1.1.2.2')
      keep('language', 'de')
      start()
      const [after, kept] = [document.cookie, stores()]

      start()

      expect(document.cookie).toBe(after)
      expect(stores()).toEqual(kept)
      // All it does then is name the one folder it cannot see into, with a cookie that has run out.
      expect(written.calls.allArgs()).toEqual([[ANSWER, '', -1, '/card']])

      clearCookies()
      start()

      expect(document.cookie).toBe('')
      expect(stores()).toEqual(kept)
      expect(written.calls.allArgs()).toEqual([[ANSWER, '', -1, '/card']])
    })
  })

  describe('on the published site', () => {
    const HOST = 'navarog.github.io'
    let written: jasmine.Spy

    /** The service on a page at `path` that sees the cookies `cookie`. */
    const startAt = (path: string, cookie: string | (() => string)) => {
      const cookies = jasmine.createSpyObj('CookiesService', ['setCookie'])
      written = cookies.setCookie
      const page = {
        baseURI: `https://${HOST}/wingsearch/`,
        location: { hostname: HOST, pathname: path },
        get cookie() {
          return typeof cookie === 'string' ? cookie : cookie()
        },
      }
      TestBed.resetTestingModule()
      TestBed.configureTestingModule({
        providers: [{ provide: CookiesService, useValue: cookies }, { provide: DOCUMENT, useValue: page }],
      })
      TestBed.inject(LeftBehind).clear()
    }
    const removed = () => written.calls.allArgs().map(([name, value, days, path, domain]) => {
      expect([value, days]).withContext(name).toEqual(['', -1])
      return `${name} on ${path === '' ? 'the page\'s own folder' : path}${domain ? ` for ${domain}` : ''}`
    })
    const EVERY_FOLDER = [
      'consent on the page\'s own folder', 'consent on /wingsearch/', 'consent on /wingsearch', 'consent on /wingsearch/card',
    ]

    for (const [page, path] of [
      ['the list', '/wingsearch/'], ['a card', '/wingsearch/card/182'], ['Birdle', '/wingsearch/birdle'],
      ['the address the rules question page had', '/wingsearch/rulings'],
    ])
      it(`removes an answer it can see from every folder one can lie on, from ${page}`, () => {
        startAt(path, 'language=de; consent=1; expansion.asia=0')

        expect(removed()).toEqual(EVERY_FOLDER)
      })

    it('names the folder of a card\'s address from every page that cannot see into it, and nothing else', () => {
      for (const path of ['/wingsearch/', '/wingsearch/index.html', '/wingsearch/birdle', '/wingsearch/rulings', '/wingsearch/card']) {
        startAt(path, 'language=de')

        expect(removed()).withContext(path).toEqual(['consent on /wingsearch/card'])
      }
    })

    it('writes nothing at all from a card\'s address that sees no answer and none of Google\'s cookies', () => {
      startAt('/wingsearch/card/182', 'language=de; assetPack=silhouette')

      expect(written).not.toHaveBeenCalled()
    })

    // Google's tag wrote its cookies on the path `/` of the host, which every site on that host
    // shares, for the host itself or for the host with a dot before it.
    it('removes each of Google\'s cookies on the path /, for the host as the page has it and with a dot before it', () => {
      startAt('/wingsearch/card/182', '_ga=GA1.1.1.1; language=de; _ga_ABC123XYZ=GS1.1.1; _gid=1; _gat_UA_1_1=1; _ga=GA1.2.2.2')

      expect(removed()).toEqual(['_ga', '_ga_ABC123XYZ', '_gid', '_gat_UA_1_1'].flatMap(name => [
        `${name} on /`, `${name} on / for ${HOST}`, `${name} on / for .${HOST}`,
      ]))
    })

    it('names no preference and no other cookie, whatever the page sees', () => {
      startAt('/wingsearch/', 'language=de; expansion.core=0; expansion.promoUK=0; assetPack=robbie; consent=denied; _ga=1; other=1')

      const touched = new Set(written.calls.allArgs().map(([name]) => name))
      expect([...touched].sort()).toEqual(['_ga', 'consent'])
    })

    // A sandboxed document throws on cookie access.
    it('does nothing that throws where the page may not read its cookies', () => {
      expect(() => startAt('/wingsearch/card/182', () => { throw new DOMException('denied', 'SecurityError') })).not.toThrow()
      expect(written).not.toHaveBeenCalled()
    })
  })
})
