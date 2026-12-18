#!/usr/bin/env python3
"""Make the font file of a script that the site's own text families do not hold.

Jost, Open Sans and Pangolin hold, between them, Latin, Cyrillic and Greek letters. A language in another script
gets a family of its own, which scripts/fonts/script-faces.json names with the npm package it
comes from. This makes the family's file for the site from the files of that package, unpacked
by hand (src/assets/fonts/README.md has the commands). It draws nothing and makes no request:
every outline, every width and every variation it writes is the package's.

    a family that is cut   (Japanese, Chinese, Korean: tens of thousands of characters, which a
    ("cut": true)          package serves in some hundred files) holds the characters of its
                           language's own texts: every character above U+007F of
                           src/assets/data/i18n/<code>.json, of src/assets/data/species/<code>.json,
                           of src/assets/data/rulings/<code>.json where the language has one, and
                           of the language's name in i18n/languages.json that lies in the
                           family's range. Beside them it holds the letters the record names as
                           "typed", whole, whether a text has them or not: a text box of a page in
                           the language is set in the family, and a Japanese word is typed in kana
                           before it is anything else. It holds no other character. Each glyph is
                           taken from the file of the package that has it. A character of the
                           texts that no file of the package has stops the script, but for a
                           letter that the language's line of test/languages-today.json names
                           ("noGlyph", under the family): that one is left out, and a browser
                           takes it from a font of the device. A file of the package has the kerning of its own characters
                           only, so the pairs between the characters of two files are in no file.
                           The cut keeps the kerning, and the half widths of punctuation marks
                           that stand side by side, which the file that gives the most characters
                           has for them (for Japanese, the file with nearly all the kana), and no
                           other layout table: no forms for text set downwards.
    any other family       is the package's one file for the script, with every letter and with
                           its layout tables, which such a script cannot be set without.

Either way the weight axis is limited to 400 to 700, the weights the site sets text in, and the
file keeps the copyright notice and the address of the licence and says in its own description
what was done to it.

Usage, with the fontTools and brotli that scripts/requirements.txt pins:

    scripts/fonts/script-subset.py <language code> <the folder `files` of the unpacked package> [--check]

It writes the file into src/assets/fonts and the file's SHA-256 into the row the README has for
it. Run again, it gives the same file byte for byte. With --check it writes nothing and says
whether the file in the repository is the one it makes. Run it again when test/fonts.test.mjs
says that a text has a character the file lacks, or that the file has one no text has.
"""
import argparse
import io
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # leave no __pycache__ beside the scripts
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402

import script_faces as shared  # noqa: E402

# Where the made file is compared with the package's files: the two ends of its weight axis and a
# weight between them.
COMPARED_AT = (400, 550, 700)
# A point of the made file may lie this far, in units of the font, from where the package's file
# has it: limiting the axis writes every point and every move of a point as a whole number again.
CLOSE = 1.0


def narrow(font):
    """The font with its weight axis limited to the site's weights and every other axis at its default.

    Without the instancer's `optimize`, which leaves out the moves of points that their neighbours'
    moves give to within half a unit: with it a point was up to 1.42 units from the package's at
    weight 700, and the file was 208 bytes smaller.
    """
    if 'fvar' not in font:
        return font
    limits = {}
    for axis in font['fvar'].axes:
        if axis.axisTag == 'wght':
            limits['wght'] = (max(axis.minValue, shared.WEIGHTS[0]), min(axis.maxValue, shared.WEIGHTS[1]))
        else:
            limits[axis.axisTag] = None
    return instancer.instantiateVariableFont(font, limits, optimize=False)


def whole_file(font):
    """What a family that is not cut has to keep of the package's file: its characters, every glyph as it is drawn, and its layout tables."""
    names = {name: name for name in font.getGlyphOrder()}
    layout = {}
    for tag in ('GSUB', 'GPOS'):
        if tag in font:
            table = font[tag].table
            layout[tag] = (len(table.ScriptList.ScriptRecord), len(table.FeatureList.FeatureRecord), len(table.LookupList.Lookup))
    return {'characters': set(font.getBestCmap()), 'layout': layout, 'drawn': shared.drawn(font, names, COMPARED_AT)}


