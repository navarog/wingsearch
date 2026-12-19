## Contributing

[fork]: /fork
[pr]: /compare
[style]: https://standardjs.com/

Hi there! I am thrilled that you'd like to contribute to this project. Your help is essential for keeping it great.

## Setting up the environment

1. [Fork][fork] and clone the repository.
1. Configure and install the dependencies: `npm install` (you need to have node.js installed, I use v14.17.4).
1. Run the project with `npm run start`

The project is built using Angular 9 and NgRx 10. Check the official guides if you need help.

To edit the [Wingspan card list](./scripts/transform/wingspan-card-list.xlsx), python is required to transform it to the json files. Install the dependencies with `python3 -m pip install -r scripts/requirements.txt`, then run the notebook. A translation ([i18n](./i18n)) needs Node only:

```bash
scripts/transform/run.py json-transformer   # card list
npm run i18n                                # i18n: the workbooks -> i18n/tm -> src/assets/data/i18n
```

They write straight into [src/assets/data](./src/assets/data/) (and, for a translation, into [i18n/tm](./i18n/tm)) — commit those files alongside the spreadsheet change. Open the notebooks in Jupyter instead if you would rather step through them. See [scripts/README.md](./scripts/README.md) for what else lives there.

## Bird pictures

The public site shows the birds as silhouettes ([src/assets/cards/birds](./src/assets/cards/birds)), as Robbie's hand-drawn pictures ([src/assets/cards/birds-robbie](./src/assets/cards/birds-robbie)) or as plates from old bird books that are in the public domain ([src/assets/cards/birds-plates](./src/assets/cards/birds-plates), see [scripts/plates](./scripts/plates/README.md)). A visitor who has chosen nothing is shown the plates: a card whose bird has a plate is painted with it, and every other card keeps its silhouette. The choice is the "Bird display" select at the foot of the filter panel. It says how the cards are painted. A bird's page shows the bird's plate, where there is one, with its credit under it, whatever is chosen there.

The repository also holds a pack of AI-made pictures ([src/assets/cards/birds-diffusion](./src/assets/cards/birds-diffusion), made with Stable Diffusion by the scripts in [scripts/images/ai-bird-art](./scripts/images/ai-bird-art)). It is for local builds only. Stonemaier Games' [page of fan projects](https://stonemaiergames.com/games/wingspan/wingspan-fan-creations/), which lists this site, says: "No AI-generated content of any kind is allowed." So the build that is published leaves the pack out: none of its pictures, and no entry in the select. One picture of the published build was made by an AI model, and it is the only one: the site's logo, which is the tab's icon and the icon of the installed app. The logo was drawn as code by an AI model for this site in December 2026; it is original work, not modelled on the game's art or logo or on another brand; the site's owner chose it on 9 Dec 2026. Its drawing is [scripts/images/logo.svg](./scripts/images/logo.svg), and [scripts/images/pwa-icons.mjs](./scripts/images/pwa-icons.mjs) makes every file of it. To see the pack on your own machine:

```bash
npm run start:ai-pack   # the dev server, with the pack as one more choice: "AI-made (Stable Diffusion)"
npm run build:ai-pack   # a production build with the pack, in dist/wingsearch-ai-pack
```

Do not run either of them in a workflow: `npm run test:data` fails on that. And do not copy a picture of that pack into another folder: `npm run test:data` fails on a copy anywhere under `src`, and `npm run test:pages` on one that reached the build.

### Sending your own picture

A picture of a bird that you made yourself is sent with the ["Bird art" form](https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml). It opens an issue, so it needs a GitHub account, and everything in it is public. The form asks for:

- the bird, and the number of its page on Wingsearch (the number at the end of the page's address) if you know it;
- the picture, dragged into the form's text box: one PNG or JPEG file of at most 10 MB, upright, 2 wide by 3 tall, at least 900 by 1350 pixels, on a transparent or plain background, with the top fifth and the bottom quarter clear, because the card prints the bird's name and its power there;
- the name to show with the picture, and a link for it if you like;
- one of two licences: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), under which anyone may use the picture with credit to you, or "Wingsearch only", which lets Wingsearch fit the picture to the card, show it with your credit and keep its file in this repository, and allows nothing else (the repository is public, so the file can be seen on GitHub and is copied when someone forks the repository there, as with any public repository);
- three statements, all of them needed: "I made this myself", "It is not AI-generated", "I'm 13 or over".

