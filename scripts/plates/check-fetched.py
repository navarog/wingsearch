#!/usr/bin/env python3
"""Holds the records to the files they were read from.

    scripts/plates/check-fetched.py <folder>

<folder> is wherever the fetched files are kept: every file under it is looked at, and a file is
known by its SHA-256, not by its name. The files themselves are not in the repository. What is in
it is scripts/plates/fetched.tsv, one row for every file that was fetched: its address, the time
of the request, its size and its SHA-256.

    --records <file>  --decisions <file>  --table <file>    other files than the three beside
                                                            this script (the tests use these)

For every row this script finds the file with that size and hash. For every plate's record it then
looks up each thing the record says it read ("read" in records.json): the words have to be in the
text of the page the entry names, which is the plate's own file page unless the entry gives the
address of another fetched page under "in". The same goes for the words of the hand review
(decisions.json): the years of death under "artists" and the reason of a plate under "held", where
that reason rests on the page's words.

It reads those three files and the folder, asks no server for anything, and writes nothing. It ends
with an error when a file is missing or a quoted word is not on its page.

The text of a page is what a reader sees and the words of its tooltips (the "title" of a link:
Wikimedia Commons puts a person's life dates there). A file that is plain text, as the text of a
scan is, is read as it stands. Words are compared with every space taken out, because a page
breaks its lines where it likes.

A plate from a book at the Internet Archive rests on the book's record there, which is not a page
of words but a list of fields. A quote that names a "field" is held to that field of the record: the
words are one of its values, whole. What the record says about rights is held to it the same way:
the statement under "pageSays.licence" is the value of the field the record names, and a copyright
notice under "pageSays.copyrightNotice" is a value of the field it names. Then the other way
round: every field of the fetched record whose name or whose value speaks of rights (copyright, a
licence, the public domain) has to be one of those two quotes. So a record that says the source
states no rights ("pageSays.rights": "none") is refused if the fetched record says anything about
rights anywhere, and one that quotes a notice is refused if the record says more than that notice.
A record of a book can speak of rights beside its statement: in a remark of the scanning, or in fields
that say what the statement rests on. A plate's record quotes those under "pageSays.alsoOnRights",
each with its field: the words are a value of that field, whole; or, where the record says that the
field's first words are left out, the end of one of its values; and a field that holds the account
name of a person or an address is named there alone, without words: a field of the check's typed
list (ACCOUNT_FIELDS), or one whose value holds an at-sign, and no other. Each entry is held to the
fetched record, and a field that an entry quotes or names counts as quoted.
The first form of this check read the names of the fields and not their values, and passed
"Copyright 1855 by John Cassin", which stands in a description. A quote with an address under "in"
is looked for in that file, which for such a book is the text of a scan (a title page, the heading
of a plate's text).

A file of Wikimedia Commons can be uploaded again under the same name, and its file page lists
every version in its file history, each with the uploader's words for it. A record says how many
versions the page lists where there are more than one ("pageSays.versions"), and this script counts
them on the fetched page: a record that says nothing of a second version, or another number than
the page's, is refused. What a newer version changed is for a reader to judge from the entry's
words. A plate whose current version is not the scan as it was made is shown only where its record
quotes what the page says was changed ("pageSays.changed": the words, and where they stand), and
this script finds the words in that place of the fetched page: in the file history's entry for the
current version, which is the newest row of the list, or in the page's field "Other versions". A
plate that is held back for such a file has those words in its line under "held", where they are
found on the page as before. The count is here because nothing else made anyone read the history: a
record was written for the pack that said nothing of versions while its page listed two, the
current one with the words "higher resolution, color, brightness".

The page of a file shows a table of the file's embedded data. A record can quote rows of it
("pageSays.embedded", each by its name with its value): a row that names a holder of a copyright
holds no plate back, and the import then asks for a ground that rests on the plate itself. This
script finds each quoted row in the table of the fetched page. And it reads the table the other
way: a row of it that speaks of a copyright has to be a row the record quotes, unless the plate is
held back, so that the import's rule cannot be passed by leaving such a row out of the record.
A note can quote a row of that table too (a quote with the field "embedded data" and the row's
name under "row": a year that the page gives with the day and the hour of the file's own data):
this script finds the row in the table of the fetched page, by its name and its value, and not
merely its words somewhere on the page. The row "Keywords" holds a list, and a note quotes one
keyword of it: this script finds that keyword as one whole item of the row's list. A record with the note for a file whose embedded data name
a program while its page says nothing of a change ("file-data-software") is held to that page: its
file history lists one version, it has no field "Other versions" (or, answered on 17 December
2026, a field that lists files taken out of the picture, which the note then quotes whole: the
field of the fetched page is, whole, the quoted words), and the comment of the version
that the note quotes (the field "file history") stands in the file history's one entry. Where such
a note quotes the file itself, with the address of the record's scan (answered on 16 December
2026: a page that shows no table of the file's embedded data), this script finds the quoted words
in the fetched file, in plain letters or two bytes a letter, and holds the fetched page to showing
no such table.

A page can state a licence in the words of the one who holds the copyright: "I, the copyright holder
of this work, hereby publish it under the following license". Whom such a licence asks to be named is
then for the page's author field to say, or it is the account that put the file there, and the import
holds a record to that where the record quotes those words ("read.licence"). The import reads no
page, so this script does: a record with a licence whose fetched page has those words has to quote
them. A record without a licence is not asked: such a plate rests on a ground, or is held back.

The artist field of a file page of Wikimedia Commons names a person who has a page of their own
there in a box of that person's, with the life dates. A record says how it accounts for the names
of that field ("evidence.names"), and the import takes its word, because it reads no page. So this
script counts the boxes: a record that says the field names one artist ("one") is refused where
the field has a box for more than one person, and one that says every name is linked to life dates
("linked") where the field has more boxes than the record has people ("pageSays.people"). Two
records came into the pack as "one" whose field names a second person, the one who put the plate on
stone and the one who engraved it; nothing had counted. A name the field gives in plain words has
no box and is not counted: that is still for whoever writes the record.

A record can hold notes on what is not known of its plate ("notes", answered on 12 December 2026).
The words a note quotes from a fetched page ("quotes") are looked up like the words under "read":
on the plate's own page, in the field of a book's record that the quote names, or in the fetched
page whose address the quote gives under "in". A note that says the scan ends before the figure
does ("scan-cuts-figure") gives a measure, the size of the scan and the box of the figure in it,
and the import holds the box to touching the edge the note names. The import reads no file, so
this script reads the size of the fetched scan from the file's own header: the edge the box
touches is then an edge of the scan as it was fetched, and not of a size somebody typed.

A note can say how a name is tied, where the plate letters another name than the card's (answered
on 12 December 2026). Its quotes are looked up like every note's: on the page Wikispecies has for the
card's bird, on the file's own page, or in a text of the plate's own book. One kind says that only
a category of the file's page ties the plate to the card's bird ("name-tie-category"), and for that
kind words that stand somewhere on the page are not enough: each quoted category has to be one of
the categories the fetched page is filed under, whole, as the list at the page's foot names them.
A note that says that one other page ties the name the file's own page gives ("name-tie-page-name",
answered on 14 December 2026) quotes categories in the same way, of the file's own page and of the
pages of categories it goes by, and each is held to the list at the foot of the page it is quoted from.
A note on a maker whom the print letters and the credit does not name ("maker-lettered-not-named",
answered on 14 December 2026) says that no fetched page names that one: the plate's own fetched page
is read for the name, and a page that has it is named.
A note on an older name of a print from a book that the page of another file ties
("name-tie-book-other-file", answered on 14 December 2026) quotes fields of that other page, and words
that stand somewhere on the page are not enough for it either: each quoted field has to be a row of
the table of information on the fetched page of that file, with the quoted words as its value. The
tie rests on which field holds which name, and that is the import's to hold, by the fields' names:
the book's name stands in a field whose name says that it gives an older name, and the card's
scientific name in another field that says no such thing.
Where such a note is for a leaf that letters only its number, it may quote ONE passage of the other
page's own text in the place of the two fields ("passage": true): the passage stands on the fetched
page of that file outside its categories and its lists of the pages that use the file.
The other kind of a file's own page says that the page's own words give the plate the card's
scientific name ("name-tie-page"), and for that kind the words the note quotes from a field of the
page have to stand on the fetched page outside its categories and outside its two lists of the
pages that use the file: a name that the page has only as a category it is filed under, or as the
title of a page that shows the file, is no word of the page's own, whatever field the record
types for it.
A note on what the page says of the one its author field names, where the credit names nobody
("author-not-credited", answered on 15 December 2026), quotes that field of the plate's own page:
on a file page of Wikimedia Commons each such quote has to stand in the author field of the fetched
page, which holds the name and the box about the one it names, and words that stand elsewhere on
the page are not enough.

A note on a name that a printed catalogue's list of names ties, against the page of the scan
("name-tie-catalogue", answered on 14 December 2026), says that the catalogue has its names in one
list: the text of the catalogue's scan is read for the note's two headings, the heading of the list
and the heading that follows it, and every word the note quotes from the catalogue has to stand
between the two. The note also says what the page of the scan names for the print, so that page is
read for it: a field "New Latin name" of the fetched page that holds another name than the card's
scientific name, and a category of it that begins with the scientific name of another species
before a bracket ("Ardea minor (illustrations)"), each have to be quoted by the note; and a category
that the note quotes is a category the fetched page is filed under, whole. A category that names
another species without a bracket is not told from other categories, and is for whoever writes the
record.

A note on a maker whom the drawing's own signature names where the page names nobody
("maker-by-signature", answered on 14 December 2026) quotes the page of one person, and says that it
is the page of the one the credit names: the fetched page of that person is read for the name of the
credit that has the signature's word, and a page that does not have it is named.

A page can name an account or a collection through which its version of the picture came, beside the
artist (decided on 20 December 2026). The words under which a page does so are typed once, below
(POSTER_WORDS), each as a page prints it. Where the text of a record's own page holds one of them, the
record names the holder the scan comes from ("scan.by") or carries the note that says, in the record
alone, that the page names a poster whom the credit does not name ("poster-not-named"), and a record
with neither is named here with the words its page holds. Such a note on a page that holds none of
the words, and such a note beside a holder, are named as well; the words a note quotes are looked up
on its page like every quote. A plate that is held back is read and asked nothing. What this cannot
see is a page that names a holder in words which are not on the list.

Words that a record quotes from the plate itself ("on": "plate": the line that names who drew it,
the name under the bird) are printed in the picture and in no text. This script counts them and
does not read them; they are for a reader with the picture at hand.
"""
import argparse
import gzip
import hashlib
import html
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
COLUMNS = ['card_id', 'what', 'address', 'log_time_utc', 'bytes', 'sha256']


