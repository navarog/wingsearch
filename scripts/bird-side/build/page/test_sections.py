#!/usr/bin/env python3
"""test_sections.py: the checker of the pages in sections.

    python3 -I page/test_sections.py            all green, or every failure by name
    python3 -I page/red_run_sections.py <file>  the same checker on changed copies: each must be red

What it holds, for every page that sections.py makes (sections/<slug>.html beside the build, with FACTS.tsv and
PAGE-TEXTS.tsv):

  the page      it is, byte for byte, what the generator makes today, and so is the record;
                every text stands inside an element that says what it is; every statement has its line in
                FACTS.tsv and every line its statement; every other text has its line in PAGE-TEXTS.tsv;
                every label is one of the build's fixed words (the approved list) or is given by the page's spec
                (and then read and measured); every character of the page is held by a font the page carries, by
                the list of what each font file holds (test_sections_fonts.py holds that list against the files);
                the top bar is only the “×”; the fixed lines say what holds in the light and in the dark theme;
  the sources   every pinned file is the listed file (SHA-256, bytes); every line of the record that rests on
                Wikipedia names the place of a sentence of the pinned revision, and the sentence read anew there
                has the SHA-256 the record keeps; a figure stands in its sentence with its unit and its hedge; a
                value of Wikidata's stands in the pinned entity data with a reference; the status is Wikidata's
                with its year, and every sentence of the article that speaks of a status is shown beside it or
                named in the spec and read; a passage of a book is the passage of the proved data; what the card
                prints is in the data;
  the record    no file of the record holds a sentence of Wikipedia's: not FACTS.tsv, not PAGE-TEXTS.tsv, not the
                readings, not a spec's notes; a reading keeps the line and the SHA-256 of what was read, not the
                grounds; the five lines of what a status means are the lines a second reader read;
  the readings  every plain sentence, every figure with what the page says it is, every "not found" note, every
                note under a ruler, under food signs or under the map, every title or name a spec gives, every
                place of a map that rests on Wikipedia and every sentence about a status that is not shown has a
                second reader's verdict "true" on its present words and its present grounds;
  the words     no plain line is close to a sentence of the article, whatever it rests on, and no title or name
                is (tools/overlap.py: the measure and the threshold); words of Wikipedia's own stand in a block
                that carries the licence, a link to the revision and the mark in the record; no block is longer
                than one sentence; a box behind an "i" names the place of Wikipedia's sentence and links to it, and
                does not show the sentence: no sentence of the pinned revision stands whole on a page outside a
                marked block, no paragraph stands whole at all, no text of a box follows Wikipedia's words, and the
                words of Wikipedia's that a page does show (a block, a word under a food picture, a land's name in
                the map's legend, how a figure is written) are few, counted against the article;
  the map       it is drawn on the base that draws no border: no stroke but the coast's, the base inside the page
                is the base's bytes, the drawing is what the rule renders today; the book's fills are the first
                layout's; a place that rests on a sentence of Wikipedia's is marked in the legend, read by a second
                reader and drawn (in the page's own style rules), and "Not here" is a kind of its own; the box
                "About this map" begins with the sentence that the map draws no borders; a line under the map says
                what the map is filled from and where it differs from the lines under it;
  the family    the parts keep the one order, each has a heading and two to four tiles; nesting shows eggs, the
                clutch and the card's nest; conservation the status, its year, what it means and where it was read;
  the pictures  an icon stands under a food word (or beside a heading) only where a reader who saw the picture
                before the word said that it fits or is a fair stand-in; a stand-in is named in words under it;
  nothing from outside   no script, no file asked for, links only to the listed hosts; the Cornell Lab's sites
                stand only as links, with the live site's addresses.

SECTIONS_ONLY (names of birds, with commas) holds these for the pages named alone, against a build of the same birds.

A message of a failing test names the place of a sentence of Wikipedia's and at most its first four words: the output of
this checker is kept in the build (red/), and no file of the build but the pinned article holds such a sentence.

Standard library only. No request.
"""
import base64
import csv
import hashlib
import html
import json
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.dirname(HERE)
TOOLS = os.path.join(WS, 'tools')
sys.path.insert(0, HERE)
import sections  # noqa: E402  (first: it names the map tools the pages are drawn with)
import make  # noqa: E402
import test_facts as first  # noqa: E402  (the first layout's record test: its reader of a page, its checks of a book's figure)
sys.path.insert(0, TOOLS)
import overlap  # noqa: E402
import sections_readings  # noqa: E402
import wikidata_entity  # noqa: E402
import wikipedia_read  # noqa: E402
from proof import prove_file  # noqa: E402

OUT = sections.out_dir()
SRC = sections.SOURCES_DIR
map_rule = sections.map_rule
first.MARKS = tuple(first.MARKS) + ('data-licence',)          # the mark of a block of Wikipedia's own words
TEXT_MARKS = tuple(first.TEXT_MARKS) + ('data-licence',)
HOSTS = {'en.wikipedia.org', 'www.wikidata.org', 'creativecommons.org', 'archive.org', 'ebird.org', 'www.allaboutbirds.org'}
CORNELL = ('All About Birds', 'eBird', 'Birds of the World', 'Cornell', 'Macaulay', 'Merlin')
PATHS = [r'/home/', r'/local/', r'/tmp/', r'/Users/']       # paths of a machine: never on a page or in its record


def not_wanted():
    """The patterns no page may hold: paths of a machine, and the lines of the file NOT_ON_A_PAGE names (one pattern on a
    line; the list of words of the workshop is not kept in the build)."""
    words = os.environ.get('NOT_ON_A_PAGE')
    more = [line.strip() for line in slurp(words).split('\n') if line.strip() and not line.startswith('#')] if words else []
    return re.compile('|'.join(PATHS + more), re.I)


MOST_WORDS_OF_WIKIPEDIAS = 40                                   # a block of Wikipedia's own words: one sentence or less, and no longer than this
# What a page may show of Wikipedia's own words in all (a block, the words under food pictures, how each figure is written in its
# sentence): this many words at most, and at most this part of the words of the article's running text.
MOST_WORDS_OF_WIKIPEDIAS_ON_A_PAGE = 80
MOST_OF_AN_ARTICLE = 0.05
A_SENTENCE_FROM = 5                                             # a sentence of this many words or more is looked for whole on the page

_built = None


def built():
    global _built
    if _built is None:
        _built = sections.build()
    return _built


def slurp(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def rows(name):
    with open(os.path.join(OUT, name), encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))


def page_path(b):
    return os.path.join(OUT, 'sections', b.slug + '.html')


def pages():
    """(bird, the page as it lies on the disk): what a test of the page reads. That the page on the disk is the
    generator's is a test of its own."""
    return [(b, slurp(page_path(b))) for b, _ in built()]


def tsv_bytes(columns, rows_):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 't.tsv')
        sections.write_tsv(p, columns, rows_)
        with open(p, 'rb') as f:
            return f.read()


def plain(markup):
    """The words of a piece of HTML, as a reader of the bytes finds them without the reader tool: notes of
    references and what is hidden taken out, tags dropped, entities read, spaces made one."""
    t = re.sub(r'<(sup|style|script)\b.*?</\1>', '', markup, flags=re.S)
    t = re.sub(r'<[^>]+>', '', t)
    return first.norm(html.unescape(t))


def article(b):
    """The pinned revision of the bird's article, read anew from the bytes."""
    return wikipedia_read.read(os.path.join(SRC, b.wp_file))


def run_of_words(text):
    """The words of a text in a row, with a space before and after each, so that a row of words can be looked for in it."""
    return ' ' + ' '.join(overlap.words(text)) + ' '


def words_in_rows_of_wikipedias(text, sentences, row=overlap.RUN_LIMIT):
    """How many words of a text stand in a row of `row` words or more that a sentence of Wikipedia's has too, and those rows."""
    rows_of = set()
    for s in sentences:
        w = overlap.words(s)
        rows_of.update(tuple(w[i:i + row]) for i in range(len(w) - row + 1))
    w = overlap.words(text)
    marked = [False] * len(w)
    for i in range(len(w) - row + 1):
        if tuple(w[i:i + row]) in rows_of:
            marked[i:i + row] = [True] * row
    found, at = [], None
    for i, m in enumerate(marked + [False]):
        if m and at is None:
            at = i
        elif not m and at is not None:
            found.append(' '.join(w[at:i]))
            at = None
    return sum(marked), found


def titles_and_names(b):
    """Every string a spec gives as a title, a name or a note: (the key it stands under, the string)."""
    found = []

    def walk(node):
        if isinstance(node, dict):
            for k, v in node.items():
                if k in ('title', 'kicker', 'whose', 'label', 'lead_in', 'note', 'tiles_note') and isinstance(v, str):
                    found.append((k, v))
                elif k == 'map_note':
                    found.append((k, v['text']))
                else:
                    walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
    walk(b.spec['parts'])
    return found


_all_sentences = None


def all_sentences():
    """Every sentence of %d words or more of every pinned article, as rows of words: {the first %d words: [(bird, place, words)]}.""" % (A_SENTENCE_FROM, A_SENTENCE_FROM)
    global _all_sentences
    if _all_sentences is None:
        _all_sentences = {}
        for b, _ in built():
            for sid, v in article(b)['sentences'].items():
                w = overlap.words(v['text'])
                if len(w) >= A_SENTENCE_FROM:
                    _all_sentences.setdefault(tuple(w[:A_SENTENCE_FROM]), []).append((b.slug, sid, w))
    return _all_sentences


def sentences_whole_in(text):
    """The sentences of the pinned articles that stand whole, word after word, in a text: [(bird, place, the sentence's words)]."""
    starts, w, found = all_sentences(), overlap.words(text), []
    for i in range(len(w) - A_SENTENCE_FROM + 1):
        for slug, sid, sw in starts.get(tuple(w[i:i + A_SENTENCE_FROM]), ()):
            if w[i:i + len(sw)] == sw:
                found.append((slug, sid, sw))
    return found


def record_files():
    """The files of the build and of the record that are handed over and are not a page and not a pinned source."""
    out = [os.path.join(OUT, 'FACTS.tsv'), os.path.join(OUT, 'PAGE-TEXTS.tsv'), os.path.join(OUT, 'sections', 'measures.json')]
    top = os.path.join(HERE, 'sections')
    for folder, _, names in os.walk(top):
        if os.path.relpath(folder, top).split(os.sep)[0] in ('second', 'fonts'):     # what a reader was given is a working file, not handed over; fonts are not text
            continue
        out += [os.path.join(folder, n) for n in sorted(names) if n.endswith(('.json', '.txt', '.tsv', '.md'))]
    return out


