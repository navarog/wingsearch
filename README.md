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

The public site shows the birds as silhouettes or, as a hidden choice, as Robbie's hand-drawn pictures. Bastian's pictures were made with Stable Diffusion, an AI model. Stonemaier Games' [page of fan projects](https://stonemaiergames.com/games/wingspan/wingspan-fan-creations/), which lists this site, says: "No AI-generated content of any kind is allowed." So the public site does not have them: no picture of that pack is in what is published, and the choice is not offered. The pictures and the scripts that made them stay in this repository for a local build only (`npm run start:ai-pack`, see [CONTRIBUTING.md](CONTRIBUTING.md#bird-pictures)).

Special thanks to gspindles for bringing additional fan promo packs to life. 

The links from each card to the real bird use the species codes of the [eBird/Clements Checklist of Birds of the World](https://www.birds.cornell.edu/clementschecklist/) (Cornell Lab of Ornithology, v2025, April 2026 revision), Wikipedia article titles from [Wikidata](https://www.wikidata.org/) (CC0), and, to know which [All About Birds](https://www.allaboutbirds.org/) pages exist, the [Internet Archive](https://web.archive.org/)'s index of that site. Only links and identifiers are used; no text, photos or sounds from these sites are copied.

## The bird side of a card's page
A few birds' pages end with a part called "The bird": what old books say about the bird itself. Its words and its pictures are from books in the public domain, read in the scans of the [Internet Archive](https://archive.org/): Walter Lawry Buller, *A History of the Birds of New Zealand* (London, 1873) and its second edition (1888), with a plate by J. G. Keulemans; John Cassin, *Illustrations of the Birds of California, Texas, Oregon, British and Russian America* (Philadelphia, 1853–55), with a plate drawn by Geo. G. White; Elliott Coues, *Key to North American Birds* (Boston, 1903); F. E. L. Beal, *Food of the Woodpeckers of the United States* (Washington, 1911); Robert Ridgway, *The Birds of North and Middle America*, part VI (Washington, 1914); and Howard Saunders, *An Illustrated Manual of British Birds* (London, 1899). The food icons are by Delapouite and Lorc, from [game-icons.net](https://game-icons.net), under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); the page draws them unchanged, in its own ink. The bars and rulers are drawn by code from the books' numbers, and no picture of that part was made by a machine that draws.

Every statement there has its record: the passage it rests on, proved letter for letter against the scan, is behind the small "i" beside it, and a test fails when a statement has none. The short plain sentences and the descriptions of the pictures were written with a language model and read against their passages a second time by one; the words given as a book's are the book's own. [scripts/bird-side](scripts/bird-side/README.md) has the record, the rule and how a bird is added.

## Fonts
The site uses open fonts. [Cardenio Modern](http://nilscordes.com/?page_id=564&lang=en) by Nils Cordes (CC BY 4.0), [Amatic SC](https://github.com/googlefonts/AmaticSC) by Vernon Adams, Ben Nathan and Thomas Jockin (SIL Open Font License 1.1), [Yellowtail](https://github.com/google/fonts/tree/main/apache/yellowtail) by Astigmatic (Apache License 2.0), [Jost](https://indestructibletype.com/Jost.html) by Owen Earl, [Open Sans](https://github.com/googlefonts/opensans) by Steve Matteson and [Pangolin](https://github.com/googlefonts/pangolin) by Kevin Burke (SIL Open Font License 1.1, all three) and [Material Icons](https://github.com/google/material-design-icons) by Google (Apache License 2.0) are in [src/assets/fonts](src/assets/fonts/README.md), with their licences. The site serves all of them itself: no page asks another host for a font.

## License
This project is licensed under the terms of the [GNU GPLv3  license](LICENSE.md).

The food icons in [scripts/bird-side/icons](scripts/bird-side/icons) are not under it: they are the work of Delapouite and Lorc, under [CC BY 3.0](scripts/bird-side/icons/license.txt). The pictures in [src/assets/bird-side](src/assets/bird-side) are parts of pages of books in the public domain; [scripts/bird-side/pictures.json](scripts/bird-side/pictures.json) names each.

The bird pictures that players sent, in [src/assets/cards/birds-community](src/assets/cards/birds-community), are not under it. Each stays its artist's, under the licence named for it in [src/assets/data/community-art.json](src/assets/data/community-art.json).

