import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { test, expect, expectPath, searchBox, tabToBack, tiles } from './fixtures'

// The look of a card's page: a bar in the band's colour with "Back", the pair "Card" and "Bird"
// and the card's name; a head with the kind of card, its set and its name; the container "Card"
// with the card and what the card says; and under it the container "Bird" with what the site has
// of the bird. Behind the page is the ground and no picture.
//
// The page is read by one look (`look`), which names what is not so, on a bird with the part about
// the bird and a plate, on a bird with neither, on a bird whose beak faces neither way, on a
// hummingbird and on a bonus card, opened from the list and by the card's address. The look is
// tried on planted faults in the last test: a button of the pair that is marked when the page
// opens, a part that is gone, a cross beside "Back", a picture behind the page, and a word of the
// page that is laid out against the dialog around the page.
//
// card-page.spec.ts holds how the page behaves while it loads, way-back.spec.ts where "Back" leads
// from every place a card is opened from, and bird-side.spec.ts the part about the bird.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
type Row = { id: number, 'Common name'?: string, 'Bonus card'?: string, 'Scientific name'?: string, 'Native name'?: string, Set: string,
  'Power text'?: string, 'Beak direction'?: string, Note?: string, rulings?: { text: string }[] }
const BIRDS: Row[] = data('master.json')
const HUMMINGBIRDS: Row[] = data('hummingbirds.json')
const BONUSES: Row[] = data('bonus.json')
const PLATES: Record<string, unknown> = data('extra-assets.json').plates
const SIDES: Record<string, string> = data('bird-side/index.json').birds
// The birds that have a map of their recorded sightings. Without the part about the bird such a page
// ends with the map alone, in the element a part would stand in.
const SEEN: Record<string, string> = data('bird-sightings/index.json').birds

/** The set's name as the head says it: the name the filters give the set. */
const SETS: Record<string, string> = {
  core: 'Base game', european: 'European expansion', oceania: 'Oceania expansion', asia: 'Asia', americas: 'Americas expansion',
  promoAsia: 'Additional Asian Avians', promoUK: 'British Birds', promoCA: 'Birds of Canada',
  promoEurope: 'Birds of Continental Europe', promoNZ: 'Birds of New Zealand', promoUS: 'Birds of U.S.A.',
}
const hasSide = (card: Row) => card['Scientific name'] in SIDES
const hasPlate = (card: Row) => String(card.id) in PLATES
const hasMap = (card: Row) => card['Scientific name'] in SEEN

interface Kind {
  what: string, card: Row, kind: 'bird' | 'hummingbird' | 'bonus'
  /** Why a build can be without a card of this kind. A kind that says nothing here has to have its card. */
  noneWhen?: string
}
// The cards are found by what the build has of them, so that none is named: a bird that gets the
// part, or a plate, changes which bird is opened and no line of this file.
// A bird with neither is there only while a bird of the build is without the part and without a plate.
// On a build in which every bird has one of the two, the two tests of that kind skip themselves and say so.
const KINDS: Kind[] = [
  { what: 'a bird with the part about the bird and a plate', kind: 'bird', card: BIRDS.find(card => hasSide(card) && hasPlate(card)) },
  {
    what: 'a bird with neither', kind: 'bird', card: BIRDS.find(card => !hasSide(card) && !hasPlate(card) && card['Power text']),
    noneWhen: 'not tried: no bird of this build is without the part about the bird and without a plate',
  },
  { what: 'a bird of a promo pack with a native name', kind: 'bird', card: BIRDS.find(card => card['Native name'] && /^promo/.test(card.Set)) },
  // Its tile of the beak says "Neither" in a word that is not drawn, which is laid out inside the tile.
  { what: 'a bird whose beak faces neither way', kind: 'bird', card: BIRDS.find(card => card['Beak direction'] === 'N') },
  { what: 'a hummingbird', kind: 'hummingbird', card: HUMMINGBIRDS[0] },
  { what: 'a bonus card', kind: 'bonus', card: BONUSES[0] },
]
const nameOf = (card: Row) => card['Common name'] ?? card['Bonus card']

/** What a page is expected to have, by its card and the window. */
const wanted = (page: Page, { card, kind }: Kind, atOpening: boolean) => ({
  kind, atOpening, name: nameOf(card), scientific: card['Scientific name'] ?? '', native: card['Native name'] ?? '',
  set: SETS[card.Set], pack: /^promo/.test(card.Set), power: !!card['Power text'],
  plate: kind !== 'bonus' && hasPlate(card), side: kind !== 'bonus' && hasSide(card), map: kind !== 'bonus' && hasMap(card),
  wide: page.viewportSize().width >= 860, named: page.viewportSize().width >= 560,
})
type Wanted = ReturnType<typeof wanted>