def boxes_of(page):
    """{id: the box} for every box of a page (the elements with the attribute popover), as the bytes have them."""
    out = {}
    for piece in page.split('<div popover ')[1:]:
        out[re.match(r'id="([^"]+)"', piece).group(1)] = '<div popover ' + piece.split('</body>')[0]
    return out


class Shown:
    """Collects what is wrong, each thing by name, and fails once with all of it."""

    def __init__(self, case):
        self.case, self.bad = case, []

    def __call__(self, ok, words):
        if not ok:
            self.bad.append(words)

    def done(self):
        if self.bad:
            self.case.fail('%d wrong:\n  ' % len(self.bad) + '\n  '.join(self.bad[:40]))


class ThePage(unittest.TestCase):
    def test_each_page_is_what_the_generator_makes_today(self):
        for b, page in built():
            on_disk = slurp(page_path(b))
            if on_disk != page:
                where = first.places_that_differ(on_disk, page, most=3)
                self.fail('%s differs from what the generator makes, first at character %d: the page has %r, the generator %r'
                          % (b.slug, where[0][0], where[0][1], where[0][2]))

    def test_the_record_is_what_the_generator_makes_today(self):
        facts, texts = [], []
        for b, _ in built():
            facts += sections.facts_rows(b)
            texts += [dict(t, page='sections/%s.html' % b.slug) for t in b.texts]
        for name, columns, rs in (('FACTS.tsv', sections.COLUMNS, facts), ('PAGE-TEXTS.tsv', make.TEXT_COLUMNS, texts)):
            with open(os.path.join(OUT, name), 'rb') as f:
                on_disk = f.read()
            made = tsv_bytes(columns, rs)
            if on_disk != made:
                a, m = on_disk.decode('utf-8').split('\n'), made.decode('utf-8').split('\n')
                n = next((k for k, (x, y) in enumerate(zip(a, m)) if x != y), min(len(a), len(m)))
                self.fail('%s differs from what the generator makes at line %d: the file has %r, the generator %r'
                          % (name, n + 1, (a[n] if n < len(a) else '')[:160], (m[n] if n < len(m) else '')[:160]))

    def test_every_text_stands_inside_an_element_that_says_what_it_is(self):
        for b, _ in built():
            p = first.Page(page_path(b))
            self.assertEqual(p.loose, [], '%s: text outside every mark' % b.slug)

    def test_every_statement_has_its_line_and_every_line_its_statement(self):
        record = rows('FACTS.tsv')
        for b, _ in built():
            p = first.Page(page_path(b))
            on_page = {(i, t) for i, t in p.of('data-fact')}
            in_record = {(r['fact'], first.norm(r['shown'])) for r in record if r['bird'] == b.name}
            self.assertEqual(sorted(on_page - in_record), [], '%s: on the page, not in FACTS.tsv' % b.slug)
            self.assertEqual(sorted(in_record - on_page), [], '%s: in FACTS.tsv, not on the page' % b.slug)

    def test_every_other_text_has_its_line(self):
        record = rows('PAGE-TEXTS.tsv')
        for b, _ in built():
            p = first.Page(page_path(b))
            on_page = {(m, v, t) for m, v, t in p.marked if m in TEXT_MARKS}
            on_page |= {('alt', fig, alt) for fig, alt in p.alts} | {('map-words', i[:-2], t) for i, t in p.svg_titles if i == 'map-%s-t' % b.slug}
            in_record = {(r['mark'], r['key'], first.norm(r['text'])) for r in record if r['page'] == 'sections/%s.html' % b.slug and r['mark'] != 'name'}
            self.assertEqual(sorted(on_page - in_record), [], '%s: on the page, not in PAGE-TEXTS.tsv' % b.slug)
            self.assertEqual(sorted(in_record - on_page), [], '%s: in PAGE-TEXTS.tsv, not on the page' % b.slug)

    def test_every_title_and_name_of_a_page_has_its_row(self):
        """A title or a name that a spec gives stands on the page under the same mark as the build's fixed words (data-label).
        It is no fixed word: it is not on the approved list. PAGE-TEXTS.tsv holds it (mark “name”), so that a record test
        built on FACTS.tsv, PAGE-TEXTS.tsv and the approved list has every text of the page. (The second reading, finding 7.)"""
        approved = set(slurp(os.path.join(HERE, 'sections', 'labels-approved.txt')).split('\n'))
        record = rows('PAGE-TEXTS.tsv')
        for b, _ in built():
            p = first.Page(page_path(b))
            on_page = {t for _, t in p.of('data-label')} | set(p.names)
            own = {t for t in on_page if t not in approved and not re.fullmatch(r'[\d.,]+', t) and not t.startswith('Where this is from: ')}
            in_record = {first.norm(r['text']) for r in record if r['page'] == 'sections/%s.html' % b.slug and r['mark'] == 'name'}
            self.assertEqual(sorted(own - in_record), [], '%s: a title or a name on the page that PAGE-TEXTS.tsv does not hold' % b.slug)
            self.assertEqual(sorted(t for t in in_record - on_page if not re.fullmatch(r'[\d.,]+', t)), [], '%s: a title or a name in PAGE-TEXTS.tsv that is not on the page' % b.slug)

    def test_the_top_bar_is_only_the_cross(self):
        """Ruled 5 Dec 2026: the top bar of a page is only an “×” on the right; the mock's button “All cards” is gone."""
        for b, page in pages():
            self.assertEqual(re.findall(r'<header\b.*?</header>', page, re.S), ['<header class="bar sx-bar"><span class="close" aria-hidden="true" data-label>×</span></header>'], b.slug)
            self.assertNotIn('All cards', page, b.slug)
        css = slurp(os.path.join(HERE, 'sections.css'))
        self.assertRegex(css, r'\.sx-bar\s*\{[^}]*justify-content:\s*flex-end', 'the “×” does not stand on the right')

    def test_the_fixed_lines_say_what_holds_in_both_themes(self):
        """The line under a ruler speaks of the fainter end of a bar, not of a paler one (in the dark theme the end is the
        darker); the line on the licences allows for a book's own words in quotation marks."""
        self.assertNotRegex(sections.RULER_TWO_ENDS, r'(?i)\b(pal|light|dark|bright)')
        self.assertIn('fainter', sections.RULER_TWO_ENDS)
        for with_block in (True, False):
            self.assertIn(sections.BOOKS_OWN_WORDS, sections.LICENCE_NOTE[with_block])
            self.assertNotIn('Every line of this page', sections.LICENCE_NOTE[with_block])
        for b, page in pages():
            self.assertIn(sections.BOOKS_OWN_WORDS, first.norm(plain(page)), b.slug)

    def test_every_label_is_approved(self):
        approved = set(slurp(os.path.join(HERE, 'sections', 'labels-approved.txt')).split('\n'))
        for b, _ in built():
            p = first.Page(page_path(b))
            on_page = {t for _, t in p.of('data-label')} | set(p.names)
            given = {first.norm(text) for _, text in titles_and_names(b)}      # a title or a name a spec gives is approved by its reading (TheReadings), not by the list
            self.assertEqual(sorted(t for t in on_page if t not in approved and t not in given and not re.fullmatch(r'[\d.,]+', t) and not t.startswith('Where this is from: ')), [],
                             '%s: labels that are neither the build’s fixed words (page/sections/labels-approved.txt) nor given by the spec and read' % b.slug)

    def test_every_character_is_held_by_a_font_the_page_carries(self):
        """Read in the page on the disk: its @font-face rules, the bytes of each font (which must be a listed file), and
        every character of its text. A character is drawn by the first family of the text's list (Jost, Open Sans
        Condensed, Signs) that holds it in every face a browser would ask (the upright and the italic; of two rules for
        one face, the later whose unicode-range has the character). A character that no family holds would be drawn by a
        font of the reader's device, or put together from parts: “ā” from an “a” and a loose macron, set beside it."""
        by_sha = {e['sha256']: (name, sections.span_set(e['holds'])) for name, e in sections.FONTS.items()}
        show = Shown(self)
        for b, page in pages():
            faces = []
            for rule in re.findall(r'@font-face\{([^}]*)\}', page):
                family = re.search(r"font-family:'?([^';]+)'?;", rule).group(1)
                style = re.search(r'font-style:(\w+)', rule).group(1)
                data = base64.b64decode(re.search(r'base64,([A-Za-z0-9+/=]+)\)', rule).group(1))
                digest = hashlib.sha256(data).hexdigest()
                show(digest in by_sha, '%s: a font inside the page (%s) is not a listed file' % (b.slug, family))
                rng = re.search(r'unicode-range:([^;}]+)', rule)
                faces.append({'family': family, 'style': style, 'range': sections.span_set(rng.group(1)) if rng else None, 'holds': by_sha.get(digest, ('', set()))[1]})
            show(len(faces) >= 8, '%s: %d fonts inside the page' % (b.slug, len(faces)))
            head = next((f['holds'] for f in faces if f['family'] == 'CardenioModernBold'), set())
            for ch in sorted(set(sections.page_text(page))):
                cp = ord(ch)
                if cp <= 0x20:
                    continue
                drawn = False
                for family in ('Jost', 'Open Sans Condensed', 'Signs'):
                    asked = {}
                    for f in faces:                    # of the rules of one face that could be asked, the later one
                        if f['family'] == family and (f['range'] is None or cp in f['range']):
                            asked[f['style']] = f
                    if family == 'Signs':              # three small files under one name: any of them
                        drawn = any(cp in f['holds'] for f in faces if f['family'] == family)
                    elif asked and all(cp in f['holds'] for f in asked.values()):
                        drawn = True
                    elif any(cp in f['holds'] for f in asked.values()):
                        break                          # held by one style of the family and not by the other
                    if drawn:
                        break
                show(drawn, '%s: the character “%s” (U+%04X) is held by no font inside the page' % (b.slug, ch, cp))
            for tag, inner in re.findall(r'<(h1|h2)\b[^>]*>(.*?)</\1>', page, re.S):          # a heading is set in the heading's font
                for ch in set(plain(re.sub(r'<span class="tie">.*?</span>', '', inner, flags=re.S))):
                    show(ord(ch) <= 0x20 or ord(ch) in head, '%s: the character “%s” (U+%04X) of a heading is not in the heading’s font' % (b.slug, ch, ord(ch)))
        show.done()

    def test_a_bar_is_as_wide_as_its_figure(self):
        for b, _ in built():
            p = first.Page(page_path(b))
            self.assertTrue(p.bars or not b.figs, '%s shows figures and no bar' % b.slug)
            for ref, end, style, part, _ in p.bars:
                vals = b.figs[ref][0]
                v = vals[-1] if part == 'upper' else vals[0]
                want = ('%.2f' % (100.0 * v / float(end))).rstrip('0').rstrip('.')
                self.assertIn('width:%s%%' % want, style, '%s: the bar of %s is not %s of %s wide' % (b.slug, ref, v, end))


