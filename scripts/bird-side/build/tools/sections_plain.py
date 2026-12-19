#!/usr/bin/env python3
"""sections_plain.py: the record of plain sentences, and the one place where both measures ask it.

    python3 -I -B tools/sections_plain.py hand-out <round> <slug> …     the lines of the pages named that wait on the rule,
                                                                         as items for a second reader. With PLAIN_OF=<article>[,<article>…]
                                                                         in the environment: only the lines that hold a short sentence
                                                                         of one of those articles (by their file names, without .html);
                                                                         the others are named and left for another round
    python3 -I -B tools/sections_plain.py merge <round> [<slug> …]      a round's answers into the record
    python3 -I -B tools/sections_plain.py check                         every file of the record held against the specs
                                                                         and, for a passage of a book, against the page's data file
    python3 -I -B tools/sections_plain.py hand-out-passages <round> <slug> …   the passages of books of the pages named that wait on
                                                                         the leg for a book's own passage (below), as items for
                                                                         a second reader; PLAIN_OF as for the lines
    python3 -I -B tools/sections_plain.py merge-passages <round> [<slug> …]    that round's answers into the record
    python3 -I -B tools/sections_plain.py cut-notes                     the notes of the passages' readings that the record holds,
                                                                         each cut as merge-passages cuts a note (below); a file
                                                                         is written only where a note of it changes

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
  - the page's file of the record has an entry for the line with a reading on the line's present key, and it is "true".

The rule on quoted words (its two kinds: words that an article itself sets as a quotation from the Cornell Lab, shown
in a box or a figure; a sound written out in letters under a footnote to the Lab) stands whole beside this rule and
is held on every hand-over by its own two readings; this tool lets no reading stand for it.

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
Anything else (a book's passage, a table of another kind, a file of a tool) is tied to no line; it stays a finding
but where the leg for a book's own passage (below) lets it through.

What a reader is given: the line, its ground as the page has it (the item the build's own round would make of it),
and the question of workshop/told-plain.txt as what the item is told. Never the article's sentence beside it, and
no field of an item holds one. A reader's note is kept as the build's records keep one (tools/sections_readings.py,
cut_for_any). The round: workshop/round_plain.sh.

The leg for a book's own passage (answered on 16 Dec 2026). A sentence of five, six or seven words of ANOTHER bird's
article that stands inside a passage which the page holds as a book's own words is no finding where a second reader
has read the passage and the record says so, one reader's word a passage. The passage itself is never worded again,
cut or dropped, by this tool or for it. Both measures ask the same one function; the leg lives behind it, and where
no file of the record holds an entry of a passage it is never entered: both measures and every command of this file
then print and write what they did before.

The record of a passage: a second list in the page's own file of the record, beside "lines". A file that holds no
passage keeps the form above and its bytes:

    {"about": …, "bird": <scientific name>, "lines": [… as above, or none],
     "passages": [{"passage":  the id of the passage in the page's data file (data/<scientific name>.json, "items"),
                   "words":    [the number of the first word of the stretch, the number of its last word], counted
                               from 1 in the passage as the page shows it (its parts joined as the data file says
                               they join), the words cut as tools/overlap.py cuts them,
                   "of":       [{"article", "place", "words"}], as for a line: never a word,
                   "readings": [{"round", "verdict", "note", "key_sha256"}]}]}

An entry is a passage AND a stretch of it: a reading "true" stands for every sentence of five to seven words of
another bird's article that is that stretch, word for word; another stretch of the same passage is another entry and
another reading. The key of a stretch is made from the data file alone: the SHA-256 of the passage as the page shows
it, then " ⟵ ", then "words <first> to <last>". A reading counts only on the key of today, and a key is read ONCE:
merge-passages refuses a second answer, and hand-out-passages names no stretch that has a reading on its present
key, whatever the verdict was. A passage that was not read "true" stays a finding and stays as it is. No data file,
no spec, no record of readings and no working list is changed for it.

A place is let through on a passage's reading where ALL of this holds, and stays a finding in the measure's own
words where one does not:
  - the sentence has five, six or seven words by the measure's own count;
  - the place is not let through on a line's reading already, and it is no line of a page's own wording: a
    statement or a candidate that rests on a passage is a line and never follows the passage, and the note of a
    reading follows the line where a line of the reading's own item holds the sentence's words today;
  - the place is a passage that the page's data file holds as a book's own words, or a place that follows one
    (below): an item of the kind "quotation" whose checks say that it is proved against its book ("words_script")
    and was read a second time against the scan with nothing left open ("words_second_reading": the two things the
    generator asks before a page may rest on it);
  - the article is another bird's than the page's;
  - the passage as it stands today holds the sentence's words in a row, and EVERY stretch of it that is those words
    has an entry of the record with a reading on the stretch's present key, and it is "true". A stretch that has
    two entries in the page's file is not let through, whatever the two say: only a file written by hand holds
    two, and check names it.

A place follows its passage where the build itself made it of the passage, and the tie is the page (the bird) and
the passage's id, never the words alone:
  - the page's data file (data/<scientific name>.json): the two fields "text_layer" and "text" of a part of the entry;
  - FACTS.tsv: the cell "passage" of a row of the same bird whose "entry" is the passage and whose "source_kind" is
    "book" (a statement that rests on it), in the passage's present words;
  - PAGE-TEXTS.tsv and TEXTS-TO-TRANSLATE.tsv: the cell "text" of a row of the same page with the mark
    data-passage and the passage's id as its key, in the passage's present words;
  - the page: the element that carries data-passage="<id>", in the passage's present words;
  - a record of readings: the "note" of a reading of the same bird whose own "rests_on" names the passage (an item
    that rested on it when it was read), where no line of that item holds the sentence's words today;
  - the working lists of the same bird: tools/in/picks/<scientific name>.json, a part of the same entry
    (/items/<id>/parts/…), and tools/in/second-reading/<scientific name>.json, the words given for a part of it
    (/entries/<id>-<part>/words, and "read_again" there);
  - this record: the "note" of a reading of the passage's own entry; and a round of this tool
    (page/sections/second/passage-round-<round>/): an item's "line" (the passage with the two marks, in its
    present words) and the "note" of its answer;
  - a working file of the first layout's second readings (the build's folder second/), where the file's own fields
    or its path name the bird AND its fields name the passage: the "words" of an object that names the passage by
    "entry" or by "key" (<id>-<part>, of the kind "item"); the field "what" of an item of a file …-result.json
    whose hand-out beside it (the same name without -result) gives the passage for the same bird and "fact"; and,
    where no field names it, a place around which the passage's present words stand whole, word for word, in the
    same string of a JSON file or in a text file;
  - a tool of the build (tools/*.py): a string of a literal whose keys name the bird, then "items", then the
    passage's id, then "parts" (the working list as a tool lays it down).
Anything else (the same words in another page's data file, in a file that names another bird or no bird, in a
line that rests on the passage) is tied to no passage and stays a finding.

What a reader of a passage is given: the passage whole as the page shows it, with two marks around the stretch
(⟦ and ⟧: no passage, page or article of the build holds one, and a passage that does is not handed out); the
credit that a page prints under the passage as its ground; and the question of workshop/told-passage.txt as what
the item is told. Never the article's sentence, never an article's name, and nothing that says an article has the
words too ("of" and "key_sha256" lie in the item for the merge; workshop/read_round.py gives a reader an item's
"id", "kind", "line", "grounds" and "told" and nothing else). The round: workshop/round_passage.sh. A passage one
of whose parts is no object is not handed out: the hand-out names it with that reason, as it names every stretch
it leaves, and hands the page's other passages out.

The note of a passage's reading. merge-passages keeps a reader's note as the build's records keep one
(tools/sections_readings.py, cut_for_any) and then cuts every row of five words or more that the note shares with
the words of the marked stretch, to the row's first three words and the mark, as cut_short cuts a row: the
question asks the reader for no more than four words in a row, and the stretch is what an article has too. A note
without such a row is written byte for byte as it was; the key, the verdict and the round are what they were;
the note of a line's reading is kept as it always was. cut-notes does the same to the notes that a record holds
already, by the words of each entry's stretch in the passage as it stands today: it writes a file only where a
note of it changes, changes nothing else of an entry, and prints the file, the passage's id, the stretch's place
and the length of the row, never a word; an entry whose passage the data file does not hold today is left, and
named. check names a note that still holds such a row in a line of its own ("NOTE …"): that line is no thing
named, and the check ends as it would without it.

Standard library only. No request. The measures' part reads files and nothing else; the hand-out and the merge
build the pages named, as the build's own round does.
"""
import ast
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
WORD = re.compile(r"\d[\d,.]*\d|\d|[a-zà-ÿāēīōū]+(?:'[a-z]+)?")       # a word, as tools/overlap.py cuts it
STRING = re.compile(r'"(?:[^"\\]|\\.)*"')
BARE = re.compile(r'[^,\]\}\s]+')
TAG = re.compile(r'<(/?)([A-Za-z][A-Za-z0-9-]*)((?:"[^"]*"|\'[^\']*\'|[^>"\'])*)>')
# ---- the leg for a book's own passage
PASSAGES = 'passages'                    # the second list of a file of the record, beside "lines"
ROUND = 'passage-round-'                 # the folder of a round of passages under page/sections/second/
TOLD_PASSAGE = os.path.join(os.path.dirname(HERE), 'workshop', 'told-passage.txt')
QUOTATION, PROVED = 'quotation', 'proved'            # the kind of an item of a data file that is a book's own words; what tools/build_data.py writes of one that tools/proof.py proves
READ_TWICE = 'read against the picture a second time'        # what the generator asks of a passage's second reading (page/sections.py, READ_TWICE) …
OPEN_ANSWER = 'NOT YET LOOKED AT'                             # … and what it refuses in it (page/sections.py, OPEN_ANSWER)
MARKS = ('⟦', '⟧')                       # set around the stretch in the copy of the passage that a reader is given: no passage, page or article of the build holds one
NOTE_ROW = overlap.RUN_LIMIT - 1         # the note of a passage's reading may hold this many words in a row of its stretch, and no more (the question asks for no more)
ABOUT_PASSAGES = (' Under “passages”: a passage of a book that the page’s data file holds as the book’s own words and that holds, word for word, such a sentence '
                  'is named by its id in the data file and by the numbers of the first and the last word of the stretch (“words”, counted from 1 in the passage as '
                  'the page shows it); “of” as for a line. A second reader was given the passage whole, with its credit and with the stretch marked, and was asked '
                  'whether the marked words are a plain statement of fact in common words; “key_sha256” holds the reading to the passage’s very words and to the '
                  'stretch’s place, and a key is read once. The passage itself is never worded again, cut or dropped.')
