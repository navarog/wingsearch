#!/usr/bin/env python3
"""proof.py: the word-for-word proof. A quotation or number is refused unless every rule below holds.

Everything is proved against the files that sources.json lists, and no others: the text layer, the scan
data and the picture of a page are read from the sources folder only when their sha256 is the listed one.

    python3 -I proof.py                      proves every file in ../data/ (exit 1 when one item is refused)
    python3 -I proof.py ../data/X.json ...   proves the named files
    python3 -I proof.py --table              one line per item, for a person

What is proved, for every quotation, number and heading of a data file:

 1. WORDS. Each part's `text_layer` stands on the scanned page `leaf` of `volume`, character for character,
    after the page and the part were normalised in the same three ways and no other:
      a. every run of white space, line ends included, is one space;
      b. a hyphen that ends a line after a letter, where the next line starts with a small letter, is dropped
         with the line end ("Wood-" / "pecker" is "Woodpecker");
      c. the space that old books set before ; : ? ! is dropped.
    Parts of one quotation stand on the page in the order they are quoted in. (One exception, said in the
    part itself: `joins: "runs on; the text layer has the lines out of order"`, where the text layer puts a
    line of a caption among the lines of the text beside it. There the order is read on the picture.)
 2. WHAT IS SHOWN. `text`, the words the page shows to a visitor, is `text_layer` with the listed
    `differences` applied one after the other, and nothing else. So the only places where the shown words
    depart from the scan's text layer are the ones the file owns up to (they come from reading the picture
    of the page: the scan wins over its text layer).
 3. PAGE. The printed page number the file gives for the leaf is the one the item's scan data gives
    (`_scandata.xml`; for an item that has none, the Archive's list of page numbers, `_page_numbers.json`).
    Where the scan data has no number for the leaf the file must say so
    (`page_from: "read on the picture"`), and the script cannot prove it.
 4. HEADING. The heading recorded for the item stands on its own page in the same way (rules 1 and 2), is
    not below the item, and no other heading that the script can recognise in that book's text layer
    stands between the two.
 5. NUMBERS. The value of a number is in the words it is said to come from; a conversion is the value
    times the stated factor, rounded as stated. A word that limits the figure (`qualifier`: "about", "over",
    "or more") stands in those words where the file says it does: directly before the figure, or directly
    after the figure and its unit (`qualifier_place: "after"`), so that the page reads it as the book does.
    A number whose unit the book states elsewhere, once for all its figures, names the quotation of the
    same file in which the book states it (`unit_from`), and that quotation holds the unit's name.
 6. PICTURE. The picture of the page is among the sources (it lies in the sources folder and is the file
    sources.json lists), so that the words could be read against it.
 7. WHOSE DESCRIPTION. A quotation or number does not begin on the word after a mark with which the book
    says whose description follows ("Adult ♂:", "♂, in full plumage:", "Male.", "Female.", "Young:"; in
    the text layer "Adult ^:", "(J, in full plumage:" and the like). It begins at the mark, so that the
    page prints the mark with the words. (Where the quoted words stand further down such a description,
    the mark is set as the quotation's first part by hand; that the script cannot see.)
 8. WHICH FORM. A heading that is of one form of the species, or of the genus, carries a short label
    (`of`: "of the form bairdi"), and so does every quotation and number under it (captions apart: a
    caption is the lettering of its figure), so that the page says it at the quotation.
 9. CUT. Every quotation says whether it begins and whether it ends inside a sentence of the book (`cut`),
    and says it as this script finds it on the page: it begins inside a sentence when its first letter is
    a small one or the words before it on the page do not end a sentence, and ends inside one when its last
    words do not end a sentence or the page goes on with a small letter or a comma. The page marks a cut
    with "…". (Captions apart, and a quotation whose file says `cut_from: "read on the picture"`: there the
    text layer garbles the end of the sentence before or after the words, and the script cannot prove it.)
10. PAIRING. A row of "The card and the bird" that sets a book's words beside the card's fact line or its
    power is the site's pairing, not the book's, and says so: the row carries the label below (`pairing`),
    word for word, and the page prints it in the row. A row without it is refused.

What is not proved here: that the text layer is right where no difference is listed, and that a listed
difference is what the print has (each item was read against the picture of its page, and read a second
time from a cut-out of that picture; every difference is printed in the reader's table; see METHOD.md);
that the words are about the bird of the card (the heading is recorded for that, and the reader's table
shows it); and what the free fields say (`speaks_of`, `of`, `label`): they are the site's words, printed
as labels.
"""
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from booktext import Book, SourceError  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), 'data')


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


