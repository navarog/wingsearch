#!/usr/bin/env python3
"""sections.py: the bird side laid out in sections, on the generator of the twenty pages (make.py).

    python3 -I sections.py        writes, into the folder above the build (or SECTIONS_OUT_DIR): sections/<slug>.html,
                                  sections/map/<bird>.json, sections/measures.json, FACTS.tsv, PAGE-TEXTS.tsv;
                                  and page/sections/labels-seen.txt

make.py is not changed and still makes the twenty pages of the first layout. This file makes a page in
sections for every bird that has a spec in sections/specs/, with make.py's own pieces: its statements and
their boxes, its bars and rulers, its pictures, its map block (make.Bird.part_lives, as it is) and its fonts.

A bird needs no page in the first layout and no book. One of the twenty takes its books and the lines of its
map from its first page's spec (page/specs/); a bird after them has none, and brings one file of each kind
beside the twenty's lists: its data (data/<scientific name>.json: the proved passages of its book, or the card
alone), its pinned files (tools/sections-sources/), its links out (sections/links/), its readings
(sections/readings/, sections/icon-readings/). Without a book the map is filled only for sentences of the
article that name a land of the map's set; where none does, the Range has lines and no map, and a note says so.

A page in sections rests on five kinds of source, and every line or tile names its own:

    a book          an entry of the proved data, as on the first pages (say, quote, word, number)
    Wikipedia       a sentence of the pinned revision of the bird's article:  "on": ["wp:<section>/p<n>/s<n>"]
    Wikidata        a statement of the pinned copy of the bird's item:        "on": ["wd:P141"]
    the game card   a value of the card, from the site's own data:            "on": ["card:nest"]
    a data set      a cell of the pinned release of AnAge:                    {"ds": "weight"}

Statements a page in sections has besides make.py's five:

    fig     a figure read in a Wikipedia sentence, with the words it stands in there ("as"): {"fig": "34–58", "unit": "cm", "as": "34 to 58 cm"}
    wd      a value of a Wikidata statement, in Wikidata's words:                           {"wd": "P141"}
    wpw     a word or a few of a Wikipedia sentence, exactly (under a food sign):           {"wpw": "wp:…", "from": "…", "to": "…"}
    wpq     words of a Wikipedia sentence, exactly, shown as Wikipedia's: a block under CC BY-SA 4.0
    card    what the game card prints:                                                      {"card": "nest"}
    ds      a line that a fixed pattern makes of the bird's row of the data set (dataset/): {"id": "anage-weight", "ds": "weight"}
            the spec gives no words; the archive lies in no folder of the build, and ANAGE_ARCHIVE names its place

The parts of a page stand in one order on every page (ORDER); a page leaves out a part it has nothing sourced
for, may give a part its own title, and opens with one part of its own choice, the lead. The map is the one
make.py builds. A page in sections is built only on the map base that draws no border: this file refuses
the other one.

Standard library only. No request. The pages are static: no script, everything inside the file.
"""
import base64
import csv
import hashlib
import math
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.dirname(HERE)
TOOLS = os.path.join(WS, 'tools')
SPECS = os.path.join(HERE, 'sections', 'specs')

# The map tools and the map base are the build's own: tools/map_rule.py, and the base that draws no border in the
# folder `map` beside the build (where make.py looks for it too, when the build stands beside its pages).
# BIRD_MAP_TOOLS names another folder that holds a map_rule.py to draw with, and BIRD_MAP_DIR another base.
_map_tools = os.environ.get('BIRD_MAP_TOOLS') or ''
if not _map_tools and os.path.isfile(os.path.join(os.path.dirname(WS), 'map', 'areas.json')):
    os.environ.setdefault('BIRD_MAP_DIR', os.path.join(os.path.dirname(WS), 'map'))
if _map_tools:
    _map_tools = os.path.abspath(_map_tools)
    os.environ.setdefault('BIRD_MAP_DIR', os.path.join(os.path.dirname(_map_tools), 'map'))
    sys.path.insert(0, _map_tools)
    import map_rule  # noqa: E402,F401  (imported first, so that make.py draws with this one)
    sys.path.remove(_map_tools)
sys.path.insert(0, HERE)
import make  # noqa: E402
sys.path.insert(0, TOOLS)
import overlap  # noqa: E402
import map_ruled  # noqa: E402
import ties  # noqa: E402
import wikidata_entity  # noqa: E402
import wikipedia_read  # noqa: E402

E = html.escape
map_rule = make.map_rule

# A row of an open data set (AnAge): the folder dataset/ beside page/ and tools/. It stands by itself and is loaded
# only when a spec asks for a line of the kind `ds`, so that a page without one needs neither the folder nor the
# archive. The archive lies in no folder of the build: ANAGE_ARCHIVE names its place.
DATASET = os.path.join(WS, 'dataset')
_dataset = {}


def dataset():
    """What this file uses of dataset/: the reader of the archive ('anage'), the rule, the record and the reading of a
    page's record ('rule', 'record', 'stands'), the pin, the table of the pinned archive and the patterns' readings."""
    if not _dataset:
        if not os.path.isfile(os.path.join(DATASET, 'anage_rule.py')):
            raise SystemExit('a spec asks for a line of a data set ("ds"), and the build has no folder dataset/')
        place = os.environ.get('ANAGE_ARCHIVE')
        if not place or not os.path.isfile(place):
            raise SystemExit('a spec asks for a line of a data set ("ds"), and %s. The archive lies in no folder of the build: set ANAGE_ARCHIVE to its place '
                             '(dataset/README.md)' % ('ANAGE_ARCHIVE names no file (%s)' % place if place else 'ANAGE_ARCHIVE is not set'))
        sys.path.insert(0, DATASET)
        import anage, anage_record, anage_rule, anage_stands  # noqa: E401,E402
        pin = anage.read_pin()
        try:
            table = anage.load(place, pin, anage_rule.COLUMNS + anage_rule.QUALIFYING)
        except anage.Refused as e:
            raise SystemExit('the archive that ANAGE_ARCHIVE names is not the pinned one: %s' % e)
        _dataset.update(anage=anage, record=anage_record, rule=anage_rule, stands=anage_stands, pin=pin, table=table, read=anage_record.readings())
    return _dataset


def dataset_labels():
    """The fixed words that a line of the data set brings onto a page under the mark of a label: the small title of its
    box, the line on the references, and the words of its links. They are approved in the module's own list
    (dataset/anage-words-approved.txt, which its test holds to the rule) and not a second time among the build's
    labels. Empty in a run where no page shows such a line."""
    if not _dataset:
        return set()
    rule = _dataset['rule']
    return {rule.BOX_TITLE, rule.BOX_REFERENCES, rule.BOX_LINK, rule.SOURCES_LINK, rule.LICENCE_LINK}


def per_bird(folder):
    """The files of a folder that holds one file a bird (<scientific name>.json), in the order of their names:
    [(the scientific name, what the file holds)]. The twenty pages built first stand in lists that are one file for
    all of them, and those lists are closed; every bird after them brings a file of its own, so that two builders
    never write the same file and what they made joins by putting the files side by side."""
    if not os.path.isdir(folder):
        return []
    out = []
    for f in sorted(os.listdir(folder)):
        if f.endswith('.json'):
            doc = make.read_json(os.path.join(folder, f))
            if doc.get('bird') != f[:-5]:
                raise SystemExit('%s: the file names the bird “%s”, its own name says “%s”' % (os.path.join(folder, f), doc.get('bird'), f[:-5]))
            out.append((f[:-5], doc))
    return out


# the pinned files besides the books: the twenty's list, and one file a bird after them (tools/sections-sources/<scientific name>.json)
SOURCES = dict(make.read_json(os.path.join(TOOLS, 'sections-sources.json'))['files'])
for _name, _doc in per_bird(os.path.join(TOOLS, 'sections-sources')):
    for _k, _v in _doc['files'].items():
        if _k in SOURCES:
            raise SystemExit('tools/sections-sources/%s.json lists %s, which another list holds already' % (_name, _k))
        SOURCES[_k] = _v
SOURCES_DIR = os.environ.get('BIRD_SIDE_SOURCES') or os.path.join(WS, 'sources')
# the links out: the twenty's list, and one file a bird after them (page/sections/links/<scientific name>.json)
LINKS = make.read_json(os.path.join(HERE, 'sections', 'links.json'))
LINKS['birds'] = dict(LINKS['birds'])
for _name, _doc in per_bird(os.path.join(HERE, 'sections', 'links')):
    if _name in LINKS['birds']:
        raise SystemExit('page/sections/links/%s.json: the bird stands in page/sections/links.json already' % _name)
    LINKS['birds'][_name] = {k: _doc[k] for k in ('e', 'a', 'w') if _doc.get(k)}
READINGS = make.read_json(os.path.join(HERE, 'sections', 'readings.json'))['readings']
# the readings of the birds that came after the first three: one file per bird (page/sections/readings/<scientific name>.json)
_per_bird = os.path.join(HERE, 'sections', 'readings')
if os.path.isdir(_per_bird):
    for _f in sorted(os.listdir(_per_bird)):
        if _f.endswith('.json'):
            READINGS = READINGS + make.read_json(os.path.join(_per_bird, _f))['readings']
# A reading is held to the very words read: the line, then the words it rests on. The record keeps the SHA-256 of
# those words (“key_sha256”), the line, and where its grounds stand, never the grounds themselves: a ground may be a
# sentence of Wikipedia's, and no file of this build but the pinned article holds one (ruled 5 Dec 2026, S9).
# (A file written while a page is under way may still carry the words themselves as “key”; it is hashed here.)
READ = {}
for _r in READINGS:
    READ[(_r['bird'], _r.get('key_sha256') or hashlib.sha256(_r['key'].encode('utf-8')).hexdigest())] = _r   # the last reading of these very words
# What every font file a page may carry holds, from the file's own character map (tools/sections_fonts.py writes the list).
FONTS = make.read_json(os.path.join(HERE, 'sections', 'fonts', 'fonts.json'))['files']
MORE_LETTERS = [('sections/fonts/jost-latin-ext-wght-normal.woff2', 'normal'), ('sections/fonts/jost-latin-ext-wght-italic.woff2', 'italic')]
FONTS_PLACE = '/*the fonts*/'
# a picture held against its word by a reader who saw the picture first: (icon, word) -> the reading
ICON_READINGS = {(r['icon'], r['word']): r for r in make.read_json(os.path.join(HERE, 'sections', 'icon-readings.json'))['readings']}
# and, for a bird after the twenty, the pairs read for its page that the list above does not hold (page/sections/icon-readings/<scientific name>.json).
# A page takes a reading from the list above or from its own bird's file, never from another bird's: its bytes do not hang on a file of another builder's.
ICON_READINGS_OF = {}
for _name, _doc in per_bird(os.path.join(HERE, 'sections', 'icon-readings')):
    for _r in _doc['readings']:
        if (_r['icon'], _r['word']) in ICON_READINGS:
            raise SystemExit('page/sections/icon-readings/%s.json reads %s under “%s” again; page/sections/icon-readings.json holds that pair' % (_name, _r['icon'], _r['word']))
        ICON_READINGS_OF.setdefault(_name, {})[(_r['icon'], _r['word'])] = _r

# The parts, in the one order every page keeps, each with its usual title and the sign beside its heading: an
# icon the build already holds (page/icons.json), or none. No heading has a sign today: of the nine signs tried
# from the icons the build holds, a reader who saw each picture before its word said three do not fit (a tape
# beside “Its size”, a feather beside “Behaviour”, a hand beside “Conservation”) and one fits only some birds
# (a pine beside “Habitat”); the build holds no better picture for them, and this work draws none
# (sections/icon-readings.json; RULES-SECTIONS.md, DECISION S5). A sign set here is shown only on a reader's
# “fits” or “stand-in” for that icon beside that title.
ORDER = ['lead', 'size', 'habitat', 'food', 'nesting', 'behaviour', 'range', 'conservation', 'fun', 'names']
PARTS = {
    'lead': ('', None),
    'size': ('Its size', None),
    'habitat': ('Habitat', None),
    'food': ('Food', None),
    'nesting': ('Nesting', None),
    'behaviour': ('Behaviour', None),
    'range': ('Range', None),
    'conservation': ('Conservation', None),
    'fun': ('Fun facts', None),
    'names': ('Its names', None),
    'sources': ('Sources', None),
}
WIDE = {'lead', 'size', 'range', 'fun'}          # these take the whole width of the grid at a desk's width
RULER_ENDS = [10, 25, 50, 90, 100, 150, 200, 250, 300, 400, 500, 1000, 1500, 2000, 2500, 5000, 10000, 15000, 20000, 25000, 50000, 100000, 250000, 500000, 1000000]
MAP_DRAWS_NO_BORDERS = make.MAP_DRAWS_NO_BORDERS    # the first sentence of the box “About this map”: make.py's, the same on every page
# What a Red List status means, in one line. The page's own words: no source that this work may ask states
# the categories (RULES-SECTIONS.md, DECISION S4). The key is Wikidata's word for the status.
STATUS_MEANS = {
    'least concern': 'Least Concern: the Red List’s name for a species that is not threatened, and not close to it.',
    'near threatened': 'Near Threatened: the Red List’s name for a species that is not threatened now, but close to it.',
    'vulnerable': 'Vulnerable: the Red List’s name for a species at high risk of dying out in the wild.',
    'endangered': 'Endangered: the Red List’s name for a species at very high risk of dying out in the wild.',
    'critically endangered': 'Critically Endangered: the Red List’s name for a species at extremely high risk of dying out in the wild.',
}
STATUS_READ_NOTE = 'The status is read from Wikidata alone; this site has not read the Red List itself.'
# which words of a page are under which licence: one line of the sources, in two forms (with and without a block of Wikipedia's words).
# Both end with the sentence on a book's own words: a page quotes an old book in quotation marks here and there (“three in
# number”, a caption, a place on the map), and those words are the book's, not this site's wording.
BOOKS_OWN_WORDS = 'Words in quotation marks are an old book’s own, unless the page marks them as Wikipedia’s; the books are in the public domain.'
# Wikipedia's quoted words stand in four places: behind an “i” (how a figure is written), in the map's legend, under a food picture,
# and as a figure that the article writes in words (note 19 of the second reading of the seventeen).
LICENCE_NOTE = {
    True: ('Words in a box marked “Wikipedia · CC BY-SA 4.0” are Wikipedia’s own and stay under that licence; so do the few words of '
           'Wikipedia’s quoted behind an “i”, in the map’s legend, under a food picture or as a figure. ' + BOOKS_OWN_WORDS + ' Every other line is '
           'this site’s own wording of a fact. Wikipedia’s sentences are not copied here: an “i” names the place in the article and links to it.'),
    False: (BOOKS_OWN_WORDS + ' The few words of Wikipedia’s quoted behind an “i”, in the map’s legend, under a food picture or as a figure '
            'are Wikipedia’s own, under CC BY-SA 4.0. Every other line of this page is this site’s own wording of a fact. '
            'Wikipedia’s sentences are not copied here: an “i” names the place in the article and links to it.'),
}
# the same line on a page that rests on no book (B1): it says nothing of a book's words
LICENCE_NOTE_NO_BOOK = {
    True: ('Words in a box marked “Wikipedia · CC BY-SA 4.0” are Wikipedia’s own and stay under that licence; so do the few words of '
           'Wikipedia’s quoted behind an “i”, in the map’s legend, under a food picture or as a figure. Every other line is '
           'this site’s own wording of a fact. Wikipedia’s sentences are not copied here: an “i” names the place in the article and links to it.'),
    False: ('The few words of Wikipedia’s quoted behind an “i”, in the map’s legend, under a food picture or as a figure '
            'are Wikipedia’s own, under CC BY-SA 4.0. Every other line of this page is this site’s own wording of a fact. '
            'Wikipedia’s sentences are not copied here: an “i” names the place in the article and links to it.'),
}
# what the data file says of a passage of a book that a second reader has compared with the cut-out of its page's picture (tools/build_data.py)
READ_TWICE = 'read against the picture a second time'
# what stands beside a difference the second reader found, until somebody has looked at the place (tools/second_merge.py writes it)
OPEN_ANSWER = 'NOT YET LOOKED AT'
# under the place of a sentence, in every box that rests on Wikipedia
WP_NOT_COPIED = 'The sentence is not copied here. Wikipedia’s text is under CC BY-SA 4.0.'
MOST_WORDS_OF_A_FIGURE = 8                       # how a figure is written in its sentence: the number, its unit, its hedge, and no more
SITE_LINE = 'Bars and rulers are drawn by code from the numbers above.'
# The Cornell Lab's sites, and the printed forerunner of one of them: linked, never copied. A statement of Wikidata's that names one of
# them as its own source is not shown (RULES-SECTIONS.md, DECISION S6).
LINK_ONLY = ('Birds of the World', 'All About Birds', 'eBird', 'Cornell Lab', 'Macaulay Library')
WD_FILES = ('P181', 'P18', 'P51', 'P10')      # statements whose value is a file: a range map, a picture, a recording, a film. A page shows none.
# “fainter”, not “pale”: in the dark theme the end of a bar that shows the larger figure is the dimmer one, and “fainter” is true of both themes
RULER_TWO_ENDS = 'Where a source gives two figures, the fainter end of a bar or a line shows the larger.'
STATUS_WHEN = {'edition': 'From the Red List’s edition of %d.', 'published': 'From a source published in %d.', 'retrieved': 'As Wikidata looked it up in %d.'}
STATUS_FROM = 'Read from Wikidata alone, not from the Red List itself.'
# S1 (ruled 5 Dec 2026): a sentence of Wikipedia's that names a land the map has may add a fill or take one away. Such a place is
# marked in the legend as Wikipedia's; “Not here” is a kind of its own, drawn as plain land; the box “About this map” says so.
MOST_WORDS_OF_A_PLACE = 6     # of Wikipedia's words for one land of the map: its name as the sentence writes it
MOST_WORDS_OF_PLACES = 20     # and for a row of lands that one sentence names one after the other
MAP_KIND_NOT_HERE = 'not-here'
# Which lands a sentence fills (DECISION 3 of the seventeen pages, rule (a), in force since 6 Dec 2026; RULES-SECTIONS.md, section 10):
# a land that the sentence names as a place of the bird is filled whole, also where the sentence means a part of it; a land named as an
# end of a range is filled only where it joins the map's other fills; a land named for a cut-off population, or with a hedge, is not
# filled. Where the words before the land's name can tell that it is a part, an end or hedged, the generator refuses the fill unless the
# spec says by which clause it is filled ("rule"), and the place's second reader is then told the clause.
MAP_RULES = {
    'named': 'the sentence names the land as a place of the bird, and no hedge and no cut-off population is meant of it',
    'part': 'the sentence names a part of the land; a part fills the land whole, as a book’s part does',
    'end': 'the sentence names the land as an end of the bird’s range, and on the map it joins the other fills',
}
# A place that rests on a sentence may name one second sentence of the pinned article ("sentence_before"), where its own sentence does
# not say what its lands are and a sentence before it in the same paragraph does (answered on 14 Dec 2026). The second sentence is a
# ground for the place's second reader, after the place's own, and nothing of the page: the place shows its words of its own sentence
# as before, and the page and its record of facts are what they are without the key. The generator holds that it is a sentence of the
# pinned revision, of the paragraph of the place's own and before it, one and no more, on a filled place of a page made after the first
# twenty; whether the two together say what the map does with the land, the reader holds. The place's line says so in this clause:
SECOND_SENTENCE = 'sentence_before'
MAP_SECOND_SENTENCE = ' A second sentence of the article is given with the first, one that stands before it in the same paragraph: it says what the first speaks of.'
MAP_PART_WORDS = re.compile(r'(?:\b(?:north|south|east|west|centr|interior|coast|inland)\w*(?:[- ](?:north|south|east|west|centr)\w*)?|\bparts?|\bmuch|\bmost|\bhalf|\bportions?'
                            r'|\bcorner|\btip|\bedges?|\bextreme|\bfar|\bupper|\blower|\bregions?|\bareas?)(?:\s+(?:and|or|to)\s+[\w-]+)?(?:\s+of)?(?:\s+the)?\s*$', re.I)
MAP_END_WORDS = re.compile(r'\b(?:north|south|east|west)(?:ward)?s?\s+(?:to|as far as|through)\b|\bas far(?:\s+\w+)?\s+as\b|\bfrom\b|\bdown to\b|\bup to\b', re.I)
MAP_HEDGE_WORDS = re.compile(r'\b(?:isolated|disjunct|separated?|cut[- ]off|relict|vagrants?|accidental|reported|possibl[ey]|perhaps|probabl[ey]|may|might|occasional(?:ly)?'
                             r'|rare(?:ly)?|sometimes|casual(?:ly)?|strays?|stragglers?|formerly|once|extinct|extirpated|introduced)\b', re.I)


def map_rule_words(text, name):
    """What the words of a sentence around a land's name tell of how it is named: a set of 'part', 'end', 'hedge' (empty where
    the words tell nothing), and the few words judged by."""
    at = text.find(name)
    first = re.search(r'[A-Z]', name)                # the shown words may begin before the name itself (“parts of Colombia”, “the Philippines”)
    at += first.start() if first and at > 0 else 0
    before = text[:at]
    window = ' '.join(before.split()[-5:])
    wide = ' '.join(before.split()[-12:]) + ' ' + ' '.join(text[at + len(name):].split()[:4])
    out = set()
    if MAP_PART_WORDS.search(before.rstrip()):
        out.add('part')
    if MAP_END_WORDS.search(window) or (re.search(r'\bto\b', window, re.I) and re.search(r'\bfrom\b', before, re.I)):
        out.add('end')
    if MAP_HEDGE_WORDS.search(wide):
        out.add('hedge')
    return out, window


# What the reader of a place that a book fills is told of the rule (the first layout's rule of names, map/RULE.md), for a bird after
# the twenty; and what of a place that a ruling fills (map/ruled-words.json).
MAP_BOOK_RULE = ('The page’s rule for a book: a place is filled when the book says the bird is there and the book’s words hold the name of an area of the map, or an older or '
                 'shorter name of the same land; the whole area is then filled, also where the book means only a part of it. A limit (“north to …”, “as far as …”), a direction, '
                 'a river, a range of mountains, or a place where the book says the bird is missing or only a straggler is not filled.')
MAP_BOOK_RULING = 'This place is filled by a ruling and not by a name: %s Judge by the ruling.'
# The list of ruled words (map/ruled-words.json; tools/map_ruled.py reads and holds it). One entry of it fills a place for its
# words alone, as the second build had it, and every page made since rests on that (MAP_RULED). Every other entry holds only
# where the spec of a place names it ("ruled": "<the entry's words>"): the place is then held against the entry, or refused,
# and its second reader is given the entry with whose word it stands on: the owner's ruling, or a reading that he has not ruled.
MAP_RULED_LIST = map_ruled.doc(map_rule.map_dir())
MAP_RULED = map_ruled.for_their_words_alone(MAP_RULED_LIST)
_faults = map_ruled.faults(MAP_RULED_LIST, map_rule.areas())
if _faults:
    raise SystemExit('The list of ruled words (map/%s) is not whole: %s.' % (map_ruled.FILE, '; '.join(_faults)))
MAP_RULED_PLACE = 'This place rests on an entry of the map’s list of ruled words, “%s”, and not on the rule of names. %s The entry’s standing: %s. Judge the place by the entry.'
MAP_RULED_FEWER = ' Of the entry’s areas the page leaves out %s, and names this ruling for it: “%s” (%s).'
MAP_RULED_LESS = (' Of the entry’s areas the page leaves out %s. The entry is drawn less the lands that the sentence itself excepts, and the sentence names each of '
                  'these: judge whether it excepts them.')
MAP_GROUND_WORD = ' The legend’s word rests on: %s.'
MAP_GROUND_FEWER = ' The page’s ground for filling fewer areas than the entry’s: %s.'
# A quotation in a ground of the page's own words ("why": {"say": …, "on": […]}): what stands between “ and ” there is a run of
# words of one of the passages the ground names, or a word of the legend. A page says among its sources that words in
# quotation marks are a source's own; a ground once quoted another page's words (found by a second reading, 7 Dec 2026).
QUOTED = re.compile(r'“([^“”]*)”')
QUOTE_GAP = re.compile(r'\s*(?:\[…\]|…)\s*')


