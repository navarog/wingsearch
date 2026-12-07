import { DEFAULT_LANGUAGE, directionOf, languageCode, LANGUAGE_CODES, LANGUAGES } from './languages'

describe('the list of languages', () => {
    it('names each language by the code browsers know it by', () => {
        expect(LANGUAGE_CODES).toContain('da')
        expect(LANGUAGE_CODES).toContain('ja')
        expect(LANGUAGE_CODES).toContain(DEFAULT_LANGUAGE)
        // Each code is a locale of its own: a code that names none sorts as the browser's default.
        LANGUAGE_CODES.forEach(code => expect(Intl.Collator.supportedLocalesOf([code])).toEqual([code]))
    })

    it('finds a language by its code', () => {
        LANGUAGE_CODES.forEach(code => expect(languageCode(code)).toBe(code))
    })

    it('finds Danish and Japanese by the codes the site used for them, and never gives those out', () => {
        expect(languageCode('dk')).toBe('da')
        expect(languageCode('jp')).toBe('ja')
        expect(LANGUAGE_CODES).not.toContain('dk')
        expect(LANGUAGE_CODES).not.toContain('jp')
    })

    it('reads a code whatever its case and the spaces round it', () => {
        expect(languageCode(' DE ')).toBe('de')
        expect(languageCode('JP')).toBe('ja')
    })

    it('finds nothing for a word that names no language of the site', () => {
        expect(languageCode('xx')).toBeUndefined()
        expect(languageCode('')).toBeUndefined()
        expect(languageCode(null)).toBeUndefined()
        expect(languageCode(undefined)).toBeUndefined()
        // Not by its name, and not by a longer tag: the list's codes are what an address and a cookie hold.
        expect(languageCode('Deutsch')).toBeUndefined()
        expect(languageCode('de-AT')).toBeUndefined()
    })

    it('says which way a language runs, left to right for one it does not have', () => {
        LANGUAGES.forEach(language => expect(directionOf(language.code)).toBe(language.dir))
        expect(directionOf('xx')).toBe('ltr')
    })
})
