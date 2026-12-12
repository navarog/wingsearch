import { test } from './fixtures'

/** The screen and input of the project the test runs in, for a browser profile the test opens itself. */
export const device = () => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  return { viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block' as const }
}