HOW_PASSAGE = ('For each item one thing is asked, as the item is told: are the marked words of the passage a plain statement of fact in common words? Answer true, doubt '
               'or false, with a note of one or two sentences. The reader is given the passage whole with the credit that a page prints under it, and nothing of any article.')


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


def same_words(a, b):
    """Are the two texts the same but for how their blanks are set?"""
    return isinstance(a, str) and isinstance(b, str) and ' '.join(a.split()) == ' '.join(b.split())


def shown(entry):
    """The words of an entry of a data file as a page shows them: its parts, joined as the data file says they join
    (page/make.py, words; made here from the file alone, so that a measure that has no generator can make it)."""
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
        self._spec, self._record, self._article, self._lines, self._slugs, self._small = {}, {}, {}, {}, None, None
        self._data, self._any_passage, self.places_of_passages = {}, None, 0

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

    def read_true(self, name, pointer, sw=None):
        """The reading by which the line is let through, or None: the entry's reading on the line's present key is
        “true”, and the line holds the sentence's words. The rule on quoted words (its two kinds) stands whole beside
        this rule and is held on every hand-over by its own two readings: no reading of this record stands for it."""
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
        return on_the_key[-1]

    def of_the_item(self, name, item):
        """The pointers of the lines of this page whose entry of the record has this item."""
        return [e['pointer'] for e in self.entries(name) if item is not None and e.get('item') == item and isinstance(e.get('pointer'), str)]


    # ---- a book's own passage

    def data(self, name):
        """The page's data file as the build holds it (data/<scientific name>.json), or None."""
        if name not in self._data:
            path = os.path.join(self.root, 'data', name + '.json')
            try:
                self._data[name] = read_json(path) if os.path.isfile(path) else None
            except ValueError:
                self._data[name] = None
        return self._data[name]

    def passage(self, name, pid):
        """The entry that the page's data file holds under this id as a book's own words, or None: an item of the kind
        "quotation" that is proved against its book and was read a second time against the scan with nothing left open,
        by the fields the generator asks before a page may rest on it. A page is a bird that has a spec."""
        doc = self.data(name) if isinstance(name, str) and isinstance(pid, str) and self.spec(name) is not None else None
        items = doc.get('items') if isinstance(doc, dict) else None
        e = next((x for x in items if isinstance(x, dict) and x.get('id') == pid), None) if isinstance(items, list) else None
        if e is None or e.get('kind') != QUOTATION:
            return None
        if not isinstance(e.get('parts'), list) or not e['parts'] or any(not isinstance(p, dict) or not isinstance(p.get('text'), str) for p in e['parts']):
            return None
        checks = e.get('checks') if isinstance(e.get('checks'), dict) else {}
        if checks.get('words_script') != PROVED:                    # proved against its book
            return None
        second = checks.get('words_second_reading')
        if not isinstance(second, str) or not second.startswith(READ_TWICE) or OPEN_ANSWER in second:        # read a second time against the scan
            return None
        return e

    def passages_read(self, name):
        """The entries of passages in the page's file of the record."""
        r = self.record(name)
        return [e for e in r[PASSAGES] if isinstance(e, dict)] if isinstance(r, dict) and isinstance(r.get(PASSAGES), list) else []

    def holds_a_passage(self):
        """Does a file of the record hold an entry of a passage? Where none does the leg is never entered."""
        if self._any_passage is None:
            self._any_passage = False
            for f in sorted(os.listdir(self.plain)) if os.path.isdir(self.plain) else []:
                if not f.endswith('.json'):
                    continue
                try:
                    doc = read_json(os.path.join(self.plain, f))
                except (OSError, ValueError):
                    continue
                if isinstance(doc, dict) and isinstance(doc.get(PASSAGES), list) and doc[PASSAGES]:
                    self._any_passage = True
                    break
        return self._any_passage

    def stretch_key(self, name, pid, first, last):
        """(the key of a stretch of a passage as the passage stands today, None) or (None, why it has none)."""
        e = self.passage(name, pid)
        if e is None:
            return None, ('the page’s data file holds no passage of this id as a book’s own words (an item of the kind “quotation”, proved against its book and read '
                          'a second time against the scan)')
        return sha(shown(e) + ' ⟵ words %d to %d' % (first, last)), None

    def stretch_read_true(self, name, pid, sw):
        """(the entry, its reading) by which the places of a passage are let through for these words, or None: the
        passage as it stands today holds the words in a row, and every stretch of it that is these words has an entry of
        the record, and one alone, whose reading on the stretch's present key is “true”."""
        e = self.passage(name, pid)
        if e is None:
            return None
        w, n, out = overlap.words(shown(e)), len(sw), None
        for i in range(len(w) - n + 1):
            if w[i:i + n] != sw:
                continue
            entry = next((x for x in self.passages_read(name) if x.get('passage') == pid and x.get('words') == [i + 1, i + n]), None)
            if entry is None or not isinstance(entry.get('words'), list) or not isinstance(entry.get('readings'), list):
                return None
            if sum(1 for x in self.passages_read(name) if x.get('passage') == pid and x.get('words') == [i + 1, i + n]) > 1:
                return None                              # two entries for one stretch (a file written by hand, which check names): not let through, whatever the two say
            key, _ = self.stretch_key(name, pid, *entry['words'][:2])
            said = [r for r in entry['readings'] if isinstance(r, dict) and r.get('key_sha256') == key]
            if not said or said[-1].get('verdict') != 'true':
                return None
            out = out or (entry, said[-1])
        return out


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


