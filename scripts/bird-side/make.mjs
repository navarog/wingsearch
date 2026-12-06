#!/usr/bin/env node
// The bird side of a card's page: what each bird's page says, and the record of every statement on it.
//
//   node scripts/bird-side/make.mjs            writes the files below
//   node scripts/bird-side/make.mjs --check    writes nothing; ends with 1 when a file is not what it would write
//
// What a page says comes from two places and no third: the proved data (data/<bird>.json: passages
// copied out of a scan's text layer and proved against it by proof/proof.py) and the page's list of
// statements (specs/<bird>.json). A statement is one of five kinds:
//
//   say      a short plain sentence, tied to the passage or passages it rests on ("on")
//   quote    words of a passage, exactly, with a mark where they begin or end inside the passage
//   word     a word or a few of a passage, exactly (under an icon, in the legend, in a list of names)
//   number   a figure of the book, with its conversion (the data's own: the figure times a stated factor)
//   none     that a thing was looked for and not found, with what was read
//
// It writes:
//
//   src/assets/data/bird-side/<bird>.json   what the app draws a bird's side from
//   src/assets/data/bird-side/index.json    which birds have one, by scientific name
//   scripts/bird-side/record/FACTS.tsv      every statement, one line per passage it rests on
//   scripts/bird-side/record/PAGE-TEXTS.tsv every other text that is not a label, with what it is made from
//
// In the page's file every text a visitor is shown is one of three things, and the app draws nothing
// else: a statement (`fact`: a line or more of FACTS.tsv), a text made from the data or the lists
// (`mark`, `key`, `text`: a line of PAGE-TEXTS.tsv), or a label, the site's own words (`label`: a line
// of labels.txt, and a row of the translation sheets). test/bird-side.test.mjs holds the files to that.
//
// Node only, no package, no request.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const HERE = 'scripts/bird-side'
export const APP = 'src/assets/data/bird-side'
export const RECORD = `${HERE}/record`

/** A ruler ends at the first of these (cm) that holds every bar. */
export const AXIS_ENDS = [25, 50, 100, 150, 200, 250, 300]
export const KINDS = ['lives', 'breeds', 'winters', 'all-year']
const KIND_LABEL = { lives: 'Lives', breeds: 'Breeds', winters: 'Winters', 'all-year': 'All year' }
const KIND_MEANS = {
  lives: 'Lives: the book says it is found there.',
  breeds: 'Breeds: it nests and raises its young there.',
  winters: 'Winters: it spends the winter there.',
  'all-year': 'All year: it stays there the whole year.',
}
export const SECTIONS = ['Fun facts', 'What it eats', 'How it’s built', 'Where it lives', 'The name', 'Sources']
/** The bar every bird is measured against: an entry of data/_compare.json. */
const COMPARE_WITH = { label: 'A Wood-Pigeon', number: 'C:pigeon_len', why: 'For the Wood-Pigeon’s length.' }

export const FACT_COLUMNS = ['bird', 'file', 'section', 'fact', 'kind', 'shown', 'passage_no', 'entry', 'passage', 'differences', 'book',
  'printed_page', 'leaf', 'text_layer_file', 'text_layer_sha256', 'page_picture', 'page_picture_sha256', 'scan', 'whose', 'proved',
  'read_on_the_picture', 'second_reading', 'note']
export const TEXT_COLUMNS = ['bird', 'mark', 'key', 'text', 'made_from']

/** The name of a bird's files: its scientific name in small letters, with a hyphen for the space. */
export const fileOf = scientific => scientific.toLowerCase().replace(/ /g, '-')

const fail = message => { throw new Error(message) }

/** The words of an entry as a page shows them: its parts, joined as the data says they join. */
export function wordsOf(entry) {
  let out = ''
  entry.parts.forEach((part, k) => {
    const joins = part.joins ?? ''
    if (k === 0) out = part.text
    else if (joins.includes('word')) out += part.text
    else if (joins) out += ' ' + part.text
    else out += ' … ' + part.text
  })
  return out
}

