import { readFileSync } from 'node:fs'
import { Locator, Page } from '@playwright/test'
import { test, expect, tiles, openFilters, showList, filtersFrame } from './fixtures'
import { QUESTION } from './count-lines'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'

// The rows of buttons among the filters. A player who wants the birds with a yellow power clicks
// the yellow button. Every colour was switched on to begin with, so that click used to switch
// yellow off, and the list then held every bird except the yellow ones. Now the first click in a
// row keeps what was clicked; these tests make the clicks a newcomer makes and compare the list
// with the card data the build ships.
//
// The filters stand beside the list in a window from 1080px wide (src/app/search/filters-beside.ts),
// where their form is 288px wide inside and laid out as on a narrow phone, and in the list's place
// in a narrower window, where the list is not drawn while they are open.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
interface Bird { 'Common name': string, Color: string | null, 'Nest type': string, 'Beak direction': string, Set: string,
  Wingspan: number | string, Wetland: string | null, Fish: number | null }
const BIRDS: Bird[] = JSON.parse(readFileSync(`${SITE}/assets/data/master.json`, 'utf8'))
const HUMMINGBIRDS: Bird[] = JSON.parse(readFileSync(`${SITE}/assets/data/hummingbirds.json`, 'utf8'))

const POWERS = ['brown', 'pink', 'white', 'teal', 'yellow']
const NESTS = ['bowl', 'cavity', 'ground', 'platform', 'wild', 'none']
const FOODS = ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild (food)', 'no-food']
const PACKS = ['Additional Asian Avians', 'British Birds', 'Birds of Canada', 'Birds of Continental Europe',
  'Birds of New Zealand', 'Birds of U.S.A.'].map(name => `${name} promo pack`)
const BEAKS = ['beak pointing left', 'beak pointing right']
const nestName = (nest: string) => nest === 'none' ? 'no nest' : `${nest} nest`
const POWER_NAMES = POWERS.map(color => `${color} power`)
const NEST_NAMES = NESTS.map(nestName)
const WAYS_BACK = ['Show all power colors', 'Show all foods', 'Show all nest types', 'Show all beak directions']

// A card without a colour is drawn and filtered as a white one.
const colorOf = (bird: Bird) => (bird.Color || 'white').toLowerCase()
const namesOf = (birds: Bird[]) => birds.map(bird => bird['Common name']).sort()

/** A button of the filters by the name a screen reader gives it. */
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/** The same button found the way a newcomer finds it: by its picture. */
const picture = (page: Page, file: string) => page.locator(`app-search aside.filters img[src$="/icons/png/${file}.webp"]`)
const habitat = (page: Page, name: string) => page.locator('.stats-entry', { has: page.getByAltText(`${name} birds`, { exact: true }) })

/** Whether the filters stand beside the list in this window, or in the list's place, where the list is not drawn while they are open. */
const beside = (page: Page) => page.viewportSize().width >= FILTERS_BESIDE

/** The figure beside a picture of the count chips: how many cards of that kind the whole list holds. */
// textContent, not innerText: the chips stand among the filters, and may be off screen or not drawn.
const figure = async (page: Page, alt: string) =>
  Number((await page.locator('.stats-entry', { has: page.getByAltText(alt, { exact: true }) }).textContent()).trim())

/** Of these buttons, the ones a screen reader hears as pressed. */
const pressed = async (page: Page, names: string[]) => {
  const on: string[] = []
  for (const name of names)
    if (await button(page, name).getAttribute('aria-pressed') === 'true') on.push(name)
  return on
}

/** Of these buttons, the ones drawn faint: their value is out of the list. */
const faint = async (page: Page, names: string[]) => {
  const off: string[] = []
  for (const name of names)
    if (await button(page, name).evaluate(el => getComputedStyle(el).opacity === '0.5')) off.push(name)
  return off
}

/** Whether the button carries the mark of a value that is switched on (a bar under it). */
// The bar is a border: a forced-colours mode paints no background of the page's own.
const marked = (target: Locator) => target.evaluate(el => {
  const mark = getComputedStyle(el, '::after')
  return mark.content !== 'none' && mark.borderTopStyle === 'solid' && parseFloat(mark.borderTopWidth) > 0
})
const markedOf = async (page: Page, names: string[]) => {
  const on: string[] = []
  for (const name of names)
    if (await marked(button(page, name))) on.push(name)
  return on
}

const address = (page: Page) => new URL(page.url()).search

/**
 * The names of every bird in the list, which is drawn 18 cards at a time as the page is scrolled.
 * Where the filters stand in the list's place the list is not drawn under them and takes no more
 * cards: they are closed first, as a visitor closes them to see what was found.
 */
async function listedBirds(page: Page): Promise<string[]> {
  const expected = await figure(page, 'birds')
  await showList(page)
  const birds = tiles(page).locator('app-bird-card .title')
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return birds.count()
  }, { timeout: 20_000 }).toBe(expected)
  return (await birds.allTextContents()).map(name => name.trim()).sort()
}

/**
 * The filters have come to rest. Where they are shown in the list's place, the sliders learn their
 * width only then, and put their upper handles in their places a frame or two after the filters are
 * drawn: nothing is measured before every handle has stood still for ten frames.
 */
