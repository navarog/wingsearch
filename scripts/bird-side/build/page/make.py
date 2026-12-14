#!/usr/bin/env python3
"""make.py: the pages of the bird side in the new layout, and the record of every statement on them.

    python3 -I make.py            writes, into the output folder: mock/<slug>.html, FACTS.tsv, PAGE-TEXTS.tsv,
                                  FACTS-SIDE-BY-SIDE.html, FUN-FACT-CANDIDATES.md,
                                  map/birds/<scientific name>.json, mock/measures.json

The output folder is `out` beside the workspace this folder stands in; in the copy that is handed over
inside that folder (build/page) it is the folder above `build`; MOCK_OUT_DIR names another.

What a page says comes from two places and no third: the proved data (../data/<scientific name>.json: every
passage copied out of a scan's text layer and proved by ../tools/proof.py) and the page's list of statements
(specs/<scientific name>.json). A statement is one of five kinds:

    say      a short plain sentence, tied to the passage or passages it rests on ("on")
    quote    words of a passage, exactly, with a mark where they begin or end inside the passage
    word     a word or a few of a passage, exactly (under an icon, on the map, in a list of names, a caption)
    number   a figure of the book, with its conversion (the data's own: the figure times a stated factor)
    none     that a thing was looked for and not found, with what was read

Every text the page shows is inside an element that says what it is: data-fact (a statement, one line or
more of FACTS.tsv), data-passage (a passage of the data, whole), data-source, data-credit, data-whose,
data-conv, data-numlabel, data-area, data-frame, data-mapnote, data-looked, data-card (made from the data,
from the lists of sources, by the map's rule, or written for this page and read a second time), or
data-label (the page's own words: headings, units, buttons; the list is labels-approved.txt). Every text
that is no statement and no label, the description of each picture and the map's words for a screen reader
included, goes through Bird.T() and so into PAGE-TEXTS.tsv, with what it is made from. A bar names the
entry it measures and the end of its ruler. test_facts.py holds the page to all of that.

Standard library only. No request. The pages are static: no script, everything inside the file.
"""
import base64
import csv
import glob
import hashlib
import html
import json
import os
import re
import unicodedata
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.dirname(HERE)
TOOLS = os.path.join(WS, 'tools')


def _out():
    """The folder the pages are written to: the one MOCK_OUT_DIR names; else `out` beside the workspace; else,
    when this tree is the copy handed over inside that folder (out/build), the folder above it."""
    if os.environ.get('MOCK_OUT_DIR'):
        return os.path.abspath(os.environ['MOCK_OUT_DIR'])
    up = os.path.dirname(WS)
    inside = os.path.isdir(os.path.join(up, 'mock')) and not os.path.isdir(os.path.join(up, 'out'))
    return up if inside else os.path.join(up, 'out')


OUT = _out()
sys.path.insert(0, TOOLS)
os.environ.setdefault('BIRD_MAP_DIR', os.path.join(OUT, 'map'))
import map_rule  # noqa: E402
import wikidata_hold  # noqa: E402  (a figure of Wikidata's held as a record: page/wikidata-records.json)

E = html.escape
FIRST = ['Anarhynchus frontalis', 'Falco peregrinus', 'Melanerpes formicivorus']
# the three first birds, then every other bird that has a page spec, by name
BIRDS = FIRST + sorted(f[:-5] for f in os.listdir(os.path.join(HERE, 'specs')) if f.endswith('.json') and f[:-5] not in FIRST)
# A page is written for page.css alone, or for page.css and one more sheet, which its spec names ("sheet"). The
# sheet decides how the page writes what the three first pages do not have: a figure with two ends, a figure with
# a word beside it, a page without a picture, the line of the sources about Wikidata.
SHEET_MORE = 'page-more.css'      # the figure fitted to its column; a range drawn to its larger figure
SHEET_LONG = 'page-long.css'      # the figure set smaller; a range drawn as two bars, the pale one to the larger figure
SHEET_FIT = 'page-fit.css'        # a large figure with two ends, or with words beside it, fitted to its column: after page-more.css, and on a page written for page.css alone that shows such a figure
SHEET_LINES = 'page-lines.css'    # the small line under a food or a name, the links to each page of a passage; on a page that needs them and is not written for page-more.css
SITE_COMMIT = 'a9ccdc7'
AXIS_ENDS = [25, 50, 100, 150, 200, 250, 300]          # cm; a ruler ends at the first of these that holds every bar
KIND_ORDER = ['lives', 'breeds', 'winters', 'all-year']
SECTIONS = [('fun', 'Fun facts'), ('eats', 'What it eats'), ('built', 'How it’s built'), ('lives', 'Where it lives'),
            ('names', 'The name'), ('sources', 'Sources')]


def slug_of(common):
    """The name of a page's file, made of the bird's English name on its card: small letters, the marks over a letter
    dropped (“Tūī”: tui; “Pūkeko”: pukeko), an apostrophe dropped (“Lewin’s Honeyeater”: lewins-honeyeater), every row
    of other characters one hyphen. One way, for the generator and for the packet a writer is given."""
    plain = unicodedata.normalize('NFKD', common).encode('ascii', 'ignore').decode('ascii')
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r'[’\']', '', plain.lower())).strip('-')


def slug_as_landed(common):
    """How a page's file was named before the fourth build: each row of characters outside a to z and 0 to 9 made one
    hyphen, a letter with a mark over it among them (“Pūkeko”: p-keko; “Kākāpō”: k-k-p). Kept for one thing: a page that
    has landed under such a name keeps it (name_of_page)."""
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r'[’\']', '', common.lower())).strip('-')


def landed_names(folder=None):
    """The names under which pages have landed: read from the lists of landed pages (page/sections/landed/*.sha256, a line
    “<SHA-256>  sections/<name>.html” a page)."""
    folder = folder or os.path.join(HERE, 'sections', 'landed')
    names = set()
    for n in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if n.endswith('.sha256'):
            with open(os.path.join(folder, n), encoding='utf-8') as f:
                names.update(m.group(1) for m in (re.match(r'[0-9a-f]{64}  sections/([^/]+)\.html$', line.rstrip('\n')) for line in f) if m)
    return names


def name_of_page(common, landed=None):
    """The name of a bird's page: the one way (slug_of), but for a page that has landed under the name the old way gave
    it. No page already made gets another name; every other page is named the one way."""
    was = slug_as_landed(common)
    return was if was != slug_of(common) and was in (landed_names() if landed is None else landed) else slug_of(common)


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


import lists  # noqa: E402  (tools/lists.py: each list is the shared one of the twenty with the files later birds added)
WORKS = lists.works()
BOOKS = lists.books()
FILES = lists.sources()
SIGNED = lists.signed_leaves()                  # {(volume, leaf): who signed the account on the leaf}, where the leaf's record names another hand
FIGURES = lists.figures_made()
ICONS = read_json(os.path.join(HERE, 'icons.json'))['icons']
COMPARE = read_json(os.path.join(WS, 'data', '_compare.json'))
PICTURES_READ = lists.pictures_read()

# Wikidata's figures are held in one of three ways, and a page shows a figure in the way it is held:
#   WD                 page/wikidata-records.json (tools/wikidata_hold.py): per bird the statements taken, and the works they cite
#   WIKIDATA_FIGURES   page/wikidata-figures.json (tools/wikidata_figures.py): per bird the figures, with the lines the page shows
#   wikidata_of(name)  data/wikidata/<scientific name>.json (tools/wikidata_weight.py): what was read on the bird's item page
WD = wikidata_hold.load(HERE)
_WF = os.path.join(HERE, 'wikidata-figures.json')
WIKIDATA_FIGURES = read_json(_WF)['figures'] if os.path.exists(_WF) else {}
WIKIDATA_UNITS = {'gram': 'g', 'centimetre': 'cm'}
# The note under “How heavy” where no weight was found, the same sentence on every page (ruled 5 Dec 2026); the second
# form is for a page that rests on more than one book.
NO_WEIGHT = 'The book we read for this bird gives no weight in its account of it.'
NO_WEIGHT_BOOKS = 'The books we read for this bird give no weight in their accounts of it.'
# The sources' line on Wikidata, on a page that does show a figure of Wikidata's (a page written for page-more.css)
WIKIDATA_USED_LINE = ('From Wikidata (CC0), not from a book: %s. The page says so beside the figure; the “i” there shows Wikidata’s record '
                      'and the work it cites, which we have not read.')
# the same place on a page written for page-long.css: one line where a figure is Wikidata's, one where none is
WIKIDATA_LINE_USED = ('Also read, for a weight and a wingspan: Wikidata (CC0). Where a figure of this page is Wikidata’s and not a book’s, '
                      'the page says so beside it, with what Wikidata cites for it.')
# the same place on every page that shows no figure of Wikidata's (ruled 5 Dec 2026): the first where Wikidata has no
# mass for the bird, the second where the one it has is a weight at birth
WIKIDATA_LINE_NONE = ('Also read, for a weight: Wikidata (CC0). It gives none for this bird; the “i” under “How heavy” says when it was read. '
                      'No statement of this page rests on it.')
WIKIDATA_LINE_NONE_GROWN = ('Also read, for a weight: Wikidata (CC0). It gives none of a grown bird; the “i” under “How heavy” says what it gives '
                            'and when it was read. No statement of this page rests on it.')
# and where the note under “Wings spread” says that Wikidata was read for a wingspan too: by what it gave for the weight
# ('none', 'grown') and for the wingspan ('none'; 'held back': one that the page does not show)
WIKIDATA_LINES_BOTH = {
    ('none', 'none'): ('Also read, for a weight and a wingspan: Wikidata (CC0). It gives neither for this bird; the “i” under “How heavy” and '
                       'the “i” under “Wings spread” say when it was read. No statement of this page rests on it.'),
    ('grown', 'none'): ('Also read, for a weight and a wingspan: Wikidata (CC0). It gives no weight of a grown bird and no wingspan; the “i” '
                        'under “How heavy” and the “i” under “Wings spread” say what it gives and when it was read. No statement of this page '
                        'rests on it.'),
    ('grown', 'held back'): ('Also read, for a weight and a wingspan: Wikidata (CC0). It gives no weight of a grown bird, and a wingspan that '
                             'this page does not show; the “i” under “How heavy” and the “i” under “Wings spread” say what it gives and when '
                             'it was read. No statement of this page rests on it.'),
}
WIKIDATA_READ_NOTE = 'This site read Wikidata’s pages, not the paper itself.'


def wikidata_of(name):
    """What tools/wikidata_weight.py read on the bird's Wikidata item page; None when no such file is held."""
    path = os.path.join(WS, 'data', 'wikidata', name + '.json')
    return read_json(path) if os.path.exists(path) else None


def wd_statement(wd, key):
    """A weight of the bird's Wikidata file that may be shown, by its short id (m, f, a)."""
    return next(s for s in wd['mass'] if s.get('shown') and s.get('id') == key)


def wd_paper_words(paper):
    """A reference as its own Wikidata item describes it."""
    names = [a['name'] for a in paper['authors']]
    who = names[0] if len(names) == 1 else ', '.join(names[:-1]) + ' and ' + names[-1]
    where = paper['published_in'] + (' ' + paper['volume'] if paper['volume'] else '') + (' (%s)' % paper['issue'] if paper['issue'] else '')
    return '“%s”, by %s, %s, %s' % (paper['title'], who, where, paper['date'])


def wd_figure_line(wd, st):
    marks = '; '.join('%s: %s' % (q['property'], q['value']) for q in st['qualifiers'])
    return 'Wikidata’s item of the bird (%s) gives its mass as %s, and marks the figure: %s.' % (wd['item'], st['value'], marks)


def wd_reference_line(wd, st):
    out = []
    for ref in st['references']:
        for snak in ref:
            paper = wd['papers'].get(snak['qid'])
            if snak['pid'] == 'P248' and paper:
                out.append('%s (so Wikidata’s item of the paper, %s, describes it)' % (wd_paper_words(paper), snak['qid']))
            else:
                out.append('%s: %s' % (snak['property'], snak['value']))
    return 'Wikidata names its source: ' + '; '.join(out) + '.'


def wd_copy_line(wd):
    return 'Read on the copy of Wikidata’s page fetched on %s. Wikidata’s data is free for all (CC0).' % day_words(wd['page']['fetched'])


def wd_cell_line(wd, keys):
    """The line under the weights: whom Wikidata cites, in few words."""
    years = []
    for key in keys:
        for ref in wd_statement(wd, key)['references']:
            for snak in ref:
                paper = wd['papers'].get(snak['qid'])
                if paper and paper['date'].split()[-1] not in years:
                    years.append(paper['date'].split()[-1])
    return '%s Wikidata, which cites a paper of %s.' % ('Both weights are from' if len(keys) == 2 else 'From', ' and '.join(years))


