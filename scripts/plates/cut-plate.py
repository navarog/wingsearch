#!/usr/bin/env python3
"""Cuts a scan of a plate to the card: finds the bird, drops the paper, fits the card frame.

    scripts/plates/cut-plate.py <scan> <out.webp> [--turn 90] [--box x0,y0,x1,y1]
                                [--threshold 38] [--min-area 0.004] [--hole-area 0.003]
                                [--wash x,y ...] [--wash-tolerance 26] [--white x,y ...]
                                [--leave-out x0,y0,x1,y1 ...]
    scripts/plates/cut-plate.py --check <folder> [--jobs 8]
                                # cut every plate again from the fetched files and compare
                                # with the picture its record pins

This is the cutter of the plate survey that picked the pack's first plates, as it is at the
survey's commit that records.json names, less two options the pack never used (a mirror image, a
frame of another size); every picture of the pack was cut by it, and --check shows that it still
makes each cut byte for byte. No model of any kind is involved, and no pixel of a scan is
redrawn, recoloured or mirrored: a pixel of the scan is kept or left out, and the kept part is
scaled to the card. That holds for a painted sky as for the paper: the step that leaves a wash out
(3a) is arithmetic on the colours of the scan's own pixels. A plate that was edited afterwards is
that cut with its opacity changed by style/plate_style.py, which loads this file as a module and
has a check of its own. Steps:
  0. crop a book scan to its page (the largest paper-coloured region);
     A scan with hardly any paper (a painted scene, a tight crop) is kept whole instead.
  1. estimate the paper colour (the commonest colour) and the border colour;
  2. foreground = pixels clearly darker or more saturated than the paper;
  3. connected components; small ones (plate numbers, captions, specks) are dropped;
  3a. only where the record names places in a wash ("wash"): a painted sky or water is the paper
     tinted, so its colours lie between the paper's and the wash's own. What is drawn in a colour
     that close to that line is left out like the paper, and what is then left is sorted into
     big and small pieces again. A pale part of the bird that the record names ("white") is kept
     whatever its colour: the area there that the drawing closes in, or else the wash;
  3b. only where the record names them ("leaveOut"): what is drawn inside a rectangle the record
     names is left out like the paper. That is for what stands among what is kept and that the
     rules for small pieces cannot tell from a leaf: a mark of the print (a figure number of the
     caption, the painter's initials, a signature), or a piece of the scene that step 3a left
     (birds of a far flock, a streak of far water). Such a rectangle can lie close beside the
     bird, and where it crosses ground that is kept it leaves a straight edge;
  4. inside the box around the kept components, drawn pixels (and small enclosed holes) become
     opaque and the paper transparent, with a soft edge, so the card's own background shows
     through;
  5. crop to the kept components and fit them, centred and without upscaling past 2x, into
     the visible art box of the card frame (446 x 684, the size of the site's silhouettes).

What a record's "cut" may set, and nothing else:
  turn       a quarter turn clockwise (90, 180 or 270) for a plate that is bound sideways;
  box        a part of the turned page, in pixels (left, top, right, bottom): the printed tint
             block of a plate that has one, or the one picture of a page that holds several;
  threshold, minArea, holeArea   the cutter's own three numbers, where its defaults do not do;
  wash       places in a painted sky, water or other wash behind the bird, in pixels of the turned
             page (x, y): what has the colour of the wash there, or a colour between it and the
             paper's, is left out like the paper. washTolerance is how far from those colours
             still counts (26 where the record gives none);
  white      places in a pale part of the bird, in pixels of the turned page: the area there that
             the drawing closes in, or else the wash, is kept as picture;
  leaveOut   rectangles of the turned page, in pixels (left, top, right, bottom): what is drawn
             in one is left out like the paper, whether it is a mark of the print or a piece of
             the scene.
A record without "cut" was cut from the whole scan with the defaults. A record that names a wash
or a rectangle to leave out says under "scene" what was left out, and the credit says that the
plate was edited.

--check needs the folder that holds the fetched files (they are not in the repository; a file is
known by its SHA-256, as in check-fetched.py). It reads records.json and decisions.json, cuts
every plate from the rendition its record names and fails where the bytes are not the picture the
record pins, for the plates of the pack and for those that are held back. For a plate whose painted
scene was left out (a record with "scene") it also measures that no pixel it kept whole was changed: every pixel
of the card that is kept whole has to be the scan's own pixel, scaled once (kept_as_scanned()), and
it says how large a share of what the cards draw those pixels are. The rest lies at an edge of what
was kept, where the resize reads kept and left-out pixels together. The measure does not say that
the whole bird was kept: a pale part of a bird that has the colour of the paper or of the wash is
left out with them, and that is for whoever looks at the cut to see.

The result is byte for byte the same only with the versions scripts/plates/requirements.txt pins
(numpy, pillow, scipy): another version may round a pixel another way.
"""
import argparse
import hashlib
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

