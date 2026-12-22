# Contributing to supporting other languages

If you own the game in another language that is not fully translated (or you have found a typo) and want to contribute, I'd really appreciate that. To make the whole process the easiest, please follow the next steps.

* If the language is already partially translated, simply download the corresponding file from above. If not, copy the file [`template.xlsx`](template.xlsx) and name it according to the respective [ISO 639-1 2-letter language code](https://en.wikipedia.org/wiki/List_of_ISO_639-1_codes) (e.g. for German it would be `de.xlsx`) and save it in this folder. The code is the language's, not the country's: Danish is `da.xlsx`, not `dk.xlsx`, and Japanese is `ja.xlsx`, not `jp.xlsx`. It is the code a browser knows the language by, so it is also what the site tells a screen reader the text is in and what the cards are sorted by.

* The site's languages are listed in [`languages.json`](languages.json): the code, the language's own name as the site's language picker shows it, its English name, the direction it is written in, and its `state`. A new language needs a line there as well as its file. It also needs its flag, `src/assets/icons/i18n/<code>.webp`: a WebP picture 80px high, like the flags beside it (they are 107 to 160px wide), named after the language's code. The picker draws it before the language's own name, on its button and in the language's row, and a test (`test/languages.test.mjs`) fails until the file is there. A language that is `listed` is in the picker with the tag "partly translated", and the site never chooses it for a visitor; one that is `shipped` is shown by itself to a visitor whose browser asks for it where the line names the publisher of the printed edition (`edition`) or who read a sample of its texts (`read`), and is offered in one sentence otherwise, which then has to stand in the line too, in the language itself (`offer`). Whether a language has shipped is the site owner's to say.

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

A few `VP` lines were not written by a translator and not read on a card: a script set their numbers to the English card's, in the words the language's other cards use for such a line. [aligned-with-english.json](aligned-with-english.json), beside the workbooks, lists each of them with the line it replaced. The first were the Photographer's in three languages: the Portuguese line said 3 and 7 points, as the English card's row did until it was corrected to the printed 3 and 6, and the German and the Lithuanian line said 4 and 7. If you have the printed card of a line that is listed there, please tell us what it prints and where you read it (the card itself, a page of the rulebook, a photo).

When a printed card has been read, take the line's entry out of `aligned-with-english.json` and write where it was read beside the line's key in `LINES` of `test/aligned-with-english.test.mjs`; `npm run test:data` fails until both are done and passes once they are, also when the line was the record's last. If the card prints another line than the workbook has, the cell is changed by a script, as `scripts/transform/align-with-english.py` changes one, the language file is made again, and a test that holds the old line (`test/data-corrections.test.mjs` holds the German and the Lithuanian Photographer's) is given the new one.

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
| Fan Art Pack| The name of the Wingspan Fan Art Pack, the publisher's pack of 255 alternate-art bird cards. It labels the filter for those birds, which the site does not show for now, so the site shows this text nowhere; the row is kept for when the filter comes back. Use the name the pack is sold under in your language, if it has one |
| Birds with a Fan Art Pack card| Tooltip of that filter. The filter is hidden for now, so the site shows this text nowhere; the row is kept for when the filter comes back |
| Beak direction| Introduces the two beak directions below, shown on a bird's page, with the card's other facts, when the bird's Fan Art card faces a different way from its regular card. On a card's page it is also read out to a screen reader, with `Neither`, for a bird whose beak faces neither way |
| Fan Art card| The bird's card in the Fan Art Pack |
| Regular card| The bird's card in the base game or the expansion it comes from |
| Neither| Stands in for the beak icon when a card's beak points neither left nor right |
| The beak filter uses the regular card.| Explains that the site's beak filter goes by the regular card's direction, not the Fan Art card's |
| Visits are counted with GoatCounter, no cookies.| One short line in the page footer, wherever the site counts visits. Keep the name GoatCounter, keep that it is visits that are counted, and keep that no cookies are used. Keep it short: the next row follows it in the same line |
| What is counted| The words of the link that follows the row above in the footer's line. It opens the part of that name in the site's README on GitHub, which is in English and says everything the site counts. Two or three words |
| Every visit is counted without cookies by GoatCounter: the site you came from and your country.| No page shows this sentence at present: it stood in the footer until the footer's line became short, and the README's part `What is counted` says it now, in English. The row stays for the day a page says it again. It says what is counted of every visit. Keep the name GoatCounter, and keep it a site and a country: no page and no person is counted |
| It also counts the kind of page you open.| No page shows this sentence at present, like the row above, which it followed once the site also counted page views. `The kind of page` is one of four: the list, a card, the rules question page, the daily puzzle. Keep it a kind of page: no address and no card is counted |
| A visit to {name}, a game's guesses and how it ends are counted too.| No page shows this sentence at present, like the two rows above, whose paragraph it ended. It says three things; keep each and add none: that the daily puzzle was opened is counted, a game's guesses are counted (by their number and by whether a guess solved the puzzle), and how a game ended is counted. Do not write `every guess` or `each guess`: the sentence says that guesses are counted and promises no more. `{name}` is where the puzzle's name, Birdle, is put, which is the same in every language: keep the place |
| No card matches| First half of the note above the cards when a search finds nothing and the closest card names are shown instead. The search text follows it in quotes |
| Showing the closest names instead.| Second half of that note |
| Learn more about this bird| Introduces the links under the card in its detail view, to the bird's pages on eBird, All About Birds and Wikipedia |
| Wikipedia (English)| Label of the Wikipedia link when there is no article in your language and the link goes to the English one |
| The card in words| On a phone, the line on a card's page that opens and closes the row of tiles with what the card says, in the card's own symbols: its points, habitat, food cost, nest, egg limit, wingspan, beak direction and continents |
| Loading…| On a card's page, the line under the card's name on the empty page while the page waits for its pictures and fonts. It shows only when the wait is longer than half a second, and is read out once to a screen reader. Keep the three dots |
| Historical plates| Name of the historical plates in the "Bird display" list of the filter panel. It is the display the site starts with: a plate from an old bird book on each bird that has one, in place of the grey silhouette. In the same list, `Silhouettes` puts the grey silhouettes back on every card |
| These pictures are plates from old bird books, all in the public domain. Open a bird to see its plate whole, with its credit under it.| First paragraph of the note about the historical plates. No page shows this note at present: it opens when a picture pack is chosen that is not the display the site starts with, and the site starts with the plates |
| {plates} of the {birds} birds have a plate. The others keep their silhouette.| Second paragraph of that note, which no page shows at present either. The site puts the two numbers in: keep `{plates}` and `{birds}` exactly as they are, wherever the sentence needs them |
| Plate credits| Opens, and heads, the list of every plate with its artist, work, year, source and the ground on which it is public domain. It stands under a plate on a card's page, at the foot of every page after the line about the painted birds (the row `The painted birds are plates from old bird books, not the game's art.`), and in the note about the historical plates |
| Edited for Wingsearch: painted scene removed.| A line of a plate's credit, right under the artist, the work and the year, under a plate on a card's page and in the list of all credits. It stands where the plate was a painted scene and the scene around the bird was left out when the plate was cut to the card. `Wingsearch` is the site's name and stays as it is |
| Scan| Introduces who the scan of a plate comes from (a library or a museum for most), in the credit under a plate and in the list of all credits, where the scan's page names them: `Scan: Biodiversity Heritage Library, via Wikimedia Commons` |
| {institution}, via {source}| What follows `Scan:`. The site puts the two names in, and the second one is the link to the scan's page: keep `{institution}` and `{source}` exactly as they are, wherever the words need them |
| Source| Introduces the source of a plate in its credit, where the scan's page names nobody the scan comes from. A name with a link to the scan's page: `Source: Wikimedia Commons` |
| Also on the plate| Introduces the scientific names of other species drawn on the same plate |
| The plate may face the other way than the printed card. The beak icon shows the printed direction.| Last line of the credit under a plate on a bird's page. A plate is never mirrored, so the bird on it may face left where the printed card's bird faces right |
| The bird pictures are plates from old bird books, all in the public domain. Each was cut to the card from a scan. On some, this site cut the plate again, took away a frame or a painted background, or softened a cut edge; the credit of such a plate says so. Where a background was taken away, a program marked the bird's outline and plain code removed the rest. Nothing was drawn, filled, repainted, recoloured or mirrored.| First paragraph of the list of all credits: what the pictures are, and what this site did to some of them after they were cut to the card. `a program` is one that marks where the bird is in a scan; it draws nothing |
| Where a credit says "painted scene removed", the bird stood in a painted scene and the scene around it was left out as the plate was cut to the card.| Second part of the first paragraph of the list of all credits, straight after the row above: what the line `Edited for Wingsearch: painted scene removed.` in a credit means: such a scene was left out when the plate was cut to the card. The words in quotation marks are the last words of that line: write them as that row's translation has them |
| The scans are files of Wikimedia Commons or pages of books at the Internet Archive. Where the page of a file names the library, museum or other holder that the scan comes from, the credit names it; for a book at the Internet Archive it is the library that the record of the book there names as its contributor. The repository of this site lists every file as it was fetched by a program that names itself to the server, with its address, the time of the request and its checksum.| Second paragraph of the list of all credits: where the scans come from and how they were fetched |
| A plate is held back, and its bird keeps its silhouette, where a bird cannot be taken out of its painted scene whole.| Last paragraph of the list of all credits: why some birds have no plate although one was found |
| Public domain: the artist died more than 100 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits. The site adds the name and year of death of the artist who died last after it: `(Edward Lear, 1888)` |
| Public domain: made before 1870, and the source states that its artist died more than 100 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits |
| Public domain: published in the United States before 1929| A ground on which a plate is public domain, in a plate's credit and in the list of all credits |
| Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits |
| Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago| A ground on which a plate is public domain, in a plate's credit and in the list of all credits: the year of the artist's death was read nowhere, and the year of printing settles it |
| The source states no rights in its record of the book.| A line after the ground of a plate, in its credit and in the list of all credits, where the plate comes from a book whose record at the source (a library's catalogue entry for the book) says nothing about rights |
| The source notes a copyright of {year} in its record of the book and says nothing else about rights.| A line after the ground of a plate, in its credit and in the list of all credits, where the plate comes from a book whose record at the source (a library's catalogue entry for the book) says nothing about rights but a copyright notice of long ago: `Copyright 1855 by John Cassin`. The site puts the year in: keep `{year}` exactly as it is, wherever the sentence needs it |
| {artist} died in {year}.| A line after the ground of a plate, in its credit and in the list of all credits, where the ground rests on a year of publication and the artist is known to have died less than 100 years ago. The site puts the name and the year in: keep `{artist}` and `{year}` exactly as they are, wherever the sentence needs them |
| The book names this bird {name}, a name that was first given to another bird.| A line after the ground of a plate, in its credit and in the list of all credits, where the plate's book gives the bird a scientific name that was first given to another bird, so that a reader who looks the name up finds the other bird. The site puts the name in: keep `{name}` and its braces. It is a scientific name and is not translated |
| Adapted (cut to the card) from a scan by {author} under {licence}.| The line of a plate whose scan is under a licence that asks for credit, in the credit under a plate and in the list of all credits: `Adapted (cut to the card) from a scan by Biodiversity Heritage Library under CC BY 2.0.` The site puts the licence's name in, which is the link to the licence's text, and the name the licence asks for: keep `{licence}` and `{author}` exactly as they are, wherever the sentence needs them |
| This cut picture is offered under the same licence.| Follows that line where the licence asks that a changed picture is offered under the same licence (a ShareAlike licence) |
| Where the page of a scan states a licence that asks for credit, the credit names the licence, with a link to its text, and whom the licence asks to be named. Such a picture is an adapted one: it was cut to the card from the scan, and nothing in it was redrawn, recoloured, flipped or retouched.| Third paragraph of the list of all credits: what the credit of a plate under a licence names, and what was done to its picture |
| Edited for Wingsearch: {what}| A line of the credit of a plate that this site edited after it was cut to the card, under a plate and in the list of all credits: `Edited for Wingsearch: background removed, edges softened`. The site puts in what was done, from the four rows after this one, with commas between them: keep `{what}` exactly as it is, wherever the line needs it. `Wingsearch` is the site's name |
| recut| What was done to an edited plate, after `Edited for Wingsearch:`: the plate was cut to the card again: from another part of its scan, with other settings of the cut, or from another scan of the same plate |
| frame removed| What was done to an edited plate, after `Edited for Wingsearch:`: a line that was drawn round the picture was taken away |
| background removed| What was done to an edited plate, after `Edited for Wingsearch:`: what was painted or printed behind the bird was taken away; the bird and what it stands on stay |
| edges softened| What was done to an edited plate, after `Edited for Wingsearch:`: where a branch, a rock or a piece of ground ended in a straight cut, it now fades out |
| Filter understood| Read to screen reader users before the label of a chip under the search box, as in `Filter understood: Wetland. Remove.` |
| Remove| Read after the label of such a chip: what pressing it does |
| Searched for| Introduces the words of a search that were looked up in the card text. The words follow it in quotes |
| Searched for any of| The same, when the cards shown have at least one of the words rather than all of them |
| Not used| Introduces the words of a search that no card has, which were therefore left out |
| Forest, Grassland, Wetland| Chip for a habitat |
| eats| Goes before a food on a chip: `eats fish` |
| no| Goes before a food the bird must not need: `no fish` |
| not| Goes before anything else that is excluded: `not Forest`, `not Oceania expansion`, `not predator` |
| only| Goes before a habitat when the bird lives nowhere else: `only Forest` |
| fish, seed, invertebrate, fruit, rodent, nectar, wild food| The foods, as they follow `eats` or `no` |
| platform nest, cavity nest, bowl nest, ground nest, star nest, no nest| Chip for a nest type. `star nest` is the wild nest, drawn as a star |
| brown power, pink power, white power, teal power, yellow power, no power| Chip for the colour of a bird's power, or for a bird without one |
| Base game, European expansion, Oceania expansion, Asia, Americas expansion| Chip for an expansion |
| predator, flocking, hummingbirds| Chips for predators, flocking birds and the hummingbird cards |
| beak facing left, beak facing right| Chip for the direction a bird's beak points |
| points, eggs, food cost| Goes before a number on a chip: `points ≥ 5`, `eggs = 6`, `food cost ≤ 1` |
| Upscaled for Wingsearch| A line at the end of the credit under a plate on a card's page, and in that plate's row of the list of all credits, where the scan of the plate has too few pixels for the page and the larger picture the page draws on a phone was enlarged by an upscaler. `Wingsearch` is the site's name |
| The painted birds are plates from old bird books, not the game's art.| A line at the foot of every page, under who made the site and its data. The cards show a plate from an old bird book where the site has one for the bird, and the line says what those pictures are and that they are not the art of the game's own cards. The button `Plate credits` follows it on the same line, so the sentence ends with its full stop |
| Draw this bird?| A small sign under the card on the page of a bird for which the site has no painted picture. It is a link that stays on the site: it opens a short text that says what a picture is asked to be. The same words stand over the bird's name at the head of that text. See the note under this table |
| Wingsearch has no painted picture of this bird.| The first sentence of that text, on such a bird. `Wingsearch` is the site's name |
| Your hand-made picture of this bird can be shown on its page, under "Fan art", with the name you give, which is public.| What a picture is for. `Fan art` is the name of a part of a bird's page (the row `Fan art`): use your word for it. `can be shown`, never `will be shown` |
| Drawn or painted, on paper or on a screen, with no watermark of another site.| How the picture has to be made |
| One PNG or JPEG, at most 10 MB, 2 wide by 3 tall, at least 900 by 1350 pixels; plain or transparent background; top fifth and bottom quarter clear.| The picture's file. Keep the numbers and `PNG`, `JPEG` and `MB` as they are. `clear` means that nothing of the bird is drawn there |
| It stays yours under either licence.| The line over the two licences a sender chooses between |
| CC BY 4.0: anyone may use it, with credit to you.| The first licence. `CC BY 4.0` is its name and stays as it is |
| Wingsearch only: permission to show it on Wingsearch, with credit to you.| The second. `Wingsearch only` is what the form calls this choice |
| You state: "I made this myself", "It is not AI-generated", "I'm 13 or over".| The three statements a sender ticks in the form, which is in English: say what they mean, and keep the English words beside your own if that helps |
| The maintainer reviews it and answers in the public issue. It is shown only after it has passed.| What happens after a picture is sent. An `issue` is what GitHub calls the public page that the form opens |
| Continue on GitHub| The one link of that text that leaves the site, on a button: it opens the form a picture is sent with, on GitHub, in a new tab |
| You need a GitHub account.| The small line under that button |
| Version {stamp}| The last line of the page's foot, small: which version of the site the page is. `{stamp}` is the day and minute at which the site was built, in UTC, and a short id of the change it was built from, for instance `2026-12-13 17:24 UTC, be40cd5`. It is filled in after the translation: keep `{stamp}` as it is |

`Official ruling`, `Applies to` and `Show less` are not printed on a card — they label the site's own rulings section. The rulings themselves are not in this file: the workbook has no sheet for them, so there is nothing to fill in. They are shown in English today in every language. The site can show a ruling in another language, from a list of translated rulings that is kept beside the workbooks (see "The translation memory" below); no language has one yet, and where a language gets one, a ruling without a translation in it stays English.

The seven Fan Art rows are not printed on a card either: they label the site's own Fan Art Pack filter and the lines on a bird's page about the beak of its Fan Art card. The filter is hidden for now, so `Fan Art Pack` and `Birds with a Fan Art Pack card` are shown nowhere; the rows stay, and the filter reads them again when it comes back. Please translate them like any other label.

The two `Learn more about this bird` and `Wikipedia (English)` rows are not printed on a card either: they label the links from a bird's detail view to its pages on eBird, All About Birds and Wikipedia. Please translate them like any other label.

The rows from `Historical plates` to `{artist} died in {year}.` and the row with `{name}` after them belong to the historical plates: the public-domain pictures from old bird books that the cards show unless a visitor chooses another display, the note about them (which no page shows while the plates are the display the site starts with), the credit under a plate on a card's own page, and the list of all credits. Artists' names, book titles, years and the names of a library and of a source in a credit are not translated; only these labels and sentences are. In the row with `{plates}` and `{birds}`, keep those two words and their braces exactly as they are: the site puts the two numbers in their place, wherever your sentence has them. The same goes for `{institution}` and `{source}`, where the site puts the two names: `Biodiversity Heritage Library, via Wikimedia Commons`. And for `{author}` and `{licence}`, where the site puts whom a licence asks to be named and the licence's name, which is not translated either: `CC BY 2.0`. The three rows about a licence, from `Adapted (cut to the card) from a scan by {author} under {licence}.` on, belong to the historical plates too; in the sheet they stand further down, below the rows of Birdle and of the chips under the search box, because they were added later. So do the ten rows at the end of the sheet. The first six are about a plate that this site edited after it was cut to the card: the first paragraph of the list of all credits (the long row that begins `The bird pictures are plates from old bird books`), the line `Edited for Wingsearch: {what}` and the four things that can have been done, `recut`, `frame removed`, `background removed` and `edges softened`. The site puts those four in the place of `{what}`, with commas between them, so keep `{what}` and its braces as they are, and keep the four short and in small letters: `Edited for Wingsearch: frame removed, edges softened`. `Wingsearch` is the site's name and is not translated. An earlier first paragraph of that list, which said that each plate is otherwise shown as it was drawn, is no longer a row: it stopped being true of the edited plates, and its translations went with it. The next three rows are about a plate whose bird stood in a painted scene: the line `Edited for Wingsearch: painted scene removed.`, which such a plate's credit has under the artist, the work and the year; the sentence that follows the first paragraph of the list of all credits (the row that begins `Where a credit says "painted scene removed"`); and the list's last paragraph (the long row that begins `A plate is held back`), which now names two reasons more. An earlier last paragraph of that list, which said that plates whose bird stands in a painted scene are held back for now, is no longer a row either: it stopped being true when the first of them came in, and its translations went with it. The last row, `Upscaled for Wingsearch`, is a line at the end of the credit of a plate whose larger picture, which a card's page draws on a phone, was enlarged by an upscaler because the scan has too few pixels; `Wingsearch` is not translated there either.

`Draw this bird?` is a small sign under a bird's card on the bird's own page: a friendly question to anyone who draws or paints, in a few words, because the sign is small. A longer sentence goes onto a second line. A screen reader reads the sentence and then the bird's name. A press opens a short text on the site, the rows from `Wingsearch has no painted picture of this bird.` to `You need a GitHub account.`, which says what a picture is for, what it has to be, what its maker keeps and gives, and what happens next, and ends with the one link to the form a picture is sent with. That form is in English and is the source of every one of these sentences: each says, in fewer words, something the form says. So please promise nothing that the English does not: the site does not say that a picture will be shown, only that it can be sent and is looked at first, and it says no more of the review, of the licences or of the picture's file than these rows do. Keep the numbers, the names of the two licences and `Wingsearch` as they are.

The rows from `Guess today's bird` to `Start guessing` are the page of Birdle, the site's daily puzzle (`/birdle`): the line under its name, its buttons, the sentences that say how a guess compares with the bird of the day, the results sheet and the how-to-play sheet. A few things to know when translating them:

