#!/usr/bin/env python3
"""sections_plain.py: the record of plain sentences, and the one place where both measures ask it.

    python3 -I -B tools/sections_plain.py hand-out <round> <slug> …     the lines of the pages named that wait on the rule,
                                                                         as items for a second reader. With PLAIN_OF=<article>[,<article>…]
                                                                         in the environment: only the lines that hold a short sentence
                                                                         of one of those articles (by their file names, without .html);
                                                                         the others are named and left for another round
    python3 -I -B tools/sections_plain.py merge <round> [<slug> …]      a round's answers into the record
    python3 -I -B tools/sections_plain.py check                         every file of the record held against the specs

The rule (answered on 16 Dec 2026). Two measures hold every file against every pinned article: the checker's test
of the record (page/test_sections.py, TheRecord) and the hand-over's check (tools/sections_handover.py). A sentence
of five, six or seven words that also stands in ANOTHER bird's article is no finding where a second reader has
read the place and the record says that the line is a plain statement of fact in common words and rests on the
page's own ground. From eight words on, and for a sentence of the page's own bird's article, both measures stay
strict, word for word as they were. Both ask one function, let_through(), and nothing else of this file.

The record: one file a page that has such a line, page/sections/plain/<scientific name>.json:

    {"about": …, "bird": <scientific name>,
     "lines": [{"pointer":  where the line stands in the page's spec (a JSON pointer: /parts/4/tiles/2/line/say),
                "kind":     "statement" | "small line" | "candidate",
                "item":     the name the build's own rounds give the line (a statement's id, note-3, label-7); none for a candidate,
                "of":       [{"article", "place", "words"}]: the short sentences that stood in the line when it was handed
                            out, each by its article's file name, its place there and its count of words. Never its words,
                "readings": [{"round", "verdict", "note", "key_sha256"}]}]}

No word of the line and no word of an article is kept. No spec and no record of readings is changed for it.

The lines. A line of a page's own wording is, in a spec: a statement (an object under "parts" with "id", "say" and
"on"), a small line (the "note" of a ruler, the "whose" of a figure, the "tiles_note" of a row of tiles), or a
candidate (an entry of "candidates": a line that a writer made and no page shows) that has a ground of its own.

The key of a line is made from files alone, so that a measure that has no generator can make it: the SHA-256 of the
line, then " ⟵ ", then its ground joined by " ¦ ". The ground of a statement and of a candidate is the sentences of
the page's own pinned article that its "on" names, word for word as tools/wikipedia_read.py reads them; for a
statement that the page shows this is the key the generator holds a reading to (sections.key_sha256). A statement
or a candidate that rests on anything else (a book's passage, a statement of Wikidata, a card, another line), and
the line of a map ("which"), whose ground is what the map shows as well, has no key here and is never let through. The ground of a small line is what it stands beside in the spec (the ruler
without its note, the figure without its small line, the tile without its line: as JSON with sorted keys), every
statement that a row names by its id, and every sentence of the article that those name. A reading counts for a
line only on the key the line has today: where the line or its ground was changed after it was read, the entry is
unread. A key is read ONCE: merge refuses a second answer on a key, and a hand-out names no line that has a reading
on its present key, whatever the verdict was. A line that was not read "true" stays a finding until it is worded
again; no line is worded so as to meet the rule.

A place is let through where ALL of this holds, and stays a finding in the measure's own words where one does not:
  - the sentence has five, six or seven words by the measure's own count;
  - the place is a line of a page's own wording in its spec, or a place that follows such a line (below);
  - the article is another bird's than the page's;
  - the line as it stands today holds the sentence's words in a row;
  - the page's file of the record has an entry for the line with a reading on the line's present key, and it is "true";
  - the line does not rest on a sentence that stands under a footnote to the Cornell Lab or one of its works (the
    rule on quoted words stands whole beside this one: this tool cannot tell a sound written out in letters from
    plain prose, so it lets no such line through, whatever a reading says; where the footnotes of a sentence cannot
    be told, the same).

A place follows its line where the build itself made it of the line, and the tie is the line's item, never its
words alone:
  - a record of readings (page/sections/readings/, readings.json): the kept "line" of a reading of the same bird and
    the same item, in the line's present words; the "note" of a reading of the same bird and item;
  - this record: the "note" of a reading of the line's own entry;
  - a hand-out and its answers (page/sections/second/): an item's "line" under the same item (a round of the
    build's) or the same pointer (a round of this tool's), in the line's present words; the "note" of its answer;
  - FACTS.tsv: the cell "shown" of a row of the same bird and statement;
  - PAGE-TEXTS.tsv and TEXTS-TO-TRANSLATE.tsv: the cell "text" of a row of the same page: of the same statement
    (mark data-fact), or, for a small line, which these sheets give no item, a cell that is word for word a small
    line of that page (then every small line of the page in those words must be read);
  - the page: the statement's own element (data-fact), the name of its box of sources (its "aria-label"), the
    element of a small line (class note or whose) whose text is word for word that line;
  - the list of small texts seen (page/sections/labels-seen.txt): a line of the list that is word for word a small
    line of a page of the build; every small line of the build in those words must be read.
Anything else (a book's passage, a table of another kind, a file of a tool) is tied to no line and stays a finding.

What a reader is given: the line, its ground as the page has it (the item the build's own round would make of it),
and the question of workshop/told-plain.txt as what the item is told. Never the article's sentence beside it, and
no field of an item holds one. A reader's note is kept as the build's records keep one (tools/sections_readings.py,
cut_for_any). The round: workshop/round_plain.sh.

Standard library only. No request. The measures' part reads files and nothing else; the hand-out and the merge
build the pages named, as the build's own round does.
"""
import hashlib
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import overlap  # noqa: E402
import wikipedia_read  # noqa: E402

