#!/usr/bin/env python3
"""check.py: holds the bird pages of the repository to their record. Needs no pinned source and makes no request.

    python3 -I scripts/bird-side/check.py                  everything below; exit 1 with the list of what is wrong
    python3 -I scripts/bird-side/check.py --only <slug>    the same for one bird (and no test of the build's own)
    python3 -I scripts/bird-side/check.py --pages <folder> [<slug> …]
                                                           writes the pages as they were handed over into the folder: all of
                                                           them, or those of the birds that are named

`npm run test:data` runs it (test/bird-side.test.mjs), and so does take-in.py after it has written. It reads what
take-in.py wrote and nothing else, and says of every bird's page:

  the files     every file take-in.py wrote has the SHA-256 it was written with, and its folders hold no other file;
  the page      the pieces of a page (pieces.py) give the page that was handed over, byte for byte; its own style is
                the build's style sheets, one after the other, and after them the one rule the build's generator
                gives a page whose title has a long word, where the card's name has one, and nothing else;
  the texts     every text of the page stands in an element that says what it is; every statement has its line of
                the record and every line its statement, word for word; so has every other text, and every title
                and name; a fixed word is on the approved list;
  the readings  every line of ours (a plain sentence, a figure with its name, a note of what was not found, a title,
                a name) was read true by a second reader on the words it has today, and so was every place of the
                map that rests on a sentence of Wikipedia's;
  the sources   a line of a book is the proved passage, and exact words stand in it; a line of Wikipedia's keeps the
                revision, the place and the hash of its sentence and none of its words, and its box names both; the
                status is Wikidata's, with what it means, or, where Wikidata gives the bird none with a reference,
                the page says so in the build's fixed words, in the one tile the build writes for it, and states
                none; what the card prints is what the site's card data says, and a line of the page's own that
                rests on a value of the card names a value this check reads there (the nest type or the name),
                keeps the passage the build writes for that value as the card data has it today, is the card's
                alone, and has the card's block in its box and the card's line among the page's sources;
                a line of an open data set is made by one of the build's fixed patterns that a second reader read
                true, stands in the part of its fact, writes out no person, and has in brackets the fixed sum;
  the map       the drawing is what the rule makes of the list beside the page, on the base that draws no border;
                nothing but the coast and the rings round small areas can get a stroke; a place that rests on
                Wikipedia is marked so; the box of a map that no book's words fill speaks of a book only where it
                lists what the bird's book names and the map does not draw; a page whose Range draws no map has no
                list beside it, and says once, in the map's place, that a land for the map was looked for and not
                found;
  the markup    what the site puts into its page holds no script, no handler, no link but to the listed hosts, no
                file of its own, and no element or attribute but those the pages are made of; an address that
                carries its own content is looked for in every tag, attribute and style, and not in the words
                between the tags, which a visitor is shown as words; a map's own style sheet has no rule that
                begins anywhere but at a map, and sets nothing but a fill, a stroke and the map's place;
  the order     the parts stand in the one order, and the bird is a card of the site.

Then it runs the build's own tests that need no pinned source: of the map's rule, of the page's maps (on the pages
put together from the repository's pieces) and of the base's borders.

What it cannot see is said in the repository's guide: whether a line is true to Wikipedia's sentence (the sentences
are not in a repository), and the key of a reading, which holds the grounds. Those are checked where the pinned
sources are, by with-sources.py. And the hashes it holds the files and the pages to are a file of the repository
(taken-in.json): a change that also puts them right is not seen here. A change of that file that no take-in made is
for the reader of the change to refuse, or to run with-sources.py on.

Standard library only.
"""
import html
import json
import os
import re
import subprocess
import sys
import tempfile
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces  # noqa: E402
from pieces import Refused, sha256  # noqa: E402

BUILD_PAGE = os.path.join(HERE, 'build', 'page')
BUILD_TOOLS = os.path.join(HERE, 'build', 'tools')
# The build's module of an open data set (AnAge): the rule that makes a line of a row's cells, the record of such a
# line and the readings of the rule's patterns. A build from before the module has no such folder.
BUILD_DATASET = os.path.join(HERE, 'build', 'dataset')
DATASET_READINGS = pieces.BUILD + '/dataset/anage-patterns-read.json'
SPECS_FIRST = pieces.BUILD + '/page/specs'
READINGS = pieces.BUILD + '/page/sections/readings.json'
READINGS_FOLDER = pieces.BUILD + '/page/sections/readings'
CARDS = ('src/assets/data/master.json', 'src/assets/data/hummingbirds.json')

# What a reading keeps in the place of a row of Wikipedia's words.
CUT_OUT = '[…]'
# How the record names the words before a second figure of Wikipedia's that stands under the first of a tile
# (“On average:” under “How heavy”): the end of the key of its row among the titles and names (page/sections.py).
SECOND_FIGURE = ': the words before a second figure'
# How the first sentence of the box “About this map” begins, whoever's words fill the map.
NO_BORDERS = 'This map draws no borders. '
# The list of the places that the bird's book names and the map does not draw, in the box “About this map”: its heading
# and its items, as the build writes them (page/make.py) and as the build's own checker reads them (page/test_sections.py,
# NOT_DRAWN_LIST; test_check.py holds the two patterns to each other).
NOT_DRAWN_LIST = re.compile(r'<p class="kicker" data-label>Named in the book, not drawn</p><ul>((?:<li>(?:(?!</?ul>).)*?</li>)+)</ul>', re.S)
READ_IN_THE_FIRST_LAYOUT = 'read in the first layout (the map and its lines are that layout’s, unchanged)'
# How a section says that its part is not written: the mark on the section, beside its id (page/sections.py). Such a
# section holds the part's heading and one fixed line, and the part has no name in the row of names at the page's top.
NOT_WRITTEN = re.compile(r'\sdata-unwritten="[a-z]+"')

# A page that shows no status (Wikidata gives the bird none with a reference): its tile as the build's generator writes
# it (page/sections.py, no_status), which is the small title, the note that none was found, the line that says where it
# was looked for and the link to the item as it stood; and the “i” that the generator gives every note of what was not
# found (page/make.py, info). Each `%s` is a place the generator fills. test_check.py holds both to the generator's lines,
# and the three fixed words below to what the generator fills the places with: the tile's small title, the words of its
# link and the letter of an “i”.
NO_STATUS_TILE = '<div class="sx-tile sx-status" data-status="none">%s<p class="sx-means">%s</p><p class="whose">%s <a href="%s" data-label>%s</a></p></div>'
THE_I_OF_A_NOTE = '<span class="tie">\u00a0<button type="button" class="i" popovertarget="%s" aria-label="%s"><span aria-hidden="true" data-label>%s</span></button></span>'
THE_STATUS_TITLE, SEE_THE_ITEM, THE_I = 'Red List status', 'See the item on Wikidata', 'i'
# The class of the status's tile. A page has one element of it, counted as a browser's reader finds them (elements_of).
THE_STATUS_CLASS = 'sx-status'
# How an “i” and its box are named: by these words and the first words of what they belong to, seven at the most, with
# “…” after them where there are more (page/make.py, info; name_of_an_i below, which test_check.py holds to that line).
WHERE_THIS_IS_FROM = 'Where this is from: '
NAMED_BY_ITS_FIRST = 7
# An item of Wikidata's as it stood: the address the build links (the item's permalink), as it stands in a page's markup.
AN_ITEM_AS_IT_STOOD = r'https://www\.wikidata\.org/w/index\.php\?title=(Q\d+)&amp;oldid=\d+'
A_DAY = r'\d{1,2} [A-Z][a-z]+ \d{4}'

# A line of the page's own that rests on a value of the game card (its row of the record is of the kind `say`, on the
# source `card`). The values of the card that such a line may rest on, each with the column of the site's card data that
# holds it: the two that this check can read there, and no other.
CARD_VALUES = {'card:nest': 'Nest type', 'card:common': 'Common name'}
# What the build's generator writes for a value of the card (page/sections.py): the passage of the record and of the
# line's box (the value's key, which is the entry without “card:”, and the value); how the record's `book` begins, and
# what follows it there, which is where the card's values were read; the card's block in the box of a line that rests on
# it (the entry, the passage, the entry, where the values were read); and the card's line among the page's sources (the
# build's fixed words for it, sections.CARD_LINE, and where the values were read). test_check.py holds each to the
# generator's own lines, and the two last to the pages of the repository.
CARD_PASSAGE = 'The card prints: %s: %s.'
CARD_BOOK = 'The game card, from '
CARD_BLOCK = ('<p class="kicker" data-label>The game card</p><p class="looked" data-passage="%s">%s</p>'
              '<p class="src"><span data-source="card" data-of="%s">From %s.</span></p>')
CARD_AMONG_THE_SOURCES = '<li><span data-label>%s</span> <span data-source="card">Read from %s.</span></li>'

# The elements and the attributes the pages are made of. The site puts the part into its page as it is, past the
# framework's own cleaner, so this list is the gate: anything else stops the check.
TAGS = {'a', 'b', 'blockquote', 'button', 'circle', 'div', 'figcaption', 'figure', 'footer', 'g', 'h2', 'i', 'img', 'li', 'main',
        'nav', 'ol', 'p', 'path', 'section', 'small', 'span', 'style', 'svg', 'title', 'ul', 'use'}
ATTRIBUTES = {'alt', 'aria-hidden', 'aria-label', 'aria-labelledby', 'class', 'cx', 'cy', 'd', 'height', 'href', 'id', 'popover',
              'popovertarget', 'popovertargetaction', 'r', 'rel', 'role', 'style', 'target', 'type', 'viewbox', 'width', 'x', 'xmlns'}
