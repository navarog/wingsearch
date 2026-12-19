#!/usr/bin/env python3
"""Make the one small font that draws the languages' own names.

The language picker lists every language by its own name, and a first visit can be offered a
language in a sentence of that language. Both stand on a page that is in another language, so
the font of the name's script must not be fetched for them: a script's font is for the pages in
its language. This makes one font, "Site Language Names", with the characters of those names and
sentences that Latin, Cyrillic and Greek letters do not write, and nothing else.

The characters are those of every `name` and every `offer` of i18n/languages.json that lie in the
range of the family that scripts/fonts/script-faces.json names for the language. Each glyph is
that family's, at weight 400, taken from the files of the family's npm package as
scripts/fonts/script-subset.py takes them. The characters of a family that is not cut come with
that family's layout tables for them, and with the glyphs those tables put in their place: a
script that joins or stacks its letters draws another word without them. The lines of the made
font (its ascent and descent) are those of the first family that gives a character. A language whose script has no family in the record
yet has no character in the font, and its name is drawn by the visitor's device, as before.

Usage, with the fontTools and brotli that scripts/requirements.txt pins:

    scripts/fonts/language-names.py <the folder `files` of an unpacked package>... [--check]

with the folder of every family that gives a character; the script says which one is missing.
It writes src/assets/fonts/site-language-names.woff2, the file's SHA-256 into its row of the
README, and SiteLanguageNames-OFL.txt, which names every family a glyph came from with its
copyright notice, as the font's own name table does. It prints the `unicode-range` that the
font's rule in src/_fonts.scss has to have. Run again, it gives the same file byte for byte.
With --check it writes nothing. Run it again when a language joins the list whose name is in
another script, and when test/fonts.test.mjs says that a name has a character the font lacks.
"""
import argparse
import io
import json
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True  # leave no __pycache__ beside the scripts
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fontTools import subset  # noqa: E402
from fontTools.merge import Merger  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.ttLib.scaleUpem import scale_upem  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402

import script_faces as shared  # noqa: E402

WEIGHT = 400
# A point may lie this far, in units of the font, from where the package's file has it at this
# weight: a font without a weight axis holds every point as a whole number.
CLOSE = 0.5
LICENCE_STARTS = 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'


def wanted(faces, entries):
    """For each family, the characters of its languages' names and offers that lie in its range."""
    by_family, taken, notes = {}, {}, []
    for entry in entries:
        face = shared.face_of(entry['code'], faces)
        if face is None:
            continue
        pairs = shared.ranges(face['range'])
        for character in entry['name'] + entry.get('offer', ''):
            code_point = ord(character)
            if code_point <= 0x7F or not shared.within(code_point, pairs):
                continue
            if taken.setdefault(code_point, face['family']) != face['family']:
                notes.append(f'U+{code_point:04X} of "{entry["code"]}" is drawn with the glyph of {taken[code_point]}, '
                             f'which an earlier language of the list took it from')
                continue
            by_family.setdefault(face['family'], set()).add(code_point)
    return by_family, notes


def part(face, folder, code_points):
    """A family's glyphs for these characters as a font without axes, and how the package draws them."""
    paths = shared.package_files(folder, face['from'])
    if face['cut']:
        font, files = shared.join(paths, code_points, positioning=False)
    else:
        if len(paths) != 1:
            shared.fail(f'"{face["from"]}" has to name one file of the package; it names {len(paths)}')
        font = TTFont(paths[0], recalcTimestamp=False)
        best = font.getBestCmap()
        missing = sorted(code_points - set(best))
        if missing:
            shared.fail(f'{paths[0].name} has no glyph for ' + ' '.join(f'U+{code_point:04X}' for code_point in missing))
        files = {paths[0]: {code_point: best[code_point] for code_point in sorted(code_points)}}
    before = {}
    for path, here in files.items():
        before.update(shared.drawn(TTFont(path), here, (WEIGHT,)))
    notice, version = font['name'].getDebugName(0), font['name'].getDebugName(5)
    if 'fvar' in font:
        limits = {axis.axisTag: (min(max(WEIGHT, axis.minValue), axis.maxValue) if axis.axisTag == 'wght' else None)
                  for axis in font['fvar'].axes}
        font = shared.reopened(instancer.instantiateVariableFont(font, limits))
    if not face['cut']:
        # A script whose letters join or stack is not set without its layout tables: keep them, for these characters.
        options = subset.Options()
        options.layout_features = ['*']
        options.name_IDs = ['*']
        options.name_languages = ['*']
        options.notdef_outline = True
        options.glyph_names = False
        options.recalc_timestamp = False
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=sorted(code_points))
        subsetter.subset(font)
        font = shared.reopened(font)
    for tag in ('BASE', 'STAT', 'vhea', 'vmtx', 'VORG', 'DSIG'):
        if tag in font:
            del font[tag]
    return shared.reopened(font), before, notice, version


def licence(folder):
    """The package's licence text, as who it names and the licence itself."""
    path = Path(folder).parent / 'LICENSE'
    if not path.exists():
        shared.fail(f'{path} is not there: the folder has to be `files` of the unpacked package, beside its LICENSE')
    text = path.read_text(encoding='utf-8')
    if LICENCE_STARTS not in text or 'SIL OPEN FONT LICENSE Version 1.1' not in text:
        shared.fail(f'{path} is not the SIL Open Font License 1.1; this script knows no other licence')
    at = text.index(LICENCE_STARTS)
    return text[:at].strip(), text[at:]