FROM = overlap.A_SENTENCE_FROM          # a sentence of fewer words is looked for by neither measure
BELOW = overlap.IN_ORDER_FROM           # from this many words on both measures stay strict
FOLDER = ('page', 'sections', 'plain')
TOLD = os.path.join(os.path.dirname(HERE), 'workshop', 'told-plain.txt')
SMALL = ('note', 'whose', 'tiles_note')  # the small lines of a spec: under a ruler, under a figure, under a row of tiles
ABOUT = ('The record of plain sentences of this bird’s page. A line of the page’s own wording that holds, word for word, a sentence of five, six or seven words of '
         'another bird’s article is named by the pointer of the line in the page’s spec; “of” names each such sentence by its article, its place and its count of '
         'words, never by its words. A second reader was given the line and its ground and was asked whether it is a plain statement of fact in common words that '
         'says only what its ground says; “key_sha256” holds the reading to the very words read and the ground they rest on (tools/sections_plain.py says how it is '
         'made), and a key is read once. Written by tools/sections_plain.py.')
HOW = ('For each item two things are asked, as the item is told: is the line a plain statement of fact in common words, and does it say only what its grounds say? '
       'Answer true, doubt or false, with a note of one or two sentences. The reader is given the line and its grounds, and nothing of any other article.')
# a footnote to the Cornell Lab or one of its works, as the entry of an article's list of references names it
LAB = ('cornell lab', 'birds of the world', 'all about birds', 'ebird', 'macaulay library', 'birdsoftheworld.org', 'allaboutbirds.org', 'ebird.org',
       'macaulaylibrary.org', 'birds.cornell.edu', 'birds of north america online', 'bna.birds')
WORD = re.compile(r"\d[\d,.]*\d|\d|[a-zà-ÿāēīōū]+(?:'[a-z]+)?")       # a word, as tools/overlap.py cuts it
STRING = re.compile(r'"(?:[^"\\]|\\.)*"')
BARE = re.compile(r'[^,\]\}\s]+')
TAG = re.compile(r'<(/?)([A-Za-z][A-Za-z0-9-]*)((?:"[^"]*"|\'[^\']*\'|[^>"\'])*)>')
A, Z = '\ue000', '\ue001'      # two characters of the private use area around a footnote's name: no article has them


# ---------------------------------------------------------------------------------------------- reading files

def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def row_in(words, row):
    """Do the words hold the row, word after word?"""
    n = len(row)
    return any(words[i:i + n] == row for i in range(len(words) - n + 1))


def spans(text, wanted):
    """{the number of a word: (where it begins, where it ends)} in the text, the words cut as tools/overlap.py cuts them."""
    low = text.lower().replace('’', "'").replace('‑', '-')
    back = None
    if len(low) != len(text):               # a letter that lowers to two: the way back from the lowered text
        back = []
        for k, c in enumerate(text):
            back.extend([k] * len(c.lower()))
        back.append(len(text))
    wanted, out = set(wanted), {}
    last = max(wanted) if wanted else -1
    for n, m in enumerate(WORD.finditer(low)):
        if n in wanted:
            out[n] = m.span() if back is None else (back[m.start()], back[m.end() - 1] + 1)
        if n >= last:
            break
    return out


def step(key):
    return '/' + str(key).replace('~', '~0').replace('/', '~1')


def strings_of(text):
    """[(the pointer of a string that is a value of the JSON text, where it begins, where it ends)], in the text's order."""
    out, stack, i, n = [], [], 0, len(text)
    while i < n:
        c = text[i]
        if c == '{':
            stack.append(['o', None, 'key'])
            i += 1
        elif c == '[':
            stack.append(['a', 0, 'value'])
            i += 1
        elif c in '}]':
            stack.pop()
            i += 1
        elif c == '"':
            m = STRING.match(text, i)
            if m is None:
                break
            if stack and stack[-1][0] == 'o' and stack[-1][2] == 'key':
                stack[-1][1] = json.loads(m.group(0))
                stack[-1][2] = 'colon'
            else:
                out.append((''.join(step(f[1]) for f in stack), m.start(), m.end()))
            i = m.end()
        elif c == ':':
            stack[-1][2] = 'value'
            i += 1
        elif c == ',':
            if stack[-1][0] == 'a':
                stack[-1][1] += 1
            else:
                stack[-1][2] = 'key'
            i += 1
        elif c in ' \t\r\n':
            i += 1
        else:
            i = BARE.match(text, i).end()
    return out


def pointer_at(strings, a, z):
    """The pointer of the string value that holds the characters a to z, or None."""
    lo, hi = 0, len(strings)
    while lo < hi:
        mid = (lo + hi) // 2
        if strings[mid][2] <= a:
            lo = mid + 1
        else:
            hi = mid
    if lo < len(strings) and strings[lo][1] < a and z < strings[lo][2]:
        return strings[lo][0]
    return None


def at_pointer(doc, pointer):
    node = doc
    for k in pointer.split('/')[1:]:
        k = k.replace('~1', '/').replace('~0', '~')
        node = node[int(k)] if isinstance(node, list) else node[k]
    return node


class Marked(wikipedia_read._Reader):
    """The build's reader of an article with one thing more: where a footnote's mark stands in a paragraph, its name."""

    def handle_starttag(self, tag, attrs):
        super().handle_starttag(tag, attrs)
        href = dict(attrs).get('href') or ''
        if tag == 'a' and self.para is not None and self.skip and href.startswith('#cite_note'):
            self.para.append(A + href[1:] + Z)