const differencesOf = entry => entry.parts.flatMap(p => (p.differences ?? []).map(d => `${d.text_layer} → ${d.scan}`)).join('; ')
const pageWord = page => /^\d/.test(String(page)) ? 'p. ' + page : String(page)
/** A width in per cent, as the page's file holds it: two decimals at most, no zeros at the end. */
export const widthOf = (amount, end) => {
  const text = (100 * amount / end).toFixed(2)
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text
}

/**
 * Everything the generator reads, through `read` (a path from the top of the repository to its text),
 * so that a test can hand it a changed copy of one file.
 */
export function inputs(read = file => fs.readFileSync(path.join(ROOT, file), 'utf8'), list = dir => fs.readdirSync(path.join(ROOT, dir))) {
  const json = file => JSON.parse(read(`${HERE}/${file}`))
  const specs = list(`${HERE}/specs`).filter(f => f.endsWith('.json')).sort().map(f => json(`specs/${f}`))
  return {
    specs,
    data: Object.fromEntries(specs.map(s => [s.bird, json(`data/${fileOf(s.bird)}.json`)])),
    compare: json('data/_compare.json'),
    works: json('works.json').works,
    books: json('books.json').books,
    files: json('sources.json').files,
    pictures: json('pictures.json').pictures,
    icons: json('icons.json').icons,
    readings: {
      sentences: json('readings/plain-sentences.json').readings,
      pictures: json('readings/pictures.json').readings,
      notFound: json('readings/not-found.json').readings,
    },
  }
}

class Bird {
  constructor(spec, all) {
    this.spec = spec
    this.all = all
    this.name = spec.bird
    this.data = all.data[spec.bird]
    this.items = new Map(this.data.items.map(i => [i.id, i]))
    this.headings = new Map(this.data.headings.map(h => [h.id, h]))
    this.facts = []          // every statement of the page, in the order of the page
    this.ids = new Set()
    this.texts = []          // every other text that is not a label
    this.labels = new Set()
    this.passages = {}       // the passages the page's boxes show, by entry
    this.section = 'The bird'
  }

  // ---- the data ----

  /** An entry of the data by its reference: an item's id, H:<heading>, C:<item of the shared file>, CH:<its heading>. */
  entry(ref) {
    const compare = this.all.compare
    let e
    if (ref.startsWith('H:')) e = { ...this.headings.get(ref.slice(2)), kind: 'heading' }
    else if (ref.startsWith('CH:')) e = { ...compare.headings.find(h => h.id === ref.slice(3)), kind: 'heading' }
    else if (ref.startsWith('C:')) e = { ...compare.items.find(i => i.id === ref.slice(2)) }
    else e = { ...this.items.get(ref) }
    if (!e.parts) fail(`${this.name}: no entry ${ref} in the data`)
    e.ref = ref
    if (e.kind !== 'heading' && !e.of) {
      const head = (ref.startsWith('C:') ? compare.headings : this.data.headings).find(h => h.id === e.heading)
      if (head?.of) e.of = head.of
    }
    return e
  }

  /** The words of an entry from `a` to the end of `b`, exactly, and whether that begins or ends inside it. */
  stretch(ref, a, b) {
    const e = this.entry(ref)
    const text = wordsOf(e)
    const cut = e.cut ?? {}
    if (a === undefined) return [text, !!cut.start, !!cut.end]
    const i = text.indexOf(a)
    let j = i < 0 ? -1 : text.indexOf(b, i)
    if (i < 0 || j < 0) fail(`${this.name}: “${a}” … “${b}” is not in ${ref}`)
    j += b.length
    return [text.slice(i, j), i > 0 || !!cut.start, j < text.length || !!cut.end]
  }

  workOf(volume) {
    return this.all.books[volume].work
  }