class TheSources(unittest.TestCase):
    def test_the_pinned_files_are_the_listed_files(self):
        show = Shown(self)
        for rel, listed in sorted(sections.SOURCES.items()):
            path = os.path.join(SRC, rel)
            show(os.path.exists(path), '%s is not there' % rel)
            if os.path.exists(path):
                show(os.path.getsize(path) == listed['bytes'], '%s has %d bytes, the list says %d' % (rel, os.path.getsize(path), listed['bytes']))
                show(sha(path) == listed['sha256'], '%s is not the listed file: its SHA-256 is %s' % (rel, sha(path)))
        seen = {}
        for r in rows('FACTS.tsv'):                 # every file a line of the record names, with the SHA-256 the line gives
            for rel, want in zip(r['text_layer_file'].split(), r['text_layer_sha256'].split()):
                if rel not in seen:
                    seen[rel] = sha(os.path.join(SRC, rel))
                show(seen[rel] == want, '%s %s: %s is not the file the record names' % (r['bird'], r['fact'], rel))
        show.done()

    def test_the_data_behind_the_book_lines_is_proved(self):
        for b, _ in built():
            self.assertEqual(prove_file(os.path.join(WS, 'data', b.name + '.json')), [], '%s: the proof of the data refuses' % b.name)

    def test_every_line_on_wikipedia_stands_in_the_pinned_revision(self):
        show = Shown(self)
        for b, _ in built():
            path = os.path.join(SRC, b.wp_file)
            reading = wikipedia_read.read(path)                       # read anew, from the pinned bytes
            words = plain(slurp(path))
            for r in rows('FACTS.tsv'):
                if r['bird'] != b.name or r['source_kind'] != 'wikipedia':
                    continue
                who = '%s %s' % (b.slug, r['fact'])
                s = reading['sentences'].get(r['entry'][3:])
                show(s is not None, '%s: the pinned revision has no sentence %s' % (who, r['entry']))
                if s is None:
                    continue
                show(r['passage'] == '', '%s: the record holds words where a sentence of Wikipedia’s would stand; it keeps the place and the hash' % who)
                show(hashlib.sha256(s['text'].encode('utf-8')).hexdigest() == r['sentence_sha256'],
                     '%s: the record’s SHA-256 is not that of the sentence %s of the pinned revision, read anew' % (who, r['entry']))
                show(str(len(overlap.words(s['text']))) == r['sentence_words'], '%s: the record’s count of words is not that of the sentence %s' % (who, r['entry']))
                show(first.norm(s['text']) in words, '%s: the sentence %s does not stand in the pinned bytes as plain words' % (who, r['entry']))
                show(str(reading['revision']) == r['source_revision'], '%s: the record names revision %s, the pinned file is %s' % (who, r['source_revision'], reading['revision']))
                show(reading['permalink'] == r['scan'] and ('oldid=%s' % reading['revision']) in r['scan'], '%s: the link is not the link to the pinned revision' % who)
                show('Creative Commons Attribution-ShareAlike 4.0' in reading['licence'], '%s: the pinned page does not name the licence CC BY-SA 4.0' % who)
                if r['kind'] in ('wpw', 'wpq'):
                    show(r['shown'] in s['text'], '%s: “%s” does not stand in its sentence' % (who, r['shown']))
        show.done()

    def test_a_box_names_the_place_of_wikipedias_sentence_and_links_it(self):
        """Every statement that rests on Wikipedia has, in its box, the place of each sentence it rests on (the article,
        the section, the paragraph, the sentence, the day of the revision) and a link to that revision, at the section."""
        show = Shown(self)
        for b, page in pages():
            reading, boxes = article(b), boxes_of(page)
            for f in b.facts:
                if f.get('first_layout'):
                    continue
                box = boxes.get('p-%s-%s' % (b.slug, f.get('other_of') or f['id']), '')
                for ref in f['refs']:
                    if not ref.startswith('wp:'):
                        continue
                    s = reading['sentences'][ref[3:]]
                    place = 'Wikipedia, “%s”, %s, paragraph %d, sentence %d, as the article stood on %s.' % (
                        reading['title'], ('section “%s”' % s['heading']) if s['heading'] else 'the opening', s['paragraph'], s['sentence'], b.wp_day())
                    show('<p class="looked" data-source="wikipedia" data-of="%s">%s</p>' % (html.escape(ref), html.escape(place)) in box,
                         '%s %s: the box does not name the place of %s' % (b.slug, f['id'], ref))
                    link = reading['permalink'] + (('#' + s['section']) if s['section'] != 'lead' else '')
                    show('href="%s"' % html.escape(link) in box, '%s %s: the box does not link the revision at the section of %s' % (b.slug, f['id'], ref))
                    show(s['section'] == 'lead' or re.search(r'<h[234]\b[^>]*\bid="%s"' % re.escape(s['section']), slurp(os.path.join(SRC, b.wp_file))) is not None,
                         '%s %s: the pinned page has no heading with the id %s' % (b.slug, f['id'], s['section']))
        show.done()

    def test_a_figure_stands_in_its_sentence_with_its_unit_and_its_hedge(self):
        show = Shown(self)
        for b, _ in built():
            for f in b.facts:
                if f['kind'] != 'fig':
                    continue
                who = '%s %s (%s)' % (b.slug, f['id'], f['shown'])
                texts = [b.entry(r)['text'] for r in f['refs']]
                show(len(texts) == 1 and f['stands'] in texts[0], '%s: “%s” does not stand in its sentence' % (who, f['stands']))
                show(len(overlap.words(f['stands'])) <= sections.MOST_WORDS_OF_A_FIGURE, '%s: “%s” is more than %d words of Wikipedia’s' % (who, f['stands'], sections.MOST_WORDS_OF_A_FIGURE))
                show(sections.numbers_in(f['stands']) == sections.figures_of(f['fig']),
                     '%s: the numbers of “%s” are %s' % (who, f['stands'], sections.numbers_in(f['stands'])))
                show(any(re.search(r'(?<![A-Za-z])%s(?![A-Za-z])' % re.escape(u), f['stands']) for u in sections.UNIT_WORDS.get(f['unit'], [])),
                     '%s: “%s” does not name the unit %s' % (who, f['stands'], f['unit']))
                hedges = [k for k, ws in sections.HEDGES.items() if any(re.search(r'\b%s\b' % re.escape(w), f['stands'], re.I) for w in ws)]
                if f['q']:
                    show(f['q'] in hedges, '%s: the page says “%s”, the sentence’s words “%s” do not' % (who, f['q'], f['stands']))
                else:
                    show(not hedges, '%s: the sentence hedges (“%s”), the page does not' % (who, f['stands']))
                # the words right before the figure in the sentence: a hedge there must be on the page
                at = texts[0].find(f['stands']) if texts else -1
                before = texts[0][max(0, at - 14):at].lower() if at > 0 else ''
                lost = [w for ws in sections.HEDGES.values() for w in ws if re.search(r'\b%s\s*$' % re.escape(w), before)]
                show(not lost or f['q'], '%s: the sentence says “%s” before the figure, the page does not' % (who, ', '.join(lost)))
        show.done()

    def test_every_value_of_wikidata_stands_in_the_pinned_entity_data(self):
        show = Shown(self)
        for b, _ in built():
            entity = json.loads(slurp(os.path.join(SRC, b.wd_files[0])))['entities'][b.wdr['item']]      # the bytes, read without the reader tool
            item_page = slurp(os.path.join(SRC, b.wd_files[1]))
            labels = wikidata_entity.labels_of(item_page)
            show(entity['lastrevid'] == b.wdr['revision'], '%s: the entity data is revision %s, the reading says %s' % (b.slug, entity['lastrevid'], b.wdr['revision']))
            for f in b.facts:
                for ref in f['refs']:
                    if not ref.startswith('wd:'):
                        continue
                    who = '%s %s (%s)' % (b.slug, f['id'], ref)
                    st = b.entry(ref)['st']
                    raw = [c for c in entity['claims'].get(st['property_id'], []) if c['id'] == st['statement']]
                    show(len(raw) == 1, '%s: the entity data has no statement %s' % (who, st['statement']))
                    if len(raw) != 1:
                        continue
                    show(bool(raw[0].get('references')), '%s: the statement names no source; a page may not rest on it' % who)
                    show(raw[0].get('rank') != 'deprecated', '%s: the statement is deprecated' % who)
                    value = raw[0]['mainsnak'].get('datavalue', {}).get('value')
                    if isinstance(value, dict) and 'id' in value:
                        show(labels.get(value['id']) == st['value'], '%s: the value %s is “%s” on the item page, the page’s words are “%s”' % (who, value['id'], labels.get(value['id']), st['value']))
                    elif isinstance(value, dict) and 'amount' in value:
                        show(float(value['amount']) == float(st['amount']), '%s: the amount is %s in the entity data' % (who, value['amount']))
                    if f['kind'] == 'wd':
                        show(f['shown'].lower() == b.wd_value(st).lower(), '%s: the page shows “%s”, Wikidata says “%s”' % (who, f['shown'], b.wd_value(st)))
        show.done()

    def test_a_count_of_wikidatas_is_shown_only_as_a_whole_number(self):
        """The second reading's finding 2. Wikidata's “litter size” of a bird is often a number with a fraction (4.5), by its
        look a mean; the item does not say so, and a page cannot say “on average” with a source. Such a number is not shown as
        a count: neither as a figure nor in a line. Read here from the bytes of the pinned item, not by the reader tool."""
        for amount, whole in (('+6', True), ('6', True), ('+4.5', False), ('3.5', False), ('+4.9', False)):
            self.assertEqual(sections.whole_number(amount), whole, amount)
        self.assertIn('P7725', sections.WD_COUNTS)
        show, seen = Shown(self), 0
        for b, _ in built():
            entity = json.loads(slurp(os.path.join(SRC, b.wd_files[0])))['entities'][b.wdr['item']]
            for f in b.facts:
                for ref in f['refs']:
                    if not (ref.startswith('wd:') and ref[3:].partition(':')[0] in sections.WD_COUNTS):
                        continue
                    seen += 1
                    st = b.entry(ref)['st']
                    raw = [c for c in entity['claims'].get(st['property_id'], []) if c['id'] == st['statement']]
                    show(len(raw) == 1, '%s %s: the entity data has no statement %s' % (b.slug, f['id'], st['statement']))
                    for c in raw:
                        amount = c['mainsnak']['datavalue']['value']['amount']
                        show(float(amount) == int(float(amount)), '%s %s: Wikidata’s “%s” is %s, no whole number, and the page shows it as a count' % (b.slug, f['id'], st['property'], amount))
        show.done()

    def test_the_status_is_wikidatas_with_the_year_of_its_reference(self):
        for b, page in pages():
            status = [f for f in b.facts if f['kind'] == 'wd' and f.get('wd') == 'P141']
            self.assertEqual(len(status), 1, '%s: one status, read from Wikidata' % b.slug)
            st = b.entry('wd:P141')['st']
            year, how = wikidata_entity.reference_year(st)
            entity = json.loads(slurp(os.path.join(SRC, b.wd_files[0])))['entities'][b.wdr['item']]
            raw = next(c for c in entity['claims']['P141'] if c['id'] == st['statement'])
            in_bytes = json.dumps(raw['references'], ensure_ascii=False)
            self.assertIn(str(year), in_bytes + ' '.join(wikidata_entity.labels_of(slurp(os.path.join(SRC, b.wd_files[1]))).get(q, '') for q in re.findall(r'Q\d+', in_bytes)),
                          '%s: the year %s is not in the statement’s reference' % (b.slug, year))
            p = first.Page(page_path(b))
            self.assertIn(('wd:P141:year', sections.STATUS_WHEN[how] % year), p.of('data-wd'), '%s: the page does not give the year of the status' % b.slug)
            labels = [t for _, t in p.of('data-label')]
            self.assertIn(sections.STATUS_FROM, labels, '%s: the page does not say where the status was read' % b.slug)
            self.assertIn(sections.STATUS_MEANS[st['value']], labels, '%s: the page does not say what the status means' % b.slug)

    def test_what_the_article_says_of_the_status_is_shown_or_read(self):
        """S3: Wikidata's status stands always. Every sentence of the pinned article that speaks of a status (read anew here,
        by the words such a sentence is known by) is either what the status tile shows beside Wikidata's (“also”, a line of
        the page's own with its own “i”), or the spec names it and a second reader was asked whether it states no other Red
        List status and no newer year (an item of the kind “status”; its verdict is held with every other reading)."""
        for words, speaks in (('It is classified as vulnerable by the IUCN.', True), ('The species is on the Red List.', True), ('It was uplisted to endangered in 2018.', True),
                              ('Its conservation status is of least concern.', True), ('It eats seeds and insects.', False), ('The nest is a cup of grass.', False),
                              # the second reading's finding 4: a body's own words for a listing
                              ('A national committee found it to be no longer at risk in 2017.', True), ('The birds of the islands are considered endangered.', True),
                              ('It is a species of special concern in two states.', True), ('It is threatened under the Species at Risk Act.', True),
                              ('Hawks threatened the flock.', False)):
            self.assertEqual(bool(sections.STATUS_SENTENCE.search(words)), speaks, words)
        show = Shown(self)
        for b, page in pages():
            named = ['wp:' + sid for sid, v in article(b)['sentences'].items() if sections.STATUS_SENTENCE.search(v['text'])]
            also = [f for f in b.facts if f.get('status_also')]
            shown = {r for f in also for r in f['refs']}
            listed = {x['on'] for x in b.spec.get('status_read', [])}
            for ref in named:
                show(ref in shown or ref in listed, '%s: the sentence %s speaks of a status and is neither shown beside Wikidata’s nor named in the spec' % (b.slug, ref))
            asked = [it['rests_on'][0] for it in sections_readings.items_of(b) if it['kind'] == 'status']
            show(sorted(asked) == sorted(listed - shown), '%s: not every sentence the spec names (status_read) is an item of the readings' % b.slug)
            tile = re.search(r'<div class="sx-tile sx-status".*?</div>', page, re.S).group(0)
            show(len(also) <= 1 and tile.count('<p class="sx-also">') == len(also), '%s: what the article says of the status does not stand in the status tile, once' % b.slug)
            for f in also:
                show(f['kind'] == 'say' and f['refs'] and all(r.startswith('wp:') for r in f['refs']), '%s: “also” is not a line of the page’s own on sentences of Wikipedia’s' % b.slug)
                show(re.search(r'<p class="sx-also"><span class="kicker" data-label>%s</span> <span class="st" data-fact="%s">' % (re.escape(html.escape(sections.STATUS_ALSO)), re.escape(f['id'])), tile) is not None,
                     '%s: “also” does not stand under its name with its statement' % b.slug)
                show(tile.index('data-fact="status"') < tile.index('<p class="sx-also">') if 'data-fact="status"' in tile else tile.index('sx-statusword') < tile.index('<p class="sx-also">'),
                     '%s: Wikidata’s status does not stand first' % b.slug)
        show.done()

    def test_a_book_line_is_the_passage_of_the_proved_data(self):
        show = Shown(self)
        for b, _ in built():
            plain_bird = make.Bird(b.name)                               # the data, as the first layout reads it
            for r in rows('FACTS.tsv'):
                if r['bird'] != b.name or r['source_kind'] != 'book':
                    continue
                who = '%s %s' % (b.slug, r['fact'])
                e = plain_bird.entry(r['entry'])
                show(r['passage'] == make.words(e), '%s: the record’s passage is not the passage %s of the data' % (who, r['entry']))
                if r['kind'] in ('quote', 'word'):              # the words stand in one of the passages the statement names
                    all_of_it = [make.words(plain_bird.entry(x['entry'])) for x in rows('FACTS.tsv') if x['bird'] == b.name and x['fact'] == r['fact'] and x['source_kind'] == 'book']
                    show(any(first.norm(r['shown']) in first.norm(w) for w in all_of_it), '%s: “%s” does not stand in its passage' % (who, r['shown']))
                if r['kind'] == 'number':
                    show(r['shown'] == first.book_figure(e)[0], '%s: the page shows %s, the book’s figure is %s' % (who, r['shown'], first.book_figure(e)[0]))
                    if e.get('conversion'):
                        show(e['conversion']['value'] == first.product(e), '%s: %s %s times the factor is %s' % (who, e['value'], e['unit'], first.product(e)))
        show.done()

    def test_what_the_card_prints_is_in_the_data(self):
        for b, _ in built():
            for f in b.facts:
                if f['kind'] == 'card':
                    self.assertEqual(f['shown'], str(b.data['card'][f['refs'][0][5:]]), '%s %s' % (b.slug, f['id']))

    def test_a_note_of_what_was_not_found_is_held_against_the_whole_article(self):
        """A note that says a weight or a wingspan was not found is true only when the whole pinned article has none: not in
        its sentences and not in its lists, tables, captions and box, which the reader of sentences does not read. Read anew
        from the pinned bytes. Where the article has the thing the note says “Not shown:” and where; where it has not, the
        note says “Looked for, and not found:”. Each note stands on a line of its own. (The second reading, findings 1 and 8.)"""
        show = Shown(self)
        for b, page in pages():
            none = [f for f in b.facts if f['kind'] == 'none']
            path = os.path.join(SRC, b.wp_file)
            whole = [v['text'] for v in wikipedia_read.read(path)['sentences'].values()] + [u['text'] for u in wikipedia_read.rest(path)]
            face = page.split('<div popover', 1)[0]
            show(face.count('<li class="nf">') == len(none), '%s: %d notes of what was not found, %d lines for them' % (b.slug, len(none), face.count('<li class="nf">')))
            for f in none:
                pattern = sections.NOT_FOUND_WORDS.get(f['what'])
                has = pattern is not None and any(re.search(pattern, t, re.I) for t in whole)
                if pattern is not None:
                    show(has == bool(f.get('stands')), '%s %s: the whole article %s; the note says %s' % (
                        b.slug, f['id'], 'has it' if has else 'has nothing of the kind', '“Not shown”' if f.get('stands') else '“not found”'))
                word = sections.NOT_SHOWN if f.get('stands') else sections.NOT_FOUND
                show(re.search(r'<li class="nf"><span data-label>%s</span> <span[^>]* data-fact="%s"' % (re.escape(html.escape(word)), re.escape(f['id'])), face) is not None,
                     '%s %s: the line does not begin “%s”' % (b.slug, f['id'], word))
        show.done()

    def test_wikipedias_words_as_a_figure_carry_their_mark(self):
        """The sources say: words in quotation marks are an old book's own, unless the page marks them as Wikipedia's. A figure
        that Wikipedia writes in words stands in quotation marks: the line “Wikipedia’s words.” stands right under it.
        (The second reading, finding 3.)"""
        mark = '<p class="whose" data-label>%s</p>' % html.escape(sections.WIKIPEDIAS_WORDS)
        for b, page in pages():
            face = page.split('<div popover', 1)[0]
            figures = [f['id'] for f in b.facts if f['kind'] == 'wpw' and re.search(r'<div class="n[^"]*">(?:(?!</div>).)*data-fact="%s"' % re.escape(f['id']), face, re.S)]
            for fid in figures:
                after = re.search(r'<div class="n[^"]*">(?:(?!</div>).)*data-fact="%s"(?:(?!</div>).)*</div>(.{0,120})' % re.escape(fid), face, re.S).group(1)
                self.assertTrue(after.startswith(mark), '%s %s: Wikipedia’s words stand as a figure without their mark' % (b.slug, fid))
            self.assertEqual(face.count(mark), len(figures), '%s: the mark “%s” stands where no figure of Wikipedia’s words is' % (b.slug, sections.WIKIPEDIAS_WORDS))

    def test_the_maps_credit_says_whose_words_the_map_is_drawn_from(self):
        """The credit of the map in the sources is the first layout's (“from the books’ words”) only where the map is the
        books' alone; where a sentence of Wikipedia's fills or clears a land it names Wikipedia too. (Finding 6.)"""
        for b, page in pages():
            sources = re.search(r'<section class="part p-sources.*?</section>', page, re.S).group(0)
            want, other = (sections.MAP_LINE_WITH_WIKIPEDIA, make.MAP_LINE) if b.map_wiki else (make.MAP_LINE, sections.MAP_LINE_WITH_WIKIPEDIA)
            self.assertIn('>%s</li>' % html.escape(want), sources, '%s: the credit of the map' % b.slug)
            self.assertNotIn(html.escape(other), page, '%s: the other credit of the map' % b.slug)

    def test_a_block_of_wikipedias_words_is_a_part_of_a_sentence(self):
        """A block's words stand in the record and in the sheet for translation too, and no file but the pinned article holds a
        sentence of Wikipedia's (S9): a block is shorter than the sentence it is cut from. (Finding 11.)"""
        for b, _ in built():
            sentences = {k: v['text'] for k, v in wikipedia_read.read(os.path.join(SRC, b.wp_file))['sentences'].items()}
            for f in b.facts:
                if f['kind'] == 'wpq':
                    for r in f['refs']:
                        self.assertLess(len(overlap.words(f['shown'])), len(overlap.words(sentences[r[3:]])), '%s %s: the block is a whole sentence' % (b.slug, f['id']))

    def test_what_was_not_found_is_said_once_in_the_sources(self):
        for b, page in pages():
            none = [f for f in b.facts if f['kind'] == 'none']
            self.assertEqual([f['what'] for f in none], [n['what'] for n in b.spec.get('not_found', [])])
            for f in none:
                self.assertEqual(f['part'], 'sources', '%s: %s stands outside the sources' % (b.slug, f['id']))
            self.assertNotRegex(first.norm(plain(page.split('<div popover', 1)[0])), r'No sourced note|[Nn]othing sourced|[Nn]o source (?:has|gives|says)|not yet (?:found|sourced|known here)|nothing is known', '%s: a line that fills a gap' % b.slug)


