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

// The tiles of a card's page: what the card says, a label of the translators' sheet over each value
// in the card's own symbols and numbers. The order is the card's: points, habitat, food cost, nest,
// egg limit, wingspan, beak direction, continents.
const [POINTS, HABITAT, FOOD, NEST, EGGS, WINGSPAN, BEAK, CONTINENTS] = [0, 1, 2, 3, 4, 5, 6, 7]
const LABELS = ['Points', 'Habitat', 'food cost', 'Nest', 'Egg limit', 'Wingspan', 'Beak direction']

describe('CardTilesComponent', () => {
  let store: MockStore

  // The eight tiles of the card's values: each one's label, and what stands under the label.
  const read = (el: HTMLElement) => Array.from(el.querySelectorAll('.tile:not(.power)')).map(tile => ({
    label: tile.querySelector('dt').textContent.replace(/\s+/g, ' ').trim(),
    text: tile.querySelector('dd').textContent.replace(/\s+/g, ' ').trim(),
    // What a screen reader is given: the symbols' names, without the ones hidden from it.
    symbols: Array.from(tile.querySelectorAll('dd img')).filter(img => !img.closest('[aria-hidden="true"]'))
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
      { label: 'Points', text: '5', symbols: ['point'] },
      { label: 'Habitat', text: '', symbols: ['forest'] },
      { label: 'food cost', text: '+ +', symbols: ['seed', 'seed', 'seed'] },
      { label: 'Nest', text: '', symbols: ['cavity'] },
      { label: 'Egg limit', text: '4', symbols: ['smallegg'] },
      { label: 'Wingspan', text: '46 cm', symbols: ['wingspan'] },
      { label: 'Beak direction', text: '', symbols: ['beak_pointing_right'] },
      // The label counts the continents. Under it the grey map, which is decoration, and the two continents laid over it.
      { label: 'Continents (2)', text: '', symbols: ['', 'North America', 'Central America'] },
    ])
  })

  // A tile is a term and its value: one label, and one value under it.
  it('labels each tile once, in the card\'s order, and the label is the tile\'s term', () => {
    for (const name of ['Acorn Woodpecker', 'Turkey Vulture', 'Emu', 'Trumpeter Swan']) {
      const { el } = render(byName(name))
      expect(el.querySelector('.tiles').tagName).withContext(name).toBe('DL')
      for (const tile of Array.from(el.querySelectorAll('.tile'))) {
        expect(Array.from(tile.children).map(child => child.tagName)).withContext(name).toEqual(['DT', 'DD'])
        expect(tile.parentElement).withContext(name).toBe(el.querySelector('.tiles'))
      }
      expect(read(el).map(tile => tile.label)).withContext(name)
        .toEqual([...LABELS, `Continents (${read(el)[CONTINENTS].symbols.length - 1})`])
    }
  })

  it('adds no word of its own to the card\'s symbols and numbers under the labels', () => {
    for (const name of ['Acorn Woodpecker', 'Turkey Vulture', 'Emu']) {
      const words = tiles(byName(name)).map(tile => tile.text).join(' ')
      expect(words.replace(/\bcm\b/g, '')).withContext(name).not.toMatch(/\p{L}/u)
    }
  })

  it('takes the labels from the Other sheet when it arrives after the tiles were drawn, and says which are English', () => {
    const { el, fixture } = render(byName('Acorn Woodpecker'))
    const label = (at: number) => el.querySelectorAll('.tile')[at].querySelector('dt')
    // The English site marks nothing.
    expect(el.querySelectorAll('dt[lang]').length).toBe(0)

    store.setState({ app: { language: 'de', translatedContent: {
      Points: { Translated: 'Punkte' }, 'Continents ({n})': { Translated: 'Kontinente: {n}' },
    } } })
    fixture.detectChanges()
    expect(label(POINTS).textContent.trim()).toBe('Punkte')
    expect(label(POINTS).hasAttribute('lang')).toBe(false)
    expect(label(CONTINENTS).textContent.trim()).toBe('Kontinente: 2')
    // A label the language lacks is English, and says so.
    expect(label(NEST).textContent.trim()).toBe('Nest')
    expect(label(NEST).getAttribute('lang')).toBe('en')
    expect(label(NEST).getAttribute('dir')).toBe('ltr')
  })

  it('draws a bird that does not fly with the card\'s star over the arrow', () => {
    expect(tiles(byName('Emu'))[WINGSPAN]).toEqual({ label: 'Wingspan', text: '*', symbols: ['wingspan'] })
  })

  it('draws no food, any nest and no nest with the symbols the site has for them', () => {
    const vulture = tiles(byName('Turkey Vulture'))
    expect(vulture[FOOD].symbols).toEqual(['no-food'])
    expect(vulture[HABITAT].symbols).toEqual(['forest', 'grassland', 'wetland'])
    expect(vulture[POINTS].text).toBe(String(byName('Turkey Vulture')['Victory points']))
    expect(vulture[EGGS].text).toBe(String(byName('Turkey Vulture')['Egg limit']))
    // The number of the continents stands in the tile's label, once.
    expect(vulture[CONTINENTS].label).toBe('Continents (3)')
    expect(vulture[CONTINENTS].text).toBe('')

    expect(tiles(birds.find(card => card['Nest type'] === 'wild'))[NEST].symbols).toEqual(['star'])
    expect(tiles(birds.find(card => card['Nest type'] === 'none'))[NEST].symbols).toEqual(['none'])
  })

  // The one value the tiles say in a word, and only to a screen reader: both beak symbols drawn faint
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
    // The label says what the tile is, so the word under it says the value alone.
    expect(read(el)[BEAK]).toEqual({ label: 'Beak direction', text: 'Neither', symbols: [] })
    expect(beak().querySelector('.visually-hidden').textContent.trim()).toBe('Neither')
    expect(beak().textContent.replace(/\s+/g, ' ').trim()).toBe('Beak direction Neither')

    // What happens on a card's own address: the page is drawn first, the language file comes after.
    store.setState({ app: { translatedContent: {
      'Beak direction': { Translated: 'Schnabelrichtung' }, Neither: { Translated: 'Keine' },
    } } })
    fixture.detectChanges()
    expect(read(el)[BEAK]).toEqual({ label: 'Schnabelrichtung', text: 'Keine', symbols: [] })
  })

  // The power in words. The card's page has it here and nowhere else beside the drawn card: it used
  // to stand in a box of its own under the tiles, where everyone saw it a second time.
  describe('the power', () => {
    const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('.tiles > div'))
    // What the power's tile says under its label.
    const said = (row: Element) => row.querySelector('dd').textContent.replace(/\s+/g, ' ').trim()
    const label = (row: Element) => row.querySelector('dt').textContent.replace(/\s+/g, ' ').trim()
    const symbols = (part: Element) => Array.from(part.querySelectorAll('img')).map(img => img.getAttribute('alt'))

    it('is the last tile, after the eight tiles of the card\'s values, in the words of the card', () => {
      const { el } = render(byName('Acorn Woodpecker'))
      const row = rows(el)[8]

      expect(rows(el).length).toBe(9)
      expect(row).toBe(el.querySelector('.tiles').lastElementChild)
      expect(row.classList).toContain('power')
      // It is a tile of its own kind: one of the card's values has a tile's width, and this has the whole row.
      expect(el.querySelectorAll('.tile:not(.power)').length).toBe(8)
      expect(el.querySelectorAll('.power').length).toBe(1)
      // Its label names the power's colour, as the filters do.
      expect(label(row)).toBe('brown power')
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
        expect(label(row)).withContext(colour).toBe(`${colour} power`)
        // The tile is drawn on the tiles' paper whatever the kind: the words say it, no colour does.
        expect(Array.from(row.classList)).withContext(colour).toEqual(['tile', 'power'])
      }
      expect(Object.keys(POWER_TITLES).sort()).toEqual(['brown', 'pink', 'teal', 'white', 'yellow'])
    })

    it('draws the symbols that stand beside a power on the card before its words', () => {
      for (const [field, symbol] of [['Predator', 'predator'], ['Flocking', 'flocking'], ['Bonus card', 'bonus_cards']]) {
        const row = rows(render(birds.find(bird => bird[field] && bird['Power text'])).el).pop()
        expect(symbols(row.querySelector('.power-icons'))).withContext(field).toEqual([symbol])
        expect(row.querySelector('dd').firstElementChild.classList).withContext(field).toContain('power-icons')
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
