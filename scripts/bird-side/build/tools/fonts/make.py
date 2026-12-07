#!/usr/bin/env python3
"""make.py: makes the three small font files that hold the signs and letters the page's two fonts lack, and
writes fonts.json, the list of what every font file of this folder really holds.

    python -I make.py <SourceCodePro-Light.otf> <Cantarell-Light.otf> <Cantarell-Regular.otf>
    python -I make.py --list            only fonts.json again, from the files that are here

This is the one tool here that needs more than Python: fontTools, and brotli to open the .woff2 files.
With uv and nothing installed:

    uv run --offline --no-project --python 3.12 --with 'fonttools==4.69.1' --with 'brotli==1.2.1' \\
        python -I make.py <the three files>

The three source files are named below with their SHA-256; another file is refused. Each made file holds
only the characters listed for it and the font's copyright and licence notices. It is given a name of its
own: Source Code Pro's licence reserves the name "Source" for the unchanged font, and a file that holds four
of its 1,331 characters is not that font. Run again, the same bytes come out (the time stamps are kept).

fonts.json is what page.py and the tests go by: a character counts as held by a font only when the file's
own character map has it. The `unicode-range` of a style sheet says where a browser may look, not what the
file holds: a Greek Extended file of Open Sans that the page once carried was declared for U+1F00-1FFF and
held two letters of that block (U+1F4D and U+1FDE), neither of them one the page uses.
"""
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

SOURCES = [
    {'file': 'SourceCodePro-Light.otf', 'font': 'Source Code Pro Light',
     'sha256': '358e0a350b7ca5835d7316ab416d09233073e8a134a03aa564d0acb5339e601f'},
    {'file': 'Cantarell-Light.otf', 'font': 'Cantarell Light',
     'sha256': '93051be37e9959aa20edb0dbdb7afabf118ef5908ce4d38e19e5f8fbcc8a0ea5'},
    {'file': 'Cantarell-Regular.otf', 'font': 'Cantarell Regular',
     'sha256': 'a92f23cdd2b428b228aae94f2f25cf64a5d2c1287a4a3d638a3866fe52a2613c'},
]

# file, the name it carries, which source, the characters
MADE = [
    ('bird-side-signs-a.otf', 'Bird Side Signs A', 0, '→■♀♂'),      # U+2192 U+25A0 U+2640 U+2642
    ('bird-side-signs-b.otf', 'Bird Side Signs B', 1, '⅓'),         # U+2153
    ('bird-side-signs-c.otf', 'Bird Side Signs C', 2, 'ἕἴὄ'),       # U+1F15 U+1F34 U+1F44
]

KEPT_NAMES = [0, 5, 7, 8, 9, 11, 12, 13, 14]     # copyright, version, trademark, maker, designer, addresses, licence


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def spans(cps):
    """[0x41, 0x42, 0x43, 0x50] -> 'U+0041-0043, U+0050'"""
    out, cps = [], sorted(cps)
    i = 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1:
            j += 1
        out.append('U+%04X' % cps[i] if i == j else 'U+%04X-%04X' % (cps[i], cps[j]))
        i = j + 1
    return ', '.join(out)


def make(paths):
    from fontTools import subset
    from fontTools.ttLib import TTFont
    for src, path in zip(SOURCES, paths):
        if sha256(path) != src['sha256']:
            sys.exit('%s is not the file this was made from (%s, sha256 %s)' % (path, src['file'], src['sha256']))
    for name, family, k, chars in MADE:
        src = SOURCES[k]
        font = TTFont(paths[k], recalcTimestamp=False)
        version = font['name'].getName(5, 3, 1, 0x409).toUnicode()
        opts = subset.Options()
        opts.notdef_outline = True
        opts.name_IDs = KEPT_NAMES
        opts.name_languages = [0x409]
        opts.layout_features = []
        opts.drop_tables += ['SVG', 'DSIG', 'BASE']
        opts.recalc_timestamp = False
        s = subset.Subsetter(opts)
        s.populate(unicodes=[ord(c) for c in chars])
        s.subset(font)
        names = font['name']
        names.names = [r for r in names.names if r.platformID == 3 and r.nameID in KEPT_NAMES]
        ps = family.replace(' ', '')
        for nid, value in ((1, family), (2, 'Regular'), (3, '%s; %s' % (ps, version)), (4, family), (6, ps),
                           (10, 'Made from %s, %s (sha256 of the file %s): only the characters %s, under a name of its own.' % (
                               src['font'], version, src['sha256'], ' '.join('U+%04X' % ord(c) for c in chars)))):
            names.setName(value, nid, 3, 1, 0x409)
        cff = font['CFF '].cff
        cff.fontNames[0] = ps
        top = cff.topDictIndex[0]
        top.FullName, top.FamilyName = family, family
        font.save(os.path.join(HERE, name))
        print('%-24s %5d bytes  %s' % (name, os.path.getsize(os.path.join(HERE, name)), ' '.join(chars)))


def listing():
    from fontTools.ttLib import TTFont
    was = {}
    if os.path.exists(os.path.join(HERE, 'fonts.json')):
        was = json.load(open(os.path.join(HERE, 'fonts.json'), encoding='utf-8'))['files']
    files = {}
    for name in sorted(os.listdir(HERE)):
        if not name.endswith(('.woff2', '.otf', '.ttf')):
            continue
        path = os.path.join(HERE, name)
        font = TTFont(path)
        get = lambda nid: (font['name'].getName(nid, 3, 1, 0x409) or font['name'].getName(nid, 1, 0, 0))
        entry = {'sha256': sha256(path), 'bytes': os.path.getsize(path),
                 'family': get(1).toUnicode(), 'name': get(4).toUnicode(), 'version': get(5).toUnicode(),
                 'holds': spans(c for c in font.getBestCmap() if c > 0x1F)}
        made = [m for m in MADE if m[0] == name]
        if made:
            src = SOURCES[made[0][2]]
            entry['made_from'] = {'file': src['file'], 'font': src['font'], 'sha256': src['sha256']}
        elif name in was and 'from' in was[name]:
            entry['from'] = was[name]['from']
        files[name] = entry
    with open(os.path.join(HERE, 'fonts.json'), 'w', encoding='utf-8') as f:
        json.dump({'about': 'every font file of this folder: its SHA-256, the family name, full name and version it carries, and the '
                            'characters its own character map holds (written by make.py; page.py refuses a file whose '
                            'SHA-256 is not the one listed)', 'files': files}, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('fonts.json: %d files' % len(files))


def main():
    args = sys.argv[1:]
    if args == ['--list']:
        listing()
    elif len(args) == 3:
        make(args)
        listing()
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
