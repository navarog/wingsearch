import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { AppState, SearchQuery } from './app.interfaces'
import { birdCardsSearch, removeDiacritics, searchWords } from './cards-search'
import Controls from './cards-search.controls.json'
import DaJson from '../../assets/data/i18n/da.json'
import DeJson from '../../assets/data/i18n/de.json'
import EsJson from '../../assets/data/i18n/es.json'
import FrJson from '../../assets/data/i18n/fr.json'
import JaJson from '../../assets/data/i18n/ja.json'
import KoJson from '../../assets/data/i18n/ko.json'
import ZhHansJson from '../../assets/data/i18n/zh-Hans.json'
import ZhHantJson from '../../assets/data/i18n/zh-Hant.json'
import ThJson from '../../assets/data/i18n/th.json'
import HiJson from '../../assets/data/i18n/hi.json'
import LtJson from '../../assets/data/i18n/lt.json'
import NlJson from '../../assets/data/i18n/nl.json'
import PlJson from '../../assets/data/i18n/pl.json'
import PtBrJson from '../../assets/data/i18n/pt-BR.json'
import TrJson from '../../assets/data/i18n/tr.json'
import UkJson from '../../assets/data/i18n/uk.json'

/**
 * The text search in every script. The index used to cut a text at /\W+/, which knows the letters a to
 * z and no others: a word in Japanese or in Cyrillic letters was no word, and the table of accents made
 * a Latin o of the Cyrillic о, so a Ukrainian word with an о in it was searched as the letter o and
 * found nearly every card. This spec holds what a word in another script finds now, and holds English,
 * and every other language of the site, to what they found before (cards-search.controls.json).
 */

type Card = { id: number, [field: string]: unknown }

const allOn = (keys: string[]) => keys.reduce((acc, key) => ({ ...acc, [key]: true }), {})

// The search form's own defaults, which is what a player who has only typed something is searching with.
const formQuery = (main: string, overrides: Partial<SearchQuery> = {}): SearchQuery => ({
    main,
    bonus: [],
    stats: { habitat: { forest: 0, grassland: 0, wetland: 0 }, birds: true, bonuses: true, hummingbirds: true, rulings: false },
    expansion: allOn(['core', 'european', 'oceania', 'asia', 'americas']) as SearchQuery['expansion'],
    promoPack: allOn(['promoAsia', 'promoCA', 'promoEurope', 'promoNZ', 'promoUK', 'promoUS']) as SearchQuery['promoPack'],
    eggs: { min: 0, max: 6 },
    points: { min: 0, max: 9 },
    wingspan: { min: 0, max: 500 },
    foodCost: { min: 0, max: 3 },
    colors: allOn(['brown', 'pink', 'white', 'teal', 'yellow']) as SearchQuery['colors'],
    food: { invertebrate: 0, seed: 0, fruit: 0, fish: 0, rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0 },
    nest: allOn(['bowl', 'cavity', 'ground', 'none', 'platform', 'wild']) as SearchQuery['nest'],
    beak: { left: true, right: true },
    ...overrides,
})

// The language files the site has. A language that is added needs a line here only when the controls
// file holds queries for it; no test below counts the languages.
const payloads: { [language: string]: unknown } = {
    da: DaJson, de: DeJson, es: EsJson, fr: FrJson, ja: JaJson, lt: LtJson,
    nl: NlJson, pl: PlJson, 'pt-BR': PtBrJson, tr: TrJson, uk: UkJson,
    ko: KoJson,
    'zh-Hans': ZhHansJson,
    'zh-Hant': ZhHantJson,
    th: ThJson,
    hi: HiJson,
}

// One translated state per language, built once: setLanguage builds the card arrays and the indexes.
const states: { [language: string]: AppState } = {}
const stateIn = (language: string): AppState => states[language] = states[language] || (language === 'en'
    ? initialState
    : appReducer(initialState, appActions.setLanguage({
        payload: payloads[language], language, expansion: formQuery('').expansion,
    } as any)))

const searchIn = (language: string, main: string, overrides: Partial<SearchQuery> = {}): AppState =>
    appReducer(stateIn(language), appActions.search(formQuery(main, overrides)))

const shown = (state: AppState): Card[] => [...state.displayedCards, ...state.displayedCardsHidden] as unknown as Card[]
const isRuling = (card: Card) => card.CardType === 'Ruling'
const resultIds = (state: AppState): number[] => shown(state).filter(card => !isRuling(card)).map(card => card.id)
const cardsOf = (language: string): Card[] => [...stateIn(language).birdCards, ...stateIn(language).bonusCards] as unknown as Card[]
const nameOf = (card: Card): string => String(card['Common name'] || card['Bonus card'])
const names = (state: AppState): string[] => shown(state).map(nameOf).sort()
const sorted = (ids: number[]): number[] => [...ids].sort((a, b) => a - b)

