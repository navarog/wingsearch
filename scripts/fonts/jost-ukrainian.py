#!/usr/bin/env python3
"""Make the six Ukrainian letters that Jost does not have, from Jost's own glyphs.

Jost 3.710 has the Russian alphabet but not the letters Ukrainian adds to it that the site's
text uses: Є І Ї є і ї. This writes them into two small font files, one upright and one italic,
both with Jost's weight axis (100 to 900):

    І і Ї ї   are Jost's Latin I i Ï ï, unchanged: the same outlines, widths and variations.
              In a geometric face these letters are the same shapes in both alphabets. The one
              addition is a kerning pair for two Ї or two ї in a row (see KERNING below).
    Є є       are Jost's С с with the bar of its Э э. Jost draws Э as two outlines: a bar, and
              a bowl that is its С turned half a turn, point for point. So Є is that С the way
              it stands, with the same bar turned half a turn with it, which puts it on the
              other side. Nothing is drawn anew, and the italic needs no special care: half a
              turn keeps a slant.

Usage, with fontTools 4.69.1 and brotli 1.2.1 (the versions src/assets/fonts/README.md names):

    scripts/fonts/jost-ukrainian.py <folder with the package's files> <output folder>

The first folder is `files/` of @fontsource-variable/jost 5.3.0. The output is
jost-ukrainian-wght-normal.woff2 and jost-ukrainian-wght-italic.woff2; run again, it gives the
same two files byte for byte. Jost's licence (OFL-1.1) allows modified versions and reserves
no font name; the files are named "Jost Ukrainian Letters" inside, so that nobody takes them
for the designer's own, and they keep the copyright notice and the licence.
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.varLib.hvar import add_HVAR
from fontTools.varLib.iup import iup_delta

FAMILY = 'Jost Ukrainian Letters'
# The new letter: the subset file its glyph comes from, the code point there, and for Є and є
# the code point of the letter whose bar it takes.
LETTERS = {
    0x0404: ('cyrillic', 0x0421, 0x042D),  # Є: С with the bar of Э
    0x0406: ('latin', 0x0049, None),       # І: I
    0x0407: ('latin', 0x00CF, None),       # Ї: Ï
    0x0454: ('cyrillic', 0x0441, 0x044D),  # є: с with the bar of э
    0x0456: ('latin', 0x0069, None),       # і: i
    0x0457: ('latin', 0x00EF, None),       # ї: ï
}
# Jost lets the dots of Ï and ï reach past the letter's own width, which no Latin word notices.
# Ukrainian writes two in a row, in «її» (her, its), and there the two inner dots would run into
# one. This is the only spacing the files add: room between two Ї or two ї, for the thinnest,
# the regular and the heaviest master, so that the gap between the two pairs of dots is about a
# third of the gap inside a pair.
KERNING = '''
languagesystem DFLT dflt;
languagesystem cyrl dflt;
feature kern {
    pos uni0407 uni0407 (wght=100:25 wght=400:95 wght=900:140);
    pos uni0457 uni0457 (wght=100:40 wght=400:80 wght=900:220);
} kern;
'''
DESCRIPTION = (
    'A modified version of Jost 3.710 (https://github.com/indestructible-type/Jost) that holds only the '
    'Ukrainian letters Jost does not have. U+0406, U+0456, U+0407 and U+0457 are Jost\'s Latin I, i, '
    'Idieresis and idieresis, unchanged. U+0404 and U+0454 are Jost\'s U+0421 and U+0441 with the bar '
    'of its U+042D and U+044D, turned half a turn. One kerning pair each keeps two U+0407 and two U+0457 '
    'in a row apart.'
)


def cut(path, code_points):
    """The font at `path` with only the glyphs of these code points, and no layout tables."""
    options = subset.Options()
    options.layout_features = []
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.notdef_outline = True
    options.glyph_names = True
    options.recalc_timestamp = False
    font = TTFont(path, recalcTimestamp=False)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=code_points)
    subsetter.subset(font)
    for tag in ('GSUB', 'GPOS', 'GDEF'):
        if tag in font:
            del font[tag]
    font.ensureDecompiled()
    return font


def masters(font, name):
    """A glyph's points and, for each master of the weight axis, how far every point moves."""
    glyph = font['glyf'][name]
    points = list(glyph.coordinates)
    ends = list(glyph.endPtsOfContours)
    phantoms = [(0, 0), (font['hmtx'][name][0], 0), (0, 0), (0, 0)]
    # A master may leave out the points it moves like their neighbours; write every one out.
    moves = [(v.axes, iup_delta(v.coordinates, points + phantoms, ends)) for v in font['gvar'].variations[name]]
    return glyph, points, ends, moves


