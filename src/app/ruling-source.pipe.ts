import { Pipe, PipeTransform } from '@angular/core'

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
 * The accessible name of a ruling's source link, which shows only an icon: "Ruling source:
 * BoardGameGeek" for a link, the source itself ("Ruling source: Oceania Expansion rulebook") for
 * a source that is not a web page.
 */
export function rulingSourceName(source: string): string {
  return `Ruling source: ${rulingSite(source)}`
}

@Pipe({
  standalone: false,
  name: 'rulingSource'
})
export class RulingSourcePipe implements PipeTransform {
  transform(source: string): string {
    return rulingSourceName(source)
  }
}