def wd_sources_line(wd, keys):
    papers = []
    for key in keys:
        for ref in wd_statement(wd, key)['references']:
            for snak in ref:
                paper = wd['papers'].get(snak['qid'])
                if paper and wd_paper_words(paper) not in papers:
                    papers.append(wd_paper_words(paper))
    return 'Weight: Wikidata (CC0), item %s, which cites %s. %s' % (wd['item'], '; '.join(papers), WIKIDATA_READ_NOTE)


def day_words(stamp):
    months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    return '%d %s %s' % (int(stamp[8:10]), months[int(stamp[5:7]) - 1], stamp[:4])


def sex_named(label):
    """The sex a measure's label names: 'male', 'female', or None (the bird, or both sexes: “average of male and female”)."""
    words = set(re.findall(r'[a-z]+', label.lower()))
    if 'male' in words and 'female' in words:
        return None
    return 'female' if 'female' in words else 'male' if 'male' in words else None


def row_label(label, kind, name):
    """The label of a ruler row, made from the label of its entry in the data: whose length, whose wings."""
    sex = sex_named(label)
    if kind == 'span':
        return {'male': 'A male’s wings, spread', 'female': 'A female’s wings, spread', None: 'Its wings, spread'}[sex]
    return {'male': 'A male', 'female': 'A female', None: name}[sex]


SITE_LINE = 'Bars, rulers and the map are drawn by code from the numbers and places above. No picture on this page was made by a machine that draws.'
MAP_SHAPES_LINE = 'Shapes: Natural Earth, public domain.'
HOW_THE_MAP_IS_MADE = (
    'One map of the world serves every bird. A place is drawn when the book says the bird is there and its words hold the name of an area '
    'of a fixed set, or an older name of it. The whole area is then filled, also where the book means a part of it; the legend keeps the '
    'book’s own words. A word for the whole world fills the world. A limit (“south to …”), a direction, a river, or a place whose name is '
    'no area’s name is listed here and not drawn, even where it lies inside an area. The picture is cut to a frame of a fixed list: the '
    'one made for what is filled, or else the smallest that holds it. Two birds found in the same stretch of the world get the same frame.')
MAP_LINE = 'Map: shapes from Natural Earth, public domain; drawn by this site from the books’ words.'
# The first lines of the box “About this map”, the same sentence on every page (ruled 5 Dec 2026). The map base draws
# no line between two areas (../tools/map_rule.py; ../tools/test_page_maps.py holds it on every page).
MAP_DRAWS_NO_BORDERS = 'This map draws no borders. A filled area shows where the book places the bird, not whose land it is.'


def wikidata_none_line(facts):
    """The line of the sources on Wikidata on a page that shows no figure of it: what the note under “How heavy”
    says was found there for a weight and, where the note under “Wings spread” names Wikidata too, what that note
    says was found for a wingspan. None when the page has no note under “How heavy” that names Wikidata, or a
    note does not end in one of the findings the lines have words for."""
    def found(fid):
        looked = next((f['looked'] for f in facts if f['kind'] == 'none' and f['id'] == fid), '')
        return looked[looked.find('Wikidata'):] if 'Wikidata' in looked else ''
    weight, span = found('weight'), found('span')
    w = 'none' if weight.endswith(': no mass.') else 'grown' if weight.endswith('; none of a grown bird.') else None
    if not span:
        return {'none': WIKIDATA_LINE_NONE, 'grown': WIKIDATA_LINE_NONE_GROWN}.get(w)
    s = 'none' if span.endswith(': no wingspan.') else 'held back' if ': one wingspan, ' in span else None
    return WIKIDATA_LINES_BOTH.get((w, s))


def wikidata_line(facts):
    """The line of the sources on Wikidata where a page shows a figure of Wikidata's held in
    page/wikidata-records.json: a line that says which figure. None where it shows none."""
    props = []
    for f in facts:
        if f['kind'] == 'wikidata' and f['held'] == 'record':
            what = {'mass': 'the weight', 'wingspan': 'the wingspan', 'length': 'the length'}[wikidata_hold.PROPS[f['property']]]
            if what not in props:
                props.append(what)
    return (WIKIDATA_USED_LINE % ' and '.join(props)) if props else None


def picture_agrees(figure, text):
    """True when a second reader was given these exact words with this picture and found that they agree."""
    return any(r['figure'] == figure and r['text'] == text and r['agrees'] is True for r in PICTURES_READ)


def picture_reading(figure, text):
    """For PAGE-TEXTS.tsv: what the second reader of the pictures found for these exact words."""
    for r in PICTURES_READ:
        if r['figure'] == figure and r['text'] == text:
            return 'held against the picture by a second reader: ' + ('agrees' if r['agrees'] is True else 'DOES NOT AGREE')
    return 'NOT YET held against the picture by a second reader'


def words(entry):
    """The words of an entry as a page shows them: its parts, joined as the data says they join."""
    out = ''
    for k, part in enumerate(entry['parts']):
        joins = part.get('joins', '')
        if k == 0:
            out = part['text']
        elif 'word' in joins:
            out += part['text']
        elif joins:
            out += ' ' + part['text']
        else:
            out += ' … ' + part['text']
    return out


# one figure as a book prints it: 16.9, 5·6, 1,200, 4½, ½. A comma stands in it only as a comma of thousands, before three
# digits: “7,5” and “1,20” are no figures (a text layer that gives a point as a comma would pass ten times too large)
A_FIGURE = r'(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:[.·]\d+)?[½¼¾]?|[½¼¾])'
A_NUMBER = re.compile(r'\s*(%s)(?:\s*(?:–|\bto\b|\bor\b)\s*(%s))?\s*$' % (A_FIGURE, A_FIGURE))
PARTS_OF_ONE = {'½': 0.5, '¼': 0.25, '¾': 0.75}
NOT_A_NUMBER = ('the book’s number “%s” is not one figure, nor two joined by a dash, by “to” or by “or” (a figure is digits, with a point, a comma of thousands '
                'or one of ½ ¼ ¾): it cannot be worked with as a number; give the words as a quotation')


def printed_figures(value):
    """The figure, or the two figures, of a book's number, each as the book prints it: “16.9”; “5·6”; “4½”; “16.5–17.8”,
    “216 to 229” and “4 or 5” are two. None when the value is written another way."""
    m = A_NUMBER.match(str(value))
    return [g for g in m.groups() if g] if m else None


def figures_of(value):
    """The figure, or the two figures, of a number of the data as numbers (“16.9”, “16.5–17.8”, “216 to 229”, “4½”).
    A value that is no such number ends the run in a sentence that says so."""
    printed = printed_figures(value)
    if printed is None:
        raise SystemExit(NOT_A_NUMBER % value)
    return [float(x.rstrip('½¼¾').replace('·', '.').replace(',', '') or 0) + PARTS_OF_ONE.get(x[-1], 0) for x in printed]


def ends_of(value):
    """A figure as a number; a book's range ("15.9–17.1") as its two ends."""
    parts = figures_of(value)
    return parts[0] if len(parts) == 1 else (parts[0], parts[-1])


def text_layer(entry):
    return ' ¦ '.join(p['text_layer'] for p in entry['parts'])


def differences(entry):
    return '; '.join('%s → %s' % (d['text_layer'], d['scan']) for p in entry['parts'] for d in p.get('differences', []))


# How wide a figure stands, for page-more.css to fit it to its column.
# The advance of each sign in em, measured on 5 Dec 2026 in the browser on the page's own fonts: the heading
# face for the digits (with its letter-spacing), the text face for the small words beside them. A sign that is
# not listed counts as the widest. tools/figures.mjs measures the outcome at every width.
HEAD_EM = {'0': .525, '1': .334, '2': .422, '3': .437, '4': .451, '5': .451, '6': .422, '7': .407, '8': .422, '9': .437,
           '.': .187, '–': .334, '·': .319, ',': .231, '-': .348, ' ': .26}
TEXT_EM = {'a': .5, 'b': .591, 'c': .5, 'd': .591, 'e': .5, 'f': .273, 'g': .591, 'h': .545, 'i': .273, 'j': .313, 'k': .455, 'l': .227,
           'm': .773, 'n': .545, 'o': .545, 'p': .591, 'q': .591, 'r': .364, 's': .409, 't': .227, 'u': .545, 'v': .494, 'w': .722,
           'x': .449, 'y': .494, 'z': .494, ' ': .318}
SMALL_REM = 1.375                                 # the size of the small words beside a figure (page.css: .nb .n small)


def head_em(number):
    """The width of a number in the heading face, in em of its own size."""
    return sum(HEAD_EM.get(c, .525) for c in number) + .03


def text_rem(words_):
    """The width of small words beside a figure with their margin, in rem; nothing for no words."""
    return (sum(TEXT_EM.get(c, .773) for c in words_.lower()) * SMALL_REM + .375 + .06) if words_ else 0.0


UNNUMBERED = 'unnumbered page'                # what a data file says of a page that carries no number (tools/batch_choose.py read --page)


def page_word(page):
    return ('p. ' + page) if re.match(r'\d', str(page)) else str(page)


def work_of(volume):
    return BOOKS[volume]['work']


def signer_of(entry):
    """Who signed the account that the words of an entry are taken from, by the name the build's people have for that
    person; None where no record of its leaves names a signer. An account within a work may bear the signature of
    another hand than the work's writer (letters in brackets under the account). The record of the leaf says so
    (tools/lists.py, signed_leaves), and every credit of a passage of that leaf names the signer after the writer."""
    who = [SIGNED.get((entry['volume'], p['leaf'])) for p in entry['parts']]
    if not any(who):
        return None
    if len(set(who)) > 1:
        raise SystemExit('the passage “%s” stands on the leaves %s of %s, and the records of those leaves do not name one signer of its account (%s): an account '
                         'is signed by one hand, and each leaf it stands on says so or none does (tools/in/scans/%s/<leaf>.json, “%s”)'
                         % (entry.get('id'), ', '.join(str(p['leaf']) for p in entry['parts']), entry['volume'], ', '.join(str(x) for x in who), entry['volume'], lists.SIGNED_BY))
    return lists.people_doc()['people'][who[0]]['name']     # the people are read here alone: a copy without their list makes every other page


def signed(names, every=True):
    """What a credit says after the writer's name where another hand signed: under a passage, the signer of its account;
    in the list of sources, the signers of the accounts that the page cites of the work (`every`: each of them is signed)."""
    names = list(dict.fromkeys(n for n in names if n))
    if not names:
        return ''
    return ' (the account signed by %s)' % names[0] if len(names) == 1 and every else ' (with accounts signed by %s)' % ', '.join(names)


# (A page of the first layout rests on leaves of the shared list, which have no record of their own: no signer can be
# named for them, and the first layout's list of sources and its record are as they were.)


def cite_long(volume, page=None, signer=None):
    """Author, title, volume, year, page: the line under a passage. With the signer of the passage's account where
    another hand than the writer's signed it (signer_of): “John Gould (the account signed by …), The Birds of …”."""
    w = WORKS[work_of(volume)]
    vol = BOOKS[volume].get('volume')
    vol = '' if not vol or 'vol.' in w['title'] or 'part' in w['title'] else ', ' + (vol if not str(vol).isdigit() else 'vol. ' + str(vol))
    return '%s%s, %s%s, %s%s.' % (w['author'], signed([signer]), w['title'], vol, w['year'], (', ' + page_word(page)) if page else '')


def cite_short(volume, page=None):
    w = WORKS[work_of(volume)]
    return '%s, %s%s' % (w['cite'], w['year'], (', ' + page_word(page)) if page else '')


# A passage that runs over a page break. A page whose
# spec says "cite_every_page" cites every page its words stand on ("pp. 14–15") and links each page's scan;
# without the key a passage is cited by its first page, and the record test refuses the page.
def pages_of_parts(parts):
    """The printed pages the parts of an entry stand on, in their order, each once."""
    out = []
    for p in parts:
        if str(p['page']) not in out:
            out.append(str(p['page']))
    return out


def pages_word(pages):
    """'p. 14' of one page, 'pp. 14–15' of pages that follow one another, 'pp. 14, 17' of others; a page that
    carries no number is said in its own words (“unnumbered page”), without “p.” before it."""
    if len(pages) == 1:
        return page_word(pages[0])
    if all(p.isdigit() for p in pages) and [int(p) for p in pages] == list(range(int(pages[0]), int(pages[0]) + len(pages))):
        return 'pp. %s–%s' % (pages[0], pages[-1])
    if UNNUMBERED in pages:
        return ', '.join(page_word(p) for p in pages)
    return 'pp. ' + ', '.join(pages)