const atRest = (page: Page) => page.evaluate(() => new Promise<void>((done, fail) => {
  const where = () => Array.from(document.querySelectorAll('app-search aside.filters .ngx-slider-pointer'))
    .map(handle => { const box = handle.getBoundingClientRect(); return `${box.left} ${box.top}` }).join(', ')
  let [last, still, frames] = [where(), 0, 0]
  const look = () => {
    const now = where()
    still = now === last ? still + 1 : 0
    last = now
    if (still >= 10) done()
    else if (++frames > 600) fail(new Error('the sliders\' handles are still moving'))
    else requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}))

async function openPanel(page: Page, at = './') {
  await page.goto(at)
  await expect(tiles(page).first()).toBeVisible()
  await openFilters(page)
  await atRest(page)
}

test('one click on yellow keeps the birds with a yellow power, and only those', async ({ page }) => {
  const yellow = BIRDS.filter(bird => colorOf(bird) === 'yellow')
  expect(yellow.length).toBe(40)
  await openPanel(page)
  expect(await figure(page, 'birds')).toBe(BIRDS.length)

  await picture(page, 'yellow').click()

  await expect.poll(() => figure(page, 'birds')).toBe(yellow.length)
  // A hummingbird card has no power colour and is filed under white.
  expect(await figure(page, 'hummingbirds')).toBe(0)
  await expect.poll(() => address(page)).toBe('?power=yellow')
  expect(await listedBirds(page)).toEqual(namesOf(yellow))
})

test('"How many birds have a yellow power and a ground nest?" takes a click on each', async ({ page }) => {
  const expected = BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground')
  expect(expected.length).toBe(8)
  await openPanel(page)

  await picture(page, 'yellow').click()
  await picture(page, 'ground').click()

  await expect.poll(() => figure(page, 'birds')).toBe(expected.length)
  expect(await listedBirds(page)).toEqual(namesOf(expected))
})

test('"Which birds have a pink power and a platform nest, and can live in the wetland?" takes three clicks', async ({ page }) => {
  const expected = BIRDS.filter(bird => colorOf(bird) === 'pink' && bird['Nest type'] === 'platform' && bird.Wetland)
  expect(namesOf(expected)).toEqual(['Hoatzin', 'Magnificent Frigatebird', 'Neotropic Cormorant', 'Ruddy Ground Dove'])
  await openPanel(page)

  await picture(page, 'pink').click()
  await picture(page, 'platform').click()
  // The habitats have always worked this way: a click asks for the birds that can live there.
  await habitat(page, 'wetland').click()

  await expect.poll(() => figure(page, 'birds')).toBe(expected.length)
  expect(await listedBirds(page)).toEqual(namesOf(expected))
})

test('"Which bird with a teal power has the largest wingspan?" takes a click on teal and the wingspan slider', async ({ page }) => {
  const teal = BIRDS.filter(bird => colorOf(bird) === 'teal')
  const largest = teal.filter(bird => typeof bird.Wingspan === 'number')
    .reduce((best, bird) => bird.Wingspan > best.Wingspan ? bird : best)
  // The slider's last step before "max" is 100 cm; a wingspan printed as * is inside every range.
  const wide = teal.filter(bird => bird.Wingspan === '*' || Number(bird.Wingspan) >= 100)
  expect(largest['Common name']).toBe('Griffon Vulture')
  await openPanel(page)

  await picture(page, 'teal').click()
  await expect.poll(() => figure(page, 'birds')).toBe(teal.length)
  await page.getByRole('slider', { name: 'Smallest wingspan' }).focus()
  for (let step = 0; step < 6; step++) await page.keyboard.press('ArrowRight')

  await expect.poll(() => figure(page, 'birds')).toBe(wide.length)
  const listed = await listedBirds(page)
  expect(listed).toEqual(namesOf(wide))
  expect(listed.length).toBeLessThanOrEqual(18)
  expect(listed).toContain(largest['Common name'])
})

test('in every row of one-value buttons the first click keeps what was clicked, and the way back shows everything', async ({ page }) => {
  test.slow()
  await openPanel(page)
  const all = { birds: BIRDS.length, hummingbirds: HUMMINGBIRDS.length }
  const figures = async () => ({ birds: await figure(page, 'birds'), hummingbirds: await figure(page, 'hummingbirds') })
  const count = (keep: (bird: Bird) => boolean) => ({ birds: BIRDS.filter(keep).length, hummingbirds: HUMMINGBIRDS.filter(keep).length })
  const left = (bird: Bird) => ['L', 'LL', 'LR'].includes(bird['Beak direction'])
  const right = (bird: Bird) => ['R', 'LR'].includes(bird['Beak direction'])

  const rows: [string, string[], string, (name: string) => (bird: Bird) => boolean][] = [
    ['Show all power colors', POWER_NAMES, 'power', name => bird => `${colorOf(bird)} power` === name],
    ['Show all nest types', NEST_NAMES, 'nest', name => bird => nestName(bird['Nest type']) === name],
    ['Show all beak directions', BEAKS, 'beak', name => name === 'beak pointing left' ? left : right],
  ]
  for (const [wayBack, names, parameter, keeps] of rows) {
    await expect.poll(() => faint(page, names), `${parameter}: every value is in the list to begin with`).toEqual([])
    await expect.poll(() => pressed(page, names), `${parameter}: nothing is picked to begin with`).toEqual([])
    for (const name of names) {
      await button(page, name).click()

      await expect.poll(figures, `after a click on ${name}`).toEqual(count(keeps(name)))
      await expect.poll(() => pressed(page, names), `after a click on ${name}`).toEqual([name])
      await expect.poll(() => faint(page, names), `after a click on ${name}`).toEqual(names.filter(other => other !== name))
      await expect.poll(() => address(page)).toMatch(new RegExp(`^\\?${parameter}=[a-z]+$`))

      await button(page, wayBack).click()
      await expect.poll(figures, `after the way back from ${name}`).toEqual(all)
      await expect.poll(() => pressed(page, names)).toEqual([])
      await expect.poll(() => faint(page, names)).toEqual([])
      await expect.poll(() => address(page)).toBe('')
      await expect(button(page, wayBack)).toHaveCount(0)
    }
  }
})

test('a second click adds a value, a click on a value that is on takes it away, and the last one off shows everything', async ({ page }) => {
  await openPanel(page)
  const ofColors = (...colors: string[]) => BIRDS.filter(bird => colors.includes(colorOf(bird))).length

  await button(page, 'yellow power').click()
  await button(page, 'pink power').click()
  await expect.poll(() => figure(page, 'birds')).toBe(ofColors('yellow', 'pink'))
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['pink power', 'yellow power'])
  await expect.poll(() => address(page)).toBe('?power=pink,yellow')

  await button(page, 'yellow power').click()
  await expect.poll(() => figure(page, 'birds')).toBe(ofColors('pink'))
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['pink power'])

  await button(page, 'pink power').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
  await expect.poll(() => faint(page, POWER_NAMES)).toEqual([])
  await expect.poll(() => address(page)).toBe('')
})