# Rule 10: the rows of "The card and the bird" that pair a book's words with a sentence of the card, and
# the label each of them carries.
PAIRED_CARD_LINES = ('fact_line', 'power')
PAIRING_LABEL = 'The site’s pairing, not the book’s: the book does not speak of the card, and whether the two agree is not judged here.'
# What a unit is called in the book's own statement of it (rule 5, `unit_from`).
UNIT_WORDS = {'mm': 'millimeters', 'inches': 'inches'}
UNITS_NOT_IN_THE_WORDS = ('mm',)      # a bare figure of the book; printed only with the sentence that states its unit

# Headings the script can recognise in a book's text layer (rule 4): a line that matches is a heading.
HEADING_LINES = {
    'coues1903': [
        re.compile(r"^[A-Z][a-z]?\.\s+(?:\([A-Z][a-z]?\.\)\s+)?(?:[a-z]\.\s+){0,2}[a-z'’]{3,}(?:\s+[a-z'’]{3,})?\.\s+\("),
        re.compile(r"^[A-Z][A-Z'’]{4,}\.\s+\((?:Gr|Lat|Fr|Ital|To|Of|Span|Vox|Name|Etym|Anagram|A |An )"),
    ],
    'saunders1899': [re.compile(r"^(?:THE\s+)?[A-Z][A-Z' -]{4,}\.$")],
    'gould1865': [re.compile(r"^Sp\.\s*\d+\."), re.compile(r"^Genus\s+[A-Z]{4,}")],
    'buller1873': [re.compile(r"^\([A-Z][A-Z' -]{4,}\.?\)$")],
    'blanford1895': [re.compile(r"^\d{3,4}\.\s+\S+\s+\S+?\.\s+The\s+"), re.compile(r"^Genus\s+[A-Z]{4,}")],
    'mcgregor1909': [re.compile(r"^\d{1,3}\.\s+[A-Z]{4,}\s+[A-Z]{4,}\b"), re.compile(r"^Genus\s+[A-Z]{4,}")],
    'ridgway1914': [re.compile(r"^[A-Z]{5,} [A-Z]{5,}(?: [A-Z]{5,})? ?\(?[A-Z][a-z]+")],
    'beal1911': [re.compile(r"^[A-Z][A-Z' -]{8,}\.$")],
    'cassin1856': [],
}


def squeeze(text):
    return ' '.join(text.split())


def page_stream(lines):
    """The page as one string under rules a to c, and for every character the line it came from."""
    out, owner = '', []
    for i, text in enumerate(lines):
        text = squeeze(text)
        if not text:
            continue
        if out and re.search(r'[A-Za-z]-$', out) and re.match(r'[a-z]', text):
            out = out[:-1]                       # rule b
            owner.pop()
        elif out:
            out += ' '
            owner.append(i)
        out += text
        owner.extend([i] * len(text))
    # rule c, keeping the owner list in step
    kept, kept_owner = [], []
    for k, ch in enumerate(out):
        if ch == ' ' and k + 1 < len(out) and out[k + 1] in ';:?!':
            continue
        kept.append(ch)
        kept_owner.append(owner[k])
    return ''.join(kept), kept_owner


def normal(text):
    """Rules a and c for a string that has no line ends left (a part of a data file)."""
    return re.sub(r' ([;:?!])', r'\1', squeeze(text))


FRACTIONS = {'½': '.5', '¼': '.25', '¾': '.75'}


def figures(value):
    """The figures of a value as numbers: "11.50–12.50" is [11.5, 12.5]; "5·6" is [5.6]; "7½" is [7.5]."""
    text = str(value).replace('·', '.')
    for sign, decimal in FRACTIONS.items():
        text = text.replace(sign, decimal)
    return [float(v) for v in re.findall(r'\d+(?:\.\d+)?', text)]


# Rule 7: the words that stand directly before a quotation may not be one of these marks.
MARKS_BEFORE = [
    re.compile(r"\bAdult\b(?:\s+\S{1,3}){0,3}\s*$"),                                    # Adult ♂:  Adult ♂ ♀:  (the signs as the text layer garbles them)
    re.compile(r"(?:\bAdult (?:male|female)|\bMale|\bFemale)\s?\.\s*(?:—|-)?\s*$"),        # Adult male.—  Male.  Female.
    re.compile(r"(?:^|[.)”\"] )\S{1,2}(?:, [a-z ]{3,30})?\s?:\s*$"),                        # ♂, in full plumage:   ♀:
    re.compile(r"\b(?:Young|Juv\.|Nestlings?|Immature)\b[^.;]{0,40}:\s*$"),               # Young:  Young, newly fledged:
]
SENTENCE_END = re.compile(r"[.!?][)”\"’']*$")
FOOTNOTE_SIGNS = '*¢†‡§'


