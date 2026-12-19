import { SearchQuery } from './app.interfaces'
import { tryFanArtFilter } from './fan-art-filter'
import {
    FILLER, Filter, narrowQuery, nameIndex, Phrase, sentenceReader, stem, stillTyped, SYNONYMS, tokenize, UNITS,
} from './sentence-search'

/**
 * The parser on its own: plain functions, no store. What the reducer does with a reading -- when it is
 * used at all, what happens to the leftover words, the filter panel -- is in sentence-search.reducer.spec.ts,
 * and the measured quality on the query sets in sentence-search.eval.spec.ts.
 */

const NAMES = [
    'Forest Owlet', 'Fish Crow', 'Pink-Eared Duck', 'Common Teal', 'Prairie Falcon', 'Anna\'s Hummingbird',
    'European Robin', 'White Stork', 'Great Blue Heron', 'Brown Pelican', 'Kākāpō', 'Bowl Maker',
    'Black-and-White Warbler', 'Blue-and-Yellow Macaw', 'Giant Fish Owl', 'Andean Cock-of-the-Rock',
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

        it('reads a dash between two numbers as `to`, and any other dash as a gap', () => {
            expect(tokenize('5-7 points')).toEqual(['5', 'to', '7', 'points'])
            expect(tokenize('wingspan 50–75cm')).toEqual(['wingspan', '50', 'to', '75', 'cm'])
            expect(tokenize('pink-eared duck')).toEqual(['pink', 'eared', 'duck'])
        })

        it('reads a dash between a number\'s unit and the next number as `to` as well', () => {
            expect(tokenize('30cm-50cm')).toEqual(['30', 'cm', 'to', '50', 'cm'])
            expect(tokenize('30 cm – 50 cm')).toEqual(['30', 'cm', 'to', '50', 'cm'])
            expect(tokenize('5 victory points - 7 victory points')).toEqual(['5', 'victory', 'points', 'to', '7', 'victory', 'points'])
            // Not after a word that no number stands in front of, and not three words on.
            expect(tokenize('top-10 birds')).toEqual(['top', '10', 'birds'])
            expect(tokenize('2 birds of prey - 5 points')).toEqual(['2', 'birds', 'of', 'prey', '5', 'points'])
        })

        it('reads a letter and an accent typed after it as one letter, not as the end of a word', () => {
            // Fifty of the French bird names are stored that way.
            expect(tokenize('E\u0301gothe\u0300le de Nouvelle-Cale\u0301donie')).toEqual(['egothele', 'de', 'nouvelle', 'caledonie'])
        })

        it('keeps a mark that is part of its letter, as the index keeps it, and leaves out one that people leave out', () => {
            // The made-up words of cards-search.spec.ts. A Thai word under its tone mark, and the same
            // letters under another one, which is another word.
            expect(tokenize('ไข่')).toEqual(['ไข่'])
            expect(tokenize('ไข้')).toEqual(['ไข้'])
            expect(tokenize('ไข่')).not.toEqual(tokenize('ไข้'))
            // Devanagari: the vowel signs and the sign that joins two consonants stay, and a word is one word.
            expect(tokenize('पक्षी अंडा')).toEqual(['पक्षी', 'अंडा'])
            expect(tokenize('बया')).not.toEqual(tokenize('बयी'))
            // A joiner takes no place in a word: the word with one is the word without.
            expect(tokenize('पक्\u200dषी')).toEqual(['पक्षी'])
            expect(tokenize('पक्\u200cषी')).toEqual(['पक्षी'])
            // Bengali, as Devanagari.
            expect(tokenize('বাবুই পাখি')).toEqual(['বাবুই', 'পাখি'])
            // The marks that belong to no one script, and the points of Hebrew and Arabic, are left out as before.
            expect(tokenize('a\u0301 e\u0308')).toEqual(['a', 'e'])
            expect(tokenize('\u05e9\u05b8\u05c1\u05dc\u05d5\u05b9\u05dd')).toEqual(['\u05e9\u05dc\u05d5\u05dd'])
            expect(tokenize('\u0643\u064e\u062a\u064e\u0628')).toEqual(['\u0643\u062a\u0628'])
            // A number beside such a word is still parted from it.
            expect(tokenize('ไข่ 2 ฟอง')).toEqual(['ไข่', '2', 'ฟอง'])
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

        it('reads ground without the word nest where it is listed with nests', () => {
            each([
                ['ground or cavity nests', ['ground nest', 'cavity nest'], ''],
                ['bowl, ground or star nests', ['bowl nest', 'ground nest', 'star nest'], ''],
                ['platform or ground', ['platform nest', 'ground nest'], ''],
                ['without ground or cavity nests', ['not ground nest', 'not cavity nest'], ''],
                ['without platform, ground or cavity nests', ['not platform nest', 'not ground nest', 'not cavity nest'], ''],
                // Not listed: nothing joins the two.
                ['ground birds with a bowl nest', ['bowl nest'], 'ground'],
                ['ground forest', ['Forest'], 'ground'],
            ])
            expect(filtersOf('ground or cavity nests')).toEqual([{ nest: 'ground' }, { nest: 'cavity' }])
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
        })

        // The Fan Art Pack filter is hidden (fan-art-filter.ts), and its phrase is the filter by another
        // door. What the phrase is with the flag set, and what is left of it without.
        describe('the Fan Art Pack filter\'s phrase', () => {
            afterEach(() => tryFanArtFilter())

            it('is the filter while the site has the filter', () => {
                tryFanArtFilter(true)

                expect(filtersOf('fan art')).toEqual([{ fanArt: true }])
                each([
                    ['fan art', ['Fan Art Pack'], ''],
                    ['fan art pack', ['Fan Art Pack'], ''],
                    ['wetland birds from the fan art pack', ['Wetland', 'Fan Art Pack'], ''],
                ])
            })

            it('is words like any others while the filter is hidden', () => {
                tryFanArtFilter(false)

                expect(filtersOf('fan art')).toEqual([])
                each([
                    ['fan art', [], 'fan art'],
                    ['fan art pack', [], 'fan art pack'],
                    ['Fan Art Pack', [], 'fan art pack'],
                    ['wetland birds from the fan art pack', ['Wetland'], 'fan art pack'],
                    ['not fan art', [], ''],
                ])
                expect(reader.read('not fan art').refused).toEqual(['not', 'fan', 'art'])
            })

            it('is not read from a translator\'s label for it either while the filter is hidden', () => {
                const german = () => sentenceReader(() => NAMES, { 'Fan Art Pack': 'Fankunst-Paket', Wetland: 'Feuchtgebiet' })
                const chips = (text: string) => german().read(text).phrases.map(labelOf)

                tryFanArtFilter(true)
                expect(chips('Fankunst-Paket Feuchtgebiet')).toEqual(['Fan Art Pack', 'Wetland'])

                tryFanArtFilter(false)
                expect(chips('Fankunst-Paket Feuchtgebiet')).toEqual(['Wetland'])
            })

            it('follows the flag in a reader that has already read with it the other way', () => {
                const one = sentenceReader(() => NAMES)

                tryFanArtFilter(true)
                expect(one.read('fan art').phrases.length).toBe(1)
                tryFanArtFilter(false)
                expect(one.read('fan art').phrases.length).toBe(0)
                tryFanArtFilter(true)
                expect(one.read('fan art').phrases.length).toBe(1)
            })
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

        it('reads the same range written with a dash, with to, and from one number to another', () => {
            each([
                ['wingspan 50-75cm', ['50–75 cm'], ''],
                ['50 to 75 cm', ['50–75 cm'], ''],
                ['5-7 points', ['points 5–7'], ''],
                ['5 to 7 points', ['points 5–7'], ''],
                ['birds worth 5-7 points in the forest', ['points 5–7', 'Forest'], ''],
                ['from 2 to 3 eggs', ['eggs 2–3'], ''],
                ['costs 1-2 food', ['food cost 1–2'], ''],
                // The smaller number is the lower end, whichever came first.
                ['75 to 50 cm', ['50–75 cm'], ''],
            ])
            expect(filtersOf('wingspan 50-75cm')).toEqual([{ range: 'wingspan', min: 50, max: 75 }])
            expect(filtersOf('5 to 7 points')).toEqual([{ range: 'points', min: 5, max: 7 }])
            // One chip, and its words are the whole range: removing it gives all of them back.
            expect(reader.read('5 to 7 points').phrases.map(phrase => phrase.words)).toEqual(['5 to 7 points'])
        })

        describe('a range with the unit on both numbers', () => {
            // Two numbers that fit each thing a number can measure.
            const ENDS: { [kind: string]: [number, number] } = { wingspan: [30, 50], points: [5, 7], eggs: [2, 4], foodCost: [1, 2] }
            const units = Object.entries(UNITS).flatMap(([kind, say]) =>
                say.split(',').map((unit): [string, string] => [kind, unit.trim()]))

            // The forms a player types, with the unit stuck to its number and apart from it.
            const forms = (low: number, high: number, unit: string): string[] => [true, false].flatMap(stuck => {
                const [first, second] = [low, high].map(n => stuck ? `${n}${unit}` : `${n} ${unit}`)
                return [
                    `between ${first} and ${second}`,
                    `from ${first} to ${second}`,
                    `${first} to ${second}`,
                    `${first}-${second}`,
                    `${first} - ${second}`,
                    `${first}–${second}`,
                    // The larger number first.
                    `${second} to ${first}`,
                    // The unit on the first number alone.
                    `${first} to ${high}`,
                    `between ${first} and ${high}`,
                    `${first}-${high}`,
                ]
            })

            it('knows the units it is tried with', () => {
                expect(units.map(([, unit]) => unit)).toEqual([
                    'point', 'points', 'pt', 'pts', 'vp', 'vps', 'victory point', 'victory points',
                    'egg', 'eggs', 'egg limit', 'egg capacity',
                    'cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres', 'cm wingspan', 'wingspan',
                    'food', 'food cost', 'food tokens',
                ])
            })

            units.forEach(([kind, unit]) => {
                it(`is one range for \`${unit}\`, however it is written`, () => {
                    const [low, high] = ENDS[kind]
                    const wrong = forms(low, high, unit).filter(text =>
                        JSON.stringify(filtersOf(text)) !== JSON.stringify([{ range: kind, min: low, max: high }])
                        || read(text)[1] !== '')

                    expect(forms(low, high, unit).length).toBe(20)
                    expect(wrong).toEqual([])
                })
            })

            it('reads it inside a sentence, as one chip whose words are the whole range', () => {
                each([
                    ['between 30cm and 50cm', ['30–50 cm'], ''],
                    ['wingspan between 30cm and 50cm', ['30–50 cm'], ''],
                    ['birds with a wingspan of 30cm to 50cm', ['30–50 cm'], ''],
                    ['wingspan 30cm - 50cm in the forest', ['30–50 cm', 'Forest'], ''],
                    ['forest birds worth between 5 points and 7 points', ['Forest', 'points 5–7'], ''],
                    ['wetland birds with 2 eggs to 4 eggs', ['Wetland', 'eggs 2–4'], ''],
                ])
                expect(reader.read('between 30cm and 50cm').phrases.map(phrase => phrase.words)).toEqual(['between 30 cm and 50 cm'])
                expect(reader.read('30cm-50cm').phrases.map(phrase => phrase.words)).toEqual(['30 cm to 50 cm'])
            })

            it('keeps two numbers with different units, or joined by a bare `and`, as two numbers', () => {
                each([
                    ['5 points to 7 eggs', ['points = 5', 'eggs = 7'], ''],
                    ['between 2 eggs and 5 points', ['eggs = 2', 'points = 5'], ''],
                    ['2 eggs and 5 points', ['eggs = 2', 'points = 5'], ''],
                    ['30cm and 50cm', ['30 cm', '50 cm'], ''],
                ])
            })

            it('still passes over what a power does', () => {
                expect(read('lay 2 eggs to 4 eggs')[0]).toEqual([])
            })
        })

        it('takes a range of two numbers of 10 or more for centimetres, and leaves a smaller one alone', () => {
            each([
                ['between 50 and 75', ['50–75 cm'], ''],
                ['5 to 7', [], ''],
            ])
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
                // Not `eggs = 3` from the second half of the range either.
                ['lay 2 to 3 eggs', [], 'lay eggs'],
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

        it('carries a negation to the next thing of the same kind in a list', () => {
            each([
                ['not oceania or european', ['not Oceania expansion', 'not European expansion'], ''],
                ['everything except oceania and european', ['not Oceania expansion', 'not European expansion'], ''],
                ['without bowl or cavity nests', ['not bowl nest', 'not cavity nest'], ''],
                ['no fish or rodents', ['no fish', 'no rodent'], ''],
                ['not brown or pink powers', ['not brown power', 'not pink power'], ''],
                ['not forest or grassland', ['not Forest', 'not Grassland'], ''],
                ['not predators or flocking', ['not predator', 'not flocking'], ''],
                // A comma joins like `and`, and the list can go on.
                ['no fish, rodents or seeds', ['no fish', 'no rodent', 'no seed'], ''],
                // The noun may be repeated between the two.
                ['not oceania birds or european birds', ['not Oceania expansion', 'not European expansion'], ''],
            ])
            expect(filtersOf('not oceania or european'))
                .toEqual([{ expansion: 'oceania', not: true }, { expansion: 'european', not: true }])
        })

        it('reads neither and nor as negations', () => {
            each([
                ['birds that eat neither fish nor rodents', ['no fish', 'no rodent'], ''],
                ['nor seeds', ['no seed'], ''],
            ])
        })

        it('does not carry a negation to another kind of thing, past another word, or without a joining word', () => {
            each([
                ['not forest or bowl nests', ['not Forest', 'bowl nest'], ''],
                ['not oceania but european', ['not Oceania expansion', 'European expansion'], ''],
                ['non-forest wetland birds', ['not Forest', 'Wetland'], ''],
                // The comma is after `wetland birds`, which is not negated.
                ['non-forest wetland birds, grassland birds', ['not Forest', 'Wetland', 'Grassland'], ''],
                ['european and not oceania', ['European expansion', 'not Oceania expansion'], ''],
            ])
        })

        describe('where a negation\'s reach ends in a list', () => {
            // The words a negation is looked for across (`don't eat fish`), by what each does when it
            // stands between two items instead.
            const ARTICLES = ['a', 'an', 'the', 'any', 'their']
            const PREPOSITIONS = ['in', 'from', 'of', 'part']
            const ENDING = FILLER.filter(word => !ARTICLES.includes(word) && !PREPOSITIONS.includes(word))
            const JOINERS = [' and ', ' or ', ', ']

            // A list for each kind of thing a negation is carried between: the first item with its
            // negation, the second, the first one's chip, and the second one's chip when it is wanted
            // and when it is left out.
            const LISTS: [string, string, string, string, string][] = [
                ['no fish', 'rodents', 'no fish', 'eats rodent', 'no rodent'],
                ['without a bowl nest', 'cavity nests', 'not bowl nest', 'cavity nest', 'not cavity nest'],
                ['not brown', 'pink powers', 'not brown power', 'pink power', 'not pink power'],
                ['not oceania', 'european', 'not Oceania expansion', 'European expansion', 'not European expansion'],
                ['not forest', 'wetland', 'not Forest', 'Wetland', 'not Wetland'],
                ['not predators', 'flocking', 'not predator', 'flocking', 'not flocking'],
            ]

            // The sentences of every list with `word` between the items that do not read as `carried` says.
            const misread = (word: string, joiners: string[], carried: boolean): string[] =>
                LISTS.flatMap(([first, second, chip, wanted, leftOut]) => joiners
                    .map(joiner => `${first}${joiner}${word} ${second}`)
                    .filter(text => JSON.stringify(read(text)[0]) !== JSON.stringify([chip, carried ? leftOut : wanted])))

            it('knows the words that end it', () => {
                expect(ENDING).toEqual([
                    'eat', 'eats', 'need', 'needs', 'are', 'is', 'do', 'does', 'live', 'lives', 'have', 'has', 'with', 'that',
                    'go', 'goes', 'be', 'found', 'placed', 'played',
                ])
            })

            ENDING.forEach(word => {
                it(`ends at \`${word}\`, after and, or and a comma, for every kind of thing`, () => {
                    expect(misread(word, JOINERS, false)).toEqual([])
                })
            })

            ARTICLES.forEach(word => {
                it(`does not end at the article \`${word}\``, () => {
                    expect(misread(word, JOINERS, true)).toEqual([])
                })
            })

            PREPOSITIONS.forEach(word => {
                it(`ends at the preposition \`${word}\` after and or a comma, and not after or`, () => {
                    expect(misread(word, [' or '], true)).toEqual([])
                    expect(misread(word, [' and ', ', '], false)).toEqual([])
                })
            })

            it('reads the item after `with` or a verb as wanted', () => {
                each([
                    ['birds without a bowl nest and with a cavity nest', ['not bowl nest', 'cavity nest'], ''],
                    ['birds that don\'t eat fish and eat rodents', ['no fish', 'eats rodent'], ''],
                    ['no fish and eats seeds', ['no fish', 'eats seed'], ''],
                    ['wetland birds without fish or with rodents', ['Wetland', 'no fish', 'eats rodent'], ''],
                    ['not brown and have a pink power', ['not brown power', 'pink power'], ''],
                    ['birds that are not predators and are flocking', ['not predator', 'flocking'], ''],
                ])
                expect(filtersOf('birds without a bowl nest and with a cavity nest'))
                    .toEqual([{ nest: 'bowl', not: true }, { nest: 'cavity' }])
            })

            it('reads a preposition said again as one list after or, and as something new after and', () => {
                each([
                    ['not from oceania or from europe', ['not Oceania expansion', 'not European expansion'], ''],
                    ['not in the forest or in the wetland', ['not Forest', 'not Wetland'], ''],
                    ['not in the forest and in the wetland', ['not Forest', 'Wetland'], ''],
                    ['birds not from oceania and from the european expansion', ['not Oceania expansion', 'European expansion'], ''],
                    ['not in the forest, in the wetland', ['not Forest', 'Wetland'], ''],
                ])
            })

            it('starts a list of its own after the word that ended the first', () => {
                each([
                    ['no fish and eats seeds or rodents', ['no fish', 'eats seed', 'eats rodent'], ''],
                    ['no fish or seeds and eats rodents', ['no fish', 'no seed', 'eats rodent'], ''],
                    // A negation said again holds, whatever stands before it.
                    ['no fish and with no rodents', ['no fish', 'no rodent'], ''],
                    ['birds that neither eat fish nor eat rodents', ['no fish', 'no rodent'], ''],
                ])
            })

            it('reads a size word after a verb, where a bare one is refused with the negated one', () => {
                expect(read('forest birds not cheap and are small')[0]).toEqual(['Forest', '≤ 30 cm'])
                expect(reader.read('forest birds not cheap and are small').refused).toEqual(['not', 'cheap', 'and', 'are'])
                expect(read('forest birds not cheap and small')[0]).toEqual(['Forest'])
            })

            // The negations, `and`, `or` and these words are English in every language. What another
            // language adds is its own labels, today the power titles, as items of such a list.
            const TITLES: [string, string, string][] = [
                ['German', 'Bei Aktivierung', 'Am Rundenende'],
                ['French', 'ACTIVATION', 'FIN DE MANCHE'],
            ]
            TITLES.forEach(([language, brown, teal]) => {
                const translated = sentenceReader(() => NAMES, { 'WHEN ACTIVATED': brown, 'ROUND END': teal })
                const chips = (text: string) => translated.read(text).phrases.map(labelOf)

                it(`ends at each of them before a ${language} power title too`, () => {
                    const wrong = ENDING.flatMap(word => JOINERS.map(joiner => `not ${brown}${joiner}${word} ${teal}`))
                        .filter(text => JSON.stringify(chips(text)) !== JSON.stringify(['not brown power', 'teal power']))

                    expect(wrong).toEqual([])
                    expect(chips(`not ${brown} or ${teal}`)).toEqual(['not brown power', 'not teal power'])
                    expect(chips(`not ${brown} or the ${teal}`)).toEqual(['not brown power', 'not teal power'])
                })
            })
        })

        it('turns a negated comparison round', () => {
            each([
                ['birds not under 30cm', ['≥ 30 cm'], ''],
                ['not over 50 cm', ['≤ 50 cm'], ''],
                ['birds that can\'t hold more than 2 eggs', ['eggs ≤ 2'], ''],
                ['not worth at least 5 points', ['points < 5'], ''],
            ])
            expect(filtersOf('birds not under 30cm')).toEqual([{ range: 'wingspan', min: 30, max: Infinity }])
            // The negation is part of the chip's words, like any other.
            expect(reader.read('birds not under 30cm').phrases.map(phrase => phrase.words)).toEqual(['not under 30 cm'])
        })

        it('refuses a negated exact number, range or size word, which the panel cannot say', () => {
            expect(reader.read('forest birds not worth 5 points')).toEqual(jasmine.objectContaining({
                rest: [], refused: ['not', 'worth', '5', 'points'],
            }))
            expect(read('forest birds not worth 5 points')[0]).toEqual(['Forest'])
            expect(reader.read('not between 50 and 75 cm wetland').refused).toEqual(['not', 'between', '50', 'and', '75', 'cm'])
            expect(read('not between 50 and 75 cm wetland')[0]).toEqual(['Wetland'])
            // Both size words of the list are under the negation, not only the first.
            expect(reader.read('not cheap or small wetland birds').refused).toEqual(['not', 'cheap', 'or', 'small'])
            expect(read('not cheap or small wetland birds')[0]).toEqual(['Wetland'])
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
            expect(index.runs.has('cock of the rock')).toBeTrue()
            expect(index.runs.has('ptilope de la perouse')).toBeTrue()
        })

        it('does not take a piece of a name that starts or ends on grammar for a name', () => {
            const index = nameIndex(['Andean Cock-of-the-Rock', 'Ptilope de La Pérouse', 'Black-and-White Warbler'])

            // These three used to be names. `and white` joined two colours in `pink and white powers`.
            expect(index.runs.has('and white')).toBeFalse()
            expect(index.runs.has('of the rock')).toBeFalse()
            expect(index.runs.has('de la perouse')).toBeFalse()
            expect(index.runs.has('black and white')).toBeTrue()
            expect(index.runs.has('white warbler')).toBeTrue()
        })

        it('keeps a whole name, however it starts', () => {
            const index = nameIndex(['Io Lorikeet', 'The Wren'])

            expect(index.runs.has('io lorikeet')).toBeTrue()
            expect(index.runs.has('the wren')).toBeTrue()
        })

        it('reads two colours joined by and, though a card name has the same words', () => {
            each([
                ['pink and white powers', ['pink power', 'white power'], ''],
                ['teal and yellow powers', ['teal power', 'yellow power'], ''],
                ['brown and yellow power birds', ['brown power', 'yellow power'], ''],
                ['black and white warbler', [], 'black and white warbler'],
                ['blue and yellow macaw', [], 'blue and yellow macaw'],
            ])
        })

        it('does not take a run made only of filter words for a name', () => {
            each([
                // Two words of Giant Fish Owl, and a size and a food.
                ['giant fish eaters', ['≥ 100 cm', 'eats fish'], ''],
                ['giant fish owl', [], 'giant fish owl'],
                ['fish owl in the forest', ['Forest'], 'fish owl'],
            ])
            expect(reader.read('giant fish eaters').named).toBeFalse()
        })

        it('knows how long the longest name is', () => {
            expect(nameIndex(['Great Blue Heron', 'Andean Cock-of-the-Rock'], ['Large Bird Specialist']).longest).toBe(5)
            expect(nameIndex(['Osprey'], ['Bird Counter', 'Large Bird Specialist']).longest).toBe(3)
        })

        it('indexes every run of two or more words of a name, and each word', () => {
            const index = nameIndex(['Great Blue Heron', 'Anna\'s Hummingbird'])

            expect(Array.from(index.runs).sort()).toEqual(['annas hummingbird', 'blue heron', 'great blue', 'great blue heron'])
            expect(index.words.has('heron')).toBeTrue()
            expect(index.words.has('herons')).toBeFalse()
            expect(reader.isNameWord('stork')).toBeTrue()
            // The start of a name's word is not that word.
            expect(reader.isNameWord('stor')).toBeFalse()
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

        it('leaves the other chips as they were read, also in a negated list', () => {
            // Removing the chip that carries the `not` must not turn the next one into a wish for European.
            expect(read('not oceania or european', ['not oceania'])).toEqual([['not European expansion'], 'not oceania'])
            expect(read('not oceania or european', ['european'])).toEqual([['not Oceania expansion'], 'european'])
            expect(read('no fish, rodents or seeds', ['rodents'])).toEqual([['no fish', 'no seed'], 'rodents'])
        })

        it('shows one chip for a phrase typed twice, since removing a chip removes its words wherever they are', () => {
            expect(read('wetland birds or wetland things that tuck')).toEqual([['Wetland'], 'tuck'])
            expect(read('wetland birds or wetland things that tuck', ['wetland'])).toEqual([[], 'wetland tuck'])
            expect(read('under 30 cm, under 30 cm')[0]).toEqual(['< 30 cm'])
            // Not the same phrase: one is negated.
            expect(read('wetland birds, not wetland')[0]).toEqual(['Wetland', 'not Wetland'])
        })

        it('forgets a phrase whose words are no longer in the box', () => {
            expect(stillTyped('cheap Wetland birds', ['wetland', 'at least 5 points'])).toEqual(['wetland'])
            expect(stillTyped('wetlands', ['wetland'])).toEqual([])
            expect(stillTyped('', ['wetland'])).toEqual([])
        })
    })

    describe('what is not read', () => {
        const words = (count: number): string =>
            Array.from({ length: count }, (_, index) => ['wetland', 'forest', 'heron'][index % 3]).join(' ')

        it('reads 100 words, and leaves a longer text alone', () => {
            expect(reader.read(words(100)).phrases.length).toBeGreaterThan(0)
            expect(reader.read(words(101))).toEqual({ phrases: [], rest: [], named: false, refused: [], dropped: [] })
        })

        it('counts a number and its unit as two words', () => {
            expect(reader.read(`${words(98)} under 30cm`).phrases).toEqual([])
            expect(reader.read(`${words(97)} under 30cm`).phrases.length).toBeGreaterThan(0)
        })

        it('answers for a pasted page at once', () => {
            // Trying every run of the words as a card name took over a second for 400 words, and ten for 800.
            reader.read('wetland')
            const started = performance.now()

            expect(reader.read(words(400)).phrases).toEqual([])
            expect(performance.now() - started).toBeLessThan(250)
        })

        it('tries a run of words as a card name only up to the length of the longest name', () => {
            // 100 words have 4,950 runs of two or more, which is what made a long text slow. Of two to five
            // words, the longest name here, they have 99 + 98 + 97 + 96.
            const letters = 'abcdefghij'
            const nonsense = Array.from({ length: 99 }, (_, index) => `q${letters[index % 10]}${letters[Math.floor(index / 10)]}x`)
            const has = spyOn(Set.prototype, 'has').and.callThrough()
            const { phrases, rest } = reader.read(`wetland ${nonsense.join(' ')}`)
            const runsTried = has.calls.allArgs().filter(([key]) => typeof key === 'string' && key.includes(' ')).length

            expect(runsTried).toBe(390)
            expect(phrases.map(labelOf)).toEqual(['Wetland'])
            expect(rest.length).toBe(99)
        })

        it('still knows the longest name there is, in a sentence', () => {
            // No run longer than the longest name is tried, so that length has to be right.
            each([['andean cock of the rock in the forest', ['Forest'], 'andean cock of the rock']])
        })

        it('names a lone character that is neither understood nor searched', () => {
            expect(reader.read('forest birds 5').dropped).toEqual(['5'])
            expect(reader.read('wetland birds x').dropped).toEqual(['x'])
            expect(reader.read('5 to 7').dropped).toEqual(['5', '7'])
            // A number that was read is not left over, and grammar is not named.
            expect(reader.read('forest birds worth 5 points').dropped).toEqual([])
            expect(reader.read('a forest bird').dropped).toEqual([])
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
        afterEach(() => tryFanArtFilter())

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
            // The phrase is the filter only with the flag set (fan-art-filter.ts).
            tryFanArtFilter(true)

            expect(narrow('facing left').query.beak).toEqual({ left: true, right: false })
            expect(narrow('fan art').query.fanArt).toBeTrue()
            expect(narrow('wetland', { fanArt: true }).query.fanArt).toBeTrue()
        })

        it('switches no Fan Art filter on while the filter is hidden', () => {
            tryFanArtFilter(false)

            expect(narrow('fan art').query.fanArt).toBeFalse()
            expect(narrow('wetland fan art pack').query.fanArt).toBeFalse()
            expect(narrow('wetland fan art pack').query.stats.habitat.wetland).toBe(1)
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
