# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Wingsearch is a client-side search app for the Wingspan board game card collection, published as a PWA at https://navarog.github.io/wingsearch/. There is no backend — all card data ships as JSON bundled into the app, and all searching/filtering happens in the NgRx reducer.

Angular 22 + NgRx 22 + Angular Material, TypeScript 6.0, SCSS. Node 22 / npm 10 (see `engines` and `.nvmrc`, pinned to v22.23.2). Upgraded from Angular 9 / Node 14 on 2026-08-30 in one hand-written step — see "The Angular 22 upgrade" below for what that means for anything you read in an older commit.

## Commands

```bash
npm start              # dev server on :4200
npm run test:ci        # specs in headless Chrome, non-interactive (what CI runs)
npm run test:data      # node --test checks that need the filesystem (CI runs these too)
npm test               # specs in watch mode
npm run lint           # eslint (angular-eslint); clean, and blocking in CI — keep it that way
npm run preview        # build + serve an exact production replica (see below)
npm run build-pages    # production build into dist/wingsearch, plus the card pages and their preview pictures (what CI deploys)
npm run test:pages     # node --test over that build: card pages, preview pictures, sitemap.xml, robots.txt (build first)
npm run test:e2e       # browser smoke tests against that build (build it first)
npm run visual:diff -- <base-site> <head-site> [out]   # screenshot comparison of two builds
```

Docker alternative (avoids installing Node 22 locally): `docker compose up` serves the dev server on `$WEB_PORT` (default 8080) with `src/` mounted read-only.

### Verifying a change looks right in production

`npm run preview` builds with the real `/wingsearch/` base href into `.preview/wingsearch/` and serves the *parent* directory, so the app is reachable at **http://localhost:8080/wingsearch/** and behaves exactly as it does live. Use this rather than `build-local` + `http-server`, which serve at base href `/` and therefore cannot reproduce subpath asset or routing bugs. `npm run serve-preview` re-serves an existing build without rebuilding.

### Tests

`src/app/store/app.reducer.spec.ts` holds 93 characterization specs covering text search, every attribute filter, the bonus-card filter branch, pagination, the `setLanguage`/`resetLanguage` round trip, what a language change does to an active bonus filter, and the rulings view (~91% statement coverage of the store). `src/app/store/carousel-bonuses.spec.ts` pins the detail dialogs' bonus carousels. `src/app/store/app.effects.spec.ts` constructs `AppEffects` for real against `HttpTestingController`; it exists because the one effect is a class field initialized from a constructor parameter property, which a compiler-flag default silently broke during the Angular 22 upgrade (see below). `src/app/store/fan-art.spec.ts`, `bird-card-detail.component.spec.ts` and `search.component.spec.ts` cover the Fan Art Pack filter and detail section; the two component specs are the first to render or construct a component outside the store, and they are why the coverage figure now includes component files. `search.component.spec.ts` also renders the real search template, to cover the toggle's keyboard handling. `src/app/analytics.service.spec.ts` pins the consent rules below against the test browser's real `document.cookie`. `src/app/ruling-source.pipe.spec.ts` checks that every site the rulings cite has a spoken name (see "Routing and card detail"). `src/app/store/ruling-finder.spec.ts` holds the rules question search to its fixture, in every language of the site (see "The rules question page"), and the two specs in `src/app/ruling-finder/` render that page's template and drive its opening and closing.

These specs deliberately **pin current behaviour, including where it is wrong**. Known-buggy behaviour is pinned with a comment naming the issue rather than corrected, so a fix is always a deliberate test change. Don't "fix" a failing spec by loosening the assertion — work out which side is wrong first.

`test/*.test.mjs` holds checks that are not Karma specs and run under `node --test` (`npm run test:data`), as their own CI step. `test/extra-assets.test.mjs` is one because it has to list directories, which a spec in the browser cannot: it asserts that `extra-assets.json` lists exactly the `.webp` files in each `cards/birds-<pack>` directory, in both directions, and that `scripts/images/index-extra-assets.sh` regenerates it unchanged.

Angular schematics are configured with `skipTests: true`, so generated components come without specs.

The Karma specs do not render the app shell. A green suite plus a green AOT build **does not** mean the page works — the upgrade below produced exactly that state while serving a blank page. The browser smoke tests in [e2e/](e2e/README.md) close that gap: Playwright loads the `build-pages` output under `/wingsearch/`, served the way GitHub Pages serves it (`e2e/pages-server.mjs`, `404.html` fallback with status 404 included), at 1280×800 and 390×844, and checks cards render, the cookie banner (nothing reaches an analytics host before an answer; Accept requests the GA4 tag once, Decline requests nothing), search, a filter, the card dialog, a `/card/<id>` deep link, a language switch, the closest-name note for a misspelt search, the species links in a bird's dialog (the addresses, a new tab, and no request to those sites), Back/Forward between cards (the dialog shows the card the address names, the list keeps its scroll position and focus returns to the tile), the keyboard and screen-reader names (Enter and Space open each kind of card from its tile, the dialog takes the focus and is named after the card, and the icon-only controls have names), the rules question page (a question shows its ruling with the card link and the source link, a shared link, the two ways of saying nothing fits, Back and close from a result's card with the question and the reader's place kept, the keyboard, and the card search before, during and after), and that with the cookie banner unanswered every control of the open filter panel takes its own taps. Every test also fails on an uncaught error, a console error, a failed request for the site's own files, or an analytics request that was not blocked. In CI they run after the build, so the deploy cannot run when they fail. Locally:

```bash
npm run build-pages && npm run test:e2e
```

Reintroducing the upgrade's class-field bug in `AppEffects`, or renaming the root component's selector (which the Karma suite does not notice), turns them all red with the error in the output. Still serve the real artifact and look at it before shipping anything that touches bootstrap, module providers, or a compiler flag — the tests check behaviour, not looks:

```bash
npm run preview   # then http://localhost:8080/wingsearch/
```

**Visual comparison.** On a pull request CI also builds the base commit and the head and runs `e2e/visual-diff.mjs`, which screenshots twelve fixed views in both, in the same browser, and prints the changed-pixel share per view in the job summary, with side-by-side images in the `visual-diff` artifact. It reports and never fails the build. No baseline images are committed, because shots from two machines differ in font rendering before anything has changed. To run it locally, build the base in a second worktree — the commands are in [e2e/README.md](e2e/README.md).

## The Angular 22 upgrade

Angular 9 → 22, NgRx 10 → 22, TypeScript 3.8 → 6.0, Node 14 → 22, tslint → eslint, webpack → esbuild, done by hand on 2026-08-30 (branch `upgrade/angular`). The sequential `ng update` chain was not used and could not be: the CLI it installs to run the first hop already refuses to start on Node 14, and v15's Material MDC migration only emits the `legacy-*` imports that v17 deleted, so the MDC work was manual either way.

What this costs you when reading older material: anything written before this date about the toolchain — Node 14, npm 6, `lockfileVersion 1`, `tslint.json`, `src/polyfills.ts`, `src/test.ts`, `platformBrowserDynamic`, `browserslist`, `mat.core()`, `mat-chip-list` — is describing a stack that no longer exists. The lockfile is deliberately rewritten at lockfileVersion 3; the old warning not to touch it is void.

Deliberately kept out of the upgrade commit so that each is reviewable on its own. Landed since, as follow-ups on the same branch: `inject()` instead of constructor DI (`ng generate @angular/core:inject`, which also let `useDefineForClassFields` go back to the default — see below), and `@if`/`@for` instead of `*ngIf`/`*ngFor` (`ng generate @angular/core:control-flow`; every template, one commit, `prefer-control-flow` blocking afterwards). Still open: standalone components (every declarable carries `standalone: false`), `strict`/`strictTemplates`, and flexsearch 0.8's `Document` API (pinned at exactly 0.6.32 because 0.8 changes what the search returns). The lint rules covering the not-yet-done migrations are switched off in `eslint.config.js` with a note saying so; turn each back on in the commit that does the migration.

Two things bite anyone repeating this kind of change:

- **`useDefineForClassFields`.** An ES2022 target defaults it to `true`, which emits native class fields, which run *before* the constructor body rather than after it. `AppEffects.loadLanguage$ = createEffect(() => this.actions$.pipe(...))` therefore read an `undefined` constructor parameter property and threw during bootstrap — a blank page and one console line, with the build and all 119 specs green. The `inject()` migration removed the hazard rather than working around it (native fields initialize in declaration order, and the DI fields are declared first), so the flag is back at the modern default and `tsconfig.json` no longer pins it. `app.effects.spec.ts` constructs the effect for real and fails if the field order regresses.
- **`--output-path` on the command line.** `angular.json` sets `outputPath` to `{base, browser: ""}` so `index.html` lands flat, which is what `404.html` copying and the Pages artifact path expect. Passing `--output-path` as a *string* resets `browser` to its default and buries the build in a `browser/` subdirectory. That is why `build-preview` uses a `preview` configuration rather than a flag, and why `build-pages` no longer passes one at all.

Measured against the Angular 9 baseline: **production build 81s → ~22s** (esbuild), `npm ci` ~20s, specs 119 → 124 at the same runtime. Bundle size barely moved — `main.js` gzips to 536 kB against the old 556 kB, about 3.5% — because the bundle is mostly card JSON, not framework. The `~338 kB` the CLI prints is its own brotli estimate and is not comparable to that gzip figure. `dist/wingsearch` is 97M, of which 87M is card art copied verbatim from `src/assets`; the fonts and CSS-referenced images that `--resourcesOutputPath=assets/generated` used to place under `assets/` now sit in `media/` (5.8M), still duplicating files that the wholesale `assets` copy also ships. Deduplicating that is Track D work, not upgrade work.