  /** Author, title, volume, year, page: the line under a passage. */
  citeLong(volume, page) {
    const w = this.all.works[this.workOf(volume)]
    let vol = this.all.books[volume].volume
    vol = !vol || w.title.includes('vol.') || w.title.includes('part') ? '' : ', ' + (/^\d+$/.test(String(vol)) ? 'vol. ' + vol : vol)
    return `${w.author}, ${w.title}${vol}, ${w.year}${page ? ', ' + pageWord(page) : ''}.`
  }

  // ---- labels, texts and statements ----

  /** A label: the site's own words. */
  L(text) {
    this.labels.add(text)
    return { label: text }
  }

  /** A text that is no statement of its own and no label: made from the data or from a list, or written in the spec. */
  T(mark, key, text, madeFrom, more = {}) {
    this.texts.push({ mark, key, text, made_from: madeFrom })
    return { mark, key, text, ...more }
  }

  numberShown(e) {
    const q = e.qualifier ? e.qualifier + ' ' : ''
    if (e.conversion) return [q + e.conversion.value, ' ' + e.conversion.unit]
    if (e.unit === 'per cent') return [q + e.value, '%']
    return [q + e.value, ' ' + e.unit]
  }

  /** A statement, noted for FACTS.tsv. `marks`: whether a word stands in quotation marks; `info`: whether an (i) follows it. */
  S(s, { marks = true, info = true } = {}) {
    const fid = s.id
    if (this.ids.has(fid)) fail(`${this.name}: the id ${fid} is used twice`)
    this.ids.add(fid)
    const fact = { id: fid, section: this.section, refs: [] }
    const out = { fact: fid, open: '', close: '' }
    if ('say' in s) {
      Object.assign(fact, { kind: 'say', shown: s.say, refs: [...s.on] })
    } else if ('quote' in s || 'word' in s) {
      const kind = 'quote' in s ? 'quote' : 'word'
      const [text, cutA, cutB] = this.stretch(s[kind], s.from, s.to)
      Object.assign(fact, { kind, shown: text, refs: [s[kind], ...(s.also ?? [])] })
      if (kind === 'quote') Object.assign(out, { open: '“' + (cutA ? '… ' : ''), close: (cutB ? ' …' : '') + '”' })
      else if (marks) Object.assign(out, { open: '“', close: '”' })
    } else if ('number' in s) {
      const [value, unit] = this.numberShown(this.entry(s.number))
      Object.assign(fact, { kind: 'number', shown: value + unit, refs: [s.number] })
      Object.assign(out, { value, unit })
    } else if ('none' in s) {
      Object.assign(fact, { kind: 'none', shown: s.none, looked: s.looked })
    } else {
      fail(`${this.name}: ${fid} is no statement`)
    }
    this.facts.push(fact)
    Object.assign(out, { kind: fact.kind, text: fact.shown })
    if (info) {
      out.info = { refs: fact.refs }
      if (fact.kind === 'none')
        out.info.looked = this.T('looked', fid, fact.looked, 'spec: what was read for it; a second reader held it against the pages it names (readings/not-found.json)')
      for (const ref of fact.refs) this.passage(ref, fact.kind === 'number')
      fact.out = out               // its name for a screen reader is given once every statement is known
    }
    return out
  }

  /**
   * What a box shows of an entry: its words, where they stand and whose they are; and, in the box of a
   * figure (`ofNumber`), the book's own figure with its conversion and what it measures.
   */
  passage(ref, ofNumber = false) {
    const e = this.entry(ref)
    if (!this.passages[ref]) {
      const cut = e.cut ?? {}
      const p = {
        heading: e.kind === 'heading',
        open: cut.start ? '… ' : '',
        close: cut.end ? ' …' : '',
        words: this.T('passage', ref, wordsOf(e), 'data: the passage of this entry, as proved'),
        source: this.T('source', this.workOf(e.volume), this.citeLong(e.volume, e.page), 'list: the work (works.json) and the page of the entry'),
        scan: e.scan,
      }
      if (e.by) p.by = this.T('whose', ref, `Words of ${e.by}.`, 'data: whose words the entry gives')
      if (e.of) p.of = this.T('whose', ref, `The book says this ${e.of}.`, 'data: of which form of the bird the book says it')
      this.passages[ref] = p
    }
    if (ofNumber && !this.passages[ref].figure) {
      const q = e.qualifier ? e.qualifier + ' ' : ''
      const c = e.conversion
      const line = c
        ? `The book’s own figure: ${q}${e.value} ${e.unit}. ${c.how}, so ${e.value.replace('·', '.')} × ${c.factor} = ${c.value} ${c.unit}.`
        : `The book’s own figure: ${q}${e.value} ${e.unit}.`
      this.passages[ref].figure = this.T('conv', ref, line, 'data: the book’s figure, and the figure times the stated factor')
      this.passages[ref].measures = this.T('numlabel', ref, e.label, 'data: what the entry measures')
    }
  }

