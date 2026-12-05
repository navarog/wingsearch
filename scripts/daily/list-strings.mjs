#!/usr/bin/env node
// Prints every sentence the daily puzzle shows, as a JSON list: the page's own (daily-words.ts)
// and the few of the list page and the shell (daily-route.ts). add-strings.py reads it, and
// test/daily-words.test.mjs holds the language files to it.
import { WORDS } from '../../src/app/daily/daily-words.ts'
import { SHELL_WORDS } from '../../src/app/daily/daily-route.ts'

/** Every string of a nested object of strings, in the order they are written, each once. */
export function stringsOf(words) {
  const found = []
  const walk = value => typeof value === 'string' ? found.push(value) : Object.values(value).forEach(walk)
  walk(words)
  return [...new Set(found)]
}

export const dailyStrings = () => [...new Set([...stringsOf(SHELL_WORDS), ...stringsOf(WORDS)])]

if (import.meta.url === `file://${process.argv[1]}`)
  console.log(JSON.stringify(dailyStrings(), null, 2))
