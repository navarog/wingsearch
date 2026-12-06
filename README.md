# Wingsearch
Web app for searching throughout the Wingspan card collection.

The app is published and free to use at https://navarog.github.io/wingsearch/

## Feature request and bug report
If you have anything you think the app is missing or you have found a bug, do not hesitate to open a GitHub issue.

## Contributing to supporting other languages

If you own the game in another language that is not translated and want to contribute, I'd really appreciate that. Please, follow the steps described in [i18n folder](i18n). You can also add new features (read [CONTRIBUTING.md](CONTRIBUTING.md)).

## Running the tests

`npm run test:ci` runs the unit specs. `npm run build-pages && npm run test:e2e` builds the site and runs the browser smoke tests against it in Chromium (install it once with `npx playwright install chromium`; the build needs it too, to draw each card page's link-preview picture). [e2e/README.md](e2e/README.md) also explains how to compare two builds screenshot by screenshot.

## Special thanks
The app is using [data](https://boardgamegeek.com/filepage/193164/wingspan-bird-card-spreadsheet) made by TawnyFrogmouth.

Thanks, Robbie, nightpool, and Bastian for all the work on hidden asset packs 🥚

The public site shows the birds as silhouettes or, as a hidden choice, as Robbie's hand-drawn pictures or as plates from old bird books (see below). Bastian's pictures were made with Stable Diffusion, an AI model. Stonemaier Games' [page of fan projects](https://stonemaiergames.com/games/wingspan/wingspan-fan-creations/), which lists this site, says: "No AI-generated content of any kind is allowed." So the public site does not have them: no picture of that pack is in what is published, and the choice is not offered. The pictures and the scripts that made them stay in this repository for a local build only (`npm run start:ai-pack`, see [CONTRIBUTING.md](CONTRIBUTING.md#bird-pictures)).

Special thanks to gspindles for bringing additional fan promo packs to life. 

The links from each card to the real bird use the species codes of the [eBird/Clements Checklist of Birds of the World](https://www.birds.cornell.edu/clementschecklist/) (Cornell Lab of Ornithology, v2025, April 2026 revision), Wikipedia article titles from [Wikidata](https://www.wikidata.org/) (CC0), and, to know which [All About Birds](https://www.allaboutbirds.org/) pages exist, the [Internet Archive](https://web.archive.org/)'s index of that site. Only links and identifiers are used; no text, photos or sounds from these sites are copied.

## Bird pictures
The site can show a plate from an old bird book in place of the silhouette, and on a bird's page the plate whole with its credit under it. The plates are one of the hidden asset packs, "Historical plates", so the silhouettes stay unless a visitor chooses it. The 470 plates are in the public domain; the scans of 35 of them are also under a Creative Commons licence (CC BY 2.0), and the credit of each names that licence, with a link to its text, and the library it asks to be named. Most plates are by John James Audubon, by John Gerrard Keulemans, or from the books of John Gould. That is a plate for 470 of the 747 bird and hummingbird cards (62.9%). Each was cut to the card from a scan, which is a file of [Wikimedia Commons](https://commons.wikimedia.org/) or a page of a book at the [Internet Archive](https://archive.org/), and is otherwise shown as it was drawn. Many of the scans come from a library or a museum, and where the page of a scan names who it comes from, the credit does too; for a book at the Internet Archive that is the library its record there names as the contributor. The artist, book, year, source and scan of every plate, the ground on which it is in the public domain and the licence of its scan where the scan has one, are in [src/assets/data/plates.json](src/assets/data/plates.json), which the site lists under "Plate credits"; what each ground rests on, the words of the scan's page for each thing a credit shows, the source's own public-domain statement, or what its record says of rights where it gives no such statement, and a hash of each picture are in [scripts/plates/records.json](scripts/plates/records.json). The scans, their pages and the records of the books were fetched on 4 and 5 December 2026, and [scripts/plates/fetched.tsv](scripts/plates/fetched.tsv) lists every file with its address and its SHA-256. A further 26 plates have a record and are held back, because the file was changed after the scan was made, because it carries a copyright notice, because its page states a licence without saying clearly whom to credit, because its page states a licence that its record does not credit yet, because its page says that the plate shows another bird, because cutting the plate to the card loses a pale bird with the paper, or because the bird stands in a painted scene. A plate from another source can join the pack if it comes with the same record. The pictures are cut by [scripts/plates/cut-plate.py](scripts/plates/cut-plate.py), which keeps or leaves out pixels of the scan and changes none. How the pack is made and reviewed is in [scripts/plates](scripts/plates/README.md).

## The bird side of a card's page
A few birds' pages end with a part called "The bird": what old books say about the bird itself. Its words and its pictures are from books in the public domain, read in the scans of the [Internet Archive](https://archive.org/): Walter Lawry Buller, *A History of the Birds of New Zealand* (London, 1873) and its second edition (1888), with a plate by J. G. Keulemans; John Cassin, *Illustrations of the Birds of California, Texas, Oregon, British and Russian America* (Philadelphia, 1853–55), with a plate drawn by Geo. G. White; Elliott Coues, *Key to North American Birds* (Boston, 1903); F. E. L. Beal, *Food of the Woodpeckers of the United States* (Washington, 1911); Robert Ridgway, *The Birds of North and Middle America*, part VI (Washington, 1914); and Howard Saunders, *An Illustrated Manual of British Birds* (London, 1899). The food icons are by Delapouite and Lorc, from [game-icons.net](https://game-icons.net), under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); the page draws each icon's path unchanged, in its own ink. The bars and rulers are drawn by code from the books' numbers, and no picture of that part was made by a machine that draws.

Every statement there has its record: the passage it rests on, proved letter for letter against the scan, is behind the small "i" beside it, and a test fails when a statement has none. The short plain sentences and the descriptions of the pictures were written with a language model and read against their passages a second time by one; the words given as a book's are the book's own. [scripts/bird-side](scripts/bird-side/README.md) has the record, the rule and how a bird is added.

## Fonts
The site uses open fonts. [Cardenio Modern](http://nilscordes.com/?page_id=564&lang=en) by Nils Cordes (CC BY 4.0), [Amatic SC](https://github.com/googlefonts/AmaticSC) by Vernon Adams, Ben Nathan and Thomas Jockin (SIL Open Font License 1.1), [Yellowtail](https://github.com/google/fonts/tree/main/apache/yellowtail) by Astigmatic (Apache License 2.0), [Jost](https://indestructibletype.com/Jost.html) by Owen Earl, [Open Sans](https://github.com/googlefonts/opensans) by Steve Matteson and [Pangolin](https://github.com/googlefonts/pangolin) by Kevin Burke (SIL Open Font License 1.1, all three) and [Material Icons](https://github.com/google/material-design-icons) by Google (Apache License 2.0) are in [src/assets/fonts](src/assets/fonts/README.md), with their licences. The site serves all of them itself: no page asks another host for a font.

## What the site counts
Every visit to the published site is counted without cookies by GoatCounter, for every visitor. When a page is first seen the site sends one small request: the path `/` and, for a visitor who came from another site, that site's host name (for one of the sister sites on this site's own host, its plain address). The counter also sees what any server sees of a request: the internet address, from which it takes the country, and the browser's name. Nothing of the address is sent (no search, no filter, no card and no rules question), no title, no cookie and no referrer header; the site keeps nothing in the browser for the count and loads no script of the counter's. The cookie question says so, and so does a line in the footer. A local build, or a copy under another name, sends nothing.

Google Analytics is separate, and is asked about: nothing is requested from Google unless a visitor accepts.

The count's two addresses are two lines of [src/index.html](src/index.html). Emptying `count-visits` switches the whole count off, and the pages then say nothing about it. `count-views` is empty: the site can also count the kind of page that is opened (the list, a card, the rules question page, Birdle) and each game of Birdle started and finished, and its pages say so once that line holds an address. That part is built and not switched on. Either line is the whole change: what the pages say follows the two lines, and so does every test.

## License
This project is licensed under the terms of the [GNU GPLv3  license](LICENSE.md).

The historical plates, in [src/assets/cards/birds-plates](src/assets/cards/birds-plates), are not under it: the plates are in the public domain, and a picture that was cut from a scan under a Creative Commons licence is offered under that same licence, which its credit in [src/assets/data/plates.json](src/assets/data/plates.json) names with the address of its text.

The food icons in [scripts/bird-side/icons](scripts/bird-side/icons) are not under it: they are the work of Delapouite and Lorc, under [CC BY 3.0](scripts/bird-side/icons/license.txt). The pictures in [src/assets/bird-side](src/assets/bird-side) are parts of pages of books in the public domain; [scripts/bird-side/pictures.json](scripts/bird-side/pictures.json) names each.

The bird pictures that players sent, in [src/assets/cards/birds-community](src/assets/cards/birds-community), are not under it. Each stays its artist's, and what its artist allowed is named for it in [src/assets/data/community-art.json](src/assets/data/community-art.json). `CC-BY-4.0` is the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) licence. `Wingsearch-only` is no licence: the artist allowed Wingsearch to show the picture with its credit and to keep the file in this repository, and nothing else. What GitHub's terms give its users for every public repository, to view it and to fork it on GitHub, holds for those files too.