def footnotes_of(path, read):
    """{the place of a sentence: the names of the Lab's works that the footnotes it stands under name}, or None for a
    sentence whose footnotes cannot be told. A sentence stands under its own marks (inside it, or directly after its
    end); where it has none, under the marks that follow next in its paragraph."""
    with open(path, encoding='utf-8') as f:
        page = f.read()
    entries = {m.group(1): html.unescape(m.group(2)).lower() for m in re.finditer(r'<li id="(cite_note[^"]*)"[^>]*>(.*?)</li>', page, re.S)}
    r = Marked()
    r.feed(page)
    bare = lambda s: len(re.sub(r'\s', '', s))
    under = {}
    for sec in r.sections:
        for pn, para in enumerate(sec['paragraphs'], 1):
            marks, seen = [], 0
            for k, piece in enumerate(re.split('%s([^%s]*)%s' % (A, Z, Z), para)):
                if k % 2:
                    marks.append((seen, piece))
                else:
                    seen += bare(piece)
            ids = sorted((s for s, v in read['sentences'].items() if v['section'] == sec['id'] and v['paragraph'] == pn), key=lambda s: read['sentences'][s]['sentence'])
            if sum(bare(read['sentences'][s]['text']) for s in ids) != seen:
                under.update({s: None for s in ids})          # not the paragraph as the build's reader has it
                continue
            at = 0
            for s in ids:
                end = at + bare(read['sentences'][s]['text'])
                own = [m for c, m in marks if at < c <= end]
                if not own:
                    after = [c for c, _ in marks if c > end]
                    own = [m for c, m in marks if after and c == after[0]]
                under[s] = sorted({n for m in own for n in LAB if n in entries.get(m, '')})
                at = end
    return under


class Line:
    def __init__(self, kind, text, parent, field, item, of_the_map=False):
        self.kind, self.text, self.parent, self.field, self.item, self.of_the_map = kind, text, parent, field, item, of_the_map


