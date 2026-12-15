import { ListLeft } from './browser-history'
import { AddressBar } from './view-address.service'

/**
 * The address bar for specs: a history of query strings with Back and Forward, each entry with what
 * it keeps of the list that was left for it. The real one would change the address of the page the
 * specs run in.
 */
export class FakeAddressBar implements AddressBar {
  entries: string[]
  /** What each entry keeps of the list that was left for it: an entry that is added keeps nothing. */
  kept: (ListLeft | null)[] = [null]
  index = 0
  /** Every write, in order: how it was written and what. */
  writes: ['push' | 'replace', string][] = []
  private listeners: (() => void)[] = []
  private shown: (() => void)[] = []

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
    this.put(search, how)
  }

  left(): ListLeft | null {
    return this.kept[this.index]
  }

  keep(left: ListLeft) {
    this.kept[this.index] = left
  }

  onBack(listener: () => void) {
    this.listeners.push(listener)
  }

  onShownAgain(listener: () => void) {
    this.shown.push(listener)
  }

  /** The browser shows the page again as it was left. */
  shownAgain() {
    this.shown.forEach(listener => listener())
  }

  back() {
    this.go(-1)
  }

  forward() {
    this.go(1)
  }

  /** What the router does on a navigation: an entry of its own, with nothing of the view in it. */
  routerWrites(search = '', how: 'push' | 'replace' = 'push') {
    this.put(search, how)
  }

  /**
   * A new entry after the one the bar is at, which ends the entries that lay ahead; or `search` in
   * place of that one, which keeps what it kept.
   */
  private put(search: string, how: 'push' | 'replace') {
    if (how === 'push') {
      this.entries = [...this.entries.slice(0, ++this.index), search]
      this.kept = [...this.kept.slice(0, this.index), null]
    } else
      this.entries[this.index] = search
  }

  private go(by: number) {
    this.index += by
    this.listeners.forEach(listener => listener())
  }
}
