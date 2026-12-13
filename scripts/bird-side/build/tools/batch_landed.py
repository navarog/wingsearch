#!/usr/bin/env python3
"""batch_landed.py: the pages that have landed, held by the SHA-256 of their bytes.

    python3 -I -B tools/batch_landed.py write <folder the pages were built into> <name of the list> <slug>… | --all
    python3 -I -B tools/batch_landed.py check <folder the pages were built into> [--but <slug>…]
    python3 -I -B tools/batch_landed.py again <folder the pages were built into> <name of the list> <slug>…
                                        --frozen <FROZEN.sha256 of the build> --because "<why the page was made again>"

A page lands when its checks have passed. From then on it is not proved again by a browser each time another batch is
built: the generator builds it anew with every run (that costs seconds), and its bytes are held against the list. A
list is page/sections/landed/<name>.sha256, lines as sha256sum writes them: the page (sections/<slug>.html) and, where
the page has a map, the map's list (sections/map/<Scientific name>.json). The twenty stand in 000-the-twenty.sha256;
a batch adds one list of its own and changes no other, so that two halves join without a hand edit.

write: refuses a slug whose page is not in the folder, a name that is taken, and a page that another list holds.
again: a page of a batch's OWN list that was made again after it had landed (a ruling changed what its map fills):
its lines in that list are written anew with the bytes in the folder, and each line that changed is printed, the
digest that landed and the new one, with the reason: the batch's report carries those lines. Refused: a list that
the frozen list holds (the build's own lists are never written again), a slug that is not in the list, a page that
is not in the folder, no reason. A page whose bytes are the landed ones is said to be unchanged; when no line
changes nothing is written.
check: every landed page is in the folder with the bytes that landed; --but names the pages under way, which may
differ (they are the ones the checker and the browser prove). Ends with 1 when a landed page has other bytes or is
missing. The checker (page/test_sections.py) holds the same, as a test. Standard library only.

After write, and after again, the checker is run once more on the pages of the list (README-BATCH.md, step 8): its
test of landed pages holds a page only from the moment a list names it, and check does not run that test.

A page that landed without one of the parts of the one order shows, since 9 Dec 2026, one fixed line in that part's
place (page/sections.py, UNWRITTEN). Such a page is held to the bytes that landed with what the line adds taken out
(without_the_line): the line's parts and the sheet of the line's look, and nothing else. check counts it as landed and
says how many pages it held that way. A page that lands on a build that shows the line is listed by write with the
line in it, like any other page, and is held to all of its bytes: check and the checker take the whole bytes first.
"""
import argparse
import hashlib
import json
import os
import re
import sys

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANDED = os.path.join(BUILD, 'page', 'sections', 'landed')
SPECS = os.path.join(BUILD, 'page', 'sections', 'specs')


# A part that is not written, as the generator writes it (page/sections.py, unwritten_html): the part's heading and
# the one fixed line, and nothing else. A part of that mark with anything more in it is not taken out.
LINE_PART = re.compile(r'<section class="part sx-part sx-[a-z]+ sx-unwritten(?: sx-wide)?(?: sx-row-after)?" id="([a-z]+)" data-unwritten="\1" data-propose="[^"<>]*">'
                       r'<h2 data-label>[^<>]*</h2><p class="sx-unwritten-line"><span data-label>[^<>]*</span></p></section>')
LINE_SHEET = os.path.join(BUILD, 'page', 'sections-unwritten.css')


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def without_the_line(page):
    """A page with what the fixed line of a part that is not written adds taken out: (the page as it was before the
    line was shown, the parts that show the line). The parts are taken out whole, and the sheet of their look once."""
    parts = LINE_PART.findall(page)
    out = LINE_PART.sub('', page)
    if parts and os.path.isfile(LINE_SHEET):
        with open(LINE_SHEET, encoding='utf-8') as f:
            sheet = f.read()
        if out.count(sheet) == 1:
            out = out.replace(sheet, '')
    return out, parts


def landed_but_for_the_line(path, digest):
    """Is the page the bytes that landed, but for the fixed line? The parts that show the line, or []."""
    if not path.endswith('.html'):
        return []
    with open(path, encoding='utf-8', newline='') as f:
        out, parts = without_the_line(f.read())
    return parts if parts and hashlib.sha256(out.encode('utf-8')).hexdigest() == digest else []


def lists():
    """{file of the list: {relative file: digest}}."""
    out = {}
    if os.path.isdir(LANDED):
        for name in sorted(os.listdir(LANDED)):
            if name.endswith('.sha256'):
                rows = {}
                with open(os.path.join(LANDED, name), encoding='utf-8') as f:
                    for line in f.read().split('\n'):
                        if line.strip():
                            digest, rel = line.split('  ', 1)
                            rows[rel] = digest
                out[name] = rows
    return out


def birds():
    """{slug: scientific name} of every spec of the build."""
    out = {}
    for name in sorted(os.listdir(SPECS)):
        if name.endswith('.json'):
            with open(os.path.join(SPECS, name), encoding='utf-8') as f:
                s = json.load(f)
            out[s['slug']] = s['bird']
    return out


def files_of(folder, slug, bird):
    page = os.path.join('sections', slug + '.html')
    if not os.path.isfile(os.path.join(folder, page)):
        sys.exit('%s: no page %s in %s' % (slug, page, folder))
    out = [page]
    m = os.path.join('sections', 'map', bird + '.json')
    if os.path.isfile(os.path.join(folder, m)):
        out.append(m)
    return out