class Build:
    """One build as its files have it: its specs, its pinned articles, its record of plain sentences. Read when asked, once."""

    def __init__(self, root, sources=None):
        self.root = os.path.abspath(root)
        self.sources = sources or os.path.join(self.root, 'sources')
        self.specs = os.path.join(self.root, 'page', 'sections', 'specs')
        self.plain = os.path.join(self.root, *FOLDER)
        self._spec, self._record, self._article, self._notes, self._lines, self._slugs, self._small = {}, {}, {}, {}, {}, None, None

    def has_a_record(self):
        return os.path.isdir(self.plain) and any(f.endswith('.json') for f in os.listdir(self.plain))

    def names(self):
        return sorted(f[:-5] for f in os.listdir(self.specs) if f.endswith('.json'))

    def spec(self, name):
        if name not in self._spec:
            path = os.path.join(self.specs, name + '.json')
            self._spec[name] = read_json(path) if os.path.isfile(path) else None
        return self._spec[name]

    def of_slug(self, slug):
        if self._slugs is None:
            self._slugs = {self.spec(n).get('slug'): n for n in self.names()}
        return self._slugs.get(slug)

    def record(self, name):
        if name not in self._record:
            path = os.path.join(self.plain, name + '.json')
            self._record[name] = read_json(path) if os.path.isfile(path) else None
        return self._record[name]

    def entries(self, name):
        r = self.record(name)
        return [e for e in r.get('lines', []) if isinstance(e, dict)] if isinstance(r, dict) and isinstance(r.get('lines'), list) else []

    def entry(self, name, pointer):
        return next((e for e in self.entries(name) if e.get('pointer') == pointer), None)

    def article_path(self, name):
        return os.path.join(self.sources, 'sections', 'wikipedia', '%s.html' % self.spec(name)['sources']['wikipedia'])

    def article(self, name):
        """The page's own pinned article as the build reads it, or None where it is not held."""
        if name not in self._article:
            path = self.article_path(name)
            self._article[name] = wikipedia_read.read(path) if os.path.isfile(path) else None
        return self._article[name]

    def lines(self, name):
        """{pointer: Line} of every line of the page's own wording in its spec."""
        if name not in self._lines:
            out, spec = {}, self.spec(name)

            def walk(node, ptr):
                if isinstance(node, dict):
                    if isinstance(node.get('say'), str) and isinstance(node.get('on'), list):
                        if re.fullmatch(r'/candidates/\d+', ptr):
                            out[ptr + '/say'] = Line('candidate', node['say'], node, 'say', None)
                        elif ptr.startswith('/parts/') and isinstance(node.get('id'), str):
                            out[ptr + '/say'] = Line('statement', node['say'], node, 'say', node['id'], of_the_map=ptr.rsplit('/', 1)[-1] == 'which')
                    if ptr.startswith('/parts/'):
                        for f in SMALL:
                            if isinstance(node.get(f), str):
                                out[ptr + step(f)] = Line('small line', node[f], node, f, None)
                    for k, v in node.items():
                        walk(v, ptr + step(k))
                elif isinstance(node, list):
                    for k, v in enumerate(node):
                        walk(v, ptr + step(k))
            if isinstance(spec, dict):
                walk(spec, '')
            self._lines[name] = out
        return self._lines[name]

    def small_lines_in_the_words(self, text):
        """[(name, pointer)] of every small line of the build that is, word for word, this text."""
        if self._small is None:
            self._small = {}
            for n in self.names():
                for p, l in self.lines(n).items():
                    if l.kind == 'small line':
                        self._small.setdefault(' '.join(l.text.split()), []).append((n, p))
        return self._small.get(' '.join(text.split()), [])

    def rests_on(self, name, line):
        """(the sentences of the page's own article that the line's ground names, what else its ground is as text) or
        (None, why) where the line has no ground that a key can be made of."""
        if line.of_the_map:
            return None, 'it is the line of a map (“which”): its ground is what the map shows as well, and the generator alone makes that'
        if line.kind in ('statement', 'candidate'):
            refs = line.parent.get('on') or []
            if not refs or any(not (isinstance(r, str) and r.startswith('wp:')) for r in refs):
                return None, 'it rests on something else than sentences of its own bird’s pinned article' if refs else 'the spec names no ground for it'
            return [r[3:] for r in refs], []
        beside = {k: v for k, v in line.parent.items() if k != line.field}
        ids, refs, more = {}, [], []

        def named(node):
            if isinstance(node, dict):
                if isinstance(node.get('id'), str):
                    ids.setdefault(node['id'], node)
                for v in node.values():
                    named(v)
            elif isinstance(node, list):
                for v in node:
                    named(v)

        def on(node):
            if isinstance(node, dict):
                for k, v in node.items():
                    if k == 'on' and isinstance(v, list):
                        refs.extend(r[3:] for r in v if isinstance(r, str) and r.startswith('wp:') and r[3:] not in refs)
                    elif k == 'of' and isinstance(v, str) and v in ids and ids[v] not in more:
                        more.append(ids[v])
                        on(ids[v])
                    else:
                        on(v)
            elif isinstance(node, list):
                for v in node:
                    on(v)
        named(self.spec(name).get('parts'))
        on(beside)
        return refs, [json.dumps(x, sort_keys=True, ensure_ascii=False, separators=(',', ':')) for x in [beside] + more]

    def key(self, name, pointer):
        """(the key of the line as it stands today, None) or (None, why it has none)."""
        line = self.lines(name).get(pointer)
        if line is None:
            return None, 'the spec has no line of the page’s own wording at this pointer'
        refs, more = self.rests_on(name, line)
        if refs is None:
            return None, more
        article = self.article(name)
        if article is None:
            return None, 'the page’s own pinned article is not held'
        if any(r not in article['sentences'] for r in refs):
            return None, 'its ground names a sentence that the pinned article does not have'
        return sha(line.text + ' ⟵ ' + ' ¦ '.join(more + [article['sentences'][r]['text'] for r in refs])), None

    def under_the_lab(self, name, pointer):
        """Does the line rest on a sentence that stands under a footnote to the Lab (or whose footnotes cannot be told)?"""
        line = self.lines(name)[pointer]
        refs, _ = self.rests_on(name, line)
        if name not in self._notes:
            self._notes[name] = footnotes_of(self.article_path(name), self.article(name))
        return any(self._notes[name].get(r) is None or self._notes[name][r] for r in refs or [])

    def read_true(self, name, pointer, sw=None):
        """The reading by which the line is let through, or None: the entry's reading on the line's present key is
        “true”, the line holds the sentence's words, and it rests on nothing under a footnote to the Lab."""
        line, entry = self.lines(name).get(pointer), self.entry(name, pointer)
        if line is None or entry is None:
            return None
        if sw is not None and not row_in(overlap.words(line.text), sw):
            return None
        key, _ = self.key(name, pointer)
        if key is None:
            return None
        on_the_key = [r for r in entry.get('readings', []) if isinstance(r, dict) and r.get('key_sha256') == key]
        if not on_the_key or on_the_key[-1].get('verdict') != 'true':
            return None
        if self.under_the_lab(name, pointer):
            return None
        return on_the_key[-1]

    def of_the_item(self, name, item):
        """The pointers of the lines of this page whose entry of the record has this item."""
        return [e['pointer'] for e in self.entries(name) if item is not None and e.get('item') == item and isinstance(e.get('pointer'), str)]


_builds = {}


def build_of(top, path):
    """The build a file belongs to: the nearest folder above it, inside the folder that is read, that is a build
    (it holds page/sections/specs) or holds one as its folder build/. None where there is none."""
    top, folder = os.path.abspath(top), os.path.dirname(os.path.abspath(path))
    while True:
        for root in (folder, os.path.join(folder, 'build')):
            if os.path.isdir(os.path.join(root, 'page', 'sections', 'specs')):
                return root
        if folder == top or os.path.dirname(folder) == folder or not (folder + os.sep).startswith(top + os.sep):
            return None
        folder = os.path.dirname(folder)


# ---------------------------------------------------------------------------------------------- the one function

class Through:
    """A place that is let through: what both measures print of it."""

    def __init__(self, where, n, article, place, name, pointer, reading):
        self.where, self.n, self.article, self.place, self.name, self.pointer, self.round = where, n, article, place, name, pointer, reading.get('round')

    def said(self, rel):
        return ('PLAIN     %s (%s): the %d words of a short sentence of “%s” (%s) stand in a line that a second reader has read “true” as a plain statement of fact '
                'in common words (round %s; %s, %s)' % (rel, self.where, self.n, self.article, self.place, self.round, self.name, self.pointer))


