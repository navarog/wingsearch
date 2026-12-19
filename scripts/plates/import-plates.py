#!/usr/bin/env python3
"""Checks the record of every historical plate and writes the credits the site shows.

    scripts/plates/import-plates.py            # check, then write plates.json and the pack's index
    scripts/plates/import-plates.py --check    # check only; also fails if plates.json would change
    scripts/plates/import-plates.py --list     # print every credit with what its ground rests on

A plate is a picture cut to the card (src/assets/cards/birds-plates/<id>.webp) and a record in
scripts/plates/records.json: the credit (artist, work, date), the source and the address of its
page, the address of the scan's own page, the two files the plate was fetched as, the ground on
which the plate is in the public domain, what that ground rests on, where each thing the site
shows was read, and the page's own words. The source can be any that gives such a record: a file
page on Wikimedia Commons, or a book in a library with the leaf the plate is on. A plate from a book
at the Internet Archive names the book's record there as its page, and its picture is the leaf's own
picture cut by scripts/plates/cut-plate.py with the settings under "cut".

A plate whose bird stands in a painted scene can be shown with the scene left out by the cutter.
The plate is then not the plate as it was printed, and it is said: scripts/plates/decisions.json
lists every such plate under "scenes", the record of one that was brought in says what was left out
("scene": "removed"), and the credit then says "Edited for Wingsearch: painted scene removed." The
two go together: a plate that list brings in is refused without the record's word, and a record
that says "scene" is refused unless the list brings its plate in. A cut that leaves a painted wash
out by its colour ("cut.wash"), or what is drawn in a rectangle of the page ("cut.leaveOut"), is
such a cut too. It is the cutter's own doing and its picture is the cut: "scene" is another thing
than the "edit" of a plate that was edited after the cut, further down. A plate can have both
(answered on 11 December 2026): the cutter left its painted scene out and the plate was then
edited. Its record says both, "picture" is the cut with the scene left out, "edit.picture" is the
pack's file, and its credit says both ("scene" and "edited" in plates.json).
Where the cutter cannot leave a scene out and an edit took it away after the plain cut, by the
bird's mask (answered on 12 December 2026), the list brings the plate in as well: its row says
"in", its record has that edit and no "scene", because the cut left nothing out, and its credit
says what the edit did and what stays under the bird, in the edit's own words ("background
removed", and "edges softened" where a soft patch of the scene is kept). Such a row is refused
for a record without an edit that takes the background away with the bird's mask.

A plate can also be under a licence that asks for credit ("licence" in the record): in the place of
a ground, or beside one where the page of a scan states both, a public-domain mark for the plate
and a licence for the scan. The record then names the licence, its version, the address of its text
and whom it asks to be named, and quotes the page for the licence and for that name. Only the
licences of ALLOWED_LICENCES pass, and a page whose statement is not clear keeps its plate out.
The licence can be of a library's scan or of a person's own picture ("licence.of"), and the record
holds the title and the copyright notice where the page gives them. A ShareAlike licence asks that
a changed picture goes out under ShareAlike too: the record says under which licence this site's
picture is offered ("licence.offered", which offered_under() gives and nobody types freely) and
which freer pictures of the bird were looked at first ("licence.freer"), and this script writes
the list of every picture file that is offered under such a licence (SHARE_ALIKE_LIST, beside the
pictures). No other picture of the pack is offered under one, and nothing else of the site changes
licence with those files.

A plate can be edited after the cutter has cut it ("edit" in the record): a frame or a painted
background taken away, a cut edge softened, by scripts/plates/style/plate_style.py. "picture" is
then still what the cutter makes, and "edit" holds what was done (the operations, the masks they
use with their hashes), the words the credit adds and the size and SHA-256 of the edited picture,
which is the pack's file. This script holds the form of an "edit", takes none that changes a
colour, and writes the credit's added words ("edited" in plates.json) from the operations; the
tool is what makes an edited picture again from its scan.

A file of Wikimedia Commons whose page says that the file was changed after the scan was made
(its light or its colours, its edges, a stain taken out, a crop) can be shown (answered on
11 December 2026), and its record then quotes what the page says was changed and where the page
says it ("pageSays.changed": the words, and "file history" for the entry of the current version or
"Other versions" for the page's field of that name). The check of the fetched files, which is
another script, finds the words in that place of the fetched page. This site changed nothing in
such a file beyond what the credit says. A bot's turn of the file is no such change and has a field of its own
("pageSays.turned").

The table of a file's embedded data on its page can have a row that names a holder of a copyright:
the library that gave the scan, or a photographer of the scan. Such a row holds no plate back
(answered on 11 December 2026). The record quotes the rows ("pageSays.embedded"), and the plate
then stands on one of the grounds that rest on the plate itself (PLATES_OWN_GROUNDS), never on the
file's licence alone and never on a waiver of the file's maker.

A plate can show the female alone where the sheet has no other figure of the bird (answered on
11 December 2026). The record says so ("shows": "female"), quotes the words it rests on
("read.shows"), and the credit says it once. Where the sheet itself letters a word for the female,
"printedName" holds that word, so that the credit reads "The plate names this bird ...". Where the
sheet letters none, the words are a fetched page's, and the credit has a sentence of its own for it
("shows" in the credit: "The plate shows the female.").

A credit says what is not known (answered on 12 December 2026). A record can hold notes ("notes", a
list): each has its kind and what the kind rests on, and credit() writes each into the plate's entry
of plates.json, where the site has one sentence for it. The kinds are NOTE_KINDS: the plate's own
page says that it shows another bird than the card's ("another-bird", with the page's words); the
scan ends before the figure does ("scan-cuts-figure", with a measure: the figure's box touches the
scan's edge); the plate shows the female alone and neither the sheet nor a fetched page says so, so
that it was read from the plumage ("sex-from-plumage", in the place of the words under
"read.shows"); the print names its maker in a line that was not read for certain ("maker-unsure":
the pieces two readers read alike, and never a name; in a second form, answered on 15 December
2026, also the letters of the name that both readers are sure of, with the place of the first
of them where both are sure of it, where those fit none of the names the credit gives, and the
credit says so); and no page and no lettering gives the plate's
year ("year-not-known", with what was read; the credit then says "year not known" where the year
stands, and the plate stands on a ground that does not rest on its year). Two more kinds say what
could not be read at all (answered on 13 December 2026): the print has a line where such a print
names its maker, and neither of two readers could read a piece of it ("maker-line-unread": where
the line stands, what each reader made of it, with no name, and whom the page names); and the
sheet letters a male and a female, and nothing says which of the two the picture shows
("sex-not-told": the sheet's words for both, as each of two readers read them). And one kind says
what the plate shows where nothing but the plumage tells it (answered on 12 December 2026): the
plate shows a young bird, and neither the print's lettering nor the plate's own page has a word
of an age ("age-from-plumage": the age, one word of AGES; the lettering as two readers read it
alike; and the words of the page that name the bird). And one kind is for a lettered name of
which one word was not read for certain (answered on 14 December 2026): the print letters the
first word of the card's scientific name and a second word that the note does not give, in
any spelling ("name-word-unsure": the word that was read, as two readers read it alike, and
the words of the plate's own page that give the card's scientific name). And one kind is for
a print from a book that letters a name which only a second book ties (answered on 14
December 2026): that book lists the plate by its own work under a heading with the lettered
name, beside a name whose species word is the card's, and the card's name as it is written
today stands in neither book ("name-tie-other-book": the lettered name, as two readers read
it alike; that other name; and the words of the one other book that hold the three). And one kind is
for a title that was read only in pieces, on a file whose own page names no bird (answered on
14 December 2026): the title under the picture spells the card's scientific name, two readings
doubt some of its letters, and the page of one other file of Wikimedia Commons gives the name in
full ("name-tie-pieces": the title as each of two readers read it, each doubted letter in square
brackets; the pieces that both give letter for letter, in their order; and the other page's
words that give the card's scientific name, with its words for its source). And one kind is
for a maker whom the page of another file names (answered on 14 December 2026): the file's own
page names no artist, the line under the picture where such a print names who drew it could be
read in neither of two readings, and the credit's maker and the year of that maker's death are of
the page of one other file of Wikimedia Commons ("maker-from-other-file": what each of two
readers made of the line, with no letter read; the words of the file's own page for its author,
where it has such a field; and the other page's words for its author and for its source). And one kind is
for a name tied in two steps through the plate's own book and a list of names (answered on
14 December 2026): the leaf of a book letters a name that is no name of the card, the plate's
account in its own book gives the bird an earlier name, and the page Wikispecies has for the
card's scientific name lists that earlier name ("name-tie-book-list": the lettered name as two
readings give it alike, the earlier name, and the words of the book and of that page). And one kind is
for a maker's years that rest on a name (answered on 14 December 2026): the print of a leaf of
a book letters its maker in a short form, the credit names a person in full, and the years of
that person are those of a person's page at Wikimedia Commons which lists the lettered form as
another name ("maker-years-by-name": the print's line as two readings give it, the lettered
name, what the line's word says that one did, and the words of that one page). And one kind is
for a print that letters who put it on stone or engraved it, and nobody as having drawn it
(answered on 14 December 2026): the credit names the lettered one, and says that who drew the
picture is not said ("drawer-not-lettered": the print's line as two readings give it, and what
the line's word says that one did; where words quoted with it say that the print was coloured,
the credit says that who coloured it is not said either). And one kind is
for a name that a category and inferred data tie (answered on 14 December 2026): a file of
Wikimedia Commons letters another name than its card's, no sentence and no description of its
page gives the card's scientific name, and what ties the plate is a category of the page and a
row of the page's structured data that says of itself that it was inferred ("name-tie-inferred":
the lettered name as two readings give it alike, the category, the data's words and, where the
same data names another bird under the lettered name, that bird). And one kind is
for small initials on a print that two readings do not give alike (answered on 14 December 2026):
the note says where they stand and what each reader made of them, in plain words, and spells no
letter of them, so that the credit says that they are there, that they are not quoted and that
whose they are is not known ("initials-not-read"). And one kind is
for a leaf of a book whose print letters an English name and no scientific name, where nothing in
print that was read gives the bird the card's name (answered on 15 December 2026): what ties the
plate is one category of the page that Wikimedia Commons has for a picture of the same leaf, and
the credit says exactly that ("name-tie-other-file-category": the lettered name as two readings
give it alike, that page's words for its source, which name the book and the leaf, and its
category, which is the card's scientific name). And one
kind is for a year that the page gives together with a day and an hour that are those of the
data stored in the file (answered on 14 December 2026): only the year is the page's word for
the plate, and nothing else that was read gives the plate's year ("year-with-file-time": the
words of the page's date field, and the row of the page's table of the file's embedded data
that gives when the data were made). And one kind is for a file whose embedded data name a
program, an image editor, while its page says nothing of a change to the picture (answered on
13 December 2026): the credit says what the data name and that the page says nothing of a
change, and no more ("file-data-software": the row of the page's table of the file's embedded
data that names the software, a row that gives a time and a keyword where the record quotes
them, and the comment of the file's one version where it quotes that). And one kind is for a
name that a printed catalogue's list of names ties, against the page of the scan (answered on
14 December 2026): the print letters a name that is no name of the card; one printed catalogue,
in the text of its scan, has a name of the print in one list of names with a second name; the
page Wikispecies has for the card's scientific name gives that second name as the name the
species was first described under; and the page of the scan names another species for the print
("name-tie-catalogue": the lettered name as two readers read it alike, the second name, the
other species, the two headings between which the list stands, and every word quoted). And one
kind is for a year that the page gives only as a span (answered on 14 December 2026): the date
field of the plate's page dates the print between two years, the one year is not known, and the
credit shows "before" the year that the page gives for the death of one it names as an artist
("year-in-a-span": the words of the date field, the words of the page that give that year of
death, and whose it is). And one kind is for a maker whom the drawing's own signature names
where the page names nobody (answered on 14 December 2026): the artist field of the plate's page
names no one, the drawing is signed, and the page of one person at Wikimedia Commons gives the
one of that name the credit names ("maker-by-signature": the field's words, the word of the
signature that both of two readers read, and that page's words for who the person was and for
the year of death). And one kind is for a dedication to the public domain that the page
states for the institution the file comes from, beside the plate's own ground (answered on
14 December 2026): the plate does not stand on that dedication, and its credit says so
("dedication-beside-ground": the page's words that state the dedication and by whom). And one
kind is for a licence that the page states in its licence box and the review of the upload
confirms, while the description that came with the file names another version of it (answered on
14 December 2026): the credit gives the box's and the review's, and says what the description
names ("licence-version-described": the words of the box, of the review and of the description,
and the name the author field gives). And one kind is for small lines that a print letters
beside the line of the one the credit names, an engraver's or a printer's, each read with a
letter in doubt (answered on 14 December 2026): the credit names nobody from them and says so
("maker-lines-in-doubt": the print's words for who did what, as both readings give them, with
no letter of a name, and what the page says of who made the work). And one kind is for a
maker whom the plate's own page names as having drawn it, where the print's two small lines were
not read for certain (answered on 14 December 2026): the credit names the one the page names and
says so ("maker-by-page-lines-unread": what each of two readers read of the two lines, with no
name, the page's words that name the maker, and the page of that one at Wikimedia Commons). And one
kind is for a year of which the plate's page does not say what it is the year of (answered on 15
December 2026): the date in the credit is the one in the date field of the plate's own page, that
page names the work and a volume of it and does not say whether the year is the plate's own or its
volume's, and the print letters no year ("year-plate-or-volume": the page's word for the volume,
the words of the date field and the words that name the volume; allowed only where the record's
ground does not rest on the year). And one kind is for a picture that is one numbered figure of a
sheet of several (answered on 15 December 2026): the print numbers its figures and letters each in
a legend, the picture is one of them alone, and it was not read which of the other figures are
races of the card's bird and which are of another kind ("one-figure-of-several": the picture's
figure number, the legend as two readers read it alike, line by line, and the words of the plate's
own page that name the birds of the sheet). And one
kind is for a credit that names nobody although the plate's own page names somebody as its
author (answered on 15 December 2026): the page says what that one is and does not say what
they did for this plate, and a small line of the print that two readers take for its
printer's line was not read for certain ("author-not-credited": the name the author field
gives, the page's words for what that one is, where the small line stands and what each of
two readers made of it, with no letter of it). And one
kind is for a sheet that shows birds of more than one kind (answered on 15 December 2026): it
says which figure the picture shows and what that rests on, the order of the two lines the
print letters, where nothing that was read says which figure is which, or the words of the
file's own page ("which-figure": the figure, what it rests on, the print's lines as each of
two readers read them, and the words of the book's two accounts or of the page). And one
kind is for a print that letters one maker, whom the credit names, where the plate's own book
says that its stones were drawn either by that maker or under that maker's direction
(answered on 15 December 2026): whose hand drew the stone of this plate is then not said
("maker-or-direction": the lettered maker's name, the print's line as two readers read it,
and the book's words). And the kind
for a name that the plate's own book ties has a second form (answered on 15 December 2026),
for a book whose list of names gives the species word of the card's scientific name under
another genus and in another spelling, in the text of its scan as a machine read it
("name-tie-book" with "under": that name as the text has it, the heading of the bird's
account and lines of its list of names). And the kind for a sheet of a male and a female
has a second form (answered on 15 December 2026), for a sheet that letters neither word
where the plate's own book says that the plate figures a male and a female and nothing
that was read says which bird is which ("sex-not-told" with "by": "book": what each of
two readers found on the sheet, and the book's words). And one kind is for a sheet that shows
the card's bird under one title and a bird of another kind under a title of its own, where
the picture shows the bird of the first title alone (answered on 15 December 2026): the
credit says that the other bird was left out ("other-kind-left-out": the two titles, and the
second as each of two readers read it). And the kind for a name that only a category of the
file's page ties can hold a title that the plate letters beside that name (answered on 15
December 2026), where the title is spelled otherwise than the card's name and no page says
that the two are one name: the credit shows the title as it is spelled ("name-tie-category"
with "title" and "titleReadings", the title as each of two readers read it). And
one kind is for a year from the page, whose part of the work the page does not name (answered on
15 December 2026): the year in the credit is the one the plate's own page gives in its date
field, the page names the work and, in words, no volume, part or plate number of it, and none
is lettered on the scan, so which part of the work the plate came out in was not read
("part-of-work-not-named":
the words of the page's date field and its words for the work, as the record quotes them, and
what each of two readers found lettered on the scan). And one kind is for a sheet whose own
legend names two birds of one kind that differ by age (answered on 15 December 2026): the
legend, as two readings give its words alike, names an adult bird and a young one, the card
names no age and no sex, and which bird of the picture is which was not read for certain
("ages-not-told": the legend as each of the two readings gives it, and words of the plate's own
book or page; nothing of a figure inside the picture, and no word on which bird is which). And
one kind is for a leaf of a book whose record at the Internet Archive, the library's record of
the scanned copy, says that some of its plates have cropped margins and does not say which
(answered on 15 December 2026): whether this plate is one of them is not known
("volume-margins-cropped": the record's words, quoted with their field, and nothing else). And the kind
for which figure of a sheet is the card's bird has one more form (answered on 16 December
2026), for a leaf of a book whose sheet letters more than two names, or shows more figures
than names, without figure numbers: which figure the picture shows then rests on the order
of the names and of the figures alone ("which-figure" with "by": "names": the names line
by line as each of two readers read them, the place of each figure as each reader gives it,
the figure, and the words of the plate's own book). The
words that a
note quotes are words of a fetched page, and the check of the fetched files finds them there,
like every quote.

A note can also say how a name is tied, where the plate letters another name than the card's
(answered on 12 December 2026; NAME_TIES). It gives the name the plate letters ("name", with the
two readings of the lettering under "readings") and quotes what ties that name to the card's bird,
and its kind says what the tie rests on: the page that Wikispecies has for the card's bird lists
the lettered name ("name-tie-list"); the file's own page gives the plate the card's scientific name
in its own words ("name-tie-page"); only a category of the file's page does ("name-tie-category");
or the plate's own book gives both names ("name-tie-book"). A leaf of a book that letters no name
says so ("name-tie-unlettered"): its note has the name its own book gives the bird, quoted from a
text of that book, and that name in the words of the page Wikispecies has for the card's bird, and
stands where the name printed on the plate would. The credit then says the name and the tie in one
sentence. In a tie through the list ("name-tie-list") the list has the lettered name as a whole
name, letter for letter: a name that is only the beginning of a longer word of the list is no tie
(answered on 13 December 2026). Where the list spells the name with a last "i" against "ii" and
has it in no other spelling, the note gives the list's spelling ("listed"), which the words
quoted hold, and the credit's sentence gives both and says that they differ by that letter.
Every other tie that goes through that page holds its name the same way, as a whole name: the name
a book gives a leaf that letters none ("name-tie-unlettered"), the older name of a tie in two steps
("name-tie-older") and the name a file's own page gives ("name-tie-page-name", through pages of
categories too). Those three have no field for a list's other spelling.
A tie with nothing quoted, a tie to another species than the card's, and a sentence typed
into the note are refused: a search's table, a line of decisions.json or a finder's word ties no name.

One more kind is for a name that is tied in two steps (answered on 13 December 2026;
"name-tie-older"): the print letters a name that is in no list that was read, the file's own page
gives the plate another, older name, and the page Wikispecies has for the card's bird lists that
older name. The credit gives the lettered name as "printedName" does, and the note's sentence
says what the two pages say: the older name ("older"), and, where the words of Wikispecies say
that this name was also used for another bird, that bird ("another").

A plate can be held back: it keeps its record, and scripts/plates/decisions.json names it under
"held" with the reason. A plate that is held back has no picture in the pack, no credit and no
place in the index, and this script takes its picture out of the pack if it finds it there. To
bring it back, take its line out of "held" and run this script with the folder that holds its
picture (--pictures); the record still pins the picture's size and SHA-256.

A plate can have a larger picture, for a card's page on a screen with more device pixels than CSS
pixels (src/assets/cards/birds-plates/large/<id>.webp): the bird's box alone, cut by
scripts/plates/cut-plate.py from the same scan with more of the scan's pixels, or, where the scan
has too few, enlarged by the upscaler's script beside it. Its record pins it under "large": the picture's size, bytes and SHA-256, the
size of the bird in the scan and, for an enlarged one, the upscaler under "upscaled". A larger
picture without that entry is refused, and so is an entry without its picture, a picture that has
more pixels than the scan (or, enlarged, more than the upscaler's factor times the scan's), and
one that is larger than the page draws. A plate that is held back has no larger picture in the
pack either. The larger picture of a plate that was edited after the cut ("edit") is the edit's
picture at the page's size, made by scripts/plates/style/plate_style.py from the same scan,
operations and masks. Of that one this script holds what it holds of any other, the pinned bytes
and the size the rule gives for the pixels of the scan it says it holds, and that no upscaler
enlarged it. That the picture is the edit's, and not the cut-out alone, it cannot see: it reads
no scan and no mask. The tool's check makes the picture again, and the cutter's check refuses the
cut-out alone.

This script reads the records, the list of plates that are held back and the list of painted
scenes, the pictures and the card data (to see that a card id still belongs to the bird the plate was picked for), and nothing else.
It asks no server for anything and needs no page of any source at hand: what a page said is in the
record. A record that lacks what its ground or its licence needs is refused, and the message names
the field.

What it writes:
    src/assets/data/plates.json     the credits the app shows, by card id
    src/assets/cards/birds-plates/share-alike.txt
                                    every picture file that is offered under a ShareAlike licence
and it then runs scripts/images/index-extra-assets.sh, so extra-assets.json lists the pack.
test/plates.test.mjs holds the record, the pictures and both files to each other.

To add plates, put their records into records.json and pass the folder that holds their pictures,
named <id>.webp and already cut to the card (446 by 684, with transparency), with the larger
pictures in its folder large/. A picture that is not in that folder is looked for in the pack:

    scripts/plates/import-plates.py --pictures <folder>

    --records <file>    another record file                (the tests use these four
    --decisions <file>  another list of plates held back     to try the import on a
    --pictures <folder> where the pictures are               made-up plate and on a
    --out <folder>      write there, not into src/           plate that is held back)

Card ids are positional. A regenerated master.json that shifts them makes this script refuse: the
record's bird no longer has that id.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ASSETS = REPO / 'src/assets'
PACK = 'cards/birds-plates'
MANIFEST = 'data/plates.json'
RECORDS = REPO / 'scripts/plates/records.json'
DECISIONS = REPO / 'scripts/plates/decisions.json'
CARD_SIZE = (446, 684)
# The larger pictures, for a card's page: a folder of the pack. The three numbers below are
# the cutter's (scripts/plates/cut-plate.py), which says what they are; the data test of the larger
# pictures holds the copies to it.
LARGE = 'large'
PAGE_BOX = (644, 1020)           # the bird's box is fitted into this, and never enlarged
SMALL_AGAIN = {'mean': 0.9, 'worst': 4.0}     # how close an enlarged picture stays to its cut, made small again (the cutter's small_again())
FACTORS = (2,)                   # what an upscaler may enlarge a cut by

# The grounds, as dates. Fixed years and not "years ago": a rule that loosens by itself
# every January is one nobody decided.
ARTIST_DIED_BY = 1925            # 'artist': the one the credit's line names died more than 100 years ago
MADE_BEFORE = 1870               # 'before-1870'
US_PUBLISHED_BEFORE = 1929       # 'us-before-1929'
OLD_PUBLICATION_LATEST = 1885    # 'old-publication': published more than 140 years ago
# The line under a credit on the artist ground names a person and a year ("evidence.last", "evidence.died").
NOT_THE_LAST = ('"evidence.last" and "evidence.died": not the one who died last of those the line counts in "{}": '
                'those the credit names as having drawn the plate, or everyone where it names nobody or ends "and others"')
# 'printed-by-1849': the year of the painter's death is not known, and the year of printing settles
# it. Someone whose plate was in print in 1849 was by then no younger than 16, and nobody is known
# to have lived past 122: 1849 - 16 + 122 = 1955, which is more than 70 years ago. The site prints
# both years, so the two numbers are here together.
PRINTED_BY = 1849
PAINTER_DEAD_BY = PRINTED_BY - 16 + 122
# 'died-by-1955': everyone who painted or drew the plate died in 1955 or earlier, which is more than
# 70 years ago, and the plate was published before 1929, anywhere (answered on 10 December 2026,
# README). Two fixed years, both read and quoted, and the credit prints both. The first is the year
# 'printed-by-1849' ends at, so it is that constant, PAINTER_DEAD_BY, and no second number; the
# second is the year of 'us-before-1929'. The ground is for a plate that none of the older grounds
# carries: a plate that one of them carries is written on that one.
DIED_BY_1955 = 'died-by-1955'
PUBLISHED_BEFORE = US_PUBLISHED_BEFORE
# The grounds that name who died last of those who drew the plate, and the year ("evidence.last",
# "evidence.died"), with the latest year each allows.
DIED_BY = {'artist': ARTIST_DIED_BY, DIED_BY_1955: PAINTER_DEAD_BY}
# 'made-by-1849': a drawing or a painting whose page tells of no print and no publication of it, made in 1849 or
# earlier, where its page states the public domain (answered on 16 December 2026, README). Every older ground
# rests on a print or a publication, on a year of death or on rights that were given up, and such a sheet has
# none of them: its page says what it is and when it was made. The arithmetic is that of 'printed-by-1849', and
# the ground types no number of its own: whoever made a sheet by PRINTED_BY was by then no younger than 16, so
# died by PAINTER_DEAD_BY. No year of a death is asked and none is claimed. The ground does not say that the
# sheet was never printed, which no page can show: it holds where the record quotes no print and no publication.
# The record says which of the two the sheet is ("evidence.made"), in words of its own page ("read.made"), and
# its date is the year, or the span of years, of making as the page's date field gives it.
MADE_BY_1849 = 'made-by-1849'
MADE = ('drawing', 'painting')
MADE_WORDS = {'drawing': re.compile(r'\b(?:drawings?|sketch(?:es)?)\b', re.I), 'painting': re.compile(r'\bpaintings?\b', re.I)}
# The words by which a quoted passage speaks of a print or of a publication.
PRINT_OR_PUBLICATION = re.compile(r'\b(?:print(?:s|ed|er|ers|ing)?|publish(?:ed|er|ers|ing)?|publications?|engrav(?:ed|er|ers|ing|ings)|'
                                  r'lithograph(?:s|ed|er|ers|y)?|etch(?:ed|ing|ings)|editions?)\b', re.I)
GROUNDS = ('artist', 'before-1870', 'us-before-1929', 'old-publication', 'printed-by-1849', 'cc0', DIED_BY_1955, MADE_BY_1849)
# 'cc0': whoever made the picture gave up their rights in it with Creative Commons' CC0 1.0. That is
# no licence that asks for anything: the record quotes the page's statement of it and names the
# maker, and the credit says it as a ground. Its text was read on 9 December 2026 (README).
CC0 = 'cc0'
CC0_STATED = re.compile(r'\bCC0\b|\bCC[- ]Zero\b|creativecommons\.org/publicdomain/zero/1\.0|Creative Commons Zero', re.I)
CC0_NAMED_WHOLE = re.compile(r'CC0 1\.0|creativecommons\.org/publicdomain/zero/1\.0', re.I)
# The grounds that rest on what the source itself says of the author's death. The others rest on
# years that were read, and hold for a book whose record states no rights at all ("pageSays.rights":
# "none"); the credit then says so.
NEED_THE_SOURCES_WORD = ('before-1870', 'old-publication')
# What a record of a book can say in the place of a statement of rights: nothing at all ("none"), or
# nothing but a copyright notice of long ago ("notice": the record of Cassin's Illustrations holds
# "Copyright 1855 by John Cassin" in its description). The credit says which. A notice is taken
# beside one ground only, the one it cannot touch: a copyright of the United States from a year
# before 1929 has run out. Beside any other ground it is for the site owner to rule on.
RIGHTS = ('none', 'notice')
NOTICE_BESIDE = 'us-before-1929'
COPYRIGHT = re.compile(r'[Cc]opyright|\(c\)|©')
# Where the books that stand on "published in the United States" were published, as their records
# name the place. A book from another city of the United States adds its city here.
PLACE_IN_THE_UNITED_STATES = re.compile(r'New York|Philadelphia|Washington|Boston')

# Licences that ask for credit and that the site owner has allowed (4 December 2026): Creative
# Commons Attribution, with or without ShareAlike. Never NonCommercial or NoDerivatives, and no plate
# whose licence is not clear. Since the answer of 9 December 2026 (README) a picture may also rest on
# a ShareAlike licence that its maker gave it, credited and marked file by file.
# They are listed by version, and nothing else is: another version is another text, which somebody
# reads before it is listed (the README's table has each text as it was fetched). Each has the
# address of its text, which the credit links. "later" says that the text of a ShareAlike version
# lets a changed work go out under a later version of the licence (section 4(b) of 2.0, 2.5 and 3.0).
ALLOWED_LICENCES = {
    ('CC BY', '2.0'): {'url': 'https://creativecommons.org/licenses/by/2.0/'},
    ('CC BY', '2.5'): {'url': 'https://creativecommons.org/licenses/by/2.5/'},
    ('CC BY', '3.0'): {'url': 'https://creativecommons.org/licenses/by/3.0/'},
    ('CC BY', '4.0'): {'url': 'https://creativecommons.org/licenses/by/4.0/'},
    ('CC BY-SA', '2.0'): {'url': 'https://creativecommons.org/licenses/by-sa/2.0/', 'later': True},
    ('CC BY-SA', '2.5'): {'url': 'https://creativecommons.org/licenses/by-sa/2.5/', 'later': True},
    ('CC BY-SA', '3.0'): {'url': 'https://creativecommons.org/licenses/by-sa/3.0/', 'later': True},
    ('CC BY-SA', '4.0'): {'url': 'https://creativecommons.org/licenses/by-sa/4.0/'},
}
# A ShareAlike licence asks that a changed picture goes out under ShareAlike too, and every picture
# of the pack is a changed one: it is cut to the card. This site's picture goes out under the
# newest version, where the text of the source's version allows a later one, and under the source's
# own version where it does not. No listed version is of the second kind (1.0 would be: its text
# says "only under the terms of this License", and it is not listed).
SHARE_ALIKE = 'CC BY-SA'
NEWEST_SHARE_ALIKE = ('CC BY-SA', '4.0')
# The list of every picture file that is offered under a ShareAlike licence, beside the pictures.
SHARE_ALIKE_LIST = 'share-alike.txt'
# What a page can offer beside a Creative Commons licence without making the plate's licence unclear:
# the GNU Free Documentation License. The picture is taken under the Creative Commons one, and the
# record quotes both statements.
GFDL = re.compile(r'\bGFDL\b|GNU Free Documentation Licen[cs]e', re.I)
# Whose work a licence is of: a scan that a library or another holder offers, or a person's own
# picture. The site has words for each (LICENCE_LINES in src/app/plates/plates.service.ts).
LICENCE_OF = ('scan', 'picture')
# A person's own picture is credited to whom the page's author field names. Where the page names
# the holder of the copyright only as the account that put the file there, the record says so
# ("licence.holder": "account"): the licence then stands in the words "I, the copyright holder of
# this work", the page's source field says that the picture is the uploader's own work, and nothing
# on the page speaks against it (no public-domain statement, nobody else the file comes from).
AUTHOR_FIELD = re.compile(r'\b(?:Author|Artist|Creator|Photographer)\b', re.I)
HOLDERS = ('account',)
THE_HOLDER_SPEAKS = re.compile(r'I,\s+the\s+copyright\s+holder\s+of\s+this\s+work', re.I)
OWN_WORK = re.compile(r'\bown\s+work\b', re.I)
# A licence that the page states in its licence box and that the review of the upload confirms (answered on
# 14 December 2026). A file that came from an account at another site can be under a licence that its page
# states in its licence box, in no holder's own words, while the review of the upload at Wikimedia Commons
# says that this licence was confirmed at the place the file came from. Where the plate itself stands on a
# ground that rests on years that were read, the record says so ("licence.confirmed": "review") and quotes
# under "read.licence" the box's words and the review's words, each with its field: both name the record's
# licence with its version. The credit shows the licence, and the plate stands on its ground, never on the
# licence. A record has this form or the form for an account ("licence.holder"), never both.
CONFIRMED = ('review',)
LICENCE_BOX_FIELD = re.compile(r'\bLicen[cs](?:e|ing)\b', re.I)
REVIEW_FIELD = re.compile(r'\breview\b', re.I)
WAS_CONFIRMED = re.compile(r'\bconfirmed\b', re.I)
# A word that takes a confirmation back, wherever it stands in the review's quoted words ("could not be confirmed",
# "was never confirmed", "confirmed not to be", "unable to", "failed to"): such a review confirms nothing. The record
# quotes the words that say that the licence was confirmed, and no more.
TAKES_BACK = re.compile(r"\b(?:not|never|cannot|unable|fail(?:ed|s|ure)?|no longer|neither|nor|invalid|incorrect(?:ly)?|wrong(?:ly)?)\b|n['’]t\b", re.I)
# A Creative Commons licence that asks for credit, as a page names it: with a tag or a short name
# (CC-BY-2.0, cc-by-sa-4.0, CC BY 2.0), in words (Creative Commons Attribution-Share Alike 4.0
# International) or by the address of its text (https://creativecommons.org/licenses/by/2.0/). The
# parts after BY, the version and what stands after the version are read by licences_in(). No other
# licence is read: one that asks for credit and is not a Creative Commons BY licence (the GNU Free
# Documentation License, the Free Art License, the "Attribution" tag of Wikimedia Commons) is for
# whoever writes the record to see.
LICENCE_TAG = re.compile(r'\bCC[- ]BY((?:[- ](?:NC|ND|SA)\b)*)(?:[- ](\d\.\d)\b)?', re.I)
LICENCE_WORDS = re.compile(r'Creative Commons Attribution((?:[- ]?(?:Non-?Commercial|No-?Deriv(?:ative)?s?|Share[- ]?Alike))*)'
                           r'(?:[- ](\d\.\d)\b)?', re.I)
LICENCE_ADDRESS = re.compile(r'creativecommons\.org/licenses/by((?:-(?:nc|nd|sa))*)/(\d\.\d)\b', re.I)
# What stands after a licence's version is part of which licence it is.
# A port is the licence as the law of one country has it: another text, at another address. A tag
# names it by a code (CC-BY-2.0-DE, CC BY 3.0 US), words by a name (Creative Commons Attribution 2.0
# Germany), an address by a folder (.../by/2.0/de/). Wikimedia Commons writes the short name of a
# port with a space and small letters (CC BY-SA 3.0 de), and a code can stand in brackets
# (CC BY 2.0 (DE)). Two small letters are a code where the statement ends with them, or where the
# word "license", "licence" or "deed" follows: in running words they can be a word ("in 2012").
# "Generic", "Unported" and "International" are
# the names of the text that is no port. Whatever else stands there is taken as it is written, and
# makes another licence of it than any that ALLOWED_LICENCES lists: none is listed with a port, and
# listing one means reading its text and giving the rule the two names a page can write it by.
# One tag or one sentence can offer several versions (Wikimedia Commons writes
# CC-BY-SA-4.0,3.0,2.5,2.0,1.0, and in words "3.0 Unported, 2.5 Generic, 2.0 Generic and 1.0
# Generic"), and so can two tags of one licence: the file is offered under each of them. Such a page
# states one version of that licence, by a rule and not by the record's choice: 4.0 where it is among
# them, and the newest of them otherwise (version_of_an_offer()).
AFTER_A_NAME = re.compile(r'-(?P<code>[A-Za-z][\w-]*)'
                          r'|\s*\((?P<bracket>[A-Za-z][\w-]*)\)'
                          r'|\s+(?P<small>[a-z]{2})(?![\w-])(?=\s*(?:$|[|,;.)\]"]|licen[cs]e\b|deed\b))'
                          r'|(?P<name>(?:\s+(?!Licen[cs]e\b|Deed\b|Public\b|Attribution\b|Creative\b)[A-Z][\w\'&-]*)+)')
AFTER_AN_ADDRESS = re.compile(r'/(?!deed\b|legalcode\b)(?P<code>[A-Za-z]{2,})\b')
NO_PORT = ('generic', 'unported', 'international')
# What Wikimedia Commons adds to the name of a tag and that is no port either: "migrated" on the tag
# of a file that came under 3.0 Unported with the licensing update of the GNU Free Documentation
# License (the page's own words name the licence, and the record quotes them).
NO_PORT_IN_A_TAG = ('migrated',)
NEXT_VERSION = re.compile(r'(?:,\s?|,?\s(?:and|or)\s)(\d\.\d)\b')
# The parts a licence's name can have after BY, by how a tag or a page's words begin them.
LICENCE_PARTS = (('NC', ('nc', 'non')), ('ND', ('nd', 'no-d', 'nod')), ('SA', ('sa', 'share')))
KEPT_OUT = ('NC', 'ND')
# What a licensed plate's record has besides its credit, each with what the message says is missing.
LICENCE_FIELDS = (('name', 'the licence\'s short name, as ALLOWED_LICENCES lists it'),
                  ('version', 'the licence\'s version'),
                  ('url', 'the address of the licence\'s text'),
                  ('author', 'whom the licence asks to be named, in the words of the scan\'s page'))
# What a licence's entry may hold besides: whose work the licence is of, how the page names the
# holder, who confirmed the licence that the page's box states, the title and the copyright notice
# the page gives, and for a ShareAlike licence under which licence this site's picture is offered
# and which freer pictures were looked at first.
LICENCE_BESIDES = ('of', 'holder', 'confirmed', 'title', 'notice', 'offered', 'freer')

# What a source's own statement has to say, in the words sources use. Commons says it with a tag
# (PD-old-100, PD-old-70); a library says it in a sentence, or in the status field of its record
# ("Not in copyright", "NOT_IN_COPYRIGHT"). "No known copyright restrictions" alone is not it: a record whose page
# says only that comes on one ground, a publication in the United States before 1929, and only with the note that
# quotes the year and the place of publication from the record of the volume (NO_KNOWN_RESTRICTIONS).
PUBLIC_DOMAIN = re.compile(r'PD|[Pp]ublic domain|[Nn]ot in copyright|NOT_IN_COPYRIGHT')
# The same statement where it speaks against a licence: beside a person's own picture or an account's own
# work it is read however the page writes its capitals ("Public Domain Dedication", "PUBLIC DOMAIN").
PUBLIC_DOMAIN_BESIDE_A_LICENCE = re.compile(r'public[ -]domain|not in copyright', re.I)
# What the record of a book can say that is no statement about the plate's rights either way. The
# library that scanned the book says that it knows of no copyright issue ("No Known Copyright
# Issues", in the status field of some records at the Internet Archive). That is not the source's
# statement that the plate is in the public domain, and it claims no rights: by the site owner's
# ruling it neither opens nor shuts a plate. It is recorded as what the record says, under
# "pageSays.licence" with its field, and no ground rests on it: it is taken beside a ground that
# rests on years that were read, and refused beside one that rests on what the source says.
KNOWS_OF_NO_ISSUE = 'No Known Copyright Issues'
AUTHOR_DIED_100_YEARS_AGO = re.compile(r'PD-old-100|[Dd]ied more than 100 years ago')
AUTHOR_DIED_70_YEARS_AGO = re.compile(r'PD-old|[Dd]ied more than (?:70|100) years ago')

COMMONS = 'Wikimedia Commons'
ARCHIVE = 'Internet Archive'
ARCHIVE_ITEM = re.compile(r'https://archive\.org/details/([\w.-]+)')
COMMONS_PAGE = re.compile(r'https://commons\.wikimedia\.org/wiki/File:\S+')
COMMONS_ORIGINAL = re.compile(r'https://upload\.wikimedia\.org/wikipedia/commons/\S+')
ADDRESS = re.compile(r'https://\S+')
SHA256 = re.compile(r'[0-9a-f]{64}')
# What the site shows about a plate, and the record's entry that says where it was read.
READ = ('artist', 'work', 'date', 'died', 'also', 'scanBy', 'licence', 'licenceAuthor', 'licenceTitle', 'licenceNotice')
# What a record may quote besides, as part of what its ground rests on: where the book was published,
# and the name printed on the plate, which ties the plate to the bird.
READ_BESIDES = ('publishedIn', 'name', 'rights', 'ownWork', 'cc0', 'shows')
# What the cutter can leave out of a plate for this site besides the paper around the picture, as a
# record says it under "scene": "removed" for the painted scene the bird stands in. The site has
# words for each (SCENE_TEXT in src/app/plates/plates.service.ts).
SCENES = ('removed',)
# An edited plate. The outcomes that make a picture, the operations a plate of the pack may have
# ("levels", the tool's one operation that changes a colour, is not among them: the site says of
# its plates that nothing was recoloured), and what the credit says of each, in the order it says them.
EDIT_OUTCOMES = {'fade': ('fade', 'remove-frame'), 'remove-background': ('remove-background', 'fade', 'remove-frame'),
                 'recut': ('recut', 'remove-frame', 'remove-background', 'fade')}
EDIT_OPS = ('recut', 'remove-frame', 'remove-background', 'fade')
EDITED = 'Edited for Wingsearch: '
EDITED_WORDS = (('recut', 'recut'), ('frame removed', 'remove-frame'), ('background removed', 'remove-background'),
                ('edges softened', 'fade'))


def places(value):
    """Places on a page, as a record's cut names them: [[x, y], ...] in whole pixels."""
    return (isinstance(value, list) and len(value) > 0
            and all(isinstance(place, list) and len(place) == 2 and all(isinstance(n, int) and not isinstance(n, bool) and n >= 0 for n in place)
                    for place in value))


# The settings of a cut (scripts/plates/cut-plate.py): a quarter turn for a plate bound sideways, a
# box of the page, the cutter's own three numbers, and for a bird in a painted scene the places in
# a wash that is left out with the paper (with how near to its colours still counts), the
# places in a pale part of the bird that is kept, and rectangles of the page whose drawing is left
# out like the paper (a mark of the print, such as a figure number of the caption or the painter's initials,
# or a piece of the scene that the wash step left).
CUT = {'turn': lambda value: value in (90, 180, 270),
       'box': lambda value: isinstance(value, list) and len(value) == 4 and all(isinstance(n, int) and n >= 0 for n in value)
       and value[0] < value[2] and value[1] < value[3],
       'threshold': lambda value: isinstance(value, (int, float)) and 0 < value < 255,
       'minArea': lambda value: isinstance(value, float) and 0 < value < 1,
       'holeArea': lambda value: isinstance(value, float) and 0 < value <= 1,
       'wash': places,
       'washTolerance': lambda value: isinstance(value, (int, float)) and not isinstance(value, bool) and 0 < value < 255,
       'white': places,
       'leaveOut': lambda value: isinstance(value, list) and bool(value) and all(CUT['box'](box) for box in value)}


def latest_year(date):
    """The latest year a printed date allows, or None for a date that names no year."""
    for pattern, year in ((r'(\d{4})', lambda m: int(m.group(1))),
                          (r'\d{4}–(\d{4})', lambda m: int(m.group(1))),
                          (r'c\. (\d{4})', lambda m: int(m.group(1))),
                          (r'(\d{4})s', lambda m: int(m.group(1)) + 9),
                          (r'(\d\d)th century', lambda m: int(m.group(1)) * 100),
                          (r'before (\d{4})', lambda m: int(m.group(1)))):
        match = re.fullmatch(pattern, date or '')
        if match:
            return year(match)
    return None


def webp_size(data):
    """Canvas size of a WebP with the extended header, which is what an image with alpha has."""
    if data[:4] != b'RIFF' or data[8:16] != b'WEBPVP8X':
        return None
    return (1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little'))


def picture_size(data):
    """Size of a WebP as the cutter writes one: with the extended header where the picture has transparency, and as
    plain lossy data where every pixel of it is drawn (a larger picture is the bird's box alone, and a plate with a
    ground behind its bird fills that box)."""
    if data[:4] == b'RIFF' and data[8:16] == b'WEBPVP8 ' and data[23:26] == b'\x9d\x01\x2a':
        return (int.from_bytes(data[26:28], 'little') & 0x3fff, int.from_bytes(data[28:30], 'little') & 0x3fff)
    return webp_size(data)


def card_names():
    names = {}
    for name in ('master.json', 'hummingbirds.json'):
        for card in json.loads((ASSETS / 'data' / name).read_text()):
            names[str(card['id'])] = (card['Common name'], card['Scientific name'])
    return names


def text(value):
    return value.strip() if isinstance(value, str) else ''


def plain(words):
    """Words as they are compared: small letters, no quote marks, one space between them."""
    return re.sub(r'\s+', ' ', re.sub(r'[\'"“”‘’]', '', words.lower().replace('æ', 'ae')))


def quoted(record, name):
    """The words a record quotes for one thing, as a list."""
    entries = (record.get('read') or {}).get(name)
    return [text(entry.get('words')) for entry in entries if isinstance(entry, dict)] if isinstance(entries, list) else []


def from_a_book(record):
    return (record.get('source') or {}).get('name') == ARCHIVE


def drew(record):
    """Who the record says drew the plate: the names of its credit's first line.

    None where that line does not say: it ends "and others", or names nobody ("artist not named").

    The line is cut into names at ", " and at " and ". A name that holds either (a "Jr." after a
    comma, a firm of two names) would be read as two people, and its record refused for want of a
    year of death for each half. That errs to the safe side, and no credit of the record is such a
    name; the first that is needs a rule here, and the same rule in the data test's own reckoning.
    """
    credit = text(record.get('artist'))
    names = [name.strip() for name in re.split(r', | and ', credit)]
    return None if credit == ARTIST_NOT_NAMED or not credit or names[-1] == 'others' else names


def last_counted(record, people):
    """Whom the line under the credit names on the artist ground, of `people` (pairs of a name and a year of death).

    Where the record says who drew the plate, the line counts those who drew it, and names the one of
    them who died last. Someone else the source names beside them, the author of the plate's book for
    one, is counted only where the record names no one who drew the plate: then the line counts
    everyone. None where none of `people` is counted.
    """
    names = drew(record)
    counted = [person for person in people if names is None or person[0] in names]
    return max(counted, key=lambda person: person[1]) if counted else None


def too_late(ground):
    """What a year of death that is too late for the ground is, in the message's words."""
    return 'less than 100 years ago' if ground == 'artist' else f'which is later than {DIED_BY[ground]}'


def published_problems(record):
    """The year of publication of a plate on the ground 'died-by-1955': one year or a span of years, the latest before 1929.

    Not "c.", not a year in brackets, not "before": the year is one that was read, and "read.date" quotes it."""
    date, latest = text(record.get('date')), (record.get('evidence') or {}).get('latest')
    if not date:
        return [f'"date": the year the plate was published, which the ground {DIED_BY_1955} rests on']
    if not re.fullmatch(r'(?:\d{4}–)?\d{4}', date):
        return [f'"date": {date!r} is not a year, or a span of years, of publication that was read: the ground {DIED_BY_1955} '
                f'takes no "c.", no year in brackets and no "before"']
    year = latest_year(date)
    if latest != year:
        return [f'"evidence.latest": {latest!r} is not the latest year of {date!r}, which is {year}']
    if year >= PUBLISHED_BEFORE:
        return [f'"evidence.latest": published in {year}, not before {PUBLISHED_BEFORE}']
    return []


# Someone the plate prints beside the one who painted or drew it, who put it on stone or engraved it,
# and whose year of death no fetched page gives: named in the record, and nothing is made up for the
# year. The one who painted or drew the picture decides the ground. A year that was read goes under
# "read.died" like anyone's, and one later than the ground allows keeps the plate out.
YEAR_NOT_READ = 'year not read'


def others_problems(record):
    """"evidence.others": who else the plate prints, what each did, and that the year of death was not read."""
    others = (record.get('evidence') or {}).get('others')
    if others is None:
        return []
    if not (isinstance(others, list) and others and all(
            isinstance(other, dict) and text(other.get('who')) and text(other.get('what')) and other.get('died') == YEAR_NOT_READ
            for other in others)):
        return [f'"evidence.others": who else the plate prints, as [{{"who": ..., "what": ..., "died": "{YEAR_NOT_READ}"}}]; '
                f'a year of death that was read goes under "read.died"']
    found = []
    lettering = plain(' | '.join(text(entry.get('words')) for entry in (record.get('read') or {}).get('artist') or []
                                 if isinstance(entry, dict) and entry.get('on') == 'plate'))
    years = {entry.get('who') for entry in (record.get('read') or {}).get('died') or [] if isinstance(entry, dict)}
    for other in others:
        if plain(other['who'].strip().split(' ')[-1]) not in lettering:
            found.append(f'"read.artist": the lettering of the plate, marked "on": "plate", does not name {other["who"]}, '
                         f'whom "evidence.others" names')
        if other['who'] in years or other['who'] in (drew(record) or []):
            found.append(f'"evidence.others": {other["who"]} has a year of death under "read.died" or is named in the credit '
                         f'as one who drew the plate, and is not somebody whose year was not read')
    return found


def ground_problems(record):
    """What the record's ground still needs, each naming the field."""
    ground = record.get('ground')
    evidence, says = record.get('evidence') or {}, record.get('pageSays') or {}
    statement, date = text(says.get('licence')), text(record.get('date'))
    if ground is None and record.get('licence') is not None:
        return []    # the plate rests on its licence alone: licence_problems()
    if ground not in GROUNDS:
        return [f'"ground": {ground!r} is none of {", ".join(GROUNDS)}']

    if ground == CC0:
        return cc0_problems(record)
    if ground == MADE_BY_1849:
        return made_problems(record)

    found = []
    if not text(evidence.get('read')):
        found.append('"evidence.read": where the year the ground rests on was read')

    if ground in DIED_BY:
        last, died, names = text(evidence.get('last')), evidence.get('died'), evidence.get('names')
        if not last or not isinstance(died, int):
            found.append('"evidence.last" and "evidence.died": who of the artists died last, and the year')
        elif died > DIED_BY[ground]:
            found.append(f'"evidence.died": {last} died in {died}, {too_late(ground)}')
        # "The artist died more than 100 years ago" is said of the one the line names: who died last of
        # those who drew the plate (last_counted()). Nobody else the record has a year of death for may
        # have died later than that year allows either: read_problems() holds every year of "read.died".
        field, people = text(says.get('artist')), says.get('people') or []
        if names == 'one':
            if not (field == text(record.get('artist')) == last):
                found.append(f'"evidence.names": the source names {field!r} as the artist, which is not simply {last}; '
                             f'say who the names are ("review") or give the plate another ground')
            # "One" is said of the source's artist field as a whole. A record that has the life dates of
            # anyone else from it says with them that the field names more than one: two records came into
            # the pack as "one" whose page's field names a second person, the one who put the plate on stone
            # or engraved it. Whether the page has a second name is for the check of the fetched files, which reads it.
            elif [str(person[0]) for person in people if isinstance(person, list) and person] not in ([], [last]):
                found.append(f'"pageSays.people": the record has life dates of more than {last}, and "evidence.names" says that '
                             f'the source names one artist; where its artist field names several, each with life dates, '
                             f'the record says "linked" and the credit names them all')
        elif names == 'linked':
            if not people or ' / '.join(str(person[0]) for person in people) != field:
                found.append(f'"pageSays.people": the life dates of everyone in {field!r}, in that order')
            elif [last, died] != list(last_counted(record, people) or []):
                found.append(NOT_THE_LAST.format('pageSays.people'))
        elif names == 'printed':
            # The names are those the plate itself prints: who drew it and who put it on stone.
            listed = [person[0] for person in people if isinstance(person, list) and len(person) == 2]
            if not listed or len(listed) != len(people):
                found.append('"pageSays.people": everyone the plate prints as its artist, each with the year of death')
            elif [last, died] != list(last_counted(record, people) or []):
                found.append(NOT_THE_LAST.format('pageSays.people'))
            elif sorted(listed) != sorted(entry.get('who') for entry in (record.get('read') or {}).get('died') or []):
                found.append('"read.died": one entry for each person in "pageSays.people", and for nobody else')
            if not any(entry.get('on') == 'plate' for entry in (record.get('read') or {}).get('artist') or [] if isinstance(entry, dict)):
                found.append('"read.artist": the line the plate prints, marked "on": "plate"')
        elif names != 'review':
            found.append('"evidence.names": how every name the source gives is accounted for: "one", "linked", "review" or "printed"')
        if not field:
            found.append('"pageSays.artist": who the source names as the artist, in its own words')
        if evidence.get('painter') is not None:
            found.append(f'"evidence.painter": the {ground} ground has "evidence.last" and "evidence.died" for this')
        if ground == DIED_BY_1955:
            found += published_problems(record)
            found += others_problems(record)
        elif evidence.get('others') is not None:
            found.append(f'"evidence.others": for the ground {DIED_BY_1955}; beside {ground} everyone the plate prints is in "pageSays.people"')
        return found

    # The three grounds that rest on a year.
    latest, year = evidence.get('latest'), latest_year(date)
    if ground == 'old-publication' and not re.fullmatch(r'(?:\d{4}–)?\d{4}', date):
        found.append('"date": a year, or a span of years, of publication')
    elif year is None:
        found.append(f'"date": {date!r} names no year')
    elif latest != year:
        found.append(f'"evidence.latest": {latest!r} is not the latest year of {date!r}, which is {year}')
    elif ground == 'before-1870' and year >= MADE_BEFORE:
        found.append(f'"evidence.latest": made in {year}, not before {MADE_BEFORE}')
    elif ground == 'us-before-1929' and year >= US_PUBLISHED_BEFORE:
        found.append(f'"evidence.latest": published in {year}, not before {US_PUBLISHED_BEFORE}')
    elif ground == 'old-publication' and year > OLD_PUBLICATION_LATEST:
        found.append(f'"evidence.latest": published in {year}, which is not more than 140 years ago '
                     f'({OLD_PUBLICATION_LATEST} or earlier)')
    elif ground == 'printed-by-1849' and year > PRINTED_BY:
        found.append(f'"evidence.latest": printed in {year}, not by {PRINTED_BY}')

    if ground == 'before-1870' and not AUTHOR_DIED_100_YEARS_AGO.search(statement):
        found.append('"pageSays.licence": the source\'s statement that the author died more than 100 years ago')
    if ground == 'old-publication' and not AUTHOR_DIED_70_YEARS_AGO.search(statement):
        found.append('"pageSays.licence": the source\'s statement that the author died more than 70 years ago')
    if ground == 'us-before-1929' and evidence.get('publishedIn') != 'United States':
        found.append('"evidence.publishedIn": "United States", with where that was read in "evidence.read"')
    elif ground == 'us-before-1929' and from_a_book(record) and not PLACE_IN_THE_UNITED_STATES.search(' | '.join(quoted(record, 'publishedIn'))):
        found.append('"read.publishedIn": the words of the record of the book that name where it was published, a place in the '
                     'United States (New York, Philadelphia, Washington or Boston; another city is added to the import first)')
    if ground == 'printed-by-1849' and not re.fullmatch(r'\d{4}', date):
        found.append('"date": the one year the plate was in print, from the volume\'s title page')
    # A painter who is known to have died less than 100 years ago is said beside a ground that rests
    # on a year, so that the credit can say it too.
    painter = evidence.get('painter')
    if painter is not None:
        if not (isinstance(painter, dict) and text(painter.get('who')) and isinstance(painter.get('died'), int)):
            found.append('"evidence.painter": who painted the plate and the year of death, as {"who": ..., "died": ...}')
        elif not any(isinstance(entry, dict) and entry.get('who') == painter['who'] and entry.get('died') == painter['died']
                     and str(painter['died']) in text(entry.get('words')) for entry in (record.get('read') or {}).get('died') or []):
            found.append('"read.died": the words that give the year in "evidence.painter" for that person')
    return found


def made_problems(record):
    """What the ground 'made-by-1849' needs (answered on 16 December 2026): a drawing or a painting, made in 1849 or
    earlier, whose page states the public domain and of which the record quotes no print and no publication.

    Each of the four things is the plate's own page's: (a) its statement of the public domain ("pageSays.licence",
    as the import reads every page's statement of rights: a notice that no known restrictions exist is none); (b)
    its words that the sheet is a drawing or a painting ("read.made", each with its field), and the record says
    which of the two ("evidence.made"); (c) the year of making, or the span of years, in its date field ("date",
    "read.date" with the field "Date"), whose latest year is PRINTED_BY or earlier and stands under
    "evidence.latest", where the grounds that rest on a year hold theirs; (d) the record is of a file's page and
    not of a leaf of a book, and nothing it holds or quotes speaks of a publisher, a place or a year of a
    publication, or of a print. No year of a death is asked, and a record that gives one as what the ground rests
    on is refused: such a plate stands on a ground that rests on its makers. A licence does not stand beside it."""
    evidence, says, read = record.get('evidence') or {}, record.get('pageSays') or {}, record.get('read') or {}
    found, date = [], text(record.get('date'))
    if not text(evidence.get('read')):
        found.append('"evidence.read": where the year the ground rests on was read')
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"source.name": the ground {MADE_BY_1849} is for a drawing or a painting whose own page at {COMMONS} says '
                     f'what it is and when it was made; a leaf of a book is a print and stands on a ground of a print')
    if not PUBLIC_DOMAIN.search(text(says.get('licence'))):
        found.append(f'"pageSays.licence": the ground {MADE_BY_1849} rests on the page\'s own statement that the sheet is in the '
                     f'public domain; a notice that no known restrictions exist is none')
    made, entries = evidence.get('made'), read.get('made')
    if made not in MADE:
        found.append(f'"evidence.made": which of the two the sheet is ({" or ".join(MADE)}), as its own page says it in words')
    elif not (isinstance(entries, list) and entries and all(
            isinstance(entry, dict) and text(entry.get('words')) and text(entry.get('field')) and 'in' not in entry and 'on' not in entry
            for entry in entries)):
        found.append(f'"read.made": the words of the plate\'s own page that say that the sheet is a {made}, each with its field ("field")')
    elif not any(MADE_WORDS[made].search(entry['words']) for entry in entries):
        found.append(f'"read.made": the words quoted do not say that the sheet is a {made}: the ground {MADE_BY_1849} is for a sheet '
                     f'whose own page says in words that it is one')
    latest, year = evidence.get('latest'), latest_year(date)
    dated = ' | '.join(text(entry.get('words')) for entry in read.get('date') or [] if in_the_date_field(entry)) if isinstance(read.get('date'), list) else ''
    years = years_of(date)
    if not re.fullmatch(r'(?:\d{4}–)?\d{4}', date):
        found.append(f'"date": {date!r} is not a year, or a span of years, of making that was read: the ground {MADE_BY_1849} takes '
                     f'no "c.", no year in brackets and no "before"')
    elif latest != year:
        found.append(f'"evidence.latest": {latest!r} is not the latest year of {date!r}, which is {year}')
    elif year > PRINTED_BY:
        found.append(f'"evidence.latest": made in {year}, not by {PRINTED_BY}')
    elif not all(each in dated or (i > 0 and re.search(rf'{years[0]}\D{{1,3}}{each[2:]}(?!\d)', dated)) for i, each in enumerate(years)):
        found.append(f'"read.date": on the ground {MADE_BY_1849} the year of making, or each year of its span, is quoted from the '
                     f'date field of the plate\'s own page ("field": "Date"): no field of the page holds {date!r} so')
    if evidence.get('publishedIn') is not None or read.get('publishedIn') is not None or any(name in says for name in ('publisher', 'volume')):
        found.append(f'"evidence.publishedIn", "read.publishedIn", "pageSays.publisher" or "pageSays.volume": the record names a '
                     f'publisher or a place of publication, and the ground {MADE_BY_1849} is for a sheet of which the record quotes no '
                     f'print and no publication; a plate that was published stands on a ground of a print')
    spoken = next(((name, text(entry.get('words'))) for name, quotes in read.items() if isinstance(quotes, list)
                   for entry in quotes if isinstance(entry, dict) and PRINT_OR_PUBLICATION.search(text(entry.get('words')))), None)
    if spoken:
        found.append(f'"read.{spoken[0]}": the words quoted speak of a print or of a publication ({spoken[1]!r}), and the ground '
                     f'{MADE_BY_1849} is for a sheet of which the record quotes no print and no publication')
    if any(evidence.get(name) is not None for name in ('last', 'died', 'names', 'painter', 'others')) or read.get('died') is not None:
        found.append(f'"evidence.last", "evidence.died", "evidence.names", "evidence.painter", "evidence.others" or "read.died": the '
                     f'ground {MADE_BY_1849} asks no year of a death and rests on none; a plate whose maker\'s year of death was read '
                     f'stands on a ground that rests on its makers ({", ".join(DIED_BY)})')
    if record.get('licence') is not None:
        found.append(f'"licence": the ground {MADE_BY_1849} stands alone: a sheet whose page states a licence that asks for credit '
                     f'is told by that licence, on a ground that takes one beside it or on the licence alone')
    return found


def cc0_problems(record):
    """What the CC0 ground needs: the page's statement of CC0 1.0, quoted, and who made the picture.

    CC0 is the maker's own word that they give up their rights in the picture. So the record names the
    maker, who is one of those the credit's first line names, and the page states CC0 and no licence
    that asks for credit beside it (licence_problems() refuses a page that states one without the record
    holding it, and a record cannot hold both)."""
    evidence, says = record.get('evidence') or {}, record.get('pageSays') or {}
    found, maker = [], text(evidence.get('maker'))
    if not text(evidence.get('read')):
        found.append('"evidence.read": where the page\'s statement of CC0 was read')
    if not maker:
        found.append('"evidence.maker": who made the picture and gave up their rights in it, as the page names them')
    elif maker not in (drew(record) or []):
        found.append(f'"evidence.maker": {maker} is not one of those the credit names as having made the picture ("artist")')
    if not CC0_STATED.search(text(says.get('licence'))):
        found.append('"pageSays.licence": the page\'s own statement of CC0')
    if not any(CC0_NAMED_WHOLE.search(words) for words in quoted(record, 'cc0')):
        found.append('"read.cc0": the words of the page that state CC0 1.0, with its version or the address of its text')
    if record.get('licence') is not None:
        found.append('"licence": a picture whose maker gave up their rights in it with CC0 is under no licence that asks '
                     'for credit; a page that states both does not say clearly what the picture is under')
    if 'by' in (record.get('scan') or {}):
        found.append('"scan.by": the page names somebody else the file comes from, which speaks against the picture being '
                     'its maker\'s to give up: such a plate stays out of the pack')
    return found


def port_at(words, at, pattern):
    """The port that stands in the words from `at` on, and where it ends: (None, at) where there is none."""
    match = pattern.match(words, at)
    if not match:
        return None, at
    said = match.groupdict()
    code, name = said.get('code') or said.get('bracket') or said.get('small'), said.get('name')
    if code:
        no_port = code.lower() in NO_PORT or (said.get('code') and code.lower() in NO_PORT_IN_A_TAG)
        return (None if no_port else code.upper()), match.end()
    rest = name.split()
    while rest and rest[0].lower() in NO_PORT:
        rest = rest[1:]
    return ' '.join(rest) or None, match.end()


def offers_in(words):
    """Every Creative Commons licence that asks for credit named in the words, with the versions it is named
    with, in the order the words have them: {short name: [version, ...]}. A version is None where the words
    give none, and a port is part of the version ("2.0 DE", "2.0 Germany"), so a ported licence is another
    licence than the one without."""
    offers = {}
    for pattern, after in ((LICENCE_TAG, AFTER_A_NAME), (LICENCE_WORDS, AFTER_A_NAME), (LICENCE_ADDRESS, AFTER_AN_ADDRESS)):
        for match in pattern.finditer(words):
            said = [word.lower() for word in re.findall(r'Non-?Commercial|No-?Deriv|Share[- ]?Alike|NC|ND|SA', match.group(1), re.I)]
            parts = [part for part, begins in LICENCE_PARTS if any(word.startswith(begins) for word in said)]
            name, version, versions = '-'.join(['CC BY'] + parts), match.group(2), []
            at = match.end()
            while version:
                port, at = port_at(words, at, after)
                versions.append(' '.join(filter(None, [version, port])))
                more = NEXT_VERSION.match(words, at)
                version, at = (more.group(1), more.end()) if more else (None, at)
            for version in versions or [None]:
                if version not in offers.setdefault(name, []):
                    offers[name].append(version)
    return offers


def version_of_an_offer(versions):
    """Which version a picture is taken under where its page offers one licence under several: 4.0 where it is
    among them, and the newest of them otherwise. `versions` are plain versions ("3.0"), none of them a port."""
    return NEWEST_SHARE_ALIKE[1] if NEWEST_SHARE_ALIKE[1] in versions else max(versions, key=float)


def licences_in(words):
    """Every Creative Commons licence that asks for credit that the words state: [short name, version or None].

    The plain versions that the words offer one licence under are one offer, and state one version of it
    (version_of_an_offer()). A statement without a version, and a ported one, each stand for themselves."""
    found = []
    for name, versions in offers_in(words).items():
        unported = [version for version in versions if version and not ported([name, version])]
        if unported:
            found.append([name, version_of_an_offer(unported)])
        found += [[name, version] for version in versions if version not in unported]
    return found


def kept_out(licence):
    """Whether the licence keeps commercial use back (NC) or allows no changed picture (ND)."""
    return any(part in KEPT_OUT for part in licence[0].split('-')[1:])


def ported(licence):
    """Whether more than a version stands after the licence's name: a port, or whatever else the page wrote there."""
    return ' ' in (licence[1] or '')


def names(words, name):
    """Whether the words hold the name whole: in whole words, and not as a part of a longer name.

    A page breaks its lines where it likes, so any white space stands between the name's words. A
    word with a capital directly before or after the name makes a longer name of it ("Library" in
    "the Biodiversity Heritage Library" is not that library's name)."""
    for match in re.finditer(r'\s+'.join(re.escape(part) for part in name.split()), words):
        before, after = words[:match.start()], words[match.end():]
        inside_a_word = re.search(r'\w$', before) or re.match(r'\w', after)
        word_before, letter_after = re.search(r'(\S+)\s+$', before), re.match(r'\s+(\S)', after)
        longer = ((word_before and word_before.group(1)[0].isupper() and word_before.group(1)[-1].isalnum())
                  or (letter_after and letter_after.group(1).isupper()))
        if not inside_a_word and not longer:
            return True
    return False


def title(licence):
    return ' '.join(part for part in licence if part)


def offered_under(name, version):
    """The licence this site's picture goes out under, where its source's licence asks for one: (short name,
    version), or None for a licence without ShareAlike.

    A ShareAlike licence asks that a changed picture is offered under ShareAlike too. Where the text of the
    source's version lets a changed work go out under a later version ("later" in ALLOWED_LICENCES), this
    site's picture goes out under the newest; where it does not, under the source's own version."""
    if name != SHARE_ALIKE:
        return None
    if (name, version) == NEWEST_SHARE_ALIKE or ALLOWED_LICENCES[(name, version)].get('later'):
        return NEWEST_SHARE_ALIKE
    return (name, version)


def held_words(quotes, value):
    """Whether one of the quoted words holds the value as it is written, whatever white space stands between its words."""
    wanted = r'\s+'.join(re.escape(part) for part in value.split())
    return any(re.search(wanted, words) for words in quotes)


def confirmed_problems(record, mine, speaks, by_field):
    """What a licence that the page's box states and the review of the upload confirms still needs, beside the
    plate's own ground ("licence.confirmed": "review", answered on 14 December 2026).

    The page states the licence in its licence box and in no holder's own words, and the review of the upload says
    that this licence was confirmed at the place the file came from. The record quotes both under "read.licence",
    each with its field, and both name the record's licence with its version; the licence's author is the name
    the page's author field gives. The plate stands on a ground that rests on years that were read: not on a
    ground that asks for the source's own word, not on a maker's waiver, and never on the licence alone, which is
    another rule. A record has this form or the form for an account, never both."""
    licence, found = record['licence'], []
    if licence['confirmed'] not in CONFIRMED:
        return ['"licence.confirmed": "review", where the page states the licence in its licence box and the review of the '
                'upload says that this licence was confirmed at the place the file came from; left out otherwise']
    if licence.get('holder') is not None:
        found.append('"licence.confirmed": the record also says that the page names the holder only as the account '
                     '("licence.holder"), whose licence stands in the holder\'s own words. A record has one of the two forms')
    elif speaks:
        found.append('"licence.confirmed": the words quoted are "I, the copyright holder of this work": a page with a holder\'s '
                     'own words has the form for those words, and not this one')
    if licence.get('of') is not None:
        found.append('"licence.confirmed": the form is for a scan whose page states the licence in its box; a person\'s own '
                     'picture ("licence.of": "picture") rests on its licence alone')
    ground = record.get('ground')
    if ground is None:
        found.append('"ground": a licence that the page\'s box states and the review confirms stands in a record beside the '
                     'plate\'s own ground. A plate on a licence alone is another rule, and its record has no "licence.confirmed"')
    elif ground in NEED_THE_SOURCES_WORD + (CC0,):
        found.append(f'"ground": the ground {ground} rests on the source\'s own word, and this page states a licence and '
                     f'nothing else of rights. A licence that the review confirms stands beside a ground that rests on years '
                     f'that were read')
    entries = [entry for entry in (record.get('read') or {}).get('licence') or [] if isinstance(entry, dict)]
    review = [text(entry.get('words')) for entry in entries if REVIEW_FIELD.search(text(entry.get('field')))]
    box = [text(entry.get('words')) for entry in entries
           if LICENCE_BOX_FIELD.search(text(entry.get('field'))) and not REVIEW_FIELD.search(text(entry.get('field')))]
    barred = [title(named) for words in box + review for named in licences_in(words) if kept_out(named)]
    if barred:
        found.append(f'"read.licence": the box or the review names {", ".join(barred)}. A licence that keeps commercial use '
                     f'back (NC) or allows no changed picture (ND) stays out of the pack')
    if not any(licences_in(words) == [mine] for words in box):
        found.append(f'"read.licence": the words of the page\'s licence box that state {title(mine)}, with their field ("field": '
                     f'"Licensing", or whatever the page calls its licence box)')
    if not review:
        found.append('"read.licence": the words of the review of the upload that say that the licence was confirmed at the place '
                     'the file came from, with their field ("field": "Flickr review", or whatever the page calls the review). '
                     'The box\'s words alone do not let a licence stand beside a ground')
    for words in review:
        named = licences_in(words)
        if not WAS_CONFIRMED.search(words):
            found.append('"read.licence": the review\'s quoted words do not say that the licence was confirmed')
        elif TAKES_BACK.search(words):
            found.append(f'"read.licence": the review\'s quoted words hold {TAKES_BACK.search(words).group(0)!r}, a word that takes a '
                         f'confirmation back: a review that does not confirm the licence lets no licence stand beside a ground. '
                         f'The record quotes the words that say that the licence was confirmed, and no more')
        elif named != [mine]:
            found.append(f'"read.licence": the review\'s words name {", ".join(map(title, named)) or "no licence with its version"}, '
                         f'and the record says {title(mine)}. The review confirms the licence that the box states and the '
                         f'record has, with its version')
    if not by_field:
        found.append(f'"read.licenceAuthor": the words of the page\'s author field that name {licence["author"].strip()} (with '
                     f'"field": "Author", or whatever the page calls that field): the licence\'s author is the name that field gives')
    return found


def licence_problems(record, held=False):
    """What the plate's licence still needs, each naming the field, and what keeps a licence out.

    A licence that asks for credit is in the record ("licence") with its short name, its version, the
    address of its text and whom it asks to be named; "read" quotes the page for the licence and for
    that name. The licence has to be one the site owner allowed, and the page has to state that one
    licence and no other that asks for credit; the GNU Free Documentation License beside it is quoted
    too. A plate that is held back may be held for what its page states."""
    licence, read = record.get('licence'), record.get('read') or {}
    statement = text((record.get('pageSays') or {}).get('licence'))
    stated = licences_in(statement)
    barred = [title(named) for named in stated if kept_out(named)]
    if barred and not held:
        return [f'"pageSays.licence": the page states {", ".join(barred)}. A licence that keeps commercial use back (NC) '
                f'or allows no changed picture (ND) stays out of the pack; hold the plate back ("held" in decisions.json)']
    if licence is None:
        if stated and not held:
            return [f'"pageSays.licence": the page states {", ".join(map(title, stated))}, a licence that asks for credit, and '
                    f'the record has no "licence". Give it the licence\'s name, version, address and whom it asks to be '
                    f'named, or hold the plate back ("held" in decisions.json)']
        return []
    if not isinstance(licence, dict):
        return ['"licence": ' + '; '.join(f'"{field}", {what}' for field, what in LICENCE_FIELDS)]
    found = [f'"licence.{field}": {what}' for field, what in LICENCE_FIELDS if not text(licence.get(field))]
    if found:
        return found
    known = [field for field, what in LICENCE_FIELDS] + list(LICENCE_BESIDES)
    unknown = [field for field in licence if field not in known]
    if unknown:
        return [f'"licence.{unknown[0]}": not something a licence\'s entry holds, which are {", ".join(known)}']

    mine = [licence['name'].strip(), licence['version'].strip()]
    listed = ', '.join(title(allowed) for allowed in ALLOWED_LICENCES)
    if any(kept_out(named) for named in licences_in(title(mine))):
        return [f'"licence": {title(mine)} keeps commercial use back (NC) or allows no changed picture (ND). Such a licence '
                f'stays out of the pack, whatever else the record says']
    allowed = ALLOWED_LICENCES.get(tuple(mine))
    if allowed is None:
        return [f'"licence": {title(mine)} is not a licence the site owner has allowed, which are {listed}. A licence is '
                f'allowed by version, by listing it in ALLOWED_LICENCES once its text has been read']
    if licence['url'].strip() != allowed['url']:
        found.append(f'"licence.url": the text of {title(mine)} is at {allowed["url"]}')

    # What the page states: this licence, with its version, and no other licence that asks for credit.
    # (A page that offers one licence under several versions states one of them: version_of_an_offer().)
    another_text = ('. A ported licence is the licence as the law of one country has it: another text at another '
                    'address, and ALLOWED_LICENCES lists none')
    quoted_licence = [text(entry.get('words')) for entry in read.get('licence') or [] if isinstance(entry, dict)]
    if not held:
        offer = offers_in(statement).get(mine[0]) or []
        if not stated:
            found.append(f'"pageSays.licence": the source\'s own statement of {title(mine)}')
        elif any(named[1] is None for named in stated):
            found.append(f'"pageSays.licence": the page states {", ".join(map(title, stated))} and gives no version. Which '
                         f'licence the plate is under is not clear, and such a plate stays out of the pack')
        elif stated != [mine] and [named[0] for named in stated] == [mine[0]] and mine[1] in offer:
            found.append(f'"licence.version": the page offers {mine[0]} under {", ".join(offer)}. Such a picture is taken under '
                         f'{NEWEST_SHARE_ALIKE[1]} where that is among them and under the newest of them otherwise, which is '
                         f'{stated[0][1]}; the record says {mine[1]}')
        elif stated != [mine]:
            found.append(f'"pageSays.licence": the page states {", ".join(map(title, stated))}, and the record says '
                         f'{title(mine)}. A page that states another licence, or a second one beside it, does not say '
                         f'clearly which one the plate is under, and such a plate stays out of the pack'
                         + (another_text if any(map(ported, stated)) else ''))
        # CC0 beside the licence. The maker's waiver of every right and a licence that asks for credit are
        # two answers to what the picture is under. A picture under CC0 comes in on that ground, which
        # stands before every licence ("Public domain first"), and cc0_problems() refuses its page for a
        # licence beside it; so the page is unclear whichever way the record is written.
        if CC0_STATED.search(statement) or any(CC0_STATED.search(words) for words in quoted_licence):
            found.append(f'"pageSays.licence": the page states CC0 beside {title(mine)}. A picture whose maker gave up their '
                         f'rights in it with CC0 is under no licence that asks for credit, and comes in on the ground "cc0" '
                         f'before any licence; a page that states both does not say clearly what the picture is under, and '
                         f'such a plate stays out of the pack')
        if GFDL.search(statement) and not any(GFDL.search(words) for words in quoted_licence):
            found.append(f'"read.licence": the page also offers the picture under the GNU Free Documentation License '
                         f'("pageSays.licence"). It is taken under {title(mine)}, and the record quotes both statements: the '
                         f'page\'s words for the GNU Free Documentation License are not among the words quoted')

    # The page's words for the licence, and for whom it asks to be named.
    named = licences_in(' | '.join(quoted_licence))
    if quoted_licence and all(quoted_licence):
        others = [name for name in named if name != mine]
        if others:
            found.append(f'"read.licence": the quoted words name {", ".join(map(title, others))}, and the record says '
                         f'{title(mine)}. Words that name another licence, or none with its version, do not say clearly '
                         f'which one the plate is under' + (another_text if any(map(ported, others)) else ''))
        elif mine not in named:
            found.append(f'"read.licence": the words of the page that name {title(mine)}, with its version')
    author = licence['author'].strip()
    entries = [entry for entry in read.get('licenceAuthor') or [] if isinstance(entry, dict)]
    credited = [text(entry.get('words')) for entry in entries]
    if credited and all(credited) and not any(names(words, author) for words in credited):
        found.append(f'"read.licenceAuthor": the words of the page that name {author}, whom the record '
                     f'says the licence asks to be named: the name whole, and not a part of a longer name')

    # Whose work the licence is of, and whom it asks to be named. A person's own picture, and any file
    # whose licence stands in its holder's own words ("I, the copyright holder of this work"), is
    # credited to whom the page's author field names; or to the account that put the file there
    # where the page names the holder in no other way, and then only if nothing on the page speaks
    # against that.
    of, holder = licence.get('of'), licence.get('holder')
    # The page speaks as the holder and names the holder only as the account, and the plate itself is in
    # the public domain on a ground that the record shows: the record holds the ground and the licence together.
    grounded = holder in HOLDERS and of is None and record.get('ground') in GROUNDS and record.get('ground') != CC0
    speaks = any(THE_HOLDER_SPEAKS.search(words) for words in quoted_licence)
    by_field = any(AUTHOR_FIELD.search(text(entry.get('field'))) and names(text(entry.get('words')), author) for entry in entries)
    if of is not None and of not in LICENCE_OF:
        found.append('"licence.of": whose work the licence is of: "picture" for a person\'s own picture; a licence '
                     'without the field is of a scan that a library, another holder or a person offers')
    if holder is not None and holder not in HOLDERS:
        found.append('"licence.holder": "account", where the page names the holder of the copyright only as the account '
                     'that put the file there; left out otherwise')
    elif holder is None:
        if (of == 'picture' or speaks) and credited and all(credited) and not by_field:
            whose = ('A person\'s own picture' if of == 'picture' else
                     'A file whose licence stands in the words "I, the copyright holder of this work"')
            found.append(f'"read.licenceAuthor": the words of the page\'s author field that name {author} (with "field": '
                         f'"Author", or whatever the page calls that field). {whose} is credited to whom that field names; '
                         f'where the page names the holder of the copyright only as the account that put the file there, '
                         f'the record says so ("licence.holder": "account")')
    else:
        own_work = any(OWN_WORK.search(words) for words in quoted(record, 'ownWork'))
        if not speaks:
            found.append('"read.licence": the page\'s words "I, the copyright holder of this work", in which the licence '
                         'stands where the page names the holder only as the account that put the file there')
        if grounded and not own_work and 'by' not in (record.get('scan') or {}):
            # The plate stands on a ground of its own. The page then either says that the file is the
            # uploader's own work, or gives the library the scan comes from, and the credit names it.
            found.append('"scan.by": the library the page gives as the scan\'s source, quoted under "read.scanBy" (or '
                         '"read.ownWork": the words of the page\'s source field that say that the file is the uploader\'s '
                         'own work, where the page gives no library)')
        elif not grounded and not own_work:
            found.append('"read.ownWork": the words of the page\'s source field that say that the file is the '
                         'uploader\'s own work')
    # The page states the licence in its licence box, and the review of the upload confirms it: the record
    # holds the plate's own ground and the licence together ("licence.confirmed": "review").
    if 'confirmed' in licence:
        found += confirmed_problems(record, mine, speaks, by_field)
    # What speaks against it, as on the page of the Black Vulture's plate (README): a public-domain
    # statement beside the licence, somebody else the file comes from. Both fall where the plate itself
    # stands on a ground (answered on 10 December 2026): the ground carries the plate, and the credit
    # names the library, the account and the licence the page states.
    if not held and not grounded and (of == 'picture' or holder is not None):
        whom = 'the account\'s own to license' if holder is not None else 'the own work of the one the record names'
        unclear = (f'. That speaks against the file being {whom}: the page does not say '
                   f'clearly whom the licence asks to be named, and such a plate stays out of the pack')
        if of == 'picture' and record.get('ground') is not None:
            found.append('"ground": a person\'s own picture ("licence.of": "picture") rests on its licence alone, and this '
                         'record names a ground on which it would be in the public domain' + unclear)
        elif ((PUBLIC_DOMAIN.search(statement) or PUBLIC_DOMAIN_BESIDE_A_LICENCE.search(statement))
              and not CC0_STATED.search(statement)):
            found.append('"pageSays.licence": the page states beside the licence that the picture is in the public domain' + unclear)
        if 'by' in (record.get('scan') or {}):
            found.append('"scan.by": the page names somebody else the file comes from' + unclear)

    # The title and the copyright notice, where the page gives them: the licences ask for both to be kept.
    for field, what in (('title', 'the title the page gives the picture'), ('notice', 'the copyright notice the page carries')):
        if field not in licence:
            continue
        value, quotes = text(licence[field]), quoted(record, 'licence' + field.capitalize())
        if not value or (field == 'notice' and not COPYRIGHT.search(value)):
            found.append(f'"licence.{field}": {what}, as it is written there; leave the field out where the page has none')
        elif quotes and not held_words(quotes, value):
            found.append(f'"read.licence{field.capitalize()}": the words of the page that hold {what}, "{value}", as the record writes it')

    # ShareAlike: under which licence this site's picture goes out, by the rule, and which freer
    # pictures of the bird were looked at first.
    offered = offered_under(*mine)
    if offered is None:
        if 'offered' in licence:
            found.append(f'"licence.offered": for a picture under a ShareAlike licence only. {title(mine)} asks for credit, and '
                         f'for no licence on a changed picture')
    else:
        if text(licence.get('offered')) != title(offered):
            why = ('the newest version, because the text of ' + title(mine) + ' lets a changed work go out under a later version'
                   if offered != tuple(mine) else 'that same version')
            found.append(f'"licence.offered": "{title(offered)}", the licence this site\'s picture is offered under. For a '
                         f'picture under {title(mine)} the rule gives {why}, and nothing else is taken')
        if not text(licence.get('freer')):
            found.append('"licence.freer": one line on which freer pictures of the bird were looked at (public domain and CC0 '
                         'first, then CC BY) and why none was taken. A picture under a ShareAlike licence comes in only where '
                         'none of those fits the bird')
    if 'freer' in licence and not text(licence['freer']):
        found.append('"licence.freer": empty; leave the field out, or say which freer pictures of the bird were looked at')
    return found


def fetched_problems(record):
    """The two files the plate was fetched as: the page and the rendition the picture was cut from."""
    found, fetched = [], record.get('fetched') or {}
    for name, what in (('page', 'the scan\'s page'), ('rendition', 'the file the picture was cut from')):
        entry = fetched.get(name) or {}
        if not ADDRESS.fullmatch(text(entry.get('address'))) or not SHA256.fullmatch(text(entry.get('sha256'))):
            found.append(f'"fetched.{name}": the address {what} was fetched from and the SHA-256 of what came back')
        elif '//thumb.wikimedia.org/' in entry['address']:
            found.append(f'"fetched.{name}.address": a file of thumb.wikimedia.org is not taken')
    if not found and (record.get('source') or {}).get('name') == COMMONS and fetched['page']['address'] != (record.get('scan') or {}).get('page'):
        found.append('"fetched.page.address": not the scan\'s page')
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    if not found and (record.get('source') or {}).get('name') == ARCHIVE and item:
        # The page of a plate from a book at the Archive is the book's record there; the picture is the leaf's.
        if fetched['page']['address'] != f'https://archive.org/metadata/{item.group(1)}':
            found.append('"fetched.page.address": not the record of the book at the Internet Archive (https://archive.org/metadata/<item>)')
        if not re.fullmatch(rf'https://[\w.-]+\.archive\.org/BookReader/BookReaderImages\.php\?id={re.escape(item.group(1))}&\S+', fetched['rendition']['address']):
            found.append('"fetched.rendition.address": not a picture of a leaf of that book')
    return found


def read_problems(record):
    """Where each thing the site shows was read: an entry for everything shown, and nothing for what is not."""
    found, read = [], record.get('read') or {}
    evidence = record.get('evidence') or {}
    shown = {'artist': True, 'date': text(record.get('date')) != YEAR_NOT_KNOWN, 'work': 'work' in record,
             'died': record.get('ground') in DIED_BY or 'painter' in evidence,
             'also': 'also' in record, 'scanBy': 'by' in (record.get('scan') or {}),
             'licence': record.get('licence') is not None, 'licenceAuthor': record.get('licence') is not None,
             'licenceTitle': isinstance(record.get('licence'), dict) and 'title' in record['licence'],
             'licenceNotice': isinstance(record.get('licence'), dict) and 'notice' in record['licence']}
    for name in READ:
        entries = read.get(name)
        if shown[name] and not (isinstance(entries, list) and entries
                                and all(isinstance(entry, dict) and text(entry.get('words')) for entry in entries)):
            found.append(f'"read.{name}": the words of a fetched page that state it')
        elif not shown[name] and entries is not None:
            found.append(f'"read.{name}": words for something the record does not show')
    for name in READ_BESIDES:
        entries = read.get(name)
        if entries is not None and not (isinstance(entries, list) and entries
                                        and all(isinstance(entry, dict) and text(entry.get('words')) for entry in entries)):
            found.append(f'"read.{name}": the words of a fetched page')
    # Words can be read on the picture of the plate itself (the artist's line, the name under the bird).
    for name, entries in read.items():
        for entry in entries if isinstance(entries, list) else []:
            if isinstance(entry, dict) and 'on' in entry and entry['on'] != 'plate':
                found.append(f'"read.{name}": "on" says that the words are printed on the plate, and is "plate" or left out')
    scan = record.get('scan') or {}
    if 'by' in scan and not text(scan['by']):
        found.append('"scan.by": empty; leave the field out where the page names no institution')
    if 'cite' in scan and not (text(scan['cite']) and 'by' in scan):
        found.append('"scan.cite": the citation the institution in "scan.by" asks for')
    if not found:
        found += shown_problems(record)
    # A leaf whose printed name the scan cuts off says so in a note of its own (answered on 17 December 2026), and stands
    # without a name quoted as read on the plate: name_cut_off() is the one more case of this sentence.
    if from_a_book(record) and not unlettered(record) and not name_cut_off(record) and not any(
            isinstance(entry, dict) and entry.get('on') == 'plate' and text(entry.get('words'))
            for entry in read.get('name') or [] if isinstance(read.get('name'), list)):
        found.append(f'"read.name": the name the plate prints for its bird, marked "on": "plate"; a leaf that letters no name says so '
                     f'in a note ("{NAME_TIE_UNLETTERED}"), with the name its own book gives the bird; a leaf whose printed name '
                     f'the scan cuts off says so in a note ("{PRINTED_NAME_CUT_OFF}"), with the name the leaf of text beside the '
                     f'plate gives it')
    if record.get('ground') == DIED_BY_1955 and not found:
        # Both years of this ground are read on a fetched page, and the record says on which: a field of
        # the plate's own page, another fetched page ("in": its address), or the plate itself ("on").
        # A record that says "year not known" quotes no year: it has no "read.date" to look through here, and the
        # notes' check names the ground, which rests on the year.
        for name in ('died', 'date'):
            if not all(text(entry.get('field')) or text(entry.get('in')) or entry.get('on') == 'plate' for entry in read.get(name) or []):
                found.append(f'"read.{name}": where each year was read: the field of the plate\'s own page ("field"), the '
                             f'address of another fetched page ("in"), or the plate itself ("on": "plate")')
    if record.get('ground') in DIED_BY and not found:
        years = [(entry.get('who'), entry.get('died')) for entry in read['died']]
        unread = [name for name in drew(record) or [] if name not in dict(years)]
        if not any(entry.get('who') == evidence.get('last') and entry.get('died') == evidence.get('died')
                   and str(evidence.get('died')) in entry['words'] for entry in read['died']):
            found.append('"read.died": the words that give the year in "evidence.died" for the person in "evidence.last"')
        elif any(not isinstance(died, int) for who, died in years):
            found.append('"read.died": the year of death of each person, as a number under "died"')
        elif unread:
            found.append(f'"read.died": the year of death of {unread[0]}, whom the credit names as the one who drew the plate')
        elif [evidence.get('last'), evidence.get('died')] != list(last_counted(record, years) or []):
            found.append(NOT_THE_LAST.format('read.died'))
        else:
            # The line names one of those who drew the plate. A year the record holds for anyone else,
            # the author of the plate's book for one, still keeps the plate off this ground when it is
            # too late: nothing comes onto the ground by being left out of the line.
            found += [f'"read.died": {who} died in {died}, {too_late(record["ground"])}'
                      for who, died in years if died > DIED_BY[record['ground']]]
    return found


def name_problems(record):
    """A name that the plate or its book gives the bird and that was first given to another bird ("nameOfAnother").

    The credit then says so, and the record quotes the name twice under "read.name": where the plate or its own book
    gives it, and where another fetched text says that the name was first another bird's, with a note that says how
    those words are read. Whether they say it is read by a person; this holds that both quotes are there."""
    if 'nameOfAnother' not in record:
        return []
    name = text(record.get('nameOfAnother'))
    if not name:
        return ['"nameOfAnother": the name the plate or its book gives the bird and that was first given to another bird']
    entries = (record.get('read') or {}).get('name')
    entries = [entry for entry in entries if isinstance(entry, dict)] if isinstance(entries, list) else []
    holds = [entry for entry in entries if plain(name) in plain(text(entry.get('words')))]
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    # The plate's own: printed on it, or in a text of its own book (for a file of Wikimedia Commons, on its own page).
    own = lambda entry: entry.get('on') == 'plate' or 'in' not in entry or bool(item and f'/items/{item.group(1)}/' in text(entry.get('in')))
    found = []
    if not any(own(entry) for entry in holds):
        found.append('"read.name": the words of the plate or of its own book that give the name in "nameOfAnother"')
    if not any(not own(entry) and text(entry.get('note')) for entry in holds):
        found.append('"read.name": the words of another fetched text that say the name in "nameOfAnother" was first given to '
                     'another bird, with a "note" that says how they are read')
    return found


def printed_name_problems(record):
    """The name the plate itself prints for its bird, where that is an older name or the name of a race ("printedName").

    The credit then says it ("The plate names this bird ..."), so that a reader who sees another name under the
    bird than the card's knows that it was seen. The record quotes the name under "read.name" as the plate prints
    it ("on": "plate"), and quotes there the words of a fetched page that tie the plate to the card's scientific
    name: a field of the file's own page, or another fetched page ("in": its address). Whether those words tie the
    name to the card's bird is read by a person; this holds that both quotes are there and that the name is not
    simply the card's own."""
    if 'printedName' not in record:
        return []
    name = text(record.get('printedName'))
    if not name:
        return ['"printedName": the name the plate prints for its bird, where it is an older name or a race\'s; left out otherwise']
    if plain(name) == plain(text(record.get('scientific'))):
        return ['"printedName": the name the plate prints is the card\'s own scientific name, and the credit says nothing of it: leave the field out']
    if 'nameOfAnother' in record:
        return ['"printedName": the credit says one thing of the plate\'s name: "nameOfAnother" where the name was first another bird\'s, "printedName" otherwise']
    entries = (record.get('read') or {}).get('name')
    entries = [entry for entry in entries if isinstance(entry, dict)] if isinstance(entries, list) else []
    found = []
    if not any(entry.get('on') == 'plate' and plain(name) in plain(text(entry.get('words'))) for entry in entries):
        found.append('"read.name": the words the plate prints that hold the name in "printedName", marked "on": "plate"')
    if not any(entry.get('on') != 'plate' and (text(entry.get('field')) or text(entry.get('in')))
               and plain(text(record.get('scientific'))) in plain(text(entry.get('words'))) for entry in entries):
        found.append('"read.name": the words of a fetched page that give the card\'s scientific name for this plate, with '
                     'the field of the file\'s own page ("field") or the address of the other page ("in")')
    return found


# The credit of a plate whose own lettering names nobody who drew it (the site owner's ruling of 5 December 2026). The record
# quotes the whole lettering that was read on the plate, so that what was read is on record, and stands on a
# ground that asks for no artist.
ARTIST_NOT_NAMED = 'artist not named'
# What stands where the year stands in the credit of a plate whose year no fetched page and no lettering gives
# (answered on 12 December 2026). The record then has the note "year-not-known" with what was read, quotes
# nothing under "read.date", and stands on a ground that does not rest on the plate's year (notes_problems()).
YEAR_NOT_KNOWN = 'year not known'


def shown_problems(record):
    """What the credit shows is in the words the record quotes for it: each artist's name, the work, every year, the library."""
    found = []
    artist_words = plain(' | '.join(quoted(record, 'artist')))
    names = re.split(r', | and ', text(record.get('artist')))
    if text(record.get('artist')) == ARTIST_NOT_NAMED:
        names = []
        if not any(isinstance(entry, dict) and entry.get('on') == 'plate' and text(entry.get('words'))
                   for entry in record['read'].get('artist') or []):
            found.append(f'"read.artist": a credit that says "{ARTIST_NOT_NAMED}" quotes the lettering that was read on '
                         f'the plate, marked "on": "plate"')
        if record.get('ground') in DIED_BY:
            found.append(f'"ground": a plate whose credit says "{ARTIST_NOT_NAMED}" cannot stand on the '
                         + ('artist ground' if record['ground'] == 'artist' else f'ground {record["ground"]}'))
    for name in names:
        last = name.strip().split(' ')[-1]
        if last not in ('artist', 'others') and plain(last) not in artist_words:
            found.append(f'"read.artist": the words quoted do not name {name.strip()}, whom the credit names')
    if 'work' in record:
        entry = record['read']['work'][0]
        # Where the hand review worded a title that the page gives in pieces, the entry says so ("wording").
        if not entry.get('wording') and plain(text(record['work'])) not in plain(entry['words']):
            found.append('"read.work": the words quoted do not hold the title the credit shows')
    date, date_words = text(record.get('date')), ' | '.join(quoted(record, 'date'))
    years = re.findall(r'\d{4}', date)
    for i, year in enumerate(years):
        # The end of a span may be written short on the page ("1849-87").
        short = i > 0 and re.search(rf'{years[0]}\D{{1,3}}{year[2:]}(?!\d)', date_words)
        if year not in date_words and not short:
            found.append(f'"read.date": the words quoted do not give {year}, which the credit shows')
    if not years and date != YEAR_NOT_KNOWN and date not in date_words:
        found.append(f'"read.date": the words quoted do not say {date!r}, which the credit shows')
    scan = record.get('scan') or {}
    for name in ('by', 'cite'):
        if name in scan and not any(text(scan[name]) in words for words in quoted(record, 'scanBy')):
            found.append(f'"read.scanBy": the words quoted do not hold "scan.{name}", which the credit shows')
    for species in record.get('also') or []:
        if isinstance(species, str) and not any(plain(species) in plain(words) for words in quoted(record, 'also')):
            found.append(f'"read.also": the words quoted do not name {species}')
    return found


def also_on_rights_problems(record):
    """What the record of a book says of rights beside its statement (answered on 17 December 2026): ONE place more in a
    plate's record, "pageSays.alsoOnRights", where the fields of the book's record that speak of rights beside its
    statement are quoted: a remark of the scanning, or the fields that say what a statement rests on.

    The place is a list of entries, each with the field's name ("field") and its words as the fetched record has them
    ("words"). A field that holds the account name of a person, or an address, is named by its field's name alone and
    is not quoted; where a field holds such a name inside other words, the quote is the words after it, and the entry
    says that the field's first words are left out ("firstWordsLeftOut": true). No at-sign stands in the place. It is
    for the record of a book at the Internet Archive, beside the statement or the "none" that the record already has,
    and changes nothing else of what the import asks about rights: a quoted field lets no record in and holds none
    back. That each entry is a field of the fetched record, with those words, is held by the check of the fetched
    files, which reads the record; the import reads no fetched file."""
    says = record.get('pageSays') or {}
    if 'alsoOnRights' not in says:
        return []
    entries = says['alsoOnRights']
    if not from_a_book(record):
        return ['"pageSays.alsoOnRights": the place is for the record of a book at the Internet Archive, whose fields can speak of rights '
                'beside its statement; what the page of a file says of rights stands under "pageSays.licence" and "read.licence"']
    if says.get('licence') is None and says.get('rights') is None:
        return ['"pageSays.alsoOnRights": the place stands beside what the record of the book says of rights ("pageSays.licence", or '
                '"pageSays.rights"), and this record has neither']
    if not (isinstance(entries, list) and entries and all(isinstance(entry, dict) for entry in entries)):
        return ['"pageSays.alsoOnRights": a list of the fields of the book\'s record that speak of rights beside its statement, each as '
                '{"field": ..., "words": ...}, or {"field": ...} alone for a field that holds the account name of a person or an address']
    found = []
    for entry in entries:
        name, words = entry.get('field'), entry.get('words')
        if chr(64) in str(name) or chr(64) in str(words):    # chr(64): the sign of an address, which is not written here either
            found.append('"pageSays.alsoOnRights": an entry holds an at-sign: an address is not written into a record; the field is '
                         'named by its name alone')
        elif not text(name) or set(entry) - {'field', 'words', 'firstWordsLeftOut'} or ('words' in entry and not text(words)) \
                or ('firstWordsLeftOut' in entry and (entry['firstWordsLeftOut'] is not True or 'words' not in entry)):
            found.append(f'"pageSays.alsoOnRights": an entry is the field\'s name ("field") and its words as the fetched record has them '
                         f'("words"); {{"field": ...}} alone names a field that holds the account name of a person or an address; and '
                         f'"firstWordsLeftOut": true says that the quote is the words after such a name ({entry!r})')
    if len({(entry.get('field'), entry.get('words')) for entry in entries}) != len(entries):
        found.append('"pageSays.alsoOnRights": a field with its words stands there once')
    return found


def notice_problems(record):
    """A copyright notice in the record of a book: quoted with its field and its year, and beside the one ground it cannot touch."""
    says = record.get('pageSays') or {}
    notice = says.get('copyrightNotice')
    if says.get('rights') != 'notice':
        return [] if notice is None else ['"pageSays.copyrightNotice": a copyright notice goes with "pageSays.rights": "notice"']
    if not (isinstance(notice, dict) and text(notice.get('field')) and text(notice.get('words')) and isinstance(notice.get('year'), int)):
        return ['"pageSays.copyrightNotice": the copyright notice the record of the book holds, as {"field": ..., "words": ..., "year": ...}']
    if not COPYRIGHT.search(notice['words']) or str(notice['year']) not in notice['words']:
        return ['"pageSays.copyrightNotice": the words quoted are a copyright notice and give the year in "year"']
    if record.get('ground') != NOTICE_BESIDE:
        return [f'"pageSays.copyrightNotice": a copyright notice is taken beside the ground {NOTICE_BESIDE} only, where a copyright of a '
                f'year before {US_PUBLISHED_BEFORE} has run out; beside {record.get("ground")} it is for the site owner to rule on']
    if notice['year'] >= US_PUBLISHED_BEFORE:
        return [f'"pageSays.copyrightNotice": a copyright of {notice["year"]}, which is not before {US_PUBLISHED_BEFORE}']
    return []


def takes_the_background_away(record):
    """Whether the record's edit takes the background away by the bird's mask: an operation remove-background that keeps it."""
    edit = record.get('edit')
    if not isinstance(edit, dict) or not isinstance(edit.get('ops'), list) or not isinstance(edit.get('masks'), dict):
        return False
    return 'bird' in edit['masks'] and any(isinstance(op, dict) and op.get('op') == 'remove-background' and 'bird' in (op.get('keep') or [])
                                           for op in edit['ops'])


def scene_problems(record, row):
    """A scene that was left out is said, and only that: the record's word and the list of painted scenes go together.

    `row` is the plate's row under "scenes" in decisions.json where that list brings the plate in, else None."""
    scene, cut = record.get('scene'), record.get('cut')
    leaves_a_wash_out = isinstance(cut, dict) and 'wash' in cut
    leaves_a_mark_out = isinstance(cut, dict) and 'leaveOut' in cut
    if scene is None:
        # A plate of the list is brought in by the cutter, which left its scene out, or by an edit that took the
        # scene away after the plain cut (answered on 12 December 2026). The second says nothing under "scene":
        # the cut left nothing out, and the credit says what the edit did. A cut that did leave a wash or a
        # rectangle out is the cutter's way, whatever edit follows it, and its record says so.
        if row is not None and (leaves_a_wash_out or leaves_a_mark_out or not takes_the_background_away(record)):
            return ['"scene": the plate is a painted scene that was brought in with its scene left out ("scenes" in decisions.json), '
                    'and the record does not say so; its credit would not say that the plate was edited '
                    '(a plate whose scene an edit took away after the cut has an "edit" whose operation remove-background keeps the bird\'s mask)']
        if row is not None and row.get('leaf') != (record.get('scan') or {}).get('page'):
            return ['"edit": "scenes" in decisions.json brings in another leaf for this card than the record\'s "scan.page"']
        if leaves_a_wash_out:
            return ['"scene": the cut leaves a painted wash out ("cut.wash"), so the record says what was left out ("scene": "removed") '
                    'and the credit says that the plate was edited']
        if leaves_a_mark_out:
            return ['"scene": the cut leaves out what is drawn in a part of the page ("cut.leaveOut"), which is an edit of the plate: '
                    'the record says so ("scene": "removed") and the credit says that the plate was edited']
        return []
    if scene not in SCENES:
        return [f'"scene": {scene!r} is not something the site has words for ({", ".join(SCENES)})']
    if row is None:
        return ['"scene": the record says that the plate\'s painted scene was left out, and "scenes" in decisions.json does not bring it in as a painted '
                'scene whose scene was left out; a plate that was not edited does not say so']
    if row.get('leaf') != (record.get('scan') or {}).get('page'):
        return ['"scene": "scenes" in decisions.json brings in another leaf for this card than the record\'s "scan.page"']
    return []


def edited_words(ops):
    """What an edited plate's credit adds, from its operations: a ground patch's soft rim is a softened edge too."""
    did = {op.get('op') for op in ops}
    if any(op.get('op') == 'remove-background' and op.get('ground') for op in ops):
        did.add('fade')
    return [words for words, op in EDITED_WORDS if op in did]


def edit_problems(key, record):
    """What is wrong with the record of an edited plate ("edit"), as sentences that name the field."""
    edit = record.get('edit')
    if edit is None:
        return []
    if not isinstance(edit, dict):
        return ['"edit": what was done to the cutter\'s picture; leave the field out for a plate that is not edited']
    found = []
    pinned = record.get('picture') or {}
    if not (isinstance(pinned.get('bytes'), int) and SHA256.fullmatch(text(pinned.get('sha256')))):
        found.append('"picture": the size and SHA-256 of the picture as the cutter cuts it, also for a plate that is edited')
    ops = edit.get('ops')
    if not (isinstance(ops, list) and ops and all(isinstance(op, dict) for op in ops)):
        return found + ['"edit.ops": the operations, in order']
    names = [op.get('op') for op in ops]
    if 'levels' in names:
        found.append('"edit.ops": a levels operation changes the picture\'s colours, and the site says that nothing was recoloured')
    elif any(name not in EDIT_OPS for name in names):
        found.append(f'"edit.ops": the operations of scripts/plates/style/plate_style.py ({", ".join(EDIT_OPS)})')
    outcome = edit.get('outcome')
    if outcome not in EDIT_OUTCOMES:
        found.append(f'"edit.outcome": {", ".join(EDIT_OUTCOMES)}; a plate that is left as it is has no "edit"')
    elif outcome not in names and not (outcome == 'fade' and 'remove-frame' in names):
        found.append(f'"edit.outcome": {outcome}, and no such operation')
    elif any(name in EDIT_OPS and name not in EDIT_OUTCOMES[outcome] for name in names):
        found.append(f'"edit.outcome": {outcome}, with an operation that is more than that')
    if not text(edit.get('why')):
        found.append('"edit.why": why the plate was edited, in a sentence')
    masks = edit.get('masks') or {}
    if not (isinstance(masks, dict) and all(isinstance(mask, dict) and mask.get('file') == f'{key}.{name}.png'
                                             and SHA256.fullmatch(text(mask.get('sha256'))) for name, mask in masks.items())):
        found.append(f'"edit.masks": each mask\'s file ({key}.<name>.png, in scripts/plates/style/masks) and SHA-256')
    elif 'bird' not in masks and any(name in ('fade', 'remove-background') for name in names):
        found.append('"edit.masks": a fade or a removed background needs the bird\'s mask: the bird is what they leave alone')
    kept = {name for op in ops if op.get('op') == 'remove-background' for name in op.get('keep') or []}
    if isinstance(masks, dict) and kept - set(masks):
        found.append(f'"edit.ops": keeps {", ".join(sorted(kept - set(masks)))}, of which "edit.masks" has no mask')
    if edit.get('credit') != EDITED + ', '.join(edited_words(ops)):
        found.append(f'"edit.credit": "{EDITED}{", ".join(edited_words(ops))}", which is what the operations did')
    made = edit.get('picture') or {}
    if not (isinstance(made.get('bytes'), int) and SHA256.fullmatch(text(made.get('sha256')))):
        found.append('"edit.picture": the size and SHA-256 of the edited picture')
    # A picture under a licence that asks for credit may be edited like any other: the edit changes
    # how much of a pixel shows and nothing else, and the licence's line of the credit then says what
    # was done, in the words above (credit()).
    return found


# A file of Wikimedia Commons that was uploaded again under its name is not the scan as it was made.
# One kind of second version changes nothing of the picture: a bot's turn of the file by a
# quarter or a half, which the file history enters in fixed words. A record whose page lists more than
# one version may say that every version after the first is such a turn, by quoting the words of each
# entry ("pageSays.turned", the newest first); the check of the fetched files reads them on the fetched page. Any
# other words ("Uncrop", "higher resolution", "lightened") are no turn: such a file was changed, and its
# plate is shown only where the record quotes what the page says was changed ("pageSays.changed", below).
TURNED_BY_A_BOT = re.compile(r'Bot: Image rotated by (?:90|180|270)°')
# Where a page says that its file was changed after the scan was made: in the file history's entry for
# the current version, or in the field "Other versions" of the page's description.
CHANGED_IN_THE_HISTORY = 'file history'
CHANGED_WHERE = (CHANGED_IN_THE_HISTORY, 'Other versions')


def turned_problems(record):
    """"pageSays.turned": the words of the file history's entry for every version after the first, each a bot's turn."""
    says = record.get('pageSays') or {}
    if 'turned' not in says:
        return []
    turned, versions = says['turned'], says.get('versions')
    if not (isinstance(turned, list) and turned and all(isinstance(words, str) for words in turned)):
        return ['"pageSays.turned": the words of the file history\'s entry for each version after the first, the newest first']
    if not isinstance(versions, int) or len(turned) != versions - 1:
        return [f'"pageSays.turned": one entry for each version after the first: the record says {versions!r} versions '
                f'("pageSays.versions") and quotes {len(turned)}']
    return [f'"pageSays.turned": {words!r} is not a bot\'s turn of the file ("Bot: Image rotated by 90°"). A file that was '
            f'changed in any other way after the scan was made is shown only where its record quotes what the page says '
            f'was changed ("pageSays.changed")'
            for words in turned if not TURNED_BY_A_BOT.fullmatch(words.strip())]


def changed_problems(record):
    """"pageSays.changed": what the page says was changed in the file after the scan was made, and where it says so.

    A file that was changed may be shown (answered on 11 December 2026), and the record then quotes the page's own
    words about the change: the words of the file history's entry for the current version, or of the page's field
    "Other versions". The check of the fetched files finds them in that place of the fetched page."""
    says = record.get('pageSays') or {}
    if 'changed' not in says:
        return []
    changed = says['changed']
    if not (isinstance(changed, dict) and set(changed) == {'words', 'where'} and text(changed.get('words'))
            and changed.get('where') in CHANGED_WHERE):
        return ['"pageSays.changed": what the page says was changed in the file after the scan was made, in the page\'s own '
                f'words, and where the page says it: {{"words": ..., "where": {" or ".join(repr(where) for where in CHANGED_WHERE)}}}']
    if (record.get('source') or {}).get('name') != COMMONS:
        return ['"pageSays.changed": for a file of Wikimedia Commons, whose page says what was changed in the file']
    if TURNED_BY_A_BOT.fullmatch(changed['words'].strip()):
        return ['"pageSays.changed": a bot\'s turn of the file is no change of the picture: its words stand under "pageSays.turned"']
    if 'turned' in says:
        return ['"pageSays.changed": the record says that every version after the first is a bot\'s turn ("pageSays.turned") and '
                'that the file was changed: one or the other']
    versions = says.get('versions')
    if changed['where'] == CHANGED_IN_THE_HISTORY and not (isinstance(versions, int) and not isinstance(versions, bool) and versions > 1):
        return ['"pageSays.changed": the words of the file history\'s entry for the current version, and the record says of no '
                'second version ("pageSays.versions")']
    return []


# The grounds that rest on the plate itself: on the death of who drew it, on the year it was made or
# published, on its book. The other ground, 'cc0', rests on what the maker of the file says of it, and
# a licence rests on what the holder of the file says.
PLATES_OWN_GROUNDS = tuple(ground for ground in GROUNDS if ground != CC0)
# A row of the table of a file's embedded data that speaks of a copyright, by its name or by its value:
# "Copyright holder", "Copyright status", "Usage terms: all rights reserved", "©2012 ...".
COPYRIGHT_ROW = re.compile(r'copyright|\(c\)|©|rights reserved|usage terms', re.I)


def embedded_problems(record):
    """"pageSays.embedded": rows of the table of the file's embedded data, as the page shows them.

    A row that names a holder of a copyright, be it the library that gave the scan or a photographer of the scan,
    holds no plate back (answered on 11 December 2026): what is in the public domain is the plate, and the row is
    about the file. So a record that quotes such a row stands on a ground that rests on the plate itself. A licence
    alone, or the waiver of the file's maker, rests on the file, and beside such a row it is not clear whose the
    file is to give."""
    says = record.get('pageSays') or {}
    if 'embedded' not in says:
        return []
    embedded = says['embedded']
    if not (isinstance(embedded, dict) and embedded and all(text(name) and text(value) for name, value in embedded.items())):
        return ['"pageSays.embedded": rows of the table of the file\'s embedded data, each by its name with its value as the page shows it']
    rows = [f'{name}: {value}' for name, value in embedded.items() if COPYRIGHT_ROW.search(name) or COPYRIGHT_ROW.search(value)]
    if rows and record.get('ground') not in PLATES_OWN_GROUNDS:
        return [f'"pageSays.embedded": the file\'s embedded data speaks of a copyright ({"; ".join(rows)}). Such a row holds no plate '
                f'back where the plate itself stands on a ground ({", ".join(PLATES_OWN_GROUNDS)}); this record rests on '
                + ('the file\'s licence alone' if record.get('ground') is None else f'the ground {record.get("ground")}, which is a word about the file')
                + ', and beside such a row it is not clear whose the file is to give']
    return []


# What a plate can show of its bird that the card's name and picture do not bring to mind, as a record
# says it under "shows": the female alone, where the sheet has no other figure of the bird.
SHOWS = ('female',)
# The words a sheet prints for the female, as they are compared (plain()): English, Latin, French, German, Dutch, and the sign.
FEMALE_PRINTED = re.compile(r'\bfemale\b|\bfem\b|\bfemina\b|\bfoemina\b|\bfemelle\b|\bweibchen\b|\bwijfje\b|\bhen\b|♀')


def shows_entries(record):
    """The words a record quotes for what its plate shows ("read.shows"): the entries that have words."""
    entries = (record.get('read') or {}).get('shows')
    return [entry for entry in entries if isinstance(entry, dict) and text(entry.get('words'))] if isinstance(entries, list) else []


def lettered_female(record):
    """The sheet's own words for the female among the words a record quotes for what its plate shows."""
    return [plain(entry['words']) for entry in shows_entries(record)
            if entry.get('on') == 'plate' and FEMALE_PRINTED.search(plain(entry['words']))]


def shows_credit(record):
    """What the credit says of what the plate shows, in a sentence of its own: the female, where the sheet letters no
    word for her. Where it letters one, the sentence about the name the plate prints says it, and this is left out.
    Where nothing says it and it was read from the plumage, the note's sentence says both, and this is left out."""
    return (record['shows'] if record.get('shows') in SHOWS and not lettered_female(record)
            and note_of(record, SEX_FROM_PLUMAGE) is None else None)


def shows_problems(record):
    """"shows": that the plate shows the female alone, where the sheet has no other figure of the bird.

    Such a plate may be shown with a credit that says so (answered on 11 December 2026). The record quotes the words
    it rests on under "read.shows": the sheet's own lettering ("on": "plate") or words of a fetched page (a field of
    the file's own page, or another fetched page), and among those words is a word for the female. The credit says
    it once. Where the sheet letters the word, the credit's sentence "The plate names this bird ..." carries
    "printedName", which then holds the sheet's word for the female as the lettering quoted under "read.shows" has
    it. Where the sheet letters none, the credit has a sentence of its own ("The plate shows the female."), which
    credit() writes from "shows"."""
    if 'shows' not in record:
        return ['"read.shows": words for something the record does not say ("shows")'] if 'shows' in (record.get('read') or {}) else []
    if record['shows'] not in SHOWS:
        return [f'"shows": what the plate shows of its bird where that is not what the card brings to mind ({", ".join(SHOWS)}); left out otherwise']
    if note_of(record, SEX_FROM_PLUMAGE) is not None:
        # Neither the sheet nor a fetched page says it: it was read from the plumage, and the note says so
        # (answered on 12 December 2026). Words that say it and the note are one or the other.
        if 'shows' in (record.get('read') or {}):
            return [f'"read.shows": the record quotes words that say what the plate shows and has the note "{SEX_FROM_PLUMAGE}", '
                    f'which says that nothing says it: a plate that says it needs no note, and one that does not has no such words']
        return []
    entries = shows_entries(record)
    if not entries or not all(entry.get('on') == 'plate' or text(entry.get('field')) or text(entry.get('in')) for entry in entries):
        return ['"read.shows": the words the record rests on where it says that the plate shows the female alone: the sheet\'s '
                'lettering ("on": "plate"), or words of a fetched page with the field of the file\'s own page ("field") or the '
                f'address of the other page ("in"); where nothing says it, the note "{SEX_FROM_PLUMAGE}" under "notes"']
    if not any(FEMALE_PRINTED.search(plain(entry['words'])) for entry in entries):
        return ['"read.shows": the words quoted do not say that the plate shows the female: the sheet\'s own word for her, as it '
                'is lettered ("on": "plate"), or words of a fetched page that say so']
    lettered = lettered_female(record)
    name = plain(text(record.get('printedName')))
    if not lettered:
        # The sheet letters no word for her: the credit says it in a sentence of its own, and the name the plate
        # prints, where the record has one, is about the name alone.
        if name and FEMALE_PRINTED.search(name):
            return ['"printedName": a word for the female that the sheet\'s lettering quoted under "read.shows" does not have. '
                    'Where the sheet letters no such word, the credit says in a sentence of its own that the plate shows the female']
        return []
    if not (name and FEMALE_PRINTED.search(name) and any(word.group(0) in name for words in lettered for word in FEMALE_PRINTED.finditer(words))):
        return ['"printedName": the credit of a plate that shows the female alone says so: "printedName" holds the name with the '
                'sheet\'s word for the female, as the lettering quoted under "read.shows" has it ("The plate names this bird ...")']
    return []


# ---- What a credit says is not known (answered on 12 December 2026) -------------------------------------------
#
# A record can hold notes: what is not known of its plate, or is so of it and has to be said. Each note has its kind
# and what the kind rests on; credit() writes each into the plate's entry of plates.json, and the site has one
# sentence for each kind. A record has at most one note of a kind.
ANOTHER_BIRD = 'another-bird'            # the plate's own page says that it shows another bird than the card's
SCAN_CUTS_FIGURE = 'scan-cuts-figure'    # the scan ends before the figure does
SEX_FROM_PLUMAGE = 'sex-from-plumage'    # the plate shows the female alone, and nothing says so: read from the plumage
SEX_NOT_TOLD = 'sex-not-told'            # the sheet letters a male and a female, and nothing says which of the two the picture shows
MAKER_UNSURE = 'maker-unsure'            # the print names its maker in a line that was not read for certain
# The kind has a second form (answered on 15 December 2026), for a line of which what both readers are sure of fits
# none of the names the credit gives: the page's field names the people of the book and does not say who made this
# plate, and the letters of the name in the print's line that both readers read for certain cannot be read in any of
# those names. The note then holds those letters too ("letters": two lists, one for each reader, alike, of single
# letters in the order they stand in the line), and, where both readers are sure of it, the place of the first of
# them in the name, counted from the name's first letter ("first": 2 for a name whose second letter was read). A
# letter that one reader doubts is given nowhere, so the two lists are the same; the name itself is not given, and
# no painter is named. The credit is told that the letters fit none of its names ("fitsNone"), for the sentence's
# second wording.
MAKER_LINE_UNREAD = 'maker-line-unread'  # the print has a line where such a print names its maker, and no piece of it could be read
# The kind's second form (answered on 14 December 2026): the line that could not be read is a second line of the
# print, where such a print names who engraved it or put it on stone, and beside it stands a line that was read and
# letters who drew the plate, whom the credit names. The note then says whose line it is ("craft": one of
# PUT_ON_STONE_OR_ENGRAVED) in the place of what a page says of the one the credit names, and quotes no page: the
# credit's maker is the print's own. The credit says that the name in that line could not be read and is not given,
# and that it names only the one the print letters as having drawn the plate.
YEAR_NOT_KNOWN_NOTE = 'year-not-known'   # no fetched page and no lettering gives the plate's year
# How a name is tied, where the plate letters another name than the card's (answered on 12 December 2026). Each
# kind says what the tie rests on, and the credit says the lettered name and the tie in one sentence.
NAME_TIE_LIST = 'name-tie-list'          # the page of Wikispecies for the card's bird lists the name the plate letters, as a whole name,
                                         # or with a last "i" against "ii": the note then has the list's spelling ("listed")
NAME_TIE_PAGE = 'name-tie-page'          # the file's own page gives the plate the card's scientific name, in its own words
NAME_TIE_CATEGORY = 'name-tie-category'  # only a category of the file's own page ties the plate to the card's bird
NAME_TIE_BOOK = 'name-tie-book'          # the plate's own book gives the lettered name and the card's scientific name
NAME_TIE_UNLETTERED = 'name-tie-unlettered'  # the leaf letters no name: its own book names the bird, and Wikispecies lists that name
NAME_TIES = (NAME_TIE_LIST, NAME_TIE_PAGE, NAME_TIE_CATEGORY, NAME_TIE_BOOK, NAME_TIE_UNLETTERED)
# A name tied in two steps (answered on 13 December 2026): the print letters a name that is in no list that was read,
# the file's own page gives the plate another, older name, and the page of Wikispecies for the card's bird lists that
# older name. It is none of NAME_TIES: the credit gives the lettered name as "printedName" does, and the note's
# sentence says what the two pages say.
NAME_TIE_OLDER = 'name-tie-older'
# Who made the picture, where the print says nothing (answered on 14 December 2026). The picture bears no signature
# and no line that names its maker, as two readings, made apart, found, and the credit names the one the file's page
# names: the note quotes what the page says of that one, with what the page says they are where it says so. On a
# ground that rests on who made the plate or on when they died the note is refused without what the page says that
# one is (answered on 14 December 2026): a credit does not stand on a maker of whom no page says that they made
# anything. And a
# file that is a picture of a painting taken from a later publication: its page names that publication as its
# source and names nobody who made the picture of the painting.
MAKER_NOT_LETTERED = 'maker-not-lettered'
PICTURE_OF_A_PAINTING = 'picture-of-a-painting'
# A year that is not shown to be the plate's own (answered on 14 December 2026). The year in the credit is the year of
# the volume, of the edition, or the years of the whole work, as the file's page gives it, and the plate's own year
# was read nowhere: the note says which of the three and quotes the page's words. And a page that gives two years, one
# in its Date field, which the credit shows, and another elsewhere, where nothing that was read says which of the two
# is the plate's: the note quotes both.
# The first of the two has a second form (answered on 14 December 2026), for a plate that letters a year of its own
# which two readings do not give alike: the note then holds the lettering with that year as each of the two readers
# read it, each doubted figure in square brackets ("readings"), and the credit says that the plate letters a year
# and that the two readings do not give it alike, in the place of "was read nowhere". It gives no figure of it.
YEAR_OF_THE_WORK = 'year-of-the-work'
TWO_YEARS_ON_PAGE = 'two-years-on-page'
# A year as a print letters it, in a reading: four figures, each as it was read or, where the reading doubts it, in
# square brackets.
LETTERED_YEAR = re.compile(r'(?<![\d\]])((?:\d|\[\d\]){4})(?![\d\[])')
# A name tied through one other page (answered on 14 December 2026), for a file of Wikimedia Commons whose own page
# does not give the card's scientific name. NAME_TIE_PAGE_NAME: the print letters no name of a bird; the file's own
# page names the bird in other words than the card's scientific name; and one other source says that the page's name
# is the card's bird: the page Wikispecies has for the card's scientific name, or pages of categories of Wikimedia
# Commons, beginning with a category the file's own page is filed under. NAME_TIE_OTHER_FILE: the print's caption is
# no name of the card's bird; a name written by hand on its mount was read alike by two readers; the page of another
# file of Wikimedia Commons sets that name equal to the card's scientific name; and the file's own page gives other
# names. Every step is quoted from a fetched page. Neither is one of NAME_TIES: the first is for a plate that letters
# no name, and the second gives the credit the hand-written name and the names the file's own page gives.
# A year that the page gives with the day and the hour of the file's own data (answered on 14 December 2026). The date
# field of a file's page can hold one year together with a day and an hour ("23 November 1834, 13:48:33") that are
# those of the data stored in the file ("13:48, 23 November 2022", a row of the page's table of the file's embedded
# data): the day and the hour are the file's, only the year is the page's word for the plate, and nothing else that
# was read gives the plate's year. The note quotes both from the plate's own page: the words of the date field, as
# the record quotes them under "read.date", and the row of the table that gives when the data were made. A quote of
# a row of that table says so by its field (EMBEDDED_FIELD) and names the row ("row"). The note is allowed only on
# a ground that does not rest on the year, as the note for a page's two years is: no ground is carried on such a
# year. It stands beside no other note on a year.
YEAR_WITH_FILE_TIME = 'year-with-file-time'
# The field by which a note quotes a row of the table of a file's embedded data on the plate's own page: the quote
# names the row ("row") and has the row's value as its words.
EMBEDDED_FIELD = 'embedded data'
# The rows of that table that give when the data stored in the file were made.
DATA_MADE_ROWS = ('Date and time of data generation', 'Date and time of digitizing')
# A day with its month and year, and an hour with its minute, as a file's page writes them.
DAY_OF_A_DATE = re.compile(r'\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\b')
HOUR_OF_A_DATE = re.compile(r'\b(\d{1,2}):(\d{2})(?::\d{2})?\b')
# A file whose embedded data name an image editor while its page says nothing of a change (answered on 13 December
# 2026). Such a file may be shown; its credit then says what the data name and that the page says nothing of a
# change to the picture, and no more: not that the picture was changed, and not that it was not. The note quotes,
# each from the plate's own page: the row of the table of the file's embedded data that names the software
# (SOFTWARE_ROW), always; beside it rows that give a time (DATA_TIME_ROWS: when the data were made, when the file
# was changed) and the row of keywords (KEYWORD_ROWS), where the record quotes them; and, where it quotes that, the
# comment of the file's one version in the file history (HISTORY_FIELD). The credit is given the quoted rows, each
# by its name and its value as the page shows them, and nothing of the file history. The row of keywords is a list on
# the page, and the note quotes one keyword of it: the credit is given the row's name and that keyword, and
# the check of the fetched files holds the keyword to being one item of the list. The note is for a page that
# lists one version of the file and has no field of other versions: a file that was uploaded again, or whose page
# says what was changed, has the record's own account of that ("pageSays.versions", "pageSays.turned",
# "pageSays.changed"), and this note does not stand beside it. The note is allowed and never asked for.
FILE_DATA_SOFTWARE = 'file-data-software'
SOFTWARE_ROW = 'Software used'
DATA_TIME_ROWS = DATA_MADE_ROWS + ('File change date and time',)
KEYWORD_ROWS = ('Keywords',)
# The field by which a note quotes the comment of a version in the file history of the plate's own page.
HISTORY_FIELD = 'file history'
NAME_TIE_PAGE_NAME = 'name-tie-page-name'
NAME_TIE_OTHER_FILE = 'name-tie-other-file'
NAME_TIES_BY_ANOTHER_PAGE = (NAME_TIE_PAGE_NAME, NAME_TIE_OTHER_FILE)
# A maker whom the print letters and the credit does not name (answered on 14 December 2026). The print letters, in a
# line that two readings give alike, somebody who had a hand in the plate (who engraved it, who put it on stone), no
# fetched page names that one, and the credit names the one the file's page gives. The note holds the line as each
# of the two readings gives it, what the line's word says that one did, and the page's words for the one the credit
# names, as the record quotes them. It is for a plate whose ground does not rest on who made it or on when they
# died: the ground "artist" counts everyone a print letters as its maker.
MAKER_LETTERED_NOT_NAMED = 'maker-lettered-not-named'
# The card of a race with a plate of its species (answered on 13 December 2026). The card's bird is a race: its
# scientific name has three words. The print shows the species and letters the species alone, and neither the print
# nor its book says which race was drawn. The note holds the name the print letters, as each of two readings gives
# it, and nothing else: the credit says what is known, that the print shows the species and letters the species
# alone, and what is not, which race the painted bird is.
# The kind's second form (answered on 14 December 2026): the print letters the species alone under an older name of
# the species, which is no name of the card. The note then holds that name ("older") beside the two readings, and
# quotes the words of the page Wikispecies has for the SPECIES that list it, as a whole name: the page of the first
# two words of the card's scientific name, never a page of the race, which no fetched page gives. The credit says
# that the print letters the species alone under that name, that Wikispecies lists the name for the species, and
# that which race the painted bird is was read nowhere.
RACE_NOT_TOLD = 'race-not-told'
# An older name on a print from a book that only the page of another file ties (answered on 14 December 2026). The
# print letters a name that is no name of the card; the plate's own book gives the bird another name in its text,
# which is no name of the card either; and the page of ONE other file of Wikimedia Commons gives the book's name as
# an older name of the bird and the card's scientific name as its name today. Every step is quoted from a fetched
# page. The book's name and the page's older name are the same letter for letter, capitals aside, or differ in one
# thing alone, a last "i" against "ii" (SPELLED_WITH_AN_I): the note then holds both as they stand. It is none of
# NAME_TIES: its sentence gives the lettered name, the book's name and what the one page says, and it does not say
# that the two files show the same plate or that the print's own title was found in a list.
# The kind has a second form (answered on 14 December 2026), for a leaf that letters no name of a bird, only its
# number: the note then holds the plate's number in the words the print letters it in ("number") in the place of a
# lettered name, the words quoted from the plate's own book hold that number beside the name the book gives the bird
# (number_in(): letter for letter, or with one letter that is no letter of a Roman number in the place of one, which
# is what a machine makes of a worn letter; the note then holds the number as the text has it too, "machine"), and
# the other page is quoted by its two fields or by one passage of its own text that holds both names.
NAME_TIE_BOOK_OTHER_FILE = 'name-tie-book-other-file'
# A bird's age that rests on its plumage alone (answered on 12 December 2026: a plate that shows only the young bird
# is shown where its picture is good and its credit says what it shows). The note has the age, one word of AGES; the
# print's lettering as two readings give it alike, with no word of an age in it; and the words of the plate's own
# page that name the card's bird, with no word of an age either. It names no book and no feature of the plumage:
# what a book says of the adult is no quote of the plate's page, and the credit says only what the plate shows and
# that neither the print nor its page says so.
AGE_FROM_PLUMAGE = 'age-from-plumage'
AGES = ('young',)
# The words by which a print or a page says a bird's age: English, and the French, Latin, German and Dutch words and
# short forms that old plates letter ("ad.", "juv.", "jeune", "adulte"). A reading or quoted words that hold one
# say the age themselves, and the note is then refused: the age does not rest on the plumage alone.
AGE_WORDS = ('adult', 'adults', 'ad', 'old', 'young', 'juvenile', 'juveniles', 'juvenal', 'juv', 'immature', 'imm', 'nestling', 'nestlings',
             'chick', 'chicks', 'fledgling', 'adulte', 'adultes', 'jeune', 'jeunes', 'vieux', 'adultus', 'adulta', 'juvenis', 'junior',
             'pullus', 'alt', 'altes', 'alter', 'jung', 'junges', 'junger', 'jong', 'oud',
             'subadult', 'subadults', 'yearling', 'yearlings', 'fledglings', 'pull', 'jugendkleid', 'alterskleid')
# Two words that say an age together ("first-year", "in first plumage"), as age_words() finds them: side by side,
# whatever stands between them that is no letter.
AGE_PHRASES = ('first year', 'second year', 'first plumage', 'first winter')
# A lettered name of which one word was not read for certain (answered on 14 December 2026). The print letters a name
# of two words under the bird: the first is the first word of the card's scientific name, as two readings give it
# alike, and the second was not read for certain and is not the second word of the card's name. A credit gives no
# name that was not read for certain, so the note holds the word that was read ("word", as the card's name writes
# it), the two readings of that word, and the words of the plate's own page that give the card's scientific name,
# as the record quotes them. The word that was not read for certain is given nowhere: not in the note, in any
# spelling, and not in what the record quotes as read on the plate.
NAME_WORD_UNSURE = 'name-word-unsure'
# A name that a second book ties (answered on 14 December 2026). The print, a leaf of a book, letters a name that is
# no name of the card's bird today. One other book, in a text of it that is a row of the fetch table, has a heading
# with the lettered name, lists the plate's own work under that name, and gives under the same heading a name whose
# species word is the card's. The card's scientific name as it is written today stands in neither book: where it
# stands in the quoted words, the tie is plain and another kind says it. That the listed plate is this plate, and
# that the older name is the card's bird, stay judgements of the words quoted, written down in the note.
NAME_TIE_OTHER_BOOK = 'name-tie-other-book'
# A name tied in two steps through the plate's own book and a list of names (answered on 14 December 2026), for a
# leaf of a book. The print letters a name that is no name of the card, as two readings give it alike. The plate's
# account in its own book is headed with that name and gives the bird an earlier name; the page Wikispecies has for
# the card's scientific name lists that earlier name, letter for letter, capitals aside. Neither the plate nor its
# book has the card's scientific name: where the book's quoted words have it, the book ties the name itself
# (NAME_TIE_BOOK), and where the list has the lettered name, the list does (NAME_TIE_LIST). The note holds the
# lettered name ("name"), the two readings, the earlier name ("earlier") and the words of the two texts ("quotes").
# The book's words are quoted as a machine read them. It is none of NAME_TIES: its sentence has two names.
NAME_TIE_BOOK_LIST = 'name-tie-book-list'
# A name that a category and inferred data tie (answered on 14 December 2026), for a file of Wikimedia Commons. The
# print letters another name than the card's, as two readings give it alike. No sentence and no description of the
# file's own page gives the card's scientific name: what ties the plate to the card's bird is a category of that
# page, which holds the card's scientific name, and a row of the page's structured data, which names the card's
# bird and says of itself that it was inferred. NAME_TIE_PAGE says that the page gives the name in its own words,
# which is more than such a row is; NAME_TIE_CATEGORY says that only a category ties the plate, which is less.
# The note holds the lettered name ("name"), the two readings, and the words of the page, each with its field: the
# category and the structured data. Where the same data also names another bird under the lettered name, the note
# names that bird as the data names it ("another"), and the credit says so. It is none of NAME_TIES.
NAME_TIE_INFERRED = 'name-tie-inferred'
# The field of a file's page that holds its structured data, as a record names it: "Structured data", with what
# statement of it after a comma.
STRUCTURED_DATA_FIELD = re.compile(r'Structured data\b')
# The word by which a row of structured data says of itself that it was inferred.
INFERRED = re.compile(r'\binferred\b', re.I)
# Small initials on a print that two readings do not give alike (answered on 14 December 2026). The print's line on
# its maker was read, so the maker is not in doubt; somewhere else the print bears a few small initials, and the two
# readers did not read them alike. A letter that was not read for certain is given nowhere, so the note spells none:
# it says where on the print the initials stand ("where", a place in plain words, which the credit sets into its
# sentence) and what each of the two readers made of them ("readings", in plain words and small letters, with no
# letter of the initials), and the two readings differ. Where the plate's own page, or the record of its own book,
# says that plates of the set are initialled, its words may be quoted ("quotes"). The credit says that the plate
# bears small initials there, that two readings do not give them alike, that they are not quoted and that whose they
# are is not known. MAKER_LINE_UNREAD is not the kind: its sentence says why the credit names the page's author.
INITIALS_NOT_READ = 'initials-not-read'
# A letter that a reading of such initials would spell: a letter with a point after it, a figure or a square bracket
# (a capital letter is refused by itself: a reading is in small letters throughout).
SPELLS_A_LETTER = re.compile(r'\b[a-z]\.|[\d\[\]]')
# A letter that stands alone as a word, other than the word "a": initials spelt without points ("w h", "a w and an h").
# Two letters written as one word ("wh") and the letter "a" cannot be told from a word here: those are for whoever
# writes the note.
A_LETTER_ALONE = re.compile(r"(?<![\w'’-])[b-z](?![\w'’-])")
# What a quote beside such a note has to speak of.
OF_INITIALS = re.compile(r'\binitial', re.I)
# A name that one category of the page of another file of the same leaf ties (answered on 15 December 2026), for a
# leaf of a book at the Internet Archive. The print letters a name that is no name of the card, as two readings give
# it alike, and no text of the book that the record quotes gives the bird a name of the card. Wikimedia Commons has a
# page for a file that is a picture of this same leaf: its Source words name the record's book and this leaf, and one
# of its categories is the card's scientific name. The note holds the lettered name ("name"), the two readings, and
# that page's words, each with the page's address and its field: the Source and the category. The credit says the
# lettered name, that one category of a page that volunteers write, for a picture of the same leaf, ties it, and that
# nothing in print that was read gives the bird the card's name. NAME_TIE_CATEGORY is for the file's own page and is
# not bent to this; it is none of NAME_TIES.
NAME_TIE_OTHER_FILE_CATEGORY = 'name-tie-other-file-category'
# The leaf of a book's scan, as an address of the Internet Archive names it: "/page/n66" or "#page/n66".
LEAF_OF = re.compile(r'[#/]page/(n?\d+)\b')
# A title read only in pieces, on a file whose own page names no bird (answered on 14 December 2026). The file is
# the scan of a whole volume, and its page at Wikimedia Commons names no bird in any field. The title under the
# picture spells the card's scientific name, and two readings doubt some of its letters. A credit gives no letter
# that was read with a doubt, so the note holds the title as each of the two readings gives it, each doubted letter
# in square brackets as the reading marks it ("readings"); the pieces that both give letter for letter, in their
# order ("pieces"); and words of the page of ONE other file of Wikimedia Commons, each with its field, that give
# the card's scientific name, with that page's words for its source. The pieces stand in the card's scientific
# name, in order, and hold more than half of its letters. It is none of NAME_TIES: its sentence gives the pieces
# and no name, and it does not say that the two files show one plate.
NAME_TIE_PIECES = 'name-tie-pieces'
# A print that letters who put it on stone or engraved it, and nobody as having drawn it (answered on 14 December
# 2026). The credit names the lettered one, whom the ground counts as the print's one lettered maker, and says that
# who drew the picture is not said. The note holds the print's line as two readings give it, alike but for a space,
# and what the line's word says that one did ("did": lithographer or engraver). It may quote words of the plate's own
# page or record and of its own book; where such words say that the print was coloured, the credit says that who
# coloured it is not said either. A line that holds a word for drawing or painting letters who drew the picture, and
# is no case of this kind; that the lettered one drew it too, because a text calls that one an artist elsewhere, is
# said nowhere.
DRAWER_NOT_LETTERED = 'drawer-not-lettered'
# The print's words for drawing or painting: a line that holds one letters who drew or painted the picture.
LETTERED_DRAWING = re.compile(r'\b(?:del|delt|delin|delineavit|pinx|pinxt|pinxit)\b|\bad viv')
# What this kind's line may say that the lettered one did.
PUT_ON_STONE_OR_ENGRAVED = ('lithographer', 'engraver')
# A word that says that a print was coloured, in the words such a note quotes.
COLOURED = re.compile(r'\bcolou?red\b|\bcolou?ring\b|\bcolori[ée]e?s?\b|\bkoloriert\b', re.I)
# A maker's years that rest on a name (answered on 14 December 2026), for a leaf of a book on a ground that rests on
# its makers. The print letters its maker in a short form ("J. Smit lith."), which two readings give alike but for a
# space. The credit names a person in full, and the year of death the ground counts is that of ONE person's page at
# Wikimedia Commons, whose heading has the credit's name with the years and whose other names hold the lettered
# form. The line was read alike, so MAKER_UNSURE is not the kind: what is not known is whether the lettered one is
# the person of the page, and the credit says that no page of the plate's book says so. The note holds the two
# readings, the lettered name as the page lists it ("name"), what the line's word says that one did ("did"), and
# the page's words, each with its field: the heading and the other names. More may be quoted of that page and of
# the plate's own book, and is not in the sentence.
MAKER_YEARS_BY_NAME = 'maker-years-by-name'
# The page Wikimedia Commons has for a person: a creator's page or a category.
PERSON_PAGE = re.compile(r'https://commons\.wikimedia\.org/wiki/(?:Creator|Category):\S+')
# The two fields of such a page that the note rests on: its heading, which has the person's name and years, and the
# person's other names.
HEADING_FIELD = 'heading'
OTHER_NAMES_FIELD = 'Alternative names'
# A maker whom the page of another file names (answered on 14 December 2026). The file is the scan of a whole volume,
# and its page at Wikimedia Commons names no artist: its author is the society whose journal the volume is. The line
# under the picture where such a print names who drew it could be read in neither of two readings. The credit's
# maker and the year of that maker's death are from the page of ONE other file of Wikimedia Commons, and the credit
# says so: the note holds what each of the two readers made of the line, in which no letter was read ("readings");
# the words of the file's own page for its author, where it has such a field; and the other page's words for its
# author, which hold the credit's maker and the year of death the ground counts, and for its source. It is for a
# record whose ground rests on its makers, and it does not say that the two files show one plate.
MAKER_FROM_OTHER_FILE = 'maker-from-other-file'
# The field of a file's page that names who made the file.
OTHER_PAGE_AUTHOR = 'Author'
# A letter that a reading doubts: the reading sets it in square brackets.
DOUBTED = re.compile(r'\[[^\]]*\]')
# A piece of a title: words of letters alone.
PIECE = re.compile(r'[^\W\d_]+(?: [^\W\d_]+)*')
# A year of which the page does not say whether it is the plate's or its volume's (answered on 15 December 2026). The
# date in the credit is the one in the date field of the plate's own page. That page names the work and a volume of
# it, and no word of it says whether the year is the year in which this plate was printed or the year of the volume
# the plate is in; the print letters no year. It is not YEAR_OF_THE_WORK, which says WHICH of three the date is the
# date of, and not TWO_YEARS_ON_PAGE, whose page gives a second year. The note holds the page's word for the volume
# ("volume") and quotes the page: the words of its date field, which hold the record's date, and words of another
# field that hold the volume's word and no year of the date (words that give the volume its year say of what the
# year is the year, and YEAR_OF_THE_WORK is the kind for them). That the print letters no year rests on the readings
# the record holds of its lettering (what it quotes as read on the plate, and the readings of its other notes): none
# of them holds a year. Like TWO_YEARS_ON_PAGE it is allowed only where the record's ground does not rest on the
# year: a year of which nothing says that it is the plate's carries no ground.
YEAR_PLATE_OR_VOLUME = 'year-plate-or-volume'
# A year as a print letters one: four figures that begin with 1, as a whole number.
YEAR_IN_FIGURES = re.compile(r'(?<!\d)1\d{3}(?!\d)')
# One numbered figure of a sheet of several (answered on 15 December 2026). The sheet shows several figures, each with
# a printed number, and a legend that names each number. The picture is one of them alone, and the legend's line for
# its number names the card's bird, by a name of the card or by the name that another note of the record ties to it.
# The legend letters the other figures with other names, and it was not read which of them are races of the card's
# bird and which are of another kind. The note holds the picture's figure number ("figure") and the legend as each of
# two readers read it, line by line ("readings": two lists, alike, each line beginning with its figure's number): the
# line of the picture's figure, and the lines of the other figures that both readers give letter for letter. A name
# of which either reader doubts a letter is not given, in a note either: such a figure stands by its number alone.
# And it quotes the words of the plate's own page that name the birds of the sheet. The credit is given the figure's
# number and how many figures the legend numbers. It is not ANOTHER_BIRD, whose page says that the plate shows
# another bird than the card's, and not SEX_NOT_TOLD, whose sheet letters a male and a female of one bird.
ONE_FIGURE_OF_SEVERAL = 'one-figure-of-several'
# A line of a legend, as a reading gives it: the figure's printed number, and after it what the legend letters there.
LEGEND_LINE = re.compile(r'(\d{1,3})(?:\s+(\S.*))?')
# The same line in the kind's second form (answered on 17 December 2026), where the print sets a full stop after each
# figure's number ("6. MOUNTAIN CHICKADEE"): a legend is written as it was read, with its points.
LEGEND_LINE_WITH_ITS_POINT = re.compile(r'(\d{1,3})\.?(?:\s+(\S.*))?')
# The marks by which a reading says that it was not sure of a letter or of a word.
DOUBT_MARK = re.compile(r'[\[\]?…]|\.\.\.')
# What the page says of the one its author field names, where the credit names nobody (answered on 15 December
# 2026). The record's artist is "artist not named" and its ground rests on no maker. The plate's own page names
# somebody in its author field ("Author" on a file's page, "creator" in the record of a book) and says what that
# one is (a lithographer, a printer), and it does not say what they did for this plate; the print has one small
# line that each of two readings takes for its printer's line and that was not read for certain. The note holds
# the name that field gives ("author"), the page's words for what that one is ("called"), each quoted from the
# plate's own page, where on the print the small line stands ("where"), what both readings take it for ("line",
# one of SMALL_LINES) and what each of the two readers made of it in plain words ("readings"), with no letter of
# the line: a name or a letter that two readings do not give alike is given nowhere. Its sentence says whom the
# page names and as what, that the page does not say what that one did for this plate, and that who drew the
# bird is not known. It never says that the named one drew, engraved, lithographed or printed this plate.
AUTHOR_NOT_CREDITED = 'author-not-credited'
# What two readings can take a small line of a print for, where it was not read for certain.
SMALL_LINES = ("printer's line",)
# The field of a plate's own page that names its author: "Author" on a file's page, "creator" in the record of a book.
NAMES_THE_AUTHOR = re.compile(r'author|creator', re.I)
# Words that say what somebody did for one plate ("the lithographer of this plate", "drew the picture"): the
# page's words for what the named one is hold none, or the page says what they did and the credit names them.
OF_ONE_PLATE = re.compile(r'\b(?:this|plate|plates|print|prints|picture|pictures|drawing|drawings|drew|drawn|painted|engraved|lithographed|printed)\b', re.I)
# The marks in which a reader gives letters of a print: a reading of a line that was not read for certain has none.
GIVES_LETTERS = re.compile(r'["“”‘`\[\]]')
# Which figure of a sheet is the card's bird, and what that rests on (answered on 15 December 2026). The sheet
# shows birds of more than one kind, as its record tells it ("also"), and the picture shows one figure alone.
# The note says which figure that is ("figure", one of FIGURES) and what that rests on ("by", one of
# FIGURE_BY). By the order of the lines: a leaf of a book letters two names on two lines without figure numbers,
# and no word of the print and none found in its book says which figure is which; the note holds the two lines
# as two readings give them, which of them is the card's, and words of the book's two accounts, so that the
# figures can be held to them. By the page: the print's lines do not say which figure is which, and the file's
# own page does; the note quotes the page's words for the card's figure and for the other. Its sentence says
# which figure the picture shows and on what that rests, and that the other bird is not in the picture; by the
# order of the lines it says that the figure is taken for the card's bird, never that it is.
WHICH_FIGURE = 'which-figure'
# The figures of a sheet with two: one above the other, or side by side. The first line of two goes with the
# upper or the left one.
FIGURES = ('upper', 'lower', 'left', 'right')
FIRST_FIGURES = ('upper', 'left')
# What the choice of the figure rests on: the order of the print's two lines, or the words of the file's own page.
FIGURE_BY = ('order', 'page')
# A figure number in a print's lettering ("Fig. 1", "2."): a print that numbers its figures says which is which.
FIGURE_NUMBER = re.compile(r'\bfig|\d', re.I)
# A word of a print's lettering or of a page for where a figure stands on the sheet.
FIGURE_PLACE = re.compile(r'\b(?:upper|lower|left|right|above|below|top|bottom)\b', re.I)
# One more form of WHICH_FIGURE: by the order of the names and of the figures (answered on 16 December 2026), for a
# leaf of a book whose sheet letters more than two names, or shows more figures than it letters names. The print
# letters the names of its birds line by line without figure numbers, and no word of the print and none found in
# its book says which figure is which. The note ("by": "names") holds the names as each of two readers read them,
# line by line and from left to right in a line; where each figure stands, as each reader gives it, from the top
# down and from left to right ("places"); which figure the picture shows ("figure"); and words of the plate's own
# book: of its accounts of the card's bird and of another bird of the sheet, so that the figures can be held to
# them, and, where the note has them, of the volume's list of its plates and of the leaf's own text. The names
# stand for the figures in their order, one figure a name and two for a name that letters a male and a female, so
# the card's name gives the place of the card's figure, and the import holds "figure" to it. Its sentence says how
# many birds of how many kinds the sheet shows, which figure the picture shows, and that this rests on the order of
# the names and of the figures alone; it never says that the figure is the card's bird.
FIGURE_BY_NAMES = 'names'
# Where a figure stands on such a sheet, as a reader gives it: from the top down, from left to right, or both
# ("middle left").
FIGURE_ROWS = ('upper', 'middle', 'lower')
FIGURE_COLUMNS = ('left', 'middle', 'right')
# In a reading of a print's lettering, a mark in square brackets is one that the reader was not sure of. A mark that
# is no letter and no figure may stand so and is not compared; a letter or a figure that a reader doubts is given
# nowhere, in a note either.
DOUBTED_MARK = re.compile(r'\[[^\]\w]*\]')
DOUBTED_LETTER = re.compile(r'\[[^\]]*[^\W_][^\]]*\]')
# The words in which a book says that its plate figures a male and a female, and the words that say which bird of a
# plate is which: where it stands, what it does, or its figure's number (a second form of SEX_NOT_TOLD).
MALE_SAID = re.compile(r'\bmales?\b', re.I)
FEMALE_SAID = re.compile(r'\bfemales?\b', re.I)
WHICH_IS_WHICH = re.compile(r'\b(?:upper|lower|left|right|above|below|top|bottom|front|foreground|background|behind|nearer|nearest|farther|further|'
                            r'flying|sitting|standing|perched|clinging|fig|figs|figure|figures)\b|\d', re.I)
# A bird of another kind that the sheet shows under a title of its own and that is not in the picture (answered on
# 15 December 2026). The sheet letters two titles: one for the card's bird, which the record quotes as read on the
# plate, and one for another bird, as two readings give it alike. The picture shows the bird of the first title
# alone: the record's edit names an operation that takes something of the scan away. The note holds both titles
# ("title", "other") and the two readings of the second ("readings"); its sentence says that the bird of the
# second title, which is of another kind, was left out of the picture. It is for a sheet whose other bird the
# record does not name under "also": which bird of today's lists the second title means need not be known.
OTHER_KIND_LEFT_OUT = 'other-kind-left-out'
# The operations of an edit that take something of the scan away: every one but the fade of an edge.
TAKES_AWAY = ('recut', 'remove-frame', 'remove-background')
# A book that says its stones were drawn by the lettered maker or under that maker's direction (answered on 15
# December 2026). The print letters one maker, in a line that two readings give alike and that the record quotes
# as read on the plate, and the credit names that one. The plate's own book, in a text of its scan, says that the
# stones were drawn either by that maker or under that maker's direction. The note holds the maker's name as the
# print letters it ("maker"), the print's line ("readings") and the book's words ("quotes"); where the quoted
# words thank an assistant, it says so ("assistant": true), and it names no assistant. Its sentence says what the
# book says, and that whose hand drew the stone of this plate is not said. It changes no ground.
MAKER_OR_DIRECTION = 'maker-or-direction'
# The words in which a book says that something was done under somebody's direction.
UNDER_DIRECTION = re.compile(r'\bunder\b[^.;]*\b(?:direction|superintendence|supervision)\b', re.I)
# The text of the scan of a book at the Internet Archive, by its address: under a machine of the Archive or under
# archive.org/stream, as the fetch table has such a row.
BOOK_TEXT = re.compile(r'https://(?:[\w.-]+\.)?archive\.org/(?:\d+/items|stream)/([\w.-]+)/[\w.-]+_djvu\.txt')
# A name that a printed catalogue's list of names ties, against the page of the scan (answered on 14 December 2026).
# Nobody settled such a print's name by hand against a list of today, so every step of the tie is quoted from a fetched
# file, none is inferred, and what speaks against the tie is said in the same sentence. The note holds: (1) what the
# print letters, as two readings give it alike, which is no name of the card ("name", "readings"); (2) words of ONE
# printed catalogue, from the text of its scan, that hold a name the print letters or a name the file's own page gives
# the print, compared by letters alone, and a second name ("first"); (3) words of the page Wikispecies has for the
# card's scientific name that hold that second name letter for letter, as the protonym, the name the species was first
# described under; (4) the other species that the page of the scan names for the print ("other"), in that page's
# words, each with its field. "heading" and "next" are two headings of the catalogue between which every quoted word
# of it stands: the heading of the one list of names, and the heading that follows it. This script reads no fetched
# file: the check of the fetched files finds the quoted words between the two headings and holds the note to what the
# fetched page of the scan names, and the test of the fetch table holds every page quoted to a row of it.
# The kind is for the case that was answered: a page of the scan that names another species than the card's. A tie
# through a catalogue where the page names no species is not this kind's, and no plate has one.
NAME_TIE_CATALOGUE = 'name-tie-catalogue'
# The text of the scan of a book at the Internet Archive that a catalogue is quoted from, by its address: the text
# as BOOK_TEXT knows it, or the text the Archive keeps for its search.
SCAN_TEXT = re.compile(r'https://(?:[\w.-]+\.)?archive\.org/(?:\d+/items|stream)/([\w.-]+)/[\w.-]+(?:_djvu\.txt|_hocr_searchtext\.txt\.gz)')
# The word by which Wikispecies marks the name a species was first described under.
PROTONYM = 'protonym'
# A year that the page gives only as a span (answered on 14 December 2026). The date field of the plate's own page
# dates the print between two years, a collection's bracket for one, and no fetched page and no lettering gives
# the one year. The credit then shows "before <year>", and that year is no year of the print: it is the year that the
# page gives for the death of one it names as an artist. The note quotes both from the plate's own page: the words of
# the date field, which hold the span's two years and which the record quotes under "read.date", and the words of
# another field that hold the credit's year, which are the words the record quotes for that one's year of death
# ("read.died"); "who" is that one, a name of the credit's first line. The credit is given the span's two years and
# the name. The note is not "year-not-known" (a year is said) and not "year-of-the-work" (the span is no date of a
# volume, an edition or a work). It is taken only on a ground that does not rest on the year of the plate. The note
# is allowed and never asked for.
YEAR_IN_A_SPAN = 'year-in-a-span'
# The date of a credit that gives no year of the plate, only a year before which it was made.
BEFORE_A_YEAR = re.compile(r'before (\d{4})')
# A maker whom the drawing's own signature names where the page names nobody (answered on 14 December 2026). The
# artist field of the plate's own page names no one ("Unknown author"); the drawing itself is signed, and two readings
# of the signature both give one word of a name ("name"), which the record quotes as read on the plate; and the page
# of ONE person at Wikimedia Commons (a category's or a creator's page) is the page of the one of that name whom the
# credit names: its address has the credit's name, and its quoted words say who that person was and give the year
# of death that the record reads for them ("read.died"). The credit is given the word of the signature. It is the
# reverse of the note for a picture that bears no signature (MAKER_NOT_LETTERED), and stands beside none of the notes
# that say that the credit names whom the page gives. That the person's page is a row of the fetch table is held
# by the tests, which this script does not read.
MAKER_BY_SIGNATURE = 'maker-by-signature'
# The fields of a file's page that name who made the picture, and the words by which such a field names nobody.
MAKER_FIELDS = ('artist', 'author', 'creator')
NOBODY_NAMED = re.compile(r'(?:unknown|anonymous|unidentified)(?: (?:author|artist|maker|creator|painter|illustrator|draughtsman))?\.?', re.I)
# The page of a person at Wikimedia Commons: the page of a category or of a creator, named after the person.
PERSON_PAGE = re.compile(r'https://commons\.wikimedia\.org/wiki/(?:Category|Creator):([^\s?#]+)')
# A dedication by the holder beside the plate's own ground (answered on 14 December 2026). The page of a file can state
# that the institution the file comes from has dedicated it to the public domain (CC0), in a tag that says of itself
# that it does not indicate the copyright status of the work. A plate of such a page that stands on a ground of its
# own, the year of its maker's death for one, does not stand on that dedication, and its credit says so. The note
# quotes the page's own words, each with its field: words that state the dedication, words that name whose it is
# ("holder"), and, where the page has them, its words on what the tag does not say. The credit is given the holder.
# The note is not for a plate whose ground is the dedication itself ("cc0": its maker's own waiver), and not for a
# plate under a licence.
DEDICATION_BESIDE_GROUND = 'dedication-beside-ground'
# The words by which a page states a dedication to the public domain.
DEDICATION = re.compile(r'\bCC0\b|public domain dedication|dedicated (?:the|this) work to the public domain', re.I)
# A licence that the page's box and the review state while the description names another version (answered on
# 14 December 2026). The page of a file states the licence in its licence box, and the review of the upload says that
# this licence was confirmed at the place the file came from; the description that came with the file names, in
# running words, another version of the same licence. The credit gives the licence of the box and of the review,
# which is the record's, and its note says what the description names ("described": the licence the description
# names, with its version). The note quotes four things from the plate's own page, each with its field: the words of
# the licence box, the words of the review, the words of the description that name the other version, and the name
# the author field gives. It does not say which of the two the scan's maker meant. A description that names a
# licence of another name, or one with NC or ND, is no matter for a note: such a page does not say clearly which
# licence the plate is under, and the plate stays out.
LICENCE_VERSION_DESCRIBED = 'licence-version-described'
DESCRIPTION_FIELD = re.compile(r'\bDescription\b', re.I)
# Small lines of a print that were each read with a letter in doubt, beside the line of the one the credit names
# (answered on 14 December 2026). A print can letter three small lines on who made it: the painter's, which both of
# two readings give letter for letter and from which the credit names the painter, and an engraver's and a printer's,
# each read with one letter of its name in doubt. No page names an engraver or a printer. The credit names nobody
# from those two lines, and its note says so. The note has the print's words for who did what in those lines ("sc.",
# "imp."), as each of the two readings gives them, and NO LETTER OF A NAME: a name that was not read for certain is
# given nowhere. It quotes what the plate's own page says of who made the work, which names neither. A line that both
# readings give alike is no line in doubt: the record then quotes it as read on the plate, the kind for a maker whom
# the print letters and the credit does not name is its note, and that kind's rule for the ground holds.
MAKER_LINES_IN_DOUBT = 'maker-lines-in-doubt'
# The words in which a print says who printed it.
LETTERED_PRINTER = ('imp', 'impr', 'impressit')
# The words in which a page names an engraver or a printer.
ENGRAVER_OR_PRINTER = re.compile(r'\b(?:engrav\w*|grav(?:eur|é|ée|ure)\w*|sculps\w*|print(?:er|ed)\w*|imprim\w*|lithograph\w*)\b', re.I)
# A maker named by the page where the print's own small lines were not read (answered on 14 December 2026). A print
# can have two small lines under its picture, where such a print names who drew it and who engraved it, of which no
# letter of one was read and the other was read only as far as its word for who did what ("sc"), with letters of its
# name in doubt. Who drew the plate is then said by the plate's own page, in its own words, and by nothing read on
# the print; the credit names that one, and its note says so. The note has what each of two readers read of each of
# the two lines: the print's word for who did what, or nothing where no letter was read, and NO NAME. It quotes the
# words of the plate's own page that name the one the credit names, each with its field, and words of the page that
# Wikimedia Commons has for that person, a row of the fetch table.
MAKER_BY_PAGE_LINES_UNREAD = 'maker-by-page-lines-unread'
# A year from the page, whose part of the work the page does not name (answered on 15 December 2026). The year in the
# credit is the one the plate's own page gives in its date field, and nothing that was read puts it in doubt. The page
# names the work and, in words, no volume, part or plate number of it, and none is lettered on the scan, so which part of
# the work the plate came out in was not read. The note quotes two things from the plate's own page, each as the
# record quotes it: the words of the date field ("read.date") and the page's words for the work ("read.work"); and it
# has what each of two readers found lettered on the scan, in plain words ("readings"). It names no part of the work,
# and it is refused where a quoted word of the page or a reading does: a page that names the volume has the kind for
# a date of the volume, and a print that letters its number is no print of which the part was not read. It is no
# doubt of the year, so it stands beside no note on a year (NOTES_ON_A_YEAR); where the record's ground rests on the
# year, the credit says so, as the kind for a date of the work does. It makes no ground hold: the ground is held by
# its own rules, as on a record without the note.
PART_OF_WORK_NOT_NAMED = 'part-of-work-not-named'
# A volume, a part or a plate with its number, as a page or a print names one: a word for one of them ("vol.", "tome",
# "Band", "part", "livraison", "Heft", "plate", "planche", "pl.", "tab.", "Taf.") before a figure or a Roman number, or
# a word for a number ("No.", "Nr.", "n°") before a figure. Such a word without a number after it names none:
# "planches coloriées" in the title of a work is no plate's number.
ROMAN_NUMBER = r'(?=[ivxlcdm])m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})'
NAMES_A_PART = re.compile(r'\b(?:vol(?:ume)?s?|tomes?|t|b(?:an)?d|parts?|pt|livr(?:aison)?s?|lief(?:erung)?|heft|plates?|planches?|pl|tab(?:ula)?|taf(?:el)?)\b\.?\s*'
                          rf"(?:\d+|{ROMAN_NUMBER})(?![\w'’])"
                          r'|(?:\b(?:no|nr|num(?:ber|éro)?)\b\.?|\bn°|№)\s*\d+', re.I)
# A word for a volume, a part or a plate of a work, whether a number follows it or not ("volume", "tome", "Band",
# "part", "livraison", "Heft", "plate", "planche", "pl.", "tab.", "Taf."). A work's own title may hold one ("planches
# coloriées"); what a page says of a work beside its title holds none where the page names no part of the work: a
# part can be named with its number before the word ("68e livraison"), in words ("cinquième volume") or some words on
# ("Pl. col. 406").
A_PART_WORD = re.compile(r'\b(?:vol(?:ume)?s?|tomes?|b(?:an)?d|bände|parts?|parties?|pt|livr(?:aison)?s?|lief(?:erung(?:en)?)?|hefte?|plates?|planches?|pls?|'
                         r'tab(?:ula|ulae)?|taf(?:el|eln)?)\b', re.I)
# A number as a page writes one beside a work's title: a figure, or a Roman number in capitals. One capital letter
# before a full stop and another capital is an initial of a name ("C. J. Temminck"), and no number.
CAPITAL_ROMAN = re.compile(r'\b' + ROMAN_NUMBER.upper() + r'\b')
# What a reader writes where no number stands on a scan ("no number", "no figure", "no digit", "no plate number"), and
# a word that says in words that one does ("a plate number at the upper right", "numbered", "a Roman numeral"); the
# words for a volume, a part or a plate that are no plain English words for the sheet itself.
NO_NUMBER = re.compile(r'\bno\s+(?:(?:plate|part|volume)\s+)?(?:numbers?|numerals?|figures?|digits?)\b', re.I)
A_NUMBER_WORD = re.compile(r'\b(?:numbers?|numbered|numerals?|figures?|digits?|vol(?:ume)?s?|tomes?|livr(?:aison)?s?|lief(?:erung(?:en)?)?|hefte?|planches?|'
                           r'tab(?:ula|ulae)?|taf(?:el|eln)?)\b|\bpl\.|n°|№', re.I)
# A sheet whose own legend names two birds of one kind that differ by age (answered on 15 December 2026). The legend
# under the picture, as two readings give its words alike, names an adult bird and a young one; the card names no age
# and no sex; and which bird of the picture is which was not read for certain (small figures inside the picture say
# it, and one reading found them where the other listed none). The note has the legend as each of the two readers
# read it ("readings"), and words of the plate's own book or page ("quotes"). It has nothing of a figure inside the
# picture and no word on where a bird stands, in a reading or in a field of its own, and it does not say which bird
# is the adult and which the young one: a legend, a book or a page that says so is read for that, and then the
# record says what the plate shows and the note is left out. The kind for a sheet that letters a male and a female
# (SEX_NOT_TOLD) asks for the sheet's word for each sex, and the kind for a young bird that was told by its plumage
# (AGE_FROM_PLUMAGE) is for a print that letters no word of an age: neither is this kind.
AGES_NOT_TOLD = 'ages-not-told'
# The words of AGE_WORDS that say an adult bird. Every other word of that list, and every pair of AGE_PHRASES, says
# a young one.
ADULT_WORDS = ('adult', 'adults', 'ad', 'old', 'adulte', 'adultes', 'vieux', 'adultus', 'adulta', 'alt', 'altes', 'alter', 'oud', 'alterskleid')
# A word for where a bird or a figure stands in a picture. A legend has none where it does not say which bird is which.
WHERE_IN_A_PICTURE = re.compile(r'\b(?:upper|lower|left|right|above|below|beneath|beside|behind|foreground|background|front|top|bottom|middle|'
                                r'inside|within|near|nearer|nearest|far|farther|farthest|further|furthest|next to|by|at|between|centre|center|'
                                r'corner|distance|distant)\b', re.I)
# A word that tells one bird of a picture from the other by its size or its colour, or that points at a bird or a
# figure of the picture ("the large blue bird", "the small white one", "the figure 2"). A legend has none where it
# does not say which bird is which: a reading is the legend's own words, and no word of the reader on the picture.
TELLS_A_BIRD_APART = re.compile(r'\b(?:larger?|largest|big(?:ger|gest)?|small(?:er|est)?|tall(?:er|est)?|white|black|blue|gr[ae]y|brown|red|green|yellow|'
                                r'dark(?:er)?|paler?|light(?:er)?|the\s+(?:[^\W\d_]+\s+){0,3}(?:birds?|ones?|figures?))\b', re.I)
# A library's record of the book that says some of its plates have cropped margins, and not which (answered on
# 15 December 2026). The record of the scanned copy at the Internet Archive, which is the page of a leaf of a book,
# says in one of its fields that some plates of the volume have cropped margins. It names no plate by its number
# among them, so whether this plate is one of them is not known. The note quotes the record's words, each with its
# field ("quotes"), and holds nothing else. Where the quoted words name plates by their numbers among the cropped
# ones, the record says which, and the note is refused: where the plate's own number is one of them that is another
# fact, which no sentence of the pack says, and where it is not the note has nothing to say. The kind for a scan
# that ends before the figure does (SCAN_CUTS_FIGURE) is a measure of the scan and is not this kind.
VOLUME_MARGINS_CROPPED = 'volume-margins-cropped'
# A record's word for a margin that was cut.
CROPPED = re.compile(r'\b(?:cropped|trimmed|shaved)\b', re.I)
# Plates with their numbers, as a record or a book names them: "plate 269", "Plates 268 and 471", "PLATE CCCLXXII.".
PLATES_NAMED = re.compile(r'\b(?:plates?|pls?|planches?|taf(?:el|eln)?|tab(?:ula|ulae)?)\b\.?\s*'
                          rf"((?:\d+|{ROMAN_NUMBER})(?![\w'’])(?:\s*(?:,|and|&|et|und|to|-|–)\s*(?:\d+|{ROMAN_NUMBER})(?![\w'’]))*)", re.I)
# Volumes with their numbers, as a record names them beside its plates: "vols. 6 & 7", "volume II". They are no plates.
VOLUMES_NAMED = re.compile(r'\b(?:vol(?:ume)?s?|tomes?|b(?:an)?d|bände)\b\.?\s*'
                           rf"(?:\d+|{ROMAN_NUMBER})(?![\w'’])(?:\s*(?:,|and|&|et|und|to|-|–)\s*(?:\d+|{ROMAN_NUMBER})(?![\w'’]))*", re.I)
# A record's word for some of its plates, and its word for all of them.
SOME_PLATES = re.compile(r'\b(?:several|some|a few|few|many|certain|various|a number of|most|occasional)\b', re.I)
ALL_PLATES = re.compile(r'\b(?:all|every|each|throughout|whole|entire)\b', re.I)
# An artist's line that is no person's name (answered on 16 December 2026). The name in the credit is the name the
# author field of the plate's own page gives for whoever drew the unsigned sheets of an album: the page says that the
# sheets are unsigned and, where the note quotes that too, that they are the work of several. The note quotes those
# words of the page and holds nothing else; the credit's sentence says that the name is its page's name for whoever
# drew the album's unsigned sheets, that it is not the name of a known person, and that who drew this sheet is not
# known. It names nobody. It stands beside the note for a sheet on which no maker's line was found
# (MAKER_NOT_LETTERED), which says what two readings found on the sheet itself.
MAKER_NOT_A_PERSON = 'maker-not-a-person'
# The page's words that the sheets bear no maker's name, and its words that they are the work of several.
UNSIGNED = re.compile(r'\b(?:unsigned|not signed|no signature|without (?:a )?signature)\b', re.I)
SEVERAL_HANDS = re.compile(r'\b(?:a number of|several|various|different|more than one|many)\s+(?:\w+\s+)?(?:artists|painters|hands|draughtsmen)\b', re.I)
# The page's words on to whom a sheet was attributed: that is not the page's own attribution, and no word of a note.
ATTRIBUTED = re.compile(r'\battribut(?:ed|ion|ions)\b', re.I)
# A date that is the span of years of an album (answered on 16 December 2026). The date field of the plate's own page
# gives a span of two years, which is the span that the title of the album ends with, and no reading of the sheet
# found a year on it. The note quotes the page's date field and the album's title, each as the record quotes it, and
# holds nothing else; the credit's sentence says that the date is the span of years its page gives for the album, and
# that the year in which this sheet was drawn was read nowhere. It says nothing of a print or of a publication: the
# kinds for a year of a volume, an edition or a whole work tell when a plate was printed, and are for prints.
DATE_OF_THE_ALBUM = 'date-of-the-album'
# A name tied through a printed catalogue that enters the very plate (answered on 17 December 2026). The plate is a
# leaf of a book. Under the heading of ONE species a printed catalogue cites the plate's own work, with its volume
# and its plate, under a name; and the list of names under the same heading reaches the card's bird: here by a name
# that the page Wikispecies has for the card's species gives as the name the species was first described under. The
# name under which the plate is cited is the one its own book gives it, where no name was read on the plate. Every
# word of the catalogue is quoted from the text of its scan, as a machine read it, from under the one heading; the
# plate's number is the one two readings of the volume's list of plates give. That the catalogue's plate is this
# plate stays a judgement of the words quoted, written down in the note. The kind is not one of those whose name
# the rule for one numbered figure of a sheet of several reads (NAMES_TIED_TO_THE_BIRD): no card needs it there.
NAME_TIE_CATALOGUE_PLATE = 'name-tie-catalogue-plate'
# A printed name that the scan cuts off (answered on 17 December 2026). The scan of a leaf of a book ends above the
# foot of the plate's title: two readings give what is left of its letters alike, most of them in doubt, and settle
# no word. The leaf of text that follows the plate in the same volume is headed with a scientific name, and the
# volume's list of plates has that name with the plate's number: the note holds the title's rest, the heading as a
# machine read the scan and as two readers read it on the picture of that leaf, what the leaf says of its plate,
# and the list's line. A leaf whose record carries the note stands without a name quoted as read on the plate
# (name_cut_off(), which read_problems() asks). How the name reaches the card's bird is another note's.
# The picture of a leaf of the Internet Archive's book reader, by the item it is a leaf of:
LEAF_PICTURE = re.compile(r'https://[\w.-]+\.archive\.org/BookReader/BookReaderImages\.php\?id=([\w.-]+)&\S+')
PRINTED_NAME_CUT_OFF = 'printed-name-cut-off'
# A maker's line that the scan cuts off (answered on 17 December 2026). The scan of a leaf of a book ends in the
# plate's lower margin and cuts off the small line where the plates of the book name who drew them and put them on
# stone: both readings give the tips of some tall letters and no letter. The credit names no artist, and the plate
# stands on a ground that asks for none. The record of the book names the work's author as its creator, whom no
# line of this print was read to name as the one who drew it: the note quotes that field and names nobody.
MAKER_LINE_CUT_OFF = 'maker-line-cut-off'
# A firm that the plate letters as having put it on stone and coloured it (answered on 17 December 2026). Beside the
# line of the one who drew it the plate letters the imprint of a firm, and the record of the book names that firm.
# The pack's form for somebody the plate prints beside the one who drew it ("evidence.others") asks that the plate's
# lettering, quoted as read on the plate, names that one; an imprint that two readers read with letters in doubt
# cannot be quoted so, and a firm has no year of death. So the firm stands in a note: its name is the one the record
# of the book gives, quoted, and the imprint stands as two readings, each doubted letter in square brackets. The
# plate stands on the ground of a painter who died by 1955, which counts who drew it, also where that one died more
# than 100 years ago: the ground of makers who died more than 100 years ago counts everyone the plate prints.
STONE_BY_A_FIRM = 'stone-by-a-firm'
# A figure of a page of several, tied to its bird by the number printed beside it (answered on 17 December 2026). The
# page of the file names no bird: its fields give the book and the page's number. Beside the figure the print letters
# a number alone; the text of that number, on the same page, names the bird, with the card's scientific name and the
# name of a race after it, and breaks that name over two lines; the book's own table of its birds gives the name with
# the page; and the page Wikispecies has for the card's species lists the race. One kind says both things of that one
# line of the print: how the figure is tied, and that the name is a race's, which the credit does not say of the bird.
NAME_TIE_FIGURE_NUMBER = 'name-tie-figure-number'
# A maker whom the words of the book's title name, where the figure bears no signature (answered on 17 December 2026).
# The figure of the card's bird bears no signature. The credit names the one whom the book's title, as the
# Description of the file's page gives it, names for the book's drawings; the page's author field names the one who
# wrote the book before that one. The note for a picture on which no maker's line was found says that the credit
# names what its page gives that one as, and the page's author field gives two names; so this is a kind of its own.
# Where another figure of the same page is signed, the note has that signature as two readings: a fact of the page,
# and no proof for this figure.
MAKER_BY_TITLE_WORDS = 'maker-by-title-words'
# A year that the page of the scan does not give (answered on 17 December 2026). The page of the file has no date and
# stands in a category for files whose date is missing. The year in the credit is the one that the page of the
# book's category at Wikimedia Commons gives as its publication date and that the record of a scan of a copy of the
# book at the Internet Archive gives as its date; which printing of the book the scan shows was not read. The kinds
# for a year of a work quote the plate's own page for the date, and this page gives none. The ground of such a record
# does not rest on its year: a year that no page of the plate gives carries no ground.
YEAR_BY_THE_WORKS_CATEGORY = 'year-by-the-works-category'
# What the data inside a scan's file say of a provider and of terms of use (answered on 16 December 2026). The page of
# the file shows a table of the file's embedded data. No row of it names software. Rows name a library as the file's
# provider, as its source and as its author, and two rows hold addresses on that library's site, under words that
# speak of a copyright statement and of terms of use; neither address was followed. Such rows are treated as a library
# that is named as holder is: the plate stands on its own ground, the library is named in the credit, and the credit's
# note says what the file's data say, and no more.
FILE_DATA_TERMS_OF_USE = 'file-data-terms-of-use'
# A maker's line of which one initial was not read for certain (answered on 17 December 2026). The print's small line
# names its maker with two initials before the name and says that this one drew the plate and put it on stone. Two
# readers read the name, the line's words and the first initial alike; neither read the second initial for certain.
# The record of the book names its creator with both initials, and the credit's name and year are those of that
# person's page. The doubted initial is given nowhere outside square brackets. The kind for small initials that two
# readings do not give alike is for initials away from the maker's line, and the kinds for a maker's line that was
# not read for certain refuse a record that quotes the line's words as read on the plate.
MAKER_INITIAL_UNSURE = 'maker-initial-unsure'
# A file whose page says of rights only that no copyright restrictions are known (answered on 15 December 2026). The
# page states neither the public domain nor a licence: its box on rights is a notice, which says that the organization
# that put the picture there may have reasons for determining that no known copyright restrictions exist. Such a plate
# comes on the ground of a publication in the United States before 1929 only where a fetched page gives the year and
# the place of publication in words: the record of the volume the plate is from, which the file's page names. The note
# quotes the words of the page's box, the page's words that name the volume, and the two fields of the volume's record
# that give the year and the place. It says what the page says of rights and what it does not, and why the plate is
# shown: not that the plate is free of rights everywhere, and not who holds any.
NO_KNOWN_RESTRICTIONS = 'no-known-restrictions'
# A signature, or a maker's word, on the picture that two readings do not give whole or alike (answered on 17 December
# 2026). The picture, or the border of its frame, bears a signature or one word where such a print names its maker.
# Two readings of the scan, made apart, do not give it whole, or do not give it alike, and no letter that one of them
# doubts is given. ONE kind says it, in forms ("as"), one for each way the readings stand. The first form is for a
# signature that was not read ("as": "not-read"): the note says where the signature stands, in plain words, and what
# each reader made of it; the credit names nobody, and the record stands on a ground that rests on no maker. The
# sentence says where the signature stands, that two readings did not read it for certain, that it is not quoted,
# and that the credit names nobody: never whose signature it is.
SIGNATURE_IN_DOUBT = 'signature-in-doubt'
# What the print itself says of rights and of its publisher beside the record of its book (answered on 17 December
# 2026). The record of the book at the Internet Archive has no field on rights, and the plate's record says so
# ("pageSays.rights": "none"), on the ground of a publication in the United States before 1929. The text of the
# scan, as a machine read it, has a copyright line of the volume's year in the print of the journal's number that
# the plate is in, which is no field of the record; and the record's field for the publisher names one firm, while
# the volume's own title page prints another, with a place in the United States. The note quotes the copyright line
# and the title page's line from one text of the scan, and the record's fields for the year and for the publisher
# as the record quotes them. It says no more: not who holds a right, not that the line is in force, and not that it
# is not.
COPYRIGHT_LINE_IN_PRINT = 'copyright-line-in-print'
# A firm that the print letters as its one maker, and nobody who drew the bird (answered on 17 December 2026). The
# print of a leaf of a book letters one line of a maker: a firm, with what it did to the print in shortened words.
# No line names who drew the bird, the credit names no artist, and the plate stands on a ground that asks for none.
# The kind for a print that letters who put it on stone and nobody as having drawn it (DRAWER_NOT_LETTERED) is for a
# person, whom the credit names and whom the ground counts; the kind for a firm (STONE_BY_A_FIRM) is for a firm
# beside the one who drew the plate, on the ground of a painter who died by 1955. A credit does not name a firm.
# The note has the firm's name as the record of the book gives it, the line as each of two readers read it, each
# doubted letter in square brackets, and the record's words for the firm and for what it did.
FIRM_LETTERED_ALONE = 'firm-lettered-alone'
# The sex of the bird by the entry of the book's own explanation of the plates (answered on 17 December 2026). The
# print letters no word of a sex. The record says which sex the plate shows ("shows") because the explanation of the
# plates in the plate's own volume gives, under the name the plate letters, the one specimen that was figured, with
# its sex, and a footnote there says that the entries are of the specimens figured. The numbers of the plates stand
# in a column that the machine did not read with the entries, so the entry is tied to the plate by the lettered name
# and not by the plate's number. The kind for a sheet of a male and a female that the book alone tells of
# (SEX_NOT_TOLD, by the book) says that nothing tells which bird is which, and the kind for a female that was told
# by her plumage (SEX_FROM_PLUMAGE) stands in the place of words that say it: neither takes such an entry.
SEX_BY_BOOK_ENTRY = 'sex-by-book-entry'
# What the record of a book says its statement of rights rests on (answered on 17 December 2026). The record of the
# book states in one field that the book is not in copyright, which the plate's record quotes ("pageSays.licence").
# Further fields of that record say what the statement rests on: a notice of copyright that was seen, with its
# stated date, and the region it is said for. The plate's record quotes those fields in its place for what the
# record of a book says of rights beside its statement ("pageSays.alsoOnRights"), and the note quotes two of them
# from there, each by its name. A field that holds an account or an address is named in that place and not quoted,
# and a note quotes no such field: the credit does not say who entered the fields.
RECORD_RIGHTS_FIELDS = 'record-rights-fields'
# An author of the book who died later than the ground counts, and who is no maker of the plate (answered on 17
# December 2026). The plate stands on a ground that rests on those who painted or drew it, with the painter's year
# of death as its record quotes it. The record of the book names, in its field for the creators, the book's author
# beside the painter, with the author's years, and the author died later than the ground takes. By the title page,
# as a machine read it, the author wrote the book and its illustrations in colour are the painter's; nothing that
# was read says that the author drew or painted for it. The kind for an author whom the credit does not name
# (AUTHOR_NOT_CREDITED) is for a credit that names nobody, on a ground that rests on no maker: it does not take
# such a record. A note is no way round a ground: the record's ground is held by its own rules.
AUTHOR_NO_MAKER = 'author-no-maker'
# A plate tied to its card by the card's English name, whose own volume gives the bird of that name another
# scientific name (answered on 17 December 2026). The leaf of a book, or of a volume of a journal, letters its figure
# with the card's English name, alike in two readings, and that lettering ties the plate to its card. The text of the
# volume's scan gives the bird of that name another scientific name than the card's, a race's name of three words,
# and calls it one of two races of one species; the card's scientific name stands nowhere in the volume, and no page
# that was read says that the volume's name is the card's bird. The page Wikispecies has for the card's scientific
# name gives the English name. The kinds that say how another name than the card's is tied (NAME_TIE_BOOK and the
# others) are for a print that letters another name, and each refuses a name of the card itself: this kind is for
# the print that letters the card's own English name, and is written down because the volume's scientific name is
# another one.
ENGLISH_NAME_TIES = 'english-name-ties'
# A colourist who is not told (answered on 17 December 2026). The text of the plate's own book says that its plates
# were printed as lithographs and that they were coloured by two colourists, some by the one and the others by the
# other, and does not say which of the two coloured this plate; neither is lettered on it. The kinds for a print
# that letters who put it on stone (DRAWER_NOT_LETTERED), for a firm beside the one who drew the plate
# (STONE_BY_A_FIRM) and for a firm that the print letters alone (FIRM_LETTERED_ALONE) are for lettering of the
# print: this kind is for what the book says of all its plates, and names nobody.
COLOURIST_NOT_TOLD = 'colourist-not-told'
# What the plate's own account says of the lettered name, beside the tie by a list of names (answered on 17 December
# 2026), for a file of Wikimedia Commons. The record ties the name the plate letters by the list of Wikispecies
# (NAME_TIE_LIST). The plate's own account in the same volume, read in the text of a scan as a machine read it, is
# headed with that name, says that the bird is the species that was described under the card's scientific name and
# lists that name; it also takes the lettered name wider than the card's bird. The kinds for a tie through the
# plate's own book (NAME_TIE_BOOK and the kinds beside it) are for a leaf of a book and stand in the place of every
# other tie: this kind stands beside the tie by the list and is none of NAME_TIES.
NAME_TIE_ACCOUNT = 'name-tie-account'
# What the record of the scan that a file's page links says of a licence, beside the plate's own ground (answered on
# 17 December 2026), for a file of Wikimedia Commons. The page of the file states the public domain and no licence. It
# links a scan of the volume at the Internet Archive, and the record of that item states a licence for the scan and
# names the library the scan is from. The plate is made from the file of Wikimedia Commons alone, and its ground
# rests on what the file's own page gives. The place for what the record of a book says of rights beside its
# statement ("pageSays.alsoOnRights") and the kind RECORD_RIGHTS_FIELDS are for the record of a leaf's own book, and
# DEDICATION_BESIDE_GROUND is for words of the plate's own page: this kind quotes the record of an item that the
# page links. It gives the record no ground and takes none away.
SOURCE_SCAN_LICENCE = 'source-scan-licence'
# A second small line under the picture that two readings do not give for certain, beside a maker's line that is read
# (answered on 17 December 2026), for a file of Wikimedia Commons. The print letters its maker in a line that both
# readings hold; the page of the file names that one as its author, and the plate's own account in the same volume
# names the one who took the drawing by the same surname. A second small line stands elsewhere under the picture,
# and neither reading gives it for certain. SIGNATURE_IN_DOUBT in its first form is for a credit that names nobody
# and in its other forms for a leaf of a book; MAKER_LINES_IN_DOUBT has the print's words for who did what in the
# small lines, of which none was read here; MAKER_LINE_UNREAD in its second form is for a line on who drew the plate
# and for a ground that does not count the makers. This kind gives no letter of the second line, names nobody from
# it, and never says whose line it is.
SECOND_LINE_NOT_READ = 'second-line-not-read'
# A small second figure in the painted scene, with no lettering beside it, of which nothing that was read says what
# it is (answered on 17 December 2026), for a file of Wikimedia Commons. Both readings of the sheet find the figure;
# the plate's own account, read in the text of a scan, speaks of one drawing and has no word of a second figure.
# OTHER_KIND_LEFT_OUT is for a second bird under a title of its own, WHICH_FIGURE and ONE_FIGURE_OF_SEVERAL for a
# sheet whose record names another kind or whose figures are numbered, and a bird under "also" asks for words of a
# fetched page that state it. This kind names nothing: no species, no sex, no age, and never the same bird.
SECOND_FIGURE_NOT_NAMED = 'second-figure-not-named'
NOTE_KINDS = (ANOTHER_BIRD, SCAN_CUTS_FIGURE, SEX_FROM_PLUMAGE, SEX_NOT_TOLD, MAKER_UNSURE, MAKER_LINE_UNREAD, YEAR_NOT_KNOWN_NOTE, NAME_TIE_LIST, NAME_TIE_PAGE, NAME_TIE_CATEGORY, NAME_TIE_BOOK, NAME_TIE_UNLETTERED, NAME_TIE_OLDER, MAKER_NOT_LETTERED, PICTURE_OF_A_PAINTING, YEAR_OF_THE_WORK, TWO_YEARS_ON_PAGE, NAME_TIE_PAGE_NAME, NAME_TIE_OTHER_FILE, MAKER_LETTERED_NOT_NAMED, RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE, AGE_FROM_PLUMAGE, NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK, NAME_TIE_PIECES, MAKER_FROM_OTHER_FILE, NAME_TIE_BOOK_LIST, MAKER_YEARS_BY_NAME, DRAWER_NOT_LETTERED, NAME_TIE_INFERRED, INITIALS_NOT_READ, NAME_TIE_OTHER_FILE_CATEGORY, YEAR_WITH_FILE_TIME, FILE_DATA_SOFTWARE, NAME_TIE_CATALOGUE, YEAR_IN_A_SPAN, MAKER_BY_SIGNATURE, DEDICATION_BESIDE_GROUND, LICENCE_VERSION_DESCRIBED, MAKER_LINES_IN_DOUBT, MAKER_BY_PAGE_LINES_UNREAD, YEAR_PLATE_OR_VOLUME, ONE_FIGURE_OF_SEVERAL, AUTHOR_NOT_CREDITED, WHICH_FIGURE, MAKER_OR_DIRECTION, OTHER_KIND_LEFT_OUT, PART_OF_WORK_NOT_NAMED, AGES_NOT_TOLD, VOLUME_MARGINS_CROPPED, MAKER_NOT_A_PERSON, DATE_OF_THE_ALBUM, NAME_TIE_CATALOGUE_PLATE, PRINTED_NAME_CUT_OFF, MAKER_LINE_CUT_OFF, STONE_BY_A_FIRM, NAME_TIE_FIGURE_NUMBER, MAKER_BY_TITLE_WORDS, YEAR_BY_THE_WORKS_CATEGORY, FILE_DATA_TERMS_OF_USE, MAKER_INITIAL_UNSURE, NO_KNOWN_RESTRICTIONS, SIGNATURE_IN_DOUBT, COPYRIGHT_LINE_IN_PRINT, FIRM_LETTERED_ALONE, SEX_BY_BOOK_ENTRY, RECORD_RIGHTS_FIELDS, AUTHOR_NO_MAKER, ENGLISH_NAME_TIES, COLOURIST_NOT_TOLD, NAME_TIE_ACCOUNT, SOURCE_SCAN_LICENCE, SECOND_LINE_NOT_READ, SECOND_FIGURE_NOT_NAMED)
# The kinds of note on a year: a record has the first alone, and the last three stand beside none of the others.
NOTES_ON_A_YEAR = (YEAR_NOT_KNOWN_NOTE, YEAR_OF_THE_WORK, TWO_YEARS_ON_PAGE, YEAR_WITH_FILE_TIME, YEAR_IN_A_SPAN, YEAR_PLATE_OR_VOLUME)
# The page Wikispecies has for a species: its address ends with the scientific name, an underscore between its words.
WIKISPECIES = 'https://species.wikimedia.org/wiki/'
# The field under which a record quotes a category of a file's page at Wikimedia Commons.
CATEGORY_FIELD = 'category'
# The page Wikimedia Commons has for a category: its address ends with the category's name, an underscore between its words.
COMMONS_CATEGORY = 'https://commons.wikimedia.org/wiki/Category:'
# A word of three letters or more: lettering that holds none is a number alone, and no name of a bird.
A_WORD = re.compile(r'[^\W\d_]{3,}')
# The edges of a scan, each with where a figure's box [left, top, right, bottom] touches it in a scan of [width, height].
EDGES = {'left': lambda box, size: box[0] == 0, 'top': lambda box, size: box[1] == 0,
         'right': lambda box, size: box[2] == size[0], 'bottom': lambda box, size: box[3] == size[1]}
# The words in which a print says who made it: who drew it, painted it, put it on stone, engraved it or printed
# it, with the small words between them. A piece of a maker's line that is made of nothing else holds no name.
LETTERED_CRAFT = ('del', 'delt', 'delin', 'delineavit', 'pinx', 'pinxt', 'pinxit', 'lith', 'lithog', 'sc', 'sculp', 'sculps',
                  'sculpsit', 'fec', 'fecit', 'dir', 'direx', 'direxit', 'imp', 'impr', 'exc', 'excud', 'ad', 'nat', 'viv',
                  'et', 'and', 'in', 'lap', 'lapidem', 'on', 'stone', 'by', 'from', 'nature')
# A print's shortest word for who drew it: a single "d." after the name. It counts as one of the print's words for who
# did what in a reading of the note "maker-unsure" (answered on 14 December 2026), and nowhere else: a quoted line of
# the print is told as a maker's line by LETTERED_MAKER alone, as before. It counts as the print letters it, a small
# letter: a capital "D." is the initial of a name, and a piece of a name is not given in a note.
LETTERED_CRAFT_SHORT = ('d',)
# Of those, the words that say who made the picture: a line of the print that holds one names its maker.
LETTERED_MAKER = re.compile(r'\b(?:del|delt|delin|delineavit|pinx|pinxt|pinxit|lith|lithog|sc|sculp|sculps|sculpsit|fec|fecit)\b')
# The words in which a sheet letters the male of its two birds; FEMALE_PRINTED has those for the female.
MALE_PRINTED = re.compile(r'\bmale\b|\bmas\b|\bmâle\b|\bmännchen\b|\bmannetje\b|\bcock\b|♂')
# The scientific name of a bird, as a note gives it: a genus and one or two more words.
SCIENTIFIC_NAME = re.compile(r'[A-Z][a-z]+(?: [a-z]+){1,2}')
# What a page can say a person is to a plate, in the credit's words.
MAKER_ROLES = ('author', 'artist', 'creator', 'illustrator', 'engraver', 'lithographer', 'publisher')
# What a print's word for who made it says that one did, in those words: who drew the plate, painted it, put it on
# stone, engraved it or made it.
CRAFT_DID = {**dict.fromkeys(('del', 'delt', 'delin', 'delineavit'), 'illustrator'), **dict.fromkeys(('pinx', 'pinxt', 'pinxit'), 'artist'),
             **dict.fromkeys(('lith', 'lithog'), 'lithographer'), **dict.fromkeys(('sc', 'sculp', 'sculps', 'sculpsit'), 'engraver'),
             **dict.fromkeys(('fec', 'fecit'), 'creator')}
# The grounds that rest on who made the plate and on when they died. Such a ground counts everyone the print letters
# as its maker, so a plate that letters a maker whom no page names does not stand on one.
GROUNDS_ON_THE_MAKERS = ('artist', DIED_BY_1955)
# The grounds that do not rest on the year of the plate: on who drew it and when they died, or on the word of the
# picture's maker. A plate under a licence alone rests on no year either.
GROUNDS_WITHOUT_THE_YEAR = ('artist', CC0)
# The words by which a page calls its file a photograph, or names who photographed it. A picture of a painting has
# its own kind of note; a photograph is no plate, whatever a note says, and that note is refused where the words it
# quotes hold one of these: "photo" or "foto" and the words made of them with "graph" or "graf" (photograph,
# photographer, photographic, Fotografie, photographie, fotógrafo), and the Russian "фото". A photogravure is a print
# and is none of them. The import reads no page: a word for a photograph in a language this does not know, or in words
# the note does not quote, is for whoever writes the record.
PHOTOGRAPH = re.compile(r'\b(?:(?:ph|f)ot[oó](?:s|gra(?:ph|f)\w*)?|фото\w*)\b', re.I)
# The field of a file's page that names where the file comes from.
SOURCE_FIELD = 'Source'
# What the date of a credit can be the date of, where it is not shown to be the plate's own, in the credit's words.
YEAR_OF = ('volume', 'edition', 'whole work')
# One more form of the note on such a date (answered on 17 December 2026): the record of the scanned volume does not say
# whether its year is the year of that volume or of the beginning of the work, which was issued in parts.
YEAR_OF_WHAT_NOT_SAID = 'volume or work'
# The words in which the record of a book says that its work came out in parts.
ISSUED_IN_PARTS = re.compile(r'\bissued in (?:\w+ ){0,2}(?:parts|cahiers|numbers|livraisons|fascicles|instal?lments)\b', re.IGNORECASE)
# A year as a text quotes one: four figures that begin 15 to 20.
A_QUOTED_YEAR = re.compile(r'(?<!\d)(?:1[5-9]|20)\d\d(?!\d)')
# The field of a page that gives the date: "Date" on a file's page, "date" in the record of a book.
DATE_FIELD = 'date'


def in_the_date_field(quote):
    """Whether words are quoted from the date field of the plate's own page."""
    return isinstance(quote, dict) and 'in' not in quote and text(quote.get('field')).lower() == DATE_FIELD


def rests_on_the_year(record):
    """Whether the record's ground rests on the year of the plate: every ground but those of GROUNDS_WITHOUT_THE_YEAR.
    A plate under a licence alone has no ground and rests on no year."""
    return record.get('ground') is not None and record.get('ground') not in GROUNDS_WITHOUT_THE_YEAR


def years_of(date):
    """The years a date names, as four figures each."""
    return re.findall(r'\d{4}', text(date))


def year_not_said_problems(record, note, kinds):
    """One more form of the note on a date that is a volume's, an edition's or a whole work's (YEAR_OF_THE_WORK,
    "of": "volume or work", answered on 17 December 2026): a year of which the record does not say what it is the
    year of. On the ground of a print by 1849 the record of the scanned volume of a book gives one year for a work
    that its own description says was issued in parts; it does not say whether the year is that of this volume or of
    the beginning of the work; and the year in which the plate itself was printed was read nowhere.

    "quotes" are of two places. Fields of the record of the plate's own book ("field", no address): its date field,
    whose words are one year, the record's date, as the record quotes it under "read.date"; its field for the
    volume, as "pageSays.volume" has it, which holds no year; and words of another field that say that the work was
    issued in parts (ISSUED_IN_PARTS), none of which holds the record's year. And ONE line of the text of the scan of
    another book ("in": its address), a printed catalogue's, which dates a part of the work with a year in round
    brackets. Every year that the quoted words hold (A_QUOTED_YEAR) is PRINTED_BY or earlier: the sentence says that
    the plate's ground holds under every year that was read.

    The form is for a leaf of a book on the ground printed-by-1849 and for no other record. A record whose page says
    of what its year is the year (a volume's field that holds a year, a description that holds the record's year, a
    year quoted from the volume's field) has the kind's form for that ("of": one of YEAR_OF)."""
    kind, found = YEAR_OF_THE_WORK, []
    says, read = record.get('pageSays') or {}, record.get('read') or {}
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    date = text(record.get('date'))
    if not from_a_book(record) or not item or record.get('ground') != 'printed-by-1849':
        found.append(f'"notes" ({kind}): the form "{YEAR_OF_WHAT_NOT_SAID}" is for a leaf of a book at the {ARCHIVE} on the ground '
                     f'printed-by-1849, whose sentence says that the ground holds under every year that was read; on another ground '
                     f'and on a file of {COMMONS} the note has one of its other forms ({", ".join(YEAR_OF)})')
    if YEAR_NOT_KNOWN_NOTE in kinds or date == YEAR_NOT_KNOWN:
        found.append(f'"notes" ({kind}): the record says that no year is known ("{YEAR_NOT_KNOWN_NOTE}"), and this note says what the '
                     f'date in the credit is the date of: one or the other')
    beside = [other for other in NOTES_ON_A_YEAR if other != kind and other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says what is not known of the plate\'s year')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        fields = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
        dated = [quote for quote in fields if text(quote['field']).lower() == DATE_FIELD]
        volumes = [quote for quote in fields if text(quote['field']).lower() == 'volume']
        others = [quote for quote in fields if text(quote['field']).lower() not in (DATE_FIELD, 'volume')]
        lines = [quote for quote in quotes if 'field' not in quote and SCAN_TEXT.fullmatch(text(quote.get('in')))
                 and item and SCAN_TEXT.fullmatch(text(quote.get('in'))).group(1) != item.group(1)]
        as_the_record = lambda quote: any(isinstance(entry, dict) and 'in' not in entry and text(entry.get('field')).lower() == DATE_FIELD
                                          and text(entry.get('words')) == text(quote.get('words')) for entry in read.get('date') or [])
        years = sorted({int(year) for quote in quotes for year in A_QUOTED_YEAR.findall(quote['words'])})
        if len(fields) + len(lines) != len(quotes):
            found.append(f'"notes" ({kind}): the words quoted are fields of the record of the plate\'s own book ("field": its name, and '
                         f'no address) and ONE line of the text of the scan of another book ("in": its address), and of no other page')
        elif len(dated) != 1 or not re.fullmatch(r'\d{4}', text(dated[0]['words'])):
            found.append(f'"notes" ({kind}): the date field of the record of the book is quoted once ("field": "date"), and its words '
                         f'are one year: a date field that says more says of what its year is the year')
        elif text(dated[0]['words']) != date or str((record.get('evidence') or {}).get('latest')) != date:
            found.append(f'"notes" ({kind}): the date field quoted is {dated[0]["words"]!r}, and the date in the credit is {date or "none"} '
                         f'("date", with "evidence.latest"): the credit\'s year is the record\'s date')
        elif not as_the_record(dated[0]):
            found.append(f'"notes" ({kind}): the date field is quoted as the record quotes it: "read.date" has the same words under the '
                         f'field "date"; a year that the record quotes from another field is a year of which the page says what it is')
        elif len(volumes) != 1 or text(volumes[0]['words']) != text(says.get('volume')):
            found.append(f'"notes" ({kind}): the field for the volume is quoted once ("field": "volume"), as the record has it '
                         f'("pageSays.volume"): the sentence speaks of this volume')
        elif re.search(r'\d{4}', text(volumes[0]['words'])):
            found.append(f'"notes" ({kind}): the field for the volume holds a year ({volumes[0]["words"]!r}): the record says of what '
                         f'its year is the year, and the note has its form for a date of the volume ("of": "volume")')
        elif not any(ISSUED_IN_PARTS.search(quote['words']) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted from another field of the record say that the work was issued in parts: '
                         f'the sentence says that the record does not say whether the year is that of this volume or of the '
                         f'beginning of the work, which was issued in parts')
        elif any(date in quote['words'] for quote in others):
            found.append(f'"notes" ({kind}): words quoted from another field of the record hold the year {date}: the record says of '
                         f'what its year is the year, and the note has one of its other forms ({", ".join(YEAR_OF)})')
        elif len(lines) != 1 or not re.search(r'\((?:1[5-9]|20)\d\d\)', lines[0]['words']):
            found.append(f'"notes" ({kind}): ONE line of the text of the scan of another book is quoted ("in": its address), with the '
                         f'year it gives a part of the work in round brackets: the sentence speaks of every year that was read')
        elif years[-1] > PRINTED_BY:
            found.append(f'"notes" ({kind}): a quoted year, {years[-1]}, is later than {PRINTED_BY}: the sentence says that the plate\'s '
                         f'ground holds under every year that was read, and under that year it does not')
    if set(note) - {'kind', 'of', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "of" and "quotes", and nothing else: no year of the plate\'s own printing and no '
                     f'sentence is typed into the note')
    return found


def notes_of(record):
    """The notes of a record that are notes: each a dict with a kind."""
    notes = record.get('notes')
    return [note for note in notes if isinstance(note, dict)] if isinstance(notes, list) else []


def note_of(record, kind):
    """The record's note of this kind, or None."""
    return next((note for note in notes_of(record) if note.get('kind') == kind), None)


# The part of a bird that a scan's edge cuts off, as a credit's sentence gives it: at most twelve plain words in small letters
# ("the tip of the tail"), so that no sentence of a record's own reaches the credit through it.
PART_OF_A_BIRD = re.compile(r"[a-z][a-z'’-]*(?:,? [a-z][a-z'’-]*){0,11}")


def note_quotes(note):
    """The words a note quotes from a fetched page: the entries that have words and say where they stand."""
    quotes = note.get('quotes')
    return [quote for quote in quotes if isinstance(quote, dict) and text(quote.get('words'))] if isinstance(quotes, list) else []


def quotes_problems(kind, note, needed=True):
    """The quotes of a note: words of a fetched page, each with the field of the plate's own page or the address of
    another fetched page. Never words read on the plate: a note says what the pages say, or that nothing says it."""
    quotes = note.get('quotes')
    if quotes is None and not needed:
        return []
    if not (isinstance(quotes, list) and quotes and len(note_quotes(note)) == len(quotes)
            and all(quote.get('on') is None and (text(quote.get('field')) or text(quote.get('in'))) for quote in quotes)):
        return [f'"notes" ({kind}): "quotes", the words of a fetched page the note rests on, each with the field of the plate\'s own '
                f'page ("field") or the address of the other fetched page ("in")']
    return []


# The mark of a dot above a letter, as it follows the small letter where a print sets a dot above a capital I and the
# word is written in small letters (answered on 17 December 2026): a lettered name with such dots is the name without them.
DOT_ABOVE = '\u0307'


def unmarked(words):
    """Words without the marks over their letters and the strokes through them, to tell one name in two spellings."""
    return ''.join({'ø': 'o', 'ö': 'o', 'ó': 'o', 'ô': 'o', 'ò': 'o', 'ä': 'a', 'á': 'a', 'à': 'a', 'â': 'a', 'å': 'a', 'é': 'e', 'è': 'e',
                    'ê': 'e', 'ë': 'e', 'ü': 'u', 'ú': 'u', 'ù': 'u', 'û': 'u', 'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ç': 'c',
                    'ñ': 'n', DOT_ABOVE: ''}.get(letter, letter) for letter in words)


def lettered_makers(record):
    """The lines the record quotes from the plate itself that say who made it ("read.artist", "on": "plate", with a word
    such as del., pinx., lith. or sc.), as they are compared."""
    entries = (record.get('read') or {}).get('artist')
    lines = [plain(text(entry.get('words'))) for entry in entries if isinstance(entry, dict) and entry.get('on') == 'plate'] if isinstance(entries, list) else []
    return [line for line in lines if LETTERED_MAKER.search(line)]


def sure_letters_problems(record, note):
    """The second form of the note "maker-unsure" (answered on 15 December 2026): "letters", the letters of the name
    in the print's line that each of two readers is sure of, in the order they stand in, and, where both readers are
    sure of it, "first", the place of the first of those letters in the name, counted from the name's first letter.
    Two lists of single letters, alike: a letter that one reader doubts is not given, in a note either. The note says
    that those letters fit none of the names the credit gives, so the import holds them to that: they cannot be read,
    in their order and with the first of them at its place where the note gives one, in a name of the credit as a
    print can write it: one word of the name, several of its words run together, or those with every word but the
    last cut to its first letter. A name is not given, and letters that fit a credited name are refused with that
    name."""
    kind, letters, first = note['kind'], note.get('letters'), note.get('first')
    single = lambda piece: isinstance(piece, str) and len(piece) == 1 and piece.isalpha()
    if not (isinstance(letters, list) and len(letters) == 2
            and all(isinstance(reading, list) and reading and all(single(piece) for piece in reading) for reading in letters)):
        return [f'"notes" ({kind}): "letters", the letters of the name in the print\'s line that each of two readers is sure of, in the '
                f'order they stand in: two lists of single letters']
    if letters[0] != letters[1]:
        return [f'"notes" ({kind}): the two readings are not sure of the same letters ({"".join(letters[0])!r} and {"".join(letters[1])!r}): '
                f'a letter that one reading doubts is not given, in a note either']
    if first is not None and not (isinstance(first, int) and not isinstance(first, bool) and first >= 1):
        return [f'"notes" ({kind}): "first", the place of the first of the letters in the name, counted from the name\'s first letter, '
                f'where both readers are sure of it: a whole number from 1 on']
    sure = [unmarked(letter.lower()).replace('ſ', 's') for letter in letters[0]]

    def holds(word):
        if first is not None and word[first - 1:first] != sure[0]:
            return False
        at = 0 if first is None else first
        for letter in sure if first is None else sure[1:]:
            at = word.find(letter, at) + 1
            if not at:
                return False
        return True

    def written(name):
        # a name as a print can write it: one of its words, several run together, or those with all but the last cut to a letter
        words = [word for word in lettered(name).split() if word]
        runs = [words[i:j] for i in range(len(words)) for j in range(i + 1, len(words) + 1)]
        return {''.join(run) for run in runs} | {''.join(word[0] for word in run[:-1]) + run[-1] for run in runs}
    fits = [name for name in drew(record) or [] if any(holds(form) for form in written(name))]
    if fits:
        where = '' if first is None else f', the first of them as letter {first} of the name'
        return [f'"notes" ({kind}): the letters both readings are sure of ({", ".join(letters[0])}) can be read, in that order{where}, in '
                f'{fits[0]}, whom the credit names: the note\'s second form says that what was read for certain of the print\'s line fits '
                f'none of the names the credit gives']
    return []


def maker_problems(record):
    """A credit names the one the plate prints as its maker: where the record quotes a line of the print that says who
    made it, one of those the credit names is in that line. A credit that gives somebody else, the author of the
    plate's book for one, is refused; where the line could not be read for certain the record has the note
    "maker-unsure" and quotes no such line."""
    lines, names = lettered_makers(record), drew(record)
    if not lines or names is None or note_of(record, MAKER_UNSURE) is not None:
        return []
    # A print can spell a name in its own letters ("H. Grönvold del. et lith." for Henrik Grønvold): the marks over a
    # letter and a stroke through it do not make it another name.
    if any(unmarked(plain(name.strip().split(' ')[-1])) in unmarked(line) for name in names for line in lines):
        return []
    return [f'"artist": the print letters who made it ({"; ".join(lines)}), and the credit names {text(record.get("artist"))}, whom '
            f'that line does not name. A credit names the one the plate prints as its maker; where the print\'s line could not be '
            f'read for certain, the record says so in a note ("{MAKER_UNSURE}") and quotes no name from it']


def unlettered(record):
    """Whether the record says, in a note, that its leaf letters no name for its bird (NAME_TIE_UNLETTERED)."""
    notes = record.get('notes')
    return isinstance(notes, list) and any(isinstance(note, dict) and note.get('kind') == NAME_TIE_UNLETTERED for note in notes)


def name_cut_off(record):
    """Whether the record says, in a note, that the scan cuts off the name printed under its plate (PRINTED_NAME_CUT_OFF)."""
    notes = record.get('notes')
    return isinstance(notes, list) and any(isinstance(note, dict) and note.get('kind') == PRINTED_NAME_CUT_OFF for note in notes)


def lettered(words):
    """A name as it is compared with a plate's lettering and with a list of names: small letters without the marks
    over them, the joined letters written out, and no hyphen, full stop or comma (NOVÆ-HOLLANDIÆ is novaehollandiae)."""
    return re.sub(r'\s+', ' ', re.sub(r'[-.,]', '', unmarked(plain(words)).replace('œ', 'oe'))).strip()


def listed_name_problems(kind, note, name, scientific, quotes):
    """A tie through a list of names, letter for letter (answered on 13 December 2026): the words quoted from the page
    Wikispecies has for the card's bird hold the lettered name as a whole name. A name that is only the beginning of a
    longer word of the list is not in the list. Where the list has the name in one other spelling alone, a last "i"
    against "ii" (spelled()), the note gives the list's spelling ("listed"), which the words quoted hold as a whole
    name; the credit's sentence then gives both spellings and says that they differ by that letter."""
    found, words = [], [quote['words'] for quote in quotes]
    whole = any(holds_name(quoted, name) for quoted in words)
    if 'listed' not in note:
        if not whole:
            short = lettered(name)
            # the name with its last "i" doubled, or with one of its last two taken off: the one other spelling spelled() takes
            other = short + 'i' if short.endswith('i') and not short.endswith('ii') else short[:-1] if short.endswith('ii') else None
            if other and any(holds_name(quoted, other) for quoted in words):
                found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {name!r}, the '
                             f'name the plate letters, letter for letter: they spell it with a last "i" against "ii". The note gives the '
                             f'list\'s spelling ("listed"), and the credit says both')
            elif any(lettered(name) in lettered(quoted) for quoted in words):
                found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} hold {name!r}, the name the '
                             f'plate letters, only as a part of a longer word: a name that is the beginning of another word of the list is '
                             f'not in the list')
            else:
                found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {name!r}, the '
                             f'name the plate letters: the list ties no other name')
        return found
    listed = text(note.get('listed'))
    if not listed:
        found.append(f'"notes" ({kind}): "listed", the name as the list spells it, in words')
    elif spelled(name, listed) == 'same':
        found.append(f'"notes" ({kind}): "listed" ({listed!r}) is the name the plate letters ({name!r}), capitals aside: the field is for '
                     f'a list that spells the name with a last "i" against "ii": leave it out')
    elif spelled(name, listed) != SPELLED_WITH_AN_I:
        found.append(f'"notes" ({kind}): {name!r}, the name the plate letters, and "listed" ({listed!r}) differ by more than a last "i" '
                     f'against "ii": they are two names, and a list that has another name ties nothing')
    elif whole:
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} hold {name!r} as the plate letters '
                     f'it: the list has the name itself, and "listed" is left out')
    elif not any(holds_name(quoted, listed) for quoted in words):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {listed!r}, the '
                     f'spelling the note says the list has ("listed"), as a whole name')
    return found


def one_letter_apart(one, other):
    """Whether two words have the same number of letters and differ in one of them: what a machine makes of a worn
    or a joined letter (it reads "æ" as "ce")."""
    return len(one) == len(other) and sum(a != b for a, b in zip(one, other)) == 1


def under_another_genus_problems(kind, note, name, scientific, quotes):
    """A tie through the plate's own book whose list of names gives the species word of the card's scientific name
    under another genus and in another spelling (answered on 15 December 2026): a second form of NAME_TIE_BOOK,
    for a book whose text does not have the card's scientific name as it is written today.

    "under" is that name as the text of the scan has it: a genus that is not the card's, and after it the species
    word of the card's scientific name in another spelling: in two words where the card's name has one, with one
    letter another (one_letter_apart(): what a machine makes of a joined letter), or both. The words quoted are of
    ONE text of the plate's own book. Among them are the heading of the bird's account ("heading": true), whose
    words the print letters, as both readings give them; and lines of that account's list of names ("list": true):
    one holds "under" letter for letter, and one holds the lettered name, letter for letter or with one letter
    another.

    The credit's sentence gives the lettered name and "under", and says that the list was read in the text of the
    scan as a machine read it and that the printed page itself was not read. That the quoted lines stand in the
    account the heading opens is held by the check of the fetched files, which reads the text."""
    found, under, readings = [], text(note.get('under')), note.get('readings')
    bare = lambda words: lettered(re.sub(r'[()\[\]]', '', words))
    joined = lambda words: ''.join(lettered(words).split()[1:])
    genus = lambda words: (lettered(words).split() or [''])[0]
    headings = [quote for quote in quotes if quote.get('heading') is True]
    listing = [quote for quote in quotes if quote.get('list') is True]
    held_nearly = lambda words: any(one_letter_apart(lettered(name), ' '.join(lettered(words).split()[at:at + len(lettered(name).split())]))
                                    for at in range(len(lettered(words).split())))
    if not SCIENTIFIC_NAME.fullmatch(under):
        found.append(f'"notes" ({kind}): "under", the name of the book\'s list that gives the card\'s species word under another '
                     f'genus, as the text of the scan has it: a genus and one or two more words')
    elif genus(under) == genus(scientific):
        found.append(f'"notes" ({kind}): "under" ({under!r}) is under the card\'s own genus: the form is for a list that gives the '
                     f'species word of {scientific} under another genus; a book that gives the card\'s scientific name itself has the '
                     f'note without "under"')
    elif lettered(under).split()[1:] == lettered(scientific).split()[1:]:
        found.append(f'"notes" ({kind}): "under" ({under!r}) spells the species word of {scientific} as the card does: the form is '
                     f'for another spelling, and its sentence says so')
    elif joined(under) != joined(scientific) and not one_letter_apart(joined(under), joined(scientific)):
        found.append(f'"notes" ({kind}): "under" ({under!r}) does not give the species word of {scientific}, in two words or with '
                     f'one letter another: a name with another species word ties nothing to the card\'s bird')
    if any(quote.get(mark) not in (None, True) for quote in quotes for mark in ('heading', 'list')):
        found.append(f'"notes" ({kind}): a quote says that it is the heading of the bird\'s account ("heading": true) or a line of '
                     f'its list of names ("list": true), or says neither')
    elif len({text(quote.get('in')) for quote in quotes}) != 1:
        found.append(f'"notes" ({kind}): with "under" the words quoted are of ONE text of the plate\'s own book, and every quote has '
                     f'the address of the same text')
    elif len(headings) != 1:
        found.append(f'"notes" ({kind}): with "under" one quote is the heading of the bird\'s account in the plate\'s own book '
                     f'("heading": true): the list of names is the list of that account, and of no other')
    elif not (isinstance(readings, list) and all(bare(headings[0]['words']) and bare(headings[0]['words']) in lettered(text(reading)) for reading in readings)):
        found.append(f'"notes" ({kind}): the print does not letter {headings[0]["words"]!r}, the heading of the account, as both '
                     f'readings give its lines: the account whose list is quoted is the account of the bird the print letters')
    elif not listing:
        found.append(f'"notes" ({kind}): with "under" the note quotes lines of the account\'s list of names ("list": true)')
    elif under and not any(plain(under) in plain(quote['words']) for quote in listing):
        found.append(f'"notes" ({kind}): no quoted line of the list of names holds {under!r} letter for letter: "under" is the name '
                     f'as the text of the scan has it')
    elif name and not any(lettered(name) in lettered(quote['words']) or held_nearly(quote['words']) for quote in listing):
        found.append(f'"notes" ({kind}): no quoted line of the list of names holds {name!r}, the name the plate letters, letter for '
                     f'letter or with one letter another: the list is the list of the lettered bird\'s account')
    return found


def lettered_title_problems(kind, record, note, name, on_the_plate):
    """A title that the plate letters beside the name of a tie that rests on a category of the file's page (answered
    on 15 December 2026): a field of NAME_TIE_CATEGORY, for a print whose title is spelled otherwise than the card's
    name where no page says that the two are one name.

    "title" is the title as the plate letters it, with its spelling; "titleReadings" are the title as each of two
    readers read it, and both hold it letter for letter (lettered()). The record quotes it as read on the plate
    under "read.name" ("on": "plate"). A title that is a name of the card itself, letter for letter, is left out: it
    tells nothing more; and so is one that is the note's own name.

    The credit's sentence shows the title as it is spelled, beside the name, and says of the two spellings nothing:
    that they are one name is said by no page that the note quotes."""
    found, title, readings = [], text(note.get('title')), note.get('titleReadings')
    if not title:
        found.append(f'"notes" ({kind}): "title", the title the plate letters beside the name, as it is spelled')
    elif lettered(title) in [lettered(each) for each in (text(record.get('bird')), text(record.get('scientific'))) if each]:
        found.append(f'"notes" ({kind}): "title" ({title!r}) is a name of the card itself, letter for letter: the field is for a title '
                     f'that the print spells otherwise than the card\'s name: leave it out')
    elif name and lettered(title) == lettered(name):
        found.append(f'"notes" ({kind}): "title" ({title!r}) is the name the note gives already: leave it out')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "titleReadings", the title as each of two readers read it: two readings')
    elif title and not all(lettered(title) in lettered(reading) for reading in readings):
        found.append(f'"notes" ({kind}): the two readings of the title do not both hold {title!r}: the credit shows the title as '
                     f'both readers read it, with its spelling')
    elif title and not any(lettered(title) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {title!r}: the title '
                     f'the credit shows is one the record quotes as read on the plate')
    return found


# The words by which a text gives the figures of a plate beside a name ("Figs. 4, 5", "Fig. 2").
FIGURES_OF_A_PLATE = re.compile(r'\bFigs?\b', re.I)


def by_the_english_name_problems(kind, record, note, name, scientific, quotes):
    """A tie through the plate's own book by the card's English name (answered on 17 December 2026): a third form of
    NAME_TIE_BOOK, for a plate that letters an English name of its time and no scientific name, where the text of its
    own volume gives the plate's figures under the card's English name and calls the bird by either English name.

    "english" is the card's English name, as the site's card bears it ("bird"). "latin" is the book's scientific name
    for the bird, as the text of the scan has it: a genus that is not the card's and a species word. The words quoted
    are of ONE text of the plate's own book. Among them: words that hold the card's English name with the plate's
    figures ("Figs. 4, 5") and the book's scientific name; and words that hold both English names, the lettered one
    and the card's. None holds the card's scientific name: a book that gives it has the note without "english".

    The credit is given the lettered name and the card's English name. Its sentence says that the book's scientific
    name for the bird is under another genus and that neither the plate nor its book has the card's scientific name;
    it gives no scientific name, and it does not say that the book's name is the card's bird. That the quoted words
    stand in the text is held by the check of the fetched files, which reads it."""
    found, english, latin, bird = [], text(note.get('english')), text(note.get('latin')), text(record.get('bird'))
    genus = lambda words: (lettered(words).split() or [''])[0]
    has = lambda quote, words: bool(words) and lettered(words) in lettered(quote['words'])
    if english != bird:
        found.append(f'"notes" ({kind}): "english" is {note.get("english")!r}: the form is told by the card\'s English name as the '
                     f'site\'s card bears it, {bird!r}')
    if not re.fullmatch(r'[A-Z][a-z]+ [a-z]+', latin):
        found.append(f'"notes" ({kind}): "latin", the book\'s scientific name for the bird, as the text of the scan has it: a genus '
                     f'and a species word')
    elif genus(latin) == genus(scientific):
        found.append(f'"notes" ({kind}): "latin" ({latin!r}) is under the card\'s own genus: the form is for a book whose scientific '
                     f'name for the bird is under another genus, and its sentence says so')
    if len({text(quote.get('in')) for quote in quotes}) != 1:
        found.append(f'"notes" ({kind}): with "english" the words quoted are of ONE text of the plate\'s own book, and every quote '
                     f'has that text\'s address')
    elif any(plain(scientific) in plain(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): words quoted from the plate\'s own book give the card\'s scientific name, {scientific}: '
                     f'such a book ties the lettered name itself, and the note has no "english"')
    elif not any(has(quote, bird) and FIGURES_OF_A_PLATE.search(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book give the plate\'s figures under the card\'s '
                     f'English name ({bird!r} with "Fig." or "Figs." beside it)')
    elif not any(has(quote, bird) and has(quote, name) for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold both English names, {name!r} and '
                     f'{bird!r}: the sentence says that the book calls the bird by either name')
    elif re.fullmatch(r'[A-Z][a-z]+ [a-z]+', latin) and not any(has(quote, bird) and has(quote, latin) for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {latin!r} beside the card\'s English '
                     f'name: "latin" is the book\'s scientific name for the bird, as the quoted text has it')
    return found


def letters_apart(one, other):
    """How many letters lie between two words: the least number of letters put in, taken out or set otherwise that
    makes the one of the other."""
    row = list(range(len(other) + 1))
    for i, a in enumerate(one, 1):
        corner, row[0] = row[0], i
        for j, b in enumerate(other, 1):
            corner, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, corner + (a != b))
    return row[-1]


# The most letters that may lie between the word a machine read and the printed word, where a note gives both.
A_SLIP_OF = 2


def by_the_index_problems(kind, record, note, name, scientific, quotes):
    """A tie through the index of the plate's own book where the machine's text has a slip (answered on 17 December
    2026): a fourth form of NAME_TIE_BOOK, for a plate that letters a story's name for its bird and no scientific
    name. The index of its own book sets that name beside one scientific name; the text of the scan, as a machine
    read it, has the genus of that name wrong by a letter or two, so that no quoted words of the text hold the card's
    scientific name; and the printed line, which holds it, was read once, on the picture of the index's leaf, which
    no script reads.

    "index" is that printed line: the address of the picture of the leaf ("in": a leaf of the plate's own book in the
    Internet Archive's book reader, a row of the fetch table), the line as it was read there ("words"), and that it
    was read once ("read": "once"). "machine" is the one word that the text of the scan has in the place of the
    printed genus. The words quoted are of ONE text of the plate's own book. One of them is the index's line as the
    machine has it: it holds the machine's word once, and with that word set right it holds the printed line. The
    machine's word and the genus of the card's scientific name differ in one letter or two (A_SLIP_OF); the printed
    line holds the card's scientific name; the index's line holds every word of the lettered name that has four
    letters or more; and a quote of the text holds the lettered name whole. The two readings of the caption are
    alike. No quoted words of the text hold the card's scientific name: a text that has it ties the name by the
    kind's first form.

    The credit is told that the tie goes through the index ("index"). Its sentence says which name the plate letters,
    that the index sets that name beside one scientific name, which the text of the scan has with a slip in the
    genus, that the picture of the index's leaf prints it as the card's scientific name, and that this printed line
    was read once. That the picture is a row of the fetch table is held by the check of the fetched files."""
    found, index, machine = [], note.get('index'), text(note.get('machine'))
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    genus = (scientific.split() or [''])[0]
    words_of = lambda words: re.findall(r'[^\W\d_]+', plain(words).lower())
    readings = note.get('readings')
    if not (isinstance(index, dict) and set(index) == {'in', 'words', 'read'} and text(index.get('in')) and text(index.get('words'))):
        found.append(f'"notes" ({kind}): "index", the printed line of the index of the plate\'s own book: the address of the '
                     f'picture of that leaf ("in"), the line as it was read there ("words"), and how often it was read ("read"), '
                     f'and nothing else')
        return found
    picture = LEAF_PICTURE.fullmatch(text(index.get('in')))
    if index.get('read') != 'once':
        found.append(f'"notes" ({kind}): "index" says how often its line was read ("read": "once"): the form is for a printed line '
                     f'that was read once, and the credit says so')
    if not (picture and item and picture.group(1) == item.group(1)):
        found.append(f'"notes" ({kind}): "index" is read on the picture of a leaf of the plate\'s own book in the {ARCHIVE}\'s book '
                     f'reader ("in"): the index of another book ties nothing to this plate')
    if isinstance(readings, list) and len(readings) == 2 and lettered(text(readings[0])) != lettered(text(readings[1])):
        found.append(f'"notes" ({kind}): the two readings of the caption differ ({readings[0]!r} and {readings[1]!r}): with "index" '
                     f'the note is for a caption that both readers give alike')
    if not re.fullmatch(r'[^\W\d_]+', machine):
        found.append(f'"notes" ({kind}): "machine", the word that the text of the scan has in the place of the printed genus: one word')
        return found
    has_it = re.compile(rf'(?<![^\W\d_]){re.escape(machine)}(?![^\W\d_])')
    line = [quote for quote in quotes if has_it.search(quote['words'])]
    apart = letters_apart(machine.lower(), genus.lower())
    if len({text(quote.get('in')) for quote in quotes}) != 1:
        found.append(f'"notes" ({kind}): with "index" the words quoted are of ONE text of the plate\'s own book, and every quote '
                     f'has that text\'s address')
    elif any(plain(scientific) in plain(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): words quoted from the text of the plate\'s own book give the card\'s scientific name, '
                     f'{scientific}, letter for letter: such a text ties the lettered name itself, and the note has no "index"')
    elif len(line) != 1 or len(has_it.findall(line[0]['words'])) != 1:
        found.append(f'"notes" ({kind}): one quote of the text of the scan is the index\'s line as the machine has it, with '
                     f'{machine!r} in it once ({len(line)} quotes have the word)')
    elif not 1 <= apart <= A_SLIP_OF:
        found.append(f'"notes" ({kind}): "machine" ({machine!r}) and the printed word, {genus!r}, differ in {apart} letters: the '
                     f'form takes a slip of one letter or of {A_SLIP_OF}, and a word that differs in more is another word')
    elif plain(scientific) not in plain(index['words']):
        found.append(f'"notes" ({kind}): the printed line ({index["words"]!r}) does not hold the card\'s scientific name, '
                     f'{scientific}: a line that prints another name ties nothing to the card\'s bird')
    elif plain(index['words']) not in plain(has_it.sub(genus, line[0]['words'])):
        found.append(f'"notes" ({kind}): the printed line ({index["words"]!r}) is not the index\'s line as the machine has it '
                     f'({line[0]["words"]!r}) with its one word set right: the two are one line of the index')
    elif name and not all(word in words_of(line[0]['words']) for word in words_of(name) if len(word) >= 4):
        found.append(f'"notes" ({kind}): the index\'s line ({line[0]["words"]!r}) does not hold the words of {name!r}, the name '
                     f'the plate letters: a line for another name sets nothing beside this one')
    elif name and not any(lettered(name) in lettered(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {name!r}, the name the plate letters')
    return found


def name_tie_problems(record, note, kinds):
    """A note on how the plate's name is tied to the card's bird (NAME_TIES): the name the plate letters, as each of
    two readers read it, and the words of a fetched page that tie it. The kind says what the tie rests on, and the
    quotes are held to it: the page Wikispecies has for the card's scientific name, with the lettered name in its
    words as a whole name (no letter before it and none after it), or, where the list spells that name with a last
    "i" against "ii" (spelled()), with the list's spelling in its words, which the note then gives ("listed"); the
    file's own page, with the card's scientific name in the words of a field that is no category; a
    category of that page alone; or a text of the plate's own book, with both names. A leaf of a book that letters no
    name at all (NAME_TIE_UNLETTERED) has the name its own book gives the bird, quoted from a text of that book, and
    that name in the words of the page Wikispecies has for the card's bird, as a whole name too. A tie to another name than the card's
    scientific name is no tie, and neither is anything that is not quoted from a fetched page."""
    kind, found = note['kind'], []
    name, scientific = text(note.get('name')), text(record.get('scientific'))
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the plate letters for its bird, which the credit gives' if kind != NAME_TIE_UNLETTERED
                     else f'"notes" ({kind}): "name", the name the plate\'s own book gives its bird, which the credit gives')
    elif lettered(name) in (lettered(scientific), lettered(text(record.get('bird')))):
        found.append(f'"notes" ({kind}): {name!r} is a name of the card itself, and a note on how a name is tied is for another name '
                     f'than the card\'s: leave the note out')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings' if kind != NAME_TIE_UNLETTERED
                     else f'"notes" ({kind}): "readings", what each of two readers found lettered on the leaf, in plain words: two readings')
    elif kind == NAME_TIE_UNLETTERED:
        if name and any(lettered(name) in lettered(reading) for reading in readings):
            found.append(f'"notes" ({kind}): a reading of the leaf holds {name!r}, so the leaf letters the name: the note is one of '
                         f'{", ".join(other for other in NAME_TIES if other != kind)}')
        if on_the_plate:
            found.append(f'"notes" ({kind}): the record quotes a name as printed on the plate ("read.name", "on": "plate"), so the '
                         f'leaf letters one: the note is for a leaf that letters no name')
    elif name and not all(lettered(name) in lettered(reading) for reading in readings):
        found.append(f'"notes" ({kind}): the two readings of the plate\'s lettering do not both hold {name!r}: the credit gives '
                     f'the name as both readers read it')
    elif name and not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    holds = lambda quote, words: plain(words) in plain(quote['words'])
    commons = (record.get('source') or {}).get('name') == COMMONS
    if unquoted or not scientific:
        pass
    elif kind == NAME_TIE_LIST:
        page = WIKISPECIES + scientific.replace(' ', '_')
        if not all(text(quote.get('in')) == page and 'field' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the page Wikispecies has for the card\'s bird ("in": {page}), and '
                         f'of no other page: a list of names ties a name to the bird whose list it is')
        elif name:
            found += listed_name_problems(kind, note, name, scientific, quotes)
    elif kind in (NAME_TIE_PAGE, NAME_TIE_CATEGORY):
        own = [entry for entry in (record.get('read') or {}).get('name') or []
               if isinstance(entry, dict) and text(entry.get('field')) and text(entry.get('field')) != CATEGORY_FIELD
               and 'in' not in entry and 'on' not in entry and scientific in text(entry.get('words'))]
        if not commons:
            found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own page speaks of the one plate; a plate from '
                         f'a book is tied by its book ("{NAME_TIE_BOOK}") or by a list of names ("{NAME_TIE_LIST}")')
        elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the file\'s own page, each with its field ("field"), and of no other page')
        elif kind == NAME_TIE_PAGE and not any(quote['field'] != CATEGORY_FIELD and holds(quote, scientific) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from a field of the file\'s page give the card\'s scientific name, {scientific}: '
                         f'a tie to another name is no tie to the card\'s bird; where only a category of the page gives it, the note is "{NAME_TIE_CATEGORY}"')
        elif kind == NAME_TIE_CATEGORY and not all(quote['field'] == CATEGORY_FIELD for quote in quotes):
            found.append(f'"notes" ({kind}): the note quotes categories of the file\'s page ("field": "{CATEGORY_FIELD}") and nothing else: '
                         f'it says that only a category ties the plate to the card\'s bird')
        elif kind == NAME_TIE_CATEGORY and not any(holds(quote, scientific) for quote in quotes):
            found.append(f'"notes" ({kind}): no category quoted gives the card\'s scientific name, {scientific}: a category of another '
                         f'bird ties nothing to the card\'s')
        elif kind == NAME_TIE_CATEGORY and own:
            found.append(f'"notes" ({kind}): the record quotes words of the file\'s page that give the card\'s scientific name in the '
                         f'field {own[0]["field"]} ("read.name"), so a category is not all that ties the plate: the note is "{NAME_TIE_PAGE}"')
    elif kind == NAME_TIE_BOOK:
        item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
        of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                          or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        if not from_a_book(record):
            found.append(f'"notes" ({kind}): the note is for a plate from a book, which its own book ties to a name')
        elif not all(of_the_book(quote) for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ("in": its address, a file of '
                         f'{item.group(1) if item else "the book"} at the Internet Archive), and of no other text')
        elif 'under' in note:
            # the book's list of names gives the card's species word under another genus and in another spelling
            found += under_another_genus_problems(kind, note, name, scientific, quotes)
        elif 'english' in note or 'latin' in note:
            # the book gives the plate's figures under the card's English name and calls the bird by either English name
            found += by_the_english_name_problems(kind, record, note, name, scientific, quotes)
        elif 'index' in note or 'machine' in note:
            # the index of the book sets the lettered name beside one scientific name, which the machine's text has with a
            # slip in the genus; the printed line was read once, on the picture of the index's leaf
            found += by_the_index_problems(kind, record, note, name, scientific, quotes)
        elif not any(holds(quote, scientific) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book give the card\'s scientific name, {scientific}: '
                         f'a tie to another name is no tie to the card\'s bird')
        elif name and not any(lettered(name) in lettered(quote['words']) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {name!r}, the name the plate letters')
    elif kind == NAME_TIE_UNLETTERED:
        item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
        page = WIKISPECIES + scientific.replace(' ', '_')
        of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                          or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        listed = lambda quote: 'field' not in quote and text(quote.get('in')) == page
        if not from_a_book(record):
            found.append(f'"notes" ({kind}): the note is for a leaf of a book, whose own book names the bird where the leaf letters no name')
        elif not all(of_the_book(quote) or listed(quote) for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ("in": its address, a file of '
                         f'{item.group(1) if item else "the book"} at the Internet Archive) and of the page Wikispecies has for the '
                         f'card\'s bird ("in": {page}), and of no other page')
        elif name and not any(of_the_book(quote) and lettered(name) in lettered(quote['words']) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {name!r}, the name the credit says the book gives the bird')
        elif name and not any(listed(quote) and holds_name(quote['words'], name) for quote in quotes):
            # letter for letter, as for a tie through a list: a name that is the beginning of a longer word of the list is not in it
            found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} hold {name!r}, the name the '
                         f'credit says the book gives the bird, only as a part of a longer word: a name that is the beginning of another '
                         f'word of the list is not in the list'
                         if any(listed(quote) and lettered(name) in lettered(quote['words']) for quote in quotes) else
                         f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {name!r}: '
                         f'the list ties no other name to the card\'s bird')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    if sum(other in NAME_TIES for other in kinds) > 1:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: the kind says what the tie rests on')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if kind == NAME_TIE_CATEGORY and ('title' in note or 'titleReadings' in note):
        # the title the plate letters beside the name, where it is spelled otherwise than the card's name
        found += lettered_title_problems(kind, record, note, name, on_the_plate)
    if kind != NAME_TIE_LIST and 'listed' in note:
        found.append(f'"notes" ({kind}): "listed", the spelling of a list of names, is for a tie that rests on such a list '
                     f'("{NAME_TIE_LIST}"): leave the field out')
    elif (set(note) - {'kind', 'name', 'readings', 'quotes', 'listed'}
          - (({'english', 'latin'} if 'under' not in note and ('english' in note or 'latin' in note)
              else {'index', 'machine'} if 'under' not in note and ('index' in note or 'machine' in note) else {'under'}) if kind == NAME_TIE_BOOK else set())
          - ({'title', 'titleReadings'} if kind == NAME_TIE_CATEGORY else set())):
        found.append(f'"notes" ({kind}): the kind, "name", "readings" and "quotes", and nothing else'
                     + (' but "listed", the list\'s spelling of the name where it differs from the plate\'s by a last "i" against "ii"' if kind == NAME_TIE_LIST else '')
                     + (' but "under", the name of the book\'s list that gives the card\'s species word under another genus' if kind == NAME_TIE_BOOK and ('under' in note or not ('english' in note or 'latin' in note or 'index' in note or 'machine' in note)) else '')
                     + (' but "index" and "machine", the printed line of the book\'s index as it was read once and the word the text of the scan has for the printed genus, where the index ties the plate' if kind == NAME_TIE_BOOK and 'under' not in note and not ('english' in note or 'latin' in note) and ('index' in note or 'machine' in note) else '')
                     + (' but "english" and "latin", the card\'s English name and the book\'s scientific name for the bird, where the book ties the plate by the card\'s English name' if kind == NAME_TIE_BOOK and 'under' not in note and ('english' in note or 'latin' in note) else '')
                     + (' but "title" and "titleReadings", a title the plate letters beside the name and its two readings' if kind == NAME_TIE_CATEGORY else ''))
    return found


def older_name_problems(record, note, kinds):
    """A note on a name that is tied in two steps (NAME_TIE_OLDER, answered on 13 December 2026): the print letters a
    name that is in no list that was read; the file's own page gives the plate another, older name; and the page
    Wikispecies has for the card's scientific name lists that older name. The note has the name the print letters
    ("name"), which the record quotes as read on the plate and which the credit gives ("printedName"); the older name
    ("older"), in words quoted from a field of the file's own page that is no category; and the words of the page of
    Wikispecies that hold the older name, which the record quotes under "read.name" too. Where those words also say
    that the older name was used for another bird, the note names that bird ("another"), which the words quoted hold.
    The words of Wikispecies hold each of the two as a whole name (holds_name()): a name that is only the beginning of
    a longer word of the list is not in the list.
    The credit's sentence says what the two pages say and no more: it does not say that the print's own name was found
    in a list. The line under "species" that says what the tie rests on is no file of this script's:
    test/plates.test.mjs holds the note to it."""
    kind, found = note['kind'], []
    name, older, another = text(note.get('name')), text(note.get('older')), text(note.get('another'))
    scientific = text(record.get('scientific'))
    page = WIKISPECIES + scientific.replace(' ', '_')
    read_name = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in read_name if entry.get('on') == 'plate']
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, as the record quotes it from the plate')
    elif lettered(name) in (lettered(scientific), lettered(text(record.get('bird')))):
        found.append(f'"notes" ({kind}): {name!r} is a name of the card itself, and the note is for a print that letters another name: leave the note out')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'of the note is a name the record quotes as read on the plate')
    elif text(record.get('printedName')) != name:
        found.append(f'"notes" ({kind}): the credit gives the name the print letters in a sentence of its own: "printedName" is {name!r}, '
                     f'the name of the note, and the note\'s sentence says what the two pages say')
    if not older:
        found.append(f'"notes" ({kind}): "older", the older name the file\'s own page gives the plate, which the credit gives')
    elif lettered(older) in (lettered(scientific), lettered(name)):
        found.append(f'"notes" ({kind}): {older!r} is the card\'s scientific name or the name the print letters, and the note is for another, '
                     f'older name that the file\'s page gives: where the page gives the card\'s scientific name the note is "{NAME_TIE_PAGE}", and '
                     f'where the page of Wikispecies lists the lettered name it is "{NAME_TIE_LIST}"')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    own = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
    listed = [quote for quote in quotes if 'field' not in quote and text(quote.get('in')) == page]
    if unquoted or not scientific or not older:
        pass
    elif (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own page gives the plate an older name; a plate from a '
                     f'book is tied by its book ("{NAME_TIE_BOOK}") or by a list of names ("{NAME_TIE_LIST}")')
    elif len(own) + len(listed) != len(quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the file\'s own page, each with its field ("field"), and of the page '
                     f'Wikispecies has for the card\'s bird ("in": {page}), and of no other page')
    elif not any(quote['field'] != CATEGORY_FIELD and lettered(older) in lettered(quote['words']) for quote in own):
        found.append(f'"notes" ({kind}): no words quoted from a field of the file\'s page that is no category give {older!r}, the older name '
                     f'the note says the page gives')
    elif not any(holds_name(quote['words'], older) for quote in listed):
        # letter for letter, as for a tie through a list: a name that is the beginning of a longer word of the list is not in it
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} hold {older!r}, the older name '
                     f'the file\'s page gives, only as a part of a longer word: a name that is the beginning of another word of the list '
                     f'is not in the list'
                     if any(lettered(older) in lettered(quote['words']) for quote in listed) else
                     f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {older!r}, the older name '
                     f'the file\'s page gives: the list ties no other name to the card\'s bird')
    elif not any(text(entry.get('in')) == page and holds_name(text(entry.get('words')), older) for entry in read_name):
        found.append(f'"notes" ({kind}): "read.name" quotes no words of the page Wikispecies has for {scientific} that hold {older!r}: the note '
                     f'is for a record whose tie rests on that page, and quotes its words as the record does')
    elif 'another' in note and not SCIENTIFIC_NAME.fullmatch(another):
        found.append(f'"notes" ({kind}): "another" is {note["another"]!r}: the scientific name of the other bird that the words of Wikispecies '
                     f'say the older name was also used for; leave the field out where they say no such thing')
    elif another and lettered(another) in (lettered(scientific), lettered(older), lettered(name)):
        found.append(f'"notes" ({kind}): {another!r} is the card\'s scientific name, the older name or the name the print letters, and '
                     f'"another" is another bird than the card\'s')
    elif another and not any(holds_name(quote['words'], another) for quote in listed):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {another!r}, the other '
                     f'bird the note says the older name was also used for')
    if 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of what the name was used for: this note, which says what the two pages say, '
                     f'or "nameOfAnother", and not both')
    beside = [other for other in kinds if other in NAME_TIES]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'name', 'older', 'another', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "older", "quotes" and, where the page of Wikispecies says that the older name was '
                     f'also used for another bird, "another", and nothing else')
    return found


def category_named(address):
    """The category whose page at Wikimedia Commons has this address, as a page that is filed under it names it."""
    name = text(address)[len(COMMONS_CATEGORY):]
    name = re.sub(rb'%([0-9A-Fa-f]{2})', lambda found: bytes.fromhex(found.group(1).decode('ascii')), name.encode('utf-8')).decode('utf-8', 'replace')
    return name.replace('_', ' ')


def page_name_source(note):
    """What ties the page's name in a note NAME_TIE_PAGE_NAME: "wikispecies" where its words of another page are of
    Wikispecies, "categories" where they are of pages of categories of Wikimedia Commons; None where they are neither
    or both."""
    others = [text(quote.get('in')) for quote in note_quotes(note) if 'in' in quote]
    if others and all(address.startswith(WIKISPECIES) for address in others):
        return 'wikispecies'
    if others and all(address.startswith(COMMONS_CATEGORY) for address in others):
        return 'categories'
    return None


def other_page_tie_problems(record, note, kinds):
    """A note on a name that one other page ties (NAME_TIES_BY_ANOTHER_PAGE, answered on 14 December 2026). The file's
    own page does not give the card's scientific name, and every step from the plate to the card's bird is quoted from
    a fetched page.

    NAME_TIE_PAGE_NAME: the print letters no name of a bird (the record quotes none as read on the plate, or a number
    alone). "name" is the name the file's own page gives the bird, held by words quoted from that page ("field"). The
    words quoted from the other source ("in") hold that name and the card's scientific name: the page Wikispecies has
    for the card's scientific name, or pages of categories of Wikimedia Commons, the first of them a category that
    the file's own page is filed under, as a quote of that page with the field "category" names it, and each further
    one a category that a page before it is filed under. The words of the other source hold each of the two names as
    a whole name (holds_name()): a name that is only the beginning of a longer word is another name.

    NAME_TIE_OTHER_FILE: "name" is a name written by hand on the print's mount, which two readers read alike
    ("readings") and which the record quotes as read on the plate. Words of the page of ONE other file of Wikimedia
    Commons ("in") hold that name and the card's scientific name. "gives" are the names the file's own page gives the
    plate, each held by words quoted from that page ("field").

    That the page's name is the card's bird stays a judgement of the pages quoted, written down in the note."""
    kind, found = note['kind'], []
    name, scientific = text(note.get('name')), text(record.get('scientific'))
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    holds = lambda quote, words: lettered(words) in lettered(quote['words'])
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own page names its bird; a plate from a book is tied '
                     f'by its book ("{NAME_TIE_BOOK}", "{NAME_TIE_UNLETTERED}") or by a list of names ("{NAME_TIE_LIST}")')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the file\'s own page gives the bird, which the credit gives' if kind == NAME_TIE_PAGE_NAME
                     else f'"notes" ({kind}): "name", the name written by hand on the print\'s mount, which the credit gives')
    elif lettered(name) == lettered(scientific):
        found.append(f'"notes" ({kind}): {name!r} is the card\'s scientific name, and the note is for another name that one other '
                     f'page ties to it: leave the note out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    own = [quote for quote in quotes if 'in' not in quote]
    others = [quote for quote in quotes if 'in' in quote]
    if kind == NAME_TIE_PAGE_NAME:
        named = [words for words in on_the_plate if A_WORD.search(words)]
        if named:
            found.append(f'"notes" ({kind}): the record quotes a name as read on the plate ("read.name", "on": "plate": {named[0]!r}), so the '
                         f'plate letters one: the note is for a plate that letters no name of a bird, or a number alone')
        page = WIKISPECIES + scientific.replace(' ', '_')
        if unquoted or not scientific or not name:
            pass
        elif not any(holds(quote, name) for quote in own):
            found.append(f'"notes" ({kind}): no words quoted from the file\'s own page ("field") hold {name!r}, the name the note says '
                         f'that page gives the bird')
        elif any(holds(quote, scientific) for quote in own):
            found.append(f'"notes" ({kind}): words quoted from the file\'s own page give the card\'s scientific name, {scientific}: the '
                         f'page ties the plate itself, and the note is left out')
        elif not others:
            found.append(f'"notes" ({kind}): no words quoted from another page ("in"): one other source says that the page\'s name is the '
                         f'card\'s bird, the page Wikispecies has for the card\'s scientific name ({page}) or pages of categories of {COMMONS}')
        elif page_name_source(note) is None or any('field' in quote and quote['field'] != CATEGORY_FIELD for quote in others) \
                or (page_name_source(note) == 'wikispecies' and not all(text(quote['in']) == page and 'field' not in quote for quote in others)):
            found.append(f'"notes" ({kind}): the words quoted from other pages are of ONE source: the page Wikispecies has for the card\'s '
                         f'scientific name ("in": {page}), or pages of categories of {COMMONS} ("in": {COMMONS_CATEGORY}...), and of no '
                         f'other page and not of both')
        else:
            if page_name_source(note) == 'categories':
                # The chain of categories: from a category the file's own page is filed under, by the categories each page is filed under.
                reached = {COMMONS_CATEGORY + text(quote['words']) for quote in own if quote.get('field') == CATEGORY_FIELD}
                address = lambda quote: COMMONS_CATEGORY + category_named(quote['in'])
                grew = True
                while grew:
                    more = {COMMONS_CATEGORY + text(quote['words']) for quote in others if quote.get('field') == CATEGORY_FIELD and address(quote) in reached}
                    grew = not more <= reached
                    reached |= more
                beyond = [quote['in'] for quote in others if address(quote) not in reached]
                if beyond:
                    found.append(f'"notes" ({kind}): {beyond[0]} is the page of no category that the file\'s own page, or a page of a category '
                                 f'quoted before it, is filed under: the pages of categories begin with a category the file\'s own page is filed '
                                 f'under, quoted from that page with the field "{CATEGORY_FIELD}", and each further one is a category that a '
                                 f'page before it is filed under, quoted from that page with the same field')
            source = f'the page of Wikispecies for {scientific}' if page_name_source(note) == 'wikispecies' else f'the pages of categories of {COMMONS}'
            # letter for letter, as for a tie through a list: a name that is the beginning of a longer word is another name
            if not any(holds_name(quote['words'], name) for quote in others):
                found.append(f'"notes" ({kind}): the words quoted from {source} hold {name!r}, the name the file\'s own page gives the '
                             f'bird, only as a part of a longer word: a name that is the beginning of another word is not that name'
                             if any(holds(quote, name) for quote in others) else
                             f'"notes" ({kind}): the words quoted from {source} do not hold {name!r}, the name the file\'s own page gives '
                             f'the bird: they tie no other name')
            elif not any(holds_name(quote['words'], scientific) for quote in others):
                found.append(f'"notes" ({kind}): the words quoted from {source} do not hold {scientific}, the card\'s scientific name: a '
                             f'tie to another name is no tie to the card\'s bird')
        if set(note) - {'kind', 'name', 'quotes'}:
            found.append(f'"notes" ({kind}): the kind, "name" and "quotes", and nothing else')
    else:
        readings, gives = note.get('readings'), note.get('gives')
        if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
            found.append(f'"notes" ({kind}): "readings", the name written by hand on the mount as each of two readers read it: two readings')
        elif text(readings[0]) != text(readings[1]):
            found.append(f'"notes" ({kind}): the two readings of the hand-written name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                         f'for a name that two readers read alike')
        elif name and lettered(name) not in lettered(readings[0]):
            found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
        elif name and not any(lettered(name) in lettered(words) for words in on_the_plate):
            found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                         f'the credit gives is a name the record quotes as read on the plate')
        given = isinstance(gives, list) and bool(gives) and all(text(other) for other in gives)
        if not given:
            found.append(f'"notes" ({kind}): "gives", the names the file\'s own page gives the plate, each as the page has it')
        own_page = text((record.get('scan') or {}).get('page'))
        pages = sorted({text(quote['in']) for quote in others})
        if unquoted or not scientific or not name:
            pass
        elif len(pages) != 1 or not COMMONS_PAGE.fullmatch(pages[0]) or pages[0] == own_page:
            found.append(f'"notes" ({kind}): the words quoted from another page ("in") are of the page of ONE other file of {COMMONS}, '
                         f'and not of the plate\'s own page or of any other page')
        elif not any(holds(quote, name) and holds(quote, scientific) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted from the page of the other file hold both {name!r} and {scientific}, the '
                         f'card\'s scientific name: the note says that that page sets the hand-written name equal to the card\'s')
        elif not own:
            found.append(f'"notes" ({kind}): no words quoted from the file\'s own page ("field"): the note quotes the names that page gives the plate')
        elif any(holds(quote, scientific) for quote in own):
            found.append(f'"notes" ({kind}): words quoted from the file\'s own page give the card\'s scientific name, {scientific}: the '
                         f'page ties the plate itself, and the note is left out')
        elif given and not all(any(holds(quote, other) for quote in own) for other in gives):
            missing = next(other for other in gives if not any(holds(quote, other) for quote in own))
            found.append(f'"notes" ({kind}): no words quoted from the file\'s own page hold {missing!r}, a name the note says that page gives the plate')
        if set(note) - {'kind', 'name', 'readings', 'gives', 'quotes'}:
            found.append(f'"notes" ({kind}): the kind, "name", "readings", "gives" and "quotes", and nothing else')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    if sum(other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE for other in kinds) > 1:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: the kind says what the tie rests on')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    return found


def holds_name(words, name):
    """Whether words hold a name as a whole name, as lettered() compares them: no letter stands before it and none
    follows it. "Scops kennicotti" is not held by "Scops kennicottii", of which it is the beginning."""
    return bool(lettered(name)) and re.search(rf'(?<![^\W\d_]){re.escape(lettered(name))}(?![^\W\d_])', lettered(words)) is not None


# What spelled() says of two spellings that differ in one thing alone, a last "i" against "ii".
SPELLED_WITH_AN_I = 'i'


def spelled(one, other):
    """How two spellings of one name stand to each other, as lettered() compares them (capitals and marks aside):
    'same' where they are the same letter for letter; SPELLED_WITH_AN_I where they differ in one thing alone, one ends
    in a single "i" where the other ends in "ii" (the ending of a name made from a person's name, which old books
    write both ways); None for any other difference: such names are two names."""
    short, long = sorted((lettered(one), lettered(other)), key=len)
    if not short:
        return None
    if short == long:
        return 'same'
    return SPELLED_WITH_AN_I if long == short + 'i' and short.endswith('i') and not short.endswith('ii') else None


def one_letter_more_or_less(one, other):
    """Whether two words differ by one letter more or less: the longer is the shorter with one letter put in, at any
    place ("cerulea" and "caerulea"). Two words that are alike, two of one length and two that differ by more are not."""
    short, long = sorted((one, other), key=len)
    return len(long) == len(short) + 1 and any(long[:at] + long[at + 1:] == short for at in range(len(long)))


# The letters of a Roman number, and a plate's number as a print letters it: words and, last, a Roman number.
ROMAN_LETTERS = 'ivxlcdm'
PLATE_NUMBER = re.compile(r'((?:[^\W\d_]+\.? )+)([IVXLCDM]+)\.?')


def number_in(words, number):
    """How words hold a plate's number (PLATE_NUMBER, "Plate XXXV"), capitals aside: the number as the words have it
    and 'same' where it stands there letter for letter; the number as the words have it and 'one letter' where its
    Roman number differs in ONE letter and the letter that stands in that place is no letter of a Roman number (a
    text that a machine read has "PLATE XXXY" for a worn V); None for any other difference, and where the words do
    not have it: a number that differs by a letter of a Roman number is another plate's."""
    said = PLATE_NUMBER.fullmatch(re.sub(r'\s+', ' ', text(number)))
    if not said:
        return None
    before, roman = said.group(1), said.group(2).lower()
    close = None
    for have in re.finditer(rf'(?<![^\W\d_]){re.escape(before)}([^\W\d_]+)(?![^\W\d_])', re.sub(r'\s+', ' ', text(words)), flags=re.I):
        letters = have.group(1).lower()
        if letters == roman:
            return have.group(0), 'same'
        differ = [at for at in range(len(roman)) if letters[at] != roman[at]] if len(letters) == len(roman) else []
        if len(differ) == 1 and letters[differ[0]] not in ROMAN_LETTERS:
            close = close or (have.group(0), 'one letter')
    return close


def numbers_in(words, number):
    """Every plate number that words hold in the words of this number: "Plate" and a Roman number, and the number as
    number_in() takes it, each as the words have it. An entry of a book names one plate; words that hold two hold
    more than the entry."""
    said = PLATE_NUMBER.fullmatch(re.sub(r'\s+', ' ', text(number)))
    if not said:
        return []
    taken = (number_in(words, number) or [None])[0]
    found = []
    for have in re.finditer(rf'(?<![^\W\d_]){re.escape(said.group(1))}([^\W\d_]+)(?![^\W\d_])', re.sub(r'\s+', ' ', text(words)), flags=re.I):
        if (all(letter in ROMAN_LETTERS for letter in have.group(1).lower()) or have.group(0) == taken) and have.group(0).lower() not in [one.lower() for one in found]:
            found.append(have.group(0))
    return found


# A field of a file's page whose name says that it gives an older name ("Old Latin name").
OLDER_NAME_FIELD = re.compile(r'(?<![^\W\d_])(?:old|older|former|formerly|obsolete|synonym|synonyms|basionym|protonym)(?![^\W\d_])', re.I)


def book_other_file_problems(record, note, kinds):
    """A note on an older name of a print from a book that only the page of another file ties (NAME_TIE_BOOK_OTHER_FILE,
    answered on 14 December 2026). Nobody reviewed such a leaf's name by hand, so every step that ties the plate to its
    card's bird is quoted from a fetched page, and none is inferred.

    "name" is the name the print letters, as two readings give it alike ("readings") and as the record quotes it from
    the plate; it is no name of the card. "book" is the name the plate's own book gives the bird in its text, held by
    words quoted from a text of that book ("in": its address), which hold no name of the card either. The words quoted
    from the page of ONE other file of Wikimedia Commons ("in": its address, each with the "field" of that page they
    stand in) hold the book's name and the card's scientific name, each in a field of its own: the field with the
    book's name is one whose name says that it gives an older name (OLDER_NAME_FIELD, "Old Latin name"), and the
    field with the card's scientific name is not such a field. Where the page spells the book's name with a last
    "i" against "ii", "older" is the page's spelling as it stands, and the credit gives both; any other difference is
    no tie.

    That the page's older name is the card's bird stays a judgement of the page quoted, written down in the note. The
    sentence does not say that the two files show the same plate: no fetched page says so.

    The second form is for a leaf that letters no name of a bird, only its number. "number" stands in the place of
    "name": the plate's number in the words the print letters it in, which the two readings give alike and the record
    quotes from the plate; the words the record quotes from the plate hold no word of the book's name (a print that
    letters that name is the first form's). The words quoted from the plate's own book hold the number beside the
    book's name (number_in()), and no second plate number (numbers_in()); where they have it with one letter that is
    no letter of a Roman number, "machine" is the number as they have it. The other page is quoted by its two fields, as in the first form, or by ONE passage of
    its own text ("passage": true, and no field) that holds the book's name, by the same spelling, and the card's
    scientific name."""
    kind, found = note['kind'], []
    name, book, older = text(note.get('name')), text(note.get('book')), text(note.get('older'))
    by_number, number, machine = 'number' in note, text(note.get('number')), text(note.get('machine'))
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    of_the_card = lambda words: next((own for own in (scientific, bird) if own and lettered(own) in lettered(words)), None)
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose own book names the bird; a file of '
                     f'{COMMONS} is tied by its own page ("{NAME_TIE_PAGE}", "{NAME_TIE_CATEGORY}") or by one other page '
                     f'("{NAME_TIE_PAGE_NAME}", "{NAME_TIE_OTHER_FILE}")')
    readings = note.get('readings')
    if by_number:
        words_of_the_book = [word for word in lettered(book).split() if len(word) > 2]
        if 'name' in note:
            found.append(f'"notes" ({kind}): the note has "name", the name the print letters for its bird, or "number", the number of a '
                         f'plate that letters no name of a bird, and not both')
        elif not PLATE_NUMBER.fullmatch(number):
            found.append(f'"notes" ({kind}): "number" is {note["number"]!r}: the plate\'s number in the words the print letters it in, '
                         f'which end with a Roman number ("Plate XXXV")')
        elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
            found.append(f'"notes" ({kind}): "readings", the print\'s lettering of its number as each of two readers read it: two readings')
        elif text(readings[0]) != text(readings[1]):
            found.append(f'"notes" ({kind}): the two readings of the plate\'s number differ ({readings[0]!r} and {readings[1]!r}): the note is '
                         f'for a number that two readers read alike')
        elif lettered(number) not in lettered(readings[0]):
            found.append(f'"notes" ({kind}): the two readings do not hold {number!r}: the credit gives the number as both readers read it')
        elif not any(lettered(number) in lettered(words) for words in on_the_plate):
            found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {number!r}: the number '
                         f'the credit gives is one the record quotes as read on the plate')
        elif any(of_the_card(words) for words in [readings[0]] + on_the_plate):
            own = next(of_the_card(words) for words in [readings[0]] + on_the_plate if of_the_card(words))
            found.append(f'"notes" ({kind}): the print\'s lettering holds {own!r}, a name of the card itself, and the note is for a print '
                         f'that letters no name of a bird: leave the note out')
        elif any(holds_name(words, word) for words in [readings[0]] + on_the_plate for word in words_of_the_book):
            word = next(word for words in [readings[0]] + on_the_plate for word in words_of_the_book if holds_name(words, word))
            found.append(f'"notes" ({kind}): the print\'s lettering holds {word!r}, a word of {book!r}, the name the book gives the bird: a '
                         f'print that letters that name has "name" and not "number"')
    elif not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, which the credit gives')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    elif any(of_the_card(words) for words in [name, readings[0]] + on_the_plate):
        own = next(of_the_card(words) for words in [name, readings[0]] + on_the_plate if of_the_card(words))
        found.append(f'"notes" ({kind}): the print\'s lettering holds {own!r}, a name of the card itself, and the note is for a print '
                     f'that letters another name than the card\'s: leave the note out')
    if not book:
        found.append(f'"notes" ({kind}): "book", the name the plate\'s own book gives the bird in its text, which the credit gives')
    elif of_the_card(book):
        found.append(f'"notes" ({kind}): {book!r} holds {of_the_card(book)!r}, a name of the card itself: where the plate\'s own book '
                     f'gives the card\'s scientific name, the note is "{NAME_TIE_BOOK}"')
    elif not re.fullmatch(r'[^\W\d_]+(?: [^\W\d_]+){1,2}', lettered(book)):
        found.append(f'"notes" ({kind}): "book" is {note["book"]!r}: the name the book gives the bird, a genus and one or two more words, '
                     f'and nothing else: a word that two names share ties nothing')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    in_the_book = [quote for quote in quotes if of_the_book(quote)]
    others = [quote for quote in quotes if not of_the_book(quote)]
    pages = sorted({text(quote.get('in')) for quote in others})
    own_pages = (text((record.get('scan') or {}).get('page')), text((record.get('source') or {}).get('page')))
    # the second form: one passage of the other page's own text in the place of its two fields
    passages = [quote for quote in others if quote.get('passage') is True]
    by_passage = by_number and bool(passages)
    numbered = next((have for have in (number_in(quote['words'], number) for quote in in_the_book if holds_name(quote['words'], book)) if have), None) \
        if by_number and PLATE_NUMBER.fullmatch(number) and book else None
    numbers = [have for quote in in_the_book if holds_name(quote['words'], book) for have in numbers_in(quote['words'], number)] if numbered else []
    if unquoted or not scientific or not book or not from_a_book(record):
        pass
    elif not in_the_book:
        found.append(f'"notes" ({kind}): no words quoted from a text of the plate\'s own book ("in": its address, a file of '
                     f'{item.group(1) if item else "the book"} at the {ARCHIVE}): the note quotes the words in which the book names the bird')
    elif not any(holds_name(quote['words'], book) for quote in in_the_book):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {book!r}, the name the note says the book gives the bird')
    elif any(of_the_card(quote['words']) for quote in in_the_book):
        own = next(of_the_card(quote['words']) for quote in in_the_book if of_the_card(quote['words']))
        found.append(f'"notes" ({kind}): the words quoted from the plate\'s own book hold {own!r}, a name of the card itself: the book '
                     f'ties the plate, and the note is "{NAME_TIE_BOOK}" or is left out')
    elif by_number and PLATE_NUMBER.fullmatch(number) and not numbered:
        found.append(f'"notes" ({kind}): the words quoted from the plate\'s own book that hold {book!r} do not hold the plate\'s number '
                     f'{number!r}, letter for letter or with ONE letter that is no letter of a Roman number in the place of one: the number '
                     f'is what ties the leaf to the book\'s words, and a number that differs by a letter of a Roman number is another plate\'s')
    elif by_number and len(numbers) > 1:
        found.append(f'"notes" ({kind}): the words quoted from the plate\'s own book that hold {book!r} hold more than one plate number '
                     f'({numbers[0]!r} and {numbers[1]!r}): the note quotes the one entry that names the bird with its plate, and the '
                     f'number of the entry before or after it ties nothing')
    elif numbered and numbered[1] == 'one letter' and machine != numbered[0]:
        found.append(f'"notes" ({kind}): the words quoted from the plate\'s own book have the plate\'s number as {numbered[0]!r}, with one '
                     f'letter that is no letter of a Roman number: the note holds both as they stand, "number" and "machine": {numbered[0]!r}')
    elif numbered and numbered[1] == 'same' and 'machine' in note:
        found.append(f'"notes" ({kind}): "machine" is {note["machine"]!r}, and the words quoted from the plate\'s own book have the '
                     f'plate\'s number letter for letter: leave the field out')
    elif len(pages) != 1 or not COMMONS_PAGE.fullmatch(pages[0]) or pages[0] in own_pages:
        found.append(f'"notes" ({kind}): the words quoted from another page ("in") are of the page of ONE other file of {COMMONS}, '
                     f'and not of the plate\'s own page, of its book\'s page or of any other page')
    elif by_passage and (len(others) != 1 or 'field' in others[0]):
        found.append(f'"notes" ({kind}): the page of the other file is quoted by ONE passage of its own text ("passage": true, and no '
                     f'"field"), which holds both names, or by its two fields, and not by both')
    elif by_passage and not (holds_name(others[0]['words'], scientific) and holds_name(others[0]['words'], older or book)):
        lacks = scientific if not holds_name(others[0]['words'], scientific) else (older or book)
        found.append(f'"notes" ({kind}): the passage quoted from the page of the other file does not hold {lacks!r} as a whole name: one '
                     f'passage of that page holds the name the book gives the bird and the card\'s scientific name, or it ties nothing')
    elif any(quote.get('passage') is not None for quote in others) and not by_passage:
        found.append(f'"notes" ({kind}): "passage" is for a note with "number": a print that letters a name is tied by the two fields of '
                     f'the other file\'s page, each with its field ("field"), and "passage" is true or is left out')
    elif not by_passage and not all(text(quote.get('field')) for quote in others):
        found.append(f'"notes" ({kind}): the words quoted from the page of the other file are the words of fields of that page, each '
                     f'with its field ("field") beside the page\'s address ("in")')
    elif not any(holds_name(quote['words'], scientific) for quote in others):
        found.append(f'"notes" ({kind}): the words quoted from the page of the other file do not hold {scientific}, the card\'s '
                     f'scientific name: a tie to another name is no tie to the card\'s bird')
    elif 'older' in note and spelled(book, older) != SPELLED_WITH_AN_I:
        found.append(f'"notes" ({kind}): "older" is {note["older"]!r}, which is the book\'s name letter for letter: leave the field out' if spelled(book, older) == 'same'
                     else f'"notes" ({kind}): "older" is {note["older"]!r}, which differs from {book!r}, the name the book gives, by more than a last '
                          f'"i" against "ii": two names that differ by another letter are two names, and the tie is no tie')
    elif not any(holds_name(quote['words'], older or book) for quote in others):
        found.append(f'"notes" ({kind}): the words quoted from the page of the other file do not hold {(older or book)!r} as a whole name: '
                     + (f'the note says that the page spells the book\'s name so' if older else f'the page gives no name that is the book\'s '
                        f'letter for letter; where it spells that name with a last "i" against "ii", the note gives the page\'s spelling ("older")'))
    # Which field holds which name: the credit says that the page gives the book's name as an older name of the bird it
    # names by the card's scientific name, so the two names stand in two fields, and the fields' names say which is which.
    elif not by_passage and any(holds_name(quote['words'], scientific) and holds_name(quote['words'], older or book) for quote in others):
        both = next(quote for quote in others if holds_name(quote['words'], scientific) and holds_name(quote['words'], older or book))
        found.append(f'"notes" ({kind}): the field {both["field"]!r} of the other file\'s page holds both {(older or book)!r} and {scientific}: '
                     f'the note quotes two fields of that page, one that gives the book\'s name as an older name and another that gives '
                     f'the card\'s scientific name, and one field that has both does not say which of the two is the older')
    elif not by_passage and not any(OLDER_NAME_FIELD.search(quote['field']) for quote in others if holds_name(quote['words'], older or book)):
        field = next(quote['field'] for quote in others if holds_name(quote['words'], older or book))
        found.append(f'"notes" ({kind}): {field!r}, the field of the other file\'s page that holds {(older or book)!r}, does not say that '
                     f'the name is an older one (as "Old Latin name" does): the credit says that the page gives that name as an older '
                     f'name of the bird, and a field that says no such thing does not say so')
    elif not by_passage and all(OLDER_NAME_FIELD.search(quote['field']) for quote in others if holds_name(quote['words'], scientific)):
        field = next(quote['field'] for quote in others if holds_name(quote['words'], scientific))
        found.append(f'"notes" ({kind}): {field!r}, the field of the other file\'s page that holds {scientific}, the card\'s scientific '
                     f'name, gives an older name: the page then says that the card\'s name is an old one, and not that the book\'s name '
                     f'is an older name of the card\'s bird')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE + (RACE_NOT_TOLD,) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'name', 'readings', 'book', 'older', 'quotes'} - ({'number', 'machine'} if by_number else set()):
        found.append(f'"notes" ({kind}): the kind, "name" (or, for a plate that letters no name of a bird, "number", with "machine" where '
                     f'the book\'s text has the number with one other letter), "readings", "book", "quotes" and, where the page of the other '
                     f'file spells the book\'s name with a last "i" against "ii", "older", and nothing else')
    return found


def age_words(words):
    """The words for an age that words hold (AGE_WORDS), as whole words, capitals and the marks over letters aside,
    and the pairs of words that say an age together (AGE_PHRASES)."""
    found = re.findall(r'[^\W\d_]+', unmarked(plain(words)))
    spaced = ' ' + ' '.join(found) + ' '
    return [word for word in found if word in AGE_WORDS] + [phrase for phrase in AGE_PHRASES if f' {phrase} ' in spaced]


def age_from_plumage_problems(record, note, kinds):
    """A note on a bird's age that rests on its plumage alone (AGE_FROM_PLUMAGE, answered on 12 December 2026). The
    note has the age ("age", one word of AGES); the print's lettering as each of two readers read it ("readings"),
    alike, which the record quotes as read on the plate and which has no word of an age, as nothing else has that the
    record quotes as read on the plate; and words of the plate's own
    page ("quotes", each with its field) that name the card's bird and have no word of an age either. So the credit
    says what the plate shows, and that neither the print nor its page says so. A print or a page that says the age
    itself needs no such note, and a book's words on the plumage are no quote of the plate's page."""
    kind, found = note['kind'], []
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    on_the_plate = [text(entry.get('words')) for entries in (record.get('read') or {}).values() if isinstance(entries, list)
                    for entry in entries if isinstance(entry, dict) and entry.get('on') == 'plate']
    if note.get('age') not in AGES:
        found.append(f'"notes" ({kind}): "age", what the plumage shows the bird to be, one of: {", ".join(AGES)}')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the print\'s lettering differ ({readings[0]!r} and {readings[1]!r}): the note '
                     f'is for a lettering that two readers read alike')
    elif age_words(readings[0]):
        found.append(f'"notes" ({kind}): the print\'s lettering holds {age_words(readings[0])[0]!r}, a word for an age: the print says the '
                     f'bird\'s age itself, and the note is for a plate whose age nothing but the plumage tells')
    elif not any(lettered(readings[0]) in lettered(words) or lettered(words) in lettered(readings[0]) for words in on_the_plate):
        found.append(f'"notes" ({kind}): the record quotes no lettering of the plate ("on": "plate") that is the lettering the two '
                     f'readings give ({readings[0]!r}): the note rests on the lettering the record quotes as read on the plate')
    elif any(age_words(words) for words in on_the_plate):
        # the two readings may be a part of what the record quotes from the plate: what they leave out is read too
        aged = next(word for words in on_the_plate for word in age_words(words))
        found.append(f'"notes" ({kind}): the record quotes {aged!r}, a word for an age, as read on the plate ("on": "plate"), whatever '
                     f'the two readings give: the print says the bird\'s age itself, and the note is for a plate whose age nothing but '
                     f'the plumage tells')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if unquoted:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"), and of no other '
                     f'page: a book\'s words on the plumage are not what the note rests on')
    elif not any(own and lettered(own) in lettered(quote['words']) for quote in quotes for own in (scientific, bird)):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own page name the card\'s bird ({scientific} or {bird}): the '
                     f'note quotes the words in which the page names the bird, which say nothing of its age')
    else:
        aged = [word for quote in quotes for word in age_words(quote['words'])]
        if aged:
            found.append(f'"notes" ({kind}): the words quoted from the plate\'s own page hold {aged[0]!r}, a word for an age: the page says '
                         f'the bird\'s age itself, and the note is for a plate whose age nothing but the plumage tells')
    if set(note) - {'kind', 'age', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "age", "readings" and "quotes", and nothing else: no book and no feature of the plumage '
                     f'is named')
    return found


# One more form of the note on a lettered name of which one word was not read for certain (answered on 17 December
# 2026): the word that was read is the SECOND word of a second name that the plate letters under its title.
SECOND_WORD_READ = 'second'


def second_word_read_problems(record, note, kinds):
    """One more form of the note on a lettered name of which one word was not read for certain (NAME_WORD_UNSURE,
    "which": "second", answered on 17 December 2026). Under its title the plate letters a second name of two words.
    "word" is its second word, which is the second word of the card's scientific name, as the card writes it, and
    "readings" is that word as each of two readers read it, alike. The first word was not read for certain, is not
    the first word of the card's scientific name, and is given nowhere: a reading is ONE word, the note holds no
    other word, and the record quotes the one word alone as read on the plate ("read.name"), beside whatever else
    the plate letters; no lettering that the record quotes as read on the plate has a word before that word.
    "quotes" are words of the plate's own page, each with its field, as the record quotes them under "read.name": a
    field that is no category gives the card's scientific name.

    The second name ties nothing: the plate is tied to its card by another note of the record (one of
    NAMES_TIED_TO_THE_BIRD), and the form is refused on a record that has none. The form that stands, for a first
    word that was read, is the kind's rule as it was."""
    kind, found = note['kind'], []
    scientific = text(record.get('scientific'))
    species = scientific.split()[1] if len(scientific.split()) > 1 else ''
    word = text(note.get('word'))
    words_of = lambda words: re.findall(r'[^\W\d_]+', text(words))
    named = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in named if entry.get('on') == 'plate']
    if len(words_of(word)) != 1:
        found.append(f'"notes" ({kind}): "word", the one word of the second name that was read for certain: one word; the word that was '
                     f'not read for certain is given nowhere, in a note either')
    elif word != species:
        found.append(f'"notes" ({kind}): "word" is {word!r}, which is not {species or "the second word"}, the second word of the card\'s '
                     f'scientific name ({scientific}), as the card writes it: the form "{SECOND_WORD_READ}" is for a second name whose '
                     f'second word is the second word of the card\'s name')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the word as each of two readers read it on the print: two readings')
    elif any(len(words_of(reading)) != 1 for reading in readings):
        found.append(f'"notes" ({kind}): a reading holds more than one word: the note gives the one word that was read for certain, and '
                     f'the first word of the second name is given nowhere, in any spelling')
    elif lettered(readings[0]) != lettered(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the word differ ({readings[0]!r} and {readings[1]!r}): the note gives a word '
                     f'that two readers read alike')
    elif len(words_of(word)) == 1 and lettered(readings[0]) != lettered(word):
        found.append(f'"notes" ({kind}): the two readings give {readings[0]!r}, which is not the word the note gives ({word!r})')
    whole = [words for words in on_the_plate if len(words_of(words)) > 1 and len(words_of(word)) == 1 and lettered(words_of(words)[-1]) == lettered(word)]
    if whole:
        found.append(f'"notes" ({kind}): "read.name" quotes lettering of the plate ("on": "plate") that has a word before {word!r}: the '
                     f'record quotes the one word that was read for certain, alone, and the first word of the second name is given '
                     f'nowhere, in any spelling')
    elif len(words_of(word)) == 1 and not any(lettered(words) == lettered(word) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that is the word the note gives '
                     f'({word!r}): the word is one the record quotes as read on the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        own = {(text(entry.get('field')), text(entry.get('words'))) for entry in named if text(entry.get('field')) and entry.get('on') != 'plate'}
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"), and of no other '
                         f'page: the note says what the page of this plate gives')
        elif not all((text(quote.get('field')), text(quote.get('words'))) in own for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are words the record quotes under "read.name", field for field and word for '
                         f'word: the note rests on what the record quotes of the page')
        elif not any(text(quote.get('field')) != CATEGORY_FIELD and holds_name(quote['words'], scientific) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from a field of the plate\'s own page that is no category hold the card\'s '
                         f'scientific name ({scientific}): the sentence says which word of that name the plate letters')
    if not any(other in kinds for other in NAMES_TIED_TO_THE_BIRD):
        found.append(f'"notes" ({kind}): no note of the record says how the plate is tied to its card: a second name of which one word '
                     f'was not read ties nothing, and the form "{SECOND_WORD_READ}" stands beside the note that says what ties the plate')
    if set(note) - {'kind', 'which', 'word', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "which", "word", "readings" and "quotes", and nothing else: the word that was not read '
                     f'for certain is given nowhere, in any spelling')
    return found


def name_word_unsure_problems(record, note, kinds):
    """A note on a lettered name of which one word was not read for certain (NAME_WORD_UNSURE, answered on 14 December
    2026). The print letters a name of two words: "word" is the first, which is the first word of the card's
    scientific name, as the card writes it, and "readings" is that word as each of two readers read it, alike. The
    second word was not read for certain and is given nowhere: the note holds no second word, in any spelling, and
    the record quotes the one word alone as read on the plate ("read.name"). "quotes" are words of the plate's own
    page, each with its field, as the record quotes them under "read.name": a field that is no category gives the
    card's scientific name, which is what ties the plate to the card. A name that is tied in another way has a note
    on how it is tied, which this note does not stand beside. That the second word is not the second word of the
    card's name is what both readers found, whatever its doubted letter is; the note says so by its kind."""
    kind, found = note['kind'], []
    scientific = text(record.get('scientific'))
    genus = scientific.split()[0] if scientific else ''
    word = text(note.get('word'))
    words_of = lambda words: re.findall(r'[^\W\d_]+', text(words))
    named = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in named if entry.get('on') == 'plate']
    if len(words_of(word)) != 1:
        found.append(f'"notes" ({kind}): "word", the one word of the lettered name that was read for certain: one word; the word that was '
                     f'not read for certain is given nowhere, in a note either')
    elif word != genus:
        found.append(f'"notes" ({kind}): "word" is {word!r}, which is not {genus}, the first word of the card\'s scientific name '
                     f'({scientific}): the note is for a lettered name whose first word is the first word of the card\'s name')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the word as each of two readers read it on the print: two readings')
    elif any(len(words_of(reading)) != 1 for reading in readings):
        found.append(f'"notes" ({kind}): a reading holds more than one word ({next(r for r in readings if len(words_of(r)) != 1)!r}): the note '
                     f'gives the one word that was read for certain, and the word that was not is given nowhere, in any spelling')
    elif lettered(readings[0]) != lettered(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the word differ ({readings[0]!r} and {readings[1]!r}): the note gives a word '
                     f'that two readers read alike')
    elif len(words_of(word)) == 1 and lettered(readings[0]) != lettered(word):
        found.append(f'"notes" ({kind}): the two readings give {readings[0]!r}, which is not the word the note gives ({word!r})')
    second = [words for words in on_the_plate if len(words_of(words)) != 1]
    if second:
        found.append(f'"notes" ({kind}): "read.name" quotes {second[0]!r} as read on the plate ("on": "plate"), which is more than one word: '
                     f'the record quotes the one word that was read for certain, and the word that was not is given nowhere')
    elif len(words_of(word)) == 1 and not any(lettered(words) == lettered(word) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that is the word the note gives '
                     f'({word!r}): the word is one the record quotes as read on the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        own = {(text(entry.get('field')), text(entry.get('words'))) for entry in named if text(entry.get('field')) and entry.get('on') != 'plate'}
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"), and of no other '
                         f'page: the note says what the page of this plate gives')
        elif not all((text(quote.get('field')), text(quote.get('words'))) in own for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are words the record quotes under "read.name", field for field and word for '
                         f'word: the note rests on what the record quotes of the page')
        elif not any(text(quote.get('field')) != CATEGORY_FIELD and holds_name(quote['words'], scientific) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from a field of the plate\'s own page that is no category hold the card\'s '
                         f'scientific name ({scientific}): the credit says that the page of this plate gives it that name')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE + (NAME_TIE_BOOK_OTHER_FILE,) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says how a lettered name is tied: this note '
                     f'gives no lettered name, because one of its words was not read for certain, and the two do not stand together')
    if set(note) - {'kind', 'word', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "word", "readings" and "quotes", and nothing else: the word that was not read for '
                     f'certain is given nowhere, in any spelling')
    return found


def title_words(work):
    """The title of a work as another book cites it: its words as lettered() compares them, without a first article."""
    return re.sub(r'^(?:the|a|an) ', '', lettered(work))


def lists_the_work(words, work):
    """Whether words cite a work by its title (title_words()) and not another work whose title ends with it: the title
    stands there with no "of", "to", "on", "for", "from" or "in" before it, an article between them or not ("Synopsis
    of the Birds of Australia" does not cite "The Birds of Australia")."""
    title, line = title_words(work), lettered(words)
    for have in re.finditer(rf'(?<![^\W\d_]){re.escape(title)}(?![^\W\d_])', line) if title else []:
        before = [word for word in line[:have.start()].split() if word not in ('the', 'a', 'an')]
        if not before or before[-1] not in ('of', 'to', 'on', 'for', 'from', 'in'):
            return True
    return False


def other_book_problems(record, note, kinds):
    """A note on a name that a second book ties (NAME_TIE_OTHER_BOOK, answered on 14 December 2026), for a plate from
    a book. Nobody reviewed such a tie by hand, so every step of it is quoted, and none is inferred.

    "name" is the name the print letters, as two readings give it alike ("readings") and as the record quotes it from
    the plate; it is no name of the card. "older" is a name of two words whose second word is the species word of the
    card's scientific name. The words quoted ("quotes") are of ONE other book: each with the address of a text of
    that book's scan ("in"), which is not a text of the plate's own book. Among them are a heading with the lettered
    name; a line that lists the plate's own work under that name (it holds the lettered name and the title of the
    record's work, which is not the end of a longer title there: lists_the_work()); and words that hold "older" as a
    whole name. None of them holds the card's scientific name: where
    a book has it, the tie is plain, and another kind says it.

    The credit's sentence says what the second book says, and that the card's name as it is written today stands in
    neither book. That the listed plate is this plate, and that the older name is the card's bird, stay judgements of
    the words quoted, written down in the note. That the text is a row of the fetch table is held by the test of that
    table, which this script does not read."""
    kind, found = note['kind'], []
    name, older = text(note.get('name')), text(note.get('older'))
    scientific, bird, work = text(record.get('scientific')), text(record.get('bird')), text(record.get('work'))
    species = lettered(scientific).split()[1] if len(scientific.split()) > 1 else ''
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    of_the_card = lambda words: next((own for own in (scientific, bird) if own and lettered(own) in lettered(words)), None)
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose work a second book lists by its '
                     f'title; a file of {COMMONS} is tied by its own page ("{NAME_TIE_PAGE}", "{NAME_TIE_CATEGORY}") or by one other page '
                     f'("{NAME_TIE_PAGE_NAME}", "{NAME_TIE_OTHER_FILE}")')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, which the credit gives')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    elif any(of_the_card(words) for words in [name, readings[0]] + on_the_plate):
        own = next(of_the_card(words) for words in [name, readings[0]] + on_the_plate if of_the_card(words))
        found.append(f'"notes" ({kind}): the print\'s lettering holds {own!r}, a name of the card itself, and the note is for a print '
                     f'that letters another name than the card\'s: leave the note out')
    if not older:
        found.append(f'"notes" ({kind}): "older", a name that the second book gives under the same heading, whose species word is the '
                     f'card\'s, which the credit gives')
    elif not re.fullmatch(r'[^\W\d_]+ [^\W\d_]+', lettered(older)) or lettered(older).split()[1] != species:
        found.append(f'"notes" ({kind}): "older" is {note["older"]!r}: a name of two words whose second word is {species}, the species '
                     f'word of the card\'s scientific name ({scientific}); no quoted name has the card\'s species word otherwise, and '
                     f'a name with another species word ties nothing')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    books = sorted({text(quote.get('in')) for quote in quotes})
    listing = [quote for quote in quotes if work and lists_the_work(quote['words'], work)]
    longer = [quote for quote in quotes if work and title_words(work) in lettered(quote['words']) and quote not in listing]
    if unquoted or not name or not from_a_book(record):
        pass
    elif not all(text(quote.get('in')) and 'field' not in quote and BOOK_TEXT.fullmatch(text(quote.get('in'))) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are words of a text of a book\'s scan at the {ARCHIVE}, each with the '
                     f'address of that text ("in") and with no field: a page of {COMMONS} or of Wikispecies, or a field of the '
                     f'plate\'s own page, is not what this note rests on')
    elif any(item and BOOK_TEXT.fullmatch(book).group(1) == item.group(1) for book in books):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ({item.group(1)}): the note is for a '
                     f'tie through a second book; what the plate\'s own book says of its name is quoted by "{NAME_TIE_BOOK}"')
    elif len(books) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len(books)} texts: the note is for a tie through ONE other book, and '
                     f'every quote has the address of the same text')
    elif any(holds_name(quote['words'], scientific) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted hold {scientific}, the card\'s scientific name: the tie is then plain, and the '
                     f'note is for a name that stands in the second book beside older names alone')
    elif not any(holds_name(quote['words'], name) and quote not in listing for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted are the heading with the lettered name ({name!r}), apart from the line that '
                     f'lists the plate\'s work: the note quotes the heading under which the second book has the bird')
    elif not listing and longer:
        found.append(f'"notes" ({kind}): the words quoted hold the title of the record\'s work ({work}) only as the end of a longer '
                     f'title ({longer[0]["words"]!r}): the line lists another work, and the note quotes the line of the second book that '
                     f'lists the plate\'s own work under the lettered name')
    elif not listing:
        found.append(f'"notes" ({kind}): no words quoted hold the title of the record\'s work ({work}): the note quotes the line of the '
                     f'second book that lists the plate\'s own work under the lettered name')
    elif not any(holds_name(quote['words'], name) for quote in listing):
        found.append(f'"notes" ({kind}): the line that lists the plate\'s work ({listing[0]["words"]!r}) does not hold the lettered name '
                     f'({name!r}): the second book lists the plate under the name the print letters, or the tie is no tie')
    elif older and not any(holds_name(quote['words'], older) for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted hold {older!r} as a whole name: the note quotes the words of the second book '
                     f'that give the name whose species word is the card\'s')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE + (RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE, NAME_WORD_UNSURE)
              if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if set(note) - {'kind', 'name', 'readings', 'older', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings", "older" and "quotes", and nothing else')
    return found


def book_list_problems(record, note, kinds):
    """A note on a name tied in two steps through the plate's own book and a list of names (NAME_TIE_BOOK_LIST,
    answered on 14 December 2026), for a leaf of a book. Nobody reviewed such a tie by hand, so each step of it is
    quoted, and none is inferred.

    "name" is the name the print letters, as two readings give it alike ("readings") and as the record quotes it as
    read on the plate; it is no name of the card. "earlier" is the earlier name that the plate's account in its own
    book gives the bird. The words quoted ("quotes") are of two texts and of no other: a text of the plate's own book
    ("in": its address, a file of the book's item at the Internet Archive), as a machine read it, and the page
    Wikispecies has for the card's scientific name ("in": its address). Among the book's words are words that hold
    the lettered name, the heading of the plate's account, and words that hold the earlier name as a whole name; among
    the list's are words that hold the earlier name as a whole name, letter for letter, capitals aside. The book's
    words do not hold the card's scientific name, and the list's do not hold the lettered name: each of those is a tie
    that another kind says.

    The credit's sentence gives each name as the note has it, says that the plate's own book gives the earlier name
    and that Wikispecies lists that name for the card's bird, and that neither the plate nor its book has the card's
    scientific name. That the two texts are rows of the fetch table is held by the test of that table, which this
    script does not read.

    The kind has a second form (answered on 15 December 2026), for an earlier name whose second word the plate's
    own book spells otherwise than the list does. The note then holds the list's spelling as well ("listed"). Both
    are names of two words; their first words are the same, letter for letter, capitals aside; and their second
    words differ by one letter more or less (one is the other with one letter taken out: "cerulea" and
    "caerulea"). The book's words hold the earlier name as the book spells it, the list's hold it as the list spells
    it and do not hold the book's spelling. Taking the two for one word is a judgement, and the credit's sentence,
    in a second wording, gives both spellings and says so. Two names that are alike have no "listed", and two names
    that differ in their first words, or by more than that one letter, are two names: such a list ties nothing."""
    kind, found = note['kind'], []
    name, earlier, list_spelling = text(note.get('name')), text(note.get('earlier')), text(note.get('listed'))
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    of_the_card = lambda words: next((own for own in (scientific, bird) if own and lettered(own) in lettered(words)), None)
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose own book gives the bird an earlier '
                     f'name; a file of {COMMONS} is tied by its own page ("{NAME_TIE_PAGE}", "{NAME_TIE_CATEGORY}") or by one other page '
                     f'("{NAME_TIE_PAGE_NAME}", "{NAME_TIE_OTHER_FILE}")')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, which the credit gives')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    elif any(of_the_card(words) for words in [name, readings[0]] + on_the_plate):
        own = next(of_the_card(words) for words in [name, readings[0]] + on_the_plate if of_the_card(words))
        found.append(f'"notes" ({kind}): the print\'s lettering holds {own!r}, a name of the card itself, and the note is for a print '
                     f'that letters another name than the card\'s: leave the note out')
    if not earlier:
        found.append(f'"notes" ({kind}): "earlier", the earlier name that the plate\'s own book gives the bird, which the credit gives')
    elif not re.fullmatch(r'[^\W\d_]+(?: [^\W\d_]+){1,2}', lettered(earlier)):
        found.append(f'"notes" ({kind}): "earlier" is {note["earlier"]!r}: a name of two or three words, as the book and the list give it')
    elif lettered(earlier) in (lettered(name), lettered(scientific)):
        found.append(f'"notes" ({kind}): "earlier" is {note["earlier"]!r}, which is '
                     + ('the name the plate letters' if lettered(earlier) == lettered(name) else 'the card\'s scientific name')
                     + f': the note is for a third name, which the plate\'s own book gives as the bird\'s earlier name')
    elif 'listed' in note:
        # The second form: the list spells the earlier name's second word with one letter more or less than the book.
        book_words, list_words = lettered(earlier).split(' '), lettered(list_spelling).split(' ')
        if len(book_words) != 2 or not re.fullmatch(r'[^\W\d_]+ [^\W\d_]+', lettered(list_spelling)):
            found.append(f'"notes" ({kind}): "listed" is {note["listed"]!r} beside the earlier name {note["earlier"]!r}: the second form of '
                         f'the note is for two names of two words each, the earlier name as the plate\'s own book spells it '
                         f'("earlier") and as the list spells it ("listed")')
        elif lettered(list_spelling) == lettered(earlier):
            found.append(f'"notes" ({kind}): "listed" is {note["listed"]!r}, which is the earlier name as the book spells it, letter for '
                         f'letter: the list then has the book\'s name, and the note is in its first form, without "listed"')
        elif book_words[0] != list_words[0]:
            found.append(f'"notes" ({kind}): the first word of {note["earlier"]!r}, the name the plate\'s book gives, is not the first word '
                         f'of {note["listed"]!r}, the name the list has: names with two first words are two names, and a list '
                         f'that has another name ties nothing')
        elif not one_letter_more_or_less(book_words[1], list_words[1]):
            found.append(f'"notes" ({kind}): the second word of {note["earlier"]!r}, the name the plate\'s book gives, differs from the '
                         f'second word of {note["listed"]!r}, the name the list has, by more than one letter more or less: such names '
                         f'are two names, and a list that has another name ties nothing')
        elif lettered(list_spelling) in (lettered(name), lettered(scientific)):
            found.append(f'"notes" ({kind}): "listed" is {note["listed"]!r}, which is '
                         + ('the name the plate letters' if lettered(list_spelling) == lettered(name) else 'the card\'s scientific name')
                         + f': the note is for a third name, which the plate\'s own book gives as the bird\'s earlier name')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    page = WIKISPECIES + scientific.replace(' ', '_')
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    listed = lambda quote: 'field' not in quote and text(quote.get('in')) == page
    book, lists = [quote for quote in quotes if of_the_book(quote)], [quote for quote in quotes if listed(quote)]
    if unquoted or not name or not earlier or not scientific or not from_a_book(record):
        pass
    elif not all(of_the_book(quote) or listed(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ("in": its address, a file of '
                     f'{item.group(1) if item else "the book"} at the {ARCHIVE}) and of the page Wikispecies has for the card\'s bird '
                     f'("in": {page}), each without a field, and of no other page: the page of another file of the same plate, or the '
                     f'list of another species, is not what this note rests on')
    elif not lists:
        found.append(f'"notes" ({kind}): no words quoted are of the page Wikispecies has for the card\'s bird ("in": {page}): the second '
                     f'step of the tie is that list of names, and without it the book\'s earlier name ties nothing to the card\'s bird')
    elif any(holds_name(quote['words'], scientific) for quote in book):
        found.append(f'"notes" ({kind}): the words quoted from the plate\'s own book hold {scientific}, the card\'s scientific name: '
                     f'the book then ties the lettered name itself, and the note is "{NAME_TIE_BOOK}"')
    elif any(holds_name(quote['words'], name) for quote in lists):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} hold {name!r}, the name the '
                     f'plate letters: the list then ties the lettered name itself, and the note is "{NAME_TIE_LIST}"')
    elif not any(holds_name(quote['words'], name) for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {name!r}, the name the plate letters: the '
                     f'note quotes the heading of the plate\'s account in its book')
    elif not any(holds_name(quote['words'], earlier) for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own book hold {earlier!r} as a whole name: the note quotes '
                     f'the words of the plate\'s account that give the bird\'s earlier name')
    elif 'listed' not in note and not any(holds_name(quote['words'], earlier) for quote in lists):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {earlier!r}, the '
                     f'earlier name the plate\'s book gives, letter for letter: a list that has another name ties nothing')
    elif 'listed' in note and list_spelling and not any(holds_name(quote['words'], list_spelling) for quote in lists):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {list_spelling!r}, the '
                     f'earlier name as the note says the list spells it ("listed"), as a whole name: the note gives the list\'s '
                     f'spelling as the list has it')
    elif 'listed' in note and any(holds_name(quote['words'], earlier) for quote in lists):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} hold {earlier!r}, the earlier '
                     f'name as the plate\'s book spells it: the list then has the book\'s name, and the note is in its first form, '
                     f'without "listed"')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE
              + (RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE, NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK, NAME_TIE_PIECES) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'name', 'readings', 'earlier', 'listed', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings", "earlier" and "quotes", and nothing else')
    return found


def inferred_tie_problems(record, note, kinds):
    """A note on a name that a category and inferred data tie (NAME_TIE_INFERRED, answered on 14 December 2026), for a
    file of Wikimedia Commons that letters another name than its card's.

    "name" is the name the print letters, as two readings give it alike ("readings") and as the record quotes it as
    read on the plate; it is no name of the card. The words quoted ("quotes") are of the file's own page, each with
    its field and no "in": a category that holds the card's scientific name, and words of the page's structured data
    (a field that begins "Structured data") that name the card's bird, by its scientific or its English name, and
    say of themselves that they were inferred. No other field is quoted: where a sentence or a description of the
    page gives the card's scientific name, the tie is the page's own words (NAME_TIE_PAGE), and so it is where the
    record quotes such words under "read.name". "another", where it is there, is another bird that the same data
    names: the data's quoted words hold it, and it is no name of the card.

    The credit's sentence gives the lettered name, says that the page files the print under the card's bird and that
    its structured data, which says of itself that it was inferred, says that the print shows that bird, that the
    same data also names the other bird where the note has one, and that no page that was read says in a sentence
    that the lettered name is the card's bird. Wikispecies is no page of this note."""
    kind, found = note['kind'], []
    name, another = text(note.get('name')), note.get('another')
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    of_the_card = lambda words: next((own for own in (scientific, bird) if own and lettered(own) in lettered(words)), None)
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own page files the print and has structured '
                     f'data; a plate from a book is tied by its book ("{NAME_TIE_BOOK}") or by a list of names ("{NAME_TIE_LIST}")')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, which the credit gives')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    elif any(of_the_card(words) for words in [name, readings[0]] + on_the_plate):
        own = next(of_the_card(words) for words in [name, readings[0]] + on_the_plate if of_the_card(words))
        found.append(f'"notes" ({kind}): the print\'s lettering holds {own!r}, a name of the card itself, and the note is for a print '
                     f'that letters another name than the card\'s: leave the note out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    filed = [quote for quote in quotes if text(quote.get('field')) == CATEGORY_FIELD]
    data = [quote for quote in quotes if STRUCTURED_DATA_FIELD.match(text(quote.get('field')))]
    said = [entry for entry in (record.get('read') or {}).get('name') or []
            if isinstance(entry, dict) and text(entry.get('field')) and 'in' not in entry and 'on' not in entry
            and text(entry.get('field')) != CATEGORY_FIELD and not STRUCTURED_DATA_FIELD.match(text(entry.get('field')))
            and holds_name(text(entry.get('words')), scientific)]
    if unquoted or not scientific:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the file\'s own page, each with its field ("field"), and of no other '
                     f'page: Wikispecies, or the page of another file, is not what this note rests on')
    elif any(quote not in filed and quote not in data for quote in quotes):
        other = next(quote for quote in quotes if quote not in filed and quote not in data)
        found.append(f'"notes" ({kind}): the note quotes categories of the file\'s page ("field": "{CATEGORY_FIELD}") and its structured '
                     f'data (a field that begins "Structured data"), and no other field ({other["field"]!r}): where a sentence or a '
                     f'description of the page gives the card\'s scientific name, the note is "{NAME_TIE_PAGE}"')
    elif not any(holds_name(quote['words'], scientific) for quote in filed):
        found.append(f'"notes" ({kind}): no category quoted gives the card\'s scientific name, {scientific}: a category of another '
                     f'bird ties nothing to the card\'s')
    elif not any(of_the_card(quote['words']) for quote in data):
        found.append(f'"notes" ({kind}): no words quoted from the page\'s structured data name the card\'s bird ({scientific}, '
                     f'{bird}): where only a category ties the plate, the note is "{NAME_TIE_CATEGORY}"')
    elif not any(of_the_card(quote['words']) and INFERRED.search(quote['words']) for quote in data):
        found.append(f'"notes" ({kind}): the words quoted from the page\'s structured data do not say that they were inferred: the '
                     f'note is for a row of that data that says so of itself, and the credit says it')
    elif said:
        found.append(f'"notes" ({kind}): the record quotes words of the file\'s page that give the card\'s scientific name in the '
                     f'field {said[0]["field"]} ("read.name"), so a sentence of the page gives it: the note is "{NAME_TIE_PAGE}"')
    if 'another' in note:
        if not text(another):
            found.append(f'"notes" ({kind}): "another", the other bird that the same data names under the lettered name, in words; '
                         f'where the data names none, leave it out')
        elif of_the_card(another):
            found.append(f'"notes" ({kind}): "another" is {another!r}, which is a name of the card\'s own bird: the field is for another bird')
        elif data and not any(lettered(another) in lettered(quote['words']) for quote in data):
            found.append(f'"notes" ({kind}): the words quoted from the page\'s structured data do not hold {another!r}: the credit '
                         f'names the other bird as the data names it')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE
              + (RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE, NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK, NAME_TIE_PIECES, NAME_TIE_BOOK_LIST) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'name', 'readings', 'quotes', 'another'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings", "quotes" and, where the same data names another bird, '
                     f'"another", and nothing else')
    return found


def initials_problems(record, note, kinds):
    """A note on small initials that two readings do not give alike (INITIALS_NOT_READ, answered on 14 December 2026).

    "where" says where on the print the initials stand, in at most twelve plain words, which the credit sets into its
    sentence. "readings" are what each of two readers made of the initials, in plain words and small letters
    throughout: no capital letter, no letter with a point, no letter that stands alone as a word (other than the
    word "a"), no figure and no square bracket, so that no letter of the initials is spelled, and "where" has no
    letter that stands alone either; and the two differ, because initials that two readers read alike are quoted as read on the
    plate and need no note. "quotes", where they are there, are words of the plate's own page or of the record of
    its own book, each with its field, and one of them speaks of initials.

    The note is not for a print whose line on its maker was not read (MAKER_UNSURE, MAKER_LINE_UNREAD): there the
    credit's maker is what is not known, and one of those notes says so. The credit's sentence says that the plate
    bears small initials at that place, that two readings do not give them alike, that they are not quoted, and
    that whose they are is not known."""
    kind, found = note['kind'], []
    where = text(note.get('where'))
    if not where:
        found.append(f'"notes" ({kind}): "where", where on the print the initials stand, in plain words')
    elif not PART_OF_A_BIRD.fullmatch(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the print in at most twelve plain words, small letters, '
                     f'with no full stop, figure or bracket')
    elif A_LETTER_ALONE.search(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: it has a letter that stands alone as a word: the place is said in '
                     f'plain words, and no letter of the initials is given there either')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers made of the initials, in plain words and without their '
                     f'letters: two readings')
    else:
        spelled = [reading for reading in readings if reading != reading.lower() or SPELLS_A_LETTER.search(reading)]
        if spelled:
            found.append(f'"notes" ({kind}): {spelled[0]!r} has a capital letter, a letter with a point, a figure or a bracket: the '
                         f'initials were not read alike and are given nowhere, in a note either; a reading says in plain words, small '
                         f'letters throughout, what the reader made of them')
        elif any(A_LETTER_ALONE.search(reading) for reading in readings):
            alone = next(reading for reading in readings if A_LETTER_ALONE.search(reading))
            found.append(f'"notes" ({kind}): {alone!r} has a letter that stands alone as a word: the initials were not read alike and '
                         f'are given nowhere, with points or without; a reading says in plain words what the reader made of them')
        elif plain(readings[0]) == plain(readings[1]):
            found.append(f'"notes" ({kind}): the two readings say the same ({readings[0]!r}): initials that two readers read alike are '
                         f'quoted as read on the plate ("read", "on": "plate") and need no note; this note is for initials that the '
                         f'two did not read alike')
    if 'quotes' in note:
        unquoted = quotes_problems(kind, note)
        found += unquoted
        quotes = [] if unquoted else note_quotes(note)
        if unquoted:
            pass
        elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page or of the record of its own book, each with '
                         f'its field ("field"), and of no other page')
        elif not any(OF_INITIALS.search(quote['words']) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted speak of initials: what is quoted beside this note is what the plate\'s own '
                         f'page or the record of its book says of initials on the plates')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says that the print\'s line on its maker '
                     f'was not read: this note is for a print whose maker is not in doubt, and what was not read of a maker\'s line '
                     f'is said by that note alone')
    if set(note) - {'kind', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "where", "readings" and, where the plate\'s page or the record of its book speaks of '
                     f'initials, "quotes", and nothing else: no letter of the initials and no name')
    return found


def other_file_category_problems(record, note, kinds):
    """A note on a name that one category of the page of another file of the same leaf ties
    (NAME_TIE_OTHER_FILE_CATEGORY, answered on 15 December 2026), for a leaf of a book.

    "name" is the name the print letters, as two readings give it alike ("readings") and as the record quotes it as
    read on the plate; it is no name of the card, and no words that the record quotes for the bird's name
    ("read.name") hold a name of the card: a print or a book that gives the card's name ties the plate by it. The
    words quoted ("quotes") are of the page of ONE other file of Wikimedia Commons ("in": its address), each with its
    field: the page's Source, whose words name the record's book at the Internet Archive and the leaf the record's
    scan is, so that the file is a picture of this same leaf; and a category, which is the card's scientific name
    (alone, or with a word in brackets after it). No other field of that page is quoted.

    The credit's sentence gives the lettered name and says that one category of a page that volunteers write, for a
    picture of the same leaf of the book, ties it to the card's bird, and that nothing in print that was read gives
    the bird the card's name."""
    kind, found = note['kind'], []
    name = text(note.get('name'))
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    quoted_names = [(entry, text(entry.get('words'))) for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [words for entry, words in quoted_names if entry.get('on') == 'plate']
    of_the_card = lambda words: next((own for own in (scientific, bird) if own and lettered(own) in lettered(words)), None)
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the Internet Archive, which another page can show a picture of; '
                     f'a file of {COMMONS} that only a category of its own page ties has the note "{NAME_TIE_CATEGORY}"')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, which the credit gives')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    elif any(of_the_card(words) for words in [name, readings[0]] + [words for entry, words in quoted_names]):
        own = next(of_the_card(words) for words in [name, readings[0]] + [words for entry, words in quoted_names] if of_the_card(words))
        found.append(f'"notes" ({kind}): the print\'s lettering, or words the record quotes for the bird\'s name ("read.name"), hold '
                     f'{own!r}, a name of the card itself: a print or a book that gives the card\'s name ties the plate by that name, '
                     f'and this note is left out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    pages = sorted({text(quote.get('in')) for quote in quotes})
    own_pages = (text((record.get('scan') or {}).get('page')), text((record.get('source') or {}).get('page')))
    filed = [quote for quote in quotes if text(quote.get('field')) == CATEGORY_FIELD]
    sources = [quote for quote in quotes if text(quote.get('field')) == SOURCE_FIELD]
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    leaf = LEAF_OF.search(text((record.get('scan') or {}).get('page')))
    this_book, this_leaf = item.group(1) if item else 'the record names none', leaf.group(1) if leaf else 'the scan names none'
    if unquoted or not scientific:
        pass
    elif len(pages) != 1 or not COMMONS_PAGE.fullmatch(pages[0]) or pages[0] in own_pages:
        found.append(f'"notes" ({kind}): the words quoted ("in") are of the page of ONE other file of {COMMONS}, and not of the plate\'s '
                     f'own leaf, of its book\'s page or of any other page')
    elif any(quote not in filed and quote not in sources for quote in quotes):
        other = next(quote for quote in quotes if quote not in filed and quote not in sources)
        found.append(f'"notes" ({kind}): the note quotes the other page\'s Source ("field": "{SOURCE_FIELD}") and its category ("field": '
                     f'"{CATEGORY_FIELD}"), and no other field ({text(other.get("field"))!r}): a field of that page that gives the '
                     f'bird a name is what the note "{NAME_TIE_BOOK_OTHER_FILE}" quotes')
    elif not sources:
        found.append(f'"notes" ({kind}): the words of the other page\'s Source ("field": "{SOURCE_FIELD}"), which say what the file is a '
                     f'picture of: the note is for a picture of this same leaf of the book')
    elif not (item and any(re.search(rf'(?<![\w.-]){re.escape(item.group(1))}(?![\w.-])', quote['words']) for quote in sources)):
        found.append(f'"notes" ({kind}): the words quoted from the other page\'s Source do not name the record\'s book at the Internet '
                     f'Archive ({this_book}): a picture from another book ties nothing to this leaf')
    elif not (leaf and any(leaf.group(1) in [found_leaf.group(1) for found_leaf in LEAF_OF.finditer(quote['words'])] for quote in sources)):
        found.append(f'"notes" ({kind}): the words quoted from the other page\'s Source name the book and not this leaf '
                     f'({this_leaf}): the note is for the page of a picture of the same leaf')
    elif not any(re.fullmatch(re.escape(scientific) + r'(?: \([^()]+\))?', quote['words'].strip(), re.I) for quote in filed):
        found.append(f'"notes" ({kind}): no category quoted is the card\'s scientific name, {scientific}: a category of another '
                     f'species, or of a wider group, ties nothing to the card\'s bird')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE
              + (RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE, NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK, NAME_TIE_PIECES, NAME_TIE_BOOK_LIST, NAME_TIE_INFERRED)
              if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'name', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings" and "quotes", and nothing else')
    return found


def certain(reading):
    """What a reading gives for certain, as lettered() compares it: each doubted letter, which the reading sets in
    square brackets, is a break, so that no piece of the certain letters reaches across one."""
    return ' | '.join(lettered(run) for run in DOUBTED.split(text(reading)))


def in_order(pieces, words):
    """Whether the pieces stand in the words one after the other, none over another."""
    at = 0
    for piece in pieces:
        at = words.find(piece, at)
        if at < 0:
            return False
        at += len(piece)
    return True


def name_pieces_problems(record, note, kinds):
    """A note on a title that was read only in pieces (NAME_TIE_PIECES, answered on 14 December 2026), on a file of
    Wikimedia Commons whose own page names no bird. "readings" is the title under the picture as each of two readers
    read it, each doubted letter in square brackets, as the reading marks it. "pieces" are the pieces that both
    readings give letter for letter, in their order: each stands in both readings outside the brackets, and no piece
    holds a letter that a reading doubts. The pieces stand in the card's scientific name, one after the other,
    capitals aside, and together hold more than half of its letters; the record quotes them as read on the plate,
    with " / " between them ("read.name"). "quotes" are words of the page of ONE other file of Wikimedia Commons,
    each with its field: words that give the card's scientific name, and that page's words for its source (the field
    "Source"). The credit gives the pieces and the source, and no letter that was doubted. That the other file shows
    this plate is said nowhere: it stays a judgement of the words quoted, written down in the note."""
    kind, found = note['kind'], []
    scientific = text(record.get('scientific'))
    named = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in named if entry.get('on') == 'plate']
    letters = lambda words: len(re.findall(r'[^\W\d_]', words))
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS} whose own page names no bird; a plate from a book is tied '
                     f'by its book ("{NAME_TIE_BOOK}", "{NAME_TIE_UNLETTERED}") or by a list of names ("{NAME_TIE_LIST}")')
    of_the_page = [entry for entry in named if entry.get('on') is None and entry.get('in') is None]
    if of_the_page:
        found.append(f'"notes" ({kind}): "read.name" quotes words of the file\'s own page ({text(of_the_page[0].get("words"))!r}): the note is '
                     f'for a file whose page names no bird; a page that names its bird ties the plate itself or has a note on the name it gives')
    readings, pieces = note.get('readings'), note.get('pieces')
    two = isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)
    if not two:
        found.append(f'"notes" ({kind}): "readings", the title as each of two readers read it, each doubted letter in square brackets: two readings')
    listed = isinstance(pieces, list) and bool(pieces) and all(PIECE.fullmatch(text(piece)) for piece in pieces)
    if not listed:
        found.append(f'"notes" ({kind}): "pieces", the pieces of the title that both readings give letter for letter, in their order: '
                     f'a list of pieces, each of letters alone')
    if two and listed and scientific:
        given = [lettered(piece) for piece in pieces]
        doubted = next((reading for reading in readings if not in_order(given, certain(reading))), None)
        if doubted is not None:
            found.append(f'"notes" ({kind}): the pieces ({", ".join(text(piece) for piece in pieces)}) do not stand in the reading {doubted!r} '
                         f'letter for letter, one after the other and outside its square brackets: a piece holds no letter that a reading doubts')
        elif not in_order(given, lettered(scientific)):
            found.append(f'"notes" ({kind}): the pieces ({", ".join(text(piece) for piece in pieces)}) do not stand in {scientific}, the '
                         f'card\'s scientific name, one after the other: a piece that is not in the name, or pieces out of their order, tie '
                         f'no title to the card')
        elif 2 * sum(letters(piece) for piece in given) <= letters(scientific):
            found.append(f'"notes" ({kind}): the pieces hold {sum(letters(piece) for piece in given)} of the {letters(scientific)} letters of '
                         f'{scientific}: the pieces together hold more than half of the name\'s letters, or the title is not shown to be the name')
        elif ' / '.join(text(piece) for piece in pieces) not in on_the_plate:
            found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that is the pieces with " / " between '
                         f'them ({" / ".join(text(piece) for piece in pieces)!r}): the record quotes the title as the note gives it, in its pieces')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and scientific:
        quotes = note_quotes(note)
        own_page = text((record.get('scan') or {}).get('page'))
        pages = sorted({text(quote.get('in')) for quote in quotes})
        if any('in' not in quote for quote in quotes) or len(pages) != 1 or not COMMONS_PAGE.fullmatch(pages[0]) or pages[0] == own_page:
            found.append(f'"notes" ({kind}): the words quoted are of the page of ONE other file of {COMMONS} ("in"), and not of the '
                         f'plate\'s own page or of any other page')
        elif not all(text(quote.get('field')) for quote in quotes):
            found.append(f'"notes" ({kind}): each of the words quoted from the page of the other file has its field ("field")')
        elif not any(quote['field'] != SOURCE_FIELD and holds_name(quote['words'], scientific) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the page of the other file hold {scientific}, the card\'s scientific '
                         f'name: the credit says that the name in full is from that page')
        elif not any(quote['field'] == SOURCE_FIELD for quote in quotes):
            found.append(f'"notes" ({kind}): the note also quotes what the page of the other file gives as its source (the field '
                         f'"{SOURCE_FIELD}"): the credit says where that page says its file is from')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE + (NAME_TIE_BOOK_OTHER_FILE, NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK)
              if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note on how the plate\'s name is tied; the kind '
                     f'says what the tie rests on')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'readings', 'pieces', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "pieces" and "quotes", and nothing else: a letter that was read with a doubt '
                     f'is given nowhere but in a reading, in its square brackets')
    return found


def maker_other_file_problems(record, note, kinds):
    """A note on a maker whom the page of another file names (MAKER_FROM_OTHER_FILE, answered on 14 December 2026), on a
    file of Wikimedia Commons whose own page names no artist. "readings" is what each of two readers made of the line
    under the picture where such a print names who drew it: neither read a letter of it, and each reading sets what
    it could not read in square brackets. "quotes" are, of the file's own page ("field"), its words for its author,
    where it has such a field, which do not hold the credit's maker; and, of the page of ONE other file of Wikimedia
    Commons ("in", each with its field), that page's words for its author (the field "Author"), which hold the
    credit's maker and the year of death the ground counts, and its words for its source (the field "Source"). The
    record stands on a ground that rests on its makers, and quotes no line of the print that says who made it. The
    credit gives the other page's source. That the other file shows this plate is said nowhere: it stays a judgement
    of the words quoted, written down in the note."""
    kind, found = note['kind'], []
    names = drew(record)
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS} whose own page names no artist; the record of a book '
                     f'names its makers, or its plate letters them')
    if record.get('ground') not in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the credit says that the maker and the year of that maker\'s death are from the page of another '
                     f'file, so the note is for a record whose ground rests on its makers ({", ".join(GROUNDS_ON_THE_MAKERS)})')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers made of the line where such a print names who drew it, '
                     f'what could not be read in square brackets: two readings')
    else:
        read = next((reading for reading in readings if re.search(r'[^\W_]', DOUBTED.sub('', reading))), None)
        if read is not None:
            found.append(f'"notes" ({kind}): the reading {read!r} holds letters outside its square brackets, so a piece of the line was '
                         f'read: the note is for a line that neither reader could read; a line that was read in part has the note '
                         f'"{MAKER_UNSURE}", and one that was read names the maker itself')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                     f'so the line was read: the credit names that one, and the note is left out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        own = [quote for quote in quotes if 'in' not in quote]
        others = [quote for quote in quotes if 'in' in quote]
        own_page = text((record.get('scan') or {}).get('page'))
        pages = sorted({text(quote['in']) for quote in others})
        named = lambda words: names is not None and all(plain(name.strip().split(' ')[-1]) in plain(words) for name in names)
        died = (record.get('evidence') or {}).get('died')
        if names is None:
            found.append(f'"notes" ({kind}): the credit names nobody whom the page of another file could name')
        elif len(pages) != 1 or not COMMONS_PAGE.fullmatch(pages[0]) or pages[0] == own_page:
            found.append(f'"notes" ({kind}): the words quoted from another page ("in") are of the page of ONE other file of {COMMONS}, '
                         f'and not of the plate\'s own page or of any other page')
        elif not all(text(quote.get('field')) for quote in others):
            found.append(f'"notes" ({kind}): each of the words quoted from the page of the other file has its field ("field")')
        elif any(named(quote['words']) for quote in own) or named(text((record.get('pageSays') or {}).get('artist'))):
            found.append(f'"notes" ({kind}): the file\'s own page names {text(record.get("artist"))}: the credit names whom its own page '
                         f'names, and the note is left out')
        elif not any(quote['field'] == OTHER_PAGE_AUTHOR and named(quote['words']) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted from the field "{OTHER_PAGE_AUTHOR}" of the other file\'s page name '
                         f'{text(record.get("artist"))}: the credit names whom that page names as its author')
        elif not any(quote['field'] == OTHER_PAGE_AUTHOR and str(died) in years_of(quote['words']) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted from the field "{OTHER_PAGE_AUTHOR}" of the other file\'s page hold {died}, the '
                         f'year of death the ground counts ("evidence.died"): the credit says that this year is from that page')
        elif not any(quote['field'] == SOURCE_FIELD for quote in others):
            found.append(f'"notes" ({kind}): the note also quotes what the page of the other file gives as its source (the field '
                         f'"{SOURCE_FIELD}"): the credit says where that page says its file is from')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says that the credit names the one its own '
                     f'page gives: this note says that the page of another file names the maker, and the two do not stand together')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else')
    return found


def squeezed(words):
    """Words as they are compared spaces aside: lettered(), without its spaces."""
    return lettered(words).replace(' ', '')


# One more form of the note on a maker's years that rest on a name (answered on 17 December 2026): the picture is
# signed, and the signature has none of the print's words for who made it.
BY_SIGNATURE = 'signature'
A_DOUBTED_SIGN = re.compile(r'\[([^\[\]]*)\]')
NAMES_ITS_PLATES = re.compile(r'\bplates?\b', re.I)


def signature_both_vouch_for(readings):
    """The signature as both of two readings vouch for it: the signs of the readings, which are the same signs once
    the square brackets are taken away, less every sign that a reading has in square brackets. None where the two
    readings do not give the same signs."""
    bare = [A_DOUBTED_SIGN.sub(lambda found: found.group(1), text(reading)) for reading in readings]
    if bare[0] != bare[1]:
        return None
    doubted = set()
    for reading in readings:
        at = 0
        for found in re.finditer(r'\[([^\[\]]*)\]|.', text(reading)):
            if found.group(1) is not None:
                doubted.update(range(at, at + len(found.group(1))))
                at += len(found.group(1))
            else:
                at += 1
    return ''.join(sign for at, sign in enumerate(bare[0]) if at not in doubted).strip()


def signed_years_problems(record, note, kinds):
    """One more form of the note on a maker's years that rest on a name (MAKER_YEARS_BY_NAME, "by": "signature",
    answered on 17 December 2026), for a leaf of a book whose ground rests on its makers and whose picture is signed
    with a name alone, without one of the print's words for who made it.

    "readings" is the signature as each of two readers read it, a sign that the reader does not vouch for in square
    brackets; the brackets aside, the two give the same signs. "name" is the signature as BOTH vouch for it: the
    readings' signs less every sign that either has in square brackets, so that no point and no letter that one
    reading does not vouch for is given; the record quotes the signature as read on the plate ("read.artist") in
    exactly those signs. "called" is the name by which the plate's own book names the author of its plates, as the
    text of its scan has it.

    The words quoted ("quotes") are of two places. ONE quote of a text of the scan of the plate's own book ("in": its
    address), as the record quotes it under "read.artist", holds "called" and speaks of the plates; the last word of
    "called" and the last word of the signature are the same letters or differ in one sign, which is what a machine
    makes of a letter with a mark. And the heading of ONE person's page at Wikimedia Commons ("in": its address,
    "field": the heading), as the record quotes it for the year of death ("read.died"), holds the name the credit
    gives and the year of death the ground counts. More may be quoted of that page and of the record of the plate's
    own book (a "field"); it is not in the sentence.

    The credit's sentence says how the picture is signed, whom the book names as the author of its plates, that the
    name and the years in the credit are those that Wikimedia Commons gives for the painter, and that no page of the
    plate's book says that the two are one person. It never says that the one who signed is the credited one."""
    kind, found = note['kind'], []
    readings, name, called, names = note.get('readings'), text(note.get('name')), text(note.get('called')), drew(record)
    died = (record.get('evidence') or {}).get('died')
    read = record.get('read') or {}
    crafts = lambda words: set(LETTERED_MAKER.findall(plain(words)))
    last_word = lambda words: (re.findall(r'[^\W\d_]+', unmarked(plain(words))) or [''])[-1]
    signed = None
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}: its sentence says what no page of the '
                     f'plate\'s book says. A file of {COMMONS} names its maker on its own page, with the years')
    if record.get('ground') not in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" does not rest on who made the plate and on when they '
                     f'died: the note says where a maker\'s years are from, and is for a ground that counts them '
                     f'({", ".join(GROUNDS_ON_THE_MAKERS)})')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the signature as each of two readers read it, a sign that the reader does not '
                     f'vouch for in square brackets: two readings')
    elif signature_both_vouch_for(readings) is None:
        found.append(f'"notes" ({kind}): the two readings do not give the signature alike ({readings[0]!r} and {readings[1]!r}), the '
                     f'square brackets aside: the form "{BY_SIGNATURE}" is for a signature whose signs two readers read alike')
    elif crafts(signature_both_vouch_for(readings)):
        found.append(f'"notes" ({kind}): the signature {signature_both_vouch_for(readings)!r} holds one of the print\'s words for who made '
                     f'it (del., pinx., lith., sc., fec.): such a line has the note in its first form, without "by"')
    else:
        signed = signature_both_vouch_for(readings)
    if not name:
        found.append(f'"notes" ({kind}): "name", the signature as both readings vouch for it, which the credit gives')
    elif signed is not None and name != signed:
        found.append(f'"notes" ({kind}): "name" is {note["name"]!r}, which is not the signature as both readings vouch for it '
                     f'({signed!r}): a point or a letter that one reading does not vouch for is given nowhere')
    on_the_plate = [text(entry.get('words')) for entry in read.get('artist') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
    if signed is not None and name == signed and on_the_plate != [signed]:
        found.append(f'"notes" ({kind}): "read.artist" quotes as read on the plate ("on": "plate") {on_the_plate!r}: the record quotes '
                     f'the signature once, in the signs that both readings vouch for ({signed!r}), and no point or letter more')
    if not called:
        found.append(f'"notes" ({kind}): "called", the name by which the plate\'s own book names the author of its plates, as the text '
                     f'of its scan has it')
    elif signed is not None and letters_apart(last_word(called), last_word(signed)) > 1:
        found.append(f'"notes" ({kind}): {called!r} and the signature {signed!r} end in words that differ in more than one sign '
                     f'({last_word(called)!r} and {last_word(signed)!r}): the book\'s name for the author of its plates is the signed '
                     f'name, or differs from it in one sign as a machine read it')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    of_the_record = lambda quote: 'in' not in quote and bool(text(quote.get('field')))
    persons = [quote for quote in quotes if PERSON_PAGE.fullmatch(text(quote.get('in')))]
    books = [quote for quote in quotes if of_the_book(quote)]
    pages = sorted({quote['in'] for quote in persons})
    artists = {(text(entry.get('in')), text(entry.get('words'))) for entry in read.get('artist') or [] if isinstance(entry, dict) and entry.get('in')}
    deaths = [entry for entry in read.get('died') or [] if isinstance(entry, dict)]
    if unquoted:
        pass
    elif not all(quote in persons or of_the_book(quote) or of_the_record(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of one person\'s page at {COMMONS} ("in": its address, a creator\'s page '
                     f'or a category), of a text of the plate\'s own book ("in": its address) and of the record of that book (a '
                     f'"field"), and of no other page: the page of another file is not what this note rests on')
    else:
        if len(books) != 1:
            found.append(f'"notes" ({kind}): {len(books)} quotes are of a text of the plate\'s own book: ONE quote, in which the book '
                         f'names the author of its plates')
        elif (text(books[0].get('in')), text(books[0].get('words'))) not in artists:
            found.append(f'"notes" ({kind}): the words quoted from the text of the plate\'s own book are not words the record quotes '
                         f'under "read.artist", address for address and word for word: the note rests on what the record quotes of the book')
        elif called and (called not in text(books[0].get('words')) or not NAMES_ITS_PLATES.search(text(books[0].get('words')))):
            found.append(f'"notes" ({kind}): the words quoted from the text of the plate\'s own book do not hold {called!r} beside a '
                         f'word for the plates: the sentence says whom the book names as the author of its plates')
        if len(pages) != 1:
            found.append(f'"notes" ({kind}): the words quoted are of {len(pages)} pages of persons: the note is for the name and the '
                         f'years of ONE person\'s page')
        elif not all(text(quote.get('field')) for quote in persons):
            found.append(f'"notes" ({kind}): each of the words quoted from the person\'s page names the field of that page it stands in ("field")')
        else:
            headings = [quote for quote in persons if quote['field'] == HEADING_FIELD]
            named = lambda words: bool(names) and all(unmarked(plain(word)) in unmarked(plain(words)) for maker in names for word in maker.split())
            quoted = lambda quote: any(text(entry.get('in')) == quote['in'] and text(entry.get('words')) == text(quote['words'])
                                       and entry.get('died') == died and text(entry.get('who')) in (names or []) for entry in deaths)
            if names is None:
                found.append(f'"notes" ({kind}): the credit names nobody: the note is for a plate whose credit names a person')
            elif not any(named(quote['words']) for quote in headings):
                found.append(f'"notes" ({kind}): no words quoted from the heading of the person\'s page ("field": "{HEADING_FIELD}") hold '
                             f'the name the credit gives ({text(record.get("artist"))}): the name in the credit is the one that page gives')
            elif not isinstance(died, int) or not any(named(quote['words']) and str(died) in years_of(quote['words']) for quote in headings):
                found.append(f'"notes" ({kind}): no words quoted from the heading of the person\'s page hold {died}, the year of death the '
                             f'ground counts ("evidence.died"): the years in the credit are those that page gives')
            elif not any(named(quote['words']) and str(died) in years_of(quote['words']) and quoted(quote) for quote in headings):
                found.append(f'"notes" ({kind}): the heading quoted from the person\'s page is not what the record quotes for the year '
                             f'of death of the one its credit names ("read.died"), address for address and word for word')
            elif signed is not None and names and not squeezed(signed).endswith(squeezed(names[-1].split()[-1])):
                found.append(f'"notes" ({kind}): the signature {signed!r} does not end with the last name the credit gives '
                             f'({names[-1].split()[-1]}), marks over letters aside: the note is for a signature of that name')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_LETTERED_NOT_NAMED, MAKER_FROM_OTHER_FILE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": this note is for a signature that two readers '
                     f'read alike and whose name the credit gives in full, and the two do not stand together')
    if set(note) - {'kind', 'by', 'readings', 'name', 'called', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "by", "readings", "name", "called" and "quotes", and nothing else: the note does not '
                     f'say that the one who signed is the one the credit names')
    return found


def maker_years_problems(record, note, kinds):
    """A note on a maker's years that rest on a name (MAKER_YEARS_BY_NAME, answered on 14 December 2026), for a leaf of
    a book whose ground rests on its makers.

    "readings" is the print's line on its maker as each of two readers read it; the two are alike but for a space,
    and the line holds one of the print's words for who made it. "name" is the lettered name as the person's page
    lists it: its letters stand in the line, spaces aside. "did" is what the line's word says that one did. The
    words quoted ("quotes") are of ONE person's page at Wikimedia Commons ("in": its address, each with its "field"):
    its heading, which holds the name the credit gives and the year of death the ground counts, and its other names
    (the field "Alternative names"), which hold the lettered name as a whole name. More may be quoted of that page,
    of the record of the plate's own book (a "field" and no "in") and of a text of that book ("in": its address); it is
    not in the sentence.

    The credit's sentence says whom the plate letters and as what, that the years are those the page gives for the
    person the credit names, that the page lists the lettered name as another name of that person, and that no page of
    the plate's book says that the two are one person. That the person's page is a row of the fetch table is held by
    the test of that table, which this script does not read."""
    kind, found = note['kind'], []
    readings, did, name, names = note.get('readings'), note.get('did'), text(note.get('name')), drew(record)
    died = (record.get('evidence') or {}).get('died')
    crafts = lambda words: set(LETTERED_MAKER.findall(plain(words)))
    line = None
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}: its sentence says what no page of the '
                     f'plate\'s book says. A file of {COMMONS} names its maker on its own page, with the years')
    if record.get('ground') not in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" does not rest on who made the plate and on when they '
                     f'died: the note says where a maker\'s years are from, and is for a ground that counts them '
                     f'({", ".join(GROUNDS_ON_THE_MAKERS)})')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s line on its maker as each of two readers read it: two readings')
    elif squeezed(readings[0]) != squeezed(readings[1]):
        found.append(f'"notes" ({kind}): the two readings differ in a letter ({readings[0]!r} and {readings[1]!r}): the note is for a '
                     f'line that two readers read alike, a space aside; a line that was not read for certain has the note '
                     f'"{MAKER_UNSURE}", and no name from it is given')
    elif not crafts(readings[0]):
        found.append(f'"notes" ({kind}): {text(readings[0])!r} holds none of the print\'s words for who made it (del., pinx., lith., sc., '
                     f'fec.): the note is for a line of the print that says who made the plate')
    else:
        line = text(readings[0])
    if line is None:
        if did not in MAKER_ROLES:
            found.append(f'"notes" ({kind}): "did", what the line\'s word says the lettered one did ({", ".join(sorted(set(CRAFT_DID.values())))})')
    else:
        said = sorted({CRAFT_DID[word] for word in crafts(line)})
        if did not in said:
            found.append(f'"notes" ({kind}): "did", what the line\'s word says the lettered one did: {" or ".join(said)}, by {line!r}')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its maker, as the person\'s page lists it, which the credit gives')
    elif crafts(name):
        found.append(f'"notes" ({kind}): "name" is {note["name"]!r}: the lettered name alone, without the line\'s word for what that one did')
    elif line is not None and squeezed(name) not in squeezed(line):
        found.append(f'"notes" ({kind}): the line {line!r} does not hold {name!r}, spaces aside: the credit gives the name as the print letters it')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    of_the_record = lambda quote: 'in' not in quote and bool(text(quote.get('field')))
    persons = [quote for quote in quotes if PERSON_PAGE.fullmatch(text(quote.get('in')))]
    pages = sorted({quote['in'] for quote in persons})
    if unquoted:
        pass
    elif not all(quote in persons or of_the_book(quote) or of_the_record(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of one person\'s page at {COMMONS} ("in": its address, a creator\'s page '
                     f'or a category), of the record of the plate\'s own book (a "field") and of a text of that book ("in": its '
                     f'address), and of no other page: the page of another file is not what this note rests on')
    elif len(pages) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len(pages)} pages of persons: the note is for the years of ONE '
                     f'person\'s page, which lists the lettered name')
    elif not all(text(quote.get('field')) for quote in persons):
        found.append(f'"notes" ({kind}): each of the words quoted from the person\'s page names the field of that page it stands in ("field")')
    else:
        headings = [quote['words'] for quote in persons if quote['field'] == HEADING_FIELD]
        others = [quote['words'] for quote in persons if quote['field'] == OTHER_NAMES_FIELD]
        named = lambda words: bool(names) and all(unmarked(plain(maker.strip().split(' ')[-1])) in unmarked(plain(words)) for maker in names)
        if names is None:
            found.append(f'"notes" ({kind}): the credit names nobody: the note is for a plate whose credit names a person')
        elif not any(named(words) for words in headings):
            found.append(f'"notes" ({kind}): no words quoted from the heading of the person\'s page ("field": "{HEADING_FIELD}") name '
                         f'{text(record.get("artist"))}, whom the credit names: the years are those of the person the credit names')
        elif not isinstance(died, int) or not any(named(words) and str(died) in years_of(words) for words in headings):
            found.append(f'"notes" ({kind}): no words quoted from the heading of the person\'s page hold {died}, the year of death the '
                         f'ground counts ("evidence.died"): the note says where that year is from')
        elif not others:
            found.append(f'"notes" ({kind}): no words are quoted from the other names of the person\'s page ("field": '
                         f'"{OTHER_NAMES_FIELD}"): the note rests on that page listing the lettered name')
        elif name and not any(holds_name(words, name) for words in others):
            found.append(f'"notes" ({kind}): the other names quoted from the person\'s page do not hold {name!r}, the name the print '
                         f'letters: a page that does not list the lettered name ties it to nobody')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_LETTERED_NOT_NAMED, MAKER_FROM_OTHER_FILE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": this note is for a line that two readers read '
                     f'alike and whose maker the credit names, and the two do not stand together')
    if set(note) - {'kind', 'readings', 'name', 'did', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "name", "did" and "quotes", and nothing else')
    return found


def coloured_said(note):
    """Whether words that a DRAWER_NOT_LETTERED note quotes say that the print was coloured."""
    return any(isinstance(quote, dict) and COLOURED.search(text(quote.get('words'))) for quote in note.get('quotes') or [])


def drawer_not_lettered_problems(record, note, kinds):
    """A note for a print that letters who put it on stone or engraved it, and nobody as having drawn it
    (DRAWER_NOT_LETTERED, answered on 14 December 2026).

    "readings" is the print's line on its maker as each of two readers read it; the two are alike but for a space.
    The line holds a word for putting on stone or for engraving and none for drawing or painting, and so does every
    line of the print that the record quotes for its artist. "did" is what the line's word says the lettered one
    did. The credit names the lettered one: a lettered maker whom the credit does not name has another kind
    (MAKER_LETTERED_NOT_NAMED). Words may be quoted with it ("quotes"): of the plate's own page or record (a "field"
    and no "in") or of a text of its own book ("in": its address). Where they say that the print was coloured, the
    credit says that who coloured it is not said either; it says so only then.

    The credit's sentence says that the plate letters that one and nobody as having drawn it, and that who drew the
    picture is not said. It does not say that the lettered one drew it."""
    kind, found = note['kind'], []
    readings, did, names = note.get('readings'), note.get('did'), drew(record)
    crafts = lambda words: set(LETTERED_MAKER.findall(plain(words)))
    drawing = lambda words: LETTERED_DRAWING.search(plain(words))
    line = None
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s line on its maker as each of two readers read it: two readings')
    elif squeezed(readings[0]) != squeezed(readings[1]):
        found.append(f'"notes" ({kind}): the two readings differ in a letter ({readings[0]!r} and {readings[1]!r}): the note is for a '
                     f'line that two readers read alike, a space aside; a line that was not read for certain has the note '
                     f'"{MAKER_UNSURE}"')
    elif any(drawing(reading) for reading in readings):
        found.append(f'"notes" ({kind}): a reading of the lettering holds a word for drawing or painting ({drawing(next(r for r in readings if drawing(r))).group(0)}): '
                     f'the print then letters who drew the picture, and the note is left out')
    elif not crafts(readings[0]):
        found.append(f'"notes" ({kind}): {text(readings[0])!r} holds none of the print\'s words for who put it on stone or engraved it '
                     f'(lith., sc.): the note is for a line of the print that says who did that')
    else:
        line = text(readings[0])
    if line is None:
        if did not in PUT_ON_STONE_OR_ENGRAVED:
            found.append(f'"notes" ({kind}): "did", what the line\'s word says the lettered one did ({" or ".join(PUT_ON_STONE_OR_ENGRAVED)})')
    else:
        said = sorted({CRAFT_DID[word] for word in crafts(line)})
        if not set(said) <= set(PUT_ON_STONE_OR_ENGRAVED):
            found.append(f'"notes" ({kind}): the line {line!r} says that the lettered one was the {" and the ".join(said)}: the note is '
                         f'for a line that says who put the print on stone or engraved it, and nothing more')
        elif did not in said:
            found.append(f'"notes" ({kind}): "did", what the line\'s word says the lettered one did: {" or ".join(said)}, by {line!r}')
        if names is None or not all(unmarked(plain(name.strip().split(' ')[-1])) in unmarked(plain(line)) for name in names):
            found.append(f'"notes" ({kind}): the credit names {text(record.get("artist")) or "nobody"}, and the line {line!r} letters '
                         f'another: the note is for a credit that names the one the print letters; a lettered maker whom the credit '
                         f'does not name has the note "{MAKER_LETTERED_NOT_NAMED}"')
    printed = [text(entry.get('words')) for entry in (record.get('read') or {}).get('artist') or []
               if isinstance(entry, dict) and entry.get('on') == 'plate']
    if any(drawing(words) for words in printed):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that holds a word for drawing or painting '
                     f'("read.artist", "on": "plate": {next(words for words in printed if drawing(words))!r}): the print letters who '
                     f'drew the picture, and the note is left out')
    unquoted = quotes_problems(kind, note, needed=False)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    if quotes and not all(('in' not in quote and text(quote.get('field'))) or of_the_book(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page or record (a "field") or of a text of its own '
                     f'book ("in": its address), and of no other page')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_LETTERED_NOT_NAMED, MAKER_FROM_OTHER_FILE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": this note is for a print whose one line of a '
                     f'maker was read alike and names the one the credit names, and the two do not stand together')
    if set(note) - {'kind', 'readings', 'did', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "did" and, where words are quoted with it, "quotes", and nothing else')
    return found


def holds_by_letters(words, name):
    """Whether words hold a name by its letters alone: capitals, spaces, hyphens, apostrophes, commas and full stops
    aside, and the marks over letters, with no letter before the name and none after it. "Le Grosbec bleu d' Angola"
    holds "Le Gros-Bec bleu, d'Angola"; "Goniaphaea cyanea" does not hold "Goniaphea cyanea"."""
    small = lambda said: unmarked(said.lower().replace('æ', 'ae').replace('œ', 'oe'))
    letters = [letter for letter in small(name) if letter.isalpha()]
    between = r"[\s'’‘.,-]*"
    return bool(letters) and re.search(r'(?<![^\W\d_])' + between.join(map(re.escape, letters)) + r'(?![^\W\d_])', small(words)) is not None


def catalogue_tie_problems(record, note, kinds):
    """A note on a name that a printed catalogue's list of names ties, against the page of the scan
    (NAME_TIE_CATALOGUE, answered on 14 December 2026), for a file of Wikimedia Commons.

    "name" is what the print letters, as two readings give it alike ("readings") and as the record quotes it from the
    plate; it is no name of the card. "first" is the second name of the catalogue's list. "other" is the other
    species that the page of the scan names for the print. "heading" and "next" are the heading of the list and the
    heading that follows it. The words quoted ("quotes") are of three places and no other: the text of the scan of
    ONE printed catalogue ("in", an address of such a text); the page Wikispecies has for the card's scientific name
    ("in"); and the plate's own page, each with its field ("field"). Among the catalogue's words are words that hold,
    by their letters alone, the lettered name or a name that a quoted field of the page gives the print, and words
    that hold "first" as a whole name. Among those of Wikispecies are words that hold "first" letter for letter and
    mark it as the protonym. Among the page's are words of a field that is no category that hold "other".

    The credit's sentence says what the three places say, that the catalogue is quoted as a machine read its scan,
    that the last step rests on Wikispecies, and that no present-day authority was asked. It does not say that the
    print shows the card's bird for certain. The line under "species" that says what the tie rests on is no file of
    this script's: test/plates.test.mjs holds the note to it."""
    kind, found = note['kind'], []
    name, first, other = text(note.get('name')), text(note.get('first')), text(note.get('other'))
    heading, following = text(note.get('heading')), text(note.get('next'))
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    page = WIKISPECIES + scientific.replace(' ', '_')
    read_name = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in read_name if entry.get('on') == 'plate']
    of_the_card = lambda words: next((own for own in (scientific, bird) if own and lettered(own) in lettered(words)), None)
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, against whose own page the catalogue\'s tie stands; a '
                     f'plate from a book is tied by its book ("{NAME_TIE_BOOK}") or by a second book ("{NAME_TIE_OTHER_BOOK}")')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", what the print letters for its bird, which the credit gives')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note '
                     f'gives no name that two readers did not read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    elif any(of_the_card(words) for words in [name, readings[0]] + on_the_plate):
        own = next(of_the_card(words) for words in [name, readings[0]] + on_the_plate if of_the_card(words))
        found.append(f'"notes" ({kind}): the print\'s lettering holds {own!r}, a name of the card itself, and the note is for a print '
                     f'that letters another name than the card\'s: leave the note out')
    if not SCIENTIFIC_NAME.fullmatch(first):
        found.append(f'"notes" ({kind}): "first", the second name of the catalogue\'s list, a scientific name, which Wikispecies gives '
                     f'as the name the card\'s species was first described under and which the credit gives')
    elif lettered(first) in (lettered(scientific), lettered(name)):
        found.append(f'"notes" ({kind}): {first!r} is the card\'s scientific name or the name the print letters: where the catalogue\'s '
                     f'list has the card\'s own name the tie is plain, and the note is for a list that has another name of the species')
    if not SCIENTIFIC_NAME.fullmatch(other):
        found.append(f'"notes" ({kind}): "other", the scientific name of the other species that the page of the scan names for the '
                     f'print, which the credit gives: the note says what speaks against the tie in the same sentence, and it is '
                     f'for a page that names another species than the card\'s')
    elif lettered(other) in (lettered(scientific), lettered(first)):
        found.append(f'"notes" ({kind}): {other!r} is the card\'s scientific name or the second name of the list, and "other" is '
                     f'another species than the card\'s, in the words of the page of the scan')
    if not heading or not following or heading == following:
        found.append(f'"notes" ({kind}): "heading" and "next", the heading of the catalogue\'s one list of names and the heading that '
                     f'follows it, as the text of the scan has them: every quoted word of the catalogue stands between the two')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    own = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
    listed = [quote for quote in quotes if 'field' not in quote and text(quote.get('in')) == page]
    printed = [quote for quote in quotes if 'field' not in quote and SCAN_TEXT.fullmatch(text(quote.get('in')))]
    given = [quote['words'] for quote in own if quote['field'] != CATEGORY_FIELD and not (other and holds_name(quote['words'], other))]
    if unquoted or not scientific or not name:
        pass
    elif len(own) + len(listed) + len(printed) != len(quotes):
        stray = next(quote for quote in quotes if quote not in own and quote not in listed and quote not in printed)
        found.append(f'"notes" ({kind}): the words quoted are of the text of a printed catalogue\'s scan at the {ARCHIVE} ("in"), of '
                     f'the page Wikispecies has for the card\'s scientific name ("in": {page}) and of the plate\'s own page, each '
                     f'with its field ("field"), and of no other page: {text(stray.get("in")) or repr(stray)} is none of the three')
    elif any(holds_name(quote['words'], scientific) for quote in own) or any(
            entry.get('on') is None and entry.get('in') is None and holds_name(text(entry.get('words')), scientific) for entry in read_name):
        found.append(f'"notes" ({kind}): the plate\'s own page gives {scientific}, the card\'s scientific name: the tie is then the '
                     f'page\'s own ("{NAME_TIE_PAGE}", "{NAME_TIE_CATEGORY}"), and this note is for a page that does not give it')
    elif len({quote['in'] for quote in printed}) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len({quote["in"] for quote in printed})} texts of a scan: the note is '
                     f'for a tie through ONE printed catalogue, and every quote of it has the address of the same text')
    elif any(holds_name(quote['words'], scientific) for quote in printed):
        found.append(f'"notes" ({kind}): the catalogue\'s words hold {scientific}, the card\'s scientific name: the tie is then plain, '
                     f'and the note is for a list that has the bird under older names alone')
    elif not any(holds_by_letters(quote['words'], said) for quote in printed for said in [name] + given):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold, by their letters alone, the name the print letters '
                     f'({name!r}) or a name that a quoted field of the plate\'s own page gives the print'
                     f'{" (" + ", ".join(repr(said) for said in given) + ")" if given else ""}: the list ties no name of this print')
    elif SCIENTIFIC_NAME.fullmatch(first) and not any(holds_name(quote['words'], first) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {first!r} as a whole name: the second name of the '
                     f'list is quoted from the list')
    elif not listed:
        found.append(f'"notes" ({kind}): no words are quoted from the page Wikispecies has for {scientific} ("in": {page}): the last '
                     f'step of the tie is that page\'s, and it is quoted')
    elif SCIENTIFIC_NAME.fullmatch(first) and not any(first in quote['words'] and PROTONYM in quote['words'].lower() for quote in listed):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {first!r} letter '
                     f'for letter as the protonym, the name the species was first described under: the list\'s second name ties '
                     f'nothing otherwise')
    elif SCIENTIFIC_NAME.fullmatch(other) and not any(quote['field'] != CATEGORY_FIELD and holds_name(quote['words'], other) for quote in own):
        found.append(f'"notes" ({kind}): no words quoted from a field of the plate\'s own page that is no category hold {other!r}, '
                     f'the other species the note says that page names for the print')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the name and '
                     f'what speaks against the tie, or "{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [said for said in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE + (RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE,
                                             NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") '
                     f'is tied to the card by no name: this note says what the page names in its own sentence, and does not say '
                     f'that the plate shows another bird')
    if set(note) - {'kind', 'name', 'readings', 'first', 'other', 'heading', 'next', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings", "first", "other", "heading", "next" and "quotes", and nothing else')
    return found


def span_of(note):
    """The two years of the span that a note on a year in a span quotes from the date field of the plate's own page,
    as texts, the earlier first; None where the quoted words of that field do not hold exactly two years, or hold
    them the other way round."""
    dated = [quote for quote in note_quotes(note) if in_the_date_field(quote)]
    years = years_of(dated[0].get('words')) if len(dated) == 1 else []
    return tuple(years) if len(years) == 2 and int(years[0]) < int(years[1]) else None


def year_in_a_span_problems(record, note, kinds):
    """A note on a year that the page gives only as a span (YEAR_IN_A_SPAN, answered on 14 December 2026).

    The note has two quotes of the plate's own page, each with its field: the words of the date field, which hold
    the span's two years and are words the record quotes under "read.date"; and the words of another field that hold
    the year the credit shows after "before", which are the words the record quotes for the year of death of "who"
    ("read.died"). "who" is a name of the credit's first line. The credit's sentence says that the page dates the
    print only between the two years, that the one year is not known, and what the year in the credit is: the year
    the page gives for that one's death. It does not call that year a year of the print."""
    kind, found = note['kind'], []
    who, date = text(note.get('who')), text(record.get('date'))
    before = BEFORE_A_YEAR.fullmatch(date)
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    dated = [quote for quote in quotes if in_the_date_field(quote)]
    elsewhere = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote and not in_the_date_field(quote)]
    read = record.get('read') or {}
    read_date = [text(entry.get('words')) for entry in read.get('date') or [] if isinstance(entry, dict) and in_the_date_field(entry)]
    deaths = [entry for entry in read.get('died') or [] if isinstance(entry, dict)]
    beside = [other for other in NOTES_ON_A_YEAR if other != kind and other in kinds]
    if beside or date == YEAR_NOT_KNOWN:
        found.append(f'"notes" ({kind}): one note on the plate\'s year: beside "{beside[0] if beside else YEAR_NOT_KNOWN_NOTE}" this note is left '
                     f'out. A record that says that no year is known gives no year, and this note is for a credit that gives one: the year '
                     f'before which the print was made')
    elif unquoted:
        pass
    elif len(quotes) != 2 or len(dated) != 1 or len(elsewhere) != 1:
        found.append(f'"notes" ({kind}): two quotes of the plate\'s own page, each with its field ("field"): the words of its date field, '
                     f'which give the span, and the words of another field that give the year the credit shows')
    elif span_of(note) is None:
        found.append(f'"notes" ({kind}): the words quoted from the date field ({dated[0]["words"]!r}) do not hold two years, the earlier '
                     f'first: the note is for a page that dates the print only between two years, and quotes both')
    elif dated[0]['words'] not in read_date:
        found.append(f'"notes" ({kind}): the words quoted from the date field ({dated[0]["words"]!r}) are not words the record quotes from '
                     f'that field under "read.date": the note quotes the page\'s date as the record does')
    elif not before:
        found.append(f'"date": the date is {date!r}, and the note is for a credit that shows "before" one year, the year the page gives '
                     f'for the death of one it names as an artist: a year of the print itself is not known, and none is written')
    elif before.group(1) not in years_of(elsewhere[0]['words']):
        found.append(f'"notes" ({kind}): the words quoted from the field {elsewhere[0]["field"]!r} ({elsewhere[0]["words"]!r}) do not hold '
                     f'{before.group(1)}, the year the credit shows: the note quotes the page\'s words for that year')
    elif not who or who not in (drew(record) or []):
        found.append(f'"notes" ({kind}): "who", the one whose year of death the credit shows, a name of the credit\'s first line '
                     f'({text(record.get("artist"))})')
    elif not any(text(entry.get('who')) == who and str(entry.get('died')) == before.group(1) and text(entry.get('words')) == elsewhere[0]['words']
                 for entry in deaths):
        found.append(f'"notes" ({kind}): "read.died" has no entry for {who} with the year {before.group(1)} and the words '
                     f'{elsewhere[0]["words"]!r}: the year in the credit is the year of death that the record reads for that one, in '
                     f'the words it quotes')
    if rests_on_the_year(record):
        found.append(f'"ground": the ground {record.get("ground")} rests on the year of the plate, and the note says that the page dates the '
                     f'print only between two years and that the one year is not known: such a plate stands on a ground that does not '
                     f'rest on the year ({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or on a licence alone')
    if set(note) - {'kind', 'who', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "who" and "quotes", and nothing else')
    return found


def maker_by_signature_problems(record, note, kinds):
    """A note on a maker whom the drawing's own signature names where the page names nobody (MAKER_BY_SIGNATURE,
    answered on 14 December 2026), for a file of Wikimedia Commons.

    "name" is one word of the signature, the word of the maker's name that both of two readings give ("readings");
    it is a word of the credit's first line, and the record quotes a line of the plate that holds it ("read.artist",
    "on": "plate"). The words quoted are of two places and no other: the artist field of the plate's own page
    ("field": Artist, Author or Creator), whose words name nobody; and the page of ONE person at Wikimedia Commons
    ("in"), whose address has the name of the one the credit names, with at least two passages: what the person was,
    and the words the record quotes for that person's year of death ("read.died", the same page and the same words).
    The credit's sentence says that the page names no one who drew the sheet, that the drawing is signed, and that
    the credit names the one of that name whose own page was read."""
    kind, found = note['kind'], []
    name, readings = text(note.get('name')), note.get('readings')
    names = drew(record) or []
    who = next((one for one in names if lettered(name) and lettered(name) in lettered(one).split()), None)
    read = record.get('read') or {}
    on_the_plate = [text(entry.get('words')) for entry in read.get('artist') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own page has a field for who made the picture')
    if not re.fullmatch(r'[^\W\d_]+', name):
        found.append(f'"notes" ({kind}): "name", the one word of the signature that names who drew the sheet, as both readings give it')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the signature as each of two readers read it: two readings')
    elif not all(holds_name(reading, name) for reading in readings):
        found.append(f'"notes" ({kind}): the two readings do not both give {name!r}: the note gives the word of the name that both '
                     f'readers read, and readings that share no word of the name name nobody')
    elif who is None:
        found.append(f'"notes" ({kind}): {name!r} is no word of the credit\'s first line ({text(record.get("artist"))}): the credit names '
                     f'the one whose name the signature has')
    elif not any(holds_name(words, name) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.artist" quotes no line of the plate ("on": "plate") that holds {name!r}: the signature is '
                     f'quoted as it was read on the drawing')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    of_the_field = [quote for quote in quotes if 'in' not in quote and text(quote.get('field')).lower() in MAKER_FIELDS]
    of_a_person = [quote for quote in quotes if 'field' not in quote and text(quote.get('in'))]
    pages = sorted({quote['in'] for quote in of_a_person})
    deaths = [entry for entry in read.get('died') or [] if isinstance(entry, dict)]
    if unquoted or who is None:
        pass
    elif len(of_the_field) + len(of_a_person) != len(quotes) or len(of_the_field) != 1:
        found.append(f'"notes" ({kind}): the words quoted are those of the artist field of the plate\'s own page ("field": Artist, Author '
                     f'or Creator), once, and those of the page of one person at {COMMONS} ("in"), and of no other place')
    elif not NOBODY_NAMED.fullmatch(of_the_field[0]['words'].strip()):
        found.append(f'"notes" ({kind}): the artist field of the plate\'s own page says {of_the_field[0]["words"]!r}, which names somebody: '
                     f'the note is for a page that names no one who drew the picture ("Unknown author"); where the page names a '
                     f'person, the credit names that one and another note says how the print\'s lettering stands to it')
    elif len(pages) != 1 or not PERSON_PAGE.fullmatch(pages[0]):
        found.append(f'"notes" ({kind}): the words quoted from another page ("in") are of the page of ONE person at {COMMONS}, the '
                     f'page of a category or of a creator')
    elif lettered(who) not in lettered(PERSON_PAGE.fullmatch(pages[0]).group(1).replace('_', ' ')):
        found.append(f'"notes" ({kind}): the page {pages[0]} is not named after {who}, whom the credit names: the note quotes the page '
                     f'of the one of that name')
    elif not any(text(entry.get('who')) == who and text(entry.get('in')) == pages[0]
                 and any(quote['words'] == text(entry.get('words')) for quote in of_a_person) for entry in deaths):
        found.append(f'"notes" ({kind}): no words quoted from the person\'s page are the words the record quotes from that page for '
                     f'the year of death of {who} ("read.died"): the year the ground counts is read on the page the note names')
    elif len(of_a_person) < 2:
        found.append(f'"notes" ({kind}): the person\'s page is quoted for two things: who the person was, and the year of death')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on who made the picture: "{beside[0]}" says that the credit names whom the page gives, '
                     f'and this note that the page names nobody and the drawing is signed; the two do not stand together')
    if set(note) - {'kind', 'name', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings" and "quotes", and nothing else')
    return found


def dedication_problems(record, note, kinds):
    """A note on a dedication by the holder beside the plate's own ground (DEDICATION_BESIDE_GROUND, answered on
    14 December 2026).

    "holder" is the institution that the page says the file comes from and whose dedication it states. The words
    quoted are of the plate's own page, each with its field: among them words that state a dedication to the public
    domain (DEDICATION) and words that name the holder. The credit's sentence says that the page states a dedication
    by that institution and that the plate does not stand on it but on its own ground, which the credit gives. So the
    record has a ground, and the ground is not the dedication; and it has no licence."""
    kind, found = note['kind'], []
    holder = text(note.get('holder'))
    if not holder:
        found.append(f'"notes" ({kind}): "holder", the institution that the page says the file comes from, whose dedication it states')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if unquoted:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are those of the plate\'s own page, each with its field ("field"): the note '
                     f'says what that page states')
    elif not any(DEDICATION.search(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted hold no dedication to the public domain ("CC0", "Public Domain Dedication"): '
                     f'the note quotes the page\'s words that state it')
    elif holder and not any(plain(holder) in plain(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted do not name {holder}: the note quotes the page\'s words for whose '
                     f'dedication it is')
    if record.get('ground') == CC0:
        found.append(f'"ground": the plate stands on the dedication itself ("{CC0}"), and the note says that it does not: the note is for '
                     f'a plate that stands on a ground of its own beside a dedication by the institution the file comes from')
    elif record.get('ground') is None:
        found.append(f'"notes" ({kind}): the record claims no ground, and the note says that the plate stands on its own ground beside '
                     f'the dedication')
    if record.get('licence') is not None:
        found.append(f'"notes" ({kind}): the record has a licence ("licence"), and the note is for a page that states a dedication to '
                     f'the public domain and no licence that asks for credit: one or the other')
    if set(note) - {'kind', 'holder', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "holder" and "quotes", and nothing else')
    return found


def licence_described_problems(record, note):
    """A note on a licence that the page's box and the review state while the description names another version
    (LICENCE_VERSION_DESCRIBED, answered on 14 December 2026).

    The record has a licence, which its credit gives. The note quotes four things from the plate's own page, one
    each, with their fields: the words of the licence box, which state the record's licence with its version; the
    words of the review of the upload, which say that this licence was confirmed; the words of the description
    that name another version of the same licence ("described" is that licence, with its version); and the name the
    author field gives, which is whom the record's licence asks to be named. A description that names no licence,
    the box's own version, a licence of another name or one with NC or ND is refused."""
    kind, found = note['kind'], []
    licence = record.get('licence')
    if not isinstance(licence, dict) or not text(licence.get('name')) or not text(licence.get('version')):
        return [f'"notes" ({kind}): the note is for a record with a licence ("licence"), which the credit gives: it says that the '
                f'description names another version than the licence of the page\'s box and of the review']
    mine = [licence['name'].strip(), licence['version'].strip()]
    described = text(note.get('described'))
    if not described:
        found.append(f'"notes" ({kind}): "described", the licence that the description names, with its version (as "CC BY 4.0")')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    field = lambda quote: text(quote.get('field'))
    review = [quote['words'] for quote in quotes if REVIEW_FIELD.search(field(quote))]
    box = [quote['words'] for quote in quotes if LICENCE_BOX_FIELD.search(field(quote)) and not REVIEW_FIELD.search(field(quote))]
    told = [quote['words'] for quote in quotes if DESCRIPTION_FIELD.search(field(quote))]
    author = [quote['words'] for quote in quotes if AUTHOR_FIELD.search(field(quote))]
    if unquoted:
        pass
    elif (not all(field(quote) and 'in' not in quote for quote in quotes)
          or [len(box), len(review), len(told), len(author), len(quotes)] != [1, 1, 1, 1, 4]):
        found.append(f'"notes" ({kind}): four quotes of the plate\'s own page, one each, with their fields: the words of its licence '
                     f'box ("field": "Licensing"), the words of the review of the upload ("Flickr review"), the words of the '
                     f'description that name another version ("Description"), and the name its author field gives ("Author")')
    else:
        if licences_in(box[0]) != [mine]:
            found.append(f'"notes" ({kind}): the words quoted from the licence box state '
                         f'{", ".join(map(title, licences_in(box[0]))) or "no licence with its version"}, and the record\'s licence is '
                         f'{title(mine)}: the credit gives the licence of the box')
        if not WAS_CONFIRMED.search(review[0]) or TAKES_BACK.search(review[0]) or licences_in(review[0]) != [mine]:
            found.append(f'"notes" ({kind}): the words quoted from the review do not say that {title(mine)} was confirmed')
        named = licences_in(told[0])
        if not named or any(other[1] is None for other in named):
            found.append(f'"notes" ({kind}): the description\'s quoted words name no licence with its version: the note quotes the '
                         f'words that name another version than the box\'s')
        elif any(kept_out(other) for other in named):
            found.append(f'"notes" ({kind}): the description\'s quoted words name {", ".join(map(title, named))}. A licence that keeps '
                         f'commercial use back (NC) or allows no changed picture (ND) stays out of the pack, and a page that names '
                         f'one beside its licence does not say clearly which one the plate is under')
        elif any(other[0] != mine[0] for other in named):
            found.append(f'"notes" ({kind}): the description\'s quoted words name {", ".join(map(title, named))}, a licence of another '
                         f'name than the box\'s {title(mine)}. Two licences of different names on one page do not say clearly which '
                         f'one the plate is under, and such a plate stays out of the pack')
        elif mine in named:
            found.append(f'"notes" ({kind}): the description\'s quoted words name {title(mine)}, the version of the box: the note is '
                         f'for a description that names another version')
        elif len(named) != 1:
            found.append(f'"notes" ({kind}): the description\'s quoted words name {", ".join(map(title, named))}: the note quotes the '
                         f'words that name one other version')
        elif described and described != title(named[0]):
            found.append(f'"notes" ({kind}): "described" is {described!r}, and the description\'s quoted words name {title(named[0])}')
        if not names(author[0], licence.get('author', '').strip()):
            found.append(f'"notes" ({kind}): the words quoted from the author field do not name {text(licence.get("author"))}, whom the '
                         f'record says the licence asks to be named')
    if set(note) - {'kind', 'described', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "described" and "quotes", and nothing else')
    return found


def craft_of(piece):
    """The print's word for who did what in a piece of a reading ("sc.", "imp."), in small letters without its point; or None
    where the piece is more than one such word."""
    words = re.findall(r'[^\W\d_]+', re.sub(r'[\'"“”‘’]', '', piece))
    return plain(words[0]) if len(words) == 1 and plain(words[0]) in LETTERED_CRAFT + LETTERED_PRINTER else None


def lines_in_doubt_did(note):
    """What the lines of a note on small lines in doubt say their makers did, in the credit's words, in the order of the
    first reading: "engraver and printer"."""
    did = []
    for piece in note['readings'][0]:
        craft = craft_of(piece)
        what = 'printer' if craft in LETTERED_PRINTER else CRAFT_DID[craft]
        if what not in did:
            did.append(what)
    return did[0] if len(did) == 1 else ', '.join(did[:-1]) + ' and ' + did[-1]


def lines_in_doubt_problems(record, note, kinds):
    """A note on small lines of a print that were each read with a letter in doubt, beside the line of the one the
    credit names (MAKER_LINES_IN_DOUBT, answered on 14 December 2026).

    "readings" has, for each of two readers, the print's words for who did what in those lines ("sc.", "imp."): the
    same words in both, and nothing else, so that no letter of a name stands in the note. The record quotes a line of
    the print that says who made it ("read.artist", "on": "plate"), which is the line of the one the credit names; it
    quotes no line with one of the note's words, because a line that was read alike is no line in doubt. The words
    quoted are of the plate's own page, each with its field: what the page says of who made the work, which names
    neither an engraver nor a printer."""
    kind, found = note['kind'], []
    readings = note.get('readings')
    crafts = []
    if not (isinstance(readings, list) and len(readings) == 2
            and all(isinstance(reading, list) and reading and all(text(piece) for piece in reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s words for who did what in the small lines, as each of two readers '
                     f'gives them: two lists')
    else:
        named = [piece for reading in readings for piece in reading if craft_of(piece) is None]
        if named:
            found.append(f'"notes" ({kind}): {named[0]!r} holds more than one of the print\'s words for who did what: no letter of a '
                         f'name that was read with a letter in doubt is given, in a note either')
        elif sorted(map(craft_of, readings[0])) != sorted(map(craft_of, readings[1])):
            found.append(f'"notes" ({kind}): the two readings do not give the same lines: the note is for lines that both readers '
                         f'found, each with a letter in doubt')
        else:
            crafts = sorted(set(map(craft_of, readings[0])))
    entries = (record.get('read') or {}).get('artist')
    on_plate = [plain(text(entry.get('words'))) for entry in entries if isinstance(entry, dict) and entry.get('on') == 'plate'] if isinstance(entries, list) else []
    if not lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes no line of the print that says who made it ("read.artist", "on": "plate"): '
                     f'the note is for small lines beside the line of the one the credit names, which both readings give')
    alike = [craft for craft in crafts if any(re.search(rf'\b{craft}\b', line) for line in on_plate)]
    if alike:
        found.append(f'"notes" ({kind}): the record quotes a line of the print with "{alike[0]}" as read on the plate ("read.artist", '
                     f'"on": "plate"), so the two readings give that line alike: a line that was read is no line in doubt, and the '
                     f'note for it is "{MAKER_LETTERED_NOT_NAMED}", with what that kind asks of the ground')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if unquoted:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are those of the plate\'s own page, each with its field ("field"): what '
                     f'the page says of who made the work')
    else:
        naming = [word.group() for quote in quotes for word in [ENGRAVER_OR_PRINTER.search(quote['words'])] if word]
        if naming:
            found.append(f'"notes" ({kind}): the words quoted speak of an engraver or a printer ("{naming[0]}"): the note is for a page '
                         f'that names neither, and a page that names one is quoted for that one')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_BY_SIGNATURE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on who made the picture: "{beside[0]}" is for a credit that does not name its maker '
                     f'by a line that was read on the print, and this note stands beside such a line; the two do not stand together')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else')
    return found


def unescaped(address):
    """An address with its percent signs read as the letters they stand for (%C3%A8 is è)."""
    return re.sub(r'(?:%[0-9A-Fa-f]{2})+', lambda escaped: bytes.fromhex(escaped.group().replace('%', '')).decode('utf8', 'replace'), address)


def unread_lines_did(note):
    """What the small lines of a note on a maker named by the page say their makers did, by the words that were read
    of them, in the credit's words: "engraver"."""
    did = []
    for piece in note['readings'][0]:
        craft = craft_of(piece) if piece else None
        what = None if craft is None else 'printer' if craft in LETTERED_PRINTER else CRAFT_DID[craft]
        if what and what not in did:
            did.append(what)
    return did[0] if len(did) == 1 else ', '.join(did[:-1]) + ' and ' + did[-1]


def maker_by_page_problems(record, note, kinds):
    """A note on a maker whom the plate's own page names as having drawn it, where the print's two small lines were not
    read for certain (MAKER_BY_PAGE_LINES_UNREAD, answered on 14 December 2026), for a file of Wikimedia Commons.

    "readings" has, for each of two readers, what that reader read of each of the two lines: the print's word for who
    did what ("sc"), or nothing where no letter of the line was read; no name, and the same in both. At least one
    word was read: lettering of which nothing was read has another kind. The record quotes no line of the print for
    its maker. The words quoted are of two places and no other: the plate's own page, each with its field, of which
    one field that is no category names everyone the credit names; and the page of ONE person at Wikimedia Commons
    ("in"), a category's or a creator's, which is named after the one the credit names."""
    kind, found = note['kind'], []
    names = drew(record) or []
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own page says who drew the plate')
    readings = note.get('readings')
    unread = lambda piece: piece is None or piece == ''
    if not (isinstance(readings, list) and len(readings) == 2
            and all(isinstance(reading, list) and len(reading) == 2 and all(unread(piece) or isinstance(piece, str) for piece in reading)
                    for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers read of the print\'s two small lines: two lists of two, '
                     f'each the print\'s word for who did what in that line, or nothing where no letter of the line was read')
    else:
        pieces = [piece for reading in readings for piece in reading if not unread(piece)]
        named = [piece for piece in pieces if craft_of(piece) is None]
        crafts = [[None if unread(piece) else craft_of(piece) for piece in reading] for reading in readings]
        if named:
            found.append(f'"notes" ({kind}): {named[0]!r} holds more than one of the print\'s words for who did what: a reading gives '
                         f'no name and no letter of one')
        elif crafts[0] != crafts[1]:
            found.append(f'"notes" ({kind}): the two readings do not give the same of the two lines: the note rests on what both '
                         f'readers read alike')
        elif not pieces:
            found.append(f'"notes" ({kind}): neither reading has a word of either line: lettering of which nothing was read has the '
                         f'note "{MAKER_LINE_UNREAD}"')
        elif not any(unread(piece) for piece in readings[0]):
            found.append(f'"notes" ({kind}): the readings have a word for both lines: the note is for a print of which no letter '
                         f'of one line was read and of the other only its word for who did what, and its sentence says whose '
                         f'that one line is')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                     f'so the line was read: the credit names that one, and the note is left out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    own = [quote for quote in quotes if 'in' not in quote and text(quote.get('field'))]
    of_a_person = [quote for quote in quotes if 'field' not in quote and text(quote.get('in'))]
    pages = sorted({quote['in'] for quote in of_a_person})
    surnames = [unmarked(plain(name.strip().split(' ')[-1])) for name in names]
    if unquoted:
        pass
    elif not names:
        found.append(f'"notes" ({kind}): the credit names nobody whom the page could name as having drawn the plate')
    elif not own or not of_a_person or len(own) + len(of_a_person) != len(quotes):
        found.append(f'"notes" ({kind}): the words quoted are those of the plate\'s own page, each with its field ("field"), and those '
                     f'of the page that {COMMONS} has for the one the credit names ("in"), and of no other place')
    elif not any(text(quote['field']).lower() != CATEGORY_FIELD and all(surname in unmarked(plain(quote['words'])) for surname in surnames)
                 for quote in own):
        found.append(f'"notes" ({kind}): the words quoted from the plate\'s own page name nobody whom the credit names '
                     f'({text(record.get("artist"))}) in a field that is no category: the credit names the one whom the page names '
                     f'as having drawn the plate')
    elif len(pages) != 1 or not PERSON_PAGE.fullmatch(pages[0]):
        found.append(f'"notes" ({kind}): the words quoted from another page ("in") are of the page of ONE person at {COMMONS}, the '
                     f'page of a category or of a creator')
    elif not any(surname in unmarked(plain(unescaped(PERSON_PAGE.fullmatch(pages[0]).group(1)).replace('_', ' '))) for surname in surnames):
        found.append(f'"notes" ({kind}): the page {pages[0]} is not named after {text(record.get("artist"))}, whom the credit names: '
                     f'the note quotes the page of that one')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_BY_SIGNATURE, MAKER_LINES_IN_DOUBT) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on who made the picture: "{beside[0]}" and this note do not stand together')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else')
    return found


def embedded_quotes(note):
    """The quotes of a note that are rows of the table of the file's embedded data on the plate's own page: each
    with the field EMBEDDED_FIELD, the row's name ("row") and the row's value as its words."""
    return [quote for quote in note_quotes(note) if text(quote.get('field')) == EMBEDDED_FIELD and 'in' not in quote]


def day_and_hour(words):
    """The day, the month, the year, the hour and the minute that words give, or None where they do not give all five."""
    day, hour = DAY_OF_A_DATE.search(text(words)), HOUR_OF_A_DATE.search(text(words))
    return (int(day.group(1)), day.group(2), day.group(3), int(hour.group(1)), hour.group(2)) if day and hour else None


def year_with_file_time_problems(record, note, kinds):
    """A note on a year that the page gives with the day and the hour of the file's own data (YEAR_WITH_FILE_TIME,
    answered on 14 December 2026). "quotes" are two, both of the plate's own page: the words of its date field, as the
    record quotes them under "read.date", which hold the record's year with a day and an hour; and one row of the
    table of the file's embedded data that gives when the data were made (DATA_MADE_ROWS), whose day, month, hour and
    minute are those of the date field. Only the year is the page's word for the plate, so the note stands only on a
    ground that does not rest on the year, and beside no other note on a year."""
    kind, found = note['kind'], []
    unquoted = quotes_problems(kind, note)
    found += unquoted
    beside = [other for other in NOTES_ON_A_YEAR if other != kind and other in kinds]
    if beside or text(record.get('date')) == YEAR_NOT_KNOWN:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0] if beside else YEAR_NOT_KNOWN_NOTE}", which is a note on the '
                     f'year too: this note says that the page gives one year, with the day and the hour of the file\'s own data, and '
                     f'stands beside no other note on a year')
    if not unquoted:
        quotes, years = note_quotes(note), years_of(record.get('date'))
        dated, rows = [quote for quote in quotes if in_the_date_field(quote)], embedded_quotes(note)
        read = [text(entry.get('words')) for entry in (record.get('read') or {}).get('date') or [] if isinstance(entry, dict) and in_the_date_field(entry)]
        if len(quotes) != 2 or len(dated) != 1 or len(rows) != 1:
            found.append(f'"notes" ({kind}): two quotes of the plate\'s own page: the words of its date field ("field": "Date"), and one row '
                         f'of the table of the file\'s embedded data ("field": "{EMBEDDED_FIELD}", with the row\'s name under "row")')
        elif text(dated[0]['words']) not in read:
            found.append(f'"notes" ({kind}): the words quoted from the date field are words the record quotes under "read.date", word for '
                         f'word: the credit shows the year of that field')
        elif rows[0].get('row') not in DATA_MADE_ROWS:
            found.append(f'"notes" ({kind}): "row" is {rows[0].get("row")!r}, which is no row that gives when the data stored in the file '
                         f'were made ({", ".join(DATA_MADE_ROWS)})')
        else:
            of_the_page, of_the_file = day_and_hour(dated[0]['words']), day_and_hour(rows[0]['words'])
            if of_the_page is None:
                found.append(f'"notes" ({kind}): the words quoted from the date field ({dated[0]["words"]!r}) hold no day and hour beside the '
                             f'year: the note is for a date field that gives a year with a day and an hour')
            elif len(years) != 1 or of_the_page[2] != years[0]:
                found.append(f'"notes" ({kind}): the date field\'s words give the year {of_the_page[2]}, and the record\'s date is '
                             f'{text(record.get("date")) or "not there"}: the credit shows the one year of that field')
            elif of_the_file is None:
                found.append(f'"notes" ({kind}): the row quoted from the file\'s embedded data ({rows[0]["words"]!r}) holds no day and hour')
            elif of_the_page[:2] + of_the_page[3:] != of_the_file[:2] + of_the_file[3:]:
                found.append(f'"notes" ({kind}): the date field gives {of_the_page[0]} {of_the_page[1]}, {of_the_page[3]}:{of_the_page[4]}, and '
                             f'the row of the file\'s embedded data {of_the_file[0]} {of_the_file[1]}, {of_the_file[3]}:{of_the_file[4]}: the '
                             f'note is for a date field whose day, month, hour and minute are those of the file\'s own data')
    if rests_on_the_year(record):
        found.append(f'"ground": the ground {record.get("ground")} rests on the year of the plate, and the note says that the page gives the '
                     f'year with the day and the hour of the file\'s own data and that it was read nowhere else: such a plate stands on a '
                     f'ground that does not rest on the year ({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or on a licence alone')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else')
    return found


def rows_given(note):
    """The rows of the file's embedded data that a note quotes, as a credit gives them: each by its name and its value,
    in the note's order."""
    return '; '.join(f'{text(quote.get("row"))}: {text(quote.get("words"))}' for quote in embedded_quotes(note))


def of_the_file_itself(note):
    """Whether a note on a file's data quotes the file itself, which is the kind's second form (answered on 16 December
    2026): one of its quotes names a file, by the address of a file of Wikimedia Commons ("in")."""
    quotes = note.get('quotes')
    return isinstance(quotes, list) and any(isinstance(quote, dict) and COMMONS_ORIGINAL.fullmatch(text(quote.get('in'))) for quote in quotes)


def file_words(note):
    """The words by which the file's own data name the program, as a credit gives them: the words of the note's quote
    of the file itself."""
    return next(text(quote.get('words')) for quote in note_quotes(note) if COMMONS_ORIGINAL.fullmatch(text(quote.get('in'))))


def file_own_data_problems(record, note, kinds):
    """The second form of the note on a file's data (FILE_DATA_SOFTWARE; answered on 16 December 2026): the file's own
    data name a program, and the page of the file shows no table of embedded data.

    "quotes" are one passage of the file itself and at most one of the page's file history. The first names the
    file's own row of the fetch table ("in": the address of the record's scan, "fetched.rendition") and gives the
    words by which the file's data name the program; the check of the fetched files finds those words in the fetched
    file and holds the fetched page to showing no table of the file's embedded data. The second is the first form's:
    words of the file history's entry for the file's one version ("field": HISTORY_FIELD). The record quotes no row
    of a table on its page ("pageSays.embedded"): a page that shows such a table is told by the first form, whose
    quotes are that table's rows. As in the first form, the record says nothing of another version of the file and
    quotes no change, and the note holds nothing else: a credit never says that a picture was changed or that it
    was not."""
    kind, found = note['kind'], []
    unquoted = quotes_problems(kind, note)
    found += unquoted
    says = record.get('pageSays') or {}
    scan = text(((record.get('fetched') or {}).get('rendition') or {}).get('address'))
    if not unquoted:
        quotes = note_quotes(note)
        of_file = [quote for quote in quotes if 'in' in quote]
        history = [quote for quote in quotes if text(quote.get('field')) == HISTORY_FIELD and 'in' not in quote]
        if len(of_file) + len(history) != len(quotes) or any('field' in quote or 'row' in quote for quote in of_file):
            found.append(f'"notes" ({kind}): where the note quotes the file itself, its page shows no table of embedded data: the words '
                         f'quoted are of the file ("in": the address of the record\'s scan, and the words, with no field and no row) and, '
                         f'where the note quotes it, of the page\'s file history ("field": "{HISTORY_FIELD}"), and of nothing else')
        elif len(of_file) != 1:
            found.append(f'"notes" ({kind}): one quote of the file itself, the words by which its own data name the program')
        elif of_file[0]['in'] != scan:
            found.append(f'"notes" ({kind}): {of_file[0]["in"]} is not the record\'s own scan ("fetched.rendition": {scan}): the note '
                         f'quotes the data of the file the plate was cut from, and of no other file')
        elif len(history) > 1:
            found.append(f'"notes" ({kind}): one quote of the file history, of the entry of the file\'s one version')
    if 'embedded' in says:
        found.append(f'"notes" ({kind}): the record quotes rows of the table of the file\'s embedded data on its page ("pageSays.embedded"), '
                     f'so the page shows such a table: the note then quotes rows of that table ("field": "{EMBEDDED_FIELD}"), and the '
                     f'file itself is quoted only where its page shows none')
    if says.get('versions', 1) != 1 or 'turned' in says or 'changed' in says:
        found.append(f'"notes" ({kind}): the record says that its page lists another version of the file or says what was changed '
                     f'("pageSays.versions", "pageSays.turned" or "pageSays.changed"): this note is for a file whose page lists one '
                     f'version and says nothing of a change, and a file that was changed is told by what its page says was changed')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: the note says what the file\'s data name and that the '
                     f'page says nothing of a change, and never that the picture was changed, that it was not, or that it was looked at')
    return found


def file_data_software_problems(record, note, kinds):
    """A note on a file whose embedded data name a program while its page says nothing of a change (FILE_DATA_SOFTWARE,
    answered on 13 December 2026). "quotes" are of the plate's own page: rows of the table of the file's embedded data,
    each with the field EMBEDDED_FIELD, its name under "row" and its value as its words, one of which names the
    software (SOFTWARE_ROW) and the others a time (DATA_TIME_ROWS) or keywords (KEYWORD_ROWS); and at most one quote
    of the file history (HISTORY_FIELD), the comment of the file's one version. The record says nothing of another
    version of the file and quotes no change: a file whose page lists a second version, or says what was changed, is
    told by "pageSays", and this note is not for it. The note holds nothing else: what a look at the picture found
    is no part of a record, and a credit never says that a picture was changed or that it was not."""
    kind, found = note['kind'], []
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes, rows = note_quotes(note), embedded_quotes(note)
        history = [quote for quote in quotes if text(quote.get('field')) == HISTORY_FIELD and 'in' not in quote]
        named = [quote.get('row') for quote in rows]
        allowed = (SOFTWARE_ROW,) + DATA_TIME_ROWS + KEYWORD_ROWS
        if len(rows) + len(history) != len(quotes):
            found.append(f'"notes" ({kind}): the words quoted are rows of the table of the file\'s embedded data on the plate\'s own page '
                         f'("field": "{EMBEDDED_FIELD}", with the row\'s name under "row") and, where the note quotes it, the comment of the '
                         f'file\'s one version ("field": "{HISTORY_FIELD}"): the note says what the file\'s data name and quotes nothing else')
        elif SOFTWARE_ROW not in named:
            found.append(f'"notes" ({kind}): no quoted row names software ("row": "{SOFTWARE_ROW}"): the note is for a file whose embedded '
                         f'data name a program, and quotes that row')
        elif any(name not in allowed for name in named):
            found.append(f'"notes" ({kind}): "row" is {next(name for name in named if name not in allowed)!r}: beside the row that names the '
                         f'software the note quotes rows that give a time ({", ".join(DATA_TIME_ROWS)}) and keywords '
                         f'({", ".join(KEYWORD_ROWS)}), and no other row')
        elif len(set(named)) != len(named):
            found.append(f'"notes" ({kind}): a row of the file\'s embedded data is quoted twice: each row once')
        elif len(history) > 1:
            found.append(f'"notes" ({kind}): one quote of the file history, the comment of the file\'s one version')
    says = record.get('pageSays') or {}
    if says.get('versions', 1) != 1 or 'turned' in says or 'changed' in says:
        found.append(f'"notes" ({kind}): the record says that its page lists another version of the file or says what was changed '
                     f'("pageSays.versions", "pageSays.turned" or "pageSays.changed"): this note is for a file whose page lists one '
                     f'version and says nothing of a change, and a file that was changed is told by what its page says was changed')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: the note says what the file\'s data name and that the '
                     f'page says nothing of a change, and never that the picture was changed, that it was not, or that it was looked at')
    return found


def part_of_work_problems(record, note, kinds):
    """A note on a year from the page, whose part of the work the page does not name (PART_OF_WORK_NOT_NAMED, answered
    on 15 December 2026). "quotes" are of the plate's own page, each with its field: the words of its date field, as
    the record quotes them under "read.date", which hold the one year the credit shows; and the page's words for the
    work, as the record quotes them under "read.work". "readings" is what each of two readers found lettered on the
    scan, in plain words. No quoted word names a volume, a part or a plate by its number (NAMES_A_PART), and beside
    the work's own title the quoted words hold no word for one and no number at all (beside_the_work()); no reading
    holds a figure, names one or says in words that a number is lettered (lettered_in_words()), and no lettering the
    record quotes as read on the plate names one: the note is for a plate of which nothing that was read names the
    part of the work. The year itself is not in doubt, so the note stands beside no note on a year; and it holds
    nothing else: no part of the work is typed into it."""
    kind, found = note['kind'], []
    beside = [other for other in NOTES_ON_A_YEAR if other in kinds]
    if beside or text(record.get('date')) == YEAR_NOT_KNOWN:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0] if beside else YEAR_NOT_KNOWN_NOTE}", which is a note on the '
                     f'year: this note says that the year is the one the page gives and that only the part of the work was not read, '
                     f'and stands beside no note on a year')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers found lettered on the scan, in plain words: two readings')
    else:
        numbered = [reading for reading in readings if re.search(r'\d', reading) or NAMES_A_PART.search(reading)]
        if numbered:
            found.append(f'"notes" ({kind}): the reading {numbered[0]!r} holds a figure or names a volume, a part or a plate by its number: '
                         f'the note is for a print that letters no number of a plate or of a part, and a number that was read on the '
                         f'print is quoted in the record as read on the plate')
        else:
            worded = next(((reading, word) for reading in readings for word in [lettered_in_words(reading)] if word), None)
            if worded:
                found.append(f'"notes" ({kind}): the reading {worded[0]!r} says in words that a number, a volume, a part or a plate is '
                             f'lettered ({worded[1]!r}): the note is for a scan on which no number of a plate or of a part was read. A '
                             f'reading says "no number" where none stands, and a number that was read is quoted in the record as read '
                             f'on the plate')
    on_the_plate = [text(entry.get('words')) for entries in (record.get('read') or {}).values() if isinstance(entries, list)
                    for entry in entries if isinstance(entry, dict) and entry.get('on') == 'plate']
    lettered_part = next((words for words in on_the_plate if NAMES_A_PART.search(words)), None)
    if lettered_part:
        found.append(f'"notes" ({kind}): the record quotes lettering of the plate that names a volume, a part or a plate by its number '
                     f'({lettered_part!r}): the print says which part of the work it is, and the note is left out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes, years, work = note_quotes(note), years_of(record.get('date')), text(record.get('work'))
        dated = [quote for quote in quotes if in_the_date_field(quote)]
        others = [quote for quote in quotes if not in_the_date_field(quote)]
        read = lambda name: [text(entry.get('words')) for entry in (record.get('read') or {}).get(name) or []
                             if isinstance(entry, dict) and text(entry.get('field')) and 'in' not in entry]
        named = next((quote['words'] for quote in quotes if NAMES_A_PART.search(quote['words'])), None)
        if named:
            found.append(f'"notes" ({kind}): the words quoted from the page name a volume, a part or a plate by its number ({named!r}): '
                         f'the note is for a page that names the work and no part of it. Where the page says of what its date is the '
                         f'date, the note is the one for a date of the volume, the edition or the whole work ("{YEAR_OF_THE_WORK}")')
        else:
            beside = next(((quote['words'], word) for quote in quotes
                           for word in [beside_the_work(quote['words'], work, dated=in_the_date_field(quote))] if word), None)
            if beside:
                found.append(f'"notes" ({kind}): beside the title of the work, the words quoted from the page hold {beside[1]!r}, a word '
                             f'for a volume, a part or a plate or a number ({beside[0]!r}): the note is for a page that names the work '
                             f'and, in words, no part of it. A page can name a part with its number before the word, in words, or some '
                             f'words on')
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"): the note says '
                         f'what that page gives and what it does not name')
        elif len(dated) != 1 or not others:
            found.append(f'"notes" ({kind}): two things are quoted from the plate\'s own page: the words of its date field ("field": '
                         f'"Date"), once, and its words for the work')
        elif text(dated[0]['words']) not in read('date'):
            found.append(f'"notes" ({kind}): the words quoted from the date field are words the record quotes under "read.date", word for '
                         f'word: the credit shows the year of that field')
        elif len(years) != 1 or years[0] not in dated[0]['words']:
            found.append(f'"notes" ({kind}): the words quoted from the date field ({dated[0]["words"]!r}) do not hold '
                         f'{text(record.get("date")) or "a year"}, the one year the record gives: the credit says that the year is the one '
                         f'the page gives')
        elif not work or not any(text(quote['words']) in read('work') and plain(work) in plain(quote['words']) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted beside the date field are the page\'s words for the work as the record quotes '
                         f'them under "read.work", with {work or "the work"!r} in them: the note quotes how the page names the work')
        elif rests_on_the_year(record) and str((record.get('evidence') or {}).get('latest')) not in dated[0]['words']:
            found.append(f'"notes" ({kind}): the ground {record.get("ground")} rests on the year {(record.get("evidence") or {}).get("latest")} '
                         f'("evidence.latest"), and the words quoted from the date field do not hold it: the credit says that the ground '
                         f'rests on the year the page gives')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else: no volume, part or plate number of the work '
                     f'is named, in a field or in a sentence')
    return found


def beside_the_work(words, work, dated=False):
    """What a page's words hold beside the title of the work, where that is a word for a volume, a part or a plate
    (A_PART_WORD) or a number: a figure, or a Roman number in capitals that is no initial of a name. The title is taken
    out first, as the record gives it, letters compared without their case, quote marks and spaces: the title of a
    work may hold a word for a plate. The words of a date field hold the year, so there no figure is looked for."""
    title = re.sub(r'\s', '', plain(work))
    left = re.sub(r"[\s'\"“”‘’]*".join(re.escape(letter) for letter in title), ' ', words.replace('æ', 'ae').replace('Æ', 'Ae'), count=1, flags=re.I) if title else words
    part = A_PART_WORD.search(left)
    if part:
        return part.group(0)
    if dated:
        return None
    figure = re.search(r'\d+', left)
    if figure:
        return figure.group(0)
    for number in CAPITAL_ROMAN.finditer(left):
        if number.group(0) and not (len(number.group(0)) == 1 and re.match(r'\.\s*[A-Z]', left[number.end():])):
            return number.group(0)
    return None


def lettered_in_words(reading):
    """The word of a reading that says in words that a number, a volume, a part or a plate is lettered on the scan
    (A_NUMBER_WORD), where the reading does not deny it ("no number", "no figure": NO_NUMBER)."""
    said = A_NUMBER_WORD.search(NO_NUMBER.sub(' ', reading))
    return said.group(0) if said else None


def legend_words(reading):
    """The words and figures of a legend as a reader read it, as two readings are compared: small letters, without the
    marks over them, the marks between the words aside, and a letter or a mark that the reader doubted (in square
    brackets) taken as it was read."""
    return re.findall(r'[^\W_]+', unmarked(plain(reading.replace('[', '').replace(']', ''))))


def ages_named(reading):
    """The words of a reading that say an adult bird, and those that say a young one (ADULT_WORDS, and the rest of
    AGE_WORDS with the pairs of AGE_PHRASES)."""
    aged = age_words(reading.replace('[', '').replace(']', ''))
    return [word for word in aged if word in ADULT_WORDS], [word for word in aged if word not in ADULT_WORDS]


def ages_not_told_problems(record, note, kinds):
    """A note on a sheet whose own legend names two birds of one kind that differ by age (AGES_NOT_TOLD, answered on
    15 December 2026). "readings" is the sheet's legend as each of two readers read it: the two give its words alike,
    marks aside, each has a word for an adult bird and a word for a young one, and neither has a word for where a
    bird or a figure stands in the picture (WHERE_IN_A_PICTURE), a word that tells one bird from the other by its
    size or its colour, or a word that points at a bird or a figure of the picture (TELLS_A_BIRD_APART): a reading is
    the legend's own words. "quotes" are words of the plate's own book (a text of its scan, "in") or
    of its own page ("field"), and of no other page. A card is a kind of bird and names no age and no sex. The note
    holds nothing else: no figure inside the picture, no place of one, and no word on which bird of the picture is
    the adult and which the young one. So the credit says that the sheet shows two birds, by its own legend an adult
    and a young one, and that which bird is which was not read for certain."""
    kind, found = note['kind'], []
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the sheet\'s legend as each of two readers read it: two readings')
    else:
        placed = next((found_word.group(0) for reading in readings for found_word in [WHERE_IN_A_PICTURE.search(reading)] if found_word), None)
        told = next((found_word.group(0) for reading in readings for found_word in [TELLS_A_BIRD_APART.search(reading)] if found_word), None)
        one = next((reading for reading in readings if not all(ages_named(reading))), None)
        if placed:
            found.append(f'"notes" ({kind}): a reading holds {placed!r}, a word for where a bird or a figure stands in the picture: the '
                         f'note has the legend\'s own words and nothing of a figure inside the picture. A legend that says where each '
                         f'bird stands says which bird is which: then the record says what the plate shows, and the note is left out')
        elif told:
            found.append(f'"notes" ({kind}): a reading holds {told!r}, which tells one bird of the picture from the other by its size or '
                         f'its colour, or points at a bird or a figure of the picture: the note has the legend\'s own words and no word '
                         f'of a reader on the picture. A legend that tells the two birds apart says which bird is which: then the '
                         f'record says what the plate shows, and the note is left out')
        elif one is not None:
            found.append(f'"notes" ({kind}): the reading {one!r} does not name two birds, an adult one and a young one: the note is for '
                         f'a sheet whose legend, as each of two readers read it, has a word for an adult bird and a word for a young one')
        elif legend_words(readings[0]) != legend_words(readings[1]):
            found.append(f'"notes" ({kind}): the two readings do not give the legend\'s words alike ({readings[0]!r} and {readings[1]!r}): '
                         f'the note is for a legend whose words two readers read alike, whatever marks stand between them')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
        of_the_page = lambda quote: bool(text(quote.get('field'))) and 'in' not in quote
        of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                          or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        if not all(of_the_page(quote) or of_the_book(quote) for quote in note_quotes(note)):
            found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"), or of a text '
                         f'of the plate\'s own book ("in": its address, a file of {item.group(1) if item else "the book"} at the '
                         f'{ARCHIVE}), and of no other page: what another page says of the two birds is not what the note rests on')
    if 'shows' in record:
        found.append(f'"notes" ({kind}): the record says what the plate shows ("shows"), and the note says that which of the sheet\'s two '
                     f'birds is which was not read for certain: one or the other')
    beside = [other for other in (AGE_FROM_PLUMAGE, SEX_FROM_PLUMAGE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says what the picture shows by its plumage: '
                     f'this note says that which bird is which was not read for certain, and stands beside no such note')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else: no figure inside the picture and no place '
                     f'of one is given, and the note does not say which bird of the picture is the adult and which the young one')
    return found


def roman_value(number):
    """A Roman number as a whole number (CCCLXXII is 372)."""
    worth, total = dict(zip('ivxlcdm', (1, 5, 10, 50, 100, 500, 1000))), 0
    letters = [worth[letter] for letter in number.lower()]
    for at, value in enumerate(letters):
        total += -value if at + 1 < len(letters) and letters[at + 1] > value else value
    return total


def plates_named(words):
    """The numbers of the plates that words name ("plate 269", "Plates 268 and 471", "PLATE CCCLXXII."), as whole numbers."""
    return [int(number) if number.isdigit() else roman_value(number)
            for named in PLATES_NAMED.finditer(words) for number in re.findall(r'[^\W_]+', named.group(1))
            if number.isdigit() or re.fullmatch(ROMAN_NUMBER, number, re.I)]


def clauses(words):
    """The clauses of a record's words: what stands between two semicolons, or between a full stop and the capital
    letter of the next sentence."""
    return [clause.strip() for clause in re.split(r';|\.\s+(?=[A-Z])', words)]


def cropped_clauses(words):
    """The clauses of a record's words that speak of cropped margins: those that have a word of CROPPED."""
    return [clause for clause in clauses(words) if CROPPED.search(clause)]


def numbers_named(clause):
    """The numbers a clause holds once its volumes are taken out ("vols. 6 & 7" are no plates): the plates it names
    ("plates 268 and 471"), every other figure ("several plates (372, 380)", "nos. 372 and 380") and every other
    Roman number in capitals of two letters or more, as whole numbers."""
    left = VOLUMES_NAMED.sub(' ', clause)
    named = plates_named(left)
    left = PLATES_NAMED.sub(' ', left)
    return (named + [int(number) for number in re.findall(r'\d+', left)]
            + [roman_value(number.group(0)) for number in CAPITAL_ROMAN.finditer(left) if len(number.group(0)) > 1])


def cropped_plates_named(words):
    """The numbers that a record's words give for the plates with cropped margins: every number of a clause that
    speaks of cropped margins, and every number of the clause after it, which can say which they are ("Several plates
    have closely cropped margins. These are plates 372 and 380")."""
    parts = clauses(words)
    return [number for at, clause in enumerate(parts) if CROPPED.search(clause)
            for said in [clause] + [later for later in parts[at + 1:at + 2] if not CROPPED.search(later)]
            for number in numbers_named(said)]


def cropped_said(note):
    """What the record says of cropped margins, in its own words: the clauses of the quoted words that speak of them."""
    return '; '.join(clause.rstrip('.') for quote in note_quotes(note) for clause in cropped_clauses(quote['words']))


def margins_cropped_problems(record, note, kinds):
    """A note on a library's record of the book that says some of its plates have cropped margins, and not which
    (VOLUME_MARGINS_CROPPED, answered on 15 December 2026), for a leaf of a book. "quotes" are of the record of the
    book, which is the leaf's own page, each with its field; among them are words that speak of cropped margins. No
    clause of them that speaks of cropped margins holds a number but a volume's, and the clause after it names no
    plate by its number (cropped_plates_named()): a record that names the cropped plates says which, and where the
    plate's own number (as the record of the plate quotes it, from the print or from its book) is among them, that is
    another fact than this note's. Each such clause says that it is some of the plates (SOME_PLATES) and not all of
    them (ALL_PLATES): a record that says it of every plate says it of this one. The note holds nothing else: it does not say that
    this plate is cropped, or that it is not. The credit gives the record's own words on the margins and says that
    the record does not say which plates, so that whether this plate is one of them is not known."""
    kind, found = note['kind'], []
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose record there, the library\'s record of '
                     f'the scanned copy, speaks of the margins of its plates; a file of {COMMONS} has no such record')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        own = sorted({number for entries in (record.get('read') or {}).values() if isinstance(entries, list)
                      for entry in entries if isinstance(entry, dict) for number in plates_named(text(entry.get('words')))})
        named = sorted({number for quote in quotes for number in cropped_plates_named(quote['words'])})
        not_some = next((clause for quote in quotes for clause in cropped_clauses(quote['words'])
                         if ALL_PLATES.search(clause) or not SOME_PLATES.search(clause)), None)
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the record of the plate\'s own book, each with its field ("field"), '
                         f'and of no other page: the note says what the library\'s record of the scanned copy says')
        elif not any(CROPPED.search(quote['words']) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the record of the book speak of cropped margins: the note quotes the '
                         f'words in which the record says that some of its plates are cropped')
        elif any(number in own for number in named):
            mine = next(number for number in named if number in own)
            found.append(f'"notes" ({kind}): the words quoted name plate {mine} among the plates with cropped margins, and {mine} is the '
                         f'plate\'s own number, as the record quotes it: then the library\'s record says that this plate is cropped, '
                         f'which is another fact than this note\'s and which no sentence of the pack says')
        elif named:
            found.append(f'"notes" ({kind}): the words quoted name the plates with cropped margins by their numbers '
                         f'({", ".join(str(number) for number in named)}): the note is for a record that says that some plates are '
                         f'cropped and not which. Where the record names them, it says whether this plate is one of them')
        elif not_some:
            found.append(f'"notes" ({kind}): the words quoted do not say that it is some of the plates whose margins are cropped '
                         f'({not_some!r}): the note is for a record that says that some plates are cropped and not which. A record '
                         f'that says it of all its plates says it of this one, which is another fact than this note\'s and which '
                         f'no sentence of the pack says')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: the note does not say that this plate is cropped, or '
                     f'that it is not')
    return found


def lettered_not_named_problems(record, note, kinds):
    """A note on a maker whom the print letters and the credit does not name (MAKER_LETTERED_NOT_NAMED, answered on 14
    December 2026).

    "readings" is the print's line as each of two readings gives it: the two are alike, and the line holds one of the
    print's words for who made it (LETTERED_MAKER) and a name. "did" is what that word says the lettered one did
    (CRAFT_DID). "quotes" are the page's words for the one the credit names, words that the record quotes for its
    artist ("read.artist", with their field). That no fetched page names the lettered one is what the kind says: the
    import reads no page, and the check of the fetched files looks for the name on the plate's own fetched page.

    The note is allowed only where the plate's ground does not rest on who made it or on when they died, and where
    the credit does not name the lettered one. It stands beside the note MAKER_UNSURE only where that note's readings
    hold a word for who made the plate that this line does not have: the line that was not read for certain is then
    another line of the print."""
    kind, found = note['kind'], []
    readings, did, names = note.get('readings'), note.get('did'), drew(record)
    crafts = lambda words: set(LETTERED_MAKER.findall(plain(words)))
    line = None
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s line on that maker as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings differ ({readings[0]!r} and {readings[1]!r}): the note is for a line that two '
                     f'readers read alike; a line that was not read for certain has the note "{MAKER_UNSURE}", and no name from it is given')
    elif not crafts(readings[0]):
        found.append(f'"notes" ({kind}): {text(readings[0])!r} holds none of the print\'s words for who made it (del., pinx., lith., sc., '
                     f'fec.): the note is for a line of the print that says who made the plate')
    elif not [word for word in re.findall(r'[^\W\d_]+', plain(readings[0])) if word not in LETTERED_CRAFT + LETTERED_CRAFT_SHORT]:
        found.append(f'"notes" ({kind}): {text(readings[0])!r} holds no name: the note is for a maker whom the print letters by name')
    else:
        line = text(readings[0])
    if line is None:
        if did not in MAKER_ROLES:
            found.append(f'"notes" ({kind}): "did", what the line\'s word says the lettered one did ({", ".join(sorted(set(CRAFT_DID.values())))})')
    else:
        said = sorted({CRAFT_DID[word] for word in crafts(line)})
        if did not in said:
            found.append(f'"notes" ({kind}): "did", what the line\'s word says the lettered one did: {" or ".join(said)}, by {line!r}')
        if names and any(unmarked(plain(name.strip().split(' ')[-1])) in unmarked(plain(line)) for name in names):
            found.append(f'"notes" ({kind}): the credit names {text(record.get("artist"))}, whom the line {line!r} letters: the note is for a '
                         f'maker whom the credit does not name, and is left out')
    # Whom the credit names: the page's words, as the record quotes them for its artist.
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    of_the_record = [(text(entry.get('field')), text(entry.get('words'))) for entry in (record.get('read') or {}).get('artist') or []
                     if isinstance(entry, dict) and 'field' in entry]
    if names is None:
        found.append(f'"notes" ({kind}): the credit names nobody: the note is for a plate whose credit names the one its page gives')
    elif quotes and any('in' in quote or (text(quote.get('field')), text(quote['words'])) not in of_the_record for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are not words the record quotes of the plate\'s own page for its artist '
                     f'("read.artist", with their field): the note quotes whom the credit names as the record does')
    elif quotes and not all(any(unmarked(plain(name.strip().split(' ')[-1])) in unmarked(plain(quote['words'])) for quote in quotes) for name in names):
        found.append(f'"notes" ({kind}): the words quoted do not hold {text(record.get("artist"))}, whom the credit names')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the ground "{record["ground"]}" rests on who made the plate and on when they died, and counts '
                     f'everyone the print letters as its maker: a plate that letters a maker whom no page names does not stand on it. The '
                     f'note is for a plate on another ground ({", ".join(ground for ground in GROUNDS if ground not in GROUNDS_ON_THE_MAKERS)}) or under a licence alone')
    unsure = note_of(record, MAKER_UNSURE)
    if unsure is not None and line is not None:
        pieces = [piece for reading in unsure.get('readings') or [] if isinstance(reading, list) for piece in reading if isinstance(piece, str)]
        others = {word for piece in pieces for word in re.findall(r'[^\W\d_]+', plain(piece)) if LETTERED_MAKER.fullmatch(word) or word in LETTERED_CRAFT_SHORT} - crafts(line)
        if not others:
            found.append(f'"notes" ({kind}): the record also has the note "{MAKER_UNSURE}", whose readings hold no word for who made the '
                         f'plate but this line\'s: one line of a print is read for certain or it is not. The two notes stand together only '
                         f'where the line that was not read for certain is another line (the one of who drew the plate beside the one of who engraved it)')
    beside = [other for other in (MAKER_LINE_UNREAD, MAKER_NOT_LETTERED) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says that no line of a maker was read on '
                     f'the print: this note is for a line that two readers read alike')
    if set(note) - {'kind', 'readings', 'did', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "did" and "quotes", and nothing else')
    return found


def readings_of_the_print(record):
    """Every reading of the print's lettering that a record holds: the words it quotes as read on the plate ("on":
    "plate", under "read") and the readings of its notes, piece by piece."""
    def pieces(value):
        return [piece for part in value for piece in pieces(part)] if isinstance(value, list) else [value] if text(value) else []
    read = [text(entry.get('words')) for entries in (record.get('read') or {}).values() if isinstance(entries, list)
            for entry in entries if isinstance(entry, dict) and entry.get('on') == 'plate' and text(entry.get('words'))]
    return read + [piece for note in notes_of(record) for piece in pieces(note.get('readings'))]


def holds_the_words(words, some):
    """Whether words hold some others, by their letters and their figures alone, piece for piece: "the year of v.2"
    holds "v. 2", and "1897" does not hold "7"."""
    pieces = lambda said: re.findall(r'[^\W\d_]+|\d+', said.lower())
    held, wanted = pieces(text(words)), pieces(text(some))
    return bool(wanted) and any(held[at:at + len(wanted)] == wanted for at in range(len(held) - len(wanted) + 1))


def year_plate_or_volume_problems(record, note, kinds):
    """A note on a year of which the page does not say whether it is the plate's or its volume's (YEAR_PLATE_OR_VOLUME,
    answered on 15 December 2026). The note has the page's word for the volume ("volume") and words of the plate's own
    page ("quotes", each with its field): of its date field, which hold every year of the record's date, and of
    another field, which hold the volume's word. So the credit says that the date is the one its page gives, that the
    page does not say whether it is the plate's own year or its volume's, and that the print letters none. It is
    refused on a ground that rests on the year, beside another note on a year (NOTES_ON_A_YEAR), where a reading of
    the print that the record holds has a year, and where the words that name the volume give it the year or the
    words of the date field hold the volume's word: those say of what the year is the year."""
    kind, found = note['kind'], []
    volume, years = text(note.get('volume')), years_of(record.get('date'))
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    dated = [quote for quote in quotes if in_the_date_field(quote)]
    elsewhere = [quote for quote in quotes if not in_the_date_field(quote)]
    named = [quote for quote in elsewhere if volume and plain(volume) in plain(quote['words'])]
    other = [other for other in NOTES_ON_A_YEAR if other != kind and other in kinds]
    if other or text(record.get('date')) == YEAR_NOT_KNOWN:
        found.append(f'"notes" ({kind}): the record also says of its year what the note "{other[0] if other else YEAR_NOT_KNOWN_NOTE}" says, and this '
                     f'note says that the page gives one year and does not say whether it is the plate\'s or its volume\'s: one or the other')
    elif not volume:
        found.append(f'"notes" ({kind}): "volume", the page\'s own word for the volume the plate is in')
    elif YEAR_IN_FIGURES.search(volume):
        found.append(f'"notes" ({kind}): "volume" is {note["volume"]!r}, which holds a year: it is the page\'s word for the volume, and a '
                     f'volume that the page names with its year is what the note "{YEAR_OF_THE_WORK}" is for')
    elif unquoted:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"): the note says what '
                     f'that page gives and what it does not say')
    elif not years or not any(all(year in quote['words'] for year in years) for quote in dated):
        found.append(f'"notes" ({kind}): no words quoted from the date field of the plate\'s own page hold {text(record.get("date")) or "a year"}, '
                     f'the date the record gives: the credit shows the year of that field')
    elif not named:
        found.append(f'"notes" ({kind}): no words quoted from another field of the plate\'s own page than its date field hold {volume!r}, the '
                     f'page\'s word for the volume: the note quotes the words in which the page names the work and its volume')
    elif any(year in quote['words'] for quote in named for year in years):
        said = next(quote['words'] for quote in named if any(year in quote['words'] for year in years))
        found.append(f'"notes" ({kind}): the words that name the volume hold the year the credit shows ({said!r}): the page says of what '
                     f'the year is the year, and the note for that is "{YEAR_OF_THE_WORK}"')
    elif any(holds_the_words(quote['words'], volume) for quote in dated):
        said = next(quote['words'] for quote in dated if holds_the_words(quote['words'], volume))
        found.append(f'"notes" ({kind}): the words quoted from the date field hold the page\'s word for the volume ({said!r}): the page '
                     f'says of what the year is the year, and the note for that is "{YEAR_OF_THE_WORK}"')
    readings = readings_of_the_print(record)
    lettered_years = [reading for reading in readings if YEAR_IN_FIGURES.search(reading)]
    if lettered_years:
        found.append(f'"notes" ({kind}): a reading of the print that the record holds has a year ({lettered_years[0]!r}): the note is for a '
                     f'print that letters no year, and a year read on the plate is quoted under "read.date"')
    elif not readings:
        found.append(f'"notes" ({kind}): the record holds no reading of the print\'s lettering (nothing quoted as read on the plate, no '
                     f'reading in a note): that the print letters no year rests on what was read of its lettering')
    if rests_on_the_year(record):
        found.append(f'"ground": the ground {record.get("ground")} rests on the year of the plate, and the note says that the page does not '
                     f'say whether its year is the plate\'s or its volume\'s: such a plate stands on a ground that does not rest on the '
                     f'year ({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or on a licence alone')
    if set(note) - {'kind', 'volume', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "volume" and "quotes", and nothing else: no sentence on when the plate was printed is '
                     f'typed into a note')
    return found


# The kinds of note whose "name" is a name of the bird that the note ties to the card's bird: the name the print letters
# for it, or the name its book or its page gives it (answered on 16 December 2026). The rule for one numbered figure of
# a sheet of several takes the name of another note of the record only where that note's kind stands here. A kind
# whose "name" is a person's (MAKER_YEARS_BY_NAME) or a word of a signature (MAKER_BY_SIGNATURE) does not stand here: a
# maker's name neither makes a legend's line name the card's bird nor makes the line of another figure one that
# letters the card's bird. A kind that comes later stands here only where its own rule says that "name" is such a name.
NAMES_TIED_TO_THE_BIRD = NAME_TIES + NAME_TIES_BY_ANOTHER_PAGE + (
    NAME_TIE_OLDER, NAME_TIE_BOOK_OTHER_FILE, NAME_TIE_OTHER_BOOK, NAME_TIE_BOOK_LIST, NAME_TIE_INFERRED,
    NAME_TIE_OTHER_FILE_CATEGORY, NAME_TIE_CATALOGUE)


def figure_of_several_problems(record, note, kinds):
    """A note on one numbered figure of a sheet of several (ONE_FIGURE_OF_SEVERAL, answered on 15 December 2026). The
    note has the picture's figure number ("figure"); the sheet's legend as each of two readers read it, line by line
    ("readings": two lists, alike), each line beginning with its figure's printed number; and words of the plate's own
    page ("quotes", each with its field) that name the card's bird among the birds of the sheet. The line of the
    picture's figure is what the record quotes as read on the plate, and names the card's bird: by a name of the card,
    by the name the plate prints, or by the name another note of the record ties to it, which is the "name" of a note
    whose kind ties a name to the card's bird (NAMES_TIED_TO_THE_BIRD) and of no other note. The lines of the other
    figures carry other names; a figure whose name either reader doubts stands by its number alone. The lines are
    numbered from 1 on, each number once and none left out, so that their count is the count of the sheet's figures
    (that the legend has no more lines than the note gives is for whoever writes the record). So the credit says
    which figure of how many the picture is, that the others are lettered with other names, and that it was not read
    which of them are races of the card's bird and which are of another kind.

    The second form (answered on 17 December 2026) is told by "legend": what the plate's legend calls the picture's
    figure, which is the words of the legend's line for the figure's number after that number, as both readings give
    them. The lines of that form may carry the full stop that the print sets after each number. Everything else is
    held as in the first form: the number as two readings give it alike, the line of that number as the record quotes
    it from the plate, and a name in that line that is the card's, the one the plate prints or the one a note of the
    record ties to the card's bird. The credit is then given the legend's words as well, and its sentence says how
    many figures the plate shows, by which printed number the card's bird is the one that was cut, and what the
    legend calls it: nothing of the other figures."""
    kind, found = note['kind'], []
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    figure, readings = text(note.get('figure')), note.get('readings')
    # the second form: what the legend calls the figure, and lines that may carry the print's point after the number
    second_form = 'legend' in note
    line_of = LEGEND_LINE_WITH_ITS_POINT if second_form else LEGEND_LINE
    if not re.fullmatch(r'\d{1,3}', figure):
        found.append(f'"notes" ({kind}): "figure", the printed number of the figure the picture shows, in figures')
    if not (isinstance(readings, list) and len(readings) == 2
            and all(isinstance(reading, list) and reading and all(text(line) for line in reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the sheet\'s legend as each of two readers read it, line by line: two lists, each line '
                     f'beginning with its figure\'s printed number')
    elif not found:
        lines = [[text(line) for line in reading] for reading in readings]
        every = lines[0] + [line for line in lines[1] if line not in lines[0]]
        unnumbered = [line for line in every if not line_of.fullmatch(line)]
        doubted = [line for line in every if DOUBT_MARK.search(line)]
        alone = [line for line in every if line not in lines[0] or line not in lines[1]]
        numbers = [line_of.fullmatch(line).group(1) for line in lines[0] if line_of.fullmatch(line)]
        own = [line for line in lines[0] if line_of.fullmatch(line) and line_of.fullmatch(line).group(1) == figure]
        on_the_plate = [text(entry.get('words')) for entries in (record.get('read') or {}).values() if isinstance(entries, list)
                        for entry in entries if isinstance(entry, dict) and entry.get('on') == 'plate']
        # The names by which the legend's line can name the card's bird: the card's own, the one the plate prints, and
        # the name that another note of the record ties to the card's bird. That is the "name" of a note whose kind
        # ties a name to the card's bird, and of no other note: a maker's name is no such name.
        names = [name for name in [scientific, bird, text(record.get('printedName'))]
                 + [text(other.get('name')) for other in notes_of(record)
                    if other is not note and other.get('kind') in NAMES_TIED_TO_THE_BIRD] if name]
        named = lambda line: [name for name in names if lettered(name) in lettered(line)]
        if unnumbered:
            found.append(f'"notes" ({kind}): the line {unnumbered[0]!r} does not begin with a figure\'s printed number: the note is for a '
                         f'sheet whose figures the print numbers, and gives the legend\'s line for each number')
        elif doubted:
            found.append(f'"notes" ({kind}): the line {doubted[0]!r} marks what its reader was not sure of: a name of which either reading '
                         f'doubts a letter is not given, in a note either; such a figure stands by its number alone')
        elif alone:
            found.append(f'"notes" ({kind}): the line {alone[0]!r} stands in one reading alone: the note gives what both readings give letter '
                         f'for letter, and a name that one reading alone gives is not given')
        elif lines[0] != lines[1]:
            found.append(f'"notes" ({kind}): the two readings give the legend\'s lines in another order: the note is for a legend that two '
                         f'readers read alike, line by line')
        elif len(set(numbers)) != len(numbers):
            found.append(f'"notes" ({kind}): two lines of the legend begin with the same number: each figure has one line, by its printed number')
        elif len(numbers) < 2:
            found.append(f'"notes" ({kind}): the readings give the legend\'s line for one figure: the note is for a sheet of several '
                         f'figures, and gives each figure\'s number')
        elif not own or not A_WORD.search(line_of.fullmatch(own[0]).group(2) or ''):
            found.append(f'"notes" ({kind}): the readings have no line for figure {figure} with a name: the note holds the picture\'s figure '
                         f'number and the legend\'s line for it, as both readings give it')
        elif sorted(int(number) for number in numbers) != list(range(1, len(numbers) + 1)):
            found.append(f'"notes" ({kind}): the legend\'s lines are numbered {", ".join(numbers)}: the note gives the line of every figure of '
                         f'the sheet, numbered from 1 on with none left out, because the credit says of how many figures the picture is one')
        elif not any(lettered(own[0]) in lettered(words) or lettered(words) in lettered(own[0]) for words in on_the_plate if words):
            found.append(f'"notes" ({kind}): the record quotes no lettering of the plate ("on": "plate") that is the legend\'s line for figure '
                         f'{figure} ({own[0]!r}): the note rests on the lettering the record quotes as read on the plate')
        elif not named(own[0]):
            found.append(f'"notes" ({kind}): the legend\'s line for figure {figure} ({own[0]!r}) holds neither a name of the card '
                         f'({scientific} or {bird}) nor a name that the plate prints or a note of the record ties to the card\'s bird')
        else:
            also = [line for line in lines[0] if line != own[0] and named(line)]
            lettered_others = [line for line in lines[0] if line != own[0] and A_WORD.search(line_of.fullmatch(line).group(2) or '')]
            if also:
                found.append(f'"notes" ({kind}): the line {also[0]!r} letters another figure with the name that ties the picture\'s figure '
                             f'to the card\'s bird ({named(also[0])[0]}): the note says that the other figures are lettered with other names')
            elif not lettered_others:
                found.append(f'"notes" ({kind}): no line of another figure has a name that both readings give: the note says that the other '
                             f'figures are lettered with other names, and gives those that were read alike')
            elif second_form and text(note.get('legend')) != text(line_of.fullmatch(own[0]).group(2)):
                found.append(f'"notes" ({kind}): "legend", what the plate\'s legend calls the picture\'s figure, is the words of the '
                             f'legend\'s line for figure {figure} after its number ({text(line_of.fullmatch(own[0]).group(2))!r}), as both '
                             f'readings give them, and not {text(note.get("legend"))!r}: a line whose number is not the figure\'s says '
                             f'nothing of the picture')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if unquoted:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"), and of no other '
                     f'page: the note quotes the words in which that page names the birds of the sheet')
    elif not any(own_name and lettered(own_name) in lettered(quote['words']) for quote in quotes for own_name in (scientific, bird)):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own page name the card\'s bird ({scientific} or {bird}): the '
                     f'note quotes the words in which the page names the birds of the sheet, the card\'s among them')
    holds = '"figure", "legend", "readings" and "quotes"' if second_form else '"figure", "readings" and "quotes"'
    if set(note) - {'kind', 'figure', 'readings', 'quotes'} - ({'legend'} if second_form else set()):
        found.append(f'"notes" ({kind}): the kind, {holds}, and nothing else: no sentence on which bird another '
                     f'figure is, or is not, is typed into a note')
    return found


def author_not_credited_problems(record, note, kinds):
    """A note on what the page says of the one its author field names, where the credit names nobody
    (AUTHOR_NOT_CREDITED, answered on 15 December 2026).

    "author" is the name the author field of the plate's own page gives, and "called" the page's words for what
    that one is. "quotes" are words of the plate's own page, each with its field: one is of the author field
    (NAMES_THE_AUTHOR), holds every word of "author" and is a quote the record has for its artist ("read.artist",
    with that field); one is, whole, the words of "called". "where" says where on the print its small line stands,
    "line" what both readings take that line for (SMALL_LINES), and "readings" what each of two readers made of it,
    in plain words: small letters throughout, none of the marks in which a reader gives letters, no word of the
    author's name, and each with the words of "line", so that the note gives of the line only what both readings
    give alike.

    The note is for a record whose credit says "artist not named" and whose ground does not rest on who made the
    plate or on when they died. It says nothing of what the named one did for this plate: the kind is for a page
    that does not say so, and where a page says it the credit names that one and another kind says the rest."""
    kind, found = note['kind'], []
    author, called = text(note.get('author')), text(note.get('called'))
    if text(record.get('artist')) != ARTIST_NOT_NAMED:
        found.append(f'"notes" ({kind}): the credit names {text(record.get("artist")) or "nobody in words of its own"}: the note is for a credit '
                     f'that says "{ARTIST_NOT_NAMED}"; a credit that names the one its page names says what is not known of them in another '
                     f'kind ("{MAKER_NOT_LETTERED}", "{MAKER_LINE_UNREAD}", "{MAKER_UNSURE}")')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the ground "{record["ground"]}" rests on who made the plate and on when they died, and the note '
                     f'says that who drew the bird is not known: such a plate stands on another ground '
                     f'({", ".join(ground for ground in GROUNDS if ground not in GROUNDS_ON_THE_MAKERS)}) or under a licence alone')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    words_of = lambda words: re.findall(r'[^\W\d_]+', unmarked(plain(words)))
    # the words of a name that are names: those it writes with a capital, of three letters or more
    names_in = lambda name: [unmarked(plain(word)) for word in re.findall(r'[^\W\d_]+', name) if word[0].isupper() and len(word) > 2]
    if quotes and any('in' in quote or not text(quote.get('field')) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"), and of no other '
                     f'page: the note says what that page says of the one its author field names')
        quotes = []
    of_the_record = [(text(entry.get('field')), text(entry.get('words'))) for entry in (record.get('read') or {}).get('artist') or []
                     if isinstance(entry, dict) and 'field' in entry]
    of_the_field = [quote for quote in quotes if NAMES_THE_AUTHOR.fullmatch(text(quote.get('field')))]
    if not author:
        found.append(f'"notes" ({kind}): "author", the name the author field of the plate\'s own page gives')
    elif quotes and not any(set(words_of(author)) <= set(words_of(quote['words'])) for quote in of_the_field):
        found.append(f'"notes" ({kind}): no words quoted from the author field of the plate\'s own page ("field": "Author", or "creator" in '
                     f'the record of a book) hold {author!r}: the note gives the name that field gives, as the fetched page has it')
    elif quotes and not any(set(words_of(author)) <= set(words_of(quote['words'])) and (text(quote.get('field')), text(quote['words'])) in of_the_record
                            for quote in of_the_field):
        found.append(f'"notes" ({kind}): the words quoted for {author!r} are not words the record quotes of the plate\'s own page for its '
                     f'artist ("read.artist", with their field): the note quotes the author field as the record does')
    if not called:
        found.append(f'"notes" ({kind}): "called", the page\'s words for what the one its author field names is, as the page has them')
    elif quotes and not any(''.join(called.split()) == ''.join(quote['words'].split()) for quote in quotes):
        found.append(f'"notes" ({kind}): no quote is, whole, the words {called!r}: what the page calls the one it names is given in the '
                     f'page\'s own words, letter for letter, and the note quotes them')
    elif OF_ONE_PLATE.search(called):
        found.append(f'"notes" ({kind}): {called!r} holds {OF_ONE_PLATE.search(called).group(0)!r}, a word that says what somebody did for one '
                     f'plate: the kind is for a page that says what the named one is and does not say what they did for this plate; where '
                     f'the page says that they drew, engraved, lithographed or printed it, the credit names them')
    elif any(word in unmarked(plain(called)) for word in names_in(author)):
        found.append(f'"notes" ({kind}): {called!r} holds a word of the name {author!r}: "called" is what the page says that one is, '
                     f'without the name')
    said = [name for name in ('did', 'role') if name in note]
    if said:
        found.append(f'"notes" ({kind}): "{said[0]}" says what the named one did for this plate, and the kind is for a page that does not '
                     f'say so: the note never says that the one the page names drew, engraved, lithographed or printed this plate')
    where, line, readings = text(note.get('where')), note.get('line'), note.get('readings')
    if not where:
        found.append(f'"notes" ({kind}): "where", where on the print its small line stands, in plain words')
    elif not PART_OF_A_BIRD.fullmatch(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the print in at most twelve plain words, small letters, '
                     f'with no full stop, figure or bracket')
    if line not in SMALL_LINES:
        found.append(f'"notes" ({kind}): "line", what both readings take the print\'s small line for, one of: {", ".join(SMALL_LINES)}')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers made of the print\'s small line, in plain words: two readings')
    else:
        lettered_in = [reading for reading in readings
                       if reading != reading.lower() or GIVES_LETTERS.search(reading)
                       or any(word in unmarked(plain(reading)) for word in names_in(author))]
        if lettered_in:
            found.append(f'"notes" ({kind}): {lettered_in[0]!r} has a capital letter, a mark in which a reader gives letters of the print '
                         f'(a quotation mark, a square bracket) or a word of the name {author!r}: a reading says in plain words, small '
                         f'letters throughout, what the reader made of the line, and a letter that the two readings do not give alike is '
                         f'given nowhere, in a note either')
        elif line in SMALL_LINES and not all(plain(line) in plain(reading) for reading in readings):
            found.append(f'"notes" ({kind}): the two readings do not both take the line for the {line} '
                         f'({next(reading for reading in readings if plain(line) not in plain(reading))!r} does not say so): the note gives '
                         f'of the print\'s small line what both readings give alike, and nothing that one alone gives')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                     f'so the print letters its maker: the credit names that one, and the note is left out')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_LETTERED_NOT_NAMED) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which is for a credit that names the one its page '
                     f'gives: this note is for a credit that names nobody')
    if set(note) - {'kind', 'author', 'called', 'where', 'line', 'readings', 'quotes', 'did', 'role'}:
        found.append(f'"notes" ({kind}): the kind, "author", "called", "where", "line", "readings" and "quotes", and nothing else')
    return found


# Words of a page that give the figures of a sheet in an order ("left to right", "upper and lower") and no place for
# each bird: two words for a place with nothing between them but a small word.
ORDER_OF_FIGURES = re.compile(r'\b(?:%s)\b[\s,/–-]*(?:to|and|or|then)?[\s,/–-]*\b(?:%s)\b' % ('|'.join(FIGURES), '|'.join(FIGURES)))


def places_at(words, names):
    """Where quoted words set the bird of one of `names`: for each place a name stands at in the words, the word for a
    place (FIGURES) that stands nearest to it, before it or after it; None where two different words stand equally
    near. Nothing where the words hold no such name or no such word."""
    low = plain(words)
    places = [(found.start(), found.end(), found.group(0)) for found in re.finditer(r'\b(?:%s)\b' % '|'.join(FIGURES), low)]
    out = []
    for name in names:
        for at in re.finditer(re.escape(plain(name)), low):
            near = sorted((max(start - at.end(), at.start() - end, 0), word) for start, end, word in places)
            if near:
                out.append(None if len(near) > 1 and near[0][0] == near[1][0] and near[0][1] != near[1][1] else near[0][1])
    return out


def place_rank(place):
    """Where a place of a figure stands in the order of a sheet's figures: its rank from the top down and its rank from
    left to right, as a pair. A place is one word of FIGURE_ROWS, one of FIGURE_COLUMNS, or one of the first and one
    of the second ("middle left"); a place that names no height stands at the middle height, and one that names no
    side in the middle. None for anything else."""
    words = text(place).split(' ')
    if len(words) == 1 and words[0] in FIGURE_ROWS:
        return (FIGURE_ROWS.index(words[0]), 1)
    if len(words) == 1 and words[0] in FIGURE_COLUMNS:
        return (1, FIGURE_COLUMNS.index(words[0]))
    if len(words) == 2 and words[0] in FIGURE_ROWS and words[1] in FIGURE_COLUMNS:
        return (FIGURE_ROWS.index(words[0]), FIGURE_COLUMNS.index(words[1]))
    return None


def names_against_figures(lines, names, birds, stands):
    """Where the names of one line of a print and the figures they stand for do not go the same way. `lines` is how
    many names each line of the print letters, `names` the names in their order (line by line, from left to right in
    a line), `birds` how many figures each name stands for, and `stands` the places of the figures as each of two
    readers gives them, in the order of the figures. The names of one line stand side by side, from left to right;
    so the figures they stand for go from left to right as well, each figure of a name further left than every
    figure of the name after it on the line. The first two neighbouring names of a line for which that is not so, by
    either reader, with the places of their figures; None where every line's figures go as its names do."""
    for each in stands:
        at, groups = 0, []
        for birds_of_name in birds:
            groups.append(each[at:at + birds_of_name])
            at += birds_of_name
        first = 0
        for count in lines:
            for left in range(first, first + count - 1):
                if max(place_rank(place)[1] for place in groups[left]) >= min(place_rank(place)[1] for place in groups[left + 1]):
                    return names[left], names[left + 1], ', '.join(groups[left]), ', '.join(groups[left + 1])
            first += count
    return None


def figure_by_names_problems(record, note, kinds):
    """A note on which figure of a sheet is the card's bird, by the order of the names and of the figures (the form
    "by": "names" of WHICH_FIGURE, answered on 16 December 2026), for a leaf of a book whose sheet letters more than
    two names, or shows more figures than it letters names; the record names the sheet's other kinds ("also").

    "readings" are the names the print letters for its birds, as each of two readers read them: for each reader a
    list of the print's lines, each line a list of the names it letters, from left to right. The two are alike,
    letter for letter; a mark in square brackets is one that a reader was not sure of and is not compared
    (DOUBTED_MARK), and a letter or a figure in square brackets is refused (DOUBTED_LETTER). No name holds a figure
    number. One of the names holds what the record quotes as read on the plate for the card's name ("read.name",
    "on": "plate"), and each of the others holds what it quotes there for another bird of the sheet ("read.also"):
    the sheet letters one name for the card's bird and one for each other kind the record names ("also").

    "places" are where the figures of the sheet stand, as each of the two readers gives it: for each reader a list
    of places (place_rank), in the order of the figures, from the top down and from left to right at one height.
    The names stand for the figures in that order: a name stands for one figure, and a name that letters a male
    and a female for two. So the card's name gives the place of the card's figure, which both readers give alike,
    and "figure" is that place. The choice rests on the order of the names and of the figures alone. So the two
    orders have to agree where they can be held to each other (since 17 December 2026): the names of one line stand
    side by side, and the figures they stand for go from left to right as the names do, by each reader's places
    (names_against_figures). Where they do not, the order gives two answers, and the note is refused.

    "quotes" are words of a text of the plate's own book, each with the address of that text ("in") and with what
    it is of: the book's account of the card's bird or of another bird of the sheet ("account": "card" or
    "other"), the volume's list of its plates ("list": true) or the leaf's own text ("leaf": true). The note
    quotes both accounts, so that the figures can be held to them.

    The credit is given the figure, how many birds the sheet shows (the places) and of how many kinds (the names).
    Its sentence says that the figure is taken for the card's bird by the order of the names and of the figures
    alone, and never that it is. A sentence typed into the note is refused, as in every kind."""
    kind, found = note['kind'], []
    figure, readings, places = text(note.get('figure')), note.get('readings'), note.get('places')
    also = record.get('also')
    others = [text(other) for other in also if text(other)] if isinstance(also, list) else []
    if not others:
        found.append(f'"notes" ({kind}): the record names no other bird on the sheet ("also"): the note is for a sheet that shows '
                     f'birds of more than one kind, and a sheet that shows one kind alone, as its record tells it, has no such note')
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): by the order of the names the note is for a leaf of a book, whose accounts it quotes; '
                     f'a file of {COMMONS} whose own page says which figure is which has the note with "by": "page"')
    sure = lambda words: re.sub(r'\s+', ' ', DOUBTED_MARK.sub('', words)).strip()
    names = None
    if not (isinstance(readings, list) and len(readings) == 2
            and all(isinstance(reading, list) and reading
                    and all(isinstance(line, list) and line and all(text(name) for name in line) for line in reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the names the print letters for its birds as each of two readers read them: two '
                     f'lists of lines, each line a list of the names it letters, from left to right')
    else:
        doubted = [name for reading in readings for line in reading for name in line if DOUBTED_LETTER.search(name)]
        flat = [[sure(name) for line in reading for name in line] for reading in readings]
        if doubted:
            found.append(f'"notes" ({kind}): {doubted[0]!r} holds a letter or a figure in square brackets, one that a reader was not sure '
                         f'of: a name or a letter that was not read alike by both is given nowhere, in a note either; only a mark that '
                         f'is no letter stands in square brackets')
        elif ([len(line) for line in readings[0]] != [len(line) for line in readings[1]]
              or [lettered(name) for name in flat[0]] != [lettered(name) for name in flat[1]]):
            found.append(f'"notes" ({kind}): the two readings of the print\'s names differ ({readings[0]!r} and {readings[1]!r}): the note '
                         f'holds the names as two readers read them alike, letter for letter (a mark in square brackets is one that a '
                         f'reader was not sure of, and is not compared)')
        else:
            names = flat[0]
    stands = None
    if not (isinstance(places, list) and len(places) == 2
            and all(isinstance(each, list) and each and all(text(place) for place in each) for each in places)):
        found.append(f'"notes" ({kind}): "places", where each figure of the sheet stands as each of two readers gives it: two lists of '
                     f'places, from the top down and from left to right')
    else:
        wrong = [place for each in places for place in each if place_rank(place) is None]
        ranks = [[place_rank(place) for place in each] for each in places]
        if wrong:
            found.append(f'"notes" ({kind}): {wrong[0]!r} is no place of a figure: one of {", ".join(FIGURE_ROWS)}, one of '
                         f'{", ".join(FIGURE_COLUMNS)}, or one of the first with one of the second ("middle left")')
        elif len(places[0]) != len(places[1]):
            found.append(f'"notes" ({kind}): one reader gives {len(places[0])} places and the other {len(places[1])}: the note holds the '
                         f'place of each figure of the sheet as both readers give it')
        elif any(each != sorted(set(each)) for each in ranks):
            found.append(f'"notes" ({kind}): the places are not in the order of the figures ({next(given for given, each in zip(places, ranks) if each != sorted(set(each)))!r}): '
                         f'from the top down, and from left to right at one height, each place once; the choice rests on that order')
        else:
            stands = [[text(place) for place in each] for each in places]
    on_the_plate = lambda name: [text(entry.get('words')) for entry in (record.get('read') or {}).get(name) or []
                                 if isinstance(entry, dict) and entry.get('on') == 'plate']
    holds = lambda name, words: bool(lettered(words)) and lettered(words) in lettered(name)
    if names is not None:
        numbered = [name for name in names if FIGURE_NUMBER.search(name)]
        own = [at for at, name in enumerate(names) if any(holds(name, words) for words in on_the_plate('name'))]
        unnamed = [name for at, name in enumerate(names) if at not in own and not any(holds(name, words) for words in on_the_plate('also'))]
        if numbered:
            found.append(f'"notes" ({kind}): {numbered[0]!r} holds a figure number: a print that numbers its figures says which figure is '
                         f'which, and the note by the order of the names is for a print that letters its names without figure numbers')
        elif len(own) != 1:
            found.append(f'"notes" ({kind}): {len(own)} of the names the readings give hold what "read.name" quotes as read on the plate '
                         f'("on": "plate"): the name the note takes for the card\'s bird is the one lettered name that holds the '
                         f'lettering the record quotes for the card\'s name')
        elif unnamed:
            found.append(f'"notes" ({kind}): "read.also" quotes nothing of {unnamed[0]!r} as read on the plate ("on": "plate"): each other '
                         f'name is the lettering the record quotes for another bird of the sheet')
        elif others and len(names) != 1 + len(others):
            found.append(f'"notes" ({kind}): the readings give {len(names)} names and the record names {len(others)} other kinds of the '
                         f'sheet ("also"): the sheet letters one name for the card\'s bird and one for each other kind')
        elif stands is not None:
            birds = [2 if MALE_PRINTED.search(plain(name)) and FEMALE_PRINTED.search(plain(name)) else 1 for name in names]
            at = sum(birds[:own[0]])
            if sum(birds) != len(stands[0]):
                found.append(f'"notes" ({kind}): the names stand for {sum(birds)} figures (one each, and two for a name that letters a male '
                             f'and a female) and the readers give {len(stands[0])} places: the choice rests on the order of the names and '
                             f'of the figures, so each figure has its name')
            elif len(names) == 2 and len(stands[0]) == 2:
                found.append(f'"notes" ({kind}): two names and two figures: such a sheet has the note by the order of its two lines '
                             f'("by": "order"); this form is for a sheet that letters more than two names, or shows more figures than '
                             f'it letters names')
            elif birds[own[0]] != 1:
                found.append(f'"notes" ({kind}): the card\'s name ({names[own[0]]!r}) letters a male and a female, which are two figures: '
                             f'the note is for a picture that shows one figure, and the order of the names does not say which of the two it is')
            elif names_against_figures([len(line) for line in readings[0]], names, birds, stands):
                left, right, lefts, rights = names_against_figures([len(line) for line in readings[0]], names, birds, stands)
                found.append(f'"notes" ({kind}): the names {left!r} and {right!r} stand side by side on one line of the print, from left to '
                             f'right, and the figures that the order gives them stand at {lefts!r} and {rights!r}, which is not from left to '
                             f'right: there the order of the names and the order of the figures give two answers, so the choice cannot rest '
                             f'on them')
            elif stands[0][at] != stands[1][at]:
                found.append(f'"notes" ({kind}): the two readers do not give the place of the card\'s figure alike ({stands[0][at]!r} and '
                             f'{stands[1][at]!r}): the note holds where the figure stands as both readers give it')
            elif figure != stands[0][at]:
                found.append(f'"notes" ({kind}): "figure" is {figure!r}, and by the order of the names and of the figures the card\'s name '
                             f'({names[own[0]]!r}) is the figure at {stands[0][at]!r}: the choice rests on that order alone')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    of_what = lambda quote: [each for each in ('account', 'list', 'leaf') if each in quote]
    said = lambda quote: (of_what(quote) == ['account'] and quote['account'] in ('card', 'other')) or (of_what(quote) in (['list'], ['leaf']) and quote[of_what(quote)[0]] is True)
    if quotes and not all(of_the_book(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): by the order of the names the words quoted are of a text of the plate\'s own book ("in": its '
                     f'address, a file of {item.group(1) if item else "the book"} at the Internet Archive), and of no other page')
    elif quotes and not all(said(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): each quote says what it is of: the book\'s account of the card\'s bird or of another bird of the '
                     f'sheet ("account": "card" or "other"), the volume\'s list of its plates ("list": true) or the leaf\'s own text '
                     f'("leaf": true)')
    elif quotes and not {'card', 'other'} <= {quote.get('account') for quote in quotes}:
        found.append(f'"notes" ({kind}): the note quotes the book\'s account of the card\'s bird and its account of another bird of the '
                     f'sheet ("account": "card" and "other"), so that the figures can be held to them')
    if set(note) - {'kind', 'figure', 'by', 'readings', 'places', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "figure", "by", "readings", "places" and "quotes", and nothing else: the credit\'s '
                     f'sentence is the kind\'s own, and a sentence typed into the note, one that says for certain which figure is the '
                     f'card\'s bird or that tells one figure from another by its plumage among them, is not what the credit says')
    return found


def which_figure_problems(record, note, kinds):
    """A note on which figure of a sheet is the card's bird, and what that rests on (WHICH_FIGURE, answered on 15
    December 2026), for a sheet that shows birds of more than one kind, as its record tells it ("also").

    "figure" says which figure the picture shows (FIGURES), and "by" what that rests on (FIGURE_BY). "readings" are
    the lines the print letters for its birds, as each of two readers read them: two lists of lines, alike.

    By the order of the lines ("by": "order"): a leaf of a book letters two names on two lines, and the card's bird
    is taken for the upper or the lower figure by the order of the two lines alone. "line" says which of the two
    lines is the card's (1 or 2); the record quotes that line as read on the plate under "read.name" and the other
    one under "read.also"; the first line goes with the upper or the left figure, the second with the lower or the
    right one. "quotes" are words of the two accounts of the plate's own book, each with the address of a text of
    that book's scan ("in") and with whose account it is ("account": "card" or "other"), so that the figures can be
    held to them. No line holds a figure number: a print that numbers its figures says which is which itself.

    By the page ("by": "page"): the print's lines do not say which figure is which, and the page of the file does.
    "quotes" are words of the file's own page, each with its field, none of them a category: among them are words
    that hold a name of the card and the word for the card's figure, and words that hold the word for another
    figure. The word for the card's figure is the one at the card's bird: of the words for a place in the quoted
    words, the one that stands nearest to a name of the card (places_at), so that a sentence of the page that
    names both figures passes with the figure it gives the card's bird and with no other. Words that give the
    figures in an order ("left to right") set no bird at a place and are refused.
    No line of the print holds a word for a place or a figure number: the print would say it itself.

    The credit's sentence says which figure the picture shows and on what that rests, and that the other bird is not
    in the picture. By the order of the lines it says that the figure is taken for the card's bird, and never that
    it is. A sentence typed into the note is refused, as in every kind."""
    kind, found = note['kind'], []
    figure, by, readings = note.get('figure'), note.get('by'), note.get('readings')
    bird, scientific = text(record.get('bird')), text(record.get('scientific'))
    also = record.get('also')
    if not (isinstance(also, list) and any(text(other) for other in also)):
        found.append(f'"notes" ({kind}): the record names no other bird on the sheet ("also"): the note is for a sheet that shows '
                     f'birds of more than one kind, and a sheet that shows one kind alone, as its record tells it, has no such note')
    if figure not in FIGURES:
        found.append(f'"notes" ({kind}): "figure", which figure of the sheet the picture shows, one of: {", ".join(FIGURES)}')
    if by not in FIGURE_BY:
        found.append(f'"notes" ({kind}): "by", what the choice of the figure rests on, one of: {", ".join(FIGURE_BY)} (the order of the '
                     f'print\'s two lines, or the words of the file\'s own page)')
    lines = None
    if not (isinstance(readings, list) and len(readings) == 2
            and all(isinstance(reading, list) and reading and all(text(line) for line in reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the lines the print letters for its birds as each of two readers read them: two '
                     f'lists of lines')
    elif [text(line) for line in readings[0]] != [text(line) for line in readings[1]]:
        found.append(f'"notes" ({kind}): the two readings of the print\'s lines differ ({readings[0]!r} and {readings[1]!r}): the note '
                     f'holds the lines as two readers read them alike')
    else:
        lines = [text(line) for line in readings[0]]
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    on_the_plate = lambda name: [text(entry.get('words')) for entry in (record.get('read') or {}).get(name) or []
                                 if isinstance(entry, dict) and entry.get('on') == 'plate']
    if by == 'order':
        line = note.get('line')
        numbered = [each for each in lines or [] if FIGURE_NUMBER.search(each)]
        item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
        of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                          or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        if not from_a_book(record):
            found.append(f'"notes" ({kind}): by the order of the lines the note is for a leaf of a book, whose two accounts it quotes; '
                         f'a file of {COMMONS} whose own page says which figure is which has the note with "by": "page"')
        if lines is not None and len(lines) != 2:
            found.append(f'"notes" ({kind}): by the order of the lines each reading has two lines, the two names the print letters, and '
                         f'{readings[0]!r} has {len(lines)}')
        elif numbered:
            found.append(f'"notes" ({kind}): {numbered[0]!r} holds a figure number: a print that numbers its figures says which figure is '
                         f'which, and the note by the order of the lines is for a print whose two lines have no figure numbers')
        elif line not in (1, 2) or isinstance(line, bool):
            found.append(f'"notes" ({kind}): "line", which of the print\'s two lines is the card\'s bird\'s: 1 or 2')
        elif lines is not None and figure in FIGURES:
            own, other = lines[line - 1], lines[2 - line]
            if (line == 1) != (figure in FIRST_FIGURES):
                found.append(f'"notes" ({kind}): line {line} of two does not go with the {figure} figure: the choice rests on the order '
                             f'of the lines alone, the first line with the upper or the left figure and the second with the lower or '
                             f'the right one')
            elif not any(lettered(own) == lettered(words) for words in on_the_plate('name')):
                found.append(f'"notes" ({kind}): "read.name" does not quote {own!r} as read on the plate ("on": "plate"): the line the '
                             f'note takes for the card\'s bird is the lettering the record quotes for the card\'s name')
            elif not any(lettered(other) == lettered(words) for words in on_the_plate('also')):
                found.append(f'"notes" ({kind}): "read.also" does not quote {other!r} as read on the plate ("on": "plate"): the other '
                             f'line is the lettering the record quotes for the sheet\'s other bird')
        if quotes and not all(of_the_book(quote) for quote in quotes):
            found.append(f'"notes" ({kind}): by the order of the lines the words quoted are of a text of the plate\'s own book ("in": its '
                         f'address, a file of {item.group(1) if item else "the book"} at the Internet Archive), and of no other page')
        elif quotes and {quote.get('account') for quote in quotes} != {'card', 'other'}:
            found.append(f'"notes" ({kind}): each quote says whose account of the book it is from ("account": "card" or "other"), and the '
                         f'note quotes both accounts, so that the two figures can be held to them')
    elif by == 'page':
        placed = [each for each in lines or [] if FIGURE_NUMBER.search(each) or FIGURE_PLACE.search(each)]
        names = [name for name in (bird, scientific) if name]
        if (record.get('source') or {}).get('name') != COMMONS:
            found.append(f'"notes" ({kind}): by the page the note is for a file of {COMMONS}, whose own page says which figure is which; '
                         f'a leaf of a book has the note with "by": "order"')
        if 'line' in note:
            found.append(f'"notes" ({kind}): "line" is for the note by the order of the lines; by the page nothing rests on that order')
        if placed:
            found.append(f'"notes" ({kind}): {placed[0]!r} holds a figure number or a word for a place: the print then says which figure '
                         f'is which itself, and the note by the page is for a print whose lines do not say it')
        if quotes and not all(text(quote.get('field')) and 'in' not in quote and text(quote.get('field')) != CATEGORY_FIELD for quote in quotes):
            found.append(f'"notes" ({kind}): by the page the words quoted are words of the file\'s own page, each with its field ("field"), '
                         f'none of them a category, and of no other page: without the page\'s own words nothing says which figure is which')
        elif quotes and figure in FIGURES:
            holds_figure = lambda words, place: re.search(rf'\b{place}\b', plain(words)) is not None
            # Where the page's words set the card's bird: the word for a place that stands nearest to a name of the card,
            # wherever a quote holds such a name and such a word. One sentence of a page can name both figures, so that
            # the note's word stands in the quote is not enough: it has to be the word at the card's bird.
            at_the_bird = [(place, quote['words']) for quote in quotes for place in places_at(quote['words'], names)]
            in_an_order = [quote['words'] for quote in quotes if ORDER_OF_FIGURES.search(plain(quote['words']))]
            elsewhere = [(place, words) for place, words in at_the_bird if place != figure]
            if in_an_order:
                found.append(f'"notes" ({kind}): {in_an_order[0]!r} gives the figures in an order ("left to right") and no place for each '
                             f'bird: the note quotes words of the page that set the card\'s bird at its place')
            elif not any(place == figure for place, words in at_the_bird) and not elsewhere:
                found.append(f'"notes" ({kind}): no words quoted from the file\'s page hold a name of the card ({" or ".join(names)}) and '
                             f'"{figure}": the note quotes the page\'s words for the card\'s figure')
            elif elsewhere:
                place, words = elsewhere[0]
                found.append(f'"notes" ({kind}): the page\'s words set the card\'s bird at "{place}" and the note says "{figure}" ({words!r}: of the '
                             f'words for a place, "{place}" stands nearest to the bird\'s name): the figure is the one the page names as the '
                             f'card\'s bird' if place is not None else
                             f'"notes" ({kind}): in {words!r} two words for a place stand equally near the name of the card\'s bird, so the '
                             f'words do not say at which figure the bird stands: the note quotes words of the page that set the card\'s '
                             f'bird at its place')
            elif not any(holds_figure(quote['words'], place) for quote in quotes for place in FIGURES if place != figure):
                found.append(f'"notes" ({kind}): no words quoted from the file\'s page say where the other figure stands '
                             f'({", ".join(place for place in FIGURES if place != figure)}): the note quotes the page\'s words for the '
                             f'card\'s figure and for the other')
    if set(note) - {'kind', 'figure', 'by', 'line', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "figure", "by", "readings" and "quotes", with "line" by the order of the lines, and '
                     f'nothing else: the credit\'s sentence is the kind\'s own, and a sentence typed into the note, one that says for '
                     f'certain which figure is the card\'s bird among them, is not what the credit says')
    return found


def other_kind_left_out_problems(record, note, kinds):
    """A note on a bird of another kind that the sheet shows under a title of its own and that is not in the picture
    (OTHER_KIND_LEFT_OUT, answered on 15 December 2026).

    "title" is the title the sheet letters for the card's bird: words the record quotes as read on the plate under
    "read.name" ("on": "plate"). "other" is the title the sheet letters for the other bird, and "readings" are that
    second title as each of two readers read it, alike; each holds "other". The two titles are not the same, and the
    second holds no name of the card: the bird of the second title is of another kind. The record's edit names an
    operation that takes something of the scan away (TAKES_AWAY): a picture that nothing was taken out of shows the
    whole sheet, the other bird with it. The record names no other kind under "also": a sheet whose other kind the
    record names has the note for which figure of a sheet is the card's bird.

    The credit's sentence gives both titles and says that the bird of the second title, which is of another kind,
    was left out of the picture."""
    kind, found = note['kind'], []
    title, other, readings = text(note.get('title')), text(note.get('other')), note.get('readings')
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if not title:
        found.append(f'"notes" ({kind}): "title", the title the sheet letters for the card\'s bird')
    elif not any(plain(title) in plain(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" does not quote {title!r} as read on the plate ("on": "plate"): the note holds the '
                     f'title of the card\'s bird as the record quotes it from the plate')
    if not other:
        found.append(f'"notes" ({kind}): "other", the title the sheet letters for the other bird')
    elif title and plain(title) == plain(other):
        found.append(f'"notes" ({kind}): the two titles are the same ({title!r}): the note is for a sheet that shows the card\'s bird '
                     f'under one title and a bird of another kind under a title of its own')
    elif any(plain(name) in plain(other) for name in (text(record.get('bird')), text(record.get('scientific'))) if name):
        found.append(f'"notes" ({kind}): the second title ({other!r}) holds a name of the card: the note says that the bird of the '
                     f'second title is of another kind')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the title of the other bird as each of two readers read it: two readings')
    elif plain(text(readings[0])) != plain(text(readings[1])):
        found.append(f'"notes" ({kind}): the two readings of the second title differ ({readings[0]!r} and {readings[1]!r}): the note '
                     f'holds the title as two readers read it alike')
    elif other and plain(other) not in plain(text(readings[0])):
        found.append(f'"notes" ({kind}): the second title as the two readings give it ({readings[0]!r}) does not hold {other!r}')
    ops = [op.get('op') for op in (record.get('edit') or {}).get('ops') or [] if isinstance(op, dict)]
    if not any(op in TAKES_AWAY for op in ops):
        found.append(f'"notes" ({kind}): the record\'s edit names no operation that takes anything of the scan away '
                     f'({", ".join(TAKES_AWAY)}): the note says that a bird of the sheet was left out of the picture, and a picture '
                     f'that nothing was taken out of shows the whole sheet')
    if 'also' in record:
        found.append(f'"notes" ({kind}): the record names another kind under "also", which the credit says is on the plate: a sheet '
                     f'whose other kind the record names has the note "{WHICH_FIGURE}", and this note is for a sheet whose other bird '
                     f'the record does not name')
    beside = [each for each in (WHICH_FIGURE, ANOTHER_BIRD) if each in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says which bird of the sheet the picture '
                     f'shows')
    if set(note) - {'kind', 'title', 'other', 'readings'}:
        found.append(f'"notes" ({kind}): the kind, "title", "other" and "readings", and nothing else: the credit\'s sentence is the '
                     f'kind\'s own')
    return found


def maker_or_direction_problems(record, note, kinds):
    """A note on a book that says its stones were drawn by the lettered maker or under that maker's direction
    (MAKER_OR_DIRECTION, answered on 15 December 2026), for a leaf of a book.

    "maker" is the name of the maker as the print letters it. "readings" are the print's line of that maker as each
    of two readers read it, alike: a line the record quotes as read on the plate for its artist ("read.artist",
    "on": "plate"), with the print's word for who made it. The credit names that maker. "quotes" are words of a
    text of the plate's own book, each with the address of that text ("in"): among them are words that hold the
    maker's name and say that something was done under somebody's direction (UNDER_DIRECTION). Where the note says
    that the book thanks an assistant ("assistant": true), the quoted words hold that word; the note names no
    assistant, whatever the book says.

    The credit's sentence says that the book says its stones were drawn either by the lettered maker or under that
    maker's direction, and that whose hand drew the stone of this plate is not said. The ground stays what the
    record has: the note changes none."""
    kind, found = note['kind'], []
    maker, readings = text(note.get('maker')), note.get('readings')
    held = lambda words: bool(maker) and re.search(rf'(?<![^\W\d_]){re.escape(plain(maker))}(?![^\W\d_])', plain(words)) is not None
    names = drew(record)
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book, whose own book says how its stones were drawn')
    if not maker:
        found.append(f'"notes" ({kind}): "maker", the name of the maker as the print letters it')
    elif names is None or not any(held(name) for name in names):
        found.append(f'"notes" ({kind}): the credit does not name {maker!r} ({text(record.get("artist"))!r}): the note is for a print '
                     f'that letters one maker, whom the credit names')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s line of its maker as each of two readers read it: two readings; a '
                     f'note without the print\'s line says nothing of what the print letters')
    elif plain(text(readings[0])) != plain(text(readings[1])):
        found.append(f'"notes" ({kind}): the two readings of the print\'s line differ ({readings[0]!r} and {readings[1]!r}): the note '
                     f'holds the line as two readers read it alike')
    elif maker and not held(readings[0]):
        found.append(f'"notes" ({kind}): the print\'s line as the two readings give it ({readings[0]!r}) does not hold {maker!r}')
    elif plain(text(readings[0])) not in lettered_makers(record):
        found.append(f'"notes" ({kind}): "read.artist" does not quote {readings[0]!r} as a line of the print that says who made it '
                     f'("on": "plate", with a word such as del., pinx., lith. or sc.): the note holds the maker\'s line as the record '
                     f'quotes it from the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    if quotes and from_a_book(record) and not all(of_the_book(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ("in": its address, a file of '
                     f'{item.group(1) if item else "the book"} at the Internet Archive), and of no other page')
    elif quotes and maker and not any(held(quote['words']) and UNDER_DIRECTION.search(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no quoted sentence of the book holds {maker!r}, the lettered maker\'s name, and says that '
                     f'something was done under somebody\'s direction: the note quotes the book\'s words that its stones were drawn by '
                     f'that maker or under that maker\'s direction')
    if 'assistant' in note:
        if note['assistant'] is not True:
            found.append(f'"notes" ({kind}): "assistant" is true where the quoted words thank an assistant, and is left out otherwise: '
                         f'the note names no assistant')
        elif quotes and not any(re.search(r'\bassistants?\b', plain(quote['words'])) for quote in quotes):
            found.append(f'"notes" ({kind}): the note says that the book thanks an assistant, and no quoted words hold that word')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, AUTHOR_NOT_CREDITED) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which is for a print whose line of its maker was '
                     f'not read or is not there: this note is for a print that letters its maker, as two readings give the line')
    if set(note) - {'kind', 'maker', 'readings', 'quotes', 'assistant'}:
        found.append(f'"notes" ({kind}): the kind, "maker", "readings" and "quotes", with "assistant" where the quoted words thank '
                     f'one, and nothing else')
    return found


def species_of(record):
    """The name of the species of a card that is a race: the first two words of its scientific name, which has three.
    None for a card whose scientific name has another number of words."""
    words = text(record.get('scientific')).split()
    return ' '.join(words[:2]) if len(words) == 3 else None


# One more form of the note on a race that was not told (answered on 17 December 2026): the card is a species, and the
# plate letters the card's scientific name and, after it, the name of a race.
RACE_LETTERED = 'race'
SAYS_A_RACE = re.compile(r'subspeci|trinomial|\brace\b', re.I)
LISTS_ITS_RACES = re.compile(r'\bsubspecies\b', re.I)


def race_lettered_problems(record, note, kinds):
    """One more form of the note on a race that was not told (RACE_NOT_TOLD, "lettered": "race", answered on 17
    December 2026), for a leaf of a book whose card is a species: a scientific name of two words.

    "name" is the name the plate letters, of three words: the card's scientific name, with a joined letter written
    out (the plate's "ae" in one sign is the card's "ae"), and after it the name of a race. "readings" is the plate's
    lettering as each of two readers read it, alike, which holds that name; the record quotes it as read on the plate
    ("read.name").

    The words quoted ("quotes") are of two places. Words of a text of the scan of the plate's own book ("in": its
    address), each as the record quotes it under "read.name": one of them holds the race's word and says that it is
    the name of a race (a subspecies, a trinomial name). And words of the page Wikispecies has for the card's
    scientific name ("in": its address), which name the races that page lists today and do NOT hold the lettered
    race's word: where that page lists the lettered race, which race of today the plate's bird is can be read there,
    and the note is left out.

    The credit's sentence says that the plate letters this card's scientific name and, after it, the name of a race,
    and that which race of today the plate's bird is was read nowhere. It never says which race of today it is, and
    never calls the race the card's bird."""
    kind, found = note['kind'], []
    scientific, name, readings = text(record.get('scientific')), text(note.get('name')), note.get('readings')
    read = record.get('read') or {}
    words_of = lambda words: re.findall(r'[^\W\d_]+', lettered(words))
    race = None
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the form "{RACE_LETTERED}" is for a leaf of a book at the {ARCHIVE}, whose own text says '
                     f'that the lettered name is the name of a race')
    if len(scientific.split()) != 2:
        found.append(f'"notes" ({kind}): the card\'s scientific name is {scientific!r}, which has {len(scientific.split())} words: the '
                     f'form "{RACE_LETTERED}" is for the card of a species, whose scientific name has two; the card of a race has the '
                     f'note in its other forms')
    elif len(name.split()) != 3:
        found.append(f'"notes" ({kind}): "name", the name the plate letters, of three words: the card\'s scientific name and, after '
                     f'it, the name of a race')
    elif lettered(' '.join(name.split()[:2])) != lettered(scientific):
        found.append(f'"notes" ({kind}): the plate letters {name!r}, whose first two words are not {scientific}, the card\'s '
                     f'scientific name, with a joined letter written out: the form "{RACE_LETTERED}" is for a plate that letters '
                     f'the card\'s own name and a race after it')
    else:
        race = words_of(name)[-1]
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings differ ({readings[0]!r} and {readings[1]!r}): the note is for a race that '
                     f'two readers read alike')
    elif race is not None and lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings of the plate\'s lettering ({readings[0]!r}) do not hold {name!r}: the '
                     f'credit gives the name as the plate letters it')
    on_the_plate = [text(entry.get('words')) for entry in read.get('name') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
    if race is not None and not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'is one the record quotes as read on the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    page = WIKISPECIES + scientific.replace(' ', '_')
    books = [quote for quote in quotes if of_the_book(quote)]
    listed = [quote for quote in quotes if text(quote.get('in')) == page]
    own = {(text(entry.get('in')), text(entry.get('words'))) for entry in read.get('name') or [] if isinstance(entry, dict) and entry.get('in')}
    if unquoted:
        pass
    elif not all(quote in books or quote in listed for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ("in": its address) and of the page '
                     f'Wikispecies has for the card\'s scientific name ({page}), and of no other page')
    elif race is not None:
        if not books:
            found.append(f'"notes" ({kind}): no words are quoted from a text of the plate\'s own book: the note rests on the book '
                         f'saying that the lettered name is the name of a race')
        elif not all((text(quote.get('in')), text(quote.get('words'))) in own for quote in books):
            found.append(f'"notes" ({kind}): the words quoted from the text of the plate\'s own book are not words the record quotes '
                         f'under "read.name", address for address and word for word: the note rests on what the record quotes of the book')
        elif not any(race in words_of(quote['words']) and SAYS_A_RACE.search(text(quote['words'])) for quote in books):
            found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book hold {race!r} and say that it is '
                         f'the name of a race (a subspecies, a trinomial name): the sentence says that the plate letters the name '
                         f'of a race after the card\'s scientific name')
        if not listed:
            found.append(f'"notes" ({kind}): no words are quoted from the page Wikispecies has for the card\'s scientific name '
                         f'({page}): the note rests on the races that page lists today')
        elif any(race in words_of(quote['words']) for quote in listed):
            found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies list {race!r}, the race the plate letters: '
                         f'which race of today the plate\'s bird is can then be read there, and the note is left out')
        elif not any(LISTS_ITS_RACES.search(text(quote['words'])) for quote in listed):
            found.append(f'"notes" ({kind}): no words quoted from the page of Wikispecies name the races it lists ("Subspecies"): the '
                         f'note rests on the lettered race not being among the races that page lists today')
    beside = [said for said in NAMES_TIED_TO_THE_BIRD if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": the plate letters the card\'s own scientific '
                     f'name, and a note on how another name is tied does not stand beside this form')
    elif 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the record gives another name that the plate prints ("printedName", "nameOfAnother"): the '
                     f'form "{RACE_LETTERED}" is for a plate that letters the card\'s own scientific name, and its sentence gives the lettered name')
    if set(note) - {'kind', 'lettered', 'name', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "lettered", "name", "readings" and "quotes", and nothing else: the note does not '
                     f'say which race of today the plate\'s bird is, and does not call the race the card\'s bird')
    return found


def race_problems(record, note, kinds):
    """A note for the card of a race that shows a plate of its species (RACE_NOT_TOLD, answered on 13 December 2026).

    "readings" is the name the print letters, as each of two readings gives it, and the note holds nothing else. The
    two are alike, and the lettered name is the name of the card's species: the first two words of the card's
    scientific name, which has three. The record quotes that lettering as read on the plate ("read.name"). A print
    that letters the race itself needs no note, and a print that letters another name has a note on how that name is
    tied, which this note does not stand beside.

    The second form (answered on 14 December 2026) is for a print that letters the species alone under an older name
    of the species: "older" is that name, of two words, which both readings and the record's quote of the plate's
    lettering hold and which holds no word of the card's race; "quotes" are words of the page Wikispecies has for the
    card's SPECIES (the first two words of the card's scientific name), and of no other page, that hold the older
    name as a whole name. A page of the race is quoted nowhere: no fetched page gives it."""
    kind, found = note['kind'], []
    scientific, species = text(record.get('scientific')), species_of(record)
    if species is None:
        found.append(f'"notes" ({kind}): the card\'s scientific name is {scientific!r}, which has {len(scientific.split())} words: the note is '
                     f'for the card of a race, whose scientific name has three')
    readings = note.get('readings')
    words = lambda reading: re.findall(r'[^\W\d_]+', lettered(reading))
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the name the print letters as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings differ ({readings[0]!r} and {readings[1]!r}): the note is for a name that two '
                     f'readers read alike')
    elif species is not None and 'older' in note:
        # The second form: an older name of the species, which the list of the species' own page has.
        race, older = lettered(scientific).split()[2], text(note.get('older'))
        page = WIKISPECIES + species.replace(' ', '_')
        on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                        if isinstance(entry, dict) and entry.get('on') == 'plate']
        unquoted = quotes_problems(kind, note)
        if not re.fullmatch(r'[^\W\d_]+ [^\W\d_]+', older):
            found.append(f'"notes" ({kind}): "older", the older name of the species that the print letters, a name of two words, which '
                         f'the credit gives')
        elif lettered(older) == lettered(species):
            found.append(f'"notes" ({kind}): "older" ({older!r}) is the name of the card\'s own species, {species}: a print that letters '
                         f'that name has the note in its first form, the kind and "readings", and "older" and "quotes" are left out')
        elif race in words(older) or race in words(readings[0]):
            found.append(f'"notes" ({kind}): the print letters {text(readings[0])!r}, which holds {race}, the word of the card\'s race: the '
                         f'note is for a print that letters the species alone, and is left out')
        elif lettered(older) not in lettered(readings[0]):
            found.append(f'"notes" ({kind}): the two readings of the print\'s lettering do not hold {older!r}: the credit gives the name '
                         f'as both readers read it')
        elif not any(lettered(older) in lettered(printed) for printed in on_the_plate):
            found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {older!r}: the name '
                         f'the credit gives is a name the record quotes as read on the plate')
        found += unquoted
        if unquoted:
            pass
        elif not all(text(quote.get('in')) == page and 'field' not in quote for quote in note_quotes(note)):
            found.append(f'"notes" ({kind}): the words quoted are of the page Wikispecies has for the card\'s species, {species} ("in": '
                         f'{page}), and of no other page: no fetched page gives the race, and the list of the species ties the name the '
                         f'print letters to the species')
        elif re.fullmatch(r'[^\W\d_]+ [^\W\d_]+', older) and not any(holds_name(quote['words'], older) for quote in note_quotes(note)):
            found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {species} do not hold {older!r}, the name '
                         f'the print letters, as a whole name: the list of the species ties no other name')
    elif species is not None:
        race = lettered(scientific).split()[2]
        if words(readings[0])[:2] != lettered(species).split():
            found.append(f'"notes" ({kind}): the print letters {text(readings[0])!r}, which does not begin with {species}, the first two words '
                         f'of the card\'s scientific name: the note is for a print that letters the name of the card\'s own species; a '
                         f'print that letters another name has a note on how that name is tied')
        elif race in words(readings[0]):
            found.append(f'"notes" ({kind}): the print letters {text(readings[0])!r}, which holds {race}, the word of the card\'s race: the '
                         f'note is for a print that letters the species alone, and is left out')
        elif not any(lettered(text(readings[0])) in lettered(text(entry.get('words'))) for entry in (record.get('read') or {}).get('name') or []
                     if isinstance(entry, dict) and entry.get('on') == 'plate'):
            found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {text(readings[0])!r}: '
                         f'the name the note gives is a name the record quotes as read on the plate')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE if other in kinds]
    if beside and 'older' in note:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says how another name than the card\'s is '
                     f'tied to the card\'s bird: this note ties the name the print letters to the card\'s species and says that the race '
                     f'is not known, and the two do not stand together')
    elif beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says how another name than the card\'s is '
                     f'tied: this note is for a print that letters the name of the card\'s own species, and the two do not stand together')
    if 'older' in note and set(note) - {'kind', 'readings', 'older', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "older" and "quotes", and nothing else')
    elif 'older' not in note and set(note) - {'kind', 'readings'}:
        found.append(f'"notes" ({kind}): the kind and "readings", and nothing else')
    return found


def page_names_problems(kind, record, note):
    """Whom the page names, and as what: "role" is what the page says the one the credit names is, and the words quoted
    name that one, in a field of that name or with that word (as the note "maker-unsure" quotes them)."""
    found = quotes_problems(kind, note)
    role, names = note.get('role'), drew(record)
    if role not in MAKER_ROLES:
        found.append(f'"notes" ({kind}): "role", what the page says the one the credit names is ({", ".join(MAKER_ROLES)})')
    elif names is None:
        found.append(f'"notes" ({kind}): the credit names nobody whom the page could name as the {role}')
    elif not any(role in plain(text(quote.get('field')) + ' ' + quote['words'])
                 and all(plain(name.strip().split(' ')[-1]) in plain(quote['words']) for name in names) for quote in note_quotes(note)):
        found.append(f'"notes" ({kind}): the words quoted do not name {text(record.get("artist"))} as the {role}: the credit names '
                     f'whom the page names, with what the page says they are')
    return found


def lettered_year_problems(record, note):
    """The second form of YEAR_OF_THE_WORK (answered on 14 December 2026): the plate letters a year of its own, which two
    readings do not give alike. "readings" is the plate's lettering with that year as each of two readers read it,
    each doubted figure in square brackets, as the reading marks it. Where the two differ in a figure, each of them
    sets that figure in square brackets: a figure that was not read alike is a doubted figure. The credit says that
    the plate letters a year and that two readings do not give it alike, and gives no figure of it. A year that both
    readers read alike and for certain is quoted as read on the plate, and is no case of this form; and the form is
    for a record whose ground does not rest on the year of the plate."""
    kind, found = note['kind'], []
    readings = note['readings']
    two = isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)
    years = [LETTERED_YEAR.findall(reading) for reading in readings] if two else []
    figures = lambda year: re.findall(r'\d|\[\d\]', year)
    if not two or not all(len(year) == 1 for year in years):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering with its year as each of two readers read it, each doubted '
                     f'figure in square brackets: two readings, each with one year of four figures')
    else:
        one, other = figures(years[0][0]), figures(years[1][0])
        if one == other and not any('[' in figure for figure in one):
            found.append(f'"notes" ({kind}): the two readings give the year {years[0][0]} alike and for certain: such a year is quoted as '
                         f'read on the plate ("read.date", "on": "plate"), and the note is in its first form or is left out')
        elif any(a.strip('[]') != b.strip('[]') and not ('[' in a and '[' in b) for a, b in zip(one, other)):
            found.append(f'"notes" ({kind}): the readings {readings[0]!r} and {readings[1]!r} differ in a figure of the year that one of '
                         f'them gives outside square brackets: a figure that two readers did not read alike is a doubted figure, and '
                         f'each reading sets it in square brackets')
    if any(isinstance(entry, dict) and entry.get('on') == 'plate' for entry in (record.get('read') or {}).get('date') or []):
        found.append(f'"notes" ({kind}): the record quotes a year as read on the plate ("read.date", "on": "plate"), so the year was '
                     f'read: "readings" is for a lettered year that two readings do not give alike')
    if rests_on_the_year(record):
        found.append(f'"ground": the ground {record.get("ground")} rests on the year of the plate, and the note says that the plate '
                     f'letters a year that two readings do not give alike: such a plate stands on a ground that does not rest on the '
                     f'year ({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or on a licence alone')
    return found


def sexes_by_the_book_problems(record, note):
    """A sheet that letters neither a male nor a female, where the plate's own book says that the plate figures a male
    and a female and nothing that was read says which bird is which (answered on 15 December 2026): a second form of
    SEX_NOT_TOLD, for a leaf of a book ("by": "book").

    "readings" are what each of two readers found on the sheet, in plain words: neither holds a word for a male or a
    female, because a sheet that letters such a word has the note's first form. "quotes" are words of a text of the
    plate's own book, each with the address of that text ("in"): among them are words that hold a word for a male
    and a word for a female (MALE_SAID, FEMALE_SAID). No quoted words say which bird is which (WHICH_IS_WHICH: where
    a bird stands, what it does, or a figure's number, for which every number in the quoted words is taken): a book
    that says it tells what the plate shows.

    The credit's sentence says that the book says it, that the sheet letters neither word, and that nothing that
    was read says which bird is which."""
    kind, found = note['kind'], []
    readings = note.get('readings')
    if note.get('by') != 'book':
        found.append(f'"notes" ({kind}): "by" is "book" where the plate\'s own book says that the plate figures a male and a female, '
                     f'and is left out where the sheet letters the two words')
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): by the book, the note is for a leaf of a book, whose own book says what the plate figures')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers found on the sheet, in plain words: two readings')
    elif any(MALE_PRINTED.search(plain(reading)) or FEMALE_PRINTED.search(plain(reading)) for reading in readings):
        found.append(f'"notes" ({kind}): a reading holds a word for a male or a female: by the book, the note is for a sheet that '
                     f'letters neither, and a sheet that letters the two words has the note without "by"')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    if quotes and from_a_book(record) and not all(of_the_book(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the plate\'s own book ("in": its address, a file of '
                     f'{item.group(1) if item else "the book"} at the Internet Archive), and of no other page')
    elif quotes and not any(MALE_SAID.search(quote['words']) and FEMALE_SAID.search(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no quoted words of the book hold a word for a male and a word for a female: the note quotes '
                     f'the book\'s words that the plate figures a male and a female')
    telling = [quote['words'] for quote in quotes if WHICH_IS_WHICH.search(quote['words'])]
    if telling:
        found.append(f'"notes" ({kind}): the quoted words {telling[0]!r} say which bird is which (where it stands, what it does or its '
                     f'figure\'s number): the note is for a book that does not say it')
    if 'shows' in record:
        found.append(f'"notes" ({kind}): the record says what the plate shows ("shows"), and the note says that nothing tells which '
                     f'of the two birds is which: one or the other')
    if set(note) - {'kind', 'by', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): by the book, the kind, "by", "readings" and "quotes", and nothing else')
    return found


def maker_not_a_person_problems(record, note, kinds):
    """A note on an artist's line that is the page's name for whoever drew the unsigned sheets of an album, and not the
    name of a known person (MAKER_NOT_A_PERSON, answered on 16 December 2026).

    "quotes" are words of the plate's own page, each with its field: one is of the author field (NAMES_THE_AUTHOR), is
    a quote the record has for its artist ("read.artist", with that field) and holds, the brackets aside, exactly the
    name the credit gives; one says that the sheets are unsigned (UNSIGNED); and every other one says that the sheets
    are the work of several (SEVERAL_HANDS). The note holds nothing else: to whom the sheets were attributed before
    is not the page's own attribution and is no word of a note or of a credit, and the credit's sentence names nobody.

    The note is for a record that gives no year of anybody's death, under its evidence, among what it read or as the
    life dates of a person that its page links to a name ("pageSays.people"), and whose ground does not rest on who made
    the plate: a name that is no person's has no year of death. It stands beside the note for a sheet on which no maker's
    line was found (MAKER_NOT_LETTERED), which says what two readings found on the sheet itself, and beside no note
    for a maker whom the print letters, whose signature names them or whom the credit does not name."""
    kind, found = note['kind'], []
    unquoted = quotes_problems(kind, note)
    found += unquoted
    artist, evidence, read = text(record.get('artist')), record.get('evidence') or {}, record.get('read') or {}
    if not unquoted:
        quotes = note_quotes(note)
        author = [quote for quote in quotes if NAMES_THE_AUTHOR.search(text(quote.get('field')))]
        others = [quote for quote in quotes if quote not in author]
        bare = lambda words: re.sub(r'^[\s(\[]+|[\s)\]]+$', '', words)
        attributed = next((quote['words'] for quote in quotes if ATTRIBUTED.search(quote['words'])), None)
        neither = next((quote['words'] for quote in others if not UNSIGNED.search(quote['words']) and not SEVERAL_HANDS.search(quote['words'])), None)
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"): the note says what '
                         f'that page gives as the name of whoever drew the sheets, and quotes no other page')
        elif len(author) != 1:
            found.append(f'"notes" ({kind}): one quote of the author field of the plate\'s own page ("field": Author or Creator), which '
                         f'holds the name the credit gives')
        elif bare(author[0]['words']) != artist:
            found.append(f'"notes" ({kind}): the credit names {artist!r}, and the page\'s author field holds, the brackets aside, '
                         f'{bare(author[0]["words"])!r}: the note is for a credit whose artist is the name in the quoted author field, and for '
                         f'no other')
        elif not any(isinstance(entry, dict) and entry.get('field') == author[0]['field'] and text(entry.get('words')) == author[0]['words']
                     for entry in (read.get('artist') if isinstance(read.get('artist'), list) else [])):
            found.append(f'"notes" ({kind}): the words of the author field are not words the record quotes for its artist ("read.artist", '
                         f'with that field): the note quotes the field the credit\'s name is from')
        elif attributed:
            found.append(f'"notes" ({kind}): the words quoted speak of an attribution ({attributed!r}): to whom the sheets were attributed '
                         f'before is not the page\'s own attribution, and it goes into no note and no credit')
        elif not any(UNSIGNED.search(quote['words']) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted say that the sheets are unsigned: the note is for a name that the page gives for '
                         f'whoever drew unsigned sheets, and quotes the page\'s words that they are unsigned')
        elif neither:
            found.append(f'"notes" ({kind}): {neither!r} says neither that the sheets are unsigned nor that they are the work of several: the '
                         f'note quotes the page\'s author field, its words that the sheets are unsigned and, where it has them, its words '
                         f'that they are the work of several, and nothing else')
    if (any(evidence.get(name) is not None for name in ('last', 'died', 'painter')) or read.get('died') is not None
            or (record.get('pageSays') or {}).get('people')):
        found.append(f'"notes" ({kind}): the record gives a year of death ("evidence.last", "evidence.died", "evidence.painter", '
                     f'"read.died" or the life dates of "pageSays.people"): a name that is no known person\'s has none, and a record '
                     f'that reads a year of death for its artist names a person')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the ground "{record["ground"]}" rests on who made the plate and on when they died, and the note says '
                     f'that the name in the credit is no known person\'s: such a plate stands on another ground '
                     f'({", ".join(ground for ground in GROUNDS if ground not in GROUNDS_ON_THE_MAKERS)}) or under a licence alone')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), so '
                     f'the sheet letters its maker: the note is for sheets that are unsigned')
    beside = [other for other in (MAKER_BY_SIGNATURE, MAKER_LETTERED_NOT_NAMED, AUTHOR_NOT_CREDITED) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which is for a maker whom the sheet letters or signs, or '
                     f'for a credit that names nobody: this note is for a credit that gives the page\'s name for whoever drew unsigned sheets')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: the credit\'s sentence names nobody, and no name, no '
                     f'reading and no sentence is typed into the note')
    return found


def album_date_problems(record, note, kinds):
    """A note on a date that is the span of years of an album, where the year of the sheet itself was read nowhere
    (DATE_OF_THE_ALBUM, answered on 16 December 2026).

    "quotes" are two passages of the plate's own page, each with its field: the words of its date field, as the
    record quotes them ("read.date"), and the title of the album, a quote the record has for its work ("read.work",
    with its field). Both hold the span the record gives as its date. The record's date is a span of two years, never
    one year; no reading of the sheet that the record holds has a year; and the record holds such a reading, since
    that the sheet's own year was read nowhere rests on what was read of the sheet. The note stands beside no other
    note on a year, and holds nothing else: no year of the sheet itself and no sentence on when anything was printed
    or published is typed into it."""
    kind, found = note['kind'], []
    date, read = text(record.get('date')), record.get('read') or {}
    span = re.fullmatch(r'(\d{4})–(\d{4})', date)
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    dated = [quote for quote in quotes if in_the_date_field(quote)]
    elsewhere = [quote for quote in quotes if not in_the_date_field(quote)]
    holds = lambda words: bool(span and re.search(rf'(?<!\d){span.group(1)}\D{{1,3}}(?:{span.group(2)}|{span.group(2)[2:]})(?!\d)', words))
    quoted_for = lambda name, quote: any(
        isinstance(entry, dict) and 'in' not in entry and 'on' not in entry and entry.get('field') == quote.get('field')
        and text(entry.get('words')) == quote['words'] for entry in (read.get(name) if isinstance(read.get(name), list) else []))
    other = [other for other in NOTES_ON_A_YEAR + (PART_OF_WORK_NOT_NAMED,) if other in kinds]
    if other or date == YEAR_NOT_KNOWN:
        found.append(f'"notes" ({kind}): the record also says of its year what the note "{other[0] if other else YEAR_NOT_KNOWN_NOTE}" says, and this '
                     f'note says that the date is the span of years its page gives for an album: one or the other')
    elif not span:
        found.append(f'"date": the date is {date!r}, and the note is for a credit that shows a span of two years, the span its page gives for '
                     f'an album: a record whose date is one year gives a year of the sheet, and the note says that none was read')
    elif unquoted:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"): the note says what '
                     f'that page gives as the album\'s years')
    elif len(dated) != 1 or not holds(dated[0]['words']) or not quoted_for('date', dated[0]):
        found.append(f'"notes" ({kind}): one quote of the date field of the plate\'s own page, as the record quotes it ("read.date"), '
                     f'whose words hold the span {date}: the credit shows the span of that field')
    elif len(elsewhere) != 1 or not quoted_for('work', elsewhere[0]):
        found.append(f'"notes" ({kind}): one quote of the album\'s title, as the record quotes it for its work ("read.work", with its '
                     f'field), beside the words of the date field, and nothing else: the note says whose span the date is')
    elif not holds(elsewhere[0]['words']):
        found.append(f'"notes" ({kind}): the words quoted for the album\'s title ({elsewhere[0]["words"]!r}) do not hold the span {date}: the '
                     f'note is for a date that is the span of years the page gives for the album, and quotes the title that has it')
    readings = readings_of_the_print(record)
    lettered_years = [reading for reading in readings if YEAR_IN_FIGURES.search(reading)]
    if lettered_years:
        found.append(f'"notes" ({kind}): a reading of the sheet that the record holds has a year ({lettered_years[0]!r}): the note says '
                     f'that the year in which the sheet was drawn was read nowhere, and a year read on the sheet is quoted under "read.date"')
    elif not readings:
        found.append(f'"notes" ({kind}): the record holds no reading of the sheet (nothing quoted as read on the plate, no reading in a '
                     f'note): that the sheet\'s own year was read nowhere rests on what was read of the sheet')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: no year of the sheet itself and no sentence on when '
                     f'anything was printed or published is typed into a note')
    return found


def cited_plates(words):
    """The numbers of the plates a line cites after "pl." (a machine reads the word as "pi." as well), in small letters."""
    return [number.lower() for number in re.findall(r'(?<![^\W\d_])p[li]\.\s*(\d+|[ivxlcIVXLC]+)(?![^\W_])', words)]


def work_not_cited(words, record):
    """Why a line of a catalogue does not cite the record's work, or nothing where it cites it. A catalogue cites a
    work by its author's surname, a short form of its title, its volume and plate, and its year in round brackets
    ("Gould, B.Austr. vi. pl. 46 (1848)"). Three things are held, each against a field of the record: the surname is
    the creator's of the record of the book ("pageSays.creator", up to its first comma); the words that follow it are
    each the beginning of a word of the record's work ("work"), in the title's order, the last of them of the title's
    last word; and the year is the record's ("date"), in round brackets."""
    surname = text((record.get('pageSays') or {}).get('creator')).split(',')[0].strip()
    year, title = text(record.get('date')), title_words(text(record.get('work'))).split()
    if not surname or not year or not title:
        return 'the record names no creator of its book ("pageSays.creator"), no date or no work to hold the citation against'
    after = re.split(rf'(?<![^\W\d_]){re.escape(surname)}(?![^\W\d_])', words, maxsplit=1)
    if len(after) != 2:
        return f'the line does not have {surname}, whom the record of the book names as its creator ("pageSays.creator")'
    at, short = 0, []
    for token in re.findall(r'[^\W\d_]+', unmarked(after[1].lower())):
        ahead = next((place for place in range(at, len(title)) if title[place].startswith(token)), None)
        if ahead is None:
            break
        at, short = ahead + 1, short + [token]
    if not short or at != len(title):
        return (f'after {surname} the line has no short form of {text(record.get("work"))!r}, the record\'s work ("work"): words that '
                f'each begin a word of the title, in the title\'s order, down to its last word')
    if f'({year})' not in words:
        return f'the line does not have ({year}), the year of the record\'s date ("date"), in round brackets'
    return None


# How a machine can give the first letters of a word of a title that a book cites in a short form ("PI." for "Pl."):
# the short form begins the word, or is the word's beginning with ONE sign another.
def begins_a_word(short, word):
    return bool(short) and (word.startswith(short) or (len(short) >= 2 and len(word) >= len(short) and letters_apart(short, word[:len(short)]) == 1))


def after_the_work(words, record):
    """What a line has after the short form of the record's work, or None where it does not cite the work: two words
    of the line, one after the other, that begin the first two words of the work's title ("Pl. Enl." for "Planches
    enluminées"), each with one sign another at the most, as a machine can read them ("PI." for "Pl."). The title's
    words are told as the line's are, by their letters, without a first article."""
    title = re.findall(r'[^\W\d_]+', unmarked(text(record.get('work')).lower()))
    title = title[1:] if title[:1] and title[0] in ('the', 'a', 'an') else title
    found = list(re.finditer(r'[^\W\d_]+', unmarked(words.lower())))
    for at in range(len(found) - 1):
        if len(title) >= 2 and begins_a_word(found[at].group(0), title[0]) and begins_a_word(found[at + 1].group(0), title[1]):
            return words[found[at + 1].end():]
    return None


def roman_number(numeral):
    """The number a Roman numeral in small letters stands for, or None."""
    if not re.fullmatch(ROMAN_NUMBER, numeral or ''):
        return None
    values, total = {'i': 1, 'v': 5, 'x': 10, 'l': 50, 'c': 100, 'd': 500, 'm': 1000}, 0
    for at, sign in enumerate(numeral):
        total += -values[sign] if at + 1 < len(numeral) and values[numeral[at + 1]] > values[sign] else values[sign]
    return total


def catalogue_two_books_problems(record, note, kinds):
    """One more form of the note on a name tied through a printed catalogue that enters the very plate
    (NAME_TIE_CATALOGUE_PLATE, "by": "books", answered on 17 December 2026): for a leaf of a work of plates without
    text that letters a name in another language and a plate number, and no Latin name, where a second book and a
    printed catalogue each enter the plate by its work, its number and its caption under the heading of one species,
    and that heading is the card's scientific name.

    "name" is the name the plate letters, as two readings give it alike ("readings") and as the record quotes it as
    read on the plate; it is no scientific name. "plate" is the number the plate letters, which the record quotes as
    read on the plate. "heading" is the heading of the one species, which holds the card's scientific name. "cited"
    is the volume's number as both books give it, a Roman number in small letters; the record of the scanned volume
    has another ("pageSays.volume"), and the sentence says so. The words quoted ("quotes", each with "in" and no
    field) are of the texts of the scans of TWO books, neither of them the plate's own: from each, words that begin
    with the heading, and the line that enters the plate: it cites the record's work in a short form (after_the_work()),
    then the volume and the plate's number, and its caption's words after the first are the lettered caption's.
    "next" has, for each of the two texts, the heading that follows there ("in", "words"). A word of a quoted line that
    a machine read with one letter another than the lettered caption has is named as a pair ("machine": the word as the
    text has it, and the caption's word), marks over letters aside.

    The credit is given the lettered name and the card's scientific name. Its sentence says which name the plate
    letters and that it letters no Latin name, that a second book and a printed catalogue enter the plate by its
    work, its number and its caption under the card's scientific name, that both give another volume's number than
    the record of the scan, that they are quoted as a machine read their scans, and that no present-day authority was
    asked. That the books' plate is this plate stays a judgement of the words quoted; the check of the fetched files
    finds every quoted word of each book between its two headings."""
    kind, found = NAME_TIE_CATALOGUE_PLATE, []
    name, plate, heading, cited = text(note.get('name')), text(note.get('plate')), text(note.get('heading')), text(note.get('cited'))
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    scanned = lambda address: SCAN_TEXT.fullmatch(address).group(1) if SCAN_TEXT.fullmatch(address) else None
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if not from_a_book(record) or not item:
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose work, number and caption two '
                     f'printed books cite; a file of {COMMONS} is tied by its own page or by a catalogue\'s list ("{NAME_TIE_CATALOGUE}")')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the plate letters, which the credit gives')
    elif SCIENTIFIC_NAME.fullmatch(name):
        found.append(f'"notes" ({kind}): "name" is {note["name"]!r}, a scientific name: the form for two books is for a plate that '
                     f'letters no Latin name; a plate that letters one says "by": "plate"')
    elif any(own and lettered(own) in lettered(name) for own in (scientific, bird)):
        found.append(f'"notes" ({kind}): the lettered name holds a name of the card itself: such a plate is tied by its own lettering, '
                     f'and the note is left out')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    if not re.fullmatch(r'\d+', plate):
        found.append(f'"notes" ({kind}): "plate", the number the plate letters, in Arabic figures')
    elif not any(words.strip().rstrip('.') == plate for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that is the number {plate}: the '
                     f'number is the one the plate letters, as the record quotes it')
    if not heading:
        found.append(f'"notes" ({kind}): "heading", the heading of the one species under which the two books enter the plate')
    elif scientific and not holds_name(heading, scientific):
        found.append(f'"notes" ({kind}): the heading {note["heading"]!r} is not the card\'s scientific name, {scientific}: the form is for '
                     f'two books that enter the plate under the card\'s own name; under another name the tie needs a further step')
    own_volume = re.findall(r'\d+', text((record.get('pageSays') or {}).get('volume')))
    if roman_number(cited) is None:
        found.append(f'"notes" ({kind}): "cited", the volume\'s number as the two books give it: a Roman number in small letters')
    elif not own_volume:
        found.append(f'"notes" ({kind}): the record has no number of its volume ("pageSays.volume"): the sentence says that the two '
                     f'books give another volume\'s number than the record of the scan')
    elif roman_number(cited) == int(own_volume[0]):
        found.append(f'"notes" ({kind}): "cited" ({cited}) is the number of the record\'s own volume ({text(record["pageSays"]["volume"])}): '
                     f'the sentence of this form says that the two books give another volume\'s number than the record of the scan')
    pairs = note.get('machine', [])
    if 'machine' in note and not (isinstance(pairs, list) and pairs and all(
            isinstance(pair, list) and len(pair) == 2 and all(text(word) and ' ' not in text(word) for word in pair) for pair in pairs)):
        found.append(f'"notes" ({kind}): "machine", each word of a quoted line that a machine read with one letter another than the '
                     f'lettered caption has: pairs of the word as the text has it and the caption\'s word')
        pairs = []
    small = lambda word: unmarked(text(word).lower())
    for has, caption in pairs:
        if not read_for_one_letter(small(has), small(caption)):
            found.append(f'"notes" ({kind}): "machine": {has!r} and {caption!r} differ by more than ONE letter, marks over letters aside: '
                         f'a word that differs by more is another word, and a line with another caption enters another plate')
        elif not re.search(rf'(?<![^\W\d_]){re.escape(small(caption))}(?![^\W\d_])', small(name)):
            found.append(f'"notes" ({kind}): "machine": {caption!r} is no word of the lettered caption ({name!r})')
        elif sum(text(quote.get('words')).count(text(has)) for quote in note_quotes(note)) != 1:
            found.append(f'"notes" ({kind}): "machine": {has!r} stands in the quoted words '
                         f'{sum(text(quote.get("words")).count(text(has)) for quote in note_quotes(note))} times: the pair names ONE place of a quoted line')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    texts = sorted({text(quote.get('in')) for quote in quotes})
    following = note.get('next')
    if unquoted or not name or not re.fullmatch(r'\d+', plate) or not heading or roman_number(cited) is None or not item:
        pass
    elif not all('field' not in quote and scanned(text(quote.get('in'))) and scanned(text(quote.get('in'))) != item.group(1) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the texts of the scans of two printed books at the {ARCHIVE}, neither '
                     f'of them the plate\'s own, each with its address ("in") and no field, and of no other page')
    elif len(texts) != 2:
        found.append(f'"notes" ({kind}): the words quoted are of {len(texts)} text(s): the form is for a second book and a printed '
                     f'catalogue, the texts of two scans, and every quote has the address of its text')
    elif not (isinstance(following, list) and len(following) == 2 and all(isinstance(entry, dict) and set(entry) == {'in', 'words'}
              and text(entry['words']) for entry in following) and sorted(text(entry['in']) for entry in following) == texts
              and all(plain(text(entry['words'])) != plain(heading) for entry in following)):
        found.append(f'"notes" ({kind}): "next", for each of the two texts the heading that follows the heading of the one species '
                     f'there ("in", "words"): the check of the fetched files finds every quoted word between the two')
    else:
        def as_printed(words):
            for has, caption in pairs:
                words = words.replace(text(has), text(caption))
            return words
        tail = ' '.join(name.split()[1:])
        for address in texts:
            lines = [quote['words'] for quote in quotes if text(quote.get('in')) == address]
            other = next((words for words in lines if re.match(r'\d[\d ]*\.\s+[^\W\d_]', words) and not plain(words).startswith(plain(heading))), None)
            entering = [(words, after_the_work(words, record)) for words in lines if after_the_work(words, record) is not None]
            if not any(plain(words).startswith(plain(heading)) for words in lines):
                found.append(f'"notes" ({kind}): no words quoted from {address} begin with the heading ({heading!r}): the heading of '
                             f'the one species is quoted from each of the two books')
            elif other:
                found.append(f'"notes" ({kind}): {other!r} is another heading: the words quoted from a book are from under ONE heading, '
                             f'and a line from under another ties nothing')
            elif not entering:
                found.append(f'"notes" ({kind}): no line quoted from {address} cites the record\'s work, {text(record.get("work"))!r}, in a '
                             f'short form (words that begin its first two words): a book that cites another work enters another plate')
            else:
                words, rest = entering[0]
                volume = re.search(rf'(?<![^\W\d_])({ROMAN_NUMBER})(?![^\W\d_])', rest.lower())
                number = re.search(r'\d+', rest)
                if not number or number.group(0) != plate:
                    found.append(f'"notes" ({kind}): the line quoted from {address} cites the plate\'s number as '
                                 f'{number.group(0) if number else "none"}, and the plate letters {plate}: a line with another number '
                                 f'enters another plate')
                elif not volume or volume.group(1) != cited:
                    found.append(f'"notes" ({kind}): the line quoted from {address} gives the volume as '
                                 f'{volume.group(1) if volume else "none"}, and "cited" is {cited}: the volume\'s number is the one both '
                                 f'books give')
                elif not tail or not holds_by_letters(as_printed(words), tail):
                    found.append(f'"notes" ({kind}): the caption in the line quoted from {address} does not have {tail!r}, the lettered '
                                 f'caption\'s words after its first: a line with another caption enters another plate')
    beside = [said for said in NAMES_TIED_TO_THE_BIRD + (RACE_NOT_TOLD, NAME_WORD_UNSURE, NAME_TIE_PIECES, PRINTED_NAME_CUT_OFF,
                                                         NAME_TIE_FIGURE_NUMBER, ENGLISH_NAME_TIES) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") '
                     f'is tied to the card by no name')
    if 'nameOfAnother' in record or ('printedName' in record and lettered(text(record.get('printedName'))) != lettered(name)):
        found.append(f'"notes" ({kind}): the record gives another name as the one the plate prints '
                     f'("{"nameOfAnother" if "nameOfAnother" in record else "printedName"}"): beside this form it is the lettered name, or it is left out')
    if set(note) - {'kind', 'by', 'name', 'readings', 'plate', 'heading', 'cited', 'next', 'machine', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "by", "name", "readings", "plate", "heading", "cited", "next", "machine" and '
                     f'"quotes", and nothing else: no sentence on the tie, and none on the volumes, is typed into the note')
    return found


def catalogue_plate_problems(record, note, kinds):
    """A note on a name tied through a printed catalogue that enters the very plate (NAME_TIE_CATALOGUE_PLATE, answered
    on 17 December 2026), for a leaf of a book. Nobody settled such a tie by hand against a list of today, so every
    step of it is quoted, and none is inferred.

    "name" is the name under which the catalogue enters the plate, and "by" says what gives the plate that name: its
    own book ("book"), where no name was read on the plate. "plate" is the plate's number as the volume's list of
    plates letters it, and "list" has that list's line as each of two readers read it on the picture of its leaf
    ("in", "readings"). "heading" and "next" are the heading of the ONE species under which the catalogue cites the
    plate and the heading that follows its list of names. "first" is a name of that list which Wikispecies gives as
    the name the card's species was first described under. The words quoted ("quotes", each with "in" and no field)
    are of three places and no other: the text of the scan of ONE printed catalogue, which is not the plate's own
    book (the heading itself; the line that cites the plate's work under the name, with the plate's number; the line
    that holds the first name); the text of the scan of the plate's own book, which gives the plate the name; and the
    page Wikispecies has for the card's scientific name, which gives the first name as the protonym.

    What the refusals read, each field by its name: the cited work is held against "pageSays.creator", "work" and
    "date" of the record (work_not_cited()); the plate's number against "plate" and the two readings under "list";
    the names against the words quoted. That the catalogue's plate is this plate stays a judgement of the words
    quoted; the check of the fetched files finds every quoted word of the catalogue between the two headings there.
    The credit's sentence says under which name the catalogue enters the plate and what gives the plate that name,
    how the list reaches the card's bird, that the catalogue is quoted as a machine read its scan, that the last
    step rests on Wikispecies, and that no present-day authority was asked.
    """
    if note.get('by') == 'books':
        # one more form: a second book and a printed catalogue enter the plate under the card's scientific name
        return catalogue_two_books_problems(record, note, kinds)
    if note.get('by') == 'plate':
        # one more form: the plate letters the name itself, and the list holds the card's scientific name
        return catalogue_lettered_problems(record, note, kinds)
    kind, found = NAME_TIE_CATALOGUE_PLATE, []
    name, first, plate = text(note.get('name')), text(note.get('first')), text(note.get('plate'))
    heading, following = text(note.get('heading')), text(note.get('next'))
    scientific = text(record.get('scientific'))
    page = WIKISPECIES + scientific.replace(' ', '_')
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    scanned = lambda address: SCAN_TEXT.fullmatch(address).group(1) if SCAN_TEXT.fullmatch(address) else None
    own_text = lambda address: bool(item) and scanned(address) == item.group(1)
    if not from_a_book(record) or not item:
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose work, volume and plate a printed '
                     f'catalogue cites; a file of {COMMONS} is tied by its own page or by a catalogue\'s list ("{NAME_TIE_CATALOGUE}")')
    if not SCIENTIFIC_NAME.fullmatch(name) or len(name.split()) != 2:
        found.append(f'"notes" ({kind}): "name", the name under which the catalogue enters the plate: a scientific name of two words, '
                     f'which the credit gives')
    elif scientific and lettered(name) == lettered(scientific):
        found.append(f'"notes" ({kind}): {name!r} is the card\'s scientific name: a plate that its own book or a catalogue gives the '
                     f'card\'s name is tied plainly ("{NAME_TIE_BOOK}"), and this note is for a plate under another name')
    if note.get('by') != 'book':
        found.append(f'"notes" ({kind}): "by", what gives the plate the name under which the catalogue enters it: "book", the plate\'s '
                     f'own book, where no name was read on the plate; a plate that letters the name itself says "plate", and has a form of its own')
    if not SCIENTIFIC_NAME.fullmatch(first) or len(first.split()) != 2:
        found.append(f'"notes" ({kind}): "first", a name of the catalogue\'s list, a scientific name of two words, which Wikispecies '
                     f'gives as the name the card\'s species was first described under')
    elif lettered(first) in (lettered(scientific), lettered(name)):
        found.append(f'"notes" ({kind}): {first!r} is the card\'s scientific name or the name the catalogue enters the plate under: '
                     f'"first" is another name of the same list')
    listed = note.get('list') if isinstance(note.get('list'), dict) else {}
    readings = listed.get('readings')
    readings = [text(reading) for reading in readings] if isinstance(readings, list) else []
    if not re.fullmatch(r'\d+|[IVXLC]+', plate):
        found.append(f'"notes" ({kind}): "plate", the plate\'s number as the volume\'s list of plates letters it: Arabic figures, or a '
                     f'Roman number in capitals')
    elif not (isinstance(note.get('list'), dict) and set(listed) == {'in', 'readings'} and len(readings) == 2 and all(readings)):
        found.append(f'"notes" ({kind}): "list", the line of the volume\'s list of plates: the address of the picture of that leaf '
                     f'("in") and the line as each of two readers read it there ("readings"), and nothing else')
    else:
        picture = re.fullmatch(r'https://[\w.-]+\.archive\.org/BookReader/BookReaderImages\.php\?id=([\w.-]+)&\S+', text(listed.get('in')))
        if not picture or not item or picture.group(1) != item.group(1):
            found.append(f'"notes" ({kind}): "list" is read on the picture of a leaf of the plate\'s own book in the {ARCHIVE}\'s book '
                         f'reader ("in"): a list of plates of another volume than the record\'s gives this plate no number')
        if plain(readings[0]) != plain(readings[1]):
            found.append(f'"notes" ({kind}): the two readings of the list\'s line differ ({readings[0]!r} and {readings[1]!r}): the '
                         f'plate\'s number is the one both readers read')
        elif name and not holds_by_letters(readings[0], name):
            found.append(f'"notes" ({kind}): the line of the list of plates does not hold {name!r}: the number of another name\'s plate '
                         f'is not this plate\'s')
        elif not re.search(rf'(?<![^\W_]){re.escape(plate)}\W*$', readings[0], re.IGNORECASE):
            found.append(f'"notes" ({kind}): the line of the list of plates does not end with {plate}, the number the note gives the '
                         f'plate: the number is the one the volume\'s list of plates gives')
    if not heading or not following or heading == following:
        found.append(f'"notes" ({kind}): "heading" and "next", the heading of the one species under which the catalogue cites the '
                     f'plate and the heading that follows its list of names, as they stand in the text of the catalogue\'s scan')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    plain_in = lambda quote: 'field' not in quote and text(quote.get('in'))
    wikispecies = [quote for quote in quotes if plain_in(quote) == page]
    book = [quote for quote in quotes if plain_in(quote) and own_text(text(quote.get('in')))]
    printed = [quote for quote in quotes if plain_in(quote) and SCAN_TEXT.fullmatch(text(quote.get('in'))) and quote not in book]
    if unquoted or not scientific or not SCIENTIFIC_NAME.fullmatch(name) or not SCIENTIFIC_NAME.fullmatch(first) or not heading or not following:
        pass
    elif len(wikispecies) + len(book) + len(printed) != len(quotes):
        stray = next(quote for quote in quotes if quote not in wikispecies and quote not in book and quote not in printed)
        found.append(f'"notes" ({kind}): the words quoted are of the text of a printed catalogue\'s scan at the {ARCHIVE}, of the text of '
                     f'the scan of the plate\'s own book and of the page Wikispecies has for the card\'s scientific name ({page}), each '
                     f'with its address ("in") and no field, and of no other page: {text(stray.get("in")) or repr(stray)} is none of the three')
    elif len({quote['in'] for quote in printed}) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len({quote["in"] for quote in printed})} texts of a catalogue\'s scan: '
                     f'the note is for ONE printed catalogue, which is not the plate\'s own book, and every quote of it has the '
                     f'address of the same text')
    elif not any(plain(quote['words']) == plain(heading) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue are its heading ({heading!r}): the heading of the one '
                     f'species is quoted')
    elif any(plain(quote['words']) != plain(heading) and (plain(quote['words']) == plain(following) or re.match(r'\d[\d ]*\.\s', quote['words']))
             for quote in printed):
        second = next(quote['words'] for quote in printed if plain(quote['words']) != plain(heading)
                      and (plain(quote['words']) == plain(following) or re.match(r'\d[\d ]*\.\s', quote['words'])))
        found.append(f'"notes" ({kind}): {second!r} is a heading itself: the words quoted from the catalogue are from under ONE '
                     f'heading, and a line from under the next ties nothing')
    elif any(holds_name(quote['words'], scientific) for quote in printed):
        found.append(f'"notes" ({kind}): the catalogue\'s words hold {scientific}, the card\'s scientific name: the list then reaches the '
                     f'card\'s bird by that name, and "first" and the step through Wikispecies are left out')
    elif not any(holds_by_letters(quote['words'], name) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {name!r} by their letters: the line that cites the '
                     f'plate\'s work under that name is quoted')
    elif all(work_not_cited(quote['words'], record) for quote in printed if holds_by_letters(quote['words'], name)):
        why = next(work_not_cited(quote['words'], record) for quote in printed if holds_by_letters(quote['words'], name))
        found.append(f'"notes" ({kind}): the line quoted with {name!r} does not cite the record\'s work: {why}. A catalogue that cites '
                     f'another work under the name enters another plate')
    elif re.fullmatch(r'\d+|[IVXLC]+', plate) and not any(
            plate.lower() in cited_plates(quote['words']) for quote in printed
            if holds_by_letters(quote['words'], name) and not work_not_cited(quote['words'], record)):
        found.append(f'"notes" ({kind}): the line that cites the record\'s work under {name!r} does not cite plate {plate} ("pl. '
                     f'{plate.lower()}"), the number the volume\'s list of plates gives this plate: the catalogue enters another plate')
    elif not any(holds_name(quote['words'], first) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {first!r} as a whole name: the first name is quoted '
                     f'from the same list')
    elif not wikispecies:
        found.append(f'"notes" ({kind}): no words are quoted from the page Wikispecies has for {scientific} ("in": {page}): the last '
                     f'step of the tie is that page\'s, and it is quoted')
    elif not any(re.search(rf'(?<![^\W\d_]){re.escape(first)}(?![^\W\d_])', quote['words']) and PROTONYM in quote['words'].lower() for quote in wikispecies):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not hold {first!r} letter '
                     f'for letter as the protonym, the name the species was first described under: the list\'s first name ties '
                     f'nothing otherwise')
    elif not any(holds_by_letters(quote['words'], name) for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book hold {name!r} by their letters: where '
                     f'the note says that the plate\'s own book gives it the name ("by": "book"), the book\'s words are quoted')
    beside = [said for said in NAMES_TIED_TO_THE_BIRD + (RACE_NOT_TOLD, NAME_WORD_UNSURE, NAME_TIE_PIECES) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") '
                     f'is tied to the card by no name')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the note says under which name a catalogue enters the plate, a name its own book gives it '
                     f'where none was read on the plate: beside "{"printedName" if "printedName" in record else "nameOfAnother"}", '
                     f'a name that was read on the plate, it is left out')
    if set(note) - {'kind', 'name', 'by', 'first', 'plate', 'list', 'heading', 'next', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "by", "first", "plate", "list", "heading", "next" and "quotes", and nothing '
                     f'else: no sentence on the tie is typed into the note')
    return found


def read_for_one_letter(has, printed):
    """Whether a machine's reading ("has") is the printed word ("printed") but for ONE letter of it, in whose place
    the machine gave one or two signs ("K" for "N", "tt" for "u"). Everything before that letter and everything after
    it is the same, sign for sign."""
    if has == printed:
        return False
    start = 0
    while start < min(len(has), len(printed)) and has[start] == printed[start]:
        start += 1
    end = 0
    while end < min(len(has), len(printed)) - start and has[-1 - end] == printed[-1 - end]:
        end += 1
    return len(printed) - start - end == 1 and len(has) - start - end in (1, 2) and printed[start].isalpha()


def catalogue_lettered_problems(record, note, kinds):
    """One more form of a note on a name tied through a printed catalogue that enters the very plate
    (NAME_TIE_CATALOGUE_PLATE, answered on 17 December 2026): for a leaf of a book that letters the name itself
    ("by": "plate"), where the list of names under the catalogue's one heading holds the card's scientific name. The
    form for a leaf on which no name was read ("by": "book", catalogue_plate_problems()) stands as it is.

    "name" is the name the plate letters, under which the catalogue enters the plate, and "readings" are the plate's
    lettering as each of two readers read it: alike, with the name in them, and with no figure, for the plate bears
    no number. The record quotes that lettering as read on the plate ("read.name", "on": "plate"). "plate" is the
    plate's number as the volume's list of plates letters it, and "list" has that list's line as each of two readers
    read it on the picture of its leaf ("in", "readings"): alike, with the name's second word in it (such a list can
    give the genus by a dash for the line above) and the number at its end. "heading" and "next" are the heading of
    the ONE species under which the catalogue cites the plate and the heading that follows its list of names.

    The words quoted ("quotes", each with "in" and no field) are of two places and no other: the text of the scan of
    ONE printed catalogue, which is not the plate's own book (the heading itself; the line that cites the plate's work
    under the name, with the plate's number; a line of the same list that holds the card's scientific name as a
    whole name); and, where the note has them, the text of the scan of the plate's own book. No first name is given
    and no page of Wikispecies is quoted: the list reaches the card's bird by the card's own name.

    A machine can read a letter of the catalogue's line as another ("B. K. Am." for "B. N. Am."). "machine" then has
    a pair for each such place: the words as the text of the scan has them, which stand in the catalogue's quoted
    words once, and the words as they are printed, which are the same but for ONE letter (read_for_one_letter()). The
    cited work, the name and the card's scientific name are held against the quoted words with those places read as
    printed; the check of the fetched files finds the words as the text has them. That such a place is a machine's
    misreading stays a judgement, written down in the note, and the credit says that the catalogue is quoted as a
    machine read its scan.

    The credit's sentence says which name the plate letters, that a printed catalogue enters this plate under that
    name in the list of names under the heading of one species, that the same list has the card's scientific name,
    that the plate bears no number and its number is from its volume's list of plates, that the catalogue is quoted
    as a machine read its scan, and that no present-day authority was asked. A name that was first given to another
    bird is said by the record's own field ("nameOfAnother"), which may stand beside this form where it is the
    lettered name.
    """
    kind, found = NAME_TIE_CATALOGUE_PLATE, []
    name, plate = text(note.get('name')), text(note.get('plate'))
    heading, following = text(note.get('heading')), text(note.get('next'))
    scientific = text(record.get('scientific'))
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    scanned = lambda address: SCAN_TEXT.fullmatch(address).group(1) if SCAN_TEXT.fullmatch(address) else None
    own_text = lambda address: bool(item) and scanned(address) == item.group(1)
    if not from_a_book(record) or not item:
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose work, volume and plate a printed '
                     f'catalogue cites; a file of {COMMONS} is tied by its own page or by a catalogue\'s list ("{NAME_TIE_CATALOGUE}")')
    named = bool(SCIENTIFIC_NAME.fullmatch(name)) and len(name.split()) == 2
    if not named:
        found.append(f'"notes" ({kind}): "name", the name the plate letters, under which the catalogue enters the plate: a scientific '
                     f'name of two words, which the credit gives')
    elif scientific and lettered(name) == lettered(scientific):
        found.append(f'"notes" ({kind}): {name!r} is the card\'s scientific name: a plate that letters the card\'s name needs no tie, '
                     f'and this note is for a plate that letters another name')
    if 'first' in note:
        found.append(f'"notes" ({kind}): "first" is for a list that reaches the card\'s bird by a first name ("by": "book"); where the '
                     f'plate letters the name ("by": "plate") the catalogue\'s list holds the card\'s scientific name itself, and no '
                     f'first name is given')
    # The plate's lettering, as two readers read it.
    lettering = note.get('readings')
    lettering = [text(reading) for reading in lettering] if isinstance(lettering, list) else []
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if len(lettering) != 2 or not all(lettering):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings')
    elif plain(lettering[0]) != plain(lettering[1]):
        found.append(f'"notes" ({kind}): the two readings of the plate\'s lettering differ ({lettering[0]!r} and {lettering[1]!r}): '
                     f'the name the credit gives is the one both readers read')
    elif named and not holds_by_letters(lettering[0], name):
        found.append(f'"notes" ({kind}): the readings of the plate\'s lettering do not hold {name!r} by their letters: "name" is the '
                     f'name the plate letters')
    elif re.search(r'\d', lettering[0]):
        found.append(f'"notes" ({kind}): a reading of the plate\'s lettering has a figure ({lettering[0]!r}): the form is for a plate '
                     f'that bears no number, whose number is from its volume\'s list of plates')
    elif not any(plain(lettering[0]) in plain(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" does not quote {lettering[0]!r} as read on the plate ("on": "plate"): the name '
                     f'the note gives is the one the record quotes from the plate')
    # The plate's number, from the volume's list of plates.
    listed = note.get('list') if isinstance(note.get('list'), dict) else {}
    readings = listed.get('readings')
    readings = [text(reading) for reading in readings] if isinstance(readings, list) else []
    if not re.fullmatch(r'\d+|[IVXLC]+', plate):
        found.append(f'"notes" ({kind}): "plate", the plate\'s number as the volume\'s list of plates letters it: Arabic figures, or a '
                     f'Roman number in capitals')
    elif not (isinstance(note.get('list'), dict) and set(listed) == {'in', 'readings'} and len(readings) == 2 and all(readings)):
        found.append(f'"notes" ({kind}): "list", the line of the volume\'s list of plates: the address of the picture of that leaf '
                     f'("in") and the line as each of two readers read it there ("readings"), and nothing else')
    else:
        picture = LEAF_PICTURE.fullmatch(text(listed.get('in')))
        if not picture or not item or picture.group(1) != item.group(1):
            found.append(f'"notes" ({kind}): "list" is read on the picture of a leaf of the plate\'s own book in the {ARCHIVE}\'s book '
                         f'reader ("in"): a list of plates of another volume than the record\'s gives this plate no number')
        if plain(readings[0]) != plain(readings[1]):
            found.append(f'"notes" ({kind}): the two readings of the list\'s line differ ({readings[0]!r} and {readings[1]!r}): the '
                         f'plate\'s number is the one both readers read')
        elif named and not holds_name(readings[0], name.split()[1]):
            found.append(f'"notes" ({kind}): the line of the list of plates does not hold {name.split()[1]!r}, the second word of the '
                         f'name the plate letters, as a whole word: the number of another name\'s plate is not this plate\'s')
        elif not re.search(rf'(?<![^\W_]){re.escape(plate)}\W*$', readings[0], re.IGNORECASE):
            found.append(f'"notes" ({kind}): the line of the list of plates does not end with {plate}, the number the note gives the '
                         f'plate: the number is the one the volume\'s list of plates gives')
    if not heading or not following or heading == following:
        found.append(f'"notes" ({kind}): "heading" and "next", the heading of the one species under which the catalogue cites the '
                     f'plate and the heading that follows its list of names, as they stand in the text of the catalogue\'s scan')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    plain_in = lambda quote: 'field' not in quote and text(quote.get('in'))
    book = [quote for quote in quotes if plain_in(quote) and own_text(text(quote.get('in')))]
    printed = [quote for quote in quotes if plain_in(quote) and SCAN_TEXT.fullmatch(text(quote.get('in'))) and quote not in book]
    # A place that a machine read with one letter another: the words as the text has them, and as they are printed.
    pairs, misread = note.get('machine', []), []
    if 'machine' in note and not (isinstance(pairs, list) and pairs and all(
            isinstance(pair, list) and len(pair) == 2 and all(isinstance(each, str) and each.strip() for each in pair) for pair in pairs)):
        found.append(f'"notes" ({kind}): "machine", each place of the catalogue\'s quoted words that a machine read with one letter '
                     f'another: a pair, the words as the text of the scan has them and the words as they are printed')
        pairs = []
    for has, as_printed in pairs:
        if not read_for_one_letter(has, as_printed):
            found.append(f'"notes" ({kind}): "machine": {has!r} and {as_printed!r} differ by more than ONE letter of the printed words, '
                         f'in whose place a machine gave one or two signs: a place that differs by more is another word, and '
                         f'nothing is read into it')
        elif sum(quote['words'].count(has) for quote in printed) != 1:
            found.append(f'"notes" ({kind}): "machine": {has!r} stands in the words quoted from the catalogue '
                         f'{sum(quote["words"].count(has) for quote in printed)} times, not once: a pair names ONE place of the '
                         f'quoted words, as the text of the scan has it')
        else:
            misread.append((has, as_printed))
    def as_printed_words(words):
        for has, as_printed in misread:
            words = words.replace(has, as_printed)
        return words
    if unquoted or not scientific or not named or not heading or not following:
        pass
    elif len(book) + len(printed) != len(quotes):
        stray = next(quote for quote in quotes if quote not in book and quote not in printed)
        found.append(f'"notes" ({kind}): the words quoted are of the text of a printed catalogue\'s scan at the {ARCHIVE} and of the '
                     f'text of the scan of the plate\'s own book, each with its address ("in") and no field, and of no other page: '
                     f'{text(stray.get("in")) or repr(stray)} is neither (where the plate letters the name, the list holds the '
                     f'card\'s scientific name itself, and no page of Wikispecies is quoted)')
    elif len({quote['in'] for quote in printed}) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len({quote["in"] for quote in printed})} texts of a catalogue\'s scan: '
                     f'the note is for ONE printed catalogue, which is not the plate\'s own book, and every quote of it has the '
                     f'address of the same text')
    elif not any(plain(quote['words']) == plain(heading) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue are its heading ({heading!r}): the heading of the one '
                     f'species is quoted')
    elif any(plain(quote['words']) != plain(heading) and (plain(quote['words']) == plain(following) or re.match(r'\d[\d ]*\.\s', quote['words']))
             for quote in printed):
        second = next(quote['words'] for quote in printed if plain(quote['words']) != plain(heading)
                      and (plain(quote['words']) == plain(following) or re.match(r'\d[\d ]*\.\s', quote['words'])))
        found.append(f'"notes" ({kind}): {second!r} is a heading itself: the words quoted from the catalogue are from under ONE '
                     f'heading, and a line from under the next ties nothing')
    elif not any(holds_by_letters(as_printed_words(quote['words']), name) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {name!r} by their letters: the line that cites the '
                     f'plate\'s work under that name is quoted')
    elif all(work_not_cited(as_printed_words(quote['words']), record) for quote in printed if holds_by_letters(as_printed_words(quote['words']), name)):
        why = next(work_not_cited(as_printed_words(quote['words']), record) for quote in printed if holds_by_letters(as_printed_words(quote['words']), name))
        found.append(f'"notes" ({kind}): the line quoted with {name!r} does not cite the record\'s work: {why}. A catalogue that cites '
                     f'another work under the name enters another plate')
    elif re.fullmatch(r'\d+|[IVXLC]+', plate) and not any(
            plate.lower() in cited_plates(quote['words']) for quote in printed
            if holds_by_letters(as_printed_words(quote['words']), name) and not work_not_cited(as_printed_words(quote['words']), record)):
        found.append(f'"notes" ({kind}): the line that cites the record\'s work under {name!r} does not cite plate {plate} ("pl. '
                     f'{plate.lower()}"), the number the volume\'s list of plates gives this plate: the catalogue enters another plate')
    elif not any(holds_name(as_printed_words(quote['words']), scientific) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {scientific}, the card\'s scientific name, as a whole '
                     f'name: where the plate letters the name ("by": "plate"), the list of names under the one heading reaches '
                     f'the card\'s bird by the card\'s own name, and the line that has it is quoted')
    beside = [said for said in NAMES_TIED_TO_THE_BIRD + (RACE_NOT_TOLD, NAME_WORD_UNSURE, NAME_TIE_PIECES, PRINTED_NAME_CUT_OFF) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") '
                     f'is tied to the card by no name')
    for field in ('printedName', 'nameOfAnother'):
        if field in record and named and lettered(text(record.get(field))) != lettered(name):
            found.append(f'"notes" ({kind}): "{field}" is {text(record.get(field))!r}, and the note says that the plate letters {name!r}: '
                         f'the name the record gives as read on the plate is the one the note ties')
    if set(note) - {'kind', 'name', 'by', 'readings', 'plate', 'list', 'heading', 'next', 'machine', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "by", "readings", "plate", "list", "heading", "next", "machine" and '
                     f'"quotes", and nothing else: no sentence on the tie is typed into the note')
    return found


# The volume on a title page ("VOLUME II."), and the edition a catalogue's line names ("2nd ed.").
VOLUME_ON_A_TITLE = re.compile(r'vol(?:ume|\.)?\s*([IVXLC]+)\.?', re.IGNORECASE)
EDITION_IN_A_LINE = re.compile(r'(?<![^\W_])(\d+)(?:st|nd|rd|th)\s+ed\.', re.IGNORECASE)
EDITIONS_IN_WORDS = {'1': 'first', '2': 'second', '3': 'third', '4': 'fourth', '5': 'fifth', '6': 'sixth'}


def catalogue_volume_problems(record, note, kinds):
    """One more form of a note on a name tied through a printed catalogue that enters the very plate
    (NAME_TIE_CATALOGUE_PLATE, answered on 17 December 2026): for a leaf of a book that letters the name itself and
    bears no number, where the volume's own list of plates gives it none either. The catalogue's list of names under
    the heading of ONE species has the lettered name and cites the plate's work in the run of those who used that
    name, with its volume; the same list holds the card's scientific name. The two forms that are held by the plate's
    number (catalogue_plate_problems() and catalogue_lettered_problems()) stand as they are; this form is the one
    whose note has "volume", and it has neither "plate" nor "list".

    "name" is the name the plate letters and "readings" are the plate's lettering as each of two readers read it:
    alike, with the name in them, and with no figure. The record quotes that lettering as read on the plate
    ("read.name", "on": "plate"). "volume" is the volume's number as the title page of the plate's own book letters
    it, a Roman number in capitals; where the record of the book gives the volume ("pageSays.volume"), it is the same
    number. "heading" and "next" are the heading of the ONE species under which the catalogue has the name and the
    heading that follows its list of names.

    The words quoted ("quotes", each with "in" and no field) are of two places and no other. Of the text of the scan
    of ONE printed catalogue, which is not the plate's own book: the heading itself; a line that holds the lettered
    name; a line that cites the record's work (work_not_cited()) with the note's volume; and a line that holds the
    card's scientific name as a whole name. And of the text of the scan of the plate's own book: words that hold the
    lettered name (the volume's list of plates, which gives it no number); the volume as its title page letters it;
    and, where the catalogue's line names an edition ("2nd ed."), the title page's words for that edition.

    "machine" names each place of the catalogue's quoted words that a machine read with one letter another, as in
    the form before (read_for_one_letter()).

    The number of the plate that the catalogue's line cites is held against nothing: the plate bears none and its
    volume's list of plates gives none. So the credit's sentence says which name the plate letters, that a printed
    catalogue has that name in the list of names under the heading of one species and cites the plate's work there
    with its volume, that the same list has the card's scientific name, that the plate bears no number and the
    number of the plate the catalogue cites was held against none, that the catalogue is quoted as a machine read its
    scan, and that no present-day authority was asked. It does not say that the catalogue's plate is this plate.
    """
    kind, found = NAME_TIE_CATALOGUE_PLATE, []
    name, volume = text(note.get('name')), text(note.get('volume'))
    heading, following = text(note.get('heading')), text(note.get('next'))
    scientific = text(record.get('scientific'))
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    scanned = lambda address: SCAN_TEXT.fullmatch(address).group(1) if SCAN_TEXT.fullmatch(address) else None
    own_text = lambda address: bool(item) and scanned(address) == item.group(1)
    if not from_a_book(record) or not item:
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose work, volume and plate a printed '
                     f'catalogue cites; a file of {COMMONS} is tied by its own page or by a catalogue\'s list ("{NAME_TIE_CATALOGUE}")')
    if note.get('by') != 'plate':
        found.append(f'"notes" ({kind}): "volume" is for a plate that letters the name itself ("by": "plate") and bears no number: '
                     f'the catalogue cites its work with its volume')
    named = bool(SCIENTIFIC_NAME.fullmatch(name)) and len(name.split()) == 2
    if not named:
        found.append(f'"notes" ({kind}): "name", the name the plate letters, which the catalogue has in its list of names: a '
                     f'scientific name of two words, which the credit gives')
    elif scientific and lettered(name) == lettered(scientific):
        found.append(f'"notes" ({kind}): {name!r} is the card\'s scientific name: a plate that letters the card\'s name needs no tie, '
                     f'and this note is for a plate that letters another name')
    for field in ('first', 'plate', 'list'):
        if field in note:
            found.append(f'"notes" ({kind}): "{field}" is not given beside "volume": the form is for a plate that bears no number and '
                         f'whose volume\'s list of plates gives it none, so that the catalogue\'s line is held by the work and its '
                         f'volume; a plate whose number the list of plates gives has "plate" and "list" and no "volume"')
    # The plate's lettering, as two readers read it.
    lettering = note.get('readings')
    lettering = [text(reading) for reading in lettering] if isinstance(lettering, list) else []
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if len(lettering) != 2 or not all(lettering):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings')
    elif plain(lettering[0]) != plain(lettering[1]):
        found.append(f'"notes" ({kind}): the two readings of the plate\'s lettering differ ({lettering[0]!r} and {lettering[1]!r}): '
                     f'the name the credit gives is the one both readers read')
    elif named and not holds_by_letters(lettering[0], name):
        found.append(f'"notes" ({kind}): the readings of the plate\'s lettering do not hold {name!r} by their letters: "name" is the '
                     f'name the plate letters')
    elif re.search(r'\d', lettering[0]):
        found.append(f'"notes" ({kind}): a reading of the plate\'s lettering has a figure ({lettering[0]!r}): the form is for a plate '
                     f'that bears no number')
    elif not any(plain(lettering[0]) in plain(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" does not quote {lettering[0]!r} as read on the plate ("on": "plate"): the name '
                     f'the note gives is the one the record quotes from the plate')
    # The volume, as the title page of the plate's own book letters it.
    numbered = bool(re.fullmatch(r'[IVXLC]+', volume))
    recorded = text((record.get('pageSays') or {}).get('volume'))
    if not numbered:
        found.append(f'"notes" ({kind}): "volume", the volume\'s number as the title page of the plate\'s own book letters it: a Roman '
                     f'number in capitals')
    elif recorded.isdigit() and int(recorded) != roman_value(volume):
        found.append(f'"notes" ({kind}): "volume" is {volume}, and the record of the book gives volume {recorded} ("pageSays.volume"): '
                     f'the catalogue\'s line is held by the volume the record\'s book is')
    if not heading or not following or heading == following:
        found.append(f'"notes" ({kind}): "heading" and "next", the heading of the one species under which the catalogue has the '
                     f'name and the heading that follows its list of names, as they stand in the text of the catalogue\'s scan')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    plain_in = lambda quote: 'field' not in quote and text(quote.get('in'))
    book = [quote for quote in quotes if plain_in(quote) and own_text(text(quote.get('in')))]
    printed = [quote for quote in quotes if plain_in(quote) and SCAN_TEXT.fullmatch(text(quote.get('in'))) and quote not in book]
    # A place that a machine read with one letter another: the words as the text has them, and as they are printed.
    pairs, misread = note.get('machine', []), []
    if 'machine' in note and not (isinstance(pairs, list) and pairs and all(
            isinstance(pair, list) and len(pair) == 2 and all(isinstance(each, str) and each.strip() for each in pair) for pair in pairs)):
        found.append(f'"notes" ({kind}): "machine", each place of the catalogue\'s quoted words that a machine read with one letter '
                     f'another: a pair, the words as the text of the scan has them and the words as they are printed')
        pairs = []
    for has, as_printed in pairs:
        if not read_for_one_letter(has, as_printed):
            found.append(f'"notes" ({kind}): "machine": {has!r} and {as_printed!r} differ by more than ONE letter of the printed words, '
                         f'in whose place a machine gave one or two signs: a place that differs by more is another word, and '
                         f'nothing is read into it')
        elif sum(quote['words'].count(has) for quote in printed) != 1:
            found.append(f'"notes" ({kind}): "machine": {has!r} stands in the words quoted from the catalogue '
                         f'{sum(quote["words"].count(has) for quote in printed)} times, not once: a pair names ONE place of the '
                         f'quoted words, as the text of the scan has it')
        else:
            misread.append((has, as_printed))
    def as_printed_words(words):
        for has, as_printed in misread:
            words = words.replace(has, as_printed)
        return words
    lines = [as_printed_words(quote['words']) for quote in printed]
    citing = [line for line in lines if not work_not_cited(line, record)]
    cites_volume = lambda line: bool(re.search(rf'(?<![^\W_]){re.escape(volume.lower())}\.(?![^\W_])', line.lower()))
    if unquoted or not scientific or not named or not numbered or not heading or not following:
        pass
    elif len(book) + len(printed) != len(quotes):
        stray = next(quote for quote in quotes if quote not in book and quote not in printed)
        found.append(f'"notes" ({kind}): the words quoted are of the text of a printed catalogue\'s scan at the {ARCHIVE} and of the '
                     f'text of the scan of the plate\'s own book, each with its address ("in") and no field, and of no other page: '
                     f'{text(stray.get("in")) or repr(stray)} is neither (the list holds the card\'s scientific name itself, and no '
                     f'page of Wikispecies is quoted)')
    elif len({quote['in'] for quote in printed}) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len({quote["in"] for quote in printed})} texts of a catalogue\'s scan: '
                     f'the note is for ONE printed catalogue, which is not the plate\'s own book, and every quote of it has the '
                     f'address of the same text')
    elif not any(plain(quote['words']) == plain(heading) for quote in printed):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue are its heading ({heading!r}): the heading of the one '
                     f'species is quoted')
    elif any(plain(quote['words']) != plain(heading) and (plain(quote['words']) == plain(following) or re.match(r'\d[\d ]*\.\s', quote['words']))
             for quote in printed):
        second = next(quote['words'] for quote in printed if plain(quote['words']) != plain(heading)
                      and (plain(quote['words']) == plain(following) or re.match(r'\d[\d ]*\.\s', quote['words'])))
        found.append(f'"notes" ({kind}): {second!r} is a heading itself: the words quoted from the catalogue are from under ONE '
                     f'heading, and a line from under the next ties nothing')
    elif not any(holds_by_letters(line, name) for line in lines):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {name!r} by their letters: the line of its list of '
                     f'names that has the name the plate letters is quoted')
    elif not citing:
        surname = text((record.get('pageSays') or {}).get('creator')).split(',')[0].strip()
        why = work_not_cited(next((line for line in lines if surname and surname in line), lines[-1]), record)
        found.append(f'"notes" ({kind}): no line quoted from the catalogue cites the record\'s work: {why}. A catalogue that cites '
                     f'another work under the name enters another plate')
    elif not any(cites_volume(line) for line in citing):
        found.append(f'"notes" ({kind}): the line that cites the record\'s work does not cite volume {volume} ("{volume.lower()}."), '
                     f'the volume the note gives: a plate of another volume of the work is another plate')
    elif not any(VOLUME_ON_A_TITLE.fullmatch(quote['words'].strip()) and VOLUME_ON_A_TITLE.fullmatch(quote['words'].strip()).group(1).upper() == volume
                 for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book are its volume as the title page '
                     f'letters it ("VOLUME {volume}."): "volume" is the number that page gives')
    elif not any(holds_by_letters(quote['words'], name) for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book hold {name!r} by their letters: the '
                     f'line of the volume\'s list of plates that has the lettered name is quoted')
    elif not any(holds_name(line, scientific) for line in lines):
        found.append(f'"notes" ({kind}): no words quoted from the catalogue hold {scientific}, the card\'s scientific name, as a whole '
                     f'name: the list of names under the one heading reaches the card\'s bird by the card\'s own name, and the '
                     f'line that has it is quoted')
    else:
        for line in citing:
            edition = EDITION_IN_A_LINE.search(line)
            if edition and not any(re.search(rf'(?<![^\W_]){EDITIONS_IN_WORDS.get(edition.group(1), "~")}\s+edition(?![^\W_])', quote['words'], re.IGNORECASE)
                                   for quote in book):
                found.append(f'"notes" ({kind}): the line that cites the record\'s work names an edition ({edition.group(0)!r}), and no '
                             f'words quoted from the text of the plate\'s own book say which edition it is '
                             f'("{EDITIONS_IN_WORDS.get(edition.group(1), "that")} edition"): a plate of another edition is another plate')
                break
    beside = [said for said in NAMES_TIED_TO_THE_BIRD + (RACE_NOT_TOLD, NAME_WORD_UNSURE, NAME_TIE_PIECES, PRINTED_NAME_CUT_OFF) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") '
                     f'is tied to the card by no name')
    for field in ('printedName', 'nameOfAnother'):
        if field in record and named and lettered(text(record.get(field))) != lettered(name):
            found.append(f'"notes" ({kind}): "{field}" is {text(record.get(field))!r}, and the note says that the plate letters {name!r}: '
                         f'the name the record gives as read on the plate is the one the note ties')
    if set(note) - {'kind', 'name', 'by', 'readings', 'volume', 'heading', 'next', 'machine', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "by", "readings", "volume", "heading", "next", "machine" and "quotes", and '
                     f'nothing else: no sentence on the tie is typed into the note, and no number of the plate')
    return found


def read_on_a_leaf(kind, note, field, what, item):
    """A line that two readers read on the picture of a leaf of the plate's own book: the note's field has the address of
    that picture in the Internet Archive's book reader ("in") and the line as each of the two read it ("readings"),
    alike. Gives what is wrong with it, and the line where both readers read it alike."""
    held = note.get(field)
    readings = held.get('readings') if isinstance(held, dict) else None
    readings = [text(reading) for reading in readings] if isinstance(readings, list) else []
    if not (isinstance(held, dict) and set(held) == {'in', 'readings'} and len(readings) == 2 and all(readings)):
        return [f'"notes" ({kind}): "{field}", {what}: the address of the picture of that leaf ("in") and the line as each of two '
                f'readers read it there ("readings"), and nothing else'], None
    found = []
    picture = LEAF_PICTURE.fullmatch(text(held.get('in')))
    if not picture or not item or picture.group(1) != item.group(1):
        found.append(f'"notes" ({kind}): "{field}" is read on the picture of a leaf of the plate\'s own book in the {ARCHIVE}\'s book '
                     f'reader ("in"): a leaf of another volume than the record\'s says nothing of this plate')
    if plain(readings[0]) != plain(readings[1]):
        return found + [f'"notes" ({kind}): the two readings under "{field}" differ ({readings[0]!r} and {readings[1]!r}): the line '
                        f'is the one both readers read'], None
    return found, readings[0]


def name_cut_off_problems(record, note, kinds):
    """A note on a printed name that the scan cuts off (PRINTED_NAME_CUT_OFF, answered on 17 December 2026), for a leaf
    of a book. The scan ends above the foot of the plate's title, and what is left of its letters settles no word.

    "readings" is what is left of the title as each of two readers read it, alike, every letter that its rest does
    not settle in square brackets: every word of it has such a letter. "name" is the scientific name with which the
    leaf of text beside the plate is headed, and "called" the English name of that heading, where it has one; "leaf"
    has the heading as each of two readers read it on the picture of that leaf. "plate" is the plate's number, and
    "list" the line of the volume's list of plates as each of two readers read it on the picture of its leaf. The
    words quoted ("quotes", each with "in" and no field) are of the text of the scan of the plate's own book and of
    no other page: the heading as a machine read it, the words of that leaf that speak of its plate ("says", which is
    one quote, whole), and the list's line. How the name reaches the card's bird is another note's.

    What the refusals read: a name read on the plate is looked for under "read.name" ("on": "plate"), under
    "printedName" and under "nameOfAnother", the three places where the pack's records keep one; the volume is the
    record's own ("source.page"), against which the two pictures and the text are held.
    The credit's sentence says that the scan cuts off the name printed under the plate, that what is left of its
    letters settles no word, how the leaf of text beside the plate is headed and what it says of its plate, which
    number the book's list of plates gives that name, that the book is quoted as a machine read its scan, and that
    the plate's own title was not read. The import's sentence on a leaf's printed name gains one case by this kind: a
    leaf whose record carries the note stands without a name quoted as read on the plate.
    """
    kind, found = PRINTED_NAME_CUT_OFF, []
    name, called, says, plate = text(note.get('name')), text(note.get('called')), text(note.get('says')), text(note.get('plate'))
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    scanned = lambda address: SCAN_TEXT.fullmatch(address).group(1) if SCAN_TEXT.fullmatch(address) else None
    if not from_a_book(record) or not item:
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose own text and list of plates give the '
                     f'plate a name; a file of {COMMONS} is tied by its own page')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what is left of the title under the picture as each of two readers read it, every '
                     f'letter that its rest does not settle in square brackets: two readings')
    elif readings[0] != readings[1]:
        found.append(f'"notes" ({kind}): the two readings of the title\'s rest differ ({readings[0]!r} and {readings[1]!r}): the note '
                     f'holds what both readers give of it, alike')
    elif any('[' not in word for word in readings[0].split()):
        word = next(word for word in readings[0].split() if '[' not in word)
        found.append(f'"notes" ({kind}): {word!r} of the title has no letter in square brackets: a word that was read is quoted as read '
                     f'on the plate ("read.name", "on": "plate"), and the note is for a title of which the scan leaves no word settled')
    if any(isinstance(entry, dict) and entry.get('on') == 'plate' for entry in (record.get('read') or {}).get('name') or []):
        found.append(f'"notes" ({kind}): the record quotes a name as read on the plate ("read.name", "on": "plate"): a name that was '
                     f'read ties the plate, and the note is for a title that the scan cuts off')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the record gives a name that the plate prints ("{"printedName" if "printedName" in record else "nameOfAnother"}"): '
                     f'a name that was read ties the plate, and the note is for a title that the scan cuts off')
    if not SCIENTIFIC_NAME.fullmatch(name) or len(name.split()) != 2:
        found.append(f'"notes" ({kind}): "name", the scientific name with which the leaf of text beside the plate is headed: two words')
    if 'called' in note and (not called or re.search(r'[\d\[\]]', called)):
        found.append(f'"notes" ({kind}): "called", the English name of that heading, where it has one: plain words')
    wrong, heading = read_on_a_leaf(kind, note, 'leaf', 'the heading of the leaf of text beside the plate', item)
    found += wrong
    if heading and SCIENTIFIC_NAME.fullmatch(name) and not holds_by_letters(heading, name):
        found.append(f'"notes" ({kind}): the heading of the leaf of text, as both readers read it ({heading!r}), does not hold {name!r}: '
                     f'the name is the one the leaf of text is headed with')
    elif heading and called and not holds_by_letters(heading, called):
        found.append(f'"notes" ({kind}): the heading of the leaf of text, as both readers read it ({heading!r}), does not hold '
                     f'{called!r}, the English name the note gives it')
    if not re.fullmatch(r'\d+|[IVXLC]+', plate):
        found.append(f'"notes" ({kind}): "plate", the plate\'s number as the volume\'s list of plates letters it: Arabic figures, or a '
                     f'Roman number in capitals')
    wrong, line = read_on_a_leaf(kind, note, 'list', 'the line of the volume\'s list of plates', item)
    found += wrong
    if line and SCIENTIFIC_NAME.fullmatch(name) and not holds_by_letters(line, name):
        found.append(f'"notes" ({kind}): the line of the list of plates ({line!r}) does not hold {name!r}, the heading\'s name: the '
                     f'number of another name\'s plate is not this plate\'s')
    elif line and re.fullmatch(r'\d+|[IVXLC]+', plate) and not re.search(rf'(?<![^\W_]){re.escape(plate)}\W*$', line, re.IGNORECASE):
        found.append(f'"notes" ({kind}): the line of the list of plates ({line!r}) does not end with {plate}, the number the note gives '
                     f'the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    own = [quote for quote in quotes if 'field' not in quote and item and scanned(text(quote.get('in'))) == item.group(1)]
    if unquoted or not SCIENTIFIC_NAME.fullmatch(name):
        pass
    elif len(own) != len(quotes):
        stray = next(quote for quote in quotes if quote not in own)
        found.append(f'"notes" ({kind}): the words quoted are of the text of the scan of the plate\'s own book, each with its address '
                     f'("in") and no field, and of no other page: {text(stray.get("in")) or repr(stray)} is not that text. A leaf of '
                     f'text or a list of another volume than the record\'s gives this plate no name')
    elif not any(holds_by_letters(quote['words'], name) and not (called and not holds_by_letters(quote['words'], called)) for quote in own):
        found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book are the heading of the leaf of text, '
                     f'with {name!r}{" and " + repr(called) if called else ""}: the heading is quoted as a machine read the scan')
    elif not says or not any(plain(quote['words']) == plain(says) for quote in own):
        found.append(f'"notes" ({kind}): "says", the words of the leaf of text that speak of its plate, which the credit gives: they '
                     f'are, whole, the words of one quote of the book\'s text')
    elif not re.search(r'(?<![^\W\d_])plates?(?![^\W\d_])', says.lower()):
        found.append(f'"notes" ({kind}): "says" ({says!r}) does not speak of a plate: the words are those by which the leaf of text '
                     f'speaks of its plate')
    elif holds_by_letters(says, name):
        found.append(f'"notes" ({kind}): "says" holds {name!r}: the words that speak of the plate are another quote than the heading')
    if NAME_TIE_UNLETTERED in kinds:
        found.append(f'"notes" ({kind}): a leaf that letters no name ("{NAME_TIE_UNLETTERED}") is not a leaf whose printed name the scan '
                     f'cuts off: the record says one of the two')
    if set(note) - {'kind', 'readings', 'name', 'called', 'leaf', 'plate', 'list', 'says', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "name", "called", "leaf", "plate", "list", "says" and "quotes", and nothing '
                     f'else: no sentence is typed into the note, and none that gives the cut title as if it were read')
    return found
def maker_line_cut_off_problems(record, note, kinds):
    """A note on a maker's line that the scan cuts off (MAKER_LINE_CUT_OFF, answered on 17 December 2026), for a leaf
    of a book. The scan ends in the plate's lower margin and cuts off the small line where the plates of the book name
    who drew them and put them on stone: no letter of it could be read, and the credit names no artist.

    "edge" is the margin of the plate in which the scan ends: "lower", the one the kind's sentence names. "where" says
    in plain words where the line stands, and "readings" what each of two readers made of it, in plain words and with
    no letter. The words quoted ("quotes") are of the record of the plate's own book, each with its field: its words
    for the book's creator, whom no line of this print was read to name as the one who drew it, and for the volume.

    What the refusals read: that the credit names an artist is read under "artist"; that the ground rests on who made
    the plate is the ground's own word ("ground", one of GROUNDS_ON_THE_MAKERS); a maker's line that was read is
    looked for under "read.artist" ("on": "plate", with a word for who made it: lettered_makers()).
    The credit's sentence says that the scan ends in the plate's lower margin and cuts off the small line where the
    plates of this book name their makers, that no letter of it could be read, and that the credit names no artist.
    It names nobody: not the book's creator either.
    """
    kind, found = MAKER_LINE_CUT_OFF, []
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose plates name their makers in a small '
                     f'line under the picture; a file of {COMMONS} whose maker\'s line could not be read says so in "{MAKER_LINE_UNREAD}"')
    if text(record.get("artist")) != ARTIST_NOT_NAMED:
        found.append(f'"notes" ({kind}): the credit names {text(record.get("artist"))!r} ("artist"): the note is for a credit that '
                     f'names no artist ("{ARTIST_NOT_NAMED}"), because the line that would name one is cut off; a credit that names the one '
                     f'its page gives says what was read in "{MAKER_LINE_UNREAD}"')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the record stands on the ground "{record.get("ground")}", which rests on who made the plate '
                     f'and on when they died: a plate whose maker\'s line is cut off stands on a ground that asks for no artist')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                     f'so the line was read: the credit names that one, and the note is left out')
    if note.get('edge') != 'lower':
        found.append(f'"notes" ({kind}): "edge", the margin of the plate in which the scan ends: "lower", the one the kind\'s sentence '
                     f'names')
    where = text(note.get('where'))
    if not where or not PART_OF_A_BIRD.fullmatch(where) or A_LETTER_ALONE.search(where):
        found.append(f'"notes" ({kind}): "where", where on the plate the line stands: at most twelve plain words, small letters, with '
                     f'no full stop, figure or bracket, and no letter that stands alone')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers made of the line, in plain words and with no letter: '
                     f'two readings')
    else:
        spelled = [reading for reading in readings if reading != reading.lower() or SPELLS_A_LETTER.search(reading) or A_LETTER_ALONE.search(reading)]
        if spelled:
            found.append(f'"notes" ({kind}): {spelled[0]!r} has a capital letter, a letter with a point, a figure, a bracket or a letter '
                         f'that stands alone: no letter of the line was read, and none is given, in a note either; a reading says in '
                         f'plain words, small letters throughout, what the reader made of the line')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if not unquoted and not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the record of the plate\'s own book, each with its field ("field"), and '
                     f'of no other page: what the record says of the book\'s creator and of the volume')
    elif not unquoted and not any(quote['field'] == 'creator' for quote in quotes):
        found.append(f'"notes" ({kind}): no words are quoted from the field "creator" of the record of the book: the note quotes whom '
                     f'the record names as the book\'s creator, whom no line of this print was read to name as the one who drew it')
    beside = [said for said in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, AUTHOR_NOT_CREDITED, MAKER_NOT_A_PERSON) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on the maker\'s line: beside "{beside[0]}" this note is left out')
    if set(note) - {'kind', 'edge', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "edge", "where", "readings" and "quotes", and nothing else: no name, and no sentence '
                     f'that names the book\'s author as the one who drew the plate')
    return found
# The words of a firm's name, and the words in which an imprint or a record says that a firm put a plate on stone
# and that it coloured it.
FIRM_NAME = re.compile(r'&|\b(?:Co|Company|Sons|Bros|Brothers|Cie|Compagnie|Ltd|Limited)\b')
ON_STONE = re.compile(r'\blith(?:o|og|ogr|ographed)?\b', re.I)
COLOURED_IT = re.compile(r'\bcol(?:ou?r|ou?red)?\b', re.I)


def stone_by_a_firm_problems(record, note, kinds):
    """A note on a firm that the plate letters as having put it on stone and coloured it (STONE_BY_A_FIRM, answered
    on 17 December 2026), for a leaf of a book on the ground of a painter who died by 1955.

    The pack has a form for somebody the plate prints beside the one who drew it and whose year of death no fetched
    page gives ("evidence.others", others_problems()): it asks that the plate's lettering, quoted as read on the
    plate, names that one. An imprint that two readers read with letters in doubt cannot be quoted so, and a firm has
    no year of death at all. So the firm stands in a note: "firm" is the firm's name as the record of the book gives
    it, and "readings" are the imprint as each of two readers read it, each doubted letter in square brackets. With
    the brackets taken away the two are alike, hold the firm's name, and hold the imprint's word for
    putting on stone and its word for colouring. The words quoted ("quotes") are of the record of the plate's own
    book, each with its field: the creator's field that names the firm, with no year in it, and words that name the
    firm and say that it put the plates on stone and coloured them.

    What the refusals read: the ground is the record's "ground"; a year of death of the firm is looked for under
    "read.died", in the credit's names ("artist") and in the quoted words; that the firm is named once is held
    against "evidence.others". The credit's sentence says that the plate also letters the imprint of the firm, which
    put it on stone and coloured it, that no year of death was read for the firm, that who of the firm worked on the
    stone was read nowhere, and that the plate therefore does not stand on the ground of makers who died more than
    100 years ago. It names nobody of the firm.
    """
    kind, found = STONE_BY_A_FIRM, []
    firm = text(note.get('firm'))
    read = record.get('read') or {}
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose record names the firm; a file of '
                     f'{COMMONS} that letters a maker whom its credit does not name has the note "{MAKER_LETTERED_NOT_NAMED}"')
    if record.get('ground') != DIED_BY_1955:
        found.append(f'"notes" ({kind}): the record stands on the ground "{record.get("ground")}": the note is for a plate on the ground '
                     f'"{DIED_BY_1955}", which counts who drew the plate; a ground that does not rest on the makers needs no word '
                     f'of the firm, and the ground of makers who died more than 100 years ago counts everyone the plate prints')
    if not firm or not FIRM_NAME.search(firm):
        found.append(f'"notes" ({kind}): "firm", the firm\'s name as the record of the book gives it ("… & Co."): a person whom the '
                     f'plate prints beside the one who drew it is named under "evidence.others", with what was read of the year')
        firm = ''
    readings = note.get('readings')
    readings = [text(reading) for reading in readings] if isinstance(readings, list) else []
    sure = [re.sub(r'[\[\]]', '', reading) for reading in readings]
    if len(readings) != 2 or not all(readings):
        found.append(f'"notes" ({kind}): "readings", the imprint as each of two readers read it, each doubted letter in square '
                     f'brackets: two readings')
    elif any(reading.count('[') != reading.count(']') or re.search(r'\[[^\]]{2,}\]|\[\]', reading) for reading in readings):
        found.append(f'"notes" ({kind}): a reading of the imprint has a square bracket that is not closed or that holds more or less '
                     f'than one sign: each doubted letter stands in square brackets of its own')
    elif plain(sure[0]) != plain(sure[1]):
        found.append(f'"notes" ({kind}): the two readings of the imprint differ beyond the letters they doubt ({readings[0]!r} and '
                     f'{readings[1]!r}): a letter that the two readers read otherwise is in square brackets in neither, and no '
                     f'doubted letter stands outside square brackets')
    else:
        if firm and plain(firm.rstrip('.')) not in plain(sure[0]):
            found.append(f'"notes" ({kind}): the readings of the imprint do not hold {firm!r}: the firm the note '
                         f'names is the one the plate letters')
        if not ON_STONE.search(sure[0]) or not COLOURED_IT.search(sure[0]):
            found.append(f'"notes" ({kind}): the readings of the imprint do not hold its word for putting on stone ("lith") and its '
                         f'word for colouring ("col"): the sentence says that the firm put the plate on stone and coloured it')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if unquoted or not firm:
        pass
    elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the record of the plate\'s own book, each with its field ("field"), '
                     f'and of no other page')
    else:
        named = [quote for quote in quotes if text(quote.get('field')) == 'creator' and plain(firm) in plain(quote['words'])]
        if not named:
            found.append(f'"notes" ({kind}): no words quoted from the field "creator" of the record of the book hold {firm!r}: the '
                         f'firm\'s name is the one that record gives, quoted')
        elif any(re.search(r'\d{4}', quote['words']) for quote in named):
            found.append(f'"notes" ({kind}): the words quoted for the firm ({named[0]["words"]!r}) hold a year: the note is for a '
                         f'firm, which has no year of death; a person with a year is counted by the ground')
        if not any(plain(firm) in plain(quote['words']) and ON_STONE.search(quote['words']) and COLOURED_IT.search(quote['words'])
                   for quote in quotes):
            found.append(f'"notes" ({kind}): no quoted words of the record of the book name {firm!r} with a word for putting on stone '
                         f'and a word for colouring: what the firm did is what the record says of its imprint, quoted')
    if firm:
        # A year of death is looked for wherever a record keeps one: under "read.died", among the people whose life
        # dates the record has from its page ("pageSays.people") and as the one the ground counts ("evidence.last").
        evidence = record.get('evidence') if isinstance(record.get('evidence'), dict) else {}
        died = [('read.died', text(entry.get('who'))) for entry in read.get('died') or [] if isinstance(entry, dict)]
        died += [('pageSays.people', text(pair[0])) for pair in (record.get('pageSays') or {}).get('people') or []
                 if isinstance(pair, (list, tuple)) and pair]
        died.append(('evidence.last', text(evidence.get('last'))))
        credited = [text(each) for each in (drew(record) or [])] + [text(record.get('artist'))]
        for where in dict.fromkeys(where for where, who in died if who and plain(firm) in plain(who)):
            found.append(f'"notes" ({kind}): the record gives a year of death for {firm!r} ("{where}"): a firm has none, and one who '
                         f'has a year is counted by the ground')
        if any(plain(firm) in plain(who) for who in credited if who):
            found.append(f'"notes" ({kind}): the credit names {firm!r} ("artist"): the note is for a firm that the credit does not name')
        if any(plain(firm) in plain(text(other.get('who'))) for other in (record.get('evidence') or {}).get('others') or []
               if isinstance(other, dict)):
            found.append(f'"notes" ({kind}): "evidence.others" names {firm!r} too: the firm is named once, in the note')
    if set(note) - {'kind', 'firm', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "firm", "readings" and "quotes", and nothing else: no name of anybody of the '
                     f'firm, no year, and no sentence that says who of the firm worked on the stone')
    return found
# The record of a book's scan at the Internet Archive, by the item's name.
RECORD_OF_A_SCAN = 'https://archive.org/metadata/'
# A number as a print letters it beside a figure or at the foot of a page: figures, with a full stop after them or none.
A_PRINTED_NUMBER = re.compile(r'(\d{1,4})\.?')
# The end of a line that breaks a word, and the beginning of the line that goes on with it.
BROKEN_WORD = re.compile(r'([^\W\d_]+)-$')
WORD_GOES_ON = re.compile(r'[^\W\d_]+')


def figure_number_problems(record, note, kinds):
    """A note on a figure of a page of several that the number printed beside it ties to its bird, where the text of
    that number prints the bird under the name of a race of the card's species and breaks the name over two lines
    (NAME_TIE_FIGURE_NUMBER, answered on 17 December 2026), on a file of Wikimedia Commons whose own page names no bird.

    "figure" is the number the print letters beside the figure, "head" the head of the text of that number on the
    same page, "next" the line that follows the head, and "foot" the page's number at the foot of the leaf: each as
    two readers read it, alike, with no mark of a doubt. The figure's number is figures alone, and the head begins
    with it. The head ends in the middle of a word, with a hyphen, and the next line goes on with the word: "race" is
    the name the two lines print, three words, of which the first two are the card's scientific name and the third is
    the two halves joined. The record quotes the head as read on the plate ("read.name").

    The words quoted ("quotes") are of four places and of no other. Of the file's own page, each with its field:
    words that give the page's number, which is the foot's; none of them names the card's bird. Of the text of ONE
    scan of the book at the Internet Archive: a line of the book's table of its birds that holds the race's name
    with that page's number. Of the record of that scan, the field "title": the title by which the file's own page
    gives the book, so that the scan is one of the book of the file's page. And of the page Wikispecies has for the
    card's scientific name: words that list the race.

    The credit is given the figure's number, the race's name and the page's number. Its sentence says what the
    print and the pages say and no more: that the figure beside the number is the bird of the text of that number is
    how the page is laid out, and that the bird drawn is of that race is said nowhere; the credit names the card's
    bird and does not say the race.
    """
    kind, found = NAME_TIE_FIGURE_NUMBER, []
    scientific = text(record.get('scientific'))
    named = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in named if entry.get('on') == 'plate']
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS} whose own page names no bird; a plate from a book is '
                     f'tied by its book ("{NAME_TIE_BOOK}", "{NAME_TIE_UNLETTERED}") or by a list of names ("{NAME_TIE_LIST}")')
    of_the_page = [entry for entry in named if entry.get('on') is None and entry.get('in') is None]
    if of_the_page:
        found.append(f'"notes" ({kind}): "read.name" quotes words of the file\'s own page ({text(of_the_page[0].get("words"))!r}): the note '
                     f'is for a file whose page names no bird; a page that names its bird ties the plate itself or has a note on the '
                     f'name it gives')

    def alike(name, what):
        """What both readers read, or None with what is wrong said."""
        readings = note.get(name)
        if not (isinstance(readings, list) and len(readings) == 2 and all(isinstance(each, str) and each.strip() for each in readings)):
            found.append(f'"notes" ({kind}): "{name}", {what} as each of two readers read it: two readings')
        elif readings[0].strip() != readings[1].strip():
            found.append(f'"notes" ({kind}): "{name}": the two readings differ ({readings[0]!r}, {readings[1]!r}): {what} is given as '
                         f'both readers read it, alike; a number or a name that was not read alike by both is given nowhere')
        elif DOUBT_MARK.search(readings[0]):
            found.append(f'"notes" ({kind}): "{name}": the reading {readings[0]!r} marks a doubt: {what} is given as both readers '
                         f'read it for certain, or the note is not formed')
        else:
            return readings[0].strip()
        return None

    figure = alike('figure', 'the number the print letters beside the figure')
    head = alike('head', 'the head of the text of that number on the same page')
    following = alike('next', 'the line that follows the head')
    foot = alike('foot', 'the page\'s number at the foot of the leaf')
    number = A_PRINTED_NUMBER.fullmatch(figure) if figure is not None else None
    page = A_PRINTED_NUMBER.fullmatch(foot) if foot is not None else None
    if figure is not None and not number:
        found.append(f'"notes" ({kind}): "figure": {figure!r} is no number alone: the note is for a figure beside which the print '
                     f'letters a number and nothing else')
    elif number and head is not None and not re.match(re.escape(number.group(1)) + r'(?!\d)', head):
        found.append(f'"notes" ({kind}): the head of the text ({head!r}) does not begin with {number.group(1)}, the number the print '
                     f'letters beside the figure: the text of another number says nothing of this figure')
    if foot is not None and not page:
        found.append(f'"notes" ({kind}): "foot": {foot!r} is no number alone: the page\'s number as the foot of the leaf prints it')
    race = text(note.get('race'))
    parts = race.split()
    whole = False
    if len(parts) != 3 or not SCIENTIFIC_NAME.fullmatch(race):
        found.append(f'"notes" ({kind}): "race", the name the two lines print for the bird: three words, the card\'s scientific name '
                     f'and the name of a race after it')
    elif scientific and ' '.join(parts[:2]) != scientific:
        found.append(f'"notes" ({kind}): the first two words of {race!r} are not {scientific}, the card\'s scientific name: the note is '
                     f'for a text that prints the bird under the name of a race of the card\'s species')
    elif head is not None and following is not None:
        broken, goes_on = BROKEN_WORD.search(head), WORD_GOES_ON.match(following)
        if not broken or not goes_on:
            found.append(f'"notes" ({kind}): the head ({head!r}) does not end in the middle of a word, with a hyphen, or the next line '
                         f'({following!r}) does not go on with letters: the note is for a name that the print breaks over two lines')
        elif (broken.group(1) + goes_on.group(0)).lower() != parts[2].lower():
            found.append(f'"notes" ({kind}): the two halves of the broken word, joined, give {broken.group(1) + goes_on.group(0)!r}, and '
                         f'the last word of "race" is {parts[2]!r}: the name is the one the two lines print, letter for letter')
        elif not holds_name(head[:broken.start()], scientific):
            found.append(f'"notes" ({kind}): the head of the text ({head!r}) does not hold {scientific}, the card\'s scientific name, '
                         f'before the word it breaks')
        elif head not in on_the_plate:
            found.append(f'"notes" ({kind}): "read.name" does not quote the head of the text as read on the plate ("on": "plate", '
                         f'{head!r}): the record quotes the line that names the bird as the note gives it')
        else:
            whole = True
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and scientific and whole and page:
        quotes = note_quotes(note)
        species_page = WIKISPECIES + scientific.replace(' ', '_')
        own = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
        printed = [quote for quote in quotes if SCAN_TEXT.fullmatch(text(quote.get('in')))]
        items = sorted({SCAN_TEXT.fullmatch(text(quote['in'])).group(1) for quote in printed})
        of_the_record = [quote for quote in quotes if text(quote.get('in')).startswith(RECORD_OF_A_SCAN) and text(quote.get('field'))]
        listed = [quote for quote in quotes if text(quote.get('in')) == species_page]
        gives = lambda words, figures: re.search(rf'(?<!\d){re.escape(figures)}(?!\d)', words) is not None
        bird = text(record.get('bird'))
        if len(own) + len(printed) + len(of_the_record) + len(listed) != len(quotes):
            stray = next(quote for quote in quotes if quote not in own and quote not in printed and quote not in of_the_record and quote not in listed)
            found.append(f'"notes" ({kind}): the words quoted are of the file\'s own page, each with its field ("field"), of the text of '
                         f'ONE scan of the book at the {ARCHIVE} ("in"), of the record of that scan, with its field, and of the page '
                         f'Wikispecies has for the card\'s scientific name ("in": {species_page}), and of no other page: '
                         f'{text(stray.get("in")) or repr(stray)} is none of the four')
        elif any(holds_name(quote['words'], scientific) or (bird and holds_name(quote['words'], bird)) for quote in own):
            found.append(f'"notes" ({kind}): the words quoted from the file\'s own page name the card\'s bird: the note is for a file '
                         f'whose page names no bird; a page that names its bird ties the plate itself or has a note on the name it gives')
        elif len({quote['in'] for quote in printed}) != 1:
            found.append(f'"notes" ({kind}): the words quoted are of {len({quote["in"] for quote in printed})} texts of a scan: the '
                         f'line of the book\'s table is quoted from the text of ONE scan of the book')
        elif any(text(quote['in']) != RECORD_OF_A_SCAN + items[0] for quote in of_the_record):
            other = next(text(quote['in']) for quote in of_the_record if text(quote['in']) != RECORD_OF_A_SCAN + items[0])
            found.append(f'"notes" ({kind}): the record quoted ({other}) is not the record of the scan whose text is quoted '
                         f'({RECORD_OF_A_SCAN}{items[0]}): the title is that scan\'s')
        elif not any(gives(quote['words'], page.group(1)) for quote in own):
            found.append(f'"notes" ({kind}): no words quoted from the file\'s own page give {page.group(1)}, the page\'s number at the '
                         f'foot of the leaf: the file\'s page says which page of the book the scan is, and the note quotes it')
        elif not any(holds_name(quote['words'], scientific) for quote in printed):
            found.append(f'"notes" ({kind}): the words quoted from the text of the book\'s scan do not hold {scientific}, the card\'s '
                         f'scientific name: the line of the book\'s table of its birds is quoted')
        elif not any(holds_name(quote['words'], race) and gives(quote['words'], page.group(1)) for quote in printed):
            found.append(f'"notes" ({kind}): no line quoted from the text of the book\'s scan holds {race!r} with {page.group(1)}, the '
                         f'page\'s number: the book\'s table of its birds gives the name with the page the figure stands on')
        elif not any(quote['field'] == 'title' and any(plain(quote['words']) in plain(mine['words']) for mine in own) for quote in of_the_record):
            found.append(f'"notes" ({kind}): the note quotes the title of the record of that scan ("in": {RECORD_OF_A_SCAN}{items[0]}, '
                         f'"field": "title"), and words quoted from the file\'s own page hold that title: the scan whose text is '
                         f'quoted is then one of the book of the file\'s page')
        elif not listed:
            found.append(f'"notes" ({kind}): no words are quoted from the page Wikispecies has for {scientific} ("in": {species_page}): '
                         f'that the name is the name of a race of the card\'s species is that page\'s word, and it is quoted')
        elif not any(re.search(rf'(?<![^\W\d_]){re.escape(parts[2])}(?![^\W\d_])', quote['words']) for quote in listed):
            found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not list {parts[2]!r}, '
                         f'the last word of {race!r}: a name that the list of the species\' races does not hold is not shown to be '
                         f'the name of a race of the card\'s species')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the figure to '
                     f'its name, or "{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [said for said in NAMES_TIED_TO_THE_BIRD + (RACE_NOT_TOLD, NAME_WORD_UNSURE, NAME_TIE_PIECES, PRINTED_NAME_CUT_OFF,
                                                         NAME_TIE_CATALOGUE_PLATE) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note on how the plate\'s name is tied; the '
                     f'kind says what the tie rests on')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") '
                     f'is tied to the card by no name')
    if set(note) - {'kind', 'figure', 'head', 'next', 'foot', 'race', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "figure", "head", "next", "foot", "race" and "quotes", and nothing else: no sentence '
                     f'on the bird is typed into the note, and the race is not called the card\'s bird')
    return found
# The words in which a title says that a book has drawings, and the words in which a reader says that a figure is
# signed where they are no words for a figure that is not.
DRAWN_FOR_A_BOOK = re.compile(r'\b(?:drawings?|illustrations?|illustrated|drawn)\b', re.I)
SAYS_SIGNED = re.compile(r'\bsign|\binitial|\bmonogram', re.I)


def given_by(words, surname, drawings):
    """Whether words give something as "by" the one of this surname: the drawings of a book (drawings=True), where a
    word for drawings stands before that "by" and after the "by" before it, or something that is no drawings."""
    parts = re.split(r'\bby\b', words, flags=re.I)
    named = lambda piece: re.search(rf'(?<![^\W\d_]){re.escape(plain(surname))}(?![^\W\d_])', plain(piece)) is not None
    return any(bool(DRAWN_FOR_A_BOOK.search(before)) == drawings and named(after) for before, after in zip(parts, parts[1:]))


def read_with_doubts(reading):
    """A reading as its signs, each with whether the reading sets it in square brackets, or None where a bracket is
    not closed or holds another."""
    signs, doubted = [], False
    for sign in text(reading):
        if sign in '[]':
            if (sign == '[') == doubted:
                return None
            doubted = sign == '['
        else:
            signs.append((sign, doubted))
    return None if doubted else signs


def by_title_words_problems(record, note, kinds):
    """A note on a maker whom the words of the book's title name, where the figure bears no signature
    (MAKER_BY_TITLE_WORDS, answered on 17 December 2026), on a file of Wikimedia Commons.

    "readings" is what each of two readers found lettered on the figure, in plain words and small letters, with no
    name: neither says that the figure is signed. The words quoted ("quotes") are of the file's own page, each with
    its field. Words of the page's Description, where the page gives the book's title, say that the book's drawings
    are by the one the credit names, and words of it give the book by the one who wrote it; the page's author field
    names that writer first and the credited one after. The record quotes the words on the drawings and the author
    field for its artist ("read.artist"). Where the page has a figure beside this one that is signed, "other" is that
    signature as each of two readers read it, each doubted letter in square brackets: a fact of the page, and no
    proof for this figure; the two readings have the same signs, and a letter that one doubts the other doubts too.
    Where the note also quotes the page of the person at Wikimedia Commons ("in"), the words are those the record
    quotes for that one's year of death ("read.died").

    The credit is given the kind alone. Its sentence says that the figure bears no signature, that the credit names
    the one whom the book's title names for its drawings, and that the page's author field names the one who wrote
    the book before that one. It does not say that this figure is that one's own: the title says it of the book's
    drawings, and no page says it of this figure alone.
    """
    kind, found = MAKER_BY_TITLE_WORDS, []
    names = drew(record)
    surnames = [name.strip().split(' ')[-1] for name in names or []]
    read = record.get('read') or {}
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose page gives the book\'s title in its Description; '
                     f'the record of a book names its makers, or its plate letters them')
    if names is None:
        found.append(f'"notes" ({kind}): the credit names nobody: the note says whom the book\'s title names for its drawings, and the '
                     f'credit names that one')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers found lettered on the figure, in plain words: two readings')
    else:
        named = [reading for reading in readings if reading != reading.lower() or any(plain(surname) in plain(reading) for surname in surnames)]
        signed = [reading for reading in readings if SAYS_SIGNED.search(UNSIGNED.sub('', reading))]
        if named:
            found.append(f'"notes" ({kind}): {named[0]!r} has a capital letter or a name of the credit: a reading says in plain words, small '
                         f'letters throughout, what the reader found on the figure, and it found no name of a maker; the signature of '
                         f'another figure of the page is no reading of this figure ("other")')
        elif signed:
            found.append(f'"notes" ({kind}): the reading {signed[0]!r} says that the figure is signed: the note is for a figure that bears no '
                         f'signature; a figure that is signed names its maker itself')
    if 'other' in note:
        other = note['other']
        signs = [read_with_doubts(reading) for reading in other] if isinstance(other, list) and len(other) == 2 else []
        if len(signs) != 2 or any(not each for each in signs):
            found.append(f'"notes" ({kind}): "other", the signature of another figure of the page as each of two readers read it, each '
                         f'doubted letter in square brackets: two readings')
        elif [sign for sign, _ in signs[0]] != [sign for sign, _ in signs[1]]:
            found.append(f'"notes" ({kind}): "other": the two readings differ ({other[0]!r}, {other[1]!r}) beyond what they doubt: the '
                         f'signature is given as both readers read it')
        else:
            loose = next((one[0] for one, two in zip(*signs) if one[0].isalpha() and one[1] != two[1]), None)
            if loose:
                found.append(f'"notes" ({kind}): "other": the letter {loose!r} is in doubt in one reading and stands outside square '
                             f'brackets in the other: a letter that one reader doubts is given in square brackets in both, and a '
                             f'doubted letter stands nowhere outside them')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and names:
        quotes = note_quotes(note)
        own = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
        of_a_person = [quote for quote in quotes if PERSON_PAGE.fullmatch(text(quote.get('in')))]
        described = [quote for quote in own if DESCRIPTION_FIELD.search(quote['field'])]
        authors = [quote for quote in own if AUTHOR_FIELD.search(quote['field'])]
        drawn = [quote for quote in described if all(given_by(quote['words'], surname, True) for surname in surnames)]
        credited = [quote for quote in authors if all(plain(surname) in plain(quote['words']) for surname in surnames)]
        # the names of the author field, cut at ";", "and" and "&": the first of them is the one the field names first
        first = re.split(r';|\band\b|&', credited[0]['words'])[0] if credited else ''
        writer = re.findall(r'[^\W\d_]{3,}', first)
        quoted_for_the_artist = [(text(entry.get('field')), text(entry.get('words'))) for entry in read.get('artist') or []
                                 if isinstance(entry, dict) and entry.get('on') is None and entry.get('in') is None]
        deaths = [(text(entry.get('in')), text(entry.get('words'))) for entry in read.get('died') or [] if isinstance(entry, dict)]
        if len(own) + len(of_a_person) != len(quotes):
            stray = next(quote for quote in quotes if quote not in own and quote not in of_a_person)
            found.append(f'"notes" ({kind}): the words quoted are of the file\'s own page, each with its field ("field"), and of the page '
                         f'of the person at {COMMONS} ("in"), and of no other page: {text(stray.get("in")) or repr(stray)} is neither')
        elif not drawn:
            found.append(f'"notes" ({kind}): no words quoted from the Description of the file\'s page say that the book\'s drawings are by '
                         f'{text(record.get("artist"))}, whom the credit names: the note is for a credit that names the one whom the '
                         f'book\'s title names for its drawings')
        elif not credited:
            found.append(f'"notes" ({kind}): no words quoted from the author field of the file\'s page name {text(record.get("artist"))}: '
                         f'the note quotes that field, which names the one who wrote the book before the one the credit names')
        elif not writer or first == credited[0]['words'] or any(plain(surname) in plain(first) for surname in surnames):
            found.append(f'"notes" ({kind}): the author field of the file\'s page ({credited[0]["words"]!r}) names the one the credit names '
                         f'first: the note is for a page whose author field names the one who wrote the book before that one; a page '
                         f'that names the credited one alone has the note "{MAKER_NOT_LETTERED}"')
        elif not any(all(given_by(quote['words'], word, False) for word in writer) for quote in described):
            found.append(f'"notes" ({kind}): no words quoted from the Description of the file\'s page give the book as by '
                         f'{first.strip()}, whom its author field names first: the credit says that the author field names the one '
                         f'who wrote the book, and the title\'s words for that are quoted')
        elif any((quote['field'], quote['words']) not in quoted_for_the_artist for quote in (drawn[0], credited[0])):
            found.append(f'"notes" ({kind}): the words on the drawings and the words of the author field are words the record quotes for '
                         f'its artist ("read.artist"), field for field and word for word')
        elif len({quote['in'] for quote in of_a_person}) > 1 or any((quote['in'], quote['words']) not in deaths for quote in of_a_person):
            found.append(f'"notes" ({kind}): the words quoted from the page of a person are those the record quotes for the year of death '
                         f'of the one the credit names ("read.died", the same page and the same words), and of no other page')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), so '
                     f'the print letters its maker: the credit names that one, and the note is left out')
    beside = [said for said in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_BY_SIGNATURE, MAKER_FROM_OTHER_FILE, AUTHOR_NOT_CREDITED,
                                MAKER_NOT_A_PERSON, MAKER_LINE_CUT_OFF) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says how the credit comes by its maker')
    if set(note) - {'kind', 'readings', 'other', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings", "quotes" and, where the page has another figure that is signed, "other", '
                     f'and nothing else: no sentence says that the figure is signed, and no name is typed into the note')
    return found
# The words in which a page says that it gives no date: the name of a category for files whose date is missing.
DATE_MISSING = re.compile(r'\b(?:missing date|date missing|without (?:a )?date|no date|undated)\b', re.I)


def works_category_year_problems(record, note, kinds):
    """A note on a year that the page of the scan does not give, which is the year of the book by the page of its
    category and by the record of another scan of it (YEAR_BY_THE_WORKS_CATEGORY, answered on 17 December 2026), on a
    file of Wikimedia Commons.

    The record says that its own page gives no date ("pageSays.date" is empty, and "read.date" quotes no words of
    that page), and its date is one year. The words quoted ("quotes") are of three places and of no other. Of the
    file's own page, with their field: words that show that it gives no date, the name of a category for files whose
    date is missing. Of the page of ONE category of Wikimedia Commons ("in"): the category of the work, under which
    the record says its page is filed ("read.work", "field": "category"), in the words the record quotes for its date
    ("read.date", the same page and the same words). And of the record of ONE scan of a copy of the book at the
    Internet Archive ("in", with its field): its "date", and its "title", which is the name of that category, so that
    the scan is one of that book. The two give one year, the same, and it is the year the credit shows.

    The ground of such a record does not rest on its year: a year that no page of the plate gives carries no ground.
    The credit is given the kind alone, and its sentence says that the page of the scan gives no date, where the year
    is from, and that which printing of the book the scan shows was not read.
    """
    kind, found = YEAR_BY_THE_WORKS_CATEGORY, []
    read, says = record.get('read') or {}, record.get('pageSays') or {}
    date = text(record.get('date'))
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS} whose page gives no date and is filed under the category of '
                     f'its work; the record of a book gives the book\'s date itself')
    own_dates = [entry for entry in read.get('date') or [] if isinstance(entry, dict) and entry.get('on') is None and entry.get('in') is None]
    if text(says.get('date')) or own_dates:
        given = text(says.get('date')) or text(own_dates[0].get('words'))
        found.append(f'"notes" ({kind}): the record says that its own page gives a date ({given!r}, "pageSays.date" or a quote of that page '
                     f'under "read.date"): the note is for a page that gives none; a date of the page has the note for what it is the '
                     f'date of ("{YEAR_OF_THE_WORK}", "{YEAR_PLATE_OR_VOLUME}", "{PART_OF_WORK_NOT_NAMED}")')
    if rests_on_the_year(record):
        found.append(f'"notes" ({kind}): the ground "{record["ground"]}" rests on the year of the plate: a year that no page of the plate '
                     f'gives carries no ground, and the note is for a record on a ground that does not rest on its year '
                     f'({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or under a licence alone')
    if not re.fullmatch(r'\d{4}', date):
        found.append(f'"notes" ({kind}): "date" is {date!r}: the note is for a credit that shows one year, the year the quoted pages give '
                     f'for the book')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        own = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
        of_a_category = [quote for quote in quotes if text(quote.get('in')).startswith(COMMONS_CATEGORY)]
        of_a_scan = [quote for quote in quotes if text(quote.get('in')).startswith(RECORD_OF_A_SCAN) and text(quote.get('field'))]
        filed = [text(entry.get('words')) for entry in read.get('work') or []
                 if isinstance(entry, dict) and entry.get('field') == CATEGORY_FIELD and 'in' not in entry]
        dated = [(text(entry.get('in')), text(entry.get('words'))) for entry in read.get('date') or [] if isinstance(entry, dict)]
        category = category_named(of_a_category[0]['in']) if of_a_category else ''
        years = lambda some: sorted({year for quote in some for year in YEAR_IN_FIGURES.findall(quote['words'])})
        if len(own) + len(of_a_category) + len(of_a_scan) != len(quotes):
            stray = next(quote for quote in quotes if quote not in own and quote not in of_a_category and quote not in of_a_scan)
            found.append(f'"notes" ({kind}): the words quoted are of the file\'s own page, with their field ("field"), of the page of the '
                         f'category of its work at {COMMONS} ("in") and of the record of a scan of a copy of the book at the {ARCHIVE} '
                         f'("in", with its field), and of no other page: {text(stray.get("in")) or repr(stray)} is none of the three')
        elif not any(DATE_MISSING.search(quote['words']) for quote in own):
            found.append(f'"notes" ({kind}): no words quoted from the file\'s own page show that it gives no date (the name of a category '
                         f'for files whose date is missing): the credit says that the page of the scan gives no date')
        elif len({quote['in'] for quote in of_a_category}) != 1:
            found.append(f'"notes" ({kind}): the words quoted are of the pages of {len({quote["in"] for quote in of_a_category})} '
                         f'categories: the year is quoted from the page of ONE category, that of the work')
        elif category not in filed:
            found.append(f'"notes" ({kind}): the record does not say that its page is filed under {category!r} ("read.work", "field": '
                         f'"category"): the year is quoted from the page of the category of the work, under which the file\'s page is filed')
        elif any((quote['in'], quote['words']) not in dated for quote in of_a_category):
            found.append(f'"notes" ({kind}): the words quoted from the page of the category are those the record quotes for its date '
                         f'("read.date", the same page and the same words)')
        elif len({quote['in'] for quote in of_a_scan}) != 1 or not any(quote['field'] == 'date' for quote in of_a_scan):
            found.append(f'"notes" ({kind}): the note quotes the record of ONE scan of a copy of the book at the {ARCHIVE} ("in": '
                         f'{RECORD_OF_A_SCAN}<item>), its "date" and its "title", each with its field')
        elif not any(quote['field'] == 'title' and plain(quote['words']) == plain(category) for quote in of_a_scan):
            found.append(f'"notes" ({kind}): no "title" quoted from the record of the scan is {category!r}, the name of the category of the '
                         f'work: the scan is then one of that book, and its date is a date of the book')
        else:
            of_the_category, of_the_scan = years(of_a_category), years([quote for quote in of_a_scan if quote['field'] == 'date'])
            if len(of_the_category) != 1 or len(of_the_scan) != 1:
                found.append(f'"notes" ({kind}): the words quoted from the page of the category and the "date" of the record of the scan '
                             f'each give one year ({", ".join(of_the_category) or "none"}; {", ".join(of_the_scan) or "none"})')
            elif of_the_category != of_the_scan:
                found.append(f'"notes" ({kind}): the two quoted years differ ({of_the_category[0]} on the page of the category, '
                             f'{of_the_scan[0]} in the record of the scan): the credit says that both give the year for the book')
            elif date != of_the_category[0]:
                found.append(f'"notes" ({kind}): the year in the credit ("date": {date!r}) is not {of_the_category[0]}, the year the two '
                             f'quoted pages give for the book')
    beside = [said for said in NOTES_ON_A_YEAR + (PART_OF_WORK_NOT_NAMED, DATE_OF_THE_ALBUM) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says what is not known of the year')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: no year and no sentence on the printing is typed into '
                     f'the note')
    return found
# The rows of a file's embedded data that say who gave the file out, an address as a row's whole value, and an
# e-mail address anywhere in one.
PROVIDER_ROW = re.compile(r'provider', re.I)
SOURCE_ROW, AUTHOR_ROW = 'Source', 'Author'
AN_ADDRESS = re.compile(r'https?://([\w.-]+)(?:/\S*)?')
AN_EMAIL_ADDRESS = re.compile(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+')


def site_of(host):
    """The site a host is of, by the last two parts of its name ("www.sil.si.edu" is of "si.edu")."""
    return '.'.join(host.lower().rstrip('.').split('.')[-2:])


def terms_of_use_problems(record, note, kinds):
    """A note on what the data inside a scan's file say of a provider and of terms of use (FILE_DATA_TERMS_OF_USE,
    answered on 16 December 2026), on a file of Wikimedia Commons whose page shows a table of the file's embedded data.

    Rows of that table name a library as the file's provider, as its source and as its author, and two rows hold
    addresses under words that speak of a copyright statement and of terms of use. Such rows are treated as a library
    that is named as holder is: the plate stands on its own ground, the credit names the library ("scan.by"), and the
    note says what the file's data say. "library" is the library's name as the credit has it. The words quoted
    ("quotes") are rows of the table, each by its name ("row") and its value, each a row the record quotes under
    "pageSays.embedded" with the same value: a row whose name has "provider", the row "Source" and the row "Author",
    each of which holds the library's name, and two rows whose whole value is an address, both of one site. No other
    row is quoted, and none that holds an e-mail address; nor does the record quote such a row under
    "pageSays.embedded", whether the note quotes it or not.

    The credit is given the library's name and the names of the two rows that hold an address, and its sentence says
    whom the file's data name as its provider, its source and its author, that they hold two addresses on that
    library's site and under which words, and that the plate is shown on the ground its credit names. It says no
    more: not what stands at the addresses, not that the library allows the use, and not that it does not. That the
    site of the two addresses is the library's is no rule's finding: the two are of one site, and the data that hold
    them name the library three times. The check of the fetched files holds each quoted row to the table of the fetched page.
    """
    kind, found = FILE_DATA_TERMS_OF_USE, []
    says = record.get('pageSays') or {}
    embedded = says.get('embedded') if isinstance(says.get('embedded'), dict) else {}
    library = text(note.get('library'))
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose page shows the table of the file\'s embedded data')
    if not library:
        found.append(f'"notes" ({kind}): "library", the library that the file\'s data name, as the credit names it')
    elif library != text((record.get('scan') or {}).get('by')):
        found.append(f'"notes" ({kind}): the credit does not name {library!r} as where the scan comes from ("scan.by"): the library that '
                     f'the file\'s data name is named in the credit, as a library that is named as holder is')
    if record.get('ground') not in PLATES_OWN_GROUNDS:
        found.append(f'"notes" ({kind}): the record stands on {"the waiver of the file" + chr(39) + "s maker" if record.get("ground") else "a licence alone"}: '
                     f'rows that speak of terms of use hold no plate back only where the plate stands on a ground of its own '
                     f'({", ".join(PLATES_OWN_GROUNDS)}), and the note says that the plate is shown on that ground')
    if SOFTWARE_ROW in embedded and FILE_DATA_SOFTWARE not in kinds:
        found.append(f'"notes" ({kind}): the record quotes a row of the page\'s table that names software ("pageSays.embedded", '
                     f'{SOFTWARE_ROW!r}): what the file\'s data say of a program is told by the note "{FILE_DATA_SOFTWARE}", which then '
                     f'stands beside this one')
    # An e-mail address is looked for in the record's own rows too, not only in those the note quotes.
    quoted_rows = {text(quote.get('row')) for quote in note.get('quotes') or [] if isinstance(quote, dict)}
    mailed = [name for name, words in embedded.items() if AN_EMAIL_ADDRESS.search(text(words)) and name not in quoted_rows]
    if mailed:
        found.append(f'"notes" ({kind}): the record quotes the row {mailed[0]!r} of the page\'s table, which holds an e-mail address '
                     f'("pageSays.embedded"): no record and no note quotes one, and the row is left out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        rows = [(text(quote.get('row')), quote['words'].strip()) for quote in quotes]
        if any(quote.get('field') != EMBEDDED_FIELD or 'in' in quote or not text(quote.get('row')) for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are rows of the table of the file\'s embedded data on the plate\'s own page '
                         f'("field": "{EMBEDDED_FIELD}", with the row\'s name under "row"), and nothing else')
        elif len({name for name, _ in rows}) != len(rows):
            found.append(f'"notes" ({kind}): a row of the file\'s embedded data is quoted twice: each row once')
        elif any(AN_EMAIL_ADDRESS.search(words) for _, words in rows):
            name = next(name for name, words in rows if AN_EMAIL_ADDRESS.search(words))
            found.append(f'"notes" ({kind}): the row {name!r} holds an e-mail address: no record and no note quotes one, and the row is '
                         f'left out')
        elif any(embedded.get(name) != words for name, words in rows):
            name, words = next(row for row in rows if embedded.get(row[0]) != row[1])
            found.append(f'"notes" ({kind}): the row {name!r} that says {words!r} is no row the record quotes under "pageSays.embedded": '
                         f'the note quotes rows of the page\'s table that the record quotes, each by its name and its value')
        elif library:
            naming = [row for row in rows if PROVIDER_ROW.search(row[0]) or row[0] in (SOURCE_ROW, AUTHOR_ROW)]
            addresses = [(name, AN_ADDRESS.fullmatch(words)) for name, words in rows if AN_ADDRESS.fullmatch(words)]
            others = [name for name, words in rows if (name, words) not in naming and not AN_ADDRESS.fullmatch(words)]
            kinds_named = [any(PROVIDER_ROW.search(name) for name, _ in naming)] + [any(name == wanted for name, _ in naming) for wanted in (SOURCE_ROW, AUTHOR_ROW)]
            if not all(kinds_named) or any(plain(library) not in plain(words) for _, words in naming):
                found.append(f'"notes" ({kind}): the rows quoted do not name {library!r} as the file\'s provider (a row whose name has '
                             f'"provider"), its source ("{SOURCE_ROW}") and its author ("{AUTHOR_ROW}"): each of the three rows is quoted, '
                             f'and each holds the library\'s name')
            elif len(addresses) != 2:
                found.append(f'"notes" ({kind}): {len(addresses)} quoted rows hold an address as their whole value: the note is for a file '
                             f'whose data hold two addresses, and the credit says under which words')
            elif len({site_of(address.group(1)) for _, address in addresses}) != 1:
                found.append(f'"notes" ({kind}): the two addresses are of two sites ({", ".join(sorted(site_of(address.group(1)) for _, address in addresses))}): '
                             f'the credit says that the two are on one site, the library\'s')
            elif others:
                found.append(f'"notes" ({kind}): "row" is {others[0]!r}: the note quotes the three rows that name the library and the two '
                             f'that hold an address, and no other row')
    if set(note) - {'kind', 'library', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "library" and "quotes", and nothing else: the note says what the file\'s data name and '
                     f'under which words they hold two addresses, and never what the terms are, what stands at an address, or that '
                     f'the library allows the use or does not')
    return found
# Two initials before a maker's name in a print's line, the second in square brackets ("J.[G].KEULEMANS"), and a letter
# in square brackets, which is a letter that was not read for certain.
TWO_INITIALS_SECOND_IN_DOUBT = re.compile(r'\s*([^\W\d_])\s*\.\s*\[[^\W\d_]\]\s*\.\s*([^\W\d_]+)')
A_DOUBTED_LETTER = re.compile(r'\[[^\[\]]*\]')
INITIALS_OF_A_CREATOR = re.compile(r',\s*([^\W\d_])\.\s*([^\W\d_])\.')


def initial_unsure_problems(record, note, kinds):
    """A note on a maker's line of which one initial was not read for certain (MAKER_INITIAL_UNSURE, answered on 17
    December 2026), for a leaf of a book.

    The print's small line names its maker with two initials before the name and says that this one drew the plate
    and put it on stone. Two readers read the name, the line's words and the first initial alike, and neither read
    the second initial for certain. The record quotes the name and the line's words as read on the plate
    ("read.artist", "on": "plate"), without the initials; the record of the book names its creator with both
    initials; and the credit's name and its year of death are those of that person's page.

    "readings" is the line as each of the two readers read it. Each begins with the two initials and the name: the
    first initial as it was read, the second in square brackets. A letter in square brackets is a letter that was
    not read for certain; a bracket holds one letter, and the two readings are the same, letter for letter, outside
    their brackets. The name in them is the last word of the credit's name, and the line has the print's words for
    drawing and for putting on stone, which is what the sentence says of it. THE DOUBTED INITIAL IS GIVEN NOWHERE
    OUTSIDE SQUARE BRACKETS: the note has no field for it, and the credit's sentence does not give it, nor a letter
    that it may be.

    The words quoted ("quotes") are two: the words of the record of the book for its creator ("field": "creator"),
    which begin with the credit's last name and give two initials after it, the first of them the initial that both
    readers read; and the words of the page of the person at Wikimedia Commons ("in": its address), as the record
    quotes them for the year of death ("read.died"), which hold the credit's name.

    The credit is given the kind alone. Its sentence says that the print's small line names the maker as the one who
    drew the plate and put it on stone, that of the two initials before the name the second could not be read for
    certain, and that the credit names the maker whom the record of the book names with both initials.
    """
    kind, found = note['kind'], []
    readings, names = note.get('readings'), drew(record)
    letters = lambda words: ''.join(letter for letter in words.lower() if letter.isalnum())
    outside = lambda reading: letters(A_DOUBTED_LETTER.sub('', reading))
    surname = unmarked(plain(names[-1].strip().split(' ')[-1])) if names else ''
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}: it quotes the record of the book for its '
                     f'creator, whom that record names with both initials')
    if not names or len(names) != 1:
        found.append(f'"notes" ({kind}): the credit names {text(record.get("artist")) or "nobody"}: the note is for a credit that names '
                     f'the one maker whom the print\'s line letters')
    first = None
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s line on its maker as each of two readers read it: two readings')
    else:
        heads = [TWO_INITIALS_SECOND_IN_DOUBT.match(text(reading)) for reading in readings]
        crafts = [set(LETTERED_MAKER.findall(plain(A_DOUBTED_LETTER.sub('', text(reading))))) for reading in readings]
        if not all(heads):
            lacking = next(text(reading) for reading, head in zip(readings, heads) if not head)
            found.append(f'"notes" ({kind}): {lacking!r} does not begin with two initials before the name, the first as it was read '
                         f'and the second in square brackets: the initial that was not read for certain stands in square '
                         f'brackets in both readings, and nowhere outside them')
        elif any(len(letters(bracket)) != 1 for reading in readings for bracket in A_DOUBTED_LETTER.findall(text(reading))):
            found.append(f'"notes" ({kind}): a pair of square brackets holds one letter, a letter that was not read for certain: '
                         f'{text(readings[0])!r} and {text(readings[1])!r}')
        elif outside(text(readings[0])) != outside(text(readings[1])):
            found.append(f'"notes" ({kind}): the two readings differ in a letter outside square brackets ({text(readings[0])!r} and '
                         f'{text(readings[1])!r}): the note is for a line that two readers read alike but for the one initial; a '
                         f'line that was not read for certain has the note "{MAKER_UNSURE}"')
        elif surname and unmarked(heads[0].group(2).lower()) != surname:
            found.append(f'"notes" ({kind}): the name after the two initials is {heads[0].group(2)!r}, and the credit names '
                         f'{text(record.get("artist"))}: the line is the line of the one the credit names')
        elif not all({CRAFT_DID[word] for word in said} >= {'illustrator', 'lithographer'} for said in crafts):
            found.append(f'"notes" ({kind}): the line does not have the print\'s words for drawing and for putting on stone (del., lith.) in '
                         f'both readings: the note\'s sentence says that the line names the maker as the one who drew the plate and '
                         f'put it on stone')
        elif not any(letters(line) and letters(line) in outside(text(readings[0])) and surname in unmarked(line) for line in lettered_makers(record)):
            found.append(f'"notes" ({kind}): the record quotes no line of the print with the maker\'s name and its word for what that '
                         f'one did as read on the plate ("read.artist", "on": "plate") that stands in the readings: the name and the '
                         f'line\'s words were read, and the record quotes them, without the initials')
        else:
            first = heads[0].group(1).lower()
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    creators = [quote for quote in quotes if 'in' not in quote and text(quote.get('field')) == 'creator']
    persons = [quote for quote in quotes if PERSON_PAGE.fullmatch(text(quote.get('in')))]
    died = [entry for entry in (record.get('read') or {}).get('died') or [] if isinstance(entry, dict)]
    if unquoted:
        pass
    elif len(creators) != 1 or len(persons) != 1 or len(quotes) != 2:
        found.append(f'"notes" ({kind}): the words quoted are two: the words of the record of the book for its creator ("field": '
                     f'"creator") and the words of the page of the person at {COMMONS} ("in": its address), and no others')
    else:
        creator, person = text(creators[0].get('words')), persons[0]
        given = INITIALS_OF_A_CREATOR.search(creator)
        if not surname or not unmarked(plain(creator)).startswith(surname + ','):
            found.append(f'"notes" ({kind}): the words quoted from the record of the book for its creator ({creator!r}) do not begin with '
                         f'the last name of {text(record.get("artist")) or "the one the credit names"}: the credit\'s name is the '
                         f'name of the maker whom the record of the book names')
        elif not given:
            found.append(f'"notes" ({kind}): the words quoted from the record of the book for its creator ({creator!r}) do not give two '
                         f'initials after the name: the note says that the record of the book names the maker with both initials')
        elif first is not None and given.group(1).lower() != first:
            found.append(f'"notes" ({kind}): the record of the book gives {given.group(1)!r} as its creator\'s first initial, and both '
                         f'readings of the print\'s line give {first.upper()!r}: the creator the note quotes is not the one the line letters')
        elif not any(text(entry.get('in')) == text(person.get('in')) and plain(text(entry.get('words'))) == plain(text(person.get('words'))) for entry in died):
            found.append(f'"notes" ({kind}): the words quoted from the person\'s page are not words the record quotes from that page for '
                         f'the year of death ("read.died", with its "in"): the credit\'s name and its year are those of that page')
        elif names and not all(unmarked(plain(word)) in unmarked(plain(text(person.get('words')))) for word in names[-1].split()):
            found.append(f'"notes" ({kind}): the words quoted from the person\'s page do not hold {names[-1]}, the name the credit gives')
    beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_YEARS_BY_NAME, MAKER_LINES_IN_DOUBT, MAKER_LINE_CUT_OFF)
              if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": this note is for a line whose name and words two '
                     f'readers read alike, and the two do not stand together')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else: the initial that was not read for certain '
                     f'is given nowhere outside square brackets, not in a field of its own, not in a sentence and not as a letter '
                     f'that it may be')
    return found
# The words of a notice that no copyright restrictions are known, as a page's box on rights and a record's
# "pageSays.licence" have them; the words of a term that forbids the use; and a field of the record of a volume at the
# Internet Archive as that record's file writes it ("volume":"v. 18 (1916)"), which is how a record of the pack quotes
# such a field from a page that is not its own, so that the check of the fetched files finds it letter for letter.
NO_RESTRICTIONS_KNOWN = re.compile(r'no known copyright restrictions', re.I)
FORBIDS_THE_USE = re.compile(r'all rights reserved|non-?commercial|no derivative|may not be|not be (?:used|reproduced|copied)'
                             r'|permission (?:is |was |must be )?(?:required|needed|obtained)|©', re.I)
FIELD_AS_WRITTEN = re.compile(r'"([\w-]+)":"(.*)"')
# The fields of the record of a volume that give its year and its place of publication, by the field's name. A year
# that stands in a title ("Bird lore of 1916") is no year of publication, and the library that gave the scan, whose
# name can hold a city ("Boston Public Library"), is no place of it.
YEAR_FIELDS_OF_A_VOLUME = ('date', 'year', 'volume')
PLACE_FIELDS_OF_A_VOLUME = ('publisher',)


def no_known_restrictions_problems(record, note, kinds):
    """A note on a file whose page says of rights only that no copyright restrictions are known (NO_KNOWN_RESTRICTIONS,
    answered on 15 December 2026).

    The record stands on the ground of a publication in the United States before 1929, is of a file of Wikimedia
    Commons, has no licence, and its "pageSays.licence" is the notice and nothing else. The note quotes ("quotes"):
    the words of the page's box on rights ("gives": "rights", with the field of the plate's own page), which hold the
    notice; words of the plate's own page that name the volume, by the item of its record at the Internet Archive; the
    year of publication ("gives": "year") and the place of publication ("gives": "place"), each a field of that
    volume's record as the record's file writes it ("in": the record's address), and each a quote that the record
    itself has under "read.date" and under "read.publishedIn". The year is quoted from the record's field "date",
    "year" or "volume" (YEAR_FIELDS_OF_A_VOLUME) and the place from its field "publisher" (PLACE_FIELDS_OF_A_VOLUME),
    by the field's name. The year is one year, the year of the ground ("evidence.latest"), earlier than 1929; the
    place is a place in the United States.

    What each refusal reads. A licence: "licence", and the words of "pageSays.licence", of "read.licence", of
    "read.rights" and of the note's quotes. A term that forbids the use: the same words. The year: the note's quote
    and "evidence.latest". The place: the note's quote. That the quoted words stand on their pages, and that each
    page is a row of the fetch table, is held by the check of the fetched files, which reads them."""
    kind, found = note['kind'], []
    says = record.get('pageSays') or {}
    statement = text(says.get('licence'))
    if record.get('ground') != 'us-before-1929':
        found.append(f'"notes" ({kind}): the note is for a record on the ground us-before-1929, a publication in the United States before '
                     f'{US_PUBLISHED_BEFORE}, and this record\'s ground is {record.get("ground")}: no other ground takes a page that states '
                     f'neither the public domain nor a licence')
    if from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose page has a box on rights; what the record of a book '
                     f'holds of rights stands under "pageSays.rights" or "pageSays.licence"')
    if not NO_RESTRICTIONS_KNOWN.fullmatch(statement):
        found.append(f'"pageSays.licence": {statement!r} is not the page\'s notice that no copyright restrictions are known ("no known '
                     f'copyright restrictions", and nothing else): the note says that the page says of rights only that')
    if record.get('licence') is not None:
        found.append(f'"notes" ({kind}): the record has a licence ("licence"): the note is for a page that states no licence')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        gives = lambda what: [quote for quote in quotes if quote.get('gives') == what]
        rights, years, places = gives('rights'), gives('year'), gives('place')
        spoken = [statement] + [quote['words'] for quote in quotes] + quoted(record, 'licence') + quoted(record, 'rights')
        stated = licences_in(' | '.join(spoken))
        forbids = [words for words in spoken if FORBIDS_THE_USE.search(words)]
        own = lambda quote: text(quote.get('field')) and 'in' not in quote
        read = record.get('read') or {}
        has = lambda name, quote: any(isinstance(entry, dict) and entry.get('in') == quote.get('in') and text(entry.get('words')) == quote['words']
                                      for entry in read.get(name) or [])
        if any(set(quote) - {'field', 'in', 'words', 'gives'} or quote.get('gives') not in (None, 'rights', 'year', 'place') for quote in quotes):
            found.append(f'"notes" ({kind}): a quote has its words, the field of the plate\'s own page ("field") or the address of the other '
                         f'page ("in"), and what it gives where it gives one of the three ("gives": "rights", "year" or "place"), and nothing else')
        elif stated:
            found.append(f'"notes" ({kind}): the words quoted for what the page says of rights state a licence ({", ".join(map(title, stated))}): '
                         f'the note is for a page that states no licence; a plate under a licence has it in its record ("licence")')
        elif forbids:
            found.append(f'"notes" ({kind}): the words quoted for what the page says of rights hold a term that forbids the use '
                         f'({forbids[0]!r}): such a plate is not shown')
        elif not rights or not all(own(quote) for quote in rights):
            found.append(f'"notes" ({kind}): the words of the page\'s box on rights are quoted from the plate\'s own page, with their field '
                         f'("field", and "gives": "rights"), and from no other page: words on rights that are not the page\'s say nothing of it')
        elif not any(NO_RESTRICTIONS_KNOWN.search(quote['words']) for quote in rights):
            found.append(f'"notes" ({kind}): the words quoted from the page\'s box on rights do not say that no known copyright restrictions '
                         f'exist: the note quotes the notice itself')
        elif len(years) != 1 or len(places) != 1:
            found.append(f'"notes" ({kind}): one quote gives the year of publication ("gives": "year") and one the place ("gives": "place"): '
                         f'the plate comes on this ground only where a fetched page gives both in words')
        else:
            year, place = years[0], places[0]
            written = [FIELD_AS_WRITTEN.fullmatch(quote['words']) for quote in (year, place)]
            volume = re.fullmatch(re.escape(RECORD_OF_A_SCAN) + r'([\w.-]+)', text(year.get('in')))
            in_figures = re.findall(r'(?<!\d)\d{4}(?!\d)', written[0].group(2)) if written[0] else []
            if not volume or place.get('in') != year.get('in') or not all(written):
                found.append(f'"notes" ({kind}): the year and the place are each a field of the record of the volume at the Internet Archive '
                             f'("in": {RECORD_OF_A_SCAN}<item>), of one record, as the record\'s file writes the field ("volume":"v. 18 '
                             f'(1916)"): a year or a place that no fetched page gives in words carries no plate')
            elif written[0].group(1) not in YEAR_FIELDS_OF_A_VOLUME or written[1].group(1) not in PLACE_FIELDS_OF_A_VOLUME:
                named = lambda fields: ' or '.join(filter(None, [', '.join(f'"{name}"' for name in fields[:-1]), f'"{fields[-1]}"']))
                found.append(f'"notes" ({kind}): the year is quoted from the record\'s field {named(YEAR_FIELDS_OF_A_VOLUME)} and the place '
                             f'from its field {named(PLACE_FIELDS_OF_A_VOLUME)}, by the field\'s name: the year is quoted from '
                             f'{written[0].group(1)!r} and the place from {written[1].group(1)!r}; a title that holds a year gives no year '
                             f'of publication, and a library whose name holds a city gives no place of it')
            elif len(in_figures) != 1:
                found.append(f'"notes" ({kind}): the field quoted for the year ({year["words"]!r}) holds {len(in_figures)} years in figures: '
                             f'it gives one year, the year of publication')
            elif int(in_figures[0]) >= US_PUBLISHED_BEFORE:
                found.append(f'"notes" ({kind}): the field quoted for the year gives {in_figures[0]}, which is not before {US_PUBLISHED_BEFORE}')
            elif int(in_figures[0]) != (record.get('evidence') or {}).get('latest'):
                found.append(f'"notes" ({kind}): the field quoted for the year gives {in_figures[0]}, and the year of the record\'s ground '
                             f'("evidence.latest") is {(record.get("evidence") or {}).get("latest")}')
            elif not PLACE_IN_THE_UNITED_STATES.search(written[1].group(2)):
                found.append(f'"notes" ({kind}): the field quoted for the place ({place["words"]!r}) names no place in the United States '
                             f'(New York, Philadelphia, Washington or Boston; another city is added to the import first)')
            elif not has('date', year) or not has('publishedIn', place):
                found.append(f'"notes" ({kind}): the quote for the year is one the record has under "read.date", and the quote for the '
                             f'place one it has under "read.publishedIn": the note rests on what the record itself quotes for its ground')
            elif not any(own(quote) and volume.group(1) in quote['words'] for quote in quotes):
                found.append(f'"notes" ({kind}): no words quoted from the plate\'s own page name the volume whose record is quoted '
                             f'({volume.group(1)}): the record of the volume is the one the file\'s page names')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: no sentence on who holds a right, or on whether the plate '
                     f'is free of rights, is typed into a note')
    return found


def published_on_a_notice(record):
    """Whether the record is the ONE more case of the ground of a publication in the United States before 1929
    (answered on 15 December 2026): the page of the file says of rights only that no copyright restrictions are
    known, and the record carries the note for that (NO_KNOWN_RESTRICTIONS) in its form, with the year and the place
    of publication quoted from the record of the volume. A record without the note, or with a note that does not
    hold, is refused as every record whose source does not state the public domain."""
    note = note_of(record, NO_KNOWN_RESTRICTIONS)
    return note is not None and not no_known_restrictions_problems(record, note, [other.get('kind') for other in notes_of(record)])
# The forms of a note on a signature, or a maker's word, that two readings do not give whole or alike ("as"): one for
# each way the readings stand. A form that comes later is added here with its own rule, and no line of a form that
# stands changes.
SIGNATURE_NOT_READ = 'not-read'
# The second form (answered on 17 December 2026): pieces of the signature that both readings give letter for letter,
# where each reading marks the letters it doubts in square brackets.
SIGNATURE_PIECES = 'pieces'
# The third form (answered on 17 December 2026): two readings that differ, so that no letter of the signature is given.
SIGNATURE_DIFFER = 'differ'
# The fourth form (answered on 17 December 2026): one word of which one of two readings doubts a letter, so that the word is not quoted.
SIGNATURE_WORD = 'word'
SIGNATURE_FORMS = (SIGNATURE_NOT_READ, SIGNATURE_PIECES, SIGNATURE_DIFFER, SIGNATURE_WORD)
# The words in which the record of a book says that somebody made its plates.
MAKES_PLATES = re.compile(r'\b(?:drawn|drew|engraved|painted|etched|lithographed|illustrated)\b', re.IGNORECASE)
# A reading that says that its reader doubts something.
SAYS_A_DOUBT = re.compile(r'\bdoubt', re.IGNORECASE)
# A word of a reading that begins with a capital and goes on with a letter: a name, or a piece of one.
A_NAME_OR_A_PIECE = re.compile(r"(?<![^\W\d_])[A-ZÀ-ÖØ-Þ][^\W\d_]")
# A letter that a reading names by itself ("the F", "a crossed t"): a letter that stands alone as a word, but for the
# words "a" and "I".
A_LETTER_NAMED = re.compile(r"(?<![\w'’-])(?![aI](?![\w'’-]))[^\W\d_](?![\w'’-])")
# The kinds that say what was not read, or not found, of who made the picture: one note says it.
ON_WHO_MADE_THE_PICTURE = (MAKER_UNSURE, MAKER_LINE_UNREAD, MAKER_NOT_LETTERED, MAKER_BY_SIGNATURE, MAKER_BY_PAGE_LINES_UNREAD,
                           MAKER_LINES_IN_DOUBT, INITIALS_NOT_READ, MAKER_INITIAL_UNSURE)


# One letter that a reading doubts, in square brackets.
ONE_DOUBTED_LETTER = re.compile(r'\[[^\W\d_]\]')


def pieces_both_give(readings):
    """The pieces of a lettering that both of two readings give letter for letter. Each reading marks a letter it
    doubts in square brackets; without their brackets the two readings are the same signs; and a letter that either
    reading doubts stands in no piece. None where the two readings, without their brackets, are not the same."""
    signs = []
    for reading in readings:
        plain_signs, doubts, inside = [], [], False
        for sign in reading:
            if sign in '[]':
                inside = sign == '['
            else:
                plain_signs.append(sign)
                doubts.append(inside)
        signs.append((''.join(plain_signs), doubts))
    (one, doubts), (other, more) = signs
    if one != other:
        return None
    pieces, piece = [], ''
    for sign, doubted, also in zip(one, doubts, more):
        if doubted or also:
            pieces.append(piece)
            piece = ''
        else:
            piece += sign
    pieces.append(piece)
    return [piece.strip() for piece in pieces if piece.strip()]


def signature_pieces_problems(record, note, kinds):
    """The second form of a note on a signature that two readings do not give whole or alike ("as": "pieces",
    answered on 17 December 2026): both readings give pieces of the signature letter for letter.

    "where" says where on the picture the signature stands, as in the first form. "readings" are the signature as
    each of two readers read it, each letter that the reader doubts in square brackets, one letter a bracket. Without
    their brackets the two readings are the same signs: readings that differ in a letter that neither doubts give no
    piece, and are another form's. At least one reading doubts a letter: a signature that both read whole is quoted
    as read on the plate and needs no note. The pieces that both give (pieces_both_give()) are what the record quotes
    as read on the plate under "read.artist", joined by " / ", and nothing else of the signature is quoted there: no
    letter that a reading doubts is given outside square brackets.

    The form is for a leaf of a book whose credit names somebody. "quotes" are words of a text of the scan of the
    plate's own book ("in") and fields of the record of that book ("field"). A quote of the text holds the credit's
    name whole, and a field of the record holds every word of it: the sentence says that the name rests on both.
    Where the ground rests on who made the plate (GROUNDS_ON_THE_MAKERS), the record quotes that maker's year of
    death under "read.died": a signature in pieces gives nobody a year. The record quotes no maker's line of the
    print as read on the plate, and has no other note on who made the picture.

    The credit is given where the signature stands and the form. Its sentence says that two readings give pieces of
    the signature alike and doubt other letters, that it is not given whole, and that the credit's name rests on the
    text of the plate's own book and on the record of that book: not that the signature is the credited one's."""
    kind, found = note['kind'], []
    where, readings, artist = text(note.get('where')), note.get('readings'), text(record.get('artist'))
    read = record.get('read') or {}
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    words_of = lambda words: re.findall(r'[^\W\d_]+', plain(words).lower())
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the form "{SIGNATURE_PIECES}" is for a leaf of a book at the {ARCHIVE}, whose own book and '
                     f'its record name the one the credit names')
    if not where:
        found.append(f'"notes" ({kind}): "where", where on the picture the signature or the word stands, in plain words')
    elif not PART_OF_A_BIRD.fullmatch(where) or A_LETTER_ALONE.search(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the picture in at most twelve plain words, small '
                     f'letters, with no full stop, figure or bracket and no letter that stands alone')
    pieces = None
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the signature as each of two readers, apart, read it, each doubted letter in '
                     f'square brackets: two readings')
    else:
        stray = [reading for reading in readings if DOUBT_MARK.search(ONE_DOUBTED_LETTER.sub('', reading))]
        pieces = pieces_both_give(readings)
        if stray:
            found.append(f'"notes" ({kind}): {stray[0]!r}: a reading marks a letter it doubts in square brackets, one letter a '
                         f'bracket, and has no other mark of a doubt')
        elif pieces is None:
            found.append(f'"notes" ({kind}): without their brackets the two readings are not the same ({readings[0]!r} and '
                         f'{readings[1]!r}): readings that differ in a letter that neither doubts give no piece, and a form for '
                         f'readings that differ gives no letter')
        elif not any(ONE_DOUBTED_LETTER.search(reading) for reading in readings):
            found.append(f'"notes" ({kind}): neither reading doubts a letter: a signature that both readers read whole is quoted as '
                         f'read on the plate, and no note says that it is not given whole')
        elif not pieces:
            found.append(f'"notes" ({kind}): the two readings give no piece alike: a signature of which no piece was read has the '
                         f'form "{SIGNATURE_NOT_READ}"')
        else:
            on_the_plate = [text(entry.get('words')) for entry in read.get('artist') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
            if on_the_plate != [' / '.join(pieces)]:
                found.append(f'"notes" ({kind}): "read.artist" quotes the signature as read on the plate ("on": "plate") in the pieces '
                             f'that both readings give, {" / ".join(pieces)!r}, and in nothing else ({on_the_plate}): no letter that a '
                             f'reading doubts is given outside square brackets')
    if artist == ARTIST_NOT_NAMED or not artist:
        found.append(f'"notes" ({kind}): the credit names nobody: the form "{SIGNATURE_PIECES}" is for a credit that names the one '
                     f'whom the quoted words name')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and artist and artist != ARTIST_NOT_NAMED:
        quotes = note_quotes(note)
        of_the_text = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                           or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        of_the_record = lambda quote: bool(text(quote.get('field'))) and 'in' not in quote
        name = words_of(artist)
        in_order = lambda words: ' '.join(name) in ' '.join(words_of(words))
        if not all(of_the_text(quote) or of_the_record(quote) for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are of a text of the scan of the plate\'s own book ("in": its address) '
                         f'or of the record of that book, each with its field ("field"), and of no other page')
        elif not any(of_the_text(quote) and in_order(quote['words']) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book hold the credit\'s name, '
                         f'{artist}, whole: a credit\'s name that the quoted words do not hold rests on nothing')
        elif not any(of_the_record(quote) and all(word in words_of(quote['words']) for word in name) for quote in quotes):
            found.append(f'"notes" ({kind}): no field quoted from the record of the plate\'s own book holds the credit\'s name, '
                         f'{artist}: the sentence says that the name rests on the book\'s text and on its record')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS and not any(
            isinstance(entry, dict) and text(entry.get('who')) == artist and isinstance(entry.get('died'), int) and text(entry.get('words'))
            for entry in read.get('died') or []):
        found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" rests on who made the plate and on when they died, and '
                     f'the record quotes no year of death for {artist or "the maker"} ("read.died"): a signature in pieces gives '
                     f'nobody a year')
    if lettered_makers(record):
        found.append(f'"notes" ({kind}): the record quotes a maker\'s line as read on the plate ({lettered_makers(record)[0]!r}): '
                     f'the note is for a picture that bears a signature and no such line')
    beside = [other for other in ON_WHO_MADE_THE_PICTURE if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says what was not read of who made the picture')
    if set(note) - {'kind', 'as', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "as", "where", "readings" and "quotes", and nothing else: no name, no letter and no '
                     f'sentence on whose signature it is is typed into a note')
    return found


def signature_differ_problems(record, note, kinds):
    """The third form of a note on a signature that two readings do not give whole or alike ("as": "differ",
    answered on 17 December 2026): the two readings of the scan do not give the signature alike.

    "where" says where on the picture the signature stands, as in the other forms. "readings" are what each of two
    readers made of the signature, in plain words and with no letter of it: a reading has no square bracket, no word
    that begins with a capital and goes on (a name, or a piece of one), no letter named by itself and no word of the
    credit's name; and the two say different things, because the form is for readings that differ. The record quotes
    nothing as read on the plate under "read.artist": no letter of such a signature is quoted, in the record either.

    The form is for a leaf of a book whose credit names somebody. "quotes" are of two places. Lines of ONE text of
    the scan of the plate's own book ("in": its address), each a quote that the record has under "read.artist"; one
    of them holds every word of the credit's name, in whichever order the line has them. And the creators' field of
    the record of that book ("field": "creator"), value for value as "pageSays.creator" has it; no value holds the
    last word of the credit's name, because a record that names the credited one is what another kind quotes. Where
    the ground rests on who made the plate (GROUNDS_ON_THE_MAKERS), the record quotes that maker's year of death
    under "read.died": a signature that two readings do not give alike gives nobody a year. The record has no other
    note on who made the picture.

    The credit is given where the signature stands and the form. Its sentence says that two readings do not give the
    signature alike, that no letter of it is quoted, and that the credit's name rests on lines of the text of the
    plate's own book, which name that one, while the record of that book does not: not that the signature is the
    credited one's."""
    kind, found = note['kind'], []
    where, readings, artist = text(note.get('where')), note.get('readings'), text(record.get('artist'))
    read, says = record.get('read') or {}, record.get('pageSays') or {}
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    words_of = lambda words: re.findall(r'[^\W\d_]+', plain(words).lower())
    name = words_of(artist) if artist and artist != ARTIST_NOT_NAMED else []
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the form "{SIGNATURE_DIFFER}" is for a leaf of a book at the {ARCHIVE}, whose own text names '
                     f'the one the credit names')
    if not where:
        found.append(f'"notes" ({kind}): "where", where on the picture the signature or the word stands, in plain words')
    elif not PART_OF_A_BIRD.fullmatch(where) or A_LETTER_ALONE.search(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the picture in at most twelve plain words, small '
                     f'letters, with no full stop, figure or bracket and no letter that stands alone')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers, apart, made of the signature, in plain words: two readings')
    else:
        bracketed = [reading for reading in readings if DOUBT_MARK.search(reading)]
        pieces = [reading for reading in readings if A_NAME_OR_A_PIECE.search(reading)]
        alone = [reading for reading in readings if A_LETTER_NAMED.search(reading)]
        named = [reading for reading in readings if any(word in words_of(reading) for word in name)]
        if bracketed:
            found.append(f'"notes" ({kind}): {bracketed[0]!r} marks a letter or a word as in doubt: a form for readings that differ '
                         f'gives no letter, in square brackets either; a reading says in plain words what its reader made of the '
                         f'signature')
        elif pieces:
            found.append(f'"notes" ({kind}): {pieces[0]!r} has a word that begins with a capital ({A_NAME_OR_A_PIECE.search(pieces[0]).group(0)}…): '
                         f'a name, or a piece of one, is not given by a form for readings that differ')
        elif alone:
            found.append(f'"notes" ({kind}): {alone[0]!r} names a letter by itself ({A_LETTER_NAMED.search(alone[0]).group(0)}): a form '
                         f'for readings that differ gives no letter')
        elif named:
            found.append(f'"notes" ({kind}): {named[0]!r} has a word of the credit\'s name: a form for readings that differ gives no '
                         f'letter of the signature, and no name')
        elif text(readings[0]) == text(readings[1]):
            found.append(f'"notes" ({kind}): the two readings say the same ({readings[0]!r}): the form "{SIGNATURE_DIFFER}" is for '
                         f'readings that differ, and each says what its reader made of the signature')
    if not name:
        found.append(f'"notes" ({kind}): the credit names nobody: the form "{SIGNATURE_DIFFER}" is for a credit that names the one '
                     f'whom the quoted lines name; a signature that was not read, on a credit that names nobody, has the form '
                     f'"{SIGNATURE_NOT_READ}"')
    on_the_plate = [text(entry.get('words')) for entry in read.get('artist') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
    if on_the_plate:
        found.append(f'"notes" ({kind}): "read.artist" quotes {on_the_plate[0]!r} as read on the plate ("on": "plate"): no letter of a '
                     f'signature that two readings do not give alike is quoted, in the record either')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and name:
        quotes = note_quotes(note)
        of_the_text = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                           or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        of_the_record = lambda quote: text(quote.get('field')) == 'creator' and 'in' not in quote
        lines, creators = [quote for quote in quotes if of_the_text(quote)], [text(quote['words']) for quote in quotes if of_the_record(quote)]
        as_the_record = lambda quote: any(isinstance(entry, dict) and text(entry.get('in')) == text(quote.get('in'))
                                          and text(entry.get('words')) == text(quote.get('words')) for entry in read.get('artist') or [])
        if not all(of_the_text(quote) or of_the_record(quote) for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are lines of a text of the scan of the plate\'s own book ("in": its '
                         f'address) and the creators\' field of the record of that book ("field": "creator"), and of no other page')
        elif not lines or len({text(quote.get('in')) for quote in lines}) != 1:
            found.append(f'"notes" ({kind}): the lines quoted are of ONE text of the scan of the plate\'s own book ("in": its address): '
                         f'the sentence says that the credit\'s name rests on lines of that text')
        elif not all(as_the_record(quote) for quote in lines):
            found.append(f'"notes" ({kind}): the lines of the book\'s text are quoted as the record quotes them: each is a quote that '
                         f'"read.artist" has, with the same address and the same words')
        elif not any(all(word in words_of(quote['words']) for word in name) for quote in lines):
            found.append(f'"notes" ({kind}): no line quoted from the text of the plate\'s own book holds every word of the credit\'s '
                         f'name, {artist}: a credit\'s name that the quoted words do not hold rests on nothing')
        elif sorted(creators) != sorted(value.strip() for value in text(says.get('creator')).split(' | ') if value.strip()):
            found.append(f'"notes" ({kind}): the creators\' field of the record of the book is quoted value for value ("field": '
                         f'"creator"), as the values of the record\'s "pageSays.creator" stand there with " | " between them: the '
                         f'sentence says that the record of the book does not name the credited one')
        elif any(name[-1] in words_of(value) for value in creators):
            found.append(f'"notes" ({kind}): a value of the creators\' field holds {artist.split()[-1]!r}, a word of the credit\'s name: '
                         f'a record of the book that names the credited one is what the credit\'s name rests on, and the sentence '
                         f'of this form says that the record does not name that one')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS and not any(
            isinstance(entry, dict) and text(entry.get('who')) == artist and isinstance(entry.get('died'), int) and text(entry.get('words'))
            for entry in read.get('died') or []):
        found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" rests on who made the plate and on when they died, and '
                     f'the record quotes no year of death for {artist or "the maker"} ("read.died"): a signature that two readings '
                     f'do not give alike gives nobody a year')
    beside = [other for other in ON_WHO_MADE_THE_PICTURE if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says what was not read of who made the picture')
    if set(note) - {'kind', 'as', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "as", "where", "readings" and "quotes", and nothing else: no name, no letter and no '
                     f'sentence on whose signature it is is typed into a note')
    return found


def signature_word_problems(record, note, kinds):
    """The fourth form of a note on a signature, or a maker's word, that two readings do not give whole or alike
    ("as": "word", answered on 17 December 2026): the print bears one small word where such a print names its maker;
    one of two readings of the scan gives it for certain and the other doubts one letter of it.

    "where" says where on the print the word stands, as in the other forms. "readings" are what each of two readers
    made of the word, in plain words and with no letter of it: a reading has no square bracket, no word that begins
    with a capital and goes on, no letter named by itself and no word of the credit's name, which would spell the
    word; and one of the two says a doubt (SAYS_A_DOUBT) where the other does not. The record quotes nothing as read
    on the plate under "read.artist": a word of which one reading doubts a letter is not quoted, in the record either.

    The form is for a leaf of a book whose credit names somebody. "quotes" are fields of the record of the plate's
    own book ("field", no address), each a quote that the record has under "read.artist": the creators' field
    ("creator"), one value of which holds every word of the credit's name; and another field, whose words hold the
    last word of the credit's name and say that this one made the plates (MAKES_PLATES). Where the ground rests on
    who made the plate (GROUNDS_ON_THE_MAKERS), the record quotes that maker's year of death under "read.died": a
    word that is not quoted gives nobody a year. The record has no other note on who made the picture.

    The credit is given where the word stands and the form. Its sentence says that one of two readings gives the word
    for certain and the other doubts one letter of it, that the word is not quoted, and that the credit names the one
    whom the record of the plate's book names as the maker of its plates: not that the word is that one's name."""
    kind, found = note['kind'], []
    where, readings, artist = text(note.get('where')), note.get('readings'), text(record.get('artist'))
    read = record.get('read') or {}
    words_of = lambda words: re.findall(r'[^\W\d_]+', plain(words).lower())
    name = words_of(artist) if artist and artist != ARTIST_NOT_NAMED else []
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the form "{SIGNATURE_WORD}" is for a leaf of a book at the {ARCHIVE}, whose record names the '
                     f'one the credit names')
    if not where:
        found.append(f'"notes" ({kind}): "where", where on the picture the signature or the word stands, in plain words')
    elif not PART_OF_A_BIRD.fullmatch(where) or A_LETTER_ALONE.search(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the picture in at most twelve plain words, small '
                     f'letters, with no full stop, figure or bracket and no letter that stands alone')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers, apart, made of the word, in plain words: two readings')
    else:
        bracketed = [reading for reading in readings if DOUBT_MARK.search(reading)]
        pieces = [reading for reading in readings if A_NAME_OR_A_PIECE.search(reading)]
        alone = [reading for reading in readings if A_LETTER_NAMED.search(reading)]
        named = [reading for reading in readings if any(word in words_of(reading) for word in name)]
        if bracketed:
            found.append(f'"notes" ({kind}): {bracketed[0]!r} marks a letter as in doubt: the form "{SIGNATURE_WORD}" gives no letter '
                         f'of the word, in square brackets either, because the other reading would give the doubted letter outside '
                         f'them; a reading says in plain words what its reader made of the word')
        elif pieces:
            found.append(f'"notes" ({kind}): {pieces[0]!r} has a word that begins with a capital ({A_NAME_OR_A_PIECE.search(pieces[0]).group(0)}…): '
                         f'a name, or a piece of one, is not given by the form "{SIGNATURE_WORD}"')
        elif alone:
            found.append(f'"notes" ({kind}): {alone[0]!r} names a letter by itself ({A_LETTER_NAMED.search(alone[0]).group(0)}): the form '
                         f'"{SIGNATURE_WORD}" gives no letter of the word')
        elif named:
            found.append(f'"notes" ({kind}): {named[0]!r} has a word of the credit\'s name: a reading that spells the word gives the '
                         f'letter that the other reading doubts, outside square brackets')
        elif sum(bool(SAYS_A_DOUBT.search(reading)) for reading in readings) != 1:
            found.append(f'"notes" ({kind}): the form "{SIGNATURE_WORD}" is for a word that one of two readings gives for certain and of '
                         f'which the other doubts a letter: one reading says a doubt, and the other does not')
    if not name:
        found.append(f'"notes" ({kind}): the credit names nobody: the form "{SIGNATURE_WORD}" is for a credit that names the one whom '
                     f'the record of the book names; a signature that was not read, on a credit that names nobody, has the form '
                     f'"{SIGNATURE_NOT_READ}"')
    on_the_plate = [text(entry.get('words')) for entry in read.get('artist') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
    if on_the_plate:
        found.append(f'"notes" ({kind}): "read.artist" quotes {on_the_plate[0]!r} as read on the plate ("on": "plate"): a word of which '
                     f'one reading doubts a letter is not quoted, in the record either')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and name:
        quotes = note_quotes(note)
        as_the_record = lambda quote: any(isinstance(entry, dict) and 'in' not in entry and text(entry.get('field')) == text(quote.get('field'))
                                          and text(entry.get('words')) == text(quote.get('words')) for entry in read.get('artist') or [])
        creators = [quote for quote in quotes if text(quote.get('field')) == 'creator']
        others = [quote for quote in quotes if text(quote.get('field')) != 'creator']
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): the words quoted are fields of the record of the plate\'s own book ("field": its name, and no '
                         f'address), and of no other page: the sentence says that the record of the book names the credited one')
        elif not all(as_the_record(quote) for quote in quotes):
            found.append(f'"notes" ({kind}): the fields of the record of the book are quoted as the record quotes them: each is a quote '
                         f'that "read.artist" has, with the same field and the same words')
        elif not any(all(word in words_of(quote['words']) for word in name) for quote in creators):
            found.append(f'"notes" ({kind}): no words quoted from the creators\' field of the record of the book ("field": "creator") hold '
                         f'every word of the credit\'s name, {artist}: a credit\'s name that the quoted words do not hold rests on nothing')
        elif not any(name[-1] in words_of(quote['words']) and MAKES_PLATES.search(quote['words']) for quote in others):
            found.append(f'"notes" ({kind}): no words quoted from another field of the record of the book say that {artist.split()[-1]} '
                         f'made its plates (drawn, engraved, painted, etched, lithographed or illustrated): the sentence says that the '
                         f'record names that one as the maker of its plates')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS and not any(
            isinstance(entry, dict) and text(entry.get('who')) == artist and isinstance(entry.get('died'), int) and text(entry.get('words'))
            for entry in read.get('died') or []):
        found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" rests on who made the plate and on when they died, and '
                     f'the record quotes no year of death for {artist or "the maker"} ("read.died"): a maker\'s word that is not '
                     f'quoted gives nobody a year')
    beside = [other for other in ON_WHO_MADE_THE_PICTURE if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says what was not read of who made the picture')
    if set(note) - {'kind', 'as', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "as", "where", "readings" and "quotes", and nothing else: no name, no letter and no '
                     f'sentence on whose word it is is typed into a note')
    return found


def signature_in_doubt_problems(record, note, kinds):
    """A note on a signature, or a maker's word, on the picture that two readings do not give whole or alike
    (SIGNATURE_IN_DOUBT, answered on 17 December 2026).

    "where" says where on the picture the signature or the word stands, in at most twelve plain words, small letters,
    which the credit sets into its sentence. "as" is the form, how the two readings stand (SIGNATURE_FORMS).
    "readings" are what each of two readers, apart, made of it. "quotes" are words of the plate's own page or of the
    record of its own book, each with its field.

    The first form ("as": "not-read") is for a signature that was not read. Its readings say in plain words what
    each reader made of the signature. No letter that one of the two doubts is given: a reading has no square
    bracket (a letter in brackets is a piece that was read, and belongs to another form), no word that begins with
    a capital and goes on (a name, or a piece of one), and the letters that it names by themselves ("the F") are
    the letters that the other reading names, in the same order. The credit of that form names nobody ("artist not
    named"), and its ground rests on no maker: where a ground counts a maker, the record quotes that maker's year of
    death ("evidence.last" and "evidence.died", "read.died", "pageSays.people"), and a signature that was not read
    gives nobody whose year could be counted. The record quotes no maker's line as read on the plate, and has no
    other note on who made the picture.

    What the refusals read. That the credit names nobody: "artist". That the ground rests on no maker: "ground"
    (GROUNDS_ON_THE_MAKERS). A year of death that the record keeps for anybody although the credit names nobody:
    "evidence.died", "evidence.painter", "read.died" and "pageSays.people". A maker's line that was read:
    "read.artist", "on": "plate" (lettered_makers())."""
    kind, found = note['kind'], []
    form, where, readings = note.get('as'), text(note.get('where')), note.get('readings')
    if form not in SIGNATURE_FORMS:
        found.append(f'"notes" ({kind}): "as", how the two readings stand, one of: {", ".join(SIGNATURE_FORMS)}')
        return found
    if form == SIGNATURE_PIECES:
        # the second form has a rule of its own, and no line of the first form's rule reads its note
        return signature_pieces_problems(record, note, kinds)
    if form == SIGNATURE_DIFFER:
        # so has the third
        return signature_differ_problems(record, note, kinds)
    if form == SIGNATURE_WORD:
        # and the fourth
        return signature_word_problems(record, note, kinds)
    if not where:
        found.append(f'"notes" ({kind}): "where", where on the picture the signature or the word stands, in plain words')
    elif not PART_OF_A_BIRD.fullmatch(where) or A_LETTER_ALONE.search(where):
        found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the picture in at most twelve plain words, small '
                     f'letters, with no full stop, figure or bracket and no letter that stands alone')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers, apart, made of the signature or the word: two readings')
    elif form == SIGNATURE_NOT_READ:
        named = [A_LETTER_NAMED.findall(reading) for reading in readings]
        bracketed = [reading for reading in readings if DOUBT_MARK.search(reading)]
        pieces = [reading for reading in readings if A_NAME_OR_A_PIECE.search(reading)]
        if bracketed:
            found.append(f'"notes" ({kind}): {bracketed[0]!r} marks a letter or a word as in doubt: a letter in square brackets is a '
                         f'piece of a signature that was read, which this form does not hold; a reading of a signature that was not '
                         f'read says in plain words what its reader made of it')
        elif pieces:
            found.append(f'"notes" ({kind}): {pieces[0]!r} has a word that begins with a capital ({A_NAME_OR_A_PIECE.search(pieces[0]).group(0)}…): '
                         f'a name, or a piece of one, is not given by a note on a signature that was not read')
        elif named[0] != named[1]:
            found.append(f'"notes" ({kind}): the letters that the two readings name by themselves differ ({" ".join(named[0]) or "none"} '
                         f'and {" ".join(named[1]) or "none"}): no letter that one of the two readers doubts is given, in a reading either')
    if form == SIGNATURE_NOT_READ:
        evidence, says = record.get('evidence') or {}, record.get('pageSays') or {}
        if text(record.get('artist')) != ARTIST_NOT_NAMED:
            found.append(f'"notes" ({kind}): the credit names {text(record.get("artist"))}: the form for a signature that was not read '
                         f'is for a credit that says "{ARTIST_NOT_NAMED}"; a credit\'s name that no quoted words hold rests on nothing')
        if record.get('ground') in GROUNDS_ON_THE_MAKERS:
            found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" rests on who made the plate and on when they died, '
                         f'and the record quotes no year of death for a maker whose signature was not read: such a plate stands on '
                         f'another ground')
        elif (evidence.get('died') is not None or evidence.get('painter') is not None or (record.get('read') or {}).get('died')
              or says.get('people')):
            found.append(f'"notes" ({kind}): the record keeps a year of death ("evidence.died", "evidence.painter", "read.died" or '
                         f'"pageSays.people"), and its credit names nobody: a signature that was not read gives nobody whose year '
                         f'could be counted')
        if lettered_makers(record):
            found.append(f'"notes" ({kind}): the record quotes a maker\'s line as read on the plate ({lettered_makers(record)[0]!r}): '
                         f'the note is for a picture whose signature was not read')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and not all(text(quote.get('field')) and 'in' not in quote for quote in note_quotes(note)):
        found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page or of the record of its own book, each with its '
                     f'field ("field"), and of no other page')
    beside = [other for other in ON_WHO_MADE_THE_PICTURE if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}": one note says what was not read of who made the picture')
    if set(note) - {'kind', 'as', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "as", "where", "readings" and "quotes", and nothing else: no name, no letter and no '
                     f'sentence on whose signature it is is typed into a note')
    return found
# The word by which a line of a print claims a copyright ("COPYRIGHT, 1920, BY …", "Copyright 1920"), in capitals or not.
A_COPYRIGHT_LINE = re.compile(r'\bcopyright\b', re.I)
# What a quote of the note for a copyright line in the print gives ("gives").
PRINT_GIVES = ('line', 'title page', 'year', 'publisher')


def copyright_line_in_print_problems(record, note, kinds):
    """A note on what the print itself says of rights and of its publisher beside the record of its book
    (COPYRIGHT_LINE_IN_PRINT, answered on 17 December 2026).

    The note is for a leaf of a book at the Internet Archive on the ground of a publication in the United States
    before 1929, whose book record states no rights ("pageSays.rights": "none"). A record of a book that holds a
    copyright notice of its own has the base's form for it ("pageSays.copyrightNotice"), whose sentence says that the
    source notes a copyright in its record of the book: a line of the print is no field of that record, and that form
    does not take it.

    "quotes" are four, and each says what it gives ("gives"): the copyright line ("line") and the title page's line
    for its publisher ("title page"), both quoted from ONE text of the scan of the plate's own book ("in": its
    address, a row of the fetch table); and the record's fields for the year ("year") and for the publisher
    ("publisher"), each as the record quotes it ("read.date", "read.publishedIn", with its field). The copyright line
    holds the word for a copyright and one year, which is the record's year. The title page's line names a place in
    the United States and does not hold the firm of the record's field: the sentence says that the title page prints
    another publisher. That the two lines stand in the text is held by the check of the fetched files, which reads it.

    The credit is given the kind alone. Its sentence says that the record of the book states no rights, that the
    number of the journal the plate is in carries a copyright line of the volume's year, as a machine read it, and
    that the record names one publisher while the volume's own title page prints another, both with a place in the
    United States. It does not say who holds a right, that the line is in force, or that it is not."""
    kind, found = note['kind'], []
    says, evidence = record.get('pageSays') or {}, record.get('evidence') or {}
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the Internet Archive, whose print carries a line that the '
                     f'record of the book does not have')
    if record.get('ground') != 'us-before-1929':
        found.append(f'"notes" ({kind}): the note is for a record on the ground us-before-1929, a publication in the United States before '
                     f'{US_PUBLISHED_BEFORE}, and this record\'s ground is {record.get("ground")}: the note is taken beside no other '
                     f'ground')
    if says.get('rights') != 'none' or says.get('copyrightNotice') is not None or says.get('licence') is not None:
        found.append(f'"notes" ({kind}): the note is for a record whose book record states no rights ("pageSays.rights": "none"): a '
                     f'record of a book that holds a copyright notice of its own, or a statement on rights, has that under "pageSays", '
                     f'and its credit says what the record holds')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted:
        quotes = note_quotes(note)
        gives = lambda what: [quote for quote in quotes if quote.get('gives') == what]
        item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
        of_the_scan = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                           or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        own = lambda quote: bool(text(quote.get('field'))) and 'in' not in quote
        read = record.get('read') or {}
        has = lambda name, quote: any(isinstance(entry, dict) and 'in' not in entry and entry.get('field') == quote.get('field')
                                      and text(entry.get('words')) == quote['words'] for entry in read.get(name) or [])
        if any(set(quote) - {'field', 'in', 'words', 'gives'} or quote.get('gives') not in PRINT_GIVES for quote in quotes):
            found.append(f'"notes" ({kind}): a quote has its words, the address of the text of the scan ("in") or the field of the record '
                         f'of the book ("field"), and what it gives ("gives": "line", "title page", "year" or "publisher"), and nothing else')
        elif any(len(gives(what)) != 1 for what in PRINT_GIVES):
            found.append(f'"notes" ({kind}): one quote gives the copyright line ("gives": "line"), one the title page\'s line for its '
                         f'publisher ("title page"), one the record\'s field for the year ("year") and one its field for the publisher '
                         f'("publisher"): four quotes, one of each')
        else:
            line, page, year, publisher = (gives(what)[0] for what in PRINT_GIVES)
            in_figures = re.findall(r'(?<!\d)\d{4}(?!\d)', line['words'])
            firm = lettered(publisher['words'].split(':')[-1])
            if not of_the_scan(line) or not of_the_scan(page) or line.get('in') != page.get('in'):
                found.append(f'"notes" ({kind}): the copyright line and the title page\'s line are quoted from ONE text of the scan of the '
                             f'plate\'s own book ("in": its address, a file of {item.group(1) if item else "the book"} at the Internet '
                             f'Archive and a row of the fetch table): a line that no fetched text holds is not said')
            elif not A_COPYRIGHT_LINE.search(line['words']) or len(in_figures) != 1:
                found.append(f'"notes" ({kind}): the line quoted ({line["words"]!r}) is a copyright line of the print: it has the word '
                             f'for a copyright and one year in figures')
            elif in_figures[0] != text(record.get('date')) or int(in_figures[0]) != evidence.get('latest'):
                found.append(f'"notes" ({kind}): the copyright line gives {in_figures[0]}, and the record\'s year is {record.get("date")} '
                             f'("date"; the year of its ground, "evidence.latest", is {evidence.get("latest")}): the sentence says that '
                             f'the line is of the volume\'s year')
            elif not re.search(PLACE_IN_THE_UNITED_STATES.pattern, page['words'], re.I):
                found.append(f'"notes" ({kind}): the title page\'s line ({page["words"]!r}) names no place in the United States (New York, '
                             f'Philadelphia, Washington or Boston; another city is added to the import first): the sentence says that '
                             f'both publishers give one')
            elif not own(year) or not own(publisher) or not has('date', year) or not has('publishedIn', publisher):
                found.append(f'"notes" ({kind}): the record\'s fields for the year and for the publisher are quoted as the record quotes '
                             f'them: the quote for the year is one the record has under "read.date" and the quote for the publisher one '
                             f'it has under "read.publishedIn", each with its field')
            elif not firm or firm in lettered(page['words']):
                found.append(f'"notes" ({kind}): the title page\'s line holds the firm of the record\'s field for the publisher '
                             f'({publisher["words"].split(":")[-1].strip()!r}): the note is for a title page that prints another '
                             f'publisher than the record names')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: no sentence on who holds a right, or on whether the line '
                     f'is in force, is typed into a note')
    return found
def firm_lettered_alone_problems(record, note, kinds):
    """A note on a firm that the print letters as its one maker, and nobody who drew the bird (FIRM_LETTERED_ALONE,
    answered on 17 December 2026).

    The note is for a leaf of a book at the Internet Archive whose credit names no artist ("artist not named") and
    whose ground rests on no maker. "firm" is the firm's name as the record of the book gives it. "readings" are the
    firm's line as each of two readers read it, each doubted letter in square brackets: with the brackets taken away
    the two are alike, hold the firm's name, and hold the line's word for putting on stone and its word for
    colouring, and no word for drawing or painting. "quotes" are words of the record of the plate's own book, each
    with its field, one of which names the firm with a word for putting on stone and a word for colouring; words of a
    text of the plate's own book ("in": its address) may stand beside them, as its preface's words on the plates.

    What the refusals read: the credit's first line is the record's "artist"; the ground is its "ground"; a line of
    the print that says who drew or painted it is looked for among the record's quotes of the plate ("read.artist",
    "on": "plate"); a year of death of the firm under "read.died", among "pageSays.people" and as "evidence.last".
    The credit is given the firm's name, and its sentence says that the print letters one line of a maker, a firm,
    which put it on stone and coloured it, that it letters nobody who drew the bird, that the credit says artist not
    named, and that who drew the bird is not known. It names nobody of the firm and does not say that the firm drew
    the bird."""
    kind, found = FIRM_LETTERED_ALONE, []
    firm = text(note.get('firm'))
    read = record.get('read') or {}
    drawing = lambda words: LETTERED_DRAWING.search(plain(words))
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose record names the firm; a file of '
                     f'{COMMONS} that letters a maker whom its credit does not name has the note "{MAKER_LETTERED_NOT_NAMED}"')
    if text(record.get('artist')) != ARTIST_NOT_NAMED:
        found.append(f'"notes" ({kind}): the credit names {record.get("artist")!r}: the note is for a plate whose credit says '
                     f'"{ARTIST_NOT_NAMED}", because its print letters a firm and nobody who drew the bird')
    if record.get('ground') in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the record stands on the ground "{record.get("ground")}", which rests on who made the plate: '
                     f'a plate whose one lettered maker is a firm, which has no year of death, stands on a ground that asks for no maker')
    if not firm or not FIRM_NAME.search(firm):
        found.append(f'"notes" ({kind}): "firm", the firm\'s name as the record of the book gives it ("… & Co."): a person who put '
                     f'the print on stone or engraved it has the note "{DRAWER_NOT_LETTERED}", and the credit names that one')
        firm = ''
    readings = note.get('readings')
    readings = [text(reading) for reading in readings] if isinstance(readings, list) else []
    sure = [re.sub(r'[\[\]]', '', reading) for reading in readings]
    if len(readings) != 2 or not all(readings):
        found.append(f'"notes" ({kind}): "readings", the firm\'s line as each of two readers read it, each doubted letter in square '
                     f'brackets: two readings')
    elif any(reading.count('[') != reading.count(']') or re.search(r'\[[^\]]{2,}\]|\[\]', reading) for reading in readings):
        found.append(f'"notes" ({kind}): a reading of the firm\'s line has a square bracket that is not closed or that holds more or '
                     f'less than one sign: each doubted letter stands in square brackets of its own')
    elif plain(sure[0]) != plain(sure[1]):
        found.append(f'"notes" ({kind}): the two readings of the firm\'s line differ beyond the letters they doubt ({readings[0]!r} and '
                     f'{readings[1]!r}): a letter that the two readers read otherwise is in square brackets in neither, and no '
                     f'doubted letter stands outside square brackets')
    else:
        if firm and plain(firm.rstrip('.')) not in plain(sure[0]):
            found.append(f'"notes" ({kind}): the readings of the firm\'s line do not hold {firm!r}: the firm the note names is the '
                         f'one the print letters')
        if not ON_STONE.search(sure[0]) or not COLOURED_IT.search(sure[0]):
            found.append(f'"notes" ({kind}): the readings of the firm\'s line do not hold its word for putting on stone ("lith") and '
                         f'its word for colouring ("col"): the sentence says that the firm put the print on stone and coloured it')
        if drawing(sure[0]):
            found.append(f'"notes" ({kind}): the firm\'s line holds a word for drawing or painting ({drawing(sure[0]).group(0)}): the '
                         f'note is for a print that letters nobody who drew the bird')
    drawn = [line for line in lettered_makers(record) if drawing(line)]
    if drawn:
        found.append(f'"notes" ({kind}): the record quotes a line of the print that says who drew or painted it ({drawn[0]!r}): the '
                     f'note is for a print that letters nobody who drew the bird')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                       or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    of_the_record = lambda quote: bool(text(quote.get('field'))) and 'in' not in quote
    if unquoted or not firm:
        pass
    elif not all(of_the_record(quote) or of_the_book(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the record of the plate\'s own book, each with its field ("field"), or '
                     f'of a text of that book ("in": its address), and of no other page')
    elif not any(of_the_record(quote) and plain(firm.rstrip('.')) in plain(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no words quoted from the record of the book hold {firm!r}: the firm\'s name is the one that '
                     f'record gives, quoted with its field')
    elif not any(of_the_record(quote) and plain(firm.rstrip('.')) in plain(quote['words']) and ON_STONE.search(quote['words'])
                 and COLOURED_IT.search(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no quoted words of the record of the book name {firm!r} with a word for putting on stone '
                     f'and a word for colouring: what the firm did is what the record says of its line, quoted')
    elif any(re.search(r'(?<!\d)1[5-9]\d\d(?!\d)\s*-\s*1[5-9]\d\d(?!\d)', quote['words']) and plain(firm.rstrip('.')) in plain(quote['words'])
             for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted for the firm hold the years of a life: the note is for a firm, which has '
                     f'no year of death')
    if firm:
        evidence = record.get('evidence') if isinstance(record.get('evidence'), dict) else {}
        died = [('read.died', text(entry.get('who'))) for entry in read.get('died') or [] if isinstance(entry, dict)]
        died += [('pageSays.people', text(pair[0])) for pair in (record.get('pageSays') or {}).get('people') or []
                 if isinstance(pair, (list, tuple)) and pair]
        died.append(('evidence.last', text(evidence.get('last'))))
        for where in dict.fromkeys(where for where, who in died if who and plain(firm.rstrip('.')) in plain(who)):
            found.append(f'"notes" ({kind}): the record gives a year of death for {firm!r} ("{where}"): a firm has none')
    beside = [said for said in (*ON_WHO_MADE_THE_PICTURE, DRAWER_NOT_LETTERED, STONE_BY_A_FIRM, MAKER_LETTERED_NOT_NAMED, AUTHOR_NOT_CREDITED,
                                MAKER_LINE_CUT_OFF) if said in kinds and said != kind]
    if beside:
        found.append(f'"notes" ({kind}): one note on the maker\'s line: beside "{beside[0]}" this note is left out')
    if set(note) - {'kind', 'firm', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "firm", "readings" and "quotes", and nothing else: no name of anybody of the '
                     f'firm, and no sentence that says who of the firm worked on the print or that the firm drew the bird')
    return found
# The words in which an explanation of the plates says that its entries are of the specimens that were figured.
SPECIMENS_FIGURED = re.compile(r'\bspecimens?\s+figured\b|\bfigured\s+specimens?\b', re.I)
# A word for a male, as a text of a book has it beside a specimen (never the last letters of "female").
MALE_IN_AN_ENTRY = re.compile(r'(?<![a-z])male\b|\bmas\b|♂', re.I)


def sex_by_book_entry_problems(record, note, kinds):
    """A note on the sex of the bird by the entry of the book's own explanation of the plates (SEX_BY_BOOK_ENTRY,
    answered on 17 December 2026).

    The note is for a leaf of a book at the Internet Archive whose record says what the plate shows ("shows": the
    female) on words of a fetched page, where the sheet letters no word of a sex. "name" is the name the plate
    letters, and "readings" are the plate's lettering of it as each of two readers read it: both hold the name, with
    no word for a sex, and the record quotes the name as read on the plate ("read.name", "on": "plate"). "quotes" are
    two, of ONE text of the scan of the plate's own book: the entry of the explanation of the plates ("entry": true),
    which begins with the lettered name and gives the specimen's sex, the sex the record says, and no other; and the
    footnote that says that the entries are of the specimens figured ("footnote": true). The entry's words are words
    the record quotes for what its plate shows ("read.shows").

    That the text holds one entry with the lettered name, and no second, is held by the check of the fetched files,
    which reads the text. The credit is given the lettered name; its sentence says that the print letters no word of
    a sex, that the record says the sex because the volume's own explanation of the plates gives the specimen figured
    under the lettered name as of that sex, that the entry is taken for this plate's by the lettered name and not by
    the plate's number, and that the book is quoted as a machine read it."""
    kind, found = SEX_BY_BOOK_ENTRY, []
    name = text(note.get('name'))
    read = record.get('read') or {}
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose own volume explains its plates')
    if record.get('shows') not in SHOWS:
        found.append(f'"notes" ({kind}): the record does not say what its plate shows ("shows"): the note says by what the record '
                     f'says the sex, and a record that says none has no such note')
    if lettered_female(record):
        found.append(f'"notes" ({kind}): the record quotes the sheet\'s own word for the female ("read.shows", "on": "plate"): the '
                     f'note is for a print that letters no word of a sex')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the plate letters, by which the entry of the explanation is taken for this plate\'s')
    readings = note.get('readings')
    readings = [text(reading) for reading in readings] if isinstance(readings, list) else []
    on_the_plate = [text(entry.get('words')) for entry in read.get('name') or [] if isinstance(entry, dict) and entry.get('on') == 'plate']
    if len(readings) != 2 or not all(readings):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings')
    elif name and not all(lettered(name) in lettered(reading) for reading in readings):
        found.append(f'"notes" ({kind}): the two readings of the plate\'s lettering do not both hold {name!r}: the entry is tied to the '
                     f'plate by the name that both readers read')
    elif any(FEMALE_PRINTED.search(plain(reading)) or MALE_IN_AN_ENTRY.search(reading) for reading in readings):
        found.append(f'"notes" ({kind}): a reading of the plate\'s lettering holds a word for a sex: the note is for a print that '
                     f'letters none; where the sheet letters the word, the record quotes it as read on the plate')
    elif name and not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the lettered '
                     f'name is a name the record quotes as read on the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and name:
        quotes = note_quotes(note)
        item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
        of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                           or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
        entries = [quote for quote in quotes if quote.get('entry') is True]
        footnotes = [quote for quote in quotes if quote.get('footnote') is True]
        said = FEMALE_PRINTED if record.get('shows') == 'female' else None
        if any(set(quote) - {'in', 'words', 'entry', 'footnote'} or (quote.get('entry') is True) == (quote.get('footnote') is True) for quote in quotes):
            found.append(f'"notes" ({kind}): a quote has the address of the text ("in"), its words, and what it is: the entry of the '
                         f'explanation of the plates ("entry": true) or the footnote on the specimens figured ("footnote": true)')
        elif len(entries) != 1 or len(footnotes) != 1 or len(quotes) != 2:
            found.append(f'"notes" ({kind}): two quotes: the one entry of the explanation of the plates that has the lettered name, and '
                         f'the footnote that says that the entries are of the specimens figured')
        elif not all(of_the_book(quote) for quote in quotes) or entries[0].get('in') != footnotes[0].get('in'):
            found.append(f'"notes" ({kind}): the entry and the footnote are quoted from ONE text of the scan of the plate\'s own book '
                         f'("in": its address, a file of {item.group(1) if item else "the book"} at the {ARCHIVE}), and from no other text')
        elif not lettered(entries[0]['words']).startswith(lettered(name)):
            found.append(f'"notes" ({kind}): the entry quoted does not begin with {name!r}: an entry under another name than the one the '
                         f'plate letters is not this plate\'s')
        elif said is not None and (not said.search(plain(entries[0]['words'])) or MALE_IN_AN_ENTRY.search(entries[0]['words'])):
            found.append(f'"notes" ({kind}): the entry quoted does not give the specimen as a {record.get("shows")} alone: the record '
                         f'says that the plate shows the {record.get("shows")} ("shows"), and the sex it says is the entry\'s')
        elif not SPECIMENS_FIGURED.search(footnotes[0]['words']):
            found.append(f'"notes" ({kind}): the footnote quoted does not say that the entries are of the specimens figured: without it '
                         f'the entry\'s specimen is not said to be the bird of the plate')
        elif not any(entry['words'] == entries[0]['words'] for entry in shows_entries(record)):
            found.append(f'"notes" ({kind}): the entry quoted is not among the words the record quotes for what its plate shows '
                         f'("read.shows"): the note says by what the record says the sex')
    beside = [said for said in (SEX_FROM_PLUMAGE, SEX_NOT_TOLD, AGES_NOT_TOLD) if said in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the note says by what the record says the sex: beside "{beside[0]}" it is left out')
    if set(note) - {'kind', 'name', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings" and "quotes", and nothing else: no sentence on the specimen, and '
                     f'no number of the plate, is typed into a note')
    return found
# The words by which a field of a book's record says that a notice of copyright was seen, with its stated date.
A_NOTICE_SEEN = re.compile(r'\bnotice of copyright\b.*?\bstated date is (\d{4})\b', re.I | re.S)
# The words by which the record of a book states that the book is not in copyright.
STATES_NOT_IN_COPYRIGHT = re.compile(r'\bnot[ _]in[ _]copyright\b', re.I)
# The name of a field of a book's record that gives the region for which its statement of rights is said.
A_REGION_FIELD = re.compile(r'(?:^|-)region$')


def rights_fields_given(note):
    """The stated date of the notice of copyright that was seen, and the region, as the quotes of a note on what the
    record of a book says its statement of rights rests on give them (RECORD_RIGHTS_FIELDS); None for either that no
    quote gives."""
    quotes = [quote for quote in note.get('quotes') or [] if isinstance(quote, dict)]
    seen = [A_NOTICE_SEEN.search(text(quote.get('words'))) for quote in quotes]
    region = [text(quote.get('words')) for quote in quotes if A_REGION_FIELD.search(text(quote.get('field')))]
    return next((found.group(1) for found in seen if found), None), next((words for words in region if words), None)


def record_rights_fields_problems(record, note, kinds):
    """A note on what the record of a book says its statement of rights rests on (RECORD_RIGHTS_FIELDS, answered on 17
    December 2026).

    The note is for a leaf of a book at the Internet Archive whose book record states that the book is not in
    copyright ("pageSays.licence") and says in further fields what that rests on. The plate's record quotes those
    fields in its place for what the record of a book says of rights beside its statement ("pageSays.alsoOnRights");
    a field that holds an account or an address is named there and not quoted. "quotes" are two, each a field of
    that place by its name ("field") and in the words the record quotes there: the field that says that a notice of
    copyright was seen, with its stated date, and the field that gives the region. A note quotes no field that the
    place names without words, no words that hold the sign of an address, and nothing else: not the day on which the
    fields were entered, and not who entered them.

    The credit is given the stated date and the region. Its sentence says that the record of the book states that
    the book is not in copyright, that it says in further fields that this rests on a notice of copyright that was
    seen, with its stated date, and for which region it is said, and that the plate itself is shown on the ground
    its credit names. It says no more: not who entered the fields, not that the statement is right, and not that it
    is not. That each field is the fetched record's is held by the check of the fetched files, through the place."""
    kind, found = note['kind'], []
    says = record.get('pageSays') or {}
    place = [entry for entry in says.get('alsoOnRights') or [] if isinstance(entry, dict)]
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose record says in further fields what '
                     f'its statement of rights rests on')
    if not STATES_NOT_IN_COPYRIGHT.search(text(says.get('licence'))):
        found.append(f'"notes" ({kind}): the record of the book does not state that the book is not in copyright '
                     f'("pageSays.licence"): the note says what that statement rests on')
    if not place:
        found.append(f'"notes" ({kind}): the record quotes no further field of the record of its book on rights '
                     f'("pageSays.alsoOnRights"): the note quotes fields that the record quotes in that place, and a record '
                     f'whose book record has no such field has no such note')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and place:
        quotes = note_quotes(note)
        named_alone = {text(entry.get('field')) for entry in place if 'words' not in entry}
        quoted = [(text(entry.get('field')), text(entry.get('words'))) for entry in place if text(entry.get('words'))]
        date, region = rights_fields_given(note)
        if not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
            found.append(f'"notes" ({kind}): each quote is a field of the record of the plate\'s own book, by its name ("field"), '
                         f'and of no other page')
        elif any(chr(64) in quote['words'] for quote in quotes):
            found.append(f'"notes" ({kind}): a quote holds the sign of an address: a field that holds an address or the account of '
                         f'a person is named in the record\'s place and quoted nowhere')
        elif any(quote['field'] in named_alone for quote in quotes):
            field = next(quote['field'] for quote in quotes if quote['field'] in named_alone)
            found.append(f'"notes" ({kind}): the record names the field {field!r} without its words ("pageSays.alsoOnRights"), '
                         f'because it holds an address or an account: a note quotes no such field')
        elif not all((quote['field'], text(quote['words'])) in quoted for quote in quotes):
            stray = next(quote for quote in quotes if (quote['field'], text(quote['words'])) not in quoted)
            found.append(f'"notes" ({kind}): the record does not quote the field {stray["field"]!r} in these words beside its '
                         f'statement of rights ("pageSays.alsoOnRights"): the note quotes a field as the record quotes it there')
        elif len(quotes) != 2 or date is None or region is None:
            found.append(f'"notes" ({kind}): two quotes: the field that says that a notice of copyright was seen, with its stated '
                         f'date, and the field that gives the region; the day on which the fields were entered and who entered '
                         f'them are in no note')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: no sentence on who entered the fields, or on '
                     f'whether the statement is right, is typed into a note')
    return found
# The words by which a title page says whose a book's pictures are ("WITH ILLUSTRATIONS IN COLOR BY …").
PICTURES_IN_COLOUR = re.compile(r'\billustrations\s+in\s+colou?r\b', re.I)
# The years of a life in a field of a book's record ("1874-1965").
YEARS_OF_A_LIFE = re.compile(r'\b(\d{4})-(\d{4})\b')


def author_beside_the_painter(record, note):
    """The author's value of the creators' field that a note on an author who is no maker quotes (AUTHOR_NO_MAKER),
    with the author's years: (the value, its years as the field has them, the year of death), or None. The values of
    the field stand side by side in the record's "pageSays.creator", with " | " between them. The note quotes one of
    them, whole: the author's, which does not hold the credit's artist and whose years end later than the ground
    takes."""
    words_of = lambda words: re.findall(r'[^\W\d_]+', plain(words).lower())
    value = next((text(quote.get('words')) for quote in note.get('quotes') or [] if isinstance(quote, dict) and quote.get('field') == 'creator'), '')
    artist = words_of(text(record.get('artist')))
    latest = DIED_BY.get(record.get('ground'))
    years = YEARS_OF_A_LIFE.search(value)
    if not years or latest is None or int(years.group(2)) <= latest or (artist and all(word in words_of(value) for word in artist)):
        return None
    return value, years.group(0), int(years.group(2))


def author_no_maker_problems(record, note, kinds):
    """A note on an author of the book who died later than the ground counts, and who is no maker of the plate
    (AUTHOR_NO_MAKER, answered on 17 December 2026).

    The note is for a leaf of a book at the Internet Archive on a ground that rests on those who painted or drew the
    plate (GROUNDS_ON_THE_MAKERS). "quotes" are the author's value of the creators' field of the record of the book
    ("field": "creator"), whole, which is one of the values of the record's "pageSays.creator", and one line of the
    book's title page, from a text of the scan of the plate's own book ("in"). Another value of that field names the
    credit's artist; the quoted value has years that end later than the ground takes: the author's. The title page's line names the author
    for the book, before its words for the pictures ("illustrations in colour"), and the credit's artist for the
    pictures, after them; a machine may have one letter of a word of the artist's name wrong. A line whose words
    for the pictures are followed by the author's name says that the author had a hand in the pictures, and is
    refused: a note is no way round a ground. The record gives no year of death for the author where a record keeps
    one ("read.died", "pageSays.people", "evidence.last"): the ground counts the makers, and an author for whom the
    record keeps a year would be counted.

    The credit is given the author's years and the last year of death that the ground takes. Its sentence says that
    the record of the book names its author beside the painter, with the author's years, that the author died later
    than the ground takes, that by the title page the author wrote the book and its illustrations in colour are the
    painter's, that nothing that was read says that the author drew or painted for the book, and that the ground
    counts those who painted or drew the plate."""
    kind, found = note['kind'], []
    says, read, evidence = record.get('pageSays') or {}, record.get('read') or {}, record.get('evidence') or {}
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    artist = text(record.get('artist'))
    words_of = lambda words: re.findall(r'[^\W\d_]+', plain(words).lower())
    signs_of = lambda words: re.findall(r'[^\W_]+', plain(words).lower())
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose record names the book\'s author '
                     f'beside the one who painted its pictures')
    if record.get('ground') not in GROUNDS_ON_THE_MAKERS:
        found.append(f'"notes" ({kind}): the ground "{record.get("ground")}" rests on no maker: the note says that the ground counts '
                     f'those who painted or drew the plate, and a ground that counts nobody has no such note')
    if artist == ARTIST_NOT_NAMED or not artist:
        found.append(f'"notes" ({kind}): the credit names nobody: the note is for a credit that names the one whose pictures the '
                     f'title page says they are')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    if not unquoted and artist and artist != ARTIST_NOT_NAMED and record.get('ground') in GROUNDS_ON_THE_MAKERS:
        quotes = note_quotes(note)
        fields = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
        lines = [quote for quote in quotes if 'field' not in quote and bool(item)
                 and (f'/items/{item.group(1)}/' in text(quote.get('in')) or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))]
        author = author_beside_the_painter(record, note)
        if len(fields) != 1 or len(lines) != 1 or len(quotes) != 2 or fields[0]['field'] != 'creator':
            found.append(f'"notes" ({kind}): two quotes: the creators\' field of the record of the book ("field": "creator") and one '
                         f'line of the title page, from a text of the scan of the plate\'s own book ("in": its address)')
        elif text(fields[0]['words']) not in [value.strip() for value in text(says.get('creator')).split(' | ')]:
            found.append(f'"notes" ({kind}): the author\'s value of the creators\' field is quoted whole, as one of the values of '
                         f'the record\'s "pageSays.creator", which stand there with " | " between them')
        elif not any(all(word in words_of(value) for word in words_of(artist)) for value in text(says.get('creator')).split(' | ')
                     if value.strip() != text(fields[0]['words'])):
            found.append(f'"notes" ({kind}): the creators\' field does not name the credit\'s artist, {artist}, in another of its '
                         f'values: the note says that the record names the book\'s author beside the painter')
        elif author is None:
            found.append(f'"notes" ({kind}): the quoted value of the creators\' field has no years that end later than '
                         f'{DIED_BY[record["ground"]]}: the note is for an author who died later than the ground takes; without one '
                         f'there is nothing to say')
        else:
            last_name = (words_of(author[0]) or [''])[0]
            title = lines[0]['words']
            pictures = PICTURES_IN_COLOUR.search(title)
            before, after = (title[:pictures.start()], title[pictures.end():]) if pictures else (title, '')
            names = lambda word, signs: any(sign == word or letters_apart(sign, word) == 1 for sign in signs)
            if not pictures:
                found.append(f'"notes" ({kind}): the title page\'s line has no word for whose the pictures are ("illustrations in '
                             f'colour"): the sentence says that by the title page the illustrations in colour are the painter\'s')
            elif last_name in words_of(after):
                found.append(f'"notes" ({kind}): the title page\'s line names {last_name.capitalize()} after its words for the pictures: a '
                             f'quoted word says that the author drew, painted or illustrated, and a note is no way round a ground')
            elif not re.search(rf'\bby\b.*\b{re.escape(last_name)}\b', plain(before).lower()):
                found.append(f'"notes" ({kind}): the title page\'s line does not name the author for the book (a "by" with '
                             f'{last_name.capitalize()} before its words for the pictures)')
            elif not all(names(word, signs_of(after)) for word in words_of(artist)):
                found.append(f'"notes" ({kind}): the title page\'s line does not name the credit\'s artist, {artist}, for the pictures: '
                             f'each word of the name stands after the words for the pictures, with one letter of it wrong at the most')
            else:
                kept = [text(entry.get('who')) for entry in read.get('died') or [] if isinstance(entry, dict)] \
                    + [text(person[0]) for person in says.get('people') or [] if isinstance(person, (list, tuple)) and person] \
                    + [text(evidence.get('last')), text(evidence.get('painter'))]
                if any(last_name in words_of(who) for who in kept if who):
                    found.append(f'"notes" ({kind}): the record gives a year of death for the author ("read.died", "pageSays.people" '
                                 f'or "evidence"): the ground counts those for whom the record keeps one, and the note is for an '
                                 f'author who is no maker of the plate')
    if set(note) - {'kind', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else: no sentence on what the author did or did not do '
                     f'for the pictures is typed into a note')
    return found
# What a volume's words say where they call a bird one of two races of one species.
TWO_RACES_OF_ONE_SPECIES = re.compile(r'\btwo races of (?:this|one|the same|a single) species\b', re.I)


def english_name_ties_problems(record, note, kinds):
    """A plate tied to its card by the card's English name, whose own volume gives the bird of that name another
    scientific name (ENGLISH_NAME_TIES, answered on 17 December 2026), for a leaf of a book or of a volume of a journal.

    "name" is the name the print letters, which is the card's English name (capitals and hyphens aside), as two
    readings give the lettering alike ("readings") and as the record quotes it as read on the plate. "latin" is the
    scientific name that the text of the plate's own volume gives the bird of that name: a race's name of three words,
    and no name of the card. The words quoted ("quotes") are of two places and of no other. Of ONE text of the scan of
    the plate's own volume ("in": its address), each a quote that the record has under "read.name": words that hold
    the card's English name beside "latin", and words that call the bird one of two races of one species and hold the
    last word of "latin"; none of them holds the card's scientific name, because a volume that gives it ties the plate
    by NAME_TIE_BOOK. And of the page Wikispecies has for the card's scientific name ("in": its address): words that
    give the lettered name as the English name ("English: ...").

    The credit is given the lettered name and the volume's scientific name. Its sentence says that the name ties the
    plate to its card, which other scientific name the volume gives the bird, that it calls it one of two races of
    one species, that the card's scientific name stands nowhere in the volume and that no page that was read says that
    the volume's name is the card's bird. It never says that the volume's name is the card's bird, or an older name
    of it, and no such sentence is typed into the note. That the card's scientific name stands nowhere in the quoted
    text is held by the check of the fetched files, which reads it."""
    kind, found = note['kind'], []
    name, latin = text(note.get('name')), text(note.get('latin'))
    scientific, bird = text(record.get('scientific')), text(record.get('bird'))
    read_name = [entry for entry in (record.get('read') or {}).get('name') or [] if isinstance(entry, dict)]
    on_the_plate = [text(entry.get('words')) for entry in read_name if entry.get('on') == 'plate']
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}, whose own volume gives the bird of the '
                     f'lettered name another scientific name; a file of {COMMONS} is tied by its own page ("{NAME_TIE_PAGE}", '
                     f'"{NAME_TIE_CATEGORY}") or by one other page ("{NAME_TIE_PAGE_NAME}", "{NAME_TIE_OTHER_FILE}")')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the print letters for its bird, which is the card\'s English name and which '
                     f'the credit gives')
    elif lettered(name) != lettered(bird):
        found.append(f'"notes" ({kind}): "name" is {note["name"]!r}, which is not the card\'s English name, {bird!r}: the note is for a '
                     f'print that letters the card\'s own English name; a print that letters another name is tied by its book '
                     f'("{NAME_TIE_BOOK}") or by a list of names ("{NAME_TIE_LIST}")')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the print\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    if not latin:
        found.append(f'"notes" ({kind}): "latin", the scientific name that the text of the plate\'s own volume gives the bird of the '
                     f'lettered name, which the credit gives')
    elif not re.fullmatch(r'[A-Z][a-z]+ [a-z]+ [a-z]+', latin):
        found.append(f'"notes" ({kind}): "latin" is {note["latin"]!r}: a race\'s name of three words, a genus, a species word and the '
                     f'race\'s word, as the text of the scan has it: the sentence says that the volume calls the bird one of two races '
                     f'of one species')
    elif scientific and lettered(latin).startswith(lettered(scientific) + ' '):
        found.append(f'"notes" ({kind}): "latin" ({latin!r}) begins with the card\'s scientific name, {scientific}: the note is for a '
                     f'volume that gives the bird another scientific name than the card\'s; a race of the card\'s species is said by '
                     f'"{RACE_NOT_TOLD}"')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    page = WIKISPECIES + scientific.replace(' ', '_')
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    listed = lambda quote: 'field' not in quote and text(quote.get('in')) == page
    has = lambda quote, words: bool(words) and lettered(words) in lettered(quote['words'])
    gives_english = lambda quote: re.search(rf'(?<![^\W\d_])english\s*:\s*{re.escape(lettered(name))}(?![^\W\d_])', lettered(quote['words'])) is not None
    book, lists = [quote for quote in quotes if of_the_book(quote)], [quote for quote in quotes if listed(quote)]
    as_the_record = lambda quote: any(text(entry.get('in')) == text(quote.get('in')) and text(entry.get('words')) == text(quote.get('words'))
                                      for entry in read_name)
    if unquoted or not name or not re.fullmatch(r'[A-Z][a-z]+ [a-z]+ [a-z]+', latin) or not scientific or not from_a_book(record):
        pass
    elif not all(of_the_book(quote) or listed(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the scan of the plate\'s own volume ("in": its address, a file '
                     f'of {item.group(1) if item else "the book"} at the {ARCHIVE}) and of the page Wikispecies has for the card\'s '
                     f'scientific name ("in": {page}), each without a field, and of no other page')
    elif len({text(quote.get('in')) for quote in book}) != 1:
        found.append(f'"notes" ({kind}): the volume\'s words are of ONE text of the scan of the plate\'s own volume, and each has that '
                     f'text\'s address: the sentence says that the card\'s scientific name stands nowhere in the volume, and the check '
                     f'of the fetched files reads that one text for it')
    elif any(plain(scientific) in plain(quote['words']) for quote in book):
        found.append(f'"notes" ({kind}): words quoted from the plate\'s own volume hold the card\'s scientific name, {scientific}: a '
                     f'volume that gives it ties the plate itself, and the note is "{NAME_TIE_BOOK}" or is left out')
    elif not all(as_the_record(quote) for quote in book):
        found.append(f'"notes" ({kind}): the volume\'s words are quoted as the record quotes them: each is a quote that "read.name" has, '
                     f'with the same address and the same words')
    elif not any(has(quote, bird) and has(quote, latin) for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own volume hold {latin!r} beside the card\'s English name: '
                     f'"latin" is the scientific name that the volume gives the bird of the lettered name, as the quoted text has it')
    elif not any(TWO_RACES_OF_ONE_SPECIES.search(quote['words']) and has(quote, latin.split()[-1]) for quote in book):
        found.append(f'"notes" ({kind}): no words quoted from the plate\'s own volume call the bird one of two races of one species '
                     f'("two races of this species", with {latin.split()[-1]!r}): the sentence says that the volume does')
    elif not lists:
        found.append(f'"notes" ({kind}): no words quoted are of the page Wikispecies has for the card\'s scientific name ("in": {page}): '
                     f'the note quotes the words of that page that give the English name')
    elif not any(gives_english(quote) for quote in lists):
        found.append(f'"notes" ({kind}): the words quoted from the page of Wikispecies for {scientific} do not give {name!r} as the English '
                     f'name ("English: {name}"): an English name that the page does not give is not what the note rests on')
    if 'printedName' in record or 'nameOfAnother' in record:
        found.append(f'"notes" ({kind}): the credit says one thing of the plate\'s name: this note, which says what ties the plate, or '
                     f'"{"printedName" if "printedName" in record else "nameOfAnother"}", and not both')
    beside = [other for other in NAME_TIES + (NAME_TIE_OLDER,) + NAME_TIES_BY_ANOTHER_PAGE
              + (RACE_NOT_TOLD, NAME_TIE_BOOK_OTHER_FILE, NAME_WORD_UNSURE, NAME_TIE_OTHER_BOOK, NAME_TIE_PIECES, NAME_TIE_BOOK_LIST, NAME_TIE_INFERRED,
                 NAME_TIE_OTHER_FILE_CATEGORY, NAME_TIE_CATALOGUE, NAME_TIE_CATALOGUE_PLATE, PRINTED_NAME_CUT_OFF, NAME_TIE_FIGURE_NUMBER) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): one note on how the plate\'s name is tied: beside "{beside[0]}" this note is left out')
    if ANOTHER_BIRD in kinds:
        found.append(f'"notes" ({kind}): a plate whose own page says that it shows another bird than the card\'s ("{ANOTHER_BIRD}") is '
                     f'tied to the card by no name')
    if set(note) - {'kind', 'name', 'latin', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "latin", "readings" and "quotes", and nothing else: no sentence that says that '
                     f'the volume\'s name is the card\'s bird, or an older name of it, is typed into a note')
    return found
# What a book's words say where they say that its plates were printed as lithographs, where they name one who coloured
# them, and where they speak of one plate: this plate, a plate by its number or its place, the frontispiece.
PRINTED_AS_LITHOGRAPHS = re.compile(r'lithograph', re.I)
COLOURED_BY_A_NAME = re.compile(r'\bby\s+(?:(?:Miss|Mrs|Mr|Messrs|Dr|Mme|Mlle|M)\.?\s+)?[A-Z]')
COLOURING_OF_ONE_PLATE = re.compile(r'\bthis plate\b|\bplate\s+(?:of|facing|opposite|[ivxlcdm]+\b|\d)|\bfrontispiece\b', re.I)


def colourist_not_told_problems(record, note, kinds):
    """A note on a colourist who is not told (COLOURIST_NOT_TOLD, answered on 17 December 2026), for a leaf of a book.

    "readings" is what each of two readers found lettered on the scan beside the picture, in plain words: no line of
    a colourist, a lithographer or a printer. A reading names nobody: after its first word it has no word that begins
    with a capital. The words quoted ("quotes") are of a text of the scan of the plate's own book ("in": its
    address), and of no other page: words that say that the plates were printed as lithographs, and words that say
    that they were coloured and by whom, which name two. No quoted words that speak of colouring speak of one plate
    (this plate, a plate by its number or its place) or hold a name of the card: where the book says who coloured
    this very plate, that is said, and this note is left out.

    The credit's sentence says that the book says that its plates were printed as lithographs and coloured by one of
    two colourists, that it does not say which of the two coloured this plate, and that neither is lettered on it. It
    names nobody. The note gives no ground and takes none away: a colourist of whom nothing says that they coloured
    this plate is no maker the record counts, and the record's ground is held by its own rules."""
    kind, found = note['kind'], []
    readings = note.get('readings')
    if not from_a_book(record):
        found.append(f'"notes" ({kind}): the note is for a leaf of a book at the {ARCHIVE}: it says what the text of the plate\'s own '
                     f'book says of the colouring of its plates')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers found lettered on the scan beside the picture, in plain '
                     f'words: two readings')
    elif any(re.search(r'\s\W*[A-Z]', text(reading)) for reading in readings):
        found.append(f'"notes" ({kind}): a reading names nobody: it says in plain words what was found lettered on the scan, and after '
                     f'its first word it has no word that begins with a capital. A print that letters who coloured it has that line '
                     f'quoted as read on the plate, and this note is left out')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    item = ARCHIVE_ITEM.fullmatch(text((record.get('source') or {}).get('page')))
    of_the_book = lambda quote: bool(item) and 'field' not in quote and (f'/items/{item.group(1)}/' in text(quote.get('in'))
                                                                      or text(quote.get('in')).startswith(f'https://archive.org/stream/{item.group(1)}'))
    coloured = [text(quote.get('words')) for quote in quotes if COLOURED.search(text(quote.get('words')))]
    names = [name for name in (text(record.get('bird')), text(record.get('scientific'))) if name]
    if unquoted:
        pass
    elif not all(of_the_book(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of a text of the scan of the plate\'s own book ("in": its address), and of '
                     f'no other page: the sentence says what the book says')
    else:
        if not any(PRINTED_AS_LITHOGRAPHS.search(text(quote.get('words'))) for quote in quotes):
            found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book say that the plates were printed as '
                         f'lithographs: the sentence says so')
        if not coloured:
            found.append(f'"notes" ({kind}): no words quoted from the text of the plate\'s own book say that the plates were coloured: '
                         f'the note rests on words that say that the print was coloured, and by whom')
        elif sum(len(COLOURED_BY_A_NAME.findall(words)) for words in coloured) != 2:
            found.append(f'"notes" ({kind}): the words quoted on the colouring name '
                         f'{sum(len(COLOURED_BY_A_NAME.findall(words)) for words in coloured)} who coloured the plates ("by" and a name): '
                         f'the sentence says that the plates were coloured by one of two colourists')
        elif any(COLOURING_OF_ONE_PLATE.search(words) or any(lettered(name) in lettered(words) for name in names) for words in coloured):
            found.append(f'"notes" ({kind}): the words quoted on the colouring speak of one plate or name the card\'s bird: where the '
                         f'book says who coloured this very plate, that is what is said, and this note is left out')
    beside = [other for other in (DRAWER_NOT_LETTERED, STONE_BY_A_FIRM, FIRM_LETTERED_ALONE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which says what the print letters of who put it '
                     f'on stone or coloured it: this note is for a plate on which neither colourist is lettered, and the two do not '
                     f'stand together')
    if set(note) - {'kind', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "readings" and "quotes", and nothing else: the note names nobody and does not say '
                     f'which of the two coloured this plate')
    return found


# What a quote of the plate's own account gives (NAME_TIE_ACCOUNT): its heading, a line of its list of names, its words on
# the species, and the words in which it takes the two names for one bird.
ACCOUNT_GIVES = ('heading', 'names', 'says', 'wider')


def account_tie_problems(record, note, kinds):
    """A note on what the plate's own account says of the lettered name, beside the tie by a list of names
    (NAME_TIE_ACCOUNT, answered on 17 December 2026), for a file of Wikimedia Commons.

    The record ties the lettered name by the list of Wikispecies (NAME_TIE_LIST), and that note stands as it is: this
    note stands beside it, not in its place, and is none of the kinds that tie a name. "name" is the name the plate
    letters, the name of the note for the tie by the list, as two readings give the lettering alike ("readings") and as
    the record quotes it as read on the plate. The words quoted ("quotes") are of ONE text of a scan at the Internet
    Archive ("in": its address), each without a field, and of no other page. Four of them say what they give
    ("gives"): the heading of the account, whose words begin with the lettered name ("heading", once); a line of the
    account's list of names that holds the card's scientific name ("names"); words of the account that hold the
    card's scientific name and the lettered name ("says"); and words in which the account takes the two for one bird,
    which hold the last word of each name ("wider"). A quote without "gives" is more of the same account.

    The credit is given the lettered name. Its sentence says which name the plate letters, what the account says and
    lists, that the account was read as a machine read a scan and that the printed page itself was not read, and that
    the account holds the lettered name to be wider than this card's bird. It never says that the lettered name is
    this card's bird alone, and no such sentence is typed into the note. That the quoted text is a row of a book in
    the fetch table is held by test/plates.test.mjs, which reads the table; this script reads none."""
    kind, found = note['kind'], []
    name, scientific = text(note.get('name')), text(record.get('scientific'))
    tie = note_of(record, NAME_TIE_LIST)
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('name') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose name a list of names ties and whose own account '
                     f'in its volume says more of that name; a leaf of a book is tied by its own book ("{NAME_TIE_BOOK}")')
    if tie is None:
        found.append(f'"notes" ({kind}): the record has no note for the tie by the list of names ("{NAME_TIE_LIST}"): the account '
                     f'stands beside that tie, not in its place, and this note ties no name by itself')
    readings = note.get('readings')
    if not name:
        found.append(f'"notes" ({kind}): "name", the name the plate letters for its bird, which the credit gives')
    elif tie is not None and lettered(name) != lettered(text(tie.get('name'))):
        found.append(f'"notes" ({kind}): "name" is {note["name"]!r}, and the note for the tie by the list of names has '
                     f'{text(tie.get("name"))!r}: the account is quoted for the name that the list ties')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the plate\'s lettering of the name as each of two readers read it: two readings')
    elif text(readings[0]) != text(readings[1]):
        found.append(f'"notes" ({kind}): the two readings of the lettered name differ ({readings[0]!r} and {readings[1]!r}): the note is '
                     f'for a name that two readers read alike')
    elif lettered(name) not in lettered(readings[0]):
        found.append(f'"notes" ({kind}): the two readings do not hold {name!r}: the credit gives the name as both readers read it')
    elif not any(lettered(name) in lettered(words) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.name" quotes no lettering of the plate ("on": "plate") that holds {name!r}: the name '
                     f'the credit gives is a name the record quotes as read on the plate')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    of_a_scan = lambda quote: 'field' not in quote and SCAN_TEXT.fullmatch(text(quote.get('in'))) is not None
    giving = lambda what: [quote for quote in quotes if quote.get('gives') == what]
    last = lambda words: lettered(words).split()[-1] if lettered(words).split() else ''
    if unquoted or not name or not scientific:
        pass
    elif not all(of_a_scan(quote) for quote in quotes):
        found.append(f'"notes" ({kind}): the words quoted are of the text of a scan of the plate\'s volume at the {ARCHIVE} ("in": its '
                     f'address), each without a field, and of no other page: the sentence says what the account says')
    elif len({text(quote.get('in')) for quote in quotes}) != 1:
        found.append(f'"notes" ({kind}): the words quoted are of {len({text(quote.get("in")) for quote in quotes})} texts: the account is '
                     f'quoted from ONE text of a scan, and every quote has that text\'s address')
    elif any(quote.get('gives') is not None and quote.get('gives') not in ACCOUNT_GIVES for quote in quotes):
        found.append(f'"notes" ({kind}): a quote says what it gives ("gives") in one of {", ".join(ACCOUNT_GIVES)}, or does not say it: '
                     f'the heading of the account, a line of its list of names, its words on the species, and the words in which it '
                     f'takes the two names for one bird')
    elif len(giving('heading')) != 1 or not lettered(giving('heading')[0]['words']).startswith(lettered(name)):
        found.append(f'"notes" ({kind}): one quote is the heading of the account ("gives": "heading"), and its words begin with '
                     f'{name!r}, the name the plate letters: the sentence says that the account is headed with that name')
    elif not any(holds_name(quote['words'], scientific) for quote in giving('names')):
        found.append(f'"notes" ({kind}): no quoted line of the account\'s list of names ("gives": "names") holds the card\'s '
                     f'scientific name, {scientific}: the sentence says that the account lists that name')
    elif not any(holds_name(quote['words'], scientific) and holds_name(quote['words'], name) for quote in giving('says')):
        found.append(f'"notes" ({kind}): no quoted words of the account ("gives": "says") hold the card\'s scientific name, '
                     f'{scientific}, and {name!r}: the sentence says that the account takes the bird for the species that was '
                     f'described under this card\'s scientific name')
    elif not any(holds_name(quote['words'], last(scientific)) and holds_name(quote['words'], last(name)) for quote in giving('wider')):
        found.append(f'"notes" ({kind}): no quoted words of the account ("gives": "wider") hold {last(scientific)!r} and {last(name)!r}, '
                     f'the last word of each name: the sentence says that the account holds the lettered name to be wider than this '
                     f'card\'s bird, and the account\'s words that take the two for one bird are quoted for it')
    if set(note) - {'kind', 'name', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "name", "readings" and "quotes", and nothing else: no sentence that says that the '
                     f'lettered name is this card\'s bird alone is typed into a note')
    return found


# The record of an item at the Internet Archive, its field for the address of a licence, and its fields for the library
# a scan is from (SOURCE_SCAN_LICENCE).
ARCHIVE_ITEM_RECORD = re.compile(r'https://archive\.org/metadata/([\w.-]+)')
LICENCE_FIELD = 'licenseurl'
LIBRARY_FIELDS = ('contributor', 'sponsor')


def linked_scan_licence(note):
    """The licence that the record of the linked scan states, as the credit names it: the one Creative Commons licence,
    with its version, whose address the quoted field "licenseurl" of that record is; '' where the quotes give none."""
    stated = licences_in(' | '.join(quote['words'] for quote in note_quotes(note)
                                    if text(quote.get('in')) and quote.get('field') == LICENCE_FIELD))
    return title(stated[0]) if len(stated) == 1 and stated[0][1] else ''


def source_scan_licence_problems(record, note, kinds):
    """A note on what the record of the scan that a file's page links says of a licence, beside the plate's own ground
    (SOURCE_SCAN_LICENCE, answered on 17 December 2026), for a file of Wikimedia Commons.

    The page of the file states the public domain and no licence, and the record stands on a ground of its own. The
    page links a scan of the volume at the Internet Archive, and the record of that item states a licence for the
    scan and names the library the scan is from. "library" is that library, word for word as a quoted field
    "contributor" or "sponsor" of the item's record has it. The words quoted ("quotes") are of two places and of no
    other. Of the plate's own page, each with its field ("field"): words that state the public domain, and words that
    hold the item's name, which are the page's link to the scan. And of the record of ONE item at the Internet
    Archive ("in": https://archive.org/metadata/ and the item's name, each with its field): its field "licenseurl",
    which is the address of one Creative Commons licence with its version, and its field for the library; no other
    field of it, and no words that hold the sign of an address.

    What each refusal reads. A licence of the plate's own: "licence", and the words of "pageSays.licence", of
    "read.licence" and of "read.rights". A ground: "ground". The record of the linked scan: the note's own quotes.

    The credit is given the licence that the item's record states, by its name and version (linked_scan_licence()),
    and the library. Its sentence says what the page states, what the record of the linked scan states and of what,
    which library that record names, and on what the plate's ground rests. It does not say who holds a right, that
    the licence binds the plate or that it does not, or that the statement of the page is right, and no such
    judgement is typed into the note. The note gives the record no ground and takes none away."""
    kind, found = note['kind'], []
    library = text(note.get('library'))
    says = record.get('pageSays') or {}
    statement = text(says.get('licence'))
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose page links a scan of the volume at the {ARCHIVE}; '
                     f'what the record of a leaf\'s own book says of rights stands under "pageSays.licence" and "pageSays.alsoOnRights"')
    own_licences = licences_in(' | '.join([statement] + quoted(record, 'licence') + quoted(record, 'rights')))
    if record.get('licence') is not None:
        found.append(f'"notes" ({kind}): the record has a licence ("licence"): the note is for a plate whose own page states the public '
                     f'domain and no licence, and whose ground does not rest on a licence')
    elif not text(record.get('ground')):
        found.append(f'"notes" ({kind}): the record claims no ground ("ground"): the note says that the plate\'s ground rests on what its '
                     f'own page gives, and a record without a ground stands on a licence')
    elif own_licences:
        found.append(f'"notes" ({kind}): the plate\'s own page states a licence ({", ".join(map(title, own_licences))}, under '
                     f'"pageSays.licence", "read.licence" or "read.rights"): the note is for a page that states the public domain and '
                     f'no licence')
    elif not PUBLIC_DOMAIN.search(statement):
        found.append(f'"pageSays.licence": {statement!r} does not state the public domain: the note says that the page of the file '
                     f'states the public domain and no licence')
    if not library:
        found.append(f'"notes" ({kind}): "library", the library that the record of the linked scan names as where the scan is from, '
                     f'which the credit gives')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    own = [quote for quote in quotes if text(quote.get('field')) and 'in' not in quote]
    of_the_item = [quote for quote in quotes if 'in' in quote]
    items = sorted({text(quote.get('in')) for quote in of_the_item})
    if unquoted:
        pass
    elif any(chr(64) in quote['words'] for quote in quotes):    # chr(64): the sign of an address, which is not written here either
        found.append(f'"notes" ({kind}): a quote holds the sign of an address: a field that holds an address or the account of a '
                     f'person is never quoted')
    elif len(items) != 1 or not ARCHIVE_ITEM_RECORD.fullmatch(items[0]) or not all(text(quote.get('field')) for quote in of_the_item):
        found.append(f'"notes" ({kind}): beside the words of the plate\'s own page, the words quoted are fields of the record of ONE '
                     f'item at the {ARCHIVE} ("in": https://archive.org/metadata/ and the item\'s name, each with its field), and of '
                     f'no other page: the record of the scan that the page links')
    else:
        item = ARCHIVE_ITEM_RECORD.fullmatch(items[0]).group(1)
        licences = [quote for quote in of_the_item if quote['field'] == LICENCE_FIELD]
        if len(licences) != 1 or not linked_scan_licence(note):
            found.append(f'"notes" ({kind}): the note has the record\'s own words on the licence: the field "{LICENCE_FIELD}" of the '
                         f'record of the linked scan, quoted once and word for word, which is the address of one Creative Commons '
                         f'licence with its version')
        elif any(quote['field'] not in (LICENCE_FIELD,) + LIBRARY_FIELDS for quote in of_the_item):
            stray = next(quote['field'] for quote in of_the_item if quote['field'] not in (LICENCE_FIELD,) + LIBRARY_FIELDS)
            found.append(f'"notes" ({kind}): the field {stray!r} of the record of the linked scan is quoted: the note quotes its '
                         f'"{LICENCE_FIELD}" and its {" or ".join(chr(34) + name + chr(34) for name in LIBRARY_FIELDS)}, and no other field')
        elif library and not any(quote['field'] in LIBRARY_FIELDS and text(quote['words']) == library for quote in of_the_item):
            found.append(f'"notes" ({kind}): "library" is {note["library"]!r}, and no quoted field '
                         f'{" or ".join(chr(34) + name + chr(34) for name in LIBRARY_FIELDS)} of the record of the linked scan is that '
                         f'name, word for word: the credit names the library that the record names')
        elif not any(PUBLIC_DOMAIN_BESIDE_A_LICENCE.search(quote['words']) for quote in own):
            found.append(f'"notes" ({kind}): no words quoted from the plate\'s own page ("field") state the public domain: the sentence '
                         f'says what the page states')
        elif not any(item in quote['words'] for quote in own):
            found.append(f'"notes" ({kind}): no words quoted from the plate\'s own page ("field") hold {item!r}, the name of the item '
                         f'whose record is quoted: the note quotes the page\'s words that link the scan')
    if set(note) - {'kind', 'library', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "library" and "quotes", and nothing else: no judgement on the licence\'s reach is '
                     f'typed into a note: not who holds a right, not that the licence binds the plate or that it does not, and not '
                     f'that the statement of the page is right')
    return found


# What a reader's plain words on a line that was not read may not hold (SECOND_LINE_NOT_READ): a square bracket, a
# figure, a word that begins with a capital after the first word, or a letter that stands alone (but "a").
A_LETTER_OF_A_LINE = re.compile(r'[\[\]\d]|\s\W*[A-Z]|(?<![\w\'’])[b-zB-Z](?![\w\'’])')
# The fields of the plate's own page under which a note quotes the page's author (SECOND_LINE_NOT_READ).
AUTHOR_FIELDS = ('Author', 'Artist')


def makers_a_record_names(record):
    """Everyone a record names as a maker of its plate, wherever a record keeps such a name: the names of its
    credit's first line ("artist"), the one its ground counts ("evidence.last"), whoever else the plate letters
    ("evidence.others"), everyone it quotes a year of death for ("read.died"), and everyone whose life dates it has
    from its page ("pageSays.people")."""
    evidence, says = record.get('evidence') or {}, record.get('pageSays') or {}
    named = list(drew(record) or []) + [text(evidence.get('last'))]
    named += [text(other.get('who')) for other in evidence.get('others') or [] if isinstance(other, dict)]
    named += [text(entry.get('who')) for entry in (record.get('read') or {}).get('died') or [] if isinstance(entry, dict)]
    named += [text(person[0]) for person in says.get('people') or [] if isinstance(person, (list, tuple)) and person]
    return [name for at, name in enumerate(named) if name and name not in named[:at]]


def second_line_problems(record, note, kinds):
    """A note on a second small line under the picture that two readings do not give for certain, beside a maker's
    line that is read (SECOND_LINE_NOT_READ, answered on 17 December 2026), for a file of Wikimedia Commons.

    "line" is the maker's line that the print letters, as both of two readings hold it ("readings") and as the
    record quotes it as read on the plate ("read.artist", "on": "plate"); it has one of the print's words for who
    made it and holds the last word of the credit's name. "where" says in plain words where the second line stands,
    and "made" what each of two readers made of it, in plain words: no square bracket, no figure, no word that
    begins with a capital after the first, and no letter that stands alone, so that no letter of that line is
    given. The words quoted ("quotes") are of two places and of no other: the author field of the plate's own page
    ("field": "Author" or "Artist"), and ONE text of a scan at the Internet Archive ("in": its address), the plate's
    own account, whose quoted words hold the last word of the credit's name.

    What each refusal reads. A letter of the second line: the note's "made", every entry of "read.artist" that is
    marked as read on the plate, and "evidence.others". Somebody whom only that line could name: every name the
    record gives for a maker, under "artist", "evidence.last", "evidence.others", "read.died" and
    "pageSays.people" (makers_a_record_names()), each of which the quoted words of the page's author field name.

    The credit is given the lettered line and where the second line stands. Its sentence says what the print
    letters, that the page names the credited one as its author and that the account names the one who took the
    drawing by the same surname, that a second line stands there, that nothing of it is quoted and that the credit
    names nobody from it. It never says as a fact whose line the second one is, and no such sentence is typed into
    the note."""
    kind, found = note['kind'], []
    line, where = text(note.get('line')), text(note.get('where'))
    credited = drew(record) or []
    surname = lettered(credited[-1]).split()[-1] if credited and lettered(credited[-1]).split() else ''
    on_the_plate = [text(entry.get('words')) for entry in (record.get('read') or {}).get('artist') or []
                    if isinstance(entry, dict) and entry.get('on') == 'plate']
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose page names its author and whose own account in '
                     f'its volume is quoted from the text of a scan; a leaf of a book whose small lines were read with a doubt has '
                     f'the note "{MAKER_LINES_IN_DOUBT}" or "{MAKER_LINE_UNREAD}"')
    readings = note.get('readings')
    if not line:
        found.append(f'"notes" ({kind}): "line", the maker\'s line that the print letters, as both readings give it, which the credit gives')
    elif not LETTERED_MAKER.search(lettered(line)):
        found.append(f'"notes" ({kind}): "line" is {note["line"]!r}, which has none of the print\'s words for who made it '
                     f'({", ".join(LETTERED_CRAFT)}): the note is for a print whose maker\'s line is read')
    elif not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", the maker\'s line as each of two readers read it: two readings')
    elif not all(lettered(line) in lettered(text(reading).replace('[', '').replace(']', '')) for reading in readings):
        found.append(f'"notes" ({kind}): the two readings of the maker\'s line do not both hold {line!r}: the credit gives the line as '
                     f'far as both readers read it')
    elif not any(lettered(words) == lettered(line) for words in on_the_plate):
        found.append(f'"notes" ({kind}): "read.artist" does not quote {line!r} as read on the plate ("on": "plate"): the line the '
                     f'credit gives is the line the record quotes')
    elif surname and not holds_name(line, surname):
        found.append(f'"notes" ({kind}): the lettered line does not hold {surname!r}, the last word of the name the credit gives: '
                     f'the note is for a line that names the credited one')
    beyond = [words for words in on_the_plate if line and lettered(words) != lettered(line)]
    if beyond:
        found.append(f'"notes" ({kind}): the record quotes {beyond[0]!r} as read on the plate beside the maker\'s line ("read.artist", '
                     f'"on": "plate"): no letter of the second line is quoted, in the record either')
    if (record.get('evidence') or {}).get('others'):
        found.append(f'"notes" ({kind}): the record names somebody whom the plate letters beside its maker ("evidence.others"): no '
                     f'letter of the second line is quoted, and the credit names nobody from it')
    if not PART_OF_A_BIRD.fullmatch(where):
        found.append(f'"notes" ({kind}): "where", where the second line stands, in at most twelve plain words in small letters '
                     f'("under the picture at the right"), which the credit gives')
    made = note.get('made')
    if not (isinstance(made, list) and len(made) == 2 and all(text(reading) for reading in made)):
        found.append(f'"notes" ({kind}): "made", what each of two readers made of the second line, in plain words: two readings')
    elif any(A_LETTER_OF_A_LINE.search(text(reading)) for reading in made):
        found.append(f'"notes" ({kind}): a reading of the second line gives a letter of it (a square bracket, a figure, a word that '
                     f'begins with a capital after the first, or a letter that stands alone): what each reader made of the line is '
                     f'said in plain words, and no letter of it is quoted')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    authors = [quote for quote in quotes if text(quote.get('field')) in AUTHOR_FIELDS and 'in' not in quote]
    account = [quote for quote in quotes if 'field' not in quote and SCAN_TEXT.fullmatch(text(quote.get('in')))]
    unnamed = [name for name in makers_a_record_names(record) if not any(names(quote['words'], name) for quote in authors)]
    if unquoted:
        pass
    elif len(authors) + len(account) != len(quotes) or len({text(quote.get('in')) for quote in account}) > 1:
        found.append(f'"notes" ({kind}): the words quoted are of the author field of the plate\'s own page ("field": '
                     f'{" or ".join(chr(34) + name + chr(34) for name in AUTHOR_FIELDS)}) and of ONE text of a scan at the {ARCHIVE} '
                     f'("in": its address), the plate\'s own account, and of no other page')
    elif not credited:
        found.append(f'"notes" ({kind}): the credit names nobody ("artist"): the note is for a print whose maker\'s line is read and '
                     f'whose credit names that one')
    elif unnamed:
        found.append(f'"notes" ({kind}): the record names {unnamed[0]!r} as a maker ("artist", "evidence.last", "evidence.others", '
                     f'"read.died" or "pageSays.people"), and no quoted words of the page\'s author field name that one: a credit '
                     f'that names somebody whom only the second line could name rests on a line that was not read')
    elif not any(holds_name(quote['words'], surname) for quote in account):
        found.append(f'"notes" ({kind}): no quoted words of the plate\'s own account ("in": the text of a scan) hold {surname!r}, the '
                     f'last word of the name the credit gives: the sentence says that the account names the one who took the '
                     f'drawing by the same surname')
    beside = [other for other in (MAKER_LINE_UNREAD, MAKER_LINES_IN_DOUBT, SIGNATURE_IN_DOUBT, MAKER_NOT_LETTERED, MAKER_UNSURE) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which is for a maker\'s line or a signature that '
                     f'was not read or not found: this note is for a print whose maker\'s line is read, and the two do not stand together')
    if set(note) - {'kind', 'line', 'readings', 'where', 'made', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "line", "readings", "where", "made" and "quotes", and nothing else: no sentence '
                     f'that says whose line the second one is, and no letter of it, is typed into a note')
    return found


# What a reader's plain words on a second figure that nothing names may not hold (SECOND_FIGURE_NOT_NAMED): a word that
# begins with a capital and does not begin a sentence, a word for a sex or an age, or words that call the figure the
# same bird.
NAMES_A_FIGURE = re.compile(r'(?<![.!?;:(] )(?<= )[A-Z]|\b(?:fe)?males?\b|[♂♀]|\b(?:adults?|young|juveniles?|immature|nestlings?|chicks?)\b'
                            r'|\bsame (?:bird|species|kind)\b')
# What the plate's own account says of the drawing, in a quoted sentence: a word for the picture.
SPEAKS_OF_THE_DRAWING = re.compile(r'\b(?:drawing|figure|plate|picture)\b', re.I)


def second_figure_problems(record, note, kinds):
    """A note on a small second figure in the painted scene, with no lettering beside it, of which nothing that was
    read says what it is (SECOND_FIGURE_NOT_NAMED, answered on 17 December 2026), for a file of Wikimedia Commons.

    "where" says in plain words where the second figure stands. "readings" is what each of two readers found of it,
    in plain words: a reading names nothing, so it has no word that begins with a capital but at the beginning of a
    sentence, no word for a sex or an age, and does not call the figure the same bird. The words quoted ("quotes")
    are of ONE text of a scan at the Internet Archive ("in": its address), the plate's own account, and of no other
    page; one of them speaks of the drawing.

    What each refusal reads. A second bird that the sheet letters or the record names: "also", "read.also", and the
    notes for a sheet of more than one kind (OTHER_KIND_LEFT_OUT, WHICH_FIGURE, ONE_FIGURE_OF_SEVERAL). A species, a
    sex or an age for the second figure: the note's "readings" and "where", and every field of the note beyond its
    form.

    The credit is given where the figure stands. Its sentence says that the sheet has a second figure with no
    lettering beside it, that nothing that was read says what it is, and that the record names no second species.
    It never says what the figure is, and never that it is the same bird."""
    kind, found = note['kind'], []
    where = text(note.get('where'))
    if (record.get('source') or {}).get('name') != COMMONS:
        found.append(f'"notes" ({kind}): the note is for a file of {COMMONS}, whose own account in its volume is quoted from the text '
                     f'of a scan; the second bird of a leaf of a book is told by the notes for a sheet of more than one kind')
    if record.get('also') or (record.get('read') or {}).get('also'):
        found.append(f'"notes" ({kind}): the record names another bird on the sheet ("also", "read.also"): the note is for a second '
                     f'figure that nothing names, and a sheet that letters its second figure is told by "{OTHER_KIND_LEFT_OUT}"')
    beside = [other for other in (OTHER_KIND_LEFT_OUT, WHICH_FIGURE, ONE_FIGURE_OF_SEVERAL) if other in kinds]
    if beside:
        found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which is for a sheet whose figures are lettered or '
                     f'numbered: this note is for a second figure with no lettering beside it, and the two do not stand together')
    if not PART_OF_A_BIRD.fullmatch(where):
        found.append(f'"notes" ({kind}): "where", where the second figure stands, in at most twelve plain words in small letters '
                     f'("in the background at the right"), which the credit gives')
    elif NAMES_A_FIGURE.search(where):
        found.append(f'"notes" ({kind}): "where" names a sex or an age or calls the figure the same bird: it says where the figure '
                     f'stands, and nothing that was read says what the figure is')
    readings = note.get('readings')
    if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
        found.append(f'"notes" ({kind}): "readings", what each of two readers found of the second figure, in plain words: two readings')
    elif any(NAMES_A_FIGURE.search(text(reading)) for reading in readings):
        found.append(f'"notes" ({kind}): a reading names a species, a sex or an age for the second figure, or calls it the same bird '
                     f'(a word that begins with a capital inside a sentence, a word for a sex or an age, "the same bird"): nothing '
                     f'that was read says what the figure is, and a reading says in plain words where it stands and that no '
                     f'lettering stands beside it')
    unquoted = quotes_problems(kind, note)
    found += unquoted
    quotes = [] if unquoted else note_quotes(note)
    if unquoted:
        pass
    elif (not all('field' not in quote and SCAN_TEXT.fullmatch(text(quote.get('in'))) for quote in quotes)
          or len({text(quote.get('in')) for quote in quotes}) != 1):
        found.append(f'"notes" ({kind}): the words quoted are of ONE text of a scan at the {ARCHIVE} ("in": its address), the plate\'s '
                     f'own account, each without a field, and of no other page')
    elif not any(SPEAKS_OF_THE_DRAWING.search(quote['words']) for quote in quotes):
        found.append(f'"notes" ({kind}): no quoted words of the plate\'s own account speak of the drawing (a drawing, a figure, a plate, '
                     f'a picture): the note quotes what the account says of the drawing')
    if set(note) - {'kind', 'where', 'readings', 'quotes'}:
        found.append(f'"notes" ({kind}): the kind, "where", "readings" and "quotes", and nothing else: no sentence and no field names a '
                     f'species, a sex or an age for the second figure, or calls it the same bird')
    return found
def notes_problems(record):
    """"notes": what a record says is not known of its plate, or is so of it and has to be said, each with what it rests on."""
    if 'notes' not in record:
        found = []
        if text(record.get('date')) == YEAR_NOT_KNOWN:
            found.append(f'"notes": a record whose date is "{YEAR_NOT_KNOWN}" has the note "{YEAR_NOT_KNOWN_NOTE}", with what was read for the year')
        return found + year_field_problems(record)
    notes = record['notes']
    if not (isinstance(notes, list) and notes and all(isinstance(note, dict) for note in notes)):
        return ['"notes": a list of notes, each with its "kind" and what the kind rests on; leave the field out for a record without one']
    kinds = [note.get('kind') for note in notes]
    unknown = [kind for kind in kinds if kind not in NOTE_KINDS]
    if unknown:
        return [f'"notes": {unknown[0]!r} is no kind of note the site has a sentence for ({", ".join(NOTE_KINDS)})']
    if len(set(kinds)) != len(kinds):
        return ['"notes": one note of a kind']
    found = []
    for note in notes:
        kind = note['kind']
        if kind == ANOTHER_BIRD:
            # The page's own words on which bird the plate shows, and the piece of them the credit gives.
            found += quotes_problems(kind, note)
            bird = text(note.get('bird'))
            if not bird:
                found.append(f'"notes" ({kind}): "bird", the bird the page says the plate shows, in the page\'s words')
            elif not any(plain(bird) in plain(quote['words']) for quote in note_quotes(note)):
                found.append(f'"notes" ({kind}): the words quoted do not hold {bird!r}, which the credit gives as the bird the page names')
            # The credit says "The page of this plate says": the words are that page's, and never another page's.
            if any(text(quote.get('in')) for quote in note_quotes(note)):
                found.append(f'"notes" ({kind}): the words quoted are those of the plate\'s own page, each with its "field": the credit '
                             f'says that the page of this plate names another bird, and a quote of another fetched page ("in") is none of its words')
            if set(note) - {'kind', 'bird', 'quotes'}:
                found.append(f'"notes" ({kind}): the kind, "bird" and "quotes", and nothing else')
        elif kind == SCAN_CUTS_FIGURE:
            # A measure: the size of the scan and the box of the figure in it, which touches the edge the note names.
            measure, whole = note.get('measure'), lambda n: isinstance(n, int) and not isinstance(n, bool) and n >= 0
            size, box = (measure.get('scan'), measure.get('figure')) if isinstance(measure, dict) else (None, None)
            if not (isinstance(size, list) and len(size) == 2 and all(whole(n) and n > 0 for n in size)
                    and isinstance(box, list) and len(box) == 4 and all(whole(n) for n in box)
                    and box[0] < box[2] <= size[0] and box[1] < box[3] <= size[1]):
                found.append(f'"notes" ({kind}): "measure", the size of the scan in pixels and the box of the figure in it: '
                             '{"scan": [width, height], "figure": [left, top, right, bottom]}')
            elif note.get('edge') not in EDGES:
                found.append(f'"notes" ({kind}): "edge", the edge of the scan the figure ends at ({", ".join(EDGES)})')
            elif not EDGES[note['edge']](box, size):
                found.append(f'"notes" ({kind}): the figure\'s box {box} does not touch the {note["edge"]} edge of a scan of '
                             f'{size[0]} by {size[1]}: the note says that the scan ends before the figure does, and the measure does not')
            elif box == [0, 0, size[0], size[1]]:
                found.append(f'"notes" ({kind}): the figure\'s box {box} is the whole scan of {size[0]} by {size[1]}: the measure is of the '
                             f'figure, which ends at the {note["edge"]} edge, and not of the sheet')
            if not text(note.get('part')):
                found.append(f'"notes" ({kind}): "part", which part of the bird is beyond the scan\'s edge, in plain words')
            elif not PART_OF_A_BIRD.fullmatch(text(note.get('part'))):
                found.append(f'"notes" ({kind}): "part" is {note["part"]!r}: the credit sets it into its own sentence, so it is a part of the '
                             f'bird in at most twelve plain words, small letters, with no full stop, figure or bracket')
            if set(note) - {'kind', 'edge', 'part', 'measure'}:
                found.append(f'"notes" ({kind}): the kind, "edge", "part" and "measure", and nothing else')
        elif kind == SEX_FROM_PLUMAGE:
            # What the figure shows, in plain words, and a description of the two sexes where one was found.
            if record.get('shows') not in SHOWS:
                found.append(f'"notes" ({kind}): the note goes with "shows" ({", ".join(SHOWS)}): it says how that was read')
            if not text(note.get('figure')):
                found.append(f'"notes" ({kind}): "figure", what the figure shows of the bird\'s plumage, in plain words')
            found += quotes_problems(kind, note, needed=False)
            if set(note) - {'kind', 'figure', 'quotes'}:
                found.append(f'"notes" ({kind}): the kind, "figure" and, where a description of the two sexes was found, "quotes", and nothing else')
        elif kind == MAKER_UNSURE:
            # The two readings of the print's own line, piece by piece, and no name; and whom the page names, as what.
            readings = note.get('readings')
            if not (isinstance(readings, list) and len(readings) == 2
                    and all(isinstance(reading, list) and reading and all(text(piece) for piece in reading) for reading in readings)):
                found.append(f'"notes" ({kind}): "readings", the pieces of the print\'s line that each of two readers read for certain: two lists')
            else:
                # A word of the print for who did what counts in small letters or in capitals; its short word, "d",
                # counts as it is lettered alone (the quote marks go first, as plain() takes them out).
                named = [piece for reading in readings for piece in reading
                         if any(plain(word) not in LETTERED_CRAFT and word not in LETTERED_CRAFT_SHORT
                                for word in re.findall(r'[^\W\d_]+', re.sub(r'[\'"“”‘’]', '', piece)))]
                if named:
                    found.append(f'"notes" ({kind}): {named[0]!r} holds more than the print\'s words for who did what: a name that was '
                                 f'not read for certain is not given, in a note either')
                elif not {plain(piece) for piece in readings[0]} & {plain(piece) for piece in readings[1]}:
                    found.append(f'"notes" ({kind}): the two readings have no piece alike: what both readers read alike is what the note rests on')
            role = note.get('role')
            found += quotes_problems(kind, note)
            names = drew(record)
            if role not in MAKER_ROLES:
                found.append(f'"notes" ({kind}): "role", what the page says the one the credit names is ({", ".join(MAKER_ROLES)})')
            elif names is None:
                found.append(f'"notes" ({kind}): the credit names nobody whom the page could name as the {role}')
            elif not any(role in plain(text(quote.get('field')) + ' ' + quote['words'])
                         and all(plain(name.strip().split(' ')[-1]) in plain(quote['words']) for name in names) for quote in note_quotes(note)):
                found.append(f'"notes" ({kind}): the words quoted do not name {text(record.get("artist"))} as the {role}: the credit names '
                             f'whom the page names, with what the page says they are')
            if lettered_makers(record):
                found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                             f'so the line was read: the credit names that one, and the note is left out')
            if 'letters' in note or 'first' in note:
                # The kind's second form: the letters of the name that both readers are sure of, which fit none of the credit's names.
                found += sure_letters_problems(record, note)
            if set(note) - {'kind', 'readings', 'role', 'quotes', 'letters', 'first'}:
                found.append(f'"notes" ({kind}): the kind, "readings", "role" and "quotes", and nothing else but, in the kind\'s second '
                             f'form, "letters" and "first"')
        elif kind == MAKER_LINE_UNREAD:
            # Where the line stands on the print; what each of two readers made of it, with no name; whom the page names, as what.
            where = text(note.get('where'))
            if not where:
                found.append(f'"notes" ({kind}): "where", where on the print the line stands, in plain words')
            elif not PART_OF_A_BIRD.fullmatch(where):
                found.append(f'"notes" ({kind}): "where" is {note["where"]!r}: a place on the print in at most twelve plain words, small letters, '
                             f'with no full stop, figure or bracket')
            readings = note.get('readings')
            if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
                found.append(f'"notes" ({kind}): "readings", what each of two readers made of the line, in plain words: two readings')
            else:
                named = [reading for reading in readings
                         if reading != reading.lower() or any(plain(name.strip().split(' ')[-1]) in plain(reading) for name in drew(record) or [])]
                if named:
                    found.append(f'"notes" ({kind}): {named[0]!r} has a capital letter or a name of the credit: a reading says in plain words, small '
                                 f'letters throughout, what the reader made of the line, and a name that was not read is not given, in a note either')
            if 'craft' in note:
                # The second form: the line of who engraved the print or put it on stone, beside a line that was read.
                drawn = [line for line in lettered_makers(record) if LETTERED_DRAWING.search(line)]
                names = drew(record) or []
                if note['craft'] not in PUT_ON_STONE_OR_ENGRAVED:
                    found.append(f'"notes" ({kind}): "craft", whose line of the print could not be read ({", ".join(PUT_ON_STONE_OR_ENGRAVED)}): '
                                 f'the note\'s second form is for a line where such a print names who engraved it or put it on stone')
                if not drawn:
                    found.append(f'"notes" ({kind}): the record quotes no line of the print that says who drew it ("read.artist", "on": '
                                 f'"plate", with a word such as del. or pinx.): the note\'s second form ("craft") is for a print whose line on '
                                 f'who drew it was read; where no line of a maker was read, the note is in its first form')
                elif not names or not all(any(plain(name.strip().split(' ')[-1]) in line for line in drawn) for name in names):
                    found.append(f'"notes" ({kind}): the credit names {text(record.get("artist"))}, and the line of the print that the record '
                                 f'quotes for who drew it ({drawn[0]!r}) does not: the note\'s second form ("craft") is for a credit that '
                                 f'names the one the print letters as having drawn the plate')
                if record.get('ground') in GROUNDS_ON_THE_MAKERS:
                    found.append(f'"notes" ({kind}): the print has a line of a maker whose name was not read, and the ground '
                                 f'{record["ground"]} counts everyone the print letters as its maker: the note\'s second form is for a plate on '
                                 f'another ground ({", ".join(ground for ground in GROUNDS if ground not in GROUNDS_ON_THE_MAKERS)}) or under a licence alone')
                if 'role' in note or 'quotes' in note:
                    found.append(f'"notes" ({kind}): the note\'s second form ("craft") quotes no page and has no "role": the credit names the '
                                 f'one the print letters, and the note says whose line could not be read')
            else:
                found += page_names_problems(kind, record, note)
                if lettered_makers(record):
                    found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                                 f'so the line was read: the credit names that one, and the note is left out')
            if MAKER_UNSURE in kinds:
                found.append(f'"notes" ({kind}): the record also has the note "{MAKER_UNSURE}", which is for a line of which both readers read a '
                             f'piece alike: one note says what was read of the print\'s line on its maker')
            if set(note) - {'kind', 'where', 'readings', 'role', 'quotes', 'craft'}:
                found.append(f'"notes" ({kind}): the kind, "where", "readings", "role" and "quotes", and nothing else' if 'craft' not in note else
                             f'"notes" ({kind}): the kind, "where", "readings" and "craft", and nothing else')
        elif kind == SEX_NOT_TOLD and 'by' in note:
            # The plate's own book says that the plate figures a male and a female, and the sheet letters neither.
            found += sexes_by_the_book_problems(record, note)
        elif kind == SEX_NOT_TOLD:
            # The sheet's words for the two birds, as each of two readers read them.
            readings = note.get('readings')
            if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)
                    and all(MALE_PRINTED.search(plain(reading)) and FEMALE_PRINTED.search(plain(reading)) for reading in readings)):
                found.append(f'"notes" ({kind}): "readings", the sheet\'s words for the two birds as each of two readers read them: two readings, '
                             f'each with the sheet\'s word for the male and its word for the female')
            if 'shows' in record:
                found.append(f'"notes" ({kind}): the record says what the plate shows ("shows"), and the note says that nothing tells which of '
                             f'the sheet\'s two birds the picture shows: one or the other')
            if set(note) - {'kind', 'readings'}:
                found.append(f'"notes" ({kind}): the kind and "readings", and nothing else')
        elif kind == MAKER_NOT_LETTERED:
            # What each of two readers found lettered on the picture, with no name; and whom the page names, with what
            # the page says that one is where it says so.
            readings = note.get('readings')
            if not (isinstance(readings, list) and len(readings) == 2 and all(text(reading) for reading in readings)):
                found.append(f'"notes" ({kind}): "readings", what each of two readers found lettered on the picture, in plain words: two readings')
            else:
                named = [reading for reading in readings
                         if reading != reading.lower() or any(plain(name.strip().split(' ')[-1]) in plain(reading) for name in drew(record) or [])]
                if named:
                    found.append(f'"notes" ({kind}): {named[0]!r} has a capital letter or a name of the credit: a reading says in plain words, small '
                                 f'letters throughout, what the reader found on the picture, and it found no name of a maker')
            if 'role' in note:
                # The page says what the one the credit names is: as for a line that was not read for certain.
                found += page_names_problems(kind, record, note)
            else:
                # The page names that one and does not say what they did: the words quoted hold the name the credit gives.
                found += quotes_problems(kind, note)
                names = drew(record)
                if names is None:
                    found.append(f'"notes" ({kind}): the credit names nobody whom the page could name')
                elif not any(all(plain(name.strip().split(' ')[-1]) in plain(quote['words']) for name in names) for quote in note_quotes(note)):
                    found.append(f'"notes" ({kind}): the words quoted do not hold {text(record.get("artist"))}, whom the credit names: the note '
                                 f'quotes what the page says of the one the credit names')
                # (answered on 14 December 2026) A credit does not stand on a maker of whom no page says that they made
                # anything: on a ground that rests on who made the plate or on when they died, the note has what the page
                # says that one is.
                if record.get('ground') in GROUNDS_ON_THE_MAKERS:
                    found.append(f'"notes" ({kind}): the ground "{record["ground"]}" rests on who made the plate and on when they died, and '
                                 f'the note does not have what the page says the one the credit names is ("role"): a credit does not stand on '
                                 f'a maker of whom no page says that they made anything; without those words the plate stands on another ground '
                                 f'({", ".join(ground for ground in GROUNDS if ground not in GROUNDS_ON_THE_MAKERS)}) or under a licence alone')
            if lettered_makers(record):
                found.append(f'"notes" ({kind}): the record quotes a line of the print that says who made it ("read.artist", "on": "plate"), '
                             f'so the print letters its maker: the credit names that one, and the note is left out')
            beside = [other for other in (MAKER_UNSURE, MAKER_LINE_UNREAD) if other in kinds]
            if beside:
                found.append(f'"notes" ({kind}): the record also has the note "{beside[0]}", which is for a line of the print on its maker: '
                             f'this note is for a picture on which no such line was found')
            if set(note) - {'kind', 'readings', 'role', 'quotes'}:
                found.append(f'"notes" ({kind}): the kind, "readings", "quotes" and, where the page says what the one the credit names is, "role", and nothing else')
        elif kind == PICTURE_OF_A_PAINTING:
            # The page's Source, which names the later publication the picture was taken from, and what the page says of
            # the rights in the file. For a painted picture alone: a plate of a book is no such picture, and a
            # photograph is none either.
            found += quotes_problems(kind, note)
            quotes = note_quotes(note)
            if 'work' in record:
                found.append(f'"notes" ({kind}): the record names a book as the plate\'s work ("work"), and a plate of a book is no picture of a '
                             f'painting taken from a later publication: the note is left out')
            if not any(text(quote.get('field')) == SOURCE_FIELD for quote in quotes):
                found.append(f'"notes" ({kind}): no words quoted from the field {SOURCE_FIELD} of the file\'s page: the note quotes the publication '
                             f'that the page names as the file\'s source')
            elif not any(text(quote.get('field')) and text(quote.get('field')) != SOURCE_FIELD for quote in quotes):
                found.append(f'"notes" ({kind}): the note also quotes what the page says of the rights in the file, with its field')
            said = next((quote['words'] for quote in quotes if PHOTOGRAPH.search(quote['words'])), None)
            if said:
                found.append(f'"notes" ({kind}): the words quoted call the file a photograph or name who photographed it ({said!r}): the note is '
                             f'for a painted picture alone, and a photograph is no plate, whatever a note says')
            if set(note) - {'kind', 'quotes'}:
                found.append(f'"notes" ({kind}): the kind and "quotes", and nothing else')
        elif kind == YEAR_OF_THE_WORK and note.get('of') == YEAR_OF_WHAT_NOT_SAID:
            # One more form: a year of which the record of the scanned volume does not say whether it is the volume's or the work's.
            found += year_not_said_problems(record, note, kinds)
        elif kind == YEAR_OF_THE_WORK:
            # Which of the three the credit's date is the date of, and the page's words for it. Where the ground rests on
            # the year, the words hold the year the ground counts.
            if note.get('of') not in YEAR_OF:
                found.append(f'"notes" ({kind}): "of", what the date in the credit is the date of ({", ".join(YEAR_OF)})')
            unquoted = quotes_problems(kind, note)
            found += unquoted
            held = ' '.join(quote['words'] for quote in note_quotes(note))
            years = years_of(record.get('date'))
            if YEAR_NOT_KNOWN_NOTE in kinds or text(record.get('date')) == YEAR_NOT_KNOWN:
                found.append(f'"notes" ({kind}): the record says that no year is known ("{YEAR_NOT_KNOWN_NOTE}"), and this note says what the '
                             f'date in the credit is the date of: one or the other')
            elif unquoted:
                pass
            elif not all(text(quote.get('field')) and 'in' not in quote for quote in note_quotes(note)):
                found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"): the note says what '
                             f'the date is as that page gives it')
            elif not years or not all(year in held for year in years):
                found.append(f'"notes" ({kind}): the words quoted do not hold {text(record.get("date")) or "a year"}, the date the record gives: the '
                             f'note quotes the page\'s words for the date the credit shows')
            elif rests_on_the_year(record) and str((record.get('evidence') or {}).get('latest')) not in held:
                found.append(f'"notes" ({kind}): the ground {record.get("ground")} rests on the year {(record.get("evidence") or {}).get("latest")} '
                             f'("evidence.latest"), and the words quoted do not hold it: the credit says that the ground rests on the date of the '
                             f'{note.get("of") if note.get("of") in YEAR_OF else "volume"}, so the note quotes the page\'s words for that year')
            if 'readings' in note:
                # The second form: a plate that letters a year of its own, which two readings do not give alike.
                found += lettered_year_problems(record, note)
            if set(note) - {'kind', 'of', 'quotes', 'readings'}:
                found.append(f'"notes" ({kind}): the kind, "of", "quotes" and, for a lettered year that two readings do not give alike, '
                             f'"readings", and nothing else: a figure that was read with a doubt is given nowhere but in a reading, in '
                             f'its square brackets')
        elif kind == TWO_YEARS_ON_PAGE:
            # The page's date field, whose year the credit shows, and the other year the page gives elsewhere. Allowed only
            # on a ground that does not rest on the year: nothing says which of the two is the plate's.
            unquoted = quotes_problems(kind, note)
            found += unquoted
            quotes, years, other = note_quotes(note), years_of(record.get('date')), text(note.get('other'))
            dated = [quote for quote in quotes if in_the_date_field(quote)]
            elsewhere = [quote for quote in quotes if text(quote.get('field')) and not in_the_date_field(quote)]
            if YEAR_NOT_KNOWN_NOTE in kinds or text(record.get('date')) == YEAR_NOT_KNOWN:
                found.append(f'"notes" ({kind}): the record says that no year is known ("{YEAR_NOT_KNOWN_NOTE}"), and this note says that the '
                             f'page gives two: one or the other')
            elif not re.fullmatch(r'\d{4}', other):
                found.append(f'"notes" ({kind}): "other", the other year the page gives, in four figures')
            elif unquoted:
                pass
            elif not all(text(quote.get('field')) and 'in' not in quote for quote in quotes):
                found.append(f'"notes" ({kind}): the words quoted are of the plate\'s own page, each with its field ("field"): the note says that '
                             f'that page gives two years')
            elif not years or not any(all(year in quote['words'] for year in years) for quote in dated):
                found.append(f'"notes" ({kind}): no words quoted from the date field of the plate\'s own page hold {text(record.get("date")) or "a year"}, '
                             f'the date the record gives: the credit shows the year of that field')
            elif other in years:
                found.append(f'"notes" ({kind}): {other} is the year the credit shows: the note is for a page that gives another year '
                             f'elsewhere, and quotes both')
            elif not any(other in quote['words'] for quote in elsewhere):
                found.append(f'"notes" ({kind}): no words quoted from another field of the plate\'s own page than its date field hold {other}, the '
                             f'other year the note says the page gives')
            if rests_on_the_year(record):
                found.append(f'"ground": the ground {record.get("ground")} rests on the year of the plate, and the note says that nothing that was '
                             f'read tells which of the page\'s two years is the plate\'s: such a plate stands on a ground that does not rest on the '
                             f'year ({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or on a licence alone')
            if set(note) - {'kind', 'other', 'quotes'}:
                found.append(f'"notes" ({kind}): the kind, "other" and "quotes", and nothing else')
        elif kind == RACE_NOT_TOLD and note.get('lettered') == RACE_LETTERED:
            # One more form: the card is a species, and the plate letters its scientific name and the name of a race after it.
            found += race_lettered_problems(record, note, kinds)
        elif kind == RACE_NOT_TOLD:
            # The name the print letters, as two readings give it: the name of the species of which the card's bird is a race.
            found += race_problems(record, note, kinds)
        elif kind == MAKER_LETTERED_NOT_NAMED:
            # The print's line on a maker whom the credit does not name, as two readings give it, and what its word says that one did.
            found += lettered_not_named_problems(record, note, kinds)
        elif kind == FILE_DATA_SOFTWARE and of_the_file_itself(note):
            # The kind's second form (answered on 16 December 2026): the words of the file's own data, quoted from the file
            # itself where its page shows no table of embedded data, and the file history of a page that lists one version.
            found += file_own_data_problems(record, note, kinds)
        elif kind == FILE_DATA_SOFTWARE:
            # The rows of the file's embedded data that name the software, a time and a keyword, on a page that lists one version.
            found += file_data_software_problems(record, note, kinds)
        elif kind == YEAR_WITH_FILE_TIME:
            # The words of the page's date field, and the row of the file's embedded data whose day and hour they hold.
            found += year_with_file_time_problems(record, note, kinds)
        elif kind == VOLUME_MARGINS_CROPPED:
            # The words of the record of the book that say that some of its plates have cropped margins, and not which.
            found += margins_cropped_problems(record, note, kinds)
        elif kind == AGES_NOT_TOLD:
            # The sheet's legend as each of two readers read it, which names an adult bird and a young one, and words of the plate's own book or page.
            found += ages_not_told_problems(record, note, kinds)
        elif kind == PART_OF_WORK_NOT_NAMED:
            # The words of the page's date field and its words for the work, and what each of two readers found lettered on the scan.
            found += part_of_work_problems(record, note, kinds)
        elif kind == MAKER_BY_PAGE_LINES_UNREAD:
            # What each of two readers read of the print's two small lines, with no name, and the page's words that name the one the credit names.
            found += maker_by_page_problems(record, note, kinds)
        elif kind == MAKER_LINES_IN_DOUBT:
            # The print's words for who did what in small lines that were each read with a letter in doubt, beside the line of the one the credit names.
            found += lines_in_doubt_problems(record, note, kinds)
        elif kind == LICENCE_VERSION_DESCRIBED:
            # The words of the licence box, of the review and of the description that names another version, on a record with a licence.
            found += licence_described_problems(record, note)
        elif kind == DEDICATION_BESIDE_GROUND:
            # The page's words that state a dedication to the public domain and whose it is, on a plate that stands on a ground of its own.
            found += dedication_problems(record, note, kinds)
        elif kind == MAKER_BY_SIGNATURE:
            # The page's artist field, which names nobody, the word of the signature that both readings give, and the page of the one of that name.
            found += maker_by_signature_problems(record, note, kinds)
        elif kind == YEAR_IN_A_SPAN:
            # The words of the page's date field, which give a span, and the page's words for the year of death that the credit shows.
            found += year_in_a_span_problems(record, note, kinds)
        elif kind == NAME_TIE_CATALOGUE:
            # The lettered name, the second name of a printed catalogue's list, the words of Wikispecies for it, and what the page of the scan names.
            found += catalogue_tie_problems(record, note, kinds)
        elif kind == ONE_FIGURE_OF_SEVERAL:
            # The picture's figure number, the sheet's legend as two readings give it alike, and the page's words that name the birds of the sheet.
            found += figure_of_several_problems(record, note, kinds)
        elif kind == MAKER_NOT_A_PERSON:
            # The page's author field, whose name the credit gives, and the page's words that the sheets are unsigned and the work of several.
            found += maker_not_a_person_problems(record, note, kinds)
        elif kind == DATE_OF_THE_ALBUM:
            # The page's date field, which gives a span of two years, and the title of the album, which ends with that span.
            found += album_date_problems(record, note, kinds)
        elif kind == NAME_TIE_CATALOGUE_PLATE and 'volume' in note:
            # One more form: the plate letters the name and bears no number, and nothing gives it one; the catalogue's line is held by the work and its volume.
            found += catalogue_volume_problems(record, note, kinds)
        elif kind == NAME_TIE_CATALOGUE_PLATE:
            # The name, what gives the plate that name, the plate's number with two readings of the list of plates, the catalogue's one heading and its words, and the words of Wikispecies.
            found += catalogue_plate_problems(record, note, kinds)
        elif kind == PRINTED_NAME_CUT_OFF:
            # What is left of the title, the heading of the leaf of text and the line of the list of plates, each as two readers read it, and the words of the book's text.
            found += name_cut_off_problems(record, note, kinds)
        elif kind == MAKER_LINE_CUT_OFF:
            # The margin in which the scan ends, where the line stands, what each of two readers made of it, with no letter, and the record's words for the book's creator and the volume.
            found += maker_line_cut_off_problems(record, note, kinds)
        elif kind == STONE_BY_A_FIRM:
            # The firm's name as the record of the book gives it, the imprint as two readers read it, and the record's words for the firm and for what its imprint says it did.
            found += stone_by_a_firm_problems(record, note, kinds)
        elif kind == NAME_TIE_FIGURE_NUMBER:
            # The number beside the figure, the head of the text of that number and the line after it, the page's number at the foot, the race's name, and the words of the four pages.
            found += figure_number_problems(record, note, kinds)
        elif kind == MAKER_BY_TITLE_WORDS:
            # What each of two readers found on the figure, the title's words on the book's drawings and on its writer, the page's author field, and where the page has one the signature of another figure.
            found += by_title_words_problems(record, note, kinds)
        elif kind == YEAR_BY_THE_WORKS_CATEGORY:
            # The words of the file's own page that show that it gives no date, the words of the page of the work's category for the year, and the date and the title of the record of a scan of a copy of the book.
            found += works_category_year_problems(record, note, kinds)
        elif kind == FILE_DATA_TERMS_OF_USE:
            # The library that the file's data name, and the rows of the page's table that name it and that hold the two addresses, each a row the record quotes.
            found += terms_of_use_problems(record, note, kinds)
        elif kind == MAKER_INITIAL_UNSURE:
            # The line as each of two readers read it, the doubted initial in square brackets in both, the words of the record of the book for its creator and the words of the person's page for the name and the years.
            found += initial_unsure_problems(record, note, kinds)
        elif kind == NO_KNOWN_RESTRICTIONS:
            # The words of the page's box on rights, the page's words that name the volume, and the two fields of the volume's record that give the year and the place of publication.
            found += no_known_restrictions_problems(record, note, kinds)
        elif kind == SIGNATURE_IN_DOUBT:
            # Where the signature or the word stands, how the two readings stand ("as"), what each reader made of it, and the words of the fetched page beside it.
            found += signature_in_doubt_problems(record, note, kinds)
        elif kind == COPYRIGHT_LINE_IN_PRINT:
            # The copyright line and the title page's line, quoted from one text of the scan, and the record's fields for the year and for the publisher.
            found += copyright_line_in_print_problems(record, note, kinds)
        elif kind == FIRM_LETTERED_ALONE:
            # The firm's name, the firm's line as each of two readers read it, and the record's words for the firm and for what it did.
            found += firm_lettered_alone_problems(record, note, kinds)
        elif kind == SEX_BY_BOOK_ENTRY:
            # The lettered name, as two readers read it, and the entry and the footnote of the explanation of the plates, quoted from one text of the volume's scan.
            found += sex_by_book_entry_problems(record, note, kinds)
        elif kind == RECORD_RIGHTS_FIELDS:
            # The field that says that a notice of copyright was seen, with its stated date, and the field that gives the region, each as the record quotes it beside its statement of rights.
            found += record_rights_fields_problems(record, note, kinds)
        elif kind == AUTHOR_NO_MAKER:
            # The creators' field of the book's record, whole, and the title page's line from the text of the scan, which names the author for the book and the credit's artist for its pictures.
            found += author_no_maker_problems(record, note, kinds)
        elif kind == ENGLISH_NAME_TIES:
            # The legend's line twice, the volume's scientific name for the bird, the volume's words as the record quotes them, and the words of Wikispecies that give the English name.
            found += english_name_ties_problems(record, note, kinds)
        elif kind == COLOURIST_NOT_TOLD:
            # What two readers found lettered on the scan, and the book's words on the printing of its plates and on the two who coloured them.
            found += colourist_not_told_problems(record, note, kinds)
        elif kind == NAME_TIE_ACCOUNT:
            # The lettered name, its two readings, and the account's heading, line of names and words, quoted from ONE text of a scan.
            found += account_tie_problems(record, note, kinds)
        elif kind == SOURCE_SCAN_LICENCE:
            # The page's words on the public domain and its link to the scan, and the linked item's fields on the licence and on the library.
            found += source_scan_licence_problems(record, note, kinds)
        elif kind == SECOND_LINE_NOT_READ:
            # The maker's line as both readings hold it, where the second line stands, what each reader made of it, and the page's and the account's words.
            found += second_line_problems(record, note, kinds)
        elif kind == SECOND_FIGURE_NOT_NAMED:
            # Where the second figure stands, what each of two readers found of it, and the account's words on the drawing.
            found += second_figure_problems(record, note, kinds)
        elif kind == YEAR_PLATE_OR_VOLUME:
            # The page's word for the volume, and the page's words: of its date field, and of the field that names the work and its volume.
            found += year_plate_or_volume_problems(record, note, kinds)
        elif kind == OTHER_KIND_LEFT_OUT:
            # The two titles of the sheet, the second as two readings give it, and an edit that takes something of the scan away.
            found += other_kind_left_out_problems(record, note, kinds)
        elif kind == MAKER_OR_DIRECTION:
            # The lettered maker, the print's line as two readings give it, and the book's words that its stones were drawn by that maker or under that maker's direction.
            found += maker_or_direction_problems(record, note, kinds)
        elif kind == WHICH_FIGURE and note.get('by') == FIGURE_BY_NAMES:
            # The kind's form for a sheet of more than two names or more figures than names: the names and the places as two readers give them.
            found += figure_by_names_problems(record, note, kinds)
        elif kind == WHICH_FIGURE:
            # Which figure of a sheet of more than one kind the picture shows, and what that rests on: the order of the print's lines, or the page.
            found += which_figure_problems(record, note, kinds)
        elif kind == AUTHOR_NOT_CREDITED:
            # Whom the author field of the plate's own page names and what the page says that one is, where the credit names nobody.
            found += author_not_credited_problems(record, note, kinds)
        elif kind == NAME_TIE_OTHER_BOOK:
            # The name the print letters, a name of the second book whose species word is the card's, and that book's words that hold both.
            found += other_book_problems(record, note, kinds)
        elif kind == NAME_WORD_UNSURE and note.get('which') == SECOND_WORD_READ:
            # One more form: the second word of a second name under the title was read, and its first word was not.
            found += second_word_read_problems(record, note, kinds)
        elif kind == NAME_WORD_UNSURE:
            # The one word of the lettered name that was read for certain, as two readings give it, and the page's words that give the card's name.
            found += name_word_unsure_problems(record, note, kinds)
        elif kind == NAME_TIE_OTHER_FILE_CATEGORY:
            # The lettered name, and the Source and the category of the page of one other file, a picture of the same leaf.
            found += other_file_category_problems(record, note, kinds)
        elif kind == INITIALS_NOT_READ:
            # Where the initials stand, and what each of two readers made of them, with no letter of them.
            found += initials_problems(record, note, kinds)
        elif kind == NAME_TIE_INFERRED:
            # The lettered name, the category of the file's page, and the row of its structured data that says it was inferred.
            found += inferred_tie_problems(record, note, kinds)
        elif kind == NAME_TIE_BOOK_LIST:
            # The lettered name, the earlier name its own book gives the bird, and the list of names that has that earlier name.
            found += book_list_problems(record, note, kinds)
        elif kind == MAKER_YEARS_BY_NAME and note.get('by') == BY_SIGNATURE:
            # One more form: a signature without a word for who made the plate, the book's name for the author of its plates, the person's page.
            found += signed_years_problems(record, note, kinds)
        elif kind == MAKER_YEARS_BY_NAME:
            # The print's line, the lettered name, and the person's page whose years the credit's maker has.
            found += maker_years_problems(record, note, kinds)
        elif kind == DRAWER_NOT_LETTERED:
            # The print's line on who put it on stone or engraved it, where no line says who drew the picture.
            found += drawer_not_lettered_problems(record, note, kinds)
        elif kind == MAKER_FROM_OTHER_FILE:
            # What two readers made of the maker's line, which neither could read, and the other file's page that names the maker.
            found += maker_other_file_problems(record, note, kinds)
        elif kind == NAME_TIE_PIECES:
            # The title as two readings give it, the pieces both give letter for letter, and the other file's page that gives the name in full.
            found += name_pieces_problems(record, note, kinds)
        elif kind == AGE_FROM_PLUMAGE:
            # The age that the plumage shows, the print's lettering as two readings give it, and the page's words that name the bird.
            found += age_from_plumage_problems(record, note, kinds)
        elif kind == NAME_TIE_BOOK_OTHER_FILE:
            # The name the print letters, the name its own book gives the bird, and the words of the one other file's page that tie it.
            found += book_other_file_problems(record, note, kinds)
        elif kind in NAME_TIES_BY_ANOTHER_PAGE:
            # The name the file's own page gives, or the name written by hand on the mount, and the words of the one other page that ties it.
            found += other_page_tie_problems(record, note, kinds)
        elif kind == NAME_TIE_OLDER:
            # The name the print letters, the older name the file's page gives, and the words of Wikispecies that hold it.
            found += older_name_problems(record, note, kinds)
        elif kind == YEAR_NOT_KNOWN_NOTE:
            # What was read for the year, named: the fields of the page and the lettering.
            read = note.get('read')
            if not (isinstance(read, list) and read and all(text(place) for place in read)):
                found.append(f'"notes" ({kind}): "read", where a year was looked for and not found: the fields of the page and the lettering, each named')
            if text(record.get('date')) != YEAR_NOT_KNOWN:
                found.append(f'"date": a record with the note "{kind}" says "{YEAR_NOT_KNOWN}" where the year stands; one that has a year has no such note')
            elif record.get('ground') is not None and record.get('ground') not in GROUNDS_WITHOUT_THE_YEAR:
                found.append(f'"ground": the ground {record.get("ground")} rests on the year of the plate, and the record says that the '
                             f'year is not known; such a plate stands on a ground that does not ({", ".join(GROUNDS_WITHOUT_THE_YEAR)}) or on a licence alone')
            if set(note) - {'kind', 'read'}:
                found.append(f'"notes" ({kind}): the kind and "read", and nothing else')
        elif kind in NAME_TIES:
            # The name the plate letters and what ties it to the card's bird, quoted.
            found += name_tie_problems(record, note, kinds)
    if text(record.get('date')) == YEAR_NOT_KNOWN and YEAR_NOT_KNOWN_NOTE not in kinds:
        found.append(f'"notes": a record whose date is "{YEAR_NOT_KNOWN}" has the note "{YEAR_NOT_KNOWN_NOTE}", with what was read for the year')
    return found + year_field_problems(record)


def year_field_problems(record):
    """On the ground printed-by-1849 a file of Wikimedia Commons quotes its year from the date field of its page, or
    says in a note (YEAR_OF_THE_WORK) that the year is that of the volume or the edition the plate is of, in the words
    in which the page gives it (answered on 14 December 2026). A page's date field can hold the day the file was put
    there, and the ground rests on one year that was read."""
    if record.get('ground') != 'printed-by-1849' or (record.get('source') or {}).get('name') != COMMONS:
        return []
    entries = (record.get('read') or {}).get('date')
    year = str((record.get('evidence') or {}).get('latest'))
    in_the_field = any(in_the_date_field(entry) and year in text(entry.get('words'))
                       for entry in entries) if isinstance(entries, list) else False
    if in_the_field or note_of(record, YEAR_OF_THE_WORK) is not None:
        return []
    return [f'"read.date": on the ground printed-by-1849 a file of {COMMONS} quotes its year from the date field of its page '
            f'("field": "Date"), or says in a note ("{YEAR_OF_THE_WORK}") that the year is that of the volume or the edition the '
            f'plate is of, with the page\'s words for it']


def notes_credit(record):
    """What the credit says of the record's notes: each kind, with the one thing of the note the site's sentence gives.

    Every note of the record is here, in the record's order, so that the site says each. The year that is not known
    stands where the year stands ("year": "year not known"), and its note has nothing more to give. The sheet that
    letters a male and a female has nothing to give either: its sentence has no place. Neither has the picture of a
    painting that was taken from a later publication. A maker whom the print letters and the credit does not name
    gives two things: the line as it was read, and what its word says that one did. The card of a race whose print
    letters the species alone gives the name of the species, as the card's own scientific name writes it. An older
    name that the page of another file ties gives the lettered name, the name the plate's own book gives the bird
    and, where that page spells the book's name with a last "i" against "ii", the page's spelling. A name that a list
    of names ties gives the list's spelling beside the lettered name, where the two differ by that letter. An age that
    rests on the plumage alone gives the age. A lettered name of which one word was not read for certain gives the
    word that was read, and nothing of the other. A name that a second book ties gives the lettered name and the
    name of that book whose species word is the card's. A name tied in two steps through the plate's own book
    and a list of names gives the lettered name and the earlier name and, where the list spells the earlier name's
    second word with one letter more or less than the book, the list's spelling. A name that a category and inferred data tie
    gives the lettered name and, where the same data names another bird under it, that bird. Small initials that
    two readings do not give alike give where on the print they stand, and no letter of them. A name that one
    category of the page of another file of the same leaf ties gives the lettered name. A maker whose years rest on a name gives the lettered name and what the line's word
    says that one did. A print that letters who put it on stone or engraved it, and nobody as having drawn it, gives
    what the line's word says that one did and, where words quoted with it say that the print was coloured, that it
    was. A maker whom the page of another
    file names gives what that page gives as its source. A title that was read only in pieces gives the pieces, as
    one text with " … " between them, and what the page of the other file gives as its source.
    A file whose embedded data name a program gives the rows
    the note quotes of those data, each by its name and its value. A name that a printed catalogue's list ties gives
    the lettered name, the second name of that list and the other species that the page of the scan names. A year
    that the page gives only as a span gives the span's two years and the one whose year of death the credit shows.
    A maker whom the drawing's own signature names gives the word of the signature that both readings give. A
    dedication by the holder beside the plate's own ground gives the holder. A licence whose other version the
    description names gives the licence of the page's box and of the review, and the one the description names.
    Small lines that were each read with a letter in doubt give what their words say their makers did, and so do
    two small lines that were not read for certain where the page names who drew the plate.
    A year of which the page does not say whether it is the
    plate's or its volume's has nothing to give: its sentence has no place. One numbered figure of a sheet of
    several gives the figure's number and how many figures the legend numbers. A maker's line that was not read
    for certain tells the credit, in its second form, that the letters both readers are sure of fit none of the
    credit's names.
    What the page says of the one its author field names, where
    the credit names nobody, gives that name and the page's words for what that one is. Which figure of a sheet
    is the card's bird gives the figure and what that rests on, and, where that is the order of the names and of
    the figures, how many birds the sheet shows and of how many kinds. A book that says its stones were drawn by the
    lettered maker or under that maker's direction gives the maker's name as the print letters it and, where
    the quoted words thank an assistant, that they do. A name that the plate's own book ties through a name
    of its list under another genus gives that name beside the lettered one. A male and a female that the plate's
    own book alone tells of give that it is by the book. A bird of another kind that was left out of the picture
    gives the two titles of the sheet: the card's bird's and the other bird's. A name that only a category of the
    file's page ties gives the title the plate letters beside it, where the note has one. A year from the page
    whose part of the work is not named gives nothing but, where the plate's ground rests on that year, that it does.
    A sheet whose legend names an adult bird and a young one has nothing to give: its sentence has no place.
    A record of the book that says some of its plates have cropped margins gives the record's own words on them.
    An artist's line that is the page's name for whoever drew an album's unsigned sheets has nothing to give: its
    sentence has no place, and names nobody. Neither has a date that is the span of years of an album: its sentence
    gives no year. A file's data that are quoted from the file itself, where its page shows no table of them, give the
    words by which they name the program, and no rows."""
    given = {ANOTHER_BIRD: 'bird', SCAN_CUTS_FIGURE: 'part', MAKER_UNSURE: 'role', MAKER_LINE_UNREAD: 'role', NAME_TIE_OLDER: 'older',
             MAKER_NOT_LETTERED: 'role', YEAR_OF_THE_WORK: 'of', TWO_YEARS_ON_PAGE: 'other', **{kind: 'name' for kind in NAME_TIES},
             **{kind: 'name' for kind in NAME_TIES_BY_ANOTHER_PAGE}, NAME_TIE_BOOK_OTHER_FILE: 'name', AGE_FROM_PLUMAGE: 'age',
             NAME_WORD_UNSURE: 'word', NAME_TIE_OTHER_BOOK: 'name', NAME_TIE_BOOK_LIST: 'name', NAME_TIE_INFERRED: 'name', INITIALS_NOT_READ: 'where',
             NAME_TIE_OTHER_FILE_CATEGORY: 'name', NAME_TIE_CATALOGUE: 'name',
             MAKER_BY_SIGNATURE: 'name', DEDICATION_BESIDE_GROUND: 'holder', ONE_FIGURE_OF_SEVERAL: 'figure',
             AUTHOR_NOT_CREDITED: 'author',
             WHICH_FIGURE: 'figure', MAKER_OR_DIRECTION: 'maker', OTHER_KIND_LEFT_OUT: 'title',
             NAME_TIE_CATALOGUE_PLATE: 'name',
             STONE_BY_A_FIRM: 'firm',
             FILE_DATA_TERMS_OF_USE: 'library',
             SIGNATURE_IN_DOUBT: 'where',
             FIRM_LETTERED_ALONE: 'firm',
             SEX_BY_BOOK_ENTRY: 'name',
             ENGLISH_NAME_TIES: 'name',
             NAME_TIE_ACCOUNT: 'name',
             SOURCE_SCAN_LICENCE: 'library',
             SECOND_LINE_NOT_READ: 'line',
             SECOND_FIGURE_NOT_NAMED: 'where'}
    # A note that is without the one thing its kind may give (the role of a maker whom the print does not letter, where
    # the page does not say what that one did) gives the credit its kind alone, and the site has a wording for that.
    notes = [{'kind': note['kind'], **({given[note['kind']]: note[given[note['kind']]].strip()} if note['kind'] in given and given[note['kind']] in note else {}),
              # the name of the catalogue's list that Wikispecies gives as the one the card's species was first described under
              **({'first': note['first'].strip()} if note['kind'] == NAME_TIE_CATALOGUE_PLATE and text(note.get('first')) else {}),
              # where the plate letters the name itself, the card's scientific name, which the catalogue's list holds
              **({'card': text(record.get('scientific'))} if note['kind'] == NAME_TIE_CATALOGUE_PLATE and note.get('by') == 'plate' else {}),
              # where a second book and a printed catalogue enter the plate, the card's scientific name, under which they enter it
              **({'under': text(record.get('scientific'))} if note['kind'] == NAME_TIE_CATALOGUE_PLATE and note.get('by') == 'books' else {}),
              # where the word that was read is the second word of a second name under the title
              **({'which': SECOND_WORD_READ} if note['kind'] == NAME_WORD_UNSURE and note.get('which') == SECOND_WORD_READ else {}),
              # where nothing gives the plate a number, the volume of its work that the catalogue's line cites
              **({'volume': text(note.get('volume'))} if note['kind'] == NAME_TIE_CATALOGUE_PLATE and text(note.get('volume')) else {}),
              # how the leaf of text beside the plate is headed, what it says of its plate, and the number the list of plates gives the name
              **({'heading': ', '.join(part for part in (note['name'].strip(), text(note.get('called'))) if part), 'says': note['says'].strip(), 'plate': note['plate'].strip()}
                 if note['kind'] == PRINTED_NAME_CUT_OFF else {}),
              # the page's number, the number the print letters beside the figure, and the name of the race that the text of that number prints
              **({'page': note['foot'][0].strip().rstrip('.'), 'number': note['figure'][0].strip().rstrip('.'), 'race': note['race'].strip()}
                 if note['kind'] == NAME_TIE_FIGURE_NUMBER else {}),
              # the words under which the file's data hold their two addresses: the names of the two rows, in the note's order
              **({'under': ' and '.join('“' + text(quote.get('row')) + '”' for quote in note_quotes(note) if AN_ADDRESS.fullmatch(quote['words'].strip()))}
                 if note['kind'] == FILE_DATA_TERMS_OF_USE else {}),
              # how the two readings of a signature stand: the form of the note, which the site chooses its sentence by
              **({'as': note['as']} if note['kind'] == SIGNATURE_IN_DOUBT else {}),
              # the scientific name that the plate's own volume gives the bird of the lettered name
              **({'latin': note['latin'].strip()} if note['kind'] == ENGLISH_NAME_TIES and text(note.get('latin')) else {}),
              # the licence that the record of the scan a file's page links states, by its name and version, read from the quoted address
              **({'licence': linked_scan_licence(note)} if note['kind'] == SOURCE_SCAN_LICENCE else {}),
              # where the second small line stands, beside a maker's line that is read
              **({'where': note['where'].strip()} if note['kind'] == SECOND_LINE_NOT_READ and text(note.get('where')) else {}),
              # the other bird that the older name was also used for, where the note of a name tied in two steps has one
              **({'another': note['another'].strip()} if note['kind'] == NAME_TIE_OLDER and text(note.get('another')) else {}),
              # whose line of the print could not be read, beside a line that was read: the credit says so, and names no page
              **({'craft': note['craft']} if note['kind'] == MAKER_LINE_UNREAD and 'craft' in note else {}),
              # that the plate letters a year of its own which two readings do not give alike: the credit says so, and gives no figure
              **({'lettered': True} if note['kind'] == YEAR_OF_THE_WORK and 'readings' in note else {}),
              # that the plate's ground rests on the year of the volume, the edition or the whole work: the credit says so
              **({'rests': True} if note['kind'] == YEAR_OF_THE_WORK and rests_on_the_year(record) else {}),
              # that the plate's ground rests on the year its page gives, where the part of the work was not read: the credit says so
              **({'rests': True} if note['kind'] == PART_OF_WORK_NOT_NAMED and rests_on_the_year(record) else {}),
              # what the record of the book says of cropped margins, in its own words: the credit gives them and says that the record does not say which plates
              **({'says': cropped_said(note)} if note['kind'] == VOLUME_MARGINS_CROPPED else {}),
              # what ties the name the file's own page gives: Wikispecies, or categories of Wikimedia Commons
              **({'by': page_name_source(note)} if note['kind'] == NAME_TIE_PAGE_NAME else {}),
              # the names the file's own page gives the plate, beside the hand-written name that another file's page ties
              **({'gives': [other.strip() for other in note['gives']]} if note['kind'] == NAME_TIE_OTHER_FILE else {}),
              # the print's line on a maker whom the credit does not name, and what its word says that one did
              **({'line': note['readings'][0].strip(), 'did': note['did']} if note['kind'] == MAKER_LETTERED_NOT_NAMED else {}),
              # the list's spelling of the lettered name, where the list has it with a last "i" against "ii"
              **({'listed': note['listed'].strip()} if note['kind'] == NAME_TIE_LIST and text(note.get('listed')) else {}),
              # the stated date of the notice of copyright that was seen and the region, as the fields of the record of the book give them
              **({'date': rights_fields_given(note)[0], 'region': rights_fields_given(note)[1]} if note['kind'] == RECORD_RIGHTS_FIELDS else {}),
              # the years of the book's author, as the creators' field of the book's record has them, and the last year of death the ground takes
              **({'years': author_beside_the_painter(record, note)[1], 'after': str(DIED_BY[record['ground']])} if note['kind'] == AUTHOR_NO_MAKER else {}),
              # the rows of the file's embedded data that the note quotes, each by its name and its value as the page shows them
              **({'rows': rows_given(note)} if note['kind'] == FILE_DATA_SOFTWARE else {}),
              # the words by which the file's own data name the program, where the note quotes the file itself (its page shows no table of them)
              **({'file': file_words(note)} if note['kind'] == FILE_DATA_SOFTWARE and of_the_file_itself(note) else {}),
              # what the words that were read of the print's two small lines say their makers did
              **({'did': unread_lines_did(note)} if note['kind'] == MAKER_BY_PAGE_LINES_UNREAD else {}),
              # what the small lines that were read with a letter in doubt say their makers did
              **({'did': lines_in_doubt_did(note)} if note['kind'] == MAKER_LINES_IN_DOUBT else {}),
              # the licence of the page's box and of the review, which is the record's, and the one the description names
              **({'stated': title([record['licence']['name'].strip(), record['licence']['version'].strip()]), 'described': note['described'].strip()}
                 if note['kind'] == LICENCE_VERSION_DESCRIBED else {}),
              # the two years of the span that the page's date field gives, and the one whose year of death the credit shows
              **({'from': span_of(note)[0], 'to': span_of(note)[1], 'who': note['who'].strip()} if note['kind'] == YEAR_IN_A_SPAN else {}),
              # the second name of the catalogue's list, and the other species that the page of the scan names for the print
              **({'first': note['first'].strip(), 'other': note['other'].strip()} if note['kind'] == NAME_TIE_CATALOGUE else {}),
              # the name of the species, which the print letters alone, on the card of a race
              **({'name': species_of(record)} if note['kind'] == RACE_NOT_TOLD else {}),
              # the older name of the species that the print letters (the kind's form of 14 December 2026)
              **({'older': note['older']} if note['kind'] == RACE_NOT_TOLD and 'older' in note else {}),
              # where the card is a species and the plate letters a race after its name: the name as the plate letters it
              **({'name': note['name'].strip(), 'lettered': RACE_LETTERED} if note['kind'] == RACE_NOT_TOLD and note.get('lettered') == RACE_LETTERED else {}),
              # the other bird that the same structured data names under the lettered name, where the note has one
              **({'another': note['another'].strip()} if note['kind'] == NAME_TIE_INFERRED and text(note.get('another')) else {}),
              # the earlier name that the plate's own book gives the bird, which the list of names has for the card's bird
              **({'earlier': note['earlier'].strip()} if note['kind'] == NAME_TIE_BOOK_LIST else {}),
              # the list's spelling of that earlier name, where the book spells its second word with one letter more or less
              **({'listed': note['listed'].strip()} if note['kind'] == NAME_TIE_BOOK_LIST and text(note.get('listed')) else {}),
              # what the line's word says the lettered one did, and that the print was coloured where quoted words say so
              **({'did': note['did'], **({'coloured': True} if coloured_said(note) else {})} if note['kind'] == DRAWER_NOT_LETTERED else {}),
              # the name the print letters for its maker, and what the line's word says that one did
              **({'name': note['name'].strip(), 'did': note['did']} if note['kind'] == MAKER_YEARS_BY_NAME and note.get('by') != BY_SIGNATURE else {}),
              # where the picture is signed: the signature as both readings vouch for it, and the book's name for the author of its plates
              **({'name': note['name'].strip(), 'by': BY_SIGNATURE, 'called': note['called'].strip()}
                 if note['kind'] == MAKER_YEARS_BY_NAME and note.get('by') == BY_SIGNATURE else {}),
              # the source that the page of the other file gives, where that page names the maker
              **({'source': next(quote['words'].strip() for quote in note_quotes(note) if 'in' in quote and quote.get('field') == SOURCE_FIELD)}
                 if note['kind'] == MAKER_FROM_OTHER_FILE else {}),
              # the pieces of a title that both readings give letter for letter, and the source the other file's page gives
              # (the pieces go into the credit as one text, with " … " between them, where the letters stand that were not read for certain)
              **({'pieces': ' … '.join(piece.strip() for piece in note['pieces']),
                  'source': next(quote['words'].strip() for quote in note_quotes(note) if quote.get('field') == SOURCE_FIELD)}
                 if note['kind'] == NAME_TIE_PIECES else {}),
              # the name of the second book whose species word is the card's, beside the lettered name that this book ties
              **({'older': note['older'].strip()} if note['kind'] == NAME_TIE_OTHER_BOOK else {}),
              # that the letters both readers are sure of in the print's line fit none of the names the credit gives
              **({'fitsNone': True} if note['kind'] == MAKER_UNSURE and 'letters' in note else {}),
              # how many figures the sheet's legend numbers, beside the number of the one the picture shows
              **({'figures': str(len(note['readings'][0]))} if note['kind'] == ONE_FIGURE_OF_SEVERAL else {}),
              # and, in that kind's second form, what the plate's legend calls the picture's figure, as it is lettered
              **({'legend': note['legend'].strip()} if note['kind'] == ONE_FIGURE_OF_SEVERAL and 'legend' in note else {}),
              # what the page calls the one its author field names, in the page's own words, beside that name
              **({'called': note['called'].strip()} if note['kind'] == AUTHOR_NOT_CREDITED else {}),
              # what the choice of the figure rests on: the order of the print's two lines, or the words of the file's own page;
              # and that it is the plate's own book that says that the plate figures a male and a female
              **({'by': note['by']} if note['kind'] == WHICH_FIGURE or (note['kind'] == SEX_NOT_TOLD and 'by' in note) else {}),
              # how many birds the sheet shows and of how many kinds, where the choice rests on the order of the names and of the figures
              **({'birds': str(len(note['places'][0])), 'kinds': str(sum(len(line) for line in note['readings'][0]))}
                 if note['kind'] == WHICH_FIGURE and note.get('by') == FIGURE_BY_NAMES else {}),
              # the title the plate letters beside the name of a tie that rests on a category, as it is spelled
              **({'title': note['title'].strip()} if note['kind'] == NAME_TIE_CATEGORY and text(note.get('title')) else {}),
              # the title the sheet letters for the other bird, which was left out of the picture
              **({'other': note['other'].strip()} if note['kind'] == OTHER_KIND_LEFT_OUT and text(note.get('other')) else {}),
              # that the book thanks an assistant beside the lettered maker, whom the note does not name
              **({'assistant': True} if note['kind'] == MAKER_OR_DIRECTION and note.get('assistant') is True else {}),
              # the name of the book's list that gives the card's species word under another genus, as the text of the scan has it
              **({'under': note['under'].strip()} if note['kind'] == NAME_TIE_BOOK and text(note.get('under')) else {}),
              # the card's English name, where the plate's own book ties the lettered name by it (the kind's third form)
              **({'english': note['english'].strip()} if note['kind'] == NAME_TIE_BOOK and text(note.get('english')) else {}),
              # that the tie goes through the index of the plate's own book, whose printed line was read once (the kind's fourth form)
              **({'index': True} if note['kind'] == NAME_TIE_BOOK and isinstance(note.get('index'), dict) and 'under' not in note and 'english' not in note else {}),
              # the name the plate's own book gives the bird, and the other page's spelling of it where the two differ by a last "i"
              # (a plate that letters no name of a bird gives its number in the place of a lettered name)
              **({**({'number': note['number'].strip()} if 'number' in note else {}),
                  'book': note['book'].strip(), **({'older': note['older'].strip()} if text(note.get('older')) else {})}
                 if note['kind'] == NAME_TIE_BOOK_OTHER_FILE else {})}
             for note in notes_of(record)]
    # (answered on 16 December 2026) A note on a file's data that quotes the file itself quotes no row of a table,
    # so its credit has the words of the file's own data and no rows.
    notes = [{name: value for name, value in entry.items() if name != 'rows' or 'file' not in entry} for entry in notes]
    return notes or None


def account_on_years_read(record):
    """Whether the page speaks as the holder of the file, names that holder only as the account, and the plate
    itself stands on a ground that rests on years that were read (answered on 10 December 2026).

    Such a page need not state the public domain: what it states of rights is the licence, which the record holds
    beside the ground and the credit names. A ground that rests on the source's own word still asks for that word."""
    licence = record.get('licence')
    return (isinstance(licence, dict) and licence.get('holder') in HOLDERS and licence.get('of') is None
            and record.get('ground') in GROUNDS and record.get('ground') not in NEED_THE_SOURCES_WORD + (CC0,))


def confirmed_on_years_read(record):
    """Whether the page states the licence in its licence box, the review of the upload confirms it, and the plate
    itself stands on a ground that rests on years that were read (answered on 14 December 2026).

    Such a page need not state the public domain: what it states of rights is the licence, which the record holds
    beside the ground and the credit names. What the form asks for is held by confirmed_problems()."""
    licence = record.get('licence')
    return (isinstance(licence, dict) and licence.get('confirmed') in CONFIRMED and licence.get('holder') is None
            and licence.get('of') is None
            and record.get('ground') in GROUNDS and record.get('ground') not in NEED_THE_SOURCES_WORD + (CC0,))


def record_problems(key, record, cards, picture, held=False, scene=None):
    """Everything that keeps this plate out, as sentences that name the field. `picture` is the file's bytes or None.

    A plate that is held back is checked like any other, but for its picture, which must not be there, and
    for the licence its page states, which may be why it is held."""
    found = []
    if not re.fullmatch(r'[1-9]\d*', key):
        found.append('the key is not a card id')
    elif cards.get(key) != (record.get('bird'), record.get('scientific')):
        found.append(f'"bird" and "scientific": card {key} is {cards.get(key)} in the card data and '
                     f'{(record.get("bird"), record.get("scientific"))} in the record; the ids have moved')
    for name, what in (('artist', 'who made the plate'), ('date', 'when')):
        if not text(record.get(name)):
            found.append(f'"{name}": {what}')
    if 'work' in record and not text(record['work']):
        found.append('"work": empty; leave the field out where the work is not known')

    source, scan = record.get('source') or {}, record.get('scan') or {}
    if not text(source.get('name')):
        found.append('"source.name": what the source is called')
    if not ADDRESS.fullmatch(text(source.get('page'))):
        found.append('"source.page": the address of the source\'s page')
    if not ADDRESS.fullmatch(text(scan.get('page'))):
        found.append('"scan.page": the address of the scan\'s page')
    elif source.get('name') == COMMONS:
        if not COMMONS_PAGE.fullmatch(scan['page']):
            found.append('"scan.page": not a file page of Wikimedia Commons')
        if not COMMONS_ORIGINAL.fullmatch(text(scan.get('original'))):
            found.append('"scan.original": the address of the file on Wikimedia Commons')
    elif source.get('name') == ARCHIVE:
        if not ARCHIVE_ITEM.fullmatch(text(source.get('page'))):
            found.append('"source.page": not the page of a book at the Internet Archive (https://archive.org/details/<item>)')
        elif not re.fullmatch(re.escape(source['page']) + r'/page/n\d+/mode/1up', scan['page']):
            found.append('"scan.page": not a leaf of the book in "source.page"')
        if not text(scan.get('by')):
            found.append('"scan.by": the library the record names as the contributor of the scan')

    says = record.get('pageSays') or {}
    statement = text(says.get('licence'))
    if 'rights' in says:
        # The source's record states no rights at all, or nothing about rights but a copyright notice of
        # long ago. The plate then stands on the years that were read.
        if says['rights'] not in RIGHTS or statement:
            found.append('"pageSays.rights": "none" where the source\'s record states no rights, "notice" where all it says of '
                         'rights is a copyright notice, and then no "pageSays.licence"')
        elif not from_a_book(record):
            found.append('"pageSays.rights": for the record of a book; a page of Wikimedia Commons states the plate\'s rights in "pageSays.licence"')
        elif record.get('ground') in NEED_THE_SOURCES_WORD:
            found.append(f'"pageSays.rights": the source states no rights, and the ground {record.get("ground")} rests on what the source says')
    elif statement == KNOWS_OF_NO_ISSUE and from_a_book(record) and record.get('ground') in GROUNDS:
        # The record of the book says that the library knows of no copyright issue. No ground rests on that.
        if record['ground'] in NEED_THE_SOURCES_WORD:
            found.append(f'"pageSays.licence": "{KNOWS_OF_NO_ISSUE}" is not the source\'s own statement that the plate is in the '
                         f'public domain, and no ground rests on it: the ground {record["ground"]} rests on what the source says')
    elif (not PUBLIC_DOMAIN.search(statement) and record.get('ground') != CC0
          and (record.get('ground') is not None or record.get('licence') is None)
          and not account_on_years_read(record) and not confirmed_on_years_read(record)
          # ONE more case (answered on 15 December 2026): the page of a file says of rights only that no copyright
          # restrictions are known, the record stands on a publication in the United States before 1929, and its note
          # for that holds: the year and the place are quoted from the record of the volume (published_on_a_notice()).
          and not published_on_a_notice(record)):
        found.append('"pageSays.licence": the source\'s own statement that the plate is in the public domain '
                     '(or "pageSays.rights": "none" where its record states no rights at all, "notice" where it holds a '
                     'copyright notice and nothing else about rights)')
    found += notice_problems(record)
    found += also_on_rights_problems(record)
    found += ground_problems(record)
    found += licence_problems(record, held)
    found += fetched_problems(record)
    found += read_problems(record)
    found += name_problems(record)
    found += printed_name_problems(record)
    found += turned_problems(record)
    found += changed_problems(record)
    found += embedded_problems(record)
    found += shows_problems(record)
    found += notes_problems(record)
    found += maker_problems(record)

    also = record.get('also')
    if also is not None and not (isinstance(also, list) and also and all(text(name) for name in also)):
        found.append('"also": a list of scientific names')
    cut = record.get('cut')
    if cut is not None and not (isinstance(cut, dict) and cut and all(name in CUT and CUT[name](value) for name, value in cut.items())):
        found.append(f'"cut": the settings the picture was cut with ({", ".join(CUT)}); leave the field out for a cut without any')
    found += scene_problems(record, scene)

    found += edit_problems(key, record)
    # The pack's file of an edited plate is the edited picture; "picture" stays what the cutter makes.
    edit = record.get('edit')
    pinned = (edit.get('picture') if isinstance(edit, dict) else None) or record.get('picture') or {}
    if held:
        if not (isinstance(pinned.get('bytes'), int) and SHA256.fullmatch(text(pinned.get('sha256')))):
            found.append('"picture": the size and SHA-256 of the picture as it was cut')
    elif picture is None:
        found.append(f'the picture {key}.webp is not there')
    elif webp_size(picture) != CARD_SIZE:
        found.append(f'the picture is {webp_size(picture)}, not a WebP with transparency of {CARD_SIZE}: it is not cut to the card')
    elif [len(picture), hashlib.sha256(picture).hexdigest()] != [pinned.get('bytes'), pinned.get('sha256')]:
        found.append('"edit.picture": the size and SHA-256 are not those of the picture file: the pack\'s file of an edited plate is its edited picture'
                     if edit is not None else
                     '"picture": the size and SHA-256 are not those of the picture file (a picture that was edited after the cut needs its "edit")')
    return found


def page_size(cw, ch, most=1):
    """The cutter's rule: the size of the larger picture for a bird of cw by ch pixels in the scan."""
    s = min(PAGE_BOX[0] / cw, PAGE_BOX[1] / ch, most)
    return [max(1, round(cw * s)), max(1, round(ch * s))]


def large_problems(key, record, larger, held=False):
    """What is wrong with the plate's larger picture, as sentences that name the field. `larger` is the file's bytes or None."""
    entry = record.get('large')
    if entry is None:
        return [f'{LARGE}/{key}.webp: a larger picture, and the record has no "large" that pins it'] if larger is not None else []
    pair = lambda value: isinstance(value, list) and len(value) == 2 and all(isinstance(n, int) and n > 0 for n in value)
    if not (isinstance(entry, dict) and pair(entry.get('size')) and pair(entry.get('scan'))
            and isinstance(entry.get('bytes'), int) and SHA256.fullmatch(text(entry.get('sha256')))):
        return ['"large": the size of the larger picture, its bytes and its SHA-256, and the size of the bird in the scan ("scan")']
    found = []
    size, scan, most = entry['size'], entry['scan'], 1
    upscaled = entry.get('upscaled')
    if upscaled is not None:
        small = upscaled.get('small') if isinstance(upscaled, dict) else None
        if not (isinstance(upscaled, dict) and all(text(upscaled.get(name)) for name in ('by', 'tag', 'weights'))
                and SHA256.fullmatch(text(upscaled.get('sha256'))) and upscaled.get('factor') in FACTORS
                and isinstance(small, dict) and all(isinstance(small.get(name), (int, float)) for name in SMALL_AGAIN)):
            return ['"large.upscaled": the upscaler ("by"), its release ("tag"), the weight file ("weights") and its SHA-256, the '
                    f'factor ({" or ".join(map(str, FACTORS))}) and what the picture is from its cut when made small again ("small": mean and worst)']
        most = upscaled['factor']
        # The credit of a picture under a licence says what this site changed, in fixed words, and the
        # list of credits says that nothing in such a picture was drawn. An enlarged picture holds
        # pixels that are no pixel of the source, so such a plate has none.
        if record.get('licence') is not None:
            found.append('"large.upscaled": the picture is under a licence that asks for credit. Its credit says what this site '
                         'changed, and that nothing in it was drawn; an enlarged picture holds pixels that are no pixel of its '
                         'source: such a plate is not enlarged by an upscaler')
        past = [f'{name} {small[name]} (at most {SMALL_AGAIN[name]})' for name in SMALL_AGAIN if small[name] > SMALL_AGAIN[name]]
        if past:
            found.append(f'"large.upscaled.small": made small again the enlarged picture is too far from its cut: {", ".join(past)}')
    if size[0] > most * scan[0] or size[1] > most * scan[1]:
        found.append(f'"large.size": {size[0]} by {size[1]} is more than ' + ('the scan has' if most == 1 else f'{most} times what the scan has')
                     + f' for the bird ({scan[0]} by {scan[1]}): a larger picture is ' + ('never enlarged' if most == 1 else f'enlarged {most} times at most'))
    elif size != page_size(*scan, most):
        found.append(f'"large.size": {size[0]} by {size[1]} is not what the rule gives for a bird of {scan[0]} by {scan[1]} in the scan, '
                     f'which is {" by ".join(map(str, page_size(*scan, most)))} (fitted into {PAGE_BOX[0]} by {PAGE_BOX[1]})')
    # What the card shows of a plate that was edited after the cut is the edit's picture, and its larger
    # picture is that edit at the page's size, made by the edit's tool from the scan's own pixels. This
    # script holds its bytes and its size like any other's; an upscaler has no part in it.
    if record.get('edit') is not None and upscaled is not None:
        found.append('"large.upscaled": the plate was edited after the cut ("edit"): its larger picture is made by '
                     'scripts/plates/style/plate_style.py from the scan\'s own pixels, and is not enlarged by an upscaler')
    if held:
        return found
    if larger is None:
        found.append(f'the larger picture {LARGE}/{key}.webp is not there')
    elif picture_size(larger) != tuple(size):
        found.append(f'the larger picture is {picture_size(larger)}, not a WebP of {tuple(size)}')
    elif [len(larger), hashlib.sha256(larger).hexdigest()] != [entry['bytes'], entry['sha256']]:
        found.append('"large": the bytes and the SHA-256 are not those of the larger picture file')
    return found


def credit(record):
    """The plate's entry in plates.json: what the site shows."""
    evidence, ground = record.get('evidence') or {}, record.get('ground')
    entry = {
        'artist': record['artist'],
        'work': record.get('work'),
        'year': record['date'],
        'source': record['source']['name'],
        'scan': record['scan'].get('cite') or record['scan'].get('by'),
        'page': record['scan']['page'],
        'ground': ground,
        # On the ground 'made-by-1849', which of the two the sheet is, a drawing or a painting: the line about the ground says it.
        'made': evidence.get('made') if ground == MADE_BY_1849 else None,
        # For the artist ground and for 'died-by-1955', who died last of those who drew the plate
        # (last_counted()), which the line about the ground names with the year; beside a ground that
        # rests on a year alone, the painter who is known to have died less than 100 years ago.
        'last': evidence.get('last') if ground in DIED_BY else (evidence.get('painter') or {}).get('who'),
        'died': evidence.get('died') if ground in DIED_BY else (evidence.get('painter') or {}).get('died'),
        # The source's record of the book states no rights, or nothing but a copyright notice of the
        # year in "noticeYear": the credit says which.
        'rights': (record.get('pageSays') or {}).get('rights'),
        'noticeYear': ((record.get('pageSays') or {}).get('copyrightNotice') or {}).get('year'),
        'licence': licence_credit(record),
        'also': record.get('also'),
        # A name the plate's book gives the bird that was first given to another bird: the credit says so.
        'nameOfAnother': record.get('nameOfAnother'),
        # The name the plate itself prints for its bird, where that is an older name or a race's: the credit says it.
        'printedName': record.get('printedName'),
        # What the plate shows of its bird where the sheet letters no word for it: the credit has a sentence for it.
        'shows': shows_credit(record),
        # What is not known of the plate, or is so of it and has to be said: the credit has a sentence for each kind.
        'notes': notes_credit(record),
        # What the cutter left out of the plate for this site: the credit says that it was edited.
        'scene': record.get('scene'),
        # What this site did to the picture after it was cut, in the words the credit shows.
        'edited': edited_words(record['edit']['ops']) if record.get('edit') else None,
        # Whether the plate has a larger picture for a card's page, and whether an upscaler enlarged
        # it, which the credit then says.
        'large': ('upscaled' if 'upscaled' in record['large'] else 'scan') if record.get('large') else None,
    }
    return {name: value for name, value in entry.items() if value is not None}


def licence_credit(record):
    """What the site shows of a plate's licence: its name with its version, the address of its text, whom it
    asks to be named, whose work it is of where that is a person's own picture, the title and the copyright
    notice where the page gives them, and for a ShareAlike licence the licence this site's picture, changed as
    it is, is offered under, with the address of that text."""
    licence = record.get('licence')
    if licence is None:
        return None
    name, version = licence['name'].strip(), licence['version'].strip()
    entry = {'name': name, 'version': version, 'url': licence['url'].strip(), 'author': licence['author'].strip()}
    if licence.get('of') == 'picture':
        entry['of'] = 'picture'
    for field in ('title', 'notice'):
        if field in licence:
            entry[field] = licence[field].strip()
    offered = offered_under(name, version)
    if offered:
        entry['offered'] = {'name': offered[0], 'version': offered[1], 'url': ALLOWED_LICENCES[offered]['url']}
    return entry


# What this site changed in a picture, in fixed words. Every picture of the pack is cut to the card.
CUT_TO_THE_CARD = 'cut to the card'
SCENE_REMOVED = 'painted scene removed'


def changed_words(record):
    """Everything this site changed in the plate's picture, in the order it was done: the cut, a painted scene
    that the cut left out, and what the edit after the cut did."""
    return ([CUT_TO_THE_CARD] + ([SCENE_REMOVED] if record.get('scene') else [])
            + (edited_words(record['edit']['ops']) if record.get('edit') else []))


def share_alike_rows(records):
    """Every picture file of the pack that is offered under a ShareAlike licence, a row each: the pack's file
    of the plate (the card's picture, which for an edited plate is the edited one) and its larger picture."""
    rows = []
    for key, record in records.items():
        licence = licence_credit(record)
        if not licence or 'offered' not in licence:
            continue
        offered = licence['offered']
        for file in [f'{key}.webp'] + ([f'{LARGE}/{key}.webp'] if record.get('large') else []):
            rows.append([file, key, record['bird'], licence['author'], licence.get('title', ''), record['scan']['page'],
                         f"{licence['name']} {licence['version']}", licence['url'],
                         f"{offered['name']} {offered['version']}", offered['url'], ', '.join(changed_words(record))])
    return rows


def share_alike_text(records):
    """The list of those files, as the import writes it beside the pictures: what it is, then a line a file."""
    rows = share_alike_rows(records)
    plates = len({row[1] for row in rows})
    lines = [
        'Pictures of this folder that are offered under a Creative Commons ShareAlike licence',
        '',
        'Each file listed below was made by Wingsearch from a picture that its author offers under a',
        'Creative Commons Attribution-ShareAlike licence. It was cut to the card, and changed further',
        'where its line says so; nothing in it was drawn, filled, repainted, recoloured or mirrored.',
        'Wingsearch offers each of these files, as it is here, under the licence that its line names',
        'as "offered under", with the credit in its line. No other picture of this folder is offered',
        'under such a licence, and nothing else of the site or of its repository changes licence with',
        'these files.',
        '',
        'Written by scripts/plates/import-plates.py from scripts/plates/records.json; do not edit by hand.',
        'A line a file, its fields separated by tabs:',
        'file | card | bird | author | title | source | licence of the source | its text | offered under | its text | changed',
        '',
        (f'{len(rows)} files of {plates} plate' + ('s' if plates != 1 else '') + ':') if rows
        else 'No picture of this folder is under such a licence today.',
    ]
    lines += ['\t'.join(re.sub(r'\s+', ' ', str(field)).strip() for field in row) for row in rows]
    return '\n'.join(lines) + '\n'


def one_per_line(mapping):
    rows = [f' {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}' for key, value in mapping.items()]
    return '{\n' + ',\n'.join(rows) + '\n }'


def manifest_text(records):
    return ('{\n "about": "Credits of the historical plates in assets/cards/birds-plates, by card id. \\"scan\\" is the '
            'institution that made the scan, where the scan\'s page names one. \\"scene\\" is what the cutter left out of a plate '
            'for this site besides the paper around it. \\"nameOfAnother\\" is a name that the plate\'s book gives the bird '
            'and that was first given to another bird. \\"licence\\" is the licence that '
            'the page of the scan or of the picture states and that asks for credit, with whom it asks to be named, '
            'the title and the copyright notice where the page gives them, \\"of\\": \\"picture\\" where it is the licence of a '
            'person\'s own picture and not of a scan, and for a ShareAlike licence the licence this site\'s picture is offered '
            'under (\\"offered\\"); the picture was cut to the '
            'card, so it is an adapted one. \\"edited\\" is what this site did to a picture after it was cut, in the '
            'words the credit shows; nothing in such a picture was drawn or recoloured. '
            'Written by scripts/plates/import-plates.py from scripts/plates/records.json; do not edit by hand.",\n'
            f' "plates": {one_per_line({key: credit(record) for key, record in records.items()})}\n}}\n')


def summary(record):
    evidence, ground, licence = record.get('evidence') or {}, record.get('ground'), licence_credit(record)
    under = f"{licence['name']} {licence['version']}, credit to {licence['author']}, adapted" if licence else ''
    if licence and 'offered' in licence:
        under += f", offered under {licence['offered']['name']} {licence['offered']['version']}"
    if ground is None:
        return f'{under} | edited: ' + ', '.join(edited_words(record['edit']['ops'])) if record.get('edit') else under
    if ground == CC0:
        rests = f"cc0: {evidence['maker']} gave up all rights"
    elif ground == 'artist':
        rests = f"artist: {evidence['last']} died in {evidence['died']} (names: {evidence['names']})"
    elif ground == DIED_BY_1955:
        others = ''.join(f"; {other['who']} ({other['what']}): {other['died']}" for other in evidence.get('others') or [])
        rests = (f"{DIED_BY_1955}: {evidence['last']} died in {evidence['died']} (names: {evidence['names']}), "
                 f"published in {record['date']}{others}")
    elif ground == MADE_BY_1849:
        rests = f"{MADE_BY_1849}: a {evidence['made']}, made in {record['date']} by the date field of its page"
    else:
        place = f", in the {evidence['publishedIn']}" if evidence.get('publishedIn') else ''
        painter = f"; {evidence['painter']['who']} died in {evidence['painter']['died']}" if evidence.get('painter') else ''
        says = record.get('pageSays') or {}
        rights = {'none': '; the source states no rights',
                  'notice': f"; the source's record notes a copyright of {(says.get('copyrightNotice') or {}).get('year')} and nothing else about rights"}.get(says.get('rights'), '')
        if says.get('licence') == KNOWS_OF_NO_ISSUE and from_a_book(record):
            rights = f'; the record of the book says "{KNOWS_OF_NO_ISSUE}", on which no ground rests'
        rests = f"{ground}: latest year {evidence['latest']}{place}{painter}{rights}"
    if record.get('nameOfAnother'):
        rests += f"; the name {record['nameOfAnother']} was first given to another bird"
    if record.get('printedName'):
        rests += f"; the plate names the bird {record['printedName']}"
    if record.get('edit'):
        rests += ' | edited: ' + ', '.join(edited_words(record['edit']['ops']))
    return f'{rests} | {under}' if under else rests


def scenes_brought_in(decisions):
    """The rows of "scenes" in decisions.json that bring a plate in, by card id."""
    rows = (decisions.get('scenes') or {}).get('plates') or []
    return {str(row.get('card')): row for row in rows if isinstance(row, dict) and row.get('state') == 'in'}


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--check', action='store_true', help='write nothing; fail if plates.json would change')
    parser.add_argument('--list', action='store_true', help='print the credits and write nothing')
    parser.add_argument('--records', type=Path, default=RECORDS, help='the record file (default: records.json here)')
    parser.add_argument('--decisions', type=Path, default=DECISIONS,
                        help='the file whose "held" lists the plates that are held back (default: decisions.json here)')
    parser.add_argument('--pictures', type=Path,
                        help='a folder that holds <id>.webp, and large/<id>.webp for a larger picture; what is not there is looked for in the pack')
    parser.add_argument('--out', type=Path, help='write plates.json and the pictures under this folder, not into src/assets')
    args = parser.parse_args()

    everything = json.loads(args.records.read_text())['plates']
    decisions = json.loads(args.decisions.read_text())
    held = {key: entry for key, entry in (decisions.get('held') or {}).items() if isinstance(entry, dict)}
    scenes = scenes_brought_in(decisions)
    records = {key: record for key, record in everything.items() if key not in held}
    target = args.out or ASSETS
    pack = target / PACK
    cards = card_names()

    problems, data, larger = [], {}, {}
    for key, entry in held.items():
        if key not in everything:
            problems.append(f'{key}: held back in {args.decisions.name}, and there is no such record')
        elif not text(entry.get('why')):
            problems.append(f'{key} {everything[key].get("bird", "")}: held back without a reason ("why" in {args.decisions.name})')
    for key, record in everything.items():
        paths = [folder / f'{key}.webp' for folder in (args.pictures, pack) if folder]
        path = next((path for path in paths if path.exists()), None)
        if key not in held:
            data[key] = path.read_bytes() if path else None
        paths = [folder / LARGE / f'{key}.webp' for folder in (args.pictures, pack) if folder]
        path = next((path for path in paths if path.exists()), None)
        if key not in held:
            larger[key] = path.read_bytes() if path else None
        problems += [f"{key} {record.get('bird', '')}: {problem}"
                     for problem in record_problems(key, record, cards, data.get(key), held=key in held, scene=scenes.get(key))
                     + large_problems(key, record, larger.get(key), held=key in held)]
    problems += [f'{key} {row.get("bird", "")}: "scenes" in {args.decisions.name} brings the plate in, and there is no such record'
                 for key, row in scenes.items() if key not in everything]
    by_scan = {}
    for key, record in everything.items():
        by_scan.setdefault((record.get('scan') or {}).get('page'), []).append(key)
    problems += [f'{", ".join(keys)}: one scan is used for more than one bird ({page})'
                 for page, keys in by_scan.items() if page and len(keys) > 1]
    writing = not (args.list or args.check)
    if pack.is_dir():
        for path in sorted(pack.glob('*')) + sorted((pack / LARGE).glob('*')):
            name = str(path.relative_to(pack))
            if (path == pack / LARGE and path.is_dir()) or name == SHARE_ALIKE_LIST:
                continue
            if path.stem in held and path.suffix == '.webp':
                # In a run that writes, the picture of a plate that is held back is taken out below.
                if not writing:
                    problems.append(f'{name}: the picture of a plate that is held back is in the pack. '
                                    f'Run scripts/plates/import-plates.py, which takes it out.')
            elif path.stem not in records or path.suffix != '.webp':
                problems.append(f'{name}: a picture in the pack that has no record')
            # A larger picture whose plate has a record that does not pin it is found with the record, above.
    if problems:
        sys.exit('\n'.join(problems) + f'\n{len(problems)} problem(s); nothing written.')

    manifest, share_alike = manifest_text(records), share_alike_text(records)
    if args.list:
        for key, record in records.items():
            line = ' · '.join(filter(None, (record['artist'], record.get('work'), record['date'])))
            scan = record['scan'].get('cite') or record['scan'].get('by')
            source = f"{scan}, via {record['source']['name']}" if scan else record['source']['name']
            left_out = f" | painted scene {record['scene']}" if record.get('scene') else ''
            print(f"{key} {record['bird']} | {line} | {source} | {summary(record)}{left_out}")
        for key, entry in held.items():
            print(f"{key} {everything[key]['bird']} | held back: {entry['why']}")
    elif args.check:
        written = target / MANIFEST
        if not written.exists() or written.read_text().replace('\r\n', '\n') != manifest:
            sys.exit(f'{written} is not what the records give. Run scripts/plates/import-plates.py.')
        listed = pack / SHARE_ALIKE_LIST
        if not listed.exists() or listed.read_text().replace('\r\n', '\n') != share_alike:
            sys.exit(f'{listed} is not the list of the picture files that are offered under a ShareAlike licence, as the '
                     f'records give it. Run scripts/plates/import-plates.py.')
    else:
        pack.mkdir(parents=True, exist_ok=True)
        for key in records:
            (pack / f'{key}.webp').write_bytes(data[key])
            if larger[key] is not None:
                (pack / LARGE).mkdir(exist_ok=True)
                (pack / LARGE / f'{key}.webp').write_bytes(larger[key])
        for key in held:
            for path, what in ((pack / f'{key}.webp', 'its picture'), (pack / LARGE / f'{key}.webp', 'its larger picture')):
                if path.exists():
                    path.unlink()
                    print(f"{key} {everything[key]['bird']}: held back, {what} is taken out of the pack", file=sys.stderr)
        (target / MANIFEST).parent.mkdir(parents=True, exist_ok=True)
        (target / MANIFEST).write_text(manifest)
        (pack / SHARE_ALIKE_LIST).write_text(share_alike)
        if not args.out:
            subprocess.run([str(REPO / 'scripts/images/index-extra-assets.sh')], check=True)

    grounds = [record.get('ground') for record in records.values()]
    licences = [title(list(key)) for record in records.values() if record.get('licence') for key in ALLOWED_LICENCES
                if [record['licence']['name'].strip(), record['licence']['version'].strip()] == list(key)]
    print(f"{len(records)} plates pass: " + ', '.join(f'{grounds.count(ground)} {ground}' for ground in GROUNDS)
          + f"; {len(licences)} under a licence that asks for credit"
          + ''.join(f', {licences.count(name)} {name}' for name in dict.fromkeys(licences))
          + f"; {len(share_alike_rows(records))} picture files offered under a ShareAlike licence"
          + f"; {sum(1 for record in records.values() if record.get('scene'))} with a painted scene left out"
          + f"; {sum(1 for record in records.values() if record.get('edit'))} edited"
          + f"; {sum(len(picture) for picture in data.values())} bytes of pictures; {len(held)} held back", file=sys.stderr)
    print(f"{sum(picture is not None for picture in larger.values())} larger pictures for a card's page, "
          + f"{sum(len(picture) for picture in larger.values() if picture is not None)} bytes, "
          + f"{sum('upscaled' in (record.get('large') or {}) for record in records.values())} of them enlarged by an upscaler", file=sys.stderr)


if __name__ == '__main__':
    main()
