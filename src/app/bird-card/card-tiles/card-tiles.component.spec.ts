import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardTilesComponent } from './card-tiles.component'
import { IconizePipe } from '../../iconize.pipe'
import { TranslatePipe } from '../../translate.pipe'
import { birdCards } from '../../store/card-data'
import { BirdCard } from '../../store/app.interfaces'

const birds = birdCards as unknown as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// The tiles of a card's page: what the card says, in the card's own symbols and numbers, with a word
// under each for what it is.
describe('CardTilesComponent', () => {
  let store: MockStore

  const tiles = (card: BirdCard) => {
    const fixture = TestBed.createComponent(CardTilesComponent)
    fixture.componentInstance.card = card
    fixture.detectChanges()
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.tile')).map(tile => ({
      word: tile.querySelector('dt').textContent.trim(),
      text: tile.querySelector('dd').textContent.replace(/\s+/g, ' ').trim(),
      symbols: Array.from(tile.querySelectorAll('dd img')).map(img => img.getAttribute('alt')),
    }))
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CardTilesComponent, IconizePipe],
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
  })

  it('says what the Acorn Woodpecker\'s card says', () => {
    expect(tiles(byName('Acorn Woodpecker'))).toEqual([
      { word: 'Points', text: '5', symbols: ['point'] },
      { word: 'Habitat', text: '', symbols: ['forest'] },
      { word: 'Food cost', text: '+ +', symbols: ['seed', 'seed', 'seed'] },
      { word: 'Nest', text: '', symbols: ['cavity'] },
      { word: 'Egg limit', text: '4', symbols: ['smallegg'] },
      { word: 'Wingspan', text: '46 cm', symbols: [] },
      { word: 'Beak direction', text: '', symbols: ['beak_pointing_right'] },
      // The grey map, which is decoration, and the two continents laid over it.
      { word: 'Continents', text: '2', symbols: ['', 'North America', 'Central America'] },
    ])
  })

  it('writes out what has no symbol: a beak that faces neither way, a bird that does not fly', () => {
    const owl = tiles(byName('Barn Owl'))
    expect(owl.find(tile => tile.word === 'Beak direction')).toEqual({ word: 'Beak direction', text: 'Neither', symbols: [] })

    const emu = tiles(byName('Emu'))
    expect(emu.find(tile => tile.word === 'Wingspan').text).toBe('*')
  })

  it('draws no food, any nest and no nest with the symbols the site has for them', () => {
    const vulture = tiles(byName('Turkey Vulture'))
    expect(vulture.find(tile => tile.word === 'Food cost').symbols).toEqual(['no-food'])
    expect(vulture.find(tile => tile.word === 'Habitat').symbols).toEqual(['forest', 'grassland', 'wetland'])

    expect(tiles(birds.find(card => card['Nest type'] === 'wild')).find(tile => tile.word === 'Nest').symbols).toEqual(['star'])
    expect(tiles(birds.find(card => card['Nest type'] === 'none')).find(tile => tile.word === 'Nest').symbols).toEqual(['none'])
  })

  it('takes its words from the Other sheet, and follows it when it arrives after the tiles were drawn', () => {
    const fixture = TestBed.createComponent(CardTilesComponent)
    fixture.componentInstance.card = byName('Acorn Woodpecker')
    fixture.detectChanges()
    const words = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('dt')).map(dt => dt.textContent.trim())
    expect(words()).toEqual(['Points', 'Habitat', 'Food cost', 'Nest', 'Egg limit', 'Wingspan', 'Beak direction', 'Continents'])

    // What happens on a card's own address: the page is drawn first, the language file comes after.
    store.setState({ app: { translatedContent: { Points: { Translated: 'Punkte' }, Wingspan: { Translated: 'Spannweite' } } } })
    fixture.detectChanges()
    expect(words()).toEqual(['Punkte', 'Habitat', 'Food cost', 'Nest', 'Egg limit', 'Spannweite', 'Beak direction', 'Continents'])
  })
})
