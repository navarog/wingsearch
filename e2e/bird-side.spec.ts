import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserContext, Page, chromium } from '@playwright/test'
import { test, expect, expectPath } from './fixtures'
import { type PaintedText, paintedTexts } from './contrast'
import { type Shift, watchThePage } from './page-watch'

// "The bird" on a card's page: what old books say about the bird itself, after what the card says.
// A few birds have it. Every sentence, number and picture line of it has a record in the repository
// (scripts/bird-side/record), and test/bird-side.test.mjs holds the pages' files to that record. These
// tests hold the page as a browser draws it to the same record, and to what a page of the site owes
// its visitor: nothing reaches sideways, nothing lies over something else, the small "i" after a
// statement works from the keyboard and under a finger, and no other host is asked for anything.
//
// The birds are taken from the list the site ships, so a bird that is added is tested without a line
// here.

const repo = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8')
const table = (file: string) => {
  const [head, ...lines] = repo(file).split('\n').filter(Boolean)
  const columns = head.split('\t')
  return lines.map(line => Object.fromEntries(line.split('\t').map((cell, k) => [columns[k], cell])))
}
const CARDS: { id: number, 'Common name': string, 'Scientific name': string }[] = JSON.parse(repo('src/assets/data/master.json'))
const BIRDS = Object.keys(JSON.parse(repo('src/assets/data/bird-side/index.json')).birds).map(bird => {
  const card = CARDS.find(c => c['Scientific name'] === bird)
  return { bird, id: card.id, name: card['Common name'] }
})
const FACTS = table('scripts/bird-side/record/FACTS.tsv')
const TEXTS = table('scripts/bird-side/record/PAGE-TEXTS.tsv')
const LABELS = repo('scripts/bird-side/labels.txt').split('\n').filter(line => line.trim() && !line.startsWith('#'))

/** The marks a made text stands under: `data-<mark>` holds the key of its line in PAGE-TEXTS.tsv. */
const MARKS = ['source', 'passage', 'credit', 'whose', 'conv', 'numlabel', 'looked', 'axis']
/** What may stand outside every mark: the marks of a quotation and of a cut, and punctuation. */
const LOOSE = '^[\\s“”…·(),.;:—–-]*$'

const side = (page: Page) => page.locator('app-bird-side')

async function open(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(side(page).locator('.p-sources')).toBeAttached()
  // A page holds back what its sheet holds until its symbols and its fonts are here.
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

/** Everything the bird side shows, with every box opened once: by mark, and what is outside every mark. */
const drawn = (page: Page) => page.evaluate(async ({ marks, loose }) => {
  const root = document.querySelector<HTMLElement>('app-bird-side')
  const dialog = root.querySelector('dialog')
  const LOOSE = new RegExp(loose, 'u')
  const all = ['fact', 'label', 'card', ...marks].map(mark => `[data-${mark}]`).join(', ')
  const out = { facts: [] as string[], texts: [] as string[], labels: [] as string[], strays: [] as string[], card: [] as string[] }
  const take = (from: HTMLElement) => {
    for (const el of from.querySelectorAll<HTMLElement>('[data-fact]')) out.facts.push(`${el.dataset.fact}\t${el.textContent}`)
    for (const mark of marks)
      for (const el of from.querySelectorAll<HTMLElement>(`[data-${mark}]`)) out.texts.push(`${mark}\t${el.dataset[mark]}\t${el.textContent}`)
    // A picture's description: the place's own until the picture is there, then the picture's.
    for (const el of from.querySelectorAll<HTMLElement>('[data-place]'))
      out.texts.push(`alt\t${el.dataset.place}\t${el.getAttribute('aria-label') ?? el.querySelector('img')?.alt ?? ''}`)
    for (const el of from.querySelectorAll<HTMLElement>('[data-label]')) out.labels.push(el.textContent)
    for (const el of from.querySelectorAll<HTMLElement>('[data-card]')) out.card.push(el.textContent)
    const walker = document.createTreeWalker(from, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (!node.parentElement.closest(all) && !LOOSE.test(node.textContent)) out.strays.push(node.textContent.trim())
    for (const el of from.querySelectorAll('[aria-label], [title], [placeholder]')) {
      const said = el.getAttribute('aria-label') ?? el.getAttribute('title') ?? el.getAttribute('placeholder')
      // What a screen reader is told and a reader does not see is a text of the page too.
      if (el.matches('button.i, dialog')) out.labels.push(said.slice(0, said.indexOf(': ')))
      else if (el.matches('[data-place]')) continue
      else out.labels.push(said)
    }
  }
  take(root)
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  for (const button of root.querySelectorAll<HTMLButtonElement>('button.i')) {
    button.click()
    await frame()
    if (!dialog.open || !dialog.querySelector('.pop-body')) out.strays.push(`the box of “${button.getAttribute('aria-label')}” did not open`)
    if (dialog.getAttribute('aria-label') !== button.getAttribute('aria-label')) out.strays.push(`the box of “${button.getAttribute('aria-label')}” has another name`)
    take(dialog)
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }))
    dialog.close()
    await closed
  }
  return out
}, { marks: MARKS, loose: LOOSE })

/**
 * What is wrong with the layout of the bird side as it stands: something that reaches past the sheet,
 * a page that scrolls sideways, an "i" that is cut or lies on another, numbers of a ruler on each
 * other, a bar's row whose parts overlap. On a phone also: a finger's area under 44px, or two that
 * overlap.
 */