class ThroughPassage:
    """A place that is let through on the reading of a book's own passage: what both measures print of it."""

    def __init__(self, where, n, article, place, name, pid, words, reading, nth):
        self.where, self.n, self.article, self.place, self.name, self.passage, self.words, self.round, self.nth = where, n, article, place, name, pid, words, reading.get('round'), nth

    def said(self, rel):
        return ('PLAIN     %s (%s): the %d words of a short sentence of “%s” (%s) stand in a passage of a book that the page holds as the book’s own words, and a second '
                'reader has read them there “true” as a plain statement of fact in common words (round %s; %s, passage “%s”, words %d to %d; place %d let through on a '
                'passage’s reading)' % (rel, self.where, self.n, self.article, self.place, self.round, self.name, self.passage, self.words[0], self.words[1], self.nth))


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


def keys_of_a_literal(text, a):
    """The keys of the dict literals of a Python file around the string that holds the character `a`, from the outermost
    in: [] where the character stands in no string of a literal, or the file cannot be read as Python."""
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError):
        return []
    start = text.rfind('\n', 0, a) + 1
    line, col = text.count('\n', 0, a) + 1, len(text[start:a].encode('utf-8'))
    holds = lambda node: (node.lineno, node.col_offset) <= (line, col) < (node.end_lineno, node.end_col_offset)

    def down(node, keys):
        if isinstance(node, ast.Constant):
            return keys if isinstance(node.value, str) else None
        if isinstance(node, ast.Dict):
            for k, v in zip(node.keys, node.values):
                if v is not None and holds(v):
                    return down(v, keys + [k.value if isinstance(k, ast.Constant) and isinstance(k.value, str) else None])
            return None
        if isinstance(node, (ast.List, ast.Tuple)):
            for v in node.elts:
                if holds(v):
                    return down(v, keys)
        return None
    for node in ast.walk(tree):
        if isinstance(node, ast.Dict) and holds(node):
            return down(node, []) or []
    return []


