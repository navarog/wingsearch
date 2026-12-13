import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, searchBox, tiles, firstPage } from './fixtures'
import { COUNTS, FOOTER, SAYS, WHAT, WHAT_ADDRESS } from './count-lines'

// The footer's one line about the count without cookies: "Visits are counted with GoatCounter, no
// cookies." and after it the link "What is counted", which leads to the part of the README that
// says everything that is counted. A build that counts nothing has no such line.
//
// The site asks a visitor nothing, so the line is all a page says of a count. These tests hold
// the line and its link on a first visit, in every language the site has, and the link to taking
// its own presses. The link is read and never followed: it leads to another site.
//
// e2e/asks-nothing.spec.ts holds every kind of page to having no question and no "Cookie settings".

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const LANGUAGES: { code: string, english: string }[] = JSON.parse(readFileSync('i18n/languages.json', 'utf8'))

/** The list on a first visit, in a language that the address names, with its words drawn. */
async function firstVisit(page: Page, language = 'en') {
  await page.goto(language === 'en' ? './' : `./?lang=${language}`)
  await expect(tiles(page)).toHaveCount(firstPage(page))
  // The page says which language its words are in once that language's file is here, and draws the
  // words in its next pass: two frames in the page, which that pass comes before, and then the fonts
  // that the words ask for.
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.evaluate(() => document.fonts.ready)
}

/** A text of the interface as the build says it in a language: the language's words, or the English ones where it has none. */
function saidIn(code: string): (text: string) => string {
  const rows = code === 'en' ? {} : JSON.parse(readFileSync(join(SITE, 'assets/data/i18n', `${code}.json`), 'utf8')).other
  return text => rows[text]?.Translated || text
}

test.describe('the footer', () => {
  test('has one short line about the count without cookies and after it a link to what is counted', async ({ page }) => {
    await firstVisit(page)
    const footer = page.locator('footer')
    const line = footer.locator('.counted')
    if (!COUNTS.visits) {
      // A build that counts nothing says nothing of a count.
      await expect(line).toHaveCount(0)
      await expect(footer).not.toContainText('GoatCounter')
      return
    }
    await expect.soft(line).toHaveText(SAYS.line)
    await expect.soft(line.locator('> span')).toHaveText(FOOTER)
    // The sentences the footer once had are said by the README alone.
    await expect.soft(footer).not.toContainText('the site you came from')
    await expect.soft(footer).not.toContainText('are counted too')

    // The link is looked at and never followed: it leads to another site.
    const link = line.locator('a')
    await expect.soft(link).toHaveCount(1)
    if (await link.count() === 1) {
      await expect.soft(link).toHaveText(WHAT)
      expect.soft(await link.evaluate((a: HTMLAnchorElement) => [a.getAttribute('href'), a.target, a.rel]), 'where the link leads and how it opens')
        .toEqual([WHAT_ADDRESS, '_blank', 'noopener noreferrer'])
    }
  })

  for (const { code, english } of LANGUAGES) {
    test(`${english}: the line and its link are said in the language's words, or in English where it has none`, async ({ page }) => {
      const said = saidIn(code)
      await firstVisit(page, code)
      const footer = page.locator('footer .counted')
      if (COUNTS.visits) await expect(footer, `${english}: the footer's line and its link`).toHaveText(`${said(FOOTER)} ${said(WHAT)}`)
      else await expect(footer).toHaveCount(0)
    })
  }

  for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
    test.describe(`at ${width}x${height}, on a first visit`, () => {
      test.use({ viewport: { width, height } })

      test('the link takes a press at the middle of each of its rows, and no cookie is written', async ({ page, isMobile }) => {
        test.skip(isMobile !== (width < 600), width < 600 ? 'a phone' : 'a wide window, in the desktop project')
        test.skip(!COUNTS.visits, 'this build counts nothing, and its footer has no such line')
        await firstVisit(page)
        // One card, so that the page ends on the first screens and the list takes no more cards
        // when the footer comes into view.
        await searchBox(page).fill('osprey')
        await expect(tiles(page)).toHaveCount(1)

        const missed = await page.evaluate(() => {
          const name = (el: Element) => el.textContent.trim().replace(/\s+/g, ' ')
          const controls = Array.from(document.querySelectorAll('footer .counted a'))
          const found: string[] = []
          for (const control of controls) {
            control.scrollIntoView({ block: 'center', behavior: 'instant' })
            // A link that takes two rows is pressed at the middle of each row.
            const range = document.createRange()
            range.selectNodeContents(control)
            for (const row of Array.from(range.getClientRects()).filter(row => row.width)) {
              const [x, y] = [row.left + row.width / 2, row.top + row.height / 2]
              const hit = document.elementFromPoint(x, y)
              if (!hit || !control.contains(hit))
                found.push(`"${name(control)}" at ${Math.round(x)}, ${Math.round(y)} would hit ${hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'}`)
            }
          }
          return { tried: controls.map(name), found }
        })
        expect(missed.tried, 'the controls that were pressed').toEqual([WHAT])
        expect(missed.found, 'presses that would land on something else').toEqual([])
        expect(await page.evaluate(() => document.cookie), 'cookies').toBe('')
      })
    })
  }
})
