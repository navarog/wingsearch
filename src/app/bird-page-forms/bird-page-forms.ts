// The addresses of the two issue forms a bird's page links to: the form that proposes the part
// "The bird" for a bird that has none, and the form that corrects or adds to a part that is there.
//
// This file imports nothing, on purpose: the tests that run under `node --test` read it as it stands,
// to hold the two forms (.github/ISSUE_TEMPLATE) and the pages written at build time
// (tools/card-pages) to it.

/** Where an issue of the site's repository is opened. */
export const PAGE_FORMS = 'https://github.com/navarog/wingsearch/issues/new'

/** The form that proposes a bird's page, `.github/ISSUE_TEMPLATE/bird-page.yml`, and what its issue's title begins with. */
export const PROPOSE_TEMPLATE = 'bird-page.yml'
export const PROPOSE_TITLE = 'Bird page: '

/** The form that corrects or adds to a bird's page, `.github/ISSUE_TEMPLATE/bird-page-correction.yml`, and its title. */
export const CORRECT_TEMPLATE = 'bird-page-correction.yml'
export const CORRECT_TITLE = 'Bird page correction: '

// Every character but letters, digits and `-._~` as a percent escape: `encodeURIComponent` leaves
// `!'()*` as they are, and some birds' names have an apostrophe. (As the "Fan art" part writes the
// address of its own form.)
const escaped = (text: string): string =>
  encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())

// `title` is the issue's title; `bird` and `card` are the ids of two fields of each form, which
// GitHub fills in from the parameters of those names.
const formUrl = (template: string, title: string, englishName: string, id: number): string =>
  `${PAGE_FORMS}?template=${escaped(template)}&title=${escaped(title + englishName)}`
    + `&bird=${escaped(englishName)}&card=${escaped(String(id))}`

/**
 * The address that opens the proposing form for one bird, with the bird's name and the card's id
 * filled in. It holds the card and nothing of the visitor: not their language, their settings or
 * the page they are on.
 */
export const proposePageUrl = (englishName: string, id: number): string =>
  formUrl(PROPOSE_TEMPLATE, PROPOSE_TITLE, englishName, id)

/** The same for the form that corrects or adds to the page of a bird that has one. */
export const correctPageUrl = (englishName: string, id: number): string =>
  formUrl(CORRECT_TEMPLATE, CORRECT_TITLE, englishName, id)