def elements_at(text, a, cache={}):
    """(the tag the character stands in, or None; the elements around it from the innermost out, each (name, attributes,
    where its text begins)) for a page."""
    key = (id(text), len(text))
    if cache.get('key') != key:
        tags, i = [], 0
        while True:
            m = TAG.search(text, i)
            if m is None:
                break
            tags.append((m.start(), m.end(), bool(m.group(1)), m.group(2).lower(), m.group(3)))
            i = m.end()
            if not m.group(1) and m.group(2).lower() in ('script', 'style'):      # what stands in them is no markup
                end = text.find('</' + m.group(2), i)
                i = len(text) if end < 0 else end
        cache.clear()
        cache.update(key=key, tags=tags)
    stack, inside = [], None
    for start, end, closing, name, attrs in cache['tags']:
        if start >= a:
            break
        if end > a:
            inside = (name, attrs)
            break
        if closing:
            for k in range(len(stack) - 1, -1, -1):
                if stack[k][0] == name:
                    del stack[k:]
                    break
        elif name not in wikipedia_read.VOID and not attrs.rstrip().endswith('/'):
            stack.append((name, attrs, end))
    return inside, stack[::-1]


def lines_of_a_place(b, path, text, a, z):
    """(where the place stands in its file, [(name, pointer)] of the lines of a page's own wording that the place is
    or follows: every one of them must be read) or (where, []) for a place that is tied to no line."""
    rel = os.path.relpath(path, b.root).replace(os.sep, '/')
    parts, base = rel.split('/'), os.path.basename(path)
    if base.endswith('.json'):
        pointer = pointer_at(strings_of(text), a, z)
        if pointer is None:
            return 'not inside one string', []
        if parts[:2] != ['page', 'sections']:
            return pointer, []
        try:
            doc = json.loads(text)
        except ValueError:
            return pointer, []
        if parts[2:3] == ['specs'] and len(parts) == 4:
            name = base[:-5]
            return pointer, [(name, pointer)] if pointer in b.lines(name) else []
        if parts[2:3] == ['plain'] and len(parts) == 4:
            m = re.fullmatch(r'/lines/(\d+)/readings/\d+/note', pointer)
            e = doc['lines'][int(m.group(1))] if m else None
            return pointer, [(base[:-5], e['pointer'])] if e and isinstance(e.get('pointer'), str) and b.spec(base[:-5]) else []
        if parts[2:] == ['readings.json'] or (parts[2:3] == ['readings'] and len(parts) == 4):
            m = re.fullmatch(r'/readings/(\d+)/(line|note)', pointer)
            if not m:
                return pointer, []
            r = doc['readings'][int(m.group(1))]
            name = r.get('bird')
            if not isinstance(name, str) or b.spec(name) is None:
                return pointer, []
            tied = b.of_the_item(name, r.get('fact'))
            if m.group(2) == 'line':
                tied = [p for p in tied if p in b.lines(name) and b.lines(name)[p].text == r.get('line')]
            return pointer, [(name, p) for p in tied]
        if parts[2:3] == ['second'] and len(parts) == 5:
            folder, answers = os.path.dirname(path), base.endswith('-answers.json')
            given = doc
            if answers:
                beside = os.path.join(folder, base[:-len('-answers.json')] + '.json')
                given = read_json(beside) if os.path.isfile(beside) else {}
            name = given.get('scientific')
            items = {it.get('id'): it for it in given.get('items', []) if isinstance(it, dict)}
            m = re.fullmatch(r'/answers/(\d+)/note', pointer) if answers else re.fullmatch(r'/items/(\d+)/line', pointer)
            if not m or not isinstance(name, str) or b.spec(name) is None:
                return pointer, []
            it = items.get(doc['answers'][int(m.group(1))].get('id')) if answers else doc['items'][int(m.group(1))]
            if not isinstance(it, dict):
                return pointer, []
            tied = [it['pointer']] if parts[3].startswith('plain-round-') and isinstance(it.get('pointer'), str) else b.of_the_item(name, it.get('id'))
            tied = [p for p in tied if p in b.lines(name) and (answers or b.lines(name)[p].text == it.get('line'))]
            return pointer, [(name, p) for p in tied]
        return pointer, []
    if rel == 'page/sections/labels-seen.txt':
        start = text.rfind('\n', 0, a) + 1
        end = text.find('\n', z)
        return 'line %d' % (text.count('\n', 0, start) + 1), b.small_lines_in_the_words(text[start:len(text) if end < 0 else end])
    if base in ('FACTS.tsv', 'PAGE-TEXTS.tsv', 'TEXTS-TO-TRANSLATE.tsv'):
        start = text.rfind('\n', 0, a) + 1
        end = text.find('\n', z)
        cells = text[start:len(text) if end < 0 else end].split('\t')
        head = text.split('\n', 1)[0].split('\t')
        row, col = dict(zip(head, cells)), text.count('\t', start, a)
        column = head[col] if col < len(head) else ''
        where = 'row %d, column “%s”' % (text.count('\n', 0, start) + 1, column)
        if base == 'FACTS.tsv':
            name = row.get('bird')
            if column != 'shown' or not name or b.spec(name) is None:
                return where, []
            return where, [(name, p) for p in b.of_the_item(name, row.get('fact')) if p in b.lines(name) and b.lines(name)[p].kind == 'statement']
        name = b.of_slug(os.path.basename(row.get('page', ''))[:-len('.html')])
        if column != 'text' or name is None:
            return where, []
        if row.get('mark') == 'data-fact':
            return where, [(name, p) for p in b.of_the_item(name, row.get('key')) if p in b.lines(name) and b.lines(name)[p].kind == 'statement']
        return where, [(n, p) for n, p in b.small_lines_in_the_words(cells[col]) if n == name]
    if base.endswith('.html') and os.path.basename(os.path.dirname(os.path.abspath(path))) == 'sections':
        slug = base[:-len('.html')]
        name = b.of_slug(slug)
        if name is None:
            return 'a page that no spec of the build names', []
        inside, around = elements_at(text, a)
        if inside is not None:
            m = re.search(r'\s(?:popovertarget|id)="p-%s-([^"]+)"' % re.escape(slug), inside[1])
            if not m or ' aria-label="' not in inside[1]:
                return 'inside the tag <%s>' % inside[0], []
            item = html.unescape(m.group(1))
            return 'the name of the box of sources of the statement “%s”' % item, [(name, p) for p in b.of_the_item(name, item) if p in b.lines(name) and b.lines(name)[p].kind == 'statement']
        for tag, attrs, begins in around:
            m = re.search(r'\sdata-fact="([^"]+)"', attrs)
            if m:
                item = html.unescape(m.group(1))
                return 'the element of the statement “%s”' % item, [(name, p) for p in b.of_the_item(name, item) if p in b.lines(name) and b.lines(name)[p].kind == 'statement']
            cls = re.search(r'\sclass="([^"]*)"', attrs)
            if cls and set(cls.group(1).split()) & {'note', 'whose'}:
                end = text.find('</%s' % tag, begins)
                shown = html.unescape(re.sub(r'<[^>]+>', '', text[begins:len(text) if end < 0 else end]))
                return 'the element of a small line of the class “%s”' % cls.group(1), [(n, p) for n, p in b.small_lines_in_the_words(shown) if n == name]
        return 'the text of the page, in no element of a line', []
    return 'a file that holds no line of a page', []


