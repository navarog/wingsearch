# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Wingsearch is a client-side search app for the Wingspan board game card collection, published as a PWA at https://navarog.github.io/wingsearch/.
There is no backend — all card data ships as JSON bundled into the app, and all searching/filtering happens in the NgRx reducer.

Angular 22 + NgRx 22 + Angular Material, TypeScript 6.0, SCSS.
Node 22 / npm 10 (see `engines` and `.nvmrc`, pinned to v22.23.2).
Upgraded from Angular 9 / Node 14 on 2026-08-30 in one hand-written step — see "The Angular 22 upgrade" below for what that means for anything you read in an older commit.

## Commands

```bash
npm start              # dev server on :4200
npm run start:ai-pack  # the same with the AI-made picture pack, which only a local build has (see "The AI-made pack is for a local build only")
npm run build:ai-pack  # a production build with that pack, into dist/wingsearch-ai-pack; never deployed
npm run test:ci        # specs in headless Chrome, non-interactive (what CI runs)
npm run test:data      # node --test checks that need the filesystem (CI runs these too)
python3 -I scripts/bird-side/take-in.py <hand-over>   # brings a hand-over of the bird pages into the repository: the one way in (see "The bird side of a bird's page")
python3 -I -B scripts/bird-side/sightings/sightings_take_in.py <run>   # brings the maps of recorded sightings of a download into the repository: the one way in (see "The map of recorded sightings")
npm test               # specs in watch mode
npm run lint           # eslint (angular-eslint); clean, and blocking in CI — keep it that way
npm run docs:lines     # put CLAUDE.md and e2e/README.md back into one sentence a line (see "Conventions")
npm run i18n           # read the translators' workbooks into the translation memory and build the language files from it (see "The translation memory, and the files built from it")
npm run i18n:pages     # build a language's texts of the part about the bird from its pages memory; `start` and the builds begin with it (see "The part's texts in a language")
node scripts/i18n/sheets.mjs <built site>   # a workbook of every text of each language, for readers, into <built site>/translations: the last step of build-pages and build-preview; `--check` writes nothing (see "The translation memory, and the files built from it")
node scripts/images/pwa-icons.mjs   # makes every file of the site's logo, the installed app's icons and the tab's icon, from its drawing; `--check` writes nothing (see "The site's logo")
node scripts/images/share-picture.mjs   # draws the picture a shared link shows, src/assets/ogimage.jpg, in the tests' browser; `--check` writes nothing (see "The picture a shared link shows")
npm run preview        # build + serve an exact production replica (see below)
npm run build-pages    # production build into dist/wingsearch, plus the card pages and their preview pictures (what CI deploys)
npm run test:pages     # node --test over that build: card pages, preview pictures, sitemap.xml, robots.txt, the fonts' licence texts (build first)
npm run test:e2e       # browser smoke tests against that build (build it first)
npm run visual:diff -- <base-site> <head-site> [out]   # screenshot comparison of two builds
```

Docker alternative (avoids installing Node 22 locally): `docker compose up` serves the dev server on `$WEB_PORT` (default 8080) with `src/` mounted read-only.

### Verifying a change looks right in production

`npm run preview` builds with the real `/wingsearch/` base href into `.preview/wingsearch/` and serves the *parent* directory,
so the app is reachable at **http://localhost:8080/wingsearch/** and behaves exactly as it does live.
Use this rather than `build-local` + `http-server`, which serve at base href `/` and therefore cannot reproduce subpath asset or routing bugs.
`npm run serve-preview` re-serves an existing build without rebuilding.

### Tests

`src/app/store/app.reducer.spec.ts` holds characterization specs covering text search,
every attribute filter,
the bonus-card filter branch,
pagination,
the `setLanguage`/`resetLanguage` round trip,
what a language change does to an active bonus filter,
and the rulings view (~91% statement coverage of the store).
`src/app/store/carousel-bonuses.spec.ts` pins the detail dialogs' bonus carousels.
`src/app/fittext.directive.spec.ts` holds the fit of a text to its box and of the texts of a column to the column (see "Cards size their own typography"),
on a column of its own whose sums are in its comments:
a column with room,
left as the stylesheet has it,
a condition that ends no further under the top of the points than the reach,
left alone,
one that ends further down,
made smaller until it ends above them with nothing else changed,
the reach of a small text,
no reach beside a scoring line that the column has made smaller,
a text that cannot help keeping its size,
a note that is too long at its least size,
which has no reach,
the least share,
the order of giving way,
the same sizes whatever sizes were there before,
a pass when a font has arrived and when a picture in a text has loaded,
and one pass a frame.
`src/app/bonus-card/bonus-card.component.spec.ts` holds what a bonus card hands the fit:
the two sizes a condition starts from,
every text with the card as its column,
the order in which they give way,
and the least sizes.
`src/app/store/cards-search.spec.ts` holds the text search in every script (see "The index reads the letters of every script"):
a Cyrillic word that is not searched as the Latin letter o,
in any language,
the site's own Ukrainian and Japanese files (a whole name,
its start,
letters inside it,
a word of a text,
a name with a stress mark typed with the mark and without,
a name with an apostrophe typed with each of three apostrophes,
and every run of one to four letters of every Japanese text against the cards that have it),
a query of one letter,
which lists no card without the letter and nearly every card that has it,
made-up cards in Thai,
Simplified Chinese,
Korean,
Arabic,
Hebrew,
Greek,
Devanagari and Bengali,
each with what the marks of its script do,
and what the search found before it read those scripts (`cards-search.controls.json`):
English card for card and in the same order,
the rulings view,
and five queries in every other language,
where a list that is no longer the old one is named with why;
and that a text of plain letters is read the short way as the long way reads it.
`src/app/store/app.effects.spec.ts` constructs `AppEffects` for real against `HttpTestingController`;
it exists because the one effect is a class field initialized from a constructor parameter property,
which a compiler-flag default silently broke during the Angular 22 upgrade (see below).
`src/app/translate.pipe.spec.ts` holds the pipe that says a text in the visitor's language (see "Internationalization"):
that the rows of a language file are read once,
however many pipes there are and whether they were made before the file arrived or after it,
and not again when something else in the store changes,
that the table of a long language file is ready in well under a second,
that a key the file writes with another kind of space is found by the text with a plain one,
that a text without a translation comes back in English,
also one that the language before had a translation for,
and that what reads its words through a method is drawn again when the language file arrives after it is on screen.
`src/app/store/fan-art.spec.ts`,
`bird-card-detail.component.spec.ts` and `search.component.spec.ts` cover the Fan Art Pack filter and what a bird's page tells of the pack's card;
the two component specs are the first to render or construct a component outside the store,
and they are why the coverage figure now includes component files.
The Fan Art Pack filter is hidden behind a flag (see "The Fan Art Pack"),
and a spec that is about the filter says which way it tries it:
`tryFanArtFilter(true)` for what the filter does while the site has it,
`tryFanArtFilter(false)` for the site without it,
and `tryFanArtFilter()` afterwards,
which puts the flag's own value back.
So both states are held whatever the flag says, and no spec changes when the flag does.
`src/app/fan-art/fan-art.spec.ts` covers the "Fan art" part of a bird's page (see "The Fan art part of a bird's page"):
the address of the form for every card,
the pictures a card has there and their order,
the credits,
under a licence and by the artist's permission,
the part being the same for every choice of "Bird display",
a file of the players' pictures that is late,
cannot be fetched or holds a record the site cannot credit,
a request for that file that does not answer (what a page that waits is told, and when),
the part on a card its page goes on to after a file that could not be fetched,
and the part's rule on every bird and hummingbird card of the site:
nothing in the part under no picture,
and on a bird without a picture the sentence that it has no fan art,
followed by the link (`src/app/fan-art/part-rule.ts` is the rule as a function of the part as it is drawn, and the spec plants a fault of each kind to see that the rule finds it).
`src/app/bird-page-forms/bird-page-forms.spec.ts` holds the two places of a bird's page that lead to an issue form (see "A bird's page proposed by players"):
the address of each form for every card,
with the card's English name and its id and nothing of the visitor;
the block of a card without the part "The bird" and the line after the part of a bird that has it,
what each says,
how its link opens and what each text says of its language in a stand-in German that has some of the rows;
a card's page with the frame of the part drawn for real,
where the block stands after what the card says and before the fan art,
on a hummingbird's page too,
the line stands after the part's markup inside the part's element,
an open page goes on from a bird with the part to one without it and back,
a part that is refused leaves neither,
and a bird with a map of sightings and no part has the block;
and a bonus card's dialog,
which has neither.
Its specs of a card's page go by a list of their own of the birds that have the part, with one bird in it, so none of them changes when a bird gets its page.
`src/app/bird-card/pack-beak/pack-beak.component.spec.ts` holds the line about the beak of a bird's Fan Art Pack card to the birds whose pack card faces another way, and to its words and symbols.
`bird-card-detail.component.spec.ts` also renders the page of a bird's card (its parts and their order, what is left out, the fold, the click beside the sheet, the plate's place),
`src/app/bird-card/card-tiles/card-tiles.component.spec.ts` holds the tiles under that fold and the power in words as their last row,
`src/app/store/card-words.spec.ts` holds what the page's tiles and power say to the card data,
and `src/app/page-plate/page-plate.spec.ts` holds the page's plate to a stand-in pack of two plates (see "A bird's page").
`src/app/page-plate/plate-frame.spec.ts` holds the frame of that plate:
the rule for its height,
where the picture lies in it,
the heights and the boxes that are written for the pack the site ships,
and what the page is told and draws with a stand-in pack that says where its birds are.
`src/app/page-plate/plate-large.spec.ts` holds the larger picture of that plate:
that it lies exactly where the bird's box of the card's picture lies,
who is told of it,
the one picture the page draws on a screen with more device pixels and on a screen with one (a screen of the spec's own says which it is),
a screen that changes,
the page on its way to paper,
a larger picture that does not arrive,
and the line "Upscaled for Wingsearch" under the plate and in the list of credits.
`src/app/way-back.service.spec.ts` holds where a card leads when the visitor leaves it (see "Leaving a card"):
a step back for a card that was opened on the site,
the list in the card's place for a card the visit started on,
one step for a wish that is made twice,
and the list when the step back is not heard of.
`src/app/display/display.component.spec.ts` holds that no kind of card closes itself and that Escape and a click on the backdrop ask to leave it,
`src/app/bird-card/card-page-bar/card-page-bar.component.spec.ts` holds the bar of a card's page to its one control and to an Enter that is held on it,
with Shift or another such key or without,
pressing the cross once and nothing after it,
and to saying of the cross's name and of the card's name when they are English,
and `src/app/bird-card/card-page-sign/card-page-sign.component.spec.ts` holds the sign of a page that waits:
its half second by the stylesheet's clock,
its line told to a screen reader once,
and its name and its line saying when they are English.
`search.component.spec.ts` also renders the real search template,
to cover the toggle's keyboard handling,
the counts standing in the header from the width the row holds them at and inside the panel in a narrower window,
and the rows of filter buttons,
with the names of their buttons in a stand-in German (the language's where it has them, English that says so where not),
and `src/app/store/filter-choice.spec.ts` holds what a click in such a row does (see "The rows of filter buttons").
It holds the rulings switch to being a button with a name and to saying whether it is on,
a food to the line that describes each of its three states,
and the form to telling a press on a food or on a habitat's count,
once,
in the language's name for it and a line that says it is English,
and to telling nothing of it any more after Back or Forward,
the bonus cards field to saying whether the keyboard works it,
and the cross of that field to handing the keyboard to the field when a key pressed it,
once the chosen card is gone,
to giving the field no focus of its own for a pointer,
and to an Enter that is held on it choosing no bonus card,
whether the field held a chosen card,
a card and a text or only a text,
with the Enter after it a press of its own.
`src/app/stats/stats.component.spec.ts` holds the six counts of the list to being buttons named by their count and their picture,
a count of a kind of card to saying whether it is pressed,
a habitat's count to its three states,
its name in the third,
which leaves its number out,
and the line of each,
and a click and a held Enter on a count to being the count's alone (see "Every control of the panel takes the keyboard").
`src/app/count.service.spec.ts` holds the count without cookies to a stand-in browser that writes down everything the service reads and touches:
the request,
when it is sent and when not,
the host a visitor came from,
Birdle's own line,
the names of a guess of a game of Birdle and of a game's end,
the name of a control that is used,
once for a page load and never before the page was seen,
at the visits address alone,
with no field but the name's,
and nothing for a string that is no name of the list,
everything that can ever be sent as a list made from the game's limit of guesses and from the list of the controls,
with that list written out and held under sixty,
the names of a page view,
the limit of four requests a second,
which one of a control's own things was used,
by the name its family's list gives it,
once for each,
and never a value under its neighbour's name or one the data does not have,
a screen that is drawn,
by its fixed name,
without a press and before no page was seen,
a card's page by the card's number,
and by its kind alone where the router came to it from Birdle or its page was loaded from Birdle,
until the router has been at the list or at the rules question page,
the language by the site's code,
after the visit and last of a page load,
every name of use as a list made from the two lists of fixed names and from the site's data,
with a digit in a card's number alone,
fifty cards in a hurry and twenty controls pressed in one moment,
with what leaves first and what is dropped,
the same fifty with a views address,
where the views of the cards leave first,
and what a page load sends at once with a views address and what waits,
a control that finds no room dropped whole,
with which one it was,
and the sentences about the count,
as they are put together with each of the two addresses set and empty (see "The count without cookies").
`src/app/count-families.spec.ts` holds the families of those names to the site's data:
how many there are and each one's members in the data's order,
how a member is said in a name,
that a value is a member only of its own family and only as the data has it,
every card by its number with its kind and whether its page ends with the part about the bird,
a card's number read from an address and nothing else of it,
and the section of a bird's part that a press stands in.
`src/app/count-search.spec.ts` holds what a typed search came to:
one of four words by what the list shows,
told once the typing has rested for a second and not for a word half typed,
with the second and the waits written in milliseconds,
never a word of the search,
and nothing for a search that an address or a step back brings.
`src/app/count-shown.spec.ts` holds the language the count is told:
English at once where a visit starts in it,
another language when its words are on the page and never English for the moment before,
nothing for a language whose file does not arrive,
the language a visitor picks,
and with the real address service what a first visit is told as:
English on the site as it is whatever the browser asks for,
the browser's language once a list has it shipped with an edition behind it,
and with such a list English and then the browser's language for a page view that opens off the list,
once the list is seen in it,
and without the rules question page the browser's language,
and never English,
at the address that page had.
`src/app/count.directive.spec.ts` holds the directive a template counts a control with to stand-in controls of each kind:
a click on a button,
a link and a fold's line,
a key that the site's own handler makes a click of,
something typed into a text field,
a panel's header when the panel is opened,
an option that the visitor picks,
an option of an autocomplete,
a slider's handle moved to another value,
nothing while the page is drawn or for a value the page sets itself,
a control that takes itself away at its click,
which is counted because the directive hears the click first,
the value of the site's data that a template hands over beside the name,
and nothing of the control but the name it was written with and that value.
`src/app/count-part.spec.ts` holds what the frame of the part about the bird tells the count of a press,
on a made-up part with a line of the page's after it:
a link to another place of the part and a small "i",
each with its section,
a link to the bird on another site and a link to a source,
nothing for a box's "Close" or a text,
and nothing for a press on the line the page puts after the part,
on its link or beside it.
`src/app/count-sheet.spec.ts` holds what the button that fetches a language's texts as a spreadsheet tells the count,
with the button as the site draws it,
the real service and a stand-in browser:
its name when it is pressed,
in one request without a body,
nothing while it is drawn,
nothing more when the file arrives or cannot be had,
once for a page load however often and in whichever place it is pressed,
the same name in another language,
and never the language,
the file's name or its address.
`src/app/daily/daily-page.component.spec.ts` holds the puzzle's page,
and among it what the page tells the count of a game:
a guess once,
by its number and by whether it solved the puzzle,
the two ends,
and what it tells after a page loaded again,
results cleared,
storage refused,
midnight with the page open and a game that another tab played on.
It also holds each of the three buttons that open a sheet,
pressed by itself,
and the button of a hint to handing the count their names,
and the sheet a newcomer is shown and a guess to handing it none.
The sentence search (see "Reading a search as a sentence") has three:
`sentence-search.spec.ts` for the parser as plain functions,
`sentence-search.reducer.spec.ts` for what the reducer does with a reading,
including its rule with the filter panel,
and `sentence-search.eval.spec.ts`,
which measures the search on 398 queries and holds it to floors.
`src/app/ruling-source.pipe.spec.ts` checks that every site the rulings cite has a spoken name (see "Routing and card detail").
`src/app/iconize.pipe.spec.ts` holds the marks that a symbol in a text keeps on its own line:
each of them,
the marks of a Japanese or Chinese sentence among them,
with the symbol in one piece that does not break,
and a letter,
a space,
a digit and an opening bracket after a symbol,
which are tied to nothing.
`src/app/words.directive.spec.ts` holds the ways a template says a text of the interface to a stand-in page that is OnPush,
as every component is:
the text in English,
in a language whose file arrives after the page was drawn and in a language that has none of it,
the `lang="en" dir="ltr"` on what is English in another language and only there,
a sentence's parts in the order the translation has them,
and the symbols' names (see "Internationalization").
A spec that draws a template declares `...WORDS` from that file; the lookup is provided in the root, so a spec does not have to name it.
`src/app/daily/daily-english.spec.ts` holds the daily puzzle to the same mark,
with a stand-in language that has a few of the puzzle's sentences:
the board,
"How to play",
the results,
a row and its tiles,
the line a screen reader is told,
the solved page and the text to share (see "The daily puzzle").
`src/app/english-in-parts.spec.ts` holds the same mark in the parts that say their texts through a method of their component,
with a stand-in German that has a few of their rows:
the line about the beak of a Fan Art Pack card,
the chips of a search read as a sentence with their notes,
the "Fan art" part,
the note beside a ruling,
the power in words under a card's fold,
the name of a ruling's source in a bonus card's dialog and in the list's panel,
and the line about a plate's upscaled picture under the plate and in the list of credits (see "Internationalization").
It also holds the part about the bird, which is the other way round: the part says that it is English, and a word of the site's in it that the language has says the site's language.
`src/app/page-language.spec.ts` holds `<html lang>` and `<html dir>` to the language of the store, and the CDK to being told a change of direction, with a stand-in language that runs right to left.
`src/app/store/language-choice.spec.ts` holds which language a visitor is shown (see "A first visit's language, and what is kept of a choice"):
which of the site's languages a browser asks for,
a language that is shown by itself,
one that is offered and one that is only listed,
when the first visit's line is there,
and what the picker lists and finds.
It also holds what a page view that opens off the list holds back (`heldBack`):
on each kind of page,
for a visitor who never chose,
one who keeps a choice,
an address that names a language,
and a browser the site shows English to.
`src/app/language-picker/language-picker.component.spec.ts` holds the language picker (see "The language picker"):
where its panel stands for a button anywhere in a window of any size,
the button's two names,
the flag of the language in use on the button,
the rows and their marks,
the flag that begins every row,
by the language's code,
with an empty `alt` and its box before the picture is there,
that it holds no address,
the search field,
the arrow keys and Escape,
what a pick hands on,
and its words in a language that has some of them.
`src/app/first-visit/first-visit.component.spec.ts` holds the one line of a first visit: each kind of line, its words and marks, what its buttons hand on, and when it is not there.
`src/app/ruling-texts.service.spec.ts` holds the rulings in the visitor's language (see "The translation memory, and the files built from it"),
with a language of its own that the site does not have:
that nothing is asked for in English or in a language without a rulings file,
that the file is asked for when a ruling is first asked for and once,
a ruling without a translation,
a heading the list joined from two,
a file that cannot be fetched and is asked for again later,
a translation with markup or a symbol its English text does not have,
one with a tag that is opened and not closed,
every example of the list that the builder is held to as well (`ruling-texts.fixture.json`),
and the list's panel drawn before the file is there and drawn again when it is.
`src/app/ruling-note/ruling-note.component.spec.ts` holds the note beside a ruling (see "The note beside a ruling"):
what it says of a ruling by its record and by its source,
its name for a screen reader,
when it shows,
how long it waits for a mouse that is on its way to the box,
what another ruling in its place does,
what Escape does,
with the focus in the note and elsewhere,
where its box stands on a ruling that is shown in translation (clear of the ruling where the window has the room on a side of it,
clear of its "English original" where it has not,
under the button "English original" where it has no room clear of the open English text,
and under its mark as always on a ruling that is shown in English),
and its box on a page with a bar that stays at its top (under the bar's foot, and closed when its mark goes under the bar).
`src/app/store/ruling-notes.spec.ts` holds what the note is told (`modelDrafted`, `modelEdited`) to never being both,
to being the same wherever one text of one ruling is shown and to reaching the list's panels and the rules question page.
The specs of the four places that show a ruling (`bird-card-detail.component.spec.ts`,
`bonus-card-detail.component.spec.ts`,
`ruling-card.component.spec.ts`,
`ruling-finder.component.spec.ts`) each hold every ruling the place can show to having one note,
after its source,
with that ruling handed to it.
`src/app/note-box.ts` has no spec of its own: the specs of the two notes that open their box with it hold it.
`src/app/translation-note/translation-note.component.spec.ts` holds the note on a card's texts that are not a printed edition's (see "The note on a card's texts that are not printed"):
a row for each such text and what it says by who wrote it,
the sentences under the rows,
what each row hands to the form,
the button that shows the English text,
what the page is told to tint,
the mouse,
the keyboard and a press,
a box that stands beside its mark,
and under it where another part of the page stands beside what holds the card's texts,
a box that keeps to the column of the card's texts where that column is narrower than the box,
a page that is lent room,
a box that closes when its mark goes under a bar that stays over the page,
and another card in its place.
`src/app/translation-note/translation-footer.component.spec.ts` holds the footer's sentence to a language that has a machine's text and to no other, and its mark to having a name.
`src/app/store/english-card.spec.ts` holds a card's texts that are not printed to their English text, in place, with the printed ones left alone.
`src/app/correction/correction.component.spec.ts` holds the button to the form for a better translation: a button and no link, the address it opens, and its words.
`src/app/language-sheet/language-sheet.component.spec.ts` holds the button to the workbook of a language's texts (see "The translation memory, and the files built from it"):
a button and no link,
nothing asked for until it is pressed,
the one file of the page's language and the name it is saved under,
one request while a file is on its way,
nothing on an English page,
the line that says a file could not be had,
after an error and after a page in the file's place,
its words in a language that has them,
the keyboard,
and that a file is saved through a link that is in no document.
The specs of the note on a card's texts, of the footer's sentence and of the language picker hold where that button stands in each, and the note's that the note takes none of its presses.
`src/app/ruling-original/ruling-original.component.spec.ts` holds "English original" (see that section):
closed at first,
the English text it opens and its mark,
each ruling its own,
its press kept from what is around it,
the keyboard,
and another ruling in its place.
The specs of a bird's page and of a bonus card's dialog also hold where the note on a card's texts is drawn and where not, the English texts in place and the tint.
`src/app/offline-files.spec.ts` covers handing the files a first visit has loaded to the service worker (see "What the service worker keeps for a visit without a connection").
`src/app/store/view-address.spec.ts` and `src/app/view-address.service.spec.ts` cover the view kept in the address,
and the rules question kept there with it:
what is written and read,
and when (see "View in the address").
`src/app/view-address.service.spec.ts` also holds a page view that opens off the list (see "A first visit's language, and what is kept of a choice"):
English on a card,
on the rules question page and on the daily puzzle,
the browser's language told to the list's form once,
when the router is at the list's own address and the form listens,
which coming from the puzzle is after the router has arrived,
a choice that is kept,
a language the address names and a pick followed on every page,
filters alone and a search text,
and a reload off the list.
`src/app/browser-history.spec.ts` covers what keeps that view from a script that follows the address:
the writes that go through the browser's own history functions,
the mark that says an entry was written by the site,
and Back,
Forward and a page shown again ending at the site.
`src/app/store/ruling-finder.spec.ts` holds the rules question search to its fixture,
in every language of the site (see "The rules question page"),
and the two specs in `src/app/ruling-finder/` render that page's template and drive its opening and closing.
`src/app/rules-page.spec.ts` holds the flag of the rules question page (see "The rules question page") to each of its doors in the app,
both ways,
whatever the flag says:
the link above the list,
the page's dialog,
the page's address with a question and without (a page opened at it, Back or Forward onto it and a link inside the app),
a question in the address,
and what the count is told and sends:
the kind of page,
and the screen that is drawn,
which is the page's own by its name while the site has the page,
and the list's,
never the page's,
for the page's old address without it.
The specs of the page set the state they are about with `tryRulesPage(true)`, and `tryRulesPage()` afterwards puts the flag's own value back, as the specs of the Fan Art Pack filter do with theirs.
`src/app/bird-side/bird-side.spec.ts` holds the site's frame around the part about the bird (see "The bird side of a bird's page"):
that a bird without the part is answered at once and asks for nothing,
that a bird's file and the part's style sheet are fetched once and asked for again after a failure,
that the markup of three parts the site ships is let in whole (the browser tests open every one),
that a part with anything out of the lists is refused whole and runs nothing while it is read,
that the lands of the map come between their two marks and only when the map is near,
that the site's own words follow the language and a page's own texts do not in a language that has no translation of them,
what a link to another place of the part and a link that leaves the site do,
when a picture is asked for,
and that Escape is kept by an open box and left alone otherwise.
It also holds the part's texts in a language (see "The part's texts in a language"),
with a language's file of its own:
that nothing is asked for in English or for a bird the language's file does not name,
that a bird's texts are asked for with its file and once,
that a part waits for them no longer than the page's three seconds,
which texts a piece of a part's markup has and which translations of a text fit (`bird-texts.fixture.json`, the list the builder is held to as well),
that every text of three parts the site ships is one the reader finds,
a text shown in the language with its `lang` and `dir` inside the part that says English,
a translation with tags read by the part's reader,
one that does not fit,
which stays English,
a file that fails and is asked for again by the next page,
a language file that arrives late and a language that changes,
the fixed words beside the texts,
the mark at the part's head (there for a machine's text and for nothing else, what it is told, the English texts in place and back),
and a text of the range map in the frame that a bird's two maps share,
whichever comes last.
`src/app/bird-side/bird-texts-note.component.spec.ts` holds that mark and its box:
the sentences,
with the one about texts left in English only where the part has such,
the site's language on the note inside a part that says English and the mark on each word the language lacks,
the button that asks for the English texts and back,
what the button to the form hands over,
and the mouse,
the keyboard,
a press,
Escape,
a press elsewhere and another language in its place.
`src/app/bird-side/part-proposals.spec.ts` holds the link the frame adds to a part that is not written (see "The bird side of a bird's page"),
on a made-up part:
one link after the page's own line,
inside the part's section,
with the address of the form that corrects a page and the card filled in,
a link for each such part,
each named after its own part,
nothing added to a page whose parts all stand,
no link where the section names another form or the part is drawn for no card,
the link taken away with the part,
its words in a language that has them,
and a press that tells the count the forms' name and the form the link leads to,
and never a source of the part.
`src/app/bird-sightings/bird-sightings.spec.ts` holds the map of recorded sightings and the frame it shares with the range map (see "The map of recorded sightings"):
that the list of the birds is asked for once in a visit and a bird's file once,
with the part's style sheet,
that a list,
a file or a sheet that cannot be had is asked for again by the next page,
that a page is held for the page's own three seconds and no later page for a request that has had that long,
that the three seconds of a bird's file are counted from when that file was asked for,
on a later page of a visit too,
the frame in the Range section with its two chips,
the range view as the bird's file has it,
the arrows going round,
the shape of the lower of the two maps told to the stylesheet for the arrows' place,
a finger that goes sideways and one that scrolls,
where the keyboard goes when its view is no longer shown,
the frame being the box that its line for a screen reader is laid out against,
an open box of the view that goes closed with it,
the lands of the world in the page once and going with the view,
a bird with one of the two maps,
a piece that is refused whole,
and the frame's six words following the language.
`bird-card-detail.component.spec.ts` holds the page to asking for a bird's sightings by its scientific name,
to handing the part both answers once both are known,
to waiting for a map no longer than the page's own three seconds,
and to a map that stands alone at the end of the sheet of a bird without the part.
Its specs of the part go by a list of their own of the birds that have it, with one bird in it, as the specs of the two forms do, so none of them changes when a bird gets its page.
A spec that builds `SearchComponent`,
`AppEffects` or `ViewAddressService` must provide `ADDRESS_BAR` (`FakeAddressBar` in `src/app/view-address.fake.ts`),
or it writes to the address of the page the specs run in.
`src/app/plates/plates.spec.ts` and `src/app/store/asset-packs.spec.ts` cover the historical plates:
that a card's page has its plate whatever the visitor has chosen for the cards and that nothing is fetched for a card without one,
the plate's place and the room of its credit held until the credit is there,
the credit under the page's plate (the line that names who a scan comes from and its source,
with and without a holder,
in a language's own order,
and after a late language file;
the line that names a scan's licence,
whom it asks to be named and that the picture was cut,
on a plate that is also in the public domain and on one that rests on its licence alone;
the ground,
and the sentences a ground can have beside it for a plate,
with the name and the year where a language puts them and after a late language file;
the line of the ground that rests on two years,
which is the English one and says so where its translation has lost one of its three places,
under the plate and in the bird's row of the list;
the sentence about the beak on a bird's page and not on a hummingbird's),
the credits list,
whose rows say the same,
the printed beak direction on a card that shows a plate,
the beak icon of a page's card that shows none,
for every bird and so for every mark the card data has,
and that a card subscribes to the chosen pack once;
`search.component.spec.ts` covers the "Bird display" select that offers them,
which is in the panel whatever the search text is,
after the language's button,
the Expansions list and the promo packs and before Reset,
and `src/app/search/asset-pack-dialog/asset-pack-dialog.component.spec.ts` the note that opens when a pack is chosen there that is neither the silhouettes nor the plates,
under the pack's name.
`src/app/store/default-display.spec.ts` holds who is shown which birds,
by what the visitor's browser has stored (see "The display a visitor starts with"),
against the test browser's real `document.cookie`:
the plates for a visitor who never chose,
with nothing opened and nothing stored;
a stored choice of the plates or of Robbie's birds kept and honoured;
the plates for a visitor who chose the plates and went back to the silhouettes while the silhouettes were what nothing stored meant;
the plates for a stored pack the site no longer has,
which is taken away;
the silhouettes chosen,
which are stored and are the next page's display;
the plates chosen again,
which takes the stored choice away;
and the note opening for Robbie's birds alone.
`src/app/near-screen.spec.ts` holds the wait of a list's card for its bird's picture (see "A card of the list asks for its picture when it is near"):
a card in sight told once,
a card that is drawn within a window's height below the window told in the turn it is drawn in,
one just past that left to wait,
the cards that are drawn together looked at once,
a card far down the page told when the page is scrolled to it,
a wait that was ended,
every waiting card told when the page goes to paper,
a bird's and a hummingbird's card that paint no bird while they wait and print their beak direction all the same,
a card of the list's first screen painting its bird in the turn it is drawn in,
a card that is not the list's painting its bird at once,
and a card that follows a change of the display once it paints.
`src/app/app.component.spec.ts` holds the footer's line about the painted birds:
its sentence,
which is said whatever the display,
its place,
the button that ends it opening the list of plate credits,
and in another language the sentence saying that it is English beside a button that is translated.

These specs deliberately **pin current behaviour, including where it is wrong**.
Known-buggy behaviour is pinned with a comment naming the issue rather than corrected, so a fix is always a deliberate test change.
Don't "fix" a failing spec by loosening the assertion — work out which side is wrong first.

`test/*.test.mjs` holds checks that are not Karma specs and run under `node --test` (`npm run test:data`), as their own CI step.
`test/extra-assets.test.mjs` is one because it has to list directories,
which a spec in the browser cannot:
it asserts that the packs' indexes (`extra-assets.json`,
and `src/ai-pack/pictures.json` for the pack that only a local build has) list exactly the `.webp` files in each `cards/birds-<pack>` directory,
in both directions,
and that `scripts/images/index-extra-assets.sh` regenerates them unchanged and still runs with one of its lists empty.
`test/fonts.test.mjs` is the same kind of check for the fonts:
every file in `src/assets/fonts` has a row in that folder's README with an allowed licence,
its licence text and its SHA-256;
nothing in `src` loads a stylesheet or a font from another host,
and that check is itself run against the ways such a line can be written;
Jost,
Open Sans and Pangolin keep every subset,
each under the `unicode-range` Google's stylesheet gave it,
but for Jost's two `latin` faces,
whose range is Google's less exactly the two marks U+0304 and U+0308;
no face of Jost can draw in parts a letter that another face of Jost has whole (see "Fonts are files of the site");
every Latin and Cyrillic letter the language files use has a glyph in all three (for Jost that takes the site's own two `ukrainian` files);
and `ngsw-config.json` has the service worker fetch the first screen's fonts with every version (see "Fonts are files of the site").
It also holds the fonts of other scripts (see "A script that the text families do not hold has a font of its own"):
every character of every language's texts has a glyph in a font the site serves for that language,
and every character of a language's own name in the text families or in the font of the names;
the gate is tried on made-up languages in a folder of temporary files (a letter that the script's file lacks,
a letter outside its family's range,
a language whose script has no family,
a letter that the record says is typed and the file lacks,
a name with a character more),
and has to name the character,
the file its text is in and what to run;
the Japanese family holds every kana,
which a visitor types,
whether a text of the site has it or not;
`src/_fonts.scss` declares every family of `scripts/fonts/script-faces.json` as the record says and ties it to its languages;
every list of families of a stylesheet that ends in a generic family names the script's property before it,
which the check is held to on planted lists;
a list of families of a stylesheet that ends in no generic family is one the test names,
with why no text in another script is drawn by it;
the picker's names and the line that offers a language are drawn from the font of the names and by no script's font;
no group that the service worker fetches ahead holds a script's font;
and the font files of the tree are under 5 MB together.
`test/icon-font.test.mjs` holds the icon font to the list of icons beside it: every icon a template asks for is in the list, every listed icon is used, and the file holds exactly the list.
`test/jost-ukrainian.test.mjs` holds Jost's two `ukrainian` files to the six letters Jost lacks and nothing else,
under a `unicode-range` of only those six,
and to saying in their own name table that they are a changed Jost and what was changed.
`test/offline-pictures.test.mjs` does the same for the pictures the service worker fetches by itself (the `first-screen-pictures` group of `ngsw-config.json`):
every picture a template,
a component or a stylesheet can draw is in the group,
every such address is written in one piece (one put together with `+` cannot be followed),
every line of the group names a file,
nothing in it is drawn by nothing,
and no group the worker fetches by itself reaches a bird picture,
a link-preview picture,
a card's page or the card data (see "What the service worker keeps for a visit without a connection").
`test/pwa-icons.test.mjs` holds the site's logo in every place it stands,
the icons of the installed app and the tab's icon (see "The site's logo" and "The icons of the installed app"):
every icon the manifest names and the page's `apple-touch-icon` is an opaque PNG of the size its entry says,
on the manifest's `background_color`,
with a drawing that stands out from that ground,
and a maskable one has nothing but the ground outside the safe zone;
the manifest has an icon of 192 and of 512 px for `any` and for `maskable`,
one purpose an entry;
the page has one `apple-touch-icon` link,
written so that `<base href>` puts it under the site's own folder,
and its `theme-color` is the manifest's `theme_color`;
the page names the tab's icon once,
as `favicon.ico`,
which holds three pictures of 16,
32 and 48 px,
each without a ground:
its four corners are clear,
and the drawing's outer edge is 3 to 1 or more from what is around it as the picture is seen on a light tab,
a light tab strip,
a dark tab and a dark tab strip;
the outline of the tab's icon has a colour of the drawing's own,
and with it the drawing fills its tile and stays inside it;
each pixel of the tab's icon is the drawing's shapes over the outline's one colour,
with its colour as it is;
at 16 px the drawing's outer edge is 3.11 to 1 on the dark strip and 2.96 on pure black,
which is under the line and darker than a strip,
and at 32 and 48 px it is over the line on black too;
the icons of the installed app and the manifest are,
by their SHA-256,
the files they were when the tab's icon lost its ground;
the manifest's `background_color` is the ground of the drawing;
every named file is one the build copies,
no PNG of the folder that the build copies is named by nothing,
each file is,
byte for byte,
what `scripts/images/pwa-icons.mjs` makes of `scripts/images/logo.svg`,
which gives the same bytes twice;
the drawing is the one that was chosen,
by its SHA-256,
and lies outside `src`,
where no file has its bytes under any name;
it is a plain drawing by the test's own reading of its text:
rects,
circles and paths in flat colours,
with no picture,
script,
text,
style,
font or address;
each picture has the drawing's colours at its places (the bird's body,
eye,
beak,
wing and tail,
the search field,
its rim,
the word typed into it and the magnifying glass) and nothing but the ground beside the drawing,
or in the tab's icon nothing at all beside the drawing and its outline;
and no PNG or `.ico` under `src` or beside the script is a file of the logo the site had before (`scripts/images/logo-before.json` has their SHA-256).
It tries the check on copies with one fault each (a transparent pixel in an icon,
an icon on no ground,
the tab's icon on its square ground,
which is the file the site had,
one of its three pictures left on that ground,
a corner of it that shows something,
the tab's icon without its outline,
which is told on a light strip and not on a dark one,
as a black shape on nothing,
with its colours multiplied by how much of each pixel shows,
and with an outline of another colour,
a dark pixel past the safe zone,
a ground as dark as the drawing's lines,
a ground that is not the drawing's,
a missing purpose,
a missing size,
two purposes on one entry,
a file the build does not copy,
a second theme colour,
no link,
two links,
a link with a slash before it,
a file that was encoded again,
a file left in the folder,
the tab's icon under another address,
named twice or not at all,
with two pictures and with one byte changed,
an icon and a tab's icon that the same script made of a drawing with one colour a shade off,
a changed drawing with the script not run,
a file of the logo before back under `src`,
one of its icons named again,
and a copy of the drawing under `src`) and fails on a fault that is not found.
It holds its search for such a copy to a folder it makes, with the drawing under its own name and under another, some folders down, and with two files that are nearly the drawing.
It plants in the drawing,
one at a time,
a picture,
a script,
a handler,
text,
a style sheet with a font,
a font,
a style,
a link,
a `<use>`,
a `<foreignObject>`,
a paint from elsewhere,
a named colour,
an entity,
an instruction and a second namespace,
and holds its own reading and the script's reader to refusing each.
`test/share-picture.test.mjs` holds the picture that a shared link shows and the lines of the page's head that name it,
as far as files show them (see "The picture a shared link shows"):
the file is a JPEG of 1200 by 630 pixels,
under 300,000 bytes,
and not the screenshot of the list that it was,
by that file's SHA-256;
`src/index.html` says each line of a link's preview once,
the title as the page's `<title>`,
the picture at its address with the size the file has,
for Twitter's card too,
and in the two `alt` lines every line of words the picture has;
the page that the picture's script draws from holds one picture and three lines of the decided words,
in two faces that are files of `src/assets/fonts` with their rows in that folder's README,
in the drawing's ground and its brown and no other colour,
with no address but data;
and the mark is the drawing's shapes at their own size on the drawing's ground,
with the drawing's colours at its places,
its ground where the tab's icon has its outline,
in the picture's middle square above the name.
It tries its reading of the file on a copy that is taller, on one that is too large, on one cut short and on a PNG.
It tries its reading of the head without each line, with each line twice and with a line that says something else.
It starts no browser.
`test/i18n-files.test.mjs` holds the three copies of a language's texts to each other (see "The translation memory, and the files built from it"):
the cells of every workbook to the lines of its memory,
by reading each workbook again with the importer,
and every language file to being,
byte for byte,
what the builder makes of its memory.
It tries that on copies with one fault each (a changed cell,
an emptied cell,
a cell of the interface,
a changed line of printed text,
a line taken out,
a line that no cell has,
a changed writer,
the workbook's lines in another order or with other line ends,
a language file changed by hand) and fails on a fault that is not found.
A line that stands twice in a memory is refused by the memory's reader, which names its place, before the importer has anything to say of it.
It holds the importer to giving a memory that was made elsewhere the file of its language in its first line, and to refusing a memory of another language.
It holds `.gitattributes` to pinning the line ends of the memories.
With a language that is made up and stands in no file of the repository it holds what the builder does with a line by who wrote it:
the short form (`m`, `c`),
a card's own line before the plain one,
an orphan,
a text that stays English,
a machine's line never where a printed text or a text by people stands,
a line by people of a card's own never where a printed text was typed in for that card,
and a printed text given to the cards it was typed in for.
And it holds a rulings memory to the file it is built into (by the English text,
with who made each translation,
no markup and no symbol but its English text's,
and no `<` that opens a tag and does not close it),
the builder to the list of examples the site's own look at a translation is held to (`src/app/ruling-texts.fixture.json`),
every English ruling to fitting that rule as its own translation,
the rulings files to the rulings memories,
the four templates that draw a ruling to asking for its text in the visitor's language,
and the English rulings to a hash,
whose message says what a changed ruling does to its translations.
And it holds a pages memory to the files it is built into (see "The part's texts in a language"),
with a language that is made up and lines about the repository's own pages:
the builder to the list of examples the site's own reader is held to (`src/app/bird-side/bird-texts.fixture.json`),
a bird's file by kind and English text,
with who made each translation and how many texts are left,
a plain line on every page that has its English and a card's own line before it,
a person's line before a machine's,
a line that is not built (a reworded text, an orphan, a text that stays English),
each fault the builder fails on (a tag or a symbol its English lacks,
a missing tag,
the source's own words,
a text between quotation marks,
a fixed word,
a figure,
a kind that is none,
a memory of another language),
a word of Wikipedia's,
which has a line where a page sets it without quotation marks and none on a page that quotes it,
the cap,
the command (the files it writes,
the same bytes twice,
the language file naming the birds,
a file changed by hand,
a file no memory makes any more,
a memory that is gone,
the list of every marked text of a page),
a folder that cannot be written to,
where the builder says so,
leaves the files as they are and fails nothing (a folder without its write bit stands in for a source that a container has to read only, and a user who writes there all the same skips it and says so),
and the repository to having no built file committed,
the package's build scripts to beginning with the builder,
and every language file to naming birds exactly where its language has a pages memory,
which today is no language.
`test/i18n-sheets.test.mjs` holds the workbooks of a language's texts that the build makes for readers (see "The translation memory, and the files built from it"):
a workbook for every language of the list but English;
every text of a committed language file to being a row,
once,
with no row more,
by a count of the test's own;
a row's English text to the English card;
what a row says of who wrote its text to the file's mark and to the line of the memory that the builder takes,
which the test finds by a reading of its own;
the first sheet to saying what the marks mean,
that a machine's text may be wrong and how a correction is sent,
and to "1 text" where a writer has one;
a text of the interface that is,
word for word,
the translation that a record of `scripts/` brings for it to a note that says so,
every other row to having no such note,
the first sheet to counting such texts,
each such note to the words of the repository it rests on,
and the maker's list of those records to every file of `scripts/` that holds translations;
and the address in a row to the address the site's own button opens for that text,
with the maker's copy of that function held to the app's.
With a language that is made up and stands in no file of the repository it holds a text of each kind of writer to a row that says so,
a flag,
a goal,
a word of the interface,
a ruling and a heading among them,
a text that is not built to being no row,
what a line's `read`,
`check` and `mcheck` and the record of aligned lines put into a row,
and a label that a made-up record brought to its note,
with a label that was worded anew,
a machine's and a printed one to none.
It holds the maker to stopping where a built file's mark and its line say two things,
to the same bytes twice and in another process,
to naming a changed workbook and a file that is no language's with `--check`,
to the list as it is (a language more is a workbook more, and a language without a memory stops it),
to a text cell for a text that begins as a formula begins,
and to naming a text that no workbook can hold.
It holds the importer to refusing such a workbook,
`package.json` to making the workbooks as the build's last step,
the app to the folder's name,
`src` to holding no workbook,
and `ngsw-config.json` to reaching none by any group,
which it tries on a copy with a workbook put into a group the worker fetches by itself.
`test/flags.test.mjs` holds the flag pictures that came in with their source on record to that record,
`scripts/flags/flags.json` (see "Flag pictures"):
every flag of the record has its two files,
each 80 px high,
as wide as the proportions of the fetched file make that,
and the file its entry pins;
a code has the flag of the country the test names for it;
no flag file is in the folder without an entry,
but for the files that were there before the record,
which the test names by their twelve codes and holds to being the files they were,
so that no flag and no other picture comes in under them;
an entry names a file page of Wikimedia Commons and the file of that page as it was uploaded,
each with the time of its request,
its size and its SHA-256,
and quotes words of the page that say public domain,
with every licence box of the page named public domain or CC0,
and the two lines about rights of the page's structured data;
what an entry says of its page is held to a mark of what was read there,
so that a changed word fails until it was held to the fetched page again;
the one entry whose page says something else than public domain in its structured data is named,
with the words (Serbia's, whose page says "copyrighted" there beside its statements of public domain);
and the table of the folder's README is the record's,
row for row.
It tries the check of `scripts/flags/flags.mjs` on copies with one fault each (an entry taken out,
a file missing,
a file of another size,
a file that was encoded again,
a file without an entry,
a page under a licence,
a rendition in the file's place,
a host that only looks like the file host and others) and fails on a fault that is not found.
A record that is not in order ends the script with what is wrong there, by name, also when it is handed the fetched files, which it then leaves alone.
So do a record that is no record and a folder of fetched files that is not there.
It starts the script by a path that has a link in it, where the script once did nothing and ended without a word, and holds it to checking there as well.
It holds the script's readers to made-up pages and drawings:
a picture's size from its own header,
a page's words,
the names of its licence boxes,
its notices and the lines of its structured data,
a page that writes its structured data in a way the reader does not know,
which is named and not read as a page without the lines,
and what an SVG holds that could run or fetch while it is drawn.
With `FLAGS_FETCHED=<folder>` it runs the script on a folder that holds the fetched pages and files,
which are not in the repository:
every quoted word is looked up on its page,
every box a page sets as a notice has to be quoted,
and the two lines of the structured data have to be the page's.
A test of its own is about the pictures, which are made again there; on a machine whose ImageMagick is not the one the record names it is skipped and says so.
It runs the making with a folder of temporary files of its own and holds it to leaving nothing there, also no link of ImageMagick's.
Which flags a build ships is not that test's: `test/languages.test.mjs` holds the folder to the list of languages and to the build.
`test/i18n-markers.test.mjs` holds the language files to the symbols the site has pictures of (see "Internationalization").
`test/languages.test.mjs` holds the list of languages (see "Internationalization"):
the files to the list in both directions,
every code to being one `Intl` has a language for,
the two old codes to staying readable,
every language to saying whether it has shipped,
a language that would be offered to having its sentence,
today's state by name (English alone has shipped),
and that every language has its flag,
which the picker names by the language's code and every build ships,
and that no build copies a flag of the folder whose language is not in the list.
`test/translation-form.test.mjs` holds the form for a better translation to the address the site opens it with (see "The form for a better translation"):
the form's fields,
their kinds,
their order and which must be filled in,
that the address names GitHub's own two parameters and otherwise only ids of fields a link can fill,
that the text as the site shows it is handed over only while the address stays short,
and that no file of the app writes the address into an element.
`test/interface-words.test.mjs` holds every text of the interface to the lookup and every text of the lookup to a row of the `Other` sheet in every language file;
it reads the templates and the code of `src/app`,
each template beside its component,
so that it knows which of the component's members ask the lookup,
and fails on what such a member answers in an element that does not say whether it is English;
its own reading is held to planted templates in its first test,
and it holds the table of `i18n/README.md` that tells translators where the rows without a note of their own are shown to the order the sheet has them in (see "Internationalization").
`test/sentence-search-rows.test.mjs` holds the `Other` sheet of every workbook,
and the language file made from it,
to having each key once and every row the chips of a sentence read (see "Internationalization").
`test/data-corrections.test.mjs` holds the points of the bonus cards that were read on a printed card to that card,
and five birds to a value that was read on no printed card (the points of one, and a habitat, a food cost or a facing of four others),
and the appendix entry about caching food to Mountain Chickadee,
for which the publisher's appendix was not read,
and the appendix entries of 44 birds to the words of the printed appendix,
and the entries of 18 birds of the Americas expansion to the nine cells of that box's printed appendix,
and says in its comments where each was read.
Photographer pays 6 points for 6+ birds:
the data said 7 from 2020 to December 2026,
a number that no printed card that was read shows,
and 6 is what the publisher's Bonus Cards Update Pack prints,
what the Asia expansion's English card prints on the publisher's photo in the design diary on its page of that expansion,
what the French card prints on a player's photo,
and what the publisher says in the answer that ruling 20220610 cites,
which the test reads in the comments the repository keeps.
Anatomist has two printings and one row: the row keeps the 7 points for 4+ birds of the base game's card, and its note and ruling 20230110 name the 6 of the Asia expansion's printing.
The test also holds the other lines of the Update Pack,
score bands that do not overlap,
and every translation that keeps the English counts of birds to the English points,
with the rows that say otherwise listed by name.
The German and the Lithuanian Photographer said 4 and 7 points until December 2026,
and the test holds each to the 3 and 6 it says since:
a script wrote the English card's numbers into the two lines,
and no printed German or Lithuanian card was read (see "Internationalization").
The bird with the points is Horsfield's Bushlark (card 297),
which the test holds to 3 points:
a visitor reported 3 where the data said 2,
the Wingspan Wiki's page for the card says 3,
and this repository said 3 once before,
from January to October 2025,
until a spreadsheet that was brought in whole put the 2 back,
which stood until December 2026.
The printed card itself was not read, and the test's comment says so.
The four others are held to the value the data had until that spreadsheet came,
which is also the value on the Wingspan Wiki's page for each card:
the Green Bee-Eater (card 398) lives in forest and grassland and not in wetland,
the Eurasian Hobby (card 111) costs one food,
an invertebrate or a rodent,
and not one of each,
the Purple Martin (card 192) faces left,
and Gould's Finch (card 289) faces right.
The data said the other value of each from October 2025 to December 2026.
No printed card was read for any of the four, and the test's comments say so.
The appendix entry about caching food stands on Mountain Chickadee (card 171),
which caches a seed,
and not on Mourning Dove (card 172),
the card after it,
which lays an egg and carried the entry in the English and the Portuguese data until December 2026.
The test holds the English data to that by the powers:
each of the five birds with the power "Cache 1 [seed] from the supply on this bird." carries the entry,
one text on all five,
and none of the four birds with the power "Lay 1 [egg] on this bird." has an appendix entry.
It holds the Portuguese data to its entry on Mountain Chickadee and to none on Mourning Dove.
And it holds the Danish,
the French,
the Lithuanian and the Polish data to the same,
each to the entry its Carolina Chickadee carries:
they had it so while the English data had the entry on the Dove,
and the place of the entry rests on them and on the powers.
The publisher's appendix was not read for it, and the test's comment says so.
Read since,
the printed appendix of the base game names Mountain Chickadee among the five birds of that entry (p. 7) and Mourning Dove among four birds that lay an egg on themselves and have no entry (p. 8).
The appendix entries of 44 birds are held to the printed appendix of their box, which was read for them in December 2026: the base game's, the European expansion's, the Oceania expansion's and Asia's.
The test's comments name the box and the page of each.
Six birds that showed no entry carry the passage the print gives them:
Broad-Winged Hawk,
Canvasback,
Red-Breasted Merganser,
Eurasian Nuthatch and Hooded Merganser the text of the other birds of their printed cell,
and Brant the 25 words of a passage that stood on no card.
Four entries are without a slip of typing (Masked Lapwing, Coal Tit, Common Little Bittern and Squacco Heron),
and the entries of Emu,
Kea and Southern Cassowary have the sentence of their passage that they lacked.
Four passages of the base game stand on their 25 birds in the print's words:
"These birds" for "The cowbird" on the five birds that lay an egg when another player lays eggs,
"the size specified on your predator’s power" on the ten birds that hunt a card from the deck,
the passage whole on Gray Catbird and Northern Mockingbird,
where the print doubles one word and the entry has it once,
and the print's 116 words on the eight birds that move to another habitat.
The two passages that were written from the print are held by their count of words and by the words they gained, not by a second copy of the passage.
Three entries of Asia have a symbol they lacked,
`[invertebrate]` on Verditer Flycatcher and `[card]` on Rhinoceros Auklet and Sri Lanka Frogmouth,
each taken from the bird's own power and not from a look at the print's drawing.
Eurasian Golden Oriole and Eurasian Tree Sparrow have the print's square brackets around "specific food type", which the site shows as text, and Zebra Dove's entry has the print's comma.
The entries of fourteen birds differ from that printing in their words and were left so,
and the test does not hold them:
on eleven birds of the base game the site says more than the print,
and on Green Pheasant,
Rhinoceros Auklet and Sri Lanka Frogmouth it shows the sentences of a shared printed cell that fit the bird's own power.
No other printing of the appendix was read.
The test also holds twelve entries of four translations,
each copied or moved inside its language and none translated:
in Danish,
Polish and Portuguese Broad-Winged Hawk,
Canvasback and Red-Breasted Merganser carry what the language's American Kestrel,
Northern Shoveler and Black Tern carry,
the Danish Loggerhead Shrike what the Danish Acorn Woodpecker carries,
the Portuguese Hooded Merganser what the Portuguese Gray Catbird carries,
and the French entry that stood on American Redstart,
to which the print gives no passage,
stands on White-Backed Woodpecker,
to which the print gives it.
The Americas expansion is the fifth box whose entries the test holds to the print, and until December 2026 no bird of the box showed an entry.
Its printed appendix explains 18 of the box's birds in nine cells, on p. 9 and p. 10, a cell for the birds it names together.
The test holds each of the 18 to the passage of its cell, the birds of one cell to one text, and every other bird of the box to having no entry.
Six cells explain a power:
Blue-Headed Parrot's;
Ruddy Ground Dove's and Yellow-Headed Caracara's,
on what counts as a reset of the birdfeeder;
Rufous Hornero's;
that of Greater Rhea,
Orinoco Goose,
Peruvian Sierra-Finch and Smooth-Billed Ani,
on which birds are adjacent;
that of Yellow-Headed Caracara,
Plain Chachalaca,
Barred Antshrike and Paradise Tanager,
on the food in the birdfeeder after another player resets it;
and that of Correndera Pipit,
Red-Crested Cardinal and Ultramarine Grosbeak,
on where the second bird is played.
Three cells explain no power,
and the test holds the data to agreeing with each:
Firewood-Gatherer does not count for the Photographer bonus card,
Horned Guan counts for Anatomist,
and Greater Rhea,
Titicaca Grebe and Western Rockhopper Penguin are flightless and have `*` for a wingspan.
Two birds are named over two cells and carry both passages, in printed order, joined with `<br><br>`: Yellow-Headed Caracara and Greater Rhea.
The two symbols of Blue-Headed Parrot's entry, `[seed]` and `[fruit]`, were taken from the bird's own power, in the power's order, and not from a look at the print's drawings.
The paragraphs of a cell were read off the short lines of the print's text, not seen on a page, and are joined with `<br>`.
The print's own spellings stand: "the bird feeder" in two words once, beside "birdfeeder", and "the feeder".
A cell of at most 26 words stands in the test whole,
and a longer one is held by its count of words and of paragraphs,
by its first and last six words and by the SHA-256 of its text,
not by a second copy of the passage.
The print's two general paragraphs of p. 9, on the powers at a round's end and at the game's end, stand on no card.
No language has an entry for a bird of the box, so every language shows the 18 entries in English.
No other printing of that appendix was read.
`test/note-sheet.test.mjs` holds the notes sheet (`scripts/transform/wingspan-note-list.xlsx`, sheet `Birds`) and the card data to each other,
because the notebook takes a bird's native name and appendix entry from that sheet by position (see "Data pipeline"):
every row that has a name,
a native name or a note carries the name of the bird with its id,
every bird's `Note` and `Native name` in `master.json` are what its row holds,
and it plants faults in copies of the sheet (two rows swapped,
five rows turned by one,
a note moved under names that stay,
a name written with a letter that only looks the same,
a row no bird has) and fails on one that is not found.
`test/aligned-with-english.test.mjs` holds the record of the translated lines whose numbers a script set to the English card's,
`i18n/aligned-with-english.json` (see "Internationalization"):
the record names exactly the lines that are aligned,
which the test lists with what became of each;
each is the line of its language file,
has the numbers and symbols of the English card as the card data has it today,
and has the words of the cards of the same language that the record names;
it tries the check on the record without each of its lines and without all of them,
and on a made-up record with one fault each;
and it runs `scripts/transform/align-with-english.py`,
the script that writes the record's lines into the workbooks,
on the workbooks,
on copies put back to what they were,
and on a made-up record about copies of two workbooks:
lines it has to write,
and workbooks and records it has to stop at.
No test in it names a line of the record but through `LINES`, so a line that leaves the record or joins it changes one line of the test, its line of `LINES`.
`test/ruling-notes.test.mjs` holds three things about the note beside a ruling that are about files beside the app (see "The note beside a ruling"):
every ruling the site shows,
and every row of `rulings.tsv`,
has a source the note can give (an `https` address of one of the four sites the rulings cite, written as a browser writes it, or the name of a document the test knows; no address is opened);
the card data says "drafted with a language model" and "edited with a language model" of exactly the rows of which `scripts/rulings/drafted.py` says so,
"drafted" of no ruling whose id stood in the file before the rulings pipeline,
with the record of that file pinned,
the one ruling of that file that a plan merged into a ruling with a new id is the one the guide names,
and the record of commits fits the rows as they are;
and the note's words are rows of every workbook and every language file,
with no word written in the note's template.
`test/fan-card-corrections.test.mjs` pins nine fields of the fan-designed promo packs that were corrected against the publisher's card files (eight slips of punctuation,
and American Wigeon's beak,
which counts both ways),
each with the text it replaced,
and looks for the same kinds of slip in all 150 cards of the six packs.
`test/count.test.mjs` holds the count without cookies as far as files show it:
the two lines of `src/index.html` that hold the count addresses and that no other file names a host of the counter's,
that no script comes from another host,
what the service's code reads of the page and that it names no cookie and no store,
the sentences about the count,
which are rows of every language file and keep their names in every translation,
that the cookie question's rows are retired and that no file of the app draws a question,
one of its two choices or the footer's way back to it,
that none of the sentences promises a count of every guess,
that the sentence about what is used is the README's alone,
a row of no sheet and drawn by no page,
and promises no count of every button or each click,
the names of the controls,
small letters and hyphens,
each handed over by a template or by the code as it is written and each name of the list by something,
the templates that put one name on several elements,
which are one list with the number of such elements in each and the browser test that presses each of them after a page load of its own,
the guide's table of them,
which has the list's rows in the list's order with the files that hand each over,
the names of the screens and the guide's table of them,
each family's members as the site's data has them,
read here from the data by itself,
with the guide's table of the families,
that a template hands a member over as a value of the component's or written out and never put together,
that every name the site can send for a use stands in exactly one row of the guide's three tables,
that a sentence the site shows no more is in no language file and in no translation memory,
the notes that `i18n/README.md` has for translators about those rows,
that the footer's link leads to the part of the README that has the link's words as its heading,
that this part says the three sentences about the count,
and after them the sentence about what is used,
each once,
that it names Google Analytics in one paragraph,
which says that the site does not use it and that what a browser still holds of it is removed at its next visit,
that what it says is kept on a device is the one list the browser test of the walks is held to (`e2e/kept-on-device.json`),
sentence for sentence,
and that the part gives names the site can send,
one of each kind,
and says of a name nothing that stopped being true when a second name came to say which one it was (see "The count without cookies").
`test/de-asia-bonus-cards.test.mjs` holds the German bonus cards of the Asia expansion (ids 1039 to 1049) to their two fields (see "Internationalization"):
the card's entry in the German appendix is its `Note`,
character for character,
and `VP` is a points line only where one was read on a German card (two cards, each with where) and is empty on the other nine,
which then show the English line;
it tries the check on copies of the file with one fault each,
and runs `scripts/transform/de-asia-bonus-cards.py`,
the script that changed the workbook,
on the workbook,
on a copy put back to what it was and on copies it has to stop at.
`test/fan-art-filter.test.mjs` holds the flag that hides the Fan Art Pack filter to being one line and no setting (see "The Fan Art Pack"):
the file that holds it reads nothing,
only a Karma spec calls `tryFanArtFilter`,
each of the filter's four doors asks the flag,
the switch's template is under the flag's `@if`,
and the card data's three columns,
the strings in every language file,
and the switch's icon are still there.
`test/rules-page.test.mjs` does the same for the flag of the rules question page (see "The rules question page"):
the file that holds it reads nothing,
only a Karma spec calls `tryRulesPage`,
the line stands once (the page tool and the browser tests read it from that file),
each door asks the flag,
the link is in the shell's template under the flag's `@if` and in no other template,
and the page's code,
the route's name,
the link's words in every language file and the count's word for the page are still there.
`test/bird-display.test.mjs` holds what the display a visitor starts with has in files beside the app (see "The display a visitor starts with"):
the footer's line about the painted birds,
said through the lookup and ended by the button to the list of plate credits,
is a row of every workbook and every language file,
and `scripts/bird-display/strings.py` names it;
the title that spoke of a hidden pack is gone from the workbooks,
the language files,
the translation memories and the app;
the pack's note is headed by the chosen pack's name;
the "Bird display" select stands under no condition and the form's template does not name the word `images`,
with the reading tried on a planted condition;
only the list hands its bird and hummingbird cards the wish to wait for their picture until they are near;
and the link previews are drawn for a visitor whose stored choice is the silhouettes,
which the store's first state honours.
`test/card-page.test.mjs` holds three things about a bird's page that are about files beside the app:
every word the page hands to the translation is a row of `other` in every language file,
with the fold's line translated in all eleven and the tiles handing over no word of their own,
no group the worker fetches by itself reaches a plate or the plates' credits,
and the plates' pictures are kept as a data group and not as hashed files (see "A bird's page"),
and every colour and the measure that the stylesheet of a part of the page names as the page's own does has the page's value.
`test/fan-art-section.test.mjs` holds the "Fan art" part of a bird's page to the files beside the app (see "The Fan art part of a bird's page"):
the link to the issue form names the bird and the card and nothing else,
for every card,
and opens the form the repository has,
under the title that form has,
and fills in two of its fields;
every link of the part opens a tab of its own and nothing in the part is handed to Analytics;
the part has words for everything the import of a player's picture can write into a record as its licence,
and for nothing else:
a name and a link for a licence,
and for the artist's permission a sentence that names no licence;
the part's template writes a credit in one place,
under a picture's place,
and the sentence that there is no fan art wherever there is no picture;
every string of the part is a row of every language file;
the pages written at build time have the app's link and say the part in the app's words;
and the line about the beak of the Fan Art Pack's card is said there in the app's words too.
`test/bird-page-forms.test.mjs` holds the two forms a bird's page links to,
and the links,
to the files beside the app (see "A bird's page proposed by players"):
the proposing form to a box for each of the ten parts of a page,
in the format's order,
with the format's ids and under the format's names,
which the test reads from the build of the pages;
the correcting form's list to the same ten and after them the sources,
the map and the picture;
both forms to what GitHub documents of issue forms,
to the label `bird page`,
and every form but the "Bird art" form to not carrying the label `bird art`;
both to saying what can be used,
and of the Cornell Lab's sites in the words of the pages' rules,
what happens next and no more,
to asking for the source of every fact with its kind,
for the licence of a source of another kind and for what the credit of an old plate needs,
and to three statements that each have to be ticked;
each link to naming the bird and the card and nothing else,
for every card,
to opening a form the repository has under the title that form has and to filling in two of its fields;
each link to a tab of its own,
with nothing handed to Analytics;
the page's template to the block's place and to handing the line to the frame of the part;
every string of the two places to being a row of every language file;
the pages written at build time to the app's link and words for every card without the part and to nothing for any other;
CONTRIBUTING.md and the forms to linking each other;
CONTRIBUTING.md to giving no share and no count of the birds that have the part,
and to saying that some birds have it and some have none only while the data says so;
the guides to naming only files the repository has where they speak of the forms;
and this guide to saying which kind of source the forms take that the pages' rules do not know.
`test/plate-boxes.test.mjs` holds the two files a card's page frames its plate with to the pictures (see "The page frames the bird" under "The historical plates"):
it reads every picture of the pack again,
from the file's own bytes,
and fails on a box that is not the box of its picture's drawn pixels,
on a frame's height that is not what the rule gives for its box,
and on a rule that the script and the page no longer share;
and it runs `scripts/plates/plate-boxes.mjs` on a folder of three plates,
on changed files and on files that are no plate.
`test/plates-large.test.mjs` holds the larger pictures a card's page draws on a screen with more device pixels (see "The larger picture" under "The historical plates"):
every larger picture has a record that pins it and every such record its picture,
by its bytes,
its SHA-256 and its size;
one that comes from the scan has no more pixels than the scan has of the bird (a scale of 1 at most),
is the size the rule gives and is worth its file;
one that an upscaler enlarged names the upscaler,
its release and its weight file,
is at most twice its cut and is within the bounds when made small again;
the upscaler's script reads its weights as numbers only and reaches nothing but the cutter and its two files;
nothing but the plate of a card's page names a larger picture;
no preload and no list of the service worker names one;
and the numbers this file and the folder's README give for them are the records'.
It runs the import on changed copies:
a picture without a record,
a record without its picture,
a picture that is not the one pinned,
a scale above 1,
an upscaler that is not named whole or is past its bounds,
a plate that is held back,
an edited plate with the larger picture of its edit,
which passes,
and one whose larger picture names an upscaler.
It also shows what the import cannot hold:
other bytes of the right size under an edited plate's name pass it,
because it reads no scan,
and the edit tool's check is what holds such a picture to its edit.
The larger picture of a plate that was edited after the cut is pinned like any other, comes from the scan alone, and is in the credits.
It names the edited plates whose larger picture a look kept out, fails on a larger picture of one of them, and holds the folder's README to the same plates.
It counts the edited plates that have no larger picture and that no look kept out,
whose scan gives none worth its file,
and holds the folder's README and this file to that number,
the README to their cards,
and both to the number of edited plates that were looked at.
It names the 49 plates of which an enlarged picture was made and kept out by a look, and fails on an enlarged picture of one of them.
With `PLATES_FETCHED=<folder>` it runs the cutter's check on a larger picture that is not the cut of its scan,
on an edited plate's record that pins the cutter's own cut-out,
which is the plate before its edit,
or names an upscaler,
and on a stand-in for an enlarged one that it makes itself (a cut-out enlarged plainly under an upscaler's name):
past its bound,
under numbers that are not its own,
and with an outline that is not the cutter's.
`test/plates.test.mjs` holds the historical plates together (see "The historical plates"):
pictures,
records,
credits and index agree in both directions and by hash,
the credits are what the records give,
every plate is a file of Wikimedia Commons or a leaf of a book at the Internet Archive,
every record names its two rows of the fetch table and the table has no row it cannot account for (a book's record is one row that its plates share,
and only the picture of a leaf may have a query in its address),
what a credit shows is in the words its record quotes,
a credit that the hand review worded is the credit its record shows,
this file names each corrected credit of a file that was found by the bird's name,
and no other,
a credit under a licence names one the site owner allowed,
the address of its text and whom the page says to name,
a person whom a record's own quotes name as the maker of the picture,
with life dates,
has a year of death in that record,
the line about the artist ground names who died last of those the credit says drew the plate,
in the records and in the site's file,
and this file names the one plate whose record has a later year for someone that line does not count,
a plate from a book that prints neither name of its card has a line that says what ties it to the bird,
and quotes the name where the line says so,
a file of Wikimedia Commons that was found later by the bird's name quotes the words of its own page that give the card's scientific name,
and is held back,
or quotes what its page says was changed,
where its file was uploaded again and a newer version is anything but a bot's turn of the file,
a file whose page says that it was changed after the scan was made is held back with the page's words or quotes them in its record,
this file names each plate of the pack whose file a bot turned,
and no other,
the folder's README names every such file that came into the pack later with an edit,
a credit says what the record of a book holds about rights exactly where that record gives no statement of them,
a plate whose book's record says only that no copyright issue is known stands on years that were read,
a name that a plate's book gives its bird and that was first given to another bird is in the credit and is quoted where it is given and where another text says whose it was,
a plate that is held back has a reason and no picture,
a plate whose painted scene was left out says so in its record and in its credit,
and only such a plate does,
no text says more of a plate whose painted scene was left out than was done and measured,
what a rectangle that a cut leaves out holds is said for each plate that has one,
every painted scene of the books has its state under `scenes` in `decisions.json`,
a painted scene whose cut waits is not in the pack and a record of its leaf is held back,
what was kept of the first import is unchanged,
no plate the review dropped is shipped and a bird it dropped has a record only for another scan that the review names,
the cutter asks no server for anything and mirrors nothing,
a script that the folder's README starts by its path has its `#!` line and its executable bit,
the numbers the folder's README and this file give for the pack are the records',
what the two say of the Emu's page is what the held list quotes of it,
no text says that nothing else of the site is under a ShareAlike licence,
which the words of Wikipedia on the birds' pages are,
and the three texts that speak of it say that nothing else changes licence,
and the feature's strings are in every language file.
It also runs `scripts/plates/import-plates.py`,
which is the rule:
on the committed record,
on records changed so that each rule in turn is broken (the message has to name the field),
on the Southern Rough-Winged Swallow's record with the author of its book in the line about the ground,
which is refused,
on a record that says its source names one artist and has the life dates of a second person,
which is refused,
on a record whose credit is changed to "artist not named",
which is refused without the quoted lettering of its plate and beside the ground that rests on the artist and taken otherwise,
on a record of a book whose only ground would be the words "No Known Copyright Issues",
on a name of another bird that is not quoted from the plate's book or from another text with its note,
a licence with NC or ND,
a licence that is not listed,
a ported one,
and a page whose statement of a licence is unclear or names two among them,
on a licensed plate whose page is changed into one that offers several versions of the licence with one tag,
which is taken under 4.0 where that is among them and under the newest of them otherwise,
on a made-up record of every listed licence,
beside a ground and alone,
whose credit has to name the licence its picture is offered under exactly where the licence is a ShareAlike one,
on three plates at once whose files of a ShareAlike licence have to be the rows of the list beside the pictures and no other file,
with `--check` failing on a list that lacks one or has one too many,
on a made-up person's own picture under CC BY-SA 3.0 whose page also offers the GNU Free Documentation License,
with its title and its copyright notice,
refused with another offered licence than the rule gives,
without the line on the freer pictures that were looked at,
with an author that its page's author field does not name and with a public-domain statement or another source beside it,
on a picture and a scan whose page names the holder only as an account,
and on a made-up record of a library's scan written that way with no ground,
which is refused for its public-domain mark and for the library its page names,
on a made-up plate whose page speaks as the holder of the file,
which passes with its ground and its licence together and with the library,
the account and the licence in its credit,
and is refused without the ground,
without the library its page names,
without the account's name and under a version or a port that is not listed,
on a made-up plate whose painter died by 1955 and that was published before 1929,
which passes with both years in its credit and is refused with a year of death that is missing,
that is 1956 or that no quoted words give,
with a second person under `read.died` who died in 1960,
and with a year of publication that is missing,
that is 1929,
"c. 1910" or a span that ends in 1930,
on a made-up plate that prints another name than its card's,
whose credit says which,
on an edited picture under a licence,
which passes with what was done in its credit and is refused with a change of colour or an upscaled larger picture,
on a made-up person's own picture under CC BY 4.0 and on one under CC0,
which passes on its maker's word and is refused beside a licence or without the page's words for CC0,
on four made-up licensed records whose page states CC0 beside the licence,
in each way a page writes CC0,
which are refused,
on a licensed picture whose painted scene was left out,
which passes with the scene in the list of files' words for what was changed,
on a plate that is held back by one line and brought back by taking the line out,
on a plate whose painted scene was left out whose record does not say so and on a record that says so of a plate that is none,
on two made-up plates from a book at the Internet Archive with a picture made by the test,
one of them with two of the facts a ground can have beside it,
on a made-up plate that rests on a ShareAlike licence alone,
on a record that quotes what its page says was changed in its file,
which passes,
and is refused without the words,
without their place,
without the number of versions and beside a bot's turn,
on a record whose file's embedded data names a holder of a copyright,
which passes on each ground that rests on the plate itself and is refused on a licence alone and on its maker's waiver,
on a plate whose painted scene the cut left out and that was edited after the cut,
whose credit has to say both,
and on a plate that shows the female alone,
which passes with the sheet's word for her in its credit,
and with the credit's own sentence where the sheet letters no word for her,
and is refused without quoted words,
with quoted words that say nothing of a female and without the sheet's word where the sheet letters one.
It runs `scripts/plates/check-fetched.py` on a folder it makes,
with the record of a made-up book:
a plate's record that says the source states no rights passes while the fetched record says nothing of rights,
and is refused when a copyright notice stands in the words of any of its fields,
until the plate's record quotes it.
It runs it again with a made-up file page of Wikimedia Commons: a record that says nothing of a second version of its file is refused when the page's file history lists two.
A record that quotes what the page says was changed passes where the words stand in the file history's entry for the current version or in the page's field "Other versions",
and is refused with other words,
with the words of an older version's entry and with words that stand outside that field.
And a page whose table of embedded data has a row that speaks of a copyright is refused until the record quotes the row or the plate is held back.
And with a made-up file page whose artist field names two people,
each in a box of their own:
a record that says the field names one artist is refused,
and one that says every name is linked to life dates is refused with the life dates of one of the two.
And with the made-up page of a picture whose licence stands in the words "I, the copyright holder of this work": a record with a licence that does not quote those words is refused.
With `PLATES_FETCHED=<folder>` it runs `check-fetched.py` on a folder that holds the fetched files and,
where numpy,
pillow and scipy are installed in the versions the cutter pins,
`scripts/plates/cut-plate.py --check`,
which cuts every picture again from its scan and compares the bytes,
and for every plate whose painted scene was left out measures that each pixel it kept whole is the scan's own,
and holds the share of the cards' pixels that this covers to the number the documents give.
Where those three packages are installed it also runs the cutter on a picture it draws:
a painted wash and a named rectangle are left out,
a pale part of the bird that is named is kept,
no kept pixel differs from the drawn one,
and the same settings give the same bytes twice.
`tools/card-pages/share-alike.test.mjs`,
part of `npm run test:pages`,
holds the build to serving the list of the picture files that are offered under a ShareAlike licence as the repository has it,
to every file the list names being a file of the build,
to the list's rows being the pictures of the plates whose credit names an offered licence,
and to a service worker that fetches the list for nobody ahead of time.

`test/plate-style.test.mjs` holds the plates that were edited after the cut (see "A plate can be edited after the cut" under "The historical plates").
Without the scans it holds what can be held from the files of the repository:
a picture of the pack that is not the cutter's has an `edit` in its record that pins it and no other picture has one,
every mask is the 1-bit file its record pins and no mask is left over,
every credit says what the record's operations make and nothing else,
no edit has an operation that changes a colour,
on a licensed plate either,
which may be edited like any other,
the three plates that were looked at and left are the files they were,
a plate that the folder's README lists as looked at and left in a later batch,
or as not mended,
has no edit and is the cutter's own picture,
a fade that is wider than the rules' 28 pixels of the card is named,
with its width,
in its plate's row of the folder's README,
a plate with an edge that fades has the bird's mask,
the tool is plain code that loads the cutter and names no model outside the mask step,
its folder holds no weights,
the tool's tests start their child processes with `-B` and the README's commands set `PYTHONDONTWRITEBYTECODE`,
so that neither leaves a `__pycache__` beside the tool,
every note a file of the tool names is a file of the repository,
the tool,
the import and the site have the same words in the same order,
what the list of credits says about the edited plates is true of them,
and the folder's README names the plates that were edited,
while the front README says that some were and gives no number.
It plants each of those faults in a copy of the pack's state and fails on one that is not found, and runs the import on one edited plate, as it is and broken.
It holds the number that the folder's README and this file give of plates whose painted scene was taken away to the records:
the edited plates from Wikimedia Commons from which a background was taken away.
With `PLATES_FETCHED=<folder>` and the cutter's three packages it runs `scripts/plates/style/plate_style.py check`,
which makes every edited picture again from its scan,
its record and its masks and compares the bytes,
and every larger picture of an edited plate with it,
and then on a copy with a changed operation,
a changed mask and another file in the pack's place,
and on a copy of a few plates with each fault of a larger picture:
other bytes in its file,
no file,
the cutter's own cut-out pinned,
another hash under the right size,
an upscaler's name,
a file that no record pins,
and a larger picture pinned for a plate whose scan gives none worth its file.

`test/bird-side.test.mjs` holds the bird side of a card's page to its record (see "The bird side of a bird's page"):
it runs `scripts/bird-side/check.py` on the repository,
and `scripts/bird-side/test_check.py`,
which plants faults in memory,
one after the other,
and fails on one the check does not name.
The test names the kinds that must go on being planted:
a statement without a line,
a line without a statement,
a changed word,
a text that is neither,
a second reading that is not of the present words,
a fault for each kind of source,
the sentence of a card that prints no nest type,
on a card that prints one and in other words,
a name in the row of names for a part that is not written and a part that stands without its name,
a part that stands and is marked as not written,
a page that draws no map with a list for the map beside it,
one that does not say so,
and a page with its map that says no land was found for one,
the map's mark and a stroke on the map,
a script,
a handler,
a link that runs a script and a rule in a map's style for the page around the part.
Where the build has its module of an open data set (`build/dataset/`) the test also names the faults of a line that rests on a row of one,
and where it has none the script says that it planted none of them.
A part that is not written, a page without a map and a line of an open data set are each made in memory where no page of the repository has one.
A fault that changes one statement,
one text or one file is found only by a finding that names that place,
and the script tries that measure on itself:
a fault at one statement,
asked for at another,
must not count.
It runs `scripts/bird-side/test_take_in.py`,
which makes a hand-over of the repository's own pages in a folder of temporary files and runs `take-in.py --check` on it and on changed copies:
as it was given out nothing changes,
a changed word names its bird and its statement and no other bird,
a bird less is named as taken out,
a page whose Range shows a note in the map's place is taken without a list for the map,
such a page with a list beside it and a page that draws a map without its list are refused,
and a file on neither list,
a new kind of file in a folder of its own,
a pinned source of each kind and a page the record lacks are each refused.
It runs `scripts/bird-side/test_site_maps.py`,
which holds the answer `scripts/bird-side/site-maps.py` gives the build's measure of a map's pixels to its one costly question,
which paths hold a point,
to the build's own answer:
on rings made up for the test,
on the base's own rings,
and on the edges the build's function finds with either.
The four scripts are plain Python with no package to install and make no request; on a machine without `python3` their tests are skipped and say so, and in the workflow they are never skipped.
In the workflow they run in a job of their own, `bird-pages`, and the build job's data step leaves them to it (see "Deployment").
It also holds the folders to holding no pinned source,
the first layout's generator to being gone,
the app's lists of the markup it lets in to the check's,
the part's break points to what the site's sheet takes more than the build's page,
the part's style sheets to setting no `visibility`,
the signs' fonts to the build's files,
the fixed words to being rows of every language file,
the service worker's lists to naming no file of the part,
and the part's browser tests to having no hook for all the tests of their file,
with which the runner would hand them to its workers and the workflow's shards in a few large pieces.
It holds the check to writing the passed pages that are asked for and no others, each the page of its SHA-256, and the browser tests to asking for them bird by bird.
And it holds the room the page keeps for a plate's credit above the part to the room of the plate's narrowest column, to the pixel.
For the part's texts in a language (see "The part's texts in a language") it holds every English text that a bird's file of texts can hold to being a text of that bird's record,
and to standing between quotation marks nowhere on that bird's page,
with planted texts,
the folder of the built texts and the builder's writes to being none of the take-in's,
the service worker's lists to naming no file of the texts,
and the headings' list of faces to naming the site's second face after the part's own space.
Those tests run no script of Python, so they run in the build job too.
`test/bird-side-sources.test.mjs` runs `scripts/bird-side/with-sources.py`,
the checks that need the pinned sources,
and is skipped without `BIRD_SIDE_SOURCES`:
the workflow has no pinned source and never runs it.
`test/bird-side-books.test.mjs` holds the old books the part quotes to the two texts that name them:
every book that a served page names in its Sources is in the front README's list,
with its writer,
its title,
and its own town and years in the bracket that follows its title,
so that in an item of the list that names two books the years of one do not pass for the other's,
a later edition is named after its title by its words and its years,
the list names no book that no page quotes,
every such book has its record in the build,
in `build/tools/works.json` or as a file of `build/tools/in/works/`,
and the guide of `scripts/bird-side` names both places;
it tries its reading on the list without each of its titles,
with a book more,
with the years of two books of one item exchanged,
on a made-up item of two books and on a line of Sources that it cannot read.
`test/part-proposals.test.mjs` holds a part that is not written to the files beside the app:
every section that a served page marks as not written names the form this site has,
which is a file of the repository,
and holds the page's one line,
no other element of a page names a form,
the frame puts its link only into a section that names that form and makes the address as the line after the part does,
a press on the link is told to the count as a press on a way to the correcting form,
by the word the line after the part says of its own link,
and never as a source of the part,
and the link's class and words are the ones the frame's stylesheet and the translation go by;
it tries its reading on a page as the build makes it and on planted faults.
`tools/card-pages/bird-side.test.mjs`,
part of `npm run test:pages`,
holds the build to serving the repository's files of the part byte for byte,
to naming none of them in any page,
and to a service worker that lists none and fetches none by itself.
It also holds the build to a language's texts of the part exactly as the builder makes them of the pages memories,
which today is no file,
to no page that names one,
and to a service worker that lists none and keeps them as a data group.
`test/bird-sightings.test.mjs` holds the maps of recorded sightings (see "The map of recorded sightings"):
it runs the tool's own tests (`scripts/bird-side/sightings/test_sightings.py`),
the tests of the way in and of the check (`test_take_in.py`, which makes its runs in folders of temporary files and plants its faults there),
and `sightings_check.py` on the repository;
it names the tests of the tool that must go on being tried:
a record that names no download by its key and no file by its name,
a file whose keys are codes,
every line of which is joined to its card by the bird's name,
a line whose name is no card's,
which goes by a number of the table of keys,
the table of names (every card's own name, a name for one card and no second, a table that says otherwise, which is refused, and the one changed cell that joins a name that waits for a person's yes),
a card's own name that waits where the repository's review of the species says it is another bird's today or a part of the card's bird,
which gives its card no square until one cell says yes,
a card's own name that waits where the look at its map found another card's bird under it,
a name of an old book,
which names its leaf,
the words read there and every step of its tie,
a name with lines in two files,
the region of a name that is a card's in one region alone (named places inside it and outside, its edges on whole and half degrees and on no border of a state, the squares outside it counted apart),
the request the tool writes and the request that follows it,
and the proposal from GBIF's own list of names,
which joins nothing;
it names the tests of the way in that must go on being tried:
made-up counts,
a record that does not name what its map rests on,
a record that names its download by its key or a file by its name,
a piece that is not what its record makes,
a bird that is no card,
the eight hexagons,
a made-up piece planted in the data,
a text that is neither a fixed word nor a named text of the record,
a line that is not the coast's,
records that do not all name the same download,
a run of two files read as one,
whose records name both,
and a name joined for a region,
which a record has to say as the table of names says it.
It holds the sightings' folders to being none that the way in of the bird pages owns,
no program of the folder to asking a host for anything,
the frame's style sheet to the tool's own rules for its piece and to no rule for a dark page and no `visibility`,
the frame's code to no `innerHTML`,
the frame's words to the first lines of the sightings' approved list,
every line of that list to being a row of every language file,
but for the legend's line of a name that is joined for a region,
which it holds to standing last in the list and to a row of the table of names,
the service worker's lists to naming no file of the sightings,
and what the site serves to saying nothing of made-up counts,
with a record of a download saying in its one field for it that its counts are not made up and speaking of made-up counts nowhere else.
Its last tests read the maps that were taken in,
as plain data and with no Python:
the list,
the records and the served files name the same birds,
each a card of the site;
a record and a served file say what the tool's rules name and nothing else,
with no key of a download,
no name of a file and no path of a machine in any text;
every hexagon of a map lies inside its frame and has a whole count above 0,
and a map has the least the rule asks for;
the credit under a map names each download its lines came from as GBIF asks,
a licence the tool has a name for,
and no commercial purpose;
no map is drawn from the lines of a name that waits for a person's yes,
or of a name the table of names does not join for the card,
and no card that is a race of a species has a map;
the legend's line of a name that is joined for a region stands on that card's map and on no other;
and no element of a map has a stroke but the coast's.
Each of those looks is tried first on copies it makes in memory with one fault each, and fails on a fault it does not name.
The scripts are plain Python with no package and make no request; on a machine without `python3` their tests are skipped and say so, and in the workflow they are never skipped.
`tools/card-pages/bird-sightings.test.mjs`,
part of `npm run test:pages`,
holds the build to serving the repository's files of the sightings byte for byte and no other,
to no file that holds a made-up map or says a word of made-up counts,
to no file outside the sightings' own folder that holds a map of sightings at all,
with those words or without,
to no page that names a file of the sightings or holds a chip,
an arrow or a second map,
and to a service worker that lists none of the files.

The public build holds nothing of the AI-made picture pack, and these tests keep it so (see "The AI-made pack is for a local build only").
The one picture of the public build that a model made is the site's logo, which is no picture of that pack (see "The site's logo").
`test/ai-pack.test.mjs` reads the source:
no copy of one of the pack's pictures elsewhere under `src`,
what `angular.json` copies with and without the `ai-pack` configuration,
that nothing outside `src/ai-pack` reads that folder,
that only the two `*:ai-pack` scripts turn the switch on,
and that no workflow names the switch or the pack and the Pages artifact is `dist/wingsearch`,
uploaded after `test:pages`.
It reads a workflow's steps by their indentation,
in either way such a list is written,
and fails on a file where it cannot find the upload among them;
it does not see a command that changes the build after `test:pages` without naming its folder.
`tools/card-pages/ai-pack.test.mjs` is the proof on the build, by content (part of `npm run test:pages`).
`tools/card-pages/count.test.mjs`,
part of `npm run test:pages` too,
holds every page of the build to the two lines of `src/index.html` that say where visits are counted,
and every other file of the build to holding no such address.
`tools/card-pages/pwa-icons.test.mjs`,
part of `npm run test:pages` as well,
holds the build to the site's logo (see "The site's logo" and "The icons of the installed app"):
the manifest and every icon it names are the source's files,
and so is the tab's icon;
every page of the build names the tab's icon,
the manifest,
the `apple-touch-icon` and the theme colour as `src/index.html` does,
each at an address that is a file of the build under the page's own `<base href>`;
the service worker fetches the manifest and the tab's icon with every version and no icon of the installed app by itself;
and no file of the build,
whatever its name or folder,
is a file of the logo the site had before or the drawing itself.
`tools/card-pages/translations.test.mjs`,
part of `npm run test:pages` as well,
holds the build to the workbooks of the languages' texts (see "The translation memory, and the files built from it"):
the folder `translations` has one for every language of the list but English and nothing else;
each is,
byte for byte,
what the maker makes of the repository's memories;
its rows are the texts of the language file this build serves;
the service worker's list names none,
no group of it reaches one,
and the worker would not answer a request for one with the page;
no page and no stylesheet of the build names one,
and no script holds the address of one.
`tools/card-pages/share-picture.test.mjs`,
part of `npm run test:pages` too,
holds the build to the picture a shared link shows (see "The picture a shared link shows"):
the build has the picture as the source has it,
at the address the home page names,
as a file the service worker fetches for nobody;
the home page and `404.html` say every line of a link's preview once,
as `src/index.html` says it;
every card's page says each line once and of itself,
with nothing of the home page's picture,
and the rules question page and Birdle say the site's picture under their own title and address,
where without the rules question page the file of its address says the home page's own lines (see "The rules question page");
and the build's picture is the picture its script makes,
which the test has the script draw anew in the browser that draws the cards' link previews:
its mark is the script's mark and a new run gives it again,
each within its bound.
It tries that check on the picture with its mark a pixel aside,
with the outline of the tab's icon,
with a word left out,
with a word changed and with a line a pixel lower,
on a card's link preview and on a file that is no JPEG,
and fails on a fault that is not found.
It tries the check's mean on a picture whose ground is 8 of 255 from the drawing's and on one whose words are 24 lighter, each of which puts too few pixels far off for their count to find it.
It pins what neither of the check's bounds sees, a dark square of 12 by 12 pixels in a corner.
It holds the script to stopping at a line of words that is too wide for the picture's margins and at one that reaches past its lower edge.
`e2e/logo.spec.ts` holds each file of the logo in the build to what the tests' browser draws of the drawing:
the browser decodes each icon and each picture of the tab's icon and draws the drawing itself,
and no channel of any pixel may be more than 24 of 255 away;
a picture of the tab's icon,
which has no ground,
is compared as it is seen on a light ground and on a dark one,
with its outline drawn by the browser as a line made wider,
and has to be clear in its four corners;
it tries that look on the drawing with its eye a quarter of a pixel off,
without its beak and with its wing in the body's colour,
and on each of the three pictures of the tab's icon without its outline and with an outline a quarter wider.
`src/app/store/local-packs.spec.ts` covers the select's list,
the dialog and the visitor whose stored choice is a pack the build does not have;
`src/ai-pack/ai-pack.spec.ts` what the local build's pack says about itself.
`e2e/ai-pack.spec.ts` checks the same in a browser, and has one test for a local build that only runs with `E2E_AI_PACK` set.

Angular schematics are configured with `skipTests: true`, so generated components come without specs.

The Karma specs do not render the app shell.
A green suite plus a green AOT build **does not** mean the page works — the upgrade below produced exactly that state while serving a blank page.
The browser smoke tests in [e2e/](e2e/README.md) close that gap:
Playwright loads the `build-pages` output under `/wingsearch/`,
served the way GitHub Pages serves it (`e2e/pages-server.mjs`:
a path without an extension from its `.html` file with status 200,
which is how `/card/<id>`,
`/rulings` and `/birdle` are served,
and `404.html` with status 404 for any other path without a file),
at 1280×800 and 390×844,
and checks cards render,
search,
a filter,
the card dialog,
a `/card/<id>` deep link,
a language switch,
the closest-name note for a misspelt search,
the chips of a search read as a sentence (each a named button,
44px tall on the phone,
removable by tap and by keyboard,
never over the cards) and that sentence beside the rest of the form (in the address and in a link,
with Enter,
with a misspelt name,
with the panel's filters and with the word `images`,
which is a word like any other),
the species links in a bird's dialog (the addresses, a new tab, and no request to those sites),
Back/Forward between cards (the dialog shows the card the address names, the list keeps its scroll position and focus returns to the tile),
the keyboard and screen-reader names (Enter and Space open each kind of card from its tile, the dialog takes the focus and is named after the card, and the icon-only controls have names),
the rules question page while the site has it (a question shows its ruling with the card link and the source link,
a shared link,
the two ways of saying nothing fits,
the page of a card the question names,
the line above the results waiting for the typing to rest and moving nothing under it when it speaks,
a result pressed straight after the last letter,
Back and close from a result's card with the question and the reader's place kept,
the keyboard,
and the card search before,
during and after),
that on a first visit every control of the open filter panel takes its own taps,
and so does every chip of a sentence,
at its middle and at its cross,
that the chips and the links under the search panel never lie over one another and the list starts below them all (`e2e/chips-and-links.spec.ts`, at twelve widths),
the rows of filter buttons (`e2e/filter-buttons.spec.ts`: a newcomer's clicks against the card data, every row, the way back, the keyboard, what a screen reader is told, old addresses),
the search bar and the filter panel with the keyboard alone (`e2e/filters-keyboard.spec.ts`:
Tab to every control in the order of the screen,
the six counts in the search row or inside the open filters as the window's width says,
each whole in the window and taking a press at its middle at six widths on either side of that width,
Space and Enter on it and the list's counts before and after,
the three states of a food and of a habitat's count,
said and told,
the ring read from the pixels,
the ring on the option the keyboard is on in an open list and none after a press with a pointer,
the keyboard in the field after the cross that cleared it,
an Enter held on that cross,
which chooses no bonus card and adds nothing to the address or the history,
on a first visit),
and the view in the address (a reload, a copied address in a second browser, Back and Forward through filters, and a card over a filtered list),
and the historical plates (with nothing chosen,
in two languages:
the plate on a bird that has one,
with the printed beak direction,
and the silhouette on every other card of the list,
nothing opened and nothing stored,
the "Bird display" field saying "Historical plates",
and on the bird's page the plate whole with its credit under it,
with the library the scan comes from named before the source where the scan's page names one,
and a page without a plate for a bird that has no plate or whose plate is held back;
with the silhouettes or Robbie's birds chosen:
no plate on a card of the list and nothing of the pack requested by the list,
and on the page of a bird that has a plate the plate with its credit,
beside a card that is painted as chosen;
no note for the plates or the silhouettes picked in the list and the note of Robbie's birds under the pack's name;
the footer's line about the painted birds and its way to the credits list,
which names where each scan comes from in the same words;
a choice of the silhouettes stored and the plates stored as nothing,
and a stored choice of the plates or of Robbie's birds kept;
the select's names and the credit's words following the language when it is changed in the panel or its file arrives after they are drawn;
the select's closed field showing each pack's name whole at 1280,
390 and 320px;
nothing in the page moving when the credit arrives after the page is drawn,
at six widths,
and the room held for it being enough for the longest credits in every language;
on a phone the page's plate put in only when its place comes into view,
with one request for its file,
the card's,
and the longest credits inside the page at 390 and 320px;
a library named with the citation it asks for;
on a first visit,
at 1280,
900 and 390px,
every part the pack adds or moves taking a press at its middle,
and nothing lying over its middle or over a point just inside one of its four edges,
as it stands and at the lower edge of the window,
with no cookie written at the end;
a made-up plate from a book at the Internet Archive,
whose credit names the library that scanned it and that source,
and a second one whose credit says when its painter died and that the source states no rights;
six plates from books as the build ships them,
one for each way such a credit says why its plate is in the public domain,
one whose source states no rights,
one whose plate names no artist and one whose book gives the bird a name that was first given to another bird,
on the page and in the bird's row of the list,
in two languages;
a plate whose painted scene was left out,
whose credit says "Edited for Wingsearch: painted scene removed." on the page and in the bird's row of the list,
and no other plate's;
and on a first visit,
every line of such a credit and of its row taking a tap at its middle at 1280,
1000 and 390px,
on a plate that was edited after the cut,
on one whose painted scene was left out,
on one whose book gives the bird a name that was first given to another bird and on one whose source states no rights),
and the daily puzzle (see "The daily puzzle").
`e2e/plates-licence.spec.ts` holds a plate whose scan is under a licence that asks for credit:
the line that names whom the licence asks to be named and the licence,
under the page's plate and in the plate's row of the credits list,
with the licence's name a link to the licence's own address;
that link followed,
in a browser profile of the test's own where the address is answered by the test,
with nothing leaving the site before the press;
a made-up plate that rests on a licence alone,
whose credit names no ground and names the licence its picture is offered under,
with a link to that licence's text;
a made-up person's own picture under CC BY-SA 3.0,
as it is cut and edited after the cut,
whose credit names its maker,
its title,
its licence,
its page's copyright notice,
what this site changed and CC BY-SA 4.0 as the licence its picture is offered under,
under the plate and in the bird's row,
with each address read from its link,
nothing cut off,
each licence's name on one line and never the words "the same licence";
a made-up picture under CC BY 4.0,
which names no offered licence,
and one under CC0,
whose credit says that its maker waived all rights in it;
a made-up plate that rests on two years,
whose credit says who painted it,
when the painter died and when the plate was published,
with the link to its source,
under the plate and in the bird's row,
with nothing cut off;
a made-up old plate whose page speaks as the holder of the file,
whose credit names the library,
the account and the licence,
with the licence's address read from its link,
under the plate and in the bird's row;
on a first visit at 1280,
1000 and 390px,
a press at the middle of each line of both licence links of such a credit,
under the plate and in the list;
nothing in the page moving when such a credit,
the longest there is,
arrives after the page is drawn;
a press at the middle of the link on a first visit;
and such a bird's page with the silhouettes chosen,
which shows the plate with the licence's line under it beside a card that stays the silhouette.
`e2e/plates-edited.spec.ts` holds the plates that were edited after the cut,
on the six that were edited first and on the first that was only cut again:
the line that says so and what was done,
under the page's plate after the line where the scan is from and in the bird's row of the credits list,
with the edited picture drawn on the card and in the plate's place,
which on a screen with more device pixels is the larger picture of the same edit where the build has one;
no such line for the three plates that were looked at and left;
as many rows of the list with the line as the build's file of credits has edited plates that are under no licence,
and what was done in the licence's line of an edited plate that is under one;
the list's first paragraph;
the line following the language file under the plate and in the list;
and for a visitor who chose the silhouettes the edited plate on the bird's page,
which on a screen with more device pixels is the larger picture of the same edit where the build has one,
asked for as that page's one file of the pack,
with the line that says what was done,
beside a card that stays the silhouette.
`e2e/display-and-plate.spec.ts` holds the plate of a bird's page by who the visitor is (see "The historical plates"):
the plate with its credit beside a card that is painted with the visitor's display,
for one who comes for the first time,
one who chose nothing and one whose stored choice is a pack the site no longer has,
whose cards are painted with the plates,
and for one who chose the silhouettes and one who chose Robbie's birds,
with the pack asked for the credits,
the boxes and that bird's picture and the list painting no plate;
a card without a plate,
whose page asks the pack for nothing;
the place given up when the credits cannot be fetched,
and the next page asking again;
the place given up in sight when the credits fail once the page is shown,
on a page that ends with its plate (a card with a plate and with neither the part about the bird nor a map of its sightings),
which from 1200px takes the sheet from three columns to two,
each of the three for a visitor who chose nothing and for one who chose the silhouettes;
nothing in the page moving when the credit and the boxes arrive after the page is drawn,
at six widths,
for a visitor who chose the silhouettes and on a first visit,
and for a visitor who chose the silhouettes on every sixth bird whose page goes on with the part about the bird;
on a first visit,
at 1280,
1000 and 390px,
the plate,
every line of its credit,
the link to its scan and "Plate credits" taking a press at the middle,
the link and the button then pressed,
and no cookie written;
a bird that faces neither way,
whose card has no beak icon for a visitor who chose the silhouettes while its credit speaks of one,
and has both icons struck through for a visitor who chose nothing;
and in every other language of the site,
for a visitor who chose the silhouettes,
the longest credit of a plate that was edited after the cut and of one whose painted scene was left out,
in the language's words,
with nothing wider than the plate's column,
nothing cut and nothing over another thing.
`e2e/ruling-note.spec.ts` holds the note beside a ruling in the four places that show one (see "The note beside a ruling"),
each on a first visit:
the mark,
its name and what its box says,
with "edited" and not "drafted" on a ruling that is older than the rulings pipeline;
on a bird's page and on the rules question page the mouse,
a finger and the keyboard,
with Escape closing the box and then the page,
also while the focus is not in the note (under the mouse, and after a press that leaves the focus where it was);
that Back to another card opens no note;
and at the two usual sizes and at 900px wide that a mark is a finger's size where a finger presses,
does not lie on its own source's control,
takes a press at its middle and leaves every other control of its ruling its middle,
takes no press from a control of another ruling that its area reaches into (a bonus card whose rulings begin with a card's link is opened for that with a finger,
and the press in the shared corner has to be the link's),
makes no line taller (a ruling is taller only by a whole line, where the source's icon and the mark go to a line of their own),
and that every box is inside the window with its link taking a press;
and at 1000×600 that Tab down a bird's page and Shift+Tab back up never leave the keyboard on a mark that the page's bar hides.
`e2e/daily-card.spec.ts` holds a bird's card opened over the puzzle,
from a row's button and from the reveal's card:
the ways in,
the ways out and the history entry each of them ends on,
a page loaded again with the card open,
that nothing the card adds tells one day from another or the day's bird from any other bird before the game is over,
and that the button moves nothing in a row.
`e2e/daily-wingspan.spec.ts` holds the number in the wingspan's tile to the line of the points' and the eggs'.
`e2e/daily-reveal.spec.ts` holds the card in the reveal to the list's card of the same bird, its size at four widths, the text a game shares, and the page standing still while the reveal arrives.
`e2e/bonus-points.spec.ts` holds the scoring lines of two bonus cards as their dialogs draw them,
Photographer's 3 and 6 points,
in German and in Lithuanian too,
and Anatomist's 3 and 7,
and the sentence in Anatomist's note about the Asia expansion's printing:
once,
at the note's end,
and on a first visit at 1280,
1000 and 390px on screen,
with a press at the middle of each of its lines landing on the note.
`e2e/room-on-a-bonus-card.spec.ts` holds every bonus card to holding its texts,
in every language of `i18n/languages.json` and in the four places the site draws a bonus card (its tile in the list, its own page, the row beside that card and a bird's page):
no text of a card on another text of it and none outside the card,
by the boxes of the letters as a browser laid them (`e2e/card-texts.ts` is the measure and says what it cannot see);
each English condition as it was drawn before the condition was fitted (no size of the fit's, the stylesheet's part of its card's height, its lines);
a named list,
which is empty,
of the cards that do not fit at their least sizes;
and made-up words,
a condition longer than any language has and a table taller than any card's,
each with its ground first,
and the first of them at one size on a first visit,
after a reload and from the list.
`e2e/card-page.spec.ts` holds the page of a bird's or a hummingbird's card (see "A bird's page"):
a visitor's first request for a card's address,
what the first screen holds at 1280×800 and 1920×1080,
the fold over what the card says at both sizes (closed when the page opens, the power in words as its last row and nowhere else beside the drawn card),
that on a first visit the fold's line takes a press at its middle and just inside each end at 1280,
1000 and 390px,
that the line under it about the beak of the bird's Fan Art Pack card has nothing lying over it there,
with the fold closed and open,
and every link,
button and fold line of the page a press at its middle,
the two folds and the row of bonus cards on a phone,
that nothing moves while the page loads (also at the widths where the card is narrowest and widest, with the symbols, the fonts and the species links held back),
that a page that is shown stays shown when the visitor's language arrives after it,
that the species links are one line at every width,
when the bar names the card,
the bar's one cross at four widths (its size, its place, the device's font),
the keyboard (the first Tab is the cross; Enter, Space and Escape leave the card for its tile),
that on a first visit the cross takes a press at its middle and just inside each end at 1280,
1000 and 390px,
and that the first screen of a bird that has a historical plate holds the plate in a column of its own beside what the card says,
where the page of a bird without one has two columns.
`e2e/way-back.spec.ts` holds where a card leads when it is left (see "Leaving a card"):
it opens a card from the list,
from a rules question,
over the daily puzzle (from a guess's row and from the reveal's card),
from a ruling's link in a card over the puzzle,
from another card's page,
from a bonus card's dialog,
by its own address and in a new tab,
leaves it by the cross,
by Escape and by Back,
and requires the place the visitor came from as it was,
no entry added to the history and no way back onto the card that was left;
the same after the card was loaded again;
the same with what a page holds besides its card opened on it and closed again (a name of the row of the part about the bird,
a box behind a small "i",
the note beside a ruling,
the list of plate credits),
none of which is a step and each of which takes Escape for itself while it is open,
and with a box or a note still open;
the note beside a ruling also in a bonus card's dialog and beside the result of a rules question a card is opened from;
a place of the part about the bird,
opened by its address or in a tab of its own,
left for the list;
every link of a page that leaves the site opening a tab of its own;
with a views address,
one view of a card counted for a step back to the card before,
by each way out,
and none for the list or for a card over the puzzle;
and one step for the second press of a double press of the cross and for Escape,
Enter or Space that is held,
for Enter held with Shift,
from the second of two cards and over the puzzle,
and for Enter held on the cross of a bonus card's dialog.
`e2e/card-page-sign.spec.ts` holds a page whose files are late:
the cross in the bar in every frame,
the card's name and "Loading…" on the empty sheet once the page has been seen for half a second and not before,
told to a screen reader once,
nothing of it on a page that is shown sooner,
and that such a page can be left while it waits.
`e2e/fan-art-section.spec.ts` holds the "Fan art" part of that page (see "The Fan art part of a bird's page"):
a bird with Robbie's drawing,
one with a card in the Fan Art Pack and no picture,
whose part says that there is no fan art yet and nothing of the pack,
one with a made-up picture from a player and one with nothing,
each with the silhouettes and with two other choices of "Bird display",
where the part has to be the same;
several pictures;
a picture that is shown by its artist's permission,
whose credit names no licence;
the link's address for a name with an apostrophe and for one with a letter outside the plain Latin ones,
the same in another language and from a filtered list;
a first visit at three sizes of the window,
with every link taking a press at the middle of each of its lines;
nothing of the part over anything else at five widths and the page's parts in their order,
with the part about the bird itself after it on a bird that has one,
or the map of the bird's recorded sightings alone;
that nothing moves when the pictures arrive,
with the card's place measured;
the page waiting for the players' file,
a file that comes after the page is shown,
with nothing of the bird and with a picture of it,
a file that never answers,
which holds the first page of a visit and none after it,
an open page that goes on to another card after a file that could not be fetched,
and a picture that does not arrive;
and the part on the page a card's address is served with,
in a browser that runs no script:
each credit under its picture,
or the sentence,
and the beak of the pack's card with the card's facts;
and that page in a browser that runs the app,
with the app's scripts held back:
the drawing with its credit,
no wider than it is drawn with the stylesheet held back too,
and asked for once by the served page and the app's part together.
`e2e/bird-page-forms.spec.ts` holds the two places of a bird's page that lead to an issue form (see "A bird's page proposed by players"),
on birds it finds by the files of the build:
a bird without the part "The bird" whose name has an apostrophe,
one whose name has a letter outside the plain Latin ones and whose page has a plate,
and a hummingbird,
each with the block before the fan art,
the address read letter for letter,
the link's name for a screen reader,
nothing reaching sideways and the link a finger's height,
and after the fan art and the plate nothing but the map of the bird's recorded sightings,
alone,
where the bird has one;
a bird with the part,
with a plate and without,
with the one line after the part's sources as the last thing in the part's element;
the block in every frame of the shown page at one place,
with no request for a bird's file of the part,
and none for the part's style sheet or the lands but where the bird has a map,
which is drawn with them;
the line in the same frame as the part;
a German that has some of the rows,
and every other language of the site as the build has it,
with the same addresses;
the keyboard;
a first visit at 1280,
1000 and 390px,
where each link takes a press at its middle and just inside each end and no cookie is written;
the page a card's address is served with,
in a browser that runs no script;
and a bonus card's dialog,
which has neither.
`e2e/card-page-scrollbar.spec.ts` runs in a browser with its scrollbars drawn, and holds a page to one scrollbar and the list behind it to its width.
`e2e/every-card.spec.ts` opens the page of every bird and every hummingbird card in English,
of the cards with the longest strings in each other language and of the cards with the widest values at more widths between 320px and 1920px,
and fails on anything that reaches sideways past its box,
a broken picture,
an empty heading or a heading with nothing under it,
on a "Fan art" part that has a heading,
a credit or a note under no picture,
or that has no picture and does not say "No fan art for this bird yet." with the link after it (the part's rule, `part-rule.ts`, read in the page),
and on a page that tells the beak of a Fan Art Pack card where the bird has none that faces another way,
or does not tell it where the bird has one;
on the page of a card that has a historical plate it also holds the frame of the plate to its bird (in the middle,
up to the margin,
and no taller than the bird takes) and the credit to the room the page keeps for it,
and it fails on a plate on the page of a card that has none and on a card of such a page that is not painted with its plate,
which a visitor who has chosen nothing is shown there as well;
then,
with the silhouettes chosen,
the page of every card that has a plate once more,
whose card is then the silhouette beside the plate;
and the plates with the longest credits at more widths.
On a bird whose page ends with the part about the bird itself it waits for that part and for the part's pictures, which are asked for when their places come near, so the part is held to the same.
On a card that has a map of recorded sightings it waits for the map too, and holds a shape in a map to the map, which cuts what reaches out of its box, and the map to the sheet.
`e2e/de-bonus-cards.spec.ts` opens three German bonus cards of the Asia expansion in German,
from the list and at their own address (see "Internationalization"):
the two whose points line was read on a German card and one of the nine that show the English line in its place,
each with those scoring lines and no other,
the German appendix entry under "Appendix entry" and nothing of the card outside the card.
`e2e/plate-frame.spec.ts` holds the frame of the page's plate on the build:
that the boxes a build ships are the boxes of what a browser draws of each picture;
that the bird fills its frame up to the margin at 1280x800,
1000x800 and 390x844,
for the three widest and the three narrowest birds of the pack and three between,
by where the picture lies and by the pixels of a screenshot,
with nothing scrolling sideways;
that nothing in the page moves when the boxes and the credit arrive after the page is drawn,
in either order;
who asks for the file of boxes;
a page whose boxes cannot be had;
and on a first visit,
that everything under the frame of a plate in the lowest frame takes a tap at its middle at those three sizes.
`e2e/plate-large.spec.ts` holds the larger picture of the page's plate on the build:
which file a screen draws at 1,
1.25,
1.5,
2 and 3 device pixels to a CSS pixel,
with one request for it and none before the plate is in view;
that the frame,
the bird,
the credit and everything around them stand where they stand with the card's picture,
at four sizes of the window;
that nothing moves when the larger picture arrives;
that a plate whose larger picture does not arrive is drawn from the card's picture,
with the bird in the same place;
that on paper the plate is the picture the screen has,
where that picture lies,
printed from one device pixel and from two,
the first time and again,
and is whole on one sheet with its credit under it,
on fourteen of the pages that go to paper whole and have a plate,
spread evenly over their list;
that the plate follows a screen whose device pixels change under an open page,
with each file in its own place;
that the list,
the card on its page,
the list of credits and the daily puzzle ask for the card's pictures only,
at three device pixels;
that the line "Upscaled for Wingsearch" and everything else of such a credit take a tap at their middle on a first visit;
that the room held for a credit is enough with that line;
that the page of a plate that was edited after the cut draws the larger picture of its edit on a phone with three device pixels,
asked for once and not before the plate is in view,
and the card's picture alone with one device pixel,
on a plate of each thing an edit does that the pack has with a larger picture,
with nothing moving when it arrives,
the bird where the card's picture has it and the credit the same to the word,
and that an edited plate without one is drawn from the card's picture on both;
and that the service worker's lists and the first page name no larger picture.
The pack has no plate that an upscaler enlarged, so for that line the spec serves the build's credits with the plates of small scans marked as upscaled, and never an edited plate.
`e2e/bird-side.spec.ts` holds "The bird" as a browser draws it (see "The bird side of a bird's page"):
on every bird that has the part,
in a test a bird,
every statement and every other marked text against the record,
the parts in their order,
every small "i" and its box named after its statement,
every "i" opening its own box,
whole inside the window,
and "Close" closing it,
every picture arrived,
nothing reaching sideways,
no text left to a font of the device,
and the page left as any card's page is,
by Escape,
the bar's cross or a click beside the sheet;
that the looks at the pictures,
the boxes and the way out each name a planted fault;
for three birds that differ,
the part on the site against the page that was passed,
element for element,
at the widths where the layout changes from 320 to 1920px,
with the historical plates chosen and with the reader's text at 20px;
the boxes from the keyboard and by presses on a first visit;
the row of the parts' names;
the part in a guessed bird's card over the daily puzzle,
where the row's names carry the card's address and not the puzzle's;
when a picture and the lands of the map are asked for,
and a map whose lands come late;
that every bird's map draws no stroke but the coast's and passes the build's own measure of its pixels,
in a test for every five birds,
and for every four at the phone's size;
that the picture of a map which that measure is handed begins on the map's first row as the browser paints it,
read from the rows of the box's border above the picture;
that the measure of a map's pixels sees a land a shade off its colour,
and the look at a map's lines an area that is given a stroke;
a language of the site that has no texts of the part,
answered as such whatever the build has;
a device that asks for a dark page;
a file with a script,
a handler or a link that runs one,
which is refused whole;
which fonts the part alone asks for;
that a bird without the part and without a map of sightings asks for nothing of it;
that with the historical plates chosen nothing under a page's plate moves when the plate's credit arrives,
on every bird that has the part and a plate,
read from the two files the build ships;
that nothing of the part is drawn while its page is held back;
that nothing drawn is at another place when the part arrives after its page is shown;
that every text of the part and of its boxes stands out from its ground as the page's own text has to;
and the page on paper.
It needs `python3`, for the passed pages and for the map's measure.
On a bird that also has a map of recorded sightings its tests go to the range map first, by the frame's own chip (`rangeFirst()`), whichever bird it is.
Nearly every bird of the part has such a map,
so what its tests compare there is said in `e2e/README.md`:
the range map's own words against the record,
an arrow of the frame held to the sheet itself,
and the passed page against the page of a visitor to a site whose list of sightings names no bird,
because a passed page has no frame.
`e2e/map-two-views.spec.ts` holds the frame that a bird's two maps share (see "The map of recorded sightings"),
with made-up maps that the tests make when they run and answer the page with themselves (`e2e/made-up-sightings.ts`),
each under the words "Made-up counts, not data":
a bird of eight hexagons with both views and the sightings first,
and one of seven with the range map alone;
a bird with the range map alone,
whose part is the part of a page without sightings,
to the letter;
one frame where the range map stood,
the chips saying which view is on,
the map of either view at one place,
and nothing but what stands under the Range section moving at a switch;
the range view being the markup of the bird's own file;
the arrows in the sheet's margin at four widths,
on a bird whose page has a plate and on one whose page has none;
an arrow at the middle of the lower of the bird's two maps,
whichever view is on,
for birds whose maps are square,
twice as wide as high and of two shapes;
that the arrows' signs and the chips' words are drawn by a face the site serves;
a finger that goes sideways and one that scrolls the page;
the keyboard and what a screen reader is told;
a box of the range view that is open when the keyboard turns the frame,
which is closed with its view;
the page being the one box that scrolls,
with no box of the dialog around it holding more than it shows,
and the look naming the dialog when the frame is made a box like any other;
a bird without the part,
whose page ends with the map alone under its heading;
a first visit at 1280,
1000 and 390px,
with every control of the frame taking its own press and no cookie written;
that a switch is kept nowhere and told to nobody;
the lands in the page once,
and a filled land keeping its colour there and back;
no line on a map of sightings but the coast's,
and that the look finds a planted one;
nothing moving when the lands or a plate's credit arrive late;
the part waiting for the map,
and not past the page's three seconds,
on the first page of a visit and on a later one;
a list or a file that cannot be had,
and the next page asking again;
a piece with a script,
a handler,
a link,
the tool's band or an id of the part,
which is refused whole;
nothing reaching sideways at 390 and 320px;
both chips whole in every language;
a dark device;
a visitor who asked for less motion;
paper;
and the build as it is,
where a bird the list of sightings does not name has no frame and the list page asks for nothing of the sightings.
A page it compares with "the page without sightings" is opened for that with the list of sightings answered as an empty one: the build's own page of most birds has a map.
It needs `python3`, for the made-up maps.
`e2e/sightings-maps.spec.ts` holds the maps of recorded sightings on the build as it is,
with nothing answered in the build's place,
on birds it chooses by rule from the build's own lists,
so that another download changes the birds and no line of it:
the first and the last bird with both maps and with the sightings alone,
the first with the range map alone and the first with neither,
every card whose name is joined for a region,
and every card whose own name waits while its map is drawn from another name of its bird.
A bird with both maps opens with its sightings in one frame in the Range section;
the view of sightings is the markup of the file the build serves and the range view the markup of the bird's own file;
the part around the frame is the part of a page without sightings,
with every element as wide and as far from the left as there,
and the range view as large as the range map was alone;
the chips turn the frame there and back,
with the lands of the world in the map that is shown;
the credit is text and no link,
names each download as GBIF asks and says that the site uses the counts for no commercial purpose;
the page is the one box that scrolls;
and the page asks for the list and the bird's file and nothing of another host.
A bird without the part ends with its map alone under the heading "Sightings",
with no chip and no arrow;
a bird whose sightings give no map has its part to the letter and asks for the list alone;
a card with neither has the page it had,
read to its end,
and asks for the same files;
the legend's line of a name that is joined for a region stands on that card's map,
whole inside the window,
and on no other bird's;
and the last test says which kinds of page the build's lists give.
`e2e/bird-texts.spec.ts` holds the part about the bird in a language that has its texts (see "The part's texts in a language"),
with a language that is made up,
built by the repository's builders when a test first asks and answered in the place of German's files (`e2e/made-up-bird-texts.ts`),
on three birds:
every text the bird's file has shown in its place and saying its language,
and every other text as the part was passed;
one request for a bird's texts,
and none for a bird the language has no texts of or on the English site,
whose part is then the part to the letter;
the mark at the part's head,
its box,
the keyboard,
the button to the form and the way out by Escape and by a press beside the sheet;
the English texts in place and back,
with nothing asked for;
texts that come after the part is drawn,
a language file that comes after it,
and texts that cannot be had,
which the next page asks for again;
nothing past its box at the widths where the part's layout changes;
a first visit at 1280,
1000 and 390px,
with the mark and each control of its box taking a press at the middle and no cookie written;
which face draws the letters of each alphabet in a statement and in a heading,
with the alphabets that are ready in one list;
that no bird's English part sets a character in the headings' faces that the first of them lacks,
so that none asks for the site's second face;
and,
on every bird that has the part,
some birds a test,
that the site finds on the bird's page the texts the builder's reader finds there,
each written the same way:
with a line for every text that can have one,
each such text is shown in the language and every other marked text as the part has it.
`e2e/part-proposals.spec.ts` holds the link of a part that is not written on the build,
on the pages it finds by the build's files:
the link after the page's line on a page with one such part and on the page with the most,
on every such page,
some pages a test,
no link on a page whose parts all stand,
the keyboard,
a first visit at 1280,
1000 and 390px,
where each link takes its own presses and no cookie is written,
that a press tells the count without cookies the forms' name and which form,
once,
and never a source,
the link's words in a German that has their row and in one that has not,
the page on paper,
which keeps its line and has no link,
and a made-up part.
While no page of the build shows a part as not written, the tests of such pages are skipped and say so, and the made-up part is tried.
`e2e/part-layout.ts` is the look for things that reach past their box, which that spec shares with `e2e/bird-side.spec.ts`.
`e2e/open-page.ts` is the road some tests of `e2e/plates.spec.ts`,
`e2e/plate-large.spec.ts`,
`e2e/bird-side.spec.ts` and `e2e/bird-texts.spec.ts` take from one look to the next without a load:
the next card inside the open page,
the way Back and Forward go on to it,
and the same page in a window made another size.
Its head says what was measured to be the same on that road as on a page loaded for every look, and a test takes it for nothing else.
`e2e/readable-text.spec.ts` holds the page's own text to 4.5 to 1 against its ground (see "Grey text, and what switched off looks like").
`e2e/bonus-card-cross.spec.ts` holds the cross that closes a bonus card,
from the pixels a browser paints (the same section):
the cross to 3 to 1 on its disc,
and the disc,
by its face or by its rim,
to 3 to 1 on every pixel round it,
with the list behind it at its top,
at a card's coloured band and at the background between two rows of cards;
what the keyboard shows on it;
the cross and the disc held to the same 3 to 1 under the pointer and under a press;
its size and its name;
a press at its middle on a first visit at 1280,
1000 and 390px;
the disc whole above the card on a phone 320,
360 and 390px wide,
as the card opens and with the card scrolled under the disc,
by its pixels and by what every point of it takes of a press;
and the two other crosses that close a dialog,
each on a ground of its own.
`e2e/fan-art-filter.spec.ts` reads the flag of the Fan Art Pack filter and holds the build to the state it says (see "The Fan Art Pack").
Hidden:
the open panel has no switch,
no room for one,
no Tab stop and no word of it,
at five widths;
the "Bird display" field follows the promo packs and Reset follows the field,
which is the one Tab stop between the packs and Reset;
Reset ends its line at every width up to 460px;
a link,
a card's link,
Back and Forward and the typed words `fan art` each narrow nothing,
and the address is put right where it stands;
and on a first visit the foot of the panel takes its own presses.
Shown: the switch with its count, the address and the typed phrase.
`e2e/rules-page.spec.ts` reads the flag of the rules question page and holds the build to the state it says (see "The rules question page").
Without the page:
the puzzle's link has the row above the cards alone,
with its words,
its symbol,
its size and its target;
nothing on the list,
a search,
the list's rulings,
a bird's page,
a bonus card's dialog or the puzzle leads to the page;
its address from before,
alone,
with a question,
with a question and a search and with a question and a campaign tag,
is answered with status 200 and shows the list at the list's own address,
with no dialog,
the list's title and no entry added,
and Back leads to where the visitor came from;
Back onto an entry of the open page that holds the address shows the list too;
and on a first visit at 1280x800,
900x800 and 390x844 the puzzle's link takes its own presses.
With the page: the link before the puzzle's, and the address showing the page with its question.
The page's own tests (`e2e/rules-question.spec.ts`) and the tests of other files that open the page run only with the page:
the rules question page as a place of `e2e/ruling-note.spec.ts`,
`e2e/translated-rulings.spec.ts` and `e2e/english-in-parts.spec.ts`,
the cards opened from a question in `e2e/way-back.spec.ts`,
the question in the address in `e2e/view-address.spec.ts`,
the page's cross in `e2e/bonus-card-cross.spec.ts`,
the row of links made two lines in `e2e/chips-and-links.spec.ts`,
and the page in the walks of `e2e/count.spec.ts`.
The tests of the row of links under the search panel hold the links the site has:
`e2e/chips-and-links.spec.ts`,
`e2e/chips-first-visit.spec.ts`,
`e2e/sentence-search.spec.ts`,
`e2e/first-visit.spec.ts`,
`e2e/daily.spec.ts` and `e2e/count.spec.ts`.
`e2e/default-display.spec.ts` holds a first visit to the display a visitor starts with (see "The display a visitor starts with"),
at 1280x800,
1000x800 and 390x844:
the first card on the first screen,
cards painted with plates,
no dialog put into the page since its first script and nothing stored,
and under a list of one card the footer's line about the painted birds inside the footer,
with a press at the middle of each of its lines landing on it,
its button taking a press at its middle and just inside either end,
and the button then pressed,
which opens the list of plate credits,
the one dialog of the visit.
`e2e/near-screen.spec.ts` holds on the build that a card of the list asks for its bird's picture when it comes near the screen (see "A card of the list asks for its picture when it is near"):
a first visit asking for the pictures of the cards within a window's height of the window and for no other,
at four sizes of the window,
with a card that waits whole but for its bird;
a scroll bringing the pictures of the cards that come near,
each asked for once,
and moving no card;
a visitor who chose the silhouettes asked to wait the same way and sent no plate;
and a page on its way to paper painting every card that still waits.
`e2e/languages.spec.ts` is about the languages:
`<html lang>` and `<html dir>` at the start and after a switch,
the mark on what is English inside another language and none on the English site,
a link with `lang=jp` and a cookie `language=dk` showing Japanese and Danish from the files under their codes of today,
and a Turkish name in Turkish capitals beside an English one in English capitals.
`e2e/language-picker.spec.ts` holds the language picker with a list of 72 languages (see "The language picker"):
the button among the filters,
with its flag and its name,
the button a finger's size with its name whole on phones from 320px wide,
and the search field's label whole in the header there,
the panel hung from the button with two columns,
a flag at the start of every row,
and the sheet on a phone,
"Your languages",
the search field,
the tag of a language that is only partly there,
the keyboard,
that no element of the list holds an address with a language in it,
the way to the dialog about helping with a language,
the panel inside the window at eighteen sizes of the window,
above its button where the room is there and under it where it is there,
and on a first visit the button,
the beaks and the Expansions field beside it and every part of the open picker taking a press at its middle at three sizes.
`e2e/language-in-filters.spec.ts` holds the build as it is to the picker's place (see "The language picker"):
the header of the filter panel holding the search field,
that field's own button,
on the desk the six counts,
which are buttons,
and the arrow,
and nothing of the language,
twenty presses in a row at the arrow and at three more places of the header outside the search field each opening or closing the filters,
with a mouse and with a finger,
the picker after the beaks and before the Expansions field,
no page wider than its window with the filters closed,
open and with the picker open,
at 1280x800,
390x844 and 320x640,
the open panel inside the window at those sizes,
and under its button and going with it where the page is scrolled,
every language's flag loaded in the open picker,
before its name,
in a row of one line,
and a pick by its row showing the page in that language and its flag on the button,
with the filters left open.
`e2e/search-row-counts.spec.ts` holds the search row to what it has room for (see "The search field sits inside the filter panel's header"):
at ten widths of window from 599 to 1280px,
the width the counts come into the row at and the one before it among them,
a test a width,
no count cut off,
none under the arrow's drawing or over the search field,
each taking a press at its middle,
the page no wider than its window,
and a press at the arrow opening and closing the filters;
the counts in the row from that width and inside the filters below it,
on a page that is loaded so and on one whose window changes;
the row with the widest numbers each count can show,
at that width,
at 849,
850 and 1280px;
a press on each count in the row being that count's own;
the counts inside the filters taking the same room under the whole list,
a short one and one without a bird,
at 640px and at the last width at which they stand there;
and on a first visit at 620 and 700px,
each count in the open filters and the arrow taking their presses.
`e2e/search-row-scrollbar.spec.ts` holds that width in a browser that draws its scrollbars, where the row is narrower than the window, with the widest numbers.
`e2e/search-row.ts` is the measure the two share: where the search field, the counts and the arrow's drawing lie, and what is wrong with a count's place.
`e2e/first-visit.spec.ts` holds a first visit's language with lists of its own (see "A first visit's language, and what is kept of a choice"):
a browser whose language the site shows by itself,
with the line and its two ways;
what is kept and what the address carries;
a reload and a return by the plain address;
links with a text,
with filters and with a language;
a language that is offered,
in its own words and in English;
no line for a browser set to English,
for a language that is only listed,
and on the build as it is;
every part beside the line taking its own presses on a first visit at three sizes;
and the list standing still when the line goes,
in a window from 850px wide.
`e2e/made-up-languages.ts` is how those two bring a list of languages the build does not have: it answers the request for the site's script with the script as it was built but for that list.
`e2e/first-visit-off-list.spec.ts` holds a first visit that opens off the list (see "A first visit's language, and what is kept of a choice"),
with a list of its own in which German has shipped,
brought the same way,
and a German browser:
the daily puzzle,
a bird's page,
a bonus card's dialog and the rules question page in English,
with no language file asked for;
the list in German with its line when a card or the rules question page is closed and when the puzzle is left for it,
with the language file asked for then;
the puzzle after the list in German,
with the birds that were guessed under their German names;
a page loaded again off the list,
which is English again;
"English" and "Keep German" on the list that is seen after a card;
a card's address with filters alone and with a search text;
a choice that is kept and a language the address names on every kind of page;
a language that is offered;
the build as it is;
the line and everything beside it taking their own presses on a first visit at three sizes,
and the picker's button its own in the filters once they are open.
The rules question page is one of those pages only while the site has it (see "The rules question page"):
without it the tests go over the other pages,
and one holds a first visit at the address the page had to being a first visit to the list,
in German with its line.
`e2e/search-scripts.spec.ts` types what the cards print in Ukrainian and in Japanese and reads the three figures of the stats bar and the tiles:
the first word of several Ukrainian names,
the second word of one of them,
which used to list 692 birds,
letters inside it and both words,
a Japanese name whole,
by its start and by letters inside it,
three characters that many Japanese texts have,
an English word,
which lists the cards it listed before in their order,
and a Cyrillic word on the English site,
which lists nothing.
`e2e/list-end.spec.ts` holds the list's end (see "One reducer does everything"):
at 390px wide in windows 568,
667,
700 and 844px tall and at 1280x800 and 1280x600,
each with the footer as it is and with the footer made 120px taller by a style of the test's own,
one scroll to the page's end brings 18 more cards and no more in the three seconds after them,
the page stands where it stood with some of the new cards in the window,
and a second scroll to the end brings the next 18;
and for a search that finds one card and one that finds none,
a scroll takes nothing,
with the same scroll over the whole list as the control.
`e2e/translated-rulings.spec.ts` holds a language's translated rulings (see "The translation memory, and the files built from it"),
with a language that is made up,
built by the repository's builder when the test runs and answered in the place of German's files:
the rulings file asked for when a ruling is first shown,
once,
and not on the list,
in a search or on a page without a ruling;
a ruling drawn in English,
marked,
until the file is there,
and in the language after;
a translated ruling and a ruling without a translation in each of the four places that show one;
the rulings in English,
marked,
without a connection,
where the server has no such file and where the file is no rulings file;
a rulings file with a tag that is opened and not closed,
whose ruling stays English with nothing of the tag on the page;
and,
on the build as it is,
that a language asks for a rulings file exactly when its language file says that it has one,
which today is no language.
It also holds "English original" and the note of a translated ruling in the four places (see "English original" under a translated ruling):
the button under each ruling that is shown in translation and under no other,
the English text it opens and the next ruling's staying closed,
what the note says of the translation,
by a machine and by players,
what its button hands to the form,
the open note lying over none of its ruling and "English original" taking a press under it,
with the English text closed and open,
at three sizes of the window and on a phone,
a mouse that crosses the mark on its way to "English original" on the rules question page,
a mouse on its way from the mark to a box that stands under a ruling's open English text,
which arrives in the box,
and one that rests on that way,
the open note of a bird's page keeping off the page's bar at six sizes of the window from 320 to 1280px wide,
with the cross leaving the card while the note is open,
the open note of a ruling whose English text is open leaving "English original" its press near the bar at the same six sizes,
the note closing when the page is scrolled until its mark is under the bar,
on a ruling that is shown in translation and on one that is shown in English,
a first visit at three sizes,
and the keyboard on a bird's page.
The rules question page is one of the four places only while the site has it (see "The rules question page"): without it the tests of that place are skipped, the mouse's among them.
`e2e/translation-note.spec.ts` holds the note on a card's texts with a German that says of some texts who wrote them (`e2e/translated-cards.ts`; see "The note on a card's texts that are not printed"):
for each kind of card the one mark,
its rows,
its sentences,
the tint,
the box inside the window and over none of the card's texts,
and what each row hands to the form;
the open box over none of the drawn card at four sizes of the window from 761 to 819px wide,
where the column beside the card is narrower than the box;
the open box over none of the plate's column at 1536×730 and at 1920×880,
where that column is as wide as the box and the window too low for the box under its mark,
opened by a press,
by the keyboard and under the mouse alone,
with every link of the plate's credit taking a press;
the box of a bonus card's dialog beside what holds the card's texts at 1536×730;
the keyboard coming to the mark of a hummingbird's page in sight under the page's bar at 1536×730,
on the page as the browser leaves it and on a page that stands with the mark half under the bar;
the open box closing when the page is scrolled until its mark is under the page's bar,
and the cross leaving the card after it;
no mark on a card that is printed throughout,
none on a tile,
and none on the build as it is;
"Show the English text" on a bird's page and in a bonus card's dialog;
the keyboard,
the mouse and a finger in both;
a first visit at three sizes;
the footer's sentence;
and one tab that the browser opens itself,
in a browser profile of the test's own where the form's address is answered by the test.
`e2e/correction-form.ts` is what those tests share of the form: its address, and a `window.open` of the test's own that writes down what it was asked to open, so that no test goes to GitHub.
`e2e/language-sheet.spec.ts` holds the button to the workbook of a language's texts on the build (see "The translation memory, and the files built from it"),
with a list of languages of its own and a language that it reads from the build:
the button at the start of the note's line,
under the footer's sentence and at the foot of the picker's panel,
each named,
each a button and no link,
each fetching one file at a press,
which is the build's workbook byte for byte under a name that says where it is from;
a press on the note's line closing a box that is open;
the button inside the note's line in a bonus card's dialog,
with nothing else of the dialog in that line,
at the project's size and in a window 850px wide,
where its words take two lines and the dialog's column is full;
the keyboard in the note and in the picker;
no button and no request on an English page;
the line that says a file could not be fetched,
for a language the build has no workbook for and without a connection;
a first visit at three sizes,
which asks for no workbook,
with every button taking a press at its middle and just inside each end and no cookie written;
and with the service worker registered,
that the worker fetches no workbook when it installs,
passes a press on to the server,
answers 504 without a connection and keeps nothing of a file.
`e2e/daily-languages.spec.ts` plays the daily puzzle in German:
every sentence of the board,
of "How to play",
of the results and of the solved page says that it is English,
a bird's German name and a sentence the language has say nothing,
the text to share has its one line of words in the language where the language has it,
the tab's title has its words in the language and keeps its two names,
the name of the cross of a guessed bird's card says that it is English,
and nothing once the language has its row,
and nothing says which bird it is before the game is over (no request, the language file's included, not the address, the title or an event).
`e2e/english-in-parts.spec.ts` opens one view of each part that says its texts through its component,
in a German that has some of their rows:
the chips of a search read as a sentence,
a ruling and its note on the rules question page,
a bird's page (the line about the pack card's beak, the power in words, the "Fan art" part),
a German bonus card of the Asia expansion,
the newer lines of a plate's credit under the plate and in the list,
the sentence about a book's name for a plate's bird and the list's second paragraph (as German has them, and with their rows emptied),
the footer's line about the count with its link,
the buttons of the filter rows in the open panel (a food that must not be there and the way back of a row among them),
and the line about an upscaled picture on a screen with two device pixels to a CSS pixel;
a text the language has carries no mark and one it lacks says `lang="en" dir="ltr"`.
One test is the part about the bird, which says that it is English as a whole: a word of the site's in it that German has says `lang="de"`.
Every test also fails on an uncaught error,
a console error,
a failed request for the site's own files,
or a request to any other host:
`e2e/fixtures.ts` refuses every request that leaves the site,
so no test reaches another server.
A request to a host of Google Analytics fails the test with a sentence of its own, because the site does not use it (see "Cookies, consent, and preferences").
The count without cookies is sent from the published site alone, so the build under test never attempts it.
**A handler that answers a page with a file of the build asks the tests' own server for it through `fromOwnServer` (`e2e/own-server.ts`), never with `route.fetch` itself.**
When that server does not answer, the page is told that its request failed, and the test fails at its end with one sentence that names the file and the error's words; nothing is asked a second time.
What fails the test is the guard of `e2e/fixtures.ts`,
so **a test whose handler asks the server takes its `test` from `e2e/fixtures.ts`**:
under any other `test`,
and in a `beforeAll`,
the helper throws the error on and the test fails as it did before there was a helper.
`e2e/pages-server.mjs` never closes a connection that is kept open and has nothing to do.
Node's server closes one after five seconds by default,
and that close is how such a request was lost on 7 Dec 2026 (see "When the tests' own server does not answer" in [e2e/README.md](e2e/README.md)).
`e2e/own-server.spec.ts` starts a run of tests that are made to fail (`e2e/own-server.planted.ts`),
against a server that does not answer in each of the ways a server can (it hangs up, resets the connection, cuts its answer short, stays silent, or is gone),
and holds each to failing once,
with that sentence,
and a test without the guard and one whose handler asked for something that is no address to failing as before,
without it.
`test/own-server.test.mjs` holds the server to keeping a connection that has had nothing to do for seven seconds, and the browser tests to no `route.fetch` outside the helper.
**After a press, a browser test waits for what the press changes: it does not read the page once.**
A press is not drawn inside its click:
the click's handler runs,
and the page draws what the press changed in its next pass,
which Angular asks for through a timer and an animation frame at once and runs at whichever comes first.
After a real press,
a finger's or a mouse's,
a pressed count of the search row had its class written inside a frame's callback in each of 480 presses that were measured for it on `master` at `589229a1e` (11 Dec 2026, on one busy machine),
0.5 to 25 ms after the handler had returned and about 2 ms in the middle press;
after a click that a script makes it was written inside a timer's callback in 179 of 240.
A read that lands between the handler and the frame sees the address the press wrote and the classes from before it.
`e2e/search-row-counts.spec.ts` read a pressed count's classes once, straight after the press, and was red that way on that commit in the workflow, at the sixth count.
On the busy machine the test was red in none of 100 runs with the trace recorded,
which is how the tests are run,
and in 74 of 100 without the trace,
which brings the read forward:
in 67 at that read,
and in 7 at the single reads that followed the presses which put a count back.
No read came before the click itself, in 1,920 presses.
So after `touchscreen.tap`,
`mouse.click` or a locator's `click()`,
wait with `expect.poll` or with an assertion on a locator,
and read once only what is changed inside the click:
by the browser (a `<details>` that opens) or by a listener that writes to the page itself.
**A wait after a step helps only if the step has to be drawn for the wait to come true.**
What reads the page once is `textContent()`,
`innerText()`,
`getAttribute()`,
`inputValue()`,
`count()`,
`all()`,
`allTextContents()`,
`isVisible()`,
`boundingBox()`,
`evaluate()`,
`evaluateAll()` and `page.url()`,
and every helper of a spec file that is built of them.
Such a read stood behind waits that held nothing:
a wait for the address,
which is written inside the click,
while the list that goes with it is drawn in the next pass;
a wait for a note's box or for the language picker's panel,
which are shown and put away inside the click,
while the tint and the panel's rows are drawn in the next pass;
a wait that was true before the step,
as a list of one tile is after a search when the search before it found one tile too;
a wait for a card's name,
which is in the page before the card's page is shown;
a wait for no page to be held back,
which is true before a card's page is drawn (`drawsCard()` of `e2e/fixtures.ts` waits for the pass that draws the card);
a wait for `<html lang>`,
which is written when a language's file arrives,
while the page is drawn in that language in its next pass;
and a wait for the network to rest (`networkidle`),
which is over at once on a page that has rested once,
while a card of the list that a scroll brings near asks for its picture in the next pass.
A key and a press wait as a read does:
the suggestions of the bonus cards field hear a key only once they are drawn,
Enter chooses a suggestion only once it is marked,
Tab comes to the cross that clears a field only once the cross is drawn,
Escape leaves a card only once the card that Enter opens is in the page,
the layer behind an open list takes a press only once it is shown,
and a picture of the bonus cards field is a picture of its suggestions until they are at their place.
**A press that must change nothing cannot be waited for**: an assertion that is true before the press is true at once.
Such a test waits first for something else that the same press changes,
or,
where the press draws nothing,
for the page's pass itself (two frames in the page, which the pass comes before),
and reads after that.
**A late page finds a test that does not wait, with far less luck than the page as built.**
`E2E_LATE_MS=100 npx playwright test e2e/<file>.spec.ts --trace=off --repeat-each=8` runs the tests on pages whose timers and frames come 100 ms later than they were asked for (`e2e/late-page.ts`),
so the pass that draws a step comes that much later than the step,
and what waits for it is as green as on the page as built.
**A read that is sent straight after a press was early there every time it was counted**:
the read after "Hide the English text" was red in each of 48 runs on a page 100 ms late and in each of 16 on a page 300 ms late (11 Dec 2026, on one busy machine).
**A key or a press that comes too early, and a read behind a wait that holds nothing, are early there often and not every time.**
Six such tests of `master` at `95ab10da4`, run eight times each on both screens on the same machine, were red in 41 of 128 runs on a page 100 ms late and in 91 of 128 on a page 300 ms late.
One of the six was red in none of those runs, and had been red once in the suite's run.
Why such a test is not early every time was not measured.
So one green run on a late page does not clear a test.
The suite and the workflow never set the variable, and without it no page is touched.
`e2e/late-page.spec.ts` holds the tool:
that a timer,
an interval and a frame are that late,
that what was cancelled never runs,
that a press is handled inside its click and drawn late,
that without the variable the timers and the frames are the browser's own,
that the fixtures hand every worker's browser to the tool,
that a browser which is handed over with a number makes late contexts,
and that a context which the spec makes itself asks no other host for anything.
One of its tests runs only in a run with the variable set,
which no run of the suite or of the workflow is:
that the pages of such a run are late,
the page of a context that a test makes itself among them.
On `master` at `5f91aa270` (11 Dec 2026) the whole suite was run once on a page 100 ms late, and every test that was red there and green on the page as built was read.
With those tests mended it was run once more, on a page 300 ms late, with `--timeout=120000`, and that run found tests that the first had not: they wait now too.
**Each run is a sample**: a test whose key, press or read is early only now and then can have been green in both.
A late page cannot find a test that holds a press to changing nothing, which is as green early as late: those were found by a search of the spec files and by reading.
Some kinds of test are red on a late page without being wrong,
and `e2e/README.md` ("After a press a test waits") names them:
a test that counts frames or waits for frames of its own,
a test that holds a time of the page,
presses in a row with a locator's `click()`,
an event that the test sends the page by hand,
and a file that a late page asks for a second time.
On a page 300 ms late the tests of `e2e/bird-side.spec.ts` run out of their time, so that run says nothing of their reads.
**Run a new browser test on a late page several times before it is handed over (`--repeat-each=8`), and its keys and presses on a later page as well (`E2E_LATE_MS=300`).**
`e2e/count.spec.ts` shows the build under the published name,
with the site's files answered from the local server and the counter by a stand-in (`e2e/count-stand-in.ts`),
and holds the count:
one request for a visit,
with no cookie,
no referrer and nothing kept;
nothing of the address but the number of a card it names,
and from use the names of the controls that were used,
of the screens that were drawn and of which one it was,
and nothing else;
the host a visitor came from;
Birdle's own line,
with the visit of a page that was loaded on Birdle and otherwise the first time Birdle is opened,
once for a page load;
the page views and their limit of four a second with a views address,
and on the build as it is what its own two lines say and nothing else,
in the order it leaves among the controls' names,
among the screens' and among everything else,
through every kind of page and a game of Birdle;
nothing at a local address,
under another name,
in a frame or while the page is hidden;
a counter that fails;
the count through the service worker;
and the words about the count on a first visit (see "The count without cookies").
`e2e/count-controls.spec.ts` holds what the count is told of the controls (see "The count without cookies"),
under the published name with the same stand-in:
a walk through each screen (`e2e/controls-walk.ts`:
the search and the filter panel,
the list with a bonus card and,
while the site has it,
the rules question page,
a bird's page,
the part about the bird,
Birdle),
on both screens,
with each control's name once in the order of first use,
no cookie but the site's own,
and nothing of it at a views address;
that the walks,
the test of a bird's two maps and the test of the button to a language's spreadsheet send every name of the list between them with the tests of `e2e/count-met.spec.ts`,
but for the names of the rules question page while the site has no such page;
every button of a row,
every handle of a slider,
every count chip and every set by its row's one name,
and after it which one it was;
each of the eleven links to a source that share a template with another,
after a load of its own (under a plate and in the list of plate credits the scan with a holder,
the scan without one,
the licence and the licence a picture is offered under,
which the credit of a made-up picture under a ShareAlike licence has,
and in "Fan art" Robbie's credit,
a player's name and a player's licence);
each of the three links to a card of the rules question page,
after a load of its own (the card a question names, the card that heads a ruling and a card a general ruling applies to),
which is skipped while the site has no such page;
the two links of a bird's page that lead to a form,
the way to propose the part about the bird and the way to correct it,
which each say the forms' one name and which of the two forms it was,
with a source of the part pressed after the second,
which is told;
Birdle's three buttons that open a sheet,
each after a load of its own,
in one order with the visit,
Birdle's line,
the language and a guess;
a bird's two maps turned by a chip,
an arrow and a finger,
with made-up maps;
the button at the foot of the language picker that fetches a language's texts as a spreadsheet,
pressed on a page in another language on both screens,
which says its name in one request without a body,
once however often it is pressed,
with the file fetched from the site and nothing of its name,
of its address or of the language in the name;
a made-up word typed into every field,
a slider moved,
a ruling's source and a ruling's link pressed,
none of which is in any request,
and of a card opened and a language picked the card's number and the language's code alone;
nothing for what the page does by itself or for a control that is looked at and not pressed;
the keyboard;
the six counts of the list and the rulings switch,
which are buttons,
each pressed twice by a pointer,
with Space and with Enter,
each way after a load of its own,
with the control's name once and which count it was once for all three ways;
a tap,
and a finger that scrolls;
and twenty controls pressed in one moment,
which leave four a second,
all twenty before the screens they drew and before which one each was.
`e2e/count-usage.spec.ts` holds which of the site's own things the count is told of,
under the published name with the same stand-in,
on both screens:
every screen by its fixed name,
opened by a press and by an address,
with an address that names no card and one the site has no page for;
the site without the rules question page,
where the row under the search panel holds the link to Birdle alone and no press says the name of the other link,
and the page's old address,
with a question and without,
is counted as the list and tells the counter no word of the question (these are skipped while the site has the page, as the tests of its link and of its screen are without it);
every button of every row of the filter panel,
every count chip and every set by its own name,
as the search form's query calls it;
every section of the part about the bird by a name of its row and by a small "i";
what a typed search came to,
a second after the last letter and not before,
by the page's clock;
the language at the start,
after a pick and after a page loaded again;
a sample of the bonus cards as filters and of the cards of each kind by their numbers;
every language of the list by a link that names it,
the two old codes among them,
and a language whose file cannot be fetched;
a game of Birdle played to its end with the card of a guessed bird and the card of the reveal opened,
which tells no card and no bird;
a ruling's link in a guessed bird's card,
to the guessed bird itself and to another card,
whose page is counted by its kind and never by its number,
with a card from the list counted by its number again after it;
a name of the row of the part about the bird that is opened in a tab of its own from a guessed bird's card,
whose page is counted by its kind as well,
also when the tab is loaded again;
and fifty cards opened in five seconds,
which leave four requests a second with every fixed name sent and the cards' own names giving way,
without a views address and with one,
where the views of the cards leave first and a control that found no room among them is counted at its next press.
The test of that tab is the one with two pages that both count:
each page sends four requests a second by itself,
so the test reads what the press told in Birdle's tab and what the tab's page load told each by itself,
whichever arrives first.
`e2e/count-names.ts` reads the lists of the fixed names from the service's own file and each family's members from the site's data, so no browser test writes either a second time.
The walk finds a control by what a visitor finds it by and never by the attribute the count goes by, so it is the same walk on a build from before the count knew a control.
`e2e/count-lines.ts` reads the two count lines of the build under test, once, and says what a build with those lines sends and says.
So no browser test changes when a line does, as none changes with the flag of the Fan Art Pack filter, and a build with either line changed is held to its own state by the same tests.
`e2e/footer-count-line.spec.ts` holds the footer's line about the count (see "The count without cookies"):
the footer's one line about the count with its link,
where the link leads and how it opens,
read and never followed;
the line and the link in every language of the site,
in the language's words or in English where it has none;
and on a first visit at 1280,
1000 and 390px that the link takes a press at the middle of each of its rows,
with no cookie written.
`e2e/daily.spec.ts` holds what the count is told of a game of Birdle:
a game won,
a game lost at the limit and a game given up,
each by its names in the order they leave;
a page loaded again,
storage refused,
results cleared,
a guess made while the page is out of sight;
and that nothing of a game goes to a views address.
`e2e/own-origin.spec.ts` checks the fonts (a first visit asks no other host for anything,
but,
under the published name,
the counters for what the build's two count lines count of the visit (with a views address the view of each page that is loaded beside the visit itself),
and each of Jost,
Open Sans,
Pangolin and Material Icons is drawn from a file the site served,
in Polish and Ukrainian too),
`e2e/ukrainian-letters.spec.ts` checks that in Ukrainian no text set in Jost outside the footer is left to a system font (the footer has a heart in it, which no text font has),
that each of the six letters the site adds is drawn as the letter of Jost it was made from (`І і Ї ї` as its `I i Ï ï`, `Є є` as its `Э э` turned half a turn),
and that no other language downloads the two files that see to it,
`e2e/script-fonts.spec.ts` checks the fonts of other scripts (an English visit asks for the font files it asked for before there was one,
on the list and on a card's page;
the open picker,
and a line that offers Japanese on an English page,
add the font of the languages' names and no script's font;
the picker's button that names Japanese on a page that is still English,
its language's file held back,
is drawn by the font of the names and asks for no script's font;
a page in Japanese asks for its script's file once,
and a visitor who has read the site in Japanese has the font when they come back without a connection;
in Japanese no character of a tile,
of a card's page with its folds open,
or of the open filter panel is left to a font of the device,
which the look is held to on a tile whose lists of families leave Japanese to the device,
and no text reaches sideways out of its box;
a word typed in kana that no Japanese text of the site has is drawn by the script's family alone,
in the search field,
where the page says the search back and,
while the site has the rules question page,
in the rules question box;
a Japanese name in a title face is drawn at weight 700 and a text in italics upright;
and the lists of families of a Ukrainian tile end as they did),
`e2e/marks-over-letters.spec.ts` checks that a letter with a mark has the mark over itself and not over the letter after it (every such letter of the build's data files,
in every text family the build serves in several files,
in each style and weight the site asks for,
between two of its plain letters and alone,
read from the pixels of a canvas;
the line of the Kea's page that read "Maōri",
a text in another language with the same mark and a text that a page sets in italics,
read from the pixels of the page;
and a letter and a mark that Unicode has no single character for,
which Jost still draws with the mark after the letter and which is held to that),
`e2e/icons.spec.ts` checks that every icon in the icon font's list comes out as one glyph of that font and not as its name spelt out,
and `e2e/offline-fonts.spec.ts` and `e2e/offline-pictures.spec.ts`,
the two specs that let the service worker register,
are about a visit without a connection:
the worker fetches the fonts of the first screen and of a card's dialog by itself and after one visit has kept every font the page loaded;
a letter whose file the worker did not fetch by itself,
a long vowel in a ruling,
is drawn whole all the same,
by a font of the device,
which is known and held to that;
and after one visit the first screen,
the open filter panel and a card opened from the list come back with every picture and no failed request,
which they also do when the worker has only what it fetched by itself (then without the birds' own pictures, and with nothing broken in their place);
and the page of a bird that has a historical plate:
for a visitor who chose nothing the page of a bird without a plate,
beside a card that is painted with the plate,
where the worker has neither the credits nor the boxes,
the page as with a connection where a visit has read it down to its plate,
and the plate drawn from the picture the bird's card in the list was painted with where the page was not read;
and for a visitor who chose the silhouettes the plate's frame,
empty,
over its credit for a bird whose page was not read.
In CI they run in a job of their own,
`browser-tests`,
on the site the build job built,
split over shards that run side by side,
on every pull request and on a manual run of the workflow;
a push to master runs none of them and its deploy does not wait for them,
so the browser tests of a change are those of its pull request (see "Deployment").
Locally:

```bash
npm run build-pages && npm run test:e2e
```

Reintroducing the upgrade's class-field bug in `AppEffects`, or renaming the root component's selector (which the Karma suite does not notice), turns them all red with the error in the output.
Still serve the real artifact and look at it before shipping anything that touches bootstrap, module providers, or a compiler flag — the tests check behaviour, not looks:

```bash
npm run preview   # then http://localhost:8080/wingsearch/
```

**Visual comparison.**
On a pull request CI also builds the base commit and the head and runs `e2e/visual-diff.mjs`,
which screenshots twelve fixed views in both,
in the same browser,
and prints the changed-pixel share per view in the job summary,
with side-by-side images in the `visual-diff` artifact.
It reports and never fails the build.
Like the smoke tests it refuses every request that leaves the site,
so it reaches no other server;
none of its views accepts cookies,
so a page that asks another host for anything is named in the report and the script ends with an error (the job is `continue-on-error`,
so that does not block a merge either;
the smoke tests are what block).
`e2e/visual-diff.spec.ts` runs the script on two stand-in sites to hold it to that.
No baseline images are committed, because shots from two machines differ in font rendering before anything has changed.
To run it locally, build the base in a second worktree — the commands are in [e2e/README.md](e2e/README.md).

## The Angular 22 upgrade

Angular 9 → 22, NgRx 10 → 22, TypeScript 3.8 → 6.0, Node 14 → 22, tslint → eslint, webpack → esbuild, done by hand on 2026-08-30 (branch `upgrade/angular`).
The sequential `ng update` chain was not used and could not be:
the CLI it installs to run the first hop already refuses to start on Node 14,
and v15's Material MDC migration only emits the `legacy-*` imports that v17 deleted,
so the MDC work was manual either way.

What this costs you when reading older material:
anything written before this date about the toolchain — Node 14,
npm 6,
`lockfileVersion 1`,
`tslint.json`,
`src/polyfills.ts`,
`src/test.ts`,
`platformBrowserDynamic`,
`browserslist`,
`mat.core()`,
`mat-chip-list` — is describing a stack that no longer exists.
The lockfile is deliberately rewritten at lockfileVersion 3; the old warning not to touch it is void.

Deliberately kept out of the upgrade commit so that each is reviewable on its own.
Landed since,
as follow-ups on the same branch:
`inject()` instead of constructor DI (`ng generate @angular/core:inject`, which also let `useDefineForClassFields` go back to the default — see below),
and `@if`/`@for` instead of `*ngIf`/`*ngFor` (`ng generate @angular/core:control-flow`; every template, one commit, `prefer-control-flow` blocking afterwards).
Still open:
standalone components (every declarable carries `standalone: false`),
`strict`/`strictTemplates`,
and flexsearch 0.8's `Document` API (pinned at exactly 0.6.32 because 0.8 changes what the search returns).
The lint rules covering the not-yet-done migrations are switched off in `eslint.config.js` with a note saying so; turn each back on in the commit that does the migration.

Two things bite anyone repeating this kind of change:

- **`useDefineForClassFields`.**
  An ES2022 target defaults it to `true`, which emits native class fields, which run *before* the constructor body rather than after it.
  `AppEffects.loadLanguage$ = createEffect(() => this.actions$.pipe(...))` therefore read an `undefined` constructor parameter property and threw during bootstrap — a blank page and one console line,
  with the build and all 119 specs green.
  The `inject()` migration removed the hazard rather than working around it (native fields initialize in declaration order, and the DI fields are declared first),
  so the flag is back at the modern default and `tsconfig.json` no longer pins it.
  `app.effects.spec.ts` constructs the effect for real and fails if the field order regresses.
- **`--output-path` on the command line.**
  `angular.json` sets `outputPath` to `{base, browser: ""}` so `index.html` lands flat, which is what `404.html` copying and the Pages artifact path expect.
  Passing `--output-path` as a *string* resets `browser` to its default and buries the build in a `browser/` subdirectory.
  That is why `build-preview` uses a `preview` configuration rather than a flag, and why `build-pages` no longer passes one at all.

Measured against the Angular 9 baseline: **production build 81s → ~22s** (esbuild), `npm ci` ~20s, specs 119 → 124 at the same runtime.
Bundle size barely moved — `main.js` gzips to 536 kB against the old 556 kB, about 3.5% — because the bundle is mostly card JSON, not framework.
The `~338 kB` the CLI prints is its own brotli estimate and is not comparable to that gzip figure.
`dist/wingsearch` is 97M,
of which 87M is card art copied verbatim from `src/assets`;
the fonts and CSS-referenced images that `--resourcesOutputPath=assets/generated` used to place under `assets/` now sit in `media/` (5.8M),
still duplicating files that the wholesale `assets` copy also ships.
Deduplicating that is Track D work, not upgrade work.

### Putting the Material 9 look back on the MDC components

MDC did not just restyle the components, it changed what they *are*, and the app's whole visual identity is the v9 one.
What [src/styles.scss](src/styles.scss) does about that, and the two cascade rules that decide how:

- **Typography.**
  The M2 config now carries Roboto's own stack and MDC's letter-spacing (0.5px on body, 1.25px on buttons);
  v9 asked for `Roboto, "Helvetica Neue", sans-serif` with `letter-spacing: normal` at every level.
  Nothing in this app ever loads Roboto — no `@font-face` declares it — so the *second* name is the face every Material label actually renders in,
  and Material's current default stops at `sans-serif`,
  which on a Mac is the wider Helvetica.
  `$wingsearch-typography` restores both; the `@each` after it is only there because the config carries a bare `font-family` key alongside the per-level maps.
- **The form fields.**
  Every field in the app was `appearance="standard"`: a bare underline, flush left, `font-size: inherit` with a 1.125 line-height, subscript at 75% of that.
  MDC deleted that appearance, so they are `fill` — a *box*, inset 16px, a fixed 56px tall, hard-coded 16/24 text and 12/20 subscript.
  Every label therefore sat 16px right of its own underline and printed a size larger than the field's text.
  The block that undoes it is v9's own numbers in em of the field's font size, which is why they hold for both the 15px field in the panel header and the 14px ones in the body.
  Two MDC facts inside it are worth knowing before touching a select:
  it reads its own trigger typography tokens (16px/24px) rather than inheriting the field's,
  and the dropdown arrow lives in a fixed 24px box that ends up setting the field's height.
- **Material's component CSS is injected after `styles.scss`, so an equal-specificity rule of ours loses.**
  There are two ways through and the choice is not cosmetic.
  Setting **the token the framework declaration reads** always wins,
  because custom properties resolve per element rather than per rule — that is how the dialog's content padding and the form field's hover/focus state layer are dealt with.
  Raising **specificity** works where there is no token (`mat-form-field.mat-mdc-form-field` for `font-size: inherit`).
  What does *not* work is re-declaring the property at the same specificity,
  which is why `.mat-mdc-form-field-focus-overlay { background-color: transparent }` left a grey box round the language select for a build.
- **A CSS-wide keyword in a custom property is not what you meant.**
  `--mat-form-field-container-text-size: inherit` makes the *custom property* inherit — 16px from `html` — not `font-size: inherit`.
  Where the value has to be relative, the declaration has to be real.
- Two component-level v9 restorations that are not CSS:
  `iconPositionEnd` on the Reset button's `mat-icon`,
  because MDC's button template projects icons *before* the label,
  and `MAT_SELECT_CONFIG` with `hideSingleSelectionIndicator` in `app.module.ts`,
  because a single-selection option gained a trailing checkmark in v15 and the asset-pack list is already keyed by its artwork.
  (The language was such a list as well, keyed by flags, until the language picker took its place.)

Since none of this is covered by a spec — the suite does not render the shell — measure it.
Every number above was checked against the live v9 site with CDP alongside `npm run preview`, not eyeballed.

## Deployment

`.github/workflows/ci.yml` owns the build.
Every PR and every push to master installs from the lockfile, lints, runs the specs, builds and runs `test:pages` on the build (the `build` job).
A pull request then runs the browser smoke tests against that build in a job of their own,
`browser-tests`,
and gets the visual comparison against its base;
a push to master runs neither,
and a run that is started by hand has the browser tests and no comparison (below).
The checks of the part about the bird that run Python are a job of their own as well, `bird-pages`, which starts beside the build job on every run (below).
The browser tests run as shards,
side by side:
the job's `shard` list says how many,
each shard downloads the site the build job uploaded (the `wingsearch-site` artifact, the folder that job also hands to Pages) and runs its part of the tests with `--shard`,
and a red shard uploads its report as `playwright-report-shard-<n>`.
They were one step of the build job until 4 Dec 2026, when that step had grown to 10 min 41 s and, with the tests of one more pull request, the job no longer ended inside its 20 minutes.
They were six shards until 7 Dec 2026, when the slowest shard's job took 19 min 38 s of its 20 minutes on master and was cancelled at the limit on the next pull request.
They were nineteen until 8 Dec 2026, when the three slowest jobs took 12 min 14 s, 12 min 6 s and 11 min 22 s with the part about the bird on 193 birds.
They were thirty-eight until the list of 10 Dec 2026 with 568 birds,
by which the slowest of them came to 17.9 minutes of tests on one machine and about 25 by the most the workflow's machines were measured to take over such tests.
They are a hundred and forty now, and a shard's limit is 40 minutes.
`test/ci-browser-shards.test.mjs` holds the workflow to what makes the shards the whole suite of every pull request:
the list is 1 to its length with none left out,
the command divides by that length,
the shards test the build job's build,
the job has the one `if` that skips it on a push,
word for word,
and no other,
`pull_request` stands under `on:` with no filter beneath it,
so no pull request's run is without the shards,
and nothing lets a red shard pass or a shard skip its tests (no `continue-on-error` on the shards or on their test step,
no `if` on that step,
and no job with an `if` of its own before the shards,
which would be skipped and the shards with it).
It holds the deploy to waiting for what a push runs:
the deploy needs the job that uploads the Pages artifact and the job `bird-pages`,
waits for no job that has an `if`,
itself or through a job it needs,
which keeps the shards out of what it needs,
has no `always()` or other status function in its `if`,
with which a job runs after a job it needs has failed,
and says there that the event is no pull request.
**For more shards, add a number to the list and change nothing else.**
**From about twelve shards on, more shards make the slowest shard only a little shorter.**
Playwright cuts the list by the number of tests and not by their time,
and the slow tests stand together in it:
the desktop tests of `e2e/plate-large.spec.ts`,
those of `e2e/plates.spec.ts` after them,
and those of `e2e/bird-side.spec.ts` on both screens.
In the runs of 7 Dec 2026 nine tests of those files took from a minute and a half to over 7 minutes each, and by those runs' times the slowest of nineteen shards took about 10 minutes of tests.
Those nine are tests a language,
a bird or a handful of birds now,
and some go on from one look to the next inside an open page (`e2e/open-page.ts`),
where that was measured to be the same look as a load.
By the same runs' times the slowest of nineteen shards took a little over 7 minutes of tests and most of the others under 5.
That was with the part about the bird on twenty birds.
The list grows with the birds that have the part: with 110 it was a quarter longer, with 193 a fifth longer again, with 392 a third longer again, and with 568 it is a sixth longer again.
One machine's times laid on the lists made the slowest of nineteen shards longer by a quarter and then by half on that machine.
By the most the workflow's machines were measured to take over such tests,
that was about 11 minutes of tests with 193 birds,
and the workflow's own run of that list was that most:
its slowest job took 12 min 14 s.
With 392 birds one machine's times of the list of 8 Dec 2026 made the slowest of nineteen shards about 19 minutes of tests by that most,
and the slowest of thirty-eight about 12 and a half,
with four more shards over 10.
The list of 9 Dec 2026 was about a tenth longer again,
by the tests of other changes,
and its cuts fell another way:
one of the thirty-eight shards held every test of the maps on the phone,
where the cuts of the day before had dealt them over two.
By one machine's times of a run of that list that shard took 12.8 minutes of tests on that machine and about 17 by that most, with three more shards over 10.
Three of those four held short tests of `e2e/bird-side.spec.ts` and nothing else,
the maps on either screen and the late credit in a language on the phone,
so they were slow by the number of those tests and get shorter with more shards,
as the cuts fall;
the fourth held the desktop tests of `e2e/plate-large.spec.ts` and of the files beside it in the list.
By one machine's times of a run of the list of 10 Dec 2026,
with 568 birds,
the slowest of thirty-eight shards takes 17.9 minutes of tests on that machine and about 25 by that most,
with fourteen more shards over 10:
it holds tests of the maps on the phone and nothing else.
The slowest of a hundred and forty,
by the runner's own cut,
takes 7.2 minutes on that machine and 9.4 by that most,
with three more shards over 8 and a hundred under 3 (`e2e/README.md` has the reckonings, which no run of the workflow has timed).
A shard of the maps' tests on the phone is as long as its tests are many,
about 21 seconds each on that machine and 27 by that most,
two at a time:
it gets shorter with more shards,
as the cuts fall,
and cut plainly it comes to 10 minutes by that most with a hundred and thirty shards and under 10 with a hundred and thirty-six.
A cut of tests of `e2e/bird-side.spec.ts` made the list about a twentieth longer again on 11 Dec 2026, most of what it brought being tests of the maps at the phone's size, which hold four maps a test.
By one machine's times of runs of 10 and 11 Dec 2026 the slowest of a hundred and forty shards of that list,
by the runner's own cut,
takes 6.7 minutes of tests on that machine and 8.7 by that most,
with two more shards over 8 and sixty-six under 3,
which no run of the workflow had timed when it was reckoned.
The two runs of 11 Dec 2026 that were read (below) ran that list: the slowest shard's job took 6 min 33 s on the pull request's checks and 7 min 28 s on the push.
**No browser test should take a minute or more in the workflow.**
`e2e/README.md` ("How long a test may take") has that rule and the one about where a slow test stands in the list, for whoever writes a test with a loop in it.
`node scripts/ci/slow-browser-tests.mjs <log of a run>` lists a run's slow tests from its log (`gh run view <run id> --log`);
run it when a shard has become slow,
after a pull request that adds such a test,
and before the number of shards is changed.
`test/slow-browser-tests.test.mjs` holds it to a log the test makes up.
The shard that holds those files' tests gets shorter only when they do; the comment above the job has the numbers, what moves them and when to add shards.
The checks of `test/bird-side.test.mjs` that run Python (the pages against their record, the faults planted for that check, the way in and the measure of a map's pixels) run in the job `bird-pages`,
which starts with the build job and needs nothing of it.
They read every page of the part,
so they take longer with every bird that has one:
on one machine about 4 and a half minutes with 193 birds,
11 and a half with 392 and 20 and a half with 568,
which no run of the workflow has timed.
They were part of the build job's data step until 8 Dec 2026, when that job, which every shard waits for, took 9 min 28 s with 193 birds.
The build job's data step still runs the file with every other data test and sets `BIRD_SIDE_RECORD` to `in-its-own-job`,
at which the file skips those checks and says where they run;
the job `bird-pages` runs the file whole,
with nothing set.
`test/ci-bird-pages.test.mjs` holds the two to each other:
one job runs the file by itself,
the variable is set on the build job's data step and nowhere else,
nothing lets that job pass red or skip its step,
the deploy needs it,
and the file reads the variable in one line and gives the skip to exactly its tests that run a script.
**When that job takes longer than the slowest shard, the check is what to cut, by bird.**
With 568 birds it does,
by those times:
20 and a half minutes on one machine,
which is half the job's limit of 40 minutes,
where the slowest shard is expected to take 8 to 10 and a half,
and on a push to master,
which runs no shard,
it is the job the deploy waits for.
The check has not been cut.
The workflow's own runs have timed the job since: on the two runs of 11 Dec 2026 that were read it took 11 min 50 s and 10 min 21 s with 568 birds, where the build job took 7 min 18 s and 6 min 47 s.
**A push to master runs no browser test.**
The job of the shards has `if: github.event_name != 'push'`,
so a push skips it,
and the `deploy` job needs the build job and the job `bird-pages` and no shard:
a job that needs a skipped job is skipped with it,
so a deploy that needed the shards would never run.
On master the `deploy` job runs as soon as those two jobs have passed,
so **a push to master goes live some minutes later** (the job `bird-pages`, which is the longer of the two, then the deploy):
nothing in the workflow waits for an approval.
**The browser tests of a change are those of its pull request, and a pull request is merged when they are green, on a head that holds master.**
Nothing after the merge runs a browser test: a pull request that is merged with a red shard, or before its shards have ended, is deployed all the same.
A pull request's checks run on its head merged with master,
and the repository squashes:
when the head holds master as it stands when the pull request is merged,
the tree that lands is the tree the browser tests ran on,
and a second run of them on the push would test nothing new.
A push straight to master deploys a tree that no browser test ran on,
and so can a pull request that is merged on a head that does not hold master:
its checks ran on the merge with master as it stood then.
Then run the suite by hand on the tree that landed (`npm run build-pages && npm run test:e2e`), or start the workflow by hand on master.
**A run that is started by hand has the shards, and on master it deploys as a push does**: the shards run beside the deploy and hold nothing, so they report on a site that is already live.
Such a run keeps master's other runs waiting until its last shard has ended,
about 21 minutes by the push of 11 Dec 2026,
which ran the same jobs:
runs on master go one at a time,
so the run of a push that lands meanwhile,
and its deploy,
wait for it (not tried).
On another branch such a run builds, checks the bird pages and runs the shards, and deploys nothing.
Whether the repository refuses to merge a pull request whose head does not hold master is a repository setting the workflow cannot show (not checked).
On the runs of 11 Dec 2026 that were read, a push still ran the shards and the deploy needed every one of them.
The checks of a pull request took 21 min 38 s from the first job's start to the last shard's end,
and the push that merged it took 22 min 47 s more to the deploy's end:
21 min 12 s to its last shard's end,
then the deploy,
which took 1 min 31 s.
By that push's times a push without the shards comes to about 12 minutes, the 10 min 21 s of the job `bird-pages` and the deploy, which no run of the workflow has timed.
**The shards' times above are for jobs that run side by side.**
Once the build job has passed,
the run of a pull request has 142 jobs that want a machine at once,
the 140 shards,
the job `bird-pages` and the visual comparison,
where it had 40 with thirty-eight shards and 20 with nineteen;
a run that is started by hand has 141,
the shards and the job `bird-pages`;
and a push to master has one,
the job `bird-pages`,
where it had 141 while it ran the shards.
On those two runs of 11 Dec 2026, of 143 jobs each, at most 40 jobs were at work at once: shards wait for a machine, and the last of them ends that much later.
By the reckoned times above and a minute's set-up a shard,
with twenty machines at once the last of a hundred and forty shards would end about 31 minutes after the build job and the last of thirty-eight about 34;
with a machine for each,
about 10 and a half minutes after it and about 26.
By the times of the list of 11 Dec 2026 those are about 34 minutes and 35, and about 10 and 22.
Each of the ten master pushes of 3 Dec 2026 was live two to four minutes after the push, when the build job, which then held the browser tests too, took at most 3 min 30 s.
The `deploy` job deploys to the `github-pages` environment; a required reviewer on that environment would add a wait, but that is a repository setting the workflow cannot show (not checked).
Every run also uploads the built site as a downloadable artifact for local inspection.

Lint is blocking as of 2026-08-30, when the 172-violation backlog was cleared.
159 of those were `ng lint --fix`; the 13 judgement calls are described in the commit that cleared them.

Running Claude itself from CI — `@claude` on the issues,
a scheduled rulings refresh — is scoped out in [.github/AUTOMATION.md](.github/AUTOMATION.md) and **not installed**:
there is no `claude.yml`,
and the blocker is which AWS account owns the Bedrock role,
not the workflow.
Read that file before adding one; a public repo means anyone can start the run, and the docs' own hazards apply here.

### A real page for every card

The app is a single-page app, and Pages used to answer every `/card/<id>` link from `404.html` — with **status 404**, so no search engine indexed a card and a shared link previewed as the home page.
After `ng build`, `build-pages` (and `build-preview`) run [tools/card-pages/card-pages.mjs](tools/card-pages/card-pages.mjs), which writes:

- **`card/<id>.html` for every card** — 707 birds, 40 hummingbirds, 61 bonus cards; the arrays `selectCard` resolves `/card/:id` against.
  Each is the built `index.html` with its own `<title>`, description, canonical URL and `og:`/`twitter:` tags, and a plain-HTML summary of the card inside `<app-root>`.
  Pages serves `card/<id>.html` for the extensionless `/card/<id>` with status 200 (checked: the live `/wingsearch/index` answers 200 from `index.html`),
  so existing links keep their URL and no redirect is involved.
  Do **not** switch to `card/<id>/index.html`: Pages answers a directory URL without its trailing slash with a redirect to the slashed one, so every existing link would bounce.
- **`rulings.html`** — the same for the route `/rulings` (see "The rules question page"),
  while the site has that page:
  the shell with its own title,
  description and canonical URL,
  and two sentences inside `<app-root>`.
  One file serves every question, because the question is read from the address (`?ask=`) by the app.
  `RulingFinderLinkComponent` puts `HOME_TITLE` back when the person leaves the page, as `DisplayComponent` does for a card.
  It keeps the site's picture: there is nothing card-shaped to draw.
  **While the site has no rules question page the file is the list's page under that name**:
  the shell with the list's own title and description and one line more,
  the list's address as its canonical URL.
  It is still written so that Pages answers a link from before with status 200, as it answers a card's address, and the app then shows the list at the list's own address.
  Without the file Pages would answer such a link from `404.html` with status 404 (not built that way, and not tried).
  The generator reads the flag from its line of `src/app/store/rules-page.ts`, and throws where it cannot read it.
- **`birdle.html`** — the same for the daily puzzle's route (see "The daily puzzle"), with no card in it and the site's general preview picture.
- **`sitemap.xml`** — the home page, the rules question page while the site has it, the daily puzzle and every card page, absolute URLs under `https://navarog.github.io/wingsearch/`.
- **`robots.txt`** — allows everything and names the sitemap.
  Crawlers only read `robots.txt` at the root of a host,
  and `navarog.github.io/robots.txt` is not this repo's to write,
  so this file decides nothing;
  the sitemap reaches search engines by being submitted to them.

Things that hold this together:

- **Angular empties `<app-root>` when it boots**,
  so the summary is what a crawler,
  a link preview or a reader without JavaScript sees,
  and what a person sees for the moment before the bundle runs (~300 ms locally);
  after boot the page is exactly the home page with the card open over it,
  as before:
  a bird's or a hummingbird's page,
  or a bonus card's dialog.
  The summary is styled by `.card-summary` in `styles.scss`.
- **It is a copy of the shell, not a prerender.**
  Nothing runs the app on a server, so nothing in the app has to be server-safe.
  The generator refuses (throws) if `index.html` loses the `<title>`, the description tags or an empty `<app-root>` it rewrites.
- **The shell says the home page's own link preview, and a page that says a line of it for itself takes the shell's out.**
  `src/index.html` says what a shared link to the home page shows (see "The picture a shared link shows").
  Every page is a copy of that head with lines of its own after it, and a reader of a preview that finds a line twice may take the first, which would be the home page's.
  So `withHead()` in `card-pages.mjs` takes out of the copy each line that the page says itself, whole, before it writes the page's own.
  A card's page says every such line itself and keeps none of the shell's: it is, byte for byte, the page it was while the shell said a picture and a description and nothing else of a preview.
  `rulings.html` and `birdle.html` have no picture of their own and keep the shell's lines about the picture, under their own title, address and description.
  `card-pages.test.mjs` holds the three kinds of page to that on a stand-in shell, and `tools/card-pages/share-picture.test.mjs` every page of the build.
- **The data comes from the build's own `assets/data`**, i.e. what the build ships.
  Card ids are positional (see "Card IDs are positional"), so the URLs inherit their stability: a regenerated `master.json` that shifts ids also moves every sitemap URL and every indexed page.
  `i18n.spec.ts` fails on such a shift until the translation sheets are re-synced, which is the moment to notice it.
- **The service worker is unaffected.**
  The card pages are not in `ngsw.json` (`test:pages` checks),
  and once the worker is installed it answers a `/card/<id>` navigation from its cached `index.html`,
  exactly as it did when the URL came through `404.html`.
  The per-card head tags matter only to clients without the worker, which is every crawler.
- **English only.**
  Language is a cookie, not a URL, so there is one page per card.
  Every page also inlines the build's ~56 kB of critical CSS, which is most of the 46.8 MiB the 808 pages add to `dist/wingsearch` (6.4 MiB gzipped).
- **Every card page has its own link-preview picture.**
  After `card-pages.mjs`,
  `build-pages` and `build-preview` run [tools/card-pages/card-previews.mjs](tools/card-pages/card-previews.mjs),
  which writes `preview/<id>.jpg` (1200×630) for every card;
  the page's `og:image` and `twitter:image` name it,
  with its size,
  type and alt text.
  The card in it is drawn by the app:
  the script opens the build in headless Chromium (the smoke tests' browser, so **`build-pages` now needs `npx playwright install chromium`**, and CI installs it before the build),
  opens each card's dialog with the card held at 365×570,
  and copies the card component onto a frame with the site name and "Unofficial fan site".
  Every request is answered from the build directory and anything else is refused, so the build asks no other host for anything.
  No visit is counted either: the pictures are drawn under a name that is not the published site's, where the count without cookies sends nothing.
  The card fonts (Jost, Open Sans, Pangolin) are files of the build like everything else; if they do not load, the build fails rather than drawing 808 pictures in a fallback face.
  Things to know before touching it:
  - **It reads the app's DOM**: `.card-detail-panel .card-content > app-bird-card` (and the hummingbird and bonus components), and `.cdk-overlay-container`.
    Renaming those fails the build with a message naming the card; it does not silently produce wrong pictures.
    It also copies the text styles the card inherits at `.card-content`,
    so a text colour set between the dialog and the card changes the pictures:
    a bird's page sets none above its card for that reason (see "A bird's page").
  - **Each card goes by way of the home page** (`/` then `/card/<id>`, both as popstate).
    Going straight from one bird to the next reuses the open dialog;
    that used to leave the OnPush dialog showing the previous bird (see "Routing and card detail"),
    and the detour also keeps every picture drawn from a freshly opened dialog.
  - **JPEG at quality 60 on a flat background**, to stay under 40 MB for 808 pictures: 36.4 MB measured, largest 53.4 kB (quality 75: 44.8 MB).
    Not every unfurler reads WebP, and PNG came to ~190 kB a picture.
    `test:pages` checks that every page names an existing 1200×630 JPEG of at most 80 kB,
    40 MB in all,
    and `card-previews.test.mjs` checks the text fits on the longest name,
    the longest power text and the longest bonus cards.
  - **The pictures use the app's own text fitting.**
    The bonus cards' explanation and `(x% of cards)` lines are sized by `FitTextDirective` (see "Cards size their own typography"),
    which used to drop them to its 7px minimum whenever Jost was loaded;
    48 of the 61 bonus pictures showed that.
    `card-previews.test.mjs` now requires the longest bonus card's smallest text to be at least 11px.
  - **The pictures show the silhouettes whatever the site's default bird pictures are.**
    The renderer sets the `assetPack` cookie to `silhouette` itself and fails if the card it copies into a picture is drawn with an art pack (`otherArt` in `card-previews.mjs`).
    It looks at that card's own pictures and not at the requests of the page around it:
    a bird's page asks for Robbie's drawing itself,
    for its "Fan art" part,
    and the files of the bird's historical plate,
    whatever the choice,
    and a renderer that refused every request for an art pack stopped the build at the first such bird.
    The cookie is the one a visitor's own choice of the silhouettes is stored in, and the store's first state honours a stored choice (`displayFor` in `asset-packs.ts`).
    So the previews did not change when `DEFAULT_ASSET_PACK` became the plates (see "The display a visitor starts with"):
    the 808 of the build that first had the plates as the default are byte for byte those of the build before it.
    The card of a preview is the card of a bird's page, which paints its bird at once: only a card of the list waits until it is near the screen.
    `card-previews.test.mjs` draws the preview of a bird that has one of Robbie's drawings and a historical plate, and holds the card in it to the silhouette.
  - 808 pictures take ~33 s with four pages on four cores.
    **English only**,
    like the pages:
    following the language would need a page per language (the language is a cookie, which a crawler never sends),
    the `language` cookie set in the renderer's context,
    translated frame strings,
    and about 36 MB per language.
- **The tab title.**
  A card page is served with that card's title,
  and the app itself never set one,
  so `DisplayComponent` puts `HOME_TITLE` back once the person closes the dialog or moves to another card — the title the tab always had before.
  `HOME_TITLE` must equal `src/index.html`'s `<title>`; `test:pages` checks it, and `display.component.spec.ts` pins when it is restored.

[tools/card-pages/build-output.test.mjs](tools/card-pages/build-output.test.mjs) checks the build:
a page for every card id and no other,
each naming its card and its own preview picture,
every bird's page saying its power in words once with the words of its kind (nothing is folded in that file: it is what a crawler and a reader without JavaScript get),
`rulings.html` named after the route in `router.ts` (while the site has the rules question page),
unique titles and descriptions,
the sitemap listing exactly those URLs,
no relative link to a missing file,
the same bundles as `index.html`,
`404.html` still the shell.
It fails rather than skips when there is no build.
[tools/card-pages/rules-page.test.mjs](tools/card-pages/rules-page.test.mjs) holds the generator to the flag of the rules question page (see "The rules question page"):
it reads the flag's one line and throws at a line it cannot read;
on a stand-in build it writes the page's own file and its line of the sitemap with the page,
and the list's page and no such line without it,
with every other file the same either way;
and the build is in the state the line says,
with no page,
manifest or list of the build leading to the page while the site has none.
[tools/card-pages/fan-art.test.mjs](tools/card-pages/fan-art.test.mjs) holds the "Fan art" part of those pages (see "The Fan art part of a bird's page"):
what the generator writes for a bird with Robbie's drawing,
with a player's picture,
with a card in the Fan Art Pack and with nothing,
that each credit is written under its picture,
that a player's name is written as text and a link only where it is an `https` address,
and on the build that every bird's and hummingbird's page has the part once,
with its link,
that on every one of them the part is a picture with its credit or the sentence that there is none,
then the link,
and nothing else (the test prints how many pages show a picture and how many say the sentence),
that each picture a page names is a file of the build,
that the beak of the pack's card is told with the card's facts on the birds where it counts another way,
and that no bonus card's page has the part.
[tools/card-pages/bird-page-forms.test.mjs](tools/card-pages/bird-page-forms.test.mjs) holds the build's pages to the way to propose a bird's page (see "A bird's page proposed by players"):
the page of every bird and hummingbird without the part "The bird" has the sentence,
the link with that card's address and the line under it once,
before its fan art,
and no other page of the build names either form (the test prints how many pages say the sentence).
`PAGES_DIR=.preview/wingsearch npm run test:pages` checks a preview build instead.
Note `npm run preview` serves with http-server, which answers an unknown path under `/wingsearch/` with an empty 404 instead of `wingsearch/404.html`; Pages serves the project's `404.html`.

The site used to be published by committing a production build into `docs/` (`npm run build-prod` + a "Publish changes" commit) and pointing Pages at that directory.
Both the directory and the script are gone as of the first Actions deploy (run 33307156204, 2026-08-30) — never re-add a committed build artifact.
Old commits still contain `docs/`, so `git log`/`git blame` over that path will turn up ~2300 files of generated output; ignore them.

## Architecture

### One reducer does everything

[src/app/store/app.reducer.ts](src/app/store/app.reducer.ts) holds essentially all business logic.
There are no feature stores and only one non-trivial effect.

The `search` action carries the *entire* query object (`SearchQuery` in `app.interfaces.ts`:
text,
selected bonus cards,
expansions,
promo packs,
habitat/type toggles,
egg/point/wingspan/food-cost ranges,
colors,
food,
nest,
beak direction) — [src/app/search/search.component.ts](src/app/search/search.component.ts) owns that object as mutable component state and re-dispatches the whole thing on every control change.
The reducer runs it through `applySearch`, which is the whole pipeline and is also what the two language handlers call (see below), and stores the query it ran in `state.query`.
The steps are:

1. Runs the FlexSearch text query across bird fields (`Common name`, `Scientific name`, `Power text`) and bonus fields (`Bonus card`, `Condition`, `VP`), unioning results.
2. Falls back to the full card list when the query is empty.
3. If bonus cards are selected as filters, drops all bonus cards from the result and keeps only birds satisfying every selected bonus predicate; otherwise appends matching bonus cards.
4. Applies the remaining attribute filters in sequence — habitat first, then the card-type toggles, which are deliberately two passes because the rulings view needs the set between them (see below).
5. Prepends matching rulings when `query.stats.rulings` is on.
6. If the result is empty and the text query matched nothing at all (no bird or ruling text,
   and no bonus card text — which is only searched when no bonus card is selected,
   so with one selected a query matching only bonus-card text counts as matching nothing),
   shows the closest card *names* instead and sets `state.suggestionsFor` to the query,
   which `DisplayComponent` turns into a "No card matches … Showing the closest names instead." note.
   Steps 3–5 are `narrowResults`,
   run again over those guesses so a guess is never a card the filters exclude:
   the 60 closest names are filtered,
   then cut to 6,
   so filtering out the very closest does not leave the page empty.
7. If there is still nothing — no card text matched and no name was close — reads the query as a sentence (`cheap wetland birds that tuck cards`),
   applies the phrases it knows as filters on top of the panel's,
   sends the rest to the text search,
   and sets `state.understood` to how it was read,
   which the chips under the search box show.
   See "Reading a search as a sentence" below.
8. Recomputes `displayedStats` and re-paginates.

Step 6 is in [src/app/store/name-suggest.ts](src/app/store/name-suggest.ts):
edit distance over every run of words in each card's name in the current language and its English name,
not FlexSearch (0.6 has no edit distance; its phonetic encoders reached 25–53% on the typo set).
Because it only runs when the result would otherwise be empty,
it cannot change what a working query returns,
and `typo-search.spec.ts` holds it to that:
101 control queries must return exactly what they returned before suggestions existed (`typo-search.controls.json`,
a frozen snapshot — never regenerate it to make the spec pass;
when a change of a card's text moves one,
because the index is of words,
that one entry is changed by hand in the commit that changes the text,
and the file's note says so;
one entry was changed with the index,
`fr:œuf`,
when `œ` became a letter to it),
and the hit rate on 1152 generated misspellings (`typo-search.fixture.json`, from `scripts/search/typo-fixture.mjs`) must not fall.
An exact name match (an English name on a translated site) is shown without the note.

Pagination is manual: `SLICE_WINDOW = 18`.
Results are split into `displayedCards` (rendered) and `displayedCardsHidden` (rest);
`ngx-infinite-scroll` in [src/app/display/display.component.ts](src/app/display/display.component.ts) dispatches `scroll` to move the next 18 across,
and `scrollDisabled` flips true when the hidden list empties.
**The list listens for a scroll only while it has cards it does not show.**
`applySearch` sets `scrollDisabled` by the same rule as `scroll` does, so a result that fits the first page, an empty one among them, is not armed.
`search` used to arm whatever it found, and the list then listened for a scroll with nothing to take.
**One arrival at the page's end is one page of cards, in every window.**
The library takes a page when it hears a scroll within its distance of the list's end,
once for each height the list has had,
and it hears a scroll the browser makes by itself like one a visitor makes.
A browser holds a page still by the first thing in view when something above it changes its height (its scroll anchor), and the list's next cards are such a change for everything under the list.
In a window no taller than the footer nothing but the footer is in view at the page's end.
There the browser moved the page down with the footer when the cards came, to its end again, and the list went on by itself until it held every card.
So nothing under the list is what the browser keeps its place by: `app-display ~ *` in `app.component.scss` is `overflow-anchor: none`.
The page then stays where it stood when the cards come,
as it does in a taller window,
where the list's own box is in view and is the anchor (its tiles are no anchor, for a reload's sake: `display.component.scss`).
The new cards are where the footer was and the footer is under them.
In a window lower than the footer the first of the new cards begin above the window's top, by what the footer is taller than the window.
**What it costs**: while nothing but the footer is in view and the page is not at its end, the page no longer follows a change of height above the footer.
The one such change that was found, the cookie question leaving the search form, went with the question.
With the page at its end, or with part of the list in view, nothing differs, and a phone turned on its side ends where it ended.
**Whatever the shell's template puts under the list is covered by that rule; a thing put under the list in another way needs the same.**
`e2e/list-end.spec.ts` holds both points.

Step 1 goes through a lazy wrapper.
`birdCardsSearch`/`bonusCardsSearch` in [src/app/store/cards-search.ts](src/app/store/cards-search.ts) no longer return a FlexSearch index — they return an object with a `search` method that builds one on first use,
because `initialState` is a module-level const and constructing the bird index is 24–43 ms of synchronous work (747 cards,
three fields,
`Power text` at `resolution: 9` doing nearly all of it) that used to run before Angular bootstrapped,
for a first view that consults no index at all.
Two details make it work:

- **The empty-query short-circuit is the point, not the laziness.**
  `SearchComponent`'s constructor dispatches `search` with an empty query immediately, and the reducer runs that through both indexes, so deferring alone would have bought nothing.
  FlexSearch answers `[]` for a falsy query on every field of both indexes, so the wrapper answers `[]` itself — the same answer, not an approximation.
- **That startup empty query is also the warm-up cue.**
  It schedules construction via `requestIdleCallback`, or a 1 s `setTimeout` where that doesn't exist (Safari before 17.4).
  Without warming the first keystroke costs 48–82 ms; with it, 8–10 ms, the same as when the index was built at load.

Measured in headless Chrome at 1400×1000, first card in the DOM went 199–206 ms → 159–171 ms with no change to FCP.
A language change replaces both wrappers with cold ones, and because `setLanguage`/`resetLanguage` re-run the stored query through them, an empty query re-arms the idle warm-up there too.

### The index reads the letters of every script

`searchWords` in [src/app/store/cards-search.ts](src/app/store/cards-search.ts) is the one reading of a text,
for the index and for the query:
small letters,
one form for each letter (NFKC: a letter and its mark as the one letter they make, a full-width digit as the digit),
the Latin letters without their accents (`removeDiacritics`, as before),
and a space wherever something stands that is neither a letter,
a mark nor a digit of any script.
The index used to cut a text at `/\W+/`, which knows the letters a to z and no others.
A Japanese name was found only when it was typed whole, as an exact name, and a part of a name or a word of a Japanese text was not found at all.
A Ukrainian word did worse:
the table of accents had the Cyrillic `о` among the forms of the Latin `o` (since a commit of January 2021, "Add о̄ to searchable character map"),
every other Cyrillic letter was a gap,
and so a word with an `о` in it was searched as the letter `o`.
`чорновола` listed 692 of the 707 birds, 38 of the 40 hummingbirds and 60 of the 61 bonus cards on the Ukrainian site, and 625 to 699 birds in every other language.
The table has the pair `о̄` (U+043E U+0304) now, which is how one card's French name is written, and not the letter alone.

- **The tokenizers and their scores are FlexSearch's own, as they were**: `full` for a name (every part of a word) and `reverse` for a text (the start and the end of a word).
  What changed is the reading before them (`encode`) and that the words are cut at the spaces of that reading (`split: ' '`).
  A tokenizer of the site's own cannot give the library's scores,
  because the library scores what such a function hands it as whole words:
  tried for the texts,
  it changed the cards of three of the twenty-five English queries that `cards-search.spec.ts` holds and the order of three more.
  **English has to find the same cards in the same order**, and that spec, `typo-search.spec.ts` and `sentence-search.eval.spec.ts` hold it there.
- **A text is found by the end of a word only where the word stands early in it**, in every language, as it always was in English.
  FlexSearch scores the end of a word lower than its start, lower the later the word stands, keeps the first score a card has for a string and leaves out what scores under the field's threshold.
  So `eaver` finds Baya Weaver by its name, and `ucked` finds four of the eight English texts that have a word with that end.
  The same rule can lose the start of a word: letters that a text first has as the end of a word that stands late are not noted again as the start of a later word.
  In the cards as they are that shows for a query of one letter,
  and for one English query of two (`en`):
  on the Ukrainian site `з` lists 202 of the 209 cards that have it in a name or at the start of a word of a text,
  and on the English site `t` lists 774 of 776,
  as it did before the index read other scripts.
- **A mark is left out where people leave it out when they type, and kept where it is part of the letter.**
  Left out:
  the marks that belong to no one script (the accents,
  the stress mark that some Ukrainian names are printed with,
  the vowel points Arabic shares with other scripts) and the points and signs of Hebrew and Arabic.
  Kept: the marks of every other script, the vowel signs and tone marks of Thai, Devanagari and Bengali among them, without which a word is another word.
  Greek loses its accents, and its final sigma is the sigma, because a word in capitals has neither.
  `й` and `ї` are letters of their own, and NFKC makes one character of each before the marks are looked at.
  The apostrophe inside a word is a gap however it is typed: the cards write `'` or `’`, and the apostrophe that Unicode has as a letter (U+02BC) is read as those where a word is typed with it.
- **A script that is written without spaces is indexed in pairs of letters.**
  A sentence in Japanese, Chinese or Thai is one run of letters, of which `reverse` would hold the two ends.
  So a text's run is handed to the index as every pair of neighbouring letters (`searchPieces`),
  the query is cut the same way,
  and a query longer than a pair is then held to the text itself (in `lazyIndex`),
  because the pairs of a query need not stand together in a text that has them all.
  Pairs were the cheapest of what was tried: triples and every part of a run find the same cards and take more memory.
  **The pairs of a run are given from its end to its start.**
  Given from the start,
  a letter that was first seen as the end of a pair late in a text scored under the threshold,
  and was then not found as the start of the next pair either:
  three characters that 57 Japanese texts have found 53 of them.
  A name is indexed whole, in every script.
- **A text of plain letters takes a short way.**
  A text of nothing but the plain Latin letters,
  the digits and the signs of a keyboard has no accent to lose and no other form,
  so `searchWords` does not send it through the table of accents:
  its reading is its small letters with a space for every run of anything else.
  That is 2320 of the 2377 filled fields that the index reads of the English cards.
  Reading the names and the power text of every English bird once took 3.0 ms that way,
  against 25.9 ms the long way and 24.7 ms as the index read them before it knew other scripts (Node, on a busy machine).
  `cards-search.spec.ts` holds the two ways to one reading.
- **Not done.**
  `œ` is a letter and is not `oe`, so `oeuf` does not find `œuf`.
  Hiragana and katakana are not read as each other, and neither are the forms of the Arabic alef.
  The sentence reader (`sentence-search.ts`) still leaves out every mark of every script, which makes another word of a Thai or a Hindi word; no language of the site is written in such a script.
  The name suggestions and the daily puzzle's guess box fold a name with `removeDiacritics` alone, as before.

### Reading a search as a sentence

The text search wants every typed word in one card, so `cheap wetland birds that tuck cards` found nothing: no card says `cheap`.
[src/app/store/sentence-search.ts](src/app/store/sentence-search.ts) reads such a query as the phrases it knows — a habitat,
an expansion,
a nest type,
a food and a food cost,
a comparison on wingspan,
points or eggs,
a power colour,
predators and flocking birds,
hummingbirds,
a beak direction,
the Fan Art Pack — and the words left over.
It is a vocabulary table and a few patterns for numbers: plain functions, no model, no network, no dependency (17.3 kB minified, 6.8 kB gzipped on its own).
`searchSentence` in the reducer turns a reading into a result.
The Fan Art Pack's phrase is one it knows only while the site has that filter (see "The Fan Art Pack"): while the filter is hidden, `fan art` is two words for the text search like any others.

- **It only ever fills a page that was empty.**
  The order in `applySearch` is the text search, then the closest names for the whole query, then the sentence, and each runs only when the one before found nothing.
  So a query that shows cards today shows exactly those cards, and gets no chips.
  The price is that a query with a coincidental text hit is not read:
  `wetland` alone still shows the 28 cards whose text says wetland,
  not the wetland birds,
  and `grassland only` and `star nest birds` are answered by the text search too.
  Reading those would change what a working query returns, which this feature was told not to do.
- **The filter panel always wins, and is never written to.**
  A sentence does not move a control and does not touch `state.query`, which stays the query as the form dispatched it.
  `narrowQuery` applies the phrases *on top of* the panel's state for that one search,
  so the result is the intersection:
  a panel set to forest and bowl nests keeps both through `cheap birds that tuck` (three birds) and shows its own 171 cards again once the sentence is deleted.
  A phrase cannot switch on an expansion or a card type the panel has switched off,
  and a phrase the panel contradicts (the panel excludes wetland, the sentence asks for it) gives an empty page with the chips still showing why.
  Three things a sentence can ask for have no control in the panel — not a predator, not flocking, has or lacks a power — and go to `narrowResults` as its `keep` argument.
- **Removing a chip turns its words back into text.**
  `SearchQuery.asText` lists the phrases the player removed; the reader leaves their words to the text search, kept exactly as typed.
  It takes a removed phrase out *after* the sentence is read,
  not before:
  read first,
  `not oceania or european` is two negated chips,
  and removing the one that carries the `not` leaves the other negated.
  A phrase typed twice is one chip, because removal goes by the phrase's words.
  `stillTyped` drops an entry as soon as its words leave the box, and Reset or clearing the box empties the list, so a removed chip cannot haunt a later search.
- **In the address a sentence is the search text, and a removed chip is `plain`.**
  The view in the address (see "View in the address") writes `query.main` as `find`,
  as it was typed,
  and nothing for the filters a sentence was read as,
  because a sentence sets no control:
  `?find=cheap%20wetland%20birds%20that%20tuck%20cards`.
  A link therefore opens the same reading for whoever follows it, and panel filters in the same link narrow it as they do on screen.
  `asText` is the one field the sentence search adds to `SearchQuery`,
  and its place in the address is `plain`,
  a list after `find` (`&plain=wetland,not%20oceania`);
  without it a reload or a link brought every removed chip back.
  It is read only beside a `find` that still holds its words (`stillTyped`), so a `plain` on its own, or one left in a link whose text was edited, is ignored.
  Removing a chip is a Back step of its own.
  When typing takes a removed chip's words out of the box the form forgets the chip in the same change,
  and `ViewAddressService.show` counts that as the typing it is,
  or each such letter added a history entry.
  **`plain` is words of the visitor's search**, so it is one of `VIEW_PARAMS`.
  A misspelt name alone (`?find=ospray`) is still answered by the name guess,
  and `images` alone,
  the word that used to draw the pack select,
  finds no card and names no filter:
  neither is read as a sentence,
  from a link either.
- **A card's name beats the vocabulary.**
  `Forest Owlet`, `White Stork` and `Fish Crow` are made of filter words.
  `nameIndex` holds every run of two or more words of a bird's name that has a telling word in it (longer than three letters and not grammar) and that neither starts nor ends on grammar or a word of one or two letters,
  and a run the query contains is kept as text.
  Without the telling-word rule `of the` (Andean Cock-of-the-Rock) was a card name; without the rule about the ends `and white` (Black-and-White Warbler) was, and `pink and white powers` showed nothing.
  A whole name counts however it starts.
  A run made only of filter words and grammar is not a name either: `giant fish eaters` are big birds that eat fish, though `giant fish` is two words of Giant Fish Owl.
  A bonus card's name counts only whole, or `a large bird` would be one.
- **A negation holds for its list, and only for a bare one.**
  `not oceania or european`,
  `without bowl or cavity nests`,
  `no fish, rodents or seeds` and `neither fish nor rodents` leave out every item:
  a negated phrase passes its `not` to the next phrase of the same kind when only `and`,
  `or` or a comma stands between them,
  with at most an article (`a`, `an`, `the`, `any`, `their`) or the noun (`birds`, `cards`, `ones`).
  Read the other way, the page showed exactly the cards that were to be left out.
  Every other word ends its reach (`carries`),
  because the next item then says for itself how it is meant:
  `with`,
  a verb or `that` (`without a bowl nest and with a cavity nest`, `don't eat fish and eat rodents`; carried across those, the page showed the birds *without* the thing that was asked for),
  a preposition said again after `and` or a comma (`not in the forest and in the wetland` wants the wetland),
  and any word that is not filler at all (`not oceania but european`).
  After `or` a repeated preposition stays in the list: `not from oceania or from europe` leaves out both.
  Nor does a negation pass to another kind of thing (`not forest or bowl nests` wants bowl nests).
  `FILLER` is the list a negation is looked for *across* to find its own item (`don't eat fish`),
  and `sentence-search.spec.ts` tries every word of it between two items of every kind,
  so a word added there has to be sorted into articles,
  prepositions or the words that end a list.
  A negated comparison is turned round (`not under 30cm` is 30 cm or more);
  a negated exact number,
  range or size word (`not worth 5 points`, `not cheap`) has no control in the panel and is named under `Not used`,
  negation and all,
  when the sentence has a filter or a card name beside it (`forest birds not worth 5 points`).
  Typed alone it is not read and the page stays empty.
- **A range is one phrase.**
  `between 50 and 75 cm`, `50-75cm`, `50 to 75 cm` and `from 2 to 3 eggs` all set the panel's range with both ends included; the tokenizer turns a dash between two digits into `to`.
  Read as two numbers, `wingspan 50-75cm` asked for 50 cm and 75 cm at once and showed the twelve `*` birds.
  The unit may be written on both numbers or on the first alone (`between 30cm and 50cm`, `2 eggs to 4 eggs`, `30cm-50cm`, `30cm to 50`):
  the tokenizer turns a dash after a number's unit into `to` as well,
  and the spec tries every unit of `UNITS` in twenty spellings.
  Two different units are two numbers (`5 points to 7 eggs`), and so are two numbers joined by a bare `and` (`30cm and 50cm`): `and` makes a range only after `between`.
- **`ground` is the ground nest only in a list of nests** (`ground or cavity nests`, `bowl, ground or star nests`).
  Alone it is in too many power texts.
- **A text of more than 100 words is not read**, and a run of words is tried as a card name only up to the length of the longest name.
  Before both, every run of the typed words was tried, which is cubic: a pasted page of 800 words froze the tab for ten seconds.
  Now 100 words are read in under a millisecond and searched in about 8 ms (Node, warm), and 800 words cost what they cost before the feature.
  A number stuck to its unit counts as two words.
- **Leftover words are tried stem first.**
  For each word:
  the stem (`owls` → `owl`; the search matches the start of a word, so the stem finds what the word finds and its other forms),
  then the word as typed,
  then the cards' own word for it (`SYNONYMS`: `store` → `cache`, `migrate` → `move`).
  The first text that finds cards wins, so a rewrite is never used where the plain words work.
  A word that has a rewrite of its own skips the stem, because `stored` stems to `stor` and finds the storks.
  After that:
  a misspelled name among filters (`wetland ospray`, whole words only — `hunt` is not the start of Bunting),
  then several kinds of bird at once (`herons egrets` shows both),
  and only then,
  and only when there is a phrase or a card name to stand on,
  the words no card has are set aside and named in the note under the chips (`Not used: …`).
  A negation the search cannot honour (`that don't lay eggs`) is named there with the words under it instead of being searched as if it were not negated,
  and so is a lone leftover character (`cheap wetland birds 7`),
  which is too short to search for.
  With nothing to stand on — `that don't lay eggs` typed alone — the sentence is not read and the page stays empty, as before.
- **The `*` wingspans.**
  Twelve flightless birds are printed with `*` for a wingspan.
  They pass every wingspan comparison, in the sentence because it sets the panel's own range and the panel passes them.
  Any other place that judges a wingspan has to agree with that, including the truth labels the evaluation uses.
- **Other languages get the site's own labels and nothing else.**
  The English vocabulary is read in every language.
  On top of it `sentenceReader` takes the `Other` sheet's translations:
  the five power titles (`1x zwischen deinen Zügen` is the pink power),
  and whatever a translator writes for a chip label,
  which is then also what the search box understands in that language.
  There is no hand-written vocabulary for another language.
  Of the 50 translated power titles across the ten languages that have them, typed alone 29 are read as the colour and 21 already find cards as text, so the gate above leaves them alone.

`state.understood` is `{ chips, text, either, unused }`.
[UnderstoodComponent](src/app/search/understood/understood.component.ts) renders it:
one real `button` per phrase,
named by an `aria-label` (`Filter understood: Wetland. Remove.`; built from visually hidden text instead, the name came out as `Wetland . Remove.`),
44px tall below 600px or on a coarse pointer,
removable with a click,
Enter,
Space,
Delete or Backspace,
and a `role="status"` line that says what was understood.
After a removal `SearchComponent` moves the focus to the chip that took its place,
or to the search box when it was the last — unless a finger removed it (the chip reports a `pointerdown` of type `touch` before the click),
because a phone opens its keyboard for a focused text box,
over the result the tap was made to see.
A click from the keyboard or a screen reader has no press before it and gets the focus move.

The chips sit in `.search-area`, a wrapper around the expansion panel.
From 850px up the room the panel used to keep below it as a margin (`--room-below`, 300px, or 100px with the filter panel open) is the chips' own `min-height`,
so the first row of cards does not move when chips appear,
and chips that need more than the room push the cards down.
They were positioned absolutely into the margin before, and the third row covered the cards.
**The foot of that room is the links'**:
the link to the daily puzzle,
and before it the link to the rules question page while the site has that page,
in one row (`.list-links`; see "The rules question page" and "The daily puzzle").
`app.component.scss` pulls that row up into the room by 52px, a link's 36px and the 16px under it, while the form's row shows nothing.
**While the row shows anything the links are not pulled up: they follow the form, and so the chips, in the flow**, 12px under it.
Nothing is kept free for the links then, so chips and links cannot lie on each other however many lines either takes.
The shell's stylesheet cannot see into the form,
so the form says on itself whether its row shows anything,
with the class `with-chips` (`showsRow()` in `understood.component.ts` is the one answer, for the row and for the form).
`--room-foot`, 64px, is what the shell tells the form of the links: the 52px they are pulled up by and those 12px.
It is not the height of their row.
The row's least height is the room less that foot whether it shows anything or not, and an empty row has the foot as padding, which is what the links are pulled up into.
A least height that changed when the first chip appeared would slide over 225 ms, as it does with the panel.
So the cards start where they did when chips appear:
under the closed panel a row can be 236px tall before anything moves,
and under the open panel,
where the room is 100px,
one row of chips (52px) already pushes the links and the cards down,
by 16px.
Before the puzzle's link came the one link was pulled up whatever the row showed, into a foot the row kept free under its chips; that rested on the foot being as tall as what was pulled into it.
Below 850px the row is in the flow and pushes the links and the cards down.
`e2e/chips-and-links.spec.ts` holds the chips,
and the links to places of their own at twelve widths from 320 to 1440px,
on a first visit,
with nothing typed,
one chip,
six chips,
a "Not used" note and sixteen chips:
none lies over another,
each link takes a press at its middle,
at the middle of each edge and at the corners of its shape,
nothing lies over the corners of its box,
and the list starts below all of them;
from 850px the links and the first card are where they were before the chips appeared,
also,
while the row has two links,
with the links made to stand one under the other.
They live in their own component because their styles took `search.component.scss` past the 6 kB at which the build warns about a component stylesheet.
The row's own box is styled there too, as `:host` rules of `understood.component.scss`: its least height and the foot it keeps free.
They were in the form's stylesheet until the form gained the rules of the "Bird display" select's field and the build warned about it again.
The form's stylesheet keeps how tall the room is (`--room-below`); a rule for the row that has to know the form's state says so with `:host-context()`.

A chip is at most as wide as the row and a long word in a label or a note breaks (`overflow-wrap: anywhere`), so nothing reaches out of the row sideways either.
`e2e/chips-first-visit.spec.ts` types sentences on a first visit at six sizes from 850×800 to 1440×900 and at 390×844,
and asks what a click at the middle and at the cross of every chip,
and at the middle of every note would hit;
it also holds the first link under the form and the first card where they were before the chips appeared,
and the link under the row,
taking its own presses,
with sixteen chips too.
`e2e/sentence-search.spec.ts` holds the row, the link and the list one under the other, with the panel closed and open, at the two usual sizes and at 900px wide.
`e2e/panel-slides.spec.ts` opens and closes the filters on a first visit,
at the three wide sizes and on the German site at 1000×800,
and reads where the list starts and where the panel ends in every frame:
the list never goes against the panel,
the room under the panel stays between what it was and what it comes to,
and the list ends where it began.

`sentence-search.eval.spec.ts` measures all of this through the reducer on the 398 queries of `sentence-search.fixture.json`,
each with the cards that answer it by grade,
against `sentence-search.controls.json`,
the result every query gave before the feature (frozen: never regenerate it to make the spec pass). nDCG@10 on the 228 queries of the experiment the feature came from went 0.321 → 0.681,
and the queries with nothing relevant in the first ten from 143 to 55;
the table per query type is in the spec's header,
and the floors below it are those figures rounded down.
The last 42 queries (set `followup`) were written for the readings above that were wrong at first — negated lists and where they end,
ranges,
names made of filter words — and are held to showing exactly the birds that fit.
It also holds the 117 queries that showed cards before, and the 101 control queries of the name suggestions, to exactly what they returned.
**Every query in the fixture was written by a language model, none by a player**, so the figures say how the search does on what models think players type.
The fixture's truth labels for power sentences came from model passes over the power texts and their generator is not in the repository; the fixture is the record.

What it does not do:
a sentence about what a power does is still a text search for its words (0.367 on 42 such queries),
a vague wish (`good early game birds`) is not understood,
and German and French sentences are no better than before (0.339 → 0.360 on 30).
`forest or wetland birds` shows the birds of both habitats,
not of either,
and `fish or rodent eaters` the birds that eat both:
the panel has no "either" for a habitat or a food,
and a sentence only sets what the panel has.
For nests and power colours `or` is an alternative, as in the panel.
A negated list is carried over the nouns `birds`, `cards` and `ones` only: `no fish eaters or rodent eaters` asks for rodent eaters.
And a filler word that is not in the stop list (`part`, `go`, `goes`, `found`, `placed`, `played`) is searched as text when no negation reaches across it,
so `birds that are part of oceania` looks for `part` and finds nothing.

### Why the language handlers re-run the search

Four bonus cards — Anatomist,
Cartographer,
Historian,
Photographer — match on the bird's *name*,
so the flag is per-language data:
every `i18n/*.json` carries its own `Anatomist`/`Cartographer`/`Historian`/`Photographer` value per bird,
and `translateBirds` overwrites the English one (absent means the bird stops qualifying).
A language change therefore changes *which birds match a bonus filter*, and a text query means something different against the translated index.

Both handlers used to translate the previous result set card by card,
so an active bonus filter kept listing whichever birds qualified in the language you came from (issue #38, and the abandoned PR #44 against a 2022 tree).
They now build the translated card arrays and indexes and hand them to `applySearch` with `{ ...state.query, expansion: action.expansion }` — the action's expansion wins so the `ROOT_EFFECTS_INIT` path,
which reads it from the cookies,
still applies.
That is what `AppState.query` exists for.
Consequences worth knowing:

- `state.query` starts as `UNFILTERED_QUERY`,
  deliberately more permissive than the search form's own defaults (open ranges instead of 0–6 eggs,
  0–9 points,
  0–500 wingspan,
  0–3 food) so it can never drift out of step with the form and start excluding cards.
  It is only ever the starting value: `SearchComponent`'s constructor dispatches the real form state synchronously during bootstrap, which strictly precedes the effect's HTTP response.
- Results now follow the query into the new language, so a text search for `Osprey` no longer matches anything in the German index when you switch, rather than freezing the English match set.
  (Osprey still shows — as Fischadler — because the name suggestions of step 6 know English names in every language and an exact one is shown without the note; the text search itself goes empty.)
  That is deliberate — the old set was already inconsistent with the search box and changed silently on the next keystroke.
- `resetLanguage` no longer re-sorts, because it restores the module-level English arrays, which are already in English order.
  Card order after it therefore matches a fresh English load exactly (hummingbirds after the birds rather than merged in among them).

### The rulings view

Issue #46: the rules of the game the detail dialogs show per card, searchable from the ruling end.
The gavel toggle (off by default, in the search form's right-hand column) adds them to the result list; nothing else about the search changes.

[src/app/store/rulings.ts](src/app/store/rulings.ts) inverts the corpus.
Cards carry their rulings (`rulings` written about that card, `additionalRulings` fanned out by `general_map.py`),
and each of the 58 general rulings therefore repeats on many cards:
grouping them back gives **57 distinct rulings out of 2028 attachments**.
Details that bite:

- **Only the general rulings are in it.**
  The 411 card-specific ones are already on their card,
  in its detail dialog,
  which is where a player looking that bird up will find them;
  in a flat list they buried the 57 rules a rulings view exists to answer.
  So the corpus is `additionalRulings` only — `card.rulings` is deliberately not read here — and every ruling card therefore has a `name`.

- The corpus is built from the cards, so it reads whatever `card-data.ts` resolved — see the data-pipeline section for why a bird stores a row index rather than the ruling.
- **A ruling is identified by id *and* text, never id alone.**
  Three ids (`20201003`, `20201116a`, `20210199a`) carry more than one general row (two, two and three),
  and `20201116a`'s two rows have *identical* text under two headings — so the corpus has 57 rulings for 58 rows,
  and that one's headings are joined (`End of Round Reference / Game end`) instead of one silently winning.
  Headings are not unique either: eleven of them cover between two and four rulings, which is what the corpus is sorted by (then by the first card each reaches).
- **Six general rulings reach no card** (goal-tile scoring, end-of-round order).
  They become ruling cards with `cards: []`, immune to every set filter, narrowable only by text.
- **Not in `AppState`.**
  `rulingCorpus` memoizes on the bird array's identity in a `WeakMap`.
  Building is ~1.4 ms warm but ~9.5 ms on a cold JIT — the same order as the bird index `cards-search.ts` goes to some length to defer — and `initialState` is evaluated during initial script evaluation,
  so a view that is off by default would otherwise be paid for by every session.
  Keying on the array means `setLanguage` rebuilds for free and `resetLanguage` lands back on the English corpus it already had.
- **Inclusion is a union, not a filter**: a ruling shows if its own text/heading matches the query *or* it is attached to a card that survived.
  So typing a bird name surfaces its rulings and typing rule words surfaces the rulings, without the player having to know which they did.
- **Two different card sets.**
  Membership is judged against the result *before* the card-type toggles, so switching birds/bonuses/hummingbirds all off gives a rulings-only view rather than nothing.
  Each ruling's own "applies to" list is narrowed only by expansion/promo,
  so a ruling covering 63 birds still says so instead of listing the one bird you typed — but an Americas ruling disappears with Americas unchecked.
- Rulings are **prepended**.
  With ~800 cards, appending would put them 45 scroll pages down.

`RulingCardComponent` renders each as a full-width panel (`grid-column: 1 / -1`) above the card grid rather than in a 28:43 tile, and opens no dialog — there is no `/ruling/:id` route.
Headings go through `IconizePipe` like the body, because some of them are written in icons.

`app.reducer.spec.ts` pins `TOTAL_RULINGS = 57`, the joined name, and the 6 card-less ones.
Those numbers move whenever `rulings.tsv` or a general predicate changes, exactly like `rulings.spec.ts`'s per-ruling counts — update both in the same commit and say why.

### The rules question page

**The site has no rules question page today: `RULES_PAGE` in [src/app/store/rules-page.ts](src/app/store/rules-page.ts) is `false`.**
The rules search is taken off the front page until it is better.
**Set that line to `true` and the page is back as this section describes it; nothing else of the site or of its tests has to change.**
One sentence is then to be put right by hand, because it says what the line says today: the first line of this section.
The flag stands in front of the page's four doors.
Three ask it through `rulesPage()`, and the page tool reads the line:

- **The link above the list** (`hasRulesPage` in `AppComponent`, an `@if` around `<app-ruling-finder-link>` in `app.component.html`).
  Without the page no element is drawn and no room is kept: the puzzle's link has the row `.list-links` alone, and the row's rules are what they were.
  From 589px the puzzle's link stands in the middle of the page (at 1280 and at 900px wide 162.6px further left than beside the other link), and the cards start where they started.
  On a phone the row is one row of 48px where it was two, and the cards start 48px higher.
  Those were measured at 1280×800, 900×800 and 390×844, on a first visit and after the answer, on a build of the commit before the flag and on one with it.
  The link's component is also the one thing that opens the page, so without the link nothing does.
- **What the app takes for the page's address** (`isRulingsUrl()` in `store/router.ts`, which says no of every address while the site has no page).
  The dialog,
  the question kept in the address (`ViewAddressService`),
  the count's word for the page and the scroll position kept behind the page each go by that answer,
  so none of them has a line about the flag.
- **The route** (`app-routing.module.ts`): the page's route has `canMatch: [rulesPage]`, and the route after it turns the same path to the list.
  So `/rulings`, with a question or without, shows the list.
  The router writes the list's address over the entry that held the old one, on a load and on Back or Forward alike, so no entry holds the old address and Back leads to where the visitor came from.
  A question in the address goes with it,
  because a question is written on the page's own entries only,
  and anything else the address holds stays,
  as on any address of the list:
  `/rulings?ask=…&find=heron` becomes `/?find=heron`.
  The address is turned in the table of routes and not where the dialog was opened: there the address would already have been read, counted and written for a page the site does not have.
- **The page's file and its line of the sitemap** (`tools/card-pages/card-pages.mjs`; see "A real page for every card").
  The generator reads the flag's line from the app's file, so the line stands once, and stops the build where it cannot read it.
  Without the page `rulings.html` is the list's page under that name and the sitemap does not list the address.

**Nothing of the page is taken away for it**:
its code and the search behind it,
the route's name,
the rows of the translators' sheets and the word a view of the page is counted under are all still there.
Nothing on the site leads to the page meanwhile: no link of any page, no shortcut of the installed app and no line of the sitemap.
It is not a setting: no address, cookie, stored value or typed word changes it, and `test/rules-page.test.mjs` holds the file to reading nothing.
**Tests follow the flag in two ways**, as they follow the flag of the Fan Art Pack filter (see "The Fan Art Pack").
A Karma spec sets the state it is about with `tryRulesPage()`, which nothing but a spec calls, and `src/app/rules-page.spec.ts` holds every door both ways.
A browser test imports the constant and runs the tests of the state the build has.
`e2e/rules-page.spec.ts` holds the site without the page;
the page's own tests,
and the tests of other files that open the page,
are skipped while the flag is off,
so CI,
whose one build is the site as the line has it,
runs them only once the flag is set.
As after any deploy, a visitor whose service worker has the site gets the page of the version before until the worker has the new one, which here still has the link and the page.
That was tried on a local server,
with a build from before the flag and then a build with it at the same address:
the next two loads,
seconds apart,
were the old page,
where the old address opened the page with its question,
and the third load was the new one.
Through the new worker the old address with a question and a search shows the list at the list's own address with the search kept,
one entry added and Back leading where the visitor came from,
and without a connection it shows the list too.
**The rest of this section describes the page as it is with the flag set.**

`/rulings`: a question typed in plain words, and under it the rulings the site holds that come closest to it, best first.
Not the rulings view above.
That one adds rulings to the card search's result by the search's own text matching; this one ranks every ruling against a sentence and shows nothing else.
**Nothing on it is written by the app**: a result is a ruling's stored text, the cards it is filed under (links to `/card/<id>`) and its source as the card dialogs link it.
That stored text is the site's summary of an answer,
which the page's introduction says ("each in this site's summary") and the note beside each result says of that result (see "The note beside a ruling").
An offline experiment on the publisher's FAQ threads settled that before any of this was built: no generated answer on the site, a search that shows existing rulings, yes.

[src/app/store/ruling-finder.ts](src/app/store/ruling-finder.ts) is the search:

- **468 documents, indexed in the browser.**
  The 411 rulings written about named cards (`card.rulings`,
  grouped by id and text because a row can be filed under up to nine cards;
  this is the half `rulings.ts` deliberately leaves out) and the 57 general ones from `buildRulingCards`.
  Nothing is shipped for it and nothing is built at startup:
  the rulings are collected when the page is first opened (its introduction names their number),
  and the index is built in idle time once the page is open (`warm()`, by `requestIdleCallback` or a 1 s `setTimeout`, as `cards-search.ts` warms the card index),
  or by the first question if that comes sooner.
  Both are memoized on the bird array like `rulingCorpus`.
  With the CPU slowed four times the first letter typed takes 26–59 ms to the next frame when the index was warmed, and 78–123 ms when the letter had to build it (seven loads at each of the two sizes).
- **Okapi BM25 (k1 1.2, b 0.75) over a ruling's words and its cards' English names, plus a boost for a named card.**
  `namedIn` finds card names in the question,
  in English and in the language in use;
  case,
  hyphens,
  apostrophes,
  diacritics and a plural are ignored,
  and "Bird Feeder" is the bonus card only beside the word "bonus".
  **A card named in the language in use is read as its English name**:
  the translated name's words leave the question and the English ones take their place,
  so `Kolkrabe` finds exactly what `Common Raven` finds (the rulings are English, and without this the name was recognised and its rulings then dropped for sharing no word with the question).
  Names and words keep the letters of every script, so a Ukrainian or Japanese name is a name too; when only `a-z` counted, a Ukrainian name with one Latin letter in it was the name `a`.
  A translated name made only of words the rulings themselves use is not a name (German `Star`, the Common Starling; Dutch `Keep`, the Brambling),
  unless they are words of the card's own English name (`Rosella`).
  A ruling written about a named card gets `NAMED_BOOST`; a general ruling on that card's page gets `NAMED_GENERAL_BOOST` if it already shares a word.
  The fixture cannot show what this is for,
  because its questions are short;
  `ruling-finder.spec.ts` therefore asks three long tellings about each of the 284 cards that have rulings,
  where the boost is the difference between 281,
  281 and 247 cards whose own ruling comes first and 163,
  153 and 65.
- **The same page in every language.**
  Two rulings with the same score are ordered by id and text,
  not by their place in the corpus:
  the corpus follows the cards,
  which every language sorts by its own names,
  and a shared link has to show the same rulings whatever the reader's language.
  `ruling-finder.spec.ts` asks every fixture question in all eleven languages and requires the English page, and asks about each of the 284 cards by its translated name.
- **Tried and left out**,
  each because it moved at most two of 154 forum questions:
  counting card names twice,
  a list of player synonyms,
  folding near-identical rulings into one,
  other values of k1 and b.
  Adding the cards' power text made the fixture worse.
  A fuller stemmer (`cache`/`cached`, `bonus`/`bonuses`) put the ruling first for three more of the 154 and one fixture question out of the first ten.
  Do not add one of these back without measuring it.
- **A named card brings its page.**
  412 of the 808 cards have no ruling written about them,
  only general ones,
  and a general ruling does not hold the names of the cards it reaches (it reaches up to 315) and is boosted for a named card only when it already shares a word.
  Asked about by name alone, such a card had a ruling from its page among the results for 8 of the 412.
  So `search` also returns `cardPages`:
  for each card the question names (the first `CARD_PAGE_LIMIT`),
  when none of the shown rulings is on its page,
  that page as the card's dialog lists it,
  `rulings` then `additionalRulings`.
  The page shows it after the results, under "Your question names … Its page has … rulings:", or says the page has none.
  It is a list, not a judgement: nothing is ranked or called close for it, and the results by wording stay what they were.
  Giving every general ruling of a named card the boost instead was not done, because it would have called a ruling close for sharing nothing with the question but the card.
  `ruling-finder.spec.ts` asks about every one of the 412 three ways and requires one or the other, never both: a ruling of the card's page among the results, or the page.
- **"Close" is a share of words, never "answers".**
  `coverage` is the share of the question's words a ruling holds, `ruleCoverage` the share of the ruling's words the question holds, both weighted by rarity.
  A ruling is close at 0.7 of the first or 0.45 of the second.
  The page is close when one of its first three rulings is; it then shows those three and any further close one among the first ten.
  Otherwise it says that no ruling is close and shows at most three as "the nearest by wording".
  Neither page shows a ruling whose shares are both under 0.2:
  the second and third of a close page can share one word with the question,
  and under "the closest rulings" they read as if they had something to say.
  At 0.65 two of the fixture's unanswerable questions turn close.
- **The known hole is pinned, not hidden.**
  A ruling can hold every word of a question and be about something else; the fixture's three `limits` are such questions, and the spec asserts the page calls them close.
  The line above the results ("not an answer to your question") is the answer to that, which is why it must stay.
- **The fixture is written for the spec**: `ruling-finder.fixture.json`, 70 questions each with the ruling that settles it, 21 that no ruling settles, 3 limits.
  Its hit rates (first for 61, first three for 68, first ten for all 70; none of the 21 close) are floors in the spec.
  Add to it only questions you wrote:
  the forum threads the rulings came from are other people's comments,
  and a question copied from one would also be a test the ruling passes by sharing its source's wording.

[src/app/ruling-finder/](src/app/ruling-finder/) is the page:

- **A dialog over the list, driven by the address alone.**
  `RulingFinderLinkComponent` (the link under the search panel) keeps the dialog open exactly while the router's address is `/rulings`, with the question the address asks.
  A click on the link, a shared link, Back and Forward are therefore one path, and closing the dialog is navigating to `/`.
- **The question is `?ask=`, and `ViewAddressService` keeps it, not the router.**
  The page hands it over with `ask()` 400 ms after the typing rests (Safari allows 100 history changes in 30 seconds), and it is written in place of the entry that is there.
  It is not part of the view, but it is one of `VIEW_PARAMS`, so the router never sees it (`ViewUrlStrategy`; see "View in the address").
  Not `q`: that is the first name Google's tag reads from the address bar as a site search.
  **Do not navigate with the router to change the question.**
  The router writes this page's address when the page is opened and never with a question to lose:
  a card that was opened from a result is left by a step back to the entry that holds the question (see "Leaving a card").
  It used to be closed by a navigation to `/rulings`, without the question, which `RulingFinderLinkComponent` then put back.
  Back or Forward between two entries of the page with different questions is no move to the router; `ViewAddressService.questionMoved` says it.
- **The CDK's `Dialog`, not `MatDialog`.**
  `DisplayComponent` calls `MatDialog.closeAll()` whenever the address stops naming a card, which would close this one too.
  `MatDialog` is built on the CDK service, so the focus trap, Escape, the backdrop and the return of focus are the same.
  The pane is sized in `styles.scss`,
  by `.cdk-overlay-pane.ruling-finder-panel`:
  with the one class the CDK's own `max-height: 100%`,
  injected later,
  won,
  and a long page ran off the bottom of a screen that cannot scroll (see "Putting the Material 9 look back" for the cascade rule).
  It hangs from the top because its height changes at every letter and a centred pane would move the box.
- **The two dialogs must not overlap in time.**
  The block scroll strategy pins the page only if nobody has; a second dialog opened over a first pins nothing, and the page is free once the first closes.
  So the link component subscribes in its constructor, which is before `DisplayComponent` subscribes in `ngOnInit`: on the way to a card the question's dialog is gone before the card's opens.
  On the way Back it waits for `Dialog.afterAllClosed`.
  `e2e/rules-question.spec.ts` checks the page is pinned on both sides.
- **The rulings follow the letters; what the page says about them waits until the typing rests.**
  A half-typed word is a word no ruling holds,
  so judged at every letter the line above the results went from "the closest rulings" to "no ruling is close" and back eight times while one question was typed,
  each time with the other bar and each time told to a screen reader (`role="status"`).
  The line,
  its bar and the dashed "only the nearest" look are now about `rested`,
  the question as it stood when `rest()` last ran:
  `REST_DELAY` (400 ms) after the last letter,
  the same timer that writes the address,
  and at once on Enter,
  on leaving the box,
  on a touch of the results,
  on an example and on a question from the address.
  While a letter is newer than that the line has the class `waiting`: out of sight by `opacity`, with its words kept, so nothing is announced.
  `e2e/rules-question.spec.ts` types a question letter by letter and requires every change of the sentence and of the bar to come 350 ms or more after a letter.
- **The line's place has one height whatever the line says, so nothing under it moves when the typing rests.**
  A press on a result is a rest, and the page draws what the rest changed in the next frame, while the press is still held.
  The line used to take the room of its words:
  none before a question's first rest,
  which then moved the results down by the whole line (58px at 1280x800, 100px at 390x844, 121px at 320px wide),
  and a line of text more or less (21px) at a later rest whose sentence was longer or shorter than the one before.
  A result pressed within 0.4 s of the last letter was therefore gone from under the pointer before the press ended:
  with a mouse nothing opened,
  and a finger opened what had come under it,
  which was another card,
  a ruling's source in a new tab,
  or nothing.
  Now `.finder-line` is a grid of one cell that holds the line and,
  out of sight,
  every line the page can say (`EVERY_LINE` in the component, drawn as `.finder-room`: `visibility: hidden`, `aria-hidden`),
  so the browser makes the cell as tall as the tallest of them at the width in use:
  58px at 768,
  1280 and 1920px wide,
  100px at 390px,
  121px at 320px.
  No height is written anywhere, so a wider or narrower dialog, or another font, needs nothing.
  A line shorter than its place stands in the middle of it (`align-content: center`;
  a browser from before early 2024 does not know that for a paragraph and leaves the words at the top of the same place,
  which was not tried in one).
  The place is there from the first letter in the box (`.held`),
  while the line itself is still out of sight,
  and is given up at once when the box is emptied:
  the line keeps its last words until the empty box has rested,
  and with their room kept the examples moved up at that rest,
  from under a press on one of them.
  **A sentence the line can say has to come from `lineFor()` and be one of `EVERY_LINE`**,
  or the place is not tall enough for it and the results move again when it is said;
  `ruling-finder.component.spec.ts` asks every question of the fixture word by word and fails on a line that is not among them,
  and holds the hidden lines to the letters and the box of the line itself.
  What the room costs: a page whose line is shorter than the tallest begins lower than it did.
  At 390x844 the first ruling of a question no ruling is close to is 21px lower and the page of a named card 42px lower;
  at 1280x800 only the page of a named card moved,
  by 21px;
  a page of close rulings is where it was at both sizes (pages of three, five and ten were measured).
  And while a question's first words are typed the rulings are already where they will stand, 100px lower at 390x844 than they used to be until the rest.
  `e2e/rules-question.spec.ts` presses a result straight after the last letter with a press that is held 60 ms,
  a mouse at 1280x800 and a finger at 390x844,
  on a question that has not rested,
  on one that rested on its first two words and on one that rested before its last word,
  and checks on the way back that the link is where it was pressed.
  It holds the page's clock for that, so that the press comes before the 400 ms are over however slow the machine is: a press that comes after them is no rest, and shows nothing.
  A second test looks at the page at every change and every frame while questions are typed,
  rested and emptied,
  at 320,
  390,
  768,
  1280 and 1920px wide,
  and requires one place each for the first ruling of a list,
  for where the results begin and for the examples.
  The touch is the one Chromium emulates: none of this was tried on a phone, or in another browser (Safari may place a tap differently).
- **The address is brought up to date when the box is left** (`blur`), and when the results are touched (`pointerdown`: a phone can leave the cursor in the box when a link is tapped).
  A result followed inside the 400 ms would otherwise leave the old address behind it, and that entry is where Back and closing the card return to.
- **The reader's place survives a card.**
  The dialog is closed for the card and built again on the way back.
  When the address takes it away,
  `RulingFinderLinkComponent` asks it for its `place()` (how far down the results, which card link had the focus, which card lists were open) and hands that back when the same question returns,
  as the list keeps its scroll position and gives the focus back to the tile.
  Closed by the person, or opened on another question, it starts at the top.
- **Leaving a card goes back to where it was opened from.**
  A card that was opened from a result is left by a step back in the history (see "Leaving a card"),
  so its cross,
  Escape,
  a click beside the sheet and Back all return to the entry of the question,
  with the question in its address and the reader's place as it was,
  and the list is one press further,
  by the question's own Close.
  No entry is added, so Back from the question does not lead to the card that was just left.
  The bar of the card's page says nothing of where it leads: it has one cross on every card.
  A card that is loaded anew is still a card that was opened on the site, because the mark that says so is the history entry's own: its cross leads to the question.
  A card opened from a result in a tab of its own has nothing behind it, and its cross puts the list in its place.
- **Its words are rows of the translation sheets; the rulings are searched in English.**
  The page's own texts go through the lookup like every text of the site (see "Internationalization"),
  each a whole sentence with its places:
  `The {count} closest rulings, best match first.`,
  and `Your question names {card}. Its page has {count} rulings:` with the card's link as the part `card`.
  What the page says about a question (`outcome`, `caveat`, a card page's `line`) is therefore a text and what fills it,
  not a finished string,
  and the template hands both to `appWords` or `appSentence`.
  Until a language has a row the text is English and says so.
  The rulings are English in the card data, and the search ranks those English texts in every language.
  A result is drawn through `RulingTexts` like every ruling:
  in a language that has a translation of it,
  which none has yet,
  it is shown in that language,
  and otherwise it says that it is English (see "The translation memory, and the files built from it").
  The three example questions are questions to those rulings and are asked as written,
  so they stay English in every language (they are in `NOT_WORDS` of `test/interface-words.test.mjs`, by name),
  and the hint under the field says to ask in English.
  The card links carry the names of the language in use, marked where a name is the English one, and the search knows a card by both names.
- **The link costs a line on a phone.**
  Below 850px it is a 48px row between the search panel and the cards.
  It shares its row with the link to the daily puzzle (`.list-links` in `app.component.html`, see "The daily puzzle"):
  the two are side by side from 589px,
  and below that the puzzle's link is a second row under it.
  From 850px the row sits in the foot of the space the search panel keeps free,
  and the cards start where they always did:
  `app-search + .list-links` in `app.component.scss` pulls the row up by a link's own height and the margin under it,
  and only while the form's row of chips shows nothing:
  while that row shows anything the links follow the form in the flow,
  so that chips and links cannot lie on each other (the form says so with `with-chips`; see "Reading a search as a sentence").
  `e2e/rules-question.spec.ts` checks at 1280,
  900 and 390px that the link stands between the search panel and the cards on a first visit,
  and that a press at the middle and just inside each end of the link and of every control of the page the link opens lands on that control.

### The note beside a ruling

A ruling's text is not the answer the publisher gave: it is the site's summary of it, and since the rulings pipeline most of those summaries were drafted with a language model.
So every ruling, in every place the site shows one, has a small mark after its source, and the mark shows a box that says so, with the original one press away.
[src/app/ruling-note/](src/app/ruling-note/) is the one part for all of them.

- **Four places show a ruling,
  and each hands it to `app-ruling-note`**:
  the `#rule` template of a bird's page,
  the bonus card's dialog,
  the list's panel (`RulingCardComponent`) and the rules question page.
  **A new place that shows a ruling's text puts the note beside it**, after the source, and gets a spec like the four places have: every ruling it can show, one note, that ruling handed to it.
- **What it says is true of the row it stands on.**
  Of every ruling: "This text is the site's summary of the ruling."
  Then at most one sentence about a language model, where a record shows it: "It was drafted with a language model."
  (`Ruling.modelDrafted`) of a ruling that came with the rulings pipeline, "It was edited with a language model."
  (`Ruling.modelEdited`) of one that stood in the file before the pipeline and whose words a model has changed since.
  Then the source:
  "The original:" and a link named after the source's site (`rulingSite()`, the names `RulingSourcePipe` speaks) where the source is an address,
  "Source:" and the document's name where it is one.
  On 6 Dec 2026 `rulings.tsv` had 590 rows; 400 said "drafted", 61 "edited" and 129 neither, 582 had an address and 8 a document's name.
  The words are `NOTE_WORDS` in `ruling-note-words.ts`,
  rows of the `Other` sheet (`scripts/rulings/add-strings.py` adds them),
  read through `words()` because a card's page can be drawn before its language file is there.
  None of the rows the note brought is translated.
  `Source`,
  the word before a document's name,
  is an older row that the plates' credit reads too and that eight languages have translated,
  so in German such a note says "Quelle: Oceania Expansion rulebook" under an English sentence.
  **That the texts older than the pipeline are the site's own wording is not something the repository shows**:
  the file arrived whole,
  139 rows,
  in one commit of 1 October 2020,
  and no file names their writer.
- **The two flags are a record, not a guess.**
  [scripts/rulings/drafted.py](scripts/rulings/drafted.py) says of each row of `rulings.tsv` whether a file of that folder shows that a model worded its text as it is,
  on one of three grounds:
  `proposal` (the text is an accepted proposal's in `proposals.json`, or the row has the id and a card of one),
  `curation` (the text is an entry of that card's applied plan in `curation.json` that `curate.py` rewrote or merged) and `commit` (`model-edits.json` lists the row with the commit that first held its present text and the model that commit names as co-author).
  **A ground does not say that the ruling began with a model.**
  `curate.py` marks an entry as rewritten when all it did was put the card's name in the place of "this bird",
  and a commit that names a model can hold a ruling that stood for years with one word changed.
  The note said "drafted" of 62 such rows at first.
  So which sentence a row with a ground gets goes by `before-pipeline.json`,
  the record of the file in the last commit before the first one that names a model (186 rows under 75 ruling ids, each text as a hash of its words):
  "drafted" where the row's ruling id is not in that file,
  "edited" where the id is there and the row's words are not,
  and neither where the words are the old file's (one row differs from its old text by a space at its end).
  It goes by the id and not by the id and the card,
  because a ruling can be filed anew:
  five rows carry the id of a ruling that the old file had as a general one or under a card's name spelt another way.
  It does not see a ruling of the old file whose place on its card a ruling with a new id has taken.
  Two rows are such,
  and both say "drafted":
  `20230910` on Yellowhammer,
  a model's sentence into which an applied plan of `curation.json` merged the old `20191204` with one clause of its text,
  and `20191201` on Northern Bobwhite,
  a model's sentence that took the place of the old `20191203a` in the commit that published it.
  On 6 Dec 2026 those were the only two rows of the old file whose id no longer stood on their card.
  `test/ruling-notes.test.mjs` fails on the next ruling of the old file that an applied plan merges into a new id,
  so that its row is looked at;
  a row that a commit replaces outright,
  as one did Northern Bobwhite's,
  is seen by no test.
  "Edited" says that a model changed the words and not by how much: by one name or by most of the text.
  The notebook imports the script and writes the two fields:
  `true` on a card's own ruling where one holds and nothing otherwise,
  `true` or `false` for each on every row of `general.json`;
  no ruling has both.
  **A row without a ground gets neither sentence,
  and that says nothing about who wrote it**:
  the texts that stood in the file before the pipeline (30 August 2026) and stand there unchanged have no writer the repository names.
  The first two grounds follow the pipeline by themselves.
  The id and card half of the first cannot tell an edited proposal from a text that a person wrote later under a proposal's id and card; no row of the second kind is known.
  The third is a list of hashes of texts:
  a text that a person edits later no longer fits its record,
  loses the sentence,
  and `drafted.py --check` (which `test/ruling-notes.test.mjs` runs) fails until `drafted.py --record` has written the list again.
  `--record` is the one mode that reads git, and it needs the whole history; it writes both records.
  The old file never changes, so `test/ruling-notes.test.mjs` pins its record: the clone CI makes has no history to write it from.
  **After texts were changed in a commit that names a model as co-author, run it, then the notebook.**
  Rows that share an id and a text never disagree,
  which is what lets the list's panels and the rules question page,
  which show such a ruling once,
  carry the two fields over (`rulings.ts`, `ruling-finder.ts`; `ruling-notes.spec.ts`).
- **A source that is a document's name stays a name.**
  Eight rows cite "Oceania Expansion rulebook",
  "European Expansion" or "Card update pack.",
  and the repository holds no address for any of them,
  so the note shows the name without a link,
  as the places themselves do.
  `test/ruling-notes.test.mjs` knows those three and the four sites; a source of another kind fails there until someone has decided what the note shows for it.
- **The box is a `popover`** (`popover="manual"`),
  placed by the component in the window's coordinates:
  under the mark,
  over it where the window has no room below and has it above,
  and sideways never nearer than 8px to an edge.
  The rulings of a bird's page stand in columns inside a scroller that cuts off what reaches out of it, so a box laid out among them would be cut.
  In the document the box stays where it is written, after its button, which is what keeps Tab going from the mark to the link in the box inside a dialog that holds the focus.
  A browser without `popover` gets the same box by its class, fixed in the window (not tried in such a browser).
- **It shows on the mouse over it, on the keyboard's focus and on a press.**
  Only a mouse hovers: a finger's press reports a pointer too, and the click that follows opens the box.
  A press pins the box until the next press or a press anywhere else; the mouse and the focus only show it, and the mouse has `LEAVE_DELAY` (300 ms) to cross to the link.
  **The 300 ms are counted again whenever the mouse has come nearer to the box**, and run out when it rests or turns away.
  The box of a translated ruling's note can stand away from its mark,
  under the ruling's open English text:
  it stood 199 to 440px away on a bird's page at 1280x800,
  and closed before a mouse at 400px a second had crossed to it.
  (On that page as it is since the bird's plate has a column of its own there, the box stands 171 to 413px away.)
  **Escape closes the open box and stops there** (`stopPropagation`),
  because the dialog or the page behind closes on the same key;
  with the box closed the note listens for no key,
  so a second Escape closes the page.
  The key is heard on the document,
  in the capturing phase,
  for as long as the box is open,
  and not on the note alone:
  the box can be open while the focus is somewhere else (under the mouse, or after a press in a browser that does not give a pressed button the focus),
  and the dialogs listen on the document's body.
  Heard on the note alone, Escape closed the page behind an open note in those two cases.
  **The key is stopped and never cancelled** (no `preventDefault`):
  zone.js keeps one listener of the browser's for all the capturing key listeners of the document,
  the first of them is the CDK's and is passive,
  and a key cancelled from there is a console error on the built site,
  which the unit specs cannot see and every browser test fails on.
  When the focus was on the link it goes back to the mark, and `returning` keeps that from opening the box again.
- **Another ruling in its place closes it.**
  A bird's page is used again for the next card and its lists keep each place (`track $index`),
  so the note at one place then stands on another ruling,
  and the page gives the focus back to the control that had it.
  The note closes when its ruling is replaced by one of another id or text,
  and a focus that arrives before the visitor has pressed a key or a pointer opens nothing (`replaced`):
  before that,
  Back to another card opened the note of whatever ruling stood where the focus had been.
  The same ruling as a new object, as when a card's language file arrives, changes nothing.
- **The mark is 24px for a mouse and 44px for a finger, and takes no room of a line.**
  Below 600px or on a coarse pointer the button is 44 by 44px with negative margins, so a ruling's lines are as tall as without it.
  That box reaches 23px under its line,
  and where the next ruling begins close under it,
  into a control in that ruling's first line:
  by 8.8px into a card's link in a bonus card's dialog,
  where the rulings stand 10px apart,
  and by 1.5px on a bird's page (measured on 6 Dec 2026 at 390px wide: on 4 of the 33 bonus cards that have rulings and on 35 of the 663 birds' pages).
  The control is drawn later and takes the press, so the mark gives up that corner of its own area and takes nothing from the other.
  A link in the text of the mark's own ruling is drawn before the mark,
  and where the mark's box touches one the sliver is the mark's:
  0.2px deep for a finger and 0.6px for a mouse,
  in a bonus card's dialog.
  A mark never lies on its own source's control.
  In a bird's page and a bonus card's dialog the source's icon and the mark are in one `.marks` span that does not break,
  so the two go to the next line together when the text's last line has no room for both:
  that is the one way a ruling gets taller,
  by a whole line.
  The source's link is therefore no longer a child of `.ruling` itself, and `.marks` is a second `span` in it beside the text's; three selectors of older tests follow that.
  The icon is `info_outline` of the icon font (see "Fonts are files of the site" for how an icon is added).
- **For a screen reader** the mark is a button named "About this text" with `aria-expanded` and `aria-controls`,
  and it is described by the box's sentences (`aria-describedby`) whether the box is drawn or not;
  the box is a `role="note"` named by its title.
- **Of a ruling that is shown in translation the note says so.**
  It has one sentence more,
  after the sentences about the text and before the source:
  "It is shown here in a machine translation, which may be wrong.",
  "It is shown here in a translation by players (…)." with the name the language's rulings file gives,
  or "It is shown here in translation." where the file names nobody (`RulingTexts.writer()`).
  Under the source it has the button "Suggest a better translation" (see "The form for a better translation").
  The form is told the language, `ruling <id>`, the first words of the English text and the translation as it is read: a ruling's id can stand on several texts, so the id alone would not say which.
  The sentence is a row of the languages' words (`src/app/language-words.ts`) and not of `NOTE_WORDS`,
  so the template asks for it through `translationLine()` and `translationInEnglish()`:
  `test/ruling-notes.test.mjs` holds every `words()` of the template to the note's own table.
  A ruling that is shown in English, which is every ruling of the site today, has neither the sentence nor the button.
  Under such a ruling's text stands "English original" (see that section).
- **The box of a translated ruling's note lies over none of that ruling** (`around` of `NoteBox`, `ruled()` in the component).
  The mark stands at the end of the ruling's text and "English original" is the line under it.
  So a box under the mark lay over the button, and over the English text when that was open: on a phone the note had to be closed before the button could be pressed.
  The ruling is what its place holds from where it begins to the end of its "English original": its heading, its translation, its marks, and the English text when that is open.
  What a place lists after that, the cards a ruling applies to, is not the ruling.
  The box stands over what is above the ruling or under it: on the side its mark is nearer to where the window has the box's room there, and on the other side where it has it only there.
  Where it has it on neither,
  which a ruling with its English text open comes to on a phone,
  the box stands over the ruling's beginning and clear of "English original",
  above the mark as well where the window has that much room.
  Where the window has no room clear of "English original" at all,
  which a ruling with its English text open comes to near a page's bar and on a small phone,
  the box stands under the button,
  over the English text the button has opened:
  the button takes its press,
  and the ruling's translation and its mark are free.
  Only where the window has no room under the button either is the box at its mark, as it is on a ruling that is shown in English.
  A ruling that is shown in English has its note where it always was.
- **No box stands over the bar of a card's page** (`barOver()` in `note-box.ts`).
  A box is drawn over everything, the page's bar and its cross too, and over the cross it takes the press that was to leave the card.
  So where a bar stays over the page that the mark scrolls in,
  the room for a box begins at the bar's foot and not at the window's top:
  the box of a translated ruling's note stands over what is above its ruling only where that is under the bar.
  The bar is found as it is drawn: a child of what scrolls the mark that stays at its top.
  **A mark that the bar hides has no box**: none is shown for it, and an open box closes when the page is scrolled until its mark is under the bar.
  Until then the box goes with its mark, as it always did.
  Before,
  an open box went on with its mark over the bar and out of the window,
  on a ruling that is shown in English too,
  and the placing of a translated ruling's note could put the box over the bar by itself;
  on a phone the box then lay on the cross,
  which took no press.
  A place without such a bar (a bonus card's dialog, the list, the rules question page) is as it was: there an open box leaves the window with its mark.
  The note on a card's texts opens its box with the same code, so the same holds for it.
  **A mark that is brought into view keeps the bar's room free over itself** (`scroll-margin-top: 60px` on the mark of either note, on a card's page and nowhere else).
  A browser brings what takes the keyboard into view and stops as soon as it is inside what scrolls, and the top of that is under the bar.
  So a mark that Shift+Tab came up to stood under the bar,
  with the keyboard on it and no box:
  14 of the 62 marks that Shift+Tab stopped on up a bird's page at 1000×600,
  and the mark of a hummingbird's page that ends before the part about the bird,
  in a window from 1424px wide and 705 to 746px tall (measured on such a page with a plate; on one without, at 730 and 746px and not at 705px),
  where Tab comes to it from the links under the card.
  Such a page ends soon after those links, so the scroll for them stops at the page's end and leaves the mark half under the bar.
  A page that goes on with the part about the bird is tall enough for the browser to put the links in the window's middle.
  The mark is then wholly out of what scrolls, and the browser brings it back to the window's middle, or as near to it as the page goes, clear of the bar by itself.
  With the room such a mark stands 8px under the bar's foot and shows its box.
  The room is for what is brought into view and for nothing else:
  a press with a mouse or a finger on a mark near the bar moves nothing,
  no link leads to a mark,
  and a name of the row of the part about the bird,
  Back and Forward end where they ended (each measured on a build from before the room and on one with it).
  No other control of a card's page has such a room.
- **How the box opens and closes is `NoteBox`** ([src/app/note-box.ts](src/app/note-box.ts)).
  Everything this section says of the mouse,
  the focus,
  a press,
  Escape,
  another ruling in its place and the box's place was taken out of the component as it was,
  so that the note on a card's texts opens and closes the same way (see "The note on a card's texts that are not printed") and the site has one way of it.
- **Room for one more sentence.**
  What a place puts between the tags of `app-ruling-note` is drawn after the note's own sentences and before the source (`<ng-content>` in `.says`), as a `.line`.
  Nothing uses it: the sentence about a translation is the note's own, because every place that shows a ruling needs it.
- **Not the note's business**: the headings stay "Official rulings", and no ruling's text, order or source was changed for it.

### Card model and the CardType discriminator

Bird cards,
hummingbird cards,
and bonus cards live in the same arrays and are distinguished by a `CardType` field (`'Bird' | 'Hummingbird' | 'Bonus'`,
plus `'Ruling'` for the synthetic cards above) via the type guards in [src/app/store/app.interfaces.ts](src/app/store/app.interfaces.ts) (`isBirdCard`,
`isHummingbirdCard`,
`isBirdOrHummingbirdCard`,
`isBonusCard`).
Hummingbirds share the `BirdCard` interface but the notebook synthesizes their missing fields (0 VP, no nest, all three habitats, etc.).
`state.birdCards` is always birds **and** hummingbirds concatenated — most filter code must therefore branch on the guards rather than assuming a shape.

The reducer is full of `// @ts-ignore`: the JSON imports are typed structurally by `resolveJsonModule` and don't line up with the hand-written interfaces.
Match the existing style rather than trying to fix the typing wholesale.

### Card IDs are positional and load-bearing

The Python pipeline assigns `id` from *sorted row position* (`master.index + 2`, hummingbirds `index + 20`).
Those ids are used as:

- URL segments (`/card/:id`)
- keys in every `src/assets/data/i18n/*.json` file (`birds`, `bonuses`, `goals` are keyed by id string)
- card art filenames (`src/assets/cards/birds/<id>.webp`, and the packs)
- keys in `bonusSearchMap` (bonus ids 1000–1060)
- FlexSearch document ids

So **inserting a bird into `wingspan-card-list.xlsx` shifts ids of later birds** and silently desynchronizes translations, artwork, and links.
Regenerating data means checking all of those.

### Bonus card predicates

[src/app/store/bonus-search-map.ts](src/app/store/bonus-search-map.ts) maps each bonus card id to a `BonusMatch(isPercentage, callbackfn)`.
`callbackfn` decides whether a bird qualifies; `isPercentage` says whether the card shows a "% of cards" figure.
`dynamicPercentage(birds, expansion)` recomputes each bonus card's `%` against only the *currently enabled expansions*,
so bonus cards are re-mapped through it wherever they're emitted (search, language change, and the `selectCard` router selector).
Adding a bonus card requires a new entry here — cards without one will throw on filter.

### Internationalization

Runtime translation, not Angular i18n.
There is no compile-time locale build.

- **The languages are one list,
  [i18n/languages.json](i18n/languages.json)**:
  `code`,
  the language's own `name` (what the picker prints),
  its `english` name,
  its `dir`,
  for two of them `formerly`,
  its `state`,
  and where there is one its `edition`,
  its `read` and its `offer` (see "The language picker" and "A first visit's language, and what is kept of a choice").
  [src/app/store/languages.ts](src/app/store/languages.ts) reads it, and the picker, the address and the cookie go through that file; nothing else in `src/app` may hold a list of codes.
  A language's code names everything of it:
  `i18n/<code>.xlsx`,
  `i18n/tm/<code>.jsonl`,
  `assets/data/i18n/<code>.json`,
  `assets/data/species/<code>.json`,
  `?lang=<code>`,
  the `language` cookie,
  and the locale its cards are sorted by.
  So it has to be the code browsers know the language by.
  Danish was `dk` and Japanese `jp` until they took `da` and `ja`:
  `dk` and `jp` name countries,
  no browser has a language under them,
  and `localeCompare` sorted both lists by the browser's own language (in Danish, `Æ Ø Å` among `A` and `O` instead of after `Z`).
  **The old codes are read for ever and never written**:
  `languageCode()` turns `dk` and `jp` into `da` and `ja` wherever a visitor may bring one,
  which is a link (`?lang=jp`) and a cookie (`language=dk`, which lasts 180 days from the visitor's last choice),
  and takes a word that names no language as none.
  `test/languages.test.mjs` holds the files to the list in both directions, every code to being one `Intl` has a language for, and the two old codes to staying readable.
  Adding a language is a line in the list, the three files, the memory that `npm run i18n` makes of the workbook, its flag, and nothing in the app.
  The flag is `src/assets/icons/i18n/<code>.webp`, which the picker draws (see "The language picker").
- **A renamed file starts again in the service worker.**
  The worker carries a file from one version of the site to the next under its own address only,
  so the version that renamed `dk.json` and `jp.json` had neither language kept,
  for a visitor who had read the site in Danish for years as well.
  With a connection that costs nothing: the first visit after the rename is still the old page with the old file, and the next one fetches the new file.
  Without a connection on that next visit the visitor got English.
  So when a language file cannot be fetched, `AppEffects` looks in the worker's store for the file under the language's former code (`formerCodes()`) and shows that.
  The worker has that file for one more visit only: the next time it starts it deletes what the version before had kept, and a browser stops a worker that has nothing to do.
  So the file that was found is also put into a store of the site's own (`wingsearch:language-files`; the worker deletes only the stores named with its own prefix) under today's name.
  A later visit without a connection is shown that copy, and the copy is dropped when the file itself arrives, because a copy grows old and a language file is keyed by the cards' ids.
  Measured with a build from before the rename and one from after it at the same address, with the worker stopped between the visits.
  One case is left as it is:
  a visitor who picks Danish or Japanese for the first time on the old page,
  in the one visit before the new page takes over,
  stays in English until the next load (the old page asks for a file the site no longer has).
  **Renaming any file under `assets/` that a visit needs offline has the same cost.**
- `AppEffects` ([src/app/store/app.effects.ts](src/app/store/app.effects.ts)) reacts to `ROOT_EFFECTS_INIT` and `changeLanguage`,
  reads the `language` cookie,
  HTTP-fetches `assets/data/i18n/<lang>.json`,
  and dispatches `[App] Set language`.
- `setLanguage` in the reducer merges translated fields over the English card (blank cells fall through to English via the `englishBirdCardsMap`/`englishBonusCardsMap` lookups),
  **re-sorts** cards with `localeCompare` for that locale,
  **rebuilds both FlexSearch indexes**,
  and **re-runs the stored query** (see "Why the language handlers re-run the search").
  `resetLanguage` restores the English arrays and re-runs the query too.
- **A bonus card's `VP` is its points line and `Note` its appendix entry.**
  The card draws `VP` where a card prints its points, and the dialog shows `Note` under "Appendix entry".
  The German sheet had the appendix entries of the Asia expansion's eleven bonus cards (ids 1039 to 1049) in `VP`, with `Note` empty.
  A German visitor got a paragraph in the place of the points, up to 415px out of the card at 1280px, no points, and the English entry under the heading.
  The entries are in `Note` now.
  Two of the eleven have the points line their German card prints,
  each read on a German card;
  the other nine have an empty `VP` and show the English line under their German name and condition,
  because a line that somebody made up is not a printed one.
  `test/de-asia-bonus-cards.test.mjs` holds the eleven to that and says where the two lines were read,
  and `scripts/transform/de-asia-bonus-cards.py` is how the workbook was changed (a workbook cannot be merged, so it is a script that can be run again).
  The bonus search reads `VP` and not `Note`, so a word that stands only in a card's appendix entry does not find the card.
- **A line whose numbers a script set to the English card's is on a record.**
  The German and the Lithuanian Photographer (id 1023) said 4 points for 4 to 5 birds and 7 for 6+ birds, where every printed card that was read pays 3 and 6 (see `test/data-corrections.test.mjs`).
  Each line had stood in the repository since the commit that brought the language's points lines (German in July 2023, Lithuanian in January 2025),
  when the English card said 3 and 7;
  the 4 was never the English number,
  and nothing in the repository says where it was read.
  Since 6 December 2026 both say 3 and 6, in the words the language's own cards use for such a line (those of Large Bird Specialist and Passerine Specialist, which score in the same bands).
  The numbers are the English card's, and no printed German or Lithuanian card was read.
  The Portuguese Photographer is the same kind of line and the first of them:
  it said 3 and 7 as the English card's row did,
  and was set to 3 and 6 in the commit that corrected that row to the printed cards,
  with no Portuguese card read.
  `i18n/aligned-with-english.json`,
  beside the workbooks,
  is the record of such lines:
  the language,
  the card,
  the field,
  the line as it was and as it is,
  the English line its numbers were taken from,
  the cards whose words it has,
  "aligned with English, no printed card read",
  and the date.
  `scripts/transform/align-with-english.py` writes exactly the record's lines into the workbooks,
  one cell each with every other part of the file kept,
  and can be run again on a newer `master`'s workbooks;
  it stops at a cell that somebody has changed since.
  `test/aligned-with-english.test.mjs` holds the record to the workbooks, the language files and the English cards.
  The site shows nothing of the record: a visitor gets the card with the line.
  **A line leaves the record on the day a printed card of its language is read.**
  Take its entry out of `i18n/aligned-with-english.json` and write where the line was read beside its key in `LINES` of that test, which fails until both are done.
  It passes once they are, whichever line it was and also when the record is empty after it.
  If the card prints another line,
  change the cell with a script,
  as that one changes it,
  never by hand,
  make the language file again,
  and give `test/data-corrections.test.mjs` the new line where it holds the old one.
  To align another line, add it to the record and to `LINES`, run the script and make the language files again.
- **Every text of the interface goes through the lookup**,
  which is `TranslatePipe` ([src/app/translate.pipe.ts](src/app/translate.pipe.ts)):
  the English text is the key,
  a row of the `Other` sheet,
  and a missing or blank row comes back in English.
  A template does not use it as a pipe:
  a pure pipe does not run again when the language file arrives (on a card's own address that is after the page is drawn),
  and it cannot say that what it shows is English.
  Three pipes are left,
  each because a data test holds its template to that form (`PIPES_AS_WRITTEN` in `test/interface-words.test.mjs` names them with their tests):
  the two parts of the first paragraph of the list of plate credits,
  and the label of the Fan Art Pack switch.
  The switch's label is drawn from a list of one that is tracked by what the lookup answers from (`wordsNow()` in `search.component.ts`),
  so the pipe is made again when the language's words arrive,
  and its element says `[appEnglish]`.
  A template says a text with one of the directives of [src/app/words.directive.ts](src/app/words.directive.ts):

  ```html
  <h2 appWords="Official rulings"></h2>                               <!-- the element's text -->
  <span class="label" appWords="Applies to" after=":"></span>         <!-- with what is no word, in the same run of text -->
  <img src="…" appAlt="Swift Start" appLabel="swift start indicator"> <!-- `alt` and `aria-label` -->
  <div appTip="Toggle birds with a specific nest type">               <!-- the tooltip (it is Material's) -->
  <span appSentence="Using {link|data} made by {name}" [fill]="{ name: 'TawnyFrogmouth' }">
    <ng-template appPart="link" let-words><a href="…">{{words}}</a></ng-template>
  </span>                                                             <!-- a sentence with parts in it -->
  ```

  `{name}` in a text is a place, filled from `[fill]` or with the `appPart` of that name; `{link|data}` is a part that shows words of the sentence, which are translated with it.
  A translation puts the places where its grammar wants them, which is why a sentence with a link or a picture in it is one row and not the words before and after.
  Where a binding needs a plain string (`[attr.aria-label]` on an element that has content of its own, a value of `[fill]`), the component has a `words('…')`.
  On a button that closes a dialog (`matDialogClose`) `appLabel` also hands the name to that directive's own `aria-label` input:
  Material writes the attribute there itself and takes off one that was put on any other way,
  which left both Close buttons without a name until the browser tests said so.
  Those two, the cross of a card's page and the cross of a bonus card's dialog, no longer close a dialog themselves (see "Leaving a card"), so no button of the site has both today.
  A text kept in a table in code is marked `phrase('…')` ([src/app/phrase.ts](src/app/phrase.ts)),
  which does nothing but name it for the test,
  and the template hands it over with `[appWords]="pack.display"`.
  A whole table of texts is marked with `satisfies Phrases`, from the same file, which says the same of every string in it.
  **The daily puzzle says its texts another way and marks them the same.**
  Its templates write `{{ w(words.heading) }}`,
  where `w` is the lookup with the places filled (`useWords()` in `src/app/daily/daily-translate.ts`),
  and the element that holds the text carries `[appEnglish]="w.english(words.heading)"`,
  which is true when the language has no row for it.
  The puzzle's components are standalone and import `WordsModule` (in `words.directive.ts`) for that directive.
  The test holds every `w()` of a template to the mark on its own element, over the same texts (see "The daily puzzle", Words).
  **The parts that came after the directives say their texts through a method of their component and are marked the same.**
  Their templates write `{{words('Fan art')}}`,
  or `{{ t('Not used') }}`,
  or a method that puts a line together (the "Fan art" part, the line about the pack card's beak, the note beside a ruling, the count's lines, the chips of a sentence),
  and their own specs and data tests read those templates as they are written.
  So the texts stay where they are and the element says whether its text is English: `[appEnglish]="english('Fan art')"`, with an `english()` on the component that asks the lookup's `inEnglish()`.
  Two of those templates are drawn by specs that do not know the directive (the pack card's beak, the chips), and say it with `[attr.lang]` and `[attr.dir]` from the component instead.
  A line the component puts together from several rows says for itself whether it is English,
  by the rules of the puzzle's lines:
  English by its own words whatever fills its places,
  neither where the language has one of its rows and lacks another,
  and English where a translation has lost a place and is not used.
  **Where a data test holds an element to its exact form,
  the component marks it once it is drawn** (`markEnglish()` of `words.directive.ts`, in `afterEveryRender`):
  the sentence that a bird has no fan art and the sentence of an artist's permission in the "Fan art" part,
  and the first paragraph of the list of plate credits.
  `MARKED_BY_THE_COMPONENT` in the test names the first two with the test that holds them, and the test fails if the component stops marking them.
  A text that one component hands to another through an input brings with it whether it is English:
  a card's name is handed to the bar of its page and to the sign of a page that waits as `name`,
  with `english` beside it (`englishOnly(card, 'Common name')`).
  The test does not follow a text through an input,
  so this is the one kind of place it cannot see;
  the bar's and the sign's are the ones that were found,
  by reading every interpolation of the templates that is no call of the lookup.
- **English shown inside another language says so.**
  Each of those directives marks its element `lang="en" dir="ltr"` when the language has no text for the row, and takes the mark off when it has; the English site gets neither attribute.
  A card's own text that the language file lacks is marked the same way:
  `setLanguage` notes on each card which texts the file had (`translated`),
  and the templates ask `[appEnglish]="englishOnly(card, 'Power text')"`.
  A ruling is English unless the language has a translation of it,
  which none has yet,
  and its element asks `[appEnglish]="rulingTexts.inEnglish(ruling.text)"` (see "The translation memory, and the files built from it").
  Three things cannot carry the mark and are said in English without it:
  a tooltip (Material draws it in a layer of its own that takes a class and nothing else, so it gets the class `words-in-english`, which holds it left to right),
  an `aria-label` on an element with content of its own (`lang` there would be the language of everything inside it),
  and the names the sliders read out.
  A fourth is drawn by a library as plain text: the two words under the wingspan slider, `min` and `max`, which stand in capitals.
  For those the capitals are made in the code (`wingspanOptions` in `search.component.ts`),
  by the rules of the language each word is in,
  and not by `text-transform`:
  the stylesheet's capitals follow the page's language,
  and on the Turkish site they set `min` as `MİN`.
- **The page says which language it is shown in.**
  `PageLanguage` ([src/app/page-language.ts](src/app/page-language.ts)), started with the app, sets `<html lang>` and `<html dir>` from `AppState.language`, and again whenever that changes.
  It is the language whose texts are on screen, not the one that was asked for: the page says `en` until a language's file has arrived, and goes on saying it when the file cannot be fetched.
  (The card pages the build writes say `en` in the file, as everything in them is English.)
  A change of direction is told to the CDK's `Directionality` as well, which reads `<html dir>` only once, when it is made, and by which Material lays out a dialog, a select's list and a tooltip.
  **No language of the site runs right to left,
  and nothing has been laid out or tried that way**:
  `dir` in `languages.json` is where such a language says so,
  and the stylesheets still say `left` and `right`.
  What the page's language changes on screen was measured in each of the eleven languages, on the first screen of the list and on a card's page: nothing, except in Turkish.
  A browser makes capitals by the rules of the language a text is said to be in,
  so a Turkish name set in capitals (`text-transform: uppercase`: the page's heading, the bar) is now `AMERİKAN` where it was `AMERIKAN`,
  and the cards' title face,
  which draws small letters as capitals and has Turkish forms of its own,
  now dots its `i`:
  before,
  `i` and `ı` looked the same on a card.
  **That is what the mark on English is for, beyond a screen reader**: a text without it is set by the page's language, and an English name in capitals on the Turkish site would read `KİNGFİSHER`.
  So a text that can be English inside another language and is shown without one of the directives needs `[appEnglish]`.
- **Adding a text**:
  say it with a directive,
  add its English as a row at the end of the `Other` sheet of `i18n/template.xlsx`,
  run `scripts/transform/sync-i18n-sheets.py` (which copies the row into every language's workbook;
  before that existed,
  ten of the eleven were nine rows behind the template and no translator had ever been shown them) and then `npm run i18n` (`scripts/transform/run.py language-to-json` runs the same two tools).
  `test/interface-words.test.mjs` reads every template and every file of code under `src/app` and fails on a text written any other way (between tags,
  in `alt`,
  `aria-label`,
  `title`,
  `placeholder` or `matTooltip`,
  quoted in an expression,
  `| translate`),
  on a word that a template joins to a value where a visitor is told it (`color + ' power'` in a name or a tooltip, or between the braces),
  on a text of a table of the code that a template shows without the lookup (`{{ words.failed }}`),
  on what a member of the component that asks the lookup answers,
  whatever the member is called,
  in an element that does not say whether it is English,
  on a text that has no row in one of the eleven language files,
  and on a translation that lost one of its text's places.
  Which members ask the lookup it reads from the component beside the template: a member that uses the field the lookup is injected into, or another such member.
  It holds such an element to saying something of its language, not to saying the right thing; the specs hold that.
  What may stay outside is in that file by name,
  each with its reason:
  people,
  fonts and sites,
  the daily puzzle's name and the site's own (`NAMES`),
  the few strings of the code that are not said to a visitor (`NOT_WORDS`: the list's tab title, a media query),
  three files that hold no text of the interface (`OUTSIDE_FILES`),
  a table whose texts reach the lookup through a variable (`TABLES_FROM_DATA`),
  and the pipes and the elements that another test holds to their form (`PIPES_AS_WRITTEN`, `MARKED_BY_THE_COMPONENT`).
  An entry that no longer fits anything fails.
  Its rule for code is a heuristic (a string of two words, or one given to a property called `label`, `display`, ...);
  it does not follow a text put together from pieces,
  so **write a text as one string,
  with `{places}` for what changes**.
  (One old key, `of cards`, contains a non-breaking space in the sheets; the lookup normalizes NBSP and friends to plain spaces, so don't "fix" the spreadsheet.)
- **One run of text stays one run.**
  A text that is followed by a colon or stands after an icon is written with `before`/`after` on `appWords`,
  not as a text node beside a `<span>`:
  the browser measures each run by itself and rounds each to 1/64 px,
  so two runs can be that much wider than one,
  which moved the last letter of the search field's floating label by a fraction of a pixel.
  For the same reason a bonus card's "(25% of cards)" and the note above a guessed result are put together in the component and marked with `[appEnglish]`:
  both are lines that are fitted or compared as one box.
- **A symbol's name is a text too.**
  `IconizePipe` writes each symbol's `alt` and `aria-label` (`forest`, `forest icon`) through the lookup: the symbol's own name is the row, and `{name} icon` the words round it.
  The pipe is therefore not pure (a card's untranslated text is the same string before and after the language file arrives);
  it remembers its last answer,
  so a view drawn again without a change costs a comparison.
  The English names are exactly the ones the site always wrote.
- **Everything reads one table.**
  A template says a text with a directive for each, and a list has one for every row; before the directives a template made a `translate` pipe for each.
  Each pipe used to build a table of its own from the language file:
  when it was made,
  and again at every language file that arrived for as long as the page was open,
  because a pipe stayed subscribed to the store after its template was gone.
  And it built the table by copying it once for every row of the file.
  The list of plate credits made a pipe for each of its rows.
  In German it took 3.3 to 4.3 s to appear where the English one took 0.1 s,
  and the next change of language after it took as long again (six takes each at 1280×800 and at 390×844, on a busy machine, 6 Dec 2026).
  `TranslatedWords` in `translate.pipe.ts` now holds the one table,
  in a signal,
  and beside it the code of the language its words are in:
  the table is built once for a language file,
  in one pass over its rows,
  and the lookup answers from it whoever asks:
  a directive,
  a component's `words()`,
  `IconizePipe`,
  or a `translate` pipe that a spec's template makes.
  It is provided in the root injector by its own decorator and reads the store there, so nothing in `app.module.ts` names it.
  `TranslatePipe` is provided in the root as well,
  so a component,
  a directive or a pipe can ask for the lookup wherever it is drawn,
  and a spec that draws a symbol or a ruling's source does not have to know that their names are looked up.
  **Nothing that says a text may build a table of its own**; `translate.pipe.spec.ts` counts how often the rows of a language file are read, and fails at the second time.
- The chip labels of the sentence search are `Other` rows too:
  the rows from `Filter understood` down,
  and thirteen rows further up that the daily puzzle reads as well (six foods, `no nest`, `no power` and the five sets).
  What a translator writes for one is also what the search box understands in that language — see "Reading a search as a sentence".
  A row stands in the sheet once, so each of the thirteen is one translation for both places: the puzzle's `fish` is the chip's and the search box's.
  `test/sentence-search-rows.test.mjs` reads the workbooks and the language files and fails on a key that stands twice in an `Other` sheet,
  which a sheet that got those words from two sides would have,
  and on a workbook or a language file that lacks one of the chips' rows.
  None of the chips' rows is translated in any language today.
- Card text embeds icon markers like `[forest]`, `[wetland]`, `[card]`; `IconizePipe` expands them into `<picture>` elements pointing at `assets/icons/png/<name>.webp`, with `dark`/`glow` variant maps.
  (The directory really is called `icons/png` and holds `.webp` files — see "The app serves WebP only" below.)
  Translators must preserve these markers — see [i18n/README.md](i18n/README.md) for the full icon table and sheet-by-sheet field docs.
  **The pipe draws whatever name is in the brackets**,
  so a misspelt marker (`[dice]` for `[die]`) is a broken picture on the card,
  and every other square bracket is printed as a letter:
  the two around anything that is not a marker (a translated name, a word with a capital or a space),
  and the one of a marker that lost its other bracket (`[die`, `[die)`).
  `test/i18n-markers.test.mjs` holds every text of the Birds,
  Bonuses and Other sheets of every language file to two rules:
  a marker names a file in `src/assets/icons/png`,
  and every other square bracket is one of a pair,
  of which a text has no more than the English text of the same field (the English appendix entries of some Asia birds print `[specified food type]`, and a translation may too).
  The full-width brackets a Japanese keyboard types count as brackets there.
  It holds the English card data to the first rule and to the pairs.
  A failure is corrected in the workbook and the JSON is made again.
  Texts that break the second rule and wait for their translators are pinned by name in the test's `KNOWN`; a pin whose text no longer has the fault fails, so it goes with the correction.
  The Goals sheet is left out,
  because the site reads no goal and those sheets name symbols that have no picture (`[duet-token]`, `[beak-left]`);
  the test fails once something under `src/app` reads goals,
  which is the day to settle those names.
  Whether a translation has the *same* symbols as its English text is not checked: a language may need a symbol twice where English names it once.
- `parameters` (from the i18n file, falling back to `src/assets/data/parameters.json`) are per-language feature flags,
  e.g. `Show bonus cards match symbols`,
  which appends `[anatomist]`-style icons to bird names.
  Read as a plain truthy value, so any non-empty cell turns it on; Spanish is the only language that does.
  The `Parameters` sheet went undocumented for translators until the field tables in `i18n/README.md` grew a section for it.
  One parameter is in no workbook:
  `Translated rulings`,
  which the builder of the language files writes for a language that has a rulings file (see "The translation memory, and the files built from it").

  That flag was also a live trap.
  In every workbook but two it was written as the *formula* `=FALSE()` (Spanish: `=TRUE()`),
  and openpyxl keeps a formula while discarding the value Excel cached for it — so any tool that opened one of these files and saved it would silently turn Spanish's icons off.
  `sync-i18n-sheets.py` resolves every formula to its cached value before saving, which is why the flag cells are now plain booleans.
  If you write your own tooling against these workbooks, load them with `data_only=True` or you will lose it again.

### The spreadsheets drift from the card ids, and nothing used to notice

The translation workbooks are keyed by card id and maintained by hand, so they do not follow when a regenerated `master.json` renumbers a bird.
That failure is completely silent: the file is valid, every id in it exists, and the app cheerfully shows one bird's translation under another bird's name.
It had been doing exactly that for five Oceania birds in all eleven languages for as long as Oceania has been in the app (`Kākāpō` sorts after `Korimako` in the card data and before it in the sheets).

Two things guard it now:

- [scripts/transform/sync-i18n-sheets.py](scripts/transform/sync-i18n-sheets.py) syncs the Birds and Bonuses sheets of every workbook against `src/assets/data`:
  it moves a row to the id whose card carries its English name,
  rewrites the identification columns from the data,
  adds a row for every card that has none and any column the sheet lacks,
  and never touches a translation.
  `Other` and `Parameters` have no counterpart in the data, so missing rows there are copied from the template.
  `--check` reports drift and exits non-zero; it is idempotent, so a second run is a clean no-op.
  Run it after regenerating card data.
  It is maintainer tooling — like everything in `scripts/`, it never runs in CI.
- `src/app/store/i18n.spec.ts` asserts, for all eleven committed language files, that the `English name` stored against each id is the name that id actually has in the card data.
  This is the one thing about these files that no other spec can catch, and it runs in CI, which the script does not.

`English name` is kept in the generated JSON (the builder writes no `Expansion` and no `Scientific name`) precisely so that check is possible, and so a diff of a generated language file is readable.
The importer of the workbooks (next section) is a third guard: it refuses a row that is named otherwise than the card with its id, and names the sync script.

The builder also leaves out rows with nothing translated in them.
Post-sync every sheet has all 747 cards,
and a row holding only the English name that identifies it is indistinguishable from no row at all — the merge skips nulls field by field — so shipping them cost ~850KB across the eleven files and changed nothing on screen.

### The translation memory, and the files built from it

A language's texts are in three files, and each of the last two is made from the one before:

```
i18n/<code>.xlsx  --import.mjs-->  i18n/tm/<code>.jsonl  --build.mjs-->  src/assets/data/i18n/<code>.json
```

`npm run i18n` runs both tools ([scripts/i18n/](scripts/i18n/)); they are plain Node with no package, make no request and call no model.
The memory has one line for every text, and a line says who wrote it: a printed edition (`official`), people (`community`) or a machine (`machine`).
That is what the memory is for: the workbooks can only hold printed text and the site's own labels, and a text from anywhere else has no place in them.
Today every line of the eleven memories is made from a workbook, and no language has a line by a machine.

- **The workbook stays the way in for printed text, and the memory follows it.**
  The importer makes a line of every cell that holds a text and puts those lines in the place of every line the memory had from a workbook (a line's `source` names the workbook it is from).
  So a text is changed in the workbook, and `npm run i18n` is run; a line of the memory that says it is from a workbook is never changed by hand.
  `test/i18n-files.test.mjs` reads every workbook again and fails, with the text, on a cell the memory does not have as it is typed and on such a line that is not what the workbook says.
  **A pull request that changes a workbook is therefore red until the tool was run and its two files are committed with the workbook**;
  before the memory,
  such a change was green and showed nothing on the site until somebody ran the notebook.
  A line that is not from a workbook is never changed by the importer; a text typed into the workbook takes the place of such a line that has its kind, its English text and its card.
  Where the workbook's text of a card is the plain line and a line from elsewhere is that card's own, the two are two lines and both stay in the memory; the builder then takes the printed one (below).
  `import.mjs --check` names a memory whose lines are the workbook's and whose file is not written as the tools write it (lines in another order, other line ends);
  `.gitattributes` pins the memories' line ends.
  Of a memory's first line the importer writes the language's file and the parameters of the workbook's last sheet, and keeps what else it says.
  So a memory that a translation run made elsewhere is brought in as it is: its first line can name the commit of the English the run was made against, and the importer gives it the rest.
- **A line is found by its kind, its English text and, where it has one, its card** (`ctx`, the card's English name; never an id, because ids are positions).
  A line without `ctx` is the text of every card that prints that English, and a card's own line is taken before it.
  The workbooks have English texts with more than one translation: two cards with the same power, typed in differently.
  The translation that stands on the most cards is the plain line (on a tie the one whose first card's English name sorts first), and every other card has a line of its own.
  `import.mjs --check` prints for each language how many lines its memory has, how many such texts on how many card fields, and how many lines of a card's own.
  Where a text was typed in for some of the cards that print it and not for the others, the plain line names the cards it was typed for (`on`).
  **The builder gives a card the texts that were typed in for it and no other**, so a card whose cell is empty stays English, as it was.
  `build.mjs --shared` gives a printed text to every card that prints its English and marks such a field `o`; that would change what today's languages show, and nothing runs it.
- **A built file says who wrote what is not printed, in a short form.**
  On an entry of `birds` or `bonuses`,
  `m` lists the fields a machine translated and `c` names the people for each field that is theirs (`"c": {"Common name": "Wikidata"}`);
  a row of `other` that a machine translated says `"m": true`.
  A field in none of them is the printed text of that card, and the labels of the site's own pages that the workbook's translators wrote carry no mark either.
  The few points lines whose numbers a script set to the English card's (`i18n/aligned-with-english.json`, see "Internationalization") are the exception:
  no printed card was read for them,
  a workbook has no place to say so,
  the importer makes `official` of such a cell like of any other,
  and the built file marks nothing on it.
  `setLanguage` carries a card's marks onto the card, and the note on a card's texts reads them (see "The note on a card's texts that are not printed"); the footer reads the `m` of the rows of `other`.
  **A machine's line never stands where a printed text or a text by people does**:
  the importer puts a workbook's text in its place,
  and the builder takes a person's line before a machine's whichever of the two is the card's own.
  **And a line by people never stands where a printed text was typed in for the card**, also where the person's line is the card's own and the printed text the plain line.
  So of the two lines a text of a card can have the builder takes,
  in this order:
  the printed text that was typed in for the card,
  a line by people,
  with `--shared` the printed text that was typed in for another card with the same English,
  a machine's line;
  and of two of one kind the card's own before the plain one.
  An `orphan` (a line whose English no card has any more) is never built, and neither is a machine's line of a text that `i18n/tm/<code>.english.jsonl` says stays English.
- **The language files are, byte for byte, what the notebook wrote.**
  The builder writes them as `simplejson` did (ASCII only, two spaces a level, no line end after the last brace),
  with the rows in the order of the language's own workbook,
  which is not the order of the ids:
  rows added later stand at a sheet's end.
  With no line by a machine or by other people in any memory, no file has a mark, and none changed when the builder took the notebook's place.
  `scripts/transform/language-to-json.ipynb` is kept as a door:
  it runs the two tools,
  so `scripts/transform/run.py language-to-json`,
  which every script that adds rows to the workbooks ends with,
  still makes the files again.
  It needs `node` now, and no Python package.
- **The files are committed, all three kinds.**
  A language file that is built and not committed would have to be built before anything that reads `src/assets/data/i18n`:
  the dev server,
  the Docker container (which mounts `src/` read-only),
  the Karma specs that import a language file as a module,
  the data tests that read them and the browser tests that read them from the source.
  Committed, they are a third copy, and the data test holds each to being what the builder makes; that is how the repository keeps every other generated file.
  What it costs is a larger diff when a language's texts change.
- **The reader of the workbooks is the repository's own** (`scripts/i18n/workbook.mjs`): a workbook is a zip of XML, and the tools read the cells with Node alone.
  A formula is read as the value the workbook kept for it, an empty text as an empty cell, and a Japanese sheet's reading aids are left out, as pandas did.
  One thing differs from pandas and matters to no cell today (the twelve workbooks were searched):
  a cell whose text is `NA`,
  `None`,
  `null` or another of pandas' words for nothing is that text,
  where pandas read it as empty.
- **After a merge**, a memory can hold the marks of a conflict, and the tools say so.
  Take one side's workbooks whole (a workbook cannot be merged) with that side's memories and language files, bring the other side's rows in with the script that adds them, and run `npm run i18n`.

**A language's texts of the part about the bird are a memory of their own as well**,
`i18n/tm/<code>.pages.jsonl`,
built into a file a bird that is not committed;
no language has one (see "The part's texts in a language").

**A language's rulings are a memory and a file of their own.**
The rulings are English in the card data.
`i18n/tm/<code>.rulings.jsonl` holds a language's translations of them (kinds `ruling`, `ruling.general` and `ruling.heading`), and the builder makes `src/assets/data/rulings/<code>.json` of it.
No language has one yet, so the folder is not there, and every ruling is shown in English as before.

- **The file holds translations by their English text**: `{"rulings": {"<English text>": {"t": "…", "m": true}}, "headings": {"<English heading>": {…}}}`, with `m` and `c` as in a language file.
  Not by a ruling's id:
  70 of the 360 ids stand on more than one text (a ruling that is filed under several cards, in each card's words),
  and a ruling whose English was edited must not be shown in a translation of what it used to say.
  So an edited ruling is shown in English until its line has followed,
  and so is every ruling whose text holds a link to a card after regenerated card data has shifted that card's id,
  because the link is part of the text.
  `test/i18n-files.test.mjs` holds the English rulings to a hash for that reason: whoever changes a ruling is told there what it does to the translations.
- **It is in a folder of its own**,
  because every `.json` beside the language files is read as a language file:
  by more than a dozen data tests,
  by `e2e/bird-side.spec.ts` and by `scripts/bird-art/form.mjs`.
- **It is asked for when a ruling is first drawn, and not before.**
  `RulingTexts` ([src/app/ruling-texts.service.ts](src/app/ruling-texts.service.ts)) is asked by the four places that draw a ruling,
  as they draw it:
  `rulingTexts.text(ruling.text)` for the text,
  `rulingTexts.heading(ruling.name)` for a general ruling's heading,
  and `inEnglish()` and `headingInEnglish()` for the mark (`[appEnglish]`).
  In a language that has a rulings file the first of those calls asks for `assets/data/rulings/<language>.json`,
  once for a language in a visit;
  the list,
  a search and a card's page without a ruling ask for nothing.
  Until the file is there every ruling is English and says so, and a place that was drawn before it arrived is drawn again, because what the service reads are signals.
  **A page is not held back for the file** (see "A bird's page"): a ruling that has a translation changes where it stands when the file arrives after the page is shown.
  A file that cannot be fetched leaves the rulings in English, marked, and a ruling drawn ten seconds or more later asks again.
  A heading that the list joined from two (`A / B`) is translated when both parts are.
- **A language says in its language file that it has a rulings file**:
  the parameter `Translated rulings`,
  which the builder writes when the rulings memory builds anything,
  and takes out again when it does not.
  The site asks for the rulings file of no other language, so in today's eleven no visit makes a request it did not make before.
- **A ruling is drawn as the markup it holds, and a link in it is followed** (`applink`, which `ApplinkDirective` also follows to another site).
  The element is drawn with `| safe`,
  and the site has no Content-Security-Policy,
  so what a translation may hold is a rule:
  the tags and the symbols (`[forest]`) of its English text and no other,
  and no `<` that is no part of such a tag.
  A tag that is opened and not closed holds nothing that a search for tags finds,
  and the picture the page writes in the place of the next symbol closes it:
  a rule that looks for whole tags only builds and shows such a translation,
  and the page then runs what its tag says.
  A `>` alone opens nothing and is a translation's to use (`>65 cm`); a less-than sign is written `&lt;`.
  The builder refuses a line that breaks the rule, and fails; `RulingTexts` looks again by the same rule when the file arrives, because the file is data, and shows such a ruling in English.
  The rule is written twice (`unfit` in `scripts/i18n/rulings.mjs`, `fits` in `ruling-texts.service.ts`),
  and `src/app/ruling-texts.fixture.json` is one list of examples for both:
  the data test holds the builder to every line of it and the Karma spec the site.
  **A new way for a translation to bring markup goes into that list first.**
- **Who wrote a ruling's translation is said beside it**, in the note beside the ruling, and the English text is one press away under it (see "The note beside a ruling" and "English original").
- **What is not there yet**: the rules question page searches the English texts whatever language a result is shown in, and the page written at build time for a card is English.
  A rulings file is a file of the service worker's lazy group, like a language file: one line of `ngsw.json`, fetched for nobody ahead of time, and kept once a visit has asked for it.

**A language's texts are also a workbook for readers, which the build makes.**
`node scripts/i18n/sheets.mjs <built site>` writes `<built site>/translations/<code>.xlsx` for every language of `i18n/languages.json` but English:
every text the site shows in the language,
a row a text,
beside its English text and with who wrote it.
A reader who knows the language can go through all of its texts at once, and send a better wording through the form.
It is the last step of `build-pages` and of `build-preview`, plain Node with no package, and it makes no request.

- **The workbooks are made by the build and are in no commit.**
  A text that changes changes its line of the memory and its language file, and no binary file.
  The maker reads the memories, the translators' workbooks (for the order of the rows), the English card data and the list of languages.
  So `npm start` has no workbook: the dev server answers a workbook's address with the page, the button does not take that for a workbook, and the line under it says that the file could not be fetched.
  `npm run preview` has them.
- **A workbook's rows are the texts of the built language file, each once and no other.**
  The first sheet, "About this file", says in English what the file is, how many of its texts each kind of writer has, that a machine's text may be wrong, and how a correction is sent.
  Then come the sheets of the translators' workbook by their names (Birds, Bonuses, Goals, Other), and Rulings where the language's rulings memory builds any.
  A bird's mark for one of the four bonus cards that go by a bird's name is a row of Birds, a goal's texts are rows though the site reads no goal, and the parameters are settings and no rows.
  The columns are `Id`, `Card`, `Text`, `English`, `Translation`, `Written by`, `Credit`, `Source`, `Read by a person`, `Note`, `Kind` and `Correction`.
- **`Written by` is the line of the memory that the builder took.**
  The maker has the builder say which line it took for each text (`lineTaken` in `build.mjs`, which nothing else sets), and stops where a built file's mark and that line say two things.
  A row says one of four things,
  in fixed words (`WRITTEN` in `sheets.mjs`):
  "typed in by a player from the printed edition" for a printed text from a translators' workbook,
  "from the printed edition or the publisher's rules" for a printed text from elsewhere,
  "written by people",
  which the memory says of the labels of the site's own pages,
  and "machine-made".
  Today every row says the first or the third: no memory has a line by a machine, or a printed line that is not from a workbook.
  `Credit` and `Source` are the line's `by` (with its `licence`) and its `source`, and `Read by a person` is its `read`.
  `Note` says of a line that it is still to be confirmed (`check`),
  that a machine read it a second time (`mcheck`),
  and that a script set its numbers to the English card's (`i18n/aligned-with-english.json`).
- **A text that came with the site's code says so in its `Note`.**
  Two records hold translations that a script writes into the empty cells of the translators' workbooks when a text of the interface is new:
  `scripts/count/strings.json` and `scripts/plates/strings.json` (`BROUGHT` in `sheets.mjs`).
  The importer reads such a cell as it reads every cell of the `Other` sheet that no card prints,
  as a text of the workbook's translators,
  so the memory and the built file know no more of it,
  and its row says "written by people" with the credit "the translators of the workbook".
  That alone would say more than is known: the first record says of its translations that they were made by machine, and no native speaker has read those of either.
  So a row of `Other` whose text is, word for word, the translation a record holds for it says so in its `Note`, with what the repository says of that record's translations.
  The first sheet says how many of the texts "written by people" are such and how many of those a machine made by their record,
  that they are not among the machine-made texts it counts,
  and that such a text may be wrong.
  A text that a translator has worded anew in the workbook is no longer the record's, and its row has no such note.
  **The memory, the language file and the site say nothing of it**: such a text has no mark in the built file, so no card's note and no sentence of the footer speaks of it.
  Whether those lines become a machine's in the memory, which would show on the site, is for the site's owner to rule.
  **A new record of that kind is added to `BROUGHT`** with what its own words say of its translations:
  the data test finds every file of `scripts/` with a `translations` block and fails on one that is not listed.
- **`Correction` is a link to the form for a better translation, filled in for the row** with what the note on a card's texts hands the form for that text.
  `sheets.mjs` has a copy of the app's function (`correctionAddress`), and the data test holds the copy to the app's.
  With the links the workbooks are about three fifths larger than without.
  A workbook holds no address of another host than the form's and the site's own.
- **A cell that holds a text is a text cell.**
  No cell is a formula, whatever its text begins with (`=`, `+`, `-`, `@`), so a spreadsheet program is handed nothing of a translation to work out.
  The same input gives the same bytes: nothing in a file says when it was made.
- **Nothing reads such a workbook back.**
  A correction goes through the form, and a printed text is typed into the translators' workbook.
  `import.mjs` refuses a workbook whose first sheet is "About this file", and says why, so that one that is put into `i18n/` in a translators' workbook's place is never read as one.
- **The site fetches a workbook when its button is pressed, and never before** (`app-language-sheet`, [src/app/language-sheet/](src/app/language-sheet/)).
  "All texts in this language as a spreadsheet" stands in three places,
  for the language the page is shown in:
  at the start of the line of the note on a card's texts (see "The note on a card's texts that are not printed"),
  on a line of its own under the footer's sentence about such texts,
  and at the foot of the language picker's panel.
  An English page has no such button: English has no workbook.
  **It is a button, and never a link.**
  The tag of a property that counts file downloads reports a click on a link to an `.xlsx` file with the file's address, which names the language.
  That was measured offline,
  with a copy of a tag of another property that has that measurement on,
  run against a local build:
  it sent `file_download` with the address for a link that was put into the page,
  and nothing for a press on the button.
  So no element of the page holds the address:
  a press fetches `translations/<code>.xlsx`,
  and the bytes are handed to the browser to save as `wingsearch-<code>.xlsx` through a link that is in no document (`SAVE_FILE`),
  whose click no listener of the page hears.
  **A spec replaces `SAVE_FILE` with a spy**, or the test browser saves a file.
  What is no workbook is not saved: the answer has to begin as a zip begins (`isWorkbook`), because a server can answer an address it has no file for with a page.
  A file that cannot be had is said in a `role="status"` line under the button, "The spreadsheet could not be fetched.", and the next press asks again.
  The two texts are rows of the `Other` sheet (`sheet` in `src/app/language-words.ts`) that no language has translated, so they are English and say so.
  The button sends no event.
  The count without cookies is told that the button was pressed, by one fixed name, `language-spreadsheet`, once for a page load.
  It is told nothing of the file: not the language, not the file's name or address, and not whether the file could be had (see "The count without cookies").
- **No list of the service worker names a workbook.**
  The maker runs after the build has written `ngsw.json`, so the worker fetches none by itself, and no group of `ngsw-config.json` reaches one.
  The worker passes a press on to the server and keeps nothing of the answer; without a connection it answers 504, and the line says that the file could not be fetched.
  `test/i18n-sheets.test.mjs` holds the configuration, `tools/card-pages/translations.test.mjs` the build's list, and `e2e/language-sheet.spec.ts` the worker itself.
- **Nothing names a language or a number of languages.**
  The maker goes by the list, so a language that joins the list with a memory has a workbook with the next build, and a language of the list without a memory stops the maker.

### The language picker

The language is chosen among the filters: a button in the open filter panel, where the language select stood, and the panel it opens ([src/app/language-picker/](src/app/language-picker/)).
The picker took the place of that select, which showed a flag for each language and its name only in the open list.
For a time its button stood in the search row, at the row's end before the arrow that opens the filters.
The search row is the header of the filter panel, and the header is one button that opens and closes the filters (see "The search field sits inside the filter panel's header").
With the language's button in it, less of the row was left for that.
On a phone 390px wide a finger's tap opened the filters on 44px of the row's width,
and does on 98px without the button (a tap every 2px across the row's middle in the tests' browser, which gives a tap that lands a few pixels beside the search field to the field).
**So the header holds nothing of the language**:
the search field,
the counts where they fit,
and the arrow,
and a press on it outside the search field and the counts opens or closes the filters,
every time.
A visitor who does not read English finds the button in the open filters, as they found the select.

- **The button** stands in the filters' right-hand column, after the beaks and before the Expansions field, at every width (`search.component.html`).
  It is drawn as a field of the filters,
  like the Expansions field under it:
  the word "Language" (the row the picker's panel is named by),
  under it the flag of the language in use and the language's own name,
  whole at every width,
  and a line under them.
  It is a button and no `mat-select`.
  Its box is 50px high, as the select's field was, so the open filters are as tall as they were with the select (measured at 1280x800 and at 390x844).
  From 461px of window it is at least 144px wide, as wide as the Expansions field under it; in a narrower window that column is a row that wraps, and the button takes the room of its words.
  A finger has its 44 by 44px on it at every width.
  Its name for a screen reader is one sentence, `Language: Deutsch` (a row with the place `{name}`), so its label and its name are not read, and its flag has an empty `alt`.
  The name on the button says its own language (`lang`, `dir`) only while the page is not in it yet: its file is on the way, or could not be fetched.
  A press on it opens the picker and leaves the filters open.
  While the filters are closed the button is hidden with them and takes no press:
  `pickLanguage` in `e2e/fixtures.ts` opens the filters for a pick and closes them after it,
  and a test that only reads the language in use reads the button's text (`languageName`),
  which is there while the filters are closed too.
- **The header is the one the site had before the picker.**
  The search field is 300px wide, 70% of the window at the most, with 16px after it.
  The counts are 16px apart and stand in the row where the row has room for them, which is from 706px of window (`STATS_IN_THE_ROW`; see "The search field sits inside the filter panel's header").
  On a build of the commit before the picker and on one with the picker in the filters,
  the header,
  the search field,
  the counts and the arrow had the same boxes at 1280x800,
  1000x800,
  600x800,
  390x844 and 320x640.
  That was also the row with what it cannot hold:
  the counts stood in it from 600px of window,
  where the three counts of the habitats were cut off at the row's end and the last count lay under the arrow.
  While the button stood in the row the counts stood there from 640px, beside a search field that gave them room.
  The globe that the button showed in the row is no icon of the icon font any more (see "Fonts are files of the site").
- **The panel** has a search field on top, which takes the keyboard when the panel opens and finds a language by its own name, by its English name or by the start of its code.
  Under it are "Your languages": the one in use, the browser's languages that the site has, and English, always.
  Then every language by its own name, with its English name beside it, so that a name in a script the device cannot draw can still be read.
  They are sorted by the root collation, which keeps each script together whatever language the page is in; sorted by the page's language, the list would be in another order for every visitor.
  A row's own name says its language and its direction, and the English name beside it says `lang="en"`.
  **Every row begins with the language's flag**, in both lists (the point about the flags, below, says which file).
  A language that is only partly there (`state: "listed"`, next section) is tagged "partly translated".
  At the panel's foot is the way to the dialog about helping with a language, which the `help_outline` mark beside the select used to open: the same dialog.
  Before it,
  on a page that is not English,
  stands the button to the workbook of the language in use,
  "All texts in this language as a spreadsheet" (see "The translation memory, and the files built from it").
  The rows are drawn only while the panel is open, so a closed picker adds no `lang` to a page.
  The panel's search field is in the page while the panel is closed too, among the filters.
  So the page holds two search fields,
  and a test that means the site's own names it by its form field (`mat-expansion-panel-header mat-form-field input`) or by its role and name (`searchBox` in `e2e/fixtures.ts`).
- **It is a `popover`**, placed by the component in the window's coordinates (`place()`), so nothing of the filters it stands in can cut it off.
  From 600px of window it hangs from the button, its far edge at the button's, 640px wide with two columns that read across and then down.
  The width is what a row of a column needs for its flag, both names and the tag "partly translated" in one line; it was 560px while a row had no flag.
  In a window narrower than 656px it is as wide as its two margins leave the window.
  It is no taller than the window has room on its side of the button, and 600px at the most, so it scrolls by itself and not with the page.
  Where less than 320px are free under the button and more above, it stands above.
  The button stands at the foot of the open filters,
  so that is where the panel stands in a window 800px tall with the page at its top;
  with the page scrolled until the button is near the window's top it hangs under the button,
  and it goes with the button when the page is scrolled under it.
  It is never nearer than 8px to an edge of the window.
  In a narrower window,
  and in one too low for a panel on either side of the button,
  it is a sheet that rises from the bottom over 86% of the height:
  one column,
  rows 46px high,
  over a veil that takes a press whole,
  so that nothing under it is pressed too.
- **The keyboard.**
  The arrow keys go through the rows, from the search field and back to it.
  Escape closes the panel and gives the keyboard back to the button; the key is stopped and not cancelled, for the reason the note beside a ruling has (see "The note beside a ruling").
  A pick closes the panel and gives the keyboard back as well.
  The panel also closes when the keyboard leaves the picker and on a press elsewhere on the page.
- **A row is a button, never a link.**
  The picker puts no address with a language in it into an element of the page: a tag that reports the address of a clicked link to another host would be told the language.
  The list holds no such address, with the picker open and after a pick.
  One part of the site does hold one, and it is not the picker's: the row of names of the part about the bird, on the page of a bird that has that part.
  Its links are the card's own address with what the address bar holds of the view, so with `lang` wherever the address carries it (see "The bird side of a bird's page").
  A pick is handed to the form (`pick`), which goes through `ViewAddressService.choose()` (next section).
- **The list and the browser are two tokens**, `SITE_LANGUAGES` and `BROWSER_LANGUAGES` in `view-address.service.ts`.
  The first is `i18n/languages.json` and the second `navigator.languages`.
  A spec hands the picker a list the site does not have and is a browser of another language.
  A browser test cannot provide a token, and the build has no door for a list: a door would be a way for an address or a stored value to change the site's languages.
  So `e2e/made-up-languages.ts` answers the request for the site's script with the script as the build made it but for the one list in it, and a test fails where the list is not found exactly once.
- **Every language has a flag, and the build ships it.**
  The flag is `src/assets/icons/i18n/<code>.webp`, one for each language of the list.
  They are the pictures the language select showed: none was chosen or drawn anew.
  (The `.jpg` beside each is its master and is not shipped; see "The app serves WebP only".)
  **No build ships a flag of the folder whose language is not in the list yet** (see "Flag pictures"):
  `angular.json` leaves each such flag out of both of its copies of `src/assets`,
  by a line of its own (`"icons/i18n/<code>.*"`),
  so no visitor's worker fetches it.
  The picker draws the flag of the language in use on its button and each language's flag at the start of its row, before the language's own name.
  A flag is drawn 16px high, as the select's options drew it, whole in a box of 32 by 16px: the files are 80 or 81px high and 107 to 160px wide, so the flags are not of one shape.
  The `<img>` has its `width` and `height`, so the box is there before the picture and no row moves when it arrives.
  Its `alt` is empty: a flag stands for a country and not for a language, so it never stands alone, and the name beside it is what says the language.
  The flags are the panel's only pictures.
  **Without a connection the flags are there**:
  `ngsw-config.json` takes every `.webp` under `assets/icons/` into `first-screen-pictures`,
  so each visitor's worker fetches the twelve flags by itself with every version (6.9 kB together).
  `test/languages.test.mjs` holds every language of the list to its flag file,
  the picker's template to naming a flag by its language's code,
  `angular.json` to shipping the flag of every language of the list in every one of its copies of `src/assets`,
  and to leaving out of every one of them a flag of the folder that is no language's of the list.
  **A language that joins the list needs its flag**: the test fails until the file is there, and says its name.
  Where the flag is in the folder already, the test fails until its two lines are out of `angular.json`, and names the language.
  A browser test that brings a made-up list answers the flags of its made-up languages with the build's flag of English (`e2e/made-up-languages.ts`).
- **The count without cookies is told that the picker was opened**,
  by the name of its button (`language-opened`),
  the first time after a page has loaded,
  and of what is done in it the language the site is then shown in,
  by the site's code for it,
  once its words are on the page.
  It is told nothing of what is typed into the picker's field, and of a row that is picked the language's code alone (see "The count without cookies").
  The button at the panel's foot that fetches the language's texts as a spreadsheet has a name of its own, `language-spreadsheet`.

### A first visit's language, and what is kept of a choice

Until a visitor has said which language they want, the site goes by what their browser asks for.
[src/app/store/language-choice.ts](src/app/store/language-choice.ts) is the rule,
as plain functions over the list of languages,
the browser's languages and the choice;
`ViewAddressService` keeps the choice.

- **What the list says of a language.**
  `state` is `shipped`, or `listed` for a language that is only partly there.
  `edition` names the publisher of the printed edition in the language, where the game's publisher names one, and `read` says who read a sample of the language's texts and when.
  `offer` is the one sentence that offers the language to a visitor, in the language itself.
- **A language that has shipped with an edition or a reader behind it is shown by itself** to a visitor whose browser asks for it (`shownByItself()`).
  One line under the search panel says so,
  in that language once its words are here:
  "Shown in German, the language of your browser.",
  with two buttons,
  "English",
  which is always that word,
  and "Keep German".
- **A language that has shipped without either is offered.**
  The page stays English, and one line offers the language with one button that carries the language's own name.
  The line is the language's `offer` where the list has one, marked with the language and its direction: the page is English then, and the language's own file is not there to say it.
  Where the list has none it is the English sentence "This site is also in German, as a machine translation."
  `test/languages.test.mjs` fails on a language that would be offered and has no `offer`.
- **A language that is only listed is neither.**
  It is in the picker, tagged "partly translated", and the site never picks it.
- **Today English is the one language that has shipped.**
  The other eleven are `listed`,
  ten of them with the publisher of their printed edition recorded,
  so no first visit is shown or offered another language and no visitor sees the line:
  a browser set to German gets the English site,
  as before.
  `test/languages.test.mjs` holds that state by name, and it changes one language at a time, with the list.
- **Which language a browser asks for** is `ofBrowser()`:
  a tag is matched whole and then by its first part,
  Chinese by its script or its region (Taiwan, Hong Kong and Macao write the traditional script),
  and Norwegian Bokmål and `no` are one.
  The site goes by the first of the browser's languages that it has whole, and English is one of those: a browser that asks for English before German is shown English and no line.
- **The line is a line of the page and not a banner** ([src/app/first-visit/](src/app/first-visit/)).
  It stands in the row's box under the search panel, above the chips (the form hands it to `app-understood` as content), so it has the row's room.
  Its buttons are 44px high on every screen.
  It goes by the language whose words are on screen, so "Shown in German" is there once the page is, and not while the German file is on its way or when it could not be fetched.
  It is gone once the visitor has said which language they want (`ViewAddressService.saidLanguage`):
  a choice they keep,
  a pick in this page view,
  or an address that named the language when the page opened.
  From 850px the list stays where it is when the line goes; below, the line is in the flow and the list moves up by it.
- **A page view that opens off the list is English until the list is seen.**
  The line and the picker stand in the list's form: the line under the search panel, and the picker among the filters, which a visitor opens for it (see "The language picker").
  The daily puzzle is drawn in that form's place, and a card's page and the rules question page lie over it, so a page view that opens there has neither in reach.
  The rules question page is such a page only while the site has it (see "The rules question page"):
  the kind of page is `pageKind()`,
  which takes that page's address for the list's while the site has no such page,
  so a page view that opens there opens on the list.
  Shown in the browser's language, a visitor who followed a link to a card or opened the puzzle had the site in a language they had not asked for, with no way to English on the page.
  So where no choice is kept and the address names no language,
  a page view that opens on a card's address,
  on the rules question page or on the puzzle holds the browser's language back (`heldBack()` in `language-choice.ts`) and is English.
  It asks for no language file.
  **The list is seen when the router is at the list's own address and the list's form is on the page** (`seeList()` in `ViewAddressService`).
  From then on the page view is as one that opened on the list: in the browser's language, with the line.
  The form is told through `moved`, as it is told the view of a Back or Forward, and the language file is asked for then.
  Coming from a card or from the rules question page that is when the router arrives at the list.
  Coming from the puzzle the form is drawn after the router has arrived, so it is when the form begins to listen.
  A page that is opened later in the same page view is in the browser's language:
  a card from the list,
  and the puzzle,
  where the birds that were guessed stand under their names in that language from then on.
  **Nothing is kept for it**: no cookie, no store and no mark in the history.
  So a page that is loaded again off the list is a page view that opens off the list, and is English again until the list is seen once more.
  "Keep German" and a pick in the picker are a choice, and once one is made the page view holds nothing back.
  A choice that is kept and a language the address names are followed on every page, as they always were.
  A card's address with filters alone is English, and the list behind it is in the browser's language, with the filters, once the card is closed.
  One with a search text is English on the list too, as a link with a text always was.
  A card's address that names no card shows the list at that address: English, with the picker among its filters and no line, until the list's own address is opened.
  A language that is offered was never shown by itself, on the list or off it, and nothing changed for it.
- **A choice is a pick in the picker, "English", or "Keep German"**, and all three go through `ViewAddressService.choose()`.
  English is a choice like any other: before, no cookie meant English, and now no cookie means "never chose".
  The choice is kept in the `language` cookie for 180 days, from the pick on.
  A language that the address only named is not kept: it was no pick of this page view.
  The daily puzzle's address carries nothing of the list.
- **A link is read as before.**
  A link with a search text and no language is read in English (a text finds names in one language), and nothing is said of the browser's language.
  A link with filters alone is shown in the visitor's own language, which without a choice is the one the site follows their browser to, with the line.
  A link that names a language is shown in it, with no line, and changes nothing that is kept.
- **The count without cookies is never handed an address.**

### The note on a card's texts that are not printed

A language file says of each text that is not a printed edition's who wrote it (`m`, `c`; see "The translation memory, and the files built from it").
A card's own view tells the reader: one mark, and a box that names each such text ([src/app/translation-note/](src/app/translation-note/)).
No language file of the site has such a text today, so no card of today's eleven languages has the mark; `i18n.spec.ts` holds each language file to that.

- **`setLanguage` carries the marks onto the card**:
  `m`,
  the texts a machine translated,
  and `c`,
  the people who wrote a text,
  with their credit,
  under the names the card has for its texts (a bonus card's `Name` is its `Bonus card`).
  `writerOf(card, text)` and `notPrinted(card)` in `app.interfaces.ts` read them.
  A text that people wrote is theirs whatever else is said of it, and a text the language lacks, which is shown in English, has no writer.
- **One mark on a card's own view, and none on a tile.**
  `app-translation-note` is drawn where `notPrinted()` names at least one text: on a bird's and a hummingbird's page and in a bonus card's dialog.
  A card that is printed throughout has no mark, and the list's tiles never have one.
  Nothing is added inside the card's frame.
- **The box has a row for each such text**:
  the text's name ("Name", "Power text", "Flavor text", "Appendix entry", "Condition", "Explanatory text", "Points"),
  what it is ("machine translation", "the bird's usual name in this language, from Wikidata", "translated by players (…)" with their credit),
  and its own button to the form for a better wording of that text (next section).
  Under the rows it says that the named texts are not the publisher's and may be wrong, and that the English text counts when in doubt; where a machine translated one of them, the sentence says so.
  Where the card also has printed texts, one more sentence says that the other texts are from the printed edition.
- **"Show the English text" shows the named texts in English, in place, and back.**
  The page hands the card to `withEnglish()` ([src/app/store/english-card.ts](src/app/store/english-card.ts)),
  which puts the English text in the place of each named text and takes it out of the card's translated ones.
  So whatever draws the card marks those texts `lang="en" dir="ltr"`, as it marks a text the language never had, and the printed texts stay as they are.
  Only the card changes: the page is not held back and nothing is asked for again, so the box stays open and the keyboard stays on the button, which then reads "Hide the English text".
  The note is handed the card as the language has it (`noted`), whatever the page shows.
  Another card, or the same card with other texts, is shown as the language has it again.
- **The named texts are tinted while the box is open.**
  The note tells its page which texts it names (`names`),
  the page writes them on what holds the card and its texts (`data-names="name power"`),
  and the note's stylesheet tints them,
  on the card and beside it.
  The tint goes when the box closes.
- **Where the mark stands: the last line of what the card says beside the card.**
  On a bird's page that is after the appendix entry,
  at the end of `.how`;
  on a hummingbird's page,
  which has no such part,
  at the end of `.head`;
  in a bonus card's dialog under the card's texts and before its rulings.
  The box opens downward from there, over what follows the card's texts and over none of them.
  Under the card,
  the other place a line can be added,
  the mark would stand some 700px down the page at 1280×800,
  where every press would have to move the page,
  and on a phone the box would lie over the appendix entry (worked out from the card's size; not built).
- **How the box opens and closes is `NoteBox`** ([src/app/note-box.ts](src/app/note-box.ts)),
  the way of the note beside a ruling,
  taken out of that component so that there is one way and not two:
  the mouse over it,
  the keyboard's focus and a press that pins it,
  Escape,
  another card in its place,
  and a box that keeps off the bar of a card's page and closes when its mark goes under the bar (see "The note beside a ruling").
  This note asks for one thing more (`side: 'below'`), because a box over the mark would cover the card's texts.
  Where the window has no room under the mark and has it beside the mark,
  the box stands beside it,
  at the window's foot,
  beginning where the holder of the card's texts ends (`clear`),
  and nothing moves:
  a bonus card's dialog at 1280×800,
  at 1000×800 and at 1536×730.
  **The room beside the mark is the box's only where no other part of the page stands there** (`freeBeside()` in `note-box.ts`).
  A part that stands with the holder of the card's texts, in what holds them both, and reaches into the box's width after that holder has that room, at whatever height it stands.
  On the page of a bird that has a historical plate that part is the plate's column.
  From 1456px of window the box's 440px fit after the column of the card's texts there,
  and until 9 December 2026 a box that had no room under its mark stood in them,
  over the plate and the plate's credit,
  whose link to the scan then took no press.
  For the bird with four such texts that was every window up to 909px tall, and 1536×730 is one.
  The box now hangs under its mark in such a window as it does in a narrower one,
  48px before the plate's column,
  and a press or the keyboard moves the page for it (below):
  by 179px at 1536×730 and by 29px at 1920×880 for that bird.
  The holder of a bonus card's texts stands alone in its half of the dialog, so that box stands beside its mark as it did.
  There it stands in the dialog's other half:
  over the empty room beside the carousel of compatible bonus cards,
  and in a window narrower than 1400px over part of that carousel as well (190 of its 200px at 1000×800, 72 of its 256px at 1280×800),
  which holds no control.
  So does the box of a bird's page that has no plate's column,
  in a window from 1960px wide that is too low for it under its mark:
  after the column of the card's texts there is the sheet's own margin and then the window's ground beside the sheet,
  and the box lies over nothing of the page.
  Under its mark the box hangs back from the mark, its far edge at the mark's.
  **A box that is narrower than the window keeps to the column of the card's texts**:
  it begins no further back than the holder of those texts begins (`clear`),
  and is no wider than the window has room from there.
  On a bird's page of two columns the drawn card stands beside that column, and the column is narrower than the box's 440px in a narrow window (351px at 761px, 409px at 819px).
  Hung back from the mark by its whole width, the box lay over the card in a window of 761 to 819px, by 59px at 761px and by 10px at 810px.
  It now begins where the column begins, and is 401px wide at 761px, 408px at 768px and 440px from 800px.
  From 1200px the page of a bird that has a historical plate has a third column,
  for the plate (see "A bird's page"),
  and the column of the card's texts is narrower than the box once more,
  from 1200 to 1223px (416px at 1200px).
  There the box begins where the column begins as well and ends up to 24px past the column's end, in the 34px between that column and the plate's: at 1200px it ends 10px before the plate.
  A phone's box is as wide as the window lets it be and has no column to keep to: it is where it was.
  Where it has neither,
  a press or the keyboard's focus moves the page up by what the box lacks,
  never nearer than 72px to the window's top with the mark,
  and lends the scroller an empty element at its end for as long as the box is open,
  so that a page that ends too soon can be moved that far.
  Under the mouse alone nothing moves, and a box that would have less than 120px is not shown.
  Measured on the build,
  with the longest box there is (a bird with four such texts: 440 by 410px at 1280×800, 374 by 491px at 390×844):
  the box is whole and inside the window,
  over none of the card's texts and not over the card's cross,
  on every kind of card at 1280×800,
  1000×800 and 390×844,
  and over none of the drawn card at 761×800,
  768×1024,
  800×800 and 819×800 on a bird with three such texts,
  on the bird with four and on a hummingbird.
  At 1280×800 and 1000×800 nothing moved for the four cards with one to three such texts;
  for the bird with four the page moved by 87 and 50px,
  and by 383 and 318px with the longest appendix entry of the card data in its place.
  That bird has a historical plate,
  which at 1280×800 has a column of its own and leaves the card's texts 496px;
  while a plate was shown only to a visitor who had chosen the plates the texts had 640px there,
  and the page moved by 82 and by 351px.
  On a phone the page moves at every press, by 74 to 554px (908px with that entry), because the mark stands low on the first screen there, or under it.
- **For a screen reader** the mark is a button named "About this translation" with `aria-expanded` and `aria-controls`,
  described by the box's sentences whether the box is drawn or not,
  and each row's button to the form is described by its row.
  The mark is 28px for a mouse and takes a finger's press on 44px.
- **The mark's line begins with the button to the language's workbook** (see "The translation memory, and the files built from it").
  The mark ends the line as it always did.
  The button is written after the note's box and drawn at the line's start, so Tab goes from the mark through the open box to the button.
  It is no part of the note: a press on it opens no box, and the keyboard on it shows none (`apart` of `NoteBox`, a control inside the note's element that is not the note's).
  A press on it is a press elsewhere on the page: it closes a box that is open, and the file is saved all the same.
  The keyboard that goes on to it from the box has left the note, and a box that the keyboard showed closes.
  It is not in the box: the box is about the card's texts, and `e2e/translation-note.spec.ts` holds it to a button for each row and one more.
  On a bird's page the button is one line from 320px of window.
  In a bonus card's dialog it takes two lines wherever the dialog's card is narrow, and the note's line is 39px tall there where it was 28px.
  That is a window up to 390px wide and one of 600 to 900px; at 414 to 599px and from 999px it is one line (measured at fourteen widths from 320 to 1280px).
  From 850px the line is an item of a column that is full there, and such an item is squeezed down to a least height that it names for itself.
  So the line does not shrink (`flex-shrink: 0`): squeezed to its mark's 28px, it let the button's two lines reach 5px out of it above and below at 850 and 900px.
  The page's parts each name the site's face themselves, so the note's stylesheet has one variable for the face of its box and of this line.
- **The footer has a sentence,
  in a language that has a machine's text and in no other** (`app-translation-footer`, `hasMachineText` in `machine-texts.ts`):
  "Card names and texts come from the printed edition where one exists.
  Everything else is machine translation.
  Open a card: its {mark} says which texts."
  It is one row with the place `{mark}`, which is drawn as the icon of the note's mark and named as the mark is.
  Material hides an icon from a screen reader unless it is told otherwise, so this one says `aria-hidden="false"`: without it the sentence was read with a hole in it.
  Beside the sentence is the button to the form with the language alone filled in.
  Under the sentence, on a line of its own, is the button to the language's workbook: the sentence keeps its one button.
  In English and in today's eleven languages the footer is as it was.

### The form for a better translation

"Suggest a better translation" opens the site's issue form `.github/ISSUE_TEMPLATE/translation.yml` in a new tab,
with what the reader was looking at filled in ([src/app/correction/](src/app/correction/)).

- **Three places have the button**:
  each row of a card's note (the language, the card's English name as the issue's title, the card's id, which text, and the text as the site shows it),
  the note beside a ruling that is shown in translation (the language, `ruling <id>`, the first words of the English text, and the translation as it is read),
  and the footer's sentence (the language alone).
- **The address fills the form's fields by their ids** (`correctionAddress()`): `…/issues/new?template=translation.yml&title=%5Bde%5D%20Osprey&language=de&card=182&field=Power%20text&current=…`.
  `template` and `title` are GitHub's own, and every other name is the id of a field of the form.
  Every character but letters, digits and `-._~` is escaped, as in the link of the "Fan art" part.
  The text as the site shows it is handed over only while the whole address is shorter than 2,000 characters (`ADDRESS_LIMIT`):
  a long ruling in a script that takes many bytes a letter would make an address that a browser or the server cuts off.
- **A button, and never a link.**
  The address holds the language, the card and the text shown, and a tag that reports the address of a clicked link to another host would be told all three.
  So no element of the page holds the address:
  it is put together when the button is pressed and opened through the token `NEW_TAB`,
  which is `window.open(address, '_blank', 'noopener,noreferrer')`,
  so GitHub is not told which page it came from.
  **A spec replaces `NEW_TAB` with a spy**, or it opens the form on GitHub; a browser test puts a `window.open` of its own into the page (`e2e/correction-form.ts`).
- **The form** asks for the language,
  for the page's number,
  the English name or the ruling,
  for which text,
  for the text as the site shows it,
  for the reader's wording and for where that wording is from,
  and has one box for "This is the printed wording, letter for letter."
  The language, the wording and where it is from must be filled in.
  It says that the issue is public.
  It names no label: GitHub puts a label on a new issue only where the repository has it, and the repository has none for translations.
  It is written in the small part of YAML that `scripts/bird-art/issue-form.mjs` reads (see "Bird art sent by players").
- `test/translation-form.test.mjs` holds the form and the address to each other.
  **Not checked, because it needs the form on GitHub**: whether GitHub takes the form, how it draws it, and whether the fields arrive filled.
  GitHub offers a form only once its file is on the default branch.

### "English original" under a translated ruling

A ruling that is shown in translation is the site's translation of the site's summary, and the English text is the one that counts.
So under every ruling that is shown in translation there is a line that can be pressed, "English original", always there and not behind the note ([src/app/ruling-original/](src/app/ruling-original/)).

- **A press opens the English text beneath the translation**, marked `lang="en" dir="ltr"`, under the sentence "Translated from the English ruling.
  The English text is the official one."
  The translation stays where it is.
  The English text is drawn as every ruling is, with its symbols and its links to cards.
  It is the text of the card data, so opening it asks no server for anything.
- **Each ruling has its own**, closed at first, and a ruling in its place that has another text closes it.
  The button says `aria-expanded` and names what it opens (`aria-controls`),
  keeps its press from what is around it (in the list a ruling's panel is inside a tile's row),
  and keeps the keyboard when it is pressed.
  It is a line of text and has no icon.
  Below 600px and on a coarse pointer it is 44px high.
- **The four places that draw a ruling have it**, under the ruling's text and its marks: `@if (!rulingTexts.inEnglish(ruling.text)) { <app-ruling-original [text]="ruling.text"> }`.
  A ruling that is shown in English has no such element at all, which is every ruling of the site today.
  `test/i18n-files.test.mjs` holds each of the four templates to having it once for every ruling's text it draws.
  **A new place that shows a ruling's text puts it under the text**, as it puts the note beside it.
- The note beside such a ruling says that the text is a translation, and by whom (see "The note beside a ruling").

### Routing and card detail

`app-routing.module.ts` defines a single route `card/:id` (served as a real file per card, see "A real page for every card") that renders `AppComponent` itself — the detail view is a Material dialog,
not a routed component.
`selectCard` in [src/app/store/router.ts](src/app/store/router.ts) resolves the route param against the card arrays;
`DisplayComponent` subscribes and opens/updates/closes dialogs with fixed dialog ids (`'0'` bird, `'1'` bonus, `'2'` hummingbird).
A dialog is open exactly while the address names its card: it does not close itself, and what a visitor closes it with is a step back to where the card was opened from (see "Leaving a card").
A card opened from the daily puzzle is not one of these dialogs: the puzzle opens it over itself, at the puzzle's address (see "The daily puzzle").
A link in such a card to another card leaves the puzzle for that card's address, and that card, when it is left, leads back to the puzzle with the first card open over it.
A bird and a hummingbird card open the same component, `BirdCardDetailComponent`, as a dialog the size of the window (see "A bird's page"); a bonus card opens the smaller dialog it always had.
A card of the same kind as the open one goes to the open dialog's `showCard()`,
which replaces `data`,
scrolls the dialog back to the top (the dialog's content scrolls, not the card) and marks the OnPush view for a check:
assigning `data` from outside is not an input binding,
so before that method existed Back and Forward between two birds moved the address and the store while the dialog kept the previous bird (a click inside the dialog,
such as a ruling link,
marked it as a side effect,
which is why stepping forward worked).
`DisplayComponent` also sets `history.scrollRestoration` on every `NavigationEnd`: `'manual'` on a card entry, `'auto'` on the list's.
The page is pinned behind an open dialog, so the browser saves 0 for every card entry, and restoring that on Forward made the dialog record the top of the list as the place to return to.
The mode is stored per history entry, which is why it is not simply `'manual'` everywhere: that also lost the list's position on a reload and on Back from another site.
`e2e/back-forward.spec.ts` covers both.
**Keyboard and names.**
A tile is a `mat-card` with a `routerLink`,
which makes it focusable but listens only for clicks,
so `PressToOpenDirective` clicks it on Enter and Space and gives it `role="button"`;
the tile's `aria-label` is the card name,
because a button's name would otherwise be every word on the card.
The dialogs open with `autoFocus: 'dialog'` (focus on the container,
so nothing shows a ring after a mouse click,
and MatDialog's `restoreFocus` takes it back to the tile) and `ariaLabelledBy` a heading of each detail template,
which follows `showCard()`:
visually hidden in the bonus card's dialog,
the page's own `h1` on a bird's page (hidden there on a phone, where the card carries the name).
`aria-modal` is left at MatDialog's `false` on purpose: MatDialog already sets `aria-hidden` on everything outside the dialog.
The rulings' icon-only source links are named "Ruling source: BoardGameGeek":
the words are a row of the `Other` sheet (`appLabel="Ruling source: {source}"`) and the site's name comes from `RulingSourcePipe`;
a site added to `rulings.tsv` needs an entry there,
and `ruling-source.pipe.spec.ts` fails until it has one.
`ApplinkDirective` intercepts clicks on `applink="/card/<id>"` attributes injected into ruling text by the data pipeline, turning them into router navigations.

The bonus card's dialog contributes no surface of its own — the card art is the dialog — so `.card-detail-panel` is `pointer-events: none` and the card,
the carousel and the close button turn it back on individually.
That is what lets a click anywhere else in the panel reach the backdrop and navigate back,
and it is the constraint on anything added to that dialog:
a full-width wrapper that takes pointer events would silently stop the click-outside-to-close.
A bird's page is the other case: its scroller covers the whole pane and has to take pointer events, so it leaves the card itself on a click on its own background ("A bird's page").
Below 600px the pane is widened to the viewport (`styles.scss`, `!important` because `MatDialog` writes the config's width inline) while the card keeps its own `80vw`,
which is what puts the close button in a corner of the viewport rather than on the card's own corner.

### Leaving a card

A card's page has one control in its bar, the cross at the right end, and a bonus card's dialog has its cross in the corner.
**The cross,
Escape,
a click beside the card and the browser's Back all lead to where the visitor came from**:
the list as it was (its search, its filters, its place, the tile with the focus),
the rules question,
the daily puzzle with its guesses,
or the card before this one.
[src/app/way-back.service.ts](src/app/way-back.service.ts) is the one place that decides it, for every card that is open because the address names it.

- **A card closes when the address leaves it, and in no other way.**
  `DisplayComponent` opens a card's dialog with `disableClose` and closes it with `closeAll()` when the address stops naming a card.
  What a visitor closes a card with asks `WayBackService.leave()` instead:
  the cross of the page's bar and a click beside the sheet (`BirdCardDetailComponent.leave()`),
  the bonus dialog's cross and a click beside its card,
  and Escape and a click on the backdrop (`leftByTheVisitor()` in `DisplayComponent`).
  Before, the dialog closed first and the app then navigated to an address it remembered, which added an entry: Back from there led onto the card that had just been closed.
- **Leaving is the browser's own step back** (`Location.back()`) for a card that was opened on the site.
  So the cross,
  Escape and Back cannot disagree,
  no entry is added,
  Forward leads to the card again,
  and where the step ends is the browser's to know:
  nothing in the app remembers where a card was opened from.
  From a card that was reached from another card's page the step ends at that card, and the page that is open shows it (`showCard()`).
- **A card the visit started on has nothing of the site behind it** (a shared link, a search engine, a bookmark, a new tab): a step back would leave the site, or do nothing.
  There the cross and Escape put the list in the card's place (`navigateByUrl('/', { replaceUrl: true })`): the list as a first visit shows it, or with the view the card's address held.
  Back is left to the browser, and leaves the site.
  The other way would be to add the list as a new entry, as the app did before; Back from the list then leads onto the card that was closed.
- **Which of the two a card is,
  is a mark in its history entry** (`fromSite`, in [src/app/browser-history.ts](src/app/browser-history.ts)):
  `ownHistory.push` sets it,
  `ownHistory.replace` keeps what the entry had,
  and the entry a visit starts on has none.
  A browser keeps an entry's state, so a card that is loaded again is still what it was, and so is one reached by Back or Forward.
  It is read at the moment of the wish.
  A count of the app's own navigations would be lost by a reload.
- **A step back that is not heard of within a second ends at the list** (`NOWHERE_AFTER`):
  a browser keeps a limited number of entries and a visitor can clear them,
  and then the mark is there and the page behind it is not.
- **One wish, one step.**
  After a step from a card to the card before it the same cross is under the pointer, so the second press of a double press would go one card further than was meant.
  `leave()` is handed the press,
  and takes the second and later presses of a multiple press (`MouseEvent.detail`) and the repeats of an Escape that is held for the wish the first was;
  a wish made again before the address has moved counts once as well.
  Enter and Space on the cross come as clicks, which do not say what key they came from.
  Space clicks once, when it is let go.
  A browser clicks whatever button has the keyboard at every repeat of an Enter that is held.
  When the repeats come the keyboard is on the cross of the card before, or back on the button the card was opened with.
  So an Enter that pressed a cross presses nothing else while it is held: its repeats are cancelled wherever they land, until Enter is let go (`enterPressesOnce()` in `src/app/held-enter.ts`).
  Both crosses hand their keys to it,
  the one in the bar of a card's page and the one in the corner of a bonus card's dialog,
  and it takes Enter with Shift held for the Enter it is:
  a browser clicks at that too.
  With Control, Alt or Meta held Enter clicks nothing in Chromium and the card stays; the rule is made for such an Enter all the same, and ends when Enter is let go.
  Without that, an Enter held for a second went from the second of two cards to the list, and over the daily puzzle it left the card and opened it again from the guess's row.
  From a bonus card that was reached from a bird's page it went past the page to the list where the key repeats fast: the dialog keeps the keyboard on its cross while it fades out.
  One other button of the site has the rule,
  the cross of the bonus cards field in the filter panel,
  and there the repeats are heard by nothing as well (see "Every control of the panel takes the keyboard").
  What the rule for a multiple press costs: every press that a system counts together with the one before it (within half a second of it, on most) does nothing.
  So of a quick run of presses only the first is a step, and a visitor who means two steps has to pause between them.
- **A card over the daily puzzle is not open by an address** but by a mark in its entry's state (see "The daily puzzle").
  So the puzzle hands the page its own way out (`leave` of `CardPageData`) and opens the dialog with `disableClose`, as the list does.
  The cross, Escape and a click beside the sheet are then each the step back (`leaveCard()` in `daily-page.component.ts`), and the card closes when the browser has arrived at the entry before its own.
  The rule of one wish is the list's (`ownWish`), and a step that is not heard of within the same second closes the card where it stands and takes the mark off its entry.
  The puzzle's card used to close first and step back afterwards.
  The two orders end at the same entry and,
  on a puzzle that was drawn anew under the card (a page loaded again, the way back from a card that the puzzle's card links to),
  not at the same place of the page:
  the browser put the puzzle where it had been scrolled to after the cross and after Escape,
  and Back left it at its top.
  With one order the three end at one place, which on such a puzzle is its top.
  A link in such a card to another card leaves the puzzle for that card's address;
  that card is one of the list's,
  opened on the site,
  and its cross steps back to the puzzle with the first card open over it.
- **What a page opens over itself is no step, and takes Escape first.**
  A name of the row of the part about the bird scrolls the page,
  a small "i" of that part and the mark beside a ruling each open a box,
  and "Plate credits" opens a list over the page:
  none of them adds an entry to the history.
  While one of them is open Escape is its own, because the key ends there before the card hears it: the box or the list closes, the page stays, and the next Escape leaves the card.
  Back leaves the card with a box, a note or the list still open, in one step, and so does the cross with a box or a note open; Forward shows the card with nothing open.
  A click beside the sheet closes an open box of the part about the bird and leaves the page where it is (`boxOpen()`),
  and the next click leaves the card;
  with a note open the one click closes the note and leaves the card,
  because a press anywhere else closes a note.
  A place of the part about the bird that is opened by its address (`card/<id>#range`) is a card the visit started on: the cross and Escape put the list in its place, at the list's own address.
  Every link of a page that leaves the site opens a tab of its own, so none is a step of the card's tab.
- **The count without cookies is told what it is told at Back.**
  A step back from a card to the card before it shows a card again, so with a views address it is one view of a card, by the cross and by Escape as by Back.
  A card that is left for the list, the rules question or the puzzle it was opened over is none: that page never left (see "The count without cookies").
  A build without a views address sends none of it.

### A bird's page

A bird's or a hummingbird's card opens as a page: the card as the app draws it, and beside and under it what the card says, at the size of the window.
It holds what the dialog held and nothing new about the bird.
A bonus card keeps its dialog.

- **It is still the dialog.**
  `DisplayComponent.openPage()` opens `BirdCardDetailComponent` (one component for both kinds; the hummingbird's own is gone) with `MatDialog` at the overlay's size,
  panel classes `card-detail-panel card-page-panel` and the site's background as its backdrop (`.card-page-backdrop`, the picture `body` already has).
  So the address, Back and Forward, `closeAll()`, the page pinned behind it, the return of the focus to the tile and the tab title are the code they were, and their tests did not change.
  The size is `100%`, the overlay's.
  **While a page is open the window has one scrollbar, the page's.**
  Material pins the list behind a dialog and leaves the list's scrollbar standing as an empty track,
  which stood directly beside the page's own in every browser that draws scrollbars as part of the window (Chrome and Edge on Windows and Linux);
  `html:has(.card-page-panel)` in `styles.scss` takes it away.
  The window is then wider by that scrollbar,
  and the list would be laid out again that much wider,
  every card's text fitted anew,
  when a page opens and again when it closes:
  with all 808 cards scrolled in that took over three seconds each way,
  against under half a second.
  So `openPage()` holds `body` at the width it has (an inline `width`) and lets go in `afterClosed`,
  after asking for a measure,
  which is what makes the browser put the list's scrollbar back while the list is still held.
  The rule is not tied to Material's own class,
  because a page reached from a bonus card's dialog through a ruling's link is open without it (Material pins the list once, for the dialog that was open first).
  Playwright starts Chromium with `--hide-scrollbars`, so no other test of a card's page and no screenshot sees a scrollbar; `e2e/card-page-scrollbar.spec.ts` starts it without.
- **The page scrolls, not the dialog.**
  `.detail-container.card-page` (the `matDialogContent`) covers the pane and is the one scroller at every width; `app-card-page-bar` is `position: sticky` in it.
  Three things follow.
  The pane lets clicks through (`.card-detail-panel`), so the scroller turns pointer events back on, or the wheel does nothing beside the sheet.
  The focus is on the dialog's container,
  which does not scroll,
  and a browser sends the scrolling keys to what has the focus,
  so the component hands Space,
  Page Up/Down,
  the arrows,
  Home and End on to the scroller (`forwardScrollKeys`).
  And a click beside the sheet no longer reaches the backdrop:
  the scroller leaves the card itself (`leave()`, see "Leaving a card"),
  and only when the button was pressed and let go on its own background too (`onPress`, `onRelease`),
  because a browser reports a click on the nearest element that holds both ends of a drag:
  a selection dragged out of the sheet and let go beside it is a click on the scroller,
  and so is one begun in the margin beside the sheet and let go on the text.
- **The sheet is a grid of parts, and an empty part is not rendered, heading and all.**
  `.rail` (the card, and under it the species links),
  `.head` (the name, native and scientific names, the fold over what the card says, and under it, on the birds that have one, the line about another beak on the Fan Art Pack's card),
  `.how` (the appendix entry),
  `app-bonus-strip`,
  `.rulings`,
  on a card the site has no part "The bird" for `app-propose-page` (the way to propose one; see "A bird's page proposed by players"),
  `app-fan-art` (the one part every page has; see "The Fan art part of a bird's page"),
  the plate,
  and for some birds `app-bird-side` at the end (the next two sections).
  Two columns from 761px (the card's is 380px from 1200px, `clamp(260px, 36%, 330px)` below), one column up to 760px (`PHONE` in the component; the same number is in the four stylesheets).
  A hummingbird card has no numbers, power or appendix entry, so its bonus cards stand beside the card instead.
  Running text is held to `$measure` (540px, about 75 characters a line at the text's size): without a plate the column beside the card is wider than reads well.
  On a phone the related rulings (the general ones a card shares with others, which 643 of the 707 birds have) are folded in a `<details class="related">`,
  closed at first:
  its line is the heading the part has on a wide screen with the number of rulings after it,
  so it adds no word.
  The card's own rulings stay open above it.
  A test that asks for something inside that fold on a phone has to open it first (`e2e/keyboard-and-names.spec.ts` does, for the names of the source links).
- **The card component is made anew for every card.**
  The template draws it from a list of one, tracked by the card's id.
  `BirdCardComponent` works out the habitats, the eggs and the wingspan once, when it is made; handed the next bird through its input, it kept the previous bird's.
- **No text colour above the card.**
  The card takes the colour of some of its text from what is around it, and in the dialog that was Material's `rgba(0, 0, 0, 0.54)`.
  A colour on the sheet changed the card on the page and, through `card-previews.mjs`, every link-preview picture; the parts with text of their own set their own.
  `e2e/card-page.spec.ts` compares the card's colour with the dialog's.
- **The tiles** (`app-card-tiles`): points, habitat, food cost, nest, egg limit, wingspan, beak direction, continents.
  Each is the card's own symbols and numbers and **no word**: the site has no translated word for what they are, so a label under a tile would be a new row that every language shows in English.
  The wingspan is the number over the card's arrow, and a beak that faces neither way is both beak symbols drawn faint, with `Beak direction: Neither` (two rows the sheets had) for a screen reader.
  [src/app/store/card-words.ts](src/app/store/card-words.ts) writes the values as text with `[icon]` markers for `IconizePipe`,
  and `card-words.spec.ts` checks every bird's food cost against the way the card component writes it.
  The symbols and numbers are sized in `cqw` of the row (`container-type: inline-size`),
  because a tile is a quarter of its row at every width and the widest food cost (five symbols) has to fit a tile 84px wide on a phone.
  The tiles are inside a `<details class="fold">` under the line "The card in words", closed when the page opens, at every width: the card beside or above them says the same.
- **The power is on the page once beside the drawn card: the last row under that fold.**
  It used to stand in a box of its own under the tiles (`.how > .power`), so every reader saw it twice, on the card and under it.
  It is now the last `<li>` of the tiles' list (`.power`, as wide as the four tiles together):
  the words the card opens its power with (`POWER_TITLES`, rows the sheets have, which say what kind of power it is) and its text from the card data,
  so the row adds no string and follows the language as the card does.
  The row is on the tiles' paper for every kind of power: the words say the kind, no colour does.
  The tiles stood open beside the card from 761px until then, and are under the fold there too, because the page is to say nothing of the card twice.
  A bird without a power has no such row, and a hummingbird's page has no fold.
  The fold is one element that stays while the page moves to the next card, so a reader who opened it finds it open on the card a ruling's link leads to.
  That the drawn card shows the whole power was measured before the box was taken away,
  on every bird with a power:
  at 320,
  390,
  761 and 1280px in English,
  at 320 and 390px in the other eleven languages,
  and with the historical plates chosen;
  no power reached past its band,
  and the smallest letters were 10px (Japanese and Portuguese, on a phone 320px wide).
  `e2e/every-card.spec.ts` holds every bird's row to saying what its drawn card says.
- **Under the fold, 39 birds have a line about another beak** (`app-pack-beak`, [src/app/bird-card/pack-beak/](src/app/bird-card/pack-beak/)).
  The Fan Art Pack's card of those birds has a beak that counts another way than the card's own (see "The Fan Art Pack"),
  and the page says so where it tells the card's facts:
  "Beak direction",
  the two cards,
  each with its beak symbols or "Neither",
  and "The beak filter uses the regular card."
  It stood in the "Fan art" part until 6 December 2026, under a heading and a credit of the pack's card that had no picture over them (see "The Fan art part of a bird's page").
  It is outside the fold and in sight when the page opens: the fold holds what the drawn card says, and this is about a card that is not drawn.
  Every other bird's page, and every hummingbird's, has nothing there.
  Its words are rows the sheets had, read through `words()`, and its styles are in a stylesheet of its own, because the page's is near the size at which the build warns.
  That stylesheet writes the page's ink, its soft brown and its measure again, as the other parts of the page do theirs; `test/card-page.test.mjs` holds each copy to the page's value.
  The page written at build time says the same in one sentence of words, after the card's facts (`describePackBeak` in `tools/card-pages/card-pages.mjs`).
- **The bar has one control: the cross at its right end.**
  It is the character `×` in a font the device has (`system-ui`),
  and not an icon of the icon font:
  the icon font is a file,
  and while it was on its way the bar stood without its control,
  or spelt the icon's name out in letters,
  so a page that waited for its files could not be left by it.
  The cross is drawn with the bar, from the bar's first frame.
  A screen reader is told `Close`, a row of the `Other` sheet, said with `appLabel`.
  No language has that row translated, so in another language the name is English and the cross says so (`lang="en" dir="ltr"`).
  The cross in the corner of a bonus card's dialog is named the same way.
  The bar closes nothing: it tells the page that the cross was pressed (`left`), and the page leaves the card (see "Leaving a card").
  The cross is a box of 48px above 760px and of 44px up to there, where the bar is 48px tall, and takes touches over Material's 48px either way.
  Its middle is where the close icon had its middle at every width, and the bar is as tall as it was with two controls (52px, and 48px up to 760px).
  The cross in the corner of a bonus card's dialog is sized by that dialog's own stylesheet (see "Grey text, and what switched off looks like"):
  `styles.scss` used to trim every icon button of a card's dialog to 40px below 600px,
  the bar's too at first,
  and has no such rule now.
  The bar had a way back in words at its left end ("All cards", "Back to the question", "Back to Birdle"); it is gone, and the card's name, when the bar shows it, begins at the bar's left edge.
  `Back to the question` is still a row of the `Other` sheets, and no page shows it.
- **The bar names the card only while the page's heading is out of view.**
  An `IntersectionObserver` rooted in the scroller,
  with the bar's height taken off the top,
  watches the `h1`;
  on a phone the `h1` is for screen readers only,
  so what is watched there is the name printed on the card (`.card-content .title-border`).
  The name's place in the bar is always laid out and only its `opacity` and `visibility` change, so nothing moves when it appears; with reduced motion it has no transition.
  The watched element is looked up again after every pass, because the card component is replaced with the card.
- **Its words go through the lookup,
  like every text of the site** (see "Internationalization"),
  and never through `| translate`:
  on a card's own address the language file arrives after the page is drawn.
  Every string the page hands over is a row of the `Other` sheet (`test/card-page.test.mjs` and `test/interface-words.test.mjs` read the templates and fail otherwise;
  the words of a plate's credit are the plates' own rows,
  see the plate below).
  That includes the headings that used to be English in every language ("Appendix entry", "Official rulings", "Compatible bonus cards").
  The bar hands over one, the name of its cross, and the sign of a page that waits one, its line.
- **The plate is one question**: `PagePlates.plateOf(id)` ([src/app/page-plate/](src/app/page-plate/)) answers with a picture and its credit, or `null`.
  **It does not follow the "Bird display" choice**:
  every visitor is shown the plate of a card the pack has one for,
  whatever they chose for the cards,
  and the answer is `null`,
  with nothing requested,
  for a card without one (`plateOf()` is the one place that decides who is shown a plate on a page; see "The historical plates").
  The choice paints the cards, the page's own card among them (`showsPlate` and `cardArtUrl` in `asset-packs.ts`): the plate stands beside that card or after what it says and never in its place.
  A visitor who has chosen nothing has the plates on the cards too (see "The display a visitor starts with"),
  so on the page of a bird that has a plate that visitor's card is painted with the plate,
  cut to the card,
  and the plate stands whole beside it;
  the card is another picture for a visitor who chose the silhouettes or Robbie's birds.
  Which cards have a plate is the `plates` entry of `extra-assets.json`,
  the pictures are `assets/cards/birds-plates/<id>.webp` and the credits `assets/data/plates.json`,
  fetched when the first plate is shown (`PlatesService`, which the credits list reads too).
  Without a plate the part is left out and the sheet is two columns (1152px at most).
  With one the sheet has a third column for it (1376px at most) from 1200px,
  and below that the plate stands after everything the card says:
  at the end of the page,
  or before the bird side on a page that has one.
  That is some way down:
  on the 575 pages that have a plate,
  as they open,
  the plate's frame begins 1.5 to 3.3 heights of the window down the page at 390×844 (1.8 on the middle one),
  0.8 to 3.0 at 768×1024 (1.9) and 1.1 to 3.9 at 1000×800 (2.5),
  measured on 12 Dec 2026.
  - **The answer comes in two steps, so that nothing moves.**
    At once the plate's place, without a credit (`credit: null`), and the credit when the file is there; if the file cannot be fetched the answer turns to `null` and the place is given up.
    A file that fails at once, as it does without a connection, takes the place away before the page is shown.
    One that fails once the page is shown takes it away in sight:
    from 1200px the sheet goes from three columns to two,
    and the card and the text beside it grow wider under the reader (at 1280px the card from 330 to 380px and the text's column from 496 to 640px);
    below 1200px nothing above the plate moves.
    The place cannot be kept for a credit that never comes, and the page does not wait for the file.
    The card beside the place is painted all the same, with the plate for a visitor whose display is the plates: a card's picture needs no file of credits.
    `app-page-plate` holds the picture's place,
    a frame of the shape of what the plate shows (next point),
    and puts the `<img>` in only when the credit is there and that place comes into view:
    a picture is never shown without its credit.
    For a visitor whose cards are painted with the plates, which is one who has chosen nothing, the file is the one the card above is painted with, and is downloaded for the card either way.
    For a visitor who chose the silhouettes or Robbie's birds it is a download of the page's plate alone,
    and putting the `<img>` in late saves it on a page whose plate never comes into view:
    below 1200px that is a page that is not read down to its plate.
  - **The frame has the shape of the bird, not of the picture.**
    A plate's picture is the card's picture box,
    446 by 684 pixels,
    and the cutter lays the bird into the part of it that the card leaves free:
    no bird is wider than 355 or taller than 340 of those pixels,
    and the rest of the file is transparent.
    On the card that is right; on the page the picture was drawn whole, and the bird filled between a sixth and two fifths of its frame (the Greater Roadrunner, then the widest bird of the pack, a sixth).
    So the frame takes the shape of the box around the picture's drawn pixels,
    with a margin of 5% of the frame's width on each of the four sides,
    and the picture is drawn larger than the frame,
    which cuts the empty part off ([src/app/page-plate/plate-frame.ts](src/app/page-plate/plate-frame.ts) has the rule, and `placing()` there says where the picture lies).
    A frame is never lower than half its width,
    and never taller than the picture's own shape,
    which is the frame every plate had:
    a bird that is wider than the first has more room above and below,
    and one that is narrower than the second has more room at its sides.
    **The frame's height is in the bundle, and the boxes are a file.**
    The page has to draw the frame at its height before any file is there, or everything under the frame would move when the height came.
    So the heights are in the bundle,
    one character for each plate,
    in the order of the card ids (`src/app/page-plate/plate-frames.json`;
    the character's code is the height in eightieths of the frame's width,
    which is why a frame's height is a whole number of those,
    and a bird has up to 1.25% of the width more room than its margins,
    above and below together).
    For every visitor that is 0.9 kB of the bundle, gzipped: 0.4 kB of heights, and 0.5 kB of code that reads them and lays the picture.
    The boxes in the place of the heights would have been 1.5 kB (four numbers a plate, in the order of the card ids, gzipped by themselves).
    The boxes are `assets/data/plate-boxes.json`,
    fetched with the credits by the first page of a visit that has a plate (`PagePlates`),
    and a plate is drawn once its credit and its box are both there;
    where the boxes cannot be fetched the answer turns to `null` and the place is given up,
    as for the credits.
    A pack that does not say where its birds are (the specs' stand-in packs) has its pictures drawn whole, in the picture's shape.
    **The picture is drawn larger than before**,
    by a factor of 1.1 to 1.9,
    and it has no more pixels than it had:
    in the 270px column an eighth more CSS pixels than the file has at the most,
    in the 320px column a third more,
    and on a phone 358px wide half as many again.
    The plate is at its widest, 400px, on a screen of about 432 to 760px (a large phone, a phone held sideways), and there it is two thirds more.
    The card's own picture, on the page and in the list, is the card component's and is drawn as before.
  - **A screen with more device pixels than CSS pixels is given a larger picture**,
    where the plate has one (442 of the 575; see "The larger picture" under "The historical plates"):
    `assets/cards/birds-plates/large/<id>.webp`,
    the bird's box alone,
    with up to twice the pixels a phone 390px wide draws of the bird.
    With the card's file such a phone drew the bird from a half or a third of the pixels its screen has.
    The card's picture is drawn larger than the frame,
    and the larger picture fills the place of the bird's box in it (`placingBox()`),
    so the two files lie in different places of the frame and the bird in the same one.
    **Which file is drawn and where it lies are therefore one answer, and the component gives it.**
    It asks the screen itself (`PLATE_SCREEN` in `plate-screen.ts`,
    a media query list for `(min-resolution: 1.5dppx)`,
    which is `DENSE_SCREEN` in `plate-frame.ts`,
    and listens for its changes) and draws one `<img>`:
    the file it chose,
    laid where that file belongs.
    Each of the two files has an element of its own,
    because an `<img>` that is handed another address goes on drawing the picture it has until the next one is here,
    and would draw it in the other's place meanwhile.
    **It is not a `<source>` with a media condition, a `srcset` or `image-set()`, and the stylesheet has no rule about the screen.**
    A browser follows such a condition with its stylesheet at once and with a picture's file when it has that file.
    The page was built that way first,
    with the `<source>`'s condition written a second time in the stylesheet,
    and paper counts as a dense screen:
    a page printed from a screen with one device pixel had the card's picture,
    whole,
    squeezed into the place of the bird's box,
    on the first print and on every second one after it.
    A window moved to another screen, or zoomed past one and a half, was open to the same.
    `test/plates-large.test.mjs` fails on a `<source>`, a `srcset` or a condition in the component's stylesheet, and on a second place that reads the plate's larger picture.
    **On its way to paper the page keeps the picture it has on the screen**:
    between `beforeprint` and `afterprint` the screen is not asked,
    because the answer is then the paper's and the other file would have to be fetched while the sheet is made.
    So a page printed from one device pixel has the card's picture where it lies on the screen, as before there were larger pictures, and one printed from a dense screen has the larger picture.
    `e2e/plate-large.spec.ts` prints fourteen of the pages that go to paper whole and have a plate,
    spread evenly over their list (ten whose plate has a larger picture, four whose plate has none; while fourteen pages had the bird side and a plate it printed them all),
    three times each from one device pixel and from two,
    and reads from the printed file which picture lies where (`e2e/pdf-pictures.mjs`):
    the bird is on the same place of the same sheet in all six.
    Tried in headless Chromium only: not with a print dialog, and not in Firefox or Safari.
    **On paper the plate stays whole on one sheet, with its credit under it** (`break-inside: avoid` on the plate's `figure`).
    A page that is printed whole, which is one with the bird side, was cut where a sheet ended: through the plate, which was then drawn on two sheets, or between the plate and its credit.
    The rule has no condition about paper, because the component's stylesheet has none: on a screen there is no sheet to end.
    Where the plate with its credit does not fit into what is left of a sheet, the two begin the next sheet and the foot of the sheet before stays empty.
    **On paper no room is held under the credit**: the page's print rules, in `bird-side.component.scss`, set `--caption-room` to nothing.
    The room is for a credit that arrives after the page is drawn, and nothing arrives on paper.
    Held, it was empty paper under the credit, and it made the plate with its credit too tall for what was left of a sheet on most pages.
    Of the fourteen pages that had the bird side and a plate on 6 December 2026,
    printed on Letter sheets without margins,
    six had the plate across the end of a sheet and five more the credit on the next sheet or over two sheets.
    With the two rules three plates stand where they stood, eleven begin the next sheet, and one page takes a sheet more.
    The same test holds it for each page it prints:
    the plate's picture once in every print,
    its frame (worked out from where the picture lies, by `plate-frame.ts`) inside its sheet,
    the credit's link to the scan's page under it on the same sheet,
    and no room under the credit under `print`.
    **A screen that changes under an open page** (a window zoomed past one and a half, or moved to another monitor) is followed by the same answer:
    the component draws the other file,
    as an element of its own,
    where that file belongs.
    `e2e/plate-large.spec.ts` changes the device pixels of an open page through the browser's debugging interface and holds the plate to it, to the larger picture and back.
    That interface alone tells no media query list of the change, so the test makes the window a pixel narrower and wide again after it; a real zoom and a second monitor were not tried.
    A screen with one device pixel to a CSS pixel asks for the card's file and nothing else, as before.
    The frame,
    the bird's place,
    the credit and everything around them are the same whichever file is drawn (`e2e/plate-large.spec.ts` compares every element's box),
    and nothing moves when the larger file arrives:
    the frame has its height before any picture.
    **A larger picture that does not arrive is given up** (`onLost()`):
    a visitor without a connection whose cards are painted with the plates has the card's file,
    which the card above the plate is painted with,
    and may never have asked for the larger one,
    and the frame would stay empty on exactly the screens the larger picture is for.
    The plate is then drawn from the card's picture, where that picture lies, and the credit says nothing of an upscaler.
    Until the larger picture is here or given up the frame is empty on such a screen,
    with its height held:
    the card's picture is not drawn in its place meanwhile,
    which would be a second picture to lay and to take away.
    The one thing a screen that is given an upscaled picture has more is the credit's line "Upscaled for Wingsearch",
    after the words the credit always had;
    where the plate has a column of its own the room held for the credit is enough for it,
    and below 1200px the plate is the last part of the page.
    **Nothing but this component names a larger picture**: the tiles of the list, the card on its page and the daily puzzle draw the card's pictures on every screen, and a test holds each.
  - **Where the plate has a column of its own, the room of its credit is held too** (`--caption-room`, set in `bird-card-detail.component.scss` and read by the plate's `figcaption`).
    That column is often the tallest of the three (in English on 245 of the 357 cards the pack first had, at 1200px),
    and the credit arrives after the page is drawn,
    so without the room the bonus cards and the rulings under the first rows moved down when it came.
    The room is the height of the longest credit in any language:
    322px on a bird's page,
    in the 270px column (1200 to 1423px) and in the 320px one alike,
    and 201 and 182px on a hummingbird's page,
    whose credit has no sentence about a beak.
    The longest of a bird's page is the credit of the Greater Roadrunner's plate, 321.5px in both columns (in the wide one in German and Japanese only).
    It is one of the six plates from Cassin's *Illustrations*: the book's title takes three lines, and after the ground comes the sentence about the copyright notice in the source's record of the book.
    And it is one of those of the six that were edited after the cut, which a credit says in a line more (21px; see "A plate can be edited after the cut" under "The historical plates").
    The Roadrunner's line names two things that were done, "background removed, edges softened", and takes two lines in either column (19px more).
    The White-Tipped Dove's credit (card 706) is as tall in the narrow column,
    321.5px,
    and comes to 283.8px in the wide one:
    its scan is under a licence that asks for credit,
    whose line also says what the edit did and takes three lines in the narrow column,
    it stands on the ground of the two years,
    whose sentence takes three lines there,
    and its plate prints another name than its card's,
    which is a sentence of two lines more.
    An edited plate of the six whose line is one line comes to 302.7px,
    which was the room (303px) while the Acorn Woodpecker's was the one edited plate of the six,
    and one that was not edited to 281.8px,
    which was the room (282px) before that.
    Three plates whose scan is under a licence that asks for credit come to those 281.8px in the narrow column: such a credit has a line more than the others, two lines of text (38px) in either column.
    So do some of the plates that were edited after the cut, in Polish, Portuguese or Ukrainian, and the tallest of them, the Violet-Green Swallow's, comes to 283.8px in Spanish, Dutch and Polish.
    The longest of a hummingbird's page are the credits of the hummingbirds whose scan is under such a licence, 200.4px in the narrow column and 181.6px in the wide one.
    The Crimson Topaz's (card 2032) is as tall,
    under no licence:
    its first line names two artists,
    and it comes to 200.4px in the narrow column in French,
    Polish and Portuguese and to 181.6px in the wide one in every language.
    Before the plates from books the room of a bird's page was 244 and 223px,
    and it was 264px while their credit said in a shorter sentence that the source states no rights;
    a hummingbird's was 142 and 123px before the plates under a licence.
    A usual credit is 120 to 155px shorter (on every eighth plate of the pack,
    in English and German,
    the middle one left 78px in the narrow column and 96px in the wide one,
    when the plates from books came and the room was 264px,
    which is 136 and 154px of today's),
    and that much paper stays empty under it;
    under a hummingbird's credit without the licence's line it is 59px more than before those plates.
    `e2e/plates.spec.ts` holds the longest credits in every language to those numbers and measures that nothing moves; a translation that makes a credit taller fails there, and the number is then raised.
    Below 1200px the plate comes after everything the card says, and on a page that ends there no room is held.
    A page that goes on with the bird side holds the room of the 270px column there too, at every width (see "The bird side of a bird's page").
  - **The credit under the picture** is the artist,
    the work and the year;
    for a plate whose painted scene was left out,
    the sentence that it was edited ("A painted scene is left out, and the credit says so" under "The historical plates");
    one line for where the scan is from (`Scan:` with the holder the scan's page names, then the source, or `Source:` alone; the source's name is the link to the scan's page);
    where the scan or the picture is under a licence that asks for credit,
    one line that says what this site changed in it and names whom the licence asks to be named and the licence,
    whose name is the link to its text,
    and for a ShareAlike licence the licence this site's picture is offered under,
    a link too (`LICENCE_LINES`, `OFFERED_UNDER`; see "The historical plates");
    where this site edited a plate without a licence after the cut,
    one line that says so and what was done (`EDITED_LINE`, `editedLine()`);
    the ground on which the plate is in the public domain (`GROUND_TEXT`);
    the other species on the plate;
    on a bird's page the sentence that the plate may face the other way than the printed card;
    and a "Plate credits" button to the list of every credit.
    `src/app/plates/plates.service.ts` is the one home of the credit's type and of these helpers, for the page and for the list.
  - No `prefetch` group of `ngsw-config.json` may reach a plate or the credits,
    and the pictures are a `freshness` data group and not hashed files (`test/card-page.test.mjs` holds both on the addresses; see "The historical plates" for why).
    The specs use a stand-in pack of two plates through the `PLATE_PACK` token.
- **The page shows what it holds once, when it is whole.**
  A symbol is an `<img>` that takes its room only when its file arrives, and a text is set anew when its font comes (every face is `font-display: swap`) and fitted anew after that (`FitTextDirective`).
  On a page drawn before those files were here,
  every arrival pushed what stood beside it:
  with the symbols held back until the page was drawn,
  259 elements of the Belted Kingfisher's page were somewhere else afterwards at 1280px,
  the beak on the card 58px further down.
  So `BirdCardDetailComponent.holdUntilWhole()` keeps the class `arriving` on the scroller until every `<img>` in the sheet has loaded or failed and `document.fonts.ready` has resolved,
  and two frames more,
  in which the texts are fitted.
  With that class,
  what the sheet holds is laid out but `visibility: hidden` (not `display: none`: a font is only asked for by a text that is laid out),
  so a visitor sees the bar and the empty sheet,
  and then the page as it will stay.
  The bar is not held back: its cross is set in a font the device has, so it is there from the bar's first frame, and a page that waits can be left.
  **A sheet that is still empty after half a second says so.**
  While the sheet is held back the page has `app-card-page-sign` in it ([src/app/bird-card/card-page-sign/](src/app/bird-card/card-page-sign/)):
  the card's name and "Loading…",
  in a font the device has,
  over the empty sheet.
  It takes no room and no press (`position: absolute`, `pointer-events: none`), and goes with the class `arriving`, in the frame the page is shown in.
  It is placed in the page's own box, which is a positioned box only while the sheet is held back (`:host:has(> .arriving)`).
  Left positioned on a page that is shown, a phone's browser drew some hundred pixels at the edges of the card's pictures a shade off, with nothing in another place.
  It is not seen at first.
  The half second is the delay of an animation of its stylesheet (`SAYS_SO_AFTER`), which the browser counts by itself, and not a timer of the page's, which a busy page comes to late.
  **It is counted from the first frame in which the page can be seen**: the sign gives itself the animation in its second frame (the class `counting`), not in its first.
  A page is put into the document in a frame in which it is not seen yet (its dialog fades in from the frame after),
  a stylesheet's animation counts from the frame its element is first given it in,
  and how long the browser takes to draw that unseen frame is the device's:
  with the processor slowed four times it was 0.3 to 0.5 s,
  so the sign came 0.1 to 0.25 s after the bar was first seen,
  and faintly on pages that were not late.
  The sign then fades in over 0.4 s, slowly at first (`ease-in`), so a page that arrives just after the half second has shown next to nothing of it.
  A page that is shown within the half second never shows it, and on an ordinary connection that is every page.
  A screen reader is told "Loading…" once, when the sign begins to show (`animationstart` fills a `role="status"` line that was empty until then), and not the card's name, which the dialog is named by.
  With reduced motion the sign does not fade: it is there when the half second is over.
  "Loading…" is a row of the `Other` sheet.
  The card's name,
  the line and what a screen reader is told each say when they are English (`[appEnglish]`):
  the name where the language file lacks it,
  as the bar's does,
  and the line where the language has no word for it,
  which today is every language.
  The sign has a stylesheet of its own, so that the page's does not grow past the size at which the build warns.
  One thing still changes a page that is shown: the words of another language, when they arrive after it (below).
  A page opened from the list whose files are all here is held for two or three frames.
  It waits like any other for a file the visit has not loaded yet:
  the first card of a visit for Jost's italic face,
  which the list sets nothing in,
  and any card for a symbol that nothing before it has drawn.
  With every answer held for 0.6 s,
  the first card could be read 0.8 s after it was opened and a later card with a new symbol after 0.7 s,
  against under 0.1 s for a card with nothing to wait for (one run each, in the test browser at 390px).
  A returning visitor's service worker has that face and the symbols, in `first-screen-fonts` and `first-screen-pictures`; how long the wait is with the worker was not measured.
  After `WHOLE_WITHIN` (3 s) the page shows what it has, so that a file that never answers does not keep a card from being read.
  A card has one such limit, however often it is handed to the page.
  **In another language the same card comes twice**:
  a card's address is opened with the English card,
  and `DisplayComponent` hands `showCard()` the same card again,
  translated,
  when the language file has arrived (the page tells it by the card's id).
  A page that is still held back goes on waiting, now for the symbols and the faces its translated words ask for, within the limit it began with.
  A page that is already shown is not taken away for it: its words change where they stand, and what moves then moves in sight, as everything did before pages were held back.
  The page does not wait for the language file itself.
  That is left open:
  it would be one more thing to wait for within the same limit,
  and it would need to be told when the file has failed,
  or every card of such a visit would be held for the three seconds.
  **While the next card is held back the keyboard focus is with the dialog.**
  What is not shown cannot keep the focus: with it on a link of the sheet, the browser handed it to the document when the page moved to another card, where the keys that scroll do nothing.
  `keepFocus()` gives it to the dialog's container for that time,
  as when a page opens,
  and the page gives it back when it is shown,
  if what had it is still in the page and the visitor has not moved it since.
  The cross of the bar is never hidden, so a focus that is on the cross stays there.
  **The page also waits for the file of the players' pictures** (`assets/data/community-art.json`, asked for once a visit):
  the "Fan art" part draws those pictures from it,
  and until then a bird the site has no other picture of says that it has none,
  so a page shown before the file had answered would change under the reader where the file has a picture of the bird.
  Every card after the first of a visit has the answer at once, and a file that cannot be fetched is an answer too.
  **A request that does not answer is waited for once in a visit.**
  One request serves the visit, so without a limit of its own a request that never answered held every card's page for the three seconds (3.0 s each for four cards of one visit, against 0.1 to 0.2 s).
  `CommunityArtService.art()`,
  which is what a page waits for,
  therefore answers with nothing once the request has been out for `ANSWER_WITHIN`,
  the page's own three seconds (`bird-card-detail.component.spec.ts` holds the two numbers to each other),
  counted from when the request went out and not from when a page began to wait.
  The first page of such a visit is held for its three seconds and the pages after it are not held for the file at all.
  The request goes on, and the part shows what it brings when it comes (see "The Fan art part of a bird's page").
  Not waited for: the bird's picture and the other backgrounds, which take no room, and the plate's picture, the pictures of the "Fan art" part and the species links, whose places are held.
  **What is under a closed fold is waited for too.**
  The tiles and the power in words are in the sheet while their fold is closed, and a browser asks for their symbols all the same, so they are among the `<img>` the page waits for.
  A reader who opens the fold gets its rows whole.
  `e2e/card-page.spec.ts` opens the fold at the end of each load of a bird with a power and requires every symbol of the power's row in the frame that first draws it,
  no request for a symbol or a font after that,
  and the row in its place some frames later.
  **A part added to the sheet that arrives after the page is shown needs its place held, as the links have theirs.**
  The bird side is the one part that has none, because it is the last part of the sheet (see "The bird side of a bird's page").
  `e2e/card-page.spec.ts` holds the symbols back for one card,
  the fonts for the next and both for the others,
  and the links for all of them:
  the page writes down every frame,
  none may show the sheet's content while a symbol or a font is outstanding (frames later than the page's three seconds are not held to this: what moves then is found by the other two rules),
  nothing inside the sheet may be drawn while the page is held back,
  and nothing may move when the links come.
  It holds a card opened from the list to the same frames, with the fonts held back.
  It opens a card's address in Polish with the language file held back until the page is shown,
  and then the faces the Polish words ask for:
  once the page is shown,
  no later frame may be without the sheet's content.
  And it moves an open page to another card with the focus on the cross, which must keep it, and with the focus on a link of the sheet, after which it must be in the page.
  It compares the place of every element before the links and after,
  because the browser's layout-shift entries are not enough alone:
  they leave out the first move of an element that was first drawn as the dialog began to fade in,
  and hold its later moves (measured on the built site; with the fade taken away, the first is reported too).
  While the page drew its content at once that was every element in it, which is why the same test, reading those entries only, failed only now and then on a page where things moved at every load.
  What the page writes down, frames and layout shifts, is `e2e/page-watch.ts`, and the plates' test of a credit that arrives late (`e2e/plates.spec.ts`) reads its layout shifts from it as well.
  A shift of something that is gone by the time the browser reports it counts as the page's only when it happened once the page was in the document.
  The plain summary a card's address is served with moves when the stylesheet arrives,
  the app takes it away when it starts,
  and the browser's report can come after that:
  counted as the page's,
  it failed both tests now and then.
  Which pictures and fonts are waited for, a file that fails, the three seconds, the card that comes again and where the focus goes are held by `bird-card-detail.component.spec.ts`.
  The cards in the list and the bonus card's dialog are still put together in sight; nothing holds them back.
- **Under the card is where a line is added.**
  `.card-wrapper` holds `.card-content` (the card) and then `<app-species-links>`;
  a line of another kind goes between the two,
  inside `.card-wrapper`,
  and is then as wide as the card:
  380px from 1200px (330px beside a plate up to 1423px),
  260 to 330px from 761px,
  and on a phone 88% of the screen less its 32px of padding,
  at most 400px (315px on a screen 390px wide).
  **The species links are a title and one line of links at every width, 74px in all**, because the page holds exactly that for them until they are known (`.rail.links-pending`).
  They used to wrap:
  on a card narrower than about 300px (a phone 320 or 360px wide, a window of 761 to about 1000px) the three links broke into two lines and everything under the card moved 28px when the file arrived,
  and on a card 400px wide a hummingbird's two links stood beside their title and gave 28px up.
  `SpeciesLinksComponent` now sets a line that is longer than the card is wide in smaller letters (`fitLine`, at once and not in a later frame, so the line is never drawn at the larger size first):
  13.5px on a phone 320px wide,
  14px at 761px,
  the stylesheet's 15 or 16px wherever the line fits,
  and 11px for the longest line there is (a "Wikipedia (English)" after the other two, in another language, on the narrowest card).
  A card that was drawn before its links were known keeps the place whether or not it turns out to have links (`.rail.links-late`):
  three birds have none,
  and so has every card when the file cannot be fetched,
  and giving the place up then moved everything under the card by 74px.
  A card reached once the file is here knows at once and has no place if it has no links.
  A line added under the card that arrives late needs the same.
  `e2e/card-page.spec.ts` holds the links back until the page is shown,
  at the widths where the card is narrowest and widest as well as the two usual ones,
  and requires every element of the page to be where it was once they have arrived,
  and no layout shift inside the page.

### The bird side of a bird's page

Some birds' pages end with "The bird",
and some hummingbirds' pages too (`src/assets/data/bird-side/index.json` says which):
the bird itself,
after everything the card says,
in ten sections in one order (a lead, size and look, habitat, food, nesting, behaviour, range with a map, conservation, fun facts, its names) and then the sources.
Some have fewer that stand, because their sources say nothing for a part: most of those have nine, and a few have eight or seven.
Such a page says so in the part's place,
with the part's heading and one fixed line,
or tells the part as one with another under a title of the two,
as a Range titled "Where it lives" tells the habitat,
and then shows no line.
Every statement has what it rests on behind a small "i".
Every other card's page is as it was and asks for nothing of the part.
A bird's page can also show a map of recorded sightings, in one frame with the range map of the part (the next section): 556 of the birds that have the part have one.
The first layout of this part, for three birds and from old books alone, is gone: the same three birds have the part in sections now.
The pages come in batches, and nothing here is written for a number of them: a test that goes over the birds reads the index, so a batch adds tests and no line.

- **A part is a page that was made, read and passed elsewhere, and the repository changes no word of it.**
  A page is made by the build in `scripts/bird-side/build/` (Python, standard library) where its pinned sources are:
  the articles of Wikipedia and the items of Wikidata as they were fetched,
  and the scans of old books.
  Those are never in a repository.
  The page's own sentences say what Wikipedia says in other words,
  each tied to the revision and the place of the sentence it rests on;
  Wikipedia's own words stand only in a block marked "Wikipedia · CC BY-SA 4.0";
  the conservation status is Wikidata's;
  a book's words are the book's own,
  proved letter for letter against its scan;
  a figure of an open data set (AnAge, CC BY 3.0) is the number of one cell of its row,
  set into a fixed pattern of this site's words that names the data set,
  and no page has such a line yet.
  What comes into the repository is a hand-over: the build, the pages, each bird's list for the map, the map base and the record.
  **`python3 -I scripts/bird-side/take-in.py <hand-over>` is the one way in**,
  and no file it writes is changed by hand:
  everything under `scripts/bird-side/build/`,
  `map/` and `record/`,
  `src/assets/data/bird-side/` and `src/assets/bird-side/`,
  and the three `bird-side-signs` fonts with their two licence texts in `src/assets/fonts/`.
  `scripts/bird-side/taken-in.json` has the SHA-256 of each, and `npm run test:data` holds each to it.
  The same command on a newer hand-over leaves the repository as that hand-over gives it, takes out what it no longer gives, and says what changed bird by bird; a second run changes nothing.
  **A file of a hand-over that the tool neither takes nor knows to leave stops it before it writes anything** (`TAKE` and `LEFT` in the tool).
  A `*` in a name of those two lists stands for one name and never reaches into a folder below,
  so a kind of file that a later batch brings in a folder of its own is asked about and never passed in silence;
  only a folder that is left whole is named with `**`.
  A third list,
  `NEVER`,
  stands over `TAKE`:
  a file that a name of `TAKE` fits is refused all the same when it is a book's text layer or scan record,
  a picture of a book's page,
  anything in a folder of pinned sources or a layer of the map's source.
  Do not loosen it;
  `test_take_in.py` plants a file of each of those kinds among the files that are taken,
  and a page's picture and a folder of sources where neither list speaks,
  and requires each refusal.
  **Never write a sentence about a bird into a template, a stylesheet, TypeScript, a bird's file or a language file**: it is changed in the build, where the sources are, read again, and taken in.
  A translation of a text of a part is no sentence of the site's own:
  it is shown only in the place of a text that the take-in wrote,
  it is found by that text,
  and it is changed in the language's pages memory (see "The part's texts in a language").
  [scripts/bird-side/README.md](scripts/bird-side/README.md) has the files, the tools and the licences.
  **A batch whose pages quote a book that no page quoted before brings that book into the front README's list**,
  which is written by hand and which a take-in does not write:
  `test/bird-side-books.test.mjs` fails until the list names the book as the pages' Sources give it.
- **Every statement has its record, and that is the rule of the part.**
  `scripts/bird-side/record/facts/<bird>.tsv` has a line for every statement and thing it rests on, and `record/texts/<bird>.tsv` one for every other text that is not a fixed word.
  `scripts/bird-side/check.py` reads what the site serves and fails on a statement without a line,
  a line without a statement,
  a changed word,
  a text that is neither,
  a line that no second reader has read true on the words it has today,
  a mark of a source that is not what the record says,
  a map that is not what the rule draws from the bird's list,
  a page without a map that does not say so in its Range,
  a row of names at the top that is not the parts that stand,
  a part that is marked as not written and has a statement on the page or a line of the record,
  and markup that could run or fetch anything.
  A fact of the kind `card` is held to the site's card data,
  and one sentence of it is the build's own:
  of a card of another kind than a bird card whose nest is none,
  a page says "The game card prints no nest type.",
  which the check takes from the build's page module (`sections.CARD_PRINTS_NO_NEST`) and never writes itself.
  Pages of hummingbird cards say it, and the check holds every other such fact to the card's own word.
  A line that rests on a row of an open data set (the kind `dataset`) is held from the record and the page alone,
  by the build's own module of it:
  which fact stands in which part,
  the fixed sum of a second unit in brackets,
  a pattern that a second reader read once for every line it makes,
  and never a "Source" that names a person.
  A statement of the data set rests on its row alone:
  the check looks at such a statement at the first of its lines that is of the data set,
  wherever that line stands among the statement's lines,
  and names a line of another kind of source beside it.
  The pinned archive of the data set is in no repository and the check reads none.
  No page has such a line yet.
  It also puts each page together again from the repository's pieces and holds it to the SHA-256 of the page that was handed over.
  `scripts/bird-side/test_check.py` plants faults in memory and fails on one the check does not name, at the statement, the text or the file where the fault has such a place.
  `scripts/bird-side/test_take_in.py` holds the way in itself, on a hand-over it makes of the repository's own pages.
- **Which checks run where.**
  In the workflow,
  in the job `bird-pages`,
  which runs `test/bird-side.test.mjs` by itself (the build job's `npm run test:data` leaves them to it; see "Deployment"):
  `check.py`,
  with the build's own tests of the map's rule,
  of every page's map and of the base's borders,
  `test_check.py`,
  `test_take_in.py` and `test_site_maps.py`.
  They are plain Python with no package and make no request, so the workflow's runner needs `python3` and nothing else for them.
  `check.py` names every test of the build's that skips itself, with the reason: the three that draw a page in a browser are not run there, and the browser tests run their measure.
  In the workflow's browser tests: the part as a browser draws it, and the build's measure of every map's pixels (`scripts/bird-side/site-maps.py`).
  **Only where the pinned sources are**,
  by hand (`BIRD_SIDE_SOURCES=<folder> python3 -I scripts/bird-side/with-sources.py`, which `test/bird-side-sources.test.mjs` runs when that variable is set):
  that the build makes the same files from the sources today,
  the build's own checker,
  which reads every line against the sentence it rests on and every second reading by the key of its grounds,
  with `--scrub <git ref>` that no sentence of an article stands whole outside a marked block in what is about to be committed,
  and with `--red` the build's planted faults.
  One test of the base's borders reads Natural Earth's layers (49 MB, not in the repository) and runs only with `NATURAL_EARTH_DIR` set; `check.py` says that it left it out.
  So the workflow cannot see whether a line is true to Wikipedia's sentence: it holds every page to the hash of the page that was passed where the sentences are.
  **Those hashes are a file of the repository, `scripts/bird-side/taken-in.json`, so they hold a page only against a change that leaves that file alone.**
  A change that rewords a statement in the bird's file,
  in its line of the record,
  in the build's spec and in the `line` of its second reading,
  and puts the hashes of `taken-in.json` right,
  passes `check.py`:
  the reading's key,
  which ties it to its grounds,
  is read only by `with-sources.py`.
  So a pull request that changes `taken-in.json`,
  or any file it lists,
  without being a take-in is for its reader to refuse,
  or to run `with-sources.py` on where the pinned sources are;
  nothing in the workflow does that for them.
- **Which birds have one is in the bundle; what a bird's says is fetched.**
  `src/assets/data/bird-side/index.json` (scientific name to file name) is imported, so `BirdSideService.sideOf()` answers `null` at once for every other bird and no request is made.
  That list is the one thing of the part that every visitor downloads,
  and it grows with the pages:
  at 568 birds it is 24.9 kB,
  and the first load is 7.0 kB more than it was at 392 birds (2.6 kB gzipped),
  some 40 bytes a bird.
  Keyed by scientific name, like the species links, because ids are positional.
  A bird's own file (56 to 128 kB, 7 to 21 kB gzipped) is fetched when its page opens,
  and with the first of a visit the part's style sheet,
  `assets/bird-side/part.css` (35 kB, 6 kB gzipped),
  as a `<link>`.
  A part is never drawn without its sheet.
  When either cannot be had the page is the page without the part, and the next page opened asks again.
  The file holds the part's markup (`part`), the boxes behind its small "i" (`boxes`), the fixed words in it (`labels`) and the names of the style sheets that only some pages have (`sheets`).
- **The markup does not go through Angular as HTML.**
  Angular's sanitiser would take out the map, the boxes and every mark the record goes by, and `bypassSecurityTrustHtml` would leave the page with no guard at all.
  `readPart()` in `src/app/bird-side/bird-side-markup.ts` reads the markup with the browser's own reader into a document of its own,
  where no script runs and nothing is fetched,
  holds every element and attribute to two lists,
  and only then moves the nodes into the page.
  One thing out of the lists and the whole part is refused, with a line in the console that says why: a part with a piece taken out would not be the part that was passed.
  The lists are the check's (`TAGS` and `ATTRIBUTES` in `check.py`), and `test/bird-side.test.mjs` holds the two to each other and the component to using no `innerHTML`.
  **A map's own `<style>` is read for what it may hold, not for what it may not.**
  A style sheet in a drawing holds for the whole page, so one that neither ran nor fetched anything could still restyle the page around the part.
  Each of its rules has to begin at a map (the map's class, the group of its lands, the id of a bird's own lands) and go down from there,
  and may set only a fill,
  a stroke and how the map lies in its place (`MAP_SELECTOR`, `MAP_PROPERTIES` and `MAP_VALUE`, the same in the app and in the check).
  A newer hand-over whose maps set something else is refused by the check when it is taken in, and the lists are then widened in both files, on purpose.
  It is safe because only files of the repository's own making go that way, each held to the record before a commit can be merged: no text of a visitor, of an address or of another host.
  `e2e/bird-side.spec.ts` plants a script, a handler and a `javascript:` link in a bird's file as it is served and requires that nothing of the part is drawn and nothing runs.
- **The frame is the site's, and it is small.**
  `BirdSideComponent` writes no word.
  It gives the part the site's fonts by the names the site's stylesheet has for them,
  takes away the ground a handed-over page lies on,
  holds the part to 1064px,
  the width it has on a handed-over page,
  and says `lang="en"` on its element.
  The part's style sheet is the pages' own,
  with every rule put under `app-bird-side` and every rule for a width of the window moved by 28px from 760px up (`SHEET_TAKES_MORE` in `scripts/bird-side/pieces.py`):
  the site's sheet takes that much more of the window than the page a part was made on,
  so the part changes its layout where it is as wide as it was there.
  `test/bird-side.test.mjs` reads the number from both stylesheets.
  `e2e/bird-side.spec.ts` lays the site's part beside the passed page, element for element, at the widths where the layout changes.
- **Light only.**
  A handed-over page turns dark with the visitor's device.
  The site has one theme, a light one, so `take-in.py` leaves the dark rules out of the style sheet the site serves; a dark part inside a light page cannot happen.
  A dark theme would be the whole site's, and is not this part's to bring.
- **The fixed words are rows of the sheets; a page's own texts are lines of a pages memory.**
  The site's own words in a part (a section's name, "Close", "About this map") are the lines of `scripts/bird-side/build/page/sections/labels-approved.txt`.
  Each is a row of the `Other` sheet and of every language file (`scripts/bird-side/add-labels.py` adds them,
  and after them the words of the maps of recorded sightings,
  from a list of their own;
  the workbooks are binary and do not merge,
  so after a merge that brings other rows take the other side's workbooks and language files and run it once more).
  The component hands the translation only what a bird's file names under `labels`, and follows the language when its file arrives late or is changed.
  None is translated today.
  Three lines of the list are words of the frame a page was made in and are drawn nowhere on the site; the test names them.
  The list is the build's, for every page it can make, so a line can be a row before a page draws it (a unit no figure has yet); the test says how many such lines there are and pins none.
  A page's own texts, its titles among them, are no rows.
  They are English in a language that has no translation of them,
  which today is every language of the site,
  and nothing a visitor sees says so:
  the element carries `lang="en"`,
  for a screen reader and a translating browser.
  A language gets translations of them with a pages memory, and a text that has one is shown in it (the next section).
  A fixed word that the language has is not English either, so its element says the site's language (`lang="de"`) for as long as the word is shown in it (`relabel()`).
  A translated name of a control or of a region (`aria-label`) cannot say it: its element holds texts of the part.
- **The small "i" opens the browser's own popover; no script of the site opens or closes a box.**
  A box is an element with `popover` and its "i" a button with `popovertarget`, as on the handed-over page.
  Two things about it are the site's.
  Escape closes an open box and would close the card's page with it,
  because the page is a dialog that listens for the same key:
  the component stops the key on its way down while a box is open,
  and does not cancel it.
  And a press beside an open box that lands on the page's ground closes the box and not the page (`boxOpen()` in `BirdCardDetailComponent`).
  A browser that does not know the popover (Firefox before 125) gets the part without the boxes and their "i"; every source is still named in the list at the end.
  **On a phone the box behind a wingspan can be narrower than a word in it**: the address that Wikidata names as its source, which has no place to break.
  On some pages the box then scrolls sideways by 2 or 3px (the Red Crossbill's and the Bearded Reedling's first, at 390px).
  On the Eurasian Wryneck's page the box also holds the address of an archived copy of that source,
  a word that is longer than a box is wide on any screen:
  it scrolls sideways by 316px at 390px and by 124px in a window 1280px wide.
  The Willow Tit's box holds such an address too, and scrolls by 327px and by 135px.
  One box that scrolls is behind another statement:
  on the Pheasant Coucal's page a habitat of Wikidata's has an address of the IUCN Red List as its source,
  and its box scrolls sideways by 47px at 390px.
  The box behind the conservation status on the Baird's Sparrow's page and on the Neotropic Cormorant's is of that kind (49 and 51px).
  A third kind is the box of a passage of a book that runs over two pages of its scan:
  the line under the passage that leads to the two pages does not break,
  and the box scrolls sideways by 85px at 390px (one box of the Emu's page, two of the Twite's, one of the Green Pheasant's).
  That is the pages' own style,
  so it is not mended on the site:
  `e2e/bird-side.spec.ts` pins each such box by name (`KNOWN_TO_SCROLL`, and `KNOWN_TO_SCROLL_IN_A_WIDE_WINDOW` for the ones that scroll there too),
  fails on a box that is not pinned,
  and fails on a pin whose box no longer scrolls.
  **The CDK's overlay itself carries `popover`**, so a test that looks for a box asks for `app-bird-side [popover]`: `closest('[popover]')` is true of every element of a card's page.
- **A page with the part has three `navigation` landmarks.**
  A passed page ends, before its sources, with its own row of links to eBird, All About Birds and Wikipedia, under the name the species links under the card have.
  For every bird they are the addresses of the site's species links in English, so on the site the links stand twice: under the card, in the reader's language, and at the end of the part.
  The third is the row of the parts' names.
  A test that means the species links asks for `app-species-links`, not for the page's one `navigation`.
- **A name of the row at the top scrolls the page; it adds no entry to the history.**
  The page scrolls inside the dialog under a bar that stays, and its address is the card's, so the component scrolls the section under the bar itself and gives it the keyboard.
  The link's `href` is the card's own address (`card/<id>`, with what the address bar holds of the view) and the section's fragment,
  for a reader who opens it in a tab of its own;
  a page that is opened with such a fragment does not scroll to it.
  It is the card's and not the address bar's,
  because the two differ in one place:
  a guessed bird's card is open over the daily puzzle at the puzzle's address,
  and with the address bar's a name opened in a tab of its own opened the puzzle and not the bird.
  A link that leaves the site (to Wikipedia, Wikidata, the Internet Archive, the licences) opens a tab of its own with `noopener noreferrer`, like a ruling's source.
- **A picture and the lands of the map are asked for when their place comes near, by an observer of the component's own.**
  The part is at the end of a long page.
  Each picture has its place with its size from the start, an `IntersectionObserver` rooted in the page's scroller watches the places, and a file is asked for when its place is within 300px.
  The address is written in one piece, `assets/bird-side/${place.dataset.figure}.webp`, for `test/offline-pictures.test.mjs`, which leaves these pictures to the visit.
  **The lands are one file for every bird**,
  `assets/bird-side/map-base.svg` (606 kB, 243 kB gzipped):
  a part's map holds its own places and two marks,
  and the lands are put between the marks when they arrive.
  Until then the map shows its sea, its places as a list and its legend, and nothing moves when the lands come.
  The file is kept for the visit, and by the browser after it.
- **The map draws the coast and no border.**
  An area is filled or it is not; no line stands between two countries, and no map of a border is drawn anywhere, in a fixture or a picture of a report either.
  `scripts/bird-side/map/RULE.md` has the rule, and `map/areas.json` pins the four layers of Natural Earth the base is built from by address, size and SHA-256.
  `check.py` runs the build's tests of the rule and of every page's map.
  `e2e/bird-side.spec.ts` holds every bird's map on the site to having no stroke but the coast's and the rings round small areas,
  and hands a picture of each map,
  as it stands in the page,
  to the build's own measure (`scripts/bird-side/site-maps.py`):
  along every edge two areas share and away from the edges,
  no pixel may have another colour than it must have.
  What is compared on a map is worked out by the build's tool,
  and nearly all of that work was one question,
  which paths hold a point:
  `site-maps.py` answers it sooner and the same,
  and `test_site_maps.py` holds its answer to the build's.
  The measure's floors,
  so many pixels compared for each picture,
  hold for the maps of a test together,
  four or five of them,
  because the maps are dealt evenly over the tests:
  a batch can bring small maps to stand together in a test,
  which then falls under a floor with no pixel wrong and says nothing against a map (`e2e/README.md` has the numbers).
  It tries the measure with a land a shade off its colour, never with a drawn line, and the look at the lines with a stroke as clear as glass.
- **After the part comes one line of the site's own**: "Something wrong or missing here?" and the link to the form that corrects a page (`app-correct-page`; see "A bird's page proposed by players").
  It is no part of the part's markup, which is a page that was passed elsewhere and of which the repository changes no word.
  The page hands the frame a template (`after`),
  and the frame puts what the template draws after the part's nodes,
  inside its own element,
  in the step that draws the part,
  and takes it away with the part.
  So no frame has the part without the line, the part's element is still the last of the sheet, and the record's checks read what they read before: a bird's file, where the line is not.
  A map that stands alone and a part that is refused are followed by nothing.
  A text of the line that the language has says the site's language on its own element, as a fixed word of the part does (`relabel()`), and a text it lacks is English like the part around it.
  **Its link is underlined, as the links of the part's sources are, and has no arrow of a link that leaves the site.**
  That arrow is a picture whose file carries an id,
  a page draws it elsewhere (under the card, in the fan art),
  and no id inside the part's element may stand twice in a page:
  the lands of a map are found by theirs.
  `e2e/map-two-views.spec.ts` looks for such an id, and found the arrow's while the line had one.
  **Whatever else the frame is handed to put after the part brings no id that the page has elsewhere.**
  The line is not printed.
- **A part that is not written says so, and the frame adds the way to propose it.**
  A page of the build can show a part of which the bird's free sources say nothing as its heading and one fixed line, "Not written yet: no free source was found for this part."
  The section is marked `data-unwritten` with the part's name, names a form in `data-propose`, and has no name in the row at the top: the check holds that row to the parts that stand.
  The check does not take the mark at its word: a section under it has no statement, and the record has no line in its part.
  The line is the page's own, a fixed word of the build's list.
  Pages of the repository mark parts that way, and the build's list holds the line: `test/part-proposals.test.mjs` says how many pages mark how many parts when it runs.
  A part that a page tells as one with another is no such part: the section that tells it says which (`data-with`), under a title of the two, and the page shows no line and gets no link for it.
  The frame's link is tried on those pages and on a made-up part.
  **The link under it is the site's**: "Propose this part", which the frame puts after the line, inside the section, in the step that draws the part (`proposals()` in `BirdSideComponent`).
  It leads to the form that corrects a page, by the address the line after the part has (`correctPageUrl`): the card's English name and its id, and nothing of the part or of the visitor.
  It opens a tab of its own with `rel="noopener noreferrer"`, and its name for a screen reader names the part and says that it opens GitHub in a new tab.
  A section that names another form than the one this site has gets no link, and neither does a part that is drawn for no card.
  The link is no part of the page that was passed:
  the record's checks read a bird's file,
  where it is not,
  and the browser test that lays the site's part beside the passed page takes the link's line out first.
  **A press on it is counted as a press on the line after the part is**:
  by the one name of a page's ways to a form,
  `bird-page-form`,
  and after it by the form it leads to,
  the correcting form (`PROPOSE_FORM` in `part-words.ts`; see "The count without cookies").
  The link is made in code and has no template to say a name in,
  so the part's one listener says it,
  and knows the link by its class,
  where it would otherwise take it for a link that leaves the site and count it as a source.
  The count is told nothing of the part or of the bird, and a press on this link and a press on the line after the part are one count.
  Its words are `PART_WORDS` in `src/app/bird-side/part-words.ts`:
  "Propose this part" is a row of the `Other` sheets that `scripts/bird-side/add-labels.py` adds with the pages' fixed words,
  translated in no language,
  and "opens GitHub in a new tab" is a row the sheets had.
  A word of the link that the language has says the site's language, as a fixed word of the part does.
  The link is not printed.
- **A page can be without a map.**
  Where no sentence of a bird's article names a land that the map has,
  the build draws no map:
  the Range has its lines and,
  in the map's place,
  one note that a land for the map was looked for and not found,
  and no list for the map lies beside the page.
  `take-in.py` takes such a page, and refuses a list beside it, a page that draws a map without its list, and the lands of a map on a page that draws none.
  `check.py` holds such a page to saying so once, in its Range and in its record, and to holding nothing of a map, the map's credit in its sources included; a page with a map must not say it.
  The frame draws such a part as it is: it finds no map and asks for no lands.
  A map of recorded sightings of such a bird would stand in a section of its own at the part's end (`framed()`), which was read in the code and not tried.
  The browser tests of the maps go by the birds that have a list for the map (`WITH_A_MAP` in `e2e/bird-side.spec.ts`).
  **No page of the repository is such a page yet**: the rule was tried on a page that the tests make of one that has a map.
- **What a page with the part costs** (measured on 6 Dec 2026 at a server that answers as Pages does, gzip and `max-age=600`, for the Trumpeter Swan, the Red Junglefowl and the Sri Lanka Frogmouth):
  opened and not scrolled,
  15 to 21 kB more than a page without the part (the bird's file and the style sheet);
  read to the end,
  258 to 334 kB,
  of which the lands are 243 kB and a book's picture up to 70 kB.
  For all 568 birds of 10 December 2026,
  by the sizes of the files gzipped as Pages serves them:
  opened and not scrolled,
  13 to 26 kB;
  read to the end,
  258 to 404 kB,
  with a book's picture of up to 134 kB.
  A second visit inside the browser's ten minutes asks the server for nothing, and after them every file is answered with a 304.
  The next bird of the same visit costs its own file.
  A page without the part asks for no file of it, and for the same files with 568 birds as with 392: what it pays is the list in the bundle (above).
  The bundle had become 26 kB smaller (4 kB gzipped) when the first layout went.
- **Nothing of the part is fetched ahead of time.**
  No page of the build names one of its files,
  and the service worker has them in no list:
  `ngsw-config.json` takes `/assets/bird-side/**` and `/assets/data/bird-side/**` out of the files it lists by hash and keeps them as a `freshness` data group,
  as it does the plates,
  because at 747 birds a line each would be a list every visitor's worker downloads.
  A visitor without a connection has the parts of the pages they have read.
  `test/bird-side.test.mjs` holds the configuration and `tools/card-pages/bird-side.test.mjs` the build.
- **The part is held back with the page, and comes without a place held for it.**
  A page holds back what its sheet holds until the card's symbols and the page's fonts are here (see "A bird's page"),
  and the part is a part of the sheet:
  when its file arrives while the page is held back it is laid out and not shown,
  and shown with the rest.
  Nothing in the part's style sheets may set `visibility`, or a piece of it would be drawn through that; the data test holds both sheets to it.
  When its file arrives after the page is shown, the part comes in at the end of the sheet.
  It comes once the answer about the bird's map of recorded sightings is known as well (the next section), so that the frame of the two maps is there when the part is first drawn.
  Its place is not held: how tall the part is, is in the file, and it is some thousands of pixels.
  It is the last part of the sheet, so nothing moves for it.
  **A part added after the bird side, or the bird side moved up the sheet, would move with its arrival.**
  `e2e/bird-side.spec.ts` holds both orders on three birds, and with the historical plates chosen on the one of them that has a plate.
- **Under a plate, the room of the plate's credit is held.**
  A bird's plate stands above the part below 1200px, for every visitor, and its credit arrives after the page is drawn (see "A bird's page").
  So on a sheet that has the part (`.sheet:has(> .bird-side)`) the page holds the credit's room below 1200px as well: the room of the plate's narrowest column, the 270px one, at every width.
  The number is that column's own for a bird's page, written a second time at the end of `bird-card-detail.component.scss`.
  A hummingbird's page that has the part holds the same room, the bird's, which is more than a hummingbird's credit takes.
  `test/bird-side.test.mjs` fails when they differ, so **a plate import that raises the column's room raises the room there in the same commit**.
  `e2e/bird-side.spec.ts` holds the credit back,
  lets it go and requires every part of the sheet to begin where it began:
  for every bird at the widths of each layout in English,
  and in every other language for one bird of every twenty on a screen 320px wide,
  where the test then goes on to the other birds of its twenty and holds each credit to the room that page held before its credit came.
  The visitor of those tests has the plates stored as their choice,
  so their cards are painted as the cards of a visitor who chose nothing;
  `e2e/display-and-plate.spec.ts` holds a late credit for a visitor who chose the silhouettes,
  on every sixth of those birds.
- **On paper.**
  A card's page is a dialog the size of the window with a scroller in it, so a printer gets its first screen; that is still so for a page without the part.
  Where a page has it,
  the print rules of `bird-side.component.scss` let go of the dialog,
  the scroller and the pinned list (`html:has(app-bird-side)`),
  and the page runs over as many sheets as it needs,
  without the small "i" and the row of names.
  They are global rules written from the component's stylesheet (`::ng-deep`), and not in `styles.scss`, on purpose: there they would be in the critical CSS of every card's page.
  The pictures and the lands are asked for at `beforeprint`.
  A historical plate stays on one sheet with its credit, and the room a screen holds under that credit is let go (see "A bird's page").
  Not checked with a print dialog, and not in Firefox or Safari.
- **Eight signs come from fonts of the part's own.**
  The books' signs for female and male, an arrow, a square, a fraction and three Greek letters with their breathings are in none of the site's text fonts.
  The build made three small fonts for them from Source Code Pro and Cantarell (`bird-side-signs-a`, `-b` and `-c`, a `unicode-range` each, declared in the component's stylesheet),
  so a page without a sign asks for none.
  `test/fonts.test.mjs` holds every letter and sign the parts use to a glyph in the faces of the part's font list,
  and `e2e/bird-side.spec.ts` fails on a text drawn by a font of the device and on a font the part alone asks for that is not one of the three.
  The headings' face has no no-break space,
  which ties an "i" to a number;
  the frame declares the same file once more for that one character (`Bird Side Head Space`),
  or the space came from a font of the device.
- **No page of the site asks another host for anything because of it.**

### The part's texts in a language

A part "The bird" is English.
A language can have translations of a part's texts, and the site then shows each text that has one in the place of its English text, with one small mark at the part's head.
**No language has any.**
No language has a pages memory, so every language shows every part in English, as before, and asks for nothing it did not ask for.
What is here is the door: the form of the memory, its builder, the files it makes, what the site does with them and the mark, built and held with a language that is made up.
On the English site nothing is different: the part's files are the same byte for byte and a page asks for the same files.

- **A translation is no sentence of the site's own about a bird.**
  It stands in the language's pages memory,
  `i18n/tm/<code>.pages.jsonl`,
  beside the English text it was made from;
  the site shows it only in the place of that text,
  which the take-in wrote,
  and finds it by that text.
  So a statement that a later hand-over rewords is shown in English until its line has followed, and no word of a part is changed for a language: a translation is changed in the memory.
  A line is a line like any other of a memory (see "The translation memory, and the files built from it").
  Its kind is `page.` and the mark of the text's element,
  without `data-`:
  `page.fact` a statement,
  `page.label` a title of the page's own,
  `page.area` a place of the map,
  `page.source` a citation,
  and so on (`MARKS` in `scripts/i18n/pages.mjs`).
  Its English is what the element holds, written one way: the text with `&amp;`, `&lt;` and `&gt;`, and the tags inside it as they are (`<small class="q">about </small>12–26<small>°</small>`).
  A line without `ctx` is the text of every bird's page that has that English.
  A line with `ctx`, the card's English name, is that bird's own and is taken first, but a person's line is taken before a machine's whichever of the two it is.
  `node scripts/i18n/pages.mjs --texts` lists every text a line can be written for, in that form, one a line.
  `--marked` lists every marked text the builder's reader finds on a bird's page, in the page's order, each with whether a line can be written for it there.
  **A plain line is built on every page that has its English**:
  one machine's line for the citation "Wikipedia" names every bird in the language's file and puts the mark on every part,
  for that one word.
- **What never has a line.**
  The source's own words (`NEVER`): a passage of Wikipedia or of a book, a book's exact words where they stand as a statement, and the name of a licence.
  They are shown as they were written, in every language.
  **A text that the page sets between quotation marks, whatever the record calls it**: quoted words are the source's own, and the mark's box says so.
  The builder's reader says which texts those are (`quoted`, in `textsOf`):
  an opening mark stands before the text's element with no closing one after it,
  or a closing mark after the element before any opening one.
  The places that Wikipedia names in a map's legend stand so (1,114 statements on 9 December 2026), and so does every book's and every article's quoted sentence.
  **A word or two of Wikipedia's that the page sets without quotation marks,
  as under a food picture,
  can have a line**,
  and so can the word the game card prints,
  for the printed card's own word in the language (the record's kinds `wpw` and `card`).
  A text that one page has both ways has no line on that page.
  Whether a word of Wikipedia's should have a line at all is for the site's owner to rule:
  the Sources of most parts say that the few words of Wikipedia's under a food picture are Wikipedia's own,
  and refusing them all is one word of `NEVER.facts` in the builder.
  The site's fixed words in a part, which are rows of the `Other` sheet and are translated there.
  And a text without a letter, the "1,000" of a scale: a figure is shown as it was written.
  The builder fails on a line for any of the four, and names it, where no bird's page has the line's English as a text that can have one.
  It fails as well on a translation with a tag or a symbol that its English text does not have,
  on one without a tag that it has,
  and on a `<` that is no part of such a tag:
  a tag is what makes a unit's sign small,
  and the site puts a translation through the part's own reader of markup.
  Not built, and no fault: a line whose English no bird's page has, an `orphan`, and a machine's line of a text that `i18n/tm/<code>.english.jsonl` says stays English.
  **The builder does not hold a translation's figures or names to its English text's**: that a translation says what its English text says is for whoever makes the memory.
- **The built files are a file a bird and a language, and they are not committed.**
  `src/assets/data/bird-texts/<code>/<bird>.json` holds the bird's English texts that have a line,
  by kind and by English,
  each with its translation and who made it (`m` a machine, `c` the people, as in a language file),
  and `rest`,
  how many of the page's texts that can have a line have none.
  `npm run i18n:pages` builds them from the memories, and `start`, `build`, `build-local`, `build-pages` and `build-preview` begin with it.
  So a build has the files its memories make, and a file that no memory makes any more is taken out.
  The folder is in `.gitignore`: the memory is the committed copy, and a second copy would be megabytes a language in every pull request that changes a translation.
  With no pages memory the command says so and writes nothing.
  It writes a file only where the file is not what the memory makes.
  **With `docker compose up` the container has `src/` read-only**, so there the builder can write nothing: it says so, leaves the files as they are and the dev server starts.
  It asks whether the folder can be written to before it writes (`writable()`),
  because what a refused write is called depends on how it was tried:
  on a file system that is mounted to be read only,
  Node refuses to make a folder with those above it as if a folder were missing (`ENOENT`),
  and until 10 December 2026 the builder took only `EROFS` for the case and stopped the dev server on a checkout that had never built the files.
  Once a language has a pages memory, a part whose file was not built outside the container is then shown in English there: the site asks for the file and does not get it.
  That was tried with a made-up memory and `src/` bound read-only in a mount namespace,
  with the files' folder not there,
  and with a folder without its write bit,
  which the data test does again;
  it was not tried in a container.
  **It is one of the two scripts of `scripts/` that a build runs**: the other, `scripts/i18n/sheets.mjs`, is the last step of `build-pages` and `build-preview`.
  It is plain Node with no package, reads files of the repository and makes no request.
  The folder is none of the take-in's, which owns its folders whole and takes out of them what a hand-over does not give; `test/bird-side.test.mjs` holds the two apart.
- **A memory has a cap.**
  The builder fails on a pages memory whose file is more than `BYTES_A_BIRD` bytes for each bird of the part's list, builds nothing of it and says both numbers.
  The number stands once, in `scripts/i18n/pages.mjs`.
  A memory that has a line for every text of every page, the citations among them, comes out over the cap, and one without the citations under it.
  That was measured on a made-up memory on 10 December 2026,
  with 392 birds and a cap of 12,152,000 bytes:
  a plain line by a machine for each of the 43,080 different texts,
  each translation its English text and four characters more,
  is 13,048,307 bytes,
  and without the 18,367 citations 7,040,825.
  It was not measured on a real memory, because there is none, and a real translation is longer than its English.
- **The language's own file says which birds have a file**:
  the parameter `Translated bird pages`,
  a list of the birds' file names,
  which the builder of the language files writes from the pages memory and leaves out where the memory builds nothing.
  So the site asks for a file of texts only in a language that has them and only for a bird it has them of.
  In English, in a language without a pages memory and for every other bird no request is made.
  **Once a language has a pages memory,
  a take-in is followed by `npm run i18n`**:
  the list is made from the memory and the birds' files,
  so a batch that brings a bird whose page has a text of a plain line,
  or rewords the one statement a bird had a line for,
  changes it,
  and `test/i18n-files.test.mjs` is red until the language files are made again.
  `scripts/bird-side/README.md` names the step where it describes the take-in, and `test/bird-side.test.mjs` holds it to that.
- **The texts are asked for with the bird's file** (`BirdTexts` in `src/app/bird-side/bird-texts.service.ts`, from `BirdSideService.sideOf()`), once for a bird and a language in a visit.
  A part waits for them no longer than the page's own three seconds (`TEXTS_WITHIN`) and is then drawn in English.
  The request goes on, and the texts are shown where they stand when it answers: nothing above the part moves for them.
  A file that cannot be had leaves the part English, with no mark, and the next page asks again.
  What the service hands out are signals.
  On a card's own address the language's file arrives after the part is drawn, and a language can be changed with a page open: the part's texts are then drawn again (`retext()` in `BirdSideComponent`).
- **A text that has a translation is shown in it and says its language.**
  The part's element goes on saying `lang="en"`.
  Each element whose text is shown in the language says the language and its direction (`lang`, `dir`), as a fixed word that the language has does.
  A translation is read as the part itself is (`readPart()`): by the browser's reader into a document of its own, held to the tags of its English text, and moved into the page as nodes.
  Nothing is written with `innerHTML`.
  A translation that does not fit is not shown, and its text stays English (`fitsText()` in `bird-texts.ts`).
  `src/app/bird-side/bird-texts.fixture.json` is one list of examples for the builder and for the site: which texts a piece of a part's markup has, and which translations of a text fit.
  **A new way for a translation to bring markup goes into that list first.**
  **Only what an element holds is translated.**
  A name for a screen reader (`aria-label`, "Where this is from: …"), a picture's `alt` and a map's `<title>` stay English.
- **The mark** is `app-bird-texts-note` (`src/app/bird-side/bird-texts-note.component.ts`): the site's `info_outline` icon, once a part, at the end of the part's first line.
  It is the site's frame's and stands in no part's markup: `BirdSideComponent` makes it and puts it before the part's first element.
  It is there only while the part has a machine's text to show, so a part that is English has no such element.
  It floats at the end of the line that holds the part's first word and is no taller than that line, so every text of the part stands where it stands without the mark.
  Its box says "A machine translated these texts about the bird.
  They may be wrong.
  Names,
  quoted words and figures are the sources' own.",
  then,
  only where the part also shows texts in English,
  "Texts not yet translated are shown in English.",
  and "The English texts were checked against their sources;
  the translation was checked against the English only,
  by machines."
  **The second sentence is about the texts that can have a line and have none** (`rest` of the bird's file).
  It is not there for what stays as the part has it by rule: the sources' own words, the figures, and the site's fixed words in a part, which are rows of the `Other` sheet.
  No language has those rows translated,
  so a part with a line for every text still shows its sections' names in English,
  and the box does not say so:
  those rows are for a translator to have before a language gets its first pages memory.
  Under them is a button that shows the English texts in place, and back.
  Nothing is asked for then: the English text is the part's own.
  Beside it is the button to the form for a better translation,
  which is handed the language,
  the card's English name and number,
  and "The bird" as the name of the text (see "The form for a better translation").
  How the box opens and closes is `NoteBox` (see "The note beside a ruling").
  So Escape closes the open box and the page stays,
  and the next Escape leaves the card;
  a press on the page's ground beside the sheet closes the box and leaves the card in the one press,
  as with the site's two other notes,
  because a press anywhere else closes a note before the page hears of the click.
  The note's words are the site's and go through the lookup.
  Three are rows of the `Other` sheet that came with the note (`BIRD_TEXTS_WORDS` in `bird-texts-words.ts`;
  `scripts/i18n/add-page-strings.py` adds them to the workbooks,
  only adds,
  and can be run again),
  and the others are rows the sheets had,
  the names of the note on a card's texts.
  The note's element says the site's language inside the part that says English, and a word of the note that the language lacks says that it is English.
  A finger has 44 by 44 pixels around the mark.
  On paper there is no mark.
- **The headings' faces.**
  A part sets its headings in the cards' title face, which has Latin letters.
  After it,
  and after the part's own space,
  the frame's list names the site's second face for headings,
  Amatic SC,
  which has Cyrillic ones (`--head` in `bird-side.component.scss`; the part's style sheet is the take-in's and was not changed).
  The second face stands after the space on purpose: it is declared for every character, so before the space it took the space, and that cost every visitor its file.
  After it an English part asks for the files it asked for before.
  `e2e/bird-texts.spec.ts` draws every character that any bird's English part sets in those faces, on one page, and fails when the second face's file is asked for.
  **Which alphabets the site's own faces draw is one list**, `READY_ALPHABETS` in `e2e/made-up-bird-texts.ts`.
  Latin letters, with their marks, are drawn by Jost in a statement and by the cards' title face in a heading.
  Cyrillic letters,
  with the ones Ukrainian adds,
  are drawn by Jost and its two `ukrainian` files in a statement and by Amatic SC in a heading;
  `ґ` alone is no letter of Jost's files and is drawn by Open Sans,
  in another shape among its neighbours.
  **Greek is not on the list**: a statement's Greek letters are drawn by Open Sans, and a heading's by a font of the visitor's device, because neither face for headings has them.
  `e2e/bird-texts.spec.ts` asks the browser which face drew each letter of the made-up texts,
  fails on a letter of a listed alphabet that the device draws,
  and fails as well when the site's faces have come to draw an alphabet that is not listed,
  so that the list is put right.
  **A language whose alphabet is not on the list is not ready for a pages memory.**
  **Japanese is not on the list, though the site has a family of its own for it** (see "A script that the text families do not hold has a font of its own").
  A list of families draws a script's letters in that family only where the list names the script's property,
  and the part's two lists,
  `--text` and `--head`,
  do not:
  they are among the lists that `test/fonts.test.mjs` leaves as they are.
  The family's file is cut to the characters of the language's file, of its species links and of its name, and nothing reads a pages memory for it.
  So a Japanese text of a part would be drawn by a font of the device.
  A Japanese pages memory needs the two lists to name the property, the family's file to hold the memory's characters, and Japanese letters in the test of the letters.
  **The mark's box does name the property**:
  its words are the site's own,
  in the site's language,
  and its list is `Jost, var(--script-face, sans-serif), sans-serif`,
  as the lists of the site's two other notes are.
  `test/fonts.test.mjs` leaves the part's folder but for the note's files, and holds the note's stylesheet to that list.
- **In the frame that a bird's two maps share** a translated text of the range map is shown whichever comes last,
  the frame or the language's texts:
  the frame moves the part's own element,
  texts and all,
  and the texts are found again in it.
- **Offline.**
  No list of the service worker names a file of the texts:
  `ngsw-config.json` takes `/assets/data/bird-texts/**` out of the files it lists by hash and keeps it as a data group of its own (`freshness`),
  as it keeps the part's own files.
  A visitor without a connection has the texts of the pages they have read in the language.
  That was not tried with a worker: no language has texts.
- **The page written at build time for a card is English**, like everything in it.
- **No page asks another host for anything because of the texts.**
- **The count without cookies is told that the mark was pressed, by the name the mark on a card's texts has** (`translation-note`; see "The count without cookies").
  "Show the English text" in its box says `translation-english` and the button to the form `correction-link`, each once for a page load.
  A name says the kind of control and not where it stands, so the count's list has no name more for the part's mark.
  None of the three says anything of the bird, of the language or of a text, and in a card that is open over Birdle none says anything at all.
  The mark stands inside the part's element, where the frame tells the count of a press on a control of the part from its one click listener.
  That listener leaves a press on the mark or in its box alone (`pressed()` in `BirdSideComponent`), whatever the box holds: a link in it would otherwise be told as a source.
  The mark and the two buttons say their names by their own elements, as the controls of a template do.
  A press on a control of the part itself is told as it is without the mark.

### The map of recorded sightings

A bird's page can show where the bird has been reported since 2000: hexagons on the base the range maps use, darker for more records, drawn from the downloads of one request for GBIF's counts.
**724 of the 747 bird and hummingbird cards have such a map**, from the downloads of 9 and 10 December 2026: three files of counts, which one run of the tool over every card read as one.
556 of them are birds that have the part "The bird": their page has the frame in the Range section, with the sightings first and the range map one press away.
The other 168 have no part, and their page ends with the map alone.
23 cards have no map: 18 fall back by the rule, with too few hexagons or too few records in them, 3 have lines only under a name that waits for a person's yes, and 2 are a race of a species.
12 of the 23 have the part and show their range map alone, as before, and the pages of the other 11 are what they were.
What is here is the tool that writes the request and draws the maps,
the one way they come in,
the check,
the maps' records,
and the frame a page shows them in,
whose own tests are held on made-up counts.
**Every map was looked at before it was taken in**:
the run's pictures on sheets of 24,
beginning with the maps whose records lie furthest from the lands of their range map,
and each map of a name that the table of names joins by a person's yes or for a region by itself.
One map drew another card's bird, and its name waits (the American Flamingo's, below).
The look was made by a language model from the run's pictures and tables; no person has looked at the maps.
**The browser tests of other files that spoke of a bird's page as it was without a map say what is so with one**: `e2e/README.md` names them, after the frame's own tests.
[scripts/bird-side/sightings/README.md](scripts/bird-side/sightings/README.md) is the guide, in the order of a download, and [RULES.md](scripts/bird-side/sightings/RULES.md) beside it has the rules.

- **GBIF's counts are a sixth kind of source.**
  The part "The bird" rests on old books,
  Wikipedia,
  Wikidata,
  the card and a row of an open data set;
  a map of sightings rests on a file of counts by half-degree square that the site's owner downloads from GBIF.
  A bird's record (`scripts/bird-side/sightings/record/<bird>.json`) keeps the DOI of the download,
  its date,
  its licence,
  the SHA-256 of the file of counts,
  and the keys and the names the bird's lines came under,
  as the file gave them,
  and the map is made from the record alone.
  **A record names a download by its DOI and a file of counts by its SHA-256,
  and never by the download's key at GBIF or by a file's name**:
  the key is also the name of the download's two files,
  which never come into the repository.
  The tool writes neither into a record, and the way in and the check refuse a record that has a field a record does not keep.
  The credit under every map names the download as GBIF asks, names the licence as the download states it, and says that this site uses the counts for no commercial purpose.
  That sentence has to stay true: the licence to expect is CC BY-NC 4.0.
  **No program of the repository asks GBIF or the DOI's host for anything**: not the tool, not a test, not a check of a link (`test/bird-sightings.test.mjs` holds the folder's programs to it).
  The file of counts and GBIF's record of the download are never in the repository.
- **The tool writes the request, and a person sends it.**
  `python3 -I -B scripts/bird-side/sightings/sightings_request.py` prints the request for every card:
  the names the table of names says are asked for,
  sorted,
  in a `species IN (…)`,
  and records whose `occurrencestatus` is `DETECTED`.
  It is the first request's text with exactly those two changes.
  That request asked for records whose status is `PRESENT`,
  and in a download a record's status is `DETECTED` or `NOT_DETECTED`;
  and it asked for the birds by the numbers of the table of keys,
  which are not a download's keys (the next point).
  `--other-names`, with `--cards` for a list of cards, prints the request that follows the full one: the names of those cards that the table marks for it and that the full request does not ask.
  A name that is marked later is asked in the same way, by a request for its cards alone.
  **The files of the full request and of the requests that follow it are read as one**,
  all handed to `sightings.py`,
  the full request's first,
  and a name's lines lie in one file:
  the tool refuses two files that share a name,
  or a key whose lines carry no name,
  so that no record is counted twice,
  and it does not take the newer file's lines for the older's.
  A bird's record then names each download, and its credit has the sentence for each.
  GBIF's record of a finished download says `SUCCEEDED`, which was read in the records of finished downloads; the tool takes no other word for finished.
  A download's record holds its request,
  and the tool holds that request to the maps' words (`held_to()`):
  it has to count from the year 2000 on,
  and to leave eBird's dataset out exactly when the maps say that eBird's records are not counted.
- **A line of the file finds its card by the bird's name.**
  A line of the file of counts carries a key (`specieskey`), a name (`species`), a half-degree square, its records and its years.
  **In a download the key is a code of capital letters and figures, and on some lines a whole number**; the tool keeps it as text, and a key's form never stops the reading.
  **The numbers of `scripts/bird-side/sightings/keys.tsv` are Wikidata's statements ("GBIF taxon ID" of the bird's item) and not the keys a download gives**,
  so nothing asks by them and no line is looked up by them first.
  That table stays, byte for byte, as the list of the cards with their scientific names.
  A line is joined to a card by its name,
  through the table of names beside it,
  `names.tsv`:
  the card,
  a name a line may carry for it,
  the name's kind,
  whether a request asks for it,
  whether it is joined,
  a region where it is joined for one alone,
  and where the name comes from.
  **A name belongs to exactly one card**, and the tool refuses a table that says otherwise, with both cards named.
  **Every row says where its name comes from**,
  a file of this repository or a document that was read,
  with the statement,
  and no name is written from memory:
  the card's own name from the table of keys;
  a name the first request asked a card by,
  from that request's list;
  the taxon name of the card's item at Wikidata,
  an English alias of it that is a scientific name and the taxon name of an item it names as a synonym,
  each with the item,
  its revision and the day it was read;
  the name GBIF's own list of names files the bird under;
  the name eBird's taxonomy has for the bird,
  from `scripts/species/ebird-match.json`;
  and a name an old book prints for the bird,
  by the Internet Archive's item,
  the leaf and the words that were read there,
  with every step that ties the printed name to the card's bird and the place of each.
  The words are the scan's text as a machine read it, or a line read on the picture of the page, and nobody has held a tie to the books themselves.
  A line whose name is no card's goes by its key where that is a number of the table of keys,
  and the report says how many lines went that way;
  every other line is no card's and is listed by key and name (`no-card.tsv`).
  A name under two keys and a card whose lines came under two names are said in the report, and their squares are added up.
  [The tool's README](scripts/bird-side/sightings/README.md) has the table's columns, its kinds and the report's parts.
- **Some lines are read and counted apart, and give a card no square and no map.**
  The report names each such group with its card, its name, its lines, its records and why.
  **A name that GBIF's list alone,
  or eBird's taxonomy alone,
  ties to a card is joined by a person's yes and in no other way**:
  until then its cell of the table says `to be confirmed`,
  and the yes is that one cell changed to `confirmed on` and the day.
  **A card's own name waits in the same way where the repository's review of the species (`scripts/species/overrides.json`) says that the name is another bird's today,
  or a part of the card's bird,
  and GBIF's list of names holds another name of the split**:
  the Barn Owl's (card 22),
  the Yellow Warbler's (707),
  the Australasian Pipit's (264) and the Rufous-Naped Wren's (672),
  each row with the review's words.
  Such a card has a map only from another name of its bird that the table joins.
  For the Barn Owl and the Yellow Warbler that is the name the review gives for the card's bird of today (`Tyto furcata`, `Setophaga aestiva`),
  a row of the kind `ebird` with a yes of its own,
  answered on 10 December 2026.
  A request that follows the full one asks for that name, and the card's map is drawn from its lines alone, while the card's own name goes on waiting beside it.
  For the Australasian Pipit and the Rufous-Naped Wren nothing was confirmed, and they have no map.
  **A card's own name also waits where the look at its map found another card's bird under it**:
  the American Flamingo's (601),
  whose hexagons lay in Africa and Europe as well as in the Americas,
  where the flamingo of Africa and Europe is another card's bird (the Greater Flamingo, 138).
  Its row says which look, where the hexagons lay and which card the other bird is, and the review says nothing of the name.
  A name of an old book that Wikispecies alone ties to the card's bird waits in the same way.
  The tool's README has, under "What the rule does not stop", what nothing here sees: a split the review does not speak of, or a name under which GBIF files a second bird.
  **The lines of a whole species are never the lines of a card that is one race of it**: the request asks for the species, because a download has no line under a race's name, and such a card has no map.
  **A name can be a card's in one region alone.**
  GBIF files the Australian Zebra Finch (card 272) under a name that also holds another finch, of the Lesser Sundas, and introduced birds elsewhere.
  The name is joined for "mainland Australia and Tasmania":
  boxes in whole and half degrees,
  each edge with its reason,
  in `sightings_region.py`,
  which the tool's tests hold to named places inside and outside and to the coast of the map base.
  A square of the name outside the boxes is counted apart and is never drawn or added to the card's numbers.
  An island that lies in a square of the coast's own box is in, no edge lies on the border of a state, and nothing of a region is drawn on any map.
  The legend of such a map has one line more, "records filed under T. guttata, Australia only", and a piece carries it exactly when its record says the name and the region.
- **GBIF's own list of names gives a proposal and joins nothing.**
  `sightings_names.py`,
  with that list (a small download of its own: a line for every name GBIF files records of birds under) and a run's folder,
  writes for every card the run found no line for the card's names that the list holds,
  and the list's names in the card's genus that are no card's,
  each with its records.
  A person reads it; no table is changed by it.
- **The maps come in by one command,
  and no file it writes is changed by hand**:
  `python3 -I -B scripts/bird-side/sightings/sightings_take_in.py <run>`,
  on the folder a run of `sightings.py` wrote for every card.
  It writes each bird's record,
  the file the site serves for the bird and the list of the birds (`src/assets/data/bird-sightings/`),
  and `scripts/bird-side/sightings/taken-in.json` with the SHA-256 of each.
  It refuses a record of made-up counts,
  one that does not name the file of counts,
  the DOI,
  the date or the licence,
  one that has a field a record does not keep,
  a bird that is no card,
  a piece that its record does not make again byte for byte,
  a text that is neither a fixed word nor a named text of the record,
  markup the site's lists do not let in,
  a line that is not the coast's,
  records that do not all name the same download or downloads,
  a record that does not say which keys and which names its lines came under,
  and a record that says another thing of a name's region than the table of names.
  `sightings_check.py`, inside `npm run test:data`, holds the repository to the same.
  **These folders are not the bird pages'**:
  `take-in.py` owns five folders whole and takes out of them what a hand-over does not give,
  so the sightings lie in none of them,
  and neither tool writes a file of the other.
  A piece is drawn on the repository's map base.
  So **when a hand-over of the bird pages changes the base, the check is red until `sightings_take_in.py --again` has made the pieces again from the records**, which do not change.
  **The frame of a map of sightings is the range maps' own rule**,
  which the tool writes a second time (`frame_for` in `sightings_rule.py`) and which its tests hold to the build's (`TheFrame` in `test_sightings.py`).
  So a hand-over of the bird pages that changes that rule turns those tests red until the tool's rule has followed.
  It followed once:
  the rule's first step gives a box that lies in one small part of a country,
  a group of islands that stands apart from it in the sea,
  the frame cut for that part together with its country,
  and gives that frame to no other box.
  The build that the repository holds has that step, and the map's list of frames has frames of that kind.
  No map of recorded sightings that the repository holds lies in one of them: every piece was what its record makes before those frames came and is so with them.
- **Which bird gets a map is the tool's rule, and the site reads the outcome.**
  A bird has a map when at least eight hexagons are drawn and they hold at least fifty records (`MIN_HEXAGONS` and `MIN_RECORDS` in `sightings_rule.py`, each written once).
  The site knows no number: a bird has the view exactly when the list names it.
- **The list of the birds is fetched, not in the bundle.**
  `BirdSightingsService` ([src/app/bird-sightings/](src/app/bird-sightings/)) asks for `assets/data/bird-sightings/index.json` once a visit,
  when the first card's page opens,
  and for a bird's file when its page opens.
  With every one of the 747 cards on it the list is 32.6 kB (11.3 kB gzipped).
  In the bundle it would be about as much more for every first load, the list's as well, where the part's own list of 568 birds is 9.1 kB gzipped.
  With the 724 birds it names it is 31.7 kB (11.2 kB gzipped), and that request is the one thing the page of a card without a map asks for that it did not ask for before there were maps.
  A list or a file that cannot be had leaves the page as it is without the map, and the next page asks again.
- **One frame, two views** (`MapFrame` in `map-frame.ts`).
  On a page that has the part,
  the frame stands in the Range section in the place of the range map,
  and the two maps are its views:
  "Sightings" and "Range (books)",
  one drawn at a time and the other nowhere.
  **Where a bird has both, the sightings open first**, on every page: a switch is kept nowhere (no cookie, no store, nothing in the address) and tells no counter.
  The range view is the part's own element (`div.sx-map`: the map, its legend with the books' words, every small "i" and "About this map"), moved into the frame whole.
  The component moves nodes and writes no word of a bird, so the view's markup is the bird's file's.
  The section's heading and its tiles of text stay under either view.
  The view of sightings is the bird's piece: its heading, its map, its legend, its lines and its credit.
  A bird without sightings has no frame, no chip and no arrow, and its part is the part as it was, node for node.
- **The controls.**
  Two chips above the frame, real buttons in a group named "Map" that say which is on with `aria-pressed`, as the rows of filter buttons do.
  They are not tabs: tabs promise that the arrow keys go from one to the other and that one stop of the Tab key holds them all, and no other control of the site works so.
  From 761px an arrow stands at either side, in the sheet's margin, so that a view is as wide with them as without: buttons named "Previous map" and "Next map", which go round the two views.
  They stand at the middle of the lower of the bird's two maps, at one height whichever view is on, so that the arrow that was pressed stays under the pointer.
  A bird's two maps need not have one shape, because the tool picks the frame of a map of sightings by its own rule; where they have one, that is the middle of both.
  The frame tells the stylesheet the shape (`--mf-ratio`, from the maps' own `viewBox`),
  and the stylesheet has the width of a map from 761px:
  620px where the part sets a map over its words and 510px where it sets them side by side.
  **A change of the part's style sheet that makes a map another width there needs those two numbers changed** (`--mf-map-wide` in `map-frame.scss`);
  `e2e/map-two-views.spec.ts` measures the arrows against the maps at four widths and fails until they are.
  Their signs are text in the site's own face (`‹` and `›` in Jost): the site draws no arrows of its own.
  On a narrower screen there are no arrows, and a finger that goes sideways over the views turns the frame (48px at least, and half as far again sideways as up or down).
  The views say `touch-action: pan-y pinch-zoom`, so a drag that goes up or down is the browser's, which scrolls the page and tells the frame that the touch is no longer its own.
  A mouse does not turn the frame by dragging: it selects the words under it.
  Every control is 44px high.
  After a switch a `role="status"` line says "Map shown: Range (books)" to a screen reader, and when the view that had the keyboard is no longer shown the keyboard goes to the chip of the view that is.
  A box behind a small "i" of the range view stands after the part, outside the frame, so a switch closes every open box of the view it turns away.
  A press on a chip closes such a box by the browser's own doing; a key on a chip does not, and the box lay over the map of sightings.
  The view that comes in slides the last of its way, in 0.2 s, and not for a visitor who asked for less motion.
- **The frame is the box that its line for a screen reader is laid out against.**
  That line (`.mf-said`) is taken out of the flow by the part's style sheet (`.vh`), and what is taken out of the flow is laid out against the nearest box above it that is positioned.
  The frame is that box (`position: relative` in `map-frame.scss`).
  Until the first real maps came no box of the page was, so the line was laid out against the dialog around the page, some thousands of pixels down it.
  The dialog then held more than it showed and scrolled beside the page:
  a second scrollbar at the window's edge in a browser that draws its scrollbars as part of the window,
  and a page that could be scrolled out of its window.
  It showed on the Acorn Woodpecker's page in `e2e/card-page-scrollbar.spec.ts`,
  which is the one file that runs in a browser with its scrollbars drawn;
  the frame's own tests now hold it by what the dialog holds,
  which no scrollbar is needed for.
  **What a part of a card's page takes out of the flow needs a positioned box of the page above it.**
- **The map of either view stands at one place, and the frame is as tall as the view that is on.**
  The piece's heading stands beside its map on a wide screen and under it on a narrow one, so that the two maps cover each other and the eye stays where it was.
  The two views are not equally tall (their legends are not),
  so a switch makes the Range section taller or lower and moves what stands under it by that much:
  that is the visitor's own move,
  and nothing else is at another place.
  Nothing moves that the visitor did not move.
  The part is drawn only once both answers are known, the part's and the sightings', so the frame is there when the part is first drawn.
  The wait for the sightings ends after the page's own three seconds (`ANSWER_WITHIN`), and a request that has had that long holds no later page.
  The three seconds are counted from when the request that is still out was sent: the list's on the first page of a visit, and the bird's own file's on every page after it.
  The lands arrive into a map that has its size, and a plate's credit has its room (see "The bird side of a bird's page").
- **One set of lands.**
  The lands of the world (`map-base.svg`) are in the page once.
  They are put into the map of the view that is on when it comes near, and at a switch the component moves them from the map that had them into the map that is shown, between that map's two marks.
  So no id stands twice in a page, whichever view is on, and a land that a range map fills keeps its colour there and back.
- **A bird with sightings and no part gets the frame alone**: `app-bird-side` is then drawn for the map only, last on the sheet, under a small heading "Sightings", with no chip and no arrow.
  A piece is set by the rules of the part's style sheet, `assets/bird-side/part.css`, which such a page would not have.
  So the service hands a map out only with that sheet, fetched as it is for a part, and the frame's own rules are in the component's stylesheet.
- **A piece goes through the same lists as a part** (`readPart()`): anything out of them and the piece is not drawn, the page is the page without it, and the console says why.
  So is a piece that is not one `div.seen`, that holds a link, a button or a picture, or that has an id of the part.
  No list was widened for the sightings.
- **Light only**, like the part: the frame's stylesheet has the tool's own rules for its piece but for the tool's colours for a dark page, which stay for a piece that stands alone on a page of its own.
- **Made-up counts never reach the site.**
  The tool marks every picture drawn from them with a band,
  "Made-up counts, not data",
  which is a rectangle and a line of text inside the picture:
  no list of the site holds either,
  so a made-up piece as the tool writes it is refused by the page.
  The browser tests answer a page with files that `scripts/bird-side/sightings/made_up_site.py` makes when they run,
  into a folder of temporary files (it refuses a folder inside a repository or a build, and a folder that holds files it did not write).
  Those files hold the piece without its band, with the words in its heading and in its picture's description, and `e2e/made-up-sightings.ts` lays the words over every such map.
  The way in refuses a made-up record, the check names a made-up piece planted in the data, and `tools/card-pages/bird-sightings.test.mjs` fails on a build that holds one.
  That test also fails on a map of sightings in any file of the build outside the sightings' own folder, whatever the file says of its counts: a made-up file can lose its words, and its markup stays.
- **The fixed words** (the chips,
  the arrows' names,
  the group's name,
  the sentence after a switch,
  and every word the tool writes under a map) are the lines of `scripts/bird-side/sightings/labels-approved.txt`;
  the component hands them to the translation as it does a part's `labels`.
  Each is a row of the `Other` sheet and of every language file, as a part's fixed words are: `scripts/bird-side/add-labels.py` reads the pages' list and then this one.
  None is translated today, so every language shows them in English, inside the part's `lang="en"`; a word that a language has says that language (`relabel()`).
  **One line of the list is a bird's name and a place's**: the legend's line of a name that is joined for a region, "records filed under T. guttata, Australia only", the last line of the list.
  `add-labels.py` makes a row of the sheets of it as of every line of the list, for a translator who wants the place's name in the language.
  No language has translated it, and every language shows it as it is written.
  `test/bird-sightings.test.mjs` leaves lines of that shape out of what it asks the language files for, and holds them to being exactly the lines that the table's rows with a region make.
- **On paper** the frame is the view that is on, with its lands, without chips and arrows.
- **Offline.**
  No file of the sightings is in a list of the service worker:
  `ngsw-config.json` takes `/assets/data/bird-sightings/**` out of the hashed files and keeps it as the data group `bird-sightings` (`freshness`,
  at most 800 entries,
  which is room for every bird's file and the list).
  A visitor without a connection has the maps of the pages they have read.
- **No page asks another host for anything because of it**: the DOI in a credit is text, not a link.

### A bird's page proposed by players

Anyone can propose the part "The bird" for a bird that has none, or say what is wrong or missing in one, through two issue forms, and a bird's page links to the form that fits it.
The forms are in `.github/ISSUE_TEMPLATE/`, and [src/app/bird-page-forms/](src/app/bird-page-forms/) has the two places of the page and the forms' addresses.
**What comes in through a form is material for a page and never a page.**
A page is made where its pinned sources are,
read and passed there,
and taken in by the one way in (see "The bird side of a bird's page"):
nothing a form brings is written by hand into a bird's file,
a template or a language file.

- **`bird-page.yml`,
  "Propose a bird's page"**,
  has a box for each of the ten parts of a page,
  in the page's order,
  each with the format's own id and under the format's own name (`ORDER` and `PARTS` in `scripts/bird-side/build/page/sections.py`).
  The lead has no name in the format, so its label is the form's own.
  None of the ten is required: GitHub can require a field and cannot require one of several, so the form's text asks for at least one, and an issue with none of them filled in can still be sent.
  After the ten it asks for every source with its kind,
  and that box is required:
  a Wikipedia article,
  a Wikidata item,
  a book in the public domain with its title,
  its year,
  the page and where its scan is,
  or another page with the licence that page states.
- **`bird-page-correction.yml`,
  "Correct or add to a bird's page"**,
  asks which part (a list of the ten, then the sources, the map and the picture),
  what the page says now,
  what it should say and where that is from.
- **Both ask the same of sources, licences and pictures.**
  For a source that is neither Wikipedia, Wikidata nor a book in the public domain they ask for its licence as that page states it: public domain, CC0, CC BY, CC BY-SA or "I do not know".
  Both say what can be used:
  free and open sources only,
  a fact in the sender's own words and never a copied sentence,
  a page under another licence named as a link and not copied,
  and nothing of the Cornell Lab's sites but links.
  The last of these is in the words of the pages' own rules (`scripts/bird-side/RULES-SECTIONS.md`).
  **The forms take one kind of source that those rules do not know**: another page that is in the public domain or under CC0, CC BY or CC BY-SA.
  The rules say that a page rests on five kinds of source and on nothing else: an old book, Wikipedia, Wikidata, the game card and a row of an open data set.
  So a fact that names such a page is material like any other, and becomes a line of a page only where one of the five has it, or once the rules know a sixth kind.
  An optional box takes an old plate or painting with what a credit needs:
  the picture's address,
  who painted it,
  the work and its year,
  where the scan is from,
  the licence as that page states it and why the picture is free.
  A picture the sender made does not go there: both forms name the "Bird art" form for it (see "Bird art sent by players").
  Both end with three statements that each have to be ticked:
  the facts are in the sender's own words and no sentence is copied,
  each fact names where it is from,
  and the sender knows that the issue is public.
  Each begins with what happens next and promises no more than that:
  the maintainer reads what was sent,
  with the help of an AI assistant,
  each fact is checked against its source,
  and the sender gets an answer in the issue.
- **The forms are written in the small part of YAML that `scripts/bird-art/issue-form.mjs` reads**, as the "Bird art" form is, and that reader holds them to what GitHub documents of issue forms.
  **Not checked, because it needs the forms on GitHub:** whether GitHub takes them and how it draws them, and whether a link's two fields arrive filled.
- **A link fills two fields of each form by their ids, `bird` and `card`.**
  So those two are one-line fields with exactly those ids in both forms, and no field may take the id of a parameter GitHub reads from that address for itself.
- **The label of both is `bird page`, and the repository has to have it.**
  GitHub's "Syntax for issue forms" says of a form's labels: "If a label does not already exist in the repository, it will not be automatically added to the issue."
  (read on 9 December 2026).
  No file of the repository makes a label, so until the label is made on GitHub an issue from either form comes in without one.
  The label `bird art` is the "Bird art" form's alone, and the data test fails on another form that carries it.
- **A card without the part has a block of its own**: `app-propose-page`, a part of the sheet after what the card says and before the fan art.
  It is the part's own heading, "The bird", the sentence "There is no page about this bird yet.
  Anyone can propose one.", the link "Propose a page for this bird" and one line about what that takes.
  Every bird and every hummingbird without the part has it, and a bonus card's dialog has nothing.
  Which cards those are is the list in the bundle (`BirdSideService.has()`), so the block is drawn with the page, asks for nothing and never arrives later.
  **It stands before the fan art because everything from the fan art on can move under a reader.**
  The fan art grows when the players' file comes after the page is shown with a picture of the bird,
  and `e2e/fan-art-section.spec.ts` holds everything outside that part to its place then;
  the block stood after the fan art at first and that test went red,
  the block 352px lower.
  A plate's credit arrives after the page is drawn, and below 1200px a page that ends with its plate holds no room for it.
  Nothing that the page asks for its parts arrives above the block after the page is shown, so in English the block never moves.
  In another language the words above it can change when the language file arrives after the page is shown (see "A bird's page"), and the block then begins somewhere else.
  That was measured with the language file held back until the page was shown, in German, Polish and Japanese, at 1280px and on a phone 390px wide.
  On a build without the block the fan art, which begins there, moved by the same amount.
  On a page that has the part, the part begins after the fan art and the plate, at the end of the sheet, where its arrival moves nothing; a block there would be moved by either of the two.
  Its element draws no box of its own (`display: contents`) and its one section is laid out as a part of the sheet,
  so a test that names the parts of the sheet that have a box (`e2e/fan-art-section.spec.ts`) reads the list it read before.
  **A test that measures every child of the sheet measures the block by its section**: asked for its own place, an element without a box is at the window's corner wherever the page is scrolled to.
  `e2e/plate-frame.spec.ts` does, since a look after a scroll put the block 1,883px from where it had been.
  **A bird that has the part by the list and whose file cannot be had, or is refused, has neither the block nor the line**: the site has a page about it, and the next page opened asks for it again.
- **A bird with the part has one line after the part's sources**: `app-correct-page`, "Something wrong or missing here?" and the link "Correct or add to this page".
  The frame of the part puts it there (see "The bird side of a bird's page").
- **Each address is made as the fan art's is** (`proposePageUrl` and `correctPageUrl` in `bird-page-forms.ts`): the form's file, the title, the card's English name and its id, each escaped the same way.
  The name is the English one in every language, so the address holds the card and nothing of the visitor.
  Each link opens a tab of its own with `rel="noopener noreferrer"` and says so to a screen reader.
  The count without cookies is told that such a link was pressed and which of the two forms it leads to, never the bird.
- **The words are rows of the `Other` sheets.**
  `scripts/bird-page-forms/add-strings.py` adds them to every workbook and makes the language files again, and `list-strings.mjs` beside it reads them from the two templates.
  The block's heading and "opens GitHub in a new tab" are rows the sheets had.
  None of the new rows is translated, so every language shows them in English.
  The block's texts say so (`[appEnglish]`); the line stands inside the part, which says English as a whole, and follows the part's own rule.
- **The pages written at build time say the block's sentence,
  its link and its line**,
  in the app's words,
  before their fan art and without a heading,
  for every card that has the block (`renderPropose` in `tools/card-pages/card-pages.mjs`, which reads the list of the birds with the part from the build's own data).
  The page of a bird with the part holds nothing of the part, so it has no link to either form.

### View in the address

The search text and every filter of the panel are kept in the query string,
so a link shows the same list,
a reload keeps it and Back undoes the last change:
`?find=heron&kind=bird&habitat=wetland,-forest&nest=platform&eggs=2-4&expansion=base,european`.
Nothing is added for it on screen.

- **[src/app/store/view-address.ts](src/app/store/view-address.ts) writes and reads it** (pure functions; `view-address.spec.ts` holds a round trip per field and over random views with a fixed seed).
  Defaults are left out; a list names what is switched on (empty means none), and in `habitat` and `food` a name means "must have" and `-name` "must not".
  Unknown or broken parameters are ignored; a number a slider does not have goes to its nearest tick, so one past the end is held at the end.
  Parameters that are not the view's (a campaign tag) are kept as written.
  **The search text is `find`, not `q`.**
  Where an Analytics property has "Site search" switched on,
  Google's tag looks in the address bar itself when it starts,
  whatever page address it was given,
  for `q`,
  `s`,
  `search`,
  `query` and `keyword`,
  and sends what it finds as the visitor's search term (measured offline with a tag that has that module; the tag served for this site's property on 4 Dec 2026 had none).
  So no parameter of the view may take one of those five names: `view-address.spec.ts` holds them and fails if one does, and a `q` on a link is not read and stays as written.
  **A new field of `SearchQuery` needs an entry there**: the spec walks the query and fails until every value has a place in the address.
- **[src/app/view-address.service.ts](src/app/view-address.service.ts) decides when.**
  Every filter change is a Back step.
  Typing is one step (the first letter adds an entry, the rest replace it), and so are consecutive moves of one slider, because a slider reports every arrow key.
  Back, Forward and a card opened or closed end such a run.
  Back and Forward put the entry's view into the form (`SearchComponent.onMoved`) without searching again when the view is the same,
  which is what keeps the list as it was when a card is closed with Back.
- **The router does not know the view.**
  `ViewUrlStrategy` takes the view's parameters out of what the router routes on,
  so it still writes `/card/<id>` and `/` and nothing else,
  and the service puts the view back on the entry after each navigation.
  Without it a ruling's link to the card that is already open (the card data has 314 of them) counts as a new address and adds a history entry.
  The card pages, canonicals and sitemap are untouched: a card's address with a view after it is served by the same file.
  `LenientUrlSerializer` beside it routes an address on its path alone when the router cannot read its query string (`/card/182?find=%`, a link cut short);
  the router's own reader throws on that,
  and the router then went to the list and lost the card.
- **The rules question goes the same way.**
  `/rulings?ask=…` holds what a visitor typed on the rules question page.
  It is not part of the view (no field of `SearchQuery` holds it, and it is written on that page's entry only), but it is one of `VIEW_PARAMS` (`QUESTION`) and `ViewAddressService.ask()` writes it.
  See "The rules question page".
- **The plain address is each visitor's own**: nothing filtered, the sets and the language they keep in cookies.
  Without a kept language it is the language the site follows their browser to, or English (see "A first visit's language, and what is kept of a choice").
  Any other address is complete in itself, and sets it does not name are all on, so a link lists the same cards for whoever opens it.
  A link never changes the cookies: `ViewAddressService.home` holds the visitor's own sets and language, and `SearchComponent` writes cookies from it, changed only by what the visitor switches themself.
- **`lang` is written only where the list depends on it**: beside a search text that is not in English (a text finds names in one language), or when the view's language is not the visitor's own.
  A link with filters alone opens in the reader's language, since the four name-based bonus cards score on the names printed on the reader's own cards.
  The picture pack is not in the address.
- **The count without cookies is not told the view**: it is never handed an address (see "The count without cookies").
- **Everything the site writes to the address goes through the browser's own two functions**,
  taken when the bundle loads (`ownHistory` in [src/app/browser-history.ts](src/app/browser-history.ts)):
  the view (`ADDRESS_BAR`) and the router's `/card/<id>` and `/` (`SitePlatformLocation`, provided as `PlatformLocation` in `app.module.ts`).
  That is where an entry of the history gets the mark a card is left by (see "Leaving a card").
  **Do not call `history.pushState` or `history.replaceState` anywhere else.**

### The daily puzzle, Birdle (`/birdle`)

Birdle, "Guess today's bird": one bird a day, guessed by name, each guess answered with seven tiles (habitat, food, nest, wingspan, points, eggs, power colour) that compare it with the day's bird.
Everything is in [src/app/daily/](src/app/daily/); the files are small and each says at its top what it decides.

- **Its name is Birdle, and a name is not translated.**
  `DAILY_NAME` in `daily-route.ts` heads the page,
  the list's link,
  the tab's title,
  the how-to-play sheet and the shared text (`Birdle #12 3/8`, then the squares and the page's address);
  `tools/card-pages/card-pages.mjs` has the same constant for the built page and its link preview,
  and `card-pages.test.mjs` holds the two to each other.
  The name is not a row of the `Other` sheets and nothing hands it to the translation: a sentence that holds it has the place `{name}` for it (`How to play {name}`), so it is the same in every language.
  Under or beside the name the line "Guess today's bird" says in plain words what the puzzle is, and that line is a row like any other.
  The site prints the name of no other publisher's game, in any language: `test/daily-words.test.mjs` searches everything the site is built from for "Wordle", and `build-output.test.mjs` the built site.
- **The address is `/birdle`** (`DAILY_PATH` in `daily-route.ts`).
  People share it, so it does not change.
  The folder, the files, the classes, the constants and the `localStorage` entry keep the word `daily`, from before the puzzle had a name.
  `/daily`,
  where the puzzle was while it was being built,
  was never public and nothing is kept for it:
  Pages answers it from `404.html`,
  the router finds no route for it and says so in the console (`NG04002`),
  and the app shows the list at the site's own address,
  which is what any address does that the site has no page and no route for.
  `e2e/daily.spec.ts` holds that for `/daily` and for an address nobody ever had, and `build-output.test.mjs` that the build has no `daily.html`.
- **A view of its own, not a dialog over the list.**
  `birdle` is a route that renders `AppComponent`, like `card/:id` and `rulings`; `AppComponent.onDaily` then draws the puzzle in place of the search panel and the list.
  A page scrolls as a page does, which is what keeps the guess box above a phone's keyboard; and a visitor who opens a shared link does not load and draw the list behind it.
  The link to it is `DailyLinkComponent`, between the search panel and the cards, in the row `.list-links` of `app.component.html`.
  It has that row alone while the site has no rules question page (see "The rules question page"):
  in the middle of the page at every width,
  and on a phone one row of 48px,
  so that the cards start 48px lower than without it.
  With that page its link stands in the same row, before the puzzle's.
  The two stand side by side in a window from 589px wide and one under the other in a narrower one, so on a phone they are two rows of 48px and the cards start 96px lower than without them.
  From 850px the row sits in the empty room under the closed panel,
  so the cards start where they did:
  `app-search + .list-links` in `app.component.scss` pulls the row up by a link's height and the 16px under it,
  and takes away the 12px a link keeps above itself (without that the cards started 12px lower).
  While the search form shows chips under its panel the row is not pulled up: it follows the form in the flow, 12px under the chips (see "Reading a search as a sentence").
  `e2e/daily.spec.ts` holds a first visit at three sizes of the window: the links of that row and every control of the puzzle's page take a tap at their middle.
  It also holds the row: one row at 1280 and 850px, which takes no room from the cards, and at 390px a row of 48px for each link the row has.
  It names the controls of each state of the puzzle's page, so **a control added to the puzzle's page fails there until it is named.**
- **Not in the first load.**
  `AppComponent.loadDaily()` imports `daily-page.component` when the address is the puzzle's,
  and everything of the game hangs off that import:
  the components are standalone and nothing in `app.module.ts` names them.
  What the list's first load holds of the puzzle is the link,
  the name,
  the title and five texts (`daily-route.ts`),
  and the game's limit of guesses (`daily-limit.ts`),
  which the count without cookies reads because the names it sends follow that limit.
  **The count's service imports nothing else of the game**: the builder moves a file into the first load whole, and with the limit read from `daily-clues.ts` the clues' code came with it.
  Because one chunk is now loaded on demand, the builder splits the first load into two script files (a shared chunk, preloaded from `index.html`, and `main`).
  `build-output.test.mjs` fails if a page names the puzzle's chunk up front.
  The service worker does fetch the chunk by itself (`/*.js` of its `app` group), which is what lets `/birdle` open without a connection.
- **The day is the visitor's own calendar day** (`daily-schedule.ts`): No. 1 is 5 December 2026, counted in whole calendar dates, never by dividing a time span.
  So a visitor further east has a bird up to about a day before one further west; that is the price of a new bird at everyone's own midnight.
  A clock before the first day shows No. 1, and the countdown on the solved page then runs to the end of the first day (`nextBird`): the midnight that begins the first day brings no new bird.
- **The bird of a day** comes from a shuffle of the pool (base game and the four expansions;
  promo-pack birds can be guessed and are never the answer;
  no hummingbirds) that is keyed by **scientific name**,
  because ids are positional.
  `daily-schedule.pinned.json` holds 1700 days as hashes,
  and `daily-schedule.spec.ts` fails when a data change moves any of them,
  with the way out in its message:
  `KNOWN_AS` for a corrected name,
  `ADDED_LATER` (a date more than 30 days ahead) for a new bird,
  then `scripts/daily/pin-schedule.mjs`.
  The visitor's expansion settings do not change the bird, or anything else on the page.
- **The answer is nowhere before the game is over**: not in the address, the title, the built page, a request (its picture and its card's symbols are asked for by the reveal only) or an event.
  Nor can the page be asked: a history entry that names the day's bird opens no card until the game is over (see "A guessed bird's card" below).
  In `localStorage` a guess is a hash of the scientific name (`guessMark`), so the day's bird is not readable there either.
  The guess box is not the site's search: nothing typed is dispatched to the store or written to the address.
- **The clues and their numbers** (`daily-clues.ts`): eight guesses, "close" within 10 cm, 1 point, 1 egg, hints offered after the third and the fifth guess (`daily-game.ts`).
  They come from playing every bird of the pool with modelled players; change one only with that simulation run again.
  Two birds share all seven clues (Mountain Chickadee, Red-Breasted Nuthatch): a row that matches on everything and is not the bird says so.
- **A tile never says it by colour alone** (`daily-tiles.ts`):
  each state has its own mark (`=`, `≈`, `↑`/`↓`, `↑↑`/`↓↓`, `×`),
  border and band,
  and a sentence for a screen reader;
  a row is one Tab stop named by its seven sentences,
  and a live region reads the newest.
  The marks are text in the site's own fonts (`=` in Jost, the others in Cardenio Modern, as is the arrow of the link back to the list):
  this repository adds no drawn icons,
  and no font of the site has a tick.
  A character that no font of the site holds is drawn by whatever the visitor's device has,
  in another shape and weight;
  `e2e/daily.spec.ts` asks the browser which font drew every text of the page and fails on one the site did not serve.
- **The wingspan's number stands on the line of the points' and the eggs'.**
  A tile's symbols stand in a box and its number under it.
  The wings are five times as wide as they are high, and their box was as low as they are, which put the number 5 to 6px above its two neighbours'.
  `.wingspan .icons` in `daily-tile.component.scss` now has the height of the feather's and the egg's box as its least,
  with the wings in its middle,
  and the tile's face has a pixel less above and below,
  so the tile is as high as it was and no row is higher.
  The tile prints the number alone, as it did.
  The card writes `61cm` as one word in a face whose small letters are small capitals;
  set that way,
  or smaller,
  the unit does not fit the tile of a phone beside a number of the size its neighbours have (a wingspan of three figures has 24px of room at 320px and 34px at 390px).
  `e2e/daily-wingspan.spec.ts` holds the three numbers to one line and the three tiles to one height,
  to half a pixel,
  at 320,
  390 and 1280px,
  for each thing the tile can say and with a wingspan of three figures.
- **A question that takes a button's place takes the focus too.**
  "Give up" and "Clear my results" are each replaced by a question with two answers, and the answers go again when one is chosen; left alone, the focus drops to the page's body each time.
  It goes to the safe answer ("Keep guessing", "Keep them") and afterwards to the guess box or back to "Clear my results", and each question is a group named by its sentence.
  A sheet gives the focus back to the button that opened it,
  and "Your results" on the solved page goes with a cleared game:
  the results sheet then tells the page (`openerGone`),
  which puts the focus on "Results" in its head,
  the other button that opens the sheet.
  A browser tells of a closed `<dialog>` when it next draws the page,
  after a key that was already waiting,
  so by then the sheet may be open again:
  `onClosed` forgets nothing and looks whether the sheet is closed.
  **A question left unanswered is put away before the sheet is shown again.**
  Escape and a click beside the sheet close it with the question still in it,
  and a browser gives the focus to a control the `<dialog>` holds at the moment it is shown:
  shown as it was left,
  that was "Yes, clear",
  which the next drawing took away,
  and the focus with it.
  So `open()` draws the sheet (`detectChanges()`) before `showModal()`, and the focus is on "Close" as at every other opening.
  `daily-stats.component.spec.ts` holds both orders, and `e2e/daily.spec.ts` walks the question with keys, answered and left unanswered, and reads what has the focus after each.
- **Made for screens from 320px wide.**
  The board is one grid column of the board's own width:
  left to itself the column was as wide as the guess box wanted to be,
  336px,
  and the page was wider than a screen of 320 or 344px,
  which a phone then draws zoomed out,
  everything smaller than it was made.
  Below 380px a row's tile is narrower than the name "Wingspan" over it, the word "brown" in the power's tile and, from 363px down, a wingspan of three figures.
  There the names,
  the word and the numbers take their size from the tile (`--tile-wide` in `daily-page.component.scss`,
  worked out from the screen's width and the paddings and gaps of a row:
  change one of those and that sum with it),
  and a name is centred over its tile also where it is wider than the tile.
  On a screen 320px wide that is 8px for the names, 7.9px for the word and 11.1px for the numbers; from 380px up nothing is another size than it was.
  `e2e/daily.spec.ts` holds it at 320,
  344,
  360,
  375 and 390px,
  with the widest of everything a tile prints on the board:
  the page no wider than the screen in each of its states,
  nothing printed in a tile broken in two or wider than the room a tile has,
  and two neighbouring names at least 4px apart,
  the gap between two tiles.
- **Pictures** (`daily-picture.ts`):
  beside a guess,
  the bird in the visitor's chosen "Bird display":
  that pack's picture where the pack has one of the bird,
  the silhouette otherwise,
  as the list's tiles do it.
  The reveal has no picture of its own: it draws the day's bird's card (below), which is painted by the same choice (`cardArtUrl` in `asset-packs.ts`).
  **With nothing chosen that display is the historical plates** (see "The display a visitor starts with"):
  a row shows the plate of a guessed bird that has one,
  cut to the card,
  and the reveal's card is painted with the day's bird's plate where it has one and prints the beak's direction under it,
  as a tile of the list does,
  without the plate's credit:
  the credit is on the bird's page,
  which the card opens.
  The puzzle itself never asks for `plates.json`.
  **It sends a historical plate to nobody who chose the silhouettes or Robbie's birds**: for such a visitor its rows and its reveal ask for no plate's file, on a day whose bird has a plate too.
  The bird's page that a row or the reveal's card opens is a bird's page like any other, and shows the bird's plate with its credit to every visitor (see "A bird's page").
  `daily-picture.spec.ts` holds the rule to this build's own index, for every bird the pack has, and `e2e/daily.spec.ts` plays the first day whose bird has a plate both ways.
- **A guessed bird's card opens over the puzzle**, from the one button of its row.
  The button holds the bird's picture and the name beside it is its `<label>`,
  so a press on either opens the card and the keyboard stops there once;
  a screen reader hears "Open the card of" and the bird's name,
  and the seven tiles are not part of it.
  What opens is the page the list opens for a card (see "A bird's page"):
  `BirdCardDetailComponent`,
  with the dialog's settings from `cardPageDialog()` in `src/app/bird-card/card-page-dialog.ts`,
  which `DisplayComponent.openPage()` reads too.
  The puzzle's components are standalone and the card's page is the app module's, so the page is made by its class (`MatDialog.open`) and no template of the puzzle names it.
  The page is handed its way out (`leave` of `CardPageData`),
  and its dialog closes nothing by itself:
  the cross of its bar,
  a click beside the sheet and Escape each ask the puzzle to leave the card (see "Leaving a card").
  The page has no step to the bird before or after, here as on the list.
  - **The address stays `/birdle`, and the card is a history entry of its own.**
    `showCard()` in `daily-page.component.ts` adds an entry with the same address whose state names the bird (`CARD_MARK`).
    It goes through Angular's `Location`, which ends at the browser's own two functions, and it hears of Back and Forward through `Location` as well (see "View in the address" for why nothing else may).
    Back closes the card, Forward opens it again, and one more Back leaves the puzzle.
    The cross, Escape and a click beside the sheet go Back (`leaveCard()`), and the entry that step ends at closes the card, so every way out ends on the puzzle's entry and none leaves an entry behind.
    In a tab whose history begins on the card's entry there is nothing to go back to: the card closes where it stands and the mark is taken off that entry (`cardClosed()`).
    A page loaded again on the card's entry shows the puzzle with the card open, because a browser keeps an entry's state; the game is in `localStorage` either way.
    The card's own address, `/card/<id>`, is the list's: the puzzle is not on the page there, and a page loaded again on it would show the list.
    Nothing of the card is in the address, so a script that reads the address does not learn which bird was opened.
  - **The mark opens only a bird the page shows**: a bird of today's rows, or the day's bird once the game is over (`shown()`).
    The mark of another day, of a bird that was not guessed or of the day's bird before the end opens nothing, and the page is then what it is with any other mark, request for request.
  - **Closing gives the keyboard back** to the row's button, or to the reveal's card where the card was opened there (`FROM_REVEAL` in the entry's state).
    The puzzle is as it was left: the guesses, what was typed in the box and how far the page was scrolled.
  - **The puzzle's dialog and the list's must not overlap in time**, as with the rules question (see "The rules question page").
    A ruling's link in the card to another card leaves for `/card/<id>`, where the list opens that card.
    The puzzle's page is then taken down with its card still open,
    so `leave()` lets go of the window at once (the dialog is opened with a scroll strategy of its own for that),
    and on the way Back `followEntry()` waits for `afterAllClosed` before it opens the card again.
  - **What the page links to does what it does on the list.**
    A ruling's link to another card is followed, as above.
    The species links and a ruling's source open a tab of their own.
    On the page of a bird that has a historical plate the credit's button opens the list of credits over the card;
    a step of the history closes that list by Material's own doing and the card by the puzzle's.
  - **The button takes no room.**
    `.open` in `daily-row.component.scss` is the picture's column and the row's padding around it, by negative margins, so every box of a row is where it was before there was a button.
    On a phone it is 52px wide and as high as the row.
    The sign that the name can be pressed is a thin line under it, which is heavier under the pointer and while the button has the keyboard; neither changes a size.
    `e2e/daily-card.spec.ts` takes the button out of the layout at 320, 390, 768, 1280 and 1920px and requires every box of every row to stay where it is.
- **The reveal draws the day's bird as its card**: `BirdCardComponent`, the list's own, made by its class with `NgComponentOutlet` when the game is over and not before.
  The whole card is one button (`role="button"`, Enter and Space, named as a row's button is) and opens the bird's page over the puzzle as a row does.
  It stands where the bird's picture stood, and the link "See the whole card", which led to the card's address, is gone: the card is that way.
  The words around it are as they were (the result, "Today's bird", the two names, the flavour text, the bird's values after a lost game, Share, the squares, the countdown),
  and so is the text a game shares.
  **The card's box gives it what a tile of the list gives its card** (`.card` in `daily-reveal.component.scss`):
  the shape 28:43,
  a place of its own,
  against which the card puts its wingspan's symbol,
  and the size and colour of text a card takes from around it where it sets none.
  Without the last two the symbol stood beside the card and the eggs a few pixels higher than on the list.
  Below 700px the card is 60% of the screen wide and at most 250px (192px at 320px, 234px at 390px), and from 700px it is 280px, beside the words.
  Its height comes from its width alone, so nothing under it moves while its picture, its symbols and its fonts arrive.
  `e2e/daily-reveal.spec.ts` lays it over the list's card of the same bird at the same size and holds every part to its place, to half a pixel.
- **Storage** (`daily-progress.ts`):
  one `localStorage` entry,
  `wingsearch.daily`,
  readable JSON,
  kept for every visitor (the results sheet says that the results are kept in this browser and has "Clear my results";
  it does not say "only in this browser",
  because a game's guesses are counted without cookies).
  Today's game and the two days before are kept whole; older days keep only what the statistics need.
  With storage refused the game is kept in memory and the page says the streak cannot be kept.
- **The count without cookies is told a game's guesses and how a game ended that no guess solved**,
  for every visitor,
  wherever visits are counted:
  a guess by its number in the game and by whether it solved the puzzle,
  and the end of a game that ran out of guesses or was given up (see "The count without cookies").
  It is told nothing of the bird, of the puzzle's number or of the day, and nothing that was typed.
  The two sheets say so in `countedAll` of `daily-words.ts`, after the sentence that says where the results are kept, wherever visits are counted.
  Of the page's buttons it is told six,
  like the controls of every other page,
  each by a name of its own and once for a page load:
  that a sheet was opened ("How to play", "Results" or "Your results"),
  that a hint was shown,
  that "Share" was pressed,
  and since 11 Dec 2026 that a card was opened over the puzzle,
  that the results were cleared and that the link back to the list was pressed.
  The sheets' sentence is about a game and does not name them: the part "What is counted" of the README does, which the footer's line about the count leads to.
- **Words** (`daily-words.ts`):
  every sentence goes through the lookup and is a row of the `Other` sheets (`scripts/daily/add-strings.py`);
  none is translated yet,
  so every language shows English there,
  **and each says that it is English** (`lang="en" dir="ltr"`),
  as English does everywhere else on the site (see "Internationalization").
  A template writes `{{ w(words.heading) }}` and puts `[appEnglish]="w.english(words.heading)"` on the same element;
  `w` is `useWords()` of `daily-translate.ts`,
  and `test/interface-words.test.mjs` fails on a `w()` whose element does not carry the mark over the same texts.
  The interpolations were kept, and not turned into `appWords`, because the puzzle's own tests read its templates for them; the attribute beside each is the whole change to a template.
  The two tables (`WORDS` here, `SHELL_WORDS` in `daily-route.ts`) say `satisfies Phrases`, which is what makes every string in them a text the test asks a row for.
  `{n}`-style places are filled after the translation.
  A sentence is English by its own words, whatever fills its places (a bird's name in the language, a number).
  A sentence the code puts together carries with it whether it is English:
  a tile (`english` for the sentence it is read out as, `textEnglish` for a word it prints, in `daily-tiles.ts`),
  a row,
  a hint,
  the line a screen reader is told and what the share button says.
  One made of two rows of which the language has only one is marked as neither.
  A bird's name is the card's own, marked with `englishOnly()` where the language file lacks it.
  The flavour text in the reveal is the card's own `Flavor text`, in the site's language where the card data has it, and marked the same way.
  Six things are said in English without the mark,
  for the reason the rest of the site has:
  the guess box's `placeholder` (`lang` on the box would be the language of what is typed into it, which is a bird's name in the site's language),
  and the `aria-label` of the list of birds,
  of the give-up question,
  of the hints,
  of a row and of the card in the reveal,
  each on an element with content of its own.
  A row's button to the bird's card holds a picture and no word, so it carries the mark for its name.
  **The text to share is plain text and can carry no mark.**
  It is the puzzle's name, the number, the count, the squares and the address, and one line of words when hints were taken (`1 hint`, `{n} hints`).
  That line goes through the lookup: a language that has the row shares it in its own words, any other in English.
  Where the text is shown to be copied by hand, its box is marked as English when its name and that line are.
  **The tab's title keeps its two names and takes the words between them from the lookup.**
  `dailyTitle()` in `daily-route.ts` puts the row `a daily Wingspan puzzle` (`SHELL_WORDS.title`) between the puzzle's name and the site's,
  and `AppComponent` sets it,
  and sets it again when a language file arrives.
  `DAILY_TITLE` is that title in English, which the built page has and which the tab has in a language without the row.
  It is the one title of the site that can follow the language: the list's and a card's are English in every language.
  The test takes a string made of names and of a text of the lookup, joined by a dash or a bar, as no text of its own, which is what lets `DAILY_TITLE` stand in the code.
  `daily-english.spec.ts` and `e2e/daily-languages.spec.ts` hold all of this.
- **The built page** is `birdle.html`,
  written by `tools/card-pages/card-pages.mjs` beside the card pages:
  its own title,
  description and canonical address,
  the site's general preview picture,
  in the sitemap,
  and no bird in it.
  `HOME_TITLE`'s counterpart is `DAILY_TITLE` in `daily-route.ts`, and `test:pages` holds the two to each other.

### Species links in the card dialog

Under the card, a bird's and a hummingbird's page links to the real species: eBird, All About Birds where the guide has a page, and Wikipedia in the site's language (else English, labelled so).
[src/app/species-links/](src/app/species-links/) renders the row; it renders nothing for a card without links, so an unmapped bird looks exactly as before.

- **Not in the bundle.**
  The data is `src/assets/data/species/<language>.json`,
  one per site language (~51 kB, 15–20 kB gzipped each),
  fetched by `SpeciesLinksService` the first time a dialog opens and kept for the session;
  `/assets/**` puts it in the service worker's lazy group.
  Split by language because one file with every edition's Wikipedia titles was 224 kB, against 33 kB without them.
  A failed fetch shows no links and is retried by the next dialog.
- **Keyed by `Scientific name`, not `id`,** because ids are positional (see below).
  A card whose scientific name changes loses its links until `scripts/species/species-links.py` is re-run, and `test/species-links.test.mjs` fails until it is.
- The language comes from `AppState.language`, which `setLanguage`/`resetLanguage` set; it exists only for this.
  The two UI strings are in the `Other` sheet.
- **A split species is the trap.**
  Matching by scientific name is right 96% of the time and silently wrong when eBird has split a species since the card was printed and the printed name went with the other half:
  *Tyto alba* is now the Western Barn Owl,
  not found in North America,
  so the core-set Barn Owl is overridden to American Barn Owl.
  Every such decision is in `scripts/species/overrides.json` with its reason; three birds whose card does not say which half it is get **no links at all** rather than a guess.
  Wikipedia has mostly followed the splits, which is why those three get no Wikipedia link either.

### The search field sits inside the filter panel's header

`mat-expansion-panel-header` in `search.component.html` holds the search field, its clear button, and in a window wide enough for them the count chips.
It holds nothing of the language: the language picker's button stood at its end for a time and stands among the filters (see "The language picker").
The header is a button:
it opens or closes the panel on a click and on **every Enter and Space keydown that reaches it**,
its own or one from anything inside it,
and it cancels the key as it does,
so the control the key was meant for never acts on it.
That is how a visitor who typed a name and pressed Enter got the filters opened over the result,
and why the clear button could not be pressed from the keyboard at all (it opened the panel and cleared nothing).

So nothing inside the header may let its clicks or those two keys through.
The keys stop at `mat-panel-title` (`onKeyDown`), for everything in it at once: a key comes from the control that has the focus, never from the header's empty space.
Clicks cannot be stopped there,
because a click on that empty space is how the panel is opened,
so each control stops its own:
the field's `mat-form-field` in the template,
the count chips in `StatsComponent`.
The chips are buttons (see "Every control of the panel takes the keyboard"):
the browser clicks one at Enter and at Space,
so the key that stops at the title is not cancelled there,
or the chip would not be pressed.
A chip that was clicked with a mouse has the focus, in a browser that gives a clicked button the focus, so an Enter or Space after that click presses the chip again.
While the chips could not take the focus it stayed on the header, and that key opened the panel.
**A control added to the header has to go inside the title and stop its own clicks**, or it will open the panel.
And it takes its room from what opens the panel: the language picker's button was such a control, and is among the filters for that reason.
**The counts stand in the header only where it has room for them**,
which is from 706px of window (`STATS_IN_THE_ROW` in `src/app/search/stats-in-the-row.ts`, a file that imports nothing, so that the browser tests read the number).
In a narrower window they stand inside the open panel, above the rows of filter buttons, as they always did on a phone.
The number is a sum that was measured on a build.
The header holds its two paddings of 24px,
the search field's 300px with the 16px after it,
the six counts,
and the arrow,
whose box is 8px wide and whose drawing reaches 1.7px past the box on either side.
The counts are 299.81px wide with the numbers of the whole list,
in every language of the site,
and 314.81px with the widest numbers each of them can show:
Pangolin draws `20` wider than `61` and `200` wider than `707`,
so a list that a search has made shorter can need more of the row than the whole list.
That is 689px of the header's own width, where the whole list's numbers need 674px.
The form goes by the window's width (`window.innerWidth`),
and a browser that draws its scrollbar as part of the window leaves the header that much less:
15px in the tests' browser,
and the other 17px of the number are for that.
So with the widest numbers the last count ends 19px before the arrow's box at 706px, 4px in the tests' browser with its scrollbar drawn, and 13px in the 700px panel of a window from 850px.
**Not covered:** a scrollbar wider than 17px, and a letter size that the visitor's own settings make larger; no scrollbar but the tests' browser's was measured.
Until this the counts stood in the header from 600px of window,
as they had before the picker:
up to 671px a part of each of the three habitat counts was cut off at the header's end,
up to 643px none of the three took a press at its middle,
and up to 673px the last count lay under the arrow's drawing.
**Whatever is added to the header, or made wider in it, changes that sum**, and `e2e/search-row-counts.spec.ts` fails until the number has followed.
The search field's part of the header is larger than its box.
The line under the field holds the field's hint,
which is part of the field and keeps its clicks,
and a finger's tap that lands within a few pixels of the field is given to the field by the browser (measured in the tests' browser as a phone).

Enter in the field does nothing on a desktop, because the list already follows the typing.
Where the main pointer is a finger (`(pointer: coarse)`) the field also gives up the focus, which is what puts an on-screen keyboard away so that the list shows.
A tablet with a hardware keyboard and no mouse is such a device too,
by what that media query means (tried in a desktop browser set to a touch screen, not on a tablet):
there Enter takes the focus out of the field as well,
and a tap,
or Shift+Tab and then Tab,
brings it back.
Only the plain Enter does this,
the one the header used to act on:
Enter with Shift,
Ctrl,
Alt or Meta held does nothing,
as before,
and an Enter that belongs to an input method (`isComposing`, or `keyCode` 229) is left alone,
because it picks a candidate.
`search.component.spec.ts` and `e2e/enter-in-search.spec.ts` hold all of this, the header's own Enter, Space and click included.
A headless browser has no on-screen keyboard, so the tests see the focus go, not the keyboard.
Not checked on a phone: whether Android marks its keyboard's Enter as composing while the word just typed is still underlined.
If it does, the field keeps the focus there and the keyboard stays up, and the `isComposing` half of that test is the place to look.

The nesting itself, a text field inside a button, is still there.
Taking the field out of the header is a visible change of its own.

### Grey text, and what switched off looks like

The page's own text is held to 4.5 to 1 against its ground, and to 3 to 1 for type of 24px and more (18.66px in bold) and for a symbol of the icon font.
`e2e/readable-text.spec.ts` holds it there on the views it opens:
the list on a first visit,
a search that finds nothing,
the filter panel with its switches off and on,
the list of expansions with one switched off,
a bonus card,
a bird's page with the credit under its plate,
and the line about another beak on the page of a bird that has one.
Nothing else is held by it:
not the rules question page,
not the note of a pack,
which a visitor who chooses Robbie's birds is shown,
and not the list of plate credits,
which the page of every bird that has a plate opens.
The credit under the plate of the bird's page it opens is text of that page for every visitor, and is held with it.
The bird side of a bird's page is held to the same line by its own spec, `e2e/bird-side.spec.ts`, with every box behind a small "i" opened.
`e2e/contrast.ts` is the measure: for every text, its colour and each ground under it, at the strength the elements above give them.
The strength is where the faint text came from.
A filter that was switched off was `opacity: 0.5` on its words and its picture together, which made the `#666666` of its number a grey no stylesheet names, 2 to 1 on the panel.
So:

- **`opacity` never goes on something that holds text.**
  Where a switch has a picture,
  the picture is at half strength and the words keep their colour:
  a count in the stats bar (`.inactive` and `.ignore` in `stats.component.scss`) and an expansion in its list.
  The rulings switch and the Fan Art Pack's are a symbol and words,
  so the colour says it:
  `$switched-on`,
  `$switched-off` and `$switched-off-symbol` in `search.component.scss`,
  the off pair the lightest greys that reach 4.5 and 3 to 1 on the panel,
  and on 2.5 to 1 away from off.
  An expansion's name is a second sign beside its picture,
  because the list has no checkbox and a pale picture hardly shows that it is faded:
  `#666666` when off,
  `$switched-on` when selected,
  2.2 to 1 apart.
  The spec holds 2 to 1 between off and on in each of the three that the build draws: the Fan Art Pack's switch only while the site has that filter (see "The Fan Art Pack").
- **The ground is not always the panel's.**
  The panel's header is `#dbdcd8` while the keyboard is on it, which it is after the panel was opened from the keyboard, and an option of a select is `#e4e4e4` while it is the one the keyboard is on.
  `#666666` is 4.17 to 1 on that header, which is why the counts are `#606060`.
- **Not held to the line:** the faces of the cards, which follow the printed cards, and text on a picture.
  The power in words on a bird's page is on no picture: it is the last row under the fold, on the tiles' paper whatever its kind, and is held to the line like any other text.
  The footer's text is not looked at.
  One place is known to be under 3 to 1 and is left as it is: the site's name over the background.
- **The cross that closes a bonus card has a ground of its own, because the dialog has none.**
  A bonus card's dialog has no surface,
  so its cross stands on whatever lies behind the dialog:
  the dimmed list,
  a card's coloured band,
  the site's background,
  and on a desktop the corner of the carousel's title.
  It was white at half strength: 1.54 to 1 over the dimmed search panel on a phone, and 1.04 to 1 where it lay over the carousel's title.
  What can lie there runs from black to that title's paper with every brightness between, so no one colour is 3 to 1 on all of it.
  The cross is white on a dark disc, which is the button itself (15 to 1, whatever is behind), and the disc has a white rim of 2px.
  Where the ground is light the disc's face stands out from it by 3 to 1 or more,
  and where it is dark the rim does;
  the face alone on a dark ground is under 3 to 1,
  and so is the rim alone on a light one.
  That covers a ground of any brightness for as long as the face's luminance is 0.066 or less,
  so the dialog's stylesheet also sets how strong the layer is that Material lays over a button under the pointer,
  the keyboard and a press.
  Under a press, the strongest of the three, the cross is 9.8 to 1 on the face and the disc 3.15 to 1 on the grey that suits it least.
  The disc is 48px where it was,
  and 44px below 600px,
  2px from the window's corner,
  where the box was 40px;
  it is above the card (`z-index`),
  which it reaches a few pixels into on a screen narrower than about 360px,
  and whose edge passes under it once the card is scrolled,
  on every phone from 320 to 390px wide (7px of the disc at 390px).
  The keyboard shows on it as a rim of 5px, drawn inside the disc, so that the pane cannot cut it off.
  `e2e/bonus-card-cross.spec.ts` reads these from the pixels:
  the cross on its disc and the disc on what lies round it,
  left alone,
  under the pointer,
  under a press and with the keyboard on it,
  and the disc whole above the card.
  Of its size it holds 42px or more each way, inside the window.
  Of the site's other dialogs two draw a cross,
  each on a ground of its own:
  the rules question page (the same symbol, `#666666` on the page's paper, 5.3 to 1) and a bird's page (a character in the page's ink on its bar, 9.2 to 1);
  the others close with the word "Close",
  and the same spec holds the two.
- **The reader follows a text's ancestors only.**
  A ground that something else darkens (the layer Material lays over a chip with the keyboard on it, the shadow of an open list) is not seen; for such a place look at the pixels.

### The rows of filter buttons

The panel has five rows of picture buttons, of three kinds, and a click means something different in each.
`search.component.html` draws them all the same way (a `span` with `role="button"`,
`tabindex="0"`,
`aria-pressed` and a name,
from the lists `powerButtons`,
`foodButtons`,
`nestButtons`,
`beakButtons` and `packButtons` in the component),
and a mark under a button,
a short bar (`.chosen::after`),
is what tells the kinds apart.
**A button says "pressed" to a screen reader when it carries that bar, and so does a food that must not be there**, which has the strike it always had in place of the bar and is named "fish excluded".
The bar is a border and not a background, because a forced-colours mode (Windows' high-contrast themes) paints no background of the page's own.
The three kinds:

- **Power colour, nest type and beak are rows a bird has exactly one value of.**
  They start with every value in the list,
  every button lit,
  none marked and none pressed:
  five colours that all said "pressed" ask to be switched off one by one,
  which is the old click,
  and a reader who goes by that state then clicks the four colours they do not want.
  **The first click keeps what was clicked and takes the others away**;
  it used to take away the one that was clicked,
  so a player who clicked yellow to see the yellow powers got every bird except those,
  and reached "yellow only" by clicking the four others.
  After the first click a click adds a value or takes one away, the picked ones carry the mark and the others are faint.
  Switching the last one off shows everything again, and so does adding the last one that was missing.
  The rule is [src/app/store/filter-choice.ts](src/app/store/filter-choice.ts) (`choose`),
  pure functions over the objects the query always had,
  so **the reducer and the address know nothing of it**:
  `?power=yellow` means what it always meant,
  and an address written by the old clicks (`?power=brown,pink,white,teal`) opens the list it opened then,
  with those four marked.
- **The beaks are the one row that can be left with nothing switched on**, because neither left nor right is a list of its own in the reducer: the birds whose beak points neither way.
  So the same beak clicked twice gives that list (`choose(..., 'nothing')`),
  as two clicks always did;
  both beaks are then faint and not pressed,
  and the way back at the row's end is what says the row filters.
  No colour at all, or no nest at all, lists no bird; clicks no longer reach that, and an address that says it (`?power=`) still opens it.
- **"Everything" is judged by the buttons on screen.**
  Teal and yellow have no button while no set with such a power is switched on, and a click that leaves every visible button on writes every value on, the hidden ones included.
  A hidden colour can be off all the same: picked away while it had a button, or left out by a link (`?power=brown,pink,white&expansion=base&promo=`).
  No bird on the list has it,
  so such a row has no mark and no way back,
  the list is what it is without the parameter,
  and the pick is kept in the query and in the address:
  it is marked again when the sets that bring the buttons back are switched on.
- **A food has three states** (does not matter, must have, must not have),
  as before;
  "must have" carries the mark,
  "must not have" the strike it always had,
  and its name for a screen reader becomes "fish excluded".
- **The promo packs are a player's own sets, like the expansions: one click per box, on or off, as before.**
  Each carries its mark from the start, which is how a look tells them from a row where the first click picks.
  Do not put a pack's row through `choose`.
  The marks have 8px of room under the pictures, inside the packs' own row (`.packs`), where Reset or the line under the packs would otherwise lie over them.
  From 461px nothing else in the panel stands lower for it,
  because the row takes those pixels from what had them:
  from the margin of the Fan Art Pack's switch while that switch follows the row,
  and from the row's own margin above it while the switch is not drawn (see "The Fan Art Pack"),
  which puts the packs 8px nearer to the Expansions list.
  Up to 460px the foot of the panel is a row that wraps and has no such margin, so the packs' row is 8px taller there.
- **A row that filters has a way back at its end**:
  a button with the `close` icon (`.row-clear`, "Show all power colors" and so on) that puts the row back to everything in one click and one Back step,
  and then moves the focus to the row's first button,
  because the way back itself is gone.
  It is drawn only while its row filters (`@if`, not `visibility`: `e2e/consent-placement.spec.ts` asks every `button` of the panel to take a tap).
  Its place is a slot of no width with the button positioned out of it,
  so nothing in the panel moves when it comes or goes;
  up to 620px the slot is 14px wide,
  which is what the power pictures give up on a phone.
  The beaks' one stands before them, since the row is centred and has no room after.
- **A row's tooltip is on the row, not on its group of buttons.**
  A Material tooltip stands under the middle of what it is on, stays while the mouse is on the tooltip itself, and takes the clicks where it lies.
  The row is as wide as its column, so its tooltip stands where it always stood.
  On the group it stood under the middle of the buttons, over the buttons of the row below, and a mouse moved from yellow down to the ground nest pressed the tooltip and not the nest.
  The way back is inside the row and has a tooltip of its own,
  so it puts the row's away while the mouse is on it (`(mouseenter)="powerTip.hide(0)"`),
  or the two would show together;
  the row's comes back when the mouse has left the row and entered it again.
  Where it always stood, a row's tooltip still lies over some buttons of the row below (at 1280px the colours' over nectar, wild food and no food, the foods' over the button for no nest).
  Letting clicks through a tooltip is a setting for the whole site (`disableTooltipInteractivity` in `MAT_TOOLTIP_DEFAULT_OPTIONS`), and is not set.
  A promo pack's tooltip lies the same way on what stands under the packs from 461px, which is the "Bird display" field: on its top 24px, and on its top 40px where the pack's name takes two lines.
  With the mouse brought straight down from "Birds of Continental Europe" a press at the field's middle lands on that tooltip and the list stays shut until the mouse has left the tooltip;
  from the five other packs the list opens (read with a mouse at 1280, 1000, 860, 700 and 500px wide).
  While the field was hidden the same tooltips lay on Reset, which stood in that place.
- **The names are texts of the translators' sheet**, like every other name in this panel (the tooltips, the sliders' handles; see "Internationalization").
  A button's `name` in the component's lists is marked `phrase()` and the template hands it to `appLabel`,
  so the button says the name in the visitor's language,
  and says that it is English (`lang="en" dir="ltr"`) where the language has no row for it.
  The two names that hold a value are one row each, with a place for the value: `{food} excluded` and `{pack} promo pack`, which is the pack's tooltip too.
  A group of buttons, and the group of the packs, has content of its own, so its name is the language's without a mark (`[attr.aria-label]="words('…')"`).
  The way back of a row is an icon and no word, so its name and its tooltip are `appLabel` and `appTip`.
  In English every name is what it was, which the tests of the rows ask for letter by letter.
  No language has translated the rows that came with the rows of buttons (`Show all power colors` to `Birds of Canada` in the sheet).
- **A control added to a row** goes into its `.choices` group as one more entry of the row's list, with its `name` marked `phrase()` and a row in the `Other` sheet.
  A new row of one-value buttons needs a `choose` call, a `...Filters()` getter for its mark and its way back, and an entry in `clearRow`.

**On a phone the count chips stand above these rows, inside the panel, and must take the same room under every list.**
They stand there in every window narrower than the search row needs to hold them,
which is below 706px (`STATS_IN_THE_ROW`),
in two lines,
the three kinds and under them the habitats (`.habitat-container.mobile` in `stats.component.scss`, `flex-basis: 100%`).
Left to wrap by themselves,
the habitats joined the kinds' line whenever the numbers were short enough to fit (at 325 to 436px wide),
and the first click in a row now makes the list short:
every row then stood 33px higher,
and a second tap,
aimed at where a button had been,
set the eggs slider or a food.
From 437px the full list's chips used to fit on one line and are two lines now, so they take 33px more of the panel there.
`e2e/filter-buttons.spec.ts` taps twice at the places the buttons had when the panel opened, and holds the rows in place at widths from 320 to 599px.
`e2e/search-row-counts.spec.ts` holds them in place at 640px and at the last width at which the chips stand there.

**The rows' rules are in a stylesheet of their own**,
`src/app/search/filter-rows.scss`,
which the component lists after `search.component.scss`:
the strike of an excluded food,
the mark,
the way back and the packs' room.
With them `search.component.scss` is over the 6 kB at which the build warns about a component's stylesheet, and the build measures each file of a component by itself.
A rule for a row goes there; the two files' rules apply in the order the component lists the files.

`src/app/store/filter-choice.spec.ts` holds the rule and,
through the real reducer and cards,
the lists a newcomer's clicks give;
`search.component.spec.ts` renders the rows;
`e2e/filter-buttons.spec.ts` makes the clicks in a browser (see [e2e/README.md](e2e/README.md)).

### Every control of the panel takes the keyboard

The search bar and the open panel hold 49 controls before anything is filtered:
the panel's header,
the two text fields,
the six counts of the list,
the 27 buttons of the rows,
the eight handles of the sliders,
the rulings switch,
the language picker's button,
the list of expansions,
the "Bird display" list and Reset.
The Fan Art Pack's switch is one more, between the promo packs and the "Bird display" list, while the site has that filter (see "The Fan Art Pack").
Tab reaches each of them, in the order of the screen, and each shows where the keyboard is.
Seven were elements with a click on them until 8 December 2026: the six counts (`StatsComponent`) and the rulings switch.
Tab passed them by, and a screen reader was told a number and nothing else.

- **Those seven are `<button type="button">`.**
  A browser gives a button the keyboard, clicks it at Enter and at Space and says that it is a button, so none of them has a `tabindex`, a `role="button"` or a handler that clicks.
  The one handler for a key is `enterOnce()` in [src/app/search/three-states.ts](src/app/search/three-states.ts):
  a browser clicks a button again at every repeat of an Enter that is held,
  and the repeats are cancelled,
  as they are on the buttons of the rows.
  What a button looks like by itself is taken off in the stylesheet (`appearance`, padding, border, ground and the font),
  so each stands and looks as the element it was:
  with the keyboard nowhere,
  pictures of the panel from before and after differ in no pixel,
  closed and open at 1280x800 and 390x844 and on a first visit at 1280,
  1000 and 390px wide.
- **Names.**
  A count is named by what it holds, its number and its picture's `alt`: "707 birds", "403 forest birds".
  The rulings switch is its count and "Official rulings", in a span that is not drawn.
  The cross of a chosen bonus card's chip is "Remove"; it was "cancel", the name of its icon.
  Every one of those words is a row the sheets had.
- **States.**
  A count of a kind of card says `aria-pressed`, and is pressed while that kind is in the list.
  The rulings switch is `role="switch"` with `aria-checked`.
  It does not say "pressed":
  `search.component.spec.ts` holds the form to nothing but the buttons of the rows saying that,
  which is how it holds the Fan Art Pack's switch to being gone while that filter is hidden.
  The tooltip of each ("Filter out all birds", "Show official rulings") says what the next press does, and is its description for a screen reader, because Material describes an element by its tooltip.
- **A food and a habitat's count have three states, and `aria-pressed` has two values.**
  Not a filter (0), only the birds that have it (1), only the birds that do not (2): a click, a tap, Space or Enter goes one state further, and from the third to the first.
  The way back of the foods' row and Reset put it at 0 from anywhere.
  A mouse reaches each state as it always did, and so does a finger.
  The button says "pressed" in states 1 and 2,
  its name says "excluded" in state 2 ("fish excluded", "forest birds excluded": the row `{food} excluded`, with the name of the count's picture in the food's place),
  and it is described by the line of its state (`aria-describedby`, to one of three elements that are not drawn),
  which also says what the next press does (`THREE_STATES` in `three-states.ts`):
  the second says that the button keeps only the birds that match,
  and that a press leaves those birds out instead.
  A screen reader does not read a description again when it changes,
  so a press is told:
  the form has a line with `role="status"` (`.three-state-told`),
  which says the button's name as it is now and the line of its new state.
  **A habitat's count in state 2 is named without its number.**
  The list has no bird of that habitat then, so the number is 0, and "0 forest birds excluded" says that no forest bird is left out.
  The number is still drawn, and the button's name is what the line told: "forest birds excluded".
  What the line says is made anew at every press, so that two presses that lead to the same words are two announcements, and is taken away by any other change of the form (`onQueryChange()`).
  Back and Forward take it away as well (`onMoved()`): they put another view into the form, and the line would go on saying a press that was just undone.
  The line is outside the panel, which a habitat's count is pressed without opening, and after the row of chips, which follows the panel directly.
  The counts' own three lines are in `StatsComponent`, with ids of their own for each place the counts are drawn in.
- **The three lines are English in every language, and say so** (`appEnglish`).
  They are rows of no translators' sheet: rows were being added to every workbook by another change when they were written, and a workbook cannot be merged.
  `NOT_WORDS` in `test/interface-words.test.mjs` names the three with that reason.
  **On the day they get rows**,
  add them by a script as the other parts add theirs,
  say them through the lookup (`words()` in the two components),
  mark each element by `english()` of its text,
  and take the three entries out of `NOT_WORDS`,
  which fails on an entry that fits nothing.
- **The ring is one for the whole form**: `src/app/search/keyboard.scss`, 2px of `#555555`, under `:focus-visible` alone, so that a press with a pointer draws none.
  It is 6.9 to 1 on the panel.
  On a faint button of a row it is black:
  `opacity: 0.5` is on the button itself there (`e2e/filter-buttons.spec.ts` reads it on the button),
  so the ring is at half strength too,
  and black at half strength is 3.9 to 1 (a browser draws it `#797a77` or `#7a7b78` on the panel, 3.98 or 3.92 to 1).
  The header's ring is inside its edge, because the panel cuts off what reaches out of it.
  The panel's header,
  Reset and the two crosses that clear a field used to show a shade of their own ground (1.3 to 1.4 to 1),
  and the buttons of the rows the browser's own ring,
  which is another ring in every browser.
  A text field and a list keep the line Material draws under them, 8 to 1 on the panel.
  The counts' ring is in `stats.component.scss`.
  **Up to 460px a rule of `search.component.scss` sets `margin-top` on every `button` of the right-hand column.**
  It was written for Reset and reaches the rulings switch now that it is a button; `keyboard.scss` puts it back where it stood.
  The rules are in a file of their own because `search.component.scss` is at the size at which the build warns.
- **In an open list the option the keyboard is on has the ring too, and only while the keyboard works the list.**
  Material shows that option by a shade of its ground, 1.27 to 1 beside the options around it, whether a key or a pointer opened the list.
  The rule for a list of the form (Expansions and "Bird display") asks whether the list's field shows the keyboard (`mat-select:focus-visible`), which it does not after a press with a pointer.
  The bonus cards field is a text field, and a text field shows the keyboard however it was reached.
  So the form says on that field whether the keyboard works it (the class `by-keys`, `bonusByKeys` in `search.component.ts`):
  when a key brought the focus to it and from the first key pressed in it,
  and not after a press with a pointer,
  whose list looks as it always did.
  A press on the field's label gives the field the focus with no press on the field itself,
  so what brought the focus is read from what the visitor last used on the page,
  a key or a pointer,
  which the CDK keeps (`InputModalityDetector`).
  A list is drawn outside the form, in a layer of the page's own, so the two rules begin at the page (`html:has(…)`, under `::ng-deep` in `keyboard.scss`).
- **The cross of the bonus cards field hands the keyboard to the field, when it was pressed from the keyboard.**
  The cross is gone with what it clears.
  Material's field gives the focus to the first chosen card at a click inside the field,
  and the cross has just taken that card away:
  the keyboard was then on nothing (`document.activeElement` was the page's body),
  and a screen reader had lost its place.
  `backToField()` in `search.component.ts` gives the field the focus once the form is drawn again,
  when the click came from a key,
  which a browser says by a click that counts no press (`MouseEvent.detail` of 0).
  The suggestions open then, as they do when Tab comes to the field.
  A pointer's press is left as it was: with a chosen card it leaves the focus on nothing, and a text field with the focus opens a phone's keyboard over the list.
  With a text and no chosen card Material's field puts the focus in the field itself, for a key and for a pointer, and so it does for the cross of the search box.
  **An Enter that pressed the cross chooses nothing while it is held.**
  A browser clicks the cross when Enter goes down, and the key is still down when the keyboard is in the field, where the first suggestion is marked and Enter chooses the marked card.
  A held Enter cleared the field and then chose the first bonus card of the list, with a chosen card through the form's hand-over and with only a text through Material's own.
  So the cross hands its keys to `enterPressesOnce()` (`crossKey()` in `search.component.ts`; see "Leaving a card"),
  with the repeats `'unheard'`:
  they are cancelled and end at the window,
  before anything in the page hears them,
  until Enter is let go.
  Cancelled alone is not enough there: Material's list chooses at an Enter whether or not the key was cancelled.
  Space clicks when it is let go and is left alone, and the Enter after the one that was let go is a press of its own, which chooses the marked card as it does when Tab came to the field.
- **A press on a count in the header is the count's.**
  The click stops at the count and the key stops at the header's title (see "The search field sits inside the filter panel's header"), so neither opens or closes the panel as well.
- **Where the counts stand follows the window's width.**
  They stand in the search row from the width at which the row holds them, and inside the open panel in a narrower window (`STATS_IN_THE_ROW` in `src/app/search/stats-in-the-row.ts`, `canFitStats`).
  "The search field sits inside the filter panel's header" has the width and how it was measured.
  The counts are made anew when a window crosses that width.
  Either way they are the six stops of Tab after the search field: in the row they follow the field, and in the panel they stand above the bonus cards field.
  **No count that Tab stops on is out of sight.**
  While the counts stood in the row from 600px,
  a part of each habitat's count was cut off at the row's end in a window up to 671px wide,
  and a count that is a button is a stop of Tab whether it can be seen or not.
  `e2e/filters-keyboard.spec.ts` walks the counts at six widths on either side of that width and holds each to standing where the width says,
  whole in the window,
  with nothing cut off,
  a press at its middle its own,
  and the search field where it stood,
  because a browser moves a row sideways when the keyboard comes to a control that the row cuts off.
  The keyboard's place on a count is lost at that crossing, as it is on any element that leaves the page.
  A picture of the whole page makes the headless browser of the tests report a window of 1 by 1 for a moment,
  which is such a crossing:
  a test that takes one loses its counts,
  so `e2e/filters-keyboard.spec.ts` takes pictures of the window only.
- **The language picker's button is a stop of the walk, and the picker's own in everything else** (see "The language picker").
  It stands among the filters, after the beaks and before the list of expansions, and is the stop between them at every width.
  It shows the keyboard by a ring of its own, 2px of the picker's ink.
  `controls()` holds it to its place in the order of the screen, to its role and name and to showing the keyboard; what it opens is held by the picker's tests.
- **A control added to the panel** is a real button or input where the markup allows,
  is named by a row of the sheets,
  says its state,
  and goes into `controls()` of `e2e/filters-keyboard.spec.ts` at its place in the order of the screen,
  where the walk fails until it has the keyboard and a ring.
  That list reads the flag of the Fan Art Pack filter and has the switch while the build draws it,
  and no test of the file names how many controls there are,
  so a build with the flag set is held to its own panel by the same tests.

### Cookies, consent, and preferences

The site asks no question about cookies and does not use Google Analytics.
What it keeps on a visitor's device is what the visitor picks, the daily puzzle's results and the site's own files, and nothing is kept for counting (see "The count without cookies").
`e2e/kept-on-device.json` is the one list of all of it,
with every host a visit asks:
`e2e/kept-on-device.spec.ts` walks the built site against it,
and `test/count.test.mjs` holds the README's paragraph "Kept on your device" to its sentences.
**A change that keeps something new on a device, or asks a new host, goes into that list first**, and with it into the README.

**The preferences are cookies,
kept from the moment the visitor sets them**:
`language` (180 days, `KEPT_FOR` in `view-address.service.ts`),
`assetPack` (180 days),
and `expansion.<core|european|oceania|asia|americas|promoAsia|promoCA|promoEurope|promoNZ|promoUK|promoUS>` (365 days; `'0'` means off; *absent* means on, hence the `!== '0'` checks).
`CookiesService.setCookie` writes one, and nothing stands before it: a visitor who sets nothing gets no cookie.
The `language` cookie holds a choice, English like any other language, and no cookie means that the visitor never chose (see "A first visit's language, and what is kept of a choice").
A language that an address only names is shown and not kept.
The `assetPack` cookie holds a display only where it is not the one a first visit is shown, and choosing that one again deletes the cookie (see "The display a visitor starts with").
The sets are written together when one is switched: the five expansions by the Expansions list, the six promo packs by a pack's button.
The daily puzzle's results are the one thing kept outside cookies: one entry of `localStorage`, `wingsearch.daily` (see "The daily puzzle").
The service worker and its caches are the browser's copy of the site's files (see "What the service worker keeps for a visit without a connection").
Initial state is read from cookies in two places — `initialState` in the reducer and `ViewAddressService.home`,
which `AppEffects` and the `SearchComponent` constructor both go through (see "View in the address") — keep them in sync when adding a preference.

**Where a cookie lies.**
A browser puts a cookie that is written without a `path` on the folder of the address the page was loaded at:
`/wingsearch` for the list's own address and for Birdle's,
and `/wingsearch/card` for a card's.
A page reads the cookies of the address it was loaded at, and neither the reading nor the writing follows the address as the router changes it (measured in the tests' browser).
So a preference that was set on a page loaded at a card's address lay on the folder of the cards,
where the list's own address does not look:
a language picked there was English again at the next load of the list (measured on 12 Dec 2026).
`setCookie` therefore writes a cookie without a `path` on the folder the site is served from (`/wingsearch`, which is where a page loaded at the list's address always wrote),
and first takes away a copy on the page's own folder,
which would hide it from that page.
A copy that an earlier version left on the folder of the cards is taken away only when the preference is set again on a page loaded there;
until then such a page reads that copy first (`getCookies` returns every copy, most specific path first).
`e2e/kept-from-the-pick.spec.ts` holds a pick to its cookie, to its days and to the next load of the plain address, on a page loaded at the list's address and on one loaded at a card's.
`src/app/cookies.service.spec.ts` holds what the service hands the browser:
the two writes of a preference,
the site's folder,
both folders for a preference that is taken away,
and a named folder or host written exactly there.

**What the site removes at its start** is what it stored or let be stored while it asked a cookie question,
and no longer uses (`LeftBehind` in [src/app/left-behind.ts](src/app/left-behind.ts), called once by `AppComponent`):

- **The answer**, the cookie `consent`, whatever its value (`granted`, `denied`, or the `1` of the one-button banner before the question).
  The question wrote it on the folder the site is served from; the banner before it wrote it without a path, so a copy can lie on `/wingsearch` or on `/wingsearch/card`.
  An answer the page can see is removed from each folder it can lie on.
  From a page that was not loaded at a card's address the folder of the cards is out of sight,
  so one cookie that has already run out is written to that folder at every start:
  it removes a copy that lies there and stores nothing where none does.
- **Google's cookies**,
  by name as the question's "Decline" removed them:
  `_ga`,
  `_ga_<id>`,
  `_gid` and `_gat…` (`TAG_COOKIES`),
  on the path `/` of the host,
  for the host itself and for the host with a dot before it.
  **That path is every site's on this host, not this site's alone**: a sister site that keeps cookies of those names there loses them when its visitor opens this site.

It keeps no mark that it has run: a second load finds nothing and removes nothing.
No preference and nothing of Birdle is touched.
**Its lines may go**:
the answer's after 10 June 2027,
180 days after 12 Dec 2026,
which is how long an answer was kept,
and Google's after 12 Dec 2028,
the life its tag gave its cookies (two years, not checked).
A browser whose service worker still shows the page from before can be given an answer or Google's cookies once more on that one load,
some days after the change landed;
what is left after those days lies there until it runs out,
and nothing reads it.
`src/app/left-behind.spec.ts` holds each name and each folder, that nothing else is touched and that nothing is stored.
`e2e/returning-visitor.spec.ts` holds it in a browser under the published name:
one load removes the answer,
for each of its three values and from each folder,
and Google's cookies,
and the preferences and Birdle's entry stand and are shown.

**What was there, and why it went.**
Until a change asked on 12 Dec 2026 the site loaded Google Analytics for a visitor who said yes to a cookie question, and counted every visit without cookies beside it.
`AnalyticsService` owned the tag and the decision,
`ConsentComponent` asked on a first visit in the room under the search panel,
the footer's "Cookie settings" asked again,
and `setCookie` wrote nothing until the question had an answer,
so a pick made before an answer was carried in the address.
A check of everything the built site keeps on a device or asks of another host came first,
and found that nothing but Google Analytics needed a question:
the preferences,
the puzzle's results and the site's files are kept for the visitor's own use,
and the count without cookies keeps nothing on a device.
So Google Analytics went, and with it the question, "Cookie settings" and the wait for an answer.
Every event a control sent to Analytics (`appAnalyticsEvent`) went too:
what is used is counted by `appCount` alone,
and the count lost the three names of the question's controls (see "The count without cookies").
What `ViewAddressService` and `browser-history.ts` did only so that a tag was not told the view went as well:
the address without the view that the tag was handed,
and the ending of Back,
Forward and a page shown again at the site's own listeners.
Nothing was put in the question's place: a first visit is laid out as a visit after an answer was.

**What holds it.**
`test/no-analytics.test.mjs` reads what the site is built from, its tools and its tests: no host of Google, no tag, no data layer, no id of a property, and no part of the app that served them.
It also holds every file that a browser test imports to being a file of the repository:
the runner loads every spec file before it starts one test,
so a spec that imports a file that is gone,
as one from another branch imported the tag's stand-in,
keeps every browser test from running.
`tools/card-pages/no-analytics.test.mjs`, part of `npm run test:pages`, reads the build for the same.
In a browser a request to a host of Google Analytics fails any test (`GOOGLE` and `NO_GOOGLE` in `e2e/fixtures.ts`).
`e2e/asks-nothing.spec.ts` opens every kind of page,
on a first visit and for a visitor who comes back with a stored yes and Google's cookies,
and fails on a question,
on "Cookie settings",
on a request to Google and on a script,
a frame or a picture of another host.
`e2e/consent-placement.spec.ts` keeps its name and holds that every control of the open filter panel takes its own taps on a first visit and that a card is on the first screen.
`e2e/panel-slides.spec.ts` holds what `e2e/question-leaves.spec.ts` held of the room under the panel: it slides with the panel, both ways.
**Many browser tests still put the old answer into the browser before a load** (`consent=granted` or `consent=denied`):
the cookie means nothing any more,
the site removes it at its start,
and those lines wait for one sweep.

**Lessons that still hold for whoever touches cookies.**

- A cookie is one by its name, its path and its domain together: to remove one, write it expired at the same path and domain, and where a copy can lie on more than one folder, at each.
- `document.cookie` goes by the address the page was loaded at,
  for what it reads and for where it writes without a `path`;
  `history.pushState` and `replaceState` change neither (measured in the tests' browser).
- A sandboxed document throws on cookie access: the service catches it, reads nothing and writes nothing.
- The lookup that `TranslatePipe` reads is kept in signals.
  What is on screen before the language file arrives,
  as the footer's line about the count is,
  is written by `appWords`,
  whose effect runs again when the lookup changes;
  a plain field left such a text in English.

### The count without cookies

Every visit to the published site is counted, for every visitor: [src/app/count.service.ts](src/app/count.service.ts) sends one request to GoatCounter's `/count` address when a page is first seen.
Birdle is counted on a line of its own, and of a game of Birdle a guess and how the game ended, by requests of the same kind to the same address.
So is the use of a control, by the control's name, the first time after a page has loaded.
So is a screen that is drawn, by a name of its own, whether a press or an address opened it.
And beside the name of a control or of a screen a second name can say which one of the site's own things it was:
the food of the row of foods,
the card whose page is drawn,
by its number,
the language the site is shown in.
And a page says what it meets without a press,
by a fixed name:
a historical plate on a bird's page or none,
a picture of fan art and its maps,
a list that shows no card,
an address the site has no page for,
a file that does not arrive,
an error that nothing caught,
and the installed app.
The kind of each page that is opened is counted by one more such request, to a second address.
Those requests are the whole count: no script of the counter's is loaded.

- **The addresses are two lines of `src/index.html`, and stand nowhere else.**
  `<meta name="count-visits">` holds this site's own counter, which counts visits, Birdle, what is told of a game, the controls that are used, the screens that are drawn and the language.
  With its "Sessions" on, one browser name behind one internet address is one visit in eight hours, and is counted once in that time for each other name it sends.
  `<meta name="count-views">` is for a second counter, one that several sites share and that counts every request it is sent: page views by kind.
  **It holds `https://navarog.goatcounter.com/count`, so a request is sent for a page view.**
  Emptying it switches those off and nothing else.
  **Nothing of Birdle's own line, of a game, of a control, of a screen's own name or of the language goes to it**, set or empty.
  Emptying `count-visits` switches the whole count off, whatever the other line says, and the pages then say nothing about a count.
  **Either line is the whole change: nothing else in the repository names the state a build is in.**
  The pages' words follow the lines,
  the Karma specs hand the service addresses of their own,
  the data test and the build test hold each line to being empty or the one address it is for,
  and the browser tests read the lines of the build under test (`e2e/count-lines.ts`).
  So a commit that changes one line passes every test and is deployed.
  That was tried: the data tests, Karma, the build tests and the whole browser suite were run on the source and the build of each of the three states.
  The lines are read once (`COUNT_ADDRESSES`).
  The card pages, `rulings.html`, `birdle.html` and `404.html` are copies of the shell, so each has the same two lines.
  `test/count.test.mjs` holds the source to it: the two lines, each empty or the one address it is for, and no host of the counter's named anywhere else under `src` or `tools`.
  `tools/card-pages/count.test.mjs` holds the build: every page has the lines of `src/index.html`, and no script, stylesheet or data file holds an address.
  A visitor whose service worker has the site gets the page of the version before on the first load after a deploy, so a changed line reaches them one load later.
- **Only the published site counts.**
  The service sends nothing unless the page's host name is `navarog.github.io` (`LIVE_HOST`):
  a local build,
  the dev server,
  a preview,
  the renderer of the link-preview pictures and a copy somebody else publishes count nothing,
  and neither does a page inside a frame.
  So no test of the suite can reach the counter by leaving something out: every test browser shows the build at a local address, and `e2e/fixtures.ts` would refuse the request and fail the test.
  The tests of the count show the build under the published name, with every request answered on the machine (`e2e/count-stand-in.ts`).
- **What is sent** is a `POST` without a body,
  its fields in the address:
  `p`,
  which is `/` for a visit,
  `/birdle` for Birdle's own line,
  and a name for a guess,
  a game's end,
  a control that was used,
  a screen that was drawn,
  which one of the site's own things it was,
  what a page met without a press or a page view;
  `r`,
  on a visit and on Birdle's line of a page that was loaded on Birdle,
  the site the visitor came from;
  `e=true` on every name that is no path,
  which tells the counter that the name is an event;
  and `b=153` from an automated browser (`navigator.webdriver`),
  which the counter answers and does not count.
  A guess is `birdle-try-<n>-unsuccessful` or `birdle-try-<n>-successful`, with its number in the game from 1, and a game that no guess solved ends as `birdle-out-of-tries` or `birdle-gave-up`.
  A solved game has its last guess's `-successful` and no other end.
  The names follow `GUESS_LIMIT`:
  `count.service.spec.ts` makes the list of everything that can be sent from that limit,
  from the service's three lists of fixed names and from the site's data (with eight guesses,
  sixteen names of a guess,
  the two ends,
  the two paths,
  the 56 names of controls,
  the 7 names of screens,
  the 8 names of what a page meets and a name for every member of the 30 families),
  and holds the service to it whatever it is handed.
  **No name holds anything typed, a value a slider or a field was set to, a ruling's id, the puzzle's number, a day, or the bird of a guess or of a day of Birdle.**
  **Nor an error's text, an address, a file's name, the browser's own languages, or anything that is kept in the browser.**
  A digit stands in a name in two places: as the number of a guess, and as the number of a card whose page is drawn or that is picked as a bonus filter.
  With a views address a page view is `wingsearch-view-list`, `-card`, `-rulings` or `-birdle`.
  Those names carry the site because that address is shared; the visits address is the site's own, and its names carry none.
  The request is made with `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`: the browser sends no cookie with it, keeps none from the answer, and names no page in a `Referer` header.
  What a browser adds by itself is the internet address it connects from (from which the counter takes the country),
  its own name (`User-Agent`),
  its languages,
  and the header `Origin`,
  which names the site's host.
- **The service is never handed an address or a title.**
  `AppComponent` tells it the kind of page,
  one of four words (`pageKind`),
  and for a card's page the card's number (`cardNumber` in `count-families.ts`):
  the digits after `/card/` as the router writes them,
  and nothing else of the address.
  What the router takes for a parameter of that segment (`/card/182;x=1`, which nothing on the site writes) is read past, as the router reads past it.
  A number is sent only if the card data has a card with it.
  Birdle's page tells it the number of a guess and whether that guess solved the puzzle (`guessed()`), and how a game ended that no guess solved, one of two words (`ended()`).
  A number that is no whole number from 1 to the game's limit sends nothing, and neither does any other word for an end.
  A control tells it its name, one of the service's own list (`used()`), and a string that is not in the list sends nothing.
  With the name a control can hand over a value of the site's data (the food a button stands for), which is sent only if the family's list has it.
  **Every fixed name that is sent is written in the service,
  and a member's name is made in `count-families.ts` from a list of the site's**:
  nobody hands either a name,
  and nothing that is handed over is put into a name unread.
  Of the page's own address it reads the host name and the origin.
  Of the page the visitor came from it keeps the host (`https://www.example.com`),
  nothing where that is this site itself,
  and the plain address of a sister site on the same host (`https://navarog.github.io/wyrmsearch/`).
  It also reads whether that page was this site's Birdle, which it neither keeps nor sends: a card of a page that was loaded from Birdle is not counted by its number (below).
  It sets no cookie and writes to no store.
  `count.service.spec.ts` hands it a stand-in browser that writes down every property the service reads and everything it touches,
  and `e2e/count.spec.ts` puts a made-up word wherever a visitor's words can stand (`find`,
  `q`,
  `plain`,
  `ask`,
  an unknown parameter,
  the fragment,
  an unknown path,
  the referring page's address) and looks for it in every request.
  `e2e/count-controls.spec.ts` types such a word into every field,
  opens a card,
  presses a ruling's link and picks a language,
  and looks in every request for the word,
  the card's name and number,
  the ruling's id and its source's host,
  and the language.
  **Handing the service anything else, or adding a field, changes what the pages may truthfully say** (the last point).
- **A control that is used is counted by a name of its own, once for a page load.**
  `CONTROL_NAMES` in the service is the one list of the names, 56 names, and `ControlName` is its type: what `used()` takes and what a template hands over.
  A name is small letters and hyphens.
  **A control's fixed name says which control was used and nothing more**: nothing that was typed, no ruling's id, no value a slider or a field was set to, no bird and no day.
  It goes to the visits address as an event (`e=true`), as a guess of Birdle does, the first time its control is used after a page has loaded.
  The service keeps the names it has sent in memory, and nothing is stored.
  A second use sends nothing: the counter counts a name once for a visitor in eight hours, so a second request would add nothing.
  A name that could not be sent, because the page was never in sight or sixteen requests were waiting, is not kept, and the control's next use is counted.
  **Only a visitor's own click, tap or key press on a control is a use.**
  What the page does by itself is none:
  a search,
  filters or a language that an address or a cookie brings,
  a card or a rules question opened by its address,
  the how-to-play sheet a newcomer is shown,
  Back and Forward,
  a note that shows under the mouse or with the keyboard's focus,
  and the list as it is scrolled.
  **A template says it with `appCount="filter-nest"` on the control's own element** (`CountDirective`, [src/app/count.directive.ts](src/app/count.directive.ts)).
  What a use is follows the kind of control:
  something typed for a text field (the browser's `input` event),
  a handle moved to another value for a slider (`userChange`),
  the panel opened for the header of the filter panel,
  an option that the visitor picks for the Expansions list and for the list of the bonus field (Material says which change is the visitor's),
  and a click for everything else,
  which is also what a browser makes of Enter and Space on a button,
  a link and a fold's line,
  and what the site's own key handlers make of them on a tile and on a filter's button.
  The directive reads nothing of its element but which kind of element it is, and it listens outside Angular's zone, because counting draws nothing.
  The part about the bird is markup from a file and has no template.
  So `BirdSideComponent` tells the service itself,
  from the one click listener it has (`pressed()`):
  a link to another place of the part,
  a small "i",
  a link to the bird on another site,
  any other link that leaves the site,
  and the frame's own link under the line of a part that is not written,
  which leads to a form and says the forms' name (`bird-page-form`).
  A press on the line the page puts after the part,
  inside the part's element,
  is not the listener's:
  that line is the site's and no control of the part,
  and its link says its own name by its own element (`bird-page-form`).
  The frame of a bird's two maps says that it was turned (`MapFrame.changed`), which only a chip, an arrow and a finger do.
  **A template is not checked against the list by the compiler** (`strictTemplates` is off), so a string that is no name is caught in two other places.
  The service sends nothing for it.
  And `test/count.test.mjs` reads every `appCount` of a template and every `used(` of the code,
  and fails on a string that is not in the list,
  on a binding or a value put together in the place of a written name,
  on a name of the list that nothing hands over,
  and on a row of the table below that is not the list's.
  **A row of buttons has one name, and a family beside it.**
  The eight foods are `filter-food`, which counts every use of the row, and the button that was pressed says which food with a name of the family (`filter-food-fish`).
  The four sliders have a name each and no family: where a handle was moved to is a value, and is never told.
  **A link that leaves the site is counted by its kind**:
  `link-species` for the bird on another site,
  `link-source` for where a ruling,
  a picture or a statement comes from,
  `link-footer` for a link of the footer,
  `fan-art-submit` and `bird-page-form` for the forms,
  `link-translations` for the translators' folder and `link-mail` for a letter to the site's owner.
  The address is never read.
  **After the name of the first three a second name says which site,
  which kind of source or which link of the footer it was**,
  by a fixed word of the code (`link-species-ebird`, `link-source-scan`, `link-footer-author`).
  A template writes the word beside the name (`appCount="link-source" countOf="scan"`).
  The species links under a card take theirs from the link's label,
  and the links of the part about the bird,
  which is markup from a file,
  from the link's own words (`siteOf()` in `src/app/count-part.ts`):
  each is looked up in the list of three sites and is sent only if it is one of them.
  **A link that is added later without such a word, or with a word the code does not have, is counted by the fixed name alone**, and `count.directive.spec.ts` holds it.
  So is a link of a card's page where the card's own number is not sent: over Birdle `link-source` and `link-species` say no second name (below).
  **Not counted**,
  each because of what it is:
  the ways out of a card (the cross, Escape, a click beside the sheet and Back, which the browser does not tell apart from Forward);
  the buttons that clear a field or put a row back,
  and the cross of a chosen bonus card's chip,
  which undo a control that is counted;
  a press on a field that types nothing,
  Enter in the search field,
  and what is typed into the bonus field,
  which only narrows the list a card is picked from;
  the Expansions list as it is opened,
  since the pick is what is counted of it;
  of the language picker its cross,
  and what is typed into its field while it finds no language;
  a chip of a search read as a sentence;
  the Fan Art Pack's switch,
  which is not drawn and has no name in the list (see "The Fan Art Pack");
  the links of the note of a pack that only a local build has;
  the "+N" that shows the rest of the cards a ruling is filed under,
  and its "Show less";
  the buttons of the rules question page but its examples;
  Birdle's guess box and its questions,
  since a game is counted by its guesses and its end,
  "Start guessing" on the sheet a newcomer is shown,
  "Clear my results",
  which asks,
  and "Try again";
  and every "Close".
  **Counted since 11 Dec 2026,
  each by a name of its own,
  and not before** (asked on 10 Dec 2026: the count is told everything else that is used and met):
  the "Bird display" list,
  by its name and after it by which display was picked (`bird-display-plates`),
  where a pack that only a local build has says the list's name alone;
  of the language picker that something typed into its field found a language (`language-searched`, and never what was typed),
  the way to the dialog about helping with a language (`language-help`) with the two links in it,
  and a language that the visitor picks,
  in the picker or by a button of a first visit's line,
  by which language it was (`language-picked-de`);
  a button of a first visit's line about its language (`first-visit-way`),
  by which of the three buttons it was;
  the mark "About this translation" on a card's texts that are not printed,
  "Show the English text",
  the same mark at the head of a part about the bird that shows a machine's texts,
  with the same button in its box,
  each by the name the card's mark and button have,
  "English original" under a ruling that is shown in translation,
  and every "Suggest a better translation",
  none of which the site as it is shows to a visitor;
  the two links of a bird's page that lead to a form (`bird-page-form`),
  by which of the two it was;
  a card opened over Birdle (`birdle-card`),
  which is one fixed name whichever card it is;
  Birdle's link back to the list and the "Yes, clear" of its results;
  the rules question page's field,
  once a question has rested,
  by whether the page calls a ruling close (`rulings-asked-found`, `rulings-asked-nothing`),
  and an example that is pressed (`rulings-example`),
  which is not counted as a question asked;
  "Plate credits",
  wherever it stands;
  and the footer's links.
  **The second way of the two forms of a bird's page stands inside the part's element**,
  where the part's one listener would take it for a link that leaves the site and count it as a source,
  so that listener leaves alone what the page puts after the part,
  and the link is counted by its own element.
  **A third link leads to the second of the two forms**: "Propose this part", which the part's frame puts under the line of a part that is not written (see "The bird side of a bird's page").
  It is made in code and has no element of a template,
  so the part's listener says its name itself,
  the forms' one name and the correcting form,
  as the line after the part says them:
  the family's members are the forms and not the links,
  so the count does not tell the two links apart.
  **The mark of a part that shows a machine's texts stands inside the part's element too**,
  and the part's one listener leaves the mark and its box alone,
  as it leaves the line the page puts after the part:
  the mark and the two buttons of its box are counted by their own elements (`translation-note`, `translation-english`, `correction-link`).
  A name says the kind of control and not where it stands, so the list has no name more for them.
  **`birdle-share` says after the press how the result went out**: by the device's share sheet (`sheet`), copied (`copied`), or neither (`failed`).
  The press itself is counted by the button, as it was, so a share sheet that the visitor closes is the press alone.
  **`birdle-sheet` says after the press which of the three buttons it was** (`how-to-play`, `results`, `your-results`).
  A press of the middle button on a link opens the link and is no click to a browser, so it is not counted; a click with Control held is.
  The scrolling of the list is not counted either: no press makes it.
  **A phone and a desk are not told apart**: no name says how the page was laid out.
  The same control has the same name at every width, and the one name a wide window never sends is `related-rulings-fold`, because that fold is drawn up to 760px only.
  **The list of fixed names is to stay short.**
  `count.service.spec.ts` and `test/count.test.mjs` hold the names of controls under sixty and write the names of screens and of what a page meets out.
  **The list has 56 names**: a control that would be the sixtieth meets both tests, and the limit is then raised on purpose, in both, or a name is given up.
  Three names left the list with the cookie question (asked on 12 Dec 2026): `consent-accepted`, `consent-declined` and `cookie-settings`.
  Nothing sends them any more, so a number beside one of them in the counter is from the days between 11 Dec 2026 and the day the question left the site.
  The members are as many as the site's data has, and a card that is added brings its name with it.
  **To count another control**:
  add its name to the list,
  put `appCount` on the control's own element,
  add its row to the table,
  and read the sentence about what is used in the part "What is counted" of the README:
  a control that is none of the things it names makes it untrue.
  Four names of the list are at the edge of the sentence's words:
  `search-typed`,
  which says that something was typed into the search field and what the search came to,
  the two folds of a card's page and `bird-map-switched`.
  `e2e/count-controls.spec.ts` then wants the control pressed in one of its walks (`e2e/controls-walk.ts`) or by a test of `e2e/count-met.spec.ts`,
  which `e2e/count-more.ts` lists,
  and fails until the two send every name of the list between them.
  **Where the control's template already has an element with the same name, the walk is not enough**: a name leaves once after a load, so the walk holds whichever of the two it presses first.
  `test/count.test.mjs` fails on such a template until that test's list has it with the number of its elements,
  and the test of `e2e/count-controls.spec.ts` that the list names presses each of the elements after a load of its own.
  The data test reads no press: its list is changed only once the new element is pressed that way.
  The list and the options of the bonus field are two such elements that one press reaches together:
  the list hears that a card was picked and the option says which card it was,
  so the test the list names for them picks a card and holds the field's name and the card's number after it.
- **A family says which one of the site's own things it was.**
  A family is a fixed name and the values the site's data has for it, 30 families in [src/app/count-families.ts](src/app/count-families.ts) (the last table below).
  A member's name is the fixed name, a hyphen and the member in small letters, digits and hyphens (`wild (food)` is `wild-food`, `promoCA` is `promo-ca`).
  **A member comes from a list of the site and never from the visitor**:
  the keys the search form's own query has,
  the numbers the card data gives its cards,
  the codes of `i18n/languages.json`,
  the ids the birds' files give the sections of the part about the bird.
  Where the site's data has no list of a thing,
  the members are a few fixed words of the code,
  written out in `count-families.ts` and chosen there from what the code itself distinguishes:
  the links of the footer,
  the kinds of source,
  the three sites a bird is linked on,
  the three displays every build has,
  the ways a result of Birdle goes out.
  `memberName()` looks a value up in its family's list as it is handed over and answers with the list's own name for it,
  so a string the data does not have,
  a number no card has and a code no language has send nothing,
  and no value is sent under another family's name.
  **Every fixed name that was sent before a family stood beside it is sent as it was**:
  a family adds a name and takes none away,
  so the fixed name is the family's total and the members say how it is shared out.
  Each member is sent once for a page load, after its control's name.
  A template hands a member over beside the control's name,
  as a value it has from the component's own lists (`appCount="filter-nest" [countOf]="button.nest"`) or written out (`countOf="birds"`),
  and the part about the bird hands over the section a press stands in (`sectionOf()`, `sectionAt()`: the id of the `<section>` around it).
  `test/count.test.mjs` fails on a `countOf` that is put together,
  on one beside a control that has no family,
  on a written value the data does not have,
  and on a list written in code that is not the data's.
  **What a member of a row of buttons says is which button was pressed, not what the row then filters by.**
  A food has three states and a press goes to the next: the first press on a food after a page has loaded is counted, which from the form as a first visit shows it is "must have".
  Whether a food is excluded, and whether a set, a pack or a kind of card was switched on or off, is not told.
  **A typed search is told by what it came to**, a family of `search-typed`: cards the text found (`text`), the closest names in their place (`names`), a reading as a sentence (`sentence`), or nothing.
  `CountSearch` ([src/app/count-search.ts](src/app/count-search.ts)) reads it from what the list shows once the typing has rested for a second,
  because the list follows every letter and a half-typed word finds nothing.
  Of the text it reads whether there is any; of a search that an address or Back brings nothing is told at all, no name of the family and not the member `nothing`.
  **The one thing that plays a tab's part is the frame of a bird's two maps**, and its family is the view that was turned to (`seen`, `range`).
  **No family**:
  the sliders,
  for the reason above;
  a ruling,
  whose id is never told;
  the button that fetches a language's texts as a spreadsheet (`language-spreadsheet`),
  because the file is of the language the site is shown in,
  which the same page load has told (`language-shown-<code>`, below):
  a name of its own for each language would tell the counter nothing more,
  and would be a second request for a press;
  and of Birdle a card that is opened over it,
  whose number would say a bird of the game.
  **Where a visitor changes the language and then presses that button, the page load has told two languages, and the file is of the later one.**
  The button's name is sent once for a page load, so a second file, of another language, is not told.
- **A screen that is drawn is counted by a fixed name, without a press.**
  `VIEW_NAMES` in the service is the list,
  7 names of screens (the second table below):
  the list,
  the rules question page,
  the page of a card by the card's kind,
  and for a bird or a hummingbird whether its page ends with the part about the bird,
  which the list in the bundle says.
  Birdle has no name there: its own line, the path `/birdle`, is that count.
  `AppComponent` tells the service what the router is at (`drawn()`), when the page loads and at every arrival of the router, so a page that an address opened is counted as one that a press opened.
  Each name is sent once for a page load, the first time its screen is drawn after the page was seen.
  An address `/card/<id>` that names no card is the list, which is what the app shows there.
  **The two names of the rules question page are sent only while the site has that page** (`RULES_PAGE` in `src/app/store/rules-page.ts`; see "The rules question page"),
  and the default branch has had none since 11 Dec 2026.
  `rules-link` and `view-rulings` stay in the service's lists,
  in the tables below and in the tests' lists,
  and nothing sends them:
  the link is not drawn,
  and the page's old address,
  with a question or without,
  is the list's to `pageKind()` as it is to the router,
  so a visit that begins there says `view-list`.
  **So a zero beside either name says that the site has no such page, and not that nobody wanted one.**
  No line of the count's code asks the flag: the link's element and what the app takes for the page's address do.
  `src/app/rules-page.spec.ts` holds the shell and the service to it both ways,
  and `e2e/count-usage.spec.ts` holds the site as it ships:
  no press says `rules-link`,
  and a load of the old address says the list's name,
  no name with `rulings` in it and no word of a question.
  The list under a card that a visit started on is counted when the card is left for it.
  **A card's page is also counted by the card's number**, a family of each of the three kinds (`view-card-bird-182`), once for each card for a page load.
  **A card opened over Birdle sends none of it**: it is not opened by an address, the router does not move, and nothing of the card is told, whether it is a guess's bird or the day's.
  What is told is that a card was opened there, by one fixed name whichever card it is (`birdle-card`).
  **A press on the page of such a card says what it said before 11 Dec 2026, and nothing more of the card.**
  Since that day a press on a card's page can say more of the card than it did:
  which kind of source a link leads to,
  which site a bird is linked on,
  which of the two forms the page has,
  and,
  by "Plate credits" under a plate,
  that the page has a plate.
  Over Birdle each would say something of a guessed bird or of the day's.
  So where a card's own number is not sent (`namesCards()` in the service),
  a link says its fixed name and no second name after it (`CARDS_MEMBERS` in `count-families.ts`):
  `link-source` and `link-species`,
  as before,
  and `bird-page-form`,
  which a bird's page has with the part about the bird and without it.
  And five controls that only some cards' pages have say nothing there: `plate-credits`, `translation-note`, `translation-english`, `ruling-original` and `correction-link` (`SOME_CARDS_CONTROLS`).
  The service is told a name and not where its control stands, so the footer's "Plate credits" says nothing either while Birdle is on the screen.
  **What a press there said before that day is said as it was**,
  and some of it is something of the card:
  that its page has the part about the bird and which section of it was pressed (`bird-part-jump-range`),
  that it has a ruling (`ruling-note`) or related rulings (`related-rulings-fold`),
  that a source or a species link was pressed.
  No name that was sent before was changed for this, and whether those should say less over Birdle is for the site's owner to rule.
  **A card that is reached from Birdle is counted by its kind and never by its number.**
  A ruling's link in a card over Birdle leaves Birdle for a card's address, and on 169 of the 707 birds a ruling of the bird's page links to the bird itself.
  The number of the card such a link leads to would say which bird was guessed, or on the reveal's card which bird the day's is, and the number of another card would narrow it down.
  So from the router's arrival at Birdle on,
  the service sends no card's own name:
  not for the card the link leads to,
  not for a card that is gone on to from there,
  and not at Back and Forward between them,
  until the router is at the list or at the rules question page (`fromPuzzle` in the service).
  Such a page is counted by the link (`card-link`), by its kind (`view-card-bird`) and by whether it ends with the part about the bird.
  That a bird has that part is what a press on the part in a card over Birdle says already, by its control's name.
  **So is a card whose page was loaded from Birdle.**
  A card over Birdle also holds links to the card's own address, the names of the row of the part about the bird, for a reader who opens one in a tab of its own (see "The bird side of a bird's page").
  That tab is a page load of the guessed bird's own address, or of the day's bird's.
  The page it was loaded from is Birdle,
  which the service reads from the path of the referring page (`cameFromPuzzle`) and of which it keeps and sends nothing:
  the tab's card is counted by its kind,
  and is still when the tab is loaded again,
  because a browser keeps the referring page of a tab.
  **A page that the router came to from Birdle and that is then loaded again is counted by the card's number**,
  and so is a tab that is opened from such a page:
  each is a page load of a card's address like any other,
  and nothing is kept that could say where the card was reached from.
  **Nothing of this goes to the views address**, which gets what it got: one of four names for a page that is opened, where the address is set.
- **The language the site is shown in is counted by the site's code for it** (`language-shown-de`),
  a family without a fixed name:
  every page that is loaded shows one,
  so the family's total is the visit.
  `CountShown` ([src/app/count-shown.ts](src/app/count-shown.ts)),
  started with the app,
  tells the service the language whose words are on the page,
  as `<html lang>` says it:
  the one a visit starts in,
  and another once its file has arrived:
  one a visitor has chosen,
  or the browser's when the list is seen in a page view that held it back (below).
  The family's members are the codes of `i18n/languages.json`, which is the list the language picker shows.
  **A language that the visitor picks has a name of its own beside it** (`language-picked`, and after it `language-picked-<code>`):
  a row of the picker,
  or a button of a first visit's line about its language,
  which reaches the form by the same road.
  It says that a visitor picked that language, where `language-shown-<code>` says that a page was shown in it, whoever chose.
  A button of a first visit's line also says which button it was, by a fixed word (`first-visit-way-english`, `-kept`, `-taken`).
  That the picker was opened is `language-opened`, by its button.
  Where a visit starts in another language than English nothing is told until that language's file is there, so English is not counted for the moment before it.
  A language whose file cannot be fetched is not told, and neither is the English the page then stays in.
  **What the language of a first visit says of the visitor follows the list of languages.**
  Until a visitor has said which language they want,
  the site goes by what their browser asks for (see "A first visit's language, and what is kept of a choice"):
  a language that has shipped with an edition or a reader behind it is shown by itself to a visitor whose browser asks for it.
  Today English is the one language that has shipped, so a first visit starts in English whatever the browser asks for, and its language says nothing of the visitor.
  **On the day another language ships that way, `language-shown-<code>` of a first visit says that the visitor's browser asks for that language before any other the site has whole.**
  A browser says its languages by itself in every request (above), so the counter is handed nothing it was not handed before; what is new then is that a figure of the count says it.
  **A page view that opens off the list is then told two languages.**
  It holds the browser's language back and is English until the list is seen in it (see "A first visit's language, and what is kept of a choice").
  So such a page load is told `language-shown-en` at once, and `language-shown-<code>` after it, when the list is seen and the language's file has arrived, with no choice made.
  A visitor who opens a card's address and never sees the list is counted as English alone, whatever their browser asks for.
  On the site as it is no language is held back, and nothing of this is sent.
  Another language at the start is otherwise the visitor's own choice: of an earlier visit or of this one, kept in a cookie, or the `lang` of a link.
- **What a page meets without a press is counted by a fixed name, behind everything else.**
  `STATE_NAMES` in the service is the list, 8 names of what a page meets (the third table below).
  Three families stand beside it whose members are sent alone,
  with no fixed name before them (`MET` in `count-families.ts`):
  the kind of a first visit's line,
  the maps a bird's page has,
  and the kind of a file that did not arrive.
  Each name is sent once for a page load, to the visits address, as an event with nothing beside it, and waits behind everything else a page says (the last of the five lists, below).
  **A screen or a state is counted without a press only here and by a screen's name**: everything else needs the visitor's press.
  **Each is told by one call, or by the service itself.**
  `met()` is told an address the app has no page for (`AppComponent`, at a load and at every arrival of the router),
  an error and a file that did not arrive ([src/app/count-errors.ts](src/app/count-errors.ts), and the shell for Birdle's code),
  and a first visit's line (`FirstVisitComponent`, when it draws one).
  `holds()` is told what the page of a card holds, by the part that knows it: by the "Fan art" part that it has a picture, and by the page which maps it has.
  `listShows()` is told by the list's own watcher (`CountList`, [src/app/count-list.ts](src/app/count-list.ts)).
  And the service itself knows a card's plate from the pack's list in the bundle, hears the browser say that the site was installed, and asks whether the page is shown by the installed app.
  `met()` and `holds()` send nothing for a string that is no such name and for a member the family does not have.
  **The page of a bird or a hummingbird** says `view-plate` or `view-no-plate`,
  `view-fan-art` where its "Fan art" part holds a picture (Robbie's drawing or a player's),
  and which maps it has:
  `view-bird-maps-both`,
  `-range`,
  `-sightings` or `-none`.
  The range map is read from the part's own markup and the map of sightings from the answer the page waits for, so that name is sent once both are known (`mapsOf()` in `src/app/count-part.ts`).
  Most birds have a map of sightings,
  so pages of the site as it is send each of the four:
  `-both` and `-sightings` for a bird that has one,
  with the part's range map and without,
  and `-range` and `-none` for a bird that has none.
  So what the name says beyond `view-bird-part` and `view-no-bird-part` is, on nearly every bird, whether the bird has a map of sightings.
  **The name says which maps the page drew,
  not which the bird has**:
  where the file of a bird's part does not arrive,
  a bird that has the part says `view-bird-maps-sightings`,
  or `-none` where it has no map of sightings,
  beside `view-bird-part` and `error-file-bird-part`.
  **They are sent only where the card's own number is sent.**
  A card that is open over Birdle,
  a card that the router came to from Birdle and a card whose page was loaded from Birdle say none of them:
  whether a bird has a plate,
  a picture of fan art or a map is a thing of the bird,
  and would narrow down the bird of a guess or of the day.
  A bonus card's dialog says none.
  **`list-empty`** says that the list showed no card for a second (`LIST_RESTS` in `count-list.ts`),
  which is how long `search-typed-nothing` waits too:
  a word half typed finds nothing for a moment and is not counted.
  It is sent while the list is what the router is at: an empty list behind a card's page or under Birdle is counted when the list is seen.
  A search that an address or Back brings and that finds nothing says it too, where `search-typed-nothing` is said only of what was typed.
  **`address-unknown`** says that the page was opened at,
  or the router arrived at,
  an address the site has no page for:
  a path the app has no route for,
  or a card's address that names no card (`knownAddress()` in the service).
  The list's own address, `/index` and `/index.html`, Birdle's, the address the rules question page has or had, and the address of every card the data has are known.
  Nothing of the address is sent.
  **An error is counted by one name, `error-app`, once for a page load whatever the error.**
  Two things tell it.
  Angular's handler of errors (`CountedErrors` in `count-errors.ts`, provided in `app.module.ts`) is told every error that is thrown while Angular runs the app's code:
  in a handler of a press,
  in a drawing,
  in an effect of the store,
  and a promise of the app's that is refused with nobody waiting.
  It tells the count and hands the error on to the console, as before.
  And the service hears the window's `error` and `unhandledrejection`, which is where an error ends that is thrown outside Angular's zone.
  Neither reads anything of the error:
  the handler looks only at whether the error is a request that failed or the router's error for an address without a route (by its number, 4002),
  which are counted as a file and as an address,
  and the service's two listeners take no argument.
  **The window's two events are not the app's alone.**
  A browser sends them for every script that runs in the page: a script of a browser's extension, and a notice of the browser's own that it sends as an error.
  The service does not look at where an error is from, because that would be reading the error.
  So the number beside `error-app` is of visitors who had a page on which the window or Angular reported an error, and not of faults of the app's own code.
  None was sent unasked on the pages the browser tests walk, in headless Chromium; no other browser and no extension was tried.
  **Not counted as an error of the app**:
  a request that failed and an address without a route,
  which have names of their own;
  an error the app catches itself (the puzzle's code that did not arrive, a share that failed);
  a picture or a font that does not arrive,
  of which no handler is told;
  an error before the app has started,
  when nothing listens yet;
  and a promise of zone.js's own that is refused outside Angular's zone with nobody waiting.
  `Promise` is zone.js's on this site.
  Inside Angular's zone such a refusal reaches Angular's handler of errors and is counted.
  Outside it zone.js writes the refusal to the console and then fails to tell the window's listeners:
  it makes the event without its promise,
  which the browser refuses (read in zone.js 0.15 and measured on the built site, 11 Dec 2026).
  A promise of the browser's own that is refused with nobody waiting is the window's `unhandledrejection`, and is counted.
  **A file of the site's data that does not arrive is counted by its kind, `error-file-<kind>`, once for a kind and a page load.**
  A hearer of the app's own requests (`countMissingFiles` in `count-errors.ts`, an interceptor of `HttpClient`) is told every request that ends in an error:
  no connection,
  a status that is no success,
  or an answer that is no file of that kind,
  as a page is where a JSON file was asked for.
  It reads the address that was asked for to tell which kind of file it is (`fileKind()` and its table `FILES` in `count-families.ts`):
  a language file,
  a file of the part about the bird,
  of the maps of sightings,
  of the plates,
  the players' pictures,
  the species links,
  or a language's rulings.
  It tells the count the kind and hands the error on unchanged.
  The eighth kind, `birdle`, is the puzzle's code, which the shell tells where its import fails.
  A request for anything else (a language's workbook, the card data, a picture) is no kind and tells nothing.
  **A file that a card's page asks for is told only where the card's own number is sent.**
  The plates' two files are asked for by the page of a bird that has a plate,
  and a bird's file of the part by the page of a bird that has the part,
  so that such a file did not arrive says that the card has the thing.
  Of a card that is open over Birdle that is something of a guessed bird or of the day's.
  So six of the eight kinds,
  every kind but a language's file and Birdle's code (`CARD_FILES` in `count-families.ts`),
  are told nothing of for a card that is open over Birdle,
  for a card the router came to from Birdle and for a card whose page was loaded from Birdle.
  The hearer reads where the router is when the file is asked for, and the service again when the file fails (`met()`), because a request can end when the router has gone on.
  A file that was asked for over Birdle and fails once the list is on the screen is not told, and neither is one that was asked for on the list and fails with Birdle on the screen.
  Nothing is kept of such a file: the next page that asks for it where a card's number is sent, and does not get it, is counted.
  What it costs: the plates' credits that the footer's button asks for while Birdle is on the screen are not counted when they do not arrive.
  **Nothing is asked for again for the count, and nothing is kept to be sent later.**
  **A visitor without a connection sends nothing**:
  the request for the file fails and so does the request to the counter,
  which is a line of the browser's console for each,
  as before,
  and nothing waits for the connection to come back.
  The service does not ask the browser whether it is offline.
  **A first visit's line about its language is counted by which of its two kinds it is**, `first-visit-line-shown` or `first-visit-line-offered`, when it is drawn, and never by the language.
  `-shown` says that a page was shown in a language the site picked by itself:
  the visitor's browser asks for a language of the site that has shipped with an edition or a reader behind it,
  before any other the site has whole,
  and the visitor had said nothing yet.
  `-offered` says that the page stayed English and offered a language that has shipped without either.
  So the two counts together say how many visitors came with a browser that asks first for a shipped language of the site other than English and had made no choice,
  and each says how far that language is.
  They do not say which language.
  A page that is `-shown` also says `language-shown-<code>`,
  as every page load does,
  and nothing says the language that was offered until its button is pressed,
  which is a pick like any other (`language-picked-<code>`).
  They say nothing of a browser whose language the site only lists or does not have: such a visit draws no line.
  **No language has shipped but English today, so no page draws a line and neither name is sent.**
  **`visit-installed`** is sent with the visit where the page is shown by the installed app:
  in a window of its own (the media query `(display-mode: standalone)`, which the site's manifest asks for) or where iOS says so (`navigator.standalone`).
  The service asks once, when the page is first seen.
  **`app-installed`** is sent when the browser tells the page that the site was installed (`appinstalled`), which a browser that offers the install does and Safari does not.
  It stands among what a page meets because no control of the site's is pressed for it: what stands behind it is the visitor's own act, in the browser's own prompt or menu.
  **A page load says at most four of these names before a control was used on it** (`MOST_UNPRESSED` in the service).
  The page of a bird in the installed app has four (a plate or none, a picture of fan art, its maps, the installed app),
  and so has an address the site has no page for that is opened in the installed app on a first visit whose list is empty.
  A page on which nothing fails has no more.
  So the limit holds back only a fifth name of a page where files fail one after the other,
  which is neither sent nor kept:
  **a page that is loaded sends at most four requests more than it sent before a page said what it met**,
  whatever fails on it.
  Once a control was used, the page says what it meets as it meets it.
  An error or a file that the limit held back is then told only if it happens again.
  What a card's page holds is said again by its parts whenever they are drawn, so a name of the card's page that the limit held back is told once a control was used on that page.
  `src/app/count-told.spec.ts` holds the handler of errors,
  the hearer of requests,
  the list's watcher,
  the first visit's line and its buttons,
  the picker's field,
  the rules question page's field,
  the "Fan art" part and the mark of a part about the bird that shows a machine's texts to what each tells the count,
  on a stand-in of each.
  `src/app/count.service.spec.ts` holds what the service sends for each and when,
  with the limit of four,
  and what it leaves unsaid where a card's own number is not sent:
  each kind of file that a card's page asks for,
  when it was asked for there and when it fails there,
  the second name of a link of a card's page and the five controls that only some cards' pages have,
  and `src/app/count-part.spec.ts` which site a link of the part leads to and which maps a page has.
  `src/app/daily/daily-page.component.spec.ts` holds the puzzle's page to handing the count one name for a card that is opened over it,
  whichever card and from wherever,
  and after a share the way the result went out.
  `e2e/count-met.spec.ts` holds all of it under the published name with the count's stand-in,
  on both screens,
  without a views address and with one:
  every control that is counted since 11 Dec 2026 by its own press,
  each member by its own thing,
  each of these names by a page that meets it,
  a file of each kind that does not arrive,
  an error thrown in the page,
  an address the site has no page for,
  the installed app,
  the limit of four on a page where five files fail,
  a guessed bird's card and the day's bird's card over Birdle with every file of a card's page refused,
  one of them only once the list is on the screen,
  and with the links under the plate and "Plate credits" pressed,
  which say nothing of the card that a press did not say before,
  the mark of a part about the bird that shows a machine's texts and the two buttons of its box,
  each by its own press,
  which say nothing in a guessed bird's card over Birdle,
  and Birdle played to its end with both cards opened and the result shared in each way,
  where no card,
  no bird and no word of the result is in any request.
  It brings a list of languages of its own for the first visit's line,
  a German of its own for the texts that are not printed and a made-up language's texts of the part about the bird,
  because the site as it is shows none of the three,
  and made-up maps of sightings,
  so that a page of each of the four kinds of maps is there whatever the data holds.
  **A test of that file takes a bird by what the repository's data says of it, and none by its name.**
  `e2e/count-names.ts` reads the files the app reads (the cards, the list of the parts and each part's markup, the packs' index, the plates' credits, the list of the sightings and the species links),
  and what a page is expected to say is asked of the same data.
  So the next bird that gets a map, a plate or the part changes which bird a test takes, and no test.
  One test opens a bird of each kind of maps that the data has, on the build as it is.
  Another makes all four kinds up:
  the sightings' files are answered with the made-up maps,
  and a bird that is to have no part is shown as a card without the part is shown:
  the site's script is answered without that card's entry of the list of the cards that have the part,
  and is asked of the tests' own server by its local address,
  because the page is shown under the published name.
  The bird whose page meets the least, one without a plate, a picture of fan art and the part, is made up in that way too where the data has no such bird.
  `e2e/count-more.ts` lists the names that file sends, for the two tests that hold every name of the service's lists to being sent by some test.
  `e2e/count-usage.spec.ts` follows a ruling's link in a card over Birdle with Back and Forward,
  and waits at each step for the card that the step ends at,
  the puzzle's own or the list's:
  the card a step leaves stands in the page a moment longer,
  and where the link led to the guessed bird itself it has the same name.
  `e2e/count-controls.spec.ts` presses a ruling's source in its test of what is never in a name,
  and waits until the counter has been told which kind of source it was before it leaves the page:
  that name waits behind the cards' own names,
  and a name that still waits when its page is left is lost.
- **What a number of the counter is.**
  The counter counts a name once for one browser name behind one internet address in eight hours ("Sessions").
  So the number beside a name is how many such visitors sent it in a day, and never how often a thing was used.
  `filter-food` is how many used the row of foods and `filter-food-fish` how many pressed fish,
  and a visitor who pressed two foods is in both members and once in the total:
  the members of a family add up to its total or to more.
  **Three families can add up to less than their total**:
  `link-source`,
  `link-species` and `bird-page-form`,
  because a press on a card over Birdle says the fixed name alone (above),
  as can any family for a visitor in a hurry (below).
  `view-card-bird-182` is how many had that card's page drawn, not how often it was opened.
  A name is sent once for a page load, so a visitor's second page load in those eight hours sends it again and the counter counts it no second time.
  That is how the counter is described; nothing in the repository has tried it against a counter.
- **Never more than the limit, and a name that says which one is what gives way.**
  A page that is loaded sends the visit, the view of its page, the name of its screen and the language: four requests where it sent two, and six on a bird's own address.
  Without a views address it is one fewer of each.
  The limit of four a second holds for all of it (below).
  **What waits for its turn waits in one of five lists, and a list is sent from only when the lists before it are empty** (`Turn` in the service).
  The first is what was counted before a name said which screen or which one: the visit, Birdle's line, a game's names, a control's name, a view by kind.
  The second is a screen's fixed name.
  The third is the names that say which one it was: a card's own name, the food of the row of foods.
  The fourth is the language.
  The fifth is what a page met without a press.
  **Only the first list leaves in the task that brought the name**, and the others in the task after it.
  What waits on a promise runs as soon as a listener has returned,
  so the router can arrive at a card between two presses that a script makes in one moment,
  and a screen's name that left at once took the place of the second press's name (the browser test of twenty controls lost two of them that way).
  So a visit, a guess and a control are sent as they were before a screen had a name: twenty controls pressed in one moment are twenty names, the last 4.4 seconds after the first.
  Sixteen wait in a list at the most, and a name that finds no room in its list is dropped.
  The screens' fixed names are seven and the languages twelve, so neither of their lists is ever full.
  What a page can meet is 22 names, of which a page load says four at the most before a control is used on it, so that list is full only where sixteen of them come in one moment after a press.
  **What is dropped is a name that says which one.**
  What a page met takes no turn from any of the rest:
  it leaves when the four lists before it are empty,
  so where names wait in every list,
  the visit,
  a control,
  a screen,
  a card's own name and the language leave when they left before a page said what it met,
  and what the page met leaves last.
  Where sixteen of one list wait, the newest name of that list is what is dropped, as before.
  Of fifty cards opened in a hurry, every control and every kind of page is counted, and of the cards those the limit let through: the ones that left meanwhile and the sixteen that waited.
  **With a views address the view of every card that is opened is a request of the first list**, as it was before a screen had a name.
  In such a hurry the views take the turns:
  sixteen of them wait and the rest is dropped,
  nothing that says which screen or which card leaves before the last of them,
  and a control that is pressed while sixteen views wait finds no room,
  as it found none before,
  and is counted at its next press.
  Fifty cards at ten a second are 33 views, and after them the sixteen cards that waited (`count.service.spec.ts`, by the spec's clock).
  A name that was dropped is not held to be sent: its card is counted the next time its page is drawn, and its button the next time it is pressed.
  **A member never leaves without its control's name**: a control whose own name finds no room in the first list is dropped whole, with which one it was (`used()`).
  **A name that still waits when its page is left is lost**: at a reload, a closed tab, or a link that leaves the site in the same tab.
  A control's name waits a second and a tenth where four requests have just left,
  and longer only behind what is before it in its own list:
  controls that were pressed before it,
  and with a views address the views of cards that were opened in a hurry.
  On a bird's own address the visit, the view of the page and the two fixed names of its screen leave at once, and the card's own name and the language a second and a tenth after them.
  Without a views address the card's own name is the fourth request and the language alone waits.
  On a bonus card's address the language is the fifth request, and waits.
  So for a visitor in a hurry the members of a family can add up to less than its total,
  and a visit that ends within a second of a card's address is counted without its language,
  and on a bird's address without the card's number.
  There is no most for a page load beyond that: a visitor who reads through a hundred cards slowly sends a hundred names.
  **What it costs** was measured on 10 Dec 2026 in the test browser, with the counter answered on the machine, while the site had the rules question page.
  A request is its address and seven headers of the browser's, 363 to 393 bytes as HTTP/1.1 writes them, and has no body.
  With the views address the site has,
  a page that is loaded sends four of them on the list,
  on the rules question page and on Birdle,
  five on a bonus card's address and six on a bird's,
  where each sent two and Birdle three.
  One walk through every screen, seven page loads with the controls of each pressed, sent 110 requests, 42.0 kB, where it sent 64, 24.4 kB.
  Fifty cards opened in about six seconds sent 57 where they sent 38:
  37 views of a card,
  as before,
  three names of screens and 17 of the cards' own names,
  and not the name of a control that was pressed at the end,
  which found the sixteen places taken;
  on the phone's screen it found one and was sent.
  Without a views address a page that is loaded sends one fewer,
  the walk sent 93 requests,
  35.4 kB,
  where it sent 49,
  18.5 kB,
  and the fifty cards 39:
  three names of screens,
  35 of the cards' own names and the control's.
  The scripts of the first load are 5.1 kB larger, 1.4 kB gzipped.
  **What the names since 11 Dec 2026 cost** was measured on that day in the same way,
  on the site without the rules question page,
  on a build of the commit before them and on one with them,
  on both screens.
  With the views address the site has,
  a page that is loaded sends what it sent on the list,
  on a bonus card's address and on Birdle (four, five and four requests),
  eight on a bird's address where it sent six (a plate or none, and its maps),
  and five where it sent four on a list that shows no card and at an address the site has no page for.
  A bird whose "Fan art" part draws a picture says one name more, and a page in the installed app one more: neither was among the pages of the measure.
  One walk through every screen with the controls of each pressed sent 108 requests,
  41.2 kB,
  where it sent 95,
  36.2 kB (on the phone's screen 106, 40.5 kB, where it sent 98, 37.4 kB):
  the second names of the links and of Birdle's sheets,
  and of what the walk's seven pages met one name.
  What a page met leaves last, and the walk goes on to its next page within seconds, so most of it was still waiting when its page was left.
  Fifty cards opened in about six seconds sent 61 where they sent 55 (on the phone 60 where they sent 57).
  Without a views address a page that is loaded sends one fewer,
  the walk sent 103 requests,
  39.3 kB,
  where it sent 84,
  31.9 kB (on the phone 101, 38.5 kB, where it sent 85, 32.3 kB),
  with four names of what its pages met (three on the phone),
  and the fifty cards 43 where they sent 40 (on the phone 41 where they sent 40).
  Across two page loads more than four requests can leave in a second,
  because the limit is one page's (below):
  in the walk the most in any one second was six before,
  and seven or eight now,
  where a page that still had names waiting was left for the next.
  The scripts of the first load are 7.6 kB larger, 2.4 kB gzipped.
- **A click is heard before anything else on the control hears it.**
  `CountDirective` listens for a click and for a typed letter from the moment it is made, which is before Angular adds the element's other listeners.
  A link to a card on the rules question page closes the page it stands on at the click, and a listener of an element that is gone is not called.
  And a tile's own listener starts the router: heard after it, the tile's name left behind the names of the page it opened.

| Name | What sends it | Where | Handed over in |
| --- | --- | --- | --- |
| `search-typed` | Something typed into the search field | The search panel | `src/app/count-search.ts`, `src/app/search/search.component.html` |
| `filters-opened` | The filter panel opened, by a press on its header or by Enter or Space there | The search panel | `src/app/search/search.component.html` |
| `bonus-filter` | A bonus card picked from the list of the field "Search birds by applicable bonus cards" | The filter panel | `src/app/search/search.component.html` |
| `filter-power` | A button of the row of power colours | The filter panel | `src/app/search/search.component.html` |
| `filter-food` | A button of the row of foods | The filter panel | `src/app/search/search.component.html` |
| `filter-nest` | A button of the row of nest types | The filter panel | `src/app/search/search.component.html` |
| `filter-beak` | One of the two beak buttons | The filter panel | `src/app/search/search.component.html` |
| `filter-eggs` | A handle of the eggs slider moved to another value | The filter panel | `src/app/search/search.component.html` |
| `filter-points` | A handle of the points slider moved to another value | The filter panel | `src/app/search/search.component.html` |
| `filter-wingspan` | A handle of the wingspan slider moved to another value | The filter panel | `src/app/search/search.component.html` |
| `filter-food-cost` | A handle of the food cost slider moved to another value | The filter panel | `src/app/search/search.component.html` |
| `filter-rulings` | The switch that shows the rulings among the cards | The filter panel | `src/app/search/search.component.html` |
| `filter-expansions` | A set switched on or off in the Expansions list | The filter panel | `src/app/search/search.component.html` |
| `filter-packs` | A button of the row of promo packs | The filter panel | `src/app/search/search.component.html` |
| `filter-card-kinds` | A count chip of a kind of card: birds, hummingbirds or bonus cards | The search panel's header, and the filter panel in a window too narrow for them there | `src/app/stats/stats.component.html` |
| `filter-habitats` | A count chip of a habitat: forest, grassland or wetland | The search panel's header, and the filter panel in a window too narrow for them there | `src/app/stats/stats.component.html` |
| `filter-reset` | The Reset button | The filter panel | `src/app/search/search.component.html` |
| `language-opened` | The button of the language picker, which opens the picker | The filter panel | `src/app/language-picker/language-picker.component.html` |
| `language-spreadsheet` | The button "All texts in this language as a spreadsheet", which fetches the texts of the language the site is shown in as a file | The foot of the language picker on a page that is not English; and the note on a card's texts that are not printed and the line under the footer's sentence about them, which no language of the site has today | `src/app/language-sheet/language-sheet.component.html` |
| `card-opened-bird` | The tile of a bird pressed | The list | `src/app/display/display.component.html` |
| `card-opened-hummingbird` | The tile of a hummingbird card pressed | The list | `src/app/display/display.component.html` |
| `card-opened-bonus` | The tile of a bonus card pressed | The list | `src/app/display/display.component.html` |
| `card-link` | A link to a card pressed: in a ruling's text, or under a ruling in the list of the cards it applies to | Wherever a ruling is shown | `src/app/applink.directive.ts`, `src/app/ruling-card/ruling-card.component.html`, `src/app/ruling-finder/ruling-finder.component.html` |
| `card-words-fold` | The line "The card in words", opened or closed | A bird's page | `src/app/bird-card/bird-card-detail/bird-card-detail.component.html` |
| `related-rulings-fold` | The line of the related rulings, opened or closed | A bird's or a hummingbird's page on a phone | `src/app/bird-card/bird-card-detail/bird-card-detail.component.html` |
| `ruling-note` | The mark "About this text" beside a ruling pressed | Wherever a ruling is shown | `src/app/ruling-note/ruling-note.component.html` |
| `bird-part-jump` | A link to another place of the part about the bird: a name of its row, or a reference in it | A bird's page that has the part | `src/app/bird-side/bird-side.component.ts` |
| `bird-part-box` | A small "i" of the part about the bird, or its "About this map" | A bird's page that has the part | `src/app/bird-side/bird-side.component.ts` |
| `bird-map-switched` | The frame of a bird's two maps turned, by a chip, an arrow or a finger | A bird's page that has a map of sightings | `src/app/bird-side/bird-side.component.ts` |
| `link-species` | A link to the bird on another site: eBird, All About Birds or Wikipedia | Under the card of a bird's page, and at the end of the part about the bird | `src/app/bird-side/bird-side.component.ts`, `src/app/species-links/species-links.component.html` |
| `link-source` | A link to where something comes from: a ruling's source, a plate's scan or its licence, the credit of a picture of "Fan art", a source of the part about the bird, the one who drew Robbie's birds | A card's page, a bonus card's dialog, a ruling among the cards, the rules question page, the list of plate credits, the note of Robbie's birds | `src/app/bird-card/bird-card-detail/bird-card-detail.component.html`, `src/app/bird-side/bird-side.component.ts`, `src/app/bonus-card/bonus-card-detail/bonus-card-detail.component.html`, `src/app/fan-art/fan-art.component.html`, `src/app/page-plate/page-plate.component.html`, `src/app/plates/plate-credits-dialog.component.html`, `src/app/ruling-card/ruling-card.component.html`, `src/app/ruling-finder/ruling-finder.component.html`, `src/app/ruling-note/ruling-note.component.html`, `src/app/search/asset-pack-dialog/asset-pack-dialog.component.html` |
| `fan-art-submit` | The link "Submit your art" | The "Fan art" part of a bird's page | `src/app/fan-art/fan-art.component.html` |
| `rules-link` | The link to the rules question page (only while the site has the rules question page; off on the default branch since 11 Dec 2026) | Under the search panel | `src/app/ruling-finder/ruling-finder-link.component.html` |
| `birdle-link` | The link to Birdle | Under the search panel | `src/app/daily/daily-link.component.html` |
| `birdle-sheet` | "How to play" or "Results", and "Your results" of a game that is over | Birdle | `src/app/daily/daily-page.component.html`, `src/app/daily/daily-reveal.component.html` |
| `birdle-hint` | The button that shows a hint | Birdle | `src/app/daily/daily-page.component.html` |
| `birdle-share` | The button "Share" of a game that is over | Birdle | `src/app/daily/daily-page.component.ts`, `src/app/daily/daily-reveal.component.html` |
| `birdle-card` | A card opened over Birdle: the button of a guessed bird's row, or the card the reveal draws | Birdle | `src/app/daily/daily-page.component.ts` |
| `birdle-results-cleared` | "Yes, clear", which clears the results | The results sheet of Birdle | `src/app/daily/daily-stats.component.html` |
| `birdle-to-list` | The link back to the list | Birdle | `src/app/daily/daily-page.component.html` |
| `bird-display` | A display picked in the "Bird display" list | The filter panel | `src/app/search/search.component.html` |
| `language-picked` | A language picked by the visitor: a row of the language picker, or a button of a first visit's line | The language picker, and under the search panel | `src/app/search/search.component.ts` |
| `language-searched` | Something typed into the picker's field that finds a language | The language picker | `src/app/language-picker/language-picker.component.ts` |
| `language-help` | The way to the dialog about helping with a language | The foot of the language picker | `src/app/language-picker/language-picker.component.html` |
| `first-visit-way` | A button of a first visit's line about its language, which no page of the site as it is draws | Under the search panel | `src/app/first-visit/first-visit.component.html` |
| `rulings-asked` | A question typed into the rules question page's field, once the typing has rested (only while the site has the rules question page; off on the default branch since 11 Dec 2026) | The rules question page | `src/app/ruling-finder/ruling-finder.component.ts` |
| `rulings-example` | One of the example questions pressed (only while the site has the rules question page; off on the default branch since 11 Dec 2026) | The rules question page | `src/app/ruling-finder/ruling-finder.component.html` |
| `translation-note` | The mark "About this translation": on a card's texts that are not printed, and at the head of a part about the bird that shows a machine's texts, neither of which a language of the site has today | A card's page and a bonus card's dialog | `src/app/bird-side/bird-texts-note.component.html`, `src/app/translation-note/translation-note.component.html` |
| `translation-english` | "Show the English text" or "Hide the English text" in the box of either mark | A card's page and a bonus card's dialog | `src/app/bird-side/bird-texts-note.component.html`, `src/app/translation-note/translation-note.component.html` |
| `ruling-original` | "English original" under a ruling that is shown in translation, which no language of the site has today | Wherever a ruling is shown | `src/app/ruling-original/ruling-original.component.html` |
| `correction-link` | "Suggest a better translation", which opens the form | The note on a card's texts, the box of the mark of a part about the bird that shows a machine's texts, the note beside a translated ruling and the footer's sentence about such texts, none of which the site as it is shows | `src/app/correction/correction.component.html` |
| `plate-credits` | The button "Plate credits", which opens the list of every plate's credit | Under the plate of a bird's page, in the footer, and in the note of the plates, which nothing shows today | `src/app/app.component.html`, `src/app/page-plate/page-plate.component.html`, `src/app/search/asset-pack-dialog/asset-pack-dialog.component.html` |
| `bird-page-form` | The link to the form that proposes the part about the bird, or a link to the form that corrects it: the line after the part, and the link under the line of a part that is not written | A bird's page | `src/app/bird-page-forms/correct-page.component.html`, `src/app/bird-page-forms/propose-page.component.html`, `src/app/bird-side/bird-side.component.ts` |
| `link-footer` | A link of the footer: the author, the card data, a font, or "What is counted" | The footer | `src/app/app.component.html` |
| `link-translations` | The link to the translators' folder of the repository | The dialog about helping with a language | `src/app/search/language-dialog/language-dialog.component.html` |
| `link-mail` | The address that writes a letter to the site's owner | The dialog about helping with a language | `src/app/search/language-dialog/language-dialog.component.html` |

| Screen | What is drawn | Reached by |
| --- | --- | --- |
| `view-list` | The list of cards, with the search panel | The site's own address or any address the app has no page for, a card that is left for the list, the way back from the rules question page or from Birdle, and the address the rules question page had while the site has no such page |
| `view-rulings` | The rules question page (only while the site has the rules question page; off on the default branch since 11 Dec 2026: its address is then counted as `view-list`) | Its link under the search panel, its address, Back and Forward |
| `view-card-bird` | The page of a bird's card | A tile of the list, a link to the card, the card's address, Back and Forward |
| `view-card-hummingbird` | The page of a hummingbird's card | A tile of the list, a link to the card, the card's address, Back and Forward |
| `view-card-bonus` | The dialog of a bonus card | A tile of the list, a link to the card, the card's address, Back and Forward |
| `view-bird-part` | The page of a bird or a hummingbird that has the part about the bird, by the list in the bundle | With the page of such a card, however it is reached |
| `view-no-bird-part` | The page of a bird or a hummingbird that has no such part | With the page of such a card, however it is reached |

| State | What the page met | When it is told |
| --- | --- | --- |
| `list-empty` | The list shows no card | Once the list has shown none for a second, while the list is what the router is at |
| `address-unknown` | An address the site has no page for: a path the app has no route for, or a card's address that names no card | When the page is opened at it, or the router arrives at it |
| `error-app` | An error that nothing caught | When Angular's handler of errors is told one, or the window says one |
| `app-installed` | The site was installed as an app | When the browser says so to the page |
| `visit-installed` | The page is shown by the installed app | With the visit, when the page is first seen |
| `view-plate` | The page of a bird or a hummingbird that has a historical plate | With the page of such a card, where the card's own number is sent |
| `view-no-plate` | The page of a bird or a hummingbird that has no historical plate | With the page of such a card, where the card's own number is sent |
| `view-fan-art` | The "Fan art" part of such a page holds a picture | When the part draws a picture, where the card's own number is sent |

| Names | Members | Where the members come from | Total |
| --- | --- | --- | --- |
| `filter-power-<colour>` | 5: `brown`, `pink`, `white`, `teal`, `yellow` | The keys of `colors` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-power` |
| `filter-food-<food>` | 8: `invertebrate`, `seed`, `fruit`, `fish`, `rodent`, `nectar`, `no-food`, `wild-food` | The keys of `food` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-food` |
| `filter-nest-<nest>` | 6: `bowl`, `cavity`, `ground`, `none`, `platform`, `wild` | The keys of `nest` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-nest` |
| `filter-beak-<side>` | 2: `left`, `right` | The keys of `beak` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-beak` |
| `filter-expansions-<set>` | 5: `core`, `european`, `oceania`, `asia`, `americas` | The keys of `expansion` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-expansions` |
| `filter-packs-<pack>` | 6: `promo-asia`, `promo-ca`, `promo-europe`, `promo-nz`, `promo-uk`, `promo-us` | The keys of `promoPack` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-packs` |
| `filter-card-kinds-<kind>` | 3: `birds`, `hummingbirds`, `bonuses` | The switches of `stats` in `defaultQuery()` of `src/app/store/view-address.ts` that a count chip has | `filter-card-kinds` |
| `filter-habitats-<habitat>` | 3: `forest`, `grassland`, `wetland` | The keys of `stats.habitat` in `defaultQuery()` of `src/app/store/view-address.ts` | `filter-habitats` |
| `bonus-filter-<a bonus card's number>` | 61, each a bonus card's number | `id` in `src/assets/data/bonus.json` | `bonus-filter` |
| `bird-part-jump-<section>` | 10: `lead`, `size`, `habitat`, `food`, `nesting`, `behaviour`, `range`, `conservation`, `fun`, `names` | The sections the row of names leads to in the files of `src/assets/data/bird-side/` | `bird-part-jump` |
| `bird-part-box-<section>` | 11: `lead`, `size`, `habitat`, `food`, `nesting`, `behaviour`, `range`, `conservation`, `fun`, `names`, `sources` | The ids of the sections in the files of `src/assets/data/bird-side/` | `bird-part-box` |
| `bird-map-switched-<view>` | 2: `seen`, `range` | The type `View` of `src/app/bird-sightings/map-frame.ts` | `bird-map-switched` |
| `search-typed-<kind>` | 4: `text`, `names`, `sentence`, `nothing` | `SEARCH_KINDS` in `src/app/count-families.ts` | `search-typed` |
| `bird-display-<display>` | 3: `silhouette`, `robbie`, `plates` | `SILHOUETTES`, `ROBBIE` and `PLATES` in `src/app/store/asset-packs.ts`, the displays every build's list has | `bird-display` |
| `language-picked-<code>` | 12: `de`, `da`, `en`, `es`, `fr`, `ja`, `lt`, `nl`, `pl`, `pt`, `tr`, `uk` | `code` in `i18n/languages.json` | `language-picked` |
| `first-visit-way-<button>` | 3: `english`, `kept`, `taken` | `FIRST_VISIT_WAYS` in `src/app/count-families.ts`, a word for each button of the line | `first-visit-way` |
| `rulings-asked-<outcome>` | 2: `found`, `nothing` | `QUESTION_OUTCOMES` in `src/app/count-families.ts` | `rulings-asked` |
| `bird-page-form-<form>` | 2: `propose`, `correct` | `PAGE_FORMS` in `src/app/count-families.ts`, a word for each of the two forms | `bird-page-form` |
| `link-footer-<link>` | 9: `author`, `data`, `cardenio-modern`, `jost`, `open-sans`, `pangolin`, `amatic-sc`, `yellowtail`, `what-is-counted` | `FOOTER_LINKS` in `src/app/count-families.ts`, a word for each link of the footer in `src/app/app.component.html`, in the footer's order | `link-footer` |
| `link-species-<site>` | 3: `ebird`, `all-about-birds`, `wikipedia` | `SPECIES_SITES` in `src/app/count-families.ts`, a word for each site that `src/app/species-links/species-links.service.ts` links a bird on | `link-species` |
| `link-source-<kind>` | 5: `ruling`, `scan`, `licence`, `fan-art`, `bird-part` | `SOURCE_KINDS` in `src/app/count-families.ts`, a word for each kind of link to a source | `link-source` |
| `birdle-share-<way>` | 3: `sheet`, `copied`, `failed` | `SHARE_WAYS` in `src/app/count-families.ts` | `birdle-share` |
| `birdle-sheet-<sheet>` | 3: `how-to-play`, `results`, `your-results` | `BIRDLE_SHEETS` in `src/app/count-families.ts`, a word for each button that opens a sheet | `birdle-sheet` |
| `view-card-bird-<a bird card's number>` | 707, each a bird card's number | `id` in `src/assets/data/master.json` | `view-card-bird` |
| `view-card-hummingbird-<a hummingbird card's number>` | 40, each a hummingbird card's number | `id` in `src/assets/data/hummingbirds.json` | `view-card-hummingbird` |
| `view-card-bonus-<a bonus card's number>` | 61, each a bonus card's number | `id` in `src/assets/data/bonus.json` | `view-card-bonus` |
| `language-shown-<code>` | 12: `de`, `da`, `en`, `es`, `fr`, `ja`, `lt`, `nl`, `pl`, `pt`, `tr`, `uk` | `code` in `i18n/languages.json` | `/`, the visit: every page that is loaded shows the site in one language |
| `first-visit-line-<kind>` | 2: `shown`, `offered` | The two kinds of `FirstVisit` in `src/app/store/language-choice.ts` | none (its members are sent alone: no page load sends both) |
| `view-bird-maps-<maps>` | 4: `both`, `range`, `sightings`, `none` | `PAGE_MAPS` in `src/app/count-families.ts` | none (its members are sent alone: `view-card-bird` and `view-card-hummingbird` are the pages that say one) |
| `error-file-<kind>` | 8: `language`, `bird-part`, `sightings`, `plates`, `fan-art`, `species`, `rulings`, `birdle` | `FILE_KINDS` in `src/app/count-families.ts` | none (its members are sent alone) |

- **A visit is counted when the page is first seen**, once for each page that is loaded: a tab opened in the background is no visit until it is looked at (`visibilityState`).
- **Birdle's own line is the path `/birdle`,
  once for a page load**,
  when Birdle is first in sight:
  with the visit where the page was loaded on Birdle,
  and otherwise the first time the router arrives at Birdle.
  **The visit's `/` is sent for every page load, Birdle's too.**
  So `/` goes on meaning a visit to the site, as it did before Birdle had a line, and `/birdle` says how many of those visits opened Birdle.
  The line names the site the visitor came from, as `/` does, only where the page was loaded on Birdle: a visitor who went there from the list came to Birdle from this site.
  It is a path and no event, it does not wait for a views address, and Birdle opened a second time after the same load sends nothing.
- **A page view is a route, never a keystroke.**
  The page a load opens is a view, sent with the visit.
  After that a card that is opened is one, another card again, and the list, the rules question page and Birdle are one each time they take the screen from another of the three.
  While the site has no rules question page (see "The rules question page") its address is the list's to the count,
  as it is to the router:
  a visit that begins there is a visit and,
  with a views address,
  a view of the list,
  and no name with `rulings` in it is sent.
  A card that closes over the page it was opened from is none: that page never left.
  Nothing typed, no filter and no step through the history of one page is a view, because none of them moves the router to another kind of page.
  A card opened over Birdle is none either (it adds a history entry and no route), and an address `/card/<id>` that names no card is still counted as `card`.
- **Birdle keeps "once" itself, from the game's own record.**
  `DailyPageComponent` tells the service after each guess that the game took (`countGuess`) and when a game is given up (`countGivenUp`).
  The last wrong guess of a game that ran out of guesses is followed by the game's end, as a second request.
  The page draws "Give up" only once a guess was made, so no visitor's game ends before its first guess.
  What the game does not take (a bird that was guessed before, a guess after the end) is no guess and is told as none.
  A page loaded again draws the game from its record and tells nothing of it: the next guess is told by its number.
  **Nothing is stored for the count.**
  For as long as a page is open it remembers for each puzzle how many guesses were told and whether the game is over (`told`),
  and what it remembers of a puzzle begins at what the game's record holds the first time the page asks:
  at a guess,
  at a give-up,
  or when the results are cleared,
  before the record goes.
  So results cleared and the day's game played again on the same page tell no number of a guess a second time,
  and nothing once a game of that puzzle has ended there;
  a game whose results were cleared half-way tells the guesses beyond those that were told,
  and how it ends,
  but for one that is solved at a guess whose number was told,
  which tells nothing more (the guess that solved it has that number, and a solved game has no other end);
  a new day's puzzle on a page that was left open over midnight is told from its first guess,
  by the same names,
  with no second `/birdle`;
  and a game that another tab played on is told from where its record stands.
  A guess made while the page is out of sight is told like any other once the page has been seen; a page that was never in sight has no visit, and tells nothing of a game either.
  Results cleared and the page loaded again are a game told from its first guess,
  and so is a game in a browser that refuses storage once the page is loaded again:
  the record is what could say,
  and it is gone.
  So is a game on a page that had told nothing of the puzzle when another tab played it and cleared the results.
  **The counter counts visitors, not requests.**
  With "Sessions" on it counts a name once for one browser name behind one internet address in eight hours.
  So its figures say how many such visitors made a first guess, a fourth, or gave up, and not how many guesses were made: a name that such a visitor sends again in that time adds nothing.
  And what a page does not tell is in no figure: a game that is played again on the same page after the results were cleared can be solved without a `-successful`.
  That is how the counter is described; no test and nothing else in the repository has tried it against a counter.
  So **no sentence a page shows says more than that these things are counted**: none says "every guess" or "each guess", and `test/count.test.mjs` fails on one that does.
- **Never more than four requests in a second.**
  The counter takes four requests a second from one internet address and browser name and refuses the fifth, and a browser writes a refused request to the console.
  `inTurn` lets four leave in any second and a tenth and sends the rest when there is room; past sixteen that wait in one of its lists (above), the newest are dropped.
  The sixteen of the first list are of everything that was counted before a name said which screen or which one,
  so a guess of Birdle that is made while sixteen names of controls wait is dropped and is not told later.
  That takes twenty controls,
  each used for the first time since the page loaded,
  inside the second before the guess,
  or with a views address cards opened in such a hurry that sixteen of their views still wait.
  It keeps the times in memory and nothing else.
  Twenty controls pressed in one moment are therefore twenty requests, the last of them 4.4 seconds after the first (`e2e/count-controls.spec.ts` presses them).
  **The limit is one page's.**
  The times are in the page's memory, so a page that is loaded again begins anew, and so does a second tab.
  A page load sent one request before a screen had a name, or two with a views address, so two loads inside one second stayed under four between them.
  It sends four in its first moment now (three on the list without a views address), so a second load inside that second is over the limit.
  Without a views address a bird's address that was loaded again at once sent five in one second in one of four takes in the test browser and four in the other three, where it sent one.
  With one, three of the four takes that were made sent four in a second, where they sent two: the second load took longer than a second to come.
  The fourth sent six: the first load's card's number and language, which leave a second and a tenth after its first four, and the second load's first four.
  What the counter refuses then is lost, with the browser's one line in the console.
  Of a page that is loaded again that is a name the first load has sent,
  which the counter would count no second time;
  of two tabs that are looked at inside one second it can be a name of the second tab's own.
- **A counter that is down or blocked changes nothing for the visitor.**
  The request is not awaited, its failure is caught and nothing is sent again.
  The one trace is the browser's own:
  for a count that is refused or answered with an error the console holds exactly one "Failed to load resource" line,
  which no option of the request switches off,
  and none for a counter that never answers.
  `e2e/count.spec.ts` holds a refused counter, an error, a 429 and one that never answers to that, with no uncaught error and no rejection.
- **Through the service worker the count leaves unchanged.**
  The worker passes on every request that is not for one of its own files, a `POST` to another host among them.
  On a visit the worker controls,
  the count is therefore made by the worker,
  with the same method,
  address and headers (measured in `e2e/count.spec.ts`, where the first load's count comes from the page and the second's from the worker).
  Behind the worker a counter that cannot be reached is a 504 the worker answers the page with, which is again one console line.
- **The words follow the two lines, not the host.**
  The footer says that visits are counted, in one short line, "Visits are counted with GoatCounter, no cookies."
  (`COUNT_WORDS.footer`), and after it in the same line the link "What is counted" (`COUNT_WORDS.more`).
  The link leads to the part of that name in the README on GitHub,
  `https://github.com/navarog/wingsearch#what-is-counted`,
  and opens as the footer's other links to GitHub do:
  a tab of its own,
  with `rel="noopener noreferrer"`.
  Its address is written in the footer's template and nowhere else in the app.
  It has a dotted underline: the footer's other links are told by their place in a sentence, and this one stands after a sentence.
  The line is one row in a window from 1000px wide, and two rows at 720px and on a phone, where the rows are made alike in length (`text-wrap: balance`).
  **The README's part "What is counted" says what the footer's line does not** (the part came when that line was made short, asked on 10 Dec 2026):
  the three sentences about the count,
  word for word (`COUNT_WORDS.visits`, `.views` and `.puzzle`, the last with Birdle's name),
  that the site does not use Google Analytics,
  that a browser which still holds its cookies or an answer to the cookie question the site once asked has them removed at its next visit,
  and what the site keeps on a device,
  which is the one list the browser test of the walks is held to (`e2e/kept-on-device.json`).
  It says each sentence about the count once, and after them what exactly is sent.
  `test/count.test.mjs` holds the part to those sentences, and the link's address to the part's heading.
  **The part has a fourth sentence, about what is used, and that sentence is the README's alone**: "So are buttons, filters, pages, language and cards opened, never who you are or what you type."
  It goes on from the sentence about Birdle,
  whose "are counted too" it shares,
  and names what the names of use say:
  the controls,
  which choice of a filter it was,
  the screens that are drawn,
  the language the site is shown in,
  and the cards whose pages are drawn.
  It says nothing of how often, because a name is counted once for a page load, and `test/count.test.mjs` fails on a sentence that says "every button" or "each click".
  "Never who you are" rests on what is sent: no name is an identifier, no request carries a cookie, and nothing is kept in the browser.
  The internet address a browser connects from is the counter's to see, as it is any server's, and the sentence about visits says what the counter makes of it: the country.
  It is no text of `count.service.ts`, no row of the sheets and no page draws it: the footer's line is short, and what is counted of use is said where the footer's link leads.
  `test/count.test.mjs` holds the part's list to the four sentences in their order,
  and the fourth to standing in no file of the app,
  of the tests of the build or of the browser tests,
  in no language file and in no translation memory.
  Under the list the part has a paragraph about what is used and one about what is drawn, each with names the site can send.
  **The three sentences are still in `count.service.ts`, with `countLines()`, which puts them together by what a build counts, and no page draws them.**
  The change to that file was kept to the two new texts, and the README's part is held to the sentences as the file has them.
  Their rows stay in the translators' sheets, each with a note that no page shows it at present.
  Birdle's how-to-play and results sheets have a sentence of their own wherever visits are counted (`countedAll` in `daily-words.ts`):
  a guess's number and result,
  how a game ended,
  no bird and nothing typed.
  **The footer's sentence and its link are an element each**,
  written by `appWords`,
  so that each says for itself whether it is English:
  a language can have one and lack the other,
  and a mark on the whole line would speak for both.
  With no visits address the footer has no line about a count, and no page speaks of a count.
  **A visitor must never read that something is counted while it is not, nor the reverse.**
  So the footer's line is drawn only while `count-visits` holds an address, and it says only that visits are counted.
  The README's part is a document and cannot follow the two lines as a page does.
  It is written for the site with both lines set, names the two switches, and says that where a line is empty, what it switches is not counted, whatever its list says.
  So it is true of a build with a line emptied, nothing holds it to the state of the lines, and either line is still the whole change.
  A local build, which sends nothing, shows what the published site says, because it is the same build.
  No page links to the counter, and no sentence offers a look at the numbers: the counts are the owner's.
  The six texts are rows of the `Other` sheets, from `scripts/count/strings.json` by `scripts/count/add-strings.py`, which works as the plates' script does.
  **A sentence that is reworded gets a new key**,
  and its old key is listed under `retired` in `strings.json` with why:
  the script takes its row out of the template and of every language's workbook,
  with the translations in it.
  Two went that way when a game came to be counted by its guesses:
  the sentence about page views,
  which also spoke of games started and finished and which nine languages had translated,
  and Birdle's sentence about a game's start and end with the puzzle's number.
  A third went when the question became one line: the heading it had, "May Google Analytics count your visit too?", whose `too` spoke of the paragraph about the count that stood under it.
  Six more went when the cookie question left the site (asked on 12 Dec 2026): its two lines, its two choices, "Cookie settings" and the paragraph the question once had.
  Five of the six were rows the sheets had before the count, which this tool's file had not listed: it lists them as retired, and the tool took their rows out like any other.
  `i18n/README.md` tells translators about the rows:
  a note for each,
  where Birdle's sentence stands and the five things it says,
  that the rows say exactly what the site sends,
  that none says "every guess" or "each guess",
  and nothing of who can see the counts.
  The script does not write that file.
  **A merge that takes the workbooks and the language files from `master` takes those 23 files and not the folder**, or the notes go with it, as they did once; `test/count.test.mjs` fails then.
  The footer's line and the words of its link are translated in nine languages, by machine, read by no native speaker.
  Lithuanian and Turkish show both in English.
  The three sentences that no page draws keep the translations they had: nine languages have the sentence about visits, and none has the two others.
  Birdle's sentence in its sheets is English in every language, like every sentence of Birdle.
  It is two lines of the how-to-play sheet on a phone 390px wide, and with them the sheet still shows all it says on a screen 844px tall.
  A third line, which a longer sentence was, cut the sheet's last sentence off behind its button there; on a smaller phone the sheet scrolls with or without the sentence.
  The footer's line is written by `appWords` and not through `| translate`, because it is on screen before the language file arrives.
  The sentence about Birdle names it,
  and Birdle's name is no row of the sheets (see "The daily puzzle"):
  its row has the place `{name}`,
  `countLines()` puts the name in after the translation,
  and a translation that has lost the place is not used.
  `test/count.test.mjs` holds each translation to the names of its sentence (GoatCounter, the place of Birdle's name).

### Cards size their own typography with container queries

The three card components (`bird-card`, `hummingbird-card`, `bonus-card`) used to be handed a `cardHeight$` measured in JavaScript:
`DisplayComponent` read `offsetHeight` off a `#cardElement` in `ngAfterViewInit`,
each detail dialog computed one from `window.innerWidth`,
the template held the whole card behind `@if (cardHeight$ | async; as cardHeight)`,
and every font size was an inline `cardHeight * k`.
All of that is gone.
`.content-wrapper` is now a `container-type: size` container and each of those lengths is the same number in `cqh` — `cardHeight * 0.042` is `4.2cqh`,
because `cqh` is 1% of the container's height and that height is exactly what `cardHeight` measured.

Three things make it work, and each is load-bearing:

- **`size`, not `inline-size`.**
  `cqw` would need one aspect ratio, and there isn't one: the grid fixes cards at 28:43 (1.5357) while the detail dialogs use `35vw * 1.56`.
  Converting through `cqw` would shift one context by 1.5%.
  `cqh` needs no ratio at all.
- **`:host { display: block; height: 100% }`.**
  A component host is `display: inline` by default, so a child's `height: 100%` cannot resolve — this is what the inline `height.px` was standing in for.
  `container-type: size` is only legal because the height comes from the host filling a parent the grid, the dialog, or the carousel has already sized; it must never depend on the contents.
- **`flex-shrink: 0` on anything wrapping a size container.**
  `container-type: size` implies `contain: size`, and a size container reports no content-based minimum, so a flex item around one becomes freely shrinkable.
  This silently collapsed the bonus-card carousel (240px → 204px) until the three `.bonus-card-wrapper` rules said so explicitly.

Percentage *heights* inside a card want one definite parent, not a chain.
`.footer-right`'s expansion badge was a `height: 40%` on the `<img>`,
resolved against a `<picture>` whose own height was definite only by stretching as a flex item — and per the report in issue #103,
Safari 26.2 stopped honouring that second level,
so the img fell back to its 256×256 intrinsic size and crushed the flavor text beside it.
The badge is sized on the `<picture>` now (`height: 40%; aspect-ratio: 1/1`,
exact because all 15 `assets/icons/png/expansion-indicators/*.webp` are square) with the img a plain `height: 100%` of a box that is sized outright.
Both are `display: block`:
an `<img>` left inline sits on the strut baseline,
so it overflows the box that sizes it by an amount that tracks the card's font size rather than the badge,
which is why the same badge used to sit 1.6px into a 56px dialog footer and 8px into a 30px grid footer.
Anything else in a card that reads a percentage of its parent's height is worth checking against the same two rules.

`FitTextDirective` lost its `maxFontSize` input.
It now clears its own inline size,
reads the ceiling back from `getComputedStyle().fontSize` (already resolved from `cqh`),
and binary-searches down from there only if the text overflows — if the stylesheet's size fits,
the `cqh` value is left in place and keeps tracking the card by itself.
It refits from a `ResizeObserver` on its **parent**, watching `contentRect.width`: shrinking text can change the element's own box but never the parent's width, so the observer cannot feed itself.
The bucketed ceilings that do come from TypeScript (`powerFontSize`, `flavorFontSize`, `descriptionFontSize`) are bound as CSS custom properties,
not `font-size`,
so the directive can own `el.style.fontSize` without change detection clobbering the fit.

What "fits" means is the part that bit.
It used to be `scrollHeight <= clientHeight`, and that is wrong twice over.
Scrollable overflow includes each glyph's whole ascent and descent,
which in Jost and Open Sans is taller than the `font-size + 1px` lines used here,
so with Jost loaded the bonus cards' explanation and percentage failed at every size and ended at 7px.
Which size a card got then depended on whether the font had arrived before the fit ran: on master, the same Anatomist dialog was 17/21px on a first visit and 17/7px from the grid.
And it misses overflow at the *top* of a box that centres its content (the bonus title, the bird power row), so text there could spill over the box above.
A text now fits when (1) its box with `height` and `max-height` lifted is no taller than the box with them,
which compares line boxes and nothing else;
(2) it is no wider than its box;
and (3) its box ends inside its parent,
because a bonus card's percentage has no height of its own,
only the room the scoring lines leave on the card.
On top of the width observer it refits when `document.fonts` reports `loadingdone` and when an `<img>` inside its parent loads (an icon has no size until then,
and the scoring lines' feathers arriving late pushed the percentage off the card),
at most once per frame.
[e2e/fit-text.spec.ts](e2e/fit-text.spec.ts) opens five bonus cards on a first visit,
after a reload and from the grid and requires the same sizes each time,
every line inside its box by rectangles,
and nothing shrunk more than needed.
Range rectangles and line counting were tried as the measure and are wrong on the scoring lines (icons, mixed line heights); a slack on `scrollHeight` depends on the font.

**A bonus card's texts are fitted together, as one column.**
A text's own box does not say whether it has room on a bonus card.
The card is a column of a fixed height, and its condition (`.description`) has a least height of its own, `min-height: 14%`, which takes the place of the least height a flex item has from its lines.
So a card that is too full squeezes the condition's box down to that height while the condition's lines run on,
over the points under it,
and what the column still cannot hold leaves the card at its lower edge.
Until December 2026 the condition was also the one text of a card that was not fitted at all.
A whole line of it lay on the points on eleven cards in three languages,
on the card's own page (the Dutch Forest, Grassland and Wetland Ranger, the Ukrainian Forest, Grassland and Wetland Data Analyst, five Japanese cards),
and on the Ukrainian and the Japanese ones wherever else the card is drawn,
a scoring line of the Japanese Cartographer left the card,
and on nine English tiles of the list the share of cards stood under the card's edge,
where the tile cuts it off.
Every text of a bonus card now names the card as its `fitColumn`,
and `FitColumn` in `fittext.directive.ts` fits them in one pass a frame,
whichever of them asked:
first every text by its own box,
from the top down,
as before;
then,
only where a text's lines end further below the top of the next text than `REACH` or the last text ends below the card,
the texts that say `givesWay` once more,
the last to give way first,
each with the texts that give way before it held at their least sizes.
A bonus card's condition gives way first, then its share of cards, its explanation and, last, its scoring lines; its title never does.
The scoring lines are in that order because the Japanese Cartographer needs them: its three scoring lines alone are taller than the room a card has for them.
A text is made smaller only as far as that helps the column, so a text that cannot help (a condition whose box is already at its least height) keeps its size.
**A card that holds its texts is left exactly as the texts' own fits leave it**,
which at the two sizes the tests open is every English card in every place but those nine tiles,
whose explanation is now smaller so that the share of cards is on the card.
`REACH` is what sees to that:
the English Forest,
Grassland and Wetland Ranger's conditions end 2.4 to 3.5px below the top of their points wherever a card is drawn,
and read clean,
so a text that ends no further down than 4px,
and three tenths of one of its lines,
is left.
One that ends further down is not fitted to that reach: it is fitted to end above the next text.
So is one whose next text the column has made smaller: the reach was read beside points of the size the stylesheet asks for.
And the reach is a squeezed box's alone:
the explanation's box is held at a greatest height (`max-height: 9%`) under lines that are too long at their least size,
and such a text has to end above the share of cards under it.
The condition's least size is six tenths of the size the stylesheet asks for (`CONDITION_LEAST_SHARE` in `bonus-card.component.ts`),
and 7px like every text of a card;
the Japanese Cartographer's is the one condition that ends there.
The pass starts from the stylesheet's sizes every time, so what it ends at depends on the texts and the card's size and not on what an earlier pass left.
**The stylesheet did not change.**
A layout in which the points begin under the condition's last line moves the English cards whose condition reaches into that gap,
in every place,
and no rule of a stylesheet gives a box "its lines' height, or less where the card is full, but never under the lines".
`fittext.directive.spec.ts` holds the fit on a column of its own whose sums are in its comments,
`bonus-card.component.spec.ts` holds what a bonus card hands the fit,
and [e2e/room-on-a-bonus-card.spec.ts](e2e/room-on-a-bonus-card.spec.ts) reads every bonus card in every language where a browser draws it.
**A text added to a bonus card names the card as its `fitColumn` and says when it gives way**, or it is fitted alone and the column does not know that it is there.
**Left as it is:** a card can still be too full at its least sizes at a width the tests do not open.
A sweep at 320, 768, 1000 and 1920px (9 Dec 2026) found seventeen such cards at 768 and 1000px, none English and none that the site before the fit did not have there (`e2e/README.md` names them).
Most are an explanation that is too long at 7px for its box on the smallest cards the site draws, and that is the explanation's own fit, which the column does not change.
At those widths the fit also moves sixteen English cards that it leaves alone at the two sizes (`e2e/README.md` names them too).
And a card that is opened from its tile is fitted while its dialog is still growing,
as every fitted text of a dialog is:
there a text can end a px larger than by the card's address (the share of cards of five Dutch cards; `e2e/README.md` has them and what would mend it).

The detail views are off measured heights too.
In the bonus card's dialog the card wrapper's radius is `clamp(9.75px, 1.365vw, 15.6px)` (2.5% of a card that is `35vw * 1.56` clamped the way its width is;
`3.12vw` on mobile,
where the card is `80vw * 1.56`),
and the carousel item is `30vw` tall with a `0.75vw` radius — `window.innerWidth / 5 * 1.50` written in CSS.
On a bird's page the card is as wide as its column and `aspect-ratio: 400 / 624`, the shape it had in the dialog, with a radius of `3.9% / 2.5%`.
**Nothing in the app measures a card's size in JavaScript any more.**
That conversion needed one behavioural fix:
`.card-content` is the only shrinkable item in a `mat-card` that is `display: flex; flex-direction: column` with `max-height: 90vh`,
so a bird with a long appendix squashed the card itself to its `min-height` floor (400×624 → 400×390, aspect 1.03 instead of 1.56) instead of scrolling the panel.
`flex-shrink: 0` restores the aspect ratio and makes the height a pure function of the viewport; the panel scrolls, which is what its `overflow-y: auto` was always for.
The page keeps the `flex-shrink: 0` on its card for the same reason.

The grid is plain CSS grid for the same reason.
`mat-grid-list` positioned every tile from JavaScript — `ngAfterContentChecked` ran `_layoutTiles()` over the whole tile list on every change detection pass — so scrolling the full 808-card result in re-measured 808 tiles per pass.
`.card-grid` is `display: grid` with `gap: 16px` and a `repeat(n, minmax(0, 1fr))` per breakpoint,
the breakpoints being exactly `min(floor(innerWidth / 165), 6)` (a media query and `window.innerWidth` both measure the viewport including its scrollbar, so the column counts are unchanged).
`.card-tile` is `aspect-ratio: 28 / 43`,
which is 2.1% shorter than `rowHeight="28:43"` actually produced:
Material derived the height from the un-guttered column width and then subtracted the gutter share,
so a 218.33px-wide tile came out 342.44px instead of 335.29px.
Note the 165px in those breakpoints is not a real minimum — the formula ignores the gaps, so crossing 990px *shrinks* the cards, from 183px at 5 columns to 150px at 6.
That quirk is preserved, not fixed.

One caveat on comparisons:
the old measured heights were integer `offsetHeight`,
so the new fractional values differ by a fraction of a pixel (289 → 12.138px before, 289.297 → 12.1505px now; a radius of 10.925px where 436.8px × 0.025 is 10.92px).
Screenshot diffs against a pre-container-query build show sub-pixel antialiasing, not a regression.

### The app serves WebP only

Every image the app requests is a `.webp`.
There are no `<source>` fallbacks and no `.no-webpalpha` rules left;
the `<picture>` elements that remain are wrappers kept because their classes (`.icon-picture`, `.egg`, `.nest`, `.habitat-wrapper`) are what the SCSS styles.
The justification is not "WebP is popular enough" but that Angular 22 compiles this app for `baseline widely available on 2026-05-07` — minimum Chrome 119,
Firefox 119,
Safari 17,
iOS 17 — and **no browser in that set lacks WebP** (Safari gained it in 14, in 2020).
A raster fallback could only ever be reached by a browser that cannot execute the bundle.

Consequently `angular.json` ships **no `.png`/`.jpg` at all** except an explicit allowlist:
`icons/pwa/[0-9]*.png` (the manifest and `apple-touch-icon` want PNG) and `ogimage.jpg` (social crawlers are not browsers and do not all read WebP).
So:

- **Adding a raster image and referencing it from a template will 404.**
  Convert to WebP (`scripts/images/webp.sh`), or add it to the allowlist if some non-browser consumer truly needs it.
- The `.png`/`.jpg` files still in `src/assets` are kept deliberately as the lossless masters the WebP was derived from (card art WebP is lossy VP8).
  They are simply not shipped.
  Deleting them would gain nothing — git history holds the blobs either way, so a clone is no smaller — and would lose the ability to re-encode.

This took `dist/wingsearch` from 97M to 26M and `ngsw.json` from 324 kB to 205 kB.
It did **not** make the page lighter for current visitors:
`<picture>` was already handing them the WebP,
and the `.no-webpalpha` CSS fallbacks had been dead since `8d16d71 Remove Modernizr` deleted the only thing that set that class.
The one real download saved is the bonus-card expansion indicators, which had no WebP variant in the SCSS at all.

### The site's logo

The logo is a round bird sitting on a search field, drawn on a teal ground.
It is one drawing, `scripts/images/logo.svg`, 512 units wide.
The icons of the installed app show it on that ground, and the tab's icon shows it on nothing.
The picture that a shared link shows has it on that ground too, above the site's name.
The logo was drawn as code by an AI model for this site in December 2026; it is original work, not modelled on the game's art or logo or on another brand; the site's owner chose it on 9 Dec 2026.
It is the one picture of the public site that a model made (see "The AI-made pack is for a local build only").
Until then the logo was a black magnifying glass with a hummingbird on no ground, a PNG of 512 px, and no file of the repository says who drew it.

- **Three places show it,
  and no page draws it**:
  the tab's icon,
  `src/favicon.ico`,
  the icons of the installed app (next section) and the picture that a shared link shows,
  `src/assets/ogimage.jpg` (the section after that).
  The head of every page names the first two, because every page of the build is a copy of the shell.
  The third is named by the head of the home page and of the two pages that have no picture of their own,
  the rules question page (the list's page under that name while the site has no such page) and Birdle;
  a card's page names the card's own picture.
- **`node scripts/images/pwa-icons.mjs` makes every file of the logo from the drawing, and no file is made another way.**
  The picture that a shared link shows is the one file with the logo in it that another script writes: `share-picture.mjs` draws the mark with this script's functions and sets type under it.
  The script reads the drawing's shapes and draws them itself,
  as the file gives them,
  scaled as a whole about the middle:
  on a ground of the drawing's own colour for an icon of the installed app,
  and on nothing for the tab's icon.
  No shape is changed, left out or recoloured, and a pixel is the plain average of what the shapes cover of it.
  It needs Node and nothing else.
  It gives the same bytes on every machine:
  the drawing's numbers are whole,
  a pixel is tried at the middles of the sixteenths of a unit of the drawing,
  which are odd thirty-seconds and numbers a machine holds exactly,
  the sums are whole numbers,
  and it writes the PNG and the `.ico` itself,
  with a compression of its own,
  so that the bytes do not follow the zlib a Node is built with.
  **Run it by hand after a change of the drawing or of its tables, and commit the files**; `--check` writes nothing and says which file is not what it makes.
  `test/pwa-icons.test.mjs` fails until the committed files are the script's.
- **The drawing is a plain one, and the script stops at anything else**: an `<svg>` of rects, circles and paths in flat colours, its ground first.
  No picture, script, text, style, font or address has a place in it, so nothing in it can run, fetch or change with the device it is drawn on.
  The script draws what the drawing uses (a rect with round corners, a circle, a filled path of lines and curves, one straight line with round ends) and refuses the rest,
  so that it never draws something else than the file says.
  The repository has no other program that draws an SVG but a browser, and `e2e/logo.spec.ts` holds each file of the build to what the tests' browser draws of the drawing.
  A browser smooths an edge in coarse steps,
  so that spec has the browser draw the drawing eight times as wide and takes a pixel as the average of its finer pixels,
  which is what the script's pixel is:
  drawn at the file's own size the browser's picture was up to 64 of 255 away at single pixels along the curves,
  and drawn finer 13 at the most (9 Dec 2026).
  A picture of the tab's icon is clear in places, so the spec lays the file and the browser's drawing each on a light ground and on a dark one and compares what is seen: 8 of 255 at the most.
- **The drawing does not ship.**
  It lies beside the script and not under `src/assets`: an SVG there is copied into the build, where nothing would ask for it, and is one more line of the list every visitor's service worker downloads.
  The build has the pictures made of it.
  The data test fails on a file under `src` that has the drawing's bytes, whatever its name, and the build test on such a file in a build.
- **How large the drawing is in a file goes by who shows it** (`ICONS` and `TAB` in the script).
  In a `maskable` icon it has the size it was drawn in, and in an icon for `any` purpose and in the one for iOS it is a quarter larger (next section).
  In the tab's icon it is five sixteenths larger and reaches,
  with the outline about it,
  the tile's sides:
  a tab shows that picture whole and 16 pixels wide,
  where the bird,
  from its back to the tip of its beak,
  is then seven pixels wide and not five.
- **The tab's icon keeps its address and its three sizes**: `favicon.ico`, with pictures of 16, 32 and 48 px, each a bitmap of 32 bits a pixel, as the file before had them.
  The fourth byte of a pixel says how much of it shows.
  The service worker fetches `favicon.ico` with every version (it is a file of the `app` group), so a visitor whose worker has the site gets the new picture with the new version.
  **No browser test and no screenshot of the visual comparison loads the tab's icon.**
  The tests' headless browser asks for no tab's icon by itself,
  and where a context has a route,
  as every test's has,
  Playwright ends a request for a `favicon.ico` before it is sent (tried on 9 Dec 2026: the page's own `fetch` of it failed and the server was not asked).
  So the spec above is handed the file's bytes.
- **The tab's icon has no ground.**
  What is beside the drawing's shapes is clear, and the tab strip shows there.
  It stood on a square of the drawing's ground at first, like the icons, and that square was a teal tile on every tab strip, a light one and a dark one.
  Without a ground the drawing's brown lines stand on the tab strip's own colour, and against a dark one they hardly show (1.8 to 1 against `#202124`, 1.3 to 1 against `#35363a`).
  **So the shapes have an outline about them**:
  every shape once more,
  under the shapes,
  20 units of the drawing larger all round,
  in the light colour the drawing has,
  `#f5f6f1`,
  which is the search field's and the eye's (`TAB.outline` and `outlined()` in the script).
  It is as wide as the rim of the search field: 0.8 of a pixel in the picture of 16 px, 1.6 in the one of 32 px and 2.5 in the one of 48 px.
  On a light strip it hardly shows (1.1 to 1 on white, 1.2 to 1 on `#dee1e6`), and on a dark one it is the light edge that the bird is told by (14.8 to 1 on `#202124`).
  **No shape is redrawn for it and no colour is new.**
  A shape made larger all round is what a browser paints when the shape's line is made that much wider on either side with round joins,
  which is how `e2e/logo.spec.ts` has the browser draw it,
  and the script stops at an outline's colour that no shape of the drawing has.
  **Three pictures were drawn and measured,
  and this one was built**:
  the shapes on nothing,
  with an outline and without,
  the shapes on a round ground of the drawing's teal,
  and the shapes on a rounded square of it.
  The measure is the drawing's outer edge in the picture of 16 px as it is seen on a strip:
  for every pair of neighbouring pixels of which one is the shapes' and the other is not,
  how far apart the two are,
  and of those numbers the middle one.
  On its square the icon was at 2.7 to 1.
  Without a ground and without an outline it is at 3.6 to 4.5 to 1 on a light strip and at 1.1 to 1.7 to 1 on a dark one, where the bird is not told at all.
  With the outline it is at 3.4 to 3.5 to 1 on a light strip and at 3.1 to 3.3 to 1 on a dark one.
  On a round ground, where the drawing has to be smaller to stay inside the circle, it was at 1.9 to 2.4 to 1, and on a rounded square at 2.1 to 2.7 to 1, by the corners' radius and the drawing's size.
  The light strips were white, `#dee1e6` and `#f0f0f4`, and the dark ones `#35363a`, `#42414d`, `#202124` and `#1c1b22`: approximations of two browsers' themes.
  **No real tab strip was measured or photographed**, and the icon was not looked at in a browser's own tab.
  The data test holds each picture to 3 to 1 or more on two of the light grounds and two of the dark ones.
  **At 16 px that is close to the line.**
  On `#202124` the middle step is 3.11 and half of the steps are under 3, and on pure black, which is darker than every strip that was measured, it is 2.96: under the line.
  The outline is 0.8 of a pixel wide there, so the pixel beside the bird is part outline and part strip, and the measure falls as the strip gets darker.
  In the pictures of 32 and 48 px it does not depend on the ground: 4.98 and 4.19 to 1.
  Two heavier outlines were measured that stay over the line on black, each with a smaller drawing: 24 units at five fourths of its size (3.29 to 1 on black) and 32 units at nineteen sixteenths (3.40).
  At those sizes both rims of the search field fall between lines of pixels at 16 px.
  The data test pins the 3.11 and the 2.96 (`AT_16_PX`),
  and its floor of 3 to 1 is 0.11 under the icon as it is:
  whoever changes the outline's width or the drawing's size in the tab (`TAB`) meets one or the other.
  The same test holds each pixel of the three pictures to being the drawing's shapes over the outline's one colour,
  with its colour as it is:
  a file whose colours are multiplied by how much of each pixel shows does not pass.
  At 16 px the lower rim of the search field falls across two lines of pixels and is softer than it was on the square,
  where the drawing was three eighths larger and each rim lay on a line of pixels of its own;
  the outline needs the room.
- **The two colours.**
  The manifest's `background_color` is the drawing's ground, `#67c1b8`, so the icons and the splash have one ground; the script's `--check` and the test fail where the two differ.
  The `theme_color`, and with it the page's `<meta name="theme-color">`, is `#62430f`, the brown of the drawing's lines, which is the brown of the site's own palette (`src/styles.scss`).
  Until the new logo they were `#fafafa` and `#936e39`.
- **`scripts/images/logo-before.json` lists the files of the logo before**, by SHA-256: its own file, the tab's icon made of it and the icons of the installed app in both sets the site had.
  The data test fails on one of them under `src`, and the build test on one in a build, whatever its name.
  A picture made anew of the old logo has another hash and is not seen by the list; it is seen where the manifest or a page names it, because it is then not what the script makes.

### The icons of the installed app

The site can be installed,
and what a phone then puts on its home screen and on its splash are files of `src/assets/icons/pwa/`:
four that `src/manifest.webmanifest` names and one that the `apple-touch-icon` link of `src/index.html` names for iOS.
**Every one of them is opaque**, the logo on one ground, the manifest's `background_color`.
The logo is the drawing of the section above, and each icon is made of it.
Until December 2026 the logo was a black shape on nothing (`original.png` in that folder),
and the manifest's seven icons were that logo on a transparent ground,
each with `"purpose": "maskable"` and no other.
A browser lays the transparent pixels of a maskable icon "onto a solid fill (e.g., white) of the user agent's choice" (W3C,
Web Application Manifest,
"Icon masks and safe zone",
https://www.w3.org/TR/appmanifest/),
so on a fill that is dark the black logo was one black shape,
and the logo reached past the safe zone,
where a mask may cut it.
On a phone, "iOS, iPadOS, and Android 8 and later fill in the transparency with a background color out of your control" (web.dev, Learn PWA, "Web app manifest").
Chromium found no icon it could take for any other purpose:
asked through its debugging interface on a build,
it answered `manifest-missing-suitable-icon` and `no-acceptable-icon`. iOS took none of the files:
it shows a manifest icon only with the purpose `any` or without a purpose (Apple, Safari 15.4 Release Notes),
and the page named no `apple-touch-icon`.
**Nothing of this was seen on a phone.**
What is here follows the documents, and they leave open which colour a given launcher fills with and what an iPhone showed for the site before.

- **`node scripts/images/pwa-icons.mjs` makes the five files, and no icon is made another way** (see "The site's logo" for how it draws them).
  **Run it by hand after a change of the drawing or of its tables, and commit the files**; `--check` writes nothing and says which file is not what it makes.
  `test/pwa-icons.test.mjs` fails until the committed files are the script's.
- **Two kinds for the manifest, each in 192 and 512 px**, the sizes Chromium asks for (web.dev, "Add a web app manifest").
  A `maskable` icon may be cut down to the safe zone,
  a circle about the middle with a radius of two fifths of the width,
  so there the drawing has the size it was drawn in:
  its shapes take 67% of the tile's width and half of its height,
  and its farthest drawn pixel is 0.39 of the width from the middle.
  An icon for `any` purpose is shown as it is,
  so there the drawing is a quarter larger:
  its shapes take 84% of the width,
  and its farthest drawn pixel is 0.49 of the width from the middle,
  inside the circle that touches the tile's edges.
  The numbers were measured on the files, to the far corner of the farthest pixel.
  An entry says one purpose.
  `"any maskable"` on one file is what web.dev advises against ("Adaptive icon support in PWAs with maskable icons"): a maskable picture shown unmasked is a small drawing with a wide margin.
- **For iOS, a 180 px `apple-touch-icon`.**
  Safari takes such a link before the manifest's icons (MDN, CycleTracker tutorial, "Manifest and iconography"),
  and its picture should have no transparent ground (Chrome for Developers, Lighthouse, "Does not provide a valid apple-touch-icon").
  The link is in `src/index.html`, so every page of the build has it: the card pages, `rulings.html`, `birdle.html` and `404.html` are copies of the shell.
  Its address is written from `assets/` on, without a slash before it, so that `<base href="/wingsearch/">` puts it under the site's own folder on a card's page too.
- **A file's name begins with a digit**, or the build does not copy it (`icons/pwa/[0-9]*.png` in `angular.json`; see "The app serves WebP only").
  That is why the file for iOS is `180-apple-touch-icon-perch.png`.
  A PNG of the folder that the build copies and that nothing names fails the test, so an icon that is no longer named is taken out.
- **The ground is the drawing's,
  and `background_color` is the same colour**,
  so the icon and the splash have one ground:
  Chrome makes the splash of the manifest's name,
  `background_color` and icons (web.dev, "Add a web app manifest").
  The script's `--check` and the test fail where the two colours differ.
- **One theme colour.**
  The page's `<meta name="theme-color">` is the manifest's `theme_color`.
  The page said `#1976d2` until December 2026,
  the blue that Angular's schematic wrote into the page in 2020,
  while the manifest had the site's own brown,
  and where a browser reads both the page's wins (MDN, "Customize your app's theme and background colors").
  **The page's colour is not an installed app's alone**:
  "on some browsers, like Safari on macOS and Chrome on Android, the theme-color meta element value is used to style the browser UI too" (the same page).
  So a visitor in such a browser has the brown around the page where the blue was, with nothing installed; the pages' own pixels are what they were.
  The test holds the two to each other.
  With the new logo both are `#62430f` (see "The site's logo").
- **An installed copy gets the icons by the platform's own rules.**
  Chrome on Android looks at the manifest of an installed app when the app is opened,
  at most once a day,
  and makes the app anew once its windows are closed and the phone is charging and on WiFi (web.dev, "How Chrome handles updates to the web app manifest").
  A browser should take an icon for changed when its `src` has changed (the specification, "Updating the manifest"),
  which is why the new icons have new names:
  **an icon that is changed gets a new file name.**
  The icons of the new logo have `-perch` in their names for that reason.
  The manifest itself is never renamed or moved, which the same page of web.dev warns against.
  A shortcut on an Android home screen and an app on an iPhone's Home Screen keep the icon they were added with: it has to be removed and added again (web.dev, Learn PWA, "Update").
  **A new file name costs one load.**
  A visitor whose service worker has the site gets the page and the manifest of the version before on the first load after the deploy, and the icons those name are no longer files of the site.
  The worker keeps an icon only once a request for it has passed through it, so it asks the server, and the server answers 404.
  The next load has the new page, the new manifest and the new icons.
  So an install that is begun in that one load finds no icon, and a deploy that renames an icon is looked at in the load after it.
  Measured on 10 Dec 2026 on a local server that answered with a build from before the new logo and then, at the same address, with one that has it, in the tests' browser and in the whole Chromium.
  In the first load after the change each of the five addresses the old page and manifest name answered 404,
  and the whole Chromium,
  asked through its debugging interface,
  handed back no icon and held `no-acceptable-icon` against installing.
  In the load after it the five new icons answered 200 and it held nothing of the kind.
- **The service worker fetches the manifest with every version and no icon by itself.**
  The manifest is a file of the `app` group.
  The icons are files of the lazy `assets` group: no page draws one, and a phone asks for them when the site is installed, with a connection.
  A browser that can offer the install asks for one on a plain visit as well, to see whether the site can be installed.
  Measured at the server, Chromium with a profile of its own asked for `192-any-perch.png` (11 kB) and for no other icon, and the tests' browser for none.
  When Safari asks for the `apple-touch-icon`, on a visit or when the site is added, is in no document that was read, and it was not measured.
  The page names the `apple-touch-icon`,
  so `test/offline-pictures.test.mjs` would ask for it in the list the worker fetches by itself;
  it is an entry of that test's `LEFT_TO_THE_VISIT`,
  with the reason.
- **Not done.** iOS does not make its launch picture from the manifest:
  a page names one picture for each size of window with `apple-touch-startup-image`,
  more than 25 of them for all devices (web.dev, Learn PWA, "Enhancements"),
  and the site names none.

### The picture a shared link shows

A link to the site that is pasted into a chat or a post is shown with a picture, `src/assets/ogimage.jpg`, 1200 by 630 pixels, which the page's head names as its `og:image` and its `twitter:image`.
It holds four things on one ground and nothing else: the logo's mark, the site's name, the line "Search every Wingspan card" and, small, "An unofficial fan site".
Until December 2026 it was a screenshot of the list under a plain magnifying glass, beside the site's name and a painted great tit.
The home page, the rules question page while the site has it and Birdle show it; a card's page shows the card's own picture (see "A real page for every card").

- **`node scripts/images/share-picture.mjs` makes the file, and it is made in no other way.**
  **Run it by hand after a change of the drawing, of a face it sets or of its own tables, and commit the file**; `--check` writes nothing and says what is wrong with the file that is there.
  It starts the tests' browser, so it is run where that browser is installed.
  It asks nobody for anything: the page it draws from holds the mark and the two fonts as data, and the script fails if that page asked for an address.
- **The mark is the logo's drawing,
  drawn by the functions of `pwa-icons.mjs`**,
  which draw the icons:
  the drawing's shapes at the drawing's own size,
  a pixel a unit,
  on the drawing's own ground,
  which is the picture's ground.
  There is no square about the shapes and no outline.
  The tab's icon has its outline because a tab strip is not the drawing's ground; on that ground the outline is a pale rim that tells nothing.
  The script stops at a drawing whose shapes reach past the mark's square.
- **The words are type,
  and nothing is drawn for them**:
  the name in Cardenio Modern Bold,
  the face of the site's title,
  and the two lines in Jost,
  both files of `src/assets/fonts`,
  in the drawing's brown.
  The script stops where the words' colour is no colour of the drawing,
  where a face did not load and where a line is nearer to the left or the right edge of the picture than its margin or reaches past its top or its lower edge.
  It does not look at where the mark stands, at how near a line is to the top or the lower edge or at whether one thing lies on another.
  Where the mark and each line stand is in the script's tables,
  and `test/share-picture.test.mjs` holds those:
  the lines one under the other,
  the last of them above the lower margin,
  and the mark in the middle square above the name.
  The brown is 4.25 to 1 on the ground.
  They are no words of the interface and no rows of the translators' sheets:
  the picture is English in every language,
  as the page it stands for is,
  because the language is a cookie and a reader of a link's preview sends none.
- **It reads small.**
  An app may show a link's picture as a small square cut from its middle.
  The mark stands in the picture's middle square,
  which is 630 pixels wide,
  and so do the name and both lines:
  the widest of them,
  the first line,
  lies from 347 to 852 pixels across,
  and the square from 285 to 915.
  Cut to that square and made 50 pixels wide, the picture is the bird on the search field on teal; the words are read at full size and in a card 500 pixels wide.
  That was looked at on mock-ups made when the picture was laid out (a card 500 px wide on a light and on a dark ground,
  a card 300 px wide,
  and thumbnails of 100 and 50 px,
  cut to the middle and whole),
  and in no chat app.
- **A JPEG at quality 90, 41 kB.**
  Every reader of a link's preview takes a JPEG (see "The app serves WebP only").
  Some chat apps are reported to drop a picture over about 300 kB, and that is the most the script and the tests allow.
- **What a new run gives.**
  The mark's pixels are the script's own and the same on every machine; the letters are the browser's.
  The script starts the browser with its font hinting off (`--font-render-hinting=none`), because hinting moves a letter's edges by a setting of each machine.
  On the machine the picture was made on, two runs gave the same bytes, in one process of the browser and in two (10 Dec 2026); no other machine and no other version of the browser was tried.
  So the file is held to a new run by bounds and not by its bytes, as the browser decodes the two.
  At most 300 of the picture's 756,000 pixels may differ from a new run by more than 32 of 255 in a channel, and the channels of all its pixels by 0.3 of 255 in the mean (`BOUND`).
  At most 60 of the mark's 121,104 pixels may differ from the script's own mark by more than 48,
  and all of them by 2 in the mean (`MARK_BOUND`):
  a JPEG keeps colour at half the sharpness,
  so a pixel on an edge between two colours can be well off,
  and in the file as made 18 are,
  and the mean is 1.44.
  Measured the same day:
  the mark a pixel to the side puts 1,698 pixels over its step,
  and the mark with the outline of the tab's icon 23,639;
  the small line a pixel lower puts 793 pixels of the picture over its step,
  its last word left out 1,943,
  and the browser's hinting left on 607 to 4,056.
  **The count finds what is somewhere else or not there, and the mean what is a little off over a wide area.**
  The drawing's ground 8 of 255 lighter than the picture's,
  which is a file left as it was after a colour of the logo was changed a little,
  puts no pixel of the picture over its step and 29 of the mark's over theirs,
  where 60 may be.
  It is 7.31 in the mean over the picture and 5.68 over the mark, and a ground 1 lighter is still 0.95 over the picture.
  The words 24 lighter put 198 pixels over and are 0.59 in the mean.
  The counts alone pass both.
  **Neither bound sees everything.**
  A thing of fewer than 300 pixels passes whatever its colour: a dark square of 16 by 16 pixels in a corner puts 256 over and is 0.04 in the mean, and one of 17 by 17 is found.
  The words up to about 8 lighter pass (0.23 in the mean, and 0.32 at 12 lighter).
  So does one small shape of the mark a few shades off: the wing 8 lighter is 1.65 in the mean, with 29 pixels over.
  The mark's eye a quarter of a unit to the side puts 38 pixels over,
  which passes too:
  the picture is held to showing the script's mark,
  and `e2e/logo.spec.ts` is what holds a file of the logo that closely.
  **A browser that does not take the switch, or that sets type another way, fails the check as a changed word does**: the picture is then made again with that browser, looked at, and committed.
  So does a browser whose JPEG differs as much as one of quality 88 or 92 differs from one of 90: such a run is 0.39 to 0.40 in the mean, with no pixel over the step.
- **The file keeps its name, so its address is the one in links that are already shared.**
  An app that has shown a link keeps the picture it fetched for a time of its own, so such a link can go on showing the screenshot; how long was not checked.
  No validator of link previews and no chat app was asked what it shows.
  The service worker fetches the file for nobody: no page draws it, and it is a file of the lazy group.
- **The head says all of a preview.**
  `src/index.html` had the picture's address, its size and a description.
  It also says `og:type`,
  `og:site_name`,
  `og:title`,
  `og:url`,
  `og:image:type`,
  `og:image:alt`,
  `twitter:card` (`summary_large_image`),
  `twitter:image` and `twitter:image:alt`,
  as a card's page says them of itself.
  `og:title` is the page's `<title>`, `og:url` the plain address of the site, and the two `alt` lines say what the picture shows, its three lines of words among it.
  A link to a filtered list or to a search is served the same file, so its preview names the plain address; whether an app then opens the plain address or the link as it was pasted was not checked.
  **A change of the picture's words is a change of the two `alt` lines**: `test/share-picture.test.mjs` fails until they say the picture's words.

### Raster sizes are capped to what the layout actually paints

No icon is drawn larger than about 60 CSS px:
`.icon-image` is `1em` (`1.5em` in a few places),
`.pack-image` is 30px,
`.power-image` 80px,
and `.wingspan-icon` is `15cqw` of a card that is never wider than 400px (`.card-wrapper` in the detail dialogs).
Several masters were nonetheless 1000px+, which cost bytes on the wire and ~50× the decoded bitmap in memory with 18 cards on screen.

`scripts/images/cap-icon-size.sh` re-encodes any icon over **256px on its longest edge** from its PNG master at that cap — 1.4× headroom over the worst case (wingspan at DPR 3) and 3×+ over everything else.
It only rewrites files that exceed the cap *and* actually get smaller (`none.webp` is 267×101, and re-encoding it grows the file), which made re-running it a no-op and kept the diff reviewable.
Verified indistinguishable from the originals at 60 px / DPR 3.
**Running it again is no longer a no-op, and it is not run as it stands.**
Since the cards' symbols are drawn exactly,
eleven of them (`advance`, `row_benefit`, `wingspan`, `map` and its regions but `map_an`) have a `.png` over the cap beside a `.webp` that is stored without loss,
and the script goes over every `.png` of the folder and can leave no name out.
It would write `advance.webp` again, with loss: the file is 12,822 bytes, and its `.png` came to about 7,000 bytes at the cap at quality 75.
That was measured on copies, with another build of the encoder the script calls, and the script itself was not run.
The measure came out 1.2 to 2 times the size of the files that the script itself had made of these eleven,
so `wingspan.webp` and single regions of the map (`map_af.webp`, `map_na.webp`) may be written again as well.

The footer illustration is the same rule for a non-icon:
it is `max-width: 400px`,
so it ships as `tit-400.webp` and `tit-800.webp` behind a `srcset`/`sizes="400px"` rather than the 1964px master (137 kB → 18 kB at DPR 1),
and it is `loading="lazy"` because nothing sees it without scrolling.

### Two asset pipelines: `assets/` and `media/`

Every file has exactly one URL, and which one depends on who references it.
This is not a style preference — get it wrong and the same bytes are downloaded twice.

- **Referenced from a template or from TypeScript** → it is served from `assets/…`,
  copied there wholesale by the `assets` entry in `angular.json`,
  and resolved at runtime against `<base href="/wingsearch/">`.
- **Referenced from a stylesheet `url()`** → the builder rebases it and emits it to `media/<name>` instead.
  `assets/` and `media/` are then two URLs, two cache entries, two downloads.

So a file needed by *both* a stylesheet and a template must not be named in a `url()`.
The bonus card's expansion indicator is the worked example:
`bonus-card.component.scss` keeps the `background-size`/`background-position` but the url itself is bound from the component (`expansionIndicator`),
because bird cards already fetch those five files via `<img src="assets/icons/png/expansion-indicators/<set>.webp">`.
A style-attribute `url()` resolves against the document base URL, so the bound form picks up `<base href>` exactly as an `<img src>` does.

Two consequences that have already bitten once each:

- **Never prefetch or preload a stylesheet-owned asset by its `assets/` path.**
  `index.html` used to `<link rel="prefetch">` all three fonts from `assets/fonts/`,
  which warmed a URL `@font-face` never requests — Cardenio and ThirstyRough were downloaded twice and SiliciBold (307 kB) downloaded once for nothing,
  ~490 kB wasted on every first visit.
  The fonts are consequently *excluded* from the wholesale asset copy (`"ignore": [… "fonts/**"]`):
  `@font-face` is their only possible consumer,
  so shipping a second copy can only invite the same mistake back.
  The one thing of that folder that is copied is the licence texts (`fonts/*.txt`, its own entry in `angular.json`).
- **`ngsw-config.json` must cover `/media/**` as well as `/assets/**`.**
  It didn't, so the service worker cached 824 kB of files the app never asks for while the fonts and backgrounds it does ask for stayed uncached — the PWA lost its title font and backgrounds offline.

`media/` holds 47 files,
990,328 bytes (measured on the build that first shipped the two `ukrainian` files of Jost):
37 fonts (722,064 bytes),
which have no copy under `assets/` because of the exclusion above,
and 10 pictures that only stylesheets reference (268,264 bytes).
Two of the ten were the cookie question's, so `media/` no longer has them (111,684 bytes less).
The pictures' `assets/` twins still ship,
unrequested;
that is ~270 kB of artifact and no download,
and it is left alone on purpose,
because excluding them would turn a future `<img src="assets/background.webp">` into a production 404.

### Fonts are files of the site

Every font the site shows is a file in [src/assets/fonts](src/assets/fonts/README.md), declared by an `@font-face` of the site's own.
No page, and no build, asks another host for a font.
Jost,
Open Sans,
Pangolin and Material Icons used to come from Google Fonts:
the builder inlined Google's stylesheet at build time,
so a visitor's browser went straight to Google's font host for the files,
before the cookie banner had been answered.
The cards' title fonts (Cardenio Modern, Amatic SC, Yellowtail) were always the site's own and are declared in `styles.scss` as before.

- **[src/_fonts.scss](src/_fonts.scss) is Google's stylesheet with the addresses changed**,
  plus two faces of the site's own (next point):
  the same 31 faces in the same order (Jost in 3 subsets × upright and italic, Open Sans in 10 × 2, Pangolin in 5),
  each with the `unicode-range` Google gave it (but for two marks in Jost's `latin` faces, the point after the next),
  plus Material Icons and the `.material-icons` class `<mat-icon>` relies on.
  `styles.scss` pulls it in first, so the rules sit where Google's did in the built stylesheet.
  **Order matters**: where two ranges overlap the browser takes the face declared last, so do not sort the rules.
  The ranges are Google's, not the npm packages': for three subsets (latin-ext, math, symbols) the packages' own stylesheets are a few code points narrower.
- **Jost has no `Є І Ї є і ї`, so the site adds them.**
  Jost 3.710 covers Russian but not the letters Ukrainian adds,
  and in Ukrainian text a browser took those six from a system font:
  letters of another shape and weight in the middle of words (Liberation Sans in the test browser).
  `jost-ukrainian-wght-normal.woff2` and `-italic.woff2` hold exactly those six,
  made from Jost's own glyphs by [scripts/fonts/jost-ukrainian.py](scripts/fonts/jost-ukrainian.py):
  `І і Ї ї` are its Latin `I i Ï ï` unchanged,
  and `Є є` are its `Э э` turned half a turn,
  bowl and bar together,
  in every master.
  **No outline is drawn anew** and no point is rounded: the script holds no outline of its own, it copies or turns outlines that are in Jost.
  Do not make them from `С с` plus the bar instead: that is the same letter only up to the regular weight.
  Above it Jost thins and opens the bowl of `Э` to make room for the bar, and `С` with that bar closes up (at weight 900 the bar is thicker than the opening it stands in).
  The site sets Jost at 300 and 400,
  so nothing on screen would show the difference,
  which is why `e2e/ukrainian-letters.spec.ts` compares each made letter with the letter of Jost it comes from at the lightest,
  the regular and the heaviest weight.
  The one addition is a kerning pair for `її` and `ЇЇ`, whose dots otherwise run together; `ії` is left as Jost spaces `i` and `ï`, which is enough at 300 and 400 and not from 600 up.
  They are declared as two more faces of Jost with a `unicode-range` of only those six code points,
  **before** the `cyrillic` faces,
  whose range also covers them:
  the later rule is asked first,
  so if a later Jost has the letters itself,
  the designer's own are drawn (and `test/jost-ukrainian.test.mjs` then says the two files can go).
  A range that narrow means no other language ever downloads them; `e2e/ukrainian-letters.spec.ts` checks both halves.
  It is a modified version of the font, which the OFL allows (Jost reserves no font name); the files are named "Jost Ukrainian Letters" inside and keep the copyright notice.
  Letters from two files are not kerned against each other, which costs `І і Ї ї` nothing (Jost has no pairs for `I i Ï ï`) and costs `Є є` the pairs Jost has for `С с`.
- **Jost's two `latin` faces leave two marks out of Google's range: U+0304, the bar over a long vowel, and U+0308, the two dots.**
  A reader of the Kea's page saw "Maōri" where the text says "Māori".
  Jost's `latin` file has no `ā`; it has an `a`, and it has the bar as a glyph of its own.
  Where a face has no glyph for a letter and has the letter's parts, a browser's shaper draws the parts, and it does not go on to a later face that has the letter whole.
  The faces of a family are asked last rule first, so the `latin` face was asked before `latin-ext`, and with the bar in its range it drew `ā` as an `a` and a bar.
  **Jost's files place no mark over a letter**:
  they have no anchors for marks and class the marks' glyphs as letters,
  so the bar is drawn where its outline lies,
  which is after the pen,
  and after an `a` the pen is where the next letter begins.
  So in every text set in Jost a long vowel had its bar over what follows it,
  the next letter inside a word and the space or the full stop after a word's end,
  in every weight,
  upright and in italics:
  the parts about the bird,
  the native names on a bird's page,
  a ruling that names the Tūī,
  a plate's credit,
  the names in the daily puzzle's list of birds,
  and in Lithuanian the appendix entries and the bonus cards' texts with a `ū` in them.
  Only a long vowel that was the whole of its text was drawn right, by `latin-ext`: a plain letter, a digit, a space or a full stop beside it brought the `latin` face.
  Open Sans draws such a letter in parts in the same way and places the bar by the anchors its files have.
  Pangolin's files have no anchors: they class the bar as a mark, its outline lies before the pen, and it is drawn over the letter it follows (measured, like the rest).
  The cards' names are set in Cardenio Modern, one file that has the letters whole.
  Without the two marks the `latin` face cannot draw such a letter in parts, and `latin-ext`, which has each as one glyph, is asked.
  The same was true of `Ÿ Ẅ ẅ`, with the two dots.
  `latin-ext` keeps both marks, so a letter and a mark that a text holds as two characters are still drawn by it as the one glyph it has.
  **What it costs**:
  a page whose text in Jost holds such a letter asks for `jost-latin-ext-wght-normal.woff2` (17 kB) where it did not before,
  which the Kea's page and the page of a plate whose credit has such a letter now do;
  the list and a card without such a letter ask for the same files as before.
  **Without a connection such a letter is Jost's only where the worker has kept that file.**
  The `first-screen-fonts` group does not name it (see "A returning visitor without a connection" below).
  So a worker that has only what it fetched by itself answers the page's request for the file with an error,
  and a font of the device draws the letter:
  whole,
  with its bar over it,
  in another face than the letters beside it.
  That is a visitor whose worker has not kept the file,
  one who has read no page that asks for it while there was a connection,
  on the texts the bundle holds:
  a ruling that names the Tūī,
  the native names,
  the names in the daily puzzle's list of birds.
  Before, Jost drew the letter there as it did with a connection, in parts, with the bar after it.
  A worker that has kept the file draws the letter in Jost.
  It keeps it once a page that asks for it was read with a connection (a first visit hands it over, `src/app/offline-files.ts`),
  and takes it along to the next version of the site (measured from a build before the mend to a build with it).
  `e2e/offline-fonts.spec.ts` holds the first of the two to what it is: the letter whole, from a font of the device, and the file asked for in vain.
  Naming the file in the group would have every visitor's worker download 17 kB more,
  and would change what that spec takes the group to be (the fonts of the first screen and of the first card, no more and no fewer);
  that is the site owner's to decide,
  and the test's message says what to turn round then.
  Tried on a copy of the build whose list names the file: that worker draws the letter in Jost.
  **What it does not mend**: a letter and a mark that Unicode has no single character for, which is how some Ukrainian names are printed with their stress (`а` and U+0301).
  No file can hold such a letter whole, so Jost draws the stress after its letter, as it drew the bar; Open Sans and Pangolin place it.
  That needs a file of Jost that places marks, which is a changed font.
  And a letter that no file of Jost holds (`ǖ`, `ȳ`) is no longer drawn by Jost in parts, with its bar on the next letter: a browser takes it whole from a font of the device.
  The site's texts hold none.
  `test/fonts.test.mjs` holds the two ranges and the rule (no face of Jost can draw in parts a letter that another face of Jost has whole),
  and `e2e/marks-over-letters.spec.ts` measures where a browser draws the marks.
  **A mark added to a range of Jost needs that rule and that spec green**, and so does a new file of Jost.
- **The files come from npm packages** (`@fontsource-variable/jost`, `@fontsource-variable/open-sans`, `@fontsource/pangolin`, `material-icons`),
  copied into the repository rather than depended on,
  like the fonts that were already here.
  The README in that folder has, for every file, the designer, licence, package, version, the file's name in the package and its SHA-256, and the commands that reproduce all of them.
  Jost and Pangolin are the packages' files unchanged; nine of those eleven are files the site's pages asked Google for, and those nine are byte for byte what Google served.
  **Open Sans is not a package file**:
  the site sets it at width 75,
  the package has the whole width axis in one file,
  and Google serves a fixed instance,
  so the twenty files here are instances cut with `fonttools varLib.instancer` (`wdth=75 wght=400`).
  For the four of them the site's pages asked Google for, the outlines, metrics, character maps and hinting are byte for byte Google's.
- **The icon font holds only the icons the site uses.**
  `material-icons.woff2` is not the package's file either.
  The package's file has 2,189 icons in 128,352 bytes,
  which was 40% of the font bytes of a first visit;
  [scripts/fonts/subset-material-icons.py](scripts/fonts/subset-material-icons.py) cuts it down to the icons named in `src/assets/fonts/material-icons.list`,
  with their outlines and metrics copied as they are,
  so each is drawn exactly as before.
  A `<mat-icon>` names its icon in text and the font turns the name into the glyph,
  so **an icon that is not in the file does not fail loudly:
  the visitor sees letters and gaps where the icon should be.**
  To add an icon,
  add its name to the list and run the script on the package's file (the two commands are in that folder's README);
  it writes the font,
  and the font's SHA-256 and icon names into the README.
  `test/icon-font.test.mjs` fails when a template asks for a name that is not in the list,
  or takes the name at run time (which no check can follow: write each name in the template),
  when a listed icon is no longer used,
  and when the file does not hold exactly the list.
  It reads the text of a `<mat-icon>` (one that closes itself too),
  its `fontIcon`,
  and an element with a plain `class="material-icons"`;
  the font reached any other way (the class put on at run time, the family named in a style or in a stylesheet other than `_fonts.scss`) is reported as it stands.
  It cannot see a stylesheet giving an icon's element a `content`,
  a class name put together in code,
  or an icon a library draws in a template of its own:
  Angular Material's stepper does,
  and its icons would have to go into the list by hand.
  The font's address does not change with its content,
  so after a deploy that adds an icon a browser without the service worker can show the name in letters for up to the ten minutes Pages lets it keep the old file;
  the service worker fetches a changed file again.
  An `svgIcon` (the external-link arrow) is a picture of its own and has nothing to do with the font.
  The font is under the Apache License 2.0, which asks that a changed file says so: the README says it, and the file says it in its own name table, because the file is served without the README.
  `scripts/requirements.txt` pins fontTools and brotli so that the same list gives the same bytes; the script refuses other versions.
- **`test/fonts.test.mjs` holds all of that in place**:
  a font file without a README row,
  a row whose SHA-256 does not match,
  a subset gone missing,
  a `unicode-range` that differs from Google's by one code point (its `RANGES` holds a count and a hash per subset),
  a `@font-face` or stylesheet on another host anywhere in `src`,
  a letter of one of the site's languages without a glyph,
  or a `first-screen-fonts` group that names a file no `@font-face` declares each fail `npm run test:data`.
  A gap would be pinned in its `NO_GLYPH`, not hidden; there is none now (Jost's own files have no `Є І Ї є і ї`, and the two `ukrainian` files supply them).
- **A returning visitor without a connection.**
  Google's files used to survive in the browser's own cache for a year; the site's own files get ten minutes from GitHub Pages, so the service worker has to hold them, and two things see to that.
  (1) `ngsw-config.json` has a `first-screen-fonts` group,
  `prefetch`,
  placed before the lazy `/media/**` group,
  naming the seven fonts the first screen of the English home page loads (193 kB) and the one a card's dialog adds,
  Jost italic (31 kB).
  The worker fetches those itself with every version of the site.
  That is what a visitor who already has the worker needs:
  the first visit after a deploy still runs the old version while the worker downloads the new one,
  and the worker downloads only what its `prefetch` groups name,
  so without the group the next visit,
  if it was offline,
  had the new stylesheet and none of the fonts it asks for.
  A new visitor's browser already has the first seven in its cache when the worker installs, so those cost them nothing (measured: seven font files at the server, as without the group).
  The eighth is a download the worker adds to a first visit, so that a card opened without a connection has its notes in the site's face and not in the device's.
  `e2e/offline-fonts.spec.ts` fails if the first screen or the first card's dialog starts to load a font the group lacks, or the group names one they no longer load.
  It also holds what a page shows of a letter whose file the group does not name: Jost's long vowels are such letters (see "What it costs" above).
  (2) Every other font (the other italics, the subsets another language uses) is in the lazy group,
  which keeps a file only once a request for it has passed through the worker,
  and a first visit loads its fonts before the worker exists.
  So [src/app/offline-files.ts](src/app/offline-files.ts) asks for the loaded files again when the worker takes control (`controllerchange`),
  which costs no download:
  the answers come from the browser's cache and the worker keeps them.
  It collects them with a `PerformanceObserver`, not `performance.getEntriesByType('resource')`, because that list stops at 250 entries.
  The pictures are kept in the same two ways (see the next section).
  Putting every font in the `prefetch` group instead would have every visitor download every subset: 722 kB of fonts, where a first visit to the English home page uses 193 kB.
  What is left open: a visitor who already has the worker and reads the site in another language gets that language's subsets only on the first online visit that runs the new version.
- **The licence texts are served with the fonts.**
  The Open Font License and the Apache License both ask that a copy of the licence goes wherever the font goes,
  and a visitor's browser is such a place,
  so `angular.json` copies `src/assets/fonts/*.txt` to `assets/fonts/` in the build (59 kB, ten texts).
  Twelve families and ten texts: Cardenio Modern is CC BY 4.0, which asks for the credit and for the licence's text or its address, and the font file carries the credit and the address.
  Three of the twelve are the files of signs that come with the part about the bird (`bird-side-signs-a`, `-b` and `-c`), made from two fonts, each with its own text.
  The font of the languages' names has a text of its own, which names every family a glyph of it came from (next section).
  Nothing on the page links to them; that would be a design decision.
  [tools/card-pages/font-licences.test.mjs](tools/card-pages/font-licences.test.mjs),
  part of `npm run test:pages`,
  checks on the build that every font file it serves has a row in the folder's README,
  that each family's text is there byte for byte,
  and that `assets/fonts/` holds nothing else.
  Every `.txt` in that folder is served, which is why the icon list beside the icon font is `material-icons.list`.
- **Adding or updating a font**: put the file in `src/assets/fonts` with its licence text, add its README row (with its SHA-256, which the test compares with the file), and declare it in `_fonts.scss`.
  Never point a stylesheet at another host, and never let a script fetch font files from one; take them from a package.

### A script that the text families do not hold has a font of its own

Jost, Open Sans and Pangolin hold, between them, Latin, Cyrillic and Greek letters.
Text in any other script was left to whatever font the visitor's device has: another font on every device, and on some none.
A language in such a script has a family of its own, taken from an npm package like the other fonts, **and a page asks for the family's file only when the page is in that language**.
Japanese is the first: Noto Sans JP, from `@fontsource-variable/noto-sans-jp` 5.3.2, under the Open Font License.
[src/assets/fonts/README.md](src/assets/fonts/README.md), "The fonts of other scripts", has the package, the commands and the fields of the record.

- **The record is `scripts/fonts/script-faces.json`**,
  one entry a family:
  its name,
  the codes of its languages,
  its file,
  its package,
  whether it is cut,
  its `unicode-range`,
  and for a family that is cut the letters that are typed.
  The two scripts that make the files read it, and `test/fonts.test.mjs` holds `src/_fonts.scss` and the files to it.
- **A family of Japanese, Chinese or Korean is cut to its language's own texts.**
  Such a family has tens of thousands of characters, and its package serves it in parts: Noto Sans JP in 124 files, of which the characters of the site's file touch 45, 1,029,984 bytes.
  `scripts/fonts/script-subset.py` makes one file of them:
  every character above U+007F of the language's file,
  of its species links' file and of its name that lies in the family's range,
  each glyph taken from the part that has it.
  **Beside the texts' characters the file holds the letters a visitor types,
  whole** (`typed` in the record):
  for Japanese every hiragana,
  every katakana and the mark of a long vowel,
  whether a text of the site has them or not.
  A text box of a page in Japanese is set in the family, by Material's list, and so is what the page says back of a search ("No card matches …", "Not used: …").
  A Japanese word is typed in kana before it is turned into anything else.
  With the texts' characters alone the file had 52 of the 86 hiragana and 76 of the 90 katakana,
  and one typed word was drawn by two fonts:
  the family's for the letters the texts have and the device's for the others.
  **A typed kanji that no text of the site has is still the device's**, beside letters of the family: nobody can list the kanji a visitor will type.
  On 11 December 2026 the file was 458 characters, 410 of the texts and 48 more that are typed, in 106,336 bytes.
  No outline is drawn or changed: the script compares every glyph it wrote with the package's at three weights and stops when one is more than a unit away.
  The weight axis is limited to 400 to 700, the weights the site sets text in; a text at weight 300 is drawn at 400.
  Of the layout tables the file keeps the kerning and the half widths of punctuation marks that stand side by side,
  as the part with the most characters has them (for Japanese the part with nearly all the kana),
  and nothing for text that is set downwards.
  A part of the package has the kerning of its own characters only, so the pairs between the characters of two parts are in no file of the package either.
  Run again, the script gives the same file byte for byte, and `--check` says whether the file of the repository is the one it makes.
  It needs the package, unpacked by hand, and makes no request; no test and no build runs it.
- **The gate is in `test/fonts.test.mjs`**: every character of every language's texts has to have a glyph in a font the site serves for that language.
  A Japanese text with a character that the file lacks fails there, with the character, the file its text is in and the command to run.
  So does a letter that the record says is typed.
  **The file is made again only then.**
  A text that loses a character leaves it in the file until the file is next made,
  which the test says in a remark and does not fail on,
  so "no more than the texts' characters and the typed letters" is held by `script-subset.py --check` alone,
  where the package is.
  A language in a script that no family of the record is for fails on every letter, with where the recipe is.
- **One file, two family names.**
  `Noto Sans JP` is the file at the weight its text asks for.
  `Noto Sans JP Bold` is the same file at weight 700 whatever its text asks for:
  a card's name and a heading stand in a title face,
  Cardenio Modern or Amatic SC,
  which is bold in the letters it has and is set at weight 400.
  Each has an italic rule that names the same file, so that a Japanese text inside italics (a flavour text, a note) is drawn upright; without it a browser slants the upright letters itself.
  The four rules ask for the file once (measured in Chromium, with the browser's cache and without).
  The rules name the family on the visitor's device first, `local('Noto Sans JP')`, so that a device that has it downloads nothing.
  That was tried with a stand-in and on no real device: two static files of the family, one of each of the two names, under a fontconfig file of the test run's own (`FONTCONFIG_FILE`).
  Chromium finds them, a page in Japanese then asks for no file of the script's, and `e2e/script-fonts.spec.ts` passes both ways.
  **A device's copy has the weights it has**:
  with a copy of one weight,
  a Japanese text at weight 500 to 700 inside running text is drawn no heavier than at 400,
  where the site's file has those weights;
  a name is drawn by the device's bold face.
- **`:lang()` ties the family to its language, through two custom properties.**
  `:lang(ja)` sets `--script-face` and `--script-name-face` to the two names.
  **Every list of families of a stylesheet that ends in a generic family names one of the two before it**:
  `Jost, var(--script-face, sans-serif), sans-serif`,
  and `CardenioModernBold, AmaticSCBold, var(--script-name-face, sans-serif), sans-serif` where the list names a title face.
  Where no rule sets the property the list ends in the generic family twice, which is the list it was.
  Material's own list (`$wingsearch-typography` in `styles.scss`) has the property too, so a Japanese word of a dialog or a label is the family's.
  A letter is drawn by the first family of a list that has it, and the script's family stands after the site's own with a `unicode-range` of its script alone, so a Latin letter never reaches it.
  `test/fonts.test.mjs` fails on a list without the property, with the line and what to write.
  Left as they are:
  a list of generic families alone,
  which asks for a font of the device on purpose (`system-ui, sans-serif`, for the cross of a card's page and the sign of a page that waits),
  and the part about the bird,
  which says that it is English and whose style sheet is taken in (`STACKS_LEFT` in the test).
  Not left: the mark of a part whose texts are shown in a language, whose box holds the site's own words and names the property as the site's two other notes do (see "The part's texts in a language").
  **A list that ends in no generic family is read as well**: after its last family a browser goes on to a font of the device all the same.
  The test names each such list of a stylesheet with why no text in another script is drawn by it (`NO_GENERIC_LEFT`:
  the icon font's class,
  the three lists of a scientific name,
  and the chip of a chosen bonus card,
  whose label Material's list sets),
  and fails on a new one.
  It does not see such a list in a template or in code, or one that is written as the value of a variable or of a custom property.
- **Angular writes the property's name in a component's stylesheet with a place for a namespace** (`--%NS%script-face`), and fills the place in when the page runs.
  The namespace is empty unless the app provides `provideCssVarNamespacing()` of `@angular/platform-browser`, which it does not (read in the two packages, Angular 22).
  **With it every component's list would name another property than the one `:lang()` sets in `src/_fonts.scss`**,
  which is no component's stylesheet,
  and a page in Japanese would be the device's font again in every component;
  the drawing tests of `e2e/script-fonts.spec.ts` fail then.
- **The property is read where a list is declared, not where a text stands.**
  A custom property is inherited, and so is a list of families, but the list is inherited as it was worked out where it was declared.
  So an element marked `lang="ja"` inside an English page is not set in the script's family unless a rule of its own names the property.
  That is on purpose: such an element is a language's name, and a name must not fetch a script's font.
- **The languages' names have a font of their own**, `site-language-names.woff2`, made by `scripts/fonts/language-names.py`.
  The picker lists every language by its own name, and a first visit can be offered a language in a sentence of that language, both on a page in another language.
  The font holds the characters of every `name` and every `offer` of `i18n/languages.json` that lie in the range of the language's family,
  each glyph that family's at weight 400:
  today the three characters of 日本語,
  in 1,128 bytes.
  Its rule has a `unicode-range` of exactly those characters,
  so no page asks for it but one that shows such a name:
  the open picker,
  the picker's button of a page in Japanese,
  which stands among the filters and is laid out while they are closed,
  and the line that offers such a language.
  The picker's rows, its button and that line name the font in lists of their own and never the two properties; the data test holds them to it.
  Its weight is 400; a row of the picker that is set heavier is made bold by the browser.
  Its licence text names every family a glyph came from with its copyright notice, as the font's own name table does.
- **Loading.**
  An English visit asks for the font files it asked for before, on the list and on a card's page, at both sizes; `e2e/script-fonts.spec.ts` holds it to the list of names and not to a count.
  A page in Japanese asks for two files more than before: the script's, 106,336 bytes, and the font of the names, for the name on the picker's button.
  **The file is in no list that the service worker fetches ahead**,
  or every visitor's worker would download it:
  it is a file of the lazy group,
  handed to the worker by the page that loaded it (see "What the service worker keeps for a visit without a connection").
  So a visitor who has read the site in Japanese with a connection has the font without one,
  and a visitor whose worker has never seen a Japanese page with a connection gets the device's font,
  as before.
  The font of the names is left to the visit in the same way.
- **What a Japanese page looks like with it** was looked at in the tests' browser alone:
  a name and a heading are bold where the device's font drew them at its one weight,
  and the texts are Noto Sans JP's letters.
  The cards fit their texts as before (`FitTextDirective`), now to the widths of the site's own font and no longer to the device's.
  **The Latin letters of the words set in Material's list of families are still the device's**:
  no file of the site serves Roboto,
  as before (see "Putting the Material 9 look back on the MDC components").
- **A symbol in a Japanese sentence keeps its mark.**
  `IconizePipe` ties a symbol to the mark that follows it, so that no line begins with a full stop.
  Its list has the marks of a Japanese or Chinese sentence as well: `、 。 ， ： ； ！ ？ ） 」 』`.
- **A new script's first language** adds,
  in this order:
  one `npm pack` of the family's package,
  unpacked by hand;
  an entry in `scripts/fonts/script-faces.json`;
  a row for the file and a row for the package in the fonts' README;
  the package's licence text in `src/assets/fonts`;
  one run of `scripts/fonts/script-subset.py`,
  which writes the file and its SHA-256;
  the family's face,
  four rules,
  and one `:lang()` rule in the second part of `src/_fonts.scss`;
  and one run of `scripts/fonts/language-names.py`,
  which makes the font of the names again and prints the `unicode-range` for its rule.
  A second language of a script that has a family adds its code to the entry and to the `:lang()` rule, and for a family that is cut one run of the script.
  `npm run test:data` says what is missing at each step:
  a character without a glyph,
  a family that is not declared as the record says or is tied to no language,
  a list of families without the property,
  a file without its row or its licence text,
  a script's font in a list the worker fetches ahead,
  and more than 5 MB of font files in the tree.
  **A family of a script that joins or stacks its letters is not cut** (`"cut": false`): it is the package's one file for the script, with its layout tables.
  **Thai and Devanagari need their line heights measured in the change that brings them**:
  they stack marks over and under their letters,
  a line of them is taller than a line of Latin letters of the same size,
  and the cards' texts are fitted to boxes of a fixed height.
  Nothing here has measured them.

### What the service worker keeps for a visit without a connection

The site is an installable app and players use it at a table.
`ngsw-config.json` has the worker fetch the page,
its scripts and its styles by itself (`app`),
and puts everything under `assets/` and `media/` in a `lazy` group:
a file there is kept only once a request for it has passed through the worker.
A first visit loads everything before the worker exists, so after one visit the worker had not one picture.
A visitor who came back without a connection got the cards with every symbol, every icon of the filter panel and the background as broken pictures: 116 failed requests on the home page.
A second visit with a connection cured the first screen and nothing else:
a card's dialog still asked in vain for two pictures and its italic font,
and the cards further down the list had broken symbols.
**For ten minutes after a visit none of this shows**, because that is how long GitHub Pages lets the browser's own cache answer; look at it with that cache emptied.

Two things keep the pictures now, the same two as for the fonts:

- **The worker fetches the pictures any screen of cards is drawn with by itself**: the `first-screen-pictures` group, `prefetch`, placed before the lazy group.
  It holds every symbol under `assets/icons/` that something draws (food, nests, habitats, points, the expansion marks),
  the two card backs the filter panel shows,
  the footer's picture in both sizes,
  and the stylesheets' pictures in `media/` (the page and footer backgrounds, the five power colours):
  115 files,
  769 kB,
  on the build that first had the group.
  A first visit downloads few of them,
  because the page has just loaded most and the worker's requests are answered from the browser's cache:
  measured at the server,
  the worker's own requests went from 58 kB to 189 kB at 1280×800 and to 161 kB at 390×844 (21 pictures the first visit had not loaded, and the dialog's font).
  A visitor who already has the worker gets the list with the next version,
  and their next visit,
  if it is without a connection,
  has every symbol;
  that is what the list is for,
  and why the hand-over below is not enough.
- **Not in the list, on purpose.**
  The birds' own pictures (`assets/cards/birds*/`, one per card, 1.1 MB in the regular art alone),
  the link-preview pictures,
  the card pages and the card data:
  a visitor keeps the birds their own visits have shown.
  The files of the bird side (`assets/bird-side/`, `assets/data/bird-side/`):
  some birds have them,
  the worker keeps them as a data group of their own,
  and a visitor keeps those of the pages they have read.
  The files of the maps of recorded sightings (`assets/data/bird-sightings/`): a data group of their own as well, with room for every bird's file and the list.
  A language's texts of the part about the bird (`assets/data/bird-texts/`): a data group of their own too, and a visitor keeps those of the pages they have read in the language.
  The icons of the installed app (`assets/icons/pwa/`):
  no page draws them,
  a phone asks for them when the site is installed,
  and a browser that can offer the install asks for one of them on a visit (see "The icons of the installed app").
  And seven symbols that are in the folder and that nothing draws, which are the `!` lines of the group.
- **What the page has loaded is handed to the worker**:
  [src/app/offline-files.ts](src/app/offline-files.ts) asks again for every file under `assets/` and `media/` that the page loaded before the worker took control.
  That is how the worker comes by the birds of the cards on screen and the language file of a visitor who reads the site in another language.
  It costs no download, and only works while the page is open and the browser's cache still has the files, which is why the symbols are not left to it.
  A file that is still arriving when the worker takes control is asked for again once it has arrived:
  the page asked for it before the worker was there,
  and the browser reports a file only when it is complete,
  so the page goes on listening and tells such a file by when its request started.
  Before that,
  a visit whose pictures took longer than the worker to arrive left them out:
  with a local server that held each answer back 60 ms,
  8 to 16 of the first screen's 18 birds,
  in ten visits of ten.

What a visitor without a connection sees where something is missing:
a card whose bird was never shown is drawn without its bird and with nothing in its place,
because the bird is a background of the card and not an `<img>`.
The links to eBird and Wikipedia under an opened card are not drawn unless a card was opened with a connection before (their list,
`assets/data/species/<language>.json`,
is fetched on first use,
and they lead to other sites).
No map of recorded sightings is drawn either unless a card's page was opened with a connection before:
the list of the birds that have one is fetched when the first card's page of a visit opens,
and the worker keeps it from then on.
**Every visitor's worker keeps the plate of a bird's page as the page is read** (see "A bird's page"):
the file of credits and the file of boxes once a page with a plate has asked for them,
and a plate's picture once its place has come into view.
So without a connection the page of a bird that has a plate is one of three pages.
Where the worker has neither file, the two requests fail at once, the place is given up before the page is shown, and the page is the page of a bird without a plate.
Where it has the files and the bird's picture, the page is what it is with a connection.
Where it has the files and not the picture,
the plate's frame stands empty over the plate's whole credit:
the worker answers the picture with 504 (a screen that is given the larger picture asks for that first, gives it up and asks for the card's),
the `<img>` stays in the frame without a picture,
and nothing is drawn in its place.
On a phone 390px wide that is an empty frame of 358 by 545px for the Alpine Swift, and at 1280px one of 270 by 411px.
It is left as it is,
as a place of the "Fan art" part whose picture did not arrive keeps its credit;
whether the place should be given up then is for the site's owner to rule,
and giving it up would move the page in sight from 1200px,
as a file of credits that fails late does.
**Which visitor meets the empty frame follows the display.**
A visitor who has chosen nothing is shown the plates on the cards of the list,
and the picture a card is painted with is the file the page's plate is drawn from on a screen with one device pixel,
and the file it falls back on where the larger picture does not arrive.
The page hands the worker the pictures of the cards it has loaded, and the worker keeps a plate in its group of data as it keeps a silhouette in its lazy group.
So for that visitor the plate of every bird whose card a visit with a connection was near is drawn on the bird's page without a connection,
from the card's picture,
with its credit,
once a visit has asked for the two files;
on a screen with more device pixels the larger picture is asked for first,
in vain.
The frame is empty only for a bird whose card no such visit was near: a card further down the list, or one that a search without a connection brings up.
A visitor who chose the silhouettes or Robbie's birds has the picture only of a page that was read down to its plate, and meets the empty frame on every other.
`/card/<id>` opens as it does with a connection: the worker answers the address from its `index.html`.
So does `/birdle`, and the puzzle is played to its end: its code is one of the scripts the worker fetches by itself.
The picture of a bird beside a guess is an `<img>`, which hides itself when it does not arrive (`pictureLost` in the row).
The reveal's card is a card of the list: its symbols are among those the worker fetches by itself, and without its bird's picture it is drawn without the bird, with nothing in its place.

[test/offline-pictures.test.mjs](test/offline-pictures.test.mjs) holds the list to the source.
It reads every address of a picture that a template,
a component or a stylesheet writes;
where part of the address is filled in when the page runs (`{{habitat}}`, `${this.card.Set}`, the `$1` of `IconizePipe`),
the picture can be any file the rest of the address fits,
and all of those must be in the list.
An address that is put together from pieces when the page runs (`'assets/cards/' + name + '.webp'`, or `url($picture)` in a stylesheet) cannot be followed,
so the test fails on it:
**write a picture's address as one string**,
with `{{ }}` or `${ }` for the part that changes.
What the test cannot see:
an address none of whose pieces names `assets/`,
an address that arrives in data when the page runs (the card data holds none),
and a picture a library draws from a template or a stylesheet of its own.
So:

- **A new symbol in `assets/icons/` needs nothing until the list reaches its cap**: the group takes the folder whole.
  A symbol that is put there and that nothing draws fails the test until it has a `!` line, so that nobody downloads it.
  A symbol counts as drawn when its name is written where the page gets names from, a word in quotes in a component among them.
  `src/app/store/view-address.ts` is left out of that search (`WORDS_OF_THE_ADDRESS` in the test):
  its words are parameters of the address,
  and two of them,
  `fanart` and `promo`,
  are also the file names of symbols that nothing draws.
  The test fails if that file ever writes a picture's address.
  The cap is `MOST_BYTES` in the test,
  800,000 bytes,
  and it is there to be noticed:
  the list was 768,777 bytes when it was written,
  which left room for one more expansion's two symbols at the Americas' sizes (28 kB) and not for two,
  and it is 789,895 bytes since the cards' symbols are drawn exactly,
  all but the five nests,
  which leaves 10,105 bytes:
  less than one more expansion's two symbols need at those sizes,
  and room for the smaller of the two (6 kB) alone.
  A symbol that is drawn cannot be left out of the list, so past the cap either raise it on purpose or move a large picture that is not a symbol (the footer's) to `LEFT_TO_THE_VISIT`.
- **A picture anywhere else** (a new background in a stylesheet, an `<img>` in a template) fails the test until it has a line in the group, or an entry in the test's `LEFT_TO_THE_VISIT` with the reason.
  The list's size is capped because the worker of every visitor fetches the whole list: what the page has just loaded is answered by the browser's cache, and the rest is a download.
  For a visitor whose worker did not have the list yet that was 21 pictures (100 kB at 1280×800, 73 kB at 390×844); at worst it is all of it.
  A later version costs nothing for a picture that has not changed: the worker copies it from its store of the version before.
- A line of the group that fits no file fails too; Angular's builder would drop it without a word.

[e2e/offline-pictures.spec.ts](e2e/offline-pictures.spec.ts) loads the built site without a connection (see [e2e/README.md](e2e/README.md)).
Three things to know when measuring any of this by hand:
Playwright's request routing (`context.route`, which every test here uses) switches the browser's HTTP cache off,
so the tests show what the worker has and never what a visit costs;
the cost needs a server that answers as Pages does (`Cache-Control: max-age=600`, `ETag`),
counted at the server;
and the worker treats `127.0.0.1` and `localhost` as local addresses and fetches its lists at once,
where on the live host it first waits until it has been idle for five seconds.
A visit that ends before that leaves the worker without the page itself (its `app` group waits the same way, and did before the pictures were listed), and then nothing loads without a connection.
A name such as `wingsearch.localhost` is not local to the worker and is still a secure context to Chromium,
which is how the live order was tried:
the same requests and bytes,
the lists complete about six seconds after the cards were on screen.

What is left open: the birds of cards a visitor has not seen yet; in Safari none of it was measured.

### The Fan Art Pack

Not to be confused with the asset packs below.
The Fan Art Pack is a product Stonemaier sells: 255 alternate-art cards, one per bird, for birds of the base game, European, Oceania and Asia.
`wingspan-card-list.xlsx` records it on the regular bird's row (`Fan Art Pack?`, `Fan Art flavor text`, `Fan art beak direction`), so it ships in `master.json` and there is no separate card.
Helpers are in [src/app/store/fan-art.ts](src/app/store/fan-art.ts).

- **The filter is hidden.**
  `FAN_ART_FILTER` in [src/app/store/fan-art-filter.ts](src/app/store/fan-art-filter.ts) is `false` since 5 December 2026.
  The site has no picture of any Fan Art card, so a visitor who pressed the switch to see fan art saw the list get shorter and nothing else.
  The flag stands in front of the filter's four doors,
  and each asks it through `fanArtFilter()`:
  the switch in the panel (`hasFanArtFilter`, an `@if` around it: no row, no room, no Tab stop and no word for a screen reader),
  the address,
  the sentence search (the phrase is not in the vocabulary, in English or as a translator wrote the label),
  and the reducer (a query with `fanArt: true` is not narrowed).
  **Set it to `true` and the filter is back as it was; nothing else has to change.**
  The switch is then the one filter of the panel that the count without cookies has no name for:
  a build that shows it counts nothing for it,
  and giving it a name is a change of its own (see "The count without cookies").
  It is not a setting: no address, cookie, stored value or typed word changes it, and `test/fan-art-filter.test.mjs` holds the file to reading nothing.
  - **An address is the one place a visitor can have the filter saved**: a link, a bookmark, a tab the browser restores, an entry of the history.
    The site stores no query (its cookies are the language, the picture pack and the sets, and the daily puzzle keeps its results in `localStorage`).
    `fanart` is still one of `VIEW_PARAMS`,
    so such an address is read as the same view without the filter (`fromParams`),
    and the write that follows every navigation puts it right where it stands,
    without a new entry:
    `?find=heron&fanart=on` becomes `?find=heron`,
    on a card's address too,
    and after Back or Forward to an entry made while the switch was there.
    The parameter still counts as something the address says, so the filter alone (`?fanart=on`) opens with every set on, as any address that says anything does.
    `toParams` writes a view that asks for the filter as the view without it.
  - **`fan art` typed into the search box is two words.**
    No card has both and no name is close, so the list is empty, as for any such words, and no chip says a filter was understood.
    In a sentence that has a filter to stand on the words are searched like any others: `wetland fan art` is the five wetland birds with `art` in a name, and `fan` is named as not used.
  - **Tests follow the flag in two ways.**
    A Karma spec sets the state it is about with `tryFanArtFilter()`, which nothing but a spec calls.
    A browser test imports the constant and runs the tests of the state the build has;
    the tests of the other state are skipped,
    so the browser tests of the filter shown run only on a build made with the flag set,
    which CI does not make.
  - **In the panel** the switch's row goes, and what follows the promo packs is the "Bird display" field, with Reset after it (see "Asset packs").
    Until the field was in the panel for every search text,
    nothing took the row's place:
    from 461px the open panel was 42px shorter without the switch and Reset stood 42px further up,
    and up to 460px Reset went up beside the promo packs wherever it fitted there.
    With the field,
    from 461px the field stands under the promo packs and Reset under the field,
    and the nest symbols and the four sliders,
    which share the left-hand column's height,
    stand further apart for it (at 1280x800 each slider 16.6px further from what is above it than while the field was hidden).
    The promo packs stand 8px nearer to the Expansions list there than with the switch drawn: the room under their marks is then taken from their row's own margin (see "The rows of filter buttons").
    Up to 460px the right-hand column is a row that wraps:
    up to 435px the field starts the line that Reset ends,
    and from 436 to 460px the field fits beside the promo packs and Reset is alone on the line under it.
    `margin-left: auto` keeps Reset at the right end of whichever line it is on, because a lone item of that row stands at the left.
    Reset stood there at some widths while the switch was drawn:
    from 454 to 460px,
    alone under the line of the packs and the switch,
    and up to 417px,
    alone under the switch and the "Bird display" field,
    which was then drawn only for one search text.
    At those widths it now ends its line like everywhere else, which at 454 to 460px is 307 to 313px further right.
    The widths were read in the test browser at every pixel from 320 to 470px and follow the fonts.
    Those with the switch drawn were read while the language select stood in the panel's right-hand column.
    The language picker's button stands there now and is as wide as the name of the language in use,
    so those widths follow the language as well,
    and they were not read again;
    the two of the field without the switch were read again with the button there,
    in English,
    and were 451 and 452px while the select stood there;
    `e2e/fan-art-filter.spec.ts` holds the rule,
    Reset at the right end of its line up to 460px,
    and not the widths.
  - **What the flag does not hide**:
    the card data's three columns and `fan-art.ts`,
    the strings and their rows in the language files and the workbooks,
    the switch's icon in the icon font,
    `displayedStats.fanArtCards`,
    which nothing shows meanwhile,
    and the line of a bird's page about the beak of the pack's card (below),
    which says something about the card and filters nothing.
- The filter (`query.fanArt`) narrows to those birds and is a bird property like the nest: bonus cards pass, hummingbirds do not.
  Unlike the sets it is **not** kept in a cookie, because it narrows rather than describing a collection, and Reset clears it.
  `displayedStats.fanArtCards` is the count on its toggle.
- A bird's page shows both beak directions where they score differently: 39 birds, judged by left/right the way the beak filter reads a card, so the Great Crested Grebe's `LL` → `L` does not count.
  The line stands with the card's facts, under the fold (see "A bird's page").
  **The page shows nothing else of the pack's card.**
  Until 6 December 2026 its "Fan art" part had a small heading "Fan Art Pack" with the card's flavour text under it,
  which on most cards is the credit of the card's artist,
  and the site has no picture of any card of the pack.
  On 245 birds the part was that heading, that credit and no picture, and it did not say that the bird has no fan art (reported by the site's owner, 6 Dec 2026).
  The flavour text is still in the card data, and nothing shows it.
  **Wherever the pack's credit is shown again, the pack's picture is shown with it.**
- The beak filter keeps reading the regular card's `Beak direction` whether the Fan Art filter is on or not.
  A player may own the Fan Art card and still be holding the regular one; the detail says which way each faces.
- The flavour text exists in English only.
  The i18n workbooks have no column for it.
- `OnPush` is Angular 22's default,
  so the detail dialog's derived values are getters over `data.card`:
  `DisplayComponent` reuses an open dialog by replacing `data`,
  and anything computed once in `ngOnInit` would describe the previous bird.

### The Fan art part of a bird's page

Every bird's and every hummingbird's page has one part headed "Fan art",
after the rulings and before the plate and,
on the birds that have it,
the part about the bird itself:
`app-fan-art`,
in [src/app/fan-art/](src/app/fan-art/).
A bonus card's dialog has none.
It holds the pictures the site has of the bird,
in this order,
each with its credit under it:
Robbie's drawing with the credit the pack's note gives him;
and the pictures players sent (see "Bird art sent by players"),
each with its sender's name,
its licence (or, where the artist gave the site a permission and no licence, the sentence that says so) and "adapted to fit the card",
the oldest first.
A bird the site has no picture of gets "No fan art for this bird yet."
Last, always, comes the link "Submit your art" and one line under it about what sending a picture takes.

- **Nothing in the part stands under no picture: no heading, no credit, no note.**
  The part is its heading, then the pictures or the sentence that there are none, then the link and its note, and nothing else has a place in it.
  It used to end with a block about the publisher's Fan Art Pack, a small heading and the pack card's flavour text, and the site has no picture of the pack's cards.
  On a bird without a picture the part was then its heading,
  "Fan Art Pack",
  the name of an artist and the link,
  and read as a part whose picture had not loaded (reported by the site's owner, 6 Dec 2026).
  The block is gone, and the beak of the pack's card, which it also told, is with the card's facts (see "A bird's page").
  **Whatever is added to the part has a picture over it, or is not added.**
  [src/app/fan-art/part-rule.ts](src/app/fan-art/part-rule.ts) is the rule as a function of the part as it is drawn (`partFaults`):
  it names every element of the part that is none of those things,
  a credit that is not under a picture's place,
  a place without a picture,
  a part without a picture that does not say so,
  and a sentence that the link does not follow.
  **The heading,
  the sentence,
  the link and the note are the four lines that stand without a picture,
  so each is held to its own words**:
  the rule names anything that is put into one of them and a line that says something else,
  because a credit written into the note,
  or in the place of its words,
  is a credit under no picture all the same.
  **The part is everything its element draws,
  and its lines are in one section of it**:
  the rule is handed the part's element,
  `app-fan-art`,
  and names what stands in it beside that section too,
  before it,
  after it or around it:
  an element that says anything,
  words written straight into the part,
  and a second section.
  While it read the section alone, a credit written into the part's template after the section passed on every card.
  The tests hand the rule the words (in the browser test of every card, in the language of the page), and the pages written at build time are held to the same lines letter for letter, the note once.
  The app does not use it.
  `fan-art.spec.ts` draws the part of every bird and hummingbird card and reads it with the rule,
  `e2e/every-card.spec.ts` reads the part of every card's page with it in a browser,
  and `tools/card-pages/fan-art.test.mjs` holds the pages written at build time to the same,
  in their own text.
  **A place whose picture did not arrive keeps its credit** (below), and the rule names such a place as a fault.
  The tests that read every bird draw every picture from a file the site has, so they meet no such place; the picture that does not arrive has a spec and a browser test of its own.
  **No test of the part takes a named bird for one without a player's picture**:
  a test that goes by the players' file of the repository or of a build finds its birds by what the site has of them,
  and says so where the site has no bird of a kind,
  so that a player's picture of any bird can be taken in by one green commit.
  A test that names a bird hands the part a players' file of its own, or holds what a player's picture of that bird does not change.
  **The sentence is said wherever the part has no picture to show**,
  also while the players' file has not answered and when it could not be fetched:
  the part does not know then whether a player has sent a picture of the bird,
  and says what the site has.
  It used to say nothing then, which left the heading over the link alone.
  When the file then comes with a picture of the bird, the picture takes the sentence's place.

- **It does not follow "Bird display".**
  That choice is about the cards, and the card at the top of the page still follows it.
  The part asks for no pack: `fanArtPictures(id, art)` in `fan-art.ts` is the one place that says which pictures a card has there, and nothing in the folder reads `assetPack`.
  So a bird's page asks for `assets/cards/birds-robbie/<id>.webp` for a visitor who never chose that pack, when the picture's place comes near the screen.
  A pack that only a local build has is not shown in the part.
- **The link is the site's issue form with the bird filled in** (`submitArtUrl` in `fan-art-words.ts`):
  `https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml&title=Bird%20art%3A%20<name>&bird=<name>&card=<id>`.
  GitHub fills a field of a form in from the parameter that has the field's id, so `bird` and `card` are the ids of two fields of `.github/ISSUE_TEMPLATE/bird-art.yml`.
  `test/fan-art-section.test.mjs` holds the link to that file: its name, the title it gives an issue and those two fields.
  **The name is the card's English name in every language** (`englishName`), so the address holds the card and nothing of the visitor: no language, no setting, no address of the page.
  Every character but letters, digits and `-._~` is escaped, the apostrophe too (`escaped`; `encodeURIComponent` leaves `!'()*` as they are).
  The link opens a tab of its own with `rel="noopener noreferrer"`, so GitHub is not told which page it came from, and its name for a screen reader says that it opens GitHub in a new tab.
- **The players' file is fetched once a visit** (`CommunityArtService`), when the first bird's page opens, and the page waits for it before it shows itself (see "A bird's page").
  A file that cannot be fetched is asked for again by the next card, whether that card opens a page of its own or the open page goes on to it (a ruling's link, Back and Forward).
  **The part reads what is known of the file now** (`CommunityArtService.answer`, a signal), not what was known when the part was made.
  A page goes from card to card without being made again,
  and so does its part;
  while the part kept the answer it was made with,
  a page whose first card could not fetch the file showed no player's picture and no "No fan art for this bird yet." on any card after it,
  though the file had been fetched for them.
  Until the file has answered, and when it could not be fetched, the part shows what the site has without it: Robbie's drawing, or the sentence that the bird has no fan art (see the rule above).
  After the page's three seconds the page is shown without the answer,
  and when the file then arrives with a picture of the bird the part changes in sight and what is under it moves;
  a file that has nothing of the bird changes nothing.
  A request that has not answered within those three seconds is not waited for by any later page of the visit (see "A bird's page"),
  so on each of those pages the part can change in sight in the same way when the file comes.
  The pack holds one picture a bird today (the record file is keyed by card id),
  so "several" is Robbie's drawing and a player's;
  the part draws a list,
  and more than one player's picture of a bird needs a change of the record file and of the import first.
- **A stranger's name is text.**
  A record's name goes through interpolation and nowhere else,
  and its link into an `href` only when it is one `https` address (`linkOf`; the import already holds it to that, and the page looks again because the file is data).
  A record whose licence the site has no words for is not shown: a picture never stands without its credit.
  The words are `LICENCES` in `fan-art-words.ts`,
  with a copy in `tools/card-pages/card-pages.mjs`,
  and `test/fan-art-section.test.mjs` holds both to the licences the import can write into a record (`RECORD_LICENCES` in `scripts/bird-art/pack.mjs`):
  **a licence added to the import fails there until the part has its words**,
  or the first picture under it would be shown nowhere and its bird's page would say that it has none.
  A licence's words are its name and the address of its text, and the credit shows the name as a link.
  **`Wingsearch-only` is no licence** (see "The two licences" under "Bird art sent by players"):
  it is the artist's permission for this site alone,
  so its entry is `null`,
  the credit prints no licence's name and no link for it,
  and says in that place "The picture is the artist's own and is used with permission" (`PERMISSION_CREDIT`).
  The part shows such a picture on the bird's page and nowhere else:
  the link-preview pictures are drawn from the card,
  which the part's pictures are never on,
  and the page written at build time is the bird's page too,
  served at the bird's own address (see below).
  `test/fan-art-section.test.mjs` fails on an `innerHTML` in the part's template.
- **Nothing moves when a picture arrives.**
  A picture's place (`.frame`) has the shape of its file from the start (671×1028 for Robbie's drawings, 680×1020 for a player's picture, written in `fan-art.ts`),
  at most 220px wide and never wider than the page's column.
  The pictures are `loading="lazy"`, so a browser asks for one when its place comes near the screen, and `holdUntilWhole()` does not wait for them.
  How near is the browser's own matter,
  and it is not "once the part is scrolled to":
  Chromium asked for Robbie's drawing with the page still at its top,
  its place some 800px below a phone's first screen and some 1100px below at 1280×800.
  So the files (4.4 to 14.9 kB each) are a download on most pages that have one; what `lazy` holds is that the page is shown without them.
  A picture that does not arrive is taken out of its place, which stays, empty, with its credit.
  A picture does not open larger: that would be a control of its own.
- **Its words go through `words()`**, like the page's.
  The part's strings are rows of the `Other` sheets (`scripts/fan-art/add-strings.py` adds the rows to every workbook and makes the language files again;
  `scripts/fan-art/list-strings.mjs` reads them from the template and `fan-art-words.ts`).
  None is translated yet, so every language shows them in English.
  The three sentences with a place in them (`{bird}`, `{artist}`, `{name}`) are filled in after the translation, and a translation that has lost a place is not used.
  `fan-art-words.ts` imports nothing, so that the tests under `node --test` and the strings' script can read it as it is.
- **The pages written at build time have the same part** (`renderFanArt` in `tools/card-pages/card-pages.mjs`):
  the heading,
  each picture with its line of credit under it,
  or the sentence that there is nothing,
  and the same link.
  **The picture is a plain `<img>`, for whoever is shown that page**: a reader without scripts, for whom it is the page, and a browser that runs the app, until the app starts.
  Inside `<noscript>` only the first of the two would get it, and the second would show the credit of a bird that has a picture without the picture until the app had started.
  Such a browser asks for the picture while it reads the page,
  and the app's own part then draws it without asking again:
  one request for the drawing on a card's own address,
  in the test browser too,
  which keeps no file from one request to the next (measured in ten loads at each of the two sizes).
  **The size written on the picture is the size it is drawn at** (220px wide, `FAN_ART_WIDE`, in the shape of its file) and not the file's:
  the stylesheet that narrows a picture arrives after the page is first drawn,
  and the file is 671 or 680px wide,
  wider than a phone's screen.
  Until that stylesheet is there the picture and its credit are in one row of the list, and with it the credit stands under the picture.
  Until 6 December 2026 these pages had every credit as text and no picture.
  The beak of the Fan Art Pack's card is one sentence after the card's facts (`renderPackBeak`).
  The generator has its own copy of the words and of the link's function; `test/fan-art-section.test.mjs` holds the two to each other for every card.
- **Offline.**
  The players' file is in the service worker's lazy group,
  like the species links' file:
  on a visit without a connection that never had it,
  the part shows Robbie's drawing where the worker has it (where it has not, the drawing's place is empty over its credit),
  on a bird without a drawing the sentence that there is no fan art yet,
  and the link,
  and no player's picture.
  A player's picture would be one more line of `ngsw.json` each, as files of the `assets` group.
  `test/offline-pictures.test.mjs` takes the folder without a picture and with pictures (`MAY_BE_EMPTY`),
  so that a player's first picture can be taken in by one commit,
  and a take-down of the last by one too.
  Without a picture the folder has to be there and the build has to copy a picture that is put into it;
  with pictures it is a folder of bird pictures like the others;
  either way no group the worker fetches by itself may reach it.
  The repository is in one of the two states at a time, so the test's last part tries its rule on both.
  Nothing fails as the pack grows: whether many such pictures stay files of the `assets` group or become a data group, as the plates are, is still to be decided.

### Asset packs

A card's bird is painted from one of the packs.
The silhouettes are `assets/cards/birds/<id>.webp`, one for every card.
The public site has two more packs:
Robbie's hand-drawn birds in `assets/cards/birds-robbie/` and the historical plates in `assets/cards/birds-plates/` (which have a section of their own below);
`src/assets/data/extra-assets.json` indexes which ids a pack actually covers,
and `getBirdSilhouette()` falls back to the silhouette when a pack lacks the id.
**A visitor who has chosen nothing is shown the historical plates** (`DEFAULT_ASSET_PACK`; see "The display a visitor starts with").
Robbie's drawing of a bird is also on that bird's page, in its "Fan art" part, whatever is chosen here (see "The Fan art part of a bird's page").
So is the bird's historical plate, where the site has one, with its credit under it (see "The historical plates").
A third pack, `src/assets/cards/birds-diffusion/`, is AI-made and only a local build has it ("The AI-made pack is for a local build only", below); its index is `src/ai-pack/pictures.json`.
Regenerate both indexes with `scripts/images/index-extra-assets.sh` after adding art;
it rebuilds every pack listed in its `PACKS` from the `.webp` files,
and writes the packs of its `LOCAL_ONLY` to the second file.
Until it was fixed it dropped the first file of the listing, which kept the hand-drawn American Redstart (id 10) out of the index, and it knew only `robbie`, so a run would have deleted `diffusion`.
The pack selector, the "Bird display" select, stands at the foot of the filter panel, between the promo packs and Reset, whatever the search text is (see `search.component.html`).
Until December 2026 it was drawn only while the search box held exactly the word `images`; that word is a search text like any other now.
The select is part of the panel from the start,
so it is drawn before the language file is there,
which is why its names are said with `appWords`,
which follows the file when it arrives (see "Internationalization").
The pack itself is not in the address.
On the public site it lists Silhouettes, Robbie's birds and Historical plates, in that order; a pack that only a local build has comes after them.
Choosing a pack that is neither the silhouettes nor the plates opens `AssetPackDialogComponent`,
which says under the pack's name what the pack is and that it is not the game's art:
on the public site that is Robbie's birds.
The field is 144px wide (`.assetPack-wrapper`), which shows the longest name there is whole ("Historische Bildtafeln", 131px); at 94px it cut every name but "Silhouettes" short.
Up to 460px of screen it takes what the row has left beside the Fan Art toggle (`flex: 1 1 94px`),
which on a 320px screen is 95px:
there a container query lets the name go on two lines,
the second in the room of the field's empty hint line,
so the field's box in the row is as tall as with a short name and nothing beside or under it moves.
That rule is the field's only beside the Fan Art toggle (`.fan-art-wrapper + .assetPack-wrapper`):
while the toggle is not drawn (see "The Fan Art Pack") the field has its 144px on every screen,
with the name on one line.
Up to 435px it starts the line that Reset ends.
From 436 to 460px it fits beside the promo packs and stands there, and Reset is alone on the line under it, at the right end; the open panel is then 3px shorter than at 435px.
(Those two widths were read in English with the language picker's button in that column; while the language select stood there they were 451 and 452px.)
**With the field in it the open panel is taller than it was while the field was hidden**: by 66px at 1280x800 and at 390x844 and by 26px at 320x568, measured on a first visit.
From 461px the field stands where Reset stood, under the promo packs, and Reset under the field.
The right-hand column holds the language picker's button too and is the taller of the panel's two columns there, so the panel grows by the field's whole row.
**At 1280x800 Reset then ends 24px under the window's lower edge while the page is at its top**, where it ended 43px above it: the page has to be scrolled that far for the whole button.
(While the language's control stood in the search row the left-hand column was the taller one, the panel grew by 35px, and Reset ended 26px above that edge.)
From 379 to 460px Reset stood beside the promo packs while the field was hidden and is on the line under them now,
so the panel is taller by more there (66px up to 435px, 63px from 436px) than up to 378px (26px).
The closed panel and the first card are where they were.
`e2e/plates.spec.ts` holds each pack's name,
in every language that has one,
to being whole at 1280,
390 and 320px,
the Fan Art toggle (while it is drawn),
Reset and the panel to standing where they stand with "Silhouettes" chosen,
and the field's box at 320px to being as tall as at 390px,
where the name has one line.

`src/app/store/asset-packs.ts` is the one place that knows where a card's art is (`cardArtUrl`),
which pack a visitor gets before choosing (`DEFAULT_ASSET_PACK`) and which display a stored choice asks for (`displayFor`).
`SearchComponent` deletes the `assetPack` cookie rather than writing it when the choice equals the default, so the cookie only ever records a deliberate other choice.

### The display a visitor starts with

A visitor who has chosen nothing is shown the historical plates:
a card that has a plate is painted with it,
in the list,
on the card of its page and in the daily puzzle,
and a card without one keeps its silhouette (see "The historical plates" for how many cards have one).
Until December 2026 it was the silhouettes, and the plates were a pack to be chosen.
`DEFAULT_ASSET_PACK` in `asset-packs.ts` is the one constant that says so.

- **A choice is stored only when it is not what nothing stored means.**
  `SearchComponent` writes the `assetPack` cookie for a choice that differs from the default and deletes it for the default.
  So "Silhouettes" is a choice like any other: stored as `silhouette` for 180 days and honoured when it is found stored.
  Choosing "Historical plates" stores nothing and takes a stored choice away.
- **`displayFor(stored)` is the display a stored value asks for**: the stored pack where the build has it, the silhouettes where they are stored, and otherwise the default.
  The store's first state reads the cookie through it (`app.reducer.ts`), so a page that draws no search form, the daily puzzle's, is not handed a pack the build lacks either.
- **Who is shown what.**
  One who never chose: the plates.
  One who chose the plates while they were a pack among others: the plates, with the stored choice left as it is, to run out.
  One who chose Robbie's birds: Robbie's birds.
  One who chooses the silhouettes: the silhouettes.
  One whose stored choice is a pack the site no longer has: the plates, and the stored value is taken away at the list.
  **A visitor who chose the plates and went back to the silhouettes before the plates were the default has nothing stored, and cannot be told from one who never chose**: both are shown the plates.
  The way back to the silhouettes is the "Bird display" list at the foot of the filter panel.
  `default-display.spec.ts` has a spec for each of these.
- **Nothing opens for it.**
  No note opens on a first visit, and none when the plates or the silhouettes are picked in the list.
  What the pictures are is said in the footer,
  in one line:
  "The painted birds are plates from old bird books, not the game's art.",
  which ends with the button "Plate credits",
  the way to the list of every plate's credit (`openPlateCredits`).
  The sentence is a row of the `Other` sheets that `scripts/bird-display/strings.py` added,
  translated in no language yet,
  so every other language shows it in English and says so;
  the button's name is the row the credit under a plate already had.
  A plate's own credit is under the plate on the bird's page, one press from the bird's card in the list (see "A bird's page").
  **The line is drawn whatever the display.**
  A visitor who chose the silhouettes has no painted bird on a card,
  and one who chose Robbie's birds has Robbie's drawings there,
  of which the line says nothing:
  the plates such a visitor is shown are those of the birds' pages.
  Whether the line should follow the display is for the site's owner to rule.
  **The plates' own note is shown by nothing while the plates are the default**: the part of `AssetPackDialogComponent` that says what the plates are, how many birds have one and where the credits are.
  Its strings are still rows of the sheets and its spec still holds what it says.
  The note opens for a pack that is neither the silhouettes nor the default, so it is one condition in `SearchComponent.assetPackChange` to show it when the plates are picked by hand.
  The title the note had,
  which spoke of a hidden pack,
  is gone:
  the note is headed by the chosen pack's name,
  and the script took the old title's row out of the template and of every language's workbook,
  where no language had translated it.
- **The link previews are still the silhouettes** (see "A real page for every card"), and the page of a bird still shows its plate whole to every visitor (see "A bird's page").
  The card on that page is painted with the plate for a visitor who has chosen nothing,
  with the printed beak direction under it,
  so the credit's sentence about the beak icon is about an icon that visitor's card has (see "Beak direction" under "The historical plates").

### A card of the list asks for its picture when it is near

A plate is a file some twenty times the size of a silhouette, and the list draws eighteen cards at a time, most of them below the first screen on a phone.
So a bird or a hummingbird card of the list paints its bird when the card comes within a window's height of the window, above or below, and not before.
`NearScreen` ([src/app/near-screen.ts](src/app/near-screen.ts)) is the one observer for every card that waits (`rootMargin: '100% 0px'`).

- **A card that is near when it is drawn does not wait for the observer.**
  The observer speaks a frame or more after a card is drawn.
  Left to it, the pictures of the first screen were asked for later than everything else the page draws.
  On a first visit that could be after the service worker had taken control of the page:
  the worker then held each such request until it had fetched its own lists,
  which it does at once at a local address,
  and the browser tests of a visit without a connection,
  which wait for the network to rest before the worker is there,
  waited for ever on a busy machine (5 of 12 visits of a test made for it, against none of 12 on the build before the wait).
  So the service looks once where the cards of a turn stand,
  when they are all in the page (`look()`, one reading of each card's box in one microtask),
  and tells those within a window's height of the window at once.
  The first screen's pictures are asked for when they always were, and only a card that is far is left to the observer.

- **Only the list says so**: `[artWhenNear]="true"` on the two cards in `display.component.html`.
  The card of a bird's page, of the daily puzzle's reveal and of a link's preview picture is handed no such wish and paints its bird at once.
- **A card that waits has no picture at all**, so the browser asks for nothing.
  Everything else of the card is drawn: its name, its numbers, its symbols, and the printed beak direction of a card that will show a plate.
  The bird is a background of the card, so its arrival moves nothing.
- **Once it is told, a card paints for good** and follows the chosen display from then on; a card that is taken out of the list ends its wait.
- **It holds for every display**: the silhouettes and Robbie's birds wait the same way.
- A browser without `IntersectionObserver` paints every card at once, and a page on its way to paper (`beforeprint`) paints every card that still waits.
- **A test that reads the picture of a tile brings the tile near first**, and a count of requests for card pictures is a count of the cards that were near.
  The Karma specs run in a frame of the test runner's page,
  where the browser's observer counts nothing as near that the frame's edge cuts off:
  the first look at a card is by where it stands and is held there to the window's height,
  after a scroll a card is near there when it is in sight,
  and `e2e/near-screen.spec.ts` holds what a scroll brings on the built site.
- **What a first visit asks for** was measured on 10 Dec 2026, on local builds at a server that answers as Pages does, with the cookie question unanswered and the service worker kept out.
  At 1280×800 the first eighteen cards are all within a window's height of the window,
  and the list asks for their 18 pictures as it did before:
  460 kB where the silhouettes were 26 kB,
  15 of them plates.
  At 390×844 it asks for 10 pictures (226 kB) and for 6 more when the page is scrolled one screen down, and at 320×568 for 2 (34 kB) and then for 1 more.
  The scroll at 390×844 brought 4 more while the cookie question was the tall box, under which the list started 190px lower.
  Without the wait each of the three sizes asked for all 18.
  With the worker, a second load inside the ten minutes for which a browser may keep a file of Pages asks the server for no picture.
  After them the worker asks the server again for each plate the list shows, because the plates are a `freshness` group, and is answered with a 304; a silhouette it has kept is not asked for again.
- **So a returning visitor's plates wait for the server, where a kept silhouette is drawn at once.**
  The worker draws a plate it has kept only when the server has answered or the group's four seconds are over.
  Measured the same day at 1280×800 with the worker in place,
  on loads that come later than a browser may keep a file:
  with a server that answers at once each of the 15 plates of the first screen took 51 to 81 ms and each of the 3 silhouettes 16 ms or less;
  with one that answers a card's picture 1.5 s late each plate took 1.5 to 4.0 s;
  and with one that never answers a card's picture every plate took those four seconds,
  the last of them there 4.5 s after the load began.
  On the build before, the 18 silhouettes took 15 ms or less each in all three.
  Without a connection at all the worker's request fails and the kept plate is drawn, which `e2e/offline-pictures.spec.ts` holds; how soon was not timed.
  The group's strategy was chosen for the pack before the plates were what a visitor starts with (see "Offline" under "The historical plates"),
  and was left as it is:
  whether the worker should answer a plate from what it has kept first is for the site's owner to rule.
- **Not done.**
  The list behind an open card's page is painted like any list: its cards near the window are covered by the page and ask for their pictures all the same, on a card's own address too.
  On a first visit that starts on a card's own address those were 18 pictures at 1280×800 (460 kB, where the silhouettes were 26 kB) and 10 at 390×844 (226 kB), in the same measure.

### The AI-made pack is for a local build only

`src/assets/cards/birds-diffusion/` holds pictures made with Stable Diffusion,
and the public site must not have them:
Stonemaier Games' page of fan projects,
which lists the site,
says "No AI-generated content of any kind is allowed" (read 4 Dec 2026).
One picture of the public site was made by an AI model, and it is the only one: the site's logo (see "The site's logo").
The logo was drawn as code by an AI model for this site in December 2026; it is original work, not modelled on the game's art or logo or on another brand; the site's owner chose it on 9 Dec 2026.
Nothing else of this section changes for it: no picture of the pack is published.
The pictures and the scripts that made them (`scripts/images/ai-bird-art/`) stay in the repository.
What keeps them out of the site, and in a local build:

- **The switch is the `ai-pack` build configuration,
  and nothing else**:
  `npm run start:ai-pack` (dev server) and `npm run build:ai-pack` (a production build into `dist/wingsearch-ai-pack`, never `dist/wingsearch`).
  It does two things.
  It starts the app at `src/ai-pack/main.ts` in place of `src/main.ts`, and it copies the pictures, which the build options leave out (`cards/birds-diffusion/**` in the `ignore` of the asset copy).
  A configuration and not an environment variable, because to be on it has to be named in a file of the repository, and a test can read those.
  A configuration replaces a list whole,
  so its `assets` repeats the list of the build options without that one line;
  `test/ai-pack.test.mjs` fails when the two drift apart,
  so **a change to the copied assets goes into both lists**.
- **`src/ai-pack/` is everything the public build must not reach**: the entry file, the pack's name and dialog text (`ai-pack.ts`) and its index (`pictures.json`).
  The entry imports `add.ts`,
  which hands the pack to `addLocalPack()` ([src/app/store/local-packs.ts](src/app/store/local-packs.ts)),
  and then `main.ts`;
  the order of those two imports is what puts the pack there before the app starts.
  Adding a pack puts its entry into the list the select is built from and its ids into the index object the cards read,
  so the select,
  the cards and the cookie need no code of their own for it,
  and the dialog prints the pack's own note and links.
  **Nothing outside that folder may import from it.**
  `tsconfig.app.json` names the entry so that every build type-checks it; the bundle only holds what the build's own entry reaches.
- **In the public build the pack is a value the site does not know.**
  A visitor who chose it while the site had it still has `assetPack=diffusion` in a cookie.
  `SearchComponent.ngOnInit` puts a stored value that is not in the select's list back to the default,
  in the store as well,
  and deletes the cookie:
  on the page's own folder and on the base path,
  because the select wrote it at the list's address and a visit can start at a card's.
  Left in place, the value made the select throw as soon as it was shown (`currentAssetPackDisplay()`).
  The cards are painted as for a visitor who has chosen nothing,
  with the plate where the bird has one and the silhouette otherwise:
  the store's first state takes a stored value the build does not have for no choice (`displayFor`; see "The display a visitor starts with").
  The daily puzzle's page does not draw the search form,
  so there the cookie stays until the visitor is at the list;
  the puzzle's pictures are those of a visitor who has chosen nothing as well,
  and `e2e/ai-pack.spec.ts` plays a game with the stored choice to hold it.
- **The proof is by content.**
  `tools/card-pages/ai-pack.test.mjs`,
  part of `npm run test:pages`,
  takes the SHA-256 of every picture of the pack in the repository and fails if a file of the build has one of them,
  whatever its name or folder,
  or if a path or a text of the build (the bundle, `ngsw.json`, the data) names the pack.
  It runs in the job that deploys, before the artifact is uploaded, and the artifact is the build's folder and nothing else of the repository.
  A picture that was encoded again would get past it.
- **A visitor whose service worker has the site as it was** (tried on a local server on 4 Dec 2026, with a build from before this change and then one from after it at the same address):
  the worker keeps each version of the site in caches of its own,
  and a new version takes over only the files its own `ngsw.json` lists,
  so no picture of the pack is carried along.
  The first load after the update is still the page of the version before, from the worker's cache.
  For a visitor who had chosen the pack that page asks for the pack's pictures as before:
  the ones the worker had kept are shown,
  the others answer 404 and their cards are drawn without a bird,
  with nothing broken in their place and no error thrown.
  The next load is the new page: the display of a visitor who has chosen nothing, and the cookie gone.
  The caches of the version before, with the pictures it had kept, are deleted the next time the worker starts.
  A visitor who never chose the pack sees no difference at any point.

### The historical plates

The asset pack `plates`: "Historical plates", the last option of the public site's "Bird display" select, and what a visitor who has chosen nothing is shown (see "The display a visitor starts with").
575 public-domain plates from old bird books (538 birds, 37 hummingbirds) in `assets/cards/birds-plates/<id>.webp`,
16.0 MB,
listed in `extra-assets.json` like the other packs (`test/plates.test.mjs` holds these numbers to the records):
a plate for 575 of the 747 bird and hummingbird cards (77.0%).
442 of the 575 plates have a larger picture for a card's page as well,
in `assets/cards/birds-plates/large/<id>.webp`,
34.2 MB,
which no list names and only that page asks for ("The larger picture" below).
480 are files of Wikimedia Commons and 95 are leaves of books at the Internet Archive ("A plate from a book at the Internet Archive" below).
The scans of 38 of them are under a licence that asks for credit, which their credits name ("A licence that asks for credit" below).
Another 15 plates have a record and are held back ("A plate can be held back" below).
With the plates as the display, a bird that has a plate is painted with it in the list and on its card, and every other card keeps its silhouette.
**The page of a bird that has a plate shows the plate whole with its credit under it to every visitor, whatever is chosen**, and the page of a card without one has no plate.
With the silhouettes or Robbie's birds chosen the list and the cards ask for nothing of the pack, and the page of a bird that has a plate asks for the credits, the boxes and that plate's picture.
While the pack was being built it had a switch of its own in the filter panel.
That is gone, and the panel is the one the site had before the plates.
The credits' service and the credits list are in [src/app/plates/](src/app/plates/),
the plate of a card's page in [src/app/page-plate/](src/app/page-plate/) (see "A bird's page"),
tooling in [scripts/plates/](scripts/plates/README.md).

- **It is the `assetPack` state, not a new one.**
  Choosing "Historical plates" sets `assetPack` to `plates` through the same action as the other packs, and choosing "Silhouettes" sets it to the silhouettes.
  It is a display option, not a filter: it is not in `SearchQuery`, Reset leaves it alone, and it changes no result.
- **On for everyone who has chosen nothing,** by `DEFAULT_ASSET_PACK` (see "The display a visitor starts with").
  It was off by default until December 2026.
  Putting the silhouettes back for everyone is that one constant:
  the cookie logic stores whichever choice is not the default,
  the link previews are pinned to the silhouettes in `card-previews.mjs`,
  and `asset-packs.spec.ts`,
  `default-display.spec.ts`,
  `search.component.spec.ts`,
  the first test of `e2e/plates.spec.ts` and `e2e/display-and-plate.spec.ts` are the ones that say which it is.
- **The page's plate does not follow the choice.**
  The page of a card shows the card's plate to every visitor, whatever pictures they have chosen for the cards.
  `PagePlates.plateOf()` reads no choice, and it is the one place that decides who is shown a plate on a page.
  Until 8 December 2026 it asked `pageShowsPlate(assetPack)` (in `asset-packs.ts`, gone since), and only a visitor who had chosen the plates was shown one.
  The display goes on painting the cards:
  the list's,
  the page's own card and the daily puzzle's rows and reveal are painted with a plate for a visitor whose display is the plates and for nobody else (`showsPlate`, `cardArtUrl`),
  and none of them asks for anything of the pack otherwise.
  So a visitor who chose the silhouettes or Robbie's birds is sent,
  by the first page of a visit that has a plate,
  the file of credits and the file of boxes,
  and by each such page the plate's picture when the plate's place comes into view.
  The page of a card without a plate asks for nothing.
  The link previews did not change: their renderer sets the silhouettes and fails only when the card it copies into a picture is drawn with an art pack, which the page's plate is not.
  `e2e/display-and-plate.spec.ts` holds the page by who the visitor is.
  **What the page's plate costs a visitor whose cards are no plates** was measured on 8 Dec 2026,
  when that was a visitor who had chosen nothing,
  on local builds from before the change and after it,
  at a server that answers as Pages does (gzip, `max-age=600`),
  on a first visit that opens the Demoiselle Crane's page by its address with the cookie question unanswered.
  At 1280×800 the page asks for three files more than it did,
  47.7 kB over the wire (the credits 16.4 kB, the boxes 3.8 kB, the plate's picture 27.5 kB),
  and the next bird's page for one file more,
  its plate's picture.
  At 390×844 the page asks for two files more when it opens,
  20.1 kB (the credits and the boxes),
  and for the plate's picture only when the plate's place comes into view,
  which on that screen is the larger picture (79 kB for this bird).
  The scripts of the first load are about 50 bytes smaller, gzipped.
- **The pack's note.**
  It is shown by nothing while the plates are what a visitor starts with (see "The display a visitor starts with"): the note opens for a pack that is neither the silhouettes nor the default.
  For the plates,
  `AssetPackDialogComponent` says what the pictures are,
  that a bird's page shows its plate whole with the credit under it,
  how many birds have one and that the others keep their silhouette,
  and has a "Plate credits" button to the full list.
  The two numbers are counted, from `extra-assets.json` and the cards in the store, and not typed.
  The sentence is one translatable string with `{plates}` and `{birds}` where the numbers go,
  so that a language can put them in its own order;
  `test/plates.test.mjs` fails on a translation that loses one.
  The other packs' texts are as they were, and the note is headed by the chosen pack's name.
- **The credit is under the plate on the bird's page.**
  `assets/data/plates.json` (205 kB, 19 kB gzipped) is not in the bundle.
  `PlatesService` fetches it the first time a page shows a plate or the credits list opens, the way `SpeciesLinksService` does.
  The credit is the caption of `app-page-plate` (see "A bird's page"):
  artist · work · year (44 of the 575 show no work,
  all of them files of Wikimedia Commons:
  one is shown only where the record quotes a fetched page for the title,
  and the pack makes no title out of a page's citation of a book or a journal,
  which is all most of them have;
  where a plate's own lettering names nobody who drew it the artist's place says "artist not named",
  which the import takes only where the record quotes the lettering that was read on the plate and the ground asks for no artist),
  "Edited for Wingsearch: painted scene removed." where the plate's scene was left out (`scene` in `plates.json`, `.scene-removed` in both templates),
  one line for where the scan is from,
  where the scan is under a licence that asks for credit one line for that (see "A licence that asks for credit"),
  where this site edited the plate after the cut one line that says so and what was done (see "A plate can be edited after the cut"),
  the ground in words and after it the facts that ground has beside it for this plate ("The ground is said plate by plate" below),
  any second species on the plate,
  on a bird's page the sentence about the beak,
  and a "Plate credits" button to the list.
  It is not on the tiles of the list, and not on the card.
  **The pack had an info button under the card for this** (`app-plate-credit`, a credit that opened over the card) while a card opened in a dialog;
  the page has room for the credit in plain sight,
  so the button,
  its icon in the icon font and its string are gone,
  and the credit has one place.
  `PlateCreditsDialogComponent` is the list,
  every plate with the same things and the link,
  generated from the manifest;
  the button that ends the footer's line about the painted birds opens it too,
  and so does the one in the plates' note.
  Above its rows the list says what the pictures are,
  what this site did to some of them after the cut and how,
  that a painted scene was left out by the cut where a credit says "painted scene removed",
  where the scans come from and how they were fetched,
  what the credit of a scan under a licence holds and what was done to such a picture,
  and why a plate can be held back;
  `test/plates.test.mjs` holds the pack to those sentences,
  and `test/plate-style.test.mjs` to the ones about the edited plates.
  - **Where the scan comes from.**
    Where the page of a scan names the library,
    museum or other holder the scan comes from (`scan` in `plates.json`, 325 of the 575),
    the line reads "Scan: Biodiversity Heritage Library, via Wikimedia Commons";
    where it names nobody,
    "Source: Wikimedia Commons".
    A plate from a book at the Internet Archive always has the name:
    it is the library the book's record names as its contributor ("Scan: Smithsonian Libraries, via Internet Archive"),
    and the link is to the leaf in the Archive's book reader.
    Either way it is one line, and the source's name is the link to the scan's own page, in a new tab.
    Most of the names are libraries and museums; some are not (a website about birds, an auction house), which is why the list says "or other holder".
    The name is the one the page writes, so the French national library's digital library is "Gallica Digital Library" on two plates and "Bibliothèque nationale de France" on a third.
    "via" is a translatable string with `{institution}` and `{source}` where the names go (`SCAN_VIA`, `scanWords()` in `plates.service.ts`),
    because the link stands in the middle of the sentence in some languages;
    a translation that has lost one of the two places is not used.
    The library that asks to be cited with a shelf mark (card 692) is named that way: its record has the citation, and the credit prints it in the place of the name.
  - **On a phone** the plate and its credit come after everything the card says (the last part of the page, but for a page with the bird side),
    as wide as the page less its margins (358px on a 390px screen, 288px on a 320px one).
    `e2e/plates.spec.ts` opens the longest credits in Polish,
    Dutch,
    Japanese and Spanish at 390 and 320px and requires every line inside the credit,
    the credit under the plate and inside the page,
    and nothing over the link.
    The link can run over two lines after a library's name, so a check that nothing lies over it has to look at each line's box and not at the middle of the box around both.
  - **The words** go through the lookup like every text of the site (`appWords`, see "Internationalization"),
    in the credit,
    the pack's note and the credits list alike,
    so they follow a language file that arrives after them:
    a card's own address opens the page at once,
    and the credits file is smaller than a language file,
    so it can be there first.
    Where Lithuanian and Turkish show them in English, they say so (`lang="en"`).
    The line that names where a scan comes from is put together in the component (`scanLead`, with `scanWords()`),
    because the source's name in the middle of it is a link and the line up to the link has to stay one run of text;
    it is marked as English only where the language has neither "Scan" nor the sentence.
    The sentences a ground can have beside it (next point) are put together in the same way (`groundFacts()`, `shownGroundFacts()`), and are marked as English where a sentence came out in English.
  - **The ground is said plate by plate.**
    After the artist,
    the work and the year the credit says why this plate is in the public domain:
    one of seven sentences (`GROUND_TEXT`),
    with the one who died last of those who drew the plate,
    and the year,
    after the `artist` ground.
    The sentence of the ground of the two years,
    `died-by-1955`,
    has three places and says both years itself:
    "Public domain: {artist} died in {died}, more than 70 years ago, and the plate was published in {year}, before 1929",
    with the one who died last of those who painted or drew the plate,
    that year,
    and the year or the span of years of the credit's first line (`groundFill()`);
    a translation that has lost one of the three places is not used (`groundLine()`):
    the line is then the English one,
    under the plate and in the list,
    and says that it is English.
    Three things can be true of a plate that a reader of its ground should be told,
    and each is then a sentence of its own after the ground,
    under the plate and in the list (`groundFacts()` in `plates.service.ts`, from fields of the credit):
    "The source states no rights in its record of the book."
    (`rights: "none"`: the record of the book says nothing about rights at all, so that the plate stands on the years that were read and on nothing the source says),
    "The source notes a copyright of 1855 in its record of the book and says nothing else about rights."
    (`rights: "notice"` with `noticeYear`:
    the six plates of Cassin's *Illustrations*,
    whose record at the Internet Archive has no field about rights and one line of whose description is "Copyright 1855 by John Cassin";
    they stand on the year and the place that were read),
    and "Louis Agassiz Fuertes died in 1927."
    (`last` and `died` beside a ground that rests on a year:
    the plate is in the public domain because it was published in the United States before 1929,
    and the credit does not leave out that its painter died less than 100 years ago).
    One plate of the pack has the first: the Orange-Breasted Bunting's (card 656), from the *Magasin de Zoologie*, whose record at the Internet Archive has no field that speaks of rights.
    The site owner allows such a plate where its ground rests on a year that was read on the plate itself, and this one prints its year, 1841.
    No plate of the pack has the third today: the two records with such a painter are held back, and the made-up plate of the tests shows both sentences.
    **The six plates said "The source states no rights" until the line in the description was read**: the check read the names of the record's fields and not their words.
    The sentences have `{year}`, and `{artist}` and `{year}`, where the year and the name go, and a translation that has lost a place is not used.
    **A fourth sentence stands in the same place and is about the bird's name, not about the ground**: "The book names this bird Phalacrocorax dilophus, a name that was first given to another bird."
    (`nameOfAnother` in the record and in the credit, `NAME_OF_ANOTHER` with `{name}` where the name goes).
    It is drawn with the three and marked as they are: English, and said so, in a language that has no words for it.
    A reader who looks such a name up finds the other bird, so the credit says it.
    Two plates have it,
    the Double-Crested Cormorant's (card 99):
    Audubon's octavo edition heads its account *Phalacrocorax dilophus*,
    and the British Museum's *Catalogue of the Birds* enters the plate under *Phalacrocorax auritus*,
    where it marks the name *Phalacrocorax dilophus* `nec Vieill. 1817`:
    not Vieillot's bird of that name.
    The plate prints the card's English name, which is what ties it to the card.
    The Greater Flamingo's (card 138) has it too:
    Gould's *The Birds of Europe* letters the plate *Phoenicopterus ruber*,
    and the British Museum's *Catalogue of the Birds* enters the plate under *Phoenicopterus roseus*,
    where a machine's reading of the page has the name *Phoenicopterus ruber* with `nee Linn.`,
    read here as `nec Linn.`:
    not Linnaeus's bird of that name.
    For this plate the Catalogue's entry is also what ties it to the card.
    The import takes the field only where the record quotes the name twice under `read.name`:
    where the plate or its own book gives it,
    and where another fetched text says whose it was first,
    with a `note` that says how those words are read.
    **A fifth sentence is about the bird's name too**: "The plate names this bird Sterna hawaiiensis."
    (`printedName` in the record and in the credit, `PRINTED_NAME` with `{name}` where the name goes).
    It is for a plate that prints another name than its card's and shows the card's bird all the same:
    an older name of the species,
    or the name of a race of it,
    which is taken as the card's bird with the credit saying which name the plate prints.
    The record quotes the name as it is lettered on the plate and,
    beside it,
    what ties it to the card's bird:
    the words of the file's own page that give both names,
    or the words of the page of Wikispecies for the card's species,
    with a `note`;
    a line under `species` in `decisions.json` says what the tie is and what it rests on.
    An English name alone is no tie, and a name that is not confirmed keeps the plate out.
    **A sixth sentence says what the plate shows**: "The plate shows the female."
    (`shows` in the credit, `SHOWS_FEMALE`).
    It is for a plate that shows the female alone on a sheet that letters no word for her ("A plate may show the female alone" below), and it stands last.
    No plate of the pack has it today.
    The year of a plate is not said again in the ground, but for the ground of the two years: it is in the first line of the credit.
- **Beak direction.**
  A plate is never flipped: the bird faces as it was drawn, on an edited plate and on one whose painted scene was left out too.
  Which way a plate faces is only known from the survey's automatic reading (`plateFaces` in `scripts/plates/records.json`),
  which nobody checked by hand:
  it calls 118 of the 394 plates it read opposite to the printed card and 121 unclear,
  the survey itself calls these calls noisy,
  and a look at 56 plates found at least 4 read the wrong way,
  in both directions.
  The plates from books at the Internet Archive and the files that were found later by the bird's name have no reading at all,
  and neither has the American Bittern's,
  whose record is of a wider scan than the one the survey read (it called that one the card's way).
  The beak filter and the bonus cards count the printed direction.
  So every card that shows a plate,
  whatever the reading says,
  also shows the printed direction as a beak icon under the picture,
  beside the eggs (`.beak.printed`; both icons, struck through, for a bird that faces neither way),
  in the grid and on the card of the bird's page,
  and the credit under the page's plate says so in words.
  **That sentence of the credit is about a card that is painted with the plate, and the page's plate is shown to every visitor.**
  The card of a visitor who has chosen nothing is such a card, and for that visitor the sentence is true of every bird.
  The card of a visitor who chose the silhouettes or Robbie's birds shows no plate,
  so it has the beak icon a card on its page always had,
  under the eggs,
  and that icon is drawn for a beak that faces left,
  right or both.
  On the pages of the birds that have a plate and whose beak faces neither way such a visitor's card then draws no beak icon (21 birds when they were counted on 8 Dec 2026),
  and the credit's "The beak icon shows the printed direction." speaks of an icon that is not there;
  the direction is under the fold "The card in words".
  The Great Crested Grebe's page is not one of them: its mark, `LL`, counts as facing left and only left (`LeftBeakDirections`), and its card draws the icon that faces left.
  It was a twenty-second until that icon's function, `getBeakDirectionIcon()`, gave what `beakDirectionIcons()` gives everywhere else: it read a table of its own, which had no `LL`.
  The sentence is a row of the translators' sheets and was left as it is: what it should say is for the site's owner to rule.
  `e2e/display-and-plate.spec.ts` holds what the page does meanwhile.
  It is not under the eggs,
  where the beak icon of a card on its page goes when it shows no plate:
  a bird with five or six eggs fills that column,
  and in the grid the marker ran 6px into the power band on the plates of such birds (40 when it was measured).
  The strip it stands in is free on every plate because the cutter lays each one out in the same box of the card canvas,
  which the card paints down to 62.3% of its height while the row ends at 69.7%;
  a plate drawn outside that box would run under the marker.
  `Beak direction` and the beak filter are untouched.
  The other treatment,
  leaving such plates out,
  was an option of the first import and was not used:
  because it goes by that unchecked reading it would drop some plates that agree with the card and keep some that do not.
- **A plate is a picture and a record, and the import is the rule.**
  `scripts/plates/records.json` holds one record per plate:
  the credit (artist, work, date),
  the source's name and the address of its page,
  the address of the scan's page and who the scan comes from,
  the two files the plate was fetched as (`fetched`),
  the ground on which the plate is in the public domain,
  what that ground rests on and where it was read (`evidence`),
  the licence of the scan where its page states one that asks for credit (`licence`),
  the words of a fetched page for each thing the site shows (`read`),
  the source's page in its own words (`pageSays`),
  the settings its picture was cut with where it has any (`cut`),
  and the picture's hash.
  `scripts/plates/import-plates.py` reads the records,
  the list of plates that are held back,
  the list of painted scenes,
  the pictures and the card data,
  **and nothing else**:
  no network,
  no page of any source,
  no survey folder.
  It refuses a record that lacks what its ground or its licence needs,
  that shows a value without the page's words for it,
  or whose quoted words do not hold the value (the names of the artist line,
  the title,
  every year of the date,
  the library;
  for a book also the name its plate prints and,
  on `us-before-1929`,
  a place in the United States in the words of the record's publisher field),
  naming the field,
  and writes `plates.json` and the index.
  Two things it cannot hold,
  because it reads the record and nothing else:
  that the quoted words are on the page (`check-fetched.py` does, with the fetched files at hand),
  and that a painter who died less than 100 years ago is named beside a ground that rests on a year (`evidence.painter` is for whoever writes the record).
  The pack has two sources,
  files of Wikimedia Commons and leaves of books at the Internet Archive,
  and a plate from another source passes with the same record;
  `test/plates.test.mjs` runs the import on two made-up plates from a book.
  A plate passes on one of the seven public-domain grounds,
  on a licence the script's `ALLOWED_LICENCES` lists,
  or on both;
  the sixth ground,
  `cc0`,
  is for a picture whose maker gave up their rights in it with CC0 1.0,
  and no plate of the pack stands on it;
  the seventh,
  `died-by-1955`,
  rests on two years that were read ("The ground of the two years" below);
  a plate whose page states a licence that asks for credit,
  and whose record has none,
  is refused ("A licence that asks for credit" below).
  400 of the plates from Wikimedia Commons that have a record were picked by the plate survey (a separate folder, not in this repository);
  what was kept of its first import (the bird, the file, the picture and the survey's notes of every plate) is held by a hash in the test.
  The other 90 were found later by the bird's name,
  on the pages of the categories Commons keeps under the card's scientific name and its older names,
  for birds that had no plate:
  the survey made no check of their species,
  so each of those records quotes under `read.name` the words of its own file page that give the card's scientific name (a file can be named after an older one,
  *Conurus monachus* for the Monk Parakeet),
  and the test fails on one that does not.
  One page gives its bird an older name and nothing else:
  the Golden-Headed Manakin's (card 627),
  a print of the *Iconographia Zoologica* whose page says *Pipra erythrocephala* where the card says *Ceratopipra erythrocephala*.
  It is tied in two steps,
  written down in a line under `species` in `decisions.json` as for a plate from a book:
  the page's words,
  quoted,
  give the species word of the card's name under another genus,
  and the print's own caption,
  "Manakin à tête d'or",
  quoted as it is lettered,
  is the title of the French article in the entry that `scripts/species/wikidata.json` has for the card's species.
  That file is the repository's, so the test holds both steps, and fails on a file whose page gives neither name that way.
  That print letters no name of anyone who drew it,
  so its credit says "artist not named",
  and its record quotes the lettering of the sheet that was read,
  the captions of its two prints and a line written by hand:
  words read on the plate are quoted for a file of Wikimedia Commons only where it was found by the bird's name,
  and only for the artist's line and the bird's name.
  **A print that is signed names somebody.**
  The Masked Lapwing's page (card 313) has no artist or author field,
  and its print has a small printed signature in the lower border of its frame,
  "Martinet.",
  which its record first left unquoted beside the credit "artist not named".
  The record quotes the signature by itself, as read on the plate, and the credit names Martinet in the signature's own word, with no first name: no fetched page says which Martinet he is.
  No script can read a signature, so `test/plates.test.mjs` holds that one credit to the quoted signature, by name.
  One record is of neither kind:
  the American Bittern's (card 4) was of the first import and is now of a wider scan of the same plate,
  because the survey's file ended through the tip of a claw and its cut lost the legs.
  The test keeps the line the card had in the first import,
  proves with it that the 403 plates of that import gave the hash the test held before,
  and holds the new record to the rules of a file found later.
  **A file of Wikimedia Commons can be uploaded again under its name**, and its page lists every version with the uploader's words for it.
  The hand review read those entries for the first import.
  For the plates found by the bird's name nobody did, and their records were first written without a word of versions.
  Pesquet's Parrot's file (card 322) has two,
  the current one entered with "higher resolution, color, brightness",
  so that plate was held back from the start,
  as the plates of the first import with such words were,
  and it is in the pack since it was answered,
  on 11 December 2026,
  that such a file may be shown where its record quotes what the page says was changed (`pageSays.changed`).
  Princess Stephanie's Astrapia's (card 326), whose file has two as well, the current one entered with "lightened", is still held back.
  `check-fetched.py` now counts the versions in the file history of every fetched file page against the record's `pageSays.versions`,
  and the test fails on a plate found by the bird's name whose file has more than one version and that is not held back with the words of the current version's entry and does not quote them in its record,
  but for one kind of newer version.
  **A bot's turn of the file keeps no plate out**, since 10 December 2026.
  The file history enters such a version in fixed words, "Bot: Image rotated by 90°", and by those words the picture was turned and nothing else was done to it.
  A record then says how many versions the file has and quotes the words of every entry after the first (`pageSays.turned`):
  the import takes those words and no others,
  `check-fetched.py` finds each at the end of its row of the fetched page's file history,
  and the test asks for no line under `held`.
  A bot turned the files of these plates of the pack: the Iberian Magpie's (card 514) and the Andean Cock-of-the-Rock's (card 603).
  **A file that was changed in another way after the scan was made may be shown, and its record quotes what its page says was changed** (answered on 11 December 2026).
  Until then such a file stayed out, whatever was true of its ground.
  The page says it in the words of its file history's entry for the current version or in its field "Other versions",
  and the record quotes those words and says where they stand:
  `pageSays.changed`,
  with `words` and with `where`,
  which is `"file history"` or `"Other versions"`.
  In the file history the record also says how many versions the file has, and no record has both a quoted change and a bot's turn.
  The import refuses a quote without its words, without its place and, in the file history, without the number of versions.
  `check-fetched.py` finds the words in that place of the fetched page: in the file history's entry for the current version and in no older one's, or in the field "Other versions".
  `test/plates.test.mjs` names every plate whose page is known to say such a thing,
  with the page's words and their place (`SAID_TO_BE_CHANGED`),
  and fails on one of them that is neither held back with those words nor quotes them,
  on a plate that is held back for it or quotes such words and is not in that list,
  and on a quote of other words.
  **The credit of such a plate says nothing of it.**
  The page that the credit links says that the file was changed and what was changed, the record quotes it, and this site changed nothing in the picture beyond what its credit says.
  **That a turn is no change of the scan is a reading.**
  Since that answer it no longer decides whether a plate is in the pack:
  it decides under which words a record quotes a newer version,
  the turn's entry (`turned`) or what the page says was changed (`changed`).
  `scripts/plates/decisions.json` is the hand review of those plates (56 left out for good,
  three of them files that were found later and stay out for a reason that the ground of the two years does not lift,
  and two files of the first import that were the card's record until another print took its place,
  each with its reason;
  corrected credits;
  who each scan's Artist field names and where each year of death was read),
  and the list of plates that are held back;
  the import reads that list and nothing else of the file,
  the test holds the records to the rest.
  Some of the corrected credits are of files that were found by the bird's name:
  the Moltoni's Warbler's (card 168),
  the Boat-Billed Heron's (card 615),
  the Southern Rough-Winged Swallow's (card 681),
  the Iberian Magpie's (card 514),
  the Andean Cock-of-the-Rock's (card 603),
  the Sulu Hornbill's (card 470) and the Strange-Tailed Tyrant's (card 687).
  The Moltoni's Warbler's page names C. J. Temminck,
  the author of its book,
  in its Author field;
  the work's title page says that its plates are after the drawings of Huet and Prêtre,
  and the plate's leaf at the Internet Archive is lettered "Prêtre.",
  so the credit names Jean Gabriel Prêtre.
  The Boat-Billed Heron's page (card 615) lists six people of its book in its Author field and the plate itself prints who drew it, so the credit names that one.
  The Southern Rough-Winged Swallow's page (card 681) names the author of its book, Richard Bowdler Sharpe, and nobody else, and links the volume at the Internet Archive.
  The Archive's page of that volume says "Plates illustrated by C.W. Wyatt" and gives his life dates,
  and the text of the volume's scan has his initials before "del" at the plate's caption,
  as a machine read them.
  So the credit names Claude W. Wyatt, and so does the line about the ground; the record keeps Sharpe's year as it was read.
  Nobody has looked at the leaf itself.
  The Iberian Magpie's page (card 514) says of its artist "unknown but in old book by Lt Col L Howard Irby".
  The plate itself is signed "A. Thorburn." in the picture, so the credit names Archibald Thorburn, by the name of his page at Wikimedia Commons, a row of the fetch table, which gives his years.
  That the signature is his is a reading: no fetched page says in so many words who painted this plate.
  The Andean Cock-of-the-Rock's page (card 603) lists five names of its book in its Author field, its authors, its printers and, misspelt, the one who put the plate on stone.
  The plate itself prints "J. Smit lith." and names nobody else as having drawn it, so the credit names J. Smit.
  The Sulu Hornbill's page (card 470) names the author of its book,
  Daniel Giraud Elliot,
  in its Author field and nobody else,
  and names John Gerrard Keulemans as the print's creator,
  an illustrator,
  in its structured data.
  The plate itself prints "Keulemans lith" and names nobody else as having drawn it, so the credit names John Gerrard Keulemans.
  26 of the birds the review left out have a record after all,
  of another scan or another plate,
  from a book at the Internet Archive or,
  for the Black Vulture (card 32) and the Crimson Topaz (card 2032),
  of another file of Wikimedia Commons than the one the first import had;
  `again` in that file names each with why the reason for the drop does not hold for it,
  or that it does and the plate is held back,
  and the test fails on a dropped bird with a record that is not there.
- **A plate from a book at the Internet Archive** has the same record, read from other files.
  The source's page is the book's page there and the scan's page, which the credit links to, is the leaf in the book reader.
  `fetched.page` is the book's record (`https://archive.org/metadata/<item>`),
  one row of the table that the plates of a book share (a `book` row, without a card),
  and `fetched.rendition` the picture of the leaf from the book reader (its address asks for a width of 960 pixels and the reader answers with the next size it has:
  the files are 1,011 to 1,892 pixels wide,
  none 960).
  `read` quotes three kinds of place:
  a field of the book's record,
  whole (the title, the contributor, the publisher, the date);
  the text of a scan,
  for a year that only a volume's title page gives and for the heading or the list of names of a plate's account;
  and,
  marked `"on": "plate"`,
  words printed on the plate itself:
  the line that says who drew it and who put it on stone,
  and the name the plate prints for its bird,
  which is what ties the plate to the card.
  `check-fetched.py` finds the first two in the fetched files; the third was read on the fetched picture when the record was written, and no script reads it, which the script says with a count.
  **An old book prints old names.**
  Where the words a plate prints hold neither the card's English name nor its scientific name (53 of the plates from books that have a record),
  `species` in `decisions.json` has a line that says which name ties the plate to the bird and where it stands;
  for 32 of them the record quotes that name under `read.name` from the text of a scan that is in the fetch table (the plate's account in the same volume,
  the volume's own list of illustrations for card 65,
  and a second book for twelve cards).
  Cassin's Finch's plate (65) prints no name of a bird,
  only its number and `Fig. I`:
  the list of illustrations gives that figure as *Carpodacus cassinii*,
  the species word of the card's *Haemorhous cassinii* under another genus.
  A reader who has only the cut,
  the scan and the card's names cannot have such a tie and may hold the plate for its name alone;
  the tie in print that the record quotes answers that,
  and the look at a cut is about the cut and the picture.
  The twelve are cards 305 and 466 and the ten whose plate the British Museum's *Catalogue of the Birds* enters by book, volume and plate number (55, 70, 98, 119, 138, 316, 385, 665, 673 and 708).
  Five of the ten stand there under the card's scientific name.
  The Savanna Hawk's (673), which Temminck's book heads *Falco rutilans*, stands in an account whose list of names has the card's *Buteogallus meridionalis*.
  The Yellow-Headed Caracara's (708),
  whose plate in Spix is lettered *Milvago ochrocephalus*,
  stands in an account whose list of names has the species word of the card's *Daptrius chimachima* under two other genera.
  The Eurasian Marsh-Harrier's (385),
  whose plate in Gould is lettered *Circus rufus*,
  stands among the names of the species the Catalogue heads *Circus æruginosus*,
  and Hartert's *Die Vögel der paläarktischen Fauna* heads the same bird *Circus aeruginosus aeruginosus*.
  The Bullfinch's (55) stands under *Pyrrhula europaea*, which is read as the western race of the card's *Pyrrhula pyrrhula*: that tie is a reading, and its line says what it rests on.
  The line of card 316 says that the last step of its tie rests on Wikispecies,
  which volunteers write:
  its page for the species is a row of the fetch table (a `species` row;
  the other pages of that host in the table are of the plates that print another name than their card's,
  above,
  and of two files found by the bird's name whose lines under `species` say that their tie rests on Wikispecies:
  the Spotted Nothura's (card 684) and the Strange-Tailed Tyrant's (card 687)),
  and the record quotes its "Certhia novaehollandiae (protonym)" under `read.name`.
  The test takes a page of Wikispecies for that and for nothing else: quoted for a bird's name, with a note, by a plate whose line says that its tie rests on it.
  `test/plates.test.mjs` fails on such a plate without a line and on a line that says a name is quoted where none is; that the old name is the card's bird is still a judgement, written down there.
  `evidence.names` is `printed` for these plates: the artists are those the plate prints, each with a year of death quoted from a fetched page.
  What the record states about rights is `pageSays.licence` with the field it stands in.
  Where it gives no such statement,
  `pageSays.rights` says what it does hold:
  `"none"` where it says nothing about rights at all,
  `"notice"` where all it says is a copyright notice,
  which is then quoted under `pageSays.copyrightNotice` with its field and its year.
  Only a ground that rests on years that were read allows either,
  and a notice is taken only beside `us-before-1929` and only of a year before 1929,
  where it cannot matter;
  beside another ground the import says that it is for the site owner to rule on.
  **"No Known Copyright Issues" in the record of a book neither opens nor shuts a plate** (the site owner's ruling).
  It is what a library says of its scan, that it knows of no issue, and not the source's statement that the plate is in the public domain.
  It is recorded as what the record says,
  under `pageSays.licence` with its field,
  and no ground rests on it:
  the import takes it beside a ground that rests on years that were read and refuses it beside `before-1870` and `old-publication`,
  which rest on the source's word,
  so that a record whose only ground would be those words is refused.
  One plate of the pack has such a record: the Red-Legged Seriema's (card 665), from the fifth volume of Temminck's *Nouveau recueil*, which stands on the volume's year, 1838.
  Its credit says nothing of rights: the source said something, and it is no ground.
  **`check-fetched.py` reads the words of a book's record,
  not only the names of its fields**:
  every field of the fetched record that speaks of rights,
  by its name or by its words,
  has to be one the plate's record quotes.
  The import reads no fetched file and cannot know, so a new record is done when both pass it.
  The fifth ground,
  `printed-by-1849`,
  is for plates whose artist's year of death was read nowhere:
  someone in print by 1849 was 16 or older then and nobody is known to have lived past 122,
  so the artist died by 1955,
  more than 70 years ago (the numbers are `PRINTED_BY` and `PAINTER_DEAD_BY` in the import, and the credit prints the two years).
  It asks for one year that was read, not a span and not "c."; twelve plates have it.
  The year is quoted from the volume, or from the plate's own line where a volume binds the numbers of several years (the *Magasin de Zoologie*'s, card 656).
  One of the twelve is a file of Wikimedia Commons,
  the Bananaquit's (card 606):
  its year is quoted from the date field of the file's page,
  which names its author without his years and states the public domain by a box of Project Gutenberg,
  on which no ground rests.
  (The pack has the year of Swainson's death, 1855, from the page of the Crested Oropendola's plate, card 623, and does not count it for this one.)
  (For the four from Spix's *Avium species novae* the record of the volume names an illustrator with his dates,
  "Schmidt, Matthias, 1749-1823",
  and the title page an engraver "M. Schmid";
  whether they are one man is not settled,
  so the year is not counted.)
  **The ground of the two years.**
  The seventh ground,
  `died-by-1955`,
  was answered on 10 December 2026:
  a plate is in the public domain where everyone who painted or drew it died in 1955 or earlier,
  more than 70 years ago,
  and it was published before 1929 (`PAINTER_DEAD_BY` and `PUBLISHED_BEFORE` in the import).
  Both years are read,
  and the record says where:
  the year of death of everyone the credit names,
  under `read.died`,
  on the file's page,
  on the painter's page at Wikimedia Commons or in the record of the book at the Internet Archive,
  each a row of the fetch table;
  and the year of publication,
  under `read.date`,
  on such a page or on the plate itself (`"on": "plate"`).
  The year of publication is one year or a span whose last year is before 1929, and never "c.".
  No year of anyone else the record has may be later than 1955 either.
  Someone the plate's lettering names beside the painter,
  who put it on stone or engraved it,
  and whose year of death was read nowhere,
  is written down under `evidence.others` as the lettering's words and "year not read";
  the credit names none of them,
  and the firm that printed the plate is no artist of it.
  **The ground is for plates that none of the older grounds carries**:
  a plate of the pack keeps the ground it has,
  and a new plate that an older ground carries is written on that one,
  so a painter who died in 1925 or earlier is the `artist` ground's.
  One kind of plate is the new ground's although its painter died long ago:
  one that prints,
  beside who drew it,
  somebody whose year of death no fetched page gives,
  because the `artist` ground asks for a year of everyone the plate prints as its artist.
  The import reads one record and cannot tell which ground would also carry it: that is for whoever writes the record.
  The credit says both years, under the plate and in the list.
  The import takes it only with the two years quoted, and `test/plates.test.mjs` runs it on a made-up plate with each fault.
- **The pictures are cut by `scripts/plates/cut-plate.py`**,
  the survey's cutter,
  in the repository so that a picture can be made again from its scan:
  it finds the paper's colour,
  keeps what is clearly darker or more saturated,
  drops small things (a caption, a plate number) and scales what is left into the card's picture box.
  A pixel of the scan is kept or left out; none is redrawn, recoloured or mirrored, and no model is in it.
  Some plates are then edited by `scripts/plates/style/plate_style.py`, which changes how much of a pixel shows and nothing else ("A plate can be edited after the cut" below).
  A record's `cut` holds what was set for a plate:
  a quarter turn for a plate bound sideways,
  a box for a page that holds more than the plate (Cassin's tint blocks, a sheet with a second print pasted on it),
  and,
  for nine of the files found by the bird's name,
  one of the cutter's own numbers (`threshold` where a pale part of the bird went with the paper, `holeArea` where paper was kept between a bird's legs or a white part of the bird was not).
  Two plates from books have a `holeArea` of their own too, the Dickcissel's and the European Goldfinch's, where the first cut kept bare paper that the drawing closes in.
  One has a `minArea` of its own, the Orange-Breasted Bunting's, where the first cut kept two strips of the page's edge.
  Cassin's Finch's has a box around the lower of its plate's two figures, a `threshold` that keeps the pale belly and a `holeArea` that opens a patch of bare paper.
  Two more have a `threshold` of 30: the Double-Crested Cormorant's, cut from a box that ends the page above the initials under the picture, and the Red-Legged Seriema's.
  A plate whose painted scene was left out has settings of its own (`wash`, `white`, `leaveOut`; see "A painted scene is left out, and the credit says so" below).
  The import takes no 0 for such a number,
  so a plate that was cut with no gap filled at all (the Rufous Hornero's, card 670, and the Golden-Headed Manakin's, 627) says `1e-07`,
  from which the cutter makes the same bytes.
  `cut-plate.py --check <folder>` cuts every picture that has a record again from the fetched files and compares the bytes with the record's `picture`,
  which for an edited plate is the cut the edit starts from and not the pack's file;
  it needs numpy,
  pillow and scipy in the versions of `scripts/plates/requirements.txt`,
  which is why the data test runs it only with `PLATES_FETCHED` set and skips it where they are missing.
  **Every cut has to be looked at**: a white bird on white paper is cut away with the paper, and a bird in a painted scene has no paper behind it, so that the plain cut keeps the scene as a block.
  At least twenty-one plates of the pack are kept with a white part of the bird gone (the Bald Eagle's head, the Maned Duck's flanks, the Manx Shearwater's throat and breast),
  eleven of the plates from books that were cut plainly,
  seven of those whose painted scene was left out and three of those under a licence:
  on the site's white ground the part reads as white,
  and on any other ground it would be a hole.
  The Red-Breasted Merganser's was a twenty-second until it was edited: its flank and collar, which the cut had taken with the white, came back when its painted scene was taken away.
  The Pacific Sea-Eagle's was a twenty-third until it was edited:
  the cut had taken the feathers drawn on its white shoulder,
  thigh and forehead with the white,
  and in boxes round those parts the bird is now what its mask outlines.
  The Andean Condor's was a twenty-fourth until it was edited: the cut had taken the drawing of its ruff and of its pale wing feathers with the white, and the bird is now what its mask outlines.
  The folder's README says how each book's plates were cut and what was seen.
- **A painted scene is left out, and the credit says so.**
  In some books the bird does not stand on bare paper:
  the plate is painted to its edges,
  or the bird stands before a wash of sky or water (Audubon's water birds, Gould's later folios, Buller's *History of the Birds of New Zealand*, *The Book of Birds*).
  The plain cut of such a plate keeps the scene as a block with the bird in it.
  The search of the books at the Internet Archive found 90 such plates,
  and `scenes` in `decisions.json` has a row for each,
  by its card and its leaf,
  with its state:
  12 are in the pack with the scene left out (`in`, with the batch),
  6 were cut with the scene left out and are not in the pack yet (`waits`, with what is to be looked at on the cut first and the settings it was cut with),
  12 were not cut because the bird has a plate already,
  28 because of what was known of the plate before any cutting (the name was read on no picture, several species, a bird that is not whole on the plate, no ground or no credit that could be written),
  and 32 were cut and are `skipped` because the bird cannot be taken out of its painted scene whole,
  each with what was seen.
  One of the 12 was cut all the same:
  the Ruddy Turnstone's leaf of *The Birds of Australia* waited already cut,
  with its scene left out,
  when the bird's plate came into the pack from another source,
  and its row is `skipped` for that plate and says what the cut had left out and lost.
  **A plate can join the list** (answered on 11 December 2026), for a leaf that the search did not list: its row says so (`later`), and no such row is in the list today.
  Such a row has the state `in`,
  its batch and,
  under `later`,
  one sentence on how the leaf came to the list;
  it is of a leaf no other row has,
  and the import holds it to its record as it holds every row that brings a plate in.
  The test types the two numbers of the search once (90 rows of 89 leaves) and counts the rows that were listed later from the list.
  A plate that waits is not in the pack and has no picture in it; a record of its leaf with the plain cut, which the California Scrub-Jay has, is held back.
  The cutter does it,
  with settings that are in the record's `cut`,
  and nothing else does:
  `box` for what a straight line can leave out,
  `wash` for places in a painted sky or water (what is drawn in a colour between the paper's and the wash's own is left out like the paper),
  `white` for a pale part of the bird that would go with the wash,
  and `leaveOut` for a small rectangle that holds,
  among what is kept,
  a mark of the print (a figure number of the caption, the painter's initials, a signature) or a piece of the scene that the wash step left (birds of a far flock, a streak of far water).
  Such a rectangle can lie a pixel or two from the bird and is never over a part of it, and where it crosses ground that is kept it leaves a straight edge.
  What the rectangles of a cut hold is said plate by plate, in the plate's row of `scenes` while it waits and in the folder's README once it is in the pack; two plates of the pack have one today.
  A pixel of the scan is kept or it is not, with the soft edge every cut has: none is redrawn or recoloured, and no model is in it.
  What is left is the bird with its perch or the patch of ground it stands on.
  **Such a plate is not the plate as it was printed, so it says so.**
  Its record has `"scene": "removed"`,
  its credit in `plates.json` has `scene`,
  and the credit reads "Edited for Wingsearch: painted scene removed." right under the artist,
  the work and the year,
  on the bird's page and in the credits list (`SCENE_TEXT` in `plates.service.ts`).
  The import holds the record and the list to each other:
  a row that brings a plate in is refused unless the record of that leaf says `scene`,
  and a record that says `scene`,
  or whose cut names a `wash` or a `leaveOut`,
  is refused without the row.
  **It is another field than the `edit` of a plate that was edited after the cut** ("A plate can be edited after the cut" below),
  and another line of the credit:
  there a mask marks the bird and the credit says what was done after the line where the scan is from;
  here the cutter itself left the scene out and nothing was done after the cut.
  **A plate can have both** (answered on 11 December 2026): the cutter leaves its painted scene out and the plate is then edited after that cut.
  Its record says `scene` and has an `edit`,
  and its credit says both:
  the scene's sentence under the artist's line and the edit's line after the line where the scan is from,
  or,
  where the scan is under a licence that asks for credit,
  both in the brackets of the licence's line,
  in the order they were done.
  The test holds a plate that says `scene` to one of two things: without an `edit` its picture is the cutter's own, and with one the edit has the bird's mask and the credit says what the edit did.
  Two plates of the pack have both (the Plains-Wanderer's,
  card 325,
  and the Purple Heron's,
  card 415:
  "The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026",
  in the folder's README):
  the cutter left the painted scene out,
  and the plate was edited after that cut;
  the record says each (`scene`, and `edit`).
  **No kept pixel is changed, and that is measured.**
  The cutter scales what it keeps once, to the card.
  For every plate whose record says `scene`,
  `cut-plate.py --check` scales the scan itself the same way and requires every pixel of the card that is kept whole to have exactly the scan's colour (`kept_as_scanned()`).
  A pixel at an edge of what was kept is a mix of kept and left-out pixels by its nature and is not compared.
  For the 12 such plates of the pack, 288,771 of the 525,947 pixels the cards draw are kept whole (54.9%; from 19.1% to 73.7% a plate), and none of them differs.
  For two of them the card draws an edit of that cut (the Plains-Wanderer's, card 325, and the Purple Heron's, card 415):
  the measure is of the cutter's own cut,
  which the record pins under `picture`,
  as it was before the edit.
  **The measure does not say that the whole bird was kept**:
  what has the colour of the paper,
  or a colour between the paper's and the wash's,
  is left out,
  and a white or pale part of a bird that has such a colour is see-through or thinned on the cut.
  That is what the look at each cut is for.
  The file is then written as a WebP of quality 80, like every picture of the pack, which is not lossless: the comparison is of the picture before that step.
  **Every cut was judged against its scan a second time,
  apart from the choosing of its settings**,
  by the list the folder's README has:
  the whole bird (a white or pale part of it can be see-through, inside its outline),
  no sky and no scene beyond a perch or a patch of ground,
  no rim of paper or scene colour,
  no kept pixel of another colour than the scan's,
  the card's bird at the size of a card,
  no caption,
  plate number or signature,
  and a box that is the bird's.
  A cut that failed was made once more,
  and a plate whose second cut failed,
  or that no setting of the cutter cuts whole,
  is `skipped` with what was seen (one of the plates that wait,
  the California Scrub-Jay's,
  was given up at its second cut for the painter's initials and cut a third time once the cutter had `leaveOut`).
  A cut is never repaired by hand, and a new plate of this kind goes the same way: a row under `scenes`, the settings in the record, `scene` in the record, and a second look at the cut beside its scan.
  The sentence about the edit is English in every language until a translator has written it.
- **The page frames the bird**, and for that every picture is measured.
  `node scripts/plates/plate-boxes.mjs` reads each picture of the pack and writes `src/assets/data/plate-boxes.json`,
  the box around the pixels of each picture that are not fully transparent (left, top, width, height),
  and `src/app/page-plate/plate-frames.json`,
  the height of each plate's frame on a card's page (see "A bird's page" for the rule and for why there are two files).
  **Run it after the import whenever a picture is added,
  taken out,
  cut again or edited** (an edited picture has another box);
  `--check` writes nothing,
  and `npm run test:data` fails until the two files are what the pictures give.
  It needs Node and nothing else.
  Which pixels are drawn is read from the file's own bytes by `scripts/plates/webp-alpha.mjs`,
  a reader of the alpha of a WebP file (the container, and the lossless image that the alpha is stored as),
  because the repository has no library that reads a WebP and the data tests run before a browser is installed.
  `test/plate-boxes.test.mjs` reads every picture with it, and `e2e/plate-frame.spec.ts` asks a browser for the same boxes on every build, so a picture the reader reads wrongly fails there.
  The import itself is unchanged and knows nothing of the boxes.
  No picture is written, redrawn or changed: the box is measured, nothing else.
- **The larger picture.**
  A picture of the pack is made for the card,
  and a card's page draws the bird larger than the card does:
  up to 322 CSS pixels wide on a phone 390px wide,
  from a file that has at most 355 pixels for it,
  on a screen with two or three device pixels to a CSS pixel.
  So a plate can have a second file, `src/assets/cards/birds-plates/large/<id>.webp`, which the page's plate draws on such a screen (see "A bird's page") and nothing else ever asks for.
  442 of the 575 plates have a larger picture: 442 from the scan's own pixels and none enlarged by an upscaler.
  133 keep the card's picture:
  9 whose scans have hardly more of the bird than the card's picture,
  and of which an enlarged picture did not pass what is below,
  and 118 that were edited after the cut and have no larger picture of their edit.
  The other 6 came into the pack after the larger pictures were made and have none yet (cards 65, 99, 627, 656, 665 and 673): their pages draw the card's picture on every screen.
  Together they are 34.2 MB, 77 kB a plate and 220 kB at the most.
  - **It is the bird's box alone**,
    without the card-shaped canvas:
    the cutter's cut-out,
    from the same pinned scan with the record's same settings,
    fitted into 644 by 1020 pixels (`PAGE_BOX` in `cut-plate.py`: twice what a phone 390px wide draws of a bird).
    **It is never larger than the bird is in the scan** (a scale of 1 at most, which the import and `test/plates-large.test.mjs` hold on every record),
    it is made smaller with the cutter's own resize (Pillow's Lanczos) and nothing else is done to it:
    no sharpening.
    A plate has one only where it is at least a quarter wider than the bird is in the card's picture (`WORTH`).
    A plate whose painted scene the cutter left out is cut with the same settings for both files, so its larger picture leaves the scene out too: the twelve such plates of the pack have one.
  - **A plate that was edited after the cut has the larger picture of its edit, where a look passed it.**
    What its card shows is the edit's picture (`edit.picture`), and the cutter's cut-out alone is the plate as it was before the edit: with its painted scene, its frame or the hard edge of its perch.
    So the larger picture of such a plate is written by the tool that made the edit (`plate_style.py large`, in `scripts/plates/style/`):
    from the same scan,
    with the same operations and the same pinned masks,
    as one edit at the scan's size whose last step scales a part of the plate to the page's size where `to_card()` scales it to the card.
    No model runs, and nothing is sharpened or painted.
    **It holds exactly the part of the plate that the card's picture shows**,
    which is the box `plate-boxes.json` has for the card,
    because that box is where the page lays it:
    made as small as the card's picture and laid there,
    no such picture is more than 0.229 of a card's pixel from the card's own at an edge.
    A picture of everything the edit keeps of the scan, which can be some rows more where the end of a fade leaves no pixel in the card's picture, would have lain up to 3.497 pixels of the card off.
    Its size and its quality are the pack's rule, and the record pins it under `large`, beside the `edit`.
    `plate_style.py check` makes every one again byte for byte, and with `--green` it measures the picture's colours and its opacity at its own size against the scan's.
    The import holds the file to its entry and refuses an upscaler's name on it; it reads no scan, so it cannot tell whether the pinned picture is the edit's.
    `cut-plate.py --check` cuts no such picture and fails on an entry that pins the cutter's own cut-out.
    87 of the 205 plates that were edited after the cut have the larger picture of their edit.
    15 have a scan that gives none worth its file.
    **Each of the other 190 was looked at before it came in**,
    because a larger picture shows a fault of a mask's edge two to three times as large as the card does:
    as a phone with three device pixels draws it,
    on white and on a dark ground,
    beside the card's picture and the scan,
    and closer at the outermost points,
    along the prompt boxes,
    at the seams between two masks and at every foot,
    by a reader who had not made it (a fresh run of a language model that was given the pictures and the questions and nothing else).
    One with a fault that shows on white at that size is not in the pack,
    also where the card's picture has the same fault smaller:
    the look kept 103 out,
    and their pages draw the card's picture on every screen.
    A piece of the scene,
    or what is left of a part of the bird that the cut took for paper,
    that stands free on white beside what shows of the bird is such a fault,
    also in a picture that every look passed.
    `test/plates-large.test.mjs` names them and fails on a larger picture of one of them, so such a picture comes back only with a new look.
    Five of them (cards 313, 402, 432, 484 and 618) came into the pack with a fault that each one's row of the table of edited plates names and were not looked at at that size:
    no larger picture of theirs was made for the pack.
    **A new edit, or a changed one, gets its larger picture made, looked at and pinned again** (`plate_style.py large --pin`), or taken out (`--take-out`).
  - **It is written at the WebP quality of its kind** (`quality()` in `cut-plate.py`),
    where the card's pictures are written at 80:
    45 where it was made smaller than the bird is in the scan (`LARGE_QUALITY`),
    70 where it has the scan's pixels as they are (`WHOLE_QUALITY`),
    and 80 where an upscaler enlarges it (`ENLARGED_QUALITY`).
    At 80 the pictures of the scan's own pixels came to 50.6 MB, and they were to stay under 40.
    At about the same bytes a lower quality was closer to the scan,
    drawn as a phone draws it,
    than fewer pixels (measured on 23 plates),
    and the two numbers were weighed on all 456 pictures the pack then had (the folder's README has both tables).
    At these qualities every one of them is closer to the scan in brightness than the card's picture is; the plates that came later were not weighed.
    **The data test fails at 40 MB,
    and the pack is close to it**:
    a new plate whose larger picture would not fit gets none,
    and its page draws the card's picture,
    until the site's owner raises the bound or lowers the qualities for every picture.
  - **The record pins it** under `large`: the picture's size, its bytes and its SHA-256, and the size of the bird in the scan.
    `cut-plate.py <scan> <out.webp> --large <out-large.webp>` writes it with the card's picture and prints that entry; `cut-plate.py --check` cuts every one again and compares the bytes.
    The import refuses a larger picture without an entry, an entry without its picture, a picture that is not the one pinned, a scale above 1 and a size that is not what the rule gives.
    A plate's credit in `plates.json` says `large` (`scan` or `upscaled`), which is how the page knows that there is one.
  - **Where the scan is small an upscaler may enlarge the cut-out**: where the scan has less than two thirds of `PAGE_BOX` (`UPSCALE_BELOW`), or too little for a larger picture of its own pixels.
    52 plates were of that kind when an enlarged picture was made of each, and **none of them has an enlarged picture today**: every one that was made failed one of the checks below.
    The script, the rule and the credit's line are there for an upscaler that passes them.
    `scripts/plates/upscale-plate.py` enlarges the cut-out twice with Swin2SR's network for "classical image super-resolution" (github.com/mv-lab/swin2sr,
    release `v0.0.1`,
    Apache License 2.0;
    the folder's README has the file,
    its SHA-256 and the licence's lines),
    which was trained to give back a photograph that was made half as large and not to look sharp.
    It was chosen among seven weight files on a sample of twelve plates because it changes the picture least.
    **Such a picture is the only kind in the pack that holds pixels that are not the scan's**, so three things hold each of them.
    Made small again to the scan's size it has to be the scan's cut-out:
    closer to it than the cut-out's own plain enlargement,
    written the same way,
    over the whole bird and in every block of 8 by 8 pixels (`SMALL_AGAIN`; the two numbers are in the record).
    Its outline is the cutter's: the transparency is the cut's own mask at the larger size, and nothing is drawn outside it.
    And every one is looked at beside its cut-out for anything added,
    repainted or changed in kind,
    by two readers who know nothing of each other (each a fresh run of a language model that is given the two pictures and the question and nothing else),
    and a finding of any size by either keeps it out.
    It also has to be clearly sharper than the plain enlargement (`HELPS`).
    A plate that fails any of these has no enlarged picture.
    Of the 52 plates 2 failed the numbers and 1 was not clearly sharper,
    and a look kept the other 49 out,
    for the grain of a print,
    a checker of pixels without a direction,
    drawn as hatching,
    as bars or as a net,
    which the numbers cannot see.
    **The look has to be close.**
    The first one showed the parts of a picture at twice the size, kept 33 out and passed 16, which were in the pack for a time.
    At that size a checker of single pixels and fine hatching look alike.
    A look at eight times the size, at the places where the enlarged picture has the most fine texture that the cut-out lacks, found the same change in all sixteen, and they were taken out.
    `test/plates-large.test.mjs` names the 49 and fails on an enlarged picture of one of them, so that one comes back only with a new look.
    A plate under a licence that asks for credit is never enlarged,
    and the import refuses a record that says it was:
    its credit says what this site changed and that nothing in it was drawn,
    and an enlarged picture holds pixels that are no pixel of its source.
    `cut-plate.py --check` holds an enlarged picture without the network:
    by its SHA-256,
    by its outline and by the two numbers measured again;
    the import and the data test hold it by its SHA-256 and by the numbers its record gives.
    **The weights and the network's code are not in the repository**,
    and nothing downloads them;
    the script reads the weights as numbers only (`weights_only=True`) and is run where it can reach no network (the README has the command).
  - **An enlarged picture says so**:
    "Upscaled for Wingsearch" is the last line of the credit under the plate,
    on the screens that are given that picture,
    and of the plate's row in the list of credits,
    on every screen.
    The words of the credit that were there are unchanged.
    The card, the list's tiles and the daily puzzle show the card's picture, which is the scan's pixels, and say nothing new.
    In another language the line is English until a translator has its row, and says so (`[appEnglish]`), in both places.
    No credit has the line today,
    and the tests show it on stand-ins:
    a record the data test makes up,
    and in the browser the plates with a small scan,
    whose credits the test marks as upscaled in the answer to the page's request for them.
- **A licence that asks for credit.**
  The site owner allowed plates under CC BY and CC BY-SA on 4 December 2026,
  on three conditions:
  the credit in both places (under the page's plate and in the credits list),
  "adapted" in the credit where the picture was cut,
  and nothing under a licence with NC or ND or under a licence that is not clear.
  **Since 9 December 2026 the pack can also take a picture under an older version of the ShareAlike licence,
  a person's own picture of our own time and a licensed picture that is edited after the cut;
  no plate came in with that.**
  Asked on that day, for every bird's page: free bird art in the plates' painted style, edited to the plates' standard, with the credit line the plates have, and never anything whose licence is unclear.
  Answered the same day: bird art under CC BY-SA, yes.
  Each such plate carries its own credit and "CC BY-SA 4.0" with a link, and this site's cut or edit of it is marked as published under CC BY-SA 4.0 too.
  Only those image files carry it, and nothing else on the site changes licence.
  Public domain, CC0 and CC BY stay first choice where a bird has both.
  No model-made pictures, nothing painted in, the bird not altered.
  A record can hold a `licence`: its short name, its version, the address of its text and the `author` the licence asks to be named.
  It stands beside a `ground` where the page states both, a public-domain mark for the plate and a licence for the scan, and in the place of one where the page states the licence alone.
  `ALLOWED_LICENCES` lists licences by version: CC BY 2.0, 2.5, 3.0 and 4.0 and CC BY-SA 2.0, 2.5, 3.0 and 4.0.
  A licence joins it only once its text has been read: the folder's README has the table of the texts as they were fetched and quotes, for each thing a credit must say, the clause that asks for it.
  CC BY-SA 1.0 is not listed, because its text lets a changed work go out under 1.0 alone.
  The import refuses,
  each with a message that names the field:
  a licence that is not listed;
  any licence with NC or ND,
  in the record or on the page;
  a record without the name,
  the version,
  the address or the author;
  an address that is not the licence's own;
  a page that states a licence the record lacks,
  another than the record's,
  a second one beside it,
  or one without its version;
  and a licence or an author that no quoted words of the page name (`read.licence`, `read.licenceAuthor`),
  the author as a whole name and not as a part of a longer one.
  **What stands after a licence's version is part of the licence.**
  A port is the licence as the law of one country has it (`CC-BY-2.0-DE`, "Creative Commons Attribution 2.0 Germany", `…/licenses/by/2.0/de/`):
  another text at another address,
  so it is not the listed licence and none is listed;
  "Generic",
  "Unported" and "International" name the text that is no port.
  A port's code is also read after a space in small letters,
  which is how Wikimedia Commons writes the short name of a port (`CC BY-SA 3.0 de`),
  where the statement ends with it,
  and in brackets (`CC BY 2.0 (DE)`).
  **A page with more than one offer.**
  One tag that offers several versions (`CC-BY-SA-4.0,3.0,2.5,2.0,1.0`) is one offer:
  the picture is taken under 4.0 where that is among them and under the newest of them otherwise,
  and a record that names another of them is refused.
  A page that offers the GNU Free Documentation License beside a Creative Commons licence is taken under the Creative Commons one, and the record quotes the page's words for both.
  Two licences of different names on one page (CC BY beside CC BY-SA) are refused as unclear.
  The rule reads Creative Commons BY licences,
  by their tag,
  their name in words or the address of their text,
  CC0,
  and the GNU Free Documentation License only to require its quote;
  no other licence that asks for credit.
  The 38 plates that came in this way are scans the Biodiversity Heritage Library put on Flickr under CC BY 2.0, of plates that are in the public domain themselves.
  The author their credit names is that library, in the words of each page's Credit field and Flickr review; the artist stays in the credit's first line.
  **Whose work, and whom to name.**
  `licence.of` is `"picture"` for a person's own picture and left out for a scan.
  A person's own picture is credited to whom the page's author field names (`read.licenceAuthor` has to quote a field called Author, Artist, Creator or Photographer),
  has no ground,
  and is refused where its page states a public domain beside the licence or names somebody else the file comes from.
  **A page that states CC0 beside a licence is out whichever way its record is written**:
  a record with a `licence` is refused where the page's statement or the words quoted for the licence state CC0,
  however the page writes it,
  for a person's own picture,
  an account's own work and a scan alike,
  and a record on the ground `cc0` is refused where its page states a licence that asks for credit.
  CC0 comes before every licence, and a page that states both does not say clearly which the picture is under.
  The same author-field rule holds for any file, a scan too, whose licence stands in the words "I, the copyright holder of this work".
  Where the page names that holder only as the account that put the file there,
  the record says `"holder": "account"` and credits the account's name as the page prints it,
  **if nothing else on the page speaks against it**:
  the import then asks for those words of the page (`read.licence`),
  for the source field's "Own work" (`read.ownWork`),
  and refuses a public-domain statement beside the licence and another source (`scan.by`).
  That is what lets in an old plate that somebody scanned and offers as their own work with nothing else on its page.
  **Both fall where the plate itself stands on a ground** (answered on 10 December 2026).
  A record whose page speaks as the holder of the file,
  and names that holder only as the account,
  may hold a ground and a licence together:
  the ground carries the plate,
  and the credit names the library the page gives as the scan's source (`scan.by`, quoted under `read.scanBy`),
  the account and the licence,
  with its version and the link to its text.
  Where the page gives no library the record quotes the words of its source field that say that the file is the uploader's own work (`read.ownWork`).
  Beside a ground that rests on years that were read such a page need not state the public domain; a ground that rests on the source's own word still asks for that word.
  A ShareAlike licence is offered on as for any other plate (`licence.offered`), and the picture's files are rows of the list beside the pictures.
  Without a ground such a record is refused as before, and so is one without the library its page names, without the account's name or under a version or a port that is not listed.
  The import reads the record and no page, so that the page's author field names nobody else is for whoever writes the record.
  That the holder's words are quoted wherever the page has them is held where the fetched files are: `check-fetched.py` refuses a record with a licence whose fetched page has them unquoted.
  `licence.title` and `licence.notice` hold the title the page gives the picture and the copyright notice it carries,
  each quoted (`read.licenceTitle`, `read.licenceNotice`) and left out where the page has none.
  **ShareAlike: under which licence this site's picture goes out.**
  `licence.offered` says it,
  and it is the import's rule (`offered_under()`),
  never typed freely:
  CC BY-SA 4.0 for a source under CC BY-SA 2.0,
  2.5,
  3.0 or 4.0,
  because the text of each older version lets a changed work go out under a later version (the README quotes each clause).
  The import refuses a record whose `offered` is anything else, and an `offered` on a licence without ShareAlike.
  **The list of the files.**
  The import writes `src/assets/cards/birds-plates/share-alike.txt`:
  every picture file that is offered under a ShareAlike licence (the pack's file of such a plate, which for an edited plate is the edited picture, and its larger picture),
  with its card,
  its author,
  its title,
  its source,
  the source's licence,
  the licence it is offered under and what was changed.
  It is generated from the records and from nothing else,
  `--check` and `test/plates.test.mjs` fail on a list that is not what the records give,
  the build serves it beside the pictures (`tools/card-pages/share-alike.test.mjs`),
  and the front README names it under "License" with the sentence that nothing else changes licence.
  **It lists no file today.**
  **The order of choice.**
  Public domain and CC0 first, then CC BY, and a ShareAlike licence only where none of those fits the bird.
  The import sees one record a card and cannot look,
  so a ShareAlike record holds `licence.freer`,
  one line on which freer pictures of the bird were looked at and why none was taken,
  and is refused without it.
  For the 38 under CC BY 2.0 the records hold no other scan of the same plate, and nobody searched the sources for one.
  **The licence's line** is one of four sentences,
  `LICENCE_LINES` in `plates.service.ts` (a scan or a picture, with a title or without),
  "Adapted (cut to the card) from a scan by Biodiversity Heritage Library under CC BY 2.0.",
  with the licence's name as the link to its text.
  It is the same line under the page's plate and in the plate's row of the credits list (`licenceWords()` writes both),
  and a translatable string with `{what}`,
  `{title}`,
  `{author}` and `{licence}` where what was changed and the names go;
  a translation that has lost one of its places is not used.
  What stands in the brackets is everything this site did,
  in the order it was done:
  "cut to the card" (`CUT_TO_THE_CARD`),
  "painted scene removed" where the cut left a painted scene out (`SCENE_CHANGED`),
  and the words of the edit where the picture was edited after the cut.
  **A licensed picture may be edited by the pack's tool** (the import no longer refuses an `edit` beside a `licence`),
  and then has no separate line "Edited for Wingsearch":
  what was changed is said once,
  in the licence's line.
  A licensed picture whose painted scene was left out has no line "Edited for Wingsearch: painted scene removed." either,
  for the same reason;
  the list of ShareAlike files says what was changed in the same words and the same order.
  A change of colour (`levels`) stays refused for every plate, and an upscaled larger picture for every licensed one.
  The page's copyright notice is printed after the sentence as the page writes it.
  For a ShareAlike licence the line ends "This adapted picture is offered under CC BY-SA 4.0."
  (`OFFERED_UNDER`), with that licence's name as the link to its text.
  **It never says "the same licence"**: for a source under 3.0 that would be untrue.
  "Adapted" is said of every licensed plate.
  No such picture is drawn in, filled, repainted, recoloured or mirrored, and the list's third paragraph says so.
  Three of them are edited after the cut,
  the White-Tipped Dove's (card 706),
  the Andean Cock-of-the-Rock's (card 603) and the Blue-Grey Tanager's (card 612),
  whose licence's line says what was done,
  and none is a plate whose painted scene was left out.
  No plate of the pack is under CC BY-SA today, and no plate is held back for such a licence.
  The Black Vulture's plate of the first import (card 32) was held back for a page that offers the scan under CC BY-SA 4.0 as the uploader's own work;
  the card's plate is now another print of the same engraving,
  a file that states the public domain and no licence,
  and the file that was held is listed under `drop` in `decisions.json`,
  with `again` saying which print is the card's.
  The Crimson Topaz's plate (card 2032) went the same way on that day:
  the file of the first import was held back because it was changed after the scan was made,
  and the card's plate is now another print,
  a file whose history lists one version.
  The tests show such credits with made-up plates (`e2e/made-up-licensed-plate.mjs`):
  a museum's scan that rests on its licence alone,
  a person's own picture under CC BY-SA 3.0,
  the same edited,
  one whose page names only an account,
  one under CC BY 4.0 and one under CC0.
  **The pack's note and the list's first paragraph are worded for both kinds**:
  "plates from old bird books and, where a credit says so, newer pictures by their makers, each in the public domain or under a free licence that its credit names".
  They said "all in the public domain" until 9 December 2026.
  `test/plates.test.mjs` holds every plate to a ground or a listed licence and every credit to naming the one it rests on.
  **A painting of our own time stands under the option's name "Historical plates"**, which was not changed: that is the site owner's to rule on before the first such picture comes in.
- **Every value a credit shows is quoted from a fetched file.**
  The files of Wikimedia Commons,
  renditions and file pages,
  were fetched on 4 December 2026 (five files on 5 December:
  the Red Avadavat's rendition,
  the file page and the rendition of the American Bittern's wider scan,
  and of the files found after the first nineteen the Amazon Kingfisher's and the Willow Tit's renditions;
  and on 9 December the file pages of the 16 files that came into the pack that day,
  which were fetched again to be read as they stood then;
  26 files on 9 and 10 December,
  of the eighteen plates that came on the 10th;
  five file pages on 9 December,
  of the five plates whose pictures were cut on 10 December and whose rows name a fault that stays,
  and on 10 December the Chiloé Wigeon's rendition and the Spoon-Billed Sandpiper's rendition;
  eleven files on 5 and 11 December,
  of the eight plates told under "The plates that were edited on 11 and 12 December 2026" in the folder's README;
  one file page on 11 December,
  of the one plate whose picture was cut on 11 December;
  two file pages on 11 December,
  of the two plates whose pictures were cut on 12 December,
  and on 9 December the Blue-Grey Tanager's rendition,
  and on 10 December the Nicobar Pigeon's rendition;
  three file pages on 9 December,
  of the three plates whose pictures were cut on 10 December,
  and on 5 December the Marsh Seedeater's file itself,
  and on 10 December the Ruddy Turnstone's rendition;
  two files on 11 December,
  of the one plate told under "The plate that was edited on 12 December 2026" in the folder's README),
  each once (the pictures of the first 400 were cut on 3 December from an earlier fetch of the same bytes,
  which the folder's README says and each record's hashes hold;
  those of the first 20 files found later were cut on 5 December from the files of the table,
  the American Bittern's,
  from its wider scan,
  on 6 December,
  and those of the files found after these 20,
  16 in all,
  on 7 December,
  and those of the 16 files that came on 9 December on that day,
  and those of the eighteen that came on 10 December on that day,
  and on 10 December those of the five files whose rows name a fault that stays,
  and those of the eight plates told under "The plates that were edited on 11 and 12 December 2026" on 11 December,
  and those of the one file that follows on 11 December,
  and those of the two files that follow on 12 December,
  and those of the three files that follow on 10 December,
  and that of the one plate told under "The plate that was edited on 12 December 2026" on 11 December),
  the leaves and records of the books at the Internet Archive from 4 to 12 December,
  two of them on the 8th (the Archive's page of the volume that the Southern Rough-Winged Swallow's file page links and the text of that volume's scan),
  one on the 10th (the record of the book that the Iberian Magpie's plate is from),
  and two on the 11th (the leaves of two plates),
  and the last on the 12th (the leaf of the Yellow-Headed Caracara's plate),
  and `scripts/plates/fetched.tsv` lists every file with its address,
  the time,
  its size and its SHA-256,
  the pages of people and books a record quotes and the one page of Wikispecies included.
  A record names its two rows and quotes, under `read`, the page's words for the artist, the work, the date, each year of death, where the scan comes from, and the licence and whom it asks to be named.
  What no fetched page states is not shown:
  no work,
  "before" the artist's year of death where the page's date is a catalogue's bracket,
  no name for where a scan comes from where the page gives only an address.
  `scripts/plates/check-fetched.py <folder>` finds every row's file and every quoted passage in a folder that holds the fetched files (they are not in the repository),
  and with `PLATES_FETCHED=<folder>` the data test runs it.
  **A new record needs both**: the rows and the quotes; the import refuses it otherwise.
- **A plate can be held back.**
  It keeps its record,
  and one line under `held` in `decisions.json` names it with the reason and what the reason rests on:
  the page's words,
  the licence the page states,
  or what a look at the cut showed (`seen`).
  The next run of the import takes its picture out of the pack, and its credit and its place in the index go with it; the counts on the site are computed from those.
  Taking the line out and running the import with the folder that holds the picture brings the plate back, and only the picture the record pins.
  15 are held back:
  5 whose file was changed after the scan was made (the page says so, in its file history or, for card 303, in its "Other versions" field),
  2 whose file carries a copyright notice in its embedded data (one of 2012, and one that names the library that gave the scan with "all rights reserved", in data that dates itself to 2012),
  1 whose page states a licence that asks for credit while its record does not hold the credit yet (the Many-Colored Fruit-Dove's,
  card 312,
  under CC BY 2.0:
  it was found by the bird's name,
  and its record was written while the pack could credit no licence),
  2 whose page says that the plate shows another bird than the card's (the Emu's,
  card 286:
  its page says the plate is "of (Dromaius parvulus) which is now a synonym of the Kangaroo Island Emu (Dromaius baudinianus)",
  and that "the specimen was later shown to come from King Island instead") and (the Willow Tit's,
  card 445,
  which was found by the bird's name:
  its page says that the plate shows a Coal Tit above and the Willow Tit below,
  the plate prints one title over both figures and no word at either,
  and the scan's right edge cuts the lower figure's tail and wing),
  1 whose cut loses a pale bird with the paper,
  2 whose bird cannot be taken out of its painted scene whole,
  1 whose cut with the painted scene left out is not in the pack yet (the California Scrub-Jay's, card 583),
  and 1 held to be looked at again.
  The three that are held back for their painted scene are plates from books that had a record before the painted scenes were gone through:
  the plain cut,
  which the record pins,
  keeps the scene as a block;
  with the scene left out a part of the bird is lost on two of them,
  and the third's cut waits to be looked at (see "A painted scene is left out, and the credit says so" above).
  **The sentence names a reason while a plate is held back for it, and no longer.**
  `test/plates.test.mjs` looks for it with a clause for each reason that holds a plate back today and for no other,
  and holds the paragraph of numbers and the list of the reasons in the folder's README in the same way.
  The sentence a visitor reads in the list of all credits has to be the one that the held list and the list of painted scenes give:
  a clause for each reason that holds a plate back,
  and none for a reason that has lost its last plate.
  So the change that takes the last plate of a reason out changes that string, by the pack's way for a string that is reworded.
  **Two of the reasons hold no plate back by themselves any more** (answered on 11 December 2026).
  A file that was changed after the scan was made may be shown where its record quotes what its page says was changed (above).
  And a row of a file's embedded data that names a holder of a copyright holds no plate back,
  a photographer's of the scan no more than a library's:
  what is in the public domain is the plate,
  and the plate's own ground decides.
  A record quotes such a row as the page has it (`pageSays.embedded`),
  `check-fetched.py` finds every quoted row in the table of embedded data on the fetched page,
  and refuses a record of a plate that is not held back whose page's table has a row that speaks of a copyright that the record does not quote,
  and the import takes a record with such a row only on a ground that rests on the plate itself,
  which is every ground of the pack but `cc0`,
  and refuses it on a licence alone.
  The plates that are still held back for these two reasons wait for their plate.
  **A plate that the pack's files hold can be held back to be looked at again.**
  Its line begins "The plate is to be looked at again." and says what is to be looked at, in the reason and under `seen`.
  It is the one reason that the list of all credits has no clause for; the folder's README and this file count it while a plate is held back for it.
  A plate whose painted scene the cut left out keeps its row of `scenes` while it is held back this way,
  with the state `in`:
  the row says that the plate was brought in,
  and the line under `held` that it is out for now.
  A plate of a bird that the hand review dropped keeps its line under `again` while it is held back this way:
  that line says "held back for that" of a plate that is held back for what the bird's first file was dropped for,
  and of no other.
  **A plate may show the female alone where its sheet has no other figure, with a credit that says so** (answered on 11 December 2026).
  Its record says `"shows": "female"`, quotes the words that rests on under `read.shows`, which have a word for the female, and its credit says it once.
  Where the sheet letters the word,
  the record gives the plate's lettering with its word for the female as the name the plate prints (`printedName`),
  so the credit says it in the sentence it has for a printed name,
  "The plate names this bird Botaurus lentiginosus.
  Female."
  Where the sheet letters no word for her,
  the quoted words are a fetched page's,
  the import writes `shows` into the plate's credit,
  and the credit has a sentence of its own after everything it says of the ground and of the bird's name,
  "The plate shows the female."
  (`SHOWS_FEMALE` in `plates.service.ts`, the sixth sentence of `groundFacts()`).
  That sentence is a row of the translators' sheets that no language has translated, so every other language shows it in English and says so.
  The import refuses the field without quoted words,
  with quoted words that have no word for the female,
  a printed name without the sheet's word for the female where the sheet letters one,
  and a printed name with such a word where the sheet letters none.
  The two plates of the pack that show another plumage than their card's picture brings to mind,
  the Barred Antshrike's (card 607) and the Red Avadavat's (card 416),
  have no such field:
  no record that was in the pack was changed for this.
  **The pack also has birds in a scene that nobody edited**:
  the first import had at least 22 plates,
  files of Wikimedia Commons,
  whose bird stands in a vignette of ground,
  water and sky that the survey's cutter kept (the American Oystercatcher, the Common Kingfisher, the Snowy Owl).
  125 plates of that kind have had their scene taken away since (the American White Pelican's,
  the Anhinga's and the American Bittern's first,
  and fifty-seven more that the table of the folder's README names,
  the House Sparrow's,
  the Common Kingfisher's,
  the Common Snipe's,
  the Black Swan's,
  the Snowy Owl's and the American Oystercatcher's among them,
  and fourteen that were found later by the bird's name,
  the Harpy Eagle's,
  the White-Headed Duck's and the Yellow-Eyed Penguin's,
  the Jabiru's,
  the Red-Crowned Crane's,
  the Southern Rough-Winged Swallow's and the Sungrebe's,
  the Boat-Billed Heron's,
  the Least Seedsnipe's,
  the Magenta Petrel's,
  the Mute Swan's,
  the Philippine Eagle's and the Sandwich Tern's,
  and the Amazon Kingfisher's,
  and sixteen that came on 9 December 2026,
  the Brahminy Starling's,
  the Brazilian Merganser's,
  the Eurasian Coot's,
  the Great Eared Nightjar's,
  the Great Kiskadee's,
  the Greater Rhea's,
  the Inca Tern's,
  the Italian Sparrow's,
  the Large-Billed Crow's,
  the Olive-Backed Sunbird's,
  the Paradise Tanager's,
  the Pheasant Coucal's,
  the Red-Vented Bulbul's,
  the Sunbittern's,
  the Wattled Jacana's and the Zebra Dove's,
  twelve of which had no painted scene either,
  and eight that came on 10 December 2026,
  the Bali Starling's,
  the Iberian Magpie's,
  the Black Noddy's,
  the White-Tipped Dove's,
  the King Vulture's,
  the Wood Stork's,
  the Andean Cock-of-the-Rock's and the Crimson Topaz's,
  and seven more of that day,
  the Crested Oropendola's,
  the Firewood-Gatherer's,
  the Hoatzin's,
  the Muscovy Duck's,
  the Red-Necked Avocet's,
  the Scaled Quail's and the Sulu Hornbill's,
  six of which had no painted scene either,
  and five whose pictures were cut on 10 December 2026 and whose rows name a fault that stays,
  the Baya Weaver's,
  the Chiloé Wigeon's,
  the Masked Lapwing's,
  the Rufous-Collared Sparrow's and the Spoon-Billed Sandpiper's,
  three of which had no painted scene either,
  and one of the first import that was held back until the answers of 11 December 2026,
  the Kākāpō's,
  which had a painted scene,
  and six told under "The plates that were edited on 11 and 12 December 2026" in the folder's README,
  the Horsfield's Bronze-Cuckoo's,
  the Ruddy Ground Dove's,
  the Southern Lapwing's,
  the Spotted Nothura's,
  the Stork-Billed Kingfisher's and the Strange-Tailed Tyrant's,
  five of which had no painted scene either,
  and one whose picture was cut on 11 December 2026,
  the Little Tinamou's,
  which had no painted scene either,
  and two whose pictures were cut on 12 December 2026,
  the Blue-Grey Tanager's and the Nicobar Pigeon's,
  none of which had a painted scene either,
  and three whose pictures were cut on 10 December 2026,
  the Marsh Seedeater's,
  the Ruddy Turnstone's and the White-Breasted Woodswallow's,
  two of which had no painted scene either,
  and one of the first import that was held back until the answers of 11 December 2026,
  the Eurasian Magpie's,
  which had a painted scene,
  and one told under "The plate that was edited on 12 December 2026" in the folder's README,
  the Peaceful Dove's,
  which had no painted scene either;
  six of the eighty-two others had no painted scene,
  the Red-Crowned Crane's,
  which stood on bare paper,
  the Least Seedsnipe's,
  whose mound is the cutter's own cut,
  the Common Merganser's,
  the Griffon Vulture's,
  the King Vulture's and the Purple Martin's,
  and are counted for their credits' words:
  the same operation brought back the white of the bird that the cut had taken for paper,
  and beside the Purple Martin it took away the end of a word of the plate's lettering;
  next point):
  each is a row of the table of edited plates in the folder's README whose credit adds "background removed",
  and that table names every plate that was edited.
  So have eight plates from books,
  the Red-Breasted Merganser's,
  the Common Goldeneye's,
  the Tundra Swan's,
  the Great Egret's,
  the Swainson's Hawk's,
  the Greater Flamingo's,
  the Red-Legged Partridge's and the Eurasian Marsh-Harrier's,
  and a painted landscape and a block of painted water were taken away from two more,
  the Greater Roadrunner's and the Great Cormorant's.
  Whether a plate was among the 22 was written down for seven files of Wikimedia Commons alone,
  the seven that the folder's README names as counted then:
  the Common Cuckoo's,
  the Malleefowl's,
  the House Sparrow's,
  the Common Kingfisher's,
  the Snowy Owl's,
  the Wrybill's and the American Oystercatcher's,
  which were.
  The others are the plain cut and their credits say nothing of an edit, which is why the list of credits speaks of a scene or a background that was taken away only where a credit says so.
  On the site a bird whose plate is held back is a bird without a plate.
- **A plate can be edited after the cut**,
  so that the plates sit in one picture style:
  the whole bird,
  no frame,
  caption or plate number,
  no painted scene behind the bird,
  and a cut edge of ground or perch that fades.
  Which plates are edited is in the records (a record with an `edit`) and in the table of the folder's README; no test types the whole list.
  The first six are:
  the Acorn Woodpecker's (card 2) and the Asian Koel's (359),
  whose perch fades where it was cut,
  the Koel's from a box inside the frame that was drawn round it;
  the American White Pelican's (12),
  the Anhinga's (14) and the American Bittern's (4),
  whose painted scene was taken away;
  and the Andean Condor's (604),
  whose pale ruff and wing feathers the cut had taken for paper.
  Three were looked at with them and left as they are (the Alpine Swift's, 498, the American Crow's, 6, and the American Robin's, 11).
  The tool's checks were then run over every picture of the pack, and the plates they flag are gone through in batches, with plates whose fault only the eye had found.
  A flag says where the code counts something and not what it is, so a plate whose mark lies on the picture's own drawing stays byte for byte.
  The folder's README has a row of its table for every plate a batch edited,
  a list of the plates a batch looked at and left as they are,
  each with why,
  and a list of the plates that are faulted and were not mended,
  which are in the pack as they were.
  The tool, its rules with the numbers behind them, the checks and the tool's own tests are in [scripts/plates/style/](scripts/plates/style/README.md).
  - **An edit changes how much of a pixel shows, and nothing else.**
    `plate_style.py` loads `cut-plate.py` as a module (there is no second copy of the cutter) and has four operations the pack takes:
    `recut` (the cutter again, with a box or other numbers),
    `remove-frame` (cut from a box just inside a drawn frame),
    `remove-background` (what lies outside the bird's mask and a perch's is made clear;
    a soft patch of ground may be kept under the feet) and `fade` (a straight cut edge fades to nothing over 28 pixels of the card,
    or over a wider way on an edge where 28 does not give what the rules ask for,
    or over fewer where the faded thing is narrower than that and the record says so:
    the plate's row of the table in the folder's README then names the width,
    and `test/plate-style.test.mjs` fails on a fade of another width that no row names).
    Every pixel that shows is a pixel of the scan, scaled; a fade ends in transparency and never in a paper tone, because the site draws a plate on two papers.
    Nothing is drawn, filled, repainted, recoloured or mirrored.
    The tool has a fifth operation, `levels`, which changes a colour: the import refuses a plate with it.
  - **A model marks where the bird is, once, and draws nothing.**
    A mask is a 1-bit picture the size of the scan.
    `make_masks.py` made each with a segmentation model (HQ-SAM, ViT-B) from boxes and points the record keeps, and plain code multiplies a scan pixel's opacity by it.
    The masks are files of the repository (`scripts/plates/style/masks/<id>.<name>.png`), each pinned by its SHA-256 in the record.
    So **an edited picture is made again from its scan, its record and its masks with no model running**.
    The weights (379 MB) and the model's code are not in the repository; the folder's README says where the weights come from, with their hash.
    Nothing in a build, a test run or CI runs the mask step, and no mask is made again to check a picture.
  - **The record.**
    `picture` stays what the cutter makes, so `cut-plate.py --check` and the first import's hash stand.
    Beside it `edit` holds the outcome,
    why,
    the operations,
    the masks with their hashes,
    the model by the hash of its weights,
    the prompts,
    the words the credit adds and the size and hash of the edited picture,
    which is the pack's file.
    The import and the tests compare the pack's file with `edit.picture` where a record has an `edit`.
    `plate_style.py check --scans <folder>` makes every edited picture again and compares the bytes.
    A plate under a licence that asks for credit may be edited like any other since 9 December 2026: its credit then says what was done in the licence's own line ("A licence that asks for credit" above).
    Three licensed plates of the pack are edited, the White-Tipped Dove's (card 706), the Andean Cock-of-the-Rock's (card 603) and the Blue-Grey Tanager's (card 612).
  - **The credit says it.**
    The import writes what was done into the plate's credit (`edited` in `plates.json`), in the tool's fixed words and order: "recut", "frame removed", "background removed", "edges softened".
    The page's plate and the plate's row of the credits list print "Edited for Wingsearch: " and those words, after the line where the scan is from (`editedLine()` in `plates.service.ts`).
    The line and the four words are rows of the `Other` sheet; a translation of the line that has lost `{what}` is not used.
    The list's first paragraph says what was done to some plates and how,
    in the site owner's words:
    "Where a background was taken away, a program marked the bird's outline and plain code removed the rest.
    Nothing was drawn, filled, repainted, recoloured or mirrored."
    `test/plate-style.test.mjs` holds the records to each of its sentences.
    A plate whose perch or ground only fades uses the bird's mask as well, to keep the fade off the bird; the paragraph does not say that, and the folder's README does.
  - **Someone who did not make the masks looks.**
    An edited picture comes into the pack only after a fresh look at the scan,
    the picture before and after,
    and the closer look of `plate_view.py verify`:
    enlarged pairs,
    scan beside result,
    of the outermost points of what is kept,
    of every stretch where a mask's outline runs along its prompt box,
    and of the seams between two masks.
    A picture that is sent back is mended once; sent back a second time, the plate is held back.
    A plate that is held back for a painted scene or a pale bird may come in this way.
    A swimming bird may not: it has no underside, and the owner's word on such cuts is "fully remove sky somehow or avoid" (rule 7 of `RULES.md`).
  - **After an edit:**
    the larger picture of the edit (`plate_style.py large`: made, looked at, and pinned or taken out; see "The larger picture" above),
    the import,
    then `node scripts/plates/plate-boxes.mjs` (an edited picture has another box),
    and a look at the room the page holds for a credit,
    which an edit makes a line taller (see "A bird's page").
    The American Bittern's edit begins with a `recut` from a wider scan of the same plate,
    which is another file:
    its record,
    its two rows of the fetch table and its credit are that file's,
    and the folder's README has a section on it.
- **The grounds say what must be true, the record says where it was read.**
  `artist`: those who drew the plate died more than 100 years ago (1925 or earlier).
  **The credit's line about this ground names the one who drew the plate.**
  Where a record says who drew the plate, the line counts those who drew it, the names of the credit's first line, and names the one of them who died last, with the year.
  Someone else a record has a year of death for,
  the author of the plate's book where the scan's page names him as its author,
  is counted only where the record names no one who drew the plate:
  a credit that ends "and others" (the four plates of *Nederlandsche Vogelen*),
  where the line counts everyone.
  The line used to count everyone on every plate.
  Under the Southern Rough-Winged Swallow's plate (card 681) it then named the author of the book,
  "(Richard Bowdler Sharpe, 1909)",
  where it now names the one who drew the plate,
  "(Claude W. Wyatt, 1900)".
  No other plate's line changed with the rule,
  and `test/plates.test.mjs` names card 681 as the one plate whose record has a later year for someone the line does not count,
  so that a second is looked at.
  **A year that is too late still keeps a plate off this ground,
  whoever's it is**:
  the import refuses a record where anyone it has a year of death for died after 1925,
  counted in the line or not,
  so that nothing comes onto the ground by being left out of the line.
  No record has such a year today; whether a plate may stand on this ground when only the author of its book died less than 100 years ago is the site owner's to rule on when it comes up.
  **What a record accounts for is the page's Artist field**,
  and beyond it whoever the hand review names:
  a person named elsewhere on the page (the author of the book in the Description of card 310) has no year in the record itself.
  One such person mattered:
  the Toco Toucan's page (card 692) names John Gould in its Artist field and says in its Description that the illustration is by Edward Lear,
  so the review credits Lear and the record has a year for both.
  `test/plates.test.mjs` now fails on a record whose own quotes name a maker of the picture,
  with life dates,
  and that has no year of death for them;
  it reads only what a record quotes,
  so a page that names an illustrator in words no record quotes is still for a reader to find.
  A page can also name no illustrator at all where its book has one, and no test can see that.
  **A page's author field does not say who drew the plate.**
  The Great Potoo's page (card 631) names two men in its Author field,
  Alfred Brehm and Thomas Rymer Jones,
  its title of the book says that the book is from the text of Dr. Brehm,
  and the print letters nobody as its maker.
  Nothing that was read says who drew the plate,
  so the plate is held back to be looked at again,
  and `test/plates.test.mjs` holds it there,
  by name,
  for as long as its record names those two on this ground.
  **A record that says its page names one artist was once taken at its word.**
  The King Vulture's (card 641) and the Crimson Topaz's (card 2032) said so,
  and the Artist field of each page names two people,
  each in a box of their own with life dates:
  the one who drew the plate and the one who put it on stone or engraved it.
  Both records have both now, as the other prints of that collection do, and their credits name both.
  `check-fetched.py` counts the people a fetched page's artist field names in a box of their own:
  it refuses a record that says "one" where the field has a box for more than one,
  and one that says every name is linked to life dates where the field has more boxes than the record has people.
  The import refuses "one" beside the life dates of a second person under `pageSays.people`.
  A name that the field gives in plain words has no box and is not counted, and the import reads no page: so a new record is done when both pass it.
  The Southern Rough-Winged Swallow's page (card 681) names nobody but the author of its book:
  who drew its plate was read on the Internet Archive's page of the volume that the file page links,
  and the plate's leaf has his initials,
  as a machine read them.
  `evidence.names` says how the names are accounted for:
  `one` (the source names one artist),
  `linked` (its page links every name to life dates, kept in `pageSays.people`),
  `review` (someone looked; `evidence.read` says where that is written, for the survey's plates `decisions.json`) or `printed` (the names the plate itself prints, for a plate from a book).
  `before-1870` and `old-publication` need the year and the source's own statement that the author died more than 100,
  or 70,
  years ago (a `PD-old-100` or `PD-old` tag on Commons, a sentence elsewhere);
  `us-before-1929` needs the year and `publishedIn`,
  and for a book the record's publisher field quoted for the place;
  `printed-by-1849` needs one year,
  1849 or earlier,
  quoted from the volume or,
  for a file of Wikimedia Commons,
  from the date field of its page;
  `died-by-1955` needs both of its years quoted,
  the year of death of everyone the credit names and the year of publication.
  Where a named person's death year is stated by no fetched page, the plate goes by its publication date (`old-publication`) or is left out.
  Card ids are positional, so a regenerated `master.json` that shifts them fails the test and makes the import refuse.
- **Nothing asks Wikimedia or the Internet Archive for anything.**
  The pictures are the site's own files and the credit is a plain link.
  No script, test or build step makes a request to a host of either, and `e2e/plates.spec.ts` fails if the page does.
- **Offline.**
  The plates are excluded from the service worker's asset group:
  listed there they add a hash line each to `ngsw.json`,
  which every visitor's worker downloads (272 kB against 208 kB, measured when the pack had 414 plates).
  They are a `freshness` data group instead, cached as they are seen (up to 1500 entries, 180 days) and served from that cache when the network has not answered within 4 s.
  The 1500 are room for a picture and a larger picture of every one of the 747 bird and hummingbird cards; it was 1000 until the pack came to hold 1,001 such files.
  The larger pictures are in the same folder and so in the same group: no list of the worker names one, no page preloads one, and the group has room for both files of every plate.
  The file of boxes is a file of the lazy group, like the file of credits: one line of `ngsw.json`, fetched for nobody ahead of time and kept once a visit has asked for it (`test/plate-boxes.test.mjs`).
- **The strings** are in `scripts/plates/strings.json`.
  `scripts/plates/add-strings.py` adds the missing ones to the template's `Other` sheet,
  runs `sync-i18n-sheets.py`,
  writes the translations that `strings.json` brings into the workbooks' empty cells (it never changes a cell that has a text) and regenerates the language files;
  it can be run again on a newer `master`.
  Every string of the pack (the option's name,
  the two sentences of the pack's note,
  "Plate credits",
  "Scan",
  the line that names where the scan comes from and the source,
  "Source",
  "Also on the plate",
  the sentence about the beak,
  the credits list's second paragraph,
  the five grounds that rest on an age,
  the three sentences a ground can have beside it and the sentence about a name that was first another bird's) is translated in German,
  Danish,
  Spanish,
  French,
  Japanese,
  Dutch,
  Polish,
  Portuguese and Ukrainian,
  except where the word is the same as the English one ("Scan" in German and Dutch, "via" in four languages);
  no native speaker has read those translations.
  Lithuanian and Turkish show them in English.
  The strings about a licence (the four forms of the credit's line,
  "cut to the card",
  "painted scene removed",
  the sentence about the licence a picture is offered under and the list's third paragraph) came later and without translations:
  every language shows them in English until its translators have them.
  So does the sixth ground, "Public domain: its maker waived all rights in it (CC0 1.0)".
  Five wordings were retired on 9 December 2026:
  the note's first paragraph and the list's first paragraph ("all in the public domain"),
  the list's third paragraph ("nothing in it was redrawn, recoloured, flipped or retouched"),
  the credit's line with "cut to the card" as fixed words,
  and "This cut picture is offered under the same licence.".
  The note's paragraph had nine translations, which went with it: the note's and the list's first paragraphs show in English in every language until a translator has the new rows.
  So did the six about a plate that was edited after the cut: the line `Edited for Wingsearch: {what}`, the four things that can have been done and the list's first paragraph as it read then.
  That paragraph was reworded once more, and again without translations, when the first plate came that was only cut again: it now names a new cut among the things this site did to some plates.
  And so did the three that came with the painted scenes:
  the sentence that a plate's painted scene was removed,
  the sentence about such plates that follows the list's first paragraph,
  and the list's last paragraph,
  which was reworded then.
  "Upscaled for Wingsearch" is a row of the sheets like the others and is translated in no language yet.
  So is "The plate shows the female.", the sentence of a plate that shows the female alone on a sheet that letters no word for her.
  Names of artists, works, libraries, sources and licences are not translated.
  **A sentence that is reworded gets a new key, never a new meaning under the old one**, and the old key has to leave the workbooks.
  One that `master`'s workbooks never had leaves by taking them as `master` has them and running the script again,
  which is how the pack's note and the last paragraph of the credits list were changed the first time.
  One that they have is listed under `retired` in `strings.json` with why,
  and the script takes its row out of the template and of every language's workbook,
  with the translations in it:
  the list's first paragraph went that way when "is otherwise shown as it was drawn" stopped being true,
  and its last paragraph when "are held back for now" did,
  and nine languages that had them translated read the new ones in English until their translators have them.
  The list's second paragraph went that way as well,
  when files that were fetched on a later day came into the record:
  it named the two days on which the files were fetched,
  and it names no day now,
  because the table has the time of each file.
  That one came with a translation for each of the nine languages, so none of them lost the paragraph.
  The first paragraph went that way a second time when a plate's credit first said "recut" and nothing else:
  its sentence named three things this site did to some plates and a new cut was not among them,
  and no language had translated it.
  `test/plates.test.mjs` fails if one of the old switch's two strings or a retired string comes back into a language file, or is still in the app.

## Data pipeline

`scripts/` is maintainer tooling in groups — `transform/` (spreadsheets → JSON),
`i18n/` (the translation memory and the language files built from it),
`rulings/` (the official-rulings pipeline),
`species/` (the species links),
`images/` (card art),
`flags/` (the flag pictures of the languages, each with where it is from),
`plates/` (the historical plates pack),
`ci/` (what a run of the workflow's browser tests took, from its log) — with Python deps in `scripts/requirements.txt` and an orientation map in [scripts/README.md](scripts/README.md).
**But for two scripts,
none of it runs during a build or in CI** (the two are `i18n/pages.mjs` and `i18n/sheets.mjs`,
both below;
the other exceptions are data tests that run a script to hold it to something,
and write nothing in the tree:
`extra-assets.test.mjs` runs `index-extra-assets.sh` into a temp file to check it reproduces the committed index,
`species-links.test.mjs` runs `species/species-links.py` as far as its refusal to make a request,
`docs-lines.test.mjs` runs `docs/sentence-lines.mjs` on this file and `e2e/README.md`,
`i18n-files.test.mjs` runs `i18n/import.mjs` and `i18n/build.mjs`,
which need Node and nothing else,
with `--check` and on copies in a temp folder,
`i18n-sheets.test.mjs` runs `i18n/sheets.mjs`,
which needs Node and nothing else,
in memory and into a temp folder,
`pwa-icons.test.mjs` runs `images/pwa-icons.mjs`,
which needs Node and nothing else,
in memory,
`flags.test.mjs` runs the check of `flags/flags.mjs`,
which needs Node and nothing else,
on the committed record and on changed copies in a temp folder,
`slow-browser-tests.test.mjs` runs `ci/slow-browser-tests.mjs` on the log of a run that it makes up in a temp folder,
`plates.test.mjs` and `plates-large.test.mjs` run `plates/import-plates.py`,
plain Python with no package to install,
on the committed record and on changed copies in a temp folder,
`plate-style.test.mjs` runs the same import on one edited plate and,
only with `PLATES_FETCHED` set,
`plates/style/plate_style.py check`,
and `plate-boxes.test.mjs` runs `plates/plate-boxes.mjs`,
which needs Node and nothing else,
on the committed pictures and on copies in a temp folder;
`share-picture.test.mjs` has `images/share-picture.mjs` write the page it draws from and draw its mark,
in memory and without a browser,
and on the build `tools/card-pages/share-picture.test.mjs` has that script draw its picture anew,
in the browser that draws the cards' link previews,
and writes no file);
the committed JSON under `src/assets/data/` is the only contract between `scripts/` and the app,
with four additions:
the four scripts in `fonts/` make five font files,
which are committed too:
the icon font and the two `jost-ukrainian` files (see "Fonts are files of the site"),
and the font of the Japanese texts and the font of the languages' names (see "A script that the text families do not hold has a font of its own");
`images/pwa-icons.mjs` makes the five icons of the installed app and the tab's icon,
which are committed as well (see "The site's logo");
`images/share-picture.mjs` makes the picture that a shared link shows,
which is committed as well (see "The picture a shared link shows");
and `plates/plate-boxes.mjs` writes the heights of the plates' frames into `src/app/page-plate/plate-frames.json`,
which is part of the bundle (see "A bird's page").
**One script is run where a build begins**: `i18n/pages.mjs` (`npm run i18n:pages`), with which `start`, `build`, `build-local`, `build-pages` and `build-preview` begin.
It makes a language's texts of the part about the bird from the language's pages memory, into `src/assets/data/bird-texts/`, which is not committed (see "The part's texts in a language").
It is plain Node with no package and makes no request, and with no pages memory, which is today's state, it writes nothing.
The two `*:ai-pack` scripts do not run it.
`scripts/bird-side/` is of another kind:
its check and the faults it plants are plain Python with no dependency and make no request,
and CI runs both,
in a job of their own (`bird-pages`; on a machine of one's own they are part of `npm run test:data`),
to hold a part of some birds' pages to its record (see "The bird side of a bird's page");
the browser tests run its measure of a map's pixels on pictures they take;
only the way in (`take-in.py`),
the checks that need the pinned sources (`with-sources.py`) and `add-labels.py`,
which writes the translation workbooks,
are run by hand.
`scripts/bird-side/sightings/` is of that kind too:
the tests of the tool that draws the maps of recorded sightings,
the tests of their way in and the check of the repository are plain Python with no dependency and make no request,
and CI runs them inside `npm run test:data` (see "The map of recorded sightings");
the browser tests run `made_up_site.py` for the made-up maps they answer a page with;
only the request's writer (`sightings_request.py`),
the tool on a download (`sightings.py`),
the proposal from GBIF's list of names (`sightings_names.py`) and the way in (`sightings_take_in.py`) are run by hand.

`scripts/i18n/sheets.mjs` is of a third kind: it is a step of the build.
`build-pages` and `build-preview` end with it.
It writes the workbooks of the languages' texts into the built site and nothing into the tree,
needs Node and nothing else,
and makes no request (see "The translation memory, and the files built from it").

Source spreadsheets in [scripts/transform/](scripts/transform/),
transformed by Jupyter notebooks that **write straight into `src/assets/data/`** (there is no `scripts/generated/` step, whatever old docs say):

- [scripts/transform/json-transformer.ipynb](scripts/transform/json-transformer.ipynb) reads `wingspan-card-list.xlsx` (sheets `Birds`, `Hummingbirds`, `Goals`),
  `wingspan-note-list.xlsx` (sheets `Bonus`, `Birds` for native names/notes, `Parameters`),
  and `rulings/rulings.tsv`;
  assigns ids;
  converts LaTeX-ish ruling markup (`\textbf{}`, `\textit{}`, quotes) into HTML with `applink` attributes;
  attaches per-card `rulings` and `additionalRulings` (see "General rulings" below);
  and emits `master.json`,
  `hummingbirds.json`,
  `bonus.json`,
  `general.json`,
  `goals.json`,
  `parameters.json`.
- [scripts/transform/language-to-json.ipynb](scripts/transform/language-to-json.ipynb) makes `src/assets/data/i18n/<lang>.json` of every `i18n/*.xlsx` (except `template.xlsx`),
  by running the two tools of `scripts/i18n/`:
  the workbooks are read into the translation memory (`i18n/tm/`),
  and the language files are built from it (see "The translation memory, and the files built from it").
  It reads no workbook itself any more; `npm run i18n` is the same without Python.

Run either without Jupyter via `scripts/transform/run.py <notebook-name>`, which execs its code cells in order — that is how `rulings/refresh.sh` regenerates the data.
Both notebooks resolve every path from the repo root, so they behave identically from Jupyter, from `run.py`, and from any cwd inside the checkout; don't reintroduce cwd-relative paths.

`json-transformer.ipynb` is verified to regenerate all six JSON files **byte-identically** from the committed spreadsheets under pandas 3.0.1 (re-checked 2026-08-31,
when `additionalRulings` became row references).
If you change it, re-verify that way before committing regenerated data: `git show HEAD:src/assets/data/<f>.json` into a temp dir, run the notebook, `cmp` each file.
Beware chained assignment — pandas 3 copy-on-write makes `df['col'].loc[mask] = x` a silent no-op, which previously would have blanked `Nest type` on the 8 brood parasites.
Use `df.loc[mask, 'col'] = x`.

**The notes sheet is taken by position**:
the notebook gives the bird with id N the `Native name` and the `Note` of row N of `wingspan-note-list.xlsx`,
sheet `Birds`,
and nothing sorts that sheet,
so its rows have to stand in the order of the sorted birds (by set, then by name),
each named as the card list names it,
and a bird that is added to the card list needs its row put in at its place.
The notebook stops at a row that does not carry its bird's name,
and `test/note-sheet.test.mjs` holds the committed sheet and `master.json` to each other,
because such a row gives its note to another bird with nothing looking wrong anywhere:
five rows stood in an older order until December 2026,
and Kea's appendix entry was shown on Kelp Gull's page.

Note `scripts/transform/wingspan-bonuscard-list.xlsx` is *not* read by the notebook — bonus card data comes from `wingspan-note-list.xlsx`.
Only `master.json`, `hummingbirds.json`, `bonus.json`, `general.json`, `extra-assets.json`, and `parameters.json` are consumed by the app; `goals.json` is generated but currently unused at runtime.

`general.json` is the general rulings, keyed by **row position** (not by id — three ids appear more than once), and it is the only copy of their text.
A bird's `additionalRulings` is a list of those row indices,
and [src/app/store/card-data.ts](src/app/store/card-data.ts) resolves them back into ruling objects before anything else sees a card,
so every consumer downstream — the detail dialogs,
the rulings view,
`rulings.spec.ts` — still sees the objects it always did.
**Read master.json through `card-data.ts`, never directly**, or you will pin indices instead of rulings.
The Python side has the same pair: `corpus.general_rows()` and `corpus.general_for(card, rows)`.

Inlining the text instead cost 628 KB of master.json and 74 KB gzipped,
because gzip's 32 KB window cannot see one copy of a ruling from the next — and GitHub Pages serves gzip,
not brotli,
even when a client offers brotli (brotli's larger window already deduped them, so it only saved 6 KB).
It is also 696 KB less JavaScript to parse on every cold start, and 58 ruling objects in memory instead of 2028.

### General rulings (`additionalRulings`)

A ruling row in `scripts/rulings/rulings.tsv` with no card name is *general* and fans out to many birds.
That fan-out is two gates, not one:

1. **Candidates** — a regex per ruling id in [scripts/rulings/general_map.py](scripts/rulings/general_map.py).
   Deliberately broad; a false positive is recoverable here, a false negative is not.
2. **Decision** — [scripts/rulings/applicability.json](scripts/rulings/applicability.json),
   per-card verdicts with reasons,
   generated by `scripts/rulings/audit.py` (Claude on Bedrock, run by hand, ~$3.50 for a full pass) and corrected by hand in `applicability-overrides.json`,
   which the generator never overwrites.

`rulings` — the name the notebook imports — is both gates combined, so the notebook needs no changes.
**Only a high-confidence `does_not_apply` removes a ruling**; anything the model was unsure of stays attached and is queued under `uncertain`, so hedging cannot silently delete content.
Delete the JSON and behaviour reverts to regex-only.

Never put the audit — or any other model-calling stage — in the build path.
The committed JSON is what the build reads, which keeps CI hermetic, deterministic and free.
`src/app/store/rulings.spec.ts` pins per-ruling attachment counts,
keyed by the ruling `id` that every entry in `rulings`/`additionalRulings` carries,
so regenerating `master.json` or editing a predicate fails CI instead of quietly changing what players read;
update the counts in the same commit and say why.

[scripts/rulings/domain-knowledge.md](scripts/rulings/domain-knowledge.md) is the substantive background — how rulings reach a card,
which sources are trustworthy,
known failure modes,
and the rules for judging applicability.
It is fed to the model as prompt context, so **an error in it is a prompt bug that produces wrong rulings**, not just stale docs.
Read it before touching any of this.

### Refreshing the rulings

[scripts/rulings/refresh.sh](scripts/rulings/refresh.sh) is the whole pipeline in one command.
It needs Bedrock credentials (`export AWS_PROFILE=...`) and Node 22 for the last stage, and it never pushes, deploys or commits — the working tree diff is the review.

```bash
scripts/rulings/refresh.sh --dry-run     # report what every stage would do, call nothing
scripts/rulings/refresh.sh               # the full pass
scripts/rulings/refresh.sh --no-curate   # append new rulings but leave existing pages alone
```

Six stages,
each incremental and safe to re-run — a thread already judged is not paid for twice,
a ruling already in the TSV is not appended twice,
a card whose ruling list has not changed is not re-curated.
With nothing new upstream the whole run is a free no-op, so `--dry-run` is the cheap way to see where things stand:

1. `fetch_stonemaier.py` — new comments from the FAQ pages into `stonemaier-comments.json`.
2. `propose.py` — judge unseen threads into `proposals.json`.
3. `propose.py --emit-tsv` — append accepted proposals as rows in `rulings.tsv`.
4. `curate.py` — for each card that just gained a ruling, propose a merge/reorder/rewrite plan into `curation.json`, then apply the high-confidence ones.
5. `transform/run.py json-transformer` — regenerate `src/assets/data`.
6. `npm run test:ci`.

Two things make this safe to automate.
First,
**`proposals.json` and `curation.json` are review queues,
not caches**:
only high-confidence output is applied,
and anything the model hedged on stays queued as pending for a human,
so hedging can never silently publish or delete a ruling.
Second,
`curate.py` wraps the model in deterministic gates — it may be wrong about ordering,
but a plan that drops a ruling,
invents an id,
or emits markup the renderer cannot handle (anything beyond `\textbf`/`\textit`, an unknown `[icon]` marker, curly quotes) is rejected before it reaches the TSV.

Curation edits `rulings.tsv` in place, and per-card display order *is* TSV row order (the notebook's `groupby().apply()` preserves it), so a reorder is a row reorder.
Merging drops the absorbed rows' source URLs,
which is why `propose.py` derives "already applied" from citations **unioned with** `curation.json`'s `superseded` list — from citations alone,
every merged ruling would be re-appended on the next run,
forever.

After a run: read the TSV diff, then the queues (`proposals.json` entries with `"review": "pending"`, `curation.json` plans with `confidence != high` or a non-empty `warnings`).
The note beside a ruling says "drafted with a language model" of a row that a proposal or a plan accounts for,
or "edited" where the ruling is older than the pipeline,
without anything being run (see "The note beside a ruling");
a text edited by hand afterwards in a commit that names a model as co-author needs `scripts/rulings/drafted.py --record` and the notebook once more.
If `rulings.spec.ts` failed, a general ruling's fan-out changed — update the pinned counts in the same commit and say why.

### Species mapping

`scripts/species/species-links.py` regenerates the species links from three inputs:
Cornell's eBird taxonomy CSV (not committed; its URL and SHA-256 are in `ebird-match.json`),
`wikidata.json` (one SPARQL query,
committed,
CC0;
refreshing it needs `--fetch-wikidata --user-agent "<who you are, how to reach you>"`,
because the script carries no User-Agent of its own and Wikimedia asks scripts to name their operator) and `allaboutbirds-guide-pages.txt` (which guide pages exist,
from the Internet Archive's CDX index,
because the guide itself sits behind a bot challenge).
`ebird-match.json` is the review record: per card, the species, how it was matched and, for hand decisions, why.
Run it whenever card data is regenerated, and when Cornell publishes a new taxonomy, with `--old-taxonomy` to list every card whose species concept changed.
`EBIRD_TAXONOMY=<csv> npm run test:data` checks every code against the file.

### Image tooling

In [scripts/images/](scripts/images/);
requires ImageMagick / cwebp / OpenCV and operates on the gitignored `new_assets/`:
`psd-to-png.sh`,
`organize-birds.py` (fuzzy-matches filenames to card names and renames to `<id>.png`),
`process-silhouettes.py`,
`flip-horizontal.sh`,
`webp.sh` (bulk PNG/JPG → WebP),
`index-extra-assets.sh` (regenerates `extra-assets.json` from directory listings),
`ai-bird-art/`.

`pwa-icons.mjs` is of another kind:
it needs Node and nothing else,
reads the logo's drawing,
`logo.svg` beside it,
and writes the installed app's icons into `src/assets/icons/pwa/` and the tab's icon,
`src/favicon.ico` (see "The site's logo").
`share-picture.mjs` makes the picture that a shared link shows,
`src/assets/ogimage.jpg`:
it draws the logo's mark with the functions of `pwa-icons.mjs` and has the tests' browser set the words under it,
so it needs that browser and asks nobody for anything (see "The picture a shared link shows").

### Flag pictures

`src/assets/icons/i18n/` holds a flag for a language, two files a code, `<code>.webp` and `<code>.jpg`.
The language picker draws the `.webp` of every language of the site's list, and a build ships those flags and no other (see "The language picker").
Twelve of them are the pictures the language select showed, and no file of the repository says where they are from.
The others are there for languages that are being added, and each came in with its source on record.
**Until its language is in the list such a flag is copied by no build**:
`angular.json` leaves its files out of both of its copies of `src/assets`,
by a line of its own in each (`"icons/i18n/<code>.*"`),
so no build holds it and no visitor's service worker fetches it.
`test/languages.test.mjs` fails on a build that would copy it, and once the language is in the list it fails until the flag's two lines are taken out.
No build copies a `.jpg`, and nothing of the site reads the `.jpg` of a flag: it is in the folder because the flags from before stand in both forms.
`scripts/flags/flags.json` is the record:
for each flag the country,
the title and the address of the file's page on Wikimedia Commons,
what that page states about the file's rights,
quoted,
the address of the file that was fetched,
the time of each request,
the size and the SHA-256 of what came,
and the two pictures made of it.
The twelve from before are listed there by their codes and nothing else is said of them.
The test names those twelve and holds each of their files to being the file it was, so the list never grows.
**A flag comes in only where its page states that the file is in the public domain or under CC0**: every licence box of the page is named so, and the entry quotes the page's words.
An entry also quotes the two lines about rights of the page's part "Structured data", "copyright status" and "copyright license", which volunteers and programs fill in apart from the page's own text.
**Serbia's page says "copyrighted" there**, as a second value beside "copyrighted, dedicated to the public domain by copyright holder", while its licence box and its licence line say public domain.
The flag is in the folder with that on record: the check says it at every run, and the test names it, so that a second such page is looked at before its flag comes in.
What a page says beside that about laws other than copyright (most say that the use of a flag is restricted in many countries, whatever its copyright) is quoted in the entry as well,
under `also`,
and keeps no flag out.
A flag stands for a country and a language is not one,
so which flag a language has is a choice:
the flag of the country the language is named after,
and Brazil's and Portugal's for the two kinds of Portuguese.
The pictures are 80 px high and as wide as the fetched file's own proportions make that, with no border, no rounded corner, no shadow and nothing drawn on them.
`node scripts/flags/flags.mjs make <folder>` makes them from the fetched files,
which are SVGs,
with ImageMagick,
in the versions the record names:
the file drawn large,
on white,
and averaged down,
the `.webp` lossless and the `.jpg` at quality 95.
No model draws or changes a pixel.
`node scripts/flags/flags.mjs --check` holds the record to the files and needs Node and nothing else; `npm run test:data` runs it (`test/flags.test.mjs`).
The script asks no server for anything,
and the fetched pages and files are not in the repository;
with a folder that holds them,
`--check <folder>` looks every quoted word up on its page,
holds the page's notices and the two lines of its structured data to the entry,
names a page whose structured data its reader cannot read,
and makes every picture again.
The pictures are drawn in a scratch folder that the script makes among the temporary files and takes away again whatever stops it;
ImageMagick is handed that folder as its own,
because it leaves a link for every SVG it reads where it keeps its temporary files.
**A flag file that is put into the folder needs its entry**, or the test fails, and so does another picture under the name of one of the twelve from before.
[scripts/flags/README.md](scripts/flags/README.md) has the table of the flags, how to read an entry and how to add one.

### Bird art sent by players

Players send a picture of a bird through an issue form, `.github/ISSUE_TEMPLATE/bird-art.yml`.
A bird's page shows the pictures in its "Fan art" part, which also has the link to the form (see "The Fan art part of a bird's page"); the pack holds none yet.
What is here is the form, where the pictures go, and the only way in.

- **The pack is `src/assets/cards/birds-community/<card id>.webp` and `src/assets/data/community-art.json`**, `{ about, pictures: { "<id>": record } }`.
  **The credit file is the record and the index at once**: a card has a community picture exactly when its id is a key of `pictures`.
  It is not in `extra-assets.json` on purpose (that file is part of the bundle, and `extra-assets.test.mjs` leaves this folder out by name):
  whatever shows such a picture must show its credit,
  so it has this file in hand,
  and a second list could only disagree with it.
  A record is `bird`,
  `scientific`,
  `name`,
  an optional `link`,
  `licence` (`CC-BY-4.0` or `Wingsearch-only`, see "The two licences" below; each picture stays its artist's and is not under the repository's licence),
  `date`,
  `issue`,
  `changes` and the `sha256` of the served file.
- **Never edit the file or the folder by hand.**
  [scripts/bird-art/bird-art.mjs](scripts/bird-art/bird-art.mjs) writes both in one step (`import`, `remove`, `rename`) and never overwrites: a bird that has a picture keeps it unless `--swap` is given.
  `test/bird-art.test.mjs` fails on a picture without a record,
  a record without its picture,
  a hash that is not the file's,
  a stored file that is not a 680×1020 WebP holding nothing but the picture,
  and a record whose `bird` is not the card with that id.
  The last is the positional ids again (see "Card IDs are positional"): regenerated card data that shifts ids fails there until each picture is moved to the id of the bird its record names.
- **A bird's page reads the file.**
  It ships as `assets/data/community-art.json`, and `CommunityArtService` fetches it once a visit, when the first bird's page opens; the list asks for nothing of the pack.
  The folder's `.gitkeep` is kept out of the build by `angular.json` (the `**/.gitkeep` line, in the build options' list of assets and in the copy of that list the `ai-pack` configuration has):
  Angular leaves a `.gitkeep` out by itself only at the top of an assets folder.
  `test/bird-art.test.mjs` reads both lists, and `e2e/bird-art.spec.ts` looks for the file in the build.
- **The form and `scripts/bird-art/form.mjs` are one contract.**
  The script reads the text of the issue the form makes: a `###` heading for each field's label, in the form's order.
  The ids of the fields, their labels, their order, their kinds and which must be filled in are `FIELDS` in `form.mjs`, the two licences `LICENCES` and the three boxes `STATEMENTS`.
  `test/bird-art-form.test.mjs` fails when one side differs from the other, so **a heading that is renamed or a field that is added goes into both files in one commit**.
  The descriptions and the text at the top of the form can be changed freely,
  apart from two things in the picture's description that the test holds:
  its numbers,
  which are the script's limits,
  and a way to add the file without dragging it,
  because a phone has no dragging.
  What the form asks is the owner's ruling and the same test holds it:
  the bird and the card's number,
  the picture,
  the name and a link,
  a licence that is a choice of exactly two with none chosen beforehand,
  and three boxes that are each required,
  "I made this myself",
  "It is not AI-generated" and "I'm 13 or over" (nothing else is said of age and no age is asked).
  An issue without all three boxes, without a licence or with a text the form did not make is refused in a sentence that can be quoted in the issue.
  **On whether a picture is the artist's own and made by hand the form asks for the three ticked statements and for nothing else**, by the owner's ruling: the judging is the maintainer's.
  The form had one more text box while it was being written; an issue that still carries its heading (`NOT_ASKED_ANY_MORE` in `form.mjs`) is read like any other and nothing under that heading is read.
  `test/bird-art-form.test.mjs` fails on a word,
  in the form,
  in the tool's files,
  in the tests' expected texts or in CONTRIBUTING.md,
  that asks an artist for more than the statements or tells the maintainer to ask.
  A heading and a box are read blind to which apostrophe is written, the straight one of the form's file or the typographic one, and to nothing else.
  **No label of a one-line field or of a text box may read as a request for a secret or for payment data.**
  GitHub refuses a form for a "forbidden word" in such a label and its documentation names only `password`,
  so the list the test holds the labels to (`card`, `credit`, `key` and the like) is the repository's own caution and not GitHub's.
  That is why the field with the id `card` is called "Number of the bird's page on Wingsearch" and the name's field "Name to show with the picture";
  if GitHub refuses the form with that error all the same,
  those labels are the place to look.
- **A link fills two fields of the form by their ids, `bird` and `card`** (`.../issues/new?template=bird-art.yml&bird=Acorn+Woodpecker&card=2`).
  So those two are one-line fields with exactly those ids, and no field may take the id of a parameter GitHub reads from that address for itself (`title`, `labels`, `template`).
  The card's number may be left empty, and it never stands against the bird's name: where both are given they must be the same card.
- **The picture goes into a text box, not into an upload field.**
  GitHub's documentation of form fields (read on 4 December 2026) lists a field of the kind `upload`;
  the form does not use it,
  because nothing in the repository can try a form on GitHub,
  and what GitHub does with a form that has a kind of field it does not take was not read anywhere (at worst the form is not offered at all).
  The same documentation says that a text box of a form takes files and that an uploaded file is kept under `https://github.com/user-attachments/`;
  `uploads()` in `form.mjs` finds such an address in the answer,
  and row 10 of the review prints it and nothing ever fetches it.
  A change to `upload` is a change of the kind in `FIELDS` and of what `uploads()` looks for, after a real issue has shown what GitHub writes for such a field.
- **The repository has no YAML library, so the form is written in a small part of YAML**: text in double quotes, one item of a list a line, `|` for text of several lines.
  `scripts/bird-art/issue-form.mjs` reads exactly that part and refuses the rest with the line (a `yes` or an `on` without quotes,
  which YAML reads as a truth value;
  a list in brackets;
  a comment after a value).
  It also holds what GitHub documents of issue forms (the keys of a form, the kinds of field and what each may have, ids and labels that must be unique),
  and makes the text of an issue as the form makes one,
  for the tests.
  A `config.yml` added to that folder is read by the same reader (`configProblems()`),
  so it is written in that part too:
  GitHub's own example has `url: https://...` without quotes,
  which the reader refuses,
  and the test then says that the reader is the repository's and how the file is written for it.
  **Not checked,
  because it needs the form on GitHub:**
  whether GitHub takes the form and how it draws it,
  whether a link's two fields arrive filled,
  and the text GitHub writes for a file dragged into a text box.
- **The two licences.**
  `CC-BY-4.0` is the Creative Commons licence: anyone may use the picture with credit, and whatever shows it names the licence and links to it.
  `Wingsearch-only` is not a licence with a text.
  It is the artist's permission,
  given in the public issue the record names,
  for Wingsearch to fit the picture to the card,
  to show it on the site with the credit and to keep its file in the repository,
  and for nothing else.
  So whatever shows such a picture prints no licence's name beside it and says that the picture is the artist's and is used with permission;
  the site uses it on its own pages only (not in a link-preview picture, which other sites show);
  the artist gave nobody else a permission.
  The file is still in a public repository:
  GitHub's Terms of Service (D.5) give its users the right to view such a repository and to fork it on GitHub,
  and make whoever commits another person's work answerable for its being allowed there.
  Section D.4 of the same terms is GitHub's own grant for everything that is put on GitHub; CONTRIBUTING.md and the tool's README quote it, and `test/bird-art.test.mjs` holds them to its words.
  So no document says that nobody else can do anything with the file, and `test/bird-art.test.mjs` holds them to naming the fork.
  It is taken off the site when the artist asks (`remove`); the repository's history keeps the copy it has.
  The script, the pack's check in `test/bird-art.test.mjs` and the form's test each refuse a third value.
- **Everything from the form is a stranger's data.**
  The name is stored exactly as typed (refused only when empty, over 80 characters, or holding a line break or a control character),
  and it is text:
  **whatever renders it must not read it as Markdown or HTML**,
  so no `innerHTML` and no `IconizePipe`.
  The link (`https` only, 200 characters as it is stored, which is as a browser writes it: a letter outside the plain Latin ones counts six or nine) belongs in an `href` and nowhere else.
  Nothing from the form becomes part of a path or a command; the file is named after the card id, which comes from the site's own data.
  The picture is PNG or JPEG by its content, is refused from its header above 40 million pixels, and is stored encoded anew, so nothing of the sent file but its pixels reaches the site.
  The header is read the way a decoder walks it (`picture.mjs`),
  because a file can be made to show a simpler reader one size and the decoder another;
  a change to that reader needs the made-up files in `test/bird-art.test.mjs` to stay refused.
- **The script uses the browser as its codec.**
  The repository has no library that reads a JPEG or writes a WebP;
  the Chromium of `@playwright/test` does both (`scripts/bird-art/browser.mjs`),
  started so that no host name resolves,
  with every request refused and the command failing if one was attempted,
  and in Chromium's sandbox where that starts (Playwright leaves it off unless asked;
  where it does not start the command says so in its first line,
  before the browser is handed the file,
  so the line is there for a file that is refused once the decoder has had it too).
  That is why the commands are tested in a Playwright spec, `e2e/bird-art.spec.ts`, and why `preview` needs a build.
  The tests' pictures are plain shapes they draw when they run: **no picture file is committed as a fixture**, and none may be.
- **What a card prints over its picture is in `scripts/bird-art/card-window.mjs`**,
  measured on the built site per card kind:
  the name row of a bird card ends 15.7% down a 2:3 picture and its power begins at 74.1%;
  the name box of a hummingbird card reaches 19.8%,
  and the card's lower edge cuts the picture at 89.1%.
  `e2e/bird-art.spec.ts` measures the same boxes on the build under test,
  so a change to a card's layout (`.grey-square`,
  `.title-border`,
  `.power-row`,
  the wingspan,
  `.green-square`,
  `.lower-column`,
  or the `background-size` and `background-position` of `.content-wrapper`) fails there;
  change the numbers in the same commit.
- [scripts/bird-art/README.md](scripts/bird-art/README.md) has the commands,
  the rows of the review the script makes,
  and what it cannot see:
  a redrawn copy,
  a picture from an AI tool that was saved again,
  and what taking out a plain background leaves behind.

## Conventions

- Semicolons are omitted in TypeScript.
  Store files use 4-space indentation; components use 2-space.
- Card fields are accessed by their human-readable spreadsheet names (`card['Egg limit']`, `card['Nest type']`, `card['Victory points']`) — bracket notation with spaces is normal here.
- `eslint.config.js` (flat config, angular-eslint) mirrors what tslint enforced: `semi: never`, single quotes, `max-len` 140 with regex literals exempt, `eqeqeq`.
  Directive selectors must be `app`-prefixed camelCase (`appLinkWatcher`, `appFitText`), components `app`-prefixed kebab-case.
  Four rules are off on purpose and each carries the reason inline — read those before turning one on.
- This file and `e2e/README.md` are written one sentence a line,
  and a sentence of more than 200 characters one part a line,
  so that two pull requests that add to the same paragraph change different lines and can be merged one after the other.
  A new spec or test gets a line of its own,
  beside the lines about the same part of the site and not at the end of its paragraph:
  two pull requests that each add a line at the same place still conflict.
  After a change to either file run `npm run docs:lines`, which puts the lines right and changes no word.
  `test/docs-lines.test.mjs` fails, with the line and that command, when a file is not in that form.
