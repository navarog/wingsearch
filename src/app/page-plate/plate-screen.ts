import { InjectionToken } from '@angular/core'
import { DENSE_SCREEN } from './plate-frame'

/** What the plate's component asks of a screen: whether the condition holds, and to be told when that changes. */
export type PlateScreen = Pick<MediaQueryList, 'matches' | 'addEventListener' | 'removeEventListener'>

/**
 * The screen the page is on, asked whether it is one the larger picture of a plate is for
 * (`DENSE_SCREEN`). A token so that a spec can hand in a screen of its own: the test browser has
 * one device pixel to a CSS pixel.
 */
export const PLATE_SCREEN = new InjectionToken<PlateScreen>('the screen a plate is drawn on', {
  providedIn: 'root',
  factory: () => matchMedia(DENSE_SCREEN),
})