def make(record, entries, folders):
    """The font's bytes, its licence text, and what was put into it."""
    faces, names = record['faces'], record['names']
    by_family, notes = wanted(faces, entries)
    if not by_family:
        shared.fail('no name of the list has a character in the range of a family of the record; there is no font to make')
    parts, before, sources, bodies = [], {}, [], set()
    for face in faces:
        if face['family'] not in by_family:
            continue
        folder = next((folder for folder in folders if list(Path(folder).glob(face['from']))), None)
        if folder is None:
            shared.fail(f'no folder given holds the files of {face["package"]} ({face["from"]}), which {face["family"]} comes from')
        font, drawn, notice, version = part(face, folder, by_family[face['family']])
        named, body = licence(folder)
        bodies.add(body)
        parts.append(font)
        before.update(drawn)
        sources.append({'face': face, 'notice': notice, 'version': version, 'named': named,
                        'characters': sorted(by_family[face['family']])})
    if len(bodies) != 1:
        shared.fail('the packages do not carry the same licence text; say in this script how the texts are put together')

    font = parts[0]
    if len(parts) > 1:
        units = font['head'].unitsPerEm
        with tempfile.TemporaryDirectory() as scratch:
            paths = []
            for number, other in enumerate(parts):
                if other['head'].unitsPerEm != units:
                    scale_upem(other, units)
                paths.append(str(Path(scratch) / f'{number}.ttf'))
                other.flavor = None
                other.save(paths[-1])
            merged = Merger().merge(paths)
        merged['head'].created, merged['head'].modified = font['head'].created, font['head'].modified
        merged.recalcTimestamp = False
        # The lines of the made font are the first family's. Putting fonts together takes the highest
        # ascent and the lowest descent of them all, and a family with tall marks would then make every
        # line taller that holds a name, the names of other scripts among them: a row of the picker
        # stands where it stood before such a family gave a character.
        for table, fields in (('hhea', ('ascent', 'descent', 'lineGap')),
                              ('OS/2', ('sTypoAscender', 'sTypoDescender', 'sTypoLineGap', 'usWinAscent', 'usWinDescent', 'fsSelection'))):
            for field in fields:
                setattr(merged[table], field, getattr(font[table], field))
        font = shared.reopened(merged)

    count = sum(len(source['characters']) for source in sources)
    listed = '; '.join(f'{source["face"]["family"]} ({source["version"]}; npm package {source["face"]["package"]} '
                       f'{source["face"]["version"]}): {shared.as_range(source["characters"])}' for source in sources)
    description = (f'The {count} characters of the names of Wingsearch\'s languages that are written in no Latin, Cyrillic or Greek '
                   f'letters, made by scripts/fonts/language-names.py. Each glyph is its family\'s, unchanged, at weight {WEIGHT}: '
                   f'{listed}.')
    family = names['family']
    shared.rename(font, family, f'{family};{shared.as_range(sorted(before_points(before)))}', description)
    notices = '\n'.join(f'{source["face"]["family"]}: {source["notice"]}' for source in sources)
    for name_record in [r for r in font['name'].names if r.nameID == 0]:
        font['name'].setName(notices, 0, name_record.platformID, name_record.platEncID, name_record.langID)
    data = shared.woff2(font)

    made = TTFont(io.BytesIO(data))
    mapped = made.getBestCmap()
    if set(mapped) != before_points(before):
        shared.fail('the made file does not map exactly the wanted characters')
    apart = shared.furthest(before, shared.drawn(made, mapped, (WEIGHT,)))
    if apart > CLOSE:
        shared.fail(f'the made file is {apart:.2f} units from the package\'s files somewhere; {CLOSE} is allowed')

    text = (f'{family} ({names["file"]}) holds glyphs of the fonts named here, unchanged, each with its copyright notice\n'
            'and with whom its package names. Each is under the SIL Open Font License, Version 1.1, and so is this file.\n\n'
            + '\n'.join(f'{source["face"]["family"]}\n    {source["notice"]}\n    {" ".join(source["named"].split())}\n' for source in sources)
            + '\n' + bodies.pop())
    return data, text, sources, notes, apart


def before_points(before):
    return {code_point for code_point, _ in before}


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('files', type=Path, nargs='+', help='the folder `files` of each unpacked npm package a glyph comes from')
    parser.add_argument('--check', action='store_true', help='write nothing; compare with the files in the repository')
    args = parser.parse_args()

    shared.pinned_tools()
    record = shared.record()
    entries = json.loads(shared.LANGUAGES.read_text(encoding='utf-8'))
    data, text, sources, notes, apart = make(record, entries, args.files)
    for note in notes:
        print(note)
    for source in sources:
        print(f'{source["face"]["family"]}: {len(source["characters"])} characters, '
              + ''.join(chr(code_point) for code_point in source['characters']))
    print(f'every outline and width is the package\'s at weight {WEIGHT} (at most {apart:.2f} units apart)')
    every = [code_point for source in sources for code_point in source['characters']]
    print(f'unicode-range: {shared.as_range(every)};')
    print(f'{record["names"]["file"]}: {len(data):,} bytes, SHA-256 {shared.sha256(data)}')
    licence_file = shared.FONTS / record['names']['licence']
    if args.check:
        if not licence_file.exists() or licence_file.read_text(encoding='utf-8') != text:
            shared.fail(f'{licence_file.relative_to(shared.ROOT)} is not the text this script writes; run it without --check')
    else:
        licence_file.write_text(text, encoding='utf-8')
        print(f'wrote {licence_file.relative_to(shared.ROOT)}')
    shared.finish(data, shared.FONTS / record['names']['file'], args.check)


if __name__ == '__main__':
    main()
