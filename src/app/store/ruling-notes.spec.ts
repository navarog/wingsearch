import { birdCards, generalRulings } from './card-data'
import BonusCardsJson from '../../assets/data/bonus.json'
import { initialState } from './app.reducer'
import { BirdCard, BonusCard, Ruling } from './app.interfaces'
import { buildRulingCards } from './rulings'
import { buildRulingEntries } from './ruling-finder'

// What the note beside a ruling says of its text rests on one field of the card data, `modelDrafted`
// (scripts/rulings/drafted.py says which rows have it, and test/ruling-notes.test.mjs holds the
// data to that). The list's panels and the rules question page show a ruling once for all the
// cards it is on, so they have to carry the field over, and the rows they fold into one have to
// agree on it.
describe('what the note beside a ruling is told', () => {
    const birds = initialState.birdCards as BirdCard[]
    const bonuses = initialState.bonusCards as BonusCard[]
    const key = (ruling: Ruling) => `${ruling.id}\u0000${ruling.text}`
    const drafted = (ruling: Ruling) => ruling.modelDrafted === true

    // Every ruling as a card's own page shows it: a card's own, and the general ones it shares.
    const onCards: Ruling[] = [
        ...birds.flatMap(card => [...(card.rulings ?? []), ...(card.additionalRulings ?? [])]),
        ...bonuses.flatMap(card => card.rulings ?? []),
    ]
    const flags = new Map<string, Set<boolean>>()
    for (const ruling of [...onCards, ...generalRulings]) {
        flags.set(key(ruling), (flags.get(key(ruling)) ?? new Set()).add(drafted(ruling)))
    }

    it('is a plain yes or no, or nothing, on every ruling of the card data', () => {
        const others = [...birdCards.flatMap(card => card.rulings ?? []), ...BonusCardsJson.flatMap(card => card.rulings ?? []),
            ...generalRulings]
            .map(ruling => (ruling as Ruling).modelDrafted)
            .filter(value => value !== true && value !== false && value !== undefined)

        expect(others).toEqual([])
    })

    it('holds for some rulings and not for others, among a card\'s own and among the general ones', () => {
        const named = [...birds.flatMap(card => card.rulings ?? []), ...bonuses.flatMap(card => card.rulings ?? [])]

        expect(named.some(drafted)).toBe(true)
        expect(named.some(ruling => !drafted(ruling))).toBe(true)
        expect(generalRulings.some(drafted)).toBe(true)
        expect(generalRulings.some(ruling => !drafted(ruling))).toBe(true)
    })

    it('is the same wherever one text of one ruling is shown', () => {
        const mixed = Array.from(flags).filter(([, values]) => values.size > 1).map(([text]) => text)

        expect(flags.size).toBeGreaterThan(400)
        expect(mixed).toEqual([])
    })

    it('reaches every panel of the list', () => {
        const panels = buildRulingCards(birds, bonuses)

        expect(panels.length).toBeGreaterThan(50)
        expect(panels.filter(panel => !flags.has(key(panel))).map(panel => panel.id)).toEqual([])
        expect(panels.filter(panel => drafted(panel) !== flags.get(key(panel)).has(true)).map(panel => panel.id)).toEqual([])
        expect(panels.some(drafted)).toBe(true)
        expect(panels.some(panel => !drafted(panel))).toBe(true)
    })

    it('reaches every ruling of the rules question page', () => {
        const entries = buildRulingEntries(birds, bonuses)

        expect(entries.length).toBeGreaterThan(400)
        expect(entries.filter(entry => !flags.has(key(entry))).map(entry => entry.id)).toEqual([])
        expect(entries.filter(entry => drafted(entry) !== flags.get(key(entry)).has(true)).map(entry => entry.id)).toEqual([])
        expect(entries.filter(entry => !entry.general).some(drafted)).toBe(true)
        expect(entries.filter(entry => !entry.general).some(entry => !drafted(entry))).toBe(true)
    })
})
