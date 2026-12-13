// The words of the sign that asks for hand-made art and of the place it opens, and the place's
// address. Each text is a key of the `Other` translation sheet (scripts/art-wanted/strings.json).
//
// This file imports nothing, on purpose: the tests that run under `node --test` read it as it stands,
// to hold the place's words to the form a picture is sent with (.github/ISSUE_TEMPLATE/bird-art.yml)
// and to the language files.
//
// The place says what a picture is asked to be before the visitor goes on to the form, and it says
// nothing that the form does not: every sentence about the picture, its file, the rights and what
// happens next is the form's own, shortened. A number, a licence's name or one of the three
// statements that changes in the form changes here in the same commit (test/draw-ask.test.mjs).

/** What the sign says on a card's page, and the line over the bird's name at the place's head. */
export const SIGN_WORDS = 'Draw this bird?'

/**
 * The place's address: the card's own address with this after a `#`. No page of the build is made
 * for it: the card's page is the file that answers, and the app opens the place over it.
 */
export const PLACE_FRAGMENT = 'draw-this-bird'

/** Said only of a card for which no free painted plate was found and that has no other picture on the site. */
export const NO_PICTURE = 'Wingsearch has no painted picture of this bird.'

/** What a picture is for, and where the site shows one. */
export const WHAT_FOR = 'Your hand-made picture of this bird can be shown on its page, under "Fan art", '
  + 'with the name you give, which is public.'

/** What the picture must be, and its file: the form's own numbers. */
export const PICTURE = [
  'Drawn or painted, on paper or on a screen, with no watermark of another site.',
  'One PNG or JPEG, at most 10 MB, 2 wide by 3 tall, at least 900 by 1350 pixels; '
    + 'plain or transparent background; top fifth and bottom quarter clear.',
] as const

/** The rights: whose the picture stays, and the form's two licences, each by its name and the words of its choice. */
export const STAYS_YOURS = 'It stays yours under either licence.'
export const LICENCES = [
  'CC BY 4.0: anyone may use it, with credit to you.',
  'Wingsearch only: permission to show it on Wingsearch, with credit to you.',
] as const

/** The three statements the form asks for, in the form's own words. */
export const STATEMENTS = 'You state: "I made this myself", "It is not AI-generated", "I\'m 13 or over".'

/** What happens next: the review, the answer, and that the issue is public. */
export const NEXT = 'The maintainer reviews it and answers in the public issue. It is shown only after it has passed.'

/** The one link that leaves the site, to the form with this bird filled in, and the line under it. */
export const CONTINUE = 'Continue on GitHub'
export const ACCOUNT = 'You need a GitHub account.'

/** Every text the place says above its link, in its order: the first only where it is true of the card. */
export const PLACE_TEXTS: readonly string[] = [NO_PICTURE, WHAT_FOR, ...PICTURE, STAYS_YOURS, ...LICENCES, STATEMENTS, NEXT]