def mark_before(book, leaf, at):
    """The mark that stands directly before position `at` of the page, or None (rule 7)."""
    stream, _ = page_stream([l[0] for l in book.lines(leaf)])
    before = stream[max(0, at - 60):at]
    for rx in MARKS_BEFORE:
        m = rx.search(before)
        if m:
            return m.group(0).strip()
    return None


def cut_of(book, spans, parts):
    """{'start': …, 'end': …}: whether the quotation whose parts stand at `spans` [(leaf, from, to), …]
    begins and ends inside a sentence of the book (rule 9). Its own first letter and last words are taken
    as the page shows them (`text`), what stands before and after it from the text layer."""
    leaf, a, _ = spans[0]
    stream, _ = page_stream([l[0] for l in book.lines(leaf)])
    before = stream[:a].rstrip(' "“‘').rstrip(FOOTNOTE_SIGNS).rstrip()        # an opening quotation mark, a footnote sign
    first = parts[0].get('text', '')[:1]
    start = first.islower() or bool(before) and not re.search(r"(?:[.!?:][)”\"’']*|—|-)$", before)
    leaf, a, b = spans[-1]
    stream, _ = page_stream([l[0] for l in book.lines(leaf)])
    after = stream[b:].lstrip(FOOTNOTE_SIGNS + ' ')
    end = not SENTENCE_END.search(parts[-1].get('text', '').rstrip(FOOTNOTE_SIGNS)) or bool(re.match(r'[a-z,;:]', after))
    return {'start': bool(start), 'end': bool(end)}


def apply_differences(text_layer, differences):
    """`text_layer` with each difference applied in turn; None when one does not fit."""
    text = text_layer
    for d in differences:
        if d['text_layer'] not in text:
            return None
        text = text.replace(d['text_layer'], d['scan'], 1)
    return text


def find_part(book, leaf, text_layer, after=0):
    """Where the part starts in the page stream (at or after `after`), with its first and last line, or None."""
    stream, owner = page_stream([l[0] for l in book.lines(leaf)])
    at = stream.find(text_layer, after)
    if at < 0:
        return None
    return at, at + len(text_layer), owner[at], owner[at + len(text_layer) - 1]


def check_words(book, leaf, parts, problems, what, spans=None):
    """Rules 1 and 2 for the parts of one item. Returns ((leaf, first line), (leaf, last line)) or None.
    When `spans` is a list, the place of every part on its page is added to it: (leaf, from, to).

    A part may stand on a later page than the one before it (`leaf` in the part). A part marked
    `joins: "continues"` is the run-on of the part before it over a page break: then nothing but the foot of
    the one page (at most 90 characters) and the head of the next (at most 90) may lie between the two."""
    after, first, last, at_leaf, before = 0, None, None, None, None
    for k, part in enumerate(parts):
        layer = part.get('text_layer', '')
        if layer != normal(layer) or not layer:
            problems.append('%s part %d: text_layer is empty or not normalised' % (what, k + 1))
            return None
        here = part.get('leaf', leaf)
        if here != at_leaf:
            if at_leaf is not None and here < at_leaf:
                problems.append('%s part %d: stands on an earlier page than the part before it' % (what, k + 1))
                return None
            after, at_leaf = 0, here
        if part.get('joins') == 'runs on; the text layer has the lines out of order':
            after = 0                             # the order was read on the picture; the script cannot prove it
        hit = find_part(book, here, layer, after)
        if hit is None:
            where = 'not on' if find_part(book, here, layer) is None else 'not in this order on'
            problems.append('%s part %d: the words are %s leaf %d of %s: "%s"' % (what, k + 1, where, here, book.id, layer[:70]))
            return None
        if str(part.get('joins', '')).startswith('continues'):
            stream, _ = page_stream([l[0] for l in book.lines(here)])
            if before is None or before[0] != here - 1 or before[1] > 90 or hit[0] > 90:
                problems.append('%s part %d: is not the run-on of the part before it over a page break' % (what, k + 1))
                return None
        stream, _ = page_stream([l[0] for l in book.lines(here)])
        before = (here, len(stream) - hit[1])
        after = hit[1]
        if spans is not None:
            spans.append((here, hit[0], hit[1]))
        first = (here, hit[2]) if first is None else first
        last = (here, hit[3])
        shown = apply_differences(layer, part.get('differences', []))
        if shown is None or shown != part.get('text'):
            problems.append('%s part %d: the shown text is not the text layer with the listed differences' % (what, k + 1))
            return None
    return first, last