def part_spans(entry):
    """Where each part of an entry stands in words(entry): [(its first character, the one after its last, the part)]."""
    spans, at = [], 0
    for k, part in enumerate(entry['parts']):
        joins = part.get('joins', '')
        if k:
            at += 0 if 'word' in joins else 1 if joins else 3
        spans.append((at, at + len(part['text']), part))
        at += len(part['text'])
    return spans


def cited_page(entry, every, shown=None):
    """The page or pages to cite for an entry, or for the words `shown` of it: every page they stand on where
    the page's spec asks for that and there is more than one; else the entry's first page, as before."""
    if not every:
        return entry.get('page')
    parts = [p for _, _, p in part_spans(entry)]
    if shown is not None:
        i = words(entry).find(shown)
        if i < 0:
            raise SystemExit('“%s” is not in the entry %s' % (shown, entry.get('ref')))
        parts = [p for a, b, p in part_spans(entry) if a < i + len(shown) and b > i]
    pages = pages_of_parts(parts)
    return pages_word(pages) if len(pages) > 1 or shown is not None else entry.get('page')


class Bird:
    def __init__(self, name):
        self.name = name
        self.data = read_json(os.path.join(WS, 'data', name + '.json'))
        self.spec = read_json(os.path.join(HERE, 'specs', name + '.json'))
        self.slug = self.spec['slug']
        self.items = {i['id']: i for i in self.data['items']}
        self.headings = {h['id']: h for h in self.data['headings']}
        self.facts = []            # every statement of the page, in the order of the page
        self.ids = set()
        self.pops = []             # the popovers, written at the end of the page
        self.labels = set()
        self.section = ''
        self.blocks = []           # (section, words) of every short block, for the measures
        self.sentences = []
        self.texts = []            # every other text of the page that is not a label: for PAGE-TEXTS.tsv
        self.sheet = self.spec.get('sheet')        # the sheet the page is written for besides page.css (SHEET_MORE, SHEET_LONG), or none
        if self.sheet not in (None, SHEET_MORE, SHEET_LONG):
            raise SystemExit('%s: the spec names the sheet “%s”, which is none of this folder’s' % (name, self.sheet))
        self.extra = False         # the page shows something the three first pages do not have (page-more.css is then added)
        self.lines = False         # the page shows a small line under a food or a name, or links to each page of a passage (page-lines.css)
        self.wd_read = wikidata_of(name)           # what was read on the bird's item page, where a file of it is held
        self.fitted = None         # the widths of the large figure just written, where it is wider than a mock-up's
        self.fits = False          # the page shows such a figure (page-fit.css)

    # ---- the data ----
    def entry(self, ref):
        """An entry of the data by its reference: an item's id, H:<heading id>, C:<item of the shared file>."""
        if ref.startswith('W:'):               # a figure of Wikidata's (page/wikidata-*.json): for a bar on the ruler
            fig = WD['birds'][self.name]['figures'][ref[2:]]
            value, unit = wikidata_hold.shown(fig)
            return {'ref': ref, 'kind': 'wikidata', 'value': fig['value'], 'unit': fig['unit'], 'conversion': {'value': value, 'unit': unit}}
        if ref.startswith('H:'):
            e = dict(self.headings[ref[2:]], kind='heading')
        elif ref.startswith('CH:'):
            e = dict({h['id']: h for h in COMPARE['headings']}[ref[3:]], kind='heading')
        elif ref.startswith('C:'):
            e = dict({i['id']: i for i in COMPARE['items']}[ref[2:]])
        else:
            e = dict(self.items[ref])
        e['ref'] = ref
        if e['kind'] != 'heading' and not e.get('of'):
            hs = COMPARE['headings'] if ref.startswith('C:') else self.data['headings']
            head = {h['id']: h for h in hs}.get(e.get('heading'))
            if head and head.get('of'):
                e['of'] = head['of']
        return e

    def stretch(self, ref, a=None, b=None):
        """The words of an entry from `a` to the end of `b`, exactly, and whether that begins or ends inside it."""
        e = self.entry(ref)
        text = words(e)
        if a is None:
            cut = e.get('cut') or {}
            return text, bool(cut.get('start')), bool(cut.get('end'))
        i = text.find(a)
        j = text.find(b, i) if i >= 0 else -1
        if i < 0 or j < 0:
            raise SystemExit('%s: “%s” … “%s” is not in %s' % (self.name, a, b, ref))
        j += len(b)
        cut = e.get('cut') or {}
        return text[i:j], i > 0 or bool(cut.get('start')), j < len(text) or bool(cut.get('end'))

    # ---- labels and statements ----
    def L(self, text, tag='span', cls=''):
        self.labels.add(text)
        return '<%s%s data-label>%s</%s>' % (tag, (' class="%s"' % cls) if cls else '', E(text), tag)

    def T(self, mark, key, text, made_from, tag='span', cls='', inner=None, more=''):
        """A text that is no statement of its own and no label: made from the data, from a list, by the rule, or
        written for this page in its spec. It goes into the page under its mark and is noted for
        PAGE-TEXTS.tsv with where it comes from. `inner` is the HTML to show where that is not the plain text;
        `more` is further attributes of the element (which passage a citation belongs to, a link's address)."""
        self.texts.append({'mark': mark, 'key': key, 'text': text, 'made_from': made_from})
        return '<%s%s %s="%s"%s>%s</%s>' % (tag, (' class="%s"' % cls) if cls else '', mark, E(key), more, E(text) if inner is None else inner, tag)

    def number_shown(self, e):
        q = (e.get('qualifier') + ' ') if e.get('qualifier') else ''
        after = ''
        if q and e.get('qualifier_place') == 'after':      # "5 feet or more": the book sets the word after the figure, and so does the page
            q, after = '', ' ' + e['qualifier']
        conv = e.get('conversion')
        if conv:
            return q + conv['value'], ' ' + conv['unit'] + after
        if e['unit'] == 'per cent':
            return q + e['value'], '%' + after
        return q + e['value'], ' ' + e['unit'] + after

    def wd(self, key):
        """A figure this page takes from Wikidata: the record's (page/wikidata-records.json), with what the page shows of it."""
        fig = dict(WD['birds'][self.name]['figures'][key])
        fig['shown'] = wikidata_hold.shown(fig)
        return fig

    def wikidata(self, key):
        """A figure of Wikidata for this bird, as page/wikidata-figures.json holds it, with the words the page shows."""
        w = dict(WIKIDATA_FIGURES[self.name][key], key=key)
        w['unit_shown'] = WIKIDATA_UNITS[w['unit']]
        w['shown'] = '%s %s' % (w['value'], w['unit_shown'])
        return w

    def wd_held(self):
        """How Wikidata's figures of this bird are held: 'read' (data/wikidata/), 'record' (page/wikidata-records.json),
        'list' (page/wikidata-figures.json)."""
        if self.wd_read is not None:
            return 'read'
        if self.name in WD['birds']:
            return 'record'
        if self.name in WIKIDATA_FIGURES:
            return 'list'
        raise SystemExit('%s: the spec names a figure of Wikidata and none is held for the bird' % self.name)

    def S(self, s, marks=True, info=True, cls='st', big_number=False):
        """A statement as HTML, with its (i). Notes the statement for FACTS.tsv."""
        fid = s['id']
        if fid in self.ids:
            raise SystemExit('%s: the id %s is used twice' % (self.name, fid))
        self.ids.add(fid)
        fact = {'id': fid, 'section': self.section, 'refs': [], 'note': ''}
        before = after = ''
        if 'say' in s:
            fact.update(kind='say', shown=s['say'], refs=list(s['on']))
            inner = E(s['say'])
            self.sentences += [x.strip() for x in re.split(r'(?<=[.!?])\s+', s['say']) if x.strip()]
        elif 'quote' in s or 'word' in s:
            kind = 'quote' if 'quote' in s else 'word'
            ref = s[kind]
            text, cut_a, cut_b = self.stretch(ref, s.get('from'), s.get('to'))
            fact.update(kind=kind, shown=text, refs=[ref] + list(s.get('also', [])))
            inner = E(text)
            if kind == 'quote':
                before, after = '“' + ('… ' if cut_a else ''), (' …' if cut_b else '') + '”'
                cls += ' q'
                self.sentences.append(text)
            elif marks:
                before, after = '“', '”'
        elif 'number' in s:
            e = self.entry(s['number'])
            value, unit = self.number_shown(e)
            fact.update(kind='number', shown=value + unit, refs=[s['number']])
            inner = (E(value) + '<small>' + E(unit) + '</small>') if big_number else E(value + unit)
            q = (e['qualifier'] + ' ') if e.get('qualifier') and e.get('qualifier_place') != 'after' else ''
            q = q if value.startswith(q) else ''
            more = (' ' + e['qualifier']) if e.get('qualifier') and e.get('qualifier_place') == 'after' and unit.endswith(' ' + e['qualifier']) else ''
            self.fitted = None
            if self.sheet in (SHEET_MORE, None) and big_number and (q or more or '–' in value):
                # A figure wider than a mock-up's: a word before it ("about 7.50"), words after it ("5 feet or more") or
                # two figures ("7.00–7.50"). The word before stands small; the number is an element of its own, so that
                # page-fit.css can fit it to its column and set the words on lines of their own where the column is narrow.
                # (A page written for page-long.css sets such a figure smaller, by that sheet's own rule.)
                self.extra = self.fits = True
                number, cm = value[len(q):], unit[:len(unit) - len(more)]
                inner = ((('<small class="q">' + E(q) + '</small>') if q else '') + '<b>' + E(number) + '</b><small>' + E(cm) + '</small>'
                         + (('<small class="after">' + E(more) + '</small>') if more else ''))
                self.fitted = {'n': head_em(number), 'ub': text_rem(q), 'ua': text_rem(cm), 'uaa': text_rem(more), 'after': bool(more)}
        elif 'wikidata' in s and self.wd_held() == 'record':      # a figure that is Wikidata's, not a book's
            value, unit = self.wd(s['wikidata'])['shown']
            fact.update(kind='wikidata', held='record', shown=value + ' ' + unit, wikidata=s['wikidata'], property=self.wd(s['wikidata'])['property'])
            inner = (E(value) + '<small>' + E(' ' + unit) + '</small>') if big_number else E(value + ' ' + unit)
        elif 'wikidata' in s and self.wd_held() == 'read':
            st = wd_statement(self.wd_read, s['wikidata'])
            value, unit = st['shows'].rsplit(' ', 1)
            fact.update(kind='wikidata', held='read', shown=st['shows'], wd=s['wikidata'])
            inner = (E(value) + '<small> ' + E(unit) + '</small>') if big_number else E(st['shows'])
        elif 'wikidata' in s:
            w = self.wikidata(s['wikidata'])
            fact.update(kind='wikidata', held='list', shown=w['shown'], wikidata=w)
            inner = (E(w['value']) + '<small>' + E(' ' + w['unit_shown']) + '</small>') if big_number else E(w['shown'])
        elif 'none' in s:
            if fid == 'weight' and s['none'] != (NO_WEIGHT if len(self.spec['works']) == 1 else NO_WEIGHT_BOOKS):
                raise SystemExit('%s: the note under “How heavy” reads “%s”; on every page it is “%s” (“%s” where the page rests on more than one book)'
                                 % (self.name, s['none'], NO_WEIGHT, NO_WEIGHT_BOOKS))
            fact.update(kind='none', shown=s['none'], looked=s['looked'])
            inner = E(s['none'])
            self.sentences.append(s['none'])
        else:
            raise SystemExit('%s: %s is no statement' % (self.name, fid))
        self.facts.append(fact)
        out = '%s<span class="%s" data-fact="%s">%s</span>%s' % (before, cls, fid, inner, after)
        if info:
            out += self.info(fact)
        return out

    def passage_html(self, ref):
        e = self.entry(ref)
        cut = e.get('cut') or {}
        head = 'The book’s heading' if e['kind'] == 'heading' else 'The book’s words'
        out = [self.L(head, 'p', 'kicker'),
               '<blockquote>%s%s%s</blockquote>' % ('… ' if cut.get('start') else '',
                                                   self.T('data-passage', ref, words(e), 'data: the passage of this entry, as proved'),
                                                   ' …' if cut.get('end') else '')]
        every = bool(self.spec.get('cite_every_page'))
        leaves = list(dict.fromkeys(p['leaf'] for p in e['parts']))            # the leaves of the scan its words stand on
        signer = signer_of(e)                  # where another hand than the writer's signed the account, the credit names both
        if every:                              # the citation names every page of the passage, and says which passage it is of
            src = [self.T('data-source', work_of(e['volume']), cite_long(e['volume'], cited_page(e, True), signer),
                          'list: the work (tools/works.json) and the page or pages the parts of the entry stand on', more=' data-of="%s"' % E(ref))]
        else:
            src = [self.T('data-source', work_of(e['volume']), cite_long(e['volume'], e.get('page'), signer), 'list: the work (tools/works.json) and the page of the entry')]
        if e.get('by'):
            src.append(self.T('data-whose', ref, 'Words of ' + e['by'] + '.', 'data: whose words the entry gives'))
        if e.get('of'):
            src.append(self.T('data-whose', ref, 'The book says this ' + e['of'] + '.', 'data: of which form of the bird the book says it'))
        if every and len(leaves) > 1:          # a passage over a page break: a link to each page of the scan
            self.extra = self.lines = True
            links = [self.T('data-source', work_of(e['volume']), page_word(next(str(p['page']) for p in e['parts'] if p['leaf'] == leaf)),
                            'data: the printed page of a part of the entry; the link opens that page of the scan', tag='a',
                            more=' href="%s" data-of="%s"' % (E(scan), E(ref))) for leaf, scan in zip(leaves, e['scans'])]
            src.append('<span class="scans">%s %s</span>' % (self.L('See the pages in the scan:'), ', '.join(links)))
        elif every:
            src.append('<a href="%s" data-of="%s" data-label>%s</a>' % (E(e['scan']), E(ref), E(self._label('See the page in the scan'))))
        else:
            src.append('<a href="%s" data-label>%s</a>' % (E(e['scan']), E(self._label('See the page in the scan'))))
        out.append('<p class="src">%s</p>' % ' '.join(src))
        return ''.join(out)

    def _label(self, text):
        self.labels.add(text)
        return text

    def whose_line(self, refs, tag, cls):
        """One line under a list (the foods, one book's names) whose entries the book all says of the same form: the
        data's line, once. Its key names every entry it stands for."""
        refs = list(dict.fromkeys(refs))
        of = {self.entry(r).get('of') for r in refs}
        if len(of) != 1 or None in of:
            raise SystemExit('%s: one line for the whole list needs every entry of it said of the same form; %s are said of: %s'
                             % (self.name, ', '.join(refs), '; '.join(sorted(str(x) for x in of))))
        return self.T('data-whose', ' '.join(refs), 'The book says this %s.' % of.pop(), 'data: of which form of the bird the book says it', tag, cls)

    def info(self, fact):
        pid = 'p-%s-%s' % (self.slug, fact['id'])
        body = []
        if fact['kind'] == 'none':
            body.append(self.L('Read for it, and not found', 'p', 'kicker'))
            body.append(self.T('data-looked', fact['id'], fact['looked'], 'spec: what was read for it; the same words stand in FACTS.tsv', 'p', 'looked'))
        if fact['kind'] == 'wikidata' and fact['held'] == 'read':
            st = wd_statement(self.wd_read, fact['wd'])
            made = 'wikidata: made from what tools/wikidata_weight.py read on the item page (data/wikidata/%s.json)' % self.name
            body.append(self.L('Wikidata’s figure', 'p', 'kicker'))
            body.append(self.T('data-wikidata', st['statement'], wd_figure_line(self.wd_read, st), made, 'p', 'conv'))
            body.append(self.T('data-wikidata', st['statement'], wd_reference_line(self.wd_read, st), made, 'p', 'conv'))
            body.append('<p class="src">%s %s <a href="%s" data-label>%s</a></p>' % (
                self.L(WIKIDATA_READ_NOTE), self.T('data-wikidata', st['statement'], wd_copy_line(self.wd_read), made),
                E(self.wd_read['page']['url']), E(self._label('See the item on Wikidata'))))
        if fact['kind'] == 'wikidata' and fact['held'] == 'list':      # what Wikidata says, where, and what it cites
            w, made = fact['wikidata'], 'list: page/wikidata-figures.json, held against the item page and read by a second reader'
            body.append(self.L('Wikidata’s statement, not a book’s', 'p', 'kicker'))
            body.append('<blockquote>%s</blockquote>' % self.T('data-wikidata', fact['id'] + ':statement', w['statement'], made))
            body.append('<p class="src">%s <a href="https://www.wikidata.org/wiki/%s" data-label>%s</a></p>' % (
                self.T('data-wikidata', fact['id'] + ':item', w['item_line'], made), w['item'], E(self._label('See the item on Wikidata'))))
            body.append(self.L('What Wikidata cites for it', 'p', 'kicker'))
            for k in ('reference_read', 'also'):
                if w.get(k):
                    body.append(self.T('data-wikidata', fact['id'] + ':' + k, w[k], made, 'p', 'looked'))
        if fact['kind'] == 'wikidata' and fact['held'] == 'record':
            bird, fig = WD['birds'][self.name], self.wd(fact['wikidata'])
            made = 'record: page/wikidata-*.json, which the test holds against the pinned copy of the item page'
            body.append(self.L('Wikidata’s record, not a book', 'p', 'kicker'))
            body.append(self.T('data-wd', fact['wikidata'] + ':record', wikidata_hold.record_line(bird, fig), made, 'p', 'looked'))
            if wikidata_hold.conv_line(fig):
                body.append(self.T('data-wd', fact['wikidata'] + ':conv', wikidata_hold.conv_line(fig), made, 'p', 'conv'))
            body.append(self.T('data-wd', fact['wikidata'] + ':work', wikidata_hold.work_line(fig, WD['works']), made, 'p', 'looked'))
            body.append('<p class="src"><a href="%s" data-label>%s</a></p>' % (E(bird['url']), E(self._label('See the record at Wikidata'))))
        for ref in fact['refs']:
            body.append(self.passage_html(ref))
            if fact['kind'] == 'number':
                e = self.entry(ref)
                conv = e.get('conversion')
                q_before = (e['qualifier'] + ' ') if e.get('qualifier') and e.get('qualifier_place') != 'after' else ''
                q_after = (' ' + e['qualifier']) if e.get('qualifier') and e.get('qualifier_place') == 'after' else ''
                if conv and '–' in e['value'] and self.sheet == SHEET_MORE:           # two figures ("7.00–7.50"): each times the factor
                    line = 'The book’s own figure: %s%s %s%s. %s, so %s = %s %s.' % (
                        q_before, e['value'], e['unit'], q_after, conv['how'],
                        ' and '.join('%s × %s' % (v, conv['factor']) for v in e['value'].replace('·', '.').split('–')), conv['value'], conv['unit'])
                elif conv and '–' not in e['value'] and len(printed_figures(e['value']) or []) == 2:    # two figures joined by a word ("216 to 229"): each times the factor
                    line = 'The book’s own figure: %s%s %s%s. %s, so %s = %s %s.' % (
                        q_before, e['value'], e['unit'], q_after, conv['how'],
                        ' and '.join('%s × %s' % (v.replace('·', '.'), conv['factor']) for v in printed_figures(e['value'])), conv['value'], conv['unit'])
                elif conv:
                    v = e['value'].replace('·', '.')
                    line = 'The book’s own figure: %s%s %s%s. %s, so %s × %s = %s %s.' % (
                        q_before, e['value'], e['unit'], q_after, conv['how'], v, conv['factor'], conv['value'], conv['unit'])
                else:
                    line = 'The book’s own figure: %s%s %s%s.' % (q_before, e['value'], e['unit'], q_after)
                body.append(self.T('data-conv', ref, line, 'data: the book’s figure, and the figure times the stated factor', 'p', 'conv'))
                body.append('<p class="conv"><span data-label>%s</span> %s</p>'
                            % (E(self._label('What was measured:')), self.T('data-numlabel', ref, e['label'], 'data: what the entry measures')))
        # "Close" is the first thing in a box, in the page's order as on the screen: Tab reaches it first, and it stays in view while a long box scrolls
        body.insert(0, '<button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>%s</button>' % (pid, E(self._label('Close'))))
        # each (i) and its box are named by the words they belong to, so that a list of the page's buttons tells them apart
        of = fact['shown'].split()
        name = 'Where this is from: ' + ' '.join(of[:7]) + ('…' if len(of) > 7 else '')
        self.pops.append('<div popover id="%s" class="pop" aria-label="%s">%s</div>' % (pid, E(name), ''.join(body)))
        # A no-break space ties the (i) to the last word, so that it never stands alone on a line. The browser
        # still breaks between a no-break space and a button (a box, not a letter); the span that holds both
        # forbids it (white-space: nowrap).
        return ('<span class="tie">\u00a0<button type="button" class="i" popovertarget="%s" aria-label="%s"><span aria-hidden="true" data-label>%s</span></button></span>'
                % (pid, E(name), self._label('i')))

    def block(self, b, cls='blk', tag='div'):
        """A short block: one statement set big, and at most one more line under it."""
        n = 0
        out = ['<%s class="%s">' % (tag, cls)]
        head = b['head']
        out.append('<p class="big">%s</p>' % self.S(head))
        n += len(self.facts[-1]['shown'].split())
        if b.get('more'):
            out.append('<p class="more">%s</p>' % self.S(b['more']))
            n += len(self.facts[-1]['shown'].split())
        out.append('</%s>' % tag)
        self.blocks.append((self.section, n))
        return ''.join(out)

    def icon(self, name):
        return '<svg viewBox="0 0 512 512" aria-hidden="true"><path d="%s"/></svg>' % ICONS[name]['glyph']

    def figure(self, f, cls=''):
        made = FIGURES[f['figure']]
        w, h = made['size']
        with open(os.path.join(WS, 'figures', made['file']), 'rb') as fh:
            data = base64.b64encode(fh.read()).decode()
        tall = ' tall' if h > w else ''
        cap = ''
        if f.get('caption'):
            c = dict(f['caption'])
            if 'quote' in c:                      # a caption is shown as the book's lettering, without marks
                c['word'] = c.pop('quote')
            cap = '<span class="cap">%s</span>' % self.S(c, marks=False)
        seen = lambda t: 'spec: written for this page; ' + picture_reading(f['figure'], t)
        credit = self.T('data-credit', f['figure'], f['credit'], seen(f['credit']))
        if f.get('note'):
            credit += ' ' + self.T('data-credit', f['figure'], f['note'], seen(f['note']))
        self.texts.append({'mark': 'alt', 'key': f['figure'], 'text': f['alt'], 'made_from': seen(f['alt'])})
        return ('<figure class="%s%s"><div class="mat"><img src="data:image/webp;base64,%s" width="%d" height="%d" data-figure="%s" alt="%s"></div>'
                '<figcaption>%s%s</figcaption></figure>' % (cls, tall, data, w, h, f['figure'], E(f['alt']), cap, credit))

    # ---- the parts of the page ----
    def part_fun(self):
        sp = self.spec
        if not sp.get('hero') and self.sheet == SHEET_MORE:      # no picture of this bird is in the books read: the facts take the width
            self.extra = True
            out = ['<section class="part first p-fun nohero" id="fun" data-top="fun">', self.L('Fun facts', 'h2')]
        elif not sp.get('hero') and self.sheet == SHEET_LONG:    # the same, and the page says so under the facts
            out = ['<section class="part first p-fun nohero" id="fun" data-top="fun">', self.L('Fun facts', 'h2')]
        elif not sp.get('hero'):                   # the part is two columns only where a picture stands beside the facts
            out = ['<section class="part first p-fun-alone" id="fun" data-top="fun">', self.L('Fun facts', 'h2')]
        else:
            out = ['<section class="part first p-fun" id="fun" data-top="fun">', self.L('Fun facts', 'h2')]
            out.append(self.figure(sp['hero'], 'hero'))
        out.append('<ol class="facts">')
        for b in sp['funfacts']:
            out.append(self.block(b, cls='', tag='li').replace('<li class="">', '<li><div>').replace('</li>', '</div></li>'))
        out.append('</ol>')
        if not sp.get('hero') and self.sheet == SHEET_LONG:
            out.append('<p class="nopic">%s</p>' % self.S(sp['no_picture']))
        out.append('</section>')
        return ''.join(out)

    def bar(self, cls, ref, amount, end):
        """A bar or a line drawn by code: as wide as its number is of the ruler's end. It names the entry and the
        end, so that the test can hold the width against the number. Where the book gives two figures ("from … to")
        and the page draws both, two are drawn from the same start, and each says which it is: on a page written for
        page.css alone a faint one as wide as the greater figure and, over it, a full one as wide as the lesser
        (`amount` is a pair); on a page written for page-long.css a pale one and a full one (`amount` is a list)."""
        if isinstance(amount, tuple):
            return ''.join('<span class="%s" data-bar="%s" data-end="%g" data-part="%s" style="width:%s%%%s"></span>' % (
                cls, E(ref), end, part, ('%.2f' % (100.0 * v / end)).rstrip('0').rstrip('.'), faint)
                for part, v, faint in (('upper', amount[1], ';opacity:.45'), ('lower', amount[0], '')))
        if isinstance(amount, list):
            if len(amount) == 1:
                return self.bar(cls, ref, amount[0], end)
            return ''.join('<span class="%s%s" data-bar="%s" data-end="%g" data-at="%s" style="width:%s%%"></span>'
                           % (cls, ' upto' if at == 'larger' else '', E(ref), end, at, ('%.2f' % (100.0 * a / end)).rstrip('0').rstrip('.'))
                           for at, a in (('larger', max(amount)), ('smaller', min(amount))))
        return '<span class="%s" data-bar="%s" data-end="%g" style="width:%s%%"></span>' % (cls, E(ref), end, ('%.2f' % (100.0 * amount / end)).rstrip('0').rstrip('.'))

    def ruler_row(self, name_html, mark, ref, amount, end, value_html, wrap=False):
        # `wrap`: a value too long for its narrow column (a range, a figure with "about") may break into two lines;
        # a little room above and below keeps the two lines of one row apart from the next row's
        return ('<div class="r-row"><span class="r-name">%s</span><span class="r-track">%s</span>'
                '<span class="r-val"%s>%s</span></div>' % (name_html, self.bar(mark, ref, amount, end),
                                                          ' style="white-space:normal;padding:5px 0"' if wrap else '', value_html))

    def axis(self, end, unit):
        """The ruler's numbers: one under every grid line, at every width; the unit stands once, at the end."""
        ticks = ''.join('<span class="t" style="left:%d%%" data-label>%s</span>' % (k * 20, E(self._label('%g' % (end * k / 5)))) for k in range(6))
        return ('<div class="r-row r-axis" aria-hidden="true"><span class="r-name"></span><span class="r-track">%s</span>'
                '<span class="r-val" data-label>%s</span></div>' % (ticks, E(self._label(unit))))

    def part_eats(self):
        sp = self.spec['eats']
        out = ['<section class="part p-eats" id="eats" data-top="eats">', self.L('What it eats', 'h2')]
        if sp.get('bar'):
            bar = sp['bar']
            segs, keys = [], []
            for p in bar['parts']:
                e = self.entry(p['num']['number'])
                segs.append(self.bar(p['colour'], p['num']['number'], float(e['value']), 100))
                keys.append('<li><span class="sw %s"></span>%s <span class="num">%s</span></li>' % (p['colour'], self.S(p['word'], marks=False, info=False), self.S(p['num'])))
            out.append('<div class="foodbar">%s<div class="seg" role="img" aria-label="%s">%s</div><ul class="key">%s</ul></div>'
                       % (self.L(bar['label'], 'p', 'kicker'), E(bar['label']), ''.join(segs), ''.join(keys)))
            out.append('<div class="ruler shares">')
            for t in sp['tiles']:
                e = self.entry(t['num']['number'])
                name = self.icon(t['icon']) + self.S(t['word'], marks=False, info=False)
                out.append(self.ruler_row(name, 'r-bar ' + t['colour'], t['num']['number'], float(e['value']), 100, '<span class="num">%s</span>' % self.S(t['num'])))
            out.append(self.axis(100, '%'))
            out.append('</div>')
            if sp.get('whose'):
                out.append(self.whose_line([t['word']['word'] for t in sp['tiles']], 'p', 'note'))
        elif sp.get('none'):                       # the book says nothing of food: said, with what was read for it
            self.extra = True
            out.append('<p class="none nofood">%s</p>' % self.S(sp['none']))
        elif sp['tiles']:                          # a page may have no food tile
            out.append(self.L('In the book’s words', 'p', 'kicker'))
            out.append('<ul class="tiles">')
            for t in sp['tiles']:
                if t.get('whose'):                 # whose food it is, where the book says it of the genus: the data's line, under the word
                    self.extra = self.lines = True
                    ref = t['word']['word']
                    out.append('<li class="tile">%s<span class="word">%s</span>%s</li>' % (
                        self.icon(t['icon']), self.S(t['word'], marks=False),
                        self.T('data-whose', ref, 'The book says this ' + self.entry(ref)['of'] + '.', 'data: of which form of the bird the book says it', cls='of')))
                    continue
                out.append('<li class="tile">%s<span class="word">%s</span></li>' % (self.icon(t['icon']), self.S(t['word'], marks=False)))
            out.append('</ul>')
            if sp.get('whose'):                    # all the foods are said of the same form: the data's line once, under the list
                out.append(self.whose_line([t['word']['word'] for t in sp['tiles']], 'p', 'note'))
        if sp.get('tiles_note'):
            out.append(self.L(sp['tiles_note'], 'p', 'note'))
        out.append('<div class="blocks">%s</div></section>' % ''.join(self.block(b) for b in sp.get('blocks', [])))
        return ''.join(out)

    def part_built(self):
        sp = self.spec['built']
        out = ['<section class="part p-built" id="built" data-top="built">', self.L('How it’s built', 'h2')]
        cells = []
        fitted = []                                # the figures of the row that are wider than a mock-up's
        name = self.spec['name']

        def cell(kicker, s):
            if 'wikidata' in s and self.wd_held() == 'list':       # Wikidata's figure, with what it cites under it
                w = self.wikidata(s['wikidata'])
                whose = self.T('data-wikidata', s['id'] + ':cites', w['cites'],
                               'list: page/wikidata-figures.json, held against the item page and read by a second reader', 'p', 'whose')
                return '<div class="nb">%s<div class="n">%s</div>%s</div>' % (self.L(kicker, 'p', 'kicker'), self.S(s, big_number=True, cls=''), whose)
            if 'wikidata' in s and self.wd_held() == 'read':       # Wikidata's figures: the first set big, each with whose it is, then whom Wikidata cites
                made = 'wikidata: made from what tools/wikidata_weight.py read on the item page (data/wikidata/%s.json)' % self.name
                lines = []
                for k, key in enumerate(s['wikidata']):
                    st = wd_statement(self.wd_read, key)
                    lines.append('<div class="%s>%s</div>%s' % (            # a second figure stands clear of the label of the first
                        'n"' if k == 0 else 'n second" style="margin-top:18px"', self.S({'id': '%s-%s' % (s['id'], key), 'wikidata': key}, big_number=True, cls=''),
                        self.T('data-wikidata', st['statement'], st['of'], made, 'p', 'whose')))
                last = self.T('data-wikidata', self.wd_read['item'], wd_cell_line(self.wd_read, s['wikidata']), made, 'p', 'whose')
                if len(s['wikidata']) > 1:       # said of every figure above it: it stands clear of the last one's label
                    last = last.replace('<p class="whose"', '<p class="whose" style="margin-top:14px"', 1)
                lines.append(last)
                return '<div class="nb">%s%s</div>' % (self.L(kicker, 'p', 'kicker'), ''.join(lines))
            if 'number' in s:
                e = self.entry(s['number'])
                whose = self.T('data-numlabel', s['number'], e['label'], 'data: what the entry measures', 'p', 'whose')
                if self.sheet == SHEET_LONG and len(self.number_shown(e)[0]) > 6:      # “16.5–17.8”, “about 12.7”: set smaller (page-long.css)
                    return '<div class="nb">%s<div class="n long">%s</div>%s</div>' % (self.L(kicker, 'p', 'kicker'), self.S(s, big_number=True, cls=''), whose)
                if s.get('also'):                  # a second figure of the book under the first (the female's): small, with its own (i)
                    self.extra = True
                    a = self.entry(s['also']['number'])
                    whose += '<p class="also">%s %s</p>' % (self.S(s['also'], cls=''),
                                                            self.T('data-numlabel', s['also']['number'], a['label'], 'data: what the entry measures'))
                figure = self.S(s, big_number=True, cls='')
                if self.fitted:                    # a range, "about" or "or more": fitted to the column (page-fit.css)
                    fitted.append(self.fitted)
                    return '<div class="nb">%s<div class="n fit%s">%s</div>%s</div>' % (self.L(kicker, 'p', 'kicker'), ' drop' if self.fitted['after'] else '', figure, whose)
                return '<div class="nb">%s<div class="n">%s</div>%s</div>' % (self.L(kicker, 'p', 'kicker'), figure, whose)
            if 'wikidata' in s:                    # Wikidata's figure: whose it is and what it cites stand under it, on the page itself
                self.extra = True
                made = 'record: page/wikidata-*.json, which the test holds against the pinned copy of the item page'
                fig = self.wd(s['wikidata'])
                out = [self.L(kicker, 'p', 'kicker'), '<div class="n">%s</div>' % self.S(s, big_number=True, cls='')]
                if wikidata_hold.whose(fig):
                    out.append(self.T('data-wd', s['wikidata'] + ':whose', wikidata_hold.whose(fig), made, 'p', 'whose'))
                if s.get('also'):
                    a = self.wd(s['also']['wikidata'])
                    out.append('<p class="also">%s %s</p>' % (self.S(s['also'], cls=''),
                                                              self.T('data-wd', s['also']['wikidata'] + ':whose', wikidata_hold.whose(a), made)))
                out.append(self.T('data-wd', s['wikidata'] + ':cites', wikidata_hold.cites(fig, WD['works']), made, 'p', 'whose cites'))
                return '<div class="nb wd">%s</div>' % ''.join(out)
            return '<div class="nb">%s<p class="none">%s</p></div>' % (self.L(kicker, 'p', 'kicker'), self.S(s))

        cells.append(cell('How long', sp['length']))
        cells.append(cell('Wings spread', sp['wingspan']))
        cells.append(cell('How heavy', sp['weight']))
        if fitted:                                 # one size for all of them: the widest number and the longest words of the row
            out.append('<div class="nbs fit" style="%s">%s</div>' % (
                ';'.join('--%s:%s%s' % (k, ('%.2f' % max(f[k] for f in fitted)), '' if k == 'n' else 'rem') for k in ('n', 'ub', 'ua', 'uaa')), ''.join(cells)))
        else:
            out.append('<div class="nbs">%s</div>' % ''.join(cells))
        # the bars on a ruler: what the page measures, then what it is measured against
        again = lambda fid, e: '<span data-fact="%s">%s</span>' % (fid, E(''.join(self.number_shown(e))))   # with the book's "about", where it has one
        measures = []
        # Whose a row is: on every page a row's label is made from its entry's own label in the data (“Length, male” gives
        # “A male”, “Extent, of a good-sized female” gives “A female’s wings, spread”), so that whose a measure is stands in
        # one place, the data, beside the passage that says it (ruled 5 Dec 2026). A figure the data gives of the bird, or
        # of both sexes, bears the bird's name, or “Its wings, spread”. A row types a label of its own ("label") only where
        # it measures a part of the bird (“Its hind claw”); where the data names a sex for the part, the typed label names it too.
        def whose(s, kind):
            label = self.entry((s.get('num') or s)['number'])['label']
            own = s.get('label')
            if own and sex_named(own) != sex_named(label):
                raise SystemExit('%s: the row “%s” does not name the sex its figure is of in the data (“%s”)' % (self.name, own, label))
            return self.L(own or row_label(label, kind, name))

        if 'number' in sp['length']:               # a length the book gives without a unit is told in words and has no bar
            le = self.entry(sp['length']['number'])
            measures.append(('r-bar', whose(sp['length'], 'length'), sp['length']['number'], again(sp['length']['id'], le)))
        for b in sp.get('bars', []):
            measures.append(('r-bar', whose(b, 'length'), b['num']['number'], self.S(b['num'])))
        wd = None
        if 'number' in sp['wingspan']:
            e = self.entry(sp['wingspan']['number'])
            measures.append(('r-span', whose(sp['wingspan'], 'span'), sp['wingspan']['number'], again(sp['wingspan']['id'], e)))
        elif 'wikidata' in sp['wingspan'] and self.wd_held() == 'record':      # a wingspan that is Wikidata's: drawn, and named as Wikidata's in its row
            fig = self.wd(sp['wingspan']['wikidata'])
            measures.append(('r-span', self.L('Its wings, spread (Wikidata’s figure)'), 'W:' + sp['wingspan']['wikidata'],
                             '<span data-fact="%s">%s</span>' % (sp['wingspan']['id'], E(' '.join(fig['shown'])))))
        elif 'wikidata' in sp['wingspan'] and self.wd_held() == 'list':        # the same, of a figure of page/wikidata-figures.json
            wd = self.wikidata(sp['wingspan']['wikidata'])
            measures.append(('r-span', self.L('Its wings, spread (Wikidata)'), 'wikidata:' + wd['key'],
                             '<span data-fact="%s">%s</span>' % (sp['wingspan']['id'], E(wd['shown']))))
        for b in sp.get('spans', []):              # a second wingspan (the other sex), under the first
            measures.append(('r-span', whose(b, 'span'), b['num']['number'], self.S(b['num'])))
        if measures:                               # with nothing of the bird's to measure there is no ruler, and no Wood-Pigeon
            measures.append(('r-bar other', self.L('A Wood-Pigeon'), 'C:pigeon_len', self.S({'id': 'pigeon', 'number': 'C:pigeon_len'})))
        if measures and self.sheet == SHEET_LONG:  # two figures: a bar to each, the pale one to the larger
            cm = lambda ref: [float(re.match(r'[0-9.]+', wd['value']).group(0))] if ref.startswith('wikidata:') else figures_of(self.entry(ref)['conversion']['value'])
            end = next(a for a in AXIS_ENDS if a >= max(max(cm(m[2])) for m in measures))
            two = any(len(cm(m[2])) > 1 for m in measures)
            rows = [self.ruler_row(m[1], m[0], m[2], cm(m[2]) if two or wd else cm(m[2])[0], end, m[3]) for m in measures]
            wide = any(len(re.sub(r'<[^>]+>', '', m[3])) > 9 for m in measures)      # “about 12.7 cm” is wider than the column of the figures
            out.append('<div class="ruler%s">' % (' two' if two else ' wide' if wide else '') + ''.join(rows) + self.axis(end, 'cm') + '</div>')     # “two” and “wide” widen the column of the figures (page-long.css)
            if wd:
                out.append(self.L('Each bar is a length from a book, set on one ruler. The line for the wings is Wikidata’s figure.', 'p', 'note'))
            else:
                out.append(self.L('Each bar is a length from a book, set on one ruler.', 'p', 'note'))
            if two:
                out.append(self.L('Where the book gives two figures, the smaller and the larger, the pale end of the bar and the second tick of the line show the larger.', 'p', 'note'))
        elif measures and self.sheet is None:      # two figures: a faint bar to the greater, a full one to the lesser
            cm = lambda ref: ends_of(self.entry(ref)['conversion']['value'])
            top = lambda v: v[1] if isinstance(v, tuple) else v
            end = next(a for a in AXIS_ENDS if a >= max(top(cm(m[2])) for m in measures))
            long = lambda ref: len(''.join(self.number_shown(self.entry(ref)))) > 10
            rows = [self.ruler_row(m[1], m[0], m[2], cm(m[2]), end, m[3], wrap=long(m[2])) for m in measures]
            out.append('<div class="ruler">' + ''.join(rows) + self.axis(end, 'cm') + '</div>')
            out.append(self.L('Each bar is a length from a book, set on one ruler.', 'p', 'note'))
        elif measures:                             # two figures ("17.8–19.1"): one bar, drawn to the larger
            cm = lambda ref: float(self.entry(ref)['conversion']['value'].split('–')[-1])
            end = next(a for a in AXIS_ENDS if a >= max(cm(m[2]) for m in measures))
            rows = [self.ruler_row(m[1], m[0], m[2], cm(m[2]), end, m[3]) for m in measures]
            out.append('<div class="ruler">' + ''.join(rows) + self.axis(end, 'cm') + '</div>')
            out.append(self.L('Each bar is a length from a book, set on one ruler.', 'p', 'note'))
            if any('–' in self.entry(m[2])['conversion']['value'] for m in measures):
                out.append(self.L('Where the book gives two figures, from the smaller to the larger, the bar ends at the larger.', 'p', 'note'))
            if any(m[2].startswith('W:') for m in measures):
                out.append(self.L('The line for the wings is Wikidata’s figure, not a book’s.', 'p', 'note'))
        if sp.get('look_note'):                    # whose look the blocks give, where the book gives it of one form
            out.append('<p class="note looknote">%s</p>' % self.S(sp['look_note']))
        look = ''.join(self.block(b) for b in sp.get('look', []))
        if sp.get('figure'):
            out.append('<div class="look with-figure"><div class="blocks">%s</div>%s</div>' % (look, self.figure(sp['figure'])))
        else:
            out.append('<div class="look"><div class="blocks">%s</div></div>' % look)
        out.append('</section>')
        return ''.join(out)

    def bird_map(self):
        sp = self.spec['lives']['map']
        fills, nd = [], []
        for f in sp['fills']:
            text, _, _ = self.stretch(f['word']['word'], f['word'].get('from'), f['word'].get('to'))
            for area in (f['area'] if isinstance(f['area'], list) else [f['area']]):     # words that hold two areas' names fill both
                fill = dict(area=area, kind=f['kind'], words=text, fact=f['word']['id'])
                if f.get('why'):           # the ground of a label that rests on indirect words: a statement of its own
                    y = f['why']
                    fill['why'] = y['say'] if 'say' in y else '“%s”' % self.stretch(y['quote'], y.get('from'), y.get('to'))[0]
                    fill['why_fact'] = y['id']
                fills.append(fill)
        for n in sp.get('not_drawn', []):
            text, _, _ = self.stretch(n['word']['word'], n['word'].get('from'), n['word'].get('to'))
            nd.append({'words': text, 'why': n['why'], 'fact': n['word']['id']})
        return {'bird': self.name, 'fills': fills, 'not_drawn': nd}

    def part_lives(self):
        sp = self.spec['lives']
        bm = self.bm = self.bird_map()             # main() writes it to map/birds/<scientific name>.json
        r = map_rule.resolved(bm)
        self.map_bytes = map_rule.per_bird_bytes(bm)
        self.frame = r['frame']
        svg = map_rule.render(bm, 'map-' + self.slug, shared_css=True)
        self.texts.append({'mark': 'map-words', 'key': 'map-' + self.slug, 'text': map_rule.text_alternative(bm),
                           'made_from': 'rule: the words tools/map_rule.py makes of the bird’s list, for a screen reader'})
        out = ['<section class="part p-lives" id="lives" data-top="lives">', self.L('Where it lives', 'h2')]
        # the legend: one line per kind, in a fixed order, each place in the book's own words
        legend = []
        for kind in KIND_ORDER:
            fs = [f for f in sp['map']['fills'] if f['kind'] == kind]
            if not fs:
                continue
            places = []
            for f in fs:
                named = ', '.join(self.T('data-area', a, map_rule.areas()[a]['name'], 'list: the name of the area in map/areas.json')
                                  for a in (f['area'] if isinstance(f['area'], list) else [f['area']]))
                li = '%s <span class="as">%s %s</span>' % (self.S(f['word']), self.L('on the map:'), named)
                if f.get('why'):
                    li += ' <span class="as">(%s)</span>' % self.S(f['why'])
                places.append('<li>%s</li>' % li)
            legend.append('<li><span class="kind"><span class="sw %s"></span>%s</span><ul class="places">%s</ul></li>'
                          % (kind, self.L(map_rule.KIND_WORD[kind]), ''.join(places)))
        # what the book names and the map does not draw, and how the map is made: behind one button
        pid = 'p-%s-map' % self.slug
        body = [self.T('data-source', 'site', MAP_DRAWS_NO_BORDERS, 'fixed: the same sentence on every page (make.py; ruled 5 Dec 2026)', 'p', 'mapnote')]
        if sp['map'].get('not_drawn'):
            body.append(self.L('Named in the book, not drawn', 'p', 'kicker'))
            body.append('<ul>')
            for n in sp['map']['not_drawn']:
                e = self.entry(n['word']['word'])
                named = self.S(n['word'], info=False)
                shown = self.facts[-1]['shown']
                note = self.T('data-mapnote', n['word']['id'], n['why'] + '.', 'spec: why the place is not drawn; the same words stand in map/birds/%s.json' % self.name)
                if self.spec.get('cite_every_page'):       # the page the named words themselves stand on, not the passage's first
                    cited = self.T('data-source', work_of(e['volume']), '(' + cite_short(e['volume'], cited_page(e, True, shown)) + ')',
                                   'list: the work (tools/works.json) and the page or pages these words of the entry stand on', more=' data-at="%s"' % E(n['word']['id']))
                else:
                    cited = self.T('data-source', work_of(e['volume']), '(' + cite_short(e['volume'], e.get('page')) + ')', 'list: the work (tools/works.json) and the page of the entry')
                body.append('<li>%s %s %s</li>' % (named, note, cited))
            body.append('</ul>')
        body.append(self.L('What the words mean', 'p', 'kicker'))
        body.append(self.L('Lives: the book says it is found there. Breeds: it nests and raises its young there. '
                           'Winters: it spends the winter there. All year: it stays there the whole year.', 'p', 'mapnote'))
        body.append(self.L('How the map is made', 'p', 'kicker'))
        body.append(self.L(HOW_THE_MAP_IS_MADE, 'p', 'mapnote'))
        body.append('<p class="mapnote">%s %s. %s</p>' % (
            self.L('This frame:'),
            self.T('data-frame', r['frame']['id'], map_rule.frame_words([f['area'] for f in bm['fills']], r['frame']),
                   'rule: the frame that tools/map_rule.py picks from the extent of what is filled; its edges, and its name where the name is true of what is filled'),
            self.T('data-source', 'naturalearth', MAP_SHAPES_LINE, 'fixed: the same line on every page (make.py)')))
        # "Close" is the first thing in a box, in the page's order as on the screen: Tab reaches it first, and it stays in view while a long box scrolls
        body.insert(0, '<button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>%s</button>' % (pid, E(self._label('Close'))))
        self.pops.append('<div popover id="%s" class="pop" aria-label="About this map">%s</div>' % (pid, ''.join(body)))
        about = '<button type="button" class="shut about" popovertarget="%s" data-label>%s</button>' % (pid, E(self._label('About this map')))
        out.append('<div class="maprow"><figure class="mapfig">%s</figure>' % svg)
        out.append('<div class="beside"><ul class="legend">%s</ul><p class="which">%s</p>%s</div></div><div class="blocks">%s</div>' % (
            ''.join(legend), self.S(sp['which']), about, ''.join(self.block(b) for b in sp.get('blocks', []))))
        out.append('</section>')
        return ''.join(out)

    def part_names(self):
        sp = self.spec['names']
        out = ['<section class="part p-names" id="names" data-top="names">', self.L('The name', 'h2')]
        out.append('<div class="blocks">%s</div>' % ''.join(self.block(b) for b in sp.get('blocks', [])))
        rows = []
        for row in sp.get('list', []):
            if row.get('year'):
                year = self.S(row['year'], marks=False, info=False)
                who = ''
            else:
                w = WORKS[row['year_of']]
                year = self.T('data-source', row['year_of'], w['year'], 'list: the year of the work (tools/works.json)')
                who = ' ' + self.T('data-source', row['year_of'], w['cite'], 'list: the short name of the work (tools/works.json)', cls='who')
            names = []
            for n in row['names']:
                sci = bool(re.match(r'[A-Z][a-z]+\?? [a-z]+$', n.get('from') or n.get('say') or ''))
                h = self.S(n, marks=False)
                if n.get('whose'):                 # a name the book gives to one form of the bird: the data's line, under the name
                    self.extra = self.lines = True
                    h += self.T('data-whose', n['word'], 'The book says this ' + self.entry(n['word'])['of'] + '.',
                                'data: of which form of the bird the book says it', cls='of')
                names.append('<i>%s</i>' % h if sci else h)
            # one name a line; the small line under a name is a line of its own already
            listed = ''.join(h + ('' if k == len(names) - 1 or h.endswith('</span>') and ' class="of" ' in h else '<br>') for k, h in enumerate(names))
            if row.get('whose'):                   # all the names of this book are said of the same form: the data's line once, under them
                self.lines = True
                listed += self.whose_line([n['word'] for n in row['names']], 'span', 'of')
            rows.append('<li><span class="y">%s</span><span class="nm">%s%s</span></li>' % (year, listed, who))
        out.append('<div>%s<ul class="namelist">%s</ul></div>' % (self.L(sp['list_label'], 'p', 'kicker'), ''.join(rows)))
        out.append('</section>')
        return ''.join(out)

    def pages_of(self, work):
        """The printed pages of a work that the page's statements stand on."""
        pages = []
        for f in self.facts:
            for ref in f['refs']:
                e = self.entry(ref)
                if work_of(e['volume']) == work:
                    for p in e['parts']:
                        if str(p['page']) not in pages:
                            pages.append(str(p['page']))
        nums = sorted({int(p) for p in pages if p.isdigit()})
        other = [p for p in pages if not p.isdigit()]
        runs, k = [], 0
        while k < len(nums):
            j = k
            while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
                j += 1
            runs.append(str(nums[k]) if j == k else '%d–%d' % (nums[k], nums[j]))
            k = j + 1
        if not nums and other == [UNNUMBERED]:    # a book of which only pages without a number are used
            return UNNUMBERED[:1].upper() + UNNUMBERED[1:]
        return ('pp. ' if len(nums) > 1 else 'p. ') + ', '.join(runs) + (''.join('; ' + o for o in other))

    def part_sources(self):
        out = ['<section class="part p-sources" id="sources" data-top="sources">', self.L('Sources', 'h2'), '<ul>']
        used, volume_of = [], {}
        for f in self.facts:
            for ref in f['refs']:
                v = self.entry(ref)['volume']
                w = work_of(v)
                volume_of.setdefault(w, v)
                if w not in used:
                    used.append(w)
        for w in [x for x in self.spec['works'] if x in used] + [x for x in used if x not in self.spec['works']]:
            work = WORKS[w]
            item = BOOKS[volume_of[w]]['item']
            why = self._label('For the Wood-Pigeon’s length.') if w == 'saunders1899' and w not in self.spec['works'] else ''
            # a book whose scanned copy bears a later year than the work says so, in the same words on every page
            when = '%s, %s' % (work['place'], work['year'])
            if str(work['published']) not in work['year']:
                when += ' (the copy scanned is dated %d)' % work['published']
            pages = re.sub(r'^pp\. ', 'Pages ', re.sub(r'^p\. ', 'Page ', self.pages_of(w)))
            line = self.T('data-source', w, '%s, %s. %s. %s.' % (work['author'], work['title'], when, pages),
                          'list: the work (tools/works.json) and the pages of the entries this page stands on',
                          inner='%s, <i>%s</i>. %s. %s.' % (E(work['author']), E(work['title']), E(when), E(pages)))
            out.append('<li>%s%s <a href="https://archive.org/details/%s" data-label>%s</a></li>' % (
                line, (' <span data-label>%s</span>' % E(why)) if why else '', item, E(self._label('The scan'))))
        figs = ([self.spec['hero']] if self.spec.get('hero') else []) + ([self.spec['built']['figure']] if self.spec['built'].get('figure') else [])
        for f in figs:
            made = FIGURES[f['figure']]
            out.append('<li><span data-label>%s</span> %s %s <a href="%s" data-label>%s</a></li>' % (
                E(self._label('Picture:')),
                self.T('data-credit', f['figure'], f['credit'], 'spec: written for this page; ' + picture_reading(f['figure'], f['credit'])),
                self.T('data-credit', f['figure'], 'Public domain: ' + made['ground']['says'].split(';')[0] + '.',
                       'list: where and when the picture was published (figures/figures-made.json, its ground)'),
                E(made['scan']), E(self._label('The scan'))))
        icons = []
        for t in self.spec['eats'].get('tiles', []):
            if t['icon'] not in icons:
                icons.append(t['icon'])
        authors = sorted({ICONS[i]['author'] for i in icons})
        if icons:                                  # a page with no food found shows no icon, and names no maker
            out.append(self.T('data-source', 'icons', 'Food icons by %s, from game-icons.net, licence CC BY 3.0; shown in the page’s ink.' % ' and '.join(authors),
                              'list: the makers of the icons this page shows (page/icons.json)', 'li'))
        out.append(self.T('data-source', 'naturalearth', MAP_LINE, 'fixed: the same line on every page (make.py)', 'li'))
        if not any(f['kind'] == 'wikidata' for f in self.facts):     # a page that shows no figure of Wikidata's: what it gave for a weight
            line = wikidata_none_line(self.facts)
            if line is None:
                raise SystemExit('%s: the page shows no figure of Wikidata’s, and its note under “How heavy” does not end in what Wikidata gave '
                                 '(“… : no mass.” or “… ; none of a grown bird.”), or its note under “Wings spread” names Wikidata and does not '
                                 'end in what it gave (“… : no wingspan.”, or “… : one wingspan, …” with the reason why it is not shown)' % self.name)
            out.append(self.T('data-source', 'wikidata', line, 'fixed: the same line on every page that shows no figure of Wikidata, by what its note '
                              'under “How heavy” says Wikidata gave and, where its note under “Wings spread” names Wikidata, by what that note '
                              'says (make.py; ruled 5 Dec 2026)', 'li'))
        elif self.sheet == SHEET_LONG:
            out.append(self.T('data-source', 'wikidata', WIKIDATA_LINE_USED, 'fixed: the same line on every page that shows a figure of Wikidata (make.py)', 'li'))
        elif 'wikidata' in self.spec['built']['weight'] and self.wd_held() == 'read':
            out.append(self.T('data-source', 'wikidata', wd_sources_line(self.wd_read, self.spec['built']['weight']['wikidata']),
                              'wikidata: the item and the reference of the weights this page shows (data/wikidata/%s.json)' % self.name, 'li'))
        else:
            out.append(self.T('data-source', 'wikidata', wikidata_line(self.facts),
                              'fixed: the same line on every page that shows a figure of Wikidata’s, with what the figures are (make.py)', 'li'))
        out.append(self.T('data-source', 'site', SITE_LINE, 'fixed: the same line on every page (make.py)', 'li'))
        out.append('</ul></section>')
        return ''.join(out)

    # ---- the page ----
    def fonts_css(self):
        def face(family, file, fmt, weight='400', style='normal', extra=''):
            with open(os.path.join(HERE, 'fonts', file), 'rb') as fh:
                data = base64.b64encode(fh.read()).decode()
            mime = 'font/woff2' if fmt == 'woff2' else 'font/otf'
            return ("@font-face{font-family:%s;font-style:%s;font-weight:%s;font-display:block;%ssrc:url(data:%s;base64,%s) format('%s')}"
                    % (family, style, weight, extra, mime, data, fmt))
        return ''.join([
            face('CardenioModernBold', 'CardenioModern-Bold.otf', 'opentype'),
            face('Yellowtail', 'Yellowtail-Regular.woff2', 'woff2'),
            face('Jost', 'jost-latin-wght-normal.woff2', 'woff2', '100 900'),
            face('Jost', 'jost-latin-wght-italic.woff2', 'woff2', '100 900', 'italic'),
            face("'Open Sans Condensed'", 'open-sans-greek-wdth75-400-normal.woff2', 'woff2', '100 900', extra='unicode-range:U+0370-03FF;'),
            face('Signs', 'bird-side-signs-a.otf', 'opentype', '100 900'),
            face('Signs', 'bird-side-signs-b.otf', 'opentype', '100 900'),
            face('Signs', 'bird-side-signs-c.otf', 'opentype', '100 900'),
        ])

    def html(self):
        d = self.data
        parts = []
        self.section = 'The bird'
        top = [self.L('The bird', 'p', 'kicker')]
        top.append('<p class="from">%s %s</p>' % (self.L('From old books:'), ' · '.join(
            self.T('data-source', w, '%s, %s' % (WORKS[w]['cite'], WORKS[w]['year']), 'list: the short name and the year of the work (tools/works.json)')
            for w in self.spec['works'])))
        if self.spec.get('intro'):
            top.append('<p class="intro">%s</p>' % self.S(self.spec['intro']))
        for key, title in SECTIONS:
            self.section = title
            parts.append(getattr(self, 'part_' + key)())
        with open(os.path.join(HERE, 'page.css'), encoding='utf-8') as fh:
            css = fh.read()
        if self.sheet == SHEET_MORE and self.extra:        # only where the page shows something the sheet has a rule for
            with open(os.path.join(HERE, SHEET_MORE), encoding='utf-8') as fh:
                css += fh.read()
        if self.sheet == SHEET_MORE and self.extra or self.sheet is None and self.fits:
            with open(os.path.join(HERE, SHEET_FIT), encoding='utf-8') as fh:
                css += fh.read()
        if self.sheet == SHEET_LONG:
            with open(os.path.join(HERE, SHEET_LONG), encoding='utf-8') as fh:
                css += fh.read()
        if self.sheet != SHEET_MORE and self.lines:        # page-more.css has these rules of its own
            with open(os.path.join(HERE, SHEET_LINES), encoding='utf-8') as fh:
                css += fh.read()
        standin = '<p class="standin">%s %s</p>' % (
            self.L('In the game', 'b'),
            self.L('The card, its numbers, its power, its bonus cards and the rulings stand here, as on the live page.'))
        doc = ['<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">',
               '<meta name="viewport" content="width=device-width, initial-scale=1">',
               '<title>%s: the bird side, new layout (mock-up)</title>' % E(d['common']),
               '<style>%s</style>' % self.fonts_css(), '<style>%s</style>' % css, '</head>', '<body>',
               '<header class="bar"><span class="back" data-label>%s</span><span class="close" aria-hidden="true" data-label>%s</span></header>'
               % (E(self._label('‹ All cards')), E(self._label('×'))),
               '<article class="sheet">',
               '<div class="head">%s%s</div>' % (
                   self.T('data-card', 'common', self.spec['name'], 'data: the bird’s name on its card', 'h1'),
                   self.T('data-card', 'scientific', d['scientific'], 'data: the bird’s scientific name on its card', 'div', 'scientific')),
               standin,
               '<main class="bird" id="the-bird" data-top="bird">', ''.join(top), ''.join(parts), '</main>',
               '</article>', ''.join(self.pops), '</body>', '</html>']
        return '\n'.join(doc) + '\n'


