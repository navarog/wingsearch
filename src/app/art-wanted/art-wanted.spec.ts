import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { Router } from '@angular/router'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, of } from 'rxjs'
import { AnalyticsService } from '../analytics.service'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { BirdCardComponent } from '../bird-card/bird-card.component'
import { CardPageData } from '../bird-card/card-page-dialog'
import { CountSearch } from '../count-search'
import { CountDirective } from '../count.directive'
import { CountService } from '../count.service'
import { PART_SHEET_LOADER } from '../bird-side/bird-side.service'
import { BirdSightingsService } from '../bird-sightings/bird-sightings.service'
import { DisplayComponent } from '../display/display.component'
import { fakeCommunityArt } from '../fan-art/community-art.fake'
import { CommunityArtService } from '../fan-art/community-art.service'
import { CommunityArt, submitArtUrl } from '../fan-art/fan-art'
import { HummingbirdCardComponent } from '../hummingbird-card/hummingbird-card.component'
import { IconizePipe } from '../iconize.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { SafePipe } from '../safe.pipe'
import { initialState } from '../store/app.reducer'
import { BirdCard, BonusCard } from '../store/app.interfaces'
import { PLATES, ROBBIE, SILHOUETTES, hasPlate } from '../store/asset-packs'
import { selectCard } from '../store/router'
import { TranslatePipe } from '../translate.pipe'
import { WayBackService } from '../way-back.service'
import { WORDS } from '../words.directive'
import { SIGN_WORDS, artWanted, showsArtSign, tryArtWantedList } from './art-wanted'
import { ArtWantedComponent } from './art-wanted.component'
import { birds as NAMES, ids as IDS } from './art-wanted.json'

// The sign that asks for hand-made art, on the silhouette of a bird for which no free painted
// plate was found. Here: which cards carry it and with which display, what the sign is (a link of
// its own to the form, with the bird filled in), what it says in which language, where the list
// and a bird's page draw it, and that a card drawn alone, as the daily puzzle draws one, has none.

const birds = initialState.birdCards as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)
const listed = new Set(IDS)

// Five cards. Two of the list: a bird whose name has an apostrophe, and a hummingbird. A bird that
// has a plate and one that has none, neither on the list. And a second bird of the list, for a
// change of card. The specs that need a card of the list with a plate say so with `tryArtWantedList`.
const BOOBY = byName('Abbott\'s Booby')
const WOODSTAR = byName('Short-Tailed Woodstar')
const WOODPECKER = byName('Acorn Woodpecker')
const PLOVER = byName('American Golden-Plover')
const GREBE = byName('Clark\'s Grebe')
const BONUS = (initialState.bonusCards as BonusCard[])[0]

const state = (more: object = {}) => ({ app: {
  bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en', assetPack: PLATES, displayedCards: [],
  // The list counts the cards it shows and the cards still to come.
  displayedCardsHidden: [], ...more,
} })
const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
const FORM = 'https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'

afterEach(() => tryArtWantedList())

describe('the cards the sign is tried on', () => {
  it('are what the spec takes them for', () => {
    expect([BOOBY, WOODSTAR, WOODPECKER, PLOVER, GREBE].map(card => card.id)).toEqual([263, 2005, 2, 602, 74])
    expect([BOOBY, WOODSTAR, WOODPECKER, PLOVER, GREBE].map(card => String(card.CardType)))
      .toEqual(['Bird', 'Hummingbird', 'Bird', 'Bird', 'Bird'])
    expect([BOOBY, WOODSTAR, WOODPECKER, PLOVER, GREBE].map(card => listed.has(card.id))).toEqual([true, true, false, false, true])
    expect([BOOBY, WOODSTAR, WOODPECKER, PLOVER, GREBE].map(card => hasPlate(card.id))).toEqual([false, false, true, false, false])
  })
})