// What a card holds, as this spec reads it and not as the index does: small letters, no accents and no
// marks, cut wherever something stands that is no letter and no digit.
const NAMES = ['Common name', 'Scientific name', 'Bonus card']
const TEXTS = ['Power text', 'Condition', 'VP']
const UNSPACED = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]/u
const read = (value: unknown): string => removeDiacritics(String(value || '').toLowerCase().normalize('NFKC'))
    .replace(/[\p{M}\p{Cf}]/gu, '').replace(/[^\p{L}\p{N}_]+/gu, ' ').trim()

/**
 * The rule of the index, said plainly. A name holds a query when each of its words is part of a word of
 * the name. A text holds it when each of its words is the start or the end of a word of the text, and,
 * for a word in a script that is written without spaces, when the word stands anywhere in the text.
 */
const holds = (card: Card, query: string): boolean => {
    const asked = read(query).split(' ')
    const inName = NAMES.some(field => card[field]
        && asked.every(word => read(card[field]).split(' ').some(has => has.includes(word))))
    const inText = TEXTS.some(field => {
        if (!card[field]) return false
        const text = read(card[field])
        return asked.every(word => UNSPACED.test(word)
            ? text.includes(word)
            : text.split(' ').some(has => has.startsWith(word) || has.endsWith(word)))
    })
    return inName || inText
}

