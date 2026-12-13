import { BonusCard, SearchQuery } from '../store/app.interfaces'
import { beakSide, everything, showsEverything } from '../store/filter-choice'
import { Said, rangeWords } from '../store/typed-range'
import { RANGE_STEPS, defaultQuery, stepsOf } from '../store/view-address'
import { phrase } from '../phrase'
import {
  BEAK_TILES, EXPANSION_TILES, FOOD_TILES, GROUP_PICTURES, HABITAT_TILES, KIND_TILES, NEST_TILES, PACK_TILES, POWER_TILES, Tile
} from './filter-tiles'

/**
 * What the filters have set: one entry for each filter that takes something out of the list. The
 * chips in the row with the count, the line at the head of each group and the number on the button
 * that shows the filters are all made of this one list, so they cannot disagree.
 *
 * It reads the form's query and nothing else. A filter that only a search read as a sentence set
 * is not in the form's query and so not here; neither is the language, which is no filter.
 *
 * - A filter of three states (a habitat, a food) is an entry while it is on or turned round.
 * - A row a bird has one value of (nest, power colour) has an entry for each value that is kept
 *   while the row filters, and none while it shows everything.
 * - A group of switches that are on from the start (the kinds of card, the expansions, the promo
 *   packs) has entries only while it narrows the list: one for each switch that is on.
 * - A set of steps, a typed range, the way a beak points, the rulings and the Fan Art Pack are one
 *   entry each, and each chosen bonus card is one.
 */
export type FilterGroup = 'kind' | 'habitat' | 'food' | 'nest' | 'power' | 'eggs' | 'points' | 'wingspan' | 'cost' | 'beak'
  | 'bonus' | 'expansions' | 'packs' | 'rulings' | 'fan-art'

export interface SetFilter {
  group: FilterGroup
  /** What tells this entry from every other: the group and the value. */
  id: string
  /** What the chip says. */
  said: Said
  /** What the head of the group says: the chip's words without the group's name. */
  short: Said
  /** The birds that have it are left out: the chip says "not" before the words. */
  out?: boolean
  /** The file of the picture on the chip, or a glyph of the icon font. */
  picture?: string
  glyph?: string
  /** The query without this filter. */
  without: (query: SearchQuery) => SearchQuery
}

/** Which power colours and foods have a tile: one that no switched-on set has is not offered. */
export interface Offered {
  powers: string[]
  foods: string[]
  /** The Fan Art Pack's switch is drawn and on. The form says it: this file reads nothing of that filter. */
  artPack: boolean
}

const BEAK_HEADING = phrase('Beak direction')

/** A group of switches: with the last one that is on switched off, every one is on again. */
const switchedOff = <Group extends object>(group: Group, value: string, values: string[]): Group => {
  const next = { ...group, [value]: false }
  return values.some(each => next[each]) ? next : { ...group, ...Object.fromEntries(values.map(each => [each, true])) }
}

/** The words of a set of steps: one number, a whole run, or the numbers. */
const stepsWords = (steps: number[], one: Said, many: (n: string | number) => Said, run: (lo: number, hi: number) => Said): Said => {
  const whole = steps.every((step, at) => at === 0 || step === steps[at - 1] + 1)
  return steps.length === 1 ? (steps[0] === 1 ? one : many(steps[0]))
    : whole ? run(steps[0], steps[steps.length - 1]) : many(steps.join(', '))
}

