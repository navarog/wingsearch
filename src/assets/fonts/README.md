# Fonts

Every font file in this folder is openly licensed and may be redistributed. The table is read by
`test/fonts.test.mjs`, so keep one row per file.

| File | Font | Designer | Licence | Licence file | Source |
|---|---|---|---|---|---|
| `CardenioModern-Bold.otf` | Cardenio Modern Bold | Nils Cordes | CC-BY-4.0 | | http://nilscordes.com/?page_id=564&lang=en |
| `AmaticSC-Bold.woff2` | Amatic SC Bold | Vernon Adams, Ben Nathan, Thomas Jockin | OFL-1.1 | `AmaticSC-OFL.txt` | https://github.com/google/fonts/tree/main/ofl/amaticsc |
| `Yellowtail-Regular.woff2` | Yellowtail | Astigmatic | Apache-2.0 | `Yellowtail-LICENSE.txt` | https://github.com/google/fonts/tree/main/apache/yellowtail |

What each one is used for:

- **Cardenio Modern Bold**: the title, card names, numbers and headings, for the Latin alphabet.
  The font's own name table gives its licence as Creative Commons Attribution 4.0
  (https://creativecommons.org/licenses/by/4.0/); the credit in the site footer is the attribution.
- **Amatic SC Bold**: the fallback for the same text in letters Cardenio Modern does not have,
  mainly Cyrillic (Ukrainian). It replaces Silici Strong, whose licence could not be established.
- **Yellowtail**: the scientific names on bird and hummingbird cards. It replaces Thirsty Rough
  Light, a commercial font whose licence does not allow publishing the file here.

Japanese text is not covered by any of these and uses the visitor's system font, as before.

Fonts loaded from Google Fonts in `src/index.html` and `src/styles.scss` are not in this folder:
Jost, Open Sans and Pangolin (SIL Open Font License 1.1) and Material Icons (Apache License 2.0).

## How the files were made

`CardenioModern-Bold.otf` is the designer's file, unchanged. The other two come from the sources
above, subset to Latin (and Cyrillic for Amatic SC) and converted to WOFF2 with
[fontTools](https://github.com/fonttools/fonttools). The name table, which carries the copyright
and licence notice, is kept whole.

```sh
LATIN="U+0020-007E,U+00A0-017F,U+0218-021B,U+02C6,U+02DA,U+02DC,U+1E9E,U+2013-2014,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2039-203A,U+2044,U+20AC,U+2116,U+2122,U+2212"
pyftsubset AmaticSC-Bold.ttf --flavor=woff2 --layout-features='*' --name-IDs='*' --name-languages='*' \
  --notdef-outline --output-file=AmaticSC-Bold.woff2 --unicodes="$LATIN,U+0400-045F,U+0490-0491"
pyftsubset Yellowtail-Regular.ttf --flavor=woff2 --layout-features='*' --name-IDs='*' --name-languages='*' \
  --notdef-outline --output-file=Yellowtail-Regular.woff2 --unicodes="$LATIN"
```
