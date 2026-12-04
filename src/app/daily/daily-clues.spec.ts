import { birdCards } from '../store/card-data'
import { CLOSE, CLUES, ClueValues, GUESS_LIMIT, allMatch, compare, rowKey, valuesOf } from './daily-clues'
import { inPool } from './daily-schedule'
import { WORDS } from './daily-words'

// How a guess is compared with the day's bird. The limit of eight guesses, the three margins and
// the choice of seven clues come from playing every bird of the pool with modelled players; the
// numbers these rules give on the real card data are pinned at the end, so a change of a rule or
// of the data that changes the game says so here.
describe('daily clues', () => {
  const bird = (over: Partial<ClueValues> = {}): ClueValues =>
    ({ habitat: ['forest'], food: ['seed'], nest: 'bowl', wingspan: 30, points: 3, eggs: 2, power: 'brown', ...over })
  const clue = (guess: Partial<ClueValues>, answer: Partial<ClueValues>, key: typeof CLUES[number]) =>
    compare(bird(guess), bird(answer))[key]

  it('has seven clues, in the order of the tiles, and eight guesses', () => {
    expect([...CLUES]).toEqual(['habitat', 'food', 'nest', 'wingspan', 'points', 'eggs', 'power'])
    expect(GUESS_LIMIT).toBe(8)
    expect(CLOSE).toEqual({ wingspan: 10, points: 1, eggs: 1 })
  })

  // The how-to-play sheet says the margins in words, in a sentence of its own. A margin that
  // changes here has to change there, and in the workbooks' row of that sentence.
  it('has the margins the how-to-play sheet names', () => {
    expect(WORDS.helpClose).toContain(`Close is within ${CLOSE.wingspan} cm, ${CLOSE.points} point or ${CLOSE.eggs} egg.`)
  })

  it('habitat and food: a match for the same set, partly for a shared member, else no match', () => {
    expect(clue({ habitat: ['forest', 'wetland'] }, { habitat: ['wetland', 'forest'] }, 'habitat')).toEqual({ verdict: 'hit' })
    expect(clue({ habitat: ['forest', 'wetland'] }, { habitat: ['wetland'] }, 'habitat')).toEqual({ verdict: 'near' })
    expect(clue({ habitat: ['forest'] }, { habitat: ['forest', 'grassland', 'wetland'] }, 'habitat')).toEqual({ verdict: 'near' })
    expect(clue({ habitat: ['forest'] }, { habitat: ['wetland'] }, 'habitat')).toEqual({ verdict: 'miss' })
    expect(clue({ food: [] }, { food: [] }, 'food')).toEqual({ verdict: 'hit' })
    expect(clue({ food: [] }, { food: ['fish'] }, 'food')).toEqual({ verdict: 'miss' })
    expect(clue({ food: ['fish', 'seed'] }, { food: ['fish', 'rodent'] }, 'food')).toEqual({ verdict: 'near' })
  })

  it('nest and power colour: a match or not, and never partly', () => {
    expect(clue({ nest: 'cavity' }, { nest: 'cavity' }, 'nest')).toEqual({ verdict: 'hit' })
    expect(clue({ nest: 'cavity' }, { nest: 'wild' }, 'nest')).toEqual({ verdict: 'miss' })
    expect(clue({ power: 'none' }, { power: 'none' }, 'power')).toEqual({ verdict: 'hit' })
    expect(clue({ power: 'pink' }, { power: 'teal' }, 'power')).toEqual({ verdict: 'miss' })
  })

  it('the three numbers: a match, close within the margin, and an arrow towards the day\'s bird', () => {
    expect(clue({ wingspan: 30 }, { wingspan: 30 }, 'wingspan')).toEqual({ verdict: 'hit' })
    expect(clue({ wingspan: 30 }, { wingspan: 40 }, 'wingspan')).toEqual({ verdict: 'near', towards: 'up' })
    expect(clue({ wingspan: 30 }, { wingspan: 41 }, 'wingspan')).toEqual({ verdict: 'miss', towards: 'up' })
    expect(clue({ wingspan: 30 }, { wingspan: 20 }, 'wingspan')).toEqual({ verdict: 'near', towards: 'down' })
    expect(clue({ wingspan: 30 }, { wingspan: 19 }, 'wingspan')).toEqual({ verdict: 'miss', towards: 'down' })
    expect(clue({ points: 3 }, { points: 4 }, 'points')).toEqual({ verdict: 'near', towards: 'up' })
    expect(clue({ points: 3 }, { points: 5 }, 'points')).toEqual({ verdict: 'miss', towards: 'up' })
    expect(clue({ eggs: 2 }, { eggs: 1 }, 'eggs')).toEqual({ verdict: 'near', towards: 'down' })
    expect(clue({ eggs: 4 }, { eggs: 1 }, 'eggs')).toEqual({ verdict: 'miss', towards: 'down' })
  })

  it('a flightless bird has no wingspan: a match with another, and no arrow to or from one', () => {
    expect(clue({ wingspan: null }, { wingspan: null }, 'wingspan')).toEqual({ verdict: 'hit' })
    expect(clue({ wingspan: null }, { wingspan: 100 }, 'wingspan')).toEqual({ verdict: 'miss' })
    expect(clue({ wingspan: 100 }, { wingspan: null }, 'wingspan')).toEqual({ verdict: 'miss' })
  })

  it('reads the seven values off a card', () => {
    const named = (name: string) => valuesOf(birdCards.find(card => card['Common name'] === name))
    expect(named('Osprey'))
      .toEqual({ habitat: ['wetland'], food: ['fish'], nest: 'platform', wingspan: 160, points: 5, eggs: 2, power: 'brown' })
    expect(named('Emu').wingspan).toBeNull()
    expect(named('American Crow').habitat).toEqual(['forest', 'grassland', 'wetland'])
    expect(named('American Crow').food).toEqual(['wild'])
    // A bird without a power, and one that costs no food.
    expect(birdCards.filter(card => valuesOf(card).power === 'none').length).toBe(6)
    expect(birdCards.some(card => valuesOf(card).food.length === 0)).toBe(true)
  })

  // What the page says on such a day rests on this: a guess can match on all seven clues and
  // still not be the day's bird. With these seven clues that is one pair of the pool.
  it('one pair of birds of the pool shares all seven clues', () => {
    const groups = new Map<string, string[]>()
    for (const card of birdCards.filter(inPool)) {
      const key = JSON.stringify(valuesOf(card))
      groups.set(key, [...groups.get(key) ?? [], card['Common name']])
    }
    const shared = [...groups.values()].filter(names => names.length > 1)
    expect(shared).toEqual([['Mountain Chickadee', 'Red-Breasted Nuthatch']])
    const [a, b] = shared[0].map(name => valuesOf(birdCards.find(card => card['Common name'] === name)))
    expect(allMatch(compare(a, b))).toBe(true)
    expect(rowKey(compare(a, b))).toBe('hhhhhhh')
  })
})