STYLE_OF_AN_ELEMENT = re.compile(r'(?:(?:left|width):[\d.]+%|opacity:[\d.]+|white-space:normal|padding:[\d.]+px [\d.]+(?:px)?)'
                                 r'(?:;(?:(?:left|width):[\d.]+%|opacity:[\d.]+|white-space:normal|padding:[\d.]+px [\d.]+(?:px)?))*;?')
# The map's own style sheet. A style in a drawing holds for the whole page, so it is read for what it may hold: each
# rule begins at a map (the map's class, the group of its lands, the id of a bird's own lands) and goes down from
# there, and sets nothing but how a land or a mark is filled and stroked and how the map lies in its place.
NEVER_IN_A_STYLE = r'[<@\\]|url|expression|import|behavior|binding'
# A map's own id is made of its bird's name, and a name is no word of a style: “url” stands in “curlew”. The words above are
# looked for in the style with those ids read as “#map”; an id is small letters, figures and hyphens and ends at its “-b”.
MAP_ID = re.compile(r'#map-[a-z0-9-]+-b(?![A-Za-z0-9_-])')
MAP_SELECTOR = re.compile(r'(?:\.rangemap|\.rm-b|#map-[a-z0-9-]+-b)(?![A-Za-z0-9_-])(?:[ .#:A-Za-z0-9_-]|\([ .#:,A-Za-z0-9_-]*\))*')
MAP_PROPERTIES = {'background', 'display', 'fill', 'height', 'shape-rendering', 'stroke', 'stroke-linejoin', 'stroke-width', 'vector-effect', 'width'}
MAP_VALUE = re.compile(r'[A-Za-z0-9_ .,#%()-]+')
A_RULE = re.compile(r'([^{}]*)\{([^{}]*)\}')
NEVER_IN_MARKUP = (r'<\s*script', r'javascript\s*:', r'vbscript\s*:', r'<\s*(?:iframe|object|embed|link|meta|base|form|input|'
                   r'textarea|foreignobject|math|template|frame|audio|video|source|animate|set)\b', r'@import', r'expression\s*\(', r'url\s*\(',
                   r'<\?', r'<!\[', r'<!doctype')
# An address that carries its own content (“data:”). The same letters are a plain word of a sentence (“the following
# data: …” in a passage of a book), and what stands between the tags a visitor is shown as words: the app reads a part
# into nodes and puts the nodes into its page, and never hands the markup to anything as HTML again
# (src/app/bird-side/bird-side-markup.ts). So it is looked for where a browser can take it for an address, and no
# longer in those words: in the value of every attribute, as a browser's reader gives it; in every style; and, where
# the reader below found none, wherever it is written inside a tag, which is where the markup has it when the reader
# takes for words something that is written as a tag. What is written as a tag runs from a “<” to the “>” that closes
# it, and a “>” inside a quoted value closes nothing; where no “>” closes it, it runs to the end of the markup.
OWN_CONTENT = re.compile(r'(?<![A-Za-z])data\s*:', re.I)
WRITTEN_AS_A_TAG = re.compile(r'''<(?:"[^"]*"|'[^']*'|[^>"'])*(?:["'].*)?''', re.S)
MACHINE = re.compile(r'/home/(?!someone\b)|/fast/|/Users/|/local/|/tmp/|[A-Z]:\\\\')
# What the search above found in a text that was taken in, kept for as long as the process runs and never written to a
# file. test_check.py runs the check once for each fault it plants, in one process, and a fault changes one or two of
# some ten thousand texts: so a text is searched once a process, and a text with other bytes again. The key is the
# SHA-256 of the text's bytes and nothing else. A name is no key: pieces.Repo keeps nothing, so the same name has other
# bytes in the next fault, or when the file on the disk has changed. What is kept is what the search found in those
# bytes, None or the words a finding prints of it (the path with 30 signs before and after), and nothing of a name: of
# two names with the same bytes each is named, or let off, by its own name.
SEARCHED = {}


def build():
    """The build's own modules, loaded from the repository: its reader of a page, its lists, its rule of the map."""
    for folder in (BUILD_TOOLS, BUILD_PAGE):
        if folder not in sys.path:
            sys.path.insert(0, folder)
    import test_sections as theirs
    return theirs


def dataset_record():
    """The build's record of a line that rests on a row of an open data set (build/dataset/anage_record.py), or None
    where the build has no such module. It is loaded for its names and its sums alone: which fact rests on which
    column and stands in which part, the form of an entry and of a passage, the patterns, the fixed sum of a second
    unit, and whether a pattern was read. The pinned archive is in no repository, and nothing here reads it: the
    build's own reader of it (page/sections.py, dataset()) is never called."""
    if not os.path.isfile(os.path.join(BUILD_DATASET, 'anage_record.py')):
        return None
    if BUILD_DATASET not in sys.path:
        sys.path.insert(0, BUILD_DATASET)
    import anage_record
    return anage_record


class Markup(HTMLParser):
    """What the site puts into its page, read as a browser's reader of HTML sees it."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.bad, self.ids, self.opens, self.fragments, self.stack, self.styles = [], [], [], [], [], []
        self.own_content = []                             # where an address that carries its own content can stand, and does
        self.in_style = False

    def handle_starttag(self, tag, attrs):
        if tag not in TAGS:
            self.bad.append('an element the pages are not made of: <%s>' % tag)
        if tag == 'style':
            self.in_style = True
            if self.stack[-1:] != ['svg']:
                self.bad.append('a <style> that is not the map’s own')
        for name, value in attrs:
            value = value or ''
            at = OWN_CONTENT.search(value)
            if at:
                self.own_content.append('%s="%s' % (name, value[max(0, at.start() - 20):at.end() + 30]))
            if name.startswith('on'):
                self.bad.append('a handler: %s="%s"' % (name, value[:40]))
            elif not (name in ATTRIBUTES or re.fullmatch(r'data-[a-z-]+', name)):
                self.bad.append('an attribute the pages are not made of: %s on <%s>' % (name, tag))
            if name == 'href':
                if tag == 'use':
                    self.fragments.append(value)
                    if not re.fullmatch(r'#map-[a-z0-9-]+-b', value):
                        self.bad.append('<use> draws something other than the page’s own map: %s' % value[:60])
                elif tag != 'a':
                    self.bad.append('a link on <%s>' % tag)
                elif value.startswith('#'):
                    self.fragments.append(value)
                else:
                    m = re.match(r'https://([^/?#@:\\]+)/', value)
                    if not m:
                        self.bad.append('a link that is no https address of a listed host: %s' % value[:80])
                    elif m.group(1) not in HOSTS:
                        self.bad.append('a link to a host that is not listed: %s' % value[:80])
            if name == 'style' and not STYLE_OF_AN_ELEMENT.fullmatch(value):
                self.bad.append('a style on an element that is not a bar’s width or place: %s' % value[:60])
            if name == 'target' and value != '_blank':
                self.bad.append('a link opens in %s' % value[:30])
            if name == 'id':
                self.ids.append(value)
            if name == 'popovertarget':
                self.opens.append(value)
        if tag == 'a' and dict(attrs).get('target') and 'noopener' not in (dict(attrs).get('rel') or ''):
            self.bad.append('a link that opens a tab without rel="noopener"')
        if tag == 'img' and any(n in ('src', 'srcset') for n, _ in attrs):
            self.bad.append('a picture with an address of its own')
        if tag not in ('img', 'use', 'circle', 'path'):
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in ('img', 'use', 'circle', 'path'):
            self.stack.pop()

    def handle_endtag(self, tag):
        if tag == 'style':
            self.in_style = False
        if tag in self.stack:
            while self.stack.pop() != tag:
                pass

    def handle_data(self, data):
        if self.in_style:
            self.styles.append(data)

    def handle_comment(self, data):
        if data not in ('base', '/base'):
            self.bad.append('a comment: <!--%s-->' % data[:40])

    def handle_decl(self, decl):
        self.bad.append('a declaration: <!%s>' % decl[:40])

    def handle_pi(self, data):
        self.bad.append('a processing instruction')

    def unknown_decl(self, data):
        self.bad.append('a declaration: <![%s' % data[:40])


HOSTS = set()


def map_style_problems(css):
    """What is wrong with a map's own style sheet, as the app's gate reads it (bird-side-markup.ts)."""
    never = re.search(NEVER_IN_A_STYLE, MAP_ID.sub('#map', css), re.I)
    if never:
        return ['the map’s style holds more than rules of fill and stroke: %s' % never.group(0)]
    bad = []
    for selector, declarations in A_RULE.findall(css):
        if not MAP_SELECTOR.fullmatch(selector.strip()):
            bad.append('a rule of the map’s style that does not begin at a map: %s' % selector.strip()[:60])
        for declaration in filter(None, (d.strip() for d in declarations.split(';'))):
            name, colon, value = declaration.partition(':')
            if not (colon and name.strip() in MAP_PROPERTIES and MAP_VALUE.fullmatch(value.strip())):
                bad.append('a rule of the map’s style that sets more than a fill, a stroke or the map’s place: %s' % declaration[:60])
    if A_RULE.sub('', css).strip():
        bad.append('the map’s style holds something outside its rules')
    return bad


def markup_problems(part, boxes):
    """What is wrong with the markup the site puts into its page. No word of it is judged here, only what it can do."""
    both = part + boxes
    bad = []
    for pattern in NEVER_IN_MARKUP:
        m = re.search(pattern, both, re.I)
        if m:
            bad.append('the markup holds “%s”' % both[max(0, m.start() - 20):m.end() + 30].replace('\n', ' '))
    reader = Markup()
    reader.feed(both)
    reader.close()
    carried = reader.own_content + ['%s” in a style: “%s' % (at.group(0), style[max(0, at.start() - 20):at.end() + 30])
                                    for style in reader.styles for at in [OWN_CONTENT.search(style)] if at]
    if not carried:
        inside = next((tag.group(0)[:at.end() + 30] for tag in WRITTEN_AS_A_TAG.finditer(both) for at in [OWN_CONTENT.search(tag.group(0))] if at), None)
        carried = [inside[-60:].replace('\n', ' ')] if inside else []
    bad += ['the markup holds “%s”' % held for held in carried]
    bad += reader.bad
    twice = sorted({i for i in reader.ids if reader.ids.count(i) > 1})
    if twice:
        bad.append('an id stands twice: %s' % ', '.join(twice[:5]))
    ids = set(reader.ids)
    for target in sorted(set(reader.opens) - ids):
        bad.append('a button opens the box %s, which is not there' % target)
    for fragment in sorted({f for f in reader.fragments if f[1:] not in ids}):
        bad.append('a link inside the page goes to %s, which is not there' % fragment)
    for style in reader.styles:
        bad += map_style_problems(style)
    return bad


def as_pattern(form, *places):
    """A line of the generator's as a pattern: its own letters, and a pattern in the place of each `%s`."""
    letters = form.split('%s')
    if len(letters) != len(places) + 1:
        raise ValueError('the line has %d places, and %d patterns were given for them' % (len(letters) - 1, len(places)))
    return ''.join(re.escape(own) + place for own, place in zip(letters, places + ('',)))


