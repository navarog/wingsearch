import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardTilesComponent } from './card-tiles.component'
import { IconizePipe } from '../../iconize.pipe'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'
import { birdCards } from '../../store/card-data'
import { POWER_TITLES } from '../../store/card-words'
import { BirdCard } from '../../store/app.interfaces'

const birds = birdCards as unknown as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// The tiles of a card's page: what the card says, in the card's own symbols and numbers and with no
// word for what each is. The order is the card's: points, habitat, food cost, nest, egg limit, wingspan,
// beak direction, continents.
const [POINTS, HABITAT, FOOD, NEST, EGGS, WINGSPAN, BEAK, CONTINENTS] = [0, 1, 2, 3, 4, 5, 6, 7]

describe('CardTilesComponent', () => {
  let store: MockStore

  const read = (el: HTMLElement) => Array.from(el.querySelectorAll('.tile')).map(tile => ({
    text: tile.textContent.replace(/\s+/g, ' ').trim(),
    // What a screen reader is given: the symbols' names, without the ones hidden from it.
    symbols: Array.from(tile.querySelectorAll('img')).filter(img => !img.closest('[aria-hidden="true"]'))
      .map(img => img.getAttribute('alt')),
  }))

  const render = (card: BirdCard) => {
    const fixture = TestBed.createComponent(CardTilesComponent)
    fixture.componentInstance.card = card
    fixture.detectChanges()
    return { fixture, el: fixture.nativeElement as HTMLElement }
  }

  const tiles = (card: BirdCard) => read(render(card).el)

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CardTilesComponent, IconizePipe, ...WORDS],
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
  })

  it('says what the Acorn Woodpecker\'s card says', () => {
    expect(tiles(byName('Acorn Woodpecker'))).toEqual([
      { text: '5', symbols: ['point'] },
      { text: '', symbols: ['forest'] },
      { text: '+ +', symbols: ['seed', 'seed', 'seed'] },
      { text: '', symbols: ['cavity'] },
      { text: '4', symbols: ['smallegg'] },
      { text: '46 cm', symbols: ['wingspan'] },
      { text: '', symbols: ['beak_pointing_right'] },
      // The grey map, which is decoration, and the two continents laid over it.
      { text: '2', symbols: ['', 'North America', 'Central America'] },
    ])
  })

  it('adds no word of its own to the card\'s symbols and numbers', () => {
    for (const name of ['Acorn Woodpecker', 'Turkey Vulture', 'Emu']) {
      const words = tiles(byName(name)).map(tile => tile.text).join(' ')
      expect(words.replace(/\bcm\b/g, '')).withContext(name).not.toMatch(/\p{L}/u)
    }
  })

  it('draws a bird that does not fly with the card\'s star over the arrow', () => {
    expect(tiles(byName('Emu'))[WINGSPAN]).toEqual({ text: '*', symbols: ['wingspan'] })
  })

  it('draws no food, any nest and no nest with the symbols the site has for them', () => {
    const vulture = tiles(byName('Turkey Vulture'))
    expect(vulture[FOOD].symbols).toEqual(['no-food'])
    expect(vulture[HABITAT].symbols).toEqual(['forest', 'grassland', 'wetland'])
    expect(vulture[POINTS].text).toBe(String(byName('Turkey Vulture')['Victory points']))
    expect(vulture[EGGS].text).toBe(String(byName('Turkey Vulture')['Egg limit']))
    expect(vulture[CONTINENTS].text).toBe('3')

    expect(tiles(birds.find(card => card['Nest type'] === 'wild'))[NEST].symbols).toEqual(['star'])
    expect(tiles(birds.find(card => card['Nest type'] === 'none'))[NEST].symbols).toEqual(['none'])
  })

  // The one thing the tiles say in words, and only to a screen reader: both beak symbols drawn faint
  // would be read out as a beak that faces both ways.
  it('draws a beak that faces neither way as both symbols, faint, and says so in the reader\'s language', () => {
    const fixture = TestBed.createComponent(CardTilesComponent)
    fixture.componentInstance.card = byName('Barn Owl')
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    const beak = () => el.querySelectorAll('.tile')[BEAK]

    expect(Array.from(beak().querySelectorAll('.neither img')).map(img => img.getAttribute('alt')))
      .toEqual(['beak_pointing_left', 'beak_pointing_right'])
    expect(beak().querySelector('.neither').getAttribute('aria-hidden')).toBe('true')
    expect(read(el)[BEAK]).toEqual({ text: 'Beak direction: Neither', symbols: [] })
    expect(beak().querySelector('.visually-hidden').textContent.trim()).toBe('Beak direction: Neither')

    // What happens on a card's own address: the page is drawn first, the language file comes after.
    store.setState({ app: { translatedContent: {
      'Beak direction': { Translated: 'Schnabelrichtung' }, Neither: { Translated: 'Keine' },
    } } })
    fixture.detectChanges()
    expect(read(el)[BEAK].text).toBe('Schnabelrichtung: Keine')
  })

  // The power in words. The card's page has it here and nowhere else beside the drawn card: it used
  // to stand in a box of its own under the tiles, where everyone saw it a second time.
  describe('the power', () => {
    const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('.tiles > li'))
    const said = (row: Element) => row.textContent.replace(/\s+/g, ' ').trim()
    const symbols = (part: Element) => Array.from(part.querySelectorAll('img')).map(img => img.getAttribute('alt'))

    it('is the last row, after the eight tiles, in the words of the card', () => {
      const { el } = render(byName('Acorn Woodpecker'))
      const row = rows(el)[8]

      expect(rows(el).length).toBe(9)
      expect(row).toBe(el.querySelector('.tiles').lastElementChild)
      expect(row.classList).toContain('power')
      // It is no tile: a tile is a quarter of the row, and this is the whole of it.
      expect(row.classList).not.toContain('tile')
      expect(el.querySelectorAll('.tile').length).toBe(8)
      expect(el.querySelectorAll('.power').length).toBe(1)
      expect(said(row)).toBe('WHEN ACTIVATED: Gain 1 from the birdfeeder, if available. You may cache it on this bird.')
      // The symbol in the text is the card's own, with its name for a screen reader.
      expect(symbols(row.querySelector('.power-text'))).toEqual(['seed'])
    })

    it('opens with the words that say what kind of power it is, for each of the five kinds', () => {
      for (const [colour, title] of Object.entries(POWER_TITLES)) {
        const card = birds.find(bird => bird.Color === colour && bird['Power text'])
        const row = rows(render(card).el).pop()

        expect(row.querySelector('.kind').textContent).withContext(colour).toBe(`${title}: `)
        expect(row.querySelector('.kind').tagName).withContext(colour).toBe('STRONG')
        expect(said(row).startsWith(`${title}: `)).withContext(card['Common name']).toBe(true)
        // The row is drawn on the tiles' paper whatever the kind: the words say it, no colour does.
        expect(Array.from(row.classList)).withContext(colour).toEqual(['power'])
      }
      expect(Object.keys(POWER_TITLES).sort()).toEqual(['brown', 'pink', 'teal', 'white', 'yellow'])
    })

    it('draws the symbols that stand beside a power on the card before its words', () => {
      for (const [field, symbol] of [['Predator', 'predator'], ['Flocking', 'flocking'], ['Bonus card', 'bonus_cards']]) {
        const row = rows(render(birds.find(bird => bird[field] && bird['Power text'])).el).pop()
        expect(symbols(row.querySelector('.power-icons'))).withContext(field).toEqual([symbol])
        expect(row.firstElementChild.classList).withContext(field).toContain('power-icons')
      }
      // A power with none of them has no place kept for them.
      expect(rows(render(byName('Acorn Woodpecker')).el).pop().querySelector('.power-icons')).toBeNull()
    })

    it('is left out for a bird that has no power', () => {
      const swan = byName('Trumpeter Swan')
      expect(swan['Power text']).toBeFalsy()
      const { el } = render(swan)

      expect(rows(el).length).toBe(8)
      expect(el.querySelector('.power')).toBeNull()
    })

    it('says every bird\'s power once, whole', () => {
      const withPower = birds.filter(bird => bird.CardType === 'Bird' && bird.Color && bird['Power text'])
      expect(withPower.length).toBeGreaterThan(600)
      for (const card of withPower) {
        const { el, fixture } = render(card)
        // The card's text with its symbol markers taken out is what is left of the row beside its symbols.
        const words = String(card['Power text']).replace(/\[[a-z_-]+\]/g, ' ').replace(/\s+/g, ' ').trim()
        expect(el.querySelectorAll('.power').length).withContext(card['Common name']).toBe(1)
        expect(said(el.querySelector('.power'))).withContext(card['Common name'])
          .toBe(`${POWER_TITLES[card.Color]}: ${words}`.replace(/\s+/g, ' ').trim())
        fixture.destroy()
      }
    })

    it('takes its opening words from the Other sheet when it arrives after the row was drawn', () => {
      const { el, fixture } = render(byName('Acorn Woodpecker'))
      expect(el.querySelector('.power .kind').textContent).toBe('WHEN ACTIVATED: ')

      store.setState({ app: { translatedContent: { 'WHEN ACTIVATED': { Translated: 'Bei Aktivierung' } } } })
      fixture.detectChanges()
      expect(el.querySelector('.power .kind').textContent).toBe('Bei Aktivierung: ')
    })
  })
})