def with_their_places(text, found):
    """What a measure found, each with the number of its first word, for a measure whose search does not give it. Both
    measures go through the words of a file once, from the first to the last, and at each word through the sentences
    that begin with it: so what they find is in the order of the words, and the first place at or after the place of
    the one before, not yet taken by the same sentence, is the place of each."""
    w, at, taken, out = overlap.words(text), 0, set(), []
    for i, article, place, sw in found:
        if i is None:
            j = at
            while j <= len(w) - len(sw) and (w[j:j + len(sw)] != sw or (j, article, place) in taken):
                j += 1
            i = j if j <= len(w) - len(sw) else None
        if i is not None:
            at = i
            taken.add((i, article, place))
        out.append((i, article, place, sw))
    return out


def let_through(top, path, text, found, build=None, sources=None):
    """The one function that both measures ask. `found`: what the measure found in the text of one file, in its own
    order: [(the number of the first word, or None where the measure's search does not give it; the article by its
    file's name; the sentence's place there; its words)].
    Gives back a list as long: None for a place that stays a finding, a Through for one that is let through.

    `top` is the folder the measure reads; `build` and `sources` name the build and its pinned sources where the
    measure knows them (the checker), else the build is the one the file lies in or beside, and its sources its own."""
    out = [None] * len(found)
    root = build or build_of(top, path)
    if root is None or not found:
        return out
    key = (os.path.abspath(root), sources)
    if key not in _builds:
        _builds[key] = Build(root, sources)
    b = _builds[key]
    if not b.has_a_record():
        return out
    short = [k for k, (i, article, place, sw) in enumerate(found) if FROM <= len(sw) < BELOW]
    if not short:
        return out
    if any(f[0] is None for f in found):
        found = with_their_places(text, found)
    at = spans(text, [found[k][0] for k in short if found[k][0] is not None] + [found[k][0] + len(found[k][3]) - 1 for k in short if found[k][0] is not None])
    for k in short:
        i, article, place, sw = found[k]
        if i is None or i not in at or i + len(sw) - 1 not in at:
            continue
        where, tied = lines_of_a_place(b, path, text, at[i][0], at[i + len(sw) - 1][1])
        readings = []
        for name, pointer in tied:
            if b.spec(name)['sources']['wikipedia'] == article:             # the page's own bird's article: strict, as it was
                readings = []
                break
            readings.append((name, pointer, b.read_true(name, pointer, sw)))
        if readings and all(r for _, _, r in readings):
            name, pointer, reading = readings[0]
            out[k] = Through(where, len(sw), article, place, name, pointer, reading)
    return out


# ---------------------------------------------------------------------------------------------- the record

def write_json(path, doc):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write('\n')


def told():
    with open(TOLD, encoding='utf-8') as f:
        return ' '.join(f.read().split())


def short_sentences(paths):
    """{the first FROM words: [(the article's file name, the place, the words)]} of every sentence of five to seven
    words of the pinned articles named."""
    starts = {}
    for path in paths:
        for sid, v in wikipedia_read.read(path)['sentences'].items():
            w = overlap.words(v['text'])
            if FROM <= len(w) < BELOW:
                starts.setdefault(tuple(w[:FROM]), []).append((os.path.basename(path)[:-len('.html')], sid, w))
    return starts


def held_in(text, starts, own):
    """The short sentences of other birds' articles that a line holds, word after word: [{article, place, words}]."""
    w, out = overlap.words(text), []
    for i in range(len(w) - FROM + 1):
        for article, sid, sw in starts.get(tuple(w[i:i + FROM]), ()):
            one = {'article': article, 'place': sid, 'words': len(sw)}
            if w[i:i + len(sw)] == sw and article != own and one not in out:
                out.append(one)
    return sorted(out, key=lambda o: (o['article'], o['place']))


def second_folder(rnd):
    return os.path.join(os.path.dirname(HERE), 'page', 'sections', 'second', 'plain-round-%s' % rnd)


