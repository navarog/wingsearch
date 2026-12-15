import { TestBed, ComponentFixture } from '@angular/core/testing'
import { ChangeDetectorRef, NO_ERRORS_SCHEMA, Type } from '@angular/core'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, of } from 'rxjs'
import { BirdCardDetailComponent, WHOLE_WITHIN } from './bird-card-detail.component'
import { CardPageHeadComponent } from '../card-page-head/card-page-head.component'
import { CardTilesComponent } from '../card-tiles/card-tiles.component'
import { PackBeakComponent } from '../pack-beak/pack-beak.component'
import { CardPageData } from '../card-page-dialog'
import { IconizePipe } from '../../iconize.pipe'
import { RulingSourcePipe } from '../../ruling-source.pipe'
import { SafePipe } from '../../safe.pipe'
import { TranslatePipe } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'
import { WORDS } from '../../words.directive'
import { PLATE_PACK, PlatePack } from '../../plates/plates.service'
import { CREDIT_WITHIN, PagePlates } from '../../page-plate/page-plates.service'
import { BIRD_SIDES, PART_SHEET_LOADER } from '../../bird-side/bird-side.service'
import { ANSWER_WITHIN as MAP_WITHIN, BirdSightings, BirdSightingsService } from '../../bird-sightings/bird-sightings.service'
import { fakeCommunityArt } from '../../fan-art/community-art.fake'
import { ANSWER_WITHIN, CommunityArtService } from '../../fan-art/community-art.service'
import { COMMUNITY_ART, CommunityArt } from '../../fan-art/fan-art'
import { FanArtComponent } from '../../fan-art/fan-art.component'
import { partFaults } from '../../fan-art/part-rule'
import { hasPlate } from '../../store/asset-packs'
import { fanArtBeakDiffers } from '../../store/fan-art'
import { CorrectionComponent } from '../../correction/correction.component'
import { TranslationNoteComponent } from '../../translation-note/translation-note.component'
import { initialState } from '../../store/app.reducer'
import { BirdCard } from '../../store/app.interfaces'