def add_bar(font, name, barred_name):
    """Gives the glyph `name` (С) the bar of `barred_name` (Э), on the other side of the bowl.

    Э is two outlines: a bar of four points, and a bowl that is С turned half a turn, point for
    point. The first point of both bowls is where the bar meets the bowl, so turning the bar
    half a turn about the middle between those two points puts it against С the way it stands
    against the bowl of Э. A point p of the bar goes to (first point of С) + (first point of the
    bowl of Э) - p, in every master, so nothing is rounded.
    """
    glyph, points, ends, moves = masters(font, name)
    barred, barred_points, barred_ends, barred_moves = masters(font, barred_name)
    count = len(points)
    assert len(ends) == 1 and len(barred_ends) == 2, f'{name}, {barred_name}: one outline and two are expected'
    outlines = [(0, barred_ends[0] + 1), (barred_ends[0] + 1, barred_ends[1] + 1)]
    bar = next(o for o in outlines if o[1] - o[0] == 4)
    bowl = next(o for o in outlines if o != bar)
    assert bowl[1] - bowl[0] == count and list(barred.flags[bowl[0]:bowl[1]]) == list(glyph.flags), \
        f'the bowl of {barred_name} is expected to be {name} turned half a turn'

    def turned(own, others):
        cx, cy = own[0][0] + others[bowl[0]][0], own[0][1] + others[bowl[0]][1]
        return [(cx - x, cy - y) for x, y in others[bar[0]:bar[1]]]

    glyph.coordinates = GlyphCoordinates(points + turned(points, barred_points))
    glyph.flags = glyph.flags + barred.flags[bar[0]:bar[1]]
    glyph.endPtsOfContours = [count - 1, count + 3]
    glyph.numberOfContours = 2
    # Whether the two outlines are marked as overlapping is carried over from Э (Jost 3.710
    # does not mark them), so that both letters are drawn by the same rules everywhere.
    glyph.flags[0] |= barred.flags[0] & 0x40
    assert [axes for axes, _ in moves] == [axes for axes, _ in barred_moves]
    for variation, (_, own), (_, others) in zip(font['gvar'].variations[name], moves, barred_moves):
        variation.coordinates = own[:count] + turned(own, others) + own[count:]
    glyph.recalcBounds(font['glyf'])
    font['hmtx'][name] = (font['hmtx'][name][0], glyph.xMin)


def build(files, style):
    sources = {}
    for subset_ in ('latin', 'cyrillic'):
        wanted = [cp for s, *cps in LETTERS.values() if s == subset_ for cp in cps if cp]
        sources[subset_] = cut(files / f'jost-{subset_}-wght-{style}.woff2', wanted)

    font = sources['latin']
    glyphs = ['.notdef']
    cmap = {}
    tables = {tag: {} for tag in ('glyf', 'hmtx', 'gvar')}
    notdef = font.getGlyphOrder()[0]
    assert notdef == '.notdef'
    for code_point, (subset_, source_code_point, bar_code_point) in sorted(LETTERS.items()):
        source = sources[subset_]
        source_name = source.getBestCmap()[source_code_point]
        if bar_code_point:
            add_bar(source, source_name, source.getBestCmap()[bar_code_point])
        name = f'uni{code_point:04X}'
        tables['glyf'][name] = source['glyf'][source_name]
        tables['hmtx'][name] = source['hmtx'][source_name]
        tables['gvar'][name] = source['gvar'].variations[source_name]
        glyphs.append(name)
        cmap[code_point] = name

    glyf, hmtx, gvar = font['glyf'], font['hmtx'], font['gvar']
    glyf.glyphs = {notdef: glyf[notdef], **tables['glyf']}
    hmtx.metrics = {notdef: hmtx[notdef], **tables['hmtx']}
    gvar.variations = {notdef: gvar.variations.get(notdef, []), **tables['gvar']}
    glyf.glyphOrder = glyphs
    font.setGlyphOrder(glyphs)
    font['post'].extraNames = []
    font['post'].mapping = {}
    for table in font['cmap'].tables:
        table.cmap = dict(cmap)
    add_HVAR(font)
    addOpenTypeFeaturesFromString(font, KERNING)
    font['OS/2'].recalcUnicodeRanges(font)

    # The name table keeps the copyright notice and the licence. The names that identify the
    # font say what it is: a modified version, not the designer's file.
    names = font['name']
    sub_family = names.getDebugName(2)
    for record in names.names:
        text = record.toUnicode()
        if record.nameID == 1:
            text = FAMILY
        elif record.nameID == 3:
            text = text.replace('Jost-', FAMILY.replace(' ', '') + '-')
        elif record.nameID == 4:
            text = f'{FAMILY} {sub_family}'
        elif record.nameID == 6 or record.nameID >= 256:
            text = text.replace('Jost', FAMILY.replace(' ', ''), 1) if text.startswith('Jost') else text
        else:
            continue
        names.setName(text, record.nameID, record.platformID, record.platEncID, record.langID)
    names.setName(DESCRIPTION, 10, 3, 1, 0x409)
    return font


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    files, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for style in ('normal', 'italic'):
        font = build(files, style)
        font.flavor = 'woff2'
        target = out / f'jost-ukrainian-wght-{style}.woff2'
        font.save(target)
        print(target, target.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
