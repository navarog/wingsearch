/**
 * Whether the site has the rules question page. This is the one place that says so.
 *
 * The rules question page (src/app/ruling-finder, at `/rulings`) takes a question in plain words
 * and shows the closest rulings the site holds. It has four doors, and this flag stands in front
 * of each of them:
 *
 * - the link to it between the search panel and the cards, whose component is also the one thing
 *   that opens the page's dialog (app.component.html);
 * - what the app takes for the page's address (`isRulingsUrl` in router.ts): by that answer the
 *   dialog opens, the question is kept in the address and a view of the page is counted;
 * - the route (app-routing.module.ts);
 * - the page's own file and its line of the sitemap, which are written when the site is built
 *   (tools/card-pages/card-pages.mjs reads the line below).
 *
 * Off: the rules search is taken off the front page until it is better. While this is `false` the
 * link is not drawn and no room is kept for it, nothing on the site leads to the page, its dialog
 * never opens, the address it had (`/rulings`, with a question or without) shows the list with the
 * list's own address in place of that entry, the count is never told of the page, the sitemap does
 * not list it and `rulings.html` is the list's page.
 *
 * Set it to `true` and the page is back as it was. Nothing else of the site or of its tests has to
 * change: the specs of the page set the state they are about themselves, and the page tool and the
 * browser tests read this line. (The guide's section on this page begins with the sentence that the
 * site has none, which is then put right by hand.)
 *
 * Nothing of the page is taken away for it: its code and the search behind it
 * (store/ruling-finder.ts), the route's name, the rows of the translators' sheets and the word a
 * view of the page is counted under are all still there.
 *
 * It is not a setting. No address, cookie, stored value or typed word changes it: this file reads
 * nothing, and test/rules-page.test.mjs holds it to that.
 */
export const RULES_PAGE: boolean = false

let shown = RULES_PAGE

/** What the app asks. It is the flag above, except in a spec that tries the page the other way. */
export const rulesPage = (): boolean => shown

/**
 * For specs only: the site with the page (`true`) or without it (`false`) until this is called
 * again, and without an argument as the flag has it. Nothing in the app calls this, so nothing a
 * visitor does can (test/rules-page.test.mjs).
 */
export const tryRulesPage = (on: boolean = RULES_PAGE): void => {
    shown = on
}