test('what the old way reached with one click is reached by keeping the others', async ({ page }) => {
  // "Every colour but yellow" was one click on yellow. It is now a click on each of the four others.
  const expected = BIRDS.filter(bird => colorOf(bird) !== 'yellow').length
  await openPanel(page)

  for (const name of ['brown power', 'pink power', 'white power', 'teal power']) await button(page, name).click()

  await expect.poll(() => figure(page, 'birds')).toBe(expected)
  await expect.poll(() => address(page)).toBe('?power=brown,pink,white,teal')
})

test('the beaks keep the one that was clicked, and with neither switched on list the birds whose beak points neither way', async ({ page }) => {
  const neither = BIRDS.filter(bird => bird['Beak direction'] === 'N')
  expect(neither.length).toBe(29)
  await openPanel(page)
  // Beside the list the filters scroll by themselves, and in a window 800px tall the beaks stand
  // under its lower edge until they do. They are brought in sight that way, as the wheel over the
  // filters brings them, so that the page stays at its top. A page that is scrolled takes the
  // list's next cards, and a list that has taken them once and is then made shorter by a filter
  // takes no more at its end, as it took none before the filters stood beside the list.
  await filtersFrame(page).evaluate(filters => filters.scrollTo(0, filters.scrollHeight))

  await button(page, 'beak pointing left').click()
  await expect.poll(() => pressed(page, BEAKS)).toEqual(['beak pointing left'])
  await button(page, 'beak pointing left').click()

  await expect.poll(() => figure(page, 'birds')).toBe(neither.length)
  await expect.poll(() => pressed(page, BEAKS)).toEqual([])
  await expect.poll(() => faint(page, BEAKS)).toEqual(BEAKS)
  await expect.poll(() => address(page)).toBe('?beak=')
  expect(await listedBirds(page)).toEqual(namesOf(neither))

  // The way back is among the filters, which the look at the list has closed where they stand in its place.
  await page.evaluate(() => window.scrollTo(0, 0))
  await openFilters(page)
  await button(page, 'Show all beak directions').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => faint(page, BEAKS)).toEqual([])
})

test('a food has its three states, says each to a screen reader, and has the same way back', async ({ page }) => {
  const eats = BIRDS.filter(bird => bird.Fish).length
  await openPanel(page)
  await expect(button(page, 'fish')).toHaveAttribute('aria-pressed', 'false')

  await button(page, 'fish').click()
  await expect.poll(() => figure(page, 'birds')).toBe(eats)
  await expect(button(page, 'fish')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => marked(button(page, 'fish'))).toBe(true)
  await expect.poll(() => address(page)).toBe('?food=fish')

  await button(page, 'fish').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length - eats)
  await expect(button(page, 'fish excluded')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => address(page)).toBe('?food=-fish')

  await button(page, 'seed').click()
  await button(page, 'Show all foods').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, FOODS)).toEqual([])
  await expect.poll(() => address(page)).toBe('')
})

test('a promo pack is one click for each box, as it was, and carries its mark from the start', async ({ page }) => {
  const british = BIRDS.filter(bird => bird.Set === 'promoUK').length
  expect(british).toBe(25)
  await openPanel(page)
  await expect.poll(() => pressed(page, PACKS)).toEqual(PACKS)
  await expect.poll(() => markedOf(page, PACKS)).toEqual(PACKS)
  // A row where the first click picks has no mark until then: that is how the two kinds differ.
  await expect.poll(() => markedOf(page, [...POWER_NAMES, ...NEST_NAMES, ...BEAKS])).toEqual([])
  await expect.poll(() => pressed(page, [...POWER_NAMES, ...NEST_NAMES, ...BEAKS])).toEqual([])

  await button(page, 'British Birds promo pack').click()

  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length - british)
  const others = PACKS.filter(name => name !== 'British Birds promo pack')
  await expect.poll(() => pressed(page, PACKS)).toEqual(others)
  await expect.poll(() => markedOf(page, PACKS)).toEqual(others)
  await expect(button(page, 'British Birds promo pack')).toHaveCSS('opacity', '0.5')

  await button(page, 'British Birds promo pack').click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  await expect.poll(() => pressed(page, PACKS)).toEqual(PACKS)
})

test('a look at a row says what is in the list: the picked values are marked and the others are faint', async ({ page }) => {
  await openPanel(page)
  for (const name of POWER_NAMES) await expect(button(page, name)).toHaveCSS('opacity', '1')
  await expect.poll(() => markedOf(page, POWER_NAMES)).toEqual([])
  await expect(button(page, 'Show all power colors')).toHaveCount(0)

  await button(page, 'yellow power').click()
  await button(page, 'pink power').click()

  await expect.poll(() => markedOf(page, POWER_NAMES)).toEqual(['pink power', 'yellow power'])
  for (const name of ['pink power', 'yellow power']) await expect(button(page, name)).toHaveCSS('opacity', '1')
  for (const name of ['brown power', 'white power', 'teal power']) await expect(button(page, name)).toHaveCSS('opacity', '0.5')
  await expect(button(page, 'Show all power colors')).toBeVisible()
  // The mark is under its button, inside the room between this row and the next.
  const mark = await button(page, 'yellow power').evaluate(el => {
    const style = getComputedStyle(el, '::after')
    return { below: -parseFloat(style.bottom), height: parseFloat(style.borderTopWidth), width: parseFloat(style.width) }
  })
  expect(mark.height).toBe(3)
  expect(mark.below).toBeGreaterThan(mark.height)
  expect(mark.below).toBeLessThan(12)
  expect(mark.width).toBeGreaterThan(10)
})

