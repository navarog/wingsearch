/**
 * Marks a text that is handed to the lookup (TranslatePipe) somewhere else: a row of a table a
 * component picks from (`{ value: 'core', display: phrase('Base game') }`), where the template then
 * says `[appWords]="expansion.display"`. It changes nothing when the page runs. It is what tells
 * test/interface-words.test.mjs that the text is one the lookup is asked for, so that the text has to
 * be a row of the translators' sheet, and it tells a reader the same.
 *
 * In a file of its own, without an import, so that the files under `store/` can use it and still be
 * read outside Angular.
 */
export const phrase = (text: string): string => text

/**
 * The same for a whole table: `export const WORDS = { … } satisfies Phrases` says that every string
 * of the table is a text handed to the lookup, so each has to be a row of the translators' sheet.
 * A type, so that a file which is also read outside Angular can say it: `import type` is gone
 * before such a file runs, and nothing is left for Node to look for.
 */
export type Phrases = { readonly [name: string]: string | Phrases }