### Putting the Material 9 look back on the MDC components

MDC did not just restyle the components, it changed what they *are*, and the app's whole visual identity is the v9 one. What [src/styles.scss](src/styles.scss) does about that, and the two cascade rules that decide how:

- **Typography.** The M2 config now carries Roboto's own stack and MDC's letter-spacing (0.5px on body, 1.25px on buttons); v9 asked for `Roboto, "Helvetica Neue", sans-serif` with `letter-spacing: normal` at every level. Nothing in this app ever loads Roboto — no `@font-face`, no Google Fonts link — so the *second* name is the face every Material label actually renders in, and Material's current default stops at `sans-serif`, which on a Mac is the wider Helvetica. `$wingsearch-typography` restores both; the `@each` after it is only there because the config carries a bare `font-family` key alongside the per-level maps.
- **The form fields.** Every field in the app was `appearance="standard"`: a bare underline, flush left, `font-size: inherit` with a 1.125 line-height, subscript at 75% of that. MDC deleted that appearance, so they are `fill` — a *box*, inset 16px, a fixed 56px tall, hard-coded 16/24 text and 12/20 subscript. Every label therefore sat 16px right of its own underline and printed a size larger than the field's text. The block that undoes it is v9's own numbers in em of the field's font size, which is why they hold for both the 15px field in the panel header and the 14px ones in the body. Two MDC facts inside it are worth knowing before touching a select: it reads its own trigger typography tokens (16px/24px) rather than inheriting the field's, and the dropdown arrow lives in a fixed 24px box that ends up setting the field's height.
- **Material's component CSS is injected after `styles.scss`, so an equal-specificity rule of ours loses.** There are two ways through and the choice is not cosmetic. Setting **the token the framework declaration reads** always wins, because custom properties resolve per element rather than per rule — that is how the dialog's content padding and the form field's hover/focus state layer are dealt with. Raising **specificity** works where there is no token (`mat-form-field.mat-mdc-form-field` for `font-size: inherit`). What does *not* work is re-declaring the property at the same specificity, which is why `.mat-mdc-form-field-focus-overlay { background-color: transparent }` left a grey box round the language select for a build.
- **A CSS-wide keyword in a custom property is not what you meant.** `--mat-form-field-container-text-size: inherit` makes the *custom property* inherit — 16px from `html` — not `font-size: inherit`. Where the value has to be relative, the declaration has to be real.
- Two component-level v9 restorations that are not CSS: `iconPositionEnd` on the Reset button's `mat-icon`, because MDC's button template projects icons *before* the label, and `MAT_SELECT_CONFIG` with `hideSingleSelectionIndicator` in `app.module.ts`, because a single-selection option gained a trailing checkmark in v15 and the language and asset-pack lists are already keyed by flag and artwork.

Since none of this is covered by a spec — the suite does not render the shell — measure it. Every number above was checked against the live v9 site with CDP alongside `npm run preview`, not eyeballed.

## Deployment

`.github/workflows/ci.yml` owns the build. Every PR and every push to master installs from the lockfile, lints, runs the specs, builds, runs `test:pages` on the build, and runs the browser smoke tests against it; pull requests also get the visual comparison against their base. On master the `deploy` job runs as soon as the build job has passed, so **a push to master goes live a few minutes later**: nothing in the workflow waits for an approval, and each of the ten master pushes of 3 Dec 2026 was live two to four minutes after the push. The job deploys to the `github-pages` environment; a required reviewer on that environment would add a wait, but that is a repository setting the workflow cannot show (not checked). Every run also uploads the built site as a downloadable artifact for local inspection.

Lint is blocking as of 2026-08-30, when the 172-violation backlog was cleared. 159 of those were `ng lint --fix`; the 13 judgement calls are described in the commit that cleared them.

Running Claude itself from CI — `@claude` on the issues, a scheduled rulings refresh — is scoped out in [.github/AUTOMATION.md](.github/AUTOMATION.md) and **not installed**: there is no `claude.yml`, and the blocker is which AWS account owns the Bedrock role, not the workflow. Read that file before adding one; a public repo means anyone can start the run, and the docs' own hazards apply here.

### A real page for every card

The app is a single-page app, and Pages used to answer every `/card/<id>` link from `404.html` — with **status 404**, so no search engine indexed a card and a shared link previewed as the home page. After `ng build`, `build-pages` (and `build-preview`) run [tools/card-pages/card-pages.mjs](tools/card-pages/card-pages.mjs), which writes:

- **`card/<id>.html` for every card** — 707 birds, 40 hummingbirds, 61 bonus cards; the arrays `selectCard` resolves `/card/:id` against. Each is the built `index.html` with its own `<title>`, description, canonical URL and `og:`/`twitter:` tags, and a plain-HTML summary of the card inside `<app-root>`. Pages serves `card/<id>.html` for the extensionless `/card/<id>` with status 200 (checked: the live `/wingsearch/index` answers 200 from `index.html`), so existing links keep their URL and no redirect is involved. Do **not** switch to `card/<id>/index.html`: Pages answers a directory URL without its trailing slash with a redirect to the slashed one, so every existing link would bounce.
- **`rulings.html`** — the same for the one other route, `/rulings` (see "The rules question page"): the shell with its own title, description and canonical URL, and two sentences inside `<app-root>`. One file serves every question, because the question is read from `?q=` by the app. `RulingFinderLinkComponent` puts `HOME_TITLE` back when the person leaves the page, as `DisplayComponent` does for a card. It keeps the site's picture: there is nothing card-shaped to draw.
- **`sitemap.xml`** — the home page, the rules question page and every card page, absolute URLs under `https://navarog.github.io/wingsearch/`.
- **`robots.txt`** — allows everything and names the sitemap. Crawlers only read `robots.txt` at the root of a host, and `navarog.github.io/robots.txt` is not this repo's to write, so this file decides nothing; the sitemap reaches search engines by being submitted to them.

Things that hold this together:

- **Angular empties `<app-root>` when it boots**, so the summary is what a crawler, a link preview or a reader without JavaScript sees, and what a person sees for the moment before the bundle runs (~300 ms locally); after boot the page is exactly the home page with the card's dialog open, as before. The summary is styled by `.card-summary` in `styles.scss`.
- **It is a copy of the shell, not a prerender.** Nothing runs the app on a server, so nothing in the app has to be server-safe. The generator refuses (throws) if `index.html` loses the `<title>`, the description tags or an empty `<app-root>` it rewrites.
- **The data comes from the build's own `assets/data`**, i.e. what the build ships. Card ids are positional (see "Card IDs are positional"), so the URLs inherit their stability: a regenerated `master.json` that shifts ids also moves every sitemap URL and every indexed page. `i18n.spec.ts` fails on such a shift until the translation sheets are re-synced, which is the moment to notice it.
- **The service worker is unaffected.** The card pages are not in `ngsw.json` (`test:pages` checks), and once the worker is installed it answers a `/card/<id>` navigation from its cached `index.html`, exactly as it did when the URL came through `404.html`. The per-card head tags matter only to clients without the worker, which is every crawler.
- **English only.** Language is a cookie, not a URL, so there is one page per card. Every page also inlines the build's ~56 kB of critical CSS, which is most of the 46.8 MiB the 808 pages add to `dist/wingsearch` (6.4 MiB gzipped).
- **Every card page has its own link-preview picture.** After `card-pages.mjs`, `build-pages` and `build-preview` run [tools/card-pages/card-previews.mjs](tools/card-pages/card-previews.mjs), which writes `preview/<id>.jpg` (1200×630) for every card; the page's `og:image` and `twitter:image` name it, with its size, type and alt text. The card in it is drawn by the app: the script opens the build in headless Chromium (the smoke tests' browser, so **`build-pages` now needs `npx playwright install chromium`**, and CI installs it before the build), opens each card's dialog with the card held at 365×570, and copies the card component onto a frame with the site name and "Unofficial fan site". Every request is answered from the build directory except the three card fonts `styles.scss` imports from Google Fonts (Jost, Open Sans, Pangolin), which are fetched as a visitor's browser fetches them; everything else is refused, so no analytics hit can be sent. If those fonts do not load, the build fails rather than drawing 808 pictures in a fallback face. Things to know before touching it:
  - **It reads the app's DOM**: `.card-detail-panel .card-content > app-bird-card` (and the hummingbird and bonus components), and `.cdk-overlay-container`. Renaming those fails the build with a message naming the card; it does not silently produce wrong pictures.
  - **Each card goes by way of the home page** (`/` then `/card/<id>`, both as popstate). Going straight from one bird to the next reuses the open dialog; that used to leave the OnPush dialog showing the previous bird (see "Routing and card detail"), and the detour also keeps every picture drawn from a freshly opened dialog.
  - **JPEG at quality 60 on a flat background**, to stay under 40 MB for 808 pictures: 36.4 MB measured, largest 53.4 kB (quality 75: 44.8 MB). Not every unfurler reads WebP, and PNG came to ~190 kB a picture. `test:pages` checks that every page names an existing 1200×630 JPEG of at most 80 kB, 40 MB in all, and `card-previews.test.mjs` checks the text fits on the longest name, the longest power text and the longest bonus cards.
  - **The pictures use the app's own text fitting.** The bonus cards' explanation and `(x% of cards)` lines are sized by `FitTextDirective` (see "Cards size their own typography"), which used to drop them to its 7px minimum whenever Jost was loaded; 48 of the 61 bonus pictures showed that. `card-previews.test.mjs` now requires the longest bonus card's smallest text to be at least 11px.
  - 808 pictures take ~33 s with four pages on four cores. **English only**, like the pages: following the language would need a page per language (the language is a cookie, which a crawler never sends), the `language` cookie set in the renderer's context, translated frame strings, and about 36 MB per language.
