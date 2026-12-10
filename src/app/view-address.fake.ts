import { AddressBar } from './view-address.service'

/**
 * The address bar for specs: a history of query strings with Back and Forward. The real one would
 * change the address of the page the specs run in.
 */
export class FakeAddressBar implements AddressBar {
  entries: string[]
  index = 0
  /** Every write, in order: how it was written and what. */
  writes: ['push' | 'replace', string][] = []
  private listeners: (() => void)[] = []
  private shown: (() => boolean)[] = []

  /** `at` is the page the address names when the page opens, as the router writes it. */
  constructor(search = '', private at = '/') {
    this.entries = [search]
  }

  path(): string {
    return this.at
  }

  search(): string {
    return this.entries[this.index]
  }

  write(search: string, how: 'push' | 'replace') {
    this.writes.push([how, search])
    if (how === 'push')
      this.entries = [...this.entries.slice(0, ++this.index), search]
    else
      this.entries[this.index] = search
  }

  onBack(listener: () => void) {
    this.listeners.push(listener)
  }

  onShownAgain(listener: () => boolean) {
    this.shown.push(listener)
  }

  /**
   * The browser shows the page again as it was left. Answers what a script that listens after the
   * site finds in the address bar at that moment, or null when the event did not reach it.
   */
  shownAgain(): string | null {
    return this.shown.every(listener => listener()) ? this.search() : null
  }

  back() {
    this.go(-1)
  }

  forward() {
    this.go(1)
  }

  /** What the router does on a navigation: an entry of its own, with nothing of the view in it. */
  routerWrites(search = '', how: 'push' | 'replace' = 'push') {
    if (how === 'push')
      this.entries = [...this.entries.slice(0, ++this.index), search]
    else
      this.entries[this.index] = search
  }

  private go(by: number) {
    this.index += by
    this.listeners.forEach(listener => listener())
  }
}