// Windows' high-contrast themes, and any other forced-colours mode, paint the page's backgrounds in
// the theme's own colour, so a bar drawn as a background was not there at all. A border is kept.
test('the mark of a picked value shows in a forced-colours mode', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await openPanel(page)
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true)

  await button(page, 'yellow power').click()
  await expect.poll(() => markedOf(page, POWER_NAMES)).toEqual(['yellow power'])

  const drawn = await button(page, 'yellow power').evaluate(el => {
    const mark = getComputedStyle(el, '::after')
    return { bar: mark.borderTopColor, thick: mark.borderTopWidth, behind: getComputedStyle(el.closest('aside.filters')).backgroundColor }
  })
  expect(drawn.thick).toBe('3px')
  expect(drawn.bar, 'the bar is not in the colour of what is behind it').not.toBe(drawn.behind)
  // A switched-on promo pack has the same bar.
  await expect.poll(() => markedOf(page, PACKS)).toEqual(PACKS)
})

test('nothing in the filters moves when a way back comes or goes', async ({ page }) => {
  await openPanel(page)
  // Each control's box, measured from the first button of the first row, and where that button is
  // on the page. The count chips stand above the rows, and the list is short after the first
  // click: the rows must not stand higher for that. The filters beside the list scroll by
  // themselves, and the foot of the filters, with Reset, stays in the window while the filters are
  // scrolled: every look is taken with the page and the filters at their top, where the foot's
  // place says how tall what is above it is.
  const places = () => filtersFrame(page).evaluate(filters => {
    filters.scrollTop = 0
    window.scrollTo(0, 0)
    const first = filters.querySelector('.filter-row [role="button"]').getBoundingClientRect()
    const boxes = Array.from(filters.querySelectorAll(
      '.filter-row [role="button"], .packs [role="button"], .ngx-slider-pointer, mat-form-field, '
      + '.rulings-toggle, .fan-art-toggle, .dock button'))
      .map((el, index) => {
        const box = el.getBoundingClientRect()
        return [el.getAttribute('aria-label') || `${el.tagName.toLowerCase()} ${index}`,
          box.left, box.top - first.top, box.width, box.height].join(' ')
      })
    return { first: first.top, boxes }
  })
  const before = await places()
  expect(before.boxes.length).toBeGreaterThan(35)
  expect(before.boxes.filter(box => box.startsWith('Reset all filters ')), 'the form\'s Reset is one of them').toHaveLength(1)

  for (const name of ['yellow power', 'fish', 'platform nest', 'beak pointing left']) await button(page, name).click()
  for (const name of WAYS_BACK) await expect(button(page, name)).toBeVisible()
  await expect.poll(() => figure(page, 'birds')).toBeLessThan(10)
  expect(await places()).toEqual(before)

  for (const name of WAYS_BACK) await button(page, name).click()
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
  expect(await places()).toEqual(before)
})

// The packs' marks need room under the packs, 8px: without it what follows the packs lies over the
// marks of the packs above it. In a form wider than 412px inside the room is taken from the margin
// above the packs' row (or, where the Fan Art Pack switch is drawn after the row, from that switch's
// margin), so that nothing else among the filters stands lower for it: every other control stands
// where it stands when the row is drawn without the room. The form is that wide at each of these
// widths of window, the last of which is the widest at which the filters stand in the list's
// place. Beside the list, from 1080px, it is 288px wide inside and laid out as on a narrow phone,
// where the foot of the form is a row that wraps and has no such margin.
for (const width of [FILTERS_BESIDE - 1, 1000, 700, 500]) {
  test(`the room for the promo packs' marks moves nothing else among the filters, at ${width}px`, async ({ page }, testInfo) => {
    test.skip((testInfo.project.name === 'phone') !== (width < 600), 'the widths below 600px in the phone project, the others in the desktop project')
    await page.setViewportSize({ width, height: 844 })
    await openPanel(page)
    expect(await page.locator('app-search .filters-form').evaluate(form => form.clientWidth), 'the form\'s width inside').toBeGreaterThan(412)
    const places = () => filtersFrame(page).evaluate(filters => {
      const box = (el: Element) => {
        const { left, top, width: wide, height } = el.getBoundingClientRect()
        return [left, top + scrollY, wide, height].map(n => Math.round(n * 10) / 10).join(' ')
      }
      const others = Array.from(filters.querySelectorAll('.filter-row [role="button"], .beak-wrapper [role="button"], .ngx-slider-pointer, '
        + 'mat-form-field, .rulings-toggle, .fan-art-toggle, .dock button'))
      return [`the filters ${box(filters)}`, ...others.map((el, index) => `${el.getAttribute('aria-label') || `${el.tagName.toLowerCase()} ${index}`} ${box(el)}`)]
    })
    const withRoom = await places()
    expect(withRoom.length).toBeGreaterThan(30)
    await expect(page.locator('.packs')).toHaveCSS('padding-bottom', '8px')

    // The row without the room: nothing under the packs, and the 8px back where they were taken from.
    await page.locator('.packs').evaluate((row: HTMLElement) => {
      row.style.paddingBottom = '0'
      const next = row.nextElementSibling as HTMLElement
      if (next?.classList.contains('fan-art-wrapper')) next.style.marginTop = '10px'
      else row.style.marginTop = '10px'
    })
    await expect(page.locator('.packs')).toHaveCSS('padding-bottom', '0px')
    expect(await places()).toEqual(withRoom)
  })
}

