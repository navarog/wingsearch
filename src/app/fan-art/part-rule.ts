// What the "Fan art" part of a bird's page may hold, as a function of the part as it is drawn.
//
// It is for the tests: the spec that draws the part of every bird and hummingbird card
// (fan-art.spec.ts) and the browser tests that open every card's page (e2e/every-card.spec.ts) read
// a part with it. The app does not use it. It imports nothing and reaches for nothing outside
// itself, so a browser test can hand it to the page as it stands.
//
// The rule (the site's owner, 6 Dec 2026): no page shows, in this part, a credit, a heading or a
// note with no picture under it, and a part without a picture says "No fan art for this bird yet.",
// followed by the way to send one.
//
// Four things of the part stand without a picture: its heading, that sentence, the link and the
// note under the link. Each is its own words and nothing else, so a credit that is written into one
// of them is found as it is found beside them.
//
// The part is everything its element draws. Its lines are in one section, and what the element
// holds beside that section, before it, after it or around it, is in the part and under no
// picture as well. So the rule is handed the part's element and reads all of it.

export interface PartRule {
  /** The addresses of the pictures the site has. A picture of the part has to be one of them; not looked at when left out. */
  files?: string[]
  /** The part's heading, in the page's language. Any words will do when left out. */
  heading?: string
  /** The sentence of a bird without a picture, in the page's language. Any words will do when left out. */
  none?: string
  /** What the link that sends a picture says, in the page's language. Any words will do when left out. */
  link?: string
  /** The note under that link, in the page's language. Any words will do when left out. */
  note?: string
  /** What the address of the way to send a picture begins with. Any address will do when left out. */
  form?: string
}

/**
 * Everything that is wrong with one "Fan art" part; an empty list for a part as it has to be.
 *
 * A part is its heading; then either the pictures, each in its place with its credit under it, or
 * the sentence that the bird has none; then the link that sends a picture; then the note about
 * sending one. Nothing else has a place in it. So a heading, a credit, a caption or a note that
 * stands under no picture is named here, whatever it is called, and so is a part without a picture
 * that does not say so, or says so and is not followed by the link.
 *
 * The heading, the sentence, the link and the note are held to their own words: to the ones the
 * rule is given, and to holding no element that says anything else. They are the four places of
 * the part where words stand without a picture, so a credit put inside one of them is named too.
 *
 * Handed the part's element, the rule reads what stands in it beside the section of those lines
 * too: an element there that says anything, words written straight into the part, and a second
 * section. Handed the section alone, it reads the section.
 *
 * A picture's place that holds no picture is named as well. The app leaves a place so, with its
 * credit, when a picture's file does not arrive on a visit; a test that draws every bird meets no
 * such place as long as every picture it draws is a file the site has, which `files` holds it to.
 */
