#!/usr/bin/env python3
"""sections_handover.py <folder>: what a folder that is handed over holds of Wikipedia's words, and of a machine's paths.

Reads every text file under the folder (pages, records, specs, tools, reports) but the pinned articles themselves
(<any>/sources/sections/wikipedia/*.html), and looks in each for

  sentences   every sentence of five words or more of every pinned article, word after word (letters and digits, lower
              case, marks dropped: tools/overlap.py). None may stand whole in a file, with one exception: the words of a
              block that a page shows as Wikipedia's own (one sentence or less, marked CC BY-SA 4.0), where the page, its
              record or its spec says what the page shows. The blocks are read in FACTS.tsv of the folder (kind wpq).
              And one thing is no sentence standing whole: a short sentence (fewer than eight words) with whose words a
              longer line merely begins (an article's sentence of six words on where a bird nests, and in a file
              a line of another bird that begins with the same six words and goes on: “… or rocks that it did not
              make itself, …”). The line is held
              to that form: the words begin a line (the head of a string, or after a sentence's end), and the line
              goes on with a further word before any mark that ends a sentence. Each such place is printed
              (“BEGINS”) and counted. The same words followed by a full stop, or standing inside a line, are the
              sentence, whole, as before.
              And since the eleventh build (answered on 16 Dec 2026): a sentence of five, six or seven words of ANOTHER
              bird's article is no finding where it stands in a line of a page's own wording that a second reader has
              read, and the page's record of plain sentences says "true" on the line's present words and ground
              (tools/sections_plain.py, let_through: the one function that this check and the checker's test of the
              record both ask; it says what a line is, how its key is made and which places follow a line). Each such
              place is printed (“PLAIN”) and counted. From eight words on, for a sentence of the page's own bird's
              article, and wherever no such reading stands, a sentence is named as before. A longer line that begins
              with a short sentence is printed “BEGINS” as before, whatever the record says.
  rows        how many words of the file stand in rows of five words or more that a sentence has too, and the longest
              such row: a count, for the report (a figure as its sentence writes it, a row of lands' names, a title
              that a book or Wikidata shares with the article).
  paths       a path of a machine (a folder under /home, /local, /fast, /tmp or /Users, where a path begins), and any
              pattern of the file NOT_ON_A_PAGE names. Not looked at for paths: the pinned files of others under a folder
              "sources" (a book's text layer names the folders of the archive's own machines; those bytes are held by
              their SHA-256 and are not this build's to change), a part of a web address, the bare pattern in a test
              that looks for such paths, and the example a planted fault writes (/home/someone).
  archive     a file of a pinned data set: the archive a pin names, or a file out of it, by its SHA-256 (the pins are the
              files dataset/*.pin.json of this build and of every folder "dataset" under the folder). A page shows cells
              of such a file and names its release; the file itself is never handed over. It may lie under a folder
              "sources", with the other pinned files, and nowhere else.

Not read at all: the pinned text layers of books (a file of the Archive's, …_djvu.xml or …_djvu.txt, under a folder
"sources"). A book that was printed before an article was written holds no copy of the article; where the two share a
sentence, the article has the book's. The record's first line says how many were left out.

HANDOVER_NOT_READ=<file>[,<file>…] names files of the folder (by their path inside it) that are another's and are not
this build's to hand over or to change, such as a reviewer's notes laid beside the work: they are left out and the
record says so in its first lines.

Exit 1 when a sentence stands whole outside a block, a path is found, or a file of a pinned data set lies outside a
folder "sources". Standard library only. No request.
"""
import csv
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import overlap  # noqa: E402
import sections_plain  # noqa: E402
import wikipedia_read  # noqa: E402

SHORT = overlap.IN_ORDER_FROM        # a sentence of fewer words is short: the measure under which the build holds a line to no order of words either
WORD = re.compile(r"\d[\d,.]*\d|\d|[a-zà-ÿāēīōū]+(?:'[a-z]+)?")       # a word, as tools/overlap.py cuts it
BEFORE_A_LINE = re.compile(r'[.!?…]["”’\')\]]*\s+$|["“>\t\n]\s*$')           # what stands before the first word of a line: a sentence's end, the head of a string, of a cell, of a tag's text
GOES_ON = re.compile(r'^[ ,;:–—-]* ?$')                                 # what stands between the last word and the next where the line goes on


