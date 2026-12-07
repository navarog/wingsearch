import { TestBed } from '@angular/core/testing'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { provideHttpClient } from '@angular/common/http'
import { Actions, ROOT_EFFECTS_INIT } from '@ngrx/effects'
import { Router } from '@angular/router'
import { NEVER, ReplaySubject, firstValueFrom } from 'rxjs'
import { AppEffects } from './app.effects'
import { AnalyticsService } from '../analytics.service'
import { CookiesService } from '../cookies.service'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR } from '../view-address.service'
import { changeLanguage, resetLanguage } from './app.actions'

// `loadLanguage$` is a class *field* whose initializer reads `this.actions$`. Under native
// class fields -- what an ES2022 target emits -- field initializers run in declaration order,
// so `actions$` must be declared *above* `loadLanguage$` or it is still undefined when the
// effect is built and AppEffects throws `Cannot read properties of undefined (reading 'pipe')`
// while bootstrapping, which renders the entire app blank with one console line. The build and
// every other spec stay green through that. These specs construct the effect for real, so
// reordering the fields (or going back to constructor DI) fails here instead of in production.
describe('AppEffects', () => {
  let actions$: ReplaySubject<unknown>
  let http: HttpTestingController
  let cookieJar: { [key: string]: string }
  // The address the page was opened with; a test that wants one with parameters sets it first.
  let bar: FakeAddressBar

  beforeEach(() => {
    actions$ = new ReplaySubject(1)
    cookieJar = {}
    bar = new FakeAddressBar()

    TestBed.configureTestingModule({
      providers: [
        AppEffects,
        CookiesService,
        { provide: Actions, useValue: actions$ },
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: Router, useValue: { events: NEVER } },
        { provide: AnalyticsService, useValue: { pageAddress: () => {} } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ]
    })

    const cookies = TestBed.inject(CookiesService)
    spyOn(cookies, 'getCookie').and.callFake((name: string) => cookieJar[name] || '')
    spyOn(cookies, 'hasConsent').and.callFake(() => cookieJar.consent === '1')

    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('constructs with its effect wired to the action stream', () => {
    const effects = TestBed.inject(AppEffects)
    expect(effects.loadLanguage$).toBeDefined()
    expect(typeof effects.loadLanguage$.subscribe).toBe('function')
  })

  it('falls back to English when no language cookie is set', async () => {
    const effects = TestBed.inject(AppEffects)
    actions$.next({ type: ROOT_EFFECTS_INIT })

    expect(await firstValueFrom(effects.loadLanguage$)).toEqual({ type: '[App] English' })
  })

  it('ignores a language cookie that was stored without consent', async () => {
    cookieJar.language = 'de'
    const effects = TestBed.inject(AppEffects)
    actions$.next({ type: ROOT_EFFECTS_INIT })

    expect(await firstValueFrom(effects.loadLanguage$)).toEqual({ type: '[App] English' })
  })

  it('fetches the i18n file named by the language cookie on init', async () => {
    cookieJar.consent = '1'
    cookieJar.language = 'de'
    // `!== '0'` is the encoding: absent means enabled, so only an explicit '0' turns one off.
    cookieJar['expansion.oceania'] = '0'

    const effects = TestBed.inject(AppEffects)
    const dispatched = firstValueFrom(effects.loadLanguage$)
    actions$.next({ type: ROOT_EFFECTS_INIT })

    const request = http.expectOne('assets/data/i18n/de.json')
    expect(request.request.method).toBe('GET')
    request.flush({ birds: {} })

    const action = await dispatched as { type: string, language: string, expansion: { [key: string]: boolean } }
    expect(action.type).toBe('[App] Set language')
    expect(action.language).toBe('de')
    expect(action.expansion.core).toBe(true)
    expect(action.expansion.oceania).toBe(false)
  })

  it('prefers the language on a changeLanguage action over the cookie', async () => {
    cookieJar.consent = '1'
    cookieJar.language = 'de'

    const effects = TestBed.inject(AppEffects)
    const dispatched = firstValueFrom(effects.loadLanguage$)
    // @ts-ignore -- changeLanguage's payload type is wider than the fields the effect reads.
    actions$.next(changeLanguage({ language: 'fr' }))

    http.expectOne('assets/data/i18n/fr.json').flush({ birds: {} })

    expect((await dispatched as unknown as { language: string }).language).toBe('fr')
  })

  // The view in the address (ViewAddressService): a link's language and sets are the ones to load.
  it('takes the language and the sets from an address that names them, not from the cookies', async () => {
    cookieJar.consent = '1'
    cookieJar.language = 'de'
    cookieJar['expansion.oceania'] = '0'
    bar.entries = ['?expansion=base,oceania&promo=uk&lang=fr']

    const effects = TestBed.inject(AppEffects)
    const dispatched = firstValueFrom(effects.loadLanguage$)
    actions$.next({ type: ROOT_EFFECTS_INIT })

    http.expectOne('assets/data/i18n/fr.json').flush({ birds: {} })

    const action = await dispatched as unknown as {
      language: string, expansion: { [key: string]: boolean }, promoPack: { [key: string]: boolean }
    }
    expect(action.language).toBe('fr')
    expect(action.expansion).toEqual({ core: true, european: false, oceania: true, asia: false, americas: false })
    expect(action.promoPack.promoUK).toBe(true)
    expect(action.promoPack.promoUS).toBe(false)
  })

  it('stays in English for an address with an English search, whatever the language cookie says', async () => {
    cookieJar.consent = '1'
    cookieJar.language = 'de'
    bar.entries = ['?find=osprey']

    const effects = TestBed.inject(AppEffects)
    actions$.next({ type: ROOT_EFFECTS_INIT })

    expect(await firstValueFrom(effects.loadLanguage$)).toEqual({ type: '[App] English' })
  })

  // Back and Forward between views in two languages ask for one language while the other is loading.
  it('drops a language file still on its way when the visitor goes back to English', () => {
    const effects = TestBed.inject(AppEffects)
    const dispatched: unknown[] = []
    effects.loadLanguage$.subscribe(action => dispatched.push(action))
    // @ts-ignore -- changeLanguage's payload type is wider than the fields the effect reads.
    actions$.next(changeLanguage({ language: 'fr' }))
    const request = http.expectOne('assets/data/i18n/fr.json')

    // @ts-ignore
    actions$.next(resetLanguage({}))

    expect(request.cancelled).toBe(true)
    expect(dispatched).toEqual([])
  })

  it('applies only the last of two languages asked for in a row', () => {
    const effects = TestBed.inject(AppEffects)
    const dispatched: { language: string }[] = []
    effects.loadLanguage$.subscribe(action => dispatched.push(action as unknown as { language: string }))
    // @ts-ignore
    actions$.next(changeLanguage({ language: 'fr' }))
    const first = http.expectOne('assets/data/i18n/fr.json')
    // @ts-ignore
    actions$.next(changeLanguage({ language: 'de' }))

    expect(first.cancelled).toBe(true)
    http.expectOne('assets/data/i18n/de.json').flush({ birds: {} })

    expect(dispatched.map(action => action.language)).toEqual(['de'])
  })

  // Danish was `dk` and Japanese `jp`, and the service worker carries a file from one version of the
  // site to the next under its own address only. A visitor who had the Danish file kept, and whose
  // first visit to the version that renamed it was without a connection, got English. These use the
  // test browser's own store, the one the worker keeps its files in.
  describe('a language file that cannot be fetched', () => {
    const STORE = 'spec:kept-language-files'
    const DANISH = { birds: { 5: { 'Common name': 'Agernspætte' } }, other: {} }

    const keep = async (file: string, content: unknown) =>
      (await caches.open(STORE)).put(new URL(file, document.baseURI).href, new Response(JSON.stringify(content)))

    /**
     * What the effect does when `language` is asked for and its file does not arrive. The action
     * goes out before the effect is listened to: the stream of actions hands a new listener its
     * last action, so a second visit in one spec would otherwise ask twice.
     */
    const askedWithoutAConnection = (language: string) => {
      // @ts-ignore -- changeLanguage's payload type is wider than the fields the effect reads.
      actions$.next(changeLanguage({ language }))
      const dispatched = firstValueFrom(TestBed.inject(AppEffects).loadLanguage$)
      http.expectOne(`assets/data/i18n/${language}.json`).error(new ProgressEvent('error'))
      return dispatched as Promise<unknown> as Promise<{ type: string, language: string, payload: unknown }>
    }

    /** The store of the site's own, where a file found under a former code is kept under today's. */
    const KEPT = 'wingsearch:language-files'
    const keptBySite = async () => await caches.has(KEPT) ? (await (await caches.open(KEPT)).keys()).map(request => request.url) : null

    /** The same when the file does arrive. */
    const askedWithAConnection = async (language: string, content: unknown) => {
      // @ts-ignore
      actions$.next(changeLanguage({ language }))
      const dispatched = firstValueFrom(TestBed.inject(AppEffects).loadLanguage$)
      http.expectOne(`assets/data/i18n/${language}.json`).flush(content)
      return (await dispatched as unknown as { payload: unknown }).payload
    }

    afterEach(async () => {
      await caches.delete(STORE)
      await caches.delete(KEPT)
    })

    it('is read from what the service worker kept under the code the language had before', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)

      const action = await askedWithoutAConnection('da')

      expect(action.type).toBe('[App] Set language')
      expect(action.language).toBe('da')
      expect(action.payload).toEqual(DANISH)
    })

    it('is not taken from the file of another language', async () => {
      await keep('assets/data/i18n/jp.json', DANISH)
      await keep('assets/data/i18n/de.json', DANISH)

      await expectAsync(askedWithoutAConnection('da')).toBeRejected()
    })

    it('fails as it always did when nothing was kept', async () => {
      await expectAsync(askedWithoutAConnection('ja')).toBeRejected()
    })

    it('fails as it always did for a language that never had another code', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)

      await expectAsync(askedWithoutAConnection('de')).toBeRejected()
    })

    it('is not looked for when the file arrives', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)

      expect(await askedWithAConnection('da', { birds: {} })).toEqual({ birds: {} })
      expect(await keptBySite()).toBeNull()
    })

    // The worker deletes what the version before had kept the next time it starts, and a browser
    // stops a worker that has nothing to do: that is before the visit after this one. So the file
    // found under the old code is kept by the site, in a store the worker does not delete.
    it('is still there on a later visit, after the worker has dropped what it had under the old code', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)
      await askedWithoutAConnection('da')
      await caches.delete(STORE)

      const action = await askedWithoutAConnection('da')

      expect(action.type).toBe('[App] Set language')
      expect(action.language).toBe('da')
      expect(action.payload).toEqual(DANISH)
    })

    it('is kept under the code of today, in a store that is not one of the worker\'s', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)
      await askedWithoutAConnection('da')

      expect(TestBed.inject(AppEffects).KEPT).toBe(KEPT)
      // The worker deletes the stores whose names begin with its own prefix, and no other.
      expect(KEPT).not.toMatch(/^ngsw:/)
      expect(await keptBySite()).toEqual([new URL('assets/data/i18n/da.json', document.baseURI).href])
    })

    it('is dropped once the file itself has arrived: a copy grows old, and the worker has the file from then on', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)
      await askedWithoutAConnection('da')
      await caches.delete(STORE)

      expect(await askedWithAConnection('da', { birds: {} })).toEqual({ birds: {} })
      // The copy is dropped beside the answer, not before it.
      for (let wait = 0; wait < 200 && (await keptBySite()).length; wait++)
        await new Promise(resolve => setTimeout(resolve, 10))
      expect(await keptBySite()).toEqual([])

      await expectAsync(askedWithoutAConnection('da')).toBeRejected()
    })

    it('makes no store for a visit that has nothing to keep', async () => {
      await keep('assets/data/i18n/dk.json', DANISH)

      await expectAsync(askedWithoutAConnection('de')).toBeRejected()
      await expectAsync(askedWithoutAConnection('ja')).toBeRejected()

      expect(await keptBySite()).toBeNull()
    })
  })
})