def passages_of_a_place(b, path, text, a, z, i, sw):
    """(where the place stands in its file, [(name, id)] of the passages of books that the place is or follows: every
    one of them must be read) or (where, []) for a place that is tied to no passage. `i` is the number of the first
    word of the place in the text, `sw` the sentence's words."""
    rel = os.path.relpath(path, b.root).replace(os.sep, '/')
    parts, base = rel.split('/'), os.path.basename(path)

    def words_of(name, pid):
        e = b.passage(name, pid)
        return overlap.words(shown(e)) if e is not None else None

    def holds(name, pid):                    # the passage as it stands today holds the sentence's words in a row
        pw = words_of(name, pid)
        return pw is not None and row_in(pw, sw)

    def of_today(name, pid, words):          # a copy of the passage, in the passage's present words
        e = b.passage(name, pid)
        return e is not None and same_words(words, shown(e))

    def whole_around(name, inside=None):
        """The passages of the bird whose present words stand whole around the place, word for word, with the sentence
        at a stretch of theirs (and, for a JSON file, inside the one string `inside`)."""
        doc, out = b.data(name) if b.spec(name) is not None else None, []
        w = overlap.words(text)
        for e in doc.get('items', []) if isinstance(doc, dict) and isinstance(doc.get('items'), list) else []:
            pw = words_of(name, e.get('id')) if isinstance(e, dict) else None
            for s in range(len(pw) - len(sw) + 1) if pw else ():
                if pw[s:s + len(sw)] == sw and i - s >= 0 and w[i - s:i - s + len(pw)] == pw and (name, e['id']) not in out:
                    if inside is not None:
                        at = spans(text, [i - s, i - s + len(pw) - 1])
                        if pointer_at(inside, at[i - s][0], at[i - s + len(pw) - 1][1]) != pointer:
                            continue
                    out.append((name, e['id']))
        return out

    def named_by_the_path():
        """The bird that a folder or the file itself is named after (<Genus>_<species>), where the build has its spec."""
        for p in parts[:-1] + [os.path.splitext(base)[0]]:
            name = p.replace('_', ' ')
            if '_' in p and b.spec(name) is not None:
                return name
        return None

    if base.endswith('.json'):
        strings = strings_of(text)
        pointer = pointer_at(strings, a, z)
        if pointer is None:
            return 'not inside one string', []
        try:
            doc = json.loads(text)
        except ValueError:
            return pointer, []
        keys = [k.replace('~1', '/').replace('~0', '~') for k in pointer.split('/')[1:]]
        if parts[:1] == ['data'] and len(parts) == 2:                                # the page's data file: the two fields of a part of the entry
            if len(keys) == 5 and keys[0] == 'items' and keys[2] == 'parts' and keys[4] in ('text_layer', 'text'):
                e = doc['items'][int(keys[1])]
                return pointer, [(base[:-5], e.get('id'))] if isinstance(e, dict) and holds(base[:-5], e.get('id')) else []
            return pointer, []
        if parts[:3] == ['tools', 'in', 'picks'] and len(parts) == 4:                # the working list of the bird: a part of the same entry
            if len(keys) >= 4 and keys[0] == 'items' and keys[2] == 'parts':
                return pointer, [(base[:-5], keys[1])] if holds(base[:-5], keys[1]) else []
            return pointer, []
        if parts[:3] == ['tools', 'in', 'second-reading'] and len(parts) == 4:       # the answers of the second reading against the scan: the words given for a part
            pid, dash, k = keys[1].rpartition('-') if len(keys) > 1 else ('', '', '')
            if keys[0] == 'entries' and dash and k.isdigit() and keys[2:] in (['words'], ['read_again', 'words']):
                return pointer, [(base[:-5], pid)] if holds(base[:-5], pid) else []
            return pointer, []
        if parts[:2] == ['page', 'sections'] and (parts[2:] == ['readings.json'] or (parts[2:3] == ['readings'] and len(parts) == 4)):
            m = re.fullmatch(r'/readings/(\d+)/note', pointer)                       # the note of a reading of an item that rested on the passage
            r = doc['readings'][int(m.group(1))] if m else None
            name = r.get('bird') if isinstance(r, dict) else None
            on = r.get('rests_on') if isinstance(r, dict) and isinstance(r.get('rests_on'), list) else []
            if not isinstance(name, str) or any(l.item is not None and l.item == r.get('fact') and row_in(overlap.words(l.text), sw) for l in b.lines(name).values()):
                return pointer, []           # the item's own line holds the words today: the note follows that line, and a line is never let through with the passage it rests on
            return pointer, [(name, ref) for ref in on if isinstance(ref, str) and holds(name, ref)]
        if parts[:3] == ['page', 'sections', 'plain'] and len(parts) == 4:           # this record: the note of a reading of the passage's own entry
            m = re.fullmatch(r'/%s/(\d+)/readings/\d+/note' % PASSAGES, pointer)
            e = doc[PASSAGES][int(m.group(1))] if m else None
            return pointer, [(base[:-5], e.get('passage'))] if isinstance(e, dict) and holds(base[:-5], e.get('passage')) else []
        if parts[:3] == ['page', 'sections', 'second'] and len(parts) == 5:          # a round of this tool: an item's line, the note of its answer
            if not parts[3].startswith(ROUND):
                return pointer, []
            answers, given = base.endswith('-answers.json'), doc
            if answers:
                beside = os.path.join(os.path.dirname(path), base[:-len('-answers.json')] + '.json')
                given = read_json(beside) if os.path.isfile(beside) else {}
            name = given.get('scientific')
            items = {it.get('id'): it for it in given.get('items', []) if isinstance(it, dict)}
            m = re.fullmatch(r'/answers/(\d+)/note', pointer) if answers else re.fullmatch(r'/items/(\d+)/line', pointer)
            if not m:
                return pointer, []
            it = items.get(doc['answers'][int(m.group(1))].get('id')) if answers else doc['items'][int(m.group(1))]
            if not isinstance(it, dict) or not holds(name, it.get('passage')):
                return pointer, []
            if not answers and not of_today(name, it['passage'], str(it.get('line')).replace(MARKS[0], '').replace(MARKS[1], '')):
                return pointer, []
            return pointer, [(name, it['passage'])]
        if parts[:1] == ['second']:                                                  # a working file of the first layout's second readings
            around, node = [], doc                                                   # the objects around the string, from the innermost out
            for k in keys[:-1]:
                node = node[int(k)] if isinstance(node, list) else node[k]
                if isinstance(node, dict):
                    around.insert(0, node)
            if isinstance(doc, dict):
                around.append(doc)
            name = next((o['bird'] for o in around if isinstance(o.get('bird'), str)), None) or named_by_the_path()
            if name is None or b.spec(name) is None:
                return pointer, []
            mine = around[0] if around else {}
            if keys[-1] == 'words' and isinstance(mine.get('entry'), str):           # an object that names the passage by its id
                return pointer, [(name, mine['entry'])] if holds(name, mine['entry']) else []
            if keys[-1] == 'words' and isinstance(mine.get('key'), str) and mine.get('kind') == 'item':       # … or by its id and the number of its part
                pid, dash, k = mine['key'].rpartition('-')
                return pointer, [(name, pid)] if dash and k.isdigit() and holds(name, pid) else []
            if keys[-1] == 'what' and base.endswith('-result.json') and isinstance(mine.get('fact'), str):    # an item that the hand-out beside it ties to the passage
                beside = os.path.join(os.path.dirname(path), base[:-len('-result.json')] + '.json')
                try:
                    given = read_json(beside) if os.path.isfile(beside) else []
                except ValueError:
                    given = []
                same = [x for x in given if isinstance(x, dict) and x.get('bird') == name and x.get('fact') == mine['fact']] if isinstance(given, list) else []
                ids = [p.get('entry') for x in same for p in (x.get('passages') if isinstance(x.get('passages'), list) else []) if isinstance(p, dict)]
                tied = [(name, pid) for pid in dict.fromkeys(ids) if isinstance(pid, str) and holds(name, pid)]
                if tied:
                    return pointer, tied
            return pointer, whole_around(name, strings)                              # … or the passage's present words stand whole around the place
        return pointer, []
    if parts[:1] == ['second'] and base.endswith('.txt'):                            # a text of the first layout's second readings, named after the bird
        name = named_by_the_path()
        return 'line %d' % (text.count('\n', 0, a) + 1), whole_around(name) if name is not None else []
    if parts[:1] == ['tools'] and len(parts) == 2 and base.endswith('.py'):          # a tool: a string of a literal that lays the working list down
        keys = keys_of_a_literal(text, a)
        where = 'line %d' % (text.count('\n', 0, a) + 1)
        for k in range(len(keys) - 3):
            if keys[k + 1] == 'items' and keys[k + 3] == 'parts' and isinstance(keys[k], str) and isinstance(keys[k + 2], str):
                return where, [(keys[k], keys[k + 2])] if holds(keys[k], keys[k + 2]) else []
        return where, []
    if base in ('FACTS.tsv', 'PAGE-TEXTS.tsv', 'TEXTS-TO-TRANSLATE.tsv'):
        start = text.rfind('\n', 0, a) + 1
        end = text.find('\n', z)
        cells = text[start:len(text) if end < 0 else end].split('\t')
        head = text.split('\n', 1)[0].split('\t')
        row, col = dict(zip(head, cells)), text.count('\t', start, a)
        column = head[col] if col < len(head) else ''
        where = 'row %d, column “%s”' % (text.count('\n', 0, start) + 1, column)
        if base == 'FACTS.tsv':                                                      # the passage a statement rests on, as the page shows it
            name, pid = row.get('bird'), row.get('entry')
            return where, [(name, pid)] if column == 'passage' and row.get('source_kind') == 'book' and of_today(name, pid, cells[col]) else []
        name, pid = b.of_slug(os.path.basename(row.get('page', ''))[:-len('.html')]), row.get('key')
        return where, [(name, pid)] if column == 'text' and row.get('mark') == 'data-passage' and name is not None and of_today(name, pid, cells[col]) else []
    if base.endswith('.html') and os.path.basename(os.path.dirname(os.path.abspath(path))) == 'sections':
        name = b.of_slug(base[:-len('.html')])
        if name is None:
            return 'a page that no spec of the build names', []
        inside, around = elements_at(text, a)
        if inside is not None:
            return 'inside the tag <%s>' % inside[0], []
        for tag, attrs, begins in around:                                            # the innermost element that carries a mark of the page says whose the words are
            m = re.search(r'\sdata-passage="([^"]+)"', attrs)
            if m:
                pid, end = html.unescape(m.group(1)), text.find('</%s' % tag, begins)
                words = html.unescape(re.sub(r'<[^>]+>', '', text[begins:len(text) if end < 0 else end]))
                return 'the element of the passage “%s”' % pid, [(name, pid)] if of_today(name, pid, words) else []
            cls = re.search(r'\sclass="([^"]*)"', attrs)
            if re.search(r'\sdata-fact="', attrs) or (cls and set(cls.group(1).split()) & {'note', 'whose'}):
                break
        return 'the text of the page, in no element of a passage', []
    return 'a file that holds no passage of a page', []


