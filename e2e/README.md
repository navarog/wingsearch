# Browser tests

Two tools, both against the production build (`npm run build-pages`, served under `/wingsearch/` exactly as GitHub Pages serves it), never against the dev server.

## Smoke tests

```bash
npm run build-pages
npm run test:e2e                 # Playwright, Chromium, desktop 1280x800 and phone 390x844
```

[smoke.spec.ts](smoke.spec.ts) checks that cards render;
that a search finds Osprey and clearing it restores the list,
a click on another power colour removes it and a click on brown brings it back,
a click opens the detail dialog,
a `/card/182` deep link opens it too (from the card's own page, status 200),
an address with no page of its own still opens the app from `404.html`,
and switching to German translates the cards.
Through [fixtures.ts](fixtures.ts) every test also fails on an uncaught error, a console error, a failed or 4xx/5xx request for the site's own files, or a request to any other host.
Every request that leaves the site is refused in every context, so no test reaches another server, Google's font hosts included.
A request to a host of Google Analytics fails the test with a sentence of its own (`NO_GOOGLE`): the site does not use it, and no page may ask it for anything.
The count without cookies is no exception to that:
the site sends it under its published name alone,
so a build served here asks the counter for nothing,
and a test in which it did would fail as for any other host.
A test also fails when a handler that answers its page with a file of the build (the stand-in of the count, or a handler of the test's own) asked the tests' server for that file and got no answer,
with one sentence that names each such file:
see "When the tests' own server does not answer" below.

[own-origin.spec.ts](own-origin.spec.ts) is about the fonts, which the site serves itself.
On a first visit, with the filters open and then on a card's page, every request must be to the site.
Its first test shows the build under the published name,
as count.spec.ts does,
because there requests do leave the site:
the count of the visit,
once for each page that is loaded,
the name of the one control the test uses on the way,
the button that shows the filters,
where a press showed them,
which is on the phone (beside the list they are open when the page opens, and that is counted as nothing),
and nothing else to the counter or to any other host.
What the count is follows the build's two count lines: with a views address also the view of each page, and with no visits address nothing.
(A page that is loaded on Birdle sends Birdle's own line beside its visit; the pages of that test are the list and a card.)

[count-lines.ts](count-lines.ts) is where the tests learn what the build under test counts.
It reads the two lines of the build's `index.html` (`<meta name="count-visits">` and `<meta name="count-views">`),
once,
and says what a build with those lines asks the counter for and what its pages say:
the footer's line about the count with the words of its link,
whether Birdle's sheets have their sentence,
and the requests of a page that is loaded,
a page that is opened,
a guess of a game of Birdle,
a game's end and a control that is used (`uses`).
Each line is a switch of the site, and the tests follow the lines as they follow the flag of the Fan Art Pack filter: a test of what the build itself sends or says asks there.
So no test changes when a line does.
To try a state the build does not have, change the line in `src/index.html`, build, and run the suite.

[count.spec.ts](count.spec.ts) is about the count without cookies (`src/app/count.service.ts`):
one request to the counter when a page is first seen,
one more the first time Birdle is in sight after a page has loaded,
of a game of Birdle one for a guess and one for a game that ends unsolved,
one for a control the first time it is used after a page has loaded (count-controls.spec.ts, below, is about those),
and one for a screen the first time it is drawn,
for which one of the site's own things it was and for the language the site is shown in (count-usage.spec.ts, below),
for every visitor.
The site counts only under its published name,
so [count-stand-in.ts](count-stand-in.ts) shows the build under that name:
the browser asks for `https://navarog.github.io/wingsearch/…`,
every such request is answered from the local server that serves the build (which the stand-in asks through `fromOwnServer`, see "When the tests' own server does not answer"),
and a request to a count address is answered by the stand-in and written down with its method,
its fields,
every header and its body.
The live site and the counter are never asked.
The page is handed stand-in addresses in place of the two lines of the build (`<meta name="count-visits">` and `<meta name="count-views">`),
so that a test can have each address set or empty,
whatever the build's own lines hold;
the tests of the build as it is leave the lines alone and hold the build to what count-lines.ts says of them.
The stand-in keeps the names of use apart from the rest:
`said()`,
`plain()` and `inOrder()` list the visit,
Birdle's line,
a game's names and the views,
and `controls()`,
`views()`,
`members()`,
`cards()` and `languages()` the names of use by their kinds.
So a test of the visit or of a game says what it said before a screen had a name, and what the names of use say is held where it is asked.
**A wait for the counter's requests reads both lists at every look.**
The stand-in writes a request's address down when the request arrives (`arrived`) and its fields once it has read the request (`counts`), so the second list runs behind the first for a moment.
A wait that reads the number to reach once, when it begins, can never be met when a request arrives after that.
The helpers of the count's files waited so and were red once in twelve runs (11 Dec 2026); they wait for the difference of the two lists to be nothing.
**And a wait for a number of requests is for all of them.**
A press that says a name is a request more than its page load sent, and it leaves a second and a tenth after the page load's four.
So a wait for the page load's number is met before the name has left, and holds nothing of the press.
A test of count.spec.ts waited so once, and was red once on a busy machine, when one look saw three requests and the next five (11 Dec 2026).
It waits for the whole list, lets the count rest and holds the list again.
What is sent:
a first visit is one `POST` to the visits address with the path `/` and the mark of an automated browser,
and after it one each for the screen that is drawn and for the language,
with no body,
no `Cookie` and no `Referer` header (a cookie for the counter's host is put into the browser first),
and nothing is kept:
the stand-in's answer tries to set a cookie,
and a second test shows that the same answer does leave that cookie when a request asks for cookies to be kept.
A visitor whose browser still holds an answer to the cookie question the site once asked is counted as any other, and the answer is gone from the browser after the load.
Birdle's own line is the path `/birdle` at the visits address:
with the visit,
and with the site the visitor came from,
where the page was loaded on Birdle;
without that site the first time Birdle is opened from another page;
and once for a page load,
however often Birdle is opened again.
With a views address a walk through the list,
cards,
the rules question page,
while the site has it,
and Birdle is exactly the views of the pages that were opened,
and none for closing a card,
with Birdle's own line once at the visits address,
and there the names of the controls the walk presses (a bird's tile,
Birdle's door of the band and,
above Birdle,
the band's door "Cards",
which is the way back to the list,
and while the site has the rules question page the link to it and the link to a card under one of its results),
of the screens it draws and of the cards whose pages it draws (three with that page, two without),
and nothing of them at the views address;
seven cards opened within a quarter of a second leave no more than four requests in any second.
The build as it is sends what its two lines say and nothing else,
through a walk of every kind of page and a game of Birdle,
in the order the requests leave:
with the visits address alone the visit,
Birdle's own line the first time Birdle is opened and not the second,
the name of each control the walk presses,
the first time it is pressed after the load,
the names of the screens it draws,
the language,
what each page met without a press,
the game's first guess and how the game ended,
each to the site's own address,
and nothing for a page view;
the order is held among the controls' names,
among the screens' and the language,
among what the pages met,
and among everything else,
because a control's name leaves at the press and what the page it opens sends a moment later;
no name holds a digit but the number of the guess and the number of the card that was opened from the list;
every page it serves has the same two lines,
each empty or the one address it is for,
and a request to the real address is refused before it leaves where no stand-in answers for it.
The title of that group says which state the build is in.
Nothing is counted on a local address, under another name, inside a frame, with no visits address (the pages then say nothing of a count), or while the page is hidden.
What is never sent:
a made-up word in `find`,
`q`,
`plain`,
`ask`,
an unknown parameter,
the fragment and an unknown path is in no request's address or headers,
and of a card's address the count is told the card's number alone;
of typing,
filters,
Back and Forward and a page shown again the count is told the names of the controls that were used (the search field, the row of power colours),
the colour that was pressed and what the search came to,
and nothing else,
with no word that was typed in any request;
and of the page a visitor came from the count holds the host,
tried from a page of another site that hands on its whole address,
from a sister site and from the site itself.
A counter that refuses,
answers with an error or with 429,
or never answers leaves the page working,
with no uncaught error and no rejection and nothing sent twice;
the console holds exactly one "Failed to load resource" line for each refused or failed count and nothing else,
which is the browser's own line and cannot be switched off,
and none when the counter never answers.
Two tests let the service worker register:
the count then leaves through the worker with the same method,
address and headers,
and behind the worker a counter that cannot be reached is a 504 the worker answers with,
one console line again.
The last groups hold the words to what is sent (on the build as it is,
handed a visits address alone,
both addresses and none,
in three of the translated languages and in one that has none of the rows,
and no link to the counter anywhere) and the doors of the band on a first visit at 1280x800,
1000x800 and 390x844:
each takes a press at its middle and near both ends.
The footer's line is held to one row at 1280 and 1000px, and at 720px and on a phone, where it takes two, to rows alike in length, so that it does not end on one word alone.
The how-to-play sheet of Birdle still shows all it says on the phone, with its sentence about the count on two lines.
With no visits address the footer has no line about a count, and the doors of the band take their presses at those three sizes.

[count-controls.spec.ts](count-controls.spec.ts) is about what the count is told of the controls:
the name of a control,
at the visits address,
the first time the control is used after a page has loaded.
It shows the build under the published name with the counter's stand-in, as count.spec.ts does.
[controls-walk.ts](controls-walk.ts) is a walk through the controls,
screen by screen,
as a visitor with a pointer makes it:
the search field,
the language picker's button and the filter panel;
the list,
with a ruling among the cards,
a tile of each kind of card,
a bonus card's dialog and,
while the site has it,
the rules question page (`RULES_PAGE` in `src/app/store/rules-page.ts`: without the page the list has no link to it, and the walk of the list ends at the bonus card);
a bird's page;
the part about the bird;
and Birdle,
from its link on the list to the end of a game.
Each step of a walk says, before it is made, the name the count has for the control, so the list is written where the control is pressed.
The walk finds a control by what a visitor finds it by (its name, its place) and never by the attribute the count goes by,
because the same walk has to be the walk of a build from before the count knew a control.
A link that leaves the site is pressed and kept from opening its tab (`staysHere`),
since the tests refuse every request to another host. count-controls.spec.ts takes each walk without a views address and with one,
on both screens,
and requires the names in the order of first use,
each once after a load,
nothing else at the visits address but the visit and what a game of Birdle sends,
nothing at a views address but page views,
and no cookie but the site's own.
The first test holds the walks to the list:
between them,
and with the test of a bird's two maps,
the test of the button to a language's spreadsheet and the tests of count-met.spec.ts (count-more.ts lists their names),
they send every name the service has,
but for the three names of the rules question page while the site has no such page:
the names stay in the service's list,
and no control of the site sends them.
[count-names.ts](count-names.ts) reads that list from the service's own file, so a name is written once.
**A name that is counted is sent in a walk**, or that test fails on the name nothing sends.
**A walk holds a name, and not every element that has the name.**
A name leaves once after a load, so an element that is pressed after another of the same name sends nothing, whether it has the name or has lost it.
An element is held to its name by a press that is the name's first use after a load.
Where a template has one element of a name, `test/count.test.mjs` holds the element, by the files that hand each name over.
Where a template has several,
a test of count-controls.spec.ts presses each of them after a load of its own,
and `test/count.test.mjs` has the list of those templates with the number of such elements in each.
**An element that joins one of them fails there.**
That test reads no press, so its list is changed only once the element is pressed after a load of its own.
A group of the filters has one name:
a test for each place in a group presses the tile that every group has at that place,
with the step of the eggs and of the food cost,
the pill of each typed range,
the tile of a kind of card and of a habitat with its count and the set that stand there,
after one load,
and requires the group's name each time,
and after it which one it was,
by the name the site's data has for it;
a step says its group's name alone.
The tests are as many as the longest row has buttons, eight.
They were two, the places 1 and 2 and the places 3 to 8, and the second took 24 to 28 s of the 30 s every test has, because the names of a load leave four a second.
One test presses the eleven links to a source that share a template with another,
each after a load of its own,
with a made-up picture of a player answered in the place of the players' file:
under a plate and in the list of plate credits the scan where its page names a holder,
the scan where it names none,
the licence,
and the licence this site's picture is offered under;
and in "Fan art" the credit of Robbie's drawing,
a player's name and a player's licence.
Only the credit of a picture under a ShareAlike licence has the last of a plate's four links,
and the pack has no such picture,
so for those two presses the page is answered with the credit of a made-up one (made-up-licensed-plate.mjs) on the card that the made-up plates stand on.
A press on a scan first reads which of the template's two lines it is on ("Scan:" or "Source:"), and the test tries all eleven and names together the ones that said something else.
After the name each says which kind of source it was (a scan, a licence, a credit of fan art),
and a link of the list of credits is pressed after the button that opens the list,
which says a name of its own first.
One presses the three links to a card of the rules question page, each after a load of its own: the card a question names, the card that heads a ruling and a card a general ruling applies to.
It is skipped while the site has no such page.
One presses the two links of a bird's page that lead to a form,
the way to propose the part about the bird and the way to correct it,
and requires of each the forms' one name and after it which form it was:
the second stands inside the part's element,
where a link that leaves the site is counted as a source,
and it is counted by its own element and not as a source;
a source of the part that is pressed after it is told as one.
The way to propose the part is pressed where the data has a bird without the part:
the site's own data has none while every card has its page,
and the test then presses the other link alone and says at its end that the first was not tried.
One presses the two buttons of the pair in the bar of a bird's page,
"Card" and "Bird",
each after a load of its own,
and requires the pair's name each time and after it which of the two it was,
with the pair's name once for a load however often the pair is pressed.
One presses Birdle's three buttons that open a sheet,
"How to play",
"Results" and "Your results" of a game that is over,
each after a load of its own,
and holds one order over everything the count is told on the way:
the visit,
Birdle's line,
the language,
a control's name and a guess,
and after the control's name which of the three sheets it was.
One turns the frame of a bird's two maps,
with the made-up maps of map-two-views.spec.ts (it needs `python3`):
by a chip,
and then by an arrow or,
on the phone,
by a finger;
the frame as the page draws it says nothing.
One presses the button at the foot of the language picker that fetches a language's texts as a spreadsheet,
on a page in another language than English,
where alone the button is drawn,
which is why no walk presses it:
the walks are English.
The language is read from the build: the first of the site's list that the build has a workbook for.
The press says `language-spreadsheet` in one request,
a POST without a body with the fields `p`,
`e` and the mark of a test's browser,
a second and a third press say nothing,
the file comes from the site itself,
and no request to the counter holds the file's name,
its folder or its kind,
and the button's name holds no language.
What is never in a name:
one test types a made-up word into every field of the site (the search field,
the field of the bonus cards,
the search field of the language picker,
the rules question,
Birdle's guess box;
while the site has no rules question page the word comes as a question in that page's old address,
which shows the list),
types a number into a field of a range,
opens a card by its German name,
presses a ruling's link to a card,
presses a ruling's source and picks a language,
and looks in every request to the counter,
address and headers,
for the word,
the number that was typed,
the card's names,
the ruling's id,
the host of its source and the language's name.
Of the card and of the language the count is told the card's number and the language's code, and of the bird that was guessed on Birdle nothing.
Of the picker's field it is told that what was typed found a language, and of the ruling's source that it was a ruling's.
One holds that nothing is sent for what the page does by itself:
a search,
filters and a language from the address,
a card and a rules question opened by their address (the list, while the site has no rules question page),
the note beside a ruling under the mouse and with the keyboard's focus,
Back and Forward,
the sheet a newcomer to Birdle is shown,
and the list scrolled.
One makes the presses from the keyboard, one, on the phone, with a finger, after a finger that scrolls the list and opens nothing.
Three are the six counts of the list and the rulings switch,
which are real buttons:
each of the seven is pressed twice,
by a pointer in one test,
with Space in the next and with Enter in the third,
each way after a page load of its own,
and all three are held to the same requests:
the control's name once,
and after the names which count it was,
once for each.
A food pressed at the end is how the test knows that nothing more is on its way.
The last presses twenty controls in one moment,
from inside the page,
and requires twenty requests in the order of the presses and never more than four in any second (the fourth of the twenty is the link to the rules question page while the site has that page,
and otherwise a link to a card under a ruling of the list);
after them the screens that the presses drew,
by their fixed names,
then what says which one,
and last what the pages met without a press.
**A test that loads another page waits first for what it pressed.**
Four requests leave in a second and the screens and the cards have names too,
so a name can wait for its turn,
a control's for a second and a tenth at the most,
and a page that is left takes with it what still waits.
The walk of the list rests that long before each further load, and a test that reads a card's own name or the language polls for it before its next `goto`.

[count-usage.spec.ts](count-usage.spec.ts) is about which of the site's own things the count is told of:
beside the fixed name of a control or of a screen a second name that says which one it was,
a member of a family (`src/app/count-families.ts`).
It shows the build under the published name with the counter's stand-in, as count.spec.ts does.
[count-names.ts](count-names.ts) reads each family's members from the data the app reads them from,
so a card that is added,
a language or a section is known to the tests without a line of them changing.
Without a views address and with one (which is told nothing of it),
on both screens:
the screens by a press (the list, two birds' pages and the first again, the rules question page while the site has it, and Birdle, which has no name of a screen);
the screens by an address,
thirteen loads in two tests,
or one fewer for each of the two,
a bird and a hummingbird without the part,
that the data has no card of:
a card of each kind with the part about the bird and without,
the address of the rules question page with a question and without,
which is that page's screen while the site has the page and the list's otherwise,
Birdle,
an address that names no card,
one the site has no page for,
and a card's address with a view after it;
the site without the rules question page,
in three tests that are skipped while the site has it:
the band has no door to the page,
its doors being "Cards" and Birdle's,
no element of the page says `rules-link` and a press on Birdle's door says `birdle-link`;
and the page's old address,
without a question and with one,
shows the list at the list's own address and is counted as the list (the visit, the language, `view-list`, and with a views address one view of the list),
with no name that holds `rulings` at either address and no word of the question in any request to the counter;
every button of every row of the filter panel,
every count chip and every set,
each by the name the search form's query has for it,
in two tests,
so that neither waits half a minute for its names;
every section of the part about the bird,
by a name of the part's row and by a small "i",
on the first bird of the data whose part has every section with an "i";
what a typed search came to,
one search of each of the four kinds;
that such a search is told a second after the last letter and not before,
with the page's clock held:
six letters,
each nine tenths of a second after the one before,
of a word whose beginnings find cards by their text and that finds none whole,
which is told as the closest names and never as text;
and the language at the start,
after three picks in the language picker and one more of a language that was picked before,
each language of which is also told as a pick,
by its code and once,
and after a page loaded again,
which is shown in the language that was picked for every visitor.
Then,
for one visitor:
a sample of the bonus cards picked as filters and of the cards of each kind opened through the router,
each by its number;
every language of the list by a link that names it,
the two codes of before,
a word that names no language,
and a language whose file cannot be fetched,
which is not told,
while the file that did not arrive is,
by its kind;
a game of Birdle played to its end with the card of a guessed bird and the card of the reveal opened,
which sends Birdle's line and the game's names as they were,
the one name of a card opened there and no card;
a ruling's link in a guessed bird's card,
once to the guessed bird itself and once to another card,
which leaves Birdle for a card's address whose page is counted by its kind and never by its number,
at Back and Forward too,
each step waited for by the card that it ends at (the puzzle's own or the list's),
because the card a step leaves stands in the page a moment longer and can have the same name,
and a card opened from the list after it,
which is counted by its number again;
a name of the row of the part about the bird,
opened in a tab of its own from a guessed bird's card,
which is a page load of the bird's own address that was loaded from Birdle:
its page is counted by its kind and never by its number,
also when the tab is loaded again,
and a card opened from the tab's list after it is counted by its number;
and fifty cards opened in five seconds,
with never more than four requests in a second,
every fixed name sent,
a control pressed meanwhile sent with the next turn,
the cards' own names in the order of the cards and fewer than fifty,
and a card whose name was dropped counted when its page is drawn again.
The same test runs once more with a views address,
which is what the site has:
every card that is opened is then a page view as well,
a request of the list a control's name waits in,
so the views leave first,
at least sixteen of them and fewer than fifty,
no card's own name that waited leaves before the last of them,
and the name of the control that was pressed meanwhile,
a button of the pair in the page's bar,
waits behind them or finds the sixteen places taken,
and is then counted at its next press.
Which of the pair's two buttons it was is a name that says which one, as a card's own is: it leaves at most once and never before the pair's name.
The last test holds the families of this file and of count-controls.spec.ts to the list of the families.
**A test with two pages under the published name reads what each page told by itself.**
Each page sends four requests a second by a count of its own, and nothing orders what two pages send: a name that waits for its turn in one page can arrive before the other page's visit or after it.
The test of the tab opened from a guessed bird's card is the one test with two such pages.
The press that opens the tab says two names in Birdle's tab, which has just sent four requests, so the two wait for their turn there while the new tab loads.
The test waits for those two by themselves and reads what the tab's page load said without them.
It compared the names since the last visit whole at first,
which holds only where the two leave before the tab's visit:
on one busy machine that was red in 8 of 16 runs on two workers and in 15 of 16 on one,
and in none of 12 on four (11 Dec 2026).

[count-met.spec.ts](count-met.spec.ts) is about what else the count is told since 11 Dec 2026:
the controls that got a name of their own then,
the second name that says which link,
which display,
which language or which way it was,
and what a page meets without a press.
It shows the build under the published name with the counter's stand-in, as count.spec.ts does.
Without a views address and with one,
on both screens:
every link of the footer by its own word,
with "Plate credits";
the "Bird display" list by the display that was picked;
the language picker's field by one name once what is typed finds a language,
and never by what was typed,
the way to the dialog about helping with a language with its two links,
and a pick by the language's code;
a bird's page by what it meets (a plate or none, a picture of fan art, its maps),
its links by the site or the kind of source,
and its two forms by which form;
the sign that asks for hand-made art under a card and the link to the form in the place it opens,
each by its own name and once,
where the place is no screen and no second view of its card,
and nothing of the bird or of the form is in any request;
Birdle played to its end with a guessed bird's card and the reveal's card opened,
the result shared,
the results cleared and the link back pressed,
where no card's number,
no bird and no word of the result is in any request;
a list that shows no card;
an address the site has no page for,
and the addresses it has;
a file that does not arrive and an error that nothing caught;
and the installed app.
After the visitors' tests:
a file of each kind that does not arrive,
each by its kind once and with nothing of its address;
a guessed bird's card and the day's bird's card over Birdle with every file of a card's page refused,
which say no kind of file,
there or when a request that was made there fails once the list is on the screen,
while the same bird's card from the list says each;
the links under a guessed bird's plate and "Plate credits" pressed over Birdle,
which say a link's fixed name and no second name,
and each from the list;
the sign of a guessed bird's card over Birdle,
which leaves Birdle for the place at the card's address,
and the link to the form there,
which say nothing,
while from the list each says its name;
the limit of four names of what a page met before a control is used,
on a page where five files fail;
a first visit's line by its kind and its buttons by a word each,
with a list of languages of the test's own (made-up-languages.ts),
and no line for a browser set to English,
for a language that is only listed and on the build as it is;
the note on a card's texts that are not printed and "English original",
with a German of the test's own (translated-cards.ts);
the mark at the head of a part about the bird that shows a machine's texts,
"Show the English text" and the button to the form in its box,
with a made-up language's texts of the part (made-up-bird-texts.ts),
which say the names the same controls of a card's texts have,
each once and with nothing of the bird;
the same three pressed in a guessed bird's card over Birdle,
which say nothing;
a result of Birdle that goes out by the device's sheet,
by the clipboard and by neither,
and a sheet that the visitor closes;
the maps a bird's page has,
for a bird of each kind the data has on the build as it is,
and for each of the four kinds with made-up maps (made-up-sightings.ts),
where a bird that is to have no part is shown as a card without the part about the bird is;
a page that was never in sight,
which says nothing;
the build under another host's name and inside a frame of another site,
which says nothing;
and,
while the site has the rules question page,
a question by what it came to and an example by its own name.
The last test holds the names of this file and of the walks to the service's lists.
[count-more.ts](count-more.ts) lists the names this file sends,
for that test and for the two tests of count-controls.spec.ts and count-usage.spec.ts that hold every name of the lists to being sent by some test.
**A test of this file that answers the request for the site's script asks the tests' own server by its local address.**
The pages of this file are shown under the published name,
so the address of a page's own request is the published site's,
and a handler that asked for it as it stands (`fromOwnServer(route)`, or `withoutItsPart()` of made-up-sightings.ts) would ask the published site wherever the machine lets a request out.
The test of the maps with made-up maps takes two cards' entries out of the list of the cards that have the part about the bird, which is in the site's script.
Its handler hands `fromOwnServer` the local address of the same file, as count-stand-in.ts does for every file of the site, and the test fails if the stand-in saw a request to any other host.
**A test of this file takes a bird by what the repository's data says of it, and none by its name.**
For that count-names.ts reads the files the app reads: the cards, the list of the parts and each part's markup, the packs' index, the plates' credits, the list of the sightings and the species links.
A test asks it for the first bird of a kind (a bird with everything a test presses on a bird's page, a bird of each kind of maps, a bird without a plate, a picture and the part),
and for what the page of that bird is expected to say,
also where a file of the page does not arrive.
So a bird that gets a map, a plate or the part changes which bird a test takes, and no line of a test.
Where the data has no bird of a kind the page is made up: the four kinds of maps with the made-up maps of sightings, and a bird without the part by its entry taken out of the site's script.
For the bird with everything the file stops with a sentence that names what the data lacks.
**The stand-in for the installed app answers one media query.**
A test's browser is no installed app,
and the browser's debugging interface was not found to make it one,
so the test puts a `matchMedia` of its own into the page that answers `(display-mode: standalone)` as a query that always matches.
**A promise that is refused from a test is zone.js's own.**
`Promise` is zone.js's on the site,
so `Promise.reject()` in `page.evaluate` is a refusal outside Angular's zone that no listener of the window hears,
and the test holds it to being counted by nothing.
An `async` function that the page is handed as it is written has the browser's own promise, which is how the test refuses a promise that the count hears of.
Jost,
Open Sans,
Pangolin and Material Icons must each be declared by `@font-face` rules that name the site's own files,
be fetched from there,
and be what the browser actually painted the text with (its own account of the fonts it drew, the one DevTools shows as "Rendered Fonts").
The page is read with the filters open.
Where they stand in the list's place they hide the cards, which are what is set in Open Sans, so there it is read once more with the list shown again.
In Polish and in Ukrainian the subset files for those letters must come from the site too, with no Open Sans or Pangolin text left to a system font.

[greek-letters.spec.ts](greek-letters.spec.ts) is about the Greek letters, which Jost, Pangolin and Cardenio Modern do not have and draw from Open Sans' Greek files.
On the Greek site it sets every Greek letter of the build's Greek file alone,
in each family a card sets a text in and in each weight and style the site asks for,
and asks the browser what it painted:
each letter is one glyph of a file the site served (a failure names the letter, the family and the font of the device that drew it).
It opens the page of the first bird and the dialog of the first bonus card whose texts the Greek file has in Greek,
and no text of either may come from a font of the device:
the name on the card,
the power,
the flavour text,
the page's heading and the appendix entry of the bird,
the condition and the appendix entry of the bonus card.
And a bird's page in English asks for no Greek file.

[ukrainian-letters.spec.ts](ukrainian-letters.spec.ts) is about the six letters Jost does not have, Є І Ї є і ї, which the site serves in two small files of its own.
In Ukrainian it opens a bonus card with its note,
a bird's note and the rulings with the birds they apply to,
which between them set all six in Jost,
and asks the browser what it painted:
no text in Jost outside the footer may come from a system font,
each letter of it,
set alone in the same weight and style,
must come from a web font (a failure names the letter and the font that drew it),
and the two files must have been fetched from the site.
In each of the other languages the same page must not ask for the two files at all.
One more test is about the shapes.
No outline of the six was drawn anew: І і Ї ї are Jost's I i Ï ï as they stand, and Є є are Jost's Э э turned half a turn.
The test draws each of the six large at the lightest,
the regular and the heaviest weight,
upright and italic,
draws the letter of Jost it was made from,
turns that one where it was turned,
and lays the one over the other.
The site sets Jost no heavier than regular, so a letter that is wrong only in the heavy weights (Jost's С with the bar of Э is) would show in no picture of a page.

[script-fonts.spec.ts](script-fonts.spec.ts) is about the fonts of other scripts:
a language that is written in no Latin,
Cyrillic or Greek letters has a family of its own,
which only a page in that language asks for,
and Japanese is the first (Noto Sans JP, cut to the characters of the site's Japanese texts and the kana a visitor types).
**The tests of a language are made from the record.**
`scripts/fonts/script-faces.json` names the families and their languages,
and the spec makes its tests of loading,
of drawing and of a visit without a connection once for each language of it:
a language that joins the record has them by its entry and copies no test.
What a test needs of a language it reads from the language's own files:
its name and the sentence that offers it from the list,
the first bird whose name and power text are written in the script,
that has a plate and whose name finds no other card,
the first bonus card with a name in the script,
and for a family that is cut the letters that the record says are typed and that no text has.
Its first test fails on a language of the record that has no such bird.
What follows tells the tests by Japanese.
Loading comes first.
An English visit must ask for exactly the font files it asked for before there was such a font,
on the list and on a card's page:
the test holds the names of the files,
which it has as a list,
and never a count of answers.
The list's files are read with the filters shown.
In a window narrower than 1080px the filters are not laid out until they are shown,
so there the list first has to have asked for its files while they are hidden,
and for no file more once they are shown:
the filters are set in the faces the list has.
A card's page adds two files, Jost's italic face and Pangolin, the face of the names in its row of bonus cards.
The open picker,
which shows every language's own name,
may add one file,
the font of those names,
and files of Jost;
it must add no script's font,
and the name of each language of the record must be drawn whole by the font of the names in its row.
The picker's button stands among the filters, so the test shows them before it reads the fonts the page has: what is added after that is the picker's alone.
A line that offers Japanese on an English page,
which the test brings about with a list of languages of its own ([made-up-languages.ts](made-up-languages.ts)) and a browser that asks for Japanese,
must ask for no script's font either:
its button is drawn by the font of the names,
and so are the characters of its sentence that the names have.
**The sentence is asked about stretch by stretch, and its whole count is not asked** (`drawnInStretches`).
The test cuts the sentence where the characters that the font of the names holds end and begin,
and each stretch that the font holds has to be drawn by that font and by nothing else,
a glyph a character where the family is cut.
The browser's account of a text is a count of glyphs a font, and it counts a box as a glyph.
A character that no font of the page or of the device has is drawn as the box of the first font the browser tried for the character's run of the text,
and it tries a face of the site for a run as soon as the face's range holds one character of the run.
The test's own Japanese sentence has kana and a kanji that the font of the names lacks, and it ends in a full stop that the font holds since two sentences of the list brought it.
So on a device without a font for kana the three kana before the full stop are the box of the font of the names,
and the font's count for the whole sentence is 7 where a device with such a font counts 4.
The cut is made in the sentence's own text and taken back:
its one text node is cut at the stretches' borders and each part put into a plain `span`,
which changes nothing of what is drawn,
because a browser shapes the text of neighbouring plain spans as one run;
the test holds that by the stretches' glyphs adding up to the sentence's own,
font by font.
The picker's own button names another language on a page of another language at one time only: while the file of the language that was asked for is on its way.
One test holds the Japanese file back,
so that the page is English and the button says 日本語,
and requires the name to be drawn by the font of the names with no script's font asked for;
then it lets the file go and requires the same of the name on the Japanese page.
(The test of the open picker does not see the button's list of families: on an English page the button says "English".)
A page in Japanese must ask for the script's file once, on the list and then on a card's page, which sets Japanese at two weights and in italics through four rules that name the one file.
It must ask for no other script's file.
And a visitor who has read the site in Japanese must have the font when they come back without a connection:
the test lets the service worker register,
waits until the worker has what it fetches by itself and what the page handed it,
cuts the connection and loads the page again.
The file must be in no list that the worker fetches ahead.
Then drawing, by the browser's own account of the fonts it painted with.
In Japanese,
on a tile of the list,
on a card's page,
with the fold of the related rulings open on the phone,
and on the search form with its filters open (the search row, the line and the row under it, the filters and what stands above the list),
every character of the script must be drawn by the script's family,
and no other glyph by a font of the device,
but for the words set in Material's own list of families,
whose Latin letters no file of the site serves.
The filters' own labels are English in Japanese today: their Japanese is the name of a bonus card that is chosen as a filter, on its chip among the filters.
The look is tried on a tile whose lists of families are changed to leave Japanese to the device, and has to name the card's name.
One test types.
The search field and the rules question box of a page in Japanese are set in the script's family, and so is the note in which the page says back the words of a search that no card has.
The rules question page is behind a flag (`src/app/store/rules-page.ts`), and the test types into its box only while the site has the page.
The test types a word of hiragana and katakana that no Japanese text of the site has (it reads the language's files of the source for that),
and requires the browser to have drawn all of it with the script's family,
in the search field,
in that note and,
on a site that has the page,
in the rules question box:
the family's file holds every kana,
whether a text has it or not.
With a file of the texts' characters alone the test fails and names the font of the device beside the family.
It types no kanji: a kanji that no text of the site has is the device's.
No text of the three views may end sideways past what cuts it off.
That is a coarse look: the fit of a text to its line of a card is held by the cards' own specs.
One test draws the language's own name twice on a canvas,
which is letters that the family's file holds whatever the texts are,
and counts its ink:
weight 300 is drawn as 400 and weight 900 as 700,
the family's second name is weight 700 whatever is asked for,
and italics are the same picture as upright.
The last test is about a language without such a font: the lists of families of a Ukrainian tile must end in the generic family, as they did.
**No test rests on the fonts of the machine.**
A device that has the family draws with its own copy and asks for no file,
because the rule names the device's copy first,
so each test asks the browser whether this one has it and expects no request where it has.
On the machine the tests were written on it has not.
The other half was tried there with a stand-in:
two static files of the family under a fontconfig file of the run's own (`FONTCONFIG_FILE=<file> npx playwright test e2e/script-fonts.spec.ts`),
with which every test passes and no page asks for the script's file.
With such a copy of one weight a text at weight 700 is no heavier than at 400, so the test of the weights compares a text at 700 with a text at 400 only where the site's file draws both.
**Nor does a test rest on the device having a font for a script.**
The machines the tests were written on have fonts of their own for kana,
Han characters,
Thai and Devanagari,
and the workflow's machine draws a kana or a kanji that no font of the site holds as a box.
A device of that kind is made with a fontconfig file of the run's own that names one folder of Latin fonts and nothing else,
a `<dir>`,
a `<cachedir>` and no `<include>` of the machine's configuration:
`FONTCONFIG_FILE=<file> fc-list :lang=ja` then lists nothing,
and so it is for `ko`,
`zh-cn`,
`zh-tw`,
`th` and `hi`.
With `FONTCONFIG_FILE=<file> npx playwright test e2e/script-fonts.spec.ts` every test of the file passes there as well.
**What the browser's account cannot tell on such a device is a box from a glyph.**
A box is counted under the first font the browser tried,
which is a face of the site where the list of families names a face without a `unicode-range`,
as the lists of the title faces do,
or where the run holds a character of a face's range.
So the two tests that count a family's glyphs beside a character that can be a box count where the count is the same on both kinds of device.
The line that offers a language counts by stretches (above).
The test of a letter that a language's line names as left to the device counts the family's glyphs in the page's heading and in the name the card prints,
and in no other text that holds the letter:
it counts in a text whose list of families has a face without a `unicode-range` before the script's family,
which it reads from the stylesheets,
and fails where fewer than two texts of the page are such.
There the box of the letter is the title face's, and the family's glyphs are the rest of the name on every device.
In a text set in a text face the first font the browser tries for the letter is the script's family itself,
whose range holds the letter,
so on a device without a font for the letter the box would be counted as the family's.
The flavour text of some birds holds such a letter as the bird's name does:
with the test pointed at such a bird,
a count made in every text of the page was one too many in the flavour text on a device with Latin fonts alone,
and right on a device with a font for the letter.
**A test that counts a family's glyphs in a text is run once in such a browser before it is merged.**
**A mark under the row of a card's power.**
The row of a bird card's power makes a stacking order of its own, for the glow under its symbols, so it is painted after the texts around it.
A mark of the flavour text's first line that reaches up into the row's box was painted under the band of a coloured power: a Thai tone mark over a vowel sign lost its top.
In a language whose family's record says `line` the flavour text is painted after the row,
and two tests of each such language hold it:
in the list,
on the first ten cards of the first page that have a coloured power,
and on the own pages of six birds:
the first three of the card data that have a coloured power and a flavour text in the script,
and the first three of them whose card prints a native name under its name.
The look sees ink by four pictures of the row's box and of one CSS pixel above and below it:
the flavour text painted black and then white,
with the row not painted and with the row as the page has it.
A browser paints a box at whole device pixels,
by where the page is scrolled to,
which can be a row of device pixels off the box as the page reckons it,
so the pictures are a pixel taller than the box at either end.
In a pixel, white less black is how much of the pixel is the text's ink as the page paints it, whatever lies under it, and nothing where something is painted over it.
A pixel has ink where that is more than 32 of 255 without the row, and the row covers it where it has that much less ink with the row.
No card may have a covered pixel.
A third test makes the fault in the page, with the flavour text put back among the texts that are painted before the row, and the look has to name covered ink in a language of the record.
The look does not see ink that the row covers by less than an eighth of a pixel,
a text of the card that is no flavour text,
a card with a white power,
whose row has no band,
or a card that the tests do not open.

[marks-over-letters.spec.ts](marks-over-letters.spec.ts) is about where the mark of a letter is drawn.
A reader of the Kea's page saw "Maōri" where the text says "Māori".
Jost comes in several files, and the file of the plain Latin letters has no long vowel (ā ē ī ō ū).
While the bar was in that file's `unicode-range`, a browser drew such a letter with the file's plain letter and the file's bar.
Jost's files do not place a mark over a letter, so the bar stood after its letter: over the next letter inside a word, and over the space or the full stop after a word's end.
Only a long vowel that was the whole of its text was drawn right.
Everything the tests go over is read from the build when the tests are listed ([mark-place.ts](mark-place.ts)):
every letter with a mark that a data file holds,
the text families the stylesheet cuts into files by `unicode-range`,
and of the weights the build's stylesheets name those that a family's files have.
For each family and style one test draws every letter on a canvas of the list's page,
in each weight,
between two of its own plain letters and alone,
and beside each the same text with the letter's plain form.
The ink that only the first has is the mark's.
The mark is beside its letter when more than half of that ink stands in the columns after the letter's own place,
where the next letter is,
and over it otherwise;
in italics the columns lean as the stem of an l does.
When the test was written a mark that was drawn after its letter had 84% of its ink there at the least, and a mark that its designer set over a narrow letter 24% at the most.
Each text is drawn with two different fonts of the device behind the family, so the test knows what the family does not draw.
A letter whose plain letter the family lacks (a Greek one, in Jost) is the page's next family's and is not judged;
one that a font of the device draws both in a word and alone is not judged either,
and both kinds are named in the test's annotations;
one that the family draws alone and not in a word,
or the other way round,
fails.
A letter whose mark gives no ink fails as unreadable.
What the measure cannot see is said in the file:
the mark's height and its shape,
a mark that is off its letter's middle with less than half of its ink after the letter,
a mark that stands before its letter,
and what a page does to its text that a canvas does not.
So three more tests read a page's own text, on both screens.
Each takes two pictures of the place,
one as it is and one with the letter's plain form put into the page's text node,
and reads the mark from where the two differ:
in the line of the Kea's page that the fault was reported on,
in a text in another language with the same mark (of the build's languages the one whose appendix entries hold the most letters with that mark, and its first card that has one),
and in a text that a page sets in italics,
the explanatory text on the card of a bonus card's page (again the language whose bonus cards' explanatory texts hold the most such letters, and its first bonus card that has one).
It was the appendix entry of a bonus card while the card's dialog set that entry in italics; a bonus card's page sets the entry upright, as a bird's page does.
In italics a letter leans out of its box and its mark with it, and the page's measure does not take the lean out as the canvas does.
In that entry the bar of a right letter stood 0.08 em right of its box's middle when the test was written, with all of its ink over the box, and the bar of a wrong one had all of its ink after it.
The test fails, and says so, when the text is no longer set in italics.
The browser must also say that it drew each of the three texts with no font of the device.
One kind of letter is still drawn wrong, and the tests hold it to that: a letter and a mark that Unicode has no single character for, which is how some Ukrainian names are printed with their stress.
No file can hold such a letter whole.
Open Sans and Pangolin place the mark, and Jost draws it after its letter, as it drew the bar.
The test expects that of Jost and fails on the day such a letter is drawn right, so that the expectation goes with the mend.
Two more kinds of letter are named in the test.
Where a script writes a letter's mark beside the letter (in Czech and Slovak the mark of a d, a t and an l is a small stroke at the letter's upper right, in every face),
the letter is held to being the family's own with a mark that is drawn,
and where the stroke stands is the face's to say (`BESIDE_BY_RULE`).
And whatever else a family is known to draw wrong is a line of `KNOWN`, with what is seen: a line whose letter is drawn right fails, so it goes with the mend.
It has one line,
which Latvian brought:
between two plain letters Pangolin draws `Ē` in parts,
with the bar inside the top stroke of the E,
and the letter reads as a plain E. A letter that a family draws itself in a word and leaves to a font of the device alone is named in `IN_A_WORD_ONLY`,
with why,
and is held to that from both sides.

[icons.spec.ts](icons.spec.ts) is about the icon font, which holds only the icons the site uses (`src/assets/fonts/material-icons.list`).
A name the font does not have is drawn as its letters,
so for every name in that list the browser must report one glyph,
drawn from the site's Material Icons file,
24px wide;
the letters of a listed name written backwards,
as a control,
must not come out as one glyph.
A second test looks at the icons where they are: the open filter panel with a search typed and a bonus card chosen, a bonus card's page and a bird's page.
Each page draws the mark of the note beside each ruling and no other icon of the font.
The bar of either page must draw none: its way out is the word "Back".

[logo.spec.ts](logo.spec.ts) is about the site's logo, which no page draws whole: it is the tab's icon and the icons of the installed app.
Every file of it is made by `scripts/images/pwa-icons.mjs` from one drawing, `scripts/images/logo.svg`, and that script reads the drawing's shapes and draws them itself.
The picture that a shared link shows holds the logo's mark as well and is no subject of this spec:
`tools/card-pages/share-picture.test.mjs` holds it on the build,
to a new run of the script that makes it.
So the test takes each file of the build as this browser decodes it (each icon, and each of the three pictures of `favicon.ico` as a file of its own) and the drawing as this browser draws it,
and compares the two pixel for pixel.
A browser smooths an edge in coarse steps, so it draws the drawing eight times as wide and a pixel is the average of its finer pixels; no channel of any pixel may then be more than 24 of 255 away.
An icon of the installed app stands on the drawing's ground.
The tab's icon has no ground: its three pictures are the drawing's shapes on nothing, with an outline about them that the script draws.
So for those the browser draws the outline as well,
each shape once more under the shapes with its line made wider and round joins,
and the file and the browser's drawing are each laid on a light ground and on a dark one,
which stand for a tab strip,
before they are compared.
Each of the three has to be clear in its four corners and over a third of its pixels.
As a control it holds the same files against the drawing with its eye a quarter of a pixel off, without its beak and with its wing in the body's colour, and each has to be found.
In each of the three pictures of the tab's icon, on the dark ground, it does the same without the outline and with an outline a quarter wider.
It reads the files from the build's folder and asks the server for nothing:
where a context has a route,
as every test's has,
Playwright ends a request for a `favicon.ico` before it is sent,
so a page under test cannot fetch the tab's icon.
It runs once, on the desktop, and takes about a second.

[offline-fonts.spec.ts](offline-fonts.spec.ts) and [offline-pictures.spec.ts](offline-pictures.spec.ts) are the two specs that let the service worker register,
and they are about a visitor who comes back without a connection.

The fonts first.
The worker must fetch the fonts of the first screen,
and the one a card's dialog adds,
by itself (the `first-screen-fonts` group of `ngsw-config.json`):
the test registers the worker from a page that draws no text in a web font,
waits for those files to be in its cache,
and then checks that they are exactly the fonts the home page and a card opened from it load.
The home page is read with its filters shown:
in a window narrower than 1080px they are closed and not laid out when the page opens,
so the face of their counts (Pangolin) is asked for when they are first shown.
Where the shown filters stand in the list's place the list is shown again before the card is opened.
That is what a visitor who already has the worker gets when a new version arrives behind a page still running the old one.
Second,
after a single visit to a card's page in Polish,
every font file the page loaded must be in the worker's cache,
the ones outside that group included (`src/app/offline-files.ts` hands them over).
Third, a letter whose file the worker does not have.
The group is the fonts of the first screen and not every file of a family: Jost's long vowels (ā ē ī ō ū) are in its `latin-ext` file, which a page asks for when a text of its holds one.
The test finds its text in the build:
the first card with a ruling of its own that holds a letter with a mark which a file of Jost is for,
by the `unicode-range` of the stylesheet's rules,
and none of the files of the group.
The worker is registered as in the first test, the test waits until its store holds everything it fetches by itself, the connection is cut, and the card's page is opened by its address.
The browser must then say that it drew the text with as many glyphs as the same text with the letter's plain form in its place:
a letter in two parts,
a plain letter and its mark,
is how a mark came to stand after its letter ([marks-over-letters.spec.ts](marks-over-letters.spec.ts), above),
and the build from before that was mended fails here.
It must also say that a font of the device drew some of the text, and the page must have asked for a font file in vain, which may be no file of the group.
Those two are known and left as they are: the letter is whole and in another face than the letters beside it.
The test's message says what to turn round on the day the group names the file.
The pixels are not read here, because a letter from a font of the device is of another width than its plain form and the line then moves by a part of a pixel.
One failed request is allowed by its address:
to say which fonts drew a text the browser's inspector reads the page's own document once more from the browser's cache,
and a document that the worker served is not there.

Then the pictures, and here the page is loaded without a connection.
After one visit to the list the connection is cut and the page loaded again:
the first screen,
the open filters and a card opened from the list must come back with no failed request,
no picture without a width of its own (which is what the browser draws as a broken picture),
no font that failed to load,
and the birds of the first screen answered by the worker:
the pictures of the cards near the first screen,
which for the test's visitor,
who has chosen nothing,
are the historical plates of the birds that have one and the silhouettes of the others.
The card that is opened is the first bird of the list that has no historical plate: the page of a bird that has one asks for more, and has tests of its own (below).
From 1080px of window the open filters stand beside the list.
In a narrower window they stand in the list's place, where the list is not drawn, so the test shows the list again once it has looked at them.
The tile can be below the screen, so the test scrolls to it before it clicks, as a visitor has to.
Such a scroll can be far enough down for the list to make its next 18 cards ready, below the screen.
No visit has shown those, so requests for their birds are the one kind that may fail there (the second test is about what such a card looks like).
The scroll is a step of its own because a click alone scrolls too,
and its dialog then pins the page:
whether the list had heard of the scroll by then,
and so asked for those birds,
differed from run to run.
It had when what Playwright does between the scroll and the click, a snapshot of the page for its trace above all, took longer than a frame, and the test then failed on pictures nobody had on screen.

The second test registers the worker from a page that does not start the app,
so that the worker has only what it fetched by itself (the `first-screen-pictures` group as well as the fonts and the page):
those files must be exactly the ones `ngsw.json` lists,
none of them a bird picture,
a link-preview picture,
a card's page or card data,
and the worker must not have asked the server for one either.
Then, without a connection, the same first screen, filters and card must be whole, with the birds' own pictures the only thing missing, and nothing broken in their place.
The guard still applies:
a test names the requests it expects to fail (`guard.mayFail`),
which are the species links' list under an opened card,
the file of the players' pictures and the list of the birds that have a map of recorded sightings,
which a bird's page asks for when the first one of a visit opens,
the files of the part about the bird,
which the page of a bird that has that part asks for when it opens,
the worker's own look for a new version,
and the birds:
in the first test the silhouettes of cards the visit did not show,
in the second all of them.
A historical plate is named by itself in both:
for a plate the worker asks the network before it looks at what it keeps,
so its own request fails for a plate it keeps as well,
and what the page is answered for the plates of the first screen is read from its responses.
A cut connection is checked, not assumed: a file the worker does not keep is asked for and must not arrive.

Three tests are about the page of a bird that has a historical plate,
which shows the plate to every visitor and asks for the file of credits,
the file of boxes and,
when the plate's place comes into view,
the plate's picture.
The worker fetches none of the three by itself, so what such a page is without a connection follows what the visitor has read.
Each finds its birds on the first screen of the list by the credits file, so none stands on a bird's name.
After a visit to the list alone,
by a visitor who has chosen nothing,
the page of a bird that has a plate must ask for the two files,
get neither,
and be the page of a bird without a plate:
no place for one,
the container "Bird" in one column at 1280px,
no larger picture asked for and no picture broken,
beside a card that is painted with the plate,
which the worker has from the list.
After a visit that read one bird's page down to its plate,
that page must be what it was with a connection:
the same lines of credit and the same picture,
which on the phone's screen is the plate's larger one.
That is one test for a visitor who has chosen nothing and one for a visitor who chose the silhouettes, and the page of a second bird, which the visit did not read, is what tells them apart.
For the visitor who has chosen nothing the worker has the picture that bird's card in the list was painted with,
so the plate must be drawn from it,
with its credit under it and no picture broken;
on the phone the larger picture is asked for first and the worker answers 504 for it.
For the visitor who chose the silhouettes that page must have that plate's own credit under a frame that is empty:
the worker answers the page with 504 for the picture (on the phone for the larger one first, which the page gives up, and then for the card's),
the `<img>` has no picture and keeps its words for a screen reader,
and inside its border the frame is one colour,
read from a screenshot,
so nothing stands in the picture's place.
That last page is pinned as it is today, and whether the place should be given up then is an open question.
These three tests name more requests that may fail than the others do:
the two files in the first,
and in all three the plates' pictures,
because the worker asks the network for a plate's picture before it looks at what it keeps,
and that request of its own fails for either bird.
What the page itself is answered for a picture is read from its responses.

The next test is the daily puzzle with a worker that has only what it fetched by itself,
and without a connection `/birdle` must be answered by the worker with status 200,
the tab must have the puzzle's title (the worker answers with the list's page, whose title is the list's),
and a game is played to its end.
The pictures of the two guessed birds, a plate or a silhouette, cannot arrive, and each must then not be drawn at all.
The reveal's card is a card of the list: it must have every one of its symbols, which the worker fetched by itself, and the shape of a card, with no bird on it.

[back-forward.spec.ts](back-forward.spec.ts) opens a card from the grid,
follows a link in one of its rulings to another card and walks the history:
bird to bird,
bird to bonus card,
from a card opened straight from its address,
and after the cards were left by "Back" in their bar:
"Back" of the second card must lead to the first and "Back" of the first to the list,
and Forward must then lead onto both again.
At every step the one open dialog must show the card the address names;
Back from the first card must close it onto the list with the search kept,
the scroll position kept and the tile that opened it focused.

[list-end.spec.ts](list-end.spec.ts) is about the list's end, where the list takes its next 18 cards.
One scroll to the page's end must bring one page of cards and no more:
the list has 36 cards,
and still 36 three seconds later;
the page stands where it stood when the cards came,
with some of the new cards in the window,
where the footer was;
and a second scroll to the end brings 54,
and no more in the second after it.
It is tried at 390px wide in windows 568,
667,
700 and 844px tall and at 1280x800 and 1280x600,
each with the footer as it is and with the footer made 120px taller by a style the test adds,
so that no test hangs on the height the footer has.
In a window no taller than the footer the list used to go on by itself until every card was in the page:
the browser kept its place by the footer,
which the new cards moved down,
so the page was at its end again after every page of cards (see "One reducer does everything" in [CLAUDE.md](../CLAUDE.md)).
The three seconds are the page's own,
and are not over before the page has drawn thirty frames:
a list that goes on by itself takes a page of cards every few frames,
so a machine that stands still for three seconds has shown nothing.
The last two tests are a search that finds one card and one that finds none:
scrolls to the end,
to the top and to the end again must take nothing,
because a list that shows every card it has does not listen for a scroll.
Then the whole list is brought back and the same scroll must bring the next cards, so the scroll was heard.
Three more tests are the walk on which the list stopped taking cards,
at 1280x800 and 1920x1080 beside the filters and at 390x844 with the filters in the list's place:
the list takes its second page at the page's end,
a letter typed into the search field leaves the first page of some hundred cards,
and each of two arrivals at the page's end must bring a page of cards;
with the field emptied again a press on "brown power" leaves the first page of some hundred cards,
and each of three arrivals at the page's end must bring a page of cards;
then "fish" and "platform nest" are pressed and the list is scrolled until it holds as many cards as the page's heading says.
A letter and a press on a filter are waited for by the heading's count, and the arrivals at the end by the count of tiles, never by a single read.
On the phone the filters' part of the walk passed before the list's end was made anew,
and the typed search is the part that did not:
showing the filters there scrolls the page with the list not drawn,
after which the library remembered another height.
Six more tests are a search and a filter from down the list, at 1280x800 from 2400px down and at 390x844 from 6000px down, each in the project of its screen.
The page is scrolled to the list's end until the list is long enough, and then to the depth, where it has to rest.
"osprey" is typed letter by letter:
the list holds its one card,
the keyboard is still in the search field with the whole word in it,
the card and the count of cards are whole in the window under the search row,
and a second later,
by the page's clock,
the page stands where it stood.
"brown power" is pressed,
beside the list at the desk and by the search row's button on the phone,
where the filters are closed again:
the first card of some hundred is whole in the window,
the page stands still for the second,
and the list has taken one page of cards more at the most.
On the phone the count is whole in the window with it.
At the desk the page is brought to where the list begins at the search row's foot and no further,
so the count ends in the row just above,
behind the search row,
the pressed button stands where it stood,
and a second press at the same place takes the filter away again and moves nothing.
And a letter is typed with the filters hidden, which finds some hundred cards and is held to the same.
That test first types "heron" and empties the field with the page at its top and 30px down it, where the row with the count is in the window: the page stands where it stood after each.
On the build from before the page was brought to the row,
five of the six fail:
a name typed leaves the footer in the window and no card,
and a filter or a letter leaves the page down the new list with four or five pages of cards taken.
The phone's filter passes there too, because showing the filters on a phone brings the page to the row by itself.
The first card and the count are read by their boxes after a wait of the page's own for the press to be drawn, and the place of the page twice.

[look-list.spec.ts](look-list.spec.ts) is about the list's look (see "The list on the page's ground" in [CLAUDE.md](../CLAUDE.md)).
It reads each colour from the page: a rule of the list names a token of `src/_tokens.scss`, and a test asks the browser what that token comes to, so no colour is written in the tests a second time.
The page must stand on that ground and on no picture;
the line after the last card must stand on the ground itself:
until the list's page had its band it drew a bird's picture behind its head,
as large as the window let it,
which reached down behind the list,
so the test makes the letters clear,
takes the pixels a browser paints inside the boxes of their lines,
and fails on a pixel that the text's colour is under 4.5 to 1 on,
in a list of one card at 600x960,
560x900 and 1024x1366 (the names that stood under the cards of the first rows were read in the same way at 640x900 and 560x900, until that line left the list);
a card must have its edge and its tile no fill and no shadow;
the cards in a row must be what the window's width says,
at sixteen widths,
with the filters hidden where a window opens them beside the list,
and four or five beside the filters,
where the list carries the class `beside-filters`;
every tile must be named by the name its card prints,
which a screen reader is told once,
with the card's place as the one thing its control holds and nothing under its card,
for a bird,
a hummingbird and a bonus card,
in English,
German and Japanese;
the tile of a card that hand-made art is asked for must hold its card and nothing else,
with nothing under the card:
at eight widths it has no sign,
no link and no box of its own for something laid over the card,
and a press at the card's middle is the card's,
on the bird and on the hummingbird with the longest names of those that carry the sign on their pages;
the line over the window's foot must say how many of the cards are shown,
and the line after the last card that every card is;
and while cards are still to come the last row must be whole,
after each of two scrolls at six sizes of window and after a change of the window's width.
At a desk the page opens with the filters beside the list and 20 cards:
what a test says of the list across the page it says there with the filters hidden,
where six cards stand in a row and the list makes its 20 up to 24.
**A test that waits for the list's first page waits for `firstPage(page)` cards** ([fixtures.ts](fixtures.ts)):
18,
and 20 where four or five cards stand in a row and the list makes its page up to a whole row:
in a window 660 to 989px wide,
and in a window from 1080px,
where the filters stand open beside the list when the page opens.
On a first visit at 1280x800,
1000x800 and 390x844,
with the line about the browser's language on the page,
the line over the window's foot must lie apart from every control above the list and from the footer's,
a press at that line must find the list's own,
each card of the first row must take a press at its middle and just inside its four corners wherever the window shows them,
and no cookie may be written.

[tile-is-the-card.spec.ts](tile-is-the-card.spec.ts) holds a tile of the list to being its card (see "The list on the page's ground" in [CLAUDE.md](../CLAUDE.md)).
A card prints its name, and until December 2026 a line under the card said the name a second time in a window narrower than 660px.
At 390x844,
520x900 and 1280x800,
a test a size for the birds,
the hummingbirds and the bonus cards,
what a press opens must be a button named after the card that holds the card's place and nothing else,
with no word beside it;
the tile and the control must end where the card ends,
to a twentieth of a pixel,
and no element of the tile may end under the card's foot;
each name must be one button among what a screen reader is told;
and each row must begin 16px under the foot of the row before it,
which is the list's own room between two rows and wider than the 10px between two cards of a row,
or 18px at the desk,
where the filters stand beside the list.
The file is red on a build whose tile has the line under its card: there the control holds two things at every size, and under 660px a tile ends 24px under its card, or 42px under a name of two lines.

[card-page.spec.ts](card-page.spec.ts) is about the page a bird's or a hummingbird's card opens as.
A visitor's first request for `/card/2` must be answered with status 200 and the card's own page,
summary and title included,
before the app starts,
and with scripts switched off the summary is what stays;
an address of no card gets `404.html` and the list.
At 1280x800 and 1920x1080 the first screen must hold the name,
the card in words,
open under its heading,
and the first lines of the appendix entry,
with the text beside the card and no more than 80 characters to a line.
The card is 400px wide and begins under the page's head: a window 1080px tall must have it whole on its first screen, and one of 800px all of it but its foot (540px or more of its height).
There the container "Card" has two columns and no fold,
and the plate of a bird that has one must stand in the container "Bird",
in a column of 320px at the container's right-hand edge,
beside the fan art,
where the container of a bird without a plate has one column ([display-and-plate.spec.ts](display-and-plate.spec.ts) holds that plate for each visitor, by what they chose).
A hummingbird card gets the same page without the numbers.
A bonus card opens as a page too: the bar with "Back" and no pair, its name as the page's heading, one container and no cross.
At both sizes what the card says in words must stand open under its heading, with nothing to press: the eight tiles, a label over every value, and after them, as the last tile, the power in words.
The power must be on the page once beside the drawn card,
in that tile and in sight,
with no box of its own,
on a bird of a fan-designed pack as well,
and in German the tile must say what the German card says.
On a first visit,
with a card opened from the list,
at 1280,
1000 and 390px,
the card that is opened has a card in the Fan Art Pack whose beak faces the other way,
and the line that says so must stand under the tiles of the card in words,
whole in the window once it is brought there,
with nothing lying over its middle or over the middle of any of its rows;
every link,
button and fold line of the page,
brought into view,
must take a press at its middle too.
On a phone nothing may reach past the screen, the row of bonus cards must scroll inside itself and the bar must stay at the top.
The related rulings are under a fold there, the page's one fold, whose line is their heading and their number and which opens and closes from the keyboard; on a wide screen they stand open.
Nothing inside the page may move while it loads,
at 320,
360,
390,
600,
761,
900 and 1280px wide,
for a bird with a long text beside its card,
one with a short text,
a hummingbird card and,
at 390 and 1280px,
a bird whose file of links cannot be fetched.
The symbols (for the first card),
the fonts (for the second),
both (for the others) and the links' file (for all) are held back as a slow connection holds them,
so that the page is drawn before they come:
in no frame may anything of what the sheet holds be drawn while a symbol or a font is on its way (a page gives up waiting after three seconds,
and frames later than that are not held to this rule:
what moves then is found by the next two);
while the page is held back nothing inside the sheet may be drawn at all;
the bar must have "Back" in every frame,
held back or shown;
once the page shows what it holds,
every element in it must keep its place and its size while the links arrive;
the place kept for the links must be 74px before and after;
and the browser's own layout-shift entries inside the page must be none (they are not enough alone:
the browser leaves out the first move of an element that was first drawn as the dialog began to fade in).
The last card's request for the links' file is held like the others' and then ends without an answer (`holdToLose` in `e2e/page-watch.ts`):
the page is told that the file could not be fetched,
must show no link and must keep the links' place of 74px,
and nothing in it may move.
No card of the site is without links, so a file that cannot be fetched is the one way a page shows none; `src/app/species-links/species-links.spec.ts` holds a card that the file has no entry for.
At the end of each load of a bird that has a power the test reads the power's tile,
the last of the card in words:
its symbols were waited for with the rest,
so every one of them must be there on the page that is shown,
nothing may be asked for a symbol or a font after that,
and the tile and its parts must be in the same place some frames later.
The page writes the frames and the layout shifts down itself ([page-watch.ts](page-watch.ts), which the plates' test of a credit that arrives late reads too).
A shift of something that is gone when the browser reports it counts as the page's only when it happened once the page was in the document:
the summary a card's address is served with moves when the stylesheet arrives and is taken away when the app starts.
A card opened from the list, with the fonts held back, is held to the same frames: the first card of a visit asks for one face the list has not loaded, the italic one.
In another language the same card comes a second time,
translated,
when the language file has arrived:
with a card's address opened in Polish,
the language file held back until the page is shown and the faces the Polish words ask for held back after it,
no frame may be without the sheet's content once the page is shown.
When an open page moves to another card, the focus that was on "Back" must be there afterwards, and the focus that was on a link of the sheet must still be in the page.
The links themselves must be a title and one line inside the card's width,
in English and with the longest line another language has:
the test reads the build's files for the language whose label of an English article is the longest,
among the languages that link the bird's English article.
A test for every language holds that language's longest line at two widths,
on a phone 320px wide,
which has the narrowest card,
and in a window 761px wide,
on the first bird of the language's file of species links that has the two other links and the English article.
The letters of such a line are 11px or more, which is what the English label comes to.
A language whose own label is longer is named in the test with the size its line is set in (`SMALLER`),
and is held to it from both sides,
so that a label that is made shorter takes the language out of the list.
The bar names the card only once the page's heading has left the screen,
which is the page's own `h1` at every width,
and only in a window from 560px wide,
without moving anything,
and without a transition when reduced motion is asked for.
Neither button of the bar's pair is marked while the page is at its top, and the mark of "Bird", once its container has reached the bar, moves nothing in the bar either.
The bar must hold "Back",
the pair "Card" and "Bird" and the card's name,
and before them,
in a window from 860px wide,
the link to the list,
at 320,
390,
1000 and 1280px wide:
three buttons and,
where the window has it,
one link;
the pair a group named "Go to a part of this page",
each of its buttons naming the container it leads to;
"Back" a button whose name is its own word,
in letters of 15px or more,
whose box is at least 44px each way and takes a press at every corner of a 44px square about its middle,
inside the bar and inside the window;
every control of the bar 44px high or more,
each after the one before;
nothing in the bar is drawn with the icon font;
no way back that says where it leads ("All cards", "Back to the question") stands in the bar;
the bar is 64px tall with the pair in it;
and the card's name,
once it shows,
stands after the pair inside the window,
with 120px or more for it,
and "Back" does not move for it.
From the keyboard,
Space,
Shift+Space,
End,
Home and the arrows scroll the page,
Tab comes to "Back",
as the first stop in a window narrower than 860px and as the second,
after the bar's link to the list,
in a wider one,
and Enter there,
Space there,
Escape (with the focus on the dialog and on "Back") and Back each leave the card for the list,
with its search and with the focus on the tile.
The dialog takes the focus a moment after its page is shown, so the test waits for that before each Tab: a Tab pressed sooner is a Tab in the list.
"Back" must show the keyboard's ring (`:focus-visible`): three pixels of the focus colour, two pixels off the button.
Shift+Tab from the bar's first control must stay inside the page, on a phone too: the page's last link is one of its container "Bird", which every bird's page has and which is never folded.
A page's boxes are read only once the page has its size: a dialog opens at four fifths of its size and grows for 150 ms, and the file's `shown()` waits until it has.
On a first visit every control of the bar must take its own press,
at the middle and just inside each end,
at 1280,
1000 and 390px wide,
and a press at the middle of "Back" must leave the card for the list with no cookie written.
A click beside the sheet leaves the card, and a selection dragged across the sheet's edge does not, whether it began on the text or beside the sheet.
The headings must come in order, the card's name first, then the two containers "Card" and "Bird" with the headings of their parts under them, and a ruling's link must draw the next card anew.

[look-card-page.spec.ts](look-card-page.spec.ts) holds the look of a card's page: a bar, a head and one or two containers on the page's ground.
One look reads a page and names what is not so:
the ground behind the page with no picture on it and a sheet no wider than 1180px;
the bar at the top in the band's colour,
60px tall or more,
with "Back",
on a bird's page the pair "Card" and "Bird" in a named group,
no cross,
no icon and every button 44px high or more;
the head with the kind of card,
the mark and the name of its set,
the name as the page's one heading of the first rank,
the scientific name and the native name where the card has one;
the container "Card" with the card,
no wider than 400px,
what the card says beside it from 860px and under it in a narrower window,
the card in words open with a label and a value in every tile,
and no fold but the related rulings';
and the container "Bird" with its parts in their order,
each once,
and the plate beside the fan art from 860px and under it below.
The cards are found by what the build has of them:
a bird with the part about the bird and a plate,
a bird with neither,
a bird of a fan-designed pack with a native name,
a bird whose beak faces neither way,
whose tile of the beak says "Neither" in a word that is not drawn,
a hummingbird and a bonus card,
each opened by its address and from the list,
where "Back" must lead to the list as it was.
The two tests of a bird with neither run where a build has such a bird, and are not run, saying so, where it has none: the site's own data has none while every card has its page.
Neither button of the pair is marked when a page opens.
A press on one,
by a pointer or a finger,
must bring the head of its container to within 8px under the bar,
give the container the focus and mark the button,
with nothing of the page hidden for it;
Enter and Space on a button do the same,
and the next Tab stops inside the container and not under the bar.
The marks must follow the page as it is scrolled:
neither at the page's head,
"Card" from where its container reaches the bar,
"Bird" from where its own does,
and the marked button bold and underlined.
A page that goes on to another card by a ruling's link must have neither button marked again and stand at its top.
Tab through the whole page, down and up again, must never leave the keyboard on a control that is under the bar.
The bar must stay at the window's top,
name the card once the page's heading is out of view,
in a window from 560px wide and never to a screen reader,
and have its link to the list from 860px:
at 559,
560,
859 and 860px.
That link must leave the card for the list as the visitor has it, with the card the entry before it.
The last test plants faults in an open page and requires the look to name each:
a button of the pair that is marked when the page opens,
the fan art taken out,
the card in words taken out,
a cross beside "Back",
a picture behind the page,
and a word of a tile that is taken out of the flow and laid out against the dialog around the page,
which then holds more than it shows.
A bird that has a map of its recorded sightings and no part about the bird has the part's element for the map alone,
the last of the container "Bird";
the look reads the build's list of sightings for that.

[way-back.spec.ts](way-back.spec.ts) holds where a card leads when the visitor leaves it: back to where they came from.
There is one test for each place a card is opened from,
and each walks every way out ("Back" in the page's bar, Escape, Back and, for a page on a screen with room beside the sheet, a click there) and holds all of them to the same place:
the list (its address with the search and a filter, the same cards and count, the place it was scrolled to and the focus on the tile),
for a bird's page and for a bonus card's;
a rules question (the question in the box and in the address, its rulings, the focus on the link that was followed);
the daily puzzle,
where the card is open over the puzzle (the board, the letters typed in the box, what the browser keeps, the place, the focus on the row's button),
and the solved puzzle with the day's bird's card opened from the reveal;
a card that a ruling in the puzzle's card links to,
which must lead back to the puzzle with the first card open over it,
and that one to the puzzle (the puzzle was drawn anew on the way back, so it is at its top: its guesses must be as they were, and its place the same after each way out);
another card's page,
and a bonus card's page a bird was reached from.
After each way out the history must have as many entries as it had with the card open,
and one step back from the list's row,
the question's and the puzzle's must be the place before them and never the card that was left.
A card the visit started on is the other case:
its "Back" and Escape must put the list in the card's place,
as a first visit shows it or with the view the card's address held,
with no entry added,
and Back must leave the site (the test's blank first page stands for the site the visitor came from).
A card opened in a new tab must be left for the list while the first tab keeps its question.
From a card the visit started on to a second card, "Back" must lead to the first card and then to the list.
A card that is loaded again must still lead where it led:
to the list with its search,
to the rules question,
to the puzzle and its guesses,
with the puzzle at one place of the page whichever way the card was left.
A page holds more than its card, and what it opens over itself must be no step and must change nothing in where the card leads.
On a bird whose page has all of it (the Red Junglefowl),
opened from the list and over the puzzle,
a name of the row of the part about the bird is pressed,
a box behind a small "i" is opened and closed with Escape,
and so is the note beside a ruling:
the page must stay,
on the entry of the history it was on,
and each way out must then lead to the list or the puzzle as it was.
With a box or a note still open "Back" in the bar and Back must leave the card in one step.
A click beside the sheet must close an open box of the part and leave the page, and the next one must leave the card; with a note open the one click must do both.
The note is tried in a bonus card's dialog too, and beside the result of a rules question before the card is opened from it.
With the historical plates chosen the list of plate credits is opened over the page:
Escape must close the list alone,
Back with the list open must close both in one step,
and Forward must show the card without the list.
A place of the part about the bird that is opened by its address (`card/417#range`) must be left by "Back" and by Escape for the list at the list's own address,
in the card's place,
and a name of the row opened in a tab of its own from a card over the puzzle must be that bird's page,
left for the list,
while the first tab keeps its card.
Every link of that page that leaves the site (the species links,
a ruling's source,
the source in a ruling's note,
the plate's scan,
the sources of the part about the bird and the links of the "Fan art" part) must open a tab of its own;
the links are read and not followed.
With a views address handed to the page ([count-stand-in.ts](count-stand-in.ts)),
each way out of the second of two cards must count one view of a card,
for the card before it,
and leaving that card for the list must count nothing;
a card over the puzzle,
opened and left by each way out,
must count nothing either.
And one wish must be one step, from the second of two cards, where a step too many ends at the list behind the first.
The second press of a double press of "Back" is made once the first has led to the first card,
and as a browser counts it (its click says 2):
made sooner,
it is left out for the step that is still under way,
and the rule for a double press is not asked.
An Escape that is held, and Enter and Space held on "Back", must each be one step as well, and so must Enter held with Shift, also when Shift is let go before it.
A press of its own after each must then lead to the list.
A bonus card's page has the same bar,
and its "Back" the same rule:
Enter held on it for a second,
with a repeat every 40 ms,
must lead from the second of two bonus cards to the first,
and from a bonus card that was reached from a bird's page to that page.
There the dialog keeps the keyboard on its "Back" only while it fades out,
so the page itself also sends a repeat of the key at the moment the dialog begins to close,
and the test requires that one to have been cancelled:
a browser clicks at a repeat that is not.
Over the puzzle,
an Enter that is held on "Back" must leave the card and not open it again from the guess's row,
which has the keyboard back while the key still repeats;
let go and pressed again,
the key must open it.
The same is required of Enter held with Shift, with Shift let go while Enter is still down.
From the second of two cards the repeats land on "Back" of the first, which takes them for itself, so that test passes whatever ends the rule of the "Back" that was pressed.
Over the puzzle they land on the row's button, which has no rule of its own: there the card is opened again if any key but Enter ends the rule.

[card-page-sign.spec.ts](card-page-sign.spec.ts) holds a page whose files are late.
It holds the card's symbols back,
reads every frame the page draws ([page-watch.ts](page-watch.ts)),
and requires:
"Back" in the bar in every frame from the bar's first;
no sign in a frame less than half a second after the first frame in which the page can be seen,
by the browser's clock and by the clock of the sign's own animation (a page is in the document a frame before it is seen, and the half second must not count from that one);
then the card's name and "Loading…" over the empty sheet,
in a font of the device,
taking no room and no press;
a screen reader's line that is empty until the sign begins to show and then says "Loading…" once,
without the card's name;
and no sign in any frame that shows the page.
An open page that moves to a card whose symbols are late must keep "Back" all the while and show that card's sign.
A page that waits must be left by "Back" and by Escape while its sign is up.
A page that is shown within the half second must show no sign and tell a screen reader nothing.
The test loads four pages and holds each that was shown within the half second to that; a load that took longer is held to the rules above only, and the test fails when none of the four was that fast.
With less motion asked for the sign must not fade: it is there, whole, when the half second is over.
And at 320px wide the sign of the longest name must be inside the window, under the bar.

[fan-art-section.spec.ts](fan-art-section.spec.ts) is about the "Fan art" part of that page.
Where a test is about what a player's credit says,
the player's picture is made up:
the test answers the request for the players' file with records of its own and the requests for their pictures with a flat colour it makes when it runs.
A test that goes by the players' file of the build names no bird:
it takes the first bird of its kind by what the build has of it,
and where the build has no bird of the kind it is not run and its line says which kind (today a bird with a picture from a player).
A bird of each kind is opened,
one with Robbie's drawing,
one with a card in the Fan Art Pack and no picture,
one with a made-up picture from a player,
one with a picture from a player that the build has and one with nothing,
each with the silhouettes,
with Robbie's birds and with the historical plates chosen as "Bird display":
the part must hold the same pictures,
credits,
headings and link each time,
and the card at the top must follow the choice.
The bird with a card in the Fan Art Pack must say "No fan art for this bird yet." and nothing of the pack,
because the site has no picture of the pack's cards and nothing in the part may stand under no picture;
the beak of its pack card,
which faces the other way,
must be told under the tiles of the card in words.
The same must hold when the choice is changed in the select during the visit.
A bird with Robbie's drawing and a player's picture must show both, Robbie's first, each in a place of its file's shape, and no heading or credit of its card in the Fan Art Pack.
A hummingbird's page must have the part and a bonus card's page must not.
A player's name that is written as markup must be shown as the letters it is.
A made-up picture that is shown by its artist's permission must be credited with the name and the sentence that says so, and with no name of a licence and no link to one.
The link's address is read letter for letter for a name with an apostrophe and for names with a letter outside the plain Latin ones,
and must be the same in German,
from a filtered list and with the plates chosen.
On a first visit, at 1280x800, 1000x800 and 390x844, every link of the part must take a press at the middle of each of its lines, and the link to the form must be 44px tall.
At 320, 390, 768, 1280 and 1920px nothing of the part may lie on anything else of the page or reach out of the sheet, and the page's parts must stand in their order.
The Acorn Woodpecker's page goes on with the part about the bird itself, which must come after the fan art, and after the plate where one is shown.
With the pictures held back until the page is shown, nothing may move when they arrive: no layout shift, every element where it was, and the card's place is written into the report.
That test looks up a bird whose page does not go on with the part about the bird itself: that part puts a picture of its own in late, which [bird-side.spec.ts](bird-side.spec.ts) holds.
After the fan art such a page has the bird's historical plate, where the site has one, for every visitor.
The page waits for the plate's credit before it shows itself,
and the plate's picture comes when its place comes into view,
which [credits-gap.spec.ts](credits-gap.spec.ts),
[display-and-plate.spec.ts](display-and-plate.spec.ts) and [plates.spec.ts](plates.spec.ts) hold:
so the tests of this file take a page as shown once the plate's credit is there,
and compare the plate's frame and not its picture.
The page must not be shown before the players' file has answered;
with a file that never answers it must be shown after its three seconds,
saying that the bird has no fan art yet,
which is what the site has without the file.
When the file then comes with nothing of the bird,
nothing on the page may move,
the part included;
when it comes with a picture of the bird,
the picture must take the sentence's place and nothing outside the part may move.
With such a file the first card opened from the list must be held for those three seconds and the three cards opened after it for less than half of them,
by the page's own clock,
with one request for the file in the whole visit;
each of those pages must show what the site has without the file,
Robbie's drawing or the sentence;
when the file then comes with nothing of the bird whose page is open,
that page must stay as it is.
After a file that could not be fetched,
a page that goes on to another card by a ruling's link must ask for the file again and say what it holds on that card,
and on the first card again after Back,
with the part still the one the page was made with.
A picture that does not arrive must leave its place and its credit standing and no broken picture.
A picture of the part must be `loading="lazy"`,
with its file's size written on it,
and asked for once,
also after the page was scrolled away from it and back;
when the browser asks for it is not held (Chromium asks before any scrolling),
and how far below the first screen its place begins is written into the report.
On a card's own address that one request is the served page's,
which has the drawing as a plain picture,
so the test that holds the part's pictures back opens its card from the list,
where the part asks for both itself.
And the page a card's address is served with,
with scripts switched off,
must show the part with the same link:
a credit with its picture drawn over it,
the sentence on a bird without a picture,
a bird with a card in the Fan Art Pack among them,
nothing of the pack,
and the beak of the pack's card once,
before the part.
The same page in a browser that runs the app is what a visitor is shown until the app has started,
so one test holds the app's scripts back,
and at first the stylesheet with them:
the drawing must be there with its credit,
220px wide as its own size says,
with the page no wider than the window;
with the stylesheet it must stand over its credit;
and once the app has started and drawn its part,
the drawing must have been asked for once in all.

[bird-page-forms.spec.ts](bird-page-forms.spec.ts) is about the two places of that page that lead to an issue form:
the block of a card the site has no part "The bird" for,
and the line after the part of a bird that has it.
It names no bird:
which birds have the part changes with every batch of pages,
so each test takes the first bird of its kind by the files of the build,
and is not run,
saying which kind,
where the build has none.
The tests of the block run where a build has a card without the part: the site's own data has none while every card has its page.
A bird without the part whose page has no plate,
with an apostrophe in its name where the build has such a bird,
one whose name has a letter outside the plain Latin ones and whose page has a plate,
and a hummingbird must each have the block under the container of what the card says,
first in the container "Bird" under its heading,
and before the fan art:
the part's heading,
the sentence,
one link and the line under it,
with no picture.
The link's address is read letter for letter and taken apart:
the form's file,
the title,
the card's English name and its id,
and no other parameter;
it must open a tab of its own,
tell the other site nothing of the page,
and be named for a screen reader with what it does.
The block must stand inside the edge of the container "Bird" and the room it keeps at its sides, and clear of the plate, the page must not scroll sideways, and the link must be 44px tall.
After the block come the fan art,
the plate where the page has one,
and where the bird has a map of recorded sightings the map alone,
under its own heading,
in the element a part would stand in,
with none of a part's sources;
the test reads the build's list of sightings for that (`hasMap()`).
A bird with the part,
with a plate and without,
must have one line as the last thing in the part's element,
after the part's own markup and under its sources,
with the link to the correcting form read the same way,
and no block.
The line must bring no id into the part, and no id of the part may stand twice in the page.
The block must be in every frame of the shown page, at one place, and the page must ask for no bird's file of the part; the line must come in the frame the part comes in.
A bird with a map asks for the part's style sheet and the lands of the world, which its map is drawn with, and a bird without a map for neither.
In a German that the test gives two of the rows,
the texts the language lacks must be English and say so,
the ones it has must say nothing in the block and German in the line,
which stands inside a part that says English,
and the addresses must be the ones of the English site.
In every other language of the site, as the build has it, each text of the block must be the language's where its file has it and English, saying so, where it has not.
That is a test a language, made from `i18n/languages.json` when the tests are listed, so that a language more is a test more and no test gets longer.
The page those tests read is a hummingbird's where the build has a hummingbird without the part, and that of the first card without the part where it has none.
The link that proposes a page must be the keyboard's stop before the first link of the fan art,
and Tab must go on from it to that link,
and Tab must go from the last control of the part to the line's link;
each must show the keyboard's place and take Enter,
which the test keeps from opening anything.
On a first visit, at 1280x800, 1000x800 and 390x844, each link must take a press at its middle and just inside each end, and no cookie may be written.
In a browser that runs no script the address of a card without the part must say the sentence,
the link and the line before the fan art,
and the address of a bird with the part and of a bonus card must name no form.
A bonus card's dialog must have neither place.

[card-page-scrollbar.spec.ts](card-page-scrollbar.spec.ts) runs in a browser with its scrollbars drawn:
Playwright starts Chromium with `--hide-scrollbars`,
and this file starts it without (`launchOptions` at the top of the file, which gives it a browser of its own).
[search-row-scrollbar.spec.ts](search-row-scrollbar.spec.ts) and [scrollbar-desktop.spec.ts](scrollbar-desktop.spec.ts) are the other files that do.
With a card's page open the window must have one scrollbar,
the page's,
at the window's edge,
and the list behind must be exactly as wide as it was;
after Escape the list must be at the same place with its scrollbar back and the focus on the tile.
A bonus card opens as a page as well, and its page is held to the same: one scrollbar, and the list behind it at the width it had.
The same must hold for a page reached from a bonus card's page through a ruling's link:
Escape there is a step back to the bonus card's page,
with the list still held at its width under it,
and one more Escape is the list as wide as it was,
held no longer.
It runs on the desktop only: a phone draws its scrollbars over the page.

[scrollbar-desktop.spec.ts](scrollbar-desktop.spec.ts) holds the bar of an element that scrolls by itself, in a browser with its scrollbars drawn.
For a visitor with a mouse the site draws that bar in its own look, in the room the browser's own bar takes, and for a finger nothing differs (`src/_scrollbar.scss`).
The file has a table of the elements,
each with a view in which it scrolls:
the filters beside the list,
the list of languages,
the lists of the bonus cards field and of "Bird display",
the list of plate credits,
the dialog about helping with a language,
the place that asks for hand-made art,
a box of the part about the bird,
the box of the note on a card's texts,
the row of bonus cards on a card's page,
and Birdle's list of birds,
its two sheets and its result as a text to copy.
Some scroll only in a low window, 1280 by 420 or by 300, and the row of bonus cards only in a narrow one.
**No colour is typed in the file**: the thumb's two colours are read from the root's variables, as a browser reads a colour, and an element's ground from the element.
On the desktop each element must draw the thumb in the thumb's colour,
read from a picture of the window along the middle of the bar's room:
at least 3px across and no more than half the room,
with as much room on either side,
narrower at its first line than in its middle,
which is how round ends show,
and beside it the element's own ground,
also at the bar's far end,
where a browser paints a white corner beside the grip of a text box or beside a second bar unless a stylesheet says otherwise.
With the pointer on the thumb it must have the darker colour, and the filters' thumb is dragged, which must scroll the filters.
The pointer is moved off the bar before the first picture: a press that opened an element can leave it where the thumb then stands.
What a stylesheet makes of a part of a bar (`getComputedStyle` with `::-webkit-scrollbar-thumb`) goes by the element,
where no bar is asked:
with the pointer over the element it is the thumb's darker colour,
so the test takes either there and holds the picture to the one.
**No box may be another size**:
at 1280 by 800,
1080,
1079,
1920 by 1080 and 700 by 900 the element's inner and outer sizes,
the room of its bar,
what it holds and the boxes of its first and last child must be the same with the class on the root,
at which every rule of the bar begins,
and without it,
which is the browser's own bar,
read in one task on the page;
where it scrolls,
the room must be the room of a bar of the browser's own of its kind,
which the test measures on a box of its own.
An element is read once it stands where it stays: a list or a dialog of Material's grows to its size as it opens.
A window 390px wide with a mouse must draw the site's bar, and at 1280 by 800 with a finger (`hasTouch`) the bar must be the browser's.
On the phone each element must have the device's own bar,
by what a stylesheet makes of the bar's parts and of `scrollbar-color` beside a box of the test's own,
also with the class and the two numbers put on the root by hand,
which is how the media rule is held where a device's bars take no room.
The rail of the chosen filters must scroll and have no room for a bar,
the window's bar and the bar of a bird's and of a bonus card's page must be the browser's own and equally wide,
with nothing in the thumb's colour at the window's edge,
and with forced colours the filters and the list of languages must have the system's bar.
At a resize of the window, on both screens, nothing may come into the page beside the app or leave it.
The app reads the room of the browser's bars at every resize, from two boxes that stay in the page, in one host that takes no room and shows nothing (`src/app/bar-room.ts`).
The test makes the window smaller and as large again and sends five more `resize` events, and looks at the children of `body` and at what the host holds.
The last test starts a browser of its own with the tests' default arguments, which hide every bar: there the root must have no class and no number.
`launchOptions` are a worker's, so a `describe` block cannot ask for another browser, and Playwright hands a browser that a test starts itself the file's own options unless the test names them.
On the base of the change the tests of the site's bar and the test of a resize are red and the others green: they hold what must not change.

[every-card.spec.ts](every-card.spec.ts) opens the page of every bird and every hummingbird card, in English, at both sizes (on the phone with the fold of the related rulings open).
On each page nothing may reach sideways past the sheet or past its own box (a tile,
a bonus card's place,
the power's tile,
the appendix entry,
the rulings and their fold,
the links under the card,
the line about the Fan Art card's beak,
the fan art and each of its pictures with its credit),
no picture may be broken,
the bird's own included,
no heading may be empty and no heading may have nothing under it.
The "Fan art" part of every page is read with the part's own rule (`src/app/fan-art/part-rule.ts`, handed to the page as it stands):
it may hold its heading,
the pictures the build has of the bird,
each drawn and with its credit under it,
or else the sentence "No fan art for this bird yet.",
then the link to the form and its note,
and nothing else.
So a heading, a credit or a note that stands under no picture fails with the card's name, and so does a bird without a picture whose part does not say so.
The heading,
the sentence,
the link and the note are the lines that stand without a picture,
and each must say its own words and hold nothing else (in the other languages, the words of the page's language):
a credit that is written into one of them,
or in the place of its words,
fails too.
The rule reads the whole part, the `app-fan-art` element, and not only the section its lines are in: a credit or a small heading that the part draws before that section or after it fails as well.
One test plants such a credit in a copy of two pages' parts, beside the lines, inside them, after their section and, with a small heading, before it, and requires the rule to name each.
The line about the beak of a Fan Art Pack card must be on the page of exactly the birds whose pack card has a beak that counts another way,
which the test reads from the card data's two codes,
under the tiles of the card in words and in sight,
with both cards and what the beak filter uses.
The card in words must hold its eight tiles, each with a label.
The power the drawn card shows must be in words once beside the card, as the last tile of the card in words, saying what the card says; a card without a power has no such tile.
The cards are opened one after another in one page, the way Back and Forward move between cards, and a failure names the card.
A page that ends with the part about the bird itself is looked at with the part there and its pictures loaded: they are asked for when their places come near, so the test scrolls to each.
Then,
in each of the site's other languages (the list of `i18n/languages.json`, so a language that joins it brings its test),
the birds with the longest translated name,
the longest single word in a name,
the longest power and the longest appendix entry;
a hummingbird card has a name and no other text of its own,
and its page is the page English covers.
And at 320,
360,
761,
859,
860,
900,
1024 and 1920px wide,
the cards with the widest food cost,
three habitats,
the longest wingspan,
the most continents,
the longest name,
the longest word,
the most rulings,
the longest power and the longest appendix entry.
The page of a card the site has a historical plate for has one part more on every one of these walks,
whatever the visitor chose,
and the page of a card without one must have no plate;
the card on the page of a bird that has a plate must be painted with the plate,
as it is for a visitor who has chosen nothing,
and with nothing of the pack on any other page.
Then the same walk for a visitor who has chosen the silhouettes,
whose card on the page is the silhouette beside the plate:
the page of every card that has a plate,
in English at both sizes,
and the plates with the longest credits at 320,
360,
761,
859,
860,
1024,
1280,
1424 and 1920px.
On a page with a plate,
on every walk,
the plate's frame must have the shape of its bird:
between twice as wide as tall and the picture's own shape,
with the bird (the box of the picture's drawn pixels, from the build's `assets/data/plate-boxes.json`) in its middle,
a margin of a twentieth of the frame's width on the two sides where the bird is nearest,
and no more than that and half a step of the frame's height on the other two,
unless the frame is the lowest or the tallest there is;
its picture must load,
its credit must stand under it with no empty line,
and where the page holds a room for the credit the credit must fit it.

[rules-page.spec.ts](rules-page.spec.ts) is about the rules question page as a whole, which is behind one flag (`RULES_PAGE` in `src/app/store/rules-page.ts`).
It reads the flag and holds the build to the state it says, as [fan-art-filter.spec.ts](fan-art-filter.spec.ts) does for its filter; the tests of the other state are skipped.
While the flag is off, the tests that run are those of the site without the page.
One holds the doors of the band at the head of the list's page:
"Cards" and the puzzle's door alone,
each half of the row,
the puzzle's with its words,
its size and its target,
the row as tall as it is with three doors,
and no door to the rules question page and no gap for one.
One walks the list, a search that finds nothing, the list with its rulings, a bird's page, a bonus card's dialog and the puzzle, and fails on anything that leads to the page or speaks of it.
Four open the page's address from before,
alone,
with a question,
with a question and a search of the list and with a question and a campaign tag:
the server answers with status 200,
the list is shown at the list's own address (the search and the tag kept, the question gone),
no dialog opens,
the tab has the list's title,
the load is one entry of the history,
and Back leads to the card the test came from and Forward to the list.
One puts an entry with the old address into the open page's history, as the site wrote one while it had the page, and goes Back onto it: the list, at the list's address, and no way round.
Three are a first visit at 1280x800,
900x800 and 390x844:
the band's doors are "Cards" and the puzzle's alone,
the puzzle's door is whole in the window and the first card starts below it on the first screen,
and each of the two doors takes a press at its middle and just inside each end.
With the flag set one test runs in their place: the link before the puzzle's, and the page's address showing the page with its question.
**While the flag is off these are skipped**,
each with a message that names the flag:
every test of [rules-question.spec.ts](rules-question.spec.ts);
the rules question page as one of the places of [ruling-note.spec.ts](ruling-note.spec.ts) and of [translated-rulings.spec.ts](translated-rulings.spec.ts),
with that file's test of a mouse on the page;
the test of a ruling of that page in [english-in-parts.spec.ts](english-in-parts.spec.ts);
the four tests of [way-back.spec.ts](way-back.spec.ts) that open a card from a question;
the tests of a rules question in [view-address.spec.ts](view-address.spec.ts);
and the test of [chips-and-links.spec.ts](chips-and-links.spec.ts) that puts the two links one under the other.
Other tests go on without the page:
the walks of [count.spec.ts](count.spec.ts) leave the page out and hold its address to being counted as the list,
[bonus-card-cross.spec.ts](bonus-card-cross.spec.ts) measures "Back" of a bird's page and no cross,
and the tests of the doors of the band hold the doors the site has.
The skipped tests were run with the flag set, on a build made that way, when the flag was added.

[rules-question.spec.ts](rules-question.spec.ts) covers the rules question page at `/rulings`,
with the question in the address as `?ask=`:
the door in the band opens it over the list;
a question shows its ruling with the card link and the source link exactly as the card's dialog has them;
the address reloaded shows the same question and results;
a question no ruling is close to says so,
and one that shares nothing shows nothing;
a card named in the question brings the rulings of its page under a line of their own,
the same rulings its dialog lists;
typed letter by letter,
the rulings change between the letters while what the page says about them,
and its bar,
change only 350 ms or more after a letter;
a result's card opens,
and Back and closing it both return to the question,
with the page pinned behind whichever dialog is open;
a result pressed straight after the last letter,
before the address has caught up,
opens its own card and leaves the whole question behind it,
with a press that is held 60 ms (a finger on the phone) and the page's clock held by the test,
so that the press comes before the question has rested by itself on any machine,
on a question that has not rested,
on one that rested on its first two words and on one that rested before its last word;
nothing under the line above the results moves when the typing rests,
whatever the line then says,
looked at on every frame while questions are typed,
rested and emptied,
at both sizes and at 320,
768 and 1920px wide;
the lines that give the line's place its height are hidden from a screen reader,
which finds the one line the page shows;
the way back from a card finds the results as far down as they were,
the card lists open and the focus on the link that was followed;
Tab stays inside the dialog and Escape returns the focus to the link;
the card search holds its query and results before,
during and after;
in a German that has no translated rulings (its workbook's alone) the card links take the German names while the rulings stay English;
and on a first visit the link is a door of the band,
above the search field,
and the first card starts below the field,
at both sizes and at 900px wide;
and at the same three widths,
the point a press would hit at the middle and just inside each end of the link and of every control of the rules question page,
empty and with a question's rulings,
belongs to that control (the ends as well, because two things that overlap by a part can each still own their middle),
and the same for the line above the results,
which is no control but has a place of its own.

[ruling-note.spec.ts](ruling-note.spec.ts) covers the note beside a ruling,
the small mark after a ruling's source that says its text is the site's summary,
in the four places a ruling is shown (a bird's page, a bonus card's dialog, the list's panel and the rules question page),
each on a first visit:
every ruling has one mark,
closed and named "About this text",
and its box says what the text is,
adds that it was drafted with a language model,
or that it was edited with one,
for a ruling whose record shows the one or the other and for no other (on a bird's page and in a bonus card's dialog a ruling older than the rulings pipeline says "edited" and a newer one "drafted"),
and gives the original as a link to the address the source's own icon has,
or the document's name without a link;
on a bird's page and on the rules question page the box opens under the mouse and stays while the mouse crosses to its link,
opens on a tap inside the screen with a link 44px tall,
and with the keyboard opens on Tab,
closes on Escape with the page behind still open,
is opened and closed by Enter and by Space,
and with no box open Escape closes the page;
Escape also closes a box,
and not the page,
while the focus is outside the note:
a box the mouse opened,
and a box opened by a press that left the focus where it was (the test cancels the mark's `mousedown`, which is what a browser that does not focus a pressed button amounts to);
on a bird's page,
Back from a card that was reached by a ruling's link,
with the keyboard on a mark there,
gives the focus back to the mark at the same place and opens no note,
and the keyboard opens it afterwards;
and at 1280x800,
at 900px wide and at 390x844 every mark is at least 24px (44px where a finger presses),
lies on no part of its source's control,
takes a press at its middle,
is inside the window,
leaves every other control of the place its own middle,
takes no press from a control of another ruling where its area reaches into one (a finger's mark reaches under its line,
and in a bonus card's dialog into the link that begins the next ruling:
the Cartographer's dialog is opened for that with a finger,
and a press in the corner the two share has to be the link's),
makes a ruling no taller than whole lines,
and every box,
opened in turn,
is inside the window and clear of its mark with its link taking a press.
At 1000x600 the keyboard walks a bird's page, Tab down and Shift+Tab back up: every mark that takes the keyboard is whole under the page's bar with its box open, and no box is over the bar.
No link to a source is followed.

[consent-placement.spec.ts](consent-placement.spec.ts) opens the filters on a first visit,
at both sizes and at 320px wide,
and checks that the point a tap at the centre of every control would hit belongs to that control:
as the filters open,
and with each control scrolled to the bottom of the screen.
As the filters open,
a control whose middle lies under the search row that stays or under the filters' foot that stays is out of sight,
as one under the window's edge is:
it is hit once it is scrolled to,
and nothing but those two may lie over a control.
It also checks that a first visit shows a card on the first screen, below the row with the count of cards.
The file keeps its name from the cookie question, which stood under the search panel on a first visit until the site stopped asking it.

[asks-nothing.spec.ts](asks-nothing.spec.ts) holds that the site asks a visitor nothing and uses no analytics tag.
It opens every kind of page (the list, the list with a search and the filters open, a bird's page, a hummingbird's page, a bonus card's dialog, Birdle and the address the rules question page had),
on both screens,
as a first visit and as a visitor who comes back with a stored "granted" and Google's cookies.
Each page must have no question,
no "Accept",
no "Decline" and no "Cookie settings",
must ask no host of Google for anything,
must have nothing of a tag on its window,
and must load no script,
frame or picture from another host.
The guard of [fixtures.ts](fixtures.ts) fails every test of the suite on a request to a host of Google Analytics, with a sentence of its own; here the pages are looked at for it one by one.

[returning-visitor.spec.ts](returning-visitor.spec.ts) is a visitor who comes back with what the site left in a browser while it asked a cookie question and used Google Analytics:
the answer,
in the cookie `consent`,
and the cookies Google's tag wrote.
The build is shown under the site's published name ([count-stand-in.ts](count-stand-in.ts)), because the tag wrote its cookies for the host with a dot before it, which a numbered address has not.
One load must remove the answer,
for each of its three values (`granted`, `denied` and the `1` of the banner before the question) and from each folder it can lie on,
and Google's cookies by their names,
on the path every site of that host shares.
A cookie of that path whose name only begins or ends as Google's do must stand.
What the visitor chose (a language, a set switched off, a display) and Birdle's entry must stand and be shown,
a second load must write and remove nothing,
and the page must ask no host of Google for anything.
Each kind of page is opened that way too, with the answer on each of its folders and with the answer on the folder of the cards alone.

[kept-from-the-pick.spec.ts](kept-from-the-pick.spec.ts) holds a preference to being kept from the moment it is picked, with nothing asked first.
A language picked on a first visit,
a set switched off and a display picked are each held to their cookie,
to its days,
to an address that stays plain and to the next load of the plain address showing the pick.
Picks made on a page that was loaded at a card's address must lie on the folder the site is served from, so that the list's own address shows them at its next load.
A language that an address only names is shown and not kept, and a visit without a pick, through the list, a search, a card and Birdle, writes no cookie.

[kept-on-device.spec.ts](kept-on-device.spec.ts) holds what a visit leaves on a visitor's device, and which hosts it asks, to one list, [kept-on-device.json](kept-on-device.json).
Each walk of [device-walks.ts](device-walks.ts) is one visitor in a browser of their own that holds nothing ([device.ts](device.ts) gives it the screen of the project the test runs in),
shown the build under the site's published name with the counter answered by the tests' stand-in.
After each step that matters the walk takes a look:
every cookie of every host,
every key of the page's two storages,
every database,
every cache,
every service worker,
and every host a request went to since the walk began.
Each look must be what the list says for it, and nothing a look finds may be something the list does not say the site keeps.
So a change that stores something new, keeps it elsewhere or for another time, or asks a new host, is red here until the list says so.
The README's paragraph "Kept on your device" is held to the same list, sentence for sentence, by `test/count.test.mjs`.

**Many tests still put the cookie `consent` into the browser before a load,
with the value `granted` or `denied`:
the cookie means nothing any more,
the site removes it at its start,
and those lines wait for one sweep.**

[footer-count-line.spec.ts](footer-count-line.spec.ts) holds the footer's line about the count.
The footer has one line about the count and after it a link: the test reads the link's words, its address and how it opens, and never follows it, because it leads to another site.
On a build that counts nothing the footer has no such line, and the test says so.
A test a language then holds the line and the link to the language's own words from the build's language file, or to the English ones marked as English where the language has no row.
On a first visit,
at 1280x800,
1000x800 and 390x844,
the link must take a press at the middle of each of its rows,
with a search that finds one card so that the page ends there,
and no cookie may be written.

[filter-buttons.spec.ts](filter-buttons.spec.ts) is about the groups of tiles among the filters (power colours, foods, nests, beaks, promo packs).
It makes the clicks of a player who has not seen the filters before and compares the list with the card data of the build under test:
one click on yellow lists the birds with a yellow power and no others;
yellow and the ground nest;
pink,
the platform nest and the wetland;
teal and a lowest wingspan typed into the wingspan's first field.
The birds are read from the list.
In a window narrower than 1080px the open filters stand in the list's place and the list is not drawn,
so there the test hides the filters before it reads the list,
as a visitor does to see what was found,
and shows them again for the next press among them.
Beside the list a press on a tile low among the filters scrolls the page for it,
and the list takes its second page of cards at that scroll:
the test of the beaks reads the list to its last bird after such a press,
which a list that took no more cards after a filter did not let it do.
It clicks every tile of the groups where a bird has one value (the first click keeps what was clicked,
the next ones add and take away,
the last one off shows everything,
and the beaks' third tile lists the birds whose beak points neither way),
walks a food through its three states,
and switches a promo pack off and on with one click each.
It checks what a group shows (a word on the corner of what is picked,
with a heavier edge and an underlined name,
the head of the group naming what is picked,
the packs saying "on" from the start,
and all of it still there in a forced-colours mode),
the chip of what is set as the way back to everything,
that nothing among the filters moves when a tile is pressed,
when the head of its group says so or when a chip comes or goes,
the keyboard (Tab to every tile and step, Space and Enter, and the keyboard handed on by a chip that is removed),
what a screen reader is told (a group named by its heading, each tile's name, and "pressed" of the tiles that filter and of a food that is excluded, so of none in a group that shows everything),
and the address:
what the clicks write,
a reload,
Back and Forward,
and addresses as the site wrote them before the filters were tiles,
which must open the birds they opened then:
one colour switched off,
several filters,
no colour at all,
which is one chip for the group and a list without a card,
because a filter for a bird lists no bonus card,
and neither beak.
It taps twice at the places two tiles had when the first tap was made (on the phone with a touch) and expects both filters: the tiles must not move when the first tap makes the list short.
At widths from 320px to 599px it holds every tile and step to its place under the full list, a short one and one without a bird.
At 1079, 1000, 700 and 500px it holds the word on a tile's corner to its room: nothing lies over it, it stays inside the form, and no control stands elsewhere than without the words.
1079px is the widest window with the filters in the list's place: from 1080px they stand beside the list, where the form is 288px wide inside and laid out as on a narrow phone.
At 1280x800 it moves a mouse from a tile of one group down to a tile of another,
10px at a time,
and presses both (the ground nest and yellow, the platform nest and pink, fish and the ground nest):
a tile has no tooltip,
so none may be up when the mouse arrives,
and the second press has to be the tile's.
The last group is a first visit:
at 1280x800,
1000x800 and 390x844,
and then at widths from 320px to 1400px,
1079 and 1080px among them,
the middle of every tile and of every chip of what is set must belong to it,
and no chip may lie over the middle of another control.
The filters are opened again after every change of width, because a window that becomes too narrow for them beside the list closes them.

[filters-keyboard.spec.ts](filters-keyboard.spec.ts) walks the search row,
the row under it and the filters with the keyboard alone,
as a visitor without a mouse does,
and makes every walk on a first visit.
Nothing in it moves the keyboard by a pointer or a script: `tabTo()` presses Tab, or Shift+Tab, until the keyboard is on a control.
The filters are opened from the keyboard as well:
Tab to their button in the row under the search row,
and Enter where they are closed,
which they are when the page opens in a window narrower than 1080px.
Beside the list they are open when the page opens and the keyboard stays on the button; opened in the list's place they take the keyboard, and the next Tab is their first control.
One test goes from the search field to the Reset at the foot of the filters by Tab and holds every control (`controls()`) to its place in the order of the screen,
to standing where the list says it stands (in the search row, in the row under it or among the filters),
to being found by its role and its name,
to showing where the keyboard is and to saying its state where it has one.
With the keyboard on it a control has to be whole and in sight:
the search row and the foot of the filters stay in the window and lie over what is under them,
and a control that the browser brought under one of them would have the keyboard out of sight.
The list reads the flag of the Fan Art Pack filter and has that switch while the build draws it, and no test names how many controls there are.
The stops after the search field are the two buttons of the row under it, the button that shows and hides the filters and that row's Reset.
The button that clears the search field is not in the list: it is there only while the field holds a text, and the test that types a search holds it to being the stop after the field.
The language picker's button is one of the stops, among the filters, after the bonus cards field and before the expansions' tiles.
Nothing else of the picker is held here; [language-picker.spec.ts](language-picker.spec.ts) and [language-in-filters.spec.ts](language-in-filters.spec.ts) are its own.
The rulings switch and the "Bird display" list are the stops after the promo packs, for every visitor.
The foot of the filters follows them: the button that shows the list again, where the filters stand in the list's place, and the form's Reset, which is the last stop of the filters.
The six counts are the first stops inside the filters, the tiles of the first two groups at every width of window, and the walk holds each count to standing there.
After them the walk goes through the groups in the order of the screen:
the tiles of the foods,
the nests and the power colours,
the steps of the eggs,
the two fields and the pills of the points and of the wingspan,
with the button for the flightless birds,
the steps of the food cost,
the three tiles of the beaks,
the bonus cards field,
the language's button,
the tiles of the expansions and of the promo packs.
**The chips of what is set are stops after the Reset of the row under the search row, before the filters.**
One test sets a food and a step by the keyboard and holds Tab to reaching a chip for each,
whole and in sight,
with the ring of the form's own controls,
after the Reset of the row under the search row:
back up from the filters beside the list,
and once the list is shown again where the filters stood in its place;
after the chips Tab goes on into the filters where they stand beside the list;
Enter on the first chip takes its filter off and leaves the keyboard on the chip that stands in its place,
and Space on the last hands the keyboard to the button that shows the filters.
**The counts between a phone's width and a desk's** are walked at six widths from 600 to 720px,
on either side of the width from which the counts used to stand in the search row (706px),
in the desktop project:
at each,
Tab comes from the Reset of the row under the search row to the six counts,
and each is held to standing at the head of the open filters,
to being whole in the window with nothing cut off,
to a press at its middle being its own,
and to the search field standing where it stood,
because a browser moves a row sideways when the keyboard comes to a control that the row cuts off.
A tile has no tooltip, so none can lie on the tile under it; each look is still taken again until the count rests.
The others press:
Space and Enter on the tiles of the three kinds of card and on the rulings switch;
a habitat's tile and a food through their three states,
each held to its name,
to "pressed",
to the line that describes it and to what the press told a screen reader;
every tile of the power colours,
of the nests and of the promo packs,
and the three tiles of the beaks,
of which never two are on;
every step of the eggs and of the food cost;
a number typed into each field of the points and of the wingspan and taken out again,
the cross that empties a range,
every pill and the button for the flightless birds;
every tile of the expansions,
switched off and on;
the "Bird display" list,
opened and put away by Escape with the display left as it was;
a search typed and cleared,
with the keyboard in the search box after its cross;
a bonus card chosen and taken away by the cross of its chip,
which is named "Remove",
and chosen again and taken away by the field's own cross,
with the keyboard in the field after it;
an Enter that is held on that cross,
in a field that held a chosen card,
a card and a text or only a text:
the first Enter clears the field,
the repeats come once the keyboard is in the field with its first suggestion marked,
and afterwards no card is chosen,
the address names no bonus card,
the history has what one press makes,
and the next Enter chooses the marked card;
the chip of what a group has set and the Reset at the foot of the filters;
the Reset of the row under the search row,
which puts the list back and keeps the keyboard;
and the button that shows and hides the filters,
by Enter and by Space,
which says "Hide filters" or "Filters" and keeps the keyboard beside the list,
and gets it back by Shift+Tab where the filters,
opened in the list's place,
have taken it.
Each press reads the list's counts, the six of the tiles and the rulings switch's: they have to be other counts after the first press and the counts of before after the last.
Space goes first on one control and Enter on the next, so each key makes each step somewhere.
A key that is held presses a count, a step, a pill and the switch once.
A press on a count, the Escape that puts an open list of the form away and the button that clears the search each leave the filters shown, which is read from their button.
Beside the list the rulings are seen in the list as the switch is pressed.
Where the filters stand in the list's place the rulings are in the page and not drawn:
they are seen once the button at the foot of the filters has shown the list again,
which also hands the keyboard back to the filters' button.
**The ring is read from the pixels**:
a picture of the control with the keyboard on it and one without,
and the pixels that differ between the two by 3 to 1 or more,
because what lay there before the ring is what lies around it.
A control with a ring has such pixels on every side of its middle, two or more deep, and enough of them for a line around seven tenths of its box.
The bonus cards field and the "Bird display" list are fields of Material's:
their ring goes round the field's own box,
which holds the label,
the value and the line Material draws under them,
and is measured there.
The bonus cards field's suggestions hang from that box and lie over one side of the ring while they are open (the lower side, or the upper one where they open above the field),
so the test puts them away with Escape,
which leaves the keyboard in the field,
before it measures.
The search field is no field of Material's: it shows the keyboard on its bar, whose edge is heavier by 2px all round, inside, while the caret is in the field, and is measured round the bar.
The sides are read on the row and the column through the control's middle.
Where a step has a neighbour, two of the ring's three pixels show at 3 to 1 on that side: the third lies on the neighbour's edge, which is nearly the ring's colour.
The measure is three tests, from the search field to the power colours, from the eggs to the beaks and from the bonus cards field to Reset, so that none is long.
A press with the pointer on a count, on an expansion's tile or on the rulings switch must leave no ring.
**In an open list the option the keyboard is on has the ring**,
which `ringedOptions()` reads from the option's own style:
the "Bird display" list opened by Enter,
on the display that is chosen and one arrow further,
and the suggestions of the bonus cards field when the keyboard comes to it and after typing.
A list that a pointer opened must show no ring on any option, the suggestions too, until a key is pressed in their field.
**No picture in this file is of the whole page**:
such a picture makes the headless browser report a window of 1 by 1 for a moment,
which to the form is a window that became narrow and wide again,
and filters that stand beside the list are closed and opened for it.
The last group is the first visit of the seven buttons that were no buttons,
the six counts and the rulings switch:
at the two usual sizes and at 1000px wide,
on a first visit,
each takes a press at its middle and just inside either end,
with the filters open,
which is where the counts are drawn at every width.
**A control added to the filters goes into `controls()` at its place in the order of the screen**, and into the test that presses its kind.

[fan-art-filter.spec.ts](fan-art-filter.spec.ts) is about the Fan Art Pack filter, which is hidden behind one flag (`FAN_ART_FILTER` in `src/app/store/fan-art-filter.ts`).
The spec imports the flag and runs the tests of the state the build has; the tests of the other state are skipped.
Hidden:
the open filters have no switch,
no count and no word of the pack,
in their text,
in what a screen reader is given or in an attribute,
at 320,
390,
768,
1280 and 1920px wide,
and the "Bird display" field follows the promo packs and the foot of the filters follows the field,
with no room between them for a switch,
and with Reset in the foot,
at the filters' right edge (the foot stays at the lower edge of what is seen of the filters, so the look is taken with the filters scrolled to their end);
at every fourth width from 320 to 460px,
where the end of the form is a row that wraps,
Reset ends the foot of the filters,
on one line with the button that shows the cards,
and takes a press at its middle,
the page is no wider than its window,
and the "Bird display" field keeps its 176px;
Tab from the last expansion goes through the promo packs,
which are tiles,
to the rulings switch and the "Bird display" select and then to the foot of the filters,
which is Reset and,
before it where the filters stand in the list's place,
the button that shows the cards,
and stops at nothing else on the way,
and Reset is the last stop of the filters;
a link that asks for the filter opens as the same list as without it,
and its address is put right where it stands,
with no new entry in the history (the filter alone is the plain address for the test's visitor, who has every set);
the rest of a long link is kept (the text, the sets, the steps of the eggs, a nest, the language) and nothing of it is stored;
a card's link opens the card,
and closing it shows the list without the filter;
Back and Forward to entries made while the site had the switch show those views without the filter and put the entries right,
adding none (the test adds such entries to the tab's history itself,
which the app does not hear of;
where the filters stand in the list's place it hides them before it walks the entries,
which adds no entry either,
so that the list is drawn at each);
`fan art`,
`fan art pack` and `Fan Art Pack` typed into the search box show an empty list with no chip and no note,
from a reload too;
`wetland fan art` is read as Wetland and the words;
Reset and the counts at the head of the filters are those of the list without the filter;
and on a first visit every step,
every pill and field of the typed ranges,
every tile of the beaks,
of the expansions and of the promo packs,
the rulings switch,
the "Bird display" field and the Reset in the foot of the filters takes a press at its middle,
at 1280x800,
1000x800 and 390x844.
Shown:
the switch stands among the filters with the count 255 and is the Tab stop between the rulings switch and the "Bird display" select,
pressing it narrows the list to those birds and writes `fanart=on`,
a reload keeps it and Reset clears it,
and `fan art` typed is the filter under a chip that can be removed.
To run the tests of the filter shown, set the flag to `true`, build, and run the spec; CI builds the flag as it is committed, so it runs one of the two groups.
Four other specs follow the flag where they met the switch:
[icons.spec.ts](icons.spec.ts) (the switch's icon in the panel),
[readable-text.spec.ts](readable-text.spec.ts),
[plates.spec.ts](plates.spec.ts) (what the "Bird display" select stands beside) and [view-address.spec.ts](view-address.spec.ts) (two links that ask for the filter among other things).

[keyboard-and-names.spec.ts](keyboard-and-names.spec.ts) uses the keyboard only:
it types a card's name,
presses Tab until that card's tile has the focus and opens it with Enter,
then with Space,
for a bird,
a hummingbird and a bonus card.
In a window from 1080px wide the filters are shown beside the list when the page opens, and every control of theirs is a stop of Tab between the search row and the list.
Their button is the stop before them, so on the way the test presses Enter on it, which hides them, as a player does who is on the way to the cards, and the next stops are Reset and the tile.
Each time the dialog must take the focus and be named after the card, Escape must close it and put the focus back on the tile, and Space must not scroll the list.
It also checks the tile's focus ring (shown for the keyboard, not after a click) and the names of the controls that show only an icon:
the language and expansion choices,
the bonus-card field,
the four fields of the typed ranges and the rulings' source links,
in the dialogs and in the rulings view.
The pictures and the fields are read among the filters.
The rulings switch stands there too, so where the filters stand in the list's place the test hides them before it looks at the rulings in the list.

[enter-in-search.spec.ts](enter-in-search.spec.ts) is about the search field, which stands in a row of its own at the window's top, with the button that clears it.
It used to sit inside the header of a filter panel, and that header opened or closed the panel on every Enter and Space that reached it.
The test types a name and presses Enter,
with the filters hidden and with them shown:
whether the filters show,
which their button says,
the list,
the place of its first card and the place of the page must be what they were.
Shown beside the list the filters leave the list in sight.
Shown in the list's place they do not:
the list is in the page and not drawn,
so its names are held and its first card has no place,
and the card that was found has to be seen once the filters are hidden.
At the desktop size the field keeps the focus;
at the phone size,
where the main pointer is a finger,
it gives the focus up (which is what puts an on-screen keyboard away) and takes it back on a tap,
or by Tab to the button that clears it and Shift+Tab.
Space in the field must type a space and leave the filters as the page opened them,
Enter and Space on the field's clear button must clear the search,
put the keyboard into the field and leave the filters as they were,
hidden and shown,
and the filters' own button,
in the row under the search row,
must show and hide them from the keyboard (Tab to it, where it shows a ring, then Enter and Space) and on a click.
The button says "Hide filters" or "Filters" and stays where the first press left it.
Beside the list it keeps the keyboard and Space does not scroll the page; filters that open in the list's place take the keyboard, and Shift+Tab leads back to the button.

[species-links.spec.ts](species-links.spec.ts) opens `/card/11` (American Robin) and checks the links under the card art,
which it asks for by their own element,
because a page that ends with the part about the bird has a second row of links under the same name:
eBird,
All About Birds and Wikipedia,
each with its exact address and `target="_blank"` with `rel="noopener"`,
and no request from the page to any of those three sites.

[bonus-points.spec.ts](bonus-points.spec.ts) opens two bonus cards at their own addresses and reads the scoring lines the card draws,
each number with its point symbol,
which it tells by the picture's file because a symbol's name follows the language:
Photographer's 3 points for 4 to 5 birds and 6 for 6+ birds,
where the site said 7 until December 2026,
and Anatomist's 3 and 7.
It opens Photographer in German and in Lithuanian too,
by the `language` cookie,
under the name the language file has for the card:
both said 4 and 7 points until December 2026 and say 3 and 6 in their own words,
which a script wrote from the English card's numbers with no printed German or Lithuanian card read.
Anatomist has two printings, and the last sentence of the note under its card says what the Asia expansion's printing pays.
The test finds that sentence once,
at the end of the note,
and on a first visit,
at 1280x800,
1000x800 and 390x844,
it requires every line of the sentence to be on screen and a press at the line's middle to land on the note.
`test/data-corrections.test.mjs` holds the same numbers in the card data and says where each was read.

[fit-text.spec.ts](fit-text.spec.ts) opens five bonus cards (the longest explanation,
the longest with a percentage,
the shortest,
Anatomist,
and Forest Population Monitor with its three scoring lines) on a first visit,
after a reload and from the grid,
once their fonts have loaded.
Each fitted text must be the same size all three times,
every line of text must lie inside its box and the card (compared as rectangles, not `scrollHeight`),
no text the fit shrank may still fit two pixels larger,
and the explanation and percentage must be at least 10px,
except Forest Population Monitor's percentage on a phone,
which has 8px of card left.

[egg-rows.spec.ts](egg-rows.spec.ts) holds a bird's card to laying its eggs two to a row.
A card draws one egg for each egg its bird can hold, and the card's stylesheet gives an egg two fifths of a row with its margins, so a third has no room.
The test takes, for each number of eggs from three to six, the first two birds of the build's card data that hold that many, by their card numbers, and names no bird itself.
It finds each card's tile by typing the bird's name into the search field and opens the card's page with a press on the tile.
In both places the card has to draw as many eggs as the bird holds,
no row may hold more than two (eggs whose tops are within 2px of each other are a row),
no egg may lie over another,
and none may reach out of the card.
An egg takes no room until its picture is there, so the test waits for the eggs' pictures and two frames before it reads their boxes.
A card that is wrong in the list is read on its page all the same, so one run names both places.
Its last test holds the reading itself to made-up boxes:
a third egg in a row,
also one that stands a pixel lower than its row,
an egg over another,
an egg out of the card,
an egg too few and an egg that takes no room.
A build whose card gives an egg 18% of the row in the place of 30% fails every test of it but the last, on both screens.

[power-glow.spec.ts](power-glow.spec.ts) holds the glow under a symbol in the text of a coloured power.
A card prints such a symbol on a soft glow, and the site draws it as two pictures, the symbol and under it a picture of the glow alone, or for the card and the predator as one picture of both.
It takes its cards from the build's card data by rule (the first card of a colour whose text has such a symbol, by its number) and reads which symbols have a glow from the pipe that writes them.
It names four birds, one of each colour, for one number alone: how much lighter a letter may be over a glow.
It opens a card's tile by a search for the bird's name in the address,
with no press,
and the card's page by a press on the tile,
and waits for the row's pictures and three frames before it reads a row,
because the text is fitted anew when a picture arrives.
What the glow paints is read from two pictures of the row and the room around it, one as it is and one with a clear picture in each glow's place.
The bird's own picture is painted right above the row, and a card of the list asks for it only when the card comes near the window, so the test waits for that picture before the first of the two.
The glow is not hidden for the second picture: with a glow hidden the browser puts the row together another way and paints other things of the page anew, a few pixels another shade.
A letter over a glow is held to its own darkness in the list alone: a card of a page draws its words in an ink that lets the band show through, so a letter over a glow is a little lighter there.
**And it is held on the four named cards alone (`LETTERS_HELD`), whichever card is the first of its colour.**
The darkest pixel of a thin or a small letter is its soft edge, which is part letter and part band, so how much lighter it is over a glow goes by the card's own words and by their size.
On the four cards it is 1.3 of 255 at the most at 1280x800 and nothing at 390x844, under the test's 2.
On another card of the list the same measure read 2.4 at 1280x800 with nothing wrong (the California Scrub-Jay),
and that card as the first pink one turned the test red while the hold went by the first card of a colour.
Where another card comes first of its colour, the test reads that card for everything else and opens the named card in the list for its letters.
A named card is found by its name and not by its number, which is its place in the card data.
A named card that the card data no longer has,
or that has no power of its colour with a symbol on a glow any more,
fails the test with what to do:
the hold is given another card,
with the number measured on it.
**Where the words are painted is read from pictures as well, because layout does not show it.**
A browser rounds where it draws a run of text by the box the run lies in,
so the same words in the same boxes can be painted a pixel higher or lower when something beside them becomes a box of its own.
The test takes a picture of the row as it is.
Then it puts every part of the row's text into the page anew, with each symbol as a plain picture in the box the symbol has on its glow, and takes a second picture.
A part that is put in anew is laid out from nothing: a browser keeps what it once decided of a part it has laid out, whatever is taken out of that part afterwards.
A word counts as painted elsewhere when its ink, row by row of its box, fits the other picture better a pixel or more up or down than where it is.
That look leaves the row without its glows, so it comes after everything that reads them.
The reading of a row also names anything in the text that is a box of its own (an inline block, flex or grid) and a glow that takes room in its line.
The tests of every card of a colour open the list of that colour by its address (`?power=brown`) and scroll it to its end.
The brown one, and the test of the glow that reaches furthest past its row, which reads the same list, are the longest of the file.
A build whose row does not cut what reaches out of it fails by what the row's style says:
a glow's frame reaches a few pixels past a row at the most,
and what shows of a glow ends before its frame does.
Its last test lets the service worker register, as [offline-pictures.spec.ts](offline-pictures.spec.ts) does, in a `describe` of its own.
A build whose glow has the symbol's own size, does not lighten or lies over the letters fails it on both screens, and so does one that draws a white power's seed light.
So does a build whose symbol stands in a box of its own on its glow.

[swift-marker.spec.ts](swift-marker.spec.ts) holds the Swift Start marker of a bird's card to its card's lower left corner.
The marker is the small picture that a card whose data has `Swift Start` draws there.
It is taken out of the flow, and it is laid out against the card's own box (`.content-wrapper` in the card's stylesheet), so it stands in the card's corner wherever a card is drawn.
On a card's own page it used to be laid out against what holds the card there, which holds the lines under the card too: it stood under the card, on the links to the species.
The tests take every card that has the field from the build's card data when they are listed, and name no card for having the marker, a plate or the sign that asks for hand-made art.
A card's tile is found by a search for the bird's scientific name, which every language has, and by the picture its card is painted with, which is named by the card's number.
**In the list**, a test a card: the marker lies inside its tile's card, its left and lower edges on the card's to half a pixel, a twentieth of the card high.
Those tests were green before the marker was laid out against the card's own box, and they are what holds the list.
**On its own page**,
a test a card,
with the page opened by the card's address:
the same corner,
the marker as large a share of the card's height as the same card's marker in the list a moment before,
no box under the card that shares area with the marker (the sign's line, the links' row, a link),
and each link to the species taking a press at its middle and just inside either end.
Both go at the project's own size, and the phone project then on a phone 320px wide.
Three of the cards (one with a plate,
one without,
and one of another set where the build has one) are also read on the page that a press on their tile opens and on a page that went on to them from another card (`goOnTo()` of [open-page.ts](open-page.ts)).
One card is read on the page a ruling's link of another bird leads to, where a bird's own ruling leads to a card with the marker, and the test's title says so where none does.
A card with the marker that carries the sign that asks for hand-made art is read with the sign's line between its card and the links,
where the build has such a card,
and the test's title says so where it has none.
One card is read in German (`?lang=de`), in the list and on its page.
For the same three cards the wingspan's symbol must stand at the place of the card on a page that it has in the list's card,
to a pixel at the page's size:
the symbol leaned on the same box outside the card,
one that was as wide as the card,
so those tests were green before as well.
One test holds every part of a bird's card that is taken out of the flow to being laid out against a box of the card, in the list and on a page.
The last test plays the daily puzzle of the first day whose bird has the marker, which it finds by the puzzle's own schedule and the field, and reads the card that the reveal draws.
The marker stands in that card's corner, a twentieth of the card high, and no part of the card is laid out against a box outside it.
The reveal's box is of the card's size and a positioned one, so the marker stood in the corner there before; the card's parts were laid out against that box then, and that half of the test was red.
Its title says so where no bird of the puzzle's first 120 days has the marker.

[room-on-a-bonus-card.spec.ts](room-on-a-bonus-card.spec.ts) holds every bonus card to holding its texts: no text of a card lies on another text of it, and none leaves the card.
A card's texts are its title,
its condition,
each scoring line,
its explanation and its share of cards,
and a card is a column of a fixed height (see "Cards size their own typography" in CLAUDE.md for how its texts are fitted to it together).
The spec reads every bonus card,
in every language of `i18n/languages.json`,
at both sizes,
in the four places the site draws one:
its tile in the list,
the card of its own page,
the row of compatible cards beside that card,
and the compatible bonus cards on a bird's page,
on birds chosen so that every card that can stand there does (a card that goes by a bird's name goes by the names of the language,
and the Pellet Dissector by the power text the language has,
so the birds are chosen for each language).
**The languages are read from the site's list when the tests are listed**:
a language is a test of the list with the birds' pages and a test for every 31 cards of the cards' own pages with their rows,
a language that joins the list brings its tests,
and no line of the spec names a language or counts them.
A row is held to the cards the site's own rule puts beside its card (`relatedBonusCards`), in the language's own birds, so a row that the spec did not read whole fails as well.
**The list is read across the page.**
At 1280px the filters stand beside the list when the page opens, so the test hides them before it reads the tiles, which are then as wide as the page leaves them.
Beside the open filters the list has the columns the window's width gives it, six across at 1280px, and a tile is 137px wide there where it is 193px across the page.
On tiles that small the explanation of bonus card 1007 lies on its share of cards in seven languages, and the fit makes three English conditions smaller (read on 11 Dec 2026).
No test holds the bonus cards' tiles beside the filters: the list says on its own element that the filters stand beside it (the class `beside-filters`), and nothing reads the class yet.
[card-texts.ts](card-texts.ts) is the measure, and says at its top what it reads and what it cannot see.
It reads the box of every run of letters on one line (`Range.getClientRects()` of each text node) and of every picture in a text.
Two texts lie on each other when two such boxes share more than 1px across and more than half the height of the less tall of the two.
Half,
because the box of a run of letters is the font's own,
from its ascent to its descent,
and in the cards' faces that is taller than the letters and taller than the line:
two lines that read clean share up to 0.4 of a box (the English Forest Ranger's condition and its first scoring line, in the list),
and before the condition was fitted no card of any language shared between that and a half:
the first that did not read clean shared three quarters.
Fitted,
no card shares more than the English cards do,
but the Japanese Cartographer on a bird's page at 390px,
whose explanation and share of cards share 0.47 with every text of the card at its least size.
A text is outside the card when one of its lines (the box less the half-leading on each side) or one of its pictures ends more than 1px outside the card.
It cannot see the letters themselves,
so a descender that touches a capital inside less than half a box passes,
it does not say that a text a tile cuts off is cut (such a text is outside the card, and is counted for that),
and it does not say that a text is too small to read.
By the pixels of each text photographed alone (looked at once, on 9 Dec 2026, on the cards' own pages in every language) the fitted cards have one such place:
on the Polish Forest,
Grassland and Wetland Ranger the foot of a `p` in the condition's last line touches the first scoring line,
as it did before the condition was fitted.
And it reads a card's own texts and nothing of the page around the card:
a bonus card's dialog draws its heading "Official rulings" over the share of cards of a card that has rulings and no appendix entry (the English Bird Bander is one),
as it did before,
and the spec does not see that.
On the site as it was before the condition was fitted the spec is red in every language:
for a line of the condition on the points of eleven cards,
the Dutch Forest,
Grassland and Wetland Ranger,
the Ukrainian Forest,
Grassland and Wetland Data Analyst,
and the Japanese Anatomist,
Cartographer and the three Rangers,
on the card's own page at both sizes,
and for a text outside the card,
which in English is the share of cards on three tiles of the list at 1280px and on six at 390px,
where the tile cuts it off.
No English card had a text on another.
**English is held to more**:
every drawing of an English card's condition has to be as it was before the fit,
in every place at both sizes (`room-on-a-bonus-card.english.json`, read on that site):
no size that a fit wrote,
the part of its card's height that the stylesheet asks for (5.2%, or 4.5% where the condition is long),
and the lines it had,
so a change of the fit that moves an English condition fails there.
**The record holds no px**, because the px of a condition are its card's, and a card's are its place's.
On a bird's page at 1280px a card was 209px wide where the bird had a historical plate and 189px wide where it had none,
and its condition 16.94 and 15.31px (read on 64 birds' pages, 9 Dec 2026; no card had other lines on the narrower page).
That was while the plate had a column beside the card's texts.
A card of that row is 196.8px wide there now, with a plate and without, and its condition 15.96px (read on four birds' pages, 11 Dec 2026).
Held in px, a card's line was the px of the bird's page the test read it on first, and a plate more or less, or other birds read, made the test red with nothing of the fit changed.
**When a test says that a condition is not drawn as its line of the record has it, the message says whose doing it is.**
"Made ...px by the fit": the fit moved an English condition, which is what the record is there to find, and the fit is put right.
"With no size written by the fit":
the stylesheet asks for another size,
or the place has another shape and the condition breaks into other lines;
that line is then changed by hand to what the message says is drawn,
in the commit that changes the stylesheet or the place.
A bonus card that is new has no line: the message gives the line it has as it is drawn, for each place, and the line is added with the card.
Where the message adds that the fit made the new card's condition smaller, the English card is too full, which is settled before a line is written.
`DOES_NOT_FIT` in the spec is the list of cards whose texts do not fit at their least sizes,
each with what the measure says of it;
a card that is on the list and fits fails as one that does not fit and is not on it does.
It is empty.
The last tests are about made-up words,
given by answering the request for a language's file with that file,
as the language's workbook alone has it,
and one condition changed:
a condition half as long again as the longest any language's workbook has,
on the Forest Ranger,
which has three scoring lines,
and a table of four times the rows of the tallest on the Avid Asian Avian Admirer.
The words are measured by the workbooks so that they do not grow with a translation run, and a test of their own holds them to being longer than every condition of every language file as it is.
Each shows its ground first (at the size the stylesheet asks for the condition lies on the card's first scoring line),
then the card fitted,
in a narrower window and back at its width,
with the sizes it first had,
and the condition not under its least size,
which the spec reads where the card has it (`CONDITION_LEAST_SHARE` in `bonus-card.component.ts`);
the third holds the fitted card to one size on a first visit,
after a reload and from the list.
A card's own page is reached inside the open page for every card of a test but the first, and a bird's page with [open-page.ts](open-page.ts).
That road was measured for what the spec reads (9 Dec 2026):
every text of every card,
in every language at both sizes,
once with a load for every look and once on the road,
and no size and no place of a line differed.
**From its tile is a third road, and the spec takes it for one card**, in the third test of made-up words.
A card that is opened from the list is fitted while its dialog is still growing,
and the fit compares px on rectangles that the dialog's scale has made smaller,
so a text that fits or does not fit by a few hundredths of a px can end a px larger there than by the card's address.
Every English and every Dutch card was opened both ways (9 Dec 2026):
no condition differed,
no card had a text on another or outside the card either way,
and five Dutch cards had a share of cards that was a px larger from the list:
the Forest,
Grassland and Wetland Ranger at 1280px (11px for 10px),
and the Grassland and Wetland Population Monitor at 390px (10px for 9px),
which the site had before the condition was fitted as well.
A text's own fit compares in the same way.
The made-up condition meets it once it is a word longer:
with ten made-up words,
where the workbooks give nine,
the Forest Ranger's share of cards is 7px by the card's address and 8px from its tile at 1280px,
and at 390px it is the same both ways (10 Dec 2026, on a build from before any language had a machine's texts and on one with them).
Fitting a card once more when its dialog has opened would mend it for every fitted text, and is not done.
On a busy machine with two workers, in two runs, the list with the birds' pages took 4 to 7.5 s, the own pages of 31 cards with their rows 8.4 to 15.6 s, and a test of made-up words 2.2 to 6.2 s.
Two rules of the fit are finer than the measure,
and the spec does not see a fault in either:
that a text which ended too far down is fitted to end above the next text and not to its reach,
and that a text has no reach beside a next text that the column has made smaller.
`src/app/fittext.directive.spec.ts` holds both.
**No test reads a card at another width than the two.**
A sweep at 320,
768,
1000 and 1920px (9 Dec 2026) found no card with a fault that the site before the fit did not have there,
and seventeen cards that do not hold their texts at their least sizes at 768 and 1000px,
none of them English:
on a bird's page at 768px,
where a card is 116px wide,
an explanation that is too long at 7px in six languages,
and the Japanese Cartographer there,
in a row at 768px and in the list and on a bird's page at 1000px;
and in the list at 1000px the Danish Site Selection Expert's explanation,
the last text of its card,
3.5px under the card's edge.
At those widths the fit moves English cards that it leaves alone at the two sizes:
the tiles of the three Rangers and the three Population Monitors at 768 and 1000px and the Population Monitors' own pages at 320px,
whose share of cards left the card before,
and the Photographer on a bird's page at 768px,
whose explanation ended in its share of cards.
On the Rangers' tiles at 1000px the condition is 11px where the stylesheet asks for 12px.

[bonus-options.spec.ts](bonus-options.spec.ts) reads the open list of the bonus cards field among the filters,
a row a bonus card:
the card's name,
what it asks for,
every step of its scoring and its note,
one under the other.
[bonus-options.ts](bonus-options.ts) is the measure:
it reads every row of the open list in the page (`readOptions`),
each part's box,
every run of letters and every picture,
relative to its row,
and says what is wrong with a row by what its card has to say (`faultsOf`),
under eight statements.
(a) No part of a row lies on another,
and (b) nothing lies outside its row:
both by `judge()` of [card-texts.ts](card-texts.ts),
with the row in the card's place and the name,
the condition,
the words of each step,
the number of each step and the note,
as far as it is shown,
as its texts;
a row wider than the list,
a row that holds more across than it shows and a list that scrolls sideways are of (b) as well.
(c) A row is as tall as what it holds: no part holds more than it shows, and the room above the name and under the last part is the row's own room and no more.
(d) The row says its card: the condition, every step of the card's scoring in the data's order, in the language's own steps, with the pictures the step's marks name, each of them drawn, and the note.
(e) A number stands beside its step's words: on the line of the word next to it, after the words before it, with its feather beside it.
(f) The name, the condition and the note have the row's whole width.
The note is whole where it has two lines or fewer and cut after two, by the rule that draws an ellipsis, where it has more; and no other text is cut or made for a cut.
What a row has to say is read from the card data and the language's file as the site merges them (`cardsIn`): a text the language lacks is the English one.
**A language that joins `i18n/languages.json` brings its test with it**: the spec makes a test of every language of that list, and names none.
The windows are 1280x800 and 772x1024 on the desktop and 390x844,
360x800 and 320x640 on the phone:
the list is 288px wide beside the filters,
700px,
its widest,
from 772px,
and 334,
304 and 272px on the three phones.
**The list is read at rest** (`listAtRest`): it opens with a movement of its own, and a row that is read during it is smaller than it is.
**The measure is tried on planted faults**,
each put into the page as a stylesheet or the row's code would make it,
and each has to be named by the statement it breaks:
a row of a fixed height,
a number over its words and under them,
a step broken between its words and its number,
every step but the first taken out,
a step that is in the row and not drawn,
a step without a number left out,
the note cut after one line,
not cut at all and cut without the rule,
a cut on the condition,
a column at the right,
the scoring pulled up over the condition,
a name that leaves its row and a row wider than the list.
**What the measure cannot see**: whether a picture is the right picture beyond its file's name, and whether a text can be read; the test of the states reads the colours.
**The ellipsis is read from the pixels.**
An ellipsis is in no tree of the page: the rule that cuts the note draws it.
Each note is pictured as it is and again,
where it stands,
cut plainly at the same height,
by a style of its own element:
a note that is cut differs between the two at the end of its second line and nowhere else,
and a note that is whole is the same picture twice.
The plain cut is put on one note at a time,
because a note that stands a sixty-fourth of a pixel lower can have a line of its letters drawn a pixel lower:
with the plain cut on every note at once,
two whole notes down the list differed over a whole line.
A second test opens the own page of each card whose note the list cuts and holds the note there to its whole text, with no rule that cuts it and every line inside the card.
**The states are read from the page's picture**:
the ground 8px inside a row's left edge and 12px under its top,
at rest,
under the pointer,
for the active row and for a row that is pressed and held,
each against the others by the ratios the site had before the row was drawn anew (1.08, 1.27, 1.17 and 1.26 at the least).
The ring is held to its rule (3px of the look's ink inside the row, only while the keyboard works the field),
to 3 to 1 on the row's ground,
and to lying on nothing:
every letter and picture of every row is further inside the row than the ring is wide.
Every text of a row is held to 4.5 to 1 on each ground by [contrast.ts](contrast.ts);
the ground of a pressed row is a layer of Material's over the row,
so there each text's colour is held against the picture's ground.
**The keys**:
the list is opened by the keyboard,
and after every arrow,
down to the last row and back to the first,
the active row is whole in the list's view,
to a tenth of a pixel;
then Enter,
Escape and the cross.
A second test makes the list 150px low, so that English rows are taller than it: such a row is shown from its top, to a pixel, and a row that fits is whole.
**A press** on a row's name,
on its condition,
on a step of its scoring and on its note each takes the card:
one chip more,
the field emptied,
the card no row of the list,
and four cards in the address,
each once.
Under the published name, with the counter answered by the stand-in, the four presses tell the field's name once and each card once, by its number.
After a press that takes a card the list is opened again by a press on the field's own input: the middle of the field is a chip's by then.
**The name of a row for a screen reader** is read from the browser's accessibility tree:
the card's name,
with a picture of the name said before it,
then the condition,
every step and the note,
in that order,
and "point icon" for every feather.
A condition that is a table is left out of that look: a browser puts no cell of a table into the name of the option it stands in, on the site before as now.
**The list's room**:
at each window,
with the page as a press on the field leaves it,
with the field brought to the window's foot and with the field brought high into the window,
under the search row,
the list lies on neither its field,
the row with the count of cards,
the search row nor the filters' foot,
and inside the window;
with the field at the window's foot it opens upward,
and with the field high in the window it opens under the field,
with the filters' foot in the window under it,
beside the list too.
In each of the three places a letter is typed into the field and taken out again:
the first letter brings the field's cross on a line of its own,
so the field ends lower and Material places the list again,
and the list has to keep to its room with the letter and without it,
as tall with the field emptied as it opened.
The test waits for the cross, for other rows than before and for a list that stands still: Material places the list a task after its rows have changed.
The desktop adds 1280x600, 1080x800 and 1920x1080 to its windows for that.
Each window is a test of its own: one test that walked the desktop's five took 20.5 to 23.3 s of its 30 s on a busy machine with four workers (14 Dec 2026), and a window takes 3.9 to 4.9 s.
A second test types a text that leaves one row (`anat`, which one card has).
It brings the field so far above the filters' foot that the row lacks 40px there and fits under the field down to the window's foot,
which is where Material then puts the list:
the list has to stand under the field,
cut to its room,
and end above the foot,
when it opens with that row and when the text is typed into the open list.
It runs at 1280x800 and 1280x600 and at the phone's three sizes: at 772x1024 the field stands 425px above the foot with the page at its top and comes no nearer.
A last test makes the list 440px tall whatever room it has.
At 1280x800, where the list opens upward 335px under the row with the count of cards, the look has to name that row.
On the phone, at 390x844, where the list opens under the field 339px above the filters' foot, it has to name that foot.
On a busy machine with four workers the test of a language took 2.5 to 5.5 s, the walk with the arrows 9 s, and the test of the planted faults, the longest, 16 s.

[de-bonus-cards.spec.ts](de-bonus-cards.spec.ts) opens three bonus cards of the Asia expansion in German,
each from the list and at its own address:
the two whose points line was read on a German card (Bewahrer gefährdeter Arten, Gewölleanalytiker) and Vogelzüchter,
one of the nine whose line was read on no German card:
it shows the line the German file has for it,
which the file then marks as a machine's or as another card's printed line,
and the English line where the file has none.
The list is opened with the bonus cards alone, because a German word finds birds too.
Each has to show its scoring lines and no other,
every number with the point symbol,
its condition with the symbols the card prints,
the German appendix entry under "Appendix entry",
whole and as the language file has it,
and no line of text or symbol outside the card.
The German file used to have the appendix entry where the points belong: on the build from before, what the Vogelzüchter's card holds ends 415px under the card at 1280px and 334px at 390px.

[readable-text.spec.ts](readable-text.spec.ts) is about the page's own text standing out from its ground:
4.5 to 1,
and 3 to 1 for type of 24px and more (18.66px in bold) and for a symbol of the icon font.
[contrast.ts](contrast.ts) is the reader: for every text its colour and the ground of each element it stands in, at the strength those elements give them.
A switched-off filter used to be drawn at half strength, words and picture together, and a reading of `color` alone does not show that.
The tests open the list on a first visit (read whole,
with the band,
the search row,
the row under it with the number of cards and,
where the filters stand beside the list,
the filters with the six tiles that carry a count),
a search that finds nothing,
the filters with their tiles and their switches off and on (also at 720px wide, where they stand in the list's place with those six tiles at their head),
the expansions' tiles with one switched off,
a bonus card,
a bird's page,
and the page of a bird whose Fan Art Pack card faces another way (the line about that beak must be in the page's ink and its note in the page's soft brown),
and fail on any text on a plain ground that is under its line.
The counts stand among the filters at every width, on the ground the switches stand on.
With the birds switched off each habitat's tile reads 0,
because a habitat's tile counts birds,
and the hummingbirds' tile reads its own number:
the test of that state holds the three habitats' numbers to being painted,
each tile to full strength and no number to being faint.
While they stood in the header of a filter panel that header was darker under the keyboard and under the pointer, and the counts were read on it then too.
With the switches on, the rulings in the list are read with the whole page, once the filters are hidden where they stand in the list's place.
They also hold "off" to looking off:
the picture of a count and of an expansion at half strength,
and 2 to 1 between the off and the on colour of the rulings switch,
of the Fan Art Pack's (while the site has that filter; hidden, the switch and its symbol must not be among the filters),
and of an expansion's name.

What it does not judge.
The tests hold only the views they open:
not the rules question page,
not the note of a pack,
which a visitor who chooses Robbie's birds is shown,
and not the list of plate credits,
which the page of every bird that has a plate opens.
The bird's page they open is the Osprey's, which has a plate: the lines of the credit under it are read with the page, each on the sheet's paper.
The reader cannot work out a ground that is a picture, so text on a picture is judged only where a test asks for the pixels under it (a screenshot taken with the letters hidden).
No test does today.
On a bird's page the test opens the fold of the related rulings, which a phone has, and the power in words, the last tile of the card in words, is on plain paper and is read like any other text.
The footer's text is not looked at.
The reader follows a text's own ancestors,
so it does not see a ground that something else darkens:
the layer Material lays over a chip while the keyboard is on it,
or the shadow of an open list on what lies beside it.
The faces of the cards are left out, because they follow the printed cards.
One place was known to be under 3 to 1 and is still not in the test:
the site's name,
which is in the page's ink now,
10.8 to 1 on the page's plain ground by the two colours;
to the reader it still stands on a picture,
the bird's behind the page's head,
so it is not judged;
[look-list.spec.ts](look-list.spec.ts) holds the name's colour against the ground's token,
at 3 to 1,
where the name is drawn,
and not the pixels behind it;
where the tips of the bird's wing feathers reach the name is told in "The list on the page's ground" in [CLAUDE.md](../CLAUDE.md).
The cross that closed a bonus card was the other: a bonus card opens as a page now, and its way out is the word "Back" in the page's bar.

[bonus-card-cross.spec.ts](bonus-card-cross.spec.ts) holds what leaves a bonus card, "Back" in the bar of its page, from the pixels a browser paints.
A bonus card's dialog had no surface of its own,
so the cross that closed it stood on whatever lay behind the dialog,
and it was once white at half strength:
1.54 to 1 over the dimmed search panel at 390x844.
The bar of a card's page is opaque, so "Back" stands on the bar whatever the list behind it shows, and it is held to the lines the cross was held to.
The test puts the list behind the open card at its top,
at a card's coloured band and at the background between two rows of cards (it opens the card over the list as it stands, the way Forward does),
and requires the word of "Back" to be 4.5 to 1 on its fill,
its edge to be 3 to 1 on every pixel of the three CSS pixels round the button,
and those pixels to be the bar's one colour.
A second test puts the keyboard on "Back": a ring shows round it, 3 to 1 on the bar, and the word, the fill and the edge are what they were.
A third puts the mouse's pointer on "Back" and then holds a press on it: under each the word and the edge keep their lines; let go, the press leaves the card.
A fourth is about the page under the bar,
on a phone 320,
360 and 390px wide:
as the card opens and with the page scrolled by 300px under the bar,
"Back" is whole inside the window and 44px high or more,
every point of it takes the press,
every pixel of the middle of its edge has the edge's colour and every pixel just inside the edge its fill.
A fifth,
on a first visit at 1280x800,
1000x800 and 390x844,
holds "Back" to one button named by its own word,
the bar's only button,
with no button named "Close" on the page,
44px or more each way,
that takes a press at its middle and at the corners of a square of 44px about it;
the press leaves the card.
The last measures the other ways out of a dialog that stand on a ground of their own:
"Back" of a bird's page,
in a bar that also holds the pair,
by the same lines,
and,
while the site has that page,
the cross of the rules question page against every pixel under it.
[way-back.spec.ts](way-back.spec.ts) holds where "Back" leads.

[plates.spec.ts](plates.spec.ts) covers the historical plates,
which are the last option of the "Bird display" select and what a visitor who has chosen nothing is shown;
the select stands at the end of the filters' form whatever the search text is,
and the filters have no other control for the plates.
In a window narrower than 1080px the open filters stand in the list's place,
where a card that is not drawn paints no bird and a list that is not drawn takes no cards,
so a test that has looked at the field or made a choice there shows the list again before it looks at the cards.
With nothing chosen,
every card of the list's first page whose bird has a plate is painted with it,
every other card keeps its silhouette,
and no card of that page draws a beak mark,
which a card of the list draws only while a beak filter is on;
each picture is asked for once,
no credits file and no larger picture is asked for by the list,
nothing has opened,
nothing is stored,
and the "Bird display" field says "Historical plates".
With the silhouettes chosen,
four pages of the grid paint no card with a plate and request no plate picture and no credits file;
the page of a bird that has a plate then shows the plate with its credit beside a card that is the silhouette,
and of the pack asks for the credits once and for that one picture,
and the page of a bird without a plate has none.
With Robbie's pack chosen the list asks for nothing of the pack either,
and the page of a bird that has a plate and one of Robbie's drawings shows the plate beside a card that is painted with the drawing;
the pack's note opens when it is chosen,
under the pack's name.
With nothing chosen,
in English and in German,
the Common Grackle shows its plate (loaded from the site itself) with no beak mark in the list,
the card of its page draws the printed beak direction,
and its page shows the plate whole in a place of its own with the credit under it:
one line names the library the scan comes from and the source,
whose name is the link to the scan,
and the credit's button opens the list of every credit.
The American Robin's credit, whose scan's page names nobody, has the source alone.
Abbott's Booby, which has no plate, and the Ultramarine Grosbeak, whose plate is held back, keep their silhouettes and their pages have no plate.
No note opens when the plates or the silhouettes are picked in the list.
The footer says in one line what the painted birds are,
in both languages (in German the sentence in English, as the language file has it, before a button with the German name),
and its button opens the credits list,
which has a row for every plate of the build's own data.
The select's names follow the language:
after a German page is loaded again,
where the select is drawn before the language file is there,
and after the language is changed in the open filters,
the closed field and the list name the plates in that language.
The closed field shows the name of each pack whole,
in every language that has a name for the plates,
at 1280,
390 and 320px (on two lines at 320px, where the row has no room for more),
and with a long name chosen the field and the Fan Art toggle stand in the form where they stand with "Silhouettes",
and the form is as large as with that name.
The two places are read in the form, which scrolls by itself beside the list, and the form's size is what everything after the field stands by.
Reset stood after the field while the filters were a panel; it is in the foot of the filters' frame, which stays where it is whatever the form holds.
The field's box is as tall with two lines as it is on a 390px screen with one.
That is a test a language and a width, because with every language in one test a width took a minute.
A language whose name for the plates is longer than the field holds,
at a width,
is named in the test (`NAME_CUT`):
the field ends such a name with an ellipsis,
and the test holds it to being cut and to moving nothing,
so that a shorter name takes the language out of the list.
While the Fan Art Pack filter is hidden its toggle is not in the row: the test then requires that, and no longer holds the field to sharing its line with Reset on a phone.
On a build that draws the toggle the field is held to sharing its line with the toggle on a phone.

On a card's own address, with the language file held back until the credit is on screen, the credit's words follow it, on a plate whose page names a library and on one whose page names nobody.
With the file of credits held back instead,
the page shows itself at its limit,
three seconds after it is opened,
and must hold the plate's place with no picture in it,
and when the credit arrives nothing in the page may move:
the parts of the sheet are measured before and after,
and the browser's own layout-shift entries must be none,
at 390,
900,
1200,
1280,
1424 and 1920px.
From 860px the plate has a column of its own,
in the page's container "Bird",
and a page that was shown before its credit came holds the room of the longest credit there,
so the longest credits are opened in every language that has words for them,
in that column,
which is 320px wide,
at 860px and at 1424px of window,
and none may be taller than that room.
The pages of that test are shown with their credits and most of them hold no room,
so the test reads the room as a page that was shown before its credit came holds it ([credit-room.ts](credit-room.ts)).
That is a test a language.
Its first card is loaded from the card's address,
the page then goes on to each next card the way Back and Forward do,
and every card is looked at in both windows,
the second in the same page with the window made the other size.
[open-page.ts](open-page.ts) is that road, and says what was measured before these tests took it: the credit's room, its height and its width are the same on it as on a page loaded for every look.
On a phone the page's plate is put in only when its place comes into view, and its file is asked for once, for the card.
A credit whose record names no work leaves it out, a hummingbird's has no sentence about a beak, and a library that asks to be cited with a shelf mark is named that way.
On a 390px and a 320px screen, in Polish, Dutch, Japanese and Spanish, the longest credits must lie under their plate and inside the page, with every line inside the credit and nothing over the link.
One test serves a made-up plate in the place of a real one:
the credit that `scripts/plates/import-plates.py` writes for a plate from a book at the Internet Archive ([made-up-plate.mjs](made-up-plate.mjs);
`test/plates.test.mjs` runs the import on its record) and a picture of one flat colour made by the test.
The card and the page must show that picture, and its credit and the credits list must name the library that scanned the book and the source, and link to the leaf.
A second made-up plate has what no plate of the pack has today,
a ground that rests on the year of publication beside a painter who died less than 100 years ago:
its credit and its row in the list must say when he died and that the source states no rights,
each in a sentence of its own after the ground,
in English and in German.

The plates from books at the Internet Archive are opened as the build ships them,
in English and in German,
one for each way such a credit says why its plate is in the public domain:
the Rufous Owl (the artists the plate prints died more than 100 years ago),
the House Crow (in print by 1849,
which is the ground whose words are arithmetic) and the Acorn Woodpecker (published in the United States before 1929,
from a book whose record holds nothing about rights but a copyright notice of 1855,
which the credit says in a sentence after the ground,
with the year).
Each page must show the plate whole,
loaded from the site,
with the library the book's record names,
the Archive as the link to the leaf,
and the ground with what it has beside it;
the bird's row in the list must say the same.
The Acorn Woodpecker's credit also follows a late language file.
The American Coot's plate is one whose painted scene was left out:
its credit must say "Edited for Wingsearch: painted scene removed." right under the artist,
the work and the year,
in letters no smaller than the line about the scan,
on the page and in the bird's row of the list;
the rows of the list that say it must be exactly the plates whose credit in the build's file says that the scene was left out,
and no such plate may have the line of a plate that was edited after the cut as well.
The Acorn Woodpecker's credit,
which is of a plate that was edited after the cut,
must have that line and not this one,
and the American Robin's,
which was cut from its paper and nothing else,
must have neither.
On a first visit,
at 1280x800,
1000x800 and 390x844,
every line of the Acorn Woodpecker's credit and of the American Coot's,
the line about the edit of each among them,
its link and its button,
and every line of the bird's row in the list are hit at their middle,
line by line,
and each must be what is there;
the question must still be on the page afterwards.
The same is tried on the Double-Crested Cormorant's credit and on the Orange-Breasted Bunting's,
each with the sentence after its ground among its lines:
that the book's name for the bird was first given to another bird,
and that the source states no rights.
The test waits until the page is shown before it hits anything: a page holds back what it holds until its symbols and its fonts are there, and a tap lands on nothing that is held back.

On the Coal Tit, which has six eggs, the beak marker touches neither the eggs, the wingspan nor the power text.
On the Barn Owl, which faces neither way, it is both beak icons, faded, under a stroke at least 2px thick.
Both are cards of the list, which draws the marker only while a beak filter is on, so each test opens the list at an address with a beak filter that lists its bird.
A choice of the silhouettes is stored and is the next visit's display,
the plates chosen again take the stored choice away,
and a stored choice of the plates or of Robbie's birds is kept and shown;
a choice changes no search result and Reset leaves it alone,
the credits list says where the scans come from,
what the credit of a scan under a licence holds and why a plate can be held back,
and has a row for every plate in the manifest,
with its artist,
who its scan comes from where the credit names one,
its source and the link to its scan,
what its plate stands on,
which is its ground where the build's file of credits gives it one,
and otherwise the licence of its credit,
named by the link to that licence's text,
with no line of a ground,
and no row for a plate that is held back,
`ngsw.json` lists no plate,
and no test makes a request to a host of Wikimedia or of the Internet Archive.

On a first visit,
one test walks everything the pack adds or moves,
at 1280×800,
900×800 and 390×844:
the "Bird display" field and Reset,
which stands in the foot of the filters,
the Fan Art toggle while the site has that filter (`FAN_ART_FILTER`; hidden, the walk requires that it is not among the filters),
the three options,
the note of Robbie's birds with Close,
the cards of the list's first page that show a plate (no beak filter is on in the walk, so none draws its beak mark: `beak-mark.spec.ts` presses that mark on a first visit),
the page's plate,
the link to the scan's page and "Plate credits" under it,
the list of credits that button opens with the links to the scans' pages in its first two rows,
as many links to a licence's text as the build's file of credits gives the list,
one for every credit with a licence and one more for every such credit that names the licence its picture is offered under,
its first link to a licence's text and Close,
and the link to the licence's text under the plate of the first of those cards whose scan is under a licence that asks for credit.
The cards are walked with the filters as a visit begins: closed where they would stand in the list's place, and left open beside the list.
A card of the list is painted once it has been near the screen, and on the phone a visit begins with some cards of the first page far from it.
So the walk brings the cards that still wait near once, by a scroll to the eighteenth, and puts the page back to its top, where the first eighteen stand as they stood.
For each part it asks the browser what a press would land on,
at the part's middle,
4px inside its left end,
its right end and its upper edge and 8px inside its lower edge,
where the part stands and again scrolled to the lower edge of the window,
and then presses the part at its middle,
with the mouse or,
on the phone,
with a finger.
A point that lies under the search row,
which stays at the window's top,
or under the foot of the filters,
which stays at their lower edge,
is out of sight as a point under the window's edge is:
what scrolls under one of the two is pressed once it is scrolled out from under it.
The edges are asked about because two things that overlap by a part can each still own their middle.
8px and not 4px at the lower edge,
because a button of Material's takes presses 6px above and below its own box:
while the filters were a panel Reset stood right under the "Bird display" field at the two wide sizes,
and the lowest 6px of the field's empty hint line were Reset's by that.
Reset stands in the foot of the filters now, and the walk asks at 8px as it did.
A link in running text is asked about across each of its lines only.
What the five points do not see is an overlap at a corner, which reaches the middle of no edge, and a strip along an edge that ends before the point there.
The page itself says where each press landed, by a listener that hears a click before anything else does.
A press on a link to a scan's page or on a link to a licence's text is stopped once it has been heard,
because a link would open another site;
every other press goes on to do what it does,
and the test checks that it did.
At the end no cookie is written and no second tab is open.
The two wide sizes run in the desktop project and the phone's size in the phone project.
The dialogs and the select's list are drawn in the browser's top layer: there the walk guards against whatever is put into that layer after them.
After a press with the mouse the test moves the mouse away: left on Reset it keeps Reset's tooltip up.
While the filters were a panel and a tooltip took the presses where it lay,
Reset's tooltip had no room under Reset at the lower edge of the window,
was drawn above it,
over the "Bird display" field,
and took a press at the field's middle.
A tooltip of the form takes no press now, and the mouse is moved away all the same.
A tap brings a tooltip up as well,
for a tenth of a second:
the browser sends a mouse's events after a tap,
and the tests' phone has a desktop's user agent,
by which Material shows a tooltip to a mouse (with a phone's user agent a tap brings none).
After either kind of press the walk goes on when no tooltip is left.
With `E2E_PICTURES=<folder>` the walk leaves a picture of each of its states in that folder.

[plates-licence.spec.ts](plates-licence.spec.ts) is about a plate whose scan is under a licence that asks for credit.
With the plates chosen,
the American Avocet's page has under its plate,
between the line about the scan and the ground,
a line that says what this site changed in the picture (it was cut to the card) and names whom the licence asks to be named and the licence;
the licence's name is a link to the licence's own address that opens a new tab,
every line of the credit is inside it,
the credit is under the plate and no taller than the room the page holds for it,
and a press at the middle of each link lands on the link.
The bird's row in the credits list has the same line,
the list says above its rows what was done to such a picture,
and every plate whose credit holds a licence has the line in its row,
with that licence's address,
and no other row has one.
One test follows the link,
under the plate and in the list,
in a browser profile of its own where every address of another host is answered by the test:
nothing leaves the site before the link is pressed,
each press opens the licence's address in a new tab that cannot reach the page it came from,
and no request reaches Creative Commons.
Four plates of the pack are under a ShareAlike licence and one of them rests on its licence alone,
and the tests of those credits serve made-up ones all the same,
so that they hold whatever the pack has ([made-up-licensed-plate.mjs](made-up-licensed-plate.mjs); `test/plates.test.mjs` runs the import on each record).
One serves a museum's scan that rests on its licence alone:
its credit and its row name no ground,
and name the licence the adapted picture is offered under,
which that licence asks for,
with a link to that licence's text.
Two serve a person's own picture under CC BY-SA 3.0,
as it is cut and edited after the cut:
under the plate and in the bird's row the credit names the picture's maker,
its title,
CC BY-SA 3.0 as a link to that version's text,
the copyright notice of its page,
what this site changed (for the edited one in the edit tool's words, and with no line "Edited for Wingsearch" beside it),
and CC BY-SA 4.0 as the licence the adapted picture is offered under,
a link to the text of 4.0;
the addresses are read from the links,
no word reaches past the credit or the row,
the credit is under the plate and no taller than the room the page holds for it,
each link takes a press at the middle of each of its lines,
the name of each licence stands on one line (it has a hyphen in it, where the list's row broke it on a phone),
and nowhere do the words "the same licence" stand.
One serves a person's own picture under CC BY 4.0,
whose credit names no offered licence,
and then a picture under CC0,
whose credit and row say that its maker waived all rights in it and have no line about a licence.
One serves a plate that rests on two years ([made-up-plate.mjs](made-up-plate.mjs)):
under the plate and in the bird's row the credit names who painted it,
says in one line the year the painter died and the year the plate was published,
and has the link to its source,
with no word past the credit or the row and no sentence about a death beside the ground.
One serves an old plate whose page speaks as the holder of the file:
the credit and the row name the library the scan comes from,
the account and the licence,
whose address is read from its link,
beside the ground of the plate itself.
A licensed plate's credit has a line more than any other,
so with the file of credits held back the pages of the bird and the hummingbird whose licensed credits are the tallest are measured before and after it arrives,
at 860 and 1424px:
nothing may move,
and the credit may not be taller than the room held for it.
On a first visit, with nothing chosen, at 1280, 1000 and 390px, a press at the middle of the licence's link lands on it, under the plate and in the list, and no cookie was written.
The same is tried for the made-up edited picture under a ShareAlike licence,
opened by its card's address on a first visit:
the link to the source,
the link to the licence and the link to the licence the picture is offered under each take a press at the middle of each of their lines,
under the plate and in the list.
With the silhouettes chosen, the Avocet's page shows the plate with the licence's line under it, and its card stays the silhouette.

[plates-edited.spec.ts](plates-edited.spec.ts) is about the plates that this site edited after they were cut to the card (`scripts/plates/style/`).
With the plates chosen,
the page of each of the six that were edited first,
and of the first plate that was only cut again,
has under its plate,
after the line about the scan and before the ground,
the line "Edited for Wingsearch:" with what was done,
which is what the build's file of credits says of that plate;
the line lies inside the credit,
and the card and the plate's place are painted with the pack's file of that bird;
on the phone,
which has three device pixels to a CSS pixel,
the plate's place has the larger picture of the same edit where the build's file of credits says the plate has one,
and the card still has the pack's file.
The three plates that were looked at with them and left as they are have no such line.
The credits list has the line in the rows of those seven,
in as many rows as the build's file of credits has edited plates that are under no licence and in none of the three,
with what was done said in the licence's line of an edited plate that is under one,
and says above its rows what was done to some plates and how,
and after that,
in the same paragraph,
that a painted scene was left out by the cut where a credit says "painted scene removed".
The spec types no list of all edited plates, so a plate that is edited later changes nothing in it.
In German, Polish and Japanese the line reads as the language file has it, under the plate and in the list, which is in English until a translator has the rows.
With the silhouettes chosen,
the page of an edited plate shows the edited picture in the plate's place with the line that says what was done,
on the phone the larger picture of the same edit where the build's file of credits says the plate has one,
its card stays the silhouette,
and of the pack's pictures each page asks for one,
the file its plate is drawn from.
That every line of such a credit takes a press at its middle on a first visit (at 1280, 1000 and 390px),
that nothing moves when the credit arrives late,
and that the room held for a credit is enough for the longest one,
which is an edited plate's,
is in [plates.spec.ts](plates.spec.ts),
on the Acorn Woodpecker's plate.

[credits-gap.spec.ts](credits-gap.spec.ts) is about what stands under the credit of a plate on a page that goes on under its plate:
with the part about the bird,
or with the bird's map of recorded sightings alone.
It names no bird.
It finds its pages in the files the build ships:
the first card that has a plate and the part,
the credits that say the most and the least,
an edited plate,
a scan under a licence,
a plate whose painted scene was left out,
a plate with a second species,
hummingbirds,
a bird whose map stands alone under its plate,
where the build has such a bird,
and five spread over the cards that have both.
The gap is measured from the lower edge of the credit's last drawn line to the top of what follows the plate, and from 860px from the lower of the two columns' ends, the fan art's and the plate's.
The ordinary distance is the same measure with no room held, which the test takes by setting the room to nothing on the open page and reading again.
Under a credit that is there when the page is shown the gap must be that distance to a pixel,
and the credit's box no taller than its lines:
on the phone at 390,
375 and 320px,
on the desktop at 1280,
1440,
1000,
860,
859 and 761px,
and in German.
With the file of credits held back and everything else there, the page must still be held back, and no frame may show a plate's place without its credit before the page's limit.
With the file held back past the limit,
the page shows itself with the plate's place empty over the room,
says so (`credit-late`),
and when the credit comes every part of the sheet must begin where it began,
at each of those widths.
The credit is let go at the size the page was opened at,
with the credit's place brought to the window's middle,
and from then until the page is at rest with its credit the browser must report no layout shift.
The test reads every shift of that stretch, also one that the browser takes for the answer to an input, because the window was made that size shortly before.
With files that never answer the first page must be held for its limit and the next pages must not, each with the room held; once the credits are here the page that is opened must hold none.
The next card opened from a page must have its credit when it is shown.
A file that cannot be fetched must give the plate's place up before the page is shown.
The credit of every plate that has a map alone under it must be no taller than the room of a late page, thirty cards a test, because no other test opens those pages for it.
The bird's credit that says the most is opened in every language of the site on a screen 320px wide, six languages a test, and must leave two of its lines free in the room of a late page.
The browser of these tests sets letters on whole pixels and a visitor's Chrome sets them between pixels,
where a sentence that fills its lines here takes a line more:
one of the two lines is that line,
and the other is the line the room has to spare over the tallest credit.
While every card with a plate has the part about the bird, no page has a map alone under its plate, and no test of such a page is made.
And a page that ends with its plate must hold the room of the plate's column from 860px and none below it.
[credit-room.ts](credit-room.ts) is what a test reads the room of a late credit with:
it marks the open page as one that was shown before its credit came,
reads the room and takes the mark off,
or leaves the mark on for a test that needs the page laid out that way.
A test that holds a credit to "the room the page holds for it" on a page that is shown with its credit reads the room that way,
or it holds the credit to nothing:
such a page holds no room where something follows the plate.

[display-and-plate.spec.ts](display-and-plate.spec.ts) is about the plate of a bird's page and the "Bird display" list, by who the visitor is.
The page of a card the site has a plate for shows the plate to every visitor, and the list says how the cards are painted and nothing else.
A visitor who comes for the first time,
one who chose nothing,
one who chose the silhouettes,
one who chose Robbie's birds and one whose stored choice is a pack the site no longer has each open the American Robin's page by its address:
the plate must be there with its credit,
line for line as the build's file of credits gives it,
with the link to the scan's page opening a tab of its own and the button "Plate credits";
the card on the page must be painted as the visitor's display has it,
with the one beak mark the card of a page has whatever it is painted with,
and the plate must stand under the card,
in the page's container "Bird":
at 1280px in a column of its own to the right of the fan art,
and on a phone after the fan art.
For the three whose display is the plates (the two who chose nothing and the one whose stored pack is gone) the card is painted with the plate,
the list behind the page paints its cards with plates,
and every picture of the pack that was asked for is the picture of a bird that has a plate.
For the two who chose another display the card is the silhouette or Robbie's drawing;
of the pack the page must ask for the credits,
the boxes and that one picture,
and the list behind it must paint no card with a plate and ask for nothing more.
Nothing may be kept for a visitor who comes for the first time, a stored choice of the silhouettes or of Robbie's birds must still be stored, and a stored pack that is gone must be taken away.
The page of Abbott's Booby,
and of the first hummingbird card without a plate where the card data has one,
must have no plate,
one column in its container "Bird" at 1280px,
and no request to the pack for that page,
for a visitor who chose nothing and for one who chose the silhouettes.
Where every hummingbird card has a plate, the test goes over Abbott's Booby alone and says in its output that it left the hummingbird out.
With the file of credits answered with a 404 the Greater Roadrunner's page must be the page of a bird without a plate,
with no picture of the pack asked for by a visitor who chose the silhouettes and no larger picture by one who chose nothing,
and the next page must ask for the file again and show its plate.
With the request for the credits failing only once the page is shown,
a page that ends with its plate must first have the plate's place without a credit and then give it up:
at 1280px the container "Bird" goes from two columns to one,
on a phone it has one column before and after,
and at both sizes every other part of the sheet stays where it was and the card and the text beside it stay as wide as they were.
That move is in sight, and the test pins it as what the page does today: the place cannot be kept for a credit that never comes.
Its page is looked up and not named, because more birds get the part about the bird with every batch: the first card of the card data that has a plate and no such part.
When no such card is left it is the first card that has a plate,
shown as a card without the part is shown:
the test answers the request for the site's script without that card's entry of the list of the cards that have the part (`withoutItsPart()` of made-up-sightings.ts),
and holds the script to having been answered so.
When no card has a plate the test fails and says so.
Nothing may move when the credit arrives late.
At 390,
900,
1200,
1280,
1424 and 1920px wide,
once for a visitor who chose the silhouettes and once on a first visit,
six pages are loaded with the file of credits and the file of boxes held back,
for a visitor who chose the silhouettes and on a first visit (the pages `plates.spec.ts` opens for a visitor whose cards are painted with the plates:
a short text beside the card,
a long credit,
a page that goes on with the part about the bird,
a library named by a citation,
a hummingbird,
and the page whose plate column is the tallest by the most);
the two files are let go one after the other,
in either order,
and after each every part of the sheet must begin where it began,
with no layout shift inside the page.
For every sixth bird that has the part about the bird and a plate,
read from the build,
one test loads the page with the credits held back,
for a visitor who chose the silhouettes,
at a width that is another from bird to bird (the widths where the layout changes, 761 to 1440px on the desktop and 320 to 760px on the phone):
every part of the sheet must begin where it began once the credit is there,
the credit must fit the room held for it,
and the plate,
its credit and the part must stand clear of each other.
On a first visit,
at 1280x800,
1000x800 and 390x844,
the Greater Roadrunner's page is opened from the list:
a press at the middle of the plate,
of every line of its credit,
of the link and of the button must land on it;
a press on the plate must change nothing;
the link is then pressed and must open the scan's page in a tab of its own that cannot reach the page it came from,
and the button is pressed and must open the list of credits with that bird's row;
the question must still be there at the end and no cookie may have been written.
One test is about the sentence that ends a bird's credit, "The beak icon shows the printed direction."
It opens the build's first bird with a plate that faces one way and the first that faces neither way,
for a visitor who chose the silhouettes:
the card of the first has its beak icon under the eggs,
the card of the second has both icons,
struck through,
both credits say the sentence,
and the second page says the direction among the tiles of the card in words as well,
in words for a screen reader.
For a visitor who chose nothing the second bird's card must draw the same mark: both icons, struck through.
(While the page's card of a silhouette drew no icon for a bird that faces neither way, the credit spoke there of an icon the page did not draw, and this test pinned that.)
The link leaves the site,
so that test opens a browser profile of its own in which every address of another host is answered by the test,
as the licence's link is followed in `plates-licence.spec.ts`:
nothing reaches the scan's host.
In each of the site's other languages (a test for each language of `i18n/languages.json`, which has to be the languages `test/languages-today.json` names),
at both sizes,
for a visitor who chose the silhouettes,
the Greater Roadrunner's page (a long credit of a bird's page, of a plate that was edited after the cut) and the Ruff's (the longest of the plates whose painted scene was left out) are opened:
the credit's lines must read as the language file has them,
a line the language has no words for must say that it is English and no other line may,
nothing may be wider than the plate's column,
no line may be cut or lie on another,
the credit must fit the room held for it,
no part of the sheet may lie on another,
and every line,
the link and the button must take a press at the middle.
That is a test a language, with two pages loaded.

[default-display.spec.ts](default-display.spec.ts) is a first visit to the display a visitor starts with,
at 1280x800,
1000x800 and 390x844 (the two wide sizes in the desktop project, the phone's in the phone project).
The first card must begin on the first screen, cards must be painted with plates, no dialog may have opened and no cookie may be written.
The page counts every dialog that is put into it, from before its first script, so a note that opens while the page starts and is closed again by the first navigation fails the test too.
Then the list is narrowed to one card,
so that the footer is in reach:
its line about the painted birds must read as one sentence and the button "Plate credits",
inside the footer's text and the window,
a press at the middle of each line of the sentence must land on the sentence,
and a press at the middle of the button and 4px inside either end on the button.
The button is then pressed, with a finger on the phone, and must open the list of plate credits, the one dialog of the visit; closed, with no cookie written.
With `E2E_PICTURES=<folder>` each size leaves a picture of the footer as it stands then.

[near-screen.spec.ts](near-screen.spec.ts) is about when a card of the list asks for its bird's picture (`src/app/near-screen.ts`):
when the card is within a window's height of the window,
above or below.
On a first visit,
at 1280x800,
1280x300,
390x844 and 320x568,
every card that is near must be painted,
with the plate of a bird that has one,
no card that is far may be,
and the pictures that were asked for must be exactly the pictures of the painted cards,
each once.
A card that waits must be whole but for its bird, and no card may draw a beak mark, painted or waiting, because no beak filter is on.
At 1280x800 the list stands beside the open filters, where its first page is five rows of four cards: the first four rows are near and the fifth is far.
The three other sizes have more cards that are far.
A card that stands within 40px of the line between near and far is asked nothing of, because the page settles while it loads.
At 1280x450 and 390x844 the page is then scrolled by a screen,
and on down a screen at a time to the last card of the first page:
the cards that come near must be painted,
none that is still far,
a painted card must keep its picture,
no card may be at another place in the page than before,
and no picture may be asked for twice.
A visitor who chose the silhouettes must be asked to wait the same way and must be sent no plate.
And a page that is told it goes to paper (`beforeprint`) must paint every card that still waits, without a scroll.
A test of another spec that reads the picture of a tile brings the tile near first.

[beak-mark.spec.ts](beak-mark.spec.ts) is about a card's beak mark, the small picture of the direction the printed card's beak points (`.beak` in `src/app/bird-card/bird-card.component.html`).
A card of the list draws it only while a beak filter is on, the card of a bird's page always, and the card the daily puzzle reveals never.
It finds its birds in the card data by what they are (a count of eggs, a facing, a plate or none) and names none.
Most tests run for a visitor who chose nothing, whose cards are painted with plates, and for one who chose the silhouettes.
With no beak filter no card of the list may draw a mark: on the first page, after two more pages and in a list of hummingbirds.
With a filter on every bird and hummingbird card of the list must draw exactly one,
with the icons of its printed direction,
and no bonus card any:
with the left beak alone,
the right beak alone and neither way by their tiles,
by the address of each of the three,
and by a search that is read as a sentence (`birds facing left`),
whose chip the test waits for.
A tile of the filters is found by what it is called (`tile` of `filter-controls.ts`: its name also says what it is set to),
it is pressed with the filters open,
and the list is brought back after it (`showList`):
in a window narrower than 1080px the open filters stand in the list's place,
where the list is not drawn and takes no cards.
A card that still waits for its picture must draw its mark all the same (in a window 1280x450 and on the phone, where cards of the first page are far from the screen).
A card with two birds that face left must show one beak, a card that faces both ways both, and a card that faces neither way both, faint, under a stroke that is not faint and at least 2px thick.
The marks must go at a second press on the tile that is on,
at Reset,
when the chip that a beak has above the list is pressed,
when the chip of a sentence's beak is removed and when Back leads to a view without the filter,
and must be there again when the filter is pressed on again and at Forward;
a mark that the test put on the window before the first press must still be there at the end,
so nothing was loaded again.
For each count of eggs from none to six the mark of a card of the list is measured, on a bird with a plate for both visitors.
On the desktop it is measured twice,
because the list's cards have two sizes there:
beside the open filters,
as the page opens,
where the card is 330.9px high,
and across the page with the filters hidden,
where it is 307.1px high.
Each time it must be so:
one mark,
the last thing of the left column,
its height 2.7% of the card's height,
to half a pixel,
which is the share the page's mark had of the page's card at 1280x800 when the size was settled,
under the eggs for up to four eggs (under the points on a bird without an egg) and beside the last row of eggs for five and six,
clear of the eggs,
the nest,
the points,
the wingspan and the power band,
and in the same box with a plate and with a silhouette.
(In a list of one column,
a window 320 to 329px wide,
the mark of a bird without an egg and the box of the line its points stand on share 0.2 to 0.7px,
where nothing drawn touches:
the test's two sizes have no such list.)
On the tallest cards of a list with more than one column the mark of a bird with six eggs must stand beside the eggs as well:
with two cards across in a window 494px wide,
on the phone,
and with four across beside the open filters in a window 1399px wide,
on the desktop.
There the test also reads where the mark would end under the eggs,
with the class of its place beside the eggs taken off for the measure:
at the power band's top,
to half a pixel,
or above it by less than 2px (it was 0.4px and 1.1px above when the test was written).
The mark has its one place in every list with more than one column, so a rule for a card of the list that goes by a lower height than 400px turns the test red.
On a bird's page the mark must stand where the page's card of a silhouette had it before a card of the list had such a mark,
and be as large:
16px high,
at the left column's edge,
9.6px under the lowest egg at 1280x800 and 8.42px on the tests' phone,
two icons 36.46px wide.
Those numbers were measured on the build before,
on the page as it is since a card's page is a bar,
a head and its containers,
which the test's comment says,
and on that build the test fails only at the mark's title,
which is checked last and softly for that reason.
The page's card is 395 to 624px high by the window's width and its mark is 16px on each, so the two sizes of that test say nothing of the cards between them.
At eight widths of window,
a test a width and a visitor (320, 360, 380 and 385px on the phone, 761, 860, 920 and 935px on the desktop),
five marks are measured on their pages:
of a bird with five eggs and of one with six,
each with a plate,
of a bird with three rows of eggs that faces neither way,
and of two birds that face both ways,
the one with three rows of eggs and the one with the most eggs of the others.
Each must be 16px high and on one line, end at or above the power band, to half a pixel, and touch neither an egg, the nest nor the wingspan.
Which place it must have is asked of the card's own height.
On a card of at most 480px the mark of a bird with three rows of eggs must stand right of the left column,
on the line of the last row of eggs:
its foot 1.6px under the eggs' feet,
which is how an icon of a text hangs under its line.
On a higher card, and for a bird with fewer eggs on every card, it must stand in the column's place under the eggs.
The page's card is low in a window up to 381px wide and in one of 860 to 925px, where it stands beside what the card says.
The windows of 380 and 385px, and of 920 and 935px, are on either side of that height, with cards of 478 and 485px and of 477 and 486px.
At 761px the card stands alone and is as large as it gets, 624px high, and 860px is the narrowest window in which it stands beside what it says, 441px high.
The test says which windows have a low card.
Before a low card had its rule the mark of such a bird ended 4px inside the band at 320px wide,
and the two icons of a bird that faces both ways stood on two lines in a window under 351px wide,
the second of them in the band.
The page of a bird that faces neither way must draw both icons under a stroke with a plate and with a silhouette,
a hummingbird's page its mark with either,
and a page's card its mark whatever filter the list behind it has:
a test for each of the two visitors.
The card the daily puzzle reveals must draw no mark, after a visit to the list with a beak filter on and on a visit that begins at the puzzle, and the page that card opens must draw one.
On a first visit, at 1280x800, 1000x800 and 390x844, a press at the middle of a mark must land on its card and open the card's page, and Tab through the list must stop on no mark.
After a card Tab must come to the next card: a card of the list is its control and nothing else.
A card that hand-made art is asked for is tried by itself: the bird with the most eggs of those that carry the sign on their pages and face left or right, by the list of those birds and the card data.
In the list with a beak filter on its tile must hold its card alone, with no sign and no link, and a press at the mark's middle must be the card's.
On the bird's page its sign,
with the ring the keyboard draws round it,
must begin under the card and lie clear of the beak mark,
and a press at the mark's middle must be the card's,
also in a window whose card is low (860x800 on the desktop, 320x568 on the phone),
where a mark of a bird with three rows of eggs stands beside them.
And with a beak filter on, at 320x568, 390x844 and 1280x800, every card of the list must be the size it is without the filter, every mark whole inside its card, and the page no wider than its window.

[art-wanted.spec.ts](art-wanted.spec.ts) is about the sign that asks for hand-made art (`src/app/art-wanted`):
a link in a line under the card on the page of a bird for which no free painted plate was found,
for a visitor whose display is the historical plates.
The list has no sign.
No test names a bird for being on the list or for having no plate:
each takes the first card of its kind by the list (`src/app/art-wanted/art-wanted.json`) and by the files of the build ([draw-ask.ts](draw-ask.ts)),
and the tests that go over every card that carries the sign read the list when the tests are listed.
**In the list** a bird and a hummingbird of the list that have no plate must have no sign:
the tile of each must hold its card's control and nothing else,
no link,
no word of the sign,
and be no positioned box.
Every card that carries the sign on its page is held to that,
by typing its name into the search box,
at 1280x800 and 990x800 in the desktop project and at 390x844,
330x640,
990x800 and 320x568 in the phone project,
the sizes at which the sign was held to its card while it lay in the list and the narrowest phone.
At each of those sizes the list is also scrolled to its end twice,
so that it takes its next cards twice:
no tile may hold a sign or a link then,
and some of the cards on the page must be cards that carry the sign on their own pages.
**The phone project's 990x800 is a finger in a wide window**, as on a tablet, and a test of that size says "under a finger" in its title, because the desktop project has a test of the same size.
A bird without a plate that is not on the list and a bird with a plate must have no sign on their pages:
what holds the card there must hold the card's place and the links to the species and nothing else,
and the card's place must be no positioned box.
**No test needs a card that the pack may not have.**
A pack in which every bird has a plate or carries the sign has no bird without a plate that is not on the list, so the test makes one.
It takes the last bird that carries the sign (`TAKEN_OFF_THE_LIST` in `e2e/draw-ask.ts`) and answers the request for the site's script with a list that lacks that bird.
**For a bird of the list that has a plate the test brings a list of its own.**
The build holds the list in its script and has no door for another,
so the test answers the request for the site's script with the script as it was built but for the list (`withList()`),
which it finds by its ids as the build wrote them,
and it fails where it does not find the list exactly once.
The list it writes has one bird more that has a plate,
whose page must have no sign,
and lacks the bird that the test takes off the list,
whose page must have no sign either;
with that bird put onto the list again its page must have the sign:
that the same bird has no sign off the list and has it on the list shows that the page went by the test's list.
**On a bird's page** the sign must follow the card's place and stand before the links to the species,
the card's place must hold the card alone,
and the sign must be a link to the card's own address with the place's name after it,
in the same tab,
named by its words and the bird's name,
with no word of GitHub or of a new tab.
The one link to the form on the page must be the "Fan art" part's, as it was.
With a made-up player's picture of the bird the page must have no sign and no line for one, and the next bird of the list on the same open page must have its own.
With the silhouettes or Robbie's birds stored as the visitor's choice no page may have a sign, and a choice made in the panel must take the sign off the page and bring it back.
A press on the sign and Enter on it must each open the place over the page,
at the card's address with the place's name after it,
with no tab opened;
the keyboard must show on the sign as a ring of 3px,
2px away,
round what is painted;
and after the place is closed Tab must go on from the sign to the first link to the species.
The first press must ask no server for anything:
the sign is brought into the window before it is pressed,
and the requests are counted from when the page has rested there,
because a page that is scrolled can ask for a picture whose place has come near.
**Where the sign lies is read on every card that carries it**, on the card's page at 1280x800 and 1000x800 in the desktop project and at 390x844 and 320x568 in the phone project.
The sign's painted box,
made 5px larger on every side for the ring the keyboard draws round it,
must lie clear of the card's place,
in which every printed mark of the card and every pixel of the silhouette's bird lies,
and on no letter and no picture of the links to the species under it;
the link,
which is what takes a press,
must lie on neither the card nor a link to the species;
the painted box must be inside the card's column and,
with its English words,
no more than 3,841 px²,
half of the least the sign took while it lay on the card (7,683 px² at 1280x800, measured on the build before);
the link must be 44px wide or more,
44px high or more in the phone project and 24px in the desktop project,
with letters of 11px or more and none of its words cut off.
**The look is tried first**:
on a sign that the test lays over the card again,
which it must name as lying on the card,
and on a sign whose link is made no taller than what is painted,
which it must name as too low for a finger.
The cards are gone through in halves,
a test a half,
by opening the first card by its address and going on to every next one inside the open page (`open-page.ts`):
the card and the sign are laid out by the card's column,
which is the same on either road.
Those tests say a limit of 60 s: on a busy machine a load took 2 s and a look half a second at the most, which is 12 s for the longest of them.
The sign's words must stand out from their ground by 4.5 to 1 (`contrast.ts`), on a ground of their own and on no picture.
In German, which has no words for the sign, the words must be the English ones and say that they are English on their own element, and the link's name must hold the bird's German name.
With a long made-up translation the sign must stay under its card,
inside the card's column and clear of the card and of the links under it,
of a size for a mouse or a finger,
at the four sizes of the page's tests;
its words take more lines then,
and the bound on what is painted is not held.
On a first visit,
at 1280x800,
1000x800 and 390x844,
the list must have no sign,
the sign of a bird's page must take a press at its middle and 4px inside either end,
a press on it must open the place,
and no cookie may be written.
A first visit to the list must ask for the same files as the build has them and with an empty list in the site's script, and for none with `art-wanted`, `draw-ask` or `draw-this-bird` in its name.
The build must hold no file of the list,
of the sign or of the place,
hold the list's ids once in its scripts,
and neither the names the file has for them nor what the file says of itself,
hold the place's name in one script,
and the page written at build time for the bird must hold neither the sign nor the place.
In the daily puzzle, on the first day whose bird carries the sign on its page, with another such bird guessed first, no row and no card of the reveal may have a sign or its words.
**A guessed bird's card that the puzzle opens over itself is another matter**: it is that bird's page, at the puzzle's address, and a bird's page has the sign under its card.
A second test plays the first day whose bird carries no sign,
guesses a bird that carries the sign and one that has a plate,
and opens each from its row:
the first page must have the sign after the card's place,
as a link to that bird's own address with the place's name after it,
and the second none,
with no sign in any row before,
under or after either page and the address the puzzle's throughout.
What the count is told of the sign is count-met.spec.ts's.

[draw-ask.spec.ts](draw-ask.spec.ts) is about the place that the sign opens (`src/app/art-wanted/draw-ask.component`):
a panel over the card's page that says what a hand-made picture of the bird is asked to be,
and then has the one link that leaves the site,
to the form a picture is sent with.
Its address is the card's own with `draw-this-bird` after a `#`.
It takes its cards as art-wanted.spec.ts does,
and reads the place's words from the app's own file (`src/app/art-wanted/draw-ask-words.ts`),
so a text that is reworded there is reworded in the tests by itself.
What the words say is held to the form by `test/draw-ask.test.mjs`, not here.
**What the place holds** is read as it is drawn,
for a bird and for a hummingbird that carry the sign:
one heading,
an `h2` with the sign's words and the bird's name;
the texts above the link,
in their order,
the first of them only where the site has no painted picture of the bird;
one link,
to the form's address with the card's English name and its id,
in a tab of its own with `rel="noopener noreferrer"`,
named by its words and "(opens GitHub in a new tab)";
one button,
"Close";
under them the line about a GitHub account;
and no picture,
field or frame.
The place must be a dialog named by its heading, with the card's page under it, and the words above the link must be 136 at the most.
Every text of it must stand out from its ground as the page's own text has to.
**The ways out.**
"Close",
Escape and a press on the veil beside the place must each lead back to the card's page,
at the card's address,
with the page as it was and its sign in sight,
and add no entry to the history;
Back from the place must be the card's page,
and Forward the place again,
with all it holds.
A card that was opened from the list, whose place was opened and closed, must be left by "Back" in its bar for the list as it was, with the search in the address and the keyboard on the card's tile.
An open page that goes on to another card must take its place with it:
the place opened on the second card,
two steps back and two steps forward,
with no place over a card's page whose address does not name one.
**The address.**
On a fresh visit the place's address must be answered with status 200,
show the card's page with the place over it and have the card's own title;
"Close" there must leave the card's page at the card's own address with no entry added,
and "Back" in the page's bar must then put the list in its place.
The address with a view after the card's number must open the place too, and Escape must leave the card's page with that view.
For a bird that has a plate the address must open the place without its first sentence;
for a visitor who chose the silhouettes,
whose pages have no sign,
it must open the place as for any other;
on either page,
which has no sign to hand the keyboard to,
the keyboard must be on the page's own dialog once the place has closed,
by "Close" and by Escape:
Page Down must scroll the page and Tab must come to a control of the page's bar,
and not to the band of the list behind the page;
for a bonus card it must show the card's page and nothing over it,
which "Back" leaves for the list;
and for a number that is no card it must show the list,
with no dialog.
**The keyboard.**
When Enter on the sign opens the place the keyboard must be with the place,
Tab must come to the link and then to "Close" and stay inside the place,
and Enter on "Close" must close it and hand the keyboard back to the sign.
An Enter that is held on "Close" must close the place and nothing after it: the card's page stays, and the place does not open again.
**The test that follows the link for real opens a browser profile of its own**, in which every address of another host is answered by the test with an empty page, and a host of the counter is refused.
Until the link is pressed nothing may have asked another host for anything;
a press and Enter on the link must each open the form's address in a new tab that cannot reach the page it came from,
with the place left open at its address;
and the requests that left the site must be those two.
Between the press on the sign and the place at rest the page must ask no server for anything.
In German every text of the place must be the English one and say so on its own element,
the heading must hold the bird's German name,
which says no language of its own,
"Close" must say that it is English exactly where the language has no word for it,
and the form's address must hold the English name.
**A first visit**,
at 1280x800,
1000x800,
390x844 and 320x568:
the place must lie inside the window with 8px or more at each side,
nothing may reach sideways out of it and the page may be no wider for it,
the link must end within two of the window's heights of the place's top,
the place must fit a window 800px tall or more whole,
its link and its button must each take a press at the middle and 4px inside either end,
once they are brought into view,
and a press on "Close" must close it,
with no cookie written.
The size of 320x568 is where the place is taller than its window and has to scroll by itself:
its link and its button lay under the window's edge there until the place's height was limited by a length of the window.
**Over the daily puzzle** the sign of a guessed bird's card must leave the puzzle for the place at the card's address,
with one card's page under it and no puzzle on the screen;
"Close" must lead back to the puzzle with the card open over it,
and "Back" in that card's bar to the puzzle with the guess in its row.

[plate-frame.spec.ts](plate-frame.spec.ts) is about the frame of the plate on a card's page, which has the shape of the bird and not of the picture (`src/app/page-plate/plate-frame.ts`).
A browser reads every plate of the build and the box of its pixels that are not fully transparent has to be the box the build ships for it,
which `scripts/plates/plate-boxes.mjs` measured from the file's bytes without a browser.
At 1280x800,
1000x800 and 390x844,
for the three widest birds of the pack,
the three narrowest,
a wide one,
a tall one and a hummingbird's,
the frame must have the height the rule gives for the bird,
the picture must be whole and in its own shape (on the phone,
whose screen has three device pixels to a CSS pixel,
that is the plate's larger picture where it has one:
the bird's box alone,
in the box's shape),
and the bird must stand in the middle with its margin,
by where the picture lies in the frame and again by the pixels of a screenshot of the frame that are not white;
nothing may scroll sideways and the credit must begin right under the frame.
The screenshot is read in the pixels of the device, of which the phone has three to a CSS pixel each way: scaled down to CSS pixels, a hard dark edge shows a row further out than it is drawn.
Five of the nine are plates this site edited so that an edge fades to nothing:
by the pixels such a plate ends where the fade is too faint to tell from the frame's white,
which the spec says for that plate and that side.
Three of them say it of the bottom alone, where a perch or a mound was cut, and two of the left or the right, where a scene that stays inside an oval fades all round.
A line of the spec's fixture may say it of each of the four sides, and the test then looks for that edge so many columns or rows of the plate's box further in.
Where a screen is given the plate's larger picture,
which is the bird's box alone,
the test's step for one of such a number is shorter than a column of the box as that screen has it,
by the share the box has of the card's picture's width.
A side it says nothing of is a hard edge: it may end three and a half pixels short of where it is looked for or one and a half over, as before, and one that ends further short is refused.
The test tries that rule on the picture it has just taken,
which costs no second page:
the plate's line with a hard edge said to be faint,
with a faint edge's number taken away and with twice that number has to be refused at the side that was changed.
It tries only a change that moves the edge by five pixels of the screen or more,
which is what the two bounds together cannot hide:
six or seven columns or rows for the wide plates,
four for the tall ones where the card's picture is drawn,
and ten where the phone draws a tall plate's larger picture.
A screenshot of an element begins at the whole pixel at or before the element's corner,
and the frame's corner lies on whatever part of a pixel the text above it puts it,
so the test counts that part of a pixel into where it looks for the bird;
without it the test passed or failed by the height of a part of the page above the plate.
With the file of boxes and the file of credits both held back,
the frame must have its height before either is there,
and nothing in the page may move when the first arrives,
when the second does and when the picture is drawn,
with the boxes last on two pages and the credits last on two.
What a card on the page does inside itself is left out there: a card fits its own text when its symbols arrive, and `fit-text.spec.ts` and `card-page.spec.ts` hold that.
The file of boxes is asked for once a visit,
with the credits,
by the first page that has a plate,
whatever the visitor chose,
and not by the list,
with the plates chosen either,
or by the page of a card without a plate;
a page whose boxes cannot be had has no plate and is whole without it.
And on a first visit,
on the page of a plate in the lowest frame,
where everything under the frame has moved the most,
every line of the credit,
its link and its button take a tap at their middle at the same three sizes.

[plate-large.spec.ts](plate-large.spec.ts) is about the larger picture of the plate on a card's page (`src/assets/cards/birds-plates/large/<id>.webp`:
the bird's box alone,
with more pixels,
for a screen with more device pixels than CSS pixels).
It opens plates of each kind, picked from the build's own credits: with a larger picture from the scan, with one an upscaler enlarged, and without one.
The pack has no plate that an upscaler enlarged,
so the spec makes some up:
it serves the build's file of credits with the mark `upscaled` on every plate whose scan is small enough for an upscaler,
that was not edited after the cut and that has a larger picture of its scan's own pixels,
which is all the page knows of an upscaler,
and changes nothing else;
once the pack has such a plate,
nothing is made up.
At 1,
1.25,
1.5,
2 and 3 device pixels to a CSS pixel it reads which file the plate's `<img>` drew and how large that file is:
the card's picture below one and a half,
the larger picture from there on,
asked for once,
and on a phone not before the plate's place comes into view;
a plate without a larger picture draws the card's on every screen.
At 1280x800 with two device pixels to a CSS pixel,
1000x800 with one and a half,
1440x900 with three and 390x844 with three it reads the box of every element of the page with the larger picture drawn,
has the page draw what it drew before there were larger pictures (the card's picture laid as the component lays it and nothing said of an upscaler,
which is what the page draws on that screen once it is told that the larger picture did not arrive) and reads them again:
every element must have the same box,
and the bird's own box must be the same within a twentieth of a pixel;
on the page of an upscaled plate the one difference is the credit's line "Upscaled for Wingsearch" and what stands under it in the credit.
Both are read on one screen, because two screens with different device pixels also differ by where a browser puts a symbol of the card on its pixels.
The page of that test,
and of the test of a larger picture that does not arrive,
is laid out as a page that was shown before its credit came ([credit-room.ts](credit-room.ts)),
which holds the credit's room:
a page that is shown with its credit holds none where something follows the plate,
and there the line of an upscaled plate moves what follows by a line when it goes.
With the larger picture held back, nothing in the page may move when it arrives.
With the request for the larger picture refused,
as on a visit without a connection,
the plate has to be drawn from the card's picture,
with the bird where it stands with the larger one and no word of an upscaler.
On paper: fourteen of the pages that are printed whole and have a plate are printed three times each from a window with one device pixel and from one with two, in a test of its own for each card.
The fourteen are spread evenly over the list of such pages,
ten whose plate has a larger picture and four whose plate has none,
and their number does not follow the number of birds that have the part:
a page is printed six times,
what keeps a plate whole on its sheet is one rule of the plate's stylesheet,
and the pages differ in where on a sheet the plate comes to lie.
[pdf-pictures.mjs](pdf-pictures.mjs) reads from each printed file which pictures it draws and where on its sheets, and where its links lie.
From one device pixel the plate has to be the card's picture,
in its own shape,
with no larger picture asked for;
from two it has to be the larger picture,
where the plate has one;
and the bird has to be on the same place of the same sheet in all six prints,
to a point.
One kind of plate may lie on another sheet from the two screens.
A plate that these tests serve as upscaled has a line more in its credit on the screen with two device pixels,
"Upscaled for Wingsearch",
and the plate with its credit is one thing that no sheet ends in.
Where that line no longer fits into what is left of a sheet, the two begin the next sheet.
Such a plate is held to one place of one sheet in the three prints from each screen,
to beginning the sheet after the other screen's with its frame at that sheet's top,
and to being as far from the sheet's sides and as tall from both.
The Purple Finch's page (card 591) is such a page: from two device pixels its plate begins the fourth sheet, and from one it stands on the third.
It is not one of the printed pages.
Which pages are printed follows the list of the birds that have the part about the bird and a plate,
so no printed page need be such a page:
of the fourteen that were printed on 13 Dec 2026 one is served as upscaled,
the Acadian Flycatcher's (card 573),
and its plate begins the fourth sheet from both screens.
So a test of its own tries the rule for the six prints of a page on made-up places:
all six on one place,
which is held for every plate,
the three from the screen with the line at the top of the next sheet,
which is held for a plate that is served as upscaled and refused for any other,
and each thing such a plate is held to,
missed one at a time.
The plate has to be whole on one sheet with its credit under it:
its picture drawn once (a picture across the end of a sheet is drawn on both sheets),
its frame,
which is worked out from where the picture lies,
inside its sheet,
and the credit's link to the scan's page under the frame on the same sheet.
The plate with its credit has to say that no sheet ends in it, and under `print` no room may be held under the credit.
The test reads that on a page that it has laid out as one that was shown before its credit came, which holds a room on a screen.
The reader reads the PDFs a browser writes and refuses a file it cannot read.
A screen that changes under an open page:
a page opened with one device pixel is given two,
one and two again,
through the browser's debugging interface,
and each time the plate has to be one picture,
the larger one from two device pixels and the card's at one,
with the bird where it was to a twentieth of a pixel.
That interface alone tells no media query list of the change, so the test makes the window a pixel narrower and wide again after it; a real zoom and a second monitor were not tried.
With three device pixels to a CSS pixel the list,
the card on its page,
the list of credits and the daily puzzle must ask for the card's pictures only,
and the list of credits must say "Upscaled for Wingsearch" in exactly the rows of the upscaled plates.
On a first visit that line and every other line of such a credit take a tap at their middle at 1280x800, 1000x800 and 390x844.
The room that a page which was shown before its credit came holds for it must be enough for every credit with that line,
in English and for the tallest ones in each other language,
in the plate's column at 860px and at 1424px of window.
Which plates a language opens is found in English,
so a language is no test of its own:
a test is the English pass and then four languages at the most,
so that a language more makes no test longer than that.
A language is one load, and the page then goes on from card to card and to the other column as the tests of the longest credits do ([open-page.ts](open-page.ts)).
A plate that was edited after the cut has the larger picture of its edit, which the edit's tool makes and the page is told of in the same word.
The lists above reach such a plate only by chance,
so the spec opens some itself,
picked from the build's credits:
the first plate with a larger picture of each thing a credit says was done ("background removed",
"edges softened" alone,
"recut, edges softened" and so on,
as far as the pack has each with a larger picture),
and the first edited plate without a larger picture.
On a phone with three device pixels each of the first is drawn from `large/<id>.webp`,
at the size its record pins,
asked for once and not before the plate is in view;
with one device pixel it is drawn from the card's picture and no larger one is asked for;
on both the credit's line "Edited for Wingsearch" says what it said and nothing is said of an upscaler.
The plate without one is drawn from the card's picture on both.
With the larger picture held back and then let go nothing in the page may move.
With the card's picture then drawn in its place,
as the page drew the plate before it had a larger picture,
every element must have the same box,
the bird's own box must be the same within a twentieth of a pixel,
and the credit must be the same to the word.
And `ngsw.json` must name no larger picture in a list, the data group of the plates must have room for both files of every plate, and `index.html` and a card's page must name none.
The browsers with other device pixels are contexts the tests open themselves, which refuse every request that leaves the site as the fixture does.

[typo-search.spec.ts](typo-search.spec.ts) checks the note above the cards when a misspelt name is guessed.
[search-scripts.spec.ts](search-scripts.spec.ts) is about a word in a script other than the Latin one.
In Ukrainian it types the first word of three names,
the second word of one of them,
four letters from inside that word and both words,
and after each reads the three figures of the kinds of card,
from their tiles among the filters,
and the names of the tiles of the list:
every bird whose name has what was typed,
and no card whose name and text are both without it;
a hummingbird that the language has a name for is a tile like a bird,
and the figures are held to the tiles.
The second word has the Cyrillic о in it, which the search used to take for the Latin letter o: it listed 692 birds, 38 of the 40 hummingbirds and every bonus card but one.
In Japanese it types a name whole,
its first three letters,
four letters from inside it and three of those,
which each list the birds whose name or text has them,
and three characters that many texts have,
which list as many birds as the language file has texts with them.
What it expects is read from the build's own language files, so a name or a text that a translator adds changes no test.
On the English site `tuck` lists the cards it listed before the search read those scripts,
in their order (the figures and the first eighteen tiles against `src/app/store/cards-search.controls.json`),
and a Cyrillic word lists nothing.
No result may be a guess of a name or a search read as a sentence.
It names the search field by its place in the search row, because the page also holds the search field of the language picker's panel.
[sentence-search.spec.ts](sentence-search.spec.ts) types `cheap wetland birds that tuck cards` and checks the chips under the search box:
that each is a button named `Filter understood: Wetland. Remove.`,
at least 44px tall on the phone and in view under the box;
that removing one leaves the other,
searches the removed words as plain text and moves the focus;
that Delete removes one from the keyboard;
and that a search which already finds cards gets no chips.
Two tests are about where the row stands:
it is in the flow at every width,
begins the list's column and is as wide as it,
and the first card goes down by the row's height when the chips appear,
on the wide screen as on the phone,
and from 1080px of window by the 20px more that the list keeps above its first row only while something stands above it;
and twelve chips,
typed with the filters shown,
take more than one line and end above the cards instead of on them:
beside the filters in a wide window,
and once the filters are hidden where they stand in the list's place,
where neither the row nor the cards are drawn while they are shown.
Two more are the row and the list under it,
at the project's size and at 900px wide:
with the filters hidden the row begins the list's column and the first card goes down by the row's height when chips appear,
and from 1080px by those 20px more;
with the filters shown twelve chips stand over the list beside the filters at 1280px,
and where the filters stand in the list's place neither the row nor the list is drawn until they are hidden;
in both,
every chip and every door of the band take a press at the middle and just inside each end.
No link stands under the row any more: the links that stood under the search form are doors of the band at the page's head.
One removes the last chip with a tap on the phone and with the mouse on the wide screen:
the mouse leaves the focus in the search box,
the tap does not,
because a phone opens its keyboard for a focused text box.

The second half of that file is the sentence beside the rest of the search form.
In the address:
typed letter by letter the sentence is one step of the history and is written as `find`,
as it was typed,
with no filter of the panel beside it;
the copied address shows the same cards and the same chips in a second browser profile;
a removed chip is written as `plain`,
survives a reload,
travels with the link,
comes back with Back and goes again with Forward;
and Back and Forward step through a sentence,
a filter switched beside it and a card,
with the chips following.
Enter in the field leaves the chips, the list, the address and the filters as they were, and Space and Enter on a chip remove it without showing or hiding the filters.
Shown in the list's place the filters take the chips out of sight with the list, and no key reaches a chip until they are hidden again.
A misspelt name alone is still guessed and gets no chips, from a link too, and beside a filter word the chip, the note and the card stand one above the other.
A link with a sentence and panel filters shows the cards that fit both and sets no control, and a filter that contradicts the sentence leaves the list empty under the chips.
The word `images`,
which used to draw the "Bird display" select,
is a word like any other:
alone it finds no card and gets no chips,
in a sentence it is a word not used,
and the select is in the panel either way.
Two tests go from a sentence to the daily puzzle:
by the link on the list,
after a chip was removed,
the puzzle's address holds nothing of the search and nothing a game types there is written to it,
and Back finds the sentence,
the chip that was kept,
the removed one still removed and the same cards,
at an address that names no bird of the game;
and a link to the puzzle that carries a sentence opens the puzzle at its plain address,
with no chip.

[chips-first-visit.spec.ts](chips-first-visit.spec.ts) is the chips on a first visit.
The file sets its own window sizes (850x800, 900x700, 1024x768, 1280x800, 1366x768, 1440x900 and 390x844) and runs each in both projects.
It types a sentence of six chips,
one of five,
one with a note after the chips and one whose note holds a word too long for any row,
and asks for each what a click at the middle and at the cross of every chip,
and at the middle of every note would hit;
no chip or note may reach out of the row or of the window.
Then it removes the last of six chips with a real click on its cross.
A second test does the same with the filters open,
each point scrolled to the lower edge of the window:
in a window from 1080px the row stands beside the filters,
and in a narrower one,
where the filters stand in the list's place,
it is not drawn until the filters close,
after which it is as it was.
A third holds the first door of the band after "Cards",
whichever the site has there:
with each of those sentences and one of sixteen chips,
and then with the filters open,
it has to end above the row,
and take a press at its middle and just inside each end.
A fourth (from 850px) holds the doors to where they were before the first chip appeared,
and the first card to being lower by the row of chips and no further,
which from 1080px is the row and the 20px the list keeps under it.

[chips-and-links.spec.ts](chips-and-links.spec.ts) is the chips and the doors of the band: "Cards", the daily puzzle's, and before it the rules question page's while the site has it.
The chips and the list follow one another in the flow, and the doors are in another part of the page, at its head.
Until the filters had a frame of their own the links were a row under the search panel, pulled up into the foot of the room that panel kept free, which is where the chips stood.
The file sets its own widths (320, 360, 390, 414, 600 and 760px in the phone project, 849, 850, 1000, 1199, 1280 and 1440px in the desktop one), each on a first visit.
With nothing typed,
one chip,
six chips,
a row that holds only notes (one of them "Not used") and sixteen chips,
no chip,
note or door may share room with another,
no door with the row,
and the list and the first card start below the chips.
Every chip is pressed at its middle and at its cross,
every note at its middle,
and each door at thirteen points:
its middle,
the middle of each edge,
the four corners of its drawn shape and the four corners of its box.
A door's ends are round and a browser's hit test follows the rounding,
so at the corners of the box the press has to land in the door's own element or in the row of doors,
which is to say on nothing that lies over it.
A second group (from 850px) holds the doors to where they were with nothing typed,
for the three sentences:
the list starts under the chips,
lower by what they take,
and everything is where it was once the sentence is deleted.
That the first card did not move when chips appeared went with the room the panel kept.
A last test makes the doors stand one under the other at 850 and 1280px and holds the same: that the chips are clear of the doors does not rest on the doors being one line.
It is about the row with three doors, so it runs while the site has the rules question page.

[filters-in-one-step.spec.ts](filters-in-one-step.spec.ts) is the list while the filters are hidden and shown, on a first visit.
The filters are hidden and shown in one step: beside the list in a window from 1080px, and in the list's place in a narrower one, where the list is not drawn meanwhile.
The tests press the button twice at 1280x800,
1024x768 and 1920x1080 in English and at 1000x800 on the German site,
and read where the list starts in every frame until thirty frames after the second press:
the list never moves up or down,
nothing slides on the filters or above the list,
and the list ends where it began,
by its place on the page,
because the page is brought to the row with the count when the filters open in the list's place.
The list's box starts 12px under the row with the count, and its first row 20px under that, or from 1080px of window at the box's own top, which is the line the filters' box begins on.
Until the filters had a frame of their own they were a panel that kept a room under itself from 850px,
which slid with the panel,
and the tests held the list to going with the panel both ways;
that room went with the panel.

[languages.spec.ts](languages.spec.ts) is about the languages.
The page says which one it is shown in:
`<html lang>` and `<html dir>` are English's at the start,
German's after a switch and English's again,
and on the English site no element says a language of its own.
In German a text the language file has is unmarked and one it has not says `lang="en" dir="ltr"`.
German is taken as its workbook alone has it ([workbook-only.ts](workbook-only.ts), below), so the test is the same whatever a translation run has added to German.
The test looks at a card's name, which the German workbook has, and at the line under the search field, which it has not and which the test looks for by its English words.
The field's own words are its name and what it shows while it is empty, which no element says.
A link from before Japanese took the code `ja` (`?lang=jp`) opens in Japanese, and a cookie from before Danish took `da` (`language=dk`) shows Danish, each from the one file under today's code.
In Turkish a card's page sets a Turkish name in Turkish capitals (the dotted `İ`) and an English name,
which says it is English,
in English ones;
`innerText` is the text as it is drawn,
capitals included.
The word under a tile of the filters that the Turkish workbook does not have, `invertebrate`, whose first letter the stylesheet makes a capital, begins with an English capital there too.
Turkish is taken as its workbook alone has it in both tests.

[workbook-only.ts](workbook-only.ts) gives a language file of the build as the language's workbook alone has it:
without the texts the file marks as a machine's,
as other people's or as another card's printed text,
and without the word that the language has a rulings file.
For a language that no translation run has gone through that is the file as it is.
A test that shows what the site does with a text a language lacks,
or that uses a language for something else than its translation (an address that carries it, a name the cards print, a code that is counted or kept),
takes the language that way (`workbooksAlone(context, 'de')`, or `workbookOnly()` on a file it answers itself),
and is then the same test whatever a run has added to the language.
A test of the build as it is does not, and reads the words it expects from the build's language file.
[languages-today.ts](languages-today.ts) hands the tests `test/languages-today.json`,
which says of each language what a first visit gets in it and whether its built files hold a machine's texts,
and the list of languages:
a test of the build as it is is made for each language from what the file says of it,
so a language that changes its state changes its line of that file and no test.
The search field is found by its place in the search row (`searchBox` in `fixtures.ts`),
because its name follows the language;
[keyboard-and-names.spec.ts](keyboard-and-names.spec.ts) holds its English name.

[language-picker.spec.ts](language-picker.spec.ts) is about the language picker, the button among the filters and the panel it opens.
The picker is made for sixty languages and more,
so the tests bring a list of 72 ([made-up-languages.ts](made-up-languages.ts)):
the twelve languages the site had when the picker was built,
as they were listed then,
and sixty more.
It is the same list whatever the site's own holds.
A language of it that is one of the twelve is answered with the build's file as its workbook alone has it, and every other one with a file that has no text.
The flag the picker asks for is answered with the build's flag of that language, and with the flag of English where the build has none.
The build has no door for a list,
so that file answers the request for the site's script itself,
with the script as it was built but for the one list in it,
and a test fails where the list was not put in exactly once.
A made-up language has no flag in the build, so the same file answers the request for its flag with the build's flag of English.
The button is hidden while the filters are closed, so every test opens the filters first (`openFilters`), and the picker leaves them open.
The tests hold the button's place among the filters,
with no picker in the band,
in the search row or in the row under it,
its flag and its name;
on phones 320,
340 and 360px wide,
a test a width,
the search field's own words whole in the search row,
which are the words the field shows in the place of what is typed into it,
measured by how wide the field's face draws them against the room the field has inside,
and the button a finger's size with its name whole and nothing wider than the window (the widths were six, around a rule for 343px, while the button stood beside the search field);
at the same three widths,
with the filters hidden and the page scrolled until the search row holds its own button "Filters" beside the field,
the field's words whole from 360px and,
in a narrower window,
ending in an ellipsis and not in the middle of a letter;
the panel hung from the button,
640px wide,
with two columns that read across and then down,
a flag at the start of every row,
scrolling by itself,
and at 1280px,
where the filters stand at the page's left and the window has no room for the panel to end at the button's far edge,
beginning at the window's margin and reaching over the button;
on a phone the sheet from the bottom,
with one column and rows a finger can press,
and a press beside the sheet,
where the search row is,
closing it,
leaving the filters open and putting no keyboard into the search field;
"Your languages" for a browser that asks for two of the site's languages;
the search field,
by a language's own name,
its English name and its code;
the tag "partly translated" on a language that is only listed and on no other;
the arrow keys and Escape;
that a row is a button and no element of the list holds an address with a language in it;
the panel inside the window with a language in use that reads right to left;
the way to the dialog about helping with a language,
at the panel's foot;
the open panel inside the window,
8px from its edges and taking its own presses,
at eighteen sizes of the window,
a test a size;
the panel above its button where less than 320px are free under it,
which is where the button stands in the open filters of a window 800px tall,
and under it in a window 1400px tall (beside the list the button stands some 900px down the page);
and,
on a first visit,
the button,
the field of the bonus cards and the expansions' tiles beside it and every part of the open picker taking a press at their middle at 1280x800,
1000x800 and 390x844.
With the panel closed again the button, its neighbours and the search field take their presses.

[language-in-filters.spec.ts](language-in-filters.spec.ts) is about where the picker stands, on the build as it is, with its own languages.
The search row holds the search field and,
while the field has a text,
that field's own button to clear it;
the row under it holds the button that shows and hides the filters,
which says which of the two it will do,
and Reset;
and neither they nor the band hold anything of the language.
The picker stands in a group of its own after the bonus cards and before the expansions, inside the filters, with the flag and the name of the language in use on its button.
One test presses the filters' button twenty times in a row at each of four places (its middle, just inside its left end, just inside its right end and just inside its lower edge),
with the mouse at 1280x800 and with a finger at 390x844,
and every press has to show or hide the filters.
The place is read anew before every press:
the button says "Filters" or "Hide filters" and is as wide as its words,
and where the filters take the list's place the page is brought to the button's row when they open.
The header of the filter panel was such a button as a whole, with the search field inside it, and the test pressed it at four places outside the field, its arrow among them.
At 1280x800,
390x844 and 320x640,
a test a size,
no page is wider than its window with the filters closed,
open and with the picker open,
and the open picker is inside the window:
a panel 8px from every edge,
with its far edge at its button's where the window has the room for that and beginning at the window's margin where it has not,
which is where the filters stand at the page's left beside the list,
or on a phone the sheet.
Beside the list the filters are shown when the page opens, so that test hides them first.
With the page scrolled until the button is near the window's top the panel hangs under its button and goes with it when the page is scrolled.
That is held at 1000x600, where the filters stand in the list's place and scroll with the page, with the button 100px down the window, under the search row, which stays at the window's top.
Beside the list the filters scroll by themselves, and one test holds the picker's open panel to going with its button there, with the page at its top.
In the open picker every language of `i18n/languages.json` has its flag,
loaded (a picture whose file the build did not ship has no width),
at the start of its row before the name,
in a box of 32 by 16px,
and every row is one line.
A language whose two names and mark are longer than a column is wide is named in the spec (`TWO_LINES`) with the screens on which its row takes two lines, and is held to two there.
On the narrowest phone,
320px wide,
a row has less room than at 390px:
one test holds the rows that take two lines there to the ones the spec names (`TWO_LINES_AT_320`, the two kinds of Chinese among them, which are one line from 360px),
and every row to two lines at the most.
A pick by its row shows the page in that language and its flag on the button, and leaves the filters open.
The button's name there is read from the build's file of that language.

[search-row-counts.spec.ts](search-row-counts.spec.ts) is about the six counts of the list and the search row.
The search row holds the search field and stays at the window's top.
The counts are the tiles of the first two groups at the head of the filters' form,
at every width of window:
the three kinds of card side by side,
and under them the three habitats side by side,
each with its number as a small line under its word.
The form's inside is 288px wide while the filters stand beside the list,
which they do in a window from 1080px (`FILTERS_BESIDE` in `src/app/search/filters-beside.ts`, which the tests read),
and in a narrower window it is as wide as the page leaves it.
The counts used to be a row of numbers with pictures at the form's head, and before that they stood in the header of a filter panel where that header had room for them.
At 320,
360,
390,
599,
600,
700 and 1280px,
at 1920px,
at the width the filters come to stand beside the list at and at the one before it,
a test a width,
the six counts have to be two rows of three,
the habitats under the kinds,
no count may be cut off or reach out of the form,
no number may be wider than its tile,
the element at each count's middle has to be the count,
the search row has to hold its field,
the page may not be wider than its window,
the filters may not scroll sideways,
and a press at the middle of the button that shows the filters has to show them and a second one hide them,
with a mouse and,
in the phone project,
with a finger.
[search-row.ts](search-row.ts) is the measure of these tests: where the search field, the button, the counts and their two rows lie, and what is wrong with a count's place.
One test loads the page a pixel under that width and makes the window wider and narrower: the counts are the same two rows at the head of the filters at each.
The numbers of the whole list need not be the widest the counts can show (a face can draw `20` wider than `61`),
so at 320,
360 and 390px,
at that width and at 1280px a test puts the widest number each count can show into its place and asks the same of the tiles;
which number that is,
it measures in the number's own font.
A press on each of the six counts has to change that count and leave the filters open.
A count's state is read from what its tile says of itself: whether it is pressed, and which of its states it is in.
At 640 and at 1280px the two groups of the counts have to take the same room,
and every tile,
step and pill under them the same place,
under the whole list,
a short one and one without a bird;
[filter-buttons.spec.ts](filter-buttons.spec.ts) holds that from 320 to 599px.
And on a first visit at 620,
700 and 1280px,
the button shows the filters where they are closed,
a press on the first count there switches that kind of card off and leaves the filters open,
and no cookie is written.

[search-row-scrollbar.spec.ts](search-row-scrollbar.spec.ts) is the search row and the filters in a browser that draws its scrollbars as part of the window.
The site sets the filters beside the list by the window's width, and beside a scrollbar the page is narrower than the window, by 15px in the tests' browser.
Beside the list the filters scroll by themselves, so a scrollbar of their own takes some of the form's width as well.
So from the width the filters come to stand beside the list at,
the head of the filters has to hold the six counts with the widest numbers each can show,
and the search row may have no scrollbar of its own.
A pixel narrower the filters are closed, and opened they stand in the list's place with the counts at their head.
It runs on the desktop only: a phone draws its scrollbars over the page.

[look-band.spec.ts](look-band.spec.ts) is about the band at the head of the list's page (`src/app/band`), on both screens; [look-birdle.spec.ts](look-birdle.spec.ts) holds the same band above Birdle.
The band is the first thing of the page,
a `banner`,
and its doors are a navigation named "Parts of the site":
"Cards",
the door to the rules question page while the site has it,
and Birdle's,
each as wide as the next and 44px tall or more,
with "Cards" saying `aria-current="page"`.
The logo's bird is kept from a screen reader and is a background picture of the logo's own file,
whose address the test reads from the band's component,
a picture of 512 by 512px,
and the corners of what the band shows of it have the band's colour.
At 1023px of window the band does not hold the site's name and the first stop of Tab is "Cards";
at 1024px it holds it,
as a link to the list with its name for a screen reader,
clear of the doors,
and the search field stands under the bird and the doors,
in their column.
At 419px Birdle's door is the puzzle's name alone and at 420px it says what the puzzle is after the name,
inside the door,
with the whole line told to a screen reader at both,
and the page no wider than its window.
The door leads to the puzzle, whose page has the same band with Birdle's door as the page a visitor is on, and Back to the list, where "Cards" is.
The page that Birdle's address is served with is watched from its first frame,
by a script the test puts into the page before anything else runs:
in every frame from the summary to the puzzle the band,
or the block that the served page has in its place,
ends at one place,
to half a pixel,
and the summary begins where the puzzle's head begins;
no frame holds the site's large name,
which no page has any more.
The page that a card's address is served with is looked at with its stylesheet and the app's scripts held back ([page-watch.ts](page-watch.ts)),
as a slow connection holds them:
with the summary in the page and no stylesheet yet,
the box above it has no room and no painting and the page holds no large name;
the stylesheet is let go,
and once it is there the same holds and the summary has moved by 4px at the most;
then the scripts are let go and the app takes the summary away.
No rule of the rules that the build writes into the page's head may give the page a room or a painting that the stylesheet then takes away:
on a build that did so the test failed at its first look,
on the room at the desk and on the painting on both screens.
The link with the site's name and the door "Cards" are pressed from down a filtered list:
the address is what it was,
the list holds as many cards and begins with the same,
the history has no entry more,
and the page is at its top;
a search text is kept the same way.
In a window from 1024px the test waits,
after its scroll,
until the head says that it is thin (`data-head`) before it looks for the link:
a link that is found while the head is still tall takes no key once the head has turned,
and a test that looks at once is red in about one run of five on a busy machine.
The count is told nothing while the band is drawn, and the name of the link and of each door at a press, once each.
Tab goes through the band in the order of the screen and each stop shows the ring of the new look, 3px of the focus colour 2px away from the control.
The search field is the stop after the band: it draws no ring of its own, and its pill shows the keyboard by an edge in the ring's colour with 2px more of it inside.
Every text of the band is held to its line against its ground with [contrast.ts](contrast.ts).
And in German and in Japanese at 360x640, 390x844 and 1280x800 no door is cut, none lies over another and the page is no wider than its window.

[header-hop.spec.ts](header-hop.spec.ts) is about the two forms of the head of the list's page in a window from 1024px wide (`src/app/band/head-form.ts`):
tall at the page's top,
the band over the search row,
and thin once the page is scrolled,
the search row alone with twins of the band's name,
bird and doors.
It runs in the desktop project, at 1280x800 unless a test says a size of its own; one test runs on both screens.
A change of form is waited for by what a visitor then meets,
the link with the site's name in the search row or in the band,
and by the page's own list of animations (`document.getAnimations()`) holding nothing of the head any more.
No test waits for a time.
Down the list the search row is as tall as the look's measure for it,
at the window's top,
and holds the link with the site's name,
the search field,
the bird and the navigation "Parts of the site" with "Cards",
which says that it is the page a visitor is on,
and Birdle's door,
which is the puzzle's name alone there and is told whole to a screen reader:
each inside the row,
none over another,
no door under 44px,
no word cut,
the line "Unofficial fan site" not shown,
and the band's own three not shown.
Back at the page's top every part of the tall form has the box it had before any scroll, and the row holds no link and no navigation.
Nothing under the head lies elsewhere for a form:
the row's box,
the field's place in the row,
the hint,
the row with the count,
the first card and the filters are read at the top,
a little way down,
far down and back at the top,
the filters are held under the row at the row's height and 12px,
the page is as long at the top as far down with the same cards,
and a scroll to a place arrives there and stays there.
The head goes thin with the page at 17px, stays thin and starts no animation with the page at 12, 9, 15, 10 and 16px, and is tall at 8px; from there it stays tall up to 16px.
The test writes down in the page every animation of the head that starts and every form the band says the head has (`watchTheHead`): one change each way.
For the hop the page's clock for animations is held by the browser's own switch (`Animation.setPlaybackRate`, by a session of the browser's debugging interface),
the page is scrolled past the line,
and every animation the page then lists moves `transform` or `opacity` and nothing else;
the row's bird and the row's name start where the band has its own;
each is set to the middle of the bird's way,
where the bird is past its perch,
short of its place and clear of the search field,
and the doors are not shown,
nor are they as the bird lands;
the clock then runs again,
and at the end the bird stands at its place and the list is empty.
The way home is held the same way.
With `prefers-reduced-motion` each form stands at once, no animation of the head starts, and the page's list holds none at any change.
A scroll back while the bird is in the air,
at a tenth of the pace,
ends with the bird on its perch:
the page writes down where the one bird that is shown stands in every frame,
and no step from one frame to the next is longer than a quarter of the bird's way.
Tab goes through the thin head from left to right,
with the filters open and with them hidden,
where the row's button "Filters" is a stop:
each stop is in the row,
shows the look's ring and leaves the page where it was;
Shift+Tab goes back through them;
and at the page's top the stops are the band's.
The search field keeps its text,
its caret and its selection through a change of form,
and each of the band's three links that has the keyboard hands it to its twin in the row and back,
with the page not scrolled for it.
With the clock held at the first moment of either way, the doors that take the keyboard are shown, where the doors wait for the bird while the keyboard is on the link with the site's name.
A press on the thin head's name and on "Cards" brings the page to its top with the address, the list and the history as they were, and "Birdle" opens the puzzle.
Under the published name,
with the counter's stand-in ([count-stand-in.ts](count-stand-in.ts)),
a scroll through both forms twice tells the count nothing,
and those three presses tell it `home-link`,
`cards-link` and `birdle-link`,
each once.
A screen reader's tree (`ariaSnapshot`) holds one link with the site's name and one navigation "Parts of the site" in each form,
in the band while the head is tall and in the search row while it is thin,
and both birds are kept from it.
In a window narrower than 1024px,
at 390x844 in the phone project and at 800x1000 in the desktop project,
the search row holds nothing that is drawn outside the field's pill,
no link,
no navigation and no bird at the top and at three depths,
no animation of the head starts,
and Tab from down the list goes to the band's first door,
as it always did.
In German and in Japanese the small doors hold their words whole inside the row.
At 1024 and at 1239px the thin head holds the name and the field,
and the band's bird and doors are shown and take a press while the band is still in the window;
at 1240px the row holds the bird and the doors as well;
at each the field's pill is the box it is without a thin head and takes a press at its middle and just inside either end.
Birdle's page has no search row: its band is tall at every depth, leaves with the page, and starts no animation.
With the filters hidden and the page scrolled the row's button "Filters" stands at the end of the field's pill, 5px from the pill's end and top and 4px after the field, and shows the filters.
A window made 1000px wide under a thin head shows the row with the field alone and the band as it is at that width,
and made 1280px wide again the thin form at once,
with no animation started and no form between.
At the middle of the bird's way, each way, a reader of roles finds one link with the site's name and one navigation "Parts of the site": the set that is leaving says `aria-hidden` as well as `inert`.
Brought 3000px down the list in one step, once the list has the cards of that depth, the head goes thin with its band that far above the window.
With the clock held,
every animation of the page is set to one moment after the other,
10 ms apart,
to past the end of the last:
at none of them is the foot of the name or of what carries the bird under the search row's foot,
and at the first each has its foot on the window's top edge.
At the end both stand at their places.
One story holds the wait that a test of another file takes before a picture of the head (`headAtRest()` of [fixtures.ts](fixtures.ts)).
Brought 700px down in one step, the band still says tall in that moment, with nothing on its way: the wait is not over for that, and ends with the band thin and no animation of the head left.
With the page's clock for animations held and the page brought back to its top,
the head stays on its way and the wait does not end within the second and a half it is given;
with the clock running again it ends with the band tall.
On the phone the wait is over at once, down the list as at the top.
The story is red with a wait that goes by the page's animations alone, with one that takes the head on its way for its form, and with one that does not wait.
Two stories hold what holds the search field's bar, with the head thin and at rest and with the head tall again (the paragraph on how a machine draws letters, below, says why).
By the page's own styles nothing holds the bar,
what it holds or anything above it up to the page's body:
no transform,
no `will-change`,
no opacity and the like,
and no animation that has ended and still holds a value;
the search row is the one positioned box among them.
The thin head's own parts keep nothing of their way at rest.
Down the list at 1280px the bar's box is 276,
2,
720 by 54,
and the row,
the bar,
the field and the button stand where they stand in a row whose thin head is taken out by a style of the test's own,
to a hundredth of a pixel.
Tall again, they stand where they stood before any scroll.
The bar is the last of the row's parts to be painted, by `order` and then by the page's order.
And by the browser's own account of its layers (its debugging interface):
no layer over the row's own while the caret is not in the field,
and with the caret in the field none that is wider than the bar.
On a build whose thin head is painted in the page's order both stories are red at the last two of those statements and at no other:
the doors' part is painted last,
and the layer over the caret is 984px wide where the bar is 720.
One story, at 1280 and at 1100px with touch, holds the band that stands above the puzzle beside the list while a finger drags the list towards Birdle (`src/app/page-swipe`), with the head thin.
The finger comes down over the list, 1200px down it, and is held past a third of the window's width.
The band in the drag's layer says the tall form, draws no line of the head's form and keeps nothing from a key or a screen reader, and its name, its line, its bird and its two doors are each shown.
Let go, Birdle stands, and each of those parts is shown in the box it had beside the list, from the page's left edge.
On a build whose copy of the band is the list's band as it stands the story is red: at 1280px none of the five parts is shown beside the list, and at 1100px the name and its line are not.
**A test of another file that presses a link of the band from down the list has the page at its top for it,
or finds the link by its role and name**:
from 1024px of window the band's own name is not shown down the list,
and from 1240px its doors are not,
so a locator that names the band (`cardsDoor` and `birdleDoor` of [daily.ts](daily.ts)) waits in vain there,
and `app-daily-link` alone is two elements of the list's page.
**A test of another file that brings the list to another depth in a window from 1024px and then holds pixels of the search row or of the band waits for the head at rest first** (`headAtRest()` of [fixtures.ts](fixtures.ts)):
the band says the form that the place of its two lines asks for,
no animation of the band or of the search row is on its way,
and the page has drawn that.
While the name,
the bird and the doors are on their way a browser draws parts of the search row in layers of their own,
and a picture of the row then differs from one of the row at rest by pixels that are no statement of a test.
Measured on 17 Dec 2026 at 1280x800,
on pictures of the field's pill with no caret in the field,
each against a picture of the pill at rest:
2 pixels at the edge of the row's button to the filters,
by 5 of 255,
while the name slides,
which is the first third of a second;
70 pixels of the pill's two curves from there until the bird has landed;
and none once it has landed.
A picture that the runner takes with `animations: 'disabled'` ends the head's animations first.
[search-field-outline.spec.ts](search-field-outline.spec.ts) asks that no pixel differs at all deeper inside the bar between its two pictures,
and took the first of them down the list while the head was on its way.
On the machine of the measure the test as it was is green:
green in 40 runs of 40 with traces,
in 40 without,
in 40 each on pages 100 and 300 ms late,
and in 40 and in 20 with the workflow's own settings on four cores and on two;
and its steps,
walked by a script with the processor slowed 4,
10 and 25 times,
gave two pictures that differ nowhere deeper inside the bar in 100 runs of 100.
There the runner's ending of the animations left the first picture as the bar at rest.
With that ending left out of the test's pictures,
its first picture taken with the head on its way and its second with the head at rest,
the test is red on that machine in 40 runs of 40,
at that statement and at no other,
with 2 such pixels.
With the wait it is green in 40 runs of 40 with that ending left out as well, and as the test is, in 40 with traces, 40 without and 40 each on pages 100 and 300 ms late.
So the wait is there because a picture of the bar is to be a picture of the bar at rest, whatever a machine makes of the head on its way.
**The head on its way is not what that test was red for in the workflow.**
It was red there twice on 17 Dec 2026, at that statement alone, with 313 such pixels, the second time with the wait in place: those pixels were the letters of the bar's button "Filters" (below).
A test that counts only pixels that differ by 3 to 1 and asks for at least so many, as the keyboard's walk asks of a ring ([filters-keyboard.spec.ts](filters-keyboard.spec.ts)), needs no such wait.
**A machine draws the edge of a letter in one of two ways, and a test of pixels sees which.**
In greys, with one coverage for a pixel, or with a coverage of its own for each of the pixel's three colours, which shows as coloured fringes when a picture is enlarged.
The workflow's machine draws letters the second way, and so do many screens; the machine these tests were written on draws them the first way.
A browser draws letters the second way only in a layer that has a ground of its own under its letters.
And it draws the caret of a text field in a layer of its own, and what is painted after the caret, where it cannot be drawn under it, in a layer above the caret's.
The thin head's doors stand in the search row after the field's bar, on the row's ground.
While they were painted after the bar they were in that upper layer with the bar's button whenever the caret was in the field,
and every letter of that layer was drawn in greys then and in colours without the caret.
Measured on 17 Dec 2026 at 1280x800,
down the list,
with the tests' browser told to draw letters in colours:
313 pixels of "Filters",
285 of the door "Cards" and 311 of Birdle's door differ by more than 2 of 255 each time the caret comes or goes,
and none of the site's name or of the field's own words.
By the browser's own account the layer over the caret was 984px wide there, from the bar's left end to the doors' right end, where the bar is 720.
[search-field-outline.spec.ts](search-field-outline.spec.ts) takes its two pictures with the caret in the field and without,
so it was red in the workflow with exactly those 313 pixels,
and green on a machine that draws letters in greys.
The workflow's own shard of that test (`CI=1 npm run test:e2e -- --shard=65/140`) was green on such a machine in 10 runs of 10,
and red in 3 of 3 once its browser was told to draw letters in colours,
each with the counts of the workflow's run:
73 passed,
1 failed,
1 skipped.
The thin head's two parts are painted before the bar now (`order: -1` in `src/app/band/thin-head.component.scss`),
and with the caret in the field the browser's layers are those of a row without a thin head:
the row's,
the caret's,
and one as large as the bar.
By what the page computes nothing differed, before or after: no style and no box of the bar, of what it holds or of anything above it, to a hundredth of a pixel, against a build without the thin head.
**To run a browser test as the workflow's machine draws it**, on Linux: `FONTCONFIG_FILE=$PWD/e2e/letters-in-colours.conf npx playwright test e2e/<file>.spec.ts`.
That file is the machine's own font configuration with one thing more, `rgba` set to `rgb`; it names no font and changes none.
**A test of pixels that holds letters and is red in the workflow alone is run that way before anything else is tried.**

[head-letters.spec.ts](head-letters.spec.ts) holds the letters of the page's head in a browser that draws letters in colours, on the desktop project.
It starts a browser of its own with that font configuration (`launchOptions`, as the files that draw their scrollbars start theirs without an argument).
Down the list,
with the filters hidden and the head thin and at rest,
it takes the head's rows as the outline's tests take their pictures:
at rest,
with the caret in the search field,
without it and with it again.
Every part of the head that holds letters and is in the window has the same pixels in all four,
to 2 of 255 in a colour:
the thin head's name,
its doors,
the field's words and the bar's button "Filters".
Then the same back at the page's top, with the head tall again: the band's name, its doors and the field's words.
At rest each of those parts has its letters in colours as well: more than a quarter of the pixels at their edges are coloured, so none of them stands in a layer without a ground of its own.
It first draws a line of its own, black on white, on a page of its own, and counts the coloured pixels at that line's edges.
In the workflow (`CI`) it fails where a quarter of them or fewer are coloured,
so it cannot pass there for a browser that draws letters in greys;
on a machine whose browser does not follow the font configuration it is skipped and says so.
On a build whose thin head is painted in the page's order it is red by the door "Cards", by Birdle's door and by the button "Filters".
The tests of the bird and the doors in the row run only while the site has no rules question page (`RULES_PAGE`).
With that page the doors are three and the thin head holds the name alone, which the file's last test holds and which is skipped today.
The pictures of a window narrower than 1024px and of Birdle's page are not compared here: two builds are needed for that, and the visual comparison shoots the list scrolled as one of its views.

[look-birdle.spec.ts](look-birdle.spec.ts) is about Birdle in the site's look (`src/app/daily`, and the shell that draws the band above it),
on both screens,
with the page's clock held at the day [daily.ts](daily.ts) fixes.
At 1280x800,
850x900,
390x844 and 320x568 the band above the puzzle is held against the band above the list:
the list is opened,
the band is read (each door's words, box, fill and ink, the doors' pill, the logo's bird and the link with the site's name) and its element is marked;
Birdle's door is pressed,
and the band above the puzzle has to be that element,
with the same doors in the same boxes,
each 44px tall or more and as wide as the next.
One door says `aria-current="page"` on either page, "Cards" above the list and Birdle's above the puzzle, drawn the same way, and under the band above the puzzle nothing of the list is drawn.
"Cards" is pressed from a game with two guesses that was opened from a searched list:
the list is shown as it was left for the puzzle,
at the list's own address,
which says the search again,
at its top,
one entry further;
Back shows the game with its two guesses and what the browser keeps of it unchanged,
Back again the list as it was searched,
and Forward goes the same way,
to the list's second entry with the same search.
The puzzle's page has no link of its own, and Birdle's door pressed above the puzzle leaves the address, the game and the history alone and brings the page to its top.
No page (the list, the puzzle, a card's page) holds the large name's element,
gives the box around the app a room or a painting,
or asks for the painted flycatcher,
at 320 and 390px on the phone and at 850,
1280 and 1920px at the desk.
At 390x844,
1280x800 and 1440x1200 the footer begins at the window's foot,
with the page at its top,
in three states:
while the puzzle's code is on its way,
which the test holds back (the one script the served page does not name),
on a first visit with the sheet that says how to play,
and with that sheet closed over an empty game;
and again in a window that is made 160px lower and 120px taller under the open page.
The page that Birdle's address is served with is opened with the stylesheet and the app's scripts held back,
at the two usual sizes and at 699,
700,
1023 and 1024px,
the widths on either side of the band's two steps:
before the stylesheet is there and with it,
the block in the band's place begins at the window's corner,
is as wide as the page,
has the band's colour,
is kept from a screen reader and ends where the band ends once the app has started,
and the summary begins where the puzzle's head then begins,
each to half a pixel.
(With a mouse the guess field takes the keyboard when the sheet closes,
and in a window narrower than 700px the page then brings the field up,
so the puzzle is measured from the page's top and not from the window's.)
On a phone 390 and 320px wide no part of the page reaches past the window's sides,
with an empty game,
with three guesses and solved,
the page does not scroll sideways,
the guess field's type is 16px or more,
and its button and the head's two are 44px or more on their shorter side.
The count is told under the site's published name,
with the counter's stand-in:
nothing of a control while the band is drawn above the puzzle,
a guess by its name as before,
and then `birdle-link` for Birdle's door,
`birdle-to-list` for "Cards" above the puzzle,
`cards-link` for "Cards" above the list and,
at the desk,
`home-link` for the site's name,
each once however often it is pressed again,
with no name that says which one.
Tab is walked from the page's start on a page that was loaded with a game begun,
so that no sheet opens;
the test first holds a newcomer's sheet to having the keyboard on its one button and,
with a mouse,
to handing it to the guess field.
The start of the walk is a press on the band's own corner,
which is no control:
with a mouse the page hands the keyboard to the guess field when it opens,
and Tab goes on from where the last press was.
The stops are the band's link at the desk,
"Cards",
Birdle's door,
"How to play",
"Results" and the guess field,
each link and button showing the look's ring,
3px of the focus colour 2px off,
the field with no outline of its own,
and each 44px tall or more;
the page has one `banner`,
one navigation,
one `main` and one heading of the first rank,
"Birdle".
The guess field shows the keyboard by its bar.
With the caret in the field the field has no outline of its own,
and the bar's edge is the ring's colour and 2px heavier,
inward:
the test takes a picture with the caret in the field and one without,
as [filters-keyboard.spec.ts](filters-keyboard.spec.ts) does for a ring,
and holds the pixels that differ by 3 to 1 or more to standing two deep on every side of the bar,
to going round it,
and to lying nowhere else:
none further inside the bar than its edge,
which a line round the field or words that moved would be,
and none outside it,
which a glow would be.
The bar is a pill, so how far in a pixel lies is reckoned from a straight line above and below and from half a circle at each end.
Every box of the guess box is where it is without the keyboard, to a hundredth of a pixel.
A press with a pointer in the field shows the same.
"Guess" has the look's ring when Tab comes to it, the bar is then as it is without the keyboard, and the ring before the button, on the field's surface, is 3 to 1 against what was there.
A test of its own puts the browser into a forced-colours mode,
which draws no shadow and gives the bar's edge one colour with the keyboard and without:
there,
and in no other mode,
the bar has an outline of 2px inside its edge with the caret in the field,
in the edge's colour,
and the same measure holds the pixels that differ to standing two deep on every side of the bar.
Further in, one thing more differs there, the caret itself, in one column of pixels: such a mode gives the caret a colour of its own, so the picture cannot be taken without it.
Every text of the sheet that says how to play,
of the band,
of an empty game,
of the list of birds,
of three guesses with a hint and the give-up question,
of the solved page and of the results sheet with its question is held to its line with [contrast.ts](contrast.ts).
A mark of a tile that is close or has a part in common is written on a band with stripes,
which is a picture to that measure,
so such a text is held by the pixels under it,
the weakest twentieth of them.
The marks are also read by themselves:
three kinds of band are drawn,
at least five different marks,
and each mark is 4.5 to 1 or more on its band's colour and on that colour a tenth darker,
which is a stripe.
And in German and in Japanese at 360x640, 390x844 and 1280x800 no door of the band above the puzzle is cut or lies over another.

[search-field-outline.spec.ts](search-field-outline.spec.ts) is about the one outline of the search field, on both screens.
The field stands in a bar, a pill with an edge of 3px, and with the caret in the field the bar is what shows it: its edge in the ring's colour and 2px more of that colour inside the edge.
The field itself draws no outline and no shadow.
The tests read the pixels as the keyboard's walk does: a picture of the bar with the caret in the field and one without, and the pixels that differ between the two by 3 to 1 or more.
Each pixel is taken by how deep inside the bar's rounded outline it lies.
The pixels that differ by 3 to 1 are the 2px inside the edge,
two deep on every side of the bar's middle and enough of them to go round the bar,
and none lies anywhere else;
no pixel differs at all deeper inside the bar,
which is where a second line round the field would be,
and none outside the bar,
where a glow or a shadow would spread.
Every box of the page's head, and the first card, is where it was and as large with the caret in the field.
One test comes to the field with Tab,
one presses it with a pointer and types,
so that the bar holds the button that clears the field,
one puts the keyboard on that button,
which shows the look's ring of its own while the bar is at its plain edge,
and one goes down the list,
where the bar holds its button to the filters,
which keeps its ring as well.
That test waits for the page's head at rest before its two pictures (`headAtRest()` of [fixtures.ts](fixtures.ts)):
in a window from 1024px the scroll down the list changes the head's form,
and the bar is drawn a little otherwise while the head's parts are on their way beside it (see [header-hop.spec.ts](header-hop.spec.ts) above).
In the workflow that test was red for another thing,
the letters of the bar's button,
which are drawn alike with the caret in the field and without only since the thin head is painted before the bar ([head-letters.spec.ts](head-letters.spec.ts) holds them).
The file is red on a build whose field draws its own ring inside the bar, which is what the site did before.

[look-filters-frame.spec.ts](look-filters-frame.spec.ts) is about the search row, the row under it and the filters' frame (`src/app/search`), on both screens.
The field is a text field in a `search` landmark,
named "Search birds and bonus cards" and described by the hint under the row;
the button that clears it is there while the field holds text,
and Enter and Space on it empty the field and leave the keyboard in it.
The search row stays at the window's top while the page scrolls,
and holds a button "Filters" while the band is out of sight and the filters are closed:
inside the field's pill,
clear of the field,
a finger's height;
a press on it shows the filters under the row with the keyboard in them.
A card that Tab comes to after a scroll, through two rows of cards and back by Shift+Tab, lies clear of the row and inside the window.
The row under the search row holds exactly the button that shows and hides the filters,
the count of cards as the page's one `h1`,
which is the sum of the three counts of kinds and is told politely when it changes,
Reset,
and after it the element of the chips of what is set,
which draws no box while nothing is set.
From 1080px the filters are a sidebar 320px wide at the list's left,
open when the page opens,
with Reset alone in its foot;
it stays under the search row while the page scrolls and scrolls by itself,
never sideways,
Escape does not close it,
and the list carries `beside-filters` exactly while it stands there.
The wheel is turned over the sidebar a notch at a time,
each once the page and the sidebar have come to rest:
the sidebar scrolls to its own end with the page at its top,
where its foot is still under the window's lower edge;
the next notches move the page until the search row holds the sidebar,
whose box and foot are then whole in the window;
and four notches more leave the page where it stands.
The rest between two notches is a wait of the test's own, because a wheel's scroll can slide and a browser keeps a run of notches with the box that took the first.
After a notch the test first waits for the page to draw,
two frames in the page,
and reads then:
the scroll of a notch comes with the page's next frame,
and a read straight after the wheel's call can come before that frame,
when a notch that has not moved yet looks like one that will move nothing.
In a narrower window the filters are closed when the page opens;
open,
they stand in the list's place,
with the keyboard handed to the region,
the page brought to the row,
a foot that stays at the window's lower edge with "Show {n} cards" and Reset,
and no cards taken by a scroll while the list is not drawn;
"Show {n} cards" and Escape hide them and hand the keyboard back,
Escape only after an open list of the form has had the key.
A window that crosses 1080px opens and closes them, and whether they are open is kept nowhere: not in the address, a cookie or a store, and a page loaded again opens as a first one does.
(One way remembers it, and another file holds it: a door of the band that leads back from Birdle shows the filters as they were left.)
At 1280x800 and at 360x640 every control of the open filters is whole inside the frame, which does not scroll sideways.
Beside the list a food's picture stands inside its tile,
and no picture is nearer to another tile than the 5px the keyboard's ring reaches;
a food that must not be there has "not" on its picture,
a dashed edge round it and its word struck through,
with the picture where it was.
Tab goes from the band to the search field, the button that clears it, the row's two buttons, the filters while they are open, and the list.
The count is told nothing for the filters that stand open when the page opens or for a window that changes its width,
and `filters-hidden`,
`filters-opened`,
`filters-show-cards`,
`search-typed`,
`search-cleared` and `filter-reset` at their presses,
the search row's button saying `filters-opened` too.
Every text of the two rows and of the frame's head and foot is held to its line against its ground:
the heading and Reset stand on the page's ground,
which is a picture,
and are held by the pixels under them (`onPictures` of [contrast.ts](contrast.ts)),
the weakest twentieth of them.
The edges of the field, of the row's button and of the frame are held to 3 to 1, and so is the ring on each ground.
In German and in Japanese at 360x640, 390x844 and 1280x800 the rows and the foot hold their words, with nothing cut and nothing over its neighbour.
And on a first visit at 1280x800,
1000x800 and 390x844 the list stands under the row with the count of cards,
with nothing of the shell's between them,
the controls of the two rows take their own presses,
the filters are shown and hidden,
and no cookie is written.
Both files were run against builds with one fault each,
which each has to find:
the list's class set while the filters are closed,
`filters-opened` sent when the page opens the filters by itself,
and the door to the rules question page drawn with the page switched off.

[look-filter-controls.spec.ts](look-filter-controls.spec.ts) is about the controls inside the filters' frame (`src/app/search`),
on both screens:
tiles,
steps,
typed ranges,
and the chips and the number of what is set.
[filter-controls.ts](filter-controls.ts) is how the browser tests find them:
a group by the id its heading ends with,
a tile by the words its name begins with,
whatever it is set to,
a step by its number,
a field and a pill of a range,
the line at a group's head,
a chip by what it says and the number on the button that shows the filters.
What a list has to hold is reckoned from the card data of the build under test.
The groups are sections named by their headings, in the order of the screen, and after them stand the rulings switch and the "Bird display" list.
A tile says what it is set to three ways at once:
as pressed,
in its name,
and in a word on its picture ("on", "not"),
whose letters are held to their line against their ground,
while the picture stays the same picture.
Only a food and a habitat can be left out.
A tile of a kind of card and of a habitat carries the number of such cards in the list, and its name begins with it.
A habitat's is the number of the birds that live there, reckoned from the build's card data, and no hummingbird card is in it.
An expansion's tile is a switch: the list loses its cards, and a chip stands for each set that is still on.
The beak is left,
right or neither,
never two;
the third tile is the birds whose beak points neither way,
at the address that always said them;
the group has one chip exactly while a tile is on,
and an address of before that asks for one way or for neither opens with that tile on.
The steps of the eggs and of the food cost are a button for each number, each pressed by itself, and an address of before with a range opens with the numbers of that range on.
A typed range of wingspan keeps the flightless birds in the list,
and "* flightless" takes them out of it,
or shows them alone where no range is typed;
a range typed after "* flightless" was pressed on and off with nothing typed keeps those birds,
with Reset between and without,
because the button keeps nothing that does not show;
the digits of a full-width keyboard are the numbers they say,
and Reset empties a field that holds no number;
a pill fills both fields and a second press on it empties them,
one end may stay open,
and the line under the fields says what is wrong with what was typed,
with a button that swaps two numbers.
Reset takes everything off but the expansions and the promo packs, and the line under "Expansions" says so.
What is set is a chip for each set filter in the row with the count,
after Reset,
with their number on the button that shows the filters,
which a screen reader is told as "3 set",
through ten states;
a press on a chip takes its filter off and the list is what it was;
an address without a power colour opens with one chip for the group,
which shows everything again;
a filter that only a search read as a sentence has set has no chip;
and no chip is drawn while the filters stand in the list's place,
where the number stays on the button.
**A filter that is set moves no control**:
beside the list,
with seven chips in the row,
every tile,
step and pill stands where it stood,
the row with the count is as tall,
the chips are one line and the first card begins where it began;
on a phone 320px wide the number stands on the button's corner,
inside the window,
and the row is as tall as without it;
and a group's head is as tall with five foods named as with none.
Twenty-one addresses that the site wrote before the filters were tiles open to the birds they opened to, four a test, and each is left as it was written.
The hummingbird cards that fit are listed with them where the address reads the sets or a beak, and not for any other filter of a bird, by which they were once listed for what their data fills in.
The count is told a step, a field, a pill, the flightless birds and a chip by their names, under the published name with the count's stand-in, and no request holds a number that was typed.
Every text of the open filters and of the chips is held to its line against its ground,
with tiles on and left out,
steps and a pill on and a range typed,
and the edge and the ring of a tile,
a step,
a field,
a pill,
a switch and a chip to 3 to 1 on the ground round them.
And on a first visit at 1280x800,
1000x800 and 390x844,
with the cookie question unanswered,
every tile,
step,
field,
pill and switch takes a press at its middle and is a finger's height,
and so do the chips and the two buttons with the number.
The file was run against five builds with one fault each,
which each has to find:
a tile that says its state by its colours alone,
a typed range of wingspan that drops the flightless birds,
a Reset that switches an expansion off,
a typed number in what the count is told,
and a range of steps of an address of before read without its last number.

[filters-row.spec.ts](filters-row.spec.ts) is about the chips of what is set as one line of the row with the count, and about the line the list's first row begins on.
Every test opens the page by an address that sets the filters,
with a language kept,
so that no first visit's line stands above the list:
no filter,
one chip (no promo pack),
eight and twelve chips that leave cards in the list,
and twelve chips of tiles,
which Reset takes off.
At 1080,
1280,
1440 and 1920px of window,
in the desktop project,
the row is as tall and the first card begins at one place with each of them,
with the filters shown and with them hidden,
and with the filters shown the first card begins on the line the filters' box begins on,
to half a pixel.
At 1280px the chips stand in one line after Reset,
Reset is whole in the window,
nothing lies over it and a press takes every chip of the tiles off;
no tile,
step,
pill or field of the filters stands at another place with twelve chips than with none;
Tab from Reset goes through the chips in their order,
each whole in what the rail shows with the keyboard on it,
and Enter and Space take a filter off and hand the keyboard on;
a chip that the keyboard comes to from 1200px down the list is brought into the window under the search row;
the wheel over the rail moves the rail,
with the page where it was,
until the rail is at its end,
and then the page;
and an end of the rail says that it fades,
by its class and by its mask,
exactly while more chips stand beyond it,
which the test reads from the pixels of that end as well,
holds two pixels from the rail's beginning and two pixels before its end,
where both ends fade,
and holds chip by chip as chips are removed.
A test for each language of `i18n/languages.json` sets the bonus card whose name is the longest in that language,
by the build's own files,
among eight chips,
and holds the row to one line,
Reset to its press and the widest chip to being whole in view under the keyboard.
At 900px the chips stand in the row and the first card where it stands with none.
On phones 390,
360 and 320px wide,
in the phone project,
the rail draws no box with nothing set,
is one line right under the row's three things with one chip and with eight,
with the first card at one place for both,
lower than with none by that line;
every chip takes a tap at its middle and just inside each end once it is brought into view;
with the open filters in the list's place no chip is drawn;
and a finger that goes sideways over the chips moves the rail and one that goes up moves the page (touches sent through the browser's debugging interface).
On paper (print media, in the desktop project) the chips are no rail.
At 559,
794 and 1123px,
the widths of an A5 sheet upright and of an A4 sheet upright and on its side at 96px an inch,
with twelve chips and the rail moved to its end on the screen first:
a chip for each filter,
nothing that cuts the chips off or fades them,
no chip's words cut short,
every chip inside the sheet,
more than one line of them,
no chip over another,
all of them under the row's three things,
which are one line,
and above the first card;
and back on the screen they are the one line they were.
With nothing set the chips draw no box on paper and the row is as tall as on the screen.
On a sheet narrower than A5,
483 and 420px wide,
the chip of the bonus card with the longest name must stand with its words whole,
in English and in Ukrainian:
the words wrap inside the chip,
their box cuts nothing off,
every line of them lies inside the chip,
every chip lies inside the sheet and none over another.
The tests read the page under print media in a window as wide as the sheet; no PDF is made.
The file is red on a build from before the chips stood in the row, and on a build whose rail may wrap, or whose list keeps its 20px above the first row beside the filters.
Its tests of the paper are red on a build whose rail is a rail on paper too.
Its tests of the narrower sheets are red on a build whose chip keeps its words on one line on paper.
Its test of the fade is red on a build whose end stops fading some pixels before the rail's end.

[filter-for-a-bird.spec.ts](filter-for-a-bird.spec.ts) is about a filter for a bird (`src/app/store/bird-filter.ts`), on both screens: one story, as a visitor meets it.
A control that reads what only a bird card prints lists birds while it is set: no bonus card, and a hummingbird only for the way its beak points, which is the one such thing its card shows.
The story opens the list and reads its three counts, on the tiles of the kinds of card, and the heading's count of cards.
It presses "no nest",
the value the hummingbird cards' data holds,
and holds the list to the birds without a nest and to no other card,
the three switches of the kinds to being on still,
the tiles of the hummingbirds and of the bonus cards to 0,
the address to `?nest=none` and the chips to that filter's alone.
It takes the filter back by its chip and holds the counts to those of the start.
It types a word that finds one bonus card, which is listed, presses the filter beside it, after which the list is empty, and takes both back.
Last it presses the beak that points left, and holds the hummingbirds to the ones whose beak points left and the bonus cards to none.
Every number is reckoned from the card data of the build under test, and every step waits for the counts that it changes: nothing waits by the clock.
Where the filters stand in the list's place they are opened for a press and closed for a look at the list.
It is red on a build whose filters let a bonus card through.
A second test is about the number on a habitat's tile, which is the number of cards a press on the tile lists.
A habitat's tile counts the bird cards of the list that have the habitat and no hummingbird card, whose data says every habitat.
For each of the three habitats,
from the list as it opens,
the test reads the tile,
which is not set,
against the birds of the habitat in the card data;
presses it,
and holds the heading and the three tiles of the kinds to that many birds and to no hummingbird and no bonus card,
the list as it is drawn to bird cards alone,
the tile to the same number and the address to the habitat's alone;
and takes the filter back by its chip.
Then it presses the beak that points left,
under which the list holds hummingbird cards,
holds each habitat's tile to the birds of the habitat whose beak points left,
and presses the forest's tile once more.
A third test is about the line under the fields of a typed range, which names no hummingbird card.
It types a wingspan a centimetre under the smallest bird's,
a range that holds the 0 of the hummingbird cards' data and no bird's number,
and holds the line to "No card holds such a number",
with the smallest and the largest wingspan of a bird,
the list to the birds printed "*" and the hummingbirds' tile to 0;
then it types from 0 to 0,
waits for the address and for the page's pass,
and holds the same.
Both are red on a build whose habitat tiles count hummingbird cards, or whose line names them.

[filter-heads.spec.ts](filter-heads.spec.ts) is about the heads of the filters' groups, on both screens.
A head is the group's name in words, and three heads have a symbol of the game before the word: an egg before "Eggs", a feather before "Points" and a pair of wings before "Wingspan".
The head of "Food cost" had a picture of its own words before those words,
and has none now:
one test holds it to no picture,
to its words once,
to words that begin at the head's left edge,
as the words of "Nest" do and as those of "Wingspan" after its symbol do not,
to a heading as tall as that of "Nest",
to no picture of those words anywhere in a head,
and to being the name of its group,
whose steps are in it.
A second test reads every head of the open filters:
the groups in their order,
each heading's words and the pictures in it,
which are the three symbols and nothing else,
each drawn,
before its word on the word's line,
with an empty `alt`;
each group a `section` named by its heading;
and the headings without a picture all as tall,
with their words at the head's left edge.
The file is red on a build whose head of "Food cost" has its picture.

[first-visit.spec.ts](first-visit.spec.ts) is about the language of a first visit and what is kept of a choice.
What each language of the site is today changes with the languages,
so these tests bring a list of their own as well:
German has shipped in it,
with its printed edition behind it;
Arabic has shipped without one,
with the sentence that offers it;
and Finnish the same without the sentence.
The test's browser says which languages it asks for (`navigator.languages`, set before the page's scripts run).
A German browser is shown German with one line that says so, in German where the language has the words.
"English" and "Keep German" are a pick: the pick is kept at once, in its cookie, and the address stays plain.
A pick in the picker is a choice too.
A link with a search text and no language is read in English, a link with filters alone is shown in the browser's language with the line, and a link that names a language is shown in it with no line.
A browser whose language has shipped without an edition gets the English site and one line that offers the language, in that language where the list has the sentence and in English where not.
No line is shown to a browser set to English and to one whose language is only listed.
On the build as it is there is a test for every language of the list,
made from what `test/languages-today.json` says a first visit gets in it:
the language by itself with its line,
the English site with the line that offers the language,
or the English site and no line.
On a first visit each kind of line and everything beside it take their own presses at three sizes, a test a size and kind.
Beside the line are its own ways and the links of the row under the form: the puzzle's, and before it the rules question page's while the site has it.
From 850px the list stays where it is when the line goes; below, the line is in the flow and the list moves up by it, and the test is a desktop's.

[first-visit-off-list.spec.ts](first-visit-off-list.spec.ts) is about a first visit that does not start on the list.
The line stands above the list, under the row with the count of cards, and the picker among the list's filters, so a page view that opens anywhere else is English until the list is seen in it.
These tests bring a list of their own too, in which German has shipped and Arabic is offered, and a German browser.
The daily puzzle, a bird's page, a bonus card's dialog and the rules question page are each English as a first visit, and ask for no language file.
The rules question page is one of them only while the site has it (`RULES_PAGE` in `src/app/store/rules-page.ts`):
without it the tests go over the other three,
the test of a first visit on that page is skipped,
the test that closes a bonus card and then that page ends with the bonus card,
and one test runs in the skipped one's place:
a first visit at the address the page had is a first visit to the list,
in German with its line,
at the list's own address,
with the language file asked for once and nothing kept.
The tests wait until the network rests before they read a page's language: a language file that was on its way would otherwise still be on its way.
When a card is closed, the rules question page is closed or the puzzle is left for the list, the list is German with its line, and the language file is asked for then.
The puzzle after the list is German, with the birds that were guessed under their German names, through Back as well.
A page loaded again off the list is English again, a card and the puzzle alike, and nothing is kept.
"English" and "Keep German" are pressed on the list that is seen after a card; after "Keep German" a card loaded again is German, because the address says it.
A card's address with filters alone is English and its list German with the filters, and one with a search text is English on both.
A choice that is kept, German and English, and a language the address names are followed on the puzzle, a bird's page, a bonus card and the rules question page.
A browser whose language is offered gets English off the list and the offer on it.
On the build as it is a test is made for the first language of the list that a first visit is shown,
for the first that is offered and for the first that is only listed,
as `test/languages-today.json` says:
each is English off the list,
and the list that is seen is the language with its line,
English with the offer,
or English with no line.
The German names these tests expect are read from the build's German file as German's workbook alone has it, which is how their list answers that file.
On a first visit the line of a list that is seen after a card and everything beside it take their own presses at three sizes, a test a size.
Each of those tests then opens the filters with `openFilters` and presses the picker's button there.
A card's address that names a language is also opened on a first visit,
in German and in English:
the address then says the language only where it is not the visitor's own,
and a rule that held a named language back would show there.

[view-address.spec.ts](view-address.spec.ts) is about the view kept in the address.
It filters the list and reloads;
opens the copied address in a second browser profile and compares the figures and the cards in order;
walks Back and Forward through filters,
a search (one step however many letters) and a typed range (one step however many letters, whichever of its two numbers is typed);
goes Back from the first view and must be out of the site;
opens a card from a filtered list,
reloads on it,
closes it and walks the history;
opens `/card/182?…`,
which is answered with the card's own page as GitHub Pages answers it;
opens broken and half-right addresses;
and checks that a link changes nothing the visitor has stored and which language a link opens in.

[filters-kept-across-birdle.spec.ts](filters-kept-across-birdle.spec.ts) is about the list that a door of the band leads back to from Birdle (`src/app/view-address.service.ts`,
`src/app/list-place.ts`),
on both screens,
with the page's clock held at the day [daily.ts](daily.ts) fixes.
A visitor types a search and presses four filters (a habitat, a nest, a step of the eggs and a bonus card),
goes to Birdle by its door and comes back by "Cards",
and where the band holds it by the link with the site's name.
The list has to be as it was left: the address's query, the search field, the tiles and steps that are pressed, the chips, the line that counts the cards and the first cards' names.
And at its place: as many cards drawn, the same card first in the window within 8px of where it stood, and the filters shown or hidden.
**Both are read in the page at the press that leaves the list**, by a listener of the test's own that hears the press before the site does.
A pointer's press on a door brings the page to the door first,
and the doors are in the band at the page's top:
read before the press,
a list that was scrolled down would be noted at a place it was not left at.
So one story scrolls far, comes back up to the band and presses Birdle's door where it stands, 24px down the page, with every card that was drawn.
And one leaves the list from far down by a click that a script hands the door, which moves nothing: no control of the site leaves the list from there, and the story holds the place for whatever will.
Once that list has come back,
the story scrolls it to the page's end by a script,
which sends no wheel,
touch,
pointer or key,
and holds the page to standing there when the list has taken its next cards.
The list brings the page to its place once, and a scroll after that is the visitor's, whatever began it.
Then the story scrolls on with a wheel and holds the page to staying where the wheel left it.
Then it goes Back to the puzzle and Back again to the list's first entry,
which has to stand where it was left as well:
between the puzzle and the list it was left for,
the browser's Back and Forward bring the list back as a door does.
Until December 2026 that entry was drawn anew, at its top with its first cards, and the story held it to that.
At its end it presses a filter on the list that came back: the list is the visitor's from their first press, so the result is shown from its first card, with the cards of a list that begins anew.
**A story scrolls its list a page of cards at a time, by a script, and waits for the cards each scroll brings** (`scrollDownTo`).
Cards that are on their way when the list is left are in the list's count and not yet on the page,
so the list comes back a page longer than the test read;
and a wheel's scroll arrives after the wheel's event,
on a page that the test has gone on with.
The story then leaves the list from a place where a list rests (`farDown`): the window's foot six tenths of the way down the list.
A list takes its next cards at a scroll that leaves less than three tenths of its length under the window's foot,
so two windows' heights above the end are inside that reach for a long list,
which then takes cards as it is left and as it comes back.
**One story is a list that shows its rulings among the cards** (`./?rulings=on`).
Its rulings stand before the cards and its first page is rulings alone.
It is left once among the rulings,
with three pages of them drawn and no card,
and once among the cards after them,
and has to come back with every ruling and every card that was drawn,
where it stood.
The stories count the rulings a list has drawn beside its cards, which is none in every other story.
The other stories:
a link's view with its own sets and language,
with no cookie written,
and the same after a reload on the puzzle,
where the page asks for the view's language again;
a reload on the puzzle,
with what was left on the puzzle's entry of the history and nothing of it in a cookie or a storage;
Back and Forward entry by entry,
a filter changed after the way back as one step,
and a letter typed there as one step;
two lists left for two entries of the puzzle,
where "Cards" on the first puzzle shows the first list and Back shows every entry's own;
a link with another query in the tab that left a view,
a puzzle opened by its address,
and "Cards" pressed on the list itself,
each at the top;
the list's address after the way back,
loaded again and in a second browser that holds nothing;
that Birdle's door takes no press and no Tab under a card's page,
which is why the rule for a card over a filtered list is held by the unit spec alone;
the bird display as the visitor's cookie has it;
and,
under the published name with the count's stand-in,
that the doors say their own names and no name of a filter or of a search is said again,
for a view whose filters were pressed and for a view that an address brought,
of which the count was told nothing before.
On the base before the change the stories of the list as it was left are red,
and the ones of what must not change are green:
Back from the list a door led to,
a link's view,
a puzzle that an address opened,
the count,
the bird display and the top where nothing was left.
The story of the page's own load for a new version on the puzzle is in [new-version.spec.ts](new-version.spec.ts), beside its other stories on Birdle.

[swipe-birdle.spec.ts](swipe-birdle.spec.ts) is about the finger's drag between the list and Birdle (`src/app/page-swipe`), and about two places where the list did not come back where it was left.
On a touch screen a finger that drags the list's page sideways leads to Birdle and a finger that drags Birdle's page the other way leads back,
and the drag is a door:
what a door keeps and brings back,
a drag keeps and brings back.
Its stories are numbered as they were asked for, and a story is at 390 by 844 with touch unless it says its own.
**A finger is the browser's own touch**,
sent through its debugging interface (`Input.dispatchTouchEvent`, as [filters-row.spec.ts](filters-row.spec.ts) sends one),
and here each touch carries the time it is to have (`fingerOn`).
The page's events then have those times, so a slow drag, a flick and a finger that has rested are told apart by what the page is told, and no story waits for a time.
**The times lie behind the real time, never ahead of it.**
The browser scrolls a page under a finger by the times of the touches:
with times that were still to come,
a finger that went 200px along moved the page by 7 to 46px,
and with times up to a second and a half behind by the whole way (measured on 16 Dec 2026).
And they lie after the page's own start, before which a time is none to the page.
**No story installs the page's clock but the one that plays the game** (19):
with that clock an event of the page carries the clock's time and not the time its touch was sent with,
so a drag there is as fast as the machine sends it.
The page that follows the finger is `app-root`, and the other page stands in a layer beside it, `.page-beside`, which is in the document for the time of a drag and until the page that came stands.
A story that reads the list or the puzzle while a drag runs asks inside `app-root`,
and after a drag back it waits until the layer is gone before it presses anything:
the layer holds the list as it was left,
form and all.
**A press that must move nothing cannot be waited for**, so a story that holds a finger to dragging nothing reads the page after two frames (`nothingMoved`), once with the finger held and once let go.
The stories that drag:
to Birdle and back with a list of a search and three filters,
left from three screens down (1 and 2);
the page's edge and the other page's edge at five places of the finger's way,
with every animation's properties noted by a script of the story's own (3);
a drag that springs back,
with everything a visitor could find changed read before and after (4);
a flick (5);
the page that comes quiet (11);
a wide touch screen (14);
a puzzle that an address opened (15);
the count under the published name,
which a drag tells no control's name (16);
five times there and back (17);
a phone that is turned (18);
a guess kept (19);
and a finger that goes 12px the way Birdle lies on a card of the list (23).
Story 23 is a touch that is a drag of the page's and a tap of the browser's at once: the tests' browser still clicks after 14px of way, and the page takes a touch for a drag after 10px.
The page follows the finger, springs back, and the click is cancelled: no card opens, nothing of a press is heard in the page, and everything that story 4 reads is as it was.
The same touch the other way begins no drag and opens the card, as it did before there was a drag, and so does the next tap.
The stories that hold a finger to dragging nothing are green on a site without the drag,
because nothing is dragged there at all,
and each is proved by a wrong change of the app that was planted for it:
the strip at either side (6),
the places that move sideways or scroll by themselves (7),
up and down,
a rested finger and a second finger (8),
what lies over the page (9),
the other way (10),
reduced motion (12),
and a mouse and the keyboard at 1280 by 800 (13).
Story 22 is a page that is zoomed in.
Two fingers of the story's helper go apart (`pinches`), which is the browser's own pinch, and the page is then about five times its size.
One finger moves the part of the page that the window shows,
left and right,
no drag begins,
and the app's own element says nothing of touches (`touch-action: auto`);
two fingers that come together bring the page back to its own size,
where a drag leads across again.
It is held on both pages.
**Where the window stands is read after a pass of the page** (`visualViewport.offsetLeft`, after two frames):
the browser moves the window by itself,
and a page that draws no frame of its own knows the place of the last frame it drew.
**How far the window goes under the finger is not held**:
a finger that went 120px took it 67px,
to the page's side,
or 121px,
and on a busy machine an earlier form of the story read 9px and 35px (17 Dec 2026).
By a second measure of that day those were readings taken while the window was still on its way.
With four workers of a spec beside the story's steps its first readings were 8, 9, 21, 33 and 45px, and the window went on by 12px with each of the finger's ten moves.
On a quiet machine the first reading was the whole way.
The story asks for more than 6px, which the first of those steps is.
That it goes at all is what is held, because under an element that says `pan-y` it does not move.
The story is red on a site without the mend at the page saying nothing of touches, and each half of the mend has a wrong change of its own.
Two more are about the list's place and drag nothing.
Story 20 is the browser's Back and Forward between the puzzle and the list it was left for,
reached by the door and by a drag:
the list stands where it was left,
an entry with another view stands at its top,
and nothing is brought back after a puzzle that an address opened.
Story 21 is a list that shows its rulings,
left among them,
after a reload on Birdle:
the same ruling stands first in the window within 8px,
where it stood 32px lower on a phone and 42px lower in a wide window while a ruling's panel was what the browser held the page by.

[daily.spec.ts](daily.spec.ts) plays Birdle, the daily puzzle, at `/birdle`, with the page's clock held at a day so the test knows the bird ([daily.ts](daily.ts) asks the schedule, as the page does).
The page must be called Birdle where a visitor meets it:
in the tab,
in the page as it is served,
at its head with the line "Guess today's bird" under the name,
on the how-to-play sheet and on the list's link.
`/daily`,
where the puzzle was while it was being built,
must do what an address nobody ever had does:
the host answers with `404.html` and status 404,
the app shows the list at the site's own address,
and the router's one line in the console about an address without a route is the only error,
which the test names as expected (`guard.maySay` in fixtures.ts).
A game is won with the keyboard alone,
from Enter on the how-to-play sheet to Enter on the share button,
and the clipboard must then hold the puzzle's name with its number and the count (`Birdle #8 3/8`),
the squares and the page's address,
which is what the page says is shared,
and no bird's name;
until the game is over the address,
the title,
the page's text and every request must be free of the day's bird (its picture and its card's symbols are asked for only by the solved page).
A game is lost after eight guesses and one is given up;
a reload in the middle brings back the same rows and the same two hints in their order,
and what `localStorage` holds must not contain a word of five letters,
so no name.
The next day arrives while the page is open (the clock is moved past midnight): a new number, an empty board, and a second win makes a streak of two.
Midnight is also passed at the end of the day the clocks go forward in the tests' zone,
a day of 23 hours:
the number changes at the visitor's midnight,
which a count of 24-hour spans gets wrong for an hour.
The list's link leads to the plain `/birdle` from a filtered list, the solved page's card opens the bird's page over the puzzle, and Back returns to each as it was left.
The way from the puzzle to the list is the band's door "Cards": the puzzle's page has no link of its own.
That door leads to the list as it was left for the puzzle, which [filters-kept-across-birdle.spec.ts](filters-kept-across-birdle.spec.ts) holds.
The first day whose bird has a historical plate is played three times.
By a visitor who chose the silhouettes:
the reveal and the guesses are silhouettes,
and from the first load through the reveal nothing is asked for under `assets/cards/birds-plates/` and `assets/data/plates.json` is not asked for;
the bird's own page,
opened from the reveal's card,
then shows the plate with its credit beside a card that is the silhouette,
and asks for that one picture and the credits.
By a visitor who chose nothing,
and by one whose stored choice is the plates:
the game asks for no file of the plates' credits,
the reveal's card is painted with the plate's file,
loaded,
and draws no beak mark,
a guessed bird that has a plate is drawn with it and one that has none as a silhouette,
and the reveal's card opens the page where the plate has its credit.
With `localStorage` refused the game is played and the page says nothing can be kept.
The question of "Clear my results" is answered with keys alone,
and what has the focus (`document.activeElement`) is read after every key:
the question's safe answer when it is asked,
the button again after either answer and,
once the sheet is closed after a cleared game,
"Results" in the page's head,
because the button that opened the sheet went with the game.
The question is also left without an answer,
by Escape and by a click beside the sheet,
from each of the two buttons that open the sheet:
opened again,
the sheet has no question and the focus is on "Close",
and two presses with nothing between them close it again and clear nothing.
On a screen of 320×568 the sheet scrolls,
and asked with the button at the sheet's lower edge the question and both answers must be whole on the sheet;
the question left without an answer is tried there too.
The page is made to write down every animation and transition that starts in it:
after a guess the seven tiles of the new row must have turned over,
after the last guess the reveal's movements must have started as well,
and for a visitor who asked for reduced motion nothing may start through a whole game.
The tests that measure the tiles or the reveal do so once no movement is running (`atRest` in daily.ts):
a tile that is turning over is not as high as it will be,
and the result line is for a moment larger than it stays.
At the phone size one test shrinks the screen to what an on-screen keyboard leaves and requires the guess box,
the first birds of its list and the newest row to be on it;
it then scrolls down to the older rows,
as a player does to read them,
guesses again,
and requires the new row whole under the box,
with the keyboard up and on the whole screen.
At 320,
344,
360,
375 and 390px wide the board is filled with the widest of everything a tile prints (a bird of each colour of power, the two widest wingspans),
and in each state of the page,
from the how-to-play sheet to the results sheet,
the page must be no wider than the screen,
every button,
row and tile must end on it,
two neighbouring names of clues must stand at least the gap between two tiles apart,
and every word and number of a tile must be on one line and no wider than the room a tile has.
One test asks the browser which font drew every text of the page (the how-to-play sheet, a board with all five marks, the results sheet, the solved page) and fails on a font the site did not serve:
a character that none of the site's fonts holds,
as a tick is,
would be drawn by whatever the visitor's device has.

One group is a first visit, at 1280×800, 960×800 and 390×844.
On the list the doors of the band ("Cards",
the puzzle's,
and before it the rules question page's while the site has it) are each hit at their middle (the check [consent-placement.spec.ts](consent-placement.spec.ts) makes for the filters),
as the page stands,
scrolled to the screen's lower edge and with the filters open.
That is also done at 850×800, the narrowest window in which the links were pulled up into the room under the closed panel while they were a row of their own.
The doors themselves are held at 1280×800,
850×800 and 390×844,
on a first visit and on a later one:
they are one row of the band at every one of those sizes,
the puzzle's the last of them,
and the cards start where a later visit finds them.
On the puzzle's page every link,
button,
field,
row of clues and listed bird,
and above it the band's link and doors,
is hit at its middle in each state of a game (the how-to-play sheet,
the empty board,
the list of birds,
three guesses,
the first hint,
after which the hint's button is still there for the second,
two hints and the give-up question,
the solved page,
the results sheet and its question),
and each state's controls must be exactly the ones the test names,
so a control added to the page fails here until it is named.
A row's button and the reveal's card are among them,
and with a card open over the puzzle the controls of its bar are hit as well:
"Back",
the two buttons of the pair and,
where the window is no phone's,
the link to the list.


The group after it is about the count without cookies, with the counter's stand-in of count.spec.ts.
Everything of a game goes to the visits address, and the requests are read in the order they left.
A game that is won at the fourth guess is Birdle's own line (`/birdle`) with the visit,
`birdle-try-1-unsuccessful` to `birdle-try-3-unsuccessful` and `birdle-try-4-successful`,
and no other end:
none for typing,
for the two sheets,
a hint,
a share or the results,
and a page loaded again in the middle of the game or after it is a visit and Birdle's line and tells nothing of the game it draws.
A game lost at the limit is every guess as one that did not solve the puzzle and then `birdle-out-of-tries`,
the guess before its end;
the next day's game,
with the page left open,
has the names the day before had and no second `/birdle`.
A game given up is `birdle-gave-up` after its guesses; before the first guess the page offers no way to give up.
Every request is a path or one of the names of the list the test makes from the game's limit of guesses,
with the two marks the counter reads,
and holds no bird,
no typed letter,
no puzzle's number and no day;
the browser keeps the game and the game's record has no mark of anything sent.
With a views address too, that address is sent the view of the puzzle's page and nothing of a game.
With storage refused the game is played and counted,
and counted again from its first guess once the page is loaded again;
after "Clear my results" the day's game played again on the same page tells nothing a second time,
a game whose results were cleared half-way tells the guesses beyond those it had told and how it ends,
and results cleared and the page loaded again are a game told from its first guess;
a guess made while the page is out of sight is told like any other;
and two browsers with one name each send their own requests by the same names,
each event marked as one and none with `ns`.
What the counter makes of a name that the same browser name behind the same internet address sends again is the counter's own, and no test shows it.

[daily-card.spec.ts](daily-card.spec.ts) is a bird's card opened over the puzzle.
A guess's row has one button,
which holds the bird's picture and is named "Open the card of" and the bird;
a tap or click on the picture,
a click on the name,
Enter and Space each open the page the list opens for that bird,
with one way out in its bar,
the word "Back",
beside the pair "Card" and "Bird" and,
in a window from 860px wide,
the link to the list,
and with nothing in the bar that names the puzzle,
and the address stays `/birdle`.
The button must be at least 44px high and reach the row's edge,
show a ring inside its box with the keyboard on it,
and change no size under the pointer;
at 320,
390,
768,
1280 and 1920px the test takes the button out of the layout (`display: contents`) and requires every box of every row to be where it was,
which is how "the button takes no room" is held without a second build.
Every way out (the browser's Back, Escape, "Back" in the bar by a press, by Enter and by Space and, in a window on a desk, a click beside the sheet) must end on the puzzle's history entry,
which the test reads from the browser's Navigation API (the entry's index and how many entries there are),
with the game,
the letters typed in the box,
the place the page was scrolled to and the focus on the row's button as they were;
Forward opens the card again and one more Back leaves the puzzle for the list.
The click beside the sheet is at a place and not on an element,
so it waits for nothing by itself:
a dialog opens at four fifths of its size and grows,
and the test waits until it has before it measures where the sheet begins.
A page loaded again with a card open shows the puzzle with that card open and the game whole, from a row and from the reveal.
After a game the reveal's card opens the day's bird's page by tap or click,
Enter and Space,
and so does the row of the winning guess;
the result,
the countdown and the shared text are the same afterwards.
What the card adds must tell nothing:
the same bird's card is opened on two days with different birds and its drawn content,
the address,
the title,
the state of its history entry (the bird, and the mark every entry has that the site added) and what the browser stores are compared;
and before the game is over a history entry that names the day's bird and one that names a bird that was not guessed give the same page and the same requests,
with no card,
while after the end the first opens the card.
The drawn content is the `innerHTML` of a copy of everything laid over the page, made with each tag's attributes in the order of their names, and not the page's own `innerHTML`.
A browser writes a `style` that a script has set down as an attribute only when something first reads the element's attributes,
so in `innerHTML` the dialog's `style` stood before its id and its role when the snapshot for Playwright's trace was taken before the page's next drawing,
and after them otherwise,
and the same card on two days then differed by that order and nothing else.
A ruling's link in the card to another card leaves for that card's address,
where the list's page shows it with the same bar and the window held once;
the browser's Back,
"Back" in the bar and Escape each return from it to the card over the puzzle,
on that card's own history entry,
and Back again to the puzzle,
with nothing held.
A promo bird and a bird without a wingspan open like any other.
With the historical plates chosen the credit's button opens the list of plate credits over the card:
Escape closes the list alone and gives the keyboard back to the button,
and Back closes the list and the card.
Every link of the page to another site must open a tab of its own.

[daily-wingspan.spec.ts](daily-wingspan.spec.ts) is the number in the wingspan's tile.
At 320,
390 and 1280px,
for each thing the tile can say (the same, close and larger, close and smaller, far and larger, far and smaller with a wingspan of three figures),
the numbers of the wingspan's,
the points' and the eggs' tiles must stand on one line and the three tiles be one height,
to half a pixel,
with the numbers one size and each on one line.
A text's line is read with an empty inline box put after it, whose bottom edge is the baseline.

[daily-reveal.spec.ts](daily-reveal.spec.ts) is the card in the reveal.
A win, a loss and a give-up must share the text those games shared before the reveal drew a card, which the test holds as written out, with nothing of the bird in it.
The card must be the list's card:
the same parts,
words,
picture and symbols as the tile of the same bird in a second tab,
whose tile is made as large as the reveal's card,
and then every part at the same place,
to half a pixel,
and every symbol on the card.
At 320,
390,
768 and 1280px,
for a win and a give-up,
the card must have its width (192, 234, 280 and 280px) and the shape of a card,
be whole on the screen's width with nothing over it and over nothing,
hold no text smaller than 7px or cut short,
and the page must be no wider than the screen.
Before the game is over the page must hold no card and ask for none of its files.
The bird's name is looked for once the page has drawn the emptied guess box: it puts the list of the letters typed before away a moment after the key, not within it.
While the reveal arrives every frame is read:
nothing that is laid out may change its place after the first frame that shows the reveal,
and for a visitor who asked for reduced motion nothing may animate.
A finished game that is loaded again shows the same reveal, there at once.

[daily-hints.spec.ts](daily-hints.spec.ts) is Birdle's three hints.
The sentences it expects are read from the file the page reads them from, `src/app/daily/daily-hints.json` (`sentenceOf()` and `ownSentenceIn()` of [daily.ts](daily.ts)), so no test types a sentence.
After the third guess the first press of "Show a hint" must show the sentence about the day's bird and not its set, and until that press the sentence must not be in the page.
The button must still be there after it:
a second press shows the set,
and the line about the fifth guess then stands in the button's place;
the first letter comes with a press after the fifth guess,
and before the third guess the page has no button.
With all three shown,
no word of the bird's name or of its scientific name may be in the page's markup,
with every attribute,
in the address,
in the title or in what the browser keeps;
no press may ask a server for anything;
the list holds no picture and no control,
and a line has no attribute of its own.
A bird without a sentence must have the two hints every bird had: its set after the third guess, its first letter after the fifth, and no third.
The stories that need another bird than the day's play a past day, the first that fits (`dayThat()`), and fail where no day up to the tests' own has such a bird.
In German the hint of a bird that the file lists for German must be the card's German flavour text,
with no mark,
and name the bird in neither language;
the hint of a bird that it does not list must be the English sentence with `lang="en" dir="ltr"`,
on its line and on the line a screen reader is told;
and in Japanese,
which sets no spaces between its words,
the hint is the English sentence.
Those three read the build's own language files, as the page does.
By the keyboard,
Tab must go from the field to "Guess",
the hint's button and "Give up";
Enter on the button must show the hint,
hand the keyboard back to the field and tell a screen reader the newest hint,
and the list must be named "Hints".
After each Tab that story waits until the list of birds under the field is put away: it is a box that scrolls, which a browser lets Tab stop on, and the page puts it away in its next pass.
Under the published name the count must be told `birdle-hint` once however many hints are shown, at the visits address alone, and nothing that says which hint.
A game won at the sixth guess with every hint shown must share `💡 3 hints`,
and its reveal must show the card's flavour text as it is printed,
with the bird's name in it,
on a day whose sentence is not the printed text.
At 1280,
390 and 320px,
with one hint,
two and three,
nothing of the row or of the list may reach out of the window,
the page must be no wider than its window,
and the guess box beside its list of hints must be no taller than it was with that count of guesses while a game had two hints (the numbers were measured on the build before and are typed in the spec).
The file's longest sentence is then put into the first hint's place by the test: it must wrap inside its panel, in more than one line on a phone.
**The guess box as a whole is taller than it was**, by the lines the sentence takes: the spec holds what stands beside the list, not the list.

[daily-help-once.spec.ts](daily-help-once.spec.ts) is Birdle's sheet "How to play", which opens by itself until a visitor has closed it once in that browser and from then on only from its button.
Until December 2026 the page asked only whether the browser kept a game, and closing the sheet wrote nothing, so a visitor who closed the sheet and guessed no bird was shown it again at every visit.
Each story begins in a browser that holds nothing, with the page's clock at the day the puzzle's tests play.
A first visit must show the sheet, with "Start guessing" under the keyboard, and keep nothing while the sheet stands open: what says that the sheet was closed is written when it closes.
Closed without a guess,
the sheet must not open again:
back from the cards by Birdle's door of the band,
back by the browser's Back,
after a refresh,
on the next day,
with another language picked on the list,
and after each of the sheet's three ways out (its button, a click on the ground beside it, the Escape key).
With a mouse the guess field then has the keyboard; on a touch screen the page leaves the keyboard where it is, as it does for anyone who has played.
A refresh while a first visit's sheet still stands open must show the sheet again, and so must a second browser, whatever the first has closed.
The sheet's own button must open it with "Close" before a guess, after one, after a game's end and on a later visit.
Where the browser refuses storage the sheet must show and close,
the game must be played and the page must say that nothing can be kept;
the next visit is a first visit there,
because what was seen is the page's own memory,
like the game.
A browser whose entry holds a game and no mark, as the site wrote it before, must not be shown the sheet, and opening the page must leave the entry as it is.
After each story the browser must keep the one entry `wingsearch.daily` and nothing else,
in its storage or in the tab's own:
`v` 1,
the days as they were,
and the mark;
and after "Clear my results" no entry,
no sheet in that visit,
and a first visit at the next.
A test that holds the sheet to staying closed waits first for what the page does by itself when it is first drawn (`settled()` of [daily.ts](daily.ts)),
and a test that closes the sheet waits the same way before it leaves the page:
the browser tells a page that a dialog has closed a moment after it has closed it.
The same over the page's own load for a new version is story C2 of [new-version.spec.ts](new-version.spec.ts).
**A test that comes to the puzzle a second time without a guess meets no sheet any more**: it closes a newcomer's sheet only where one is open, as `openDaily()` does.

[daily-languages.spec.ts](daily-languages.spec.ts) plays the puzzle in a German that has none of its sentences.
The tests answer the request for the German file themselves,
with the build's own file as the German workbook alone has it ([workbook-only.ts](workbook-only.ts)) and every row of the puzzle empty,
so that they stay what they are whatever translation has arrived.
The row of the way out of a card's page, "Back", is emptied with them.
Everything the page says in English must say that it is English (`lang="en" dir="ltr"`): "How to play", the board, a row with its seven tiles, the results and the solved page.
The test walks every run of text on the page and allows only these to be unmarked: the puzzle's name, a bird's German name, the Latin name, the German sentence about the bird and the score.
A bird the German file does not name is listed and shown by its English name, which says so.
The card in the reveal is the list's own card and is left out of that walk:
it says of its texts what a card of the list says,
and the button around it,
named "Open the card of" and the bird's German name,
carries no mark,
because it holds the card.
A row's button holds a picture and no word, so it says the language of its name.
A guessed bird's card is opened over the puzzle from its row:
its bar's buttons are "Back" and the pair "Card" and "Bird",
nothing in the bar names the puzzle,
and the word "Back" says that it is English.
The text to share is read from the box the page shows when the browser will not copy (the test takes the clipboard away):
the puzzle's name,
figures,
squares and the address,
in a box that is named in English and says so.
A second test fills four of the puzzle's rows in,
and the row of the word "Back":
those are shown in German and unmarked,
the word "Back" in the bar of a guessed bird's card among them,
the text's one line of words,
about a hint,
is the German one,
and the tab's title has German words between the puzzle's name and the site's.
The last test is a counted visit in German with the stand-in.
While the game is on,
no request holds a name of the day's bird or asks for its picture,
the one language file asked for is `de.json`,
the address is the puzzle's own,
the tab has the puzzle's English title,
neither the page nor what the browser keeps holds the bird,
and no hit holds a bird's name,
English or German;
after the end the page shows the bird by its German name and the hits still hold none.

[translated-rulings.spec.ts](translated-rulings.spec.ts) is about a language's translated rulings: a file of their own, which the site asks for when a ruling is first shown.
The language of these tests is made up, so that they hold whatever the site's own languages have.
Its memory is a few lines written in the test,
the repository's own builder (`scripts/i18n/build.mjs`, run as the command it is) makes its language file and its rulings file from them when the test starts,
and the test answers the requests for the German files with the two.
One test lists what the visit asks for:
nothing of the rulings on the list,
on a card's page that shows no ruling and in a search,
the rulings file when the first ruling is drawn,
and the same one request after more rulings were shown in another place.
In it the file is held back until the page has drawn its rulings: each is English and says so, and when the file arrives the one that has a translation is shown in it and says nothing of a language.
Four tests are the four places that show a ruling (a bird's page, a bonus card's dialog, the list with the rulings switched on, the rules question page):
a translated ruling and a translated heading say nothing of a language,
and every other ruling is its English text and says `lang="en" dir="ltr"`.
Three are the file that does not come:
without a connection,
where the server has no such file and where the file is no rulings file,
the rulings are English and marked,
with their notes beside them and no error.
One is a rulings file that the builder would have refused, written by the test: a translation that opens a tag before a symbol and does not close it.
The picture the page draws for the symbol would close the tag,
so the test requires that ruling in English and marked,
no picture in a ruling but a symbol's,
nothing of the tag in the page,
no request in its name and nothing run.
The last tests are about the build as it is: a language asks for a rulings file exactly when its language file says that it has one.
One reads the build's files alone: the rulings files it has are those of the languages whose language file says so.
The others are a test a language, read from the build's language files when the tests are listed, so that a language more is a test more and no test gets longer.
Each opens its language (English and German in the four places, every other language on a bird's page) and lists the rulings files asked for:
the language's own where its file says that it has one,
and none otherwise.
The rules question page's dialog is found by what it holds, because its name follows the language.

The same file holds what a translated ruling has beside and under it, a place a test.
"English original" is under each ruling that is shown in translation and under no other:
a button,
closed at first;
a press opens the English text beneath the translation,
said to be English,
under the sentence that the English text is the official one;
the next ruling's stays closed;
nothing is asked of the server for it.
The note beside such a ruling says who translated it (a machine, and for one ruling of the made-up language players, by their name),
and its button hands the form the language,
the ruling,
the first words of its English text and the translation;
the note of a ruling that is shown in English says nothing of a translation.
The form is on GitHub and no test goes there: the page's `window.open` is the test's own and writes down what it was asked to open ([correction-form.ts](correction-form.ts)).
On a first visit the button and the note's button to the form take a press at their middle at the two usual sizes and at 1000px wide.
The open note of a translated ruling lies over none of that ruling,
a place a test:
the ruling is put in the middle of the window,
where it has the least room on either side of it,
and the note is opened with the English text closed and then open.
Its box is inside the window and over no row of "English original",
which takes a press at its middle under the open note;
with the English text closed the window always has the box's room on a side of the ruling,
and wherever it has that room the box is over no row of the ruling at all.
The same is held at 1000x800 and 768x1024, where a ruling's column is narrow.
On the rules question page a mouse goes from the mark to "English original" step by step (a hover that waits for its target would wait the note away):
the button stands where a box hung under the mark would lie,
is free under the mouse,
and its press opens the English text.
On a bird's page a ruling with its English text open is put at the bar, where its note's box stands under that text, away from the mark.
A mouse that opened the box sets out from the mark for it,
50px further every 200 ms:
the box is there at every step and when the mouse arrives,
its button to the form takes a press,
and the box goes 300 ms after the mouse has left it and turned away.
A mouse that rests on that way is not waited for.
The page's clock is the test's for this, so that the page has the time the test says however busy the machine is.
A card's page has a bar that stays at its top, with "Back", which leaves the card, and a note's box is drawn over everything.
At 320x568,
360x740,
390x844,
768x1024,
1000x800 and 1280x800 each translated ruling of a bird's page is put at eight places under the window's top,
from 72 to 312px down,
with its English text closed and open,
and its note is opened:
the box never begins over the bar's foot and "Back" is what a press at its middle meets,
and with a note open that press leaves the card.
At the same sizes each translated ruling is put every 20px from 72 to 312px down with its English text open:
near the bar the window can lack the room for a box that is clear of "English original" as a whole,
and the box then stands under the button,
so the button takes a press at its middle wherever it is in sight,
with the box inside the window and under the bar.
At the same sizes an open note is scrolled with its page,
12px a step:
the box is never over the bar,
it is open while its mark is whole under the bar's foot and closed once the mark is under the bar,
and "Back" then leaves the card;
a test for a ruling that is shown in translation and one for a ruling that is shown in English.
For these the test gives the page a window's height more at its end, as a longer card's page has, so that every ruling can be scrolled up to the bar.
On a bird's page the keyboard reaches the button after the ruling's note and opens and closes the English text with the focus staying on it.

[translation-note.spec.ts](translation-note.spec.ts) is about the note on a card's texts that are not a printed edition's.
Which texts of which card a language's file marks changes with the language,
so the tests answer the request for the German file with one of their own ([translated-cards.ts](translated-cards.ts)):
a card of each kind,
with texts by a machine,
by players,
from Wikidata and from a published list of names beside printed ones.
A test a kind of card holds the one mark,
the row for each such text,
the sentences under the rows,
the tint on the named texts while the box is open,
the box whole,
inside the window and over none of the card's texts,
and what each row's button hands to the form.
A card that is printed throughout has no mark, and a tile of the list has none.
On the build as it is, in Danish, two tests open the page of a bird that had no Danish name until December 2026, one whose name is Wikidata's and one whose name is a published list's.
Each reads the words it expects from the build's Danish file and finds the mark, the row's button and the button that shows the English text by their roles and names.
The page is named by the Danish name,
the name's row says where the name is from,
the row's button hands the form that name,
and the English name stands in its place after one press and the Danish one after the next.
A third types a name of each kind into the search and finds its bird.
On the build as it is there is a test for every language of the list,
made from what `test/languages-today.json` says of it:
a language whose files are its workbook's has neither a mark nor the footer's sentence,
and a language whose files hold a machine's texts has the mark on a bird's page and in a bonus card's dialog,
with a row for each text the file names,
the footer's sentence,
and no mark on a card that is printed throughout.
"Show the English text" shows the named texts in English, in place and marked, and back, with the box open and the focus on the button, on a bird's page and in a bonus card's dialog.
For a name from a published list it shows the English name in the page's heading and on the card, and the list's name again at the next press.
In both places the keyboard opens the note and reaches its buttons,
Escape closes the note and not the card,
the mouse shows the note and may cross to it,
and a finger's press opens it on a mark that takes 44px.
On a first visit the mark and every button of its box take a press at their middle at the two usual sizes and at 1000px wide, with no cookie written.
At 860x800,
864x1024,
870x800 and 877x800 the card of a bird's page stands beside what it says and the column beside the card is narrower than the box:
there the open box of a bird with three such texts,
of the bird with four and of a hummingbird lies over none of the drawn card,
is whole and inside the window,
and its buttons take a press.
At 1536x730 and at 1920x880 the mark of the bird with four such texts,
whose page has a historical plate,
is put at the window's foot,
where the window is too low for the box under its mark:
opened by a press,
by the keyboard and under the mouse alone,
the box hangs under its mark,
over none of the drawn card and over none of the plate's frame or of its credit;
a press moves the page up for the box,
and under the mouse alone nothing moves.
On a bonus card's page at 1536x730 the open box hangs under its mark, its far edge at the mark's, whole inside the window and over none of the drawn card, and its buttons take a press.
At 1536x730 Tab comes to the mark of a hummingbird's page after the links under the card, for which the page has scrolled: the mark is whole under the page's bar, in the window, and its box opens.
Two tests hold that, because the browser brings the mark back in one of two ways.
On a page that goes on with the part about the bird,
as the page of the stand-in's hummingbird does,
the mark is wholly out of sight and is put in the window's middle:
the first test takes that page as the browser leaves it.
On a page that ends before that part the scroll for the links stops at the page's end with the mark half under the bar, which is what the room over the mark is for.
The second test takes the first hummingbird of the build whose page has no such part, by the build's own list, and gives it the name from Wikidata that the stand-in's hummingbird has.
Where the browser has not left the mark half under the bar, also on the day no hummingbird is left without the part, that test moves the page there itself, as a wheel moves it.
Neither test goes by what a named card's page holds: the pages of the part come in batches.
On a bird's page and on a hummingbird's the open box is scrolled with its page, 12px a step: it is never over the page's bar, it closes once its mark is under the bar, and "Back" then leaves the card.
The footer's sentence is there in a language with a machine's text and not in English, and its button opens the form with the language alone.
One test lets the browser open the tab itself, in a browser profile of its own where the form's address is answered by the test: the tab is told nothing of the page it came from.

[language-sheet.spec.ts](language-sheet.spec.ts) is about the button "All texts in this language as a spreadsheet",
which fetches the workbook of every text of the language the page is shown in and hands it to the browser to save.
The build's last step makes a workbook for every language of the list but English (`translations/<code>.xlsx`), and nobody is sent one who has not pressed the button.
The note on a card's texts and the footer's sentence are there only in a language that says of a text that it is not printed.
So that the tests hold whatever the build's languages say of their texts,
they answer the request for a language's file with the build's own file as the language's workbook alone has it (`e2e/workbook-only.ts`),
in which one bird's name is said to be a machine's,
and show the build with a list of languages of their own.
Which language that is, is read from the build: the first of the list that the build has a workbook for.
The spec names no language.
The picker's button stands among the filters, so a test opens them before it opens the picker.
The button is held in its three places,
at the start of the line of a card's note,
on a line of its own under the footer's sentence and at the foot of the picker's panel:
one button by its name,
English and said to be English,
no element of the page with the file's address,
no request for a workbook before the press and one for each press,
and the file the browser is handed to save,
which has to be the build's workbook byte for byte under the name `wingsearch-<code>.xlsx`.
On the note's line a press opens no box, and with the box open a press saves the file and closes the box, as a press anywhere else on the page does.
In a bonus card's dialog the button is held inside the note's line,
with the card above the line and the rulings under it:
at the project's size,
and in a window 850px wide,
where the button's words are one line,
as they are at every width on a bonus card's page (the test says of a bonus card's name that a machine wrote it).
With the keyboard,
Tab goes from the note's mark through the buttons of its open box to the button,
and from the picker's search field through the rows to it;
Enter fetches the file and the focus stays.
An English page has no such button and asks for no workbook.
A language of the tests' list that the build has no workbook for,
and a press without a connection,
each show the line "The spreadsheet could not be fetched." under the button and save nothing;
with the connection back the next press fetches the file.
On a first visit,
the list,
the open picker and a card's page ask for no workbook;
each of the three buttons takes a press at its middle and just inside each end,
at the two usual sizes and at 1000x800;
each press fetches the file;
and no cookie is written and nothing is kept in the page's store.
Where the filters stand in the list's place the list is not drawn while they are shown, so the test hides them again before it presses the button under the list.
One test lets the service worker register,
with the build's own list and files,
because a handler of the test would stand between the worker and the server:
the worker fetches no workbook while it installs,
a press is passed on to the server and answered with 200,
the worker's stores hold no workbook after it,
and without a connection the worker answers 504 and the line says that the file could not be fetched.

[english-in-parts.spec.ts](english-in-parts.spec.ts) is the same question for the parts of the site that say their texts through their component: one view of each, in German.
Each test answers the request for the German file itself,
with the build's file as the German workbook alone has it ([workbook-only.ts](workbook-only.ts)) and a few rows set:
a text for a row the view is to show in German,
nothing for a row the language is to lack.
So every view has a text the language has,
which must carry no mark,
beside texts it lacks,
which must say `lang="en" dir="ltr"`,
and the tests stay what they are on the day a translator fills one of those rows.
The views are the chips of a search read as a sentence (the address names the language, because a search text in the address is read in English otherwise),
with their notes and the line a screen reader is told,
which has words of both languages and says neither;
a ruling of the rules question page with the note beside it,
whose mark holds an icon and no word,
so that its name says its language;
a bird's page with the line about the beak of its Fan Art Pack card,
the power in words,
which is the last tile of the card in words,
and the "Fan art" part,
once for a bird nobody has drawn and once for the credit of Robbie's drawing;
a German bonus card of the Asia expansion that shows the English points line,
which is marked,
and one whose points line was read on a German card,
which is not;
a plate that was edited after the cut,
one whose painted scene was left out and one under a licence,
with the historical plates chosen,
under the plate and in the list of credits,
whose first paragraph the German workbook does not have;
the sentence that a plate's book names its bird by a name first given to another bird and the list's second paragraph,
which German has,
first as the build's German file has them,
where they say nothing of a language,
and then with their two rows emptied,
where they are English and say so,
under the plate,
in the list and in the bird's row of the list;
and the footer's line about the count and its link on a first visit,
first in a German that has the line and lacks the words of the link,
and then in a German that lacks both.
The test of the count is skipped on a build that counts nothing, which says nothing of a count.
Two views came with the filters' controls and the larger pictures of the plates.
The open filters:
a tile is named in the language where the language has the name and in English where not,
and its name can say no language,
because it is a label on a button that holds words of its own;
the word under its picture carries no mark where the language has it and says that it is English where not,
a pack's name stands in a sentence the language has,
with the pack's own name under its picture English,
the heading of a group and the word "any" at its head say their language as any text does,
a food that is asked for and one that must not be there each say so in a word on the picture,
which says its own language,
and the line at a group's head says what is set in the language's words where it has them.
And a plate that the test says is upscaled (the build's file of credits is answered with one plate's `large` changed, as [plate-large.spec.ts](plate-large.spec.ts) does it),
on a screen with two device pixels to a CSS pixel:
"Upscaled for Wingsearch" is marked under the plate and in the plate's row of the list of credits.
One test is the part about the bird, which is the other way round.
The part says `lang="en"` on its element in every language,
so a word of the site's in it that German has (the test fills "Range" in) says `lang="de"`,
in the section's heading and in the row of names,
while a word German lacks and the bird's own title say nothing and are English with the part.

[ai-pack.spec.ts](ai-pack.spec.ts) is about the "Bird display" select, which stands at the foot of the filter panel.
The public site offers the silhouettes, Robbie's hand-drawn birds and the historical plates there.
It used to offer AI-made pictures too, and the public build no longer has them.
The tests check that the select lists those three and that nothing on the page says "AI-made";
that a visitor whose browser still stores the choice of that pack (the `assetPack` cookie, set by hand, on the list's folder as the select wrote it) sees what a visitor who chose nothing sees,
the plate of a bird that has one and the silhouette of any other,
with no request for a picture of the pack and the stored choice gone,
from the list and from a card's address;
that the daily puzzle,
which draws its birds in the chosen display and does not draw the list,
shows the same and asks for no picture of the pack either,
with the stored choice gone once the visitor is at the list;
and that the address the pictures had answers 404.
One more test is for a local build that has the pack.
No workflow builds one, so it only runs by hand:

```bash
npx ng build --configuration production,ai-pack --output-hashing=bundles --base-href /wingsearch/
cp dist/wingsearch-ai-pack/index.html dist/wingsearch-ai-pack/404.html
E2E_SITE=dist/wingsearch-ai-pack E2E_AI_PACK=1 npx playwright test e2e/ai-pack.spec.ts
```

That is `npm run build:ai-pack` with the base path these tests serve under.
There the last entry must read "AI-made (Stable Diffusion)", its dialog must say so and link to the scripts, and the cards must show the pack's pictures.
Without `E2E_AI_PACK` the same build fails every test of the file, as a public build that had the pack would.

[bird-side.spec.ts](bird-side.spec.ts) is about "The bird", the part in sections that a bird's page ends with (see [scripts/bird-side](../scripts/bird-side/README.md)).
A part is a page that was made, read and passed where its sources are, and comes into the repository with its record.
The spec takes its birds from the list the site ships, so a bird that is added is tested without a line there.
**What is held on every bird is held in a test a bird**, named after the bird: a batch of pages adds tests, and no test grows with the number of pages.
The file has no `afterAll` or `beforeAll` at its top,
on purpose:
with one,
the runner hands the file's tests to its workers and to the shards in a few large pieces and not one by one,
and the tests of the birds would run one after the other in a few workers (`test/bird-side.test.mjs` holds it).
A bird's page is opened at its card's own address, as a link opens it, or over the list that is there, as a press on a tile opens it: the birds take the two roads in turn.
On every bird's page,
at both sizes,
every statement must have exactly the words of its lines in `record/facts/<bird>.tsv` and every line must be shown,
every other marked text (a passage, where it stands, a figure behind a number, a picture's lines, what the map says of a place) must be a line of `record/texts/<bird>.tsv`,
the parts must be the parts its record has statements of (most pages have the ten, some nine, a few eight, seven or six, two four),
in their order,
with the row of their names above them and the sources at the end,
every small "i" must be named after its statement and so must the box it opens,
every button that opens a box must be what lies at its own middle and must open its own box and no other,
whole inside the window and with words in it,
and the box's "Close" must close it,
every picture of the part must have arrived,
and the lands of the map with them,
nothing may reach past the sheet or be cut by its box,
and on the desktop no text of the part or of a box may be drawn by a font of the device (a name with a sign over a letter, a word in Greek letters, a book's sign).
**The page must then be left as any card's page is.**
With a box open Escape must close the box and leave the page;
then one way out must take the page away and leave the list,
at the list's address and under the list's title:
Escape,
"Back" in the page's bar or a click beside the sheet,
each bird by one of them in turn (on a phone the sheet is as wide as the screen, so there are two),
and two birds that follow each other in the list by the same one,
one from each of the two roads to a page.
**Some boxes are known to scroll sideways on a phone,
and are pinned by name** (`KNOWN_TO_SCROLL`):
the box behind the wingspan on the Red Crossbill's page and on the Bearded Reedling's,
and on the pages of birds that came later.
It holds the address that Wikidata names as its source, a word with no place to break, which is 3 or 2px wider than the box at 390px.
The Eurasian Wryneck's box and the Willow Tit's also hold the address of an archived copy of that source,
which is 316 and 327px wider than the box at 390px and 124 and 135px wider in a window 1280px wide:
they are the boxes that are pinned for the wide window too (`KNOWN_TO_SCROLL_IN_A_WIDE_WINDOW`).
So is the Crested Tit's box, which holds such an address as well (323 and 131px), and the Marsh Warbler's, the Lesser Whitethroat's and the White-Throated Dipper's are of the first kind (2px each).
One pinned box is behind another statement, a habitat of Wikidata's on the Pheasant Coucal's page: its source is an address of the IUCN Red List, which is 47px wider than the box at 390px.
The box behind the conservation status on the Baird's Sparrow's page and on the Neotropic Cormorant's is of that kind, 49 and 51px wider.
A third kind is the box of a passage of a book that runs over two pages of its scan:
the line under the passage that leads to the two pages is one run of text that does not break,
85px wider than the box at 390px.
One box of the Emu's page,
two of the Twite's,
one of the Green Pheasant's,
one of the Common Little Bittern's,
one of the European Goldfinch's and two of the Goldcrest's are such,
and none of them scrolls in a window 1280px wide.
That is how the pages were passed: the pages' own browser tests look at the width of a page and not of a box, and a page is mended where it is made.
A pin whose box no longer scrolls fails, so it goes with the correction, and a box of another page that scrolls sideways fails until it is mended or pinned.
Two tests plant what those looks are there for and require each to be named:
an "i" that opens another's box,
an "i" whose box is gone,
a box wider than the window,
a box whose words are wider than it,
a "Close" that closes nothing and a picture that does not arrive;
and a page whose Escape is taken away,
after each way out there is has closed the page.
Three birds that differ stand for the others where a test is long:
the Trumpeter Swan (a long page of a bird of North America),
the Red Junglefowl (another continent, and a historical plate) and the Sri Lanka Frogmouth (a short page).
For those three **the part on the site must be the page that was passed,
element for element**:
the passed pages are put together again from the repository's pieces (`scripts/bird-side/check.py --pages <folder> <bird>`, each by its SHA-256, which needs `python3`),
a worker of the tests writing the page of a bird when a test of its first asks for it and no other bird's,
one is opened beside the site's page in a window that makes the part as wide,
and every element must lie at the same place of the part,
be as large and have the same style,
at the widths where the layout changes from 320 to 1920px,
with the historical plates chosen too,
and so must three of the boxes.
That is a test for each of the three, and one more for the bird that has a plate, with the plates chosen.
The site's sheet takes 28px more of the window than a passed page's own,
which is what the part's break points are moved by;
`passedWidth()` in the spec says which window of a passed page stands for a window of the site.
One test changes a statement's letter spacing to see the comparison find it, and makes a statement reach out of the sheet and be cut to see the look at the sheet find both.
A test for each of the three starts a browser of its own with the reader's text size at 20px (`--blink-settings=defaultFontSize`, which a page cannot set) and holds the same comparison there,
and a box inside the window.
From the keyboard,
Enter and Space on an "i" must open the box named after its statement,
Tab must go to "Close" and to the box's links,
which open a tab of their own,
Escape must close the box and not the page,
with the focus back on the "i",
the longest box must be whole inside a low window with its text scrolling,
and with no box open Escape must be the page's own again.
On a first visit,
every "i",
every name of the row at the top,
the map's button and every outward link,
brought to the foot of the screen,
must be what lies at its own middle,
each "i" must have a finger's area,
and a box must open by a press,
close by a press on "Close" and by a press beside it,
at 1280,
1000 and 390px.
A press beside an open box that lands on the page's own ground must close the box and leave the page.
(A card's page is drawn in the browser's top layer,
because the CDK opens its overlay as a popover,
so the question,
which is part of the list behind,
cannot lie over it whatever its `z-index`;
the test is there for what is added to the page itself.
For the same reason a test that looks for an element outside every box has to ask for `app-bird-side [popover]`: the page itself is inside an element that carries `popover`.)
A name of the row at the top must bring its part under the page's bar and take the keyboard there, with the address and the history as they were.
Each name's link must be the card's own address with the part's place, for a reader who opens it in a tab of its own.
A guessed bird's card over the daily puzzle is the same page at the puzzle's address:
there the part must be drawn,
every name of the row must still be the card's address and not the puzzle's,
a press on one must scroll the card and add no step to the history,
and Back must close the card and leave the puzzle as it was.
A picture and the lands of the map must be asked for only when their place comes near,
each once,
their place must have its size before,
and the next bird of the same visit must ask for neither the lands nor the part's style sheet again.
With the lands held back the map must show its sea and its list of places, and nothing may move when the lands arrive.
**The map must draw no border,
on the site's own page**:
for every bird the browser must draw a stroke on the coast's paths and on no other and smooth no fill,
and a picture of the map where it stands in the page is handed to the build's own measure (`scripts/bird-side/site-maps.py`, which needs `python3`),
by which no pixel may have another colour than it must have along the edges two areas share and away from them.
The picture is cut from the map's first pixel as the browser paints it,
which is the whole CSS pixel nearest to where the map's box is laid out and the box's border after it,
and the test holds the device rows above the picture to being that border.
On the tests' phone a CSS pixel is three of the device's, and until 11 Dec 2026 the picture was cut from the device row nearest to the box.
At two of three places a map can stand it then began a row before the map or a row after it,
the measure reckoned the coast a row from where the picture had it,
and Kea's map had a pixel of the coast's line where the measure looks,
once an appendix entry above the part had moved the map by a part of a pixel (`mapPicture()` in the spec has the numbers).
A bird whose page draws no map is in none of the maps' tests.
Where no sentence of a bird's article names a land that the map has,
the page shows a note in the map's place and the record has no list for the map,
so the tests go by the birds of the index that have a list (`WITH_A_MAP`),
the per-bird test asks for one map or for none by the same list,
and the two helpers that wait for a map's lands (`allArrives`, `picturesLost`) wait only where the part draws a map.
Four pages are such pages,
two since the batch of 12 Dec 2026,
the third since that of 14 Dec 2026 and the fourth since that of 16 Dec 2026,
and the per-bird test asks each for no map:
two have a map of recorded sightings,
which stands alone at the end of their part,
and the other two have no map at all.
The rule was tried on a made-up entry, in a copy of the repository and of a build: one bird's file with the note in its map's place, its record following it and its list taken away.
The maps' tests as they were failed there,
waiting for a map that is not on the page,
and so did the per-bird test,
waiting for a map's lands;
with the list they leave the bird out,
and the per-bird test passes on it.
That is a test for every five birds at the desktop's size and for every four at the phone's,
in the order of the part's index,
with the maps dealt evenly over the tests of a size (four or five maps a test at the desktop's size, three or four at the phone's),
so a bird that gets the part makes no test longer:
the measure is most of a test's time,
a second or two a picture.
What is to be compared on a map is worked out by the build's tool from the page's own rules, and nearly all of that work was one question, which paths hold this point.
`scripts/bird-side/site-maps.py` answers it sooner and the same (`scripts/bird-side/test_site_maps.py` holds its answer to the build's):
as the build asks it,
a map of the whole world took 12 to 16 s and the longest tests of five of today's maps would take most of a minute.
A test loads its first bird from the card's address and the page then goes on to each next bird ([open-page.ts](open-page.ts));
the pictures of every map were the same,
byte for byte,
taken either way.
The measure's floors, which say that enough pixels were compared for the count to mean anything, hold for the maps of each test together, which asks more than the maps of all the birds together did.
Of the 392 maps of 8 December 2026 twenty-five were under a floor alone at the desktop's size (a map of a coast and a few islands has next to nothing to compare),
and of the tests the one that came nearest had 1.28 times what its floor asks.
Of the 568 maps of 10 December 2026 forty are under a floor alone there,
and the test that comes nearest (Black Noddy to Jamaican Mango) has 1.01 times what its floor asks;
at the phone's size nineteen maps are under a floor alone and the nearest test,
of four maps there (Lewin's Honeyeater to Lincoln's Sparrow),
has 4.7 times what its floor asks.
The tests follow the index, so a bird that gets the part moves the birds after it from test to test.
**A test that falls under a floor with no pixel wrong has small maps that came to stand together, and says nothing against a map.**
Such a test takes the maps that follow its own in the index into its measure,
one at a time and three at the most (`MORE_MAPS_AT_MOST`),
until the floors are met for all of them together;
no floor is lowered,
and a test that is still under one with three maps more fails.
With 742 maps,
on 18 December 2026,
the Ivory Gull's,
the Osprey's,
the Fiery-Throated Hummingbird's,
the Bearded Reedling's and Abbott's Booby's maps came to stand in one test at the desktop's size,
with 88,991 pixels compared away from the edges where five maps ask for more than 100,000.
Of the orders the 568 birds could stand in, about one in ten has such a test at the desktop's size, and one in a thousand at the phone's, where a map has five times the pixels and a test four maps.
More maps a test make that rarer and every such test longer: with seven a test it is one order in a hundred, and with eight three in a thousand.
Fewer make it commoner: with four a test at the desktop's size it is one order in three.
**The two sizes have a number of maps a test each, because they pull apart.**
At the phone's size a picture has about five times the pixels and the measure takes that much longer:
with five maps a test the phone's tests took 15 to 29 s in one run and 18 to 32 s in the next,
three of them half a minute and more (10 and 11 Dec 2026, a busy machine at four workers),
where the desktop's took 10 to 23 s.
So the phone has four maps a test, which took 13 to 27 s on that machine and 18 in the middle, and the desktop, where the floors are near, keeps five.
Both sizes' tests are in the list of either screen, and a test is skipped on the screen it is not for.
The maps are dealt evenly so that no test is what the fives leave over.
Cut into plain fives, the last test held the last one, two or three maps of the index, and the index ends with the Silvereye's map, which has a third of a floor alone.
With 193 birds that test had 1.10 times what its floor asks, and with any one bird but the Silvereye taken out of the list it was two maps under a floor, with no pixel wrong.
Dealt evenly, no list with one of its birds taken out has a test under a floor, with 392 birds and with 568.
A test of its own gives the land of one map a shade off its colour to see the measure say so; it draws no line to try it, because a map with a border is drawn nowhere.
Another gives an area of a map a stroke that is as clear as glass, to see the look at the map's lines find it: it is asked of the styles alone, with nothing drawn.
In another language of the site the page above the part must speak that language,
the part must say `lang="en"`,
its fixed words must follow a translation that arrives after the part is drawn,
and a title of the bird's own page must stay as it was passed.
On a device that asks for a dark page the part must be as light as the page around it.
A file with a script, a handler or a `javascript:` link planted in it must be refused whole: the page is the page without the part, and nothing ran.
The part must ask for no font file that the same page asks for without it (the page is loaded once with the part's file refused) but the three files of its signs,
and the browser must have drawn every sign of the part with a font of the site's;
the test adds a snowman to a statement to see that look find a font of the device.
With the historical plates chosen and the file of credits held back until the page has shown itself without it,
which it does at its limit,
three seconds after it is opened,
every part of the sheet must begin where it began once the credit is there:
at the widths of each layout in English,
and in every language on a screen 320px wide,
where a credit is narrowest.
Both open every bird that has the part and a plate, read from the part's index and the file of credits, so a plate that is added or held back needs no line there.
The widths are a test a bird,
so a bird more is a test more and no test gets longer;
the languages are a test for a language and every twenty birds of that list,
so a language more or twenty birds more are tests more.
A bird's page is loaded once for its widths, with the file of credits held back, and its window is made each width in turn before the credit and again after it.
The credit arrives at one of the widths,
which is another from bird to bird,
so that every width has birds whose credit arrives there ([open-page.ts](open-page.ts) says what was measured before the test took that road).
Such a test loads the page of one of its birds with the file of credits held back, another bird from language to language, and looks at it before the credit and after it.
The file is fetched once a visit, so the page then goes on to every other bird of the test with the credit there.
Such a page is shown with its credit and must hold no room under it.
It is held to what decides whether anything would have moved had its credit been late: the credit's lines are no taller than the room the loaded page held before its credit came.
On the loaded page the credit's lines end inside that room and the credit's box is exactly as tall as it.
So in another language the arrival itself is watched for one bird of every twenty, where it was watched for every bird until the test was a load a language.
The credit must be inside the room the page held for it, and below 860px that room must be the room the plate's column has from 860px, with the credit no narrower than it is on a screen 320px wide.
A card's page holds back what its sheet holds until its symbols and its fonts are here, and the part's file arrives before that moment or after it.
With the symbols and the fonts held back, the page writes down every frame, and none may draw anything of the part while the page is held back.
With the part's file held back until the page is shown and at rest,
every element drawn before must be where it was and as wide once the part is there;
only the sheet,
its container "Bird",
and under 860px the plate with its credit,
may be taller,
and the browser may report no layout shift inside the page.
Every text of the part,
and of every box behind a small "i",
must reach the line the page's own text is held to (4.5 to 1 against its ground, 3 to 1 for large type; `contrast.ts`),
and none may stand on a picture.
That is a test for each of the three birds,
as the reader's text at 20px is:
one test for the three took 22 to 29 s on a busy machine at four workers (10 and 11 Dec 2026),
which is too near the half minute a test may take there.
For paper every picture and the lands must be asked for when the browser says that the page is about to be printed,
and in `print` media the page must be let go of its scroller,
so that a printer has all of it.
And a bird without the part must have no element of it and ask for nothing of it.
That test runs where a build has a card without the part, and is not run, saying so, where it has none: the site's own data has none while every card has its page.
Run this file by itself in a tree: a second run of Playwright in the same folder empties `test-results` under the first, which then fails on a trace it cannot find.
A bird can have a map of recorded sightings too, in one frame with its range map, and such a page opens with the sightings.
The tests of this file are about the part as it was passed,
so `open()`,
`openFromList()` and the two tests that go on to a bird inside an open page turn the frame to the range map first (`rangeFirst()`):
by the frame's own chip,
pressed where it stands and not brought into the window,
because a test that has just opened a page has it at its top,
where nothing of the part has come near.
It names no bird: a bird without sightings has no frame, and nothing is pressed.
A locator that means the range map says `svg.rangemap:not(.seenmap)`, because the map of sightings is drawn on the same base and carries both classes.
Most birds that have the part have a map of sightings in the build,
since the downloads of December 2026,
so nearly every test of this file is tried on a bird that has both;
what the tests of the record,
of the passed page and of the part's layout compare on such a bird is said after the frame's own tests,
below.

[map-two-views.spec.ts](map-two-views.spec.ts) is about the frame that a bird's two maps share:
the map of recorded sightings and the range map (see [scripts/bird-side/sightings](../scripts/bird-side/sightings/README.md)).
What the frame does has to be held on birds whose hexagons a test knows, whatever a download gives, and the way into the repository refuses made-up counts.
So the tests answer the page's requests for the sightings' files themselves ([made-up-sightings.ts](made-up-sightings.ts)),
with files that `scripts/bird-side/sightings/made_up_site.py` makes when a test first asks,
once for each worker,
into a folder of temporary files outside the repository and outside every build (the program refuses any other place, and a folder that holds files it did not write).
**`serveMadeUp()` is the one door, and it lays the words "Made-up counts, not data" over every such map**, as a style of the tests' own.
The tool's own band is a rectangle and a line of text inside the picture,
which the site's lists do not hold,
so the files have the piece without it;
the words stay in the piece's heading and in its picture's description.
A test that draws a made-up map without `serveMadeUp()` has a map without the words, and `withoutBand()` is the look that says so; one test tries that look on a map whose band it takes away.
Most birds of the build have a map of their own since the downloads of December 2026, the file's birds among them.
So a test that holds a page of made-up maps against the page without sightings opens that page with the request for the list answered by an empty list (`openWithoutSightings()`),
for that one load:
the build's own page of such a bird has the bird's real map.
The made-up birds are eight:
four with both maps (the Acorn Woodpecker, the Red Crossbill, the Sri Lanka Frogmouth and Swainson's Hawk),
the Trumpeter Swan with exactly eight hexagons and the Red Junglefowl with seven,
which is the one number from both sides,
the Wrybill with the range map alone,
and the American Robin,
for a card without the part "The bird",
with the sightings alone.
The part has come to the Robin's page since,
so every test that opens that card with the made-up maps shows the site without the Robin's entry in its list of the cards that have the part:
`withoutItsPart()` answers the request for the site's script with the script as the build made it but for that entry,
and a test fails where the entry is not found exactly once for a page that is loaded.
Those are the test of a card without the part and the three that also look at that card's frame: the lines of its map, the two narrow widths, and the band over a made-up map.
Each holds the frame to standing alone, with no chip, no arrow and no part around it.
What is held:
that a bird of eight hexagons has both views with the sightings first and one of seven or three has no chip,
no arrow and no second map,
and asks for the list alone;
that the part of a bird with the range map alone is the same markup with the made-up files served and without;
that one frame stands in the Range section right after its heading,
that the chips say which view is on,
that every control is 42px high or more,
that the map of either view stands at one place and the chips stay where they were pressed,
that a switch makes the Range section as tall as the view that is on and moves what stands under it by that much and nothing else,
that every small "i" of the range view is there and opens its box,
and that the page is the same again after a switch there and back;
that the page is the one box that scrolls,
on a bird with both maps and on one with the map alone,
as the page opens,
at the frame,
in either view and at the page's end:
no box of the dialog around the page may hold more than it shows,
which it did while the frame's line for a screen reader was laid out against the dialog,
and the look has to name the dialog when the frame is made a box like any other;
that the range view's markup is the bird's file's and the part around the frame the part of a page without sightings;
the arrows at 1440,
1280,
1000 and 761px,
on a bird whose page has a plate and on one whose page has none,
because a page with a plate has a column for it above the part from 860px (the arrows inside the sheet, beside the views and not over them, going round);
an arrow at the middle of the lower of the bird's two maps in either view,
at 1440,
1000,
928 and 761px,
for every bird with both maps (two whose maps are square, two whose maps are twice as wide as high, and the Trumpeter Swan, whose two maps have two shapes);
which face draws the arrows' signs and the chips' words;
on a phone no arrow,
a finger that goes sideways turning the frame and one that goes up or down scrolling the page (the touches are the browser's own, sent through its debugging interface);
the keyboard through the chips,
the arrows and the range view's controls,
and the line a screen reader is told;
a box of the range view that is opened from the keyboard and still open when a key on a chip turns the frame,
which is closed with its view,
so that one Escape leaves the card;
where the keyboard goes when a finger or an arrow turns the frame away from the view that had it;
the page of a bird without the part;
a first visit at 1280x800,
1000x800 and 390x844 (every control of the frame takes a press at its middle, and no cookie is written);
that a switch writes no cookie,
stores nothing,
changes nothing in the address and makes no request,
and that the next bird opens with its own first view;
that the lands are in the page once,
that no id stands twice with either view on,
and that the lands a range map fills have their colours after a switch there and back;
that no element of a map of sightings has a stroke but the coast's,
for six birds,
and that the look finds a land that is given one;
that nothing in the frame or under it moves when the lands arrive late,
in either view,
and when a plate's credit does;
that the part is first drawn with its frame,
and without it once the sightings have not answered in the page's three seconds;
that a bird opened later in a visit is waited for as the first is,
with its three seconds counted from when its own file was asked for;
a list or a file that fails,
after which the page is the page without sightings and the next page asks again;
a piece with a script,
a handler,
a link,
the tool's band,
an id of the part,
or something that is no piece of a page,
each of which is refused whole with a line in the console that the test expects;
no sideways scroll at 390 and 320px,
for six birds,
in either view;
both chips whole and of a finger's size in every language of the site;
the frame's colours on a device that asks for a dark page,
which are the light ones;
the slide of the view that comes in,
and none with less motion asked for;
print media,
where the view that is on is drawn with its lands and without chips and arrows;
and on the build as it is,
for birds the list does not name,
no frame,
and at the list no request for anything of the sightings.
Those birds are the file's own where the list does not name them,
and,
because it names them all today,
the first card with the part "The bird" that the list does not name and the first without the part,
where there is such a card.
The file takes its `test` from `fixtures.ts`, so an uncaught error, a console error, a failed request or a request to another host fails a test of it like any other.

**The tests of other files that spoke of a page as it was without a map say what is so with one.**
Since the downloads of December 2026 most birds have a map of recorded sightings, and the pages those files open have it.
Each was changed where it stands, and as little as makes it true.
In `bird-side.spec.ts`,
the test of every bird's page against its record reads the words of the range map (`svg.rangemap:not(.seenmap) > title`) and counts the range maps,
because the map of sightings is drawn on the same base and its words are no text of the part's record (the tool's check holds them to their own);
`layoutFaults()` holds an arrow of the frame and its sign to the container "Bird" itself,
because from 761px the arrows stand in the room the container keeps at its sides,
and does not take the frame's line for a screen reader,
which is drawn in one pixel,
for a text that is cut;
the comparisons with the passed page,
element for element,
open their pages for a visitor to a site whose list of sightings names no bird (`withoutSightings()`),
because a passed page has no frame,
and `sightings-maps.spec.ts` holds what a frame changes around the range map,
which is nothing;
the test of the first visit's presses leaves an arrow that is not drawn out of the part's controls,
because a narrow screen has none;
the test of the part's fonts counts what the part asks for from a page that has neither the part nor a map,
so that the frame's faces are counted with the part;
and the test of a bird without the part takes a bird that has no map either,
or,
where every bird without the part has a map,
the first bird without the part on a site whose list of sightings names no bird (`withoutSightings()`),
because a bird with a map and no part ends its page with the map,
in the part's element,
and asks for the part's style sheet and the lands.
In `fan-art-section.spec.ts` a page goes on after the fan art when the bird has the part or a map (`goesOn()`),
and the three tests that compare every element of a page that ends with the fan art open it without sightings (`withoutSightings()`):
the map's lands arrive when it comes near,
and a picture of the fan art that comes late pushes the map down,
as it pushes down whatever stands under the part.
In `display-and-plate.spec.ts` the page that ends with its plate (`ENDS_WITH_ITS_PLATE`) is the page of a card with a plate, without the part and without a map.
Where no card is such a card, the test takes the first card with a plate and without the part (`WITH_ITS_MAP_ALONE`) and answers its page with a list of sightings that names no bird.
Where every card with a plate has the part, it takes the first card with a plate (`SHOWN_WITHOUT_ITS_PART`), shows its page as the page of a card without the part is shown and answers it such a list.
In `bird-page-forms.spec.ts` the page of a bird without the part goes on after its fan art and its plate with the map where the bird has one (`hasMap()`),
and the test of what the block asks for leaves the part's style sheet and the lands to such a bird's map.
In `map-two-views.spec.ts` the page that a page of made-up maps is held against is opened without sightings, and the test of a bird the list does not name takes such birds from the lists.
In `every-card.spec.ts` a page is looked at with its map:
on a card the list of sightings names,
the test waits for the map,
as it waits for the part about the bird,
and a shape in a map is held to the map and not to the sheet,
because a map is a drawing that cuts what reaches out of its box and its lands are the whole world's (the map itself is held to the sheet like every other box,
and a drawing that cuts nothing has every shape held).
Without that the lands of a map that had come near the screen were named as reaching past the sheet, on the pages that are short enough for it.
In `count-usage.spec.ts` the test of the part's sections presses,
in each section,
the first small "i" that the page shows:
the frame of a bird's two maps opens with the sightings,
and the small "i" of the range map,
which are the first of the Range section,
are not drawn until the frame is turned.
That test does not turn the frame, because a turn is told to the count; `count-controls.spec.ts` holds a turn, with a map of its own making.
In `bird-texts.spec.ts` the test of the two readers reads every marked text of a bird's page but for the frame's view of sightings.
That view is a piece of its own, whose marked words are the site's fixed words, and no builder of a bird's texts reads it; the range view is the part's own and is read whichever view is on.
**A test that needs a page without a map answers the request for the list of sightings with an empty list**, for the loads it needs it for, and says so where it does.
**A test that goes by the part's list to know how a page ends has to go by the list of sightings too.**

[sightings-maps.spec.ts](sightings-maps.spec.ts) is about the maps of recorded sightings that were taken in: the build as it is, with nothing answered in its place.
It chooses its birds by rule from the build's own lists,
of the bird and hummingbird cards in the order of their scientific names,
so that another download changes the birds and no line of the file:
the first and the last bird that have a map and the part "The bird",
the first and the last that have a map and no part,
the first with the part and no map,
the first with neither,
every card whose records are filed under a name that the table of names joins for one region alone,
and every card that has a map while its own name waits for a person's yes in that table (its map is drawn from another name of its bird).
A kind the lists have no bird of has no test, and the last test notes which kinds there are and which birds.
A build that has a bird with a map and no part has that kind's tests: the site's own data has no such bird while every card has its page.
For a bird with both maps it first opens the page without sightings (the list answered by an empty one, for that load) and then the build's own:
the frame must stand in the Range section right after the heading,
with the sightings on and the range map nowhere;
the view of sightings must be the markup of the file the build serves for the bird,
read by the browser as the page reads it,
and the range view the markup the range map had on the page without sightings;
the part with the frame taken out and the range view put back must be that page's part,
to the letter;
after a press on "Range (books)" every element around the frame must be as wide,
and as far from the part's left edge,
as on the page without sightings,
and the range view as large as the range map was alone;
a press on "Sightings" must bring the first state back.
The lands of the world must be in the map that is shown and in no other.
The credit must be text with no link in it, name each download in the words GBIF asks for, with its licence, and end with the sentence that the site uses the counts for no commercial purpose.
In either view, and on a bird with the map alone, the page must be the one box that scrolls: no box of the dialog around it may hold more than it shows.
The page must ask for the list and the bird's file once each and for nothing of another host.
A bird without the part must end with the map alone, under the heading "Sightings", with no chip, no arrow and no range map, and ask of the part for its style sheet and the lands only.
A bird whose sightings give no map must have the part of the page without sightings, to the letter, and ask for the list alone.
A card with neither must have the sheet it had, read down to its end, and ask for the same files (each counted once: a browser can ask for a font twice when two texts want it at one moment).
The legend's line of a name that is joined for a region ("records filed under T. guttata, Australia only") must stand on that card's map, whole inside the window, and on no other bird's.
On one machine the file took 35 s with four workers, both screens, with four cards whose name is joined for a region.

[bird-texts.spec.ts](bird-texts.spec.ts) is about the part "The bird" in a language that has its texts (see "The part's texts in a language" in [CLAUDE.md](../CLAUDE.md)).
No language of the build has such texts: a language gets them with a pages memory, and the repository has none.
So the language of these tests is made up ([made-up-bird-texts.ts](made-up-bird-texts.ts)).
Its lines are written when a test first asks,
one for each text of three birds' pages as the repository's own builder lists them (`scripts/i18n/pages.mjs --texts`);
the two builders,
run as the commands they are on a folder of temporary files,
make its language file and a file for each bird;
and a test answers the requests for German's files with those.
A made-up text is its English text with made-up words among its words,
about a third longer,
as a translation is,
with letters of three alphabets:
Latin letters with marks,
Cyrillic letters with the ones Ukrainian adds,
and Greek.
What stands in a tag stays in its tag.
A place of the map is a line by people, and every other line a machine's.
The three birds are the three that `bird-side.spec.ts` takes for the others: a long page, a page with a plate and a short one.
On the first two the citations have no line, so those parts show both languages and the mark's box says so; the third has a line for every text.
A worker makes the language once, when its first test asks, in two or three seconds (the builder reads every bird's page), and needs Node and nothing else for it.
**No test is a test a language**: a language more adds no test here.
The tests of the texts read every marked text of the part the way a line of a pages memory has it,
with the English texts in place and with the language's,
and hold each to the bird's file:
a text the file has is shown as its translation and says the language,
and every other text is the passed one and says nothing.
A text that the page sets between quotation marks has no line, because the builder gives it none, and the test of the three birds holds every statement between quotation marks to saying no language.
**The site's reader of a part and the builder's are held to each other on every bird that has the part.**
The builder reads a text in a part's markup and the site in the part's elements,
and where the two find another text,
the site looks a translation up under another English and the text stays English without a word.
So the builder says which marked texts its reader finds on a bird's page and which of them can have a line (`scripts/i18n/pages.mjs --marked`),
the made-up language of such a test has a line for each of those,
and the page has to show exactly those texts in the language and every other marked text as the part has it.
Those tests take fourteen birds each, in the order of the part's list, and run on the desktop alone: the two readers read a part the same on every screen.
A test loads its first bird's page and reaches the others inside the open page ([open-page.ts](open-page.ts)),
and ends with its first bird once more,
reached that way,
so that every run reads some birds on both roads.
Before the tests took that road, every bird was read once with a load for each and once inside the open page, and no text differed (11 Dec 2026).
With a load for every bird a test took 31 to 39 s, and on the road it takes 15 to 20 s, on four workers on a busy machine; with twenty-eight birds a test it took 28 to 33 s, so fourteen it is.
The two builders' runs are about four of those seconds: each reads every bird's page.
They stand together in the list, so in the workflow one shard or two hold them all: a little over seven minutes of tests on that machine, which no run of the workflow has timed.
The test of the letters asks the browser which face drew each letter of the made-up words, in a statement and in a heading (`CSS.getPlatformFontsForNode`, as the part's own test of its fonts does).
`READY_ALPHABETS` in `made-up-bird-texts.ts` is the list of the alphabets that the site's own faces draw in both places,
and the test fails where the list says more than the browser and where it says less.
The three alphabets of the made-up texts are all on it,
so the test sets two words in Armenian letters beside them (`NO_FACE`),
which no face of the site has:
its look has to find them as letters that a font of the device draws.
The last test draws,
on one page,
every character that any bird's English part sets in the headings' faces,
read from the repository's files with the selectors of the part's own style sheet,
and fails when the file of the headings' second face is asked for:
an English part asks for the fonts it asked for before that face joined the list,
and a page a bird would be hundreds of loads.
The whole file took 178 s on four workers on a busy machine on 11 Dec 2026, of which the tests of the two readers were about two minutes, and its longest other test 11 s.
**With the first pages memory of a language of the build**,
the tests of other files that open a bird's page in that language speak of a part that is English there,
and none of them was tried against a part that is not:
the part about the bird in German (`english-in-parts.spec.ts`),
the late credit of a plate in every other language (`bird-side.spec.ts`),
and the cards with the longest strings of each language (`every-card.spec.ts`).
The German test of `bird-side.spec.ts` is not one of them: it answers German's file without the list of the birds whose part has texts, so it goes on holding a language that has none.
[part-layout.ts](part-layout.ts) is the look for things of the part that reach past their box, which `bird-side.spec.ts` and this file share.

[part-proposals.spec.ts](part-proposals.spec.ts) is about a part of "The bird" that is not written:
a page of the build can show such a part as its heading and one fixed line,
and the site's frame puts the link "Propose this part" under the line,
to the form that corrects a page.
The spec finds its pages by the files of the build under test: the pages that mark a section `data-unwritten`, one with one such part, the one with the most, and one whose parts all stand.
**While no page of the build shows such a part, the tests of such pages are skipped and say so.**
Its tests:
the link after the page's line,
inside the part's section,
with the form's address read letter for letter,
its name for a screen reader and a finger's height;
every such page,
five pages a test,
so that a batch adds tests and no test grows;
no link on a page whose parts all stand;
the keyboard,
which reaches the link in the order of the page,
shows where it is,
and presses it with Enter;
a first visit at 1280x800,
1000x800 and 390x844,
where each link takes a press at its middle and just inside each end and no cookie is written;
under the published name with the stand-in counter,
that a press on the link tells the count the one name of a page's ways to a form and after it the correcting form,
once however often it is pressed,
with nothing of the form's address or of the bird in any request,
and that a source of the same part pressed after it is told as a source;
a German that has the link's row and one that has not,
with the same address;
the page on paper,
which keeps its line and has no link;
and a made-up part,
answered in a bird's file,
with a link in each of two sections that are not written and none in one that names another form.
No test follows the link: the form's address is read and never opened.
`bird-side.spec.ts` lays the site's part beside the passed page element for element,
and the link's line is the one thing the frame adds inside a part:
that test takes the line out before it measures (`sideBySide`).

[bird-art.spec.ts](bird-art.spec.ts) is not about the site:
it runs the maintainer's tool for bird pictures that players send,
`scripts/bird-art/bird-art.mjs`,
which decodes and encodes with this browser and draws its preview on the card of the build under test.
Every picture is a plain shape the test draws on a canvas when it runs,
saved as PNG or JPEG in a temporary folder together with a copy of the card data;
the commands write there and never into the repository.
The shapes are on a white,
a transparent and a gradient ground,
reach into the part of the picture a card prints over,
are too small or the wrong shape,
lie on their side as a phone stores a photograph (with the camera's note to turn it),
are a JPEG named `.png` or a broken file,
are sent a second time after a resize and a re-save,
carry metadata that must not reach the stored file,
and come with a hostile name and link.
One test makes the text of three issues from the form's own file (`.github/ISSUE_TEMPLATE/bird-art.yml`):
a complete one is reviewed,
also when it is written with the typographic apostrophe,
and one with a box left open and one changed by hand are refused in a sentence,
before the picture is opened.
One test starts a server on the same machine and has the tool's browser ask it for something: the request must be refused, the server must hear nothing, and the tool must end with an error.
One looks at the tool's browser among the machine's processes:
where Chromium's sandbox starts it must run in it,
and where it does not the command must say so before the browser has the file,
for a file its decoder cannot read as well.
One is about the build and not the tool: the pack's folder must reach the build without its `.gitkeep`, and the credit file must be there.
A last test, at both window sizes, measures what a card prints over its bird picture and holds the tool's numbers (`scripts/bird-art/card-window.mjs`) to the build.

[new-version.spec.ts](new-version.spec.ts) is about a visitor whose browser has the site and a new version that is published meanwhile.
The service worker answers every load from its own store, so such a visitor used to be shown the old page again after a refresh.
The app asks the worker for a new version by itself now,
and when the worker has one ready the page loads itself anew:
once for a version,
at its own address,
at once,
whatever the visitor is doing,
with no sign and no press.
The stories let the worker register, and each has a host of its own, which [two-versions.ts](two-versions.ts) gives it.
`nextVersion` makes a second version of the suite's one build,
without a second build:
every script of the page under a new name,
with the changes a story asks for (another stamp in the foot and one changed line),
every page that names those scripts,
and the worker's manifest made anew.
`versionsHost` serves the build under `/wingsearch/` as GitHub Pages is known to answer (`Cache-Control: max-age=600`, an `ETag`, `Last-Modified`, 304 to a conditional request),
and serves the second version from the moment a story says `publish`.
It writes down every request, can hold an answer back (`hold`), can answer a path with a file of the story's own (`answerWith`) and can stop answering (`down`).
The site is shown under a name that is not local to the worker, `wingsearch.localhost`, where the worker waits before it fetches its lists as it does on the published host.
**Every story counts the loads of its page**, by the visitor, by the test and by the page itself, and says how many there have to be: a page that loads itself anew a second time fails its story.
A is the visitor who opens the site anew after a new version was published,
and the one who refreshes once:
the page shows the old version,
the app asks,
and the page has loaded itself anew and shows the new stamp in its foot,
with no press.
B is the tab that is left open:
nothing is asked before the asking's time,
which the story moves the page's clock past,
and after it the page has loaded itself anew once;
a tab that comes back to the front asks at most once a minute;
and every open tab takes the version when one of them has asked.
A real browser lets no test hide a tab,
so the browser's word that the tab is in front again is sent to the page by hand,
and a tab that says it is hidden is one whose word for it the story stands in for.
C is what stands after the load:
a search text with three filters 6,000 px down the list (the same address, the same number of cards drawn, the first card in view within 4px of where it stood),
with the tab's note as it was written before the load (every write to the tab's storage is written down through a function the story hands the page),
which holds how far down the page stood,
how many cards were drawn and a short number made of the address,
and neither the address nor a word of it,
a card's page 700px down (the same card and the same place),
and Birdle with two guesses (the same day and the same guesses).
D is that there is no loop.
On a host whose manifest is another at every request the page loads itself anew once and no second time within five minutes, while the host is looked at again and the tab comes to the front.
The story moves the page's clock past those minutes: the page then loads itself anew once more at its next asking, and not again in the minutes after that.
So such a host is pinned as it is: one load of the page's own in five minutes for as long as the tab asks.
A version that the load did not bring, and a version that is said again, load nothing; for those the worker's word is said to the page by hand, as the worker says it.
A third version that is published within five minutes of a load of the page's own waits for the visitor's refresh, which is pinned as the price of what holds that host.
A worker that cannot recover is made by taking out of its store every script that the page fetches only when it is needed,
the puzzle's among them,
and publishing a version that no longer has them:
one load by itself,
a second without the worker,
which the story reads from the load's own timing,
and never a third.
E is the visitor in the middle of typing:
the page loads itself anew all the same,
and after it every letter that was typed before it stands in the search field and in the address,
and the field has the keyboard again with the caret after the letters.
The tab's note as it was written before the load says that the field had the keyboard and holds none of the letters.
A letter that is typed while the page is away is lost, and no story types one then.
Letters that an input method is still putting together are set through the browser's debugging interface; the form has not heard of them, and they are in the address before the load.
F is a visit without a connection, before a new version was taken and after: the list opens, no file of the worker's own lists fails, and nothing loads by itself.
G is the stamp:
the last line of the foot,
the build's own minute,
one line in a window 320px wide;
a first visit,
which is one load and keeps nothing in the tab;
and the worker blocked,
where the page asks for no manifest and loads nothing.
Those two count the documents the page asks for beside its loads:
a page that loads itself anew while its first document is still being read never says that that document is ready,
so a load of that kind is seen only by the document it asks for.
It runs on both screens and takes about two minutes on four workers.
**A test that lets the worker register sees one request for the worker's manifest after a page's start where a worker controls the page.**
The page loads itself anew only where the host has another build than the worker, which with the suite's one build is never.

Set `E2E_PORT` to serve on another port (default 4173) and `E2E_SITE` to test another build.

### After a press a test waits, and a late page finds the test that does not

**After a press, a key or a text typed into a field, a test waits for what that step changes.
It does not read the page once.**
The page draws what a press changed in its next pass, some milliseconds after the click's handler has run (CLAUDE.md, "Tests", has what was measured).
A read that comes between the two sees the page as it was.
Whether it does goes by the machine: such a test is green for weeks and red on a day the read is fast.

**What reads once.**
`textContent()`,
`innerText()`,
`getAttribute()`,
`inputValue()`,
`count()`,
`all()`,
`allTextContents()`,
`isVisible()`,
`boundingBox()`,
`evaluate()`,
`evaluateAll()`,
`page.url()` and `page.title()` each read the page once,
and so does every helper of a spec file that is built of them.
**What waits.**
An assertion on a locator or on the page (`await expect(locator).toHaveText(…)`, `toHaveCount`, `toBeVisible`, `toBeFocused`, `toHaveURL`),
`expect.poll(() => read())`,
`expect(async () => { … }).toPass()` and `page.waitForFunction`.
Where a helper reads several things at once, `await expect.poll(() => helper(page)).toEqual(…)` holds them together as the single read did.

**A wait helps only if the step has to be drawn for the wait to come true.**
Waits that held nothing, each with a single read, a key or a press behind it:

- **A wait for the address.**
  The address is written inside the click, and the list that goes with it is drawn in the next pass.
  `settled()` of `view-address.spec.ts` therefore waits two frames in the page after the address.
- **A wait for a box that the click itself shows or puts away.**
  A note's box and the language picker's panel are shown and hidden inside the click; the tint of the texts a note names and the rows of the panel are drawn in the next pass.
- **A wait that was true before the step.**
  A list of one tile after a search, where the search before it found one tile too: `find()` of `plates.spec.ts` waits for the tile to say the bird's scientific name.
- **A wait for a card's name.**
  A card's page is in the document before it is shown: it is held back until it is whole, and its dialog grows to its size for a moment.
  A text as it is drawn (`innerText`), a place, a tap and a print come after `.card-page.arriving` is gone, or are polled.
- **A wait for no page to be held back, before the page is drawn.**
  A card's page is in the document,
  with its sheet in sight,
  before it is drawn,
  and until the pass that draws it nothing marks it as held back:
  `.card-page.arriving` and `.rail.links-pending` each count none at once.
  The address is written before that pass as well.
  `drawsCard(page, id)` of `fixtures.ts` waits for the pass that draws the card, whose picture is named by the card's id, and the wait for no page to be held back comes after it.
- **A wait for the page's language.**
  `<html lang>` is written when a language's file arrives,
  and the page is drawn in that language in its next pass:
  its words,
  the marks on what is still English,
  a card's page,
  and a request that the language brings.
  After that wait a test waits for a text of the language or for the mark, and where it holds that nothing was added, for the pass itself (two frames in the page).
- **A wait for the network to rest, after a scroll.**
  `waitForLoadState('networkidle')` is over at once on a page whose network has rested once since it was loaded.
  A scroll can bring cards of the list near the window,
  and such a card asks for its bird's picture in the page's next pass:
  a count of the requests that begins after that wait can begin before the picture is asked for,
  and the picture is then counted as something a later press asked for.
  `translated-rulings.spec.ts` waits until every card of the list near the window is painted, and a frame more, before it counts.

**A key and a press wait as a read does.**
The suggestions of the bonus cards field hear a key only once they are drawn: an Escape or a Tab that comes sooner leaves them open behind the keyboard.
Enter chooses a suggestion only once it is marked, which is a moment after it is drawn.
The cross that clears a field is drawn in the pass after a text was typed into the field: a Tab that comes sooner goes past where the cross will stand.
Escape leaves a card only once the card is in the page: straight after the Enter that opens it nothing hears the key, and a wait for no card is true before the card has come.
The layer behind an open list takes a press only once it is shown, a frame after the list.
The suggestions of the bonus cards field stand at the top of the window until they are at their place under the field,
which is some passes after the keyboard has come to the field:
on a phone that is over the field,
and a picture of the field waits for them as a key does.
The rows of the language picker follow what is typed into its search field in the next pass: a count of them, and a Tab through them, wait for "Your languages" to be gone.
So a test waits for the field's `aria-expanded`,
for `mat-option.mat-mdc-option-active`,
for the cross,
for the card's dialog,
or for `.cdk-overlay-backdrop-showing` to be in sight,
before the key or the press.
And an assertion that takes one element (`toHaveText('…')`) ends the test in the moment two elements fit its locator,
as two dialogs do while one card goes and the next comes:
handed a list (`toHaveText(['…'])`) it waits for exactly that one.

**What may be read once.**
What is changed inside the event itself:
by the browser (a `<details>` that opens, the focus after Tab, a selection, `:focus-visible`),
by a listener that writes to the page itself (the frame of the two maps),
or by a handler that calls something at once (`window.open` for a form).
And what the step does not change at all.

**A press that must change nothing.**
A wait cannot show that something stayed as it was: an assertion that is true before the press is true at once.
Such a test first waits for something else that the same press changes, and reads what must not have changed after that: what one pass draws is there together.
Where the press draws nothing that a test can wait for,
the test waits for the pass itself,
by two frames in the page (`requestAnimationFrame` twice, which the pass comes before),
and says so beside the read.

**A late page finds such a test, with far less luck than the page as built.**

```bash
E2E_LATE_MS=100 npx playwright test e2e/<file>.spec.ts --trace=off --repeat-each=8
```

With `E2E_LATE_MS` set,
every page the tests open runs each timer and each frame's callback that many milliseconds later than it was asked for ([late-page.ts](late-page.ts) says exactly what is late and what is not).
The pass that draws a step then comes that much later than the step, and a test that waits for it is as green as on the page as built.
`--trace=off` brings the reads forward once more: a recorded trace takes a picture of the page around every step.
The suite and the workflow never set the variable, and without it no page is touched.
`late-page.spec.ts` holds the tool.
All of its tests but one run with the suite: that one holds a run with the variable set to being a late one, and runs only in such a run.
A browser that a test starts itself (`chromium.launch`, once in `bird-side.spec.ts` and once in `bird-art.spec.ts`) is not late,
and neither is a test that takes its `test` from elsewhere than `fixtures.ts`.

**What a late run finds every time, and what only often.**
Counted on 11 Dec 2026 on one busy machine, on `master`'s tests as they were before they waited, with `--trace=off`:

- **A read that is sent straight after a press: every time.**
  The read after "Hide the English text" was red in each of 48 runs on a page 100 ms late and in each of 16 on a page 300 ms late.
  On the page as built it was red in none of 100 runs with the trace recorded and in 91 of 100 without.
- **A key or a press that comes too early, and a read behind a wait that holds nothing: often, and not every time.**
  Six such tests, run eight times each on both screens, were red in 41 of 128 runs on a page 100 ms late and in 91 of 128 on a page 300 ms late.
  The Escape straight after the Enter that opens a card was early in 10 of 16 runs at 100 ms and in 12 of 16 at 300 ms;
  the keys in the list of expansions in 13 of 32 and in 32 of 32;
  the press beside a list that a pointer opened in 16 of 32 both times;
  and the reads behind a wait for the address,
  in three tests,
  in 2 of 48 and in 31 of 48.
  One of those three was red in none of its 32 runs, and had been red once in the suite's run.
  Why such a test is not early every time was not measured.

So **one green run on a late page does not clear a test.**
**Run a new test there several times before it is handed over** (`--repeat-each=8`),
its keys and its presses on a later page as well (`E2E_LATE_MS=300`),
and read each test that is red there and green on the page as built.
**The whole suite was run on a late page twice** (11 Dec 2026).
Once on a page 100 ms late, on `master` before any of its tests waited: every test that was red there and green on the page as built was read, and the ones that did not wait were mended.
Once more with those mends,
on a page 300 ms late,
with `--timeout=120000`,
on another machine:
that run found tests that the first had not,
keys that came before the bonus cards' suggestions or before the marked one,
and reads behind a wait for no page to be held back,
behind a wait for the page's language and behind a wait for the network to rest.
Those wait now too.
**Each run is a sample**: a test whose key, press or read is early only now and then can have been green in both.

Some kinds of test are red on a late page without being wrong:

- **A test that counts frames or waits for frames of its own.**
  Its frames are late too:
  `daily-reveal.spec.ts` counts the frames in which the reveal is on the page and finds three where it asks for more,
  and `ruling-note.spec.ts` waits two frames after each of 160 keys and runs out of its 30 s.
  On a page 300 ms late `filters-in-one-step.spec.ts`,
  `card-page-sign.spec.ts` and one test of `bird-page-forms.spec.ts` do not see the frames they count within their time,
  and the tests of `bird-side.spec.ts`,
  which wait two frames in the page many times,
  run out of their 60 s,
  as some of `plates.spec.ts` and `plate-large.spec.ts` run out of theirs.
- **A test that holds a time of the page.**
  On a page 300 ms late no load is shown within the half second that `card-page-sign.spec.ts` asks for,
  and a later page of a visit is held a little over the second and a half that `fan-art-section.spec.ts` allows it.
- **Presses in a row with a locator's `click()`.**
  A count of the search row works out its next state from the state it was last handed,
  which the pass brings up to date:
  a press that comes before the pass of the press before it is worked out from the state before that press (`readable-text.spec.ts`).
  A locator's `click()` waits two frames for its target to stand still, which the page as built draws within; a page that is 100 ms late does not.
- **An event that the test sends by hand.**
  `view-address.spec.ts` sends a page a `pageshow` and waits for the address to hold the rules question again,
  which the site puts back in a later task;
  on a late page it was not back within the test's five seconds.
  What keeps it away that long was not found, and the test is skipped while the site has no rules question page.
- **A file that a late page asks for a second time.**
  On a page 300 ms late the drawing of a bird's page was asked for twice where `fan-art-section.spec.ts` holds it to once:
  the served page asks for it,
  the app's part draws what the browser then holds,
  and the tests' browser keeps no file from one request to the next.
  Whether the late part came after the browser had let go of the picture was not measured.

A late page does not turn a test red that holds a press to changing nothing: such a read is as green early as late.
Those are found by reading.

### How long a test may take

**No test should take a minute or more in the workflow.**
In the workflow the tests run in shards, each a stretch of the list of tests (next section), and one long test, or a few in a row, make their shard the slowest whatever the number of shards.
In the two runs of 7 Dec 2026 that were read for this, nine tests took from a minute and a half to over 7 minutes each.
Each was a loop inside one test, over cards, languages, widths or birds, with a page loaded for every look.
A look that loads a card's page took 1.6 to 2.8 seconds in those runs, so such a test is at a minute with twenty to forty looks.
There are two ways to keep such a test short, and those nine now go one of them or both:

- **The loop goes around `test()`, not inside it.**
  A test a language, a test a bird, a test for every five birds: a language or a bird more is then a test more, and no test gets longer.
  A list the site ships (the index of the birds that have the part about the bird, the file of the plates' credits) is read from the build when the tests are listed, so the tests follow it.
  Where every test of such a loop has to make the same pass first (the cards with the tallest credits are found in English),
  fewer and longer tests cost less in all;
  cut so that the longest is still well under the minute.
- **The next look is reached inside the open page.**
  [open-page.ts](open-page.ts) goes on to the next card the way Back and Forward do, and makes the window another size.
  On one machine a load took 1 to 1.5 seconds, going on to the next card 0.1 to 0.25 and another size of the window about 0.1 or less.
  That road is only for what was measured to be the same on it as on a loaded page,
  and the helper's head says what was:
  the room held for a plate's credit,
  the credit's height and width and where the parts of the page begin,
  before the credit has come and after it.
  The pictures of the maps were the same too, byte for byte.
  So were the texts of the part about the bird, each with what it says of its language, in a made-up language (`bird-texts.spec.ts`).
  What happens only while a page loads needs a load: the file of credits is fetched once a visit, so a credit arrives late only on a loaded page, and a test of that arrival loads its page.
  Before another test takes the road, measure it for what that test reads: once with a load for every look, once on the road, and compare.

A test that needs more than the 30 s every test has says its own limit with `test.setTimeout`,
by a rule in a comment beside it (so many seconds a load, so many a look),
with what was measured and when,
and stays under half of that limit.
The workflow's machines took 0.75 to 2 times as long over the tests these came from as the busy machine they were measured on,
another figure from test to test and from one run to the other,
so a time measured on a machine of your own is counted twice before it is held to the minute.

**A file's tests on one screen stand in a row in the list, and the files stand in the order of their names.**
So a file of slow tests falls into one shard or into two neighbours,
and so do files whose names sort together:
`plate-large.spec.ts`,
`plates-edited.spec.ts`,
`plates-licence.spec.ts` and `plates.spec.ts`.
A shard runs two tests at a time, so its step takes about half the minutes of its tests when they are alike, and more when a few long ones stand in a row.
A slow test that is new therefore does not go into one of those four files or into `bird-side.spec.ts`, whose tests make the slowest shards already: it gets a file whose name sorts elsewhere.
And a file whose tests on one screen have come to much more than those files' in the workflow is cut in two, under names that do not sort together, or its tests are made to look at less.
Cut in two under names that stand together, the same tests fall into the same shards.

`node scripts/ci/slow-browser-tests.mjs <log>` says where a run stands.
It reads the log of a run of the workflow (`gh run view <run id> --log > run.log`, or a job's log saved from the run's page) and lists each job's tests and their minutes,
every test of a minute or more,
and each file's tests on one screen that came to two minutes or more together.
Run it when a shard has become slow, after a pull request that adds a test with a loop in it, and before the number of shards is changed.

### In CI: shards, side by side

In CI the tests run in a job of their own, `browser-tests`, once the build job has passed, on every pull request and on a run of the workflow that is started by hand.
A push to master runs none of them (below).
The job runs as several copies at the same time,
the shards (the `shard` list of the job in `.github/workflows/ci.yml` says how many:
a hundred and forty for the list of 10 Dec 2026 with 568 birds,
thirty-eight from 8 Dec 2026,
nineteen from 7 Dec 2026 and six before).
Each copy downloads the site the build job built and checked (the `wingsearch-site` artifact) into `dist/wingsearch` and runs its part of the tests on it, served as above:

```bash
npm run test:e2e -- --shard=2/140   # the second of a hundred and forty parts, as the second copy runs it
```

Playwright cuts the list of tests into parts of about the same number of tests, so every test is in exactly one shard; a shard runs its tests two at a time, as the whole suite did.
A red shard does not stop the others, and uploads its report as `playwright-report-shard-<its number>`.
**The browser tests of a change are those of its pull request.**
The job has `if: github.event_name != 'push'`,
so a push to master skips it,
and the deploy job needs the build job,
the job `data-checks` and the job `bird-pages` and no shard:
a red browser test is red in the checks of its pull request,
and nothing runs it again after the merge,
so a pull request that is merged with a red shard,
or before its shards have ended,
is deployed all the same.
A pull request's checks run on its head merged with master,
and the repository squashes,
so the tree that lands is the tree the shards ran on when the pull request is merged on a head that holds master as it then stands.
A push straight to master deploys a tree that no browser test ran on, and so can a pull request that is merged on a head that does not hold master.
Then run the suite on the tree that landed, as above, or start the workflow by hand on master: such a run has the shards, which run beside its deploy and hold nothing (CLAUDE.md, "Deployment").
It keeps the run of a push that lands meanwhile, and that push's deploy, waiting until its last shard has ended (not tried).

To see that the shards together are the whole suite, list the tests of each and compare with the list of all (after a build; the lists are made from it):

```bash
npx playwright test --list | grep ' › ' | sort > all.txt
for i in $(seq 140); do npx playwright test --list --shard=$i/140; done | grep ' › ' | sort > shards.txt
cmp all.txt shards.txt && echo "$(wc -l < all.txt) tests, each in one shard"; rm all.txt shards.txt
```

The parts are about equal in the number of their tests, not in time: the tests of one file on one screen stand together in the list, so a file of slow tests makes its shard the slowest.
On 7 Dec 2026 the slowest of six shards took 18.4 minutes of tests on master and its job 19 min 38 s of the 20 minutes it then had;
with the tests of the next pull request that job was cancelled at the limit.
With each test's time from those two runs laid on the cuts of nineteen shards the slowest took about 10 minutes, and up to 15 where a test added before the slow ones moved the cuts.
Nine tests took a minute or more each in those runs, up to three of them over 6 minutes.
They are tests a language, a bird or a handful of birds now ("How long a test may take" above), and by the same reckoning none takes a minute.
The reckoning is this:
each test's time from one of the two runs,
laid on the list as it is and played two at a time in the list's order;
a test that is newer than the runs takes its time on another machine,
brought to the run's speed by the test it took the place of.
By it the slowest of nineteen shards takes a little over 7 minutes, one or two more 5 and a half to 7, and the rest under 5.
The slowest shards hold the tests of the same three files as before:
the desktop tests of `plate-large.spec.ts`,
about 9 minutes of tests in a row,
those of `plates.spec.ts`,
which stand after them in the list with two short files between,
and those of `bird-side.spec.ts`,
on the desktop and on the phone.
Such a shard gets shorter only when those tests do.
**More shards make the slowest shard shorter quickly up to about twelve, and slowly after that.**
By that reckoning it takes about 13 minutes as six shards, 11 as eight or ten, 8 to 8 and a half as twelve, a little over 7 as nineteen, and 6 and a half to 7 as twenty-four.
So the slowest of twelve shards now takes less than the slowest of nineteen took before those nine tests were cut.
A test added anywhere before the slow ones in the list moves the cuts,
and the slow tests can then fall together another way:
the slowest of nineteen can come to a little over 8 minutes,
and that of twelve to 10.
GitHub's machines differ as well: the same tests took between two thirds and four thirds of the time from one of the two runs to the other.
Every number of that reckoning is of the list with the part about the bird on twenty birds.
The tests of `bird-side.spec.ts` grow with the birds that have the part, none of them long, and the list with them.
No run of the workflow had timed the list with 110 birds or the list with 193 when they were reckoned, so what follows is one machine's times.
With 110 birds the tests of `bird-side.spec.ts` were five and a half times as many as with twenty, and the list was a quarter longer and took a quarter more time in all.
One machine's times of 8 Dec 2026,
laid on both lists and played the same way,
gave the slowest shard 5.6 minutes of tests where the list with twenty birds had 4.4:
a quarter more,
which would be about 9 minutes where the reckoning above has a little over 7.
With 193 birds the list was a fifth longer than with 110 and took a quarter more time in all.
One machine's times of a run of each list on 8 Dec 2026,
each laid on its own list and played the same way,
gave the slowest of nineteen shards 7.8 minutes of tests where the list with 110 birds had 5.1:
half as much again on that machine.
That shard held short tests of `bird-side.spec.ts` and nothing else.
Brought to the workflow's speed by the most its machines were measured to take (twice as long as the machine a test was measured on,
by "How long a test may take" above,
and 1.3 to 1.6 times as long over the tests of the maps and of the late credit,
by the comments above those tests),
it would take about 11 minutes of tests,
where the slowest shard of the list with 110 birds would take about 9.
The workflow's own run of the list with 193 birds was that most:
on 8 Dec 2026 the three slowest of the nineteen jobs took 12 min 14 s,
12 min 6 s and 11 min 22 s,
each with about a minute's set-up in it,
and the fastest 3 min 4 s.
Cut plainly into the other numbers of shards named above,
from six to twenty-four,
the same times made the slowest shard of the list with 193 between 1.1 and 1.6 times as long as that of the list with 110,
as the cuts fell.
Four of the nineteen shards took 5.4 to 7.8 minutes on that machine and no other as much as 4:
the second,
with tests of `bird-side.spec.ts` on the desktop and nothing else,
the twelfth and the thirteenth,
with its tests on the phone and nothing else,
and the eighth,
with the desktop tests of `plate-large.spec.ts` and of `plates.spec.ts`.
A shard that holds only this file's tests is slow by their number and not by a long test, so it gets shorter with more shards, as a shard of the plates' tests does not.
With 392 birds the list is a third longer than with 193.
One machine's times of a run of that list on 8 Dec 2026,
laid on it and played the same way,
made the slowest of nineteen shards 12.5 minutes of tests on that machine,
and about 19 by the most the workflow's machines were measured to take.
So the shards were thirty-eight from then: by the same times the slowest of them took 8.9 minutes of tests on that machine and about 12 and a half by that most, with four more shards over 10 by it.
The list of 9 Dec 2026 was about a tenth longer again, by the tests that other changes brought, and a test added anywhere moves every cut after it.
In that list one of the thirty-eight shards held every test of the maps on the phone and another every test of the maps on the desktop,
where the cuts of the day before had dealt each screen's over two shards.
One machine's times of a run of that list,
played the same way,
made the first of the two the slowest:
12.8 minutes of tests on that machine and about 17 by that most,
with three more shards over 10 by it.
No run of the workflow had timed either list when it was reckoned.
Three of those four held tests of `bird-side.spec.ts` and nothing else,
the tests of the maps on the phone,
the tests of the maps on the desktop and the tests of the late credit in a language on the phone:
short tests that stand together in the list by the hundred.
The fourth held the desktop tests of `plate-large.spec.ts` and of the files beside it in the list.
More shards make a shard of the first kind shorter only as the cuts fall:
by the same times the slowest of forty-four took about 13 and a half minutes by that most,
of forty-eight 15,
of fifty-two 11 and a half,
of sixty 10 and a half and of seventy just under 10.
Those tests standing apart in the list,
a few among the tests a bird,
would do more than more shards:
by the same times the slowest of thirty-eight would then have taken about 13 minutes by that most,
of forty-eight 11 and of sixty 9 and a half.
With 568 birds the list is a sixth longer again.
The tests of `bird-side.spec.ts` on each screen are two fifths more in that list than they had been.
One machine's times of a run of that list on 10 Dec 2026 (four at a time, on a busy machine) come to 464 minutes of tests in all, 98 of them this file's on the desktop and 164 on the phone.
Laid on the runner's own cut into thirty-eight (`npx playwright test --list --shard=k/38 --workers=2`, the workflow's two workers) and played two at a time,
they make the slowest shard 17.9 minutes of tests on that machine and about 25 by that most,
with fourteen more shards over 10 by it.
That shard holds tests of the maps on the phone and nothing else.
Such a test takes 15 to 29 seconds on that machine, 21 in the middle, and 1.3 times as long by that most, and a shard runs two at a time, so such a shard is as long as its tests are many.
Cut plainly into other numbers of shards,
the same times make the slowest of forty-eight about 19 minutes by that most,
of sixty 21,
of seventy-six 17,
of a hundred 13,
of a hundred and twenty 11,
of a hundred and thirty 10,
of a hundred and thirty-six just under 10,
and of a hundred and forty-four 10 again and of a hundred and forty-six 11,
where a shard of `every-card.spec.ts` on the desktop is the slowest.
So the shards are a hundred and forty.
By the runner's own cut the slowest of them takes 7.2 minutes of tests on that machine and 9.4 by that most:
three more shards are over 8 by that most (two more of the maps on the phone, with 8.6 and 8.5, and one of `every-card.spec.ts` on the desktop, with 8.1),
and a hundred are under 3.
No run of the workflow has timed that list.
A shard has about a minute's set-up, so a hundred and forty shards take about a hundred minutes of machines more than thirty-eight did: about 560 minutes by that most where thirty-eight take 450.
With twenty machines at once the last of a hundred and forty would end about 31 minutes after the build job and the last of thirty-eight about 34;
with a machine for each,
about 10 and a half minutes after it and about 26.
On the two runs of the workflow of 11 Dec 2026 that were read, the checks of a pull request and the push that merged it, which still ran the shards, at most 40 jobs were at work at once.
The list of 11 Dec 2026 is about a twentieth longer again,
by a cut of tests of `bird-side.spec.ts` (the maps at the phone's size to a test for every four birds, and the reader's text at 20px and the contrast to a test a bird).
The maps' tests of both sizes are in the list of each screen, where those of the phone's size are skipped on the desktop and those of the desktop's size on the phone.
One machine's times of runs of 10 and 11 Dec 2026 (four at a time, on a busy machine) come to 503 minutes of tests in all, 117 of them this file's on the desktop and 175 on the phone.
Laid on the runner's own cut into a hundred and forty and played two at a time,
they make the slowest shard 6.7 minutes of tests on that machine and 8.7 by that most,
a shard of this file's tests on the phone:
two more shards are over 8 by that most (one more of this file's tests on the phone, with 8.4, and one of `every-card.spec.ts` on the desktop, just over 8),
and sixty-six are under 3.
Cut plainly, the same times make the slowest of thirty-eight about 21 minutes by that most, of a hundred 12, of a hundred and twenty 10 and of a hundred and thirty 9.
No run of the workflow had timed that list when it was reckoned; the two runs of 11 Dec 2026 below ran it.
By those times a hundred and forty shards take about 596 minutes of machines by that most and thirty-eight 487;
with twenty machines at once the last of a hundred and forty would end about 34 minutes after the build job and the last of thirty-eight about 35,
and with a machine for each about 10 minutes after it and about 22.
Two runs of the workflow with a hundred and forty shards were read, both of 11 Dec 2026.
On the checks of a pull request the slowest shard's job took 6 min 33 s,
and the hundred and forty jobs took 422 min 23 s of machines together:
262 min 42 s of them their tests,
and 159 min 41 s everything before and after the tests,
which is 1 min 52 s and 1 min 8 s a job on average.
On the push that merged it, which still ran the shards, the slowest shard's job took 7 min 28 s.
The last shard ended 21 min 38 s after the first job of the pull request's run began, and 21 min 12 s after the push's.
The list of 12 Dec 2026, with 630 birds, is about a twentieth longer again, by the tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
The list of 13 Dec 2026, with 655 birds, is about a fiftieth longer again, nearly all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 665 birds, on the same day, it is less than a hundredth longer again, nearly all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 684 birds, on 14 Dec 2026, it is about a sixty-fifth longer again, nearly all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 689 birds, on the same day, it is less than a four-hundredth longer again, nearly all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 692 birds, on the same day, it is less than an eight-hundredth longer again, all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 711 birds, on 15 Dec 2026, it is about a hundred-and-tenth longer again, nearly all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 713 birds,
on the same day,
it is about a hundred-and-seventieth longer again,
nearly all of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 714 birds, on the same day, it is less than a seventeen-hundredth longer again, all of that tests of `bird-side.spec.ts`: no times were laid on its cut, and no run of the workflow has timed it.
With 721 birds,
on 16 Dec 2026,
it is about a two-hundred-and-sixtieth longer again,
four fifths of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 731 birds,
on the same day,
it is about a two-hundred-and-ninth longer again,
nearly nine tenths of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 733 birds,
on 17 Dec 2026,
it is about a hundred-and-seventieth longer again,
nearly all of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 738 birds,
on the same day,
it is about a four-hundred-and-forty-seventh longer again,
all of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 741 birds,
on 18 Dec 2026,
it is about a seven-hundred-and-sixty-ninth longer again,
all of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 744 birds,
on the same day,
it is about a hundred-and-sixty-third longer again,
nearly all of that tests of `bird-side.spec.ts`:
no times were laid on its cut,
and no run of the workflow has timed it.
With 746 birds,
on the same day,
it is about a twenty-seven-hundred-and-twenty-seventh longer again:
twelve tests more of `bird-side.spec.ts`,
and four fewer each of `credits-gap.spec.ts` and of `sightings-maps.spec.ts`,
which were tests of a bird whose page ended with its map of recorded sightings alone;
no times were laid on its cut,
and no run of the workflow has timed it.
With 747 birds,
on 19 Dec 2026,
it is two tests shorter than on `master` at `17448d9e0`:
two tests more of `bird-side.spec.ts`,
and four fewer of `sightings-maps.spec.ts`,
which were tests of a bird whose page ended with its map of recorded sightings alone;
no times were laid on its cut,
and no run of the workflow has timed it.
The job's limit is for a stuck run and is set well above all of that; the comment above the job has the numbers and says when to add shards.
`test/ci-browser-shards.test.mjs` holds the workflow to the numbers (the shards are 1 to their number with none left out, and they test the build job's build),
to the shards running on every pull request (the job has the one `if` that skips it on a push and no other,
`pull_request` has no filter beneath it,
and no job with an `if` of its own stands before the shards),
and to a red shard staying red:
nothing in the workflow may let a shard pass without running its tests.
It holds the deploy to waiting for the build job, the job `data-checks` and the job `bird-pages`, and for no job that has an `if`, which the job of the shards has.

[pages-server.mjs](pages-server.mjs) is the server:
files under `/wingsearch/` only,
`index.html` for directories,
for a path without a file and without an extension the file of that name with `.html` after it and status 200 (which is how Pages answers `/card/<id>`,
`/rulings` and `/birdle`,
with the pages `tools/card-pages` writes),
and `404.html` with status 404 for any other path without a file,
which still opens the app.
`node e2e/pages-server.mjs dist/wingsearch 4173` serves a build by hand.

### When the tests' own server does not answer

A test can fail with this error.
Where the page could do without the file it is the test's only error:

```
Error: The tests' own server did not answer for http://127.0.0.1:4173/wingsearch/assets/icons/png/wild-glow.webp (route.fetch: socket hang up (ECONNRESET)): the page was told that this request failed, whatever else this test reports may come of that, and "When the tests' own server does not answer" in e2e/README.md says what it means.
```

It means that the tests' own machinery failed, and says nothing against the site.
Some handlers answer a page's request with a file of the build that they ask `pages-server.mjs` for themselves:
the stand-in for the counter does it for every file of the site,
which it shows under the published name (`count-stand-in.ts`),
one test of `count.spec.ts` does the same by itself,
and four specs do it for a file that they change on its way to the page (a language file, the plates' credits, a bird's part).
So does the helper with which some specs bring a list of languages the build does not have, for the site's script (`made-up-languages.ts`).
Every such handler asks through `fromOwnServer` of [own-server.ts](own-server.ts).
Some specs also ask the server from Node without a handler, with `request.get`, `page.request.get` or `context.request.get`.
Those do not go through the helper and need not:
one that is lost fails its test with one error at the line that asks,
`apiRequestContext.get: socket hang up (ECONNRESET)`,
with the address in its call log.
They ask through an agent of the same kind, so the mend below is theirs as well.
When the server does not answer,
the page is told that its request failed,
as a browser is told when a server hangs up,
and the address and the error's words are written down for the test that is running.
The test goes on to its end.
There the guard of every test (`fixtures.ts`) looks for requests to another host first,
as it always did,
then fails the test with that sentence,
and only after that would look at what went wrong in the page:
the request that failed is among that,
and is not reported a second time.
An error of the page that has nothing to do with the lost file is not shown in that run either: it shows in the next run, where the server answers.
"Does not answer" is one of three things:
an error that Node names by a code of the system's (`ECONNRESET` for a connection that was closed or reset, `ECONNREFUSED` for a server that is gone),
no answer in the request's time,
or an answer whose connection ended before the answer was whole,
of which Playwright says `route.fetch: aborted`.
An error of any other kind is thrown on as it always was:
a context that was closed under its handler,
and a mistake in what the handler asked,
which Node names by a code of its own that begins with `ERR_` (an address that is none gives `route.fetch: Invalid URL`).
Where the test needed the file, the test's own failure is reported first, and the sentence after it says what that failure may have come of.
**Only a test that has the guard is failed in this way.**
The guard says which test it watches, from before the test's own code runs to its look at the test's end, and only for such a test does the helper write a failed request down.
Under the plain `test` of `@playwright/test` (which `own-server.spec.ts` and `visual-diff.spec.ts` have),
in a `beforeAll`,
which runs before the guard begins,
and once the guard has looked,
the helper throws the error on:
nothing would read what it wrote down,
and a test that lost a file would pass.
Such a test fails as it did before there was a helper, with `route.fetch: socket hang up (ECONNRESET)` and the address in its call log, and after it with the step the test was at.
No spec asks through the helper in one of those places today, and a test whose handler asks the server takes its `test` from `fixtures.ts`.
**Nothing is asked a second time.**
`route.fetch` can ask again by itself after a connection that was reset (`maxRetries`),
and no handler sets it:
a request that would have passed at the second try is a failure here,
as a test is (`retries: 0`).
**A handler never calls `route.fetch` itself**; `test/own-server.test.mjs` fails on one that does.
[own-server.spec.ts](own-server.spec.ts) holds the helper to all of this.
A test of the suite cannot fail and be green,
so the spec starts a run of Playwright of its own (`own-server.planted.config.ts`) over the tests of `own-server.planted.ts`,
a file that is no spec and that the suite itself never runs.
That run goes against a server the spec makes,
which does not answer for some files,
each in another way:
it hangs up,
resets the connection,
ends it in the middle of its answer,
stays silent,
or is gone.
The spec reads from the run's report that each of those tests failed once, with the sentence and the words Playwright has for that way.
It reads that a test whose handler asked for something that is no address, and a test without the guard, failed as before, with the error of `route.fetch` and without the sentence.
And it reads that a test whose files are all answered passed.
The run keeps its files in the folder of the test that started it, so it empties nothing of the suite's `test-results`.
It took 6.9 s on 8 Dec 2026, on a machine of 64 cores under a load of 24: every failing test of that run ends its worker, and the next test starts a new one.

**A red job that says it** says nothing against the commit it ran on.
A person can run the job again by hand, as was done on 7 Dec 2026; the tests themselves ask nothing twice.
That it happened is worth writing down where the next reader finds it,
with the sentence as the log has it:
the server answers from files on the job's own machine,
and the one cause that was found is mended (below),
so the sentence then has a cause that is not known yet.
A second time is a reason to look at the server and at the machine, not at the site.

**How it came about.**
On 7 Dec 2026 the run of the workflow that deploys `master` failed in one browser test, of `way-back.spec.ts` on the desktop, in the job of its tenth shard.
The same test had passed on the same tree in the pull request's own run before it, and it passed when the failed job was run again.
The log had two errors, and neither said what had happened:

```
Error: route.fetch: socket hang up (ECONNRESET)
Call log:
  - → GET http://127.0.0.1:4173/wingsearch/assets/icons/png/wild-glow.webp
   at count-stand-in.ts:160

Error: expect(locator).toHaveCount(expected) failed
Locator:  locator('.card-page.arriving')
Expected: 0
Received: 1
  - Test ended.
   at shown (e2e/way-back.spec.ts:91:53)
```

Nothing answered the page's request,
so the card's page went on waiting for its file,
and an error that is thrown in a handler fails the test and ends it where it stands:
the second error is only the step the test was at.
The cause was a connection that the server closed in the moment the next request was written on it.
Node's plain server closes a connection that is kept open and has had nothing to do for five seconds (`keepAliveTimeout`);
Node 22.23.5 adds a second to that and tells the other side `Keep-Alive: timeout=5` all the same.
`route.fetch` asks through an agent of its browser context that keeps its connections (`new http.Agent({ keepAlive: true })` in the installed Playwright),
has no time of its own after which it lets one go,
and writes the next request on the connection that was used last,
however long that has waited.
A list that is loaded through the stand-in leaves over a hundred such connections behind, and whatever the page asks for six seconds later is written on them.
Node's documentation,
in the words of the installed type definitions (`@types/node`),
has the case under `request.reusedSocket`:
"if server closes connection at unfortunate time, client may run into a 'ECONNRESET' error".

**What was measured** (Node 22.23.5, Playwright 1.65.2, on a machine of 64 cores with a load of 33 to 71, 7 and 8 Dec 2026).
The server closed a connection 6,019 to 6,020 ms after its last answer.
A plain script that asked again on a kept connection after a pause of 5,970 to 6,050 ms lost 6 of 1,458 requests, all at pauses of 5,999 and 6,000 ms.
Through `route.fetch`, as the stand-in asks, with 24 files asked for 5.9 to 6.04 s after a list had loaded: 18 of 2,784 requests were lost, in 4 of 116 visits, 17 of them with the words of the job.
The stand-in itself,
with a card opened 5.2 to 5.7 s after the list had come to rest:
2 of 291 visits lost a request,
both with the words of the job,
with the card opened 5.34 and 5.35 s after the rest.
"Rest" there is half a second without a request (Playwright's `networkidle`), so a connection had then waited that half second and more since the server's last answer on it.
The test that failed, run 40 times as it was: no failure.
So it takes a request on a connection that has waited six seconds to within some milliseconds, and most runs of most tests make none.
A page that asks the server itself,
as the pages of most tests do,
lost none of 2,784 requests at the same pauses;
whether the browser asks again by itself there,
or never writes on such a connection,
was not looked into.

**The mend** is one line of `pages-server.mjs`,
`server.keepAliveTimeout = 0`:
the server never closes a kept connection that has nothing to do,
and whoever asked closes it,
a browser context when the context is closed.
With it a connection was still open after 130 s,
and the same three measurements lost 0 of 1,458 requests,
0 of 2,784 in 116 visits,
and none in the 240 visits of the stand-in that were made with it (291 were made without).
The stand-in's two numbers are small and would not carry the claim alone; the first measurement carries it, because with the mend the server closes no such connection at all.
`test/own-server.test.mjs` holds the server to it: a connection that has waited seven seconds takes the next request.
Not measured: the workflow's own machines, and the Node the workflow installs (22.23.2), of which it was not looked up whether it adds the second; the mend does not depend on it.

## Visual comparison

```bash
git worktree add ../wingsearch-base master
(cd ../wingsearch-base && npm ci && npm run build-pages)
npm run build-pages
npm run visual:diff -- ../wingsearch-base/dist/wingsearch dist/wingsearch visual-diff
```

[visual-diff.mjs](visual-diff.mjs) shoots the same views in both builds (`VIEWS` in the script is the list),
one after the other in one browser,
and writes `visual-diff/index.html` (base, head and the changed pixels side by side),
`summary.md` and `summary.json`.
No baseline images are committed: shots taken on two machines differ in font rasterization before anything has changed.

Each shot but one is the first screen of its view only (1280×800 or 390×844), not the whole page: a change further down, such as in the footer or the cards below the fold, is not seen.
The one is the list scrolled 600px down on the desktop, where the head of the page is its thin form (see [header-hop.spec.ts](header-hop.spec.ts)): the window as it stands there.
A summary that says that none of the views changed means that those screens are identical, not that nothing changed.

The views are made repeatable by a fixed viewport, animations and transitions off, the caret hidden, waiting for the network, fonts and every image, and shooting until two shots in a row agree.
A view that still differs is shot again, up to three times, and the closest pair is kept, because the fitted text in a card occasionally settles one size smaller.
Comparing a build with itself reports that none of the views changed.
Two of the views are the daily puzzle with an empty game, at both sizes: the puzzle is the one of the day the pictures are taken on, in both builds, and the sheet a newcomer is shown is closed first.
The last two are the open list of the bonus cards field, at both sizes: the filters are shown and the field is pressed, and the list is shot as it opens, its first rows.

Like the smoke tests, it refuses every request that leaves the site, so it reaches no other server.
None of the views accepts cookies, and both builds are shown at a local address, where the count without cookies is not sent, so a page has no reason to ask another host for anything.
When a page of either build does,
the request is named under its view in the report and in `summary.md`,
and the script ends with an error once the report is written:
the pictures of that build lack whatever it asked for.
[visual-diff.spec.ts](visual-diff.spec.ts) runs with the smoke tests and holds the script to that:
it runs it on two small stand-in sites,
one of which asks a second server the test starts on the same machine,
and requires the error,
the address in the report,
and that the second server heard nothing.
`VISUAL_DIFF_VIEWS=home-desktop,filters-phone` shoots only the views named, which is how that test keeps to one view.
The test asks the machine for free ports, for the script and for the second server, so two runs of the smoke tests on one machine do not collide.

On a pull request CI builds the base commit and the head, runs this, prints the table in the job summary and uploads the report as the `visual-diff` artifact.
A changed view never fails the build, and neither does the error above: the job is `continue-on-error`.
