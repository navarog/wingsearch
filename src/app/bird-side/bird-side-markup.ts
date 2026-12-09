/**
 * How the markup of a bird's part reaches the page.
 *
 * The part comes as markup in a file of the site's own (`assets/data/bird-side/<bird>.json`), made by
 * the build of the pages and held to its record by `scripts/bird-side/check.py`, which reads its
 * markup by the lists below before a commit can be merged. It is not handed to Angular as HTML:
 * Angular's sanitiser would take out most of what a page is made of (the map, the boxes and their
 * buttons, every mark the record goes by), and switching the sanitiser off for a string
 * (`bypassSecurityTrustHtml`) would leave the page with no guard of its own.
 *
 * So the markup is read here, by the browser's own reader, into a document of its own, in which no
 * script runs, no picture is asked for and no style holds; every element and attribute of it is
 * held to the lists; and only then is it moved into the page. One thing out of the lists and the
 * whole part is refused: a page without the part is a page as it always was, and a part with a
 * piece taken out would no longer be the part that was read and passed.
 *
 * The lists are the check's (`TAGS`, `ATTRIBUTES`, `STYLE_OF_AN_ELEMENT`, `MAP_SELECTOR`, `MAP_ID`, `MAP_PROPERTIES` and
 * `MAP_VALUE` in `scripts/bird-side/check.py`); `test/bird-side.test.mjs` holds the two to each other.
 *
 * One element of a part is a style sheet: a map's own `<style>`, which says how each land of this bird's
 * map is filled. A style sheet in a drawing holds for the whole page and not for the drawing alone, so
 * what it must not hold is not enough of a rule: one that neither fetched nor ran anything could still
 * restyle the page around the part. It is read for what it may hold. Each of its rules begins at a map
 * (the map's class, the group of its lands, the id of a bird's own lands) and goes down from there, and
 * sets nothing but how a land or a mark is filled and stroked and how the map lies in its place.
 */

/** The elements a part is made of. */
export const ELEMENTS = new Set([
  'a', 'b', 'blockquote', 'button', 'circle', 'div', 'figcaption', 'figure', 'footer', 'g', 'h2', 'i', 'img', 'li', 'main',
  'nav', 'ol', 'p', 'path', 'section', 'small', 'span', 'style', 'svg', 'title', 'ul', 'use',
])

/** Their attributes, beside the marks of the record (`data-…`). None is a handler, and none but `href` is an address. */
export const ATTRIBUTES = new Set([
  'alt', 'aria-hidden', 'aria-label', 'aria-labelledby', 'class', 'cx', 'cy', 'd', 'height', 'href', 'id', 'popover',
  'popovertarget', 'popovertargetaction', 'r', 'rel', 'role', 'style', 'target', 'type', 'viewbox', 'width', 'x', 'xmlns',
])