def hand_out(rnd, slugs):
    import sections_readings as R
    sections = R.sections
    b = Build(os.path.dirname(HERE), sections.SOURCES_DIR)
    starts = short_sentences(R.pinned_articles())
    folder = second_folder(rnd)
    os.makedirs(folder, exist_ok=True)
    said = []
    only = [a for a in os.environ.get('PLAIN_OF', '').split(',') if a]
    for bird, _ in sections.build(R.names_of(slugs)):
        if bird.slug not in slugs:
            continue
        name, own, todo, left = bird.name, bird.spec['sources']['wikipedia'], [], []
        of_the_build = R.items_of(bird)
        taken = set()
        for pointer, line in b.lines(name).items():
            of = held_in(line.text, starts, own)
            if not of:
                continue
            if only and not any(o['article'] in only for o in of):
                left.append('%s (%s): not handed out in this round: it holds no short sentence of the articles named (PLAIN_OF)' % (pointer, line.kind))
                continue
            key, why = b.key(name, pointer)
            if key is None:
                left.append('%s (%s): not handed out: %s' % (pointer, line.kind, why))
                continue
            if b.under_the_lab(name, pointer):
                left.append('%s (%s): not handed out: it rests on a sentence under a footnote to the Cornell Lab, or one whose footnotes cannot be told; the rule on quoted words lets no reading count for it' % (pointer, line.kind))
                continue
            entry = b.entry(name, pointer)
            was = [r for r in (entry or {}).get('readings', []) if r.get('key_sha256') == key]
            if was:
                if was[-1].get('verdict') != 'true':
                    left.append('%s (%s): not handed out: read “%s” in round %s on its present words, and a key is read once; it stays a finding until the line is worded again'
                                % (pointer, line.kind, was[-1].get('verdict'), was[-1].get('round')))
                continue
            if line.kind == 'candidate':
                it = {'id': 'candidate-%s' % pointer.split('/')[2], 'kind': 'say', 'line': line.text, 'grounds': [bird.ground(r) for r in line.parent['on']]}
                item = None
            else:
                same = [x for x in of_the_build if x['id'] not in taken and x['line'] == line.text and
                        (x['id'] == line.item if line.kind == 'statement' else x['kind'] == ('label' if line.field == 'whose' else 'note'))]
                if not same:
                    left.append('%s (%s): not handed out: the page shows no item of these words' % (pointer, line.kind))
                    continue
                it = {k: same[0][k] for k in ('id', 'kind', 'line', 'grounds')}
                item = same[0]['id']
                taken.add(item)
                it['told'] = list(same[0].get('told', []))
            it['told'] = [told()] + it.get('told', [])
            it.update(pointer=pointer, key_sha256=key, of=of, item=item)
            it['is'] = line.kind
            todo.append(it)
        path = os.path.join(folder, bird.slug + '.json')
        if todo:
            write_json(path, {'bird': bird.spec['name'], 'scientific': name, 'round': rnd, 'how': HOW, 'items': todo})
        said.append('%-24s %3d lines to read (%s)%s' % (bird.slug, len(todo), ', '.join('%s %d' % (k, sum(1 for i in todo if i['is'] == k)) for k in ('statement', 'small line', 'candidate')),
                                                        ''.join('\n    ' + l for l in left)))
    print('== round %s: the lines that wait on the rule on a short sentence of another bird’s article' % rnd)
    print('\n'.join(said))


def merge(rnd, slugs=None):
    import sections_readings as R
    sections = R.sections
    b = Build(os.path.dirname(HERE), sections.SOURCES_DIR)
    folder = second_folder(rnd)
    slugs = slugs or sorted(f[:-len('-answers.json')] for f in os.listdir(folder) if f.endswith('-answers.json'))
    refused, write, said = [], [], []
    for slug in slugs:
        doc = read_json(os.path.join(folder, slug + '.json'))
        answers = read_json(os.path.join(folder, slug + '-answers.json'))['answers']
        name, items = doc['scientific'], {it['id']: it for it in doc['items']}
        missing = set(items) - {a.get('id') for a in answers}
        if missing:
            refused.append('%s: no answer for %s' % (slug, ', '.join(sorted(missing))))
            continue
        path = os.path.join(b.plain, name + '.json')
        record = read_json(path) if os.path.isfile(path) else {'about': ABOUT, 'bird': name, 'lines': []}
        for a in answers:
            if a.get('id') not in items:
                continue
            it = items[a['id']]
            if a.get('verdict') not in ('true', 'doubt', 'false'):
                refused.append('%s: %s: a verdict is true, doubt or false, not %r' % (slug, a['id'], a.get('verdict')))
                continue
            key, why = b.key(name, it['pointer'])
            if key != it['key_sha256']:
                refused.append('%s: %s (%s): the line or its ground is not what was handed out (%s): hand it out again'
                               % (slug, a['id'], it['pointer'], why or 'its key today is another'))
                continue
            entry = next((e for e in record['lines'] if e['pointer'] == it['pointer']), None)
            if entry is None:
                entry = {'pointer': it['pointer'], 'kind': it['is'], 'item': it['item'], 'of': [], 'readings': []}
                record['lines'].append(entry)
            if any(r['key_sha256'] == key for r in entry['readings']):
                refused.append('%s: %s (%s): this key has a reading already, and a key is read ONCE: the second answer is not taken' % (slug, a['id'], it['pointer']))
                continue
            entry.update(kind=it['is'], item=it['item'])
            entry['of'] = sorted([o for o in entry['of'] if o not in it['of']] + it['of'], key=lambda o: (o['article'], o['place']))
            entry['readings'].append({'round': rnd, 'verdict': a['verdict'], 'note': R.cut_for_any(a.get('note', ''), R.rows_of(name)), 'key_sha256': key})
        record['lines'].sort(key=lambda e: e['pointer'])
        write.append((path, record))
        said.append('%-28s %s' % (slug, ', '.join('%s %d' % (v, sum(1 for a in answers if a.get('id') in items and a.get('verdict') == v)) for v in ('true', 'doubt', 'false'))))
    if refused:
        raise SystemExit('REFUSED, and nothing is written:\n  ' + '\n  '.join(refused))
    for path, record in write:
        write_json(path, record)
    print('\n'.join(said))
    print('round %s: the answers of %d pages taken into %s' % (rnd, len(write), '/'.join(FOLDER)))


