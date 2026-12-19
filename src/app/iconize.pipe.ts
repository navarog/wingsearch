import { Pipe, PipeTransform, inject } from '@angular/core'
import { TranslatePipe } from './translate.pipe'

/** A text as the value of an attribute. */
const attribute = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Not pure: what it writes depends on the lookup as well as on its input. A symbol's name for a
 * screen reader is a text of the interface, and a card's text that has no translation is the same
 * string before and after the language file arrives, so a pure pipe would keep the English names.
 * It remembers its last answer, so a view that is drawn again without a change costs a comparison.
 */
@Pipe({
  standalone: false,
  name: 'iconize',
  pure: false,
})
export class IconizePipe implements PipeTransform {
  private readonly lookup = inject(TranslatePipe)
  private last: { value: string, dark: boolean, glow: boolean, texts: unknown, result: string } | null = null

  // The marks that stay on the line of the symbol before them: no line begins with one. The second
  // row is the marks of a text in Japanese or Chinese, where a symbol stands in a sentence the same
  // way; its last is the quotation mark that closes, which a Chinese text sets after a symbol it quotes.
  // The third row is the danda and the double danda, which end a sentence in Hindi.
  private static readonly NON_SEPARATION_SPECIAL_CHARACTERS = ['\\.', ',', ';', '\\-', '\\_', '\\)',
    '、', '。', '，', '：', '；', '！', '？', '）', '」', '』', '”',
    '।', '॥']

  static nonSeparationSpecialCharactersRegex: string = IconizePipe.NON_SEPARATION_SPECIAL_CHARACTERS.join('|')

  // The `<picture>` no longer selects between formats -- every browser Angular 22 compiles for
  // reads WebP -- but it stays as the wrapper `.icon-picture` is styled on. Note the directory
  // is still called `icons/png`; renaming it would invalidate every translator's icon table.
  //
  // `$1` is the symbol's file, `$alt` and `$label` what a screen reader says for it and `$mark` the
  // mark of a name that is English in another language (see `named`).
  private readonly BASE_HTML_STRING = `
  <picture class="icon-picture">
    <img class="icon-image" src="assets/icons/png/$1.webp" alt="$alt" aria-hidden="false" aria-label="$label"$mark>
  </picture>
  `
  private readonly NOBR_HTML_STRING = '<span class="nobr">' + this.BASE_HTML_STRING + '$2' + '</span>'

  /** The name of the symbol's `{name} icon` label: a row of the translators' sheet like the names. */
  static readonly LABEL = '{name} icon'

  /**
   * The darker picture of a symbol: in the text of a power a card prints the seed and the rodent
   * darker than in a food cost. A caller asks for it with `dark`.
   */
  private readonly DARK_MAP: Record<string, string> = {
    seed: 'seed-dark',
    rodent: 'rodent-dark'
  }

  /**
   * The symbols that stand on a soft glow in the text of a coloured power, as a card prints them
   * there. A caller asks for it with `glow`. Each of these is drawn as a pair: its picture as it
   * is, and under it a second picture of the same name in `glow-layer/` that holds the glow alone.
   * The seed and the rodent are on a glow as their darker pictures.
   */
  private readonly GLOW_LAYERS = [
    'forest', 'grassland', 'wetland', 'invertebrate', 'seed-dark', 'fruit', 'fish', 'rodent-dark',
    'nectar', 'wild', 'egg', 'flocking', 'bonus_cards'
  ]

  /**
   * Two of them stand on their glow in a square box, the picture in its middle, though the picture
   * is no square: the invertebrate's is lower than it is wide and the fruit's narrower than it is
   * high. On a glow these two always were a square picture, and the lines of a text are laid out
   * with the box of each symbol: in a box of the picture's own shape the words of every coloured
   * power that has one of the two would stand at another place than they did.
   */
  private readonly GLOW_IN_A_SQUARE = ['invertebrate', 'fruit']

  /**
   * Three of them are narrower than they are high. A glow's middle is half of its symbol's width
   * from where the symbol begins, and the stylesheet has that width for each of these three
   * (`.icon-glow-nectar` and the two others in src/styles.scss); every other symbol is as wide in
   * its line as it is high.
   */
  private readonly GLOW_NARROW = ['nectar', 'egg', 'flocking']

  /** The two symbols whose glow and sign are one picture, which is drawn in the symbol's place. */
  private readonly GLOW_MAP: Record<string, string> = {
    card: 'card-glow@2x',
    predator: 'predator-glow@2x'
  }

