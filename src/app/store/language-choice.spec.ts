import type { PageKind } from '../count.service'
import { allByName, firstVisit, found, hasLine, heldBack, ofBrowser, partly, shownByItself, visitorOf, yours } from './language-choice'
import { LANGUAGES, Language } from './languages'
import Today from '../../../test/languages-today.json'

// Which language a visitor is shown, and what the picker lists. The list here is made up, so that
// every rule shows on it whatever state the site's own languages are in; the site's own list is held
// to its state of today at the end.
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

        // A language the site has under two regions, of which one had the plain code before.
        const REGIONS: Language[] = [
            language('en', 'English', 'English'),
            language('xx-AA', 'Xx (Aa)', 'Xx of Aa', { formerly: ['xx'] }),
            language('xx-BB', 'Xx (Bb)', 'Xx of Bb'),
        ]

        it('takes a tag without a region for the language that had the plain code, and so a tag of a region the site does not have', () => {
            expect(ofBrowser(['xx'], REGIONS)).toEqual(['xx-AA'])
            expect(ofBrowser(['xx-CC'], REGIONS)).toEqual(['xx-AA'])
            expect(ofBrowser(['xx-Latn-CC', 'en'], REGIONS)).toEqual(['xx-AA', 'en'])
        })

        it('takes a tag with a region the site has for that region\'s language, whichever had the plain code', () => {
            expect(ofBrowser(['xx-BB'], REGIONS)).toEqual(['xx-BB'])
            expect(ofBrowser(['xx-bb', 'xx-aa'], REGIONS)).toEqual(['xx-BB', 'xx-AA'])
            expect(ofBrowser(['xx-BB', 'xx'], REGIONS)).toEqual(['xx-BB', 'xx-AA'])
        })

        it('goes by a former code only where no language of the list has the code', () => {
            const both = [...REGIONS, language('xx', 'Xx', 'Xx')]

            expect(ofBrowser(['xx', 'xx-CC'], both)).toEqual(['xx'])
            expect(ofBrowser(['xx-AA'], both)).toEqual(['xx-AA'])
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

    // What each language of the site is today is said by name in test/languages-today.json, and a
    // browser that asks for the language gets exactly that. A language changes its state in the
    // list and in that file, and no line here.
    describe('the site\'s own list', () => {
        const today = Today.languages as { [code: string]: { firstVisit: string } }
        const of = (code: string) => visitorOf({ list: LANGUAGES, browser: [code], answered: false, stored: null })
        const which = (kind: string) => LANGUAGES.filter(one => today[one.code]?.firstVisit === kind)

        it('says of every language but English what a first visit gets', () => {
            expect(LANGUAGES.map(one => one.code).filter(code => code !== 'en').sort()).toEqual(Object.keys(today).sort())
            expect(which('shown').length + which('offered').length + which('english').length).toBe(LANGUAGES.length - 1)
            expect(of('en')).toEqual({ chosen: null, followed: null, offered: null, own: 'en' })
            expect(partly(LANGUAGES.find(one => one.code === 'en'))).toBe(false)
        })

        it('shows a language by itself to a browser that asks for it, where it is to be shown', () => {
            // Held whether or not a language is shown today: only one that has shipped can be.
            expect(which('shown').filter(one => one.state !== 'shipped').map(one => one.code)).toEqual([])
            for (const one of which('shown')) {
                expect(of(one.code)).withContext(one.code).toEqual({ chosen: null, followed: one.code, offered: null, own: one.code })
                expect(firstVisit({ list: LANGUAGES, visitor: of(one.code), language: one.code, said: false }))
                    .withContext(one.code).toEqual({ kind: 'shown', language: one })
                expect(partly(one)).withContext(one.code).toBe(false)
            }
        })

        it('offers a language on the English page, in the language\'s own sentence, where it is to be offered', () => {
            expect(which('offered').filter(one => one.state !== 'shipped').map(one => one.code)).toEqual([])
            for (const one of which('offered')) {
                expect(of(one.code)).withContext(one.code).toEqual({ chosen: null, followed: null, offered: one, own: 'en' })
                expect(firstVisit({ list: LANGUAGES, visitor: of(one.code), language: 'en', said: false }))
                    .withContext(one.code).toEqual({ kind: 'offered', language: one })
                expect(one.offer?.trim()).withContext(one.code).toBeTruthy()
                expect(partly(one)).withContext(one.code).toBe(false)
            }
        })

        it('neither shows nor offers a language that is only listed', () => {
            for (const one of which('english')) {
                expect(of(one.code)).withContext(one.code).toEqual({ chosen: null, followed: null, offered: null, own: 'en' })
                expect(firstVisit({ list: LANGUAGES, visitor: of(one.code), language: 'en', said: false })).withContext(one.code).toBeNull()
                expect(partly(one)).withContext(one.code).toBe(true)
            }
        })

        // What a browser's tag is read as on the site's own list: a line for each way a browser can
        // name a language whose code has a region or a script, or that a browser names in several
        // ways. A language that joins the list with such a code gets its lines here.
        const TAGS: [tag: string, language: string][] = [
            ['pt', 'pt-BR'],
            ['pt-BR', 'pt-BR'],
            ['pt-PT', 'pt-BR'],
            ['pt-AO', 'pt-BR'],
            ['sr-RS', 'sr'],
            ['sr-Latn-RS', 'sr'],
            ['nb-NO', 'nb'],
            ['no', 'nb'],
        ]

        it('reads a browser\'s tag with a region or a script as the language of the list it names', () => {
            for (const [tag, code] of TAGS) {
                expect(LANGUAGES.some(one => one.code === code)).withContext(`${tag}: ${code} is a language of the list`).toBe(true)
                expect(ofBrowser([tag], LANGUAGES)).withContext(tag).toEqual([code])
            }
        })

        it('has such a line for every language whose code has a region or a script', () => {
            const read = new Set(TAGS.map(([, code]) => code))
            expect(LANGUAGES.filter(one => one.code.includes('-') && !read.has(one.code)).map(one => one.code)).toEqual([])
        })
    })
})