const layout = (page: Page, phone: boolean) => page.evaluate(phone => {
  const wrong: string[] = []
  const root = document.querySelector<HTMLElement>('app-bird-side')
  const scroller = document.querySelector('.card-page')
  const sheet = document.querySelector('.sheet')
  const pad = parseFloat(getComputedStyle(sheet).paddingLeft)
  const inside = { left: sheet.getBoundingClientRect().left + pad - 0.5, right: sheet.getBoundingClientRect().right - pad + 0.5 }
  const name = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 50) || el.className
  const words = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect() }
  const over = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5

  if (scroller.scrollWidth > scroller.clientWidth) wrong.push(`the page scrolls sideways: ${scroller.scrollWidth}px in ${scroller.clientWidth}px`)
  if (document.documentElement.scrollWidth > window.innerWidth) wrong.push('the window scrolls sideways')
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('dialog') || !el.getClientRects().length) continue
    const box = el.getBoundingClientRect()
    if (box.left < inside.left || box.right > inside.right) wrong.push(`“${name(el)}” (${el.tagName.toLowerCase()}.${el.className}) reaches past the sheet`)
  }
  // the numbers under a ruler, and the unit after them
  for (const axis of root.querySelectorAll('.r-axis')) {
    const numbers = [...axis.querySelectorAll('.t'), axis.querySelector('.r-val')].map(words)
    for (let k = 1; k < numbers.length; k++)
      if (numbers[k].left < numbers[k - 1].right + 1) wrong.push(`two numbers of a ruler touch: ${Math.round(numbers[k - 1].right)} and ${Math.round(numbers[k].left)}`)
  }
  // a row of a ruler: the name, the bar's track and the number stand clear of each other
  for (const row of root.querySelectorAll('.r-row')) {
    const cells = [...row.children].filter(cell => cell.getClientRects().length).map(cell => cell.getBoundingClientRect())
    for (let a = 0; a < cells.length; a++)
      for (let b = a + 1; b < cells.length; b++)
        if (over(cells[a], cells[b])) wrong.push(`the parts of a ruler’s row overlap: “${name(row)}”`)
  }
  // the picture stands clear of the facts beside or under it
  const hero = root.querySelector('figure.hero')?.getBoundingClientRect()
  const list = root.querySelector('.facts')?.getBoundingClientRect()
  if (hero && list && over(hero, list)) wrong.push('the picture lies over the fun facts')
  // the year and the names of the list of names
  for (const row of root.querySelectorAll('.namelist > li'))
    if (over(row.querySelector('.y').getBoundingClientRect(), row.querySelector('.nm').getBoundingClientRect())) wrong.push(`a year lies over its name: “${name(row)}”`)

  // a link that leaves the site stands on the line of the text before it
  const lines = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return [...range.getClientRects()].filter(line => line.width > 0) }
  for (const link of root.querySelectorAll<HTMLElement>('a.out')) {
    const before = link.previousElementSibling
    if (link.closest('dialog') || !link.getClientRects().length || !before) continue
    const [text, own] = [lines(before.matches('a.out') ? before.querySelector('span') : before).pop(), lines(link.querySelector('span'))[0]]
    // on one line: the link's box begins where the text ends, and the two share some height
    const box = link.getBoundingClientRect()
    const sameLine = text && own && box.left > text.right - 2 && Math.min(text.bottom, box.bottom) - Math.max(text.top, box.top) > 4
    if (sameLine && Math.abs(text.bottom - own.bottom) > 1)
      wrong.push(`the link “${name(link)}” stands ${Math.round(own.bottom - text.bottom)}px under the line of the text before it`)
  }

  // every "i": whole, and clear of every other
  const buttons = [...root.querySelectorAll<HTMLElement>('button.i')]
  const rings = buttons.map(button => button.getBoundingClientRect())
  rings.forEach((ring, k) => {
    if (Math.abs(ring.width - 24) > 0.5 || Math.abs(ring.height - 24) > 0.5) wrong.push(`the “i” of “${name(buttons[k])}” is not a whole ring`)
    for (let j = k + 1; j < rings.length; j++) if (over(ring, rings[j])) wrong.push(`two “i” lie on each other: “${name(buttons[k])}” and “${name(buttons[j])}”`)
  })
  if (phone) {
    // a finger's area: the ring's own 44px, a link's box
    const targets = [...buttons, ...root.querySelectorAll<HTMLElement>('a.out')].filter(el => !el.closest('dialog') && el.getClientRects().length)
    const areas = targets.map(el => {
      const box = el.getBoundingClientRect()
      if (!el.matches('button.i')) return box
      const reach = getComputedStyle(el, '::after')
      const [width, height] = [parseFloat(reach.width), parseFloat(reach.height)]
      return new DOMRect(box.left + box.width / 2 - width / 2, box.top + box.height / 2 - height / 2, width, height)
    })
    areas.forEach((area, k) => {
      if (area.height < 44 || targets[k].matches('button.i') && area.width < 44)
        wrong.push(`the finger’s area of “${name(targets[k])}” is ${Math.round(area.width)}×${Math.round(area.height)}px`)
      for (let j = k + 1; j < areas.length; j++)
        if (over(area, areas[j])) wrong.push(`two fingers’ areas overlap: “${name(targets[k])}” and “${name(targets[j])}”`)
    })
  }
  return [...new Set(wrong)]
}, phone)

test('every text under “The bird” is a statement, a made text or a label, and is the text on record', async ({ page }) => {
  for (const { bird, id, name } of BIRDS) {
    await open(page, id)
    const on = await drawn(page)
    const where = `${name} (card/${id})`

    expect(on.strays, `${where}: texts outside every mark`).toEqual([])
    // Every statement the page shows has its lines, with these words, and every line is shown.
    expect([...new Set(on.facts)].sort(), `${where}: statements against FACTS.tsv`)
      .toEqual([...new Set(FACTS.filter(row => row.bird === bird).map(row => `${row.fact}\t${row.shown}`))].sort())
    // Every other text is a line of PAGE-TEXTS.tsv, and every line is shown: the passages and where they
    // stand, whose words they are, the figures behind the numbers, the pictures' lines, the rulers' numbers.
    expect([...new Set(on.texts)].sort(), `${where}: made texts against PAGE-TEXTS.tsv`)
      .toEqual([...new Set(TEXTS.filter(row => row.bird === bird).map(row => `${row.mark}\t${row.key}\t${row.text}`))].sort())
    // What is left is the site's own words, each a line of the list of labels.
    expect([...new Set(on.labels)].filter(label => !LABELS.includes(label)), `${where}: labels that are not in labels.txt`).toEqual([])
    expect(new Set(on.card), `${where}: the bird’s own bar is named as its card names it`).toEqual(new Set([name]))

    // The parts in their order, under one heading that follows the page's own.
    expect(await page.locator('.card-page :is(h1, h2, h3, h4)').evaluateAll(headings => headings
      .filter(h => h.closest('app-bird-side') || h.tagName === 'H1').map(h => `${h.tagName} ${h.textContent.trim()}`)), where)
      .toEqual([`H1 ${name}`, 'H2 The bird', 'H3 Fun facts', 'H3 What it eats', 'H3 How it’s built', 'H3 Where it lives', 'H3 The name', 'H3 Sources'])
    expect(await page.locator('.sheet > *').last().evaluate(part => part.tagName), `${where}: the bird side is the last part`).toBe('APP-BIRD-SIDE')

    // A bar is as wide as its number says: the number as the page shows it, of the ruler's end.
    const bars = await side(page).locator('[data-bar]').evaluateAll(all => all.map((bar: HTMLElement) => ({
      entry: bar.dataset.bar, end: Number(bar.dataset.end), share: bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width,
    })))
    expect(bars.length, where).toBeGreaterThan(2)
    for (const bar of bars) {
      const shown = FACTS.find(row => row.bird === bird && row.kind === 'number' && row.entry === bar.entry).shown
      const amount = Number(/(\d+(?:\.\d+)?)\s*(cm|%)$/.exec(shown)[1])
      expect(Math.abs(bar.share - amount / bar.end), `${where}: the bar of ${bar.entry} (${shown} of ${bar.end})`).toBeLessThanOrEqual(0.006)
    }

    // What is only drawn is hidden from a screen reader, and each "i" has a name of its own.
    expect(await side(page).locator('svg, .r-axis, mat-icon').evaluateAll(all => all.filter(el => !el.closest('[aria-hidden="true"]')).length), where).toBe(0)
    const names = await side(page).locator('button.i').evaluateAll(all => all.map(button => button.getAttribute('aria-label')))
    expect(new Set(names).size, `${where}: the names of the “i”`).toBe(names.length)
  }
})

