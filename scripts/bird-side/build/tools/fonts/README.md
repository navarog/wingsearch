# The fonts inside `old-layout/first-twenty.html`

Six font files stand inside the page, and every letter and sign of it is drawn by one of them
(`../fontcheck.py` says which; `../shoot.mjs` asks the browser). All six are under the SIL Open Font
License 1.1; the licence texts lie in this folder. `fonts.json` lists what each file really holds, read from
the file's own character map by `make.py`.

| File | Font | Version (the file's own) | Designers (the file's own, or the site's list) | Licence text here | Where the file is from | SHA-256 |
|---|---|---|---|---|---|---|
| `jost-latin-wght-normal.woff2` | Jost, weights 100 to 900, latin | Version 3.710 | Owen Earl | `Jost-OFL.txt` | the site's repository (github.com/navarog/wingsearch), `src/assets/fonts/`, unchanged; the README of that folder names the package it was taken from (`@fontsource-variable/jost` 5.3.0) | `7726a5cd6f3c0e876c028ea2a643d45f7aad4b0f164b70966c669f4a4668f4b9` |
| `jost-latin-wght-italic.woff2` | Jost Italic, weights 100 to 900, latin | Version 3.710 | Owen Earl | `Jost-OFL.txt` | the same folder, unchanged | `0cadc07f42c10553256ae8fd50fe5eb8b09afe79443f68f50a977fdfc8d25ea8` |
| `open-sans-greek-wdth75-400-normal.woff2` | Open Sans Condensed, greek | Version 3.003 | Steve Matteson | `OpenSans-OFL.txt` | the same folder, unchanged (`@fontsource-variable/open-sans` 5.3.0, instanced at width 75 by the site) | `99ef7fe3332137245b4f7c8db68ae529d27fb2ee2b910a434ef314af53b024c3` |
| `bird-side-signs-a.otf` | made from **Source Code Pro Light**: → ■ ♀ ♂ | Version 2.030;PS 1.0;hotconv 16.6.51;makeotf.lib2.5.65220 | Paul D. Hunt, Teo Tuominen | `SourceCodePro-OFL.txt` | `SourceCodePro-Light.otf` of the Linux package `adobe-source-code-pro-fonts` 2.030.1.050 (upstream: github.com/adobe-fonts/source-code-pro); SHA-256 of that file `358e0a350b7ca5835d7316ab416d09233073e8a134a03aa564d0acb5339e601f` | `0800a4b3a601a848f42b3d866cde07a962f9ff218cb37ddcb94a1c9e267d9489` |
| `bird-side-signs-b.otf` | made from **Cantarell Light**: ⅓ | Version 0.301 | Dave Crossland, Nikolaus Waxweiler, Florian Fecher, Jacques Le Bailly, Eben Sorkin, Alexei Vanyashin, Alexios Zavras, Emilios Theofanous, Irene Vlachou | `Cantarell-OFL.txt` | `Cantarell-Light.otf` of the Linux package `abattis-cantarell-fonts` 0.301 (upstream: gitlab.gnome.org/GNOME/cantarell-fonts); SHA-256 of that file `93051be37e9959aa20edb0dbdb7afabf118ef5908ce4d38e19e5f8fbcc8a0ea5` | `2abd7845b033fd6c3e727831ac22bc969e9ef53396a27c9368c8b2f78f710da2` |
| `bird-side-signs-c.otf` | made from **Cantarell Regular**: ἕ ἴ ὄ | Version 0.301 | the same | `Cantarell-OFL.txt` | `Cantarell-Regular.otf` of the same package; SHA-256 of that file `a92f23cdd2b428b228aae94f2f25cf64a5d2c1287a4a3d638a3866fe52a2613c` | `c2980178e20bb9d388993ca24d843e9c1a2ad7f2b215120eae5829c5b0d61845` |

The two licence texts `SourceCodePro-OFL.txt` and `Cantarell-OFL.txt` are the ones the two Linux packages
install beside their fonts. Nothing was downloaded for any of the six files.

## Why three small files

The page's two fonts do not hold eight characters that the books and the page's own labels use: ♂ and ♀ (the
books' marks for the sexes), ⅓ (a fraction in one quotation), → (in the reader's table), ■ (the key of the
maps) and three Greek letters with a breathing and an accent, ἕ ἴ ὄ (in one etymology). A browser draws
such a character with whatever font the reader's device has, or with none. So each of the eight is taken
from an open font that has it, in a file that holds nothing else:

- → ■ ♀ ♂ from Source Code Pro Light: its signs are as light as the page's text and sit on its line;
- ⅓ from Cantarell Light: as light as the text and as tall as Jost's figures (Source Code Pro's ⅓ is as wide
  as every other character of that fixed-width font, and hard to read at the size of the text);
- ἕ ἴ ὄ from Cantarell Regular, the same weight as the Open Sans that draws the other Greek letters.

## How they are made

`make.py` (it needs fontTools; the command is at its top) takes the three files named above, refuses any
other file by its SHA-256, keeps the listed characters and the font's copyright, designer and licence notices,
and drops everything else. No outline is touched. Run again, it writes the same bytes.

Each made file carries a name of its own, “Bird Side Signs A”, “B” and “C”: Source Code Pro's licence
reserves the name “Source”, and the Open Font License does not let a changed font carry a reserved name.
The description inside each file (name record 10) says what it was made from, with the version and the
SHA-256. In the page the three stand under one family name, `Signs`, last in the list of fonts, so a
character goes to them only when Jost and Open Sans do not hold it.

## How it is checked

- `fontcheck.py` reads the page and, for every character of its text, names the font inside it that draws
  it, going by the files' own character maps and not by what a style sheet claims. A character that none
  holds stops `page.py` and fails the tests.
- `shoot.mjs` opens the page in a headless browser and asks the browser itself which font drew every
  element and every single character. With `--fallback <folder>` the browser may fall back on the fonts of
  that one folder only; named a folder whose fonts hold none of the eight, a character the page did not
  bring could not be drawn by anything, and the list shows it.
