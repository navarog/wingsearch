import Languages from '../../../i18n/languages.json'

/**
 * The site's languages. `i18n/languages.json` is the one list of them: the picker, the address, the
 * cookie and the language files all go by it.
 *
 * A language's `code` is what names it everywhere: `assets/data/i18n/<code>.json`, `?lang=<code>`, the
 * `language` cookie, `<html lang>`, the sort order of its cards. `formerly` holds codes the site used
 * before (`dk` for Danish, `jp` for Japanese). They are still read wherever a visitor may bring one, an
 * old link or an old cookie, and are never written.
 */
export interface Language {
    /** The language's tag, as browsers and `<html lang>` know it: `de`, `da`, `ja`. */
    code: string
    /** Its name in the language itself, as the picker prints it. */
    name: string
    /** Its name in English, for whoever reads the list. */
    english: string
    /** The direction its text runs in. */
    dir: 'ltr' | 'rtl'
    /** Codes the site once used for it. */
    formerly?: string[]
    /**
     * `shipped`, or `listed` for a language that is only partly there: it is in the picker, tagged
     * "partly translated", and the site neither shows it by itself nor offers it (language-choice.ts).
     */
    state: 'shipped' | 'listed'
    /** The publisher of the printed edition in the language, where the game's publisher names one. */
    edition?: string
    /** Who read a sample of the language's texts and when, where somebody has. */
    read?: string
    /**
     * The one sentence that offers the language to a visitor whose browser asks for it, in the
     * language itself: the page is English then, and the language's own file is not there to say it.
     */
    offer?: string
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
    // Compared in small letters: a code can have capitals (`zh-Hans`), and an address may write it either way.
    return LANGUAGES.find(language => language.code.toLowerCase() === word || language.formerly?.includes(word))?.code
}

/** The codes a language once had: what a file of it may still be kept under on a visitor's device. */
export const formerCodes = (code: string): readonly string[] =>
    LANGUAGES.find(language => language.code === code)?.formerly ?? []

/** The direction a language's text runs in; left to right for a code the list does not have. */
export const directionOf = (code: string): 'ltr' | 'rtl' =>
    LANGUAGES.find(language => language.code === code)?.dir ?? 'ltr'
