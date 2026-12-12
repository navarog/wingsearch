import {
  ApplicationRef, Component, ComponentRef, ElementRef, EmbeddedViewRef, EnvironmentInjector, HostBinding, HostListener, Input, OnChanges,
  OnDestroy, TemplateRef, ViewContainerRef, createComponent, effect, inject, untracked,
} from '@angular/core'
import { Subscription } from 'rxjs'
import { englishText } from '../store/english-card'
import { DEFAULT_LANGUAGE, directionOf } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { CORRECT_TEMPLATE, correctPageUrl } from '../bird-page-forms/bird-page-forms'
import { BirdSightings } from '../bird-sightings/bird-sightings.service'
import { FRAME_WORDS, MapFrame, View } from '../bird-sightings/map-frame'
import { PART_SOURCE, sectionAt, sectionOf } from '../count-families'
import { siteOf } from '../count-part'
import { CountService } from '../count.service'
import { BASE_FROM, BASE_TO, readBase, readPart } from './bird-side-markup'
import { BirdSide, BirdSideService } from './bird-side.service'
import { BirdTextsRead, PartText, TEXT_MARKS, TranslatedText, fitsText, textsIn } from './bird-texts'
import { BirdTextsNoteComponent } from './bird-texts-note.component'
import { BirdTexts } from './bird-texts.service'
import { PART_NAME } from './bird-texts-words'
import { PART_WORDS, PROPOSE_FORM, PROPOSE_LINK } from './part-words'

/** A text of the part that can be shown in the site's language, and what it shows now. */
interface ShownText extends PartText {
  /** The English text's own nodes, kept while a translation stands in their place. */
  was: Node[] | null
  shown: TranslatedText | null
}

/** How near the screen a picture's place, or a map's, has to come before its file is asked for. */
const NEAR = '300px'

/** What a picture's name is made of: it becomes part of an address. */
const A_FIGURE = /^[a-z0-9-]+$/

/**
 * The part about the bird itself at the end of a card's page: what Wikipedia, Wikidata and old books
 * say of the bird, in ten sections, each statement with the place it rests on behind a small "i".
 *
 * The component writes no word and decides nothing about a bird. A part is a page that was made, read
 * and passed where its sources are; `side` is its markup (see `BirdSideService`), and what is drawn
 * here is that markup, read and held to the lists of `bird-side-markup.ts`. What the component adds
 * is the site's frame around it:
 *
 *   - a picture's file and the map's lands are asked for when their place comes near the screen;
 *   - the site's own words in it (the ones its file names under `labels`) go through the translation;
 *   - a part that is not written, which the page shows as its heading and one fixed line, gets the
 *     way to propose it: a link after the line, to the form that adds to a bird's page (`proposals`);
 *   - in a language that has translations of the bird's texts (`BirdTexts`), each text of the part
 *     that has one shows it, in the place of its English text, and says the language; the part itself
 *     goes on saying that it is English, and every other text is the part's own. While a machine's
 *     translation is among them, a small mark at the part's head says so (`BirdTextsNoteComponent`),
 *     and its box can put the English texts back in place;
 *   - a link to another place of the part scrolls the page there, under the page's bar, and changes
 *     nothing in the address; a link that leaves the site opens a tab of its own;
 *   - Escape closes an open box and not the page with it;
 *   - the count without cookies is told which kind of control of the part a visitor pressed (`pressed`,
 *     `turned`). The part's markup is a file's, so no element of it can say so itself.
 *   - what the page hands it as `after` stands after the part, inside this element, for as long as
 *     the part is drawn. It is the site's and no part of the part's markup.
 *
 * A bird can also have a map of recorded sightings (`seen`, see `BirdSightingsService`), a piece that
 * is read and held to the same lists. Where the page has both, the two maps share one frame in the
 * Range section (`MapFrame`): the sightings are shown first, and the part's own map with its legend
 * and its lines, moved into the frame whole and unchanged, is the other view. The lands of the world
 * are in the page once, in the map of the view that is on. A bird that has the sightings and no part
 * gets the frame alone, under a heading of its own.
 */