- **The tab title.** A card page is served with that card's title, and the app itself never set one, so `DisplayComponent` puts `HOME_TITLE` back once the person closes the dialog or moves to another card — the title the tab always had before. `HOME_TITLE` must equal `src/index.html`'s `<title>`; `test:pages` checks it, and `display.component.spec.ts` pins when it is restored.

[tools/card-pages/build-output.test.mjs](tools/card-pages/build-output.test.mjs) checks the build: a page for every card id and no other, each naming its card and its own preview picture, `rulings.html` named after the route in `router.ts`, unique titles and descriptions, the sitemap listing exactly those URLs, no relative link to a missing file, the same bundles as `index.html`, `404.html` still the shell. It fails rather than skips when there is no build. `PAGES_DIR=.preview/wingsearch npm run test:pages` checks a preview build instead. Note `npm run preview` serves with http-server, which answers an unknown path under `/wingsearch/` with an empty 404 instead of `wingsearch/404.html`; Pages serves the project's `404.html`.

The site used to be published by committing a production build into `docs/` (`npm run build-prod` + a "Publish changes" commit) and pointing Pages at that directory. Both the directory and the script are gone as of the first Actions deploy (run 33307156204, 2026-08-30) — never re-add a committed build artifact. Old commits still contain `docs/`, so `git log`/`git blame` over that path will turn up ~2300 files of generated output; ignore them.

## Architecture

### One reducer does everything

[src/app/store/app.reducer.ts](src/app/store/app.reducer.ts) holds essentially all business logic. There are no feature stores and only one non-trivial effect.

The `search` action carries the *entire* query object (`SearchQuery` in `app.interfaces.ts`: text, selected bonus cards, expansions, promo packs, habitat/type toggles, egg/point/wingspan/food-cost ranges, colors, food, nest, beak direction) — [src/app/search/search.component.ts](src/app/search/search.component.ts) owns that object as mutable component state and re-dispatches the whole thing on every control change. The reducer runs it through `applySearch`, which is the whole pipeline and is also what the two language handlers call (see below), and stores the query it ran in `state.query`. The steps are:

1. Runs the FlexSearch text query across bird fields (`Common name`, `Scientific name`, `Power text`) and bonus fields (`Bonus card`, `Condition`, `VP`), unioning results.
2. Falls back to the full card list when the query is empty.
3. If bonus cards are selected as filters, drops all bonus cards from the result and keeps only birds satisfying every selected bonus predicate; otherwise appends matching bonus cards.
4. Applies the remaining attribute filters in sequence — habitat first, then the card-type toggles, which are deliberately two passes because the rulings view needs the set between them (see below).
5. Prepends matching rulings when `query.stats.rulings` is on.
6. If the result is empty and the text query matched nothing at all (no bird or ruling text, and no bonus card text — which is only searched when no bonus card is selected, so with one selected a query matching only bonus-card text counts as matching nothing), shows the closest card *names* instead and sets `state.suggestionsFor` to the query, which `DisplayComponent` turns into a "No card matches … Showing the closest names instead." note. Steps 3–5 are `narrowResults`, run again over those guesses so a guess is never a card the filters exclude: the 60 closest names are filtered, then cut to 6, so filtering out the very closest does not leave the page empty.
7. Recomputes `displayedStats` and re-paginates.

Step 6 is in [src/app/store/name-suggest.ts](src/app/store/name-suggest.ts): edit distance over every run of words in each card's name in the current language and its English name, not FlexSearch (0.6 has no edit distance; its phonetic encoders reached 25–53% on the typo set). Because it only runs when the result would otherwise be empty, it cannot change what a working query returns, and `typo-search.spec.ts` holds it to that: 101 control queries must return exactly what they returned before suggestions existed (`typo-search.controls.json`, a frozen snapshot — never regenerate it to make the spec pass), and the hit rate on 1152 generated misspellings (`typo-search.fixture.json`, from `scripts/search/typo-fixture.mjs`) must not fall. An exact name match (an English name on a translated site, any Japanese name, which the text search does not find at all) is shown without the note.

Pagination is manual: `SLICE_WINDOW = 18`. Results are split into `displayedCards` (rendered) and `displayedCardsHidden` (rest); `ngx-infinite-scroll` in [src/app/display/display.component.ts](src/app/display/display.component.ts) dispatches `scroll` to move the next 18 across, and `scrollDisabled` flips true when the hidden list empties.

Step 1 goes through a lazy wrapper. `birdCardsSearch`/`bonusCardsSearch` in [src/app/store/cards-search.ts](src/app/store/cards-search.ts) no longer return a FlexSearch index — they return an object with a `search` method that builds one on first use, because `initialState` is a module-level const and constructing the bird index is 24–43 ms of synchronous work (747 cards, three fields, `Power text` at `resolution: 9` doing nearly all of it) that used to run before Angular bootstrapped, for a first view that consults no index at all. Two details make it work:

- **The empty-query short-circuit is the point, not the laziness.** `SearchComponent`'s constructor dispatches `search` with an empty query immediately, and the reducer runs that through both indexes, so deferring alone would have bought nothing. FlexSearch answers `[]` for a falsy query on every field of both indexes, so the wrapper answers `[]` itself — the same answer, not an approximation.
- **That startup empty query is also the warm-up cue.** It schedules construction via `requestIdleCallback`, or a 1 s `setTimeout` where that doesn't exist (Safari before 17.4). Without warming the first keystroke costs 48–82 ms; with it, 8–10 ms, the same as when the index was built at load.

Measured in headless Chrome at 1400×1000, first card in the DOM went 199–206 ms → 159–171 ms with no change to FCP. A language change replaces both wrappers with cold ones, and because `setLanguage`/`resetLanguage` re-run the stored query through them, an empty query re-arms the idle warm-up there too.

### Why the language handlers re-run the search

Four bonus cards — Anatomist, Cartographer, Historian, Photographer — match on the bird's *name*, so the flag is per-language data: every `i18n/*.json` carries its own `Anatomist`/`Cartographer`/`Historian`/`Photographer` value per bird, and `translateBirds` overwrites the English one (absent means the bird stops qualifying). A language change therefore changes *which birds match a bonus filter*, and a text query means something different against the translated index.

