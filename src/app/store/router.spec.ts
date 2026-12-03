import { isRulingsUrl, selectRulingQuestion } from './router'

// The rules question page is an address: `/rulings`, with the question in `q`.
describe('the rules question in the address', () => {

    it('knows the rules question page by its path', () => {
        expect(isRulingsUrl('/rulings')).toBeTrue()
        expect(isRulingsUrl('/rulings?q=pink%20power')).toBeTrue()
        expect(isRulingsUrl('/rulings#top')).toBeTrue()
        expect(isRulingsUrl('/')).toBeFalse()
        expect(isRulingsUrl('/card/182')).toBeFalse()
        expect(isRulingsUrl('/rulingsbook')).toBeFalse()
        expect(isRulingsUrl(undefined)).toBeFalse()
    })

    it('reads the question, an empty one when there is none yet, and null on any other page', () => {
        expect(selectRulingQuestion.projector('/rulings?q=pink%20power', 'pink power')).toBe('pink power')
        expect(selectRulingQuestion.projector('/rulings', undefined)).toBe('')
        expect(selectRulingQuestion.projector('/rulings?q=a&q=b', ['a', 'b'])).toBe('a')
        expect(selectRulingQuestion.projector('/', undefined)).toBeNull()
        expect(selectRulingQuestion.projector('/card/182?q=pink', 'pink')).toBeNull()
        expect(selectRulingQuestion.projector(undefined, undefined)).toBeNull()
    })
})
