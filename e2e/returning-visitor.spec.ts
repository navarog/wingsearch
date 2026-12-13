import { readFileSync } from 'node:fs'
import { Cookie } from '@playwright/test'
import { LIVE, counted, kept, leave } from './count-stand-in'
import { ZONE, guess, openDaily, rows, stored, wrongGuesses } from './daily'
import { birdCount, expect, test, tiles } from './fixtures'
import { workbooksAlone } from './workbook-only'

// A visitor who comes back with what the site left in their browser while it asked a cookie
// question and used Google Analytics (until December 2026): the answer to the question, in the
// cookie `consent`, and for a visitor who had accepted the cookies Google's tag wrote. The site
// reads neither any more, and removes both at the first load (src/app/left-behind.ts): the answer
// from every folder it can lie on, and Google's cookies by their names. What the visitor chose is
// left alone and shown: the language, the sets, the display and Birdle's results.
//
// Each test shows the build under the site's published name, with the counter answered by the
// tests' stand-in (count-stand-in.ts), because Google's tag wrote its cookies for the host with a
// dot before it, which a numbered address has not. Nothing leaves the machine, and `leave()` fails
// a test whose page asked a host of Google Analytics for anything.

const HOST = new URL(LIVE).hostname
/** The folders an answer can lie on: the site's own, where the question wrote it, and the two the banner before it wrote to without naming a folder. */
const FOLDERS = ['/wingsearch/', '/wingsearch', '/wingsearch/card']
/**
 * Google's cookies as its tag wrote them: for the host with a dot before it, on the path every
 * site of that host shares. The second name is of the make the tag gives a property's own cookie;
 * it is no property's.
 */
const OF_THE_TAG = ['_ga', '_ga_ABC123XYZ', '_gid', '_gat', '_gat_UA_1_1']
const tagsCookies = () => [
  ...OF_THE_TAG.map(name => ({ name, value: 'GA1.1.1.1', domain: `.${HOST}`, path: '/' })),
  // And one as a page writes a cookie that names no host.
  { name: '_ga', value: 'GA1.2.2.2', domain: HOST, path: '/' },
]
/** What the visitor chose: German, the European expansion off, the silhouettes. */
const CHOSEN = [['language', 'de'], ['expansion.european', '0'], ['assetPack', 'silhouette']]
const chosen = () => CHOSEN.map(([name, value]) => ({ name, value, domain: HOST, path: '/wingsearch' }))
/** A cookie of the same host and path that is none of Google's, though its name begins or ends as theirs do. */
const OTHERS_OWN = { name: 'my_ga', value: '1', domain: HOST, path: '/' }

const written = (cookies: Cookie[]) => cookies.map(cookie => `${cookie.name}=${cookie.value} on ${cookie.domain}${cookie.path}`).sort()
const birds: { Set: string }[] = JSON.parse(readFileSync('src/assets/data/master.json', 'utf8'))

for (const answer of ['granted', 'denied', '1'])
  test(`a visitor who comes back with the answer "${answer}" and Google's cookies: one load removes both, and what they chose stands and is shown`, async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { more: ZONE })
    const { page, context } = told
    // The language they chose is German, for its code: the count of birds is read from the tile that
    // says "birds", which the workbook's German leaves in English.
    await workbooksAlone(context, 'de')
    // A game of Birdle from an earlier visit: one guess made.
    await openDaily(page)
    await guess(page, wrongGuesses(1)[0])
    const game = await stored(page)
    expect(game, 'Birdle\'s entry of the browser\'s storage').toBeTruthy()

    await context.addCookies([
      ...FOLDERS.map(path => ({ name: 'consent', value: answer, domain: HOST, path })), ...tagsCookies(), ...chosen(), OTHERS_OWN,
    ])
    expect((await context.cookies()).length, 'cookies the browser holds before the load').toBe(FOLDERS.length + OF_THE_TAG.length + 1 + CHOSEN.length + 1)

    // One load of the list.
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    // The answer is gone from every folder, and so is each of Google's cookies. What the visitor chose is as it was, and a
    // cookie of another site of the host that is none of Google's is left alone.
    const after = written(await context.cookies())
    expect(after).toEqual(written([...chosen(), OTHERS_OWN] as Cookie[]))
    // And the page shows what they chose: German, no bird of the European expansion, and the silhouettes.
    expect(await birdCount(page)).toBe(birds.filter(bird => bird.Set !== 'european').length)
    await expect(tiles(page).first().locator('.content-wrapper').first()).toHaveAttribute('style', /assets\/cards\/birds\/\d+\.webp/)
    await expect(page.locator('.card-grid .content-wrapper[style*="birds-plates/"]')).toHaveCount(0)
    expect(await stored(page), 'Birdle\'s entry').toBe(game)

    // Nothing was put into the browser to remember that: a second load finds what the first left, and changes nothing.
    const held = await kept(told)
    expect(held.localStorage, 'keys of the browser\'s storage').toEqual(['wingsearch.daily'])
    expect([held.sessionStorage, held.indexedDB, held.caches]).toEqual([[], [], []])
    await page.reload()
    await expect(tiles(page).first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    expect(await kept(told)).toEqual(held)
    expect(await stored(page)).toBe(game)

    // Birdle has the game.
    await page.goto('./birdle')
    await expect(rows(page)).toHaveCount(1)
    expect(written(await context.cookies())).toEqual(after)
    await leave(told)
  })

// The answer lies on the site's folder for a visitor of the question, and on the folder of the
// address they were at for a visitor of the banner before it, which named no folder: `/wingsearch`
// from the list, `/wingsearch/card` from a card's address. A page reads the cookies of its own
// address, so a card's page sees all three and the list does not see the third: the list removes
// it without seeing it.
const PAGES: [string, string, string][] = [
  ['the list', './', '.card-grid .card-tile'],
  ['a bird\'s page', 'card/182', '.card-page .sheet .card-content .title'],
  ['a bonus card\'s dialog', 'card/1000', '.card-detail-panel app-bonus-card'],
  ['Birdle', 'birdle', 'app-daily-page h1'],
  ['the address the rules question page had', 'rulings?ask=cowbird', '.card-grid .card-tile'],
]
for (const [what, path, drawn] of PAGES)
  for (const folders of [FOLDERS, ['/wingsearch/card']])
    test(`${what}, opened by a visitor whose answer lies on ${folders.join(', ')}: one load removes it, and Google's cookies with it`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL)
      const { page, context } = told
      await context.addCookies([...folders.map(folder => ({ name: 'consent', value: 'granted', domain: HOST, path: folder })), ...tagsCookies(), ...chosen()])
      await page.goto(path)
      await expect(page.locator(drawn).first()).toBeVisible()
      await page.waitForLoadState('load')
      expect(written(await context.cookies())).toEqual(written(chosen() as Cookie[]))
      await leave(told)
    })