class TheRecord(unittest.TestCase):
    def test_no_file_of_the_record_holds_a_sentence_of_wikipedias(self):
        """S9, as ruled: no file but the pinned article holds a sentence of Wikipedia's. Read in the bytes of every file of
        the record and of the build's own lists (FACTS.tsv, PAGE-TEXTS.tsv, the measures, the specs, the readings, the
        lists of labels): no sentence of %d words or more of any pinned article stands whole in one, word after word.
        Let through: the words of a block the page shows as Wikipedia's own (one sentence or less, marked CC BY-SA 4.0),
        where the record says what the page shows.""" % A_SENTENCE_FROM
        show = Shown(self)
        blocks = [overlap.words(f['shown']) for b, _ in built() for f in b.facts if f['kind'] == 'wpq']
        in_a_block = lambda sw: any(' '.join(sw) in ' '.join(bw) for bw in blocks)
        files = record_files()
        self.assertGreater(len(files), 10)
        for path in files:
            for slug, sid, sw in sentences_whole_in(slurp(path)):
                show(in_a_block(sw), '%s holds a sentence of Wikipedia’s whole (%s %s): “%s …”' % (os.path.relpath(path, WS), slug, sid, ' '.join(sw[:4])))
        show.done()

    def test_the_notes_of_a_spec_hold_no_row_of_wikipedias_words(self):
        """A spec's working notes (why, candidates, doubts, status_read) are a writer's, and a writer quotes: each row of %d
        words or more that a sentence of the bird's pinned article has too is cut short there (tools/sections_scrub.py)."""  % overlap.RUN_LIMIT
        import contextlib
        import io
        import sections_scrub
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            left = sections_scrub.main(True, [b.name for b, _ in built()])
        self.assertEqual(left, 0, 'notes of a spec hold rows of Wikipedia’s words: %s' % said.getvalue()[:600])

    def test_the_readings_keep_the_hash_and_not_the_grounds(self):
        """A reading is held to the very words read by their SHA-256. The record keeps the line (the page's own words), where
        its grounds stand, and the reader's note with any row of %d words of a sentence of Wikipedia's cut short; it does
        not keep the grounds.""" % overlap.RUN_LIMIT
        show = Shown(self)
        sentences = {b.name: [v['text'] for v in article(b)['sentences'].values()] for b, _ in built()}
        shown = {b.name: [' '.join(overlap.words(f['shown'])) for f in b.facts if f['kind'] in ('wpw', 'wpq')] for b, _ in built()}
        n = 0
        for r in sections.READINGS:
            n += 1
            who = '%s %s (round %s)' % (r['bird'], r['fact'], r['round'])
            show(set(r) <= {'bird', 'fact', 'kind', 'round', 'verdict', 'line', 'key_sha256', 'note', 'rests_on'}, '%s: the reading keeps more than it may: %s' % (who, ', '.join(sorted(r))))
            show(re.fullmatch(r'[0-9a-f]{64}', r.get('key_sha256', '')) is not None and 'line' in r, '%s: the reading has no SHA-256 of the words read, or no line' % who)
            which = [w for text in (r.get('note', ''), r.get('line', '')) for w in words_in_rows_of_wikipedias(text, sentences.get(r['bird'], []))[1]]
            which = [w for w in which if not any(w in s for s in shown.get(r['bird'], []))]     # but the few words a page shows as Wikipedia's (a land's name in a map's item)
            show(not which, '%s: the reading holds a row of Wikipedia’s words: %s' % (who, ' | '.join(' '.join(w.split()[:4]) + ' …' for w in which)[:200]))
        self.assertGreater(n, 180)
        show.done()

    def test_what_a_status_means_was_read_as_it_stands(self):
        """S4: the five lines that say what a status means are the site's own wording, the same on every page; each was read
        once by a second reader, and the generator's line is the line that was read (its SHA-256)."""
        record = make.read_json(os.path.join(HERE, 'sections', 'status-means.json'))
        lines = {x['status']: x for x in record['lines']}
        self.assertEqual(set(lines), set(sections.STATUS_MEANS))
        self.assertEqual(len(lines), 5)
        for status, text in sections.STATUS_MEANS.items():
            self.assertEqual(hashlib.sha256(text.encode('utf-8')).hexdigest(), lines[status]['sha256'], 'the line for “%s” is not the line that was read' % status)
            self.assertEqual((lines[status]['verdict'], lines[status]['plain']), ('true', 'yes'), 'the line for “%s” was not read true and plain' % status)