export const whatIsSet = (query: SearchQuery, offered: Offered, bonusCards: BonusCard[]): SetFilter[] => {
  const set: SetFilter[] = []
  const entry = (group: FilterGroup, tile: Tile, without: SetFilter['without'], out = false): SetFilter =>
    ({ group, id: `${group}:${tile.value}`, said: { text: tile.chip }, short: { text: tile.chip }, picture: tile.picture, out, without })

  /**
   * A group of which nothing is kept: every switch of it off, as a visitor's presses can leave the
   * kinds of card and the sets, or no value in the list, as an address can say it (`?power=`). The
   * list has no card of the group then. It is one entry: the chip says "not" and the group's name,
   * the line at the group's head "not any", and a press on the chip shows everything of the group again.
   */
  const noneKept = (group: FilterGroup, heading: string, all: (from: SearchQuery) => SearchQuery) =>
    set.push({ group, id: `${group}:none`, said: { text: heading }, short: { text: phrase('any') }, out: true, without: all })

  // The kinds of card: switches that are on from the start.
  const kinds = KIND_TILES.map(tile => tile.value)
  if (!kinds.some(kind => query.stats[kind])) {
    noneKept('kind', phrase('Card kind'), from => (
        { ...from, stats: { ...from.stats, ...Object.fromEntries(kinds.map(kind => [kind, true])) } }
    ))
  } else if (!showsEverything(query.stats as any, kinds)) {
    KIND_TILES.filter(tile => query.stats[tile.value]).forEach(tile => set.push(entry('kind', tile,
      from => ({ ...from, stats: { ...from.stats, ...switchedOff(from.stats as any, tile.value, kinds) } }))))
  }
  HABITAT_TILES.filter(tile => query.stats.habitat[tile.value]).forEach(tile => set.push(entry('habitat', tile,
    from => ({ ...from, stats: { ...from.stats, habitat: { ...from.stats.habitat, [tile.value]: 0 } } }),
    query.stats.habitat[tile.value] === 2)))
  FOOD_TILES.filter(tile => query.food[tile.value]).forEach(tile => set.push(entry('food', tile,
    from => ({ ...from, food: { ...from.food, [tile.value]: 0 } }), query.food[tile.value] === 2)))

  // Nest and power colour: a bird has one of each. Taking the last kept value away shows every value again.
  const nests = NEST_TILES.map(tile => tile.value)
  if (!nests.some(nest => query.nest[nest])) {
    noneKept('nest', phrase('Nest'), from => ({ ...from, nest: everything(from.nest) }))
  } else if (!showsEverything(query.nest, nests)) {
    NEST_TILES.filter(tile => query.nest[tile.value]).forEach(tile => set.push(entry('nest', tile,
      from => ({ ...from, nest: switchedOff(from.nest, tile.value, nests) }))))
  }
  if (!offered.powers.some(power => query.colors[power])) {
    noneKept('power', phrase('Power colour'), from => ({ ...from, colors: everything(from.colors) }))
  } else if (!showsEverything(query.colors, offered.powers)) {
    const kept = POWER_TILES.filter(tile => offered.powers.includes(tile.value) && query.colors[tile.value])
    kept.forEach(tile => set.push(entry('power', tile,
      from => ({
        ...from,
        colors: offered.powers.some(each => each !== tile.value && from.colors[each])
          ? { ...from.colors, [tile.value]: false } : everything(from.colors),
      }))))
  }

  const defaults = defaultQuery()
  const eggs = stepsOf(query.eggs, RANGE_STEPS.eggs)
  if (eggs.length < RANGE_STEPS.eggs.length) {
    const said = stepsWords(eggs, { text: phrase('1 egg') },
      n => ({ text: phrase('{n} eggs'), fill: { n } }), (lo, hi) => ({ text: phrase('{lo} to {hi} eggs'), fill: { lo, hi } }))
    set.push({
      group: 'eggs', id: 'eggs', said, short: said, picture: GROUP_PICTURES.eggs, without: from => ({ ...from, eggs: defaults.eggs }),
    })
  }
  const points = rangeWords('points', query.points)
  if (points) {
    set.push({
      group: 'points', id: 'points', said: { text: phrase('points {range}'), fill: { range: points } }, short: points,
      picture: GROUP_PICTURES.points, without: from => ({ ...from, points: defaults.points }),
    })
  }
  const wingspan = rangeWords('wingspan', query.wingspan)
  if (wingspan) {
    set.push({
      group: 'wingspan', id: 'wingspan', said: { text: phrase('wingspan {range}'), fill: { range: wingspan } }, short: wingspan,
      picture: GROUP_PICTURES.wingspan, without: from => ({ ...from, wingspan: defaults.wingspan }),
    })
  }
  const cost = stepsOf(query.foodCost, RANGE_STEPS.foodCost)
  if (cost.length < RANGE_STEPS.foodCost.length) {
    const many = (n: string | number): Said => ({ text: phrase('cost {n}'), fill: { n } })
    const said = stepsWords(cost, many(1), many, (lo, hi) => ({ text: phrase('cost {lo} to {hi}'), fill: { lo, hi } }))
    set.push({
      group: 'cost', id: 'cost', said, short: said, picture: GROUP_PICTURES.cost,
      without: from => ({ ...from, foodCost: defaults.foodCost }),
    })
  }

  // The way a beak points: one entry while the row is not "both".
  const side = beakSide(query.beak)
  if (side) {
    const tile = BEAK_TILES.find(each => each.value === side)
    const said: Said = side === 'neither'
      ? { head: { text: BEAK_HEADING }, of: { text: tile.chip } }
      : { text: tile.chip }
    set.push({
      group: 'beak', id: 'beak', said, short: { text: tile.word }, picture: tile.picture,
      without: from => ({ ...from, beak: defaults.beak }),
    })
  }

  query.bonus.forEach(id => {
    const card = bonusCards.find(each => each.id === id)
    const said: Said = { text: phrase('fits {name}'), fill: { name: { plain: card ? card['Bonus card'] : String(id) } } }
    set.push({
      group: 'bonus', id: `bonus:${id}`, said, short: said, picture: GROUP_PICTURES.bonus,
      without: from => ({ ...from, bonus: from.bonus.filter(each => each !== id) }),
    })
  })

  // The sets a player has: switches that are on from the start, like the kinds of card.
  const expansions = EXPANSION_TILES.map(tile => tile.value)
  if (!expansions.some(expansion => query.expansion[expansion])) {
    noneKept('expansions', phrase('Expansions'), from => (
        { ...from, expansion: everything(from.expansion as any) as typeof from.expansion }
    ))
  } else if (!showsEverything(query.expansion as any, expansions)) {
    EXPANSION_TILES.filter(tile => query.expansion[tile.value]).forEach(tile => set.push(entry('expansions', tile,
      from => ({ ...from, expansion: switchedOff(from.expansion, tile.value, expansions) }))))
  }
  const packs = PACK_TILES.map(tile => tile.value)
  if (!packs.some(pack => query.promoPack[pack])) {
    noneKept('packs', phrase('Promo packs'), from => ({ ...from, promoPack: everything(from.promoPack as any) as typeof from.promoPack }))
  } else if (!showsEverything(query.promoPack as any, packs)) {
    PACK_TILES.filter(tile => query.promoPack[tile.value]).forEach(tile => set.push(entry('packs', tile,
      from => ({ ...from, promoPack: switchedOff(from.promoPack, tile.value, packs) }))))
  }

  if (query.stats.rulings) {
    const said: Said = { text: phrase('Official rulings') }
    set.push({
      group: 'rulings', id: 'rulings', said, short: said, glyph: 'gavel',
      without: from => ({ ...from, stats: { ...from.stats, rulings: false } }),
    })
  }
  if (offered.artPack) {
    const said: Said = { text: phrase('Fan Art Pack') }
    set.push({ group: 'fan-art', id: 'fan-art', said, short: said, glyph: 'palette', without: from => ({ ...from, fanArt: false }) })
  }
  return set
}