def run_stands(pieces, text):
    """Do the pieces of a quotation stand in a text, each as a run of whole words, one after the other?"""
    at = 0
    for piece in pieces:
        while True:
            i = text.find(piece, at)
            if i < 0:
                return False
            j = i + len(piece)
            if not (piece[0].isalnum() and i > 0 and text[i - 1].isalnum()) and not (piece[-1].isalnum() and j < len(text) and text[j].isalnum()):
                break
            at = i + 1
        at = j
    return True
MAP_NOT_HERE = 'Not here'
MAP_WIKIPEDIAS = 'Wikipedia'
MAP_LEGEND_WORDS = frozenset(list(map_rule.KIND_WORD.values()) + [MAP_NOT_HERE, MAP_WIKIPEDIAS])     # what a ground may quote beside its passages' words


def ruled_names():
    """The names under which a ground may quote a row of the list of ruled words: the entry's words and its other spellings,
    whole; and, for words with “…” in them, the words before it with the mark (“Throughout Europe …”). A page made before the
    list was in the build names a ruling so in its ground, and those words are a book's own: each row is one."""
    names = set()
    for key, entry in MAP_RULED_LIST['words'].items():
        for form in map_ruled.forms(key, entry):
            form = ' '.join(form.split())
            names.add(form)
            if '…' in form:
                names.add(form.split('…')[0].strip() + ' …')
    return frozenset(names)


MAP_RULED_NAMES = ruled_names()
MAP_WIKIPEDIA_NOTE = ('A place marked “Wikipedia” in the list beside the map is filled, or left unfilled, for a sentence of Wikipedia’s that names it; '
                      'every other place is filled for an old book’s words. Not here: the sentence says the bird is missing from that land, and the map leaves it plain.')
# B1 (ruled 6 Dec 2026): a bird without a book, or whose book names no land the map has: its map is filled only for sentences of
# Wikipedia's that name a land of the map's set, each marked as Wikipedia's. The fixed words of the map then speak of the sentence
# where make.py's speak of the book (the key is make.py's text, the value what such a page shows in its place).
MAP_LIVES_WORDS = ('Lives: the book says it is found there. Breeds: it nests and raises its young there. '
                   'Winters: it spends the winter there. All year: it stays there the whole year.')
MAP_WITHOUT_A_BOOK = {
    make.MAP_DRAWS_NO_BORDERS: 'This map draws no borders. A filled area shows where a sentence of Wikipedia’s places the bird, not whose land it is.',
    MAP_LIVES_WORDS: ('Lives: the sentence says it is found there. Breeds: it nests and raises its young there. '
                      'Winters: it spends the winter there. All year: it stays there the whole year.'),
    make.HOW_THE_MAP_IS_MADE: (
        'One map of the world serves every bird. On this page a place is drawn when a sentence of Wikipedia’s says the bird is there and names an '
        'area of a fixed set. The whole area is then filled, also where the sentence means a part of it; the legend keeps the sentence’s own words '
        'for the place. A direction, a river, a range of mountains, or a place whose name is no area’s name is not drawn, even where it lies inside '
        'an area. The picture is cut to a frame of a fixed list: the one made for what is filled, or else the smallest that holds it. Two birds '
        'found in the same stretch of the world get the same frame.'),
    MAP_WIKIPEDIA_NOTE: ('Every place in the list beside the map is filled for a sentence of Wikipedia’s that names it, and is marked “Wikipedia”; '
                         'no place is filled for an old book’s words.'),
}
MAP_LINE_WIKIPEDIA_ALONE = 'Map: shapes from Natural Earth, public domain; drawn by this site from Wikipedia’s words, as the legend says.'
# B5 (ruled 6 Dec 2026): a bird whose item has no status with a reference. The Conservation part says so, as a thing looked for and
# not found; the generator reads it in the pinned item itself, and the page then states no status at all.
NO_STATUS = 'Wikidata gives no status with a reference.'
NO_STATUS_FROM = 'Looked for on Wikidata alone; this site has not read the Red List itself.'
NO_STATUS_LOOKED = {'none': 'Wikidata, item %s, as it stood on %s: it has no statement “IUCN conservation status”.',
                    'bare': 'Wikidata, item %s, as it stood on %s: its statement “IUCN conservation status” names no source.',
                    # a statement of the rank “deprecated” is one Wikidata itself marks as not to be used: it is no status the item gives,
                    # and “it has no statement” would be untrue of the item
                    'deprecated': 'Wikidata, item %s, as it stood on %s: it has no statement “IUCN conservation status” but of the rank “deprecated”.'}
RANK_DEPRECATED = 'Wikidata gives this statement the rank “deprecated”.'      # said to a reader of such a statement, after the statement and its source
# The ties (ruled 6 Dec 2026): a bird whose status or article Wikidata holds on another item than the card's own is taken by its row
# of the list of ties (tools/ties.py, tools/in/ties.json). Its page says under which name Wikidata holds what it took, in these fixed
# words and no others: at the status (the Conservation part) and at the article (the Sources). The tie itself is never shown as a fact.
# Each line is made here from the names the pinned items carry, is a text of the page (PAGE-TEXTS.tsv) and stands in the sheet for
# translation (the frame is translated; a scientific name and a title stay). The row's “says” names which of them a bird's page shows.
TIE_WORDS = {
    'status-name': 'Wikidata holds this status under the name %s.',
    'article-name': 'Wikidata links this article under the name %s.',
    'site-link': 'That name is tied to the card by this site’s own list of species, which gives the card the article that Wikidata links under that name; the tie rests on no statement of Wikidata’s.',
    'subspecies-held': 'The card’s own name, %s, is the name of a subspecies; the name on Wikidata is the name of a species.',
    'subspecies-status': 'The card names a subspecies, %s; the status is the species’.',
    'subspecies-article': 'The card names a subspecies, %s; the article is the species’.',
    'title': 'Wikidata links the title “%s”; the article stands under the title “%s”.',
}
WD_LINE = 'Wikidata’s item of the bird (%s) says: %s: %s%s.'
WD_LINE_TIED = 'Wikidata’s item %s, under the name %s, says: %s: %s%s.'       # a statement of an item that is not the card's own (a tied bird)
TIE_MADE = 'ties: the bird’s row of the list of ties and the names of the pinned items (tools/ties.py); the frame is the build’s (sections.py, TIE_WORDS)'
# what a second reader is asked of a sentence that speaks of a status, on a page that shows none
STATUS_NONE_SHOWN = ('Wikidata gives this bird no Red List status with a reference, and the page shows no status. The sentence of Wikipedia’s given as the '
                     'ground speaks of a status or a listing; the page does not state one from it.')
# A sentence is known as one that speaks of a status by its words (STATUS_SENTENCE), and the word “IUCN” is one of them. A sentence may
# name the IUCN for something else (how the bird is classed). On a page that shows no status the question above is then untrue of it,
# and a reader says so. The row of "status_read" may say it: "names_the_body": true. The generator takes that only on a page that shows
# no status, and only of a sentence that is known by the word “IUCN” alone (without the word it holds none of the words such a sentence
# is known by); the sentence is still named in the spec and still read by a second reader, who is asked this instead.
STATUS_BODY_NAMED = ('Wikidata gives this bird no Red List status with a reference, and the page shows no status. The sentence of Wikipedia’s given as the '
                     'ground names the IUCN and speaks of no status and of no listing of the bird; the page states no status from it.')
THE_BODY = re.compile(r'\bIUCN\b', re.I)
# A sentence may also be known by a word that stands in it in its plain sense (a population that is said to be extirpated from a
# land) and speak of no status and of no listing at all. On a page that shows no status the first question is untrue of it too. The
# row of "status_read" may say it: "speaks_of_no_status": true. The generator takes that only on a page that shows no status, and
# only of a sentence that holds neither the word “IUCN” nor the words “Red List” (answered on 14 Dec 2026: a sentence that names
# the body goes by "names_the_body" or by the first question) and that does hold a word such a sentence is known by; a row says
# one of the two words. The sentence is still named in the spec and still read by a second reader, who is asked this instead.
STATUS_PLAIN_SENSE = ('Wikidata gives this bird no Red List status with a reference, and the page shows no status. The sentence of Wikipedia’s given as the '
                      'ground speaks of no status and of no listing of the bird: a word by which a sentence that speaks of one is known stands in it in its plain sense; '
                      'the page states no status from it.')
SPEAKS_OF_NO_STATUS = 'speaks_of_no_status'
THE_LIST = re.compile(r'\bRed List\b', re.I)
# A key of a place of "map_wikipedia" or of a row of "status_read" that the generator does not read does nothing: the page is made as if it were not
# there. One that is a key the generator reads but for a hyphen, an underscore, a blank or a capital is a slip of the hand, and is refused with the
# key it is taken for (answered on 16 Dec 2026).
PLACE_KEYS = ('word', 'kind', 'area', 'rule', 'ruled', 'narrower', 'why', SECOND_SENTENCE)
ROW_KEYS = ('on', 'why', 'names_the_body', SPEAKS_OF_NO_STATUS)


def taken_for(holder, known):
    """(a key of a place or of a row that is one of the known keys but for a hyphen, an underscore, a blank or a capital, that known key); None where it has none."""
    bare = lambda k: re.sub(r'[-_ ]', '', k).lower()
    return next(((k, r) for k in holder for r in known if k not in known and bare(k) == bare(r)), None)
# The least a page must have (9 Dec 2026; before it a page had 26 statements or more and a thinner one was not shown):
# the lead, and one more part that holds a statement resting on a pinned source of its own: a sentence of the pinned
# article, a statement of the pinned item (a status read from Wikidata counts) or a passage of a book. What the game
# card prints does not count, and neither does a note of what was looked for and not found, nor a line made of a row
# of a data set (written by nobody: a page is not made of such lines alone). Below that the generator
# refuses in the words of LEAST, and the bird is set aside and listed (tools/batch_aside.py looks for these words).
LEAST = ('SET ASIDE: the page has less than the least a page must have: the lead, and one more part, each holding a statement that rests on a pinned source '
         '(a sentence of the pinned article, a statement of the pinned item, a passage of a book; what the game card prints, a note of what was not found '
         'and a line made of a row of a data set do not count). %s. The bird is set aside and listed')
# The Range and the Conservation part stand on every page, because each has words of its own where its source has
# nothing: a note in the map's place, and the line that Wikidata gives no status with a reference.
ALWAYS = ('range', 'conservation')
# A part of ORDER that a page does not have shows one fixed line in the part's place, under the part's heading
# (RULES-SECTIONS.md, section 6). The words are this one constant and one line of sections/labels-approved.txt; they
# say nothing of the bird, carry no “i”, are no statement of the record and are not counted as one. The section carries
# the mark data-unwritten="<part>", so that a script tells a part that stands (data-top) from one that shows the line.
UNWRITTEN = 'Not written yet: no free source was found for this part.'
# The link that follows the line, to the form on which anyone can propose the part, is not written here: the page
# asks for nothing, and the site's frame adds the link by its own function. The form's file name is the page's mark
# (data-propose), so that the frame can hold it against the form it links; the address is written into no page. This
# is the one place of the build that names the form and its address.
PROPOSE = {'address': 'https://github.com/navarog/wingsearch/issues/new', 'form': 'bird-page-correction.yml'}
SHEET_UNWRITTEN = 'sections-unwritten.css'        # the look of the line: carried only by a page that shows it
# S3 (ruled 5 Dec 2026): Wikidata's status with its year, always; when a sentence of the pinned article states another status or a
# newer year, both are shown, each with its source. The words a sentence that speaks of a status is known by (the writer of a page
# must show such a sentence beside Wikidata's status, or say in the spec why not: "status_read").
STATUS_SENTENCE = re.compile(r'\bIUCN\b|\bRed List\b|\bleast[- ]concern\b|\bnear[- ]threatened\b|\bcritically endangered\b|\bconservation status\b'
                             r'|\b(?:threatened|endangered) species\b|\b(?:listed|classified|classed|assessed|rated|evaluated|categori[sz]ed|uplisted|downlisted)\b[^.]{0,80}\b(?:vulnerable|endangered|threatened|concern)\b'
                             # widened after the second reading (finding 4): a body's own words for a listing that the first pattern let through
                             r'|\bat risk\b|\bspecial concern\b|\bextirpated\b|\b(?:considered|declared|designated|deemed|regarded as)\b[^.]{0,40}\b(?:vulnerable|endangered|threatened)\b'
                             r'|\b(?:vulnerable|endangered|threatened)\b[^.]{0,60}\b(?:Act|[Ll]ist|Committee|COSEWIC)\b', re.I)
# The properties of Wikidata's that count things. A value of theirs with a fraction is not shown (count_gate).
WD_COUNTS = ('P7725',)


def whole_number(amount):
    """Is a quantity of Wikidata's (“+6”, “4.5”) a whole number?"""
    return float(amount) == int(float(amount))


STATUS_ALSO = 'Wikipedia’s article:'
# A note that says a weight or a wingspan was "not found" is held against the whole pinned article: its sentences, and what
# stands in its lists, tables, captions and box (tools/wikipedia_read.py: rest). Where the article has the thing, the note
# says where it stands and that the page does not show it ("stands" in the spec), under the words NOT_SHOWN; it never says
# "not found". Every such note is read by a second reader against that whole text too (grounds_of).
NOT_FOUND = 'Looked for, and not found:'
NOT_SHOWN = 'Not shown:'
READ_NOT_FOUND = 'Read for it, and not found'        # the small title of such a note's box (make.py's), and what stands in its place
READ_NOT_SHOWN = 'Read for it, and not shown'        # where the article has the thing
NOT_FOUND_WORDS = {'weight': r'\bweigh(?:s|t|ts|ed|ing)?\b|\bmass\b|\bgrams?\b|\bounces?\b|\d\s?(?:g|kg|oz|lb)\b',
                   'wingspan': r'\bwing[\s-]?span\b|\bwing[\s-]?spread\b',
                   # how many eggs: the word “clutch”, or a number that stands before “egg” or “eggs” (“two white eggs”, “2–4 eggs”, “a single egg”)
                   'clutch': r'\bclutch(?:es)?\b|\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|single)\b(?:\s*(?:[–-]|to|or|and)\s*\w+)?(?:\s+[a-z-]+){0,3}\s+eggs?\b'}
# The kind of a note is one of those above (the generator searches the whole article by its words), “map” (below), or one of the kinds
# that are the reader's alone: a thing no list of words finds or rules out. Those stand in one file, each with its reason, and a note of
# any other kind is refused (note 16 of the second reading of the seventeen: before, a kind was a free word, and a weight named
# “the weight” was held by nothing but its reader).
READER_ONLY_KINDS = make.read_json(os.path.join(HERE, 'sections', 'reader-only-kinds.json'))['kinds']
# B1: “no land for the map”. The kind “map” is held against the names of the areas of the map's set, as they are written (map_words):
# where the article has one, the note says where it stands and why the map does not show it, and a second reader holds that.
NOT_FOUND_MAP = 'map'


def map_names():
    """The names of the areas of the map's set (the world as a whole aside), in the order of the alphabet."""
    return sorted({a['name'] for a in map_rule.areas().values() if a['level'] != 'world'})


def map_words():
    """The names of the areas of the map's set as one pattern, the longest first; a name is a name only with its capitals."""
    names = sorted(map_names(), key=lambda n: (-len(n), n))
    return r'(?<![\w-])(?:%s)(?![\w-])' % '|'.join(re.escape(n) for n in names)


REST_KIND = {'list': 'a list', 'table': 'a table', 'box': 'the box of the species', 'caption': 'a caption'}
# The credit of the map in the sources: the first layout's line, or this one where a sentence of Wikipedia's fills or clears a land
MAP_LINE_WITH_WIKIPEDIA = 'Map: shapes from Natural Earth, public domain; drawn by this site from the books’ words and, where the legend says so, from Wikipedia’s.'
# Wikipedia's own words in quotation marks on a face carry this line (the sources say: "unless the page marks them as Wikipedia's")
WIKIPEDIAS_WORDS = 'Wikipedia’s words.'
# what a second reader is asked of a sentence that speaks of a status and is not shown beside Wikidata's (S3)
STATUS_NOT_SHOWN = ('Wikidata gives this bird the Red List status “%s” (%s). The sentence of Wikipedia’s given as the ground states no other Red List status of '
                    'the bird, and no newer year for its Red List status: the page need not show it beside Wikidata’s.')
CARD_LINE = 'What the game card prints is named as the card’s; it is the game’s, not a statement about the bird.'
# how a figure's hedge may be worded on the page (the key), for the hedges a source may use (the values)
HEDGES = {'about': ['about', 'around', 'roughly', 'approximately'], 'nearly': ['nearly', 'almost', 'close to'], 'over': ['over', 'more than'],
          'up to': ['up to', 'reaches', 'as many as', 'as much as', 'as long as', 'as large as', 'as heavy as', 'as high as'], 'usually': ['usually', 'generally', 'typically', 'typical'], 'under': ['less than', 'under']}
NUMBER_WORDS = {'a single': 1, 'single': 1, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9,
                'ten': 10, 'eleven': 11, 'twelve': 12}
UNIT_WORDS = {'cm': ['cm', 'centimetres', 'centimetre', 'centimeters', 'centimeter'], 'g': ['g', 'grams', 'gram'], 'kg': ['kg', 'kilograms', 'kilogram'],
              'km/h': ['km/h'], 'days': ['days', 'day'], '°': ['degrees'],
              'eggs': ['eggs', 'egg'], 'egg': ['egg', 'eggs'], 'birds': ['individuals', 'birds'], '%': ['%', 'percent'],
              'clutches': ['clutches', 'clutch'],
              'm': ['m', 'metre', 'metres', 'meter', 'meters'], 'years': ['years', 'year'],
              'mm': ['mm', 'millimetres', 'millimeters'], 'km': ['km', 'kilometres', 'kilometers'], 'pairs': ['pairs', 'pair'], 'weeks': ['weeks', 'week'],
              'months': ['months', 'month'], 'hours': ['hours', 'hour'], 'broods': ['broods', 'brood'], 'ha': ['ha', 'hectares', 'hectare'],
              'km²': ['km2', 'km²'], 'subspecies': ['subspecies'], 'species': ['species'], 'young': ['young', 'chicks', 'nestlings'],
              'acorns': ['acorns'], 'holes': ['holes'], 'trees': ['trees', 'tree'], 'types': ['types', 'type'], 'nests': ['nests', 'nest'],
              'males': ['males'], 'females': ['females'], 'kHz': ['kHz'], 'songs': ['songs', 'song'], 'notes': ['notes', 'note']}
WD_UNITS = {'metre': 'm', 'centimetre': 'cm', 'gram': 'g', 'kilogram': 'kg', 'day': 'days'}


def plural(word):
    """The plain English plural of a bird's kind: eagle, eagles; finch, finches; canary, canaries. (No irregular one: “geese” is not found.)"""
    if re.search(r'(s|x|z|ch|sh)$', word):
        return word + 'es'
    if re.search(r'[^aeiou]y$', word):
        return word[:-1] + 'ies'
    return word + 's'


def unit_words(unit, bird=None):
    """The words by which a sentence may name a figure's unit (UNIT_WORDS). Birds are counted by their own kind's name too
    (“as many as 700 eagles”): the last word of the bird's English name on the card and of the title of its article, in the plural."""
    words = list(UNIT_WORDS.get(unit, []))
    if unit == 'birds' and bird is not None:
        for name in (bird.spec.get('name', ''), bird.wp.get('title', '')):
            last = re.findall(r'[A-Za-z]+', name)[-1:]
            if last and plural(last[0].lower()) not in words:
                words.append(plural(last[0].lower()))
    return words


def span_set(spans):
    """'U+0041-0043, U+0050' -> {0x41, 0x42, 0x43, 0x50}"""
    out = set()
    for r in spans.split(','):
        lo, _, hi = r.strip()[2:].partition('-')
        out.update(range(int(lo, 16), int(hi or lo, 16) + 1))
    return out


def spans_of(cps):
    """{0x41, 0x42, 0x43, 0x50} -> 'U+0041-0043,U+0050', as a style sheet's unicode-range takes it"""
    out, cps = [], sorted(cps)
    i = 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1:
            j += 1
        out.append('U+%04X' % cps[i] if i == j else 'U+%04X-%04X' % (cps[i], cps[j]))
        i = j + 1
    return ','.join(out)


def held(*files):
    """The characters that every one of these font files holds."""
    sets = [span_set(FONTS[f]['holds']) for f in files]
    return set.intersection(*sets)


LATIN = held('fonts/jost-latin-wght-normal.woff2', 'fonts/jost-latin-wght-italic.woff2')
MORE_LATIN = held(*[f for f, _ in MORE_LETTERS]) - LATIN            # the letters the two further files of Jost are asked for
GREEK = held('fonts/open-sans-greek-wdth75-400-normal.woff2') & set(range(0x370, 0x400))
SIGNS = held('fonts/bird-side-signs-a.otf') | held('fonts/bird-side-signs-b.otf') | held('fonts/bird-side-signs-c.otf')


def page_text(page):
    """Everything of a page that a browser sets as text: the page without its style sheets and without its tags."""
    return html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<style>.*?</style>', ' ', page, flags=re.S)))


def numbers_in(text):
    """The numbers a stretch of a sentence holds, in their order: digits (commas dropped) and the number words to twelve."""
    out = []
    for m in re.finditer(r'\d[\d,]*(?:\.\d+)?|\b(?:%s)\b' % '|'.join(sorted(NUMBER_WORDS, key=len, reverse=True)), text.lower()):
        t = m.group(0)
        out.append(float(NUMBER_WORDS[t]) if t in NUMBER_WORDS else float(t.replace(',', '')))
    return out


NO_FIGURE = ('%sthe figure “%s” is not a number in digits, nor two joined by a dash (“34–58”): nothing can be drawn or counted from it. Write it in digits '
             '(“50,000,000” for “50 million”), or say it in a line of the page’s own words')


def figures_of(fig, who=''):
    """The figure, or the two ends, of a figure as a page shows it: “184”, “34–58”, “1,500–2,000”. A figure that is none is
    refused in a sentence (`who`: the bird and the statement, for that sentence)."""
    try:
        return [float(x.replace(',', '')) for x in fig.split('–')]
    except (ValueError, AttributeError):
        raise SystemExit(NO_FIGURE % (who, fig))


def few(words, most=4):
    """The first words of a row of Wikipedia's, for a message: a refusal is written into records that are handed over, and
    no such record holds a sentence of Wikipedia's (S9)."""
    w = words.split()
    return ' '.join(w[:most]) + (' …' if len(w) > most else '')


def label_measure(text, sentences):
    """The measure of a title, a name or a note against Wikipedia's sentences (tools/overlap.py), and whether it is close."""
    m = overlap.measure(text, sentences)
    m['close'] = m['run'] >= overlap.RUN_LIMIT or (m['words'] >= overlap.RUN_LIMIT and m['share'] >= overlap.SHARE_LIMIT) or (
        m['words'] >= overlap.IN_ORDER_FROM and m['in_order'] >= overlap.IN_ORDER_LIMIT)
    return m


# A sentence from whose middle the reader of articles took something out (a pronunciation, a sound to listen to, a raised
# figure) does not stand in the pinned bytes as the words that reader gives; the checker refuses a line that rests on it,
# and so the generator refuses it first, and the packet does not offer it.
WP_NOT_PLAIN = ('%s: the sentence %s of “%s” cannot be cited: the reader of the article took something out of its middle (a pronunciation, a sound, a raised '
                'figure), so its words do not stand in the pinned bytes as plain words. Rest the line on another sentence of the article, or on the book')

