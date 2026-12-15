import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { of } from 'rxjs'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { CardPageData } from '../bird-card/card-page-dialog'
import { PackBeakComponent } from '../bird-card/pack-beak/pack-beak.component'
import { BirdSideComponent } from '../bird-side/bird-side.component'
import { BIRD_SIDES, PART_SHEET_LOADER } from '../bird-side/bird-side.service'
import { BirdSightings, BirdSightingsService } from '../bird-sightings/bird-sightings.service'
import { BonusCardDetailComponent } from '../bonus-card/bonus-card-detail/bonus-card-detail.component'
import { fakeCommunityArt } from '../fan-art/community-art.fake'
import { CommunityArtService } from '../fan-art/community-art.service'
import { FanArtComponent } from '../fan-art/fan-art.component'
import { IconizePipe } from '../iconize.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { SafePipe } from '../safe.pipe'
import { initialState } from '../store/app.reducer'
import { BirdCard, BonusCard } from '../store/app.interfaces'
import { hasPlate } from '../store/asset-packs'
import { TranslatePipe } from '../translate.pipe'
import { WayBackService } from '../way-back.service'
import { WORDS } from '../words.directive'
import { CORRECT_TEMPLATE, PROPOSE_TEMPLATE, correctPageUrl, proposePageUrl } from './bird-page-forms'
import { CorrectPageComponent } from './correct-page.component'
import { ProposePageComponent } from './propose-page.component'

// The two places of a bird's page that lead to an issue form: the block of a bird the site has no
// part "The bird" for, with the link to the form that proposes one, and the line after the part of
// a bird that has it, with the link to the form that corrects it. Here: the addresses, what each
// place says and in which language, and which cards' pages have which.

const birds = initialState.birdCards as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// Four cards: a bird, a bird with an apostrophe in its name, one with a letter outside the plain
// Latin ones, and a hummingbird. Which birds the site has the part "The bird" for changes with every
// batch of pages, so the specs of a card's page go by a list of their own, `SIDES`: the first of
// the four has the part there and no other card has. No spec here changes when a bird gets its page.
const WOODPECKER = byName('Acorn Woodpecker')
const BOOBY = byName('Abbott\'s Booby')
const KERERU = byName('Kererū')
const WOODSTAR = byName('Amethyst Woodstar')
const SIDES = { [WOODPECKER['Scientific name']]: 'acorn-woodpecker' }
// A bird without the part and without a plate is the spec's own: a bird of the data that has no
// plate today can get one tomorrow, and its page then holds the plate too. It is a whole row of
// the card data, of a bird that is not in `SIDES`, under an id and a name that no card has.
const BARE: BirdCard = { ...BOOBY, id: 900001, 'Common name': 'A bird that no pack has' }

const state = (more: object = {}) => ({ app: {
  bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en', assetPack: 'silhouette', ...more,
} })
const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()

describe('the cards the two links are tried on', () => {
  it('are what the spec takes them for', () => {
    expect([WOODPECKER, BOOBY, KERERU, WOODSTAR].map(card => card.id)).toEqual([2, 263, 300, 2000])
    expect([WOODPECKER, BOOBY, KERERU, WOODSTAR].map(card => String(card.CardType))).toEqual(['Bird', 'Bird', 'Bird', 'Hummingbird'])
    expect([WOODPECKER, BOOBY, KERERU, WOODSTAR].map(card => card['Scientific name'] in SIDES)).toEqual([true, false, false, false])
    // The spec's own bird: no card of the data has its id, it is not in the spec's list, and no plate is its.
    expect(birds.some(card => card.id === BARE.id)).toBe(false)
    expect(BARE['Scientific name'] in SIDES).toBe(false)
    expect(hasPlate(BARE.id)).toBe(false)
    // The list the site ships is of the same kind: a scientific name, and the name of that bird's file.
    const shipped = TestBed.inject(BIRD_SIDES)
    expect(Object.keys(shipped).length).toBeGreaterThan(0)
    expect(Object.values(shipped).every(file => /^[a-z0-9-]+$/.test(file))).toBe(true)
  })
})