def name_of_an_i(shown):
    """How the build's generator names the “i” of a statement, and its box, by the statement's words (page/make.py, info)."""
    words = shown.split()
    return WHERE_THIS_IS_FROM + ' '.join(words[:NAMED_BY_ITS_FIRST]) + ('…' if len(words) > NAMED_BY_ITS_FIRST else '')


def elements_of(markup, name):
    """The opening tags of the elements of a class in a piece of markup, each as it is written, as a browser's reader
    of HTML finds them: in whichever order and quotes the classes are written, and whatever else the tag holds."""
    found = []

    class Reader(HTMLParser):
        def handle_starttag(self, tag, attrs):
            if any(name in (value or '').lower().split() for key, value in attrs if key == 'class'):
                found.append(self.get_starttag_text())

    reader = Reader(convert_charrefs=True)
    reader.feed(markup)
    reader.close()
    return found


def fits(line, present):
    """Whether a reading's line is the present words. Where the readings cut a row of Wikipedia's words out, the cut
    stands for words, and what is left must fit. The build writes a cut as the row's first words, a space and the
    mark (tools/sections_readings.py); the space is the cut's own, so the words may go on without one (“6 […]” for
    “6–7 weeks”)."""
    if CUT_OUT not in line:
        return line == present
    return re.fullmatch('.+'.join(re.escape(p) for p in line.split(' ' + CUT_OUT)), present, re.S) is not None


def strokes(css):
    """The selectors of the rules that draw a stroke, as the build's test of the map reads them."""
    return [sel.strip() for sel, decl in re.findall(r'([^{}]+)\{([^{}]*)\}', css) if re.search(r'(^|;)\s*stroke\s*:\s*(?!none)', decl)]


def says_under(node, key):
    out = []
    if isinstance(node, dict):
        for k, v in node.items():
            out += [v] if k == key and isinstance(v, str) else says_under(v, key)
    elif isinstance(node, list):
        for v in node:
            out += says_under(v, key)
    return out