  /** A short block: one statement set big, and at most one more line under it. */
  block(b) {
    const out = { head: this.S(b.head) }
    if (b.more) out.more = this.S(b.more)
    return out
  }

  /** What a second reader of the pictures found for these exact words. */
  seen(figure, text) {
    const r = this.all.readings.pictures.find(x => x.figure === figure && x.text === text)
    return 'spec: written for this page; ' + (r ? 'held against the picture by a second reader: ' + (r.agrees === true ? 'agrees' : 'DOES NOT AGREE')
      : 'NOT YET held against the picture by a second reader')
  }

  picture(f) {
    const made = this.all.pictures[f.figure] ?? fail(`${this.name}: no picture ${f.figure} in pictures.json`)
    // a picture's file is named after it: the page writes the address in one piece
    if (made.file !== `${f.figure}.webp`) fail(`${this.name}: the file of the picture ${f.figure} is not ${f.figure}.webp`)
    const [width, height] = made.size
    const out = { figure: f.figure, width, height, tall: height > width }
    this.texts.push({ mark: 'alt', key: f.figure, text: f.alt, made_from: this.seen(f.figure, f.alt) })
    out.alt = f.alt
    if (f.caption) {
      // a caption is shown as the book's lettering, without marks
      const c = { ...f.caption }
      if ('quote' in c) { c.word = c.quote; delete c.quote }
      out.caption = this.S(c, { marks: false })
    }
    out.credit = this.T('credit', f.figure, f.credit, this.seen(f.figure, f.credit))
    if (f.note) out.note = this.T('credit', f.figure, f.note, this.seen(f.figure, f.note))
    return out
  }

  /** A bar or a line drawn by code: as wide as its number is of the ruler's end. */
  bar(ref, amount, end) {
    return { entry: ref, end, width: widthOf(amount, end) }
  }

  /** The ruler's numbers: one under every line of the grid; the unit stands once, at the end. */
  axis(part, end, unit) {
    const from = 'rule: a ruler has six lines, at every fifth of its end; the end is the first of a fixed list that holds every bar'
    return {
      ticks: [0, 1, 2, 3, 4, 5].map(k => this.T('axis', `${part} ${k}/5 of ${end}`, String(end * k / 5), from, { at: k * 20 })),
      unit: this.T('axis', `${part} unit`, unit, 'rule: the unit of the ruler’s numbers'),
    }
  }

  // ---- the parts of the page ----

  top() {
    const works = this.all.works
    return {
      label: this.L('The bird'),
      from: this.L('From old books:'),
      works: this.spec.works.map(w => this.T('source', w, `${works[w].cite}, ${works[w].year}`, 'list: the short name and the year of the work (works.json)')),
      ...(this.spec.intro ? { intro: this.S(this.spec.intro) } : {}),
    }
  }

  fun() {
    return { title: this.L('Fun facts'), picture: this.picture(this.spec.hero), facts: this.spec.funfacts.map(b => this.block(b)) }
  }