test('the check of the texts finds a text that is outside every mark', async ({ page }) => {
  await open(page, BIRDS[0].id)
  await side(page).locator('.facts li').first().evaluate(fact => fact.appendChild(document.createTextNode('It is the only bird of its kind.')))

  expect((await drawn(page)).strays).toEqual(['It is the only bird of its kind.'])
})

test('nothing of the bird side reaches sideways or lies on something else, at the widths where its layout changes', async ({ page, isMobile }) => {
  // The break points are 760, 900 and 1000px; the sheet is at its widest from 1240px.
  const widths = isMobile ? [320, 360, 390, 414, 600, 760] : [761, 900, 901, 1000, 1001, 1199, 1280, 1536]
  const height = page.viewportSize().height
  for (const { id, name } of BIRDS) {
    await open(page, id)
    for (const width of widths) {
      await page.setViewportSize({ width, height })
      expect(await layout(page, isMobile), `${name} at ${width}px`).toEqual([])
    }
    await page.setViewportSize({ width: widths[0], height })
  }
})

test('with the reader’s text at 20 and 24px the bird side is whole on a narrow phone', async ({ baseURL, isMobile }) => {
  test.skip(!isMobile, 'a phone’s widths')
  test.slow()
  // The text size a reader sets in the browser. A page cannot set it, so the browser is started with it.
  for (const size of [20, 24]) {
    const browser = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${size}`] })
    try {
      const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
      await alone(context, baseURL)
      const page = await context.newPage()
      for (const { id, name } of BIRDS) {
        await open(page, id)
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), 'the text size took').toBe(`${size}px`)
        for (const width of [320, 360, 390]) {
          await page.setViewportSize({ width, height: 700 })
          expect(await layout(page, true), `${name} at ${width}px, text ${size}px`).toEqual([])
        }
        await page.setViewportSize({ width: 320, height: 700 })
        // A long box at that size: "Close" stays above the text, and the text scrolls under nothing.
        await side(page).locator('button.i').first().evaluate((button: HTMLElement) => button.click())
        expect(await boxLayout(page), `${name}: the box at 320px, text ${size}px`).toEqual([])
      }
    } finally {
      await browser.close()
    }
  }
})

/** A context of a browser this file started itself asks no other host for anything either. */
async function alone(context: BrowserContext, baseURL: string) {
  const origin = new URL(baseURL).origin
  await context.route(url => /^(https?|wss?):/.test(url.href) && !url.href.startsWith(origin), route => route.abort('blockedbyclient'))
}

/** What is wrong with the open box: it reaches past the window, or its text can pass under "Close". */
const boxLayout = (page: Page) => page.evaluate(async () => {
  const wrong: string[] = []
  await new Promise(resolve => requestAnimationFrame(resolve))
  const dialog = document.querySelector('app-bird-side dialog')
  const box = dialog.getBoundingClientRect()
  const head = dialog.querySelector('.pop-head').getBoundingClientRect()
  const close = dialog.querySelector('button.shut').getBoundingClientRect()
  const body = dialog.querySelector('.pop-body')
  if (!body) return ['the box did not open']
  if (box.left < 0 || box.top < 0 || box.right > window.innerWidth || box.bottom > window.innerHeight) wrong.push('the box reaches past the window')
  if (close.bottom > head.bottom + 0.5 || close.left < box.left || close.right > box.right) wrong.push('“Close” is not whole in the head of the box')
  body.scrollTop = body.scrollHeight
  const text = body.getBoundingClientRect()
  if (text.top < head.bottom - 0.5) wrong.push('the text of the box reaches under “Close”')
  if (getComputedStyle(body).overflowY !== 'auto' || body.scrollWidth > body.clientWidth) wrong.push('the text of the box does not scroll up and down only')
  if (text.bottom > box.bottom + 0.5) wrong.push('the text of the box reaches past the box')
  return wrong
})

test('the small “i” opens its box from the keyboard, the box keeps Escape to itself, and the focus comes back', async ({ page }) => {
  const { id, name } = BIRDS[0]
  await open(page, id)
  const button = side(page).getByRole('button', { name: 'Where this is from: Its bill curves to the right.' })
  await button.focus()
  await page.keyboard.press('Enter')

  // A dialog named after the statement, with "Close" first; the rest of the page cannot be reached.
  const box = page.getByRole('dialog', { name: 'Where this is from: Its bill curves to the right.' })
  await expect(box).toBeVisible()
  await expect(box.getByRole('button', { name: 'Close' })).toBeFocused()
  await expect(box.locator('blockquote')).toHaveCount(2)
  expect(await boxLayout(page)).toEqual([])
  // Tab stays in the box: "Close", the links to the scans, and round again.
  const links = await box.getByRole('link').count()
  for (let k = 0; k < links; k++) {
    await page.keyboard.press('Tab')
    await expect(box.getByRole('link').nth(k)).toBeFocused()
  }
  // A link to the scan leaves the site as the site's other outward links do.
  await expect(box.getByRole('link').first()).toHaveAttribute('target', '_blank')
  await expect(box.getByRole('link').first()).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(box.getByRole('link').first()).toHaveAttribute('href', /^https:\/\/archive\.org\/details\//)

  // Escape closes the box and not the page behind it.
  await page.keyboard.press('Escape')
  await expect(box).toBeHidden()
  await expectPath(page, `card/${id}`)
  await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
  await expect(button).toBeFocused()

  // Space opens it too, and "Close" closes it.
  await page.keyboard.press('Space')
  await expect(box).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(box).toBeHidden()
  await expect(button).toBeFocused()

  // The longest box: the keys that scroll reach its text, which never passes under "Close".
  const longest = await side(page).locator('button.i').evaluateAll(async (buttons: HTMLElement[]) => {
    const dialog = document.querySelector<HTMLDialogElement>('app-bird-side dialog')
    let best = { at: 0, height: 0 }
    for (const [at, button] of buttons.entries()) {
      button.click()
      await new Promise(resolve => requestAnimationFrame(resolve))
      const height = dialog.querySelector('.pop-body').scrollHeight
      if (height > best.height) best = { at, height }
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }))
      dialog.close()
      await closed
    }
    return best.at
  })
  // In a low window, so that the box is longer than the window on a wide screen too.
  await page.setViewportSize({ width: page.viewportSize().width, height: 420 })
  await side(page).locator('button.i').nth(longest).focus()
  await page.keyboard.press('Enter')
  const text = page.locator('app-bird-side dialog .pop-body')
  await expect(text).toBeVisible()
  expect(await text.evaluate(body => body.scrollHeight > body.clientHeight), 'the longest box is longer than the window').toBe(true)
  await page.keyboard.press('End')
  await expect.poll(() => text.evaluate(body => Math.round(body.scrollTop + body.clientHeight - body.scrollHeight))).toBe(0)
  expect(await boxLayout(page)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toBeVisible()
})

test('on a first visit, with the cookie question unanswered, every control of the bird side takes its own press', async ({ page, guard, isMobile }) => {
  // The widths at which the cookie question stands in another place of the page behind.
  for (const width of isMobile ? [390] : [1280, 1000]) {
    await page.setViewportSize({ width, height: page.viewportSize().height })
    for (const { id, name } of BIRDS) {
      await open(page, id)
      expect(await page.evaluate(() => document.cookie), 'the question is unanswered').not.toContain('consent')
      // Every "i" and every link that leaves the site: each is what lies at its own middle, also
      // at the foot of the screen, where a question that floats would lie.
      const pressed = await side(page).evaluate(root => {
        const controls = [...root.querySelectorAll<HTMLElement>('button.i, a.out')].filter(el => !el.closest('dialog'))
        const under: string[] = []
        for (const el of controls) {
          el.scrollIntoView({ block: 'end', behavior: 'instant' })
          const box = el.getBoundingClientRect()
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          if (el !== hit && !el.contains(hit)) under.push(el.getAttribute('aria-label') ?? el.textContent.trim())
        }
        return { controls: controls.length, links: root.querySelectorAll('.p-sources a.out').length, under }
      })
      expect(pressed.controls, `${name} at ${width}px: the controls of the bird side`).toBeGreaterThan(20)
      expect(pressed.links, `${name} at ${width}px: the links of the sources`).toBeGreaterThan(2)
      expect(pressed.under, `${name} at ${width}px: controls that something else lies over at their middle`).toEqual([])
      // A press on an "i" opens its box, and a press on "Close" closes it.
      const button = side(page).locator('button.i').first()
      await (isMobile ? button.tap() : button.click())
      const box = page.getByRole('dialog', { name: await button.getAttribute('aria-label') })
      await expect(box).toBeVisible()
      const close = box.getByRole('button', { name: 'Close' })
      if (isMobile) expect((await close.boundingBox()).height, 'a finger’s size').toBeGreaterThanOrEqual(44)
      await (isMobile ? close.tap() : close.click())
      await expect(box).toBeHidden()
      // A press beside the box closes the box, and the page stays. On a phone it is a finger's.
      await (isMobile ? button.tap() : button.click())
      await expect(box).toBeVisible()
      await (isMobile ? page.touchscreen.tap(5, 5) : page.mouse.click(5, 5))
      await expect(box).toBeHidden()
      await expect(page.locator('.card-page .sheet')).toBeVisible()
      await expectPath(page, `card/${id}`)
    }
  }
  // Nothing was asked of another host: the fixture fails the test on any such request, and none
  // was even attempted.
  const origin = new URL(page.url()).origin
  expect(guard.requests.filter(url => !url.startsWith(origin))).toEqual([])
})

// A browser reports a click on the nearest element that holds both ends of a drag. For a selection
// dragged out of the box's text and let go beside the box that element is the dialog, which is also
// what a press beside the box lands on.
test('a drag that begins in the box and ends beside it, or the other way round, leaves the box open', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a drag is the mouse’s; a finger’s moves the page')
  await open(page, 357)
  const button = side(page).locator('button.i').first()
  await button.click()
  const box = page.getByRole('dialog', { name: await button.getAttribute('aria-label') })
  await expect(box).toBeVisible()
  const words = await box.locator('blockquote').first().boundingBox()
  const inside = { x: words.x + 40, y: words.y + words.height / 2 }
  const beside = { x: 5, y: 5 }
  const drag = async (from: { x: number, y: number }, to: { x: number, y: number }) => {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 8 })
    await page.mouse.up()
  }

  await drag(inside, beside)
  await expect(box).toBeVisible()
  expect(await page.evaluate(() => getSelection().toString().length), 'the drag selected words of the box').toBeGreaterThan(0)
  await drag(beside, inside)
  await expect(box).toBeVisible()
  // A whole press beside the box still closes it, and only it.
  await page.mouse.click(beside.x, beside.y)
  await expect(box).toBeHidden()
  await expect(page.locator('.card-page .sheet')).toBeVisible()
  await expectPath(page, 'card/357')
})

test('a picture of the bird side is asked for when its place comes near, and nothing moves when it arrives', async ({ page, guard }) => {
  const pictures = () => guard.requests.filter(url => /\/assets\/bird-side\//.test(url)).map(url => url.split('/').pop())
  for (const { id, name } of BIRDS) {
    guard.requests.length = 0
    await open(page, id)
    await page.waitForLoadState('networkidle')
    // The page is at its top, where the card is: no picture of the bird side has been asked for.
    expect(pictures(), `${name}: asked for before the page was scrolled`).toEqual([])

    const places = side(page).locator('[data-place]')
    for (let k = 0; k < await places.count(); k++) {
      const place = places.nth(k)
      const figure = await place.getAttribute('data-place')
      const before = await place.evaluate(el => { const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)] })
      await place.scrollIntoViewIfNeeded()
      const picture = place.locator('img')
      await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0).catch(() => false), `${name}: ${figure} is drawn`).toBe(true)
      expect(pictures()).toContain(`${figure}.webp`)
      // The place had the picture's shape before the picture was there.
      expect(await place.evaluate(el => { const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)] }), `${name}: ${figure}`).toEqual(before)
      expect((await picture.getAttribute('alt')).length, `${name}: ${figure} says what it shows`).toBeGreaterThan(30)
    }
  }
})

// The fonts are files of the site, and a visitor pays for each. The part is set in the faces the page
// has loaded already. A sign that a face lacks sends the browser to the next face of the list: the
// space before the "i" of a number did that, and the title's second face (42 kB) was fetched for it.
// What the part's own words still cost is pinned here by name.
const FONTS_OF_ITS_OWN: Record<string, string[]> = {
  // "⅓" in the lettering of the book's figure: this file's range holds the sign and the file does not,
  // so a font of the device draws it (test/fonts.test.mjs pins the signs).
  'Falco peregrinus': ['open-sans-symbols-wdth75-400-italic.woff2'],
}

test('the bird side asks for no font that the page without it does not ask for, but the pinned ones', async ({ page, guard, isMobile }) => {
  test.skip(isMobile, 'the faces are the same on a phone')
  const fonts = () => [...new Set(guard.requests.filter(url => /\.(woff2?|otf|ttf)$/.test(url)).map(url => url.split('/').pop()))].sort()
  // The same page when the part's file cannot be had is the page without the part.
  let held = false
  guard.mayFail.push(/\/assets\/data\/bird-side\//)
  await page.route('**/assets/data/bird-side/*.json', route => held ? route.abort() : route.continue())

  for (const { id, bird, name } of BIRDS) {
    held = true
    guard.requests.length = 0
    await page.goto(`card/${id}`)
    await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await expect(side(page)).toHaveCount(0)
    const without = fonts()

    held = false
    guard.requests.length = 0
    await open(page, id)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    const withIt = fonts()

    expect(without.length, `${name}: the page loads fonts`).toBeGreaterThan(3)
    expect(withIt.filter(font => !without.includes(font)), `${name}: fonts asked for by the bird side alone`).toEqual(FONTS_OF_ITS_OWN[bird] ?? [])
  }
})

test('with the cookie question answered with Accept, the bird side tells analytics nothing', async ({ page, context, guard, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'granted', url: baseURL }])
  const { id } = BIRDS[0]
  await open(page, id)
  await page.waitForLoadState('networkidle')
  // What the site itself has said to the tag for this page: the commands of a page that was opened.
  const said = () => page.evaluate(() => ((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []).length)
  const before = await said()
  expect(before, 'the visitor accepted, so the tag is started').toBeGreaterThan(0)

  // Everything a reader can do with the bird side: open a box, follow nothing, close it, see a picture.
  const button = side(page).locator('button.i').first()
  await button.scrollIntoViewIfNeeded()
  await button.click()
  await expect(page.locator('app-bird-side dialog .pop-body')).toBeVisible()
  await page.keyboard.press('Escape')
  await side(page).locator('[data-place]').first().scrollIntoViewIfNeeded()
  await side(page).locator('.p-sources').scrollIntoViewIfNeeded()
  await expect(side(page).locator('[data-place] img').first()).toBeVisible()

  expect(await said(), 'no command was given to the tag for any of it').toBe(before)
  // The only other host the page turned to is the analytics tag's, which these tests refuse.
  const origin = new URL(page.url()).origin
  const outside = guard.requests.filter(url => !url.startsWith(origin))
  expect(outside.every(url => /googletagmanager\.com|google-analytics\.com|analytics\.google\.com/.test(url)), outside.join(' ')).toBe(true)
  expect(outside.filter(url => /bird-side|bird_side|Where%20this/i.test(url))).toEqual([])
})

test('on paper a page with the bird side runs over as many sheets as it needs, and no sheet ends inside a fact', async ({ page, isMobile }) => {
  test.skip(isMobile, 'paper has one width')
  const { id } = BIRDS[0]
  await open(page, id)
  const tall = () => page.evaluate(() => {
    const scroller = document.querySelector('.card-page')
    return {
      whole: scroller.scrollHeight, shown: scroller.clientHeight, scrolls: getComputedStyle(scroller).overflowY,
      pinned: getComputedStyle(document.documentElement).position,
    }
  })
  // On a screen the page is a window's height and scrolls, with the list pinned behind it.
  const screen = await tall()
  expect(screen.whole).toBeGreaterThan(screen.shown)
  expect(screen.pinned).toBe('fixed')

  // For paper the pictures are asked for at once, and nothing is left to scroll: the page is as tall
  // as all of it, so a printer has all of it.
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await page.emulateMedia({ media: 'print' })
  await expect(side(page).locator('[data-place] img')).toHaveCount(await side(page).locator('[data-place]').count())
  const paper = await tall()
  expect(paper.whole).toBe(paper.shown)
  // A box that scrolls is not cut at the end of a sheet, so the page must not be one on paper.
  expect(paper.scrolls).toBe('visible')
  expect(paper.pinned).toBe('static')
  await expect(page.locator('.card-page .page-bar')).toBeHidden()
  await expect(side(page).locator('button.i').first()).toBeHidden()
  // What must stay whole on one sheet says so.
  const kept = await side(page).locator('.facts > li, .blk, figure, .nb, .ruler, .r-row, .tile, .namelist > li, .p-sources li')
    .evaluateAll(all => all.filter(el => getComputedStyle(el).breakInside !== 'avoid').length)
  expect(kept).toBe(0)
})

// The historical plates are a choice of "Bird display" (e2e/plates.spec.ts holds them). A visitor who
// has chosen them gets a bird's plate on its page: from 1200px in a column of its own, and below
// that after everything the card says, where the bird side then stands under it. The plate's credit
// is in a file that is fetched with the first plate a visitor is shown, so on a card's own address it
// arrives after the page is drawn. Where something stands under the plate, the room of the credit
// has to be there before the credit is, or everything under it moves down as far as the credit is
// tall. The page holds that room from 1200px for every plate. Below 1200px it holds it on a page that
// goes on with the bird side: the room of the narrowest column a plate has (from 1200 to 1423px),
// which is enough for a credit that is nowhere narrower than in that column. Some of a credit's
// words follow the language and take more lines in one than in another, so the narrowest credit
// there is, on a screen 320px wide, is also held to its room in every language of the site.
const PLATES: Record<string, unknown> = JSON.parse(repo('src/assets/data/plates.json')).plates
const WITH_PLATE = BIRDS.filter(({ id }) => id in PLATES)
const OTHER_LANGUAGES = readdirSync(join(__dirname, '..', 'src/assets/data/i18n')).map(file => file.replace(/\.json$/, ''))

/** A visitor who has chosen the plates, and the file of credits held back until `arrive()` lets it go. */
async function plateWithLateCredit(page: Page, context: BrowserContext, baseURL: string) {
  const { hostname } = new URL(baseURL)
  const cookie = (name: string, value: string) => context.addCookies([{ name, value, domain: hostname, path: '/wingsearch' }])
  await cookie('consent', 'denied')
  await cookie('assetPack', 'plates')
  const file = { held: false, arrive: () => {} }
  await page.route(/\/assets\/data\/plates\.json$/, async route => {
    await new Promise<void>(done => { file.arrive = done; file.held = true })
    file.held = false
    await route.continue()
  })
  const plate = page.locator('.card-page .sheet app-page-plate')
  const twoFrames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  /** Where every part of the sheet begins, from the sheet's own top, and the plate's credit: its room, its lines, its width. */
  const sheet = () => page.locator('.card-page .sheet').evaluate(paper => {
    const top = paper.getBoundingClientRect().top
    const tenth = (n: number) => Math.round(n * 10) / 10
    const caption = paper.querySelector('app-page-plate figcaption')
    const box = caption.getBoundingClientRect()
    const frame = paper.querySelector('app-page-plate .frame').getBoundingClientRect()
    const part = paper.querySelector('app-bird-side').getBoundingClientRect()
    return {
      parts: [...paper.children].map(el => `${el.tagName.toLowerCase()} at ${tenth(el.getBoundingClientRect().top - top)}`),
      room: parseFloat(getComputedStyle(caption).minHeight) || 0,
      lines: tenth(Math.max(box.top, ...[...caption.children].map(line => line.getBoundingClientRect().bottom)) - box.top),
      wide: tenth(box.width),
      // The plate's place, the credit's place and the bird side, one under the other.
      apart: frame.bottom <= box.top + 0.5 && (box.bottom <= part.top + 0.5 || part.left >= box.right || part.bottom <= frame.top),
    }
  })
  /** The page of a bird as it is while the credit is still to come, then with the credit. */
  const withAndWithout = async (id: number, width: number, height: number, language = 'en') => {
    await page.setViewportSize({ width, height })
    // The species links are asked for in the language the page is in, so their file having come
    // says that the page has its language: a language's own file arrives after the page is drawn.
    const links = page.waitForResponse(answer => answer.url().endsWith(`/assets/data/species/${language}.json`))
    await page.goto(`card/${id}`)
    await (await links).finished()
    // The page is complete but for the credit: the plate's place is there with no picture in it.
    await expect(side(page).locator('.p-sources')).toBeAttached()
    await expect(page.locator('.card-page .rail.links-pending')).toHaveCount(0)
    await expect(plate.locator('.frame')).toHaveCount(1)
    await expect(plate.locator('figcaption')).toBeEmpty()
    await expect(plate.locator('img')).toHaveCount(0)
    await expect.poll(() => file.held, 'the page has asked for the file of credits').toBe(true)
    await page.evaluate(() => document.fonts.ready)
    await twoFrames()
    const before = await sheet()
    file.arrive()
    await expect(plate.locator('figcaption .credit')).not.toBeEmpty()
    await page.evaluate(() => document.fonts.ready)
    await twoFrames()
    return { before, after: await sheet() }
  }
  return { withAndWithout, inLanguage: (language: string) => cookie('language', language) }
}

test('with the historical plates chosen, nothing under the plate of a bird’s page moves when the plate’s credit arrives', async ({
  page, context, baseURL, isMobile,
}) => {
  test.slow()
  expect(WITH_PLATE.map(bird => bird.name), 'the birds that have a plate and a bird side').toContain('Wrybill')
  const { withAndWithout } = await plateWithLateCredit(page, context, baseURL)
  const widths = isMobile ? [[320, 640], [390, 844], [760, 900]] : [[761, 800], [900, 800], [1199, 800], [1200, 800], [1280, 800]]
  for (const { id, name } of WITH_PLATE) {
    // The plate's narrowest column, at 1200px: the room the page holds there, and how wide the credit is.
    const column = (await withAndWithout(id, 1200, 800)).after
    expect(column.room, `${name}: the room held for the credit in the plate's narrowest column`).toBeGreaterThan(100)
    for (const [width, height] of widths) {
      const { before, after } = await withAndWithout(id, width, height)
      const at = `${name} at ${width}px`
      expect(after.parts, `${at}: where the parts of the page begin once the credit is there`).toEqual(before.parts)
      expect(before.apart && after.apart, `${at}: the plate, its credit and the bird side stand clear of each other`).toBe(true)
      expect(after.lines, `${at}: the credit is no taller than the room held for it`).toBeLessThanOrEqual(after.room + 0.5)
      if (width < 1200) {
        // What makes that room enough for every credit: it is the narrowest column's, and the credit is no narrower here.
        expect(after.room, `${at}: the room held is the room of the plate's narrowest column`).toBe(column.room)
        expect(after.wide, `${at}: the credit is at least as wide as in that column`).toBeGreaterThanOrEqual(column.wide)
      }
    }
  }
})

