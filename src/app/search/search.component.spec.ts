import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ChangeDetectorRef, Component, ElementRef, NO_ERRORS_SCHEMA } from '@angular/core'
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
import { MatTooltipModule } from '@angular/material/tooltip'
import { LabelType, NgxSliderModule } from '@angular-slider/ngx-slider'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { UnderstoodComponent } from './understood/understood.component'
import { CookiesService } from '../cookies.service'
import { AnalyticsService } from '../analytics.service'
import { bonusCardSearch, changeAssetPack, changeLanguage, resetLanguage, search } from '../store/app.actions'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { tryFanArtFilter } from '../store/fan-art-filter'
import { defaultQuery } from '../store/view-address'
import { LANGUAGE_CODES } from '../store/languages'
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

    it('offers the languages the address knows', () => {
      open()

      expect(component.supportedLanguages.map(language => language.value)).toEqual(LANGUAGE_CODES)
    })

    it('puts every change into the address', () => {
      open()
      component.toggleNest('bowl')
      component.query.main = 'heron'
      component.onQueryChange()
      component.eggs = { min: 2, max: 4 }
      component.onEggsChange()

      expect(bar.entries).toEqual([
        '', '?nest=cavity,ground,platform,wild,none', '?find=heron&nest=cavity,ground,platform,wild,none',
        '?find=heron&nest=cavity,ground,platform,wild,none&eggs=2-4',
      ])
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
      open()
      component.query.main = 'Fischadler'
      component.onQueryChange()
      component.language = 'de'
      component.languageChange('de')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'de', 180)
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
      expect(analytics.setLanguage).toHaveBeenCalledOnceWith('de')
      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de'])
    })

    it('chosen back to English forgets the cookie and needs no parameter', () => {
      cookieJar = { consent: 'granted', language: 'de' }
      open()
      component.language = 'en'
      component.languageChange('en')

      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('language')
      expect(dispatched(resetLanguage.type).length).toBe(1)
      expect(analytics.setLanguage).toHaveBeenCalledOnceWith('en')
      expect(bar.writes).toEqual([])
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

      expect(component.query.nest.bowl).toBe(false)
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
      bar.routerWrites('?nest=cavity,ground,platform,wild,none')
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
      component.language = 'de'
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

    it('is on the silhouettes for a visitor who has chosen nothing', () => {
      open()

      expect(component.assetPack).toBe('silhouette')
      expect(component.currentAssetPackDisplay()).toBe('Silhouettes')
    })

    it('shows the plates when they are chosen, and remembers the choice on the device', () => {
      open()
      component.assetPackChange('plates')

      expect(component.assetPack).toBe('plates')
      expect(component.currentAssetPackDisplay()).toBe('Historical plates')
      expect(packs()).toEqual(['plates'])
      expect(cookies.setCookie).toHaveBeenCalledOnceWith('assetPack', 'plates', 180)
    })

    // Like the two other packs: the dialog says what the pictures are and that they are not the game's art.
    it('opens the pack\'s dialog for the plates', () => {
      open()
      component.assetPackChange('plates')

      expect(dialog.open).toHaveBeenCalledTimes(1)
      expect(dialog.open.calls.mostRecent().args[0]).toBe(AssetPackDialogComponent)
      expect(dialog.open.calls.mostRecent().args[1].data).toEqual({ assetPack: 'plates' })
    })

    it('goes back to the silhouettes when they are chosen again, forgets the choice and opens no dialog', () => {
      open()
      component.assetPackChange('plates')
      component.assetPackChange('silhouette')

      expect(component.assetPack).toBe('silhouette')
      expect(packs()).toEqual(['plates', 'silhouette'])
      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack')
      expect(dialog.open).toHaveBeenCalledTimes(1)
    })

    it('comes back with the plates for a visitor who chose them before', () => {
      cookieJar = { assetPack: 'plates' }
      open()

      expect(component.assetPack).toBe('plates')
    })

    it('leaves the two other packs as they were: stored, dispatched, and announced', () => {
      open()
      component.assetPackChange('robbie')

      expect(packs()).toEqual(['robbie'])
      expect(cookies.setCookie).toHaveBeenCalledOnceWith('assetPack', 'robbie', 180)
      expect(dialog.open).toHaveBeenCalledTimes(1)
      expect(dialog.open.calls.mostRecent().args[0]).toBe(AssetPackDialogComponent)
      expect(dialog.open.calls.mostRecent().args[1].data).toEqual({ assetPack: 'robbie' })

      component.assetPackChange('silhouette')
      expect(packs()).toEqual(['robbie', 'silhouette'])
      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack')
      expect(dialog.open).toHaveBeenCalledTimes(1)
    })

    it('is one choice: the plates replace another pack rather than adding to it', () => {
      open()
      component.assetPackChange('robbie')
      component.assetPackChange('plates')
      component.assetPackChange('silhouette')

      expect(packs()).toEqual(['robbie', 'plates', 'silhouette'])
      expect(cookies.setCookie.calls.allArgs()).toEqual([['assetPack', 'robbie', 180], ['assetPack', 'plates', 180]])
    })

    it('is not a filter: it changes no search, and Reset leaves it alone', () => {
      open()
      const searches = () => (store.dispatch as jasmine.Spy).calls.allArgs().filter(args => args[0].type === search.type).length
      const before = searches()
      component.assetPackChange('plates')
      expect(searches()).toBe(before)

      component.clearFilter()
      expect(component.assetPack).toBe('plates')
      expect(packs()).toEqual(['plates'])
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

  beforeEach(() => {
    const cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatExpansionModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule, NgxSliderModule,
      ],
      declarations: [SearchComponent, UnderstoodComponent, TranslatePipe, PageWithQuestionComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        TranslatePipe,
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open']) },
        { provide: AnalyticsService, useValue: { pageAddress: () => {} } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        { provide: Router, useValue: { events: NEVER } },
      ],
      // app-stats and the analytics directive are not under test.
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

    it('stands between the promo packs and Reset, and is a stop for Tab', () => {
      const wrapper: HTMLElement = fixture.nativeElement.querySelector('.fan-art-wrapper')

      expect(wrapper.previousElementSibling.querySelector('[aria-label="Toggle Birds of U.S.A."]')).not.toBeNull()
      expect(wrapper.nextElementSibling.getAttribute('aria-label')).toBe('Reset all filters')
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
      expect(form().querySelector('[aria-pressed]')).toBeNull()
    })

    it('says nothing of the pack, to the eye or to a screen reader', () => {
      const said = [
        form().textContent,
        ...Array.from(form().querySelectorAll('*')).flatMap(el => Array.from(el.attributes).map(attribute => attribute.value)),
      ].join(' ')

      expect(said).not.toMatch(/fan\s*art|palette/i)
      expect(form().textContent).not.toContain('255')
    })

    it('has Reset right after the promo packs, with no stop for Tab between them', () => {
      const packs: HTMLElement = form().querySelector('[aria-label="Toggle Birds of U.S.A."]').closest('div')
      const reset: HTMLElement = form().querySelector('button[aria-label="Reset all filters"]')

      expect(packs.nextElementSibling).toBe(reset)
      expect(packs.querySelector('[tabindex], button, a, input, select')).toBeNull()
    })

    it('keeps the "Bird display" select between the promo packs and Reset when the search text is "images"', () => {
      const input: HTMLInputElement = form().querySelector('mat-panel-title input')
      input.value = 'images'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      const packs: HTMLElement = form().querySelector('[aria-label="Toggle Birds of U.S.A."]').closest('div')

      expect(packs.nextElementSibling.classList).toContain('assetPack-wrapper')
      expect(packs.nextElementSibling.nextElementSibling.getAttribute('aria-label')).toBe('Reset all filters')
    })
  })

  // The plates have no control of their own in the panel. They are a value of the "Bird display"
  // select, which is only there while the search text is `images`.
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

    it('leaves the panel without a switch or a credits button for the plates', () => {
      expect(fixture.nativeElement.querySelector('.plates-toggle, .plates-credits, .plates-wrapper')).toBeNull()
      expect(fixture.nativeElement.textContent).not.toMatch(/historical plates|(picture|plate) credits/i)
    })

    it('is not there until the search text is "images"', () => {
      expect(select()).toBeNull()

      type('images')
      expect(select()).not.toBeNull()

      type('image')
      expect(select()).toBeNull()
    })

    it('lists the silhouettes first and the historical plates last', async () => {
      type('images')
      await settle()

      expect(fieldName()).toBe('Silhouettes')
      expect(await optionNames()).toEqual(['Silhouettes', 'Robbie\'s birds', 'Historical plates'])
    })

    it('names the plates in the site\'s language, and leaves the other names as they are', async () => {
      languageFile({ 'Historical plates': { Translated: 'Historische Bildtafeln' } })
      type('images')
      await settle()

      expect(await optionNames()).toEqual(['Silhouettes', 'Robbie\'s birds', 'Historische Bildtafeln'])
    })

    // A name the language has is the language's; a name it lacks is shown in English and says so.
    it('marks a name as English where the language has none for it, and only there', async () => {
      languageFile({ 'Historical plates': { Translated: 'Historische Bildtafeln' } }, 'de')
      type('images')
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
      type('images')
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

    // The select can be on screen before the language file is there (a page opened at
    // `?find=images` draws it at once) and while the language is changed in the same panel. A
    // name that went through the pure `translate` pipe stayed as it was drawn.
    it('follows the language while it is on screen, in the closed field and in the list', async () => {
      type('images')
      await settle()
      await optionNames()
      options()[2].click()
      fixture.detectChanges()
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

    // Nothing else in the header can take the focus today: the count chips are click-only. The keys
    // stop at the header's title all the same, so a control that one day can is covered.
    it('keeps Enter and Space from anywhere else in the title away from the header', () => {
      const stats = fixture.nativeElement.querySelector('mat-panel-title app-stats') as HTMLElement
      expect(stats).withContext('the count chips are in the header from 600px up').not.toBeNull()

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

  // The chips under the search box. The mock store stands in for the reducer: it says how the box was
  // read, before and after a chip is removed.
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
