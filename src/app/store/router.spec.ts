import { isRulingsUrl } from './router'
import { tryRulesPage } from './rules-page'

// The rules question page is an address the router knows by its path. The question is not the
// router's to know: ViewAddressService keeps it (view-address.service.spec.ts).
describe('the rules question page in the address', () => {
    afterEach(() => tryRulesPage())

    it('is known by its path, whatever follows it', () => {
        tryRulesPage(true)
        expect(isRulingsUrl('/rulings')).toBeTrue()
        expect(isRulingsUrl('/rulings?utm_source=newsletter')).toBeTrue()
        expect(isRulingsUrl('/rulings#top')).toBeTrue()
        expect(isRulingsUrl('/')).toBeFalse()
        expect(isRulingsUrl('/card/182')).toBeFalse()
        expect(isRulingsUrl('/rulingsbook')).toBeFalse()
        expect(isRulingsUrl(undefined)).toBeFalse()
        expect(isRulingsUrl(null)).toBeFalse()
    })

    // The site can be without the page (rules-page.ts). Then no address is the page's.
    it('is no address at all while the site has no such page', () => {
        tryRulesPage(false)
        for (const url of ['/rulings', '/rulings?utm_source=newsletter', '/rulings#top', '/', '/card/182', undefined, null])
            expect(isRulingsUrl(url)).withContext(String(url)).toBeFalse()
    })
})
