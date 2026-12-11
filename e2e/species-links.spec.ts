import { test, expect } from './fixtures'

// The species links under a bird's card art (src/app/species-links/) in the real build: the row is
// there with the addresses the mapping promises, each opens in a new tab, and opening the dialog
// requests nothing from those sites -- they are plain links, not embeds or prefetches. The guard in
// fixtures.ts applies here too.

// American Robin: a core-set bird with all three links.
const ROBIN_ID = 11
const REFERENCE_SITES = /(^|\.)(ebird\.org|allaboutbirds\.org|wikipedia\.org)$/

test('a bird\'s detail links to its species pages, in a new tab, without fetching from them', async ({ page, context }) => {
  const contacted: string[] = []
  context.on('request', request => {
    if (REFERENCE_SITES.test(new URL(request.url()).hostname)) contacted.push(request.url())
  })

  await page.goto(`card/${ROBIN_ID}`)
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('app-bird-card .title')).toHaveText('American Robin')

  // The links under the card. A page that ends with the part about the bird itself has a second row under the
  // same name, at the part's end (e2e/bird-side.spec.ts holds that one), so the row is asked for by its own element.
  const row = dialog.locator('app-species-links').getByRole('navigation', { name: 'Learn more about this bird' })
  await expect(row).toBeVisible()
  const links = row.getByRole('link')
  await expect(links).toHaveText(['eBird', 'All About Birds', 'Wikipedia'])

  const expected = [
    'https://ebird.org/species/amerob',
    'https://www.allaboutbirds.org/guide/American_Robin',
    'https://en.wikipedia.org/wiki/American_robin',
  ]
  for (const [i, href] of expected.entries()) {
    const link = links.nth(i)
    await expect(link).toHaveAttribute('href', href)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', /\bnoopener\b/)
  }

  await page.waitForLoadState('networkidle')
  expect(contacted, 'requests the page made to the linked sites').toEqual([])
})
