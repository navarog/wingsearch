#!/usr/bin/env node
// Measures where the bird is in every picture of the historical plates, and writes what the page
// of a card needs to frame it.
//
//   node scripts/plates/plate-boxes.mjs            # measure every picture of the pack, write both files
//   node scripts/plates/plate-boxes.mjs --check    # measure, write nothing, fail if a file is not what was measured
//
// A plate's picture is 446 by 684 pixels, the card's picture box, and the bird fills a part of it;
// the rest is transparent. The page of a card frames the bird and not the whole picture
// (src/app/page-plate/plate-frame.ts has the rule). For that it needs, for every plate:
//
//   src/assets/data/plate-boxes.json        the box around every pixel of the picture that is not
//                                           fully transparent: left, top, width, height. Fetched
//                                           with the credits, by the first page of a visit that
//                                           has a plate, whatever the visitor chose for the cards.
//   src/app/page-plate/plate-frames.json    the height of the plate's frame, which the page has to
//                                           know before that file is there: one character for each
//                                           plate, in the order of the card ids. In the bundle.
//
// Run it after scripts/plates/import-plates.py whenever a picture is added to the pack, taken out
// or cut again; `npm run test:data` fails until it has been. It measures and writes those two
// files and changes nothing else: no picture is written, and none is read but the pack's.
//
// It needs Node and nothing else: no package, no browser, no network. Which pixels of a picture
// are drawn is read from the file's own bytes by webp-alpha.mjs, beside this file.
//
//   --pictures <folder>   measure the <id>.webp of another folder     (the tests use these three
//   --boxes <file>        the file of boxes to write or to check        to try the script on other
//   --frames <file>       the file of frame heights to write or check   pictures and changed files)

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { drawnBox } from './webp-alpha.mjs'

// The rule for a frame's height, as src/app/page-plate/plate-frame.ts has it for the page, where
// it is explained. It is written down twice because a script cannot read the page's TypeScript;
// test/plate-boxes.test.mjs holds these numbers to that file's, and each of the two is held to
// the heights that are written for the whole pack (there, and in plate-frame.spec.ts).
export const PICTURE = { width: 446, height: 684 }
export const MARGIN = 0.05
export const STEPS = 80
export const LEAST = 40
export const GREATEST = 122

/** The height of the frame for a box, in eightieths of the frame's width. */
export function frameHeight([, , width, height]) {
  const needed = ((1 - 2 * MARGIN) * height / width + 2 * MARGIN) * STEPS
  return Math.min(GREATEST, Math.max(LEAST, Math.ceil(needed - 1e-9)))
}

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const PACK = join(ROOT, 'src/assets/cards/birds-plates')
const BOXES = join(ROOT, 'src/assets/data/plate-boxes.json')
const FRAMES = join(ROOT, 'src/app/page-plate/plate-frames.json')

const ABOUT = 'Where the bird is in each picture of the historical plates (assets/cards/birds-plates/<id>.webp, '
  + `${PICTURE.width} by ${PICTURE.height} pixels), by card id: left, top, width and height of the box around every pixel `
  + 'that is not fully transparent. A card\'s page draws the plate so that this box fills the plate\'s frame. '
  + 'Measured by scripts/plates/plate-boxes.mjs; do not edit by hand.'

/** The pictures of a folder, `<id>.webp`, in the order of their ids. */
function picturesIn(folder) {
  return readdirSync(folder).filter(name => /^[1-9]\d*\.webp$/.test(name))
    .map(name => name.slice(0, -'.webp'.length)).sort((a, b) => Number(a) - Number(b))
}

/** The box of every picture, by card id. Fails on a picture that is not a plate's size or has nothing drawn in it. */
export function measure(folder) {
  const boxes = {}
  const problems = []
  for (const id of picturesIn(folder)) {
    let read
    try {
      read = drawnBox(readFileSync(join(folder, `${id}.webp`)))
    } catch (error) {
      problems.push(`${id}.webp: the picture cannot be read: ${error.message}`)
      continue
    }
    if (read.width !== PICTURE.width || read.height !== PICTURE.height)
      problems.push(`${id}.webp: ${read.width} by ${read.height}, not a plate's ${PICTURE.width} by ${PICTURE.height}`)
    else if (!read.box) problems.push(`${id}.webp: every pixel is transparent`)
    else boxes[id] = read.box
  }
  if (problems.length) throw new Error(problems.join('\n'))
  return boxes
}

/** The file of boxes as text: a box a line, so that a change to one plate is one line of a diff. */
export function boxesText(boxes) {
  const rows = Object.entries(boxes).map(([id, box]) => ` ${JSON.stringify(id)}: [${box.join(', ')}]`)
  return `{\n "about": ${JSON.stringify(ABOUT)},\n "boxes": {\n${rows.join(',\n')}\n }\n}\n`
}

/** The file of frame heights as text: for each box, in the order of the boxes, the character whose code is the height. */
export function framesFileText(boxes) {
  return JSON.stringify({ heights: String.fromCharCode(...Object.values(boxes).map(frameHeight)) }) + '\n'
}

function main() {
  const { values } = parseArgs({
    options: {
      check: { type: 'boolean', default: false },
      pictures: { type: 'string', default: PACK },
      boxes: { type: 'string', default: BOXES },
      frames: { type: 'string', default: FRAMES },
    },
  })
  const boxes = measure(values.pictures)
  const texts = [[values.boxes, boxesText(boxes)], [values.frames, framesFileText(boxes)]]

  if (values.check) {
    const problems = []
    const written = existsSync(values.boxes) ? JSON.parse(readFileSync(values.boxes, 'utf8')).boxes || {} : {}
    for (const id of new Set([...Object.keys(boxes), ...Object.keys(written)])) {
      if (!boxes[id]) problems.push(`${id}: a box and no picture`)
      else if (!written[id]) problems.push(`${id}: a picture and no box`)
      else if (String(boxes[id]) !== String(written[id]))
        problems.push(`${id}: the box is ${JSON.stringify(written[id])} in the file, and the picture's is ${JSON.stringify(boxes[id])}`)
    }
    for (const [path, text] of texts)
      if (!existsSync(path) || readFileSync(path, 'utf8').replace(/\r\n/g, '\n') !== text) problems.push(`${path} is not what the pictures give`)
    if (problems.length) {
      console.error(problems.join('\n') + `\n${problems.length} problem(s). Run node scripts/plates/plate-boxes.mjs, which measures the pictures and writes both files.`)
      process.exit(1)
    }
  } else {
    for (const [path, text] of texts) writeFileSync(path, text)
  }

  const heights = Object.values(boxes).map(frameHeight)
  console.error(`${heights.length} boxes ${values.check ? 'are what the pictures give' : 'measured and written'}. `
    + `Frames at the lowest step: ${heights.filter(height => height === LEAST).length}, `
    + `at the tallest: ${heights.filter(height => height === GREATEST).length}.`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