# A long word in a title. The title is set in capitals, 2.75rem on a phone. On the narrowest screens (320 px: 288 px
# inside the sheet) a word of 13 letters fits and one of 14 does not (“Laughingthrush”: its line stands beyond the
# sheet's inner box, as the measure of the widths found). A page whose title has a word of more than TITLE_WORD_FITS
# letters carries one rule more, and no other page carries it: on a screen up to 360 px wide its title is set smaller,
# by as much as the word is longer (to a sixteenth of a rem, rounded down). A hyphen and a space are places to break.
TITLE_WORD_FITS = 13
TITLE_SIZE_ON_A_PHONE = 2.75          # rem: page/page.css, “.head h1” under “a phone”
TITLE_RULE = '@media (max-width:22.5em){.head h1{font-size:%srem}}'


# A card of another kind than a bird card (the site's data names the kind: a hummingbird card) prints no nest type at all.
# “On the game card, the nest is: none” would read as a word about the bird, beside the nest its sources describe; such a
# page says in fixed words what the card does. A bird card whose nest is “none” keeps the card's word: there it is one
# (a cuckoo's card).
CARD_PRINTS_NO_NEST = 'The game card prints no nest type.'


def card_shown(card, key):
    """What a page shows for a value of the card: the card's own word, or the fixed words for a nest that the card's kind does not print."""
    if key == 'nest' and card.get('card_type') and str(card[key]) == 'none':
        return CARD_PRINTS_NO_NEST
    return str(card[key])


def title_rule(common):
    """The rule a page carries for a long word in its title, or '' for a page that needs none."""
    longest = max([len(w) for w in re.split(r'[\s\-–]+', common)] or [0])
    if longest <= TITLE_WORD_FITS:
        return ''
    return TITLE_RULE % ('%g' % (int(TITLE_SIZE_ON_A_PHONE * 16 * TITLE_WORD_FITS / longest) / 16))


slug_of = make.slug_of        # the name of a page's file, made of the bird's name on its card (“Tūī”: tui): one way, in page/make.py
name_of_page = make.name_of_page        # … but for a page that has landed under the name the old way gave it: that name stays


def unwritten_places(keys, wide, unwritten):
    """Where the parts that show the line stand at a desk's width, among parts whose own places do not change by it:
    {part: (does it take the row, does the part after it take the row)}.

    The parts that stand keep the places they have without the lines: a wide one takes a row, the others stand two in
    a row. A line between two such rows takes a row of its own, and two lines stand side by side. A line between the
    two parts of one row stands beside the first of them; the second then follows alone, and takes the row (the mark
    sx-row-after on the line before it: the sheet of the line gives that part the width a wide part has), unless a
    second line stands beside it."""
    seq = [k for k in ORDER[1:] if k in keys or k in unwritten]
    out, i, second_follows = {}, 0, False
    while i < len(seq):
        if seq[i] in keys:
            if not wide[seq[i]]:
                second_follows = not second_follows     # the first of two in a row; then the second
            i += 1
            continue
        j = i
        while j < len(seq) and seq[j] not in keys:
            j += 1
        run = seq[i:j]
        if second_follows:                        # between the two parts of a row: the first line beside the part before it
            out.update({k: (False, False) for k in run})
            if len(run) % 2:                      # … and the part after the last line would stand alone in its row
                out[run[-1]] = (False, True)
        else:                                     # between two rows: side by side, and the odd one takes a row
            out.update({k: (n == 0 and len(run) % 2 == 1, False) for n, k in enumerate(run)})
        i = j
    return out


def has_map(p):
    """Does the Range of a spec have a map: a place filled for a book's words, or for a sentence of Wikipedia's?"""
    return bool(p.get('map') or p.get('map_wikipedia'))


def reading_key(line, grounds):
    """What a second reader was given for a plain sentence: the line and the words it rests on, as one string."""
    return line + ' ⟵ ' + ' ¦ '.join(grounds)


