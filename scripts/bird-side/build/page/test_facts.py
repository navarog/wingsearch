#!/usr/bin/env python3
"""test_facts.py: no statement of a page is without its record, and no other text of a page is without its ground.

    python3 -I test_facts.py                 the pages and the records of ../../out
    MOCK_OUT=<folder> python3 -I test_facts.py   the same test on another folder (a changed copy, to see it red)

What is held:

  1. Every text a page shows stands inside an element that says what it is (data-fact, data-passage,
     data-source, data-credit, data-whose, data-conv, data-numlabel, data-area, data-frame, data-mapnote,
     data-looked, data-card, data-label). Nothing is loose but punctuation.
  2. Every data-fact has a line in FACTS.tsv for its page, and the words the page shows are the words of
     that line, letter for letter. No line of FACTS.tsv is without its statement on the page.
  3. Every passage of FACTS.tsv is the passage of the proved data, letter for letter; every data file the
     pages stand on passes the proof (tools/proof.py: the words stand on the named leaf of the scan's text
     layer); every text-layer file and page picture named has the listed sha256.
  4. A quotation or a word stands in its passage exactly. A number is the book's figure times the stated
     factor. A plain sentence has a passage, and every figure in it stands in one of its passages (or is
     the year of the book). What a plain sentence means against its passage no script can judge: the test
     holds instead that a second reader has read the sentence as it stands today against the passages as
     they stand today and found nothing more in it (../second/plain-sentences*.json).
  5. EVERY OTHER TEXT, the same way. Each text under another mark, each description of a picture (alt), and
     the words the map gives a screen reader, has a line in PAGE-TEXTS.tsv, and no line is without its text.
     And each is held against what it is made from, here, a second time:
       data-passage, data-whose, data-numlabel, data-card   the proved data
       data-conv       the book's figure and the figure times the factor, worked out anew
       data-looked     the note of the same statement in FACTS.tsv
       data-area       the name of the area in the fixed set
       data-frame      the frame the rule picks from the extent of what is filled: its edges, and its name
                       where the name is true of what is filled
       data-mapnote    the reason in the bird's map list (map/birds/<name>.json), which a second reader has
                       held against the passage (../second/map-reasons*.json)
       data-source     the list of works, the pages the statements stand on, the icons' makers, three fixed lines,
                       and the fixed sentence that begins the box "About this map" (15 below)
       data-credit, alt   the words of the page's spec, which a second reader has held against the picture
                       (pictures-read.json), or the ground of the picture's record
       the map's words    what the rule makes of the bird's list
       a bar or a line    as wide as its number is of the ruler's end
       a name for a screen reader (aria-label)   a label, or the first words of the statement it belongs to
     A data-label is one of the approved labels (labels-approved.txt).
  6. A place on the map: its words are a statement of the page, its area is one of the fixed set.
  7. Each page is, byte for byte, what the generator makes of the data and the specs today.
  8. Changed copies are refused: a line taken out of FACTS.tsv; a word changed in a statement; a sentence
     added outside every mark; a passage changed in FACTS.tsv; and a text changed under each of the other
     marks (a legend note, a line under a picture, a "read and not found" note, a conversion, a line of the
     sources, the frame), a bar made wider, a picture described otherwise, a line taken out of
     PAGE-TEXTS.tsv.

Added for the pages after the first three, and held on every page:

  9. A figure that is Wikidata's (decision 6 of the mock-ups; the kind "wikidata", the mark data-wd): the
     statement stands on the pinned copy of the item page with every qualifier and reference; a mass is
     marked as the weight of a grown bird and never as a weight at birth; a reference names a work, and the
     work's title and date are those of the work's own item page; every line the page shows of it is made
     again here from the record (../tools/wikidata_hold.py).
 10. A "read for it, and not found" note has a reader's verdict of its own (a second reader’s note): a
     second reader was given the note as it stands today with the pages it names and found it true
     (../second/none-notes*.json).
 11. A page may have no picture beside its fun facts and no food icons (the book has none): then it shows
     none, and names no maker of icons.

Added after a second reading, and held on every page:

 12. A passage that runs over a page break is cited by every page its words stand on. A page that
     shows such a passage must say "cite_every_page" in its spec. On a page that does,
     the line under each passage names the pages of the passage's own parts ("pp. 14–15") and is tied to
     its passage (data-of); the link or links under it open the leaves of the scan those parts stand on,
     each named by its printed page; a place listed as not drawn is cited by the page its own words stand
     on (data-at); and FACTS.tsv gives every page of a passage. All worked out here anew from the parts.
 13. A place filled on the map has a reader's verdict of its own: a
     second reader was given the book's words, the area filled, what the area holds and the word the
     legend sets on it (Lives, Breeds, Winters, All year), with the passage, as they stand today, and
     found that the book's words name that area and say that of it (../second/map-fills*.json).
 14. A word under a food icon or a name in the list of names that
     the book gives of the genus or of one form of the bird has the data's line under it that says so
     ("The book says this of the genus."), besides the one in its box.

Added with the map base that draws no line between two areas, and held on every page:

 15. The box "About this map" begins with one sentence, word for word the same on every page (ruled 5 Dec 2026),
     and the page holds it once. The generator writes it from one place (make.MAP_DRAWS_NO_BORDERS); this test
     holds it in its own words (MAP_BOX_BEGINS), so that a change of the generator's sentence is seen too. The
     sentence stands in <p class="mapnote" data-source="site"> and that element carries nothing more (no
     `hidden`, no style of its own). Three changed copies are refused: the sentence in other words, the
     sentence taken out, and its element given the attribute `hidden`. What a style sheet does with the
     element the test does not hold: that a reader sees the sentence is measured in a browser.
"""
import csv
import glob
import hashlib
import html
import html.parser
import json
import os
import re
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.dirname(HERE)
TOOLS = os.path.join(WS, 'tools')
sys.path.insert(0, TOOLS)
sys.path.insert(0, HERE)
import make  # noqa: E402  (sets where the map files are, before the map tool is loaded)
import map_rule  # noqa: E402
import wikidata_figures  # noqa: E402  (holds page/wikidata-figures.json against the item pages)
import wikidata_hold  # noqa: E402
from booktext import Book, source_path  # noqa: E402
from proof import prove_file  # noqa: E402

# the sentence that begins the box “About this map”, as ruled on 5 Dec 2026, in this test's own words (rule 15)
MAP_BOX_BEGINS = 'This map draws no borders. A filled area shows where the book places the bird, not whose land it is.'

OUT = os.environ.get('MOCK_OUT') or make.OUT

MARKS = ('data-fact', 'data-passage', 'data-source', 'data-credit', 'data-whose', 'data-conv', 'data-numlabel', 'data-area',
         'data-frame', 'data-mapnote', 'data-looked', 'data-card', 'data-label',
         'data-wd', 'data-wikidata')      # what a page says of a figure of Wikidata: data-wd of a record, data-wikidata of the other two ways it is held
LOOSE = re.compile(r'^[\s“”…·(),.;:—– -]*$')
VOID = {'meta', 'img', 'br', 'link', 'input', 'hr', 'path', 'circle', 'use', 'rect'}


