import { HttpClient } from '@angular/common/http'
import { Injectable, computed, inject, signal, untracked } from '@angular/core'
import { Store } from '@ngrx/store'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import { AppState } from '../store/app.interfaces'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { BirdTextsFile, BirdTextsRead, readTexts } from './bird-texts'

/**
 * The parameter of a language file that names the birds whose part has texts in the language, each by
 * the name of its files (`HAS_PAGES` in scripts/i18n/pages.mjs, which the builder of the language
 * files writes from the language's pages memory).
 */
export const HAS_PAGES = 'Translated bird pages'

/**
 * How long a part waits for its bird's texts in the language before it is drawn without them, in
 * English: the three seconds a page waits for anything. The request goes on, and the texts are shown
 * where they stand when it answers.
 */
export const TEXTS_WITHIN = 3000

/**
 * The texts of the part about the bird in the language the site is shown in.
 *
 * A part is English, and a language can have translations of its texts in a file for each bird
 * (`bird-texts.ts`). The language's own file says which birds have one, so nothing is asked for in
 * English, in a language without such texts, or for a bird the language has none of. A bird's file is
 * asked for with the bird's own file when its page opens (`BirdSideService.sideOf`), once for a visit;
 * when it cannot be had the part is the English part, and the next page asks again.
 *
 * What a part reads here are signals: the language's file can arrive after the part is drawn, on a
 * card's own address, and the language can be changed while a page is open. A part that was drawn
 * before is drawn again then (`BirdSideComponent`).
 */
@Injectable({ providedIn: 'root' })
export class BirdTexts {
  private readonly http = inject(HttpClient)

  /** The language whose words are on screen, and the birds it has texts of. */
  private readonly language = signal('')
  private readonly birds = signal<ReadonlySet<string>>(new Set())
  /** The files that have arrived, by language and bird. Another Map with every arrival. */
  private readonly files = signal<ReadonlyMap<string, BirdTextsRead>>(new Map())
  /** The requests that are out, and the files that could not be had. */
  private readonly asked = new Map<string, Observable<BirdTextsRead | null>>()
  private readonly failed = new Set<string>()

  /** Whether the language the site is shown in has texts of this bird's part. The part itself is the English. */
  private has(language: string, slug: string): boolean {
    return !!language && language !== DEFAULT_LANGUAGE && this.birds().has(slug)
  }

  /** Another object once the language, its birds or a file has changed: whoever draws texts reads it, to be told. */
  readonly now = computed(() => ({ language: this.language(), birds: this.birds(), files: this.files() }))

  constructor() {
    const store = inject<Store<{ app: AppState }>>(Store)
    store.select(({ app }) => app?.parameters?.[HAS_PAGES]?.Value)
      .subscribe(named => this.birds.set(new Set(Array.isArray(named) ? named.filter(name => typeof name === 'string') : [])))
    store.select(({ app }) => app?.language)
      .subscribe(language => this.language.set(language || ''))
  }

  /**
   * Asks for a bird's texts in the language the site is shown in, and answers once: with the texts,
   * or with nothing, at once where the language has none of the bird and when the file cannot be had.
   * `slug` is the name of the bird's files.
   */
  ask(slug: string): Observable<BirdTextsRead | null> {
    const language = untracked(this.language)
    if (!untracked(() => this.has(language, slug)))
      return of(null)
    const key = `${language}/${slug}`
    const here = untracked(this.files).get(key)
    if (here)
      return of(here)
    let asked = this.asked.get(key)
    if (!asked) {
      this.failed.delete(key)
      asked = this.http.get<BirdTextsFile>(`assets/data/bird-texts/${language}/${slug}.json`).pipe(
        map(file => {
          const texts = readTexts(language, file)
          this.asked.delete(key)
          this.files.update(files => new Map(files).set(key, texts))
          return texts
        }),
        // Without the file the part is English. The next page that is opened asks again.
        catchError(() => {
          this.asked.delete(key)
          this.failed.add(key)
          return of(null)
        }),
        shareReplay(1),
      )
      this.asked.set(key, asked)
    }
    return asked
  }

  /**
   * A bird's texts in the language the site is shown in, where they are here; nothing in English, for
   * a bird the language has no texts of, and until the file has arrived. Read while a part is drawn:
   * a file that was not asked for yet is asked for, as when the language's own file arrived after the
   * page was opened.
   */
  of(slug: string): BirdTextsRead | null {
    const language = this.language()
    if (!this.has(language, slug))
      return null
    const key = `${language}/${slug}`
    const texts = this.files().get(key) ?? null
    // A part is being drawn: the request is none of what it is drawn from.
    if (!texts && !this.failed.has(key))
      untracked(() => this.ask(slug).subscribe())
    return texts
  }
}
