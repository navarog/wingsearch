import type { PageKind } from '../count.service'
import { DEFAULT_LANGUAGE, Language } from './languages'

/**
 * Which language a visitor is shown, and what the picker lists: pure functions over the list of
 * languages (`i18n/languages.json`), what the browser asks for and what the visitor has chosen.
 * ViewAddressService keeps the choice, and the picker and the first visit's line are drawn from
 * what these say.
 *
 * - A choice is a pick in the picker, "English", or "Keep <language>". It is kept in the `language`
 *   cookie, English like any other language, and only once the cookie question has an answer. No
 *   cookie means: never chose.
 * - Without a choice the site goes by the browser's languages. A language that has shipped with a
 *   printed edition or a reader behind it (`edition`, `read`) is shown by itself, with one line
 *   that says so and offers English. Any other language that has shipped is offered in one line
 *   while the page stays English. A language that is only listed is neither: it is in the picker,
 *   tagged "partly translated".
 * - The line and the picker stand on the list: the line under the search panel, the picker among
 *   the filters. A page view that opens anywhere else has neither in reach, so there the browser's
 *   language is held back, and the page is English, until the list is seen (`heldBack`).
 */

/** Whether the site shows a language by itself to a visitor whose browser asks for it. */
export const shownByItself = (language: Language): boolean =>
    language.state === 'shipped' && !!(language.edition?.trim() || language.read?.trim())

/** Whether a language is only partly there: the picker says so, and the site never picks it. */
export const partly = (language: Language): boolean => language.state !== 'shipped'

const entryOf = (list: readonly Language[], code: string | null | undefined): Language | undefined =>
    list.find(language => language.code === code)

const codeOf = (list: readonly Language[], word: string): string | undefined =>
    list.find(language => language.code.toLowerCase() === word)?.code

// A code the site once had for a language (`formerly`). Where the site has since given a language a
// region, the code without it is such a code, and it is what a browser set to that language without
// a region asks for: `pt` is the language that was `pt`.
const formerOf = (list: readonly Language[], word: string): string | undefined =>
    list.find(language => language.formerly?.includes(word))?.code

// Chinese is asked for by script or by region: Taiwan, Hong Kong and Macao write the traditional script.
const chinese = (parts: string[]): string =>
    parts.includes('hant') ? 'zh-hant'
        : parts.includes('hans') ? 'zh-hans'
            : parts.some(part => ['tw', 'hk', 'mo'].includes(part)) ? 'zh-hant' : 'zh-hans'

/**
 * The languages a browser asks for (`navigator.languages`) that the site has, as the site's codes
 * in the browser's order. A tag is matched whole, then by its first part; Chinese by its script or
 * its region; Norwegian Bokmål and `no` are one. A first part that is no code of the list and is
 * a code a language once had (`formerly`) is that language: where the site has a language under
 * two regions, the one that had the plain code is the one a tag of any other region gets.
 */
export const ofBrowser = (wanted: readonly string[] | null | undefined, list: readonly Language[]): string[] => {
    const found: string[] = []
    for (const raw of wanted ?? []) {
        const tag = String(raw ?? '').trim().toLowerCase()
        const [first, ...rest] = tag.split('-')
        const code = codeOf(list, tag)
            ?? (first === 'zh' ? codeOf(list, chinese(rest)) : undefined)
            ?? (first === 'nb' || first === 'no' ? codeOf(list, 'nb') ?? codeOf(list, 'no') : undefined)
            ?? codeOf(list, first)
            ?? formerOf(list, first)
        if (code && !found.includes(code))
            found.push(code)
    }
    return found
}

/** What the site knows of a visitor's language. */
export interface Visitor {
    /** The visitor's choice, where one is kept. */
    chosen: string | null
    /** The language the site shows by itself for this browser, where there is one. */
    followed: string | null
    /** The language it offers in one line instead, where there is one. */
    offered: Language | null
    /** The language the plain address is shown in: the choice, else the followed language, else English. */
    own: string
}

/**
 * `stored` is what the `language` cookie holds, as a code of the list; it counts only once the cookie
 * question has an answer (`answered`), because nothing kept is read before that.
 */
