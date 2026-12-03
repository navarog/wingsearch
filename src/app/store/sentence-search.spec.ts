import { SearchQuery } from './app.interfaces'
import { Filter, narrowQuery, nameIndex, Phrase, sentenceReader, stem, stillTyped, SYNONYMS, tokenize } from './sentence-search'

/**
 * The parser on its own: plain functions, no store. What the reducer does with a reading -- when it is
 * used at all, what happens to the leftover words, the filter panel -- is in sentence-search.reducer.spec.ts,
 * and the measured quality on the query sets in sentence-search.eval.spec.ts.
 */

const NAMES = [
    'Forest Owlet', 'Fish Crow', 'Pink-Eared Duck', 'Common Teal', 'Prairie Falcon', 'Anna\'s Hummingbird',
    'European Robin', 'White Stork', 'Great Blue Heron', 'Brown Pelican', 'Kākāpō', 'Bowl Maker',
]

// Bonus cards, which count as a name only in full.
const WHOLE_NAMES = ['Large Bird Specialist', 'Wetland Scientist', 'Falconer']

const reader = sentenceReader(() => NAMES, {}, () => WHOLE_NAMES)

const labelOf = (phrase: Phrase): string => phrase.label.map(part => part.key || part.text).join(' ')

// A reading the way a player sees it: the chips' labels, and the words left for the text search.
const read = (text: string, asText: string[] = []): [string[], string] => {
    const { phrases, rest } = reader.read(text, asText)
    return [phrases.map(labelOf), rest.map(({ word }) => word).join(' ')]
}

const filtersOf = (text: string): Filter[] => reader.read(text).phrases.map(phrase => phrase.filter)

const each = (cases: [string, string[], string][]) =>
    cases.forEach(([text, chips, rest]) => expect([text, ...read(text)]).toEqual([text, chips, rest]))

