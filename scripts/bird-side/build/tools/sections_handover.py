#!/usr/bin/env python3
"""sections_handover.py <folder>: what a folder that is handed over holds of Wikipedia's words, and of a machine's paths.

Reads every text file under the folder (pages, records, specs, tools, reports) but the pinned articles themselves
(<any>/sources/sections/wikipedia/*.html), and looks in each for

  sentences   every sentence of five words or more of every pinned article, word after word (letters and digits, lower
              case, marks dropped: tools/overlap.py). None may stand whole in a file, with one exception: the words of a
              block that a page shows as Wikipedia's own (one sentence or less, marked CC BY-SA 4.0), where the page, its
              record or its spec says what the page shows. The blocks are read in FACTS.tsv of the folder (kind wpq).
  rows        how many words of the file stand in rows of five words or more that a sentence has too, and the longest
              such row: a count, for the report (a figure as its sentence writes it, a row of lands' names, a title
              that a book or Wikidata shares with the article).
  paths       a path of a machine (a folder under /home, /local, /fast, /tmp or /Users, where a path begins), and any
              pattern of the file NOT_ON_A_PAGE names. Not looked at for paths: the pinned files of others under a folder
              "sources" (a book's text layer names the folders of the archive's own machines; those bytes are held by
              their SHA-256 and are not this build's to change), a part of a web address, the bare pattern in a test
              that looks for such paths, and the example a planted fault writes (/home/someone).

HANDOVER_NOT_READ=<file>[,<file>…] names files of the folder (by their path inside it) that are another's and are not
this build's to hand over or to change, such as a reviewer's notes laid beside the work: they are left out and the
record says so in its first lines.

Exit 1 when a sentence stands whole outside a block, or a path is found. Standard library only. No request.
"""
import csv
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import overlap  # noqa: E402
import wikipedia_read  # noqa: E402

TEXT = ('.html', '.htm', '.tsv', '.json', '.md', '.txt', '.py', '.css', '.mjs', '.js', '.svg', '.sh', '.csv', '.xml', '.yml', '.yaml', '.toml', '.cfg', '.ini')
FROM = 5
PATHS = [r'(?<![\w.:/-])/(?:home|local|fast|tmp|Users)/(?!someone\b)\w',       # where a path begins, with a folder after it
         r'file://(?:localhost)?/(?:home|local|fast|tmp|Users)/\w']            # and the same as the address of a file


def main(top):
    top = os.path.abspath(top)
    pinned = []
    for folder, _, names in os.walk(top):
        if folder.replace(os.sep, '/').endswith('sources/sections/wikipedia'):
            pinned += [os.path.join(folder, n) for n in sorted(names) if n.endswith('.html')]
    if not pinned:
        raise SystemExit('no pinned article under %s' % top)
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
    files = whole = with_paths = 0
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
            for i in range(len(w) - FROM + 1):
                key = tuple(w[i:i + FROM])
                if key in rows_of:
                    marked[i:i + FROM] = [True] * FROM
                for art, sid, sw in starts.get(key, ()):
                    if w[i:i + len(sw)] == sw and not any(' '.join(sw) in b for b in blocks):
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
    print('%d text files read under %s; %d pinned articles; %d blocks of Wikipedia’s own words let through' % (files, os.path.basename(top), len(pinned), len(blocks)))
    print('sentences of Wikipedia’s standing whole outside a block: %d; paths of a machine or unwanted words: %d' % (whole, with_paths))
    print('files with words in rows of %d or more that a sentence of an article has too: %d (words, longest row, file):' % (FROM, len(per)))
    for n, longest, rel in sorted(per, reverse=True)[:int(os.environ.get('HANDOVER_SHOW', '25'))]:
        print('  %6d %4d  %s' % (n, longest, rel))
    return 1 if whole or with_paths else 0


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    raise SystemExit(main(sys.argv[1]))