def sha_of(rel):
    return FILES[rel]['sha256']


def facts_rows(bird):
    rows = []
    for f in bird.facts:
        base = {'bird': bird.name, 'page': 'mock/%s.html' % bird.slug, 'section': f['section'], 'fact': f['id'], 'kind': f['kind'], 'shown': f['shown']}
        if f['kind'] == 'none':
            rows.append(dict(base, passage='', note='nothing was found; read for it: ' + f['looked']))
            continue
        if f['kind'] == 'wikidata' and f['held'] == 'read':
            wd = bird.wd_read
            st = wd_statement(wd, f['wd'])
            rows.append(dict(base, passage_no='1 of 1', entry=st['statement'], passage=wd_figure_line(wd, st) + ' ' + wd_reference_line(wd, st),
                             book='Wikidata, item %s (CC0)' % wd['item'], text_layer_file=wd['page']['file'], text_layer_sha256=wd['page']['sha256'],
                             scan=wd['page']['url'],
                             proved='read on the item page by tools/wikidata_weight.py (copy fetched %s%s)' % (
                                 wd['page']['fetched'], '; kept as an extract of the statements read, cut from the whole page of sha256 %s' %
                                 wd['page']['extract_of']['sha256'] if 'extract_of' in wd['page'] else ''),
                             note='Wikidata’s figure in Wikidata’s own unit; what the reference is, is read on its own item page; the paper itself was not read'))
            continue
        if f['kind'] == 'wikidata' and f['held'] == 'list':        # the statement of the item page stands where a book's passage would
            w = f['wikidata']
            rows.append(dict(base, passage_no='1 of 1', entry='wikidata:' + w['key'], passage=w['statement'], book='Wikidata (CC0), item ' + w['item'],
                             text_layer_file=w['file'], text_layer_sha256=sha_of(w['file']), scan='https://www.wikidata.org/wiki/' + w['item'],
                             note='Wikidata’s figure, not a book’s; shown as Wikidata gives it, “%s” written “%s”; under it: %s What Wikidata cites: %s'
                                  % (w['unit'], w['unit_shown'], w['cites'], w['reference_read'])))
            continue
        if f['kind'] == 'wikidata':                # Wikidata's figure: the statement as the item page has it, and the pinned copy
            wb, fig = WD['birds'][bird.name], bird.wd(f['wikidata'])
            rows.append(dict(base, passage_no='1 of 1', entry='W:' + f['wikidata'], passage=wikidata_hold.record_line(wb, fig),
                             book='Wikidata, item %s (CC0 1.0)' % wb['item'], text_layer_file=wb['file'], text_layer_sha256=sha_of(wb['file']),
                             scan=wb['url'], whose=wikidata_hold.whose(fig),
                             note='Wikidata’s figure, not a book’s; it cites “%s”, which was not read; %s'
                                  % (WD['works'][fig['cites']]['title'], wikidata_hold.conv_line(fig) or 'shown in the unit’s short form')))
            continue
        for n, ref in enumerate(f['refs'], 1):
            e = bird.entry(ref)
            vol = BOOKS[e['volume']]
            pics = sorted({vol['scans'][str(p['leaf'])] for p in e['parts'] if str(p['leaf']) in vol.get('scans', {})})
            checks = e.get('checks', {})
            note = ''
            if f['kind'] == 'say':
                note = 'a short plain sentence; to be judged against the passage: does it say anything the passage does not?'
            elif f['kind'] in ('quote', 'word'):
                note = 'the shown words stand in the passage exactly' + ('' if n == 1 else ' (this passage is a second ground for the same words)')
            elif f['kind'] == 'number':
                c = e.get('conversion')
                note = ('the book’s figure %s %s; %s; shown as %s' % (e['value'], e['unit'], c['how'], f['shown'])) if c else 'the book’s figure %s %s, shown as %s' % (e['value'], e['unit'], f['shown'])
            rows.append(dict(base, passage_no='%d of %d' % (n, len(f['refs'])), entry=ref, passage=words(e), differences=differences(e),
                             book=cite_long(e['volume']).rstrip('.'),
                             printed_page=','.join(pages_of_parts(e['parts'])) if bird.spec.get('cite_every_page') else str(e.get('page', '')), leaf=','.join(str(p['leaf']) for p in e['parts']),
                             text_layer_file=vol['text_file'], text_layer_sha256=sha_of(vol['text_file']),
                             page_picture=' '.join(pics), page_picture_sha256=' '.join(sha_of(p) for p in pics), scan=e.get('scan', ''),
                             whose='; '.join(x for x in [e.get('by') and 'words of ' + e['by'], e.get('of')] if x),
                             proved=checks.get('words_script', ''), read_on_the_picture=checks.get('words_scan', ''),
                             second_reading=checks.get('words_second_reading', ''), note=note))
    return rows