// A player with two buttons in mind taps the second where it was when they looked. On a phone the
// count chips stand above the rows, and they used to take two lines under the full list and one
// under a short one: after the first tap every row stood 33px higher, and the second tap, made at
// the place the button had had, set the eggs slider or a food.
test('a second tap at the place a button had when the panel opened presses that button', async ({ page }, testInfo) => {
  const tap = (at: { x: number, y: number }) =>
    testInfo.project.name === 'phone' ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y)
  const middle = async (name: string) => {
    const box = await button(page, name).boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const pairs: [string, string, string, number][] = [
    ['yellow power', 'ground nest', '?power=yellow&nest=ground',
      BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground').length],
    ['yellow power', 'pink power', '?power=pink,yellow', BIRDS.filter(bird => ['pink', 'yellow'].includes(colorOf(bird))).length],
    ['pink power', 'platform nest', '?power=pink&nest=platform',
      BIRDS.filter(bird => colorOf(bird) === 'pink' && bird['Nest type'] === 'platform').length],
  ]

  for (const [first, second, expected, birds] of pairs) {
    await openPanel(page)
    const [here, there] = [await middle(first), await middle(second)]

    await tap(here)
    // The list is short now, and the chips are drawn with their new figures.
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([first])
    await expect.poll(() => figure(page, 'birds')).toBeLessThan(100)
    await tap(there)

    await expect.poll(() => address(page), `${first}, then where "${second}" was`).toBe(expected)
    await expect.poll(() => figure(page, 'birds')).toBe(birds)
  }
})

// A hand does not jump from one button to the next: it moves the mouse across the rows between
// them. A row's tooltip comes up under the middle of what it is on as soon as the mouse is there.
// A click on a button puts the row's tooltip away only once the tooltip has come up all the way,
// which takes it 150 ms; the click of a quick hand is earlier than that, and so is Playwright's,
// which sends the move and the press together. So the tooltip is still up when the mouse moves on.
// The form is one column wherever it stands, so the tooltip of a row lies on the buttons of the row
// below. A tooltip that stays while the mouse is on it and takes the clicks where it lies, as
// Material's does when left to itself, was what the mouse arrived on: the second click did nothing.
// No tooltip of the form takes a press (search.component.ts), so the click is the button's under it.
for (const [first, second, afterFirst, afterBoth, birds] of [
  ['yellow power', 'ground nest', '?power=yellow', '?power=yellow&nest=ground',
    BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground').length],
  ['pink power', 'platform nest', '?power=pink', '?power=pink&nest=platform',
    BIRDS.filter(bird => colorOf(bird) === 'pink' && bird['Nest type'] === 'platform').length],
  ['fish', 'ground nest', '?food=fish', '?food=fish&nest=ground',
    BIRDS.filter(bird => bird.Fish && bird['Nest type'] === 'ground').length],
] as [string, string, string, string, number][]) {
  test(`a mouse moved from "${first}" down to "${second}" presses both`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'a mouse, at 1280x800')
    const middle = async (name: string) => {
      const box = await button(page, name).boundingBox()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    // In a straight line, 10px at a time, and the page draws twice between two steps: every row on
    // the way hears the mouse, and has put its tooltip up before the mouse has left it.
    const glide = async (from: { x: number, y: number }, to: { x: number, y: number }) => {
      const steps = Math.max(2, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 10))
      for (let step = 1; step <= steps; step++) {
        await page.mouse.move(from.x + (to.x - from.x) * step / steps, from.y + (to.y - from.y) * step / steps)
        await page.evaluate(() => new Promise(drawn => requestAnimationFrame(() => requestAnimationFrame(drawn))))
      }
    }
    await openPanel(page)
    const [here, there] = [await middle(first), await middle(second)]

    await page.mouse.click(here.x, here.y)
    await expect.poll(() => address(page)).toBe(afterFirst)
    await expect(page.locator('mat-tooltip-component')).toBeVisible()

    await glide(here, there)
    await page.mouse.down()
    await page.mouse.up()

    await expect.poll(() => address(page)).toBe(afterBoth)
    await expect.poll(() => figure(page, 'birds')).toBe(birds)
  })
}

// The button at a row's end is inside the row, and has a tooltip of its own. With the mouse on it
// only its own shows: the row's would stand beside it and say what the row's buttons do.
test('the way back shows its own tooltip, and the row its own, never the two together', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'a tooltip comes up under a mouse')
  const tips = () => page.locator('mat-tooltip-component').allTextContents().then(all => all.map(text => text.trim()))
  await openPanel(page)

  for (const [name, back, row] of [
    ['yellow power', 'Show all power colors', 'Toggle birds with a specific power color'],
    ['fish', 'Show all foods', 'Toggle birds with a specific food cost'],
    ['ground nest', 'Show all nest types', 'Toggle birds with a specific nest type'],
  ]) {
    await button(page, name).click()
    await expect.poll(tips, `the mouse on "${name}"`).toEqual([row])

    await button(page, back).hover()
    await expect.poll(tips, `the mouse on "${back}"`).toEqual([back])

    // Off the row altogether and on to it again at a button: the row's own, as before.
    await page.mouse.move(5, 5)
    await expect.poll(tips).toEqual([])
    await button(page, name).hover()
    await expect.poll(tips, `the mouse on "${name}" again`).toEqual([row])
    await page.mouse.move(5, 5)
    await expect.poll(tips).toEqual([])

    // From outside the row straight onto the way back: the row hears the mouse first.
    await button(page, back).hover()
    await expect.poll(tips, `the mouse straight on "${back}"`).toEqual([back])
    await page.mouse.move(5, 5)
    await expect.poll(tips).toEqual([])
  }
})

// The chips are one row at the head of the filters, above the rows of buttons. Whatever the list
// holds, they take the same room, so no first click moves the buttons under it.
// (search-row-counts.spec.ts has the same at 640px and beside the list at 1280px.)
test('on a phone of any width the rows stand where they stood, however short the list gets', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'the widths below 600px are tried once, in the phone project')
  test.setTimeout(180_000)
  const places = () => filtersFrame(page).evaluate(filters =>
    Array.from(filters.querySelectorAll('.filter-row [role="button"], .packs [role="button"]')).map(el => {
      const box = el.getBoundingClientRect()
      return `${el.getAttribute('aria-label')} ${box.left} ${box.top + scrollY}`
    }))
  // The chips' block: the same height under every list.
  const chips = () => page.locator('.stats-container').evaluate(el => el.getBoundingClientRect().height)

  for (const width of [320, 360, 375, 390, 393, 412, 414, 430, 440, 480, 540, 599]) {
    await page.setViewportSize({ width, height: 844 })
    await openPanel(page)
    const [before, height] = [await places(), await chips()]
    expect(before.length, `${width}px`).toBe(27)

    const firstClicks: [string, string][] = [['yellow power', 'Show all power colors'], ['brown power', 'Show all power colors'],
      ['no nest', 'Show all nest types'], ['beak pointing left', 'Show all beak directions']]
    for (const [name, back] of firstClicks) {
      const full = await figure(page, 'birds')
      await button(page, name).click()
      await expect.poll(() => figure(page, 'birds'), `${width}px, ${name}`).toBeLessThan(full)
      await expect(button(page, back)).toBeVisible()
      expect(await chips(), `${width}px, the chips after a click on "${name}"`).toBe(height)
      expect(await places(), `${width}px, the buttons after a click on "${name}"`).toEqual(before)
      await button(page, back).click()
      await expect.poll(() => figure(page, 'birds')).toBe(full)
    }
    // No bird at all: the shortest figures there are.
    await button(page, 'yellow power').click()
    await button(page, 'no nest').click()
    await expect.poll(() => figure(page, 'birds')).toBe(0)
    expect(await chips(), `${width}px, the chips over a list without a bird`).toBe(height)
    expect(await places(), `${width}px, the buttons over a list without a bird`).toEqual(before)
  }
})