CARD_W, CARD_H = 446, 684
# The part of that frame a player sees between the card's title bar, its left icon column and
# its power box (measured on a local build at 1280 x 800; Wingsearch's own silhouettes sit in
# x 70-410, y 99-503 of the same frame). The bottom stops above the wingspan label ("30CM"),
# which a full-width plate would otherwise run under. Art is fitted into this box.
ART_BOX = (62, 90, 440, 452)


def _mode_colour(a):
    """The commonest colour among the lighter half of the pixels: the paper. (Over all pixels
    a dark, even scanner bed can outnumber a page whose tone varies.)"""
    flat = a.reshape(-1, 3)
    lum = flat.mean(axis=1)
    light = flat[lum >= np.percentile(lum, 50)]
    q = (light // 16).astype(np.int32)
    key = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
    top = np.bincount(key).argmax()
    return light[key == top].mean(axis=0)


def _paper(a):
    h, w, _ = a.shape
    b = max(4, min(h, w) // 40)
    border = np.concatenate([a[:b].reshape(-1, 3), a[-b:].reshape(-1, 3),
                             a[:, :b].reshape(-1, 3), a[:, -b:].reshape(-1, 3)])
    return np.median(border, axis=0)


def page_box(a, threshold=38):
    """Bounding box of the page: the largest connected region of paper-coloured pixels.

    Book scans show the scanner bed, the spine and the neighbouring page around the plate;
    all of that lies outside this box."""
    h, w, _ = a.shape
    paper = _mode_colour(a)
    near = np.sqrt(((a - paper) ** 2).sum(axis=2)) < threshold
    near = ndimage.binary_closing(near, iterations=4)
    lab, n = ndimage.label(near)
    if n == 0:
        return 0, 0, w, h
    areas = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
    big = int(np.argmax(areas)) + 1
    sl = ndimage.find_objects(lab)[big - 1]
    y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
    if (y1 - y0) * (x1 - x0) < 0.5 * h * w:  # no clear page: keep the whole scan
        return 0, 0, w, h
    # only a real page edge counts: what lies outside must be mostly not paper (scanner bed,
    # spine, facing page), otherwise the scan was already cropped and the box would cut the bird
    outside = np.ones((h, w), bool)
    outside[y0:y1, x0:x1] = False
    if outside.any() and near[outside].mean() > 0.3:
        return 0, 0, w, h
    iy, ix = round(0.015 * (y1 - y0)), round(0.015 * (x1 - x0))
    return x0 + ix, y0 + iy, x1 - ix, y1 - iy


WASH_TOLERANCE = 26
SPECK = 0.00004  # of the page: what is smaller, once a wash is left out, is a grain of it


def _to_line(a, start, end):
    """How far each pixel's colour is from the nearest colour between two colours."""
    step = end - start
    length = float((step * step).sum())
    if length == 0:
        return np.sqrt(((a - start) ** 2).sum(axis=2))
    along = np.clip(((a - start) * step).sum(axis=2) / length, 0, 1)
    return np.sqrt(((a - (start + along[..., None] * step)) ** 2).sum(axis=2))


def _washed(a, paper, colours, tolerance):
    """Where the page has the colour of a wash. A printed wash is grainy: a pixel counts by its own
    colour, and a grain of the wash, up to twice as far off, by the colour of the pixels around it."""
    def off(pixels):
        return np.minimum.reduce([_to_line(pixels, paper, np.asarray(colour, np.float32)) for colour in colours])
    own, around = off(a), off(ndimage.uniform_filter(a, size=(5, 5, 1)))
    return (own < tolerance) | ((around < tolerance) & (own < 2 * tolerance))


def colours_at(img, points, reach=4):
    """The colour of the scan at each of these places: the median of the pixels around it."""
    a = np.asarray(img.convert("RGB"))
    h, w, _ = a.shape
    found = []
    for x, y in points:
        if not (0 <= x < w and 0 <= y < h):
            sys.exit(f"wash {x},{y}: the page is {w} by {h}")
        found.append(np.median(a[max(0, y - reach):y + reach + 1, max(0, x - reach):x + reach + 1].reshape(-1, 3), axis=0))
    return found


def _closed_in(barrier, x, y, reach):
    """The area around a place that this barrier closes in (gaps of a few pixels count as closed),
    with whatever lies inside it; None where the barrier is open towards the page's edge."""
    lab, _ = ndimage.label(~ndimage.binary_closing(barrier, iterations=reach))
    here = lab[max(0, y - reach):y + reach + 1, max(0, x - reach):x + reach + 1]
    if not here.any():
        return None
    area = lab == np.bincount(here[here > 0]).argmax()  # the place itself may lie on a drawn line
    if area[0].any() or area[-1].any() or area[:, 0].any() or area[:, -1].any():
        return None
    return ndimage.binary_fill_holes(area)


def _pieces(mask, min_area, h, w):
    """The big pieces of a mask and the small ones close to a big one, as step 3 sorts them; a speck
    (a grain of the wash that was left) is no piece."""
    lab, n = ndimage.label(ndimage.binary_closing(mask, iterations=1))
    if n == 0:
        return mask
    areas = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
    kept = [j + 1 for j, v in enumerate(areas) if v >= min_area * h * w] or [int(np.argmax(areas)) + 1]
    near = ndimage.binary_dilation(np.isin(lab, kept), iterations=max(2, round(0.012 * max(h, w))))
    close = [j for j in np.unique(lab[near & (lab > 0)]) if j in kept or areas[j - 1] >= SPECK * h * w]
    return np.isin(lab, close) & mask


def extract(img: Image.Image, threshold=38, min_area=0.004, hole_area=0.003, wash=None, wash_tolerance=WASH_TOLERANCE, white=None,
            paper=None, leave_out=None):
    rgb = img.convert("RGB")
    a = np.asarray(rgb).astype(np.float32)
    px0, py0, px1, py1 = page_box(a, threshold)
    if (px0, py0, px1, py1) != (0, 0, a.shape[1], a.shape[0]):
        rgb = rgb.crop((px0, py0, px1, py1))
        a = np.asarray(rgb).astype(np.float32)
    h, w, _ = a.shape
    # the paper is the commonest colour; the border can be paper or the scanner bed around it
    if paper is None:
        paper = _mode_colour(a)
        border = _paper(a)
    else:  # the paper of the whole page, where a box holds little of it
        paper = border = np.asarray(paper, np.float32)
    dist = np.minimum(np.sqrt(((a - paper) ** 2).sum(axis=2)),
                      np.sqrt(((a - border) ** 2).sum(axis=2)))
    fg = ndimage.binary_opening(dist > threshold, iterations=1)
    # what the record says to leave out counts as paper from here on
    gone = None
    for n, (rx0, ry0, rx1, ry1) in enumerate(leave_out or [], 1):
        rx0, ry0, rx1, ry1 = max(0, rx0 - px0), max(0, ry0 - py0), min(w, rx1 - px0), min(h, ry1 - py0)
        if rx0 >= rx1 or ry0 >= ry1:
            return f"rectangle {n} under leaveOut is not on the page, or not in the box"
        if gone is None:
            gone = np.zeros_like(fg)
        gone[ry0:ry1, rx0:rx1] = True
    if gone is not None:
        fg &= ~gone
    # a wash is the paper tinted: its colours lie between the paper's and the colours the record names
    washed = None
    if wash:
        washed = _washed(a, paper, wash, wash_tolerance)
    if 1 - fg.mean() < 0.25 and washed is None:
        # hardly any paper: a painted scene or a tight crop. Keep it whole, as a rectangle,
        # rather than tearing it apart.
        rgba = rgb.copy(); rgba.putalpha(255)
        return {"rgba": rgba, "box": (0, 0, w, h), "size": (w, h), "page": [int(px0), int(py0), int(px1), int(py1)],
                "touches_edge": 4, "paper": [round(float(v)) for v in paper], "kept_components": 0,
                "coverage": 1.0, "scene": True}
    lab, n = ndimage.label(ndimage.binary_closing(fg, iterations=1))
    if n == 0:
        return None
    idx = np.arange(1, n + 1)
    areas = ndimage.sum(np.ones_like(lab), lab, index=idx)
    objs = ndimage.find_objects(lab)
    kept = []
    for i in idx:
        if areas[i - 1] < min_area * h * w:
            continue
        sl = objs[i - 1]
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        bh, bw = y1 - y0, x1 - x0
        # wide, short shapes at the top or bottom are plate titles and captions
        if bh < 0.06 * h and bw > 4 * bh and (y0 > 0.75 * h or y1 < 0.25 * h):
            continue
        # a printed frame line around the picture, or a strip along the page edge
        if bh > 0.6 * h and bw > 0.6 * w and areas[i - 1] / (bh * bw) < 0.05:
            continue
        if (bw < 0.04 * w and bh > 0.5 * h) or (bh < 0.04 * h and bw > 0.5 * w):
            continue
        kept.append(int(i))
    if not kept:
        kept = [int(np.argmax(areas)) + 1]
    big = np.isin(lab, kept)
    ys, xs = np.nonzero(big)
    m = round(0.02 * max(h, w))
    y0, y1 = max(0, ys.min() - m), min(h, ys.max() + 1 + m)
    x0, x1 = max(0, xs.min() - m), min(w, xs.max() + 1 + m)
    inside = np.zeros_like(fg)
    inside[y0:y1, x0:x1] = True
    # small pieces (leaves, feet, a stray feather) count when they sit close to a big one;
    # caption letters and plate numbers sit further off and are dropped
    near = ndimage.binary_dilation(big, iterations=max(2, round(0.012 * max(h, w))))
    touching = np.unique(lab[near & (lab > 0)])
    mask = np.isin(lab, touching) & fg & inside
    if washed is not None or white:
        drawn = ndimage.binary_opening(fg & ~washed, iterations=1) if washed is not None else fg
        pale = np.zeros_like(mask)
        reach = max(2, round(0.004 * max(h, w)))
        for n, (x, y) in enumerate(white or [], 1):
            x, y = x - px0, y - py0
            if not (0 <= x < w and 0 <= y < h):
                return f"place {n} under white is not on the page, or not in the box"
            if drawn[max(0, y - reach):y + reach + 1, max(0, x - reach):x + reach + 1].mean() > 0.5:
                continue  # it is drawn in a colour of its own there, and kept as that
            area = _closed_in(drawn, x, y, reach)
            if area is None:
                area = _closed_in(fg, x, y, reach)
            if area is None:
                return f"place {n} under white: neither the drawing nor the wash closes a pale area in there"
            pale |= area
        if washed is not None:
            mask = _pieces((mask & drawn) | pale, min_area, h, w)
            if not mask.any():
                return None
        else:
            mask = mask | pale
    filled = ndimage.binary_fill_holes(mask)
    holes, nh = ndimage.label(filled & ~mask)
    if nh:
        hs = ndimage.sum(np.ones_like(holes), holes, index=np.arange(1, nh + 1))
        small = np.isin(holes, [j + 1 for j, v in enumerate(hs) if v < hole_area * h * w])
        if washed is not None:
            small &= ~(washed & (dist > threshold))  # a gap that holds the wash stays open
        if gone is not None:
            small &= ~gone  # and so does what was left out
        mask = mask | small
    ys, xs = np.nonzero(mask)
    if len(ys):
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    # soft edge: ramp on the distance from the paper colour, so antialiased strokes stay soft
    ramp = np.clip((dist - threshold * 0.4) / (threshold * 0.8), 0, 1)
    if washed is not None:
        ramp = np.where(washed, 0, ramp)  # the wash beside the picture is as clear as the paper
    alpha = np.where(mask, 1.0, np.where(inside, ramp * ndimage.binary_dilation(mask, iterations=2), 0))
    if gone is not None:
        alpha = np.where(gone, 0, alpha)  # no soft edge of what was left out either
    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    rgba = rgb.copy()
    rgba.putalpha(alpha_img)
    touches = int(y0 <= 2) + int(x0 <= 2) + int(y1 >= h - 2) + int(x1 >= w - 2)
    return {"rgba": rgba, "box": (int(x0), int(y0), int(x1), int(y1)), "size": (w, h),
            "page": [int(px0), int(py0), int(px1), int(py1)],
            "touches_edge": touches, "paper": [round(float(v)) for v in paper],
            "kept_components": len(kept), "coverage": round(float(mask.mean()), 4)}


def to_card(ex, pad=0.03):
    """Fit the cut-out into the art box of the card, centred, without mirroring it."""
    x0, y0, x1, y1 = ex["box"]
    crop = ex["rgba"].crop((x0, y0, x1, y1))
    cw, ch = crop.size
    bx0, by0, bx1, by1 = ART_BOX
    bw, bh = bx1 - bx0, by1 - by0
    s = min(bw * (1 - 2 * pad) / cw, bh * (1 - 2 * pad) / ch, 2.0)
    nw, nh = max(1, round(cw * s)), max(1, round(ch * s))
    crop = crop.resize((nw, nh), Image.LANCZOS)
    card = Image.new("RGBA", (CARD_W, CARD_H), (0, 0, 0, 0))
    card.alpha_composite(crop, (bx0 + (bw - nw) // 2, by0 + (bh - nh) // 2))
    return card, {"scale": round(s, 3), "box_fill": round((nw * nh) / (bw * bh), 3),
                  "art_aspect": round(cw / ch, 3)}


def kept_as_scanned(ex, card, pad=0.03):
    """(the card's pixels that are kept whole, how many of them are not the scan's own, the pixels the card draws).

    Step 5 scales what was kept to the card with one resize. Here the scan itself, with nothing
    left out, is cropped to the same box and resized the same way; a pixel of the card is the
    scan's pixel when the two are the same three numbers. A pixel counts as kept whole when
    everything the resize reads for it was kept whole: at an edge of what was kept the resize
    reads kept and left-out pixels together, and a pixel there is a mix of them by its nature.
    This is the picture before it is written as WebP, which is lossy for every plate alike."""
    x0, y0, x1, y1 = ex["box"]
    kept = ex["rgba"].crop((x0, y0, x1, y1))
    cw, ch = kept.size
    bx0, by0, bx1, by1 = ART_BOX
    bw, bh = bx1 - bx0, by1 - by0
    s = min(bw * (1 - 2 * pad) / cw, bh * (1 - 2 * pad) / ch, 2.0)
    nw, nh = max(1, round(cw * s)), max(1, round(ch * s))
    ox, oy = bx0 + (bw - nw) // 2, by0 + (bh - nh) // 2
    drawn = np.asarray(card)
    got = drawn[oy:oy + nh, ox:ox + nw]
    if got.shape[:2] != (nh, nw) or int((drawn[..., 3] > 0).sum()) != int((got[..., 3] > 0).sum()):
        raise ValueError("the card is not laid out as to_card() lays it out")
    scan = np.asarray(kept.convert("RGB").resize((nw, nh), Image.LANCZOS)).astype(np.int16)
    # the resize reads three pixels of the card to each side, which is 3 / s pixels of the scan
    reach = int(np.ceil(3 / s)) if s < 1 else 3
    whole = ndimage.binary_erosion(np.asarray(kept)[..., 3] == 255, structure=np.ones((3, 3), bool), iterations=reach)
    inside = np.asarray(Image.fromarray((whole * 255).astype(np.uint8)).resize((nw, nh), Image.BOX)) == 255
    inside &= got[..., 3] == 255
    differs = np.abs(got[..., :3].astype(np.int16) - scan).max(axis=2) > 0
    return int(inside.sum()), int((inside & differs).sum()), int((drawn[..., 3] > 0).sum())


def webp_bytes(img, quality=80):
    b = io.BytesIO()
    img.save(b, "WEBP", quality=quality, method=6)
    return b.getvalue()


TURNS = {90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}


def cut_out(scan, settings=None):
    """What is kept of a scan, at the scan's own size, and the same fitted to the card."""
    settings = settings or {}
    img = Image.open(scan).convert("RGB")
    if settings.get("turn"):
        img = img.transpose(TURNS[settings["turn"]])
    # the places a record names are in pixels of the turned page, like the box
    wash = paper = None
    if settings.get("wash"):
        wash = colours_at(img, settings["wash"])
        whole = np.asarray(img).astype(np.float32)
        x0, y0, x1, y1 = page_box(whole, settings.get("threshold", 38))
        paper = _mode_colour(whole[y0:y1, x0:x1])
    white = settings.get("white")
    leave_out = settings.get("leaveOut")
    if settings.get("box"):
        bx, by = settings["box"][0], settings["box"][1]
        img = img.crop(tuple(settings["box"]))
        white = white and [[x - bx, y - by] for x, y in white]
        leave_out = leave_out and [[x0 - bx, y0 - by, x1 - bx, y1 - by] for x0, y0, x1, y1 in leave_out]
    ex = extract(img, threshold=settings.get("threshold", 38), min_area=settings.get("minArea", 0.004),
                 hole_area=settings.get("holeArea", 0.003), wash=wash,
                 wash_tolerance=settings.get("washTolerance", WASH_TOLERANCE), white=white, paper=paper,
                 leave_out=leave_out)
    if ex is None:
        sys.exit(f"{scan}: nothing but paper was found")
    if isinstance(ex, str):
        sys.exit(f"{scan}: {ex}")
    card, _ = to_card(ex)
    return ex, card


def cut(scan, settings=None):
    """The picture of a plate, as WebP bytes, from the scan and the record's settings."""
    return webp_bytes(cut_out(scan, settings)[1])


def _cut_again(job):
    """(what is wrong with the cut, or None; for a plate whose painted scene was left out, its pixels kept whole, how many are not the scan's, the pixels it draws)."""
    key, bird, scan, settings, pinned, scene_left_out = job
    ex, card = cut_out(scan, settings)
    data = webp_bytes(card)
    measure = kept_as_scanned(ex, card) if scene_left_out else None
    if [len(data), hashlib.sha256(data).hexdigest()] != pinned:
        return f"{key} {bird}: the cut is not the picture the record pins", measure
    if measure and measure[1]:
        return f"{key} {bird}: {measure[1]} of the {measure[0]} pixels that are kept whole are not the scan's own", measure
    return None, measure


def check(folder, jobs=1):
    here = Path(__file__).resolve().parent
    records = json.loads((here / "records.json").read_text())["plates"]
    wanted = {record["fetched"]["rendition"]["sha256"] for record in records.values()}
    # A file is hashed only if a rendition of the fetch table has its size.
    sizes = {int(row.split("\t")[4]) for row in (here / "fetched.tsv").read_text().split("\n")[1:] if row and row.split("\t")[1] == "rendition"}
    found = {}
    for path in Path(folder).rglob("*"):
        if path.is_file() and not path.is_symlink() and path.stat().st_size in sizes:
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if digest in wanted:
                found.setdefault(digest, path)
    problems, work = [], []
    for key, record in records.items():
        scan = found.get(record["fetched"]["rendition"]["sha256"])
        if scan is None:
            problems.append(f"{key} {record['bird']}: the file its picture was cut from is not in {folder}")
        else:
            work.append((key, record["bird"], scan, record.get("cut"), [record["picture"]["bytes"], record["picture"]["sha256"]],
                         "scene" in record))
    if jobs > 1:
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(jobs) as pool:
            done = list(pool.map(_cut_again, work, chunksize=4))
    else:
        done = list(map(_cut_again, work))
    problems += [problem for problem, _ in done if problem]
    if problems:
        sys.exit("\n".join(problems) + f"\n{len(problems)} problem(s).")
    print(f"{len(records)} pictures are what this script cuts from the fetched files with the records' settings.")
    measures = [measure for _, measure in done if measure]
    if measures:
        whole, drawn = sum(inside for inside, _, _ in measures), sum(drawn for _, _, drawn in measures)
        shares = [100 * inside / drawn for inside, _, drawn in measures]
        print(f"{len(measures)} of them are plates whose painted scene was left out: {whole} of the {drawn} pixels their cards draw are kept whole "
              f"({100 * whole / drawn:.1f}%; from {min(shares):.1f}% to {max(shares):.1f}% a plate), "
              "and each of those is the scan's own pixel after the one resize.")


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("scan", nargs="?", help="the scan of the plate's page")
    parser.add_argument("out", nargs="?", help="where to write the picture (a .webp)")
    parser.add_argument("--check", metavar="FOLDER", help="cut every plate again from the fetched files in this folder")
    parser.add_argument("--jobs", type=int, default=1, help="with --check: how many plates to cut at a time")
    parser.add_argument("--turn", type=int, choices=sorted(TURNS))
    parser.add_argument("--box", help="left,top,right,bottom in pixels of the turned page")
    parser.add_argument("--threshold", type=float)
    parser.add_argument("--min-area", type=float, dest="minArea")
    parser.add_argument("--hole-area", type=float, dest="holeArea")
    parser.add_argument("--wash", action="append", metavar="X,Y", help="a place in a painted sky or water, in pixels of the turned page; may be given more than once")
    parser.add_argument("--wash-tolerance", type=float, dest="washTolerance")
    parser.add_argument("--white", action="append", metavar="X,Y", help="a place in a pale part of the bird, in pixels of the turned page; may be given more than once")
    parser.add_argument("--leave-out", action="append", dest="leaveOut", metavar="X0,Y0,X1,Y1",
                        help="a rectangle of the turned page whose drawing is left out like the paper; may be given more than once")
    args = parser.parse_args()
    if args.check:
        return check(args.check, args.jobs)
    if not (args.scan and args.out):
        parser.error("a scan and a place for the picture, or --check <folder>")
    settings = {name: getattr(args, name) for name in ("turn", "threshold", "minArea", "holeArea", "washTolerance") if getattr(args, name) is not None}
    if args.box:
        settings["box"] = [int(n) for n in args.box.split(",")]
    for name in ("wash", "white", "leaveOut"):
        if getattr(args, name):
            settings[name] = [[int(n) for n in place.split(",")] for place in getattr(args, name)]
    Path(args.out).write_bytes(cut(args.scan, settings))


if __name__ == "__main__":
    main()
