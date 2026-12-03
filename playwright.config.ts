import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

// Browser smoke tests. They run against the production build that CI deploys
// (`npm run build-pages`, base href /wingsearch/), served the way GitHub Pages serves it, never
// against the dev server: the failure they exist for -- a blank page with every spec green --
// only shows up in the real artifact. See e2e/README.md.
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const PORT = Number(process.env.E2E_PORT || 4173)
const CI = !!process.env.CI

if (!existsSync(`${SITE}/index.html`)) {
  throw new Error(`No build at ${SITE}. Run \`npm run build-pages\` first (or set E2E_SITE).`)
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  // No retries: a smoke test that passes on the second try is hiding something worth seeing.
  retries: 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/wingsearch/`,
    // The production build registers ngsw-worker.js. A service worker would cache the site
    // between tests and could fetch past the analytics block below, so it never registers.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'phone',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `node e2e/pages-server.mjs ${SITE} ${PORT}`,
    url: `http://127.0.0.1:${PORT}/wingsearch/`,
    reuseExistingServer: !CI,
  },
})
