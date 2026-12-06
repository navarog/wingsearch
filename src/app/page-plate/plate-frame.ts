// The frame of a plate on a card's page, as numbers: how tall the frame is for what the plate
// shows, and where the picture lies in it.
//
// Every plate is a file of 446 by 684 pixels, the card's picture box, with the bird cut out of
// its page and laid into the part of that box the card leaves free: no bird is wider than 355 or
// taller than 340 of those pixels, and around it the file is empty. On the card that is right. On
// the card's page the file was drawn whole, and the bird stood small in a tall white frame. So
// the page's frame takes the shape of the bird's own box, and the file is drawn larger than the
// frame, which cuts the empty part off.
//
// scripts/plates/plate-boxes.mjs measures the boxes and writes each frame's height by the same
// rule, of which it has a copy (a script cannot read this file); plate-frame.spec.ts and
// test/plate-boxes.test.mjs hold the two to each other and to what is written for every plate.

/** A plate's picture, in pixels: the card's picture box. */
export const PICTURE = { width: 446, height: 684 }

/** The box around a picture's drawn pixels (every pixel that is not fully transparent): left, top, width, height. */
export type PlateBox = readonly [number, number, number, number]

/** The room a frame leaves around the box, on each of its four sides, as a share of the frame's width. */
export const MARGIN = 0.05

/**
 * A frame's height is a whole number of eightieths of its width: the page has to know it before
 * the file of boxes is there, so it is in the bundle, as one character for each plate, and one
 * character holds no finer number. A step is 4 to 5 pixels on the page (the frame is 270 to 400
 * pixels wide).
 */
export const STEPS = 80

/** The lowest frame: twice as wide as it is tall. A wider box stands in it with more room above and below. */
export const LEAST = 40

/**
 * The tallest frame: the last step under the picture's own shape (684 by 446 is 122.7
 * eightieths), which is the frame every plate had. A taller box stands in it with more room at
 * its sides.
 */
export const GREATEST = 122

/**
 * The height of the frame for a box, in eightieths of the frame's width: the lowest step at
 * which the box, as wide as the frame less its margins, has the margin above and below it too.
 */
export function frameHeight(box: PlateBox): number {
  const [, , width, height] = box
  const needed = ((1 - 2 * MARGIN) * height / width + 2 * MARGIN) * STEPS
  // Less a hair, so that a height that is a whole step by arithmetic is not rounded up for the last bit of a division.
  return Math.min(GREATEST, Math.max(LEAST, Math.ceil(needed - 1e-9)))
}

/**
 * The heights of a pack's frames as text, one character for each plate: the character whose
 * code is the height. The codes from 40 to 122 are `(` to `z`, all of them printable.
 */
export const framesText = (heights: number[]): string => String.fromCharCode(...heights)

/** The height the text holds at a place, or `null` where it holds none that a frame can have. */
export function heightAt(frames: string, place: number): number | null {
  const height = frames.charCodeAt(place)
  return height >= LEAST && height <= GREATEST ? height : null
}

/**
 * Where the picture lies in a frame of that height so that its box is as large as the frame's
 * margins allow, in the middle of the frame: the picture's left, top, width and height in
 * percent of the frame's own width and height (left and width of its width, top and height of
 * its height), as CSS takes them for a box that is placed inside another.
 */
export function placing(box: PlateBox, height: number): { left: number, top: number, width: number, height: number } {
  const [left, top, boxWidth, boxHeight] = box
  // Everything in frame widths: the frame is 1 wide and `tall` tall.
  const tall = height / STEPS
  const scale = Math.min((1 - 2 * MARGIN) / boxWidth, (tall - 2 * MARGIN) / boxHeight)
  return {
    left: ((1 - boxWidth * scale) / 2 - left * scale) * 100,
    top: ((tall - boxHeight * scale) / 2 - top * scale) / tall * 100,
    width: PICTURE.width * scale * 100,
    height: PICTURE.height * scale / tall * 100,
  }
}

/**
 * The larger picture of a plate, which the page draws on a screen with more device pixels than
 * CSS pixels, holds the bird's box and nothing around it (scripts/plates/cut-plate.py). This is
 * where it lies in a frame of that height: exactly where the box of the whole picture lies, in
 * the same percent as `placing()` gives. So the bird stands in the same place whichever of the
 * two files is drawn, and the frame and everything around it are the same.
 */
export function placingBox(box: PlateBox, height: number): { left: number, top: number, width: number, height: number } {
  const [, , boxWidth, boxHeight] = box
  const tall = height / STEPS
  const scale = Math.min((1 - 2 * MARGIN) / boxWidth, (tall - 2 * MARGIN) / boxHeight)
  return {
    left: (1 - boxWidth * scale) / 2 * 100,
    top: (tall - boxHeight * scale) / 2 / tall * 100,
    width: boxWidth * scale * 100,
    height: boxHeight * scale / tall * 100,
  }
}

/**
 * The screens that are given the larger picture: one and a half device pixels to a CSS pixel and
 * more. The plate's component asks the screen this itself (plate-screen.ts) and then draws one file
 * in that file's place. It is not the condition of a `<source>` beside a rule of the stylesheet:
 * the two files lie in different places of the frame, and a browser does not follow a condition
 * with its picture and with its stylesheet at the same moment. On paper, which counts as a dense
 * screen, the stylesheet moved the picture at once while the `<img>` still held the card's file.
 */
export const DENSE_SCREEN = '(min-resolution: 1.5dppx)'
