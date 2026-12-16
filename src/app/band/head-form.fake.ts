import { DOORS_FROM, THIN_FROM } from './head-widths'

/** The observer the head's form watches its two lines with, in a spec's hands. */
export class LineWatcher {
  watched: Element[] = []

  constructor(private told: (entries: Partial<IntersectionObserverEntry>[]) => void) {
    LineWatcher.made.push(this)
  }

  static made: LineWatcher[] = []

  observe(element: Element) {
    this.watched.push(element)
  }

  disconnect() {
    this.watched = []
  }

  /** What the browser tells of lines in one call: each is in the window, or has left it at its top. */
  sees(...lines: [line: Element, left: boolean][]) {
    this.told(lines.map(([target, left]) =>
      ({ target, isIntersecting: !left, boundingClientRect: { top: left ? -1 : 4 } as DOMRectReadOnly })))
  }
}

/**
 * Stand-ins for what the head's form asks the browser (head-form.ts), for the specs of the band and
 * of the thin head: the window's width, as the two questions the form asks of it, and the observer
 * of its two lines. A spec says the width before the form is made, changes it under a form that
 * is there, and says what the lines' watcher sees. `restore()` hands the browser's own back.
 */
export function headStandIns(width = THIN_FROM - 1) {
  const ask = window.matchMedia
  const observer = window.IntersectionObserver
  const questions = [THIN_FROM, DOORS_FROM].map(from => ({
    from,
    media: `(min-width: ${from}px)`,
    matches: width >= from,
    listening: new Set<(now: MediaQueryListEvent) => void>(),
  }))
  window.matchMedia = (query: string) => {
    const question = questions.find(one => one.media === query)
    if (!question) return ask.call(window, query) as MediaQueryList
    return {
      get matches() { return question.matches },
      media: query,
      addEventListener: (_change: string, listener: (now: MediaQueryListEvent) => void) => question.listening.add(listener),
      removeEventListener: (_change: string, listener: (now: MediaQueryListEvent) => void) => question.listening.delete(listener),
    } as unknown as MediaQueryList
  }
  LineWatcher.made = []
  window.IntersectionObserver = LineWatcher as unknown as typeof IntersectionObserver
  return {
    /** The window becomes this wide: every question whose answer changes tells its listeners, as a browser does. */
    becomes(wide: number) {
      for (const question of questions) {
        const matches = wide >= question.from
        if (matches === question.matches) continue
        question.matches = matches
        question.listening.forEach(listener => listener({ matches, media: question.media } as MediaQueryListEvent))
      }
    },
    /** The watcher that watches lines now: the last one made that still has some. */
    watcher: () => LineWatcher.made.filter(watcher => watcher.watched.length).at(-1),
    watchers: () => LineWatcher.made,
    restore() {
      window.matchMedia = ask
      window.IntersectionObserver = observer
    },
  }
}
