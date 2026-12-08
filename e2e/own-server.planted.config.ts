import { defineConfig } from '@playwright/test'

// The run that own-server.spec.ts starts, and nothing else: the tests of own-server.planted.ts, which are made
// to fail, against the server that spec has started. It starts no server, and it keeps its files in the
// folder of the test that started it.
const { PLANTED_SITE, PLANTED_OUTPUT } = process.env
if (!PLANTED_SITE || !PLANTED_OUTPUT) throw new Error('This run is started by e2e/own-server.spec.ts, which says where its server is.')

export default defineConfig({
  testDir: '.',
  testMatch: 'own-server.planted.ts',
  retries: 0,
  workers: 1,
  // A test of this run is over in under a second. One that waits for an answer that never comes ends here.
  timeout: 10_000,
  reporter: 'json',
  outputDir: PLANTED_OUTPUT,
  use: { baseURL: PLANTED_SITE, browserName: 'chromium', serviceWorkers: 'block', viewport: { width: 1280, height: 800 } },
})
