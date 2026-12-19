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
  the family    the parts keep the one order, each has a heading and one to four tiles; a part that a page is
                without shows its heading and one fixed line in its place, and nothing else; nesting shows eggs, the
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
import batch_landed  # noqa: E402  (what the fixed line of a part that is not written adds to a page that landed without it)
import overlap  # noqa: E402
import sections_readings  # noqa: E402
import sections_texts  # noqa: E402
import wikidata_entity  # noqa: E402
import ties  # noqa: E402
import wikipedia_read  # noqa: E402
from proof import prove_file  # noqa: E402

OUT = sections.out_dir()
SRC = sections.SOURCES_DIR
map_rule = sections.map_rule
first.MARKS = tuple(first.MARKS) + ('data-licence',)          # the mark of a block of Wikipedia's own words
TEXT_MARKS = tuple(first.TEXT_MARKS) + ('data-licence',)
HOSTS = {'en.wikipedia.org', 'www.wikidata.org', 'creativecommons.org', 'archive.org', 'ebird.org', 'www.allaboutbirds.org', 'genomics.senescence.info'}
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
# A page of this many statements or more is a full page: until 9 Dec 2026 no page had fewer. The floor of five titles and
# names in a spec was set by a full page's shape and is asked of a full page alone (least_titles); a thinner page gives
# what it has, and every page the title of its lead. No page is refused for the number itself.
FULL_FROM = 26
A_SENTENCE_FROM = overlap.A_SENTENCE_FROM                       # a sentence of this many words or more is looked for whole on the page
# The one fixed line of a part that is not written, as its words were agreed on 9 Dec 2026: their SHA-256. The words
# themselves are the generator's one constant (sections.UNWRITTEN); a change of them is a change of this line too.
UNWRITTEN_SHA256 = '94e8c21857dcde07ba674cb9848ade05acf56d7287dbf1ed461cb53654374473'
# Words of promise. No page says of a part that is missing that it will come.
PROMISE = re.compile(r'\bTBD\b|\bto be (?:written|added|announced|done)\b|\bcoming soon\b|\bcheck back\b|\bstay tuned\b|\bwork in progress\b|\bplaceholder\b'
                     r'|\bwill be (?:written|added)\b', re.I)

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
    references and what is hidden taken out, tags dropped, entities read, spaces made one. The markup is read by a
    parser (tools/overlap.py: plain), not by a pattern: a tag ends where the markup ends it."""
    return first.norm(overlap.plain(markup))


# the list of what the book names and the map does not draw, in the box “About this map”: its heading and its items
NOT_DRAWN_LIST = re.compile(r'<p class="kicker" data-label>Named in the book, not drawn</p><ul>((?:<li>(?:(?!</?ul>).)*?</li>)+)</ul>', re.S)


def card_words(card, key):
    """What a page shows for a value of the card: the card's own word. One case has fixed words: the nest of a card of
    another kind than a bird card (the data names the kind), which prints no nest type; “the nest is: none” would read as
    a word about the bird."""
    if key == 'nest' and card.get('card_type') and str(card[key]) == 'none':
        return 'The game card prints no nest type.'
    return str(card[key])


def names_of_the_lab_in(text, common):
    """The names of the Cornell Lab's sites and tools (CORNELL) that stand as words in a text: the words of a page outside
    its links. One of those names is also a bird's: on the page of the bird whose English name on its card is that very
    word (the Merlin), the word is the bird's own name and is passed. On every other page it is named as before."""
    return [name for name in CORNELL if name != common and re.search(r'\b%s\b' % re.escape(name), text)]


def look_for_whole(slug, sentences, text, show):
    """Looks for every sentence of the pinned article that has A_SENTENCE_FROM words or more, whole, in the words of a page
    (run_of_words of what stands outside the marked blocks), and tells `show` of each: true when it does not stand there.
    The places of the sentences it looked for, in the article's order."""
    looked = []
    for sid, s in sentences.items():
        if len(overlap.words(s['text'])) < A_SENTENCE_FROM:
            continue
        looked.append(sid)
        show(run_of_words(s['text']) not in text, '%s: the sentence %s of Wikipedia stands whole on the page: “%s …”' % (slug, sid, ' '.join(s['text'].split()[:4])))
    return looked


def not_all_looked_for(slug, sentences, looked):
    """None when every sentence of the pinned article that has A_SENTENCE_FROM words or more was looked for, and there was
    one; else the sentence that says what was not. The count is taken a second time, by the tool that the pin's line uses
    (tools/overlap.py: sentences_from). An article may be short: a page is held to every sentence its article has, and
    not to a number of them."""
    want = overlap.sentences_from(sentences, A_SENTENCE_FROM)
    if not want:
        return '%s: the pinned article has no sentence of %d words or more: nothing was looked for, and the page is not held against its article' % (slug, A_SENTENCE_FROM)
    over = [sid for sid in want if sid not in looked]
    if over or len(looked) != len(want):
        return '%s: %d sentences of the pinned article have %d words or more, and %d were looked for; passed over: %s' % (
            slug, len(want), A_SENTENCE_FROM, len(looked), ', '.join(over) or 'none, and one was looked for twice or is none of them')
    return None


def raw_item(b, ref='wd:'):
    """(the reading, the entity as the pinned bytes have it, the words of its item page) of the item a statement of
    Wikidata's is read in: the page's item; for a bird taken by its row of the list of ties, the item the row names
    for the status when the statement is the status."""
    wd, files = b.wd_of(ref[3:])
    return wd, json.loads(slurp(os.path.join(SRC, files[0])))['entities'][wd['item']], wikidata_entity.labels_of(slurp(os.path.join(SRC, files[1])))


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


# ---- names that are left out of the measure of five words in a row, each in its own place and nowhere else ----
# A book's title, as the list of works gives it, stands in every citation of that book; the article's title stands
# in every citation of the article; the card's name stands at the head of the page. Each is a name, set by its
# source and not by a writer, and a sentence of the article that names the same book or the bird shares its words
# by need. So the two measures of five words in a row leave out: the title of a work in a text that cites that work
# (data-source="<the work>"), the article's title in a text that cites the article (data-source="wikipedia"), and
# the card's name where the page prints it as the bird's name (data-card="common", and the page's <title>). The
# same words anywhere else on the page (a line, a note, a box, another source's citation) are measured as before,
# and so is everything else a citation holds.
LEFT_OUT = 'zqnameleftoutqz'          # stands where a name was left out: a word no article has, so that no row of words runs across the place


def name_left_out(b, mark, key):
    """The name that is left out of the measure in a text of this mark and key, or None."""
    if mark == 'data-card' and key == 'common':
        return b.data['common']
    if mark == 'data-source' and key == 'wikipedia':
        return b.wp['title']
    if mark == 'data-source' and key in make.WORKS:
        return make.WORKS[key]['title']
    return None


def text_measured(b, r):
    """The text of a row of PAGE-TEXTS.tsv as the measure of five words in a row takes it: the name of its place left out."""
    name = name_left_out(b, r['mark'], r['key'])
    return r['text'].replace(name, ' %s ' % LEFT_OUT) if name else r['text']


def page_measured(b, page):
    """The page as the count of Wikipedia's words takes it: the same names left out, each in its own place and nowhere else."""
    page = page.replace('<title>%s: ' % html.escape(b.data['common']), '<title>%s: ' % LEFT_OUT, 1)
    marked = list(re.finditer(r'<(\w+)\b[^>]*? (data-card|data-source)="([^"]*)"[^>]*>', page))
    for m in reversed(marked):                        # from the last to the first, so that the places before it stay where they are
        name = name_left_out(b, m.group(2), html.unescape(m.group(3)))
        end = page.find('</%s>' % m.group(1), m.end())
        if name and end >= 0:
            page = page[:m.end()] + page[m.end():end].replace(html.escape(name), ' %s ' % LEFT_OUT) + page[end:]
    return page


# ---- the one line that is left out of the count of Wikipedia's words on a page, there and nowhere else ----
# In the box of a statement of Wikidata's the generator prints what the statement's reference names (sections.py,
# wd_ref_line: “Wikidata names its source: …”; the words are tools/wikidata_entity.py's reference_words, read in the
# pinned data of the item). They are Wikidata's label of a source, shown as Wikidata's, and set by no writer; an
# article that names the same work shares the words by need. The count of the words of a page that stand in rows a
# sentence of the article has too (test_the_words_of_wikipedias_on_a_page_are_few, its second count) leaves them
# out: the words of the reference alone, in the element the generator marked with the statement's own key
# (data-wd="wd:…"), and only where that element's text is, letter for letter, the line the generator makes for that
# statement of the bird's. The rows are found on the whole page as before, so that every other word is counted as it
# was: the box's other lines, the line's neighbours, the same words in a line or a note of the page, and a line that
# merely begins with the generator's words. No other measure leaves the line out.
SOURCE_LINE = ('zqsourcelinebeginsqz', 'zqsourcelineendsqz')         # stand before and after the words that are left out, while they are told from the page's other words; no article has either


def source_lines(b):
    """{the key of a statement of Wikidata's that a line of the page rests on: (the line the generator prints from its
    reference, the words of the reference in that line)}; a statement that names no source of its own has no such line."""
    out = {}
    for f in b.facts:
        for ref in f['refs']:
            if ref.startswith('wd:'):
                st = b.entry(ref)['st']
                words = wikidata_entity.reference_words(st) if st['referenced'] and not st.get('imported_only') else ''
                line = b.wd_ref_line(st)
                if words and line.endswith(words + '.'):
                    out[ref] = (line, words)
    return out


def source_line_words_in_rows(b, page, sentences, row=overlap.RUN_LIMIT):
    """How many of the words that words_in_rows_of_wikipedias counts on a page are words of a statement's reference, in
    the line the generator printed them in. `page` is the page as the count takes it (page_measured)."""
    lines = source_lines(b)

    def told(m):
        key, text = html.unescape(m.group(3)), html.unescape(m.group(4))
        line, words = lines.get(key, ('', ''))
        if not line or text != line:
            return m.group(0)
        return ''.join([m.group(1), html.escape(line[:-len(words) - 1]), ' %s ' % SOURCE_LINE[0], html.escape(words), ' %s ' % SOURCE_LINE[1], '.', m.group(5)])
    told_apart = re.sub(r'(<(\w+)\b[^<>]*? data-wd="(wd:[^"]*)"[^<>]*>)([^<]*)(</\2>)', told, page)
    w, inside, at = [], [], False
    for x in overlap.words(sections.page_text(told_apart)):
        if x in SOURCE_LINE:
            at = x == SOURCE_LINE[0]
        else:
            w.append(x)
            inside.append(at)
    if w != overlap.words(sections.page_text(page)):
        raise AssertionError('%s: the words of the page are other words once the lines of Wikidata’s sources are told from the rest' % b.slug)
    rows_of = set()
    for s in sentences:
        ws = overlap.words(s)
        rows_of.update(tuple(ws[i:i + row]) for i in range(len(ws) - row + 1))
    marked = [False] * len(w)
    for i in range(len(w) - row + 1):
        if tuple(w[i:i + row]) in rows_of:
            marked[i:i + row] = [True] * row
    if sum(marked) != words_in_rows_of_wikipedias(sections.page_text(page), sentences, row)[0]:
        raise AssertionError('%s: the rows of Wikipedia’s words are found otherwise here than the count finds them' % b.slug)
    return sum(1 for m, i in zip(marked, inside) if m and i)


def counted_on_the_page(b, page, sentences):
    """The second count of the measure of Wikipedia's own words on a page: (the words of the page that stand in rows of
    five words or more which a sentence of the article has too, the names left out and the words of Wikidata's sources
    in their own lines left out; the rows; how many words were left out in those lines)."""
    in_rows, which = words_in_rows_of_wikipedias(sections.page_text(page_measured(b, page)), sentences)
    left = source_line_words_in_rows(b, page_measured(b, page), sentences)
    return in_rows - left, which, left


