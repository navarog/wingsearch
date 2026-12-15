import { Component, NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { Router } from '@angular/router'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { EMPTY, Observable, Subject, of } from 'rxjs'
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
import { CommunityArt } from '../fan-art/fan-art'
import { HummingbirdCardComponent } from '../hummingbird-card/hummingbird-card.component'
import { IconizePipe } from '../iconize.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { SafePipe } from '../safe.pipe'
import { initialState } from '../store/app.reducer'
import { BirdCard, BonusCard, isBirdCard, isHummingbirdCard } from '../store/app.interfaces'
import { PLATES, ROBBIE, SILHOUETTES, hasPlate, hasRobbieDrawing } from '../store/asset-packs'
import { selectCard } from '../store/router'
import { TranslatePipe } from '../translate.pipe'
import { WayBackService } from '../way-back.service'
import { WORDS } from '../words.directive'
import { SIGN_WORDS, artWanted, noPaintedPicture, showsArtSign, tryArtWantedList } from './art-wanted'
import { ArtWantedComponent } from './art-wanted.component'
import { birds as NAMES, ids as IDS } from './art-wanted.json'
import { DrawAskComponent, DrawAskData } from './draw-ask.component'
import { PLACE_FRAGMENT } from './draw-ask-words'

// The sign that asks for hand-made art, under the card on the page of a bird for which no free
// painted plate was found. Here: which cards carry it and with which display, what the sign is (a
// link of its own that stays on the site: to the card's own address with the name of the place
// that says what is asked), what it says in which language, that the list draws none, where a
// bird's page draws it and when that page opens the place, and that a card drawn alone, as the
// daily puzzle draws one, has none. The place itself is draw-ask.spec.ts.

const birds = initialState.birdCards as BirdCard[]
/** A card of the spec's own: a whole row of the card data, under an id and a name that no card has. */
const made = (row: BirdCard, id: number, name: string): BirdCard => ({ ...row, id, 'Common name': name })

// Five cards. Four are the spec's own: a card of the data that has no plate today can get one
// tomorrow, and a card can come onto the repository's list or leave it. Each is a whole row of the
// card data under an id that no card has, so no pack has a picture of it. Three of them are on the
// list the specs try: a bird whose name has an apostrophe, a hummingbird, and a second bird, for a
// change of card. The fourth is a bird that is on no list. The fifth is of the data: the first bird
// that has a plate, which the list the specs try does not hold. The specs that need a card of the
// list with a plate say so with `tryArtWantedList`.
const ASKED = made(birds.find(isBirdCard), 900001, 'The Spec\'s Bird')
const HUMMINGBIRD = made(birds.find(isHummingbirdCard), 900002, 'The Spec\'s Hummingbird')
const PLATED = birds.find(card => isBirdCard(card) && hasPlate(card.id))
const UNLISTED = made(birds.find(isBirdCard), 900003, 'The Spec\'s Unlisted Bird')
const SECOND = made(birds.find(isBirdCard), 900004, 'The Spec\'s Second Bird')
const MADE = [ASKED, HUMMINGBIRD, UNLISTED, SECOND]
const BONUS = (initialState.bonusCards as BonusCard[])[0]
// The list the specs try, unless a spec tries another or asks for the repository's own.
const LIST = [ASKED.id, HUMMINGBIRD.id, SECOND.id]
const listed = new Set(LIST)
const tryTheSpecsList = () => tryArtWantedList(LIST)

const state = (more: object = {}) => ({ app: {
  bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en', assetPack: PLATES, displayedCards: [],
  // The list counts the cards it shows and the cards still to come.
  displayedCardsHidden: [], ...more,
} })
const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
/** Where the sign of a card leads: the card's own address, with the place's name after it. */
const placeOf = (card: BirdCard) => `/card/${card.id}#${PLACE_FRAGMENT}`

@Component({ standalone: false, template: '' })
class BlankComponent {}

afterEach(() => tryArtWantedList())

describe('the cards the sign is tried on', () => {
  beforeEach(tryTheSpecsList)

  it('are what the spec takes them for', () => {
    // The four the spec makes are no cards of the data, of any kind, and no two of them are one.
    const taken = [...birds, ...initialState.bonusCards].map(card => card.id)
    expect(MADE.map(card => taken.includes(card.id))).toEqual([false, false, false, false])
    expect(new Set(MADE.map(card => card.id)).size).toBe(MADE.length)
    expect([ASKED, HUMMINGBIRD, PLATED, UNLISTED, SECOND].map(card => String(card.CardType)))
      .toEqual(['Bird', 'Hummingbird', 'Bird', 'Bird', 'Bird'])
    expect([ASKED, HUMMINGBIRD, PLATED, UNLISTED, SECOND].map(card => listed.has(card.id))).toEqual([true, true, false, false, true])
    expect([ASKED, HUMMINGBIRD, PLATED, UNLISTED, SECOND].map(card => hasPlate(card.id))).toEqual([false, false, true, false, false])
    // Robbie has drawn none of the four, and the repository's own list holds none of them.
    expect(MADE.map(card => hasRobbieDrawing(card.id))).toEqual([false, false, false, false])
    expect(MADE.map(card => IDS.includes(card.id))).toEqual([false, false, false, false])
    // The two birds of the list have an apostrophe in their names.
    expect([ASKED, SECOND].map(card => card['Common name'].includes('\''))).toEqual([true, true])
  })
})

describe('which cards carry the sign', () => {
  beforeEach(tryTheSpecsList)

  it('a card of the list that has no plate carries it, with the plates as the display', () => {
    expect(artWanted(ASKED.id)).toBe(true)
    expect(artWanted(HUMMINGBIRD.id)).toBe(true)
    expect(showsArtSign(PLATES, ASKED.id)).toBe(true)
    expect(showsArtSign(PLATES, HUMMINGBIRD.id)).toBe(true)
  })

  it('a card of the list that has a plate carries none', () => {
    tryArtWantedList([PLATED.id, ASKED.id])

    expect(artWanted(PLATED.id)).toBe(false)
    expect(showsArtSign(PLATES, PLATED.id)).toBe(false)
    // The other card of that list is as it was.
    expect(showsArtSign(PLATES, ASKED.id)).toBe(true)
  })

  it('a card without a plate that is not on the list carries none', () => {
    expect(artWanted(UNLISTED.id)).toBe(false)
    expect(showsArtSign(PLATES, UNLISTED.id)).toBe(false)
    // Nor does a card with a plate, or an id that is no bird's.
    expect(showsArtSign(PLATES, PLATED.id)).toBe(false)
    expect(showsArtSign(PLATES, BONUS.id)).toBe(false)
    expect(showsArtSign(PLATES, 999999)).toBe(false)
  })

  it('no card carries it with the silhouettes, with Robbie\'s birds or with any other display', () => {
    for (const display of [SILHOUETTES, ROBBIE, 'diffusion', '', undefined]) {
      expect(showsArtSign(display, ASKED.id)).withContext(String(display)).toBe(false)
      expect(showsArtSign(display, HUMMINGBIRD.id)).withContext(String(display)).toBe(false)
    }
  })

  it('goes by the list the repository has, and by another list only for as long as a spec tries one', () => {
    // Every card of the data and the spec's own, none of which the repository's list holds.
    const carrying = () => [...birds, ...MADE].filter(card => artWanted(card.id)).map(card => card.id).sort((a, b) => a - b)
    const ofTheFile = IDS.filter(id => !hasPlate(id)).sort((a, b) => a - b)

    tryArtWantedList()
    expect(carrying()).toEqual(ofTheFile)
    expect(ofTheFile.length).toBeGreaterThan(0)

    tryArtWantedList([UNLISTED.id])
    expect(carrying()).toEqual([UNLISTED.id])

    tryArtWantedList()
    expect(carrying()).toEqual(ofTheFile)
  })

  it('the site has no painted picture of a card that hand-made art is asked for, and that is said of no other card', () => {
    expect(noPaintedPicture(ASKED.id)).toBe(true)
    expect(noPaintedPicture(HUMMINGBIRD.id)).toBe(true)
    // A bird with a plate, a bird without one that is not on the list, a bonus card and no card at all.
    for (const id of [PLATED.id, UNLISTED.id, BONUS.id, 999999])
      expect(noPaintedPicture(id)).withContext(String(id)).toBe(false)
    // Whatever the display is: it is a thing of the card, not of what the visitor chose.
    tryArtWantedList([PLATED.id])
    expect(noPaintedPicture(PLATED.id)).toBe(false)
    expect(noPaintedPicture(ASKED.id)).toBe(false)
  })

  it('every card of the list is a bird\'s or a hummingbird\'s under the name the list gives it', () => {
    for (const id of IDS)
      expect(birds.find(card => card.id === id)?.['Common name']).withContext(String(id)).toBe((NAMES as Record<string, string>)[id])
  })
})

// The words of a made-up German: the sign's.
const GERMAN = { [SIGN_WORDS]: { Translated: 'Diesen Vogel zeichnen?' } }

describe('ArtWantedComponent', () => {
  let fixture: ComponentFixture<ArtWantedComponent>
  let store: MockStore
  let used: jasmine.Spy

  beforeEach(() => {
    TestBed.configureTestingModule({
      // The directive that tells the count without cookies of a press is at work, as on the site.
      imports: [RouterTestingModule, CountDirective],
      declarations: [ArtWantedComponent, TranslatePipe, ...WORDS],
      providers: [
        provideMockStore({ initialState: state() }), TranslatePipe,
        { provide: CountService, useValue: jasmine.createSpyObj('CountService', ['used']) },
        { provide: CountSearch, useValue: jasmine.createSpyObj('CountSearch', ['typed']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    used = TestBed.inject(CountService).used as jasmine.Spy
    tryTheSpecsList()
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

  it('is one link that stays on the site: to the card\'s own address, with the name of the place that says what is asked', () => {
    const el = show(ASKED)
    const links = el.querySelectorAll('a')

    expect(links.length).toBe(1)
    expect(text(links[0])).toBe('Draw this bird?')
    expect(links[0].getAttribute('href')).toBe(`/card/${ASKED.id}#draw-this-bird`)
    expect(links[0].getAttribute('href')).toBe(placeOf(ASKED))
    // It does not leave the site: no tab of its own, and no address of another site anywhere in it.
    expect(links[0].hasAttribute('target')).toBe(false)
    expect(links[0].hasAttribute('rel')).toBe(false)
    expect(el.innerHTML).not.toContain('github')
    expect(new URL(links[0].href).origin).toBe(location.origin)
  })

  it('is named, for a screen reader, by its words and the bird, and says nothing of another site', () => {
    const link = show(ASKED).querySelector('a')

    expect(link.getAttribute('aria-label')).toBe(`Draw this bird? ${ASKED['Common name']}`)
    // The name begins with the words a sighted visitor reads on the sign.
    expect(link.getAttribute('aria-label').startsWith(text(link))).toBe(true)
    expect(link.getAttribute('aria-label')).not.toMatch(/GitHub|new tab/)
  })

  it('is words and nothing else: no picture and no control inside it', () => {
    const el = show(ASKED)

    expect(el.querySelector('img, picture, svg, mat-icon, button, input')).toBeNull()
    // The link, what is painted of it, and its words.
    expect(Array.from(el.querySelectorAll('*')).map(part => part.localName)).toEqual(['a', 'span', 'span'])
    expect(Array.from(el.querySelectorAll('span')).map(part => part.className)).toEqual(['painted', 'words'])
    // On the English site nothing says a language.
    expect(el.querySelector('[lang], [dir]')).toBeNull()
  })

  it('tells the count without cookies its own name when it is pressed, once, and nothing of the card', () => {
    const el = show(ASKED)
    // The sign leads to an address of the site: the spec's router is not asked to go there.
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)

    expect(used).not.toHaveBeenCalled()
    el.querySelector('a').click()

    expect(used.calls.allArgs()).toEqual([['art-wanted-sign']])
    expect(el.querySelector('a').getAttribute('appcount')).toBe('art-wanted-sign')
    expect(el.querySelectorAll('[appcount]').length).toBe(1)
  })

  it('stands for a hummingbird card of the list as for a bird\'s, and looks the same', () => {
    const el = show(HUMMINGBIRD)
    const link = el.querySelector('a')

    expect(link.getAttribute('href')).toBe(`/card/${HUMMINGBIRD.id}#draw-this-bird`)
    expect(link.getAttribute('aria-label')).toBe(`Draw this bird? ${HUMMINGBIRD['Common name']}`)
    // The sign is under the card, on no card: it has nothing to tell a hummingbird's card from a bird's by.
    expect(el.className).toBe(show(ASKED).className)
  })

  it('says on its element whether the sign is shown: the line and its room are there only then', () => {
    expect(show(ASKED).classList.contains('shown')).toBe(true)
    expect(getComputedStyle(fixture.nativeElement).display).toBe('flex')
    expect(show(UNLISTED).classList.contains('shown')).toBe(false)
    expect(getComputedStyle(fixture.nativeElement).display).toBe('none')
    expect(show(ASKED, true).classList.contains('shown')).toBe(false)
  })

  it('draws nothing for a card of the list that has a plate', () => {
    tryArtWantedList([PLATED.id])

    expect(show(PLATED).querySelector('a')).toBeNull()
    expect(text(fixture.nativeElement)).toBe('')
  })

  it('draws nothing for a card that is not on the list, with a plate or without', () => {
    expect(show(UNLISTED).querySelector('a')).toBeNull()
    expect(show(PLATED).querySelector('a')).toBeNull()
  })

  it('draws nothing with the silhouettes or Robbie\'s birds chosen, and comes and goes with the display', () => {
    const el = show(ASKED)
    expect(el.querySelector('a')).not.toBeNull()

    for (const chosen of [SILHOUETTES, ROBBIE, 'diffusion']) {
      display(chosen)
      expect(el.querySelector('a')).withContext(chosen).toBeNull()
      expect(text(el)).withContext(chosen).toBe('')
    }

    display(PLATES)
    expect(el.querySelector('a').getAttribute('href')).toBe(placeOf(ASKED))
  })

  it('draws nothing where the page knows of a picture that a player sent of the bird', () => {
    expect(show(ASKED, true).querySelector('a')).toBeNull()
    expect(show(ASKED, false).querySelector('a')).not.toBeNull()
  })

  it('names the card in the address by its id alone, and in its name as the visitor\'s cards print it', () => {
    const german: BirdCard = { ...ASKED, 'Common name': 'Prüfvogel' }
    const link = show(german).querySelector('a')

    expect(link.getAttribute('href')).toBe(`/card/${ASKED.id}#draw-this-bird`)
    expect(link.getAttribute('aria-label')).toBe('Draw this bird? Prüfvogel')
  })

  it('follows the card it is handed', () => {
    const el = show(ASKED)

    fixture.componentRef.setInput('card', SECOND)
    fixture.detectChanges()

    expect(el.querySelector('a').getAttribute('href')).toBe(`/card/${SECOND.id}#draw-this-bird`)
    expect(el.querySelector('a').getAttribute('aria-label')).toBe(`Draw this bird? ${SECOND['Common name']}`)
  })

  it('says its words in the visitor\'s language once the language has them, also when the file arrives after the sign was drawn', () => {
    const el = show(ASKED)
    const before = el.querySelector('a').getAttribute('href')

    store.setState(state({ translatedContent: GERMAN, language: 'de' }))
    fixture.detectChanges()

    expect(text(el.querySelector('a'))).toBe('Diesen Vogel zeichnen?')
    expect(el.querySelector('a').getAttribute('aria-label')).toBe(`Diesen Vogel zeichnen? ${ASKED['Common name']}`)
    expect(el.querySelector('[lang], [dir]')).toBeNull()
    // The address is the card's, not the language's.
    expect(el.querySelector('a').getAttribute('href')).toBe(before)
  })

  it('says that its words are English in a language that has no words for it', () => {
    const el = show(ASKED)

    store.setState(state({ translatedContent: {}, language: 'de' }))
    fixture.detectChanges()

    const words = el.querySelector('.words')
    expect(text(words)).toBe('Draw this bird?')
    expect(words.getAttribute('lang')).toBe('en')
    expect(words.getAttribute('dir')).toBe('ltr')
    // The mark is on the words and not on the link: the link's name holds the bird's name too.
    expect(el.querySelector('a').getAttribute('lang')).toBeNull()
    expect(el.querySelector('a').getAttribute('aria-label')).toBe(`Draw this bird? ${ASKED['Common name']}`)

    // Back in English nothing says a language.
    store.setState(state())
    fixture.detectChanges()
    expect(el.querySelector('[lang], [dir]')).toBeNull()
  })
})

// The list's own template, with the sign's component declared as on the site: the list draws none.
// The cards themselves and the Material parts are left unrendered: a card's control is the
// `mat-card` of its tile.
describe('the list', () => {
  let fixture: ComponentFixture<DisplayComponent>
  let store: MockStore

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, CountDirective],
      declarations: [DisplayComponent, ArtWantedComponent, TranslatePipe, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: state() }),
        { provide: CountService, useValue: jasmine.createSpyObj('CountService', ['used']) },
        { provide: CountSearch, useValue: jasmine.createSpyObj('CountSearch', ['typed']) },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    store.overrideSelector(selectCard, undefined)
    tryTheSpecsList()
  })

  afterEach(() => fixture?.destroy())

  const CARDS = [ASKED, PLATED, UNLISTED, HUMMINGBIRD, BONUS]
  const draw = (more: object = {}): HTMLElement[] => {
    store.setState(state({ displayedCards: CARDS, ...more }))
    fixture = TestBed.createComponent(DisplayComponent)
    fixture.detectChanges()
    return Array.from(fixture.nativeElement.querySelectorAll('.card-tile'))
  }
  const parts = (tile: Element) => Array.from(tile.children).map(part => part.localName)

  it('draws no sign: the tile of a card that hand-made art is asked for holds the card\'s control and nothing else, '
    + 'like every tile', () => {
    const tiles = draw()

    expect(showsArtSign(PLATES, ASKED.id) && showsArtSign(PLATES, HUMMINGBIRD.id)).toBe(true)
    // A bird and a hummingbird that are asked for, a bird with a plate, a bird without one that is not on the list, a bonus card.
    for (const tile of tiles) expect(parts(tile)).toEqual(['mat-card'])
    expect(fixture.nativeElement.querySelector('app-art-wanted, a.art-wanted')).toBeNull()
    expect(text(fixture.nativeElement)).not.toContain('Draw this bird')
    // The card is the first thing in its place, which is the first thing in the control.
    expect(tiles[0].querySelector('mat-card').children[0].className).toBe('card-face')
    expect(tiles[0].querySelector('mat-card .card-face').children[0].localName).toBe('app-bird-card')
    expect(tiles[3].querySelector('mat-card .card-face').children[0].localName).toBe('app-hummingbird-card')
  })

  it('makes a positioned box of no tile, and tells no tile apart for a sign', () => {
    const tiles = draw()

    // A browser paints a positioned box in a later pass: every tile is laid out and painted alike.
    expect(tiles.map(tile => getComputedStyle(tile).position)).toEqual(['static', 'static', 'static', 'static', 'static'])
    expect(tiles.map(tile => tile.className)).toEqual(['card-tile', 'card-tile', 'card-tile', 'card-tile', 'card-tile'])
  })

  it('has no link at all, inside a card\'s control or beside it', () => {
    const tiles = draw()

    expect(fixture.nativeElement.querySelectorAll('a').length).toBe(0)
    // The control is the card's, as it was: it opens the card's page and is named after the card.
    expect(tiles[0].querySelector('mat-card').getAttribute('aria-label')).toBe(ASKED['Common name'])
    expect(tiles[0].querySelector('mat-card').hasAttribute('appPressToOpen')).toBe(true)
  })

  for (const [chosen, name] of [[PLATES, 'the plates'], [SILHOUETTES, 'the silhouettes'], [ROBBIE, 'Robbie\'s birds']]) {
    it(`draws no sign with ${name} as the display, and none when the display changes`, () => {
      const tiles = draw({ assetPack: chosen })
      expect(fixture.nativeElement.querySelector('a')).toBeNull()
      // A tile is named after its card, and says no word of a sign: no word stands in it beside the card.
      expect(tiles.map(tile => tile.querySelector('mat-card').getAttribute('aria-label')))
        .toEqual([...[ASKED, PLATED, UNLISTED, HUMMINGBIRD].map(card => card['Common name']), BONUS['Bonus card']])
      expect(tiles.map(tile => text(tile))).toEqual(['', '', '', '', ''])

      store.setState(state({ displayedCards: CARDS, assetPack: chosen === PLATES ? SILHOUETTES : PLATES }))
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('a, app-art-wanted')).toBeNull()
    })
  }

  it('tells the count without cookies of a press on a card that is asked for what it tells of any card: that a card was opened', () => {
    const [asked] = draw()
    const used = TestBed.inject(CountService).used as jasmine.Spy
    // The card's control leads to the card's address: the spec's router is not asked to go there.
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)

    asked.querySelector<HTMLElement>('mat-card').click()

    expect(used.calls.allArgs()).toEqual([['card-opened-bird']])
  })
})

// A bird's page, with the sign drawn for real: a line of its own under the card, before the links
// to the species. The card alone is in the card's place. Everything else of the page is left
// unrendered, and the place the sign opens is opened through a stand-in for the dialogs.
describe('a bird\'s page', () => {
  let fixture: ComponentFixture<BirdCardDetailComponent>
  let data: CardPageData
  // The players' file: it has answered and holds no picture, unless a spec says otherwise.
  let players: Observable<CommunityArt | null>
  let opened: { component: unknown, data: DrawAskData, close: jasmine.Spy, closed: Subject<void> }[]
  let leaveOver: jasmine.Spy
  const picture = (card: BirdCard) => ({ pictures: { [card.id]: {
    bird: card['Common name'], scientific: card['Scientific name'], name: 'A Player', licence: 'CC-BY-4.0',
    date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64),
  } } })

  const configure = (assetPack = PLATES) => {
    opened = []
    leaveOver = jasmine.createSpy('leaveOver')
    // What stands in for the dialogs: it writes down what was opened, and closes it when it is told to.
    const dialog = { open: (component: unknown, config: { data: DrawAskData }) => {
      const closed = new Subject<void>()
      const place = { component, data: config.data, closed, close: jasmine.createSpy('close').and.callFake(() => closed.next()) }
      opened.push(place)
      return { close: place.close, afterClosed: () => closed, keydownEvents: () => EMPTY, backdropClick: () => EMPTY }
    } }
    TestBed.configureTestingModule({
      imports: [RouterTestingModule.withRoutes([
        { path: 'card/:id', component: BlankComponent }, { path: 'birdle', component: BlankComponent },
      ])],
      declarations: [
        BirdCardDetailComponent, ArtWantedComponent, BlankComponent, IconizePipe, RulingSourcePipe, SafePipe, TranslatePipe, ...WORDS,
      ],
      providers: [
        provideMockStore({ initialState: state({ assetPack }) }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useFactory: () => data },
        { provide: MatDialog, useValue: dialog },
        { provide: WayBackService, useValue: { leave: () => undefined, leaveOver } },
        TranslatePipe,
        { provide: CommunityArtService, useFactory: () => fakeCommunityArt(players) },
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        { provide: BirdSightingsService, useValue: { seenOf: () => of(null) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
  }

  beforeEach(() => {
    players = of({ pictures: {} })
    data = { card: null }
    tryTheSpecsList()
  })
  afterEach(() => fixture?.destroy())

  const open = (card: BirdCard): HTMLElement => {
    data.card = card
    fixture = TestBed.createComponent(BirdCardDetailComponent)
    fixture.detectChanges()
    return fixture.nativeElement.querySelector('.card-wrapper')
  }
  const parts = (holder: Element) => Array.from(holder.children).map(part => part.localName)
  const signOf = (wrapper: Element) => wrapper.querySelector<HTMLAnchorElement>('app-art-wanted a')
  /** The router goes to `url`, and the page is drawn again. */
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url)
    fixture?.detectChanges()
  }

  it('has the sign under its card, as a line of its own before the links to the species; the card alone is in the card\'s place', () => {
    configure()
    const wrapper = open(ASKED)

    expect(parts(wrapper)).toEqual(['div', 'app-art-wanted', 'app-species-links'])
    // The card is the first and only thing in its place: the pictures of the link previews are copied from there.
    expect(parts(wrapper.querySelector('.card-content'))).toEqual(['app-bird-card'])
    const links = wrapper.querySelectorAll('a')
    expect(links.length).toBe(1)
    expect(links[0].getAttribute('href')).toBe(`/card/${ASKED.id}#draw-this-bird`)
    expect(links[0].getAttribute('aria-label')).toBe(`Draw this bird? ${ASKED['Common name']}`)
    expect(wrapper.querySelector('.card-content a')).toBeNull()
  })

  it('makes a positioned box of no card\'s place, with a sign under it or without', () => {
    configure()

    // A positioned box is painted in a later pass than what follows it, so the card's shadow then
    // lay over the line under the card: every card's place is painted as it was before there was a sign.
    for (const card of [ASKED, HUMMINGBIRD, PLATED, UNLISTED]) {
      const place = open(card).querySelector('.card-content')
      expect(getComputedStyle(place).position).withContext(card['Common name']).toBe('static')
      expect(place.className).withContext(card['Common name']).toBe('card-content')
    }
  })

  it('has it under a hummingbird\'s card of the list too', () => {
    configure()
    const wrapper = open(HUMMINGBIRD)

    expect(parts(wrapper)).toEqual(['div', 'app-art-wanted', 'app-species-links'])
    expect(parts(wrapper.querySelector('.card-content'))).toEqual(['app-hummingbird-card'])
    expect(signOf(wrapper).getAttribute('href')).toBe(`/card/${HUMMINGBIRD.id}#draw-this-bird`)
  })

  it('has no sign for a bird with a plate, on the list or not, or for a bird without one that is not on the list', () => {
    configure()
    expect(parts(open(PLATED))).toEqual(['div', 'app-species-links'])
    expect(parts(open(UNLISTED))).toEqual(['div', 'app-species-links'])

    tryArtWantedList([PLATED.id])
    expect(open(PLATED).querySelector('app-art-wanted, a')).toBeNull()
  })

  for (const [chosen, name] of [[SILHOUETTES, 'the silhouettes'], [ROBBIE, 'Robbie\'s birds']]) {
    it(`has no sign with ${name} chosen`, () => {
      configure(chosen)
      const wrapper = open(ASKED)

      expect(wrapper.querySelector('a')).toBeNull()
      expect(text(wrapper)).toBe('')
    })
  }

  it('has no sign once the players\' file has a picture of the bird, and has it for every other bird of the list', () => {
    players = of(picture(ASKED))
    configure()

    expect(open(ASKED).querySelector('a')).toBeNull()
    expect(signOf(open(SECOND)).getAttribute('href')).toBe(`/card/${SECOND.id}#draw-this-bird`)
  })

  it('has the sign while the players\' file has not answered, and takes it away when the file comes with a picture of the bird', () => {
    const file = new Subject<CommunityArt | null>()
    players = file
    configure()
    const wrapper = open(ASKED)
    expect(wrapper.querySelector('a')).not.toBeNull()

    file.next(picture(ASKED))
    fixture.detectChanges()

    expect(wrapper.querySelector('a')).toBeNull()
  })

  it('has the sign when the players\' file could not be fetched', () => {
    players = of(null)
    configure()

    expect(open(ASKED).querySelector('a')).not.toBeNull()
  })

  it('follows the page to its next card', () => {
    configure()
    const wrapper = open(ASKED)

    fixture.componentInstance.showCard(SECOND)
    fixture.detectChanges()
    expect(signOf(wrapper).getAttribute('href')).toBe(`/card/${SECOND.id}#draw-this-bird`)

    fixture.componentInstance.showCard(PLATED)
    fixture.detectChanges()
    expect(wrapper.querySelector('app-art-wanted, a')).toBeNull()
  })

  // ---- the place the sign opens ----

  it('opens the place over itself when the address is the card\'s with the place\'s name after it, '
    + 'and closes it when it is the card\'s alone', async () => {
    configure()
    open(ASKED)
    await go(`/card/${ASKED.id}`)
    expect(opened.length).toBe(0)

    await go(`/card/${ASKED.id}#draw-this-bird`)

    expect(opened.length).toBe(1)
    expect(opened[0].component).toBe(DrawAskComponent)
    expect(opened[0].data.card()).toBe(ASKED)
    expect(opened[0].data.sent()).toBe(false)
    expect(opened[0].close).not.toHaveBeenCalled()

    await go(`/card/${ASKED.id}`)
    expect(opened[0].close).toHaveBeenCalledTimes(1)
    // And once more for the address once more: one place at a time.
    await go(`/card/${ASKED.id}#draw-this-bird`)
    expect(opened.length).toBe(2)
  })

  it('opens it for a page that is opened at that address, as a copied address does', async () => {
    configure()
    await go(`/card/${ASKED.id}#draw-this-bird`)

    open(ASKED)

    expect(opened.length).toBe(1)
    expect(opened[0].data.card()).toBe(ASKED)
  })

  it('opens it for a bird without a sign too: a bird with a plate, a bird that is not on the list, '
    + 'a display that is not the plates', async () => {
    configure(SILHOUETTES)
    for (const card of [PLATED, UNLISTED, ASKED]) {
      opened = []
      await go(`/card/${card.id}#draw-this-bird`)
      const wrapper = open(card)

      expect(signOf(wrapper)).withContext(card['Common name']).toBeNull()
      expect(opened.length).withContext(card['Common name']).toBe(1)
      expect(opened[0].data.card()).toBe(card)
      fixture.destroy()
    }
  })

  it('opens it for no other thing after the address: another name, a place of the part about the bird, nothing', async () => {
    configure()
    open(ASKED)

    const page = `/card/${ASKED.id}`
    for (const url of [`${page}#range`, `${page}#draw`, `${page}#Draw-This-Bird`, `${page}?draw-this-bird=1`, page])
      await go(url)

    expect(opened.length).toBe(0)
  })

  it('hands the place the page\'s card as the page goes on, and whether a player has sent a picture as the file says it', async () => {
    const file = new Subject<CommunityArt | null>()
    players = file
    configure()
    open(ASKED)
    await go(`/card/${ASKED.id}#draw-this-bird`)
    expect(opened[0].data.sent()).toBe(false)

    file.next(picture(ASKED))
    expect(opened[0].data.sent()).toBe(true)

    fixture.componentInstance.showCard(SECOND)
    expect(opened[0].data.card()).toBe(SECOND)
    expect(opened[0].data.sent()).toBe(false)
    // One place, which went on with the page.
    expect(opened.length).toBe(1)
  })

  it('does not close the place itself: what leaves it asks the way back, with the card\'s address and the press', async () => {
    configure()
    open(ASKED)
    await go(`/card/${ASKED.id}#draw-this-bird`)
    const press = new MouseEvent('click')

    opened[0].data.leave(press)

    expect(leaveOver).toHaveBeenCalledOnceWith(`/card/${ASKED.id}`, press)
    expect(opened[0].close).not.toHaveBeenCalled()
  })

  it('closes the place when the page itself goes', async () => {
    configure()
    open(ASKED)
    await go(`/card/${ASKED.id}#draw-this-bird`)

    fixture.destroy()

    expect(opened[0].close).toHaveBeenCalledTimes(1)
  })

  it('gives the keyboard back to the sign when the place has closed', async () => {
    configure()
    const wrapper = open(ASKED)
    document.body.appendChild(fixture.nativeElement)
    // The page is shown: what it still holds back cannot take the keyboard.
    fixture.componentInstance.arriving.set(false)
    await go(`/card/${ASKED.id}#draw-this-bird`)
    expect(document.activeElement).not.toBe(signOf(wrapper))

    await go(`/card/${ASKED.id}`)
    fixture.detectChanges()

    expect(document.activeElement).toBe(signOf(wrapper))
    fixture.nativeElement.remove()
  })

  it('gives the keyboard to the page\'s own dialog when the place has closed over a page without a sign, '
    + 'and leaves it with a control of the page that has it', async () => {
    configure()
    // What stands in for the page's dialog: it takes the keyboard as Material's container does.
    const dialog = document.createElement('mat-dialog-container')
    dialog.tabIndex = -1
    document.body.appendChild(dialog)
    // A copied address of the place for a bird with a plate: the place opens while the page opens.
    await go(placeOf(PLATED))
    const wrapper = open(PLATED)
    dialog.appendChild(fixture.nativeElement)
    fixture.componentInstance.arriving.set(false)
    fixture.detectChanges()
    expect(signOf(wrapper)).toBeNull()
    expect(opened.length).toBe(1)
    // Nothing of the page had the keyboard before the place, so the place's dialog hands it to the document.
    ;(document.activeElement as HTMLElement)?.blur()
    expect(document.activeElement).toBe(document.body)

    await go(`/card/${PLATED.id}`)

    expect(document.activeElement).toBe(dialog)

    // A control of the page that has the keyboard when the place has closed keeps it.
    const control = document.createElement('button')
    fixture.nativeElement.appendChild(control)
    await go(placeOf(PLATED))
    control.focus()

    await go(`/card/${PLATED.id}`)

    expect(opened.length).toBe(2)
    expect(document.activeElement).toBe(control)
    dialog.remove()
  })

  it('opens no place over a card of the daily puzzle, whose page is not open by an address: '
    + 'its sign leads to the card\'s own address', async () => {
    configure()
    data = { card: null, leave: () => undefined }
    await go('/birdle')
    const wrapper = open(ASKED)

    expect(signOf(wrapper).getAttribute('href')).toBe(`/card/${ASKED.id}#draw-this-bird`)
    await go('/birdle#draw-this-bird')
    await go(`/card/${ASKED.id}#draw-this-bird`)

    expect(opened.length).toBe(0)
  })
})

// A card drawn by itself, which is how the daily puzzle's reveal draws the day's bird, how a row
// of the puzzle and a bonus card's row of birds draw theirs, and what a link's preview picture is
// copied from: the sign is no part of a card, so none of them has one.
describe('a card that is drawn by itself', () => {
  for (const [kind, component, bird] of [
    ['bird', BirdCardComponent, ASKED], ['hummingbird', HummingbirdCardComponent, HUMMINGBIRD],
  ] as const) {
    it(`of a ${kind} of the list has no sign and no link, with the plates as the display`, () => {
      tryTheSpecsList()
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