def slurp(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def norm(s):
    return re.sub(r'\s+', ' ', s.replace(' ', ' ')).strip()


class Page(html.parser.HTMLParser):
    """The texts of a page, each with the marks of the elements around it."""

    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.stack, self.loose, self.marked = [], [], []
        self.open_marks = []          # (depth, mark, value, [texts])
        self.bars, self.alts, self.names, self.svg_titles = [], [], [], []
        self.ties, self.open_ties = [], []     # an element tied to a passage (data-of) or to a statement (data-at): {attr, value, tag, href, text}
        self._title = None            # the words of a <title> inside a drawing, while it is open
        with open(path, encoding='utf-8') as f:
            self.feed(f.read())

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'data-bar' in a:
            self.bars.append((a['data-bar'], a.get('data-end', ''), a.get('style', ''), a.get('data-part', ''), a.get('data-at', '')))
        if tag == 'img':
            self.alts.append((a.get('data-figure', ''), norm(a.get('alt', ''))))
        if a.get('aria-label'):
            self.names.append(norm(a['aria-label']))
        if tag == 'title' and 'svg' in self.stack:
            self._title = [a.get('id', '')]
        if tag not in VOID:
            self.stack.append(tag)
        for m in MARKS:
            if m in a:
                if tag in VOID or tag == 'svg':        # the drawing names its frame for the style sheet; it holds no text
                    continue
                self.open_marks.append([len(self.stack), m, a[m] or '', []])
        for m in ('data-of', 'data-at'):
            if m in a and tag not in VOID:
                self.open_ties.append([len(self.stack), {'attr': m, 'value': a[m] or '', 'tag': tag, 'href': a.get('href', '')}, []])

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        if tag == 'title' and self._title is not None:
            self.svg_titles.append((self._title[0], norm(''.join(self._title[1:]))))
            self._title = None
        if tag in VOID or tag not in self.stack:
            return
        while self.stack:
            depth = len(self.stack)
            t = self.stack.pop()
            for om in [o for o in self.open_marks if o[0] == depth]:
                self.open_marks.remove(om)
                self.marked.append((om[1], om[2], norm(''.join(om[3]))))
            for ot in [o for o in self.open_ties if o[0] == depth]:
                self.open_ties.remove(ot)
                self.ties.append(dict(ot[1], text=norm(''.join(ot[2]))))
            if t == tag:
                break

    def handle_data(self, data):
        if self._title is not None:
            self._title.append(data)
        if any(t in ('style', 'script', 'title', 'head') for t in self.stack) or 'body' not in self.stack:
            return
        for ot in self.open_ties:
            ot[2].append(data)
        if self.open_marks:
            for om in self.open_marks:
                om[3].append(data)
        elif not LOOSE.match(data):
            self.loose.append(norm(data))

    def of(self, mark):
        return [(v, t) for m, v, t in self.marked if m == mark]


TEXT_MARKS = ('data-passage', 'data-source', 'data-credit', 'data-whose', 'data-conv', 'data-numlabel', 'data-area', 'data-frame',
              'data-mapnote', 'data-looked', 'data-card', 'data-wd', 'data-wikidata')


def other_texts(page, slug):
    """(mark, key, text) of every text of a page that is no statement and no label."""
    out = [(m, v, t) for m, v, t in page.marked if m in TEXT_MARKS]
    out += [('alt', fig, alt) for fig, alt in page.alts]
    out += [('map-words', i[:-2], t) for i, t in page.svg_titles if i == 'map-%s-t' % slug]
    return sorted(out)


def text_rows_of(out):
    with open(os.path.join(out, 'PAGE-TEXTS.tsv'), encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))


def sentence_readings():
    """{(bird, fact): (sentence, [passages], verdict)} of the last time a second reader was given it."""
    last = {}
    files = [p for p in glob.glob(os.path.join(WS, 'second', 'plain-sentences*.json')) if not p.endswith('-result.json')]
    for p in sorted(files, key=lambda x: int((re.search(r'-(\d+)\.json$', x) or [0, 1])[1])):
        answer = p[:-5] + '-result.json'           # a round that has been handed out and not yet answered gives no verdict
        verdicts = {(r['bird'], r['fact']): r['verdict'] for r in json.loads(slurp(answer))} if os.path.exists(answer) else {}
        for r in json.loads(slurp(p)):
            last[(r['bird'], r['fact'])] = (r['page_shows'], [x['words'] for x in r['passages']], verdicts.get((r['bird'], r['fact']), 'no verdict'))
    return last


def reason_readings():
    """{(bird, fact): (reason, verdict)} of the last time a second reader was given a reason why a place is not drawn."""
    last = {}
    files = [p for p in glob.glob(os.path.join(WS, 'second', 'map-reasons*.json')) if not p.endswith('-result.json')]
    for p in sorted(files, key=lambda x: int((re.search(r'-(\d+)\.json$', x) or [0, 1])[1])):
        answer = p[:-5] + '-result.json'
        verdicts = {(r['bird'], r['fact']): r['verdict'] for r in json.loads(slurp(answer))} if os.path.exists(answer) else {}
        for r in json.loads(slurp(p)):
            last[(r['bird'], r['fact'])] = (r['reason_the_page_gives'], verdicts.get((r['bird'], r['fact']), 'no verdict'))
    return last


def note_readings():
    """{(bird, fact): (note, verdict, the line of the sources given with it or None)} of the last time a second reader
    was given a "read for it, and not found" note (second/none-notes*.json). The lists of the rounds name the note's
    two texts in one of three ways; the later rounds give a weight note with the page's line of the sources on Wikidata."""
    last = {}
    files = [p for p in glob.glob(os.path.join(WS, 'second', 'none-notes*.json')) if not p.endswith('-result.json')]
    for p in sorted(files, key=lambda x: int((re.search(r'-(\d+)\.json$', x) or [0, 1])[1])):
        answer = p[:-5] + '-result.json'
        verdicts = {(r['bird'], r['fact']): r['verdict'] for r in json.loads(slurp(answer))} if os.path.exists(answer) else {}
        for r in json.loads(slurp(p)):
            says = r.get('the_page_says') or r.get('page_says') or r.get('page_shows')
            read = r.get('read_for_it') or r.get('looked')
            last[(r['bird'], r['fact'])] = (says + ' ' + read, verdicts.get((r['bird'], r['fact']), 'no verdict'), r.get('the_page_says_among_its_sources'))
    return last


def other_readings(stem, key, text):
    """{key of a line: (the words given, verdict)} of the last time a second reader was given a line of another kind
    (second/<stem>*.json): a line about a figure of Wikidata."""
    last = {}
    files = [p for p in glob.glob(os.path.join(WS, 'second', stem + '*.json')) if not p.endswith('-result.json')]
    for p in sorted(files, key=lambda x: int((re.search(r'-(\d+)\.json$', x) or [0, 1])[1])):
        answer = p[:-5] + '-result.json'
        verdicts = {key(r): r['verdict'] for r in json.loads(slurp(answer))} if os.path.exists(answer) else {}
        for r in json.loads(slurp(p)):
            last[key(r)] = (text(r), verdicts.get(key(r), 'no verdict'))
    return last


def wikidata_read_problems(b, rel, mine, page):
    """What is wrong with the Wikidata figures of a page whose bird has a file of what was read on its item page
    (data/wikidata/): the file must be what the tool reads on the listed copy of the item page today; a figure
    shown must be of the grown bird, with a reference, and never a "birth weight"; every line under
    data-wikidata must be made from that file."""
    import wikidata_weight
    bad = []
    rows = [r for r in mine if r['kind'] == 'wikidata']
    marked = page.of('data-wikidata')
    if not rows and not marked:
        return bad
    wd = b.wd_read
    if wd is None:
        return ['%s: a figure from Wikidata is shown and no file of what was read there is held' % rel]
    lists = {}
    for path in sorted(glob.glob(os.path.join(TOOLS, 'in', 'wikidata', '*.json'))):
        part = json.loads(slurp(path))
        if b.name in part['birds']:
            lists = part
    if not lists:
        return ['%s: no list names the Wikidata item page of %s' % (rel, b.name)]
    today = wikidata_weight.read_bird(b.name, lists['birds'][b.name], make.FILES, lists.get('papers', {}))   # reads the page; refuses a file that is not the listed one
    if today != wd:
        bad.append('%s: data/wikidata/%s.json is not what the tool reads on the item page today' % (rel, b.name))
    keys = b.spec['built']['weight'].get('wikidata', [])
    forms = {wd['item']: {make.wd_cell_line(wd, keys)}} if keys else {}
    for r in rows:
        st = next((x for x in wd['mass'] if x['statement'] == r['entry']), None)
        if st is None:
            bad.append('%s %s: the statement %s is not on the item page' % (rel, r['fact'], r['entry']))
            continue
        roles = [q['value'] for q in st['qualifiers'] if q['pid'] == 'P3831']
        if not st.get('shown') or 'adult weight' not in roles or any('birth' in x for x in roles) or not st['references']:
            bad.append('%s %s: Wikidata’s figure %s is not a weight of the grown bird with a reference (%s)' % (rel, r['fact'], st['value'], st.get('not_shown_because', roles)))
        if r['shown'] != st['shows'] or st['figure'] not in st['value'] or st['shows'] != '%s %s' % (st['figure'], wikidata_weight.UNIT_SHORT.get(st['unit'])):
            bad.append('%s %s: the figure shown, %s, is not Wikidata’s (%s)' % (rel, r['fact'], r['shown'], st['value']))
        if r['passage'] != make.wd_figure_line(wd, st) + ' ' + make.wd_reference_line(wd, st):
            bad.append('%s %s: the record of Wikidata’s statement is not what the item page says' % (rel, r['fact']))
        if r['text_layer_file'] != wd['page']['file'] or r['text_layer_sha256'] != make.FILES[wd['page']['file']]['sha256']:
            bad.append('%s %s: the record does not name the listed copy of the item page' % (rel, r['fact']))
        forms.setdefault(st['statement'], set()).update({st['of'], make.wd_figure_line(wd, st), make.wd_reference_line(wd, st), make.wd_copy_line(wd)})
    for key, text in marked:
        if text not in {norm(x) for x in forms.get(key, ())}:
            bad.append('%s: the line “%s” at Wikidata’s %s is not made from what was read on the item page' % (rel, text[:70], key))
    return bad


