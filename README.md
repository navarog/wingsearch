<p align="center"><a href="https://navarog.github.io/wingsearch/"><img src="src/assets/icons/pwa/192-any-perch.png" alt="The Wingsearch logo: a round bird sitting on a search field" width="96"></a></p>
<h1 align="center">Wingsearch</h1>
<p align="center">Search every Wingspan card.<br>An unofficial fan site, free to use.</p>
<p align="center"><b><a href="https://navarog.github.io/wingsearch/">Open Wingsearch</a></b> · <a href="https://github.com/navarog/wingsearch/issues">Report a bug or ask for a feature</a> · <a href="i18n">Help translate</a> · <a href="docs/credits.md">Credits</a></p>

Wingsearch is a web app for searching the cards of the board game Wingspan: its birds, hummingbirds and bonus cards, by name, by a word of their text or with filters. It is published and free to use at [navarog.github.io/wingsearch](https://navarog.github.io/wingsearch/).

**Contents:** [At a glance](#at-a-glance) · [Bird pictures](#bird-pictures) · [The bird behind the card](#the-bird-behind-the-card) · [Help out](#help-out) · [For developers](#for-developers) · [Thanks](#thanks) · [Pictures made by an AI model](#pictures-made-by-an-ai-model) · [What is counted](#what-is-counted) · [License](#license)

<p align="center"><img src="docs/readme/card-and-plate.png" alt="The top of the American Crow's page on Wingsearch. First the kind of card, the game's set, the bird's name and its scientific name. Under them, on the left, the bird's card, painted with its plate, and links to the real bird; beside it the card in words (points, habitat, food cost, nest, egg limit, wingspan, beak direction, continents and the power) and the card's appendix entry." width="672"></p>
<p align="center"><sub>The American Crow's page: the card, painted with John James Audubon's plate of the bird, and what the card says in words. <a href="docs/credits.md#the-pictures-on-the-front-page">About these pictures</a></sub></p>

## At a glance

| You want to | On Wingsearch |
|---|---|
| **find a card** | Type a name or a word of a card's text, set the filters (habitat, food, nest, eggs, points, wingspan and more), or say what you are after in plain words: `cheap wetland birds that tuck cards`. A filter for a bird, such as a nest or a wingspan, lists no bonus card. |
| **read a card** | Each card has a page of its own. A bird's page has what the card says, the rulings on it with their sources, and the bonus cards it counts for. |
| **meet the bird** | A plate from an old bird book, a part about the bird itself with a source behind every statement, and a map of recorded sightings, where the site has them. |
| **read in your language** | The cards in other languages, as far as players have typed them in from their printed editions. In some languages the rest is a machine translation, which each card's page marks as one. |
| **play** | Birdle, a daily puzzle: guess today's bird. |
| **use it at the table** | Wingsearch can be installed as an app, and opens without a connection once it has been visited. |

## Bird pictures

The public site shows a bird as a plate from an old bird book where it has one for the bird, and as a silhouette otherwise.
That is a plate for 718 of the 747 bird and hummingbird cards (96.1%).
The plates are in the public domain; the scans of some are also under a Creative Commons licence, which the credit of each such plate names.
In the "Bird display" list at the foot of the filter panel a visitor can choose the silhouettes for every bird, or Robbie's hand-drawn pictures.

**[docs/plates.md](docs/plates.md)** has the whole account: whose plates they are, where the scans come from, what was edited for the site, which plates are held back and why, and where the record of every plate is.
[License](#license) says on which terms the pictures are offered.

## The bird behind the card

Every bird's page ends with a part called "The bird", and every hummingbird's page too: the bird itself in ten sections, from its size and look, its habitat, its food and its nesting to its range on a map, its conservation status and its names, and then the sources.
Every statement there has what it rests on behind the small "i" beside it.
Where the bird's free sources say nothing for a section, the page says so in the section's place and links to the form for proposing it.
The pages' own sentences were written with a language model and read against what they rest on a second time by one.

A bird's page can also show a map of recorded sightings since 2000, in one frame with the range map: two views, "Sightings" and "Range (books)", one shown at a time. The sightings are counts of records by half-degree square from [GBIF](https://www.gbif.org/), from downloads whose DOI, date and licence the credit under a map names; the site uses them for no commercial purpose.

<p align="center"><img src="docs/readme/sightings-map.png" alt="The map of recorded sightings on the American Crow's page: hexagons over North America, darker where more records were counted, with the legend beside the map and the map's credit under it." width="672"></p>
<p align="center"><sub>Where the American Crow has been reported since 2000, as its page shows it. The counts are GBIF's; the map's own credit is in the picture and in <a href="docs/credits.md#the-pictures-on-the-front-page">the credits</a>.</sub></p>

**[docs/credits.md](docs/credits.md)** names the sources of these pages and maps (Wikipedia and Wikidata, AnAge, each old book, Natural Earth, the makers of the food icons, GBIF) and says what was checked before a page or a map came in.

## Help out

- **Found a bug, or missing something?** Do not hesitate to [open an issue](https://github.com/navarog/wingsearch/issues).
- **Own the game in a language that is not translated yet, or only in part?** I'd really appreciate your help: the [i18n folder](i18n) has the steps.
- **Made a picture of a bird, or know a bird well?** A picture of your own and facts for a bird's page are each sent with a form: see [Sending your own picture](CONTRIBUTING.md#sending-your-own-picture) and [Proposing or correcting a bird's page](CONTRIBUTING.md#proposing-or-correcting-a-birds-page).
- **Would you draw a bird?** Where no free painted plate was found for a bird, the bird's page has a small sign under its card in the display "Historical plates": "Draw this bird?". The list has no sign. The sign opens a short note on the site that says what a hand-made picture is asked to be, and from there one link leads to the form such a picture is sent with (see [CONTRIBUTING.md](CONTRIBUTING.md#sending-your-own-picture)), with the bird filled in. Which birds those are is a list in the repository, [src/app/art-wanted/art-wanted.json](src/app/art-wanted/art-wanted.json).
- **Want to add a feature?** Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## For developers

```bash
npx playwright install chromium            # once: Chromium, for the build and the browser tests
npm run test:ci                            # the unit specs
npm run build-pages && npm run test:e2e    # builds the site, then runs the browser smoke tests against it
```

The build needs Chromium too, to draw each card page's link-preview picture.
[CONTRIBUTING.md](CONTRIBUTING.md) says how to set the project up, and [e2e/README.md](e2e/README.md) how to compare two builds screenshot by screenshot.

## Thanks

- The card data comes from the [spreadsheet](https://boardgamegeek.com/filepage/193164/wingspan-bird-card-spreadsheet) made by TawnyFrogmouth.
- Thanks, Robbie, nightpool, and Bastian for all the work on the asset packs 🥚
- Special thanks to gspindles for bringing additional fan promo packs to life.
- The links from each card to the real bird, the sources of the birds' pages and of their maps, and the fonts, with their makers and licences, are in [docs/credits.md](docs/credits.md). The site uses open fonts and serves all of them itself.

## Pictures made by an AI model

Bastian's pictures are an asset pack: a set of bird pictures like those a visitor chooses among in the "Bird display" list (see [Bird pictures](#bird-pictures)). Bastian's pictures were made with Stable Diffusion, an AI model. Stonemaier Games' [page of fan projects](https://stonemaiergames.com/games/wingspan/wingspan-fan-creations/), which lists this site, says: "No AI-generated content of any kind is allowed."
So the public site does not have them: no picture of that pack is in what is published, and the choice is not offered. The pictures and the scripts that made them stay in this repository for a local build only (`npm run start:ai-pack`, see [CONTRIBUTING.md](CONTRIBUTING.md#bird-pictures)).

One picture of the public site was made by an AI model, and it is the only one: the site's logo, which is the tab's icon and the icon of the installed app, and stands in the picture that a shared link to the site shows.
The logo was drawn as code by an AI model for this site in December 2026; it is original work, not modelled on the game's art or logo or on another brand; the site's owner chose it on 9 Dec 2026. It stands at the head of this page as well.

## What is counted
The site's footer says "Visits are counted with GoatCounter, no cookies." This part says what that means, and what the site keeps in your browser.

**Counted for every visitor, without cookies and without asking:**

- Every visit is counted without cookies by GoatCounter: the site you came from and your country.
- It also counts the kind of page you open.
- A visit to Birdle, a game's guesses and how it ends are counted too.
- So are buttons, filters, pages, language, cards opened, errors and visits from the installed app, never who you are or what you type.

**No Google Analytics.** The site does not use Google Analytics, and asks no question about cookies. Both were in the site until a change that was asked on 12 Dec 2026: a first visit was asked whether Google Analytics may count it, and a visitor who said yes was counted by it as well. A browser that still holds the cookies Google Analytics set under this site's host name, or an answer to that question, has them removed at its next visit.

**Kept on your device.** A visit on which you pick nothing sets no cookie. What the site keeps is what you pick, what you have done on Birdle, its own files, and a note of the tab that the page loaded itself anew:

- The language you pick: a cookie, `language`, kept for 180 days from the pick.
- The expansions and promo packs you switch on or off: a cookie for each set, `expansion.<set>`, kept for a year.
- The bird display you pick, where it is not the one a first visit is shown: a cookie, `assetPack`, kept for 180 days and removed when you pick "Historical plates" again.
- Your Birdle results and streak, and that you have closed its "How to play" sheet: one entry of the browser's storage for the site, `wingsearch.daily`, kept until you clear it with "Clear my results" on Birdle's results sheet.
- The site's own files, so that it opens without a connection: its service worker, and copies of the site's files in the browser's caches.
- A note that the page loaded itself anew, for a new version of the site or because its service worker could not recover: one entry of the tab's own storage, `wingsearch.new-version`, with which versions it did so for, why and when, and until the page is back how far down it stood, how many cards the list showed, a short number made of the page's address, from which the address cannot be read, and whether the search field had the keyboard; it is written when the page loads itself anew, is sent nowhere, and is gone when the tab is closed.

<details>
<summary>What exactly is sent: a visit, the kind of page, Birdle, what is used, what is drawn, what a page meets, and the two switches</summary>

The rest of this part is what exactly is sent.

**A visit.** When a page is first seen the published site sends one small request: the path `/` and, for a visitor who came from another site, that site's host name (for one of the sister sites on this site's own host, its plain address). The counter also sees what any server sees of a request: the internet address, from which it takes the country, and the browser's name. Nothing of the address is sent but the kind of page it is and the number of a card it names, as the paragraphs below say (no search, no filter and no rules question), no title, no cookie and no referrer header; the site keeps nothing in the browser for the count and loads no script of the counter's. A local build, or a copy under another name, sends nothing.

**The kind of page.** A second address, of a counter that several sites share, is sent which of four kinds of page is opened (the list, a card, the rules question page while the site has one, Birdle), as `wingsearch-view-list`, `-card`, `-rulings` or `-birdle`. One such request goes with the visit, one follows for each card that is opened afterwards (a card opened over Birdle sends none) and one each time the list, the rules question page or Birdle takes the screen from another of the three.

**Birdle.** Birdle has a line of its own at the visit's address: the path `/birdle`, once for a page load on which Birdle was opened, beside that load's `/`. Of a game the site sends a name for a guess, `birdle-try-<n>-unsuccessful` or `birdle-try-<n>-successful` with the guess's number, and for a game that no guess solved `birdle-out-of-tries` or `birdle-gave-up`. No name holds the bird, the puzzle's number, the day or anything typed. The page goes by the game's own record and keeps nothing for the count. So a page loaded again sends no guess that the record holds, and a game whose results were cleared is sent from its first guess again once the page is loaded again. Played again on the same page, such a game sends no guess's number a second time and nothing once a game of that puzzle has ended there, so one that is solved at a number that was sent has no `-successful`. The counter counts visitors, not requests: it counts a name once for one browser name behind one internet address in eight hours, so its figures say how many such visitors made a first guess, a second, or gave up, and not how many guesses were made.

**What is used.** Which controls get used is counted too, at the visit's address. The first time a control is used after a page has loaded, the site sends a name for it: `filter-nest` for the tiles of the nest types, `card-opened-bird` for a bird's tile, `link-source` for a link to where a ruling or a picture comes from. The button that shows the filters says `filters-opened` and the one that hides them `filters-hidden`, `filters-show-cards` is the button that shows the cards again on a narrow screen, `search-cleared` the one that clears the search field, and `home-link` and `cards-link` are the site's name and the door "Cards" at the page's head; filters that stand open when a page opens send nothing. A group of tiles has one name, and a second name after it says which tile was pressed, by the site's own word for it: `filter-nest-bowl`, `filter-food-fish`. A typed range of points or of wingspan says its name when a field is used, and never the number; a press on one of the ranges under the fields says which by its own fixed label (`filter-wingspan-41-50`), and the button for the flightless birds says `filter-wingspan-flightless`. A number of the eggs or of the food cost says its group's name alone (`filter-eggs`), and a chip that takes a filter off says `filter-chip`, whatever it takes off. A link that leaves the site says in the same way which of a few kinds of link it is, and never its address: `link-source-scan`, `link-species-ebird`, `link-footer-author`. A language that is picked is counted by the site's code for it (`language-picked-de`), and how a result of Birdle was shared as `birdle-share-sheet` or `birdle-share-copied`, never the result. A card opened over Birdle is `birdle-card`, whichever card it is. Only a visitor's own click, tap or key press on a control is counted, not what a page does by itself, and a second use on the same page sends nothing. A typed search is counted by what it came to, one of four words (`search-typed-names`), a second after the typing has rested, and never by a word of it.

**On a card's page.** The two buttons "Card" and "Bird" in the bar of a bird's page have one name, `card-page-jump`, and a second name says which of the two was pressed (`card-page-jump-bird`). The bar's link to the list is `list-link`. Where a bird has no painted plate, the sign "Draw this bird?" under its card is `art-wanted-sign`, and the link "Continue on GitHub" in the place the sign opens is `art-wanted-form`; neither says which bird, and the place itself is counted as no page. "Back" is not counted: it is a way out of a card, like Escape and the browser's own Back.

**What is drawn.** What is drawn is counted as well, without a press. A screen has a fixed name, sent the first time it is drawn after a page has loaded (`view-list`, `view-card-bird`); a card's page is also counted by the card's number (`view-card-bird-182`), and the language the site is shown in by the site's code for it (`language-shown-de`). Where a bird's page is counted by the card's number, it is also counted by whether it has a historical plate (`view-plate`, `view-no-plate`), whether it has a picture of fan art (`view-fan-art`) and which maps it has (`view-bird-maps-range`). The page of a card opened over Birdle is not counted. A card that a link leads to from there is counted by its kind and not by its number, so that no name says which bird was guessed or which bird the day's is. For the same reason a press on such a card says no second name of a link and nothing for "Plate credits", and a file of such a card's page that did not arrive is not counted. That holds until the list is on the screen again or the page is loaded again: from then on a card's page is counted by the card's number like any other, also where the browser's history leads back to such a card. No name holds anything that was typed, a ruling, a number a field or a step was set to or a link's address: a name is written in [src/app/count.service.ts](src/app/count.service.ts) or made from a list of the site's own data in [src/app/count-families.ts](src/app/count-families.ts), and nothing a visitor brings is put into one. [CLAUDE.md](CLAUDE.md) has the tables of the names under "The count without cookies", with what is not counted and why.

**What a page meets.** A few things are counted when a page meets them, without a press, each once for a page that is loaded: an empty list (`list-empty`), an address the site has no page for (`address-unknown`), a file of the site that did not arrive, by the kind of file it is (`error-file-language`), and an error the app did not catch (`error-app`). No such name holds the error's text, the address or the file's name. A visit from the site installed as an app is counted as `visit-installed`, and the installing as `app-installed`. The line a first visit can be shown about its browser's language is counted by which of its two kinds it is (`first-visit-line-shown`, `first-visit-line-offered`), never by the language, and its buttons by a word each (`first-visit-way-kept`). A button of the line picks a language, and that pick is counted as every pick is. Nothing that fails is sent again or kept to be sent later, so a visit without a connection sends nothing.

**The two switches.** The count's two addresses are two lines of [src/index.html](src/index.html). Emptying `count-visits` switches the whole count off, Birdle's with it: the footer then has no line about a count. Emptying `count-views` switches the kinds of pages off and nothing else. Either line is the whole change: what the site sends and what its pages say follow the two lines, and so does every test. This part is written for the site with both lines set; where a line is empty, what it switches is not counted, whatever the list above says.

</details>

## License
This project is licensed under the terms of the [GNU GPLv3  license](LICENSE.md).

<details>
<summary>Not all of the repository is under it. Open this for the historical plates, the pages about the birds and their maps, the bird pictures that players sent, and the flag pictures</summary>

The historical plates, in [src/assets/cards/birds-plates](src/assets/cards/birds-plates), are not under it: the plates are in the public domain, and a picture that was cut from a scan or a picture under a Creative Commons licence is offered under that same licence or, where that is an older version of a ShareAlike licence, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), which its credit in [src/assets/data/plates.json](src/assets/data/plates.json) names with the address of its text. [src/assets/cards/birds-plates/share-alike.txt](src/assets/cards/birds-plates/share-alike.txt) lists every picture file that is offered under a ShareAlike licence, with its card, its author, the licence of its source and the licence it is offered under; it lists seven files of four plates today. No other picture of that folder is offered under such a licence, and nothing else of the site or of this repository changes licence with the files that list names.

The pages about the birds themselves, in [src/assets/data/bird-side](src/assets/data/bird-side) and [scripts/bird-side](scripts/bird-side), are not all under it. The words of Wikipedia in their marked blocks are under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), each credited where it stands. The food icons in [scripts/bird-side/build/page/icons](scripts/bird-side/build/page/icons) are the work of Delapouite and Lorc, under CC BY 3.0 ([the collection's licence file](scripts/bird-side/game-icons-license.txt)). On some pages a few figures of a bird's life are from [AnAge](https://genomics.senescence.info/species/index.html), under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), each credited where it stands. The pictures in [src/assets/bird-side](src/assets/bird-side) are parts of pages of books in the public domain; each has a record that names its ground, in [scripts/bird-side/build/figures/figures-made.json](scripts/bird-side/build/figures/figures-made.json) or as a file of [scripts/bird-side/build/figures/made](scripts/bird-side/build/figures/made). The lands of the map are made from Natural Earth, which is in the public domain. The maps of recorded sightings, in [src/assets/data/bird-sightings](src/assets/data/bird-sightings) and [scripts/bird-side/sightings/record](scripts/bird-side/sightings/record), are drawn from counts of GBIF's under the licence GBIF states for the download, which each record and each map's credit names.

The bird pictures that players sent, in [src/assets/cards/birds-community](src/assets/cards/birds-community), are not under it. Each stays its artist's, and what its artist allowed is named for it in [src/assets/data/community-art.json](src/assets/data/community-art.json). `CC-BY-4.0` is the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) licence. `Wingsearch-only` is no licence: the artist allowed Wingsearch to show the picture with its credit and to keep the file in this repository, and nothing else. What GitHub's terms give its users for every public repository, to view it and to fork it on GitHub, holds for those files too.

The flag pictures that came in with a record, in [src/assets/icons/i18n](src/assets/icons/i18n), are made from files of Wikimedia Commons whose pages state that they are in the public domain. [scripts/flags/flags.json](scripts/flags/flags.json) names each file's page and quotes what the page states about its rights, and [scripts/flags/README.md](scripts/flags/README.md) says how to read it.

</details>

The game's own symbols and marks (the signs for habitats, food, nests, eggs, powers and the like), wherever a file of this repository shows them, belong to Stonemaier Games and are not under this repository's licence.