def begins_a_longer_line(text, i, n):
    """Do the n words from the i-th word of this text begin a line that goes on? `text` as overlap.words() takes it."""
    t = text.lower().replace('’', "'").replace('‑', '-')
    found = list(WORD.finditer(t))
    if i + n >= len(found):
        return False                                   # nothing follows: the words are the line
    before = t[found[i - 1].end() if i else 0:found[i].start()]
    after = t[found[i + n - 1].end():found[i + n].start()]
    return (i == 0 or bool(BEFORE_A_LINE.search(before))) and bool(GOES_ON.match(after))


TEXT = ('.html', '.htm', '.tsv', '.json', '.md', '.txt', '.py', '.css', '.mjs', '.js', '.svg', '.sh', '.csv', '.xml', '.yml', '.yaml', '.toml', '.cfg', '.ini')
FROM = 5
PATHS = [r'(?<![\w.:/-])/(?:home|local|fast|tmp|Users)/(?!someone\b)\w',       # where a path begins, with a folder after it
         r'file://(?:localhost)?/(?:home|local|fast|tmp|Users)/\w']            # and the same as the address of a file


def a_books_text_layer(rel):
    """A pinned text layer of a book: a file of the Archive's (…_djvu.xml, …_djvu.txt) under a folder "sources"."""
    parts = rel.replace(os.sep, '/').split('/')
    return 'sources' in parts[:-1] and parts[-1].endswith(('_djvu.xml', '_djvu.txt'))


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def of_a_data_set(top):
    """{SHA-256: (bytes, what the file is)} of the files of a pinned data set: the archive each pin names, and every
    file in it. The pins: dataset/*.pin.json of this build, and of every folder "dataset" under the folder."""
    folders = [os.path.join(os.path.dirname(HERE), 'dataset')] + sorted(f for f, _, _ in os.walk(top) if os.path.basename(f) == 'dataset')
    out = {}
    for folder in folders:
        for n in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            if not n.endswith('.pin.json'):
                continue
            with open(os.path.join(folder, n), encoding='utf-8') as f:
                pin = json.load(f)
            out[pin['file']['sha256']] = (pin['file']['bytes'], 'the pinned archive of %s (%s)' % (pin['name'], pin['file']['url'].rsplit('/', 1)[1]))
            for member, m in sorted(pin.get('members', {}).items()):
                out[m['sha256']] = (m['bytes'], '“%s” out of the pinned archive of %s' % (member, pin['name']))
    return out


def archives_in(top):
    """[(the file, what it is)]: every file under the folder, outside a folder "sources", that is a file of a pinned data set."""
    held = of_a_data_set(top)
    sizes, out = {b for b, _ in held.values()}, []
    for folder, dirs, names in os.walk(top):
        dirs.sort()
        if 'sources' in os.path.relpath(folder, top).split(os.sep):
            continue
        for n in sorted(names):
            path = os.path.join(folder, n)
            if os.path.isfile(path) and os.path.getsize(path) in sizes and sha256_of(path) in held:
                out.append((os.path.relpath(path, top), held[sha256_of(path)][1]))
    return out


