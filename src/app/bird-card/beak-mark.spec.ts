import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { DisplayComponent } from '../display/display.component'
import { HummingbirdCardComponent } from '../hummingbird-card/hummingbird-card.component'
import { IconizePipe } from '../iconize.pipe'
import * as appActions from '../store/app.actions'
import { AppState, BirdCard, SearchQuery, beakFilterOn, isBirdCard, isBonusCard, isHummingbirdCard } from '../store/app.interfaces'
import { appReducer, initialState } from '../store/app.reducer'
import { PLATES, ROBBIE, SILHOUETTES, hasRobbieDrawing, showsPlate } from '../store/asset-packs'
import { selectCard } from '../store/router'
import { defaultQuery } from '../store/view-address'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { BirdCardComponent } from './bird-card.component'

// A card's beak mark: the small picture of the direction the printed card's beak points, which the
// beak filter and the bonus cards count. One rule for every card, whatever it is painted with:
// a card draws the mark when it is told to and never otherwise, once, as the last thing of its
// left column, under the eggs. The list tells its cards while a beak filter is on, and a card's
// page always does. (e2e/beak-mark.spec.ts holds where the mark stands and how large it is.)

const LEFT = 'beak_pointing_left'
const RIGHT = 'beak_pointing_right'
// What a card draws for each mark the card data has, written out and not taken from the function
// that draws it: a mark the data gains later fails here until somebody has said what its card draws.
const ICONS: Record<string, string[]> = {
  L: [LEFT],
  LL: [LEFT],
  LR: [LEFT, RIGHT],
  N: [LEFT, RIGHT],
  R: [RIGHT],
}
const birds = initialState.birdCards.filter(isBirdCard)
const hummingbirds = initialState.birdCards.filter(isHummingbirdCard)
// A card without a plate is one the spec makes: a card of the data that has none today can get a
// plate tomorrow. Each is a whole row of the card data, the bird's of a bird that faces left, under
// an id and a name that no card has, so no pack lists it.
const BARE_BIRD: BirdCard = { ...birds.find(bird => bird['Beak direction'] === 'L'), id: 900001, 'Common name': 'A bird that no pack has' }
const BARE_HUMMINGBIRD: BirdCard = { ...hummingbirds[0], id: 900002, 'Common name': 'A hummingbird that no pack has' }
const marks = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.beak'))
const icons = (el: HTMLElement) => Array.from(el.querySelectorAll('.beak img')).map(img => img.getAttribute('alt'))
/** The reducer's state after a search with the form's query changed by `change`. */
const searched = (change: (query: SearchQuery) => void = () => {}, from: AppState = initialState): AppState => {
  const query = defaultQuery()
  change(query)
  return appReducer(from, appActions.search(query))
}

