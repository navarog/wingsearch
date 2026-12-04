#!/usr/bin/env python3
"""Makes src/assets/fonts/material-icons.woff2: Material Icons with only the icons the site uses.

    dir=$(mktemp -d) && (cd "$dir" && tar -xzf "$(npm pack --silent material-icons@1.13.14)")
    scripts/fonts/subset-material-icons.py "$dir/package/iconfont/material-icons.woff2"

The icons are listed, one name per line, in src/assets/fonts/material-icons.list. The package's
file has 2,189 icons in 128 kB; a page draws an icon by writing its name (<mat-icon>close</mat-icon>),
which the font turns into the icon's glyph with a ligature. So the file made here keeps, of the
package's file: the glyphs of the listed icons, the glyphs of the characters their names are
written in, and the ligatures that spell those names. Outlines, metrics and hinting are copied as
they are, so an icon is drawn exactly as the package's file draws it.

The font is published under the Apache License 2.0, which asks that a changed file says it was
changed. The file says so itself, in its name table, next to the licence it is under.

With the versions of fontTools and brotli pinned in scripts/requirements.txt the result is the
same file, byte for byte, every time; the script refuses to run with other versions. It also
writes the file's SHA-256 and the names of its icons into src/assets/fonts/README.md, which
test/fonts.test.mjs and test/icon-font.test.mjs compare with the file and the list.

    --check   write nothing; say whether the file in the repository is what this would make
"""
import argparse
import hashlib
import io
import re
import sys
from pathlib import Path

import brotli
import fontTools
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / 'src' / 'assets' / 'fonts'
LIST = FONTS / 'material-icons.list'
OUT = FONTS / 'material-icons.woff2'
README = FONTS / 'README.md'
REQUIREMENTS = ROOT / 'scripts' / 'requirements.txt'

# iconfont/material-icons.woff2 of the npm package named below. To take a newer package, change
# both, and the package's row in the README.
PACKAGE = 'material-icons 1.13.14'
SOURCE_SHA256 = '8265f64786397d6b832d1ca0aafdf149ad84e72759fffa9f7272e91a0fb015d1'

# Name table entries: 10 is the description, 13 the licence, 14 the licence's address.
NOTICE = ('A changed copy of Material Icons ({version}, from the npm package {package}), made for '
          'https://github.com/navarog/wingsearch. It holds only the icons that site uses, each drawn by '
          'writing its name; all other icons were removed. The outlines and metrics of the icons kept '
          'are unchanged.')
LICENCE = 'Licensed under the Apache License, Version 2.0'
LICENCE_URL = 'http://www.apache.org/licenses/LICENSE-2.0'


def fail(message):
    sys.exit(f'subset-material-icons: {message}')


def pinned_versions():
    """The versions scripts/requirements.txt pins, so that they are written down in one place."""
    text = REQUIREMENTS.read_text(encoding='utf-8')
    found = {name: re.search(rf'^{name}==(\S+)', text, re.M) for name in ('fonttools', 'brotli')}
    for name, match in found.items():
        if not match:
            fail(f'{REQUIREMENTS.relative_to(ROOT)} does not pin {name}')
    return {name: match.group(1) for name, match in found.items()}


def icon_names():
    names = []
    for number, line in enumerate(LIST.read_text(encoding='utf-8').splitlines(), 1):
        name = line.split('#')[0].strip()
        if not name:
            continue
        if not re.fullmatch(r'[a-z0-9_]+', name):
            fail(f'{LIST.relative_to(ROOT)}:{number}: "{name}" is not an icon name (lower-case letters, digits and _)')
        if name in names:
            fail(f'{LIST.relative_to(ROOT)}:{number}: "{name}" is listed twice')
        names.append(name)
    if not names:
        fail(f'{LIST.relative_to(ROOT)} lists no icon')
    # The file must not depend on the order of the list.
    return sorted(names)