  eats() {
    const sp = this.spec.eats
    const out = { title: this.L('What it eats') }
    const amount = ref => Number(this.entry(ref).value)
    if (sp.bar) {
      out.bar = {
        label: this.L(sp.bar.label),
        parts: sp.bar.parts.map(p => ({
          colour: p.colour, bar: this.bar(p.num.number, amount(p.num.number), 100),
          word: this.S(p.word, { marks: false, info: false }), number: this.S(p.num),
        })),
      }
      out.shares = {
        rows: sp.tiles.map(t => ({
          icon: t.icon, colour: t.colour, bar: this.bar(t.num.number, amount(t.num.number), 100),
          word: this.S(t.word, { marks: false, info: false }), number: this.S(t.num),
        })),
        axis: this.axis('eats', 100, '%'),
      }
    } else {
      out.kicker = this.L('In the book’s words')
      out.tiles = sp.tiles.map(t => ({ icon: t.icon, word: this.S(t.word, { marks: false }) }))
    }
    if (sp.tiles_note) out.note = this.L(sp.tiles_note)
    out.blocks = (sp.blocks ?? []).map(b => this.block(b))
    return out
  }

  built() {
    const sp = this.spec.built
    const out = { title: this.L('How it’s built') }
    const cell = (label, s) => {
      const c = { label: this.L(label), statement: this.S(s) }
      if ('number' in s) c.measures = this.T('numlabel', s.number, this.entry(s.number).label, 'data: what the entry measures')
      return c
    }
    out.cells = [cell('How long', sp.length), cell('Wings spread', sp.wingspan), cell('How heavy', sp.weight)]
    // the bars on a ruler: what the page measures, then what it is measured against
    const cm = ref => Number(this.entry(ref).conversion.value)
    const again = s => {
      const c = this.entry(s.number).conversion
      return { fact: s.id, again: true, text: `${c.value} ${c.unit}` }
    }
    const measures = [{ as: 'bar', name: { card: 'common' }, ref: sp.length.number, value: () => again(sp.length) }]
    for (const b of sp.bars ?? []) measures.push({ as: 'bar', name: this.L(b.label), ref: b.num.number, value: () => this.S(b.num) })
    if ('number' in sp.wingspan)
      measures.push({ as: 'span', name: this.L('Its wings, spread'), ref: sp.wingspan.number, value: () => again(sp.wingspan) })
    measures.push({ as: 'other', name: this.L(COMPARE_WITH.label), ref: COMPARE_WITH.number, value: () => this.S({ id: 'pigeon', number: COMPARE_WITH.number }) })
    const end = AXIS_ENDS.find(a => a >= Math.max(...measures.map(m => cm(m.ref)))) ?? fail(`${this.name}: no ruler is long enough`)
    out.ruler = {
      rows: measures.map(m => ({ as: m.as, name: m.name, bar: this.bar(m.ref, cm(m.ref), end), value: m.value() })),
      axis: this.axis('built', end, 'cm'),
      note: this.L('Each bar is a length from a book, set on one ruler.'),
    }
    // whose look the blocks give, where the book gives it of one form
    if (sp.look_note) out.lookNote = this.S(sp.look_note)
    out.look = (sp.look ?? []).map(b => this.block(b))
    if (sp.figure) out.picture = this.picture(sp.figure)
    return out
  }

  lives() {
    const sp = this.spec.lives
    const out = { title: this.L('Where it lives'), kicker: this.L('In the book’s words'), kinds: [] }
    // one line per kind, in a fixed order, each place in the book's own words
    for (const kind of KINDS) {
      const places = sp.places.filter(p => p.kind === kind)
      if (!places.length) continue
      const k = { kind, label: this.L(KIND_LABEL[kind]) }
      // the ground of a label that rests on indirect words: a statement of its own
      if (sp.kinds?.[kind]?.why) k.why = this.S(sp.kinds[kind].why)
      k.places = places.map(p => ({ word: this.S(p.word), ...(p.why ? { why: this.S(p.why) } : {}) }))
      out.kinds.push(k)
    }
    for (const p of sp.places) if (!KINDS.includes(p.kind)) fail(`${this.name}: ${p.word.id} is of no kind the legend has`)
    out.meansLabel = this.L('What the words mean')
    out.means = out.kinds.map(k => this.L(KIND_MEANS[k.kind]))
    if (sp.which) out.which = this.S(sp.which)
    out.blocks = (sp.blocks ?? []).map(b => this.block(b))
    return out
  }