def check_page(book, leaf, item, problems, what):
    """Rule 3 for the item's page and for the page of every part that stands on another leaf."""
    pairs = [(leaf, item.get('page'))] + [(p['leaf'], p.get('page')) for p in item.get('parts', [])
                                          if p.get('leaf', leaf) != leaf]
    if item.get('page_from') == 'read on the picture':
        return 'read on the picture'
    for at, page in dict.fromkeys(pairs):
        held = book.printed(at)
        if not held or str(held) != str(page):
            problems.append('%s: printed page "%s" is not what the scan data gives for leaf %d ("%s")' % (
                what, page, at, held))
            return None
    return 'scan data'


def headings_between(book, work, start, end):
    """Lines that look like headings after `start` (leaf, line) and before `end` (leaf, line)."""
    found = []
    for leaf in range(start[0], end[0] + 1):
        for i, line in enumerate(book.lines(leaf)):
            if (leaf, i) <= tuple(start) or (leaf, i) >= tuple(end):
                continue
            if any(rx.match(squeeze(line[0])) for rx in HEADING_LINES.get(work, [])):
                found.append((leaf, i, squeeze(line[0])[:60]))
    return found


def prove_item(item, headings, problems, items=None):
    what = item.get('id', '?')
    try:
        book = Book(item['volume'])
    except KeyError:
        problems.append('%s: unknown volume %r' % (what, item.get('volume')))
        return
    leaf = item['leaf']
    spans = []
    span = check_words(book, leaf, item.get('parts', []), problems, what, spans)
    check_page(book, leaf, item, problems, what)
    for at in dict.fromkeys([leaf] + [p.get('leaf', leaf) for p in item.get('parts', [])]):
        if book.scan_file(at) is None:
            problems.append('%s: the picture of leaf %d of %s is not among the sources (not in the sources folder, '
                            'or not the file sources.json lists)' % (what, at, book.id))
    if item.get('kind') == 'number':
        words = ' '.join(p.get('text', '') for p in item.get('parts', []))
        if str(item.get('value', '')) not in words:
            problems.append('%s: the value %r is not in the words it is said to come from' % (what, item.get('value')))
        if item.get('qualifier'):
            q, v, u = item['qualifier'], str(item.get('value', '')), str(item.get('unit', ''))
            if item.get('qualifier_place', 'before') == 'after':
                reads = ['%s %s %s' % (v, u, q), '%s %s' % (v, q)]
            else:
                reads = ['%s %s' % (q, v)]
            if not any(r in words for r in reads):
                problems.append('%s: the words do not read "%s": the qualifier %r does not stand %s the figure' % (
                    what, reads[0], q, item.get('qualifier_place', 'before')))
        if item.get('unit') in UNITS_NOT_IN_THE_WORDS and not item.get('unit_from'):
            problems.append('%s: a figure in %s, a unit its own words do not name, must name the quotation of the file in which '
                            'the book states the unit (`unit_from`, rule 5)' % (what, item['unit']))
        if item.get('unit_from'):
            ground = (items or {}).get(item['unit_from'])
            said = ' '.join(p.get('text', '') for p in (ground or {}).get('parts', []))
            if ground is None or ground.get('kind') != 'quotation':
                problems.append('%s: `unit_from` names %r, which is not a quotation of the file' % (what, item['unit_from']))
            elif UNIT_WORDS.get(item.get('unit'), '\0') not in said:
                problems.append('%s: the quotation %r, said to state the unit, does not name it (%s)' % (what, item['unit_from'], item.get('unit')))
        conv = item.get('conversion')
        if conv:
            # a range "4.50-5.50" is converted end by end
            values = figures(item['value'])
            want = [('%.' + str(conv.get('decimals', 1)) + 'f') % (v * conv['factor']) for v in values]
            if want != re.findall(r'\d+(?:\.\d+)?', str(conv['value'])):
                problems.append('%s: the conversion %s is not %s times %s' % (what, conv['value'], item['value'], conv['factor']))
    head = headings.get(item.get('heading'))
    if item.get('kind') == 'heading':
        if ('form' in item.get('level', '') or item.get('level') == 'genus') and not item.get('of'):
            problems.append('%s: a heading of a form or of the genus without the label `of` (rule 8)' % what)
        return
    caption = item.get('role') == 'caption'
    if span is not None and spans:
        mark = mark_before(book, spans[0][0], spans[0][1])           # rule 7
        if mark:
            problems.append('%s: begins on the word after the book\'s mark "%s", which says whose description it is; '
                            'it must begin at the mark' % (what, mark))
        if item.get('kind') == 'quotation' and not caption and item.get('cut_from') != 'read on the picture':   # rule 9
            cut = cut_of(book, spans, item['parts'])
            if item.get('cut') != cut:
                problems.append('%s: `cut` is %r; on the page the quotation %s inside a sentence and %s inside one' % (
                    what, item.get('cut'), 'begins' if cut['start'] else 'does not begin', 'ends' if cut['end'] else 'does not end'))
    if head is not None and head.get('of') and not caption and not item.get('of'):   # rule 8
        problems.append('%s: stands under a heading that is %s and does not say so (`of`)' % (what, head['of']))
    if head is None:
        problems.append('%s: no heading recorded' % what)
        return
    if span is None:
        return
    if head['volume'] != item['volume']:
        problems.append('%s: its heading is in another volume' % what)
        return
    hbook = Book(head['volume'])
    hspan = None
    scratch = []
    hspan = check_words(hbook, head['leaf'], head.get('parts', []), scratch, 'heading')
    if hspan is None:
        return                                   # reported with the heading itself
    start, end = hspan[1], span[0]
    if start > span[0] and not item.get('heading_note'):
        problems.append('%s: its heading stands below its first words' % what)
        return
    between = headings_between(book, book.meta['work'], hspan[0], end)
    between = [b for b in between if (b[0], b[1]) > start]
    if between and not item.get('heading_note'):
        problems.append('%s: another heading stands between its heading and it: leaf %d line %d "%s"' % (
            what, between[0][0], between[0][1], between[0][2]))


