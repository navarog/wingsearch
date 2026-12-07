import Languages from '../../../i18n/languages.json'

/**
 * The site's languages. `i18n/languages.json` is the one list of them: the select, the address, the
 * cookie, the language files and the flag pictures all go by it, in its order.
 *
 * A language's `code` is what names it everywhere: `assets/data/i18n/<code>.json`, `?lang=<code>`, the
 * `language` cookie, `<html lang>`, the sort order of its cards. `formerly` holds codes the site used
 * before (`dk` for Danish, `jp` for Japanese). They are still read wherever a visitor may bring one, an
 * old link or an old cookie, and are never written.
 */
export interface Language {
    /** The language's tag, as browsers and `<html lang>` know it: `de`, `da`, `ja`. */
    code: string
    /** Its name in the language itself, as the select prints it. */
    name: string
    /** Its name in English, for whoever reads the list. */
    english: string
    /** The direction its text runs in. */
    dir: 'ltr' | 'rtl'
    /** Codes the site once used for it. */
    formerly?: string[]
}

export const LANGUAGES = Languages as Language[]

export const DEFAULT_LANGUAGE = 'en'

/** The codes, in the list's order. */
export const LANGUAGE_CODES: readonly string[] = LANGUAGES.map(language => language.code)

/**
 * The code of the language that `said` names, by its code or by a code it once had; undefined when it
 * names none of the site's languages. `said` is whatever an address or a cookie holds.
 */
export const languageCode = (said: string | null | undefined): string | undefined => {
    const word = (said ?? '').trim().toLowerCase()
    return LANGUAGES.find(language => language.code === word || language.formerly?.includes(word))?.code
}

/** The codes a language once had: what a file of it may still be kept under on a visitor's device. */
export const formerCodes = (code: string): readonly string[] =>
    LANGUAGES.find(language => language.code === code)?.formerly ?? []

/** The direction a language's text runs in; left to right for a code the list does not have. */
export const directionOf = (code: string): 'ltr' | 'rtl' =>
    LANGUAGES.find(language => language.code === code)?.dir ?? 'ltr'
