# Contributing to supporting other languages

If you own the game in another language that is not fully translated (or you have found a typo) and want to contribute, I'd really appreciate that. To make the whole process the easiest, please follow the next steps.

* If the language is already partially translated, simply download the corresponding file from above. If not, copy the file [`template.xlsx`](template.xlsx) and name it according to the respective [ISO 639-1 2-letter language code](https://en.wikipedia.org/wiki/List_of_ISO_639-1_codes) (e.g. for German it would be `de.xlsx`) and save it in this folder. The code is the language's, not the country's: Danish is `da.xlsx`, not `dk.xlsx`, and Japanese is `ja.xlsx`, not `jp.xlsx`. It is the code a browser knows the language by, so it is also what the site tells a screen reader the text is in and what the cards are sorted by.

* The site's languages are listed in [`languages.json`](languages.json): the code, the language's own name as the site's select shows it, its English name and the direction it is written in. A new language needs a line there as well as its file, and a flag picture named after the same code in `src/assets/icons/i18n`.

* Every file has a row for every card in the game, including the promo packs and the hummingbirds, so there is nothing to copy over from the template — find the bird you want by its English name and fill in the row. Blank rows are simply shown in English, so translating any subset is fine; work through as much or as little as you like. If a new expansion has come out and you cannot find its birds, open an issue and I will refresh the files.

* Fill the necessary information in the file. Do not change the `id`, `English name`, `Scientific name` or `Expansion` columns — those are there to tell you which row is which bird, and are rewritten from the card data. The file consists of 5 sheets, of which `Birds`, `Bonuses`, `Other` and `Parameters` are the ones the site reads. `Goals` is not used by the site yet, so filling it in is optional.

* **Pay attention to the following format.** Specify icons in card descriptions using their name inside of square brackets.

E.g. for American Bittern (*Botaurus lentiginosus*), the power text in English looks like this: `Player(s) with the fewest [wetland] birds: draw 1 [card].`

Below you find the table of all needed icons and their codes.

| Icon | Code |
| ----------- | ----------- |
| ![automa](../src/assets/icons/png/automa.png) | [automa] |
| ![bee](../src/assets/icons/png/bee.png) | [bee] |
| ![bird](../src/assets/icons/png/bird.png) | [bird] |
| ![bowl](../src/assets/icons/png/bowl.png) | [bowl] |
| ![brilliant](../src/assets/icons/png/brilliant.png) | [brilliant] |
| ![card](../src/assets/icons/png/card.png) | [card] |
| ![cavity](../src/assets/icons/png/cavity.png) | [cavity] |
| ![die](../src/assets/icons/png/die.png) | [die] |
| ![egg](../src/assets/icons/png/egg.png) | [egg] |
| ![emerald](../src/assets/icons/png/emerald.png) | [emerald] |
| ![fish](../src/assets/icons/png/fish.png) | [fish] |
| ![flocking](../src/assets/icons/png/flocking.png) | [flocking] |
| ![forest](../src/assets/icons/png/forest.png) | [forest] |
| ![fruit](../src/assets/icons/png/fruit.png) | [fruit] |
| ![grassland](../src/assets/icons/png/grassland.png) | [grassland] |
| ![ground](../src/assets/icons/png/ground.png) | [ground] |
| ![invertebrate](../src/assets/icons/png/invertebrate.png) | [invertebrate] |
| ![mango](../src/assets/icons/png/mango.png) | [mango] |
| ![nectar](../src/assets/icons/png/nectar.png) | [nectar] |
| ![platform](../src/assets/icons/png/platform.png) | [platform] |
| ![point](../src/assets/icons/png/point.png) | [point] |
| ![predator](../src/assets/icons/png/predator.png) | [predator] |
| ![rodent](../src/assets/icons/png/rodent.png) | [rodent] |
| ![seed](../src/assets/icons/png/seed.png) | [seed] |
| ![star](../src/assets/icons/png/star.png) | [star] |
| ![topaz](../src/assets/icons/png/topaz.png) | [topaz] |
| ![wetland](../src/assets/icons/png/wetland.png) | [wetland] |
| ![wild](../src/assets/icons/png/wild.png) | [wild] |

Some languages (such as Spanish) may use different wording for the bonus cards Anatomist, Cartographer, Historian, and Photographer, as translating the name would result in the percentages of qualifying cards for those bonus cards being affected, some new icons may be used to tag these cards instead.

| Icon                                              | Code |
|---------------------------------------------------| ----------- |
| ![anatomist](../src/assets/icons/png/anatomist.png)  | [anatomist] |
| ![cartographer](../src/assets/icons/png/cartographer.png) | [cartographer] |
| ![historian](../src/assets/icons/png/historian.png)    | [historian] |
| ![photographer](../src/assets/icons/png/photographer.png) | [photographer] |

Write a code exactly as the table, or the English text of the same card, has it, with both its brackets. The site draws whatever name stands between the brackets, so a misspelt code (`[dice]` for `[die]`) or a translated one does not show the icon: the card shows a broken picture, or the word in its brackets. Every other square bracket is printed as it is, a code's own too when its other bracket is missing (`[die`), so use square brackets only where the English text has them too. `npm run test:data`, which runs on every pull request, names each text that breaks either rule. The texts it already knows to break the second one are listed in `test/i18n-markers.test.mjs` (`KNOWN`) until their translation is corrected.


## Excel sheets

### Birds sheet
| Field | Description |
| ----------- | ----------- |
| id | Internal identificator of the bird, do not change this value |
| English name| The common name of a bird in english. It helps you to identify, which bird should be in that row  |
| Scientific name| The name of a bird in latin. It helps you to identify, which bird should be in that row  |
| Expansion| Which box the bird comes in. Also only there to help you find a row |
| Common name| Fill there the common name of a bird in a desired language |
| Power text| Fill there the ability of the bird. Leave empty if the bird has no ability |
| Flavor text| Fill there the italic sentence of trivia printed under the bird's ability |
| Note| Fill there additional information about a bird from the appendix. Leave empty if the bird has no additional info |

**Language-dependent bonus cards - applicable birds for these bonus cards may differ in your language. There are predefined values for English, please change those columns according to the rules of your language.**

| Field | Description |
| ----------- | ----------- |
| Anatomist| Type **X** if the bird is eligible for this bonus card. Leave empty otherwise|
| Cartographer| Type **X** if the bird is eligible for this bonus card. Leave empty otherwise|
| Historian| Type **X** if the bird is eligible for this bonus card. Leave empty otherwise|
| Photographer| Type **X** if the bird is eligible for this bonus card. Leave empty otherwise|

### Bonuses
| Field | Description |
| ----------- | ----------- |
| id | Internal identificator of the bird, do not change this value |
| English name| The name of a bonus card in english. It helps you to identify, which bonus card should be in that row  |
| Expansion| Which box the bonus card comes in. Also only there to help you find a row |
| Name| Fill there the title of a bonus card in a desired language |
| Condition| Main description of a bonus card following the title|
| Explanatory text| Additional explanation of bonus card condition, typically found at the bottom of the card |
| VP| Victory points scoring system. Multiple scoring systems are separated by `;`. Please, follow the format from this examples: Anatomist - `2 to 3 birds: 3[point]; 4+ birds: 7[point]`, Behaviorist - `3[point] per column` |
| Note| Additional information from the appendix |

### Other
| Field | Description |
| ----------- | ----------- |
| WHEN ACTIVATED| Add local translation of respected brown power text |
| WHEN PLAYED| Add local translation of respected white power text  |
| ONCE BETWEEN TURNS| Add local translation of respected pink power text |
| ROUND END| Add local translation of respected teal power text (European expansion)|
| GAME END| Add local translation of respected yellow power text (Oceania expansion)|
| of cards| `% of cards` is the text found at the bottom of bonus cards describing how many percent of bird cards fulfill the condition |
| Official ruling| Heading of a ruling in the rulings section that has no heading of its own |
| Applies to| Introduces the list of cards a ruling applies to |
| Show less| Collapses that list of cards once it has been expanded |
| Fan Art Pack| The name of the Wingspan Fan Art Pack, the publisher's pack of 255 alternate-art bird cards. Labels the filter for those birds and the section about a bird's Fan Art card. Use the name the pack is sold under in your language, if it has one |
| Birds with a Fan Art Pack card| Tooltip of that filter |
| Beak direction| Introduces the two beak directions below, shown when a bird's Fan Art card faces a different way from its regular card. On a card's page it is also read out to a screen reader, with `Neither`, for a bird whose beak faces neither way |
| Fan Art card| The bird's card in the Fan Art Pack |
| Regular card| The bird's card in the base game or the expansion it comes from |
| Neither| Stands in for the beak icon when a card's beak points neither left nor right |
| The beak filter uses the regular card.| Explains that the site's beak filter goes by the regular card's direction, not the Fan Art card's |
| May we count your visit?| Heading of the cookie banner a first-time visitor sees |
| If you accept, Google Analytics counts visits and which features get used. Your language and expansion settings are kept in cookies on this device either way.| The banner's explanation. Keep both halves: what accepting turns on, and that the settings are saved whatever the visitor chooses |
| Accept| The banner's button that turns analytics on |
| Decline| The banner's button that leaves analytics off. Use a word as short and as neutral as the one for `Accept`: neither choice should look like the expected one |
| Cookie settings| Link in the page footer that brings the banner back so the choice can be changed |
| Learn more about this bird| Introduces the links under the card in its detail view, to the bird's pages on eBird, All About Birds and Wikipedia |
| Wikipedia (English)| Label of the Wikipedia link when there is no article in your language and the link goes to the English one |
| The card in words| On a phone, the line on a card's page that opens and closes the row of tiles with what the card says, in the card's own symbols: its points, habitat, food cost, nest, egg limit, wingspan, beak direction and continents |
| All cards| Button at the top of a card's page that leads back to the list of cards |
| Historical plates| Name of the historical plates in the "Bird display" list, which the filter panel shows while the search text is `images`. Choosing it shows a plate from an old bird book on each bird that has one, in place of the grey silhouette |
| These pictures are plates from old bird books, all in the public domain. Open a bird to see its plate whole, with its credit under it.| First paragraph of the note that opens when the historical plates are chosen |
| {plates} of the {birds} birds have a plate. The others keep their silhouette.| Second paragraph of that note. The site puts the two numbers in: keep `{plates}` and `{birds}` exactly as they are, wherever the sentence needs them |
| Plate credits| Opens, and heads, the list of every plate with its artist, work, year, source and the ground on which it is public domain. It stands under a plate on a card's page and in the note that opens when the historical plates are chosen |
| Scan| Introduces who the scan of a plate comes from (a library or a museum for most), in the credit under a plate and in the list of all credits, where the scan's page names them: `Scan: Biodiversity Heritage Library, via Wikimedia Commons` |
| {institution}, via {source}| What follows `Scan:`. The site puts the two names in, and the second one is the link to the scan's page: keep `{institution}` and `{source}` exactly as they are, wherever the words need them |
| Source| Introduces the source of a plate in its credit, where the scan's page names nobody the scan comes from. A name with a link to the scan's page: `Source: Wikimedia Commons` |
| Also on the plate| Introduces the scientific names of other species drawn on the same plate |
| The plate may face the other way than the printed card. The beak icon shows the printed direction.| Last line of the credit under a plate on a bird's page. A plate is shown as it was drawn, so the bird on it may face left where the printed card's bird faces right |
| The bird pictures are plates from old bird books, all in the public domain. Each was cut to the card from a scan and is otherwise shown as it was drawn.| First paragraph of the list of all credits |
| The scans are files of Wikimedia Commons or pages of books at the Internet Archive. Where the page of a file names the library, museum or other holder that the scan comes from, the credit names it; for a book at the Internet Archive it is the library that the record of the book there names as its contributor. The repository of this site lists every file with its address and its checksum, as it was fetched on 4 or 5 December 2026 by a program that names itself to the server.| Second paragraph of the list of all credits: where the scans come from and how they were fetched |
| A plate is held back, and its bird keeps its silhouette, where the file was changed after the scan was made, where the file carries a recent copyright notice, where its page states a licence that this site cannot credit yet, where its page says that the plate shows another bird, or where cutting the plate to the card loses a pale bird with the paper. Plates from books at the Internet Archive whose bird stands in a painted scene are held back for now.| Third paragraph of the list of all credits: why some birds have no plate although one was found |
| Public domain: the artist died more than 100 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits. The site adds the name and year of death of the artist who died last after it: `(Edward Lear, 1888)` |
| Public domain: made before 1870, and the source states that its artist died more than 100 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits |
| Public domain: published in the United States before 1929| A ground on which a plate is public domain, in a plate's credit and in the list of all credits |
| Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits |
| Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits: the year of the artist's death was read nowhere, and the year of printing settles it |
| The source states no rights in its record of the book.| A line after the ground of a plate, in its credit and in the list of all credits, where the plate comes from a book whose record at the source (a library's catalogue entry for the book) says nothing about rights |
| The source notes a copyright of {year} in its record of the book and says nothing else about rights.| A line after the ground of a plate, in its credit and in the list of all credits, where the plate comes from a book whose record at the source (a library's catalogue entry for the book) says nothing about rights but a copyright notice of long ago: `Copyright 1855 by John Cassin`. The site puts the year in: keep `{year}` exactly as it is, wherever the sentence needs it |
| {artist} died in {year}.| A line after the ground of a plate, in its credit and in the list of all credits, where the ground rests on a year of publication and the artist is known to have died less than 100 years ago. The site puts the name and the year in: keep `{artist}` and `{year}` exactly as they are, wherever the sentence needs them |

`Official ruling`, `Applies to` and `Show less` are not printed on a card — they label the site's own rulings section. The rulings themselves stay in English: they quote official answers, and a paraphrase of a rules answer is a different answer.

The seven Fan Art rows are not printed on a card either: they label the site's own Fan Art Pack filter and detail section. Please translate them like any other label. Only the Fan Art cards' flavour text stays in English, because the card data has it in English only.

The five cookie banner rows label the banner a first-time visitor sees and the footer link that brings it back.

The two `Learn more about this bird` and `Wikipedia (English)` rows are not printed on a card either: they label the links from a bird's detail view to its pages on eBird, All About Birds and Wikipedia. Please translate them like any other label.

The rows from `Historical plates` to `{artist} died in {year}.` belong to the historical plates: the public-domain pictures from old bird books that a visitor can choose in place of the silhouettes, the note that opens when they are chosen, the credit under a plate on a card's own page, and the list of all credits. Artists' names, book titles, years and the names of a library and of a source in a credit are not translated; only these labels and sentences are. In the row with `{plates}` and `{birds}`, keep those two words and their braces exactly as they are: the site puts the two numbers in their place, wherever your sentence has them. The same goes for `{institution}` and `{source}`, where the site puts the two names: `Biodiversity Heritage Library, via Wikimedia Commons`.

The rows from `Guess today's bird` to `Start guessing` are the page of Birdle, the site's daily puzzle (`/birdle`): the line under its name, its buttons, the sentences that say how a guess compares with the bird of the day, the results sheet and the how-to-play sheet. A few things to know when translating them:

* A word in braces, such as `{n}` in `Guess {n} of {limit}` or `{set}` in `Today's bird is from: {set}`, is filled in by the site. Keep it exactly as it is, braces included, wherever it belongs in your sentence.
* The one-word rows in small letters (`forest`, `seed`, `bowl`, `brown`, `no nest`, `any food` …) are read out by a screen reader inside a sentence like `Habitat: forest, wetland. A match.`, and the five colours are also printed on a small tile, so keep them short.
* `Habitat`, `Food`, `Nest`, `Wingspan`, `Points`, `Eggs` and `Power` head seven narrow columns. About eight letters fit on a phone.
* The puzzle is called Birdle. That is a name: it stays as it is in every language and has no row. Where a sentence holds it, as `How to play {name}` does, `{name}` stands for it.
* `Guess today's bird` is the line under the name that says what Birdle is. Please translate it plainly, as a description of what one does, and not after the name of another daily game.

Until a row is translated the site shows the English sentence, so the page works in every language from the start.

`The card in words` and `All cards` label a card's own page, which opens when a card is chosen from the list. The tiles on that page have no words of their own: they are drawn with the card's symbols.

Any row you leave blank, or leave out of the sheet entirely, falls back to the English text, so a partly filled sheet is never broken. Where the site shows such an English text inside your language, it tells a screen reader that the text is English, so that it is read out as English and not as a word of your language.

#### The rest of the site's words

The rows above are the ones with a note of their own. The sheet goes on: **every text of the site itself is a row**, so that the whole site can be read in your language and not only the cards. They are, in the sheet's order:

| Rows | Where the site shows them |
| ----------- | ----------- |
| `Created with 🖤 by {name}` to `Great Tit` | The foot of the page: who made the site, whose data and fonts it uses, and that it is not an official app |
| `Appendix entry` to `Related rulings` | The headings on a card's page, and what a screen reader says for the link to where a ruling was published |
| `smallegg` to `Birds of New Zealand / Ngā Manu o Aotearoa` | What a screen reader says for the pictures on a bird card: the eggs, the map of continents, the marks of an expansion or a promo pack |
| `Back to the question` | Button at the top of a card's page that was opened from a result of the rules question page. It leads back to the question, where `All cards` leads back to the list |
| `Compatible bonus cards` to `{points} {point} on average` | A bonus card's dialog and the row of bonus cards on a bird's page |
| `1 hint` and `{n} hints` | Birdle again: the one line of words in the text a player shares, which says how many hints were taken. The rest of that text is the name, figures, squares and the page's address |
| `{group} hummingbirds` to `{benefit} benefit` | What a screen reader says for the pictures on a hummingbird card |
| `Rules question? {action\|Find the closest rulings}` to `Rulings on the page of {card}` | The rules question page: the link to it under the search panel, what the page says it does, and what it says about the rulings it found. The rulings themselves and the three example questions stay English |
| `You just selected a hidden asset pack! 🥚` to `Many thanks in advance!` | Two small dialogs: the one about the picture packs, and the one that asks for help with the translations |
| `flocking` to `Highest food cost` | The search and the filter panel: the labels, the hints under the fields, the tooltips, and what a screen reader says for each button and slider |
| `Filter out all bonuses` to `Filter birds that can live in a specific habitat` | The counts of cards beside the search field |
| `anatomist` to `topaz` | The names of the symbols in a card's text, for a screen reader. The other symbols are rows further up (`forest`, `seed`, `fish`, `egg`, `point`), and so is `{name} icon`, the words the site puts round each name |
| `a daily Wingspan puzzle` | The words in the title of Birdle's page in the browser's tab, between the two names: `Birdle – a daily Wingspan puzzle \| Wingsearch`. The names stay as they are |

Three things to know about them:

* **A text in braces is a place, not a word.** `Toggle {pack}` is shown as `Toggle British Birds`: the site puts a name, a number or a link where the braces are. Keep each place exactly as it is written, braces and all, and put it where your language wants it: `{pack} umschalten` is as good as `Toggle {pack}`. A place with a bar in it, `Using {link|data} made by {name}`, is a link, and the words after the bar are the link's text: translate those and keep the name before the bar (`{link|Daten}`). `npm run test:data` names a translation that has lost or renamed a place.
* **Many rows are never seen, only heard.** `brown power`, `Toggle brown power`, `forest`, `no-food` and `{name} icon` are what a screen reader says for a picture or for a button that shows only a picture. Some are written the way the picture's file is named (`smallegg`, `no-food`); translate them as the plain words they stand for ("small egg", "no food").
* **A name stays a name.** People, fonts and sites (Navarog, Jost, eBird, Wikipedia, Stonemaier Games) are not rows, and neither are the names of the languages in the site's select, which each language writes its own way. The packs' and expansions' names are rows, in case the game has them in your language; leave a row blank where it does not.

The official rulings, the Fan Art cards' flavour text and the titles of the list and of a card's page in the browser's tab stay in English in every language.

#### Adding a text to the site

For whoever changes the site, not for translators. A new text of the interface is said through the site's lookup (`appWords="…"` in a template and its like; `CLAUDE.md` has the ways), and it needs its row here in the same change, or no translator is ever shown it:

1. Add the English text as a row at the end of the `Other` sheet of [`template.xlsx`](template.xlsx), exactly as the template or the code writes it, places included.
2. Run `scripts/transform/sync-i18n-sheets.py`, which copies the row into every language's workbook and touches no translation.
3. Run `scripts/transform/run.py language-to-json`, which writes the files the site reads.

`npm run test:data` fails on a text that is written into a template any other way, and on a text that has no row.

### Parameters
| Field | Description |
| ----------- | ----------- |
| Show bonus cards match symbols| Type **X** here if the bird names in your language make the Anatomist, Cartographer, Historian and Photographer bonus cards hard to judge by eye, and the site will tag each bird name with the icons of the bonus cards it qualifies for. Leave empty otherwise. Spanish is the one language that uses this |

In the case of any further uncertainties, take a look at the format used in [this spreadsheet](../scripts/transform/wingspan-card-list.xlsx) or open a GitHub issue.

## Submitting your file
If you know how to work with git, just open the pull request. If not, you can email me the file at matej.cief@gmail.com