describe('the addresses of the forms a bird\'s page is proposed and corrected with', () => {
  // An address taken apart: the page, the names of its parameters in their order, and each one's value as the form reads it.
  const parts = (address: string) => {
    const url = new URL(address)
    const value = (name: string) => url.searchParams.get(name)
    return {
      page: url.origin + url.pathname, names: [...url.searchParams.keys()],
      template: value('template'), title: value('title'), bird: value('bird'), card: value('card'),
    }
  }
  const FROM = 'https://github.com/navarog/wingsearch/issues/new?template='

  it('open the issue forms with the bird\'s English name and the card\'s id filled in', () => {
    expect(parts(proposePageUrl('Acorn Woodpecker', 2))).toEqual({
      page: 'https://github.com/navarog/wingsearch/issues/new', names: ['template', 'title', 'bird', 'card'],
      template: 'bird-page.yml', title: 'Bird page: Acorn Woodpecker', bird: 'Acorn Woodpecker', card: '2',
    })
    expect(parts(correctPageUrl('Acorn Woodpecker', 2))).toEqual({
      page: 'https://github.com/navarog/wingsearch/issues/new', names: ['template', 'title', 'bird', 'card'],
      template: 'bird-page-correction.yml', title: 'Bird page correction: Acorn Woodpecker', bird: 'Acorn Woodpecker', card: '2',
    })
    expect([PROPOSE_TEMPLATE, CORRECT_TEMPLATE]).toEqual(['bird-page.yml', 'bird-page-correction.yml'])
  })

  it('escape an apostrophe', () => {
    expect(proposePageUrl(BOOBY['Common name'], BOOBY.id))
      .toBe(`${FROM}bird-page.yml&title=Bird%20page%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263`)
    expect(correctPageUrl(BOOBY['Common name'], BOOBY.id))
      .toBe(`${FROM}bird-page-correction.yml&title=Bird%20page%20correction%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263`)
    expect(parts(proposePageUrl(BOOBY['Common name'], BOOBY.id)).bird).toBe('Abbott\'s Booby')
  })

  it('escape a letter outside the plain Latin ones', () => {
    expect(proposePageUrl(KERERU['Common name'], KERERU.id))
      .toBe(`${FROM}bird-page.yml&title=Bird%20page%3A%20Kerer%C5%AB&bird=Kerer%C5%AB&card=300`)
    expect(correctPageUrl(KERERU['Common name'], KERERU.id))
      .toBe(`${FROM}bird-page-correction.yml&title=Bird%20page%20correction%3A%20Kerer%C5%AB&bird=Kerer%C5%AB&card=300`)
    expect(parts(correctPageUrl(KERERU['Common name'], KERERU.id)).title).toBe('Bird page correction: Kererū')
  })

  it('are written the same way for a hummingbird card', () => {
    expect(proposePageUrl(WOODSTAR['Common name'], WOODSTAR.id))
      .toBe(`${FROM}bird-page.yml&title=Bird%20page%3A%20Amethyst%20Woodstar&bird=Amethyst%20Woodstar&card=2000`)
    expect(correctPageUrl(WOODSTAR['Common name'], WOODSTAR.id))
      .toBe(`${FROM}bird-page-correction.yml&title=Bird%20page%20correction%3A%20Amethyst%20Woodstar&bird=Amethyst%20Woodstar&card=2000`)
  })

  it('hold nothing but letters, digits, percent escapes and the signs of an address, for every bird and hummingbird card', () => {
    for (const card of birds) {
      for (const address of [proposePageUrl(card['Common name'], card.id), correctPageUrl(card['Common name'], card.id)]) {
        expect(address.slice('https://github.com/navarog/wingsearch/issues/new'.length)).withContext(card['Common name'])
          .toMatch(/^\?[A-Za-z0-9%=&._~-]+$/)
        expect(parts(address).names).withContext(card['Common name']).toEqual(['template', 'title', 'bird', 'card'])
      }
    }
  })
})

// The words of a made-up German: some of the two places' rows, and not the others.
const GERMAN = {
  'The bird': { Translated: 'Der Vogel' },
  'There is no page about this bird yet. Anyone can propose one.': { Translated: 'Über diesen Vogel gibt es noch keine Seite.' },
  'Propose a page for this bird': { Translated: 'Eine Seite vorschlagen' },
  'opens GitHub in a new tab': { Translated: 'öffnet GitHub in einem neuen Tab' },
  'Correct or add to this page': { Translated: 'Diese Seite berichtigen oder ergänzen' },
}

