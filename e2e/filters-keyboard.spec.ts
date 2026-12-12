import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect, tiles, pressesMissed, languageButton, filtersButton, filtersFrame, filtersOpen, showList } from './fixtures'
import { Group, group, groupSays, setChips, tile } from './filter-controls'
import { contrast } from './contrast'
import { QUESTION } from './count-lines'
import { THREE_STATES } from '../src/app/search/three-states'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { faults, row } from './search-row'

// The search row and the filters with the keyboard alone. These tests walk the form as a visitor
// without a mouse does: Tab to every control, in the order of the screen; Space and Enter on it, or
// a number typed into it; and the list's counts read before and after. Each walk is made twice, on
// a first visit, with the cookie question unanswered, and with the question answered.
//
// The search field stands in a row of its own, which stays at the window's top. Under it is the
// row of the button that shows and hides the filters and of "Reset", and under that the filters:
// beside the list in a window from 1080px wide (src/app/search/filters-beside.ts), where they are
// open when the page opens, and in the list's place in a narrower one, where they are closed then
// and take the keyboard when they open.
//
// The filters are groups, each under its heading, and every control of a group is a stop of Tab:
// a tile, which is a button with a picture and a word; a step, which is a button with a number;
// the two fields of a range, which a number is typed into, with the pills under them, each a
// button that fills both fields, and for the wingspan the button for the flightless birds. A tile,
// a step and a pill say whether they are on by `aria-pressed` and by their name, which ends ", on"
// while they are.
//
// The six counts of the list are on the tiles of the first two groups, at the head of the form at
// every width of window: the three kinds of card and the three habitats. They are the first stops
// inside the filters, and the walk holds each to standing there.
//
// The language picker's button stands among the filters, after the bonus cards field and before
// the expansions, and is a stop of the walk: these tests hold it to its place among the others and
// to showing the keyboard, and nothing else of it (e2e/language-picker.spec.ts and
// e2e/language-in-filters.spec.ts are the picker's own).
//
// The rulings switch and the "Bird display" list stand at the form's end, after the promo packs,
// for every visitor. The foot of the filters follows them: the button that shows the list again,
// where the filters stand in the list's place, and the form's Reset.
//
// A filter that is set has a chip under the row with the count of cards, at the head of the list's
// column: a button that takes the filter off. The list follows the filters in the order of the
// screen, and so do the chips, which are stops of Tab while they are drawn: they are not, as the
// list is not, while the open filters stand in the list's place.
//
// A control of three states (a food, a habitat's count) is held to saying its state and what the
// next press does, and to telling a press when it happens.

const VISITS = [
  { name: 'on a first visit, with the cookie question unanswered', answered: false },
  { name: 'with the cookie question answered', answered: true },
]

// Each list in the order of the screen.
const KINDS = ['birds', 'hummingbirds', 'bonus cards']
const HABITATS = ['forest birds', 'grassland birds', 'wetland birds']
const FOODS = ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild (food)', 'no-food']
const NESTS = ['bowl nest', 'cavity nest', 'ground nest', 'platform nest', 'wild nest', 'no nest']
const POWERS = ['brown', 'pink', 'white', 'teal', 'yellow'].map(colour => `${colour} power`)
const EGGS = ['0 eggs', '1 egg', '2 eggs', '3 eggs', '4 eggs', '5 eggs', '6 eggs']
const POINT_PILLS = [[0, 2], [3, 4], [5, 6], [7, 9]].map(([lo, hi]) => `Points ${lo} to ${hi}`)
const WINGSPAN_PILLS = [[0, 30], [31, 40], [41, 50], [51, 65], [66, 75], [76, 100], [101, 500]]
  .map(([lo, hi]) => `Wingspan ${lo} to ${hi} cm`)
const STAR = 'Wingspan printed as a star: flightless birds'
const COSTS = [0, 1, 2, 3].map(cost => `food cost ${cost}`)
const BEAKS = ['beak pointing left', 'beak pointing right', 'Beak direction: Neither']
const EXPANSIONS = ['Base game', 'European expansion', 'Oceania expansion', 'Asia', 'Americas expansion']
const PACKS = ['Additional Asian Avians', 'British Birds', 'Birds of Canada', 'Birds of Continental Europe',
  'Birds of New Zealand', 'Birds of U.S.A.'].map(name => `${name} promo pack`)
/**
 * Widths of window between a phone's and the one the filters come to stand beside the list at. The
 * counts used to stand in the search row from 706px of window and inside the filters below that,
 * and these are widths on either side of it: they stand at the head of the filters at each.
 */
const NARROW_END = [600, 660, 700, 705, 706, 720]

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/**
 * One of the six tiles that carry a count, by what it counts. Its name begins with its number,
 * whatever the number is, and ends ", on" while it is on; the one name without a number is a
 * habitat's whose birds are left out. A name that has lost its number is no such tile.
 */
const counting = (page: Page, of: string) =>
  page.locator('app-search .filters-form').getByRole('button', { name: new RegExp(`^(\\d+ ${of}(, on)?|${of} excluded)$`) })
/**
 * A step of a number, a pill of a range or the button for the flightless birds: a button of its
 * group, by what it is called. Its name ends ", on" while it is on.
 */
