import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { Observable, of } from 'rxjs'
import { catchError, distinctUntilChanged, map, shareReplay, switchMap } from 'rxjs/operators'
import { phrase } from '../phrase'
import { AppState } from '../store/app.interfaces'

/**
 * One card's entry in `assets/data/species/<language>.json`, written by `scripts/species/species-links.py`.
 * Every key is optional: a card with no confident species has no `e`, a species the guide does not cover
 * has no `a`, and `en` stands in for `w` when the site's language has no article.
 */
export interface SpeciesEntry {
  /** eBird species code */
  e?: string
  /** All About Birds guide page name */
  a?: string
  /** Wikipedia article title in the site's language */
  w?: string
  /** English Wikipedia article title, present only when there is no `w` */
  en?: string
}

export type SpeciesFile = Record<string, SpeciesEntry>

export interface SpeciesLink {
  /** The link's text: a site's name, the same in every language, unless `words` says otherwise. */
  label: string
  /** Whether the text is one of the translators' sheet, which the template then asks the lookup for. */
  words?: boolean
  href: string
  /** The language of the page, when it is not the site's own */
  hreflang?: string
}

const wikipedia = (edition: string, title: string): string =>
  `https://${edition}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`

/** The links for one card, in display order. Pure, so the spec can pin it without HTTP. */
export function speciesLinks(entry: SpeciesEntry | undefined, language: string): SpeciesLink[] {
  if (!entry)
    return []
  const links: SpeciesLink[] = []
  if (entry.e)
    links.push({ label: 'eBird', href: `https://ebird.org/species/${encodeURIComponent(entry.e)}` })
  if (entry.a)
    links.push({ label: 'All About Birds', href: `https://www.allaboutbirds.org/guide/${encodeURIComponent(entry.a)}` })
  if (entry.w)
    links.push({ label: 'Wikipedia', href: wikipedia(language, entry.w) })
  else if (entry.en)
    links.push({
      ...(language === 'en' ? { label: 'Wikipedia' } : { label: phrase('Wikipedia (English)'), words: true }),
      href: wikipedia('en', entry.en),
      hreflang: language === 'en' ? undefined : 'en',
    })
  return links
}

/**
 * The species links for a card, in the site's current language. The mapping is about 50 kB a language,
 * so it is not imported into the bundle like the card data: each language's file is fetched the first
 * time a dialog wants it and kept for the session (and by the service worker, under `/assets/**`).
 */
@Injectable({ providedIn: 'root' })
export class SpeciesLinksService {
  private http = inject(HttpClient)
  private store = inject<Store<{ app: AppState }>>(Store)

  private files = new Map<string, Observable<SpeciesFile>>()

  linksFor(scientificName: string): Observable<SpeciesLink[]> {
    return this.store.select(({ app }) => app.language).pipe(
      distinctUntilChanged(),
      switchMap(language => this.file(language).pipe(
        map(file => speciesLinks(file[scientificName], language))
      )),
    )
  }

  private file(language: string): Observable<SpeciesFile> {
    if (!this.files.has(language))
      this.files.set(language, this.http.get<SpeciesFile>(`assets/data/species/${language}.json`).pipe(
        // No links is the right answer offline; forgetting the failure lets the next dialog try again.
        catchError(() => {
          this.files.delete(language)
          return of({} as SpeciesFile)
        }),
        shareReplay(1),
      ))
    return this.files.get(language)
  }
}