* A word in braces, such as `{n}` in `Guess {n} of {limit}` or `{set}` in `Today's bird is from: {set}`, is filled in by the site. Keep it exactly as it is, braces included, wherever it belongs in your sentence.
* The one-word rows in small letters (`forest`, `seed`, `bowl`, `brown`, `no nest`, `any food` …) are read out by a screen reader inside a sentence like `Habitat: forest, wetland. A match.`, and the five colours are also printed on a small tile, so keep them short.
* `Habitat`, `Food`, `Nest`, `Wingspan`, `Points`, `Eggs` and `Power` head seven narrow columns. About eight letters fit on a phone.
* The puzzle is called Birdle. That is a name: it stays as it is in every language and has no row. Where a sentence holds it, as `How to play {name}` does, `{name}` stands for it.
* `Guess today's bird` is the line under the name that says what Birdle is. Please translate it plainly, as a description of what one does, and not after the name of another daily game.

Until a row is translated the site shows the English sentence, so the page works in every language from the start.

One more row of Birdle's stands at the end of the sheet, after the last two rows about counting without cookies: `Counted without cookies: a guess's number and result, how a game ended. No bird, nothing typed.` It stands in the how-to-play and results sheets, after the sentence that says where the results are kept, wherever the site counts visits. It says five things; please keep each and add none: a guess's number is counted, its result is (whether it solved the puzzle), how a game ended is (out of guesses, or given up), the bird is not, and nothing a player typed is.

Another row of Birdle's stands at the end of the sheet as well: `Your results and streak are kept in this browser.` It stands in the results sheet and in the how-to-play sheet and says where a game's results are kept. It took the place of a longer sentence, which also spoke of an answer about cookies; the site asks no such question any more, so that sentence's row is gone.

The rows about counting without cookies (`Visits are counted with GoatCounter, no cookies.`, the three sentences after it and its link in the table above, and Birdle's own) say exactly what the site sends, so please keep each fact as it is: in the footer's line that visits are counted, by GoatCounter, without cookies; in the first of the three sentences every visit, no cookies, the site the visitor came from, the country; in the second the kind of page; in the third a visit to the puzzle, whose name the site puts where the sentence says `{name}`, a game's guesses and how a game ends. None of them says `every guess` or `each guess`, and a translation should not either: what the site sends is counted by the counter in its own way, and the rows promise no more than that it is counted. They say nothing of who can see the counts, and a translation should not either.

`The card in words` and `Loading…` label a card's own page, which opens when a card is chosen from the list. Each tile on that page has a label over the card's symbols and numbers: rows the sheet had (`Points`, `Habitat`, `food cost`, `Nest`, `Wingspan`, `Beak direction`) and two of the new look's (`Egg limit`, `Continents ({n})`). The bar at the top of that page has the one word `Back`, which leaves the card, and is a row of the new look as well.

The rows from `Filter understood` down belong to the chips under the search box, and the chips also use thirteen rows that stand further up, among Birdle's, because the puzzle has the same words: `invertebrate`, `seed`, `fish`, `fruit`, `rodent`, `nectar`, `no nest`, `no power`, `Base game`, `European expansion`, `Oceania expansion`, `Asia` and `Americas expansion`. A row stands in the sheet once, so each of those thirteen is one translation for both places. When a search finds nothing as plain text, the site reads it as a sentence: `cheap wetland birds that tuck cards` becomes the chips `food cost ≤ 1` and `Wetland` and a text search for `tuck`. Three things to know when you fill them in:

* Each chip label is a few words on a small button, so keep it short.
* **What you write for a chip is also what the search box understands in your language.** If the `Wetland` row says `Feuchtgebiet`, a player who types `Feuchtgebiet` gets the wetland filter. So use the word a player would type, in lower case unless your language capitalises it. The English words keep working in every language. The five power titles at the top of this sheet are read the same way: `WHEN ACTIVATED` in your language is understood as the brown power.
* The thirteen shared rows are read the same way. What you write for Birdle's `fish` is read out on the puzzle's page, as in `Food: fish, seed.`, stands on a chip after `eats` or `no`, and is the word the search box understands for that food. So write the plain word a player would type.

The rows `About this text`, `Summary`, `This text is the site's summary of the ruling.`, `It was drafted with a language model.`, `It was edited with a language model.` and `The original` belong to the small note beside every ruling, which opens from a small "i" after the ruling's source: the name of that button for a screen reader, the note's title, its sentences (the first on every ruling, and after it at most one of the two about a language model), and the word before the link to where the ruling was given (`The original: BoardGameGeek`). Where a ruling's source is a document and not a link, the note says `Source: Oceania Expansion rulebook`, with the `Source` row that the historical plates also use, so one translation serves both. The rulings themselves are not rows of this sheet (see above), and the names of the sites and documents stay in English.