describe('ProposePageComponent', () => {
  let fixture: ComponentFixture<ProposePageComponent>
  let store: MockStore

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ProposePageComponent, TranslatePipe, ...WORDS],
      providers: [provideMockStore({ initialState: state() }), TranslatePipe],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  const show = (card: BirdCard): HTMLElement => {
    fixture = TestBed.createComponent(ProposePageComponent)
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture.nativeElement
  }

  it('says under the part\'s heading that there is no page about the bird yet, and links to the form that proposes one', () => {
    const el = show(BOOBY)

    expect(Array.from(el.querySelectorAll('.propose > *')).map(part => `${part.localName}.${part.className}`))
      .toEqual(['h2.', 'p.propose-none', 'p.propose-link', 'p.propose-note'])
    expect(text(el.querySelector('h2'))).toBe('The bird')
    expect(text(el.querySelector('.propose-none'))).toBe('There is no page about this bird yet. Anyone can propose one.')
    expect(text(el.querySelector('.propose-note')))
      .toBe('You need a GitHub account. Write the facts in your own words and say where each is from.')
    const links = el.querySelectorAll('a')
    expect(links.length).toBe(1)
    expect(text(links[0])).toBe('Propose a page for this bird')
    expect(links[0].getAttribute('href')).toBe(proposePageUrl('Abbott\'s Booby', 263))
    // It leaves the site: a tab of its own, and nothing told to the other site about this page.
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel').split(' ')).toEqual(['noopener', 'noreferrer'])
    // A screen reader hears what the link does.
    expect(links[0].getAttribute('aria-label')).toBe('Propose a page for this bird (opens GitHub in a new tab)')
    // No picture, and nothing of the site's own language on the English site.
    expect(el.querySelector('img, picture')).toBeNull()
    expect(el.querySelector('[lang]')).toBeNull()
  })

  it('draws no box of its own: its section is a part of the page\'s sheet', () => {
    const el = show(BOOBY)
    document.body.appendChild(el)
    expect(getComputedStyle(el).display).toBe('contents')
    el.remove()
  })

  it('names the card by its English name and its id, whatever the name is on the visitor\'s cards', () => {
    const german: BirdCard = { ...KERERU, 'Common name': 'Maori-Fruchttaube' }
    expect(show(german).querySelector('a').getAttribute('href')).toBe(proposePageUrl('Kererū', 300))
    expect(show(WOODSTAR).querySelector('a').getAttribute('href')).toBe(proposePageUrl('Amethyst Woodstar', 2000))
  })

  it('takes its words from the language file, also when it arrives after the block was drawn, and says which of them are English', () => {
    const el = show(BOOBY)
    const before = el.querySelector('a').getAttribute('href')

    store.setState(state({ translatedContent: GERMAN, language: 'de' }))
    fixture.detectChanges()

    expect(text(el.querySelector('h2'))).toBe('Der Vogel')
    expect(text(el.querySelector('.propose-none'))).toBe('Über diesen Vogel gibt es noch keine Seite.')
    expect(text(el.querySelector('a'))).toBe('Eine Seite vorschlagen')
    expect(el.querySelector('a').getAttribute('aria-label')).toBe('Eine Seite vorschlagen (öffnet GitHub in einem neuen Tab)')
    for (const said of ['h2', '.propose-none', 'a']) expect(el.querySelector(said).getAttribute('lang')).withContext(said).toBeNull()
    // The row the language lacks is English, and says so.
    expect(text(el.querySelector('.propose-note')))
      .toBe('You need a GitHub account. Write the facts in your own words and say where each is from.')
    expect(el.querySelector('.propose-note').getAttribute('lang')).toBe('en')
    expect(el.querySelector('.propose-note').getAttribute('dir')).toBe('ltr')
    // The address is the card's, not the language's.
    expect(el.querySelector('a').getAttribute('href')).toBe(before)
    expect(before).not.toMatch(/lang|=de\b/)
  })

  it('says of every text that it is English in a language that has none of its rows', () => {
    store.setState(state({ translatedContent: {}, language: 'de' }))
    const el = show(BOOBY)
    for (const said of ['h2', '.propose-none', 'a', '.propose-note']) {
      expect(el.querySelector(said).getAttribute('lang')).withContext(said).toBe('en')
      expect(el.querySelector(said).getAttribute('dir')).withContext(said).toBe('ltr')
    }
  })
})