const dialog = (page: Page) => page.getByRole('dialog')
const scroller = (page: Page) => page.locator('.card-page')
const bar = (page: Page) => page.locator('.card-page app-card-page-bar')
const back = (page: Page) => bar(page).getByRole('button', { name: 'Back', exact: true })
const pairButton = (page: Page, name: 'Card' | 'Bird') => bar(page).getByRole('button', { name, exact: true })
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

/** The card's page is open, shows what it holds and has its size, with the part about the bird where the bird has one. */
async function shown(page: Page, { card, kind }: Kind) {
  await expectPath(page, `card/${card.id}`)
  await expect(dialog(page)).toHaveAccessibleName(nameOf(card))
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(page.locator('.card-page .rail.links-pending')).toHaveCount(0)
  await expect(page.locator('.mat-mdc-dialog-surface', { has: scroller(page) })).toHaveCSS('transform', 'none')
  if (kind !== 'bonus' && hasSide(card)) await expect(page.locator('.card-page app-bird-side #sources')).toBeAttached()
  if (kind !== 'bonus' && hasMap(card)) await expect(page.locator('.card-page app-bird-side .map-frame')).toBeAttached()
  if (kind !== 'bonus' && hasPlate(card)) await expect(page.locator('.card-page app-page-plate figcaption .credit')).not.toBeEmpty()
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
}

/**
 * What is not so on the open page, each thing in a sentence. It runs in the page, on the page as
 * it is drawn, and is handed what the page is expected to have.
 */
