import { NO_ERRORS_SCHEMA } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { of } from 'rxjs'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import Swan from '../assets/data/bird-side/trumpeter-swan.json'
import { AnalyticsService } from './analytics.service'
import { BirdSideComponent } from './bird-side/bird-side.component'
import { BirdSide, PART_SHEET_LOADER } from './bird-side/bird-side.service'
import { BonusCardDetailComponent } from './bonus-card/bonus-card-detail/bonus-card-detail.component'
import { CardTilesComponent } from './bird-card/card-tiles/card-tiles.component'
import { PackBeakComponent } from './bird-card/pack-beak/pack-beak.component'
import { ConsentComponent } from './consent/consent.component'
import { COUNT_WORDS, CountService } from './count.service'
import { fakeCommunityArt } from './fan-art/community-art.fake'
import { CommunityArtService } from './fan-art/community-art.service'
import { CommunityArt, PERMISSION_CREDIT, PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT } from './fan-art/fan-art'
import { FanArtComponent } from './fan-art/fan-art.component'
import { IconizePipe } from './iconize.pipe'
import { RulingCardComponent } from './ruling-card/ruling-card.component'
import { RulingNoteComponent } from './ruling-note/ruling-note.component'
import { NOTE_WORDS } from './ruling-note/ruling-note-words'
import { PagePlateComponent } from './page-plate/page-plate.component'
import { Plate } from './page-plate/page-plates.service'
import { PLATE_SCREEN } from './page-plate/plate-screen'
import { PlateCreditsDialogComponent } from './plates/plate-credits-dialog.component'
import { PlateCredit, UPSCALED } from './plates/plates.service'
import { RulingSourcePipe } from './ruling-source.pipe'
import { SafePipe } from './safe.pipe'
import { UnderstoodComponent } from './search/understood/understood.component'
import { BirdCard, BonusCard, Ruling, RulingCard, Understood } from './store/app.interfaces'
import { initialState } from './store/app.reducer'
import { POWER_TITLES } from './store/card-words'
import { beakDirectionIcons, fanArtBeakDiffers } from './store/fan-art'
import { rulingCorpus } from './store/rulings'
import { TranslatePipe } from './translate.pipe'
import { WORDS } from './words.directive'

// English shown inside another language says that it is English, in the parts of the site that say
// their texts through a method of their component and not through one of the directives: the line
// about the beak of the Fan Art Pack's card, the chips of a search read as a sentence, the "Fan art"
// part, the note beside a ruling, the cookie question's lines about the count, the power in words
// the name of a ruling's source and the line about a plate's upscaled picture. Each is drawn here in a
// stand-in German that has a few of its
// rows: what the language has carries no mark, what it lacks is marked `lang="en" dir="ltr"`, and
// on the English site nothing is marked. The part about the bird is the other way round: it says
// that it is English as a whole, and a word of the site's in it that the language has says so.

const birds = initialState.birdCards as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

const rows = (translated: Record<string, string>) =>
  Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }]))
const german = (translated: Record<string, string> = {}) => ({ app: { language: 'de', translatedContent: rows(translated) } })
const site = { app: { language: 'en', translatedContent: {} } }

const english = (element: Element | null) => element?.getAttribute('lang') === 'en' && element.getAttribute('dir') === 'ltr'
const unmarked = (element: Element | null) => !!element && !element.hasAttribute('lang') && !element.hasAttribute('dir')
const text = (element: Element) => element.textContent.replace(/\s+/g, ' ').trim()