describe('a card\'s beak mark', () => {
  describe('the one fact that a beak filter is on', () => {
    it('is no while the search\'s two beaks are both on, which filters nothing', () => {
      expect(beakFilterOn(initialState)).toBe(false)
      expect(beakFilterOn(searched())).toBe(false)
      expect(beakFilterOn(searched(query => query.main = 'heron'))).toBe(false)
      // Another filter of the form is no beak filter.
      expect(beakFilterOn(searched(query => query.nest = { ...query.nest, bowl: false }))).toBe(false)
    })

    it('is yes for the left beak alone, for the right beak alone and for neither, and no again once both beaks are on', () => {
      const left = searched(query => query.beak = { left: true, right: false })
      const right = searched(query => query.beak = { left: false, right: true })
      const neither = searched(query => query.beak = { left: false, right: false })

      expect([left, right, neither].map(beakFilterOn)).toEqual([true, true, true])
      for (const state of [left, right, neither])
        expect(beakFilterOn(searched(() => {}, state))).toBe(false)
    })

    it('is yes for a search that was read as a sentence that sets a beak, though the form\'s beaks filter nothing', () => {
      const sentence = searched(query => query.main = 'birds facing left')

      // The sentence was read: the form's own beaks are as they were, and the reading says that it set a beak.
      expect(sentence.understood?.chips.length).toBeGreaterThan(0)
      expect(sentence.query.beak).toEqual({ left: true, right: true })
      expect(sentence.understood.beak).toBe(true)
      expect(beakFilterOn(sentence)).toBe(true)
      expect(beakFilterOn(searched(query => query.main = 'forest birds pointing right'))).toBe(true)
    })

    it('is no for a sentence that sets no beak, and no again when the sentence\'s chip is removed or its words are gone', () => {
      const other = searched(query => query.main = 'cheap wetland birds that tuck cards')
      expect(other.understood?.chips.length).toBeGreaterThan(0)
      expect(beakFilterOn(other)).toBe(false)

      const sentence = searched(query => query.main = 'forest birds facing left')
      const chip = sentence.understood.chips.find(({ label }) => JSON.stringify(label).includes('beak'))
      expect(chip).toBeDefined()
      // Removing the chip leaves its words to the text search.
      const removed = searched(query => { query.main = 'forest birds facing left'; query.asText = [chip.words] }, sentence)
      expect(beakFilterOn(removed)).toBe(false)
      expect(beakFilterOn(searched(() => {}, sentence))).toBe(false)
    })
  })

  describe('on a card', () => {
    let store: MockStore<{ app: AppState }>
    type Card = typeof BirdCardComponent | typeof HummingbirdCardComponent
    const draw = (component: Card, bird: BirdCard, assetPack: string, told?: boolean,
                  app: Partial<AppState> = {}): ComponentFixture<unknown> => {
      TestBed.resetTestingModule()
      TestBed.configureTestingModule({
        declarations: [component, ...WORDS, IconizePipe, TranslatePipe],
        providers: [provideMockStore({ initialState: { app: { ...initialState, assetPack, ...app } } }), TranslatePipe],
        schemas: [NO_ERRORS_SCHEMA],
      })
      store = TestBed.inject(MockStore)
      const fixture: ComponentFixture<unknown> = TestBed.createComponent<unknown>(component)
      fixture.componentRef.setInput('card', bird)
      if (told !== undefined) fixture.componentRef.setInput('showBeakDirection', told)
      fixture.detectChanges()
      return fixture
    }
    // A bird that has a plate, found by what the pack's list says of it, and the spec's own bird, which has none.
    const withPlate = birds.find(bird => showsPlate(PLATES, bird.id) && bird['Beak direction'] === 'R')
    const withoutPlate = BARE_BIRD
    const DISPLAYS = [PLATES, SILHOUETTES, ROBBIE]

    it('takes its cards for what they are: a bird and a hummingbird of the data that have a plate, '
      + 'and one of each of its own that has none', () => {
      const plated = hummingbirds.find(bird => showsPlate(PLATES, bird.id))
      const cards = [withPlate, plated, BARE_BIRD, BARE_HUMMINGBIRD]

      expect(cards.map(card => String(card.CardType))).toEqual(['Bird', 'Hummingbird', 'Bird', 'Hummingbird'])
      expect(cards.map(card => showsPlate(PLATES, card.id))).toEqual([true, true, false, false])
      expect([withPlate, BARE_BIRD].map(bird => bird['Beak direction'] as string)).toEqual(['R', 'L'])
      // The two the spec makes are no cards of the data, of any kind, and Robbie has drawn neither.
      const taken = [...initialState.birdCards, ...initialState.bonusCards].map(card => card.id)
      for (const made of [BARE_BIRD, BARE_HUMMINGBIRD]) {
        expect(taken).not.toContain(made.id)
        expect(hasRobbieDrawing(made.id)).toBe(false)
      }
      expect(BARE_BIRD.id).not.toBe(BARE_HUMMINGBIRD.id)
    })

    it('draws no mark on a card that is not told to, whatever the card is painted with', () => {
      for (const display of DISPLAYS)
        for (const bird of [withPlate, withoutPlate])
          expect(marks(draw(BirdCardComponent, bird, display).nativeElement)).withContext(`${bird['Common name']}, ${display}`).toEqual([])
    })

    it('draws no mark by itself while the store holds a beak filter: a card reads nothing of the search', () => {
      const filtered = searched(query => query.beak = { left: true, right: false })
      const sentence = searched(query => query.main = 'birds facing left')

      for (const state of [filtered, sentence])
        for (const display of [PLATES, SILHOUETTES]) {
          const searching = { query: state.query, understood: state.understood }
          expect(marks(draw(BirdCardComponent, withPlate, display, undefined, searching).nativeElement)).toEqual([])
        }
    })

    it('draws one mark when it is told to, with a plate and with a silhouette alike: the last thing of the left column', () => {
      for (const display of DISPLAYS) {
        for (const bird of [withPlate, withoutPlate]) {
          const el: HTMLElement = draw(BirdCardComponent, bird, display, true).nativeElement
          const [mark, ...more] = marks(el)

          expect(more).withContext(`${bird['Common name']}, ${display}`).toEqual([])
          expect(icons(el)).toEqual(ICONS[bird['Beak direction']])
          // One kind of mark: no second class says whether the card shows a plate.
          expect(Array.from(mark.classList)).toEqual(['beak'])
          expect(el.querySelector('.left-column').lastElementChild).toBe(mark)
          expect(mark.previousElementSibling.classList).toContain('eggs')
        }
      }
    })

    it('follows what it is told without being made anew, and follows the chosen display with its mark as it is', () => {
      const fixture = draw(BirdCardComponent, withPlate, PLATES, false)
      const el: HTMLElement = fixture.nativeElement
      expect(marks(el)).toEqual([])

      fixture.componentRef.setInput('showBeakDirection', true)
      fixture.detectChanges()
      expect(icons(el)).toEqual([RIGHT])

      store.setState({ app: { ...initialState, assetPack: SILHOUETTES } })
      fixture.detectChanges()
      expect(icons(el)).toEqual([RIGHT])

      fixture.componentRef.setInput('showBeakDirection', false)
      fixture.detectChanges()
      expect(marks(el)).toEqual([])
    })

    it('shows every bird\'s printed direction: left, right, both, and both under a stroke for a bird that faces neither way', () => {
      for (const display of [PLATES, SILHOUETTES]) {
        const fixture = draw(BirdCardComponent, birds[0], display, true)
        const el: HTMLElement = fixture.nativeElement
        const drawnWrongly = birds.filter(bird => {
          fixture.componentRef.setInput('card', bird)
          fixture.detectChanges()
          return marks(el).length !== 1 || JSON.stringify(icons(el)) !== JSON.stringify(ICONS[bird['Beak direction']])
            || marks(el)[0].classList.contains('neither') !== (bird['Beak direction'] === 'N')
        })

        expect(drawnWrongly.map(bird => `${bird['Common name']} (${bird['Beak direction']})`)).withContext(display).toEqual([])
      }
      // Every line of the table was tried on a card: the data has a bird of each mark.
      expect([...new Set(birds.map(bird => bird['Beak direction'] as string))].sort()).toEqual(Object.keys(ICONS))
    })

    it('never shows the direction of the Fan Art Pack\'s card', () => {
      const other = birds.filter(bird => bird['Fan art beak direction'] && bird['Fan art beak direction'] !== bird['Beak direction'])
      expect(other.length).toBeGreaterThan(0)
      const fixture = draw(BirdCardComponent, other[0], PLATES, true)
      for (const bird of other) {
        fixture.componentRef.setInput('card', bird)
        fixture.detectChanges()
        expect(icons(fixture.nativeElement)).withContext(bird['Common name']).toEqual(ICONS[bird['Beak direction']])
      }
    })

    it('says of a card with five or six eggs that its mark may stand beside the eggs, and of no other', () => {
      const fixture = draw(BirdCardComponent, birds[0], SILHOUETTES, true)
      const wrong = birds.filter(bird => {
        fixture.componentRef.setInput('card', bird)
        fixture.detectChanges()
        return marks(fixture.nativeElement)[0].classList.contains('beside') !== (bird['Egg limit'] >= 5)
      })

      expect(wrong.map(bird => `${bird['Common name']} (${bird['Egg limit']} eggs)`)).toEqual([])
      // The data has a card of every count of eggs from none to six.
      expect([...new Set(birds.map(bird => bird['Egg limit']))].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
    })

    it('is named by its title, in words the sheets have, and is no control: the keyboard does not stop on it', () => {
      const mark = marks(draw(BirdCardComponent, withoutPlate, SILHOUETTES, true).nativeElement)[0]

      expect(mark.getAttribute('title')).toBe('Beak direction')
      expect(mark.tagName).toBe('SPAN')
      expect(mark.hasAttribute('tabindex')).toBe(false)
      expect(mark.hasAttribute('role')).toBe(false)
      expect(mark.querySelector('a, button, [tabindex]')).toBeNull()
    })

    it('says the title in the visitor\'s language where the language has it', () => {
      const translatedContent = { 'Beak direction': { Translated: 'Schnabelrichtung' } }
      const mark = marks(draw(BirdCardComponent, withoutPlate, SILHOUETTES, true, { translatedContent }).nativeElement)[0]

      expect(mark.getAttribute('title')).toBe('Schnabelrichtung')
    })

    describe('of a hummingbird', () => {
      // The first hummingbird of the data that has a plate, and the spec's own, which has none.
      const plated = hummingbirds.find(bird => showsPlate(PLATES, bird.id))
      const bare = BARE_HUMMINGBIRD

      it('is not drawn on a card that is not told to, with a plate or a silhouette', () => {
        for (const display of [PLATES, SILHOUETTES])
          for (const bird of [plated, bare])
            expect(marks(draw(HummingbirdCardComponent, bird, display).nativeElement))
              .withContext(`${bird['Common name']}, ${display}`).toEqual([])
      })

      it('is drawn once on a card that is told to, with a plate and with a silhouette, and shows every hummingbird\'s direction', () => {
        for (const display of [PLATES, SILHOUETTES]) {
          const fixture = draw(HummingbirdCardComponent, hummingbirds[0], display, true)
          const el: HTMLElement = fixture.nativeElement
          const drawnWrongly = [...hummingbirds, bare].filter(bird => {
            fixture.componentRef.setInput('card', bird)
            fixture.detectChanges()
            return marks(el).length !== 1 || JSON.stringify(icons(el)) !== JSON.stringify(ICONS[bird['Beak direction']])
          })

          expect(drawnWrongly.map(bird => `${bird['Common name']} (${bird['Beak direction']})`)).withContext(display).toEqual([])
          expect(marks(el)[0].getAttribute('title')).toBe('Beak direction')
        }
        // The pack has a hummingbird with a plate, and the spec's own has none, so both kinds of card were drawn.
        expect(plated).toBeDefined()
        expect(showsPlate(PLATES, bare.id)).toBe(false)
      })
    })
  })

  // The list reads the fact once and hands it to its cards; a card of the list asks nothing itself.
  describe('in the list', () => {
    let fixture: ComponentFixture<DisplayComponent>
    let store: MockStore<{ app: AppState }>
    // A page of the list with every kind of card in it: birds with a plate and without, a hummingbird, a bonus card.
    const some = (cards: AppState['displayedCards']) => [
      ...cards.filter(isBirdCard).slice(0, 6), ...cards.filter(isHummingbirdCard).slice(0, 2), ...cards.filter(isBonusCard).slice(0, 1),
    ]
    let shown: AppState['displayedCards']
    const show = (state: AppState, assetPack = PLATES): HTMLElement => {
      // The reducer shows the first cards of what it found; the kinds are mixed in from all it found.
      shown = some([...state.displayedCards, ...state.displayedCardsHidden])
      store.setState({ app: { ...state, assetPack, displayedCards: shown } })
      fixture.detectChanges()
      return fixture.nativeElement
    }
    const cards = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('app-bird-card, app-hummingbird-card'))
    const perCard = (el: HTMLElement) => cards(el).map(card => marks(card).length)

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [RouterTestingModule],
        declarations: [DisplayComponent, BirdCardComponent, HummingbirdCardComponent, ...WORDS, IconizePipe, TranslatePipe],
        providers: [
          TranslatePipe,
          provideMockStore({ initialState: { app: initialState } }),
          { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      })
      store = TestBed.inject(MockStore)
      store.overrideSelector(selectCard, undefined)
      fixture = TestBed.createComponent(DisplayComponent)
    })

    it('draws no mark on any card while no beak filter is on, with the plates and with the silhouettes', () => {
      for (const display of [PLATES, SILHOUETTES]) {
        const el = show(searched(), display)

        expect(cards(el).length).withContext(display).toBe(8)
        expect(marks(el)).withContext(display).toEqual([])
      }
      // Another filter and a search text are no beak filter.
      expect(marks(show(searched(query => { query.main = 'heron'; query.nest = { ...query.nest, wild: false } })))).toEqual([])
    })

    it('draws one mark on every bird and hummingbird card while a beak filter is on, and none on a bonus card', () => {
      const WAYS: [string, (query: SearchQuery) => void][] = [
        ['the left beak alone', query => query.beak = { left: true, right: false }],
        ['the right beak alone', query => query.beak = { left: false, right: true }],
        ['neither beak', query => query.beak = { left: false, right: false }],
        ['a sentence', query => query.main = 'birds facing left'],
      ]
      for (const [way, change] of WAYS) {
        for (const display of [PLATES, SILHOUETTES]) {
          const state = searched(change)
          const el = show(state, display)
          const drawn = cards(el)

          expect(drawn.length).withContext(way).toBeGreaterThan(0)
          expect(perCard(el)).withContext(`${way}, ${display}`).toEqual(drawn.map(() => 1))
          expect(el.querySelectorAll('app-bonus-card .beak').length).toBe(0)
        }
      }
    })

    it('takes the marks away when the filter is cleared and draws them again when it is on again, on the cards that are there', () => {
      const on = searched(query => query.beak = { left: true, right: false })
      const el = show(on)
      const before = cards(el)
      expect(perCard(el)).toEqual(before.map(() => 1))

      // The same cards, the fact taken back: nothing is made anew for it.
      store.setState({ app: { ...on, query: defaultQuery(), displayedCards: shown } })
      fixture.detectChanges()
      expect(cards(el)).toEqual(before)
      expect(marks(el)).toEqual([])

      store.setState({ app: { ...on, displayedCards: shown } })
      fixture.detectChanges()
      expect(cards(el)).toEqual(before)
      expect(perCard(el)).toEqual(before.map(() => 1))
    })
  })
})
