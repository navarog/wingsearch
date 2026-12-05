#!/usr/bin/env node
// Prints every string the "Fan art" part of a bird's page hands to the translation, as a JSON list:
// the ones its template writes as `words('…')`, and the three sentences with a place in them
// (fan-art-words.ts). add-strings.py reads it, and test/fan-art-section.test.mjs holds the language
// files to it.
import { readFileSync } from 'node:fs'
import { PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT } from '../../src/app/fan-art/fan-art-words.ts'

export const TEMPLATE = new URL('../../src/app/fan-art/fan-art.component.html', import.meta.url)

/** The strings a template hands over as `words('…')`, in the order they are written, each once. */
export function wordsOf(template) {
  return [...new Set([...template.matchAll(/words\('((?:[^'\\]|\\.)+)'\)/g)].map(([, text]) => text.replace(/\\'/g, '\'')))]
}

export const fanArtStrings = () =>
  [...new Set([...wordsOf(readFileSync(TEMPLATE, 'utf8')), PICTURE_TEXT, ROBBIE_CREDIT, PLAYER_CREDIT])]

if (import.meta.url === `file://${process.argv[1]}`)
  console.log(JSON.stringify(fanArtStrings(), null, 2))