def prove_file(path):
    """[problem, ...] for one data file; empty when everything in it is proved."""
    data = read_json(path)
    problems = []
    headings = {h['id']: h for h in data.get('headings', [])}
    by_id = {i['id']: i for i in data.get('items', [])}
    try:
        for h in data.get('headings', []):
            prove_item(dict(h, kind='heading'), headings, problems)
        for item in data.get('items', []):
            prove_item(item, headings, problems, by_id)
    except SourceError as error:                  # a text layer or scan data file that is not the listed one
        problems.append('nothing is proved: %s' % error)
    ids = set(by_id)
    # nothing on the page may quote an item the file does not hold
    for used in data.get('uses', []):
        if used not in ids and used not in headings:
            problems.append('the page uses %r, which is not an item of the file' % used)
    # rule 10: a row that pairs the card's fact line or power with a book's words says whose pairing it is
    for row in (data.get('page') or {}).get('compare', []):
        if row.get('card') in PAIRED_CARD_LINES and row.get('pairing') != PAIRING_LABEL:
            problems.append('the row "%s" of "The card and the bird" pairs the card\'s words with the book\'s and does not '
                            'carry the label that the pairing is the site\'s (`pairing`, rule 10)' % row.get('what'))
        elif row.get('card') not in PAIRED_CARD_LINES and 'pairing' in row:
            problems.append('the row "%s" carries `pairing`, which is for the rows of the fact line and the power only (rule 10)' % row.get('what'))
    return problems


def main():
    paths = [a for a in sys.argv[1:] if not a.startswith('--')] or sorted(glob.glob(os.path.join(DATA, '*.json')))
    paths = [p for p in paths if os.path.basename(p) not in ('schema.json', 'counts.json', 'grounds.json', 'topics.json')]
    bad = 0
    for path in paths:
        data = read_json(path)
        problems = prove_file(path)
        n = len(data.get('items', []))
        print('%-34s %2d items, %d headings: %s' % (os.path.basename(path), n, len(data.get('headings', [])),
                                                  'proved' if not problems else 'REFUSED'))
        for p in problems:
            print('   - ' + p)
        if '--table' in sys.argv:
            for item in data.get('items', []):
                print('     %-4s %-9s %s p.%s  %s' % (item['id'], item['kind'], item['volume'], item['page'],
                                                   ' … '.join(p['text'] for p in item['parts'])[:90]))
        bad += 1 if problems else 0
    print('%d files, %d refused' % (len(paths), bad))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