const pressed = (page: Page, of: Group, name: string) =>
  group(page, of).getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(, on)?$`) })
/** A field of a range, by its label: the lowest number, "From", or the highest, "To". */
const rangeField = (page: Page, of: 'points' | 'wingspan', label: 'From' | 'To') =>
  group(page, of).getByRole('textbox', { name: label, exact: true })
/** The cross of a range, which is there while a field of the range holds something. */
const rangeCross = (page: Page, of: 'points' | 'wingspan') => group(page, of).getByRole('button', { name: 'Clear', exact: true })
const rulings = (page: Page) => page.getByRole('switch', { name: /^\d+ Official rulings$/ })
/** The Fan Art Pack's switch, which the filters have only while the site has that filter. */
const fanArt = (page: Page) => page.getByRole('button', { name: /^Fan Art Pack \d+$/ })
const select = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })
const searchField = (page: Page) => page.getByRole('textbox', { name: 'Search birds and bonus cards' })
const bonusField = (page: Page) => select(page, 'Search birds by applicable bonus cards')
/** The "Bird display" list: its name is its label and, after it, the display that is chosen. */
const display = (page: Page) => page.getByRole('combobox', { name: /^Bird display( |$)/ })
/** The form's Reset, at the foot of the filters, and the one of the row under the search row, which is named by its word alone. */
const reset = (page: Page) => button(page, 'Reset all filters')
const rowReset = (page: Page) => button(page, 'Reset')
/** The button at the foot of the filters that shows the list again, where the filters stand in the list's place. */
const showCards = (page: Page) => page.getByRole('button', { name: /^Show \d+ cards?$/ })
/** The button that clears the search field, which is there while the field holds a text. */
const clearSearch = (page: Page) => page.locator('app-search .fieldrow').getByRole('button', { name: 'Clear', exact: true })
/** A chip of what is set, by what it says: its name is that and what a press does. */
const chip = (page: Page, says: string) =>
  page.getByRole('group', { name: 'What is set', exact: true }).getByRole('button', { name: `${says}. Remove.`, exact: true })
const question = (page: Page) => page.getByRole('region', { name: QUESTION })
/** What a press on a button of three states told a screen reader. */
const told = (page: Page) => page.locator('.three-state-told')

/** How a control says its state: the attribute, and the values it can have. `null` for one that has none to say. */
type State = [attribute: string, values: RegExp] | null
const PRESSED: State = ['aria-pressed', /^(true|false)$/]
const OPEN: State = ['aria-expanded', /^(true|false)$/]
/** A field of a range says whether what it holds is a number. */
const A_NUMBER: State = ['aria-invalid', /^(true|false)$/]

/** The search row, the row under it, the filters, and the list's column: where a control can be held to standing. */
const ROW = 'app-search .fieldrow'
const UNDER = 'app-search .found'
const FILTERS = 'app-search aside.filters'
const LIST = 'app-search section.results'

/** Whether the filters stand beside the list in this window, where they are open when the page opens, or in the list's place. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

type Control = { name: string, at: Locator, state: State, field?: boolean, within: string }

/**
 * Every control of the search row, of the row under it and of the open filters, in the order of the
 * screen, with the way it says its state and where it stands. The Fan Art Pack's switch is one of
 * them while the site has that filter (src/app/store/fan-art-filter.ts), and no test here names how
 * many controls there are: a build with the flag set is held to its own form by the same tests.
 *
 * `set` is what the chips of the filters that are set say, in their order: the chips stand at the
 * head of the list's column, which follows the filters, and are stops while they are drawn, which
 * they are not while the open filters stand in the list's place.
 *
 * The button that clears the search field and the cross of a range are not in the list: each is
 * there only while its field holds something, and the tests that type hold each to being the stop
 * after its field. The button that shows the list again is in it where the filters stand in the
 * list's place, which is where it is drawn. `field` is a field of Material's, whose ring goes
 * round the field's own box (its label, its value and the line under them) and not round the
 * input or the list that has the keyboard.
 */
function controls(page: Page, set: string[] = []): Control[] {
  const inFilters = (all: Omit<Control, 'within'>[]) => all.map(control => ({ ...control, within: FILTERS }))
  const tilesOf = (names: string[]) => names.map(name => ({ name, at: tile(page, name), state: PRESSED }))
  const buttonsOf = (of: Group, names: string[]) => names.map(name => ({ name, at: pressed(page, of, name), state: PRESSED }))
  const fieldsOf = (of: 'points' | 'wingspan') => (['From', 'To'] as const).map(label =>
    ({ name: `the field "${label}" of the ${of}`, at: rangeField(page, of, label), state: A_NUMBER }))
  return [
    { name: 'the search field', at: searchField(page), state: null, within: ROW },
    { name: 'the button that shows and hides the filters', at: filtersButton(page), state: OPEN, within: UNDER },
    { name: 'Reset, in the row under the search row', at: rowReset(page), state: null, within: UNDER },
    ...inFilters([
      ...[...KINDS, ...HABITATS].map(of => ({ name: `the count of ${of}`, at: counting(page, of), state: PRESSED })),
      ...tilesOf([...FOODS, ...NESTS, ...POWERS]),
      ...buttonsOf('eggs', EGGS),
      ...fieldsOf('points'),
      ...buttonsOf('points', POINT_PILLS),
      ...fieldsOf('wingspan'),
      ...buttonsOf('wingspan', [...WINGSPAN_PILLS, STAR]),
      ...buttonsOf('cost', COSTS),
      ...tilesOf(BEAKS),
      { name: 'the bonus cards field', at: bonusField(page), state: OPEN, field: true },
      { name: 'the language\'s button', at: languageButton(page), state: OPEN },
      ...tilesOf([...EXPANSIONS, ...PACKS]),
      { name: 'the rulings switch', at: rulings(page), state: ['aria-checked', /^(true|false)$/] as State },
      ...(FAN_ART_FILTER ? [{ name: 'the Fan Art Pack switch', at: fanArt(page), state: PRESSED }] : []),
      { name: 'the bird display', at: display(page), state: OPEN, field: true },
      ...(beside(page) ? [] : [{ name: 'the button that shows the list again', at: showCards(page), state: null }]),
      { name: 'Reset', at: reset(page), state: null },
    ]),
    ...set.map(says => ({ name: `the chip of ${says}`, at: chip(page, says), state: null, within: LIST })),
  ]
}

/** The page as a visit opens it, with the question answered beforehand or not. Nothing is pressed yet. */
async function visit(page: Page, baseURL: string, answered: boolean, at = './') {
  if (answered) await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  await page.goto(at)
  await expect(tiles(page).first()).toBeVisible()
  await expect(question(page)).toHaveCount(answered ? 0 : 1)
}

const focused = (target: Locator) => target.evaluate(el => el === document.activeElement)

/**
 * The bonus cards field opens its suggestions when the keyboard comes to it, and they hear a key only
 * once they are drawn: a Tab that comes sooner leaves them open behind the keyboard, over the buttons
 * under the field. So wherever the keyboard is on that field, the next key waits for them.
 */
async function suggestionsHear(page: Page) {
  const suggesting = page.locator('mat-form-field.long-field input:focus')
  if (await suggesting.count()) {
    await expect(suggesting, 'the keyboard is in the bonus cards field, whose suggestions open then: the next key waits for them')
      .toHaveAttribute('aria-expanded', 'true')
  }
}

/**
 * Tab, or Shift+Tab, until the keyboard is on `target`. No pointer and no script moves it. The
 * search row, the row under it and the filters hold some eighty stops between them.
 */
async function tabTo(page: Page, target: Locator, key: 'Tab' | 'Shift+Tab' = 'Tab') {
  for (let presses = 0; presses < 120 && !await focused(target); presses++) {
    await page.keyboard.press(key)
    await suggestionsHear(page)
  }
  await expect(target, `reached with ${key}`).toBeFocused()
}

/** The page has drawn what the last key changed: two frames, which its next pass comes before. */
const drawn = (page: Page) =>
  page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/**
 * The filters opened from the keyboard: Tab to their button, and Enter where they are closed. Beside
 * the list they are open when the page opens, and the keyboard stays on the button. In the list's
 * place they take the keyboard when they open: the next Tab is their first control.
 */
async function openWithKeys(page: Page) {
  await tabTo(page, filtersButton(page))
  if (!await filtersOpen(page)) await page.keyboard.press('Enter')
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(filtersFrame(page)).toBeVisible()
  await expect(beside(page) ? filtersButton(page) : filtersFrame(page), 'where the keyboard is with the filters open').toBeFocused()
  await drawn(page)
}

/**
 * What hides the control, or a part of it: the window's edge, the search row, which lies over the
 * page's top, the foot of the filters, which lies over their end, or the edge of the filters where
 * they scroll by themselves. Nothing where the control is whole and in sight.
 */
const hiddenBy = (at: Locator) => at.evaluate(el => {
  const box = el.getBoundingClientRect()
  const search = document.querySelector('app-search .fieldrow').getBoundingClientRect()
  const filters = document.querySelector('app-search aside.filters')
  const hides: string[] = []
  const wide = document.documentElement.clientWidth
  if (box.left < 0 || box.right > wide || box.top < 0 || box.bottom > innerHeight) hides.push('the window\'s edge')
  if (!el.closest('.fieldrow') && box.top < search.bottom - 0.5) hides.push('the search row')
  if (filters.contains(el)) {
    const [within, foot] = [filters.getBoundingClientRect(), filters.querySelector('.dock').getBoundingClientRect()]
    if (box.top < within.top - 0.5 || box.bottom > within.bottom + 0.5) hides.push('the edge of the filters')
    if (!el.closest('.dock') && box.bottom > foot.top + 0.5 && box.top < foot.bottom - 0.5) hides.push('the foot of the filters')
  }
  return hides
})

/** The counts of the list as the page shows them: the six on the tiles of the kinds and of the habitats, and the rulings switch's. */
const counts = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll('.stats-entry .tile-n, .rulings-toggle .switch-n')].map(each => parseInt(each.textContent, 10)))

/**
 * Tab from stop to stop of `stops`, with the keyboard on the first of them. Each is held to being
 * one control with a role and a name, to being the next stop, to showing the keyboard, to saying
 * its state and to standing where the list says. What comes back are the stops that were not whole
 * and in sight with the keyboard on them, with what hid each.
 */
async function walk(page: Page, stops: Control[]) {
  const hidden: string[] = []
  for (const [index, { name: what, at, state, within }] of stops.entries()) {
    if (index) {
      await suggestionsHear(page)
      await page.keyboard.press('Tab')
    }
    // Found by its role and its name, which is what a screen reader says of it.
    await expect(at, `${what} is one control, with a role and a name`).toHaveCount(1)
    await expect(at, `${what} is stop ${index + 1} of Tab`).toBeFocused()
    expect(await at.evaluate(el => el.matches(':focus-visible')), `${what} shows where the keyboard is`).toBe(true)
    if (state) await expect(at, `${what} says its state`).toHaveAttribute(state[0], state[1])
    expect(await at.evaluate((el, where) => !!el.closest(where), within), `${what} stands in ${within}`).toBe(true)
    // The browser brings a control that takes the keyboard into the window, inside the key's own
    // press. The search row and the foot of the filters stay in the window and lie over what
    // is under them: a control that is brought under one of them has the keyboard out of sight.
    const hides = await hiddenBy(at)
    if (hides.length) hidden.push(`${what}: ${hides.join(' and ')}`)
  }
  return hidden
}

/**
 * Presses `keys` one after the other on the control the keyboard is on. The list's counts have to
 * be other counts after the first, and the counts of before after the last, which leads the control
 * back to where it started.
 */
async function pressesChangeTheList(page: Page, keys: string[], what: string) {
  const before = await counts(page)
  expect(before.every(Number.isInteger), `${what}: the counts are numbers`).toBe(true)
  await page.keyboard.press(keys[0])
  await expect.poll(() => counts(page), `${what}: the list's counts after ${keys[0]}`).not.toEqual(before)
  for (const key of keys.slice(1)) await page.keyboard.press(key)
  await expect.poll(() => counts(page), `${what}: the list's counts after ${keys.join(', ')}`).toEqual(before)
}