def ruled_words():
    """The words that the map fills by a ruling and not by a name, for the words alone (ruled-words.json of the map's set: its
    entries marked "filled_for_its_words_alone"; none where the file is not there). Every other entry of that list holds only
    where the spec of a page in sections names it ("ruled"), and a list of the first layout names none."""
    path = os.path.join(map_rule.map_dir(), 'ruled-words.json')
    words = json.loads(slurp(path))['words'] if os.path.exists(path) else {}
    return {k: e for k, e in words.items() if e.get('filled_for_its_words_alone')}


def ruling_of(words, area):
    """What a second reader is told with a place that a ruling fills; None for a place filled by a name."""
    r = ruled_words().get(words)
    return r['says'] if r and area in r['fills'] else None


def fill_as_read(r):
    """A place of a map as a second reader was given it: the book's words, the area, the legend's word, its ground, the passages;
    and, for a place that a ruling fills, the ruling."""
    return norm(' | '.join([r['the_books_words_on_the_map'], r['area'], r['area_name'], r['the_legend_says'], r.get('ground_of_what_the_legend_says', '')]
                           + sorted(norm(p['words']) for p in r['passages'])
                           + (['ruling: ' + r['filled_by_a_ruling']] if r.get('filled_by_a_ruling') else [])))


def fill_readings():
    """{(bird, fact, area): (the place as read, verdict)} of the last time a second reader was given a place filled on a map."""
    last = {}
    files = [p for p in glob.glob(os.path.join(WS, 'second', 'map-fills*.json')) if not p.endswith('-result.json')]
    for p in sorted(files, key=lambda x: int((re.search(r'-(\d+)\.json$', x) or [0, 1])[1])):
        answer = p[:-5] + '-result.json'
        verdicts = {(r['bird'], r['fact'], r['area']): r['verdict'] for r in json.loads(slurp(answer))} if os.path.exists(answer) else {}
        for r in json.loads(slurp(p)):
            last[(r['bird'], r['fact'], r['area'])] = (fill_as_read(r), verdicts.get((r['bird'], r['fact'], r['area']), 'no verdict'))
    return last


def pages_cited(pages):
    """How a citation names the pages of a passage: 'p. 14', 'pp. 14–15' of pages that follow one another, 'pp. 14, 17' of others."""
    if len(pages) == 1:
        return pages[0]
    nums = [int(x) for x in pages] if all(x.isdigit() for x in pages) else []
    if nums and all(b - a == 1 for a, b in zip(nums, nums[1:])):
        return 'pp. %s–%s' % (pages[0], pages[-1])
    return 'pp. ' + ', '.join(pages)


_BOOKS = {}


def reader_url(volume, leaf):
    """The address of a leaf in the Archive's book reader, from the book's own list of leaves (not from the data)."""
    if volume not in _BOOKS:
        _BOOKS[volume] = Book(volume)
    return _BOOKS[volume].reader_url(leaf)


def figures_of(b):
    """The pictures a page's spec names: the one beside the fun facts, where there is one, and the one under "How it's built"."""
    return ([b.spec['hero']] if b.spec.get('hero') else []) + ([b.spec['built']['figure']] if b.spec['built'].get('figure') else [])


def book_figure(e):
    """A book's figure as the page shows it and as its box gives it: ('about 19.1 cm', 'about 7.50 inches')."""
    q = e.get('qualifier') or ''
    before = (q + ' ') if q and e.get('qualifier_place') != 'after' else ''
    after = (' ' + q) if q and e.get('qualifier_place') == 'after' else ''
    c = e.get('conversion')
    shown = before + ((c['value'] + ' ' + c['unit']) if c else e['value'] + ('%' if e['unit'] == 'per cent' else ' ' + e['unit'])) + after
    return shown, '%s%s %s%s' % (before, e['value'], e['unit'], after)


PART_OF_ONE = {'½': 0.5, '¼': 0.25, '¾': 0.75}
NO_FIGURE = ('the book’s figure “%s” is not one figure, nor two joined by a dash, by “to” or by “or” (a figure may end in ½, ¼ or ¾): '
             'its conversion cannot be worked out anew')


def figures_in(value):
    """The figure, or the two figures, of a book's number as the book prints it, as numbers: “7.50”, “5·6”, “4½”; two joined
    by a dash, by “to” or by “or” (“7.00–7.50”, “216 to 229”, “4 or 5”). None when the value is written another way.
    Read here a second time, apart from the generator's reader (make.figures_of)."""
    out = []
    for part in re.split(r'–|\bto\b|\bor\b', str(value)):
        m = re.fullmatch(r'\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:[.·]\d+)?)?([½¼¾])?\s*', part)      # a comma only before three digits
        if not m or not (m.group(1) or m.group(2)):
            return None
        out.append(float((m.group(1) or '0').replace('·', '.').replace(',', '')) + PART_OF_ONE.get(m.group(2), 0))
    return out if len(out) in (1, 2) else None


def product(e):
    """The book's figure times the stated factor, worked out anew; of two figures ("7.00–7.50", "216 to 229"), each.
    A figure that cannot be read as a number raises ValueError with the sentence that says so (product_or_why gives it)."""
    c = e['conversion']
    figures = figures_in(e['value'])
    if figures is None:
        raise ValueError(NO_FIGURE % e['value'])
    return '–'.join('%.*f' % (c['decimals'], v * c['factor']) for v in figures)


def product_or_why(e):
    """(the conversion worked out anew, None), or (None, the sentence that says why it cannot be)."""
    try:
        return product(e), None
    except ValueError as why:
        return None, str(why)


def rows_of(out):
    with open(os.path.join(out, 'FACTS.tsv'), encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))


def birds():
    return [make.Bird(n) for n in make.BIRDS]


