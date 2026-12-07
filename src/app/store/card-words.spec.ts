import { BirdCardComponent } from '../bird-card/bird-card.component'
import { BirdCard } from './app.interfaces'
import { birdCards } from './card-data'
import {
    POWER_TITLES, continentsOf, foodCostIcons, habitatIcons, nestIcon, powerIcons, wingspanText
} from './card-words'

const birds = (birdCards as unknown as BirdCard[]).filter(card => card.CardType === 'Bird')
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// What the tiles and the power of a card's page say. The card component draws the same facts in the
// card's own layout, so where it has a method for one, the two are held together over every bird.
describe('card-words', () => {
    it('names the habitats in the order of the player mat', () => {
        expect(habitatIcons(byName('Acorn Woodpecker'))).toBe('[forest]')
        expect(habitatIcons(byName('Turkey Vulture'))).toBe('[forest][grassland][wetland]')
        expect(birds.filter(card => !habitatIcons(card))).toEqual([])
    })

    it('writes the food cost as the card prints it', () => {
        expect(foodCostIcons(byName('Acorn Woodpecker'))).toBe('[seed]+[seed]+[seed]')
        expect(foodCostIcons(byName('Turkey Vulture'))).toBe('[no-food]')
        expect(foodCostIcons(byName('American Crow'))).toBe('[wild]')
        // A choice of foods, and a cost that may be paid another way.
        expect(foodCostIcons(byName('American Robin'))).toContain('/')
        expect(birds.filter(card => card['* (food cost)']).every(card => foodCostIcons(card).startsWith('*'))).toBe(true)
    })

    it('writes every bird\'s food cost exactly as its card does', () => {
        const onCard = (card: BirdCard) => BirdCardComponent.prototype.buildFoodCostString.call({ card })
        expect(birds.filter(card => foodCostIcons(card) !== onCard(card)).map(card => card['Common name'])).toEqual([])
    })

    it('draws a star for any nest, and the filter panel\'s symbol for a bird that builds none', () => {
        expect(nestIcon(byName('Acorn Woodpecker'))).toBe('[cavity]')
        expect(nestIcon(birds.find(card => card['Nest type'] === 'wild'))).toBe('[star]')
        expect(nestIcon(birds.find(card => card['Nest type'] === 'none'))).toBe('[none]')
        expect([...new Set(birds.map(nestIcon))].sort())
            .toEqual(['[bowl]', '[cavity]', '[ground]', '[none]', '[platform]', '[star]'])
    })

    it('gives the wingspan in centimetres, and the card\'s star for a bird that does not fly', () => {
        expect(wingspanText(byName('Acorn Woodpecker'))).toBe('46 cm')
        expect(wingspanText(byName('Emu'))).toBe('*')
    })

    it('lists the continents the card\'s map colours in', () => {
        expect(continentsOf(byName('Acorn Woodpecker'))).toEqual([
            { name: 'North America', icon: 'map_na' },
            { name: 'Central America', icon: 'map_amn' },
        ])
        // Every bird is on at least one, and the eight names are the eight the card component draws.
        expect(birds.filter(card => continentsOf(card).length === 0)).toEqual([])
        expect(Math.max(...birds.map(card => continentsOf(card).length))).toBeLessThanOrEqual(8)
    })

    it('has the opening words of every power colour, the ones the card prints', () => {
        const colors: string[] = [...new Set(birds.map(card => card.Color).filter(Boolean))].sort()
        expect(colors).toEqual(Object.keys(POWER_TITLES).sort())
        const translate = { transform: (text: string) => text, inEnglish: () => false }
        for (const color of colors) {
            const onCard = BirdCardComponent.prototype.getPowerTitle.call({ card: { Color: color }, translate })
            expect(onCard).toBe(`<span class="intro">${POWER_TITLES[color]}: </span>`)
        }
    })

    it('names the symbols beside a power', () => {
        expect(powerIcons(byName('Acorn Woodpecker'))).toBe('')
        expect(powerIcons(birds.find(card => card.Predator))).toContain('[predator]')
        expect(powerIcons(birds.find(card => card.Flocking))).toContain('[flocking]')
        expect(powerIcons(birds.find(card => card['Bonus card']))).toContain('[bonus_cards]')
        // In the card's order, for a bird that has more than one.
        const onCard = (card: BirdCard) => BirdCardComponent.prototype.getPowerIcon.call({ card }).replace(/<\/?span>/g, '')
        expect(birds.filter(card => powerIcons(card) !== onCard(card)).map(card => card['Common name'])).toEqual([])
    })
})