export function partFaults(part: Element, rule: PartRule = {}): string[] {
  const faults: string[] = []
  // What an element says, with a space between what its children say: a heading and the line under it are two things.
  const words = (node: Node): string => node.nodeType === 3 ? node.textContent ?? '' : Array.from(node.childNodes).map(words).join(' ')
  const said = (node: Node) => words(node).replace(/\s+/g, ' ').trim()
  const short = (text: string) => text.length > 70 ? text.slice(0, 67) + '…' : text
  const classOf = (el: Element) => (el.getAttribute('class') ?? '').trim()
  const named = (el: Element) => el.tagName.toLowerCase() + (classOf(el) ? '.' + classOf(el).split(/\s+/).join('.') : '')
  const is = (el: Element | undefined, tag: string, name = '') => !!el && el.tagName === tag && classOf(el) === name
  const kind = (el: Element) => /^H[1-6]$/.test(el.tagName) ? 'heading'
    : el.tagName === 'FIGCAPTION' || /credit|caption/i.test(classOf(el)) ? 'credit' : 'text'
  // Words written straight into an element, beside its children.
  const loose = (el: Element) => Array.from(el.childNodes).filter(node => node.nodeType === 3 && said(node)).map(said)
  // The part's own lines stand without a picture: the heading, the sentence, the link and the note.
  // Each is its words and nothing else. An element in one of them that says something is a heading,
  // a credit or a note under no picture, as it is beside them. `own` is what the line is made of.
  const inside = (line: Element, what: string, own: Element[] = []) => {
    const others = Array.from(line.querySelectorAll('*')).filter(el => !own.includes(el) && said(el))
    // One that stands inside another is said with that one.
    for (const el of others.filter(one => !others.some(other => other !== one && other.contains(one))))
      faults.push(`the ${kind(el)} "${short(said(el))}" (${named(el)}) stands in ${what}, under no picture`)
  }
  // And its words are the ones the rule gives, where it gives them.
  const says = (line: Element, what: string, expected: string | undefined) => {
    if (expected !== undefined && said(line) !== expected) faults.push(`${what} says "${short(said(line))}" and not "${expected}"`)
  }

  const section = part.matches('section.art') ? part : part.querySelector('section.art')
  if (!section) return ['the part is not drawn']

  // The part is all that its element draws, and the lines are in its section. Whatever else it
  // holds stands under no picture: beside the section, and beside anything that is put around it.
  if (section !== part) {
    const beside = 'beside the part\'s lines, under no picture'
    for (let at = section; at !== part; at = at.parentElement) {
      const around = at.parentElement
      for (const text of loose(around)) faults.push(`the text "${short(text)}" stands ${beside}`)
      for (const el of Array.from(around.children)) {
        if (el !== at && said(el)) faults.push(`the ${kind(el)} "${short(said(el))}" (${named(el)}) stands ${beside}`)
      }
    }
    if (part.querySelectorAll('section.art').length > 1) faults.push('the part has more than one section of lines')
  }

  const children = Array.from(section.children)
  const heading = is(children[0], 'H2') ? children[0] : undefined
  const pictures = children.filter(el => is(el, 'UL', 'pictures'))
  const none = children.filter(el => is(el, 'P', 'none'))
  const submit = children.filter(el => is(el, 'P', 'submit'))
  const note = children.filter(el => is(el, 'P', 'submit-note'))

  if (!heading || !said(heading)) faults.push('the part does not begin with its heading')
  else {
    inside(heading, 'the part\'s heading')
    says(heading, 'the part\'s heading', rule.heading)
  }

  // Whatever else stands in the part stands under no picture: a small heading, a credit, a note.
  for (const el of children) {
    if (el !== heading && !pictures.includes(el) && !none.includes(el) && !submit.includes(el) && !note.includes(el))
      faults.push(`the ${kind(el)} "${short(said(el))}" (${named(el)}) stands under no picture`)
  }
  for (const words of loose(section)) faults.push(`the text "${short(words)}" stands under no picture`)

  // The pictures: each is a place with the picture in it and the credit under it.
  if (pictures.length > 1) faults.push('the part has more than one row of pictures')
  const pieces = pictures.flatMap(list => Array.from(list.children))
  for (const list of pictures) {
    if (!list.children.length) faults.push('the row of pictures holds no picture')
    for (const words of loose(list)) faults.push(`the text "${short(words)}" stands under no picture`)
  }
  for (const item of pieces) {
    const inside = item.children[0] ?? item
    const figure = item.tagName === 'LI' && item.children.length === 1 && is(inside, 'FIGURE', 'piece') ? inside : undefined
    if (!figure || loose(item).length) {
      faults.push(`the ${kind(inside)} "${short(said(item))}" (${named(inside)}) stands under no picture`)
      continue
    }
    const [frame, credit, ...more] = Array.from(figure.children)
    if (!is(frame, 'DIV', 'frame') || !is(credit, 'FIGCAPTION') || more.length || loose(figure).length) {
      faults.push(`the credit "${short(said(figure))}" does not stand under the place of a picture`)
      continue
    }
    if (!said(credit)) faults.push('a picture has no credit under it')
    if (said(frame)) faults.push(`the text "${short(said(frame))}" stands in the place of a picture`)
    if (!(frame as HTMLElement).style.aspectRatio) faults.push(`the place over the credit "${short(said(credit))}" has no shape`)
    const images = Array.from(frame.querySelectorAll('img'))
    const src = images[0]?.getAttribute('src') ?? ''
    if (images.length !== 1 || !src)
      faults.push(`the credit "${short(said(credit))}" stands under a place with no picture in it`)
    else if (rule.files && !rule.files.includes(src))
      faults.push(`the credit "${short(said(credit))}" stands under ${src}, which is no picture the site has`)
  }

  // Without a picture the part says so, once, and with one it does not.
  if (none.length > 1) faults.push('the part says more than once that the bird has no fan art')
  if (!pieces.length && !none.length) faults.push('the part has no picture and does not say that the bird has no fan art')
  if (pieces.length && none.length) faults.push('the part says that the bird has no fan art, and has a picture')
  for (const sentence of none) {
    if (!said(sentence)) faults.push('the sentence that the bird has no fan art has no words')
    else if (rule.none !== undefined && said(sentence) !== rule.none)
      faults.push(`the part says "${short(said(sentence))}" where a bird without a picture says "${rule.none}"`)
    if (said(sentence)) inside(sentence, 'the sentence that the bird has no fan art')
  }

  // Last, always, the way to send a picture and the note about it.
  if (!submit.length) faults.push('the part has no way to send a picture')
  if (submit.length > 1) faults.push('the way to send a picture stands more than once')
  if (!note.length) faults.push('the part has no note about sending a picture')
  if (note.length > 1) faults.push('the note about sending a picture stands more than once')
  for (const way of submit) {
    const links = Array.from(way.querySelectorAll('a'))
    const href = links[0]?.getAttribute('href') ?? ''
    if (links.length !== 1 || !said(links[0]) || !href || (rule.form !== undefined && !href.startsWith(rule.form)))
      faults.push('the way to send a picture is not one link to the form')
    else {
      // The line is the link and nothing beside it, and the link is its words.
      const line = 'the line of the link that sends a picture'
      for (const text of loose(way)) faults.push(`the text "${short(text)}" stands in ${line}, under no picture`)
      inside(way, line, [links[0]])
      says(links[0], 'the link that sends a picture', rule.link)
    }
  }
  for (const line of note) {
    if (!said(line)) faults.push('the note about sending a picture has no words')
    else {
      inside(line, 'the note about sending a picture')
      says(line, 'the note about sending a picture', rule.note)
    }
  }
  const before = pictures[0] ?? none[0]
  if (before && submit[0] && before.nextElementSibling !== submit[0]) {
    faults.push(before === none[0] ? 'the sentence that the bird has no fan art is not followed by the way to send a picture'
      : 'the pictures are not followed by the way to send a picture')
  }
  if (submit[0] && note[0] && submit[0].nextElementSibling !== note[0])
    faults.push('the way to send a picture is not followed by the note about it')

  return faults
}