ARCHIVE_RECORD = 'https://archive.org/metadata/'
COMMONS_FILE = 'https://commons.wikimedia.org/wiki/File:'
# A field of a book's record that says something about rights: by its name, or by what it holds.
ABOUT_RIGHTS = re.compile(r'copyright|rights|licen[cs]e|public domain|\(c\)|©', re.I)
# The words in which the holder of a copyright licenses their own work, as a page of Wikimedia Commons
# has them, without their spaces (as squash() leaves a page's words) and in small letters.
THE_HOLDER_SPEAKS = 'i,thecopyrightholderofthiswork'
# The words in which a print says who did what, as the import has them (LETTERED_CRAFT): what is left of a maker's
# line without them is the maker's name.
MAKER_WORDS = ('del', 'delt', 'delin', 'delineavit', 'pinx', 'pinxt', 'pinxit', 'lith', 'lithog', 'sc', 'sculp', 'sculps',
               'sculpsit', 'fec', 'fecit', 'dir', 'direx', 'direxit', 'imp', 'impr', 'exc', 'excud', 'ad', 'nat', 'viv',
               'et', 'and', 'in', 'lap', 'lapidem', 'on', 'stone', 'by', 'from', 'nature')
# The words under which a file's page names an account or a collection through which this version of the picture
# came (decided on 20 December 2026), each as a page prints it, up to the name. They are typed here once, and whatever
# else needs them reads them from this line. Beside each: on how many of the 615 pages of records that the survey of
# 20 December 2026 read it stands, and how many of those records name a holder ("scan.by").
#   'posted to Flickr by'                 51 pages, 51 with a holder: the sentence of the review of an upload from Flickr
#   'Version on Flickr'                    2 pages,  0 with a holder: inside the Author field, before the name of an account
#   'Flickr user ID'                      50 pages, 50 with a holder: a line of the page's structured data, 48 of them
#                                         beside the review's sentence and 2 without it
#   'All following user names refer to'    3 pages,  0 with a holder: the head of the upload log of a file that was
#                                         moved to Wikimedia Commons from another wiki, which names that wiki (the
#                                         log is of the versions that stood there: an earlier one than today's file
#                                         where the file was uploaded again since)
# 58 pages hold one of the four, and 53 of their records named a holder when the words were typed: no phrase is typed
# that asked anything of a record which names its holder. Of the five other records, four carry the note since then
# and one names a holder, by another field of its page. What a page says of who moved a file to Wikimedia Commons, in
# a bot's sentence, in a hidden category or in its file history, is not on the list: that names the account that put
# the file where it is, which every page of a file has.
POSTER_WORDS = ('posted to Flickr by', 'Version on Flickr', 'Flickr user ID', 'All following user names refer to')
# The field of a file's page in which each of those phrases stands, in the phrases' order: the review of an upload
# from Flickr, the Author field, the page's structured data, and the upload log of another wiki. A note of the record
# alone names the field of its phrase by these words and by no others (the import holds that), so that nothing
# else, the name of an account least of all, can be typed in that place. This script finds a quote by its words, as
# it finds every quote, and does not read in which field of the page they stand.
POSTER_FIELDS = ('Flickr review', 'Author', 'Structured data', 'Original upload log')
# The kind of the note that says, in the record alone, that a page names a poster whom the credit does not name, as
# the import has it.
POSTER_NOT_NAMED = 'poster-not-named'


def page_words(raw):
    """The words of a page: its text without the markup, then the words of its tooltips."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    page = raw.decode('utf-8', 'replace')
    if not page.lstrip().startswith('<'):
        # Plain text, as the Internet Archive serves the text of a scan: it has no markup to take
        # out, and a "<" and a later ">" that the machine read into it are letters of it.
        return page
    page = re.sub(r'(?is)<(script|style)\b.*?</\1\s*>', ' ', page)
    tooltips = re.findall(r'(?is)\stitle="([^"]*)"', page)
    return html.unescape(re.sub(r'(?s)<[^>]*>', ' ', page) + ' ' + ' '.join(tooltips))


def categories(raw):
    """The categories a file page of Wikimedia Commons is filed under, as the list at the page's foot names them.
    The hidden ones, which are the site's own housekeeping, are in another list and are left out."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    block = re.search(r'(?s)<div id="mw-normal-catlinks"[^>]*>(.*?)</div>', raw.decode('utf-8', 'replace'))
    if not block:
        return []
    # A category is named by the words of its link: the link's title says the same for a category that has a page,
    # and adds "(page does not exist)" for one that has none, which is no part of the category's name.
    links = re.findall(r'(?s)<a\b[^>]*\btitle="Category:[^"]*"[^>]*>(.*?)</a>', block.group(1))
    return [html.unescape(re.sub(r'<[^>]+>', '', shown)).strip() for shown in links]


def own_words(raw):
    """A file page of Wikimedia Commons without what the site lists about the file: the links to categories (the lists
    at the page's foot and every other link to a category, each with its words and its tooltip) and the two lists of
    the pages that use the file, on Wikimedia Commons and on other wikis. What is left are the page's own words."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    page = re.sub(r'(?is)<a\b[^>]*\btitle="Category:[^"]*"[^>]*>.*?</a>', ' ', raw.decode('utf-8', 'replace'))
    page = re.sub(r'(?is)<div id=[\'"]mw-imagepage-section-(?:linkstoimage|globalusage)[\'"].*?</div>', ' ', page)
    return page.encode('utf-8')


def versions(raw):
    """How many versions the file history of a file page of Wikimedia Commons lists, or None without the list."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    history = re.search(r'(?is)<table\b[^>]*\bclass="[^"]*\bfilehistory\b[^"]*"[^>]*>(.*?)</table\s*>', raw.decode('utf-8', 'replace'))
    # A row of the list is a version; the row of headings has no cell of its own.
    return len(re.findall(r'(?is)<tr\b[^>]*>\s*<td\b', history.group(1))) if history else None


def artists(raw):
    """Whom the artist field of a file page of Wikimedia Commons names in a box of their own, or None without the field."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    page = raw.decode('utf-8', 'replace')
    # The field's own cell follows the cell that names it ("Artist", "Author"), and ends where the next
    # field of the page is named. The page writes the id with the underscore as a character reference.
    label = re.search(r'(?is)<td\b[^>]*\bid="fileinfotpl(?:_|&#95;)aut"[^>]*>', page)
    if not label:
        return None
    field = page[label.end():]
    following = re.search(r'(?is)<td\b[^>]*\bclass="[^"]*\bfileinfo-paramfield\b', field)
    field = field[:following.start()] if following else field
    # A box begins with the person's name, in an element with the id "creator".
    boxes = re.findall(r'(?is)<span\b[^>]*\bid="creator"[^>]*>(.*?)</span\s*>', field)
    return [' '.join(html.unescape(re.sub(r'(?s)<[^>]*>', ' ', box)).split()) for box in boxes]


def history_entries(raw):
    """The rows of the file history of a file page of Wikimedia Commons as plain words, the newest first."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    history = re.search(r'(?is)<table\b[^>]*\bclass="[^"]*\bfilehistory\b[^"]*"[^>]*>(.*?)</table\s*>', raw.decode('utf-8', 'replace'))
    rows = re.findall(r'(?is)<tr\b[^>]*>\s*(<td\b.*?)</tr\s*>', history.group(1)) if history else []
    return [html.unescape(re.sub(r'(?s)<[^>]*>', ' ', row)) for row in rows]


def other_versions(raw):
    """The words of the field "Other versions" of a file page of Wikimedia Commons, or None without the field."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    page = raw.decode('utf-8', 'replace')
    label = re.search(r'(?is)<td\b[^>]*\bid="fileinfotpl(?:_|&#95;)ver"[^>]*>.*?</td\s*>', page)
    if not label:
        return None
    # The field's own cell follows the cell that names it, and its row ends the field.
    field = page[label.end():]
    end = re.search(r'(?is)</tr\s*>', field)
    return html.unescape(re.sub(r'(?s)<[^>]*>', ' ', field[:end.start()] if end else field))


# The heading of an account in the text of a book's scan, as the check knows it: a line of its own in round brackets, in
# capitals ("(NEW-ZEALAND PIPIT.)").
HEADING_LINE = re.compile(r'\([^a-z()]*[A-Z][^a-z()]*\)')


def account_under(words, heading):
    """The account that a heading opens in the text of a book's scan: from the line that is the heading, which stands
    once and is a line of the form HEADING_LINE, up to the next line of that form. None where the text does not have
    the heading so."""
    lines = words.split('\n')
    at = [n for n, line in enumerate(lines) if squash(line) == squash(heading)]
    if len(at) != 1 or not HEADING_LINE.fullmatch(lines[at[0]].strip()):
        return None
    end = next((n for n in range(at[0] + 1, len(lines)) if HEADING_LINE.fullmatch(lines[n].strip())), len(lines))
    return '\n'.join(lines[at[0]:end])


def author_field(raw):
    """The words of the author field of a file page of Wikimedia Commons, whole: the name it gives and, where the page
    has one, the box about that one (what the page says they are, their dates), without its styles. None without the field."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    page = raw.decode('utf-8', 'replace')
    # The field's own cell follows the cell that names it ("Author", "Artist"). It ends where that cell is closed:
    # the box about the one it names is a table of its own inside the cell, so the cells are counted as they open and
    # close. Where the author's row is the last of the page's table, nothing after the table is the field's: not the
    # licence boxes, not the categories, not the page's foot.
    label = re.search(r'(?is)<td\b[^>]*\bid="fileinfotpl(?:_|&#95;)aut"[^>]*>', page)
    if not label:
        return None
    rest = page[label.end():]
    cells, opened, start, end = 0, False, None, None
    for tag in re.finditer(r'(?is)<td\b[^>]*>|</td\s*>', rest):
        if not opened:
            if tag.group(0).startswith('</'):
                opened = True      # the cell that names the field is closed; the next cell is the field's own
            continue
        if not tag.group(0).startswith('</'):
            cells += 1
            start = tag.end() if start is None else start
        elif start is not None:
            cells -= 1
            if cells == 0:
                end = tag.start()
                break
    if start is None:
        return None
    if end is None:
        # a cell that is never closed: the field ends where the next field is named or, at the latest, where a table ends
        stops = [found.start() for found in (re.search(r'(?is)<td\b[^>]*\bclass="[^"]*\bfileinfo-paramfield\b', rest[start:]),
                                             re.search(r'(?is)</table\s*>', rest[start:])) if found]
        if not stops:
            return None
        end = start + min(stops)
    field = re.sub(r'(?is)<(script|style)\b.*?</\1\s*>', ' ', rest[start:end])
    return html.unescape(re.sub(r'(?s)<[^>]*>', ' ', field))