The rows from `Language: {name}` to `No language found.` belong to the language picker, the button among the filters with the flag and the name of the language in use, and the list it opens: the button's name for a screen reader (`Language: Deutsch`; keep `{name}`), the hint in the list's search field, the two headings of the list, the tag of a language that is only partly translated, and what the list says when a search finds no language. The names of the languages themselves are not rows.

`Shown in {language}, the language of your browser.`, `Keep {language}` and `This site is also in {language}, as a machine translation.` are the one line a first-time visitor can get about their language: that the site is shown in their browser's language, with a button to keep it beside a button `English`, or that the site also has their language. Keep `{language}`, which is the language's name: its own name in your sentence.

The rows from `About this translation` to `Hide the English text` belong to the note on a card's own page that names the card's texts which are not from a printed edition: the name of its small "i", a name for each kind of text (`Name`, `Power text`, `Flavor text`, `Condition`, `Explanatory text`; `Appendix entry` and `Points` are rows further up), what such a text is (`machine translation`, `the bird's usual name in this language, from Wikidata`, `translated by players ({name})`, where `{name}` is who translated it), the sentences under those lines, and the button that shows those texts in English and back. The row `the bird's name in this language, from {name}`, at the sheet's end, belongs to that note as well: it says of a bird's name that it is from a published list of bird names, and `{name}` is the list's publisher, which the site fills in and which is not translated. Please keep the facts of the sentences as they are: the texts named are not the publisher's, they may be wrong, and when in doubt the English text counts.