/** The lookup, as much of it as saying a thing needs (TranslatePipe). */
export interface Lookup {
  transform(text: string, fill?: { [name: string]: string | number }): string
  inEnglish(text: string): boolean
}

/** A thing said, in the visitor's language: each text looked up, and its places filled after that. */
export const sayIt = (said: Said | string | number, lookup: Lookup): string => {
  if (typeof said !== 'object')
    return String(said)
  if ('plain' in said)
    return said.plain
  if ('head' in said)
    return `${sayIt(said.head, lookup)}: ${sayIt(said.of, lookup)}`
  const fill = Object.fromEntries(Object.entries(said.fill ?? {}).map(([place, part]) => [place, sayIt(part, lookup)]))
  return lookup.transform(said.text, fill)
}

/** The texts of the sheet a thing said is made of. */
const rowsOf = (said: Said | string | number): string[] => typeof said !== 'object' || 'plain' in said ? []
  : 'head' in said ? [...rowsOf(said.head), ...rowsOf(said.of)]
    : [said.text, ...Object.values(said.fill ?? {}).flatMap(rowsOf)]

/**
 * Whether a thing said is English inside another language: every text it is made of is. Made of a
 * text the language has and one it lacks, it is said to be neither.
 */
export const saidInEnglish = (said: Said | string | number, lookup: Lookup): boolean => {
  const rows = rowsOf(said)
  return rows.length > 0 && rows.every(row => lookup.inEnglish(row))
}
