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
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MatSelectModule } from '@angular/material/select'
import { MatTooltip, MatTooltipModule } from '@angular/material/tooltip'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { FILTERS_BESIDE } from './filters-beside'
import { UnderstoodComponent } from './understood/understood.component'
import { FilterTileComponent } from './filter-tile/filter-tile.component'
import { FilterRangeComponent } from './filter-range/filter-range.component'
import { FilterChipsComponent } from './filter-chips/filter-chips.component'
import { CookiesService } from '../cookies.service'
import { CountDirective } from '../count.directive'
import { CountSearch } from '../count-search'
import { CountService } from '../count.service'
import { bonusCardSearch, changeAssetPack, changeLanguage, resetLanguage, search } from '../store/app.actions'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { initialState } from '../store/app.reducer'
import { isBirdCard, isHummingbirdCard } from '../store/app.interfaces'
import { tryFanArtFilter } from '../store/fan-art-filter'
import { THREE_STATES } from './three-states'
import { defaultQuery } from '../store/view-address'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR } from '../view-address.service'

// The component's state handling only: it is built in an injection context rather than rendered, so the
// template's Material and chip dependencies stay out of it.
describe('SearchComponent', () => {
  let store: MockStore
  let cookies: jasmine.SpyObj<CookiesService>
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

  /** The expansions that are on in the form's query, in the order the form has them. */
  const expansionsOn = () => Object.entries(component.query.expansion).filter(([, on]) => on).map(([name]) => name)

  /** The cookies the component has written, by name: the last value of each. */
  const stored = () => Object.fromEntries(cookies.setCookie.calls.allArgs().map(([name, value]) => [name, value]))

  /** The component, as a page opened at `address` builds it. */
  function open(address = ''): SearchComponent {
    bar = new FakeAddressBar(address)
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie'])
    cookies.getCookie.and.callFake((name: string) => cookieJar[name] || '')
    changeDetector = jasmine.createSpyObj('ChangeDetectorRef', ['markForCheck'])
    dialog = jasmine.createSpyObj('MatDialog', ['open'])
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { displayedStats: { rulingCards: 0, fanArtCards: 0 }, translatedContent: {} } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: dialog },
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: Router, useValue: { events: NEVER } },
        { provide: ChangeDetectorRef, useValue: changeDetector },
        // Not rendered, so there is no host element to inject: the component only looks in it for
        // the chip to focus next.
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        // The lookup: the names of the steps go through it.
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
      expect(component.query.eggs).toEqual({ min: 2, max: 4 })
      expect(expansionsOn()).toEqual(['core', 'european'])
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
      expect(expansionsOn()).toEqual(['core', 'european', 'oceania', 'asia', 'americas'])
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
      expect(expansionsOn()).toEqual(['core', 'european', 'oceania', 'americas'])
      expect(component.language).toBe('de')
      expect(bar.writes).toEqual([])
    })

    it('puts every change into the address', () => {
      open()
      component.toggleNest('bowl')
      component.query.main = 'heron'
      component.onQueryChange()
      component.pressStep('eggs', 2)
      component.pressStep('eggs', 4)
      component.pressStep('eggs', 3)

      // The click keeps the bowl nests and takes the other five away. A step keeps its number, the
      // next adds one, and three numbers in a row are written as the range they are.
      expect(bar.entries).toEqual([
        '', '?nest=bowl', '?find=heron&nest=bowl', '?find=heron&nest=bowl&eggs=2', '?find=heron&nest=bowl&eggs=2,4',
        '?find=heron&nest=bowl&eggs=2-4',
      ])
    })

    it('stores the sets when the visitor switches one, and the address stays plain', () => {
      open()
      component.togglePack('promoUK')
      component.toggleExpansion('oceania')

      expect(stored()).toEqual({
        'expansion.promoAsia': '1', 'expansion.promoCA': '1', 'expansion.promoEurope': '1', 'expansion.promoNZ': '1',
        'expansion.promoUK': '0', 'expansion.promoUS': '1',
        'expansion.core': '1', 'expansion.european': '1', 'expansion.oceania': '0', 'expansion.asia': '1', 'expansion.americas': '1',
      })
      expect(lastSearch().expansion.oceania).toBe(false)
      expect(lastSearch().promoPack.promoUK).toBe(false)
      expect(bar.writes).toEqual([])
    })

    it('clears everything but the sets on Reset, steps and typed ranges included, back to the plain address', () => {
      cookieJar = { 'expansion.asia': '0' }
      open()
      component.toggleNest('bowl')
      component.toggleFood('fish')
      component.setRange('points', { min: 2, max: 5 })
      component.setRange('wingspan', { min: 0, max: 500, flightless: 'only' })
      component.pressStep('foodCost', 1)
      component.clearFilter()

      expect(component.query).toEqual({ ...defaultQuery(), expansion: { ...defaultQuery().expansion, asia: false } })
      expect(component.query.points).toEqual({ min: 0, max: 9 })
      expect(bar.search()).toBe('')
    })
  })

  describe('at an address with parameters', () => {
    it('starts with the view it asks for: text, filters, steps and ranges, sets and language', () => {
      cookieJar = { consent: 'granted', language: 'fr', 'expansion.core': '0' }
      open('?find=Reiher&habitat=wetland&eggs=2-4&wingspan=30-75&bonus=1016&expansion=base,european&lang=de')

      expect(component.query.main).toBe('Reiher')
      expect(component.query.stats.habitat.wetland).toBe(1)
      expect(component.query.bonus).toEqual([1016])
      expect(component.query.eggs).toEqual({ min: 2, max: 4 })
      expect(component.query.wingspan).toEqual({ min: 30, max: 75 })
      expect(component.query.points).toEqual({ min: 0, max: 9 })
      expect(expansionsOn()).toEqual(['core', 'european'])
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

    it('stores nothing for it', () => {
      cookieJar = { consent: 'granted' }
      open('?expansion=base&promo=&lang=de')

      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })

    it('stores only the set the visitor switches, not the sets the link asked for', () => {
      cookieJar = { consent: 'granted', 'expansion.americas': '0' }
      open('?expansion=base&promo=')
      component.toggleExpansion('european')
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
      component.toggleExpansion('asia')

      expect(stored()['expansion.asia']).toBe('0')
      expect(bar.search()).toBe('?fanart=on&expansion=base,european,oceania,americas')
    })
  })

  describe('the language', () => {
    it('chosen by the visitor is stored and loaded, and is not a step in the history', () => {
      cookieJar = { consent: 'denied' }
      open()
      component.query.main = 'Fischadler'
      component.onQueryChange()
      component.languageChange('de')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'de', 180)
      expect(component.language).toBe('de')
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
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
      expect(bar.writes).toEqual([])
    })

    // Nothing is asked before a choice is kept: a first visit's pick is stored like any other,
    // and the address does not have to carry it over a reload.
    it('chosen on a first visit, with nothing kept before, is stored from the pick, and the address does not carry it', () => {
      open()
      component.languageChange('de')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'de', 180)
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
      expect(bar.search()).toBe('')

      // English again: stored too, so that a reload does not bring German back.
      component.languageChange('en')

      expect(stored().language).toBe('en')
      expect(bar.search()).toBe('')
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
      component.pressStep('eggs', 3)
      const writes = bar.writes.length

      bar.back()

      expect(component.query.nest).toEqual({ bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false })
      expect(component.query.eggs).toEqual({ min: 0, max: 6 })
      expect(lastSearch()).toEqual({ ...component.query, type: search.type })
      expect(changeDetector.markForCheck).toHaveBeenCalledTimes(1)

      bar.back()

      expect(component.query).toEqual(defaultQuery())

      bar.forward()
      bar.forward()

      expect(component.query.eggs).toEqual({ min: 3, max: 3 })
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

      // The entry made before the language was changed has an English search in it.
      bar.back()

      expect(component.language).toBe('en')
      expect(dispatched(resetLanguage.type).length).toBe(1)

      bar.forward()

      expect(component.language).toBe('de')
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de', 'de'])
      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
    })
  })

  // The historical plates are one more value of the "Bird display" select, beside the silhouettes
  // and the hand-drawn birds.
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

/**
 * The window's width as the form asks the browser for it: whether the window is wide enough for the
 * filters to stand beside the list. A spec says the width before the form is made (`is`) and changes
 * it under a form that is drawn (`becomes`), which tells the form as a browser does. Every other
 * question to the browser is answered by the browser.
 */
function windowWidth() {
  const ask = window.matchMedia.bind(window)
  const asked = `(min-width: ${FILTERS_BESIDE}px)`
  const listening = new Set<(now: MediaQueryListEvent) => void>()
  const answer = {
    matches: false,
    media: asked,
    addEventListener: (_change: string, listener: (now: MediaQueryListEvent) => void) => listening.add(listener),
    removeEventListener: (_change: string, listener: (now: MediaQueryListEvent) => void) => listening.delete(listener),
  }
  spyOn(window, 'matchMedia').and.callFake((query: string) => query === asked ? answer as unknown as MediaQueryList : ask(query))
  return {
    is(wide: boolean) {
      answer.matches = wide
    },
    becomes(wide: boolean) {
      answer.matches = wide
      listening.forEach(listener => listener({ matches: wide, media: asked } as MediaQueryListEvent))
    },
    /** How many forms listen for a change of the width. */
    listeners: () => listening.size,
  }
}

// What the page hands to the search form: the list.
@Component({
  selector: 'app-page-with-list',
  template: '<app-search><app-display class="handed-in"></app-display></app-search>',
  standalone: false,
})
class PageWithListComponent {}

