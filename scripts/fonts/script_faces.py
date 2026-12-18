"""What the two scripts that make the fonts of other scripts share.

script-subset.py makes the font of one family and language-names.py the font that draws the
languages' names. Both read the record beside them (script-faces.json), take every glyph from the
files of an npm package that somebody has unpacked, and write a file that comes out the same,
byte for byte, every time. Neither makes a request.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import brotli
import fontTools
from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
from fontTools.varLib.hvar import add_HVAR

ROOT = Path(__file__).resolve().parents[2]
RECORD = ROOT / 'scripts/fonts/script-faces.json'
FONTS = ROOT / 'src/assets/fonts'
README = FONTS / 'README.md'
REQUIREMENTS = ROOT / 'scripts/requirements.txt'
LANGUAGES = ROOT / 'i18n/languages.json'
# The files that hold a language's texts: every text of its cards and of the interface, and the
# names of its species links.
TEXTS = ('src/assets/data/i18n/{code}.json', 'src/assets/data/species/{code}.json')
# And, where the language has one, its rulings: a ruling is shown in the language on a card's page,
# in the list and where a rules question is answered, so its letters are letters of the language's
# pages. A language whose texts are its workbook's alone has no such file.
MORE_TEXTS = ('src/assets/data/rulings/{code}.json',)
# What each language is today. A line there can name letters of the language's texts that no file
# of its family's package has ("noGlyph", under the family): those are left to a font of the
# device, and a cut is made without them. test/fonts.test.mjs holds the same bound.
TODAY = ROOT / 'test/languages-today.json'
NAMED_AT_MOST = 10
# The weights the site sets text in lie between these two (300 is drawn as 400).
WEIGHTS = (400, 700)
# The positioning a browser applies to running text without being asked: kerning, and the half
# widths of punctuation marks that stand side by side.
KEPT = ('kern', 'halt', 'chws')


def fail(message):
    sys.exit(f'{Path(sys.argv[0]).name}: {message}')


def pinned_tools():
    """Stops unless this Python has the two tools in the versions scripts/requirements.txt pins."""
    pinned = {}
    for line in REQUIREMENTS.read_text(encoding='utf-8').splitlines():
        match = re.match(r'^(fonttools|brotli)==(\S+)', line.strip(), re.I)
        if match:
            pinned[match.group(1).lower()] = match.group(2)
    if set(pinned) != {'fonttools', 'brotli'}:
        fail('scripts/requirements.txt must pin fonttools and brotli')
    running = {'fonttools': fontTools.version, 'brotli': brotli.__version__}
    if running != pinned:
        fail(f'needs {pinned} (scripts/requirements.txt) to make the same file every time; this Python has {running}')


def record():
    return json.loads(RECORD.read_text(encoding='utf-8'))


def face_of(code, faces=None):
    """The family the record names for a language, or None."""
    for face in record()['faces'] if faces is None else faces:
        if code in face['languages']:
            return face
    return None


def ranges(text):
    """'U+3000-30FF, U+FF00-FFEF' as pairs of code points, both ends included."""
    pairs = []
    for part in text.split(','):
        match = re.fullmatch(r'U\+([0-9A-Fa-f]{1,6})(?:-([0-9A-Fa-f]{1,6}))?', part.strip())
        if not match:
            fail(f'{RECORD.relative_to(ROOT)}: "{part.strip()}" is no range of code points')
        low = int(match.group(1), 16)
        pairs.append((low, int(match.group(2), 16) if match.group(2) else low))
    return pairs


def within(code_point, pairs):
    return any(low <= code_point <= high for low, high in pairs)


def as_range(code_points):
    """Code points as a `unicode-range`, neighbours joined: 'U+65E5, U+672C-672E'."""
    runs = []
    for code_point in sorted(set(code_points)):
        if runs and runs[-1][1] == code_point - 1:
            runs[-1][1] = code_point
        else:
            runs.append([code_point, code_point])
    return ', '.join(f'U+{low:04X}' if low == high else f'U+{low:04X}-{high:04X}' for low, high in runs)


def strings(value):
    """Every text of a parsed JSON file. The names of its fields are not its texts: they are English."""
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for inner in value.values():
            yield from strings(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from strings(inner)


def language(code):
    for entry in json.loads(LANGUAGES.read_text(encoding='utf-8')):
        if entry['code'] == code:
            return entry
    fail(f'{LANGUAGES.relative_to(ROOT)} has no language "{code}"')


def characters_of(code):
    """Every character above U+007F of a language's texts and of its own name."""
    found = set(language(code)['name'])
    for pattern in TEXTS:
        path = ROOT / pattern.format(code=code)
        if not path.exists():
            fail(f'{path.relative_to(ROOT)} is not there')
        for text in strings(json.loads(path.read_text(encoding='utf-8'))):
            found.update(text)
    for pattern in MORE_TEXTS:
        path = ROOT / pattern.format(code=code)
        if path.exists():
            for text in strings(json.loads(path.read_text(encoding='utf-8'))):
                found.update(text)
    return {ord(character) for character in found if ord(character) > 0x7F}