class SBird(make.Bird):
    def __init__(self, name):
        # One of the twenty has a page in the first layout and takes its books and the lines of its map from that page's
        # spec. A bird after them has no such page: what make.Bird sets from it is set here from the bird's own files.
        self.first = os.path.isfile(os.path.join(HERE, 'specs', name + '.json'))
        if self.first:
            super().__init__(name)                   # the data, and the spec of the first layout (its sheet, its works)
            first = self.spec
        else:
            first = self.without_first_layout(name)
        self.first_lives = first.get('lives')        # the first layout's map and the line under its legend
        self.spec = make.read_json(os.path.join(SPECS, name + '.json'))
        for n in self.spec.get('not_found', []):
            lacks = [k for k in ('id', 'what', 'none', 'looked') if not (isinstance(n, dict) and n.get(k))]
            if lacks:
                raise SystemExit('%s: a note of not_found lacks %s%s. A note is {"id", "what", "none", "looked"}; "what" is the kind of thing looked for: %s'
                                 % (name, ' and '.join('“%s”' % k for k in lacks), (' (%s)' % n['id']) if isinstance(n, dict) and n.get('id') else '',
                                    ', '.join(sorted(NOT_FOUND_WORDS) + [NOT_FOUND_MAP] + sorted(READER_ONLY_KINDS))))
        if not self.first:
            self.held_to_its_card()
        self.slug = self.spec['slug']
        self.relabel = {}            # a fixed text of make.py's -> the text this page shows in its place (the map of a page without a book's fill)
        self.bm = self.frame = None  # the map's list and its frame; none where the Range has no map
        self.map_books = True        # the map has a fill that rests on a book
        self.spec.setdefault('works', first['works'])
        if first.get('cite_every_page'):
            self.spec.setdefault('cite_every_page', True)
        self.sheet = None
        src = self.spec['sources']
        self.wp_file = 'sections/wikipedia/%s.html' % src['wikipedia']
        self.wp = wikipedia_read.read(os.path.join(SOURCES_DIR, self.wp_file))
        self.wp_plain = None         # the plain words of the pinned article's bytes, read when a line first rests on a sentence
        self.wp_sentences = {k: v['text'] for k, v in self.wp['sentences'].items()}
        self.wd_files = ['sections/wikidata/%s.json' % src['wikidata'], 'sections/wikidata/%s.html' % src['wikidata']]
        self.wdr = wikidata_entity.read(*[os.path.join(SOURCES_DIR, f) for f in self.wd_files])
        # the item the status is read in: the page's own item, but for a bird taken by its row of the list of ties whose status is another item's
        self.wds, self.wds_files = self.wdr, self.wd_files
        self.tie = ties.of(name)     # the bird's row of the list of ties; None for every other bird (and for a row of kind NONE)
        self.tie_said = set()        # which of the row's fixed words the page has shown
        if self.tie is not None:
            self.tied()
        elif 'wikidata_status' in src:
            raise SystemExit('%s: the spec names an item for the status ("wikidata_status"), and the bird is not taken by a row of the list of ties' % name)
        self.measures = {}           # fact id -> the overlap measure of a line that rests on Wikipedia
        self.signs = []              # the icons of the headings, for the credit
        self.food_icons = []
        self.pictures = []           # every picture shown with the word it stands under or beside, and the reader's verdict
        self.cc_blocks = 0
        self.figs = {}               # fact id -> (the figures, the unit) of every fig, number and wd quantity: for the rulers
        self.notes = []              # the lines under a ruler, under food signs or under the map that say something of the facts beside them
        self.named = set()           # the titles and names already noted for PAGE-TEXTS.tsv
        self.said = []               # the titles and names a spec gives that say something of this bird, each with the statements it stands over: for the second reader
        self.two_ends = set()        # the parts in which the line on the pale end of a bar already stands
        self.more_letters = False    # whether the page has a letter the first layout's fonts do not hold (“ā”)
        self.part = ''
        self.icons_wanted = []       # pictures no reader has held against their word yet (only with SECTIONS_ICONS_UNREAD)
        self.picture_unread = []     # the lines about the page's picture that no reader of pictures has agreed with (only with SECTIONS_ICONS_UNREAD)
        self.map_wiki = []           # the fills and the missing lands that rest on a sentence of Wikipedia's (S1)
        self.status_reads = []       # the sentences that speak of a status and are not shown beside Wikidata's, as a second reader is asked of each (S3)
        self.map_reads = []          # each of them as a second reader is given it: the land, what the map does with it, the words, the sentence
        self.in_legend = False       # the statement being written stands in the map's legend
        self.measured = []           # every title, name and note with its measure against Wikipedia's sentences (note 17 of the second reading)

    def tied(self):
        """A bird taken by its row of the list of ties (tools/ties.py): the spec names the items the row names, every item
        of the row is pinned in the bird's own list, and the row holds against the pinned data (the taxon names, the links,
        every statement of the tie, the one status with a reference). Nothing of the tie is typed in a spec."""
        tie, src, name = self.tie, self.spec['sources'], self.name
        want = {'wikidata': tie['article_item']}
        if tie['status_item'] != tie['article_item']:
            want['wikidata_status'] = tie['status_item']
        if {k: src[k] for k in ('wikidata', 'wikidata_status') if k in src} != want:
            raise SystemExit('%s: the bird is taken by its row of the list of ties: the spec’s "sources" name the item %s for the article ("wikidata")%s, and no other'
                             % (name, tie['article_item'], (' and the item %s for the status ("wikidata_status")' % tie['status_item']) if 'wikidata_status' in want else ''))
        for q in tie['items']:
            for f in ('sections/wikidata/%s.json' % q, 'sections/wikidata/%s.html' % q):
                if f not in SOURCES:
                    raise SystemExit('%s: %s, a file of an item of the bird’s row of the list of ties, is not pinned (tools/sections_pin.py)' % (name, f))
        read, why = ties.hold(tie, lambda q: ties.pinned(q, os.path.join(SOURCES_DIR, 'sections', 'wikidata')), name)
        if read is None:
            raise SystemExit('%s: the bird’s row of the list of ties does not hold against the pinned files: %s' % (name, why))
        for where in ('status', 'article'):      # the name the page will say is a taxon name of the pinned item it is said of
            q = tie[where + '_item']
            if q and tie[where + '_held_under_the_name'] not in read['items'][q]['names']:
                raise SystemExit('%s: the row of the list of ties says Wikidata holds the %s under the name “%s”, which the pinned data of %s does not give as a taxon name'
                                 % (name, where, tie[where + '_held_under_the_name'], q))
        for q in tie['items']:       # the data and the page of every item of the row are of one revision
            other = wikidata_entity.read(os.path.join(SOURCES_DIR, 'sections/wikidata/%s.json' % q), os.path.join(SOURCES_DIR, 'sections/wikidata/%s.html' % q))
            if q == want.get('wikidata_status'):
                self.wds, self.wds_files = other, ['sections/wikidata/%s.json' % q, 'sections/wikidata/%s.html' % q]
        same = lambda a, b: a.replace('_', ' ').strip() == b.replace('_', ' ').strip()
        if tie['article_link_is'] == 'a redirect':
            came = ties.redirected_from(os.path.join(SOURCES_DIR, self.wp_file))
            if not same(came, tie['article']) or same(self.wp['title'], tie['article']):
                raise SystemExit('%s: the row of the list of ties takes the link “%s” as it stands, a link to a redirect; the pinned page says it was reached %s'
                                 % (name, tie['article'], ('under “%s”' % came) if came else 'under its own title'))
        elif not same(self.wp['title'], tie['article']) and not same(self.wp.get('page_name', ''), tie['article']):
            raise SystemExit('%s: the pinned article names itself “%s”, the row of the list of ties takes “%s”' % (name, self.wp['title'], tie['article']))
        if 'site-link' in tie['says'] and not same(LINKS['birds'].get(name, {}).get('w', ''), tie['article']):
            raise SystemExit('%s: the tie of this bird is the site’s own species link, and the bird’s links (page/sections/links/%s.json) do not name the article “%s”'
                             % (name, name, tie['article']))
        if 'subspecies' in tie['says'] or 'subspecies-held' in tie['says']:
            if len(name.split()) != 3:
                raise SystemExit('%s: the row of the list of ties says the card names a subspecies, and the card’s name has not three words' % name)
            species, _ = ties.pinned(tie['status_item'], os.path.join(SOURCES_DIR, 'sections', 'wikidata'))
            ranks = [c['mainsnak']['datavalue']['value']['id'] for c in species.get('claims', {}).get('P105', []) if c.get('rank') != 'deprecated' and c['mainsnak'].get('snaktype') == 'value']
            if ranks != [ties.SPECIES]:
                raise SystemExit('%s: the row of the list of ties says the status is a species’, and the pinned data of %s does not give it the rank of a species' % (name, tie['status_item']))
        unknown = [k for k in tie['says'] if k not in ties.SAYS]
        if unknown:
            raise SystemExit('%s: the row of the list of ties asks for words this build does not have (%s)' % (name, ', '.join(unknown)))

    def wd(self, key=''):
        """The item a statement of Wikidata's is read in, by its key (“P141”, “P2067:2”) or its property: the status in the
        item the row of the list of ties names for it, every other statement in the page's item. One item for a bird
        without such a row."""
        return self.wds if str(key).partition(':')[0] == 'P141' else self.wdr

    def wd_statement(self, key):
        """A statement of Wikidata's by its key, read in the item the key belongs to. A statement that ties the items of a
        bird of the list of ties is never read: the tie is the ground on which the page takes what it takes, and is
        shown nowhere as a fact."""
        if self.tie and str(key).partition(':')[0] in {s['property'] for s in self.tie['tie_statements']}:
            raise SystemExit('%s: “wd:%s” names a statement that ties the bird’s items: the tie is never shown as a fact, and no line of the page rests on it' % (self.name, key))
        return wikidata_entity.statement(self.wd(key), key)

    def wd_of(self, key=''):
        """(the reading, its two pinned files) of the item a statement is read in."""
        return (self.wds, self.wds_files) if self.wd(key) is self.wds else (self.wdr, self.wd_files)

    def wd_used(self):
        """The items the page's statements rest on, each once: the page's item, the item of the status."""
        keys = [r[3:] for f in self.facts for r in f['refs'] if r.startswith('wd:')]
        out = []
        for r in (self.wdr, self.wds):
            if any(self.wd(k) is r for k in keys) and not any(r is x for x in out):
                out.append(r)
        return out

    def tie_says(self, where):
        """The fixed words a tied bird's page shows at its status ('status', in the Conservation part) or at its article
        ('article', in the Sources): under which name Wikidata holds what was taken there; for a link taken as it stands,
        under which title the article stands; and, where what is taken is another item's than the card's own, that the card
        names a subspecies and that the tie is the site's own species link, for the birds whose row says so."""
        tie, out = self.tie, []
        says = tie['says']

        def line(key, *names):
            self.tie_said.add(key if not key.startswith('subspecies-') or key == 'subspecies-held' else 'subspecies')
            return self.T('data-wd', 'tie:%s:%s' % (where, key), TIE_WORDS[key] % names if names else TIE_WORDS[key], TIE_MADE)
        if where + '-name' in says:
            out.append(line(where + '-name', tie[where + '_held_under_the_name']))
        if where == 'article' and 'title' in says:
            out.append(line('title', tie['article'], self.wp['title']))
        if tie[where + '_item'] != tie['card_item']:         # what is taken here is another item's than the card's own
            if 'subspecies-held' in says:
                out.append(line('subspecies-held', self.name))
            if 'subspecies' in says:
                out.append(line('subspecies-' + where, self.name))
            if 'site-link' in says:
                out.append(line('site-link'))
        return out

    def tie_gate(self):
        """Held when the page is whole: a tied bird's page has said every one of its row's fixed words (a page without a
        status tile, or without a line that rests on the article, would not)."""
        if self.tie is not None:
            left = [k for k in self.tie['says'] if k not in self.tie_said]
            if left:
                raise SystemExit('%s: the bird is taken by its row of the list of ties, and the page does not say: %s. The words stand at the status '
                                 '(a status tile in the Conservation part) and at the article (the Sources, on a page with a line that rests on the article)'
                                 % (self.name, ', '.join(left)))

    def without_first_layout(self, name):
        """What make.Bird.__init__ sets, for a bird that has no page in the first layout (the test holds the two side by
        side). The data file is the bird's own: the proved passages of its book (tools/build_data.py), or the card alone
        where no book is held (tools/batch_card.py). Its books are those its statements rest on, and every citation names
        the page the shown words stand on."""
        path = os.path.join(WS, 'data', name + '.json')
        if not os.path.isfile(path):
            raise SystemExit('%s: no data file (data/%s.json): tools/build_data.py writes it for a bird with a book, tools/batch_card.py for a bird without one' % (name, name))
        self.name = name
        self.data = make.read_json(path)
        self.spec = {}
        self.items = {i['id']: i for i in self.data['items']}
        self.headings = {h['id']: h for h in self.data['headings']}
        self.facts = []
        self.ids = set()
        self.pops = []
        self.labels = set()
        self.section = ''
        self.blocks = []
        self.sentences = []
        self.texts = []
        self.sheet = None
        self.extra = False
        self.lines = False
        self.wd_read = make.wikidata_of(name)
        self.fitted = None
        self.fits = False
        return {'works': [], 'cite_every_page': True}

    def held_to_its_card(self):
        """A bird after the twenty: the names its spec gives are the card's, and its slug is made of the card's name (the one
        way; the name it landed under, where the old way gave it another)."""
        sp, d = self.spec, self.data
        if sp.get('bird') != self.name or d.get('scientific') != self.name:
            raise SystemExit('%s: the spec names the bird “%s”, the data “%s”' % (self.name, sp.get('bird'), d.get('scientific')))
        if (sp.get('name') or '').lower() != d['common'].lower():      # the card's name, a capital after a hyphen aside (“Red-winged”, “Red-Winged”)
            raise SystemExit('%s: the spec calls the bird “%s”, its card “%s”' % (self.name, sp.get('name'), d.get('common')))
        want = name_of_page(d['common'])
        if sp.get('slug') != want:
            raise SystemExit('%s: the slug is “%s”; made of the card’s name it is “%s”%s' % (self.name, sp.get('slug'), want, '' if want == slug_of(d['common']) else
                             ' (the page has landed under that name, and a page that has landed keeps its name; a new page would be “%s”)' % slug_of(d['common'])))
        if 'works' in sp or 'cite_every_page' in sp:
            raise SystemExit('%s: the spec names no books (works, cite_every_page): the books of a page are those its statements rest on' % self.name)

    def L(self, text, tag='span', cls=''):
        return super().L(self.relabel.get(text, text), tag, cls)

    def T(self, mark, key, text, made_from, tag='span', cls='', inner=None, more=''):
        return super().T(mark, key, self.relabel.get(text, text), made_from, tag, cls, inner, more)

    # ---- the fonts ----
    def letters(self, text):
        """Every character of the page's text must be held by a font the page carries; a character none holds would be
        drawn by a font of the reader's device, or put together from parts (an “a” and a loose macron for “ā”).
        Says whether the page needs the two further files of Jost."""
        more = False
        for ch in sorted(set(text)):
            cp = ord(ch)
            if cp <= 0x20 or cp in LATIN or cp in GREEK or cp in SIGNS:
                continue
            if cp not in MORE_LATIN:
                raise SystemExit('%s: the character “%s” (U+%04X) is held by no font a page may carry (page/sections/fonts/fonts.json)' % (self.name, ch, cp))
            more = True
        return more

    def fonts_css(self):
        css = super().fonts_css()
        if not self.more_letters:
            return css
        for rel, style in MORE_LETTERS:              # after the Latin faces: for a character both could be asked for, the later rule is the one a browser takes
            with open(os.path.join(HERE, rel), 'rb') as fh:
                data = fh.read()
            if hashlib.sha256(data).hexdigest() != FONTS[rel]['sha256']:
                raise SystemExit('%s is not the listed file (page/sections/fonts/fonts.json)' % rel)
            css += ("@font-face{font-family:Jost;font-style:%s;font-weight:100 900;font-display:block;unicode-range:%s;src:url(data:font/woff2;base64,%s) format('woff2')}"
                    % (style, spans_of(MORE_LATIN), base64.b64encode(data).decode()))
        return css

    # ---- sources other than the books ----
    def wp_day(self):
        m = re.search(r'last edited on (\d+ \w+ \d{4})', self.wp['last_edited'])
        return m.group(1) if m else ''

    def wd_day(self, r=None):
        return make.day_words((r or self.wdr)['modified'])

    def wp_place(self, e):
        """Where a sentence of the pinned revision stands, in words: the article, the section, the paragraph, the sentence, the day."""
        return 'Wikipedia, “%s”, %s, paragraph %d, sentence %d, as the article stood on %s.' % (
            self.wp['title'], ('section “%s”' % e['heading']) if e['heading'] else 'the opening', e['paragraph'], e['sentence'], self.wp_day())

    def entry(self, ref):
        if ref.startswith('wp:'):
            s = self.wp['sentences'].get(ref[3:])
            if s is None:
                raise SystemExit('%s: the pinned revision of “%s” has no sentence %s' % (self.name, self.wp['title'], ref[3:]))
            if self.wp_plain is None:
                with open(os.path.join(SOURCES_DIR, self.wp_file), encoding='utf-8') as f:
                    self.wp_plain = overlap.plain(f.read())
            if not overlap.stands_plain(s['text'], self.wp_plain):
                raise SystemExit(WP_NOT_PLAIN % (self.name, ref[3:], self.wp['title']))
            return dict(s, ref=ref, kind='wikipedia')
        if ref.startswith('wd:'):
            return {'ref': ref, 'kind': 'wikidata', 'st': self.wd_statement(ref[3:])}
        if ref.startswith('card:'):
            if ref[5:] not in self.data['card']:
                raise SystemExit('%s: the card data has no “%s”' % (self.name, ref[5:]))
            return {'ref': ref, 'kind': 'card', 'key': ref[5:], 'value': self.data['card'][ref[5:]]}
        if ref.startswith('ds:'):
            return self.ds_entry(ref)
        try:
            return super().entry(ref)
        except KeyError:
            if not self.data['items'] and not self.data['headings']:
                raise SystemExit('%s: “%s” names a passage of a book, and this bird has no book (its data file holds the card alone): a line of its '
                                 'page rests on a sentence of the article (wp:…), a statement of the item (wd:…) or the card' % (self.name, ref))
            raise SystemExit('%s: “%s” is no passage of its book: the packet lists the passages by their ids (data/%s.json)' % (self.name, ref, self.name))

    def ground(self, ref):
        """The words a reference stands for, as a second reader is given them."""
        e = self.entry(ref)
        if e['kind'] == 'wikipedia':
            return e['text']
        if e['kind'] == 'wikidata':
            return self.wd_line(e['st']) + ' ' + self.wd_ref_line(e['st'])
        if e['kind'] == 'card':
            return 'The game card: %s: %s.' % (e['key'], e['value'])
        if e['kind'] == 'dataset':
            return self.ds_cells(e, [(e['column'], e['row'][e['column']])])
        return '%s [%s%s]' % (make.words(e), make.cite_long(e['volume'], e.get('page'), make.signer_of(e)), ('; ' + e['of']) if e.get('of') else '')

    def wd_value(self, st):
        """A Wikidata value as a page shows it: a quantity with the unit's short form, an item's words."""
        if st['kind'] == 'quantity':
            return '%s %s' % (st['amount'], WD_UNITS.get(st['unit'], st['unit']))
        return st['value']

    def wd_line(self, st):
        marks = ('; marked: ' + '; '.join('%s: %s' % (q['property'], q['value']) for q in st['qualifiers'])) if st['qualifiers'] else ''
        r = self.wd(st['property_id'])
        if self.tie is not None and r['item'] != self.tie['card_item']:
            # a tied bird, and an item that is not the card's own: the line says under which name Wikidata holds it
            names = self.tie['status_held_under_the_name'] if r is self.wds else self.tie['article_held_under_the_name']
            return WD_LINE_TIED % (r['item'], names, st['property'], st['value'], marks)
        return WD_LINE % (r['item'], st['property'], st['value'], marks)

    def wd_ref_line(self, st):
        if st.get('imported_only'):
            return 'Wikidata names no source of its own for it, only the Wikimedia project the value was imported from.'
        if not st['referenced']:
            return 'Wikidata names no source for it.'
        return 'Wikidata names its source: %s.' % wikidata_entity.reference_words(st)

    def passage_html(self, ref):
        e = self.entry(ref)
        if e['kind'] == 'wikipedia':
            # The place of the sentence and a link to it. The sentence itself is not shown: a page takes facts from
            # Wikipedia, not its text (RULES-SECTIONS.md, section 4; DECISION S9). The record keeps the sentence.
            shown = self.wp_place(e)
            place = self.T('data-source', 'wikipedia', shown, 'wikipedia: the title, the section, the paragraph, the sentence and the day of the pinned revision (tools/wikipedia_read.py)',
                           'p', 'looked', more=' data-of="%s"' % E(ref))
            return ''.join([self.L('Where Wikipedia says it', 'p', 'kicker'), place,
                            '<p class="src">%s <a href="%s" data-label>%s</a></p>' % (
                                self.L(WP_NOT_COPIED), E(self.wp['permalink'] + (('#' + e['section']) if e['section'] != 'lead' else '')),
                                E(self._label('Read it in this revision')))])
        if e['kind'] == 'wikidata':
            st, r = e['st'], self.wd(ref[3:])
            made = 'wikidata: made from the pinned entity data and item page (tools/wikidata_entity.py)'
            src = self.T('data-source', 'wikidata', 'Wikidata, item %s, as it stood on %s. Wikidata’s data is free for all (CC0).' % (r['item'], self.wd_day(r)),
                         'wikidata: the item and the day of the pinned revision', more=' data-of="%s"' % E(ref))
            return ''.join([self.L('Wikidata’s statement', 'p', 'kicker'),
                            self.T('data-passage', ref, self.wd_line(st), made, 'p', 'looked'),
                            self.T('data-wd', ref, self.wd_ref_line(st), made, 'p', 'looked'),
                            '<p class="src">%s <a href="%s" data-label>%s</a></p>' % (src, E(r['permalink']), E(self._label('See the item on Wikidata')))])
        if e['kind'] == 'card':
            return ''.join([self.L('The game card', 'p', 'kicker'),
                            self.T('data-passage', ref, 'The card prints: %s: %s.' % (e['key'], e['value']), 'data: the card, as the data holds it', 'p', 'looked'),
                            '<p class="src">%s</p>' % self.T('data-source', 'card', 'From %s.' % self.data['card']['from'],
                                                             'data: where the card’s values were read', more=' data-of="%s"' % E(ref))])
        if e['kind'] == 'dataset':
            return self.ds_box(e)
        return super().passage_html(ref)

    # ---- a line of the data set (dataset/) ----
    def ds_row(self):
        """(the bird's row of the pinned table, or None; why): the row of the card's scientific name, letter for letter."""
        if not hasattr(self, '_ds_row'):
            d = dataset()
            self._ds_row = d['anage'].row_for(d['table'], self.data['scientific'])
        return self._ds_row

    def ds_statement(self, s, plain):
        """A statement of the kind `ds`: {"id": "anage-<fact>", "ds": "<fact>"}. Nobody writes such a line: the rule makes
        it of the bird's row by a fixed pattern (dataset/anage_rule.py), or makes none and says why. It stands as a line
        of its own, in the part the rule names for its fact; whether it may stand beside what the page has is held when
        the page is whole (dataset_gate)."""
        d = dataset()
        rule, fid = d['rule'], s['id']
        more = sorted(k for k in s if k not in ('id', 'ds'))
        if more:
            raise SystemExit('%s: %s is a line of the data set and carries %s: nobody writes, grounds or hedges such a line. The statement is '
                             '{"id": "anage-<fact>", "ds": "<fact>"} and nothing more' % (self.name, fid, ', '.join('“%s”' % k for k in more)))
        if s['ds'] not in rule.FACT_IDS:
            raise SystemExit('%s: %s asks the data set for “%s”; it has: %s' % (self.name, fid, s['ds'], ', '.join(rule.FACT_IDS)))
        if fid != 'anage-%s' % s['ds']:
            raise SystemExit('%s: the line of the data set for “%s” has the id anage-%s; the spec names it %s' % (self.name, s['ds'], s['ds'], fid))
        if fid in self.ids:
            raise SystemExit('%s: the id %s is used twice' % (self.name, fid))
        if not plain:
            raise SystemExit('%s: %s: a line of the data set stands as a line of its own ({"line": {"id": "%s", "ds": "%s"}}, or as the smaller line under one): '
                             'no figure, bar, ruler or block is made of it' % (self.name, fid, fid, s['ds']))
        if self.part != rule.fact(s['ds'])[1]:
            raise SystemExit('%s: %s stands in the part “%s”; the rule sets this fact in the part “%s” (%s)'
                             % (self.name, fid, self.part, rule.fact(s['ds'])[1], rule.fact(s['ds'])[2]))
        row, why = self.ds_row()
        if row is None:
            raise SystemExit('%s: %s asks for a line of AnAge, and the pinned build has no row for the name “%s” (%s): nothing is guessed for a bird '
                             'without a row. Take the statement out' % (self.name, fid, self.data['scientific'], why))
        made = rule.write(s['ds'], row)
        if made['line'] is None:
            raise SystemExit('%s: %s: the rule makes no line of this fact for the bird’s row: %s. Take the statement out' % (self.name, fid, made['says']))
        self.ids.add(fid)
        place = (d['record'].DATASET, d['pin']['release']['build'], row[d['pin']['table']['key']])
        fact = {'id': fid, 'section': self.section, 'note': '', 'kind': 'ds', 'ds': s['ds'], 'shown': made['line'], 'part': self.part,
                'refs': [d['record'].ENTRY % (place + (column,)) for column, _ in made['cells']]}
        self.facts.append(fact)
        return '<span class="st" data-fact="%s">%s</span>%s' % (fid, E(made['line']), self.info(fact))

    def ds_entry(self, ref):
        """What a reference of the form ds:anage:<build>:<the row's key>:<column> stands for: the bird's row, the column,
        and the line the rule makes of the fact that column belongs to."""
        d = dataset()
        place = d['record'].place_of(ref)
        if place is None or place[0] != d['record'].DATASET:
            raise SystemExit('%s: “%s” is no place of the data set: ds:%s:<build>:<the row’s key>:<column>' % (self.name, ref, d['record'].DATASET))
        if place[1] != d['pin']['release']['build']:
            raise SystemExit('%s: “%s” names build %s of AnAge, the pin build %s: a new build shuffles the keys, and no line is carried over'
                             % (self.name, ref, place[1], d['pin']['release']['build']))
        row, why = self.ds_row()
        if row is None or row[d['pin']['table']['key']] != place[2]:
            raise SystemExit('%s: “%s” names the row %s, which is not the row of this bird (%s)' % (self.name, ref, place[2], why))
        fid = next((f[0] for f in d['rule'].FACTS if place[3] in f[3]), None)
        made = d['rule'].write(fid, row) if fid else None
        if made is None or made['line'] is None or place[3] not in dict(made['cells']):
            raise SystemExit('%s: “%s”: the rule makes no line of the column “%s” for this bird’s row' % (self.name, ref, place[3]))
        return {'ref': ref, 'kind': 'dataset', 'row': row, 'column': place[3], 'made': made}

    def ds_cells(self, e, cells):
        """The rule's sentence that names the entry and some of its cells: those given, then those that shaped the line or
        let it stand."""
        d = dataset()
        rule, pin, own = d['rule'], d['pin'], dict(e['made']['cells'])
        return rule.BOX_CELLS.format(build=pin['release']['build'], key=e['row'][pin['table']['key']], name=d['anage'].name_of(e['row']),
                                     cells=rule.cells_words(list(cells) + [(c, v) for c, v in rule.shown_cells(e['made']) if c not in own]))

    def ds_box(self, e):
        """The box behind the “i” of a line of the data set, in the rule's own words and order (anage_rule.box): the small
        title, the cells the line is made of, that the row's references were not read, the release and its licence, and
        the two links. A line made of two cells (a maturity of both sexes) has the one box, at its first cell."""
        d = dataset()
        if e['column'] != e['made']['cells'][0][0]:
            return ''
        out, links, source = [], [], ''
        for what, text, address in d['rule'].box(e['made'], e['row'], d['pin']):
            if what == 'title':
                out.append(self.L(text, 'p', 'kicker'))
            elif what == 'cells':
                out.append(self.T('data-passage', e['ref'], text, 'dataset: the cells of the bird’s row in the pinned archive, read by dataset/anage.py', 'p', 'looked'))
            elif what == 'references':
                out.append(self.L(text, 'p', 'conv'))
            elif what == 'source':
                source = self.T('data-source', 'anage', text, 'dataset: the release and the licence the pin names (dataset/anage.pin.json)', more=' data-of="%s"' % E(e['ref']))
            else:
                links.append('<a href="%s" data-label>%s</a>' % (E(address), E(self._label(text))))
        return ''.join(out) + '<p class="src">%s %s</p>' % (source, ' '.join(links))

    def dataset_gate(self):
        """The lines of the data set, held when the page is whole. Such a line stands only where the page has no figure of
        its kind and no sentence that may state the thing (dataset/anage_stands.py reads the page's own record for that: the
        figures by their unit, their part and the words of their statement's id, the sentences with nets of words). A
        net is no proof: the writer who asks for the line reads the part it stands in. Beside such a line the page keeps
        no note that a figure of the kind was looked for and not found. (That the lines of the data set do not count
        for the least a page must have is held where the least is held: least_gate.)"""
        asked = [f for f in self.facts if f['kind'] == 'ds']
        if not asked:
            return
        stands = dataset()['stands']
        for f in asked:
            named = stands.NOT_FOUND.get(f['ds'])
            note = next((n for n in self.facts if n['kind'] == 'none' and (n.get('what') == f['ds'] or (named and named.search(n['id'].lower())))), None)
            if note:
                raise SystemExit('%s: %s shows AnAge’s figure, and the note %s says that a %s was looked for (“%s”): the page now shows one. Take the note out '
                                 'of not_found, or take the statement %s out' % (self.name, f['id'], note['id'], f['ds'], few(note['shown']), f['id']))
        has = stands.page_has(facts_rows(self))
        for f in asked:
            decision, found = stands.decide(f['ds'], has.get(f['ds'], []))
            if decision != stands.STANDS:
                what = '; '.join('%s, “%s”' % (x['fact'], few(x['shown'])) for x in found[:3])
                raise SystemExit('%s: %s: AnAge’s line may not stand, for %s: %s. A page shows such a line only where it has no figure of the kind and no '
                                 'sentence that may state the thing. Take the statement %s out' % (
                                     self.name, f['id'], 'the page has a figure of this kind' if decision == stands.HAS else
                                     'it cannot be told whether the page states the thing already', what, f['id']))

    # ---- statements ----
    def S(self, s, marks=True, info=True, cls='st', big_number=False):
        if 'ds' in s:                              # a line of the data set: made by the rule, and shown as a plain line and no other way
            return self.ds_statement(s, plain=marks and info and cls == 'st' and not big_number and not self.in_legend)
        fid = s['id']
        new = next((k for k in ('fig', 'wd', 'wpw', 'wpq', 'card') if k in s), None)
        if new is None:
            out = super().S(s, marks=marks, info=False, cls=cls, big_number=big_number)
            fact = self.facts[-1]
            if fact['kind'] == 'number':
                e = self.entry(s['number'])
                self.figs[fid] = (make.figures_of(e['conversion']['value'] if e.get('conversion') else e['value']),
                                  e['conversion']['unit'] if e.get('conversion') else e['unit'])
        else:
            if fid in self.ids:
                raise SystemExit('%s: the id %s is used twice' % (self.name, fid))
            self.ids.add(fid)
            fact = {'id': fid, 'section': self.section, 'refs': [], 'note': '', 'kind': new}
            before = after = ''
            if new == 'fig':
                q = (s['q'] + ' ') if s.get('q') else ''
                gap = '' if s['unit'] in ('°', '%') else ' '
                figures_of(s['fig'], '%s: %s: ' % (self.name, fid))       # a figure that is none is refused here, in a sentence
                fact.update(shown=q + s['fig'] + gap + s['unit'], refs=list(s['on']), fig=s['fig'], unit=s['unit'], q=s.get('q', ''), stands=s['as'])
                self.figure_stands(fact)
                self.figs[fid] = (figures_of(s['fig']), s['unit'])
                inner = ((('<small class="q">%s</small>' % E(q)) if q else '') + E(s['fig']) + '<small>' + E(gap + s['unit']) + '</small>') if big_number else E(fact['shown'])
            elif new == 'wd':
                st = self.wd_statement(s['wd'])
                if not st['referenced']:
                    raise SystemExit('%s: %s rests on a statement of Wikidata’s that names no source%s (%s); a page may not show it'
                                     % (self.name, fid, ' of its own, only the Wikimedia project it was imported from' if st.get('imported_only') else '', s['wd']))
                if st['property_id'] in WD_FILES:
                    raise SystemExit('%s: %s: the value of %s is a file of someone else’s (a picture, a map); a page shows none and reads nothing from one' % (self.name, fid, s['wd']))
                if not st['labelled']:
                    raise SystemExit('%s: %s: the item page has no words for the value of %s; a page may not show it' % (self.name, fid, s['wd']))
                cited = wikidata_entity.reference_words(st)
                if any(w in cited for w in LINK_ONLY):
                    raise SystemExit('%s: %s rests on a statement of Wikidata’s whose own source is one of the works that this site links and never copies (%s); a page may not show it'
                                     % (self.name, fid, cited))
                shown = self.wd_value(st)
                if st['property_id'] == 'P141':
                    shown = shown.title()
                fact.update(shown=shown, refs=['wd:' + s['wd']], wd=s['wd'])
                if st['kind'] == 'quantity':
                    value, unit = shown.rsplit(' ', 1)
                    self.figs[fid] = ([float(value)], unit)
                    inner = (E(value) + '<small>' + E(' ' + unit) + '</small>') if big_number else E(shown)
                else:
                    inner = E(shown)
            elif new in ('wpw', 'wpq'):
                ref = s[new]
                text = self.entry(ref)['text']
                a, b = s.get('from'), s.get('to', s.get('from'))
                i = text.find(a) if a else 0
                j = (text.find(b, i) + len(b)) if a else len(text)
                if i < 0 or j < len(b or ''):
                    raise SystemExit('%s: “%s” … “%s” is not in %s' % (self.name, a, b, ref))
                shown = text[i:j]
                fact.update(shown=shown, refs=[ref])
                inner = E(shown)
                if new == 'wpq':
                    # “…” after the block only where words of the sentence follow it: its last full stop is no word (note 17)
                    before, after = '“' + ('… ' if i > 0 else ''), (' …' if re.search(r'\w', text[j:]) else '') + '”'
                    cls += ' q'
                elif marks:                        # a word or two of Wikipedia's in a line of the page's own (the map's legend): in quotation marks, as a book's
                    before, after = '“', '”'
            elif new == 'card':
                e = self.entry('card:' + s['card'])
                fact.update(shown=card_shown(self.data['card'], e['key']), refs=['card:' + s['card']])
                inner = E(fact['shown'])
            self.facts.append(fact)
            out = '%s<span class="%s" data-fact="%s">%s</span>%s' % (before, cls, fid, inner, after)
        fact['part'] = self.part
        if fact['kind'] != 'none' and any(r.startswith('wp:') for r in fact['refs']):
            self.measures[fid] = overlap.measure(fact['shown'], self.wp_sentences)
            if fact['kind'] == 'say' and self.measures[fid]['close'] and not os.environ.get('SECTIONS_LET_CLOSE'):
                m = self.measures[fid]
                raise SystemExit('%s: %s is close to Wikipedia’s words (a shared run of %d words, beginning “%s”; %.2f of the line in shared runs; %.2f of its words in '
                                 'one sentence’s order). Write it again, or show the words as Wikipedia’s (wpq).' % (self.name, fid, m['run'], few(m['run_words']), m['share'], m['in_order']))
        elif fact['kind'] == 'say' and not os.environ.get('SECTIONS_LET_CLOSE'):
            # a line that rests on a book, on Wikidata or on the card is the page's own wording too: it may not, by chance or by
            # habit, run along a sentence of the article (the checker measures every plain line against every sentence)
            m = overlap.measure(fact['shown'], self.wp_sentences)
            if m['close']:
                raise SystemExit('%s: %s does not rest on Wikipedia, and yet is close to its words (a shared run of %d words, beginning “%s”; %.2f of the line in shared '
                                 'runs; %.2f of its words in one sentence’s order). Write it again.' % (self.name, fid, m['run'], few(m['run_words']), m['share'], m['in_order']))
        if s.get('others'):                        # what other sources say of the same thing: kept in the record, shown in the box
            fact['others'] = s['others']
        if info:
            out += self.info(fact)
        if new == 'wpw' and self.in_legend:        # a place of the map that rests on Wikipedia's sentence says so, in the legend
            out += ' <span class="sx-wpmark">%s</span>' % self.L(MAP_WIKIPEDIAS)
        return out

    def figure_stands(self, f):
        """A figure of Wikipedia's is read in one sentence, with its unit, its span and its hedge (the test holds the same)."""
        who = '%s: %s (%s)' % (self.name, f['id'], f['shown'])
        if len(f['refs']) != 1 or not f['refs'][0].startswith('wp:'):
            raise SystemExit('%s: a figure rests on one sentence of Wikipedia’s' % who)
        text = self.entry(f['refs'][0])['text']
        if f['stands'] not in text:
            raise SystemExit('%s: “%s” does not stand in its sentence (%s, which begins “%s”)' % (who, few(f['stands'], MOST_WORDS_OF_A_FIGURE), f['refs'][0], few(text)))
        if numbers_in(f['stands']) != figures_of(f['fig']):
            raise SystemExit('%s: the numbers of “%s” are %s, the figure’s %s' % (who, few(f['stands'], MOST_WORDS_OF_A_FIGURE), numbers_in(f['stands']), figures_of(f['fig'])))
        if not any(re.search(r'(?<![A-Za-z])%s(?![A-Za-z])' % re.escape(u), f['stands']) for u in unit_words(f['unit'], self)):
            raise SystemExit('%s: “%s” does not name the unit %s (UNIT_WORDS)' % (who, few(f['stands'], MOST_WORDS_OF_A_FIGURE), f['unit']))
        hedges = [k for k, ws in HEDGES.items() if any(re.search(r'\b%s\b' % re.escape(w), f['stands'], re.I) for w in ws)]
        if f['q'] and f['q'] not in hedges:
            raise SystemExit('%s: the page says “%s”, the sentence’s words “%s” do not' % (who, f['q'], few(f['stands'], MOST_WORDS_OF_A_FIGURE)))
        if not f['q'] and hedges:
            raise SystemExit('%s: the sentence hedges (“%s”), the page does not (q)' % (who, few(f['stands'], MOST_WORDS_OF_A_FIGURE)))
        at = text.find(f['stands'])
        before = text[max(0, at - 14):at].lower() if at > 0 else ''
        lost = [w for ws in HEDGES.values() for w in ws if re.search(r'\b%s\s*$' % re.escape(w), before)]
        if lost and not f['q']:
            raise SystemExit('%s: the sentence says “%s” before the figure, the page does not (take the hedge into “as” and set q)' % (who, ', '.join(lost)))

    def info(self, fact):
        if fact['kind'] == 'none' and getattr(self, '_stands', False):     # the box of a thing the article has and the page does not show:
            was = dict(self.relabel)                                       # its small title is written as “not shown” in the first place, so that the
            self.relabel[READ_NOT_FOUND] = READ_NOT_SHOWN                  # page's list of labels holds only what the page shows (note 14)
            try:
                out = super().info(fact)
            finally:
                self.relabel = was
            if E(READ_NOT_SHOWN) not in self.pops[-1]:
                raise SystemExit('%s: make.py’s box of a “not found” note is not built as this file expects' % self.name)
        else:
            out = super().info(fact)
        extra = []
        if fact['kind'] == 'fig':
            if len(overlap.words(fact['stands'])) > MOST_WORDS_OF_A_FIGURE:
                raise SystemExit('%s: %s: “%s” is more than %d words of Wikipedia’s; a box shows only how the figure is written there'
                                 % (self.name, fact['id'], few(fact['stands']), MOST_WORDS_OF_A_FIGURE))
            extra.append(self.T('data-conv', fact['id'], 'The figure stands there as “%s”.' % fact['stands'],
                                'spec: the words of the sentence the figure is read in; the test holds them against the sentence and the figure', 'p', 'conv'))
        if fact['kind'] == 'wd' and fact['wd'] == 'P141':
            extra.append(self.L(STATUS_READ_NOTE, 'p', 'conv'))
        for o in fact.get('others', []):           # each is a statement of its own, with its own source
            extra.append(self.L('Another source', 'p', 'kicker'))
            extra.append('<p class="looked other">%s</p>' % self.S(o, info=False))
            self.facts[-1]['other_of'] = fact['id']
            for ref in self.facts[-1]['refs']:
                extra.append(self.passage_html(ref))
        if extra:
            self.pops[-1] = self.pops[-1][:-len('</div>')] + ''.join(extra) + '</div>'
        return out

    def fact(self, fid):
        return next(f for f in self.facts if f['id'] == fid)

    def says(self, what, text, of):
        """A title or a name that the spec gives (not one of this file's fixed words) says something of this bird: it is kept
        for the second reader with the statements it stands over, and is read like a line (RULES-SECTIONS.md, section 3)."""
        self.said.append({'part': self.part, 'what': what, 'text': text, 'of': list(of)})
        self.not_close(what, text)

    def not_close(self, what, text):
        """A title, a name or a note is measured against Wikipedia's sentences like every line of the page's own, and refused
        when it is close. One difference, said in the rules: the share in runs counts only from five words, since a name of
        three or four words that a sentence has too is a name and not a copy (the run of five and the order still hold)."""
        m = label_measure(text, self.wp_sentences)
        self.measured.append(dict(m, part=self.part, what=what, text=text))
        if ('name', self.part, text) not in self.named:      # its row in PAGE-TEXTS.tsv: a title or a name is a text of this page, not one of the build's fixed words
            self.named.add(('name', self.part, text))
            self.texts.append({'mark': 'name', 'key': '%s: %s' % (self.part, what), 'text': text,
                               'made_from': 'spec: a title, a name or a note of this page; measured against the article’s sentences and, where it says something '
                                            'of the bird, read by a second reader (the readings, kind “label” or “note”)'})
        if m['close'] and not os.environ.get('SECTIONS_LET_CLOSE'):
            raise SystemExit('%s: %s, “%s”, is close to Wikipedia’s words (a shared run of %d words, beginning “%s”; %.2f in shared runs; %.2f in one sentence’s order). Write it again.'
                             % (self.name, what, text, m['run'], few(m['run_words']), m['share'], m['in_order']))

    # ---- tiles ----
    def sign(self, name):
        return '<svg class="sx-sign" viewBox="0 0 512 512" aria-hidden="true"><path d="%s"/></svg>' % make.ICONS[name]['glyph']

    def picture_read(self, icon, word):
        """The reading of a picture against its word. A page shows a picture only where a reader, shown the picture before
        the word, said that it fits or that it is a fair stand-in."""
        r = ICON_READINGS.get((icon, word)) or ICON_READINGS_OF.get(self.name, {}).get((icon, word))
        if not r and os.environ.get('SECTIONS_ICONS_UNREAD'):      # a page under way: the pair is noted for the reader of pictures, and the page is no page to hand over
            self.icons_wanted.append({'icon': icon, 'word': word})
            return {'verdict': 'unread', 'seen_before_the_word': '', 'note': ''}
        if not r:
            raise SystemExit('%s: no reader has held the picture %s against “%s” (sections/icon-readings.json); a page may not show it there' % (self.name, icon, word))
        if r['verdict'] not in ('fits', 'stand-in'):
            raise SystemExit('%s: a reader said the picture %s does not fit “%s” (%s); a page may not show it there' % (self.name, icon, word, r['note']))
        return r

    def tile(self, t):
        if 'line' not in t and any(isinstance(v, dict) and 'ds' in v for v in t.values()):
            raise SystemExit('%s: a line of the data set stands as a line of its own ({"line": {"id": "anage-…", "ds": "…"}}); the spec sets one in a tile of '
                             'another kind (%s)' % (self.name, ', '.join(sorted(t))))
        if 'line' in t:
            out = '<p class="sx-line%s">%s</p>' % (' big' if t.get('big') else '', self.S(t['line']))
            if t.get('more'):
                out += '<p class="sx-more">%s</p>' % self.S(t['more'])
            return '<div class="sx-tile sx-l">%s</div>' % out
        if 'figs' in t:
            cells = []
            for f in t['figs']:
                stat = self.S(f['stat'], big_number=True, cls='')
                said = self.fact(f['stat']['id'])
                # a figure that a source writes in words (“three or four, rarely five”) is set smaller and may break: it is a phrase, not a number
                in_words = said['kind'] in ('wpw', 'word', 'quote') and len(said['shown']) > 9
                cell = [self.L(f['kicker'], 'p', 'kicker'), '<div class="n%s">%s</div>' % (' w' if in_words else '', stat)]
                self.fact(f['stat']['id'])['label'] = f['kicker']
                if self.fact(f['stat']['id'])['kind'] != 'fig':        # a figure of Wikipedia's is read with its name; any other name is read by itself
                    self.says('the name over a figure', f['kicker'], [f['stat']['id']])
                else:
                    self.not_close('the name over a figure', f['kicker'])
                if said['kind'] == 'wpw':
                    cell.append(self.L(WIKIPEDIAS_WORDS, 'p', 'whose'))
                if f.get('whose'):
                    cell.append(self.L(f['whose'], 'p', 'whose'))
                    self.says('a small line under the figure named “%s”' % f['kicker'], f['whose'], [f['stat']['id']])
                if f.get('also'):                  # a second figure under the first (the other sex; what another source says, shown)
                    cell.append('<p class="also">%s %s</p>' % (self.L(f['also']['label']), self.S(f['also']['stat'], cls='')))
                    self.fact(f['also']['stat']['id'])['label'] = f['kicker'] + ' ' + f['also']['label']
                    if self.fact(f['also']['stat']['id'])['kind'] != 'fig':
                        self.says('the words before a second figure or quotation, under the figure named “%s”' % f['kicker'], f['also']['label'], [f['also']['stat']['id']])
                    else:
                        self.not_close('the words before a second figure', f['also']['label'])
                cells.append('<div class="sx-fig">%s</div>' % ''.join(cell))
            return '<div class="sx-tile sx-figs n%d">%s</div>' % (len(cells), ''.join(cells))
        if 'ruler' in t:
            return self.ruler(t['ruler'])
        if 'tiles' in t:
            lis, seen = [], []
            for x in t['tiles']:
                if x['icon'] not in self.food_icons:
                    self.food_icons.append(x['icon'])
                lis.append('<li class="tile">%s<span class="word">%s</span></li>' % (self.icon(x['icon']), self.S(x['word'], marks=False)))
                word = self.fact(x['word']['id'])['shown']
                r = self.picture_read(x['icon'], word)
                self.pictures.append({'icon': x['icon'], 'word': word, 'verdict': r['verdict'], 'part': self.part})
                seen.append('The picture under “%s” (%s): a reader who saw it before the word wrote “%s”; held against the word: %s.' % (
                    word, x['icon'], r['seen_before_the_word'], r['verdict']))
            out = '<ul class="tiles">%s</ul>' % ''.join(lis)
            if any(pic['verdict'] == 'stand-in' for pic in self.pictures[-len(lis):]) and not t.get('tiles_note'):
                raise SystemExit('%s: a picture under the food words of “%s” is a stand-in, and no line under the pictures says so (tiles_note)' % (self.name, self.part))
            if t.get('tiles_note'):
                out += self.L(t['tiles_note'], 'p', 'note')
                self.notes.append({'part': self.part, 'text': t['tiles_note'], 'of': [x['word']['id'] for x in t['tiles']], 'icons': seen})
                self.not_close('a line under food pictures', t['tiles_note'])
            return '<div class="sx-tile sx-food">%s</div>' % out
        if 'wp' in t:                              # Wikipedia's own words: a block under its licence, marked on the block
            self.cc_blocks += 1
            lead_in = self.L(t['lead_in'], 'p', 'kicker') if t.get('lead_in') else ''
            if t.get('lead_in'):
                self.says('the small line over a block of Wikipedia’s own words', t['lead_in'], [t['wp']['id']])
            mark = '<footer><span class="sx-cc">%s</span> <a href="%s" data-label>%s</a></footer>' % (
                self.T('data-licence', t['wp']['id'], 'Wikipedia · CC BY-SA 4.0', 'fixed: the mark of a block of Wikipedia’s own words (sections.py)'),
                E(self.wp['permalink']), E(self._label('this revision')))
            block = self.S(t['wp'])
            shown = self.fact(t['wp']['id'])
            if any(len(overlap.words(shown['shown'])) >= len(overlap.words(self.wp_sentences[r[3:]])) for r in shown['refs']):
                raise SystemExit('%s: the block %s is a whole sentence of Wikipedia’s. A block shows a part of one: the record and the sheet for translation '
                                 'hold a block’s words, and no file but the pinned article holds a sentence (S9)' % (self.name, t['wp']['id']))
            return '<div class="sx-tile"><blockquote class="sx-wp" data-cc="CC BY-SA 4.0">%s<p>%s</p>%s</blockquote></div>' % (lead_in, block, mark)
        if 'status' in t:
            return self.status(t)
        if 'no_status' in t:
            return self.no_status(t)
        if 'card' in t:
            if t['card'].get('card') == 'nest' and card_shown(self.data['card'], 'nest') == CARD_PRINTS_NO_NEST:      # the fixed words are the whole line: no label before them
                return '<p class="sx-card">%s</p>' % self.S(t['card'], cls='')
            out = '<p class="sx-card">%s <b>%s</b></p>' % (self.L(t['label']), self.S(t['card'], cls=''))
            self.says('the words before what the game card prints', t['label'], [t['card']['id']])
            return out
        raise SystemExit('%s: a tile of no kind: %s' % (self.name, list(t)))

    def ruler(self, r):
        """Bars on one ruler: each row names a figure of the page by its id, and is as wide as that figure is of
        the ruler's end. A figure with two ends is a faint bar to the greater and a full one to the lesser."""
        rows, cells, top, unit = [], [], 0.0, None
        for row in r['rows']:
            if 'stat' in row:                      # the row's own figure: shown here first, with its box
                cells.append((row['stat']['id'], self.S(row['stat'], cls='')))
                self.fact(row['stat']['id'])['label'] = row['label']
                if self.fact(row['stat']['id'])['kind'] != 'fig':
                    self.says('the name of a row of a ruler', row['label'], [row['stat']['id']])
                else:
                    self.not_close('the name of a row of a ruler', row['label'])
            elif row['of'] not in self.figs:
                raise SystemExit('%s: the ruler names %s, which is no figure shown before it' % (self.name, row['of']))
            else:                                  # a figure shown before: said again beside its bar, under the row's own name
                cells.append((row['of'], None))
                self.says('the name of a row of a ruler, beside a figure shown before', row['label'], [row['of']])
            vals, u = self.figs[cells[-1][0]]
            if unit not in (None, u):
                raise SystemExit('%s: one ruler, two units (%s, %s)' % (self.name, unit, u))
            unit, top = u, max(top, max(vals))
        end = 100 if unit in ('%', 'per cent') and top <= 100 else next(a for a in RULER_ENDS if a >= top)   # a part of a whole is drawn against the whole
        for row, (fid, cell) in zip(r['rows'], cells):
            vals, _ = self.figs[fid]
            fact = next(f for f in self.facts if f['id'] == fid)
            amount = vals[0] if len(vals) == 1 else (vals[0], vals[-1])
            again = cell or '<span data-fact="%s">%s</span>' % (fid, E(fact['shown']))
            rows.append(self.ruler_row(self.L(row['label']), 'r-span' if row.get('kind') == 'span' else 'r-bar' + (' other' if row.get('other') else ''),
                                       fid, amount, end, again, wrap=len(fact['shown']) > 10))
        out = '<div class="ruler">%s%s</div>' % (''.join(rows), self.axis(end, unit))
        if any(len(self.figs[fid][0]) > 1 for fid, _ in cells) and self.part not in self.two_ends:
            self.two_ends.add(self.part)           # how two ends are drawn: said once in a part, under the first ruler that draws them
            out += self.L(RULER_TWO_ENDS, 'p', 'note')
        if r.get('note'):
            if not isinstance(r['note'], str):
                raise SystemExit('%s: the note under a ruler is one line of words, written as a string ("note": "…"); the spec gives %s there'
                                 % (self.name, 'an object' if isinstance(r['note'], dict) else 'a list' if isinstance(r['note'], list) else 'a value that is no words'))
            out += self.L(r['note'], 'p', 'note')
            self.notes.append({'part': self.part, 'text': r['note'], 'of': [fid for fid, _ in cells]})
            self.not_close('a line under a ruler', r['note'])
        # the unit stands after the last number of the axis; a long unit word after a long number needs more room than the usual
        wide = 4 * len('{:,}'.format(end)) + 7 * len(unit) > 46
        # Six numbers do not fit under every ruler: where the ruler is narrower than its numbers need, the axis keeps its first and
        # its last (sections.css, a container query on the ruler's own width in rem, so that it holds at any text size). What the
        # numbers need is reckoned from the two widest that stand side by side: half a rem a figure, a little for a comma, and the
        # gap; rounded up to half a rem, which names the class.
        number = lambda v: ('{:,}'.format(int(v)) if float(v).is_integer() else '%g' % v)
        width = lambda t: sum(0.45 if c in ',.' else 1 for c in t)
        marks = [number(end * k / 5) for k in range(6)]
        need = 5 * (max((width(a) + width(b)) / 2 for a, b in zip(marks, marks[1:])) * 0.46 + 0.443)
        ax = ('%g' % (math.ceil(need * 2) / 2)).replace('.', '-')
        if not 6 <= math.ceil(need * 2) / 2 <= 16:
            raise SystemExit('%s: a ruler whose numbers need %.1f rem: sections.css has the classes ax-6 to ax-16' % (self.name, need))
        return '<div class="sx-tile sx-ruler%s ax-%s">%s</div>' % (' u-wide' if wide else '', ax, out)

    def axis(self, end, unit):
        """The ruler's numbers, as make.py sets them, written as the figures beside them are written: a thousand with its comma."""
        number = lambda v: ('{:,}'.format(int(v)) if float(v).is_integer() else '%g' % v)
        ticks = ''.join('<span class="t" style="left:%d%%" data-label>%s</span>' % (k * 20, E(self._label(number(end * k / 5)))) for k in range(6))
        return ('<div class="r-row r-axis" aria-hidden="true"><span class="r-name"></span><span class="r-track">%s</span>'
                '<span class="r-val" data-label>%s</span></div>' % (ticks, E(self._label(unit))))

    def wd_status(self):
        """The item's statement of a status that a page may show: the one of the best rank, when it has a reference. Else None,
        and which of the three it is: 'none' (no statement), 'bare' (it names no source) or 'deprecated' (it has statements, and
        each is of the rank “deprecated”)."""
        every = self.wds['statements'].get('P141', [])
        sts = [s for s in every if s['rank'] != 'deprecated']        # a deprecated statement is no status the item gives
        if not sts:
            return None, ('deprecated' if every else 'none')
        st = wikidata_entity.statement(self.wds, 'P141')
        return (st, '') if st['referenced'] else (None, 'bare')

    def no_status(self, t):
        """B5: the Conservation part of a bird whose item has no status with a reference. A thing looked for and not found:
        the tile says so in fixed words, and its box says what was read. Read in the pinned item here, not typed."""
        st, how = self.wd_status()
        if st is not None:
            raise SystemExit('%s: the page says Wikidata gives no status with a reference, and the pinned item has one (“%s”): show it (a status tile)' % (self.name, st['value']))
        note = self.S({'id': t['no_status']['id'], 'none': NO_STATUS, 'looked': NO_STATUS_LOOKED[how] % (self.wds['item'], self.wd_day(self.wds))})
        self.facts[-1].update(what='status', stands=False, in_the_item=True)
        self.status_none = True
        return ('<div class="sx-tile sx-status" data-status="none">%s<p class="sx-means">%s</p><p class="whose">%s <a href="%s" data-label>%s</a></p></div>' % (
            self.L('Red List status', 'p', 'kicker'), note, self.L(NO_STATUS_FROM), E(self.wds['permalink']), E(self._label('See the item on Wikidata'))))

    def status(self, t):
        s = t['status']
        st = self.wd_statement(s['wd'])
        year, how = wikidata_entity.reference_year(st)
        if st['property_id'] != 'P141' or year is None or st['value'] not in STATUS_MEANS:
            raise SystemExit('%s: the status needs a statement of P141 whose reference names a year, and a line for what “%s” means' % (self.name, st['value']))
        made = 'wikidata: made from the statement’s reference in the pinned entity data (tools/wikidata_entity.py)'
        word = self.S(s, cls='')
        # S3: what a sentence of the pinned article says of the status, when it states another status or a year: shown under
        # Wikidata's, in the page's own words, with its own “i”. Never in place of Wikidata's.
        also = ''
        if t.get('also'):
            if not all(r.startswith('wp:') for r in t['also'].get('on', [])) or 'say' not in t['also']:
                raise SystemExit('%s: what the article says of the status (also) is a line of the page’s own that rests on sentences of Wikipedia’s' % self.name)
            also = '<p class="sx-also">%s %s</p>' % (self.L(STATUS_ALSO, 'span', 'kicker'), self.S(t['also']))
            self.fact(t['also']['id'])['status_also'] = True
        # a bird taken by its row of the list of ties: under which name Wikidata holds the status, in the build's fixed words
        tie = ('<p class="whose sx-tie">%s</p>' % ' '.join(self.tie_says('status'))) if self.tie is not None else ''
        return ('<div class="sx-tile sx-status" data-status="%s">%s<p class="sx-statusword">%s</p><p class="whose">%s %s</p>%s<p class="sx-means">%s</p>%s</div>' % (
            E(st['value']), self.L('Red List status', 'p', 'kicker'), word,
            self.T('data-wd', 'wd:%s:year' % s['wd'], STATUS_WHEN[how] % year, made), self.L(STATUS_FROM), tie,
            self.L(STATUS_MEANS[st['value']]), also))

    def count_gate(self):
        """A count that Wikidata gives with a fraction (a “litter size” of 4.5) is by its look a mean, and the item does not
        say so: a page cannot say “on average” with a source, and may not show the number as the count. Held when the page is
        whole, for every statement that rests on such a property (WD_COUNTS)."""
        for f in self.facts:
            for ref in f['refs']:
                if ref.startswith('wd:') and ref[3:].partition(':')[0] in WD_COUNTS:
                    st = self.wd_statement(ref[3:])
                    if not whole_number(st['amount']):
                        raise SystemExit('%s: %s rests on Wikidata’s “%s” of %s, which is no whole number: by its look a mean, and the item does not say so; '
                                         'a page may not show it as a count' % (self.name, f['id'], st['property'], st['amount']))

    def status_sentences(self):
        """The sentences of the pinned article that speak of a status, by the words such a sentence is known by."""
        return ['wp:' + sid for sid, text in self.wp_sentences.items() if STATUS_SENTENCE.search(text)]

    def status_gate(self):
        """S3, held when the page is whole: every sentence of the article that speaks of a status is either shown beside
        Wikidata's status (the status tile's “also” rests on it), or the spec names it ("status_read", with why it is not
        shown: the same status and no year; a list of one country, not the Red List; not about this bird) and a second reader
        is asked whether the sentence states no other Red List status and no newer year (self.status_reads). On a page that
        shows no status a row may say one word of its sentence, and the reader is then asked that: "names_the_body" (it names
        the IUCN and speaks of no status), "speaks_of_no_status" (it speaks of none: a word stands in it in its plain sense)."""
        shown = {r for f in self.facts if f.get('status_also') for r in f['refs']}
        for x in self.spec.get('status_read', []):
            if taken_for(x, ROW_KEYS):
                raise SystemExit('%s: status_read: the row of %s says "%s", a key that is not read, so that nothing comes of it: it is taken for "%s". Write the key '
                                 'so, or take it out' % ((self.name, x.get('on', 'a sentence')) + taken_for(x, ROW_KEYS)))
        given = {x['on']: x.get('why', '') for x in self.spec.get('status_read', [])}
        body = {x['on']: x['names_the_body'] for x in self.spec.get('status_read', []) if 'names_the_body' in x}
        plain = {x['on']: x[SPEAKS_OF_NO_STATUS] for x in self.spec.get('status_read', []) if SPEAKS_OF_NO_STATUS in x}
        if getattr(self, 'status_none', False):
            # B5: the page shows no status. No line of its own may then state one (the status is Wikidata's alone), and every
            # sentence of the article that speaks of one is named in the spec and given to a second reader.
            for f in self.facts:
                if f['kind'] == 'say' and STATUS_SENTENCE.search(f['shown']):
                    raise SystemExit('%s: %s speaks of a status (“%s …”), and Wikidata gives this bird none with a reference: a page states no status but Wikidata’s'
                                     % (self.name, f['id'], few(f['shown'])))
            st = None
        else:
            st = wikidata_entity.statement(self.wds, 'P141')
            year, how = wikidata_entity.reference_year(st)
        self.status_reads = []
        for ref in given:
            if ref[3:] not in self.wp_sentences:
                raise SystemExit('%s: status_read names %s, which is no sentence of the pinned revision' % (self.name, ref))
            if ref in plain:
                # the row says the sentence speaks of no status and of no listing, a word such a sentence is known by standing in it in its plain sense:
                # taken on a page that shows no status, of a sentence that names neither the IUCN nor the Red List and holds such a word
                text = self.wp_sentences[ref[3:]]
                if ref in body:
                    raise SystemExit('%s: status_read says both "names_the_body" and "%s" of %s: a row says one of the two. A sentence that holds the word “IUCN” goes by '
                                     '"names_the_body", or by neither where it speaks of a status; a sentence without that word goes by "%s", or by neither: leave one of '
                                     'the two out' % (self.name, SPEAKS_OF_NO_STATUS, ref, SPEAKS_OF_NO_STATUS))
                if plain[ref] is not True:
                    raise SystemExit('%s: status_read says "%s" of %s with a value that is not true: the row says it (true) or leaves it out' % (self.name, SPEAKS_OF_NO_STATUS, ref))
                if st is not None:
                    raise SystemExit('%s: status_read says of %s that it speaks of no status and of no listing ("%s"); that is said only on a page that shows no status. '
                                     'This page shows Wikidata’s, and the reader is asked whether the sentence states another Red List status or a newer year: that is true '
                                     'of a sentence that speaks of no status already; leave the word out' % (self.name, ref, SPEAKS_OF_NO_STATUS))
                if THE_BODY.search(text) or THE_LIST.search(text):
                    raise SystemExit('%s: status_read says of %s that it speaks of no status and of no listing ("%s"), and the sentence (“%s …”) holds the %s: of a sentence '
                                     'that names the body or its list the row says "names_the_body" (where the sentence holds the word “IUCN” and no other word such a '
                                     'sentence is known by), or the reader is asked of it what is asked of every sentence that speaks of a status; leave the word out'
                                     % (self.name, ref, SPEAKS_OF_NO_STATUS, few(text, 3), 'word “IUCN”' if THE_BODY.search(text) else 'words “Red List”'))
                if not STATUS_SENTENCE.search(text):
                    raise SystemExit('%s: status_read says of %s that it speaks of no status and of no listing ("%s"), and the sentence (“%s …”) holds no word by which a '
                                     'sentence that speaks of a status is known: nothing is asked of such a sentence, and it needs no row; take the row out'
                                     % (self.name, ref, SPEAKS_OF_NO_STATUS, few(text, 3)))
            if ref in body:
                # the row says the sentence names the IUCN and speaks of no status: taken on a page that shows no status, of a sentence known by that word alone
                text = self.wp_sentences[ref[3:]]
                if body[ref] is not True:
                    raise SystemExit('%s: status_read says "names_the_body" of %s with a value that is not true: the row says it (true) or leaves it out' % (self.name, ref))
                if st is not None:
                    raise SystemExit('%s: status_read says of %s that it names the IUCN and speaks of no status ("names_the_body"); that is said only on a page that shows '
                                     'no status. This page shows Wikidata’s, and the reader is asked whether the sentence states another: leave the word out' % (self.name, ref))
                if not THE_BODY.search(text) or STATUS_SENTENCE.search(THE_BODY.sub(' ', text)):
                    raise SystemExit('%s: status_read says of %s that it names the IUCN and speaks of no status ("names_the_body"), and the sentence (“%s …”) %s: '
                                     'the reader is asked of it what is asked of every sentence that speaks of a status; leave the word out'
                                     % (self.name, ref, few(text), 'holds more of the words a sentence that speaks of a status is known by' if THE_BODY.search(text)
                                        else 'does not hold the word “IUCN”'))
            if ref not in shown:
                self.status_reads.append({'on': ref, 'text': STATUS_BODY_NAMED if ref in body else STATUS_NONE_SHOWN if st is None else
                                          STATUS_NOT_SHOWN % (st['value'], (lambda w: w[0].lower() + w[1:].rstrip('.'))(STATUS_WHEN[how] % year))})
                if ref in plain:                     # the row says that the sentence speaks of no status: its reader is asked that
                    self.status_reads[-1]['text'] = STATUS_PLAIN_SENSE
        for ref in self.status_sentences():
            if ref not in shown and not given.get(ref):
                raise SystemExit('%s: the article’s sentence %s speaks of a status (“%s …”); show what it says beside Wikidata’s status (the status tile’s “also”, when it '
                                 'states another status than Wikidata’s, or a newer year), or say in the spec why not ("status_read": [{"on": "%s", "why": "…"}])'
                                 % (self.name, ref, few(self.wp_sentences[ref[3:]]), ref))

    # ---- the parts ----
    def heading(self, key, title):
        sign = PARTS[key][1]
        if sign:
            r = self.picture_read(sign, PARTS[key][0])
            self.pictures.append({'icon': sign, 'word': PARTS[key][0], 'verdict': r['verdict'], 'part': key})
            if sign not in self.signs:
                self.signs.append(sign)
            return '<h2>%s%s</h2>' % (self.sign(sign), self.L(title))
        return self.L(title, 'h2')

    def part_html(self, p, first, wide=False):
        key = p['part']
        title = p.get('title') or PARTS[key][0]
        self.section, self.part = title, key
        cls = 'part sx-part sx-%s%s%s' % (key, ' first' if first else '', ' sx-wide' if wide else '')
        # a part that stands as one with another names it in a mark: neither a part of its own nor a line (stands_with)
        out = ['<section class="%s" id="%s" data-top="%s"%s>' % (cls, key, key, ' data-with="%s"' % ' '.join(p['with']) if p.get('with') else '')]
        before = len(self.facts)
        if key == 'lead':
            body = [self.L(p.get('kicker', 'What it is known for'), 'p', 'kicker'), self.L(title, 'h2')] + [self.tile(t) for t in p['tiles']]
            if self.spec.get('hero'):
                h = self.spec['hero']
                # every line that describes or credits the picture was held against the picture by a reader who saw it (the twenty's in
                # the first layout; a later bird's by workshop/picture.py). Words that no reader has agreed with as they stand are not shown.
                if not self.first:
                    # B4: a bird after the twenty shows a figure only from its own book, cut from a leaf of its own account
                    leaves = {(e.get('volume'), p.get('leaf')) for e in self.data['headings'] + self.data['items'] for p in e.get('parts', [])}
                    fig = make.FIGURES.get(h['figure'])
                    if not leaves:
                        raise SystemExit('%s: the spec sets a picture (hero) over a page that rests on no book: a page shows a figure only from the bird’s own book' % self.name)
                    if fig is None or (fig.get('volume'), fig.get('leaf')) not in leaves:
                        raise SystemExit('%s: the figure %s does not stand on a leaf of this bird’s own account: a page shows a figure only from the bird’s own book '
                                         '(workshop/picture.py look names the places)' % (self.name, h['figure']))
                unread = [k for k in ('alt', 'credit', 'note') if h.get(k) and not make.picture_agrees(h['figure'], h[k])]
                if unread and not os.environ.get('SECTIONS_ICONS_UNREAD'):
                    raise SystemExit('%s: the picture’s %s: no reader of pictures has agreed with the words as they stand (workshop/picture.py hand, merge)'
                                     % (self.name, ' and '.join({'alt': 'description', 'credit': 'credit', 'note': 'note'}[k] for k in unread)))
                self.picture_unread = unread
                out.append('<div class="sx-leadrow"><div class="sx-leadtext">%s</div>%s</div>' % (''.join(body), self.figure(self.spec['hero'], 'hero')))
            else:
                out.append('<div class="sx-leadtext">%s</div>' % ''.join(body))
        elif key == 'range':
            out.append(self.heading(key, title))
            if has_map(p):
                out.append(self.map_block(p))
            else:                                  # B1: no sentence names a land the map has: lines and no map (a note in the sources says so: not_found)
                for k in ('which', 'map_note'):
                    if p.get(k):
                        raise SystemExit('%s: the Range has no map, and yet a line that belongs to one (%s)' % (self.name, k))
                self.map_wiki = []
                out.append(self.no_map())
            out += [self.tile(t) for t in p.get('tiles', [])]
        elif key == 'fun':
            out.append(self.heading(key, title))
            out.append('<ol class="facts">')
            for b in p['facts']:
                out.append(self.block(b, cls='', tag='li').replace('<li class="">', '<li><div>').replace('</li>', '</div></li>'))
            out.append('</ol>')
        else:
            out.append(self.heading(key, title))
            out += [self.tile(t) for t in p['tiles']]
        under = [f['id'] for f in self.facts[before:] if not f.get('other_of')]
        if p.get('title'):                         # a title of the page's own (the lead always has one) says something of the bird
            self.says('the title of the page’s first part, which says what the bird is known for' if key == 'lead' else 'the title of a part of the page', title, under)
        if p.get('kicker'):
            self.says('the small line over the title of the page’s first part', p['kicker'], under)
        out.append('</section>')
        return ''.join(out)

    def wp_words(self, w):
        """The words of a sentence of Wikipedia's that a statement of the kind wpw shows, exactly."""
        text = self.entry(w['wpw'])['text']
        a, b = w['from'], w.get('to', w['from'])
        i = text.find(a)
        j = text.find(b, i) + len(b) if i >= 0 else -1
        if i < 0 or j < len(b):
            raise SystemExit('%s: “%s” … “%s” is not in %s' % (self.name, a, b, w['wpw']))
        return text[i:j]

    def bird_map(self):
        """The bird's list for the map rule: the book's fills, as make.py reads them, and after them what rests on a sentence
        of Wikipedia's (S1): a fill of its own (“source”: “wikipedia”), or a land where the bird is missing (“not_here”)."""
        sp = self.spec['lives']['map']
        with_wikipedias = sp['fills']
        sp['fills'] = [f for f in with_wikipedias if 'wpw' not in f['word']]
        try:
            bm = super().bird_map()
        finally:
            sp['fills'] = with_wikipedias
        areas = map_rule.areas()
        book_fills = [f for f in sp['fills'] if 'wpw' not in f['word']]
        books = {leaf: kind for leaf, (kind, lv, own) in map_rule.paint_plan(list(bm['fills'])).items()}     # what the book's fills paint, path by path
        named = {}                                   # a place whose spec names the ruled word it rests on: what its reader is told of the entry
        for f in book_fills:
            self.quotations_stand(f.get('why'), f['word']['id'])
            named[f['word']['id']] = self.ruled_place(f, self.stretch(f['word']['word'], f['word'].get('from'), f['word'].get('to'))[0],
                                                      f['area'] if isinstance(f['area'], list) else [f['area']])
        for n in sp.get('not_drawn', []):            # words that a ruling leaves not drawn: the spec may name the entry, and is held to it
            self.ruled_place(n, self.stretch(n['word']['word'], n['word'].get('from'), n['word'].get('to'))[0], [], not_drawn=True)
        if not self.first:
            # A bird after the twenty: no reader of a first layout was given the places its book fills. Each is an item of this
            # page's readings, as the first layout's readers were given theirs: the book's words, the area and what it holds, the
            # legend's word and its ground, the rule of names, and the passage (and the ruling, for a word that a ruling fills).
            for f in book_fills:
                for area in (f['area'] if isinstance(f['area'], list) else [f['area']]):
                    if area not in areas:
                        raise SystemExit('%s: the map has no area %s' % (self.name, area))
                    a = areas[area]
                    held = ('; it holds: ' + ', '.join(areas[m]['name'] for m in a['members'])) if a.get('members') else ''
                    words = self.stretch(f['word']['word'], f['word'].get('from'), f['word'].get('to'))[0]
                    y = f.get('why')
                    why = '' if not y else ((MAP_GROUND_FEWER if f.get('narrower') else MAP_GROUND_WORD)
                                            % (y['say'] if 'say' in y else '“%s”' % self.stretch(y['quote'], y.get('from'), y.get('to'))[0]))
                    ruled = MAP_RULED.get(words)
                    self.map_reads.append({'fact': f['word']['id'], 'area': area, 'on': f['word']['word'], 'place_words': words, 'place_areas': [area],
                                           'more': [self.ground(y['quote'])] if y and 'quote' in y and y['quote'] != f['word']['word'] else [],
                                           'text': 'On the map the area “%s” (a %s of the map’s set%s) is filled whole and listed under “%s”, for these words of the book: “%s”.%s %s'
                                                   % (a['name'], a['level'], held, map_rule.KIND_WORD[f['kind']], words, why,
                                                      named[f['word']['id']] or ((MAP_BOOK_RULING % ruled['says']) if ruled and area in ruled['fills'] else MAP_BOOK_RULE))})
        for w in self.map_wiki:
            words = self.wp_words(w['word'])
            lands = w['area'] if isinstance(w['area'], list) else [w['area']]
            most = MOST_WORDS_OF_A_PLACE if len(lands) == 1 else MOST_WORDS_OF_PLACES
            if len(overlap.words(words)) > most:
                raise SystemExit('%s: “%s” is more than %d words of Wikipedia’s for %s of the map; name the land and no more' % (
                    self.name, few(words), most, 'a place' if len(lands) == 1 else 'places'))
            for area in lands:
                if area not in areas:
                    raise SystemExit('%s: the map has no area %s' % (self.name, area))
                if w['kind'] == MAP_KIND_NOT_HERE:
                    bm.setdefault('not_here', []).append({'area': area, 'words': words, 'fact': w['word']['id'], 'source': 'wikipedia'})
                elif w['kind'] in map_rule.KINDS:
                    fill = {'area': area, 'kind': w['kind'], 'words': words, 'fact': w['word']['id'], 'source': 'wikipedia'}
                    if w.get('why'):                 # the ground of a place that rests on a ruled word: a statement of its own, as a book's fill has it
                        fill.update(why=w['why']['say'], why_fact=w['why']['id'])
                    bm['fills'].append(fill)
                else:
                    raise SystemExit('%s: a place of the map that rests on Wikipedia is one of %s or “%s”, not “%s”' % (self.name, ', '.join(map_rule.KINDS), MAP_KIND_NOT_HERE, w['kind']))
            # A sentence adds a fill where the book's map has none, or a finer one of another kind inside a book's fill, or takes a land out.
            # It does not paint over a book's fill: a land the book fills as “lives” is not turned into “breeds” for Wikipedia's word, and a
            # land that already has the kind is not named twice (the legend would list a place that changes nothing on the map).
            if w['kind'] != MAP_KIND_NOT_HERE:
                leaves = [l for a in lands for l in areas[a]['leaves']]
                if all(books.get(l) == w['kind'] for l in leaves):
                    raise SystemExit('%s: the book’s map already shows %s as “%s”; a sentence of Wikipedia’s adds a fill, it does not name one again (map_wikipedia)'
                                     % (self.name, ', '.join(areas[a]['name'] for a in lands), w['kind']))
                for f in book_fills:
                    mine = [l for a in (f['area'] if isinstance(f['area'], list) else [f['area']]) for l in areas[a]['leaves'] if books.get(l) == f['kind']]
                    if mine and all(l in leaves for l in mine):
                        raise SystemExit('%s: Wikipedia’s fill of %s (“%s”) would paint over the whole of a fill of the book’s (“%s”); the book’s fill stands (map_wikipedia)'
                                         % (self.name, ', '.join(areas[a]['name'] for a in lands), w['kind'], f['kind']))
            elif not any(l in books for a in lands for l in areas[a]['leaves']) and 'a-coast' not in books:
                raise SystemExit('%s: %s is “not here” for a sentence of Wikipedia’s, but the book’s map does not fill it: there is nothing to take away (map_wikipedia)'
                                 % (self.name, ', '.join(areas[a]['name'] for a in lands)))
            names = ['“%s”' % areas[a]['name'] for a in lands]
            # A place that rests on a ruled word (“the Guianas”, three lands under one name): held against its entry as a book's is, and
            # its reader is told the entry. Its ground, where it has one, is a line of the page's own with the passages it rests on.
            self.quotations_stand(w.get('why'), w['word']['id'])
            told = self.ruled_place(w, words, lands, sentence=self.entry(w['word']['wpw'])['text'])
            second = w.get(SECOND_SENTENCE)          # a second sentence of the article that the place names (held in map_block): a second ground for its reader
            self.map_reads.append({'fact': w['word']['id'], 'on': w['word']['wpw'], 'place_words': words, 'place_areas': lands,     # one item for a second reader: the lands, what the map does with them, the words
                                   **({'more': [self.ground(second)]} if second else {}),
                                   'text': 'On the map the %s %s %s, for these words of Wikipedia’s: “%s”.' % (
                                       'area' if len(lands) == 1 else 'areas', names[0] if len(lands) == 1 else ', '.join(names[:-1]) + ' and ' + names[-1],
                                       ('is' if len(lands) == 1 else 'are') + (' left unfilled and listed under “Not here” (the bird is missing there)' if w['kind'] == MAP_KIND_NOT_HERE
                                                                               else ' filled and listed under “%s”' % map_rule.KIND_WORD[w['kind']]), words)
                                           + ((' The page fills it by this clause of its rule: %s.' % MAP_RULES[w['rule']]) if w.get('rule') and not self.first else '')
                                           + (MAP_SECOND_SENTENCE if second else '')
                                           + (((MAP_GROUND_FEWER if w.get('narrower') else MAP_GROUND_WORD) % w['why']['say']) if w.get('why') else '')
                                           + ((' ' + told) if told else '')})
        return bm

    def ruled_place(self, f, words, lands, not_drawn=False, sentence=None):
        """A place whose spec names the ruled word it rests on ("ruled": the words of an entry of map/ruled-words.json). It is
        held against the entry by tools/map_ruled.py: the word stands in the place's own words; the areas are the entry's, fewer
        only where the entry says so or with a ground and the ruling that narrows the row ("narrower"); a word that is ruled not
        drawn fills nothing. Else the page is refused. What the place's second reader is told of the entry; None for a place
        that names no ruled word."""
        fid, key = f['word']['id'], f.get('ruled')
        if key is None:
            if f.get('narrower') is not None:
                raise SystemExit('%s: %s: "narrower" names the ruling by which a place fills fewer areas than its ruled word’s, and the place names no ruled word ("ruled")'
                                 % (self.name, fid))
            return None
        if self.first and 'wpw' not in f['word']:
            raise SystemExit('%s: %s: what the book fills on the map of one of the twenty is the first layout’s and was read there; a ruled word is named ("ruled") '
                             'on a place of a later bird, or on a place that rests on a sentence of the article' % (self.name, fid))
        areas = map_rule.areas()
        for a in lands:
            if a not in areas:
                raise SystemExit('%s: the map has no area %s' % (self.name, a))
        no = map_ruled.place(MAP_RULED_LIST, areas, key, words, lands, ground=None if not_drawn else f.get('why'), narrower=f.get('narrower'),
                             sentence=sentence, not_drawn=not_drawn)
        if no:
            raise SystemExit('%s: %s: %s (map/%s).' % (self.name, fid, no, map_ruled.FILE))
        entry = MAP_RULED_LIST['words'][key]
        told = MAP_RULED_PLACE % (key, entry['says'], entry['ruled'].rstrip('.'))
        left = [areas[a]['name'] for a in entry['fills'] if a not in lands]
        if f.get('narrower') is not None:
            r = MAP_RULED_LIST['rulings'][f['narrower']]
            told += MAP_RULED_FEWER % (', '.join(left), r['words'], r['ruled'])
        elif left and not not_drawn:
            told += MAP_RULED_LESS % ', '.join(left)
        return told

    def quotations_stand(self, y, fid):
        """A ground in the page's own words: whatever it puts between “ and ” is a run of words of one of the passages it names
        ("on"), or a word of the legend, or the name of a row of the list of ruled words; a quotation with “…” in it stands
        piece by piece, in order, in one passage. The first letter of a quotation may be a capital where the passage has the
        small letter (a quotation that begins a sentence); no other letter may differ. Else the page is refused: words in
        quotation marks are a source's own, and a reader of the page takes them for that."""
        if not (isinstance(y, dict) and 'say' in y):
            return
        texts = [' '.join(self.ref_words(r).split()) for r in y.get('on', [])]
        for q in QUOTED.findall(y['say']):
            if ' '.join(q.split()) in MAP_LEGEND_WORDS:
                continue
            if ' '.join(q.split()) in MAP_RULED_NAMES:
                continue
            pieces = [' '.join(x.split()) for x in QUOTE_GAP.split(q) if x.strip()]
            ways = [pieces] + ([[pieces[0][0].lower() + pieces[0][1:]] + pieces[1:]] if pieces and pieces[0][0].isupper() else [])
            if not pieces or not any(run_stands(way, t) for t in texts for way in ways):
                raise SystemExit('%s: %s: the ground %s quotes “%s”, and %s. What a ground puts between quotation marks is a run of words of a passage it '
                                 'names, word for word but for a capital at its head, or a word of the legend (%s), or the name of a row of the list of '
                                 'ruled words: quote the passage’s own words, or say it without the marks'
                                 % (self.name, fid, y.get('id', ''), q, 'these words stand in none of the passages it names (%s)' % ', '.join(y.get('on', [])) if pieces
                                    else 'that is no word', ', '.join(sorted(MAP_LEGEND_WORDS))))

    def ref_words(self, ref):
        """The words of a passage of the book, or of a sentence of the article, as the source has them."""
        e = self.entry(ref)
        return make.words(e) if 'parts' in e else self.ground(ref)

    def legend_in_words(self):
        """The legend as the page shows it, in words: each place with the words it is filled for, whose words they are, and
        the lands of the map. For the reader of a line that speaks of the map."""
        areas = map_rule.areas()
        out = []
        for f in self.spec['lives']['map']['fills'] + [w for w in self.map_wiki if w['kind'] == MAP_KIND_NOT_HERE]:
            fact = self.fact(f['word']['id'])
            lands = f['area'] if isinstance(f['area'], list) else [f['area']]
            out.append('%s: “%s” (%s), on the map: %s.' % (MAP_NOT_HERE if f['kind'] == MAP_KIND_NOT_HERE else map_rule.KIND_WORD[f['kind']], fact['shown'],
                                                       'Wikipedia’s words' if fact['kind'] == 'wpw' else 'the book’s words', ', '.join(areas[a]['name'] for a in lands)))
        return 'The map’s legend, as the page shows it: ' + ' '.join(out)

    def second_sentence(self, w):
        """The second sentence that a place of the map names ("sentence_before"), held: one sentence of the pinned revision, of the
        paragraph of the place's own sentence and before it, on a filled place of a page made after the first twenty. Else the page
        is refused, with what to do. The sentence goes to the place's reader as a second ground (bird_map); the page shows nothing of it."""
        ref, own = w[SECOND_SENTENCE], w['word']['wpw']
        what = '%s: %s: a second sentence ("%s")' % (self.name, w['word']['id'], SECOND_SENTENCE)
        if w['kind'] == MAP_KIND_NOT_HERE:
            raise SystemExit(what + ' is named on a land that is “not here”: such a land rests on its own sentence’s saying that the bird is missing there. Take the key out')
        if self.first:
            raise SystemExit(what + ' is named on a page that is one of the first twenty: their places are read as they stand, each on its one sentence. Take the key out')
        if not isinstance(ref, str):
            raise SystemExit(what + ' is one sentence, named by its place ("wp:<part>/p<n>/s<n>"): a place names no more than one, and a list of them is not taken. '
                             'Name the one sentence before the place’s own that says what it speaks of')
        if not ref.startswith('wp:') or ref[3:] not in self.wp['sentences']:
            raise SystemExit(what + ' names %s, which is no sentence of the pinned revision: name a sentence by its place ("wp:<part>/p<n>/s<n>")' % ref)
        if ref == own:
            raise SystemExit(what + ' names the place’s own sentence, %s: name the sentence before it that says what it speaks of, or take the key out' % ref)
        a, b = self.entry(ref), self.entry(own)
        if (a['section'], a['paragraph']) != (b['section'], b['paragraph']):
            raise SystemExit(what + ' names %s, a sentence of another paragraph than the place’s own (%s): a place names a sentence of its own paragraph that stands '
                             'before its own, or none' % (ref, own))
        if a['sentence'] > b['sentence']:
            raise SystemExit(what + ' names %s, which stands after the place’s own sentence (%s): a place names a sentence that stands before its own, or none' % (ref, own))

    def map_block(self, p):
        """The map with its legend and its box, as make.py builds them (part_lives), without that part's heading."""
        if '.coast path' not in map_rule.SHARED_CSS:
            raise SystemExit('A page in sections is built only on the map base that draws no border: the map rule in use strokes more than the coast (tools/map_rule.py, or the folder BIRD_MAP_TOOLS names).')
        self.map_wiki = list(p.get('map_wikipedia', []))
        for w in self.map_wiki:
            if taken_for(w, PLACE_KEYS):
                raise SystemExit('%s: %s: a place of map_wikipedia says "%s", a key that is not read, so that nothing comes of it: it is taken for "%s". Write the key '
                                 'so, or take it out' % ((self.name, (w.get('word') or {}).get('id', 'a place')) + taken_for(w, PLACE_KEYS)))
            if set(w['word']) - {'id', 'wpw', 'from', 'to'} or 'wpw' not in w['word']:
                raise SystemExit('%s: a place of the map that rests on Wikipedia names the sentence and the land’s name in it (word: id, wpw, from)' % self.name)
            if w.get('rule') is not None and (w['rule'] not in MAP_RULES or w['kind'] == MAP_KIND_NOT_HERE):
                raise SystemExit('%s: %s: "rule" is one of %s, on a place that is filled' % (self.name, w['word']['id'], ', '.join(sorted(MAP_RULES))))
            if w['kind'] == MAP_KIND_NOT_HERE and (w.get('ruled') is not None or w.get('narrower') is not None or w.get('why') is not None):
                raise SystemExit('%s: %s: a land that is “not here” rests on the sentence’s saying that the bird is missing there; a ruled word ("ruled"), a narrower '
                                 'ruling and a ground ("why") stand on a place that is filled' % (self.name, w['word']['id']))
            y = w.get('why')
            if y is not None and not (isinstance(y, dict) and set(y) == {'id', 'say', 'on'} and y['on'] and isinstance(y['on'], list) and w.get('ruled') is not None):
                raise SystemExit('%s: %s: a place that rests on a sentence carries a ground only where it rests on a ruled word ("ruled"), and the ground is a line '
                                 'in the page’s own words with the passages it rests on ("why": {"id": …, "say": …, "on": […]})' % (self.name, w['word']['id']))
            if w['kind'] != MAP_KIND_NOT_HERE and not w.get('rule'):
                tells, window = map_rule_words(self.entry(w['word']['wpw'])['text'], w['word']['from'])
                if tells:
                    raise SystemExit('%s: %s: the land’s name stands after words that tell of %s (“… %s”). A named land is filled whole; an end of a range only where it '
                                     'joins the map’s other fills; a land named for a cut-off population or with a hedge is not filled (RULES-SECTIONS.md, section 10). '
                                     'Say by which clause this land is filled ("rule": "named", "part" or "end"), or take the fill out'
                                     % (self.name, w['word']['id'], ' and '.join({'part': 'a part of the land', 'end': 'an end of a range', 'hedge': 'a hedge or a cut-off population'}[t]
                                                                                 for t in sorted(tells)), few(window, 5)))
            if SECOND_SENTENCE in w:
                self.second_sentence(w)
        # the legend lists the book's places and, after them, Wikipedia's of the same kind; a land that is “not here” has a line of its own under them
        pm = p.get('map') or {'fills': []}
        for f in pm['fills']:
            if SECOND_SENTENCE in f:
                raise SystemExit('%s: %s: a second sentence ("%s") is named on a place that rests on a sentence of Wikipedia’s (map_wikipedia). A book’s fill rests on its '
                                 'passage, and where another passage says what that one speaks of, the fill’s ground quotes it ("why"): take the key out'
                                 % (self.name, f['word']['id'], SECOND_SENTENCE))
        new = not self.first
        self.map_books = bool(pm['fills'])
        if not self.map_books and not [w for w in self.map_wiki if w['kind'] != MAP_KIND_NOT_HERE]:
            raise SystemExit('%s: a map with nothing filled. Where neither the book nor a sentence of the article names a land of the map’s set, the Range has '
                             'lines and no map (leave out map, map_wikipedia, which and map_note, and say so in not_found: what “map”)' % self.name)
        if not p.get('which'):
            raise SystemExit('%s: the map has no line under its legend (which)' % self.name)
        if any(n['what'] == NOT_FOUND_MAP for n in self.spec.get('not_found', [])):
            raise SystemExit('%s: the Range has a map, and a note says no land was found for one (not_found: "what": "%s")' % (self.name, NOT_FOUND_MAP))
        self.relabel = {} if self.map_books else dict(MAP_WITHOUT_A_BOOK)    # B1: no fill of a book's: the map's fixed words speak of the sentence
        first_sentence = self.relabel.get(MAP_DRAWS_NO_BORDERS, MAP_DRAWS_NO_BORDERS)
        self.spec['lives'] = {'map': dict(pm, fills=pm['fills'] + [w for w in self.map_wiki if w['kind'] != MAP_KIND_NOT_HERE]), 'which': p['which']}
        # The line under the legend is the first layout's, read there. Where a sentence of Wikipedia's changes the map, that line may
        # no longer be true of it (“and no other land”): then the spec words it anew, and it is read here like any line of the page.
        which_anew = bool(self.first_lives) and p['which'] != self.first_lives.get('which')
        self.first_which_close = bool(self.first_lives) and overlap.measure(self.first_lives['which'].get('say', ''), self.wp_sentences)['close']
        if which_anew and not self.map_wiki and not self.first_which_close:
            raise SystemExit('%s: the line under the legend (which) is the first layout’s, unless a sentence of Wikipedia’s changes the map (map_wikipedia) '
                             'or the first layout’s line is close to a sentence of the article by the measure' % self.name)
        had = 'Where it lives' in self.labels
        before = len(self.facts)
        self.in_legend = True
        block = self.part_lives()
        self.in_legend = False
        of_sentences = {w['why']['id'] for w in self.map_wiki if w.get('why')}     # the ground of a place that rests on a sentence: read here, as the place is
        for f in self.facts[before:]:                # the map's own statements are the first layout's, word for word, and were read there
            if (which_anew or new) and f['id'] == p['which']['id']:
                f['of_the_map'] = True               # worded anew: read here, and its reader is given the map in words beside the book's passage
            elif f['kind'] != 'wpw' and not new and f['id'] not in of_sentences:     # (a place that rests on Wikipedia is read here, by a second reader of its own)
                f['first_layout'] = True
        if new:                                      # a bird after the twenty: no line of its map was read in a first layout. Its lines are read here like
            for n in pm.get('not_drawn', []):        # any line (read_as), and so is each reason why a place the book names is not drawn
                m = label_measure(n['why'], self.wp_sentences)
                self.measured.append(dict(m, part=self.part, what='why a place the book names is not drawn', text=n['why']))
                if m['close'] and not os.environ.get('SECTIONS_LET_CLOSE'):
                    raise SystemExit('%s: why “%s” is not drawn is close to Wikipedia’s words (a shared run of %d words). Write it again.' % (self.name, few(n['why']), m['run']))
                self.notes.append({'part': self.part, 'of': [n['word']['id']], 'of_the_map': True,
                                   'text': 'The book names “%s”, and the map does not draw it: %s.' % (self.fact(n['word']['id'])['shown'], n['why'])})
        if not had:
            self.labels.discard('Where it lives')
        a, b = block.index('</h2>') + len('</h2>'), block.rindex('<div class="blocks"></div></section>')
        if not block.startswith('<section class="part p-lives"') or b < 0:
            raise SystemExit('%s: make.py’s map block is not built as this file expects' % self.name)
        # The box “About this map” begins with the sentence that the map draws no borders: make.py's part_lives() writes
        # it there. It is held here by the box's id (p-<slug>-map), not by its place among the boxes: make.py makes a
        # second box after it, that of the line under the legend, and a sentence in that one stands behind another button.
        box = [pop for pop in self.pops if pop.startswith('<div popover id="p-%s-map"' % self.slug)]
        if len(box) != 1:
            raise SystemExit('%s: make.py’s map block made %d boxes “About this map”, not one' % (self.name, len(box)))
        if not re.match(r'<div popover id="p-%s-map"[^>]*><button\b[^>]*>[^<]*</button><p class="mapnote" data-source="site">%s</p>'
                        % (re.escape(self.slug), re.escape(E(first_sentence))), box[0]):
            raise SystemExit('%s: the box “About this map” does not begin with the sentence that the map draws no borders' % self.name)
        # One line under the map says what the map is filled from and where it differs from the lines under it: the fills are
        # the books', the lines may be Wikipedia's, and a reader must not find the two at odds without a word (RULES-SECTIONS.md, section 10).
        note = p.get('map_note')
        if not note or not note.get('text') or not note.get('of'):
            raise SystemExit('%s: the range has no line under its map that says what the map is filled from and where it differs from the lines under it (map_note: text, of)' % self.name)
        self.notes.append({'part': self.part, 'text': note['text'], 'of': note['of'], 'of_the_map': True,
                           'icons': ['The map, in the words its rule makes of it: ' + map_rule.text_alternative(self.bm)]})
        self.not_close('the line under the map', note['text'])
        inner = block[a:b]
        if self.map_wiki:
            gone = [w for w in self.map_wiki if w['kind'] == MAP_KIND_NOT_HERE]
            if gone:                                 # “Not here”: a kind of its own in the legend, after the kinds that are filled
                self.in_legend = True
                places = ''.join('<li>%s <span class="as">%s %s</span></li>' % (
                    self.S(w['word']), self.L('on the map:'), ', '.join(
                        self.T('data-area', x, map_rule.areas()[x]['name'], 'list: the name of the area in map/areas.json') for x in (w['area'] if isinstance(w['area'], list) else [w['area']])))
                    for w in gone)
                self.in_legend = False
                at = inner.index('</ul><p class="which">')
                inner = inner[:at] + '<li><span class="kind"><span class="sw not-here"></span>%s</span><ul class="places">%s</ul></li>' % (self.L(MAP_NOT_HERE), places) + inner[at:]
            k = self.pops.index(box[0])              # the box “About this map” says what a place marked “Wikipedia” is, right after its first sentence
            first = '<p class="mapnote" data-source="site">%s</p>' % E(first_sentence)
            self.pops[k] = self.pops[k].replace(first, first + self.L(MAP_WIKIPEDIA_NOTE, 'p', 'mapnote'), 1)
        missing = [v for v in self.relabel.values() if v not in self.labels and not any(t['text'] == v for t in self.texts)]
        self.relabel = {}
        if missing:
            raise SystemExit('%s: make.py’s map block is not built as this file expects: it did not write “%s”' % (self.name, few(missing[0])))
        return '<div class="sx-map">%s%s</div>' % (inner, self.L(note['text'], 'p', 'note sx-mapnote'))

    def pages_of(self, work):
        all_facts = self.facts
        self.facts = [dict(f, refs=[r for r in f['refs'] if r[:3] not in ('wp:', 'wd:', 'ds:') and not r.startswith('card:')]) for f in all_facts]
        try:
            return super().pages_of(work)
        finally:
            self.facts = all_facts

    def whole_article(self):
        """The pinned article as the reader of a “not found” note is given it: every sentence, then what the article shows
        outside its running text (items of lists, rows of tables and of the box, captions), each under its heading."""
        if not hasattr(self, '_whole'):
            rest = wikipedia_read.rest(os.path.join(SOURCES_DIR, self.wp_file))
            lines = ['[%s] %s' % (k, v) for k, v in self.wp_sentences.items()]
            lines += ['[%s under “%s”] %s' % (REST_KIND[u['kind']], u['heading'] or 'the lead', u['text']) for u in rest]
            self._whole = (rest, '\n'.join(lines) + '\n')
        return self._whole

    def article_has(self, pattern, flags=re.I):
        """Where the whole pinned article has words of this pattern: in which sentences, and in what outside the running text."""
        rest = self.whole_article()[0]
        return (['the sentence %s' % k for k, v in self.wp_sentences.items() if re.search(pattern, v, flags)]
                + ['%s under “%s”' % (REST_KIND[u['kind']], u['heading'] or 'the lead') for u in rest if re.search(pattern, u['text'], flags)])

    def not_found(self):
        """What was looked for and not found, or stands in the article and is not shown: one line each, said once, in the
        sources, never as a part of its own. Which of the two a note of a weight or a wingspan says is not the writer's to
        choose: the whole pinned article has the thing or has it not."""
        return [self.not_found_note(n) for n in self.spec.get('not_found', []) if n['what'] != NOT_FOUND_MAP]

    def not_found_note(self, n):
        """One note: (whether the article has the thing, the note as HTML)."""
        stands = bool(n.get('stands'))
        if n['what'] == NOT_FOUND_MAP:
            pattern, where = True, self.article_has(map_words(), 0)
        else:
            pattern = NOT_FOUND_WORDS.get(n['what'])
            if not pattern and n['what'] not in READER_ONLY_KINDS:
                raise SystemExit('%s: %s is a note of the kind “%s”. The generator has words to search the article by for: %s; the kinds that are the reader’s '
                                 'alone are: %s (page/sections/reader-only-kinds.json). Name the kind as one of these, or take the note out'
                                 % (self.name, n['id'], n['what'], ', '.join(sorted(NOT_FOUND_WORDS) + [NOT_FOUND_MAP]), ', '.join(sorted(READER_ONLY_KINDS))))
            where = self.article_has(pattern) if pattern else []
        if where and not stands:
            raise SystemExit('%s: %s says “not found”, and the pinned article has it: %s. Say where it stands and that the page does not show it '
                             '("stands": true), or take the note out' % (self.name, n['id'], '; '.join(sorted(set(where))[:3])))
        if stands and pattern and not where:
            raise SystemExit('%s: %s says the article has it and the page does not show it; nothing of the kind stands in the pinned article' % (self.name, n['id']))
        self._stands = stands
        try:
            html_of = self.S({'id': n['id'], 'none': n['none'], 'looked': n['looked']})
        finally:
            self._stands = False
        self.facts[-1].update(what=n['what'], stands=stands)
        return stands, html_of

    def no_map(self):
        """B1: the Range of a page where no sentence names a land the map has: one note, in the part itself, where the map
        would stand. It is held like every “not found” note: against the whole pinned article, here for the names of the
        areas of the map's set."""
        notes = [n for n in self.spec.get('not_found', []) if n['what'] == NOT_FOUND_MAP]
        if len(notes) != 1:
            raise SystemExit('%s: the Range has no map; one note says that no land was found for one (not_found: "what": "%s"), there are %d' % (self.name, NOT_FOUND_MAP, len(notes)))
        stands, note = self.not_found_note(notes[0])
        return '<div class="sx-tile sx-l"><p class="sx-more">%s %s</p></div>' % (self.L(NOT_SHOWN if stands else NOT_FOUND), note)

    def part_sources(self):
        self.section, self.part = 'Sources', 'sources'
        out = ['<section class="part p-sources sx-sources" id="sources" data-top="sources">', self.heading('sources', 'Sources'), '<ul>']
        used = lambda prefix: any(r.startswith(prefix) for f in self.facts for r in f['refs'])
        if used('wp:'):
            line = self.T('data-source', 'wikipedia', 'Wikipedia, “%s”, the revision of %s (no. %s). Text under CC BY-SA 4.0.' % (self.wp['title'], self.wp_day(), self.wp['revision']),
                          'wikipedia: the title, the day and the number of the pinned revision (tools/wikipedia_read.py)')
            if self.tie is not None:     # a bird taken by its row of the list of ties: under which name Wikidata links the article, in the build's fixed words
                line = ' '.join([line] + self.tie_says('article'))
            out.append('<li>%s <a href="%s" data-label>%s</a> <a href="https://creativecommons.org/licenses/by-sa/4.0/" data-label>%s</a></li>' % (
                line, E(self.wp['permalink']), E(self._label('This revision')), E(self._label('The licence'))))
        for r in self.wd_used():         # one item; two for a tied bird whose status and whose other statements are read in two items
            line = self.T('data-source', 'wikidata', 'Wikidata, item %s, as it stood on %s (revision %s). Data under CC0.' % (r['item'], self.wd_day(r), r['revision']),
                          'wikidata: the item, the day and the number of the pinned revision (tools/wikidata_entity.py)')
            out.append('<li>%s <a href="%s" data-label>%s</a></li>' % (line, E(r['permalink']), E(self._label('The item'))))
        if used('ds:'):                  # the data set: one line for all the statements that rest on it, in the rule's fixed words, with its two links
            text, links = dataset()['rule'].sources_line(dataset()['pin'])
            line = self.T('data-source', 'anage', text, 'dataset: the release, who keeps it and its licence, as the pin names them (dataset/anage.pin.json)')
            out.append('<li>%s %s</li>' % (line, ' '.join('<a href="%s" data-label>%s</a>' % (E(a), E(self._label(w))) for w, a in links)))
        works, volume_of, signers = [], {}, {}
        for f in self.facts:
            for ref in f['refs']:
                if ref[:3] in ('wp:', 'wd:', 'ds:') or ref.startswith('card:'):
                    continue
                v = self.entry(ref)['volume']
                volume_of.setdefault(make.work_of(v), v)
                signers.setdefault(make.work_of(v), []).append(make.signer_of(self.entry(ref)))     # an account signed by another hand than the writer's
                if make.work_of(v) not in works:
                    works.append(make.work_of(v))
        ordered = [x for x in self.spec['works'] if x in works] + [x for x in works if x not in self.spec['works']]
        if not self.first:
            self.spec['works'] = ordered           # a bird after the twenty: its books are those its statements rest on, in their order
        for w in ordered:
            work = make.WORKS[w]
            when = '%s, %s' % (work['place'], work['year'])
            if str(work['published']) not in work['year']:
                when += ' (the copy scanned is dated %d)' % work['published']
            pages = re.sub(r'^pp\. ', 'Pages ', re.sub(r'^p\. ', 'Page ', self.pages_of(w)))
            who = work['author'] + make.signed(signers[w], None not in signers[w])
            line = self.T('data-source', w, '%s, %s. %s. %s. Public domain.' % (who, work['title'], when, pages),
                          'list: the work (tools/works.json) and the pages of the entries this page stands on',
                          inner='%s, <i>%s</i>. %s. %s. Public domain.' % (E(who), E(work['title']), E(when), E(pages)))
            out.append('<li>%s <a href="https://archive.org/details/%s" data-label>%s</a></li>' % (line, make.BOOKS[volume_of[w]]['item'], E(self._label('The scan'))))
        if self.spec.get('hero'):
            f = self.spec['hero']
            made = make.FIGURES[f['figure']]
            out.append('<li><span data-label>%s</span> %s %s <a href="%s" data-label>%s</a></li>' % (
                E(self._label('Picture:')),
                self.T('data-credit', f['figure'], f['credit'], 'spec: written for this page; ' + make.picture_reading(f['figure'], f['credit'])),
                self.T('data-credit', f['figure'], 'Public domain: ' + made['ground']['says'].split(';')[0] + '.',
                       'list: where and when the picture was published (figures/figures-made.json, its ground)'),
                E(made['scan']), E(self._label('The scan'))))
        if used('card:'):
            out.append('<li>%s %s</li>' % (self.L(CARD_LINE), self.T('data-source', 'card', 'Read from %s.' % self.data['card']['from'], 'data: where the card’s values were read')))
        icons = self.food_icons + [i for i in self.signs if i not in self.food_icons]
        if icons:
            authors = sorted({make.ICONS[i]['author'] for i in icons})
            out.append(self.T('data-source', 'icons', 'Icons by %s, from game-icons.net, licence CC BY 3.0; shown in the page’s ink.' % ' and '.join(authors),
                              'list: the makers of the icons this page shows (page/icons.json)', 'li'))
        if self.bm is None:                        # no map, no credit of one
            pass
        elif not self.map_books:
            out.append(self.T('data-source', 'naturalearth', MAP_LINE_WIKIPEDIA_ALONE, 'fixed: the line of a page whose map is filled for sentences of Wikipedia’s alone (sections.py)', 'li'))
        elif getattr(self, 'map_wiki', None):
            out.append(self.T('data-source', 'naturalearth', MAP_LINE_WITH_WIKIPEDIA, 'fixed: the line of a page whose map a sentence of Wikipedia’s changes (sections.py)', 'li'))
        else:
            out.append(self.T('data-source', 'naturalearth', make.MAP_LINE, 'fixed: the same line on every page whose map is the books’ alone (make.py)', 'li'))
        for stands, note in self.not_found():        # each on a line of its own: two “i” in one running line can come to stand one under the other
            out.append('<li class="nf">%s %s</li>' % (self.L(NOT_SHOWN if stands else NOT_FOUND), note))
        out.append(self.L((LICENCE_NOTE if works else LICENCE_NOTE_NO_BOOK)[self.cc_blocks > 0], 'li'))
        out.append(self.T('data-source', 'site', SITE_LINE, 'fixed: the same line on every page (sections.py)', 'li'))
        out.append('</ul></section>')
        return ''.join(out)

    def links_html(self):
        """The links out, as the live page has them today: the same names, the same addresses, links only."""
        entry = LINKS['birds'].get(self.name)
        if not entry:
            return ''
        links = []
        if entry.get('e'):
            links.append(('eBird', 'https://ebird.org/species/' + entry['e']))
        if entry.get('a'):
            links.append(('All About Birds', 'https://www.allaboutbirds.org/guide/' + entry['a']))
        if entry.get('w'):
            links.append(('Wikipedia', 'https://en.wikipedia.org/wiki/' + entry['w'].replace(' ', '_')))
        return '<nav class="sx-links" aria-label="%s">%s <span class="links">%s</span></nav>' % (
            E(self._label('Learn more about this bird')), self.L('Learn more about this bird', 'span', 'title'),
            ' '.join('<a href="%s" target="_blank" rel="noopener noreferrer" data-label>%s</a>' % (E(h), E(self._label(t))) for t, h in links))

    # ---- a part that is not written ----
    def stands_with(self, parts):
        """A part may say that it stands as one with another part of the one order, which the page then does not have
        by itself: "with": ["habitat"] on the Range that is titled “Where it lives”. Such a part shows no line (the
        line's words would not be true of it: what there is of it stands under the title of the two), and the part that
        carries it bears the mark data-with. The title of the two is the page's own, read against the statements under
        it like every title. Gives {the part named: the part it stands with}."""
        keys, out = [p['part'] for p in parts], {}
        for p in parts:
            named = p.get('with', [])
            if not named:
                continue
            if not isinstance(named, list) or any(k not in ORDER[1:] or k in ALWAYS for k in named):
                raise SystemExit('%s: the part “%s” says it stands as one with %s; “with” is a list of parts of the one order that a page may be without (%s)'
                                 % (self.name, p['part'], named, ', '.join(k for k in ORDER[1:] if k not in ALWAYS)))
            if not p.get('title') or p['title'] == PARTS[p['part']][0]:
                raise SystemExit('%s: the part “%s” stands as one with %s, and has no title of its own that says so (“Where it lives”, “Habitat and food”)'
                                 % (self.name, p['part'], ' and '.join(named)))
            for k in named:
                if k in keys or k in out:
                    raise SystemExit('%s: the part “%s” says it stands as one with “%s”, which %s' % (
                        self.name, p['part'], k, 'the page has as a part of its own' if k in keys else 'the part “%s” says too' % out[k]))
                out[k] = p['part']
        return out

    def unwritten_html(self, key, takes_the_row, then_the_row):
        """A part that is not written: its heading and the one fixed line, and nothing else. No statement, no “i”, no
        link: the section's marks tell the site's frame where its link to the form goes (PROPOSE)."""
        self.section, self.part = PARTS[key][0], key
        cls = 'part sx-part sx-%s sx-unwritten%s%s' % (key, ' sx-wide' if takes_the_row else '', ' sx-row-after' if then_the_row else '')
        return '<section class="%s" id="%s" data-unwritten="%s" data-propose="%s">%s<p class="sx-unwritten-line">%s</p></section>' % (
            cls, key, key, E(PROPOSE['form']), self.L(PARTS[key][0], 'h2'), self.L(UNWRITTEN))

    def least_gate(self, keys):
        """The least a page must have (LEAST), held when the parts are made; and the two parts that stand on every page."""
        # a line made of a row of a data set (kind ds) is written by nobody and does not count: a page is not made of such lines alone
        pinned = [k for k in keys if any(f.get('part') == k and f['kind'] not in ('none', 'ds') and any(not r.startswith('card:') for r in f['refs']) for f in self.facts)]
        if 'lead' not in pinned or len(pinned) < 2:
            has = ('The lead holds none' if 'lead' not in pinned else 'No part but the lead holds one') if keys != ['lead'] else 'The page has the lead alone'
            raise SystemExit('%s: %s' % (self.name, LEAST % has))
        for k in ALWAYS:
            if k not in keys:
                raise SystemExit('%s: the page has no part “%s”. It stands on every page: %s' % (self.name, PARTS[k][0], {
                    'range': 'where no sentence names a land the map has, the Range is one note in the map’s place (not_found: "what": "%s")' % NOT_FOUND_MAP,
                    'conservation': 'where Wikidata gives no status with a reference, its one tile says so ("no_status")'}[k]))

    def others_gate(self):
        """A figure of Wikipedia's may stand in the box of another statement, as what another source says of the same thing
        (the spec's "others"). A second reader is given it under the name that statement is shown under (read_as): the name
        over a figure of a tile, the name of a row of a ruler. A statement that is shown under no name (a plain line) gives
        it none, and no reader could be told what the figure is a figure of: such a page is not made."""
        for f in self.facts:
            if f['kind'] == 'fig' and f.get('other_of') and not self.fact(f['other_of']).get('label'):
                raise SystemExit('%s: %s is a figure of Wikipedia’s in the box of %s, which the page shows under no name (it is no figure of a tile and no row of a ruler): '
                                 'a second reader is given a figure with what the page says it is, and here the page does not say it. Show the figure in a tile of its '
                                 'own, under its name, or take it out of “others”' % (self.name, f['id'], f['other_of']))

    # ---- the page ----
    def html(self):
        d = self.data
        parts = self.spec['parts']
        keys = [p['part'] for p in parts]
        if keys[0] != 'lead' or keys != [k for k in ORDER if k in keys] or len(set(keys)) != len(keys):
            raise SystemExit('%s: the parts must begin with the lead and keep the order %s; they are %s' % (self.name, ', '.join(ORDER), ', '.join(keys)))
        for p in parts:                            # short parts: one to four tiles (the map is one, or the note that stands in its place; the card's line stands beside them), one to three fun facts
            n = len(p['facts']) if p['part'] == 'fun' else len([t for t in p.get('tiles', []) if 'card' not in t]) + (1 if p['part'] == 'range' else 0)
            if n == 0:                             # a part that holds nothing but what the card prints is no part: it is left out, and the page says in its place that it is not written
                raise SystemExit('%s: the part “%s” has no tile but the card’s line: a part stands on one statement with a source or more; leave the part out, '
                                 'and the page says in its place that it is not written' % (self.name, p['part']))
            if not (1 <= n <= (3 if p['part'] == 'fun' else 4)):
                raise SystemExit('%s: the part “%s” has %d tiles; a part has one to four (fun facts: one to three)' % (self.name, p['part'], n))
        stands_with = self.stands_with(parts)        # a part that stands as one with another, under that part's own title: it shows no line
        unwritten = [k for k in ORDER if k not in keys and k not in stands_with and k not in ALWAYS]
        # at a desk's width the parts stand two in a row, in their order; a part of WIDE takes a row, and so does
        # one that would stand alone in its row (the next is wide, or it is the last)
        wide, left = {}, True
        for k, key in enumerate(keys):
            if k == 0 or key in WIDE:
                wide[key], left = True, True
            elif left and (k + 1 == len(keys) or keys[k + 1] in WIDE):
                wide[key] = True
            else:
                wide[key], left = False, not left
        self.wide = wide
        places = unwritten_places(keys, wide, unwritten)
        body, of = [], {p['part']: p for p in parts}
        for key in ORDER:
            if key in of:
                body.append(self.part_html(of[key], key == keys[0], wide[key]))
            elif key in places:
                body.append(self.unwritten_html(key, *places[key]))
        self.unwritten = unwritten
        self.least_gate(keys)
        self.status_gate()
        self.count_gate()
        self.others_gate()
        sources = self.part_sources()
        self.tie_gate()
        self.dataset_gate()
        self.section, self.part = 'The bird', 'top'
        srcs = ['Wikipedia', 'Wikidata'] + ['%s, %s' % (make.WORKS[w]['cite'], make.WORKS[w]['year']) for w in self.spec['works']]
        if any(f['kind'] == 'ds' for f in self.facts):
            srcs.append(dataset()['rule'].SOURCES_LINK)
        top = [self.L('The bird', 'p', 'kicker'),
               '<p class="from">%s %s</p>' % (self.L('Facts from:'), ' · '.join(
                   self.T('data-source', 'from', x, 'list: the sources this page rests on (the spec, tools/works.json)') for x in srcs))]
        jump = '<nav class="sx-jump" aria-label="%s">%s</nav>' % (E(self._label('On this page')), ''.join(
            '<a href="#%s" data-label>%s</a>' % (p['part'], E(self._label(p.get('title') or PARTS[p['part']][0]))) for p in parts))
        with open(os.path.join(HERE, 'page.css'), encoding='utf-8') as fh:
            css = fh.read()
        if self.fits:
            with open(os.path.join(HERE, make.SHEET_FIT), encoding='utf-8') as fh:
                css += fh.read()
        if self.lines:
            with open(os.path.join(HERE, make.SHEET_LINES), encoding='utf-8') as fh:
                css += fh.read()
        with open(os.path.join(HERE, 'sections.css'), encoding='utf-8') as fh:
            css += fh.read()
        if unwritten:                                # only a page that shows the line carries its look
            with open(os.path.join(HERE, SHEET_UNWRITTEN), encoding='utf-8') as fh:
                css += fh.read()
        css += title_rule(d['common'])               # only a page whose title has a long word carries it
        standin = '<p class="standin">%s %s</p>' % (
            self.L('In the game', 'b'),
            self.L('The card, its numbers, its power, its bonus cards and the rulings stand here, as on the live page.'))
        doc = ['<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">',
               '<meta name="viewport" content="width=device-width, initial-scale=1">',
               '<meta name="color-scheme" content="light dark">',
               '<title>%s: the bird side in sections (mock-up)</title>' % E(d['common']),
               '<style>%s</style>' % FONTS_PLACE, '<style>%s</style>' % css, '</head>', '<body>',
               '<header class="bar sx-bar"><span class="close" aria-hidden="true" data-label>%s</span></header>' % E(self._label('×')),
               '<article class="sheet">',
               '<div class="head">%s%s</div>' % (
                   self.T('data-card', 'common', d['common'], 'data: the bird’s name on its card', 'h1'),
                   self.T('data-card', 'scientific', d['scientific'], 'data: the bird’s scientific name on its card', 'div', 'scientific')),
               standin,
               '<main class="bird sx" id="the-bird" data-top="bird">', ''.join(top), jump,
               body[0], '<div class="sx-grid">%s</div>' % ''.join(body[1:]), self.links_html(), sources, '</main>',
               '</article>', ''.join(self.pops), '</body>', '</html>']
        page = '\n'.join(doc) + '\n'
        self.more_letters = self.letters(page_text(page))
        return page.replace(FONTS_PLACE, self.fonts_css(), 1)