def info_fields(raw):
    """The rows of the table of information on a file page of Wikimedia Commons that a template of the page names
    itself ("Old Latin name", "New Latin name"): the field's name and its value, each with single spaces."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    # The cell that names a field has the class "fileinfo-paramfield", and the field's own cell follows it in its row.
    rows = re.findall(r'(?is)<td\b[^>]*\bclass="[^"]*\bfileinfo-paramfield\b[^"]*"[^>]*>(.*?)</td\s*>\s*<td\b[^>]*>(.*?)</td\s*>\s*</tr\s*>',
                      raw.decode('utf-8', 'replace'))
    # A field's name is followed by a marker of the site's that is not shown ("InfoField").
    words = lambda cell: ' '.join(html.unescape(re.sub(r'(?s)<[^>]*>', ' ', re.sub(r'(?is)<div\b[^>]*display:\s*none[^>]*>.*?</div\s*>', ' ', cell))).split())
    return [(words(name), words(value)) for name, value in rows]


# A row of a file's embedded data that speaks of a copyright, as the import reads it (COPYRIGHT_ROW there): by its name or by its value.
COPYRIGHT_ROW = re.compile(r'copyright|\(c\)|©|rights reserved|usage terms', re.I)


# The field by which a note quotes a row of that table, as the import has it (EMBEDDED_FIELD there).
EMBEDDED_FIELD = 'embedded data'
# The note for a file whose embedded data name a program while its page says nothing of a change, and the field by
# which it quotes the comment of the file's one version, as the import has them (FILE_DATA_SOFTWARE, HISTORY_FIELD).
FILE_DATA_SOFTWARE = 'file-data-software'
HISTORY_FIELD = 'file history'
# The note for a file whose current version is by its own entry the first one put back, as the import has it
# (FILE_PUT_BACK there), and the words in which a row of the file history says that the picture itself was changed
# (PICTURE_CHANGED there). A sentence of the page says so in the words of the site's own box for a changed picture.
FILE_PUT_BACK = 'file-put-back'
PICTURE_CHANGED = re.compile(r'retouch|crop|colou?r|contrast|bright|lighten|darken|sharpen|levels|restor', re.I)
PAGE_SAYS_CHANGED = re.compile(r'retouch|digitally (?:altered|enhanced|manipulated|restored)|\bcropped\b|colou?r[- ]correct', re.I)
# The note that says what the record of a book says its statement of rights rests on, as the import has it
# (RECORD_RIGHTS_FIELDS there).
RECORD_RIGHTS_FIELDS = 'record-rights-fields'
# The row of that table that holds the keywords of the file's data, as the import has it (KEYWORD_ROWS there). Its
# cell is a list, and a note quotes one keyword of it.
KEYWORDS_ROW = 'Keywords'


def embedded_rows(raw):
    """The rows of the table of the file's embedded data on a file page of Wikimedia Commons: (name, value), each with single spaces."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    # The page writes the table's id with the underscore as a character reference.
    table = re.search(r'(?is)<table\b[^>]*\bid="mw(?:_|&#95;)metadata"[^>]*>(.*?)</table\s*>', raw.decode('utf-8', 'replace'))
    rows = re.findall(r'(?is)<tr\b[^>]*>\s*<th\b[^>]*>(.*?)</th\s*>\s*<td\b[^>]*>(.*?)</td\s*>\s*</tr\s*>', table.group(1)) if table else []
    words = lambda cell: ' '.join(html.unescape(re.sub(r'(?s)<[^>]*>', ' ', cell)).split())
    return [(words(name), words(value)) for name, value in rows]


def keywords(raw):
    """The keywords that the row "Keywords" of the table of the file's embedded data holds on a file page of Wikimedia
    Commons: the items of the list in its cell, or the cell's words where it holds no list; each with single spaces."""
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    table = re.search(r'(?is)<table\b[^>]*\bid="mw(?:_|&#95;)metadata"[^>]*>(.*?)</table\s*>', raw.decode('utf-8', 'replace'))
    rows = re.findall(r'(?is)<tr\b[^>]*>\s*<th\b[^>]*>(.*?)</th\s*>\s*<td\b[^>]*>(.*?)</td\s*>\s*</tr\s*>', table.group(1)) if table else []
    words = lambda cell: ' '.join(html.unescape(re.sub(r'(?s)<[^>]*>', ' ', cell)).split())
    found = []
    for name, value in rows:
        if words(name) == KEYWORDS_ROW:
            items = re.findall(r'(?is)<li\b[^>]*>(.*?)</li\s*>', value)
            found += [words(item) for item in items] if items else [words(value)]
    return [item for item in found if item]


def image_size(raw):
    """The size in pixels of a JPEG, a PNG, a GIF or a WebP, read from the file's own header: (width, height), or None."""
    if raw[:8] == b'\x89PNG\r\n\x1a\n' and raw[12:16] == b'IHDR':
        return (int.from_bytes(raw[16:20], 'big'), int.from_bytes(raw[20:24], 'big'))
    if raw[:6] in (b'GIF87a', b'GIF89a'):
        return (int.from_bytes(raw[6:8], 'little'), int.from_bytes(raw[8:10], 'little'))
    if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP':
        if raw[12:16] == b'VP8X':
            return (1 + int.from_bytes(raw[24:27], 'little'), 1 + int.from_bytes(raw[27:30], 'little'))
        if raw[12:16] == b'VP8 ' and raw[23:26] == b'\x9d\x01\x2a':
            return (int.from_bytes(raw[26:28], 'little') & 0x3fff, int.from_bytes(raw[28:30], 'little') & 0x3fff)
        if raw[12:16] == b'VP8L' and raw[20:21] == b'\x2f':
            bits = int.from_bytes(raw[21:25], 'little')
            return (1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff))
        return None
    if raw[:2] == b'\xff\xd8':
        # A JPEG is a row of segments; the one that begins a frame (SOF0 to SOF15, but for the three that are tables)
        # holds the height and the width.
        at = 2
        while at + 9 < len(raw):
            if raw[at] != 0xff:
                return None
            marker = raw[at + 1]
            if marker == 0xff:
                at += 1
                continue
            if 0xc0 <= marker <= 0xcf and marker not in (0xc4, 0xc8, 0xcc):
                return (int.from_bytes(raw[at + 7:at + 9], 'big'), int.from_bytes(raw[at + 5:at + 7], 'big'))
            if marker in (0xd8, 0x01) or 0xd0 <= marker <= 0xd7:
                at += 2
                continue
            at += 2 + int.from_bytes(raw[at + 2:at + 4], 'big')
    return None


# The note on a name that a printed catalogue's list of names ties, as the import has it (NAME_TIE_CATALOGUE), the
# field of the page of the scan that names a species for the print, and a category that names a species before a
# bracket.
NAME_TIE_CATALOGUE = 'name-tie-catalogue'
# The note on a name tied through a printed catalogue that enters the very plate, as the import has it
# (NAME_TIE_CATALOGUE_PLATE, answered on 17 December 2026).
NAME_TIE_CATALOGUE_PLATE = 'name-tie-catalogue-plate'
NEW_NAME_FIELD = 'New Latin name'
SPECIES_CATEGORY = re.compile(r'([A-Z][a-z]+ [a-z]+) \(')


# The note on a maker whom the drawing's own signature names where the page names nobody, as the import has it.
MAKER_BY_SIGNATURE = 'maker-by-signature'


def squash(words):
    """Words without spaces and without the marks that say which way text runs."""
    return re.sub(r'[\s\u200b\u200e\u200f\u2060\ufeff]+', '', words)


def rows(path=HERE / 'fetched.tsv'):
    lines = path.read_text().split('\n')
    if lines[0].split('\t') != COLUMNS:
        sys.exit(f'{path.name}: the first line is not {COLUMNS}')
    return [dict(zip(COLUMNS, line.split('\t'))) for line in lines[1:] if line]


def record_fields(raw):
    """The fields of a book's record at the Internet Archive, each as the list of its values."""
    fields = json.loads(raw).get('metadata') or {}
    return {name: [str(value) for value in (values if isinstance(values, list) else [values])] for name, values in fields.items()}


def quotes(records, decisions):
    """Every (who says it, address of the page, words, field) the records and the hand review quote.

    `field` is the field of a book's record the words are a value of, or None for words of a page's text."""
    for key, record in records.items():
        page = record['fetched']['page']['address']
        for name, entries in (record.get('read') or {}).items():
            for entry in entries:
                if 'on' in entry:
                    continue   # printed on the plate: see on_the_plates()
                of_record = page.startswith(ARCHIVE_RECORD) and 'in' not in entry
                yield f'{key} read.{name}', entry.get('in', page), entry['words'], entry.get('field', '') if of_record else None
        # The words a note quotes from a fetched page, looked up like the words under "read".
        for note in record.get('notes') or []:
            for entry in note.get('quotes') or [] if isinstance(note, dict) else []:
                if not isinstance(entry, dict) or 'on' in entry:
                    continue
                # Words of the file itself, which a note on a file's data quotes with the address of the record's scan
                # (answered on 16 December 2026), are no words of a page: they are looked for in the fetched file below.
                if note.get('kind') == FILE_DATA_SOFTWARE and 'in' in entry and entry['in'] == record['fetched']['rendition']['address']:
                    continue
                # A field that a note on what the record of a book says its statement of rights rests on quotes (answered on
                # 17 December 2026) is an entry of the record's place for such fields, "pageSays.alsoOnRights", by its name
                # and its words. The place is held to the fetched record below, where the words can be a field's value
                # less its first words: such a quote is held there. A quote that is no entry of the place is held here.
                if note.get('kind') == RECORD_RIGHTS_FIELDS and 'in' not in entry and any(
                        isinstance(also, dict) and (also.get('field'), also.get('words')) == (entry.get('field'), entry.get('words'))
                        for also in (record.get('pageSays') or {}).get('alsoOnRights') or []):
                    continue
                of_record = page.startswith(ARCHIVE_RECORD) and 'in' not in entry
                yield f'{key} notes ({note.get("kind")})', entry.get('in', page), entry.get('words', ''), entry.get('field', '') if of_record else None
        says = record.get('pageSays') or {}
        if page.startswith(ARCHIVE_RECORD) and 'licence' in says:
            yield f'{key} pageSays.licence', page, says['licence'], says.get('licenceField', '')
        if page.startswith(ARCHIVE_RECORD) and isinstance(says.get('copyrightNotice'), dict):
            yield f'{key} pageSays.copyrightNotice', page, says['copyrightNotice'].get('words', ''), says['copyrightNotice'].get('field', '')
    for field, entry in decisions.get('artists', {}).items():
        if isinstance(entry, dict):
            for person in entry.get('read', []):
                if 'in' in person:
                    yield f'decisions.json artists {field!r}', person['in'], person['words'], None
    for key, entry in decisions.get('held', {}).items():
        if isinstance(entry, dict) and 'words' in entry:
            yield f'decisions.json held {key}', records[key]['fetched']['page']['address'], entry['words'], None


