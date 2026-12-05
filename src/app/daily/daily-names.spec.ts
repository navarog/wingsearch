import { birdCards } from '../store/card-data'
import { nameSuggester } from '../store/name-suggest'
import { birdFinder } from './daily-names'

describe('daily guess box: finding a bird by its name', () => {
  const birds = birdCards.map(card => ({ id: card.id, names: [card['Common name']] }))
  const closest = nameSuggester(birds)
  const find = birdFinder(birds, (text, limit) => closest.suggest(text, limit))
  const names = (text: string, not = new Set<number>(), limit = 8) =>
    find(text, not, limit).map(id => birdCards.find(card => card.id === id)['Common name'])

  it('finds nothing for nothing', () => {
    expect(names('')).toEqual([])
    expect(names('   ')).toEqual([])
  })

  it('puts the whole name first, then names that start with what is typed', () => {
    expect(names('osprey')[0]).toBe('Osprey')
    expect(names('mall')[0]).toBe('Mallard')
    expect(names('barn')).toEqual(jasmine.arrayContaining(['Barn Owl', 'Barn Swallow']))
  })

  it('finds a bird by a later word of its name, and by words in any order', () => {
    expect(names('heron', new Set(), 20)).toContain('Great Blue Heron')
    expect(names('blue heron')[0]).toBe('Great Blue Heron')
    expect(names('wren bew')[0]).toBe('Bewick\'s Wren')
  })

  it('forgives capitals, accents, hyphens and apostrophes', () => {
    expect(names('KAKAPO')[0]).toBe('Kākāpō')
    expect(names('bewicks wren')[0]).toBe('Bewick\'s Wren')
    expect(names('black crowned night heron')[0]).toBe('Black-Crowned Night-Heron')
    expect(names('red-breasted nut')[0]).toBe('Red-Breasted Nuthatch')
  })

  it('forgives a misspelling, with the site\'s own matcher of close names', () => {
    expect(names('ospray')).toContain('Osprey')
    expect(names('malard')).toContain('Mallard')
    expect(names('kildeer')).toContain('Killdeer')
    expect(names('zzzzqqq')).toEqual([])
  })

  it('leaves out the birds already guessed, and lists no more than asked', () => {
    const osprey = birdCards.find(card => card['Common name'] === 'Osprey').id
    expect(names('osprey', new Set([osprey]))).not.toContain('Osprey')
    expect(names('a', new Set(), 5).length).toBe(5)
  })

  it('finds a bird by its name in the site\'s language and by its English name', () => {
    const german = birdFinder(
      [{ id: 1, names: ['Fischadler', 'Osprey'] }, { id: 2, names: ['Stockente', 'Mallard'] }],
      () => [])
    expect(german('fisch')).toEqual([1])
    expect(german('osprey')).toEqual([1])
    expect(german('mallard')).toEqual([2])
    expect(german('stock')).toEqual([2])
  })
})