# ---- the record ----
COLUMNS = make.COLUMNS + ['part', 'source_kind', 'source_revision', 'licence', 'sentence_sha256', 'sentence_words', 'longest_shared_run', 'shared_run_words',
                          'share_in_runs', 'share_in_order', 'close_to_wikipedia', 'shown_as', 'second_reader']
# For a line that rests on Wikipedia the record keeps the place of the sentence (“entry”: wp:<section>/p<n>/s<n>, in the
# revision “source_revision” of the pinned file “text_layer_file”) and the SHA-256 of the sentence as the reader tool
# cuts it (“sentence_sha256”, with its number of words), not the sentence: the test reads the sentence anew from the
# pinned file and holds its hash (ruled 5 Dec 2026, S9). “passage” stays empty for such a line.
SENTENCE_NOT_KEPT = ''


def sentence_sha256(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def read_as(bird, fact):
    """What a second reader is given for a statement: a plain sentence as it stands; a figure with what the page says it is
    (its own name, or for a figure in the box of another statement the name of that statement: others_gate).
    None for a statement that needs no reader (exact words, a value of Wikidata's, the card's)."""
    if fact.get('first_layout'):
        return None
    if fact['kind'] == 'say':
        return fact['shown']
    if fact['kind'] == 'fig' and fact.get('label'):
        return '%s: %s' % (fact['label'], fact['shown'])
    if fact['kind'] == 'fig' and fact.get('other_of') and bird.fact(fact['other_of']).get('label'):
        # a figure of Wikipedia's that stands in the box of another statement, as what another source says of the same thing ("others"):
        # an item of its own, with its own id and its own sentence, read under the name that statement is shown under
        return '%s: %s' % (bird.fact(fact['other_of'])['label'], fact['shown'])
    if fact['kind'] == 'none':
        return '%s %s Read for it: %s' % (NOT_SHOWN if fact.get('stands') else NOT_FOUND, fact['shown'], fact['looked'])
    return None


def grounds_of(bird, fact):
    out = [bird.ground(r) for r in fact['refs']]
    if fact['kind'] == 'none' and fact.get('in_the_item'):     # a status not found (B5): read against the pinned item's own statements of a status
        sts = bird.wds['statements'].get('P141', [])
        # where every statement is of the rank “deprecated” (the note says so), the reader is given the rank with each: without it a statement with a source reads as a status
        rank = (' ' + RANK_DEPRECATED) if sts and all(st['rank'] == 'deprecated' for st in sts) else ''
        out.append('Wikidata’s item of the bird (%s), revision %s, its statements “IUCN conservation status” (P141): %s' % (
            bird.wds['item'], bird.wds['revision'], ' '.join(bird.wd_line(st) + ' ' + bird.wd_ref_line(st) + rank for st in sts) or 'none.'))
    elif fact['kind'] == 'none':                     # read against the whole pinned article, lists, tables, captions and box included: the reading is held to that text
        out.append('The pinned article, whole: its sentences, and what stands in its lists, tables, captions and box (given after the items). SHA-256 of that text: %s'
                   % hashlib.sha256(bird.whole_article()[1].encode('utf-8')).hexdigest())
        if fact.get('what') == NOT_FOUND_MAP:        # “no land that the map can fill”: its reader is given the names the map's set has
            out.append('The areas that the map can fill, by the names of the map’s set: %s.' % '; '.join(map_names()))
    if fact.get('of_the_map'):                       # a line that speaks of the map: its reader is given the legend and the map in words too
        out.append(bird.legend_in_words())
        out.append('The map, in the words its rule makes of it: ' + map_rule.text_alternative(bird.bm))
    return out


def told_of(bird, item, line, grounds):
    """What the second reader of a place of the map, or of a line that speaks of the map, is told beside the line and its
    grounds (tools/map_ruled.py: told): the entries of the list of ruled words whose words stand there, the rows of the
    ruling that have no fixed words (a land the book calls rare; a visitor of a season), every ruling on the map that is
    given to such a reader, word for word, for a line what each filled area holds, and of a filled area that is one part of
    a land (a main part) which other parts the land has. item: a place (of bird.map_reads), a statement or a note. [] for an item that is neither. It is no part of what a reading is held to (reading_key):
    the line and its grounds are, and a ruling that comes later unreads no line."""
    if item.get('place_words') is not None:
        return map_ruled.told(MAP_RULED_LIST, map_rule.areas(), 'place', [item['place_words']], item.get('place_areas', []))
    texts = [line] + list(grounds)
    if item.get('kind') == 'none' and item.get('what') == NOT_FOUND_MAP:     # “no land that the map can fill”: the words of every source of the bird
        texts += [bird.whole_article()[1]] + [make.words(e) for e in list(bird.data['headings']) + list(bird.data['items'])]
    elif not item.get('of_the_map'):
        return []
    return map_ruled.told(MAP_RULED_LIST, map_rule.areas(), 'line', texts, [f['area'] for f in bird.bm['fills']] if bird.bm else [])


def key_sha256(line, grounds):
    return hashlib.sha256(reading_key(line, grounds).encode('utf-8')).hexdigest()


def find_reading(bird, line, grounds):
    return READ.get((bird.name, key_sha256(line, grounds)))   # the last reading of these very words


def reading_of(bird, fact):
    """The second reader's verdict on a statement as it stands today with the words it rests on."""
    line = read_as(bird, fact)
    return find_reading(bird, line, grounds_of(bird, fact)) if line else None


def label_grounds(bird, said):
    """What a second reader is given for a title or a name: what it is, and every statement it stands over with its grounds."""
    out = ['This is %s. It stands over, or beside, what follows.' % said['what']]
    for fid in said['of']:
        f = bird.fact(fid)
        out.append('On the page: %s' % f['shown'])
        out += grounds_of(bird, f)
    return out


def note_grounds(bird, note):
    out = []
    for fid in note['of']:
        f = bird.fact(fid)
        out.append('On the page: %s%s' % ((f['label'] + ': ') if f.get('label') else '', f['shown']))
        out += grounds_of(bird, f)
    return out + note.get('icons', [])


def facts_rows(bird):
    rows = []
    for f in bird.facts:
        m = bird.measures.get(f['id'], {})
        base = {'bird': bird.name, 'page': 'sections/%s.html' % bird.slug, 'section': f['section'], 'part': f.get('part', ''), 'fact': f['id'], 'kind': f['kind'],
                'shown': f['shown'], 'longest_shared_run': m.get('run', ''), 'shared_run_words': m.get('run_words', ''), 'share_in_runs': m.get('share', ''),
                'share_in_order': m.get('in_order', ''),
                'close_to_wikipedia': ('yes' if m.get('close') else 'no') if m else '',
                'shown_as': 'Wikipedia’s own words, in a block marked CC BY-SA 4.0' if f['kind'] == 'wpq' else
                            ('another source’s figure, in the box of %s' % f['other_of']) if f.get('other_of') else ''}
        if read_as(bird, f):
            r = reading_of(bird, f)
            base['second_reader'] = ('%s (round %s)' % (r['verdict'], r['round'])) if r else 'NOT YET READ'
        elif f.get('first_layout') and f['kind'] == 'say':
            base['second_reader'] = 'read in the first layout (the map and its lines are that layout’s, unchanged)'
        if f['kind'] == 'none':
            rows.append(dict(base, passage='', source_kind='none', note=('the article has it and the page does not show it; read for it: ' if f.get('stands')
                                                                         else 'nothing was found; read for it: ') + f['looked']))
            continue
        for n, ref in enumerate(f['refs'], 1):
            e = bird.entry(ref)
            row = dict(base, passage_no='%d of %d' % (n, len(f['refs'])), entry=ref)
            if e['kind'] == 'wikipedia':
                row.update(passage=SENTENCE_NOT_KEPT, sentence_sha256=sentence_sha256(e['text']), sentence_words=len(overlap.words(e['text'])),
                           book='Wikipedia, “%s”%s, paragraph %d, sentence %d' % (bird.wp['title'], (', section “%s”' % e['heading']) if e['heading'] else ', the opening', e['paragraph'], e['sentence']),
                           text_layer_file=bird.wp_file, text_layer_sha256=SOURCES[bird.wp_file]['sha256'], scan=bird.wp['permalink'],
                           source_kind='wikipedia', source_revision=bird.wp['revision'], licence='CC BY-SA 4.0',
                           proved='the sentence is read in the pinned copy by tools/wikipedia_read.py (fetched %s); the record keeps its place and its SHA-256, not its words' % SOURCES[bird.wp_file]['fetched'],
                           note={'say': 'a short plain sentence in this site’s own words; to be judged against the sentence: does it say anything the sentence does not?',
                                 'fig': 'the figure stands in the sentence as “%s”' % f.get('stands', ''),
                                 'wpw': 'the shown words stand in the sentence exactly' + ('; the place they name is %s on the map for them (S1)' % ('left unfilled' if any(w['word']['id'] == f['id'] and w['kind'] == MAP_KIND_NOT_HERE for w in bird.map_wiki) else 'filled') if f.get('part') == 'range' else ''),
                                 'wpq': 'the shown words stand in the sentence exactly; shown as Wikipedia’s own, marked CC BY-SA 4.0 with a link to the revision'}.get(f['kind'], ''))
            elif e['kind'] == 'wikidata':
                st = e['st']
                wd, wd_files = bird.wd_of(ref[3:])       # the item the statement is read in: for a tied bird's status, the item its row names for it
                row.update(passage=bird.wd_line(st) + ' ' + bird.wd_ref_line(st), book='Wikidata, item %s' % wd['item'],
                           text_layer_file=' '.join(wd_files), text_layer_sha256=' '.join(SOURCES[x]['sha256'] for x in wd_files),
                           scan=wd['permalink'], source_kind='wikidata', source_revision=str(wd['revision']), licence='CC0 1.0',
                           proved='the statement %s is read in the pinned entity data by tools/wikidata_entity.py (fetched %s)' % (st['statement'], SOURCES[wd_files[0]]['fetched']),
                           note='Wikidata’s value in Wikidata’s words; what it cites was not read')
            elif e['kind'] == 'card':
                row.update(passage='The card prints: %s: %s.' % (e['key'], e['value']), book='The game card, from ' + bird.data['card']['from'],
                           source_kind='card', note='what the card prints, named as the card’s')
            elif e['kind'] == 'dataset':
                # the line of the record that dataset/anage_record.py makes for this cell of the fact: its source columns, as its own check holds them
                d = dataset()
                kept = next(x for x in d['record'].rows_of(e['made'], e['row'], d['pin'], base['page'], d['read']) if x['entry'] == ref)
                row.update({c: kept[c] for c in ('passage', 'book', 'text_layer_file', 'text_layer_sha256', 'scan', 'proved', 'note', 'source_kind', 'source_revision',
                                                 'licence', 'second_reader')})
            else:
                vol = make.BOOKS[e['volume']]
                pics = sorted({vol['scans'][str(p['leaf'])] for p in e['parts'] if str(p['leaf']) in vol.get('scans', {})})
                checks = e.get('checks', {})
                if not checks.get('words_second_reading', '').startswith(READ_TWICE):
                    raise SystemExit('%s: %s rests on the passage “%s” of its book, and the data file does not say that the passage was read a second time against the '
                                     'picture of its page (it says: %s). Cut it out and have it read (tools/second.py, tools/second_merge.py), then make the data file '
                                     'again (tools/build_data.py)' % (bird.name, f['id'], e['id'], checks.get('words_second_reading') or 'nothing'))
                if OPEN_ANSWER in checks['words_second_reading']:
                    left = [k + 1 for k, p in enumerate(e['parts']) for a in checks.get('second_reading_found', [])
                            if OPEN_ANSWER in (a.get('then') or '') and p['text'] in (a.get('words'), (a.get('read_again') or {}).get('words'))]
                    which = ' and '.join('part %d (“%s-%d” in the list of answers)' % (k, e['id'], k) for k in sorted(set(left))) or 'a part'
                    raise SystemExit('%s: %s rests on the passage “%s” of its book, and a difference that the second reading found in %s has not been looked at '
                                     '(the data file says: %s). Look at the place on the picture of the page; then mend the passage and have it read again, or '
                                     'write what was seen in the place of “%s” in that answer (tools/in/second-reading/%s.json), and make the data file again '
                                     '(tools/build_data.py)' % (bird.name, f['id'], e['id'], which, checks['words_second_reading'], OPEN_ANSWER, bird.name))
                note = {'say': 'a short plain sentence; to be judged against the passage: does it say anything the passage does not?',
                        'quote': 'the shown words stand in the passage exactly', 'word': 'the shown words stand in the passage exactly'}.get(f['kind'], '')
                if f['kind'] == 'number':
                    c = e.get('conversion')
                    note = ('the book’s figure %s %s; %s; shown as %s' % (e['value'], e['unit'], c['how'], f['shown'])) if c else 'the book’s figure %s %s' % (e['value'], e['unit'])
                row.update(passage=make.words(e), differences=make.differences(e), book=make.cite_long(e['volume']).rstrip('.'),
                           printed_page=','.join(make.pages_of_parts(e['parts'])) if bird.spec.get('cite_every_page') else str(e.get('page', '')),
                           leaf=','.join(str(p['leaf']) for p in e['parts']), text_layer_file=vol['text_file'], text_layer_sha256=make.sha_of(vol['text_file']),
                           page_picture=' '.join(pics), page_picture_sha256=' '.join(make.sha_of(p) for p in pics), scan=e.get('scan', ''),
                           whose='; '.join(x for x in [e.get('by') and 'words of ' + e['by'], e.get('of'), make.signer_of(e) and 'the account signed by ' + make.signer_of(e)] if x),
                           proved=checks.get('words_script', ''), read_on_the_picture=checks.get('words_scan', ''), second_reading=checks.get('words_second_reading', ''),
                           source_kind='book', licence='public domain', note=note)
            rows.append(row)
    return rows


def out_dir():
    """Where the pages in sections and their record are written: the folder SECTIONS_OUT_DIR names, else the one above the build."""
    return os.path.abspath(os.environ['SECTIONS_OUT_DIR']) if os.environ.get('SECTIONS_OUT_DIR') else os.path.dirname(WS)


def build(names=None):
    """Every page in sections, built in memory: [(bird, page)]."""
    names = names or sorted(f[:-5] for f in os.listdir(SPECS) if f.endswith('.json'))
    if os.environ.get('SECTIONS_ONLY'):              # while pages are being written: only the birds named (scientific names, with commas between)
        names = [n for n in names if n in os.environ['SECTIONS_ONLY'].split(',')]
    names = [n for n in make.FIRST if n in names] + [n for n in names if n not in make.FIRST]
    out = []
    for name in names:
        b = SBird(name)
        out.append((b, b.html()))
    return out


def count_words(text):
    return len(re.findall(r"[A-Za-zÀ-ÿāēīōū0-9][A-Za-zÀ-ÿāēīōū0-9’',.–/%°-]*", text))


def measures_of(bird, page):
    """Words of each part and of the page: the statements and the page's own labels a reader meets on the page's face
    (the boxes behind an “i” and the sources are counted apart)."""
    face, boxes = page.split('<div popover', 1)[0], page.count('<div popover')
    per = {}
    for m in re.finditer(r'<section class="part[^"]*" id="([a-z]+)"[^>]*>(.*?)</section>', face, re.S):
        text = re.sub(r'<svg.*?</svg>', ' ', m.group(2), flags=re.S)
        text = re.sub(r'<button[^>]*class="i".*?</button>', ' ', text, flags=re.S)
        text = html.unescape(re.sub(r'<[^>]+>', ' ', text))
        per[m.group(1)] = count_words(text)
    kinds = {}
    for f in bird.facts:
        kinds[f['kind']] = kinds.get(f['kind'], 0) + 1
    by_source = {}
    for f in bird.facts:
        for src in sorted({'wikipedia' if r.startswith('wp:') else 'wikidata' if r.startswith('wd:') else 'card' if r.startswith('card:') else 'dataset' if r.startswith('ds:')
                           else 'book' for r in f['refs']} or {'none'}):
            by_source[src] = by_source.get(src, 0) + 1
    return {'page': 'sections/%s.html' % bird.slug, 'bytes': len(page.encode('utf-8')), 'statements': len(bird.facts), 'by_kind': kinds,
            'statements_by_source': by_source, 'boxes': boxes, 'cc_by_sa_blocks': bird.cc_blocks, 'wikipedias_words': wikipedias_words(bird),
            'parts': [p['part'] for p in bird.spec['parts']], 'words_per_part': per, 'words_on_the_face': sum(v for k, v in per.items() if k != 'sources'),
            'words_in_sources': per.get('sources', 0), 'frame': bird.frame['id'] if bird.frame else None, 'not_found': [n['what'] for n in bird.spec.get('not_found', [])]}


def wikipedias_words(bird):
    """What a page shows of Wikipedia's own words, counted in words: the marked block, the words under food pictures, and
    how each figure is written in its sentence; beside the article's sentences and words, and the sentences the page cites."""
    count = lambda kind, key: sum(len(overlap.words(f[key])) for f in bird.facts if f['kind'] == kind and any(r.startswith('wp:') for r in f['refs']))
    block, quoted, figures = count('wpq', 'shown'), count('wpw', 'shown'), count('fig', 'stands')
    on_the_map = sum(len(overlap.words(f['shown'])) for f in bird.facts if f['kind'] == 'wpw' and f.get('part') == 'range')
    food = quoted - on_the_map
    of = sum(len(overlap.words(s)) for s in bird.wp_sentences.values())
    return {'in_the_marked_block': block, 'under_food_pictures': food, 'in_the_maps_legend': on_the_map, 'how_figures_are_written': figures, 'in_all': block + food + on_the_map + figures,
            'the_article': {'sentences': len(bird.wp_sentences), 'words': of}, 'share_of_the_article': round((block + food + on_the_map + figures) / of, 3),
            'sentences_cited': len({r for f in bird.facts for r in f['refs'] if r.startswith('wp:')})}


def write_tsv(path, columns, rows):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, columns, delimiter='\t', lineterminator='\n', quoting=csv.QUOTE_NONE, escapechar='\\', quotechar=None)
        w.writeheader()
        for r in rows:
            w.writerow({c: str(r.get(c, '')).replace('\t', ' ').replace('\n', ' ') for c in columns})


