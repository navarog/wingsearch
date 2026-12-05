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

    /** What the effect does when `language` is asked for and its file does not arrive. */
    const askedWithoutAConnection = (language: string) => {
      const effects = TestBed.inject(AppEffects)
      const dispatched = firstValueFrom(effects.loadLanguage$)
      // @ts-ignore -- changeLanguage's payload type is wider than the fields the effect reads.
      actions$.next(changeLanguage({ language }))
      http.expectOne(`assets/data/i18n/${language}.json`).error(new ProgressEvent('error'))
      return dispatched as Promise<unknown> as Promise<{ type: string, language: string, payload: unknown }>
    }

    afterEach(() => caches.delete(STORE))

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
      const effects = TestBed.inject(AppEffects)
      const dispatched = firstValueFrom(effects.loadLanguage$)
      // @ts-ignore
      actions$.next(changeLanguage({ language: 'da' }))
      http.expectOne('assets/data/i18n/da.json').flush({ birds: {} })

      expect((await dispatched as unknown as { payload: unknown }).payload).toEqual({ birds: {} })
    })
  })
})
