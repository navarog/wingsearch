import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, firstValueFrom, of } from 'rxjs'
import { AnalyticsEventDirective } from '../analytics-event.directive'
import { AnalyticsService } from '../analytics.service'
import { IconizePipe } from '../iconize.pipe'
import { TranslatePipe } from '../translate.pipe'
import { initialState } from '../store/app.reducer'
import { BirdCard } from '../store/app.interfaces'
import { birdCards as cardData } from '../store/card-data'
import { fanArtBeakDiffers, hasFanArtCard } from '../store/fan-art'
import { addLocalPack } from '../store/local-packs'
import extraAssets from '../../assets/data/extra-assets.json'
import hummingbirdData from '../../assets/data/hummingbirds.json'
import shippedArt from '../../assets/data/community-art.json'
import { fakeCommunityArt } from './community-art.fake'
import { ANSWER_WITHIN, CommunityArtService } from './community-art.service'
import {
  COMMUNITY_ART, CommunityArt, CommunityRecord, PERMISSION_CREDIT, PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT, around, englishName,
  fanArtPictures, filled, oldestFirst, submitArtUrl, withPlaces,
} from './fan-art'
import { FanArtComponent } from './fan-art.component'
import { partFaults } from './part-rule'

// The "Fan art" part of a bird's page: what it shows for a bird with Robbie's drawing, with a player's
// picture and with neither, the credits, and the way to send a picture; and that the part of no bird
// holds a heading, a credit or a note with no picture under it.
//
// Which players' pictures a test's part is drawn with is the test's own matter. All but the tests of
// every card of the site, near the end, hand the part a players' file of their own: `EMPTY`, or
// records that are made up, as is every name in them (`pack`). They do not wait for a player, and
// what the site has from players does not reach them, so they name their birds.
// The tests of every card of the site read the players' file the site ships, and find the birds
// they plant a fault on by what the site has of them (`KIND`, there), so that a player's picture of
// any bird can be taken in by one green commit.

const birds = initialState.birdCards as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// What these birds are by the card data and by the index of Robbie's drawings.
// Robbie has drawn it, and the Fan Art Pack has no card of it.
const REDSTART = byName('American Redstart')
// A card in the Fan Art Pack, whose beak faces the other way, and no drawing by Robbie. The site has
// no picture of the pack's card.
const BOOBY = byName('Abbott\'s Booby')
// A card in the Fan Art Pack and no drawing by Robbie: the bird the fault was reported on.
const LAUGHINGTHRUSH = byName('White-Crested Laughingthrush')
// No drawing by Robbie and no card in the pack.
const WIGEON = byName('Chiloé Wigeon')
// Robbie's drawing and a card in the pack.
const WOODPECKER = byName('Acorn Woodpecker')
const WOODSTAR = byName('Amethyst Woodstar')

const record = (card: BirdCard, more: Partial<CommunityRecord> = {}): CommunityRecord => ({
  bird: card['Common name'], scientific: card['Scientific name'], name: 'Jane Example', link: 'https://example.org/jane',
  licence: 'CC-BY-4.0', date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64), ...more,
})
const pack = (...records: [BirdCard, Partial<CommunityRecord>?][]): CommunityArt =>
  ({ about: 'made up for the spec', pictures: Object.fromEntries(records.map(([card, more]) => [card.id, record(card, more)])) })
const EMPTY: CommunityArt = { pictures: {} }

describe('the cards the fan art is tried on', () => {
  it('are what the spec takes them for', () => {
    const robbie: Record<string, unknown> = extraAssets.robbie
    expect([REDSTART, BOOBY, LAUGHINGTHRUSH, WIGEON, WOODPECKER, WOODSTAR].map(card => !!robbie[card.id]))
      .toEqual([true, false, false, false, true, false])
    expect(REDSTART['Fan Art Pack?']).toBeFalsy()
    expect(BOOBY['Fan Art Pack?']).toBeTruthy()
    expect(LAUGHINGTHRUSH['Fan Art Pack?']).toBeTruthy()
    expect(LAUGHINGTHRUSH['Fan Art flavor text']).toBe('Illustrated by McKay Anderson (@geeksprout.gaming)')
    expect(WIGEON['Fan Art Pack?']).toBeFalsy()
    expect(WOODPECKER['Fan Art Pack?']).toBeTruthy()
    expect(WOODSTAR.CardType).toBe('Hummingbird')
  })
})

describe('the address of the form a picture is sent with', () => {
  // The address taken apart: the page, the names of its parameters in their order, and each one's value as the form reads it.
  const parts = (address: string) => {
    const url = new URL(address)
    const value = (name: string) => url.searchParams.get(name)
    return {
      page: url.origin + url.pathname, names: [...url.searchParams.keys()],
      template: value('template'), title: value('title'), bird: value('bird'), card: value('card'),
    }
  }

  it('opens the issue form with the bird\'s English name and the card\'s id filled in', () => {
    expect(parts(submitArtUrl('Acorn Woodpecker', 2))).toEqual({
      page: 'https://github.com/navarog/wingsearch/issues/new',
      names: ['template', 'title', 'bird', 'card'],
      template: 'bird-art.yml',
      title: 'Bird art: Acorn Woodpecker',
      bird: 'Acorn Woodpecker',
      card: '2',
    })
  })

  it('escapes an apostrophe, which 39 of the names have', () => {
    const address = submitArtUrl(englishName(BOOBY.id), BOOBY.id)
    expect(address).toBe('https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'
      + '&title=Bird%20art%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263')
    expect(parts(address).title).toBe('Bird art: Abbott\'s Booby')
    expect(parts(address).bird).toBe('Abbott\'s Booby')
  })

  it('escapes a letter outside the plain Latin ones', () => {
    const kakapo = byName('Kākāpō')
    const address = submitArtUrl(englishName(kakapo.id), kakapo.id)
    expect(address).toBe('https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'
      + '&title=Bird%20art%3A%20K%C4%81k%C4%81p%C5%8D&bird=K%C4%81k%C4%81p%C5%8D&card=302')
    expect(parts(address).bird).toBe('Kākāpō')
    expect(parts(submitArtUrl(englishName(WIGEON.id), WIGEON.id)).title).toBe('Bird art: Chiloé Wigeon')
  })

  it('is made of nothing but letters, digits and escapes after the question mark, for every card', () => {
    for (const card of birds) {
      const address = submitArtUrl(englishName(card.id), card.id)
      expect(address.split('?')[1]).toMatch(/^[A-Za-z0-9%=&._~-]+$/)
      expect(parts(address).bird).toBe(card['Common name'])
      expect(parts(address).card).toBe(String(card.id))
    }
  })

  it('knows the English name of every bird and hummingbird card, and of no other card', () => {
    expect(birds.filter(card => englishName(card.id) !== card['Common name'])).toEqual([])
    expect(englishName(WOODSTAR.id)).toBe('Amethyst Woodstar')
    // A bonus card has no fan art.
    expect(englishName(1000)).toBeUndefined()
  })
})

