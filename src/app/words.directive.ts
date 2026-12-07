import { NgTemplateOutlet } from '@angular/common'
import {
  Component, Directive, ElementRef, NgModule, TemplateRef, computed, contentChildren, effect, inject, input,
} from '@angular/core'
import { MatDialogClose } from '@angular/material/dialog'
import { MatTooltip } from '@angular/material/tooltip'
import { DEFAULT_LANGUAGE } from './store/languages'
import { Fill, TranslatePipe } from './translate.pipe'

/**
 * How a template says a text of the interface. Each directive is given the English text, asks the
 * lookup (TranslatePipe) for it in the site's language, and writes it where its name says:
 *
 *     <mat-hint appWords="Use card name or description"></mat-hint>      the element's text
 *     <img src="…" appAlt="Swift Start" appLabel="swift start indicator">   `alt` and `aria-label`
 *     <div appTip="Toggle birds with a specific nest type">              the tooltip
 *     <span appSentence="Created with 🖤 by {name}">…</span>             a sentence with parts in it
 *
 * Where the site's language has no text for it, the English is shown and the element says so with
 * `lang="en" dir="ltr"`: a screen reader then reads it as English, and in a language that runs right
 * to left the sentence keeps its full stop at its end. The English site gets neither attribute.
 *
 * The text is static wherever it can be (`appWords="…"`), which is what lets
 * test/interface-words.test.mjs read the texts out of the templates and hold each to a row of the
 * translators' sheet. Where it depends on the page's state, the binding names every text it can be
 * (`[appTip]="on ? 'Hide official rulings' : 'Show official rulings'"`) or takes it from a table whose
 * texts are marked with `phrase()`.
 *
 * Each writes from an effect, which runs with the change detection of the view it stands in, so the
 * text is there before the first paint and again when the language file arrives.
 */

/** The class of a tooltip that shows English inside another language. */
export const ENGLISH_TIP = 'words-in-english'

/** What of an element is English shown in another language: the element is marked when all of it is. */
const parts = new WeakMap<Element, Map<string, boolean>>()

/**
 * Notes whether `part` of `element` (its text, its `alt`, its label) is English shown in another
 * language, and marks the element `lang="en" dir="ltr"` when every part of it that came from the
 * lookup is. An element whose text is translated and whose label is not gets no mark: the attributes
 * would speak for the text as well.
 */
export function markEnglish(element: Element, part: string, english: boolean) {
  const noted = parts.get(element) ?? new Map<string, boolean>()
  parts.set(element, noted)
  noted.set(part, english)
  if ([...noted.values()].every(Boolean)) {
    write(element, 'lang', 'en')
    write(element, 'dir', 'ltr')
  } else {
    write(element, 'lang', null)
    write(element, 'dir', null)
  }
}

/**
 * Sets an attribute, or takes it off (`null`), where it is not that already. An attribute that is
 * set again to what it was is still a change to whoever watches the element, and so is a text that
 * is written again: a line with `role="status"` is told to a screen reader at every change.
 */
function write(element: Element, attribute: string, value: string | null) {
  if (element.getAttribute(attribute) === value)
    return
  if (value === null)
    element.removeAttribute(attribute)
  else
    element.setAttribute(attribute, value)
}

/**
 * The element's text. The element has no other content: the directive writes all of it, as one run
 * of text. What belongs to the same run and is no word goes in `before` and `after`: the space
 * after an icon, a colon (`appWords="Applies to" after=":"`). Written as a second run beside the
 * element it would be measured by itself, and two runs can come out 1/64 of a pixel wider than one.
 */
@Directive({
  standalone: false,
  selector: '[appWords]',
})
export class WordsDirective {
  readonly text = input.required<string>({ alias: 'appWords' })
  /** The values of the text's `{name}` places. */
  readonly fill = input<Fill>()
  readonly before = input('')
  readonly after = input('')

  constructor() {
    const element: HTMLElement = inject(ElementRef).nativeElement
    const lookup = inject(TranslatePipe)
    effect(() => {
      const words = this.before() + lookup.transform(this.text(), this.fill()) + this.after()
      // Only where the words are other words: a template can hand over the same text and the same
      // values in a new object (the rules question page does, each time the typing rests), and
      // writing them again would put a new text node in place of the one that is there.
      if (element.textContent !== words)
        element.textContent = words
      markEnglish(element, 'text', lookup.inEnglish(this.text()))
    })
  }
}

/**
 * The text a picture stands for (`appAlt`), and the name a screen reader says for a picture or an
 * icon-only control (`appLabel`). For these the element holds no text of its own, so the mark speaks
 * for the names alone. An element that has text or other elements in it binds
 * `[attr.aria-label]="words('…')"` instead and gets no mark: `lang` on it would be the language of
 * everything inside it.
 */
@Directive({
  standalone: false,
  selector: '[appAlt],[appLabel]',
})
export class NameDirective {
  readonly alt = input<string>(undefined, { alias: 'appAlt' })
  readonly label = input<string>(undefined, { alias: 'appLabel' })
  /** The values of the texts' `{name}` places. */
  readonly fill = input<Fill>()