// The same in every other language of the site, where the credit is narrowest of all: on a screen
// 320px wide. From 761px a credit under a plate is 330px wide, wider than there and wider than in
// the plate's own column, where e2e/plates.spec.ts holds the longest credits in every language.
test('in every language, the credit of a plate that the bird side follows is inside the room held for it, and nothing moves', async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(!isMobile, 'a phone: the narrowest credit is on its narrowest screen')
  test.setTimeout(240_000)
  const { withAndWithout, inLanguage } = await plateWithLateCredit(page, context, baseURL)
  for (const language of OTHER_LANGUAGES) {
    await inLanguage(language)
    for (const { id, name } of WITH_PLATE) {
      const { before, after } = await withAndWithout(id, 320, 640, language)
      const at = `${name} at 320px in ${language}`
      expect(after.parts, `${at}: where the parts of the page begin once the credit is there`).toEqual(before.parts)
      expect(after.lines, `${at}: the credit is no taller than the room held for it`).toBeLessThanOrEqual(after.room + 0.5)
    }
  }
})

// ---- the page is shown once, whole ----

// A card's page holds back what its sheet holds until the card's symbols and the page's fonts are
// here, and then shows it as it will stay (`holdUntilWhole()` in bird-card-detail.component.ts). The
// page's own tests of that (e2e/card-page.spec.ts) open no bird that has this part. The bird side is
// a part of the sheet whose file is asked for when the page opens, so it comes at one of two
// moments, and each is held here, on every bird that has the part, with the historical plates
// chosen and not.
//
// - While the page is still held back. Then nothing of the part may be drawn before the rest of
//   the sheet is: the page writes down, frame by frame, whether it is held back, whether the part
//   is in the document and how many of the part's elements are drawn.
// - After the page is shown. The part's place cannot be held for it, as the place of the species
//   links is: how tall the part is, is in the file. It is the last part of the sheet, so nothing
//   has to move for it. Every element that was drawn before the part came is compared with itself
//   after: none may be at another place or of another width, and none shorter. What may be taller
//   is the sheet, which ends later, and under 1200px the plate with its credit, whose room the page
//   holds once the part is under it (the last rules of bird-card-detail.component.scss): empty
//   paper under the credit's lines. And the browser may report no layout shift inside the page.
//
// The third moment, a plate's credit that arrives after the page is shown with the part, is the
// test above this section.