def main_only(names):
    """One page or a few, while they are written: the page and its record into SECTIONS_OUT_DIR, nothing into the build's own lists."""
    out = out_dir()
    os.makedirs(os.path.join(out, 'sections'), exist_ok=True)
    approved = set(open(os.path.join(HERE, 'sections', 'labels-approved.txt'), encoding='utf-8').read().split('\n'))
    for b, page in build(names):
        approved |= dataset_labels()
        with open(os.path.join(out, 'sections', b.slug + '.html'), 'w', encoding='utf-8') as f:
            f.write(page)
        write_tsv(os.path.join(out, 'FACTS-%s.tsv' % b.slug), COLUMNS, facts_rows(b))
        m = measures_of(b, page)
        with open(os.path.join(out, 'measures-%s.json' % b.slug), 'w', encoding='utf-8') as f:
            json.dump(m, f, indent=1, ensure_ascii=False)
            f.write('\n')
        with open(os.path.join(out, 'labels-new-%s.txt' % b.slug), 'w', encoding='utf-8') as f:
            f.write('\n'.join(sorted(b.labels - approved)) + '\n')
        with open(os.path.join(out, 'icons-wanted-%s.json' % b.slug), 'w', encoding='utf-8') as f:
            json.dump(b.icons_wanted, f, indent=1, ensure_ascii=False)
            f.write('\n')
        print('%-26s %7d bytes, %3d statements %s, words on the face %d, blocks under CC BY-SA %d; frame %s'
              % (b.slug + '.html', m['bytes'], m['statements'], m['statements_by_source'], m['words_on_the_face'], m['cc_by_sa_blocks'], m['frame'] or 'no map'))
        w = m['wikipedias_words']
        if w['in_all'] > 80 or w['in_all'] > 0.05 * w['the_article']['words']:      # the checker holds this; a writer hears it here
            print('  TOO MANY of Wikipedia’s own words: %d, the most this page may show is %d (80, and 5%% of the article’s %d)'
                  % (w['in_all'], min(80, int(0.05 * w['the_article']['words'])), w['the_article']['words']))
        print('  Wikipedia’s own words on the page: %d (%.1f%% of the article’s %d; at most 80 and 5%%); new labels %d; pictures not yet read %d'
              % (w['in_all'], 100 * w['share_of_the_article'], w['the_article']['words'], len(b.labels - approved), len(b.icons_wanted)))


