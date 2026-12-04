import { birdCards } from '../store/card-data'
import { CLUES, compare, valuesOf } from './daily-clues'
import { MARKS, ownTiles, rowSpoken, tilesOf } from './daily-tiles'
import { fill } from './daily-words'

// The page's words go through the site's translation; these specs read them in English.
const w = (text: string, values?: Record<string, string | number>) => fill(text, values)
const named = (name: string) => valuesOf(birdCards.find(card => card['Common name'] === name))
const tiles = (guess: string, answer: string) => tilesOf(named(guess), compare(named(guess), named(answer)), w)

describe('daily tiles', () => {
  it('gives each state a mark of its own, so none is told by colour alone', () => {
    const row = tiles('Mallard', 'Trumpeter Swan')
    const marks = new Map(row.map(tile => [tile.state, tile.mark]))
    const all = new Map<string, string>()
    for (const guess of ['Mallard', 'Osprey', 'Barn Owl', 'Emu', 'American Crow', 'Killdeer'])
      for (const answer of ['Trumpeter Swan', 'Osprey', 'House Wren', 'Common Loon'])
        for (const tile of tiles(guess, answer)) {
          const mark = tile.mark.replace(/↓/g, '↑')
          expect(all.get(tile.state) ?? mark).withContext(tile.state).toBe(mark)
          all.set(tile.state, mark)
        }
    expect([...all.keys()].sort()).toEqual(['close', 'far', 'hit', 'miss', 'part'])
    expect(new Set(all.values()).size).toBe(5)
    expect(all.get('hit')).toBe(MARKS.hit)
    // Characters the site's own fonts hold: Jost the equals sign, Cardenio Modern the rest. A tick is in neither.
    expect(MARKS).toEqual({ hit: '=', part: '≈', miss: '×', up: '↑', down: '↓' })
    expect(all.get('part')).toBe(MARKS.part)
    expect(all.get('close')).toBe('↑')
    expect(all.get('far')).toBe('↑↑')
    expect(all.get('miss')).toBe(MARKS.miss)
    expect(marks.size).toBeGreaterThan(1)
  })

  it('points the arrow towards the day\'s bird', () => {
    const [, , , wingspan, points, eggs] = tiles('Mallard', 'Trumpeter Swan')
    expect(wingspan).toEqual(jasmine.objectContaining({ key: 'wingspan', state: 'far', mark: '↑↑', text: '89' }))
    expect(points.mark).toBe('↑↑')
    expect(eggs.mark).toBe('↓↓')
    expect(tiles('Trumpeter Swan', 'Mallard')[3].mark).toBe('↓↓')
  })

  it('says each tile in a sentence: the clue, the value, and how the day\'s bird compares', () => {
    expect(tiles('Mallard', 'Trumpeter Swan').map(tile => tile.spoken)).toEqual([
      'Habitat: wetland. A match.',
      'Food: invertebrate, seed. Partly: some in common.',
      'Nest: ground. A match.',
      'Wingspan: 89 cm. The answer\'s is larger.',
      'Points: 0. The answer has more.',
      'Eggs: 4. The answer has fewer.',
      'Power: brown. No match.',
    ])
    expect(tiles('Barn Owl', 'Common Loon')[4].spoken).toBe('Points: 5. Close. The answer has more.')
    expect(tiles('Bald Eagle', 'Osprey')[5].spoken).toBe('Eggs: 1. Close. The answer has more.')
    expect(tiles('Bald Eagle', 'Osprey')[3].spoken).toBe('Wingspan: 203 cm. The answer\'s is smaller.')
    expect(tiles('Trumpeter Swan', 'Osprey')[6].spoken).toBe('Power: no power. No match.')
    expect(tiles('Emu', 'Osprey')[3].spoken).toBe('Wingspan: flightless. No match.')
    expect(tiles('American Crow', 'Osprey')[1].spoken).toBe('Food: any food. No match.')
    expect(rowSpoken(tiles('Osprey', 'Osprey'))).toBe(
      'Habitat: wetland. A match. Food: fish. A match. Nest: platform. A match. Wingspan: 160 cm. A match. '
      + 'Points: 5. A match. Eggs: 2. A match. Power: brown. A match.')
  })

  it('draws every value with an icon the site has, a figure or a word', () => {
    const drawn = new Set<string>()
    for (const card of birdCards) {
      const values = valuesOf(card)
      for (const tile of tilesOf(values, compare(values, values), w)) {
        expect(tile.icons.length > 0 || tile.text !== '' || tile.swatch !== '').withContext(`${card['Common name']} ${tile.key}`).toBe(true)
        tile.icons.forEach(icon => drawn.add(icon))
        expect(tile.spoken).not.toContain('undefined')
      }
    }
    expect([...drawn].sort()).toEqual([
      'bowl', 'cavity', 'egg', 'fish', 'forest', 'fruit', 'grassland', 'ground', 'invertebrate', 'nectar', 'no-food', 'platform',
      'point', 'rodent', 'seed', 'star', 'wetland', 'wild', 'wingspan',
    ])
  })

  it('shows the day\'s bird\'s own values without a mark', () => {
    const own = ownTiles(named('Osprey'), w)
    expect(own.map(tile => tile.key)).toEqual([...CLUES])
    expect(own.every(tile => tile.state === 'own' && tile.mark === '')).toBe(true)
    expect(own[3].spoken).toBe('Wingspan: 160 cm.')
  })
})