COLUMNS = ['bird', 'page', 'section', 'fact', 'kind', 'shown', 'passage_no', 'entry', 'passage', 'differences', 'book', 'printed_page', 'leaf',
           'text_layer_file', 'text_layer_sha256', 'page_picture', 'page_picture_sha256', 'scan', 'whose', 'proved', 'read_on_the_picture',
           'second_reading', 'note']


# the record of every other text of a page: what stands under a mark that is not a statement and not a label
TEXT_COLUMNS = ['page', 'mark', 'key', 'text', 'made_from']


def side_by_side(birds):
    css = ('body{font:16px/1.45 system-ui,sans-serif;color:#222;margin:24px;max-width:1500px}table{border-collapse:collapse;width:100%;margin-bottom:36px}'
           'th,td{border:1px solid #bbb;padding:6px 9px;vertical-align:top;text-align:left}th{background:#eee}td.s{width:26%;font-size:17px}td.p{width:40%}'
           'td.k{white-space:nowrap}mark{background:#ffe9a8}small{color:#555}h2{margin-top:34px}')
    out = ['<!doctype html><html lang="en"><head><meta charset="utf-8"><title>What the pages show, beside what the books say</title><style>%s</style></head><body>' % css,
           '<h1>What the three pages show, beside what the books say</h1>',
           '<p>For the second reader. One row per statement of a page. Left: the words the page shows. Middle: the passage or passages they rest on, '
           'in the book’s exact words as the proof holds them (where the shown words stand in the passage exactly, they are marked). '
           'A <b>say</b> is a short plain sentence: the question for it is whether it says anything the passage does not. '
           'A <b>quote</b> or a <b>word</b> stands in the passage letter for letter (the test checks that). A <b>number</b> is the book’s figure '
           'times a stated factor. A <b>none</b> says a thing was looked for and not found. The same rows are in <code>FACTS.tsv</code>, with files and hashes.</p>']

    for b in birds:
        out.append('<h2>%s (%s)</h2><table><tr><th>id</th><th>kind</th><th>The page shows</th><th>The book says</th><th>Where</th><th>Second reader</th></tr>'
                   % (E(b.data['common']), E(b.name)))
        for f in b.facts:
            ps, where = [], []
            for ref in f['refs']:
                e = b.entry(ref)
                t = E(words(e))
                if f['kind'] in ('quote', 'word') and E(f['shown']) in t:
                    t = t.replace(E(f['shown']), '<mark>%s</mark>' % E(f['shown']), 1)
                cut = e.get('cut') or {}
                ps.append('<p>%s%s%s<br><small>%s%s</small></p>' % ('… ' if cut.get('start') else '', t, ' …' if cut.get('end') else '', E(ref),
                          E('; ' + '; '.join(x for x in [e.get('by') and 'words of ' + e['by'], e.get('of')] if x)) if (e.get('by') or e.get('of')) else ''))
                if b.spec.get('cite_every_page') and len(e.get('scans', [])) > 1:      # a passage over a page break: each page's scan
                    scans = ' '.join('<a href="%s">scan of %s</a>' % (E(u), E(page_word(pg))) for u, pg in zip(e['scans'], pages_of_parts(e['parts'])))
                    where.append('<p>%s %s<br><small>%s</small></p>' % (E(cite_short(e['volume'], cited_page(e, True))), scans,
                                 E((e.get('checks') or {}).get('words_second_reading', ''))))
                    continue
                where.append('<p>%s <a href="%s">scan</a><br><small>%s</small></p>' % (E(cite_short(e['volume'], e.get('page'))), E(e.get('scan', '')),
                             E((e.get('checks') or {}).get('words_second_reading', ''))))
            if f['kind'] == 'none':
                ps.append('<p><small>Read for it: %s</small></p>' % E(f['looked']))
            if f['kind'] == 'wikidata' and f['held'] == 'read':
                st = wd_statement(b.wd_read, f['wd'])
                ps.append('<p>%s<br><small>%s</small></p>' % (E(wd_figure_line(b.wd_read, st) + ' ' + wd_reference_line(b.wd_read, st)), E(st['statement'])))
                where.append('<p>Wikidata, item %s <a href="%s">page</a></p>' % (E(b.wd_read['item']), E(b.wd_read['page']['url'])))
            elif f['kind'] == 'wikidata' and f['held'] == 'list':
                ps.append('<p>%s<br><small>Wikidata, item %s; not a book. %s</small></p>' % (E(f['wikidata']['statement']), E(f['wikidata']['item']), E(f['wikidata']['reference_read'])))
            elif f['kind'] == 'wikidata':
                ps.append('<p>%s</p>' % E(wikidata_hold.record_line(WD['birds'][b.name], b.wd(f['wikidata']))))
                where.append('<p><a href="%s">Wikidata</a></p>' % E(WD['birds'][b.name]['url']))
            out.append('<tr><td class="k">%s<br><small>%s</small></td><td class="k">%s</td><td class="s">%s</td><td class="p">%s</td><td>%s</td><td></td></tr>'
                       % (E(f['id']), E(f['section']), f['kind'], E(f['shown']), ''.join(ps), ''.join(where)))
        out.append('</table>')
    out.append('</body></html>')
    return '\n'.join(out) + '\n'