def through_a_passage(b, path, text, a, z, i, article, place, sw):
    """The leg for a book's own passage, for one place that no line's reading let through: a
    ThroughPassage where every passage that the place is or follows is another bird's page's than the article's and has,
    for every stretch of it that is these words, a reading “true” on the stretch's present key; else None."""
    where, tied = passages_of_a_place(b, path, text, a, z, i, sw)
    read = []
    for name, pid in tied:
        if article == b.spec(name)['sources']['wikipedia']:          # a sentence of the page's own bird's article stays a finding
            return None
        read.append((name, pid, b.stretch_read_true(name, pid, sw)))
    if not read or not all(r for _, _, r in read):
        return None
    name, pid, (entry, reading) = read[0]
    b.places_of_passages += 1
    return ThroughPassage(where, len(sw), article, place, name, pid, entry['words'], reading, b.places_of_passages)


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
        elif b.holds_a_passage():
            out[k] = through_a_passage(b, path, text, at[i][0], at[i + len(sw) - 1][1], i, article, place, sw)      # the leg for a book's own passage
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


# ---------------------------------------------------------------------------------------------- the record of a book's own passage

def told_passage():
    with open(TOLD_PASSAGE, encoding='utf-8') as f:
        return ' '.join(f.read().split())


def passage_folder(rnd):
    return os.path.join(os.path.dirname(HERE), 'page', 'sections', 'second', '%s%s' % (ROUND, rnd))