class TheReadings(unittest.TestCase):
    def test_every_line_of_ours_was_read_true_as_it_stands_today(self):
        show = Shown(self)
        for b, _ in built():
            for it in sections_readings.items_of(b):
                r = sections.find_reading(b, it['line'], it['grounds'])
                show(r is not None, '%s %s: not read on its present words: “%s”' % (b.slug, it['id'], it['line'][:90]))
                if r is not None:
                    show(r['verdict'] == 'true', '%s %s: the reader said “%s” (round %s): %s' % (b.slug, it['id'], r['verdict'], r['round'], r.get('note', '')[:120]))
        show.done()

    def test_every_title_and_name_a_spec_gives_is_read(self):
        """A title or a name that a spec gives says something of the bird, and no list of approved labels can tell whether
        it is true. So each is either read with its figure (a figure of Wikipedia's is read as “name: figure”), or is a
        note, or is handed to the second reader as a label with the statements it stands over. Read in the spec itself:
        every string under the keys a title or a name stands under."""
        show = Shown(self)
        for b, _ in built():
            read = {x['text'] for x in b.said} | {n['text'] for n in b.notes}
            with_figure = {f['label'] for f in b.facts if f['kind'] == 'fig' and f.get('label')}
            found = titles_and_names(b)
            show(len(found) >= 5, '%s: only %d titles and names found in the spec' % (b.slug, len(found)))
            for k, text in found:
                show(text in read or text in with_figure or any(l.endswith(' ' + text) for l in with_figure),
                     '%s: “%s” (%s) is given to no second reader' % (b.slug, text, k))
            items = {it['line'] for it in sections_readings.items_of(b) if it['kind'] in ('label', 'note')}
            show(read <= items, '%s: a title, a name or a note is not among the items of the readings' % b.slug)
        show.done()

    def test_the_maps_lines_are_the_first_layouts(self):
        for b, _ in built():
            old = make.read_json(os.path.join(HERE, 'specs', b.name + '.json'))['lives']
            mine = next(p for p in b.spec['parts'] if p['part'] == 'range')
            self.assertEqual(mine['map'], old['map'], '%s: the map’s list is not the first layout’s (its fills were read there)' % b.slug)
            which = b.fact(mine['which']['id'])
            if mine['which'] == old['which']:
                self.assertTrue(which.get('first_layout'), b.slug)
            else:                                       # a sentence of Wikipedia's changed the map, or the first layout's line runs along a sentence of the article: worded anew, and read here
                close = overlap.measure(old['which']['say'], {k: v['text'] for k, v in article(b)['sentences'].items()})['close']
                self.assertTrue(mine.get('map_wikipedia') or close, '%s: the line under the legend is not the first layout’s, and no sentence of Wikipedia’s changes the map' % b.slug)
                self.assertFalse(which.get('first_layout'), b.slug)
                self.assertIn(which['shown'], {it['line'] for it in sections_readings.items_of(b)}, '%s: the line under the legend, worded anew, is not among the items of the readings' % b.slug)