const look = (page: Page, want: Wanted) => page.evaluate(want => {
  const found: string[] = []
  const say = (wrong: unknown, what: string) => { if (wrong) found.push(what) }
  const page = document.querySelector<HTMLElement>('.card-page')
  if (!page) return ['there is no page']
  const box = (el: Element) => el.getBoundingClientRect()
  const style = (el: Element) => getComputedStyle(el)
  const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const all = (selector: string, root: ParentNode = page) => Array.from(root.querySelectorAll<HTMLElement>(selector))
  // A value of the site's tokens, as the browser reads it for one property.
  const token = (property: 'color' | 'backgroundColor' | 'fontFamily', value: string) => {
    const probe = document.body.appendChild(document.createElement('span'))
    probe.style[property] = value
    const read = style(probe)[property]
    probe.remove()
    return read
  }

  // ---- behind the page ----
  const ground = token('backgroundColor', 'var(--ws-ground)')
  const behind = [page, ...all('.card-page-backdrop, .cdk-overlay-pane.card-page-panel, .card-page-panel mat-dialog-container, '
    + '.card-page-panel .mat-mdc-dialog-surface', document)]
  for (const el of behind) say(style(el).backgroundImage !== 'none', `a picture behind the page, on ${el.localName}.${el.classList[0]}`)
  say(style(page).backgroundColor !== ground, `the page stands on ${style(page).backgroundColor}, and the ground is ${ground}`)
  // The page is the one box that scrolls. A box of the dialog around it that holds more than it shows scrolls
  // beside the page: something of the page is then laid out against that box and not against a box of the page.
  for (let up = page.parentElement; up && !up.matches('.cdk-overlay-container'); up = up.parentElement)
    say(up.scrollHeight > up.clientHeight + 1, `a box around the page holds more than it shows: ${up.localName}.${up.classList[0]}`)
  const backdrop = document.querySelector('.card-page-backdrop')
  say(backdrop && style(backdrop).backgroundColor !== ground, 'the backdrop is not the ground')
  const sheet = page.querySelector<HTMLElement>(':scope > .sheet')
  if (!sheet) return [...found, 'the page has no sheet']
  say(box(sheet).width > 1180.5, `the page inside is ${box(sheet).width}px wide`)
  say(page.scrollWidth > page.clientWidth, 'the page scrolls sideways')

  // ---- the bar ----
  const bar = page.querySelector<HTMLElement>(':scope > app-card-page-bar')
  if (!bar) return [...found, 'the page has no bar']
  say(style(bar).position !== 'sticky' || Math.abs(box(bar).top - box(page).top) > 0.5, 'the bar does not stay at the page\'s top')
  say(box(bar).height < 60, `the bar is ${box(bar).height}px high`)
  say(style(bar).backgroundColor !== token('backgroundColor', 'var(--ws-band)'), 'the bar is not in the band\'s colour')
  say(style(bar).color !== token('color', 'var(--ws-on-band)'), 'the bar is not in the band\'s ink')
  const shown = (el: Element) => (el as HTMLElement).checkVisibility({ visibilityProperty: true }) && box(el).width > 0
  const buttons = all('button', bar).filter(shown)
  const says = buttons.map(text)
  const pair = want.kind === 'bird'
  say(says.join() !== (pair ? 'Back,Card,Bird' : 'Back'), `the bar's buttons are ${says.join(', ') || 'none'}`)
  // No cross: no button that is a sign and no word, none named "Close", no icon.
  for (const button of all('button, [role="button"]', bar))
    say(!/\p{L}{2}/u.test(text(button)) || button.getAttribute('aria-label') === 'Close', `a control of the bar says "${text(button)}"`)
  say(all('mat-icon, .material-icons, svg', bar).length, 'the bar draws an icon')
  say(all('button[aria-label="Close"], button.close', page).filter(el => !el.closest('app-bird-side')).length, 'the page has a cross')
  for (const button of buttons) say(box(button).height < 44, `"${text(button)}" is ${box(button).height}px high`)
  const group = bar.querySelector('[role="group"]')
  say(!!group !== pair, pair ? 'the pair is in no group' : 'the bar has a pair')
  if (group) {
    say(group.getAttribute('aria-label') !== 'Go to a part of this page', `the pair's group is named "${group.getAttribute('aria-label')}"`)
    const leads = all('button', group).map(button => button.getAttribute('aria-controls'))
    say(leads.join() !== 'page-card,page-bird', `the pair leads to ${leads.join(', ')}`)
    for (const id of leads) say(!page.querySelector(`section#${id}`), `the pair leads to #${id}, and the page has no such container`)
    if (want.atOpening) {
      for (const button of all('button', group))
        say(button.hasAttribute('aria-current'), `"${text(button)}" is marked when the page opens`)
    }
  }
  const name = bar.querySelector('.bar-name')
  say(!name || text(name) !== want.name, `the bar's name is "${text(name)}"`)
  say(name?.getAttribute('aria-hidden') !== 'true', 'the bar\'s name is said to a screen reader')
  say(name && (style(name).display !== 'none') !== want.named, want.named ? 'the bar has no room for the name' : 'the bar keeps room for the name')
  const home = bar.querySelector<HTMLAnchorElement>('a')
  if (!home) say(true, 'the bar has no link to the list')
  else {
    say(shown(home) !== want.wide, want.wide ? 'the link to the list is not shown' : 'the link to the list is shown in a narrow window')
    say(home.getAttribute('aria-label') !== 'Wingsearch: all cards', `the link to the list is named "${home.getAttribute('aria-label')}"`)
    say(text(home) !== 'Wingsearch', `the link to the list says "${text(home)}"`)
    say(new URL(home.href).pathname !== new URL(document.baseURI).pathname, `the link to the list leads to ${home.getAttribute('href')}`)
    const logo = home.querySelector<HTMLElement>('.logo')
    say(!/assets\/icons\/pwa\/192-any-perch\.png/.test(logo?.style.backgroundImage ?? ''), 'the link\'s bird is not the logo\'s file')
    say(all('img, svg, picture', home).length, 'the link to the list has a picture of its own')
  }

  // ---- the head ----
  const parts = Array.from(sheet.children)
  const head = parts[0]
  say(head?.localName !== 'app-card-page-head', `the sheet begins with ${head?.localName}`)
  const kinds = { bird: 'Bird card', hummingbird: 'Hummingbird card', bonus: 'Bonus card' }
  const line = text(head?.querySelector('.kind') ?? null)
  say(line !== `${kinds[want.kind]} ${want.set}`, `the head's line says "${line}"`)
  const marks = all('.kind img', head)
  say(marks.length !== (want.pack ? 2 : 1), `the head's line has ${marks.length} marks`)
  for (const mark of marks as HTMLImageElement[]) {
    say(!/assets\/icons\/png\/expansion-indicators\/[a-z_]+\.webp$/.test(mark.getAttribute('src')), `a mark of the head is ${mark.getAttribute('src')}`)
    say(!mark.complete || !mark.naturalWidth, `the mark ${mark.getAttribute('src')} is not drawn`)
  }
  const headings = all('h1', document.querySelector('.card-page-panel') ?? page)
  say(headings.length !== 1, `the page has ${headings.length} headings of the first rank`)
  const title = headings[0]
  if (title) {
    say(text(title) !== want.name || !head.contains(title), `the heading says "${text(title)}"`)
    say(style(title).fontFamily !== token('fontFamily', 'var(--ws-f-head)'), 'the name is not in the head face')
    say(title.id !== page.closest('mat-dialog-container')?.getAttribute('aria-labelledby'), 'the dialog is not named by the heading')
  }
  say(text(head.querySelector('.scientific')) !== want.scientific, `the scientific name says "${text(head.querySelector('.scientific'))}"`)
  say(text(head.querySelector('.native')) !== want.native, `the native name says "${text(head.querySelector('.native'))}"`)

  // ---- the container "Card" ----
  const labelled = (section: Element) => text(document.getElementById(section.getAttribute('aria-labelledby') ?? ''))
  const card = parts[1]
  if (!card?.matches('section#page-card.box.card-box')) return [...found, 'the head is not followed by the container "Card"']
  say(labelled(card) !== 'Card' || !card.querySelector(':scope > h2'), `the container "Card" is named "${labelled(card)}"`)
  // A container takes the focus where the bar's pair leads to it.
  say(want.kind === 'bird' && card.getAttribute('tabindex') !== '-1', 'the container "Card" cannot take the focus')
  const drawn = card.querySelector('.rail .card-content')
  const rest = card.querySelector('.cols > .rest')
  if (!drawn || !rest) return [...found, 'the container "Card" has no card, or nothing beside it']
  say(all('app-bird-card, app-hummingbird-card, app-bonus-card', drawn).length !== 1, 'the card is not drawn once')
  say(box(drawn).width > 400.5, `the card is ${box(drawn).width}px wide`)
  if (want.wide) say(box(rest).left < box(drawn).right, 'what the card says is not beside the card')
  else say(box(rest).top < box(drawn).bottom, 'what the card says is not under the card')
  const once = (selector: string, what: string, wanted = 1, root: ParentNode = sheet) =>
    say(all(selector, root).length !== wanted, `${what}: ${all(selector, root).length} on the page`)
  if (want.kind === 'bird') {
    const words = rest.querySelector(':scope > .in-words')
    say(!words, 'the card in words is not beside the card')
    say(text(words?.querySelector(':scope > h3') ?? null) !== 'The card in words', 'the card in words has no heading')
    say(words?.closest('details') || words?.querySelector('details'), 'the card in words is folded')
    once('app-card-tiles', 'the tiles of the card in words')
    const tiles = all('.tiles > .tile', words ?? sheet)
    say(tiles.length !== 8 + Number(want.power), `the card in words has ${tiles.length} tiles`)
    for (const tile of tiles) {
      const label = text(tile.querySelector('dt'))
      say(!label, 'a tile of the card in words has no label')
      const value = tile.querySelector('dd')
      say(!value || !(text(value) || value.querySelector('img')), `the tile "${label}" has no value`)
      say(!shown(tile), `the tile "${label}" is not shown`)
    }
    say(want.power && !tiles.at(-1)?.matches('.power'), 'the power is not the last tile')
    once('app-pack-beak', 'the line about the Fan Art card\'s beak', 1, words ?? sheet)
  } else say(sheet.querySelector('.in-words, app-card-tiles'), 'a card that prints no numbers has the card in words')
  once('.rulings', 'the rulings', sheet.querySelector('.rulings') ? 1 : 0, card)
  once('app-species-links', 'the links to the species', want.kind === 'bonus' ? 0 : 1, card)
  for (const fold of all('details', card)) {
    say(!fold.matches('.related'), 'the container "Card" has a fold that is not the related rulings\'')
    say(!/\(\d+\)/.test(text(fold.querySelector('summary'))), 'the fold of the related rulings does not say how many there are')
  }

  // ---- the container "Bird" ----
  const bird = parts[2]
  if (want.kind === 'bonus') {
    say(parts.length !== 2 || sheet.querySelector('#page-bird, app-fan-art, app-page-plate, app-bird-side'),
      'a bonus card\'s page has something of a bird')
    return found
  }
  if (!bird?.matches('section#page-bird.box.bird-box') || parts.length !== 3)
    return [...found, 'the container "Card" is not followed by the container "Bird", the sheet\'s last']
  say(labelled(bird) !== 'Bird' || !bird.querySelector(':scope > h2'), `the container "Bird" is named "${labelled(bird)}"`)
  say(want.kind === 'bird' && bird.getAttribute('tabindex') !== '-1', 'the container "Bird" cannot take the focus')
  const holds = Array.from(bird.children).map(el => el.localName)
  // The part's element is the last: for the part about the bird, or for the map of the bird's recorded
  // sightings alone on a bird that has a map and no part.
  const expected = ['h2', ...(want.side ? [] : ['app-propose-page']), 'app-fan-art', ...(want.plate ? ['app-page-plate'] : []),
    ...(want.side || want.map ? ['app-bird-side'] : [])]
  say(holds.join() !== expected.join(), `the container "Bird" holds ${holds.join(', ')}; expected ${expected.join(', ')}`)
  once('app-fan-art', 'the fan art')
  once('app-page-plate', 'the plate', want.plate ? 1 : 0)
  once('app-bird-side', 'the part about the bird', want.side || want.map ? 1 : 0)
  say(!want.side && bird.querySelector('app-bird-side #sources'), 'the page has a part about the bird, and the site has none for it')
  once('app-propose-page', 'the way to propose a page about the bird', want.side ? 0 : 1)
  // A page with a pair: the container is as tall as the window under the bar, so that its head can reach the bar.
  if (pair) say(box(bird).height < innerHeight - box(bar).height - 40, `the container "Bird" is ${box(bird).height}px tall`)
  const plate = bird.querySelector('app-page-plate')
  const art = bird.querySelector('app-fan-art')
  if (plate && art) {
    if (want.wide) say(box(plate).left < box(art).right - 0.5, 'the plate is not beside the fan art')
    else say(box(plate).top < box(art).bottom - 0.5, 'the plate is not under the fan art')
    say(!plate.querySelector('figcaption .credit'), 'the plate has no credit')
  }
  return found
}, want)

