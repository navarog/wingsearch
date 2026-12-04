# Browser tests

Two tools, both against the production build (`npm run build-pages`, served under `/wingsearch/`
exactly as GitHub Pages serves it), never against the dev server.

## Smoke tests

```bash
npm run build-pages
npm run test:e2e                 # Playwright, Chromium, desktop 1280x800 and phone 390x844
```

[smoke.spec.ts](smoke.spec.ts) checks that cards render; that a first visit shows the cookie
banner and sends nothing to an analytics host while it waits; that accepting requests the GA4 tag
exactly once (and once more on the next visit) and declining requests nothing, then or after a
reload; that a search finds Osprey and clearing it
restores the list, the brown-power filter removes it, a click opens the detail dialog, a
`/card/182` deep link opens it too, and switching to German translates the cards. Through
[fixtures.ts](fixtures.ts) every test also fails on an uncaught error, a console error, a failed
or 4xx/5xx request for the site's own files, or a request to any other host. Every request that
leaves the site is refused in every context, so no test reaches another server, Google's font
hosts included; the only ones a page may even attempt are the analytics tag's after Accept, and
the accept test asserts the tag really tried to load, so the block is what stopped it.

[own-origin.spec.ts](own-origin.spec.ts) is about the fonts, which the site serves itself. On a
first visit, with the filter panel open and then on a card's page, every request made while the
cookie banner waits must be to the site. Jost, Open Sans, Pangolin and Material Icons must each
be declared by `@font-face` rules that name the site's own files, be fetched from there, and be
what the browser actually painted the text with (its own account of the fonts it drew, the one
DevTools shows as "Rendered Fonts"). In Polish and in Ukrainian the subset files for those
letters must come from the site too, with no Open Sans or Pangolin text left to a system font.

[offline-fonts.spec.ts](offline-fonts.spec.ts) is the one spec that lets the service worker
register, and it is about a visitor who comes back without a connection. First, the worker must
fetch the fonts of the first screen by itself (the `first-screen-fonts` group of
`ngsw-config.json`): the test registers the worker from a page that draws no text in a web font,
waits for those files to be in its cache, and then checks that they are exactly the fonts the
home page loads. That is what a visitor who already has the worker gets when a new version
arrives behind a page still running the old one. Second, after a single visit to a card's page,
every font file the page loaded must be in the worker's cache, the ones outside that group
included (`src/app/offline-fonts.ts` hands them over). Both look at the cache and do not load a
page offline: offline, the card art the worker has not kept fails to load, which the guard
rightly reports.

[back-forward.spec.ts](back-forward.spec.ts) opens a card from the grid, follows a link in one
of its rulings to another card and walks the history: bird to bird, bird to bonus card, from a card
opened straight from its address, and after closing the dialog. At every step the one open dialog
must show the card the address names; Back from the first card must close it onto the list with the
search kept, the scroll position kept and the tile that opened it focused.

[rules-question.spec.ts](rules-question.spec.ts) covers the rules question page at `/rulings`: the
link on the list opens it over the list; a question shows its ruling with the card link and the
source link exactly as the card's dialog has them; the address reloaded shows the same question and
results; a question no ruling is close to says so, and one that shares nothing shows nothing; a
card named in the question brings the rulings of its page under a line of their own, the same
rulings its dialog lists; typed letter by letter, the rulings change between the letters while
what the page says about them, and its bar, change only 350 ms or more after a letter; a
result's card opens, and Back and closing it both return to the question, with the page pinned
behind whichever dialog is open; a result followed straight after the last letter, before the
address has caught up, still leaves the whole question behind it (a tap on the phone); the way back
from a card finds the results as far down as they were, the card lists open and the focus on the
link that was followed; Tab stays inside the dialog and Escape returns the focus to the link; the
card search holds its query and results before, during and after; in German the card links take
the German names while the rulings stay English; and on a first visit, with the cookie banner
unanswered, the link starts below the banner and the first card below the link, at both sizes and
at 900px wide, where a link pulled up into the room under the search panel would lie over the
banner's buttons.

[consent-placement.spec.ts](consent-placement.spec.ts) opens the filter panel on a first visit,
with the cookie banner unanswered, at both sizes and at 320px wide, and checks that the point a
tap at the centre of every control would hit belongs to that control: as the panel opens, and
with each control scrolled to the bottom of the screen. It also checks the banner can still be
answered, that a first visit still shows a card on the first screen, and that reopened from the
footer at the end of the full list (with cards still loading) it is on screen.

[keyboard-and-names.spec.ts](keyboard-and-names.spec.ts) uses the keyboard only: it types a card's
name, presses Tab until that card's tile has the focus and opens it with Enter, then with Space, for a
bird, a hummingbird and a bonus card. Each time the dialog must take the focus and be named after
the card, Escape must close it and put the focus back on the tile, and Space must not scroll the
list. It also checks the tile's focus ring (shown for the keyboard, not after a click) and the names
of the controls that show only an icon: the language and expansion choices, the bonus-card field,
the eight slider handles and the rulings' source links, in the dialogs and in the rulings view.

[species-links.spec.ts](species-links.spec.ts) opens `/card/11` (American Robin) and checks the
links under the card art: eBird, All About Birds and Wikipedia, each with its exact address and
`target="_blank"` with `rel="noopener"`, and no request from the page to any of those three sites.

[fit-text.spec.ts](fit-text.spec.ts) opens five bonus cards (the longest explanation, the
longest with a percentage, the shortest, Anatomist, and Forest Population Monitor with its three
scoring lines) on a first visit, after a reload and from the grid, once their fonts have loaded.
Each fitted text must be the same size all three times, every line of text must lie inside its
box and the card (compared as rectangles, not `scrollHeight`), no text the fit shrank may still
fit two pixels larger, and the explanation and percentage must be at least 10px, except
Forest Population Monitor's percentage on a phone, which has 8px of card left.

Set `E2E_PORT` to serve on another port (default 4173) and `E2E_SITE` to test another build.
In CI they run after the build, and the deploy job cannot start when they fail.

[pages-server.mjs](pages-server.mjs) is the server: files under `/wingsearch/` only, `index.html`
for directories, and `404.html` with status 404 for any path without a file, which is how
`/card/<id>` works on Pages. `node e2e/pages-server.mjs dist/wingsearch 4173` serves a build by
hand.

## Visual comparison

```bash
git worktree add ../wingsearch-base master
(cd ../wingsearch-base && npm ci && npm run build-pages)
npm run build-pages
npm run visual:diff -- ../wingsearch-base/dist/wingsearch dist/wingsearch visual-diff
```

[visual-diff.mjs](visual-diff.mjs) shoots the same twelve views in both builds, one after the
other in one browser, and writes `visual-diff/index.html` (base, head and the changed pixels side
by side), `summary.md` and `summary.json`. No baseline images are committed: shots taken on two
machines differ in font rasterization before anything has changed.

Each shot is the first screen of its view only (1280×800 or 390×844), not the whole page: a change
further down, such as in the footer or the cards below the fold, is not seen. "0 of 12 views changed"
means those twelve screens are identical, not that nothing changed.

The views are made repeatable by a fixed viewport, animations and transitions off, the caret
hidden, waiting for the network, fonts and every image, and shooting until two shots in a row
agree. A view that still differs is shot again, up to three times, and the closest pair is kept,
because the fitted text in a card occasionally settles one size smaller. Comparing a build with
itself reports 0 of 12 views changed.

On a pull request CI builds the base commit and the head, runs this, prints the table in the job
summary and uploads the report as the `visual-diff` artifact. It never fails the build.
