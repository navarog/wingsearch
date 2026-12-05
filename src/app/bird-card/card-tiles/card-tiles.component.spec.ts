import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardTilesComponent } from './card-tiles.component'
import { IconizePipe } from '../../iconize.pipe'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'
import { birdCards } from '../../store/card-data'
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

  const tiles = (card: BirdCard) => {
    const fixture = TestBed.createComponent(CardTilesComponent)
    fixture.componentInstance.card = card
    fixture.detectChanges()
    return read(fixture.nativeElement)
  }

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
})