class Check:
    def __init__(self, repo=None):
        global HOSTS
        self.repo = repo or pieces.Repo()
        self.theirs = build()
        self.first, self.sections, self.make = self.theirs.first, self.theirs.sections, self.theirs.make
        self.map_rule = self.sections.map_rule
        HOSTS = set(self.theirs.HOSTS)
        self.said = []                                   # (kind, words)
        self._pieces = None
        self.sums = {}                                   # name: the SHA-256 of the file as this run read it (files)

    def wrong(self, kind, words):
        self.said.append((kind, words))

    # ---- the files ----

    def files(self):
        repo = self.repo
        self.sums = {}                                   # made anew: no sum of an earlier run is met in this one
        try:
            manifest = repo.json(pieces.MANIFEST)
        except (FileNotFoundError, ValueError):
            self.wrong('files', '%s is missing or cannot be read: run scripts/bird-side/take-in.py on a hand-over' % pieces.MANIFEST)
            return None
        for rel, was in sorted(manifest['files'].items()):
            if not repo.has(rel):
                self.wrong('files', '%s is missing; scripts/bird-side/take-in.py wrote it' % rel)
                continue
            self.sums[rel] = sha256(repo.bytes(rel))
            if self.sums[rel] != was:
                self.wrong('files', '%s is not the file scripts/bird-side/take-in.py wrote: it is never changed by hand' % rel)
        known = set(manifest['files']) | {pieces.MANIFEST}
        for folder in pieces.OWNED:
            for rel in repo.files(folder):
                if rel not in known and '/__pycache__/' not in rel:
                    self.wrong('files', '%s lies in a folder of scripts/bird-side/take-in.py and is no file it wrote' % rel)
        for rel in repo.files(pieces.SITE_FONTS):
            if pieces.served_font(rel) and rel not in known:
                self.wrong('files', '%s is named as a font of the pages’ signs and is no file scripts/bird-side/take-in.py wrote' % rel)
        try:
            index = repo.json(pieces.INDEX)['birds']
        except (FileNotFoundError, ValueError, KeyError):
            index = None
        if index != {manifest['pages'][slug]['bird']: slug for slug in manifest['birds']}:
            self.wrong('files', '%s does not name the birds that were taken in' % pieces.INDEX)
        return manifest

    def the_pieces(self):
        if self._pieces is None:
            repo = self.repo
            self._pieces = (repo.fonts(), repo.sheets(), pieces.base_block(repo.text(pieces.MAP_BASE)))
        return self._pieces

    def page(self, slug):
        repo = self.repo
        fonts, sheets, block = self.the_pieces()
        doc = repo.json('%s/%s.json' % (pieces.APP_DATA, slug))
        figures = {n: repo.bytes('%s/%s.webp' % (pieces.APP_FILES, n)) for n in {n for _, n in pieces.PICTURE_OUT.findall(doc['part'] + doc['boxes'])}}
        return doc, pieces.rebuild(repo.text('%s/pages/%s.html' % (pieces.RECORD, slug)), doc['part'], doc['boxes'], fonts, sheets, figures, block)

    def proved(self, name):
        """The proved data of a bird, as its page reads it. One of the first twenty has a page in the first layout, and
        the build reads its data with that page's spec; a bird after them has no such page, and the build reads its data
        file alone (the proved passages of its book, or the card where no book is held)."""
        if self.repo.has('%s/%s.json' % (SPECS_FIRST, name)):
            return self.make.Bird(name)
        bird = self.sections.SBird.__new__(self.sections.SBird)
        bird.without_first_layout(name)
        return bird

    def printed(self, card, entry, value):
        """What a page shows for a value of the card: the card's own word, but for one case. A card of another kind than a
        bird card (the site's data names the kind: a hummingbird card) prints no nest type at all, and the data has the
        word “none” in that place, which on a page would read as a word about the bird. Since its fourth build the
        generator says in fixed words of its own what such a card does (page/sections.py, CARD_PRINTS_NO_NEST), and this
        check takes those words from there: for such a card, and for no other. A bird card whose nest is “none” (a
        cuckoo's) prints that, and its page shows the card's word. A build that has no such words shows the card's word
        on every page."""
        fixed = getattr(self.sections, 'CARD_PRINTS_NO_NEST', None)
        if fixed and entry == 'card:nest' and card.get('CardType', 'Bird') != 'Bird' and str(value).lower() == 'none':
            return fixed
        return str(value)

    def cards_line(self, row, the_boxes, sources_part, card):
        """What is wrong with a row of the record that rests on the game card and is not the card's own word: a list of
        sentences, empty where nothing is. Asked of one row, with the page's boxes ({id: the box}), its part of the
        sources and the bird's card as the site's data has it, so that it can be asked of a page that is not in the
        repository.

        Such a row is a line of the page's own (the kind `say`): a sentence in the page's words that names a value of
        the card among its grounds. Nothing is asked of the line's words here: that they say no more than their grounds
        is a second reader's to say, and the readings hold every line of the page's own to a reading on the words it
        has today, this one among them. What is held is the ground:

          the value    the row's entry is a value of the card that this check reads in the site's card data
                       (CARD_VALUES), and the row's passage is what the build writes for that value as the card data has
                       it today. A card whose value changed since the line was read is named: the line then rests on a
                       word the card no longer prints;
          the row      it is the card's and nothing else's: its `book` begins as the build writes it for the card, and it
                       keeps no licence, no address and no revision;
          the page     the line's own box holds the card's block as the build writes it, with the entry, the passage and
                       where the card's values were read, and the sources at the page's end have the card's line.

        A row on another value of the card, and a row on the card of another kind than `say`, is refused by name. What
        else the line rests on (a sentence of Wikipedia's beside the card) has rows of its own, held by their kinds'
        rules. No finding prints the line's words."""
        E, entry = html.escape, row['entry']
        if row['kind'] != 'say':
            return ['a row of the kind “%s” rests on the game card (%s); on the card rest the card’s own word (the kind “card”) and a line of the '
                    'page’s own (the kind “say”), and nothing else' % (row['kind'], entry)]
        if entry not in CARD_VALUES:
            return ['a line of the page’s own rests on “%s”, which is no value of the card that this check reads in the site’s card data (it reads %s)'
                    % (entry, ', '.join(sorted(CARD_VALUES)))]
        value = None if card is None else card.get(CARD_VALUES[entry])
        if value is None:
            return ['a line of the page’s own rests on “%s”, and the site’s card data has no “%s” for this bird' % (entry, CARD_VALUES[entry])]
        said, rests = [], 'a line of the page’s own rests on “%s”, and ' % entry
        passage = CARD_PASSAGE % (entry[len('card:'):], value)
        if row['passage'] != passage:
            said.append(rests + 'the record’s passage is not what the build writes for that value as the site’s card data has it today (“%s”: “%s”)'
                        % (CARD_VALUES[entry], value))
        if not row['book'].startswith(CARD_BOOK) or row['licence'] or row['scan'] or row['source_revision']:
            return said + [rests + 'its row of the record is not the game card’s alone: a `book` that begins “%s”, and no licence, address or revision'
                           % CARD_BOOK.strip()]
        read_from = row['book'][len(CARD_BOOK):]
        slug = row['page'][len('sections/'):-len('.html')]
        if CARD_BLOCK % (E(entry), E(passage), E(entry), E(read_from)) not in the_boxes.get('p-%s-%s' % (slug, row['fact']), ''):
            said.append(rests + 'its box does not hold the game card’s block as the build writes it: the entry, what the site’s card data has today (“%s”) '
                        'and where the card’s values were read' % value)
        if CARD_AMONG_THE_SOURCES % (E(self.sections.CARD_LINE), E(read_from)) not in sources_part:
            said.append(rests + 'the sources at the page’s end do not have the game card’s line, with where the card’s values were read')
        return said

    def readings(self):
        repo, out = self.repo, []
        for rel in [READINGS] + [r for r in repo.files(READINGS_FOLDER) if r.endswith('.json')]:
            out += repo.json(rel)['readings']
        return out

    # ---- a bird ----

    def bird(self, slug, manifest, folder, cards, readings, approved):
        first, sections, repo = self.first, self.sections, self.repo
        name = manifest['pages'][slug]['bird']
        wrong = lambda kind, words: self.wrong(kind, '%s: %s' % (slug, words))
        try:                                             # what the site puts into its page is looked at first, and whatever else is wrong
            given = repo.json('%s/%s.json' % (pieces.APP_DATA, slug))
            for words in markup_problems(given['part'], given['boxes']):
                wrong('markup', words)
        except (FileNotFoundError, KeyError, ValueError, TypeError):
            wrong('page', 'the file the site is given is missing or cannot be read')
            return
        try:
            doc, page = self.page(slug)
        except (Refused, FileNotFoundError, KeyError, ValueError) as e:
            wrong('page', 'the page cannot be put together from the repository’s pieces (%s)' % (str(e) or type(e).__name__))
            return
        if sha256(page.encode('utf-8')) != manifest['pages'][slug]['sha256']:
            wrong('page', 'the page put together from the repository’s pieces is not the page that was taken in')
        if sorted(doc) != ['bird', 'boxes', 'labels', 'part', 'sheets', 'slug'] or doc['bird'] != name or doc['slug'] != slug:
            wrong('page', 'the file the site is given is not of its shape, or names another bird')
        path = os.path.join(folder, slug + '.html')
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(page)
        p = first.Page(path)
        facts = pieces.tsv_rows(repo.text('%s/facts/%s.tsv' % (pieces.RECORD, slug)))
        texts = pieces.tsv_rows(repo.text('%s/texts/%s.tsv' % (pieces.RECORD, slug)))
        part, boxes = doc['part'], doc['boxes']

        # the texts
        for text in p.loose:
            wrong('loose', 'a text outside every mark: “%s”' % str(text)[:120])
        on_page = {(i, t) for i, t in p.of('data-fact')}
        in_record = {(r['fact'], first.norm(r['shown'])) for r in facts}
        if any(r['bird'] != name or r['page'] != 'sections/%s.html' % slug for r in facts):
            wrong('line', 'a line of the record is of another bird or page')
        for i, t in sorted(on_page - in_record):
            wrong('statement', 'the statement %s stands on the page and has no line of the record that says the same: “%s”' % (i, t[:120]))
        for i, t in sorted(in_record - on_page):
            wrong('line', 'the line %s of the record has no statement on the page that says the same: “%s”' % (i, t[:120]))
        marks = self.theirs.TEXT_MARKS
        on_page = {(m, v, t) for m, v, t in p.marked if m in marks}
        on_page |= {('alt', fig, alt) for fig, alt in p.alts} | {('map-words', i[:-2], t) for i, t in p.svg_titles if i == 'map-%s-t' % slug}
        in_record = {(r['mark'], r['key'], first.norm(r['text'])) for r in texts if r['mark'] != 'name'}
        for m, k, t in sorted(on_page - in_record):
            wrong('text', 'a text of the page (%s %s) has no line of the record that says the same: “%s”' % (m, k, t[:120]))
        for m, k, t in sorted(in_record - on_page):
            wrong('text', 'a line of the record (%s %s) has no text on the page that says the same: “%s”' % (m, k, t[:120]))
        labels = {t for _, t in p.of('data-label')} | set(p.names)
        own = {t for t in labels if t not in approved and not re.fullmatch(r'[\d.,]+', t) and not t.startswith('Where this is from: ')}
        names = {first.norm(r['text']) for r in texts if r['mark'] == 'name'}
        for t in sorted(own - names):
            wrong('label', 'a word of the page that is neither on the approved list of fixed words nor a title or a name of the record: “%s”' % t[:120])
        for t in sorted(t for t in names - labels if not re.fullmatch(r'[\d.,]+', t)):
            wrong('name', 'a title or a name of the record is not on the page: “%s”' % t[:120])
        # the site's own words are the ones the site translates: the file names them, and no title of the page among them
        # (the page as it was handed over has a frame of its own around the part, with words the site does not draw)
        named = given.get('labels')
        if named != pieces.fixed_words(self.repo.approved_words(), part, boxes) or not set(named) <= labels:
            wrong('label', 'the fixed words the file names for the translation are not the fixed words the part draws')
        opened = set(re.findall(r'popovertarget="([^"]+)"', part))
        if len(opened) != boxes.count('<div popover '):
            wrong('text', '%d boxes, and %d marks that open one' % (boxes.count('<div popover '), len(opened)))

        # the readings
        mine = [x for x in readings if x.get('bird') == name and x.get('verdict') == 'true']
        name_rows = [r['text'] for r in texts if r['mark'] == 'name']
        # A second figure of Wikipedia's under the first of a tile was given to its reader under the two names together,
        # the first figure's name and its own words (“How heavy On average:: 33.8 g”): the build names it so.
        second_rows = [r['text'] for r in texts if r['mark'] == 'name' and r['key'].endswith(SECOND_FIGURE)]
        read_under = name_rows + ['%s %s' % (over, own) for over in name_rows for own in second_rows]
        figures = [r['shown'] for r in facts if r['kind'] == 'fig']
        try:
            first_layout = says_under(repo.json('%s/%s.json' % (SPECS_FIRST, name)).get('lives', {}), 'say')
        except (FileNotFoundError, ValueError):
            first_layout = []
        # A line that a fixed pattern makes of a row of an open data set (the kind `ds`) has no reading of its own: its
        # pattern was read once, for every line it makes, and the sources below hold the line to that reading.
        seen = set()
        for r in facts:
            if r['fact'] in seen or r['kind'] not in ('say', 'fig', 'none'):
                continue
            seen.add(r['fact'])
            shown, verdict = r['shown'], r['second_reader']
            if verdict == READ_IN_THE_FIRST_LAYOUT:
                if r['kind'] != 'say' or shown not in first_layout:
                    wrong('reading', 'the line %s is said to be read in the first layout, and is no line of that layout’s map: “%s”' % (r['fact'], shown[:100]))
                continue
            m = re.fullmatch(r'true \(round (.+)\)', verdict)
            if not m:
                wrong('reading', 'the line %s was not read true by a second reader (the record says “%s”): “%s”' % (r['fact'], verdict, shown[:100]))
                continue
            of_round = [x for x in mine if str(x.get('round')) == m.group(1) and x.get('kind') == r['kind']]
            if r['kind'] == 'say':
                ok = any(fits(x['line'], shown) for x in of_round)
            elif r['kind'] == 'fig':
                ok = any(fits(x['line'], '%s: %s' % (n, shown)) for x in of_round for n in read_under)
            else:
                ok = any(fits(x['line'].split(' Read for it: ')[0], '%s %s' % (lead, shown)) for x in of_round for lead in (sections.NOT_SHOWN, sections.NOT_FOUND))
            if not ok:
                wrong('reading', 'the line %s has no reading of round %s on the words it has today: “%s”' % (r['fact'], m.group(1), shown[:100]))
        for text in name_rows:
            ok = any(x.get('kind') in ('label', 'note') and fits(x['line'], text) for x in mine)
            ok = ok or any(x.get('kind') == 'fig' and (fits(x['line'], '%s: %s' % (text, f)) or (CUT_OUT not in x['line'] and x['line'].endswith(' %s: %s' % (text, f))))
                           for x in mine for f in figures)
            ok = ok or (text in second_rows and any(x.get('kind') == 'fig' and fits(x['line'], '%s %s: %s' % (over, text, f))
                                                    for x in mine for f in figures for over in name_rows))
            if not ok:
                wrong('reading', 'a title or a name was read by no second reader on the words it has today: “%s”' % text[:100])

        # the sources
        try:
            data = self.proved(name)
        except (SystemExit, Exception) as e:                                       # noqa: B014
            data = None
            wrong('source', 'the proved data of the bird cannot be read (%s)' % e)
        by_fact = {}
        for r in facts:
            by_fact.setdefault(r['fact'], []).append(r)
        the_boxes = self.theirs.boxes_of(page)
        sources_part = re.search(r'<section class="part p-sources.*?</section>', part, re.S)
        sources_part = sources_part.group(0) if sources_part else ''
        if not sources_part:
            wrong('source', 'the page has no part with its sources')
        for r in facts:
            who, kind = 'the line %s' % r['fact'], r['source_kind']
            if kind == 'book':
                if r['licence'] != 'public domain':
                    wrong('source', '%s: a book’s line that does not say “public domain”' % who)
                if data is None:
                    continue
                try:
                    e = self.make.Bird.entry(data, r['entry'])
                    passage = self.make.words(e)
                except (SystemExit, KeyError, Exception):                          # noqa: B014
                    wrong('source', '%s: the proved data has no passage %s' % (who, r['entry']))
                    continue
                if r['passage'] != passage:
                    wrong('source', '%s: the record’s passage is not the passage %s of the proved data' % (who, r['entry']))
                if r['kind'] in ('quote', 'word'):
                    all_of_it = [x['passage'] for x in by_fact[r['fact']] if x['source_kind'] == 'book']
                    if not any(first.norm(r['shown']) in first.norm(w) for w in all_of_it):
                        wrong('source', '%s: “%s” does not stand in its passage of the book' % (who, r['shown'][:100]))
                if r['kind'] == 'number' and r['shown'] != first.book_figure(e)[0]:
                    wrong('source', '%s: the page shows %s, the book’s figure is %s' % (who, r['shown'], first.book_figure(e)[0]))
            elif kind == 'wikipedia':
                if r['passage']:
                    wrong('source', '%s: the record keeps words of Wikipedia’s as a passage' % who)
                if not re.fullmatch(r'\d+', r['source_revision']) or not re.fullmatch(r'[0-9a-f]{64}', r['sentence_sha256']) or not r['entry'].startswith('wp:'):
                    wrong('source', '%s: a line of Wikipedia’s without its revision, its place or the hash of its sentence' % who)
                if not r['licence'].startswith('CC BY-SA 4.0'):
                    wrong('source', '%s: a line of Wikipedia’s that does not name CC BY-SA 4.0' % who)
                if not r['scan'].endswith('oldid=' + r['source_revision']):
                    wrong('source', '%s: the address of the article is not that of its revision' % who)
                place = '<p class="looked" data-source="wikipedia" data-of="%s">%s, as the article stood on ' % (html.escape(r['entry']), html.escape(r['book']))
                holds = [b for b in the_boxes.values() if place in b]
                if not holds:
                    wrong('source', '%s: no box names the place of Wikipedia’s sentence (%s)' % (who, r['entry']))
                elif not any('href="%s' % html.escape(r['scan']) in b for b in holds):
                    wrong('source', '%s: the box that names the sentence does not link the revision' % who)
                if html.escape(r['scan']) not in sources_part:
                    wrong('source', '%s: the sources at the end do not link the revision of the article' % who)
            elif kind == 'wikidata':
                if not re.fullmatch(r'\d+', r['source_revision']) or not r['scan'].endswith('oldid=' + r['source_revision']) or r['licence'] != 'CC0 1.0':
                    wrong('source', '%s: a value of Wikidata’s without its revision or its licence' % who)
                elif html.escape(r['scan']) not in sources_part:
                    wrong('source', '%s: the sources at the end do not link the revision of Wikidata’s item' % who)
            elif kind == 'card' and r['kind'] == 'card':
                # the card's own word: what the page shows is what the card prints
                card = cards.get(name)
                value = {'card:nest': (card or {}).get('Nest type')}.get(r['entry'])
                printed = None if card is None or value is None else self.printed(card, r['entry'], value)
                if printed is None or printed.lower() != r['shown'].lower():
                    wrong('source', '%s: the page shows “%s” as what the card prints, the site’s card data says “%s”%s' % (
                        who, r['shown'], value, '' if printed in (None, str(value)) else ', and of such a card a page says “%s”' % printed))
            elif kind == 'card':
                # a line of the page's own that rests on a value of the card, and every other row on the card
                for words in self.cards_line(r, the_boxes, sources_part, cards.get(name)):
                    wrong('source', '%s: %s' % (who, words))
            elif kind == 'dataset':
                # A fact of two cells has two lines, and its statement is looked at once: at the first of its lines that
                # is of this kind, wherever that line stands among the statement's lines. Looked at only where the
                # statement's first line is of this kind, a line of the data set behind a line of another kind was not
                # looked at at all.
                of_it = by_fact[r['fact']]
                if r is next(x for x in of_it if x['source_kind'] == 'dataset'):
                    self.dataset(who, of_it, part, wrong)
            elif kind != 'none':
                wrong('source', '%s: a source of no listed kind (%s)' % (who, kind))
        # The status is Wikidata's: one line of the record, read from Wikidata. Or the page shows none: where Wikidata's
        # item gives the bird no status with a reference, the record has, in the place of that line, one line in the
        # build's fixed words that none was found (no_status below). A page has the one or the other.
        status = [r for r in facts if r['kind'] == 'wd' and r['entry'] == 'wd:P141']
        none = [r for r in facts if r['kind'] == 'none' and r['shown'] == sections.NO_STATUS]
        if none and status:
            wrong('source', 'a status, read from Wikidata, and a line in the build’s words that Wikidata gives none: a page shows the one or the other')
        elif none:
            self.no_status(slug, p, part, boxes, facts, none, wrong)
        elif len(status) != 1 or status[0]['source_kind'] != 'wikidata':
            wrong('source', 'not one status, read from Wikidata, and no line in the build’s words that Wikidata gives none with a reference')
        else:
            word = status[0]['shown']
            means = sections.STATUS_MEANS.get(word.lower())
            page_labels = [t for _, t in p.of('data-label')]
            if html.escape(sections.NO_STATUS) in part or sections.NO_STATUS_FROM in page_labels or '<div class="sx-tile sx-status" data-status="none">' in part:
                wrong('source', 'the page says that Wikidata gives no status with a reference, and its record has the status “%s”' % word)
            if means is None or means not in page_labels:
                wrong('source', 'the page does not say what the status “%s” means, in the build’s words' % word)
            if sections.STATUS_FROM not in page_labels:
                wrong('source', 'the page does not say that the status was read from Wikidata alone')
            years = [t for i, t in p.of('data-wd') if i == 'wd:P141:year']
            if len(years) != 1 or not any(re.fullmatch(re.escape(w).replace('%d', r'\d{4}'), years[0]) for w in sections.STATUS_WHEN.values()):
                wrong('source', 'the page does not give the year of the status as the build words it')
            if '<div class="sx-tile sx-status" data-status="%s">' % html.escape(word.lower()) not in part:
                wrong('source', 'the tile of the status is not marked with the status the record has (%s)' % word)

        # the map
        self.map(slug, name, page, part, the_boxes, facts, mine, wrong)

        # the markup (what it can do was looked at before the page was put together)
        if set(doc.get('sheets', [])) - {pieces.sheet_class(n) for n in self.the_pieces()[1]}:
            wrong('markup', 'the file names a style sheet the build does not have')
        for where, text in (('the page', part + boxes), ('the record’s lines', repo.text('%s/facts/%s.tsv' % (pieces.RECORD, slug))),
                            ('the record’s texts', repo.text('%s/texts/%s.tsv' % (pieces.RECORD, slug)))):
            m = MACHINE.search(text)
            if m:
                wrong('path', '%s holds a path of a machine: “%s”' % (where, text[max(0, m.start() - 30):m.end() + 30]))

        # the order, and the card
        opened = re.findall(r'<section class="part[^"]*" id="([a-z]+)"([^>]*)>', part)
        ids = [i for i, _ in opened]
        if not ids or ids[0] != 'lead' or ids[-1] != 'sources' or ids[:-1] != [k for k in sections.ORDER if k in ids]:
            wrong('order', 'the parts do not stand in the one order: %s' % ', '.join(ids))
        # The row names the parts that stand. A part that is not written has its section in its place, with its heading
        # and the one fixed line (the mark data-unwritten), and no name in the row: a name there would lead to a line
        # that says that nothing is written. A part that is told with another (data-with on the part that tells it) has
        # no section, and asks nothing here.
        standing = [i for i, marks in opened[:-1] if not NOT_WRITTEN.search(marks)]
        jump = re.search(r'<nav class="sx-jump".*?</nav>', part, re.S)
        if not jump or re.findall(r'<a href="#([a-z]+)" data-label>', jump.group(0)) != standing:
            wrong('order', 'the row of names at the top is not the parts that stand')
        # The mark is not taken at its word: a section under it has no statement, and the record has no line in its
        # part. A part that stands and is given the mark would lose its name in the row with nothing said, and tell
        # its statements in a section that says that nothing is written.
        for key, marks in opened[:-1]:
            if not NOT_WRITTEN.search(marks):
                continue
            holds = re.search(r'<section class="part[^"]*" id="%s"[^>]*>(.*?)</section>' % key, part, re.S)
            if (holds and re.search(r'\sdata-fact="', holds.group(1))) or any(r['part'] == key for r in facts):
                wrong('order', 'the part “%s” is marked as not written, and it has a statement on the page or a line of the record' % key)
        card = cards.get(name)
        common = [t for i, t in p.of('data-card') if i == 'common']
        if card is None:
            wrong('card', '%s is no card of the site' % name)
        elif common != [card['Common name']] or [t for i, t in p.of('data-card') if i == 'scientific'] != [name]:
            wrong('card', 'the page’s names are not the card’s (%s, %s)' % (card['Common name'], name))
        # The page's own style is the build's style sheets, one after the other. After them the build's generator gives
        # a page whose title has a long word one rule, so that the title fits a narrow screen (page/sections.py,
        # title_rule), and the way in keeps that rule in the page's skeleton. The check holds the skeleton to it: the
        # rule the generator gives this card's name, where it gives one, and nothing where it gives none.
        elif self.own_style(slug) != sections.title_rule(card['Common name']):
            wrong('style', 'the page’s own style is not the build’s style sheets, one after the other, with the build’s rule for a long word in the '
                          'title after them where the card’s name has such a word (%s), and with nothing else' % card['Common name'])

    def own_style(self, slug):
        """What a page's own style holds after the build's style sheets, as the skeleton keeps it; None where the style
        is not the sheets, one after the other, first."""
        head = self.repo.text('%s/pages/%s.html' % (pieces.RECORD, slug)).split('<body>\n')[0]
        styles = re.findall(r'<style>(.*?)</style>', head, re.S)
        own = re.fullmatch(r'(?:\{\{css:[^}]+\}\})+(.*)', styles[1], re.S) if len(styles) == 2 else None
        return own.group(1) if own else None

    def no_status(self, slug, p, part, boxes, facts, none, wrong):
        """A page that shows no status. Where Wikidata's item gives the bird none with a reference, the build writes no
        status: the Conservation part says so, as a thing looked for and not found, in fixed words of the build's, in a
        tile of its own (page/sections.py, no_status). The pinned item is not here: that it has no such statement is
        held where the sources are, by the build's checker. What that checker holds of such a page is held here, from
        the page and its record and in the build's own names: the record has one line that none was found, in the
        Conservation part, and its note names the item and the day in the build's words; the page has one element of
        the status's class, in its part and its boxes together, which is the tile marked “none” in its Conservation
        part, written as the generator writes it and holding nothing else: the small title, the build's two fixed
        lines, the “i” named as the generator names it, and the link to that item as it stood; a box says what the
        record says was read for it; the page nowhere says what a status means, where one was read or of which year
        it is; and no line of the page's own states a status. Every other page without a status is a page that lost
        its status."""
        sections, E = self.sections, html.escape
        row = none[0]
        if len(none) != 1 or row['part'] != 'conservation' or row['source_kind'] != 'none':
            wrong('source', 'no status: not one line of the record, in the Conservation part, that none was found')
        looked = row['note'].partition('read for it: ')[2]
        read_in = [m.group(1) for m in (re.fullmatch(as_pattern(words, r'(Q\d+)', A_DAY), looked) for words in sections.NO_STATUS_LOOKED.values()) if m]
        item = read_in[0] if read_in and row['note'].startswith('nothing was found; read for it: ') else None
        if item is None:
            wrong('source', 'no status: the line %s of the record does not say in the build’s words what was read for one (Wikidata’s item and the day)' % row['fact'])
        elif (row['fact'], self.first.norm(looked)) not in p.of('data-looked'):
            wrong('source', 'no status: no box of the page says what the line %s of the record says was read for it' % row['fact'])
        # One tile of the status: every element of the status's class is counted, however its tag is written, so that
        # no second tile stands beside the one that is read below, marked or not, in the part or in a box.
        opens = NO_STATUS_TILE.split('%s')[0]
        conservation = re.search(r'<section class="part[^"]*" id="conservation"[^>]*>(.*?)</section>', part, re.S)
        if elements_of(part + boxes, THE_STATUS_CLASS) != [opens] or part.count(opens) != 1 or not conservation or opens not in conservation.group(1):
            wrong('source', 'no status: the page has not one tile of the status, marked “none”, in its Conservation part')
        else:
            at = part.index(opens)
            tile = part[at:part.find('</div>', at) + len('</div>')]
            link = re.search(r'<a href="%s" data-label>' % AN_ITEM_AS_IT_STOOD, tile)
            fine = True
            if 'data-fact="%s">%s</span>' % (row['fact'], E(sections.NO_STATUS)) not in tile:
                fine = False
                wrong('source', 'no status: the tile does not say in the build’s words that Wikidata gives none (%s)' % row['fact'])
            if 'data-label>%s</span>' % E(sections.NO_STATUS_FROM) not in tile:
                fine = False
                wrong('source', 'no status: the tile does not say that it was looked for on Wikidata alone')
            if item and (link is None or link.group(1) != item):
                fine = False
                wrong('source', 'no status: the tile does not link the item the record says was read (%s), as it stood' % item)
            # ... and the tile is those lines as the generator writes them, and nothing beside them: its small title,
            # the note with its “i”, which is named as the generator names it by the note's words, the second line and
            # the link. Only the item's address is the page's own.
            the_i = THE_I_OF_A_NOTE % ('p-%s-%s' % (slug, row['fact']), E(name_of_an_i(sections.NO_STATUS)), THE_I)
            written = re.compile(as_pattern(
                NO_STATUS_TILE, re.escape('<p class="kicker" data-label>%s</p>' % E(THE_STATUS_TITLE)),
                re.escape('<span class="st" data-fact="%s">%s</span>%s' % (row['fact'], E(sections.NO_STATUS), the_i)),
                re.escape('<span data-label>%s</span>' % E(sections.NO_STATUS_FROM)), AN_ITEM_AS_IT_STOOD, re.escape(E(SEE_THE_ITEM)))).match(part, at)
            if fine and not written:
                wrong('source', 'no status: the tile is not written as the build writes it: its small title, the note with its “i”, the line that it was '
                                'looked for on Wikidata alone and the link to the item, and nothing else')
        of_a_status = set(sections.STATUS_MEANS.values()) | {sections.STATUS_FROM, getattr(sections, 'STATUS_READ_NOTE', None), getattr(sections, 'STATUS_ALSO', None)}
        if ([t for _, t in p.of('data-label') if t in of_a_status] or any(key.startswith('wd:P141') for _, key, _ in p.marked)
                or any(tie['value'].startswith('wd:P141') for tie in p.ties)):
            wrong('source', 'no status: the page says what a status means, where one was read or of which year it is, and shows none')
        for r in facts:
            if r['kind'] == 'say' and sections.STATUS_SENTENCE.search(r['shown']):
                wrong('source', 'no status: the line %s of the page states a status, and Wikidata gives none with a reference' % r['fact'])

    def dataset(self, who, lines, part, wrong):
        """A statement that rests on a row of an open data set, held from its lines of the record and from the page
        alone: the pinned archive is in no repository, so whether a recorded cell is the cell of the file is for the
        build's own checker, where the archive is (with-sources.py). What is held here, in the build's own names
        (dataset/anage_record.py): the lines are of the record's form, of a fact of the data set and of its columns;
        the fact stands in its part, in the record and on the page; no `Source` that names a person is written out;
        the line has the words of a pattern of its fact, which a second reader read true on the words the pattern has
        today, and the record says so; and what stands in brackets after a figure is the fixed sum of that figure's
        cell, or nothing where no sum gives any."""
        rec = dataset_record()
        if rec is None:
            wrong('source', '%s: a line of an open data set, and the build has no module for one (build/dataset)' % who)
            return
        # A statement of the data set is one of the build's patterns around the cells of one row, and rests on that row
        # alone: every line of it is a line of the data set.
        if any(r['source_kind'] != 'dataset' for r in lines):
            wrong('source', '%s: a line of the data set beside a line of another kind of source; a statement of the data set rests on its row alone' % who)
            return
        first = lines[0]
        fid, shown = first['fact'], first['shown']
        if fid not in rec.NAMED:
            wrong('source', '%s: “%s” is none of the facts of the data set' % (who, fid))
            return
        columns, its_part = rec.NAMED[fid]
        cells = []
        for r in lines:
            place = rec.place_of(r['entry'])
            said = rec.cells_of(r['passage'], place[3]) if place and place[0] == rec.DATASET else None
            if r['kind'] != rec.KIND or r['shown'] != shown or said is None or place[3] not in columns or place[3] in [c for c, _ in cells]:
                wrong('source', '%s: not a line of the data set in the record’s form (its kind, its entry, its passage or its column)' % who)
                return
            if r['part'] != its_part:
                wrong('source', '%s: the record has the fact in the part “%s”, and a fact of its kind stands in “%s”' % (who, r['part'], its_part))
            if rec.A_PERSON.search(said['cells'].get('Source', '')):
                wrong('source', '%s: the record writes out a “Source” that names a person (“… pers. comm.”)' % who)
            cells.append((place[3], said['cells'][place[3]]))
        section = re.search(r'<section class="part[^"]*" id="%s"[^>]*>.*?</section>' % re.escape(its_part), part, re.S)
        if not section or 'data-fact="%s"' % html.escape(fid) not in section.group(0):
            wrong('source', '%s: the statement does not stand in the part “%s” of the page, the part of its fact' % (who, its_part))
        pattern, gaps = rec.fits(shown, fid)
        if pattern is None:
            wrong('source', '%s: the line has not the words of a pattern of its fact: “%s”' % (who, shown[:100]))
            return
        # the reading of the pattern, on the words it has today
        try:
            read = {p['pattern']: p for p in self.repo.json(DATASET_READINGS)['patterns']}
        except (FileNotFoundError, ValueError, KeyError, TypeError):
            read = {}
        if not rec.read_true(pattern, read) or any(r['second_reader'] != rec.read_words(pattern, read) for r in lines):
            wrong('reading', '%s: the pattern “%s” of the line was not read true by a second reader on the words it has today (the record says “%s”)'
                  % (who, pattern, first['second_reader']))
        # the second unit: one figure for both sexes stands for two cells that are the same
        figures = [cell for _, cell in cells]
        if len(figures) == 2 and len(gaps['also']) == 1 and figures[0] == figures[1]:
            figures = figures[:1]
        if len(figures) != len(gaps['also']):
            wrong('source', '%s: the line gives %d figures, and the record has %d cells for it' % (who, len(gaps['also']), len(figures)))
            return
        for cell, has in zip(figures, gaps['also']):
            try:
                sum_of = rec.second_of(fid, cell)
            except (ValueError, ZeroDivisionError, ArithmeticError):
                sum_of = None
            if has != sum_of:
                wrong('source', '%s: after the figure of the cell %s the line has %s in brackets, and the fixed sum gives %s' % (
                    who, cell, '“%s”' % has if has else 'nothing', 'no number' if sum_of is None else '“%s”' % sum_of if sum_of else 'nothing'))

    def no_map(self, name, part, facts, wrong):
        """A page that draws no map. Where no sentence of the article names a land that the map has, the Range has its
        lines and, in the map's place, one note that a land for the map was looked for and not found. What the build's
        own checker holds of such a page is held here from the page and its record: no list for the map lies beside
        it; nothing of a map is on the page, and its sources credit none; the Range says so once (in the record one
        line of the kind `none` in the part `range`, on the page the build's fixed words for such a note before its
        statement, in the Range); and the Range has lines. A page whose Range is not written has neither a map nor
        the note: its Range shows the fixed line of a part that is not written. Any other page without a map is a
        page that lost its map."""
        sections = self.sections
        if self.repo.has('%s/map/%s.json' % (pieces.RECORD, name)):
            wrong('map', 'the page has no map, and a list for the map lies beside it')
        for piece in ('class="rangemap"', pieces.BASE_FROM, 'About this map', 'class="legend"', 'sx-mapnote', 'class="which"'):
            if piece in part:
                wrong('map', 'the page has no map, and holds a piece of one: %s' % piece)
        if 'data-source="naturalearth"' in part:
            wrong('map', 'the page has no map, and its sources credit one')
        notes = [r for r in facts if r['kind'] == 'none' and r['part'] == 'range']
        the_range = re.search(r'<section class="part[^"]*" id="range"([^>]*)>(.*?)</section>', part, re.S)
        if the_range is None or NOT_WRITTEN.search(the_range.group(1)):
            if notes:
                wrong('map', 'the page has no Range, and a line of the record says that no land was found for its map')
            if the_range is None:
                wrong('map', 'the page has no map, and no Range that says why')
            return
        said = [fid for lead, fid in re.findall(r'<span data-label>([^<]*)</span> <span class="st" data-fact="([^"]+)">', the_range.group(2))
                if html.unescape(lead) in (sections.NOT_FOUND, sections.NOT_SHOWN)]
        if len(notes) != 1 or said != [notes[0]['fact']]:
            wrong('map', 'the page has no map, and its Range does not say once that a land for the map was looked for and not found '
                         '(%d such lines in the record, %d such notes in the Range)' % (len(notes), len(said)))
        if not any(r['kind'] == 'say' and r['part'] == 'range' for r in facts):
            wrong('map', 'a Range without a map and without lines')

    def map(self, slug, name, page, part, the_boxes, facts, readings, wrong):
        sections, map_rule, repo = self.sections, self.map_rule, self.repo
        m = re.search(r'<svg id="map-%s" class="rangemap".*?</svg>' % re.escape(slug), page, re.S)
        if not m:
            self.no_map(name, part, facts, wrong)
            return
        if any(r['kind'] == 'none' and r['part'] == 'range' for r in facts):
            wrong('map', 'the Range has a map, and a line of the record says that no land was found for one')
        try:
            bm = repo.json('%s/map/%s.json' % (pieces.RECORD, name))
        except (FileNotFoundError, ValueError):
            wrong('map', 'the list of the map is missing')
            return
        svg = m.group(0)
        try:
            drawn = map_rule.render(bm, 'map-' + slug, shared_css=True)
        except (SystemExit, Exception) as e:                                       # noqa: B014
            drawn = None
            wrong('map', 'the rule cannot draw the list of the map (%s)' % e)
        if drawn is not None and drawn != svg:
            wrong('map', 'the map on the page is not what the rule draws from the list beside it')
        css = ''.join(re.findall(r'<style>(.*?)</style>', svg, re.S))
        if map_rule.SHARED_CSS not in css:
            wrong('map', 'the map’s rules are not the rule’s own')
        if strokes(css.replace(map_rule.SHARED_CSS, '')):
            wrong('map', 'the bird’s own rules draw a stroke: %s' % ', '.join(strokes(css.replace(map_rule.SHARED_CSS, '')))[:120])
        if [s for s in strokes(css) if '.mk' not in s] != ['.rm-b .coast path']:
            wrong('map', 'the map draws a stroke on more than the coast')
        outside_marks = re.sub(r'<g class="marks">.*?</g>', '', svg, flags=re.S).split(pieces.BASE_TO)[-1]
        if re.search(r'\sstroke(-width)?=', outside_marks):
            wrong('map', 'the map draws a stroke by an attribute')
        if re.search(r'class="[^"]*\b(border|boundary|frontier)\b', svg):
            wrong('map', 'the map names a border')
        # a map that no book's words fill speaks of Wikipedia's sentence where the others speak of the book
        book_fills = any(f.get('source') != 'wikipedia' for f in bm.get('fills', []))
        say = (lambda words: words) if book_fills else (lambda words: sections.MAP_WITHOUT_A_BOOK[words])
        box = the_boxes.get('p-%s-map' % slug, '')
        begins = re.match(r'<div popover id="p-%s-map" class="pop" aria-label="About this map"><button\b[^>]*>Close</button><p class="mapnote" data-source="site">([^<]*)</p>'
                          % re.escape(slug), box)
        no_borders = say(sections.MAP_DRAWS_NO_BORDERS)
        if (not begins or html.unescape(begins.group(1)) != no_borders or not no_borders.startswith(NO_BORDERS)
                or page.count(html.escape(NO_BORDERS)) != 1):
            wrong('map', 'the box “About this map” does not begin with the sentence that the map draws no borders, once on the page')
        for of_a_book, of_a_sentence in sections.MAP_WITHOUT_A_BOOK.items():
            if (html.escape(of_a_sentence) in page) if book_fills else (html.escape(of_a_book) in page):
                wrong('map', 'the map’s fixed words do not say whose words fill it: “%s …”' % (of_a_sentence if book_fills else of_a_book)[:60])
        if not book_fills:
            # … and speaks of a book only where it says that none fills a place (the one sentence on the mark “Wikipedia”)
            # and, where the bird's book names places and none of them is drawn, in the list of those places: once, with
            # as many places as the list beside the page names. That is what the build's own checker holds of such a box.
            rest = box.replace(html.escape(say(sections.MAP_WIKIPEDIA_NOTE)), '')
            named = bm.get('not_drawn', [])
            lists = NOT_DRAWN_LIST.findall(rest)
            if len(lists) != (1 if named else 0):
                wrong('map', 'the box of a map that no book fills does not list once what the book names and the map does not draw')
            elif named and lists[0].count('<li>') != len(named):
                wrong('map', 'the list “Named in the book, not drawn” has other places than the list of the map names')
            if re.search(r'\bbook', NOT_DRAWN_LIST.sub('', rest)):
                wrong('map', 'the box of a map that no book fills speaks of a book')
        # the places that rest on a sentence of Wikipedia's
        wiki = [f for f in bm.get('fills', []) + bm.get('not_here', []) if f.get('source') == 'wikipedia']
        ids = {f['fact'] for f in wiki}
        legend = re.search(r'<ul class="legend">.*?</ul><p class="which">', page, re.S)
        legend = legend.group(0) if legend else ''
        marked = {fid for fid in re.findall(r'<li>“<span class="st" data-fact="([^"]+)">', legend)
                  if re.search(r'data-fact="%s">[^<]*</span>”<span class="tie">.*?</span> <span class="sx-wpmark"><span data-label>%s</span></span> <span class="as">'
                               % (re.escape(fid), re.escape(sections.MAP_WIKIPEDIAS)), legend, re.S)
                  and re.search(r'data-fact="%s">[^<]*</span>”<span class="tie">(?:(?!</li>).)*?<span class="sx-wpmark">' % re.escape(fid), legend, re.S)}
        if marked != ids or page.count('class="sx-wpmark"') != len(ids):
            wrong('map', 'the legend’s marks “Wikipedia” are not on the places that rest on a sentence of Wikipedia’s (%s marked, the list has %s)'
                  % (', '.join(sorted(marked)) or 'none', ', '.join(sorted(ids)) or 'none'))
        note = '<p class="mapnote" data-source="site">%s</p><p class="mapnote" data-label>%s</p>' % (html.escape(no_borders), html.escape(say(sections.MAP_WIKIPEDIA_NOTE)))
        if (note in box) != bool(wiki):
            wrong('map', 'the box “About this map” %s what a place marked “Wikipedia” is' % ('does not say' if wiki else 'says'))
        shown_of = {r['fact']: r for r in facts}
        areas = map_rule.areas()
        for f in wiki:
            r = shown_of.get(f['fact'])
            if r is None or r['kind'] != 'wpw' or r['source_kind'] != 'wikipedia':
                wrong('map', 'the place %s of the map rests on Wikipedia and has no line of Wikipedia’s words in the record' % f['fact'])
                continue
            area = areas.get(f['area'], {}).get('name', '')
            if not any(x.get('kind') == 'map' and ('“%s”.' % r['shown']) in x['line'] and ('“%s”' % area) in x['line'] for x in readings):
                wrong('reading', 'the place %s of the map (%s, for “%s”) was read by no second reader' % (f['fact'], area, r['shown']))
            if '<span data-area="%s">%s</span>' % (f['area'], html.escape(area)) not in legend:
                wrong('map', 'the legend does not name the area %s' % f['area'])

    # ---- what every page shares ----

    def shared(self, manifest):
        repo, map_rule = self.repo, self.map_rule
        base = repo.text(pieces.MAP_BASE)
        if base != repo.text(pieces.MAP + '/base.svg'):
            self.wrong('map', 'the map base the site serves (%s) is not the base of the map’s folder' % pieces.MAP_BASE)
        if strokes(''.join(re.findall(r'<style>(.*?)</style>', base, re.S))) != ['.coast path']:
            self.wrong('map', 'the map base draws a stroke on more than the coast')
        css = repo.text(pieces.PART_CSS)
        used = [[n for n in re.findall(r'\{\{css:([^}]+)\}\}', repo.text('%s/pages/%s.html' % (pieces.RECORD, slug)))] for slug in manifest['birds']
                if repo.has('%s/pages/%s.html' % (pieces.RECORD, slug))]
        try:
            if css != pieces.site_css(repo.sheets(), used):
                self.wrong('markup', '%s is not what the pages’ own style sheets give' % pieces.PART_CSS)
        except Refused as e:
            self.wrong('markup', 'the pages’ style sheets cannot be made into the site’s (%s)' % e)
        reach = [s for s in strokes(css) if re.search(r'rangemap|rm-|coast|land|over|\.mk|map', s)]
        if [s for s in reach if '.mk' not in s and re.sub(r'^%s\S* ' % pieces.HOST, '', s) != '.rm-b .coast path']:
            self.wrong('map', 'the style sheet the site serves draws a stroke on more than the coast')
        if re.search(r'prefers-color-scheme|@import|url\(|expression', css):
            self.wrong('markup', 'the style sheet the site serves holds a dark theme, or asks for a file')
        if any(not s.startswith(pieces.HOST) for sel, _ in re.findall(r'([^{}@]+)\{([^{}]*)\}', css.split('*/', 1)[-1]) for s in pieces._selectors(sel) if s.strip()):
            self.wrong('markup', 'a rule of the style sheet the site serves reaches outside the part')
        # every list and text that was taken in, the build's working lists among them (the tools' own code names folders
        # of a machine where it says what it refuses, and is not read for this). A text whose bytes were searched before in
        # this process, by the sum files() took of them in this run, is not read again (SEARCHED). Any other is read and
        # searched, and what was found is kept under the sum of the very bytes that were searched, once they were read as
        # UTF-8: a text that cannot be read stops the run, every time. The two names are let off after that, as before.
        for rel in sorted(manifest['files']):
            if rel.endswith(('.json', '.tsv', '.txt', '.md', '.html', '.css', '.svg', '.sha256')) and repo.has(rel):    # one that is missing is named above
                sum_ = self.sums.get(rel)
                if sum_ not in SEARCHED:
                    data = repo.bytes(rel)
                    text = data.decode('utf-8')
                    m = MACHINE.search(text)
                    sum_ = sha256(data)
                    SEARCHED[sum_] = text[max(0, m.start() - 30):m.end() + 30] if m else None
                found = SEARCHED[sum_]
                if found is not None and rel not in (pieces.BUILD + '/README.md', pieces.BUILD + '/README-SECTIONS.md'):
                    self.wrong('path', '%s holds a path of a machine: “%s”' % (rel, found))

    def run(self, only=None):
        manifest = self.files()
        if manifest is None:
            return self.said
        cards = {}
        for rel in CARDS:
            for card in self.repo.json(rel):
                cards.setdefault(card['Scientific name'], card)
        readings = self.readings()
        # the pages' own list, and the words that a line of an open data set brings onto a page (pieces.approved_words)
        approved = set(self.repo.text(pieces.LABELS).split('\n')) | set(self.repo.approved_words())
        with tempfile.TemporaryDirectory(prefix='bird-side-check-') as folder:
            for slug in manifest['birds']:
                if only and slug not in only:
                    continue
                self.bird(slug, manifest, folder, cards, readings, approved)
        self.shared(manifest)
        return self.said


