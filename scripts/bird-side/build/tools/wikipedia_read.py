#!/usr/bin/env python3
"""wikipedia_read.py: what a pinned copy of a Wikipedia article says, sentence by sentence.

    python3 -I wikipedia_read.py <article.html>            prints the reading as JSON
    read(path) -> {'title', 'revision', 'last_edited', 'licence', 'permalink', 'sections': [...], 'sentences': {id: {...}}}

The copy is the article's page as en.wikipedia.org serves it under /wiki/<Title> (the one form its robots.txt
leaves open to a polite reader: /api/ and /w/ are closed). The page names its own revision ("wgRevisionId") and
carries the licence line of its footer; both are read from the bytes, never typed.

Only the running text is read as sentences: the paragraphs (<p>) of the article body, each under the heading it
stands below. The box of the species, tables, captions, lists, notes and the reference list are not read as
sentences, and no line of a page may cite them. They are not out of sight, though: rest(path) gives what the article
shows outside its running text (every item of a list, every row of a table, every caption, every row of the box),
each under its heading, so that a note that says a thing was "not found" can be held against the whole article
and not against its sentences alone. Marks of
footnotes, "citation needed" marks and hidden text are dropped; every other word stays as it stands. A
paragraph is cut into sentences at a full stop, question mark or exclamation mark that is followed by a space
and a capital letter, a digit or an opening quote, but not after an abbreviation or a single letter ("F.
peregrinus", "c. 1950").

A sentence's id is <section id>/p<paragraph>/s<sentence>, counted from 1 inside the section; the lead is
section "lead". Standard library only. No request.
"""
import html.parser
import json
import re
import sys

ABBREVIATIONS = {'c', 'ca', 'cf', 'e.g', 'i.e', 'etc', 'subsp', 'ssp', 'sp', 'spp', 'var', 'st', 'dr', 'mr', 'mrs', 'jr', 'no', 'vs', 'approx',
                 'est', 'fig', 'vol', 'pp', 'p', 'ft', 'in', 'oz', 'lb', 'mi', 'mph', 'km/h', 'u.s', 'a.m', 'p.m', 'f. p', 'al'}
SKIP_CLASSES = ('reference', 'mw-editsection', 'noprint', 'Inline-Template', 'mw-cite-backlink', 'reflist', 'navbox', 'infobox', 'thumb',
                'hatnote', 'shortdescription', 'mw-empty-elt', 'metadata', 'sistersitebox', 'side-box', 'ambox', 'gallery', 'toc',
                'biota', 'refbegin', 'printfooter', 'catlinks', 'mw-references-wrap', 'IPA', 'ext-phonos', 'listen')
VOID = {'br', 'img', 'hr', 'meta', 'link', 'input', 'wbr', 'source', 'area', 'col', 'embed', 'track', 'param', 'base'}


class _Reader(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []            # (tag, skipped?) of every open element inside the article body
        self.inside = 0            # depth inside div.mw-parser-output (0: outside)
        self.skip = 0              # depth of a skipped element
        self.section = {'id': 'lead', 'heading': '', 'level': 1}
        self.sections = [dict(self.section, paragraphs=[])]
        self.para = None           # the text of the <p> being read
        self.heading = None        # the text of the heading being read

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get('class') or '').split()
        if not self.inside:
            if tag == 'div' and 'mw-parser-output' in cls:
                self.inside = 1
            return
        if tag in VOID:
            if tag == 'br' and self.para is not None and not self.skip:
                self.para.append(' ')
            return
        self.inside += 1
        hidden = 'display:none' in (a.get('style') or '').replace(' ', '')
        skipped = bool(self.skip) or tag in ('style', 'script', 'sup', 'table', 'figure', 'figcaption', 'ul', 'ol', 'dl', 'math') \
            or hidden or any(c.startswith(k) or c == k for c in cls for k in SKIP_CLASSES)
        self.stack.append((tag, skipped))
        if skipped:
            self.skip += 1
            return
        if tag in ('h2', 'h3', 'h4'):
            self.heading = []
            self.section = {'id': a.get('id') or '', 'heading': '', 'level': int(tag[1])}
        elif tag == 'p' and self.para is None:
            self.para = []

    def handle_startendtag(self, tag, attrs):
        if tag not in VOID:
            self.handle_starttag(tag, attrs)
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if not self.inside or tag in VOID:
            return
        # close up to the matching open element (the article's markup is well formed; a stray end tag is ignored)
        if not any(t == tag for t, _ in self.stack):
            if tag == 'div' and not self.stack:
                self.inside = 0
            return
        while self.stack:
            t, skipped = self.stack.pop()
            self.inside -= 1
            if skipped:
                self.skip -= 1
            if t == tag:
                break
        if self.skip:
            return
        if tag in ('h2', 'h3', 'h4') and self.heading is not None:
            self.section['heading'] = _clean(''.join(self.heading))
            self.sections.append(dict(self.section, paragraphs=[]))
            self.heading = None
        elif tag == 'p' and self.para is not None:
            text = _clean(''.join(self.para))
            if text:
                self.sections[-1]['paragraphs'].append(text)
            self.para = None

    def handle_data(self, data):
        if not self.inside or self.skip:
            return
        if self.heading is not None:
            self.heading.append(data)
        elif self.para is not None:
            self.para.append(data)