// ---- the page as it opens ----

for (const kind of KINDS) {
  test(`the page of ${kind.what} has the bar, the head and its containers, opened by its address`, async ({ page }) => {
    test.skip(!kind.card && !!kind.noneWhen, kind.noneWhen)
    expect(kind.card, `the build has ${kind.what}`).toBeTruthy()
    await page.goto(`card/${kind.card.id}`)
    await shown(page, kind)
    expect(await look(page, wanted(page, kind, true))).toEqual([])
    // What has the keyboard when a page opens is the page's dialog, as before.
    await expect(page.locator('mat-dialog-container')).toBeFocused()
    await expect(scroller(page)).toHaveJSProperty('scrollTop', 0)
  })

  test(`the page of ${kind.what} is the same page opened from the list`, async ({ page }) => {
    test.skip(!kind.card && !!kind.noneWhen, kind.noneWhen)
    await page.goto('./')
    await searchBox(page).fill(nameOf(kind.card))
    const tile = tiles(page).filter({ has: page.locator('.title', { hasText: nameOf(kind.card) }) }).first().locator('mat-card')
    await tile.click()
    await shown(page, kind)
    expect(await look(page, wanted(page, kind, true))).toEqual([])
    await expect(page.locator('mat-dialog-container')).toBeFocused()

    // "Back" leads to the list as it was, with the keyboard on the tile.
    await back(page).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(tile).toBeFocused()
    await expect(searchBox(page)).toHaveValue(nameOf(kind.card))
  })
}