`Suggest a better translation` is the button that opens the form for a better wording. `English original` is the button under a ruling that is shown in translation, and `Translated from the English ruling. The English text is the official one.` stands over the English text it opens. The three rows that begin `It is shown here in` are said in the small note beside such a ruling. The row that begins `Card names and texts come from the printed edition` is a sentence at the foot of the page in a language that has machine-translated texts; `{mark}` is drawn as the small "i" of a card's note, so keep it where your sentence speaks of that mark.

The three rows after it are the sentences of a note on the part "The bird" of a bird's page, where that part is shown in a machine's translation: `A machine translated these texts about the bird. They may be wrong. Names, quoted words and figures are the sources' own.`, `Texts not yet translated are shown in English.`, which is said only where the part shows both, and `The English texts were checked against their sources; the translation was checked against the English only, by machines.` Please keep the facts of the sentences as they are: a machine translated the texts, they may be wrong, the names, the quoted words and the figures were not translated, and the translation was checked against the English text and against nothing else. The note's name and its two buttons are rows further up (`About this translation`, `Show the English text`, `Hide the English text`, `Suggest a better translation`). The texts of a bird's page themselves are not rows of this sheet.

`All texts in this language as a spreadsheet` is a button that hands the reader a spreadsheet of every text the site shows in the language (see "Every text of a language as a spreadsheet" below). It stands beside the small "i" of a card's note, under that sentence at the foot of the page, and at the end of the language picker's list. `The spreadsheet could not be fetched.` is what the site says under the button when the file does not arrive, as it does not without a connection.

