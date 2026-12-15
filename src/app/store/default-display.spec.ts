import { ChangeDetectorRef, ElementRef } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { Router } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { NEVER } from 'rxjs'
import { CookiesService } from '../cookies.service'
import { SearchComponent } from '../search/search.component'
import { TranslatePipe } from '../translate.pipe'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR } from '../view-address.service'
import { changeAssetPack } from './app.actions'
import { BirdCard, isBirdCard } from './app.interfaces'
import { initialState } from './app.reducer'
import { cardArtUrl, displayFor, hasPlate, hasRobbieDrawing } from './asset-packs'

// Who is shown which birds, by what the visitor has stored: the historical plates are what a
// visitor who chose nothing sees, and a visitor's own choice stays. Every row runs against the test
// browser's real document.cookie and the real CookiesService, so "stored" is what a returning
// visitor's browser would hold, and "a page loaded again" is a new form and a new start of the
// store reading what the last page wrote.
describe('the bird display a visitor is shown', () => {
  let dialog: jasmine.SpyObj<MatDialog>
  let store: MockStore
  let form: SearchComponent

  // The bird with a picture is the first of the card data that has a historical plate and a
  // hand-drawn card. The bird without one is the spec's own: a bird of the data that has no plate
  // today can get one tomorrow. It is a whole row of the card data under an id and a name that no
  // card has, so no pack lists it.
  const birds = initialState.birdCards.filter(isBirdCard)
  const COVERED = birds.find(card => hasPlate(card.id) && hasRobbieDrawing(card.id))
  const BARE: BirdCard = { ...birds[0], id: 900001, 'Common name': 'A bird that no pack has' }
  const covered = COVERED.id
  const bare = BARE.id
  const PLATE = `assets/cards/birds-plates/${covered}.webp`
  const SILHOUETTE = `assets/cards/birds/${covered}.webp`

  const expire = (name: string) => document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  const clearCookies = () => {
    for (const name of document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(Boolean))
      expire(name)
  }
  /** What the browser holds, as a visit before this one left it. */
  const keep = (name: string, value: string) => document.cookie = `${name}=${value}; path=/`
  const stored = () => new CookiesService().getCookie('assetPack')

  /**
   * The display the store starts a page with. This is a copy of the line of the reducer's first
   * state, which a spec cannot run again: that state is made once, when the reducer's file is
   * loaded. test/bird-display.test.mjs holds the reducer to the line, and the browser tests of a
   * stored choice hold the page.
   */
  const storeStartsWith = () => displayFor(new CookiesService().getCookie('assetPack'))
  /** What the form told the store since the page was loaded. */
  const told = () => (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
    .filter(action => action.type === changeAssetPack.type).map(action => action.assetPack)
  /** The display of the page as it stands: what the store started with, or what the form told it last. */
  const shown = () => told().at(-1) ?? storeStartsWith()
  /** The picture of the bird that has a plate, and of the bird that has none, on the page as it stands. */
  const pictures = () => [cardArtUrl(shown(), covered), cardArtUrl(shown(), bare)]

  /** A page, loaded: the search form as the list builds it, with the browser's own cookies. */
  function load(): SearchComponent {
    TestBed.resetTestingModule()
    dialog = jasmine.createSpyObj('MatDialog', ['open'])
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { displayedStats: { rulingCards: 0, fanArtCards: 0 }, translatedContent: {} } } }),
        CookiesService,
        { provide: MatDialog, useValue: dialog },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        { provide: Router, useValue: { events: NEVER } },
        { provide: ChangeDetectorRef, useValue: jasmine.createSpyObj('ChangeDetectorRef', ['markForCheck']) },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        TranslatePipe,
      ],
    })
    store = TestBed.inject(MockStore)
    spyOn(store, 'dispatch').and.callThrough()
    form = TestBed.runInInjectionContext(() => new SearchComponent())
    form.ngOnInit()
    return form
  }

  beforeEach(clearCookies)
  afterEach(clearCookies)

  // The same for every row: the bird without a plate keeps its silhouette whatever is shown.
  afterEach(() => expect(pictures()[1]).toBe(`assets/cards/birds/${bare}.webp`))

  it('takes its two birds for what they are: one of the data that has a plate and a hand-drawn card, '
    + 'and one of its own that no pack has', () => {
    // A page is loaded, as in every row: what follows each row asks it for the pictures.
    load()

    expect([COVERED, BARE].map(card => String(card.CardType))).toEqual(['Bird', 'Bird'])
    expect([COVERED, BARE].map(card => hasPlate(card.id))).toEqual([true, false])
    expect([COVERED, BARE].map(card => hasRobbieDrawing(card.id))).toEqual([true, false])
    // The spec's own is no card of the data, of any kind.
    expect([...initialState.birdCards, ...initialState.bonusCards].map(card => card.id)).not.toContain(BARE.id)
  })

  describe('for a visitor who never chose', () => {
    it('is the plates on a first visit, with nothing opened and nothing stored', () => {
      load()

      expect(storeStartsWith()).toBe('plates')
      expect(form.assetPack).toBe('plates')
      expect(form.currentAssetPackDisplay()).toBe('Historical plates')
      expect(pictures()[0]).toBe(PLATE)
      expect(dialog.open).not.toHaveBeenCalled()
      expect(told()).toEqual([])
      expect(document.cookie).toBe('')
    })

    // A browser can still hold an answer to the cookie question the site once asked. It means nothing.
    for (const answer of ['granted', 'denied'])
      it(`is the plates where the browser still holds an answer to the old question (${answer}), and nothing is stored for it`, () => {
        keep('consent', answer)
        load()

        expect(storeStartsWith()).toBe('plates')
        expect(form.assetPack).toBe('plates')
        expect(pictures()[0]).toBe(PLATE)
        expect(dialog.open).not.toHaveBeenCalled()
        expect(stored()).toBe('')

        // A page loaded again.
        load()
        expect([storeStartsWith(), form.assetPack, stored()]).toEqual(['plates', 'plates', ''])
      })
  })

  describe('for a visitor who chose before the plates were what everyone starts with', () => {
    // The choice is honoured and left where it is, so that it holds whatever the site starts with.
    it('is the plates for one who chose the plates, and the stored choice is kept', () => {
      keep('consent', 'granted')
      keep('assetPack', 'plates')
      load()

      expect([storeStartsWith(), form.assetPack]).toEqual(['plates', 'plates'])
      expect(pictures()[0]).toBe(PLATE)
      expect(stored()).toBe('plates')
      expect(told()).toEqual([])
      expect(dialog.open).not.toHaveBeenCalled()

      load()
      expect([storeStartsWith(), form.assetPack, stored()]).toEqual(['plates', 'plates', 'plates'])
    })

    it('is Robbie\'s birds for one who chose them, and the stored choice is kept', () => {
      keep('consent', 'denied')
      keep('assetPack', 'robbie')
      load()

      expect([storeStartsWith(), form.assetPack]).toEqual(['robbie', 'robbie'])
      expect(pictures()[0]).toBe(`assets/cards/birds-robbie/${covered}.webp`)
      expect(stored()).toBe('robbie')
      expect(dialog.open).not.toHaveBeenCalled()

      load()
      expect([storeStartsWith(), form.assetPack, stored()]).toEqual(['robbie', 'robbie', 'robbie'])
    })

    // Going back to the silhouettes took the stored choice away then, because the silhouettes were
    // what was not stored. Nothing is left that tells this visitor from one who never chose.
    it('is the plates for one who chose the plates and went back to the silhouettes: nothing was stored', () => {
      keep('consent', 'granted')
      keep('assetPack', 'plates')
      // What the form did then, when the silhouettes were chosen again.
      new CookiesService().deleteCookie('assetPack')
      expect(stored()).toBe('')
      load()

      expect([storeStartsWith(), form.assetPack]).toEqual(['plates', 'plates'])
      expect(pictures()[0]).toBe(PLATE)
      expect(dialog.open).not.toHaveBeenCalled()
    })

    // The same whether or not the browser still holds an answer to the cookie question the site once asked.
    for (const question of ['answered', 'unanswered'])
      it(`is the plates for one whose stored choice is a pack the site no longer has, which is taken away (question ${question})`, () => {
        if (question === 'answered') keep('consent', 'granted')
        keep('assetPack', 'diffusion')

        // Before the form is there, and on a page that draws none.
        expect(storeStartsWith()).toBe('plates')
        load()

        expect(form.assetPack).toBe('plates')
        expect(form.currentAssetPackDisplay()).toBe('Historical plates')
        expect(told()).toEqual(['plates'])
        expect(pictures()[0]).toBe(PLATE)
        expect(stored()).toBe('')
        expect(dialog.open).not.toHaveBeenCalled()

        load()
        expect([storeStartsWith(), form.assetPack, stored()]).toEqual(['plates', 'plates', ''])
        expect(told()).toEqual([])
      })
  })

  describe('for a visitor who chooses "Silhouettes"', () => {
    // The choice is stored from the pick, as every preference is: nothing is asked first. A browser
    // that still holds an answer to the cookie question the site once asked is no different.
    for (const answer of ['', 'granted', 'denied'])
      it(`is the silhouettes on that page and on the next (${answer ? `old answer ${answer}` : 'a first visit'})`, () => {
        if (answer) keep('consent', answer)
        load()
        form.assetPackChange('silhouette')

        expect(told()).toEqual(['silhouette'])
        expect(pictures()[0]).toBe(SILHOUETTE)
        expect(stored()).toBe('silhouette')
        expect(dialog.open).not.toHaveBeenCalled()

        load()
        expect([storeStartsWith(), form.assetPack, stored()]).toEqual(['silhouette', 'silhouette', 'silhouette'])
        expect(form.currentAssetPackDisplay()).toBe('Silhouettes')
        expect(pictures()[0]).toBe(SILHOUETTE)
        expect(told()).toEqual([])
        expect(dialog.open).not.toHaveBeenCalled()
      })

    it('is the plates again, with nothing stored, once the plates are chosen again', () => {
      keep('consent', 'granted')
      load()
      form.assetPackChange('silhouette')
      load()
      form.assetPackChange('plates')

      expect(told()).toEqual(['plates'])
      expect(pictures()[0]).toBe(PLATE)
      expect(stored()).toBe('')
      expect(dialog.open).not.toHaveBeenCalled()

      load()
      expect([storeStartsWith(), form.assetPack, stored()]).toEqual(['plates', 'plates', ''])
    })
  })

  // The one note that still opens: for a pack that is neither the silhouettes nor the plates.
  it('opens the pack\'s note for Robbie\'s birds, and for nothing a visitor did not pick', () => {
    keep('consent', 'granted')
    load()
    expect(dialog.open).not.toHaveBeenCalled()

    form.assetPackChange('robbie')
    expect(dialog.open).toHaveBeenCalledTimes(1)
    expect(stored()).toBe('robbie')

    load()
    expect(dialog.open).not.toHaveBeenCalled()
    expect([storeStartsWith(), form.assetPack]).toEqual(['robbie', 'robbie'])
  })
})