def stretches_in(text, starts, own):
    """The stretches of a passage that are, word for word, a short sentence of another bird's article:
    [(the first word, the last word, [{article, place, words}])], the words counted from 1."""
    w, out = overlap.words(text), {}
    for i in range(len(w) - FROM + 1):
        for article, sid, sw in starts.get(tuple(w[i:i + FROM]), ()):
            one = {'article': article, 'place': sid, 'words': len(sw)}
            if w[i:i + len(sw)] == sw and article != own and one not in out.setdefault((i + 1, i + len(sw)), []):
                out[(i + 1, i + len(sw))].append(one)
    return [(first, last, sorted(of, key=lambda o: (o['article'], o['place']))) for (first, last), of in sorted(out.items()) if of]


def marked(text, first, last):
    """The passage with the two marks set around its words `first` to `last`: with the marks taken out it is the passage, byte for byte."""
    at = spans(text, [first - 1, last - 1])
    a, z = at[first - 1][0], at[last - 1][1]
    return text[:a] + MARKS[0] + text[a:z] + MARKS[1] + text[z:]


def credit_of(bird, e, make):
    """The credit that a page prints under a passage, shown or not (page/make.py, passage_html): the work and the page, whose words, of which form of the bird."""
    every = bool(bird.spec.get('cite_every_page'))
    out = [make.cite_long(e['volume'], make.cited_page(e, True) if every else e.get('page'), make.signer_of(e))]
    if e.get('by'):
        out.append('Words of ' + e['by'] + '.')
    if e.get('of'):
        out.append('The book says this ' + e['of'] + '.')
    return ' '.join(out)


def hand_out_passages(rnd, slugs):
    import sections_readings as R
    sections = R.sections
    b = Build(os.path.dirname(HERE), sections.SOURCES_DIR)
    starts = short_sentences(R.pinned_articles())
    folder = passage_folder(rnd)
    os.makedirs(folder, exist_ok=True)
    said = []
    only = [a for a in os.environ.get('PLAIN_OF', '').split(',') if a]
    for bird, _ in sections.build(R.names_of(slugs)):
        if bird.slug not in slugs:
            continue
        name, own, todo, left = bird.name, bird.spec['sources']['wikipedia'], [], []
        doc = b.data(name)
        for e in doc.get('items', []) if isinstance(doc, dict) and isinstance(doc.get('items'), list) else []:
            if not isinstance(e, dict) or e.get('kind') != QUOTATION or not isinstance(e.get('parts'), list):
                continue
            if any(not isinstance(p, dict) for p in e['parts']):         # held before a part is asked for its text
                left.append('%s: not handed out: a part of the passage is no object' % e.get('id'))
                continue
            if any(not isinstance(p.get('text'), str) for p in e['parts']):
                continue
            pid, text = e.get('id'), shown(e)
            for first, last, of in stretches_in(text, starts, own):
                at = '%s, words %d to %d' % (pid, first, last)
                if only and all(o['article'] not in only for o in of):
                    left.append('%s: not handed out in this round: the stretch is no short sentence of the articles named (PLAIN_OF)' % at)
                    continue
                key, why = b.stretch_key(name, pid, first, last)
                if key is None:
                    left.append('%s: not handed out: %s' % (at, why))
                    continue
                if MARKS[0] in text or MARKS[1] in text:
                    left.append('%s: not handed out: the passage holds one of the two marks that are set around a stretch (%s, %s)' % ((at,) + MARKS))
                    continue
                entry = next((x for x in b.passages_read(name) if x.get('passage') == pid and x.get('words') == [first, last]), None)
                was = [r for r in (entry or {}).get('readings', []) if r.get('key_sha256') == key]
                if was:
                    if was[-1].get('verdict') != 'true':
                        left.append('%s: not handed out: read “%s” in round %s on its present words, and a key is read once; it stays a finding, and the passage stays as it is'
                                    % (at, was[-1].get('verdict'), was[-1].get('round')))
                    continue
                todo.append({'id': '%s-words-%d-%d' % (pid, first, last), 'kind': 'passage', 'line': marked(text, first, last),
                             'grounds': ['The credit that a page prints under the passage: ' + credit_of(bird, bird.entry(pid), sections.make)],
                             'told': [told_passage()], 'passage': pid, 'words': [first, last], 'key_sha256': key, 'of': of})
        path = os.path.join(folder, bird.slug + '.json')
        if todo:
            write_json(path, {'bird': bird.spec['name'], 'scientific': name, 'round': rnd, 'how': HOW_PASSAGE, 'items': todo})
        said.append('%-24s %3d stretches of %d passages to read%s' % (bird.slug, len(todo), len({it['passage'] for it in todo}), ''.join('\n    ' + l for l in left)))
    print('== round %s: the passages of books that wait on the rule on a short sentence of another bird’s article' % rnd)
    print('\n'.join(said))


def row_of_its_stretch(note, text, first, last):
    """(the rows of five words of a stretch of a passage; how many words of the stretch a reader's note holds in a row
    at the most: 0 where it holds no row of five). The stretch is the words `first` to `last` of the passage as the
    page shows it, counted from 1; the words are cut as tools/overlap.py cuts them. Made from the two texts alone."""
    w, n = overlap.words(text)[first - 1:last], overlap.RUN_LIMIT
    rows = {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}
    nw = overlap.words(note)
    held = [False] * len(nw)
    for i in range(len(nw) - n + 1):
        if tuple(nw[i:i + n]) in rows:
            held[i:i + n] = [True] * n
    longest = run = 0
    for h in held:
        run = run + 1 if h else 0
        longest = max(longest, run)
    return rows, longest


def cut_at_its_stretch(note, text, first, last):
    """(a reader's note on a stretch of a passage, with every row of five words or more that it shares with the words of
    the stretch cut to the row's first three words and the mark, as tools/sections_readings.py cuts a row; the length
    of the longest such row, 0 where the note holds none and is given back as it is)."""
    rows, longest = row_of_its_stretch(note, text, first, last)
    if not longest:
        return note, 0
    import sections_readings as R
    return R.cut_short(note, rows), longest