describe('the text search in every script', () => {
    describe('a word in Cyrillic letters', () => {
        const CYRILLIC_O = /[\u043e\u041e]/
        const languages = ['en', ...Object.keys(payloads)]

        // The cause of "a Ukrainian word finds 692 birds": the table of accents listed the Cyrillic о
        // among the forms of the Latin o, and the index dropped every other Cyrillic letter. The word
        // was searched as the letter o, in every language of the site.
        it('is not searched as the Latin letter o, in any language', () => {
            languages.forEach(language => {
                const strangers = shown(searchIn(language, 'чорновола')).filter(card => !holds(card, 'чорновола'))

                expect(strangers.length).withContext(`${language}: cards shown for чорновола that do not hold it`).toBe(0)
            })
        })

        it('finds no card by the Cyrillic о alone unless the card has that letter', () => {
            languages.forEach(language => {
                const strangers = shown(searchIn(language, '\u043e'))
                    .filter(card => ![...NAMES, ...TEXTS].some(field => CYRILLIC_O.test(String(card[field] || ''))))

                expect(strangers.length).withContext(`${language}: cards without a Cyrillic о shown for it`).toBe(0)
            })
        })

        it('finds nothing on the English site, whose cards have no Cyrillic letter', () => {
            expect(resultIds(searchIn('en', 'чорновола'))).toEqual([])
            expect(resultIds(searchIn('en', '\u043e'))).toEqual([])
        })

        it('leaves the Latin o what it was', () => {
            expect(resultIds(searchIn('en', 'oy'))).toEqual(Controls.english.find(entry => entry.query === 'oy').ids)
        })

        it('still finds the one French name that is written with a Cyrillic о and a macron by its Latin letters', () => {
            // Kākāpō, card 302: the French file writes its last letter as U+043E U+0304.
            const kakapo = cardsOf('fr').find(card => /\u043e\u0304/.test(nameOf(card)))

            expect(kakapo).toBeDefined()
            expect(resultIds(searchIn('fr', 'kakapo'))).toContain(kakapo.id)
        })
    })

    describe('in Ukrainian, with the site\'s own file', () => {
        // What is expected is read from the language file. Every card whose name has what was typed has to
        // be listed (`missing`), and no card may be listed that does not hold it as the index reads a card
        // (`strangers`, by `holds` above). Three birds are a Гіла today, one is the Гіла чорновола and no
        // text has either word; a name or a text that a translator adds is expected with the others.
        const withName = (...parts: string[]) =>
            sorted(cardsOf('uk').filter(card => parts.every(part => read(nameOf(card)).includes(read(part)))).map(card => card.id))
        const missing = (found: AppState, ...parts: string[]): number[] =>
            withName(...parts).filter(id => !resultIds(found).includes(id))
        const strangers = (found: AppState, query: string): string[] => shown(found).filter(card => !holds(card, query)).map(nameOf)
        const ACORN_WOODPECKER = 'Гіла чорновола'

        it('finds the birds whose name starts with a word', () => {
            const found = searchIn('uk', 'Гіла')

            expect(missing(found, 'Гіла')).toEqual([])
            expect(strangers(found, 'Гіла')).toEqual([])
            expect(names(found).map(read)).toContain(read(ACORN_WOODPECKER))
            expect(resultIds(found).length).toBeGreaterThan(1)
        })

        it('finds the one bird by the second word of its name', () => {
            // The word has three о in it. Searched as the Latin letter o it listed 790 cards.
            const found = searchIn('uk', 'чорновола')

            expect(missing(found, 'чорновола')).toEqual([])
            expect(strangers(found, 'чорновола')).toEqual([])
            expect(names(found).map(read)).toContain(read(ACORN_WOODPECKER))
            expect(resultIds(found).length).toBeLessThan(10)
            expect(found.suggestionsFor).toBeNull()
        })

        it('finds the birds that have four letters inside a word of their name, and no other', () => {
            const found = searchIn('uk', 'орно')

            expect(missing(found, 'орно')).toEqual([])
            expect(strangers(found, 'орно')).toEqual([])
            expect(resultIds(found).length).toBeGreaterThan(1)
            expect(found.suggestionsFor).toBeNull()
        })

        it('finds the one bird by both words of its name', () => {
            ['Гіла чорновола', 'чорновола гіла'].forEach(query => {
                const found = searchIn('uk', query)

                expect(missing(found, 'Гіла', 'чорновола')).withContext(query).toEqual([])
                expect(strangers(found, query)).withContext(query).toEqual([])
                expect(names(found).map(read)).withContext(query).toContain(read(ACORN_WOODPECKER))
                expect(resultIds(found).length).withContext(query).toBeLessThan(10)
            })
        })

        it('finds a word of a card\'s text', () => {
            const found = shown(searchIn('uk', 'гравця'))

            expect(found.length).toBeGreaterThan(0)
            found.forEach(card => expect(String(card['Power text']).toLowerCase()).withContext(nameOf(card)).toContain('гравця'))
        })

        // Some Ukrainian names are printed with a stress mark (U+0301) over a vowel. Nobody types it, so
        // the mark is left out of the index and of the query: the name is found either way, and as a
        // find, where it used to be shown as a guess.
        it('finds a name that is printed with a stress mark, typed with the mark and without it', () => {
            const stressed = cardsOf('uk').filter(card => /\u0301/.test(nameOf(card)))

            expect(stressed.length).toBeGreaterThan(0)
            stressed.forEach(card => {
                const withMark = searchIn('uk', nameOf(card))
                const without = searchIn('uk', nameOf(card).replace(/\u0301/g, ''))

                expect(resultIds(withMark)).withContext(nameOf(card)).toContain(card.id)
                expect(resultIds(without)).withContext(nameOf(card)).toContain(card.id)
                expect(without.suggestionsFor).withContext(nameOf(card)).toBeNull()
            })
        })

        // The apostrophe inside a Ukrainian word is written ' or \u2019 on the cards, and both are gaps to
        // the index. It can also be typed as U+02BC, which Unicode has as a letter: read as one, the word
        // was a word that no card has, and its birds were shown as guessed names.
        it('finds a name with an apostrophe in it, however the apostrophe is typed', () => {
            const named = cardsOf('uk').filter(card => /[\u0400-\u04ff]['\u2019\u02bc][\u0400-\u04ff]/.test(nameOf(card)))

            expect(named.length).toBeGreaterThan(0)
            named.forEach(card => {
                const word = nameOf(card).trim().split(' ').find(part => /['\u2019\u02bc]/.test(part))
                const typed = ['\'', '\u2019', '\u02bc'].map(sign => searchIn('uk', word.replace(/['\u2019\u02bc]/g, sign)))

                typed.forEach(found => {
                    expect(resultIds(found)).withContext(word).toContain(card.id)
                    expect(resultIds(found)).withContext(word).toEqual(resultIds(typed[0]))
                    expect(found.suggestionsFor).withContext(word).toBeNull()
                })
            })
        })

        it('keeps й and ї the letters they are', () => {
            // A letter of its own in the alphabet is no и or і with a mark left out.
            const bird = cardsOf('uk').find(card => /ї/.test(nameOf(card)))
            const word = nameOf(bird).toLowerCase().split(' ').find(part => part.includes('ї'))

            expect(resultIds(searchIn('uk', word))).toContain(bird.id)
            expect(stateIn('uk').search.birdCards.search({ query: word.replace(/ї/g, 'і'), field: 'Common name' })
                .map((card: Card) => card.id)).not.toContain(bird.id)
        })

        it('finds no card for letters that no card has', () => {
            ['Common name', 'Scientific name', 'Power text'].forEach(field =>
                expect(stateIn('uk').search.birdCards.search({ query: 'щщщжжж', field })).toEqual([]))
            expect(resultIds(searchIn('uk', 'щщщжжж'))).toEqual([])
        })
    })

    // FlexSearch keeps the first score a card has for a string and leaves out what scores under a text's
    // threshold. A single letter is the end of many words: where a card's text first has it as the end of
    // a word that stands late, the letter is left out, and is then not noted as the start of a later word
    // either. So a query of one letter misses a few cards that have a word starting with it (7 of 209 for
    // the Ukrainian з, 2 of 776 for the English t, when this was written), and lists none without the
    // letter. English has always done so; it is pinned here, not mended.
    describe('in Danish, with the site\'s own file', () => {
        // Six Danish birds had no Danish name until December 2026 and were found by their English names
        // alone. Each has a name now and is found by it as every other bird is: a name is indexed whole and
        // by every part of each of its words, whoever gave it. One name of each kind is typed here: one that
        // Wikidata gives, and the two that a published list of names gives.
        const NAMED: [number, string, string, string][] = [
            [653, 'Olivenskarv', 'Oliven', 'venska'],
            [698, 'Darwin Island-darwinfinke', 'Darwin Isl', 'winfink'],
            [530, 'Newzealandsk Alfeterne', 'Newzealandsk Alf', 'lfetern'],
        ]
        const strangers = (found: AppState, query: string): string[] => shown(found).filter(card => !holds(card, query)).map(nameOf)

        const title = (id: number) => `finds card ${id} by its whole name, by the start of it and by letters inside it`

        NAMED.forEach(([id, name, start, inside]) => it(title(id), () => {
            expect(nameOf(cardsOf('da').find(card => card.id === id))).toBe(name)
            for (const typed of [name, name.toLowerCase(), start, inside]) {
                const found = searchIn('da', typed)

                expect(resultIds(found)).withContext(typed).toContain(id)
                expect(strangers(found, typed)).withContext(typed).toEqual([])
                // The text search found it: no closest names were shown in the place of a result.
                expect(found.suggestionsFor).withContext(typed).toBeFalsy()
            }
        }))
    })

    describe('a query of one letter', () => {
        const LETTERS: [string, string][] = [['uk', 'з'], ['uk', 'у'], ['uk', 'я'], ['uk', 'м'], ['uk', 'і'], ['en', 't'], ['en', 'e']]

        LETTERS.forEach(([language, letter]) => it(`lists no card without it and nearly every card with it: ${language} ${letter}`, () => {
            const found = shown(searchIn(language, letter))
            const listed = new Set(found.map(card => card.id))
            const without = found.filter(card => ![...NAMES, ...TEXTS].some(field => read(card[field]).includes(letter)))
            const withIt = cardsOf(language).filter(card => NAMES.some(field => read(card[field]).includes(letter))
                || TEXTS.some(field => read(card[field]).split(' ').some(word => word.startsWith(letter))))

            expect(without.map(nameOf)).toEqual([])
            expect(withIt.length).toBeGreaterThan(100)
            expect(withIt.filter(card => listed.has(card.id)).length).toBeGreaterThanOrEqual(Math.floor(withIt.length * 0.9))
        }))
    })

    describe('in Japanese, with the site\'s own file', () => {
        const BAYA_WEAVER = 'キムネコウヨウジャク'
        const textsWith = (part: string) => sorted(cardsOf('ja')
            .filter(card => [...NAMES, ...TEXTS].some(field => read(card[field]).includes(read(part)))).map(card => card.id))

        it('finds a bird by its whole name, by the start of it and by letters inside it', () => {
            [BAYA_WEAVER, 'キムネ', 'コウヨウ', 'コウヨ', 'ジャク'].forEach(query => {
                const found = searchIn('ja', query)

                expect(sorted(resultIds(found))).withContext(query).toEqual(textsWith(query))
                expect(names(found)).withContext(query).toContain(BAYA_WEAVER)
                expect(found.suggestionsFor).withContext(query).toBeNull()
            })
            // One bird today; another name with these letters would be found with it.
            expect(resultIds(searchIn('ja', 'キムネ')).length).toBeLessThan(10)
            expect(resultIds(searchIn('ja', 'コウヨウ')).length).toBeLessThan(10)
        })

        it('finds the cards whose text holds three characters, and no other', () => {
            const found = searchIn('ja', 'この鳥')

            expect(sorted(resultIds(found))).toEqual(textsWith('この鳥'))
            expect(resultIds(found).length).toBeGreaterThan(1)
        })

        it('reads a full-width digit as the digit', () => {
            // The Japanese texts print their numbers full-width: ３枚.
            const found = resultIds(searchIn('ja', '３枚'))

            expect(found.length).toBeGreaterThan(0)
            expect(resultIds(searchIn('ja', '3枚'))).toEqual(found)
        })

        // A Japanese sentence is one run of letters, which the index of a text holds as pairs of
        // neighbouring letters. Every run of one to four letters of every Japanese text is asked here,
        // of the index itself: it answers with the cards whose text has the run, all of them and no other.
        it('finds every run of letters of every text in the cards that have it and no other', () => {
            const birds = stateIn('ja').birdCards as unknown as Card[]
            const index = stateIn('ja').search.birdCards
            const texts = birds.map(card => ({ id: card.id, text: read(card['Power text']) }))
            const runs = new Set<string>()
            texts.forEach(({ text }) => (text.match(/[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]+/gu) || []).forEach(run => {
                const letters = Array.from(run)
                for (let length = 1; length <= 4; length++)
                    for (let at = 0; at + length <= letters.length; at++) runs.add(letters.slice(at, at + length).join(''))
            }))
            const wrong: string[] = []
            runs.forEach(run => {
                const found = sorted(index.search({ query: run, field: 'Power text' }).map((card: Card) => card.id))
                const holding = sorted(texts.filter(({ text }) => text.includes(run)).map(({ id }) => id))
                if (found.join() !== holding.join()) wrong.push(`${run}: found ${found.length}, in ${holding.length} texts`)
            })

            expect(runs.size).toBeGreaterThan(1000)
            expect(wrong).toEqual([])
        })

        it('finds no card for letters that no card has', () => {
            expect(textsWith('ヌヌヌ')).toEqual([]);
            ['Common name', 'Scientific name', 'Power text'].forEach(field =>
                expect(stateIn('ja').search.birdCards.search({ query: 'ヌヌヌ', field })).toEqual([]))
            expect(resultIds(searchIn('ja', 'ヌヌヌ'))).toEqual([])
        })
    })

    /**
     * The languages whose script has a font of its own, each with the site's own file: a language
     * that joins them gets its line here, and its payload above. What is asked is read from the
     * file: the first bird whose name in the language is one word of four letters or more of the
     * script, and the first word of two letters or more of that script in its power text.
     */
    const OWN_SCRIPT: [language: string, script: RegExp][] = [
        ['ko', /\p{scx=Hangul}/u],
        ['zh-Hans', /\p{scx=Han}/u],
        ['zh-Hant', /\p{scx=Han}/u],
        ['th', /\p{scx=Thai}/u],
        ['hi', /\p{scx=Devanagari}/u],
    ]
    OWN_SCRIPT.forEach(([language, script]) => describe(
        `in a language whose script has a font of its own (${language}), with the site's own file`, () => {
        const ofScript = (text: unknown) => Array.from(String(text || '')).filter(letter => script.test(letter))
        const birds = () => (stateIn(language).birdCards as unknown as Card[])
        const bird = () => birds().find(card => {
            const name = String(card['Common name'])
            return !/\s/.test(name) && ofScript(name).length >= 4 && ofScript(name).length === Array.from(name).length
                && ofScript(card['Power text']).length >= 5
        })

        it('has a bird with a name and a power text in the script', () => {
            expect(bird()).toBeTruthy()
        })

        it('finds a bird by its whole name, by the start of it and by letters inside it', () => {
            const name = Array.from(nameOf(bird()));
            [name.join(''), name.slice(0, -1).join(''), name.slice(1, -1).join(''), name.slice(1).join('')].forEach(query => {
                const found = searchIn(language, query)

                expect(names(found)).withContext(query).toContain(nameOf(bird()))
                expect(found.suggestionsFor).withContext(query).toBeNull()
                // Every card that is found has the letters in a name or in a text.
                shown(found).filter(card => !isRuling(card)).forEach(card =>
                    expect([...NAMES, ...TEXTS].some(field => read(card[field]).includes(read(query))))
                        .withContext(`${query}: ${nameOf(card)}`).toBe(true))
            })
        })

        it('finds a bird by a word of its power text', () => {
            const word = String(bird()['Power text']).split(/[^\p{L}\p{M}\p{N}]+/u).find(part => ofScript(part).length >= 2)
            const found = searchIn(language, word)

            expect(resultIds(found)).withContext(word).toContain(bird().id)
            expect(found.suggestionsFor).withContext(word).toBeNull()
        })

        it('finds no card for letters that no card has', () => {
            // The bird's name three times over, which no name and no text holds.
            const query = nameOf(bird()).repeat(3)

            expect(resultIds(searchIn(language, query))).toEqual([])
        })
    }))

    /**
     * Cards in scripts the site has no file for. Every name and text below is made up for this spec:
     * none is a translation of a card, no translator has read one, and no file of the site has them.
     * The first card of each list is the one that is looked for; the other two are there to be left out.
     *
     * `marks` says what the index does with the marks of the script, by what is typed:
     * `finds` is found as well (a mark that people leave out when they type, or put in another form),
     * `none` finds nothing (a mark that is part of the letter: without it, or with another, it is another word).
     */
    const MADE_UP: {
        script: string
        cards: [string, string][]
        whole: string, start: string, inside: string, inText: string, none: string
        finds: string[], findsNone: string[]
    }[] = [
        {
            // Written without spaces. The vowels and tone marks above and below a letter are marks of
            // the Thai script and part of the word: they are kept.
            script: 'Thai',
            cards: [
                ['นกกระจาบธรรมดา', 'ซุกการ์ดไว้ใต้นกตัวนี้ได้ถึง 3 ใบ แล้ววางไข่ 1 ฟอง'],
                ['เหยี่ยวออสเปร', 'ผู้เล่นทุกคนได้รับปลา 1 ตัวจากกองกลาง'],
                ['นกแสกทุ่งหญ้า', 'ทอยลูกเต๋าทั้งหมดที่อยู่นอกรางอาหาร'],
            ],
            whole: 'นกกระจาบธรรมดา', start: 'นกกระ', inside: 'จาบ', inText: 'ไข่', none: 'ช้างน้ำ',
            finds: [],
            // The same two letters under another tone mark are another word (fever, not egg).
            findsNone: ['ไข้'],
        },
        {
            // Written without spaces, and without marks.
            script: 'Simplified Chinese',
            cards: [
                ['黄胸织布鸟', '从手牌中将至多3张牌藏在这只鸟下面。如果至少藏了1张牌，就在这只鸟上放1枚蛋。'],
                ['仓鸮', '掷出所有不在喂食器里的骰子。'],
                ['普通翠鸟', '所有玩家从供应堆获得1条鱼。'],
            ],
            whole: '黄胸织布鸟', start: '黄胸', inside: '胸织布', inText: '藏在这', none: '企鹅',
            // A full-width digit is the digit.
            finds: ['黄胸织', '３张牌'],
            findsNone: ['织胸'],
        },
        {
            // Written with spaces. A syllable typed as its separate jamo is the syllable.
            script: 'Korean',
            cards: [
                ['노랑가슴베짜기새', '손에 든 카드를 3장까지 이 새 밑에 끼워 넣고, 알 1개를 낳습니다.'],
                ['물수리', '모든 플레이어가 공급처에서 물고기 1개를 얻습니다.'],
                ['가면올빼미', '모이통 밖의 주사위를 모두 굴립니다.'],
            ],
            whole: '노랑가슴베짜기새', start: '노랑가슴', inside: '가슴베', inText: '끼워', none: '펭귄',
            finds: ['노랑가슴'.normalize('NFD')],
            findsNone: [],
        },
        {
            // The vowel points and the doubling sign are written in a schoolbook and left out everywhere
            // else, so they are left out of the index and of the query.
            script: 'Arabic',
            cards: [
                ['الحَبَّاك الأصفر', 'ضع بيضة واحدة على هذا الطائر'],
                ['العقاب النساري', 'يحصل كل لاعب على سمكة واحدة'],
                ['بومة الحظائر', 'ارم كل النرد خارج المعلف'],
            ],
            whole: 'الحَبَّاك الأصفر', start: 'الحب', inside: 'حبا', inText: 'بيضة', none: 'بطريق',
            finds: ['الحباك الأصفر', 'الحباك'],
            findsNone: [],
        },
        {
            // The points under and in the letters are left out by nearly everyone who types Hebrew, so
            // they are left out of the index and of the query.
            script: 'Hebrew',
            cards: [
                ['אוֹרֵג צָהֹב', 'הנח ביצה אחת על הציפור הזו'],
                ['שלך דייג', 'כל שחקן מקבל דג אחד מהמאגר'],
                ['תנשמת לבנה', 'הטל את כל הקוביות שמחוץ למתקן'],
            ],
            whole: 'אוֹרֵג צָהֹב', start: 'אור', inside: 'ורג', inText: 'ביצה', none: 'פינגווין',
            finds: ['אורג צהב', 'אורג'],
            findsNone: [],
        },
        {
            // A Greek word in capitals has no accent and no final sigma, and many people type neither:
            // the accent is left out, as it is for the Latin letters, and the final sigma is the sigma.
            script: 'Greek',
            cards: [
                ['Υφάντρα της Ινδίας', 'Γέννησε 1 αυγό πάνω σε αυτό το πουλί.'],
                ['Ψαραετός', 'Όλοι οι παίκτες παίρνουν 1 ψάρι από το απόθεμα.'],
                ['Τυτώ η λευκή', 'Ρίξε όλα τα ζάρια εκτός ταΐστρας.'],
            ],
            whole: 'Υφάντρα της Ινδίας', start: 'Υφάν', inside: 'ντρ', inText: 'αυγό', none: 'πιγκουίνος',
            finds: ['υφαντρα της ινδιας', 'ΥΦΑΝΤΡΑ ΤΗΣ ΙΝΔΙΑΣ', 'ινδιασ'],
            findsNone: [],
        },
        {
            // The vowel signs and the sign that joins two consonants are part of the word: they are kept.
            script: 'Devanagari',
            cards: [
                ['बया पक्षी', 'इस पक्षी पर 1 अंडा रखें।'],
                ['मछलीमार बाज', 'हर खिलाड़ी को 1 मछली मिलती है।'],
                ['खलिहान उल्लू', 'सभी पासे फेंकें।'],
            ],
            whole: 'बया पक्षी', start: 'बया', inside: 'क्ष', inText: 'अंडा', none: 'पेंगुइन',
            finds: [],
            // The name's letters without their signs, and under another vowel sign.
            findsNone: ['पकष', 'बयी'],
        },
        {
            // As Devanagari: the vowel signs are part of the word and are kept.
            script: 'Bengali',
            cards: [
                ['বাবুই পাখি', 'এই পাখির উপর ১টি ডিম রাখুন।'],
                ['মাছমুরাল', 'প্রত্যেক খেলোয়াড় ১টি মাছ পায়।'],
                ['লক্ষ্মীপেঁচা', 'সব পাশা ছুঁড়ুন।'],
            ],
            whole: 'বাবুই পাখি', start: 'বাবু', inside: 'বুই', inText: 'ডিম', none: 'পেঙ্গুইন',
            finds: [],
            findsNone: ['ববই', 'পখ'],
        },
    ]

    MADE_UP.forEach(({ script, cards, whole, start, inside, inText, none, finds, findsNone }) => {
        describe(`in ${script}, with made-up cards`, () => {
            const index = birdCardsSearch(cards.map(([name, text], at) => ({
                id: at + 1, 'Common name': name, 'Scientific name': `Avis ficta ${at + 1}`, 'Power text': text,
            })) as any)
            const found = (query: string, field: string): number[] => index.search({ query, field }).map((card: Card) => card.id)
            const anywhere = (query: string): number[] =>
                sorted(Array.from(new Set(['Common name', 'Scientific name', 'Power text'].flatMap(field => found(query, field)))))

            it('finds a card by its whole name', () => expect(found(whole, 'Common name')).toEqual([1]))
            it('finds it by the start of its name', () => expect(found(start, 'Common name')).toEqual([1]))
            it('finds it by letters inside its name', () => expect(found(inside, 'Common name')).toEqual([1]))
            it('finds it by a word, or three characters, inside its text', () => expect(found(inText, 'Power text')).toEqual([1]))
            it('finds no card for a word that no card has', () => expect(anywhere(none)).toEqual([]))

            finds.forEach(typed =>
                it(`finds it as it is typed: ${typed}`, () => expect(anywhere(typed)).toEqual([1])))
            findsNone.forEach(typed =>
                it(`does not take another word for it: ${typed}`, () => expect(anywhere(typed)).toEqual([])))
        })
    })

    describe('in English', () => {
        // Taken before the index read any script but the Latin one: the same cards in the same order.
        Controls.english.forEach(({ query, ids }) =>
            it(`finds what it found for "${query}"`, () => expect(resultIds(searchIn('en', query))).toEqual(ids)))

        it('has a whole name, each of its words, the end of a word and a word of the texts among its queries', () => {
            ['Baya Weaver', 'Baya', 'Weaver', 'eaver', 'tuck'].forEach(query =>
                expect(Controls.english.some(entry => entry.query === query)).withContext(query).toBeTrue())
            expect(Controls.english.length).toBeGreaterThanOrEqual(25)
        })

        // The rulings have an index of their own, made by the same two kinds of field.
        Controls.rulings.forEach(({ query, rulings }) =>
            it(`shows the rulings it showed for "${query}"`, () => {
                const state = searchIn('en', query, { stats: { ...formQuery('').stats, rulings: true } })

                expect(shown(state).filter(isRuling).map(ruling => ruling.id as unknown as string)).toEqual(rulings)
            }))

        it('reads the apostrophe that is a letter as the apostrophe', () => {
            // U+02BC in the place of ' finds what the word finds with the plain one.
            ['bird\'s', 'Cooper\'s'].forEach(word => {
                const found = searchIn('en', word.replace('\'', '\u02bc'))

                expect(resultIds(found)).withContext(word).toEqual(resultIds(searchIn('en', word)))
                expect(resultIds(found).length).withContext(word).toBeGreaterThan(0)
                expect(found.suggestionsFor).withContext(word).toBeNull()
            })
        })

        it('reads a text of plain letters the short way as the long way reads it', () => {
            // A text of nothing but plain letters, digits and signs is not sent through the table of
            // accents. One letter with an accent after it sends it there, and what is read before that
            // letter has to be what the short way read.
            const fields = ['Common name', 'Scientific name', 'Power text', 'Bonus card', 'Condition', 'VP']
            const cards = [...initialState.birdCards, ...initialState.bonusCards] as unknown as { [field: string]: unknown }[]
            const texts = cards.flatMap(card => fields.map(field => card[field]))
                .filter((text): text is string => typeof text === 'string')
                .concat(['', ' ', 'Don\'t [card]_x  9', 'A\tB\nC', '3/4 & more!', '--'])
            const plain = texts.filter(text => /^[\t\n\r -~]*$/.test(text))

            expect(plain.length).toBeGreaterThan(2000)
            plain.forEach(text =>
                expect(searchWords(`${text} \u00e9`)).withContext(text).toBe(`${searchWords(text)} e`.replace(/ +/g, ' ')))
            expect(searchWords('Don\'t [card]_x  9')).toBe('don t card _x 9')
            // The sign for kelvin is no plain letter, and its small letter is one.
            expect(searchWords('\u212a')).toBe('k')
        })
    })

    describe('in every other language of the site', () => {
        /**
         * The lists that are no longer what they were, each with why. Every list that is not named here
         * is the list from before the change, id for id and in its order. A list that is named is held to
         * being no worse: no card that holds the query is lost, and every card that came holds it.
         */
        const BETTER: { [language: string]: { [query: string]: string } } = {
            fr: {
                réserve: 'more cards: one writes é as e and a mark of its own (U+0301); a translation run gave the others their text',
                ouett: 'more cards: a translation run gave the language a name or a text for them',
                mangeoire: 'more cards: a translation run gave the language a name or a text for them',
            },
            ja: {
                キムネ: 'found: the start of a name, where there was nothing',
                コウヨ: 'found: letters inside a name, where there was nothing',
                差し込む: 'found: a word of the texts, where there was nothing',
                '３枚': 'found: a number and its counter in the texts, where there was nothing',
            },
            tr: {
                İspinoz: 'more cards, the old in another order: İ is an i and a dot (U+0307); a translation run named more birds',
                ayku: 'more cards: a translation run gave the language a name or a text for them',
                supply: 'no card: the word is English, and a translation run made the texts that had it Turkish',
            },
            uk: {
                'Гіла чорновола': 'the one bird, where every card with a Latin o in it was shown',
                орно: 'the birds with these letters in their name, where every card with a Latin o in it was shown',
                гравця: 'found: a word of the texts, where there was nothing',
                Бджолоїдка: 'the birds with the word in their name, where every card with a Latin o in it was shown',
            },
            'pt-BR': {
                jogadores: 'more cards, the old in another order: a translation run gave the language a text for them',
                mão: 'more cards, the old in another order: a translation run gave the language a text for them',
            },
            da: {
                foderbrættet: 'more cards: a translation run gave the language a name or a text for them',
                Fisk: 'more cards: a translation run gave the language a name or a text for them',
            },
            de: {
                Großer: 'more cards: a translation run gave the language a name or a text for them',
                Vorrat: 'more cards: a translation run gave the language a name or a text for them',
            },
            es: {
                suministro: 'more cards: a translation run gave the language a name or a text for them',
                escad: 'more cards: a translation run gave the language a name or a text for them',
                Lechu: 'more cards: a translation run gave the language a name or a text for them',
            },
            lt: {
                Liepsn: 'more cards: a translation run gave the language a name or a text for them',
                pelėda: 'more cards: a translation run gave the language a name or a text for them',
                kauliukus: 'more cards: a translation run gave the language a name or a text for them',
            },
            nl: {
                dobbelstenen: 'more cards: a translation run gave the language a name or a text for them',
            },
            pl: {
                Złotogłowy: 'more cards: a translation run gave the language a name or a text for them',
            },
        }
        const languages: { [language: string]: { kind: string, query: string, ids: number[] }[] } = Controls.languages

        Object.entries(languages).forEach(([language, entries]) => describe(language, () => {
            entries.forEach(({ kind, query, ids }) => {
                const why = (BETTER[language] || {})[query]

                it(`${why ? 'finds no worse than it did' : 'finds what it found'} for ${kind}, "${query}"`, () => {
                    expect(payloads[language]).withContext(`the language file of ${language}`).toBeDefined()
                    const found = resultIds(searchIn(language, query))
                    if (!why) {
                        expect(found).toEqual(ids)
                        return
                    }
                    const byId = new Map(cardsOf(language).map(card => [card.id, card]))
                    const lost = ids.filter(id => !found.includes(id)).filter(id => holds(byId.get(id), query))
                    const strangers = found.filter(id => !ids.includes(id)).filter(id => !holds(byId.get(id), query))

                    expect(lost).withContext('cards that hold the query and are no longer found').toEqual([])
                    expect(strangers).withContext('cards that are found now and do not hold the query').toEqual([])
                })
            })

            it('has a query of each kind', () => {
                expect(entries.map(entry => entry.kind)).toEqual([
                    'a whole name', 'the start of a name', 'letters inside a name', 'a word of a text', 'a word with a letter beyond ASCII',
                ])
            })
        }))
    })
})
