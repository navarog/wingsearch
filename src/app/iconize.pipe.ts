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

  private readonly DARK_MAP = {
    seed: 'seed-dark'
  }

  private readonly GLOW_MAP = {
    forest: 'forest-glow',
    grassland: 'grassland-glow',
    wetland: 'wetland-glow',
    seed: 'seed-glow',
    'seed-dark': 'seed-dark-glow',
    invertebrate: 'invertebrate-glow',
    fish: 'fish-glow',
    fruit: 'fruit-glow',
    rodent: 'rodent-glow',
    nectar: 'nectar-glow',
    wild: 'wild-glow'
  }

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

    if (dark)
      Object.entries(this.DARK_MAP).forEach(([icon, variant]) =>
        result = result.replace(new RegExp(icon + '\\.webp', 'g'), variant + '.webp')
      )

    if (glow)
      Object.entries(this.GLOW_MAP).forEach(([icon, variant]) =>
        result = result.replace(new RegExp(icon + '\\.webp', 'g'), variant + '.webp')
      )

    this.last = { value, dark, glow, texts, result }
    return result
  }

}