def problems(out):
    """Everything that is wrong with the pages and FACTS.tsv of a folder; empty when nothing is."""
    bad = []
    rows = rows_of(out)
    text_rows = text_rows_of(out)
    readings = sentence_readings()
    reasons = reason_readings()
    notes = note_readings()
    fills = fill_readings()
    approved = set(slurp(os.path.join(HERE, 'labels-approved.txt')).split('\n'))
    # the figures of page/wikidata-figures.json against the item pages; the readings of the lines the pages show of them
    bad += ['page/wikidata-figures.json: ' + x for x in wikidata_figures.problems()]
    wd_lines = other_readings('wikidata-lines', lambda r: (r['bird'], r['figure'], r['field']), lambda r: r['text'])
    for b in birds():
        rel = 'mock/%s.html' % b.slug
        page = Page(os.path.join(out, rel))
        mine = [r for r in rows if r['page'] == rel]
        # 1. nothing loose
        for t in page.loose:
            bad.append('%s: a text outside every mark: “%s”' % (rel, t[:80]))
        # 2. statement <-> record
        shown = {}
        for r in mine:
            shown.setdefault(r['fact'], set()).add(norm(r['shown']))
        on_page = {}
        for fid, text in page.of('data-fact'):
            on_page.setdefault(fid, []).append(text)
            if fid not in shown:
                bad.append('%s: the statement %s (“%s”) has no line in FACTS.tsv' % (rel, fid, text[:60]))
            elif text not in shown[fid]:
                bad.append('%s: the statement %s shows “%s”, its record says “%s”' % (rel, fid, text[:70], sorted(shown[fid])[0][:70]))
        for fid in shown:
            if fid not in on_page:
                bad.append('%s: FACTS.tsv has a line for %s, the page has no such statement' % (rel, fid))
        # 3., 4. the passages, the kinds
        for r in mine:
            if r['kind'] == 'none':
                if not r['note'].startswith('nothing was found; read for it:'):
                    bad.append('%s %s: a “none” without what was read' % (rel, r['fact']))
                else:                              # the note has a reader's verdict of its own
                    got = notes.get((b.name, r['fact']))
                    if not got or norm(got[0]) != norm(r['shown'] + ' ' + r['note'][len('nothing was found; read for it: '):]):
                        bad.append('%s %s: the note “%s” has not been given to a second reader as it stands' % (rel, r['fact'], r['shown'][:60]))
                    elif got[1] != 'true':
                        bad.append('%s %s: the second reader’s last word on the note “%s” is “%s”' % (rel, r['fact'], r['shown'][:60], got[1]))
                    elif got[2] is not None:       # the reader had the page's line of the sources on Wikidata with the note: it is the line of today
                        line = next((text for w, text in page.of('data-source') if w == 'wikidata'), '')
                        if norm(got[2]) != norm(line):
                            bad.append('%s %s: the line of the sources “%s” has not been given to a second reader as it stands' % (rel, r['fact'], line[:60]))
                continue
            if r['kind'] == 'wikidata' and r['entry'].startswith('wikidata:'):      # a figure of the list, which the tool holds against the item page
                w = (make.WIKIDATA_FIGURES.get(b.name) or {}).get(r['entry'].split(':', 1)[-1])
                if not w:
                    bad.append('%s %s: %s is no figure of page/wikidata-figures.json' % (rel, r['fact'], r['entry']))
                elif r['shown'] != '%s %s' % (w['value'], make.WIKIDATA_UNITS[w['unit']]) or r['passage'] != w['statement']:
                    bad.append('%s %s: the figure shown, or its statement, is not the one of page/wikidata-figures.json' % (rel, r['fact']))
                continue
            if r['kind'] == 'wikidata' and not r['entry'].startswith('W:'):         # read on the item page: held below (wikidata_read_problems)
                if b.wd_read is None:
                    bad.append('%s %s: %s is no figure of Wikidata that is held for the bird' % (rel, r['fact'], r['entry']))
                continue
            if r['kind'] == 'wikidata':            # Wikidata's figure: held against the pinned copy of the item page
                key = r['entry'][2:]
                wrong = wikidata_hold.problems(make.WD, make.FILES, b.name, key)
                for w in wrong:
                    bad.append('%s %s: Wikidata’s figure %s: %s' % (rel, r['fact'], key, w))
                if not wrong:
                    wb, fig = make.WD['birds'][b.name], make.WD['birds'][b.name]['figures'][key]
                    if r['shown'] != ' '.join(wikidata_hold.shown(fig)):
                        bad.append('%s %s: the figure shown is not Wikidata’s (%s)' % (rel, r['fact'], ' '.join(wikidata_hold.shown(fig))))
                    if r['passage'] != wikidata_hold.record_line(wb, fig):
                        bad.append('%s %s: the record of FACTS.tsv is not the statement on the item page' % (rel, r['fact']))
                continue
            try:
                e = b.entry(r['entry'])
            except KeyError:
                bad.append('%s %s: the entry %s is not in the data' % (rel, r['fact'], r['entry']))
                continue
            if r['passage'] != make.words(e):
                bad.append('%s %s: the passage of FACTS.tsv is not the passage of the data (%s)' % (rel, r['fact'], r['entry']))
            if r['kind'] in ('quote', 'word') and r['passage_no'].startswith('1 ') and r['shown'] not in make.words(e):
                bad.append('%s %s: the shown words do not stand in the passage' % (rel, r['fact']))
            if r['kind'] == 'number':
                c = e.get('conversion')
                want = book_figure(e)[0]
                if r['shown'] != want:
                    bad.append('%s %s: the number shown is not the data’s (%s)' % (rel, r['fact'], want))
                if c and product_or_why(e)[1]:
                    bad.append('%s %s: %s' % (rel, r['fact'], product_or_why(e)[1]))
                elif c and product(e) != c['value']:
                    bad.append('%s %s: the conversion is not the figure times the factor' % (rel, r['fact']))
                if e['value'] not in make.words(e):
                    bad.append('%s %s: the figure is not in the passage' % (rel, r['fact']))
        for fid in {r['fact'] for r in mine if r['kind'] == 'say'}:
            mine_f = [r for r in mine if r['fact'] == fid]
            passages = ' '.join(r['passage'] for r in mine_f)
            years = {make.WORKS[make.work_of(b.entry(r['entry'])['volume'])]['year'] for r in mine_f}
            for fig in re.findall(r'\d+(?:[.,·]\d+)?', mine_f[0]['shown']):
                if fig not in passages and fig not in years:
                    bad.append('%s %s: the figure %s of the sentence stands in none of its passages' % (rel, fid, fig))
        if b.wd_read is not None:
            bad += wikidata_read_problems(b, rel, mine, page)
        # 5. what is made from the data shows the data
        for ref, text in page.of('data-passage'):
            if text != norm(make.words(b.entry(ref))):
                bad.append('%s: the passage shown for %s is not the data’s' % (rel, ref))
        for ref, text in page.of('data-numlabel'):
            if text != b.entry(ref)['label']:
                bad.append('%s: the label of the number %s is not the data’s' % (rel, ref))
        for key, text in page.of('data-whose'):
            for ref in key.split(' '):             # one line under a list names every entry it stands for
                try:
                    e = b.entry(ref)
                except KeyError:
                    e = {}
                if text not in ('Words of %s.' % e.get('by'), 'The book says this %s.' % e.get('of')):
                    bad.append('%s: “%s” at %s is not the data’s' % (rel, text, ref))
        for key, text in page.of('data-card'):
            if text != (b.spec['name'] if key == 'common' else b.data[key]) or b.spec['name'].lower() != b.data['common'].lower():
                bad.append('%s: the card’s %s is not the data’s' % (rel, key))
        for area, text in page.of('data-area'):
            if text != map_rule.areas()[area]['name']:
                bad.append('%s: the area %s is not named as the fixed set names it' % (rel, area))
        for _, text in page.of('data-label'):
            if text not in approved:
                bad.append('%s: “%s” is not an approved label' % (rel, text[:70]))
        # 6. the map
        bm = json.loads(slurp(os.path.join(make.OUT, 'map', 'birds', b.name + '.json')))
        for f in bm['fills'] + bm['not_drawn']:
            if norm(f['words']) not in shown.get(f['fact'], ()):
                bad.append('%s: the map’s words “%s” are not the statement %s' % (rel, f['words'], f['fact']))
        for f in bm['fills']:
            if f['area'] not in map_rule.areas():
                bad.append('%s: %s is not an area of the fixed set' % (rel, f['area']))
            if f['words'] in ruled_words() and f['area'] not in ruled_words()[f['words']]['fills']:
                bad.append('%s: “%s” is a word that a ruling fills, and %s is not among the areas of the ruling' % (rel, f['words'], f['area']))
            if f.get('why') and norm(f['why']).strip('“”') not in shown.get(f.get('why_fact'), ()):
                bad.append('%s: the map’s ground “%s” is not the statement %s' % (rel, f['why'], f.get('why_fact')))
            if f['area'] in map_rule.areas():      # 13. the place has a reader's verdict of its own
                rs = [r for r in mine if r['fact'] in (f['fact'], f.get('why_fact'))]
                now = fill_as_read({'the_books_words_on_the_map': f['words'], 'area': f['area'], 'area_name': map_rule.areas()[f['area']]['name'],
                                    'the_legend_says': map_rule.KIND_WORD[f['kind']], 'ground_of_what_the_legend_says': f.get('why', ''),
                                    'passages': [{'words': r['passage']} for r in rs], 'filled_by_a_ruling': ruling_of(f['words'], f['area'])})
                got = fills.get((b.name, f['fact'], f['area']))
                said = '“%s” drawn as “%s” on %s' % (f['words'][:50], map_rule.KIND_WORD[f['kind']], map_rule.areas()[f['area']]['name'])
                if not got or got[0] != now:
                    bad.append('%s: the place %s (%s) has not been given to a second reader as it stands' % (rel, said, f['fact']))
                elif got[1] != 'true':
                    bad.append('%s: the second reader’s last word on the place %s (%s) is “%s”' % (rel, said, f['fact'], got[1]))
        # 5. every other text: its line in PAGE-TEXTS.tsv, and what it is made from
        made = b.html()                                   # the page as the generator makes it today; fills b.facts and b.texts
        there = other_texts(page, b.slug)
        listed = sorted((r['mark'], r['key'], norm(r['text'])) for r in text_rows if r['page'] == rel)
        for t in there:
            if there.count(t) > listed.count(t):
                bad.append('%s: the text under %s (%s), “%s”, has no line in PAGE-TEXTS.tsv' % (rel, t[0], t[1], t[2][:70]))
        for t in listed:
            if listed.count(t) > there.count(t):
                bad.append('%s: PAGE-TEXTS.tsv has a line for %s (%s), “%s”, the page has no such text' % (rel, t[0], t[1], t[2][:70]))
        if listed != sorted((t['mark'], t['key'], norm(t['text'])) for t in b.texts):
            bad.append('%s: its lines in PAGE-TEXTS.tsv are not what the generator makes of the data today' % rel)
        note_of = {r['fact']: r['note'] for r in mine if r['kind'] == 'none'}
        for fid, text in page.of('data-looked'):
            if 'nothing was found; read for it: ' + text != norm(note_of.get(fid, '')):
                bad.append('%s: what was read for %s, “%s”, is not what its record says' % (rel, fid, text[:60]))
        for ref, text in page.of('data-conv'):
            e = b.entry(ref)
            c = e.get('conversion')
            want = 'The book’s own figure: %s.' % book_figure(e)[1]
            if c and product_or_why(e)[1]:
                continue                               # named at the number itself, above
            by_a_word = re.split(r'\bto\b|\bor\b', e['value']) if c and '–' not in e['value'] else []
            if len(by_a_word) == 2:                    # two figures joined by a word ("216 to 229"): each times the factor
                want += ' %s, so %s = %s %s.' % (c['how'], ' and '.join('%s × %s' % (v.strip().replace('·', '.'), c['factor']) for v in by_a_word), product(e), c['unit'])
            elif c and b.sheet == make.SHEET_MORE:
                want += ' %s, so %s = %s %s.' % (c['how'], ' and '.join('%s × %s' % (v, c['factor']) for v in e['value'].replace('·', '.').split('–')),
                                               product(e), c['unit'])
            elif c:
                want += ' %s, so %s × %s = %s %s.' % (c['how'], e['value'].replace('·', '.'), c['factor'], product(e), c['unit'])
            if text != norm(want):
                bad.append('%s: the conversion shown for %s, “%s”, is not the book’s figure times the factor (“%s”)' % (rel, ref, text[:70], want[:90]))
        frame = map_rule.pick_frame([f['area'] for f in bm['fills']])
        for fid, text in page.of('data-frame'):
            if fid != frame['id'] or text != norm(map_rule.frame_words([f['area'] for f in bm['fills']], frame)):
                bad.append('%s: the frame shown, “%s”, is not the one the rule picks (%s)' % (rel, text, frame['name']))
        why = {n['fact']: n['why'] + '.' for n in bm['not_drawn']}
        for fid, text in page.of('data-mapnote'):
            if text != norm(why.get(fid, '')):
                bad.append('%s: the map note at %s, “%s”, is not the reason in the bird’s map list' % (rel, fid, text[:60]))
            elif reasons.get((b.name, fid), ('', ''))[0] != text:
                bad.append('%s: the reason “%s” at %s has not been given to a second reader as it stands' % (rel, text[:60], fid))
            elif reasons[(b.name, fid)][1] != 'true':
                bad.append('%s: the second reader’s last word on the reason “%s” at %s is “%s”' % (rel, text[:60], fid, reasons[(b.name, fid)][1]))
        figs = {f['figure']: f for f in figures_of(b)}
        for fig, text in page.of('data-credit'):
            f = figs.get(fig, {})
            own = [norm(f.get(k, '')) for k in ('credit', 'note') if f.get(k)]
            ground = norm('Public domain: ' + make.FIGURES[fig]['ground']['says'].split(';')[0] + '.') if fig in make.FIGURES else None
            if text not in own and text != ground:
                bad.append('%s: the line “%s” at the picture %s is neither the spec’s nor the ground of the picture’s record' % (rel, text[:60], fig))
            elif text in own and not make.picture_agrees(fig, text):
                bad.append('%s: the line “%s” at the picture %s has not been held against the picture by a second reader' % (rel, text[:60], fig))
        for fig, alt in page.alts:
            if alt != norm(figs.get(fig, {}).get('alt', '')):
                bad.append('%s: the picture %s is described as “%s”; the spec says otherwise' % (rel, fig, alt[:60]))
            elif not make.picture_agrees(fig, alt):
                bad.append('%s: the description “%s” of the picture %s has not been held against the picture by a second reader' % (rel, alt[:60], fig))
        if len(page.alts) != len(figs):
            bad.append('%s: %d pictures on the page, %d in the spec' % (rel, len(page.alts), len(figs)))
        forms = {'naturalearth': {make.MAP_LINE, make.MAP_SHAPES_LINE}, 'wikidata': {make.wikidata_line(b.facts)},
                 'site': {make.SITE_LINE, make.MAP_DRAWS_NO_BORDERS}}
        # 15. the box “About this map” begins with the ruled sentence, word for word, and the page holds it once
        raw = slurp(os.path.join(out, rel))
        box = re.search(r'<div popover id="p-%s-map"[^>]*>(?:\s*<button\b[^>]*>[^<]*</button>)?\s*<(\w+)\b([^>]*)>([^<]*)' % re.escape(b.slug), raw)
        first = norm(html.unescape(box.group(3))) if box else None
        if box is None or first != norm(MAP_BOX_BEGINS) or 'data-source="site"' not in box.group(2):
            bad.append('%s: the box “About this map” does not begin with the ruled sentence “%s”; it begins “%s”'
                       % (rel, MAP_BOX_BEGINS, (first or 'with no text')[:140]))
        elif (box.group(1), box.group(2)) != ('p', ' class="mapnote" data-source="site"'):
            bad.append('%s: the ruled sentence of the box “About this map” does not stand in <p class="mapnote" data-source="site"> '
                       'and nothing more, but in <%s%s>: a reader may not see it' % (rel, box.group(1), box.group(2)[:120]))
        if [norm(t) for w, t in page.of('data-source') if w == 'site'].count(norm(MAP_BOX_BEGINS)) != 1:
            bad.append('%s: the ruled sentence of the box “About this map” stands %d times on the page, not once'
                       % (rel, [norm(t) for w, t in page.of('data-source') if w == 'site'].count(norm(MAP_BOX_BEGINS))))
        if not any(f['kind'] == 'wikidata' for f in b.facts):      # a page that shows no figure of Wikidata says what Wikidata gave for a weight, as its note under “How heavy” tells it
            looked = next((f['looked'] for f in b.facts if f['kind'] == 'none' and f['id'] == 'weight'), '')
            wings = next((f['looked'] for f in b.facts if f['kind'] == 'none' and f['id'] == 'span'), '')
            weight = 'none' if looked.endswith(': no mass.') and 'Wikidata' in looked else 'grown' if looked.endswith('; none of a grown bird.') and 'Wikidata' in looked else None
            if 'Wikidata' not in wings:                # read for a weight only
                forms['wikidata'] = {{'none': make.WIKIDATA_LINE_NONE, 'grown': make.WIKIDATA_LINE_NONE_GROWN}.get(weight)}
            else:                                      # the note under “Wings spread” says Wikidata was read for a wingspan too: the line names both
                span = 'none' if wings.endswith(': no wingspan.') else 'held back' if ': one wingspan, ' in wings[wings.find('Wikidata'):] else None
                forms['wikidata'] = {make.WIKIDATA_LINES_BOTH.get((weight, span))}
                if not all(x.startswith('Also read, for a weight and a wingspan: ') and '“Wings spread”' in x for x in forms['wikidata'] if x):
                    bad.append('%s: the line of the sources on Wikidata does not name the wingspan, which the note under “Wings spread” says was read for' % rel)
            if None in forms['wikidata']:
                bad.append('%s: the page shows no figure of Wikidata’s; no “read for it, and not found” note under “How heavy” ends in what Wikidata gave for a weight, '
                           'or the note under “Wings spread” names Wikidata and does not end in what it gave' % rel)
        elif b.sheet == make.SHEET_LONG:           # a page that shows a figure of Wikidata says so in its sources
            forms['wikidata'] = {make.WIKIDATA_LINE_USED}
        elif 'wikidata' in b.spec['built']['weight'] and b.wd_read is not None:
            forms['wikidata'] = {make.wd_sources_line(b.wd_read, b.spec['built']['weight']['wikidata'])}
        icons = sorted({make.ICONS[t['icon']]['author'] for t in b.spec['eats'].get('tiles', [])})
        if icons:                                         # a page with no food found shows no icon and names no maker
            forms['icons'] = {'Food icons by %s, from game-icons.net, licence CC BY 3.0; shown in the page’s ink.' % ' and '.join(icons)}
        # Wikidata's figures: every line the page shows of one is made again from the record, which was held against the item page above
        # a figure of page/wikidata-figures.json: every line about it is the list's, and a second reader has held it against the item page
        for key, text in page.of('data-wikidata') if b.wd_read is None else []:
            fid, field = key.split(':', 1)
            f = next((x for x in b.facts if x['id'] == fid and x['kind'] == 'wikidata' and x['held'] == 'list'), None)
            want = f and f['wikidata'].get('item_line' if field == 'item' else field)
            if not want or text != norm(want):
                bad.append('%s: the line “%s” at %s is not the one of page/wikidata-figures.json' % (rel, text[:60], key))
                continue
            got = wd_lines.get((b.name, f['wikidata']['key'], field))
            if not got or norm(got[0]) != text:
                bad.append('%s: the line “%s” at %s has not been given to a second reader as it stands' % (rel, text[:60], key))
            elif got[1] != 'true':
                bad.append('%s: the second reader’s last word on the line “%s” at %s is “%s”' % (rel, text[:60], key, got[1]))
        wd_want = {}
        for f in b.facts:
            if f['kind'] == 'wikidata' and f['held'] == 'record':
                key, wb = f['wikidata'], make.WD['birds'][b.name]
                fig = wb['figures'][key]
                wd_want.update({key + ':record': wikidata_hold.record_line(wb, fig), key + ':conv': wikidata_hold.conv_line(fig),
                                key + ':work': wikidata_hold.work_line(fig, make.WD['works']), key + ':whose': wikidata_hold.whose(fig),
                                key + ':cites': wikidata_hold.cites(fig, make.WD['works'])})
        for key, text in page.of('data-wd'):
            if not wd_want.get(key) or text != norm(wd_want[key]):
                bad.append('%s: the line “%s” at Wikidata’s figure %s is not made from the record of the item page' % (rel, text[:70], key))
        # 12. a passage over a page break is cited by every page its words stand on
        boxes, strict = {}, {}                             # how many boxes show a passage; the citations worked out anew, per work
        for ref, _ in page.of('data-passage'):
            boxes[ref] = boxes.get(ref, 0) + 1

        def stands_on(e, only=None):
            """The pages and leaves of an entry's parts, in order, each once; of the words `only` where they are given."""
            full, pos, pages, leaves = make.words(e), 0, [], []
            i = full.find(only) if only is not None else 0
            j = i + len(only) if only is not None else len(full)
            for part in e['parts']:
                a = full.find(part['text'], pos)
                pos = a + len(part['text'])
                if a < j and pos > i:
                    if str(part['page']) not in pages:
                        pages.append(str(part['page']))
                    if part['leaf'] not in leaves:
                        leaves.append(part['leaf'])
            return pages, leaves

        if not b.spec.get('cite_every_page'):
            for ref in boxes:
                if len(stands_on(b.entry(ref))[0]) > 1:
                    bad.append('%s: the passage %s runs over a page break (%s) and would be cited by its first page only: the spec must say "cite_every_page"'
                               % (rel, ref, pages_cited(stands_on(b.entry(ref))[0])))
        else:
            tied = {}
            for t in page.ties:
                tied.setdefault((t['attr'], 'a' if t['tag'] == 'a' else 'cite', t['value']), []).append(t)
            for ref, n in boxes.items():
                e = b.entry(ref)
                pages, leaves = stands_on(e)
                w = make.work_of(e['volume'])
                want = norm(make.cite_long(e['volume'], pages_cited(pages)))
                strict.setdefault(w, set()).add(want)
                if [t['text'] for t in tied.get(('data-of', 'cite', ref), [])] != [want] * n:
                    bad.append('%s: the passage %s stands on %s; the line under it does not say so in each of its %d boxes (%s)'
                               % (rel, ref, make.page_word(pages_cited(pages)), n, '; '.join(t['text'][-22:] for t in tied.get(('data-of', 'cite', ref), [])) or 'no line is tied to it'))
                page_of = {part['leaf']: str(part['page']) for part in reversed(e['parts'])}
                if len(leaves) > 1:
                    links = [(make.page_word(page_of[leaf]), reader_url(e['volume'], leaf)) for leaf in leaves]
                    strict[w] |= {x for x, _ in links}
                else:
                    links = [('See the page in the scan', reader_url(e['volume'], leaves[0]))]
                if [(t['text'], t['href']) for t in tied.get(('data-of', 'a', ref), [])] != links * n:
                    bad.append('%s: the links under the passage %s do not open the pages of the scan it stands on (%s)'
                               % (rel, ref, ', '.join('%s: %s' % x for x in links)))
            for fid, _ in page.of('data-mapnote'):         # a place listed as not drawn: the page its own words stand on
                r = next((x for x in mine if x['fact'] == fid), None)
                if not r:
                    continue
                e = b.entry(r['entry'])
                pages, _ = stands_on(e, r['shown'])
                want = norm('(' + make.cite_short(e['volume'], make.page_word(pages_cited(pages))) + ')')
                strict.setdefault(make.work_of(e['volume']), set()).add(want)
                if [t['text'] for t in tied.get(('data-at', 'cite', fid), [])] != [want]:
                    bad.append('%s: the words “%s” stand on %s of the book; the list of what is not drawn cites %s'
                               % (rel, r['shown'][:50], make.page_word(pages_cited(pages)), '; '.join(t['text'] for t in tied.get(('data-at', 'cite', fid), [])) or 'nothing tied to them'))
            for r in mine:
                if r['kind'] in ('none', 'wikidata'):
                    continue
                if r['printed_page'] != ','.join(stands_on(b.entry(r['entry']))[0]):
                    bad.append('%s %s: FACTS.tsv gives the page %s for the passage %s, which stands on %s'
                               % (rel, r['fact'], r['printed_page'], r['entry'], ','.join(stands_on(b.entry(r['entry']))[0])))
        # 14. a food or a name that the book gives of the genus or of one form says so where it stands: in a line of its
        #     own under it, or in one line under the foods, or under one book's names, where the spec says that all of them
        #     are said of the same form ("whose" on "eats", or on the book's row of names). The lines are counted on the page.
        need = {}
        foods = [t for t in b.spec['eats'].get('tiles', []) if isinstance(t.get('word'), dict) and 'word' in t['word'] and b.entry(t['word']['word']).get('of')]
        for t in foods:
            where = 'under a food icon (%s)' % t['word']['id']
            if b.spec['eats'].get('whose'):
                where = 'under the foods'
            if where not in need.setdefault(t['word']['word'], []):
                need[t['word']['word']].append(where)
        for k, row in enumerate(b.spec['names'].get('list', [])):
            for x in row['names']:
                if 'word' in x and b.entry(x['word']).get('of'):
                    where = 'under the names of the book’s row %d' % (k + 1) if row.get('whose') else 'in the list of names (%s)' % x['id']
                    if where not in need.setdefault(x['word'], []):
                        need[x['word']].append(where)
        for ref, places in need.items():
            line = 'The book says this %s.' % b.entry(ref)['of']
            if sum(1 for k, text in page.of('data-whose') if ref in k.split(' ') and text == line) < boxes.get(ref, 0) + len(places):
                bad.append('%s: the book says it %s; the page does not say so %s' % (rel, b.entry(ref)['of'], ' and '.join(places)))
        for f in b.facts:
            for ref in f['refs']:
                e = b.entry(ref)
                w = make.work_of(e['volume'])
                work = make.WORKS[w]
                if w not in forms:
                    when = '%s, %s' % (work['place'], work['year']) + ('' if str(work['published']) in work['year'] else ' (the copy scanned is dated %d)' % work['published'])
                    pages = re.sub(r'^pp\. ', 'Pages ', re.sub(r'^p\. ', 'Page ', b.pages_of(w)))
                    forms[w] = {work['year'], work['cite'], '%s, %s' % (work['cite'], work['year']), '%s, %s. %s. %s.' % (work['author'], work['title'], when, pages)}
                forms[w] |= {make.cite_long(e['volume'], e.get('page')), '(' + make.cite_short(e['volume'], e.get('page')) + ')'}
        for w in b.spec['works']:
            forms.setdefault(w, set()).add('%s, %s' % (make.WORKS[w]['cite'], make.WORKS[w]['year']))
        for w in strict:                                  # the citations of a page that cites every page, worked out above
            forms.setdefault(w, set()).update(strict[w])
        for w, text in page.of('data-source'):
            if w not in forms:
                bad.append('%s: the source %s is not listed' % (rel, w))
            elif text not in {norm(x) for x in forms[w]}:
                bad.append('%s: the line “%s” under the source %s is not made from the lists' % (rel, text[:70], w))
        want_words = norm(map_rule.text_alternative(bm))
        # a ring bears the name of a filled area, or, in a filled sub-region, of the country the rule rings there
        ring_names = {map_rule.areas()[f['area']]['name'] for f in bm['fills']} | {m['name'] for m in map_rule.resolved(bm)['markers']}
        for i, text in page.svg_titles:
            if i == 'map-%s-t' % b.slug:
                if text != want_words:
                    bad.append('%s: the map’s words for a screen reader are not what the rule makes of the bird’s list' % rel)
            elif text not in ring_names:
                bad.append('%s: a ring on the map is named “%s”, which is no area the bird fills' % (rel, text))
        if not any(i == 'map-%s-t' % b.slug for i, _ in page.svg_titles):
            bad.append('%s: the map has no words for a screen reader' % rel)
        for ref, end, style, part, at in page.bars:
            faint = None                               # whether the bar is to be drawn faint by its own style
            if b.sheet == make.SHEET_LONG:             # two figures: a bar to each, which says to which; a line may be Wikidata's figure
                if ref.startswith('wikidata:'):
                    w = (make.WIKIDATA_FIGURES.get(b.name) or {}).get(ref[9:])
                    two, e = ([float(re.match(r'[0-9.]+', w['value']).group(0))] if w and w['unit'] == 'centimetre' else [-1.0]), {'unit': 'cm'}
                else:
                    e = b.entry(ref)
                    two = make.figures_of(e['conversion']['value'] if e.get('conversion') else e['value'])
                if len(two) > 1 and at not in ('smaller', 'larger') or len(two) == 1 and at:
                    bad.append('%s: the bar of %s does not say rightly which of the book’s figures it is drawn to (“%s”)' % (rel, ref, at))
                if len(two) > 1 and sorted(x[4] for x in page.bars if x[0] == ref) != ['larger', 'smaller']:
                    bad.append('%s: the figure of %s has two ends; the page does not draw one bar to each' % (rel, ref))
                amount = max(two) if at == 'larger' else min(two)
                if part:
                    amount = None
            elif b.sheet is None:                      # two figures: a faint bar to the greater, a full one to the lesser
                e = b.entry(ref)
                amount = make.ends_of(e['conversion']['value'] if e.get('conversion') else e['value'])
                if isinstance(amount, tuple):
                    amount = {'lower': amount[0], 'upper': amount[1]}.get(part)
                    if sorted(x[3] for x in page.bars if x[0] == ref) != ['lower', 'upper']:
                        bad.append('%s: the range %s is not drawn as its two ends' % (rel, ref))
                elif part:
                    amount = None
                if at:
                    amount = None
                faint = part == 'upper'
            else:                                      # two figures: one bar, to the larger
                e = b.entry(ref)
                amount = float(e['conversion']['value'].split('–')[-1]) if e.get('conversion') else float(e['value'].replace('·', '.'))
                if part or at:
                    amount = None
            m = re.fullmatch(r'width:([0-9.]+)%(;opacity:\.45)?', style.strip())
            ends = [100] if e['unit'] == 'per cent' else make.AXIS_ENDS
            if (amount is None or not m or bool(m.group(2)) != bool(faint) or not end or float(end) not in ends
                    or abs(float(m.group(1)) - 100.0 * amount / float(end)) > 0.006):
                bad.append('%s: the bar of %s is drawn “%s” on a ruler that ends at %s; its number is %s' % (rel, ref, style, end, amount))
        firsts = set()
        for r in mine:
            ws_ = r['shown'].split()
            firsts.add(norm('Where this is from: ' + ' '.join(ws_[:7]) + ('…' if len(ws_) > 7 else '')))
        for name in page.names:
            if name not in approved and name not in firsts:
                bad.append('%s: the name “%s” for a screen reader is neither a label nor the first words of a statement' % (rel, name[:70]))
        # 4. a plain sentence has been read by a second reader as it stands today, against its passages as they stand today
        for fid in sorted({r['fact'] for r in mine if r['kind'] == 'say'}):
            mine_f = [r for r in mine if r['fact'] == fid]
            got = readings.get((b.name, fid))
            if not got:
                bad.append('%s %s: the plain sentence “%s” has never been given to a second reader' % (rel, fid, mine_f[0]['shown'][:60]))
            elif norm(got[0]) != norm(mine_f[0]['shown']) or sorted(norm(x) for x in got[1]) != sorted(norm(r['passage']) for r in mine_f):
                bad.append('%s %s: the plain sentence “%s” or its passages have changed since a second reader last read them' % (rel, fid, mine_f[0]['shown'][:60]))
            elif got[2] != 'nothing more':
                bad.append('%s %s: the second reader’s last word on “%s” is “%s”' % (rel, fid, mine_f[0]['shown'][:60], got[2]))
        # 7. the page is what the generator makes
        on_disk = slurp(os.path.join(out, rel))
        if on_disk != made:
            for k, x, y in places_that_differ(on_disk, made):
                bad.append('%s: the page is not what the generator makes of the data and the specs today; at character %d the page has “%s”, the generator makes “%s”'
                           % (rel, k, re.sub(r'\s+', ' ', x), re.sub(r'\s+', ' ', y)))
    return bad