def titles_and_names(b):
    """Every string a spec gives as a title, a name or a note: (the key it stands under, the string)."""
    found = []

    def walk(node):
        if isinstance(node, dict):
            key = node['card'].get('card') if isinstance(node.get('card'), dict) else None
            fixed = key in b.data['card'] and card_words(b.data['card'], key) != str(b.data['card'][key])
            for k, v in node.items():
                if k == 'label' and fixed:
                    continue                # fixed words stand in this label's place (a card that prints no nest type): it is not on the page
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


def least_titles(b):
    """The fewest titles and names a spec gives: five on a page of %d statements or more, which every page was until
    9 Dec 2026; one on a thinner page, which gives what it has. Such a page may be three parts, and it may be nine
    parts of plain lines under the title of its lead alone: neither the number of its parts nor that of its lines
    says how many titles it has.""" % FULL_FROM
    return 5 if len(b.facts) >= FULL_FROM else 1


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


def rests_on_a_book(b):
    """Does a statement of the page rest on a passage of a book?"""
    return any(not (r[:3] in ('wp:', 'wd:', 'ds:') or r.startswith('card:')) for f in b.facts for r in f['refs'])


def dataset_labels():
    """The fixed words that a line of a data set brings onto a page under the mark of a label (the small title of its box,
    the line on the references, the words of its links): approved in the module's own list, dataset/anage-words-approved.txt,
    and not a second time among the build's labels. Empty where no page built shows such a line."""
    built()
    return sections.dataset_labels()


def the_range(b):
    return next((p for p in b.spec['parts'] if p['part'] == 'range'), None)


def with_map(b):
    """Has the page a map? (A page whose article names no land of the map's set has a Range with lines and none: B1.)"""
    p = the_range(b)
    return bool(p and sections.has_map(p))


def licence_note(b):
    """The line of the sources that says which words are under which licence, as this page must have it."""
    return (sections.LICENCE_NOTE if rests_on_a_book(b) else sections.LICENCE_NOTE_NO_BOOK)[b.cc_blocks > 0]


def data_reader(name):
    """The proved data of a bird read anew from its file, with make.py's own reader of an entry and nothing of a page."""
    r = make.Bird.__new__(make.Bird)
    r.name = name
    r.data = make.read_json(os.path.join(WS, 'data', name + '.json'))
    r.items = {i['id']: i for i in r.data['items']}
    r.headings = {h['id']: h for h in r.data['headings']}
    return r


def landed():
    """{file of sections/: SHA-256} of every page that has landed, and of its map's list: the twenty first, then one list a
    batch (page/sections/landed/*.sha256, lines as sha256sum writes them)."""
    out = {}
    folder = os.path.join(HERE, 'sections', 'landed')
    for name in sorted(os.listdir(folder)):
        if name.endswith('.sha256'):
            for line in slurp(os.path.join(folder, name)).split('\n'):
                if line.strip():
                    digest, rel = line.split('  ', 1)
                    if out.get(rel, digest) != digest:
                        raise AssertionError('%s is listed twice in page/sections/landed/, with two hashes' % rel)
                    out[rel] = digest
    return out


def boxes_of(page):
    """{id: the box} for every box of a page (the elements with the attribute popover), as the bytes have them."""
    out = {}
    for piece in page.split('<div popover ')[1:]:
        out[re.match(r'id="([^"]+)"', piece).group(1)] = '<div popover ' + piece.split('</body>')[0]
    return out


def parts_not_written(spec):
    """The parts of the one order that a spec is without: each shows the fixed line in its place. A part that stands as
    one with another (the other part's "with") is not among them."""
    keys = [p['part'] for p in spec['parts']]
    joined = [k for p in spec['parts'] for k in p.get('with', [])]
    return [k for k in sections.ORDER if k not in keys and k not in joined]