// Rendered for real this time, because the keyboard handling lives in the template: the toggle is a
// span with role="button", so Enter and Space both have to be wired up by hand.
describe('SearchComponent template', () => {
  let fixture: ComponentFixture<SearchComponent>
  let cookies: jasmine.SpyObj<CookiesService>

  beforeEach(() => {
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule,
      ],
      declarations: [
        SearchComponent, UnderstoodComponent, FilterTileComponent, FilterRangeComponent, FilterChipsComponent, TranslatePipe,
        PageWithListComponent, ...WORDS,
      ],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        TranslatePipe,
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open']) },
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

  /** Whether an element is the last thing of the filters' form: nothing follows it there, in its column or after it. */
  const endsTheForm = (element: Element) => {
    for (let at = element; !at.classList.contains('filters-form'); at = at.parentElement) {
      if (at.nextElementSibling) {
        return false
      }
    }
    return true
  }
  /** The foot of the filters, which follows the form: its buttons, each by its name for a screen reader or else by its class. */
  const footOfTheFilters = () =>
    Array.from(fixture.nativeElement.querySelectorAll('aside.filters > .filters-form + .dock > button') as NodeListOf<HTMLElement>)
      .map(button => button.getAttribute('aria-label') ?? button.classList.item(button.classList.length - 1))
  /** Whether the filters are open, as the button that shows and hides them says it. */
  const filtersOpen = () => fixture.nativeElement.querySelector('.filters-toggle').getAttribute('aria-expanded') === 'true'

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

    it('has a chip while it is on, which switches it off, and is counted on the button that shows the filters', () => {
      const chips = () => Array.from(fixture.nativeElement.querySelectorAll('.found app-filter-chips button.tag')) as HTMLElement[]
      expect(chips()).toEqual([])

      toggle.click()
      fixture.detectChanges()
      expect(chips().map(chip => chip.getAttribute('aria-label'))).toEqual(['Fan Art Pack. Remove.'])
      expect(fixture.nativeElement.querySelector('.filters-toggle .badge').textContent.trim()).toBe('1')

      chips()[0].click()
      fixture.detectChanges()
      expect(fixture.componentInstance.query.fanArt).toBe(false)
      expect(chips()).toEqual([])
    })

    it('toggles on Space without scrolling the page', () => {
      const event = press(' ')

      expect(fixture.componentInstance.query.fanArt).toBe(true)
      expect(event.defaultPrevented).toBe(true)
    })

    // Reset stands in the foot of the filters, which follows the form: the select is the form's last control.
    // After the groups stand the rulings switch, this switch and the select, in that order.
    it('stands after the promo packs, between the rulings switch and the "Bird display" select, and is a stop for Tab', () => {
      const wrapper: HTMLElement = fixture.nativeElement.querySelector('.fan-art-wrapper')

      expect(wrapper.parentElement.previousElementSibling.querySelector('[aria-label="Birds of U.S.A. promo pack, on"]')).not.toBeNull()
      expect(wrapper.previousElementSibling.classList).toContain('rulings-toggle')
      expect(wrapper.nextElementSibling.classList).toContain('assetPack-wrapper')
      expect(endsTheForm(wrapper.nextElementSibling)).toBe(true)
      expect(fixture.nativeElement.querySelector('.filters-form + .dock button[aria-label="Reset all filters"]')).not.toBeNull()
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

    it('has no chip for a query that asks for the filter', () => {
      fixture.componentInstance.query = { ...fixture.componentInstance.query, fanArt: true }
      fixture.componentInstance.onQueryChange()
      fixture.detectChanges()

      expect(form().querySelectorAll('app-filter-chips button.tag').length).toBe(0)
      expect(form().querySelector('.filters-toggle .badge')).toBeNull()
    })

    it('draws no switch, no count and no row for it', () => {
      expect(form().querySelector('.fan-art-toggle, .fan-art-wrapper, .fan-art-count')).toBeNull()
      // The tiles, the steps and the pills of the filters say whether they are pressed. Nothing else in the form does.
      const others = Array.from(form().querySelectorAll('[aria-pressed]'))
        .filter(button => !button.matches('button.tile, button.step, button.pill'))
      expect(others).toEqual([])
    })

    it('says nothing of the pack, to the eye or to a screen reader', () => {
      const said = [
        form().textContent,
        ...Array.from(form().querySelectorAll('*')).flatMap(el => Array.from(el.attributes).map(attribute => attribute.value)),
      ].join(' ')

      expect(said).not.toMatch(/fan\s*art|palette/i)
      expect(form().textContent).not.toContain('255')
    })

    // After the promo packs stand the rulings switch and the "Bird display" select: where the Fan
    // Art Pack's switch stood between the two there is nothing. Reset is in the foot of the filters,
    // which follows the form, after the button that shows the list.
    it('has the rulings switch and the "Bird display" select after the promo packs and then, in the foot, Reset alone', () => {
      const packs: HTMLElement = form().querySelector('[aria-label="Birds of U.S.A. promo pack, on"]').closest('section')
      const after = packs.nextElementSibling

      expect(Array.from(after.children).map(child => child.classList.item(child.classList.length - 1)))
        .toEqual(['rulings-toggle', 'assetPack-wrapper'])
      expect(endsTheForm(after.lastElementChild)).toBe(true)
      expect(footOfTheFilters()).toEqual(['show-cards', 'Reset all filters'])
      // The six packs are buttons, each a stop for Tab. Their group holds no other stop.
      const stops = Array.from(packs.querySelectorAll('[tabindex], button, a, input, select'))
      expect(stops.map(stop => stop.getAttribute('aria-label'))).toEqual([
        'Additional Asian Avians promo pack, on', 'British Birds promo pack, on', 'Birds of Canada promo pack, on',
        'Birds of Continental Europe promo pack, on', 'Birds of New Zealand promo pack, on', 'Birds of U.S.A. promo pack, on',
      ])
    })

    // The language's button stands among the filters, in a group of its own. From the beaks down
    // the form holds the bonus cards, the language, the sets, the promo packs and the bird display,
    // and Reset follows in the foot of the filters. The search row and the row under it hold neither
    // the language nor the bird display.
    it('holds the language\'s button, the expansions, the promo packs and the "Bird display" select in that order, then Reset', () => {
      const groups = Array.from(form().querySelectorAll('.filters-form > .fgroup')) as HTMLElement[]
      const part = (group: Element) => group.querySelector('app-language-picker') ? 'language'
        : group.getAttribute('aria-labelledby') === 'fg-expansions' ? 'expansions'
        : group.getAttribute('aria-labelledby') === 'fg-packs' ? 'promo packs'
        : group.querySelector('.assetPack-wrapper') ? 'bird display' : null

      expect(groups.map(part).filter(Boolean)).toEqual(['language', 'expansions', 'promo packs', 'bird display'])
      expect(form().querySelectorAll('app-language-picker').length).toBe(1)
      expect(endsTheForm(form().querySelector('.assetPack-wrapper'))).toBe(true)
      expect(footOfTheFilters()).toEqual(['show-cards', 'Reset all filters'])
      expect(form().querySelectorAll('.fieldrow app-language-picker, .fieldrow .assetPack-wrapper').length).toBe(0)
      expect(form().querySelectorAll('.found app-language-picker, .found .assetPack-wrapper').length).toBe(0)
    })

    // The select used to be drawn only while the search text was `images`. That word is a search
    // like any other now, and the select stands where it stood with it.
    it('keeps the "Bird display" select between the promo packs and Reset whatever the search text is', () => {
      const between = () => {
        const packs: HTMLElement = form().querySelector('[aria-label="Birds of U.S.A. promo pack, on"]').closest('section')
        const select = packs.nextElementSibling.lastElementChild
        return [select.className, endsTheForm(select), ...footOfTheFilters()]
      }
      const input: HTMLInputElement = form().querySelector('input.main-field')

      for (const typed of ['images', 'heron', '']) {
        input.value = typed
        input.dispatchEvent(new Event('input'))
        fixture.detectChanges()
        expect(between()).withContext(`"${typed}"`).toEqual(['assetPack-wrapper', true, 'show-cards', 'Reset all filters'])
      }
    })
  })

  // The plates have no control of their own in the panel. They are a value of the "Bird display"
  // select, which is always there, and the value a visitor who chose nothing finds in it.
  describe('the bird display select', () => {
    const select = () => fixture.nativeElement.querySelector('.assetPack-select') as HTMLElement
    const type = (text: string) => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('input.main-field')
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

  // The six counts of the list are the tiles of the first two groups of the filters, in every
  // window: the three kinds of card and the three habitats, each with its number under its word.
  // The search row is no button and holds none of them.
  describe('the six counts', () => {
    const six = () => Array.from(fixture.nativeElement.querySelectorAll('aside.filters .filters-form button.stats-entry')) as HTMLElement[]
    const counted = (state: object) => TestBed.inject(MockStore).setState({ app: {
      activeBonusCards: [], bonusCards: [], translatedContent: {},
      displayedStats: {
        rulingCards: 0, fanArtCards: 255, birdCards: 707, hummingbirdCards: 40, bonusCards: 61,
        habitat: { forest: 363, grassland: 338, wetland: 336 }, ...state,
      },
    } })

    it('stand once, as the tiles of the first two groups of the filters, in a wide window and in a narrow one', () => {
      const width = windowWidth()
      for (const wide of [true, false]) {
        width.is(wide)
        fixture.destroy()
        fixture = TestBed.createComponent(SearchComponent)
        fixture.detectChanges()
        expect(six().length).withContext(wide ? 'wide' : 'narrow').toBe(6)
        expect(six().map(tile => tile.closest('section').getAttribute('aria-labelledby'))).toEqual([
          'fg-kind', 'fg-kind', 'fg-kind', 'fg-habitat', 'fg-habitat', 'fg-habitat',
        ])
        expect(fixture.nativeElement.querySelector('.fieldrow .stats-entry, .found .stats-entry'))
          .withContext(wide ? 'wide' : 'narrow').toBeNull()

        // A window that changes its width leaves them where they are.
        width.becomes(!wide)
        fixture.detectChanges()
        expect(six().length).withContext(wide ? 'wide, then narrow' : 'narrow, then wide').toBe(6)
      }
    })

    it('are named by their number and what they count, and show the number as a small second line', () => {
      counted({})
      fixture.detectChanges()

      // A kind of card is in the list from the start, and says so. A habitat is no filter until it is pressed.
      expect(six().map(tile => tile.getAttribute('aria-label'))).toEqual([
        '707 birds, on', '40 hummingbirds, on', '61 bonus cards, on', '363 forest birds', '338 grassland birds', '336 wetland birds',
      ])
      expect(six().map(tile => tile.querySelector('.tile-n').textContent)).toEqual(['707', '40', '61', '363', '338', '336'])
      expect(six().map(tile => tile.querySelector('.tile-name').textContent)).toEqual([
        'birds', 'hummingbirds', 'bonus cards', 'Forest', 'Grassland', 'Wetland',
      ])
      // The picture says nothing a second time.
      for (const tile of six())
        expect(tile.querySelector('img').getAttribute('alt')).toBe('')
    })

    it('follow the list: another number is another name', () => {
      counted({ birdCards: 12, habitat: { forest: 5, grassland: 0, wetland: 7 } })
      fixture.detectChanges()

      expect(six().map(tile => tile.getAttribute('aria-label'))).toEqual([
        '12 birds, on', '40 hummingbirds, on', '61 bonus cards, on', '5 forest birds', '0 grassland birds', '7 wetland birds',
      ])
    })

    it('take a kind of card out of the list at a press and put it back at the next, and say which way it is', () => {
      const birds = () => six()[0]
      birds().click()
      fixture.detectChanges()

      expect(fixture.componentInstance.query.stats.birds).toBe(false)
      expect(birds().getAttribute('aria-pressed')).toBe('false')
      expect(birds().getAttribute('aria-label')).toBe('0 birds')
      expect(birds().querySelector('.tile-badge')).toBeNull()

      birds().click()
      fixture.detectChanges()
      expect(fixture.componentInstance.query.stats.birds).toBe(true)
      expect(birds().getAttribute('aria-pressed')).toBe('true')
      expect(birds().querySelector('.tile-badge').textContent).toBe('on')
    })

    it('take a habitat through its three states, and leave its number out of its name while its birds are left out', () => {
      counted({})
      const forest = () => six()[3]
      forest().click()
      fixture.detectChanges()
      expect(fixture.componentInstance.query.stats.habitat.forest).toBe(1)
      expect(forest().getAttribute('aria-label')).toBe('363 forest birds, on')
      expect(forest().getAttribute('aria-pressed')).toBe('true')
      expect(forest().getAttribute('aria-describedby')).toBe('food-state-1')

      forest().click()
      fixture.detectChanges()
      expect(fixture.componentInstance.query.stats.habitat.forest).toBe(2)
      expect(forest().getAttribute('aria-label')).toBe('forest birds excluded')
      expect(forest().getAttribute('aria-label')).not.toMatch(/\d/)
      expect(forest().getAttribute('aria-pressed')).toBe('true')
      expect(forest().querySelector('.tile-badge').textContent).toBe('not')
      expect(forest().getAttribute('aria-describedby')).toBe('food-state-2')
      // The number is still what the tile shows.
      expect(forest().querySelector('.tile-n').textContent).toBe('363')

      forest().click()
      fixture.detectChanges()
      expect(fixture.componentInstance.query.stats.habitat.forest).toBe(0)
      expect(forest().getAttribute('aria-pressed')).toBe('false')
      expect(forest().getAttribute('aria-label')).toBe('363 forest birds')
      expect(forest().getAttribute('aria-describedby')).toBe('food-state-0')
    })

    it('leave the two other habitats as they were while one goes through its three states', () => {
      counted({})
      const others = () => six().slice(4)
      for (const state of [1, 2, 0]) {
        six()[3].click()
        fixture.detectChanges()

        expect(fixture.componentInstance.query.stats.habitat).withContext(`forest at ${state}`)
          .toEqual({ forest: state, grassland: 0, wetland: 0 })
        expect(others().map(tile => tile.getAttribute('aria-label'))).withContext(`forest at ${state}`)
          .toEqual(['338 grassland birds', '336 wetland birds'])
        expect(others().map(tile => tile.getAttribute('aria-pressed'))).toEqual(['false', 'false'])
        expect(others().map(tile => tile.getAttribute('aria-describedby'))).toEqual(['food-state-0', 'food-state-0'])
        expect(others().map(tile => tile.querySelector('.tile-badge'))).toEqual([null, null])
      }
      // The three kinds of card were not touched either.
      expect(six().slice(0, 3).map(tile => tile.getAttribute('aria-label')))
        .toEqual(['707 birds, on', '40 hummingbirds, on', '61 bonus cards, on'])
    })

    it('are described by a line for each state that says the state and what the next press does, and no two alike', () => {
      expect(new Set(THREE_STATES).size).toBe(3)
      for (const line of THREE_STATES)
        expect(line).toMatch(/^[^.]+\. Press to [^.]+\.$/)
      // The lines a habitat's tile names are the three of the form, each once.
      const lines = ['food-state-0', 'food-state-1', 'food-state-2']
        .map(id => fixture.nativeElement.querySelectorAll(`#${id}`) as NodeListOf<HTMLElement>)
      expect(lines.map(found => found.length)).toEqual([1, 1, 1])
      expect(lines.map(found => found[0].textContent)).toEqual([...THREE_STATES])
    })
  })

  // The search field stands in a row of its own, which is no button: no key and no click in the row
  // shows or hides the filters, and no key there is cancelled, so the field types it and a button
  // of the row is pressed by it. While the field stood in the header of a panel, the header took
  // every Enter and Space that reached it, opened or closed the panel and cancelled the key.
  describe('keys in the search row', () => {
    let input: HTMLInputElement

    // With the keyCode a browser sends, because that is how an Enter of an input method is told.
    const keydown = (target: HTMLElement, key: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key, keyCode: key === 'Enter' ? 13 : 32, cancelable: true, bubbles: true, ...init
      })
      target.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }
    const clearButton = () => {
      input.value = 'osprey'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      return fixture.nativeElement.querySelector('.fieldrow button.fieldbtn') as HTMLElement
    }
    // What the component asks to tell a phone from a desktop, answered here and not by the
    // machine the specs run on.
    const mainPointerIs = (pointer: 'finger' | 'mouse') => {
      const matchMedia = window.matchMedia.bind(window)
      spyOn(window, 'matchMedia').and.callFake((query: string) =>
        query === '(pointer: coarse)' ? { matches: pointer === 'finger' } as MediaQueryList : matchMedia(query))
    }
    /** The filters shown or hidden, as a press on their button leaves them. */
    const filtersAre = (open: boolean) => {
      if (filtersOpen() !== open) {
        fixture.nativeElement.querySelector('.filters-toggle').click()
        fixture.detectChanges()
      }
      expect(filtersOpen()).toBe(open)
    }

    beforeEach(() => {
      input = fixture.nativeElement.querySelector('.fieldrow input.main-field')
    })

    it('leaves the filters closed on Enter in the search field', () => {
      filtersAre(false)
      const event = keydown(input, 'Enter')

      expect(filtersOpen()).toBe(false)
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves the filters open on Enter in the search field', () => {
      filtersAre(true)

      const event = keydown(input, 'Enter')

      expect(filtersOpen()).toBe(true)
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves Space in the search field to type a space', () => {
      for (const open of [false, true]) {
        filtersAre(open)
        const event = keydown(input, ' ')

        expect(filtersOpen()).toBe(open)
        expect(event.defaultPrevented).toBe(false)
      }
    })

    it('leaves Enter and Space on the clear button to press the button', () => {
      const clear = clearButton()

      for (const open of [false, true]) {
        filtersAre(open)
        for (const key of ['Enter', ' '] as const) {
          const event = keydown(clear, key)

          expect(filtersOpen()).toBe(open)
          expect(event.defaultPrevented).toBe(false)
        }
      }
    })

    // The six counts are buttons, which take the focus and which the browser clicks at Enter and at
    // Space by itself. They stand at the head of the filters, where a key on one is the count's
    // alone: it hides nothing, and it is not cancelled, or the tile would not be pressed.
    it('leaves Enter and Space on a count to press the count, and the filters as they are', () => {
      const stats = fixture.nativeElement.querySelector('aside.filters .filters-form button.stats-entry') as HTMLElement
      expect(stats).not.toBeNull()
      filtersAre(true)

      for (const key of ['Enter', ' '] as const) {
        const event = keydown(stats, key)

        expect(filtersOpen()).toBe(true)
        expect(event.defaultPrevented).toBe(false)
      }
    })

    // The row is no button. Only the two buttons that say "Filters" show and hide the filters.
    it('shows and hides nothing on a click, on Enter or on Space in the row itself, around the field or on it', () => {
      const places = ['.fieldrow', '.fieldrow-in', '.perch', 'input.main-field', '.hintrow', '.hint']
        .map(place => fixture.nativeElement.querySelector(place) as HTMLElement)
      expect(places.every(Boolean)).toBe(true)
      expect(fixture.nativeElement.querySelector('.fieldrow').closest('button, [role="button"], [tabindex]')).toBeNull()

      for (const open of [false, true]) {
        filtersAre(open)
        for (const place of places) {
          place.click()
          fixture.detectChanges()
          expect(filtersOpen()).withContext(`a click on ${place.className}`).toBe(open)
          for (const key of ['Enter', ' '] as const) {
            expect(keydown(place, key).defaultPrevented).withContext(`${key} on ${place.className}`).toBe(false)
            expect(filtersOpen()).withContext(`${key} on ${place.className}`).toBe(open)
          }
        }
      }
    })

    it('keeps the focus in the field on Enter where the main pointer is a mouse', () => {
      mainPointerIs('mouse')
      input.focus()
      keydown(input, 'Enter')

      expect(document.activeElement).toBe(input)
    })

    // A phone: giving up the focus is what puts the on-screen keyboard away.
    it('gives up the focus on Enter where the main pointer is a finger', () => {
      filtersAre(false)
      mainPointerIs('finger')
      input.focus()
      expect(document.activeElement).toBe(input)
      keydown(input, 'Enter')

      expect(document.activeElement).not.toBe(input)
      expect(filtersOpen()).toBe(false)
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

    // Such an Enter does nothing, as it did nothing while the field stood in a header that never
    // acted on Enter with a modifier held. Only a hardware keyboard can send one.
    it('keeps the focus on Enter with Shift, Ctrl, Alt or Meta held', () => {
      filtersAre(false)
      mainPointerIs('finger')
      input.focus()

      for (const modifier of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey'] as const) {
        keydown(input, 'Enter', { [modifier]: true })

        expect(document.activeElement).withContext(modifier).toBe(input)
        expect(filtersOpen()).withContext(modifier).toBe(false)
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

  // The tiles of the filters: what a press does, what the group then shows, and what the keyboard
  // and a screen reader get. Rendered, because the tiles and their state are the template's.
  // The groups of the filters: tiles with a picture and a word, a button for each number of eggs and
  // of food cost, and two typed ranges.
  describe('the groups of the filters', () => {
    const headings = () => Array.from(fixture.nativeElement.querySelectorAll('.filters-form section.fgroup') as NodeListOf<HTMLElement>)
      .map(section => document.getElementById(section.getAttribute('aria-labelledby')))

    it('are sections, each named by its heading, in this order', () => {
      expect(headings().every(heading => heading?.tagName === 'H3')).toBe(true)
      expect(headings().map(heading => heading.textContent.trim())).toEqual([
        'Card kind', 'Habitat', 'Food in the cost', 'Nest', 'Power colour', 'Eggs', 'Points', 'Wingspan', 'food cost', 'Beak direction',
        'Fits a bonus card', 'Language', 'Expansions', 'Promo packs',
      ])
    })

    it('say how a filter of three states is pressed, and what Reset keeps, where that is', () => {
      const hints = Array.from(fixture.nativeElement.querySelectorAll('.filters-form .fhint') as NodeListOf<HTMLElement>)
        .map(hint => [hint.closest('section').getAttribute('aria-labelledby'), hint.textContent])

      expect(hints).toEqual([
        ['fg-habitat', 'Press once for cards with it, twice for cards without it.'],
        ['fg-food', 'Press once for cards with it, twice for cards without it.'],
        ['fg-expansions', '“Reset” keeps the expansions and promo packs chosen here.'],
      ])
    })

    it('are followed by what the groups have no place for: the rulings switch and the "Bird display" select', () => {
      const more = fixture.nativeElement.querySelector('.filters-form > .more') as HTMLElement

      expect(more.previousElementSibling.getAttribute('aria-labelledby')).toBe('fg-packs')
      expect(Array.from(more.children).map(child => child.classList.item(child.classList.length - 1)))
        .toEqual(['rulings-toggle', 'assetPack-wrapper'])
      expect(more.nextElementSibling).toBeNull()
    })
  })

  describe('the tiles of the filters', () => {
    const KINDS = ['0 birds', '0 hummingbirds', '0 bonus cards']
    const HABITATS = ['0 forest birds', '0 grassland birds', '0 wetland birds']
    const POWERS = ['brown power', 'pink power', 'white power', 'teal power', 'yellow power']
    const FOODS = ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild (food)', 'no-food']
    const NESTS = ['bowl nest', 'cavity nest', 'ground nest', 'platform nest', 'wild nest', 'no nest']
    const BEAKS = ['beak pointing left', 'beak pointing right', 'Beak direction: Neither']
    const EXPANSIONS = ['Base game', 'European expansion', 'Oceania expansion', 'Asia', 'Americas expansion']
    const PACKS = [
      'Additional Asian Avians promo pack', 'British Birds promo pack', 'Birds of Canada promo pack',
      'Birds of Continental Europe promo pack', 'Birds of New Zealand promo pack', 'Birds of U.S.A. promo pack',
    ]
    const ALL = [...KINDS, ...HABITATS, ...FOODS, ...NESTS, ...POWERS, ...BEAKS, ...EXPANSIONS, ...PACKS]

    const component = () => fixture.componentInstance
    const tiles = () => Array.from(fixture.nativeElement.querySelectorAll('.filters-form button.tile')) as HTMLElement[]
    /**
     * A tile by its name, whatever it is set to: the name as it is, with ", on" after it,
     * or of a habitat without its number and left out.
     */
    const tile = (name: string) => tiles().find(each => {
      const label = each.getAttribute('aria-label')
      return label === name || label === `${name}, on` || label === `${name.replace(/^0 /, '')} excluded`
    })
    const click = (...names: string[]) => names.forEach(name => {
      tile(name).click()
      fixture.detectChanges()
    })
    const where = (names: string[], test: (button: HTMLElement) => boolean) => names.filter(name => test(tile(name)))
    /** The tiles a screen reader hears as pressed. */
    const pressed = (names: string[]) => where(names, each => each.getAttribute('aria-pressed') === 'true')
    /** The word on the corner of a tile's picture, or null. */
    const corner = (name: string) => tile(name).querySelector('.tile-badge')?.textContent ?? null
    const key = (target: HTMLElement, name: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key: name, cancelable: true, bubbles: true, ...init })
      target.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }

    it('are buttons, which the keyboard reaches and Space and Enter press, each named after what it shows', () => {
      for (const name of ALL) {
        expect(tile(name)).withContext(name).toBeDefined()
        expect(tile(name).tagName).withContext(name).toBe('BUTTON')
        expect(tile(name).getAttribute('type')).withContext(name).toBe('button')
        expect(tile(name).hasAttribute('tabindex')).withContext(name).toBe(false)
        expect(tile(name).hasAttribute('role')).withContext(name).toBe(false)
      }
      expect(tiles().length).toBe(ALL.length)
      expect(ALL.length).toBe(39)
    })

    it('show a picture that says nothing a second time, and words where the site has no picture', () => {
      for (const name of ALL.filter(each => each !== 'Beak direction: Neither'))
        expect(tile(name).querySelector('.tile-pic img').getAttribute('alt')).withContext(name).toBe('')

      const neither = tile('Beak direction: Neither')
      expect(neither.querySelector('img')).toBeNull()
      expect(neither.querySelector('.tile-pic .tile-none').textContent).toBe('no side')
      expect(neither.querySelector('.tile-name').textContent).toBe('Neither')
    })

    it('have the word under the picture, and under a power colour what a card prints before such a power', () => {
      expect(FOODS.map(name => tile(name).querySelector('.tile-name').textContent))
        .toEqual(['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild', 'no food'])
      expect(POWERS.map(name => tile(name).querySelector('.tile-small').textContent))
        .toEqual(['WHEN ACTIVATED', 'ONCE BETWEEN TURNS', 'WHEN PLAYED', 'ROUND END', 'GAME END'])
      expect(POWERS.every(name => tile(name).classList.contains('wide'))).toBe(true)
      expect(NESTS.some(name => tile(name).classList.contains('wide'))).toBe(false)
    })

    // A group a bird has one value of starts with every value in the list and no tile on: tiles that
    // all said "on" would ask to be switched off one by one. The switches a player's own sets are,
    // and the kinds of card, are on from the start.
    it('start with every power and nest in the list, no food or habitat asked for and no beak chosen: only the switches are on', () => {
      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(pressed([...HABITATS, ...FOODS, ...NESTS, ...POWERS, ...BEAKS])).toEqual([])
      expect(pressed([...KINDS, ...EXPANSIONS, ...PACKS])).toEqual([...KINDS, ...EXPANSIONS, ...PACKS])
    })

    // On and left out are never said by colour alone.
    it('say what they are set to three ways at once: to a screen reader as pressed and in their name, and in a word on the picture', () => {
      for (const name of [...HABITATS, ...FOODS, ...NESTS, ...POWERS, ...BEAKS]) {
        expect(tile(name).getAttribute('aria-label')).withContext(name).toBe(name)
        expect(tile(name).getAttribute('data-state')).withContext(name).toBe('0')
        expect(corner(name)).withContext(name).toBeNull()
      }
      for (const name of [...KINDS, ...EXPANSIONS, ...PACKS]) {
        expect(tile(name).getAttribute('aria-label')).withContext(name).toBe(`${name}, on`)
        expect(corner(name)).withContext(name).toBe('on')
      }

      click('yellow power', 'ground nest', 'beak pointing left', 'fish')
      for (const name of ['yellow power', 'ground nest', 'beak pointing left', 'fish']) {
        expect(tile(name).getAttribute('aria-pressed')).withContext(name).toBe('true')
        expect(tile(name).getAttribute('aria-label')).withContext(name).toBe(`${name}, on`)
        expect(tile(name).getAttribute('data-state')).withContext(name).toBe('1')
        expect(corner(name)).withContext(name).toBe('on')
        // The word on the picture is for the eye: the name has said it.
        expect(tile(name).querySelector('.tile-badge').getAttribute('aria-hidden')).toBe('true')
      }

      // A food that must not be there is an answer too: pressed, with a name and a word of its own.
      click('fish')
      const fish = tiles().find(each => each.getAttribute('aria-label') === 'fish excluded')
      expect(fish.getAttribute('aria-pressed')).toBe('true')
      expect(fish.getAttribute('data-state')).toBe('2')
      expect(fish.querySelector('.tile-badge').textContent).toBe('not')
    })

    it('keep only the power colour that was pressed', () => {
      click('yellow power')

      expect(component().query.colors).toEqual({ brown: false, pink: false, white: false, teal: false, yellow: true })
      expect(pressed(POWERS)).toEqual(['yellow power'])
      // The other groups are as they were.
      expect(component().query.nest).toEqual(defaultQuery().nest)
      expect(pressed(NESTS)).toEqual([])
    })

    it('add a second colour with the next press, and take a colour away with a press on one that is on', () => {
      click('yellow power', 'pink power')
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])

      click('yellow power')
      expect(pressed(POWERS)).toEqual(['pink power'])
    })

    it('show every colour again when the last one is switched off, and no tile is on then', () => {
      click('yellow power', 'yellow power')

      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(pressed(POWERS)).toEqual([])
    })

    it('do the same for the nests', () => {
      click('ground nest')
      expect(component().query.nest).toEqual({ bowl: false, cavity: false, ground: true, none: false, platform: false, wild: false })
      expect(pressed(NESTS)).toEqual(['ground nest'])

      click('platform nest')
      expect(pressed(NESTS)).toEqual(['ground nest', 'platform nest'])

      click('ground nest', 'platform nest')
      expect(component().query.nest).toEqual(defaultQuery().nest)
    })

    // The query has two switches for the beak, left and right: both on is no filter, and neither on
    // keeps the birds whose beak points neither way. The three tiles say one of the three, or none.
    it('keep the one way a beak points that was pressed: left, right or neither, and never two of them', () => {
      click('beak pointing left')
      expect(component().query.beak).toEqual({ left: true, right: false })
      expect(pressed(BEAKS)).toEqual(['beak pointing left'])

      click('beak pointing right')
      expect(component().query.beak).toEqual({ left: false, right: true })
      expect(pressed(BEAKS)).toEqual(['beak pointing right'])

      click('Beak direction: Neither')
      expect(component().query.beak).toEqual({ left: false, right: false })
      expect(pressed(BEAKS)).toEqual(['Beak direction: Neither'])
      expect(tile('Beak direction: Neither').getAttribute('aria-label')).toBe('Beak direction: Neither, on')
    })

    it('take the beak\'s filter away at a press on the tile that is on, whichever it is', () => {
      for (const name of BEAKS) {
        click(name, name)

        expect(component().query.beak).withContext(name).toEqual({ left: true, right: true })
        expect(pressed(BEAKS)).withContext(name).toEqual([])
      }
    })

    it('read the beak from the query: an address that asks for one way, or for neither, shows that tile on', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      click('beak pointing left', 'Beak direction: Neither')
      expect(bar.search()).toBe('?beak=')

      bar.back()
      fixture.detectChanges()
      expect(bar.search()).toBe('?beak=left')
      expect(pressed(BEAKS)).toEqual(['beak pointing left'])

      bar.back()
      fixture.detectChanges()
      expect(pressed(BEAKS)).toEqual([])
    })

    it('take a food through its three states: not asked for, must have, must not have', () => {
      expect(tile('fish').getAttribute('aria-pressed')).toBe('false')

      click('fish')
      expect(component().query.food.fish).toBe(1)
      expect(tile('fish').getAttribute('aria-label')).toBe('fish, on')
      expect(pressed(FOODS)).toEqual(['fish'])

      click('fish')
      expect(component().query.food.fish).toBe(2)
      expect(tiles().filter(each => /^fish/.test(each.getAttribute('aria-label'))).map(each => each.getAttribute('aria-label')))
        .toEqual(['fish excluded'])

      tiles().find(each => each.getAttribute('aria-label') === 'fish excluded').click()
      fixture.detectChanges()
      expect(component().query.food.fish).toBe(0)
      expect(tile('fish').getAttribute('aria-label')).toBe('fish')
      expect(tile('fish').getAttribute('aria-pressed')).toBe('false')
    })

    // A player's own sets: one press for each, on or off.
    it('switch one promo pack with one press, which is on from the start', () => {
      click('British Birds promo pack')

      expect(component().query.promoPack).toEqual({ ...defaultQuery().promoPack, promoUK: false })
      expect(pressed(PACKS)).toEqual(PACKS.filter(name => name !== 'British Birds promo pack'))
      expect(tile('British Birds promo pack').getAttribute('aria-label')).toBe('British Birds promo pack')
      expect(corner('British Birds promo pack')).toBeNull()
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.promoUK', '0', 365)

      click('British Birds promo pack')
      expect(component().query.promoPack).toEqual(defaultQuery().promoPack)
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.promoUK', '1', 365)
    })

    it('switch one expansion with one press, keep it for the visitor and look for the bonus cards of the sets that are left', () => {
      const store = TestBed.inject(MockStore)
      spyOn(store, 'dispatch').and.callThrough()
      click('Oceania expansion')

      expect(component().query.expansion).toEqual({ ...defaultQuery().expansion, oceania: false })
      expect(pressed(EXPANSIONS)).toEqual(EXPANSIONS.filter(name => name !== 'Oceania expansion'))
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.oceania', '0', 365)
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.core', '1', 365)
      const bonus = (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
        .filter(action => action.type === bonusCardSearch.type)
      expect(bonus.length).toBe(1)
      expect(bonus[0].expansion.oceania).toBe(false)

      // With none of them on the list has no card, as it had with none chosen in the list of expansions.
      click(...EXPANSIONS.filter(name => name !== 'Oceania expansion'))
      expect(component().query.expansion).toEqual({ core: false, european: false, oceania: false, asia: false, americas: false })
      expect(pressed(EXPANSIONS)).toEqual([])
    })

    it('leave out the colours and the food no switched-on set has, and still keep one colour on a press', () => {
      // The base game alone: no teal or yellow power in it, and no nectar.
      click(...EXPANSIONS.slice(1), ...PACKS)
      expect(pressed([...EXPANSIONS, ...PACKS])).toEqual(['Base game'])

      expect(tile('teal power')).toBeUndefined()
      expect(tile('yellow power')).toBeUndefined()
      expect(tile('nectar')).toBeUndefined()

      click('pink power')
      expect(component().query.colors).toEqual({ brown: false, pink: true, white: false, teal: false, yellow: false })

      // With the three colours on screen all on, the two without a tile are on again as well.
      click('brown power', 'white power')
      expect(component().query.colors).toEqual(defaultQuery().colors)
    })

    // A colour without a tile can be off all the same: picked away while it had one, or left out
    // by a link (`?power=brown,pink,white&expansion=base&promo=`). No bird on the list has it, so
    // the group takes nothing out of the list and says so: no tile is on. The pick itself is kept,
    // in the query and in the address, and shows again when the tiles are back.
    it('keep a pick while the colours it left out have no tile: nothing is on until they are back', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      click('brown power', 'pink power', 'white power')
      const picked = { brown: true, pink: true, white: true, teal: false, yellow: false }
      expect(pressed(POWERS)).toEqual(['brown power', 'pink power', 'white power'])

      click(...EXPANSIONS.slice(1), ...PACKS)

      expect(tile('teal power')).toBeUndefined()
      expect(tile('yellow power')).toBeUndefined()
      expect(pressed(POWERS.slice(0, 3))).toEqual([])
      expect(component().query.colors).toEqual(picked)
      expect(bar.search()).toBe('?power=brown,pink,white&expansion=base&promo=')

      // The Asian promo pack has both a teal and a yellow power.
      click('Additional Asian Avians promo pack')

      expect(pressed(POWERS)).toEqual(['brown power', 'pink power', 'white power'])
    })

    // A tile is a real button: the browser clicks it at Enter and at Space by itself, so neither is
    // cancelled. It also clicks at every repeat of an Enter that is held, and those are.
    it('leave Enter and Space to the browser, and cancel the repeats of an Enter that is held', () => {
      const names = ['yellow power', 'fish', 'ground nest', 'beak pointing left', 'British Birds promo pack', '0 birds', '0 forest birds']
      for (const name of names) {
        expect(key(tile(name), 'Enter').defaultPrevented).withContext(name).toBe(false)
        expect(key(tile(name), ' ').defaultPrevented).withContext(name).toBe(false)
        expect(key(tile(name), 'Enter', { repeat: true }).defaultPrevented).withContext(name).toBe(true)
      }
      // No key handler of the form presses a tile a second time.
      expect(component().query).toEqual(defaultQuery())
    })

    it('say which control they are to the count, and each which one of its group it is', () => {
      const counted = (names: string[]) => [...new Set(names.map(name => tile(name).getAttribute('appCount')))]

      expect(counted(KINDS)).toEqual(['filter-card-kinds'])
      expect(counted(HABITATS)).toEqual(['filter-habitats'])
      expect(counted(FOODS)).toEqual(['filter-food'])
      expect(counted(NESTS)).toEqual(['filter-nest'])
      expect(counted(POWERS)).toEqual(['filter-power'])
      expect(counted(BEAKS)).toEqual(['filter-beak'])
      expect(counted(EXPANSIONS)).toEqual(['filter-expansions'])
      expect(counted(PACKS)).toEqual(['filter-packs'])
    })
  })

  // What a screen reader calls a tile and what stands under its picture are texts of the
  // translators' sheet: the language's where it has them, and English where it has not. The words
  // under the picture then say that they are English. The tile's name cannot: the tile holds words
  // of its own, and a language on it would be the language of all of them.
  describe('the words of the tiles, in another language', () => {
    const speak = (translated: { [text: string]: string }) => {
      const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, translatedContent, language: 'de',
      } })
      fixture.detectChanges()
    }
    const named = (name: string) => fixture.nativeElement.querySelector(`.filters-form [aria-label="${name}"]`) as HTMLElement
    const says = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
    const press = (name: string) => {
      named(name).click()
      fixture.detectChanges()
    }

    it('are English and say so where the language has none for them', () => {
      speak({})

      for (const name of ['brown power', 'fish', 'wild (food)', 'ground nest', 'beak pointing left', 'Birds of Canada promo pack, on']) {
        expect(named(name)).withContext(name).not.toBeNull()
        expect(says(named(name))).withContext(name).toEqual([null, null])
        expect(says(named(name).querySelector('.tile-name'))).withContext(name).toEqual(['en', 'ltr'])
      }
      expect(says(named('brown power').querySelector('.tile-small'))).toEqual(['en', 'ltr'])
      expect(says(named('Birds of Canada promo pack, on').querySelector('.tile-badge'))).toEqual(['en', 'ltr'])
      press('fish')
      press('fish, on')
      expect(says(named('fish excluded').querySelector('.tile-badge'))).toEqual(['en', 'ltr'])
      // The headings and the lines of the groups.
      for (const text of ['Card kind', 'Power colour', 'Press once for cards with it, twice for cards without it.']) {
        const lines = '.filters-form h3, .filters-form h3 span, .filters-form .fhint'
        const element = Array.from(fixture.nativeElement.querySelectorAll(lines) as NodeListOf<HTMLElement>)
          .find(each => each.textContent === text && !each.children.length)
        expect(says(element)).withContext(text).toEqual(['en', 'ltr'])
      }
    })

    it('are the language\'s where it has them, and then say nothing of a language', () => {
      speak({
        'brown power': 'braune Fähigkeit', brown: 'braun', fish: 'Fisch', '{food} excluded': '{food} ausgeschlossen',
        'ground nest': 'Bodennest', 'beak pointing left': 'Schnabel nach links', '{pack} promo pack': 'Promo-Set {pack}',
        on: 'an', not: 'nicht', Habitat: 'Lebensraum',
      })

      for (const name of ['braune Fähigkeit', 'Fisch', 'Bodennest', 'Schnabel nach links', 'Promo-Set Birds of Canada, an']) {
        expect(named(name)).withContext(name).not.toBeNull()
        expect(named(name).tagName).withContext(name).toBe('BUTTON')
      }
      expect(named('braune Fähigkeit').querySelector('.tile-name').textContent).toBe('braun')
      expect(says(named('braune Fähigkeit').querySelector('.tile-name'))).toEqual([null, null])
      expect(says(named('Fisch').querySelector('.tile-name'))).toEqual([null, null])
      expect(named('Promo-Set Birds of Canada, an').querySelector('.tile-badge').textContent).toBe('an')
      expect(says(named('Promo-Set Birds of Canada, an').querySelector('.tile-badge'))).toEqual([null, null])
      expect(document.getElementById('fg-habitat').textContent).toBe('Lebensraum')
      expect(says(document.getElementById('fg-habitat'))).toEqual([null, null])
      // The words the language lacks stay English beside them, and say so.
      expect(says(named('pink power').querySelector('.tile-name'))).toEqual(['en', 'ltr'])
      expect(says(named('seed').querySelector('.tile-name'))).toEqual(['en', 'ltr'])

      // A food that must not be there: the sentence is the language's, with the food's name in it.
      press('Fisch')
      expect(named('Fisch, an').getAttribute('aria-pressed')).toBe('true')
      press('Fisch, an')
      expect(named('Fisch ausgeschlossen').getAttribute('aria-pressed')).toBe('true')
      expect(named('Fisch ausgeschlossen').querySelector('.tile-badge').textContent).toBe('nicht')
    })

    it('say nothing of a language on the English site', () => {
      const marked = '.filters-form section.fgroup [lang], .filters-form section.fgroup [dir]'
      expect(fixture.nativeElement.querySelectorAll(marked).length).toBe(0)
    })
  })

  // Eggs and food cost: one button a number, each pressed by itself.
  describe('the steps of the filters', () => {
    const component = () => fixture.componentInstance
    const steps = (group: 'eggs' | 'cost') =>
      Array.from(fixture.nativeElement.querySelectorAll(`section[aria-labelledby="fg-${group}"] button.step`)) as HTMLButtonElement[]
    const press = (group: 'eggs' | 'cost', ...numbers: number[]) => numbers.forEach(number => {
      steps(group)[number].click()
      fixture.detectChanges()
    })
    const pressed = (group: 'eggs' | 'cost') => steps(group)
      .map((step, number) => step.getAttribute('aria-pressed') === 'true' ? number : null)
      .filter(number => number !== null)
    const names = (group: 'eggs' | 'cost') => steps(group).map(step => step.getAttribute('aria-label'))

    it('are a button for each number, named by what the number counts, and none is on at first', () => {
      expect(steps('eggs').map(step => step.querySelector('.step-n').textContent)).toEqual(['0', '1', '2', '3', '4', '5', '6'])
      expect(steps('cost').map(step => step.querySelector('.step-n').textContent)).toEqual(['0', '1', '2', '3'])
      expect(names('eggs')).toEqual(['0 eggs', '1 egg', '2 eggs', '3 eggs', '4 eggs', '5 eggs', '6 eggs'])
      expect(names('cost')).toEqual(['food cost 0', 'food cost 1', 'food cost 2', 'food cost 3'])
      for (const step of [...steps('eggs'), ...steps('cost')]) {
        expect(step.type).toBe('button')
        expect(step.getAttribute('aria-pressed')).toBe('false')
      }
      // The egg on a step says nothing a second time.
      expect(steps('eggs').every(step => step.querySelector('img').getAttribute('alt') === '')).toBe(true)
    })

    it('keep the number that was pressed, and say so to a screen reader as pressed and in the name', () => {
      press('eggs', 3)

      expect(component().query.eggs).toEqual({ min: 3, max: 3 })
      expect(pressed('eggs')).toEqual([3])
      expect(names('eggs')[3]).toBe('3 eggs, on')
      expect(names('eggs')[2]).toBe('2 eggs')
      // The other filter of steps is as it was.
      expect(component().query.foodCost).toEqual(defaultQuery().foodCost)
      expect(pressed('cost')).toEqual([])
    })

    it('add a number with the next press, beside the first or not, and take one away with a press on one that is on', () => {
      press('eggs', 2, 5)
      expect(component().query.eggs).toEqual({ min: 2, max: 5, only: [2, 5] })
      expect(pressed('eggs')).toEqual([2, 5])

      press('eggs', 3, 4)
      expect(component().query.eggs).toEqual({ min: 2, max: 5 })
      expect(pressed('eggs')).toEqual([2, 3, 4, 5])

      press('eggs', 3)
      expect(component().query.eggs).toEqual({ min: 2, max: 5, only: [2, 4, 5] })
      expect(pressed('eggs')).toEqual([2, 4, 5])
    })

    it('show every number again when the last one is switched off, and when the last missing one is added', () => {
      press('cost', 1, 1)
      expect(component().query.foodCost).toEqual(defaultQuery().foodCost)
      expect(pressed('cost')).toEqual([])

      press('cost', 0, 1, 2, 3)
      expect(component().query.foodCost).toEqual(defaultQuery().foodCost)
      expect(pressed('cost')).toEqual([])
    })

    it('write a set to the address the least new way: a run as the range it always was, any other as its numbers', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      press('eggs', 2)
      expect(bar.search()).toBe('?eggs=2')
      press('eggs', 4)
      expect(bar.search()).toBe('?eggs=2,4')
      press('eggs', 3)
      expect(bar.search()).toBe('?eggs=2-4')
      press('cost', 0, 3)
      expect(bar.search()).toBe('?eggs=2-4&cost=0,3')

      // Each press is a step back of its own.
      bar.back()
      fixture.detectChanges()
      expect(pressed('cost')).toEqual([0])
      expect(pressed('eggs')).toEqual([2, 3, 4])
    })

    it('leave Enter and Space to the browser, and cancel the repeats of an Enter that is held', () => {
      const key = (init: KeyboardEventInit) => {
        const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init })
        steps('eggs')[2].dispatchEvent(event)
        return event.defaultPrevented
      }

      expect(key({ key: 'Enter' })).toBe(false)
      expect(key({ key: ' ' })).toBe(false)
      expect(key({ key: 'Enter', repeat: true })).toBe(true)
    })

    it('are counted by the names the two sliders had', () => {
      expect([...new Set(steps('eggs').map(step => step.getAttribute('appCount')))]).toEqual(['filter-eggs'])
      expect([...new Set(steps('cost').map(step => step.getAttribute('appCount')))]).toEqual(['filter-food-cost'])
      // A step hands the count no number: its name is the control's alone.
      expect(steps('eggs').some(step => step.hasAttribute('countOf') || step.hasAttribute('ng-reflect-count-of'))).toBe(false)
    })

    it('say their names in the language where it has them', () => {
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, language: 'de',
        translatedContent: {
          '{n} eggs': { Translated: '{n} Eier' }, '1 egg': { Translated: '1 Ei' }, 'food cost {n}': { Translated: 'Futterkosten {n}' },
        },
      } })
      fixture.detectChanges()

      expect(names('eggs').slice(0, 3)).toEqual(['0 Eier', '1 Ei', '2 Eier'])
      expect(names('cost')[3]).toBe('Futterkosten 3')
    })
  })

  // The two typed ranges in the form: what their fields say goes into the query, the address and
  // the list, and nowhere else. (filter-range.component.spec.ts holds the fields, the pills and
  // the button for the flightless birds.)
  describe('the typed ranges of the filters', () => {
    const component = () => fixture.componentInstance
    const field = (id: string) => fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement
    const type = (id: string, text: string) => {
      field(id).value = text
      field(id).dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const star = () => fixture.nativeElement.querySelector('app-filter-range button.pill.star') as HTMLButtonElement

    it('stand in the groups "Points" and "Wingspan", each with its two fields', () => {
      expect(field('points-from').closest('section').getAttribute('aria-labelledby')).toBe('fg-points')
      expect(field('wingspan-to').closest('section').getAttribute('aria-labelledby')).toBe('fg-wingspan')
      expect(fixture.nativeElement.querySelectorAll('app-filter-range').length).toBe(2)
    })

    // What the form hands a range for its line: the lowest and the highest number of a bird, and nothing of
    // the hummingbird cards, whose data holds 0 points and 0 cm and whose card shows neither. The store here
    // holds the site's own cards.
    it('are handed what the site\'s birds hold, and say with it that no card holds a number under every bird\'s', () => {
      const cards = initialState.birdCards
      TestBed.inject(MockStore).setState({ app: {
        activeBonusCards: [], bonusCards: [], translatedContent: {}, displayedStats: { rulingCards: 0, fanArtCards: 255 }, birdCards: cards,
      } })
      fixture.detectChanges()
      const numbers = (field: 'Victory points' | 'Wingspan') =>
        cards.filter(isBirdCard).map(card => card[field]).filter(value => typeof value === 'number') as number[]
      const [points, wingspan] = [numbers('Victory points'), numbers('Wingspan')]
      const lowest = Math.min(...wingspan)

      expect<object>(component().held()).toEqual({
        points: { lo: Math.min(...points), hi: Math.max(...points) }, wingspan: { lo: lowest, hi: Math.max(...wingspan) },
      })
      // The hummingbird cards are among the cards, and their 0 cm lies under every bird's wingspan.
      expect(cards.filter(isHummingbirdCard).every(card => Number(card.Wingspan) === 0)).toBe(true)
      expect(cards.filter(isHummingbirdCard).length).toBeGreaterThan(0)
      expect(lowest).toBeGreaterThan(1)

      type('wingspan-to', String(lowest - 1))
      expect(fixture.nativeElement.querySelector('#wingspan-say span').textContent)
        .toBe(`No card holds such a number: the site’s birds have ${lowest} to ${Math.max(...wingspan)} cm, or *.`)
    })

    it('search with what is typed, at every letter, and write it to the address as one step back', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      const before = bar.entries.length
      type('points-from', '3')
      type('points-to', '5')

      expect(component().query.points).toEqual({ min: 3, max: 5 })
      expect(bar.search()).toBe('?points=3-5')
      // The letters of one range are one step, as the moves of one slider were.
      expect(bar.entries.length).toBe(before + 1)

      type('wingspan-from', '4')
      type('wingspan-from', '41')
      expect(bar.search()).toBe('?points=3-5&wingspan=41-500')
      expect(bar.entries.length).toBe(before + 2)
    })

    it('write a press on a pill, on the button for the flightless birds and on the cross as a step back of its own each', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      const pill = (word: string) => (Array.from(fixture.nativeElement.querySelectorAll('app-filter-range button.pill')) as HTMLElement[])
        .find(each => each.textContent.trim() === word)
      const press = (button: HTMLElement) => {
        button.click()
        fixture.detectChanges()
      }
      type('wingspan-from', '4')
      press(pill('41–50'))
      press(pill('51–65'))
      press(star())
      type('wingspan-to', '6')
      type('wingspan-to', '60')
      press(fixture.nativeElement.querySelector('section[aria-labelledby="fg-wingspan"] button.rng-clear'))

      expect(bar.entries).toEqual([
        '', '?wingspan=4-500', '?wingspan=41-50', '?wingspan=51-65', '?wingspan=51-65,-flightless', '?wingspan=51-60,-flightless', '',
      ])
    })

    it('write the flightless birds to the address only where they are said the other way round', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      star().click()
      fixture.detectChanges()
      expect(bar.search()).toBe('?wingspan=flightless')

      type('wingspan-from', '31')
      type('wingspan-to', '40')
      // Pressed on, beside a range: as a range has them by itself.
      expect(bar.search()).toBe('?wingspan=31-40')

      star().click()
      fixture.detectChanges()
      expect(bar.search()).toBe('?wingspan=31-40,-flightless')
      expect(component().query.wingspan).toEqual({ min: 31, max: 40, flightless: 'out' })
    })

    it('are filled by Back and Forward, and emptied by Reset', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      type('points-from', '7')
      type('wingspan-to', '30')

      bar.back()
      fixture.detectChanges()
      expect([field('points-from').value, field('wingspan-to').value]).toEqual(['7', ''])

      bar.forward()
      fixture.detectChanges()
      expect([field('points-from').value, field('wingspan-to').value]).toEqual(['7', '30'])

      component().clearFilter()
      fixture.detectChanges()
      expect(['points-from', 'points-to', 'wingspan-from', 'wingspan-to'].map(id => field(id).value)).toEqual(['', '', '', ''])
      expect(component().query).toEqual(defaultQuery())
    })

    // After Reset the form is the form of a page that was just opened. A text that is no number
    // is no filter, so the query Reset makes is the query there was: the fields are emptied all
    // the same, as the bonus cards field is of a text that chose no card.
    it('are emptied by Reset of a text that is no number, with the line that named it', () => {
      const says = (key: string) => fixture.nativeElement.querySelector(`#${key}-say`).textContent.trim()
      type('points-from', 'abc')
      type('wingspan-to', '*')
      expect(component().query).toEqual(defaultQuery())
      expect(says('points')).toContain('“abc” is no number')

      component().clearFilter()
      fixture.detectChanges()

      expect(['points-from', 'points-to', 'wingspan-from', 'wingspan-to'].map(id => field(id).value)).toEqual(['', '', '', ''])
      expect([says('points'), says('wingspan')]).toEqual(['', ''])
      expect(fixture.nativeElement.querySelector('app-filter-range button.rng-clear')).toBeNull()
    })

    // The button for the flightless birds keeps nothing that does not show. Pressed on and off
    // with no range typed, the form looks as it does when it opens: no chip, "any" at the group's
    // head, nothing in the address. A range typed then keeps those birds, as on a page that was
    // just opened, with Reset between or without.
    for (const reset of [false, true]) {
      const when = reset ? ', and after Reset' : ''
      it(`keep the flightless birds in a range that is typed after their button was pressed on and off${when}`, () => {
        const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
        star().click()
        fixture.detectChanges()
        expect(bar.search()).toBe('?wingspan=flightless')
        star().click()
        fixture.detectChanges()
        expect(bar.search()).toBe('')
        expect(star().getAttribute('aria-pressed')).toBe('false')

        if (reset) {
          component().clearFilter()
          fixture.detectChanges()
        }
        type('wingspan-from', '41')
        type('wingspan-to', '50')

        expect(component().query.wingspan).toEqual({ min: 41, max: 50 })
        expect(bar.search()).toBe('?wingspan=41-50')
        expect(star().getAttribute('aria-pressed')).toBe('true')
        // What the list is asked for is what a page that was just opened asks for with those two numbers.
        expect(component().query).toEqual({ ...defaultQuery(), wingspan: { min: 41, max: 50 } })
      })
    }
  })

  // A chip in the row with the count for each filter that is set, the same in words at the head of
  // its group, and their number on the two buttons that show the filters.
  describe('what is set', () => {
    const component = () => fixture.componentInstance
    const row = () => fixture.nativeElement.querySelector('.found') as HTMLElement
    /** The list's own column, which begins with the box of what stands above the list. */
    const results = () => fixture.nativeElement.querySelector('section.results') as HTMLElement
    /** The chips' own element, in the row after Reset: a rail, one line of chips, while it holds one. */
    const rail = () => row().querySelector(':scope > app-filter-chips') as HTMLElement
    const chips = () => Array.from(rail().querySelectorAll('button.tag')) as HTMLButtonElement[]
    /** What each chip says: its symbol where it has no picture, "not" where its birds are left out, and its words. Not its cross. */
    const words = () => chips().map(chip => Array.from(chip.children).filter(part => !part.matches('img, .tag-off'))
      .map(part => part.textContent.trim()).join(' '))
    const tile = (name: string) => (Array.from(fixture.nativeElement.querySelectorAll('.filters-form button.tile')) as HTMLElement[])
      .find(each => [name, `${name}, on`].includes(each.getAttribute('aria-label')))
    const press = (...names: string[]) => names.forEach(name => {
      tile(name).click()
      fixture.detectChanges()
    })
    const head = (group: string) => fixture.nativeElement.querySelector(`section[aria-labelledby="fg-${group}"] .now`) as HTMLElement
    const number = (button: string) => {
      const badge = fixture.nativeElement.querySelector(`${button} .badge`) as HTMLElement
      return badge ? [badge.textContent, badge.getAttribute('aria-hidden'), badge.nextElementSibling.textContent] : null
    }

    it('is nothing at first: no chip, no number, and "any" at the head of every group', () => {
      expect(chips()).toEqual([])
      // The chips' element draws no box while it holds none: it is a rail only with a chip in it.
      expect(rail().classList.contains('rail')).toBe(false)
      expect(rail().getClientRects().length).toBe(0)
      expect(number('.filters-toggle')).toBeNull()
      expect(number('.dockbtn')).toBeNull()
      const groups = [
        'kind', 'habitat', 'food', 'nest', 'power', 'eggs', 'points', 'wingspan', 'cost', 'beak', 'bonus', 'expansions', 'packs',
      ]
      for (const group of groups) {
        expect(head(group).textContent.trim()).withContext(group).toBe('any')
        expect(head(group).classList.contains('is-set')).withContext(group).toBe(false)
      }
      // The language is no filter: its group says nothing of what is set.
      expect(head('language')).toBeNull()
    })

    it('is a chip for each filter that is set, in a group named "What is set", in the row with the count '
      + 'after Reset', () => {
      press('fish', 'ground nest', 'yellow power')

      expect(words()).toEqual(['fish', 'ground nest', 'yellow power'])
      const group = chips()[0].parentElement
      expect(group.getAttribute('role')).toBe('group')
      expect(group.getAttribute('aria-label')).toBe('What is set')
      // In the row, after its three things, as one line that moves sideways and never takes a second
      // (e2e/filters-row.spec.ts holds that in a browser): the row is as tall with chips as without,
      // and so the filters beside the list and the list itself stand where they stood when a filter is set.
      expect(group.parentElement).toBe(rail())
      expect(rail().classList.contains('rail')).toBe(true)
      expect(Array.from(row().children).map(child => child.tagName.toLowerCase()))
        .toEqual(['button', 'h1', 'button', 'app-filter-chips'])
      expect(getComputedStyle(group).flexWrap).toBe('nowrap')
      expect(['auto', 'scroll']).toContain(getComputedStyle(rail()).overflowX)
      // The list's column holds no chip of what is set: it begins with the box of what stands above the list.
      expect(results().querySelector('app-filter-chips')).toBeNull()
      expect(results().firstElementChild.classList.contains('below-panel')).toBe(true)
      expect(group.closest('aside.filters')).toBeNull()
      // They are not the chips of a search read as a sentence, which stand elsewhere under another name.
      expect(group.closest('app-understood')).toBeNull()
      expect(chips().some(chip => chip.classList.contains('understood-chip'))).toBe(false)
    })

    it('is a button that says what it is and what a press does, with its picture and a cross kept from a screen reader', () => {
      press('fish')
      const [chip] = chips()

      expect(chip.type).toBe('button')
      expect(chip.getAttribute('aria-label')).toBe('fish. Remove.')
      expect(chip.querySelector('img').getAttribute('src')).toBe('assets/icons/png/fish.webp')
      expect(chip.querySelector('img').getAttribute('alt')).toBe('')
      expect(chip.querySelector('mat-icon.tag-off').textContent).toBe('cancel')
      expect(chip.querySelector('mat-icon.tag-off').getAttribute('aria-hidden')).toBe('true')
    })

    it('says "not" before a filter whose birds are left out, in words and not by its looks alone', () => {
      press('fish', 'fish')

      expect(words()).toEqual(['not fish'])
      expect(chips()[0].getAttribute('aria-label')).toBe('not fish. Remove.')
      expect(chips()[0].classList.contains('is-out')).toBe(true)
      expect(head('food').textContent.replace(/\s+/g, ' ').trim()).toBe('not fish')
    })

    it('says the same at the head of each group, and marks the head as set', () => {
      press('fish', 'seed', 'ground nest', 'beak pointing left')
      fixture.nativeElement.querySelectorAll('section[aria-labelledby="fg-eggs"] button.step')[2].click()
      fixture.detectChanges()

      expect(head('food').textContent.replace(/\s+/g, ' ').trim()).toBe('seed, fish')
      expect(head('nest').textContent.trim()).toBe('ground nest')
      expect(head('beak').textContent.trim()).toBe('left')
      expect(head('eggs').textContent.trim()).toBe('2 eggs')
      expect(head('food').classList.contains('is-set')).toBe(true)
      expect(head('power').textContent.trim()).toBe('any')
      expect(head('power').classList.contains('is-set')).toBe(false)
      // A head holds words and no button.
      expect(head('food').querySelector('button')).toBeNull()
    })

    it('counts the chips on the two buttons that show the filters, and says the number to a screen reader in words', () => {
      press('fish')
      expect(number('.filters-toggle')).toEqual(['1', 'true', '1 set'])
      expect(number('.dockbtn')).toEqual(['1', 'true', '1 set'])

      press('ground nest', 'platform nest', 'yellow power')
      expect(chips().length).toBe(4)
      expect(number('.filters-toggle')).toEqual(['4', 'true', '4 set'])
      expect(number('.dockbtn')).toEqual(['4', 'true', '4 set'])
      expect(fixture.nativeElement.querySelector('.filters-toggle .badge + span').classList.contains('visually-hidden')).toBe(true)
    })

    it('has one chip for a typed range, for the flightless birds alone, for a set of steps and for the way a beak points', () => {
      const type = (id: string, text: string) => {
        const field = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement
        field.value = text
        field.dispatchEvent(new Event('input'))
        fixture.detectChanges()
      }
      type('points-from', '3')
      type('points-to', '5')
      expect(words()).toEqual(['points 3 to 5'])

      type('wingspan-from', '41')
      type('wingspan-to', '50')
      expect(words()).toEqual(['points 3 to 5', 'wingspan 41 to 50 cm, and *'])

      component().setRange('wingspan', { min: 0, max: 500, flightless: 'only' })
      fixture.detectChanges()
      expect(words()).toEqual(['points 3 to 5', 'wingspan * only'])

      const steps = fixture.nativeElement.querySelectorAll('section[aria-labelledby="fg-eggs"] button.step')
      steps[0].click()
      steps[2].click()
      fixture.detectChanges()
      press('Beak direction: Neither')
      expect(words()).toEqual(['0, 2 eggs', 'points 3 to 5', 'wingspan * only', 'Beak direction: Neither'])
      expect(number('.filters-toggle')[0]).toBe('4')
    })

    it('has no chip for the kinds, the expansions and the packs while every switch is on, and one a switch once one is off', () => {
      press('0 bonus cards')
      expect(words()).toEqual(['birds', 'hummingbirds'])

      press('Oceania expansion', 'British Birds promo pack')
      expect(words()).toEqual([
        'birds', 'hummingbirds', 'Base game', 'European expansion', 'Asia', 'Americas expansion',
        'Additional Asian Avians', 'Birds of Canada', 'Birds of Continental Europe', 'Birds of New Zealand', 'Birds of U.S.A.',
      ])
      expect(number('.filters-toggle')[0]).toBe('11')
    })

    it('has a chip for the rulings, with the switch\'s symbol, which switches them off again', () => {
      fixture.nativeElement.querySelector('.rulings-toggle').click()
      fixture.detectChanges()

      expect(words()).toEqual(['gavel Official rulings'])
      expect(chips()[0].getAttribute('aria-label')).toBe('Official rulings. Remove.')

      chips()[0].click()
      fixture.detectChanges()
      expect(component().query.stats.rulings).toBe(false)
      expect(fixture.nativeElement.querySelector('.rulings-toggle').getAttribute('aria-checked')).toBe('false')
    })

    it('takes its filter off at a press, and leaves the others as they are', () => {
      press('fish', 'ground nest', 'yellow power')

      chips()[1].click()
      fixture.detectChanges()

      expect(words()).toEqual(['fish', 'yellow power'])
      expect(component().query.nest).toEqual(defaultQuery().nest)
      expect(component().query.food.fish).toBe(1)
      expect(component().query.colors.yellow).toBe(true)
      expect(tile('ground nest').getAttribute('aria-pressed')).toBe('false')
      expect(number('.filters-toggle')[0]).toBe('2')
    })

    it('does at a press on the beak\'s chip what a press on the tile that is on does: both ways are in the list again', () => {
      for (const name of ['beak pointing left', 'beak pointing right', 'Beak direction: Neither']) {
        press(name)
        expect(chips().length).withContext(name).toBe(1)

        chips()[0].click()
        fixture.detectChanges()

        expect(component().query.beak).withContext(name).toEqual({ left: true, right: true })
        expect(chips()).withContext(name).toEqual([])
      }
    })

    it('keeps for the visitor what a chip of an expansion or of a promo pack switched, and looks for the bonus cards again', () => {
      const store = TestBed.inject(MockStore)
      press('Oceania expansion')
      spyOn(store, 'dispatch').and.callThrough()
      cookies.setCookie.calls.reset()

      // The chip of an expansion that is on: a press switches it off.
      chips().find(chip => chip.getAttribute('aria-label') === 'Asia. Remove.').click()
      fixture.detectChanges()

      expect(component().query.expansion).toEqual({ core: true, european: true, oceania: false, asia: false, americas: true })
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.asia', '0', 365)
      expect((store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0].type)).toContain(bonusCardSearch.type)
    })

    it('hands the keyboard to the chip in its place, to the last one, and with none left to the filters\' button', async () => {
      const settle = async () => {
        fixture.detectChanges()
        await fixture.whenStable()
        fixture.detectChanges()
      }
      press('fish', 'ground nest', 'yellow power')
      await settle()

      chips()[1].focus()
      chips()[1].click()
      await settle()
      expect(document.activeElement).toBe(chips()[1])
      expect(words()).toEqual(['fish', 'yellow power'])

      chips()[1].click()
      await settle()
      expect(document.activeElement).toBe(chips()[0])

      chips()[0].click()
      await settle()
      expect(chips()).toEqual([])
      expect(document.activeElement).toBe(row().querySelector('.filters-toggle'))
    })

    it('writes each chip that is pressed to the address as a step of its own', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      press('fish', 'ground nest')
      expect(bar.search()).toBe('?food=fish&nest=ground')

      chips()[0].click()
      fixture.detectChanges()
      expect(bar.search()).toBe('?nest=ground')

      bar.back()
      fixture.detectChanges()
      expect(words()).toEqual(['fish', 'ground nest'])
    })

    it('is taken off whole by Reset, but for the expansions and promo packs, whose chips stay', () => {
      press('fish', 'ground nest', 'Oceania expansion')
      expect(chips().length).toBe(6)

      row().querySelector<HTMLElement>('.row-reset').click()
      fixture.detectChanges()

      expect(words()).toEqual(['Base game', 'European expansion', 'Asia', 'Americas expansion'])
      expect(component().query.expansion.oceania).toBe(false)
      expect(number('.filters-toggle')[0]).toBe('4')
    })

    it('is told to the count by one name for every chip', () => {
      press('fish', 'ground nest')

      expect(chips().map(chip => chip.getAttribute('appCount'))).toEqual(['filter-chip', 'filter-chip'])
    })

    it('is not drawn while the filters stand in the list\'s place, as the list is not', () => {
      const width = windowWidth()
      width.is(false)
      fixture.destroy()
      fixture = TestBed.createComponent(SearchComponent)
      fixture.detectChanges()
      press('fish')
      expect(chips()[0].offsetParent).not.toBeNull()

      row().querySelector<HTMLElement>('.filters-toggle').click()
      fixture.detectChanges()
      expect(getComputedStyle(results()).display).toBe('none')
      expect(chips()[0].offsetParent).toBeNull()
      // The number stays on the button, which now hides the filters.
      expect(number('.filters-toggle')).toEqual(['1', 'true', '1 set'])
      // Beside the list they are drawn with the filters open: the stylesheet goes by the window's
      // own width there, which a spec cannot change, and e2e/look-filter-controls.spec.ts holds it.
    })

    it('says of a group with nothing kept that it holds none, in one chip that shows everything of the group again', () => {
      // No power colour at all: an address can say it, and no press on a tile leads there.
      const colours = component().query.colors
      const none = Object.fromEntries(Object.keys(colours).map(colour => [colour, false])) as typeof colours
      component().query = { ...component().query, colors: none }
      component().onQueryChange()
      fixture.detectChanges()

      expect(words()).toEqual(['not Power colour'])
      expect(head('power').textContent.replace(/\s+/g, ' ').trim()).toBe('not any')
      expect(head('power').classList.contains('is-set')).toBe(true)
      expect(number('.filters-toggle')).toEqual(['1', 'true', '1 set'])
      chips()[0].click()
      fixture.detectChanges()
      expect(Object.values(component().query.colors).every(on => on)).toBe(true)
      expect(chips()).toEqual([])

      // Every promo pack switched off, one press a pack: the last press leaves none, and the chip brings all six back.
      const packs = Array.from(fixture.nativeElement.querySelectorAll('section.packs button.tile')) as HTMLElement[]
      packs.forEach(pack => {
        pack.click()
        fixture.detectChanges()
      })
      expect(words()).toEqual(['not Promo packs'])
      expect(head('packs').textContent.replace(/\s+/g, ' ').trim()).toBe('not any')
      chips()[0].click()
      fixture.detectChanges()
      expect(Object.values(component().query.promoPack).every(on => on)).toBe(true)
      expect(head('packs').textContent.trim()).toBe('any')
    })

    it('says its words in the language where it has them, and that they are English where not', () => {
      const speak = (translated: { [text: string]: string }) => {
        const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
        TestBed.inject(MockStore).setState({ app: {
          activeBonusCards: [], bonusCards: [], displayedStats: { rulingCards: 0, fanArtCards: 255 }, translatedContent, language: 'de',
        } })
        fixture.detectChanges()
      }
      const says = (element: Element) => [element.textContent.trim(), element.getAttribute('lang'), element.getAttribute('dir')]
      press('fish', 'fish', 'ground nest')

      speak({})
      expect(says(chips()[0].querySelector('.tag-words'))).toEqual(['fish', 'en', 'ltr'])
      expect(says(fixture.nativeElement.querySelector('.filters-toggle .badge + span'))).toEqual(['2 set', 'en', 'ltr'])
      expect(says(head('power').querySelector('.any'))).toEqual(['any', 'en', 'ltr'])

      speak({
        fish: 'Fisch', not: 'nicht', Remove: 'Entfernen', 'What is set': 'Was gesetzt ist', '{n} set': '{n} gesetzt', any: 'beliebig',
      })
      expect(says(chips()[0].querySelector('.tag-words'))).toEqual(['Fisch', null, null])
      expect(chips()[0].getAttribute('aria-label')).toBe('nicht Fisch. Entfernen.')
      expect(chips()[0].parentElement.getAttribute('aria-label')).toBe('Was gesetzt ist')
      expect(says(fixture.nativeElement.querySelector('.filters-toggle .badge + span'))).toEqual(['2 gesetzt', null, null])
      expect(says(head('power').querySelector('.any'))).toEqual(['beliebig', null, null])
      // A word the language lacks stays English beside them, and says so.
      expect(says(chips()[1].querySelector('.tag-words'))).toEqual(['ground nest', 'en', 'ltr'])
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
      // then the words.
      expect(rulings().firstElementChild.textContent.trim()).toBe('0')
      expect(rulings().querySelector('mat-icon').getAttribute('aria-hidden')).toBe('true')
      expect(rulings().querySelector('.switch-word').textContent).toBe('Official rulings')
      expect(rulings().lastElementChild).toBe(rulings().querySelector('.switch-word'))
      expect(Array.from(rulings().children).map(child => child.textContent.trim())).toEqual(['0', 'gavel', 'Official rulings'])
      expect(rulings().getAttribute('role')).toBe('switch')
      expect(rulings().getAttribute('aria-checked')).toBe('false')
      // A switch says "on" and "off", and not "pressed".
      expect(rulings().hasAttribute('aria-pressed')).toBe(false)
      expect(tip('.rulings-toggle').message).toBe('Show official rulings')

      rulings().click()
      fixture.detectChanges()

      expect(fixture.componentInstance.query.stats.rulings).toBe(true)
      expect(rulings().getAttribute('aria-checked')).toBe('true')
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
      expect(says(rulings().querySelector('.switch-word'))).toEqual(['en', 'ltr'])

      speak({ 'Official rulings': 'Offizielle Regelklärungen' })
      expect(rulings().querySelector('.switch-word').textContent).toBe('Offizielle Regelklärungen')
      expect(says(rulings().querySelector('.switch-word'))).toEqual([null, null])
    })
  })

  // A food and a habitat's count have three states and `aria-pressed` has two values. The line of
  // its state describes the button, and a press tells the line of the state it led to.
  describe('a button of three states', () => {
    const component = () => fixture.componentInstance
    /** A tile by its name, whatever it is set to: the name as it is, or with ", on" after it. */
    const food = (name: string) => (Array.from(fixture.nativeElement.querySelectorAll('.filters-form button.tile')) as HTMLElement[])
      .find(tile => [name, `${name}, on`].includes(tile.getAttribute('aria-label')))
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

    // The filters are not drawn while they are closed, and a line that is not drawn tells nothing:
    // the last press before they were hidden is still told. The line stands before the list as well,
    // so that nothing but the list's own cards is under the list.
    it('is out of sight, and outside the filters, which are not drawn while they are closed, and before the list', () => {
      expect(status().classList.contains('visually-hidden')).toBe(true)
      expect(status().closest('aside.filters')).toBeNull()
      expect(status().closest('.results')).toBeNull()
      expect(status().compareDocumentPosition(fixture.nativeElement.querySelector('.lay')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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
      press('0 forest birds')
      expect(told()).toBe(`forest birds. ${THREE_STATES[1]}`)

      bar.back()
      fixture.detectChanges()
      expect(component().query.stats.habitat.forest).toBe(0)
      expect(told()).toBe('')
    })

    it('tells a press on a habitat\'s count the same way', () => {
      press('0 wetland birds')
      expect(told()).toBe(`wetland birds. ${THREE_STATES[1]}`)

      press('0 wetland birds')
      expect(told()).toBe(`wetland birds excluded. ${THREE_STATES[2]}`)

      press('wetland birds excluded')
      expect(told()).toBe(`wetland birds. ${THREE_STATES[0]}`)
    })

    it('tells nothing of a count of a kind of card, which has two states and says them itself', () => {
      press('0 hummingbirds')

      expect(component().query.stats.hummingbirds).toBe(false)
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

    // The line of a first visit about its language stands above the chips in the row's box, and is
    // no lower edge of that box while the row shows anything under it (first-visit.component.scss).
    // That line's stylesheet cannot see into the row, so the form says on itself whether its row
    // shows anything.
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

    // Above the list and across its width, so that they are in view with the filters closed.
    it('sit above the list, outside the search row and outside the filters', () => {
      show([CHEAP, WETLAND])

      expect(chips()[0].closest('.fieldrow')).toBeNull()
      expect(chips()[0].closest('aside.filters')).toBeNull()
      expect(chips()[0].closest('section.results > .below-panel')).not.toBeNull()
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
      expect(document.activeElement).toBe(fixture.nativeElement.querySelector('input.main-field'))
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
      expect(document.activeElement).not.toBe(fixture.nativeElement.querySelector('input.main-field'))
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

  // The page hands the form the list. The form lays it out under the box that the row of chips has
  // above the list, beside the filters or in their place. Nothing else stands in that box: the page
  // hands the form nothing for it.
  describe('what the page hands to the form', () => {
    let page: ComponentFixture<PageWithListComponent>
    let below: HTMLElement

    beforeEach(() => {
      page = TestBed.createComponent(PageWithListComponent)
      page.detectChanges()
      below = page.nativeElement.querySelector('section.results > .below-panel')
    })

    it('stands under the box of the row of chips, which holds the row and nothing else', () => {
      expect(below).toBeTruthy()
      expect(Array.from(below.children).map(el => el.tagName.toLowerCase())).toEqual(['app-understood'])
      // The list follows the box, as the last thing of the results, which begin with the box.
      expect(Array.from(below.parentElement.children).map(el => el.tagName.toLowerCase()))
        .toEqual(['div', 'app-display'])
      expect(page.nativeElement.querySelectorAll('app-display').length).toBe(1)
    })

    it('is outside the search row and outside the filters', () => {
      for (const handedIn of page.nativeElement.querySelectorAll('.handed-in')) {
        expect(handedIn.closest('.fieldrow')).toBeNull()
        expect(handedIn.closest('aside.filters')).toBeNull()
      }
      expect(page.nativeElement.querySelectorAll('.handed-in').length).toBe(1)
    })

    it('leaves the box holding only the row when the page hands in nothing', () => {
      const own: HTMLElement = fixture.nativeElement.querySelector('section.results > .below-panel')

      expect(Array.from(own.children).map(el => el.tagName.toLowerCase())).toEqual(['app-understood'])
      expect(own.nextElementSibling).toBeNull()
    })
  })
})

// The observer the form watches the end of the band with, in the spec's hands.
class BandWatcher {
  static made: BandWatcher[] = []
  watched: Element[] = []
  constructor(private told: (entries: Partial<IntersectionObserverEntry>[]) => void) {
    BandWatcher.made.push(this)
  }
  observe(element: Element) { this.watched.push(element) }
  disconnect() { this.watched = [] }
  /** The line that ends the band is in the window, or has left it at `top` px from the window's top. */
  sees(inTheWindow: boolean, top: number) {
    this.told([{ isIntersecting: inTheWindow, boundingClientRect: { top } as DOMRectReadOnly }])
  }
}

// The filters' frame. The filters are a region of the page, which two buttons show and hide: one in
// the row under the search row and one in the search row. In a window from FILTERS_BESIDE px wide
// they stand beside the list and are open when the page opens; in a narrower one they stand in the
// list's place and are closed when it opens. The row under the search row also holds the page's
// heading, which says how many cards the list holds, and a Reset.
//
// Drawn with the directive that hands the count the name of a control that is used, and with a
// count that writes down what it is handed.
describe('SearchComponent, the filters\' frame', () => {
  let fixture: ComponentFixture<SearchComponent>
  let used: jasmine.Spy
  let width: ReturnType<typeof windowWidth>
  let scrollTo: jasmine.Spy
  const observer = window.IntersectionObserver

  const COUNTS = { birdCards: 707, hummingbirdCards: 40, bonusCards: 61, rulingCards: 0, fanArtCards: 255 }
  const state = (displayedStats: object = COUNTS, more: object = {}) =>
    ({ app: { activeBonusCards: [], bonusCards: [], translatedContent: {}, displayedStats, ...more } })
  const rows = (translated: { [text: string]: string }) =>
    Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
  const show = (app: ReturnType<typeof state>) => {
    TestBed.inject(MockStore).setState(app)
    fixture.detectChanges()
  }

  /** The form, made in a window that is wide enough for the filters beside the list, or in one that is not. */
  const made = (wide: boolean) => {
    width.is(wide)
    fixture = TestBed.createComponent(SearchComponent)
    fixture.detectChanges()
    return fixture.componentInstance
  }
  const one = <T extends HTMLElement = HTMLElement>(selector: string) => fixture.nativeElement.querySelector(selector) as T
  /** The button in the row under the search row, and the button in the search row. */
  const rowButton = () => one<HTMLButtonElement>('.found > button.filters-toggle')
  const searchRowButton = () => one<HTMLButtonElement>('.fieldrow button.dockbtn')
  const filters = () => one('aside.filters')
  const open = () => one('.lay').classList.contains('is-open')
  const drawn = (element: HTMLElement) => getComputedStyle(element).display !== 'none'
  /** What the count was handed since the last look, call by call. */
  const handed = () => {
    const calls = used.calls.allArgs()
    used.calls.reset()
    return calls
  }
  /** A press on a button, and the page as it is once the form has drawn what the press changed. */
  const press = async (button: HTMLElement) => {
    button.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  /** Escape, pressed on what has the keyboard. */
  const escape = async (on: HTMLElement) => {
    const key = new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true })
    on.dispatchEvent(key)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    return key
  }
  const type = (field: HTMLInputElement, text: string) => {
    field.value = text
    field.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  beforeEach(() => {
    BandWatcher.made = []
    window.IntersectionObserver = BandWatcher as unknown as typeof IntersectionObserver
    used = jasmine.createSpy('used')
    const cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule, CountDirective,
      ],
      declarations: [
        SearchComponent, UnderstoodComponent, FilterTileComponent, FilterRangeComponent, FilterChipsComponent, TranslatePipe,
        ...WORDS,
      ],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: state() }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open']) },
        { provide: CountService, useValue: { used } },
        // What a typed search came to is told a second after the typing, which no spec here waits for.
        { provide: CountSearch, useValue: { typed: () => {} } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        { provide: Router, useValue: { events: NEVER } },
      ],
      // app-stats and the language picker are not under test.
      schemas: [NO_ERRORS_SCHEMA],
    })
    width = windowWidth()
    // The page the specs run in stays where it is.
    scrollTo = spyOn(window, 'scrollTo')
  })

  afterEach(() => {
    fixture?.destroy()
    window.IntersectionObserver = observer
  })

  describe('open or closed', () => {
    it('are open when the form is made in a wide window, and closed when it is made in a narrow one', () => {
      const wide = made(true)
      expect([wide.filtersOpen(), wide.wide(), open()]).toEqual([true, true, true])
      expect(rowButton().getAttribute('aria-expanded')).toBe('true')
      fixture.destroy()

      const narrow = made(false)
      expect([narrow.filtersOpen(), narrow.wide(), open()]).toEqual([false, false, false])
      expect(rowButton().getAttribute('aria-expanded')).toBe('false')
    })

    // A control of the closed filters is still read: by the form itself, and by whoever asks what
    // a filter is set to. It is not drawn, and so takes no press and no keyboard.
    it('are in the page while they are closed too, and are not drawn then', async () => {
      made(false)
      expect(filters()).not.toBeNull()
      expect(filters().querySelectorAll('button.tile[aria-label="bowl nest"]').length).toBe(1)
      expect(drawn(filters())).toBe(false)

      await press(rowButton())
      expect(drawn(filters())).toBe(true)

      await press(rowButton())
      expect(drawn(filters())).toBe(false)
      expect(filters().querySelectorAll('button.tile[aria-label="bowl nest"]').length).toBe(1)
    })

    it('open when the window becomes wide enough for them beside the list, and close when it becomes narrower', async () => {
      const form = made(false)

      width.becomes(true)
      fixture.detectChanges()
      expect([form.filtersOpen(), form.wide(), form.beside(), open()]).toEqual([true, true, true, true])

      width.becomes(false)
      fixture.detectChanges()
      expect([form.filtersOpen(), form.wide(), form.beside(), open()]).toEqual([false, false, false, false])

      // Whatever a press left them as: opened in the narrow window, they close when it has been wide and is narrow again,
      await press(rowButton())
      expect(open()).toBe(true)
      width.becomes(true)
      width.becomes(false)
      fixture.detectChanges()
      expect(open()).toBe(false)

      // and hidden in the wide window, they open when it has been narrow and is wide again.
      width.becomes(true)
      fixture.detectChanges()
      await press(rowButton())
      expect(open()).toBe(false)
      width.becomes(false)
      width.becomes(true)
      fixture.detectChanges()
      expect(open()).toBe(true)
    })

    // The page's shell reads this to tell the list that it has less of the window's width.
    it('stand beside the list exactly while they are open in a wide window', async () => {
      const wide = made(true)
      expect(wide.beside()).withContext('wide, open').toBe(true)
      await press(rowButton())
      expect(wide.beside()).withContext('wide, hidden by the button').toBe(false)
      await press(rowButton())
      expect(wide.beside()).withContext('wide, shown again by the button').toBe(true)
      fixture.destroy()

      const narrow = made(false)
      expect(narrow.beside()).withContext('narrow, closed').toBe(false)
      await press(rowButton())
      expect(narrow.filtersOpen()).toBe(true)
      expect(narrow.beside()).withContext('narrow, opened by the button').toBe(false)
    })

    it('are told of a change of the window\'s width for as long as the form is there, and no longer', () => {
      made(false)
      expect(width.listeners()).toBe(1)

      fixture.destroy()
      expect(width.listeners()).toBe(0)
    })
  })

  describe('the two buttons that show and hide them', () => {
    it('are buttons that name the filters they show, and say whether those are open', async () => {
      made(false)

      expect(filters().id).toBe('site-filters')
      expect(fixture.nativeElement.querySelectorAll('#site-filters').length).toBe(1)
      for (const button of [rowButton(), searchRowButton()]) {
        expect(button.tagName).toBe('BUTTON')
        expect(button.type).toBe('button')
        expect(button.getAttribute('aria-controls')).toBe('site-filters')
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(button.textContent).toBe('Filters')
      }

      await press(rowButton())
      expect(rowButton().getAttribute('aria-expanded')).toBe('true')
      expect(rowButton().textContent).toBe('Hide filters')

      await press(rowButton())
      expect(rowButton().getAttribute('aria-expanded')).toBe('false')
      expect(rowButton().textContent).toBe('Filters')
    })

    it('name the filters as a region of the page, under a heading, and no dialog', () => {
      made(true)

      expect(filters().tagName).toBe('ASIDE')
      expect(filters().getAttribute('aria-label')).toBe('Filters')
      expect(filters().querySelector('.filters-head h2').textContent).toBe('Filters')
      expect(filters().hasAttribute('role')).toBe(false)
      expect(filters().hasAttribute('aria-modal')).toBe(false)
    })

    it('say their words in the language where it has them, and that they are English where not', async () => {
      made(false)
      // The words of the two buttons stand in an element of their own: after them a button holds the number of filters that are set.
      const says = (element: Element) => {
        const words = element.matches('button') ? element.firstElementChild : element
        return [words.textContent, words.getAttribute('lang'), words.getAttribute('dir')]
      }
      const heading = () => filters().querySelector('.filters-head h2')

      show(state(COUNTS, { language: 'de', translatedContent: rows({ 'Hide filters': 'Filter ausblenden' }) }))
      expect(says(rowButton())).toEqual(['Filters', 'en', 'ltr'])
      expect(says(searchRowButton())).toEqual(['Filters', 'en', 'ltr'])
      expect(says(heading())).toEqual(['Filters', 'en', 'ltr'])
      await press(rowButton())
      expect(says(rowButton())).toEqual(['Filter ausblenden', null, null])

      show(state(COUNTS, { language: 'de', translatedContent: rows({ Filters: 'Filter' }) }))
      expect(says(rowButton())).toEqual(['Hide filters', 'en', 'ltr'])
      expect(says(heading())).toEqual(['Filter', null, null])
      // The region holds every control of the form, so its name cannot say a language.
      expect(filters().getAttribute('aria-label')).toBe('Filter')
      expect(filters().hasAttribute('lang')).toBe(false)
      await press(rowButton())
      expect(says(rowButton())).toEqual(['Filter', null, null])
      expect(says(searchRowButton())).toEqual(['Filter', null, null])
    })

    it('show the filters at a press and hide them at the next, either of them', async () => {
      made(false)

      await press(rowButton())
      expect(open()).toBe(true)
      await press(rowButton())
      expect(open()).toBe(false)

      await press(searchRowButton())
      expect(open()).toBe(true)
      await press(rowButton())
      expect(open()).toBe(false)
    })

    // The button of the search row is in the page all the time, so that the keyboard can be handed
    // back to it. It is drawn while the band above the form has scrolled away, when the search row
    // is all of the page's head that is in view, and the filters are closed.
    it('have the one in the search row drawn only while the band has scrolled away and the filters are closed', async () => {
      const form = made(false)
      expect(drawn(searchRowButton())).toBe(false)

      form.docked.set(true)
      fixture.detectChanges()
      expect(one('.fieldrow').classList.contains('is-docked')).toBe(true)
      expect(drawn(searchRowButton())).toBe(true)

      await press(searchRowButton())
      expect(open()).toBe(true)
      expect(drawn(searchRowButton())).toBe(false)
      expect(searchRowButton()).not.toBeNull()

      await press(rowButton())
      expect(drawn(searchRowButton())).toBe(true)

      form.docked.set(false)
      fixture.detectChanges()
      expect(drawn(searchRowButton())).toBe(false)
    })

    it('take the band for scrolled away when the line that ends it has left the window at its top', () => {
      const form = made(false)
      const [watcher] = BandWatcher.made
      // Two lines are watched: the band's end, and the line above the filters.
      expect(BandWatcher.made.length).toBe(2)
      expect(watcher.watched).toEqual([one('.band-end')])
      // The line stands before the search row, as the first thing of the form.
      expect(one('.band-end').nextElementSibling).toBe(one('.fieldrow'))
      expect(form.docked()).toBe(false)

      watcher.sees(false, -1)
      expect(form.docked()).toBe(true)

      watcher.sees(true, 0)
      expect(form.docked()).toBe(false)

      // Out of the window at its lower edge: the band is still to come, and has not scrolled away.
      watcher.sees(false, 900)
      expect(form.docked()).toBe(false)

      fixture.destroy()
      expect(watcher.watched).toEqual([])
    })

    // Beside the list the wheel over the filters is theirs alone only once their whole box is in the
    // window, which the stylesheet reads from the class (filters-frame.scss).
    it('take the filters for held under the search row when the line above them has left the window at its top, and say so on them', () => {
      const form = made(true)
      const [, watcher] = BandWatcher.made
      expect(watcher.watched).toEqual([one('.filters-line')])
      // The line stands before what holds the filters and the list.
      expect(one('.filters-line').nextElementSibling).toBe(one('.lay'))
      expect(form.filtersHeld()).toBe(false)
      expect(filters().classList.contains('is-held')).toBe(false)

      watcher.sees(false, -1)
      fixture.detectChanges()
      expect(form.filtersHeld()).toBe(true)
      expect(filters().classList.contains('is-held')).toBe(true)

      watcher.sees(true, 0)
      fixture.detectChanges()
      expect(form.filtersHeld()).toBe(false)
      expect(filters().classList.contains('is-held')).toBe(false)

      // Out of the window at its lower edge: the page is not scrolled as far as the filters.
      watcher.sees(false, 900)
      fixture.detectChanges()
      expect(filters().classList.contains('is-held')).toBe(false)

      fixture.destroy()
      expect(watcher.watched).toEqual([])
    })

    it('hand the count that the filters were opened or hidden, once for each press', async () => {
      made(false)
      expect(handed()).toEqual([])

      await press(rowButton())
      expect(handed()).toEqual([['filters-opened']])
      await press(rowButton())
      expect(handed()).toEqual([['filters-hidden']])

      await press(searchRowButton())
      expect(handed()).toEqual([['filters-opened']])
      await press(rowButton())
      expect(handed()).toEqual([['filters-hidden']])

      // In a wide window the first press hides them.
      fixture.destroy()
      made(true)
      await press(rowButton())
      expect(handed()).toEqual([['filters-hidden']])
      await press(rowButton())
      expect(handed()).toEqual([['filters-opened']])
    })

    // No visitor pressed anything: the page opened, or the window changed its width.
    it('hand the count nothing when the form is made with the filters open, or when the window\'s width opens or closes them', () => {
      made(true)
      expect(open()).toBe(true)
      expect(handed()).toEqual([])

      width.becomes(false)
      fixture.detectChanges()
      expect(open()).toBe(false)
      width.becomes(true)
      fixture.detectChanges()
      expect(open()).toBe(true)

      expect(handed()).toEqual([])
    })
  })

  // In a narrow window the filters stand in the list's place: the page is brought to the row under
  // the search row, which the filters then follow, and the keyboard is handed to the filters. In a
  // wide window they stand beside the list, and a press on the row's button moves neither.
  describe('the page and the keyboard when they open', () => {
    /** How far under the search row's lower edge the row under it begins, with the page scrolled to `y`. */
    const underTheSearchRow = (y: number) =>
      window.scrollY + one('.found').getBoundingClientRect().top - y - one('.fieldrow').offsetHeight

    it('hand the keyboard to the filters and bring the page to the row under the search row, in a narrow window', async () => {
      made(false)
      rowButton().focus()

      await press(rowButton())

      expect(document.activeElement).toBe(filters())
      // No control, and no stop of the Tab key: the keyboard is only handed to it.
      expect(filters().getAttribute('tabindex')).toBe('-1')
      expect(scrollTo).toHaveBeenCalledTimes(1)
      const [x, y] = scrollTo.calls.mostRecent().args
      expect(x).toBe(0)
      expect(underTheSearchRow(y)).toBeGreaterThanOrEqual(0)
      expect(underTheSearchRow(y)).toBeLessThan(16)
    })

    it('leave the keyboard on the button and the page where it is, in a wide window', async () => {
      made(true)
      rowButton().focus()

      await press(rowButton())
      await press(rowButton())

      expect(open()).toBe(true)
      expect(document.activeElement).toBe(rowButton())
      expect(scrollTo).not.toHaveBeenCalled()
    })

    // That button is not drawn while the filters are open, and a button that is gone keeps no keyboard.
    it('hand the keyboard to the filters when the button of the search row opened them, in a wide window too', async () => {
      const form = made(true)
      await press(rowButton())
      form.docked.set(true)
      fixture.detectChanges()
      searchRowButton().focus()

      await press(searchRowButton())

      expect(open()).toBe(true)
      expect(document.activeElement).toBe(filters())
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })

  // The search row stays at the window's top and the filters stay beside the list, so a visitor
  // changes the search or a filter from anywhere down the list. The list then begins anew, with one
  // page of cards, and the page is brought up to where the list begins, from which the result is
  // seen from its first card: to the row with the count for a change in the search row, and for a
  // change in the filters to where the list begins at the search row's foot and no further, because
  // from that place on the search row holds the filters beside the list, which then stand where they
  // stood under the pointer. The page the specs run in is scrolled for these, by a room of the spec's
  // own under the form; `window.scrollTo`, which the form calls, is the spy.
  describe('a change of the search or of a filter while the page stands down the list', () => {
    let room: HTMLElement
    const field = () => one<HTMLInputElement>('.fieldrow input.main-field')
    const power = () => one('[appCount="filter-power"]')
    /** How far under the search row's lower edge the row under it begins, with the page scrolled to `y`. */
    const underTheSearchRow = (y: number) =>
      window.scrollY + one('.found').getBoundingClientRect().top - y - one('.fieldrow').offsetHeight
    /** How far under the search row's lower edge the list's part of the page begins, with the page scrolled to `y`. */
    const listUnderTheSearchRow = (y: number) =>
      window.scrollY + one('.lay').getBoundingClientRect().top - y - one('.fieldrow').offsetHeight
    /** Where the page stands when the row with the count stands at the search row's foot. */
    const atTheRow = () => window.scrollY + one('.found').getBoundingClientRect().top - one('.fieldrow').offsetHeight - 6
    /** The page, scrolled for real: so far below the place of the row, or above it. */
    const stand = (below: number) => {
      room = document.createElement('div')
      room.style.height = '6000px'
      document.body.appendChild(room)
      document.documentElement.scrollTop = 0
      document.documentElement.scrollTop = Math.max(0, atTheRow() + below)
      return window.scrollY - atTheRow()
    }

    afterEach(() => {
      room?.remove()
      document.documentElement.scrollTop = 0
    })

    it('bring the page to the row with the count when something is typed, and leave the keyboard in the field', () => {
      made(true)
      expect(stand(900)).toBeCloseTo(900, 0)
      field().focus()

      type(field(), 'o')

      expect(scrollTo).toHaveBeenCalledTimes(1)
      const [x, y] = scrollTo.calls.mostRecent().args
      expect(x).toBe(0)
      expect(underTheSearchRow(y)).toBeGreaterThanOrEqual(0)
      expect(underTheSearchRow(y)).toBeLessThan(16)
      expect(document.activeElement).toBe(field())
    })

    it('bring the page to where the list begins at the search row\'s foot, and no further, when a filter is pressed', async () => {
      made(true)
      stand(900)

      await press(power())

      expect(scrollTo).toHaveBeenCalledTimes(1)
      const [x, beside] = scrollTo.calls.mostRecent().args
      expect(x).toBe(0)
      expect(listUnderTheSearchRow(beside)).toBeGreaterThanOrEqual(0)
      expect(listUnderTheSearchRow(beside)).toBeLessThan(16)
      // The row with the count is above that place, behind the search row.
      expect(underTheSearchRow(beside)).toBeLessThan(0)
      expect(beside).toBeGreaterThan(atTheRow() + 16)

      // With the filters hidden the search row is what changes the list, and the row is the place.
      scrollTo.calls.reset()
      await press(rowButton())
      expect(open()).toBe(false)
      type(field(), 'o')

      expect(scrollTo).toHaveBeenCalledTimes(1)
      const [, hidden] = scrollTo.calls.mostRecent().args
      expect(underTheSearchRow(hidden)).toBeGreaterThanOrEqual(0)
      expect(underTheSearchRow(hidden)).toBeLessThan(16)
    })

    it('bring the page there from two pixels below the place, and move nothing at the place or above it', async () => {
      made(true)
      // Something typed: the place is the row's.
      expect(stand(2)).toBeCloseTo(2, 0)
      type(field(), 'o')
      expect(scrollTo).toHaveBeenCalledTimes(1)

      // A filter pressed there moves nothing: the list begins further down than the row.
      scrollTo.calls.reset()
      await press(power())
      expect(scrollTo).not.toHaveBeenCalled()

      // A filter pressed: the place is where a press from far down the list brings the page.
      document.documentElement.scrollTop = atTheRow() + 900
      await press(power())
      const [, beside] = scrollTo.calls.mostRecent().args
      scrollTo.calls.reset()
      document.documentElement.scrollTop = beside + 2
      await press(power())
      expect(scrollTo.calls.allArgs()).toEqual([[0, beside]])

      scrollTo.calls.reset()
      document.documentElement.scrollTop = beside
      await press(power())
      document.documentElement.scrollTop = atTheRow()
      type(field(), 'os')
      await press(power())
      document.documentElement.scrollTop = 0
      type(field(), 'osp')
      await press(power())

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('bring the page there in a narrow window while the list is drawn, and not while the filters stand in its place', async () => {
      made(false)
      stand(900)

      type(field(), 'o')

      expect(scrollTo).toHaveBeenCalledTimes(1)

      // The filters open in the list's place, which brings the page to the row once (the spy moves nothing).
      await press(rowButton())
      expect(open()).toBe(true)
      scrollTo.calls.reset()

      await press(power())
      type(field(), 'os')

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('move nothing for a language that is picked, for the bird display, for a scroll or for a step back', async () => {
      const form = made(true)
      // The page the specs run in stands where the spec before left it, and the specs run in an
      // order of chance. Left below the place where the list begins, the page was brought up by the
      // form at the press that follows, as the form is made to do, and the last statement failed.
      // Measured on 15 Dec 2026: in 100 of 100 runs right after the spec of Escape in a wide window,
      // which leaves the keyboard on a tile far down the filters, with 900px above the form, as the
      // runner's list of results is late in a whole run. So the page is put at its top first.
      document.documentElement.scrollTop = 0
      // A filter pressed at the page's top, which is an entry to step back from.
      await press(power())
      const searches = () => (TestBed.inject(MockStore).dispatch as jasmine.Spy).calls.allArgs()
        .filter(([action]) => action.type === search.type).length
      spyOn(TestBed.inject(MockStore), 'dispatch').and.callThrough()
      stand(900)

      form.languageChange('de')
      form.assetPackChange('silhouette')
      window.dispatchEvent(new Event('scroll'))
      ;(TestBed.inject(ADDRESS_BAR) as unknown as FakeAddressBar).back()
      fixture.detectChanges()

      // The step back searched again, with the view of the entry it led to.
      expect(searches()).toBe(1)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    // The chips of a search read as a sentence stand above the list and are in the window when one
    // is pressed, so the list begins under the chip, and the next chip stays under the pointer.
    it('move nothing for a chip of a sentence that is removed', () => {
      const form = made(true)
      type(field(), 'cheap wetland birds')
      scrollTo.calls.reset()
      stand(900)

      form.readAsText('cheap', 0)
      fixture.detectChanges()

      expect(form.query.asText).toEqual(['cheap'])
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })

  // At the foot of the filters, which stays in view. In a window where the filters stand in the
  // list's place it is the way to the list.
  describe('the button that shows the cards', () => {
    const showCards = () => one<HTMLButtonElement>('aside.filters > .dock > button.show-cards')

    it('says how many cards it shows', () => {
      made(false)
      expect(showCards().textContent.trim()).toBe('Show 808 cards')
      expect(showCards().type).toBe('button')

      show(state({ ...COUNTS, birdCards: 1, hummingbirdCards: 0, bonusCards: 0 }))
      expect(showCards().textContent.trim()).toBe('Show 1 card')

      show(state({ ...COUNTS, birdCards: 0, hummingbirdCards: 0, bonusCards: 0 }))
      expect(showCards().textContent.trim()).toBe('Show 0 cards')
    })

    it('closes the filters and hands the keyboard back to the button that opened them', async () => {
      made(false)
      await press(rowButton())
      expect(open()).toBe(true)

      await press(showCards())

      expect(open()).toBe(false)
      expect(document.activeElement).toBe(rowButton())
    })

    // It is counted by its own name, by the directive on it, and not as a press that hid the filters.
    it('hands the count its own name, once, and not that the filters were hidden', async () => {
      made(false)
      await press(rowButton())
      handed()

      await press(showCards())

      expect(handed()).toEqual([['filters-show-cards']])
    })

    it('says its words in the language where it has them, and that they are English where not', () => {
      made(false)
      const says = () => [showCards().textContent.trim(), showCards().getAttribute('lang'), showCards().getAttribute('dir')]

      show(state(COUNTS, { language: 'de', translatedContent: {} }))
      expect(says()).toEqual(['Show 808 cards', 'en', 'ltr'])

      show(state(COUNTS, { language: 'de', translatedContent: rows({ 'Show {n} cards': '{n} Karten zeigen' }) }))
      expect(says()).toEqual(['808 Karten zeigen', null, null])

      // The sentence for one card is a row of its own.
      show(state({ ...COUNTS, birdCards: 1, hummingbirdCards: 0, bonusCards: 0 },
        { language: 'de', translatedContent: rows({ 'Show {n} cards': '{n} Karten zeigen' }) }))
      expect(says()).toEqual(['Show 1 card', 'en', 'ltr'])
    })
  })

  // Escape closes the filters where they stand in the list's place, and the keyboard goes back to
  // the button that opened them. Where they stand beside the list they cover nothing, and stay.
  describe('Escape', () => {
    const nest = () => one('button.tile[aria-label="bowl nest"]')

    it('closes the filters in a narrow window and hands the keyboard to the button that opened them', async () => {
      made(false)
      await press(rowButton())
      expect(document.activeElement).toBe(filters())

      const key = await escape(nest())

      expect(open()).toBe(false)
      expect(document.activeElement).toBe(rowButton())
      // Stopped by nobody: a dialog over the page would hear it too, and there is none.
      expect(key.defaultPrevented).toBe(false)
    })

    it('hands the keyboard to the button of the search row when that one opened them and is drawn again', async () => {
      const form = made(false)
      form.docked.set(true)
      fixture.detectChanges()
      await press(searchRowButton())
      expect(open()).toBe(true)

      await escape(filters())

      expect(open()).toBe(false)
      expect(document.activeElement).toBe(searchRowButton())
    })

    // The band is back in view, so the button of the search row is not drawn: the keyboard goes to the row's.
    it('hands the keyboard to the button of the row when the one that opened them is not drawn any more', async () => {
      const form = made(false)
      form.docked.set(true)
      fixture.detectChanges()
      await press(searchRowButton())
      form.docked.set(false)
      fixture.detectChanges()

      await escape(filters())

      expect(open()).toBe(false)
      expect(document.activeElement).toBe(rowButton())
    })

    it('closes them from the button that hides them, which says that they are open', async () => {
      made(false)
      await press(rowButton())
      rowButton().focus()

      await escape(rowButton())

      expect(open()).toBe(false)
      expect(document.activeElement).toBe(rowButton())
    })

    it('does nothing in a wide window, where the filters stand beside the list', async () => {
      made(true)
      nest().focus()

      await escape(nest())

      expect(open()).toBe(true)
      expect(document.activeElement).toBe(nest())
    })

    it('does nothing while the filters are closed', async () => {
      made(false)
      one('input.main-field').focus()

      await escape(one('input.main-field'))

      expect(open()).toBe(false)
      expect(document.activeElement).toBe(one('input.main-field'))
    })

    // A list of choices that a control of the form has open takes the key for itself: the control
    // says that it has one open. The next Escape is the filters'.
    it('leaves the key to a control of the filters that has a list open, and closes the filters at the next', async () => {
      made(false)
      await press(rowButton())
      const display = one('.assetPack-wrapper mat-select')
      await press(display.querySelector('.mat-mdc-select-trigger'))
      expect(display.getAttribute('aria-expanded')).toBe('true')

      await escape(display)

      expect(display.getAttribute('aria-expanded')).toBe('false')
      expect(open()).toBe(true)

      await escape(display)

      expect(open()).toBe(false)
    })

    it('is told to the count by no name, whatever it does', async () => {
      made(false)
      await press(rowButton())
      handed()

      await escape(nest())
      await escape(one('input.main-field'))

      expect(handed()).toEqual([])
    })
  })

  // The page's heading says how many cards the list holds, and is told to a screen reader when the
  // number changes.
  describe('the page\'s heading', () => {
    const heading = () => one('.found > h1.count')

    it('says how many cards the list holds: its birds, hummingbirds and bonus cards, and no ruling among them', () => {
      made(false)

      expect(heading().textContent).toBe('808 cards')
      expect(fixture.nativeElement.querySelectorAll('h1').length).toBe(1)

      show(state({ birdCards: 12, hummingbirdCards: 3, bonusCards: 2, rulingCards: 57, fanArtCards: 5 }))
      expect(heading().textContent).toBe('17 cards')

      show(state({ ...COUNTS, birdCards: 0, hummingbirdCards: 0, bonusCards: 0 }))
      expect(heading().textContent).toBe('0 cards')
    })

    it('says "1 card" for one, whichever kind of card it is', () => {
      made(false)

      for (const kind of ['birdCards', 'hummingbirdCards', 'bonusCards']) {
        show(state({ ...COUNTS, birdCards: 0, hummingbirdCards: 0, bonusCards: 0, [kind]: 1 }))
        expect(heading().textContent).withContext(kind).toBe('1 card')
      }
    })

    it('is told to a screen reader when it changes, whole and without haste', () => {
      made(false)

      expect(heading().getAttribute('aria-live')).toBe('polite')
      expect(heading().getAttribute('aria-atomic')).toBe('true')
    })

    it('stands between the button that shows the filters and Reset, in the row under the search row', () => {
      made(false)

      // Three things and no box between them, and after them the chips of what is set, whose element draws no box while nothing is set.
      const things = Array.from(one('.found').children)
        .map(child => child.matches('app-filter-chips') ? 'the chips of what is set' : child.className)
      expect(things).toEqual(['btn filters-toggle', 'count', 'textbtn row-reset', 'the chips of what is set'])
      expect(one('.fieldrow').compareDocumentPosition(one('.found')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('says its words in the language where it has them, and that they are English where not', () => {
      made(false)
      const says = () => [heading().textContent, heading().getAttribute('lang'), heading().getAttribute('dir')]
      expect(says()).toEqual(['808 cards', null, null])

      show(state(COUNTS, { language: 'de', translatedContent: {} }))
      expect(says()).toEqual(['808 cards', 'en', 'ltr'])

      show(state(COUNTS, { language: 'de', translatedContent: rows({ '{n} cards': '{n} Karten' }) }))
      expect(says()).toEqual(['808 Karten', null, null])

      // The sentence for one card is a row of its own.
      const one$ = { ...COUNTS, birdCards: 1, hummingbirdCards: 0, bonusCards: 0 }
      show(state(one$, { language: 'de', translatedContent: rows({ '{n} cards': '{n} Karten' }) }))
      expect(says()).toEqual(['1 card', 'en', 'ltr'])

      show(state(one$, { language: 'de', translatedContent: rows({ '{n} cards': '{n} Karten', '1 card': '1 Karte' }) }))
      expect(says()).toEqual(['1 Karte', null, null])
    })
  })

  // Two buttons reset the form: one in the row under the search row, which is in view with the
  // filters closed, and the form's own in the foot of the filters.
  describe('Reset', () => {
    const RESETS: [string, string][] = [
      ['in the row under the search row', '.found > button.row-reset'],
      ['in the foot of the filters', 'aside.filters > .dock > button[aria-label="Reset all filters"]'],
    ]
    const bonusField = () => one<HTMLInputElement>('.long-field input')
    const mainField = () => one<HTMLInputElement>('input.main-field')

    for (const [where, selector] of RESETS) {
      it(`${where} clears the search, the filters and what is typed into the bonus cards field, and keeps the sets`, async () => {
        const form = made(true)
        type(mainField(), 'heron')
        one('button.tile[aria-label="bowl nest"]').click()
        one('button.tile[aria-label="fish"]').click()
        one('button.tile[aria-label="British Birds promo pack, on"]').click()
        one('.rulings-toggle').click()
        type(bonusField(), 'anat')
        fixture.detectChanges()
        expect(form.query.main).toBe('heron')
        expect(form.query.nest.cavity).toBe(false)
        expect(form.bonusControl.value).toBe('anat')

        await press(one(selector))

        expect(form.query).toEqual({ ...defaultQuery(), promoPack: { ...defaultQuery().promoPack, promoUK: false } })
        expect(mainField().value).toBe('')
        expect(form.bonusControl.value).toBe('')
        expect(bonusField().value).toBe('')
        // The sets are the visitor's own from the press that switched one: the plain address stands for them.
        expect((TestBed.inject(ADDRESS_BAR) as FakeAddressBar).search()).toBe('')
      })

      // Letters that the field holds and its control does not know: a pick from the suggestions
      // empties the control and can leave what was typed in the field.
      it(`${where} empties the bonus cards field of letters that only the field holds`, async () => {
        const form = made(true)
        bonusField().value = 'anat'
        expect(form.bonusControl.value).toBeFalsy()

        await press(one(selector))

        expect(bonusField().value).toBe('')
      })

      it(`${where} hands the count the one name of Reset`, async () => {
        made(true)
        expect(one(selector).getAttribute('appCount')).toBe('filter-reset')
        handed()

        await press(one(selector))

        expect(handed()).toEqual([['filter-reset']])
      })
    }

    it('is named "Reset" in the row, with its symbol kept from a screen reader', () => {
      made(false)
      const reset = one('.found > button.row-reset')

      expect(reset.querySelector('span').textContent).toBe('Reset')
      expect(reset.querySelector('mat-icon').getAttribute('aria-hidden')).toBe('true')
      expect(reset.getAttribute('type')).toBe('button')
    })
  })

  // A text field in a row of its own, which stays at the window's top. The line under the row
  // says what the field searches.
  describe('the search field', () => {
    const field = () => one<HTMLInputElement>('.fieldrow input.main-field')
    const hint = () => one('.hintrow > .hint')

    it('is a text field named "Search birds and bonus cards", which it also says while it is empty', () => {
      made(false)

      expect(field().type).toBe('text')
      expect(field().getAttribute('aria-label')).toBe('Search birds and bonus cards')
      expect(field().getAttribute('placeholder')).toBe('Search birds and bonus cards')
      expect(field().closest('[role="search"]')).toBe(one('.fieldrow .perch'))
      // The one text field of the row, and the first of the form: a removed chip hands the keyboard to it.
      expect(fixture.nativeElement.querySelector('input')).toBe(field())
    })

    it('is described by the line under the search row, which says what it searches', () => {
      made(false)

      expect(document.getElementById(field().getAttribute('aria-describedby'))).toBe(hint())
      expect(hint().textContent).toBe('Name, scientific name or power text.')
      expect(one('.fieldrow').nextElementSibling).toBe(hint().parentElement)
    })

    it('searches with what is typed, at every letter, and writes it to the address', () => {
      const form = made(false)
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar

      type(field(), 'h')
      expect(form.query.main).toBe('h')
      type(field(), 'heron')

      expect(form.query.main).toBe('heron')
      expect(bar.entries).toEqual(['', '?find=heron'])
    })

    it('says its name and its line in the language where it has them, and the line says that it is English where not', () => {
      made(false)
      const says = () => [field().getAttribute('aria-label'), field().getAttribute('placeholder'), hint().textContent]
      const mark = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]

      show(state(COUNTS, { language: 'de', translatedContent: {} }))
      expect(says()).toEqual(['Search birds and bonus cards', 'Search birds and bonus cards', 'Name, scientific name or power text.'])
      expect(mark(hint())).toEqual(['en', 'ltr'])
      // What is typed into the field is the visitor's, in whatever language: the field says none.
      expect(mark(field())).toEqual([null, null])

      show(state(COUNTS, { language: 'de', translatedContent: rows({
        'Search birds and bonus cards': 'Vögel und Bonuskarten suchen',
        'Name, scientific name or power text.': 'Name, wissenschaftlicher Name oder Fähigkeitstext.',
      }) }))
      expect(says())
        .toEqual(['Vögel und Bonuskarten suchen', 'Vögel und Bonuskarten suchen', 'Name, wissenschaftlicher Name oder Fähigkeitstext.'])
      expect(mark(hint())).toEqual([null, null])
      expect(mark(field())).toEqual([null, null])
    })
  })

  // In the search row, at the field's end, while there is something to clear.
  describe('the button that clears the search field', () => {
    const field = () => one<HTMLInputElement>('.fieldrow input.main-field')
    const clear = () => one<HTMLButtonElement>('.fieldrow button.fieldbtn')

    it('is there only while the field holds text', () => {
      made(false)
      expect(clear()).toBeNull()

      type(field(), 'o')
      expect(clear()).not.toBeNull()

      type(field(), '')
      expect(clear()).toBeNull()
    })

    it('is a button named "Clear", with its symbol kept from a screen reader', () => {
      made(false)
      type(field(), 'osprey')

      expect(clear().type).toBe('button')
      expect(clear().getAttribute('aria-label')).toBe('Clear')
      expect(clear().querySelector('mat-icon').getAttribute('aria-hidden')).toBe('true')
      expect(clear().hasAttribute('lang')).toBe(false)
    })

    it('clears the field, searches for everything again and hands the keyboard to the field', async () => {
      const form = made(false)
      const store = TestBed.inject(MockStore)
      type(field(), 'osprey')
      expect(form.query.main).toBe('osprey')
      const dispatch: jasmine.Spy = spyOn(store, 'dispatch').and.callThrough()
      clear().focus()

      await press(clear())

      expect(form.query.main).toBe('')
      expect(field().value).toBe('')
      expect(clear()).toBeNull()
      expect(document.activeElement).toBe(field())
      expect(dispatch.calls.allArgs().map(([action]) => action).filter(action => action.type === search.type))
        .toEqual([{ ...defaultQuery(), type: search.type }])
      expect((TestBed.inject(ADDRESS_BAR) as FakeAddressBar).search()).toBe('')
    })

    it('hands the count its own name, once', async () => {
      made(false)
      type(field(), 'osprey')
      expect(handed()).toEqual([['search-typed']])

      await press(clear())

      expect(handed()).toEqual([['search-cleared']])
    })

    it('leaves the filters as they are', async () => {
      made(false)
      type(field(), 'osprey')
      await press(clear())
      expect(open()).toBe(false)

      await press(rowButton())
      type(field(), 'osprey')
      await press(clear())
      expect(open()).toBe(true)
    })

    it('is named in the language where it has the word, and says that its name is English where not', () => {
      made(false)
      type(field(), 'osprey')
      const says = () => [clear().getAttribute('aria-label'), clear().getAttribute('lang'), clear().getAttribute('dir')]

      show(state(COUNTS, { language: 'de', translatedContent: {} }))
      expect(says()).toEqual(['Clear', 'en', 'ltr'])

      show(state(COUNTS, { language: 'de', translatedContent: rows({ Clear: 'Leeren' }) }))
      expect(says()).toEqual(['Leeren', null, null])
    })
  })
})