def typed_of(face):
    """The characters a cut family holds whether a text has them or not: the letters a visitor types.

    A text box of a page in the language is set in the family, and so is what the page says back
    of what was typed. A word that is typed in Japanese is typed in kana first, so a cut without
    a kana would draw one typed word with two fonts, its own and the device's.
    """
    if not face.get('typed'):
        return set()
    pairs = ranges(face['range'])
    typed = {code_point for low, high in ranges(face['typed']) for code_point in range(low, high + 1)}
    outside = sorted(code_point for code_point in typed if not within(code_point, pairs))
    if outside:
        fail(f'{RECORD.relative_to(ROOT)}: "typed" of {face["family"]} names U+{outside[0]:04X}, which lies outside the family\'s range')
    return typed


def named_of(face):
    """The letters that the lines of a family's languages name as left to a font of the device.

    A cut is made of the files of one package, and a language's texts can hold a rare letter that
    none of them has: a name of a bird that people wrote is not reworded to suit a font. Such a
    letter is named in the language's line of test/languages-today.json ("noGlyph", under the
    family), at most NAMED_AT_MOST a language, and a browser then takes it from a font of the
    device. The cut leaves out a named letter that the package lacks and stops at one that is
    not named.
    """
    today = json.loads(TODAY.read_text(encoding='utf-8'))['languages']
    named = set()
    for code in face['languages']:
        letters = set(today.get(code, {}).get('noGlyph', {}).get(face['family'], ''))
        if len(letters) > NAMED_AT_MOST:
            fail(f'{TODAY.relative_to(ROOT)} names {len(letters)} letters of {code} under {face["family"]}; at most {NAMED_AT_MOST} may be left to a font of the device')
        named.update(ord(letter) for letter in letters)
    return named


def names_and_offers():
    """Every language's own name and, where the list has one, the sentence that offers the language."""
    texts = []
    for entry in json.loads(LANGUAGES.read_text(encoding='utf-8')):
        texts.append(entry['name'])
        if entry.get('offer'):
            texts.append(entry['offer'])
    return texts


def natural(path):
    """Sorts noto-sans-jp-2-… before noto-sans-jp-10-…."""
    return [int(part) if part.isdigit() else part for part in re.split(r'(\d+)', path.name)]


def package_files(folder, pattern):
    paths = sorted(Path(folder).glob(pattern), key=natural)
    if not paths:
        fail(f'{folder} has no file called {pattern}; it has to be the folder `files` of the unpacked package')
    return paths


def glyph_name(code_point):
    return f'uni{code_point:04X}' if code_point <= 0xFFFF else f'u{code_point:05X}'


def cmap_tables(cmap):
    """The character map as the tables a browser reads: format 4, and format 12 when a character lies past U+FFFF."""
    def table(table_format, platform, encoding, mapping):
        subtable = CmapSubtable.newSubtable(table_format)
        subtable.platformID, subtable.platEncID, subtable.language = platform, encoding, 0
        subtable.cmap = dict(mapping)
        return subtable

    low = {code_point: name for code_point, name in cmap.items() if code_point <= 0xFFFF}
    tables = [table(4, 0, 3, low), table(4, 3, 1, low)]
    if len(low) != len(cmap):
        tables += [table(12, 0, 4, cmap), table(12, 3, 10, cmap)]
    return tables