def _clean(text):
    text = text.replace(' ', ' ').replace('​', '').replace(' ', ' ').replace(' ', ' ')
    return re.sub(r'\s+', ' ', text).strip()


def sentences_of(paragraph):
    """The sentences of a paragraph, in their order; joined by one space they are the paragraph."""
    out, start = [], 0
    for m in re.finditer(r'[.!?]["”’)\]]*\s+(?=[A-Z0-9“"‘(\[])', paragraph):
        before = paragraph[start:m.start()]
        last = re.split(r'[\s(]', before)[-1].lower().strip('“"‘(')
        if paragraph[m.start()] == '.' and (last in ABBREVIATIONS or re.fullmatch(r'[a-z]', last) or re.fullmatch(r'([a-z]\.)+[a-z]', last)):
            continue
        out.append(paragraph[start:m.end()].strip())
        start = m.end()
    rest = paragraph[start:].strip()
    if rest:
        out.append(rest)
    return out


def read(path):
    with open(path, encoding='utf-8') as f:
        page = f.read()
    rev = re.search(r'"wgRevisionId":(\d+)', page)
    cur = re.search(r'"wgCurRevisionId":(\d+)', page)
    title = re.search(r'"wgTitle":"((?:[^"\\]|\\.)*)"', page)
    name = re.search(r'"wgPageName":"((?:[^"\\]|\\.)*)"', page)
    edited = re.search(r'<li id="footer-info-lastmod">(.*?)</li>', page, re.S)
    licence = re.search(r'<li id="footer-info-copyright">(.*?)</li>', page, re.S)
    if not (rev and title and name and licence):
        raise SystemExit('%s: this is not an article page as en.wikipedia.org serves it (no revision, title or licence line)' % path)
    strip = lambda s: _clean(html.parser.unescape(re.sub(r'<[^>]+>', '', s))) if hasattr(html.parser, 'unescape') else _clean(__import__('html').unescape(re.sub(r'<[^>]+>', '', s)))
    r = _Reader()
    r.feed(page)
    sections, sentences = [], {}
    for sec in r.sections:
        if not sec['paragraphs']:
            continue
        paras = []
        for pn, para in enumerate(sec['paragraphs'], 1):
            ss = sentences_of(para)
            ids = []
            for sn, s in enumerate(ss, 1):
                sid = '%s/p%d/s%d' % (sec['id'], pn, sn)
                sentences[sid] = {'text': s, 'section': sec['id'], 'heading': sec['heading'], 'paragraph': pn, 'sentence': sn}
                ids.append(sid)
            paras.append({'n': pn, 'text': para, 'sentences': ids})
        sections.append({'id': sec['id'], 'heading': sec['heading'], 'level': sec['level'], 'paragraphs': paras})
    revision = rev.group(1)
    page_name = json.loads('"%s"' % name.group(1))
    return {'title': json.loads('"%s"' % title.group(1)), 'page_name': page_name, 'revision': revision,
            'is_current_revision_at_fetch': bool(cur and cur.group(1) == revision),
            'last_edited': strip(edited.group(1)) if edited else '',
            'licence': strip(licence.group(1)),
            'permalink': 'https://en.wikipedia.org/w/index.php?title=%s&oldid=%s' % (page_name, revision),
            'sections': sections, 'sentences': sentences}