const MARK = /^data-[a-z-]+$/
// The style an element may carry: a bar's width and place, and the two lines of a narrow box.
const A_STYLE = '(?:(?:left|width):[\\d.]+%|opacity:[\\d.]+|white-space:normal|padding:[\\d.]+px [\\d.]+(?:px)?)'
const STYLE_OF_AN_ELEMENT = new RegExp(`^${A_STYLE}(?:;${A_STYLE})*;?$`)
// What the map's own style may not hold: anything that fetches a file or reaches outside its rules.
const NEVER_IN_A_STYLE = /[<@\\]|url|expression|import|behavior|binding/i
// A map's own id is made of its bird's name, and a name is no word of a style: "url" stands in "curlew". The words
// above are looked for in the style with those ids read as "#map".
const A_MAP_ID = '#map-[a-z0-9-]+-b(?![A-Za-z0-9_-])'
const MAP_ID = new RegExp(A_MAP_ID, 'g')
// What it may hold. A rule begins at a map and goes down from there: no comma outside a bracket, which
// would begin a second selector anywhere on the page, and no sign that reaches a neighbour or a parent.
const A_MAP_SELECTOR = '(?:\\.rangemap|\\.rm-b|#map-[a-z0-9-]+-b)(?![A-Za-z0-9_-])(?:[ .#:A-Za-z0-9_-]|\\([ .#:,A-Za-z0-9_-]*\\))*'
const MAP_SELECTOR = new RegExp(`^${A_MAP_SELECTOR}$`)
/** What a rule of a map's style may set: a fill, a stroke, and how the map lies in its place. */
export const MAP_PROPERTIES = new Set([
  'background', 'display', 'fill', 'height', 'shape-rendering', 'stroke', 'stroke-linejoin', 'stroke-width', 'vector-effect', 'width',
])
const A_MAP_VALUE = '[A-Za-z0-9_ .,#%()-]+'
const MAP_VALUE = new RegExp(`^${A_MAP_VALUE}$`)
const A_RULE = /([^{}]*)\{([^{}]*)\}/g
const OWN_MAP = /^#map-[a-z0-9-]+-b$/
// The map base: lands and their coast, and nothing else.
const BASE_ELEMENTS = new Set(['g', 'path'])
const BASE_ATTRIBUTES = new Set(['class', 'd', 'id', 'transform'])
/** The two marks between which the map base stands, in a part and in the base's own file. */
export const BASE_FROM = 'base'
export const BASE_TO = '/base'

/** What is wrong with a map's own style, or nothing. */
function styleFault(css: string): string | null {
  if (NEVER_IN_A_STYLE.test(css.replace(MAP_ID, '#map')))
    return 'the map’s style holds more than rules of fill and stroke'
  for (const [, selector, declarations] of css.matchAll(A_RULE)) {
    if (!MAP_SELECTOR.test(selector.trim()))
      return `a rule of the map’s style that does not begin at a map: ${selector.trim().slice(0, 60)}`
    for (const declaration of declarations.split(';').map(one => one.trim()).filter(one => one)) {
      const colon = declaration.indexOf(':')
      const [property, value] = [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()]
      if (colon < 1 || !MAP_PROPERTIES.has(property) || !MAP_VALUE.test(value))
        return `a rule of the map’s style that sets more than a fill, a stroke or the map’s place: ${declaration.slice(0, 60)}`
    }
  }
  if (css.replace(A_RULE, '').trim())
    return 'the map’s style holds something outside its rules'
  return null
}

