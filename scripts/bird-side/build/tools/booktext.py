#!/usr/bin/env python3
"""booktext.py: the scanned books as pages of lines, read from the files in the sources folder.

    python3 -I booktext.py                  lists the books and checks every file against sources.json
    python3 -I booktext.py coues1903-2 76   prints one scanned page (leaf 76) line by line

The text layer of a book is the Internet Archive's `<item>_djvu.xml`: one OBJECT per scanned page, its
lines, its words and where each word sits on the page. The page a reader sees as "n75" is the 76th of the
pages that the item's `_scandata.xml` marks as shown; the printed page number is the one that file gives
for the leaf (and is read again on the picture of the page before anything is quoted from it). An item
without a `_scandata.xml` has the Archive's list of page numbers in its place (`_page_numbers.json`).

Nothing here makes a request. Every outside file is listed in sources.json with its address, its sha256,
its size and the time it was fetched (SOURCES.md prints the list). The files themselves are not kept with
the tools: they lie in the sources folder, `../sources/` or the folder named in the environment variable
BIRD_SIDE_SOURCES, under the names sources.json gives them. A file is read only when its sha256 is the
listed one, so everything the tools prove is proved against the listed files and no others.
"""
import gzip
import hashlib
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lists  # noqa: E402  (every list is the shared one with the files added to it: lists.py)

SOURCES = os.environ.get('BIRD_SIDE_SOURCES') or os.path.join(os.path.dirname(HERE), 'sources')
# parsed pages, made on first use; can be deleted. BIRD_BOOK_INDEX names another folder for them (a run that may write nothing into the build)
INDEX = os.environ.get('BIRD_BOOK_INDEX') or os.path.join(HERE, '.index')
_LISTED = None
_CHECKED = {}


class SourceError(SystemExit):
    """A file the tools were about to read is not in the sources folder, or is not the listed file."""


def books():
    """books.json with the volumes and the page pictures that later birds added (lists.py)."""
    return lists.books()


def listed():
    """sources.json with the files that later birds added (lists.py): {name in the sources folder: {url, sha256,
    bytes, fetched, kind}}."""
    return lists.sources()


def source_path(rel):
    return os.path.join(SOURCES, rel)


def source_state(rel):
    """'ok' when the file lies in the sources folder and is the one sources.json lists (same sha256);
    otherwise what is wrong with it. Each file is hashed once per run."""
    if rel not in _CHECKED:
        path = source_path(rel)
        if rel not in listed():
            _CHECKED[rel] = 'not listed in sources.json'
        elif not os.path.exists(path):
            _CHECKED[rel] = 'not in the sources folder (%s)' % SOURCES
        elif sha256(path) != listed()[rel]['sha256']:
            _CHECKED[rel] = 'is not the listed file: its sha256 is not the one in sources.json'
        else:
            _CHECKED[rel] = 'ok'
    return _CHECKED[rel]


def source_file(rel):
    """The path of a listed file, or a stop: nothing is read from a file that is not the listed one."""
    state = source_state(rel)
    if state != 'ok':
        raise SourceError('%s: %s' % (rel, state))
    return source_path(rel)


def _leaf_of(name):
    m = re.search(r'_(\d{4})\.djvu$', name)
    return int(m.group(1)) if m else None


def leaves_named(path):
    """Whether every leaf of a leaf file carries its number in its name (`…_0004.djvu`): then a leaf's number is its
    own, and not its place in the file."""
    with open(path, encoding='utf-8', errors='replace') as f:
        found = re.findall(r'<PARAM\s+name="PAGE"\s+value="([^"]*)"', f.read())
    return bool(found) and all(_leaf_of(n) is not None for n in found)


def parse_djvu(path):
    """{leaf: {'w': width, 'h': height, 'lines': [[text, left, top, right, bottom], ...]}}"""
    pages = {}
    leaf = None
    page = None
    seen = 0
    for event, el in ET.iterparse(path, events=('start', 'end')):
        if event == 'start' and el.tag == 'OBJECT':
            page = {'w': int(el.get('width') or 0), 'h': int(el.get('height') or 0), 'lines': []}
            leaf = None
            seen += 1
        elif event == 'end' and el.tag == 'PARAM' and el.get('name') == 'PAGE':
            leaf = _leaf_of(el.get('value') or '')
        elif event == 'end' and el.tag == 'LINE':
            words, box = [], None
            for w in el.iter('WORD'):
                text = (w.text or '').strip()
                if not text:
                    continue
                words.append(text)
                c = [int(float(x)) for x in (w.get('coords') or '0,0,0,0').split(',')[:4]]
                left, bottom, right, top = c           # DjVu XML order: left, bottom, right, top
                if top > bottom:
                    top, bottom = bottom, top
                box = [left, top, right, bottom] if box is None else [
                    min(box[0], left), min(box[1], top), max(box[2], right), max(box[3], bottom)]
            if words:
                page['lines'].append([' '.join(words)] + box)
        elif event == 'end' and el.tag == 'OBJECT':
            if leaf is None:
                leaf = seen - 1                        # items without a leaf number in the file name
            pages[leaf] = page
            el.clear()
    return pages


