import { CountService } from '../count.service'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ChangeDetectorRef, Component, ElementRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { By } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { NEVER } from 'rxjs'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatChipsModule } from '@angular/material/chips'
import { MatExpansionModule } from '@angular/material/expansion'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MatSelectModule } from '@angular/material/select'
import { MatTooltip, MatTooltipModule } from '@angular/material/tooltip'
import { LabelType, NgxSliderModule } from '@angular-slider/ngx-slider'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { STATS_IN_THE_ROW } from './stats-in-the-row'
import { UnderstoodComponent } from './understood/understood.component'
import { CookiesService } from '../cookies.service'
import { AnalyticsService } from '../analytics.service'
import { AnalyticsEventDirective } from '../analytics-event.directive'
import { bonusCardSearch, changeAssetPack, changeLanguage, resetLanguage, search } from '../store/app.actions'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { tryFanArtFilter } from '../store/fan-art-filter'
import { THREE_STATES } from './three-states'
import { defaultQuery } from '../store/view-address'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR } from '../view-address.service'

// The component's state handling only: it is built in an injection context rather than rendered, so the
// template's Material, slider and chip dependencies stay out of it.
describe('SearchComponent', () => {
  let store: MockStore
  let cookies: jasmine.SpyObj<CookiesService>
  let analytics: jasmine.SpyObj<AnalyticsService>
  let changeDetector: jasmine.SpyObj<ChangeDetectorRef>
  let bar: FakeAddressBar
  let cookieJar: { [name: string]: string }
  let component: SearchComponent
  let dialog: jasmine.SpyObj<MatDialog>

  const dispatched = (type: string) => (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
    .filter(action => action.type === type)

  const lastSearch = () => {
    const calls = dispatched(search.type)
    return calls[calls.length - 1]
  }

  /** The cookies the component has written, by name: the last value of each. */
  const stored = () => Object.fromEntries(cookies.setCookie.calls.allArgs().map(([name, value]) => [name, value]))

  /** The component, as a page opened at `address` builds it. */
  function open(address = ''): SearchComponent {
    bar = new FakeAddressBar(address)
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.callFake((name: string) => cookieJar[name] || '')
    cookies.hasConsent.and.callFake(() => !!cookieJar.consent)
    analytics = jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'setLanguage'])
    changeDetector = jasmine.createSpyObj('ChangeDetectorRef', ['markForCheck'])
    dialog = jasmine.createSpyObj('MatDialog', ['open'])
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { displayedStats: { rulingCards: 0, fanArtCards: 0 }, translatedContent: {} } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: dialog },
        { provide: AnalyticsService, useValue: analytics },
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: Router, useValue: { events: NEVER } },
        { provide: ChangeDetectorRef, useValue: changeDetector },
        // Not rendered, so there is no host element to inject: the component only looks in it for
        // the chip to focus next.
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        // The lookup: the sliders' names go through it.
        TranslatePipe,
      ],
    })
    store = TestBed.inject(MockStore)
    spyOn(store, 'dispatch').and.callThrough()
    component = TestBed.runInInjectionContext(() => new SearchComponent())
    component.ngOnInit()
    return component
  }

  beforeEach(() => {
    cookieJar = {}
  })

  // A spec that tries the Fan Art Pack filter one way or the other says so itself; every other one
  // runs with the flag as it is (store/fan-art-filter.ts).
  afterEach(() => tryFanArtFilter())

  // The filter is hidden. These hold what the form does with it when the flag is set.
  describe('the Fan Art Pack filter', () => {
    beforeEach(() => {
      tryFanArtFilter(true)
      open()
    })

    it('starts off', () => {
      expect(component.query.fanArt).toBe(false)
      expect(lastSearch().fanArt).toBe(false)
    })

    it('searches again with the filter on, and off again', () => {
      component.toggleFanArt()
      expect(lastSearch().fanArt).toBe(true)

      component.toggleFanArt()
      expect(lastSearch().fanArt).toBe(false)
    })

    it('is switched off on Reset', () => {
      component.toggleFanArt()
      component.clearFilter()

      expect(component.query.fanArt).toBe(false)
      expect(lastSearch().fanArt).toBe(false)
    })

    // Expansions and promo packs persist because they describe a player's collection; this narrows the
    // list, and a site that came back showing 255 birds would look broken.
    it('keeps no cookie', () => {
      component.toggleFanArt()

      expect(cookies.setCookie).not.toHaveBeenCalled()
    })
  })

  // The form while the filter is hidden: it has no way to ask for it, and what an address from
  // before asks for is not taken over.
  describe('the Fan Art Pack filter, hidden', () => {
    beforeEach(() => tryFanArtFilter(false))

    it('is not something the form can switch on', () => {
      open()
      const searches = dispatched(search.type).length
      component.toggleFanArt()

      expect(component.query.fanArt).toBe(false)
      expect(dispatched(search.type).length).toBe(searches)
      expect(bar.writes).toEqual([])
    })

    it('is left out of the view an address asks for, and the rest of that view is searched', () => {
      open('?find=heron&nest=bowl&eggs=2-4&fanart=on&expansion=base,european&lang=de')

      expect(component.query.fanArt).toBe(false)
      expect(lastSearch().fanArt).toBe(false)
      expect(lastSearch().main).toBe('heron')
      expect(lastSearch().nest).toEqual({ bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false })
      expect(lastSearch().eggs).toEqual({ min: 2, max: 4 })
      expect(component.eggs).toEqual({ min: 2, max: 4 })
      expect(component.selectedExpansions).toEqual(['core', 'european'])
      expect(component.language).toBe('de')
      expect(dispatched(search.type).every(action => !action.fanArt)).toBe(true)
    })

    it('searches for everything at an address that asks for the filter alone, and keeps no cookie for it', () => {
      open('?fanart=on')

      expect(lastSearch()).toEqual({ ...defaultQuery(), type: search.type })
      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })

    it('is not there for Reset to clear: Reset leaves the address plain', () => {
      open('?find=heron&fanart=on')
      component.clearFilter()

      expect(component.query).toEqual(defaultQuery())
      expect(lastSearch()).toEqual({ ...defaultQuery(), type: search.type })
      expect(bar.search()).toBe('')
    })

    it('is not in the view that Back and Forward hand to the form', () => {
      open('?find=heron')
      bar.entries = ['?find=owl&fanart=on', '?find=heron']
      bar.index = 1
      bar.back()

      expect(component.query.main).toBe('owl')
      expect(component.query.fanArt).toBe(false)
      expect(lastSearch().main).toBe('owl')
      expect(lastSearch().fanArt).toBe(false)
    })
  })

  // The view in the address (ViewAddressService): what the form takes from it and hands to it.
  describe('at the plain address', () => {
    it('starts as the form a first visit shows, searching with it and writing nothing to the address', () => {
      open()

      expect(component.query).toEqual(defaultQuery())
      expect(lastSearch()).toEqual({ ...defaultQuery(), type: search.type })
      expect(component.language).toBe('en')
      expect(component.selectedExpansions).toEqual(['core', 'european', 'oceania', 'asia', 'americas'])
      expect(bar.writes).toEqual([])
      expect(cookies.setCookie).not.toHaveBeenCalled()
      // Nothing more than the one search it always started with.
      expect((store.dispatch as jasmine.Spy).calls.count()).toBe(1)
    })

    it('starts with the sets and the language the visitor keeps in cookies', () => {
      cookieJar = { consent: 'granted', language: 'de', 'expansion.asia': '0', 'expansion.promoNZ': '0' }
      open()

      expect(component.query.expansion).toEqual({ core: true, european: true, oceania: true, asia: false, americas: true })
      expect(component.query.promoPack.promoNZ).toBe(false)
      expect(component.selectedExpansions).toEqual(['core', 'european', 'oceania', 'americas'])
      expect(component.language).toBe('de')
      expect(bar.writes).toEqual([])
    })

    it('puts every change into the address', () => {
      open()
      component.toggleNest('bowl')
      component.query.main = 'heron'
      component.onQueryChange()
      component.eggs = { min: 2, max: 4 }
      component.onEggsChange()

      // The click keeps the bowl nests and takes the other five away.
      expect(bar.entries).toEqual(['', '?nest=bowl', '?find=heron&nest=bowl', '?find=heron&nest=bowl&eggs=2-4'])
    })

    it('stores the sets when the visitor switches one, and the address stays plain', () => {
      open()
      component.togglePack('promoUK')
      component.expansionChange(['core', 'european', 'asia', 'americas'])

      expect(stored()).toEqual({
        'expansion.promoAsia': '1', 'expansion.promoCA': '1', 'expansion.promoEurope': '1', 'expansion.promoNZ': '1',
        'expansion.promoUK': '0', 'expansion.promoUS': '1',
        'expansion.core': '1', 'expansion.european': '1', 'expansion.oceania': '0', 'expansion.asia': '1', 'expansion.americas': '1',
      })
      expect(lastSearch().expansion.oceania).toBe(false)
      expect(lastSearch().promoPack.promoUK).toBe(false)
      expect(bar.writes).toEqual([])
    })

    it('clears everything but the sets on Reset, sliders included, back to the plain address', () => {
      cookieJar = { 'expansion.asia': '0' }
      open()
      component.toggleNest('bowl')
      component.toggleFood('fish')
      component.points = { min: 2, max: 5 }
      component.onPointsChange()
      component.clearFilter()

      expect(component.query).toEqual({ ...defaultQuery(), expansion: { ...defaultQuery().expansion, asia: false } })
      expect(component.points).toEqual({ min: 0, max: 9 })
      expect(bar.search()).toBe('')
    })
  })

  describe('at an address with parameters', () => {
    it('starts with the view it asks for: text, filters, sliders, sets and language', () => {
      cookieJar = { consent: 'granted', language: 'fr', 'expansion.core': '0' }
      open('?find=Reiher&habitat=wetland&eggs=2-4&wingspan=30-75&bonus=1016&expansion=base,european&lang=de')

      expect(component.query.main).toBe('Reiher')
      expect(component.query.stats.habitat.wetland).toBe(1)
      expect(component.query.bonus).toEqual([1016])
      expect(component.eggs).toEqual({ min: 2, max: 4 })
      expect(component.wingspan).toEqual({ min: 30, max: 75 })
      expect(component.points).toEqual({ min: 0, max: 9 })
      expect(component.selectedExpansions).toEqual(['core', 'european'])
      expect(component.language).toBe('de')
      expect(lastSearch()).toEqual({ ...component.query, type: search.type })
    })

    // A sentence in the address (store/sentence-search.ts): the form takes the text as it was typed and the
    // chips that were removed from it, and no filter of the panel, because a sentence never sets one.
    it('starts with the sentence it carries and the chips that were removed from it, and no filter set', () => {
      open('?find=cheap%20wetland%20birds%20that%20tuck&plain=wetland')

      expect(component.query).toEqual({ ...defaultQuery(), main: 'cheap wetland birds that tuck', asText: ['wetland'] })
      expect(lastSearch()).toEqual({ ...component.query, type: search.type })
      expect(bar.writes).toEqual([])
    })

    it('takes the bonus cards it names out of the ones on offer', () => {
      open('?bonus=1016,1000&expansion=base')

      expect(dispatched(bonusCardSearch.type).map(action => action.bonus)).toEqual([[1016, 1000]])
      expect(dispatched(bonusCardSearch.type)[0].expansion.european).toBe(false)
    })

    it('stores nothing and reports no language for it', () => {
      cookieJar = { consent: 'granted' }
      open('?expansion=base&promo=&lang=de')

      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(analytics.setLanguage).not.toHaveBeenCalled()
    })

    it('stores only the set the visitor switches, not the sets the link asked for', () => {
      cookieJar = { consent: 'granted', 'expansion.americas': '0' }
      open('?expansion=base&promo=')
      component.expansionChange(['core', 'european'])
      component.togglePack('promoUK')

      // The view: the link's sets with the two switches.
      expect(lastSearch().expansion).toEqual({ core: true, european: true, oceania: false, asia: false, americas: false })
      expect(lastSearch().promoPack).toEqual({
        promoAsia: false, promoCA: false, promoEurope: false, promoNZ: false, promoUK: true, promoUS: false,
      })
      // What is kept: the visitor's own sets, in which both were already on.
      expect(stored()).toEqual({
        'expansion.core': '1', 'expansion.european': '1', 'expansion.oceania': '1', 'expansion.asia': '1', 'expansion.americas': '0',
        'expansion.promoAsia': '1', 'expansion.promoCA': '1', 'expansion.promoEurope': '1', 'expansion.promoNZ': '1',
        'expansion.promoUK': '1', 'expansion.promoUS': '1',
      })
      expect(bar.search()).toBe('?expansion=base,european&promo=uk')
    })

    it('stores a set the visitor switches off', () => {
      // The link's filter is the Fan Art Pack's, which the address has only with the flag set.
      tryFanArtFilter(true)
      open('?fanart=on')
      component.expansionChange(['core', 'european', 'oceania', 'americas'])

      expect(stored()['expansion.asia']).toBe('0')
      expect(bar.search()).toBe('?fanart=on&expansion=base,european,oceania,americas')
    })
  })

  describe('the language', () => {
    it('chosen by the visitor is stored, loaded and reported, and is not a step in the history', () => {
      cookieJar = { consent: 'denied' }
      open()
      component.query.main = 'Fischadler'
      component.onQueryChange()
      component.languageChange('de')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'de', 180)
      expect(component.language).toBe('de')
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
      expect(analytics.setLanguage).toHaveBeenCalledOnceWith('de')
      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de'])
    })

    // The count without cookies is told a language that the visitor picks, by the site's code for it: a row of the
    // picker and a button of a first visit's line reach the form by one road, and each is a pick.
    it('picked by the visitor is told to the count as a pick, by its code, at every pick', () => {
      cookieJar = { consent: 'denied' }
      open()
      const used = spyOn(TestBed.inject(CountService), 'used')

      component.languageChange('de')
      component.languageChange('en')
      // "Keep German", and a pick of the language in use, are picks that show nothing new.
      component.languageChange('en')

      expect(used.calls.allArgs()).toEqual([['language-picked', 'de'], ['language-picked', 'en'], ['language-picked', 'en']])
    })

    // English used to be stored as no cookie. Since the site can follow the browser's language,
    // "never chose" and "chose English" have to differ: the cookie holds `en`.
    it('chosen back to English is stored like any other language, and needs no parameter', () => {
      cookieJar = { consent: 'granted', language: 'de' }
      open()
      component.languageChange('en')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'en', 180)
      expect(cookies.deleteCookie).not.toHaveBeenCalledWith('language')
      expect(dispatched(resetLanguage.type).length).toBe(1)
      expect(analytics.setLanguage).toHaveBeenCalledOnceWith('en')
      expect(bar.writes).toEqual([])
    })

    it('chosen before the cookie question has an answer is stored nowhere: the address carries it', () => {
      open()
      component.languageChange('de')

      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
      expect(bar.entries).toEqual(['?lang=de'])

      // English again, still without an answer: written too, so that a reload does not bring German back.
      component.languageChange('en')

      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(bar.entries).toEqual(['?lang=en'])
    })

    // "Keep German" on the first visit's line, and the language in use picked in the picker.
    it('that is in use and is chosen again is kept, and is not loaded a second time', () => {
      cookieJar = { consent: 'denied' }
      open()
      component.languageChange('de')
      cookies.setCookie.calls.reset()
      component.languageChange('de')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'de', 180)
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
      expect(component.language).toBe('de')
    })
  })

  describe('Back and Forward', () => {
    it('put the view of the entry into the form and search with it, without a new entry', () => {
      open()
      component.toggleNest('bowl')
      component.eggs = { min: 2, max: 4 }
      component.onEggsChange()
      const writes = bar.writes.length

      bar.back()

      expect(component.query.nest).toEqual({ bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false })
      expect(component.query.eggs).toEqual({ min: 0, max: 6 })
      expect(component.eggs).toEqual({ min: 0, max: 6 })
      expect(lastSearch()).toEqual({ ...component.query, type: search.type })
      expect(changeDetector.markForCheck).toHaveBeenCalledTimes(1)

      bar.back()

      expect(component.query).toEqual(defaultQuery())

      bar.forward()
      bar.forward()

      expect(component.eggs).toEqual({ min: 2, max: 4 })
      expect(bar.writes.length).toBe(writes)
    })

    it('do not search again for an entry with the same view, so a card closed with Back leaves the list as it was', () => {
      open()
      component.toggleNest('bowl')
      bar.routerWrites('?nest=bowl')
      const searches = dispatched(search.type).length

      bar.back()
      bar.forward()

      expect(dispatched(search.type).length).toBe(searches)
      expect(changeDetector.markForCheck).not.toHaveBeenCalled()
    })

    it('load the language of the entry, without storing or reporting it', () => {
      // The filter that makes the second entry is the Fan Art Pack's, which the form has only with the flag set.
      tryFanArtFilter(true)
      open()
      component.query.main = 'owl'
      component.onQueryChange()
      component.toggleFanArt()
      component.languageChange('de')
      cookies.setCookie.calls.reset()
      analytics.setLanguage.calls.reset()

      // The entry made before the language was changed has an English search in it.
      bar.back()

      expect(component.language).toBe('en')
      expect(dispatched(resetLanguage.type).length).toBe(1)

      bar.forward()

      expect(component.language).toBe('de')
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de', 'de'])
      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(analytics.setLanguage).not.toHaveBeenCalled()
    })
  })

  // The historical plates are one more value of the "Bird display" select, beside the silhouettes
  // and the hand-drawn birds.
  // The two ends of the wingspan slider are words in capitals. A browser makes capitals by the
  // rules of the language the page says it is in, so a stylesheet that made them set the English
  // `min` as `MİN` on the Turkish site, whose file has no word for it.
  describe('the ends of the wingspan slider', () => {
    const tick = (value: number) => component.wingspanOptions().translate(value, LabelType.TickValue)
    const show = (language: string, translatedContent: { [key: string]: { Translated: string } }) =>
      store.setState({ app: { displayedStats: { rulingCards: 0, fanArtCards: 0 }, translatedContent, language } })

    it('are in capitals under the slider, and as they are written where a handle reads them out', () => {
      open()

      expect([tick(0), tick(500)]).toEqual(['MIN', 'MAX'])
      expect(component.wingspanOptions().translate(0, LabelType.Low)).toBe('min')
      expect(component.wingspanOptions().translate(500, LabelType.High)).toBe('max')
      expect(tick(100)).toBe('100')
    })

    it('keep English capitals in a language that has no word for them', () => {
      open()
      show('tr', {})

      expect([tick(0), tick(500)]).toEqual(['MIN', 'MAX'])
    })

    it('take the language\'s capitals once the language has a word', () => {
      open()
      show('tr', { min: { Translated: 'en az' }, max: { Translated: 'azami' } })

      expect([tick(0), tick(500)]).toEqual(['EN AZ', 'AZAMİ'])
      expect(component.wingspanOptions().translate(500, LabelType.High)).toBe('azami')

      // One translated and one not: each in the capitals of the language it is in.
      show('tr', { max: { Translated: 'azami' } })
      expect([tick(0), tick(500)]).toEqual(['MIN', 'AZAMİ'])
    })
  })

  describe('the bird display choice', () => {
    const packs = () => (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
      .filter(action => action.type === changeAssetPack.type).map(action => action.assetPack)

    it('offers the silhouettes first and the historical plates last', () => {
      open()

      expect(component.assetPacks).toEqual([
        { value: 'silhouette', display: 'Silhouettes' },
        { value: 'robbie', display: 'Robbie\'s birds' },
        { value: 'plates', display: 'Historical plates' },
      ])
    })

    it('is on the historical plates for a visitor who has chosen nothing', () => {
      open()

      expect(component.assetPack).toBe('plates')
      expect(component.currentAssetPackDisplay()).toBe('Historical plates')
    })

    // The display a visitor starts with is nothing they did: nothing opens, nothing is stored.
    it('opens no dialog and writes nothing for a visitor who has chosen nothing', () => {
      open()

      expect(dialog.open).not.toHaveBeenCalled()
      expect(packs()).toEqual([])
      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })

    // The silhouettes are a choice like any other now: the plates are what is not stored.
    it('shows the silhouettes when they are chosen, and remembers the choice on the device', () => {
      open()
      component.assetPackChange('silhouette')

      expect(component.assetPack).toBe('silhouette')
      expect(component.currentAssetPackDisplay()).toBe('Silhouettes')
      expect(packs()).toEqual(['silhouette'])
      expect(cookies.setCookie).toHaveBeenCalledOnceWith('assetPack', 'silhouette', 180)
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })

    // The note is about a pack somebody picked. The silhouettes never had one, and the plates are
    // what every visitor starts with.
    it('opens no dialog for the silhouettes and none for the plates', () => {
      open()
      component.assetPackChange('silhouette')
      component.assetPackChange('plates')

      expect(dialog.open).not.toHaveBeenCalled()
    })

    it('goes back to the plates when they are chosen again, and forgets the choice', () => {
      open()
      component.assetPackChange('silhouette')
      component.assetPackChange('plates')

      expect(component.assetPack).toBe('plates')
      expect(packs()).toEqual(['silhouette', 'plates'])
      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack')
    })

    it('comes back with the silhouettes for a visitor who chose them before', () => {
      cookieJar = { assetPack: 'silhouette' }
      open()

      expect(component.assetPack).toBe('silhouette')
      expect(component.currentAssetPackDisplay()).toBe('Silhouettes')
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })

    // A choice of the plates that was stored while the silhouettes were what everyone started with:
    // it is honoured and left where it is, to run out by itself.
    it('comes back with the plates for a visitor who chose them before, and leaves that choice stored', () => {
      cookieJar = { assetPack: 'plates' }
      open()

      expect(component.assetPack).toBe('plates')
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(packs()).toEqual([])
    })

    it('leaves Robbie\'s birds as they were: stored, dispatched, and announced', () => {
      open()
      component.assetPackChange('robbie')

      expect(packs()).toEqual(['robbie'])
      expect(cookies.setCookie).toHaveBeenCalledOnceWith('assetPack', 'robbie', 180)
      expect(dialog.open).toHaveBeenCalledTimes(1)
      expect(dialog.open.calls.mostRecent().args[0]).toBe(AssetPackDialogComponent)
      // The note is headed by the pack's name, as the list says it.
      expect(dialog.open.calls.mostRecent().args[1].data).toEqual({ assetPack: 'robbie', name: 'Robbie\'s birds' })

      component.assetPackChange('plates')
      expect(packs()).toEqual(['robbie', 'plates'])
      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack')
      expect(dialog.open).toHaveBeenCalledTimes(1)
    })

    it('is one choice: the silhouettes replace another pack rather than adding to it', () => {
      open()
      component.assetPackChange('robbie')
      component.assetPackChange('silhouette')
      component.assetPackChange('plates')

      expect(packs()).toEqual(['robbie', 'silhouette', 'plates'])
      expect(cookies.setCookie.calls.allArgs()).toEqual([['assetPack', 'robbie', 180], ['assetPack', 'silhouette', 180]])
      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack')
    })

    it('is not a filter: it changes no search, and Reset leaves it alone', () => {
      open()
      const searches = () => (store.dispatch as jasmine.Spy).calls.allArgs().filter(args => args[0].type === search.type).length
      const before = searches()
      component.assetPackChange('silhouette')
      expect(searches()).toBe(before)

      component.clearFilter()
      expect(component.assetPack).toBe('silhouette')
      expect(packs()).toEqual(['silhouette'])
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })
  })

  // The chips under the search box (see sentence-search.ts). Removing one never touches a filter of
  // the form: it only tells the reducer to leave those words to the text search.
  describe('a chip removed from a sentence', () => {
    const type = (text: string) => {
      component.query.main = text
      component.onQueryChange()
    }

    beforeEach(() => open())

    it('starts with no phrase turned back into text', () => {
      expect(lastSearch().asText).toEqual([])
    })

    it('searches again with the chip\'s words as plain text, and the form as it was', () => {
      type('cheap wetland birds that tuck')
      const before = lastSearch()
      component.readAsText('wetland', 1)

      expect(lastSearch().asText).toEqual(['wetland'])
      expect({ ...lastSearch(), asText: [] }).toEqual({ ...before, asText: [] })
      expect(component.query.main).toBe('cheap wetland birds that tuck')
    })

    it('keeps it as text while its words are still in the box', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.readAsText('cheap', 0)
      type('cheap wetland birds that tuck cards')

      expect(lastSearch().asText).toEqual(['wetland', 'cheap'])
    })

    it('forgets it once its words are edited away', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.readAsText('cheap', 0)
      type('cheap forest birds that tuck')

      expect(lastSearch().asText).toEqual(['cheap'])
    })

    it('forgets all of them when the box is cleared', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      type('')
      type('wetland birds under 30cm')

      expect(lastSearch().asText).toEqual([])
    })

    it('forgets them on Reset', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.clearFilter()

      expect(lastSearch().asText).toEqual([])
      expect(lastSearch().main).toBe('')
      expect(bar.search()).toBe('')
    })

    // The view in the address (ViewAddressService): the sentence is the search text, as it was typed, and
    // a removed chip is a step of its own beside it.
    it('writes the sentence to the address as it was typed, and nothing for the filters it was read as', () => {
      type('Cheap wetland birds, that tuck')

      expect(bar.search()).toBe('?find=Cheap%20wetland%20birds,%20that%20tuck')
    })

    it('writes a removed chip to the address as a step of its own, which Back undoes and Forward repeats', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)

      expect(bar.entries).toEqual([
        '', '?find=cheap%20wetland%20birds%20that%20tuck', '?find=cheap%20wetland%20birds%20that%20tuck&plain=wetland',
      ])

      bar.back()

      expect(component.query.asText).toEqual([])
      expect(lastSearch().asText).toEqual([])
      expect(lastSearch().main).toBe('cheap wetland birds that tuck')

      bar.forward()

      expect(lastSearch().asText).toEqual(['wetland'])
    })

    it('takes a forgotten chip out of the address with the letter that took its words out of the box', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.readAsText('cheap', 0)
      type('cheap forest birds that tuck')

      expect(bar.search()).toBe('?find=cheap%20forest%20birds%20that%20tuck&plain=cheap')
    })
  })
})

