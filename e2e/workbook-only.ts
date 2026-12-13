import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext } from '@playwright/test'

// A language file of the build as the language's workbook alone gives it.
//
// A built language file says of every text that is not the printed text of its card who wrote it
// (scripts/i18n/build.mjs): a card's entry lists the fields a machine translated (`m`), names the
// people for each field that is theirs (`c`) and lists the fields whose printed text was typed in
// for another card (`o`), and a row of the interface that a machine translated says `m`. Without
// those texts a file is what the workbook's translators typed and nothing else, which for a
// language that no translation run has gone through is the file as it is.
// An entry that is left without a text keeps its four flags, which are the English card's then (the
// builder gives them to a bird that the workbook says nothing of): such a card counts for the bonus
// cards that go by its name as it does without an entry.
//
// The tests that show how the site treats a language that lacks a text (English in its place, marked
// as English) are about the site and not about how much of a language is translated today. They
// take German, whose workbook lacks the texts they need, and read its file through this: so they
// hold whatever a translation run has added to German since.

/** A card's entry of a language file. */
interface Entry {
  [field: string]: unknown
  m?: string[]
  c?: Record<string, string>
  o?: string[]
}

/** A language file (scripts/i18n/site.mjs has its shape). */
export interface LanguageFile {
  birds: Record<string, Entry>
  bonuses: Record<string, Entry>
  other: Record<string, { Translated?: string | null, m?: boolean }>
  parameters: Record<string, { Value?: unknown }>
  [section: string]: unknown
}

/** `file` without the texts it says are a machine's, other people's or another card's, and without the word that it has a rulings file. */
export const workbookOnly = <File extends LanguageFile>(file: File): File => {
  const only: File = structuredClone(file)
  for (const section of [only.birds, only.bonuses]) {
    for (const entry of Object.values(section)) {
      for (const field of [...(entry.m ?? []), ...Object.keys(entry.c ?? {}), ...(entry.o ?? [])]) entry[field] = null
      delete entry.m
      delete entry.c
      delete entry.o
    }
  }
  for (const row of Object.values(only.other)) {
    if (!row.m) continue
    row.Translated = null
    delete row.m
  }
  delete only.parameters['Translated rulings']
  return only
}

const SITE = process.env.E2E_SITE || 'dist/wingsearch'

/** The build's file of a language, as the language's workbook alone has it. */
export const workbookFile = (code: string): LanguageFile =>
  workbookOnly(JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${code}.json`), 'utf8')))

/**
 * Answers the requests of a context for the language files of `codes` with the build's files as the
 * workbooks alone have them. A test that uses a language for something else than its translation
 * (an address that carries the language, a name the cards print, a control that says it is English)
 * takes the language this way, and is then the same test whatever a translation run has added.
 * A test of the build as it is does not.
 */
export async function workbooksAlone(context: BrowserContext, ...codes: string[]) {
  for (const code of codes) {
    const body = JSON.stringify(workbookFile(code))
    await context.route(new RegExp(`/assets/data/i18n/${code}\\.json(\\?|$)`),
      route => route.fulfill({ contentType: 'application/json; charset=utf-8', body }))
  }
}