/** What is wrong with one element, or nothing. */
function fault(element: Element): string | null {
  const name = element.localName
  if (!ELEMENTS.has(name))
    return `an element the pages are not made of: <${name}>`
  if (name === 'style' && element.parentElement?.localName !== 'svg')
    return 'a <style> that is not the map’s own'
  if (name === 'style') {
    const wrong = styleFault(element.textContent ?? '')
    if (wrong)
      return wrong
  }
  if (name === 'img' && (element.hasAttribute('src') || element.hasAttribute('srcset')))
    return 'a picture with an address of its own'
  for (const attribute of Array.from(element.attributes)) {
    const key = attribute.name.toLowerCase()
    const value = attribute.value
    if (key.startsWith('on'))
      return `a handler: ${key}`
    if (!ATTRIBUTES.has(key) && !MARK.test(key))
      return `an attribute the pages are not made of: ${key} on <${name}>`
    if (key === 'href') {
      const right = name === 'use' ? OWN_MAP.test(value)
        : name === 'a' && (value.startsWith('#') || /^https:\/\/[^/?#@:\\]+\//.test(value))
      if (!right)
        return `a link that is neither a place of the page nor an https address: ${value.slice(0, 60)}`
    }
    if (key === 'style' && !STYLE_OF_AN_ELEMENT.test(value))
      return `a style on an element that is not a bar’s width or place: ${value.slice(0, 60)}`
    if (key === 'target' && value !== '_blank')
      return `a link that opens in ${value.slice(0, 30)}`
  }
  return null
}

/** The first thing wrong under an element, the element itself left out or counted. */
function firstFault(top: Element, of: (element: Element) => string | null, comments: string[], withTop = false): string | null {
  const kinds = NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION
  const walker = top.ownerDocument.createTreeWalker(top, kinds)
  for (let node = withTop ? top as Node : walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const wrong = of(node as Element)
      if (wrong)
        return wrong
    } else if (node.nodeType !== Node.COMMENT_NODE || !comments.includes((node as Comment).data)) {
      return 'a comment or an instruction that is not the mark of the map base'
    }
  }
  return null
}

export interface ReadMarkup {
  /** The part, ready to be put into the page; `null` when it was refused. */
  nodes: DocumentFragment | null
  /** Why it was refused. */
  refused: string | null
}

/** The markup of a part and its boxes, read and held to the lists. */
export function readPart(markup: string): ReadMarkup {
  // A document of its own: nothing in it runs or is fetched while it is read and looked at.
  const read = new DOMParser().parseFromString(`<!doctype html><body>${markup}`, 'text/html')
  // A <body> or an <html> in the markup would hand its attributes to the document's own.
  const refused = read.head.childNodes.length || read.body.attributes.length || read.documentElement.attributes.length
    ? 'the markup holds something of a document’s own frame'
    : firstFault(read.body, fault, [BASE_FROM, BASE_TO])
  if (refused)
    return { nodes: null, refused }
  const nodes = document.createDocumentFragment()
  for (const node of Array.from(read.body.childNodes))
    nodes.appendChild(document.adoptNode(node))
  return { nodes, refused: null }
}

let lastBase: { file: string, read: ReadMarkup } | null = null

/**
 * The lands of the map base, from the base's own file: what stands between its two marks. The file is
 * the same for every bird, so what was read of it is kept, and each map gets a copy.
 */
export function readBase(file: string): ReadMarkup {
  if (lastBase?.file !== file)
    lastBase = { file, read: baseOf(file) }
  const { nodes, refused } = lastBase.read
  return { nodes: nodes ? nodes.cloneNode(true) as DocumentFragment : null, refused }
}

function baseOf(file: string): ReadMarkup {
  const read = new DOMParser().parseFromString(file, 'image/svg+xml')
  const top = read.documentElement
  if (top.localName !== 'svg' || read.getElementsByTagName('parsererror').length)
    return { nodes: null, refused: 'the map base is no picture of lands' }
  const marks = Array.from(top.childNodes)
    .filter(node => node.nodeType === Node.COMMENT_NODE && [BASE_FROM, BASE_TO].includes((node as Comment).data))
  if (marks.length !== 2 || (marks[0] as Comment).data !== BASE_FROM || (marks[1] as Comment).data !== BASE_TO)
    return { nodes: null, refused: 'the map base does not have its two marks' }
  const nodes = document.createDocumentFragment()
  for (let node = marks[0].nextSibling; node && node !== marks[1];) {
    const next = node.nextSibling
    if (node.nodeType === Node.ELEMENT_NODE) {
      const wrong = firstFault(node as Element, baseFault, [], true)
      if (wrong)
        return { nodes: null, refused: `the map base holds more than lands: ${wrong}` }
      nodes.appendChild(document.importNode(node, true))
    } else if (node.nodeType !== Node.TEXT_NODE || node.textContent.trim()) {
      return { nodes: null, refused: 'the map base holds more than lands' }
    }
    node = next
  }
  return { nodes, refused: null }
}

function baseFault(element: Element): string | null {
  if (!BASE_ELEMENTS.has(element.localName) || element.namespaceURI !== 'http://www.w3.org/2000/svg')
    return `<${element.localName}>`
  const more = Array.from(element.attributes).find(attribute => !BASE_ATTRIBUTES.has(attribute.name))
  return more ? `${more.name} on <${element.localName}>` : null
}