REST_SKIP = ('reference', 'mw-editsection', 'noprint', 'mw-cite-backlink', 'reflist', 'navbox', 'hatnote', 'shortdescription', 'mw-empty-elt',
             'metadata', 'sistersitebox', 'side-box', 'ambox', 'toc', 'refbegin', 'printfooter', 'catlinks', 'mw-references-wrap', 'references',
             'IPA', 'ext-phonos', 'listen', 'navbox-styles', 'authority-control', 'portalbox', 'taxonbar')


class _Rest(html.parser.HTMLParser):
    """What the article shows outside its paragraphs: items of lists, rows of tables (the species box among them), captions."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []            # (tag, skipped?, a unit of its own?) of every open element inside the article body
        self.inside = 0
        self.skip = 0
        self.heading = None
        self.section = {'id': 'lead', 'heading': ''}
        self.units = []            # the open units, innermost last: {'kind', 'text': []}
        self.out = []
        self.in_p = 0              # depth inside a <p> that stands in no unit: running text, read elsewhere

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get('class') or '').split()
        if not self.inside:
            if tag == 'div' and 'mw-parser-output' in cls:
                self.inside = 1
            return
        if tag in VOID:
            if tag == 'br' and self.units and not self.skip:
                self.units[-1]['text'].append(' ')
            return
        self.inside += 1
        hidden = 'display:none' in (a.get('style') or '').replace(' ', '')
        skipped = bool(self.skip) or tag in ('style', 'script', 'sup', 'math') or hidden or any(c.startswith(k) or c == k for c in cls for k in REST_SKIP)
        unit = None
        if not skipped:
            if tag in ('h2', 'h3', 'h4') and not self.units:
                self.heading = []
                self.section = {'id': a.get('id') or '', 'heading': ''}
            elif tag in ('li', 'dd', 'dt'):
                unit = 'list'
            elif tag == 'tr':
                unit = 'box' if any('infobox' in c or 'biota' in c for t, _, _, c in self.stack if t == 'table') else 'table'
            elif tag in ('figcaption', 'caption') or 'thumbcaption' in cls or 'gallerytext' in cls:
                unit = 'caption'
            elif tag == 'p' and not self.units:
                self.in_p += 1
        self.stack.append((tag, skipped, unit, cls))
        if skipped:
            self.skip += 1
        elif unit:
            self.units.append({'kind': unit, 'text': [], 'section': dict(self.section)})

    def handle_startendtag(self, tag, attrs):
        if tag not in VOID:
            self.handle_starttag(tag, attrs)
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if not self.inside or tag in VOID:
            return
        if not any(t == tag for t, _, _, _ in self.stack):
            if tag == 'div' and not self.stack:
                self.inside = 0
            return
        while self.stack:
            t, skipped, unit, _ = self.stack.pop()
            self.inside -= 1
            if skipped:
                self.skip -= 1
            elif unit:
                u = self.units.pop()
                text = _clean(''.join(u['text']))
                if text:
                    self.out.append({'kind': u['kind'], 'section': u['section']['id'], 'heading': u['section']['heading'], 'text': text})
                if self.units:                       # a list inside a row, a row inside an item: the outer unit has the words too
                    self.units[-1]['text'].append(' ' + text + ' ')
            elif t == 'p' and self.in_p and not self.units:
                self.in_p -= 1
            if t in ('td', 'th') and self.units and not skipped:
                self.units[-1]['text'].append(' | ')
            if t == tag:
                break
        if tag in ('h2', 'h3', 'h4') and self.heading is not None and not self.skip:
            self.section['heading'] = _clean(''.join(self.heading))
            self.heading = None

    def handle_data(self, data):
        if not self.inside or self.skip:
            return
        if self.heading is not None:
            self.heading.append(data)
        elif self.units:
            self.units[-1]['text'].append(data)


def rest(path):
    """What the pinned article shows outside its running text, in the order of the page: [{'kind': 'list' | 'table' | 'box' |
    'caption', 'section', 'heading', 'text'}]. Not sentences, and not cited by any line of a page: read by whoever must say
    that the article does not have a thing."""
    with open(path, encoding='utf-8') as f:
        page = f.read()
    r = _Rest()
    r.feed(page)
    return r.out


if __name__ == '__main__':
    json.dump(read(sys.argv[1]), sys.stdout, indent=1, ensure_ascii=False)
    sys.stdout.write('\n')
