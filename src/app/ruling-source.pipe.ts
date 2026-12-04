import { Pipe, PipeTransform } from '@angular/core'

// Where a ruling was published, by the sites rulings.tsv cites. Every Stonemaier subdomain is the
// publisher's own site.
const SITES: [RegExp, string][] = [
  [/(^|\.)stonemaiergames\.com$/, 'Stonemaier Games'],
  [/(^|\.)boardgamegeek\.com$/, 'BoardGameGeek'],
  [/(^|\.)facebook\.com$/, 'Facebook'],
  [/(^|\.)discord\.com$/, 'Discord'],
]

/**
 * The accessible name of a ruling's source link, which shows only an icon: "Ruling source:
 * BoardGameGeek" for a link, the source itself ("Ruling source: Oceania Expansion rulebook") for
 * a source that is not a web page.
 */
export function rulingSourceName(source: string): string {
  let where = source
  if (/^https?:\/\//.test(source)) {
    const host = new URL(source).hostname
    where = SITES.find(([pattern]) => pattern.test(host))?.[1] ?? host.replace(/^www\./, '')
  }
  return `Ruling source: ${where}`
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