def candidates_md(birds):
    out = ['# Fun facts: the candidates, with their passages', '',
           'Per bird: every candidate, whether it is on the page, the words the page would show, and the passage it rests on in the book’s exact words. '
           'Made by `build/page/make.py` from the page specs and the proved data.', '']
    for b in birds:
        out += ['## %s' % b.data['common'], '', '| # | On the page | Short words | Passage (the book’s exact words) | Book, page | Why (if not on the page) |', '|---|---|---|---|---|---|']
        k = 0
        rows = [(x['head'], x.get('more'), True, '') for x in b.spec['funfacts']] + [({'say': c['say'], 'on': c['on']}, None, False, c['why']) for c in b.spec['candidates']]
        for head, more, on, why in rows:
            k += 1
            says = [head.get('say') or '“%s”' % b.stretch(head['quote'], head.get('from'), head.get('to'))[0]]
            refs = list(head.get('on') or [head.get('quote')])
            if more:
                says.append(more.get('say') or '“%s”' % b.stretch(more['quote'], more.get('from'), more.get('to'))[0])
                for r in (more.get('on') or [more.get('quote')]):
                    if r not in refs:
                        refs.append(r)
            ps = ' <br> '.join('“%s” (`%s`)' % (words(b.entry(r)).replace('|', '\\|'), r) for r in refs)
            wh = ' <br> '.join(cite_short(b.entry(r)['volume'], cited_page(b.entry(r), bool(b.spec.get('cite_every_page')))) for r in refs)
            out.append('| %d | %s | %s | %s | %s | %s |' % (k, 'yes' if on else 'no', ' '.join(says), ps, wh, why))
        out.append('')
    return '\n'.join(out) + '\n'


