import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { BirdCard, BonusCard } from './app.interfaces'
import {
    buildRulingFinder, cardName, rulingFinder, tokens, CARD_PAGE_LIMIT, CLOSE_LIMIT, NAMED_BOOST, NAMED_GENERAL_BOOST, NEAREST_FLOOR,
    NEAREST_LIMIT, RulingEntry, RulingHit, RulingSearchResult
} from './ruling-finder'
import Fixture from './ruling-finder.fixture.json'
import DaJson from '../../assets/data/i18n/da.json'
import DeJson from '../../assets/data/i18n/de.json'
import EsJson from '../../assets/data/i18n/es.json'
import FrJson from '../../assets/data/i18n/fr.json'
import JaJson from '../../assets/data/i18n/ja.json'
import LtJson from '../../assets/data/i18n/lt.json'
import NlJson from '../../assets/data/i18n/nl.json'
import PlJson from '../../assets/data/i18n/pl.json'
import PtBrJson from '../../assets/data/i18n/pt-BR.json'
import TrJson from '../../assets/data/i18n/tr.json'
import UkJson from '../../assets/data/i18n/uk.json'
import FiJson from '../../assets/data/i18n/fi.json'
import ItJson from '../../assets/data/i18n/it.json'
import SrJson from '../../assets/data/i18n/sr.json'
import SvJson from '../../assets/data/i18n/sv.json'
import EtJson from '../../assets/data/i18n/et.json'
import IdJson from '../../assets/data/i18n/id.json'
import LvJson from '../../assets/data/i18n/lv.json'
import NbJson from '../../assets/data/i18n/nb.json'
import RoJson from '../../assets/data/i18n/ro.json'
import CsJson from '../../assets/data/i18n/cs.json'
import HuJson from '../../assets/data/i18n/hu.json'
import PtPtJson from '../../assets/data/i18n/pt-PT.json'
import BgJson from '../../assets/data/i18n/bg.json'
import ElJson from '../../assets/data/i18n/el.json'
import KoJson from '../../assets/data/i18n/ko.json'
import ZhHansJson from '../../assets/data/i18n/zh-Hans.json'
import ZhHantJson from '../../assets/data/i18n/zh-Hant.json'
import ThJson from '../../assets/data/i18n/th.json'
import HiJson from '../../assets/data/i18n/hi.json'

/**
 * The closest-rulings search, held to the questions in ruling-finder.fixture.json: 70 rules questions
 * written for this spec, each with the ruling on the site that settles it, 21 that no ruling settles,
 * and 3 that no ruling settles but that a ruling's words cover completely.
 *
 * Measured on the 70, the ruling is the first hit for 61, among the first three for 68 and among the
 * first ten for all 70. The page shows it for 67, and calls its hits close for 45 of the 70 and for
 * none of the 21. Those counts are the floors below: a change that lowers one fails here, and one
 * that raises one should raise the floor in the same commit.
 */

interface RulingRef { id: string, card?: string, heading?: string, contains?: string }

const birds = initialState.birdCards
const bonuses = initialState.bonusCards
const finder = buildRulingFinder(birds, bonuses)

const resolve = (ref: RulingRef): RulingEntry[] => finder.entries.filter(entry => entry.id === ref.id
    && (ref.card
        ? !entry.general && entry.cards.some(card => cardName(card) === ref.card)
        : entry.general && entry.name === ref.heading)
    && (!ref.contains || entry.text.includes(ref.contains)))

const wanted = (item: { rulings: RulingRef[] }): Set<number> =>
    new Set(item.rulings.flatMap(resolve).map(entry => entry.key))

const rankOf = (item: { question: string, rulings: RulingRef[] }): number => {
    const keys = wanted(item)
    return finder.rank(item.question).hits.findIndex(hit => keys.has(hit.entry.key)) + 1
}

const within = (limit: number): number =>
    Fixture.answered.filter(item => rankOf(item) > 0 && rankOf(item) <= limit).length