def problems(repo=None, only=None):
    """[(kind, what is wrong)] for the repository, or for a copy of it changed in memory."""
    return Check(repo).run(only)


def pages_in(folder, repo=None):
    """Writes every page, put together from the repository's pieces, into a folder; gives the slugs."""
    check = Check(repo)
    manifest = check.repo.json(pieces.MANIFEST)
    for slug in manifest['birds']:
        with open(os.path.join(folder, slug + '.html'), 'w', encoding='utf-8', newline='') as f:
            f.write(check.page(slug)[1])
    return manifest['birds']


# The build's own tests that need no pinned source. One test of the borders reads Natural Earth's layer of disputed
# areas (NATURAL_EARTH_DIR); without the layer it is left out here and said so, and with-sources.py runs it.
# A test that skips itself is named with its reason, so that "3 skipped" is not left for a reader to work out.
NEEDS_THE_LAYERS = 'test_the_list_names_every_piece_of_the_1_50m_layer'
# The tests of the pages' maps that draw a page in a browser are not run here: the check starts none.
NO_BROWSER_HERE = ('PAGE_MAPS_NO_BROWSER is set', 'needs a browser, which this check does not start; the site’s browser tests take a picture of every map '
                   'as it stands in the site’s page and hand it to the same measure (scripts/bird-side/site-maps.py, e2e/bird-side.spec.ts)')