Both handlers used to translate the previous result set card by card, so an active bonus filter kept listing whichever birds qualified in the language you came from (issue #38, and the abandoned PR #44 against a 2022 tree). They now build the translated card arrays and indexes and hand them to `applySearch` with `{ ...state.query, expansion: action.expansion }` — the action's expansion wins so the `ROOT_EFFECTS_INIT` path, which reads it from the cookies, still applies. That is what `AppState.query` exists for. Consequences worth knowing:

- `state.query` starts as `UNFILTERED_QUERY`, deliberately more permissive than the search form's own defaults (open ranges instead of 0–6 eggs, 0–9 points, 0–500 wingspan, 0–3 food) so it can never drift out of step with the form and start excluding cards. It is only ever the starting value: `SearchComponent`'s constructor dispatches the real form state synchronously during bootstrap, which strictly precedes the effect's HTTP response.
- Results now follow the query into the new language, so a text search for `Osprey` no longer matches anything in the German index when you switch, rather than freezing the English match set. (Osprey still shows — as Fischadler — because the name suggestions of step 6 know English names in every language and an exact one is shown without the note; the text search itself goes empty.) That is deliberate — the old set was already inconsistent with the search box and changed silently on the next keystroke.
- `resetLanguage` no longer re-sorts, because it restores the module-level English arrays, which are already in English order. Card order after it therefore matches a fresh English load exactly (hummingbirds after the birds rather than merged in among them).

### The rulings view

Issue #46: the rules of the game the detail dialogs show per card, searchable from the ruling end. The gavel toggle (off by default, in the search form's right-hand column) adds them to the result list; nothing else about the search changes.

[src/app/store/rulings.ts](src/app/store/rulings.ts) inverts the corpus. Cards carry their rulings (`rulings` written about that card, `additionalRulings` fanned out by `general_map.py`), and each of the 58 general rulings therefore repeats on many cards: grouping them back gives **57 distinct rulings out of 2028 attachments**. Details that bite:

- **Only the general rulings are in it.** The 411 card-specific ones are already on their card, in its detail dialog, which is where a player looking that bird up will find them; in a flat list they buried the 57 rules a rulings view exists to answer. So the corpus is `additionalRulings` only — `card.rulings` is deliberately not read here — and every ruling card therefore has a `name`.

- The corpus is built from the cards, so it reads whatever `card-data.ts` resolved — see the data-pipeline section for why a bird stores a row index rather than the ruling.
- **A ruling is identified by id *and* text, never id alone.** Three ids (`20201003`, `20201116a`, `20210199a`) carry more than one general row (two, two and three), and `20201116a`'s two rows have *identical* text under two headings — so the corpus has 57 rulings for 58 rows, and that one's headings are joined (`End of Round Reference / Game end`) instead of one silently winning. Headings are not unique either: eleven of them cover between two and four rulings, which is what the corpus is sorted by (then by the first card each reaches).
- **Six general rulings reach no card** (goal-tile scoring, end-of-round order). They become ruling cards with `cards: []`, immune to every set filter, narrowable only by text.
- **Not in `AppState`.** `rulingCorpus` memoizes on the bird array's identity in a `WeakMap`. Building is ~1.4 ms warm but ~9.5 ms on a cold JIT — the same order as the bird index `cards-search.ts` goes to some length to defer — and `initialState` is evaluated during initial script evaluation, so a view that is off by default would otherwise be paid for by every session. Keying on the array means `setLanguage` rebuilds for free and `resetLanguage` lands back on the English corpus it already had.
- **Inclusion is a union, not a filter**: a ruling shows if its own text/heading matches the query *or* it is attached to a card that survived. So typing a bird name surfaces its rulings and typing rule words surfaces the rulings, without the player having to know which they did.
- **Two different card sets.** Membership is judged against the result *before* the card-type toggles, so switching birds/bonuses/hummingbirds all off gives a rulings-only view rather than nothing. Each ruling's own "applies to" list is narrowed only by expansion/promo, so a ruling covering 63 birds still says so instead of listing the one bird you typed — but an Americas ruling disappears with Americas unchecked.
- Rulings are **prepended**. With ~800 cards, appending would put them 45 scroll pages down.

`RulingCardComponent` renders each as a full-width panel (`grid-column: 1 / -1`) above the card grid rather than in a 28:43 tile, and opens no dialog — there is no `/ruling/:id` route. Headings go through `IconizePipe` like the body, because some of them are written in icons.

`app.reducer.spec.ts` pins `TOTAL_RULINGS = 57`, the joined name, and the 6 card-less ones. Those numbers move whenever `rulings.tsv` or a general predicate changes, exactly like `rulings.spec.ts`'s per-ruling counts — update both in the same commit and say why.

### The rules question page

`/rulings`: a question typed in plain words, and under it the rulings the site holds that come closest to it, best first. Not the rulings view above. That one adds rulings to the card search's result by the search's own text matching; this one ranks every ruling against a sentence and shows nothing else. **Nothing on it is written by the app**: a result is a ruling's stored text, the cards it is filed under (links to `/card/<id>`) and its source as the card dialogs link it. An offline experiment on the publisher's FAQ threads settled that before any of this was built: no generated answer on the site, a search that shows existing rulings, yes.

[src/app/store/ruling-finder.ts](src/app/store/ruling-finder.ts) is the search:

- **468 documents, indexed in the browser.** The 411 rulings written about named cards (`card.rulings`, grouped by id and text because a row can be filed under up to nine cards; this is the half `rulings.ts` deliberately leaves out) and the 57 general ones from `buildRulingCards`. Nothing is shipped for it and nothing is built at startup: the rulings are collected when the page is first opened (its introduction names their number), and the index is built in idle time once the page is open (`warm()`, by `requestIdleCallback` or a 1 s `setTimeout`, as `cards-search.ts` warms the card index), or by the first question if that comes sooner. Both are memoized on the bird array like `rulingCorpus`. With the CPU slowed four times the first letter typed takes 27–61 ms to the next frame when the index was warmed, and 77–119 ms when the letter had to build it (seven loads at each of the two sizes).
- **Okapi BM25 (k1 1.2, b 0.75) over a ruling's words and its cards' English names, plus a boost for a named card.** `namedIn` finds card names in the question, in English and in the language in use; case, hyphens, apostrophes, diacritics and a plural are ignored, and "Bird Feeder" is the bonus card only beside the word "bonus". **A card named in the language in use is read as its English name**: the translated name's words leave the question and the English ones take their place, so `Kolkrabe` finds exactly what `Common Raven` finds (the rulings are English, and without this the name was recognised and its rulings then dropped for sharing no word with the question). Names and words keep the letters of every script, so a Ukrainian or Japanese name is a name too; when only `a-z` counted, a Ukrainian name with one Latin letter in it was the name `a`. A translated name made only of words the rulings themselves use is not a name (German `Star`, the Common Starling; Dutch `Keep`, the Brambling), unless they are words of the card's own English name (`Rosella`). A ruling written about a named card gets `NAMED_BOOST`; a general ruling on that card's page gets `NAMED_GENERAL_BOOST` if it already shares a word. The fixture cannot show what this is for, because its questions are short; `ruling-finder.spec.ts` therefore asks three long tellings about each of the 284 cards that have rulings, where the boost is the difference between 281, 281 and 247 cards whose own ruling comes first and 163, 153 and 65.
- **The same page in every language.** Two rulings with the same score are ordered by id and text, not by their place in the corpus: the corpus follows the cards, which every language sorts by its own names, and a shared link has to show the same rulings whatever the reader's language. `ruling-finder.spec.ts` asks every fixture question in all eleven languages and requires the English page, and asks about each of the 284 cards by its translated name.
- **Tried and left out**, each because it moved at most two of 154 forum questions: counting card names twice, a list of player synonyms, folding near-identical rulings into one, other values of k1 and b. Adding the cards' power text made the fixture worse. A fuller stemmer (`cache`/`cached`, `bonus`/`bonuses`) put the ruling first for three more of the 154 and one fixture question out of the first ten. Do not add one of these back without measuring it.
- **"Close" is a share of words, never "answers".** `coverage` is the share of the question's words a ruling holds, `ruleCoverage` the share of the ruling's words the question holds, both weighted by rarity. A ruling is close at 0.7 of the first or 0.45 of the second. The page is close when one of its first three rulings is; it then shows those three and any further close one among the first ten. Otherwise it says that no ruling is close and shows at most three as "the nearest by wording". Neither page shows a ruling whose shares are both under 0.2: the second and third of a close page can share one word with the question, and under "the closest rulings" they read as if they had something to say. At 0.65 two of the fixture's unanswerable questions turn close.
- **The known hole is pinned, not hidden.** A ruling can hold every word of a question and be about something else; the fixture's three `limits` are such questions, and the spec asserts the page calls them close. The line above the results ("not an answer to your question") is the answer to that, which is why it must stay.
- **The fixture is written for the spec**: `ruling-finder.fixture.json`, 70 questions each with the ruling that settles it, 21 that no ruling settles, 3 limits. Its hit rates (first for 61, first three for 68, first ten for all 70; none of the 21 close) are floors in the spec. Add to it only questions you wrote: the forum threads the rulings came from are other people's comments, and a question copied from one would also be a test the ruling passes by sharing its source's wording.

[src/app/ruling-finder/](src/app/ruling-finder/) is the page:

- **A dialog over the list, driven by the address alone.** `RulingFinderLinkComponent` (the link under the search panel) listens to `selectRulingQuestion` and keeps the dialog open exactly while the address is `/rulings`. The question is `?q=`, written with `replaceUrl` 400 ms after the typing rests (Safari allows 100 history changes in 30 seconds). A click on the link, a shared link, Back and Forward are therefore one path, and closing the dialog is navigating to `/`.
- **The CDK's `Dialog`, not `MatDialog`.** `DisplayComponent` calls `MatDialog.closeAll()` whenever the address stops naming a card, which would close this one too. `MatDialog` is built on the CDK service, so the focus trap, Escape, the backdrop and the return of focus are the same. The pane is sized in `styles.scss`, by `.cdk-overlay-pane.ruling-finder-panel`: with the one class the CDK's own `max-height: 100%`, injected later, won, and a long page ran off the bottom of a screen that cannot scroll (see "Putting the Material 9 look back" for the cascade rule). It hangs from the top because its height changes at every letter and a centred pane would move the box.
- **The two dialogs must not overlap in time.** The block scroll strategy pins the page only if nobody has; a second dialog opened over a first pins nothing, and the page is free once the first closes. So the link component subscribes in its constructor, which is before `DisplayComponent` subscribes in `ngOnInit`: on the way to a card the question's dialog is gone before the card's opens. On the way Back it waits for `Dialog.afterAllClosed`. `e2e/rules-question.spec.ts` checks the page is pinned on both sides.
- **The address is brought up to date when the box is left** (`blur`), and when the results are touched (`pointerdown`: a phone can leave the cursor in the box when a link is tapped). A result followed inside the 400 ms would otherwise leave the old address behind it, and that entry is where Back and closing the card return to.
- **The reader's place survives a card.** The dialog is closed for the card and built again on the way back. When the address takes it away, `RulingFinderLinkComponent` asks it for its `place()` (how far down the results, which card link had the focus, which card lists were open) and hands that back when the same question returns, as the list keeps its scroll position and gives the focus back to the tile. Closed by the person, or opened on another question, it starts at the top.
- **Closing a card goes back to where it was opened from.** `DisplayComponent.returnUrl` is the last address that was not a card, so a card opened from a result closes onto the question. `leaveCard()` navigates only when the person closed the dialog: when `closeAll()` closed it the address has already moved on, and navigating from there used to be harmless only because the list was the one place to be.
- **English strings, on purpose not in the translation sheets.** The rulings are English in every language, like the headings above them in the card dialogs. The card links carry the names of the language in use, and the search knows a card by both names.
- **The link costs a line on a phone.** Below 850px it is a 48px row between the search panel and the cards. From 850px it sits in the foot of the space the search panel keeps free, and the cards start where they always did: `app-search + app-ruling-finder-link` in `app.component.scss` pulls it up by its own height and margin. That rule asks for the link to follow the panel directly, because on a first visit the cookie question is in that space (see "Cookies, consent, and preferences"); a link pulled up behind the question would lie over its Accept button on a screen 850 to about 1000px wide. With the question there the link follows it in the flow, on every width, and `e2e/rules-question.spec.ts` checks the two are clear of each other at 1280, 900 and 390px.
- **The question is in the address**, so for a visitor who accepted analytics it is in whatever GA4 records of the address. Whether the property records history changes was not checked.

### Card model and the CardType discriminator

Bird cards, hummingbird cards, and bonus cards live in the same arrays and are distinguished by a `CardType` field (`'Bird' | 'Hummingbird' | 'Bonus'`, plus `'Ruling'` for the synthetic cards above) via the type guards in [src/app/store/app.interfaces.ts](src/app/store/app.interfaces.ts) (`isBirdCard`, `isHummingbirdCard`, `isBirdOrHummingbirdCard`, `isBonusCard`). Hummingbirds share the `BirdCard` interface but the notebook synthesizes their missing fields (0 VP, no nest, all three habitats, etc.). `state.birdCards` is always birds **and** hummingbirds concatenated — most filter code must therefore branch on the guards rather than assuming a shape.

The reducer is full of `// @ts-ignore`: the JSON imports are typed structurally by `resolveJsonModule` and don't line up with the hand-written interfaces. Match the existing style rather than trying to fix the typing wholesale.

### Card IDs are positional and load-bearing

The Python pipeline assigns `id` from *sorted row position* (`master.index + 2`, hummingbirds `index + 20`). Those ids are used as:

- URL segments (`/card/:id`)
- keys in every `src/assets/data/i18n/*.json` file (`birds`, `bonuses`, `goals` are keyed by id string)
- card art filenames (`src/assets/cards/birds/<id>.webp`, and the packs)
- keys in `bonusSearchMap` (bonus ids 1000–1060)
- FlexSearch document ids

So **inserting a bird into `wingspan-card-list.xlsx` shifts ids of later birds** and silently desynchronizes translations, artwork, and links. Regenerating data means checking all of those.

### Bonus card predicates

[src/app/store/bonus-search-map.ts](src/app/store/bonus-search-map.ts) maps each bonus card id to a `BonusMatch(isPercentage, callbackfn)`. `callbackfn` decides whether a bird qualifies; `isPercentage` says whether the card shows a "% of cards" figure. `dynamicPercentage(birds, expansion)` recomputes each bonus card's `%` against only the *currently enabled expansions*, so bonus cards are re-mapped through it wherever they're emitted (search, language change, and the `selectCard` router selector). Adding a bonus card requires a new entry here — cards without one will throw on filter.

### Internationalization

Runtime translation, not Angular i18n. There is no compile-time locale build.

- `AppEffects` ([src/app/store/app.effects.ts](src/app/store/app.effects.ts)) reacts to `ROOT_EFFECTS_INIT` and `changeLanguage`, reads the `language` cookie, HTTP-fetches `assets/data/i18n/<lang>.json`, and dispatches `[App] Set language`.
- `setLanguage` in the reducer merges translated fields over the English card (blank cells fall through to English via the `englishBirdCardsMap`/`englishBonusCardsMap` lookups), **re-sorts** cards with `localeCompare` for that locale, **rebuilds both FlexSearch indexes**, and **re-runs the stored query** (see "Why the language handlers re-run the search"). `resetLanguage` restores the English arrays and re-runs the query too.
- `TranslatePipe` translates static UI strings from the `other` sheet. It's both declared as a pipe and provided as a service, and components inject it directly (e.g. `bird-card.component.ts` for power titles). A missing or blank key falls back to the English string, so adding a `| translate` string breaks nothing — but nobody will ever translate it unless the row is also added to the `Other` sheet of `i18n/template.xlsx`. Add it there in the same commit, then run `scripts/transform/sync-i18n-sheets.py`, which propagates it into every language's `Other` sheet (before that existed, ten of the eleven were nine rows behind the template and no translator had ever been shown them). (One existing key, `of cards`, contains a non-breaking space; the pipe normalizes NBSP and friends to plain spaces when it builds its lookup, so don't "fix" the spreadsheet.)
- Card text embeds icon markers like `[forest]`, `[wetland]`, `[card]`; `IconizePipe` expands them into `<picture>` elements pointing at `assets/icons/png/<name>.webp`, with `dark`/`glow` variant maps. (The directory really is called `icons/png` and holds `.webp` files — see "The app serves WebP only" below.) Translators must preserve these markers — see [i18n/README.md](i18n/README.md) for the full icon table and sheet-by-sheet field docs.
- `parameters` (from the i18n file, falling back to `src/assets/data/parameters.json`) are per-language feature flags, e.g. `Show bonus cards match symbols`, which appends `[anatomist]`-style icons to bird names. Read as a plain truthy value, so any non-empty cell turns it on; Spanish is the only language that does. The `Parameters` sheet went undocumented for translators until the field tables in `i18n/README.md` grew a section for it.

  That flag was also a live trap. In every workbook but two it was written as the *formula* `=FALSE()` (Spanish: `=TRUE()`), and openpyxl keeps a formula while discarding the value Excel cached for it — so any tool that opened one of these files and saved it would silently turn Spanish's icons off. `sync-i18n-sheets.py` resolves every formula to its cached value before saving, which is why the flag cells are now plain booleans. If you write your own tooling against these workbooks, load them with `data_only=True` or you will lose it again.

### The spreadsheets drift from the card ids, and nothing used to notice

The translation workbooks are keyed by card id and maintained by hand, so they do not follow when a
regenerated `master.json` renumbers a bird. That failure is completely silent: the file is valid,
every id in it exists, and the app cheerfully shows one bird's translation under another bird's name.
It had been doing exactly that for five Oceania birds in all eleven languages for as long as Oceania
has been in the app (`Kākāpō` sorts after `Korimako` in the card data and before it in the sheets).

Two things guard it now:

- [scripts/transform/sync-i18n-sheets.py](scripts/transform/sync-i18n-sheets.py) syncs the Birds and
  Bonuses sheets of every workbook against `src/assets/data`: it moves a row to the id whose card
  carries its English name, rewrites the identification columns from the data, adds a row for every
  card that has none and any column the sheet lacks, and never touches a translation. `Other` and
  `Parameters` have no counterpart in the data, so missing rows there are copied from the template.
  `--check` reports drift and exits non-zero; it is idempotent, so a second run is a clean no-op. Run
  it after regenerating card data. It is maintainer tooling — like everything in `scripts/`, it never
  runs in CI.
- `src/app/store/i18n.spec.ts` asserts, for all eleven committed language files, that the
  `English name` stored against each id is the name that id actually has in the card data. This is
  the one thing about these files that no other spec can catch, and it runs in CI, which the script
  does not.

`English name` is kept in the generated JSON (the notebook drops `Expansion` and `Scientific name`)
precisely so that check is possible, and so a diff of a generated language file is readable.

The notebook also drops rows with nothing translated in them. Post-sync every sheet has all 747
cards, and a row holding only the English name that identifies it is indistinguishable from no row at
all — the merge skips nulls field by field — so shipping them cost ~850KB across the eleven files and
changed nothing on screen.

### Routing and card detail

`app-routing.module.ts` defines a single route `card/:id` (served as a real file per card, see "A real page for every card") that renders `AppComponent` itself — the detail view is a Material dialog, not a routed component. `selectCard` in [src/app/store/router.ts](src/app/store/router.ts) resolves the route param against the card arrays; `DisplayComponent` subscribes and opens/updates/closes dialogs with fixed dialog ids (`'0'` bird, `'1'` bonus, `'2'` hummingbird), navigating on close back to the last address that was not a card (the list, or the rules question the card was opened from). A card of the same kind as the open one goes to the open dialog's `showCard()`, which replaces `data`, scrolls the dialog back to the top (on a phone the dialog content scrolls, not the card) and marks the OnPush view for a check: assigning `data` from outside is not an input binding, so before that method existed Back and Forward between two birds moved the address and the store while the dialog kept the previous bird (a click inside the dialog, such as a ruling link, marked it as a side effect, which is why stepping forward worked). `DisplayComponent` also sets `history.scrollRestoration` on every `NavigationEnd`: `'manual'` on a card entry, `'auto'` on the list's. The page is pinned behind an open dialog, so the browser saves 0 for every card entry, and restoring that on Forward made the dialog record the top of the list as the place to return to. The mode is stored per history entry, which is why it is not simply `'manual'` everywhere: that also lost the list's position on a reload and on Back from another site. `e2e/back-forward.spec.ts` covers both. **Keyboard and names.** A tile is a `mat-card` with a `routerLink`, which makes it focusable but listens only for clicks, so `PressToOpenDirective` clicks it on Enter and Space and gives it `role="button"`; the tile's `aria-label` is the card name, because a button's name would otherwise be every word on the card. The dialogs open with `autoFocus: 'dialog'` (focus on the container, so nothing shows a ring after a mouse click, and MatDialog's `restoreFocus` takes it back to the tile) and `ariaLabelledBy` a visually hidden heading at the top of each detail template, which follows `showCard()`. `aria-modal` is left at MatDialog's `false` on purpose: MatDialog already sets `aria-hidden` on everything outside the dialog. The rulings' icon-only source links are named by `RulingSourcePipe` ("Ruling source: BoardGameGeek"); a site added to `rulings.tsv` needs an entry there, and `ruling-source.pipe.spec.ts` fails until it has one. `ApplinkDirective` intercepts clicks on `applink="/card/<id>"` attributes injected into ruling text by the data pipeline, turning them into router navigations.

The dialog contributes no surface of its own — the card art is the dialog — so `.card-detail-panel` is `pointer-events: none` and the card, the carousel and the close button turn it back on individually. That is what lets a click anywhere else in the panel reach the backdrop and navigate back, and it is the constraint on anything added to these dialogs: a full-width wrapper that takes pointer events would silently stop the click-outside-to-close. Below 600px the pane is widened to the viewport (`styles.scss`, `!important` because `MatDialog` writes the config's width inline) while the card keeps its own `80vw`, which is what puts the close button in a corner of the viewport rather than on the card's own corner.

### Species links in the card dialog

Under the card art, the bird and hummingbird dialogs link to the real species: eBird, All About Birds where the guide has a page, and Wikipedia in the site's language (else English, labelled so). [src/app/species-links/](src/app/species-links/) renders the row; it renders nothing for a card without links, so an unmapped bird looks exactly as before.

- **Not in the bundle.** The data is `src/assets/data/species/<language>.json`, one per site language (~51 kB, 15–20 kB gzipped each), fetched by `SpeciesLinksService` the first time a dialog opens and kept for the session; `/assets/**` puts it in the service worker's lazy group. Split by language because one file with every edition's Wikipedia titles was 224 kB, against 33 kB without them. A failed fetch shows no links and is retried by the next dialog.
- **Keyed by `Scientific name`, not `id`,** because ids are positional (see below). A card whose scientific name changes loses its links until `scripts/species/species-links.py` is re-run, and `test/species-links.test.mjs` fails until it is.
- The language comes from `AppState.language`, which `setLanguage`/`resetLanguage` set; it exists only for this. The two UI strings are in the `Other` sheet.
- **A split species is the trap.** Matching by scientific name is right 96% of the time and silently wrong when eBird has split a species since the card was printed and the printed name went with the other half: *Tyto alba* is now the Western Barn Owl, not found in North America, so the core-set Barn Owl is overridden to American Barn Owl. Every such decision is in `scripts/species/overrides.json` with its reason; three birds whose card does not say which half it is get **no links at all** rather than a guess. Wikipedia has mostly followed the splits, which is why those three get no Wikipedia link either.

### Cookies, consent, and preferences

`CookiesService.setCookie` is a no-op until the cookie banner has been answered, either way: `hasConsent()` is true for a `consent` cookie of `granted`, `denied`, or the old banner's `1`. Preferences persisted as cookies: `language`, `assetPack`, and `expansion.<core|european|oceania|asia|americas|promoAsia|promoCA|promoEurope|promoNZ|promoUK|promoUS>` (`'0'` means off; *absent* means on, hence the `!== '0'` checks). Initial state is read from cookies in three places — `initialState`, `AppEffects`, and the `SearchComponent` constructor — keep them in sync when adding a preference.

Google Analytics is not in `index.html`. [src/app/analytics.service.ts](src/app/analytics.service.ts) owns it and the decision: until `consent=granted` it requests nothing from Google and pushes nothing to `dataLayer`, and on accept it loads the GA4 id `G-G2MRDF5R18` with the standard gtag snippet. The things worth knowing before touching it:

- **`consent=1` is not a yes.** It is what the old one-button "I understand" banner stored, which offered no way to decline, so those visitors are asked once more; it still counts as an answer for saving preferences. The choice is written on the base path (`/wingsearch/`), not the page's directory — the old cookie, written without a path, could land on `/wingsearch/card`, so `getCookies` returns every copy and the reader prefers a `granted`/`denied` one.
- **gtag commands must be pushed as an `arguments` object.** gtag.js runs a `dataLayer` entry as a command only if it is one; a plain array is read as a call to a method named by its first element and dropped silently. The Angular 22 upgrade turned it into a rest-parameter array and every engagement event was lost until this was found. A spec pins it.
- **Specs must never load the real script.** It is appended through the `GTAG_LOADER` token, which specs replace with a spy; the real one would make the test browser fetch gtag.js from Google.
- **The banner is part of the page, not a layer over it.** It used to be `position: fixed` in the bottom corner, where on a first visit it lay over the bottom of the open filter panel (on a phone, over the language and expansion choices, the packs and Reset) and took the taps meant for them. On a first visit it is now rendered in the flow under `app-search` (on a wide screen pulled up into the closed panel's empty 300px bottom margin with a `:has()` rule, so cards still show on the first screen). Reopened from the footer's Cookie settings it floats in the corner as before: in the flow it would sit under the footer, which the infinite scroll keeps pushing below the screen. `e2e/consent-placement.spec.ts` hit-tests the centre of every panel control at 1280, 390 and 320 px wide, checks a card is on the first screen, and reopens the banner at the end of the full list; floating the first-visit banner again turns it red.
- `TranslatePipe` keeps its lookup in a signal. The banner is usually on screen before the language file arrives and calls `transform()` from a method, so a plain field left it in English.

### Cards size their own typography with container queries

The three card components (`bird-card`, `hummingbird-card`, `bonus-card`) used to be handed a `cardHeight$` measured in JavaScript: `DisplayComponent` read `offsetHeight` off a `#cardElement` in `ngAfterViewInit`, each detail dialog computed one from `window.innerWidth`, the template held the whole card behind `@if (cardHeight$ | async; as cardHeight)`, and every font size was an inline `cardHeight * k`. All of that is gone. `.content-wrapper` is now a `container-type: size` container and each of those lengths is the same number in `cqh` — `cardHeight * 0.042` is `4.2cqh`, because `cqh` is 1% of the container's height and that height is exactly what `cardHeight` measured.

Three things make it work, and each is load-bearing:

- **`size`, not `inline-size`.** `cqw` would need one aspect ratio, and there isn't one: the grid fixes cards at 28:43 (1.5357) while the detail dialogs use `35vw * 1.56`. Converting through `cqw` would shift one context by 1.5%. `cqh` needs no ratio at all.
- **`:host { display: block; height: 100% }`.** A component host is `display: inline` by default, so a child's `height: 100%` cannot resolve — this is what the inline `height.px` was standing in for. `container-type: size` is only legal because the height comes from the host filling a parent the grid, the dialog, or the carousel has already sized; it must never depend on the contents.
- **`flex-shrink: 0` on anything wrapping a size container.** `container-type: size` implies `contain: size`, and a size container reports no content-based minimum, so a flex item around one becomes freely shrinkable. This silently collapsed the bonus-card carousel (240px → 204px) until the three `.bonus-card-wrapper` rules said so explicitly.

Percentage *heights* inside a card want one definite parent, not a chain. `.footer-right`'s expansion badge was a `height: 40%` on the `<img>`, resolved against a `<picture>` whose own height was definite only by stretching as a flex item — and per the report in issue #103, Safari 26.2 stopped honouring that second level, so the img fell back to its 256×256 intrinsic size and crushed the flavor text beside it. The badge is sized on the `<picture>` now (`height: 40%; aspect-ratio: 1/1`, exact because all 15 `assets/icons/png/expansion-indicators/*.webp` are square) with the img a plain `height: 100%` of a box that is sized outright. Both are `display: block`: an `<img>` left inline sits on the strut baseline, so it overflows the box that sizes it by an amount that tracks the card's font size rather than the badge, which is why the same badge used to sit 1.6px into a 56px dialog footer and 8px into a 30px grid footer. Anything else in a card that reads a percentage of its parent's height is worth checking against the same two rules.

`FitTextDirective` lost its `maxFontSize` input. It now clears its own inline size, reads the ceiling back from `getComputedStyle().fontSize` (already resolved from `cqh`), and binary-searches down from there only if the text overflows — if the stylesheet's size fits, the `cqh` value is left in place and keeps tracking the card by itself. It refits from a `ResizeObserver` on its **parent**, watching `contentRect.width`: shrinking text can change the element's own box but never the parent's width, so the observer cannot feed itself. The bucketed ceilings that do come from TypeScript (`powerFontSize`, `flavorFontSize`, `descriptionFontSize`) are bound as CSS custom properties, not `font-size`, so the directive can own `el.style.fontSize` without change detection clobbering the fit.

What "fits" means is the part that bit. It used to be `scrollHeight <= clientHeight`, and that is wrong twice over. Scrollable overflow includes each glyph's whole ascent and descent, which in Jost and Open Sans is taller than the `font-size + 1px` lines used here, so with Jost loaded the bonus cards' explanation and percentage failed at every size and ended at 7px. Which size a card got then depended on whether the font had arrived before the fit ran: on master, the same Anatomist dialog was 17/21px on a first visit and 17/7px from the grid. And it misses overflow at the *top* of a box that centres its content (the bonus title, the bird power row), so text there could spill over the box above. A text now fits when (1) its box with `height` and `max-height` lifted is no taller than the box with them, which compares line boxes and nothing else; (2) it is no wider than its box; and (3) its box ends inside its parent, because a bonus card's percentage has no height of its own, only the room the scoring lines leave on the card. On top of the width observer it refits when `document.fonts` reports `loadingdone` and when an `<img>` inside its parent loads (an icon has no size until then, and the scoring lines' feathers arriving late pushed the percentage off the card), at most once per frame. [e2e/fit-text.spec.ts](e2e/fit-text.spec.ts) opens five bonus cards on a first visit, after a reload and from the grid and requires the same sizes each time, every line inside its box by rectangles, and nothing shrunk more than needed. Range rectangles and line counting were tried as the measure and are wrong on the scoring lines (icons, mixed line heights); a slack on `scrollHeight` depends on the font.

The three detail dialogs are off measured heights too: the card wrapper's radius is `clamp(9.75px, 1.365vw, 15.6px)` (2.5% of a card that is `35vw * 1.56` clamped the way its width is; `3.12vw` on mobile, where the card is `80vw * 1.56`), and the carousel item is `30vw` tall with a `0.75vw` radius — `window.innerWidth / 5 * 1.50` written in CSS. **Nothing in the app measures a card's size in JavaScript any more.** That conversion needed one behavioural fix: `.card-content` is the only shrinkable item in a `mat-card` that is `display: flex; flex-direction: column` with `max-height: 90vh`, so a bird with a long appendix squashed the card itself to its `min-height` floor (400×624 → 400×390, aspect 1.03 instead of 1.56) instead of scrolling the panel. `flex-shrink: 0` restores the aspect ratio and makes the height a pure function of the viewport; the panel scrolls, which is what its `overflow-y: auto` was always for.

The grid is plain CSS grid for the same reason. `mat-grid-list` positioned every tile from JavaScript — `ngAfterContentChecked` ran `_layoutTiles()` over the whole tile list on every change detection pass — so scrolling the full 808-card result in re-measured 808 tiles per pass. `.card-grid` is `display: grid` with `gap: 16px` and a `repeat(n, minmax(0, 1fr))` per breakpoint, the breakpoints being exactly `min(floor(innerWidth / 165), 6)` (a media query and `window.innerWidth` both measure the viewport including its scrollbar, so the column counts are unchanged). `.card-tile` is `aspect-ratio: 28 / 43`, which is 2.1% shorter than `rowHeight="28:43"` actually produced: Material derived the height from the un-guttered column width and then subtracted the gutter share, so a 218.33px-wide tile came out 342.44px instead of 335.29px. Note the 165px in those breakpoints is not a real minimum — the formula ignores the gaps, so crossing 990px *shrinks* the cards, from 183px at 5 columns to 150px at 6. That quirk is preserved, not fixed.

One caveat on comparisons: the old measured heights were integer `offsetHeight`, so the new fractional values differ by a fraction of a pixel (289 → 12.138px before, 289.297 → 12.1505px now; a radius of 10.925px where 436.8px × 0.025 is 10.92px). Screenshot diffs against a pre-container-query build show sub-pixel antialiasing, not a regression.

### The app serves WebP only

Every image the app requests is a `.webp`. There are no `<source>` fallbacks and no `.no-webpalpha` rules left; the `<picture>` elements that remain are wrappers kept because their classes (`.icon-picture`, `.egg`, `.nest`, `.habitat-wrapper`) are what the SCSS styles. The justification is not "WebP is popular enough" but that Angular 22 compiles this app for `baseline widely available on 2026-05-07` — minimum Chrome 119, Firefox 119, Safari 17, iOS 17 — and **no browser in that set lacks WebP** (Safari gained it in 14, in 2020). A raster fallback could only ever be reached by a browser that cannot execute the bundle.

Consequently `angular.json` ships **no `.png`/`.jpg` at all** except an explicit allowlist: `icons/pwa/[0-9]*.png` (the manifest and `apple-touch-icon` want PNG) and `ogimage.jpg` (social crawlers are not browsers and do not all read WebP). So:

- **Adding a raster image and referencing it from a template will 404.** Convert to WebP (`scripts/images/webp.sh`), or add it to the allowlist if some non-browser consumer truly needs it.
- The `.png`/`.jpg` files still in `src/assets` are kept deliberately as the lossless masters the WebP was derived from (card art WebP is lossy VP8). They are simply not shipped. Deleting them would gain nothing — git history holds the blobs either way, so a clone is no smaller — and would lose the ability to re-encode.

This took `dist/wingsearch` from 97M to 26M and `ngsw.json` from 324 kB to 205 kB. It did **not** make the page lighter for current visitors: `<picture>` was already handing them the WebP, and the `.no-webpalpha` CSS fallbacks had been dead since `8d16d71 Remove Modernizr` deleted the only thing that set that class. The one real download saved is the bonus-card expansion indicators, which had no WebP variant in the SCSS at all.

### Raster sizes are capped to what the layout actually paints

No icon is drawn larger than about 60 CSS px: `.icon-image` is `1em` (`1.5em` in a few places), `.pack-image` is 30px, `.power-image` 80px, and `.wingspan-icon` is `15cqw` of a card that is never wider than 400px (`.card-wrapper` in the detail dialogs). Several masters were nonetheless 1000px+, which cost bytes on the wire and ~50× the decoded bitmap in memory with 18 cards on screen.

`scripts/images/cap-icon-size.sh` re-encodes any icon over **256px on its longest edge** from its PNG master at that cap — 1.4× headroom over the worst case (wingspan at DPR 3) and 3×+ over everything else. It only rewrites files that exceed the cap *and* actually get smaller (`none.webp` is 267×101, and re-encoding it grows the file), so re-running it is a no-op and the diff stays reviewable. Verified indistinguishable from the originals at 60 px / DPR 3.

The footer illustration is the same rule for a non-icon: it is `max-width: 400px`, so it ships as `tit-400.webp` and `tit-800.webp` behind a `srcset`/`sizes="400px"` rather than the 1964px master (137 kB → 18 kB at DPR 1), and it is `loading="lazy"` because nothing sees it without scrolling.

### Two asset pipelines: `assets/` and `media/`

Every file has exactly one URL, and which one depends on who references it. This is not a style preference — get it wrong and the same bytes are downloaded twice.

- **Referenced from a template or from TypeScript** → it is served from `assets/…`, copied there wholesale by the `assets` entry in `angular.json`, and resolved at runtime against `<base href="/wingsearch/">`.
- **Referenced from a stylesheet `url()`** → the builder rebases it and emits it to `media/<name>` instead. `assets/` and `media/` are then two URLs, two cache entries, two downloads.

So a file needed by *both* a stylesheet and a template must not be named in a `url()`. The bonus card's expansion indicator is the worked example: `bonus-card.component.scss` keeps the `background-size`/`background-position` but the url itself is bound from the component (`expansionIndicator`), because bird cards already fetch those five files via `<img src="assets/icons/png/expansion-indicators/<set>.webp">`. A style-attribute `url()` resolves against the document base URL, so the bound form picks up `<base href>` exactly as an `<img src>` does.

Two consequences that have already bitten once each:

- **Never prefetch or preload a stylesheet-owned asset by its `assets/` path.** `index.html` used to `<link rel="prefetch">` all three fonts from `assets/fonts/`, which warmed a URL `@font-face` never requests — Cardenio and ThirstyRough were downloaded twice and SiliciBold (307 kB) downloaded once for nothing, ~490 kB wasted on every first visit. The fonts are consequently *excluded* from the wholesale asset copy (`"ignore": [… "fonts/**"]`): `@font-face` is their only possible consumer, so shipping a second copy can only invite the same mistake back.
- **`ngsw-config.json` must cover `/media/**` as well as `/assets/**`.** It didn't, so the service worker cached 824 kB of files the app never asks for while the fonts and backgrounds it does ask for stayed uncached — the PWA lost its title font and backgrounds offline.

The remaining `media/` residue is 13 files (~776 kB) that only stylesheets reference. Their `assets/` twins still ship, unrequested; that is ~270 kB of artifact and no download, and it is left alone on purpose, because excluding them would turn a future `<img src="assets/background.webp">` into a production 404.

### The Fan Art Pack

Not to be confused with the asset packs below. The Fan Art Pack is a product Stonemaier sells: 255 alternate-art cards, one per bird, for birds of the base game, European, Oceania and Asia. `wingspan-card-list.xlsx` records it on the regular bird's row (`Fan Art Pack?`, `Fan Art flavor text`, `Fan art beak direction`), so it ships in `master.json` and there is no separate card. Helpers are in [src/app/store/fan-art.ts](src/app/store/fan-art.ts).

- The filter (`query.fanArt`) narrows to those birds and is a bird property like the nest: bonus cards pass, hummingbirds do not. Unlike the sets it is **not** kept in a cookie, because it narrows rather than describing a collection, and Reset clears it. `displayedStats.fanArtCards` is the count on its toggle.
- The bird detail shows the Fan Art flavour text, and both beak directions where they score differently: 40 birds, judged by left/right the way the beak filter reads a card, so the Great Crested Grebe's `LL` → `L` does not count.
- The beak filter keeps reading the regular card's `Beak direction` whether the Fan Art filter is on or not. A player may own the Fan Art card and still be holding the regular one; the detail says which way each faces.
- The flavour text exists in English only. The i18n workbooks have no column for it.
- `OnPush` is Angular 22's default, so the detail dialog's derived values are getters over `data.card`: `DisplayComponent` reuses an open dialog by replacing `data`, and anything computed once in `ngOnInit` would describe the previous bird.

### Asset packs (hidden feature)

Default art is `silhouette` (`assets/cards/birds/<id>.webp`). Alternative packs live in `assets/cards/birds-robbie/` and `assets/cards/birds-diffusion/`; `src/assets/data/extra-assets.json` indexes which ids each pack actually covers, and `getBirdSilhouette()` falls back to the silhouette when a pack lacks the id. Regenerate the index with `scripts/images/index-extra-assets.sh` after adding art; it rebuilds every pack listed in its `PACKS` from the `.webp` files. Until it was fixed it dropped the first file of the listing, which kept the hand-drawn American Redstart (id 10) out of the index, and it knew only `robbie`, so a run would have deleted `diffusion`. The pack selector is only rendered when the search box contains exactly `images` (see `search.component.html`).

## Data pipeline

`scripts/` is maintainer tooling in three groups — `transform/` (spreadsheets → JSON), `rulings/` (the official-rulings pipeline), `images/` (card art) — with Python deps in `scripts/requirements.txt` and an orientation map in [scripts/README.md](scripts/README.md). **None of it runs during a build or in CI** (one exception: `extra-assets.test.mjs` runs `index-extra-assets.sh` into a temp file to check it reproduces the committed index; it writes nothing in the tree); the committed JSON under `src/assets/data/` is the only contract between `scripts/` and the app.

Source spreadsheets in [scripts/transform/](scripts/transform/), transformed by Jupyter notebooks that **write straight into `src/assets/data/`** (there is no `scripts/generated/` step, whatever old docs say):

- [scripts/transform/json-transformer.ipynb](scripts/transform/json-transformer.ipynb) reads `wingspan-card-list.xlsx` (sheets `Birds`, `Hummingbirds`, `Goals`), `wingspan-note-list.xlsx` (sheets `Bonus`, `Birds` for native names/notes, `Parameters`), and `rulings/rulings.tsv`; assigns ids; converts LaTeX-ish ruling markup (`\textbf{}`, `\textit{}`, quotes) into HTML with `applink` attributes; attaches per-card `rulings` and `additionalRulings` (see "General rulings" below); and emits `master.json`, `hummingbirds.json`, `bonus.json`, `general.json`, `goals.json`, `parameters.json`.
- [scripts/transform/language-to-json.ipynb](scripts/transform/language-to-json.ipynb) converts every `i18n/*.xlsx` (except `template.xlsx`) into `src/assets/data/i18n/<lang>.json`.

Run either without Jupyter via `scripts/transform/run.py <notebook-name>`, which execs its code cells in order — that is how `rulings/refresh.sh` regenerates the data. Both notebooks resolve every path from the repo root, so they behave identically from Jupyter, from `run.py`, and from any cwd inside the checkout; don't reintroduce cwd-relative paths.

`json-transformer.ipynb` is verified to regenerate all six JSON files **byte-identically** from the committed spreadsheets under pandas 3.0.1 (re-checked 2026-08-31, when `additionalRulings` became row references). If you change it, re-verify that way before committing regenerated data: `git show HEAD:src/assets/data/<f>.json` into a temp dir, run the notebook, `cmp` each file. Beware chained assignment — pandas 3 copy-on-write makes `df['col'].loc[mask] = x` a silent no-op, which previously would have blanked `Nest type` on the 8 brood parasites. Use `df.loc[mask, 'col'] = x`.

Note `scripts/transform/wingspan-bonuscard-list.xlsx` is *not* read by the notebook — bonus card data comes from `wingspan-note-list.xlsx`. Only `master.json`, `hummingbirds.json`, `bonus.json`, `general.json`, `extra-assets.json`, and `parameters.json` are consumed by the app; `goals.json` is generated but currently unused at runtime.

`general.json` is the general rulings, keyed by **row position** (not by id — three ids appear more than once), and it is the only copy of their text. A bird's `additionalRulings` is a list of those row indices, and [src/app/store/card-data.ts](src/app/store/card-data.ts) resolves them back into ruling objects before anything else sees a card, so every consumer downstream — the detail dialogs, the rulings view, `rulings.spec.ts` — still sees the objects it always did. **Read master.json through `card-data.ts`, never directly**, or you will pin indices instead of rulings. The Python side has the same pair: `corpus.general_rows()` and `corpus.general_for(card, rows)`.

Inlining the text instead cost 628 KB of master.json and 74 KB gzipped, because gzip's 32 KB window cannot see one copy of a ruling from the next — and GitHub Pages serves gzip, not brotli, even when a client offers brotli (brotli's larger window already deduped them, so it only saved 6 KB). It is also 696 KB less JavaScript to parse on every cold start, and 58 ruling objects in memory instead of 2028.

### General rulings (`additionalRulings`)

A ruling row in `scripts/rulings/rulings.tsv` with no card name is *general* and fans out to many birds. That fan-out is two gates, not one:

1. **Candidates** — a regex per ruling id in [scripts/rulings/general_map.py](scripts/rulings/general_map.py). Deliberately broad; a false positive is recoverable here, a false negative is not.
2. **Decision** — [scripts/rulings/applicability.json](scripts/rulings/applicability.json), per-card verdicts with reasons, generated by `scripts/rulings/audit.py` (Claude on Bedrock, run by hand, ~$3.50 for a full pass) and corrected by hand in `applicability-overrides.json`, which the generator never overwrites.

`rulings` — the name the notebook imports — is both gates combined, so the notebook needs no changes. **Only a high-confidence `does_not_apply` removes a ruling**; anything the model was unsure of stays attached and is queued under `uncertain`, so hedging cannot silently delete content. Delete the JSON and behaviour reverts to regex-only.

Never put the audit — or any other model-calling stage — in the build path. The committed JSON is what the build reads, which keeps CI hermetic, deterministic and free. `src/app/store/rulings.spec.ts` pins per-ruling attachment counts, keyed by the ruling `id` that every entry in `rulings`/`additionalRulings` carries, so regenerating `master.json` or editing a predicate fails CI instead of quietly changing what players read; update the counts in the same commit and say why.

[scripts/rulings/domain-knowledge.md](scripts/rulings/domain-knowledge.md) is the substantive background — how rulings reach a card, which sources are trustworthy, known failure modes, and the rules for judging applicability. It is fed to the model as prompt context, so **an error in it is a prompt bug that produces wrong rulings**, not just stale docs. Read it before touching any of this.

### Refreshing the rulings

[scripts/rulings/refresh.sh](scripts/rulings/refresh.sh) is the whole pipeline in one command. It needs Bedrock credentials (`export AWS_PROFILE=...`) and Node 22 for the last stage, and it never pushes, deploys or commits — the working tree diff is the review.

```bash
scripts/rulings/refresh.sh --dry-run     # report what every stage would do, call nothing
scripts/rulings/refresh.sh               # the full pass
scripts/rulings/refresh.sh --no-curate   # append new rulings but leave existing pages alone
```

Six stages, each incremental and safe to re-run — a thread already judged is not paid for twice, a ruling already in the TSV is not appended twice, a card whose ruling list has not changed is not re-curated. With nothing new upstream the whole run is a free no-op, so `--dry-run` is the cheap way to see where things stand:

1. `fetch_stonemaier.py` — new comments from the FAQ pages into `stonemaier-comments.json`.
2. `propose.py` — judge unseen threads into `proposals.json`.
3. `propose.py --emit-tsv` — append accepted proposals as rows in `rulings.tsv`.
4. `curate.py` — for each card that just gained a ruling, propose a merge/reorder/rewrite plan into `curation.json`, then apply the high-confidence ones.
5. `transform/run.py json-transformer` — regenerate `src/assets/data`.
6. `npm run test:ci`.

Two things make this safe to automate. First, **`proposals.json` and `curation.json` are review queues, not caches**: only high-confidence output is applied, and anything the model hedged on stays queued as pending for a human, so hedging can never silently publish or delete a ruling. Second, `curate.py` wraps the model in deterministic gates — it may be wrong about ordering, but a plan that drops a ruling, invents an id, or emits markup the renderer cannot handle (anything beyond `\textbf`/`\textit`, an unknown `[icon]` marker, curly quotes) is rejected before it reaches the TSV.

Curation edits `rulings.tsv` in place, and per-card display order *is* TSV row order (the notebook's `groupby().apply()` preserves it), so a reorder is a row reorder. Merging drops the absorbed rows' source URLs, which is why `propose.py` derives "already applied" from citations **unioned with** `curation.json`'s `superseded` list — from citations alone, every merged ruling would be re-appended on the next run, forever.

After a run: read the TSV diff, then the queues (`proposals.json` entries with `"review": "pending"`, `curation.json` plans with `confidence != high` or a non-empty `warnings`). If `rulings.spec.ts` failed, a general ruling's fan-out changed — update the pinned counts in the same commit and say why.

### Species mapping

`scripts/species/species-links.py` regenerates the species links from three inputs: Cornell's eBird taxonomy CSV (not committed; its URL and SHA-256 are in `ebird-match.json`), `wikidata.json` (one SPARQL query, committed, CC0; refreshing it needs `--fetch-wikidata --user-agent "<who you are, how to reach you>"`, because the script carries no User-Agent of its own and Wikimedia asks scripts to name their operator) and `allaboutbirds-guide-pages.txt` (which guide pages exist, from the Internet Archive's CDX index, because the guide itself sits behind a bot challenge). `ebird-match.json` is the review record: per card, the species, how it was matched and, for hand decisions, why. Run it whenever card data is regenerated, and when Cornell publishes a new taxonomy, with `--old-taxonomy` to list every card whose species concept changed. `EBIRD_TAXONOMY=<csv> npm run test:data` checks every code against the file.

### Image tooling

In [scripts/images/](scripts/images/); requires ImageMagick / cwebp / OpenCV and operates on the gitignored `new_assets/`: `psd-to-png.sh`, `organize-birds.py` (fuzzy-matches filenames to card names and renames to `<id>.png`), `process-silhouettes.py`, `flip-horizontal.sh`, `webp.sh` (bulk PNG/JPG → WebP), `index-extra-assets.sh` (regenerates `extra-assets.json` from directory listings), `ai-bird-art/`.

## Conventions

- Semicolons are omitted in TypeScript. Store files use 4-space indentation; components use 2-space.
- Card fields are accessed by their human-readable spreadsheet names (`card['Egg limit']`, `card['Nest type']`, `card['Victory points']`) — bracket notation with spaces is normal here.
- `eslint.config.js` (flat config, angular-eslint) mirrors what tslint enforced: `semi: never`, single quotes, `max-len` 140 with regex literals exempt, `eqeqeq`. Directive selectors must be `app`-prefixed camelCase (`appLinkWatcher`, `appFitText`), components `app`-prefixed kebab-case. Four rules are off on purpose and each carries the reason inline — read those before turning one on.
