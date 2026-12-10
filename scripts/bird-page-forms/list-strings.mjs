#!/usr/bin/env node
// Prints every string that the two places of a bird's page that lead to an issue form hand to the
// translation, as a JSON list: what the block of a bird without the part "The bird" says
// (propose-page) and what the line after that part says (correct-page), each as its template
// writes it, as `words('…')`. add-strings.py reads it, and test/bird-page-forms.test.mjs holds the
// language files to it.
import { readFileSync } from 'node:fs'
import { wordsOf } from '../fan-art/list-strings.mjs'

export const TEMPLATES = ['propose-page', 'correct-page']
  .map(name => new URL(`../../src/app/bird-page-forms/${name}.component.html`, import.meta.url))

/** The strings of both templates, in the order they are written, each once. */
export const birdPageFormStrings = () => [...new Set(TEMPLATES.flatMap(template => wordsOf(readFileSync(template, 'utf8'))))]

if (import.meta.url === `file://${process.argv[1]}`)
  console.log(JSON.stringify(birdPageFormStrings(), null, 2))