/** Space first for one control and Enter first for the next, so that each key makes each step somewhere. */
const turns = (index: number, presses: number) =>
  Array.from({ length: presses }, (_, press) => (index + press) % 2 ? 'Enter' : 'Space')

for (const { name, answered } of VISITS) {
  test.describe(name, () => {
    test('Tab reaches every control of the search row, of the row under it and of the open filters, in the order of the screen, and each says what it is',
      async ({ page, baseURL }) => {
        await visit(page, baseURL, answered)
        await openWithKeys(page)

        const all = controls(page)
        // Back to the search field, the first of them: the keyboard is on the filters' button, or in
        // the filters that took the list's place.
        await tabTo(page, all[0].at, 'Shift+Tab')
        const hidden = await walk(page, all)
        // The form's Reset is the last: the next stop is outside the filters.
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => !!document.activeElement.closest('app-search aside.filters'))).toBe(false)
        expect(hidden, 'controls that were not whole and in sight with the keyboard on them, and what hid each').toEqual([])
      })

    // A filter that is set has a chip at the head of the list's column, under the row with the
    // count of cards. The list follows the filters in the order of the screen: where the filters
    // stand open beside the list the chips are the stops after the Reset at the filters' foot, and
    // where the filters are closed they are the stops after the Reset of the row. They are not
    // drawn, as the list is not, while the open filters stand in the list's place, where the head
    // of each group says what it has set. A chip that is pressed is gone with its filter, and the
    // keyboard goes to the chip that stands in its place, or with none left to the button that
    // shows the filters.
    test('Tab reaches a chip for each filter that is set, at the head of the list, and a chip that is pressed hands the keyboard on',
      async ({ page, baseURL }) => {
        await visit(page, baseURL, answered)
        await openWithKeys(page)
        const everything = await counts(page)

        await tabTo(page, tile(page, 'fish'))
        await page.keyboard.press('Space')
        await expect(tile(page, 'fish')).toHaveAttribute('aria-pressed', 'true')
        await tabTo(page, pressed(page, 'eggs', '2 eggs'))
        await page.keyboard.press('Enter')
        await expect(pressed(page, 'eggs', '2 eggs')).toHaveAttribute('aria-pressed', 'true')
        const set = ['fish', '2 eggs']
        await expect(setChips(page), 'a chip for each filter that is set').toHaveCount(set.length)

        if (!beside(page)) {
          // The filters stand in the list's place: the chips are in the page and not drawn. The
          // button at the foot of the filters shows the list again, and the chips with it.
          for (const each of await setChips(page).all()) await expect(each, 'a chip, with the filters in the list\'s place').toBeHidden()
          await tabTo(page, showCards(page))
          await page.keyboard.press('Enter')
          await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
          await expect(filtersButton(page)).toBeFocused()
        }
        // The stop before the first chip: the last control of the filters where they are open, and
        // the Reset of the row under the search row where they are closed.
        const all = controls(page, set)
        const chips = all.slice(-set.length)
        const before = all.find(({ name: what }) => what === (beside(page) ? 'Reset' : 'Reset, in the row under the search row'))
        await tabTo(page, before.at)
        expect(await walk(page, [before, ...chips]), 'stops that were not whole and in sight with the keyboard on them, and what hid each').toEqual([])
        // The keyboard is on the last chip. Each shows it by the ring of the form's own controls.
        await showsTheKeyboard(page, chips[1])
        await page.keyboard.press('Shift+Tab')
        await expect(chips[0].at).toBeFocused()
        await showsTheKeyboard(page, chips[0])
        // After the chips comes what stands under them.
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => !document.activeElement.closest('app-search .found, app-search aside.filters, app-search app-filter-chips')),
          'the stop after the chips is outside the row under the search row, the filters and the chips').toBe(true)

        await tabTo(page, chips[0].at, 'Shift+Tab')
        await page.keyboard.press('Enter')
        await expect(setChips(page), 'the chips after Enter on the first').toHaveCount(1)
        await expect(chips[1].at, 'the keyboard is on the chip that stands in its place').toBeFocused()
        await expect.poll(() => counts(page), 'the list without the first filter').not.toEqual(everything)
        await page.keyboard.press('Space')
        await expect(setChips(page), 'the chips after Space on the last').toHaveCount(0)
        await expect(filtersButton(page), 'the keyboard, with no chip left to take it').toBeFocused()
        await expect.poll(() => counts(page), 'the whole list again').toEqual(everything)
      })

    // The counts between a phone's width and a desk's. They are on the tiles of the first two
    // groups of the filters at every width: the kinds of card and, under them, the habitats. While
    // they stood in the search row from 600px, a part of each habitat's count was cut off at the
    // row's end in a window up to 671px wide, and a count that is a button is a stop of Tab whether
    // it can be seen or not. So at each of these widths every count Tab stops on is whole in the
    // window, nothing cuts it, a press at its middle is its own, and the search field stands where
    // it stood: a browser moves a row sideways when the keyboard comes to a control that the row
    // cuts off. A tile has no tooltip, so none can lie on the tile under it. Each look is still
    // taken again until the count rests.
    for (const width of NARROW_END) {
      test(`at ${width}px of window Tab comes to six counts at the head of the open filters, each whole in the window and taking a press at its middle`,
        async ({ page, baseURL, isMobile }) => {
          test.skip(isMobile, 'a window of this width is tried once, in the desktop project')
          await page.setViewportSize({ width, height: 800 })
          await visit(page, baseURL, answered)
          await openWithKeys(page)
          const sixCounts = controls(page).filter(({ name: what }) => what.startsWith('the count of '))
          expect(sixCounts.map(({ within }) => within), 'where the list says the six counts stand').toEqual(Array(6).fill(FILTERS))
          const fieldAt = () => searchField(page).evaluate(el => el.getBoundingClientRect().left)
          const stood = await fieldAt()

          // The counts are the stops after the two buttons of the row under the search row: the
          // three kinds of card in the first group of the filters, and the three habitats in the second.
          await tabTo(page, rowReset(page), 'Shift+Tab')
          for (const [index, { name: what, at }] of sixCounts.entries()) {
            await page.keyboard.press('Tab')
            await expect(at, `${what} is the next stop of Tab`).toBeFocused()
            const look = () => at.evaluate((el, within) => {
              const layout = document.documentElement.clientWidth
              const box = el.getBoundingClientRect()
              // What of its width is in sight: inside the window and inside every box above it that cuts off what reaches out of it.
              let [left, right] = [Math.max(box.left, 0), Math.min(box.right, layout)]
              for (let up = el.parentElement; up && up !== document.documentElement; up = up.parentElement) {
                if (getComputedStyle(up).overflowX === 'visible') continue
                const outer = up.getBoundingClientRect()
                left = Math.max(left, outer.left)
                right = Math.min(right, outer.right)
              }
              const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
              return {
                standsThere: !!el.closest(within),
                itsGroup: el.closest('section.fgroup')?.getAttribute('aria-labelledby'),
                showsTheKeyboard: el.matches(':focus-visible'),
                wholeInTheWindow: box.left >= 0 && box.right <= layout && box.top >= 0 && box.bottom <= innerHeight,
                cutOff: Math.round((box.width - Math.max(0, right - left)) * 100) / 100,
                pressAtItsMiddleIsItsOwn: !!hit && el.contains(hit),
                pageWiderThanItsWindow: document.documentElement.scrollWidth - layout,
              }
            }, FILTERS)
            await expect.poll(look, `${what}, with the keyboard on it`).toEqual({
              standsThere: true, itsGroup: index < KINDS.length ? 'fg-kind' : 'fg-habitat', showsTheKeyboard: true, wholeInTheWindow: true,
              cutOff: 0, pressAtItsMiddleIsItsOwn: true, pageWiderThanItsWindow: 0,
            })
            expect(await fieldAt(), `where the search field stands with the keyboard on ${what}`).toBe(stood)
          }
          // The search row and the counts as their own tests read them (search-row.ts), with the keyboard on the last count.
          await expect.poll(async () => faults(await row(page)), 'the search row and the counts').toEqual([])
          await page.keyboard.press('Tab')
          await expect(tile(page, FOODS[0]), 'the stop after the counts').toBeFocused()
        })
    }

    test('Space and Enter each take a kind of card out of the list and put it back', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      for (const [index, of] of KINDS.entries()) {
        const kind = tile(page, of)
        // In the list, a kind's name is its number, what it counts and that it is on.
        const inTheList = new RegExp(`^[1-9]\\d* ${of}, on$`)
        await tabTo(page, kind)
        await expect(kind).toHaveAttribute('aria-pressed', 'true')
        await expect(kind).toHaveAccessibleName(inTheList)
        const [first, second] = turns(index, 2)

        await page.keyboard.press(first)
        await expect(kind, `${of} after ${first}`).toHaveAttribute('aria-pressed', 'false')
        await expect(kind, `${of} are out of the list`).toHaveAccessibleName(`0 ${of}`)
        await expect(kind, 'the keyboard stays on the count').toBeFocused()
        // A press on a count is the count's: it does not show or hide the filters as well. (The counts
        // stood in the header of a panel that was a button itself, where it could.)
        await expect(filtersButton(page), `the filters after ${first} on ${of}`).toHaveAttribute('aria-expanded', 'true')

        await page.keyboard.press(second)
        await expect(kind, `${of} after ${second}`).toHaveAttribute('aria-pressed', 'true')
        await expect(kind, `${of} are in the list again`).toHaveAccessibleName(inTheList)
        await expect(filtersButton(page), `the filters after ${second} on ${of}`).toHaveAttribute('aria-expanded', 'true')
      }
    })

    test('a habitat\'s count goes through its three states by Space and by Enter, says each, and tells each press',
      async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      for (const [index, of] of HABITATS.entries()) {
        const habitat = tile(page, of)
        await tabTo(page, habitat)
        const everything = await counts(page)
        const keys = turns(index, 3)
        await expect(habitat).toHaveAttribute('aria-pressed', 'false')
        await expect(habitat).toHaveAccessibleName(new RegExp(`^\\d+ ${of}$`))
        await expect(habitat).toHaveAccessibleDescription(THREE_STATES[0])
        // Nothing is told before the first press of a visit.
        if (!index) await expect(told(page)).toHaveText('')

        await page.keyboard.press(keys[0])
        await expect(habitat, `${of}: only those birds`).toHaveAttribute('aria-pressed', 'true')
        await expect(habitat).toHaveAccessibleName(new RegExp(`^\\d+ ${of}, on$`))
        await expect(habitat).toHaveAccessibleDescription(THREE_STATES[1])
        await expect(told(page)).toHaveText(`${of}. ${THREE_STATES[1]}`)
        await expect.poll(() => counts(page), `${of}: the list is shorter`).not.toEqual(everything)
        const only = await counts(page)

        await page.keyboard.press(keys[1])
        await expect(habitat, `${of}: every bird but those`).toHaveAccessibleName(`${of} excluded`)
        await expect(habitat).toHaveAttribute('aria-pressed', 'true')
        await expect(habitat).toHaveAccessibleDescription(THREE_STATES[2])
        await expect(told(page)).toHaveText(`${of} excluded. ${THREE_STATES[2]}`)
        expect(await counts(page), `${of}: another list than with only those birds`).not.toEqual(only)

        await page.keyboard.press(keys[2])
        await expect(habitat, `${of}: no filter`).toHaveAttribute('aria-pressed', 'false')
        await expect(habitat).toHaveAccessibleName(new RegExp(`^\\d+ ${of}$`))
        await expect(habitat).toHaveAccessibleDescription(THREE_STATES[0])
        await expect(told(page)).toHaveText(`${of}. ${THREE_STATES[0]}`)
        await expect.poll(() => counts(page), `${of}: the whole list again`).toEqual(everything)
        await expect(habitat, 'the keyboard stays on the count').toBeFocused()
      }
    })

    test('a food goes through its three states by Space and by Enter, says each, and tells each press', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      for (const [index, name] of FOODS.entries()) {
        const food = tile(page, name)
        await tabTo(page, food)
        const everything = await counts(page)
        const keys = turns(index, 3)
        await expect(food).toHaveAttribute('aria-pressed', 'false')
        await expect(food).toHaveAccessibleName(name)
        await expect(food).toHaveAccessibleDescription(THREE_STATES[0])

        await page.keyboard.press(keys[0])
        await expect(food, `${name}: must have it`).toHaveAttribute('aria-pressed', 'true')
        await expect(food).toHaveAccessibleName(`${name}, on`)
        await expect(food).toHaveAccessibleDescription(THREE_STATES[1])
        await expect(told(page)).toHaveText(`${name}. ${THREE_STATES[1]}`)
        await expect.poll(() => counts(page), `${name}: the list is shorter`).not.toEqual(everything)
        const only = await counts(page)

        await page.keyboard.press(keys[1])
        await expect(food, `${name}: must not have it`).toHaveAccessibleName(`${name} excluded`)
        await expect(food).toHaveAttribute('aria-pressed', 'true')
        await expect(food).toHaveAccessibleDescription(THREE_STATES[2])
        await expect(food, 'the keyboard stays on the food').toBeFocused()
        await expect(told(page)).toHaveText(`${name} excluded. ${THREE_STATES[2]}`)
        await expect.poll(() => counts(page), `${name}: another list than with it`).not.toEqual(only)

        await page.keyboard.press(keys[2])
        await expect(food, `${name}: does not matter`).toHaveAttribute('aria-pressed', 'false')
        await expect(food).toHaveAccessibleName(name)
        await expect(food).toHaveAccessibleDescription(THREE_STATES[0])
        await expect(told(page)).toHaveText(`${name}. ${THREE_STATES[0]}`)
        await expect.poll(() => counts(page), `${name}: the whole list again`).toEqual(everything)
      }
      // What a press told is true until the form changes in another way.
      await tabTo(page, tile(page, 'bowl nest'))
      await page.keyboard.press('Space')
      await expect(told(page)).toHaveText('')

      // And until Back or Forward puts another view into the form: the line would go on saying a
      // press that was just undone.
      const food = FOODS[0]
      await tabTo(page, tile(page, food), 'Shift+Tab')
      await page.keyboard.press('Space')
      await expect(told(page)).toHaveText(`${food}. ${THREE_STATES[1]}`)
      await page.goBack()
      await expect(tile(page, food), 'Back undid the press').toHaveAttribute('aria-pressed', 'false')
      await expect(told(page), 'after Back').toHaveText('')
      await page.goForward()
      await expect(tile(page, food), 'Forward made it again').toHaveAttribute('aria-pressed', 'true')
      await expect(told(page), 'after Forward').toHaveText('')
    })

    // In these groups the first press keeps what was pressed and the second, on the same tile, shows everything again.
    for (const [row, names] of [['power colours', POWERS], ['nests', NESTS]] as const) {
      test(`Space and Enter each press every button of the ${row}`, async ({ page, baseURL }) => {
        await visit(page, baseURL, answered)
        await openWithKeys(page)

        for (const [index, pick] of names.entries()) {
          await tabTo(page, tile(page, pick))
          await pressesChangeTheList(page, turns(index, 2), pick)
          await expect(tile(page, pick)).toBeFocused()
        }
      })
    }

    test('Space and Enter each press the beaks and every promo pack', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      // A beak points left, right or neither way: each tile keeps its birds, and pressed again shows every bird.
      const everything = await counts(page)
      for (const [index, beak] of BEAKS.entries()) {
        await tabTo(page, tile(page, beak))
        await pressesChangeTheList(page, turns(index, 2), beak)
        await expect(tile(page, beak)).toBeFocused()
      }
      // Never two of them: a beak that is pressed while another is on takes its place.
      const [left, right] = BEAKS.map(beak => tile(page, beak))
      await tabTo(page, left, 'Shift+Tab')
      await page.keyboard.press('Space')
      await expect(left).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(() => counts(page), 'the birds that face left').not.toEqual(everything)
      const facingLeft = await counts(page)
      await tabTo(page, right)
      await page.keyboard.press('Enter')
      await expect(right).toHaveAttribute('aria-pressed', 'true')
      await expect(left, 'the beak that was on').toHaveAttribute('aria-pressed', 'false')
      await expect.poll(() => counts(page), 'the birds that face right').not.toEqual(facingLeft)
      expect(await counts(page), 'the birds that face right are not every bird').not.toEqual(everything)
      await page.keyboard.press('Space')
      await expect(right).toHaveAttribute('aria-pressed', 'false')
      await expect.poll(() => counts(page), 'no beak on: the whole list again').toEqual(everything)

      for (const [index, pack] of PACKS.entries()) {
        await tabTo(page, tile(page, pack))
        await pressesChangeTheList(page, turns(index, 2), pack)
      }
    })

    // The eggs and the food cost are a button a number. The first press keeps the number that was
    // pressed, and the second, on the same step, shows every number again.
    test('Space and Enter each press every step of the eggs and of the food cost', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)
      const everything = await counts(page)

      for (const [of, names] of [['eggs', EGGS], ['cost', COSTS]] as const) {
        for (const [index, name] of names.entries()) {
          const step = pressed(page, of, name)
          const [first, second] = turns(index, 2)
          await tabTo(page, step)
          await expect(step).toHaveAttribute('aria-pressed', 'false')

          await page.keyboard.press(first)
          await expect(step, `${name} after ${first}`).toHaveAttribute('aria-pressed', 'true')
          await expect(step).toHaveAccessibleName(`${name}, on`)
          await expect.poll(() => counts(page), `${name}: the list is shorter`).not.toEqual(everything)

          await page.keyboard.press(second)
          await expect(step, `${name} after ${second}`).toHaveAttribute('aria-pressed', 'false')
          await expect(step).toHaveAccessibleName(name)
          await expect.poll(() => counts(page), `${name}: the whole list again`).toEqual(everything)
          await expect(step, 'the keyboard stays on the step').toBeFocused()
        }
      }
    })

    // The points and the wingspan are two fields each, the lowest number and the highest, with the
    // ranges the cards hold as pills under them. A number that is typed narrows the list as it is
    // typed, and taken out again it leaves that end open. The cross of a range is there while a
    // field holds something: it is the stop after the second field, empties both, and hands the
    // keyboard to the first. A pill fills both fields, and pressed again empties them. The star
    // shows the flightless birds alone, and pressed again every bird.
    test('the keyboard types a number into each field of the points and of the wingspan, takes it away again, and presses every pill and the star',
      async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)
      const everything = await counts(page)

      for (const [of, low, high, pills] of [
        ['points', '5', '2', POINT_PILLS],
        ['wingspan', '99', '9', [...WINGSPAN_PILLS, STAR]],
      ] as const) {
        const cross = rangeCross(page, of)
        for (const [label, typed] of [['From', low], ['To', high]] as const) {
          const field = rangeField(page, of, label)
          await tabTo(page, field)
          await page.keyboard.type(typed)
          await expect(field).toHaveValue(typed)
          await expect.poll(() => counts(page), `${of}, ${label} ${typed}: the list is shorter`).not.toEqual(everything)
          await expect(cross, 'the cross of the range, with a number in a field').toBeVisible()
          for (let letter = 0; letter < typed.length; letter++) await page.keyboard.press('Backspace')
          await expect(field).toHaveValue('')
          await expect.poll(() => counts(page), `${of}, ${label} emptied: the whole list again`).toEqual(everything)
          await expect(cross, 'the cross goes with what the fields held').toHaveCount(0)
          await expect(field, 'the keyboard stays in the field').toBeFocused()
        }

        // The keyboard is in the second field. The cross is drawn in the pass after the number was
        // typed, and Tab waits for it: sooner, the keyboard goes past where the cross will stand.
        await page.keyboard.type(high)
        await expect.poll(() => counts(page), `${of}, To ${high}: the list is shorter`).not.toEqual(everything)
        await expect(cross).toBeVisible()
        await page.keyboard.press('Tab')
        await expect(cross, 'the cross is the stop after the second field').toBeFocused()
        await page.keyboard.press(of === 'points' ? 'Enter' : 'Space')
        await expect(rangeField(page, of, 'To')).toHaveValue('')
        await expect.poll(() => counts(page), `${of}, after the cross: the whole list again`).toEqual(everything)
        await expect(cross).toHaveCount(0)
        await expect(rangeField(page, of, 'From'), 'the keyboard after the cross').toBeFocused()

        for (const [index, name] of pills.entries()) {
          const pill = pressed(page, of, name)
          const [first, second] = turns(index, 2)
          await tabTo(page, pill)
          await expect(pill).toHaveAttribute('aria-pressed', 'false')

          await page.keyboard.press(first)
          await expect(pill, `${name} after ${first}`).toHaveAttribute('aria-pressed', 'true')
          await expect(pill).toHaveAccessibleName(`${name}, on`)
          await expect.poll(() => counts(page), `${name}: the list is shorter`).not.toEqual(everything)

          await page.keyboard.press(second)
          await expect(pill, `${name} after ${second}`).toHaveAttribute('aria-pressed', 'false')
          await expect(pill).toHaveAccessibleName(name)
          await expect.poll(() => counts(page), `${name}: the whole list again`).toEqual(everything)
          await expect(pill, 'the keyboard stays on the pill').toBeFocused()
        }
        for (const label of ['From', 'To'] as const) await expect(rangeField(page, of, label), 'the fields after the pills').toHaveValue('')
      }
    })

    test('Space and Enter each switch the rulings on and off', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      await tabTo(page, rulings(page))
      await expect(rulings(page)).toHaveAttribute('aria-checked', 'false')
      await expect(rulings(page)).toHaveAccessibleName('0 Official rulings')
      await expect(rulings(page)).toHaveAccessibleDescription('Show official rulings')
      // Beside the filters the list shows the rulings as they come. Where the filters stand in the
      // list's place the list is not drawn meanwhile: the rulings are in it, and are seen once the
      // list is shown again.
      const inTheList = page.locator('app-ruling-card').first()
      for (const key of ['Space', 'Enter']) {
        await page.keyboard.press(key)
        await expect(rulings(page), `on after ${key}`).toHaveAttribute('aria-checked', 'true')
        await expect(rulings(page)).not.toHaveAccessibleName('0 Official rulings')
        await expect(rulings(page)).toHaveAccessibleDescription('Hide official rulings')
        if (beside(page)) await expect(inTheList).toBeVisible()
        else await expect(inTheList).toBeAttached()
        await page.keyboard.press(key)
        await expect(rulings(page), `off after ${key} again`).toHaveAttribute('aria-checked', 'false')
        await expect(page.locator('app-ruling-card')).toHaveCount(0)
        await expect(rulings(page)).toBeFocused()
      }
      if (!beside(page)) {
        // Switched on, and the list shown again by the button at the foot of the filters: the rulings head it.
        await page.keyboard.press('Space')
        await expect(rulings(page)).toHaveAttribute('aria-checked', 'true')
        await tabTo(page, showCards(page))
        await page.keyboard.press('Enter')
        await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
        await expect(inTheList).toBeVisible()
        // The keyboard is back on the button that opened the filters.
        await expect(filtersButton(page)).toBeFocused()
      }
    })

    test('a key that is held presses a count, a step, a pill and the rulings switch once', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)
      // A browser sends a key that is held again and again, and clicks a button at every Enter it is
      // sent. Twice here, the second of which says that it is a repeat: two clicks would put a count,
      // a step, a pill or the switch back where it was, and take a habitat a state too far.
      const hold = async (key: string) => {
        for (let sent = 0; sent < 2; sent++) await page.keyboard.down(key)
        await page.keyboard.up(key)
      }

      await tabTo(page, tile(page, 'birds'))
      await hold('Enter')
      await expect(tile(page, 'birds')).toHaveAttribute('aria-pressed', 'false')
      await hold('Space')
      await expect(tile(page, 'birds')).toHaveAttribute('aria-pressed', 'true')

      await tabTo(page, tile(page, 'wetland birds'))
      await hold('Enter')
      await expect(tile(page, 'wetland birds')).toHaveAccessibleDescription(THREE_STATES[1])

      const step = pressed(page, 'eggs', '2 eggs')
      await tabTo(page, step)
      await hold('Enter')
      await expect(step).toHaveAttribute('aria-pressed', 'true')
      await hold('Space')
      await expect(step).toHaveAttribute('aria-pressed', 'false')

      const pill = pressed(page, 'points', POINT_PILLS[1])
      await tabTo(page, pill)
      await hold('Enter')
      await expect(pill).toHaveAttribute('aria-pressed', 'true')

      await tabTo(page, rulings(page))
      await hold('Enter')
      await expect(rulings(page)).toHaveAttribute('aria-checked', 'true')
    })

    test('Space and Enter each switch every expansion off and on, and the keyboard opens the list of bird displays', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      // The expansions are tiles, each a switch that is on from the start. The tile the keyboard is
      // on has the ring of the form's own controls, and a press shows or hides nothing else.
      const everything = await counts(page)
      for (const [index, name] of EXPANSIONS.entries()) {
        const expansion = tile(page, name)
        const [first, second] = turns(index, 2)
        await tabTo(page, expansion)
        await expect(expansion).toHaveAttribute('aria-pressed', 'true')
        await expect(expansion).toHaveAccessibleName(`${name}, on`)
        expect(await ringAround(expansion), `the ring on ${name}, with the keyboard on it`).toEqual(RING)

        await page.keyboard.press(first)
        await expect(expansion, `${name} after ${first}`).toHaveAttribute('aria-pressed', 'false')
        await expect(expansion).toHaveAccessibleName(name)
        await expect.poll(() => counts(page), `the list without ${name}`).not.toEqual(everything)

        await page.keyboard.press(second)
        await expect(expansion, `${name} after ${second}`).toHaveAttribute('aria-pressed', 'true')
        await expect.poll(() => counts(page), `the list with ${name} again`).toEqual(everything)
        await expect(expansion, 'the keyboard stays on the tile').toBeFocused()
        await expect(filtersButton(page), `the filters after ${name}`).toHaveAttribute('aria-expanded', 'true')
      }

      // The "Bird display" list is a list of the form. It opens on the display that is chosen, the
      // ring is on the option the keyboard is on and goes with the arrows, and Escape puts the list
      // away with nothing chosen.
      const displays = display(page)
      await tabTo(page, displays)
      const chosen = (await displays.innerText()).trim()
      await page.keyboard.press('Enter')
      await expect(displays).toHaveAttribute('aria-expanded', 'true')
      const offered = await page.getByRole('option').allInnerTexts()
      expect(offered.length, 'the displays the list offers').toBeGreaterThan(1)
      await expect.poll(() => ringedOptions(page), 'the display the list opens on').toEqual([chosen])
      const up = offered.indexOf(chosen) > 0
      await page.keyboard.press(up ? 'ArrowUp' : 'ArrowDown')
      const next = offered[offered.indexOf(chosen) + (up ? -1 : 1)]
      await expect.poll(() => ringedOptions(page), 'one arrow further').toEqual([next])
      await page.keyboard.press(up ? 'ArrowDown' : 'ArrowUp')
      await expect.poll(() => ringedOptions(page), 'and back').toEqual([chosen])
      await page.keyboard.press('Escape')
      await expect(displays).toHaveAttribute('aria-expanded', 'false')
      await expect(displays).toBeFocused()
      await expect(displays, 'the display after Escape').toHaveText(chosen)
      // Escape put the list away and nothing else: the filters are still open.
      await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true')
    })

    test('the keyboard types a search and a bonus card, takes each away again, and shows and hides the filters',
      async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      // The filters' button: Enter and Space each press it. Beside the list the filters are open
      // when the page opens, and in the list's place closed.
      const toggle = filtersButton(page)
      const opened = beside(page)
      await tabTo(page, toggle)
      await expect(toggle).toHaveAttribute('aria-expanded', String(opened))
      await expect(toggle).toHaveAccessibleName(opened ? 'Hide filters' : 'Filters')
      await page.keyboard.press('Enter')
      await expect(toggle).toHaveAttribute('aria-expanded', String(!opened))
      await expect(toggle).toHaveAccessibleName(opened ? 'Filters' : 'Hide filters')
      // Filters that open in the list's place take the keyboard, and Shift+Tab leads back to their button.
      if (!opened) await expect(filtersFrame(page)).toBeFocused()
      await tabTo(page, toggle, 'Shift+Tab')
      await page.keyboard.press('Space')
      await expect(toggle).toHaveAttribute('aria-expanded', String(opened))
      await expect(toggle, 'the keyboard stays on the button that was pressed').toBeFocused()
      await openWithKeys(page)

      const everything = await counts(page)
      await tabTo(page, searchField(page), 'Shift+Tab')
      await page.keyboard.type('heron')
      await expect.poll(() => counts(page), 'the herons').not.toEqual(everything)
      // The cross that clears the field is the next stop.
      await page.keyboard.press('Tab')
      await expect(clearSearch(page)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(searchField(page)).toHaveValue('')
      await expect.poll(() => counts(page), 'the whole list again').toEqual(everything)
      await expect(toggle, 'the cross did not hide the filters').toHaveAttribute('aria-expanded', 'true')
      // The cross is gone with the text, and the keyboard is in the field it cleared.
      await expect(clearSearch(page)).toHaveCount(0)
      await expect(searchField(page), 'the keyboard after the cross').toBeFocused()

      await tabTo(page, bonusField(page))
      // The suggestions open with the keyboard on the first, and it has the ring.
      await expect(bonusField(page)).toHaveAttribute('aria-expanded', 'true')
      await expect.poll(async () => (await ringedOptions(page)).length, 'the suggestion the keyboard is on, of all the bonus cards').toBe(1)
      await page.keyboard.type('Anatom')
      await expect(page.getByRole('option')).toHaveCount(1)
      await expect.poll(() => ringedOptions(page), 'the one suggestion that is left').toEqual(['Anatomist'])
      await page.keyboard.press('Enter')
      const chosen = page.locator('mat-chip-row', { hasText: 'Anatomist' })
      await expect(chosen).toHaveCount(1)
      await expect.poll(() => counts(page), 'the birds of that bonus card').not.toEqual(everything)
      // The chosen card is the stop before the field, and its cross is one arrow further: it is named "Remove".
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('ArrowRight')
      await expect(chosen.getByRole('button', { name: 'Remove', exact: true })).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(chosen).toHaveCount(0)
      await expect.poll(() => counts(page), 'the whole list again').toEqual(everything)

      // The field's own cross takes a chosen card and what is typed away at once. It is gone with
      // them, and the keyboard is back in the field: with a chosen card it was left on nothing.
      await tabTo(page, bonusField(page))
      await page.keyboard.type('Anatom')
      await expect(page.getByRole('option')).toHaveCount(1)
      await page.keyboard.press('Enter')
      await expect(chosen).toHaveCount(1)
      const cross = page.locator('mat-form-field.long-field').getByRole('button', { name: 'Clear', exact: true })
      await tabTo(page, cross)
      await page.keyboard.press('Space')
      await expect(chosen).toHaveCount(0)
      await expect(cross).toHaveCount(0)
      await expect.poll(() => counts(page), 'the whole list once more').toEqual(everything)
      await expect(bonusField(page), 'the keyboard after the cross').toBeFocused()
    })

    // A browser clicks a button when Enter goes down. The cross is gone with what it cleared and the
    // keyboard is in the field, whose suggestions are open with the first card marked, while the key
    // is still down: in the field Enter chooses the marked card. So an Enter that pressed the cross
    // chooses nothing while it is held. With only a text typed it is Material's field that takes the
    // keyboard, and the same holds.
    for (const [held, card, text] of [
      ['a chosen card', 'Photographer', ''],
      ['a chosen card and a text beside it', 'Photographer', 'bird'],
      ['only a text', '', 'bird'],
    ]) {
      test(`an Enter that is held on the cross of the bonus cards field chooses no bonus card: the field held ${held}`,
        async ({ page, baseURL }) => {
        await visit(page, baseURL, answered)
        await openWithKeys(page)
        const everything = await counts(page)
        const field = page.locator('mat-form-field.long-field')
        const cross = field.getByRole('button', { name: 'Clear', exact: true })
        const chosen = field.locator('mat-chip-row')
        const entries = () => page.evaluate(() => history.length)

        await tabTo(page, bonusField(page))
        if (card) {
          await page.keyboard.type(card.slice(0, 7))
          await expect(page.getByRole('option')).toHaveCount(1)
          // Enter chooses the marked card, and the one suggestion is marked a moment after it is drawn.
          await expect(page.locator('mat-option.mat-mdc-option-active')).toHaveCount(1)
          await page.keyboard.press('Enter')
          await expect(chosen).toHaveText(new RegExp(card))
          await expect(page).toHaveURL(/[?&]bonus=\d+/)
        }
        if (text) {
          await page.keyboard.type(text)
          await expect(bonusField(page)).toHaveValue(text)
        }
        // The cross is the next stop. It is drawn in the pass after the card was chosen or the text typed,
        // and Tab waits for it: sooner, the keyboard goes past where the cross will stand.
        await expect(cross).toBeVisible()
        await page.keyboard.press('Tab')
        await expect(cross).toBeFocused()
        const before = await entries()

        // Enter goes down, and the browser clicks the cross.
        await page.keyboard.down('Enter')
        await expect(cross).toHaveCount(0)
        await expect(chosen).toHaveCount(0)
        await expect(bonusField(page)).toHaveValue('')
        // The key repeats when the keyboard is in the field, with the first suggestion marked.
        await expect(bonusField(page), 'the keyboard after the cross').toBeFocused()
        await expect(bonusField(page)).toHaveAttribute('aria-expanded', 'true')
        await expect.poll(async () => (await ringedOptions(page)).length, 'the suggestion the keyboard is on').toBe(1)
        for (let sent = 0; sent < 3; sent++) await page.keyboard.down('Enter')
        await page.keyboard.up('Enter')

        await expect(chosen, 'the chosen cards after the held Enter').toHaveCount(0)
        expect(new URL(page.url()).searchParams.has('bonus'), `a bonus card in the address: ${page.url()}`).toBe(false)
        // What one press makes: a card that is taken away is a step of the history, a text is none.
        expect(await entries() - before, 'entries of the history since the press').toBe(card ? 1 : 0)
        await expect.poll(() => counts(page), 'the whole list').toEqual(everything)
        await expect(bonusField(page), 'the suggestions are still open').toHaveAttribute('aria-expanded', 'true')

        // Enter was let go: the next one is a press of its own, and chooses the marked card.
        await page.keyboard.press('Enter')
        await expect(chosen).toHaveCount(1)
        await expect(page).toHaveURL(/[?&]bonus=\d+/)
      })
    }

    // A filter that a group has set has a chip at the head of the list, and a press on the chip
    // takes the filter off, whichever group it is of. The list follows the filters, so beside the
    // list the chip is the stop after the Reset at the filters' foot. The chip is not drawn while
    // the filters stand in the list's place: there the button at the foot of the filters shows the
    // list first, and the chip is the stop after the Reset of the row under the search row.
    // One test a group, and one for Reset: Tab goes through the whole form on its way from a tile to its chip.
    // The first tile of a group, what the head of the group says with that tile on, and what its chip says.
    const SET: [first: string, of: Group, head: string, says: string][] = [
      ['brown power', 'power', 'brown power', 'brown power'],
      ['invertebrate', 'food', 'invertebrate', 'invertebrate'],
      ['bowl nest', 'nest', 'bowl nest', 'bowl nest'],
      ['beak pointing left', 'beak', 'left', 'beak facing left'],
    ]
    for (const [index, [first, of, head, says]] of SET.entries()) {
      test(`the keyboard reaches the chip of what a group has set, which puts the list back: ${first}`, async ({ page, baseURL }) => {
        await visit(page, baseURL, answered)
        await openWithKeys(page)
        const everything = await counts(page)

        await tabTo(page, tile(page, first))
        await page.keyboard.press('Space')
        await expect(tile(page, first)).toHaveAttribute('aria-pressed', 'true')
        await expect.poll(() => counts(page), `${first}: the list is shorter`).not.toEqual(everything)
        await expect(groupSays(page, of), `what the head of the group says, with ${first} on`).toHaveText(head)
        if (!beside(page)) {
          await tabTo(page, showCards(page))
          await page.keyboard.press('Enter')
          await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false')
          await expect(filtersButton(page)).toBeFocused()
        }
        await tabTo(page, beside(page) ? reset(page) : rowReset(page))
        await page.keyboard.press('Tab')
        await expect(chip(page, says), `the chip of ${first} is the stop after Reset`).toBeFocused()
        await page.keyboard.press(index % 2 ? 'Space' : 'Enter')
        await expect.poll(() => counts(page), `the chip of ${first}: the whole list again`).toEqual(everything)
        // The chip is gone with the filter, and with no chip left the keyboard is on the button that shows the filters.
        await expect(setChips(page)).toHaveCount(0)
        await expect(filtersButton(page)).toBeFocused()
        if (!beside(page)) await openWithKeys(page)
        await expect(tile(page, first), `${first} after its chip was pressed`).toHaveAttribute('aria-pressed', 'false')
        await expect(groupSays(page, of), `what the head of the group says, with ${first} off`).toHaveText('any')
      })
    }

    test('the keyboard reaches the Reset at the foot of the filters, which puts the list back and keeps the keyboard', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)
      const everything = await counts(page)

      for (const [index, key] of ['Enter', 'Space'].entries()) {
        await tabTo(page, tile(page, 'beak pointing left'), index ? 'Shift+Tab' : 'Tab')
        await page.keyboard.press('Space')
        await expect.poll(() => counts(page), 'a beak: the list is shorter').not.toEqual(everything)
        await tabTo(page, reset(page))
        await page.keyboard.press(key)
        await expect.poll(() => counts(page), `Reset by ${key}: the whole list again`).toEqual(everything)
        await expect(reset(page)).toBeFocused()
      }
    })

    // The Reset of the row under the search row does the same from above the filters. It stands
    // before them, so Tab goes on from it to the counts, the foods and the groups after them.
    test('the keyboard reaches the Reset of the row under the search row, which puts the list back and keeps the keyboard', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)
      const everything = await counts(page)

      for (const key of ['Space', 'Enter']) {
        await tabTo(page, tile(page, 'brown power'))
        await page.keyboard.press('Space')
        await expect(tile(page, 'brown power')).toHaveAttribute('aria-pressed', 'true')
        await expect.poll(() => counts(page), 'a power colour: the list is shorter').not.toEqual(everything)
        await tabTo(page, rowReset(page), 'Shift+Tab')
        await page.keyboard.press(key)
        await expect.poll(() => counts(page), `Reset of the row by ${key}: the whole list again`).toEqual(everything)
        await expect(rowReset(page)).toBeFocused()
        // Nothing is set any more: the tile is off, the head of its group says so, and no chip is left.
        await expect(tile(page, 'brown power'), 'the tile of the power colour').toHaveAttribute('aria-pressed', 'false')
        await expect(groupSays(page, 'power'), 'what the head of the power colours says').toHaveText('any')
        await expect(setChips(page), 'the chips of what is set').toHaveCount(0)
      }
    })

    // The ring is read from the pixels: a picture of the control with the keyboard on it and one
    // without, and the pixels that differ between the two by 3 to 1 or more. What lay there before
    // is what lies around the ring. A control with a ring has such pixels on all four sides of its
    // middle, two or more deep, and enough of them for a line around seven tenths of its box. The
    // bonus cards field and the "Bird display" list are fields of Material's: each keeps the line
    // Material draws under it and has the ring round the field's own box, which holds its label,
    // its value and that line. The search field and the fields of a range are no fields of
    // Material's: each has a ring, the search field's inside its edge.
    // Three tests, so that none is long: the search field to the power colours, the eggs to the
    // beaks, and the bonus cards field to Reset, which is the last control however many the form has.
    for (const [part, from, to] of [
      ['from the search field to the power colours', 'the search field', EGGS[0]],
      ['from the eggs to the beaks', EGGS[0], 'the bonus cards field'],
      ['from the bonus cards field to Reset', 'the bonus cards field', null],
    ] as const) {
      test(`every control ${part} shows where the keyboard is, by a ring that is 3 to 1 against what was there`,
        async ({ page, baseURL }) => {
          await visit(page, baseURL, answered)
          await openWithKeys(page)
          // A tooltip comes up beside a control that the keyboard is on, and is not what is measured.
          await page.addStyleTag({ content: 'mat-tooltip-component { visibility: hidden !important }' })

          const all = controls(page)
          // The three tests are about every control between them: each ends where the next begins, and the last at the last control.
          const [begins, ends] = [from, to].map(name => name === null ? all.length : all.findIndex(({ name: what }) => what === name))
          expect(begins, `"${from}" is in the list`).toBeGreaterThanOrEqual(0)
          expect(ends, `"${to}" is in the list, after "${from}"`).toBeGreaterThan(begins)
          expect(all[all.length - 1].name, 'the last control').toBe('Reset')
          const walked = all.slice(begins, ends)
          // The search field is back from where the open filters left the keyboard, and every other control is on from there.
          await tabTo(page, walked[0].at, begins ? 'Tab' : 'Shift+Tab')
          for (const [index, control] of walked.entries()) {
            if (index) {
              await suggestionsHear(page)
              await page.keyboard.press('Tab')
            }
            await expect(control.at).toBeFocused()
            // The suggestions of the bonus cards field open in the page's next passes and lie at the window's
            // corner until they are at their place: over the field itself, on a phone.
            await suggestionsHear(page)
            await showsTheKeyboard(page, control)
          }
        })
    }

    test('a press with the pointer leaves no ring on the counts, on an expansion and on the rulings switch', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)
      // Put down by the keyboard above; a pointer takes it from here.
      const ringed = (target: Locator) =>
        target.evaluate(el => el.matches(':focus-visible') || getComputedStyle(el).outlineStyle !== 'none')

      // A press takes a kind of card out of the list, and a habitat to its first state.
      for (const [of, after] of [...KINDS.map(kind => [kind, 'false']), ...HABITATS.map(habitat => [habitat, 'true'])]) {
        await tile(page, of).click()
        await expect(tile(page, of), `${of} after the press`).toHaveAttribute('aria-pressed', after)
        expect(await ringed(tile(page, of)), of).toBe(false)
      }
      // An expansion is a tile like a count, and a switch that is on from the start.
      const expansion = tile(page, EXPANSIONS[0])
      await expansion.click()
      await expect(expansion).toHaveAttribute('aria-pressed', 'false')
      expect(await ringed(expansion), EXPANSIONS[0]).toBe(false)
      await rulings(page).click()
      await expect(rulings(page)).toHaveAttribute('aria-checked', 'true')
      expect(await ringed(rulings(page)), 'the rulings switch').toBe(false)
    })

    test('a list that a pointer opened shows what it always showed: no ring on an option', async ({ page, baseURL }) => {
      await visit(page, baseURL, answered)
      await openWithKeys(page)

      const displays = display(page)
      await displays.click()
      await expect(displays).toHaveAttribute('aria-expanded', 'true')
      // The list still opens on an option, in Material's shade: that is not the keyboard's place.
      await expect(page.locator('mat-option.mat-mdc-option-active')).toHaveCount(1)
      expect(await ringedOptions(page), 'the bird displays, opened by a press').toEqual([])
      // Put away by the pointer as well: a press beside the list, which the layer behind an open list takes,
      // once the layer is there to take it.
      await expect(page.locator('.cdk-overlay-backdrop-showing')).toBeVisible()
      await page.mouse.click(2, 2)
      await expect(displays).toHaveAttribute('aria-expanded', 'false')

      // A press on the field, where a visitor presses it: on a narrow screen that is on its label, which lies over its middle.
      await page.locator('mat-form-field.long-field').click()
      await expect(bonusField(page)).toBeFocused()
      await expect(bonusField(page)).toHaveAttribute('aria-expanded', 'true')
      await expect(page.locator('mat-option.mat-mdc-option-active')).toHaveCount(1)
      expect(await ringedOptions(page), 'the suggestions, opened by a press').toEqual([])
      // From the first key in the field the keyboard works the suggestions, and Enter would pick the ringed one.
      await page.keyboard.type('Anatom')
      await expect(page.getByRole('option')).toHaveCount(1)
      await expect.poll(() => ringedOptions(page), 'after typing').toEqual(['Anatomist'])
    })
  })
}

