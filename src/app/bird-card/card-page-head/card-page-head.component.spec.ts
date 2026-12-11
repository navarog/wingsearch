import { TestBed, ComponentFixture } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardPageHeadComponent } from './card-page-head.component'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'
import { initialState } from '../../store/app.reducer'
import { BirdCard, BonusCard } from '../../store/app.interfaces'

const birds = initialState.birdCards as BirdCard[]
const bonuses = initialState.bonusCards as BonusCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// The head of a card's page: one line with the kind of card, the mark of its set and the set's name
// as the filters name it, then the card's name, which is the page's one heading of the first rank
// and the dialog's name, and for a bird its scientific name and its native name where it has one.
describe('CardPageHeadComponent', () => {
  let fixture: ComponentFixture<CardPageHeadComponent>
  let store: MockStore

  const app = (translatedContent = {}, language = 'en') => ({ app: { translatedContent, language } })
  const head = (card: BirdCard | BonusCard, titleId = 'bird-dialog-title'): HTMLElement => {
    fixture = TestBed.createComponent(CardPageHeadComponent)
    fixture.componentRef.setInput('card', card)
    fixture.componentRef.setInput('titleId', titleId)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const said = (part: Element) => part.textContent.replace(/\s+/g, ' ').trim()
  // The line over the name: the kind of card, and the set's name after the set's mark. The two are
  // parts of one line that the stylesheet sets apart, so each is read by itself.
  const line = (el: HTMLElement) => [said(el.querySelector('.kind > span')), said(el.querySelector('.kind > .of'))]
  const lines = (el: HTMLElement) => Array.from(el.children).map(part => `${part.tagName.toLowerCase()}.${part.className}`)
  const marks = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLImageElement>('.kind img'))
    .map(mark => [mark.getAttribute('src'), mark.getAttribute('alt')])

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CardPageHeadComponent, ...WORDS],
      providers: [provideMockStore({ initialState: app() }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
  })

  it('says a bird card\'s kind, its expansion by its mark and its name, then the name and the scientific name', () => {
    const el = head(byName('Acorn Woodpecker'))

    expect(lines(el)).toEqual(['p.kind', 'h1.name', 'p.scientific'])
    expect(line(el)).toEqual(['Bird card', 'Base game'])
    expect(Array.from(el.querySelector('.kind').children).map(part => part.className)).toEqual(['', 'of'])
    // The mark is the expansion's own file, and says nothing that the name after it does not say.
    expect(marks(el)).toEqual([['assets/icons/png/expansion-indicators/core.webp', '']])
    expect(said(el.querySelector('h1'))).toBe('Acorn Woodpecker')
    expect(said(el.querySelector('.scientific'))).toBe('Melanerpes formicivorus')
    expect(el.querySelector('.native')).toBeNull()
  })

  it('names the page with one heading of the first rank, which carries the id the dialog is named by', () => {
    const el = head(byName('Acorn Woodpecker'))
    expect(el.querySelectorAll('h1').length).toBe(1)
    expect(el.querySelector('h1').id).toBe('bird-dialog-title')
    expect(el.querySelector('h2, h3, h4')).toBeNull()

    expect(head(bonuses.find(card => card['Bonus card'] === 'Anatomist'), 'bonus-dialog-title').querySelector('h1').id)
      .toBe('bonus-dialog-title')
  })

  it('names a promo pack by the mark all the packs share, which is named, the pack\'s own mark and the pack\'s name', () => {
    const el = head(byName('Dartford Warbler'))

    expect(line(el)).toEqual(['Bird card', 'British Birds'])
    expect(marks(el)).toEqual([
      ['assets/icons/png/expansion-indicators/promopack.webp', 'Fan-Designed Bird Packs'],
      ['assets/icons/png/expansion-indicators/promo_uk.webp', ''],
    ])
  })

  it('says the native name after the scientific name, for a bird that has one', () => {
    const robin = byName('Black Robin')
    const el = head(robin)

    expect(lines(el)).toEqual(['p.kind', 'h1.name', 'p.scientific', 'p.native'])
    expect(said(el.querySelector('.scientific'))).toBe(robin['Scientific name'])
    expect(said(el.querySelector('.native'))).toBe('Karure')
    expect(line(el)).toEqual(['Bird card', 'Birds of New Zealand'])
  })

  it('says a hummingbird card\'s kind and a bonus card\'s, and of a bonus card no name of a bird', () => {
    const woodstar = head(byName('Amethyst Woodstar'))
    expect(line(woodstar)).toEqual(['Hummingbird card', 'Americas expansion'])
    expect(lines(woodstar)).toEqual(['p.kind', 'h1.name', 'p.scientific'])

    const anatomist = head(bonuses.find(card => card['Bonus card'] === 'Anatomist'), 'bonus-dialog-title')
    expect(line(anatomist)).toEqual(['Bonus card', 'Base game'])
    expect(marks(anatomist)).toEqual([['assets/icons/png/expansion-indicators/core.webp', '']])
    expect(said(anatomist.querySelector('h1'))).toBe('Anatomist')
    expect(lines(anatomist)).toEqual(['p.kind', 'h1.name'])
  })

  // Every set a card of the site can have is one the head has a name and a mark for.
  it('has a name and a mark for the set of every card of the site', () => {
    const sets = [...new Set([...birds, ...bonuses].map(card => card.Set))]
    expect(sets.length).toBe(11)
    for (const set of sets) {
      const el = head([...birds, ...bonuses].find(card => card.Set === set))
      expect(said(el.querySelector('.kind .of'))).withContext(set).toMatch(/\S/)
      expect(marks(el).length).withContext(set).toBe(set.startsWith('promo') ? 2 : 1)
      expect(marks(el).every(([src]) => /^assets\/icons\/png\/expansion-indicators\/[a-z_]+\.webp$/.test(src))).withContext(set).toBe(true)
      fixture.destroy()
    }
  })

  // The words of the line are rows of the Other sheet, said through the lookup, which writes them
  // again when the language file arrives after the head is drawn.
  it('takes the words of its line from the Other sheet, also when the language arrives late, and says which are English', () => {
    const el = head(byName('Acorn Woodpecker'))
    const [kind, set] = [el.querySelector('.kind > span'), el.querySelector('.kind .of > span')]
    const mark = (part: Element) => [part.getAttribute('lang'), part.getAttribute('dir')]
    expect([mark(kind), mark(set)]).toEqual([[null, null], [null, null]])

    store.setState(app({ 'Base game': { Translated: 'Grundspiel' } }, 'de'))
    fixture.detectChanges()
    expect(line(el)).toEqual(['Bird card', 'Grundspiel'])
    expect([mark(kind), mark(set)]).toEqual([['en', 'ltr'], [null, null]])

    store.setState(app({ 'Base game': { Translated: 'Grundspiel' }, 'Bird card': { Translated: 'Vogelkarte' } }, 'de'))
    fixture.detectChanges()
    expect(line(el)).toEqual(['Vogelkarte', 'Grundspiel'])
    expect([mark(kind), mark(set)]).toEqual([[null, null], [null, null]])
  })

  // A browser makes capitals and breaks a text by the rules of the language the text is said to be
  // in: a card that has no name in the site's language says that its name is English.
  it('marks the card\'s name as English where the language\'s file has none for the card, and not otherwise', () => {
    store.setState(app({}, 'tr'))
    const named = head({ ...byName('Common Moorhen'), translated: ['Common name'] } as BirdCard).querySelector('h1')
    expect([named.getAttribute('lang'), named.getAttribute('dir')]).toEqual([null, null])
    fixture.destroy()

    const english = head(byName('Common Moorhen')).querySelector('h1')
    expect([english.getAttribute('lang'), english.getAttribute('dir')]).toEqual(['en', 'ltr'])
  })
})
