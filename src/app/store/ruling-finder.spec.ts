import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { BirdCard, BonusCard } from './app.interfaces'
import {
    buildRulingFinder, cardName, rulingFinder, tokens, CLOSE_LIMIT, NEAREST_LIMIT, RulingEntry, RulingSearchResult
} from './ruling-finder'
import Fixture from './ruling-finder.fixture.json'
import DeJson from '../../assets/data/i18n/de.json'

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

        it('moves a general ruling on that card\'s page up, and counts the card\'s name as held', () => {
            // "Action" is a general ruling on American Avocet's page; its text does not name the card.
            const withName = finder.rank('Can the American Avocet lay an egg on another player\'s bird?').hits
                .find(hit => hit.entry.general && hit.entry.name === 'Action')
            const without = finder.rank('Can it lay an egg on another player\'s bird?').hits
                .find(hit => hit.entry.general && hit.entry.name === 'Action')
            expect(withName.score).toBeGreaterThan(without.score)
            expect(withName.coverage).toBe(1)
        })
    })

    describe('what it shows', () => {

        it('lists the first three and any further close ruling among the first ten', () => {
            const page = finder.search('Does Canvasback count for Anatomist?')
            const ranked = finder.rank('Does Canvasback count for Anatomist?').hits.slice(0, CLOSE_LIMIT)
            expect(page.close).toBeTrue()
            expect(page.hits).toEqual(ranked.filter((hit, index) => index < NEAREST_LIMIT || hit.close))
            expect(page.hits.length).toBeLessThanOrEqual(CLOSE_LIMIT)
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
        const german = appReducer(initialState, appActions.setLanguage({
            payload: DeJson, language: 'de', expansion: initialState.expansion,
        } as any))
        const germanFinder = rulingFinder(german.birdCards, german.bonusCards)
        const germanCards: (BirdCard | BonusCard)[] = [...german.birdCards, ...german.bonusCards]
        const name = (id: number) => cardName(germanCards.find(card => card.id === id))

        it('still finds a ruling by the card\'s English name, and shows the card under its translated one', () => {
            const page = germanFinder.search('Can the Bronzed Cowbird hold any eggs?')
            expect(page.close).toBeTrue()
            expect(page.hits[0].entry.id).toBe('20190718')
            expect(page.hits[0].entry.cards.map(cardName)).toEqual([name(page.hits[0].entry.cards[0].id)])
            expect(cardName(page.hits[0].entry.cards[0])).not.toBe('Bronzed Cowbird')
        })

        it('knows the card by its translated name too', () => {
            const cowbird = german.birdCards.find(card => card.id === finder.namedIn('Bronzed Cowbird')[0].id)
            expect(germanFinder.namedIn(`${cardName(cowbird)} eggs`).map(card => card.id)).toEqual([cowbird.id])
        })

        it('ranks an English question the same as in English', () => {
            Fixture.answered.slice(0, 20).forEach(item => expect(
                germanFinder.rank(item.question).hits.slice(0, 3).map(hit => hit.entry.id)
            ).withContext(item.question).toEqual(finder.rank(item.question).hits.slice(0, 3).map(hit => hit.entry.id)))
        })

        it('is built once per set of cards', () => {
            expect(rulingFinder(german.birdCards, german.bonusCards)).toBe(germanFinder)
            expect(rulingFinder(birds, bonuses)).toBe(rulingFinder(birds, bonuses))
            expect(rulingFinder(birds, bonuses)).not.toBe(germanFinder)
        })
    })
})
