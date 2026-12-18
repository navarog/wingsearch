# Fonts

Every font the site uses is a file in this folder. No page and no build asks another host for a
font. Every file is openly licensed and may be redistributed. The table is read by
`test/fonts.test.mjs`, so keep one row per file; the test also checks each SHA-256 against the file.

The licence texts (`*.txt`) are served with the site, at `assets/fonts/`: the Open Font License
and the Apache License ask that a copy of the licence goes wherever the font goes. The build
copies every `.txt` of this folder, so keep that ending for licence texts only.
`tools/card-pages/font-licences.test.mjs` checks the built site for them. Cardenio Modern has
no text here: its licence (CC BY 4.0) asks for the credit and for the licence's text or its
address, and the font file carries the credit and the address.

| File | Font | Designer | Licence | Licence file | Source | Package | File in the package | SHA-256 |
|---|---|---|---|---|---|---|---|---|
| `CardenioModern-Bold.otf` | Cardenio Modern Bold | Nils Cordes | CC-BY-4.0 | | http://nilscordes.com/?page_id=564&lang=en | | | `8ae40976480c375b21db0451919523a83af55e15699bbcc763f7b77e554c57fb` |
| `AmaticSC-Bold.woff2` | Amatic SC Bold | Vernon Adams, Ben Nathan, Thomas Jockin | OFL-1.1 | `AmaticSC-OFL.txt` | https://github.com/google/fonts/tree/main/ofl/amaticsc | | | `1f2451ca9006dd58906b128c6b157fbe07a79976b953d5b4300a90ed00a7a5c3` |
| `Yellowtail-Regular.woff2` | Yellowtail | Astigmatic | Apache-2.0 | `Yellowtail-LICENSE.txt` | https://github.com/google/fonts/tree/main/apache/yellowtail | | | `fb80739a7152e20200f0e752d81abcb96bfebbaa265033d7ab53284fe7657959` |
| `jost-latin-wght-normal.woff2` | Jost, weights 100 to 900, latin | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-latin-wght-normal.woff2` | `7726a5cd6f3c0e876c028ea2a643d45f7aad4b0f164b70966c669f4a4668f4b9` |
| `jost-latin-ext-wght-normal.woff2` | Jost, weights 100 to 900, latin-ext | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-latin-ext-wght-normal.woff2` | `312ef2b80cefd8d6fd0e8553536862e7103f80be117a5aeba333dac68e4c0a6a` |
| `jost-cyrillic-wght-normal.woff2` | Jost, weights 100 to 900, cyrillic | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-cyrillic-wght-normal.woff2` | `732ac61fdb7b964d3edfe40fe4a96aba1d1e34c349aebf0353118f8bda4aabdb` |
| `jost-latin-wght-italic.woff2` | Jost Italic, weights 100 to 900, latin | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-latin-wght-italic.woff2` | `0cadc07f42c10553256ae8fd50fe5eb8b09afe79443f68f50a977fdfc8d25ea8` |
| `jost-latin-ext-wght-italic.woff2` | Jost Italic, weights 100 to 900, latin-ext | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-latin-ext-wght-italic.woff2` | `11391200629cbca418e8725426a9b8b3487de41079ad0425597b7ef6a34e3d27` |
| `jost-cyrillic-wght-italic.woff2` | Jost Italic, weights 100 to 900, cyrillic | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-cyrillic-wght-italic.woff2` | `013098b0c5cd02ba9df0f917d2f9131c0c1ed2552ec878b56e5ad3c41691f734` |
| `jost-ukrainian-wght-normal.woff2` | Jost, weights 100 to 900, the letters Є І Ї є і ї, made from Jost's own glyphs | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-latin-wght-normal.woff2` and `files/jost-cyrillic-wght-normal.woff2`, put together | `39c6091c8346f09a115ce61aabb296f0ae0017ac8f1ad5336f0115ca2d2625a9` |
| `jost-ukrainian-wght-italic.woff2` | Jost Italic, weights 100 to 900, the letters Є І Ї є і ї, made from Jost's own glyphs | Owen Earl | OFL-1.1 | `Jost-OFL.txt` | https://github.com/indestructible-type/Jost | `@fontsource-variable/jost` 5.3.0 | `files/jost-latin-wght-italic.woff2` and `files/jost-cyrillic-wght-italic.woff2`, put together | `b2516835ff6e1919b35412ac7d8e46e568d68c1a2b3740d5313f7aed15471423` |
| `open-sans-latin-wdth75-400-normal.woff2` | Open Sans Condensed, latin | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-latin-wdth-normal.woff2`, instanced | `741a42fea36222cae697af43a867008b7d0ed8b3c3fe39959ff5164bf2260754` |
| `open-sans-latin-ext-wdth75-400-normal.woff2` | Open Sans Condensed, latin-ext | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-latin-ext-wdth-normal.woff2`, instanced | `54a519636341fddc6bff44cdbd206d630d92cfeaa1432f7955ee803d05a2d62e` |
| `open-sans-vietnamese-wdth75-400-normal.woff2` | Open Sans Condensed, vietnamese | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-vietnamese-wdth-normal.woff2`, instanced | `8c6e4cc7fdbced1715e6bffc44920632b1d51cbd3c4a2b1fc5a154cd2bf964c2` |
| `open-sans-cyrillic-wdth75-400-normal.woff2` | Open Sans Condensed, cyrillic | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-cyrillic-wdth-normal.woff2`, instanced | `6a0057c13b9794f288aa4a2f008d0472e10197b9a8c72953625b015ce4f2eaf2` |
| `open-sans-cyrillic-ext-wdth75-400-normal.woff2` | Open Sans Condensed, cyrillic-ext | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-cyrillic-ext-wdth-normal.woff2`, instanced | `fc3162a1baf75527cd2e10ec8e2ce0d7b204ff3398f3e67868b63e0b9449fa70` |
| `open-sans-greek-wdth75-400-normal.woff2` | Open Sans Condensed, greek | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-greek-wdth-normal.woff2`, instanced | `99ef7fe3332137245b4f7c8db68ae529d27fb2ee2b910a434ef314af53b024c3` |
| `open-sans-greek-ext-wdth75-400-normal.woff2` | Open Sans Condensed, greek-ext | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-greek-ext-wdth-normal.woff2`, instanced | `3ecbbde1043a44761269b466cf288e0c8edaba301409938bdb7a2ffbd30aa16b` |
| `open-sans-hebrew-wdth75-400-normal.woff2` | Open Sans Condensed, hebrew | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-hebrew-wdth-normal.woff2`, instanced | `8a9ca6c5651415266cb82af20c89b79c26af4ca75afb9b43d004f6ddb0bf8a38` |
| `open-sans-math-wdth75-400-normal.woff2` | Open Sans Condensed, math | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-math-wdth-normal.woff2`, instanced | `a4ee15296657080cb901828b17bccf023daf3fe8f46db976e5939f54f926e322` |
| `open-sans-symbols-wdth75-400-normal.woff2` | Open Sans Condensed, symbols | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-symbols-wdth-normal.woff2`, instanced | `f46d3b7d89e06e069d251be06a6410415f6f8efadfe0e6fa3f3c4b378a88fb7a` |
| `open-sans-latin-wdth75-400-italic.woff2` | Open Sans Condensed Italic, latin | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-latin-wdth-italic.woff2`, instanced | `f19b479c6b8519289fee4509cae1050c941d45a0d5c30a403772f456868d0f1c` |
| `open-sans-latin-ext-wdth75-400-italic.woff2` | Open Sans Condensed Italic, latin-ext | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-latin-ext-wdth-italic.woff2`, instanced | `0d2016974977c9b3ec16a0dce79e7626c04e2eab978c3f1cd4aa4bb0ae22c789` |
| `open-sans-vietnamese-wdth75-400-italic.woff2` | Open Sans Condensed Italic, vietnamese | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-vietnamese-wdth-italic.woff2`, instanced | `3828b1be9b679583dd123379bd4b6cc9dd0d45f4cd5998f644c37b50b95d683b` |
| `open-sans-cyrillic-wdth75-400-italic.woff2` | Open Sans Condensed Italic, cyrillic | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-cyrillic-wdth-italic.woff2`, instanced | `a80737b365c74f697e0553bf822471d93c097ad88263f33539fef4aba0bf3959` |
| `open-sans-cyrillic-ext-wdth75-400-italic.woff2` | Open Sans Condensed Italic, cyrillic-ext | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-cyrillic-ext-wdth-italic.woff2`, instanced | `1926c1fdc184f6d5bb2e8363aaf4f19107dd480a45f4a207dead140a145b6e42` |
| `open-sans-greek-wdth75-400-italic.woff2` | Open Sans Condensed Italic, greek | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-greek-wdth-italic.woff2`, instanced | `4d837a38d38099cbb2e074d966b2c977c204926a09ad8881e267b809c87644d2` |
| `open-sans-greek-ext-wdth75-400-italic.woff2` | Open Sans Condensed Italic, greek-ext | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-greek-ext-wdth-italic.woff2`, instanced | `4f51c8b4bd1770bb2ae38801ef7cb99a0037ff72bbc215f488f370dce90ae2e7` |
| `open-sans-hebrew-wdth75-400-italic.woff2` | Open Sans Condensed Italic, hebrew | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-hebrew-wdth-italic.woff2`, instanced | `ff63a2794acf15717f731092c234dcd41b67dd588960ae4360c1bd7b3a6ae65e` |
| `open-sans-math-wdth75-400-italic.woff2` | Open Sans Condensed Italic, math | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-math-wdth-italic.woff2`, instanced | `52783a40cff44064a7c1fde995eb2fcb3630a08343fdd6ca5cb11701ea021894` |
| `open-sans-symbols-wdth75-400-italic.woff2` | Open Sans Condensed Italic, symbols | Steve Matteson | OFL-1.1 | `OpenSans-OFL.txt` | https://github.com/googlefonts/opensans | `@fontsource-variable/open-sans` 5.3.0 | `files/open-sans-symbols-wdth-italic.woff2`, instanced | `830cef34f1f5abbd8f2883ab8e6d854a58ac67fbb65c651c839855acbb50d68e` |
| `pangolin-latin-400-normal.woff2` | Pangolin, latin | Kevin Burke | OFL-1.1 | `Pangolin-OFL.txt` | https://github.com/googlefonts/pangolin | `@fontsource/pangolin` 5.3.0 | `files/pangolin-latin-400-normal.woff2` | `22aacb361ed1c64e49c49307f397e1fc1808fc6947e33a8f0a19aa17e4f1d847` |
| `pangolin-latin-ext-400-normal.woff2` | Pangolin, latin-ext | Kevin Burke | OFL-1.1 | `Pangolin-OFL.txt` | https://github.com/googlefonts/pangolin | `@fontsource/pangolin` 5.3.0 | `files/pangolin-latin-ext-400-normal.woff2` | `6e2f4c7861e9f4e9dfeb243827e86653d8881e5223c1271364a87b83ffa850ae` |
| `pangolin-vietnamese-400-normal.woff2` | Pangolin, vietnamese | Kevin Burke | OFL-1.1 | `Pangolin-OFL.txt` | https://github.com/googlefonts/pangolin | `@fontsource/pangolin` 5.3.0 | `files/pangolin-vietnamese-400-normal.woff2` | `2328e1587c41ca9eb87ce06d28591be2259171aaee915dabfa6e666aa1336bc9` |
| `pangolin-cyrillic-400-normal.woff2` | Pangolin, cyrillic | Kevin Burke | OFL-1.1 | `Pangolin-OFL.txt` | https://github.com/googlefonts/pangolin | `@fontsource/pangolin` 5.3.0 | `files/pangolin-cyrillic-400-normal.woff2` | `028b7dcd43d87fbc18089ef28938d4ba05e531122a4a1bf3d2589dac698148a4` |
| `pangolin-cyrillic-ext-400-normal.woff2` | Pangolin, cyrillic-ext | Kevin Burke | OFL-1.1 | `Pangolin-OFL.txt` | https://github.com/googlefonts/pangolin | `@fontsource/pangolin` 5.3.0 | `files/pangolin-cyrillic-ext-400-normal.woff2` | `4a768d4d7e68f96ee982b90729731c2f96e9195e1fc6981d4de6b7fa9714be61` |
| `material-icons.woff2` | Material Icons, the icons the site uses | Google | Apache-2.0 | `MaterialIcons-LICENSE.txt` | https://github.com/google/material-design-icons | `material-icons` 1.13.14 | `iconfont/material-icons.woff2`, subset | `3fae4151139bbafdd0af4cdb84aa42a1b143fab74364320dd6252d4748447311` |
| `bird-side-signs-a.otf` | Bird Side Signs A, the signs → ■ ♀ ♂, made from Source Code Pro Light | Paul D. Hunt, Teo Tuominen | OFL-1.1 | `SourceCodePro-OFL.txt` | https://github.com/adobe-fonts/source-code-pro | the Linux package `adobe-source-code-pro-fonts` 2.030.1.050 | `SourceCodePro-Light.otf`, subset | `0800a4b3a601a848f42b3d866cde07a962f9ff218cb37ddcb94a1c9e267d9489` |
| `bird-side-signs-b.otf` | Bird Side Signs B, the sign ⅓, made from Cantarell Light | Dave Crossland, Nikolaus Waxweiler, Florian Fecher, Jacques Le Bailly, Eben Sorkin, Alexei Vanyashin, Alexios Zavras, Emilios Theofanous, Irene Vlachou | OFL-1.1 | `Cantarell-OFL.txt` | https://gitlab.gnome.org/GNOME/cantarell-fonts | the Linux package `abattis-cantarell-fonts` 0.301 | `Cantarell-Light.otf`, subset | `2abd7845b033fd6c3e727831ac22bc969e9ef53396a27c9368c8b2f78f710da2` |
| `bird-side-signs-c.otf` | Bird Side Signs C, the letters ἕ ἴ ὄ, made from Cantarell Regular | Dave Crossland, Nikolaus Waxweiler, Florian Fecher, Jacques Le Bailly, Eben Sorkin, Alexei Vanyashin, Alexios Zavras, Emilios Theofanous, Irene Vlachou | OFL-1.1 | `Cantarell-OFL.txt` | https://gitlab.gnome.org/GNOME/cantarell-fonts | the Linux package `abattis-cantarell-fonts` 0.301 | `Cantarell-Regular.otf`, subset | `c2980178e20bb9d388993ca24d843e9c1a2ad7f2b215120eae5829c5b0d61845` |
| `noto-sans-jp-ja-wght.woff2` | Noto Sans JP, weights 400 to 700, the characters of the site's Japanese texts and every kana | Adobe, by the file's own copyright notice; the package names Google Inc. | OFL-1.1 | `NotoSansJP-OFL.txt` | https://github.com/google/fonts | `@fontsource-variable/noto-sans-jp` 5.3.2 | `files/noto-sans-jp-<number>-wght-normal.woff2`, the glyphs of the texts' characters put together | `86d893222db77cd766bb40482fb67f7f665bc4ea1cf56f4e71a4670e4d7e8c7e` |
| `noto-sans-kr-ko-wght.woff2` | Noto Sans KR, weights 400 to 700, the characters of the site's Korean texts and the letters a Hangul syllable is typed from | Adobe, by the file's own copyright notice; the package names Google Inc. | OFL-1.1 | `NotoSansKR-OFL.txt` | https://github.com/google/fonts | `@fontsource-variable/noto-sans-kr` 5.3.1 | `files/noto-sans-kr-<number>-wght-normal.woff2`, the glyphs of the texts' characters put together | `87092e5f6184c668246c9b44a385d85556f118974bcd56d696f00ea7ec0873d1` |
| `noto-sans-sc-zh-hans-wght.woff2` | Noto Sans SC, weights 400 to 700, the characters of the site's texts in simplified Chinese | Adobe, by the file's own copyright notice; the package names Google Inc. | OFL-1.1 | `NotoSansSC-OFL.txt` | https://github.com/google/fonts | `@fontsource-variable/noto-sans-sc` 5.3.1 | `files/noto-sans-sc-<number>-wght-normal.woff2`, the glyphs of the texts' characters put together | `514924a13c0e12e268b66fecf763ec2a4b2abe4d4c4630e1e8d3c31c9d5f7cf6` |
| `noto-sans-tc-zh-hant-wght.woff2` | Noto Sans TC, weights 400 to 700, the characters of the site's texts in traditional Chinese and the letters of Zhuyin | Adobe, by the file's own copyright notice; the package names Google Inc. | OFL-1.1 | `NotoSansTC-OFL.txt` | https://github.com/google/fonts | `@fontsource-variable/noto-sans-tc` 5.3.1 | `files/noto-sans-tc-<number>-wght-normal.woff2`, the glyphs of the texts' characters put together | `4540c5a5eb3c0645f7424ed3ac9cc20874cb991ec53d8e4ee08448831ccbc4d0` |
| `noto-sans-devanagari-hi-wght.woff2` | Noto Sans Devanagari, weights 400 to 700, every Devanagari letter and mark with the family's layout tables | The Noto Project Authors, by the file's own copyright notice | OFL-1.1 | `NotoSansDevanagari-OFL.txt` | https://github.com/notofonts/devanagari | `@fontsource-variable/noto-sans-devanagari` 5.3.0 | `files/noto-sans-devanagari-devanagari-wght-normal.woff2`, the weight axis limited | `4f18d2a40541bd76401ea7bf3e69b63e50c005377279a273a583d0f8f7afb56a` |
| `noto-sans-thai-th-wght.woff2` | Noto Sans Thai, weights 400 to 700, every Thai letter and mark with the family's layout tables | The Noto Project Authors, by the file's own copyright notice | OFL-1.1 | `NotoSansThai-OFL.txt` | https://github.com/notofonts/thai | `@fontsource-variable/noto-sans-thai` 5.3.0 | `files/noto-sans-thai-thai-wght-normal.woff2`, the weight axis limited | `0bb1005adb19d2c126542c886edd75f4f63d3013c213199e8f13e7263cb5f596` |
| `site-language-names.woff2` | Site Language Names, the characters of the languages' own names that are in no Latin, Cyrillic or Greek letters, made from Noto Sans JP, Noto Sans KR, Noto Sans SC, Noto Sans TC, Noto Sans Thai and Noto Sans Devanagari at weight 400 | Adobe and, for Noto Sans Thai and Noto Sans Devanagari, The Noto Project Authors, by the files' own copyright notices; the packages of the first four name Google Inc. | OFL-1.1 | `SiteLanguageNames-OFL.txt` | https://github.com/google/fonts, https://github.com/notofonts/thai, https://github.com/notofonts/devanagari | `@fontsource-variable/noto-sans-jp` 5.3.2, `@fontsource-variable/noto-sans-kr` 5.3.1, `@fontsource-variable/noto-sans-sc` 5.3.1, `@fontsource-variable/noto-sans-tc` 5.3.1, `@fontsource-variable/noto-sans-thai` 5.3.0, `@fontsource-variable/noto-sans-devanagari` 5.3.0 | the files each family's own file is made from, the glyphs of the names' characters put together, with the layout tables of a family that is not cut | `27280bfd61ad88c434429a7b38a4989c2ad8ee6cbb407ab035a50a6ef6012a90` |

What each one is used for:

- **Cardenio Modern Bold**: the title, card names, numbers and headings, for the Latin alphabet.
  The font's own name table gives its licence as Creative Commons Attribution 4.0
  (https://creativecommons.org/licenses/by/4.0/); the credit in the site footer is the attribution.
- **Amatic SC Bold**: the fallback for the same text in letters Cardenio Modern does not have,
  mainly Cyrillic (Ukrainian). It replaces Silici Strong, whose licence could not be established.
- **Yellowtail**: the scientific names on bird and hummingbird cards. It replaces Thirsty Rough
  Light, a commercial font whose licence does not allow publishing the file here.
- **Jost**: the running text: notes and rulings in the card dialogs, the text of bonus cards,
  the species links and the footer. Jost has no Є І Ї є і ї; the two `jost-ukrainian` files
  hold those six letters, made from Jost's own glyphs (see "The six Ukrainian letters of Jost"
  below).
- **Open Sans**, condensed to width 75: the power text and the flavour text on bird cards.
- **Pangolin**: the card counts, the labels of the search form and the names of bonus cards.
- **Material Icons**: the icons in the search form, on the close button of a card's dialog and
  beside a ruling.
  The file holds only those icons; see "The icon font" below.
- **Bird Side Signs A, B and C**: eight signs in the part about the bird at the end of some birds'
  pages, which none of the fonts above holds: the old books' marks for female and male, an arrow
  and a square, a fraction, and three Greek letters with a breathing and an accent. See "The signs
  of the bird pages" below.
- **Noto Sans JP**: the Japanese text of a page that is in Japanese, at the weight of the text
  around it, and a Japanese name where a Latin one stands in Cardenio Modern, at weight 700. Only
  a page in Japanese asks for the file. See "The fonts of other scripts" below.
- **Noto Sans KR**: the Korean text of a page that is in Korean, in the same two ways. Only a page
  in Korean asks for the file.
- **Noto Sans SC**: the Chinese text of a page that is in Chinese in simplified characters, in the
  same two ways. Only such a page asks for the file.
- **Noto Sans TC**: the Chinese text of a page that is in Chinese in traditional characters, in the
  same two ways. Only such a page asks for the file.
- **Site Language Names**: a language's own name in the language picker and in the line that
  offers a language, where the name is written in a script that has a font here. See the same
  section.

## Jost, Open Sans, Pangolin and Material Icons

These four used to be loaded from Google Fonts. They are the same fonts in the versions Google
served on 3 December 2026 (Jost v20, Open Sans v44, Pangolin v12, Material Icons v145), taken from
npm packages, each of which carries the licence text that is copied here:

| Package | Version | Licence file in the package | SHA-256 of the package tarball |
|---|---|---|---|
| `@fontsource-variable/jost` | 5.3.0 | `LICENSE` (OFL-1.1), here `Jost-OFL.txt` | `82991d31e672bee51565e187d2f5634061978dcc612395bad778b3df3c67f21a` |
| `@fontsource-variable/open-sans` | 5.3.0 | `LICENSE` (OFL-1.1), here `OpenSans-OFL.txt` | `8f4c371d85381ef59af7ce93db9e0687fc7418409d366f6cace8f5d53c81711f` |
| `@fontsource/pangolin` | 5.3.0 | `LICENSE` (OFL-1.1), here `Pangolin-OFL.txt` | `0b7bd4f9ad33a18fc9de29e28dfb23fc4281635cc153df856443106c94f0e0b3` |
| `material-icons` | 1.13.14 | `LICENSE` (Apache-2.0), here `MaterialIcons-LICENSE.txt` | `31196d01fc9f0615eb35bd0c51a40a2248351268432c5939fe8a2ebee21aa599` |

The files are copied into the repository, not installed as dependencies: the fonts that ship are
then the files this table lists, an update of a package cannot change them unseen, and the
licence test reads what is served.

`src/_fonts.scss` declares them with the rules of Google's own stylesheet: one file per subset,
each with Google's `unicode-range`, so a browser downloads only the subsets whose characters a
page sets. Jost has three subsets (latin, latin-ext, cyrillic), Pangolin five (those and
vietnamese, cyrillic-ext), Open Sans ten (those five and greek, greek-ext, hebrew, math, symbols).
Jost has a fourth here, `ukrainian`, which is the site's own and not Google's.
Jost and Pangolin have no Greek letter, and neither has Cardenio Modern: each of the three has a face
more, for Google's `greek` range, which is Open Sans' Greek file of that style (no file is added;
the head of `src/_fonts.scss` says how the face is declared).
The ranges are Google's, read from the production build of the site as it was. For three subsets
(latin-ext, math, symbols) Google's range is a few code points wider than the range in the
package's own stylesheet, which is why the packages' stylesheets are not used.

- **Jost, Pangolin**: the packages' files, unchanged. Nine of the eleven are files the site's
  pages requested from Google in one of its twelve languages, and those nine are byte for byte
  what Google served. (The two `jost-ukrainian` files are not package files; they are described in
  their own section below.)
- **Material Icons** comes from `material-icons`, not from `@fontsource/material-icons`: the file
  is the same in both, but the Fontsource package labels it OFL-1.1, and the font is published
  under the Apache License 2.0, which is the licence `material-icons` carries. The package's
  file is byte for byte what Google served. The file here is made from it and holds only the
  icons the site uses; see "The icon font" below.
- **Open Sans**: Google serves this family at width 75 as static files, made from the variable
  font. No package has those: the packages carry width 100, or the variable font with both its
  axes, which is 83 kB for Latin where the static file is 19 kB. So the twenty files here are
  made from the package's variable files with fontTools, pinned at width 75 and weight 400 (the
  licence allows modified versions, and reserves no font name). Four of them are files the
  site's pages requested from Google; compared with what Google served, their outlines, metrics,
  character maps and hinting are byte for byte the same and their layout tables hold the same
  rules. Only the `name` table (the instance is named Open Sans Condensed) and the checksum and
  date in `head` differ.

## The signs of the bird pages

The three `bird-side-signs` files come with the pages about the birds themselves and are not made
here. Each holds a few signs taken from an open font, their outlines untouched, and nothing else:
`a` from Source Code Pro Light, `b` from Cantarell Light, `c` from Cantarell Regular. Both fonts
are under the SIL Open Font License 1.1, and `SourceCodePro-OFL.txt` and `Cantarell-OFL.txt` are
the texts the two fonts came with. Source Code Pro's licence reserves the name "Source", so the
made files carry names of their own, and each says in its name table what it was made from.
`scripts/bird-side/build/tools/fonts/README.md` has which file of which package each was made
from, with its SHA-256, why these fonts were chosen, and the script that makes them again.

`scripts/bird-side/take-in.py` writes the three files and the two licence texts into this folder
from a hand-over of the pages, and nothing else changes them. A hand-over that brings another file
changes its bytes here, and `test/fonts.test.mjs` then fails on the row above until the row has the
new file's SHA-256. `src/app/bird-side/bird-side.component.scss` declares them, each for the range
of exactly its own signs, so a page without such a sign downloads none of them.

## How the files were made

`CardenioModern-Bold.otf` is the designer's file, unchanged. Amatic SC and Yellowtail come from the
sources above, subset to Latin (and Cyrillic for Amatic SC) and converted to WOFF2 with
[fontTools](https://github.com/fonttools/fonttools). The name table, which carries the copyright
and licence notice, is kept whole.

```sh
LATIN="U+0020-007E,U+00A0-017F,U+0218-021B,U+02C6,U+02DA,U+02DC,U+1E9E,U+2013-2014,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2039-203A,U+2044,U+20AC,U+2116,U+2122,U+2212"
pyftsubset AmaticSC-Bold.ttf --flavor=woff2 --layout-features='*' --name-IDs='*' --name-languages='*' \
  --notdef-outline --output-file=AmaticSC-Bold.woff2 --unicodes="$LATIN,U+0400-045F,U+0490-0491"