  constructor() {
    const element: HTMLElement = inject(ElementRef).nativeElement
    const lookup = inject(TranslatePipe)
    // Material's button that closes a dialog writes `aria-label` itself, from an input of its own,
    // and takes off one that was put there any other way. On such a button the name goes to that
    // input as well, so that what Material writes is the name.
    const closes = inject(MatDialogClose, { optional: true, self: true })
    effect(() => {
      const [alt, label, fill] = [this.alt(), this.label(), this.fill()]
      if (alt !== undefined)
        write(element, 'alt', lookup.transform(alt, fill))
      if (label !== undefined) {
        write(element, 'aria-label', lookup.transform(label, fill))
        if (closes)
          closes.ariaLabel = lookup.transform(label, fill)
      }
      markEnglish(element, 'name', [alt, label].filter(text => text !== undefined).every(text => lookup.inEnglish(text)))
    })
  }
}

/**
 * The tooltip. It is Material's (`matTooltip`), which this brings with it. Material draws a tooltip
 * in a layer of its own and lets nothing but a class be set on it, so a tooltip that is English in
 * another language carries the class `words-in-english`, which holds it left to right (styles.scss),
 * and cannot say `lang`.
 */
@Directive({
  standalone: false,
  selector: '[appTip]',
  hostDirectives: [MatTooltip],
})
export class TipDirective {
  readonly text = input.required<string>({ alias: 'appTip' })
  readonly fill = input<Fill>()

  constructor() {
    const tooltip = inject(MatTooltip)
    const lookup = inject(TranslatePipe)
    effect(() => {
      tooltip.message = lookup.transform(this.text(), this.fill())
      tooltip.tooltipClass = lookup.inEnglish(this.text()) ? ENGLISH_TIP : ''
    })
  }
}

/**
 * Text that the site has in English only, whatever the language: a ruling, the name of a rulebook, a
 * card's text where the language file has none. The element is marked while the site is shown in
 * another language; `[appEnglish]="false"` takes the mark off, for a text that is translated on some
 * cards and not on others.
 */
@Directive({
  standalone: false,
  selector: '[appEnglish]',
})
export class EnglishDirective {
  readonly english = input(true, { alias: 'appEnglish', transform: (value: boolean | '') => value === '' || !!value })

  constructor() {
    const element: HTMLElement = inject(ElementRef).nativeElement
    const lookup = inject(TranslatePipe)
    effect(() => markEnglish(element, 'content', this.english() && lookup.language() !== DEFAULT_LANGUAGE))
  }
}

/** A part of a sentence that is not plain text: a link, a picture, a word in italics. */
@Directive({
  standalone: false,
  selector: 'ng-template[appPart]',
})
export class SentencePartDirective {
  readonly name = input.required<string>({ alias: 'appPart' })
  readonly template = inject<TemplateRef<{ $implicit: string }>>(TemplateRef)
}

/**
 * A sentence with parts in it, so that a translation can put them where its own grammar wants them:
 *
 *     <span appSentence="Using {link|data} made by {name}" [fill]="{ name: 'TawnyFrogmouth' }">
 *       <ng-template appPart="link" let-words><a href="…">{{words}}</a></ng-template>
 *     </span>
 *
 * `{name}` is filled from `fill`, or with the part of that name. `{name|words}` is a part that shows
 * words of the sentence, a link's text for one: the words after the bar are translated with the rest
 * and handed to the part. The parts are drawn in the order the sentence in the site's language has
 * them. A place that names nothing is left as it is written.
 */
@Component({
  standalone: false,
  // An attribute, so that the sentence is the element the template already had or a plain span.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: '[appSentence]',
  template: '@for (piece of pieces(); track $index) {@if (piece.part; as part) {'
    + '<ng-container [ngTemplateOutlet]="part" [ngTemplateOutletContext]="{ $implicit: piece.text }"></ng-container>'
    + '} @else {{{piece.text}}}}',
})
export class SentenceComponent {
  readonly text = input.required<string>({ alias: 'appSentence' })
  readonly fill = input<Fill>()
  private readonly parts = contentChildren(SentencePartDirective)
  private readonly lookup = inject(TranslatePipe)

  /** The sentence in the site's language, cut at its places: text, part, text, ... */
  readonly pieces = computed(() => {
    const parts = new Map(this.parts().map(part => [part.name(), part.template]))
    const fill = this.fill() ?? {}
    const pieces: { text: string, part?: TemplateRef<{ $implicit: string }> }[] = []
    const say = (text: string) => {
      const last = pieces[pieces.length - 1]
      if (last && !last.part)
        last.text += text
      else if (text)
        pieces.push({ text })
    }
    let at = 0
    const sentence = this.lookup.transform(this.text())
    for (const place of sentence.matchAll(/\{(\w+)(?:\|([^{}]*))?\}/g)) {
      say(sentence.slice(at, place.index))
      const [written, name, words] = place
      if (parts.has(name))
        pieces.push({ text: words ?? '', part: parts.get(name) })
      else
        say(name in fill && words === undefined ? String(fill[name]) : written)
      at = place.index + written.length
    }
    say(sentence.slice(at))
    return pieces
  })

  constructor() {
    const element: HTMLElement = inject(ElementRef).nativeElement
    effect(() => markEnglish(element, 'text', this.lookup.inEnglish(this.text())))
  }
}

/** Everything above, for a spec that draws a template. */
export const WORDS = [WordsDirective, NameDirective, TipDirective, EnglishDirective, SentencePartDirective, SentenceComponent]

/**
 * Everything above, for the app's module and for a component that is a module of its own
 * (`standalone`, as the daily puzzle's are): it imports this, and its template then says a text and
 * marks English as every other template does.
 */
@NgModule({ imports: [NgTemplateOutlet], declarations: WORDS, exports: WORDS })
export class WordsModule {}