def main():
    os.makedirs(os.path.join(OUT, 'mock'), exist_ok=True)
    birds, rows, labels, measures, texts = [], [], set(), {}, []
    for name in BIRDS:
        b = Bird(name)
        page = b.html()
        with open(os.path.join(OUT, 'mock', b.slug + '.html'), 'w', encoding='utf-8') as f:
            f.write(page)
        birds.append(b)
        os.makedirs(os.path.join(OUT, 'map', 'birds'), exist_ok=True)
        with open(os.path.join(OUT, 'map', 'birds', b.name + '.json'), 'w', encoding='utf-8') as f:
            json.dump(b.bm, f, indent=1, ensure_ascii=False)
            f.write('\n')
        texts += [dict(t, page='mock/%s.html' % b.slug) for t in b.texts]
        rows += facts_rows(b)
        labels |= b.labels
        per = {}
        for sec, n in b.blocks:
            per.setdefault(sec, []).append(n)
        longest = max(b.sentences, key=lambda s: len(s.split()))
        measures[name] = {'page': 'mock/%s.html' % b.slug, 'bytes': len(page.encode('utf-8')), 'statements': len(b.facts),
                          'by_kind': {k: sum(1 for f in b.facts if f['kind'] == k) for k in ('say', 'quote', 'word', 'number', 'none', 'wikidata')
                                      if k != 'wikidata' or any(f['kind'] == 'wikidata' for f in b.facts)},
                          'blocks': sum(len(v) for v in per.values()), 'words_per_block': per,
                          'most_words_in_a_block': max(n for v in per.values() for n in v),
                          'longest_sentence_words': len(longest.split()), 'longest_sentence': longest,
                          'map': {'frame': b.frame['id'], 'frame_name': b.frame['name'], **b.map_bytes}}
        print('%-26s %7d bytes, %3d statements, %2d blocks, most words in a block %d, longest sentence %d words; frame %s'
              % (b.slug + '.html', len(page.encode('utf-8')), len(b.facts), measures[name]['blocks'], measures[name]['most_words_in_a_block'],
                 measures[name]['longest_sentence_words'], b.frame['id']))
    with open(os.path.join(OUT, 'FACTS.tsv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, COLUMNS, delimiter='\t', lineterminator='\n', quoting=csv.QUOTE_NONE, escapechar='\\', quotechar=None)
        w.writeheader()
        for r in rows:
            w.writerow({c: str(r.get(c, '')).replace('\t', ' ').replace('\n', ' ') for c in COLUMNS})
    with open(os.path.join(OUT, 'PAGE-TEXTS.tsv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, TEXT_COLUMNS, delimiter='\t', lineterminator='\n', quoting=csv.QUOTE_NONE, escapechar='\\', quotechar=None)
        w.writeheader()
        for t in texts:
            w.writerow({c: str(t.get(c, '')).replace('\t', ' ').replace('\n', ' ') for c in TEXT_COLUMNS})
    with open(os.path.join(OUT, 'FACTS-SIDE-BY-SIDE.html'), 'w', encoding='utf-8') as f:
        f.write(side_by_side(birds))
    with open(os.path.join(OUT, 'FUN-FACT-CANDIDATES.md'), 'w', encoding='utf-8') as f:
        f.write(candidates_md(birds))
    with open(os.path.join(OUT, 'mock', 'measures.json'), 'w', encoding='utf-8') as f:
        json.dump(measures, f, indent=1, ensure_ascii=False)
        f.write('\n')
    with open(os.path.join(HERE, 'labels-seen.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(sorted(labels)) + '\n')
    print('FACTS.tsv: %d rows; PAGE-TEXTS.tsv: %d rows; labels: %d' % (len(rows), len(texts), len(labels)))


if __name__ == '__main__':
    main()