def cut(face, paths):
    """A family's file with the characters of its languages' texts and the letters that are typed, each glyph from the package's file that has it."""
    pairs = shared.ranges(face['range'])
    texts = set().union(*(shared.characters_of(code) for code in face['languages']))
    of_texts = {code_point for code_point in texts if shared.within(code_point, pairs)}
    outside = sorted(texts - of_texts)
    if outside:
        print(f'{len(outside)} characters of the texts lie outside the family\'s range and are left to the other fonts: '
              + ' '.join(f'U+{code_point:04X}' for code_point in outside))
    typed = shared.typed_of(face)
    wanted = of_texts | typed
    if typed:
        print(f'{len(of_texts)} characters of the texts, and {len(typed - of_texts)} more of the {len(typed)} that are typed ({face["typed"]})')
    named = shared.named_of(face)
    font, files = shared.join(paths, wanted, named=named)
    held = set().union(*(set(here) for here in files.values()))
    left = sorted(wanted - held)
    hexes = lambda code_points: ' '.join(f'U+{code_point:04X}' for code_point in code_points)  # noqa: E731
    if left:
        print(f'{len(left)} characters of the texts are in no file of the package and are left to a font of the device, '
              f'as {shared.TODAY.relative_to(shared.ROOT)} names them: {hexes(left)}')
    for what, code_points in (('which the package has: the cut holds them', sorted(named & held)), ('which no text has', sorted(named - wanted))):
        if code_points:
            print(f'{shared.TODAY.relative_to(shared.ROOT)} names {hexes(code_points)} under {face["family"]}, {what}. Take them out of the line.')
    before = {}
    for path, here in files.items():
        before.update(shared.drawn(TTFont(path), here, COMPARED_AT))
    print(f'{len(held)} characters from {len(files)} of the package\'s {len(paths)} files '
          f'({sum(path.stat().st_size for path in files):,} bytes as the package has them)')
    return font, before, len(held), len(left)


def describe(face, version, count, left=0):
    start = (f'A cut of {face["family"]} ({version}) for Wingsearch, made by scripts/fonts/script-subset.py from the files of the npm '
             f'package {face["package"]} {face["version"]}. ')
    weights = f'The weight axis is limited to {shared.WEIGHTS[0]} to {shared.WEIGHTS[1]}.'
    if face['cut']:
        typed = f', and the letters that are typed ({face["typed"]})' if face.get('typed') else ''
        lacks = f', but for {left} that no file of the package has' if left else ''
        return (start + f'It holds {count} characters: those of the site\'s texts in {", ".join(face["languages"])} that lie in '
                f'{face["range"]}{lacks}{typed}. Their outlines, their widths and how both vary are the family\'s. {weights} The package serves '
                'the family in parts, each with the layout tables of its own characters only. Of those the cut has the kerning and '
                'the half widths of punctuation (' + ', '.join(shared.KEPT) + ') of the part that gives the most characters, for those '
                'characters, and no other: no forms for text set downwards.')
    return start + f'It holds the characters and the layout tables of the package\'s file. {weights}'


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('language', help='the code of a language whose family scripts/fonts/script-faces.json names')
    parser.add_argument('files', type=Path, help='the folder `files` of the unpacked npm package')
    parser.add_argument('--check', action='store_true', help='write nothing; compare with the file in the repository')
    args = parser.parse_args()

    shared.pinned_tools()
    face = shared.face_of(args.language)
    if face is None:
        shared.fail(f'{shared.RECORD.relative_to(shared.ROOT)} has no family for the language "{args.language}"')
    paths = shared.package_files(args.files, face['from'])
    before, count, left = None, None, 0
    if face['cut']:
        font, before, count, left = cut(face, paths)
    else:
        if len(paths) != 1:
            shared.fail(f'"{face["from"]}" has to name one file of the package; it names {len(paths)}')
        font = TTFont(paths[0], recalcTimestamp=False)
        whole = whole_file(font)
    version = font['name'].getDebugName(5)
    font = narrow(font)
    unique = f'{face["family"]};{"-".join(face["languages"])};{face["package"]} {face["version"]};cut'
    shared.rename(font, face['family'], unique, describe(face, version, count, left))
    data = shared.woff2(font)

    if before is not None:
        made = TTFont(io.BytesIO(data))
        mapped = made.getBestCmap()
        if set(mapped) != {code_point for code_point, _ in before}:
            shared.fail('the made file does not map exactly the wanted characters')
        apart = shared.furthest(before, shared.drawn(made, mapped, COMPARED_AT))
        if apart > CLOSE:
            shared.fail(f'the made file is {apart:.2f} units from the package\'s files somewhere; {CLOSE} is allowed')
        print(f'every outline and width is the package\'s at the weights {COMPARED_AT} (at most {apart:.2f} units apart)')
    else:
        made = TTFont(io.BytesIO(data))
        after = whole_file(made)
        if after['characters'] != whole['characters']:
            shared.fail('the made file does not map exactly the characters of the package\'s file')
        if after['layout'] != whole['layout']:
            shared.fail(f'the made file\'s layout tables are not the package\'s: {after["layout"]} against {whole["layout"]}')
        apart = shared.furthest(whole['drawn'], after['drawn'])
        if apart > CLOSE:
            shared.fail(f'the made file is {apart:.2f} units from the package\'s file somewhere; {CLOSE} is allowed')
        print(f'{len(after["characters"])} characters and {len(made.getGlyphOrder())} glyphs, as the package\'s file has them; its layout tables are whole '
              f'({", ".join(f"{tag}: {scripts} scripts, {features} features, {lookups} lookups" for tag, (scripts, features, lookups) in after["layout"].items())})')
        print(f'every outline and width is the package\'s at the weights {COMPARED_AT} (at most {apart:.2f} units apart)')
    print(f'{face["file"]}: {len(data):,} bytes, SHA-256 {shared.sha256(data)}')
    shared.finish(data, shared.FONTS / face['file'], args.check)


if __name__ == '__main__':
    main()
