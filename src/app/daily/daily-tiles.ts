import { CLUES, ClueKey, ClueRow, ClueValues } from './daily-clues'
import { Words } from './daily-translate'
import { WORDS, fill } from './daily-words'

/**
 * What a tile shows and says. A tile is one clue of one guess: the guessed bird's own value, drawn
 * with the site's icons, and how it compares with the day's bird.
 *
 * The comparison is never told by colour alone. Each of the five states has a mark of its own on
 * the tile (`MARKS`), and each tile has a sentence for a screen reader, such as
 * "Wingspan: 120 cm. The answer's is larger."
 */

/**
 * `part` is for habitat and food (some in common), `close` and `far` for the three numbers: an
 * arrow towards the day's bird, one when the number is within the margin and two when it is not.
 * `own` is a value with nothing to compare it with: the day's bird's own, in the reveal.
 */
export type TileState = 'hit' | 'part' | 'close' | 'far' | 'miss' | 'own'

/**
 * Each of these is a character one of the site's own fonts holds, so no mark is left to whatever
 * font a visitor's device has: `=` is drawn in Jost, the other four in Cardenio Modern. No font of
 * the site has a tick. `e2e/daily.spec.ts` asks the browser which font drew each.
 */
export const MARKS = { hit: '=', part: '≈', miss: '×', up: '↑', down: '↓' }

export interface Tile {
  key: ClueKey
  state: TileState
  /** The mark of the state: `=`, `≈`, `↑`, `↓`, `↑↑`, `↓↓` or `×`; none for `own`. */
  mark: string
  /** The site's icons that show the value, as names of files in `assets/icons/png`. */
  icons: string[]
  /** The value in figures or a word, where it has one beside or instead of the icons. */
  text: string
  /** The colour of the power's row, for the tile of the power. */
  swatch: string
  /** The whole tile in words. */
  spoken: string
  /**
   * Whether those words are the English ones, and whether the word the tile prints is. Where the
   * site is shown in another language, the tile and the word then say that they are English
   * (`appEnglish`); on the English site nothing is marked.
   */
  english: boolean
  textEnglish: boolean
}

/** What a tile says of its own words: see `Tile.english`. A figure or a dash is no word. */
const inEnglish = (spoken: string, englishSpoken: string, text: string, englishText: string) => ({
  english: spoken === englishSpoken,
  textEnglish: /\p{L}/u.test(text) && text === englishText,
})

const NEST_ICONS: Record<string, string> = { bowl: 'bowl', cavity: 'cavity', ground: 'ground', platform: 'platform', wild: 'star' }

const iconsOf = (key: ClueKey, values: ClueValues): string[] => {
  switch (key) {
    case 'habitat': return values.habitat
    case 'food': return values.food.length ? values.food : ['no-food']
    case 'nest': return NEST_ICONS[values.nest] ? [NEST_ICONS[values.nest]] : []
    case 'wingspan': return ['wingspan']
    case 'points': return ['point']
    case 'eggs': return ['egg']
    default: return []
  }
}

/** The value as a screen reader says it. */
const valueOf = (key: ClueKey, values: ClueValues, w: Words): string => {
  switch (key) {
    case 'habitat': return values.habitat.map(habitat => w(WORDS.habitat[habitat])).join(', ')
    case 'food': return values.food.length ? values.food.map(food => w(WORDS.food[food])).join(', ') : w(WORDS.food.none)
    case 'nest': return w(WORDS.nest[values.nest] ?? values.nest)
    case 'wingspan': return values.wingspan === null ? w(WORDS.flightless) : w(WORDS.cm, { n: values.wingspan })
    case 'power': return w(WORDS.power[values.power] ?? values.power)
    default: return String(values[key])
  }
}

/** The value as the tile prints it, where the icons do not already say it. */
const textOf = (key: ClueKey, values: ClueValues, w: Words): string => {
  switch (key) {
    case 'nest': return NEST_ICONS[values.nest] ? '' : '–'
    case 'wingspan': return values.wingspan === null ? '*' : String(values.wingspan)
    case 'points': return String(values.points)
    case 'eggs': return String(values.eggs)
    case 'power': return values.power === 'none' ? '–' : w(WORDS.power[values.power] ?? values.power)
    default: return ''
  }
}

const NUMBER_WORDS: Partial<Record<ClueKey, Record<string, string>>> = {
  wingspan: {
    nearup: WORDS.verdict.closeLarger, neardown: WORDS.verdict.closeSmaller, missup: WORDS.verdict.larger, missdown: WORDS.verdict.smaller,
  },
  points: {
    nearup: WORDS.verdict.closeMore, neardown: WORDS.verdict.closeFewer, missup: WORDS.verdict.more, missdown: WORDS.verdict.fewer,
  },
  eggs: {
    nearup: WORDS.verdict.closeMore, neardown: WORDS.verdict.closeFewer, missup: WORDS.verdict.more, missdown: WORDS.verdict.fewer,
  },
}

/** The seven tiles of a guess: `values` are the guessed bird's, `row` is how they compare with the day's bird's. */
export function tilesOf(values: ClueValues, row: ClueRow, w: Words): Tile[] {
  return CLUES.map(key => {
    const { verdict, towards } = row[key]
    const near = verdict === 'near'
    const state: TileState = verdict === 'hit' ? 'hit' : towards ? (near ? 'close' : 'far') : near ? 'part' : 'miss'
    const arrow = towards ? MARKS[towards] : ''
    const mark = state === 'close' ? arrow : state === 'far' ? arrow + arrow : MARKS[state]
    const said = towards
      ? NUMBER_WORDS[key][verdict + towards]
      : verdict === 'hit' ? WORDS.verdict.hit : near ? WORDS.verdict.part : WORDS.verdict.miss
    const spoken = (words: Words) => `${words(WORDS.clue[key])}: ${valueOf(key, values, words)}. ${words(said)}`
    return {
      key,
      state,
      mark,
      icons: iconsOf(key, values),
      text: textOf(key, values, w),
      swatch: key === 'power' && values.power !== 'none' ? values.power : '',
      spoken: spoken(w),
      ...inEnglish(spoken(w), spoken(fill), textOf(key, values, w), textOf(key, values, fill)),
    }
  })
}

/** The seven values of a bird by themselves, as tiles without a mark: the day's bird's, once the game is over. */
export function ownTiles(values: ClueValues, w: Words): Tile[] {
  return CLUES.map(key => {
    const spoken = (words: Words) => `${words(WORDS.clue[key])}: ${valueOf(key, values, words)}.`
    return {
      key,
      state: 'own',
      mark: '',
      icons: iconsOf(key, values),
      text: textOf(key, values, w),
      swatch: key === 'power' && values.power !== 'none' ? values.power : '',
      spoken: spoken(w),
      ...inEnglish(spoken(w), spoken(fill), textOf(key, values, w), textOf(key, values, fill)),
    }
  })
}

/** A row in one sentence, for the row's own label and for the announcement after a guess. */
export const rowSpoken = (tiles: Tile[]): string => tiles.map(tile => tile.spoken).join(' ')