// Birds and hummingbird cards, as the app holds them.
const birds = initialState.birdCards as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// The page's own parts are under test: which of them a card gets, and in what order. The card itself,
// the tiles, the bonus cards, the bar and the Material parts are left unrendered; the pipes are real,
// because the texts are built out of them, and so are the page's head, which holds the card's name,
// the "Fan art" part (fan-art.spec.ts holds the rest of that part) and the line about the beak of a
// bird's Fan Art Pack card.
describe('BirdCardDetailComponent', () => {
  let fixture: ComponentFixture<BirdCardDetailComponent>
  let store: MockStore
  let http: HttpTestingController
  // The wish to leave the card, which is all the page does about closing: it closes nothing itself.
  let left: jasmine.Spy
  // What MAT_DIALOG_DATA hands the component; `open` fills it in before creating one.
  const data: CardPageData = { card: null }

  // `leave` is the way out a page is handed when it is not a card of the list's: the daily puzzle's.
  const open = (card: BirdCard, phone = false, leave?: (by?: Event) => void): HTMLElement => {
    data.card = card
    data.leave = leave
    fixture = TestBed.createComponent(BirdCardDetailComponent)
    fixture.detectChanges()
    if (phone) {
      // What the component does when the window is as narrow as a phone.
      fixture.componentInstance.phone = true
      fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck()
      fixture.detectChanges()
    }
    return fixture.nativeElement
  }

  // Whether the style sheet of the part about the bird can be had.
  let sheetArrives = true
  // Which birds have the part about the bird: the list the site ships, unless a spec hands the page a list of its own.
  let sides: Record<string, string> | null = null
  // What is known of a bird's map of recorded sightings: no bird has one, unless a spec says otherwise.
  let seenOf: (bird: string) => Observable<BirdSightings | null> = () => of(null)
  let seenAsked: string[] = []
  // The file of the players' pictures has answered, and holds none, unless a spec says otherwise.
  const NO_PICTURES: CommunityArt = { pictures: {} }
  // What a page that is about to show itself is told of the credit of its card's plate: that it is settled,
  // unless a spec says otherwise (`creditWait.and.callThrough()`). The files of the plates are not answered here.
  let creditWait: jasmine.Spy

  // `drawn` are parts of the page that a test wants drawn for real; every other one stays unrendered.
  // `players` is what the file answers a page with; with `null` the file is fetched, by the service itself.
  const configure = (
    pack?: PlatePack, assetPack = 'silhouette', drawn: Type<unknown>[] = [],
    players: Observable<CommunityArt | null> | null = of(NO_PICTURES),
  ) => {
    left = jasmine.createSpy('leave')
    TestBed.configureTestingModule({
      declarations: [
        BirdCardDetailComponent, CardPageHeadComponent, FanArtComponent, PackBeakComponent, IconizePipe, RulingSourcePipe, SafePipe,
        TranslatePipe, ...drawn, ...WORDS,
      ],
      providers: [
        provideMockStore({ initialState: { app: {
          bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en', assetPack,
        } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: WayBackService, useValue: { leave: left } },
        // The lookup the page's words go through.
        TranslatePipe,
        ...(players ? [{ provide: CommunityArtService, useValue: fakeCommunityArt(players) }] : []),
        ...(pack ? [{ provide: PLATE_PACK, useValue: pack }] : []),
        // The style sheet of the part about the bird is a file of the site, which the spec's page does not have.
        { provide: PART_SHEET_LOADER, useValue: () => of(sheetArrives) },
        ...(sides ? [{ provide: BIRD_SIDES, useValue: sides }] : []),
        // The maps of recorded sightings are files of the site too; bird-sightings.spec.ts holds the service.
        { provide: BirdSightingsService, useValue: { seenOf: (bird: string) => {
          seenAsked.push(bird)
          return seenOf(bird)
        } } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    http = TestBed.inject(HttpTestingController)
    creditWait = spyOn(TestBed.inject(PagePlates), 'settled').and.returnValue(of(true))
  }

  beforeEach(() => {
    sheetArrives = true
    sides = null
    seenOf = () => of(null)
    seenAsked = []
    configure()
  })

  // The page's parts in the order they stand in, each by the element or the class it is drawn with:
  // the head, then each of the two containers by its id, followed by what it holds under its title.
  // In the container "Card" the card has a column of its own, the rail; the column beside it is told
  // by the parts that stand in it.
  const named = (part: Element) => part.tagName.startsWith('APP-') ? part.tagName.toLowerCase() : part.className.split(' ')[0]
  const inBox = (box: Element) => Array.from(box.children).filter(part => !part.matches('h2.box-title'))
    .flatMap(part => !part.matches('.cols') ? [part]
      : Array.from(part.children).flatMap(column => column.matches('.rest') ? Array.from(column.children) : [column]))
    .map(named)
  const parts = (el: HTMLElement) => Array.from(el.querySelector('.sheet').children)
    .flatMap(part => part.matches('section.box') ? [part.id, ...inBox(part)] : [named(part)])
  // The parts of the page of a bird that has an appendix entry, rulings, a plate and no way to propose a part.
  const HEAD_AND_CARD = ['app-card-page-head', 'page-card', 'rail', 'in-words', 'how', 'rulings']
  const WHOLE_BIRD = [...HEAD_AND_CARD, 'page-bird', 'app-fan-art', 'app-page-plate']

  // The "Fan art" part used to hold what the Fan Art Pack adds to the card: a heading and the pack
  // card's credit, with no picture, because the site has none of the pack's. That is gone from the
  // page; a bird the site has no picture of says so there (reported by the site's owner, 6 Dec 2026).
  it('has nothing about the Fan Art Pack in the "Fan art" part of a bird that has a card in the pack', () => {
    const booby = byName('Abbott\'s Booby')
    expect(booby['Fan Art Pack?']).toBeTruthy()
    const el = open(booby)

    expect(el.querySelector('app-fan-art h2').textContent.trim()).toBe('Fan art')
    expect(el.querySelector('app-fan-art h3, app-fan-art .fan-art')).toBeNull()
    expect(el.querySelector('app-fan-art').textContent).not.toContain('Fan Art Pack')
    expect(el.querySelector('.sheet').textContent).not.toContain(booby['Fan Art flavor text'])
    expect(el.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')
    expect(partFaults(el.querySelector('app-fan-art'))).toEqual([])
  })

  it('shows nothing about the Fan Art Pack for a bird without a Fan Art card', () => {
    const el = open(byName('American Redstart'))

    expect(byName('American Redstart')['Fan Art Pack?']).toBeFalsy()
    expect(el.querySelector('.pack-beak')).toBeNull()
    // The part itself is there for every bird.
    expect(el.querySelector('app-fan-art h2').textContent.trim()).toBe('Fan art')
  })

  // The beak of the pack's card is a fact of a card and not of a picture. It stands where the page
  // tells the card's own facts: under the tiles of the card in words, in sight.
  it('shows both beak directions under the tiles of the card in words when the Fan Art card faces another way', () => {
    const el = open(byName('Abbott\'s Booby'))

    expect(Array.from(el.querySelector('.in-words').children).map(part => part.tagName.toLowerCase()))
      .toEqual(['h3', 'app-card-tiles', 'app-pack-beak'])
    expect(el.querySelector('.in-words').closest('.card-box .rest')).not.toBeNull()
    expect(el.querySelector('app-fan-art .direction')).toBeNull()
    const directions = el.querySelectorAll('.in-words > app-pack-beak .direction')
    expect(directions.length).toBe(2)
    expect(directions[0].textContent).toContain('Fan Art card')
    expect(directions[0].querySelector('img').getAttribute('alt')).toBe('beak_pointing_right')
    expect(directions[1].textContent).toContain('Regular card')
    expect(directions[1].querySelector('img').getAttribute('alt')).toBe('beak_pointing_left')
    expect(el.querySelector('.in-words > app-pack-beak .beak-label').textContent).toBe('Beak direction')
    expect(el.querySelector('.in-words > app-pack-beak .beak-note').textContent).toBe('The beak filter uses the regular card.')
    // On a phone too, where the card in words stands under the card.
    expect(open(byName('Abbott\'s Booby'), true).querySelectorAll('.in-words > app-card-tiles + app-pack-beak .direction').length).toBe(2)
  })

  it('writes out a beak that faces neither way', () => {
    const el = open(byName('Emu'))
    const fanArt = el.querySelectorAll('app-pack-beak .direction')[0]

    expect(fanArt.querySelector('img')).toBeNull()
    expect(fanArt.textContent).toContain('Neither')
  })

  it('leaves the beak out when both cards face the same way', () => {
    const grebe = byName('Great Crested Grebe')
    expect(grebe['Fan Art Pack?']).toBeTruthy()
    const el = open(grebe)

    expect(el.querySelector('.in-words > app-pack-beak')).not.toBeNull()
    expect(el.querySelector('.pack-beak')).toBeNull()
  })

  it('follows the dialog to the next bird when it is reused', () => {
    open(byName('American Redstart'))
    // What DisplayComponent does when an applink in the open dialog leads to another bird. The component
    // is OnPush (Angular 22's default), and in the app it is the click on that link that marks it dirty.
    fixture.componentInstance.data = { card: byName('Abbott\'s Booby') }
    fixture.componentInstance.initBonuses()
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck()
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('.pack-beak')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('app-fan-art .none')).not.toBeNull()
  })

  // The bar is left unrendered here, so what it is told is read from its element.
  it('tells the bar the card\'s name and nothing of where the card was opened from', () => {
    const el = open(byName('Bronzed Cowbird'))
    const bar = el.querySelector('app-card-page-bar') as HTMLElement & { name: string, fromQuestion?: boolean }

    expect(bar.name).toBe('Bronzed Cowbird')
    expect(bar.fromQuestion).toBeUndefined()
    expect((bar as HTMLElement & { wayBack?: unknown }).wayBack).toBeUndefined()
    // A ruling's link on the page leads to another bird: `DisplayComponent` hands the open page the card.
    fixture.componentInstance.showCard(byName('Brown-Headed Cowbird'))
    fixture.detectChanges()
    expect(bar.name).toBe('Brown-Headed Cowbird')
  })

  it('translates its labels through the Other sheet', () => {
    store.setState({ app: {
      bonusCards: [], birdCards: [], expansion: {}, language: 'en',
      translatedContent: { 'Beak direction': { Translated: 'translated label' }, 'Fan art': { Translated: 'translated heading' } },
    } })
    const el = open(byName('Abbott\'s Booby'))

    expect(el.querySelector('.pack-beak .beak-label').textContent.trim()).toBe('translated label')
    expect(el.querySelector('app-fan-art h2').textContent.trim()).toBe('translated heading')
  })

  describe('the parts of the page', () => {
    const headings = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('h1, h2, h3, h4')).map(h => `${h.tagName} ${h.textContent.trim()}`)

    it('has the head, then the container "Card" with the card, the card in words, the appendix entry and the rulings, '
      + 'then the container "Bird" with the fan art and the bird\'s plate, in that order', () => {
      const el = open(byName('Acorn Woodpecker'))

      // The bonus cards come from the store, which has none here; the bar stands above the sheet.
      // The plate is the site's own: the pack has one of this bird, and the page shows it whatever
      // is chosen for the cards (here nothing is), after everything the card says.
      expect(parts(el)).toEqual(['app-card-page-head', 'page-card', 'rail', 'in-words', 'how', 'rulings', 'page-bird', 'app-fan-art',
        'app-page-plate'])
      expect(parts(el)).toEqual(WHOLE_BIRD)
      expect(el.querySelector('.card-page > app-card-page-bar')).not.toBeNull()
      expect(el.querySelector('.card-page > app-card-page-bar + .sheet')).not.toBeNull()
      // The card has its column, with the links to the species under it, and what the card says stands in the column beside it.
      expect(Array.from(el.querySelector('.card-box > .cols').children).map(named)).toEqual(['rail', 'rest'])
      expect(el.querySelector('.rail .card-wrapper > .card-content > app-bird-card')).not.toBeNull()
      expect(el.querySelector('.rail .card-wrapper > .card-content + app-species-links')).not.toBeNull()
      // The rulings stand under the two columns, as wide as the container.
      expect(el.querySelector('.card-box > .rulings')).not.toBeNull()
    })

    // A container is a region of the page with a name: a section that its own heading labels. It can
    // take the focus, which a press on its button in the bar gives it, and Tab does not stop on it.
    it('draws each container as a section named by its heading, "Card" and "Bird", which can be given the focus', () => {
      const el = open(byName('Acorn Woodpecker'))
      const boxes = Array.from(el.querySelectorAll('.sheet > section'))

      expect(boxes.map(box => [box.id, box.className, box.getAttribute('aria-labelledby'), box.getAttribute('tabindex')])).toEqual([
        ['page-card', 'box card-box', 'page-card-title', '-1'], ['page-bird', 'box bird-box', 'page-bird-title', '-1'],
      ])
      expect(boxes.map(box => [box.firstElementChild.tagName, box.firstElementChild.id, box.firstElementChild.textContent.trim()]))
        .toEqual([['H2', 'page-card-title', 'Card'], ['H2', 'page-bird-title', 'Bird']])
      expect(el.querySelectorAll('.box-title').length).toBe(2)
    })

    // The card shows its power, and the page used to show it again in a box of its own under the
    // tiles. The box is gone: the part it stood in holds the appendix entry and nothing else.
    it('has no box for the power: the part under the name holds the appendix entry alone', () => {
      const woodpecker = byName('Acorn Woodpecker')
      expect(woodpecker['Power text'] && woodpecker.Note).toBeTruthy()
      const el = open(woodpecker)

      expect(el.querySelector('.power')).toBeNull()
      expect(Array.from(el.querySelector('.how').children).map(part => part.className)).toEqual(['note'])
      // Nothing of the power's words is left on the page beside the card (which is not drawn here)
      // and the tiles (not drawn here either), on a wide screen or on a phone.
      for (const page of [el, open(woodpecker, true)])
        expect(page.querySelector('.sheet').textContent).not.toContain('You may cache it on this bird.')
    })

    it('names the page after the card, in a heading that the headings below it follow in order', () => {
      const el = open(byName('Acorn Woodpecker'))

      expect(el.querySelector('h1').id).toBe('bird-dialog-title')
      expect(el.querySelector('h1').classList).not.toContain('visually-hidden')
      expect(el.querySelectorAll('h1').length).toBe(1)
      expect(el.querySelector('h1').closest('app-card-page-head')).not.toBeNull()
      expect(headings(el)).toEqual([
        'H1 Acorn Woodpecker',
        'H2 Card',
        'H3 The card in words',
        'H3 Appendix entry',
        'H3 Official rulings',
        'H3 Additional related rulings',
        'H4 Caching',
        'H4 Rerolling dice',
        'H4 Rerolling dice',
        'H2 Bird',
        'H2 Fan art',
      ])
      // The last heading of the page stands over a picture.
      expect(el.querySelectorAll('app-fan-art h2 + .pictures .piece img').length).toBe(1)
    })

    // What the card says in words stands open under its heading, beside the card on a wide screen:
    // a label over every value. No fold is over it, and nothing has to be opened to read it.
    it('has what the card says open under its heading beside the card on a wide screen, with no fold over it', () => {
      const el = open(byName('Acorn Woodpecker'))

      const words = el.querySelector('.card-box .rest > .in-words')
      expect(Array.from(words.children).map(part => part.tagName.toLowerCase())).toEqual(['h3', 'app-card-tiles', 'app-pack-beak'])
      expect(words.querySelector('h3').textContent.trim()).toBe('The card in words')
      expect(words.closest('details')).toBeNull()
      expect(el.querySelector('details, summary')).toBeNull()
      expect(el.querySelector('.head app-card-tiles')).toBeNull()
      expect(el.querySelectorAll('app-card-tiles').length).toBe(1)
    })

    it('has what the card says open under its heading on a phone too, where the head names the card as well', () => {
      const el = open(byName('Acorn Woodpecker'), true)

      const words = el.querySelector('.card-box .rest > .in-words')
      expect(Array.from(words.children).map(part => part.tagName.toLowerCase())).toEqual(['h3', 'app-card-tiles', 'app-pack-beak'])
      expect(words.querySelector('h3').textContent.trim()).toBe('The card in words')
      expect(words.closest('details')).toBeNull()
      // The one fold of a phone's page is the related rulings'.
      expect(Array.from(el.querySelectorAll('details')).map(fold => fold.className)).toEqual(['related'])
      expect(el.querySelector('.head app-card-tiles')).toBeNull()
      expect(el.querySelectorAll('app-card-tiles').length).toBe(1)
      // The heading is the page's name at every width, and the dialog's name: it is hidden from nobody.
      expect(el.querySelector('h1').classList).not.toContain('visually-hidden')
      expect(el.querySelector('h1').textContent).toBe('Acorn Woodpecker')
    })

    it('folds the related rulings under their heading and their number on a phone, and the card\'s own stay open', () => {
      const woodpecker = byName('Acorn Woodpecker')
      const el = open(woodpecker, true)

      const fold = el.querySelector<HTMLDetailsElement>('.rulings > details.related')
      expect(fold.open).toBe(false)
      // The line is the heading the part always had, and how many rulings are under it: no new word.
      expect(fold.querySelector('summary').textContent.trim()).toBe('Additional related rulings (3)')
      expect(fold.querySelector('summary > h3').textContent).toBe('Additional related rulings')
      expect(fold.querySelectorAll('.rules .ruling').length).toBe(woodpecker.additionalRulings.length)
      // The card's own rulings are not in the fold, and no ruling is drawn twice.
      expect(el.querySelectorAll('.rulings > .rules .ruling').length).toBe(woodpecker.rulings.length)
      expect(el.querySelectorAll('.rulings .ruling').length).toBe(woodpecker.rulings.length + woodpecker.additionalRulings.length)
      expect(headings(el).filter(heading => heading.startsWith('H3'))).toEqual([
        'H3 The card in words', 'H3 Appendix entry', 'H3 Official rulings', 'H3 Additional related rulings',
      ])
      expect(headings(el).filter(heading => heading.startsWith('H2'))).toEqual(['H2 Card', 'H2 Bird', 'H2 Fan art'])

      // A bird with no ruling of its own: the fold is the whole part, under the other heading.
      const related = birds.find(card => !card.rulings?.length && card.additionalRulings?.length === 2)
      const only = open(related, true)
      expect(only.querySelector('.rulings > details.related summary').textContent.trim()).toBe('Related rulings (2)')
      expect(only.querySelectorAll('.rulings > *').length).toBe(1)

      // On a wide screen no ruling is folded.
      const wide = open(woodpecker)
      expect(wide.querySelector('.rulings details')).toBeNull()
      expect(wide.querySelectorAll('.rulings > .rules').length).toBe(2)
      expect(wide.querySelectorAll('.rulings > h3').length).toBe(2)
    })

    it('leaves out a part the card has nothing for, heading and all', () => {
      // A power and no appendix entry: the power is on the card and in the card in words, and the
      // part the appendix entry would stand in is not there at all.
      const bluebird = byName('Amazon Kingfisher')
      expect(bluebird['Power text'] && !bluebird.Note).toBe(true)
      const noNote = open(bluebird)
      expect(parts(noNote)).not.toContain('how')
      expect(noNote.querySelector('.note')).toBeNull()

      // Neither a power nor an appendix entry.
      const swan = byName('Trumpeter Swan')
      expect(swan['Power text'] || swan.Note).toBeFalsy()
      expect(parts(open(swan))).not.toContain('how')

      for (const card of [bluebird, swan, byName('Acorn Woodpecker'), byName('Amethyst Woodstar'), ...birds.slice(0, 60)]) {
        const page = open(card)
        expect(Array.from(page.querySelectorAll('h1, h2, h3, h4')).filter(h => !h.textContent.trim())).toEqual([])
        expect(!!page.querySelector('.rulings')).toBe(!!(card.rulings?.length || card.additionalRulings?.length))
        expect(!!page.querySelector('.rulings h3')).toBe(!!page.querySelector('.rulings .ruling'))
        // The fan art is the one part every card has: a picture with its credit, or the sentence that there is none.
        expect(page.querySelectorAll('.sheet > .bird-box > app-fan-art h2').length).toBe(1)
        expect(page.querySelectorAll('app-fan-art').length).toBe(1)
        expect(partFaults(page.querySelector('app-fan-art'))).withContext(card['Common name']).toEqual([])
        expect(!!page.querySelector('app-fan-art .none')).toBe(!page.querySelector('app-fan-art .piece'))
        expect(!!page.querySelector('.in-words .pack-beak')).withContext(card['Common name']).toBe(fanArtBeakDiffers(card))
        // A bird's page has the card in words under its heading, and a hummingbird's has neither.
        expect(!!page.querySelector('.in-words > h3')).withContext(card['Common name']).toBe(card.CardType === 'Bird')
        expect(!!page.querySelector('.note')).toBe(!!card.Note)
        // The two containers are on every page, each under its title, and neither is empty.
        expect(Array.from(page.querySelectorAll('.sheet > section')).map(box => box.id)).toEqual(['page-card', 'page-bird'])
        for (const box of Array.from(page.querySelectorAll('.sheet > section')))
          expect(box.children.length).withContext(card['Common name']).toBeGreaterThan(1)
      }
    })

    it('gives a hummingbird card its card and its name, and no numbers it does not print', () => {
      const woodstar = byName('Amethyst Woodstar')
      expect(woodstar.CardType).toBe('Hummingbird')
      const el = open(woodstar)

      // The site has a plate of this hummingbird, which is the page's last part. The card has its
      // container to itself: a hummingbird card has nothing to say in words.
      expect(parts(el)).toEqual(['app-card-page-head', 'page-card', 'rail', 'page-bird', 'app-fan-art', 'app-page-plate'])
      expect(el.querySelector('.card-content > app-hummingbird-card')).not.toBeNull()
      expect(el.querySelector('app-bird-card')).toBeNull()
      expect(el.querySelector('app-card-tiles')).toBeNull()
      expect(el.querySelector('.in-words')).toBeNull()
      expect(headings(el)).toEqual(['H1 Amethyst Woodstar', 'H2 Card', 'H2 Bird', 'H2 Fan art'])
      expect(el.querySelector('.sheet').classList).toContain('hummingbird')
      // On a phone there is nothing to fold either.
      expect(open(woodstar, true).querySelector('details')).toBeNull()
      expect(open(woodstar, true).querySelector('app-card-tiles')).toBeNull()
    })

    it('heads a general ruling with its own heading, and the card\'s own rulings with none', () => {
      const el = open(byName('Acorn Woodpecker'))
      const [own, general] = Array.from(el.querySelectorAll('.rulings .rules'))

      expect(own.querySelectorAll('.ruling').length).toBe(1)
      expect(own.querySelector('h3, h4')).toBeNull()
      expect(general.querySelectorAll('.ruling').length).toBe(3)
      // Under the heading of the rulings, which is under the heading of the container.
      expect(general.querySelectorAll('.ruling > h4').length).toBe(3)
      // Where it was published stays in the ruling, after its text: in the last part of it, which
      // keeps the source's icon and the mark of the note on one line.
      expect(el.querySelectorAll('.ruling > .marks:last-child > a[aria-label^="Ruling source: "]').length).toBe(4)
    })

    // A ruling's text is the site's summary of an answer, and the note beside it says so
    // (ruling-note.component.spec.ts has what it says, and of which ruling). Here: that no ruling
    // of any card is drawn without it, and that each note is handed the ruling it stands beside.
    it('puts the note beside every ruling of every bird and hummingbird card, after the source', () => {
      let rulings = 0
      let cards = 0
      for (const card of birds) {
        const shown = [...(card.rulings ?? []), ...(card.additionalRulings ?? [])]
        if (!shown.length) continue
        const drawn = Array.from(open(card).querySelectorAll<HTMLElement>('.rulings .ruling'))
        const beside = drawn.map(ruling => {
          const marks = Array.from(ruling.querySelectorAll(':scope > .marks > *'))
          // The source's control, then the note, and no second note anywhere in the ruling.
          return marks.length === 2 && marks[0].matches('a[aria-label^="Ruling source: "]')
            && marks[1].matches('app-ruling-note') && ruling.querySelectorAll('app-ruling-note').length === 1
            ? (marks[1] as unknown as { ruling: unknown }).ruling : null
        })
        expect(beside.length).withContext(card['Common name']).toBe(shown.length)
        expect(beside.every((ruling, index) => ruling === shown[index])).withContext(card['Common name']).toBe(true)
        rulings += drawn.length
        cards++
        fixture.destroy()
      }
      // Every card that has a ruling was looked at: the cards and the rulings the card data has.
      expect(cards).toBe(birds.filter(card => card.rulings?.length || card.additionalRulings?.length).length)
      expect(rulings).toBe(birds.reduce((sum, card) => sum + (card.rulings?.length ?? 0) + (card.additionalRulings?.length ?? 0), 0))
      expect(cards).toBeGreaterThan(600)
    })

    it('puts the note beside the rulings in the fold of a phone too', () => {
      const woodpecker = byName('Acorn Woodpecker')
      const el = open(woodpecker, true)
      const folded = Array.from(el.querySelectorAll('.rulings > details.related .ruling'))

      expect(folded.length).toBe(woodpecker.additionalRulings.length)
      expect(folded.map(ruling => (ruling.querySelector(':scope > .marks > app-ruling-note') as unknown as { ruling: unknown })?.ruling))
        .toEqual(woodpecker.additionalRulings)
      expect(el.querySelectorAll('.rulings .ruling app-ruling-note').length)
        .toBe(woodpecker.rulings.length + woodpecker.additionalRulings.length)
    })

    it('never sets more columns than there are rulings', () => {
      const el = open(byName('Acorn Woodpecker'))
      const [own, general] = Array.from(el.querySelectorAll<HTMLElement>('.rulings .rules'))

      expect(own.style.columnCount).toBe('1')
      expect(own.classList).toContain('alone')
      expect(general.style.columnCount).toBe('3')

      const vulture = open(byName('Turkey Vulture'))
      expect(Array.from(vulture.querySelectorAll<HTMLElement>('.rulings .rules')).map(rules => rules.style.columnCount)).toEqual(['3', '3'])
    })

    it('makes the card anew for the next card, so that nothing of the last one stays on it', () => {
      const el = open(byName('Belted Kingfisher'))
      const first = el.querySelector('app-bird-card')

      fixture.componentInstance.showCard(byName('Common Moorhen'))
      fixture.detectChanges()
      expect(el.querySelector('app-bird-card')).not.toBe(first)
      expect(el.querySelectorAll('app-bird-card').length).toBe(1)
      expect(el.querySelector('h1').textContent).toBe('Common Moorhen')

      // And the same card again leaves it alone.
      const second = el.querySelector('app-bird-card')
      fixture.componentInstance.showCard(byName('Common Moorhen'))
      fixture.detectChanges()
      expect(el.querySelector('app-bird-card')).toBe(second)
    })

    it('tells the bar whether the name is English, because the bar sets it in capitals', () => {
      const bar = (el: HTMLElement) => el.querySelector('app-card-page-bar') as unknown as { english: boolean }
      const el = open({ ...byName('Acorn Woodpecker'), translated: ['Common name'] })
      expect(bar(el).english).toBe(false)

      fixture.componentInstance.showCard(byName('Common Moorhen'))
      fixture.detectChanges()
      expect(bar(el).english).toBe(true)
    })

    it('takes its words from the Other sheet when it arrives after the page was drawn', () => {
      for (const phone of [false, true]) {
        store.setState({ app: { bonusCards: [], birdCards: [], expansion: {}, language: 'en', translatedContent: {} } })
        const el = open(byName('Acorn Woodpecker'), phone)
        expect(el.querySelector('.in-words > h3').textContent.trim()).toBe('The card in words')
        expect(el.querySelector('#page-card-title').textContent.trim()).toBe('Card')
        store.setState({ app: {
          bonusCards: [], birdCards: [], expansion: {}, language: 'de',
          translatedContent: { 'The card in words': { Translated: 'Die Karte in Worten' }, Card: { Translated: 'Karte' } },
        } })
        fixture.detectChanges()

        const of = phone ? 'a phone' : 'a wide screen'
        expect(el.querySelector('.in-words > h3').textContent.trim()).withContext(of).toBe('Die Karte in Worten')
        expect(el.querySelector('#page-card-title').textContent.trim()).withContext(of).toBe('Karte')
        // A title the language lacks is English, and says so.
        expect(el.querySelector('#page-bird-title').textContent.trim()).withContext(of).toBe('Bird')
        expect(el.querySelector('#page-bird-title').getAttribute('lang')).withContext(of).toBe('en')
        expect(el.querySelector('#page-card-title').hasAttribute('lang')).withContext(of).toBe(false)
      }
    })
  })

  // The note on a card's texts that are not a printed edition's (translation-note.component.spec.ts
  // has what it says). Here: which cards have it, where it stands, and what "Show the English text"
  // does to the page. The cards are the site's own with a made-up German laid over them, as
  // `setLanguage` leaves a card.
  describe('the note on texts that are not a printed edition\'s', () => {
    const inGerman = () =>
      store.setState({ app: { bonusCards: [], birdCards: [], expansion: {}, language: 'de', translatedContent: {} } })
    const note = (el: HTMLElement) =>
      el.querySelector('app-translation-note') as unknown as HTMLElement & { card: BirdCard, english: boolean }
    const cuckoo = byName('Common Cuckoo')
    // The usual card: printed name, power and flavor text, and an appendix entry by a machine.
    const mixed = {
      ...cuckoo, 'Common name': 'Kuckuck', 'Power text': 'Legt dieser Vogel 1 [egg] …', Note: '[star]-Nester zählen als [bowl].',
      translated: ['Common name', 'Power text', 'Note'], m: ['Note'],
    } as BirdCard
    const printed = { ...mixed, m: undefined } as BirdCard

    it('is on no card that is printed throughout, in English or in another language', () => {
      for (const card of [cuckoo, printed, byName('Amethyst Woodstar')]) {
        const el = open(card)
        expect(note(el)).withContext(card['Common name']).toBeNull()
        expect(el.querySelector('.sheet').hasAttribute('data-names')).toBeFalse()
        fixture.destroy()
      }
      // The part under the name is what it was: the appendix entry alone.
      expect(Array.from(open(printed).querySelector('.how').children).map(part => part.className)).toEqual(['note'])
    })

    it('stands at the end of what the card says, after the appendix entry, and nothing is added to the card', () => {
      const asPrinted = parts(open(printed))
      fixture.destroy()
      const el = open(mixed)
      // The note is no part of its own: the page has the parts it has for the same card printed
      // throughout. The last of them is the bird's plate, which the site has of this bird and
      // shows after everything the card says, whatever is chosen for the cards (here nothing is).
      expect(parts(el)).toEqual(WHOLE_BIRD)
      expect(parts(el)).toEqual(asPrinted)
      const how = Array.from(el.querySelector('.how').children)
      expect(how.map(part => part.tagName === 'DIV' ? part.className : part.tagName.toLowerCase()))
        .toEqual(['note', 'app-translation-note'])
      expect(el.querySelectorAll('app-translation-note').length).toBe(1)
      expect(note(el).card).toBe(mixed)
      expect(note(el).english).toBeFalse()
      // The card's wrapper holds what it held: the card, and the species links under it.
      const wrapped = Array.from(el.querySelector('.card-wrapper').children)
      expect(wrapped.map(part => part.tagName.toLowerCase() + (part.className ? '.' + part.className : '')))
        .toEqual(['div.card-content', 'app-species-links'])
      expect(el.querySelector('.card-content').children.length).toBe(1)
    })

    it('has the part under the name to itself on a card without an appendix entry', () => {
      const weaver = byName('Baya Weaver')
      expect(weaver.Note).toBeFalsy()
      const el = open({
        ...weaver, 'Flavor text': 'Dieser Vogel webt viele Nester.', translated: ['Flavor text'], c: { 'Flavor text': 'Vogelfreunde' },
      } as BirdCard)
      expect(parts(el)).toContain('how')
      expect(Array.from(el.querySelector('.how').children).map(part => part.tagName.toLowerCase())).toEqual(['app-translation-note'])
      expect(el.querySelector('.note')).toBeNull()
    })

    it('has the part beside the card to itself on a hummingbird\'s page, which has no appendix entry and no card in words', () => {
      const woodstar = {
        ...byName('Amethyst Woodstar'), 'Common name': 'Amethystkolibri', translated: ['Common name'], c: { 'Common name': 'Wikidata' },
      } as BirdCard
      const asPrinted = parts(open(byName('Amethyst Woodstar')))
      fixture.destroy()
      const el = open(woodstar)
      // The note is the one thing beside the card, where a bird's page has its appendix entry. Every
      // other part is what the page has without it, and the site's plate of this hummingbird is the last.
      expect(parts(el)).toEqual(['app-card-page-head', 'page-card', 'rail', 'how', 'page-bird', 'app-fan-art', 'app-page-plate'])
      expect(parts(el).filter(part => part !== 'how')).toEqual(asPrinted)
      expect(Array.from(el.querySelector('.card-box .rest').children).map(named)).toEqual(['how'])
      expect(Array.from(el.querySelector('.how').children).map(part => part.tagName.toLowerCase())).toEqual(['app-translation-note'])
      // Nothing is added to the head: the kind of card, its name and the bird's own.
      expect(Array.from(el.querySelector('app-card-page-head').children).map(part => part.tagName.toLowerCase()))
        .toEqual(['p', 'h1', 'p'])
      expect(note(el).card).toBe(woodstar)
    })

    it('shows the named texts in English in place when asked, says that they are English, and leaves the printed ones', () => {
      inGerman()
      const el = open(mixed)
      const name = () => el.querySelector<HTMLElement>('h1.name')
      const entry = () => el.querySelector<HTMLElement>('.how .note > div')
      expect(entry().textContent).toContain('-Nester zählen als')
      expect(entry().getAttribute('lang')).toBeNull()

      fixture.componentInstance.showEnglish(true)
      fixture.detectChanges()
      expect(entry().textContent).toContain('nests count as')
      expect(entry().getAttribute('lang')).toBe('en')
      expect(entry().getAttribute('dir')).toBe('ltr')
      // The printed name stays, and is not said to be English.
      expect(name().textContent).toBe('Kuckuck')
      expect(name().getAttribute('lang')).toBeNull()
      // The card is handed the same texts, and the note still the card as the language has it.
      const card = el.querySelector('app-bird-card') as unknown as { card: BirdCard }
      expect(card.card.Note).toBe(cuckoo.Note)
      expect(card.card['Power text']).toBe(mixed['Power text'])
      expect(card.card.translated).toEqual(['Common name', 'Power text'])
      expect(note(el).card).toBe(mixed)
      expect(note(el).english).toBeTrue()

      fixture.componentInstance.showEnglish(false)
      fixture.detectChanges()
      expect(entry().textContent).toContain('-Nester zählen als')
      expect(entry().getAttribute('lang')).toBeNull()
      expect(note(el).english).toBeFalse()
      expect((el.querySelector('app-bird-card') as unknown as { card: BirdCard }).card).toBe(mixed)
    })

    it('keeps the card component it has when the English texts are shown: the card is the same card', () => {
      const el = open(mixed)
      const before = el.querySelector('app-bird-card')
      fixture.componentInstance.showEnglish(true)
      fixture.detectChanges()
      expect(el.querySelector('app-bird-card')).toBe(before)
    })

    it('shows the next card as the language has it, and that card again when its language file arrives', () => {
      inGerman()
      const el = open(mixed)
      fixture.componentInstance.showEnglish(true)
      fixture.detectChanges()
      const other = {
        ...byName('Baya Weaver'), 'Flavor text': 'Webt viele Nester.', translated: ['Flavor text'], m: ['Flavor text'],
      } as BirdCard
      fixture.componentInstance.showCard(other)
      fixture.detectChanges()
      expect(note(el).card).toBe(other)
      expect(note(el).english).toBeFalse()
      expect((el.querySelector('app-bird-card') as unknown as { card: BirdCard }).card).toBe(other)
      // The same card, made anew by the store: the English texts are not kept over its new ones.
      fixture.componentInstance.showEnglish(true)
      const again = { ...other, 'Flavor text': 'Webt sehr viele Nester.' } as BirdCard
      fixture.componentInstance.showCard(again)
      fixture.detectChanges()
      expect(note(el).english).toBeFalse()
      expect((el.querySelector('app-bird-card') as unknown as { card: BirdCard }).card).toBe(again)
    })

    it('says on the sheet which texts the open note names, for the tint, and nothing once it is closed', () => {
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [TranslationNoteComponent, CorrectionComponent])
      const el = open({ ...mixed, m: ['Common name', 'Note'] } as BirdCard)
      document.body.appendChild(el)
      const sheet = el.querySelector('.sheet')
      expect(sheet.hasAttribute('data-names')).toBeFalse()
      el.querySelector<HTMLButtonElement>('app-translation-note .mark').click()
      fixture.detectChanges()
      expect(sheet.getAttribute('data-names')).toBe('name note')
      el.querySelector<HTMLButtonElement>('app-translation-note .mark').click()
      fixture.detectChanges()
      expect(sheet.hasAttribute('data-names')).toBeFalse()
      el.remove()
    })
  })

  // With the tiles drawn for real: the power in words is theirs, and the page has it nowhere else.
  describe('the power in words', () => {
    const POWER = 'WHEN ACTIVATED: Gain 1 from the birdfeeder, if available. You may cache it on this bird.'
    const said = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()

    beforeEach(() => {
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [CardTilesComponent])
    })

    for (const phone of [false, true]) {
      it(`stands once on the page beside the card, the last tile of the card in words, which is open, on ${
        phone ? 'a phone' : 'a wide screen'}`, () => {
        const el = open(byName('Acorn Woodpecker'), phone)
        const words = el.querySelector('.card-box .rest > .in-words')
        const rows = Array.from(words.querySelectorAll('.tiles > div'))

        // Nothing has to be opened for it.
        expect(words.closest('details')).toBeNull()
        // After the eight tiles of the card's values, under a label that names its colour; after the
        // tiles comes the line about the beak of the pack's card, which this bird has none of.
        expect(rows.length).toBe(9)
        expect(rows[8]).toBe(words.querySelector('.tiles').lastElementChild)
        expect(said(rows[8].querySelector('dt'))).toBe('brown power')
        expect(said(rows[8].querySelector('dd'))).toBe(POWER)
        expect(rows[8].closest('app-card-tiles').nextElementSibling).toBe(words.lastElementChild)
        expect(said(words.lastElementChild)).toBe('')
        // Once: the card is not drawn in this spec, so this is everything the page says beside it.
        expect(el.querySelectorAll('.power').length).toBe(1)
        expect(said(el.querySelector('.sheet')).split('You may cache it on this bird.').length - 1).toBe(1)
        expect(el.querySelector('.how .power')).toBeNull()
      })
    }

    it('follows the page to the next card, and is left out for a bird that has no power', () => {
      const el = open(byName('Acorn Woodpecker'))
      const row = () => el.querySelector('.in-words .tiles > .power')

      fixture.componentInstance.showCard(byName('Abbott\'s Booby'))
      fixture.detectChanges()
      expect(said(row().querySelector('dd')))
        .toBe('WHEN PLAYED: Draw 3 bonus cards, then discard 2. You may discard bonus cards you did not draw this turn.')
      expect(el.querySelectorAll('.power').length).toBe(1)

      fixture.componentInstance.showCard(byName('Trumpeter Swan'))
      fixture.detectChanges()
      expect(row()).toBeNull()
      expect(el.querySelectorAll('.in-words .tiles > div').length).toBe(8)
    })

    it('says the kind of the power in the reader\'s language when the language file arrives after the page was drawn', () => {
      const el = open(byName('Acorn Woodpecker'))
      store.setState({ app: {
        bonusCards: [], birdCards: [], expansion: {}, language: 'de',
        translatedContent: { 'WHEN ACTIVATED': { Translated: 'Bei Aktivierung' } },
      } })
      fixture.detectChanges()

      expect(el.querySelector('.in-words .power .kind').textContent).toBe('Bei Aktivierung: ')
    })
  })

  describe('shown when it is whole', () => {
    // A symbol is a file of its own. Here none arrives by itself: what the test browser makes of the
    // addresses is kept from the page, and the spec says when a picture has come, or has failed.
    const quiet = (event: Event) => {
      if (event.isTrusted && event.target instanceof HTMLImageElement)
        event.stopImmediatePropagation()
    }
    const pictures = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLImageElement>('.sheet img'))
    const frames = async (count: number) => {
      for (let i = 0; i < count; i++)
        await new Promise(done => requestAnimationFrame(done))
    }
    // The page as it is drawn: whether it still holds its content back.
    const held = (el: HTMLElement) => {
      fixture.detectChanges()
      return el.querySelector('.card-page').classList.contains('arriving')
    }
    // Whether it is shown within some frames. The page's own limit is on a clock that stands still here.
    const whole = async (el: HTMLElement) => {
      for (let i = 0; i < 30 && held(el); i++)
        await frames(1)
      return !held(el)
    }
    // The fonts, which are here unless a spec says otherwise: those of the test page are not waited for.
    let fonts: jasmine.Spy

    beforeEach(() => {
      // With the tiles drawn for real: the power in words is their last tile, and its symbols are
      // symbols of the sheet like any other.
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [CardTilesComponent])
      spyOnProperty(HTMLImageElement.prototype, 'complete', 'get').and.returnValue(false)
      fonts = spyOnProperty(document, 'fonts', 'get').and.returnValue({ ready: Promise.resolve() } as unknown as FontFaceSet)
      document.addEventListener('load', quiet, true)
      document.addEventListener('error', quiet, true)
      jasmine.clock().install()
    })

    afterEach(() => {
      jasmine.clock().uninstall()
      document.removeEventListener('load', quiet, true)
      document.removeEventListener('error', quiet, true)
    })

    it('holds what the sheet has back until every symbol in it has arrived', async () => {
      const el = open(byName('Acorn Woodpecker'))
      const symbols = pictures(el)

      // The head's line, the tiles, the power under them and the appendix entry are written with symbols.
      expect(symbols.length).toBeGreaterThan(1)
      expect(held(el)).toBe(true)
      expect(el.querySelector('.sheet').getAttribute('aria-busy')).toBe('true')
      // Laid out all the same: the fonts are asked for by a text that has its place.
      expect(el.querySelector('h1').textContent).toBe('Acorn Woodpecker')

      // All but one have come: still held, however many frames pass.
      symbols.slice(1).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)

      symbols[0].dispatchEvent(new Event('load'))
      expect(await whole(el)).toBe(true)
      expect(el.querySelector('.sheet').hasAttribute('aria-busy')).toBe(false)
    })

    it('holds it back until the fonts are here as well', async () => {
      let fontsHere: () => void
      const ready = new Promise<void>(done => fontsHere = done)
      fonts.and.returnValue({ ready } as unknown as FontFaceSet)
      const el = open(byName('Acorn Woodpecker'))

      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)

      fontsHere()
      expect(await whole(el)).toBe(true)
    })

    it('counts a symbol that fails as arrived', async () => {
      const el = open(byName('Acorn Woodpecker'))

      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('error')))
      expect(await whole(el)).toBe(true)
    })

    it('shows what it has when a symbol does not arrive in time', () => {
      const el = open(byName('Acorn Woodpecker'))

      jasmine.clock().tick(WHOLE_WITHIN - 1)
      expect(held(el)).toBe(true)
      jasmine.clock().tick(1)
      expect(held(el)).toBe(false)
    })

    it('holds the next card back anew', async () => {
      const el = open(byName('Acorn Woodpecker'))
      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)

      fixture.componentInstance.showCard(byName('Turkey Vulture'))
      expect(held(el)).toBe(true)
      expect(el.querySelector('h1').textContent).toBe('Turkey Vulture')
      await frames(4)
      expect(held(el)).toBe(true)

      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
    })

    it('does not show the next card for the symbols or the time of a card that was left before it was whole', async () => {
      const el = open(byName('Acorn Woodpecker'))
      const first = pictures(el)
      jasmine.clock().tick(1000)

      fixture.componentInstance.showCard(byName('Turkey Vulture'))
      expect(held(el)).toBe(true)

      first.forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)
      // The first card's time is up, the second card's is not.
      jasmine.clock().tick(WHOLE_WITHIN - 1)
      expect(held(el)).toBe(true)
      jasmine.clock().tick(1)
      expect(held(el)).toBe(false)
    })

    // The power in words is the last tile under "The card in words", which stands open on the page.
    // Its symbols are symbols of the sheet like any other: the page waits for them too, so that the
    // tile is whole when the page is shown.
    it('waits for the symbols of the power\'s tile too, in the card in words that stands open', async () => {
      const el = open(byName('Acorn Woodpecker'))
      const words = el.querySelector('.in-words')
      const row = Array.from(words.querySelectorAll<HTMLImageElement>('.tiles > .power img'))
      expect(words.closest('details')).toBeNull()
      expect(row.length).toBeGreaterThan(0)

      // Everything but the row's symbols has come: still held, however many frames pass.
      pictures(el).filter(symbol => !row.includes(symbol)).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)

      row.forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
    })

    // The head's line has the mark of the card's set, a picture like the symbols: it is in the sheet,
    // and the page waits for it as for them.
    it('waits for the mark of the card\'s set in the head, as for every other symbol', async () => {
      const el = open(byName('Acorn Woodpecker'))
      const marks = Array.from(el.querySelectorAll<HTMLImageElement>('app-card-page-head img.mark'))
      expect(marks.length).toBe(1)

      pictures(el).filter(picture => !marks.includes(picture)).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)
      marks.forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
    })

    // A press on a button of the bar's pair: the page brings that container's head up to the bar's
    // lower edge and gives the container the focus, and the button of the container that has reached
    // the bar is the marked one. The page scrolls in a box of its own here, as it does in its dialog.
    describe('a press on the bar\'s pair', () => {
      const scrolling = async () => {
        const el = open(byName('Acorn Woodpecker'))
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        const page = el.querySelector<HTMLElement>('.card-page')
        page.style.height = '240px'
        return { el, page }
      }
      const top = (page: HTMLElement, box: string) =>
        page.querySelector(box).getBoundingClientRect().top - page.querySelector('.page-bar').getBoundingClientRect().bottom
      const pressed = (el: HTMLElement, part: 'card' | 'bird') => {
        fixture.componentInstance.jump(part)
        fixture.detectChanges()
        return (el.querySelector('app-card-page-bar') as HTMLElement & { at: string | null }).at
      }

      it('brings the container "Bird" up to the bar, gives it the focus and marks its button', async () => {
        const { el, page } = await scrolling()
        expect(page.scrollTop).toBe(0)
        expect(top(page, '.bird-box')).toBeGreaterThan(8)

        expect(pressed(el, 'bird')).toBe('bird')
        expect(Math.abs(top(page, '.bird-box'))).toBeLessThan(1)
        expect(page.scrollTop).toBeGreaterThan(0)
        expect(document.activeElement).toBe(page.querySelector('#page-bird'))
        expect(fixture.componentInstance.at()).toBe('bird')
      })

      it('brings the container "Card" up to the bar from below it as well, and marks that button and no longer the other', async () => {
        const { el, page } = await scrolling()
        pressed(el, 'bird')

        expect(pressed(el, 'card')).toBe('card')
        expect(Math.abs(top(page, '.card-box'))).toBeLessThan(1)
        expect(document.activeElement).toBe(page.querySelector('#page-card'))
        expect(fixture.componentInstance.at()).toBe('card')
      })

      it('unmarks both buttons when the page is scrolled back to its head, and marks them as the page is scrolled', async () => {
        const { el, page } = await scrolling()
        const at = () => {
          fixture.detectChanges()
          return (el.querySelector('app-card-page-bar') as HTMLElement & { at: string | null }).at
        }
        pressed(el, 'bird')
        const bird = page.scrollTop

        // By the visitor's own scrolling: the page hears it and marks what has reached the bar.
        page.scrollTop = 0
        await frames(3)
        expect(at()).toBeNull()

        page.scrollTop = bird - 40
        await frames(3)
        expect(at()).toBe('card')

        page.scrollTop = bird
        await frames(3)
        expect(at()).toBe('bird')
      })

      it('hides nothing of the page: both containers and the head are in the page whichever was asked for', async () => {
        const { el } = await scrolling()
        pressed(el, 'bird')

        expect(parts(el)).toEqual(WHOLE_BIRD)
        for (const part of Array.from(el.querySelectorAll<HTMLElement>('.sheet > *')))
          expect(getComputedStyle(part).display === 'none' || part.hidden).withContext(part.className).toBe(false)
      })
    })

    // On a card's own address the page is opened with the English card, and the store hands the same
    // card over again, in the visitor's language, when the language file has arrived.
    describe('when its card comes again, in the visitor\'s language', () => {
      const german = (card: BirdCard): BirdCard =>
        ({ ...card, 'Common name': 'Eichelspecht', 'Power text': `${card['Power text']} [seed]` })

      it('is not taken away once it is shown, and its words change where they stand', async () => {
        const el = open(byName('Acorn Woodpecker'))
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)

        fixture.componentInstance.showCard(german(byName('Acorn Woodpecker')))
        expect(held(el)).toBe(false)
        expect(el.querySelector('h1').textContent).toBe('Eichelspecht')
        // Its new words have a symbol that has not arrived: it is not waited for, now or later.
        expect(pictures(el).length).toBeGreaterThan(0)
        await frames(4)
        expect(held(el)).toBe(false)
        jasmine.clock().tick(WHOLE_WITHIN)
        expect(held(el)).toBe(false)
      })

      it('is held within the limit it began with while it is not shown yet: a card has one limit', () => {
        const el = open(byName('Acorn Woodpecker'))
        jasmine.clock().tick(WHOLE_WITHIN - 500)

        fixture.componentInstance.showCard(german(byName('Acorn Woodpecker')))
        expect(held(el)).toBe(true)
        jasmine.clock().tick(499)
        expect(held(el)).toBe(true)
        jasmine.clock().tick(1)
        expect(held(el)).toBe(false)
      })

      it('waits, while it is not shown yet, for the symbols of its new words and not for those of the words it had', async () => {
        const el = open(byName('Acorn Woodpecker'))
        const english = pictures(el)

        fixture.componentInstance.showCard(german(byName('Acorn Woodpecker')))
        expect(held(el)).toBe(true)
        const added = pictures(el).filter(symbol => !english.includes(symbol))
        expect(added.length).toBeGreaterThan(0)

        // The symbols the English words had: those that are still in the page have come, the others
        // are gone with their words and will never say so.
        english.forEach(symbol => symbol.dispatchEvent(new Event('load')))
        await frames(4)
        expect(held(el)).toBe(true)

        added.forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
      })

      it('is held anew, with a limit of its own, when the card after it is another', () => {
        const el = open(byName('Acorn Woodpecker'))
        jasmine.clock().tick(WHOLE_WITHIN)
        expect(held(el)).toBe(false)

        fixture.componentInstance.showCard(german(byName('Acorn Woodpecker')))
        fixture.componentInstance.showCard(byName('Turkey Vulture'))
        expect(held(el)).toBe(true)
        jasmine.clock().tick(WHOLE_WITHIN - 1)
        expect(held(el)).toBe(true)
        jasmine.clock().tick(1)
        expect(held(el)).toBe(false)
      })
    })

    // What is not shown cannot keep the keyboard focus: the browser hands it to the document, where the
    // keys that scroll the page do nothing.
    describe('the keyboard focus, when the page moves to another card', () => {
      let container: HTMLElement
      let back: HTMLButtonElement
      let link: HTMLAnchorElement

      // The page inside a dialog's container, which is what has the focus when a page opens;
      // "Back" in the bar, which is not rendered here; and a link in the sheet.
      const inDialog = (el: HTMLElement) => {
        container = document.createElement('mat-dialog-container')
        container.tabIndex = -1
        el.parentNode.insertBefore(container, el)
        container.appendChild(el)
        back = document.createElement('button')
        back.className = 'back'
        el.querySelector('app-card-page-bar').appendChild(back)
        link = document.createElement('a')
        link.href = '#'
        el.querySelector('.sheet').appendChild(link)
      }
      const shownWith = async (card: BirdCard) => {
        const el = open(card)
        inDialog(el)
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        return el
      }
      const next = async (el: HTMLElement, card: BirdCard) => {
        fixture.componentInstance.showCard(card)
        expect(held(el)).toBe(true)
        return el
      }

      afterEach(() => container?.remove())

      it('is with the dialog while the next card is held back, and returns to what had it when the page is shown', async () => {
        const el = await shownWith(byName('Acorn Woodpecker'))
        link.focus()
        expect(document.activeElement).toBe(link)

        await next(el, byName('Turkey Vulture'))
        expect(document.activeElement).toBe(container)

        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(document.activeElement).toBe(link)
      })

      it('stays with the dialog when what had it is no longer in the page', async () => {
        const el = await shownWith(byName('Acorn Woodpecker'))
        link.focus()
        expect(document.activeElement).toBe(link)

        await next(el, byName('Turkey Vulture'))
        expect(document.activeElement).toBe(container)
        link.remove()

        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(document.activeElement).toBe(container)
      })

      it('is left where the visitor has moved it while the next card was held back', async () => {
        const el = await shownWith(byName('Acorn Woodpecker'))
        link.focus()

        await next(el, byName('Turkey Vulture'))
        back.focus()

        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(document.activeElement).toBe(back)
      })

      // The bar is not held back, so "Back" is shown all the while and keeps the focus it has.
      it('stays on "Back" in the bar, which is never held back', async () => {
        const el = await shownWith(byName('Acorn Woodpecker'))
        back.focus()

        await next(el, byName('Turkey Vulture'))
        expect(document.activeElement).toBe(back)
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(document.activeElement).toBe(back)
      })

      // A container that a press on the bar's pair gave the focus is a part of the sheet, and is held
      // back with it: the focus is with the dialog meanwhile, and the container has it again when the page is shown.
      it('returns to a container of the page that had it, when the next card is shown', async () => {
        const el = await shownWith(byName('Acorn Woodpecker'))
        const bird = el.querySelector<HTMLElement>('#page-bird')
        bird.focus()
        expect(document.activeElement).toBe(bird)

        await next(el, byName('Turkey Vulture'))
        expect(document.activeElement).toBe(container)
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(document.activeElement).toBe(bird)
      })

      it('is left alone when it is outside the page', async () => {
        const el = await shownWith(byName('Acorn Woodpecker'))
        const outside = document.createElement('button')
        container.parentNode.appendChild(outside)
        outside.focus()

        await next(el, byName('Turkey Vulture'))
        expect(document.activeElement).toBe(outside)
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(document.activeElement).toBe(outside)
        outside.remove()
      })
    })

    // The sign is left unrendered here: what it is told is read from its element. It is in the page
    // exactly while the sheet is held back; when it speaks is its own (card-page-sign.component.spec.ts).
    describe('the sign of a page that waits', () => {
      const sign = (el: HTMLElement) => el.querySelector('app-card-page-sign') as HTMLElement & { name: string }

      it('is in the page with the card\'s name while the sheet is held back, and gone when the page is shown', async () => {
        const el = open(byName('Acorn Woodpecker'))
        expect(held(el)).toBe(true)
        expect(el.querySelectorAll('app-card-page-sign').length).toBe(1)
        expect(sign(el).name).toBe('Acorn Woodpecker')
        // Beside the page, not in it: it lies over the page and takes no room in what scrolls.
        expect(sign(el).closest('.card-page')).toBeNull()

        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(sign(el)).toBeNull()
      })

      // The sign draws the name too, so it is told what the bar is told: whether the name is the
      // English one, on a card the language's file has no name for.
      it('is told whether the name is English, as the bar is', () => {
        const told = (el: HTMLElement) => (sign(el) as unknown as { english: boolean }).english
        const el = open({ ...byName('Acorn Woodpecker'), translated: ['Common name'] })
        expect(held(el)).toBe(true)
        expect(told(el)).toBe(false)

        fixture.componentInstance.showCard(byName('Common Moorhen'))
        fixture.detectChanges()
        expect(held(el)).toBe(true)
        expect(told(el)).toBe(true)
      })

      // The sign is placed in the page's own box, so that box is a positioned one while the sign is
      // there. Left positioned on a page that is shown, a phone's browser drew the edges of the
      // card's pictures a shade off, with nothing in another place.
      it('is placed in the page\'s box, which is a positioned box only while the sheet is held back', async () => {
        const el = open(byName('Acorn Woodpecker'))
        expect(held(el)).toBe(true)
        expect(getComputedStyle(el).position).toBe('relative')

        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(getComputedStyle(el).position).toBe('static')

        fixture.componentInstance.showCard(byName('Turkey Vulture'))
        expect(held(el)).toBe(true)
        expect(getComputedStyle(el).position).toBe('relative')
      })

      it('is there again, with the next card\'s name, while the next card is held back', async () => {
        const el = open(byName('Acorn Woodpecker'))
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)

        fixture.componentInstance.showCard(byName('Turkey Vulture'))
        expect(held(el)).toBe(true)
        expect(sign(el).name).toBe('Turkey Vulture')
        pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
        expect(await whole(el)).toBe(true)
        expect(sign(el)).toBeNull()
      })

      it('goes when the page gives up waiting', () => {
        const el = open(byName('Acorn Woodpecker'))
        expect(sign(el)).not.toBeNull()
        jasmine.clock().tick(WHOLE_WITHIN)
        expect(held(el)).toBe(false)
        expect(sign(el)).toBeNull()
      })
    })

    it('does not wait for the plate\'s picture, whose place is held', async () => {
      const el = open(byName('Acorn Woodpecker'))
      const plate = document.createElement('app-page-plate')
      plate.appendChild(document.createElement('img'))
      el.querySelector('.sheet').appendChild(plate)

      // Asked anew, with the plate's picture in the sheet and not arrived.
      fixture.componentInstance.showCard(byName('Turkey Vulture'))
      expect(held(el)).toBe(true)
      pictures(el).filter(picture => !picture.closest('app-page-plate')).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
    })

    it('does not wait for a picture of the fan art, whose place is held', async () => {
      const el = open(byName('Acorn Woodpecker'))
      // Robbie has drawn this bird, and the picture is asked for only when it comes near the screen.
      const art = Array.from(el.querySelectorAll<HTMLImageElement>('app-fan-art .piece img'))
      expect(art.length).toBe(1)
      expect(art[0].getAttribute('loading')).toBe('lazy')

      pictures(el).filter(picture => !art.includes(picture)).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
    })

    it('waits for the symbols of the Fan Art Pack card\'s beak, as for every other symbol', async () => {
      const el = open(byName('Abbott\'s Booby'))
      const beaks = Array.from(el.querySelectorAll<HTMLImageElement>('.in-words app-pack-beak img'))
      expect(beaks.length).toBe(2)

      pictures(el).filter(picture => !beaks.includes(picture)).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)
      beaks.forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
    })

    // Which pictures players have sent is in a file that is fetched when the first page of a visit
    // opens. The fan art is drawn from it, so a page shown before it has answered could change in sight.
    // What the held page holds meanwhile is the part without a player's picture, which says so.
    it('holds it back until the file of the players\' pictures has answered, and then says what the bird has', async () => {
      const players = new Subject<CommunityArt | null>()
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [], players)
      const el = open(byName('Kererū'))

      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)
      expect(partFaults(el.querySelector('app-fan-art'))).toEqual([])

      players.next(NO_PICTURES)
      expect(await whole(el)).toBe(true)
      expect(el.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')
    })

    it('counts a players\' file that cannot be fetched as an answer, and gives one that never answers up at the same limit', async () => {
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [], of(null))
      const failed = open(byName('Kererū'))
      pictures(failed).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(failed)).toBe(true)
      // No picture to show, so the part says so: it is never a heading over the link alone.
      expect(failed.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')

      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [], new Subject<CommunityArt | null>())
      const silent = open(byName('Kererū'))
      pictures(silent).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(silent)).toBe(true)
      jasmine.clock().tick(WHOLE_WITHIN)
      expect(held(silent)).toBe(false)
      expect(silent.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')
    })

    // One request for the file serves the whole visit. Without a limit of its own, a request that
    // does not answer held every card of the visit for the page's three seconds.
    it('does not hold a later card of the visit for a players\' file that has had its time and has not answered', async () => {
      // One length, so that the first page of a visit is not shown sooner for the file.
      expect(ANSWER_WITHIN).toBe(WHOLE_WITHIN)
      jasmine.clock().mockDate()
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [], null)
      const el = open(byName('Kererū'))
      const request = http.expectOne(COMMUNITY_ART)
      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)
      jasmine.clock().tick(WHOLE_WITHIN)
      expect(held(el)).toBe(false)

      // A bird that has no fan art.
      fixture.componentInstance.showCard(byName('Chiloé Wigeon'))
      expect(held(el)).toBe(true)
      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      // No more time than a timer of no length takes.
      jasmine.clock().tick(1)
      expect(await whole(el)).toBe(true)
      http.expectNone(COMMUNITY_ART)
      expect(el.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')

      // The request went on, and the part shows what it brought: a picture of this bird.
      expect(request.cancelled).toBe(false)
      const wigeon = byName('Chiloé Wigeon')
      request.flush({ pictures: { [wigeon.id]: {
        bird: wigeon['Common name'], scientific: wigeon['Scientific name'], name: 'Jane Example', licence: 'CC-BY-4.0',
        date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64),
      } } })
      fixture.detectChanges()
      expect(held(el)).toBe(false)
      expect(el.querySelector('app-fan-art .none')).toBeNull()
      expect(el.querySelector('app-fan-art .piece img').getAttribute('src')).toBe(`assets/cards/birds-community/${wigeon.id}.webp`)
      expect(partFaults(el.querySelector('app-fan-art'))).toEqual([])
    })

    it('asks for the players\' file again on the next card when it could not be fetched, and that card says what it brought', async () => {
      TestBed.resetTestingModule()
      configure(undefined, 'silhouette', [], null)
      const el = open(byName('Kererū'))
      http.expectOne(COMMUNITY_ART).flush('', { status: 503, statusText: 'Service Unavailable' })
      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      expect(await whole(el)).toBe(true)
      expect(el.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')

      // The page moves to another card and is not made again, and neither is the part.
      fixture.componentInstance.showCard(byName('Chiloé Wigeon'))
      expect(held(el)).toBe(true)
      pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))
      await frames(4)
      expect(held(el)).toBe(true)
      http.expectOne(COMMUNITY_ART).flush(NO_PICTURES)
      expect(await whole(el)).toBe(true)
      expect(el.querySelector('app-fan-art .none').textContent).toBe('No fan art for this bird yet.')
    })

    // The credit of a card's plate is in a file that is asked for with the first plate of a visit. A page that is
    // shown with its credit holds no room for it; one that had to be shown without it says so, and the stylesheet
    // holds the credit's room on it (e2e/credits-gap.spec.ts measures both).
    describe('the credit of the card\'s plate', () => {
      // A stand-in pack of two plates, a bird's and a hummingbird card's, whose pictures are drawn whole.
      const STAND_IN: PlatePack = {
        cards: { 2: true, 2000: true },
        picture: id => `assets/cards/birds/${id}.webp`,
        credits: 'stand-in/plates.json',
      }
      const CREDITS = { plates: {
        2: {
          artist: 'A. Painter', work: 'Birds of a Stand-in Land', year: '1850',
          source: 'Wikimedia Commons', page: 'https://commons.wikimedia.org/wiki/File:Stand-in.jpg', ground: 'artist',
        },
        2000: {
          artist: 'B. Engraver', year: 'c. 1800', source: 'Wikimedia Commons',
          page: 'https://commons.wikimedia.org/wiki/File:Stand-in_2.jpg', ground: 'before-1870',
        },
      } }
      const woodpecker = birds.find(card => card.id === 2)
      const hummingbird = birds.find(card => card.id === 2000)
      const late = (el: HTMLElement) => el.querySelector('.card-page').classList.contains('credit-late')
      const arrive = (el: HTMLElement) => pictures(el).forEach(symbol => symbol.dispatchEvent(new Event('load')))

      beforeEach(() => {
        TestBed.resetTestingModule()
        configure(STAND_IN)
        creditWait.and.callThrough()
      })

      it('is waited for: the page is held back until the credit is here, and does not say that the credit was late', async () => {
        const el = open(woodpecker)
        arrive(el)
        await frames(4)
        expect(held(el)).toBe(true)
        expect(late(el)).toBe(false)

        http.expectOne('stand-in/plates.json').flush(CREDITS)
        expect(await whole(el)).toBe(true)
        expect(el.querySelector('.card-page').classList).toContain('with-plate')
        expect(late(el)).toBe(false)
      })

      it('counts as settled when its file cannot be fetched: the page is shown without the plate\'s place', async () => {
        const el = open(woodpecker)
        arrive(el)
        http.expectOne('stand-in/plates.json').flush('', { status: 503, statusText: 'Service Unavailable' })
        expect(await whole(el)).toBe(true)
        expect(el.querySelector('app-page-plate')).toBeNull()
        expect(el.querySelector('.card-page').classList).not.toContain('with-plate')
        expect(late(el)).toBe(false)
      })

      it('is given up at the page\'s limit: the page is shown without it, says that the credit was late, and goes on saying so '
        + 'when the credit is there', async () => {
        const el = open(woodpecker)
        arrive(el)
        await frames(4)
        expect(held(el)).toBe(true)
        jasmine.clock().tick(WHOLE_WITHIN - 1)
        expect(held(el)).toBe(true)
        expect(late(el)).toBe(false)
        jasmine.clock().tick(1)
        expect(held(el)).toBe(false)
        expect(late(el)).toBe(true)
        expect(el.querySelector('app-page-plate')).not.toBeNull()

        http.expectOne('stand-in/plates.json').flush(CREDITS)
        fixture.detectChanges()
        expect(held(el)).toBe(false)
        expect(late(el)).toBe(true)
      })

      // One request for the file serves the whole visit. Without a limit of its own, a request that
      // does not answer would hold every card of the visit for the page's three seconds.
      it('does not hold a later card of the visit for a file that has had its time, and says of each card anew whether its credit '
        + 'was late', async () => {
        // One length, so that the first page of a visit is not shown sooner for the file.
        expect(CREDIT_WITHIN).toBe(WHOLE_WITHIN)
        jasmine.clock().mockDate()
        const el = open(woodpecker)
        const request = http.expectOne('stand-in/plates.json')
        arrive(el)
        await frames(4)
        expect(held(el)).toBe(true)
        jasmine.clock().tick(WHOLE_WITHIN)
        expect(held(el)).toBe(false)
        expect(late(el)).toBe(true)

        // The next card, whose credit is in the same file: held back anew, with nothing said of its credit yet.
        fixture.componentInstance.showCard(hummingbird)
        expect(held(el)).toBe(true)
        expect(late(el)).toBe(false)
        arrive(el)
        // No more time than a timer of no length takes.
        jasmine.clock().tick(1)
        expect(await whole(el)).toBe(true)
        expect(late(el)).toBe(true)
        http.expectNone('stand-in/plates.json')

        // The request went on. The page that is open stays as it is, and the card after it has its credit when it is shown.
        expect(request.cancelled).toBe(false)
        request.flush(CREDITS)
        fixture.detectChanges()
        expect(late(el)).toBe(true)
        fixture.componentInstance.showCard(woodpecker)
        expect(held(el)).toBe(true)
        arrive(el)
        expect(await whole(el)).toBe(true)
        expect(late(el)).toBe(false)
      })

      it('is not waited for on the page of a card the site has no plate for', async () => {
        const booby = byName('Abbott\'s Booby')
        const el = open(booby)
        arrive(el)
        expect(await whole(el)).toBe(true)
        expect(late(el)).toBe(false)
        http.expectNone(request => /plates/.test(request.url))
      })

      it('is not waited for again when the card comes again in the visitor\'s language once the page is shown', async () => {
        const el = open(woodpecker)
        arrive(el)
        jasmine.clock().tick(WHOLE_WITHIN)
        expect(held(el)).toBe(false)
        expect(late(el)).toBe(true)
        // The same card, as the language's file has it: the page is not taken away, and what it says of its credit stays.
        fixture.componentInstance.showCard({ ...woodpecker })
        expect(held(el)).toBe(false)
        expect(late(el)).toBe(true)
      })
    })
  })

  describe('the page\'s background', () => {
    // A click as a browser reports it: the press, the release, and the click itself on the nearest
    // element that holds both, which for a drag across the sheet's edge is the page.
    const click = (target: Element, pressed: Element = target, released: Element = target) => {
      pressed.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      released.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }

    it('asks to leave the card on a click beside the sheet', () => {
      const el = open(byName('Acorn Woodpecker'))
      click(el.querySelector('.card-page'))
      expect(left).toHaveBeenCalledTimes(1)
    })

    it('does nothing on a click in the sheet', () => {
      const el = open(byName('Acorn Woodpecker'))
      click(el.querySelector('.note'))
      expect(left).not.toHaveBeenCalled()
    })

    it('does nothing when a selection of text is dragged out of the sheet and let go beside it', () => {
      const el = open(byName('Acorn Woodpecker'))
      click(el.querySelector('.card-page'), el.querySelector('.note'), el.querySelector('.card-page'))
      expect(left).not.toHaveBeenCalled()
    })

    it('does nothing when a selection is begun beside the sheet and let go on the text', () => {
      const el = open(byName('Acorn Woodpecker'))
      click(el.querySelector('.card-page'), el.querySelector('.card-page'), el.querySelector('.note'))
      expect(left).not.toHaveBeenCalled()
      // And the next plain click beside the sheet still leaves the card.
      click(el.querySelector('.card-page'))
      expect(left).toHaveBeenCalledTimes(1)
    })

    // A box behind a small "i" of the part about the bird lies over the page, and a press beside it
    // closes it, which the browser sees to. Where the press lands beside the sheet it is not also a
    // press that closes the page.
    it('does nothing on a click beside the sheet that closes an open box of the part about the bird', () => {
      const el = open(byName('Acorn Woodpecker'))
      const box = document.createElement('div')
      box.setAttribute('popover', '')
      el.querySelector('.sheet').appendChild(box)
      if (typeof box.showPopover !== 'function')
        return pending('this browser does not know such boxes')
      box.showPopover()
      click(el.querySelector('.card-page'))
      expect(left).not.toHaveBeenCalled()

      box.hidePopover()
      click(el.querySelector('.card-page'))
      expect(left).toHaveBeenCalledTimes(1)
    })
  })

  // The page closes nothing itself. Its bar tells it that "Back" was pressed, and it asks to leave
  // the card, as for a click beside the sheet: a card of the list's by WayBackService, which goes
  // where the browser's Back goes, and a page that was opened another way by the way out it was handed.
  describe('leaving the card', () => {
    // The bar is left unrendered here: its `left` is told to the page as an event of its element.
    const backPressed = (el: HTMLElement, detail = 1) => {
      const press = new MouseEvent('left', { detail })
      el.querySelector('app-card-page-bar').dispatchEvent(press)
      return press
    }
    const besideTheSheet = (el: HTMLElement) => {
      const page = el.querySelector('.card-page')
      page.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      page.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      const click = new MouseEvent('click', { bubbles: true })
      page.dispatchEvent(click)
      return click
    }

    it('asks to leave the card when the bar says "Back" was pressed, and hands the press on', () => {
      const el = open(byName('Acorn Woodpecker'))
      const press = backPressed(el)

      expect(left).toHaveBeenCalledOnceWith(press)
      // The second press of a double press is handed on as it is: whether it is a wish of its own
      // is WayBackService's to say.
      const second = backPressed(el, 2)
      expect(left.calls.mostRecent().args[0]).toBe(second)
    })

    it('hands the click beside the sheet on as well', () => {
      const el = open(byName('Acorn Woodpecker'))
      const click = besideTheSheet(el)

      expect(left).toHaveBeenCalledOnceWith(click)
    })

    // The daily puzzle opens the page over itself: no address names the card, so there is no step
    // of the list's to take, and the puzzle hands the page its own way out.
    it('is left by the way out it was handed, and not as a card of the list\'s, when it was handed one', () => {
      const handed = jasmine.createSpy('the puzzle\'s way out')
      const el = open(byName('Acorn Woodpecker'), false, handed)

      const press = backPressed(el)
      expect(handed).toHaveBeenCalledOnceWith(press)
      const click = besideTheSheet(el)
      expect(handed.calls.mostRecent().args[0]).toBe(click)
      expect(handed).toHaveBeenCalledTimes(2)
      expect(left).not.toHaveBeenCalled()

      // The next card of the same page keeps the way out it was opened with.
      fixture.componentInstance.showCard(byName('Turkey Vulture'))
      fixture.detectChanges()
      backPressed(el)
      expect(handed).toHaveBeenCalledTimes(3)
      expect(left).not.toHaveBeenCalled()
    })
  })

  // The bar's pair, "Card" and "Bird", leads to the page's two containers. The bar is left
  // unrendered here: what it is told is read from its element, and what it tells the page is an event of it.
  describe('the pair in the bar', () => {
    const bar = (el: HTMLElement) => el.querySelector('app-card-page-bar') as HTMLElement & { pair: boolean, at: string | null }

    it('is on a bird\'s page, with neither button marked when the page opens', () => {
      const el = open(byName('Acorn Woodpecker'))

      expect(bar(el).pair).toBe(true)
      expect(bar(el).at).toBeNull()
      expect(fixture.componentInstance.at()).toBeNull()
      expect(el.querySelector('.sheet').classList).toContain('paired')
      // On a phone as well.
      const phone = open(byName('Acorn Woodpecker'), true)
      expect(bar(phone).pair).toBe(true)
      expect(bar(phone).at).toBeNull()
    })

    it('is not on a hummingbird\'s page', () => {
      const el = open(byName('Amethyst Woodstar'))

      expect(bar(el).pair).toBe(false)
      expect(bar(el).at).toBeNull()
      expect(el.querySelector('.sheet').classList).not.toContain('paired')
    })

    it('follows the page from a hummingbird to a bird and back, and is unmarked again on each card', () => {
      const el = open(byName('Amethyst Woodstar'))
      fixture.componentInstance.showCard(byName('Acorn Woodpecker'))
      fixture.detectChanges()
      expect(bar(el).pair).toBe(true)

      fixture.componentInstance.at.set('bird')
      fixture.detectChanges()
      expect(bar(el).at).toBe('bird')
      fixture.componentInstance.showCard(byName('Turkey Vulture'))
      fixture.detectChanges()
      expect(bar(el).at).toBeNull()

      fixture.componentInstance.showCard(byName('Amethyst Woodstar'))
      fixture.detectChanges()
      expect(bar(el).pair).toBe(false)
    })

    it('leaves nothing: a press on a button of the pair is no wish to leave the card', () => {
      const el = open(byName('Acorn Woodpecker'))
      bar(el).dispatchEvent(new CustomEvent('jump', { detail: 'bird' }))
      expect(left).not.toHaveBeenCalled()
    })
  })

  describe('the plate', () => {
    const STAND_IN: PlatePack = {
      cards: { 2: true, 2000: true },
      picture: id => `assets/cards/birds/${id}.webp`,
      credits: 'stand-in/plates.json',
    }
    const SCAN = 'https://commons.wikimedia.org/wiki/File:Stand-in'
    const CREDITS = { plates: {
      2: {
        artist: 'A. Painter', work: 'Birds of a Stand-in Land', year: '1850',
        source: 'Wikimedia Commons', page: `${SCAN}.jpg`, ground: 'artist',
      },
      2000: { artist: 'B. Engraver', year: 'c. 1800', source: 'Wikimedia Commons', page: `${SCAN}_2.jpg`, ground: 'before-1870' },
    } }

    // The pack the site ships, and a bird it has no plate for: the spec's own, because a bird of the
    // data that has none today can get one tomorrow. It is a whole row of the card data under an id
    // and a name that no card has.
    it('is left out where the site has none, and nothing is asked for', () => {
      const bare: BirdCard = { ...birds[0], id: 900001, 'Common name': 'A bird that no pack has' }
      expect(birds.some(card => card.id === bare.id)).toBeFalse()
      expect(hasPlate(bare.id)).toBeFalse()
      const el = open(bare)

      expect(el.querySelector('app-page-plate')).toBeNull()
      expect(el.querySelector('.card-page').classList).not.toContain('with-plate')
      http.expectNone(request => /plates|plate-boxes/.test(request.url))
    })

    // The pack the site ships, a bird it has a plate for, and a visitor who chose nothing: the
    // cards are painted with silhouettes, and the page has the plate's place and asks for its credit.
    it('is on the page of a bird the site has a plate for, for a visitor who chose nothing as "Bird display"', () => {
      const woodpecker = byName('Acorn Woodpecker')
      expect(hasPlate(woodpecker.id)).toBeTrue()
      const el = open(woodpecker)

      expect(el.querySelector('.sheet > .bird-box > app-page-plate')).not.toBeNull()
      expect(el.querySelectorAll('app-page-plate').length).toBe(1)
      expect(el.querySelector('.card-page').classList).toContain('with-plate')
      http.expectOne('assets/data/plates.json')
      http.expectOne('assets/data/plate-boxes.json')
    })

    // The choice of "Bird display" is about the cards. The plate stands on the page beside the card
    // for every visitor: one who chose nothing, one who chose another pack, one who chose the plates
    // and one whose stored choice is a pack the site no longer has.
    it('stands at the end of the container "Bird", which ends the sheet, with its credit whatever the visitor chose for the cards, '
      + 'for a bird and for a hummingbird card', () => {
      for (const assetPack of ['silhouette', 'robbie', 'plates', 'a pack the site no longer has']) {
        TestBed.resetTestingModule()
        configure(STAND_IN, assetPack)

        for (const name of ['Acorn Woodpecker', 'Amethyst Woodstar']) {
          const el = open(byName(name))
          const part = () => fixture.debugElement.query(node => node.name === 'app-page-plate')
          const of = `${name}, ${assetPack}`
          // The sheet has the plate's column from the first moment, before the credits are here, so
          // that nothing moves when they arrive. The file is fetched once: the second card has its credit at once.
          expect(el.querySelector('.card-page').classList).withContext(of).toContain('with-plate')
          if (name === 'Acorn Woodpecker')
            expect(part().properties['plate']).withContext(of)
              .toEqual({ picture: `assets/cards/birds/${byName(name).id}.webp`, credit: null })

          http.match('stand-in/plates.json').forEach(request => request.flush(CREDITS))
          fixture.detectChanges()

          const plate = el.querySelector('.sheet > .bird-box:last-child > app-page-plate:last-child')
          expect(plate).withContext(of).not.toBeNull()
          expect(plate.previousElementSibling.localName).withContext(of).toBe('app-fan-art')
          expect(el.querySelector('.card-page').classList).withContext(of).toContain('with-plate')
          expect(part().properties['plate']).withContext(of).toEqual({
            picture: `assets/cards/birds/${byName(name).id}.webp`, credit: CREDITS.plates[byName(name).id],
          })
          // A bird card prints a beak, which the plate may not share; a hummingbird card prints none.
          expect(part().properties['beakNote']).withContext(of).toBe(name === 'Acorn Woodpecker')
        }
      }
    })

    it('gives the place up when the credits cannot be fetched, for a visitor who chose nothing as for any other', () => {
      for (const assetPack of ['silhouette', 'plates']) {
        TestBed.resetTestingModule()
        configure(STAND_IN, assetPack)
        const el = open(byName('Acorn Woodpecker'))
        expect(el.querySelector('app-page-plate')).withContext(assetPack).not.toBeNull()

        http.expectOne('stand-in/plates.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
        fixture.detectChanges()
        expect(el.querySelector('app-page-plate')).withContext(assetPack).toBeNull()
        expect(el.querySelector('.card-page').classList).withContext(assetPack).not.toContain('with-plate')
      }
    })

    it('is left out for a card the pack has no plate for, whatever the visitor chose', () => {
      for (const assetPack of ['silhouette', 'plates']) {
        TestBed.resetTestingModule()
        configure(STAND_IN, assetPack)
        const el = open(byName('American Robin'))

        expect(el.querySelector('app-page-plate')).withContext(assetPack).toBeNull()
        expect(el.querySelector('.card-page').classList).withContext(assetPack).not.toContain('with-plate')
        http.expectNone('stand-in/plates.json')
      }
    })
  })

  describe('the bird side', () => {
    // What is known of the bird itself: some birds have it, each in a file of its own.
    const FILE = 'assets/data/bird-side/acorn-woodpecker.json'
    const SIDE = {
      bird: 'Melanerpes formicivorus', slug: 'acorn-woodpecker', sheets: [] as string[], labels: [] as string[], part: '', boxes: '',
    }

    // Which birds the site has the part for changes with every batch of pages, so these specs go by a list of their
    // own: the Acorn Woodpecker has the part there and no other bird has. None of them changes when a bird gets its page.
    beforeEach(() => {
      TestBed.resetTestingModule()
      sides = { [SIDE.bird]: SIDE.slug }
      configure()
    })

    it('goes by a list of its own, of the kind the site ships', () => {
      expect(TestBed.inject(BIRD_SIDES)).toEqual({ 'Melanerpes formicivorus': 'acorn-woodpecker' })
      expect(byName('Acorn Woodpecker')['Scientific name']).toBe('Melanerpes formicivorus')
      for (const without of ['American Robin', 'American Crow'])
        expect(byName(without)['Scientific name'] in TestBed.inject(BIRD_SIDES)).withContext(without).toBe(false)
    })

    it('is left out for a bird the site has none for, and nothing is asked for', () => {
      const el = open(byName('American Robin'))

      expect(el.querySelector('app-bird-side')).toBeNull()
      http.expectNone(request => /bird-side/.test(request.url))
    })

    it('stands at the end of the sheet, the last part of the container "Bird", after everything the card says and after '
      + 'the bird\'s plate, once its file is here', () => {
      const woodpecker = byName('Acorn Woodpecker')
      const el = open(woodpecker)
      // Until then the page is the page of the card alone, which ends with the plate the site has of this bird.
      expect(parts(el)).toEqual(WHOLE_BIRD)

      http.expectOne(FILE).flush(SIDE)
      fixture.detectChanges()

      expect(parts(el)).toEqual([...WHOLE_BIRD, 'app-bird-side'])
      expect(el.querySelector('.sheet > :last-child > :last-child').localName).toBe('app-bird-side')
      const side = fixture.debugElement.query(node => node.name === 'app-bird-side')
      expect(side.properties['side']).toEqual(SIDE)
    })

    it('is left out when its style sheet cannot be had: a part is never drawn as bare text', () => {
      TestBed.resetTestingModule()
      sheetArrives = false
      configure()
      const el = open(byName('Acorn Woodpecker'))
      http.expectOne(FILE).flush(SIDE)
      fixture.detectChanges()

      expect(el.querySelector('app-bird-side')).toBeNull()
      expect(parts(el)).toEqual(WHOLE_BIRD)
    })

    it('is left out when its file cannot be fetched, and the page stays the page of the card', () => {
      const el = open(byName('Acorn Woodpecker'))
      http.expectOne(FILE).error(new ProgressEvent('error'))
      fixture.detectChanges()

      expect(el.querySelector('app-bird-side')).toBeNull()
      expect(parts(el)).toEqual(WHOLE_BIRD)
    })

    it('follows the page to the next bird', () => {
      const el = open(byName('Acorn Woodpecker'))
      http.expectOne(FILE).flush(SIDE)
      fixture.detectChanges()
      expect(el.querySelector('app-bird-side')).not.toBeNull()

      fixture.componentInstance.showCard(byName('American Robin'))
      fixture.detectChanges()

      expect(el.querySelector('app-bird-side')).toBeNull()
    })

    // A bird can have a map of recorded sightings as well, with the part or without it.
    describe('and the map of recorded sightings', () => {
      const SEEN: BirdSightings = { bird: 'Melanerpes formicivorus', slug: 'acorn-woodpecker', labels: [], piece: '' }
      const ROBIN: BirdSightings = { bird: 'Turdus migratorius', slug: 'american-robin', labels: [], piece: '' }
      const drawnSide = () => fixture.debugElement.query(node => node.name === 'app-bird-side')

      // The part is drawn once the answer about the bird's map is known, and the service gives a
      // request up after a time of its own (bird-sightings.spec.ts holds that it does). One length,
      // so that the part of a page is never held longer for a map than the page is held for anything.
      it('waits for a map no longer than a page waits: the service’s limit is the page’s own three seconds', () => {
        expect(MAP_WITHIN).toBe(WHOLE_WITHIN)
        expect(MAP_WITHIN).toBe(3000)
      })

      it('is asked for by the bird’s scientific name on every bird’s page, with the part or without', () => {
        open(byName('American Robin'))
        fixture.componentInstance.showCard(byName('Acorn Woodpecker'))
        fixture.detectChanges()

        expect(seenAsked).toEqual(['Turdus migratorius', 'Melanerpes formicivorus'])
        http.expectOne(FILE)
      })

      it('is handed to the part, which is drawn once both are known and not before', () => {
        const answer = new Subject<BirdSightings | null>()
        seenOf = () => answer
        const el = open(byName('Acorn Woodpecker'))
        http.expectOne(FILE).flush(SIDE)
        fixture.detectChanges()
        // The part is here and it is not known yet whether the bird has sightings: a part drawn now would
        // be drawn again, with another map on, when the answer came.
        expect(el.querySelector('app-bird-side')).toBeNull()

        answer.next(SEEN)
        answer.complete()
        fixture.detectChanges()
        expect(parts(el)).toEqual([...WHOLE_BIRD, 'app-bird-side'])
        expect(drawnSide().properties['side']).toEqual(SIDE)
        expect(drawnSide().properties['seen']).toEqual(SEEN)
      })

      it('is not waited for by the page’s own parts, and a bird without it has the part as before', () => {
        const answer = new Subject<BirdSightings | null>()
        seenOf = () => answer
        const el = open(byName('Acorn Woodpecker'))
        http.expectOne(FILE).flush(SIDE)
        fixture.detectChanges()
        expect(parts(el)).toEqual(WHOLE_BIRD)

        answer.next(null)
        answer.complete()
        fixture.detectChanges()
        expect(parts(el)).toEqual([...WHOLE_BIRD, 'app-bird-side'])
        expect(drawnSide().properties['side']).toEqual(SIDE)
        expect(drawnSide().properties['seen']).toBeNull()
      })

      it('stands alone at the end of the sheet of a bird that has no part about the bird', () => {
        seenOf = bird => of(bird === ROBIN.bird ? ROBIN : null)
        const el = open(byName('American Robin'))

        // The bird has no part, so its page also says how to propose one, before the fan art; the map is still the last.
        expect(parts(el)).toEqual([...HEAD_AND_CARD, 'page-bird', 'app-propose-page', 'app-fan-art', 'app-page-plate', 'app-bird-side'])
        expect(drawnSide().properties['side']).toBeNull()
        expect(drawnSide().properties['seen']).toEqual(ROBIN)
        expect(drawnSide().properties['card']).toBe(byName('American Robin').id)
        http.expectNone(request => /bird-side/.test(request.url))
      })

      it('stands alone as well when the bird’s part cannot be had', () => {
        seenOf = () => of(SEEN)
        const el = open(byName('Acorn Woodpecker'))
        http.expectOne(FILE).error(new ProgressEvent('error'))
        fixture.detectChanges()

        expect(parts(el)).toEqual([...WHOLE_BIRD, 'app-bird-side'])
        expect(drawnSide().properties['side']).toBeNull()
        expect(drawnSide().properties['seen']).toEqual(SEEN)
      })

      it('follows the page to the next bird, and leaves with a bird that has neither', () => {
        seenOf = bird => of(bird === ROBIN.bird ? ROBIN : null)
        const el = open(byName('American Robin'))
        expect(drawnSide().properties['seen']).toEqual(ROBIN)

        fixture.componentInstance.showCard(byName('American Crow'))
        fixture.detectChanges()
        expect(el.querySelector('app-bird-side')).toBeNull()
      })
    })
  })
})