describe('which cards carry the sign', () => {
  it('a card of the list that has no plate carries it, with the plates as the display', () => {
    expect(artWanted(BOOBY.id)).toBe(true)
    expect(artWanted(WOODSTAR.id)).toBe(true)
    expect(showsArtSign(PLATES, BOOBY.id)).toBe(true)
    expect(showsArtSign(PLATES, WOODSTAR.id)).toBe(true)
  })

  it('a card of the list that has a plate carries none', () => {
    tryArtWantedList([WOODPECKER.id, BOOBY.id])

    expect(artWanted(WOODPECKER.id)).toBe(false)
    expect(showsArtSign(PLATES, WOODPECKER.id)).toBe(false)
    // The other card of that list is as it was.
    expect(showsArtSign(PLATES, BOOBY.id)).toBe(true)
  })

  it('a card without a plate that is not on the list carries none', () => {
    expect(artWanted(PLOVER.id)).toBe(false)
    expect(showsArtSign(PLATES, PLOVER.id)).toBe(false)
    // Nor does a card with a plate, or an id that is no bird's.
    expect(showsArtSign(PLATES, WOODPECKER.id)).toBe(false)
    expect(showsArtSign(PLATES, BONUS.id)).toBe(false)
    expect(showsArtSign(PLATES, 999999)).toBe(false)
  })

  it('no card carries it with the silhouettes, with Robbie\'s birds or with any other display', () => {
    for (const display of [SILHOUETTES, ROBBIE, 'diffusion', '', undefined]) {
      expect(showsArtSign(display, BOOBY.id)).withContext(String(display)).toBe(false)
      expect(showsArtSign(display, WOODSTAR.id)).withContext(String(display)).toBe(false)
    }
  })

  it('goes by the list the repository has, and by another list only for as long as a spec tries one', () => {
    const carrying = () => birds.filter(card => artWanted(card.id)).map(card => card.id).sort((a, b) => a - b)
    const ofTheFile = IDS.filter(id => !hasPlate(id)).sort((a, b) => a - b)

    expect(carrying()).toEqual(ofTheFile)
    expect(ofTheFile.length).toBeGreaterThan(0)

    tryArtWantedList([PLOVER.id])
    expect(carrying()).toEqual([PLOVER.id])

    tryArtWantedList()
    expect(carrying()).toEqual(ofTheFile)
  })

  it('every card of the list is a bird\'s or a hummingbird\'s under the name the list gives it', () => {
    for (const id of IDS)
      expect(birds.find(card => card.id === id)?.['Common name']).withContext(String(id)).toBe((NAMES as Record<string, string>)[id])
  })
})

// The words of a made-up German: the sign's and the words of the link's name, or only the second.
const GERMAN = {
  [SIGN_WORDS]: { Translated: 'Zeichnest du diesen Vogel für Wingsearch?' },
  'opens GitHub in a new tab': { Translated: 'öffnet GitHub in einem neuen Tab' },
}
const GERMAN_WITHOUT_THE_SIGN = { 'opens GitHub in a new tab': { Translated: 'öffnet GitHub in einem neuen Tab' } }