// ---- the pair ----

const WHOLE = KINDS[0]
/** How far a container's top stands under the bar's foot, and which button of the pair is marked. */
const pairAt = (page: Page) => page.evaluate(() => {
  const foot = document.querySelector('.card-page app-card-page-bar').getBoundingClientRect().bottom
  const under = (id: string) => Math.round((document.getElementById(id).getBoundingClientRect().top - foot) * 10) / 10
  return {
    card: under('page-card'), bird: under('page-bird'),
    marked: Array.from(document.querySelectorAll('.card-page app-card-page-bar .pair button[aria-current="true"]')).map(b => b.textContent.trim()),
    focus: document.activeElement?.id || document.activeElement?.localName,
  }
})

test('a press on a button of the pair brings its container\'s head up to the bar and gives the container the focus', async ({ page, isMobile }) => {
  await page.goto(`card/${WHOLE.card.id}`)
  await shown(page, WHOLE)
  expect((await pairAt(page)).marked, 'marked when the page opens').toEqual([])

  for (const [name, id] of [['Bird', 'page-bird'], ['Card', 'page-card'], ['Bird', 'page-bird']] as const) {
    if (isMobile) await pairButton(page, name).tap()
    else await pairButton(page, name).click()
    await expect(page.locator(`#${id}`)).toBeFocused()
    await expect.poll(async () => (await pairAt(page)).marked, `the pair after "${name}"`).toEqual([name])
    const at = await pairAt(page)
    const under = id === 'page-bird' ? at.bird : at.card
    expect(under, `the head of the container "${name}" under the bar`).toBeGreaterThanOrEqual(-0.5)
    expect(under, `the head of the container "${name}" under the bar`).toBeLessThanOrEqual(8)
    // The container is named for a screen reader by its heading, which is in sight under the bar.
    await expect(page.locator(`#${id} > h2`)).toBeInViewport()
    await expect(page.locator(`#${id}`)).toHaveAccessibleName(name)
  }
  // Nothing of the page is hidden by the pair: both containers and everything in them are still there.
  expect(await look(page, wanted(page, WHOLE, false))).toEqual([])
})