class TheWords(unittest.TestCase):
    def test_no_plain_line_is_close_to_wikipedias_words(self):
        show = Shown(self)
        for b, _ in built():
            sentences = {k: v['text'] for k, v in wikipedia_read.read(os.path.join(SRC, b.wp_file))['sentences'].items()}
            ours = [(f['id'], f['shown']) for f in b.facts if f['kind'] == 'say'] + [('note-%d' % n, x['text']) for n, x in enumerate(b.notes, 1)]
            for fid, line in ours:
                m = overlap.measure(line, sentences)
                show(not m['close'], '%s %s: close to Wikipedia’s words (a run of %d: “%s”; %.2f of the line in shared runs): “%s”'
                     % (b.slug, fid, m['run'], sections.few(m['run_words']), m['share'], sections.few(line, 8)))
        show.done()

    def test_no_title_and_no_name_is_close_to_wikipedias_words(self):
        """A title, a name of a row, the words before a quotation and a note are the page's own words too, and are measured
        like every line against every sentence of the pinned revision (sections.label_measure: a shared row of %d words;
        from %d words on, the share in rows of %d; from %d words on, the words in one sentence's order). Read in the spec,
        and in what the generator says it measured.""" % (overlap.RUN_LIMIT, overlap.RUN_LIMIT, overlap.SHARE_RUN, overlap.IN_ORDER_FROM)
        show = Shown(self)
        for b, _ in built():
            sentences = {k: v['text'] for k, v in article(b)['sentences'].items()}
            found = {text for _, text in titles_and_names(b)} | {x['text'] for x in b.said}
            self.assertGreaterEqual(len(found), 5, b.slug)
            for text in sorted(found):
                m = sections.label_measure(text, sentences)
                show(not m['close'], '%s: a title or a name is close to Wikipedia’s words (a run of %d: “%s”; %.2f in shared runs; %.2f in order): “%s”'
                     % (b.slug, m['run'], sections.few(m['run_words']), m['share'], m['in_order'], sections.few(text, 8)))
            show(found <= {x['text'] for x in b.measured}, '%s: the generator did not measure every title and name: %s' % (
                b.slug, ' | '.join(sorted(found - {x['text'] for x in b.measured}))[:300]))
        show.done()

    def test_the_measure_tells_the_first_wordings_from_the_present_ones(self):
        record = make.read_json(os.path.join(HERE, 'sections', 'rewritten.json'))['lines']
        self.assertGreaterEqual(len(record), 3)
        stems = {b.name: b for b, _ in built()}
        for r in record:
            if r['bird'] not in stems:             # a run on a few birds (SECTIONS_ONLY) that leaves this one out
                continue
            sentences = {k: v['text'] for k, v in wikipedia_read.read(os.path.join(SRC, stems[r['bird']].wp_file))['sentences'].items()}
            self.assertTrue(overlap.measure(r['first'], sentences)['close'], 'a first wording is not close: %s' % r['first'])
            self.assertFalse(overlap.measure(r['now'], sentences)['close'], 'a present wording is close: %s' % r['now'])

    def test_wikipedias_own_words_stand_in_a_block_that_carries_the_licence(self):
        record = rows('FACTS.tsv')
        for b, page in pages():
            blocks = re.findall(r'<blockquote class="sx-wp" data-cc="([^"]*)">(.*?)</blockquote>', page, re.S)
            own = [f for f in b.facts if f['kind'] == 'wpq']
            self.assertEqual(len(blocks), len(own), '%s: %d blocks of Wikipedia’s words, %d statements of that kind' % (b.slug, len(blocks), len(own)))
            self.assertEqual(len(blocks), b.cc_blocks)
            for (cc, inner), f in zip(blocks, own):
                self.assertEqual(cc, 'CC BY-SA 4.0')
                self.assertIn('data-fact="%s"' % f['id'], inner, '%s: the block does not hold %s' % (b.slug, f['id']))
                self.assertRegex(inner, r'<span data-licence="%s">Wikipedia · CC BY-SA 4\.0</span>' % re.escape(f['id']), '%s: the block of %s does not carry its mark' % (b.slug, f['id']))
                self.assertIn('href="%s"' % html.escape(b.wp['permalink']), inner, '%s: the block of %s does not link the revision' % (b.slug, f['id']))
                self.assertLessEqual(len(overlap.words(f['shown'])), MOST_WORDS_OF_WIKIPEDIAS, '%s %s: more than %d words of Wikipedia’s' % (b.slug, f['id'], MOST_WORDS_OF_WIKIPEDIAS))
                row = next(r for r in record if r['bird'] == b.name and r['fact'] == f['id'])
                self.assertEqual((row['licence'], row['shown_as']), ('CC BY-SA 4.0', 'Wikipedia’s own words, in a block marked CC BY-SA 4.0'))
            # outside such a block, no statement of the page's face is Wikipedia's sentence
            self.assertIn(sections.LICENCE_NOTE[bool(own)], first.norm(plain(page)), '%s: the sources do not say which words are under which licence' % b.slug)
            self.assertIn('https://creativecommons.org/licenses/by-sa/4.0/', page)


    def test_no_sentence_of_wikipedias_stands_whole_outside_a_marked_block(self):
        """Read in the page on the disk, against every sentence of the pinned revision (those a line cites and those none
        cites): outside the blocks marked CC BY-SA 4.0, no sentence of %d words or more stands on the page, in a box or
        anywhere else, tags and marks aside.""" % A_SENTENCE_FROM
        show = Shown(self)
        for b, page in pages():
            outside = re.sub(r'<blockquote class="sx-wp".*?</blockquote>', ' ', page, flags=re.S)
            text = run_of_words(sections.page_text(outside))
            checked = 0
            for sid, s in article(b)['sentences'].items():
                if len(overlap.words(s['text'])) < A_SENTENCE_FROM:
                    continue
                checked += 1
                show(run_of_words(s['text']) not in text, '%s: the sentence %s of Wikipedia stands whole on the page: “%s …”' % (b.slug, sid, ' '.join(s['text'].split()[:4])))
            self.assertGreater(checked, 20, '%s: only %d sentences of the article were looked for' % (b.slug, checked))
        show.done()

    def test_no_paragraph_of_wikipedias_stands_whole_on_a_page(self):
        """No paragraph of the pinned revision has all its sentences on a page, the marked blocks counted: a block may
        show a sentence, never a paragraph (“Don't copy whole paragraphs”)."""
        show = Shown(self)
        for b, page in pages():
            text = run_of_words(sections.page_text(page))
            reading = article(b)
            for sec in reading['sections']:
                for para in sec['paragraphs']:
                    if sum(len(overlap.words(reading['sentences'][sid]['text'])) for sid in para['sentences']) < A_SENTENCE_FROM:
                        continue                       # a word or two that head a list (“Measurements:”) are no paragraph to copy
                    whole = [sid for sid in para['sentences'] if run_of_words(reading['sentences'][sid]['text']) in text]
                    show(len(whole) < len(para['sentences']), '%s: paragraph %d of “%s” stands whole on the page (%d of %d sentences)'
                         % (b.slug, para['n'], sec['heading'] or 'the opening', len(whole), len(para['sentences'])))
        show.done()

    def test_no_text_of_a_box_follows_wikipedias_words(self):
        """Every text of a page that is not a statement (the lines of the boxes, the notes, the sources: PAGE-TEXTS.tsv)
        is measured against every sentence of the pinned revision, like a line of ours: none shares a row of %d words
        with one. Let through: how a figure is written in its sentence, which is held to %d words; and the words of
        another source shown as that source's (a book's passage, Wikidata's statement), which may meet Wikipedia's by
        chance or in a title (“Red List of Threatened Species”). A sentence of Wikipedia's shown as a passage is not
        let through: its key begins with wp.""" % (overlap.RUN_LIMIT, sections.MOST_WORDS_OF_A_FIGURE)
        show = Shown(self)
        record = rows('PAGE-TEXTS.tsv')
        for b, _ in built():
            sentences = {k: v['text'] for k, v in article(b)['sentences'].items()}
            figures = {f['id'] for f in b.facts if f['kind'] == 'fig'}
            mine = [r for r in record if r['page'] == 'sections/%s.html' % b.slug]
            self.assertGreater(len(mine), 50, b.slug)
            for r in mine:
                if r['mark'] == 'data-conv' and r['key'] in figures:
                    continue
                if r['mark'] in ('data-passage', 'data-wd', 'data-wikidata', 'data-whose') and not r['key'].startswith('wp:'):
                    continue                           # another source's own words (a book's passage, Wikidata's statement, the card's line): not Wikipedia's, and quoted as that source's
                m = overlap.measure(r['text'], sentences)
                show(m['run'] < overlap.RUN_LIMIT, '%s: a text of the page (%s %s) shares %d words in a row with Wikipedia (%s): “%s”'
                     % (b.slug, r['mark'], r['key'], m['run'], m['run_in'], sections.few(m['run_words'])))
        show.done()

    def test_the_words_of_wikipedias_on_a_page_are_few(self):
        """What a page shows of Wikipedia's own words, counted twice. As the generator knows them: the block, the words
        under food pictures, and how each figure is written in its sentence. And as the page on the disk has them: every
        word of the page's text, boxes and all, that stands in a row of five words or more which a sentence of the pinned
        revision has too (a book's passage or a title may meet one by chance; that is counted as well). Each count is at
        most %d words, and at most %d%% of the words of the article's text.""" % (
            MOST_WORDS_OF_WIKIPEDIAS_ON_A_PAGE, round(100 * MOST_OF_AN_ARTICLE))
        for b, page in pages():
            reading = article(b)
            of_the_article = sum(len(overlap.words(s['text'])) for s in reading['sentences'].values())
            shown = sum(len(overlap.words(f['shown'])) for f in b.facts if f['kind'] in ('wpq', 'wpw'))
            shown += sum(len(overlap.words(f['stands'])) for f in b.facts if f['kind'] == 'fig')
            self.assertLessEqual(shown, MOST_WORDS_OF_WIKIPEDIAS_ON_A_PAGE, '%s shows %d words of Wikipedia’s' % (b.slug, shown))
            self.assertLessEqual(shown, MOST_OF_AN_ARTICLE * of_the_article, '%s shows %d words of Wikipedia’s, of %d in the article’s text' % (b.slug, shown, of_the_article))
            # and counted in the page on the disk, whatever the generator says it shows: the words that stand in a row a sentence of the article has too
            in_rows, which = words_in_rows_of_wikipedias(sections.page_text(page), [s['text'] for s in reading['sentences'].values()])
            self.assertLessEqual(in_rows, MOST_WORDS_OF_WIKIPEDIAS_ON_A_PAGE, '%s: %d words of the page stand in rows of %d words or more that Wikipedia’s sentences have too: %s'
                                 % (b.slug, in_rows, overlap.RUN_LIMIT, ' | '.join(' '.join(w.split()[:4]) + ' …' for w in which)[:400]))
            self.assertLessEqual(in_rows, MOST_OF_AN_ARTICLE * of_the_article, '%s: %d words of the page stand in rows that Wikipedia’s sentences have too, of %d in the article’s text'
                                 % (b.slug, in_rows, of_the_article))
            self.assertEqual(page.count(html.escape(sections.WP_NOT_COPIED)), sum(1 for f in b.facts for r in f['refs'] if r.startswith('wp:')),
                             '%s: not every box that rests on Wikipedia says that the sentence is not copied' % b.slug)