  names() {
    const sp = this.spec.names
    const works = this.all.works
    const out = { title: this.L('The name'), blocks: (sp.blocks ?? []).map(b => this.block(b)), listLabel: this.L(sp.list_label) }
    out.rows = (sp.list ?? []).map(row => {
      const r = {}
      if (row.year) {
        r.year = this.S(row.year, { marks: false, info: false })
      } else {
        const w = works[row.year_of]
        r.yearOf = this.T('source', row.year_of, w.year, 'list: the year of the work (works.json)')
        r.who = this.T('source', row.year_of, w.cite, 'list: the short name of the work (works.json)')
      }
      r.names = row.names.map(n => ({
        statement: this.S(n, { marks: false }),
        // a name of two words in the way of a scientific name is set in italics
        ...(/^[A-Z][a-z]+\?? [a-z]+$/.test(n.from ?? n.say ?? '') ? { italic: true } : {}),
      }))
      return r
    })
    return out
  }

  /** The printed pages of a work that the page's statements stand on. */
  pagesOf(work) {
    const pages = []
    for (const f of this.facts) {
      for (const ref of f.refs) {
        const e = this.entry(ref)
        if (this.workOf(e.volume) !== work) continue
        for (const p of e.parts) if (!pages.includes(String(p.page))) pages.push(String(p.page))
      }
    }
    const nums = [...new Set(pages.filter(p => /^\d+$/.test(p)).map(Number))].sort((a, b) => a - b)
    const other = pages.filter(p => !/^\d+$/.test(p))
    const runs = []
    for (let k = 0; k < nums.length;) {
      let j = k
      while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++
      runs.push(j === k ? String(nums[k]) : `${nums[k]}–${nums[j]}`)
      k = j + 1
    }
    return (nums.length > 1 ? 'Pages ' : 'Page ') + runs.join(', ') + other.map(o => '; ' + o).join('')
  }

  sources() {
    const { works, books, pictures, icons } = this.all
    const out = { title: this.L('Sources'), books: [], pictures: [] }
    const used = []
    const volumeOf = {}
    for (const f of this.facts) {
      for (const ref of f.refs) {
        const v = this.entry(ref).volume
        const w = this.workOf(v)
        volumeOf[w] ??= v
        if (!used.includes(w)) used.push(w)
      }
    }
    for (const w of [...this.spec.works.filter(x => used.includes(x)), ...used.filter(x => !this.spec.works.includes(x))]) {
      const work = works[w]
      // a book whose scanned copy bears a later year than the work says so, in the same words on every page
      let when = `${work.place}, ${work.year}`
      if (!work.year.includes(String(work.published))) when += ` (the copy scanned is dated ${work.published})`
      const parts = [`${work.author}, `, work.title, `. ${when}. ${this.pagesOf(w)}.`]
      const line = this.T('source', w, parts.join(''), 'list: the work (works.json) and the pages of the entries this page stands on', { parts })
      const book = { line, scan: `https://archive.org/details/${books[volumeOf[w]].item}`, scanLabel: this.L('The scan') }
      if (!this.spec.works.includes(w)) book.why = this.L(COMPARE_WITH.why)
      out.books.push(book)
    }
    const figs = [this.spec.hero, ...(this.spec.built.figure ? [this.spec.built.figure] : [])]
    for (const f of figs) {
      const made = pictures[f.figure]
      out.pictures.push({
        label: this.L('Picture:'),
        credit: this.T('credit', f.figure, f.credit, this.seen(f.figure, f.credit)),
        ground: this.T('credit', f.figure, `Public domain: ${made.ground.says.split(';')[0]}.`,
          'list: where and when the picture was published (pictures.json, its ground)'),
        scan: made.scan, scanLabel: this.L('The scan'),
      })
    }
    const drawn = [...new Set(this.spec.eats.tiles.map(t => t.icon))]
    const authors = [...new Set(drawn.map(i => icons[i].author))].sort()
    out.icons = {
      line: this.T('source', 'icons', `Food icons by ${authors.join(' and ')}, from game-icons.net, licence CC BY 3.0; shown in the page’s ink.`,
        'list: the makers of the icons this page shows (icons.json)'),
      collection: 'https://game-icons.net', collectionLabel: this.L('The collection'),
      licence: 'https://creativecommons.org/licenses/by/3.0/', licenceLabel: this.L('The licence'),
    }
    out.notes = [
      this.L('Also read, for a weight and a wingspan: Wikidata (CC0). No statement under “The bird” rests on it. What was found there is told behind the “i” where no book gives a figure.'),
      this.L('Bars and rulers are drawn by code from the books’ numbers. No picture under “The bird” was made by a machine that draws.'),
    ]
    return out
  }