/** The ring of the form's own controls, as a stylesheet says it: 3px of the look's focus colour, 2px off the control. */
const RING = { style: 'solid', width: '3px', colour: 'rgb(70, 44, 8)', offset: '2px' }

/** The outline a control is drawn with now. */
const ringAround = (at: Locator) => at.evaluate(el => {
  const style = getComputedStyle(el)
  return { style: style.outlineStyle, width: style.outlineWidth, colour: style.outlineColor, offset: style.outlineOffset }
})

/**
 * The options of the open list that are drawn with the keyboard's ring, by their first words: a
 * line of 3px in the form's ring colour, inside the option, which the list does not cut off.
 */
function ringedOptions(page: Page): Promise<string[]> {
  return page.locator('mat-option').evaluateAll((options, ring) => options
    .filter(option => {
      const style = getComputedStyle(option)
      return style.outlineStyle === ring.style && style.outlineWidth === ring.width && style.outlineColor === ring.colour
        && parseFloat(style.outlineOffset) <= -parseFloat(ring.width)
    })
    // A bonus card's suggestion is its name and, with nothing between, what it asks for.
    .map(option => option.textContent.trim().replace(/\s+/g, ' ').split(/(?<=[a-z])(?=[A-Z])/)[0]), RING)
}

/** The box of a field of Material's that holds its label, its value and its line: where its ring is drawn. */
const fieldBox = (at: Locator) => at.locator('xpath=ancestor::mat-form-field[1]').locator('.mat-mdc-text-field-wrapper')