describe('CorrectPageComponent', () => {
  let fixture: ComponentFixture<CorrectPageComponent>
  let store: MockStore

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CorrectPageComponent, TranslatePipe, ...WORDS],
      providers: [provideMockStore({ initialState: state() }), TranslatePipe],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  const show = (card: BirdCard): HTMLElement => {
    fixture = TestBed.createComponent(CorrectPageComponent)
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture.nativeElement
  }

  it('is one line: a question, and the link to the form that corrects the part', () => {
    const el = show(WOODPECKER)

    expect(Array.from(el.children).map(part => `${part.localName}.${part.className}`)).toEqual(['p.correct-page'])
    expect(text(el.querySelector('.correct-ask'))).toBe('Something wrong or missing here?')
    const links = el.querySelectorAll('a')
    expect(links.length).toBe(1)
    expect(text(links[0])).toBe('Correct or add to this page')
    expect(links[0].getAttribute('href')).toBe(correctPageUrl('Acorn Woodpecker', 2))
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel').split(' ')).toEqual(['noopener', 'noreferrer'])
    expect(links[0].getAttribute('aria-label')).toBe('Correct or add to this page (opens GitHub in a new tab)')
    expect(el.querySelector('h1, h2, h3, h4, img, picture')).toBeNull()
    // No arrow of a link that leaves the site, and nothing else that brings an id: the line stands
    // inside the part's element, where no id may stand that the page has elsewhere, and the
    // arrow's picture has one.
    expect(el.querySelector('mat-icon, svg, [id]')).toBeNull()
  })

  // The part around the line says that it is English, so a text the language lacks says nothing
  // more, and a text the language has says the site's language on its own element.
  it('says the site\'s language on a text the language has, and nothing on one it lacks', () => {
    const el = show(WOODPECKER)
    expect(el.getAttribute('lang')).toBeNull()
    expect(el.querySelector('[lang], [dir]')).toBeNull()

    store.setState(state({ translatedContent: GERMAN, language: 'de' }))
    fixture.detectChanges()

    // The element itself says no language: inside the part it is the part's, English.
    expect(el.getAttribute('lang')).toBeNull()
    expect(text(el.querySelector('a'))).toBe('Diese Seite berichtigen oder ergänzen')
    expect(el.querySelector('a').getAttribute('lang')).toBe('de')
    expect(el.querySelector('a').getAttribute('aria-label'))
      .toBe('Diese Seite berichtigen oder ergänzen (öffnet GitHub in einem neuen Tab)')
    expect(text(el.querySelector('.correct-ask'))).toBe('Something wrong or missing here?')
    expect(el.querySelector('.correct-ask').getAttribute('lang')).toBeNull()
    expect(Array.from(el.querySelectorAll('[lang]')).map(text)).toEqual(['Diese Seite berichtigen oder ergänzen'])
    // The address is the card's, not the language's.
    expect(el.querySelector('a').getAttribute('href')).toBe(correctPageUrl('Acorn Woodpecker', 2))

    // Back in English nothing says a language.
    store.setState(state())
    fixture.detectChanges()
    expect(el.querySelector('[lang], [dir]')).toBeNull()
  })

  it('names the card by its English name and its id, whatever the name is on the visitor\'s cards', () => {
    const german: BirdCard = { ...WOODPECKER, 'Common name': 'Eichelspecht' }
    expect(show(german).querySelector('a').getAttribute('href')).toBe(correctPageUrl('Acorn Woodpecker', 2))
  })
})