describe('the rulings a rules question finds', () => {

    it('holds every ruling the card dialogs show, once', () => {
        // 411 written about named cards and the 57 general ones of the rulings view.
        expect(finder.entries.filter(entry => !entry.general).length).toBe(411)
        expect(finder.entries.filter(entry => entry.general).length).toBe(57)
        expect(new Set(finder.entries.map(entry => entry.key)).size).toBe(468)
    })

    it('shows a ruling exactly as its cards hold it: the same text and the same source', () => {
        finder.entries.forEach(entry => entry.cards.forEach(card => {
            const onCard = [...card.rulings, ...((card as BirdCard).additionalRulings || [])]
            expect(onCard.some(ruling => ruling.id === entry.id && ruling.text === entry.text && ruling.source === entry.source))
                .withContext(`${entry.id} on ${cardName(card)}`).toBeTrue()
        }))
    })

    it('has a fixture that points at rulings the site holds', () => {
        expect(Fixture.answered.length).toBeGreaterThanOrEqual(40)
        expect(Fixture.unanswered.length).toBeGreaterThanOrEqual(15)
        Fixture.answered.forEach(item => item.rulings.forEach(ref =>
            expect(resolve(ref).length).withContext(JSON.stringify(ref)).toBeGreaterThan(0)))
    })

    describe('for a question a ruling settles', () => {

        it('puts that ruling first for at least 61 of the 70', () => {
            expect(within(1)).toBeGreaterThanOrEqual(61)
        })

        it('puts it among the first three for at least 68', () => {
            expect(within(3)).toBeGreaterThanOrEqual(68)
        })

        it('puts it among the first ten for all 70', () => {
            expect(within(CLOSE_LIMIT)).toBe(Fixture.answered.length)
        })

        it('shows it on the page for at least 67, and calls the hits close for at least 45', () => {
            const pages = Fixture.answered.map(item => ({ page: finder.search(item.question), keys: wanted(item) }))
            expect(pages.filter(({ page, keys }) => page.hits.some(hit => keys.has(hit.entry.key))).length).toBeGreaterThanOrEqual(67)
            expect(pages.filter(({ page }) => page.close).length).toBeGreaterThanOrEqual(45)
        })
    })

    describe('for a question no ruling settles', () => {
        const pages: [string, RulingSearchResult][] = Fixture.unanswered.map(item => [item.question, finder.search(item.question)])

        // How the page tells the two apart: `close` is false, so it says that no ruling is close to
        // the question and offers what it has as the nearest by wording only.
        it('never calls a ruling close', () => {
            pages.forEach(([question, page]) => expect(page.close).withContext(question).toBeFalse())
        })

        it('shows at most three, as the nearest by wording', () => {
            pages.forEach(([question, page]) =>
                expect(page.hits.length).withContext(question).toBeLessThanOrEqual(NEAREST_LIMIT))
        })

        it('shows nothing at all when the question shares no more than a common word', () => {
            expect(finder.search('Which sleeves fit the bird cards?').hits).toEqual([])
            expect(finder.search('').hits).toEqual([])
            expect(finder.search('what is it?').hits).toEqual([])
            expect(finder.search('xyzzy').hits).toEqual([])
        })

        // Known limit, pinned and not fixed: a word search cannot tell a ruling that uses every word
        // of the question from one that answers it. For these three the page says "close" and the
        // rulings of the named card follow; the line above the results is what says they are the
        // closest rulings and not an answer.
        it('still calls a ruling close when it holds every word of the question', () => {
            Fixture.limits.forEach(item => expect(finder.search(item.question).close).withContext(item.question).toBeTrue())
        })
    })

    describe('for a question that names a card', () => {

        it('finds the card by its name, whatever the case, hyphens, apostrophes, accents or plural', () => {
            const named = (question: string) => finder.namedIn(question).map(cardName)
            expect(named('does bewicks wren move the cube')).toEqual(['Bewick\'s Wren'])
            expect(named('Black billed magpie and the Black-Billed Magpies')).toEqual(['Black-Billed Magpie'])
            expect(named('can the kakapo decline')).toEqual(['Kākāpō'])
            expect(named('Barn Owls, then a barn swallow')).toEqual(['Barn Owl', 'Barn Swallow'])
            expect(named('a barn, an owl and a swallow')).toEqual([])
            expect(named('Anatomist and Cartographer')).toEqual(['Anatomist', 'Cartographer'])
            expect(named('is the autwitcher a bonus card')).toEqual(['[automa] Autwitcher'])
        })

        it('reads "bird feeder" as the bonus card only beside the word bonus', () => {
            expect(finder.namedIn('can I reroll the bird feeder')).toEqual([])
            expect(finder.namedIn('does it count for the Bird Feeder bonus card').map(cardName)).toEqual(['Bird Feeder'])
        })

        it('puts a ruling from that card\'s page first', () => {
            const naming = Fixture.answered.filter(item => finder.namedIn(item.question).length)
            expect(naming.length).toBeGreaterThanOrEqual(40)
            naming.forEach(item => {
                const ids = new Set(finder.namedIn(item.question).map(card => card.id))
                const first = finder.rank(item.question).hits[0].entry
                expect(first.cards.some(card => ids.has(card.id))).withContext(item.question).toBeTrue()
            })
        })

        // The fixture's questions are short and say little besides the card and the point, so word
        // matching alone already gets them right. A player's question is rarely that tidy: it tells
        // the whole turn, and the words of the telling match other cards' rulings better than the
        // named card's. These three do that to every card that has rulings of its own (284). Without
        // the named-card boost one of its rulings is first for 163, 153 and 65 of them.
        describe('and is mostly about something else', () => {
            const telling: [string, (name: string) => string, number, number][] = [
                ['a turn', name => `In our last game someone played ${name} and then gained food from the birdfeeder `
                    + 'and laid eggs on another bird in the same turn. Was that allowed?', 281, 281],
                ['scoring', name => `Quick question about ${name}: when the round ends, do the cards tucked under a bird `
                    + 'and the food cached on it score points?', 281, 283],
                ['activation', name => `My friend says the power of ${name} can be used twice when the action cube moves `
                    + 'along the row and passes it. Is he right?', 247, 273],
            ]
            const own = new Map<number, Set<number>>()
            finder.entries.filter(entry => !entry.general).forEach(entry => entry.cards.forEach(card =>
                own.set(card.id, (own.get(card.id) || new Set<number>()).add(entry.key))))
            const cards: (BirdCard | BonusCard)[] = [...birds, ...bonuses].filter(card => own.has(card.id))

            it('has 284 cards to ask about', () => {
                expect(cards.length).toBe(284)
            })

            telling.forEach(([what, question, first, three]) => {
                it(`puts a ruling of the named card first for at least ${first}, and among the first three for ${three}: ${what}`, () => {
                    const ranks = cards.map(card => {
                        const hits = finder.rank(question(cardName(card).replace(/\[[^\]]*\]\s*/g, ''))).hits
                        return hits.findIndex(hit => own.get(card.id).has(hit.entry.key))
                    })
                    expect(ranks.filter(rank => rank === 0).length).toBeGreaterThanOrEqual(first)
                    expect(ranks.filter(rank => rank >= 0 && rank < 3).length).toBeGreaterThanOrEqual(three)
                })
            })
        })

        // A general ruling does not hold the names of the cards it reaches, and is moved up for a
        // named card only when it already shares a word with the question. So for a card with no
        // ruling of its own the words find little of its page: asked about by name alone, a ruling
        // from its page was among the results for 8 of the 412 such cards, and 96 were told that no
        // ruling is close and to name the card. The page of the card is what the reader named it for,
        // so it comes with the results, as the card's dialog lists it, whenever they hold none of it.
        describe('and the words find nothing of its page', () => {
            const all: (BirdCard | BonusCard)[] = [...birds, ...bonuses]
            const own = (card: BirdCard | BonusCard) => card.rulings || []
            const general = (card: BirdCard | BonusCard) => (card as BirdCard).additionalRulings || []
            // What the card's dialog lists: the rulings written about it, then the related ones.
            const dialog = (card: BirdCard | BonusCard) =>
                Array.from(new Set([...own(card), ...general(card)].map(ruling => `${ruling.id} ${ruling.text}`)))
            const bare = (card: BirdCard | BonusCard) => cardName(card).replace(/\[[^\]]*\]\s*/g, '')
            const generalOnly = all.filter(card => !own(card).length && general(card).length)
            const none = all.filter(card => !own(card).length && !general(card).length)
            const asking: [string, (name: string) => string][] = [
                ['by its name alone', name => name],
                ['in a question about nothing else', name => `How does the ${name} work?`],
                ['in a question about something a ruling may hold', name => `Can the ${name} use its power twice?`],
            ]

            it('has 412 cards with only general rulings on their page, and 112 with none', () => {
                expect(generalOnly.length).toBe(412)
                expect(none.length).toBe(112)
            })

            asking.forEach(([how, question]) => {
                it(`shows a ruling from the page of every card that has only general ones, asked about ${how}`, () => {
                    let pages = 0
                    generalOnly.forEach(card => {
                        const page = finder.search(question(bare(card)))
                        const among = page.hits.some(hit => hit.entry.cards.some(other => other.id === card.id))
                        const cardPage = page.cardPages.find(shown => shown.card.id === card.id)
                        // One or the other, never both: the page is for when the results hold none of it.
                        expect(among).withContext(cardName(card)).toBe(!cardPage)
                        if (!cardPage) return
                        pages++
                        expect(cardPage.rulings.map(entry => `${entry.id} ${entry.text}`)).withContext(cardName(card)).toEqual(dialog(card))
                        expect(cardPage.rulings.every(entry => entry.cards.some(other => other.id === card.id)))
                            .withContext(cardName(card)).toBeTrue()
                    })
                    // Not a rare case: without the page, most of these questions showed none of it.
                    expect(pages).toBeGreaterThan(150)
                })

                it(`says that the page of a card without rulings has none, asked about ${how}`, () => {
                    none.forEach(card => expect(finder.search(question(bare(card))).cardPages.map(page => [page.card.id, page.rulings]))
                        .withContext(cardName(card)).toEqual([[card.id, []]]))
                })
            })

            it('leaves the results what they were: the page is added, nothing is moved or called close for it', () => {
                const page = finder.search('Acadian Flycatcher')
                expect(page.close).toBeFalse()
                expect(page.hits).toEqual(finder.rank('Acadian Flycatcher').hits.slice(0, page.hits.length))
                expect(page.cardPages.map(shown => cardName(shown.card))).toEqual(['Acadian Flycatcher'])
                expect(page.cardPages[0].rulings.map(entry => entry.name)).toEqual(['Rerolling dice', 'Resources'])
            })

            it('shows no page for a card whose ruling is among the results', () => {
                const cowbird = finder.search('Can the Bronzed Cowbird hold any eggs?')
                expect(cowbird.namedCards.map(cardName)).toEqual(['Bronzed Cowbird'])
                expect(cowbird.cardPages).toEqual([])
                // Nor for one with rulings of its own, asked about by name: they are the results.
                const withOwn = all.filter(card => own(card).length)
                expect(withOwn.length).toBe(284)
                withOwn.forEach(card => expect(finder.search(bare(card)).cardPages).withContext(cardName(card)).toEqual([]))
            })

            it('shows a page for each named card in the order they are named, three at most', () => {
                const names = ['Mallard', 'Acadian Flycatcher', 'Abbott\'s Booby', 'American Coot']
                names.forEach(name => expect(finder.search(name).cardPages.length).withContext(name).toBe(1))
                const page = finder.search(`${names[2]}, ${names[0]}, ${names[3]} and ${names[1]}`)

                expect(CARD_PAGE_LIMIT).toBe(3)
                expect(page.namedCards.map(cardName)).toEqual([names[2], names[0], names[3], names[1]])
                expect(page.cardPages.map(shown => cardName(shown.card))).toEqual([names[2], names[0], names[3]])
            })
        })

        // The same words in both questions, so the same word score; only the first names the card.
        it('adds the same to every ruling written about the named card, whatever its words', () => {
            const avocet = finder.namedIn('American Avocet')[0]
            const naming = 'Does the American Avocet trigger at the end of the round?'
            const notNaming = 'Does the Avocet, an American one, trigger at the end of the round?'
            const ownRulings = finder.entries.filter(entry => !entry.general && entry.cards.some(card => card.id === avocet.id))
            const score = (question: string, entry: RulingEntry) =>
                finder.rank(question).hits.find(hit => hit.entry.key === entry.key).score

            expect(finder.namedIn(notNaming)).toEqual([])
            expect(ownRulings.length).toBeGreaterThan(1)
            ownRulings.forEach(entry =>
                expect(score(naming, entry) - score(notNaming, entry)).withContext(entry.id).toBeCloseTo(NAMED_BOOST, 6))
        })

        it('moves a general ruling on that card\'s page up, and counts the card\'s name as held', () => {
            const avocet = finder.namedIn('American Avocet')[0]
            const onPage = (entry: RulingEntry) => entry.cards.some(card => card.id === avocet.id)
            // Most general rulings do not name the cards they reach, so the name adds no words to them.
            const unnamed = (entry: RulingEntry) => entry.general && !/american|avocet/i.test(entry.name + entry.text)
            const withName = finder.rank('Can the American Avocet lay an egg on another player\'s bird?').hits
            const without = finder.rank('Can it lay an egg on another player\'s bird?').hits
            const same = (hit: { entry: RulingEntry }) => without.find(other => other.entry.key === hit.entry.key)

            const general = withName.find(hit => unnamed(hit.entry) && onPage(hit.entry))
            expect(general.score - same(general).score).toBeCloseTo(NAMED_GENERAL_BOOST, 6)
            expect(general.coverage).toBeGreaterThanOrEqual(same(general).coverage)

            const elsewhere = withName.find(hit => unnamed(hit.entry) && !onPage(hit.entry))
            expect(elsewhere.score).toBeCloseTo(same(elsewhere).score, 6)
            expect(elsewhere.coverage).toBeLessThan(same(elsewhere).coverage)
        })

        // Two named cards can share a word of their names. A general ruling on both their pages holds
        // that word once. The shares below are of the question's weight, and "zzzz" is a word no
        // ruling holds, so held / missed = share / (1 - share) gives every weight in units of zzzz.
        it('counts a word that two named cards share once', () => {
            const raven = finder.namedIn('Common Raven')[0]
            const other = finder.namedIn('Chihuahuan Raven')[0]
            const ruling = finder.entries.find(entry => entry.general && entry.name === 'Rerolling dice'
                && entry.cards.some(card => card.id === raven.id) && entry.cards.some(card => card.id === other.id))
            const held = (question: string) => {
                const share = finder.rank(question).hits.find(hit => hit.entry.key === ruling.key).coverage
                return share / (1 - share)
            }

            expect(tokens(ruling.name + ' ' + ruling.text).filter(word => ['common', 'chihuahuan', 'raven'].includes(word))).toEqual([])
            expect(finder.namedIn('raven reroll zzzz')).toEqual([])
            const reroll = held('reroll zzzz')
            // Not named, "raven" is a word the ruling misses: reroll / (zzzz + raven).
            const ravenWord = reroll / held('raven reroll zzzz') - 1
            const both = held('Common Raven reroll zzzz') + held('Chihuahuan Raven reroll zzzz') - reroll - ravenWord

            expect(ravenWord).toBeGreaterThan(0.1)
            expect(held('Common Raven and Chihuahuan Raven reroll zzzz')).toBeCloseTo(both, 6)
        })
    })

    // The page names the number of rulings before anybody has asked anything, and most visits to it
    // from the list begin there. The index is most of the work and waits for a question.
    it('collects the rulings at once, and builds the index only for the first question', () => {
        const fresh = buildRulingFinder(birds, bonuses)

        expect(fresh.entries.length).toBe(468)
        expect(fresh.indexed).toBeFalse()
        expect(fresh.search('Can the Bronzed Cowbird hold any eggs?').close).toBeTrue()
        expect(fresh.indexed).toBeTrue()
    })

    // The page warms the index when it opens: built when the browser is idle, not on the spot, and
    // asked for once.
    it('builds the index in idle time when it is warmed, so that the first letter does not wait for it', () => {
        const fresh = buildRulingFinder(birds, bonuses)
        const idle = spyOn(window, 'requestIdleCallback').and.returnValue(0)

        fresh.warm()
        fresh.warm()
        expect(idle).toHaveBeenCalledTimes(1)
        expect(fresh.indexed).toBeFalse()

        // The browser is idle.
        idle.calls.mostRecent().args[0](undefined)
        expect(fresh.indexed).toBeTrue()
        fresh.warm()
        expect(idle).toHaveBeenCalledTimes(1)
    })

    it('does not ask for idle time once a question has built the index', () => {
        const fresh = buildRulingFinder(birds, bonuses)
        const idle = spyOn(window, 'requestIdleCallback').and.returnValue(0)

        fresh.search('Can the Bronzed Cowbird hold any eggs?')
        fresh.warm()
        expect(idle).not.toHaveBeenCalled()
    })

    describe('what it shows', () => {

        const far = (hit: RulingHit) => Math.max(hit.coverage, hit.ruleCoverage) < NEAREST_FLOOR

        it('lists the first three and any further close ruling among the first ten', () => {
            const question = 'Does Canvasback count for Anatomist?'
            const page = finder.search(question)
            const ranked = finder.rank(question).hits

            expect(page.close).toBeTrue()
            expect(ranked.slice(0, NEAREST_LIMIT).some(far)).toBeFalse()
            expect(page.hits.slice(0, NEAREST_LIMIT)).toEqual(ranked.slice(0, NEAREST_LIMIT))
            // Past the third, only close rulings, and every close one of the first ten, in their order.
            const further = page.hits.slice(NEAREST_LIMIT)
            expect(further.length).toBeGreaterThan(0)
            expect(further.every(hit => hit.close)).toBeTrue()
            expect(further).toEqual(ranked.slice(NEAREST_LIMIT, CLOSE_LIMIT).filter(hit => hit.close))
            expect(ranked.slice(NEAREST_LIMIT, CLOSE_LIMIT).some(hit => !hit.close)).toBeTrue()
        })

        // One ruling settles this, and the next two share a word or two with it ("tailed"). Under
        // "the closest rulings" they would read as if they had something to say about the eagle.
        it('leaves a ruling that shares next to nothing off a close page, even among its first three', () => {
            const question = 'Is over 65cm on the Wedge-tailed Eagle a misprint?'
            const page = finder.search(question)
            const ranked = finder.rank(question).hits

            expect(ranked.slice(1, NEAREST_LIMIT).every(far)).toBeTrue()
            expect(page.close).toBeTrue()
            expect(page.hits).toEqual(ranked.slice(0, 1))
            expect(cardName(page.hits[0].entry.cards[0])).toBe('Wedge-Tailed Eagle')
        })

        it('never shows such a ruling for any question of the fixture', () => {
            [...Fixture.answered, ...Fixture.unanswered, ...Fixture.limits].forEach(item =>
                expect(finder.search(item.question).hits.some(far)).withContext(item.question).toBeFalse())
        })

        it('finds the cards of a ruling filed under several, and none for a general ruling that reaches none', () => {
            const shared = finder.search('Can the American Avocet lay its egg on another player\'s bird?').hits[0].entry
            expect(shared.cards.map(cardName))
                .toEqual(['American Avocet', 'Barrow\'s Goldeneye', 'Bronzed Cowbird', 'Brown-Headed Cowbird'])
            const goal = finder.search('How is the goal with sets of eggs in all three habitats scored?').hits[0].entry
            expect(goal.name).toBe('Sets of [egg][egg][egg] in [forest][grassland][wetland]')
            expect(goal.cards).toEqual([])
        })

        it('reads icon markers and card links as words, and markup as nothing', () => {
            expect(tokens('the [egg] of <strong applink="/card/53">Brown Pelican</strong>'.replace(/<[^>]*>/g, ' ')))
                .toEqual(['egg', 'brown', 'pelican'])
            // No ruling is found by its markup.
            expect(finder.search('strong applink').hits).toEqual([])
        })
    })

    describe('in another language', () => {
        const translate = (payload: any, language: string) => {
            const state = appReducer(initialState,
                appActions.setLanguage({ payload, language, expansion: initialState.expansion } as any))
            const cards: (BirdCard | BonusCard)[] = [...state.birdCards, ...state.bonusCards]
            return {
                birds: state.birdCards, bonuses: state.bonusCards, finder: rulingFinder(state.birdCards, state.bonusCards),
                card: (id: number) => cards.find(card => card.id === id),
            }
        }
        const english = new Map([...birds, ...bonuses].map((card): [number, string] => [card.id, cardName(card)]))
        const id = (name: string) => finder.namedIn(name)[0].id
        const german = translate(DeJson, 'de')
        const germanFinder = german.finder
        // A page as a reader sees it: the rulings in order, and whether they are called close. Not by
        // `key`, which is a place in a corpus that every language sorts by its own card names.
        const shown = (page: RulingSearchResult) => ({
            close: page.close,
            rulings: page.hits.map(hit => `${hit.entry.id} ${hit.entry.text}`),
            cardPages: page.cardPages.map(cardPage => [cardPage.card.id, ...cardPage.rulings.map(entry => `${entry.id} ${entry.text}`)]),
        })

        it('still finds a ruling by the card\'s English name, and shows the card under its translated one', () => {
            const page = germanFinder.search('Can the Bronzed Cowbird hold any eggs?')
            expect(page.close).toBeTrue()
            expect(page.hits[0].entry.id).toBe('20190718')
            expect(page.hits[0].entry.cards.map(cardName)).toEqual(['Rotaugen-Kuhstärling'])
        })

        it('reads a card named in the language in use as its English name', () => {
            expect(cardName(german.card(id('Common Raven')))).toBe('Kolkrabe')
            expect(germanFinder.namedIn('Kolkrabe').map(card => card.id)).toEqual([id('Common Raven')])
            // The name alone, the name in a question, and with the plural and the case of a sentence.
            const pairs = [
                ['Kolkrabe', 'Common Raven'],
                ['Can the Kolkrabe use its power twice?', 'Can the Common Raven use its power twice?'],
                ['do two kolkrabes each cache food', 'do two common ravens each cache food'],
                ['Does the Rotaugen-Kuhstärling hold eggs?', 'Does the Bronzed Cowbird hold eggs?'],
            ]
            pairs.forEach(([local, inEnglish]) =>
                expect(shown(germanFinder.search(local))).withContext(local).toEqual(shown(germanFinder.search(inEnglish))))
            // The name alone shows the card's own rulings first, and calls them close.
            const page = germanFinder.search('Kolkrabe')
            const own = page.hits.filter(hit => !hit.entry.general && hit.entry.cards.some(card => card.id === id('Common Raven')))
            expect(page.close).toBeTrue()
            expect(own.length).toBe(2)
            expect(page.hits.slice(0, 2)).toEqual(own)
        })

        // A translated name that is a word the rulings use is that word, not the card: "Star" is the
        // Common Starling in German and "Keep" the Brambling in Dutch.
        it('does not take a word of the rules for a card', () => {
            const dutch = translate(NlJson, 'nl')
            expect(cardName(german.card(id('Common Starling')))).toBe('Star')
            expect(cardName(dutch.card(id('Brambling')))).toBe('Keep')

            expect(germanFinder.namedIn('Is a star nest wild?')).toEqual([])
            expect(shown(germanFinder.search('Is a star nest wild?'))).toEqual(shown(finder.search('Is a star nest wild?')))
            expect(dutch.finder.namedIn('Do I keep tucked cards at the end?')).toEqual([])
            // Unless it is a word of the card's own English name.
            expect(cardName(german.card(id('Eastern Rosella')))).toBe('Rosella')
            expect(germanFinder.namedIn('Rosella').map(card => card.id)).toEqual([id('Eastern Rosella')])
        })

        it('knows a name in another script, and takes none of its letters for an English word', () => {
            const ukrainian = translate(UkJson, 'uk')
            const japanese = translate(JaJson, 'ja')
            const avocet = id('American Avocet')

            // One letter of this name is Latin: it used to be the whole name, and every "a" the card.
            expect(cardName(ukrainian.card(avocet))).toMatch(/\ba/)
            expect(ukrainian.finder.namedIn('Can a bird lay an egg as a power?')).toEqual([])
            expect(ukrainian.finder.namedIn(`${cardName(ukrainian.card(avocet))} eggs`).map(card => card.id)).toEqual([avocet])
            expect(shown(ukrainian.finder.search(cardName(ukrainian.card(avocet))))).toEqual(shown(finder.search('American Avocet')))

            const myna = id('Common Myna')
            expect(cardName(japanese.card(myna))).not.toMatch(/[a-z]/i)
            expect(japanese.finder.namedIn(cardName(japanese.card(myna))).map(card => card.id)).toEqual([myna])
            expect(shown(japanese.finder.search(`Can the ${cardName(japanese.card(myna))} copy a brown power?`)))
                .toEqual(shown(finder.search('Can the Common Myna copy a brown power?')))
        })

        // Every language file the site ships. The first number is the cards with rulings of their
        // own whose page is the same asked by their translated name as by their English one, of 284:
        // the rest are a name two cards share in that file, a name left to the rules ("Star"), and
        // the Bird Feeder bonus card, which in English is the card only beside the word "bonus".
        const languages: [string, any, number][] = [
            ['de', DeJson, 282], ['da', DaJson, 283], ['es', EsJson, 283], ['fr', FrJson, 283], ['ja', JaJson, 284], ['lt', LtJson, 282],
            ['nl', NlJson, 283], ['pl', PlJson, 283], ['pt-BR', PtBrJson, 283], ['tr', TrJson, 283], ['uk', UkJson, 284],
            ['fi', FiJson, 284],
            ['it', ItJson, 284],
            ['sr', SrJson, 284],
            ['sv', SvJson, 284],
            ['et', EtJson, 284],
            ['id', IdJson, 284],
            ['lv', LvJson, 284],
            ['nb', NbJson, 284],
            ['ro', RoJson, 284],
            ['cs', CsJson, 284],
            ['hu', HuJson, 284],
            ['pt-PT', PtPtJson, 284],
            ['bg', BgJson, 284],
            ['el', ElJson, 284],
            ['ko', KoJson, 284],
            ['zh-Hans', ZhHansJson, 284],
            ['zh-Hant', ZhHantJson, 284],
            ['th', ThJson, 284],
            ['hi', HiJson, 284],
        ]
        languages.forEach(([language, payload, sameByName]) => describe(`(${language})`, () => {
            const site = translate(payload, language)

            it('shows the same page as in English for every question of the fixture', () => {
                [...Fixture.answered, ...Fixture.unanswered, ...Fixture.limits].forEach(item =>
                    expect(shown(site.finder.search(item.question))).withContext(item.question)
                        .toEqual(shown(finder.search(item.question))))
            })

            // The page of a named card is listed by the card's own lists, which no language reorders.
            it('lists the page of a card without rulings of its own as in English, named in English or in this language', () => {
                const cards: (BirdCard | BonusCard)[] = [...birds, ...bonuses]
                const generalOnly = cards.filter(card =>
                    !(card.rulings || []).length && ((card as BirdCard).additionalRulings || []).length)
                const listed = (page: RulingSearchResult, card: number) => {
                    const among = page.hits.some(hit => hit.entry.cards.some(other => other.id === card))
                    const cardPage = page.cardPages.find(candidate => candidate.card.id === card)
                    if (among) return 'among the results'
                    return cardPage ? cardPage.rulings.map(entry => `${entry.id} ${entry.text}`).join('\n') : 'not shown'
                }
                const bare = (name: string) => name.replace(/\[[^\]]*\]\s*/g, '')
                let byTranslatedName = 0

                expect(generalOnly.length).toBe(412)
                generalOnly.forEach(card => {
                    const inEnglish = listed(finder.search(bare(cardName(card))), card.id)
                    expect(inEnglish).withContext(cardName(card)).not.toBe('not shown')
                    expect(listed(site.finder.search(bare(cardName(card))), card.id)).withContext(cardName(card)).toBe(inEnglish)
                    if (listed(site.finder.search(bare(cardName(site.card(card.id)))), card.id) !== 'not shown') byTranslatedName++
                })
                // By its translated name too, but for a name two cards share or one left to the rules.
                expect(byTranslatedName).toBeGreaterThanOrEqual(400)
            })

            it(`shows the same page for a card by its translated name as by its English one, for at least ${sameByName} of 284`, () => {
                const withOwnRulings = new Set(site.finder.entries.filter(entry => !entry.general)
                    .flatMap(entry => entry.cards.map(card => card.id)))
                const ask = (name: string) => site.finder.search(`Can the ${name.replace(/\[[^\]]*\]\s*/g, '')} use its power twice?`)
                const same = Array.from(withOwnRulings).filter(card =>
                    JSON.stringify(shown(ask(cardName(site.card(card))))) === JSON.stringify(shown(ask(english.get(card)))))

                expect(withOwnRulings.size).toBe(284)
                expect(same.length).toBeGreaterThanOrEqual(sameByName)
            })
        }))

        it('is built once per set of cards', () => {
            expect(rulingFinder(german.birds, german.bonuses)).toBe(germanFinder)
            expect(rulingFinder(birds, bonuses)).toBe(rulingFinder(birds, bonuses))
            expect(rulingFinder(birds, bonuses)).not.toBe(germanFinder)
        })
    })
})