test('the keyboard reaches every button: Tab moves to it, Space and Enter press it, and the way back leaves the focus in its row', async ({ page }) => {
  await openPanel(page)
  const bonusCards = page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
  await bonusCards.focus()
  // The list of bonus cards opens under the field; Escape puts it away, and Tab moves on.
  // Each key waits for what the step before it changed: an Escape that comes before the list is open
  // puts nothing away, and Tab then goes into the list.
  await expect(bonusCards).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(bonusCards).toHaveAttribute('aria-expanded', 'false')

  await page.keyboard.press('Tab')
  await expect(button(page, 'brown power')).toBeFocused()
  // A ring shows where the keyboard is.
  expect(await button(page, 'brown power').evaluate(el => el.matches(':focus-visible'))).toBe(true)
  const scrollY = await page.evaluate(() => window.scrollY)
  await page.keyboard.press('Space')
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['brown power'])
  expect(await page.evaluate(() => window.scrollY), 'Space pressed the button and did not scroll the page').toBe(scrollY)

  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  await expect(button(page, 'yellow power')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['brown power', 'yellow power'])
  await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.filter(bird => ['brown', 'yellow'].includes(colorOf(bird))).length)

  // The way back is the next stop after its row's buttons.
  await page.keyboard.press('Tab')
  await expect(button(page, 'Show all power colors')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
  await expect.poll(() => faint(page, POWER_NAMES)).toEqual([])
  await expect(button(page, 'Show all power colors')).toHaveCount(0)
  await expect(button(page, 'brown power')).toBeFocused()

  // On through the foods to the nests, the beaks and the packs: every button is a stop.
  const stops: string[] = []
  for (let i = 0; i < 80 && stops[stops.length - 1] !== 'Birds of U.S.A. promo pack'; i++) {
    await page.keyboard.press('Tab')
    stops.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label')
      || document.activeElement.getAttribute('role') || document.activeElement.tagName.toLowerCase()))
  }
  const buttons = stops.filter(stop => [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS, ...PACKS].includes(stop))
  expect(buttons).toEqual([...POWER_NAMES.slice(1), ...FOODS, ...NEST_NAMES, ...BEAKS, ...PACKS])
  await page.keyboard.press('Space')
  await expect(button(page, 'Birds of U.S.A. promo pack')).toHaveAttribute('aria-pressed', 'false')
})

test('a screen reader hears a named group of buttons in each row, and "pressed" of the buttons that filter', async ({ page }) => {
  await openPanel(page)
  const groups: [string, string[]][] = [
    ['Toggle birds with a specific power color', POWER_NAMES],
    ['Toggle birds with a specific food cost', FOODS],
    ['Toggle birds with a specific nest type', NEST_NAMES],
    ['Toggle birds with a specific beak type', BEAKS],
    ['Promo packs', PACKS],
  ]
  for (const [group, names] of groups) {
    const row = page.getByRole('group', { name: group, exact: true })
    await expect(row.getByRole('button')).toHaveCount(names.length)
    for (const name of names) await expect(row.getByRole('button', { name, exact: true })).toHaveCount(1)
  }
  // The pictures are the buttons' own and say nothing a second time.
  await expect(page.locator('.filter-row [role="button"] img:not([alt=""]), .packs [role="button"] img:not([alt=""])')).toHaveCount(0)
  await expect(page.locator('.filter-row [role="button"] img, .packs [role="button"] img')).toHaveCount(27)

  // Five colours that all said "pressed" would ask to be switched off one by one, which is what a
  // click no longer does. In a row that shows everything nothing is pressed; the packs, each a
  // switch of its own, are pressed from the start.
  const all = [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS, ...PACKS]
  for (const name of [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS])
    await expect(page.getByRole('button', { name, exact: true, pressed: false })).toHaveCount(1)
  for (const name of PACKS) await expect(page.getByRole('button', { name, exact: true, pressed: true })).toHaveCount(1)
  const pressedAreTheMarked = async () => JSON.stringify(await pressed(page, all)) === JSON.stringify(await markedOf(page, all))
  expect(await pressedAreTheMarked()).toBe(true)

  for (const name of ['yellow power', 'pink power', 'fish', 'beak pointing left', 'British Birds promo pack'])
    await button(page, name).click()
  await expect.poll(() => pressed(page, [...POWER_NAMES, ...FOODS, ...BEAKS, ...PACKS])).toEqual(
    ['pink power', 'yellow power', 'fish', 'beak pointing left', ...PACKS.filter(name => name !== 'British Birds promo pack')])
  expect(await pressedAreTheMarked()).toBe(true)

  await button(page, 'ground nest').click()
  await expect(page.getByRole('button', { name: 'ground nest', exact: true, pressed: true })).toHaveCount(1)
  for (const name of NEST_NAMES.filter(nest => nest !== 'ground nest'))
    await expect(page.getByRole('button', { name, exact: true, pressed: false })).toHaveCount(1)
  // The way back is a button with a name of its own, apart from the "Clear" of the search fields.
  await expect(page.getByRole('button', { name: 'Show all nest types', exact: true })).toHaveCount(1)
})

