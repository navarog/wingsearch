#!/usr/bin/env python3
"""sections_fonts.py: lists what the font files of the pages in sections hold, from the files' own character maps.

    python -I sections_fonts.py            writes page/sections/fonts/fonts.json
    python -I sections_fonts.py --check    reads the font files anew and holds the list on the disk against them: every
                                           file's SHA-256, bytes, names and characters; exit 1 and the differences if not

The list is written by this tool and never by hand. `--check` is the test of that (page/test_sections_fonts.py runs
it): a list in which someone has claimed a letter for a file that does not hold it is red there. The checker of the
pages (page/test_sections.py) is standard library only and cannot open a .woff2 file, so it goes by the list; this
check is what holds the list against the files.

The pages in sections carry the fonts of the first layout (page/fonts/) and, where a page has a letter those do
not hold, two more files of Jost (page/sections/fonts/): its extended Latin letters, upright and italic, as the
site's own repository has them (src/assets/fonts/, unchanged). “Māori” needs one of them: the Latin file has an
“a” and a loose macron, and a browser that is given only those sets the macron beside the letter.

This is the one tool of the pages in sections that needs more than Python: fontTools, and brotli to open a
.woff2 file. With uv and nothing installed:

    uv run --offline --no-project --python 3.12 --with 'fonttools==4.69.1' --with 'brotli==1.2.1' \\
        python -I tools/sections_fonts.py

fonts.json is what sections.py and test_sections.py go by: a character counts as held by a font only when the
file's own character map has it, and a file counts only when its SHA-256 is the listed one.
"""
import hashlib
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(os.path.dirname(HERE), 'page')
FOLDERS = [('fonts', os.path.join(PAGE, 'fonts')), ('sections/fonts', os.path.join(PAGE, 'sections', 'fonts'))]
FROM = {
    'sections/fonts/jost-latin-ext-wght-normal.woff2': 'the site’s repository (github.com/navarog/wingsearch), src/assets/fonts/, unchanged; that folder’s README names the package (@fontsource-variable/jost 5.3.0) and this SHA-256. Licence: SIL Open Font License 1.1 (tools/fonts/Jost-OFL.txt).',
    'sections/fonts/jost-latin-ext-wght-italic.woff2': 'the same folder, unchanged. Licence: SIL Open Font License 1.1 (tools/fonts/Jost-OFL.txt).',
}


def spans(cps):
    out, cps = [], sorted(cps)
    i = 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1:
            j += 1
        out.append('U+%04X' % cps[i] if i == j else 'U+%04X-%04X' % (cps[i], cps[j]))
        i = j + 1
    return ', '.join(out)


def read_files():
    """What every font file holds, read from the files themselves: {relative name: entry}."""
    from fontTools.ttLib import TTFont
    files = {}
    for rel, folder in FOLDERS:
        for name in sorted(os.listdir(folder)):
            if not name.endswith(('.woff2', '.otf', '.ttf')):
                continue
            path = os.path.join(folder, name)
            font = TTFont(path)
            get = lambda nid: (font['name'].getName(nid, 3, 1, 0x409) or font['name'].getName(nid, 1, 0, 0))
            with open(path, 'rb') as f:
                data = f.read()
            entry = {'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data), 'family': get(1).toUnicode(), 'name': get(4).toUnicode(),
                     'version': get(5).toUnicode(), 'holds': spans(c for c in font.getBestCmap() if c > 0x1F)}
            if rel + '/' + name in FROM:
                entry['from'] = FROM[rel + '/' + name]
            files[rel + '/' + name] = entry
    return files


def check():
    """The differences between the list on the disk and the font files as they are read now; an empty list when it holds."""
    with open(os.path.join(PAGE, 'sections', 'fonts', 'fonts.json'), encoding='utf-8') as f:
        listed = json.load(f)['files']
    now, bad = read_files(), []
    for name in sorted(set(listed) | set(now)):
        if name not in now:
            bad.append('%s is on the list and not among the font files' % name)
        elif name not in listed:
            bad.append('%s is a font file and not on the list' % name)
        else:
            for key in sorted(set(listed[name]) | set(now[name])):
                if listed[name].get(key) != now[name].get(key):
                    bad.append('%s: “%s” on the list is not what the file gives' % (name, key))
    return bad


def main():
    import sys
    if '--check' in sys.argv:
        bad = check()
        for b in bad:
            print(b)
        print('fonts.json: %d differences from the font files' % len(bad) if bad else 'fonts.json is what the font files give (%d files)' % len(read_files()))
        raise SystemExit(1 if bad else 0)
    files = read_files()
    out = os.path.join(PAGE, 'sections', 'fonts', 'fonts.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'about': 'every font file a page in sections may carry (page/fonts/, the first layout’s, and page/sections/fonts/): its SHA-256, the names and '
                            'the version it carries, and the characters its own character map holds (written by tools/sections_fonts.py)', 'files': files},
                  f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('fonts.json: %d files' % len(files))


if __name__ == '__main__':
    main()