def on_the_plates(records):
    return sum(1 for record in records.values() for entries in (record.get('read') or {}).values() for entry in entries if 'on' in entry)


# The fields of the record of a book at the Internet Archive that hold the account name of a person: a plate's record
# names such a field alone, without its words (answered on 17 December 2026). The list is typed, because a value of
# one word is no sign of an account: a status of the record is one word too ("IN_COPYRIGHT"), and is quoted.
ACCOUNT_FIELDS = ('copyright-evidence-operator',)


def about_rights(fields):
    """Every (field, value) of a book's record that speaks of rights, by the field's name or by the value's words."""
    return [(name, value) for name, values in fields.items() for value in values if ABOUT_RIGHTS.search(name) or ABOUT_RIGHTS.search(value)]


def also_on_rights(record):
    """The entries of "pageSays.alsoOnRights": what the plate's record quotes of the fields of the book's record that
    speak of rights beside its statement (a remark of the scanning, what the statement rests on)."""
    entries = (record.get('pageSays') or {}).get('alsoOnRights')
    return [entry for entry in entries if isinstance(entry, dict)] if isinstance(entries, list) else []


def accounts_for(entry, name, value):
    """Whether an entry of "pageSays.alsoOnRights" accounts for one value of a field of the fetched record: the field
    named alone, which is for a field that holds the account name of a person (ACCOUNT_FIELDS, by the field's name) or
    for a value that is an address (it holds an at-sign); the value quoted whole; or, where the entry says that the
    field's first words are left out, the words after them, from the beginning of a word on. A value of one word is
    not taken for an account: every other field is quoted."""
    if entry.get('field') != name:
        return False
    words = entry.get('words')
    if words is None:
        return name in ACCOUNT_FIELDS or chr(64) in value    # chr(64): the sign of an address
    if not isinstance(words, str):
        return False
    if entry.get('firstWordsLeftOut') is True:
        return value.endswith(' ' + words) and len(value) > len(words) + 1
    return value == words