describe('ArtWantedComponent', () => {
  let fixture: ComponentFixture<ArtWantedComponent>
  let store: MockStore

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ArtWantedComponent, TranslatePipe, ...WORDS],
      providers: [provideMockStore({ initialState: state() }), TranslatePipe],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  afterEach(() => fixture?.destroy())

  const show = (card: BirdCard, sent = false): HTMLElement => {
    fixture = TestBed.createComponent(ArtWantedComponent)
    fixture.componentRef.setInput('card', card)
    fixture.componentRef.setInput('sent', sent)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const display = (assetPack: string) => {
    store.setState(state({ assetPack }))
    fixture.detectChanges()
  }

  it('is one link to the form a picture is sent with, with the bird\'s name and the card\'s id filled in', () => {
    const el = show(BOOBY)
    const links = el.querySelectorAll('a')

    expect(links.length).toBe(1)
    expect(text(links[0])).toBe('Draw this bird for Wingsearch?')
    expect(links[0].getAttribute('href')).toBe(`${FORM}&title=Bird%20art%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263`)
    expect(links[0].getAttribute('href')).toBe(submitArtUrl('Abbott\'s Booby', 263))
    const address = new URL(links[0].href)
    expect(address.searchParams.get('bird')).toBe('Abbott\'s Booby')
    expect(address.searchParams.get('card')).toBe('263')
    expect([...address.searchParams.keys()]).toEqual(['template', 'title', 'bird', 'card'])
    // It leaves the site: a tab of its own, and nothing told to the other site about this page.
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel').split(' ')).toEqual(['noopener', 'noreferrer'])
  })

  it('is named, for a screen reader, by its words, the bird and what the link does', () => {
    const link = show(BOOBY).querySelector('a')

    expect(link.getAttribute('aria-label')).toBe('Draw this bird for Wingsearch? Abbott\'s Booby (opens GitHub in a new tab)')
    // The name begins with the words a sighted visitor reads on the sign.
    expect(link.getAttribute('aria-label').startsWith(text(link))).toBe(true)
  })

  it('is words and nothing else: no picture, no control inside it, nothing that is counted', () => {
    const el = show(BOOBY)

    expect(el.querySelector('img, picture, svg, mat-icon, button, input')).toBeNull()
    expect(Array.from(el.querySelectorAll('*')).map(part => part.localName)).toEqual(['a', 'span'])
    expect(el.querySelector('[appAnalyticsEvent], [appanalyticsevent], [appCount], [appcount]')).toBeNull()
    // On the English site nothing says a language.
    expect(el.querySelector('[lang], [dir]')).toBeNull()
  })

  it('stands on a hummingbird card of the list as on a bird\'s', () => {
    const link = show(WOODSTAR).querySelector('a')

    expect(link.getAttribute('href')).toBe(submitArtUrl('Short-Tailed Woodstar', 2005))
    expect(link.getAttribute('aria-label')).toBe('Draw this bird for Wingsearch? Short-Tailed Woodstar (opens GitHub in a new tab)')
  })

  // A hummingbird card's name box reaches further down than a bird card's, and the stylesheet
  // begins the sign lower on it: the sign's element says which kind its card is.
  it('says on its element when its card is a hummingbird\'s, and not when it is a bird\'s', () => {
    expect(show(WOODSTAR).classList.contains('hummingbird')).toBe(true)
    expect(show(BOOBY).classList.contains('hummingbird')).toBe(false)
  })

  it('draws nothing for a card of the list that has a plate', () => {
    tryArtWantedList([WOODPECKER.id])

    expect(show(WOODPECKER).querySelector('a')).toBeNull()
    expect(text(fixture.nativeElement)).toBe('')
  })

  it('draws nothing for a card that is not on the list, with a plate or without', () => {
    expect(show(PLOVER).querySelector('a')).toBeNull()
    expect(show(WOODPECKER).querySelector('a')).toBeNull()
  })

  it('draws nothing with the silhouettes or Robbie\'s birds chosen, and comes and goes with the display', () => {
    const el = show(BOOBY)
    expect(el.querySelector('a')).not.toBeNull()

    for (const chosen of [SILHOUETTES, ROBBIE, 'diffusion']) {
      display(chosen)
      expect(el.querySelector('a')).withContext(chosen).toBeNull()
      expect(text(el)).withContext(chosen).toBe('')
    }

    display(PLATES)
    expect(el.querySelector('a').getAttribute('href')).toBe(submitArtUrl('Abbott\'s Booby', 263))
  })

  it('draws nothing where the page knows of a picture that a player sent of the bird', () => {
    expect(show(BOOBY, true).querySelector('a')).toBeNull()
    expect(show(BOOBY, false).querySelector('a')).not.toBeNull()
  })

  it('names the card in the address by its English name and its id, whatever the name is on the visitor\'s cards', () => {
    const german: BirdCard = { ...BOOBY, 'Common name': 'Graufußtölpel' }
    const link = show(german).querySelector('a')

    expect(link.getAttribute('href')).toBe(submitArtUrl('Abbott\'s Booby', 263))
    // The link's name has the bird as the visitor's cards print it.
    expect(link.getAttribute('aria-label')).toBe('Draw this bird for Wingsearch? Graufußtölpel (opens GitHub in a new tab)')
  })

  it('follows the card it is handed', () => {
    const el = show(BOOBY)

    fixture.componentRef.setInput('card', GREBE)
    fixture.detectChanges()

    expect(el.querySelector('a').getAttribute('href')).toBe(submitArtUrl('Clark\'s Grebe', 74))
    expect(el.querySelector('a').getAttribute('aria-label'))
      .toBe('Draw this bird for Wingsearch? Clark\'s Grebe (opens GitHub in a new tab)')
  })

  it('says its words in the visitor\'s language once the language has them, also when the file arrives after the sign was drawn', () => {
    const el = show(BOOBY)
    const before = el.querySelector('a').getAttribute('href')

    store.setState(state({ translatedContent: GERMAN, language: 'de' }))
    fixture.detectChanges()

    expect(text(el.querySelector('a'))).toBe('Zeichnest du diesen Vogel für Wingsearch?')
    expect(el.querySelector('a').getAttribute('aria-label'))
      .toBe('Zeichnest du diesen Vogel für Wingsearch? Abbott\'s Booby (öffnet GitHub in einem neuen Tab)')
    expect(el.querySelector('[lang], [dir]')).toBeNull()
    // The address is the card's, not the language's.
    expect(el.querySelector('a').getAttribute('href')).toBe(before)
  })

  it('says that its words are English in a language that has no words for it', () => {
    const el = show(BOOBY)

    store.setState(state({ translatedContent: GERMAN_WITHOUT_THE_SIGN, language: 'de' }))
    fixture.detectChanges()

    const words = el.querySelector('.words')
    expect(text(words)).toBe('Draw this bird for Wingsearch?')
    expect(words.getAttribute('lang')).toBe('en')
    expect(words.getAttribute('dir')).toBe('ltr')
    // The mark is on the words and not on the link: the link's name holds the language's own words too.
    expect(el.querySelector('a').getAttribute('lang')).toBeNull()
    expect(el.querySelector('a').getAttribute('aria-label'))
      .toBe('Draw this bird for Wingsearch? Abbott\'s Booby (öffnet GitHub in einem neuen Tab)')

    // Back in English nothing says a language.
    store.setState(state())
    fixture.detectChanges()
    expect(el.querySelector('[lang], [dir]')).toBeNull()
  })
})