describe('reading a search as a sentence', () => {

    describe('tokenize', () => {
        it('lower-cases, folds diacritics and drops punctuation', () => {
            expect(tokenize('WETLAND   Birds!!')).toEqual(['wetland', 'birds'])
            expect(tokenize('Kākāpō, “nest” — forest/wetland')).toEqual(['kakapo', 'nest', 'forest', 'wetland'])
        })

        it('splits a number from what it is stuck to, and keeps the comparison signs', () => {
            expect(tokenize('30cm')).toEqual(['30', 'cm'])
            expect(tokenize('5+ points')).toEqual(['5', '+', 'points'])
            expect(tokenize('<30')).toEqual(['<', '30'])
            expect(tokenize('≥5')).toEqual(['>=', '5'])
        })

        it('keeps an apostrophe inside a word, whichever one was typed', () => {
            expect(tokenize('don’t')).toEqual(['don\'t'])
            expect(tokenize('\'quoted\'')).toEqual(['quoted'])
        })

        it('gives nothing for nothing', () => {
            expect(tokenize('')).toEqual([])
            expect(tokenize(undefined)).toEqual([])
            expect(tokenize(' ?! ')).toEqual([])
        })
    })

    describe('the vocabulary', () => {
        it('reads the habitats, and the words players use for them', () => {
            each([
                ['wetland birds', ['Wetland'], ''],
                ['birds of the woods', ['Forest'], ''],
                ['prairie birds', ['Grassland'], ''],
                ['Wetland,forest', ['Wetland', 'Forest'], ''],
            ])
            expect(filtersOf('marsh')).toEqual([{ habitat: 'wetland' }])
        })

        it('reads a food as what the bird eats', () => {
            each([
                ['birds that eat fish', ['eats fish'], ''],
                ['seed eaters', ['eats seed'], ''],
                ['insects', ['eats invertebrate'], ''],
                ['berries and mice', ['eats fruit', 'eats rodent'], ''],
                ['any food', ['eats wild food'], ''],
            ])
            expect(filtersOf('worms')).toEqual([{ food: 'invertebrate' }])
        })

        it('reads the nests, and wants the word nest for the ground', () => {
            each([
                ['birds with a bowl nest', ['bowl nest'], ''],
                ['platform nesters', ['platform nest'], ''],
                ['cavity', ['cavity nest'], ''],
                ['ground nesting birds', ['ground nest'], ''],
                // `ground` alone is in too many power texts to be the nest.
                ['ground birds', [], 'ground'],
                ['birds without a nest', ['no nest'], ''],
            ])
        })

        it('reads star nest and wild nest as the same nest, in the singular and the plural', () => {
            each([
                ['star nest', ['star nest'], ''],
                ['star nests', ['star nest'], ''],
                ['wild nests', ['star nest'], ''],
                ['star nesters', ['star nest'], ''],
            ])
            expect(filtersOf('birds with star nests')).toEqual([{ nest: 'wild' }])
        })

        it('reads a power by its colour or by when it happens', () => {
            each([
                ['brown powers', ['brown power'], ''],
                ['when activated', ['brown power'], ''],
                ['once between turns', ['pink power'], ''],
                ['when played', ['white power'], ''],
                ['end of round', ['teal power'], ''],
                ['game end powers', ['yellow power'], ''],
                ['no power', ['no power'], ''],
            ])
        })

        it('reads the expansions', () => {
            each([
                ['base game', ['Base game'], ''],
                ['european expansion birds', ['European expansion'], ''],
                ['oceania', ['Oceania expansion'], ''],
                ['asian birds', ['Asia'], ''],
                ['americas', ['Americas expansion'], ''],
            ])
        })

        it('reads predators and flocking birds as their bonus cards, and the rest of the panel', () => {
            expect(filtersOf('predators')).toEqual([{ bonus: 1013 }])
            expect(filtersOf('birds that hunt')).toEqual([{ bonus: 1013 }])
            expect(filtersOf('flocking birds')).toEqual([{ bonus: 1004 }])
            expect(filtersOf('hummingbirds')).toEqual([{ type: 'hummingbirds' }])
            expect(filtersOf('facing left')).toEqual([{ beak: 'left' }])
            expect(filtersOf('fan art')).toEqual([{ fanArt: true }])
        })

        it('reads the size words as numbers, and shows the numbers', () => {
            each([
                ['free birds', ['food cost = 0'], ''],
                ['cheap birds', ['food cost ≤ 1'], ''],
                ['expensive birds', ['food cost = 3'], ''],
                ['small birds', ['≤ 30 cm'], ''],
                ['big birds', ['> 65 cm'], ''],
                ['huge birds', ['≥ 100 cm'], ''],
                ['high scoring birds', ['points ≥ 7'], ''],
                ['low point birds', ['points < 4'], ''],
            ])
            // The game's own lines: 30 cm or less, over 65 cm, less than 4 points.
            expect(filtersOf('small')).toEqual([{ range: 'wingspan', min: 0, max: 30 }])
            expect(filtersOf('large')).toEqual([{ range: 'wingspan', min: 66, max: Infinity }])
            expect(filtersOf('low point')).toEqual([{ range: 'points', min: 0, max: 3 }])
        })

        it('takes the longest phrase, and each word once', () => {
            expect(reader.read('european expansion').phrases.map(phrase => phrase.words)).toEqual(['european expansion'])
            expect(reader.read('bowl or cavity nest').phrases.map(phrase => phrase.words)).toEqual(['bowl', 'cavity nest'])
        })

        it('leaves the filler out of the words for the text search', () => {
            each([
                ['cheap wetland birds that tuck cards', ['food cost ≤ 1', 'Wetland'], 'tuck'],
                ['show me all the birds that have a bowl nest please', ['bowl nest'], ''],
                ['birds that eat both seeds and fruit', ['eats seed', 'eats fruit'], ''],
                ['which birds have the flocking symbol', ['flocking'], ''],
                ['predators that tuck', ['predator'], 'tuck'],
            ])
        })

        it('reads nothing into words it does not know', () => {
            each([
                ['ospray', [], 'ospray'],
                ['kakapo', [], 'kakapo'],
                ['', [], ''],
                ['birds', [], ''],
            ])
        })
    })

    describe('numbers', () => {
        it('reads a comparison before the number or after it', () => {
            each([
                ['at least 5 points', ['points ≥ 5'], ''],
                ['5+ points', ['points ≥ 5'], ''],
                ['2 points or less', ['points ≤ 2'], ''],
                ['fewer than 4 points', ['points < 4'], ''],
                // A common slip for `than`.
                ['wingspan less then 25cm', ['< 25 cm'], ''],
                ['no more than 2 food', ['food cost ≤ 2'], ''],
                ['at least four eggs', ['eggs ≥ 4'], ''],
                ['100 cm or more', ['≥ 100 cm'], ''],
                ['≤ 30 cm', ['≤ 30 cm'], ''],
            ])
            expect(filtersOf('more than 5 points')).toEqual([{ range: 'points', min: 6, max: Infinity }])
            expect(filtersOf('under 30cm')).toEqual([{ range: 'wingspan', min: 0, max: 29 }])
        })

        it('reads a bare number with a unit as exactly that', () => {
            each([
                ['7 point birds', ['points = 7'], ''],
                ['9 pts', ['points = 9'], ''],
                ['30cm', ['30 cm'], ''],
            ])
        })

        it('reads the word that says what a number measures', () => {
            each([
                ['birds worth 5 or more', ['points ≥ 5'], ''],
                ['worth exactly 3', ['points = 3'], ''],
                ['wingspan over 100 cm', ['> 100 cm'], ''],
                ['wingspan 30', ['30 cm'], ''],
                ['egg limit of 6', ['eggs = 6'], ''],
                ['holds 5 eggs', ['eggs = 5'], ''],
                ['food cost of 2', ['food cost = 2'], ''],
                ['birds that cost three', ['food cost = 3'], ''],
            ])
        })

        it('reads a cost and its food as two things', () => {
            each([
                ['costs 1 fish', ['food cost = 1', 'eats fish'], ''],
                ['birds that cost one fish', ['food cost = 1', 'eats fish'], ''],
            ])
        })

        it('reads between as a range, ends included', () => {
            each([
                ['between 50 and 75 cm', ['50–75 cm'], ''],
                ['between 2 and 4 eggs', ['eggs 2–4'], ''],
            ])
            expect(filtersOf('between 50 and 75 cm')).toEqual([{ range: 'wingspan', min: 50, max: 75 }])
        })

        it('takes a compared number of 10 or more for centimetres, and leaves a smaller one alone', () => {
            each([
                ['birds under 30', ['< 30 cm'], ''],
                // Nothing says what the 5 measures.
                ['under 5', [], ''],
            ])
        })

        it('does not read what a power does as a property of the bird', () => {
            each([
                ['lay 2 eggs', [], 'lay eggs'],
                ['gain 1 food', [], 'gain food'],
            ])
        })

        it('lets a number win over a size word about the same thing', () => {
            each([
                ['tiny birds under 20cm wingspan', ['< 20 cm'], ''],
                ['cheap birds that cost 2', ['food cost = 2'], ''],
                // Different things: both stand.
                ['small birds worth 5 points', ['≤ 30 cm', 'points = 5'], ''],
            ])
        })

        it('reads several numbers in one sentence', () => {
            each([['worth 5 points and at least 3 eggs', ['points = 5', 'eggs ≥ 3'], '']])
        })
    })

    describe('negation and only', () => {
        it('reads a negated expansion', () => {
            each([
                ['not oceania', ['not Oceania expansion'], ''],
                ['without european', ['not European expansion'], ''],
                ['birds not from the base game', ['not Base game'], ''],
                ['everything except asia', ['not Asia'], ''],
            ])
            expect(filtersOf('without european')).toEqual([{ expansion: 'european', not: true }])
        })

        it('reads a negated food, habitat, nest, colour and predator', () => {
            each([
                ['birds that don\'t eat fish', ['no fish'], ''],
                ['no fish', ['no fish'], ''],
                ['birds that do not live in the forest', ['not Forest'], ''],
                ['no bowl nest', ['not bowl nest'], ''],
                ['not pink', ['not pink power'], ''],
                ['not a predator', ['not predator'], ''],
            ])
        })

        it('stops a negation at the first word that is not filler', () => {
            each([['non-predator wetland birds', ['not predator', 'Wetland'], '']])
            expect(filtersOf('non-predator wetland birds')).toEqual([{ bonus: 1013, not: true }, { habitat: 'wetland' }])
        })

        it('keeps the negation in the chip\'s words, so removing the chip gives back all of it', () => {
            expect(reader.read('birds that don\'t eat fish').phrases.map(phrase => phrase.words)).toEqual(['don\'t eat fish'])
        })

        it('reaches a habitat across the verbs a player puts in between', () => {
            each([
                ['cavity nesters that can\'t go in the forest', ['cavity nest', 'not Forest'], ''],
                ['birds that are not found in the wetland', ['not Wetland'], ''],
            ])
        })

        it('refuses the words after a negation it has no filter for, rather than search for them', () => {
            // Searching for `lay eggs` would show the very cards that were not wanted.
            expect(reader.read('pink powers that don\'t lay eggs')).toEqual(jasmine.objectContaining({
                rest: [], refused: ['don\'t', 'lay', 'eggs'],
            }))
            expect(reader.read('not cheap wetland birds')).toEqual(jasmine.objectContaining({ rest: [], refused: ['not', 'cheap'] }))
            expect(read('not cheap wetland birds')[0]).toEqual(['Wetland'])
        })

        it('stops refusing at the next phrase, and refuses nothing without a negation', () => {
            expect(reader.read('birds that never tuck in the forest that draw cards')).toEqual(jasmine.objectContaining({
                rest: [{ word: 'draw', kept: false }], refused: ['never', 'tuck', 'in', 'the'],
            }))
            expect(reader.read('forest birds that tuck').refused).toEqual([])
        })

        it('reads only before a habitat or after it', () => {
            each([
                ['only forest', ['only Forest'], ''],
                ['forest only', ['only Forest'], ''],
                ['birds that only live in the grassland', ['only Grassland'], ''],
            ])
            expect(filtersOf('forest only')).toEqual([{ habitat: 'forest', only: true }])
        })
    })

    describe('card names', () => {
        it('never takes part of a card name for a filter', () => {
            each([
                ['forest owlet', [], 'forest owlet'],
                ['the forest owlet card', [], 'forest owlet'],
                ['fish crow', [], 'fish crow'],
                ['pink-eared duck', [], 'pink eared duck'],
                ['common teal', [], 'common teal'],
                ['prairie falcon', [], 'prairie falcon'],
                ['european robin', [], 'european robin'],
                ['bowl maker', [], 'bowl maker'],
                ['annas hummingbird', [], 'annas hummingbird'],
            ])
            expect(reader.read('forest owlet').named).toBeTrue()
        })

        it('still reads the same word as a filter where it is not part of a name', () => {
            each([
                ['teal', ['teal power'], ''],
                ['forest', ['Forest'], ''],
                ['brown pelican in the wetland', ['Wetland'], 'brown pelican'],
            ])
            expect(reader.read('forest').named).toBeFalse()
        })

        it('marks the name\'s words as kept, so they are searched as typed', () => {
            expect(reader.read('great blue herons in the wetland').rest).toEqual([
                { word: 'great', kept: true }, { word: 'blue', kept: true }, { word: 'herons', kept: false },
            ])
        })

        it('knows a bonus card by its whole name only', () => {
            each([
                ['large bird specialist', [], 'large bird specialist'],
                ['wetland scientist', [], 'wetland scientist'],
                // Two words from the middle of a bonus card's name are not that card.
                ['a large bird with a platform nest', ['> 65 cm', 'platform nest'], ''],
            ])
            const index = nameIndex(['Great Blue Heron'], ['Large Bird Specialist', 'Falconer'])

            expect(index.runs.has('large bird specialist')).toBeTrue()
            expect(index.runs.has('large bird')).toBeFalse()
            expect(index.words.has('specialist')).toBeFalse()
        })

        it('does not take two words of grammar for a name', () => {
            const index = nameIndex(['Andean Cock-of-the-Rock', 'Ptilope de La Pérouse'])

            expect(index.runs.has('of the')).toBeFalse()
            expect(index.runs.has('de la')).toBeFalse()
            expect(index.runs.has('of the rock')).toBeTrue()
            expect(index.runs.has('de la perouse')).toBeTrue()
        })

        it('indexes every run of two or more words of a name, and each word', () => {
            const index = nameIndex(['Great Blue Heron', 'Anna\'s Hummingbird'])

            expect(Array.from(index.runs).sort()).toEqual(['annas hummingbird', 'blue heron', 'great blue', 'great blue heron'])
            expect(index.words.has('heron')).toBeTrue()
            expect(index.words.has('herons')).toBeFalse()
            expect(reader.isNameWord('owlet')).toBeTrue()
            expect(reader.isNameWord('owl')).toBeFalse()
        })
    })

    describe('words about a power', () => {
        it('leaves a food to the text when the sentence is about what a power does', () => {
            each([
                ['birds that gain fish', [], 'gain fish'],
                ['cache seeds', [], 'cache seeds'],
                ['attract hummingbirds', [], 'attract hummingbirds'],
            ])
        })

        it('still reads the food a bird eats in the same sentence', () => {
            each([['birds that eat fish and gain seeds', ['eats fish'], 'gain seeds']])
        })

        it('still reads the habitat', () => {
            each([['draw cards in the forest', ['Forest'], 'draw']])
        })
    })

    describe('chips turned back into text', () => {
        it('leaves the words of a removed chip to the text search, as typed', () => {
            expect(read('cheap wetland birds that tuck', ['wetland'])).toEqual([['food cost ≤ 1'], 'wetland tuck'])
            expect(read('cheap wetland birds that tuck', ['wetland', 'cheap'])).toEqual([[], 'cheap wetland tuck'])
        })

        it('keeps every word of the phrase, filler and all', () => {
            expect(reader.read('forest birds worth at least 5 points').phrases.map(phrase => phrase.words))
                .toEqual(['forest', 'worth at least 5 points'])
            expect(read('forest birds worth at least 5 points', ['worth at least 5 points']))
                .toEqual([['Forest'], 'worth at least 5 points'])
            expect(read('not oceania predators', ['not oceania'])).toEqual([['predator'], 'not oceania'])
        })

        it('forgets a phrase whose words are no longer in the box', () => {
            expect(stillTyped('cheap Wetland birds', ['wetland', 'at least 5 points'])).toEqual(['wetland'])
            expect(stillTyped('wetlands', ['wetland'])).toEqual([])
            expect(stillTyped('', ['wetland'])).toEqual([])
        })
    })

    describe('another language', () => {
        // The `Other` sheet, flattened: the rows a translator filled in, and one left blank.
        const german = sentenceReader(() => NAMES, {
            'WHEN ACTIVATED': 'Bei Aktivierung',
            'ONCE BETWEEN TURNS': '1x zwischen deinen Zügen',
            Forest: 'Wald',
            fish: 'Fisch',
            'bowl nest': 'Schalennest',
            Wetland: null,
        })
        const chips = (text: string) => german.read(text).phrases.map(labelOf)

        it('reads the site\'s own translated power titles as the power colours', () => {
            expect(chips('bei aktivierung')).toEqual(['brown power'])
            expect(chips('1x zwischen deinen Zügen')).toEqual(['pink power'])
        })

        it('reads a chip label a translator filled in as that phrase', () => {
            expect(chips('Vögel im Wald')).toEqual(['Forest'])
            expect(chips('Fisch')).toEqual(['eats fish'])
            expect(chips('schalennest')).toEqual(['bowl nest'])
        })

        it('still reads English, and reads nothing for a label nobody translated', () => {
            expect(chips('forest fish')).toEqual(['Forest', 'eats fish'])
            expect(chips('wetland')).toEqual(['Wetland'])
            expect(chips('feuchtgebiet')).toEqual([])
        })

        it('does not know the translated words without the sheet', () => {
            expect(read('bei aktivierung')).toEqual([[], 'bei aktivierung'])
        })
    })

    describe('stems and synonyms', () => {
        it('folds a plural, a possessive and a verb ending', () => {
            expect(['owls', 'berries', 'finches', 'tucking', 'tucked', 'geese', 'anna\'s'].map(stem))
                .toEqual(['owl', 'berry', 'finch', 'tuck', 'tuck', 'goose', 'anna'])
        })

        it('has nothing to take off a word that is already short or does not end that way', () => {
            expect(['hawk', 'grass', 'is', 'bus'].map(stem)).toEqual([null, null, null, null])
        })

        it('rewrites a player\'s word to the cards\' own', () => {
            expect(SYNONYMS.store).toBe('cache')
            expect(SYNONYMS.migrate).toBe('move')
            expect(SYNONYMS.reroll).toBe('reset')
            // Only where the stem would not be a word: `storing` -> `stor`.
            expect(SYNONYMS.storing).toBe('cache')
            expect(SYNONYMS.stores).toBeUndefined()
        })
    })

    describe('narrowQuery', () => {
        const form = (overrides: Partial<SearchQuery> = {}): SearchQuery => ({
            main: 'typed',
            bonus: [],
            stats: { habitat: { forest: 0, grassland: 0, wetland: 0 }, birds: true, hummingbirds: true, bonuses: true, rulings: false },
            expansion: { core: true, european: true, oceania: true, asia: true, americas: true },
            promoPack: { promoAsia: true, promoCA: true, promoEurope: true, promoNZ: true, promoUK: true, promoUS: true },
            eggs: { min: 0, max: 6 },
            points: { min: 0, max: 9 },
            wingspan: { min: 0, max: 500 },
            foodCost: { min: 0, max: 3 },
            colors: { brown: true, pink: true, white: true, teal: true, yellow: true },
            food: { invertebrate: 0, seed: 0, fruit: 0, fish: 0, rodent: 0, nectar: 0, 'no-food': 0, 'wild (food)': 0 },
            nest: { bowl: true, cavity: true, ground: true, none: true, platform: true, wild: true },
            beak: { left: true, right: true },
            fanArt: false,
            ...overrides,
        })
        const narrow = (text: string, overrides: Partial<SearchQuery> = {}) =>
            narrowQuery(form(overrides), reader.read(text).phrases, 'rest')
        // Which card types the narrowed query shows.
        const types = (text: string, overrides: Partial<SearchQuery> = {}) => {
            const { birds, hummingbirds, bonuses } = narrow(text, overrides).query.stats
            return { birds, hummingbirds, bonuses }
        }

        it('sets the controls the panel has, and the text it was given', () => {
            const { query, impossible } = narrow('cheap wetland birds that eat fish with a bowl nest and a pink power')

            expect(query.main).toBe('rest')
            expect(query.stats.habitat).toEqual({ forest: 0, grassland: 0, wetland: 1 })
            expect(query.foodCost).toEqual({ min: 0, max: 1 })
            expect(query.food.fish).toBe(1)
            expect(query.nest).toEqual({ bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false })
            expect(query.colors).toEqual({ brown: false, pink: true, white: false, teal: false, yellow: false })
            expect(impossible).toBeFalse()
        })

        it('does not change the form\'s own query', () => {
            const before = form()
            const copy = JSON.parse(JSON.stringify(before))

            narrowQuery(before, reader.read('cheap wetland predators not from oceania facing left').phrases, '')

            expect(JSON.parse(JSON.stringify(before))).toEqual(copy)
        })

        it('hides bonus cards and hummingbirds when the sentence is about a bird\'s own properties', () => {
            expect(types('wetland birds')).toEqual({ birds: true, hummingbirds: false, bonuses: false })
        })

        it('keeps them for an expansion alone, which every card has', () => {
            expect(types('not oceania')).toEqual({ birds: true, hummingbirds: true, bonuses: true })
        })

        it('shows only the hummingbirds when they are asked for', () => {
            expect(types('hummingbirds')).toEqual({ birds: false, hummingbirds: true, bonuses: false })
        })

        it('never switches on a card type the panel has switched off', () => {
            const off = { ...form().stats, birds: false, hummingbirds: false }

            expect(types('not oceania', { stats: off })).toEqual({ birds: false, hummingbirds: false, bonuses: true })
            expect(types('hummingbirds', { stats: off })).toEqual({ birds: false, hummingbirds: false, bonuses: false })
        })

        it('reads only as the other two habitats excluded', () => {
            expect(narrow('forest only').query.stats.habitat).toEqual({ forest: 1, grassland: 2, wetland: 2 })
        })

        it('excludes a negated habitat or food', () => {
            const { query } = narrow('birds that do not live in the forest and don\'t eat fish')

            expect(query.stats.habitat.forest).toBe(2)
            expect(query.food.fish).toBe(2)
        })

        it('takes several nests or colours as alternatives, and takes a negated one out', () => {
            expect(narrow('bowl or cavity nest').query.nest).toEqual(
                { bowl: true, cavity: true, ground: false, none: false, platform: false, wild: false })
            expect(narrow('not pink').query.colors).toEqual({ brown: true, pink: false, white: true, teal: true, yellow: true })
        })

        it('names an expansion as that box only, without the promo packs', () => {
            const { query } = narrow('oceania birds')

            expect(query.expansion).toEqual({ core: false, european: false, oceania: true, asia: false, americas: false })
            expect(Object.values(query.promoPack)).toEqual([false, false, false, false, false, false])
        })

        it('leaves the promo packs alone for a negated expansion', () => {
            const { query } = narrow('not oceania')

            expect(query.expansion).toEqual({ core: true, european: true, oceania: false, asia: true, americas: true })
            expect(Object.values(query.promoPack)).toEqual([true, true, true, true, true, true])
        })

        it('narrows a range the panel has already narrowed, never widens it', () => {
            expect(narrow('at least 3 points', { points: { min: 5, max: 9 } }).query.points).toEqual({ min: 5, max: 9 })
            expect(narrow('at least 7 points', { points: { min: 5, max: 9 } }).query.points).toEqual({ min: 7, max: 9 })
            expect(narrow('under 30cm', { wingspan: { min: 0, max: 100 } }).query.wingspan).toEqual({ min: 0, max: 29 })
        })

        it('never switches on an expansion, nest or colour the panel has switched off', () => {
            const expansion = { ...form().expansion, oceania: false }
            const nest = { ...form().nest, bowl: false }

            expect(narrow('oceania', { expansion }).query.expansion.oceania).toBeFalse()
            expect(narrow('bowl or cavity nest', { nest }).query.nest).toEqual(
                { bowl: false, cavity: true, ground: false, none: false, platform: false, wild: false })
        })

        it('adds a predator or flocking bird to the panel\'s bonus cards', () => {
            expect(narrow('predators', { bonus: [1000] }).query.bonus).toEqual([1000, 1013])
            expect(narrow('flocking predators').query.bonus).toEqual([1004, 1013])
        })

        it('reports a negated predator, which the panel cannot say', () => {
            const { query, withoutBonus } = narrow('not a predator')

            expect(query.bonus).toEqual([])
            expect(withoutBonus).toEqual([1013])
        })

        it('says whether a bird has to have a power', () => {
            expect(narrow('white power').power).toBeTrue()
            expect(narrow('no power').power).toBeFalse()
            expect(narrow('not pink').power).toBeNull()
            expect(narrow('wetland').power).toBeNull()
            // The panel's colours are left as they were for `no power`: it is not one of them.
            expect(narrow('no power').query.colors).toEqual(form().colors)
        })

        it('narrows the beak, and switches the Fan Art filter on', () => {
            expect(narrow('facing left').query.beak).toEqual({ left: true, right: false })
            expect(narrow('fan art').query.fanArt).toBeTrue()
            expect(narrow('wetland', { fanArt: true }).query.fanArt).toBeTrue()
        })

        it('calls it impossible when the sentence and the panel contradict each other', () => {
            const excluded = { ...form().stats, habitat: { forest: 2, grassland: 0, wetland: 0 } }

            expect(narrow('forest birds', { stats: excluded }).impossible).toBeTrue()
            expect(narrow('wetland birds', { stats: excluded }).impossible).toBeFalse()
            expect(narrow('birds that eat fish', { food: { ...form().food, fish: 2 } }).impossible).toBeTrue()
            expect(narrow('facing left', { beak: { left: false, right: true } }).impossible).toBeTrue()
        })

        it('calls it impossible when the sentence contradicts itself', () => {
            expect(narrow('forest birds that do not live in the forest').impossible).toBeTrue()
            expect(narrow('only forest and only wetland').impossible).toBeTrue()
        })
    })
})