@Component({
  standalone: false,
  selector: 'app-bird-side',
  template: '',
  styleUrls: ['./bird-side.component.scss', '../bird-sightings/map-frame.scss'],
})
export class BirdSideComponent implements OnChanges, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private translate = inject(TranslatePipe)
  private sides = inject(BirdSideService)
  private birdTexts = inject(BirdTexts)
  private environment = inject(EnvironmentInjector)
  private app = inject(ApplicationRef)
  private count = inject(CountService)
  private beside = inject(ViewContainerRef)

  @Input() side: BirdSide | null
  /** The bird's map of recorded sightings, where it has one. */
  @Input() seen: BirdSightings | null = null
  /** The id of the card whose page the part ends: the card's address is `card/<id>`, from the site's base. */
  @Input() card: number | null = null
  /** What the page has to say after the part: drawn after it when the part is drawn, and taken away with it. */
  @Input() after: TemplateRef<unknown> | null = null

  // The part's own texts are English in every language of the site. A text that is shown in a
  // translation says its language itself.
  @HostBinding('attr.lang') readonly lang = 'en'

  private drawn: BirdSide | null = null
  private drawnSeen: BirdSightings | null = null
  private sheets: string[] = []
  // The site's own words of the part, as the page has them, and its own names of controls and regions.
  private labels: [Element, string][] = []
  private names: [Element, string][] = []
  // The words among them that say the site's language, because the part around them says English.
  private spoken = new Set<Element>()
  // The texts of the part that can be shown in the site's language, in the part's order.
  private texts: ShownText[] = []
  // The translations they were last drawn from, and whether the visitor asked for the English texts.
  private textsFrom: BirdTextsRead | null = null
  private english = false
  // The translations that the part's reader of markup refused: they are not tried again.
  private unread = new WeakSet<TranslatedText>()
  private note: ComponentRef<BirdTextsNoteComponent> | null = null
  // What the note was last told, so that it is told again only when that has changed.
  private noteSays = ''
  // The links to the form on which a part that is not written is proposed, each with the heading of its part.
  private proposed: [Element, Element | null][] = []
  // The links to another place of the part, each with the place.
  private jumps = new Map<Element, string>()
  private watcher: IntersectionObserver | null = null
  private pictures: HTMLImageElement[] = []
  // The map that holds the lands, or is to hold them: the map of the view that is on.
  private map: Element | null = null
  private maps: Partial<Record<View, Element>> = {}
  private frame: MapFrame | null = null
  private base: Subscription | null = null
  private followed: EmbeddedViewRef<unknown> | null = null

  constructor() {
    // The words follow the language: its file can arrive after the part is drawn, and it can be changed.
    // (The translation is asked once whatever the part holds, so that the effect hears of a change.)
    // So do the bird's texts in the language: they are read here whatever is drawn, for the same reason.
    effect(() => {
      this.translate.transform('')
      this.birdTexts.now()
      this.relabel()
      this.retext()
    })
    // Before anything else hears the key: see `onKey`.
    document.addEventListener('keydown', this.onKey, true)
  }

  // The page is used again for the next bird.
  ngOnChanges(): void {
    if (this.side !== this.drawn || this.seen !== this.drawnSeen)
      this.draw()
  }

  ngOnDestroy(): void {
    this.clear()
    document.removeEventListener('keydown', this.onKey, true)
  }

  private clear() {
    this.followed?.destroy()
    this.followed = null
    this.watcher?.disconnect()
    this.watcher = null
    this.base?.unsubscribe()
    this.base = null
    this.pictures = []
    this.map = null
    this.maps = {}
    this.frame = null
    this.labels = []
    this.names = []
    this.spoken.clear()
    this.proposed = []
    this.texts = []
    this.textsFrom = null
    this.english = false
    this.noted(null)
    this.jumps.clear()
    this.host.classList.remove(...this.sheets)
    this.sheets = []
    this.host.replaceChildren()
  }

  private draw() {
    this.clear()
    const side = this.drawn = this.side
    const seen = this.drawnSeen = this.seen
    if (!side && !seen)
      return
    let nodes: DocumentFragment | null = null
    if (side) {
      const read = readPart(side.part + side.boxes)
      if (!read.nodes) {
        console.error(`The part about the bird was not drawn (${side.slug}): ${read.refused}.`)
        return
      }
      nodes = read.nodes
      this.sheets = side.sheets.filter(name => /^sheet-[a-z0-9-]+$/.test(name))
      this.host.classList.add(...this.sheets)
      this.own(nodes, side.labels)
      this.texts = this.translatable(nodes, side.labels)
      this.links(nodes)
      this.proposals(nodes)
      this.pictures = Array.from(nodes.querySelectorAll<HTMLImageElement>('img[data-figure]'))
        .filter(picture => A_FIGURE.test(picture.dataset.figure))
      this.maps.range = Array.from(nodes.querySelectorAll('svg g')).find(group => this.placeOfBase(group))
    }
    const piece = seen ? this.pieceOf(seen, nodes) : null
    if (piece) {
      this.own(piece, seen.labels)
      this.maps.seen = Array.from(piece.querySelectorAll('svg g')).find(group => this.placeOfBase(group))
      nodes = this.framed(piece, nodes)
    }
    if (!nodes)
      return
    this.map = this.maps[this.frame?.on ?? 'range'] ?? null

    this.host.replaceChildren(nodes)
    if (side)
      this.follow()
    this.relabel()
    this.retext()
    this.watch()
  }

  /**
   * What the page says after the part, put after it in the same step as the part itself, so that no
   * frame has one without the other. A view is made beside this element, as every view of a container
   * is, and its nodes are moved into the element at once. A map that stands alone is followed by nothing.
   */
  private follow() {
    if (!this.after)
      return
    this.followed = this.beside.createEmbeddedView(this.after)
    this.host.append(...this.followed.rootNodes)
  }

  /**
   * The site's own words in what is about to be drawn, which its file names. A title or a name of the
   * bird's page carries the same mark and is left as it is: the page's own texts are English in every
   * language.
   */
  private own(nodes: ParentNode, labels: string[] | undefined) {
    const own = new Set(labels ?? [])
    this.labels.push(...Array.from(nodes.querySelectorAll('[data-label]'))
      .map((element): [Element, string] => [element, element.textContent])
      .filter(([, text]) => own.has(text)))
    this.names.push(...Array.from(nodes.querySelectorAll('[aria-label]'))
      .map((element): [Element, string] => [element, element.getAttribute('aria-label')])
      .filter(([, name]) => own.has(name)))
  }

  private links(nodes: ParentNode) {
    // The card's own address, with what the address bar holds of the view. It is not always the address
    // bar's: a guessed bird's card is open over the daily puzzle at the puzzle's address, and a place
    // of the part opened in a tab of its own from there has to be the bird's page and not the puzzle.
    const here = this.card === null ? location.pathname + location.search : `card/${this.card}${location.search}`
    for (const link of Array.from(nodes.querySelectorAll('a[href]'))) {
      const address = link.getAttribute('href')
      if (address.startsWith('#')) {
        // A place of the part. The site's addresses all start from one base, which is not this page's:
        // the link is given the card's address, for a reader who copies it or opens it in a tab.
        this.jumps.set(link, address.slice(1))
        link.setAttribute('href', here + address)
      } else {
        // A scan, an article, a licence: another site, in a tab of its own, as a ruling's source.
        link.setAttribute('target', '_blank')
        link.setAttribute('rel', 'noopener noreferrer')
      }
    }
  }

  // ---- a part that is not written ----

  /**
   * Where nothing was found for a part, the page shows the part's heading and one fixed line in the
   * part's place (the section is marked `data-unwritten`, and `data-propose` names the form's file).
   * The line is the build's and says no more than that. The frame adds the way on: a link after the
   * line, to the form on which anyone can propose the part, with this card's English name and its
   * number filled in, as the line after the part leads to it. No address stands in a page's file.
   *
   * The link is the site's: it leaves the site in a tab of its own, its words go through the
   * translation, and a screen reader is told the part with them. A section that names another form
   * than the one this site has, and a part that is drawn for no card, get no link: the line is true alone.
   *
   * It stands inside the part and is no control of the part. It leads to a form, as the line after
   * the part does, which is no source: `pressed` knows the link by its class, and tells the count
   * of a press on it what a press on that line's link tells, the forms' name and which form.
   */
  private proposals(nodes: ParentNode) {
    const name = this.card === null ? '' : englishText(this.card, 'Common name')
    if (!name)
      return
    for (const section of Array.from(nodes.querySelectorAll<HTMLElement>('section[data-unwritten]'))) {
      const line = Array.from(section.children).find(child => child.matches('p.sx-unwritten-line'))
      if (!line || section.dataset.propose !== CORRECT_TEMPLATE)
        continue
      const link = document.createElement('a')
      link.className = PROPOSE_LINK
      link.setAttribute('href', correctPageUrl(name, this.card))
      link.setAttribute('target', '_blank')
      link.setAttribute('rel', 'noopener noreferrer')
      link.textContent = PART_WORDS.propose
      const row = document.createElement('p')
      row.className = 'part-proposal'
      row.appendChild(link)
      line.after(row)
      this.labels.push([link, PART_WORDS.propose])
      this.proposed.push([link, Array.from(section.children).find(child => child.localName === 'h2') ?? null])
    }
  }

  // ---- the map of recorded sightings, and the frame the two maps share ----

  /**
   * The piece of recorded sightings, read and held to the lists like a part: one element, with no link
   * in it and no id that the part has. A piece that is anything else is not drawn, and the page is the
   * page without it.
   */
  private pieceOf(seen: BirdSightings, part: DocumentFragment | null): Element | null {
    const read = readPart(seen.piece)
    const piece = read.nodes?.childElementCount === 1 ? read.nodes.firstElementChild : null
    const ids = (within: ParentNode) => Array.from(within.querySelectorAll('[id]')).map(element => element.id)
    const refused = read.refused
      ?? (!piece?.matches('div.seen') ? 'it is not one piece of a page'
        : piece.querySelector('a, button, img') ? 'it holds a link, a button or a picture'
          : part && [piece.id, ...ids(piece)].some(id => id && ids(part).includes(id)) ? 'an id of it is an id of the part about the bird'
            : null)
    if (refused) {
      console.error(`The map of recorded sightings was not drawn (${seen.slug}): ${refused}.`)
      return null
    }
    return piece
  }

  /**
   * Puts the piece into its frame and the frame into the page. With the part: in the Range section, in
   * the place of the range map, which becomes the frame's other view. Without it, or in a part that has
   * no range map: alone, under a heading of its own.
   */
  private framed(piece: Element, part: DocumentFragment | null): DocumentFragment {
    const range = part?.querySelector('section.sx-range > div.sx-map') ?? null
    this.frame = new MapFrame(piece, range, to => this.turned(to), view => this.told(view))
    this.labels.push(...this.frame.labels)
    this.names.push(...this.frame.names)
    if (range)
      return part
    const section = document.createElement('section')
    section.className = 'part sx-part sx-seen'
    const heading = document.createElement('h2')
    heading.textContent = FRAME_WORDS.sightings
    this.labels.push([heading, FRAME_WORDS.sightings])
    section.append(heading, this.frame.element)
    const main = part?.querySelector('main.bird')
    if (main) {
      main.appendChild(section)
      return part
    }
    const alone = document.createElement('main')
    alone.classList.add('bird', 'sx')
    section.classList.add('first')
    alone.appendChild(section)
    // A part without its `main` (no part of the site is) keeps everything it has, and the map follows it.
    const nodes = part ?? document.createDocumentFragment()
    nodes.appendChild(alone)
    return nodes
  }

  /**
   * Another view has been put on. The lands of the world are in the page once: they go with the view,
   * from the map that had them into the map that is shown, and lands that arrive later go there too.
   */
  private turned(to: View) {
    // Only a visitor turns the frame: by a chip, an arrow or a finger that goes sideways.
    this.count.used('bird-map-switched', to)
    const [from, next] = [this.map, this.maps[to] ?? null]
    this.map = next
    const [out, into] = [from && this.marksOf(from), next && this.marksOf(next)]
    if (!out || !into || from === next)
      return
    for (let node = out.from.nextSibling; node && node !== out.to;) {
      const following = node.nextSibling
      next.insertBefore(node, into.to)
      node = following
    }
  }

  /** What a screen reader is told once a view is on: the sentence, with the view's name as its chip has it. */
  private told(view: View): string {
    const word = view === 'seen' ? FRAME_WORDS.sightings : FRAME_WORDS.range
    const sentence = this.translate.transform(FRAME_WORDS.shown)
    const told = this.frame?.told
    if (told) {
      const language = this.translate.language()
      const spoken = language !== DEFAULT_LANGUAGE && !this.translate.inEnglish(FRAME_WORDS.shown) && !this.translate.inEnglish(word)
      if (spoken)
        told.setAttribute('lang', language)
      else
        told.removeAttribute('lang')
    }
    // A translation that has lost the place of the view's name is not used.
    return (sentence.includes('{view}') ? sentence : FRAME_WORDS.shown).replace('{view}', this.translate.transform(word))
  }

  private relabel() {
    // The part says of itself that it is English. A word of the site's that the language has is the
    // one text in it that is not, so it says the site's language, for as long as it is shown in it.
    // (A name of a control or a region cannot: its element holds texts of the part.)
    const language = this.translate.language()
    for (const [element, text] of this.labels) {
      element.textContent = this.translate.transform(text)
      if (language !== DEFAULT_LANGUAGE && !this.translate.inEnglish(text)) {
        element.setAttribute('lang', language)
        this.spoken.add(element)
      } else if (this.spoken.delete(element)) {
        element.removeAttribute('lang')
      }
    }
    for (const [element, name] of this.names)
      element.setAttribute('aria-label', this.translate.transform(name))
    // A link to propose a part says which part, in the heading's own words as they are shown now.
    for (const [link, heading] of this.proposed) {
      const part = heading?.textContent.trim()
      link.setAttribute('aria-label',
        `${this.translate.transform(PART_WORDS.propose)}${part ? `: ${part}` : ''} (${this.translate.transform(PART_WORDS.opens)})`)
    }
  }

  // ---- the bird's texts in the site's language ----

  /**
   * The texts of the part that can have a translation: every marked text but the site's own words,
   * which are translated as such, the source's own words, which are shown as they were written, and
   * a text without a letter, which is a figure.
   */
  private translatable(nodes: ParentNode, labels: string[] | undefined): ShownText[] {
    const own = new Set(labels ?? [])
    return textsIn(nodes)
      .filter(text => TEXT_MARKS.includes(text.mark) && /\p{L}/u.test(text.element.textContent)
        && !(text.mark === 'label' && own.has(text.element.textContent)))
      .map(text => ({ ...text, was: null, shown: null }))
  }

  /**
   * Each text of the part that has a translation in the site's language shows it, and says the
   * language; every other text is the English text it was. Asked again whenever the language, its
   * file of the bird or the visitor's wish for the English texts has changed: a text that shows what
   * it is to show is left alone.
   */
  private retext() {
    const side = this.drawn
    const from = side ? this.birdTexts.of(side.slug) : null
    if (from !== this.textsFrom) {
      // Other texts than before, or none: what the visitor asked of the ones before is over.
      this.textsFrom = from
      this.english = false
    }
    let machine = false
    let rest = (from?.rest ?? 0) > 0
    for (const text of this.texts) {
      const found = from?.texts.get(text.mark)?.get(text.english) ?? null
      // The file is data: a translation is held to its English text here as it was when it was built.
      const fit = found && !this.unread.has(found) && fitsText(text.english, found.t) ? found : null
      const shows = this.put(text, this.english ? null : fit, from?.language)
      rest ||= !!found && (!fit || !shows)
      machine ||= !!fit?.m && shows
    }
    // The note is none of what the texts are drawn from: what it reads is its own.
    untracked(() => this.noted(machine ? { language: from.language, rest } : null))
  }

  /**
   * Shows a text in its translation, or as the English text it was. False where the translation
   * cannot be shown: the text is then the English one.
   */
  private put(text: ShownText, translation: TranslatedText | null, language: string | undefined): boolean {
    if (text.shown === translation)
      return true
    const element = text.element
    if (translation) {
      // A translation with tags goes the way the part itself came: read, and held to the part's lists.
      // One that is refused there is not shown, now or later, and the text stays the English one.
      const read = /[<&]/.test(translation.t) ? readPart(translation.t).nodes : document.createTextNode(translation.t)
      if (!read) {
        this.unread.add(translation)
        return this.put(text, null, language) && false
      }
      text.was ??= Array.from(element.childNodes)
      element.replaceChildren(read)
      element.setAttribute('lang', language)
      element.setAttribute('dir', directionOf(language))
    } else {
      element.replaceChildren(...text.was)
      element.removeAttribute('lang')
      element.removeAttribute('dir')
    }
    text.shown = translation
    return true
  }

  /**
   * The mark at the part's head, there while the part has a machine's translation to show, and also
   * while the visitor has the English texts put back in its place. It is the site's own element, made
   * here and put before the part's first line: a part without such a text has no such element.
   */
  private noted(says: { language: string, rest: boolean } | null) {
    if (!says) {
      this.note?.location.nativeElement.remove()
      this.note?.destroy()
      this.note = null
      this.noteSays = ''
      return
    }
    const told = JSON.stringify([says, this.english, this.card])
    if (this.note && told === this.noteSays)
      return
    this.noteSays = told
    const fresh = !this.note
    if (fresh) {
      this.note = createComponent(BirdTextsNoteComponent, { environmentInjector: this.environment })
      this.note.instance.englishChange.subscribe((english: boolean) => {
        this.english = english
        this.retext()
      })
      this.app.attachView(this.note.hostView)
    }
    this.note.setInput('language', says.language)
    this.note.setInput('rest', says.rest)
    this.note.setInput('english', this.english)
    // The form is told the language, the card by its English name and its number, and the part's name.
    this.note.setInput('form', {
      language: says.language,
      title: this.card === null ? this.drawn.bird : englishText(this.card, 'Common name'),
      card: this.card ?? '',
      field: PART_NAME,
    })
    if (fresh) {
      const head = this.host.querySelector('main.bird') ?? this.host
      head.insertBefore(this.note.location.nativeElement, head.firstChild)
    }
    this.note.changeDetectorRef.detectChanges()
    // What the box holds may be taller or lower than it was.
    this.note.instance.again()
  }

  // ---- what is asked for when it comes near ----

  /**
   * A picture's file and the lands of the map are asked for when their place is near the screen and not
   * before: the part stands after everything the card says, and a visitor who does not scroll that far
   * downloads neither. (The browser's own `loading="lazy"` asks for a picture some screens ahead.) Each
   * place has its size from the start, so nothing moves when its file arrives.
   */
  private watch() {
    // Both maps of a frame: the one that is not shown is nowhere, and is near when it is turned to.
    const places: Element[] = [...this.pictures, ...Object.values(this.maps).filter(map => map).map(map => map.closest('svg'))]
    if (!places.length)
      return
    if (typeof IntersectionObserver === 'undefined') {
      this.fetchAll()
      return
    }
    // The page scrolls, not the window: near is measured from the page's own edge.
    this.watcher = new IntersectionObserver(entries => {
      for (const entry of entries.filter(e => e.isIntersecting)) {
        this.watcher?.unobserve(entry.target)
        this.fetch(entry.target)
      }
    }, { root: this.host.closest('.card-page'), rootMargin: `${NEAR} 0px` })
    places.forEach(place => this.watcher.observe(place))
  }

  private fetch(place: Element) {
    if (place instanceof HTMLImageElement) {
      if (!place.hasAttribute('src'))
        place.src = `assets/bird-side/${place.dataset.figure}.webp`
      return
    }
    if (!this.map || this.base)
      return
    this.base = this.sides.mapBase().subscribe(file => {
      // Into the map of the view that is on now, which can be another than when the lands were asked for.
      const map = this.map
      const place_ = map && this.placeOfBase(map)
      if (file === null || !place_)
        return
      const { nodes, refused } = readBase(file)
      if (nodes)
        map.insertBefore(nodes, place_.to)
      else
        console.error(`The map of the part about the bird was left without its lands: ${refused}.`)
    })
  }

  /** The two marks in a map between which the lands go. */
  private marksOf(group: Element): { from: Node, to: Node } | null {
    const marks = Array.from(group.childNodes).filter(node => node.nodeType === Node.COMMENT_NODE)
    const from = marks.find(node => (node as Comment).data === BASE_FROM)
    const to = marks.find(node => (node as Comment).data === BASE_TO)
    return from && to ? { from, to } : null
  }

  /** The place of the lands in a map, while nothing stands between its two marks. */
  private placeOfBase(group: Element): { to: Node } | null {
    const marks = this.marksOf(group)
    return marks && marks.from.nextSibling === marks.to ? { to: marks.to } : null
  }

  private fetchAll() {
    this.watcher?.disconnect()
    this.pictures.forEach(picture => this.fetch(picture))
    if (this.map)
      this.fetch(this.map.closest('svg'))
  }

  // On paper nothing is scrolled to: everything is asked for when the page is about to be printed.
  @HostListener('window:beforeprint')
  onPrint(): void {
    this.fetchAll()
  }

  // ---- a link to another place of the part ----

  // The page scrolls inside the card's dialog, under a bar that stays, and its address is the card's:
  // followed as a link, a place of the part would be a new entry of the history for every press, and the
  // browser would put the heading under the bar. So the page is scrolled here, and the place takes the
  // keyboard, as the place of a followed link does: Tab goes on from there.
  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    this.pressed(event.target as Element)
    const link = (event.target as Element).closest?.('a')
    const id = link && this.jumps.get(link)
    if (!id || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return
    event.preventDefault()
    const place = Array.from(this.host.querySelectorAll<HTMLElement>('[id]')).find(element => element.id === id)
    if (!place)
      return
    const page = this.host.closest<HTMLElement>('.card-page')
    if (page) {
      const bar = page.querySelector<HTMLElement>('.page-bar')?.offsetHeight ?? 0
      page.scrollTo({ top: page.scrollTop + place.getBoundingClientRect().top - page.getBoundingClientRect().top - bar - 8 })
    } else {
      place.scrollIntoView()
    }
    if (!place.hasAttribute('tabindex')) {
      place.setAttribute('tabindex', '-1')
      place.addEventListener('blur', () => place.removeAttribute('tabindex'), { once: true })
    }
    place.focus({ preventScroll: true })
  }

  /**
   * What the count without cookies is told of a press in the part: which kind of control it was,
   * and nothing of the control itself. A link to another place of the part, a small "i" (and
   * "About this map", which opens a box as an "i" does), and a link that leaves the site: one of
   * the row to the bird's pages elsewhere, or a source, a scan or a licence. A box's "Close" and
   * the texts are nothing, and so is the line the page puts after the part (`after`): its link
   * leads to a form, which is no source, and says its own name by its own element. So is the mark
   * of a part that shows a machine's texts, with its box: it stands inside the part and is the
   * site's, and the mark and the buttons of its box each say their own name by their own element.
   * The frame's own link under the line of a part that is not written has no element of a template
   * to say a name by: it leads to the same form as the line after the part, and says the same here.
   */
  private pressed(on: Element) {
    // What the page puts after the part is the site's and no control of the part: a press in it tells nothing.
    if (this.followed?.rootNodes.some((node: Node) => node.contains(on)))
      return
    // Neither does a press on the mark at the part's head or in its box.
    if (this.note?.location.nativeElement.contains(on))
      return
    const link = on.closest?.(`a[href]:not(.${PROPOSE_LINK})`)
    // The row at the part's end: the bird's pages on other sites.
    const species = !!link?.closest('nav.sx-links')
    if (link && this.jumps.has(link))
      this.count.used('bird-part-jump', sectionAt(this.host, this.jumps.get(link)))
    else if (link && species)
      this.count.used('link-species', siteOf(link, this.labels))
    else if (link)
      this.count.used('link-source', PART_SOURCE)
    else if (on.closest?.('button[popovertarget]:not([popovertargetaction="hide"])'))
      this.count.used('bird-part-box', sectionOf(on))
    else if (on.closest?.(`a.${PROPOSE_LINK}`))
      this.count.used('bird-page-form', PROPOSE_FORM)
  }

  // ---- a box behind a small "i" ----

  // Escape closes an open box, which the browser sees to. The page of the card is a dialog that listens
  // for the same key and would close with it, so while a box is open the key ends here, before the
  // dialog hears it. It is not cancelled: the browser still closes the box.
  private readonly onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.openBox())
      event.stopPropagation()
  }

  /** Whether a box of the part is open. */
  openBox(): boolean {
    try {
      return !!this.host.querySelector(':popover-open')
    } catch {
      return false                // a browser that does not know the boxes opens none
    }
  }
}