def merge_passages(rnd, slugs=None):
    import sections_readings as R
    sections = R.sections
    b = Build(os.path.dirname(HERE), sections.SOURCES_DIR)
    folder = passage_folder(rnd)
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
        record.setdefault(PASSAGES, [])
        for a in answers:
            if a.get('id') not in items:
                continue
            it = items[a['id']]
            if a.get('verdict') not in ('true', 'doubt', 'false'):
                refused.append('%s: %s: a verdict is true, doubt or false, not %r' % (slug, a['id'], a.get('verdict')))
                continue
            key, why = b.stretch_key(name, it['passage'], *it['words'])
            if key != it['key_sha256']:
                refused.append('%s: %s: the passage is not what was handed out (%s): hand it out again' % (slug, a['id'], why or 'its key today is another'))
                continue
            entry = next((e for e in record[PASSAGES] if e['passage'] == it['passage'] and e['words'] == it['words']), None)
            if entry is None:
                entry = {'passage': it['passage'], 'words': list(it['words']), 'of': [], 'readings': []}
                record[PASSAGES].append(entry)
            if key in [r['key_sha256'] for r in entry['readings']]:
                refused.append('%s: %s: this key has a reading already, and a key is read ONCE: the second answer is not taken' % (slug, a['id']))
                continue
            entry['of'] = sorted([o for o in entry['of'] if o not in it['of']] + it['of'], key=lambda o: (o['article'], o['place']))
            entry['readings'].append({'round': rnd, 'verdict': a['verdict'], 'note': R.cut_for_any(a.get('note', ''), R.rows_of(name)), 'key_sha256': key})
            # the note is cut once more: at every row of more than NOTE_ROW words that it shares with the marked stretch
            note, row = cut_at_its_stretch(entry['readings'][-1]['note'], shown(b.passage(name, it['passage'])), *it['words'])
            if row > NOTE_ROW:
                entry['readings'][-1]['note'] = note
        record[PASSAGES].sort(key=lambda e: (e['passage'], e['words']))
        record['about'] = ABOUT + ABOUT_PASSAGES
        write.append((path, record))
        said.append('%-28s %s' % (slug, ', '.join('%s %d' % (v, sum(1 for a in answers if a.get('id') in items and a.get('verdict') == v)) for v in ('true', 'doubt', 'false'))))
    if refused:
        raise SystemExit('REFUSED, and nothing is written:\n  ' + '\n  '.join(refused))
    for path, record in write:
        write_json(path, record)
    print('\n'.join(said))
    print('round %s: the answers on the passages of %d pages taken into %s' % (rnd, len(write), '/'.join(FOLDER)))


def check_passages(b, f, name, doc, own, wrong, notes=None):
    """The entries of passages of one file of the record against the page's data file as it stands today: what is wrong goes
    into `wrong`; a note that holds more than NOTE_ROW words in a row of its stretch goes into `notes`, which is no list
    of things wrong; gives back (how many entries, how many read “true” on the words of today)."""
    entries = true = 0
    for n, e in enumerate(doc[PASSAGES]):
        entries += 1
        at = '%s: /%s/%d' % (f, PASSAGES, n)
        if not isinstance(e, dict) or sorted(e) != ['of', 'passage', 'readings', 'words'] or not isinstance(e['of'], list) or not isinstance(e['readings'], list) \
                or not isinstance(e['passage'], str) or not e['readings'] or not e['of'] \
                or not (isinstance(e['words'], list) and len(e['words']) == 2 and all(isinstance(x, int) and not isinstance(x, bool) for x in e['words'])):
            wrong.append('%s: not the form of an entry of a passage: “passage” (its id in the data file), “words” (the numbers of the first and the last word of the stretch), '
                         '“of” and at least one of “readings”' % at)
            continue
        first, last = e['words']
        at += ' (%s, words %d to %d)' % (e['passage'], first, last)
        if [(x.get('passage'), x.get('words')) for x in doc[PASSAGES] if isinstance(x, dict)].count((e['passage'], e['words'])) > 1:
            wrong.append('%s: the stretch has two entries' % at)
        for r in e['readings']:
            if not isinstance(r, dict) or sorted(r) != ['key_sha256', 'note', 'round', 'verdict'] or r['verdict'] not in ('true', 'doubt', 'false') \
                    or not re.fullmatch(r'[0-9a-f]{64}', str(r['key_sha256'])) or not isinstance(r['note'], str):
                wrong.append('%s: a reading is not “round”, “verdict” (true, doubt or false), “note” and “key_sha256”' % at)
        said = [r.get('key_sha256') for r in e['readings'] if isinstance(r, dict)]
        if len(set(said)) != len(said):
            wrong.append('%s: a key has two readings, and a key is read once' % at)
        if not FROM <= last - first + 1 < BELOW:
            wrong.append('%s: a stretch of %d words: the rule is for five, six and seven words' % (at, last - first + 1))
        passage = b.passage(name, e['passage'])
        pw = overlap.words(shown(passage)) if passage is not None else None
        for o in e['of']:
            if not isinstance(o, dict) or sorted(o) != ['article', 'place', 'words'] or not isinstance(o['words'], int):
                wrong.append('%s: “of” names a sentence by “article”, “place” and “words” (a count), and by nothing else' % at)
                continue
            if o['words'] != last - first + 1:
                wrong.append('%s: an entry for a sentence of %d words (“%s”, %s), and the stretch has %d' % (at, o['words'], o['article'], o['place'], last - first + 1))
            if o['article'] == own:
                wrong.append('%s: an entry for a sentence of the page’s own bird’s article (“%s”, %s): the rule is for another bird’s' % (at, o['article'], o['place']))
            path = os.path.join(b.sources, 'sections', 'wikipedia', o['article'] + '.html')
            if os.path.isfile(path):
                s = wikipedia_read.read(path)['sentences'].get(o['place'])
                if s is None or len(overlap.words(s['text'])) != o['words']:
                    wrong.append('%s: “%s” has no sentence of %d words at %s today' % (at, o['article'], o['words'], o['place']))
                elif pw is not None and pw[first - 1:last] != overlap.words(s['text']):
                    wrong.append('%s: the stretch is not in the passage at its place: the passage’s words %d to %d are not the sentence of “%s” at %s' % (
                        at, first, last, o['article'], o['place']))
                    pw = None                              # said once: the entry is not held against a key beside it
        if passage is None:
            ids = [x.get('id') for x in (b.data(name) or {}).get('items', []) if isinstance(x, dict)] if isinstance((b.data(name) or {}).get('items'), list) else []
            wrong.append('%s: UNREAD: %s' % (at, 'the page’s data file has no passage of this id today' if e['passage'] not in ids else
                                             'the data file does not hold the passage as a book’s own words today (an item of the kind “quotation”, proved against its book '
                                             'and read a second time against the scan)'))
            continue
        if pw is None:
            continue
        if not 1 <= first <= last <= len(pw):
            wrong.append('%s: the stretch is not in the passage at its place: the passage has %d words today' % (at, len(pw)))
            continue
        for m, r in enumerate(e['readings']):
            held = row_of_its_stretch(r['note'], shown(passage), first, last)[1] if isinstance(r, dict) and isinstance(r.get('note'), str) else 0
            if held > NOTE_ROW and notes is not None:
                notes.append('NOTE      %s: /%s/%d/readings/%d (%s, words %d to %d): the reader’s note holds %d words in a row of the stretch, and a note holds %d at the most: '
                             'cut-notes cuts it (the key, the verdict and the round stay)' % (f, PASSAGES, n, m, e['passage'], first, last, held, NOTE_ROW))
        now, _ = b.stretch_key(name, e['passage'], first, last)
        if now not in said:
            wrong.append('%s: UNREAD: the passage was changed after it was read (no reading has the key of today): hand it out again' % at)
        else:
            true += e['readings'][said.index(now)]['verdict'] == 'true'
    return entries, true


