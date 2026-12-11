import type { PageKind } from '../count.service'
import { allByName, firstVisit, found, hasLine, heldBack, ofBrowser, partly, shownByItself, visitorOf, yours } from './language-choice'
import { LANGUAGES, Language } from './languages'

// Which language a visitor is shown, and what the picker lists. The list here is made up: the site's
// own list has no language that has shipped but English, so none of these rules shows on it.
describe('the language a visitor is shown', () => {
    const language = (code: string, name: string, english: string, more: Partial<Language> = {}): Language =>
        ({ code, name, english, dir: 'ltr', state: 'shipped', ...more })

    const LIST: Language[] = [
        language('en', 'English', 'English'),
        // A printed edition stands behind it.
        language('de', 'Deutsch', 'German', { edition: 'Feuerland' }),
        // A speaker read a sample.
        language('fi', 'suomi', 'Finnish', { read: 'A reader, 7 Dec 2026' }),
        // Shipped with neither: a machine's translation.
        language('ar', 'العربية', 'Arabic', { dir: 'rtl', offer: 'هذا الموقع متاح أيضًا بالعربية، كترجمة آلية.' }),
        // Only partly there, though a printed edition exists.
        language('pl', 'Polski', 'Polish', { state: 'listed', edition: 'Rebel' }),
        language('pt', 'Português', 'Portuguese', { state: 'listed' }),
        language('zh-Hans', '简体中文', 'Simplified Chinese'),
        language('zh-Hant', '繁體中文', 'Traditional Chinese'),
        language('nb', 'norsk bokmål', 'Norwegian Bokmål'),
        language('uk', 'українська', 'Ukrainian', { edition: 'Igromag/Tower Rex' }),
    ]

    const visitor = (browser: string[], stored: string | null = null, answered = !!stored) =>
        visitorOf({ list: LIST, browser, answered, stored })

    describe('what a browser asks for', () => {
        it('is matched by the whole tag, then by its first part, in the browser\'s order', () => {
            expect(ofBrowser(['de-AT', 'fr', 'en-GB', 'de'], LIST)).toEqual(['de', 'en'])
            expect(ofBrowser(['pt-BR', 'fi-FI'], LIST)).toEqual(['pt', 'fi'])
        })

        it('finds Chinese by its script, or by its region where the tag names none', () => {
            expect(ofBrowser(['zh-Hant-HK'], LIST)).toEqual(['zh-Hant'])
            expect(ofBrowser(['zh-TW'], LIST)).toEqual(['zh-Hant'])
            expect(ofBrowser(['zh-CN'], LIST)).toEqual(['zh-Hans'])
            expect(ofBrowser(['zh'], LIST)).toEqual(['zh-Hans'])
            expect(ofBrowser(['zh-hans'], LIST)).toEqual(['zh-Hans'])
        })

        it('takes Norwegian Bokmal and "no" for one language', () => {
            expect(ofBrowser(['no'], LIST)).toEqual(['nb'])
            expect(ofBrowser(['nb-NO'], LIST)).toEqual(['nb'])
        })

        it('is nothing for a browser that says nothing, or names no language of the site', () => {
            expect(ofBrowser(undefined, LIST)).toEqual([])
            expect(ofBrowser([], LIST)).toEqual([])
            expect(ofBrowser(['xx', '', null as unknown as string], LIST)).toEqual([])
        })
    })

    describe('without a choice', () => {
        it('a language with a printed edition is shown by itself', () => {
            expect(visitor(['de-DE', 'en'])).toEqual({ chosen: null, followed: 'de', offered: null, own: 'de' })
        })

        it('a language a speaker has read is shown by itself', () => {
            expect(visitor(['fi']).own).toBe('fi')
        })

        it('a language that has shipped with neither is offered, and the page stays English', () => {
            const arabic = visitor(['ar-EG', 'en'])

            expect(arabic.own).toBe('en')
            expect(arabic.followed).toBeNull()
            expect(arabic.offered.code).toBe('ar')
        })

        it('a language that is only listed is neither shown nor offered, whatever edition it has', () => {
            expect(visitor(['pl'])).toEqual({ chosen: null, followed: null, offered: null, own: 'en' })
            expect(visitor(['pt-BR'])).toEqual({ chosen: null, followed: null, offered: null, own: 'en' })
        })

        it('goes by the first of the browser\'s languages that the site has whole', () => {
            // Polish is only listed, so the next one counts.
            expect(visitor(['pl', 'de']).own).toBe('de')
            // English first: nothing is shown by itself and nothing is offered.
            expect(visitor(['en-US', 'de'])).toEqual({ chosen: null, followed: null, offered: null, own: 'en' })
            expect(visitor(['xx']).own).toBe('en')
        })
    })

    describe('a choice', () => {
        it('wins over the browser, English like any other language', () => {
            expect(visitor(['de'], 'en')).toEqual({ chosen: 'en', followed: 'de', offered: null, own: 'en' })
            expect(visitor(['de'], 'uk').own).toBe('uk')
        })

        it('is a listed language too: it was picked', () => {
            expect(visitor(['en'], 'pl').own).toBe('pl')
        })

        it('is not read before the cookie question has an answer', () => {
            expect(visitor(['de'], 'en', false)).toEqual({ chosen: null, followed: 'de', offered: null, own: 'de' })
        })

        it('of a language the site does not have is no choice', () => {
            expect(visitor(['de'], 'xx', true).chosen).toBeNull()
        })
    })

    describe('the line of a first visit', () => {
        const line = (browser: string[], shown: string, said = false, stored: string | null = null) =>
            firstVisit({ list: LIST, visitor: visitor(browser, stored), language: shown, said })

        it('says that the page is shown in the browser\'s language', () => {
            expect(line(['de'], 'de')).toEqual({ kind: 'shown', language: LIST[1] })
        })

        it('offers the browser\'s language while the page is English', () => {
            expect(line(['ar'], 'en')).toEqual({ kind: 'offered', language: LIST[3] })
        })

        it('is not there for a browser set to English, or to a language that is only listed', () => {
            expect(line(['en'], 'en')).toBeNull()
            expect(line(['pl'], 'en')).toBeNull()
        })

        it('goes once the visitor has said what they want', () => {
            expect(line(['de'], 'de', true)).toBeNull()
            expect(line(['ar'], 'en', true)).toBeNull()
            expect(line(['de'], 'en', false, 'en')).toBeNull()
        })

        it('is not there on a page that is in another language than the one it would be about', () => {
            // A link with a search text is English: nothing was shown by itself.
            expect(line(['de'], 'en')).toBeNull()
            // A link in another language than the offered one.
            expect(line(['ar'], 'de')).toBeNull()
        })
    })

    // The line and the picker stand in the list's form, so a page view that opens anywhere else has
    // no way out of a language the site would show by itself.
    describe('a page view that opens off the list', () => {
        const PAGES: PageKind[] = ['list', 'card', 'rulings', 'birdle']
        const OFF_THE_LIST = PAGES.filter(page => page !== 'list')
        const held = (page: PageKind, browser: string[], more: { stored?: string | null, said?: boolean } = {}) =>
            heldBack({ visitor: visitor(browser, more.stored ?? null), page, said: !!more.said })

        it('has the line and the picker in reach on the list, and on no other kind of page', () => {
            expect(PAGES.filter(hasLine)).toEqual(['list'])
        })

        it('holds back the language the site would show by itself, for a visitor who never chose', () => {
            for (const page of OFF_THE_LIST) {
                expect(held(page, ['de-DE', 'en'])).withContext(page).toBe('de')
                expect(held(page, ['fi'])).withContext(page).toBe('fi')
                // Polish is only listed, so German is the one the site would follow the browser to.
                expect(held(page, ['pl', 'de'])).withContext(page).toBe('de')
            }
        })

        it('holds nothing back on the list, where the line says so and offers English', () => {
            expect(held('list', ['de-DE', 'en'])).toBeNull()
            expect(held('list', ['fi'])).toBeNull()
        })

        it('holds nothing back from a visitor who keeps a choice, on any kind of page', () => {
            for (const page of PAGES) {
                expect(held(page, ['de'], { stored: 'de' })).withContext(`${page}, German kept`).toBeNull()
                expect(held(page, ['de'], { stored: 'en' })).withContext(`${page}, English kept`).toBeNull()
                expect(held(page, ['de'], { stored: 'uk' })).withContext(`${page}, Ukrainian kept`).toBeNull()
            }
        })

        it('holds a language back while a kept choice may not be read: the cookie question has no answer', () => {
            for (const page of OFF_THE_LIST)
                expect(heldBack({ visitor: visitor(['de'], 'en', false), page, said: false })).withContext(page).toBe('de')
        })

        it('holds nothing back where the address names a language, on any kind of page', () => {
            for (const page of PAGES)
                expect(held(page, ['de'], { said: true })).withContext(page).toBeNull()
        })

        it('has nothing to hold back where the site would show English anyway', () => {
            for (const page of PAGES) {
                // English first, a language that is offered, one that is only listed, none of the site's.
                expect(held(page, ['en-US', 'de'])).withContext(`${page}, English first`).toBeNull()
                expect(held(page, ['ar-EG', 'en'])).withContext(`${page}, offered`).toBeNull()
                expect(held(page, ['pl'])).withContext(`${page}, listed`).toBeNull()
                expect(held(page, ['xx'])).withContext(`${page}, unknown`).toBeNull()
            }
        })
    })

    describe('the picker', () => {
        it('lists the language in use, the browser\'s languages and English first', () => {
            expect(yours('uk', ['de-DE', 'pl', 'xx'], LIST).map(one => one.code)).toEqual(['uk', 'de', 'pl', 'en'])
            expect(yours('en', ['en-US'], LIST).map(one => one.code)).toEqual(['en'])
            expect(yours('de', [], LIST).map(one => one.code)).toEqual(['de', 'en'])
        })

        it('lists every language by its own name, each script together', () => {
            const names = allByName(LIST).map(one => one.name)

            expect(names.length).toBe(LIST.length)
            expect(names.slice(0, 6)).toEqual(['Deutsch', 'English', 'norsk bokmål', 'Polski', 'Português', 'suomi'])
            // The order does not follow the language of the page.
            expect(names).toEqual(allByName([...LIST].reverse()).map(one => one.name))
        })

        it('finds a language by its own name, its English name or the start of its code', () => {
            const codes = (find: string) => found(allByName(LIST), find).map(one => one.code)

            expect(codes('po')).toEqual(['pl', 'pt'])
            expect(codes('ARAB')).toEqual(['ar'])
            expect(codes('zh')).toEqual(['zh-Hans', 'zh-Hant'])
            expect(codes('укр')).toEqual(['uk'])
            expect(codes('  ').length).toBe(LIST.length)
            expect(codes('qqq')).toEqual([])
        })

        it('says which languages are only partly there', () => {
            expect(LIST.filter(partly).map(one => one.code)).toEqual(['pl', 'pt'])
            expect(LIST.filter(shownByItself).map(one => one.code)).toEqual(['de', 'fi', 'uk'])
        })
    })

    describe('the site\'s own list', () => {
        it('shows no language by itself and offers none: every language but English is only listed', () => {
            for (const one of LANGUAGES) {
                const known = visitorOf({ list: LANGUAGES, browser: [one.code], answered: false, stored: null })

                expect(known).withContext(one.code).toEqual({ chosen: null, followed: null, offered: null, own: 'en' })
                expect(partly(one)).withContext(one.code).toBe(one.code !== 'en')
            }
        })
    })
})