class TheMap(unittest.TestCase):
    def test_the_map_is_drawn_on_the_base_without_borders(self):
        strokes = lambda css: [sel.strip() for sel, decl in re.findall(r'([^{}]+)\{([^{}]*)\}', css) if re.search(r'(^|;)\s*stroke\s*:\s*(?!none)', decl)]
        base = slurp(os.path.join(map_rule.map_dir(), 'base.svg'))
        a, z = base.index('<!--base-->'), base.index('<!--/base-->') + len('<!--/base-->')
        self.assertEqual(strokes(''.join(re.findall(r'<style>(.*?)</style>', base, re.S))), ['.coast path'], 'the base draws a stroke on more than the coast')
        for b, page in pages():
            self.assertEqual(page.count(base[a:z]), 1, '%s: the base inside the page is not the base’s bytes, once' % b.slug)
            css = ''.join(re.findall(r'<style>(.*?)</style>', page, re.S))
            self.assertIn(map_rule.SHARED_CSS, css, '%s: the map’s rules are not the rule’s own' % b.slug)
            drawn = [s for s in strokes(css) if re.search(r'rangemap|rm-|coast|land|over|\.mk|map', s)]
            self.assertEqual([s for s in drawn if '.mk' not in s], ['.rm-b .coast path'], '%s: the page draws a stroke on more than the coast' % b.slug)
            m = re.search(r'<svg id="map-%s" class="rangemap".*?</svg>' % re.escape(b.slug), page, re.S)
            self.assertIsNotNone(m, '%s: no map' % b.slug)
            svg = m.group(0)
            self.assertEqual(strokes(''.join(re.findall(r'<style>(.*?)</style>', svg, re.S)).replace(map_rule.SHARED_CSS, '')), [], '%s: the bird’s own rules draw a stroke' % b.slug)
            outside_marks = re.sub(r'<g class="marks">.*?</g>', '', svg, flags=re.S).split('<!--/base-->')[-1]
            self.assertNotRegex(outside_marks, r'\sstroke(-width)?=', '%s: the map draws a stroke by an attribute' % b.slug)
            self.assertNotRegex(svg, r'class="[^"]*\b(border|boundary|frontier)\b', '%s: the map names a border' % b.slug)
            # the box “About this map” (the box the button of that name opens) begins with the sentence, in an element of its own, once on the page
            about = re.search(r'<button type="button" class="shut about" popovertarget="([^"]+)" data-label>About this map</button>', page)
            self.assertIsNotNone(about, '%s: no button “About this map”' % b.slug)
            self.assertEqual(about.group(1), 'p-%s-map' % b.slug)
            box = boxes_of(page).get(about.group(1), '')
            begins = re.match(r'<div popover id="p-%s-map" class="pop" aria-label="About this map"><button\b[^>]*>Close</button><p class="mapnote" data-source="site">([^<]*)</p>' % re.escape(b.slug), box)
            self.assertIsNotNone(begins, '%s: the box “About this map” does not begin with a sentence of the site’s own' % b.slug)
            self.assertEqual(html.unescape(begins.group(1)), sections.MAP_DRAWS_NO_BORDERS, '%s: the box “About this map” does not begin with the sentence that the map draws no borders' % b.slug)
            self.assertEqual(page.count(html.escape(sections.MAP_DRAWS_NO_BORDERS)), 1, '%s: the sentence that the map draws no borders does not stand once' % b.slug)
            with open(os.path.join(OUT, 'sections', 'map', b.name + '.json'), encoding='utf-8') as f:
                self.assertEqual(json.load(f), b.bm, '%s: the map’s list beside the page is not the page’s' % b.slug)
            for fill in b.bm['fills']:
                self.assertIn(fill['kind'], map_rule.KINDS)
            self.assertEqual(svg.count('<svg'), 1)

    def test_a_place_that_rests_on_wikipedia_is_marked_read_and_drawn(self):
        """S1: a sentence of Wikipedia's that names a land the map has may add a fill or take one away. Such a place stands
        in the legend with the land's name as the sentence writes it, its own “i” and the mark “Wikipedia”; “Not here” is a
        kind of its own, after the kinds that are filled; the box “About this map” says so right after its first sentence;
        each such place is an item of the readings; the drawing fills the land with its kind's colour, and paints no kind's
        colour on a land that is “not here”. The book's fills carry no such mark."""
        show = Shown(self)
        areas = map_rule.areas()
        for b, page in pages():
            part = next(p for p in b.spec['parts'] if p['part'] == 'range')
            wiki = part.get('map_wikipedia', [])
            legend = re.search(r'<ul class="legend">.*?</ul><p class="which">', page, re.S).group(0)
            box = boxes_of(page).get('p-%s-map' % b.slug, '')
            note = '<p class="mapnote" data-source="site">%s</p><p class="mapnote" data-label>%s</p>' % (html.escape(sections.MAP_DRAWS_NO_BORDERS), html.escape(sections.MAP_WIKIPEDIA_NOTE))
            show((note in box) == bool(wiki), '%s: the box “About this map” %s what a place marked “Wikipedia” is, right after its first sentence' % (b.slug, 'does not say' if wiki else 'says'))
            show(page.count(html.escape(sections.MAP_WIKIPEDIA_NOTE)) == (1 if wiki else 0), '%s: the sentence on Wikipedia’s places does not stand once, in the box' % b.slug)
            rows_ = re.findall(r'<li>“<span class="st" data-fact="([^"]+)">(.*?)</span>”.*?</li>', legend, re.S)
            marked = {fid for fid, _ in rows_ if re.search(r'data-fact="%s">.*?</span>”<span class="tie">.*?</span> <span class="sx-wpmark"><span data-label>%s</span></span> <span class="as">'
                                                           % (re.escape(fid), re.escape(sections.MAP_WIKIPEDIAS)), legend, re.S)}
            marked = {fid for fid in marked if b.fact(fid)['kind'] == 'wpw'}
            show(marked == {w['word']['id'] for w in wiki}, '%s: the legend’s marks “Wikipedia” are not on the places that rest on it: %s' % (b.slug, sorted(marked)))
            show(legend.count('class="sx-wpmark"') == len(wiki) and page.count('class="sx-wpmark"') == len(wiki), '%s: a mark “Wikipedia” stands where no such place is' % b.slug)
            gone = [w for w in wiki if w['kind'] == sections.MAP_KIND_NOT_HERE]
            show(legend.count('<span class="sw not-here"></span><span data-label>%s</span>' % sections.MAP_NOT_HERE) == (1 if gone else 0), '%s: “Not here” is not a kind of its own in the legend' % b.slug)
            if gone:
                last = legend.rindex('<li><span class="kind">')
                show('sw not-here' in legend[last:], '%s: “Not here” does not stand after the kinds that are filled' % b.slug)
            items = [it for it in sections_readings.items_of(b) if it['kind'] == 'map']
            show(len(items) == len(wiki), '%s: not every place that rests on Wikipedia is an item of the readings' % b.slug)
            sentences = article(b)['sentences']
            kinds, not_painted = map_rule.painted(b.bm)
            # … and the page's own bytes: the rules of the map's style, read as a browser reads them (the later rule wins)
            style = page[page.index('<style>.rangemap'):]
            in_page = {}
            for ids, decl in re.findall(r'#map-%s-b :is\(([^(){}]*)\)\{([^{}]*)\}' % re.escape(b.slug), style[:style.index('</style>')]):
                m = re.fullmatch(r'fill:var\(--map-([a-z]+)(?:,#[0-9a-fA-F]{6})?\)', decl)
                in_page.update({i.lstrip('#'): m.group(1) if m else '?' for i in ids.split(',')})
            for w in wiki:
                for leaf in [l for a in (w['area'] if isinstance(w['area'], list) else [w['area']]) for l in areas[a]['leaves']]:
                    if leaf in not_painted:
                        show(in_page.get(leaf) == ('land' if 'a-coast' in kinds else None), '%s %s: in the page’s own style the path %s is not left plain' % (b.slug, w['word']['id'], leaf))
                    else:
                        show(in_page.get(leaf) == kinds.get(leaf, '').replace('-', ''), '%s %s: in the page’s own style the path %s is not filled as “%s”' % (b.slug, w['word']['id'], leaf, kinds.get(leaf)))
            for w in wiki:
                fid, lands = w['word']['id'], (w['area'] if isinstance(w['area'], list) else [w['area']])
                f = b.fact(fid)
                show(f['refs'] == [w['word']['wpw']] and f['shown'] in sentences[w['word']['wpw'][3:]]['text'], '%s %s: the land’s name does not stand in its sentence' % (b.slug, fid))
                show(len(overlap.words(f['shown'])) <= (sections.MOST_WORDS_OF_A_PLACE if len(lands) == 1 else sections.MOST_WORDS_OF_PLACES), '%s %s: more of Wikipedia’s words than a land’s name' % (b.slug, fid))
                show(any(it['rests_on'] == [w['word']['wpw']] and ('“%s”.' % f['shown']) in it['line'] and all('“%s”' % areas[a]['name'] in it['line'] for a in lands) for it in items),
                     '%s %s: no item of the readings names the land and the words it is filled for' % (b.slug, fid))
                for a in lands:
                    show('<span data-area="%s">%s</span>' % (a, html.escape(areas[a]['name'])) in legend, '%s %s: the legend does not name the area %s' % (b.slug, fid, a))
                    if w['kind'] == sections.MAP_KIND_NOT_HERE:
                        show(any(n['area'] == a and n['source'] == 'wikipedia' for n in b.bm.get('not_here', [])), '%s %s: %s is not among the lands that are “not here”' % (b.slug, fid, a))
                        show(set(areas[a]['leaves']) <= not_painted and not (set(areas[a]['leaves']) & set(kinds)), '%s %s: a path of %s takes a kind’s colour' % (b.slug, fid, a))
                    else:
                        show(any(x['area'] == a and x['kind'] == w['kind'] and x.get('source') == 'wikipedia' for x in b.bm['fills']), '%s %s: %s is not filled as “%s”' % (b.slug, fid, a, w['kind']))
            # the book's fills are the first layout's, none of them marked; the list beside the page says which fill is whose
            first_fills = make.read_json(os.path.join(HERE, 'specs', b.name + '.json'))['lives']['map']['fills']
            mine = [x for x in b.bm['fills'] if x.get('source') != 'wikipedia']
            show(len(mine) == sum(len(x['area']) if isinstance(x['area'], list) else 1 for x in first_fills), '%s: the book’s fills are not the first layout’s' % b.slug)
            # the drawing: a land that is “not here” is painted as plain land where something painted lies under it, in the bird's own rules
            svg = re.search(r'<svg id="map-%s" class="rangemap".*?</svg>' % re.escape(b.slug), page, re.S).group(0)
            own = ''.join(re.findall(r'<style>(.*?)</style>', svg, re.S)).replace(map_rule.SHARED_CSS, '')
            for leaf in sorted(not_painted):
                for sel, decl in re.findall(r'([^{}]+)\{([^{}]*)\}', own):
                    if re.search(r'#a-%s\b' % re.escape(leaf.split('a-')[-1]), sel) or re.search(r'#%s\b' % re.escape(leaf), sel):
                        show('var(--map-land' in decl, '%s: the path %s of a land that is “not here” is painted %s' % (b.slug, leaf, decl.strip()[:60]))
        show.done()

    def test_a_line_under_the_map_says_what_it_is_filled_from(self):
        """Under every map, inside the map's block and before the lines of the range, one line says what the map is filled
        from and where it differs from the lines under it. It is the spec's, it is a note (so a second reader has read it
        against the fills, the lines and the map in words), and it speaks of a fill of the map and of a line of the range."""
        for b, page in pages():
            part = next(p for p in b.spec['parts'] if p['part'] == 'range')
            note = part.get('map_note') or {}
            self.assertTrue(note.get('text') and note.get('of'), '%s: no line under the map' % b.slug)
            m = re.search(r'<div class="sx-map">.*?</svg>.*?<p class="note sx-mapnote" data-label>([^<]*)</p></div>', page, re.S)
            self.assertIsNotNone(m, '%s: the line under the map does not stand in the map’s block' % b.slug)
            self.assertEqual(html.unescape(m.group(1)), note['text'], b.slug)
            fills = {f['word']['id'] for f in part['map']['fills']}
            lines = {f['id'] for f in b.facts if f.get('part') == 'range' and not f.get('first_layout')}
            self.assertTrue(fills & set(note['of']), '%s: the line under the map speaks of no fill of the map' % b.slug)
            self.assertTrue(lines & set(note['of']), '%s: the line under the map speaks of no line of the range' % b.slug)
            mine = [n for n in b.notes if n['text'] == note['text']]
            self.assertEqual(len(mine), 1, b.slug)
            self.assertTrue(any(g.startswith('The map, in the words its rule makes of it: ') for g in sections.note_grounds(b, mine[0])), '%s: the reader of the line is not given the map in words' % b.slug)

    def test_the_rule_renders_the_same_drawing_today(self):
        for b, page in pages():
            m = re.search(r'<svg id="map-%s" class="rangemap".*?</svg>' % re.escape(b.slug), page, re.S).group(0)
            frame = map_rule.pick_frame([f['area'] for f in b.bm['fills']])
            self.assertIn('data-frame="%s"' % frame['id'], m, '%s: the frame is not the one the rule picks' % b.slug)
            self.assertEqual(frame['id'], b.frame['id'])