The picture must show the bird of the card, be made by hand (drawn or painted, on paper or on a screen) and carry no watermark of another site. The maintainer reviews it, with the help of an AI assistant, and answers in the issue; a picture is shown only after it has passed. It stays yours under either licence, and it is not under the licence of this repository. Whichever you choose, what you upload to GitHub is under GitHub's own terms as well, which say in section D.4 (read on 4 December 2026): "You grant GitHub and our Affiliates the right to store, host, archive, parse, display, and make copies of Your Content as necessary to provide, develop, and improve the Service, including by training AI Features, and for the purpose of training, developing, and improving artificial intelligence and machine learning models and technologies of our Affiliates." Ask in the issue and the picture is taken off the site and out of the repository's files; the repository's history, which is public, keeps the copy it has. What happens to a picture on the maintainer's side is in [scripts/bird-art](./scripts/bird-art/README.md).

## Bird pages

The page of a bird ends with a part about the bird itself, "The bird": what Wikipedia, Wikidata, old books and an open data set say of it, each statement with its source ([scripts/bird-side](./scripts/bird-side/README.md)). Every bird of the site's cards has that part now; a card that is added has none until a page is made for it.

### Proposing or correcting a bird's page

Anyone can propose the part for a bird that has none, with the ["Propose a bird's page" form](https://github.com/navarog/wingsearch/issues/new?template=bird-page.yml), or say what is wrong or missing in one that is there, with the ["Correct or add to a bird's page" form](https://github.com/navarog/wingsearch/issues/new?template=bird-page-correction.yml). A bird's page on Wingsearch links to the form that fits it, with the bird filled in; a page that has the part and says of one of its ten parts that it is not written yet links to the correcting form there as well. Either form opens an issue, so it needs a GitHub account, and everything in it is public.

The proposing form asks for:

- the bird, and the number of its page on Wingsearch (the number at the end of the page's address) if you know it;
- what you know of the bird, in a box for each of the ten parts of a page (the bird in a few lines, its size, habitat, food, nesting, behaviour, range, conservation, fun facts, its names): at least one of the ten, one fact a line, in your own words, with its source at the end of the line;
- your sources, each with its kind: a Wikipedia article or a Wikidata item (its address), a book in the public domain (its title, its year, the page, and where its scan is), or another page (its address and the licence that page states: public domain, CC0, CC BY, CC BY-SA, or "I do not know");
- if you like, an old plate or painting of the bird: the picture's address, who painted it, the work it is from and its year, where the scan is from, the licence as that page states it, and why the picture is free;
- three statements, all of them needed: "The facts are in my own words, and no sentence is copied", "Each fact names where it is from", "I know that this issue is public".

The correcting form asks for the bird, the part of the page (one of the ten, the sources, the map or the picture), what the page says now, what it should say and where that is from, and then for the same about a source of another kind and a plate, and for the same three statements.

What can be used is free and open sources only: Wikipedia, Wikidata, a book in the public domain, or another page that is in the public domain or under CC0, CC BY or CC BY-SA. A fact goes into a page in other words than its source's, never as a copied sentence. A page under another licence, or one that forbids copying, can be named as a link, and nothing of it is copied; nothing of the Cornell Lab's sites (eBird, All About Birds) is on a page but links. Old plates and paintings are shown as they are, where they are in the public domain or under a free licence. A picture that you made yourself goes with the "Bird art" form, [above](#sending-your-own-picture).

The maintainer reads what you send, with the help of an AI assistant. Each fact is checked against the source you name for it, and what holds is written into the format that every bird's page has. You get an answer in the issue, and nothing is shown on Wingsearch before that. What you send may be shortened, reworded or not used.

## Submit a pull request
1. Make your change, add tests, and make sure the tests still pass.
1. Make sure to test the app locally.
1. Create a new branch: `git checkout -b my-branch-name`.
1. Push to your fork and [submit a pull request][pr].
1. Pat your self on the back and wait for your pull request to be reviewed and merged.