  /**
   * Each (i) and its box are named by the words they belong to, so that a list of the page's buttons tells
   * them apart: the first seven words, and more where two statements begin alike.
   */
  nameTheBoxes() {
    const withBox = this.facts.filter(f => f.out)
    const wordsIn = f => f.shown.split(/\s+/)
    const take = new Map(withBox.map(f => [f, Math.min(7, wordsIn(f).length)]))
    const excerpt = f => wordsIn(f).slice(0, take.get(f)).join(' ') + (take.get(f) < wordsIn(f).length ? '…' : '')
    for (;;) {
      const seen = new Map()
      for (const f of withBox) seen.set(excerpt(f), [...(seen.get(excerpt(f)) ?? []), f])
      const alike = [...seen.values()].filter(fs_ => fs_.length > 1).flat().filter(f => take.get(f) < wordsIn(f).length)
      if (!alike.length) break
      for (const f of alike) take.set(f, take.get(f) + 1)
    }
    const counts = new Map()
    for (const f of withBox) {
      const n = (counts.get(excerpt(f)) ?? 0) + 1
      counts.set(excerpt(f), n)
      // two statements with the same words throughout: the second says it is the second
      f.out.info.of = n > 1 ? `${excerpt(f)} (${n})` : excerpt(f)
    }
  }

  page() {
    const side = { schema: 'bird-side-page/1', bird: this.name, top: this.top() }
    const parts = { fun: 'Fun facts', eats: 'What it eats', built: 'How it’s built', lives: 'Where it lives', names: 'The name', sources: 'Sources' }
    for (const [key, title] of Object.entries(parts)) {
      this.section = title
      side[key] = this[key]()
    }
    this.nameTheBoxes()
    side.box = {
      close: this.L('Close'), from: this.L('Where this is from'), words: this.L('The book’s words'), heading: this.L('The book’s heading'),
      scan: this.L('See the page in the scan'), looked: this.L('Read for it, and not found'), measured: this.L('What was measured:'),
    }
    side.passages = this.passages
    side.icons = Object.fromEntries([...new Set(this.spec.eats.tiles.map(t => t.icon))].map(i => [i, this.all.icons[i].glyph]))
    return side
  }