def ligature_subtables(font):
    for lookup in font['GSUB'].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, 'ExtSubTable', table)
            if lookup.LookupType in (4, 7) and hasattr(table, 'ligatures'):
                yield table


def spelling(font):
    """For every ligature of the font, the word that calls it: (subtable, first glyph, ligature, word)."""
    character = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}
    for table in ligature_subtables(font):
        for first, ligatures in table.ligatures.items():
            for ligature in ligatures:
                glyphs = [first, *ligature.Component]
                if all(glyph in character for glyph in glyphs):
                    yield table, first, ligature, ''.join(character[glyph] for glyph in glyphs)


def make(source, names):
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.notdef_outline = True
    font = subset.load_font(str(source), options)

    known = {word for _, _, _, word in spelling(font)}
    unknown = [name for name in names if name not in known]
    if unknown:
        fail(f'{PACKAGE} has no icon called {", ".join(unknown)}')

    # Drop every ligature but the listed names', then keep the characters of those names. The
    # subsetter follows the ligatures that are left and keeps the glyphs they lead to: the icons.
    for table in ligature_subtables(font):
        kept = {}
        for owner, first, ligature, word in spelling(font):
            if owner is table and word in names:
                kept.setdefault(first, []).append(ligature)
        table.ligatures = kept
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=''.join(names))
    subsetter.subset(font)

    made = sorted(word for _, _, _, word in spelling(font))
    if made != names:
        fail(f'the subset spells {made}, not the list {names}')

    version = font['name'].getDebugName(5)
    for name_id, text in ((10, NOTICE.format(version=version, package=PACKAGE)), (13, LICENCE), (14, LICENCE_URL)):
        font['name'].setName(text, name_id, 3, 1, 0x409)

    out = io.BytesIO()
    subset.save_font(font, out, options)
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('source', type=Path, help=f'iconfont/material-icons.woff2 from the npm package {PACKAGE}')
    parser.add_argument('--check', action='store_true', help='write nothing; compare with the file in the repository')
    args = parser.parse_args()

    pinned = pinned_versions()
    running = {'fonttools': fontTools.version, 'brotli': brotli.__version__}
    if running != pinned:
        fail(f'needs {pinned} (scripts/requirements.txt) to make the same file every time; this Python has {running}')
    source_sha256 = hashlib.sha256(args.source.read_bytes()).hexdigest()
    if source_sha256 != SOURCE_SHA256:
        fail(f'{args.source} is not iconfont/material-icons.woff2 of {PACKAGE} (SHA-256 {source_sha256})')

    names = icon_names()
    data = make(args.source, names)
    sha256 = hashlib.sha256(data).hexdigest()
    print(f'{len(names)} icons ({", ".join(names)}): {len(data):,} bytes, SHA-256 {sha256}')

    if args.check:
        if not OUT.exists() or OUT.read_bytes() != data:
            fail(f'{OUT.relative_to(ROOT)} is not this file; run the script without --check')
        if sha256 not in README.read_text(encoding='utf-8'):
            fail(f'{README.relative_to(ROOT)} does not have this SHA-256; run the script without --check')
        print(f'{OUT.relative_to(ROOT)} is this file')
        return

    OUT.write_bytes(data)
    readme = README.read_text(encoding='utf-8')
    row = re.compile(r'^(\| `material-icons\.woff2` \|.*\| `)[0-9a-f]{64}(` \|)$', re.M)
    icons = re.compile(r'^The icons in the file:.*$', re.M)
    for pattern, what in ((row, 'row for material-icons.woff2'), (icons, 'line "The icons in the file: ..."')):
        if not pattern.search(readme):
            fail(f'{README.relative_to(ROOT)} has no {what}')
    readme = row.sub(rf'\g<1>{sha256}\g<2>', readme)
    readme = icons.sub('The icons in the file: ' + ', '.join(f'`{name}`' for name in names) + '.', readme)
    README.write_text(readme, encoding='utf-8')
    print(f'wrote {OUT.relative_to(ROOT)}, and its SHA-256 and icons in {README.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