test('the address says the picked values the way it always said a row, and reload, Back and Forward keep them', async ({ page }) => {
  await openPanel(page)
  const everything = BIRDS.length
  const yellow = BIRDS.filter(bird => colorOf(bird) === 'yellow').length
  const ground = BIRDS.filter(bird => bird['Nest type'] === 'ground').length
  const both = BIRDS.filter(bird => colorOf(bird) === 'yellow' && bird['Nest type'] === 'ground').length
  expect(new Set([everything, yellow, both, ground]).size).toBe(4)

  await button(page, 'yellow power').click()
  await expect.poll(() => address(page)).toBe('?power=yellow')
  await expect.poll(() => figure(page, 'birds')).toBe(yellow)
  await button(page, 'ground nest').click()
  await expect.poll(() => address(page)).toBe('?power=yellow&nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(both)
  await button(page, 'Show all power colors').click()
  await expect.poll(() => address(page)).toBe('?nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(ground)

  await page.reload()
  await expect(tiles(page).first()).toBeVisible()
  await expect.poll(() => address(page)).toBe('?nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(ground)
  await openFilters(page)
  await expect.poll(() => pressed(page, NEST_NAMES)).toEqual(['ground nest'])
  await expect.poll(() => faint(page, POWER_NAMES)).toEqual([])

  // Each click was a step, and so was the way back.
  await page.goBack()
  await expect.poll(() => address(page)).toBe('?power=yellow&nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(both)
  await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['yellow power'])
  await expect(button(page, 'Show all power colors')).toBeVisible()
  await page.goBack()
  await expect.poll(() => address(page)).toBe('?power=yellow')
  await expect.poll(() => figure(page, 'birds')).toBe(yellow)
  await expect.poll(() => faint(page, NEST_NAMES)).toEqual([])
  await expect.poll(() => pressed(page, NEST_NAMES)).toEqual([])
  await page.goBack()
  await expect.poll(() => address(page)).toBe('')
  await expect.poll(() => figure(page, 'birds')).toBe(everything)
  await page.goForward()
  await page.goForward()
  await expect.poll(() => address(page)).toBe('?power=yellow&nest=ground')
  await expect.poll(() => figure(page, 'birds')).toBe(both)
})

// Addresses written before the click changed, by the clicks of that time. Each must open the list
// it opened then, and the filters must say what that list is.
test.describe('an address from before', () => {
  test('that switched one colour off opens every bird but that colour, with the other four marked', async ({ page }) => {
    await openPanel(page, './?power=brown,pink,white,teal')

    expect(await figure(page, 'birds')).toBe(BIRDS.filter(bird => colorOf(bird) !== 'yellow').length)
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual(['brown power', 'pink power', 'white power', 'teal power'])
    await expect.poll(() => markedOf(page, POWER_NAMES)).toEqual(['brown power', 'pink power', 'white power', 'teal power'])
    await expect(button(page, 'yellow power')).toHaveCSS('opacity', '0.5')
    await expect(button(page, 'Show all power colors')).toBeVisible()
    await expect.poll(() => address(page)).toBe('?power=brown,pink,white,teal')

    // A click on the one that is off adds it, which is everything, and the address is plain again.
    await button(page, 'yellow power').click()
    await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.length)
    await expect.poll(() => address(page)).toBe('')
  })

  test('with several filters opens the same list as the same clicks made today', async ({ page, browser, baseURL }) => {
    const old = '?habitat=wetland&food=-seed,fish&power=brown,white&nest=cavity,ground,platform,wild,none&beak=left&promo=asia,ca,europe,nz,us'
    const expected = BIRDS.filter(bird => bird.Wetland && bird.Fish && ['brown', 'white'].includes(colorOf(bird))
      && bird['Nest type'] !== 'bowl' && ['L', 'LL', 'LR'].includes(bird['Beak direction']) && bird.Set !== 'promoUK'
      && !(bird as any).Seed)
    expect(expected.length).toBeGreaterThan(3)
    await openPanel(page, `./${old}`)

    expect(await figure(page, 'birds')).toBe(expected.length)
    await expect.poll(() => address(page)).toBe(old)
    await expect.poll(() => pressed(page, NEST_NAMES)).toEqual(NEST_NAMES.filter(name => name !== 'bowl nest'))
    await expect.poll(() => pressed(page, BEAKS)).toEqual(['beak pointing left'])
    await expect(button(page, 'seed excluded')).toHaveCount(1)
    expect(await listedBirds(page)).toEqual(namesOf(expected))

    // The same view reached with today's clicks is written with the same words.
    const context = await browser.newContext({ ...test.info().project.use, baseURL, serviceWorkers: 'block' })
    await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
    const today = await context.newPage()
    await openPanel(today)
    await habitat(today, 'wetland').click()
    for (const name of ['fish', 'seed', 'seed', 'brown power', 'white power', 'cavity nest', 'ground nest', 'platform nest',
      'wild nest', 'no nest', 'beak pointing left', 'British Birds promo pack']) await button(today, name).click()
    await expect.poll(() => address(today)).toBe(old)
    await context.close()
  })

  test('with no colour at all opens the list without a bird, as it did, and a click then shows that colour', async ({ page }) => {
    await openPanel(page, './?power=')

    expect(await figure(page, 'birds')).toBe(0)
    expect(await figure(page, 'bonus cards')).toBeGreaterThan(0)
    await expect.poll(() => pressed(page, POWER_NAMES)).toEqual([])
    await expect.poll(() => faint(page, POWER_NAMES)).toEqual(POWER_NAMES)
    await expect(button(page, 'Show all power colors')).toBeVisible()

    await button(page, 'teal power').click()
    await expect.poll(() => figure(page, 'birds')).toBe(BIRDS.filter(bird => colorOf(bird) === 'teal').length)
    await expect.poll(() => address(page)).toBe('?power=teal')
  })

  test('with neither beak opens the birds whose beak points neither way', async ({ page }) => {
    await openPanel(page, './?beak=')

    expect(await figure(page, 'birds')).toBe(BIRDS.filter(bird => bird['Beak direction'] === 'N').length)
    await expect.poll(() => pressed(page, BEAKS)).toEqual([])
    await expect.poll(() => faint(page, BEAKS)).toEqual(BEAKS)
    await expect(button(page, 'Show all beak directions')).toBeVisible()
  })
})

// A first visit has the cookie question on the page, above the list: beside the filters in a wide
// window, and out of sight with the list while the filters stand in the list's place. Every button
// here must take its own taps with the question still unanswered: a point at the middle of each
// belongs to that button.
test.describe('with the cookie question unanswered', () => {
  const question = (page: Page) => page.getByRole('region', { name: QUESTION })

  /** The buttons of the rows and the four ways back whose middle would send a tap somewhere else. */
  const missed = async (page: Page) => {
    // A row's tooltip, which the click before brought up with the mouse it was made with, lies over
    // the row under it for as long as that mouse rests there. This is about where a tap lands, so
    // the mouse is taken away and the tooltip left to go.
    await page.mouse.move(1, 1)
    await expect(page.locator('mat-tooltip-component')).toHaveCount(0)
    return page.evaluate(() => {
      const found: string[] = []
      let checked = 0
      const targets = document.querySelectorAll(
        '.filter-row [role="button"], .packs [role="button"], .row-clear button, .stats-entry')
      for (const el of Array.from(targets)) {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = el.getBoundingClientRect()
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        const name = el.getAttribute('aria-label') || el.querySelector('img')?.getAttribute('alt')
        checked++
        if (!box.width || !box.height) found.push(`${name}: no size`)
        else if (box.left < 0 || box.right > innerWidth) found.push(`${name}: reaches past the screen (${box.left} to ${box.right})`)
        else {
          const hit = document.elementFromPoint(x, y)
          if (!hit || !(el === hit || el.contains(hit)))
            found.push(`${name}: a tap at ${Math.round(x)},${Math.round(y)} lands on ${hit ? hit.tagName + '.' + hit.className : 'nothing'}`)
        }
      }
      return { checked, found }
    })
  }

  async function everyButtonTakesItsTaps(page: Page) {
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await expect(question(page)).toBeVisible()
    await openFilters(page)
    // Beside the filters the question stays in sight; in the list's place the filters stand where it was.
    if (beside(page)) await expect(question(page)).toBeVisible()
    else await expect(question(page)).toBeHidden()
    // 27 buttons in the rows and the six count chips.
    expect(await missed(page), 'as the filters open').toEqual({ checked: 33, found: [] })

    // Every row filtering, so that every way back is there.
    for (const name of ['yellow power', 'pink power', 'fish', 'seed', 'platform nest', 'beak pointing left'])
      await button(page, name).click()
    for (const name of WAYS_BACK) await expect(button(page, name)).toBeVisible()
    expect(await missed(page), 'with a way back at the end of every row').toEqual({ checked: 37, found: [] })

    // And each of them does what it is there for, by a real click at its middle.
    for (const name of WAYS_BACK) await button(page, name).click()
    await expect.poll(() => pressed(page, [...POWER_NAMES, ...FOODS, ...NEST_NAMES, ...BEAKS])).toEqual([])
    await expect.poll(() => faint(page, [...POWER_NAMES, ...NEST_NAMES, ...BEAKS])).toEqual([])
    await expect.poll(() => address(page)).toBe('')
    // The question is still there, unanswered: beside the filters, or back with the list once they are hidden.
    await showList(page)
    await expect(question(page)).toBeVisible()
    await expect(question(page)).toHaveCount(1)
  }

  test('every button of the rows, and every way back, takes its own taps', async ({ page }) => {
    await everyButtonTakesItsTaps(page)
  })

  test.describe('at 1000px wide', () => {
    test.use({ viewport: { width: 1000, height: 800 } })

    test('every button of the rows, and every way back, takes its own taps', async ({ page }) => {
      await everyButtonTakesItsTaps(page)
    })
  })

  // The widths at which the form's layout changed while it went by the window's width, some
  // between them, and those on either side of the one from which the filters stand beside the list,
  // where the form is 288px wide inside whatever the window.
  test('the same holds at every width from 320px to 1400px, and no way back lies over another control', async ({ page }) => {
    test.slow()
    await openPanel(page)
    for (const name of ['yellow power', 'pink power', 'fish', 'seed', 'platform nest', 'beak pointing left'])
      await button(page, name).click()

    for (const width of [320, 340, 360, 375, 390, 414, 460, 461, 480, 500, 540, 580, 599, 600, 620, 621, 660, 700, 768, 849,
      850, 900, 950, 1000, 1050, FILTERS_BESIDE - 1, FILTERS_BESIDE, 1100, 1280, 1400]) {
      await page.setViewportSize({ width, height: 800 })
      // A window that becomes too narrow for the filters beside the list closes them: they are opened again.
      await openFilters(page)
      // A slider draws its bar at a length it works out itself, a moment after the window changes.
      await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('ngx-slider')).every(slider =>
        slider.querySelector('.ngx-slider-selection-bar').getBoundingClientRect().right <= slider.getBoundingClientRect().right + 1)),
      { message: `the sliders have followed the window to ${width}px` }).toBe(true)
      for (const name of WAYS_BACK) await expect(button(page, name), `${name} at ${width}px`).toBeVisible()
      expect(await missed(page), `at ${width}px`).toEqual({ checked: 37, found: [] })

      // A way back may touch the edge of a neighbour's box (on the narrowest screens the beaks'
      // one stands 4px inside the rulings switch's), but never covers a neighbour's middle.
      const covered = await page.evaluate(() => {
        const backs = Array.from(document.querySelectorAll('.row-clear button')).map(el => el.getBoundingClientRect())
        const others = Array.from(document.querySelectorAll(
          'app-search aside.filters [role="button"], app-search aside.filters .rulings-toggle, app-search aside.filters mat-form-field, '
          + 'app-search aside.filters .ngx-slider-pointer, app-search aside.filters .language-button'))
        return others.filter(el => {
          const box = el.getBoundingClientRect()
          const x = box.left + box.width / 2
          const y = box.top + box.height / 2
          return backs.some(back => x >= back.left && x <= back.right && y >= back.top && y <= back.bottom)
        }).map(el => el.getAttribute('aria-label') || el.className)
      })
      expect(covered, `controls whose middle a way back covers at ${width}px`).toEqual([])
    }
  })
})