class TheFamily(unittest.TestCase):
    def test_the_parts_keep_one_order_and_are_short(self):
        for b, page in pages():
            face = page.split('<div popover', 1)[0]
            ids = re.findall(r'<section class="part[^"]*" id="([a-z]+)"', face)
            self.assertEqual(ids[0], 'lead', b.slug)
            self.assertEqual(ids[-1], 'sources', b.slug)
            self.assertEqual(ids[:-1], [k for k in sections.ORDER if k in ids], '%s: the parts are not in the one order' % b.slug)
            jump = re.findall(r'<a href="#([a-z]+)" data-label>', re.search(r'<nav class="sx-jump".*?</nav>', face, re.S).group(0))
            self.assertEqual(jump, ids[:-1], '%s: the row of names at the top is not the parts' % b.slug)
            for m in re.finditer(r'<section class="part[^"]*" id="([a-z]+)"[^>]*>(.*?)</section>', face, re.S):
                key, inner = m.group(1), m.group(2)
                self.assertEqual(len(re.findall(r'<h2\b', inner)), 1, '%s %s: one heading' % (b.slug, key))
                if key == 'sources':
                    continue
                n = len(re.findall(r'<li><div>', inner)) if key == 'fun' else inner.count('class="sx-tile') + (1 if key == 'range' else 0)
                self.assertTrue(2 <= n <= (3 if key == 'fun' else 4), '%s %s: %d tiles' % (b.slug, key, n))

    def test_nesting_and_conservation_show_what_they_must(self):
        for b, page in pages():
            parts = {p['part']: p for p in b.spec['parts']}
            if 'nesting' in parts:
                facts = [f for f in b.facts if f.get('part') == 'nesting']
                # a figure of Wikipedia's; where the article has none, a book's or Wikidata's; the name may carry the source's hedge (“Eggs in a clutch, typically”)
                clutch = [f for f in facts if (f.get('label') or '').startswith('Eggs in a clutch')]
                self.assertTrue(clutch and clutch[0]['kind'] in ('fig', 'number', 'word', 'wd', 'wpw') and clutch[0]['refs'], '%s: nesting without the clutch' % b.slug)
                self.assertTrue(any(f['kind'] == 'card' and f['refs'] == ['card:nest'] for f in facts), '%s: nesting without the card’s nest' % b.slug)
                self.assertTrue(any(f['kind'] == 'say' and re.search(r'\b[Ee]ggs?\b', f['shown']) for f in facts), '%s: nesting without a line on the eggs' % b.slug)
                self.assertTrue(any(f['kind'] == 'say' and re.search(r'\b[Nn]est\b', f['shown']) for f in facts), '%s: nesting without a line on the nest' % b.slug)
            self.assertIn('conservation', parts, '%s: no conservation' % b.slug)
            self.assertIn('range', parts, '%s: no map' % b.slug)
            self.assertRegex(page, r'<div class="sx-tile sx-status" data-status="[a-z ]+">', b.slug)

    def test_the_sources_stand_whole_at_the_end_and_at_each_fact(self):
        for b, page in pages():
            face, boxes = page.split('<div popover', 1)[0], page.count('<div popover')
            opened = set(re.findall(r'popovertarget="([^"]+)"', face))
            self.assertEqual(len(opened), boxes, '%s: %d boxes, %d marks that open one' % (b.slug, boxes, len(opened)))
            for f in b.facts:                           # every statement of the face that rests on a source has its mark
                if f['kind'] == 'none' or f.get('other_of'):
                    continue
                self.assertTrue(f['refs'], '%s %s rests on nothing' % (b.slug, f['id']))
            sources = re.search(r'<section class="part p-sources.*?</section>', face, re.S).group(0)
            if any(r.startswith('wp:') for f in b.facts for r in f['refs']):
                self.assertIn(html.escape(b.wp['permalink']), sources)
            if any(r.startswith('wd:') for f in b.facts for r in f['refs']):
                self.assertIn(html.escape(b.wdr['permalink']), sources)


class ThePictures(unittest.TestCase):
    def test_every_picture_was_held_against_its_word_by_a_reader(self):
        """A picture stands under a food word (or beside a heading) only where a reader who saw the picture before the
        word said that it fits or that it is a fair stand-in; where one is a stand-in, a line under the pictures says
        so in words. Read in the page on the disk: the picture by its drawing, the word as shown."""
        icon_of = {v['glyph']: k for k, v in make.ICONS.items()}
        shown = Shown(self)
        for b, page in pages():
            face = page.split('<div popover', 1)[0]
            met = 0
            for group in re.findall(r'<div class="sx-tile sx-food">(.*?)</div>', face, re.S):
                verdicts = []
                for glyph, word in re.findall(r'<li class="tile"><svg[^>]*><path d="([^"]+)"/></svg><span class="word"><span class="st" data-fact="[^"]+">(.*?)</span>', group, re.S):
                    met += 1
                    icon, word = icon_of.get(html.unescape(glyph)), plain(word)
                    shown(icon is not None, '%s: a picture under “%s” is not one of the build’s icons' % (b.slug, word))
                    r = sections.ICON_READINGS.get((icon, word))
                    shown(r is not None and r['verdict'] in ('fits', 'stand-in'),
                          '%s: the picture %s under “%s”: %s' % (b.slug, icon, word, ('a reader said: ' + r['verdict']) if r else 'no reader has held it against the word'))
                    verdicts.append(r['verdict'] if r else '')
                if 'stand-in' in verdicts:
                    shown('<p class="note"' in group, '%s: a stand-in under the food words, and no line under the pictures says so' % b.slug)
            for glyph, title in re.findall(r'<h2><svg class="sx-sign"[^>]*><path d="([^"]+)"/></svg>(.*?)</h2>', face, re.S):
                met += 1
                icon = icon_of.get(html.unescape(glyph))
                usual = [v[0] for v in sections.PARTS.values() if v[1] == icon]
                r = sections.ICON_READINGS.get((icon, usual[0])) if usual else None
                shown(r is not None and r['verdict'] in ('fits', 'stand-in'), '%s: the sign %s beside “%s” has no reader’s “fits” or “stand-in”' % (b.slug, icon, plain(title)))
            # every drawing of an icon on the face is one of those just met: none stands anywhere else
            drawn = sum(face.count('d="%s"' % html.escape(g)) for g in icon_of)
            shown(drawn == met, '%s: %d drawings of icons on the page, %d of them under a food word or beside a heading' % (b.slug, drawn, met))
            self.assertEqual(met, len(b.pictures), '%s: the generator shows %d pictures, the page has %d' % (b.slug, len(b.pictures), met))
        shown.done()


class NothingFromOutside(unittest.TestCase):
    def test_a_page_asks_for_nothing(self):
        for b, page in pages():
            self.assertNotRegex(page, r'<script\b|<link\b|<iframe\b|<object\b|<embed\b|@import|<form\b', b.slug)
            for src in re.findall(r'\bsrc="([^"]*)"', page):
                self.assertTrue(src.startswith('data:'), '%s: a file is asked for: %s' % (b.slug, src[:60]))
            for u in re.findall(r'url\(([^)]*)\)', page):
                self.assertTrue(u.strip('\'"').startswith('data:'), '%s: the style asks for %s' % (b.slug, u[:60]))

    def test_links_go_only_to_the_listed_hosts(self):
        for b, page in pages():
            for href in re.findall(r'\bhref="([^"]*)"', page):
                if href.startswith('#'):
                    continue
                m = re.match(r'https://([^/]+)/', href)
                self.assertIsNotNone(m, '%s: a link that is no https address: %s' % (b.slug, href))
                self.assertIn(m.group(1), HOSTS, '%s: a link to a host that is not listed: %s' % (b.slug, href))

    def test_the_cornell_labs_sites_are_links_and_nothing_more(self):
        entry_of = sections.LINKS['birds']
        for b, page in pages():
            e = entry_of[b.name]
            want = {'https://ebird.org/species/' + e['e']} | ({'https://www.allaboutbirds.org/guide/' + e['a']} if e.get('a') else set())
            got = {h for h in re.findall(r'\bhref="([^"]*)"', page) if re.search(r'ebird\.org|allaboutbirds\.org|birdsoftheworld\.org|cornell\.edu|macaulaylibrary', h)}
            self.assertEqual(got, want, '%s: the links to the Cornell Lab’s sites are not the live site’s' % b.slug)
            nav = re.search(r'<nav class="sx-links".*?</nav>', page, re.S).group(0)
            # the page's words outside the links, each element's apart (a title that ends in “life” before a name that begins with “Birds” is not “eBird”)
            rest = first.norm(html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(sup|style|script)\b.*?</\1>', ' ', page.replace(nav, ''), flags=re.S))))
            for name in CORNELL:
                self.assertNotRegex(rest, r'\b%s\b' % re.escape(name), '%s: “%s” stands outside the links' % (b.slug, name))
            for r in rows('FACTS.tsv'):
                if r['bird'] == b.name:
                    self.assertIn(r['source_kind'], ('wikipedia', 'wikidata', 'book', 'card', 'none'), '%s %s: a source of no listed kind' % (b.slug, r['fact']))
        for rel, listed in sections.SOURCES.items():
            self.assertRegex(listed['url'], r'^https://(en\.wikipedia\.org/wiki/|www\.wikidata\.org/)', '%s was fetched from a host that is not listed' % rel)

    def test_no_word_of_the_workshop_on_a_page_or_in_the_record(self):
        """No path of a machine, and no word of the list NOT_ON_A_PAGE names, on a page or in its record."""
        bad, shown = not_wanted(), Shown(self)
        texts = [(b.slug, re.sub(r'data:[a-z/+-]+;base64,[A-Za-z0-9+/=]+', '', page)) for b, page in pages()]
        texts += [(name, slurp(os.path.join(OUT, name))) for name in ('FACTS.tsv', 'PAGE-TEXTS.tsv')]
        for name, text in texts:
            m = bad.search(text)
            shown(m is None, '%s: %r' % (name, m and text[max(0, m.start() - 40):m.end() + 20]))
        shown.done()


if __name__ == '__main__':
    unittest.main(verbosity=1)