def places_that_differ(page, made, most=12, same=24, reach=600):
    """Every place where two texts part, with what each has there: [(character of the page, page's words,
    generator's words)]. After a difference the two are read on from the nearest place where `same`
    characters agree again; if there is none within `reach` characters, the rest is given as one place."""
    out, i, j = [], 0, 0
    while len(out) < most:
        n = next((k for k, (x, y) in enumerate(zip(page[i:], made[j:])) if x != y), None)
        if n is None:
            if len(page) - i != len(made) - j:
                n = min(len(page) - i, len(made) - j)
                out.append((i + n, page[i + n:i + n + 50], made[j + n:j + n + 50]))
            break
        i, j = i + n, j + n
        hit = None
        for total in range(1, 2 * reach):
            for da in range(max(0, total - reach), min(total, reach) + 1):
                db = total - da
                x = page[i + da:i + da + same]
                if x and x == made[j + db:j + db + same]:
                    hit = (da, db)
                    break
            if hit:
                break
        if not hit:
            out.append((i, page[i:i + 50], made[j:j + 50]))
            break
        out.append((i, page[i:i + hit[0]][:80], made[j:j + hit[1]][:80]))
        i, j = i + hit[0], j + hit[1]
    return out


class TheRecord(unittest.TestCase):
    def test_no_statement_is_without_its_record(self):
        bad = problems(OUT)
        self.assertEqual(bad, [], '\n' + '\n'.join(bad))

    def test_the_pictures_texts_were_read_against_the_pictures(self):
        for b in birds():
            for f in figures_of(b):
                for k in ('alt', 'credit', 'note'):
                    if f.get(k):
                        self.assertTrue(make.picture_agrees(f['figure'], f[k]), '%s: “%s” (%s of %s)' % (b.name, f[k], k, f['figure']))

    def test_the_data_behind_the_pages_is_proved(self):
        for name in make.BIRDS + ['_compare']:
            refused = prove_file(os.path.join(WS, 'data', name + '.json'))
            self.assertEqual(refused, [], '%s: %s' % (name, refused))

    def test_the_named_files_are_the_listed_files(self):
        rows = rows_of(OUT)
        seen = {}
        for r in rows:
            for names, hashes in ((r['text_layer_file'], r['text_layer_sha256']), (r['page_picture'], r['page_picture_sha256'])):
                for name, h in zip(names.split(), hashes.split()):
                    seen[name] = h
        self.assertGreater(len(seen), 10)
        for name, h in sorted(seen.items()):
            with open(source_path(name), 'rb') as f:
                self.assertEqual(hashlib.sha256(f.read()).hexdigest(), h, name)
            self.assertEqual(make.FILES[name]['sha256'], h, name)

    def test_every_statement_kind_is_on_the_pages(self):
        kinds = {r['kind'] for r in rows_of(OUT)}
        self.assertEqual(kinds - {'wikidata'}, {'say', 'quote', 'word', 'number', 'none'})

    def test_each_page_has_three_to_five_fun_facts_and_a_map(self):
        for b in birds():
            self.assertTrue(3 <= len(b.spec['funfacts']) <= 5, b.name)
            self.assertTrue(6 <= len(b.spec['funfacts']) + len(b.spec['candidates']) <= 9, b.name)
            page = slurp(os.path.join(OUT, 'mock', b.slug + '.html'))
            self.assertEqual(page.count('<svg id="map-%s"' % b.slug), 1)
            self.assertNotIn('<script', page)
            self.assertIsNone(re.search(r'(?:src|href)="(?!data:|https://archive\.org/details/|https://www\.wikidata\.org/wiki/Q\d+"|#)', page), 'the page points at something outside itself')