def check():
    """Every file of the record: its form, and each entry against the spec as it stands today. What is wrong, by name."""
    b = Build(os.path.dirname(HERE), os.environ.get('BIRD_SIDE_SOURCES'))
    wrong, files, entries, true = [], 0, 0, 0
    for f in sorted(os.listdir(b.plain)) if os.path.isdir(b.plain) else []:
        if not f.endswith('.json'):
            wrong.append('%s: not a file of the record (one file a page, <scientific name>.json)' % f)
            continue
        files += 1
        name = f[:-5]
        try:
            doc = read_json(os.path.join(b.plain, f))
        except ValueError as e:
            wrong.append('%s: not JSON (%s)' % (f, e))
            continue
        if not isinstance(doc, dict) or sorted(doc) != ['about', 'bird', 'lines'] or doc.get('bird') != name or doc.get('about') != ABOUT or not isinstance(doc['lines'], list):
            wrong.append('%s: not the form of the record: “about” (the tool’s own words), “bird” (the file’s name) and “lines”' % f)
            continue
        if b.spec(name) is None:
            wrong.append('%s: no spec of the build has this name' % f)
            continue
        own = b.spec(name)['sources']['wikipedia']
        for n, e in enumerate(doc['lines']):
            entries += 1
            at = '%s: /lines/%d' % (f, n)
            if not isinstance(e, dict) or sorted(e) != ['item', 'kind', 'of', 'pointer', 'readings'] or not isinstance(e['of'], list) or not isinstance(e['readings'], list) \
                    or not isinstance(e['pointer'], str) or not e['readings']:
                wrong.append('%s: not the form of an entry: “pointer”, “kind”, “item”, “of” and at least one of “readings”' % at)
                continue
            at += ' (%s)' % e['pointer']
            if [x['pointer'] for x in doc['lines'] if isinstance(x, dict)].count(e['pointer']) > 1:
                wrong.append('%s: the pointer has two entries' % at)
            line = b.lines(name).get(e['pointer'])
            for r in e['readings']:
                if not isinstance(r, dict) or sorted(r) != ['key_sha256', 'note', 'round', 'verdict'] or r['verdict'] not in ('true', 'doubt', 'false') \
                        or not re.fullmatch(r'[0-9a-f]{64}', str(r['key_sha256'])) or not isinstance(r['note'], str):
                    wrong.append('%s: a reading is not “round”, “verdict” (true, doubt or false), “note” and “key_sha256”' % at)
            keys = [r.get('key_sha256') for r in e['readings'] if isinstance(r, dict)]
            if len(set(keys)) != len(keys):
                wrong.append('%s: a key has two readings, and a key is read once' % at)
            for o in e['of']:
                if not isinstance(o, dict) or sorted(o) != ['article', 'place', 'words'] or not isinstance(o['words'], int):
                    wrong.append('%s: “of” names a sentence by “article”, “place” and “words” (a count), and by nothing else' % at)
                    continue
                if not FROM <= o['words'] < BELOW:
                    wrong.append('%s: an entry for a sentence of %d words (“%s”, %s): the rule is for five, six and seven words' % (at, o['words'], o['article'], o['place']))
                if o['article'] == own:
                    wrong.append('%s: an entry for a sentence of the page’s own bird’s article (“%s”, %s): the rule is for another bird’s' % (at, o['article'], o['place']))
                path = os.path.join(b.sources, 'sections', 'wikipedia', o['article'] + '.html')
                if os.path.isfile(path):
                    s = wikipedia_read.read(path)['sentences'].get(o['place'])
                    if s is None or len(overlap.words(s['text'])) != o['words']:
                        wrong.append('%s: “%s” has no sentence of %d words at %s today' % (at, o['article'], o['words'], o['place']))
            if line is None:
                wrong.append('%s: UNREAD: the spec has no line of the page’s own wording at this pointer today' % at)
                continue
            if line.kind != e['kind']:
                wrong.append('%s: the line is a %s today, the entry says “%s”' % (at, line.kind, e['kind']))
            today, why = b.key(name, e['pointer'])
            if today is None:
                wrong.append('%s: UNREAD: the line has no key today: %s' % (at, why))
            elif today not in keys:
                wrong.append('%s: UNREAD: the line or its ground was changed after it was read (no reading has the key of today): hand it out again' % at)
            else:
                true += e['readings'][keys.index(today)]['verdict'] == 'true'
    for w in wrong:
        print(w)
    print('%d files of the record of plain sentences, %d lines; %d read “true” on the words of today; %d things named' % (files, entries, true, len(wrong)))
    return 1 if wrong else 0


def main(argv):
    if len(argv) >= 3 and argv[0] == 'hand-out':
        hand_out(argv[1], argv[2:])
        return 0
    if len(argv) >= 2 and argv[0] == 'merge':
        merge(argv[1], argv[2:])
        return 0
    if argv == ['check']:
        return check()
    raise SystemExit(__doc__)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
