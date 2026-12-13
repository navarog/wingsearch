import { RULES_PAGE } from '../src/app/store/rules-page'

// The names that count-met.spec.ts holds: the controls, the families and what a page meets
// without a press that came after the walks of count-controls.spec.ts and the families of
// count-usage.spec.ts were written. Those two files each end with a test that every name of
// the service's lists is sent by some test; they read from here which names the third file sends,
// and count-met.spec.ts holds itself to sending them.

/** The controls, by the test of count-met.spec.ts that presses each. Together with the walks of count-controls.spec.ts they are the list. */
export const MORE_CONTROLS = {
  /** The foot of the list: the footer's links and its button to the list of plate credits. */
  foot: ['link-footer', 'plate-credits'],
  /** The filter panel: the "Bird display" list, and the language picker's field, its way to help with a language and a pick. */
  panel: ['bird-display', 'language-searched', 'language-help', 'link-translations', 'link-mail', 'language-picked'],
  /** A bird's page: the way to propose or to correct the part about the bird. */
  page: ['bird-page-form'],
  /** A bird's page: the sign that asks for hand-made art under the card, and the link to the form in the place the sign opens. */
  drawAsk: ['art-wanted-sign', 'art-wanted-form'],
  /** Birdle: a guessed bird's card, the way back to the list and the results cleared. */
  birdle: ['birdle-card', 'birdle-to-list', 'birdle-results-cleared'],
  /** A first visit's line about its language, with a list of languages of the test's own. */
  firstVisit: ['first-visit-way'],
  /** A card's texts that are not printed and a ruling shown in translation, with a language of the test's own. */
  translated: ['translation-note', 'translation-english', 'correction-link', 'ruling-original'],
}

/**
 * The names no control of the site sends as it is: what the rules question page has, while the
 * site has no such page (src/app/store/rules-page.ts). Their specs are src/app/count-told.spec.ts's.
 */
export const NOT_ON_THE_SITE = RULES_PAGE ? [] : ['rules-link', 'rulings-asked', 'rulings-example']

/** The families whose members count-met.spec.ts sends, each by its own thing. */
export const MORE_FAMILIES = [
  'bird-display', 'language-picked', 'first-visit-way', 'bird-page-form', 'link-footer', 'link-species', 'link-source', 'birdle-share',
  'birdle-sheet', 'first-visit-line', 'view-bird-maps', 'error-file',
]
/** The one family no test of the build sends: what a rules question came to, while the site has no rules question page. */
export const FAMILIES_NOT_ON_THE_SITE = RULES_PAGE ? [] : ['rulings-asked']