describe('the pictures a card has', () => {
  it('are Robbie\'s drawing first and then the players\' pictures', () => {
    expect(fanArtPictures(REDSTART.id, EMPTY).map(picture => picture.src)).toEqual(['assets/cards/birds-robbie/10.webp'])
    expect(fanArtPictures(WOODPECKER.id, pack([WOODPECKER])).map(picture => picture.src))
      .toEqual(['assets/cards/birds-robbie/2.webp', 'assets/cards/birds-community/2.webp'])
    expect(fanArtPictures(WIGEON.id, pack([WIGEON])).map(picture => [picture.src, picture.artist, picture.width, picture.height]))
      .toEqual([['assets/cards/birds-community/618.webp', 'Jane Example', 680, 1020]])
    expect(fanArtPictures(WIGEON.id, EMPTY)).toEqual([])
    expect(fanArtPictures(WOODSTAR.id, pack([WOODSTAR])).map(picture => picture.src)).toEqual(['assets/cards/birds-community/2000.webp'])
  })

  it('are Robbie\'s alone while the players\' file is not known, and when it could not be fetched', () => {
    expect(fanArtPictures(REDSTART.id, undefined).length).toBe(1)
    expect(fanArtPictures(REDSTART.id, null).length).toBe(1)
    expect(fanArtPictures(WIGEON.id, null)).toEqual([])
  })

  it('leave out a record whose licence the site has no words for, or that names nobody: no picture without its credit', () => {
    expect(fanArtPictures(WIGEON.id, pack([WIGEON, { licence: 'CC-BY-SA-4.0' }]))).toEqual([])
    expect(fanArtPictures(WIGEON.id, pack([WIGEON, { licence: 'toString' }]))).toEqual([])
    expect(fanArtPictures(WIGEON.id, pack([WIGEON, { name: ' ' }]))).toEqual([])
    // A licence the form does not offer is one of them, whatever the site once had words for.
    expect(fanArtPictures(WIGEON.id, pack([WIGEON, { licence: 'CC0-1.0' }]))).toEqual([])
  })

  it('have the licence a record names, and none where the artist gave the site a permission and no licence', () => {
    expect(fanArtPictures(WIGEON.id, pack([WIGEON]))[0].licence)
      .toEqual({ name: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' })
    const [permitted] = fanArtPictures(WIGEON.id, pack([WIGEON, { licence: 'Wingsearch-only' }]))
    expect(permitted.record.licence).toBe('Wingsearch-only')
    expect(permitted.licence).toBeUndefined()
  })

  it('link a name only to an https address', () => {
    const link = (address: string) => fanArtPictures(WIGEON.id, pack([WIGEON, { link: address }]))[0].link
    expect(link('https://example.org/jane')).toBe('https://example.org/jane')
    for (const address of ['http://example.org/jane', 'javascript:alert(1)', 'https://example.org/a b', '//example.org', ''])
      expect(link(address)).withContext(address).toBeUndefined()
    expect(fanArtPictures(WIGEON.id, pack([WIGEON, { link: undefined }]))[0].link).toBeUndefined()
  })

  it('put the oldest of several players\' pictures first, so that a new one comes last', () => {
    const sent = [{ date: '2026-12-03', issue: 30 }, { date: '2026-12-01', issue: 12 }, { date: '2026-12-03', issue: 21 }]
    expect(sent.sort(oldestFirst).map(one => one.issue)).toEqual([12, 21, 30])
  })

  it('never hold a picture of a pack that only a local build has', () => {
    const remove = addLocalPack({ value: 'diffusion', display: 'A local pack', pictures: { [WIGEON.id]: true }, note: '', links: [] })
    try {
      expect(fanArtPictures(WIGEON.id, EMPTY)).toEqual([])
      expect(fanArtPictures(REDSTART.id, EMPTY).map(picture => picture.src)).toEqual(['assets/cards/birds-robbie/10.webp'])
    } finally {
      remove()
    }
  })
})

describe('a sentence with places', () => {
  it('is the translation while that has every place once, and the English sentence otherwise', () => {
    expect(withPlaces(PICTURE_TEXT, '{artist} hat {bird} gezeichnet')).toBe('{artist} hat {bird} gezeichnet')
    expect(withPlaces(PICTURE_TEXT, 'Fan-Kunst von {artist}')).toBe(PICTURE_TEXT)
    expect(withPlaces(PICTURE_TEXT, '{bird} {bird} {artist}')).toBe(PICTURE_TEXT)
    expect(filled(PICTURE_TEXT, '{artist} hat {bird} gezeichnet', { bird: 'Kererū', artist: 'Jane' })).toBe('Jane hat Kererū gezeichnet')
    // What is put in is not read again: a name may hold a place's name, or the marks a replacement reads.
    expect(filled(PICTURE_TEXT, PICTURE_TEXT, { bird: '{artist}', artist: '$& $1' })).toBe('{artist}, fan art by $& $1')
  })

  it('gives the words around its one place', () => {
    expect(around(ROBBIE_CREDIT, ROBBIE_CREDIT)).toEqual(['Drawn by Robbie with the help from ', ''])
    expect(around(ROBBIE_CREDIT, 'Von Robbie mit {name}s Hilfe gezeichnet')).toEqual(['Von Robbie mit ', 's Hilfe gezeichnet'])
    expect(around(PLAYER_CREDIT, 'Von')).toEqual(['By ', ''])
  })
})

describe('CommunityArtService', () => {
  let service: CommunityArtService
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    service = TestBed.inject(CommunityArtService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('asks for the file once, when it is first wanted, and keeps the answer', async () => {
    http.expectNone(COMMUNITY_ART)
    const first = firstValueFrom(service.art())
    const second = firstValueFrom(service.art())
    http.expectOne(COMMUNITY_ART).flush(pack([WIGEON]))
    expect((await first).pictures[WIGEON.id].name).toBe('Jane Example')
    expect(await second).toBe(await first)
    expect(await firstValueFrom(service.art())).toBe(await first)
  })

  it('answers with nothing when the file cannot be fetched, and asks again the next time', async () => {
    const failed = firstValueFrom(service.art())
    http.expectOne(COMMUNITY_ART).flush('', { status: 404, statusText: 'Not Found' })
    expect(await failed).toBeNull()

    const again = firstValueFrom(service.art())
    http.expectOne(COMMUNITY_ART).flush(EMPTY)
    expect(await again).toEqual(EMPTY)
  })

  it('answers with nothing for a file that holds no records', async () => {
    for (const body of [{}, { pictures: null }, { pictures: [] }, { pictures: 'none' }, null]) {
      const answer = firstValueFrom(service.art())
      http.expectOne(COMMUNITY_ART).flush(body)
      expect(await answer).withContext(JSON.stringify(body)).toBeNull()
    }
  })

  // The "Fan art" part is made once for an open page and reads this, so it has to be the last answer and not the first.
  it('says what is known of the file now: nothing, then that it could not be fetched, then the file a later request brought', async () => {
    expect(service.answer()).toBeUndefined()
    const failed = firstValueFrom(service.art())
    expect(service.answer()).toBeUndefined()
    http.expectOne(COMMUNITY_ART).flush('', { status: 503, statusText: 'Service Unavailable' })
    expect(await failed).toBeNull()
    expect(service.answer()).toBeNull()

    const again = firstValueFrom(service.art())
    expect(service.answer()).toBeNull()
    http.expectOne(COMMUNITY_ART).flush(pack([WIGEON]))
    expect((await again).pictures[WIGEON.id].name).toBe('Jane Example')
    expect(service.answer()).toBe(await again)
  })

  describe('with a request that does not answer', () => {
    // What a page that waits is told, and when.
    let told: (CommunityArt | null)[]
    const wait = () => service.art().subscribe(answer => told.push(answer))

    beforeEach(() => {
      told = []
      jasmine.clock().install()
      jasmine.clock().mockDate()
    })

    afterEach(() => jasmine.clock().uninstall())

    it('tells a page that waits nothing once the request has been out for the limit, and lets the request go on', () => {
      wait()
      const request = http.expectOne(COMMUNITY_ART)
      jasmine.clock().tick(ANSWER_WITHIN - 1)
      expect(told).toEqual([])
      jasmine.clock().tick(1)
      expect(told).toEqual([null])
      expect(request.cancelled).toBe(false)
      expect(service.answer()).toBeUndefined()

      // The file comes after all: the part has it, and so has the next page, at once.
      request.flush(pack([WIGEON]))
      expect(service.answer().pictures[WIGEON.id].name).toBe('Jane Example')
      wait()
      expect(told).toEqual([null, service.answer()])
    })

    it('does not keep a later page waiting for it, and does not ask a second time', () => {
      wait()
      const request = http.expectOne(COMMUNITY_ART)
      jasmine.clock().tick(ANSWER_WITHIN)
      expect(told).toEqual([null])

      for (const later of [0, 1000, 60_000]) {
        jasmine.clock().tick(later)
        wait()
        expect(told.length).withContext(`${later} ms later, before a timer can run`).toBe(1)
        jasmine.clock().tick(1)
        expect(told).withContext(`${later} ms later`).toEqual([null, null])
        told.pop()
      }
      http.expectNone(COMMUNITY_ART)
      request.flush(EMPTY)
    })

    it('counts the limit from when the request went out, not from when a page began to wait', () => {
      wait()
      const request = http.expectOne(COMMUNITY_ART)
      jasmine.clock().tick(ANSWER_WITHIN - 1000)
      wait()
      jasmine.clock().tick(999)
      expect(told).toEqual([])
      jasmine.clock().tick(1)
      expect(told).toEqual([null, null])
      request.flush(EMPTY)
    })

    it('gives the request that follows one that failed the limit anew', () => {
      wait()
      http.expectOne(COMMUNITY_ART).flush('', { status: 503, statusText: 'Service Unavailable' })
      expect(told).toEqual([null])
      jasmine.clock().tick(ANSWER_WITHIN * 2)

      wait()
      const second = http.expectOne(COMMUNITY_ART)
      jasmine.clock().tick(ANSWER_WITHIN - 1)
      expect(told).toEqual([null])
      jasmine.clock().tick(1)
      expect(told).toEqual([null, null])
      second.flush(EMPTY)
      expect(service.answer()).toEqual(EMPTY)
    })
  })
})

describe('FanArtComponent', () => {
  let fixture: ComponentFixture<FanArtComponent>
  let store: MockStore
  let sent: jasmine.Spy

  const state = (more: object = {}) => ({ app: { translatedContent: {}, language: 'en', assetPack: 'silhouette', ...more } })

  // `players` is what the file answers with; with `null` the file is fetched, by the service itself.
  const configure = (players: Observable<CommunityArt | null> | null = of(EMPTY), assetPack = 'silhouette') => {
    sent = jasmine.createSpy('sendEvent')
    TestBed.configureTestingModule({
      declarations: [FanArtComponent, IconizePipe, TranslatePipe, AnalyticsEventDirective],
      providers: [
        provideMockStore({ initialState: state({ assetPack }) }),
        TranslatePipe,
        provideHttpClient(),
        provideHttpClientTesting(),
        ...(players ? [{ provide: CommunityArtService, useValue: fakeCommunityArt(players) }] : []),
        { provide: AnalyticsService, useValue: { sendEvent: sent } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  }

  const show = (card: BirdCard): HTMLElement => {
    fixture = TestBed.createComponent(FanArtComponent)
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  // The same component, handed the next card, as the page hands it over: through its input.
  const next = (card: BirdCard): HTMLElement => {
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
  // What the part holds, in the order it stands in: the class of each thing under its heading.
  const order = (el: HTMLElement) => Array.from(el.querySelector('section').children).map(part => part.className || part.tagName)

  it('heads the part and ends it with the way to send a picture, for a bird that has nothing', () => {
    configure()
    const el = show(WIGEON)

    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])
    expect(el.querySelector('h2').textContent).toBe('Fan art')
    expect(el.querySelector('.none').textContent).toBe('No fan art for this bird yet.')
    expect(el.querySelector('.pictures')).toBeNull()
    expect(text(el.querySelector('.submit a'))).toBe('Submit your art')
    expect(el.querySelector('.submit-note').textContent)
      .toBe('You need a GitHub account. The picture must be your own work and not made with AI.')
  })

  it('shows Robbie\'s drawing with the site\'s credit for it, at its own shape, and does not say that there is none', () => {
    configure()
    const el = show(REDSTART)

    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    const pictures = el.querySelectorAll<HTMLImageElement>('.pictures .piece img')
    expect(pictures.length).toBe(1)
    expect(pictures[0].getAttribute('src')).toBe('assets/cards/birds-robbie/10.webp')
    expect(pictures[0].alt).toBe('American Redstart, fan art by Robbie')
    expect([pictures[0].getAttribute('width'), pictures[0].getAttribute('height')]).toEqual(['671', '1028'])
    expect(pictures[0].getAttribute('loading')).toBe('lazy')
    expect(el.querySelector<HTMLElement>('.frame').style.aspectRatio).toBe('671 / 1028')
    expect(text(el.querySelector('figcaption'))).toBe('Drawn by Robbie with the help from nightpool')
    const helper = el.querySelector<HTMLAnchorElement>('figcaption a')
    expect(helper.textContent).toBe('nightpool')
    expect(helper.getAttribute('href')).toBe('https://github.com/nightpool')
    expect(helper.target).toBe('_blank')
    expect(helper.rel).toBe('noopener noreferrer')
  })

  // The part used to hold what the publisher's Fan Art Pack adds to the card, under a small heading
  // of its own: the pack card's credit, and its beak where that faces another way. The site has no
  // picture of the pack's cards, so on 245 birds that was a heading and a credit with no picture
  // anywhere in the part, and no sentence that there is none (reported by the site's owner, 6 Dec 2026).
  it('says nothing of the Fan Art Pack, of whose cards the site has no picture: such a bird has no fan art yet', () => {
    configure()
    for (const card of [LAUGHINGTHRUSH, BOOBY]) {
      const el = show(card)

      expect(order(el)).withContext(card['Common name']).toEqual(['H2', 'none', 'submit', 'submit-note'])
      expect(el.querySelector('.none').textContent).toBe('No fan art for this bird yet.')
      expect(el.querySelector('h3, .fan-art, .piece, figcaption')).withContext(card['Common name']).toBeNull()
      expect(text(el)).not.toContain('Fan Art Pack')
      expect(text(el)).not.toContain(card['Fan Art flavor text'])
      expect(text(el)).not.toContain('Beak direction')
      expect(Array.from(el.querySelector('section').children).map(text)).withContext(card['Common name']).toEqual([
        'Fan art', 'No fan art for this bird yet.', 'Submit your art',
        'You need a GitHub account. The picture must be your own work and not made with AI.',
      ])
    }
  })

  it('shows a player\'s picture with the name and the link of its record and with its licence', () => {
    configure(of(pack([WIGEON])))
    const el = show(WIGEON)

    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    const picture = el.querySelector<HTMLImageElement>('.piece img')
    expect(picture.getAttribute('src')).toBe('assets/cards/birds-community/618.webp')
    expect(picture.alt).toBe('Chiloé Wigeon, fan art by Jane Example')
    expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['680', '1020'])
    expect(picture.getAttribute('loading')).toBe('lazy')
    expect(text(el.querySelector('figcaption .by'))).toBe('By Jane Example')
    expect(text(el.querySelector('figcaption .terms'))).toBe('CC BY 4.0 · adapted to fit the card')
    const [name, licence] = Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption a'))
    expect([name.textContent, name.getAttribute('href'), name.target]).toEqual(['Jane Example', 'https://example.org/jane', '_blank'])
    expect(name.rel).toBe('noopener noreferrer nofollow ugc')
    expect([licence.textContent, licence.getAttribute('href'), licence.target])
      .toEqual(['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', '_blank'])
    expect(licence.rel).toContain('noopener')
  })

  it('names a player without a link where the record has none', () => {
    configure(of(pack([WIGEON, { link: undefined }])))
    const el = show(WIGEON)

    expect(text(el.querySelector('figcaption .by'))).toBe('By Jane Example')
    expect(el.querySelector('figcaption .by a')).toBeNull()
    expect(text(el.querySelector('figcaption .terms'))).toBe('CC BY 4.0 · adapted to fit the card')
  })

  // The form's second choice is no licence: the artist allowed this site to show the picture and
  // nobody anything else. No name of a licence is printed beside such a picture, and no link to one.
  it('says of a picture that is shown by its artist\'s permission that it is the artist\'s, and names no licence', () => {
    configure(of(pack([WIGEON, { licence: 'Wingsearch-only' }])))
    const el = show(WIGEON)

    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(el.querySelector<HTMLImageElement>('.piece img').getAttribute('src')).toBe('assets/cards/birds-community/618.webp')
    expect(text(el.querySelector('figcaption .by'))).toBe('By Jane Example')
    expect(text(el.querySelector('figcaption .terms')))
      .toBe('The picture is the artist\'s own and is used with permission · adapted to fit the card')
    expect(text(el.querySelector('figcaption .terms .permission'))).toBe(PERMISSION_CREDIT)
    // The one link of the credit is the artist's own.
    expect(Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption a')).map(link => link.getAttribute('href')))
      .toEqual(['https://example.org/jane'])
    expect(text(el.querySelector('figcaption'))).not.toMatch(/licen[cs]e|CC|Creative Commons|Wingsearch-only/i)
  })

  it('shows a name as the text it is, whatever it holds', () => {
    const name = '<b>Jane</b> [seed] <img src=x onerror=alert(1)> {artist}'
    configure(of(pack([WIGEON, { name }])))
    const el = show(WIGEON)

    expect(el.querySelector('figcaption .by a').textContent).toBe(name)
    expect(el.querySelector('figcaption b, figcaption img, figcaption picture')).toBeNull()
    expect(el.querySelector<HTMLImageElement>('.piece img').alt).toBe(`Chiloé Wigeon, fan art by ${name}`)
  })

  it('holds several pictures in a row, Robbie\'s first, and nothing of the pack after them', () => {
    configure(of(pack([WOODPECKER])))
    const el = show(WOODPECKER)

    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(Array.from(el.querySelectorAll('.pictures > li .piece img')).map(picture => picture.getAttribute('src')))
      .toEqual(['assets/cards/birds-robbie/2.webp', 'assets/cards/birds-community/2.webp'])
    expect(Array.from(el.querySelectorAll('.pictures figcaption .by')).map(text))
      .toEqual(['Drawn by Robbie with the help from nightpool', 'By Jane Example'])
  })

  it('has the part for a hummingbird card too', () => {
    configure(of(pack([WOODSTAR])))
    const el = show(WOODSTAR)

    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(el.querySelector<HTMLImageElement>('.piece img').alt).toBe('Amethyst Woodstar, fan art by Jane Example')
    expect(new URL(el.querySelector<HTMLAnchorElement>('.submit a').href).searchParams.get('card')).toBe('2000')
  })

  // The part used to say nothing here until the players' file had answered, and nothing at all when
  // the file could not be fetched: a heading over the link alone, which reads as a part with nothing
  // in it. It now says of what it has to show that there is no fan art, and a player's picture
  // takes the sentence's place when the file brings one.
  it('says that a bird has no fan art whenever it has no picture to show: before the players\' file has answered, and without it', () => {
    const players = new Subject<CommunityArt | null>()
    configure(players)
    const el = show(WIGEON)
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])
    expect(partFaults(el)).toEqual([])

    players.next(EMPTY)
    fixture.detectChanges()
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])

    TestBed.resetTestingModule()
    configure(of(null))
    expect(order(show(WIGEON))).toEqual(['H2', 'none', 'submit', 'submit-note'])
    expect(partFaults(fixture.nativeElement)).toEqual([])
    // What the site knows without the file is still shown.
    expect(order(next(REDSTART))).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
  })

  it('gives the sentence\'s place to a player\'s picture when the file brings one after the part was drawn', () => {
    const players = new Subject<CommunityArt | null>()
    configure(players)
    const el = show(WIGEON)
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])

    players.next(pack([WIGEON]))
    fixture.detectChanges()
    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(text(el.querySelector('figcaption .by'))).toBe('By Jane Example')
    expect(partFaults(el)).toEqual([])
  })

  it('asks for the players\' file itself, once for the cards it is handed, and shows what the file brings when it comes', () => {
    configure(null)
    const http = TestBed.inject(HttpTestingController)
    const el = show(WIGEON)
    const request = http.expectOne(COMMUNITY_ART)
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])

    next(REDSTART)
    http.expectNone(COMMUNITY_ART)
    request.flush(pack([WIGEON]))
    fixture.detectChanges()
    expect(order(next(WIGEON))).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(order(next(byName('Kererū')))).toEqual(['H2', 'none', 'submit', 'submit-note'])
    http.verify()
  })

  // The part is made once for an open page, which moves from card to card. It used to keep the
  // answer it was made with: after a request that failed, no later card of that page had a player's
  // picture, though the file had been fetched for it.
  it('shows, on a card the open page moves to, the file that came after a request that failed', () => {
    configure(null)
    const http = TestBed.inject(HttpTestingController)
    const el = show(BOOBY)
    http.expectOne(COMMUNITY_ART).flush('', { status: 503, statusText: 'Service Unavailable' })
    fixture.detectChanges()
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])

    // The next card asks again, and this time the file comes.
    expect(order(next(byName('Kererū')))).toEqual(['H2', 'none', 'submit', 'submit-note'])
    http.expectOne(COMMUNITY_ART).flush(pack([WIGEON]))
    fixture.detectChanges()
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])

    next(WIGEON)
    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(el.querySelector('.piece img').getAttribute('src')).toBe('assets/cards/birds-community/618.webp')
    expect(text(el.querySelector('figcaption .by'))).toBe('By Jane Example')
    expect(order(next(BOOBY))).toEqual(['H2', 'none', 'submit', 'submit-note'])
    http.verify()
  })

  it('follows the page to the next card', () => {
    configure(of(pack([WIGEON])))
    const el = show(REDSTART)
    expect(el.querySelector('.piece img').getAttribute('src')).toBe('assets/cards/birds-robbie/10.webp')

    next(WIGEON)
    expect(el.querySelectorAll('.piece img').length).toBe(1)
    expect(el.querySelector('.piece img').getAttribute('src')).toBe('assets/cards/birds-community/618.webp')
    expect(new URL(el.querySelector<HTMLAnchorElement>('.submit a').href).searchParams.get('bird')).toBe('Chiloé Wigeon')

    next(BOOBY)
    expect(order(el)).toEqual(['H2', 'none', 'submit', 'submit-note'])
  })

  // The one way a credit of the part can stand without its picture: the picture's file did not
  // arrive on this visit. Its place stays, with its shape and its credit, and the part does not say
  // that the bird has no fan art. The rule names such a place; the run over every bird below meets
  // none, because every picture it draws is a file the site has.
  it('takes a picture that does not arrive out of its place, and keeps the place and the credit', () => {
    configure()
    const el = show(REDSTART)
    const frame = el.querySelector<HTMLElement>('.frame')
    expect(partFaults(el)).toEqual([])

    el.querySelector('.piece img').dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(el.querySelector('.piece img')).toBeNull()
    expect(el.querySelector('.frame')).toBe(frame)
    expect(frame.style.aspectRatio).toBe('671 / 1028')
    expect(text(el.querySelector('figcaption'))).toBe('Drawn by Robbie with the help from nightpool')
    expect(order(el)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    expect(partFaults(el)).toEqual(['the credit "Drawn by Robbie with the help from nightpool" stands under a place with no picture in it'])
  })

  // ---- no bird's part holds a heading, a credit or a note with no picture under it ----

  describe('on every bird and hummingbird card of the site', () => {
    // What the site has pictures of, read from the files a build ships and not from the part's own
    // code: Robbie's drawings by the index of that pack, the players' pictures by their records.
    // (That each of these is a file is held where files can be listed: test/extra-assets.test.mjs
    // and test/bird-art.test.mjs, and on a build tools/card-pages/fan-art.test.mjs.)
    const FILES: Record<number, string[]> = {}
    const add = (id: string | number, file: string) => (FILES[Number(id)] ??= []).push(file)
    const ROBBIE: Record<string, unknown> = extraAssets.robbie
    Object.keys(ROBBIE).forEach(id => add(id, `assets/cards/birds-robbie/${id}.webp`))
    Object.keys(shippedArt.pictures).forEach(id => add(id, `assets/cards/birds-community/${id}.webp`))
    // The words of the part's four lines that stand without a picture, and the form its link opens.
    const RULE = {
      heading: 'Fan art', none: 'No fan art for this bird yet.', link: 'Submit your art',
      note: 'You need a GitHub account. The picture must be your own work and not made with AI.',
      form: 'https://github.com/navarog/wingsearch/issues/new?',
    }
    const SHIPPED = shippedArt as unknown as CommunityArt

    const first = (wrong: string[]) => `${wrong.length} of ${birds.length} cards, the first of them:\n${wrong.slice(0, 8).join('\n')}\n`

    // What is wrong with the part of one card, drawn as its page draws it.
    const faultsOf = (card: BirdCard, el: HTMLElement): string[] => {
      const files = FILES[card.id] ?? []
      const faults = partFaults(el, { ...RULE, files })
      // A bird the site has a picture of shows it, and every other bird says that it has none.
      const pictures = Array.from(el.querySelectorAll('.piece img')).map(picture => picture.getAttribute('src'))
      if (pictures.join() !== files.join()) faults.push(`the part shows [${pictures.join(', ')}] and the site has [${files.join(', ')}]`)
      const link = el.querySelector('.submit a')
      if (link && link.getAttribute('href') !== submitArtUrl(englishName(card.id), card.id))
        faults.push('the link does not send a picture of this bird')
      return faults
    }

    it('shows each picture the site has with its credit under it, or says that the bird has no fan art, and holds nothing else', () => {
      // Every card that has a page of its own with the part: all of the card data, not a choice from it.
      expect(birds.length).toBe(cardData.length + hummingbirdData.length)
      expect(new Set(birds.map(card => card.id)).size).toBe(birds.length)
      configure(of(SHIPPED))

      const wrong: string[] = []
      let withPicture = 0
      let saysNone = 0
      for (const card of birds) {
        // A part of its own for every card, as a page that is opened on that card has.
        const el = show(card)
        const faults = faultsOf(card, el)
        if (faults.length) wrong.push(`${card['Common name']} (${card.id}): ${faults.join('; ')}`)
        if (el.querySelector('.piece img')) withPicture++
        if (el.querySelector('.none')) saysNone++
        fixture.destroy()
      }
      expect(wrong.length).withContext(first(wrong)).toBe(0)
      // A picture on as many cards as the site has a picture of, and the sentence on every other card.
      expect(withPicture).toBe(Object.keys(FILES).length)
      expect(saysNone).toBe(birds.length - Object.keys(FILES).length)
      expect(withPicture).toBeGreaterThan(0)
    })

    it('holds the same while the players\' file is on its way or cannot be fetched, on a page that goes from card to card', () => {
      for (const players of [new Subject<CommunityArt | null>(), of(null)]) {
        TestBed.resetTestingModule()
        configure(players)
        const wrong: string[] = []
        // One part handed every card in turn, as an open page hands its part the next card.
        let el = show(birds[0])
        for (const card of birds) {
          el = next(card)
          // Without the players' file the pictures are Robbie's alone.
          const files = (FILES[card.id] ?? []).filter(file => file.includes('birds-robbie'))
          const faults = partFaults(el, { ...RULE, files })
          if (faults.length) wrong.push(`${card['Common name']} (${card.id}): ${faults.join('; ')}`)
        }
        expect(wrong.length).withContext(first(wrong)).toBe(0)
      }
    })

    // The controls: the rule has to find each kind of fault when one is there. Each is planted in
    // a part that is drawn right, and the rule is run on it as it is run on every bird above.
    describe('and the rule finds a fault that is planted', () => {
      // The birds the faults are planted on. A control needs a bird of a kind: one the site has no
      // picture of, to see that a credit in its part is found, or one with a picture, to see that a
      // credit is found beside it. Which birds are of a kind changes with every picture that is
      // taken in, so a control takes the first bird of its kind by what the site has (`FILES`, the
      // players' file and the card data), and not a bird by its name: a bird that was named as one
      // without a picture failed its controls in the commit that brought its first picture.
      // Where the site has no bird of a kind, a control of that kind is not run, and its name says
      // which kind. Today the site has no picture from a player.
      const bare = (card: BirdCard) => !FILES[card.id]
      const KIND = {
        drawn: { is: 'bird Robbie has drawn', card: birds.find(card => !!ROBBIE[card.id]) },
        sent: { is: 'bird with a picture from a player', card: birds.find(card => !!SHIPPED.pictures[card.id]) },
        inPack: {
          is: 'bird without a picture that has a card in the Fan Art Pack',
          card: birds.find(card => bare(card) && hasFanArtCard(card)),
        },
        otherBeak: {
          is: 'bird without a picture whose card in the Fan Art Pack has another beak',
          card: birds.find(card => bare(card) && fanArtBeakDiffers(card)),
        },
        nothing: {
          is: 'bird without a picture and without a card in the Fan Art Pack',
          card: birds.find(card => bare(card) && card.CardType === 'Bird' && !hasFanArtCard(card)),
        },
      }
      // A control, with the kinds of bird it is tried on; it is handed the first bird of each.
      // A control that is not run says so in its name, and in a line of the run's own output as
      // well: the output of a run in the workflow counts the specs that were not run and names none.
      const control = (name: string, kinds: (keyof typeof KIND)[], body: (...cards: BirdCard[]) => void) => {
        const none = kinds.filter(kind => !KIND[kind].card).map(kind => `no ${KIND[kind].is}`).join(' and ')
        if (none) {
          it(`${name} (not tried: the site has ${none})`, () => {
            console.log(`not tried: the site has ${none}, so the rule was not tried on "${name}"`)
            pending(`the site has ${none}`)
          })
        } else it(name, () => body(...kinds.map(kind => KIND[kind].card)))
      }

      const planted = (card: BirdCard, plant: (section: HTMLElement) => void): string[] => {
        TestBed.resetTestingModule()
        configure(of(SHIPPED))
        const el = show(card)
        expect(faultsOf(card, el)).withContext('before the fault is planted').toEqual([])
        plant(el.querySelector('section'))
        return faultsOf(card, el)
      }
      const make = (html: string): Element => {
        const holder = document.createElement('div')
        holder.innerHTML = html
        return holder.firstElementChild
      }

      control('a small heading with no picture under it', ['inPack'], inPack => {
        expect(planted(inPack, section => section.querySelector('h2').after(make('<h3>Fan Art Pack</h3>'))))
          .toEqual(['the heading "Fan Art Pack" (h3) stands under no picture'])
      })

      const beside: (keyof typeof KIND)[] = ['inPack', 'drawn']
      control('a credit with no picture under it, as the part of a bird of the Fan Art Pack was', beside, (inPack, drawn) => {
        // What the part held for such a bird before: the pack's heading and credit in the sentence's place.
        expect(planted(inPack, section => section.querySelector('.none').replaceWith(make(
          '<div class="fan-art"><h3>Fan Art Pack</h3> '
          + '<div class="fan-art-flavor">Illustrated by McKay Anderson (@geeksprout.gaming)</div></div>'))))
          .toEqual([
            'the text "Fan Art Pack Illustrated by McKay Anderson (@geeksprout.gaming)" (div.fan-art) stands under no picture',
            'the part has no picture and does not say that the bird has no fan art',
          ])
        // The same beside a picture, where the sentence is not owed: the credit is still under no picture.
        expect(planted(drawn, section => section.querySelector('.pictures').after(make(
          '<div class="fan-art"><h3>Fan Art Pack</h3> <div class="fan-art-flavor">Illustrated by Somebody</div></div>'))))
          .toEqual([
            'the text "Fan Art Pack Illustrated by Somebody" (div.fan-art) stands under no picture',
            'the pictures are not followed by the way to send a picture',
          ])
      })

      control('a caption among the pictures that has no picture\'s place over it', ['drawn'], drawn => {
        expect(planted(drawn, section => section.querySelector('.pictures').append(make(
          '<li><figure class="piece"><figcaption>By Jane Example</figcaption></figure></li>'))))
          .toEqual(['the credit "By Jane Example" does not stand under the place of a picture'])
        expect(planted(drawn, section => section.querySelector('.pictures')
          .append(make('<li><figcaption>By Jane Example</figcaption></li>'))))
          .toEqual(['the credit "By Jane Example" (figcaption) stands under no picture'])
      })

      control('a credit under a place that holds no picture, and under a picture the site does not have', ['drawn'], drawn => {
        // Robbie's drawing is the first picture of its part, before a player's picture of the bird where the site has one.
        const files = FILES[drawn.id]
        expect(files[0]).toBe(`assets/cards/birds-robbie/${drawn.id}.webp`)
        expect(planted(drawn, section => section.querySelector('.piece img').remove()))
          .toEqual([
            'the credit "Drawn by Robbie with the help from nightpool" stands under a place with no picture in it',
            `the part shows [${files.slice(1).join(', ')}] and the site has [${files.join(', ')}]`,
          ])
        const other = `assets/cards/birds-fanart/${drawn.id}.webp`
        expect(planted(drawn, section => section.querySelector('.piece img').setAttribute('src', other)))
          .toEqual([
            `the credit "Drawn by Robbie with the help from nightpool" stands under ${other}, which is no picture the site has`,
            `the part shows [${[other, ...files.slice(1)].join(', ')}] and the site has [${files.join(', ')}]`,
          ])
      })

      // The same under the picture a player sent, which is the last of its part.
      control('a player\'s credit under a place that holds no picture', ['sent'], sent => {
        const files = FILES[sent.id]
        expect(files.at(-1)).toBe(`assets/cards/birds-community/${sent.id}.webp`)
        const faults = planted(sent, section => section.querySelector('.pictures li:last-child img').remove())
        expect(faults.length).toBe(2)
        expect(faults[0]).toMatch(/^the credit "By .+" stands under a place with no picture in it$/)
        expect(faults[1]).toBe(`the part shows [${files.slice(0, -1).join(', ')}] and the site has [${files.join(', ')}]`)
      })

      control('a note with no picture under it', ['otherBeak', 'nothing'], (otherBeak, nothing) => {
        expect(planted(otherBeak, section => section.querySelector('.none').after(make(
          '<div class="fan-art-beak-note">The beak filter uses the regular card.</div>'))))
          .toEqual([
            'the text "The beak filter uses the regular card." (div.fan-art-beak-note) stands under no picture',
            'the sentence that the bird has no fan art is not followed by the way to send a picture',
          ])
        expect(planted(nothing, section => section.querySelector('h2').after('A word about the pictures')))
          .toEqual(['the text "A word about the pictures" stands under no picture'])
      })

      // The heading, the sentence, the link and the note are the four places of the part where words
      // stand without a picture. A credit that is written into one of them is under no picture too,
      // and the part's elements are then the ones of a part that is right.
      control('a credit or a small heading put into the heading, into the line of the link or into the note', beside, (inPack, drawn) => {
        const CREDIT = 'Illustrated by McKay Anderson (@geeksprout.gaming)'
        const credit = () => make(`<small class="credit">${CREDIT}</small>`)
        expect(planted(inPack, section => section.querySelector('h2').append(credit())))
          .toEqual([
            `the credit "${CREDIT}" (small.credit) stands in the part's heading, under no picture`,
            `the part's heading says "Fan art ${CREDIT}" and not "Fan art"`,
          ])
        expect(planted(inPack, section => section.querySelector('.submit').prepend(make('<h3>Fan Art Pack</h3>'), credit())))
          .toEqual([
            'the heading "Fan Art Pack" (h3) stands in the line of the link that sends a picture, under no picture',
            `the credit "${CREDIT}" (small.credit) stands in the line of the link that sends a picture, under no picture`,
          ])
        expect(planted(inPack, section => section.querySelector('.submit').prepend('Fan Art Pack: ')))
          .toEqual(['the text "Fan Art Pack:" stands in the line of the link that sends a picture, under no picture'])
        expect(planted(inPack, section => section.querySelector('.submit a').append(credit())))
          .toEqual([
            `the credit "${CREDIT}" (small.credit) stands in the line of the link that sends a picture, under no picture`,
            `the link that sends a picture says "Submit your art ${CREDIT}" and not "Submit your art"`,
          ])
        expect(planted(inPack, section => section.querySelector('.submit-note').append(credit())))
          .toEqual([
            `the credit "${CREDIT}" (small.credit) stands in the note about sending a picture, under no picture`,
            `the note about sending a picture says "${RULE.note.slice(0, 67)}…" and not "${RULE.note}"`,
          ])
        expect(planted(inPack, section => section.querySelector('.none').append(credit())))
          .toEqual([
            `the part says "${`No fan art for this bird yet. ${CREDIT}`.slice(0, 67)}…" where a bird without a picture says `
              + '"No fan art for this bird yet."',
            `the credit "${CREDIT}" (small.credit) stands in the sentence that the bird has no fan art, under no picture`,
          ])
        // The same beside a picture.
        expect(planted(drawn, section => section.querySelector('.submit-note').append(credit())).length).toBe(2)
      })

      control('other words in the heading, in the link or in the note: a credit in the place of one of them', ['inPack'], inPack => {
        const CREDIT = 'Fan Art Pack: illustrated by McKay Anderson (@geeksprout.gaming)'
        expect(planted(inPack, section => { section.querySelector('.submit-note').textContent = CREDIT }))
          .toEqual([`the note about sending a picture says "${CREDIT}" and not "${RULE.note}"`])
        expect(planted(inPack, section => { section.querySelector('h2').textContent = 'Fan Art Pack' }))
          .toEqual(['the part\'s heading says "Fan Art Pack" and not "Fan art"'])
        expect(planted(inPack, section => { section.querySelector('.submit a').textContent = CREDIT }))
          .toEqual([`the link that sends a picture says "${CREDIT}" and not "Submit your art"`])
        expect(planted(inPack, section => { section.querySelector('.submit-note').textContent = ' ' }))
          .toEqual(['the note about sending a picture has no words'])
      })

      // The part is everything its element draws. Its lines are in one section, and a credit that
      // the part draws beside that section is in the part all the same, under no picture.
      control('a credit after the part\'s lines, and a small heading with a credit before them', beside, (inPack, drawn) => {
        const CREDIT = 'Illustrated by McKay Anderson (@geeksprout.gaming)'
        const credit = () => make(`<p class="credit">${CREDIT}</p>`)
        const beside = 'stands beside the part\'s lines, under no picture'
        expect(planted(inPack, section => section.after(credit())))
          .toEqual([`the credit "${CREDIT}" (p.credit) ${beside}`])
        expect(planted(inPack, section => section.before(make('<h3>Fan Art Pack</h3>'), credit())))
          .toEqual([`the heading "Fan Art Pack" (h3) ${beside}`, `the credit "${CREDIT}" (p.credit) ${beside}`])
        // Both in a second section, and the credit as words written straight into the part.
        const second = () => make(`<section class="art"><h3>Fan Art Pack</h3><p>${CREDIT}</p></section>`)
        expect(planted(inPack, section => section.after(second())))
          .toEqual([`the text "Fan Art Pack ${CREDIT}" (section.art) ${beside}`, 'the part has more than one section of lines'])
        expect(planted(inPack, section => section.after(CREDIT)))
          .toEqual([`the text "${CREDIT}" ${beside}`])
        // Beside something that is put around the section.
        expect(planted(inPack, section => {
          const around = make('<div class="with-pack"></div>')
          section.replaceWith(around)
          around.append(section, credit())
        })).toEqual([`the credit "${CREDIT}" (p.credit) ${beside}`])
        // The same beside a picture: the credit is under none.
        expect(planted(drawn, section => section.after(credit())))
          .toEqual([`the credit "${CREDIT}" (p.credit) ${beside}`])
      })

      control('a bird without a picture whose part does not say so', ['nothing'], nothing => {
        expect(planted(nothing, section => section.querySelector('.none').remove()))
          .toEqual(['the part has no picture and does not say that the bird has no fan art'])
        expect(planted(nothing, section => { section.querySelector('.none').textContent = 'Nothing here.' }))
          .toEqual(['the part says "Nothing here." where a bird without a picture says "No fan art for this bird yet."'])
      })

      control('the sentence without the link after it', ['nothing'], nothing => {
        expect(planted(nothing, section => section.querySelector('.submit').remove()))
          .toEqual(['the part has no way to send a picture'])
        expect(planted(nothing, section => section.append(section.querySelector('.submit'))))
          .toEqual([
            'the sentence that the bird has no fan art is not followed by the way to send a picture',
            'the way to send a picture is not followed by the note about it',
          ])
        expect(planted(nothing, section => section.querySelector('.submit a').removeAttribute('href')))
          .toEqual(['the way to send a picture is not one link to the form', 'the link does not send a picture of this bird'])
      })

      control('the sentence beside a picture', ['drawn'], drawn => {
        expect(planted(drawn, section => section.querySelector('.pictures')
          .after(make('<p class="none">No fan art for this bird yet.</p>'))))
          .toEqual([
            'the part says that the bird has no fan art, and has a picture',
            'the pictures are not followed by the way to send a picture',
          ])
      })
    })
  })

  it('is the same whatever "Bird display" is set to', () => {
    const drawn = (assetPack: string, card: BirdCard) => {
      TestBed.resetTestingModule()
      configure(of(pack([WOODPECKER], [WIGEON])), assetPack)
      return show(card).innerHTML
    }
    for (const card of [WOODPECKER, REDSTART, BOOBY, WIGEON, byName('Kererū')]) {
      const silhouettes = drawn('silhouette', card)
      expect(silhouettes).toContain('Submit your art')
      for (const assetPack of ['robbie', 'plates', 'diffusion'])
        expect(drawn(assetPack, card)).withContext(`${card['Common name']} with ${assetPack}`).toBe(silhouettes)
    }
  })

  describe('the way to send a picture', () => {
    it('is a link to the form with the card filled in, which opens in a tab of its own and is told nothing of this page', () => {
      configure()
      const link = show(BOOBY).querySelector<HTMLAnchorElement>('.submit a')

      expect(link.getAttribute('href')).toBe(submitArtUrl('Abbott\'s Booby', 263))
      expect(link.target).toBe('_blank')
      expect(link.rel.split(' ')).toEqual(jasmine.arrayContaining(['noopener', 'noreferrer']))
      // The name says that it leaves the site, and begins with the words that are shown.
      expect(link.getAttribute('aria-label')).toBe('Submit your art (opens GitHub in a new tab)')
    })

    it('names the card in English whatever the visitor\'s language, so that it holds nothing of the visitor', () => {
      configure()
      const german: BirdCard = { ...WOODPECKER, 'Common name': 'Eichelspecht' }
      const el = show(german)
      const address = new URL(el.querySelector<HTMLAnchorElement>('.submit a').href)

      expect([...address.searchParams.keys()]).toEqual(['template', 'title', 'bird', 'card'])
      expect(address.searchParams.get('bird')).toBe('Acorn Woodpecker')
      expect(address.searchParams.get('title')).toBe('Bird art: Acorn Woodpecker')
      expect(address.href).not.toContain('Eichelspecht')
      // The picture's text is for the visitor, and names the bird as their card does.
      expect(el.querySelector<HTMLImageElement>('.piece img').alt).toBe('Eichelspecht, fan art by Robbie')
    })

    it('counts nothing when it is pressed', () => {
      configure(of(pack([WIGEON])))
      const el = show(WIGEON)
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a'))
      expect(links.length).toBe(3)

      for (const link of links) {
        // The press is heard by whatever listens on the link, and goes nowhere.
        link.addEventListener('click', event => event.preventDefault())
        link.click()
      }
      expect(sent).not.toHaveBeenCalled()
      expect(el.querySelector('[appAnalyticsEvent]')).toBeNull()
    })
  })

  describe('in the visitor\'s language', () => {
    const GERMAN = {
      'Fan art': { Translated: 'Fan-Kunst' },
      'No fan art for this bird yet.': { Translated: 'Noch keine Fan-Kunst für diesen Vogel.' },
      'Submit your art': { Translated: 'Reiche deine Kunst ein' },
      'opens GitHub in a new tab': { Translated: 'öffnet GitHub in einem neuen Tab' },
      'You need a GitHub account. The picture must be your own work and not made with AI.': { Translated: 'Du brauchst ein GitHub-Konto.' },
      'adapted to fit the card': { Translated: 'an die Karte angepasst' },
      [PICTURE_TEXT]: { Translated: '{artist} hat {bird} gemalt' },
      [ROBBIE_CREDIT]: { Translated: 'Von Robbie mit Hilfe von {name} gezeichnet' },
      [PLAYER_CREDIT]: { Translated: 'Von {artist}' },
      [PERMISSION_CREDIT]: { Translated: 'Das Bild gehört der Künstlerin oder dem Künstler und wird mit Erlaubnis gezeigt' },
    }

    it('takes every word from the Other sheet, also when it arrives after the part was drawn', () => {
      configure(of(pack([WOODPECKER])))
      const el = show(WOODPECKER)
      expect(el.querySelector('h2').textContent).toBe('Fan art')

      store.setState(state({ translatedContent: GERMAN, language: 'de' }))
      fixture.detectChanges()
      expect(el.querySelector('h2').textContent).toBe('Fan-Kunst')
      expect(Array.from(el.querySelectorAll('figcaption .by')).map(text))
        .toEqual(['Von Robbie mit Hilfe von nightpool gezeichnet', 'Von Jane Example'])
      expect(text(el.querySelector('figcaption .terms'))).toBe('CC BY 4.0 · an die Karte angepasst')
      expect(Array.from(el.querySelectorAll<HTMLImageElement>('.piece img')).map(picture => picture.alt))
        .toEqual(['Robbie hat Acorn Woodpecker gemalt', 'Jane Example hat Acorn Woodpecker gemalt'])
      expect(text(el.querySelector('.submit a'))).toBe('Reiche deine Kunst ein')
      expect(el.querySelector('.submit a').getAttribute('aria-label')).toBe('Reiche deine Kunst ein (öffnet GitHub in einem neuen Tab)')
      expect(el.querySelector('.submit-note').textContent).toBe('Du brauchst ein GitHub-Konto.')
      // The link is the card's, not the language's.
      expect(el.querySelector('.submit a').getAttribute('href')).toBe(submitArtUrl('Acorn Woodpecker', 2))

      expect(next(WIGEON).querySelector('.none').textContent).toBe('Noch keine Fan-Kunst für diesen Vogel.')
    })

    it('says in the visitor\'s language that a picture is used with its artist\'s permission', () => {
      configure(of(pack([WIGEON, { licence: 'Wingsearch-only' }])))
      const el = show(WIGEON)
      expect(text(el.querySelector('figcaption .terms .permission'))).toBe(PERMISSION_CREDIT)

      store.setState(state({ translatedContent: GERMAN, language: 'de' }))
      fixture.detectChanges()
      expect(text(el.querySelector('figcaption .terms')))
        .toBe('Das Bild gehört der Künstlerin oder dem Künstler und wird mit Erlaubnis gezeigt · an die Karte angepasst')
    })

    it('does not use a translation that has lost a name\'s place', () => {
      configure(of(pack([WOODPECKER])))
      store.setState(state({ translatedContent: {
        [ROBBIE_CREDIT]: { Translated: 'Von Robbie gezeichnet' },
        [PLAYER_CREDIT]: { Translated: 'Von einem Spieler' },
        [PICTURE_TEXT]: { Translated: 'Fan-Kunst' },
      } }))
      const el = show(WOODPECKER)

      expect(Array.from(el.querySelectorAll('figcaption .by')).map(text))
        .toEqual(['Drawn by Robbie with the help from nightpool', 'By Jane Example'])
      expect(el.querySelector<HTMLImageElement>('.piece img').alt).toBe('Acorn Woodpecker, fan art by Robbie')
    })
  })
})