pyftsubset Yellowtail-Regular.ttf --flavor=woff2 --layout-features='*' --name-IDs='*' --name-languages='*' \
  --notdef-outline --output-file=Yellowtail-Regular.woff2 --unicodes="$LATIN"
```

Jost, Pangolin and Open Sans, in an empty folder, with fontTools 4.69.1 and brotli 1.2.1. Run
again, this gives the same 31 files byte for byte:

```sh
for p in @fontsource-variable/jost@5.3.0 @fontsource-variable/open-sans@5.3.0 @fontsource/pangolin@5.3.0; do
  mkdir -p "pkg/$p" && tar -xzf "$(npm pack --silent "$p")" -C "pkg/$p"
done
cp pkg/@fontsource-variable/jost@5.3.0/package/files/*.woff2 .
cp pkg/@fontsource/pangolin@5.3.0/package/files/*.woff2 .
for f in pkg/@fontsource-variable/open-sans@5.3.0/package/files/open-sans-*-wdth-*.woff2; do
  fonttools varLib.instancer "$f" wdth=75 wght=400 --update-name-table --no-overlap-flag --no-recalc-timestamp \
    -o "$(basename "$f" | sed 's/-wdth-/-wdth75-400-/')"
done
```

When Google publishes a new version of one of these fonts, nothing here changes by itself. To
take it, repeat the steps with the newer package, and compare the subsets and `unicode-range`s of
the package's stylesheet with `src/_fonts.scss`.

## The six Ukrainian letters of Jost

Jost 3.710 has the Russian alphabet, but not the letters Ukrainian adds to it that the site's
text uses: Є І Ї є і ї. In Ukrainian text set in Jost, a browser took those six from a font of
the visitor's system, so words had letters of another shape and weight in the middle. The two
`jost-ukrainian` files hold exactly those six letters, in Jost's own shapes, with Jost's weight
axis.

**No outline in them was drawn anew.** A script copies or turns outlines that are in Jost: it
reads Jost's own files, takes six of their glyphs and writes them out under the six code points,
four as they stand and two turned half a turn. The script holds no outline of its own, so every
point of the six letters is a point of a Jost glyph, where Jost has it or turned:

- **І і Ї ї** are Jost's Latin I i Ï ï, unchanged: the same outlines, widths and variations.
- **Є є** are Jost's Э э turned half a turn: the whole letter, bowl and bar, in every master of
  the weight axis. No outline is drawn anew and no point is rounded. The letter turns about the
  middle of its height, keeps the width Jost gave Э э, and stands so that its round side is
  where the round side of Jost's С с is.
  - Up to the regular weight this is Jost's С с with a bar: there Jost's Э is its С turned half
    a turn, to within 3 thousandths of the font size, with a bar added.
  - In the heavier weights it is not. Jost thins and opens the bowl of Э to make room for the
    bar, by up to 32 thousandths at weight 900, and Є є have that bowl. С с with the same bar
    would close up: at weight 900 the bar would be thicker than the opening it stands in.
  - є is as wide as э, which is not always as wide as с. Below the regular weight э is a little
    wider (4 thousandths at weight 300, 10 at weight 100), and in the italic above it too (up to
    3 thousandths, at weight 900).
- **One thing is added**: a kerning pair for two Ї and for two ї in a row. The dots of Jost's ï
  reach past the letter's own width, which no Latin word notices; in «її» (her, its) the two
  inner dots would run into one. The pair sets them about a third as far apart as the two dots
  of one ї.
- **«ії» is left as Jost spaces i and ï.** At the weights the site sets Jost in, 300 and 400,
  the dot of і stands 38 to 66 thousandths from the first dot of ї, which is more than the pair
  gives «її». From weight 600 up the two dots touch. Nothing on the site is that heavy; text
  that is would want a pair here too.

`src/_fonts.scss` declares the two files as faces of Jost under a `unicode-range` of only those
six code points (`U+0404, U+0406-0407, U+0454, U+0456-0457`), so a page in another language
never asks for them. The letters of a word then come from two files, and a browser does not
kern across files. For І і Ї ї nothing is lost: Jost has no kerning pair for I, i, Ï or ï. Є and
є do without pairs of the kind Jost has for С and с, the letters nearest to them in shape (Тс,
Гс, Ус and others, 15 to 100 thousandths of the font size).

This is a modified version of the font. The licence (OFL-1.1, `Jost-OFL.txt`) allows that, on
the conditions that the copyright notice and the licence stay with the files, that they are
not given another licence, and that a reserved font name is not used; Jost reserves none. The
files keep the copyright notice and the licence address in their name table, and are named
"Jost Ukrainian Letters" there, with a description of what was changed, so that nobody takes
them for the designer's own files.

They are made by [scripts/fonts/jost-ukrainian.py](../../../scripts/fonts/jost-ukrainian.py)
from the same package files as above. In an empty folder, with fontTools 4.69.1 and brotli
1.2.1, this gives the same two files byte for byte:

```sh
mkdir -p pkg && tar -xzf "$(npm pack --silent @fontsource-variable/jost@5.3.0)" -C pkg
python3 <the repository>/scripts/fonts/jost-ukrainian.py pkg/package/files .
```

The first command needs the package registry. With `--offline`, `npm pack` takes the package
from npm's local cache instead, when it is there.

If a later Jost has these letters itself, drop the two files and their two rules: the rules
stand before the `cyrillic` ones so that the designer's own letters would already be the ones
drawn, and `test/jost-ukrainian.test.mjs` fails as soon as another Jost file has a glyph for one
of them.

## The fonts of other scripts

Jost, Open Sans and Pangolin hold, between them, Latin, Cyrillic and Greek letters. Text in any
other script used to be left to whatever font the visitor's device has, which is another font on
every device and on some devices none. A language in such a script has a family of its own here,
taken from an npm package like the fonts above, and a page asks for the family's file only when
the page is in that language. Japanese is the first, with Noto Sans JP. Korean has Noto Sans KR,
Chinese in simplified characters Noto Sans SC and Chinese in traditional characters Noto Sans TC.
Thai has Noto Sans Thai and Hindi Noto Sans Devanagari.

| Package | Version | Licence file in the package | SHA-256 of the package tarball |
|---|---|---|---|
| `@fontsource-variable/noto-sans-jp` | 5.3.2 | `LICENSE` (OFL-1.1), here `NotoSansJP-OFL.txt` | `6086940bc1064b0359e8ffaa9d5d4dac0391c04597a4dd1a43bb90f935d7046a` |
| `@fontsource-variable/noto-sans-kr` | 5.3.1 | `LICENSE` (OFL-1.1), here `NotoSansKR-OFL.txt` | `9bbb1134818e567b21024f0bf842b53a9419de67608febbf18b23072385c8bfa` |
| `@fontsource-variable/noto-sans-sc` | 5.3.1 | `LICENSE` (OFL-1.1), here `NotoSansSC-OFL.txt` | `95a11c5bbacd9995d94fc8cf964ee687307aacf20957ca6a4a16077519388163` |
| `@fontsource-variable/noto-sans-tc` | 5.3.1 | `LICENSE` (OFL-1.1), here `NotoSansTC-OFL.txt` | `8b71fb2cedb863e26379ee441c9d3ee56bbbbb4b4d2d508df23f54ab164dbf6d` |
| `@fontsource-variable/noto-sans-thai` | 5.3.0 | `LICENSE` (OFL-1.1), here `NotoSansThai-OFL.txt` | `9b3fb4ac74ddc4ec1064a606735dba08bc639450869e08a08a0115bfba964705` |
| `@fontsource-variable/noto-sans-devanagari` | 5.3.0 | `LICENSE` (OFL-1.1), here `NotoSansDevanagari-OFL.txt` | `b5e77b55d96a5918e559193773490a7a5dd0e512e6354c93103a058ff8996ac0` |

**The record** is `scripts/fonts/script-faces.json`, one entry a family. The two scripts that make
the files read it, and `test/fonts.test.mjs` holds `src/_fonts.scss` and the files to it.

| Field | What it says |
|---|---|
| `family` | the family's name: in the rules of `src/_fonts.scss` and in the file's own name table |
| `languages` | the codes, as `i18n/languages.json` has them, of the languages whose pages are set in it |
| `file` | the file in this folder |
| `package`, `version` | the npm package the glyphs come from |
| `from` | which files of the package's folder `files` are read |
| `cut` | `true`: the file holds the characters of its languages' own texts and the letters that are typed, and no others. `false`: the file is the package's one file for the script, with every letter and its layout tables |
| `typed` | for a family that is cut: the letters a visitor types the language in, which the file holds whole, whether a text has them or not (Japanese: every hiragana, every katakana and the mark of a long vowel; Korean: the 51 letters a syllable is put together from; Chinese in simplified characters: none, it is typed in Latin letters; Chinese in traditional characters: the 37 letters of Zhuyin) |
| `range` | the `unicode-range` of the family's rules: the part of Unicode this family draws on the site |
| `line` | for a family that is not cut: how much taller a line of a card's fitted texts is in its languages, in em of the text's own size (`"0.18em"`). The family's `:lang()` rule sets `--script-line` to it |
| `names` | the font of the languages' names: its family, its file and its licence text |

**A family that is cut.** A font for Japanese, Chinese or Korean has tens of thousands of
characters. The package serves Noto Sans JP in 124 files, 120 of them numbered parts of the
family's characters, so that a browser fetches the parts a page's text touches; the characters
of the site's file touch 45 of them, 1,029,984 bytes. So the site's file is cut to the texts instead:
it holds every character above U+007F of `src/assets/data/i18n/ja.json`, of
`src/assets/data/species/ja.json` and of the language's name in `i18n/languages.json` that lies
in the family's range, each glyph taken from the part of the package that has it. Where a
language has a rulings file (`src/assets/data/rulings/<code>.json`), the file holds that file's
characters too: a ruling is shown in the language on a card's page and in the list, and the
Korean rulings have syllables that no other Korean text of the site has.

Beside those it holds the letters a visitor types, whole (`typed` in the record): every hiragana,
every katakana and the mark of a long vowel. The search field and the rules question box of a
page in Japanese are set in the family, and so is what the page says back of a search. A Japanese
word is typed in kana before it is turned into anything else, and with the texts' characters
alone the file had 52 of the 86 hiragana and 76 of the 90 katakana: one typed word was then drawn
by two fonts, the family's and the device's. A typed kanji that no text of the site has is still
drawn by the device's font. On 11 December 2026 the file was 458 characters, 410 of the texts
and 48 more that are typed, in 106,336 bytes.

Korean goes the same way. The package serves Noto Sans KR in 124 files as well, and the
characters of the site's file touch 43 of them, 1,019,924 bytes. A Korean syllable is one character
that a keyboard puts together from two or three letters, and until the syllable is whole the text
box shows the letters themselves. So `typed` is the 51 letters of today's Korean (U+3131 to
U+3163), which no text of the site has, and not the 11,172 syllables they make, which would be
a file of about a megabyte: a typed syllable that no text of the site has is drawn by the
device's font, as a typed kanji is. On 18 December 2026 the file was 968 characters, 917 of the
texts and 51 that are typed, in 109,208 bytes.

Chinese in simplified characters is cut the same way and has no `typed` letters: it is typed in
Latin letters, which the site's Latin faces draw. The package serves Noto Sans SC in 101 files,
and the characters of the site's file touch 67 of them, 3,484,928 bytes. On 18 December 2026 the
file was 1,828 characters in 469,984 bytes. Seven letters of the texts are in no file of the
package (䳍 䳭 䴓 䴕 䴘 䴙 鴗, in the names of six birds and in nine flavour texts): the language's
line of `test/languages-today.json` names them, and they are left to a font of the device ("A
letter that no file of the package has", below).

Chinese in traditional characters is typed in Latin letters as well, and also in Zhuyin, whose
letters a keyboard shows while a character's sound is typed. So `typed` is the 37 letters of
Zhuyin (U+3105 to U+3129), and the family's range has their block. The marks of the tones that
are typed beside them are no letters of that range: the Latin faces draw the one they have, and
the device the others. The package serves Noto Sans TC in 108 files, and the characters of the
site's file touch 72 of them, 3,441,892 bytes. On 18 December 2026 the file was 1,873 characters,
1,836 of the texts and the 37 that are typed, in 540,620 bytes. Five letters of the texts are in
no file of the package (䳍 䳭 鳾 and two letters of the simplified form, 红 and 鹮): the
language's line names them, and they are left to a font of the device.

`scripts/fonts/script-subset.py` makes the file. It draws nothing: every outline, every width and
how both vary with the weight are the package's, and the script compares each glyph it wrote with
the package's at the weights 400, 550 and 700 before it writes the file. What it changes:

- The weight axis is limited to 400 to 700, the weights the site sets text in. (A text at weight
  300 is drawn at 400.)
- Of the layout tables it keeps the kerning and the half widths of punctuation marks that stand
  side by side (`kern` and `halt`, and `chws` where a family has it) of the part that gives the
  most characters, which for Japanese is the part with nearly all the kana. A part of the package has the layout tables of
  its own characters only, so the pairs between the characters of two parts are in no file of the
  package either. The substitutions and the tables for text that is set downwards are left out:
  the site sets no text downwards.
- The file's name table keeps the copyright notice and the address of the licence, and says in its
  description what was done. The licence allows modified versions; it reserves the font name
  "Source", which the family's name does not hold.

**A family that is not cut** (`"cut": false`, for a script of some hundred letters) is the
package's one file for the script with the weight axis limited in the same way and nothing else
changed: a script that joins or stacks its letters cannot be set without its layout tables, and a
cut would take the glyphs that those tables put in a letter's place. For such a family
`script-subset.py` stops where the file it made does not map exactly the characters of the
package's file, where its layout tables are not the package's, and where a glyph is drawn another
way at one of the three weights. Its file holds a space and a few signs outside the family's
range, which the site's own faces draw before it; `test/fonts.test.mjs` fails on anything else
there. A letter that such a file lacks is one its package lacks: no run of a script brings it,
the gate says so, and the letter is named in the language's line or the family is taken from
another package.

Thai's family is the first of that kind. The package has two files for the script, one with a
weight axis and one with a width axis beside it; the site's file is the first,
`noto-sans-thai-thai-wght-normal.woff2`, with its weights limited to 400 to 700: 99 characters
and 130 glyphs in 15,636 bytes. Its `range` is the Thai block, the joiners and the space of no
width, the dotted circle that a mark without a letter stands on, and the three signs that the
package's own stylesheet gives the file beside them. Its `line` is `0.18em`.

Hindi's family is Noto Sans Devanagari, made the same way from
`noto-sans-devanagari-devanagari-wght-normal.woff2`: 231 characters and 769 glyphs in 85,292
bytes. The glyphs beyond the characters are the joined and reordered forms that the layout tables
put in a letter's place. Its `range` is the Devanagari block and the blocks of its Vedic and
extended signs, the joiners and the space of no width, the dotted circle and the rupee's sign.
Its `line` is `0.16em`.

```sh
# in an empty folder, with the fontTools and brotli that scripts/requirements.txt pins
mkdir pkg && tar -xzf "$(npm pack --silent @fontsource-variable/noto-sans-jp@5.3.2)" -C pkg
scripts/fonts/script-subset.py ja pkg/package/files        # writes the file and its SHA-256 into the table above
# the same for each family, each package in a folder of its own:
mkdir kr && tar -xzf "$(npm pack --silent @fontsource-variable/noto-sans-kr@5.3.1)" -C kr
scripts/fonts/script-subset.py ko kr/package/files
mkdir sc && tar -xzf "$(npm pack --silent @fontsource-variable/noto-sans-sc@5.3.1)" -C sc
scripts/fonts/script-subset.py zh-Hans sc/package/files
mkdir tc && tar -xzf "$(npm pack --silent @fontsource-variable/noto-sans-tc@5.3.1)" -C tc
scripts/fonts/script-subset.py zh-Hant tc/package/files
mkdir thai && tar -xzf "$(npm pack --silent @fontsource-variable/noto-sans-thai@5.3.0)" -C thai
scripts/fonts/script-subset.py th thai/package/files
mkdir deva && tar -xzf "$(npm pack --silent @fontsource-variable/noto-sans-devanagari@5.3.0)" -C deva
scripts/fonts/script-subset.py hi deva/package/files
# the font of the languages' names, below: the folder of every family that gives it a character
scripts/fonts/language-names.py pkg/package/files kr/package/files sc/package/files tc/package/files thai/package/files deva/package/files
```

Run again, each gives the same file byte for byte, and with `--check` each writes nothing and
says whether the file in the repository is the one it makes. Neither makes a request.

**A cut is made again only when the gate fails.** `test/fonts.test.mjs` reads every text of every
language, its rulings among them, and fails on a character that no font the site serves for that
language holds. It names
the character, the file the text is in and the command to run. A text that loses a character
leaves the character in the file until the file is next made; the test says so in a remark and
does not fail. One kind of character passes without a glyph: one that a row of the interface
keeps from its English text and that stands nowhere else in the language's file (the heart of
the footer's line). The English page shows it from a font of the device, and so does the page of
the language; the test says in a remark which characters those are.

**A letter that no file of the package has.** A language's texts can hold a rare letter that the
family's package cannot draw: a name of a bird that people wrote is not reworded to suit a font.
Such a letter is named in the language's line of `test/languages-today.json` (`noGlyph`, under
the family), at most ten a language. `script-subset.py` then makes the cut without it and says
which letters it left out, and a browser takes the letter from a font of the device. The script
stops at a letter that the package lacks and the line does not name. The gate fails on a named
letter that no text of the language has and on one that the family's file can draw, so a line
goes when a later version of the package has the letter: the script says so when it meets one.

**How a page comes by the font** is the second part of `src/_fonts.scss`:

- The family's rules name the one file, with the family's own name on the visitor's device before
  it (`local('Noto Sans JP')`), so that a device that has the family downloads nothing.
- A second family name, `Noto Sans JP Bold`, is the same file at weight 700 whatever weight its
  text asks for. It stands where a name is set in a title face (Cardenio Modern, Amatic SC), which
  is bold in the letters it has.
- Each has an italic rule that names the same file, so that a Japanese text inside italics is
  drawn upright and not slanted by the browser.
- `:lang(ja)` sets two custom properties, `--script-face` and `--script-name-face`, to those two
  names. Every list of families of the site's stylesheets that ends in a generic family names one
  of the two before it: `font-family: Jost, var(--script-face, sans-serif), sans-serif`. On a page
  in a language without such a family the property is not set, and the list ends as it always did.
- The file is in no list that the service worker fetches ahead. A visitor who has read the site in
  Japanese with a connection has it afterwards, like every font of a language.

**The font of the languages' names.** The language picker lists every language by its own name,
and a first visit can be offered a language in a sentence of that language. Both stand on a page
that is in another language, and must not make that page fetch a script's font. So
`site-language-names.woff2` holds the characters of every `name` and every `offer` of
`i18n/languages.json` that lie in the range of the language's family, each glyph that family's at
weight 400, and nothing else: today the three characters of 日本語, the 19 of Korean's name and of
the sentence that offers Korean, 16 of the name of Chinese in simplified characters and of its
sentence, 6 of the name of Chinese in traditional characters and of its sentence, the 31 of
Thai's name and of its sentence and the 29 of Hindi's, in 23,992 bytes. The characters of a family that is not cut come with that family's layout tables for them
and with the glyphs those tables put in a character's place, or the name of a language that joins
its letters would be another word there. The font keeps the lines of its first family: fonts that
are put together take the highest ascent and the lowest descent of them all, and a family with
tall marks would otherwise make every row taller that holds a name.
`scripts/fonts/language-names.py` makes it, writes `SiteLanguageNames-OFL.txt`, which names every
family a glyph came from with its copyright notice, as the font's own name table does, and prints
the `unicode-range` its rule has to have. The picker's rows, its button and the line that offers a
language name this font in their own lists of families and never the two properties.

### A new script's first language

What a change that brings the first language of a script adds, in this order:

1. One `npm pack` of the family's package, unpacked by hand as above; no script fetches a font.
1. An entry in `scripts/fonts/script-faces.json` for the family, with the language's code.
1. A row in the table of files at the top of this file for the family's file, with any 64 hex digits as its SHA-256, and a row in the table of packages of this section.
1. The licence text of the package, in this folder, under a name that ends in `.txt`.
1. One run of `scripts/fonts/script-subset.py <code> <the package's files>`, which writes the file and its SHA-256.
1. In the second part of `src/_fonts.scss`: the family's face, which is the four rules that Noto Sans JP has, and one `:lang()` rule that sets `--script-face` and `--script-name-face`, and `--script-line` where the record says `line`.
1. One run of `scripts/fonts/language-names.py` with the folders of every family of the record, and the `unicode-range` it prints in the rule of `Site Language Names`.

A second language of a script that has a family adds its code to the family's `languages` and to the `:lang()` rule, and for a family that is cut one run of the script.

`npm run test:data` says what is missing, each time with the place:
a character of a text without a glyph, with the command to run;
a family of the record that `src/_fonts.scss` does not declare as the record says, or does not tie to its languages;
a list of families in a stylesheet that ends in a generic family without the property before it;
a file without its row, its licence text or its SHA-256;
a script's font in a list that the service worker fetches ahead;
and more than 5 MB of font files in the tree.
`e2e/script-fonts.spec.ts` holds in a browser which font files a page asks for and which font drew a text.

### A script that joins or stacks its letters

Such a script's family is not cut, and three things are added to the steps above.

1. The record's entry says `"cut": false`, names the package's one file for the script under `from`, and has no `typed`: the file holds every letter.
   Its `range` is the script's block and what else of the file's characters no text family of the site draws.
1. The record's entry says `line`: how much taller a line of a card's fitted texts has to be.
   A card sets those texts in lines as tall as their letters and one pixel, which is too tight for marks that stand over and under the letters.
   The texts that are fitted to their box add `var(--script-line, 0px)` to their line (a bird's power text; a bonus card's name, condition, scoring lines, explanation and share of cards), and the fit makes a text smaller where its box does not hold the taller lines.
   **Measure it by ink, not by boxes**: draw every card in the language and look, cluster by cluster, for a mark of one line that stands in the ink of the next and for a mark that a box cuts.
   A line's box says nothing of a mark that reaches out of it.
   The number is the least that leaves no such pair in the fitted texts.
   A text that is not fitted keeps its line.
1. The font of the names takes the family's layout tables for its characters by itself; look at the language's name and at the sentence that offers it in the open picker and in the line of a first visit beside the same words in the family's own file.

`npm run test:data` says what is missing here too:
a family that is not cut without `line`, or a `:lang()` rule whose `--script-line` is not the record's;
a file of such a family that holds, outside its range, something that no text family draws;
a font of the names without the layout tables of such a family;
a fitted text of a card that does not add the property to its line, and a use of the property anywhere else.
`e2e/script-fonts.spec.ts` holds in a browser that the name and the offer are drawn by the font of the names as the family's own file draws them, and that a line of a power text is taller by what the record says.

## The icon font

`material-icons.woff2` is a made file. The package's file holds 2,189 icons in 128,352 bytes,
and every visitor downloaded all of it for the few icons the site draws. The file here holds
those icons and nothing else.

The font is published under the Apache License 2.0, which asks that a changed file says it was
changed. **This file is changed from the package's file**: every icon that is not in the list
below was removed, together with the names and the code points (U+E000 and up) that called the
icons. What is kept is copied as it was: the outlines, sizes and spacing of the listed icons,
and the rule that turns each of their names into the icon. So each icon is drawn exactly as the
package's file draws it. The file is served without this README, so it says the same about
itself in its name table (the description, the licence and the licence's address).

The icons in the file: `cancel`, `close`, `filter_alt`, `gavel`, `help_outline`, `info_outline`, `palette`.

They are listed, one name per line, in `material-icons.list`, and the file is made from that
list. A page draws an icon by writing its name (`<mat-icon>close</mat-icon>`). A name the file
does not have is not drawn as an icon: the visitor sees its letters, or gaps. So
`test/icon-font.test.mjs` fails when a template asks for an icon that is not in the list, when a
listed icon is no longer used, and when the file does not hold exactly the list; and
`e2e/icons.spec.ts` checks in a browser that each listed icon is drawn as one glyph of this font.
The first of those reads an icon from the text of a `<mat-icon>` (also one that closes itself,
`<mat-icon ... />`), from its `fontIcon`, and from an element with a plain
`class="material-icons"`. Anything else that reaches the font (the class put on at run time, the
family named in a style or a stylesheet) it reports, because it cannot tell which icon that
draws. So write an icon as `<mat-icon>name</mat-icon>`.

To add an icon, add its name to `material-icons.list` (the names are the ones in the package's
`index.d.ts`) and make the file again, with fontTools 4.69.1 and brotli 1.2.1 as above
(`scripts/requirements.txt` pins them, and the script refuses other versions):

```sh
dir=$(mktemp -d) && (cd "$dir" && tar -xzf "$(npm pack --silent material-icons@1.13.14)")
scripts/fonts/subset-material-icons.py "$dir/package/iconfont/material-icons.woff2"
```

The first line fetches the package into a temporary folder, so that nothing is left in the
repository; run both from the repository's root. Run again, this gives the same file byte for
byte. The script checks that it was given the
package's file, writes `material-icons.woff2`, and puts the file's SHA-256 into the table above
and the icons' names into the line above. With `--check` it writes nothing and says whether the
file here is the one it would make.

The file keeps its address when its content changes, and GitHub Pages lets a browser keep a file
for ten minutes. So for up to ten minutes after a deploy that adds an icon, a browser that
loaded the site just before it, and runs without the service worker, can show the new icon's
name in letters. The service worker fetches a file again when its content is not the one the
new version lists, so its visitors get the new font together with the new pages.