def stated(record):
    """The (field, value) pairs a plate's record quotes as what the book's record says about rights."""
    says = record.get('pageSays') or {}
    notice = says.get('copyrightNotice') if isinstance(says.get('copyrightNotice'), dict) else {}
    return [pair for pair in ((says.get('licenceField'), says.get('licence')), (notice.get('field'), notice.get('words'))) if pair[1]]


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('folder', type=Path, help='the folder that holds the fetched files')
    parser.add_argument('--records', type=Path, default=HERE / 'records.json')
    parser.add_argument('--decisions', type=Path, default=HERE / 'decisions.json')
    parser.add_argument('--table', type=Path, default=HERE / 'fetched.tsv')
    args = parser.parse_args()
    if not args.folder.is_dir():
        sys.exit(f'{args.folder} is not a folder (the folder that holds the fetched files)')
    table = rows(args.table)
    records = json.loads(args.records.read_text())['plates']
    decisions = json.loads(args.decisions.read_text())

    # A file is hashed only if a row has its size.
    sizes = {int(row['bytes']) for row in table}
    found = {}
    for path in args.folder.rglob('*'):
        if path.is_file() and not path.is_symlink() and path.stat().st_size in sizes:
            found.setdefault(hashlib.sha256(path.read_bytes()).hexdigest(), path)

    problems = []
    by_address = {}
    for row in table:
        path = found.get(row['sha256'])
        if path is None:
            problems.append(f"{row['address']}: no file of {row['bytes']} bytes with SHA-256 {row['sha256']}")
        elif row['what'] != 'rendition':
            by_address[row['address']] = path

    # A note that says the scan ends before the figure does gives the scan's size, and the size is the fetched scan's.
    measured = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'scan-cuts-figure':
                continue
            path = found.get(((record.get('fetched') or {}).get('rendition') or {}).get('sha256'))
            if path is None:
                continue    # the missing file is named above
            measured += 1
            said, size = (note.get('measure') or {}).get('scan'), image_size(path.read_bytes())
            if size is None:
                problems.append(f'{key} notes (scan-cuts-figure): the size of the fetched scan could not be read from its header '
                                f'({record["fetched"]["rendition"]["address"]})')
            elif list(size) != said:
                problems.append(f'{key} notes (scan-cuts-figure): the fetched scan is {size[0]} by {size[1]} pixels and the note\'s measure says '
                                f'{said}: the edge the figure\'s box touches is an edge of the scan as it was fetched '
                                f'({record["fetched"]["rendition"]["address"]})')

    # A note that says that only a category of the file's page ties the plate to the card's bird quotes the category,
    # and each quoted category is one the fetched page is filed under, whole: not words that stand somewhere on it.
    # So is the category that a note on a name tied by a category and inferred data quotes ("name-tie-inferred",
    # answered on 14 December 2026) beside the words of the page's structured data, which are looked up as every quote is.
    filed = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') not in ('name-tie-category', 'name-tie-inferred'):
                continue
            path = found.get(((record.get('fetched') or {}).get('page') or {}).get('sha256'))
            if path is None:
                continue    # the missing file is named above
            under = categories(path.read_bytes())
            for entry in note.get('quotes') or []:
                if not isinstance(entry, dict) or (note['kind'] == 'name-tie-inferred' and entry.get('field') != 'category'):
                    continue
                filed += 1
                if entry.get('words') not in under:
                    problems.append(f'{key} notes ({note["kind"]}): {entry.get("words")!r} is no category the fetched page is filed under '
                                    f'({"; ".join(under) or "it names none"}): the note says that a category ties the plate to the card\'s bird, '
                                    f'and quotes the category as the page names it ({record["fetched"]["page"]["address"]})')

    # A note on a name that a printed catalogue's list of names ties ("name-tie-catalogue", answered on 14 December
    # 2026). Its catalogue's words stand in one list: between the heading the note gives and the heading that follows
    # it, in the text of the catalogue's scan. "next" is held to being that heading: where the list's heading is a
    # number, a full stop and a name of two words, no other heading of that form with the same first word stands
    # between the two (with a later heading typed as "next", names from under two headings would pass). And what the fetched page of the scan names for the print is quoted by
    # the note: its field "New Latin name" and a category that names a species before a bracket, where either is
    # another name than the card's scientific name; a category the note quotes is one the page is filed under.
    lists = named_by_pages = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != NAME_TIE_CATALOGUE:
                continue
            entries = [entry for entry in note.get('quotes') or [] if isinstance(entry, dict)]
            of_the_catalogue = [entry for entry in entries if 'archive.org/' in str(entry.get('in', ''))]
            for address in sorted({entry['in'] for entry in of_the_catalogue}):
                if address not in by_address:
                    continue    # named below: no page of fetched.tsv
                lists += 1
                book = squash(page_words(by_address[address].read_bytes()))
                heading, following = squash(str(note.get('heading', ''))), squash(str(note.get('next', '')))
                wanted = [squash(str(entry.get('words', ''))) for entry in of_the_catalogue if entry['in'] == address]
                starts = [at.start() for at in re.finditer(re.escape(heading), book)] if heading else []
                between = [book[start:book.find(following, start + len(heading))] for start in starts
                           if following and book.find(following, start + len(heading)) > 0]
                if not starts:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): the text of the catalogue\'s scan does not have the heading '
                                    f'{note.get("heading")!r} ({address})')
                elif not between:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): the text of the catalogue\'s scan does not have the heading '
                                    f'{note.get("next")!r} after the heading {note.get("heading")!r} ({address})')
                elif not any(all(words in part for words in wanted) for part in between):
                    part = max(between, key=lambda part: sum(words in part for words in wanted))
                    stray = next(entry.get('words') for entry in of_the_catalogue if entry['in'] == address and squash(str(entry.get('words', ''))) not in part)
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): {stray!r} does not stand between the heading {note.get("heading")!r} '
                                    f'and the heading {note.get("next")!r} in the text of the catalogue\'s scan: the note says that the '
                                    f'catalogue has its names in one list of names, and every quoted word of it stands in that list ({address})')
                numbered = re.match(r'\s*\d+\.\s*([^\W\d_]+)\s', str(note.get('heading', '')))
                if numbered and between:
                    form = re.compile(r'(\d+)\.(' + re.escape(numbered.group(1)) + r')([^\W\d_]+)\.')
                    held = [part for part in between if all(words in part for words in wanted)] or between
                    others = sorted({f'{other.group(1)}. {other.group(2)} {other.group(3)}.' for part in held for other in form.finditer(part[len(heading):])})
                    if others:
                        problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): between the heading {note.get("heading")!r} and the heading '
                                        f'{note.get("next")!r} the text of the catalogue\'s scan has another heading of the list\'s numbered form, '
                                        f'{", ".join(repr(other) for other in others)}: "next" is the heading that follows the list\'s own, so that every '
                                        f'quoted word of the catalogue stands in one list of names ({address})')
            path = found.get(((record.get('fetched') or {}).get('page') or {}).get('sha256'))
            address = record['fetched']['page']['address']
            if path is None or not address.startswith(COMMONS_FILE):
                continue    # the missing file is named above
            named_by_pages += 1
            raw = path.read_bytes()
            scientific = str(record.get('scientific', ''))
            own = [(entry.get('field'), squash(str(entry.get('words', '')))) for entry in entries if 'in' not in entry]
            under = categories(raw)
            for field, value in info_fields(raw):
                if field == NEW_NAME_FIELD and value and value != scientific and (field, squash(value)) not in own:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): the fetched page of the scan gives the print the {field} '
                                    f'{value!r}, another name than the card\'s ({scientific}), and the note does not quote it: what the '
                                    f'page of the scan names for the print is said in the note\'s sentence, and quoted with its field ({address})')
            for category in under:
                species = SPECIES_CATEGORY.match(category)
                if species and species.group(1) != scientific and ('category', squash(category)) not in own:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): the fetched page of the scan is filed under {category!r}, a '
                                    f'category of another species than the card\'s ({scientific}), and the note does not quote it: what '
                                    f'the page of the scan names for the print is quoted with its field, "category" ({address})')
            for entry in entries:
                if entry.get('field') == 'category' and 'in' not in entry and entry.get('words') not in under:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE}): {entry.get("words")!r} is no category the fetched page is filed '
                                    f'under ({"; ".join(under) or "it names none"}) ({address})')

    # A note on a name tied through a printed catalogue that enters the very plate ("name-tie-catalogue-plate", answered
    # on 17 December 2026) quotes the catalogue from under ONE heading: every word it quotes from the text of the
    # catalogue's scan (a text that is not of the plate's own book) stands there between the heading the note gives
    # and the heading that follows. And the picture of the leaf on which the list of plates was read twice ("list",
    # "in") is a row of the table: no script reads a picture, and the two readings are the note's.
    entered = 0
    for key, record in records.items():
        own_item = str((record.get('source') or {}).get('page') or '').rstrip('/').split('/')[-1]
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != NAME_TIE_CATALOGUE_PLATE:
                continue
            entries = [entry for entry in note.get('quotes') or [] if isinstance(entry, dict)]
            of_the_catalogue = [entry for entry in entries if 'archive.org/' in str(entry.get('in', '')) and f'/{own_item}/' not in str(entry.get('in', ''))]
            for address in sorted({entry['in'] for entry in of_the_catalogue}):
                if address not in by_address:
                    continue    # named below: no page of fetched.tsv
                entered += 1
                book = squash(page_words(by_address[address].read_bytes()))
                heading, following = squash(str(note.get('heading', ''))), squash(str(note.get('next', '')))
                said_next = note.get('next')
                if isinstance(said_next, list):
                    # the form for a second book and a printed catalogue (answered on 17 December 2026): each of the two
                    # texts has a heading of its own after the heading of the one species
                    said_next = next((str(entry.get('words', '')) for entry in said_next if isinstance(entry, dict) and entry.get('in') == address), '')
                    following = squash(said_next)
                wanted = [squash(str(entry.get('words', ''))) for entry in of_the_catalogue if entry['in'] == address]
                starts = [at.start() for at in re.finditer(re.escape(heading), book)] if heading else []
                between = [book[start:book.find(following, start + len(heading))] for start in starts
                           if following and book.find(following, start + len(heading)) > 0]
                if not starts:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE_PLATE}): the text of the catalogue\'s scan does not have the heading '
                                    f'{note.get("heading")!r} ({address})')
                elif not between:
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE_PLATE}): the text of the catalogue\'s scan does not have the heading '
                                    f'{said_next!r} after the heading {note.get("heading")!r} ({address})')
                elif not any(all(words in part for words in wanted) for part in between):
                    part = max(between, key=lambda part: sum(words in part for words in wanted))
                    stray = next(entry.get('words') for entry in of_the_catalogue if entry['in'] == address and squash(str(entry.get('words', ''))) not in part)
                    problems.append(f'{key} notes ({NAME_TIE_CATALOGUE_PLATE}): {stray!r} does not stand between the heading {note.get("heading")!r} '
                                    f'and the heading {said_next!r} in the text of the catalogue\'s scan: the note says that the catalogue '
                                    f'enters the plate under the heading of one species, and every quoted word of it stands under that heading ({address})')
            picture = note['list'].get('in') if isinstance(note.get('list'), dict) else None
            if picture and not any(row['address'] == picture for row in table):
                problems.append(f'{key} notes ({NAME_TIE_CATALOGUE_PLATE}): the picture of the leaf on which the list of plates was read is '
                                f'no row of fetched.tsv ({picture})')
    # A note on a name that the index of the plate's own book ties where the machine's text has a slip ("name-tie-book"
    # with "index", answered on 17 December 2026) reads the printed line once, on the picture of the index's leaf: that
    # picture is a row of the table. No script reads a picture, and the one reading is the note's.
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'name-tie-book' or not isinstance(note.get('index'), dict):
                continue
            picture = note['index'].get('in')
            if picture and not any(row['address'] == picture for row in table):
                problems.append(f'{key} notes (name-tie-book): the picture of the index\'s leaf, on which the printed line was read '
                                f'once, is no row of fetched.tsv ({picture})')
    # A note on a maker whom the drawing's own signature names where the page names nobody ("maker-by-signature",
    # answered on 14 December 2026) quotes the page of one person at Wikimedia Commons as the page of the one the
    # credit names: the fetched page has that name.
    persons = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != MAKER_BY_SIGNATURE:
                continue
            word = str(note.get('name', '')).lower()
            who = next((one.strip() for one in re.split(r', | and ', str(record.get('artist', ''))) if word and word in one.lower().split()), None)
            for address in sorted({entry['in'] for entry in note.get('quotes') or [] if isinstance(entry, dict) and 'in' in entry}):
                if address not in by_address or who is None:
                    continue    # named below (no page of fetched.tsv), or by the import (no name of the credit)
                persons += 1
                if squash(who) not in squash(page_words(by_address[address].read_bytes())):
                    problems.append(f'{key} notes ({MAKER_BY_SIGNATURE}): the fetched page of the person does not name {who}, whom the '
                                    f'credit names: the note says that it is the page of the one whose name the signature has ({address})')

    # A note that says that one other page ties the name the file's own page gives ("name-tie-page-name", answered on
    # 14 December 2026) quotes categories too: a category of the file's own page and, where the tie goes by pages of
    # categories, the category each such page is filed under. Each is a category the fetched page it is quoted from is
    # filed under, whole: the file's own page, or the page of a category, which lists its own categories at its foot.
    for key, record in records.items():
        for note in record.get('notes') or []:
            # (and the one category that a note on a name tied by the page of another file of the same leaf quotes from
            # that page, "name-tie-other-file-category", answered on 15 December 2026)
            if not isinstance(note, dict) or note.get('kind') not in ('name-tie-page-name', 'name-tie-other-file-category'):
                continue
            for entry in note.get('quotes') or []:
                if not isinstance(entry, dict) or entry.get('field') != 'category':
                    continue
                address = entry.get('in', record['fetched']['page']['address'])
                path = by_address.get(address)
                if path is None:
                    continue    # the missing file, or the page that is no row of the table, is named elsewhere
                filed += 1
                under = categories(path.read_bytes())
                if entry.get('words') not in under and note['kind'] == 'name-tie-other-file-category':
                    problems.append(f'{key} notes (name-tie-other-file-category): {entry.get("words")!r} is no category the fetched page is filed '
                                    f'under ({"; ".join(under) or "it names none"}): the note says that one category of the page of another file ties '
                                    f'the plate to the card\'s bird, and quotes the category as that page names it ({address})')
                elif entry.get('words') not in under:
                    problems.append(f'{key} notes (name-tie-page-name): {entry.get("words")!r} is no category the fetched page is filed under '
                                    f'({"; ".join(under) or "it names none"}): the note says that categories tie the name the file\'s page gives to '
                                    f'the card\'s bird, and quotes each category as its page names it ({address})')

    # A note that says that the file's own page gives the plate the card's scientific name quotes words of a field of
    # that page, and those words stand on the fetched page outside its categories and its lists of the pages that use
    # the file: a name that the page has only as a category is what the other kind of note is for, and the title of a
    # page that shows the file is no word of this page, whatever field the record types beside the words.
    own_quotes = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'name-tie-page':
                continue
            path = found.get(((record.get('fetched') or {}).get('page') or {}).get('sha256'))
            if path is None:
                continue    # the missing file is named above
            outside = squash(page_words(own_words(path.read_bytes())))
            for entry in note.get('quotes') or []:
                if not isinstance(entry, dict) or 'in' in entry or 'on' in entry or entry.get('field') == 'category':
                    continue
                own_quotes += 1
                if squash(str(entry.get('words', ''))) not in outside:
                    problems.append(f'{key} notes (name-tie-page): {entry.get("words")!r} stands on the fetched page only among its categories and the '
                                    f'titles of the pages that use the file, or not at all: the note says that the page\'s own words give the card\'s scientific name; where only a '
                                    f'category of the page gives it, the note is "name-tie-category" ({record["fetched"]["page"]["address"]})')

    # A note on an older name of a print from a book that the page of another file ties ("name-tie-book-other-file",
    # answered on 14 December 2026) quotes fields of that page: each is a row of the table of information on the fetched
    # page of the other file, and the quoted words are that field's value. Words that stand elsewhere on the page do not
    # say which name the page gives as the older one and which as today's.
    of_fields = of_passages = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'name-tie-book-other-file':
                continue
            for entry in note.get('quotes') or []:
                if isinstance(entry, dict) and 'in' in entry and entry.get('passage') is True and by_address.get(entry['in']) is not None:
                    # One passage of the other page's own text (the kind's second form, for a leaf that letters only its
                    # number): it stands among the page's own words, and not only in a category or in the title of a
                    # page that uses the file.
                    of_passages += 1
                    if squash(str(entry.get('words', ''))) not in squash(page_words(own_words(by_address[entry['in']].read_bytes()))):
                        problems.append(f'{key} notes (name-tie-book-other-file): the passage {entry.get("words")!r} does not stand among the own '
                                        f'words of the fetched page of the other file (its text outside its categories and its lists of the pages '
                                        f'that use the file): the note quotes one passage of that page as it stands ({entry["in"]})')
                    continue
                if not isinstance(entry, dict) or 'in' not in entry or 'field' not in entry:
                    continue
                path = by_address.get(entry['in'])
                if path is None:
                    continue    # the missing file, or the page that is no row of the table, is named elsewhere
                of_fields += 1
                values = [value for name, value in info_fields(path.read_bytes()) if name == entry['field']]
                if not values:
                    problems.append(f'{key} notes (name-tie-book-other-file): the table of information on the fetched page has no field '
                                    f'{entry["field"]!r}: the note quotes the fields in which the page of the other file gives the two names ({entry["in"]})')
                elif not any(squash(str(entry.get('words', ''))) == squash(value) for value in values):
                    problems.append(f'{key} notes (name-tie-book-other-file): the field {entry["field"]!r} of the fetched page holds '
                                    f'{"; ".join(values)!r} and not {entry.get("words")!r}: the note quotes each field of the other file\'s page as it stands ({entry["in"]})')

    # A note on a name that one category of the page of another file of the same leaf ties
    # ("name-tie-other-file-category", answered on 15 December 2026) quotes that page's Source, which says what the
    # file is a picture of: it is a row of the table of information on the fetched page, and the quoted words stand in
    # that field's value. The page's category is held above, with the other quoted categories.
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'name-tie-other-file-category':
                continue
            for entry in note.get('quotes') or []:
                if not isinstance(entry, dict) or 'in' not in entry or entry.get('field') in (None, 'category'):
                    continue
                path = by_address.get(entry['in'])
                if path is None:
                    continue    # the missing file, or the page that is no row of the table, is named elsewhere
                of_fields += 1
                values = [value for name, value in info_fields(path.read_bytes()) if name == entry['field']]
                if not values:
                    problems.append(f'{key} notes (name-tie-other-file-category): the table of information on the fetched page has no field '
                                    f'{entry["field"]!r}: the note quotes the field in which the page of the other file says what it is a picture of ({entry["in"]})')
                elif not any(squash(str(entry.get('words', ''))) in squash(value) for value in values):
                    problems.append(f'{key} notes (name-tie-other-file-category): the field {entry["field"]!r} of the fetched page holds '
                                    f'{"; ".join(values)!r}, in which {entry.get("words")!r} does not stand: the note quotes words of that field as they stand ({entry["in"]})')

    # A note on a maker whom the print letters and the credit does not name ("maker-lettered-not-named", answered on
    # 14 December 2026) says that no fetched page names that one. The plate's own fetched page is read for the name:
    # the words of the print's line that are none of its words for who did what. A page that has the name is named:
    # the credit then has a page to name that maker by, and the note is not so.
    unnamed = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'maker-lettered-not-named':
                continue
            path = found.get(((record.get('fetched') or {}).get('page') or {}).get('sha256'))
            readings = note.get('readings')
            if path is None or not (isinstance(readings, list) and readings and isinstance(readings[0], str)):
                continue    # the missing file is named above, and the note's form is the import's to hold
            unnamed += 1
            names = [word for word in re.findall(r'[^\W\d_]+', readings[0]) if len(word) > 2 and word.lower() not in MAKER_WORDS]
            on_the_page = page_words(path.read_bytes()).lower()
            said = [name for name in names if re.search(r'(?<![^\W\d_])' + re.escape(name.lower()) + r'(?![^\W\d_])', on_the_page)]
            if said:
                problems.append(f'{key} notes (maker-lettered-not-named): the fetched page names {" ".join(said)}, whom the note says no '
                                f'fetched page names: the print letters that maker ({readings[0]!r}) and the page names them, so the '
                                f'credit has a page to name them by ({record["fetched"]["page"]["address"]})')

    # A note on what the page says of the one its author field names, where the credit names nobody ("author-not-credited",
    # answered on 15 December 2026), quotes the author field of the plate's own page: the name it gives and the page's
    # words for what that one is. On a file page of Wikimedia Commons words that stand somewhere on the page are not
    # enough: each quote the note marks with that field stands in the author field of the fetched page, which holds
    # the name and the box about the one it names. (The field of a book's record is held below, like every such quote.)
    in_the_author_field = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'author-not-credited' or (record.get('source') or {}).get('name') != 'Wikimedia Commons':
                continue
            path = found.get(((record.get('fetched') or {}).get('page') or {}).get('sha256'))
            if path is None:
                continue    # the missing file is named above
            field = author_field(path.read_bytes())
            for entry in note.get('quotes') or []:
                if not isinstance(entry, dict) or 'in' in entry or not re.fullmatch(r'(?i)author|creator', str(entry.get('field', ''))):
                    continue
                in_the_author_field += 1
                if field is None:
                    problems.append(f'{key} notes (author-not-credited): the fetched page has no author field, and the note quotes '
                                    f'{entry.get("words")!r} from it ({record["fetched"]["page"]["address"]})')
                elif squash(entry.get('words', '')) not in squash(field):
                    problems.append(f'{key} notes (author-not-credited): {entry.get("words")!r} does not stand in the author field of the '
                                    f'fetched page: the note gives the name that field gives and what the page says that one is, as the '
                                    f'fetched page has them ({record["fetched"]["page"]["address"]})')

    # A name that the plate's own book ties through a name of its list under another genus ("name-tie-book" with "under",
    # answered on 15 December 2026) quotes the heading of the bird's account and lines of that account's list of names.
    # That the words stand somewhere in the text is not enough: each quoted line of the list stands in the account
    # that the heading opens, up to the next heading. A list quoted from another account ties nothing.
    in_the_account = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'name-tie-book' or 'under' not in note:
                continue
            entries = [entry for entry in note.get('quotes') or [] if isinstance(entry, dict)]
            heading = next((entry for entry in entries if entry.get('heading') is True), None)
            if heading is None or by_address.get(heading.get('in')) is None:
                continue    # the import names a note without its heading, and the missing file is named above
            account = account_under(page_words(by_address[heading['in']].read_bytes()), str(heading.get('words', '')))
            for entry in entries:
                if entry.get('list') is not True or entry.get('in') != heading['in']:
                    continue
                in_the_account += 1
                if account is None:
                    problems.append(f'{key} notes (name-tie-book): the text of the scan does not have {heading.get("words")!r} once as a line '
                                    f'of its own in round brackets and capitals, which is how the heading of an account is known '
                                    f'({heading["in"]})')
                elif squash(str(entry.get('words', ''))) not in squash(account):
                    problems.append(f'{key} notes (name-tie-book): {entry.get("words")!r} does not stand in the account that '
                                    f'{heading.get("words")!r} opens, up to the next such heading: a list of names quoted from another '
                                    f'account than the lettered bird\'s ties nothing ({heading["in"]})')

    # A note that says the sex of the bird by the entry of the book's own explanation of the plates ("sex-by-book-entry",
    # answered on 17 December 2026) ties the entry to the plate by the lettered name, not by the plate's number. So the
    # text it quotes holds that name once: where a second entry has the name, the name does not say which is the plate's.
    one_entry = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'sex-by-book-entry':
                continue
            entry = next((quote for quote in note.get('quotes') or [] if isinstance(quote, dict) and quote.get('entry') is True), None)
            if entry is None or by_address.get(entry.get('in')) is None:
                continue    # the import names a note without its entry, and the missing file is named above
            name = squash(str(note.get('name', ''))).lower()
            times = squash(page_words(by_address[entry['in']].read_bytes())).lower().count(name) if name else 0
            one_entry += 1
            if times != 1:
                problems.append(f'{key} notes (sex-by-book-entry): the text of the scan has {note.get("name")!r} {times} times, not once: '
                                f'the entry is taken for this plate\'s by the lettered name, which ties it only where the text has '
                                f'one entry with that name ({entry["in"]})')

    # A note on a plate tied to its card by the card's English name, whose own volume gives the bird of that name
    # another scientific name ("english-name-ties", answered on 17 December 2026), says that the card's scientific
    # name stands nowhere in the volume. So the text of the scan that it quotes does not hold that name.
    nowhere = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'english-name-ties':
                continue
            texts = sorted({quote.get('in') for quote in note.get('quotes') or [] if isinstance(quote, dict) and 'archive.org' in str(quote.get('in'))})
            scientific = squash(str(record.get('scientific', ''))).lower()
            for address in texts:
                if by_address.get(address) is None or not scientific:
                    continue    # the missing file is named above
                times = squash(page_words(by_address[address].read_bytes())).lower().count(scientific)
                nowhere += 1
                if times:
                    problems.append(f'{key} notes (english-name-ties): the text of the scan has {record.get("scientific")!r} {times} times: '
                                    f'the note says that the card\'s scientific name stands nowhere in the volume, and a volume '
                                    f'that has it ties the plate by its own words ({address})')

    # A note on a name tied by the page's one category of a bird and by the site's own species file
    # ("name-tie-species-file", answered on 17 December 2026) says that the card's scientific name stands nowhere on
    # the page of the plate. So the fetched page does not hold that name.
    nowhere_on_pages = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'name-tie-species-file':
                continue
            address = ((record.get('fetched') or {}).get('page') or {}).get('address')
            scientific = squash(str(record.get('scientific', ''))).lower()
            if by_address.get(address) is None or not scientific:
                continue    # the missing file is named above
            times = squash(page_words(by_address[address].read_bytes())).lower().count(scientific)
            nowhere_on_pages += 1
            if times:
                problems.append(f'{key} notes (name-tie-species-file): the fetched page has {record.get("scientific")!r} {times} times: '
                                f'the note says that the card\'s scientific name stands nowhere on the page of the plate, and a page '
                                f'that has it ties the plate by its own words ({address})')

    # A note on a print that letters the card's own English name, on a page that names no bird
    # ("english-name-lettered", answered on 19 December 2026), says that the page of the plate gives it no name of a
    # bird. So the fetched page of the plate holds neither name of the card, the scientific or the English one.
    named_by_no_page = 0
    for key, record in records.items():
        for note in record.get('notes') or []:
            if not isinstance(note, dict) or note.get('kind') != 'english-name-lettered':
                continue
            address = ((record.get('fetched') or {}).get('page') or {}).get('address')
            if by_address.get(address) is None:
                continue    # the missing file is named above
            words = squash(page_words(by_address[address].read_bytes())).lower()
            named_by_no_page += 1
            for name in (str(record.get('scientific', '')), str(record.get('bird', ''))):
                times = words.count(squash(name).lower()) if squash(name) else 0
                if times:
                    problems.append(f'{key} notes (english-name-lettered): the fetched page has {name!r} {times} times: the note says '
                                    f'that the page of the plate gives it no name of a bird, and a page that has a name of the card '
                                    f'ties the plate by its own words ({address})')

    words_of, fields_of, checked = {}, {}, 0
    for who, address, words, field in quotes(records, decisions):
        if address not in by_address:
            if not any(row['address'] == address and row['what'] != 'rendition' for row in table):
                problems.append(f'{who}: {address} is not a page of fetched.tsv')
            continue
        checked += 1
        if field is not None:
            if address not in fields_of:
                fields_of[address] = record_fields(by_address[address].read_bytes())
            if words not in fields_of[address].get(field, []):
                problems.append(f'{who}: the record has no {field!r} that is {words!r} ({address})')
            continue
        if address not in words_of:
            words_of[address] = squash(page_words(by_address[address].read_bytes()))
        if squash(words) not in words_of[address]:
            problems.append(f'{who}: the page does not say {words!r} ({address})')

    # What the record of a book says about rights, in the name of a field or in its words, is what the
    # plate's record quotes of it, all of it: nothing where the plate's record says the source states
    # no rights, the notice and nothing else where it quotes a notice, the statement where it quotes one.
    beside = 0
    for key, record in records.items():
        address = record['fetched']['page']['address']
        rights = (record.get('pageSays') or {}).get('rights')
        if not address.startswith(ARCHIVE_RECORD):
            if rights is not None:
                problems.append(f'{key} pageSays.rights: {rights!r} is for the record of a book at the Internet Archive')
            continue
        if address not in by_address:
            continue
        if address not in fields_of:
            fields_of[address] = record_fields(by_address[address].read_bytes())
        checked += 1
        quoted = stated(record)
        about, also = about_rights(fields_of[address]), also_on_rights(record)
        for name, value in about:
            if (name, value) not in quoted and not any(accounts_for(entry, name, value) for entry in also):
                problems.append(f'{key} pageSays: the record of the book speaks of rights in words the plate\'s record does not quote, '
                                f'under {name!r}: {value!r} ({address})')
        # What the plate's record quotes of the record's fields on rights beside its statement ("pageSays.alsoOnRights"):
        # each entry is held to the fetched record, as every quote is, and is of a field that speaks of rights.
        for entry in also:
            name, words = entry.get('field'), entry.get('words')
            values = fields_of[address].get(name)
            how = 'ends with' if entry.get('firstWordsLeftOut') is True else 'is'
            if values is None:
                problems.append(f'{key} pageSays.alsoOnRights: the record of the book has no field {name!r} ({address})')
            elif not any(accounts_for(entry, name, value) for value in values):
                problems.append(f'{key} pageSays.alsoOnRights: the record of the book has no {name!r} that {how} {words!r} ({address})' if words is not None else
                                f'{key} pageSays.alsoOnRights: {name!r} is named without its words, which is for a field that holds the account '
                                f'name of a person ({", ".join(map(repr, ACCOUNT_FIELDS))}) or whose value is an address; the record of the book has '
                                f'other words there, and they are quoted ({address})')
            elif not any(accounts_for(entry, about_name, value) for about_name, value in about):
                problems.append(f'{key} pageSays.alsoOnRights: {name!r} does not speak of rights, by its name or by its words: the place is for '
                                f'the fields of the record of the book that do ({address})')
            else:
                beside += 1

    # The file history of a file page of Wikimedia Commons lists as many versions as the record says:
    # one where it says nothing. So a file that was uploaded again cannot come into the pack unread.
    histories = quoted_changes = embedded_quoted = copyright_rows = note_rows = unchanged_pages = fields_quoted = 0
    held = decisions.get('held', {})
    for key, record in records.items():
        address = record['fetched']['page']['address']
        if not address.startswith(COMMONS_FILE) or address not in by_address:
            continue
        histories += 1
        said = (record.get('pageSays') or {}).get('versions', 1)
        listed = versions(by_address[address].read_bytes())
        if listed is None:
            problems.append(f'{key} pageSays.versions: the fetched page has no file history to count ({address})')
        elif listed != said:
            problems.append(f'{key} pageSays.versions: the file history of the fetched page lists {listed} version(s) and the record says '
                            f'{said if "versions" in (record.get("pageSays") or {}) else "nothing of a second one"}; '
                            f'a record gives the number where there is more than one, and whoever writes it reads what the entry of the '
                            f'current version says ({address})')
        # A record that says every version after the first is a bot's turn of the file quotes the words
        # of each such entry, the newest first ("pageSays.turned"): each row of the history but the
        # oldest ends with the words quoted for it, and the import holds the words to being a turn.
        turned = (record.get('pageSays') or {}).get('turned')
        if turned is not None and listed is not None:
            entries = history_entries(by_address[address].read_bytes())[:-1]
            if len(entries) != len(turned) or any(not squash(entry).endswith(squash(words)) for entry, words in zip(entries, turned)):
                problems.append(f'{key} pageSays.turned: the file history of the fetched page does not end each entry after the first '
                                f'with the words the record quotes for it, the newest first ({address})')

        # A record that says the file was changed after the scan was made quotes what the page says was
        # changed, and says where the page says it ("pageSays.changed"): the words stand in the file
        # history's entry for the current version, the newest row, or in the page's field "Other versions".
        changed = (record.get('pageSays') or {}).get('changed')
        if isinstance(changed, dict):
            words, where = squash(str(changed.get('words', ''))), changed.get('where')
            if where == 'file history':
                entries = history_entries(by_address[address].read_bytes())
                place = squash(entries[0]) if entries else None
            else:
                place = other_versions(by_address[address].read_bytes()) if where == 'Other versions' else None
                place = squash(place) if place is not None else None
            quoted_changes += 1
            if not words or place is None or words not in place:
                problems.append(f'{key} pageSays.changed: the fetched page does not say {changed.get("words")!r} in '
                                + ('the file history\'s entry for the current version' if where == 'file history' else
                                   'its field "Other versions"' if where == 'Other versions' else f'{where!r}, which is no place this reads')
                                + f' ({address})')
        # The rows of the file's embedded data that a record quotes are rows of the table on the fetched page.
        embedded = (record.get('pageSays') or {}).get('embedded')
        table_rows = embedded_rows(by_address[address].read_bytes())
        on_the_page = {(squash(name), squash(value)) for name, value in table_rows}
        in_the_record = {(squash(str(name)), squash(str(value))) for name, value in embedded.items()} if isinstance(embedded, dict) else set()
        if isinstance(embedded, dict):
            for name, value in embedded.items():
                embedded_quoted += 1
                if (squash(str(name)), squash(str(value))) not in on_the_page:
                    problems.append(f'{key} pageSays.embedded: the table of the file\'s embedded data on the fetched page has no row '
                                    f'{name!r} that says {value!r} ({address})')
        # A row of the table that a note quotes (the field "embedded data", the row's name under "row") is a row of
        # the table on the fetched page, by its name and its value. Of the row of keywords, whose cell is a list, a
        # note quotes one keyword: it is one whole item of that list.
        for note in record.get('notes') or []:
            for entry in (note.get('quotes') or []) if isinstance(note, dict) else []:
                if not isinstance(entry, dict) or entry.get('field') != EMBEDDED_FIELD or 'in' in entry:
                    continue
                note_rows += 1
                if squash(str(entry.get('row', ''))) == squash(KEYWORDS_ROW):
                    if squash(str(entry.get('words', ''))) not in {squash(item) for item in keywords(by_address[address].read_bytes())}:
                        problems.append(f'{key} notes ({note.get("kind")}): the row {KEYWORDS_ROW!r} of the table of the file\'s embedded '
                                        f'data on the fetched page has no keyword {entry.get("words")!r} ({address})')
                elif (squash(str(entry.get('row', ''))), squash(str(entry.get('words', '')))) not in on_the_page:
                    problems.append(f'{key} notes ({note.get("kind")}): the table of the file\'s embedded data on the fetched page has no row '
                                    f'{entry.get("row")!r} that says {entry.get("words")!r} ({address})')
        # A record with the note for a file whose embedded data name a program is of a page that says nothing of a
        # change: one version in its file history, no field "Other versions". What the note quotes of the file
        # history is the comment of that one version.
        software = next((note for note in record.get('notes') or [] if isinstance(note, dict) and note.get('kind') == FILE_DATA_SOFTWARE), None)
        if software is not None:
            unchanged_pages += 1
            raw = by_address[address].read_bytes()
            if versions(raw) != 1:
                problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the file history of the fetched page lists {versions(raw)} version(s): the note '
                                f'is for a file whose page lists one version and says nothing of a change ({address})')
            # (answered on 17 December 2026) One more form: the note quotes the page's field "Other versions", whole, where
            # that field lists files that were taken out of the picture and says nothing of a change to it. The field of
            # the fetched page is then, whole, the quoted words; a field that the note does not quote is refused as before.
            versions_field = other_versions(raw)
            taken_out = [str(entry.get('words', '')) for entry in software.get('quotes') or []
                         if isinstance(entry, dict) and entry.get('field') == 'Other versions' and 'in' not in entry]
            if versions_field is not None and not taken_out:
                problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the fetched page has a field "Other versions": the note is for a file whose '
                                f'page lists one version and says nothing of a change ({address})')
            elif versions_field is not None and squash(taken_out[0]) != squash(versions_field):
                problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the field "Other versions" of the fetched page is not, whole, the words '
                                f'the note quotes from it ({taken_out[0]!r}): the note quotes all that the field says ({address})')
            elif versions_field is None and taken_out:
                problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the fetched page has no field "Other versions", and the note quotes '
                                f'{taken_out[0]!r} from it ({address})')
            elif taken_out:
                fields_quoted += 1
            entries = history_entries(raw)
            for entry in software.get('quotes') or []:
                if isinstance(entry, dict) and entry.get('field') == HISTORY_FIELD and 'in' not in entry:
                    if not (entries and squash(str(entry.get('words', ''))) and squash(str(entry.get('words', ''))) in squash(entries[0])):
                        problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the fetched page does not say {entry.get("words")!r} in the file '
                                        f'history\'s entry for the file\'s one version ({address})')
            # (answered on 16 December 2026) The kind's second form quotes the file itself, with the address of the
            # record's scan: the words stand in the fetched file, in plain letters or two bytes a letter, which is how
            # a picture file's own block of data writes the name of a program; and the fetched page shows no table of
            # the file's embedded data, or the note would quote that table's rows.
            scan = record['fetched']['rendition']
            for entry in software.get('quotes') or []:
                if not (isinstance(entry, dict) and 'in' in entry and entry['in'] == scan['address']):
                    continue
                said, path = str(entry.get('words', '')), found.get(scan['sha256'])
                if table_rows:
                    problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the fetched page shows a table of the file\'s embedded data '
                                    f'({len(table_rows)} row(s)): the note quotes the file itself only where its page shows no such '
                                    f'table, and the rows of the table where it shows one ({address})')
                if path is not None and not (said and any(said.encode(coding) in path.read_bytes() for coding in ('utf-8', 'utf-16-be', 'utf-16-le'))):
                    problems.append(f'{key} notes ({FILE_DATA_SOFTWARE}): the fetched file does not hold {said!r}, in plain letters or two '
                                    f'bytes a letter ({scan["address"]})')
        # A record with the note for a file whose current version is by its own entry the first one put back
        # (answered on 17 December 2026): the note has one entry for each row of the fetched page's file history,
        # the newest first, and each row has the entry's time, then its size, then, after the row's column for an
        # account, the entry's words. The page has no field "Other versions", and neither a row of the history nor a
        # sentence of the page says that the picture itself was changed. A row holds the name of an account: a
        # message names the row by its number and never quotes it.
        put_back = next((note for note in record.get('notes') or [] if isinstance(note, dict) and note.get('kind') == FILE_PUT_BACK), None)
        if put_back is not None:
            raw = by_address[address].read_bytes()
            listed_rows = [squash(row) for row in history_entries(raw)]
            entries = [entry for entry in put_back.get('entries') or [] if isinstance(entry, dict)]
            if len(entries) != len(listed_rows):
                problems.append(f'{key} notes ({FILE_PUT_BACK}): the file history of the fetched page lists {len(listed_rows)} version(s) and '
                                f'the note has {len(entries)} entries: one entry for each version ({address})')
            for number, (entry, row) in enumerate(zip(entries, listed_rows), 1):
                when, size, words = (squash(str(entry.get(name, ''))) for name in ('when', 'size', 'words'))
                at = row.find(when + size) if when and size else -1
                if at < 0 or not words or words not in row[at + len(when + size):]:
                    problems.append(f'{key} notes ({FILE_PUT_BACK}): row {number} of the fetched page\'s file history, the newest first, is '
                                    f'not of {entry.get("when")!r} with the size {entry.get("size")!r} and the words {entry.get("words")!r} '
                                    f'({address})')
                elif PICTURE_CHANGED.search(row[at + len(when + size):]):
                    problems.append(f'{key} notes ({FILE_PUT_BACK}): row {number} of the fetched page\'s file history, the newest first, '
                                    f'says in words that the picture itself was changed (retouched, cropped, changed in colour or in '
                                    f'light): the note is for a page of which no entry says so ({address})')
            if other_versions(raw) is not None:
                problems.append(f'{key} notes ({FILE_PUT_BACK}): the fetched page has a field "Other versions": the note is for a file '
                                f'whose page says of a change nothing but the current entry\'s words ({address})')
            sentences = html.unescape(re.sub(r'(?s)<[^>]*>', ' ', own_words(raw).decode('utf-8', 'replace')))
            if PAGE_SAYS_CHANGED.search(sentences):
                problems.append(f'{key} notes ({FILE_PUT_BACK}): the fetched page says in words that the picture itself was changed '
                                f'({PAGE_SAYS_CHANGED.search(sentences).group(0)!r}): the note is for a page of which no sentence says '
                                f'so ({address})')
        # And a row of the table that speaks of a copyright is a row the record quotes, where the plate is not held
        # back: the import asks a record that quotes such a row for a ground that rests on the plate itself, and it
        # reads no page, so a row that the record leaves out would never be held to that.
        for name, value in table_rows:
            if not (COPYRIGHT_ROW.search(name) or COPYRIGHT_ROW.search(value)):
                continue
            copyright_rows += 1
            if key not in held and (squash(name), squash(value)) not in in_the_record:
                problems.append(f'{key} pageSays.embedded: the table of the file\'s embedded data on the fetched page has a row that speaks of '
                                f'a copyright, and the record does not quote it: {name!r}: {value!r}. Such a row holds no plate back where '
                                f'the record quotes it and the plate stands on a ground of its own ({address})')

    # The artist field of a file page of Wikimedia Commons has a box for no more people than the record
    # accounts for: one where it says the field names one artist, as many as it has people where it
    # says every name is linked to life dates.
    fields = 0
    for key, record in records.items():
        address = record['fetched']['page']['address']
        names = (record.get('evidence') or {}).get('names')
        if not address.startswith(COMMONS_FILE) or address not in by_address or names not in ('one', 'linked'):
            continue
        boxes = artists(by_address[address].read_bytes())
        if boxes is None:
            continue
        fields += 1
        people = (record.get('pageSays') or {}).get('people') or []
        if names == 'one' and len(boxes) > 1:
            problems.append(f'{key} evidence.names: the artist field of the fetched page names {len(boxes)} people in a box of their '
                            f'own ({", ".join(boxes)}) and the record says that it names one; a record accounts for everyone '
                            f'the field names: "linked", with the life dates of each under "pageSays.people" ({address})')
        elif names == 'linked' and len(boxes) > len(people):
            problems.append(f'{key} pageSays.people: the artist field of the fetched page names {len(boxes)} people in a box of their '
                            f'own ({", ".join(boxes)}) and the record has the life dates of {len(people)} ({address})')

    # A licence that its page states in the copyright holder's own words is quoted in those words, so that
    # the import can hold the record to whom such a licence asks to be named.
    licensed = holders = 0
    for key, record in records.items():
        address = record['fetched']['page']['address']
        if not record.get('licence') or address.startswith(ARCHIVE_RECORD) or address not in by_address:
            continue
        licensed += 1
        if address not in words_of:
            words_of[address] = squash(page_words(by_address[address].read_bytes()))
        if THE_HOLDER_SPEAKS not in words_of[address].lower():
            continue
        holders += 1
        quoted = [squash(entry.get('words', '')).lower() for entry in (record.get('read') or {}).get('licence', [])]
        if not any(THE_HOLDER_SPEAKS in words for words in quoted):
            problems.append(f'{key} read.licence: the fetched page states its licence in the words "I, the copyright holder of this work", '
                            f'and the record does not quote them. Whom such a licence asks to be named is for the page\'s author field '
                            f'to say, or it is the account that put the file there ("licence.holder"), and the import holds the record '
                            f'to that only where those words are quoted ({address})')

    # A page that names an account or a collection through which its version of the picture came (POSTER_WORDS,
    # decided on 20 December 2026): the record names a holder or carries the note that says so in the record alone.
    # A plate that is held back is read and asked nothing.
    posters = posters_named = posters_noted = 0
    for key, record in records.items():
        address = record['fetched']['page']['address']
        if key in held or address not in by_address:
            continue
        if address not in words_of:
            words_of[address] = squash(page_words(by_address[address].read_bytes()))
        printed = [words for words in POSTER_WORDS if squash(words) in words_of[address]]
        named = bool((record.get('scan') or {}).get('by'))
        noted = any(isinstance(note, dict) and note.get('kind') == POSTER_NOT_NAMED for note in record.get('notes') or [])
        if noted and not printed:
            problems.append(f'{key} notes ({POSTER_NOT_NAMED}): the fetched page holds none of the words under which a page names '
                            f'an account or a collection through which its version of the picture came '
                            f'({", ".join(repr(words) for words in POSTER_WORDS)}): the note says that the page names a poster '
                            f'({address})')
        if noted and named:
            problems.append(f'{key} notes ({POSTER_NOT_NAMED}): the record names the holder its scan comes from ("scan.by"), and the '
                            f'note says that the page names a poster whom the credit does not name: a record has one of the two '
                            f'({address})')
        if not printed:
            continue
        posters += 1
        posters_named += named
        posters_noted += noted and not named
        if not named and not noted:
            problems.append(f'{key}: the fetched page holds {" and ".join(repr(words) for words in printed)}, the words under which a '
                            f'page names an account or a collection through which this version of the picture came, and the '
                            f'record neither names a holder ("scan.by", with the page\'s words under "read.scanBy") nor carries '
                            f'the note that says so in the record alone ("{POSTER_NOT_NAMED}", with why the credit does not name '
                            f'it): a holder where the page itself says that the account is an institution\'s, the note where it '
                            f'does not ({address})')

    if problems:
        sys.exit('\n'.join(problems) + f'\n{len(problems)} problem(s).')
    print(f'{len(table)} files are there with the size and SHA-256 of their rows; '
          f'{checked} quoted passages are on the pages and in the records they name. '
          f'{on_the_plates(records)} more are quoted from the plates themselves, which this does not read. '
          f'{licensed} pages of plates under a licence were read for the words of a copyright holder\'s own licence, '
          f'and the {holders} that have them are quoted with them. '
          f'{fields} artist fields of file pages name no more people in a box of their own than their records account for. '
          f'{quoted_changes} pages say what their records quote of a change of the file after the scan was made, where the records say it stands. '
          f'{embedded_quoted} rows of embedded data that records quote are rows of the tables on their pages; {copyright_rows} rows of those '
          f'tables speak of a copyright, and each is quoted by its record or is of a plate that is held back. '
          f'{histories} file histories list the number of versions their records say.'
          + (f' {note_rows} rows of embedded data that notes quote are rows of the tables on their pages.' if note_rows else '')
          + (f' {beside} fields of the records of books that speak of rights beside their statement are quoted or named by the plates\' records.' if beside else '')
          + (f' {unchanged_pages} pages of files whose embedded data name a program list one version and have no field of other versions'
             + (f', or a field that the note quotes whole ({fields_quoted} of them)' if fields_quoted else '') + '.' if unchanged_pages else '')
          + (f' {measured} scans have the size the notes on a figure that the scan cuts say.' if measured else '')
          + (f' {filed} categories that notes quote for a name\'s tie are categories their pages are filed under.' if filed else '')
          + (f' {persons} pages of persons that notes quote for a maker whom a signature names have the name the credit gives.' if persons else '')
          + (f' {lists} lists of names of a printed catalogue hold, between their two headings, every word that a note quotes of them; '
             f'{named_by_pages} pages of scans name no other species for their print than the notes that tie the print by such a list quote.' if lists or named_by_pages else '')
          + (f' {own_quotes} passages that notes quote as a page\'s own words for a name\'s tie stand on their pages outside the categories and the lists of the pages that use the file.' if own_quotes else '')
          + (f' {unnamed} pages of plates that letter a maker whom the credit does not name do not name that maker.' if unnamed else '')
          + (f' {of_fields} fields that notes quote from the page of another file for a name\'s tie are fields of the fetched page with those words.' if of_fields else '')
          + (f' {of_passages} passages that notes quote from the page of another file for a name\'s tie stand among that page\'s own words.' if of_passages else '')
          + (f' {in_the_author_field} passages that notes quote from the author field of a file\'s page stand in that field.' if in_the_author_field else '')
          + (f' {in_the_account} lines that notes quote from the list of names of an account of a book stand in that account.' if in_the_account else '')
          + (f' {one_entry} texts that notes quote for the sex of a specimen figured hold the lettered name once.' if one_entry else '')
          + (f' {nowhere} texts of a volume that notes quote for a plate tied by its card\'s English name hold the card\'s scientific name nowhere.' if nowhere else '')
          + (f' {nowhere_on_pages} pages of plates whose name the site\'s own species file ties hold the card\'s scientific name nowhere.' if nowhere_on_pages else '')
          + (f' {named_by_no_page} pages of plates that the English name they letter ties hold neither name of the card.' if named_by_no_page else '')
          + (f' {posters} pages name an account or a collection through which their version of the picture came: the records of '
             f'{posters_named} name a holder, and those of {posters_noted} say in a note of the record alone that the credit names '
             f'none.' if posters else ''))


if __name__ == '__main__':
    main()