test('the pair works from the keyboard: Enter and Space on a button, and Tab goes on from the container', async ({ page }) => {
  await page.goto(`card/${WHOLE.card.id}`)
  await shown(page, WHOLE)
  await tabToBack(page)
  await page.keyboard.press('Tab')
  await expect(pairButton(page, 'Card')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(pairButton(page, 'Bird')).toBeFocused()
  // The keyboard shows on it.
  expect(await pairButton(page, 'Bird').evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid')
  await page.keyboard.press('Enter')
  await expect(page.locator('#page-bird')).toBeFocused()
  await expect.poll(async () => (await pairAt(page)).marked).toEqual(['Bird'])
  // The next stop is inside the container, and it is not under the bar.
  await page.keyboard.press('Tab')
  const next = await page.evaluate(() => {
    const on = document.activeElement
    const foot = document.querySelector('.card-page app-card-page-bar').getBoundingClientRect().bottom
    return { inside: !!on.closest('#page-bird'), under: on.getBoundingClientRect().top - foot }
  })
  expect(next.inside, 'the stop after the container "Bird" is inside it').toBe(true)
  expect(next.under).toBeGreaterThanOrEqual(0)

  await pairButton(page, 'Card').focus()
  await page.keyboard.press('Space')
  await expect(page.locator('#page-card')).toBeFocused()
  await expect.poll(async () => (await pairAt(page)).marked).toEqual(['Card'])
})

test('the marks of the pair follow the page as it is scrolled, and neither is marked at the page\'s head', async ({ page }) => {
  await page.goto(`card/${WHOLE.card.id}`)
  await shown(page, WHOLE)
  const to = async (place: (at: { card: number, bird: number }) => number) => {
    const at = await pairAt(page)
    await scroller(page).evaluate((el, by) => el.scrollBy(0, by), place(at))
  }
  const marked = () => expect.poll(async () => (await pairAt(page)).marked)
  await marked().toEqual([])
  // A little short of the bar, the container "Card" has not reached it.
  await to(at => at.card - 20)
  await marked().toEqual([])
  await to(at => at.card)
  await marked().toEqual(['Card'])
  // Until the container "Bird" reaches the bar, the page is in the container "Card".
  await to(at => at.bird - 20)
  await marked().toEqual(['Card'])
  await to(at => at.bird)
  await marked().toEqual(['Bird'])
  await scroller(page).evaluate(el => el.scrollTo(0, el.scrollHeight))
  await marked().toEqual(['Bird'])
  await to(at => at.bird - 20)
  await marked().toEqual(['Card'])
  await scroller(page).evaluate(el => el.scrollTo(0, 0))
  await marked().toEqual([])
  // The marked button is told by more than its colour, and the bar is as it was.
  await to(at => at.card)
  await marked().toEqual(['Card'])
  const told = await pairButton(page, 'Card').evaluate(el => [getComputedStyle(el).fontWeight, getComputedStyle(el).textDecorationLine])
  expect(told).toEqual(['700', 'underline'])
})

test('a page that goes on to another card has neither button marked again', async ({ page }) => {
  // A bird one of whose own rulings leads to another bird's page: many lead to the bird itself.
  const others = (card: Row) => (card.rulings ?? []).flatMap(ruling => [...ruling.text.matchAll(/applink=["']\/card\/(\d+)/g)])
    .map(found => Number(found[1])).filter(id => id !== card.id && BIRDS.some(bird => bird.id === id))
  const from = BIRDS.find(card => others(card).length)
  expect(from, 'a bird whose ruling links to another bird').toBeTruthy()
  const to = others(from)[0]
  const kind: Kind = { what: 'a bird', kind: 'bird', card: from }
  await page.goto(`card/${from.id}`)
  await shown(page, kind)
  await pairButton(page, 'Card').click()
  await expect.poll(async () => (await pairAt(page)).marked).toEqual(['Card'])
  await page.locator(`.card-page .rulings [applink="/card/${to}"]`).first().dispatchEvent('click')
  await expectPath(page, `card/${to}`)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect.poll(async () => (await pairAt(page).catch(() => ({ marked: ['no pair'] }))).marked.filter(name => name !== 'no pair')).toEqual([])
  await expect(scroller(page)).toHaveJSProperty('scrollTop', 0)
})

// ---- the bar over the page ----

test('Tab through the whole page never leaves the keyboard on a control that is under the bar, down the page and up again', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(`card/${WHOLE.card.id}`)
  await shown(page, WHOLE)
  // On a phone the related rulings are folded; they are walked open.
  await page.locator('.card-page details:not([open]) > summary').evaluateAll(lines => lines.forEach((line: HTMLElement) => line.click()))
  const where = () => page.evaluate(() => {
    const on = document.activeElement as HTMLElement
    const bar = document.querySelector('.card-page app-card-page-bar')
    const [at, foot] = [on.getBoundingClientRect(), bar.getBoundingClientRect().bottom]
    const words = (on.getAttribute('aria-label') ?? on.textContent).replace(/\s+/g, ' ').trim().slice(0, 40)
    return {
      inPage: !!on.closest('.card-page'), inBar: bar.contains(on), what: `${on.localName}.${on.className} "${words}"`,
      // A control is under the bar when its top is above the bar's foot while any of it is below the window's top.
      hidden: !bar.contains(on) && at.height > 0 && at.top < foot - 0.5 && at.bottom > 0,
      at: `${Math.round(at.top)} to ${Math.round(at.bottom)}, the bar ends at ${Math.round(foot)}`,
    }
  })
  const under: string[] = []
  let stops = 0
  for (const key of ['Tab', 'Shift+Tab']) {
    // The page's dialog holds the keyboard, so the walk comes round to where it began.
    const begins = key === 'Tab' ? null : (await where()).what
    for (let presses = 0; presses < 400; presses++) {
      await page.keyboard.press(key)
      const on = await where()
      if (!on.inPage) continue
      if (on.hidden) under.push(`${key}: ${on.what} at ${on.at}`)
      stops++
      if (key === 'Tab' ? on.inBar && presses > 3 : on.what === begins) break
    }
  }
  expect(stops, 'stops of the walk').toBeGreaterThan(20)
  expect(under, 'controls that had the keyboard under the bar').toEqual([])
})

test('the bar stays at the top over the page, and names the card once the page\'s heading is out of view', async ({ page }) => {
  await page.goto(`card/${WHOLE.card.id}`)
  await shown(page, WHOLE)
  const name = bar(page).locator('.bar-name')
  await expect(name).not.toHaveClass(/shown/)
  await scroller(page).evaluate(el => el.scrollTo(0, 600))
  await expect(name).toHaveClass(/shown/)
  expect((await bar(page).boundingBox()).y).toBe(0)
  expect(await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 30)?.closest('app-card-page-bar'))).toBe(true)
  // Where the bar has room for the name it is in sight, and a screen reader is not told it twice.
  if (page.viewportSize().width >= 560) await expect(name).toBeVisible()
  else await expect(name).toBeHidden()
  await expect(name).toHaveAttribute('aria-hidden', 'true')
  await scroller(page).evaluate(el => el.scrollTo(0, 0))
  await expect(name).not.toHaveClass(/shown/)
})

for (const [width, home, named] of [[559, false, false], [560, false, true], [859, false, true], [860, true, true]] as const) {
  test(`at ${width}px the bar ${home ? 'has' : 'has no'} link to the list and ${named ? 'has' : 'has no'} room for the card's name`,
    async ({ page, isMobile }) => {
      test.skip(isMobile, 'the widths between a phone\'s and a desk\'s, in a window')
      await page.setViewportSize({ width, height: 800 })
      await page.goto(`card/${WHOLE.card.id}`)
      await shown(page, WHOLE)
      expect(await look(page, wanted(page, WHOLE, true))).toEqual([])
      await expect(bar(page).getByRole('link')).toHaveCount(home ? 1 : 0)
      expect(await bar(page).locator('.bar-name').evaluate(el => getComputedStyle(el).display !== 'none')).toBe(named)
      // The bar's controls stand in one row, inside the window.
      const boxes = await bar(page).locator('a, button').evaluateAll(all => all.filter(el => el.getBoundingClientRect().width > 0)
        .map(el => { const at = el.getBoundingClientRect(); return [at.left, at.right, at.top, at.bottom] }))
      for (const [left, right] of boxes) expect(left >= 0 && right <= width, 'a control of the bar inside the window').toBe(true)
      boxes.slice(1).forEach(([left], i) => expect(left, 'the controls of the bar side by side').toBeGreaterThanOrEqual(boxes[i][1]))
    })
}

test('the bar\'s link to the list leaves the card for the list, from 860px', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone\'s bar has no such link')
  await page.goto('./')
  await searchBox(page).fill(nameOf(WHOLE.card))
  await tiles(page).filter({ has: page.locator('.title', { hasText: nameOf(WHOLE.card) }) }).first().locator('mat-card').click()
  await shown(page, WHOLE)
  await bar(page).getByRole('link', { name: 'Wingsearch: all cards', exact: true }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expectPath(page, '')
  // The list as the visitor has it: the search stays in its field and in the address, and the card
  // is the one before in the history.
  await expect(searchBox(page)).toHaveValue(nameOf(WHOLE.card))
  await expect(tiles(page)).toHaveCount(1)
  await page.goBack()
  await shown(page, WHOLE)
})

// ---- the look finds what it is there for ----

test('the look names a marked button, a part that is gone, a cross beside "Back" and a picture behind the page', async ({ page }) => {
  await page.goto(`card/${WHOLE.card.id}`)
  await shown(page, WHOLE)
  const want = wanted(page, WHOLE, true)
  expect(await look(page, want), 'the page as it is').toEqual([])
  /** Plants a fault in the open page, reads the page, and puts the page back as it was. */
  const planted = async (plant: () => (() => void)) => {
    const undo = await page.evaluateHandle(plant)
    const found = await look(page, want)
    await undo.evaluate(back => back())
    expect(await look(page, want), 'the page with the fault taken out again').toEqual([])
    return found
  }

  expect(await planted(() => {
    const button = document.querySelector('.card-page app-card-page-bar .pair .to-card')
    button.setAttribute('aria-current', 'true')
    return () => button.removeAttribute('aria-current')
  }), 'a button of the pair that is marked when the page opens').toEqual(['"Card" is marked when the page opens'])

  expect(await planted(() => {
    const part = document.querySelector('.card-page app-fan-art')
    const [parent, next] = [part.parentNode, part.nextSibling]
    part.remove()
    return () => parent.insertBefore(part, next)
  }), 'a part that is gone').toEqual(expect.arrayContaining(['the fan art: 0 on the page']))

  expect(await planted(() => {
    const words = document.querySelector('.card-page .in-words')
    const [parent, next] = [words.parentNode, words.nextSibling]
    words.remove()
    return () => parent.insertBefore(words, next)
  }), 'the card in words gone').toEqual(expect.arrayContaining(['the card in words is not beside the card']))

  const cross = await planted(() => {
    const bar = document.querySelector('.card-page app-card-page-bar')
    const cross = bar.appendChild(document.createElement('button'))
    cross.className = 'close'
    cross.setAttribute('aria-label', 'Close')
    cross.textContent = '×'
    return () => cross.remove()
  })
  expect(cross, 'a cross beside "Back"').toEqual(expect.arrayContaining(['a control of the bar says "×"', 'the page has a cross']))

  expect(await planted(() => {
    const behind = document.querySelector<HTMLElement>('.card-page-backdrop')
    behind.style.backgroundImage = 'url(assets/background.webp)'
    return () => { behind.style.backgroundImage = '' }
  }), 'a picture behind the page').toEqual(['a picture behind the page, on div.cdk-overlay-backdrop'])

  // A word that is taken out of the flow in a tile that is a box like any other: it is laid out against the
  // dialog, as far down it as the tile stands down the page, which here is made further than the window is tall.
  expect(await planted(() => {
    const tile = document.querySelector<HTMLElement>('.card-page app-card-tiles .tile')
    const word = tile.querySelector('dd').appendChild(document.createElement('span'))
    word.className = 'visually-hidden'
    word.textContent = 'Neither'
    tile.style.position = 'static'
    tile.style.marginTop = '2000px'
    return () => { word.remove(); tile.style.position = ''; tile.style.marginTop = '' }
  }), 'a word of the page laid out against the dialog around it').toEqual(expect.arrayContaining(['a box around the page holds more than it shows: div.mat-mdc-dialog-surface']))
})