def same_frame(first, other, path):
    """Stops when a file of the package is not a part of the same font as the first one."""
    def about(font):
        return {
            'names': sorted((r.nameID, r.platformID, r.platEncID, r.langID, r.toUnicode()) for r in font['name'].names),
            'axes': [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in font['fvar'].axes] if 'fvar' in font else [],
            'avar': font['avar'].segments if 'avar' in font else {},
            'units': font['head'].unitsPerEm,
            'revision': font['head'].fontRevision,
            'line': (font['hhea'].ascent, font['hhea'].descent, font['hhea'].lineGap,
                     font['OS/2'].sTypoAscender, font['OS/2'].sTypoDescender, font['OS/2'].sTypoLineGap,
                     font['OS/2'].usWinAscent, font['OS/2'].usWinDescent),
        }
    one, two = about(first), about(other)
    for key in one:
        if one[key] != two[key]:
            fail(f'{path.name} is not a part of the same font as the first file read: its {key} differ')


def assign(paths, wanted, named=None):
    """For each file of the package that gives a wanted character, the characters it gives and their glyphs.

    A file of the package holds one part of the family's characters, so the glyphs of a text come
    from many. A character that several files have is taken from the first of them. A wanted
    character that no file has stops the script, but for one of `named` (named_of, above), which
    is left out.
    """
    left, files = set(wanted), {}
    for path in paths:
        best = TTFont(path, lazy=True).getBestCmap()
        here = {code_point: best[code_point] for code_point in sorted(left) if code_point in best}
        if here:
            files[path] = here
            left -= set(here)
    lacking = sorted(left - (named or set()))
    if lacking:
        fail('the package has no glyph for ' + ' '.join(f'U+{code_point:04X}' for code_point in lacking)
             + ('' if named is None else f'. A letter of a language\'s texts that no file of the package has can be named in the language\'s line of '
                f'{TODAY.relative_to(ROOT)} ("noGlyph", under the family), at most {NAMED_AT_MOST} of them, and is then left to a font of the device'))
    return files


def join(paths, wanted, positioning=True, named=None):
    """One font with the glyphs of the wanted characters, and which file each came from.

    The font is built on the file that gives the most characters: that file cut to its wanted
    characters, with every other file's glyphs added after its own. Each added glyph is the
    file's outline, its width and how both vary, as the file has them.

    Of the layout tables, the first file's positioning of its own characters is kept (KEPT): a
    file of the package has the kerning of its own part of the characters only, so the pairs
    between the characters of two files are in no file. The substitutions go, and so do the tables
    for text set downwards, which the site does not set.

    A wanted character of `named` that no file has is left out (assign, above).
    """
    files = assign(paths, wanted, named)
    first = max(files, key=lambda path: len(files[path]))
    options = subset.Options()
    options.layout_features = list(KEPT) if positioning else []
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.notdef_outline = True
    options.glyph_names = False
    options.recalc_timestamp = False
    frame = TTFont(first, recalcTimestamp=False)
    if 'glyf' not in frame:
        fail(f'{first.name} has no TrueType outlines; this script joins no other kind')
    for tag in ('GSUB', 'vhea', 'vmtx', 'VVAR', 'VORG') + (() if positioning else ('GPOS', 'GDEF')):
        if tag in frame:
            del frame[tag]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=sorted(files[first]))
    subsetter.subset(frame)
    frame = reopened(frame)

    frame.ensureDecompiled()
    order = list(frame.getGlyphOrder())
    if order[0] != '.notdef':
        fail('the first glyph of a font is expected to be .notdef')
    cmap = dict(frame.getBestCmap())
    if set(cmap) != set(files[first]):
        fail(f'{first.name} cut to its characters does not map exactly those')
    glyf, hmtx = frame['glyf'], frame['hmtx']
    for path, here in files.items():
        if path == first:
            continue
        font = TTFont(path, recalcTimestamp=False)
        same_frame(frame, font, path)
        for code_point, source in here.items():
            glyph = font['glyf'][source]
            if glyph.isComposite():
                fail(f'U+{code_point:04X} in {path.name} is put together from other glyphs; this script copies whole outlines only')
            name = glyph_name(code_point)
            if name in order:
                fail(f'{first.name} already has a glyph called {name}')
            order.append(name)
            cmap[code_point] = name
            glyf.glyphs[name] = glyph
            hmtx.metrics[name] = font['hmtx'][source]
            if 'gvar' in frame:
                frame['gvar'].variations[name] = font['gvar'].variations.get(source, [])
    glyf.glyphOrder = order
    frame.setGlyphOrder(order)
    if 'HVAR' in frame:
        del frame['HVAR']
    if 'gvar' in frame:
        add_HVAR(frame)
    frame['cmap'].tables = cmap_tables(cmap)
    frame['OS/2'].recalcUnicodeRanges(frame)
    return reopened(frame), files