/** Answers the requests for an address only when let go, and all that were waiting then together. */
async function holdBack(page: Page, address: string | RegExp) {
  let waiting: (() => void)[] | null = null
  await page.route(address, async route => {
    if (waiting) await new Promise<void>(done => waiting.push(done))
    await route.continue()
  })
  return {
    hold: () => { waiting = [] },
    letGo: () => {
      waiting?.forEach(done => done())
      waiting = null
    },
  }
}

/** A visitor who has answered the cookie question with No, with the historical plates chosen or not. */
async function visitor(context: BrowserContext, baseURL: string, plates: boolean) {
  const { hostname } = new URL(baseURL)
  await context.clearCookies()
  await context.addCookies([['consent', 'denied'], ...(plates ? [['assetPack', 'plates']] : [])]
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** One frame of a card's page: whether the page is held back, whether the bird side is in it, how many of its elements are drawn. */
type SideFrame = { held: boolean, side: boolean, drawn: number }
const sideFrames = (page: Page) => page.evaluate(() => (window as unknown as { sideFrames: SideFrame[] }).sideFrames)

/** Runs in the page before anything of it does, and writes every frame of a card's page down as `window.sideFrames`. */
const watchTheSide = () => {
  const frames: SideFrame[] = []
  Object.assign(window, { sideFrames: frames })
  const look = () => {
    const page = document.querySelector('.card-page')
    if (page) {
      const part = page.querySelector('app-bird-side')
      frames.push({
        held: page.classList.contains('arriving'),
        side: !!part,
        drawn: part ? [part, ...part.querySelectorAll('*')].filter(el => el.checkVisibility({ visibilityProperty: true })).length : 0,
      })
    }
    if (frames.length < 900) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

test('while a page is held back for its symbols and its fonts, nothing of the bird side is drawn', async ({ page, context, baseURL }) => {
  test.slow()
  await page.addInitScript(watchTheSide)
  const symbols = await holdBack(page, '**/assets/icons/png/**')
  const fonts = await holdBack(page, /\/media\/[^/]+\.(woff2?|otf|ttf)$/)
  for (const plates of [false, true]) {
    await visitor(context, baseURL, plates)
    for (const { id, name } of plates ? WITH_PLATE : BIRDS) {
      const at = `${name}${plates ? ', with the historical plates chosen' : ''}`
      const together = (frames: SideFrame[]) => frames.filter(frame => frame.held && frame.side)
      let frames: SideFrame[] = []
      // A page gives up waiting after three seconds and shows what it has. On a machine that is busy
      // enough the part's file can come later than that, and then the page is opened once more.
      for (let again = 0; again < 3 && !together(frames).length; again++) {
        symbols.hold()
        fonts.hold()
        // Not until `load`, which waits for the symbols.
        await page.goto(`card/${id}`, { waitUntil: 'commit' })
        await expect(side(page).locator('.p-sources')).toBeAttached()
        // Four frames with the part in the document, in which a part that did not wait would show itself.
        await page.waitForFunction(() => {
          const frames = (window as unknown as { sideFrames: { side: boolean }[] }).sideFrames
          const here = frames.findIndex(frame => frame.side)
          return here >= 0 && frames.length > here + 4
        })
        symbols.letGo()
        fonts.letGo()
        await expect(page.locator('.card-page.arriving')).toHaveCount(0)
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
        frames = await sideFrames(page)
      }
      expect(together(frames).length, `${at}: frames in which the page was held back with the part in it`).toBeGreaterThan(0)
      expect(frames.filter(frame => frame.held && frame.drawn > 0).length,
        `${at}: frames in which something of the part was drawn while the page was held back`).toBe(0)
      // And the first frame that shows the page shows the part with it.
      expect(frames.find(frame => !frame.held && frame.side)?.drawn, `${at}: elements of the part drawn once the page is shown`).toBeGreaterThan(100)
    }
  }
})

type Place = { element: number, what: string, kind: 'sheet' | 'plate' | 'part' | '', x: number, y: number, width: number, height: number }

/** Every element of the open page that is drawn, with its place. An element keeps its number from one call to the next. */
const places = (page: Page): Promise<Place[]> => page.evaluate(() => {
  const kept = window as unknown as { sidePlaces?: Map<Element, number> }
  const numbers = kept.sidePlaces ??= new Map<Element, number>()
  return Array.from(document.querySelectorAll('.cdk-overlay-container *'))
    .filter(el => el.checkVisibility({ visibilityProperty: true }))
    .map(el => {
      if (!numbers.has(el)) numbers.set(el, numbers.size)
      const { x, y, width, height } = el.getBoundingClientRect()
      const kind = el.matches('.card-page > .sheet') ? 'sheet' as const
        : el.matches('app-page-plate, app-page-plate > figure, app-page-plate figcaption') ? 'plate' as const
          : el.closest('app-bird-side') ? 'part' as const : '' as const
      return { element: numbers.get(el), what: `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className : ''}`, kind, x, y, width, height }
    })
    .filter(place => place.width > 0 || place.height > 0)
})

/** The places once they have stopped changing: two readings in a row that are the same. */
async function placesAtRest(page: Page) {
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(page.locator('.card-page .rail.links-pending')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  // The dialog opens with an animation that scales it, and every place in it with it.
  await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => null))))
  let last = ''
  let found: Place[] = []
  await expect.poll(async () => {
    found = await places(page)
    const now = JSON.stringify(found)
    const same = now === last
    last = now
    return same
  }, 'the page comes to rest').toBe(true)
  return found
}

test('when the bird side arrives after its page is shown, nothing that was drawn is at another place', async ({ page, context, baseURL }) => {
  test.slow()
  await page.addInitScript(watchThePage)
  const file = await holdBack(page, '**/assets/data/bird-side/*.json')
  const { width } = page.viewportSize()
  for (const plates of [false, true]) {
    await visitor(context, baseURL, plates)
    for (const { id, name } of plates ? WITH_PLATE : BIRDS) {
      const at = `${name}${plates ? ', with the historical plates chosen' : ''}`
      file.hold()
      await page.goto(`card/${id}`, { waitUntil: 'commit' })
      // The page is shown and complete, but for the part: its file has been asked for and has not come.
      await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
      if (plates) await expect(page.locator('.card-page app-page-plate figcaption .credit')).not.toBeEmpty()
      const before = await placesAtRest(page)
      await expect(side(page)).toHaveCount(0)
      expect(before.length, `${at}: elements drawn before the part came`).toBeGreaterThan(200)

      file.letGo()
      await expect(side(page).locator('.p-sources')).toBeAttached()
      const after = await placesAtRest(page)
      expect(after.filter(place => place.kind === 'part').length, `${at}: elements of the part drawn`).toBeGreaterThan(100)

      const now = new Map(after.map(place => [place.element, place]))
      const say = (was: Place, is: Place) => `${was.what}: ${was.x},${was.y} ${was.width}x${was.height} -> ${is.x},${is.y} ${is.width}x${is.height}`
      const changed = before.filter(was => now.has(was.element)).map(was => ({ was, is: now.get(was.element) }))
      const elsewhere = changed.filter(({ was, is }) => was.x !== is.x || was.y !== is.y || was.width !== is.width || is.height < was.height)
      expect(elsewhere.map(({ was, is }) => say(was, is)), `${at}: what is at another place, or smaller, since the part came`).toEqual([])
      // What ends later: the sheet, and under 1200px the plate with its credit, for the room held under it.
      const taller = changed.filter(({ was, is }) => is.height > was.height)
      const may = (kind: Place['kind']) => kind === 'sheet' || (kind === 'plate' && plates && width < 1200)
      expect(taller.filter(({ was }) => !may(was.kind)).map(({ was, is }) => say(was, is)), `${at}: what is taller since the part came`).toEqual([])
      expect(taller.filter(({ was }) => was.kind === 'sheet'), `${at}: the sheet ends later`).toHaveLength(1)

      const shifts = await page.evaluate(() => (window as unknown as { shifts: Shift[] }).shifts)
      expect(shifts.filter(shift => shift.inPage), `${at}: layout shifts inside the page`).toEqual([])
    }
  }
})

// ---- the texts can be read ----

// The page's own text is held to 4.5 to 1 against its ground, and to 3 to 1 for large type
// (e2e/contrast.ts has the measure, and says what it cannot see). e2e/readable-text.spec.ts holds
// the views it opens to that, and the bird's page it opens has no bird side. So the part is held to
// the same line here: every text under "The bird", and every text of every box behind a small "i".
// None of them stands on a picture, where the measure would have nothing to say.
test('every text of the bird side stands out from its ground as the page’s own text has to', async ({ page, context, baseURL }) => {
  test.slow()
  await visitor(context, baseURL, false)
  const say = (text: PaintedText) => `${text.where} "${text.text}": ${text.color} on ${text.ground} is `
    + `${text.ratio?.toFixed(2)} to 1, and ${text.size}px needs ${text.line}`
  for (const { id, name } of BIRDS) {
    await open(page, id)
    // A text half-way through a fade measures fainter than it is.
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0)
    const texts = await paintedTexts(page, { root: 'app-bird-side' })
    expect(texts.length, `${name}: texts of the part`).toBeGreaterThan(100)

    const box = side(page).locator('dialog')
    const buttons = side(page).locator('button.i')
    const boxes: PaintedText[] = []
    for (let k = 0; k < await buttons.count(); k++) {
      await buttons.nth(k).evaluate((button: HTMLButtonElement) => button.click())
      await expect(box.locator('.pop-body')).toBeVisible()
      boxes.push(...await paintedTexts(page, { root: 'app-bird-side dialog' }))
      await box.evaluate((dialog: HTMLDialogElement) => dialog.close())
      await expect(box).toBeHidden()
    }
    expect(boxes.length, `${name}: texts of the boxes`).toBeGreaterThan(await buttons.count() * 3)

    for (const [what, read] of [['the part', texts], ['the boxes', boxes]] as const) {
      expect(read.filter(text => text.ratio === null).map(say), `${name}: texts of ${what} that stand on a picture`).toEqual([])
      expect(read.filter(text => text.ratio < text.line).map(say), `${name}: texts of ${what} that are under their line`).toEqual([])
    }
  }
})

test('a bird without a bird side has the page it always had', async ({ page, guard }) => {
  const other = CARDS.find(card => !BIRDS.some(b => b.id === card.id) && card.id > 2)
  await page.goto(`card/${other.id}`)
  await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(other['Common name'])
  await page.waitForLoadState('networkidle')

  await expect(side(page)).toHaveCount(0)
  expect(guard.requests.filter(url => /bird-side/.test(url)), 'nothing of the bird side is asked for').toEqual([])
})
