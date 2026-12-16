import { KeptList } from './kept-list'

// The list's page as it was left for the daily puzzle, kept to be shown beside the puzzle while a
// finger drags the puzzle away. A page of the spec's own stands in for the shell's: a band, the
// search form with a list of forty rows in it, and a footer. The browser tests hold it on the built
// site (e2e/swipe-birdle.spec.ts: the list beside Birdle, and a phone that is turned).
describe('KeptList', () => {
  const ROWS = 40
  const PLACE = { y: 1500, cards: ROWS, filters: false }
  const LEFT = { search: '?habitat=wetland', place: PLACE }
  let root: HTMLElement
  let list: HTMLElement
  let layer: HTMLElement

  const rows = () => Array.from(list.querySelectorAll<HTMLElement>('.card-grid > *'))
  /** The app takes the list off the page, as it does when the puzzle is shown. */
  const takenOff = () => list.remove()

  beforeEach(() => {
    root = document.createElement('div')
    root.innerHTML = '<app-site-band><a class="door">Cards</a></app-site-band>'
      + '<app-search><div class="fieldrow"><input></div><div class="card-grid" style="padding: 20px 0 30px">'
      + Array.from({ length: ROWS }, (_, at) => `<div class="card-tile" style="height: 100px">card ${at + 1}</div>`).join('')
      + '</div></app-search><footer>the foot</footer>'
    // As the shell stands in its page: at the page's top, with no room around it.
    document.body.style.margin = '0'
    document.body.prepend(root)
    list = root.querySelector('app-search')
    layer = document.createElement('div')
    layer.style.cssText = 'position:fixed;top:0;left:0;width:300px;height:400px;overflow:hidden'
    document.body.append(layer)
    window.scrollTo(0, PLACE.y)
  })

  afterEach(() => {
    window.scrollTo(0, 0)
    root.remove()
    layer.remove()
    document.body.style.margin = ''
    document.documentElement.classList.remove('cdk-global-scrollblock')
    document.documentElement.lang = ''
  })

  describe('is kept', () => {
    it('for a list that is on the page and says where it stands', () => {
      expect(window.scrollY).withContext('the spec\'s page stands down its list').toBe(PLACE.y)

      expect(KeptList.of(document, root, PLACE)).not.toBeNull()
    })

    it('not where no list is on the page, where the list does not say where it stands, or behind a dialog that holds the page still', () => {
      expect(KeptList.of(document, root, null)).withContext('no place').toBeNull()

      document.documentElement.classList.add('cdk-global-scrollblock')
      expect(KeptList.of(document, root, PLACE)).withContext('a page that is held still').toBeNull()
      document.documentElement.classList.remove('cdk-global-scrollblock')

      list.remove()
      expect(KeptList.of(document, root, PLACE)).withContext('no list').toBeNull()
    })
  })

  describe('once the app has taken the list off the page', () => {
    it('holds the rows that stood near the window and none of the others, with their room as the list\'s own padding', () => {
      const before = rows().map(row => row.getBoundingClientRect())
      const near = before.map(box => box.bottom > -60 && box.top < window.innerHeight + 60)
      const grid = list.querySelector<HTMLElement>('.card-grid')
      const tall = grid.getBoundingClientRect().height
      const kept = KeptList.of(document, root, PLACE)
      const names = rows().filter((_, at) => near[at]).map(row => row.textContent)
      expect(names.length).withContext('some rows are near the window, and not all').toBeGreaterThan(0)
      expect(names.length).toBeLessThan(ROWS)

      takenOff()
      kept.settle(LEFT)

      expect(rows().map(row => row.textContent)).toEqual(names)
      // Shown again, the list is as tall as it was.
      kept.show(layer)
      expect(grid.getBoundingClientRect().height).toBeCloseTo(tall, 3)
    })

    it('is the list that the puzzle\'s entry keeps, and no other: another search, another place, more cards or other filters', () => {
      const kept = KeptList.of(document, root, PLACE)
      takenOff()
      kept.settle(LEFT)

      expect(kept.fits(LEFT)).toBe(true)
      expect(kept.fits({ ...LEFT, place: { ...PLACE } })).withContext('the same as other objects').toBe(true)
      expect(kept.fits(null)).withContext('an entry that keeps nothing').toBe(false)
      expect(kept.fits({ ...LEFT, search: '?habitat=forest' })).toBe(false)
      expect(kept.fits({ ...LEFT, place: null })).toBe(false)
      expect(kept.fits({ ...LEFT, place: { ...PLACE, y: 1501 } })).toBe(false)
      expect(kept.fits({ ...LEFT, place: { ...PLACE, cards: ROWS + 18 } })).toBe(false)
      expect(kept.fits({ ...LEFT, place: { ...PLACE, filters: true } })).toBe(false)
    })

    it('is not the entry\'s list where the entry was given another place than the one this list was read at', () => {
      const kept = KeptList.of(document, root, PLACE)
      takenOff()
      const other = { ...LEFT, place: { ...PLACE, y: 200 } }
      kept.settle(other)

      expect(kept.fits(other)).toBe(false)
    })

    it('is not used where nothing was noted of the puzzle\'s entry, in another language than the page had, or while the list is on the page', () => {
      const unsettled = KeptList.of(document, root, PLACE)
      expect(unsettled.fits(LEFT)).withContext('not settled').toBe(false)

      const kept = KeptList.of(document, root, PLACE)
      kept.settle(LEFT)
      expect(kept.fits(LEFT)).withContext('the list is still on the page').toBe(false)
      takenOff()
      expect(kept.fits(LEFT)).toBe(true)

      document.documentElement.lang = 'de'
      expect(kept.fits(LEFT)).withContext('the page says another language').toBe(false)
    })
  })

  describe('shown beside the puzzle', () => {
    it('is the list\'s own element between a copy of the band and a copy of the footer, at the place the list was left at', () => {
      const kept = KeptList.of(document, root, PLACE)
      takenOff()
      kept.settle(LEFT)

      kept.show(layer)

      const page = layer.querySelector<HTMLElement>(':scope > div')
      expect(Array.from(page.children).map(part => part.tagName.toLowerCase())).toEqual(['app-site-band', 'app-search', 'footer'])
      expect(page.children[1]).withContext('the list itself, moved and not copied').toBe(list)
      expect(page.children[0]).withContext('the band is a copy: the page keeps its own').not.toBe(root.querySelector('app-site-band'))
      expect(page.children[0].textContent).toBe('Cards')
      expect(page.children[2].textContent).toBe('the foot')
      expect(layer.scrollTop).withContext('where the layer stands down the list').toBe(PLACE.y)
      expect(root.querySelector('app-site-band')).withContext('the page\'s own band').not.toBeNull()
      expect(root.querySelector(':scope > footer')).not.toBeNull()
    })

    it('shows a row that stood in the window where it stood', () => {
      const first = rows().find(row => row.getBoundingClientRect().top >= 0)
      const stood = first.getBoundingClientRect().top
      const kept = KeptList.of(document, root, PLACE)
      takenOff()
      kept.settle(LEFT)

      kept.show(layer)

      expect(first.isConnected).toBe(true)
      expect(first.getBoundingClientRect().top).toBeCloseTo(stood, 3)
    })

    it('brings a copy of the page\'s style sheets as they were while the list was on the page', () => {
      const sheet = document.createElement('style')
      sheet.textContent = '.kept-list-spec { color: red }'
      document.head.append(sheet)
      const sheets = document.head.querySelectorAll('style').length
      const kept = KeptList.of(document, root, PLACE)
      // The app takes a part's style sheet out of the page with the part's last element.
      sheet.remove()
      takenOff()
      kept.settle(LEFT)

      kept.show(layer)

      expect(layer.querySelectorAll(':scope > style').length).toBe(sheets)
      expect(Array.from(layer.querySelectorAll(':scope > style')).some(one => one.textContent === '.kept-list-spec { color: red }')).toBe(true)
    })

    it('is taken out of the layer again whole, and shown again for the next drag', () => {
      const kept = KeptList.of(document, root, PLACE)
      takenOff()
      kept.settle(LEFT)
      kept.show(layer)

      kept.hide()
      expect(layer.childNodes.length).toBe(0)
      expect(list.isConnected).toBe(false)
      expect(kept.fits(LEFT)).toBe(true)

      const next = document.createElement('div')
      next.style.cssText = layer.style.cssText
      document.body.append(next)
      kept.show(next)
      expect(next.querySelector('app-search')).toBe(list)
      expect(next.scrollTop).toBe(PLACE.y)
      kept.hide()
      next.remove()
    })
  })
})
