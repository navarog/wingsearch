/**
 * Whether the site has the Fan Art Pack filter. This is the one place that says so.
 *
 * The filter narrows the birds to the ones that have a card in the publisher's Fan Art Pack. It has
 * four doors, and this flag stands in front of each of them:
 *
 * - the "Fan Art Pack" switch in the filter panel, with its count (search.component.html);
 * - the filter's parameter in the address (view-address.ts);
 * - the words "fan art" in a search that is read as a sentence (sentence-search.ts);
 * - the reducer, which does the narrowing (app.reducer.ts).
 *
 * Hidden since 5 December 2026. The site has no picture of any Fan Art card, so a visitor who pressed
 * the switch to see fan art saw the list get shorter and nothing else. While this is `false` the switch
 * is not drawn, an address that asks for the filter opens as the same view without it, "fan art" is
 * searched as the two words it is, and a query that asks for the filter all the same is not narrowed.
 *
 * Set it to `true` and the filter is back as it was. Nothing else has to change: the specs of the
 * filter set the state they are about themselves, and the browser tests read this line.
 *
 * It does not hide the line of a bird's page that tells the beak of the bird's Fan Art card where it
 * faces another way than the card's (bird-card/pack-beak, fan-art.ts): that says something about the
 * card and filters nothing. The card data and the strings are untouched as well.
 *
 * It is not a setting. No address, cookie, stored value or typed word changes it: this file reads
 * nothing, and test/fan-art-filter.test.mjs holds it to that.
 */
export const FAN_ART_FILTER: boolean = false

let shown = FAN_ART_FILTER

/** What the app asks. It is the flag above, except in a spec that tries the filter the other way. */
export const fanArtFilter = (): boolean => shown

/**
 * For specs only: the filter shown (`true`) or hidden (`false`) until this is called again, and
 * without an argument as the flag has it. Nothing in the app calls this, so nothing a visitor does
 * can (test/fan-art-filter.test.mjs).
 */
export const tryFanArtFilter = (on: boolean = FAN_ART_FILTER): void => {
    shown = on
}
