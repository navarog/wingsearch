import { isRulingsUrl } from './router'

// The rules question page is an address the router knows by its path. The question is not the
// router's to know: ViewAddressService keeps it (view-address.service.spec.ts).
describe('the rules question page in the address', () => {

    it('is known by its path, whatever follows it', () => {
        expect(isRulingsUrl('/rulings')).toBeTrue()
        expect(isRulingsUrl('/rulings?utm_source=newsletter')).toBeTrue()
        expect(isRulingsUrl('/rulings#top')).toBeTrue()
        expect(isRulingsUrl('/')).toBeFalse()
        expect(isRulingsUrl('/card/182')).toBeFalse()
        expect(isRulingsUrl('/rulingsbook')).toBeFalse()
        expect(isRulingsUrl(undefined)).toBeFalse()
        expect(isRulingsUrl(null)).toBeFalse()
    })
})