// The page itself, with the frame of the part, the block and the line drawn for real. The card, the
// tiles, the bonus cards, the bar and the Material parts are left unrendered.
describe('a card\'s page', () => {
  let fixture: ComponentFixture<BirdCardDetailComponent>
  let http: HttpTestingController
  const data: CardPageData = { card: null }
  // A map of recorded sightings: no bird has one, unless a spec says otherwise.
  let seen: BirdSightings | null = null

  // The part of a bird as its file has it: small, and with the part's sources at its end.
  const FILE = 'assets/data/bird-side/acorn-woodpecker.json'
  const PART = '<main class="bird sx" id="the-bird" data-top="bird"><p class="kicker" data-label>The bird</p>'
    + '<section class="part sx-part sx-sources" id="sources" data-top="sources"><h2 data-label>Sources</h2>'
    + '<ul><li data-source="site">A made-up source.</li></ul></section></main>'
  const BOX = '<div popover id="p-acorn-woodpecker-one" class="pop" aria-label="Where this is from"><p>made up</p></div>'
  const SIDE = {
    bird: 'Melanerpes formicivorus', slug: 'acorn-woodpecker', sheets: [] as string[], labels: ['The bird', 'Sources'],
    part: PART, boxes: BOX,
  }

  beforeEach(() => {
    seen = null
    TestBed.configureTestingModule({
      declarations: [
        BirdCardDetailComponent, FanArtComponent, PackBeakComponent, BirdSideComponent, ProposePageComponent, CorrectPageComponent,
        IconizePipe, RulingSourcePipe, SafePipe, TranslatePipe, ...WORDS,
      ],
      providers: [
        provideMockStore({ initialState: state() }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: WayBackService, useValue: { leave: () => undefined } },
        TranslatePipe,
        { provide: CommunityArtService, useValue: fakeCommunityArt(of({ pictures: {} })) },
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        { provide: BirdSightingsService, useValue: { seenOf: () => of(seen) } },
        // Which birds have the part: the spec's own list, not the one the site ships.
        { provide: BIRD_SIDES, useValue: SIDES },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => fixture?.destroy())

  const open = (card: BirdCard): HTMLElement => {
    data.card = card
    fixture = TestBed.createComponent(BirdCardDetailComponent)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  // What the sheet holds, in order: the head, the container of what the card says and the container of the bird.
  const sheet = (el: HTMLElement) => Array.from(el.querySelector('.sheet').children).map(part => part.id || part.localName)
  const SHEET = ['app-card-page-head', 'page-card', 'page-bird']
  // The parts of the container "Bird" in the order they stand in, under the container's title: the
  // element each is drawn with. Both places are parts of it, after everything the card says.
  const parts = (el: HTMLElement) => Array.from(el.querySelector('.sheet > #page-bird').children)
    .filter(part => !part.matches('h2.box-title')).map(part => part.localName)
  const none = (request: { url: string }) => /bird-side/.test(request.url)

  it('of a bird without the part has the block after what the card says and before the fan art, and no line', () => {
    const el = open(BARE)

    // What the card says is the container before: the block begins the container of the bird.
    expect(sheet(el)).toEqual(SHEET)
    expect(parts(el)).toEqual(['app-propose-page', 'app-fan-art'])
    expect(el.querySelector('#page-card app-propose-page, #page-card app-fan-art')).toBeNull()
    expect(el.querySelector('app-propose-page a').getAttribute('href')).toBe(proposePageUrl(BARE['Common name'], BARE.id))
    expect(el.querySelector('app-correct-page')).toBeNull()
    expect(el.querySelector('app-bird-side')).toBeNull()
    // The block is known from the list in the bundle: nothing of the part is asked for.
    http.expectNone(none)
    // The page's headings go on with the container's title, the block's, and the fan art's after it.
    expect(Array.from(el.querySelectorAll('h2')).map(text).slice(-3)).toEqual(['Bird', 'The bird', 'Fan art'])

    // A bird with a plate: the fan art and the plate come after the block, and each can move what stands under it.
    fixture.destroy()
    expect(parts(open(KERERU))).toEqual(['app-propose-page', 'app-fan-art', 'app-page-plate'])
  })

  it('of a hummingbird has the block too', () => {
    const el = open(WOODSTAR)

    expect(sheet(el)).toEqual(SHEET)
    expect(parts(el)).toEqual(['app-propose-page', 'app-fan-art', 'app-page-plate'])
    expect(el.querySelector('app-propose-page a').getAttribute('href')).toBe(proposePageUrl('Amethyst Woodstar', 2000))
    expect(el.querySelector('app-correct-page')).toBeNull()
  })

  it('of a bird with the part has the line after the part, inside the part\'s element, and no block', () => {
    const el = open(WOODPECKER)
    // Before the part's file is here: neither. The site has a part for this bird, so nothing is to be proposed.
    expect(el.querySelector('app-propose-page')).toBeNull()
    expect(el.querySelector('app-correct-page')).toBeNull()

    http.expectOne(FILE).flush(SIDE)
    fixture.detectChanges()

    expect(el.querySelector('app-propose-page')).toBeNull()
    expect(sheet(el)).toEqual(SHEET)
    expect(parts(el)).toEqual(['app-fan-art', 'app-page-plate', 'app-bird-side'])
    const side = el.querySelector('app-bird-side')
    // The part as its file has it, its boxes, and then the line: no part of the part's markup.
    expect(Array.from(side.children).map(part => part.localName)).toEqual(['main', 'div', 'app-correct-page'])
    expect(side.querySelector('main').outerHTML).toBe(new DOMParser().parseFromString(PART, 'text/html').body.firstElementChild.outerHTML)
    expect(side.querySelector('main app-correct-page')).toBeNull()
    expect(el.querySelectorAll('app-correct-page').length).toBe(1)
    const link = side.querySelector('app-correct-page a')
    expect(link.getAttribute('href')).toBe(correctPageUrl('Acorn Woodpecker', 2))
    expect(text(link)).toBe('Correct or add to this page')
    // The part says that it is English, and nothing in the line says another language.
    expect(side.getAttribute('lang')).toBe('en')
    expect(side.querySelector('app-correct-page').getAttribute('lang')).toBeNull()
    expect(side.querySelector('app-correct-page [lang]')).toBeNull()
  })

  it('moves on from a bird with the part to one without it, and back', () => {
    const el = open(WOODPECKER)
    http.expectOne(FILE).flush(SIDE)
    fixture.detectChanges()
    expect(el.querySelectorAll('app-correct-page').length).toBe(1)

    fixture.componentInstance.showCard(BOOBY)
    fixture.detectChanges()
    expect(el.querySelector('app-correct-page')).toBeNull()
    expect(el.querySelector('app-bird-side')).toBeNull()
    expect(el.querySelector('app-propose-page a').getAttribute('href')).toBe(proposePageUrl('Abbott\'s Booby', 263))

    fixture.componentInstance.showCard(WOODPECKER)
    fixture.detectChanges()
    expect(el.querySelector('app-propose-page')).toBeNull()
    // The part's file is kept for the visit, so the part and its line are there at once.
    expect(Array.from(el.querySelector('app-bird-side').children).map(part => part.localName)).toEqual(['main', 'div', 'app-correct-page'])
    expect(el.querySelector('app-correct-page a').getAttribute('href')).toBe(correctPageUrl('Acorn Woodpecker', 2))
  })

  it('of a bird whose part is refused has neither: the page is the page without the part', () => {
    spyOn(console, 'error')
    const el = open(WOODPECKER)
    http.expectOne(FILE).flush({ ...SIDE, part: PART.replace('</main>', '<script>1</script></main>') })
    fixture.detectChanges()

    expect(el.querySelector('app-bird-side').children.length).toBe(0)
    expect(el.querySelector('app-correct-page')).toBeNull()
    expect(el.querySelector('app-propose-page')).toBeNull()
  })

  it('of a bird with a map of recorded sightings and no part has the block, and no line after the map', () => {
    // A piece in the shape the sightings' tool writes one. It is made up, and says so.
    seen = {
      bird: BARE['Scientific name'], slug: 'made-up', labels: [],
      piece: '<div class="sx-map seen" id="seen-made-up"><p class="kicker seen-head">'
        + '<span data-seen="made-up">(made-up counts, not data)</span></p><div class="maprow"><figure class="mapfig">'
        + '<svg id="map-made-up-seen" class="rangemap seenmap" xmlns="http://www.w3.org/2000/svg" '
        + 'viewBox="0 0 100 50" role="img" data-frame="world" data-hexagon="10" aria-labelledby="map-made-up-seen-t">'
        + '<title id="map-made-up-seen-t">Map of recorded sightings since 2000, drawn from made-up counts, not data.</title>'
        + '<g class="hexagons"><path class="s1" d="M10 10l4.6 2.66 0 5.31 -4.6 2.66 -4.6 -2.66 0 -5.31z"/></g></svg></figure></div></div>',
    }
    const el = open(BARE)

    expect(parts(el)).toEqual(['app-propose-page', 'app-fan-art', 'app-bird-side'])
    expect(el.querySelector('app-bird-side').children.length).toBeGreaterThan(0)
    expect(el.querySelector('app-correct-page')).toBeNull()
  })
})

describe('a bonus card\'s dialog', () => {
  it('has neither the block nor the line', () => {
    const data: { card: BonusCard } = { card: null }
    TestBed.configureTestingModule({
      declarations: [BonusCardDetailComponent, IconizePipe, RulingSourcePipe, SafePipe],
      providers: [provideMockStore({ initialState: { app: initialState } }), { provide: MAT_DIALOG_DATA, useValue: data }],
      schemas: [NO_ERRORS_SCHEMA],
    })
    for (const card of initialState.bonusCards as BonusCard[]) {
      data.card = card
      const fixture = TestBed.createComponent(BonusCardDetailComponent)
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.querySelector('app-propose-page, app-correct-page')).withContext(card['Bonus card']).toBeNull()
      expect(el.innerHTML).withContext(card['Bonus card']).not.toMatch(/bird-page|issues\/new/)
      fixture.destroy()
    }
  })
})