RUNNER = r'''
import os, sys, unittest
tools, name, leave = sys.argv[1], sys.argv[2], [n for n in sys.argv[3:] if n]
sys.path.insert(0, tools)
module = __import__(name)
def flat(suite):
    for t in suite:
        if isinstance(t, unittest.TestSuite):
            yield from flat(t)
        else:
            yield t
suite = unittest.TestSuite(t for t in flat(unittest.defaultTestLoader.loadTestsFromModule(module)) if t._testMethodName not in leave)
result = unittest.TextTestRunner(verbosity=0, stream=sys.stdout).run(suite)
print('RAN %d SKIPPED %d' % (result.testsRun, len(result.skipped)))
for test, why in result.skipped:
    print('SKIPPED %s: %s' % (getattr(test, '_testMethodName', None) or str(test), ' '.join(str(why).split())))
sys.exit(0 if result.wasSuccessful() else 1)
'''


def build_tests():
    """Runs the build's tests of the map on the repository. Gives (the lines to print, whether all passed)."""
    said, ok = [], True
    layers = os.environ.get('NATURAL_EARTH_DIR')
    with tempfile.TemporaryDirectory(prefix='bird-side-pages-') as folder:
        pages_in(folder)
        env = dict(os.environ, PAGE_MAPS_NO_BROWSER='1', PAGE_MAPS_PAGES=folder, MAP_BIRDS=os.path.join(pieces.REPO, *(pieces.RECORD + '/map').split('/')),
                   BIRD_MAP_DIR=os.path.join(pieces.REPO, *pieces.MAP.split('/')), PYTHONDONTWRITEBYTECODE='1')
        for name, leave, what in (('test_map', '', 'the rule of the map'), ('test_page_maps', '', 'the maps of the pages, without a browser'),
                                  ('test_borders', '' if layers else NEEDS_THE_LAYERS, 'the borders of the base')):
            done = subprocess.run([sys.executable, '-I', '-B', '-c', RUNNER, BUILD_TOOLS, name, leave], env=env, cwd=folder,
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
            ran = re.search(r'RAN (\d+) SKIPPED (\d+)', done.stdout)
            said.append('  build/tools/%s.py (%s): %s%s' % (name, what, ('%s tests, %s skipped' % ran.groups()) if ran else 'did not run',
                                                           '' if done.returncode == 0 else ' — FAILED'))
            for test, why in re.findall(r'^SKIPPED ([^:\n]+): (.*)$', done.stdout, re.M):
                said.append('    skipped: %s (%s)' % (test, NO_BROWSER_HERE[1] if why == NO_BROWSER_HERE[0] else why))
            if leave:
                said.append('    left out: %s, which reads Natural Earth’s layers (NATURAL_EARTH_DIR); scripts/bird-side/with-sources.py runs it' % leave)
            if done.returncode != 0:
                ok = False
                said += ['    ' + line for line in done.stdout.split('\n')[-60:]]
    return said, ok


def main(argv):
    if '--pages' in argv:
        # The pages as they were handed over, put together from the repository's pieces: for a browser test that
        # holds the part on the site to the page that was read and passed. Each is the page by its SHA-256, or none is written.
        # With birds named after the folder (by their files' names, as the index has them) only their pages are
        # written: a page is some 0.9 MB, and a test that needs ten of them should not be handed every one.
        folder = argv[argv.index('--pages') + 1] if argv.index('--pages') + 1 < len(argv) else ''
        if not os.path.isdir(folder):
            print('check: --pages needs a folder that is there')
            return 2
        check = Check()
        manifest = check.repo.json(pieces.MANIFEST)
        asked = [a for a in argv[argv.index('--pages') + 2:] if not a.startswith('--')]
        unknown = [slug for slug in asked if slug not in manifest['birds']]
        if unknown:
            print('check: --pages was asked for birds that have no page here: %s' % ', '.join(unknown))
            return 2
        made = {slug: check.page(slug)[1].encode('utf-8') for slug in (asked or manifest['birds'])}
        differ = [slug for slug, data in made.items() if sha256(data) != manifest['pages'][slug]['sha256']]
        if differ:
            print('check: these pages do not come back from the repository’s pieces as they were handed over: %s' % ', '.join(differ))
            return 1
        for slug, data in made.items():
            with open(os.path.join(folder, slug + '.html'), 'wb') as f:
                f.write(data)
        print('check: wrote %s as they were handed over' % ('the %d pages' % len(made) if not asked else '%d of the %d pages' % (len(made), len(manifest['birds']))))
        return 0
    only = [argv[i + 1] for i, a in enumerate(argv) if a == '--only' and i + 1 < len(argv)]
    said = problems(only=only or None)
    if said:
        print('check: %d things are wrong.' % len(said))
        for kind, words in said[:200]:
            print('  [%s] %s' % (kind, words))
        if len(said) > 200:
            print('  … and %d more' % (len(said) - 200))
    else:
        manifest = pieces.Repo().json(pieces.MANIFEST)
        print('check: %d birds; every page is the page that was taken in, and every text of it has its line of the record.' % len(only or manifest['birds']))
    ok = True
    if not only and '--no-build-tests' not in argv:
        lines, ok = build_tests()
        print('The build’s own tests that need no pinned source:')
        print('\n'.join(lines))
    return 1 if said or not ok else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