/**
 * Holds a control that has the keyboard to showing it: by a ring that is two pixels deep on every
 * side of the control's middle and goes round it. The ring of a field of Material's goes round the
 * field's own box, and the line Material draws under the field is as wide as the field beside it.
 */
async function showsTheKeyboard(page: Page, { name: what, at, field }: Pick<Control, 'name' | 'at' | 'field'>) {
  if (field) {
    // The ring is the look's, as a stylesheet says it, on the box it goes round.
    expect(await ringAround(fieldBox(at)), `${what}: the ring round the field's own box`).toEqual(RING)
    // The suggestions of the bonus cards field are open while the keyboard is in it. They hang from
    // the field's box and lie over one side of its ring (the lower one, or the upper one where they
    // open above the field), and the suggestion the keyboard is on has the ring then. Escape puts
    // them away and leaves the keyboard in the field, with its ring whole.
    if (await at.getAttribute('aria-expanded') === 'true') {
      await page.keyboard.press('Escape')
      await expect(at, `${what}: Escape puts the suggestions away`).toHaveAttribute('aria-expanded', 'false')
      await expect(at, `${what}: and leaves the keyboard in the field`).toBeFocused()
      expect(await ringAround(fieldBox(at)), `${what}: the ring round the field's own box, with the suggestions away`).toEqual(RING)
    }
  }
  const { strong, sides, box } = await ringOf(page, at, field ? fieldBox(at) : at)
  expect(Math.min(sides.left, sides.right, sides.above, sides.below),
    `${what}: the ring is two pixels deep on every side (${JSON.stringify(sides)})`).toBeGreaterThanOrEqual(2)
  // (A field's own line under it is among what differs as well: the ring alone is enough to go round the field.)
  expect(strong, `${what}: enough of a ring to go round it`).toBeGreaterThanOrEqual(Math.floor(1.4 * (box.width + box.height)))
}