// What the page hands to the search form: the question of a first visit.
@Component({
  selector: 'app-page-with-question',
  template: '<app-search class="with-question"><section class="handed-in">May we count your visit?</section></app-search>',
  standalone: false,
})
class PageWithQuestionComponent {}

// Rendered for real this time, because the keyboard handling lives in the template: the toggle is a
// span with role="button", so Enter and Space both have to be wired up by hand.
describe('SearchComponent template', () => {
  let fixture: ComponentFixture<SearchComponent>
  let cookies: jasmine.SpyObj<CookiesService>
  let sendEvent: jasmine.Spy

  beforeEach(() => {
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    sendEvent = jasmine.createSpy('sendEvent')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatExpansionModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule, NgxSliderModule,
      ],
      declarations: [SearchComponent, UnderstoodComponent, TranslatePipe, PageWithQuestionComponent, AnalyticsEventDirective, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        TranslatePipe,
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open']) },
        { provide: AnalyticsService, useValue: { pageAddress: () => {}, sendEvent } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        { provide: Router, useValue: { events: NEVER } },
      ],
      // app-stats is not under test.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(SearchComponent)
    fixture.detectChanges()
  })

  afterEach(() => tryFanArtFilter())

  /** The form drawn anew, with the Fan Art Pack filter shown or hidden (store/fan-art-filter.ts). */
  const drawnWithFilter = (shown: boolean) => {
    fixture.destroy()
    tryFanArtFilter(shown)
    fixture = TestBed.createComponent(SearchComponent)
    fixture.detectChanges()
  }

  // The filter is hidden. These hold its switch as it is when the flag is set.
  describe('the Fan Art Pack switch', () => {
    let toggle: HTMLElement

    beforeEach(() => {
      drawnWithFilter(true)
      toggle = fixture.nativeElement.querySelector('.fan-art-toggle')
    })

    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true })
      toggle.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }

    it('shows the count of birds on display that have a Fan Art card', () => {
      expect(toggle.textContent).toContain('Fan Art Pack')
      expect(toggle.querySelector('.fan-art-count').textContent.trim()).toBe('255')
    })

    it('toggles on click, and reports its state', () => {
      expect(toggle.getAttribute('aria-pressed')).toBe('false')
      toggle.click()
      fixture.detectChanges()

      expect(fixture.componentInstance.query.fanArt).toBe(true)
      expect(toggle.getAttribute('aria-pressed')).toBe('true')
    })

    it('toggles on Enter', () => {
      press('Enter')

      expect(fixture.componentInstance.query.fanArt).toBe(true)
    })

    it('toggles on Space without scrolling the page', () => {
      const event = press(' ')

      expect(fixture.componentInstance.query.fanArt).toBe(true)
      expect(event.defaultPrevented).toBe(true)
    })

    it('stands between the promo packs and the "Bird display" select, which Reset follows, and is a stop for Tab', () => {
      const wrapper: HTMLElement = fixture.nativeElement.querySelector('.fan-art-wrapper')

      expect(wrapper.previousElementSibling.querySelector('[aria-label="Birds of U.S.A. promo pack"]')).not.toBeNull()
      expect(wrapper.nextElementSibling.classList).toContain('assetPack-wrapper')
      expect(wrapper.nextElementSibling.nextElementSibling.getAttribute('aria-label')).toBe('Reset all filters')
      expect(toggle.tabIndex).toBe(0)
    })

    // The label is said through the pipe, which is pure and would keep the words it first found:
    // it is drawn anew when the language's words change, and says when they are English.
    it('says its label in the language once that has it, and marks it as English until then', () => {
      const label = () => toggle.querySelector('.fan-art-count').previousElementSibling
      const state = (more: object) => ({ app: {
        activeBonusCards: [], bonusCards: [], translatedContent: {}, displayedStats: { rulingCards: 0, fanArtCards: 255 }, ...more,
      } })
      expect(label().textContent.trim()).toBe('Fan Art Pack')
      expect(label().hasAttribute('lang')).toBe(false)

      const state$ = TestBed.inject(MockStore)
      state$.setState(state({ language: 'de' }))
      fixture.detectChanges()
      expect(label().textContent.trim()).toBe('Fan Art Pack')
      expect([label().getAttribute('lang'), label().getAttribute('dir')]).toEqual(['en', 'ltr'])

      state$.setState(state({ language: 'de', translatedContent: { 'Fan Art Pack': { Translated: 'Fan-Art-Paket' } } }))
      fixture.detectChanges()
      expect(label().textContent.trim()).toBe('Fan-Art-Paket')
      expect(label().hasAttribute('lang')).toBe(false)
      // Still one switch, with its symbol, its label and its count.
      expect(toggle.textContent.replace(/\s+/g, ' ').trim()).toBe('palette Fan-Art-Paket 255')
    })
  })

  describe('with the Fan Art Pack filter hidden', () => {
    const form = () => fixture.nativeElement as HTMLElement

    beforeEach(() => drawnWithFilter(false))

    it('draws no switch, no count and no row for it', () => {
      expect(form().querySelector('.fan-art-toggle, .fan-art-wrapper, .fan-art-count')).toBeNull()
      expect(form().querySelector('[appanalyticsevent="Toggle fan art"]')).toBeNull()
      // The buttons of the filter rows say whether they are pressed. Nothing else in the form does.
      expect(Array.from(form().querySelectorAll('[aria-pressed]')).filter(button => !button.closest('.choices, .packs'))).toEqual([])
    })

    it('says nothing of the pack, to the eye or to a screen reader', () => {
      const said = [
        form().textContent,
        ...Array.from(form().querySelectorAll('*')).flatMap(el => Array.from(el.attributes).map(attribute => attribute.value)),
      ].join(' ')

      expect(said).not.toMatch(/fan\s*art|palette/i)
      expect(form().textContent).not.toContain('255')
    })

    // The "Bird display" select is the one thing between them: where the switch stood there is nothing.
    it('has the "Bird display" select and then Reset after the promo packs, and nothing else', () => {
      const packs: HTMLElement = form().querySelector('[aria-label="Birds of U.S.A. promo pack"]').closest('div')
      const reset: HTMLElement = form().querySelector('button[aria-label="Reset all filters"]')

      expect(packs.nextElementSibling.classList).toContain('assetPack-wrapper')
      expect(packs.nextElementSibling.nextElementSibling).toBe(reset)
      // The six packs are buttons, each a stop for Tab. Their row holds no other stop.
      const stops = Array.from(packs.querySelectorAll('[tabindex], button, a, input, select'))
      expect(stops.map(stop => stop.getAttribute('aria-label'))).toEqual([
        'Additional Asian Avians promo pack', 'British Birds promo pack', 'Birds of Canada promo pack',
        'Birds of Continental Europe promo pack', 'Birds of New Zealand promo pack', 'Birds of U.S.A. promo pack',
      ])
    })

    // The language's button stands among the filters, in the column that ends with the "Bird
    // display" select and Reset. From the beaks down the column holds the language, the sets, the
    // promo packs, the bird display and Reset, and the panel's header holds neither of the two.
    it('holds the language\'s button, the Expansions list, the promo packs, the "Bird display" select and Reset in that order', () => {
      const column: HTMLElement = form().querySelector('.assetPack-wrapper').parentElement
      const part = (child: Element) => child.tagName.toLowerCase() === 'app-language-picker' ? 'language'
        : child.classList.contains('expansion-wrapper') ? 'expansions'
        : child.classList.contains('packs') ? 'promo packs'
        : child.classList.contains('assetPack-wrapper') ? 'bird display'
        : child.getAttribute('aria-label') === 'Reset all filters' ? 'reset' : null

      expect(Array.from(column.children).map(part).filter(Boolean))
        .toEqual(['language', 'expansions', 'promo packs', 'bird display', 'reset'])
      expect(form().querySelector('mat-expansion-panel-header app-language-picker, mat-expansion-panel-header .assetPack-wrapper'))
        .toBeNull()
    })

    // The select used to be drawn only while the search text was `images`. That word is a search
    // like any other now, and the select stands where it stood with it.
    it('keeps the "Bird display" select between the promo packs and Reset whatever the search text is', () => {
      const between = () => {
        const packs: HTMLElement = form().querySelector('[aria-label="Birds of U.S.A. promo pack"]').closest('div')
        return [packs.nextElementSibling.className, packs.nextElementSibling.nextElementSibling.getAttribute('aria-label')]
      }
      const input: HTMLInputElement = form().querySelector('mat-panel-title input')

      for (const typed of ['images', 'heron', '']) {
        input.value = typed
        input.dispatchEvent(new Event('input'))
        fixture.detectChanges()
        expect(between()).withContext(`"${typed}"`).toEqual(['assetPack-wrapper', 'Reset all filters'])
      }
    })
  })

  // The plates have no control of their own in the panel. They are a value of the "Bird display"
  // select, which is always there, and the value a visitor who chose nothing finds in it.
  describe('the bird display select', () => {
    const select = () => fixture.nativeElement.querySelector('.assetPack-select') as HTMLElement
    const type = (text: string) => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('mat-panel-title input')
      input.value = text
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    // ngModel hands the select its value a tick after it is drawn.
    const settle = async () => {
      await fixture.whenStable()
      fixture.detectChanges()
    }
    // The open list is a popover of its own, outside the form field.
    const options = () => Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
    const optionNames = async () => {
      (select().querySelector('.mat-mdc-select-trigger') as HTMLElement).click()
      fixture.detectChanges()
      await settle()
      return options().map(option => option.textContent.trim())
    }
    /** The name the closed field shows. */
    const fieldName = () => select().querySelector('.mat-mdc-select-value-text').textContent.trim()
    /** What the store holds once a language file has arrived (`{}` in English). */
    const languageFile = (translatedContent: { [key: string]: { Translated: string } }, language?: string) => {
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, translatedContent, language,
      } })
      fixture.detectChanges()
    }

    it('leaves the panel without a switch or a credits button for the plates', async () => {
      await settle()

      expect(fixture.nativeElement.querySelector('.plates-toggle, .plates-credits, .plates-wrapper')).toBeNull()
      expect(fixture.nativeElement.textContent).not.toMatch(/(picture|plate) credits/i)
      // The plates are named once, in the closed field of the select.
      expect(Array.from(fixture.nativeElement.querySelectorAll('*') as NodeListOf<HTMLElement>)
        .filter(element => element.children.length === 0 && /historical plates/i.test(element.textContent))
        .map(element => element.tagName.toLowerCase())).toEqual(['mat-select-trigger'])
    })

    // It was drawn only while the search text was `images`: a visitor had to know that word.
    it('is there with nothing typed, and whatever is typed', async () => {
      expect(select()).not.toBeNull()
      await settle()
      expect(fieldName()).toBe('Historical plates')

      for (const typed of ['images', 'image', 'heron', '']) {
        type(typed)
        expect(select()).withContext(`"${typed}"`).not.toBeNull()
      }
      expect(fixture.nativeElement.querySelectorAll('.assetPack-select').length).toBe(1)
    })

    it('lists the silhouettes first and the historical plates last, and is on the plates', async () => {
      await settle()

      expect(fieldName()).toBe('Historical plates')
      expect(await optionNames()).toEqual(['Silhouettes', 'Robbie\'s birds', 'Historical plates'])
      expect(options().map(option => option.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true'])
    })

    it('names the plates in the site\'s language, and leaves the other names as they are', async () => {
      languageFile({ 'Historical plates': { Translated: 'Historische Bildtafeln' } })
      await settle()

      expect(await optionNames()).toEqual(['Silhouettes', 'Robbie\'s birds', 'Historische Bildtafeln'])
    })

    // A name the language has is the language's; a name it lacks is shown in English and says so.
    it('marks a name as English where the language has none for it, and only there', async () => {
      languageFile({ 'Historical plates': { Translated: 'Historische Bildtafeln' } }, 'de')
      await settle()
      await optionNames()

      expect(options().map(option => option.querySelector('[lang]')?.getAttribute('lang') ?? null)).toEqual(['en', 'en', null])

      languageFile({})
      expect(options().map(option => option.querySelector('[lang]')?.getAttribute('lang') ?? null)).toEqual([null, null, null])
    })

    // The closed field's name is measured as plain text (where its lines are, whether it is cut),
    // so it stands in the trigger with no element round it, and the trigger carries the mark.
    it('writes the closed field\'s name as the trigger\'s own text, and marks it there where it is English', async () => {
      languageFile({ 'Historical plates': { Translated: 'Historische Bildtafeln' } }, 'de')
      await settle()
      const trigger = () => select().querySelector('mat-select-trigger')

      await optionNames()
      options()[1].click()
      fixture.detectChanges()
      await settle()
      expect(fieldName()).toBe('Robbie\'s birds')
      expect(trigger().children.length).toBe(0)
      expect(trigger().childNodes.length).toBe(1)
      expect([trigger().getAttribute('lang'), trigger().getAttribute('dir')]).toEqual(['en', 'ltr'])

      await optionNames()
      options()[2].click()
      fixture.detectChanges()
      await settle()
      expect(fieldName()).toBe('Historische Bildtafeln')
      expect(trigger().children.length).toBe(0)
      expect(trigger().childNodes.length).toBe(1)
      expect([trigger().getAttribute('lang'), trigger().getAttribute('dir')]).toEqual([null, null])
    })

    // The select is on screen before the language file is there (the panel can be opened at once)
    // and while the language is changed in the same panel. A name that went through the pure
    // `translate` pipe stayed as it was drawn.
    it('follows the language while it is on screen, in the closed field and in the list', async () => {
      await settle()
      expect(fieldName()).toBe('Historical plates')

      languageFile({ 'Historical plates': { Translated: 'Historische Bildtafeln' } })
      expect(fieldName()).toBe('Historische Bildtafeln')
      expect(await optionNames()).toEqual(['Silhouettes', 'Robbie\'s birds', 'Historische Bildtafeln'])

      // Back to English with the list still open.
      languageFile({})
      expect(options().map(option => option.textContent.trim()))
        .toEqual(['Silhouettes', 'Robbie\'s birds', 'Historical plates'])
      expect(fieldName()).toBe('Historical plates')
    })
  })

  // The search field and its clear button are inside the panel's header, and the header opens or
  // closes the panel on every Enter and Space keydown that reaches it, cancelling the key as it
  // does. A cancelled key is one the browser does nothing with: no space typed, no button pressed.
  // The counts stand in the panel's header only in a window wide enough for the header to hold them.
  // stats-in-the-row.ts has the width and its sum, and e2e/search-row-counts.spec.ts measures the
  // row on a build; this holds the form to going by that width, when it is made and when the window
  // changes.
  describe('the counts', () => {
    const counts = () => ({
      header: fixture.nativeElement.querySelectorAll('mat-panel-title app-stats').length,
      panel: fixture.nativeElement.querySelectorAll('.mat-expansion-panel-body app-stats').length,
    })
    let wide: jasmine.Spy<() => number>
    const windowIs = (width: number) => {
      wide.and.returnValue(width)
      window.dispatchEvent(new Event('resize'))
      fixture.detectChanges()
    }

    beforeEach(() => {
      wide = spyOnProperty(window, 'innerWidth').and.returnValue(STATS_IN_THE_ROW)
    })

    it('stand in the header from the width the row holds them at, and inside the panel in a narrower window', () => {
      windowIs(STATS_IN_THE_ROW)
      expect(counts()).toEqual({ header: 1, panel: 0 })

      windowIs(STATS_IN_THE_ROW - 1)
      expect(counts()).toEqual({ header: 0, panel: 1 })

      // 600px is where they used to come into the header, which holds them only from 674px.
      for (const width of [600, 640, 673, 320]) {
        windowIs(width)
        expect(counts()).withContext(`${width}px`).toEqual({ header: 0, panel: 1 })
      }

      windowIs(1280)
      expect(counts()).toEqual({ header: 1, panel: 0 })
    })

    it('stand where the window\'s width puts them in a form that is made at that width', () => {
      const made = [[STATS_IN_THE_ROW - 1, { header: 0, panel: 1 }], [STATS_IN_THE_ROW, { header: 1, panel: 0 }]] as const
      for (const [width, where] of made) {
        wide.and.returnValue(width)
        fixture.destroy()
        fixture = TestBed.createComponent(SearchComponent)
        fixture.detectChanges()
        expect(counts()).withContext(`${width}px`).toEqual(where)
      }
    })
  })

  describe('keys in the panel header', () => {
    let header: HTMLElement
    let input: HTMLInputElement

    // With the keyCode a browser sends, because that is what the header reads.
    const keydown = (target: HTMLElement, key: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key, keyCode: key === 'Enter' ? 13 : 32, cancelable: true, bubbles: true, ...init
      })
      target.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }
    const expanded = () => header.getAttribute('aria-expanded')
    const clearButton = () => {
      input.value = 'osprey'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      return fixture.nativeElement.querySelector('mat-panel-title button[aria-label="Clear"]') as HTMLElement
    }
    // What the component asks to tell a phone from a desktop, answered here and not by the
    // machine the specs run on.
    const mainPointerIs = (pointer: 'finger' | 'mouse') => {
      const matchMedia = window.matchMedia.bind(window)
      spyOn(window, 'matchMedia').and.callFake((query: string) =>
        query === '(pointer: coarse)' ? { matches: pointer === 'finger' } as MediaQueryList : matchMedia(query))
    }

    beforeEach(() => {
      header = fixture.nativeElement.querySelector('mat-expansion-panel-header')
      input = fixture.nativeElement.querySelector('mat-panel-title input')
    })

    it('leaves the panel closed on Enter in the search field', () => {
      const event = keydown(input, 'Enter')

      expect(expanded()).toBe('false')
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves the panel open on Enter in the search field', () => {
      header.click()
      fixture.detectChanges()
      expect(expanded()).toBe('true')

      keydown(input, 'Enter')

      expect(expanded()).toBe('true')
    })

    it('leaves Space in the search field to type a space', () => {
      const event = keydown(input, ' ')

      expect(expanded()).toBe('false')
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves Enter and Space on the clear button to press the button', () => {
      const clear = clearButton()

      for (const key of ['Enter', ' '] as const) {
        const event = keydown(clear, key)

        expect(expanded()).toBe('false')
        expect(event.defaultPrevented).toBe(false)
      }
    })

    // The count chips are buttons, which take the focus and which the browser clicks at Enter and at
    // Space by itself (stats.component.spec.ts). The keys stop at the header's title, so a press on
    // a chip does not open the panel as well, and they are not cancelled, or the chip would not be
    // pressed.
    it('keeps Enter and Space from anywhere else in the title away from the header', () => {
      const stats = fixture.nativeElement.querySelector('mat-panel-title app-stats') as HTMLElement
      expect(stats).withContext('the count chips are in the header in a window as wide as the specs\' browser\'s').not.toBeNull()

      for (const key of ['Enter', ' '] as const) {
        const event = keydown(stats, key)

        expect(expanded()).toBe('false')
        expect(event.defaultPrevented).toBe(false)
      }
    })

    it('still opens and closes the panel on Enter, on Space and on a click on the header itself', () => {
      expect(keydown(header, 'Enter').defaultPrevented).toBe(true)
      expect(expanded()).toBe('true')

      expect(keydown(header, ' ').defaultPrevented).toBe(true)
      expect(expanded()).toBe('false')

      header.click()
      fixture.detectChanges()
      expect(expanded()).toBe('true')
    })

    it('keeps the focus in the field on Enter where the main pointer is a mouse', () => {
      mainPointerIs('mouse')
      input.focus()
      keydown(input, 'Enter')

      expect(document.activeElement).toBe(input)
    })

    // A phone: giving up the focus is what puts the on-screen keyboard away.
    it('gives up the focus on Enter where the main pointer is a finger', () => {
      mainPointerIs('finger')
      input.focus()
      keydown(input, 'Enter')

      expect(document.activeElement).not.toBe(input)
      expect(expanded()).toBe('false')
    })

    it('keeps the focus on Space, and on an Enter that belongs to an input method', () => {
      mainPointerIs('finger')
      input.focus()

      keydown(input, ' ')
      expect(document.activeElement).toBe(input)

      keydown(input, 'Enter', { isComposing: true, keyCode: 229 })
      expect(document.activeElement).toBe(input)

      keydown(input, 'Enter', { keyCode: 229 })
      expect(document.activeElement).toBe(input)
    })

    // The header never acted on Enter with a modifier held, so such an Enter did nothing before
    // and does nothing now. Only a hardware keyboard can send one.
    it('keeps the focus on Enter with Shift, Ctrl, Alt or Meta held', () => {
      mainPointerIs('finger')
      input.focus()

      for (const modifier of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey'] as const) {
        keydown(input, 'Enter', { [modifier]: true })

        expect(document.activeElement).withContext(modifier).toBe(input)
        expect(expanded()).withContext(modifier).toBe('false')
      }
    })

    it('keeps the focus on the clear button when Enter presses it', () => {
      mainPointerIs('finger')
      const clear = clearButton()
      clear.focus()
      keydown(clear, 'Enter')

      expect(document.activeElement).toBe(clear)
    })
  })

  // The rows of filter buttons: what a click does, what the row then shows, and what the keyboard
  // and a screen reader get. Rendered, because the buttons and their state are the template's.
  describe('the rows of filter buttons', () => {
    const POWERS = ['brown power', 'pink power', 'white power', 'teal power', 'yellow power']
    const FOODS = ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild (food)', 'no-food']
    const NESTS = ['bowl nest', 'cavity nest', 'ground nest', 'platform nest', 'wild nest', 'no nest']
    const BEAKS = ['beak pointing left', 'beak pointing right']
    const PACKS = [
      'Additional Asian Avians promo pack', 'British Birds promo pack', 'Birds of Canada promo pack',
      'Birds of Continental Europe promo pack', 'Birds of New Zealand promo pack', 'Birds of U.S.A. promo pack',
    ]

    const component = () => fixture.componentInstance
    const button = (name: string) =>
      fixture.nativeElement.querySelector(`[role="button"][aria-label="${name}"]`) as HTMLElement
    const click = (...names: string[]) => names.forEach(name => {
      button(name).click()
      fixture.detectChanges()
    })
    const where = (names: string[], test: (button: HTMLElement) => boolean) => names.filter(name => test(button(name)))
    /** The buttons a screen reader hears as pressed. */
    const pressed = (names: string[]) => where(names, each => each.getAttribute('aria-pressed') === 'true')
    /** The buttons with the mark of a value that was picked. */
    const marked = (names: string[]) => where(names, each => each.classList.contains('chosen'))
    /** The buttons drawn faint. */
    const faint = (names: string[]) => where(names, each => each.classList.contains('inactive'))
    /** The button at a row's end that takes the row's filter away, when the row has one. */
    const wayBack = (name: string) => fixture.nativeElement.querySelector(`button[aria-label="${name}"]`) as HTMLElement
    const WAYS_BACK = ['Show all power colors', 'Show all foods', 'Show all nest types', 'Show all beak directions']
    const key = (target: HTMLElement, name: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key: name, cancelable: true, bubbles: true, ...init })
      target.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }

    it('are buttons the keyboard reaches, each named after what it shows', () => {
      for (const name of [...POWERS, ...FOODS, ...NESTS, ...BEAKS, ...PACKS]) {
        expect(button(name)).withContext(name).not.toBeNull()
        expect(button(name).getAttribute('tabindex')).withContext(name).toBe('0')
        // The picture says nothing a second time.
        expect(button(name).querySelector('img').getAttribute('alt')).withContext(name).toBe('')
      }
      expect(fixture.nativeElement.querySelectorAll('.filter-row [role="button"], .packs [role="button"]').length).toBe(27)
    })

    it('start with every power, nest and beak in the list, no food asked for, nothing marked and no way back to show', () => {
      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(marked([...POWERS, ...FOODS, ...NESTS, ...BEAKS])).toEqual([])
      expect(faint([...POWERS, ...NESTS, ...BEAKS])).toEqual([])
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual([])
    })

    // Five buttons that all said "pressed" would ask to be switched off one by one, which is what a
    // click no longer does. Nothing is pressed until something is picked.
    it('say "pressed" of the buttons that carry the mark and of an excluded food: of none in a row that shows everything', () => {
      const all = [...POWERS, ...FOODS, ...NESTS, ...BEAKS, ...PACKS]
      expect(pressed([...POWERS, ...FOODS, ...NESTS, ...BEAKS])).toEqual([])
      expect(pressed(all)).toEqual(marked(all))
      for (const name of all)
        expect(button(name).getAttribute('aria-pressed')).withContext(name).toMatch(/^(true|false)$/)

      click('yellow power', 'pink power', 'ground nest', 'beak pointing left', 'fish', 'British Birds promo pack')
      expect(pressed(all)).toEqual(marked(all))
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])

      // A food that must not be there is an answer too, and its name says which.
      click('fish')
      expect(button('fish excluded').getAttribute('aria-pressed')).toBe('true')
      expect(button('fish excluded').classList.contains('chosen')).toBe(false)
    })

    it('keep only the power colour that was clicked, mark it and draw the others faint', () => {
      click('yellow power')

      expect(component().query.colors).toEqual({ brown: false, pink: false, white: false, teal: false, yellow: true })
      expect(pressed(POWERS)).toEqual(['yellow power'])
      expect(marked(POWERS)).toEqual(['yellow power'])
      expect(faint(POWERS)).toEqual(['brown power', 'pink power', 'white power', 'teal power'])
      // The other rows are as they were.
      expect(component().query.nest).toEqual(defaultQuery().nest)
      expect(pressed(NESTS)).toEqual([])
      expect(marked(NESTS)).toEqual([])
    })

    it('add a second colour with the next click, and take a colour away with a click on one that is on', () => {
      click('yellow power', 'pink power')
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])
      expect(marked(POWERS)).toEqual(['pink power', 'yellow power'])

      click('yellow power')
      expect(pressed(POWERS)).toEqual(['pink power'])
    })

    it('show every colour again when the last one is switched off, and nothing is marked then', () => {
      click('yellow power', 'yellow power')

      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(pressed(POWERS)).toEqual([])
      expect(marked(POWERS)).toEqual([])
      expect(faint(POWERS)).toEqual([])
      expect(wayBack('Show all power colors')).toBeNull()
    })

    it('do the same for the nests', () => {
      click('ground nest')
      expect(component().query.nest).toEqual({ bowl: false, cavity: false, ground: true, none: false, platform: false, wild: false })
      expect(pressed(NESTS)).toEqual(['ground nest'])
      expect(marked(NESTS)).toEqual(['ground nest'])

      click('platform nest')
      expect(pressed(NESTS)).toEqual(['ground nest', 'platform nest'])

      click('ground nest', 'platform nest')
      expect(component().query.nest).toEqual(defaultQuery().nest)
    })

    it('keep the beak that was clicked, are left with neither when it is switched off, and show both after the way back', () => {
      click('beak pointing left')
      expect(component().query.beak).toEqual({ left: true, right: false })
      expect(marked(BEAKS)).toEqual(['beak pointing left'])

      click('beak pointing left')
      expect(component().query.beak).toEqual({ left: false, right: false })
      expect(pressed(BEAKS)).toEqual([])
      expect(faint(BEAKS)).toEqual(BEAKS)

      wayBack('Show all beak directions').click()
      fixture.detectChanges()
      expect(component().query.beak).toEqual({ left: true, right: true })
      expect(wayBack('Show all beak directions')).toBeNull()
    })

    it('have a way back at the end of each row that filters, and only there', () => {
      click('yellow power')
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual(['Show all power colors'])

      click('fish', 'platform nest', 'beak pointing right')
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual(WAYS_BACK)

      for (const name of WAYS_BACK) {
        wayBack(name).click()
        fixture.detectChanges()
      }
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual([])
      expect(component().query).toEqual(defaultQuery())
    })

    it('go back to everything in one step from a row with several values, without touching another row', () => {
      click('yellow power', 'pink power', 'brown power', 'ground nest')
      wayBack('Show all power colors').click()
      fixture.detectChanges()

      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(pressed(NESTS)).toEqual(['ground nest'])
    })

    it('put the focus on the row\'s first button when the way back is used, since that button goes', () => {
      // Nothing in a closed panel can take the focus.
      fixture.nativeElement.querySelector('mat-expansion-panel-header').click()
      fixture.detectChanges()
      click('teal power')
      const back = wayBack('Show all power colors')
      back.focus()
      back.click()
      fixture.detectChanges()

      expect(document.activeElement).toBe(button('brown power'))
    })

    it('tell a screen reader the three states of a food: not asked for, must have, must not have', () => {
      expect(button('fish').getAttribute('aria-pressed')).toBe('false')

      click('fish')
      expect(component().query.food.fish).toBe(1)
      expect(button('fish').getAttribute('aria-pressed')).toBe('true')
      expect(marked(FOODS)).toEqual(['fish'])
      expect(faint(FOODS)).toEqual(FOODS.filter(name => name !== 'fish'))

      click('fish')
      expect(component().query.food.fish).toBe(2)
      expect(button('fish')).toBeNull()
      expect(button('fish excluded').getAttribute('aria-pressed')).toBe('true')
      expect(button('fish excluded').classList.contains('exclude')).toBe(true)
      expect(button('fish excluded').classList.contains('chosen')).toBe(false)

      click('fish excluded')
      expect(component().query.food.fish).toBe(0)
      expect(button('fish').getAttribute('aria-pressed')).toBe('false')
      expect(wayBack('Show all foods')).toBeNull()
    })

    // A player's own sets: one click for each box, as it was.
    it('switch one promo pack with one click, which carries its mark from the start', () => {
      expect(marked(PACKS)).toEqual(PACKS)

      click('British Birds promo pack')

      expect(component().query.promoPack).toEqual({ ...defaultQuery().promoPack, promoUK: false })
      expect(pressed(PACKS)).toEqual(PACKS.filter(name => name !== 'British Birds promo pack'))
      expect(marked(PACKS)).toEqual(PACKS.filter(name => name !== 'British Birds promo pack'))
      expect(faint(PACKS)).toEqual(['British Birds promo pack'])
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.promoUK', '0', 365)

      click('British Birds promo pack')
      expect(component().query.promoPack).toEqual(defaultQuery().promoPack)
    })

    it('leave out the colours and the food no switched-on set has, and still keep one colour on a click', () => {
      // The base game alone: no teal or yellow power in it, and no nectar.
      component().expansionChange(['core'])
      click(...PACKS)
      expect(pressed(PACKS)).toEqual([])

      expect(button('teal power')).toBeNull()
      expect(button('yellow power')).toBeNull()
      expect(button('nectar')).toBeNull()
      expect(wayBack('Show all power colors')).toBeNull()

      click('pink power')
      expect(component().query.colors).toEqual({ brown: false, pink: true, white: false, teal: false, yellow: false })

      // With the three colours on screen all on, the two without a button are on again as well.
      click('brown power', 'white power')
      expect(component().query.colors).toEqual(defaultQuery().colors)
    })

    // A colour without a button can be off all the same: picked away while it had one, or left out
    // by a link (`?power=brown,pink,white&expansion=base&promo=`). No bird on the list has it, so
    // the row takes nothing out of the list and says so: no mark and no way back. The pick itself
    // is kept, in the query and in the address, and shows again when the buttons are back.
    it('keep a pick while the colours it left out have no button: nothing is marked until they are back', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      click('brown power', 'pink power', 'white power')
      const picked = { brown: true, pink: true, white: true, teal: false, yellow: false }
      expect(marked(POWERS)).toEqual(['brown power', 'pink power', 'white power'])

      component().expansionChange(['core'])
      click(...PACKS)

      expect(button('teal power')).toBeNull()
      expect(button('yellow power')).toBeNull()
      expect(marked(POWERS.slice(0, 3))).toEqual([])
      expect(pressed(POWERS.slice(0, 3))).toEqual([])
      expect(faint(POWERS.slice(0, 3))).toEqual([])
      expect(wayBack('Show all power colors')).toBeNull()
      expect(component().query.colors).toEqual(picked)
      expect(bar.search()).toBe('?power=brown,pink,white&expansion=base&promo=')

      // The Asian promo pack has both a teal and a yellow power.
      click('Additional Asian Avians promo pack')

      expect(marked(POWERS)).toEqual(['brown power', 'pink power', 'white power'])
      expect(faint(POWERS)).toEqual(['teal power', 'yellow power'])
      expect(wayBack('Show all power colors')).not.toBeNull()
    })

    it('are pressed by Enter and by Space, once for each press, and Space does not scroll the page', () => {
      const enter = key(button('yellow power'), 'Enter')
      expect(pressed(POWERS)).toEqual(['yellow power'])
      expect(enter.defaultPrevented).toBe(true)

      const space = key(button('ground nest'), ' ')
      expect(pressed(NESTS)).toEqual(['ground nest'])
      expect(space.defaultPrevented).toBe(true)

      // A key that is held down repeats; the button was pressed once, and a held Space still does
      // not scroll the page.
      key(button('pink power'), 'Enter')
      key(button('pink power'), 'Enter', { repeat: true })
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])
      const held = key(button('pink power'), ' ', { repeat: true })
      expect(held.defaultPrevented).toBe(true)
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])

      key(button('fish'), ' ')
      key(button('beak pointing left'), 'Enter')
      key(button('British Birds promo pack'), ' ')
      expect(component().query.food.fish).toBe(1)
      expect(component().query.beak).toEqual({ left: true, right: false })
      expect(component().query.promoPack.promoUK).toBe(false)
    })

    // What Analytics hears of a click is the event and the label each button has always sent (five
    // of the promo packs have always sent an empty label), from the keyboard as from the mouse, and
    // nothing for the way back.
    it('tell Analytics what they always told it, and nothing new', () => {
      const told = () => sendEvent.calls.allArgs().map(([name, parameters]) => `${name}/${parameters.event_label}`)

      click(...POWERS)
      expect(told()).toEqual(['brown', 'pink', 'white', 'teal', 'yellow'].map(label => `Toggle power/${label}`))

      sendEvent.calls.reset()
      click(...FOODS)
      expect(told()).toEqual(
        ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild', 'no-food'].map(label => `Toggle food/${label}`))

      sendEvent.calls.reset()
      click(...NESTS)
      expect(told()).toEqual(['bowl', 'cavity', 'ground', 'platform', 'wild', 'none'].map(label => `Toggle nest/${label}`))

      sendEvent.calls.reset()
      click(...BEAKS)
      expect(told()).toEqual(['Toggle beak/left', 'Toggle beak/right'])

      sendEvent.calls.reset()
      click(...PACKS)
      expect(told()).toEqual(['promoAsia', '', '', '', '', ''].map(label => `Toggle pack/${label}`))

      sendEvent.calls.reset()
      key(button('yellow power'), 'Enter')
      expect(told()).toEqual(['Toggle power/yellow'])

      sendEvent.calls.reset()
      click('platform nest')
      sendEvent.calls.reset()
      for (const name of WAYS_BACK.filter(each => wayBack(each))) {
        wayBack(name).click()
        fixture.detectChanges()
      }
      expect(told()).toEqual([])
    })
  })

  // The chips under the search box. The mock store stands in for the reducer: it says how the box was
  // read, before and after a chip is removed.
  // What a screen reader calls a button of the filter rows, and what the tooltips there say, are
  // texts of the translators' sheet: the language's where it has them, and English, which then
  // says that it is English, where it has not.
  describe('the names of the filter buttons, in another language', () => {
    const speak = (translated: { [text: string]: string }) => {
      const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, translatedContent, language: 'de',
      } })
      fixture.detectChanges()
    }
    const named = (name: string) => fixture.nativeElement.querySelector(`[aria-label="${name}"]`) as HTMLElement
    const says = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
    const press = (name: string) => {
      named(name).click()
      fixture.detectChanges()
    }
    const tip = (name: string) => fixture.debugElement.query(By.css(`[aria-label="${name}"]`)).injector.get(MatTooltip)

    it('are English and say so where the language has no name for them', () => {
      speak({})

      for (const name of ['brown power', 'fish', 'wild (food)', 'ground nest', 'beak pointing left', 'Birds of Canada promo pack']) {
        expect(named(name)).withContext(name).not.toBeNull()
        expect(says(named(name))).withContext(name).toEqual(['en', 'ltr'])
      }
      press('fish')
      press('fish')
      expect(says(named('fish excluded'))).toEqual(['en', 'ltr'])
      press('ground nest')
      expect(says(named('Show all nest types'))).toEqual(['en', 'ltr'])
      expect(tip('Show all nest types').message).toBe('Show all nest types')
      expect(tip('Show all nest types').tooltipClass).toBe('words-in-english')
      expect(tip('Birds of Canada promo pack').message).toBe('Birds of Canada promo pack')
      expect(tip('Birds of Canada promo pack').tooltipClass).toBe('words-in-english')
      // A group holds its buttons, so its name cannot say a language: that would be the language of all of them.
      for (const name of ['Toggle birds with a specific power color', 'Toggle birds with a specific beak type', 'Promo packs'])
        expect(says(named(name))).withContext(name).toEqual([null, null])
    })

    it('are the language\'s where it has them, and then say nothing of a language', () => {
      speak({
        'brown power': 'braune Fähigkeit', fish: 'Fisch', '{food} excluded': '{food} ausgeschlossen', 'ground nest': 'Bodennest',
        'beak pointing left': 'Schnabel nach links', '{pack} promo pack': 'Promo-Set {pack}', 'Promo packs': 'Promo-Sets',
        'Show all nest types': 'Alle Nesttypen zeigen', 'Toggle birds with a specific power color': 'Vögel nach Fähigkeitsfarbe',
      })

      for (const name of ['braune Fähigkeit', 'Fisch', 'Bodennest', 'Schnabel nach links', 'Promo-Set Birds of Canada']) {
        expect(named(name)).withContext(name).not.toBeNull()
        expect(named(name).getAttribute('role')).withContext(name).toBe('button')
        expect(says(named(name))).withContext(name).toEqual([null, null])
      }
      expect(named('Promo-Sets').getAttribute('role')).toBe('group')
      expect(named('Vögel nach Fähigkeitsfarbe').getAttribute('role')).toBe('group')
      expect(tip('Promo-Set Birds of Canada').message).toBe('Promo-Set Birds of Canada')
      expect(tip('Promo-Set Birds of Canada').tooltipClass).toBe('')
      // The names the language lacks stay English beside them, and say so.
      expect(says(named('pink power'))).toEqual(['en', 'ltr'])
      expect(says(named('seed'))).toEqual(['en', 'ltr'])

      // A food that must not be there: the sentence is the language's, with the food's name in it.
      press('Fisch')
      press('Fisch')
      expect(named('Fisch ausgeschlossen').getAttribute('aria-pressed')).toBe('true')
      expect(says(named('Fisch ausgeschlossen'))).toEqual([null, null])
      // The way back of a row that filters.
      press('Bodennest')
      expect(says(named('Alle Nesttypen zeigen'))).toEqual([null, null])
      expect(tip('Alle Nesttypen zeigen').message).toBe('Alle Nesttypen zeigen')
      expect(tip('Alle Nesttypen zeigen').tooltipClass).toBe('')
    })

    it('say that the sentence about an excluded food is English where the language has the food and not the sentence', () => {
      speak({ fish: 'Fisch' })
      press('Fisch')
      press('Fisch')

      expect(named('Fisch excluded').getAttribute('aria-pressed')).toBe('true')
      expect(says(named('Fisch excluded'))).toEqual(['en', 'ltr'])
    })

    it('say nothing of a language on the English site', () => {
      expect(fixture.nativeElement.querySelectorAll('.filter-row [lang], .filter-row [dir], .packs [lang], .packs [dir]').length).toBe(0)
    })
  })

  // The rulings switch was a `div` with a click on it: the keyboard did not reach it, and a screen
  // reader was told a number and nothing else.
  describe('the rulings switch', () => {
    const rulings = () => fixture.nativeElement.querySelector('.rulings-toggle') as HTMLButtonElement
    const key = (target: HTMLElement, name: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key: name, cancelable: true, bubbles: true, ...init })
      target.dispatchEvent(event)
      return event
    }
    const tip = (selector: string) => fixture.debugElement.query(By.css(selector)).injector.get(MatTooltip)

    it('is a button, which the keyboard reaches and Space and Enter press', () => {
      expect(rulings().tagName).toBe('BUTTON')
      expect(rulings().type).toBe('button')
      expect(rulings().hasAttribute('tabindex')).toBe(false)
    })

    it('is named by its count and "Official rulings", and says whether it is on', () => {
      // The count, then the symbol, which is an icon of the icon font and kept from a screen reader,
      // then the words, which are not drawn.
      expect(rulings().firstChild.textContent.trim()).toBe('0')
      expect(rulings().querySelector('mat-icon').getAttribute('aria-hidden')).toBe('true')
      expect(rulings().querySelector('.visually-hidden').textContent).toBe('Official rulings')
      expect(rulings().lastElementChild).toBe(rulings().querySelector('.visually-hidden'))
      expect(rulings().getAttribute('role')).toBe('switch')
      expect(rulings().getAttribute('aria-checked')).toBe('false')
      // Only the buttons of the filter rows say "pressed" in this form.
      expect(rulings().hasAttribute('aria-pressed')).toBe(false)
      expect(tip('.rulings-toggle').message).toBe('Show official rulings')

      rulings().click()
      fixture.detectChanges()

      expect(fixture.componentInstance.query.stats.rulings).toBe(true)
      expect(rulings().getAttribute('aria-checked')).toBe('true')
      expect(rulings().classList.contains('inactive')).toBe(false)
      expect(tip('.rulings-toggle').message).toBe('Hide official rulings')

      rulings().click()
      fixture.detectChanges()
      expect(rulings().getAttribute('aria-checked')).toBe('false')
    })

    // The browser clicks a button at Enter and at Space by itself, so neither is cancelled; it also
    // clicks at every repeat of an Enter that is held, and those are.
    it('leaves Enter and Space to the browser, and cancels the repeats of an Enter that is held', () => {
      expect(key(rulings(), 'Enter').defaultPrevented).toBe(false)
      expect(key(rulings(), ' ').defaultPrevented).toBe(false)
      expect(key(rulings(), 'Enter', { repeat: true }).defaultPrevented).toBe(true)
    })

    it('tells Analytics what a click on it always told it', () => {
      rulings().click()

      expect(sendEvent.calls.allArgs().map(([name]) => name)).toEqual(['Toggle rulings'])
    })

    it('says its name in the language once it has it, and that it is English until then', () => {
      const says = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
      const speak = (translated: { [text: string]: string }) => {
        const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
        TestBed.inject(MockStore).setState({ app: {
          activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, translatedContent, language: 'de',
        } })
        fixture.detectChanges()
      }

      speak({})
      expect(says(rulings().querySelector('.visually-hidden'))).toEqual(['en', 'ltr'])

      speak({ 'Official rulings': 'Offizielle Regelklärungen' })
      expect(rulings().querySelector('.visually-hidden').textContent).toBe('Offizielle Regelklärungen')
      expect(says(rulings().querySelector('.visually-hidden'))).toEqual([null, null])
    })
  })

  // A food and a habitat's count have three states and `aria-pressed` has two values. The line of
  // its state describes the button, and a press tells the line of the state it led to.
  describe('a button of three states', () => {
    const component = () => fixture.componentInstance
    const food = (name: string) => fixture.nativeElement.querySelector(`[role="button"][aria-label="${name}"]`) as HTMLElement
    const press = (name: string) => {
      food(name).click()
      fixture.detectChanges()
    }
    const described = (button: HTMLElement) => document.getElementById(button.getAttribute('aria-describedby'))
    const status = () => fixture.nativeElement.querySelector('.three-state-told') as HTMLElement
    const told = () => status().textContent.replace(/\s+/g, ' ').trim()
    const says = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
    const speak = (translated: { [text: string]: string }) => {
      const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, translatedContent, language: 'de',
      } })
      fixture.detectChanges()
    }

    it('is described by the line of the state it is in, which says what the next press does', () => {
      expect(described(food('fish')).textContent).toBe(THREE_STATES[0])
      // Every food at once: none is asked for.
      expect(described(food('seed'))).toBe(described(food('fish')))

      press('fish')
      expect(described(food('fish')).textContent).toBe(THREE_STATES[1])
      expect(described(food('seed')).textContent).toBe(THREE_STATES[0])

      press('fish')
      expect(described(food('fish excluded')).textContent).toBe(THREE_STATES[2])

      press('fish excluded')
      expect(described(food('fish')).textContent).toBe(THREE_STATES[0])
    })

    it('keeps the three lines out of sight: they are read with the button that names them', () => {
      const lines = ['food-state-0', 'food-state-1', 'food-state-2'].map(id => document.getElementById(id))

      expect(lines.map(line => line.textContent)).toEqual([...THREE_STATES])
      for (const line of lines)
        expect(getComputedStyle(line).display).toBe('none')
    })

    it('tells a screen reader nothing until one is pressed', () => {
      expect(status().getAttribute('role')).toBe('status')
      expect(told()).toBe('')
    })

    it('tells the button\'s name and the line of the state a press led to', () => {
      press('fish')
      expect(told()).toBe(`fish. ${THREE_STATES[1]}`)

      press('fish')
      expect(told()).toBe(`fish excluded. ${THREE_STATES[2]}`)

      press('fish excluded')
      expect(told()).toBe(`fish. ${THREE_STATES[0]}`)
    })

    it('is out of sight, and outside the panel, which a habitat\'s count is pressed without opening', () => {
      expect(status().classList.contains('visually-hidden')).toBe(true)
      expect(status().closest('mat-expansion-panel')).toBeNull()
    })

    // A status line is told when it changes. Two presses on two foods lead to lines that differ by
    // the name alone, and what is told is made anew each time, so that nothing of the last is left.
    it('makes what it tells anew at every press', () => {
      press('fish')
      const first = status().firstElementChild
      press('seed')

      expect(told()).toBe(`seed. ${THREE_STATES[1]}`)
      expect(status().firstElementChild).not.toBe(first)
      expect(status().children.length).toBe(2)
    })

    it('tells nothing any more once the form has changed in another way', () => {
      press('fish')
      expect(told()).not.toBe('')

      food('bowl nest').click()
      fixture.detectChanges()

      expect(told()).toBe('')
    })

    // Back and Forward change the form without a press: what the last press told is of the view
    // that was left, and the button says another state now.
    it('tells nothing any more once Back or Forward has put another view into the form', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      press('fish')
      expect(told()).toBe(`fish. ${THREE_STATES[1]}`)

      bar.back()
      fixture.detectChanges()
      expect(food('fish').getAttribute('aria-pressed')).toBe('false')
      expect(told()).toBe('')

      bar.forward()
      fixture.detectChanges()
      expect(food('fish').getAttribute('aria-pressed')).toBe('true')
      expect(told()).toBe('')
    })

    it('tells nothing of a habitat\'s count any more after Back', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      const stats = component().query.stats
      component().onStatsChange({ ...stats, habitat: { ...stats.habitat, forest: 1 } })
      fixture.detectChanges()
      expect(told()).toBe(`forest birds. ${THREE_STATES[1]}`)

      bar.back()
      fixture.detectChanges()
      expect(component().query.stats.habitat.forest).toBe(0)
      expect(told()).toBe('')
    })

    it('tells a press on a habitat\'s count the same way', () => {
      const stats = component().query.stats

      component().onStatsChange({ ...stats, habitat: { ...stats.habitat, wetland: 1 } })
      fixture.detectChanges()
      expect(told()).toBe(`wetland birds. ${THREE_STATES[1]}`)

      component().onStatsChange({ ...stats, habitat: { ...stats.habitat, wetland: 2 } })
      fixture.detectChanges()
      expect(told()).toBe(`wetland birds excluded. ${THREE_STATES[2]}`)

      component().onStatsChange({ ...stats, habitat: { ...stats.habitat, wetland: 0 } })
      fixture.detectChanges()
      expect(told()).toBe(`wetland birds. ${THREE_STATES[0]}`)
    })

    it('tells nothing of a count of a kind of card, which has two states and says them itself', () => {
      component().onStatsChange({ ...component().query.stats, hummingbirds: false })
      fixture.detectChanges()

      expect(told()).toBe('')
    })

    it('says the name in the language where it has one, and that the line is English, which it is in every language', () => {
      speak({ fish: 'Fisch', '{food} excluded': '{food} ausgeschlossen' })

      press('Fisch')
      let [name, line] = [...status().children]
      expect(name.textContent).toBe('Fisch.')
      expect(says(name)).toEqual([null, null])
      expect(line.textContent).toBe(THREE_STATES[1])
      expect(says(line)).toEqual(['en', 'ltr'])

      press('Fisch')
      ;[name, line] = [...status().children]
      expect(name.textContent).toBe('Fisch ausgeschlossen.')
      expect(says(name)).toEqual([null, null])
      expect(says(line)).toEqual(['en', 'ltr'])

      // A name the language lacks is English too, and says so.
      press('seed')
      ;[name] = [...status().children]
      expect(name.textContent).toBe('seed.')
      expect(says(name)).toEqual(['en', 'ltr'])

      for (const id of ['food-state-0', 'food-state-1', 'food-state-2'])
        expect(says(document.getElementById(id))).withContext(id).toEqual(['en', 'ltr'])
    })

    it('marks nothing of it as English on the English site', () => {
      press('fish')

      expect(status().querySelectorAll('[lang], [dir]').length).toBe(0)
      expect(fixture.nativeElement.querySelectorAll('span[hidden][lang]').length).toBe(0)
    })
  })

  // The cross of a chosen bonus card's chip is an icon of the icon font, and its name was the icon's.
  describe('the cross of a chosen bonus card', () => {
    it('is named "Remove"', () => {
      fixture.componentInstance.query.bonus = [1000]
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [{ id: 1000, 'Bonus card': 'Anatomist' }], translatedContent: {},
        displayedStats: { rulingCards: 0, fanArtCards: 255 },
      } })
      fixture.detectChanges()

      const cross = fixture.nativeElement.querySelector('mat-chip-row mat-icon[matChipRemove]') as HTMLElement
      expect(cross).not.toBeNull()
      expect(cross.getAttribute('aria-label')).toBe('Remove')
      expect(cross.getAttribute('role')).toBe('button')
    })
  })

  // The suggestions of the bonus cards field show which one the keyboard is on, by a ring, while
  // the keyboard works the field. A text field shows the keyboard however it was reached, so the
  // form says it on the field, and the stylesheet draws the ring under that. What brought the
  // focus is what the visitor last used on the page, a key or a pointer: a press on the field's
  // label gives the field the focus too, with no press on the field itself.
  describe('the bonus cards field, worked by the keyboard or by a pointer', () => {
    const field = () => fixture.nativeElement.querySelector('.long-field') as HTMLElement
    const input = () => field().querySelector('input') as HTMLInputElement
    const happens = (event: Event, on: EventTarget = input()) => {
      on.dispatchEvent(event)
      fixture.detectChanges()
    }
    const byKeys = () => field().classList.contains('by-keys')
    /** A key pressed somewhere else on the page, as Tab is on the control before the field. */
    const keyElsewhere = () => happens(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }), document.body)
    /** A real press: a browser's has a button down, which is how one made up by a screen reader is told from it. */
    const pressOn = (on: Element) => happens(new MouseEvent('mousedown', { bubbles: true, buttons: 1, detail: 1 }), on)

    it('says so when the keyboard comes to the field, and neither before nor when the field is left', () => {
      expect(byKeys()).toBe(false)

      keyElsewhere()
      happens(new FocusEvent('focus'))
      expect(byKeys()).toBe(true)

      happens(new FocusEvent('blur'))
      expect(byKeys()).toBe(false)
    })

    it('does not say so of a field that a pointer pressed, on its label either, until a key is pressed in it', () => {
      keyElsewhere()
      pressOn(field().querySelector('label'))
      happens(new FocusEvent('focus'))
      expect(byKeys()).toBe(false)

      happens(new KeyboardEvent('keydown', { key: 'b', bubbles: true }))
      expect(byKeys()).toBe(true)

      // A press in the field that has the keyboard: the pointer has it again.
      happens(new PointerEvent('pointerdown', { bubbles: true }))
      expect(byKeys()).toBe(false)
    })

    it('says so again when the keyboard comes back after a pointer', () => {
      pressOn(input())
      happens(new FocusEvent('focus'))
      happens(new FocusEvent('blur'))
      expect(byKeys()).toBe(false)

      keyElsewhere()
      happens(new FocusEvent('focus'))
      expect(byKeys()).toBe(true)
    })
  })

  // The cross of the bonus cards field goes with what it cleared. Material's field then gives the
  // focus to the first chosen card, which is gone as well, and the keyboard was left on nothing.
  // Pressed from the keyboard, the cross hands the keyboard to the field once the form is drawn
  // again. A pointer's press is left as it was: the field opens its suggestions when it has the
  // focus, and a text field with the focus opens a phone's keyboard.
  describe('the cross of the bonus cards field', () => {
    const input = () => fixture.nativeElement.querySelector('.long-field input') as HTMLInputElement
    const cross = () => fixture.nativeElement.querySelector('.long-field button[aria-label="Clear"]') as HTMLElement
    const chosen = () => fixture.nativeElement.querySelectorAll('.long-field mat-chip-row').length
    /** A chosen bonus card, which is what the cross takes away. */
    const choose = () => {
      fixture.componentInstance.query.bonus = [1000]
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [{ id: 1000, 'Bonus card': 'Anatomist' }], translatedContent: {},
        displayedStats: { rulingCards: 0, fanArtCards: 255 },
      } })
      fixture.detectChanges()
    }
    /**
     * A click on the cross. The one a browser makes of Enter or Space on a button counts no press
     * of a pointer (`detail` is 0), and a pointer's click counts its one press.
     */
    const click = async (detail: 0 | 1) => {
      cross().dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
      fixture.detectChanges()
      await fixture.whenStable()
    }

    it('hands the keyboard to the field when a key pressed it, once the chosen card is gone', async () => {
      choose()
      expect(chosen()).toBe(1)
      const focus = spyOn(input(), 'focus').and.callFake(() => {
        // Not before the form is drawn again: Material's field moves the focus at the click itself.
        expect(chosen()).withContext('the chosen card when the field is given the focus').toBe(0)
        expect(cross()).withContext('the cross when the field is given the focus').toBeNull()
      })

      await click(0)

      expect(fixture.componentInstance.query.bonus).toEqual([])
      expect(focus).toHaveBeenCalledTimes(1)
    })

    it('leaves a pointer\'s press as it was: the form gives the field no focus of its own', async () => {
      choose()
      const focus = spyOn(input(), 'focus')

      await click(1)

      expect(fixture.componentInstance.query.bonus).toEqual([])
      expect(chosen()).toBe(0)
      expect(focus).not.toHaveBeenCalled()
    })

    // A browser clicks the cross when Enter goes down, and the key is still down when the keyboard
    // is in the field, where the suggestions are open with the first card marked: there Enter
    // chooses the marked card, and Material's list does so at an Enter that was cancelled too. So
    // the repeats of an Enter that pressed the cross are heard by nothing (`enterPressesOnce()`).
    describe('pressed with an Enter that is held', () => {
      const ANATOMIST = { id: 1000, 'Bonus card': 'Anatomist' }
      const PHOTOGRAPHER = { id: 1023, 'Bonus card': 'Photographer' }
      const component = () => fixture.componentInstance
      const suggestions = (): HTMLElement[] => Array.from(document.querySelectorAll('mat-option'))
      /** Enter, on what has the keyboard. Material reads a key by its number. */
      const enter = (on: EventTarget, type: 'keydown' | 'keyup', repeat = false) => {
        const event = new KeyboardEvent(type, { key: 'Enter', keyCode: 13, repeat, bubbles: true, cancelable: true })
        on.dispatchEvent(event)
        fixture.detectChanges()
        return event
      }
      /** What the field holds before the cross is pressed, with the address it has then. */
      const FIELDS: [string, () => void, string[]][] = [
        ['a chosen card', () => {
          component().query.bonus = [PHOTOGRAPHER.id]
          component().onQueryChange()
        }, ['', '?bonus=1023', '']],
        ['a chosen card and a text beside it', () => {
          component().query.bonus = [PHOTOGRAPHER.id]
          component().onQueryChange()
          component().bonusControl.setValue('bird')
        }, ['', '?bonus=1023', '']],
        ['only a text', () => component().bonusControl.setValue('bird'), ['']],
      ]

      beforeEach(() => {
        // A key reaches the window, and the focus moves, only in a document.
        document.body.appendChild(fixture.nativeElement)
        TestBed.inject(MockStore).setState({ app: {
          activeBonusCards: [ANATOMIST, PHOTOGRAPHER], bonusCards: [ANATOMIST, PHOTOGRAPHER], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } })
      })

      for (const [held, fill, entries] of FIELDS) {
        it(`chooses no bonus card in a field that held ${held}, and the next Enter is a press of its own`, async () => {
          const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
          fill()
          fixture.detectChanges()

          // Enter goes down on the cross, and the browser clicks it.
          expect(enter(cross(), 'keydown').defaultPrevented).withContext('the Enter that presses the cross').toBe(false)
          await click(0)
          expect(component().query.bonus).toEqual([])
          expect(cross()).toBeNull()
          // The keyboard is in the field, and the field has opened its suggestions.
          component().openPanel()
          fixture.detectChanges()
          await fixture.whenStable()
          expect(suggestions().map(option => option.classList.contains('mat-mdc-option-active')))
            .withContext('the suggestions, and which is marked').toEqual([true, false])

          for (let sent = 0; sent < 3; sent++) {
            expect(enter(input(), 'keydown', true).defaultPrevented).withContext('a repeat is cancelled').toBe(true)
          }
          await fixture.whenStable()
          expect(component().query.bonus).withContext('the chosen cards after the held Enter').toEqual([])
          expect(chosen()).toBe(0)
          expect(bar.entries).withContext('the history: what one press makes').toEqual(entries)
          expect(bar.search()).not.toContain('bonus')

          // Enter is let go. The next one is the visitor's own, and chooses the marked card.
          enter(input(), 'keyup')
          enter(input(), 'keydown')
          await fixture.whenStable()
          expect(component().query.bonus).withContext('the chosen cards after an Enter of its own').toEqual([ANATOMIST.id])
        })
      }

      it('lets nothing in the field hear a repeat, and everything hear the Enter after it', async () => {
        const heard = jasmine.createSpy('a key heard in the field')
        component().query.bonus = [PHOTOGRAPHER.id]
        fixture.detectChanges()
        input().addEventListener('keydown', heard)

        enter(cross(), 'keydown')
        await click(0)
        enter(input(), 'keydown', true)
        enter(input(), 'keydown', true)
        expect(heard).not.toHaveBeenCalled()

        enter(input(), 'keyup')
        enter(input(), 'keydown')
        expect(heard).toHaveBeenCalledTimes(1)
      })

      it('makes no rule of Space, which clicks when it is let go', async () => {
        const heard = jasmine.createSpy('a key heard in the field')
        component().query.bonus = [PHOTOGRAPHER.id]
        fixture.detectChanges()
        input().addEventListener('keydown', heard)

        cross().dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
        await click(0)
        enter(input(), 'keydown', true)
        expect(heard).toHaveBeenCalledTimes(1)
      })
    })
  })

  describe('the chips of a sentence', () => {
    const CHEAP = { words: 'cheap', label: [{ key: 'food cost' }, { text: '≤ 1' }] }
    const WETLAND = { words: 'wetland', label: [{ key: 'Wetland' }] }
    const reading = (chips: typeof CHEAP[]) => ({ app: {
      activeBonusCards: [], bonusCards: [], translatedContent: {},
      displayedStats: { rulingCards: 0, fanArtCards: 255 },
      understood: chips && { chips, text: 'tuck', either: false, unused: '' },
    } })
    const chips = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('button.understood-chip'))
    const show = (understood: typeof CHEAP[]) => {
      TestBed.inject(MockStore).setState(reading(understood))
      fixture.detectChanges()
    }
    // Removes the chip at `index`; the store then answers with what is left.
    const remove = async (index: number, left: typeof CHEAP[]) => {
      chips()[index].focus()
      chips()[index].click()
      show(left)
      await fixture.whenStable()
    }

    beforeEach(() => {
      // Focus only moves in a document.
      document.body.appendChild(fixture.nativeElement)
      fixture.componentInstance.query.main = 'cheap wetland birds that tuck'
    })

    afterEach(() => fixture.nativeElement.remove())

    it('are not there until the search is read as a sentence', () => {
      expect(chips()).toEqual([])

      show([CHEAP, WETLAND])

      expect(chips().length).toBe(2)
    })

    // The page pulls the two links that follow the form up into the room the form keeps under its
    // panel, and that room is the row's too. The page's stylesheet cannot see into the form, so the
    // form says on itself whether its row shows anything, and the links follow it in the flow then.
    it('are told of on the form itself, for as long as the row shows anything', () => {
      const form: HTMLElement = fixture.nativeElement
      expect(form.classList).not.toContain('with-chips')

      show([CHEAP, WETLAND])
      expect(form.classList).toContain('with-chips')
      expect(form.querySelector('app-understood .understood')).toBeTruthy()

      show(null)
      expect(form.classList).not.toContain('with-chips')
      expect(form.querySelector('app-understood .understood')).toBeNull()
    })

    it('are told of when the row holds no chip and only a note about the words', () => {
      const form: HTMLElement = fixture.nativeElement
      const note = (understood: { chips: typeof CHEAP[], text: string, either: boolean, unused: string }) => {
        TestBed.inject(MockStore).setState({ app: { ...reading(null).app, understood } })
        fixture.detectChanges()
      }

      note({ chips: [], text: 'white stork', either: false, unused: 'eggs' })
      expect(form.classList).toContain('with-chips')
      expect(form.querySelectorAll('app-understood .understood-note').length).toBe(2)

      // A reading with nothing to say draws no row, and the form says nothing.
      note({ chips: [], text: '', either: false, unused: '' })
      expect(form.classList).not.toContain('with-chips')
      expect(form.querySelector('app-understood .understood')).toBeNull()
    })

    it('sit outside the panel header, which is a button itself', () => {
      show([CHEAP, WETLAND])

      expect(chips()[0].closest('mat-expansion-panel-header')).toBeNull()
      expect(chips()[0].closest('mat-expansion-panel')).toBeNull()
    })

    it('turn their words into plain text when removed', () => {
      show([CHEAP, WETLAND])
      chips()[1].click()

      expect(fixture.componentInstance.query.asText).toEqual(['wetland'])
    })

    it('pass the focus to the chip that takes the removed one\'s place', async () => {
      show([CHEAP, WETLAND])
      await remove(0, [WETLAND])

      expect(document.activeElement).toBe(chips()[0])
    })

    it('pass the focus to the chip before when the last one is removed', async () => {
      show([CHEAP, WETLAND])
      await remove(1, [CHEAP])

      expect(document.activeElement).toBe(chips()[0])
    })

    it('pass the focus to the search box when none is left', async () => {
      show([WETLAND])
      await remove(0, null)

      expect(chips()).toEqual([])
      expect(document.activeElement).toBe(fixture.nativeElement.querySelector('mat-panel-title input'))
    })

    it('leave the search box alone when a finger removed the last one: a phone would open its keyboard', async () => {
      show([WETLAND])
      chips()[0].focus()
      chips()[0].dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
      chips()[0].click()
      show(null)
      await fixture.whenStable()

      expect(chips()).toEqual([])
      expect(fixture.componentInstance.query.asText).toEqual(['wetland'])
      expect(document.activeElement).not.toBe(fixture.nativeElement.querySelector('mat-panel-title input'))
    })

    it('still pass the focus to the next chip after a tap', async () => {
      show([CHEAP, WETLAND])
      chips()[0].focus()
      chips()[0].dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
      chips()[0].click()
      show([WETLAND])
      await fixture.whenStable()

      expect(document.activeElement).toBe(chips()[0])
    })
  })

  // On a first visit the page hands the form its question about counting the visit. Laid out by the
  // page it stood over the right end of the row of chips and took the clicks meant for a chip there.
  // The form gives both their place under the panel, so they have to be children of one box, in the
  // order they are read in: the row, then the question.
  describe('what the page hands to the form', () => {
    let page: ComponentFixture<PageWithQuestionComponent>
    let below: HTMLElement

    beforeEach(() => {
      page = TestBed.createComponent(PageWithQuestionComponent)
      page.detectChanges()
      below = page.nativeElement.querySelector('.search-area > .below-panel')
    })

    it('stands under the panel, in one box with the row of chips and after it', () => {
      expect(below).toBeTruthy()
      expect(Array.from(below.children).map(el => el.tagName.toLowerCase())).toEqual(['app-understood', 'section'])
      expect(below.previousElementSibling.tagName.toLowerCase()).toBe('mat-expansion-panel')
    })

    it('is outside the panel and its header, which is a button itself', () => {
      const handedIn = page.nativeElement.querySelector('.handed-in')

      expect(handedIn.closest('mat-expansion-panel')).toBeNull()
      expect(handedIn.closest('mat-expansion-panel-header')).toBeNull()
    })

    it('leaves the box holding only the row when the page hands in nothing', () => {
      const own: HTMLElement = fixture.nativeElement.querySelector('.search-area > .below-panel')

      expect(Array.from(own.children).map(el => el.tagName.toLowerCase())).toEqual(['app-understood'])
    })
  })
})