export const visitorOf = ({ list, browser, answered, stored }: {
    list: readonly Language[], browser: readonly string[] | null | undefined, answered: boolean, stored: string | null | undefined,
}): Visitor => {
    const chosen = answered && entryOf(list, stored) ? stored : null
    // The first of the browser's languages that the site has whole. English is one of them.
    const first = ofBrowser(browser, list).map(code => entryOf(list, code)).find(language => !partly(language))
    const followed = first && shownByItself(first) ? first.code : null
    const offered = first && first.code !== DEFAULT_LANGUAGE && !shownByItself(first) ? first : null
    return { chosen, followed, offered, own: chosen || followed || DEFAULT_LANGUAGE }
}

/**
 * Whether a page has the first visit's line and the picker in reach. Both stand in the list's form,
 * the line under its search panel and the picker among its filters, so the list alone has: the
 * daily puzzle is drawn in the form's place, and a card's page and the rules question page lie
 * over it.
 */
export const hasLine = (page: PageKind): boolean => page === 'list'

/**
 * The language a page view holds back when it opens on `page`, or null where it holds none back.
 *
 * The site shows a browser's language by itself only where it can say so and offer the way out,
 * which is on the list. A page view that opens on a card's own address, on the rules question page
 * or on the daily puzzle would be in that language with no line and no picker to be found: a
 * shared link to a card, or the puzzle with every bird under a name the player never asked for.
 * So such a page view is English for a visitor who has not said which language they want (`said`:
 * the address names one; a choice they keep counts by itself), and the language is shown, with
 * its line, from the moment the list is seen in that page view (ViewAddressService).
 */
export const heldBack = ({ visitor, page, said }: { visitor: Visitor, page: PageKind, said: boolean }): string | null =>
    hasLine(page) || said || visitor.chosen ? null : visitor.followed

/** The one line of a first visit: which kind it is, and the language it is about. */
export interface FirstVisit {
    /** `shown`: the page is in the browser's language by itself. `offered`: the page is English and offers that language. */
    kind: 'shown' | 'offered'
    language: Language
}

/**
 * The line of a first visit, or null. There is none once the visitor has said which language they
 * want (`said`): a kept choice, a pick in this page view, or an address that names the language.
 * `language` is the one the page is shown in.
 */
export const firstVisit = ({ list, visitor, language, said }: {
    list: readonly Language[], visitor: Visitor, language: string, said: boolean,
}): FirstVisit | null => {
    if (visitor.chosen || said)
        return null
    if (visitor.followed && language === visitor.followed)
        return { kind: 'shown', language: entryOf(list, language) }
    if (visitor.offered && language === DEFAULT_LANGUAGE)
        return { kind: 'offered', language: visitor.offered }
    return null
}

/** "Your languages", the picker's first group: the one in use, the browser's languages the site has, and English, always. */
export const yours = (current: string, browser: readonly string[] | null | undefined, list: readonly Language[]): Language[] => {
    const codes: string[] = []
    for (const code of [current, ...ofBrowser(browser, list), DEFAULT_LANGUAGE]) {
        if (entryOf(list, code) && !codes.includes(code))
            codes.push(code)
    }
    return codes.map(code => entryOf(list, code))
}

/**
 * Every language of the site by its own name. By the root collation, which keeps each script
 * together whatever language the page is in: sorted by the page's language, the list would be in
 * another order for every visitor.
 */
export const allByName = (list: readonly Language[]): Language[] => {
    const collator = new Intl.Collator('und')
    return [...list].sort((a, b) => collator.compare(a.name, b.name))
}

/**
 * The languages that `find` finds: in the language's own name, in its English name, or at the start
 * of its code. All of them for an empty text.
 */
export const found = (languages: readonly Language[], find: string | null | undefined): Language[] => {
    const wanted = String(find ?? '').trim().toLowerCase()
    return wanted
        ? languages.filter(language => language.name.toLowerCase().includes(wanted)
            || language.english.toLowerCase().includes(wanted) || language.code.toLowerCase().startsWith(wanted))
        : [...languages]
}