def check():
    """Every file of the record: its form, and each entry against the spec as it stands today. What is wrong, by name."""
    b = Build(os.path.dirname(HERE), os.environ.get('BIRD_SIDE_SOURCES'))
    wrong, files, entries, true = [], 0, 0, 0
    stretches = stretches_true = 0
    notes = []                                                   # the notes of passages' readings that hold too long a row of their stretch: named, and no thing wrong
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
        more = isinstance(doc, dict) and PASSAGES in doc         # a file that holds a passage: the second list beside “lines”, and the tool's words on it after the first
        if not isinstance(doc, dict) or sorted(doc) != ['about', 'bird', 'lines'] + [PASSAGES] * more or doc.get('bird') != name \
                or doc.get('about') != ABOUT + ABOUT_PASSAGES * more or not isinstance(doc['lines'], list) or (more and not (isinstance(doc[PASSAGES], list) and doc[PASSAGES])):
            wrong.append('%s: not the form of the record: “about” (the tool’s own words), “bird” (the file’s name) and “lines”%s' % (
                f, ', and “passages” (never empty) with the tool’s words on it at the end of “about”' if more else ''))
            continue
        if b.spec(name) is None:
            wrong.append('%s: no spec of the build has this name' % f)
            continue
        own = b.spec(name)['sources']['wikipedia']
        if more:
            n_, t_ = check_passages(b, f, name, doc, own, wrong, notes)
            stretches, stretches_true = stretches + n_, stretches_true + t_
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
    for line in notes:
        print(line)
    if stretches:
        print('%d stretches of passages of books in the record; %d read “true” on the passage’s words of today' % (stretches, stretches_true))
    print('%d files of the record of plain sentences, %d lines; %d read “true” on the words of today; %d things named' % (files, entries, true, len(wrong)))
    return 1 if wrong else 0


def cut_notes():
    """The notes of the passages' readings of every file of the record, each cut at its stretch as merge_passages cuts a note.
    A file is written only where a note of it changes, and nothing else of an entry is changed. What is printed: the file,
    the place of the reading, the passage's id, the stretch's place and the length of the row; never a word."""
    b = Build(os.path.dirname(HERE), os.environ.get('BIRD_SIDE_SOURCES'))
    cut = written = read = 0
    for f in sorted(os.listdir(b.plain)) if os.path.isdir(b.plain) else []:
        if not f.endswith('.json'):
            continue
        path, name = os.path.join(b.plain, f), f[:-5]
        try:
            doc = read_json(path)
        except ValueError:
            print('%s: not read: not JSON' % f)
            continue
        read += 1
        changed = 0
        for n, e in enumerate(doc[PASSAGES] if isinstance(doc, dict) and isinstance(doc.get(PASSAGES), list) else []):
            if not isinstance(e, dict) or not isinstance(e.get('passage'), str) or not isinstance(e.get('readings'), list) \
                    or not (isinstance(e.get('words'), list) and len(e['words']) == 2 and all(isinstance(x, int) and not isinstance(x, bool) for x in e['words'])):
                continue                                         # not the form of an entry: check names it
            first, last = e['words']
            at = '%s: /%s/%d (%s, words %d to %d)' % (f, PASSAGES, n, e['passage'], first, last)
            passage = b.passage(name, e['passage'])
            if passage is None or not 1 <= first <= last <= len(overlap.words(shown(passage))):
                print('%s: not measured: the page’s data file does not hold the passage with this stretch today; the notes of the entry are left as they are' % at)
                continue
            for m, r in enumerate(e['readings']):
                if not isinstance(r, dict) or not isinstance(r.get('note'), str):
                    continue
                note, longest = cut_at_its_stretch(r['note'], shown(passage), first, last)
                if longest > NOTE_ROW:
                    r['note'] = note
                    changed += 1
                    print('%s: /readings/%d: a row of %d words of the stretch, cut to its first three words and the mark' % (at, m, longest))
        if changed:
            write_json(path, doc)
            cut, written = cut + changed, written + 1
    print('%d notes cut in %d files; %d files of the record read' % (cut, written, read))
    return 0


def main(argv):
    if len(argv) >= 3 and argv[0] == 'hand-out':
        hand_out(argv[1], argv[2:])
        return 0
    if len(argv) >= 2 and argv[0] == 'merge':
        merge(argv[1], argv[2:])
        return 0
    if argv == ['check']:
        return check()
    if len(argv) >= 3 and argv[0] == 'hand-out-passages':
        hand_out_passages(argv[1], argv[2:])
        return 0
    if len(argv) >= 2 and argv[0] == 'merge-passages':
        merge_passages(argv[1], argv[2:])
        return 0
    if argv == ['cut-notes']:
        return cut_notes()
    raise SystemExit(__doc__)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