Any row you leave blank, or leave out of the sheet entirely, falls back to the English text, so a partly filled sheet is never broken. Where the site shows such an English text inside your language, it tells a screen reader that the text is English, so that it is read out as English and not as a word of your language.

#### The rest of the site's words

The rows above are the ones with a note of their own. The sheet goes on: **every text of the site itself is a row**, so that the whole site can be read in your language and not only the cards. They are, in the sheet's order:

| Rows | Where the site shows them |
| ----------- | ----------- |
| `Created with 🖤 by {name}` to `Great Tit` | The foot of the page: who made the site, whose data and fonts it uses, and that it is not an official app |
| `Appendix entry` to `Related rulings` | The headings on a card's page, and what a screen reader says for the link to where a ruling was published |
| `smallegg` to `Birds of New Zealand / Ngā Manu o Aotearoa` | What a screen reader says for the pictures on a bird card: the eggs, the map of continents, the marks of an expansion or a promo pack |
| `Back to the question` | No page shows this text at present. It was a button at the top of a card's page that was opened from a result of the rules question page; the bar at the top of that page now has the one word `Back`, on every card |
| `Compatible bonus cards` to `{points} {point} on average` | A bonus card's dialog and the row of bonus cards on a bird's page |
| `a daily Wingspan puzzle` | The words in the title of Birdle's page in the browser's tab, between the two names: `Birdle – a daily Wingspan puzzle \| Wingsearch`. The names stay as they are |
| `1 hint` and `{n} hints` | Birdle again: the one line of words in the text a player shares, which says how many hints were taken. The rest of that text is the name, figures, squares and the page's address |
| `{group} hummingbirds` to `{benefit} benefit` | What a screen reader says for the pictures on a hummingbird card |
| `Rules question? {action\|Find the closest rulings}` to `Rulings on the page of {card}` | The rules question page: the door to it in the band at the page's top, what the page says it does, and what it says about the rulings it found. The rulings themselves are not rows of this sheet, and the three example questions stay English |
| `This fan art is drawn by Robbie with the help from {name} 👏` to `Many thanks in advance!` | Two small dialogs: the note that opens when a picture pack is chosen in the "Bird display" list of the filter panel (it is headed by the pack's name, which is a row of its own), and the one that asks for help with the translations |
| `Search birds and bonus cards` to `Highest food cost` | The search and the filter panel: the labels, the hints under the fields, the tooltips, and what a screen reader says for each button and slider |
| `Filter out all bonuses` to `Filter birds that can live in a specific habitat` | The counts of cards beside the search field: the tooltip of each, which a screen reader reads after the count's name as what a press on it does, and the name of the group of the three habitats |
| `anatomist` to `wild` | The names of the symbols in a card's text, for a screen reader. The other symbols are rows further up (`forest`, `seed`, `fish`, `egg`, `point`), and so is `{name} icon`, the words the site puts round each name |
| `Show all power colors` to `Birds of Canada` | The rows of picture buttons in the filter panel, for a screen reader: the button that puts a row back, `fish excluded` for a food that must not be on a card (and `forest birds excluded` for a habitat's count whose birds are left out: the same row, with the count's name in its place), the name of the group of promo packs and of each pack's button. The other names of those buttons are rows further up (`brown power`, `fish`, `bowl nest`, `British Birds`) |

Three things to know about them:

* **A text in braces is a place, not a word.** `{pack} promo pack` is shown as `British Birds promo pack`: the site puts a name, a number or a link where the braces are. Keep each place exactly as it is written, braces and all, and put it where your language wants it: `Promo-Set {pack}` is as good as `{pack} promo pack`. A place with a bar in it, `Using {link|data} made by {name}`, is a link, and the words after the bar are the link's text: translate those and keep the name before the bar (`{link|Daten}`). `npm run test:data` names a translation that has lost or renamed a place.
* **Many rows are never seen, only heard.** `brown power`, `beak pointing left`, `forest`, `no-food` and `{name} icon` are what a screen reader says for a picture or for a button that shows only a picture. Some are written the way the picture's file is named (`smallegg`, `no-food`); translate them as the plain words they stand for ("small egg", "no food").
* **A name stays a name.** People, fonts and sites (Navarog, Jost, eBird, Wikipedia, Stonemaier Games) are not rows, and neither are the names of the languages in the site's language picker, which each language writes its own way. The packs' and expansions' names are rows, in case the game has them in your language; leave a row blank where it does not.

The last rows of the sheet, from `Unofficial fan site` down, are the words of the site's new look. The band at the page's top, the search row, the frame of the filters, the list of cards, a card's page and the controls of the filters show the texts they say. Each has a note in [scripts/look/strings.json](../scripts/look/strings.json) that says where its text stands and what it does; the note of a text that no page shows yet says so first. A row with a number in it has a second row beside it for exactly one (`{n} cards` and `1 card`). A translation that is typed in now is kept, and is shown once the page that has the text is.

The Fan Art cards' flavour text and the titles of the list and of a card's page in the browser's tab stay in English in every language. So do the official rulings today: no language has translations of them yet (see "The translation memory" below).

#### Adding a text to the site

For whoever changes the site, not for translators. A new text of the interface is said through the site's lookup (`appWords="…"` in a template and its like; `CLAUDE.md` has the ways), and it needs its row here in the same change, or no translator is ever shown it:

1. Add the English text as a row at the end of the `Other` sheet of [`template.xlsx`](template.xlsx), exactly as the template or the code writes it, places included.
2. Run `scripts/transform/sync-i18n-sheets.py`, which copies the row into every language's workbook and touches no translation.
3. Run `npm run i18n`, which reads the workbooks into the translation memory and builds the files the site reads (`scripts/transform/run.py language-to-json` runs the same two steps).

`npm run test:data` fails on a text that is written into a template any other way, and on a text that has no row.

### Parameters
| Field | Description |
| ----------- | ----------- |
| Show bonus cards match symbols| Type **X** here if the bird names in your language make the Anatomist, Cartographer, Historian and Photographer bonus cards hard to judge by eye, and the site will tag each bird name with the icons of the bonus cards it qualifies for. Leave empty otherwise. Spanish is the one language that uses this |

In the case of any further uncertainties, take a look at the format used in [this spreadsheet](../scripts/transform/wingspan-card-list.xlsx) or open a GitHub issue.

## The translation memory

For whoever changes the site, not for translators: a translator fills in the workbook and nothing else.

Beside the workbooks, the folder [`tm`](tm) holds a translation memory for every language: `tm/<code>.jsonl`, one line for every text, which also says who wrote the text. The files the site reads (`src/assets/data/i18n/<code>.json`) are built from the memory, not from the workbook:

```
i18n/<code>.xlsx   --scripts/i18n/import.mjs-->   i18n/tm/<code>.jsonl   --scripts/i18n/build.mjs-->   src/assets/data/i18n/<code>.json
```

`npm run i18n` runs both steps. It needs Node and nothing else, and all three kinds of file are committed.

* **The workbook is where printed text is typed in, and it stays that.** Every cell that holds a text is a line of the memory, `"from":"official"` for what a card or a box prints and `"from":"community"` for the labels of the site's own pages, which the translators of the workbook wrote. (The few `VP` lines listed in `aligned-with-english.json`, above, are `official` too: a cell cannot say that a script set its numbers.) Change a text in the workbook and run `npm run i18n`; never change such a line in the memory by hand. `npm run test:data` reads every workbook again and fails on a cell that the memory does not have as it is typed, and on a line of the memory that says it is from a workbook and is not what the workbook says.
* **A pull request that changes a workbook needs the other two files too**: run `npm run i18n` and commit what it changes, or leave that to the maintainer, who will; until then that check is red.
* **Where two cards print the same English text and a workbook has two translations for it**, the translation that stands on more cards is the plain line and the other card has a line of its own (`"ctx":"<the card's English name>"`). A card's own line is taken before the plain one. Where a text was typed in for some of the cards that print it and not for the others, the line says for which (`"on"`), and the others stay English as they were.
* **A line can also come from somewhere else**: a data set that people keep (`"from":"community"`, with `"by"` and its licence), a visitor's correction, or a machine translation (`"from":"machine"`). A language that a translation run has gone through has such lines. The importer never changes one, except that a text typed into the workbook takes the place of a line with the same English text and the same card. A machine's text never stands where a printed text or a text by people does, and a text by people never stands where a printed text was typed into the workbook for that card. The built file then says, entry by entry, which of its texts are not printed: `"m"` lists the fields a machine translated and `"c"` names the people for each field that is theirs. A file without those marks holds printed text and the workbook's own labels only.
* **A bird's name comes from a published list of names where no printed edition has one.** Its line says which list: `"by"` the list's publisher in the publisher's own words, `"source"` the list with its edition, its date and the address of its page, and `"licence"` the terms the list states. Wikidata's names are such lines. Since December 2026 two Danish names are from the Danish list of the world's birds, "Navne på alverdens fugle", whose publisher lets single names be used freely: their lines quote that sentence, and nothing else of the list is in the repository. The note on the card's page says where such a name is from, Wikidata or the list's publisher. **Where a published list has a name for a bird, the site shows the list's name**: a wording of one's own that is sent with the form for a better translation is not shown in its place.
* **`tm/<code>.english.jsonl`** lists texts that stay English in that language whatever a machine made of them (`{"kind": …, "en": …}` a line). No language has one yet.
* **`tm/<code>.rulings.jsonl`** is a language's translated rulings, a memory of its own with the same kind of line. The builder makes `src/assets/data/rulings/<code>.json` from it, and the site asks for that file when a ruling is first shown, never before. A ruling is found by its English text, so a ruling whose English is edited is shown in English until its line has followed. A translation may use the tags (a link to a card, italics, bold) and the symbols (`[forest]`) of its English text and no others, and holds no `<` that is not part of such a tag (a less-than sign is written `&lt;`; a `>` is fine); the builder refuses the line otherwise. No language has one yet.
* **`tm/<code>.pages.jsonl`** is a language's texts of the part "The bird" at the end of a bird's page, a memory of its own with the same kind of line (`"kind":"page.fact"` a statement, `"page.label"` a title, and so on). The builder makes a file for each bird from it (`src/assets/data/bird-texts/<code>/<bird>.json`; these are made by the build and are not committed), and the site shows a translation in the place of the English text it was made from, with one small mark at the part's head whose box says that a machine translated the texts. A text is found by its English text, so a text that has no line, or whose English was reworded, is shown in English. A translation holds the tags of its English text, each as often, and no others. The source's own words (a passage of Wikipedia, a book's exact words), the site's fixed words in the part, which are rows of the `Other` sheet, and a text without a letter have no line. The form of a line and what the builder refuses are described at the top of [`scripts/i18n/pages.mjs`](../scripts/i18n/pages.mjs). No language has one yet.

The format of a line is described at the top of [`scripts/i18n/memory.mjs`](../scripts/i18n/memory.mjs), and what each text of a language file is in the memory at the top of [`scripts/i18n/site.mjs`](../scripts/i18n/site.mjs).

## Every text of a language as a spreadsheet

For every language but English the site serves a spreadsheet of every text it shows in that language: a row for each text, beside its English text, with who wrote it (typed in by a player from the printed edition, written by people, or machine-made) and, at the end of the row, a link that opens the form for a better translation with that row filled in. A reader gets it from the site, with the button "All texts in this language as a spreadsheet" in the language picker, and can read a whole language at once. A label of the site's own pages that came with the site's code, written into an empty cell of the `Other` sheet by a script, stands there under "written by people" like the labels a translator wrote, and its row's note says where it is from and that no native speaker has read it. Once a translator words it anew in the workbook of this folder, the note is gone.

* **It is not the workbook of this folder, and it is not sent back.** Its first sheet is "About this file", each of its rows is a text and not a card, and it is made anew from the translation memory whenever the site is built (`scripts/i18n/sheets.mjs`). A change made in it changes nothing on the site, and the tool that reads the translators' workbooks refuses it. A correction is sent with the form, row by row, and a printed text is typed into the workbook of this folder, as above.
* **It is in no commit.** A language's texts are in the three kinds of file above and nowhere else.


## Submitting your file
If you know how to work with git, just open the pull request. If not, you can email me the file at matej.cief@gmail.com