  // The glow alone, under its symbol: `$1` is the symbol's file, and `$narrow` the class of a symbol
  // that is narrower than it is high. It says nothing to a screen reader, which is told the symbol
  // over it. How it is laid is in src/styles.scss (`.icon-slot`, `.icon-glow`).
  private readonly GLOW_HTML_STRING = '<img class="icon-glow$narrow" src="assets/icons/png/glow-layer/$1.webp" alt="" aria-hidden="true">'

  // A symbol as `named` leaves it: what stands before its file's name, the name, and the rest.
  private static readonly PICTURE =
    /(<picture class="icon-picture">\s*<img class="icon-image)(" src="assets\/icons\/png\/)([a-z\-_]+)(\.webp"[^>]*>)(\s*<\/picture>)/g

  /**
   * A symbol's picture with its name in the site's language: the name is the text the lookup has for
   * the symbol's own name (`forest`, `no-food`), and the label that name in `{name} icon`. A name the
   * language has no text for is said in English, and the picture is marked `lang="en" dir="ltr"`.
   */
  private named(html: string): string {
    return html.replace(/src="assets\/icons\/png\/([a-z\-_]+)\.webp" alt="\$alt" aria-hidden="false" aria-label="\$label"\$mark/g,
      (_picture, name) => {
        const said = this.lookup.transform(name)
        const label = this.lookup.transform(IconizePipe.LABEL, { name: said })
        const english = this.lookup.inEnglish(name) && this.lookup.inEnglish(IconizePipe.LABEL)
        return `src="assets/icons/png/${name}.webp" alt="${attribute(said)}" aria-hidden="false" aria-label="${attribute(label)}"`
          + (english ? ' lang="en" dir="ltr"' : '')
      })
  }

  /**
   * The symbols of a power's text as a card prints them. With `dark` the seed and the rodent are
   * their darker pictures. With `glow` a symbol that a card prints on a glow is drawn on one: as
   * the glow's own picture and after it the symbol's, the two kept on one line (`.icon-slot`; the
   * symbol in a square for the two of `GLOW_IN_A_SQUARE`), or, for the two that have glow and sign
   * in one picture, as that picture. On a glow the seed and the
   * rodent are the darker ones, asked or not: a card has no light one there. Every other symbol
   * is left as it was written, and so is what a screen reader is told: the name and the label are
   * the marker's.
   */
  private asACardPrints(html: string, dark: boolean, glow: boolean): string {
    const own = (map: Record<string, string>, name: string) => Object.hasOwn(map, name) ? map[name] : undefined
    return html.replace(IconizePipe.PICTURE, (picture, open: string, source: string, name: string, rest: string, close: string) => {
      const file = own(this.DARK_MAP, name) ?? name
      const one = own(this.GLOW_MAP, name)
      if (glow && one)
        return open + ['', 'icon-on-glow', `icon-on-glow-${name}`].join(' ') + source + one + rest + close
      if (glow && this.GLOW_LAYERS.includes(file))
        return (this.GLOW_IN_A_SQUARE.includes(file) ? '<span class="icon-slot icon-slot-square">' : '<span class="icon-slot">')
          + this.GLOW_HTML_STRING.replace('$narrow', this.GLOW_NARROW.includes(file) ? ` icon-glow-${file}` : '').replace('$1', file)
          + `<picture class="icon-picture"><img class="icon-image${source}${file}${rest}</picture></span>`
      return dark ? `${open}${source}${file}${rest}${close}` : picture
    })
  }

  transform(value: string, dark = false, glow = false): string {
    // Read before anything else, so that the view is drawn again when the language changes even
    // where this text holds no symbol yet.
    const texts = this.lookup.texts()
    if (this.last && this.last.value === value && this.last.dark === dark && this.last.glow === glow && this.last.texts === texts)
      return this.last.result

    const marker = '\\[([a-z\\-\\_]+)\\]'
    const specials = IconizePipe.nonSeparationSpecialCharactersRegex
    let result = value && this.named(value
      .replace(new RegExp(marker + '(?!' + specials + ')', 'g'), this.BASE_HTML_STRING)
      .replace(new RegExp(marker + '(' + specials + ')', 'g'), this.NOBR_HTML_STRING))

    if (result && (dark || glow))
      result = this.asACardPrints(result, dark, glow)

    this.last = { value, dark, glow, texts, result }
    return result
  }

}