// The list's own template, with the sign drawn for real. The cards themselves and the Material
// parts are left unrendered: a card's control is the `mat-card` of its tile.
describe('the list', () => {
  let fixture: ComponentFixture<DisplayComponent>
  let store: MockStore

  beforeEach(() => {
    TestBed.configureTestingModule({
      // The directive that tells the count without cookies of a press is at work, as on the site:
      // a card's control carries it, and the sign beside the control does not.
      imports: [RouterTestingModule, CountDirective],
      declarations: [DisplayComponent, ArtWantedComponent, TranslatePipe, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: state() }),
        { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['sendEvent']) },
        { provide: CountService, useValue: jasmine.createSpyObj('CountService', ['used']) },
        { provide: CountSearch, useValue: jasmine.createSpyObj('CountSearch', ['typed']) },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    store.overrideSelector(selectCard, undefined)
  })

  afterEach(() => fixture?.destroy())

  const CARDS = [BOOBY, WOODPECKER, PLOVER, WOODSTAR, BONUS]
  const draw = (more: object = {}): HTMLElement[] => {
    store.setState(state({ displayedCards: CARDS, ...more }))
    fixture = TestBed.createComponent(DisplayComponent)
    fixture.detectChanges()
    return Array.from(fixture.nativeElement.querySelectorAll('.card-tile'))
  }
  const parts = (tile: Element) => Array.from(tile.children).map(part => part.localName)

  it('puts the sign into the tile of a card that carries it, after the card\'s control and not inside it', () => {
    const [booby, woodpecker, plover, woodstar, bonus] = draw()

    expect(parts(booby)).toEqual(['mat-card', 'app-art-wanted'])
    expect(parts(woodstar)).toEqual(['mat-card', 'app-art-wanted'])
    // A bird with a plate, a bird without one that is not on the list, and a bonus card.
    expect(parts(woodpecker)).toEqual(['mat-card'])
    expect(parts(plover)).toEqual(['mat-card'])
    expect(parts(bonus)).toEqual(['mat-card'])

    expect(booby.querySelector('app-art-wanted a').getAttribute('href')).toBe(submitArtUrl('Abbott\'s Booby', 263))
    expect(woodstar.querySelector('app-art-wanted a').getAttribute('href')).toBe(submitArtUrl('Short-Tailed Woodstar', 2005))
    // The card is the first thing in its place, which is the first thing in the control.
    expect(booby.querySelector('mat-card').children[0].className).toBe('card-face')
    expect(woodstar.querySelector('mat-card').children[0].className).toBe('card-face')
    expect(booby.querySelector('mat-card .card-face').children[0].localName).toBe('app-bird-card')
    expect(woodstar.querySelector('mat-card .card-face').children[0].localName).toBe('app-hummingbird-card')
  })

  it('makes a positioned box of the tile of a card that hand-made art is asked for, and of no other tile', () => {
    const [booby, woodpecker, plover, woodstar, bonus] = draw()
    const positions = (tiles: Element[]) => tiles.map(tile => getComputedStyle(tile).position)

    // The sign is laid out in its card's tile, so that tile is a positioned box.
    expect(positions([booby, woodstar])).toEqual(['relative', 'relative'])
    // A browser paints a positioned box in a later pass: every other tile is laid out and painted as it was.
    expect(positions([woodpecker, plover, bonus])).toEqual(['static', 'static', 'static'])
    expect(getComputedStyle(booby.querySelector('app-art-wanted')).position).toBe('absolute')
  })

  it('has no link inside a card\'s control', () => {
    const tiles = draw()

    expect(fixture.nativeElement.querySelectorAll('a').length).toBe(2)
    for (const tile of tiles) expect(tile.querySelector('mat-card a, mat-card app-art-wanted')).toBeNull()
    // The control is the card's, as it was: it opens the card's page and is named after the card.
    expect(tiles[0].querySelector('mat-card').getAttribute('aria-label')).toBe('Abbott\'s Booby')
    expect(tiles[0].querySelector('mat-card').hasAttribute('appPressToOpen')).toBe(true)
  })

  it('draws no sign on a card of the list that has a plate', () => {
    tryArtWantedList([WOODPECKER.id, BOOBY.id])
    const [booby, woodpecker, , woodstar] = draw()

    expect(woodpecker.querySelector('app-art-wanted, a')).toBeNull()
    expect(booby.querySelector('app-art-wanted a')).not.toBeNull()
    // The hummingbird is not on the list this spec tries.
    expect(woodstar.querySelector('app-art-wanted, a')).toBeNull()
  })

  for (const [chosen, name] of [[SILHOUETTES, 'the silhouettes'], [ROBBIE, 'Robbie\'s birds']]) {
    it(`draws no sign with ${name} chosen, and draws it when the plates are chosen again`, () => {
      const tiles = draw({ assetPack: chosen })
      expect(fixture.nativeElement.querySelector('a')).toBeNull()
      // A tile says its card's name, under the card, and no word of a sign.
      expect(tiles.map(tile => text(tile)))
        .toEqual(['Abbott\'s Booby', 'Acorn Woodpecker', 'American Golden-Plover', 'Short-Tailed Woodstar', 'Anatomist'])

      store.setState(state({ displayedCards: CARDS, assetPack: PLATES }))
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelectorAll('a.art-wanted').length).toBe(2)
    })
  }

  it('tells Analytics nothing of the sign', () => {
    const [booby] = draw()
    const told = TestBed.inject(AnalyticsService).sendEvent as jasmine.Spy
    const link = booby.querySelector<HTMLAnchorElement>('app-art-wanted a')
    // The press is the link's own: it is kept from leaving the specs' page, and nothing else hears it.
    link.addEventListener('click', event => event.preventDefault())

    link.click()

    expect(told).not.toHaveBeenCalled()
    expect(booby.querySelector('app-art-wanted [appAnalyticsEvent], app-art-wanted[appAnalyticsEvent]')).toBeNull()
  })

  it('tells the count without cookies nothing of the sign, beside a card whose own press is counted', () => {
    const [booby] = draw()
    const used = TestBed.inject(CountService).used as jasmine.Spy
    // The card's control leads to the card's address: the spec's router is not asked to go there.
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)
    const link = booby.querySelector<HTMLAnchorElement>('app-art-wanted a')
    link.addEventListener('click', event => event.preventDefault())

    link.click()

    expect(used).not.toHaveBeenCalled()
    expect(booby.querySelector('app-art-wanted [appCount], app-art-wanted[appCount]')).toBeNull()
    // The control beside the sign is heard, so the count is listening in this tile: the sign's
    // press is not the card's.
    booby.querySelector<HTMLElement>('mat-card').click()
    expect(used.calls.allArgs()).toEqual([['card-opened-bird']])
  })
})