describe('English inside another language, in the parts that say their texts through a method', () => {
  let store: MockStore

  const start = (more: object) => {
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: site }), TranslatePipe],
      ...more,
    })
    store = TestBed.inject(MockStore)
  }
  const nothingMarked = (element: Element) => expect(element.querySelectorAll('[lang], [dir]').length).toBe(0)

  describe('the line about the beak of the Fan Art Pack\'s card', () => {
    const differing = birds.filter(fanArtBeakDiffers)
    // A bird whose pack card faces neither way: the word "Neither" stands in the place of the symbols.
    const neither = differing.find(card => !beakDirectionIcons(card['Fan art beak direction']))
    const show = (card: BirdCard) => {
      const fixture = TestBed.createComponent(PackBeakComponent)
      fixture.componentRef.setInput('card', card)
      fixture.detectChanges()
      return { fixture, el: fixture.nativeElement as HTMLElement }
    }

    // As the page's own spec draws it: without the directives.
    beforeEach(() => start({ declarations: [PackBeakComponent, IconizePipe] }))

    it('marks each line the language lacks, and none it has', () => {
      const { fixture, el } = show(differing[0])
      nothingMarked(el)

      store.setState(german({ 'Beak direction': 'Schnabelrichtung', 'Regular card': 'Normale Karte' }))
      fixture.detectChanges()
      const [pack, regular] = Array.from(el.querySelectorAll('.direction'))
      expect(text(el.querySelector('.beak-label'))).toBe('Schnabelrichtung')
      expect(unmarked(el.querySelector('.beak-label'))).toBe(true)
      expect(text(pack)).toBe('Fan Art card')
      expect(english(pack)).toBe(true)
      expect(text(regular)).toBe('Normale Karte')
      expect(unmarked(regular)).toBe(true)
      expect(english(el.querySelector('.beak-note'))).toBe(true)

      store.setState(site)
      fixture.detectChanges()
      nothingMarked(el)
    })

    it('lets the word "Neither" say its own language only where that is not its line\'s', () => {
      expect(neither).toBeDefined()
      const { fixture, el } = show(neither)
      const word = () => el.querySelector('.direction .icons')
      expect(text(word())).toBe('Neither')

      // The line and the word are both English: the line says it for both.
      store.setState(german())
      fixture.detectChanges()
      expect(english(el.querySelector('.direction'))).toBe(true)
      expect(unmarked(word())).toBe(true)

      // A German line with the English word in it.
      store.setState(german({ 'Fan Art card': 'Fan-Art-Karte' }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('.direction'))).toBe(true)
      expect(english(word())).toBe(true)

      // An English line with the German word in it: the word says that it is German.
      store.setState(german({ Neither: 'Keine' }))
      fixture.detectChanges()
      expect(english(el.querySelector('.direction'))).toBe(true)
      expect(text(word())).toBe('Keine')
      expect([word().getAttribute('lang'), word().getAttribute('dir')]).toEqual(['de', 'ltr'])

      // Both German: nothing to say.
      store.setState(german({ 'Fan Art card': 'Fan-Art-Karte', Neither: 'Keine' }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('.direction'))).toBe(true)
      expect(unmarked(word())).toBe(true)
    })
  })

  describe('the chips of a search read as a sentence', () => {
    const READ: Understood = {
      chips: [
        { words: 'cheap', label: [{ key: 'food cost' }, { text: '≤ 1' }] },
        { words: 'wetland', label: [{ key: 'Wetland' }] },
        { words: 'no fish', label: [{ key: 'not' }, { key: 'fish' }] },
      ],
      text: 'tuck',
      either: false,
      unused: 'xyzzy',
    }
    const show = (read: Understood) => {
      const fixture = TestBed.createComponent(UnderstoodComponent)
      fixture.componentRef.setInput('read', read)
      fixture.detectChanges()
      return { fixture, el: fixture.nativeElement as HTMLElement }
    }

    beforeEach(() => start({ imports: [MatIconModule], declarations: [UnderstoodComponent] }))

    it('marks a chip, a note and the line a screen reader is told by their own words', () => {
      const { fixture, el } = show(READ)
      nothingMarked(el)

      store.setState(german({ Wetland: 'Feuchtgebiet', not: 'nicht', 'Not used': 'Nicht verwendet' }))
      fixture.detectChanges()
      const labels = Array.from(el.querySelectorAll('.understood-label'))
      const [searched, unused] = Array.from(el.querySelectorAll('.understood-note'))
      expect(labels.map(text)).toEqual(['food cost ≤ 1', 'Feuchtgebiet', 'nicht fish'])
      // The first is English by its one row, whatever the number says; the third is of two rows of
      // which the language has one, and is neither language's.
      expect(labels.map(english)).toEqual([true, false, false])
      expect(labels.slice(1).every(unmarked)).toBe(true)
      expect(text(searched)).toBe('Searched for “tuck”')
      expect(english(searched)).toBe(true)
      expect(text(unused)).toBe('Nicht verwendet: “xyzzy”')
      expect(unmarked(unused)).toBe(true)
      // The line has words of both languages.
      expect(unmarked(el.querySelector('[role="status"]'))).toBe(true)
      // A chip's button has content of its own: its name cannot say what language it is in.
      expect(Array.from(el.querySelectorAll('button.understood-chip')).every(unmarked)).toBe(true)

      store.setState(german())
      fixture.detectChanges()
      expect(english(el.querySelector('[role="status"]'))).toBe(true)
      expect(Array.from(el.querySelectorAll('.understood-label')).map(english)).toEqual([true, true, true])

      store.setState(site)
      fixture.detectChanges()
      nothingMarked(el)
    })

    it('marks nothing on the line a screen reader is told while it says nothing', () => {
      store.setState(german())
      const { el } = show(null)
      expect(text(el.querySelector('[role="status"]'))).toBe('')
      nothingMarked(el)
    })
  })

  describe('the "Fan art" part', () => {
    const REDSTART = byName('American Redstart')
    const WIGEON = byName('Chiloé Wigeon')
    const players = (licence: string): CommunityArt => ({ pictures: { [WIGEON.id]: {
      bird: WIGEON['Common name'], scientific: WIGEON['Scientific name'], name: 'Jane Example', licence,
      date: '2026-12-01', issue: 1, changes: 'none', sha256: '0'.repeat(64),
    } } } as unknown as CommunityArt)
    const NOTE = 'You need a GitHub account. The picture must be your own work and not made with AI.'
    const show = (card: BirdCard) => {
      const fixture = TestBed.createComponent(FanArtComponent)
      fixture.componentRef.setInput('card', card)
      fixture.detectChanges()
      return { fixture, el: fixture.nativeElement as HTMLElement }
    }
    const configure = (file: CommunityArt) => start({
      declarations: [FanArtComponent, IconizePipe, ...WORDS],
      providers: [
        provideMockStore({ initialState: site }),
        TranslatePipe,
        { provide: CommunityArtService, useValue: fakeCommunityArt(of(file)) },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })

    it('marks the heading, the sentence, the link and the note where the language lacks them', () => {
      configure({ pictures: {} } as CommunityArt)
      // A bird the site has no picture of.
      const { fixture, el } = show(WIGEON)
      nothingMarked(el)

      store.setState(german({ 'Fan art': 'Fankunst', [NOTE]: 'Du brauchst ein GitHub-Konto.' }))
      fixture.detectChanges()
      expect(text(el.querySelector('h2'))).toBe('Fankunst')
      expect(unmarked(el.querySelector('h2'))).toBe(true)
      expect(text(el.querySelector('.none'))).toBe('No fan art for this bird yet.')
      expect(english(el.querySelector('.none'))).toBe(true)
      expect(english(el.querySelector('.submit a'))).toBe(true)
      expect(text(el.querySelector('.submit-note'))).toBe('Du brauchst ein GitHub-Konto.')
      expect(unmarked(el.querySelector('.submit-note'))).toBe(true)

      store.setState(site)
      fixture.detectChanges()
      nothingMarked(el)
    })

    it('marks a credit by its own words, whatever name fills its place, and one whose translation lost its place', () => {
      configure({ pictures: {} } as CommunityArt)
      const { fixture, el } = show(REDSTART)
      const credit = () => el.querySelector('figcaption .by')
      const picture = () => el.querySelector('.frame img')

      store.setState(german())
      fixture.detectChanges()
      expect(english(credit())).toBe(true)
      expect(english(picture())).toBe(true)

      store.setState(german({
        [ROBBIE_CREDIT]: ROBBIE_CREDIT.replace(/^[^{]*/, 'Gezeichnet von Robbie mit '),
        [PICTURE_TEXT]: PICTURE_TEXT.replace(/^[^{]*/, 'Bild: '),
      }))
      fixture.detectChanges()
      expect(text(credit())).toContain('Gezeichnet von Robbie')
      expect(unmarked(credit())).toBe(true)
      expect(picture().getAttribute('alt')).toContain('Bild: ')
      expect(unmarked(picture())).toBe(true)

      // A translation without the place of the name is not used: the credit is the English one.
      store.setState(german({ [ROBBIE_CREDIT]: 'Gezeichnet von Robbie' }))
      fixture.detectChanges()
      expect(text(credit())).not.toContain('Gezeichnet')
      expect(english(credit())).toBe(true)
    })

    it('marks a player\'s credit and its last line, under a licence and by the artist\'s permission', () => {
      configure(players('Wingsearch-only'))
      const { fixture, el } = show(WIGEON)

      store.setState(german({ [PLAYER_CREDIT]: PLAYER_CREDIT.replace(/^[^{]*/, 'Von ') }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('figcaption .by'))).toBe(true)
      expect(text(el.querySelector('figcaption .by'))).toBe('Von Jane Example')
      // Both rows of the last line are English.
      expect(english(el.querySelector('.terms'))).toBe(true)
      expect(english(el.querySelector('.permission'))).toBe(true)

      // The permission's sentence in German beside English words: the line is neither language's,
      // and the sentence in it says nothing.
      store.setState(german({ [PERMISSION_CREDIT]: 'Das Bild gehört der Künstlerin und wird mit Erlaubnis gezeigt' }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('.terms'))).toBe(true)
      expect(unmarked(el.querySelector('.permission'))).toBe(true)
      expect(english(el.querySelector('figcaption .by'))).toBe(true)
    })

    it('marks the last line of a credit under a licence by the words after the licence\'s name', () => {
      configure(players('CC-BY-4.0'))
      const { fixture, el } = show(WIGEON)

      store.setState(german())
      fixture.detectChanges()
      expect(text(el.querySelector('.terms'))).toContain('adapted to fit the card')
      expect(english(el.querySelector('.terms'))).toBe(true)

      store.setState(german({ 'adapted to fit the card': 'an die Karte angepasst' }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('.terms'))).toBe(true)
    })
  })

  describe('the note beside a ruling', () => {
    const LINKED: Ruling = { id: '20210105', text: 'A text.', source: 'https://boardgamegeek.com/thread/2581347/article/36851409' }
    const show = (ruling: Ruling) => {
      const fixture = TestBed.createComponent(RulingNoteComponent)
      fixture.componentRef.setInput('ruling', ruling)
      fixture.detectChanges()
      return { fixture, el: fixture.nativeElement as HTMLElement }
    }

    beforeEach(() => start({
      declarations: [RulingNoteComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: site }),
        TranslatePipe,
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }))

    it('marks the mark\'s name, the title and each sentence where the language lacks it', () => {
      const { fixture, el } = show({ ...LINKED, modelDrafted: true })
      nothingMarked(el)

      store.setState(german({ [NOTE_WORDS.title]: 'Zusammenfassung', [NOTE_WORDS.model]: 'Er wurde mit einem Sprachmodell entworfen.' }))
      fixture.detectChanges()
      // The mark holds an icon and no word of its own, so its name can say what language it is in.
      expect(el.querySelector('.mark').getAttribute('aria-label')).toBe(NOTE_WORDS.name)
      expect(english(el.querySelector('.mark'))).toBe(true)
      expect(text(el.querySelector('.title'))).toBe('Zusammenfassung')
      expect(unmarked(el.querySelector('.title'))).toBe(true)
      expect(english(el.querySelector('.line.summary'))).toBe(true)
      expect(unmarked(el.querySelector('.line.model'))).toBe(true)
      expect(english(el.querySelector('.origin'))).toBe(true)

      store.setState(site)
      fixture.detectChanges()
      nothingMarked(el)
    })

    it('says of a document\'s name that it is English, also after a translated "Source"', () => {
      const { fixture, el } = show({ id: '20201009', text: 'A text.', source: 'Oceania Expansion rulebook' })
      nothingMarked(el)

      store.setState(german({ [NOTE_WORDS.source]: 'Quelle', [NOTE_WORDS.edited]: 'Bearbeitet.' }))
      fixture.detectChanges()
      expect(text(el.querySelector('.origin'))).toBe('Quelle: Oceania Expansion rulebook')
      expect(unmarked(el.querySelector('.origin'))).toBe(true)
      expect(english(el.querySelector('.document'))).toBe(true)
    })
  })

  describe('the cookie question\'s lines about the count', () => {
    const GA = 'If you accept, Google Analytics counts visits and which features get used. '
      + 'Your language and expansion settings are kept in cookies on this device either way.'
    const show = (count: Partial<CountService>) => {
      start({
        declarations: [ConsentComponent, ...WORDS],
        providers: [
          provideMockStore({ initialState: site }),
          TranslatePipe,
          { provide: AnalyticsService, useValue: {} },
          { provide: CountService, useValue: count },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const fixture = TestBed.createComponent(ConsentComponent)
      fixture.detectChanges()
      return { fixture, el: fixture.nativeElement as HTMLElement }
    }

    it('marks the heading, each sentence about the count and the sentence about Analytics where the language lacks them', () => {
      const { fixture, el } = show({ countsVisits: true, countsViews: true })
      const sentences = () => Array.from(el.querySelectorAll('.counted > span'))
      nothingMarked(el)

      store.setState(german({ [COUNT_WORDS.heading]: 'Darf Google Analytics deinen Besuch auch zählen?', [GA]: 'Wenn du zustimmst.' }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('#consent-heading'))).toBe(true)
      // The line's sentences are elements of their own, and each says for itself that it is English.
      expect(sentences().map(english)).toEqual([true, true, true, true])
      expect(unmarked(el.querySelector('.counted'))).toBe(true)
      expect(unmarked(el.querySelector('.text'))).toBe(true)
      expect(Array.from(el.querySelectorAll('button.choice')).map(english)).toEqual([true, true])

      // One of the line's sentences in German: that one says nothing, and the others say that they are English.
      store.setState(german({ [COUNT_WORDS.visits]: 'Jeder Besuch wird ohne Cookies gezählt.' }))
      fixture.detectChanges()
      expect(text(el.querySelector('.counted'))).toContain('Jeder Besuch wird ohne Cookies gezählt. It also counts')
      expect(unmarked(sentences()[0])).toBe(true)
      expect(sentences().map(english)).toEqual([false, true, true, true])
      expect(english(el.querySelector('#consent-heading'))).toBe(true)
      expect(english(el.querySelector('.text'))).toBe(true)

      // The sentence about the puzzle has a place for the puzzle's name, which is filled in after the translation.
      store.setState(german({ [COUNT_WORDS.puzzle]: 'Ein Besuch bei {name} wird eigens gezählt.' }))
      fixture.detectChanges()
      expect(text(sentences()[2])).toBe('Ein Besuch bei Birdle wird eigens gezählt.')
      expect(sentences().map(english)).toEqual([true, true, false, true])

      // A translation of it that lost the place of the puzzle's name is not used: the sentence is English, and says so.
      store.setState(german({ [COUNT_WORDS.puzzle]: 'Ein Besuch wird eigens gezählt.' }))
      fixture.detectChanges()
      expect(text(sentences()[2])).toBe(COUNT_WORDS.puzzle.replace('{name}', 'Birdle'))
      expect(sentences().map(english)).toEqual([true, true, true, true])

      // The sentence about the controls is the line's last, and says nothing once the language has it.
      store.setState(german({ [COUNT_WORDS.controls]: 'Knöpfe, Filter, Seiten, Sprache und geöffnete Karten werden auch gezählt.' }))
      fixture.detectChanges()
      expect(text(sentences()[3])).toBe('Knöpfe, Filter, Seiten, Sprache und geöffnete Karten werden auch gezählt.')
      expect(sentences().map(english)).toEqual([true, true, true, false])

      store.setState(site)
      fixture.detectChanges()
      nothingMarked(el)
    })

    it('marks the old heading on a site that counts nothing without cookies', () => {
      const { fixture, el } = show({ countsVisits: false, countsViews: false })
      store.setState(german())
      fixture.detectChanges()
      expect(text(el.querySelector('#consent-heading'))).toBe('May we count your visit?')
      expect(english(el.querySelector('#consent-heading'))).toBe(true)
      expect(el.querySelector('.counted')).toBeNull()

      store.setState(german({ 'May we count your visit?': 'Dürfen wir deinen Besuch zählen?' }))
      fixture.detectChanges()
      expect(unmarked(el.querySelector('#consent-heading'))).toBe(true)
    })
  })

  describe('the power in words, under the fold of a bird\'s page', () => {
    const card = birds.find(bird => bird.Color === 'brown' && bird['Power text'])
    const show = (bird: BirdCard) => {
      const fixture = TestBed.createComponent(CardTilesComponent)
      fixture.componentInstance.card = bird
      fixture.detectChanges()
      return { fixture, el: fixture.nativeElement as HTMLElement }
    }

    beforeEach(() => start({ declarations: [CardTilesComponent, IconizePipe, ...WORDS] }))

    it('marks the words of the power\'s kind and the power\'s text, each by what the language file has', () => {
      // A card the language file has no power text for.
      const { fixture, el } = show({ ...card, translated: ['Common name'] } as BirdCard)
      const kind = () => el.querySelector('.power .kind')
      const power = () => el.querySelector('.power .kind + span')
      nothingMarked(el)

      store.setState(german())
      fixture.detectChanges()
      expect(text(kind())).toBe(`${POWER_TITLES.brown}:`)
      expect(english(kind())).toBe(true)
      expect(english(power())).toBe(true)

      store.setState(german({ [POWER_TITLES.brown]: 'WENN AKTIVIERT' }))
      fixture.detectChanges()
      expect(text(kind())).toBe('WENN AKTIVIERT:')
      expect(unmarked(kind())).toBe(true)
      expect(english(power())).toBe(true)
    })

    it('leaves a power text of the language file unmarked', () => {
      store.setState(german())
      const { el } = show({ ...card, translated: ['Common name', 'Power text'] } as BirdCard)
      expect(unmarked(el.querySelector('.power .kind + span'))).toBe(true)
      expect(english(el.querySelector('.power .kind'))).toBe(true)
    })
  })

  describe('the name of a ruling\'s source', () => {
    const NAME = 'Ruling source: {source}'

    it('is marked on a bonus card\'s rulings where the language has no words for it, and the heading with it', () => {
      const anatomist = (initialState.bonusCards as BonusCard[]).find(bonus => bonus['Bonus card'] === 'Anatomist')
      start({
        declarations: [BonusCardDetailComponent, IconizePipe, RulingSourcePipe, SafePipe, ...WORDS],
        providers: [
          provideMockStore({ initialState: { app: initialState } }),
          TranslatePipe,
          { provide: MAT_DIALOG_DATA, useValue: { card: anatomist, bonusCards: [] } },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const inGerman = (translated: Record<string, string>) =>
        ({ app: { ...initialState, language: 'de', translatedContent: rows(translated) } })
      const fixture = TestBed.createComponent(BonusCardDetailComponent)
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      const sources = () => Array.from(el.querySelectorAll('.rulings .ruling > .marks > a'))
      expect(sources().length).toBeGreaterThan(1)
      expect(sources().every(unmarked)).toBe(true)
      expect(unmarked(el.querySelector('.rulings h2'))).toBe(true)

      store.setState(inGerman({ 'Official rulings': 'Offizielle Regelauslegungen' }))
      fixture.detectChanges()
      expect(sources().map(source => source.getAttribute('aria-label')).every(name => /^Ruling source: \S/.test(name))).toBe(true)
      expect(sources().every(english)).toBe(true)
      expect(text(el.querySelector('.rulings h2'))).toBe('Offizielle Regelauslegungen')
      expect(unmarked(el.querySelector('.rulings h2'))).toBe(true)

      store.setState(inGerman({ [NAME]: 'Quelle der Regelauslegung: {source}' }))
      fixture.detectChanges()
      expect(sources().map(source => source.getAttribute('aria-label')).every(name => /^Quelle der Regelauslegung: \S/.test(name))).toBe(true)
      expect(sources().every(unmarked)).toBe(true)
      expect(english(el.querySelector('.rulings h2'))).toBe(true)
    })

    it('is marked in the list\'s panel where the language has no words for it', () => {
      start({
        declarations: [RulingCardComponent, IconizePipe, RulingSourcePipe, SafePipe, ...WORDS],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const corpus: RulingCard[] = rulingCorpus(initialState.birdCards, initialState.bonusCards).rulingCards
      const fixture = TestBed.createComponent(RulingCardComponent)
      fixture.componentInstance.card = corpus.find(found => found.source.startsWith('http') && found.cards.length)
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      const source = () => el.querySelector('.ruling-header > a')
      expect(unmarked(source())).toBe(true)

      store.setState(german())
      fixture.detectChanges()
      expect(source().getAttribute('aria-label')).toMatch(/^Ruling source: \S/)
      expect(english(source())).toBe(true)

      store.setState(german({ [NAME]: 'Quelle der Regelauslegung: {source}' }))
      fixture.detectChanges()
      expect(source().getAttribute('aria-label')).toMatch(/^Quelle der Regelauslegung: \S/)
      expect(unmarked(source())).toBe(true)
    })
  })
  // "Upscaled for Wingsearch": the last line of the credit under a plate whose larger picture an
  // upscaler enlarged, on a screen that is given that picture, and of the plate's row in the list.
  describe('the line about a plate\'s upscaled picture', () => {
    const credit: PlateCredit = {
      artist: 'A. Painter', year: '1850', source: 'Wikimedia Commons', page: 'https://commons.wikimedia.org/wiki/File:Stand-in.jpg',
      ground: 'before-1870', large: 'upscaled',
    }
    const dense = { matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }
    const plate: Plate = {
      picture: 'assets/cards/birds/10.webp?upscaled-line', larger: 'assets/cards/birds/10.webp?upscaled-line-larger', credit,
      frame: { height: 54, box: [73, 160, 355, 222] },
    }

    it('is marked under the plate where the language lacks it, and not where it has it', () => {
      start({
        declarations: [PagePlateComponent, ...WORDS],
        imports: [MatIconModule],
        providers: [
          provideMockStore({ initialState: site }), provideHttpClient(), provideHttpClientTesting(),
          { provide: MatDialog, useValue: { open: () => undefined } },
          { provide: PLATE_SCREEN, useValue: dense },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const fixture = TestBed.createComponent(PagePlateComponent)
      fixture.componentRef.setInput('plate', plate)
      fixture.componentRef.setInput('name', 'A stand-in')
      fixture.detectChanges()
      const line = () => fixture.nativeElement.querySelector('figcaption .upscaled') as HTMLElement
      expect(text(line())).toBe(UPSCALED)
      expect(unmarked(line())).toBe(true)

      store.setState(german())
      fixture.detectChanges()
      expect(text(line())).toBe(UPSCALED)
      expect(english(line())).toBe(true)

      store.setState(german({ [UPSCALED]: 'Für Wingsearch hochskaliert' }))
      fixture.detectChanges()
      expect(text(line())).toBe('Für Wingsearch hochskaliert')
      expect(unmarked(line())).toBe(true)
    })

    it('is marked in the plate\'s row of the list of credits where the language lacks it, and not where it has it', () => {
      start({
        declarations: [PlateCreditsDialogComponent, TranslatePipe, ...WORDS],
        imports: [MatIconModule],
        providers: [
          provideMockStore({ initialState: { app: { ...initialState, language: 'de', translatedContent: {} } } }),
          provideHttpClient(), provideHttpClientTesting(),
          { provide: MatDialog, useValue: { open: () => undefined } },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      TestBed.inject(HttpTestingController).expectOne('assets/data/plates.json').flush({ plates: { [birds[0].id]: credit } })
      fixture.detectChanges()
      const line = () => fixture.nativeElement.querySelector('li .upscaled') as HTMLElement
      expect(text(line())).toBe(UPSCALED)
      expect(english(line())).toBe(true)

      store.setState({ app: { ...initialState, language: 'de', translatedContent: rows({ [UPSCALED]: 'Für Wingsearch hochskaliert' }) } })
      fixture.detectChanges()
      expect(text(line())).toBe('Für Wingsearch hochskaliert')
      expect(unmarked(line())).toBe(true)

      store.setState({ app: { ...initialState } })
      fixture.detectChanges()
      expect(text(line())).toBe(UPSCALED)
      expect(unmarked(line())).toBe(true)
    })
  })

  describe('the part about the bird', () => {
    // The part watches for its pictures' places coming near; nothing comes near here.
    class Still { observe() {} unobserve() {} disconnect() {} takeRecords(): IntersectionObserverEntry[] { return [] } }
    const observer = window.IntersectionObserver

    beforeEach(() => {
      window.IntersectionObserver = Still as unknown as typeof IntersectionObserver
      start({
        declarations: [BirdSideComponent],
        providers: [
          provideMockStore({ initialState: site }), provideHttpClient(), provideHttpClientTesting(),
          { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        ],
      })
    })
    afterEach(() => window.IntersectionObserver = observer)

    it('says that it is English, and a word of the site\'s that the language has says the site\'s language inside it', () => {
      const fixture = TestBed.createComponent(BirdSideComponent)
      const el: HTMLElement = fixture.nativeElement
      const settle = () => {
        fixture.detectChanges()
        TestBed.tick()
      }
      fixture.componentRef.setInput('side', Swan as BirdSide)
      settle()
      const range = () => el.querySelector('#range h2')
      const jump = () => el.querySelector('.sx-jump a[href$="#range"]')
      const close = () => el.querySelector('[popover] button.shut')
      const title = () => el.querySelector('#lead h2')
      const own = (element: Element) => element.getAttribute('lang')
      // On the English site the part says English, as in every language, and nothing in it says a language.
      expect(el.getAttribute('lang')).toBe('en')
      expect(el.querySelectorAll('[data-label][lang]').length).toBe(0)

      // "Range" is a word of the site's, and this German has it: in the heading and in the row of names.
      store.setState(german({ Range: 'Verbreitung', [text(title())]: 'NICHT' }))
      settle()
      expect(el.getAttribute('lang')).toBe('en')
      expect([text(range()), own(range())]).toEqual(['Verbreitung', 'de'])
      expect([text(jump()), own(jump())]).toEqual(['Verbreitung', 'de'])
      // A word the language lacks is English like the part around it, and so is the page's own title,
      // which carries the same mark in the file and is no word of the site's.
      expect([text(close()), own(close())]).toEqual(['Close', null])
      expect(own(title())).toBeNull()
      expect(text(title())).not.toBe('NICHT')
      expect(el.querySelectorAll('[data-label][lang]').length).toBe(el.querySelectorAll('[data-label][lang="de"]').length)

      // Another language, and then a language without the word: the mark follows.
      store.setState({ app: { language: 'pl', translatedContent: rows({ Range: 'Zasięg', Close: 'Zamknij' }) } })
      settle()
      expect([text(range()), own(range())]).toEqual(['Zasięg', 'pl'])
      expect([text(close()), own(close())]).toEqual(['Zamknij', 'pl'])
      store.setState(german())
      settle()
      expect([text(range()), own(range())]).toEqual(['Range', null])
      expect(el.querySelectorAll('[data-label][lang]').length).toBe(0)
    })
  })
})
