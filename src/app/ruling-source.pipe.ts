import { Pipe, PipeTransform } from '@angular/core'
import { phrase } from './phrase'

// Where a ruling was published, by the sites rulings.tsv cites. Every Stonemaier subdomain is the
// publisher's own site.
const SITES: [RegExp, string][] = [
  [/(^|\.)stonemaiergames\.com$/, 'Stonemaier Games'],
  [/(^|\.)boardgamegeek\.com$/, 'BoardGameGeek'],
  [/(^|\.)facebook\.com$/, 'Facebook'],
  [/(^|\.)discord\.com$/, 'Discord'],
]

/** Whether a ruling's source is an address a visitor can follow, and not a document's name. */
export function isAddress(source: string): boolean {
  return /^https?:\/\//.test(source)
}

/**
 * Where a ruling was published, as the site names it: "BoardGameGeek" for an address on that
 * site, the source itself ("Oceania Expansion rulebook") for a source that is not a web page.
 */
export function rulingSite(source: string): string {
  if (!isAddress(source)) return source
  const host = new URL(source).hostname
  return SITES.find(([pattern]) => pattern.test(host))?.[1] ?? host.replace(/^www\./, '')
}

/**
 * What a screen reader says for a ruling's source link, which shows only an icon. A text of the
 * translators' sheet; the templates say it as `appLabel="Ruling source: {source}"`.
 */
export const RULING_SOURCE = phrase('Ruling source: {source}')

/** The accessible name of a ruling's source link in English: "Ruling source: BoardGameGeek". */
export function rulingSourceName(source: string): string {
  return RULING_SOURCE.replace('{source}', rulingSite(source))
}

/** The `{source}` of "Ruling source: {source}": a name, so it is the same in every language. */
@Pipe({
  standalone: false,
  name: 'rulingSource'
})
export class RulingSourcePipe implements PipeTransform {
  transform(source: string): string {
    return rulingSite(source)
  }
}