  factRows() {
    const { books, files, readings } = this.all
    const rows = []
    for (const f of this.facts) {
      const base = { bird: this.name, file: `${APP}/${fileOf(this.name)}.json`, section: f.section, fact: f.id, kind: f.kind, shown: f.shown }
      if (f.kind === 'none') {
        const r = readings.notFound.find(x => x.bird === this.name && x.fact === f.id && x.note === f.looked)
        rows.push({ ...base, note: `nothing was found; read for it: ${f.looked} A second reader held this note against the pages it names: ${r ? r.verdict : 'NOT READ as it stands'}` })
        continue
      }
      f.refs.forEach((ref, n) => {
        const e = this.entry(ref)
        const vol = books[e.volume]
        const pics = [...new Set(e.parts.map(p => vol.scans?.[String(p.leaf)]).filter(Boolean))].sort()
        const checks = e.checks ?? {}
        let note = ''
        if (f.kind === 'say') {
          const r = readings.sentences.find(x => x.bird === this.name && x.fact === f.id && x.sentence === f.shown)
          note = 'a short plain sentence; a second reader held it against its passages: ' + (r ? r.verdict : 'NOT READ as it stands')
        } else if (f.kind === 'quote' || f.kind === 'word') {
          note = 'the shown words stand in the passage exactly' + (n === 0 ? '' : ' (this passage is a second ground for the same words)')
        } else if (f.kind === 'number') {
          const c = e.conversion
          note = c ? `the book’s figure ${e.value} ${e.unit}; ${c.how}; shown as ${f.shown}` : `the book’s figure ${e.value} ${e.unit}, shown as ${f.shown}`
        }
        rows.push({
          ...base, passage_no: `${n + 1} of ${f.refs.length}`, entry: ref, passage: wordsOf(e), differences: differencesOf(e),
          book: this.citeLong(e.volume).replace(/\.$/, ''), printed_page: String(e.page ?? ''), leaf: e.parts.map(p => p.leaf).join(','),
          text_layer_file: vol.text_file, text_layer_sha256: files[vol.text_file].sha256,
          page_picture: pics.join(' '), page_picture_sha256: pics.map(p => files[p].sha256).join(' '), scan: e.scan ?? '',
          whose: [e.by && 'words of ' + e.by, e.of].filter(Boolean).join('; '),
          proved: checks.words_script ?? '', read_on_the_picture: checks.words_scan ?? '', second_reading: checks.words_second_reading ?? '', note,
        })
      })
    }
    return rows
  }
}

const tsv = (columns, rows) => [columns, ...rows.map(r => columns.map(c => String(r[c] ?? '').replace(/[\t\n]/g, ' ')))]
  .map(cells => cells.join('\t') + '\n').join('')

/** Every file the generator writes: {path from the top of the repository: text}. */
export function make(all = inputs()) {
  const out = {}
  const facts = []
  const texts = []
  const index = {}
  for (const spec of all.specs) {
    const bird = new Bird(spec, all)
    out[`${APP}/${fileOf(bird.name)}.json`] = JSON.stringify(bird.page()) + '\n'
    index[bird.name] = fileOf(bird.name)
    facts.push(...bird.factRows())
    const seen = new Set()
    for (const t of bird.texts) {
      const key = [t.mark, t.key, t.text].join('\t')
      if (!seen.has(key)) texts.push({ bird: bird.name, ...t })
      seen.add(key)
    }
  }
  out[`${APP}/index.json`] = JSON.stringify({
    about: 'The birds whose page has a part about the bird itself, by scientific name, and the name of each one’s file in this folder. Written by scripts/bird-side/make.mjs.',
    birds: index,
  }, null, 1) + '\n'
  out[`${RECORD}/FACTS.tsv`] = tsv(FACT_COLUMNS, facts)
  out[`${RECORD}/PAGE-TEXTS.tsv`] = tsv(TEXT_COLUMNS, texts)
  return out
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  const files = make()
  let stale = 0
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(ROOT, file)
    const now = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null
    if (now === text) continue
    stale++
    if (check) {
      console.error(`${file} is not what the generator makes of the specs and the data`)
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, text)
      console.log(`wrote ${file}`)
    }
  }
  const listed = new Set(Object.keys(files).map(f => path.basename(f)))
  const dir = path.join(ROOT, APP)
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (listed.has(f)) continue
    stale++
    if (check) console.error(`${APP}/${f} is a file of no bird that has a spec`)
    else { fs.rmSync(path.join(dir, f)); console.log(`removed ${APP}/${f}`) }
  }
  if (!stale) console.log(`${Object.keys(files).length} files, all as the generator makes them`)
  process.exit(check && stale ? 1 : 0)
}