/**
 * What the keyboard's focus draws on `target`, which has it: the pixels that differ by 3 to 1 or
 * more between a picture with the focus and one without, how many there are, and how deep they
 * stand on each side of the middle of `around`, the box the ring goes round (the control itself,
 * or for a field of Material's the field's own box).
 */
async function ringOf(page: Page, target: Locator, around = target) {
  await target.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }))
  const screen = page.viewportSize()
  const box = await around.boundingBox()
  const margin = 6
  const clip = {
    x: Math.max(0, Math.floor(box.x) - margin),
    y: Math.max(0, Math.floor(box.y) - margin),
    width: 0, height: 0,
  }
  clip.width = Math.min(screen.width, Math.ceil(box.x + box.width) + margin) - clip.x
  clip.height = Math.min(screen.height, Math.ceil(box.y + box.height) + margin) - clip.y
  const picture = async () => PNG.sync.read(await page.screenshot({ clip, scale: 'css', animations: 'disabled', caret: 'hide' }))

  const withFocus = await picture()
  await target.evaluate((el: HTMLElement) => el.blur())
  const without = await picture()
  // Back where it was, so that the next Tab goes on from here.
  await target.evaluate((el: HTMLElement) => el.focus())

  const { width, height } = withFocus
  const pixel = (shot: PNG, x: number, y: number) => [...shot.data.subarray(4 * (y * width + x), 4 * (y * width + x) + 3)]
  const drawn = (x: number, y: number) => contrast(pixel(withFocus, x, y), pixel(without, x, y)) >= 3
  let strong = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (drawn(x, y)) strong++
  // Along the row and the column through the control's middle, on either side of it. Where a
  // control stands 4px from the next, as a step of a number does, the ring's outermost pixel lies on
  // the edge of that neighbour, which is nearly the ring's colour, and is not told from what was there.
  const [midX, midY] = [Math.round(box.x + box.width / 2 - clip.x), Math.round(box.y + box.height / 2 - clip.y)]
  const deep = (from: number, to: number, at: (i: number) => boolean) => {
    let pixels = 0
    for (let i = Math.max(0, from); i < to; i++) if (at(i)) pixels++
    return pixels
  }
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && drawn(x, y)
  const sides = {
    left: deep(0, midX, x => inside(x, midY)),
    right: deep(midX, width, x => inside(x, midY)),
    above: deep(0, midY, y => inside(midX, y)),
    below: deep(midY, height, y => inside(midX, y)),
  }
  return { strong, sides, box }
}

// The tiles that carry the six counts, and the rulings switch, take a tap at their middle and just
// inside either end, with the question still unanswered: at the two usual sizes and at a width
// between, where the filters stand in the list's place as they do on a phone.
test.describe('on a first visit, the counts and the rulings switch take their own presses', () => {
  const BUTTONS = '.stats-entry, .rulings-toggle'

  async function everyButtonIsHit(page: Page) {
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await expect(question(page)).toBeVisible()
    // The counts stand among the filters at every width, and are drawn while the filters are open.
    await openWithKeys(page)

    expect(await pressesMissed(page, BUTTONS), 'with the filters open').toEqual({ tried: 21, missed: [] })
    // Beside the filters the question is in sight all the while. Where the filters stand in the
    // list's place it is out of sight with the list, and back, unanswered, when the list is.
    await showList(page)
    await expect(question(page)).toBeVisible()
    await expect(question(page)).toHaveCount(1)
  }

  test('at the size of the screen', async ({ page }) => {
    await everyButtonIsHit(page)
  })

  test.describe('at 1000px wide', () => {
    test.use({ viewport: { width: 1000, height: 800 } })

    test('at that width', async ({ page }) => {
      await everyButtonIsHit(page)
    })
  })
})
