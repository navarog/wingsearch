import { APIRequestContext, BrowserContext, Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The historical plates that this site edited after they were cut to the card
// (scripts/plates/style/): a frame or a painted background taken away, a cut edge softened. The
// credit of such a plate says so, under the plate on the bird's page and in the bird's row of the
// list of all credits, in the fixed words of the tool that did it; and the list says above its
// rows what was done to some plates and how. The plates that were looked at with them and left as
// they are say nothing of the kind. Each test runs at 1280x800 and at 390x844.
//
// That every line of such a credit takes a tap at its middle on a first visit, that nothing in
// the page moves when the credit arrives late and that the room the page holds is enough for it
// are held in plates.spec.ts, on the Acorn Woodpecker's plate, which is one of these and has
// the longest credit of the pack.
//
// The plates this spec opens are the six that were edited first, which between them have every
// word a credit can add, and the first plate that was only cut again, whose credit adds "recut"
// and no other word. Which plates of a build were edited is not typed here: the build's file
// of credits says it (test/plate-style.test.mjs holds that file to the records), so a plate that
// is edited later changes nothing in this spec.
const EDITED_LINE = 'Edited for Wingsearch: {what}'
const EDITED = [
  { id: 2, name: 'Acorn Woodpecker', done: ['edges softened'] },
  { id: 4, name: 'American Bittern', done: ['recut', 'background removed', 'edges softened'] },
  { id: 12, name: 'American White Pelican', done: ['background removed', 'edges softened'] },
  { id: 14, name: 'Anhinga', done: ['background removed', 'edges softened'] },
  { id: 359, name: 'Asian Koel', done: ['frame removed', 'edges softened'] },
  { id: 604, name: 'Andean Condor', done: ['background removed', 'edges softened'] },
  { id: 146, name: 'Hermit Thrush', done: ['recut'] },
]
// Looked at with them and good as they are: their files are the files they were.
const AS_THEY_WERE = [{ id: 498, name: 'Alpine Swift' }, { id: 6, name: 'American Crow' }, { id: 11, name: 'American Robin' }]
// The first paragraph of the list of all credits.
const LIST_ABOUT = 'The bird pictures are plates from old bird books and, where a credit says so, newer pictures by their makers, '
  + 'each in the public domain or under a free licence that its credit names. '
  + 'Each was cut to the card from the scan or the picture its credit links to. '
  + 'On some, this site cut the plate again, took away a frame or a painted background, or softened a cut edge; '
  + 'the credit of such a plate says so. Where a background was taken away, a program marked the bird\'s outline and plain code '
  + 'removed the rest. Nothing was drawn, filled, repainted, recoloured or mirrored.'
// The sentence that follows it in the same paragraph, a string of its own: it is about the plates whose
// painted scene the cut itself left out. Such a plate has a line of its own for that (e2e/plates.spec.ts
// holds that line), and is an edited plate in this spec's sense only where it was edited after the cut too.
const LIST_ABOUT_A_SCENE = 'Where a credit says "painted scene removed", the bird stood in a painted scene and the scene '
  + 'around it was left out as the plate was cut to the card.'
const CREDITS_NAME = 'Plate credits'

type Say = (text: string) => string
const editedLine = (say: Say, done: string[]) => say(EDITED_LINE).replace('{what}', done.map(say).join(', '))
const pagePlate = (dialog: Locator) => dialog.locator('app-page-plate')
const credit = (dialog: Locator) => pagePlate(dialog).locator('figcaption')
const creditsList = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })

/** A visitor who has answered the cookie question and chosen the historical plates. */
async function withPlates(context: BrowserContext, baseURL: string, language = 'en') {
  const { hostname } = new URL(baseURL)
  const cookies = { consent: 'denied', assetPack: 'plates', ...(language === 'en' ? {} : { language }) }
  await context.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** Opens a card by its own address and waits for the credit under its page's plate. */
async function openCard(page: Page, id: number) {
  await page.goto(`card/${id}`)
  const dialog = page.getByRole('dialog')
  await expect(credit(dialog).getByRole('button')).toBeVisible()
  await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
  return dialog
}

/** The language file's words. A string nobody has translated shows in English. */
async function wordsOf(request: APIRequestContext, language: string): Promise<Say> {
  const other = (await (await request.get(`assets/data/i18n/${language}.json`)).json()).other
  return string => other[string]?.Translated || string
}

test('the credit under an edited plate says that this site edited it and what was done, after where the scan is from', async ({
  page, context, baseURL, request,
}) => {
  test.setTimeout(120_000)
  const manifest = (await (await request.get('assets/data/plates.json')).json()).plates
  // The plates of this spec are among the ones the build says were edited, each with what was done.
  for (const plate of EDITED) expect(manifest[plate.id]?.edited, plate.name).toEqual(plate.done)
  await withPlates(context, baseURL)

  for (const plate of EDITED) {
    const dialog = await openCard(page, plate.id)
    await expect(dialog.locator('app-bird-card .title').first()).toHaveText(plate.name)
    const line = credit(dialog).locator('.edited')
    await expect(line, plate.name).toHaveText(editedLine(text => text, plate.done))
    // One line of its own, after the line that says where the scan is from and before the ground.
    const order = await credit(dialog).locator('> span').evaluateAll(lines => lines.map(found => found.className.split(' ')[0]))
    expect(order.slice(0, 4), plate.name).toEqual(['credit', 'source', 'edited', 'ground'])
    // The edited picture is the pack's file, drawn in the plate's place and on the card. On a screen with
    // more device pixels than CSS pixels the plate's place has the larger picture of the same edit, where
    // the build has one of the plate (e2e/plate-large.spec.ts holds that picture to its record); the card
    // has the pack's file on every screen.
    await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
    const whole = pagePlate(dialog).getByRole('img')
    const larger = manifest[plate.id].large === 'scan' && await page.evaluate(() => matchMedia('(min-resolution: 1.5dppx)').matches)
    await expect(whole).toHaveAttribute('src', new RegExp(`assets/cards/birds-plates/${larger ? 'large/' : ''}${plate.id}\\.webp$`))
    const size = () => whole.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
    if (larger) {
      await expect.poll(async () => (await size())[0], plate.name).toBeGreaterThan(0)
      const [wide, tall] = await size()
      expect(wide <= 644 && tall <= 1020, `${plate.name}: the larger picture is ${wide} by ${tall}`).toBe(true)
      expect([wide, tall], plate.name).not.toEqual([446, 684])
    } else {
      await expect.poll(size, plate.name).toEqual([446, 684])
    }
    await expect(dialog.locator('app-bird-card .content-wrapper').first())
      .toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${plate.id}\\.webp`))
    // Nothing of the line reaches out of the credit, and the line is where a reader sees it.
    await line.scrollIntoViewIfNeeded()
    const boxes = await credit(dialog).evaluate(caption => {
      const box = caption.getBoundingClientRect()
      const edited = caption.querySelector('.edited').getBoundingClientRect()
      return { inside: edited.left >= box.left - 0.5 && edited.right <= box.right + 0.5 && edited.top >= box.top && edited.bottom <= box.bottom + 0.5,
        tall: edited.height, wider: document.documentElement.scrollWidth - innerWidth }
    })
    expect(boxes.inside, `${plate.name}: the line about the edit lies inside the credit`).toBe(true)
    expect(boxes.tall, plate.name).toBeGreaterThan(10)
    expect(boxes.wider, `${plate.name}: the page scrolls sideways`).toBeLessThanOrEqual(0)
  }

  // A plate that was not edited says nothing of the kind.
  for (const plate of AS_THEY_WERE) {
    expect(manifest[plate.id].edited, plate.name).toBeUndefined()
    const dialog = await openCard(page, plate.id)
    await expect(dialog.locator('app-bird-card .title').first()).toHaveText(plate.name)
    await expect(credit(dialog).locator('.edited'), plate.name).toHaveCount(0)
    await expect(credit(dialog), plate.name).not.toContainText('Edited')
  }
})

test('the list of all credits says what was done in the rows of the edited plates and of no other, and above its rows what was done and how', async ({
  page, context, baseURL, request,
}) => {
  const manifest = (await (await request.get('assets/data/plates.json')).json()).plates
  const editedInTheBuild = Object.keys(manifest).filter(id => manifest[id].edited)
  expect(editedInTheBuild.length).toBeGreaterThanOrEqual(EDITED.length)
  // A plate under a licence that asks for credit says what this site changed in the licence's own line, the edit
  // with the cut, and has no second line for it.
  const underALicence = editedInTheBuild.filter(id => manifest[id].licence)
  await withPlates(context, baseURL)
  const dialog = await openCard(page, EDITED[0].id)
  await credit(dialog).getByRole('button', { name: CREDITS_NAME }).click()
  const list = creditsList(page)
  await expect(list.getByRole('heading', { name: CREDITS_NAME })).toBeVisible()

  await expect(list.locator('.plate-credits > p').first()).toHaveText(`${LIST_ABOUT} ${LIST_ABOUT_A_SCENE}`)
  // As many rows have the line as the build has edited plates that are under no licence: no other row has it.
  await expect(list.locator('li .edited')).toHaveCount(editedInTheBuild.length - underALicence.length)
  await expect(list.locator('li').filter({ has: page.locator('.licence') }).locator('.edited')).toHaveCount(0)
  for (const id of underALicence)
    await expect(list.locator('li .licence').filter({ hasText: `(cut to the card, ${manifest[id].edited.join(', ')})` }), `card ${id}`).not.toHaveCount(0)
  for (const plate of EDITED) {
    const row = list.locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${plate.name}$`) }) })
    await expect(row.locator('.edited'), plate.name).toHaveText(editedLine(text => text, plate.done))
    expect((await row.locator('> span').evaluateAll(lines => lines.map(found => found.className.split(' ')[0]))).slice(0, 5), plate.name)
      .toEqual(['bird', 'credit', 'source', 'edited', 'ground'])
  }
  for (const plate of AS_THEY_WERE) {
    const row = list.locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${plate.name}$`) }) })
    await expect(row).toHaveCount(1)
    await expect(row.locator('.edited'), plate.name).toHaveCount(0)
  }
})

// The line and its words are rows of the translation sheets. A language that has no words for them
// yet shows them in English beside its own words for the rest of the credit; the day a translator
// fills a row in, the line reads as the language file says, under the plate and in the list.
for (const language of ['de', 'pl', 'ja']) {
  test(`the line about the edit follows the language file, and is English where the file has no words for it (${language})`, async ({
    page, context, baseURL, request,
  }) => {
    const words = await wordsOf(request, language)
    expect(words(CREDITS_NAME), 'the language has words of its own for the credit').not.toBe(CREDITS_NAME)
    await withPlates(context, baseURL, language)
    const koel = EDITED[4]

    const dialog = await openCard(page, koel.id)
    await expect(credit(dialog).getByRole('button')).toHaveText(words(CREDITS_NAME))
    await expect(credit(dialog).locator('.edited')).toHaveText(editedLine(words, koel.done))

    await credit(dialog).getByRole('button').click()
    const row = creditsList(page).locator('li').filter({ has: page.locator(`a[href="${await credit(dialog).getByRole('link').getAttribute('href')}"]`) })
    await expect(row.locator('.edited')).toHaveText(editedLine(words, koel.done))
    await expect(creditsList(page).locator('.plate-credits > p').first())
      .toHaveText(`${words(LIST_ABOUT)} ${words(LIST_ABOUT_A_SCENE)}`)
  })
}

// With the silhouettes chosen, the card of such a bird is its silhouette. The bird's page shows
// the plate all the same, as every bird's page does, and the picture there is the edited one for
// every visitor: so every visitor is told that it was edited and what was done, in the same line
// at the same place. The picture follows the screen as it does for a visitor whose cards are
// painted with the plates: on a screen with more device pixels than CSS pixels it is the larger
// picture of the same edit, where the build has one of the plate. Which of the plates opened here
// has one is the build's file of credits to say, as in the first test.
test('a visitor who chose the silhouettes gets the edited plate on the bird\'s page, with the line that says what was done', async ({
  page, context, baseURL, guard, request,
}) => {
  const manifest = (await (await request.get('assets/data/plates.json')).json()).plates
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', assetPack: 'silhouette' })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
  const shown = [EDITED[1], EDITED[5]]
  const drawnFrom: string[] = []
  for (const plate of shown) {
    const dialog = await openCard(page, plate.id)
    await expect(dialog.locator('app-bird-card .title').first()).toHaveText(plate.name)
    await expect(credit(dialog).locator('.edited'), plate.name).toHaveText(editedLine(text => text, plate.done))
    const order = await credit(dialog).locator('> span').evaluateAll(lines => lines.map(found => found.className.split(' ')[0]))
    expect(order.slice(0, 4), plate.name).toEqual(['credit', 'source', 'edited', 'ground'])
    // The edited picture is the pack's file, drawn in the plate's place: the card's picture of the pack,
    // or on a screen with more device pixels the larger picture of the same edit, where the build has
    // one of the plate (as in the first test of this file). The card is the silhouette.
    await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
    const whole = pagePlate(dialog).getByRole('img')
    const larger = manifest[plate.id].large === 'scan' && await page.evaluate(() => matchMedia('(min-resolution: 1.5dppx)').matches)
    const file = `${larger ? 'large/' : ''}${plate.id}.webp`
    await expect(whole, plate.name).toHaveAttribute('src', new RegExp(`assets/cards/birds-plates/${file.replace('.', '\\.')}$`))
    const size = () => whole.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
    if (larger) {
      await expect.poll(async () => (await size())[0], plate.name).toBeGreaterThan(0)
      const [wide, tall] = await size()
      expect(wide <= 644 && tall <= 1020, `${plate.name}: the larger picture is ${wide} by ${tall}`).toBe(true)
      expect([wide, tall], plate.name).not.toEqual([446, 684])
    } else {
      await expect.poll(size, plate.name).toEqual([446, 684])
    }
    drawnFrom.push(file)
    await expect(dialog.locator('app-bird-card .content-wrapper').first())
      .toHaveAttribute('style', new RegExp(`assets/cards/birds/${plate.id}\\.webp`))
  }
  // Of the pack's pictures each of the two pages asked for one, the file its plate is drawn from: a page
  // that draws the larger picture does not ask for the card's picture of the pack as well.
  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(url => /birds-plates\//.test(url)).map(url => url.replace(/^.*\/birds-plates\//, '')).sort())
    .toEqual([...drawnFrom].sort())
})