def parse_scandata(path):
    """{leaf: {'shown': bool, 'printed': '596' or '', 'type': 'Normal'}} and the list of shown leaves in order.

    An item that has no `_scandata.xml` (the record lists none) is read from the Archive's own list of page numbers,
    `<item>_page_numbers.json`: the printed number is the one the Archive read by machine on the page ('' where it
    read none). The list does not say which leaves the reader shows, and may leave a leaf out: the shown leaves of
    such a volume are the leaves its leaf file holds (Book.leaves). A number of that list is a guess of a machine:
    the reader of the picture reads the number again, and where it is another the data file says
    `page_from: "read on the picture"` (proof.py, rule 3)."""
    if path.endswith('.json'):
        with open(path, encoding='utf-8') as f:
            doc = json.load(f)
        return {int(p['leafNum']): {'shown': True, 'printed': str(p.get('pageNumber') or ''), 'type': ''} for p in doc['pages']}
    with open(path, encoding='utf-8', errors='replace') as f:
        text = f.read()
    leaves = {}
    for m in re.finditer(r'<page leafNum="(\d+)">(.*?)</page>', text, flags=re.S):
        body = m.group(2)
        shown = re.search(r'<addToAccessFormats>\s*(\w+)', body)
        number = re.search(r'<pageNumber>\s*([^<\s]*)', body)
        kind = re.search(r'<pageType>\s*([^<]*)', body)
        leaves[int(m.group(1))] = {
            'shown': (shown.group(1).lower() == 'true') if shown else True,
            'printed': number.group(1) if number else '',
            'type': kind.group(1).strip() if kind else ''}
    return leaves


class Book:
    def __init__(self, book_id):
        self.id = book_id
        self.meta = books()[book_id]
        self._pages = None
        self._leaves = None

    @property
    def pages(self):
        if self._pages is None:
            os.makedirs(INDEX, exist_ok=True)
            src = source_file(self.meta['text_file'])
            stamp = '%s-%s' % (self.id, listed()[self.meta['text_file']]['sha256'][:16])
            idx = os.path.join(INDEX, stamp + '.json.gz')
            if os.path.exists(idx):
                with gzip.open(idx, 'rt', encoding='utf-8') as f:
                    self._pages = {int(k): v for k, v in json.load(f).items()}
            else:
                self._pages = parse_djvu(src)
                with gzip.open(idx, 'wt', encoding='utf-8') as f:
                    json.dump(self._pages, f, ensure_ascii=False)
        return self._pages

    @property
    def leaves(self):
        if self._leaves is None:
            path = source_file(self.meta['scandata_file'])
            leaves = parse_scandata(path)
            if path.endswith('.json'):
                # The Archive's list of page numbers says nothing of which leaves the reader shows, and an older list
                # leaves a leaf out. The leaves the reader shows are the ones the leaf file holds (as in every volume
                # that has scan data): a picture's number is counted among those.
                leaves = {leaf: leaves.get(leaf, {'shown': True, 'printed': '', 'type': ''}) for leaf in sorted(self.pages)}
            self._leaves = leaves
        return self._leaves

    def shown(self):
        return [n for n in sorted(self.leaves) if self.leaves[n]['shown']]

    def n_index(self, leaf):
        """The number in the address of the page's picture: its place among the pages that are shown."""
        return self.shown().index(leaf)

    def leaf_of_n(self, n):
        return self.shown()[n]

    def printed(self, leaf):
        return self.leaves.get(leaf, {}).get('printed', '')

    def leaf_of_printed(self, printed):
        return [n for n in self.shown() if self.leaves[n]['printed'] == str(printed)]

    def lines(self, leaf):
        return self.pages.get(leaf, {'lines': []})['lines']

    def size(self, leaf):
        p = self.pages[leaf]
        return p['w'], p['h']

    def scan_url(self, leaf):
        """The address of the page's picture, 1200 px wide, on the data host books.json has for the item: one of
        those the item's record names (the record names several, and which comes first changes between requests)."""
        m = self.meta
        return ('https://%s/BookReader/BookReaderImages.php?id=%s&itemPath=%s&server=%s&page=n%d_w1200.jpg'
                % (m['server'], m['item'], m['dir'].replace('/', '%2F'), m['server'], self.n_index(leaf)))

    def reader_url(self, leaf):
        """The address a person opens to see the page in the Archive's book reader."""
        return 'https://archive.org/details/%s/page/n%d/mode/1up' % (self.meta['item'], self.n_index(leaf))

    def scan_name(self, leaf):
        """The name the page's picture has in the sources folder (whether or not it is there)."""
        return '%s/n%d_w1200.jpg' % (self.meta['item'], self.n_index(leaf))

    def scan_file(self, leaf):
        """The picture of the page in the sources folder, or None when it is not among the sources or is
        not the listed file."""
        rel = self.meta.get('scans', {}).get(str(leaf))
        if rel and source_state(rel) == 'ok':
            return source_path(rel)
        return None


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def main():
    if len(sys.argv) >= 3:
        book = Book(sys.argv[1])
        leaf = int(sys.argv[2])
        print('%s leaf %d, picture n%d, printed page "%s", %d lines' % (
            book.id, leaf, book.n_index(leaf), book.printed(leaf), len(book.lines(leaf))))
        for i, line in enumerate(book.lines(leaf)):
            print('%3d  %s' % (i, line[0]))
        return
    ok = True
    for book_id, meta in books().items():
        for key in ('text_file', 'scandata_file', 'record_file'):
            state = source_state(meta[key])
            ok = ok and state == 'ok'
            print('%-14s %-13s %-3s %s%s' % (book_id, key, 'ok' if state == 'ok' else 'NO', meta[key], '' if state == 'ok' else ': ' + state))
        bad = [rel for rel in meta.get('scans', {}).values() if source_state(rel) != 'ok']
        ok = ok and not bad
        for rel in bad:
            print('%-14s %-13s NO  %s: %s' % (book_id, 'page picture', rel, source_state(rel)))
        book = Book(book_id)
        print('%-14s %d scanned pages with text, %d shown, %d page pictures among the sources' % (
            book_id, len(book.pages), len(book.shown()), len(meta.get('scans', {}))))
    print('sources folder: %s; %d files listed in sources.json' % (SOURCES, len(listed())))
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