def main():
    if '--only' in sys.argv:
        return main_only(sys.argv[sys.argv.index('--only') + 1:])
    out = out_dir()
    os.makedirs(os.path.join(out, 'sections'), exist_ok=True)
    rows, texts, labels, measures = [], [], set(), {}
    for b, page in build():
        with open(os.path.join(out, 'sections', b.slug + '.html'), 'w', encoding='utf-8') as f:
            f.write(page)
        os.makedirs(os.path.join(out, 'sections', 'map'), exist_ok=True)
        if b.bm is not None:                       # a page whose Range has no map has no list for the map rule
            with open(os.path.join(out, 'sections', 'map', b.name + '.json'), 'w', encoding='utf-8') as f:
                json.dump(b.bm, f, indent=1, ensure_ascii=False)
                f.write('\n')
        rows += facts_rows(b)
        texts += [dict(t, page='sections/%s.html' % b.slug) for t in b.texts]
        labels |= b.labels
        measures[b.name] = measures_of(b, page)
        m = measures[b.name]
        print('%-26s %7d bytes, %3d statements %s, words on the face %d, blocks under CC BY-SA %d; frame %s'
              % (b.slug + '.html', m['bytes'], m['statements'], m['statements_by_source'], m['words_on_the_face'], m['cc_by_sa_blocks'], m['frame'] or 'no map'))
    write_tsv(os.path.join(out, 'FACTS.tsv'), COLUMNS, rows)
    write_tsv(os.path.join(out, 'PAGE-TEXTS.tsv'), make.TEXT_COLUMNS, texts)
    with open(os.path.join(out, 'sections', 'measures.json'), 'w', encoding='utf-8') as f:
        json.dump(measures, f, indent=1, ensure_ascii=False)
        f.write('\n')
    # the labels this run saw: a working list beside the specs, written again by every run. A run that may write nothing
    # into the build (tools/check_page.py: a writer's check of one page) names another place for it in SECTIONS_LABELS_SEEN
    with open(os.environ.get('SECTIONS_LABELS_SEEN') or os.path.join(HERE, 'sections', 'labels-seen.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(sorted(labels)) + '\n')
    print('FACTS.tsv: %d rows; PAGE-TEXTS.tsv: %d rows; labels: %d' % (len(rows), len(texts), len(labels)))


if __name__ == '__main__':
    main()