def main(top):
    top = os.path.abspath(top)
    archives = archives_in(top)                    # looked for first: a folder with such a file is refused even where it holds no pinned article
    for rel, what in archives:
        print('ARCHIVE   %s is %s: a data set’s file is never handed over. It may lie under a folder “sources” and nowhere else; take it out' % (rel, what))
    pinned = []
    for folder, _, names in os.walk(top):
        if folder.replace(os.sep, '/').endswith('sources/sections/wikipedia'):
            pinned += [os.path.join(folder, n) for n in sorted(names) if n.endswith('.html')]
    if not pinned:
        raise SystemExit('no pinned article under %s%s' % (top, '; %d files of a pinned data set outside “sources”' % len(archives) if archives else ''))
    starts, rows_of = {}, set()
    for path in pinned:
        for sid, v in wikipedia_read.read(path)['sentences'].items():
            w = overlap.words(v['text'])
            rows_of.update(tuple(w[i:i + FROM]) for i in range(len(w) - FROM + 1))
            if len(w) >= FROM:
                starts.setdefault(tuple(w[:FROM]), []).append((os.path.basename(path)[:-5], sid, w))
    blocks = []
    for folder, _, names in os.walk(top):
        for n in names:
            if n == 'FACTS.tsv':
                with open(os.path.join(folder, n), encoding='utf-8', newline='') as f:
                    blocks += [' '.join(overlap.words(r['shown'])) for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE) if r.get('kind') == 'wpq']
    more = os.environ.get('NOT_ON_A_PAGE')
    patterns = PATHS + ([l.strip() for l in open(more, encoding='utf-8') if l.strip() and not l.startswith('#')] if more else [])
    not_wanted = re.compile('|'.join(patterns), re.I)
    files = whole = with_paths = layers = begins = plain = 0
    per = []
    not_read = [x.strip() for x in os.environ.get('HANDOVER_NOT_READ', '').split(',') if x.strip()]
    for rel in not_read:
        print('NOT READ  %s (another’s file, named by HANDOVER_NOT_READ)%s' % (rel, '' if os.path.exists(os.path.join(top, rel)) else ': no such file'))
    for folder, dirs, names in os.walk(top):
        dirs.sort()
        for n in sorted(names):
            path = os.path.join(folder, n)
            if path in pinned or not n.lower().endswith(TEXT) or os.path.relpath(path, top) in not_read:
                continue
            if a_books_text_layer(os.path.relpath(path, top)):
                layers += 1
                continue
            try:
                text = open(path, encoding='utf-8').read()
            except UnicodeDecodeError:
                continue
            files += 1
            rel = os.path.relpath(path, top)
            if n.lower().endswith(('.html', '.svg')):       # a page: without the fonts and pictures it carries as data
                text = re.sub(r'base64,[A-Za-z0-9+/=]+', ' ', text)
            w = overlap.words(text)
            marked = [False] * len(w)
            found = []                      # the sentences that stand whole in this file, in their order: (the first word, the article, the place, the words, does a longer line begin with them)
            for i in range(len(w) - FROM + 1):
                key = tuple(w[i:i + FROM])
                if key in rows_of:
                    marked[i:i + FROM] = [True] * FROM
                for art, sid, sw in starts.get(key, ()):
                    if w[i:i + len(sw)] == sw and not any(' '.join(sw) in b for b in blocks):
                        if len(sw) < SHORT and begins_a_longer_line(text, i, len(sw)):
                            found.append((i, art, sid, sw, True))
                            continue
                        found.append((i, art, sid, sw, False))
            asked = [f[:4] for f in found if not f[4]]
            read = iter(sections_plain.let_through(top, path, text, asked) if asked else ())       # the rule on a short sentence of another bird's article
            for i, art, sid, sw, goes_on in found:
                if goes_on:
                    begins += 1
                    print('BEGINS    %s: a longer line begins with the %d words of a short sentence of “%s” (%s) and goes on: “%s …”' % (
                        rel, len(sw), art, sid, ' '.join(w[i:i + len(sw) + 3])))
                    continue
                through = next(read)
                if through is not None:
                    plain += 1
                    print(through.said(rel))
                    continue
                whole += 1
                print('SENTENCE  %s holds a sentence of “%s” whole (%s): “%s …”' % (rel, art, sid, ' '.join(sw[:4])))
            longest = run = 0
            for m in marked + [False]:
                run = run + 1 if m else 0
                longest = max(longest, run)
            if sum(marked):
                per.append((sum(marked), longest, rel))
            if 'sources' in rel.split(os.sep):
                continue
            for m in not_wanted.finditer(text):
                with_paths += 1
                print('PATH      %s: “%s”' % (rel, text[max(0, m.start() - 30):m.end() + 30].replace('\n', ' ')))
    print('%d text files read under %s; %d pinned articles; %d blocks of Wikipedia’s own words let through; %d text layers of books under “sources” not read' % (
        files, os.path.basename(top), len(pinned), len(blocks), layers))
    print('sentences of Wikipedia’s standing whole outside a block: %d; paths of a machine or unwanted words: %d' % (whole, with_paths))
    if begins:
        print('longer lines that merely begin with the words of a short sentence (fewer than %d words), let through: %d' % (SHORT, begins))
    if plain:
        print('short sentences of another bird’s article (%d to %d words) in a line that a second reader has read “true”, let through: %d' % (FROM, SHORT - 1, plain))
    if archives:
        print('files of a pinned data set outside a folder “sources”: %d' % len(archives))
    print('files with words in rows of %d or more that a sentence of an article has too: %d (words, longest row, file):' % (FROM, len(per)))
    for n, longest, rel in sorted(per, reverse=True)[:int(os.environ.get('HANDOVER_SHOW', '25'))]:
        print('  %6d %4d  %s' % (n, longest, rel))
    return 1 if whole or with_paths or archives else 0


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    raise SystemExit(main(sys.argv[1]))