def drawn(font, names, weights):
    """For each weight, each glyph's width and outline as the font draws it there.

    A glyph that is put together from other glyphs (a Thai vowel over a consonant's lower form, a
    Devanagari conjunct) is drawn as the outlines it comes to: two fonts that draw the same shape
    need not name its parts alike.
    """
    result = {}
    for weight in weights:
        glyphs = font.getGlyphSet(location={'wght': weight}) if 'fvar' in font else font.getGlyphSet()
        for key, name in names.items():
            pen = DecomposingRecordingPen(glyphs)
            glyphs[name].draw(pen)
            result[key, weight] = (glyphs[name].width, pen.value)
    return result


def furthest(before, after):
    """How far apart the two drawings of the same glyphs are at most; stops when they are not the same shapes."""
    most = 0.0
    for (code_point, weight), (width, outline) in before.items():
        other_width, other_outline = after[code_point, weight]
        where = f'{f"U+{code_point:04X}" if isinstance(code_point, int) else f"the glyph {code_point}"} at weight {weight}'
        if [(operation, len(points)) for operation, points in outline] != [(operation, len(points)) for operation, points in other_outline]:
            fail(f'{where} is not the outline the package has')
        most = max(most, abs(width - other_width))
        for (_, points), (_, other_points) in zip(outline, other_outline):
            for point, other_point in zip(points, other_points):
                if (point is None) != (other_point is None):
                    fail(f'{where} is not the outline the package has')
                if point is not None:
                    most = max(most, abs(point[0] - other_point[0]), abs(point[1] - other_point[1]))
    return most


def rename(font, family, unique, description):
    """The names that say which font this is. The copyright notice and the licence's address stay as they are."""
    names = font['name']
    postscript = family.replace(' ', '') + '-Regular'
    names.names = [r for r in names.names if r.nameID not in (16, 17, 21, 22, 25)]
    for name_id, text in ((1, family), (2, 'Regular'), (3, unique), (4, f'{family} Regular'), (6, postscript), (10, description)):
        for platform, encoding, lang in {(r.platformID, r.platEncID, r.langID) for r in names.names if r.nameID == 0}:
            names.setName(text, name_id, platform, encoding, lang)
    if not names.getDebugName(0) or not names.getDebugName(14):
        fail('the font has no copyright notice or no address of its licence to keep')


def woff2(font):
    """The font as the bytes of a WOFF2 file, with the time the package's file carries."""
    import io
    out = io.BytesIO()
    font.flavor = 'woff2'
    font.save(out)
    return out.getvalue()


def reopened(font):
    """The font written out and read again, so that every table is what a reader of the file gets."""
    import io
    out = io.BytesIO()
    font.flavor = None
    font.save(out)
    out.seek(0)
    return TTFont(out, recalcTimestamp=False)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def finish(data, out, check):
    """Writes the file and its SHA-256 into the README's row, or with `check` compares both and writes nothing."""
    digest = sha256(data)
    row = re.compile(r'^(\| `' + re.escape(out.name) + r'` \|.*\| `)[0-9a-f]{64}(` \|)$', re.M)
    readme = README.read_text(encoding='utf-8')
    if not row.search(readme):
        fail(f'{README.relative_to(ROOT)} has no row for {out.name}; write the row first, with any 64 hex digits as its SHA-256')
    if check:
        if not out.exists() or out.read_bytes() != data:
            fail(f'{out.relative_to(ROOT)} is not this file; run the script without --check')
        if digest not in readme:
            fail(f'{README.relative_to(ROOT)} does not have this SHA-256; run the script without --check')
        print(f'{out.relative_to(ROOT)} is this file')
        return
    out.write_bytes(data)
    README.write_text(row.sub(rf'\g<1>{digest}\g<2>', readme), encoding='utf-8')
    print(f'wrote {out.relative_to(ROOT)}, and its SHA-256 in {README.relative_to(ROOT)}')