class ChangedCopiesAreRefused(unittest.TestCase):
    def changed(self, change):
        scratch = os.path.join(WS, 'tmp')
        os.makedirs(scratch, exist_ok=True)
        d = tempfile.mkdtemp(prefix='facts-', dir=scratch)
        try:
            shutil.copytree(os.path.join(OUT, 'mock'), os.path.join(d, 'mock'))
            shutil.copy(os.path.join(OUT, 'FACTS.tsv'), d)
            shutil.copy(os.path.join(OUT, 'PAGE-TEXTS.tsv'), d)
            change(d)
            return problems(d)
        finally:
            shutil.rmtree(d)
            if not os.listdir(scratch):
                os.rmdir(scratch)

    def edit(self, path, old, new, count=1):
        s = slurp(path)
        self.assertIn(old, s)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(s.replace(old, new, count))

    def sub(self, path, pattern, new):
        """Changes the first place of a page that the pattern finds; the pattern keeps what stands before it in group 1."""
        s = slurp(path)
        self.assertIsNotNone(re.search(pattern, s), pattern)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(re.sub(pattern, lambda m: m.group(1) + new, s, count=1))

    def refused(self, page, pattern, new, *said):
        bad = self.changed(lambda d: self.sub(os.path.join(d, 'mock', page), pattern, new))
        self.assertTrue(any(all(x in line for x in said) for line in bad), bad)

    def test_a_line_taken_out_of_the_record(self):
        def change(d):
            lines = slurp(os.path.join(d, 'FACTS.tsv')).split('\n')
            keep = [x for x in lines if not x.startswith('Anarhynchus frontalis\tmock/wrybill.html\tFun facts\tff2\t')]
            self.assertEqual(len(lines) - len(keep), 1)
            with open(os.path.join(d, 'FACTS.tsv'), 'w', encoding='utf-8') as f:
                f.write('\n'.join(keep))
        bad = self.changed(change)
        self.assertTrue(any('ff2' in x and 'has no line in FACTS.tsv' in x for x in bad), bad)

    def test_a_word_changed_in_a_statement(self):
        bad = self.changed(lambda d: self.edit(os.path.join(d, 'mock', 'wrybill.html'), 'Its bill curves to the right.', 'Its bill curves to the left.'))
        self.assertTrue(any('ff1' in x and 'its record says' in x for x in bad), bad)

    def test_a_sentence_added_outside_every_mark(self):
        bad = self.changed(lambda d: self.edit(os.path.join(d, 'mock', 'peregrine-falcon.html'), '<ol class="facts">', '<p>It is the fastest bird in the world.</p><ol class="facts">'))
        self.assertTrue(any('outside every mark' in x and 'fastest' in x for x in bad), bad)

    def test_a_passage_changed_in_the_record(self):
        bad = self.changed(lambda d: self.edit(os.path.join(d, 'FACTS.tsv'), 'one of which is placed in each hole', 'two of which are placed in each hole'))
        self.assertTrue(any('is not the passage of the data' in x for x in bad), bad)


    # ---- the seven changes of the second reading, which the test let through before, and two more ----
    def test_a_legend_note_changed(self):
        self.refused('wrybill.html', r'(data-fact="map2w">)[^<]*', 'it nests there every summer, in flocks of thousands', 'map2w', 'its record says')

    def test_a_line_under_a_picture_changed(self):
        self.refused('wrybill.html', r'(<figcaption>.*?<span data-credit="[^"]*">)[^<]*', 'Painted from life in 1888 by the author himself.',
                     'Painted from life', 'neither the spec’s nor the ground')

    def test_a_read_and_not_found_note_changed(self):
        self.refused('wrybill.html', r'(data-looked="span">)[^<]*', 'gives a wingspan of 40 cm.', 'what was read for span', 'is not what its record says')

    def test_a_conversion_changed(self):
        self.refused('wrybill.html', r'(data-conv="[^"]*">[^<]*?so )[^<]*', '8 × 2.54 = 99 cm.', 'the conversion shown', 'is not the book’s figure times the factor')

    def test_a_line_of_the_sources_changed(self):
        self.refused('wrybill.html', r'(<li data-source="site">)[^<]*', 'It is the rarest bird in the world.', 'rarest bird', 'is not made from the lists')

    def test_a_line_of_the_sources_that_names_less_than_the_notes(self):
        # the Sri Lanka Frogmouth's notes say that Wikidata was read for a weight and for a wingspan; a line that names the weight only is refused
        self.refused('sri-lanka-frogmouth.html', r'(<li data-source="wikidata">)[^<]*', make.WIKIDATA_LINE_NONE,
                     'Also read, for a weight: Wikidata', 'is not made from the lists')

    def test_a_bar_made_wider(self):
        self.refused('wrybill.html', r'(class="r-bar" data-bar="[^"]*" data-end="[^"]*" style=")width:[0-9.]+%', 'width:90%', 'the bar of', 'width:90%')

    def test_a_picture_described_otherwise(self):
        self.refused('wrybill.html', r'(data-figure="[^"]*" alt=")[^"]*', 'A large red parrot on a branch.', 'A large red parrot', 'the spec says otherwise')

    def test_the_frame_named_otherwise(self):
        self.refused('wrybill.html', r'(data-frame="NZL">)[^<]*', 'Auckland (174° E to 176° E, 36° S to 38° S)', 'the frame shown', 'is not the one the rule picks')

    def test_the_first_sentence_of_the_map_box_in_other_words(self):
        self.refused('snow-bunting.html', r'(<p class="mapnote" data-source="site">)[^<]*', 'This map draws the borders as they stand today.',
                     'the box “About this map” does not begin with the ruled sentence', 'it begins “This map draws the borders')

    def test_the_first_sentence_of_the_map_box_hidden(self):
        self.refused('mountain-chickadee.html', r'(<p class="mapnote" data-source="site")>(?=This map draws no borders\.)', ' hidden>',
                     'the ruled sentence of the box “About this map” does not stand in <p class="mapnote" data-source="site"> and nothing more',
                     '<p class="mapnote" data-source="site" hidden>')

    def test_the_first_sentence_of_the_map_box_taken_out(self):
        def change(d):
            path = os.path.join(d, 'mock', 'eurasian-tree-sparrow.html')
            s = slurp(path)
            cut = '<p class="mapnote" data-source="site">%s</p>' % make.MAP_DRAWS_NO_BORDERS
            self.assertEqual(s.count(cut), 1)
            with open(path, 'w', encoding='utf-8') as f:
                f.write(s.replace(cut, ''))
        bad = self.changed(change)
        self.assertTrue(any('eurasian-tree-sparrow.html' in x and 'does not begin with the ruled sentence' in x for x in bad), bad)
        self.assertTrue(any('eurasian-tree-sparrow.html' in x and 'stands 0 times on the page' in x for x in bad), bad)

    def test_a_line_taken_out_of_the_record_of_other_texts(self):
        def change(d):
            lines = slurp(os.path.join(d, 'PAGE-TEXTS.tsv')).split('\n')
            keep = [x for x in lines if not x.startswith('mock/peregrine-falcon.html\talt\t')]
            self.assertEqual(len(lines) - len(keep), 1)
            with open(os.path.join(d, 'PAGE-TEXTS.tsv'), 'w', encoding='utf-8') as f:
                f.write('\n'.join(keep))
        bad = self.changed(change)
        self.assertTrue(any('has no line in PAGE-TEXTS.tsv' in x and 'alt' in x for x in bad), bad)

    def test_a_change_no_other_hold_names_is_still_refused(self):
        # the numbers under a ruler are approved labels; put 150 where 50 stands and only the last hold sees it
        bad = self.changed(lambda d: self.sub(os.path.join(d, 'mock', 'wrybill.html'), r'(<span class="t" style="left:100%" data-label>)50', '150'))
        self.assertTrue(any('is not what the generator makes' in x for x in bad), bad)


if __name__ == '__main__':
    unittest.main(verbosity=2)