def line_faults(slug, spec, page, sheet):
    """What is wrong with the fixed line of the parts that are not written, on one page: a list of sentences, empty when
    nothing is. `sheet` is the text of the sheet of the line's look. Read in the page's markup and in the spec alone."""
    bad = []

    def show(ok, words):
        if not ok:
            bad.append(words)
    face = page.split('<div popover', 1)[0]
    keys = [p['part'] for p in spec['parts']]
    joined = [k for p in spec['parts'] for k in p.get('with', [])]
    want = parts_not_written(spec)
    line = sections.E(sections.UNWRITTEN)
    show(not set(want) & set(sections.ALWAYS), '%s: the page is without a part that stands on every page' % slug)
    show(not set(joined) & set(keys) and len(joined) == len(set(joined)), '%s: a part stands by itself and as one with another' % slug)
    got = []
    for cls, key, marks, inner in re.findall(r'<section class="(part[^"]*)" id="([a-z]+)"([^>]*)>(.*?)</section>', face, re.S):
        if 'sx-unwritten' in cls.split() or 'data-unwritten' in marks or line in inner:
            got.append(key)
            if key in keys or key in joined or key == 'sources':
                show(False, '%s: the part “%s” stands, and shows the fixed line or its mark' % (slug, key))        # (what else is wrong with it is not said: it is no place for the line)
                continue
            show(inner == '<h2 data-label>%s</h2><p class="sx-unwritten-line"><span data-label>%s</span></p>' % (sections.E(sections.PARTS[key][0]), line),
                 '%s: the part “%s” is not written, and holds something else than its heading and the fixed line' % (slug, key))
            show(marks == ' data-unwritten="%s" data-propose="%s"' % (key, sections.E(sections.PROPOSE['form'])) and 'sx-unwritten' in cls.split(),
                 '%s: the part “%s” is not written, and does not carry the marks of such a part, and no other' % (slug, key))
    show([k for k in got if k in want] == want, '%s: the parts that show the fixed line are %s; the page is without %s' % (slug, ', '.join(got) or 'none', ', '.join(want) or 'none'))
    show(page.count(line) == len(want), '%s: the fixed line stands %d times, for %d parts that are not written' % (slug, page.count(line), len(want)))
    show(page.count(sheet) == (1 if want else 0), '%s: the sheet of the fixed line is carried %d times by a page that shows the line %d times' % (slug, page.count(sheet), len(want)))
    show(sections.PROPOSE['address'] not in page and '/issues' not in page and not re.search(r'href="[^"]*github\.com', page),
         '%s: the page holds the address of the form, or a link to its host; the site’s frame adds the link' % slug)
    promise = PROMISE.search(first.norm(plain(face)))
    show(not promise, '%s: a word of promise on the page: “%s”' % (slug, promise.group(0) if promise else ''))
    return bad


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

    def test_a_landed_page_is_the_bytes_that_landed(self):
        """A page that has landed does not change when another bird is built: the generator makes it today as the very bytes
        that landed, and so its map's list. The twenty stand in page/sections/landed/000-the-twenty.sha256; each batch adds
        a list of its own (tools/batch_landed.py). Held for every landed page that is among the pages built (all of them,
        without SECTIONS_ONLY), in what the generator makes and in the file on the disk."""
        want = landed()
        twenty = [l for l in slurp(os.path.join(HERE, 'sections', 'landed', '000-the-twenty.sha256')).split('\n') if l.strip()]
        self.assertEqual((len(twenty), sum(1 for l in twenty if l.endswith('.html'))), (40, 20), 'the list of the twenty: twenty pages and their twenty lists for the map')
        show, held = Shown(self), 0
        for b, page in built():
            rel = 'sections/%s.html' % b.slug
            if b.first:
                show(rel in want, '%s is one of the twenty and is not on the list of what landed' % rel)
            if rel not in want:
                continue
            held += 1
            # A page that landed on a build that shows the fixed line landed with the line in it (tools/batch_landed.py write
            # lists a page by all of its bytes): it is held to those bytes, whole. A page that landed before the line was shown,
            # without a part of the one order, shows the line in that part's place today: it is held to the bytes that landed
            # with what the line adds taken out, and to nothing more than that. The file on the disk is held the same way
            # below, and so is tools/batch_landed.py check. Either way the parts that show the line are the parts the page is
            # without, and no other.
            was, parts = batch_landed.without_the_line(page)
            self.assertEqual(parts, b.unwritten, '%s: the parts that show the fixed line are not the ones the page is without' % rel)
            whole = hashlib.sha256(page.encode('utf-8')).hexdigest() == want[rel]
            but_for_the_line = hashlib.sha256(was.encode('utf-8')).hexdigest() == want[rel]
            show(whole or but_for_the_line, '%s: the generator does not make the bytes that landed%s' % (
                rel, ' (neither whole, nor with the fixed line of %s taken out)' % ', '.join(parts) if parts else ''))
            show(sha(page_path(b)) == want[rel] or bool(parts and batch_landed.landed_but_for_the_line(page_path(b), want[rel]) == parts),
                 '%s: the file is not the bytes that landed' % rel)
            rel = 'sections/map/%s.json' % b.name
            if b.bm is not None:
                made = (json.dumps(b.bm, indent=1, ensure_ascii=False) + '\n').encode('utf-8')
                show(hashlib.sha256(made).hexdigest() == want.get(rel), '%s: the generator does not make the list that landed' % rel)
                show(sha(os.path.join(OUT, rel)) == want.get(rel), '%s: the file is not the list that landed' % rel)
        if not os.environ.get('SECTIONS_ONLY'):
            self.assertGreaterEqual(held, 20)
            missing = sorted(rel for rel in want if rel.endswith('.html') and rel not in {'sections/%s.html' % b.slug for b, _ in built()})
            show(not missing, 'landed pages that the build no longer makes: %s' % ', '.join(missing))
        show.done()

    def test_a_bird_without_a_first_page_is_set_up_as_one_with(self):
        """A bird after the twenty has no page in the first layout. What make.py's own set-up gives a bird is given to it by
        sections.py: the same names, read here from one of the twenty set up by make.py alone. Its names are its card's, its
        slug is made of the card's name, no two pages share a slug, and its books are those its statements rest on."""
        one = next((b for b, _ in built() if b.first), None)
        if one is not None:
            plain_one = set(vars(make.Bird(one.name)))
            for b, _ in built():
                if not b.first:
                    self.assertEqual(sorted(plain_one - set(vars(b))), [], '%s: not set up with everything make.py gives a bird' % b.slug)
        slugs = [b.slug for b, _ in built()]
        self.assertEqual(len(slugs), len(set(slugs)), 'two pages share a slug')
        for b, _ in built():
            # (the one way; for a page that has landed under the name the old way gave it, that name: sections.name_of_page)
            self.assertEqual(b.slug, sections.name_of_page(b.data['common']), '%s: the slug is not made of the card’s name' % b.name)
            self.assertEqual((b.spec['bird'], b.data['scientific']), (b.name, b.name))
            if not b.first:
                self.assertEqual(b.spec['name'].lower(), b.data['common'].lower(), '%s: the spec’s name is not the card’s' % b.slug)
                used = []
                for f in b.facts:
                    for r in f['refs']:
                        if not (r[:3] in ('wp:', 'wd:', 'ds:') or r.startswith('card:')):
                            w = make.work_of(b.entry(r)['volume'])
                            used += [w] if w not in used else []
                self.assertEqual(b.spec['works'], used, '%s: the page’s books are not those its statements rest on' % b.slug)
                self.assertFalse(os.path.exists(os.path.join(HERE, 'specs', b.name + '.json')))

    def test_the_fixed_lines_of_this_build_are_the_ones_a_reader_read(self):
        """The fixed lines that came with the build of 6 Dec 2026 (the licence line in its four forms, the words of a map that
        rests on no book, the note where Wikidata gives no status with a reference) were read once by a second reader, each
        against a plain account of what the generator does. The record (sections/fixed-lines.json) holds each line's SHA-256:
        red when the generator's line is another, when a line of them has no reading, or when a verdict that is not “true”
        stands without the reason why the line is kept."""
        doc = json.loads(slurp(os.path.join(HERE, 'sections', 'fixed-lines.json')))
        read = {l['sha256']: l for l in doc['lines']}
        lines = (list(sections.LICENCE_NOTE.values()) + list(sections.LICENCE_NOTE_NO_BOOK.values()) + list(sections.MAP_WITHOUT_A_BOOK.values())
                 + [sections.MAP_LINE_WIKIPEDIA_ALONE, sections.NO_STATUS, sections.NO_STATUS_FROM])
        self.assertEqual(len(lines), 11)
        # the build of 7 Dec 2026: the fixed words of a bird taken by its row of the list of ties (the names stand as “%s”)
        lines += list(sections.TIE_WORDS.values()) + [sections.WD_LINE_TIED]
        self.assertEqual(len(lines), 19)
        for line in lines:
            got = read.get(hashlib.sha256(line.encode('utf-8')).hexdigest())
            self.assertIsNotNone(got, 'no reader has read the fixed line “%s” as it stands' % line[:80])
            self.assertEqual(got['line'], line)
            self.assertTrue(got['verdict'] == 'true' or len(got.get('kept', '')) > 80, 'the reader’s word on “%s” is “%s”, and no reason says why it is kept' % (line[:80], got['verdict']))
        self.assertEqual(len(read), len(lines), 'the record holds a line the generator does not write')

    def test_a_page_has_the_least_a_page_must_have(self):
        """A thin page is built and shown (9 Dec 2026): no number of statements is asked of a page. What a page must have is
        the lead and one more part, each holding a statement that rests on a pinned source: a sentence of the pinned
        article, a statement of the pinned item, a passage of a book. What the game card prints does not count, and neither
        does a note of what was looked for and not found. The generator refuses a page with less, and the bird is set
        aside and listed. Counted here in the record, and not asked of the generator."""
        self.assertFalse(hasattr(sections, 'FEWEST_STATEMENTS'), 'the generator holds a least number of statements again')
        record = rows('FACTS.tsv')
        for b, _ in built():
            pinned = {r['part'] for r in record if r['bird'] == b.name and r['kind'] != 'none' and r['source_kind'] not in ('card', 'none', '')}
            self.assertIn('lead', pinned, '%s: the lead holds no statement that rests on a pinned source' % b.slug)
            self.assertGreaterEqual(len(pinned - {'lead', 'sources'}), 1, '%s: no part but the lead holds a statement that rests on a pinned source' % b.slug)

    def test_every_row_of_the_sheet_for_translation_stands_on_its_page(self):
        """Note 14 of the second reading of the seventeen. The sheet for translation is made of what a page shows: every row
        of it (tools/sections_texts.py), statement, label or other text, stands in the page on the disk. (Before, the box of
        a note “not shown” left the label “Read for it, and not found” on the list of four pages that do not show it.)"""
        show, n = Shown(self), 0
        for b, page in pages():
            text = first.norm(plain(page))
            alts = ({first.norm(html.unescape(a)) for a in re.findall(r'\b(?:alt|aria-label)="([^"]*)"', page)}
                    | {first.norm(plain(t)) for t in re.findall(r'<title[^>]*>(.*?)</title>', page, re.S)})     # what a page says and does not print
            for r in sections_texts.rows_of(b):
                n += 1
                show(first.norm(r['text']) in text or first.norm(r['text']) in alts, '%s: a row of the sheet (%s %s) is not on the page: “%s”' % (b.slug, r['mark'], r['key'], r['text'][:70]))
        # every page gives the sheet its statements and, beside them, its labels and its other texts (a thin page fewer of each)
        self.assertGreater(n, sum(len(b.facts) + 20 for b, _ in pages()))
        show.done()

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
        approved = set(slurp(os.path.join(HERE, 'sections', 'labels-approved.txt')).split('\n')) | dataset_labels()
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
            self.assertNotIn('book', sections.LICENCE_NOTE_NO_BOOK[with_block])     # a page that rests on no book says nothing of a book's words
            for line in (sections.LICENCE_NOTE[with_block], sections.LICENCE_NOTE_NO_BOOK[with_block]):
                # the four places where Wikipedia's quoted words stand (note 19 of the second reading of the seventeen)
                self.assertIn('quoted behind an “i”, in the map’s legend, under a food picture or as a figure', line)
        for b, page in pages():
            self.assertEqual(sections.BOOKS_OWN_WORDS in first.norm(plain(page)), rests_on_a_book(b), '%s: the line on a book’s own words' % b.slug)
            self.assertIn(licence_note(b), first.norm(plain(page)), b.slug)

    def test_every_label_is_approved(self):
        approved = set(slurp(os.path.join(HERE, 'sections', 'labels-approved.txt')).split('\n')) | dataset_labels()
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
            # a page whose figures stand on no ruler has no bar (a thin page with one figure: the eggs of a clutch)
            self.assertTrue(p.bars or not b.figs or '"ruler"' not in json.dumps(b.spec['parts']), '%s shows figures on a ruler and no bar' % b.slug)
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
            if r['source_kind'] == 'dataset':       # the archive of a data set lies in no folder of the build: the test of its lines holds it to the pin
                continue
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
                show(overlap.stands_plain(s['text'], words), '%s: the sentence %s does not stand in the pinned bytes as plain words' % (who, r['entry']))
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
                show(any(re.search(r'(?<![A-Za-z])%s(?![A-Za-z])' % re.escape(u), f['stands']) for u in sections.unit_words(f['unit'], b)),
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
                    entity, labels = raw_item(b, ref)[1:]            # the item the statement is read in (a tied bird's status: the item its row names)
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

    def test_every_line_of_a_data_set_is_made_of_the_pinned_cells_by_a_pattern_that_was_read(self):
        """A line that rests on a row of an open data set (kind `ds`; the folder dataset/) is written by nobody: a fixed
        pattern makes it of the cells of the bird's row in the pinned archive. Held here for every such line:
        the record's lines are what the module's own check holds (dataset/anage_record.py, problems: the release, the row,
        the column, the part, the cells, a person named as a source, the line, a second unit in brackets), read against
        the archive itself; the page shows the line once, as a line of text, letter for letter as the rule makes it
        today; its box ends with the five texts of the rule in their order (the small title, the cells, the line on the
        references, the release with its licence, the two links); the top of the page names the data set among its sources;
        and **the line's pattern was read true on the words it has today** (dataset/anage-patterns-read.json): while a
        pattern is unread, or its words have changed since, no page shows a line made by it.
        The archive lies in no folder of the build: ANAGE_ARCHIVE names its place, and the generator refuses a page with
        such a line without it, or with another file than the pinned one. A run whose pages show no such line asks for
        neither the archive nor the folder."""
        record = [r for r in rows('FACTS.tsv') if r['source_kind'] == 'dataset' or r['kind'] == 'ds' or r['entry'].startswith('ds:')]
        if not record and not any(f['kind'] == 'ds' for b, _ in built() for f in b.facts):
            return
        show, d = Shown(self), sections.dataset()
        rule, kept, pin = d['rule'], d['record'], d['pin']
        read = kept.readings()                          # the readings as the file has them today
        for bad in kept.problems(record, d['table'], pin, read):
            show(False, '%s %s: the record does not hold (%s): %s' % (bad['bird'], bad['fact'], bad['word'], bad['says']))
        approved = set(slurp(os.path.join(sections.DATASET, 'anage-words-approved.txt')).split('\n'))
        show(sections.dataset_labels() <= approved, 'a fixed word of the box or of the credit is not on the module’s approved list (dataset/anage-words-approved.txt)')
        for b, page in pages():
            lines = [f for f in b.facts if f['kind'] == 'ds']
            mine = [r for r in record if r['bird'] == b.name]
            show(sorted((r['fact'], r['entry']) for r in mine) == sorted((f['id'], ref) for f in lines for ref in f['refs']),
                 '%s: the record’s lines of the data set are not those of the page’s statements' % b.slug)
            face, boxes = page.split('<div popover', 1)[0], page.split('<div popover')[1:]
            show(('<span data-source="from">%s</span>' % html.escape(rule.SOURCES_LINK) in face) == bool(lines), '%s: the top of the page names the data set among '
                 'its sources exactly where a line rests on it' % b.slug)
            show(('data-source="anage"' in page) == bool(lines), '%s: a page without a line of the data set names it' % b.slug)
            for f in lines:
                who = '%s %s' % (b.slug, f['id'])
                e = b.entry(f['refs'][0])
                made, want = e['made'], rule.box(e['made'], e['row'], pin)
                show(f['shown'] == made['line'] and page.count('data-fact="%s"' % f['id']) == 1
                     and face.count('<span class="st" data-fact="%s">%s</span>' % (f['id'], html.escape(made['line']))) == 1,
                     '%s: the page does not show the line once, as a line of text, letter for letter as the rule makes it: “%s”' % (who, made['line']))
                show(kept.read_true(made['pattern'], read), '%s: the pattern “%s” has no verdict “true” on the words it has today (dataset/anage-patterns-read.json): '
                     'a page shows no line of a pattern that was not read' % (who, made['pattern']))
                box = [x for x in boxes if x.startswith(' id="p-%s-%s"' % (b.slug, f['id']))]
                show(len(box) == 1, '%s: the line has no box of its own' % who)
                if len(box) != 1:
                    continue
                said, tight = plain('<div popover' + box[0]), lambda words: re.sub(r'\s+', '', first.norm(words))
                show(tight(said).endswith(tight(' '.join(words for _, words, _ in want))), '%s: the box does not end with the texts of the rule in their order (the small title, '
                     'the cells, the line on the references, the release with its licence, the two links): “…%s”' % (who, said[-260:]))
                show('data-passage="%s"' % html.escape(f['refs'][0]) in box[0], '%s: the cells of the box do not carry the mark of their place in the data set' % who)
                show(re.findall(r'<a href="([^"]*)"', box[0]) == [html.escape(address) for _, _, address in want if address], '%s: the box does not link the two '
                     'addresses the pin names, and those alone' % who)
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
            for f in b.facts:
                for ref in f['refs']:
                    if not (ref.startswith('wd:') and ref[3:].partition(':')[0] in sections.WD_COUNTS):
                        continue
                    seen += 1
                    st = b.entry(ref)['st']
                    entity = raw_item(b, ref)[1]
                    raw = [c for c in entity['claims'].get(st['property_id'], []) if c['id'] == st['statement']]
                    show(len(raw) == 1, '%s %s: the entity data has no statement %s' % (b.slug, f['id'], st['statement']))
                    for c in raw:
                        amount = c['mainsnak']['datavalue']['value']['amount']
                        show(float(amount) == int(float(amount)), '%s %s: Wikidata’s “%s” is %s, no whole number, and the page shows it as a count' % (b.slug, f['id'], st['property'], amount))
        show.done()

    def test_the_status_is_wikidatas_with_the_year_of_its_reference(self):
        for b, page in pages():
            status = [f for f in b.facts if f['kind'] == 'wd' and f.get('wd') == 'P141']
            wd, entity, labels = raw_item(b, 'wd:P141')      # the bytes of the item the status is read in, read without the reader tool
            claims = [c for c in entity['claims'].get('P141', []) if c.get('rank') != 'deprecated']
            best = [c for c in claims if c['rank'] == 'preferred'] or claims
            if not (len(best) == 1 and best[0].get('references')):
                # B5: the item has no status with a reference. The Conservation part says so, as a thing looked for and not found,
                # in the fixed words; the page shows no status and none of its own lines states one.
                none = [f for f in b.facts if f['kind'] == 'none' and f.get('what') == 'status']
                self.assertEqual((len(status), len(none)), (0, 1), '%s: the item has no status with a reference; the page says so once and shows none' % b.slug)
                self.assertEqual((none[0]['shown'], none[0]['part']), (sections.NO_STATUS, 'conservation'), b.slug)
                # which of the three it is, read in the item's own bytes: a statement that names no source; statements that are each of the rank “deprecated”; none
                how = 'bare' if best else 'deprecated' if entity['claims'].get('P141') else 'none'
                self.assertIn(none[0]['looked'], [sections.NO_STATUS_LOOKED[how] % (wd['item'], b.wd_day(wd))], b.slug)
                tile = re.search(r'<div class="sx-tile sx-status" data-status="none">.*?</div>', page, re.S)
                self.assertIsNotNone(tile, '%s: no tile that says no status was found' % b.slug)
                self.assertIn('data-fact="%s">%s</span>' % (none[0]['id'], html.escape(sections.NO_STATUS)), tile.group(0), b.slug)
                self.assertIn('data-label>%s</span>' % html.escape(sections.NO_STATUS_FROM), tile.group(0), b.slug)
                for text in sections.STATUS_MEANS.values():
                    self.assertNotIn(html.escape(text), page, '%s: a line on what a status means, and no status' % b.slug)
                for f in b.facts:
                    self.assertFalse(f['kind'] == 'say' and sections.STATUS_SENTENCE.search(f['shown']), '%s %s: a line of the page states a status, and Wikidata gives none with a reference' % (b.slug, f['id']))
                continue
            self.assertEqual(len(status), 1, '%s: one status, read from Wikidata' % b.slug)
            self.assertNotIn(html.escape(sections.NO_STATUS), page, '%s: the page says no status was found, and the item has one' % b.slug)
            st = b.entry('wd:P141')['st']
            year, how = wikidata_entity.reference_year(st)
            raw = next(c for c in entity['claims']['P141'] if c['id'] == st['statement'])
            in_bytes = json.dumps(raw['references'], ensure_ascii=False)
            self.assertIn(str(year), in_bytes + ' '.join(labels.get(q, '') for q in re.findall(r'Q\d+', in_bytes)),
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
            plain_bird = data_reader(b.name)                             # the data read anew, as the first layout reads it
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
                        worked, why = first.product_or_why(e)
                        show(e['conversion']['value'] == worked, '%s: %s' % (who, why or '%s %s times the factor is %s' % (e['value'], e['unit'], worked)))
        show.done()

    def test_what_the_card_prints_is_in_the_data(self):
        for b, _ in built():
            for f in b.facts:
                if f['kind'] == 'card':
                    self.assertEqual(f['shown'], card_words(b.data['card'], f['refs'][0][5:]), '%s %s' % (b.slug, f['id']))

    def test_a_note_of_what_was_not_found_is_held_against_the_whole_article(self):
        """A note that says a weight or a wingspan was not found is true only when the whole pinned article has none: not in
        its sentences and not in its lists, tables, captions and box, which the reader of sentences does not read. Read anew
        from the pinned bytes. Where the article has the thing the note says “Not shown:” and where; where it has not, the
        note says “Looked for, and not found:”. Each note stands on a line of its own. (The second reading, findings 1 and 8.)"""
        show = Shown(self)
        for b, page in pages():
            none = [f for f in b.facts if f['kind'] == 'none' and f.get('what') != 'status']       # (a status not found is held against the item: the test of the status)
            path = os.path.join(SRC, b.wp_file)
            whole = [v['text'] for v in wikipedia_read.read(path)['sentences'].values()] + [u['text'] for u in wikipedia_read.rest(path)]
            face = page.split('<div popover', 1)[0]
            in_sources = [f for f in none if f['what'] != sections.NOT_FOUND_MAP]
            show(face.count('<li class="nf">') == len(in_sources), '%s: %d notes of what was not found, %d lines for them' % (b.slug, len(in_sources), face.count('<li class="nf">')))
            for f in none:
                if f['what'] == sections.NOT_FOUND_MAP:             # the names of the map's areas, as they are written
                    pattern, flags = sections.map_words(), 0
                else:
                    pattern, flags = sections.NOT_FOUND_WORDS.get(f['what']), re.I
                has = pattern is not None and any(re.search(pattern, t, flags) for t in whole)
                if pattern is not None:
                    show(has == bool(f.get('stands')), '%s %s: the whole article %s; the note says %s' % (
                        b.slug, f['id'], 'has it' if has else 'has nothing of the kind', '“Not shown”' if f.get('stands') else '“not found”'))
                word = sections.NOT_SHOWN if f.get('stands') else sections.NOT_FOUND
                begins = (r'<section class="part[^"]*" id="range"[^>]*><h2[^>]*>.*?</h2><div class="sx-tile sx-l"><p class="sx-more"><span data-label>%s</span> <span[^>]* data-fact="%s"'
                          if f['what'] == sections.NOT_FOUND_MAP else r'<li class="nf"><span data-label>%s</span> <span[^>]* data-fact="%s"')
                show(re.search(begins % (re.escape(html.escape(word)), re.escape(f['id'])), face, re.S) is not None,
                     '%s %s: the line does not begin “%s”' % (b.slug, f['id'], word))
        show.done()

    def test_the_kind_of_a_note_is_one_the_generator_or_the_reader_holds(self):
        """Note 16 of the second reading of the seventeen. The kind of a “not found” note is no free word: it is one the
        generator has words to search the whole article by, or “map” (the names of the map's areas), or one of the short
        list of kinds that are the reader's alone, each there with its reason. The rules name that list."""
        kinds = make.read_json(os.path.join(HERE, 'sections', 'reader-only-kinds.json'))['kinds']
        self.assertEqual(kinds, sections.READER_ONLY_KINDS)
        self.assertTrue(1 <= len(kinds) <= 6, 'the list of kinds that are the reader’s alone is short')
        for kind, why in kinds.items():
            self.assertNotIn(kind, sections.NOT_FOUND_WORDS, '“%s” has words to search by, and is the reader’s alone too' % kind)
            self.assertGreaterEqual(len(why.split()), 15, 'the kind “%s” stands on the list without its reason' % kind)
        for b, _ in built():
            for n in b.spec.get('not_found', []):
                self.assertTrue(n['what'] in sections.NOT_FOUND_WORDS or n['what'] == sections.NOT_FOUND_MAP or n['what'] in kinds,
                                '%s %s: a note of the kind “%s”, which is on neither list' % (b.slug, n['id'], n['what']))
        rules = os.path.join(os.path.dirname(WS), 'RULES-SECTIONS.md')
        if os.path.exists(rules):                       # the rules lie beside the build where it is handed over
            self.assertIn('page/sections/reader-only-kinds.json', slurp(rules), 'the rules do not name the list of kinds that are the reader’s alone')
        # the words a kind is searched by find the thing, and do not find what is not the thing
        for kind, has, has_not in (('weight', 'It weighs about 12 g.', 'The eggs are white.'), ('wingspan', 'The wing-span is 30 cm.', 'It spans the river.'),
                                   ('clutch', 'The female lays two white eggs.', 'The eggs are white and the nest is a cup.'), ('clutch', 'A clutch is rarely seen.', 'It eats eggs of other birds.'),
                                   ('clutch', 'It lays 2–4 eggs.', 'Both parents sit on the eggs.')):
            self.assertRegex(has, re.compile(sections.NOT_FOUND_WORDS[kind], re.I), kind)
            self.assertNotRegex(has_not, re.compile(sections.NOT_FOUND_WORDS[kind], re.I), kind)
        self.assertRegex('It is found in Tasmania.', sections.map_words())
        self.assertNotRegex('It is found in tasmanian forests, and a turkey was seen.', sections.map_words())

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
        credits = [make.MAP_LINE, sections.MAP_LINE_WITH_WIKIPEDIA, sections.MAP_LINE_WIKIPEDIA_ALONE]
        for b, page in pages():
            sources = re.search(r'<section class="part p-sources.*?</section>', page, re.S).group(0)
            part = the_range(b)
            book_fills = bool(part and (part.get('map') or {}).get('fills'))
            if not with_map(b):                         # B1: no map, no credit of one
                want = None
            elif not book_fills:                        # B1: a map filled for sentences of Wikipedia's alone
                want = sections.MAP_LINE_WIKIPEDIA_ALONE
            else:
                want = sections.MAP_LINE_WITH_WIKIPEDIA if b.map_wiki else make.MAP_LINE
            if want:
                self.assertIn('>%s</li>' % html.escape(want), sources, '%s: the credit of the map' % b.slug)
            for other in credits:
                if other != want:
                    self.assertNotIn(html.escape(other), page, '%s: a credit of the map that is not this page’s' % b.slug)

    def test_a_block_of_wikipedias_words_is_a_part_of_a_sentence(self):
        """A block's words stand in the record and in the sheet for translation too, and no file but the pinned article holds a
        sentence of Wikipedia's (S9): a block is shorter than the sentence it is cut from. (Finding 11.)"""
        for b, _ in built():
            sentences = {k: v['text'] for k, v in wikipedia_read.read(os.path.join(SRC, b.wp_file))['sentences'].items()}
            for f in b.facts:
                if f['kind'] == 'wpq':
                    for r in f['refs']:
                        self.assertLess(len(overlap.words(f['shown'])), len(overlap.words(sentences[r[3:]])), '%s %s: the block is a whole sentence' % (b.slug, f['id']))

    def test_a_block_ends_with_dots_only_where_words_of_the_sentence_follow(self):
        """Note 17 of the second reading of the seventeen. A block of Wikipedia's words begins with “…” where words of its
        sentence stand before it and ends with “…” where words follow it: a full stop alone is no word. Read in the page on
        the disk against the sentence of the pinned revision."""
        for text, i, j, want in (('One two three. ', 4, 13, '“… two three”'), ('One two three.', 0, 7, '“One two …”'), ('One two three.', 4, 7, '“… two …”')):
            before, after = '“' + ('… ' if i > 0 else ''), (' …' if re.search(r'\w', text[j:]) else '') + '”'
            self.assertEqual(before + text[i:j] + after, want)
        n = 0
        for b, page in pages():
            sentences = article(b)['sentences']
            for f in b.facts:
                if f['kind'] != 'wpq':
                    continue
                n += 1
                text = sentences[f['refs'][0][3:]]['text']
                at = text.find(f['shown'])
                self.assertGreaterEqual(at, 0, '%s %s: the block does not stand in its sentence' % (b.slug, f['id']))
                m = re.search(r'<p>(“(?:… )?)<span class="st q" data-fact="%s">[^<]*</span>((?: …)?”)' % re.escape(f['id']), page)
                self.assertIsNotNone(m, '%s %s: the block is not built as the test expects' % (b.slug, f['id']))
                self.assertEqual(m.group(1) == '“… ', bool(re.search(r'\w', text[:at])), '%s %s: “…” before the block' % (b.slug, f['id']))
                self.assertEqual(m.group(2) == ' …”', bool(re.search(r'\w', text[at + len(f['shown']):])), '%s %s: “…” after the block' % (b.slug, f['id']))
        if not os.environ.get('SECTIONS_ONLY'):
            self.assertGreaterEqual(n, 5)

    def test_what_was_not_found_is_said_once_in_the_sources(self):
        for b, page in pages():
            none = [f for f in b.facts if f['kind'] == 'none' and f.get('what') != 'status']
            self.assertEqual(sorted(f['what'] for f in none), sorted(n['what'] for n in b.spec.get('not_found', [])))
            self.assertEqual([f['what'] for f in none if f['what'] != sections.NOT_FOUND_MAP], [n['what'] for n in b.spec.get('not_found', []) if n['what'] != sections.NOT_FOUND_MAP])
            for f in none:                              # in the sources; but “no land for the map” stands where the map would, in the Range
                self.assertEqual(f['part'], 'range' if f['what'] == sections.NOT_FOUND_MAP else 'sources', '%s: %s does not stand where such a note stands' % (b.slug, f['id']))
            self.assertEqual(sum(1 for f in none if f['what'] == sections.NOT_FOUND_MAP), 0 if with_map(b) or not the_range(b) else 1, '%s: a Range without a map says so, once' % b.slug)
            self.assertNotRegex(first.norm(plain(page.split('<div popover', 1)[0])), r'No sourced note|[Nn]othing sourced|[Nn]o source (?:has|gives|says)|not yet (?:found|sourced|known here)|nothing is known', '%s: a line that fills a gap' % b.slug)


class TheRecord(unittest.TestCase):
    def test_no_file_of_the_record_holds_a_sentence_of_wikipedias(self):
        """S9, as ruled: no file but the pinned article holds a sentence of Wikipedia's. Read in the bytes of every file of
        the record and of the build's own lists (FACTS.tsv, PAGE-TEXTS.tsv, the measures, the specs, the readings, the
        lists of labels): no sentence of %d words or more of any pinned article stands whole in one, word after word.
        Let through: the words of a block the page shows as Wikipedia's own (one sentence or less, marked CC BY-SA 4.0),
        where the record says what the page shows. And since the eleventh build (answered on 16 Dec 2026): a sentence
        of five, six or seven words of ANOTHER bird's article, where it stands in a line of a page's own wording that a
        second reader has read and the page's record of plain sentences says "true" on the line's present words and
        ground (tools/sections_plain.py, let_through: the one function that this test and the hand-over's check both
        ask). Each such place is printed and counted. From eight words on, for a sentence of the page's own bird's
        article, and wherever no such reading stands, a sentence is named as before.""" % A_SENTENCE_FROM
        import sections_plain
        show = Shown(self)
        blocks = [overlap.words(f['shown']) for b, _ in built() for f in b.facts if f['kind'] == 'wpq']
        in_a_block = lambda sw: any(' '.join(sw) in ' '.join(bw) for bw in blocks)
        article_of = {b.slug: os.path.basename(b.wp_file)[:-len('.html')] for b, _ in built()}
        files = record_files()
        self.assertGreater(len(files), 10)
        plain = 0
        for path in files:
            text = slurp(path)
            found = sentences_whole_in(text)
            read = sections_plain.let_through(OUT, path, text, [(None, article_of[slug], sid, sw) for slug, sid, sw in found], build=WS, sources=SRC) if found else []
            for (slug, sid, sw), through in zip(found, read):
                if through is not None and not in_a_block(sw):
                    plain += 1
                    print(through.said(os.path.relpath(path, WS)))
                    continue
                show(in_a_block(sw), '%s holds a sentence of Wikipedia’s whole (%s %s): “%s …”' % (os.path.relpath(path, WS), slug, sid, ' '.join(sw[:4])))
        if plain:
            print('short sentences of another bird’s article (%d to %d words) in a line that a second reader has read “true”, let through: %d' % (A_SENTENCE_FROM, overlap.IN_ORDER_FROM - 1, plain))
        show.done()

    def test_every_passage_of_a_book_was_read_a_second_time_against_its_picture(self):
        """A passage of a book stands behind a statement only when a second reader, given the cut-out of the page's picture
        and the words and nothing else, has compared the two (tools/second.py, tools/second_merge.py). Read in the record
        on the disk (every row that rests on a book says so), and behind it in the list of the answers themselves
        (tools/in/second-reading/<Scientific name>.json): each part of the passage has an answer there, given for the
        words the data file has today."""
        show = Shown(self)
        on_books = [r for r in rows('FACTS.tsv') if r['source_kind'] == 'book']
        birds = {b.name: b for b, _ in built()}
        if any(rests_on_a_book(b) for b in birds.values()):
            self.assertGreater(len(on_books), 0)
        answers = {}
        for r in on_books:
            show(r['second_reading'].startswith(sections.READ_TWICE), '%s %s: the passage %s was not read a second time against its picture (the record says: “%s”)' % (
                r['bird'], r['fact'], r['entry'], r['second_reading']))
            b = birds[r['bird']]
            if b.name not in answers:
                path = os.path.join(HERE, '..', 'tools', 'in', 'second-reading', b.name + '.json')
                answers[b.name] = json.loads(slurp(path))['entries'] if os.path.exists(path) else {}
            e = b.entry(r['entry'])
            for k, part in enumerate(e['parts']):
                a = answers[b.name].get('%s-%d' % (e['id'], k + 1))
                show(a is not None and part['text'] in (a.get('words'), (a.get('read_again') or {}).get('words')),
                     '%s: part %d of the passage %s has no answer of a second reading for its present words (tools/in/second-reading/%s.json)' % (b.slug, k + 1, e['id'], b.name))
        show.done()

    def test_no_difference_that_a_second_reading_found_is_left_open(self):
        """A second reader who finds the print other than the words leaves an answer that somebody has to look at. Until
        then the merge keeps “NOT YET LOOKED AT” beside it (tools/second_merge.py), the data file carries those words
        after “read against the picture a second time”, and the passage is not read twice: it is mended and read
        again, or what was seen on the picture is written in the place of those words. Read in the record on the disk
        (no row that rests on a book carries them), and behind it in the list of the answers themselves
        (tools/in/second-reading/<Scientific name>.json), for every part of a passage that a page rests on."""
        show = Shown(self)
        on_books = [r for r in rows('FACTS.tsv') if r['source_kind'] == 'book']
        birds = {b.name: b for b, _ in built()}
        if any(rests_on_a_book(b) for b in birds.values()):
            self.assertGreater(len(on_books), 0)
        answers = {}
        for r in on_books:
            show(sections.OPEN_ANSWER not in r['second_reading'], '%s %s: a difference that the second reading found in the passage %s has not been looked at (the record says: “%s”)' % (
                r['bird'], r['fact'], r['entry'], r['second_reading']))
            b = birds[r['bird']]
            if b.name not in answers:
                path = os.path.join(HERE, '..', 'tools', 'in', 'second-reading', b.name + '.json')
                answers[b.name] = json.loads(slurp(path))['entries'] if os.path.exists(path) else {}
            e = b.entry(r['entry'])
            for k in range(len(e['parts'])):
                a = answers[b.name].get('%s-%d' % (e['id'], k + 1)) or {}
                show(sections.OPEN_ANSWER not in (a.get('then') or ''),
                     '%s: the answer of the second reading for part %d of the passage %s is a difference that nobody has looked at yet (tools/in/second-reading/%s.json: “%s”)' % (
                         b.slug, k + 1, e['id'], b.name, a.get('then')))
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
        # The words a page shows as a book's own are the book's, proved on the scan. A line that quotes them (the item of a place
        # that a book fills, for a bird after the twenty) is read without them: what an article happens to share with a book
        # (“… Madeira and the Azores”) is not Wikipedia's sentence in the record. The longest first.
        books_own = {b.name: sorted({f['shown'] for f in b.facts if f['kind'] in ('word', 'quote') and f['shown']}, key=len, reverse=True) for b, _ in built()}
        n = 0
        for r in sections.READINGS:
            n += 1
            who = '%s %s (round %s)' % (r['bird'], r['fact'], r['round'])
            show(set(r) <= {'bird', 'fact', 'kind', 'round', 'verdict', 'line', 'key_sha256', 'note', 'rests_on'}, '%s: the reading keeps more than it may: %s' % (who, ', '.join(sorted(r))))
            show(re.fullmatch(r'[0-9a-f]{64}', r.get('key_sha256', '')) is not None and 'line' in r, '%s: the reading has no SHA-256 of the words read, or no line' % who)
            line = r.get('line', '')
            if r['kind'] == 'map':
                for own in books_own.get(r['bird'], []):
                    line = line.replace(own, ' zzthebookswordszz ')
            which = [w for text in (r.get('note', ''), line) for w in words_in_rows_of_wikipedias(text, sentences.get(r['bird'], []))[1]]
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
            # (a full page gives five or more; a thinner one gives what it has, and every page the title of its lead: least_titles)
            show(len(found) >= least_titles(b) and any(k == 'title' for k, _ in found), '%s: only %d titles and names found in the spec' % (b.slug, len(found)))
            for k, text in found:
                show(text in read or text in with_figure or any(l.endswith(' ' + text) for l in with_figure),
                     '%s: “%s” (%s) is given to no second reader' % (b.slug, text, k))
            items = {it['line'] for it in sections_readings.items_of(b) if it['kind'] in ('label', 'note')}
            show(read <= items, '%s: a title, a name or a note is not among the items of the readings' % b.slug)
        show.done()

    def test_the_maps_lines_are_the_first_layouts(self):
        for b, _ in built():
            if not b.first:
                # A bird after the twenty has no first layout: no line of its map was read there. The line under the legend, the
                # ground of a legend's word and every reason why a place the book names is not drawn are items of the readings here.
                self.assertFalse(any(f.get('first_layout') for f in b.facts), '%s: a line marked as read in a first layout that the bird does not have' % b.slug)
                mine = the_range(b)
                if not with_map(b):
                    continue
                lines = {it['line'] for it in sections_readings.items_of(b)}
                self.assertIn(b.fact(mine['which']['id'])['shown'], lines, '%s: the line under the legend is not among the items of the readings' % b.slug)
                for n in (mine.get('map') or {}).get('not_drawn', []):
                    self.assertTrue(any(n['why'] in line and b.fact(n['word']['id'])['shown'] in line for line in lines),
                                    '%s: why “%s” is not drawn is given to no second reader' % (b.slug, n['why'][:60]))
                for f in (mine.get('map') or {}).get('fills', []):
                    if f.get('why') and 'say' in f['why']:
                        self.assertIn(f['why']['say'], lines, '%s: the ground of a legend’s word is given to no second reader' % b.slug)
                continue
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
            self.assertGreaterEqual(len(found), least_titles(b), b.slug)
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
            self.assertIn(licence_note(b), first.norm(plain(page)), '%s: the sources do not say which words are under which licence' % b.slug)
            self.assertIn('https://creativecommons.org/licenses/by-sa/4.0/', page)


    def test_no_sentence_of_wikipedias_stands_whole_outside_a_marked_block(self):
        """Read in the page on the disk, against every sentence of the pinned revision (those a line cites and those none
        cites): outside the blocks marked CC BY-SA 4.0, no sentence of %d words or more stands on the page, in a box or
        anywhere else, tags and marks aside.""" % A_SENTENCE_FROM
        show = Shown(self)
        for b, page in pages():
            outside = re.sub(r'<blockquote class="sx-wp".*?</blockquote>', ' ', page, flags=re.S)
            text = run_of_words(sections.page_text(outside))
            sentences = article(b)['sentences']
            self.assertIsNone(not_all_looked_for(b.slug, sentences, look_for_whole(b.slug, sentences, text, show)))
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
        let through: its key begins with wp. Left out of the measure, each in its own place alone (name_left_out): a
        work's title in a citation of that work, the article's title in a citation of the article, the card's name
        at the head of the page. What else such a text holds is measured.""" % (overlap.RUN_LIMIT, sections.MOST_WORDS_OF_A_FIGURE)
        show = Shown(self)
        record = rows('PAGE-TEXTS.tsv')
        for b, _ in built():
            sentences = {k: v['text'] for k, v in article(b)['sentences'].items()}
            figures = {f['id'] for f in b.facts if f['kind'] == 'fig'}
            mine = [r for r in record if r['page'] == 'sections/%s.html' % b.slug]
            # (every statement has a row for its source and the page its fixed rows: more rows than statements, and more than
            # fifty on a full page as before. A plain line of one sentence has one row, so no number of rows a statement is asked)
            self.assertGreater(len(mine), min(50, len(b.facts)), b.slug)
            for r in mine:
                if r['mark'] == 'data-conv' and r['key'] in figures:
                    continue
                if r['mark'] in ('data-passage', 'data-wd', 'data-wikidata', 'data-whose') and not r['key'].startswith('wp:'):
                    continue                           # another source's own words (a book's passage, Wikidata's statement, the card's line): not Wikipedia's, and quoted as that source's
                m = overlap.measure(text_measured(b, r), sentences)
                show(m['run'] < overlap.RUN_LIMIT, '%s: a text of the page (%s %s) shares %d words in a row with Wikipedia (%s): “%s”'
                     % (b.slug, r['mark'], r['key'], m['run'], m['run_in'], sections.few(m['run_words'])))
        show.done()

    def test_the_words_of_wikipedias_on_a_page_are_few(self):
        """What a page shows of Wikipedia's own words, counted twice. As the generator knows them: the block, the words
        under food pictures, and how each figure is written in its sentence. And as the page on the disk has them: every
        word of the page's text, boxes and all, that stands in a row of five words or more which a sentence of the pinned
        revision has too (a book's passage may meet one by chance; that is counted as well; a title in its own citation
        and the card's name at the head of the page are left out: page_measured; and so are the words that Wikidata names
        as a statement's source, in the one line the generator prints them in: counted_on_the_page). Each count is at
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
            in_rows, which, _ = counted_on_the_page(b, page, [s['text'] for s in reading['sentences'].values()])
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
            if not with_map(b):
                # B1: no sentence of the article names a land the map has: lines and no map. Nothing of a map is on the page, and
                # no list for the map rule lies beside it (the note that says so is held with the notes of what was not found).
                for piece in ('class="rangemap"', '<!--base-->', 'About this map', 'class="legend"', 'sx-mapnote', 'class="which"'):
                    self.assertNotIn(piece, page, '%s: the Range has no map, and the page holds %s' % (b.slug, piece))
                self.assertIsNone(b.bm, b.slug)
                self.assertFalse(os.path.exists(os.path.join(OUT, 'sections', 'map', b.name + '.json')), '%s: a list for the map rule beside a page without a map' % b.slug)
                self.assertTrue([f for f in b.facts if f.get('part') == 'range' and f['kind'] == 'say'], '%s: a Range without a map and without lines' % b.slug)
                continue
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
            # the sentence speaks of the book where a book's words fill a place, and of Wikipedia's sentence where none does (B1)
            book_fills = bool((the_range(b).get('map') or {}).get('fills'))
            sentence = sections.MAP_DRAWS_NO_BORDERS if book_fills else sections.MAP_WITHOUT_A_BOOK[sections.MAP_DRAWS_NO_BORDERS]
            self.assertTrue(sentence.startswith('This map draws no borders. '))
            self.assertEqual(html.unescape(begins.group(1)), sentence, '%s: the box “About this map” does not begin with the sentence that the map draws no borders' % b.slug)
            self.assertEqual(page.count(html.escape('This map draws no borders.')), 1, '%s: the sentence that the map draws no borders does not stand once' % b.slug)
            for was, now in sections.MAP_WITHOUT_A_BOOK.items():       # the map's fixed words: the book's on a map with a book's fill, the sentence's on one without
                if was == sections.MAP_WIKIPEDIA_NOTE and book_fills and not b.map_wiki:
                    continue
                self.assertEqual((html.escape(was) in page, html.escape(now) in page), (book_fills, not book_fills), '%s: the map’s fixed words do not say whose words fill it: “%s …”' % (b.slug, was[:40]))
            if not book_fills:                # … and says of a book only that none fills a place (the one sentence on the mark “Wikipedia”)
                rest = box.replace(html.escape(sections.MAP_WITHOUT_A_BOOK[sections.MAP_WIKIPEDIA_NOTE]), '')
                # … and, where the bird's book names places and none of them is drawn, in the list of those places, which the
                # generator makes from the spec's own: its heading, its items and the pages they are cited from
                named = (the_range(b).get('map') or {}).get('not_drawn', [])
                lists = NOT_DRAWN_LIST.findall(rest)
                self.assertEqual(len(lists), 1 if named else 0, '%s: the box of a map that no book fills does not list once what the book names and the map does not draw' % b.slug)
                if named:
                    self.assertEqual(lists[0].count('<li>'), len(named), '%s: the list “Named in the book, not drawn” has other places than the spec names' % b.slug)
                rest = NOT_DRAWN_LIST.sub('', rest)
                self.assertNotRegex(rest, r'\bbook', '%s: the box of a map that no book fills speaks of a book' % b.slug)
            with open(os.path.join(OUT, 'sections', 'map', b.name + '.json'), encoding='utf-8') as f:
                self.assertEqual(json.load(f), b.bm, '%s: the map’s list beside the page is not the page’s' % b.slug)
            for fill in b.bm['fills']:
                self.assertIn(fill['kind'], map_rule.KINDS)
            self.assertEqual(svg.count('<svg'), 1)

    def test_a_land_named_as_a_part_or_an_end_says_by_which_clause_it_is_filled(self):
        """DECISION 3 of the seventeen pages, rule (a) (RULES-SECTIONS.md, section 10): a land that a sentence names as a place of
        the bird is filled whole; an end of a range only where it joins the map's other fills; a land named for a cut-off
        population or with a hedge is not filled. Where the words around the land's name tell of a part, an end or a hedge
        (read anew here in the pinned sentence), the spec says by which clause the land is filled."""
        for text, name, tells in (('It breeds from Alaska south to Florida.', 'Alaska', {'end'}), ('It breeds in southern Alberta.', 'Alberta', {'part'}),
                                  ('It is found south as far as Nicaragua.', 'Nicaragua', {'end'}), ('It lives in parts of Colombia.', 'parts of Colombia', {'part'}),
                                  ('It has been reported in Mexico.', 'Mexico', {'hedge'}), ('It is found in Argentina and Uruguay.', 'Uruguay', set()),
                                  ('It winters from northern Queensland to central Victoria.', 'Victoria', {'end', 'part'}), ('The bird lives in Tasmania.', 'Tasmania', set()),
                                  ('An isolated population lives in Honduras.', 'Honduras', {'hedge'})):
            self.assertEqual(sections.map_rule_words(text, name)[0], tells, text)
        show = Shown(self)
        for b, _ in built():
            part = the_range(b)
            sentences = article(b)['sentences']
            for w in (part or {}).get('map_wikipedia', []):
                if w['kind'] == sections.MAP_KIND_NOT_HERE:
                    show('rule' not in w, '%s %s: a land that is taken away is filled by no clause' % (b.slug, w['word']['id']))
                    continue
                tells, _ = sections.map_rule_words(sentences[w['word']['wpw'][3:]]['text'], w['word']['from'])
                show(not tells or w.get('rule') in sections.MAP_RULES, '%s %s: the words before the land’s name tell of %s, and the spec does not say by which clause it is filled'
                     % (b.slug, w['word']['id'], ', '.join(sorted(tells))))
                show(w.get('rule') is None or w['rule'] in sections.MAP_RULES, '%s %s: “%s” is no clause of the rule' % (b.slug, w['word']['id'], w.get('rule')))
                if w.get('rule') and not b.first:           # a bird after the twenty: the place's reader is told the clause
                    show(any(it['kind'] == 'map' and sections.MAP_RULES[w['rule']] in it['line'] for it in sections_readings.items_of(b)),
                         '%s %s: the reader of the place is not told the clause' % (b.slug, w['word']['id']))
        show.done()

    def test_a_place_that_rests_on_wikipedia_is_marked_read_and_drawn(self):
        """S1: a sentence of Wikipedia's that names a land the map has may add a fill or take one away. Such a place stands
        in the legend with the land's name as the sentence writes it, its own “i” and the mark “Wikipedia”; “Not here” is a
        kind of its own, after the kinds that are filled; the box “About this map” says so right after its first sentence;
        each such place is an item of the readings; the drawing fills the land with its kind's colour, and paints no kind's
        colour on a land that is “not here”. The book's fills carry no such mark."""
        show = Shown(self)
        areas = map_rule.areas()
        for b, page in pages():
            if not with_map(b):
                continue
            part = next(p for p in b.spec['parts'] if p['part'] == 'range')
            wiki = part.get('map_wikipedia', [])
            book_fills = bool((part.get('map') or {}).get('fills'))
            say = (lambda t: t) if book_fills else (lambda t: sections.MAP_WITHOUT_A_BOOK[t])      # B1: a map that no book fills speaks of the sentence
            show(book_fills or [w for w in wiki if w['kind'] != sections.MAP_KIND_NOT_HERE], '%s: a map with nothing filled' % b.slug)
            legend = re.search(r'<ul class="legend">.*?</ul><p class="which">', page, re.S).group(0)
            box = boxes_of(page).get('p-%s-map' % b.slug, '')
            note = '<p class="mapnote" data-source="site">%s</p><p class="mapnote" data-label>%s</p>' % (html.escape(say(sections.MAP_DRAWS_NO_BORDERS)), html.escape(say(sections.MAP_WIKIPEDIA_NOTE)))
            show((note in box) == bool(wiki), '%s: the box “About this map” %s what a place marked “Wikipedia” is, right after its first sentence' % (b.slug, 'does not say' if wiki else 'says'))
            show(page.count(html.escape(say(sections.MAP_WIKIPEDIA_NOTE))) == (1 if wiki else 0), '%s: the sentence on Wikipedia’s places does not stand once, in the box' % b.slug)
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
            show(len([it for it in items if it['rests_on'][0].startswith('wp:')]) == len(wiki), '%s: not every place that rests on Wikipedia is an item of the readings' % b.slug)
            # a bird after the twenty: no reader of a first layout was given the places its book fills; each area of each fill is an item here
            fills = (part.get('map') or {}).get('fills', [])
            own = 0 if b.first else sum(len(f['area']) if isinstance(f['area'], list) else 1 for f in fills)
            show(len([it for it in items if not it['rests_on'][0].startswith('wp:')]) == own,
                 '%s: the places its book fills are not, each of them, an item of the readings (a bird after the twenty)' % b.slug)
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
            # (a bird after the twenty has no first layout: the book's fills are those of its own spec, and its data proves their words)
            first_fills = make.read_json(os.path.join(HERE, 'specs', b.name + '.json'))['lives']['map']['fills'] if b.first else (part.get('map') or {}).get('fills', [])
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
            if not with_map(b):
                continue
            part = next(p for p in b.spec['parts'] if p['part'] == 'range')
            note = part.get('map_note') or {}
            self.assertTrue(note.get('text') and note.get('of'), '%s: no line under the map' % b.slug)
            m = re.search(r'<div class="sx-map">.*?</svg>.*?<p class="note sx-mapnote" data-label>([^<]*)</p></div>', page, re.S)
            self.assertIsNotNone(m, '%s: the line under the map does not stand in the map’s block' % b.slug)
            self.assertEqual(html.unescape(m.group(1)), note['text'], b.slug)
            # (where no book's words fill a place, the fills are those that rest on a sentence of Wikipedia's: B1)
            fills = {f['word']['id'] for f in (part.get('map') or {}).get('fills', [])} or {w['word']['id'] for w in part.get('map_wikipedia', [])}
            lines = {f['id'] for f in b.facts if f.get('part') == 'range' and not f.get('first_layout')} - fills - {part['which']['id']}
            self.assertTrue(fills & set(note['of']), '%s: the line under the map speaks of no fill of the map' % b.slug)
            self.assertTrue(lines & set(note['of']), '%s: the line under the map speaks of no line of the range' % b.slug)
            mine = [n for n in b.notes if n['text'] == note['text']]
            self.assertEqual(len(mine), 1, b.slug)
            self.assertTrue(any(g.startswith('The map, in the words its rule makes of it: ') for g in sections.note_grounds(b, mine[0])), '%s: the reader of the line is not given the map in words' % b.slug)

    def test_the_rule_renders_the_same_drawing_today(self):
        for b, page in pages():
            if not with_map(b):
                continue
            m = re.search(r'<svg id="map-%s" class="rangemap".*?</svg>' % re.escape(b.slug), page, re.S).group(0)
            frame = map_rule.pick_frame([f['area'] for f in b.bm['fills']])
            self.assertIn('data-frame="%s"' % frame['id'], m, '%s: the frame is not the one the rule picks' % b.slug)
            self.assertEqual(frame['id'], b.frame['id'])


class TheFamily(unittest.TestCase):
    def test_the_parts_keep_one_order_and_are_short(self):
        for b, page in pages():
            face = page.split('<div popover', 1)[0]
            ids = re.findall(r'<section class="part[^"]*" id="([a-z]+)"', face)                    # the parts, written or not, and the sources
            not_written = re.findall(r'<section class="part[^"]*" id="([a-z]+)" data-unwritten="', face)     # the parts that show the fixed line in their place
            self.assertEqual(ids[0], 'lead', b.slug)
            self.assertEqual(ids[-1], 'sources', b.slug)
            self.assertEqual(ids[:-1], [k for k in sections.ORDER if k in ids], '%s: the parts are not in the one order' % b.slug)
            jump = re.findall(r'<a href="#([a-z]+)" data-label>', re.search(r'<nav class="sx-jump".*?</nav>', face, re.S).group(0))
            self.assertEqual(jump, [k for k in ids[:-1] if k not in not_written], '%s: the row of names at the top is not the parts that stand' % b.slug)
            for m in re.finditer(r'<section class="part[^"]*" id="([a-z]+)"[^>]*>(.*?)</section>', face, re.S):
                key, inner = m.group(1), m.group(2)
                self.assertEqual(len(re.findall(r'<h2\b', inner)), 1, '%s %s: one heading' % (b.slug, key))
                if key == 'sources' or key in not_written:
                    continue
                # the map is one of the Range's tiles; where there is none (B1), the note that stands in its place is a tile already
                n = len(re.findall(r'<li><div>', inner)) if key == 'fun' else inner.count('class="sx-tile') + (1 if key == 'range' and with_map(b) else 0)
                self.assertTrue(1 <= n <= (3 if key == 'fun' else 4), '%s %s: %d tiles' % (b.slug, key, n))

    def test_a_part_that_is_not_written_says_so_in_the_one_fixed_line(self):
        """A part of the one order that a page is without shows, in the part's place, the part's heading and one fixed line
        (9 Dec 2026; RULES-SECTIONS.md, section 6). The line is one constant of the generator, the words that were agreed
        (held by their SHA-256), and one line of the approved labels. It stands once for every such part and nowhere else:
        not in a part that stands, not for a part that stands as one with another ("with"), never for the Range or the
        Conservation part (each has words of its own). The part holds nothing else: no statement, no “i”, no link. It
        carries the mark data-unwritten with its name, and not data-top, by which a part that stands is known; and the
        mark data-propose with the file name of the form (the generator's PROPOSE), whose address stands on no page: the
        site's frame adds the link. The sheet of the line's look is carried by a page that shows the line and by no
        other. No page promises anything in other words."""
        self.assertEqual(hashlib.sha256(sections.UNWRITTEN.encode('utf-8')).hexdigest(), UNWRITTEN_SHA256, 'the fixed line is not the words that were agreed')
        self.assertEqual(slurp(os.path.join(HERE, 'sections', 'labels-approved.txt')).split('\n').count(sections.UNWRITTEN), 1, 'the fixed line is one line of the approved labels')
        sheet = slurp(os.path.join(HERE, sections.SHEET_UNWRITTEN))
        show = Shown(self)
        for b, page in pages():
            for words in line_faults(b.slug, b.spec, page, sheet):
                show(False, words)
            want = parts_not_written(b.spec)
            show(b.unwritten == want, '%s: the generator says it shows the line for %s; the page is without %s' % (b.slug, ', '.join(b.unwritten) or 'no part', ', '.join(want) or 'no part'))
        show.done()

    def test_nesting_and_conservation_show_what_they_must(self):
        for b, page in pages():
            parts = {p['part']: p for p in b.spec['parts']}
            if 'nesting' in parts:
                facts = [f for f in b.facts if f.get('part') == 'nesting']
                # a figure of Wikipedia's; where the article has none, a book's or Wikidata's; the name may carry the source's hedge (“Eggs in a clutch, typically”)
                clutch = [f for f in facts if (f.get('label') or '').startswith('Eggs in a clutch')]
                # a bird after the twenty may have no number of eggs in any source: then a note says so (kind “clutch”, held against the whole article)
                # (a data set's line of a clutch stands in the note's place: the generator refuses the two together, and the line is the page's line on the eggs)
                no_clutch = not b.first and (any(n['what'] == 'clutch' for n in b.spec.get('not_found', [])) or any(f['kind'] == 'ds' and f['ds'] == 'clutch' for f in facts))
                self.assertTrue(no_clutch != bool(clutch) if not b.first else bool(clutch), '%s: nesting shows the clutch, or a note says none was found; not both, not neither' % b.slug)
                if clutch:
                    self.assertTrue(clutch[0]['kind'] in ('fig', 'number', 'word', 'wd', 'wpw') and clutch[0]['refs'], '%s: nesting without the clutch' % b.slug)
                self.assertTrue(any(f['kind'] == 'card' and f['refs'] == ['card:nest'] for f in facts), '%s: nesting without the card’s nest' % b.slug)
                # a Nesting of one tile (the card's line beside it) shows what there is: the clutch, or one line and the note
                # that no number of eggs was found. With two tiles or more it is held as every Nesting was before
                thin = len([t for t in parts['nesting'].get('tiles', []) if 'card' not in t]) == 1
                self.assertTrue(thin or no_clutch or any(f['kind'] == 'say' and re.search(r'\b[Ee]ggs?\b', f['shown']) for f in facts), '%s: nesting without a line on the eggs' % b.slug)
                self.assertTrue(thin or any(f['kind'] == 'say' and re.search(r'\b[Nn]est\b', f['shown']) for f in facts), '%s: nesting without a line on the nest' % b.slug)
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
            for ref in [r for f in b.facts for r in f['refs'] if r.startswith('wd:')]:
                self.assertIn(html.escape(b.wd(ref[3:])['permalink']), sources, '%s: the item %s rests on is not among the sources' % (b.slug, ref))
            if any(r.startswith('ds:') for f in b.facts for r in f['refs']):      # the data set: named once, in the rule's fixed words, with its two links
                text, links = sections.dataset()['rule'].sources_line(sections.dataset()['pin'])
                self.assertEqual(sources.count('<span data-source="anage">%s</span>' % html.escape(text)), 1, '%s: the sources do not name the data set once, in the rule’s words' % b.slug)
                for _, address in links:
                    self.assertIn('href="%s"' % html.escape(address), sources, '%s: the sources do not link %s' % (b.slug, address))


class ThePictures(unittest.TestCase):
    def test_every_line_about_a_page_picture_was_held_against_the_picture(self):
        """A page shows a figure of its bird's book with a description for those who cannot see it and a credit (and a note,
        where there is one). Each of these lines, as the spec has it and as the page on the disk shows it, was given to a
        reader who saw the picture, and that reader agreed with the very words. For the twenty that was a reader of the
        first layout; a later bird's lines are read by workshop/picture.py."""
        show = Shown(self)
        with_one = 0
        for b, page in pages():
            hero = b.spec.get('hero')
            if not hero:
                show('data-figure="' not in page, '%s: the page shows a figure and its spec names none' % b.slug)
                continue
            with_one += 1
            show('data-figure="%s"' % hero['figure'] in page, '%s: the page does not show the figure its spec names' % b.slug)
            for kind in ('alt', 'credit', 'note'):
                text = hero.get(kind)
                if not text:
                    continue
                show(html.escape(text) in page, '%s: the picture’s %s is not on the page as the spec has it' % (b.slug, kind))
                show(make.picture_agrees(hero['figure'], text), '%s: no reader of pictures has agreed with the picture’s %s as it stands: “%s”' % (b.slug, kind, text[:60]))
            show(not getattr(b, 'picture_unread', []), '%s: built with a line about its picture unread' % b.slug)
        show.done()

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
                    r = sections.ICON_READINGS.get((icon, word)) or sections.ICON_READINGS_OF.get(b.name, {}).get((icon, word))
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
            for name in names_of_the_lab_in(rest, b.data['common']):
                self.fail('%s: “%s” stands outside the links' % (b.slug, name))
            for r in rows('FACTS.tsv'):
                if r['bird'] == b.name:
                    self.assertIn(r['source_kind'], ('wikipedia', 'wikidata', 'book', 'card', 'dataset', 'none'), '%s %s: a source of no listed kind' % (b.slug, r['fact']))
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


class TheTies(unittest.TestCase):
    """The 44 birds whose Wikidata item is odd (ruled 6 Dec 2026). A bird that has a row in the list of ties
    (tools/in/ties.json, made by tools/ties.py from the list of the 44 and the answers) is built by that row: its status
    and its article may come from another item than the card's own. Its page says under which name Wikidata holds what
    it took, in the build's fixed words (sections.TIE_WORDS), and shows the tie itself nowhere as a fact. A bird without
    a row shows none of it. Everything is read here from the row and from the pinned bytes, not from the generator."""

    def raw(self, q):
        return json.loads(slurp(os.path.join(SRC, 'sections/wikidata/%s.json' % q)))['entities'][q]

    def names(self, q):
        return [c['mainsnak']['datavalue']['value'] for c in self.raw(q)['claims'].get('P225', []) if c.get('rank') != 'deprecated']

    def tied(self):
        return [(b, page, ties.rows()[b.name]) for b, page in pages() if ties.rows().get(b.name, {}).get('kind', 'NONE') != 'NONE']

    def test_the_list_of_ties_is_what_the_list_of_the_44_and_the_answers_make(self):
        self.assertEqual(slurp(ties.LIST), ties.text_of(ties.make()), 'tools/in/ties.json is not what tools/ties.py makes of lists/THE-44.tsv and lists/THE-44-ANSWERS.md')
        doc = json.loads(slurp(ties.LIST))
        self.assertEqual(doc['from'], {'lists/THE-44.tsv': sha(ties.THE_44), 'lists/THE-44-ANSWERS.md': sha(ties.ANSWERS)})
        self.assertEqual(len(doc['birds']), 48)       # the 44, the three birds held by a name that were answered on 13 December 2026, and the one that was answered on 17 December 2026
        for name, row in doc['birds'].items():
            self.assertLessEqual(set(row['says']), set(ties.SAYS), name)
        # every fixed word a row can ask for is a line of the generator's, and none of the generator's is asked for by no row
        asked = {k for row in doc['birds'].values() for k in row['says']}
        have = {k if not k.startswith('subspecies-') or k == 'subspecies-held' else 'subspecies' for k in sections.TIE_WORDS}
        self.assertEqual(asked, have)

    def test_a_bird_without_a_row_shows_no_word_of_a_tie(self):
        seen = 0
        for b, page in pages():
            row = ties.rows().get(b.name)
            if row is not None and row['kind'] != 'NONE':
                continue
            seen += 1
            self.assertIsNone(b.tie, b.slug)
            self.assertIs(b.wds, b.wdr, '%s: the status is read in another item than the page’s, and the bird is not taken by a row of the list of ties' % b.slug)
            self.assertNotIn('wikidata_status', b.spec['sources'], b.slug)
            self.assertNotIn('data-wd="tie:', page, '%s: a word of a tie on the page of a bird that is not taken by a row of the list of ties' % b.slug)
            self.assertNotIn('sx-tie', page, b.slug)
            text = plain(page)
            for key, words in sections.TIE_WORDS.items():
                frame = [w for w in re.split(r'%s|“%s”', words) if len(w.strip()) > 12]
                for w in frame:
                    self.assertNotIn(first.norm(w), text, '%s: the fixed words of a tie (“%s”) on the page of a bird without a row' % (b.slug, w.strip()))
            # the opening of a box that reads another item (“Wikidata’s item Q…, under the name …, says:”); the words
            # “under the name” alone may stand in any page's own lines
            opening = re.escape(first.norm(sections.WD_LINE_TIED.split('%s')[0])) + r'\s*Q\d+' + re.escape(first.norm(sections.WD_LINE_TIED.split('%s')[1]))
            self.assertNotRegex(text, opening, '%s: a box says that it reads another item under a name, and the bird is not taken by a row' % b.slug)
            self.assertEqual([r for r in rows('PAGE-TEXTS.tsv') if r['page'] == 'sections/%s.html' % b.slug and r['key'].startswith('tie:')], [], b.slug)
        self.assertEqual(seen + len(self.tied()), len(pages()))

    def test_a_tied_bird_says_under_which_name_wikidata_holds_what_it_took(self):
        for b, page, row in self.tied():
            p = first.Page(page_path(b))
            said = [(k, t) for k, t in p.of('data-wd') if k.startswith('tie:')]
            own, status_item, article_item = row['card_item'], row['status_item'], row['article_item']
            # the names, read in the pinned bytes of the items: what the row says, and what the page says
            self.assertIn(row['status_held_under_the_name'], self.names(status_item), '%s: the status item does not carry the name the row says' % b.slug)
            self.assertEqual([row['article_held_under_the_name']], self.names(article_item), b.slug)
            want = []
            # at the status: the Conservation part's tile
            want.append(('tie:status:status-name', sections.TIE_WORDS['status-name'] % row['status_held_under_the_name']))
            if status_item != own and 'subspecies-held' in row['says']:
                want.append(('tie:status:subspecies-held', sections.TIE_WORDS['subspecies-held'] % b.name))
            if status_item != own and 'subspecies' in row['says']:
                want.append(('tie:status:subspecies-status', sections.TIE_WORDS['subspecies-status'] % b.name))
            if status_item != own and 'site-link' in row['says']:
                want.append(('tie:status:site-link', sections.TIE_WORDS['site-link']))
            n_status = len(want)
            # at the article: the Sources
            if article_item != own:
                want.append(('tie:article:article-name', sections.TIE_WORDS['article-name'] % row['article_held_under_the_name']))
            if 'title' in row['says']:
                pinned_page = slurp(os.path.join(SRC, b.wp_file))
                came = re.search(r'"wgRedirectedFrom":"((?:[^"\\]|\\.)*)"', pinned_page)
                self.assertIsNotNone(came, '%s: the row takes a link to a redirect as it stands, and the pinned page was not reached under another title' % b.slug)
                linked = json.loads('"%s"' % came.group(1)).replace('_', ' ')
                self.assertEqual(linked, self.raw(article_item)['sitelinks']['enwiki']['title'], b.slug)
                self.assertNotEqual(article(b)['title'], linked, b.slug)
                want.append(('tie:article:title', sections.TIE_WORDS['title'] % (linked, article(b)['title'])))
            if article_item != own and 'subspecies-held' in row['says']:
                want.append(('tie:article:subspecies-held', sections.TIE_WORDS['subspecies-held'] % b.name))
            if article_item != own and 'subspecies' in row['says']:
                want.append(('tie:article:subspecies-article', sections.TIE_WORDS['subspecies-article'] % b.name))
            if article_item != own and 'site-link' in row['says']:
                want.append(('tie:article:site-link', sections.TIE_WORDS['site-link']))
            self.assertEqual(said, want, '%s: the page does not say of its tie what its row of the list of ties asks for, word for word and in its place' % b.slug)
            tile = re.search(r'<div class="sx-tile sx-status" data-status="[^"]*">.*?</div>', page, re.S)
            self.assertIsNotNone(tile, '%s: a tied bird without a status tile' % b.slug)
            self.assertNotEqual(tile.group(0).split('"')[3], 'none', '%s: the row names a status with a reference, the page shows none' % b.slug)
            sources = re.search(r'<section class="part p-sources.*?</section>', page, re.S).group(0)
            item = re.search(r'<li><span data-source="wikipedia">.*?</li>', sources, re.S)
            self.assertIsNotNone(item, '%s: the Sources do not name the article' % b.slug)
            for k, (key, text) in enumerate(want):
                where = tile.group(0) if k < n_status else item.group(0)
                self.assertIn('data-wd="%s">%s</span>' % (key, html.escape(text)), where, '%s: “%s” does not stand %s' % (b.slug, text, 'at the status' if k < n_status else 'at the article, in the Sources'))
            # and they are texts of the page, for the sheet for translation
            mine = {(r['key'], r['text']) for r in rows('PAGE-TEXTS.tsv') if r['page'] == 'sections/%s.html' % b.slug and r['mark'] == 'data-wd'}
            for key, text in want:
                self.assertIn((key, text), mine, '%s: “%s” is no row of PAGE-TEXTS.tsv' % (b.slug, text))
            # in the sheet they are translated in part, by a rule of their own: what stays is a scientific name or a title,
            # and no label that Wikidata has in the language (the sheet has a text once a page, however often the page says it)
            sheet = {r['text']: (r['translate'], r['rule']) for r in sections_texts.rows_of(b) if r['mark'] == 'data-wd' and r['key'].startswith('tie:')}
            self.assertEqual(set(sheet), {text for _, text in want}, '%s: the words of the tie in the sheet for translation are not the ones on the page' % b.slug)
            for key, text in want:
                how, why = sheet.get(text, ('no row', ''))
                self.assertEqual(how, 'part', '%s: “%s” in the sheet for translation' % (b.slug, text))
                self.assertIn('the scientific name', why, '%s: the sheet’s rule for “%s” does not say that the scientific name stays' % (b.slug, text))
                self.assertNotIn('label', why, '%s: the sheet’s rule for “%s” speaks of Wikidata’s labels in the language: the name in these words is no label' % (b.slug, text))
            # the site's own species link is the tie of a bird that no statement ties: the bird's links name the article
            if 'site-link' in row['says']:
                self.assertEqual(sections.LINKS['birds'][b.name].get('w', '').replace('_', ' '), row['article'], b.slug)
                self.assertEqual(row['tie_statements'], [], b.slug)

    def test_what_a_tied_bird_takes_is_what_its_row_names_and_stands_in_the_pinned_items(self):
        for b, page, row in self.tied():
            read, why = ties.hold(row, lambda q: (self.raw(q), ''), b.name)
            self.assertIsNotNone(read, '%s: the row does not hold against the pinned files: %s' % (b.slug, why))
            self.assertEqual(b.wdr['item'], row['article_item'], '%s: the page’s item is not the one whose link gives the article' % b.slug)
            self.assertEqual(b.wds['item'], row['status_item'], '%s: the status is not read in the item the row names' % b.slug)
            st = b.entry('wd:P141')['st']
            self.assertEqual(st['statement'].lower(), row['status_statement'].lower(), '%s: the status shown is not the statement the row names' % b.slug)
            raw = [c for c in self.raw(row['status_item'])['claims']['P141'] if c['id'] == st['statement']]
            self.assertEqual([c['mainsnak']['datavalue']['value']['id'] for c in raw], [row['status_id']], b.slug)
            status = [f for f in b.facts if f['kind'] == 'wd' and f.get('wd') == 'P141']
            self.assertEqual(len(status), 1, b.slug)
            # the article is the one the row's item links: the pinned page carries that title, or was reached under it
            link = self.raw(row['article_item'])['sitelinks']['enwiki']
            self.assertEqual(link['title'], row['article'], b.slug)
            self.assertEqual(sections.SOURCES[b.wp_file]['url'], link['url'], '%s: the pinned article is not the one the row’s item links' % b.slug)
            # every statement of the tie stands in the pinned data of its item, by its id, and is not deprecated
            for s in row['tie_statements']:
                hit = [c for c in self.raw(s['on'])['claims'].get(s['property'], []) if c['id'].lower() == s['statement'].lower()]
                self.assertEqual(len(hit), 1, '%s: the statement of the tie %s does not stand in the pinned data of %s' % (b.slug, s['statement'], s['on']))
                self.assertNotEqual(hit[0]['rank'], 'deprecated', b.slug)
                self.assertEqual(hit[0]['mainsnak']['datavalue']['value']['id'], s['names'], b.slug)
            # the box of a statement read in an item that is not the card's own names that item with its name
            for f in b.facts:
                for ref in [r for r in f['refs'] if r.startswith('wd:')]:
                    wd = b.wd(ref[3:])
                    line = b.wd_line(b.entry(ref)['st'])
                    if wd['item'] != row['card_item']:
                        name = row['status_held_under_the_name'] if wd['item'] == row['status_item'] else row['article_held_under_the_name']
                        self.assertTrue(line.startswith('Wikidata’s item %s, under the name %s, says: ' % (wd['item'], name)), '%s %s: %s' % (b.slug, f['id'], line))
                        self.assertIn(name, self.names(wd['item']), b.slug)
                    else:
                        self.assertTrue(line.startswith('Wikidata’s item of the bird (%s) says: ' % wd['item']), '%s %s: %s' % (b.slug, f['id'], line))
                    self.assertIn(html.escape(line), page, '%s %s: the box does not carry the line' % (b.slug, f['id']))

    def test_the_tie_is_nowhere_shown_as_a_fact(self):
        """The statements that tie two items (a synonym, an original combination, a parent taxon) are the ground on which a
        status or an article is taken from the other item. Most have no reference; none is shown. Held on the page and in its
        record: no statement rests on one, no id of one and none of Wikidata's words for their properties stands anywhere, and an
        item of the row from which nothing is shown (the card's own, the one a tie goes through) is not named."""
        properties = sorted({s['property'] for row in ties.rows().values() for s in row['tie_statements']})
        self.assertTrue(properties)
        self.assertEqual([p for p in properties if p in wikidata_entity.PROPS], [], 'a property of a tie is one the reader tool reads: a statement could rest on it')
        for b, page, row in self.tied():
            text = re.sub(r'data:[a-z/+-]+;base64,[A-Za-z0-9+/=]+', '', page)
            mine = '\n'.join('\t'.join(r.values()) for name in ('FACTS.tsv', 'PAGE-TEXTS.tsv') for r in rows(name) if b.name in (r.get('bird'), ) or r.get('page') == 'sections/%s.html' % b.slug)
            words = set()
            for q in row['items']:
                labels = wikidata_entity.labels_of(slurp(os.path.join(SRC, 'sections/wikidata/%s.html' % q)))
                words |= {labels[p] for p in properties if p in labels}
            self.assertTrue(words or not row['tie_statements'], '%s: the pinned item pages have no words for the properties of the tie' % b.slug)
            for where, hay in (('the page', text), ('the record', mine)):
                for s in row['tie_statements']:
                    self.assertNotIn(s['statement'].lower(), hay.lower(), '%s: %s carries the id of a statement of the tie' % (b.slug, where))
                for w in sorted(words):
                    self.assertNotRegex(first.norm(plain(hay)) if where == 'the page' else hay, r'(?i)\b%s\b' % re.escape(w), '%s: %s carries Wikidata’s words for a property of the tie (“%s”)' % (b.slug, where, w))
                for p in properties:
                    self.assertNotRegex(hay, r'\b%s\b' % p, '%s: %s names the property %s of the tie' % (b.slug, where, p))
                shown = {b.wd(r[3:])['item'] for f in b.facts for r in f['refs'] if r.startswith('wd:')}
                for q in row['items']:
                    if q not in shown:
                        self.assertNotRegex(hay, r'\b%s\b' % q, '%s: %s names %s, an item of the row from which the page shows nothing' % (b.slug, where, q))
            for f in b.facts:
                self.assertFalse(any(r.startswith('wd:') and r[3:].partition(':')[0] in properties for r in f['refs']), '%s %s rests on a statement of the tie' % (b.slug, f['id']))


class APageWithoutANumber(unittest.TestCase):
    """A book whose text pages carry no number (a folio of plates). The pick says of such a page “unnumbered page”
    (tools/batch_choose.py read … --page), and the page says it in those words where it would say “p. 41”."""

    def test_an_unnumbered_page_is_said_in_its_own_words_and_a_numbered_one_as_before(self):
        self.assertEqual(make.page_word('41'), 'p. 41')
        self.assertEqual(make.page_word('unnumbered page'), 'unnumbered page')
        self.assertEqual(make.pages_word(['41', '42']), 'pp. 41–42')
        self.assertEqual(make.pages_word(['41', '43']), 'pp. 41, 43')
        self.assertEqual(make.pages_word(['unnumbered page']), 'unnumbered page')
        self.assertEqual(make.pages_word(['41', 'unnumbered page']), 'p. 41, unnumbered page')
        volume = sorted(make.BOOKS)[0]
        work = make.work_of(volume)

        class Stub:
            def __init__(self, pages):
                self.facts = [{'refs': ['e%d' % k for k in range(len(pages))]}]
                self.entries = {'e%d' % k: {'volume': volume, 'parts': [{'page': p}]} for k, p in enumerate(pages)}

            def entry(self, ref):
                return self.entries[ref]

        self.assertEqual(make.Bird.pages_of(Stub(['unnumbered page', 'unnumbered page']), work), 'Unnumbered page',
                         'the list of sources: a book of which only unnumbered pages are used')
        self.assertEqual(make.Bird.pages_of(Stub(['41', '43', '42']), work), 'pp. 41–43')
        self.assertEqual(make.Bird.pages_of(Stub(['41']), work), 'p. 41')
        self.assertEqual(make.Bird.pages_of(Stub(['41', 'unnumbered page']), work), 'p. 41; unnumbered page')
        self.assertTrue(make.cite_long(volume, 'unnumbered page').endswith(', unnumbered page.'), make.cite_long(volume, 'unnumbered page'))


if __name__ == '__main__':
    unittest.main(verbosity=1)