// A bird's page, with the sign drawn for real: it lies over the page's card, after it in the
// card's place. Everything else of the page is left unrendered.
describe('a bird\'s page', () => {
  let fixture: ComponentFixture<BirdCardDetailComponent>
  const data: CardPageData = { card: null }
  // The players' file: it has answered and holds no picture, unless a spec says otherwise.
  let players: Observable<CommunityArt | null>
  const picture = (card: BirdCard) => ({ pictures: { [card.id]: {
    bird: card['Common name'], scientific: card['Scientific name'], name: 'A Player', licence: 'CC-BY-4.0',
    date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64),
  } } })

  const configure = (assetPack = PLATES) => {
    TestBed.configureTestingModule({
      declarations: [BirdCardDetailComponent, ArtWantedComponent, IconizePipe, RulingSourcePipe, SafePipe, TranslatePipe, ...WORDS],
      providers: [
        provideMockStore({ initialState: state({ assetPack }) }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: WayBackService, useValue: { leave: () => undefined } },
        TranslatePipe,
        { provide: CommunityArtService, useFactory: () => fakeCommunityArt(players) },
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        { provide: BirdSightingsService, useValue: { seenOf: () => of(null) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
  }

  beforeEach(() => players = of({ pictures: {} }))
  afterEach(() => fixture?.destroy())

  const open = (card: BirdCard): HTMLElement => {
    data.card = card
    fixture = TestBed.createComponent(BirdCardDetailComponent)
    fixture.detectChanges()
    return fixture.nativeElement.querySelector('.card-content')
  }
  const parts = (place: Element) => Array.from(place.children).map(part => part.localName)

  it('has the sign on its card, after the card in the card\'s place', () => {
    configure()
    const place = open(BOOBY)

    // The card is the first thing in its place: the pictures of the link previews are copied from there.
    expect(parts(place)).toEqual(['app-bird-card', 'app-art-wanted'])
    const links = place.querySelectorAll('a')
    expect(links.length).toBe(1)
    expect(links[0].getAttribute('href')).toBe(submitArtUrl('Abbott\'s Booby', 263))
    expect(links[0].getAttribute('aria-label')).toBe('Draw this bird for Wingsearch? Abbott\'s Booby (opens GitHub in a new tab)')
    expect(place.querySelector('app-bird-card a')).toBeNull()
  })

  it('makes a positioned box of the card\'s place on the page of a card that hand-made art is asked for, and on no other page', () => {
    configure()

    expect(getComputedStyle(open(BOOBY)).position).toBe('relative')
    expect(getComputedStyle(open(WOODSTAR)).position).toBe('relative')
    // A positioned box is painted in a later pass than what follows it, so the card's shadow then
    // lies over the line under the card: the page of every other card is painted as it was.
    expect(getComputedStyle(open(WOODPECKER)).position).toBe('static')
    expect(getComputedStyle(open(PLOVER)).position).toBe('static')
  })

  it('has it on a hummingbird\'s card of the list too', () => {
    configure()
    const place = open(WOODSTAR)

    expect(parts(place)).toEqual(['app-hummingbird-card', 'app-art-wanted'])
    expect(place.querySelector('a').getAttribute('href')).toBe(submitArtUrl('Short-Tailed Woodstar', 2005))
  })

  it('has no sign for a bird with a plate, on the list or not, or for a bird without one that is not on the list', () => {
    configure()
    expect(parts(open(WOODPECKER))).toEqual(['app-bird-card'])
    expect(parts(open(PLOVER))).toEqual(['app-bird-card'])

    tryArtWantedList([WOODPECKER.id])
    expect(open(WOODPECKER).querySelector('app-art-wanted, a')).toBeNull()
  })

  for (const [chosen, name] of [[SILHOUETTES, 'the silhouettes'], [ROBBIE, 'Robbie\'s birds']]) {
    it(`has no sign with ${name} chosen`, () => {
      configure(chosen)
      const place = open(BOOBY)

      expect(place.querySelector('a')).toBeNull()
      expect(text(place)).toBe('')
    })
  }

  it('has no sign once the players\' file has a picture of the bird, and has it for every other bird of the list', () => {
    players = of(picture(BOOBY))
    configure()

    expect(open(BOOBY).querySelector('a')).toBeNull()
    expect(open(GREBE).querySelector('a').getAttribute('href')).toBe(submitArtUrl('Clark\'s Grebe', 74))
  })

  it('has the sign while the players\' file has not answered, and takes it away when the file comes with a picture of the bird', () => {
    const file = new Subject<CommunityArt | null>()
    players = file
    configure()
    const place = open(BOOBY)
    expect(place.querySelector('a')).not.toBeNull()

    file.next(picture(BOOBY))
    fixture.detectChanges()

    expect(place.querySelector('a')).toBeNull()
  })

  it('has the sign when the players\' file could not be fetched', () => {
    players = of(null)
    configure()

    expect(open(BOOBY).querySelector('a')).not.toBeNull()
  })

  it('follows the page to its next card', () => {
    configure()
    const place = open(BOOBY)

    fixture.componentInstance.showCard(GREBE)
    fixture.detectChanges()
    expect(place.querySelector('a').getAttribute('href')).toBe(submitArtUrl('Clark\'s Grebe', 74))

    fixture.componentInstance.showCard(WOODPECKER)
    fixture.detectChanges()
    expect(place.querySelector('app-art-wanted, a')).toBeNull()
  })
})

// A card drawn by itself, which is how the daily puzzle's reveal draws the day's bird, how a row
// of the puzzle and a bonus card's row of birds draw theirs, and what a link's preview picture is
// copied from: the sign is no part of a card, so none of them has one.
describe('a card that is drawn by itself', () => {
  for (const [kind, component, bird] of [
    ['bird', BirdCardComponent, BOOBY], ['hummingbird', HummingbirdCardComponent, WOODSTAR],
  ] as const) {
    it(`of a ${kind} of the list has no sign and no link, with the plates as the display`, () => {
      TestBed.configureTestingModule({
        declarations: [component, ArtWantedComponent, ...WORDS, IconizePipe, TranslatePipe],
        providers: [provideMockStore({ initialState: { app: { ...initialState, assetPack: PLATES } } }), TranslatePipe],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const fixture: ComponentFixture<unknown> = TestBed.createComponent<unknown>(component)
      fixture.componentRef.setInput('card', bird)
      fixture.detectChanges()

      expect(showsArtSign(PLATES, bird.id)).toBe(true)
      expect(fixture.nativeElement.textContent).toContain(bird['Common name'])
      expect(fixture.nativeElement.querySelector('app-art-wanted, a')).toBeNull()
      expect(fixture.nativeElement.textContent).not.toContain('Draw this bird')
      fixture.destroy()
    })
  }
})
