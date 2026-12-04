#!/usr/bin/env python3
"""Make the six Ukrainian letters that Jost does not have, from Jost's own glyphs.

Jost 3.710 has the Russian alphabet but not the letters Ukrainian adds to it that the site's
text uses: Є І Ї є і ї. This writes them into two small font files, one upright and one italic,
both with Jost's weight axis (100 to 900). It draws nothing. It holds no outline of its own:
every point it writes is a point of a glyph in Jost's files, copied where it is or turned:

    І і Ї ї   are Jost's Latin I i Ï ï, unchanged: the same outlines, widths and variations.
              In a geometric face these letters are the same shapes in both alphabets. The one
              addition is a kerning pair for two Ї or two ї in a row (see KERNING below).
    Є є       are Jost's Э э turned half a turn: the whole letter, bowl and bar, with the
              width Jost gave it. Nothing is drawn anew, no point is rounded, and the italic
              is made the same way, because half a turn keeps a slant. Up to the regular
              weight Jost's Э is its С turned half a turn (to within three units), with a
              bar, so there Є is Jost's С with a bar. In the heavier weights Jost thins and
              opens the bowl of Э to make room for the bar, and Є has that bowl, not the bowl
              of С.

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
# the code point of the letter that says where the turned letter's round side stands.
LETTERS = {
    0x0404: ('cyrillic', 0x042D, 0x0421),  # Є: Э turned half a turn, standing as С stands
    0x0406: ('latin', 0x0049, None),       # І: I
    0x0407: ('latin', 0x00CF, None),       # Ї: Ï
    0x0454: ('cyrillic', 0x044D, 0x0441),  # є: э turned half a turn, standing as с stands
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
    'Idieresis and idieresis, unchanged. U+0404 and U+0454 are Jost\'s U+042D and U+044D turned half a '
    'turn. One kerning pair each keeps two U+0407 and two U+0457 in a row apart.'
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


def turn(font, name, beside_name, height):
    """Turns the glyph `name` (Э) half a turn where it stands, which makes it Є.

    Every point p of the letter, bowl and bar alike, goes to c - p, in every master, so nothing
    is drawn anew and nothing is rounded. c is twice the point the letter turns about:

        up and down   `height`, the capital height for Э and the x-height for э. The letter
                      turns about the middle of its own height, which is where its bar is.
        sideways      what puts the left edge of the turned letter where the left edge of
                      `beside_name` (С) is, so that the round side of Є stands as far from its
                      neighbour as the round side of С. In the upright that is the same as
                      turning Э about the middle of its own width. The italic leans, so it has
                      no such middle, and Jost's С says where the round side goes.

    The letter keeps the width Jost gave Э. Up to the regular weight the bowl comes out as
    Jost's С (Jost's Э is that С turned, with a bar). In the heavier weights it does not: there
    Jost thins and opens the bowl of Э to make room for the bar, and so the turned letter has
    the bowl Jost drew for a letter with a bar.
    """
    glyph, points, ends, moves = masters(font, name)
    _, beside_points, _, beside_moves = masters(font, beside_name)
    count = len(points)
    assert [axes for axes, _ in moves] == [axes for axes, _ in beside_moves], \
        f'{name} and {beside_name} are expected to have the same masters'
    outlines = list(zip([0] + [end + 1 for end in ends[:-1]], [end + 1 for end in ends]))
    bars = [o for o in outlines if o[1] - o[0] == 4]
    assert len(outlines) == 2 and len(bars) == 1, f'{name}: a bowl and a bar of four points are expected'
    bar = bars[0]

    def moved(where, by):
        return [(x + dx, y + dy) for (x, y), (dx, dy) in zip(where, by)]

    def centre(own, beside):
        """Twice the point this master's letter turns about."""
        # Jost's italic has the bar one unit off the middle in its regular master; no further.
        bar_ys = [y for _, y in own[bar[0]:bar[1]]]
        assert abs(min(bar_ys) + max(bar_ys) - height) <= 1, f'{name}: the bar is expected at half the height {height}'
        cx = min(x for x, _ in beside) + max(x for x, _ in own)
        assert cx == round(cx), f'{name}: whole font units are expected'
        return round(cx), height

    cx, cy = centre(points, beside_points)
    glyph.coordinates = GlyphCoordinates([(cx - x, cy - y) for x, y in points])
    for variation, (_, own), (_, beside) in zip(font['gvar'].variations[name], moves, beside_moves):
        mx, my = centre(moved(points, own), moved(beside_points, beside))
        turned = [(mx - cx - dx, my - cy - dy) for dx, dy in own[:count]]
        assert all(dx == round(dx) and dy == round(dy) for dx, dy in turned), f'{name}: whole font units are expected'
        # The last four are not points of the letter: they carry its width, which stays Э's.
        variation.coordinates = [(round(dx), round(dy)) for dx, dy in turned] + own[count:]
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
    for code_point, (subset_, source_code_point, beside_code_point) in sorted(LETTERS.items()):
        source = sources[subset_]
        source_name = source.getBestCmap()[source_code_point]
        if beside_code_point:
            height = source['OS/2'].sCapHeight if chr(code_point).isupper() else source['OS/2'].sxHeight
            turn(source, source_name, source.getBestCmap()[beside_code_point], height)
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