def write(folder, name, slugs, all_of_them):
    if not name.replace('-', '').replace('_', '').isalnum():
        sys.exit('the name of a list is letters, digits and hyphens: %s' % name)
    path = os.path.join(LANDED, name + '.sha256')
    if os.path.exists(path):
        sys.exit('%s is there already: a list is written once; take another name' % os.path.relpath(path, BUILD))
    known, held = birds(), {}
    for lst, rows in lists().items():
        for rel in rows:
            held[rel] = lst
    if all_of_them:
        slugs = sorted(s for s in known if os.path.join('sections', s + '.html') not in held)
    if not slugs:
        sys.exit('no page named')
    lines = []
    for slug in slugs:
        if slug not in known:
            sys.exit('%s: no spec in the build has that slug' % slug)
        for rel in files_of(folder, slug, known[slug]):
            if rel in held:
                sys.exit('%s has landed already (%s)' % (rel, held[rel]))
            lines.append('%s  %s' % (sha(os.path.join(folder, rel)), rel))
    os.makedirs(LANDED, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print('%s: %d pages, %d files' % (os.path.relpath(path, BUILD), len(slugs), len(lines)))


def again(folder, name, slugs, frozen, because):
    if not because or not because.strip():
        sys.exit('say why the page was made again: --because "<words>"')
    path = os.path.join(LANDED, name + '.sha256')
    rel_list = os.path.relpath(path, BUILD).replace(os.sep, '/')
    if not os.path.isfile(path):
        sys.exit('%s: no such list' % rel_list)
    with open(frozen, encoding='utf-8') as f:
        held = {line.split('  ', 1)[1].strip() for line in f if '  ' in line and not line.startswith('#')}
    if rel_list in held:
        sys.exit('%s is a list of the frozen build: it is never written again. A batch writes its own list again, and no other' % rel_list)
    if not slugs:
        sys.exit('no page named')
    known = birds()
    with open(path, encoding='utf-8') as f:
        lines = [l for l in f.read().split('\n') if l.strip()]
    rows = {l.split('  ', 1)[1]: l.split('  ', 1)[0] for l in lines}
    order = [l.split('  ', 1)[1] for l in lines]
    changed = []
    for slug in slugs:
        if slug not in known:
            sys.exit('%s: no spec in the build has that slug' % slug)
        page = os.path.join('sections', slug + '.html')
        if page not in rows:
            sys.exit('%s is not in %s: only a page of the list is written again' % (page, rel_list))
        now = files_of(folder, slug, known[slug])
        m = os.path.join('sections', 'map', known[slug] + '.json')
        for rel in [page, m]:
            new = sha(os.path.join(folder, rel)) if rel in now else None
            old = rows.get(rel)
            if new == old:
                continue
            changed.append((rel, old, new))
            if new is None:
                del rows[rel]
                order.remove(rel)
            else:
                if old is None:
                    order.insert(order.index(page) + 1, rel)
                rows[rel] = new
        if not any(c[0] in (page, m) for c in changed):
            print('%s: the bytes that landed; nothing to write again' % slug)
    if not changed:
        print('%s: no line changed, nothing written' % rel_list)
        return
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join('%s  %s' % (rows[rel], rel) for rel in order) + '\n')
    for rel, old, new in changed:
        print('%s  landed as %s, made again as %s' % (rel, old or 'no file', new or 'no file'))
    print('%s: %d lines written again, because: %s' % (rel_list, len(changed), because.strip()))


def check(folder, but):
    known = birds()
    skip = set()
    for slug in but or []:
        if slug not in known:
            sys.exit('%s: no spec in the build has that slug' % slug)
        skip |= {os.path.join('sections', slug + '.html'), os.path.join('sections', 'map', known[slug] + '.json')}
    bad, n, with_the_line = [], 0, []
    for lst, rows in lists().items():
        for rel, digest in rows.items():
            if rel in skip:
                continue
            n += 1
            p = os.path.join(folder, rel)
            if not os.path.isfile(p):
                bad.append('%s (%s): not in the folder' % (rel, lst))
            elif sha(p) != digest:
                parts = landed_but_for_the_line(p, digest)
                if parts:
                    with_the_line.append('%s (%s): the bytes that landed, and the fixed line in the place of: %s' % (rel, lst, ', '.join(parts)))
                else:
                    bad.append('%s (%s): other bytes than landed' % (rel, lst))
    for b in bad + with_the_line:
        print(b)
    print('%d landed files held, %d as landed, %d not' % (n, n - len(bad), len(bad)))
    if with_the_line:
        print('%d of the pages as landed show the fixed line of a part that is not written, and differ from what landed by nothing else' % len(with_the_line))
    sys.exit(1 if bad or not n else 0)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='what', required=True)
    w = sub.add_parser('write')
    w.add_argument('folder')
    w.add_argument('name')
    w.add_argument('slugs', nargs='*')
    w.add_argument('--all', action='store_true')
    c = sub.add_parser('check')
    c.add_argument('folder')
    c.add_argument('--but', nargs='*')
    g = sub.add_parser('again')
    g.add_argument('folder')
    g.add_argument('name')
    g.add_argument('slugs', nargs='*')
    g.add_argument('--frozen', required=True)
    g.add_argument('--because', required=True)
    a = ap.parse_args()
    if a.what == 'write':
        write(a.folder, a.name, a.slugs, a.all)
    elif a.what == 'again':
        again(a.folder, a.name, a.slugs, a.frozen, a.because)
    else:
        check(a.folder, a.but)


if __name__ == '__main__':
    main()
