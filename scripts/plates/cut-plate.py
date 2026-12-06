#!/usr/bin/env python3
"""Cuts a scan of a plate to the card: finds the bird, drops the paper, fits the card frame.

    scripts/plates/cut-plate.py <scan> <out.webp> [--turn 90] [--box x0,y0,x1,y1]
                                [--threshold 38] [--min-area 0.004] [--hole-area 0.003]
                                [--large <out-large.webp>]
                                # --large: also the larger picture a card's page draws, and
                                # the entry of the record that pins it
    scripts/plates/cut-plate.py --check <folder> [--jobs 8] [--records <file>] [--large-in <folder>]
                                # cut every plate again from the fetched files and compare
                                # with the pictures its record pins (--records and --large-in:
                                # another record file and another folder of larger pictures,
                                # to try the check on changed copies)

This is the cutter of the plate survey that picked the pack's first plates, as it is at the
survey's commit that records.json names, less two options the pack never used (a mirror image, a
frame of another size); every picture of the pack was cut by it, and --check shows that it still
makes each of them byte for byte. No model of any kind is involved, and no pixel of a scan is
redrawn, recoloured or mirrored: a pixel of the scan is kept or left out, and the kept part is
scaled to the card. Steps:
  0. crop a book scan to its page (the largest paper-coloured region);
     A scan with hardly any paper (a painted scene, a tight crop) is kept whole instead.
  1. estimate the paper colour (the commonest colour) and the border colour;
  2. foreground = pixels clearly darker or more saturated than the paper;
  3. connected components; small ones (plate numbers, captions, specks) are dropped;
  4. inside the box around the kept components, drawn pixels (and small enclosed holes) become
     opaque and the paper transparent, with a soft edge, so the card's own background shows
     through;
  5. crop to the kept components and fit them, centred and without upscaling past 2x, into
     the visible art box of the card frame (446 x 684, the size of the site's silhouettes).

What a record's "cut" may set, and nothing else:
  turn       a quarter turn clockwise (90, 180 or 270) for a plate that is bound sideways;
  box        a part of the turned page, in pixels (left, top, right, bottom): the printed tint
             block of a plate that has one, or the one picture of a page that holds several;
  threshold, minArea, holeArea   the cutter's own three numbers, where its defaults do not do.
A record without "cut" was cut from the whole scan with the defaults.

The larger picture (src/assets/cards/birds-plates/large/<id>.webp) is the same cut-out, from the
same scan with the same settings, with more of the scan's pixels: a card's page draws the bird
larger than the card does, and on a screen with two or three device pixels to a CSS pixel the
card's picture is soft there. It holds the bird's box and nothing around it, fitted into PAGE_BOX
by the same resize as the card's picture (Lanczos, no sharpening), and it is never larger than the
cut-out is in the scan: a pixel of it is a pixel of the scan or several of them made into one,
never one made into several. Where a scan has too few pixels for that, the larger picture can be
made by an upscaler instead (upscale-plate.py, which says what it may and may not do); this script
makes none of those, and holds them: by what they are when made small again, and by their outline,
which has to be this cutter's.

--check needs the folder that holds the fetched files (they are not in the repository; a file is
known by its SHA-256, as in check-fetched.py). It reads records.json and decisions.json, cuts
every plate from the rendition its record names and fails where the bytes are not the picture the
record pins, for the plates of the pack and for those that are held back. A larger picture that
comes from the scan alone is cut again as well and compared byte for byte. One that an upscaler
enlarged cannot be made again without the upscaler, so it is read from the pack and held to three
things: its bytes are the ones the record pins, its transparency is exactly what this cutter makes
of the scan at that size, and made small again to the scan's own pixels it is the scan's cut-out,
within the bounds below (SMALL_AGAIN).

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
# Where the larger pictures of the pack are.
LARGE = Path(__file__).resolve().parents[2] / "src/assets/cards/birds-plates/large"
# The part of that frame a player sees between the card's title bar, its left icon column and
# its power box (measured on a local build at 1280 x 800; Wingsearch's own silhouettes sit in
# x 70-410, y 99-503 of the same frame). The bottom stops above the wingspan label ("30CM"),
# which a full-width plate would otherwise run under. Art is fitted into this box.
ART_BOX = (62, 90, 440, 452)

# The larger picture, for a card's page. The page lays the bird's box into a frame so that the box
# is at most 0.9 of the frame's width and at most 1.425 of that width tall (plate-frame.ts: the
# margins, and the tallest frame), and on a phone 390 CSS pixels wide the frame is 358 wide. This
# box is twice that: what such a phone draws at two device pixels to a CSS pixel. The picture is
# the bird's box fitted into it, and never larger than the box is in the scan.
PAGE_BOX = (644, 1020)
# A larger picture is made only where it is worth a second file: at least this much wider (and so
# taller) than the bird's box in the card's picture.
WORTH = 1.25
# The WebP quality of a larger picture. The card's picture is written at 80. At 80 the larger
# pictures of the pack are more than 50 MB, and they were to stay under 40: of the two ways there,
# fewer pixels or a lower quality, the lower quality stays closer to the scan on a phone's screen
# (the README has the numbers). There are three kinds of larger picture, and each has its quality.
# One that was made smaller than the bird is in the scan has the most pixels and loses the least
# at a low quality: LARGE_QUALITY. One that has the scan's pixels as they are has the fewest, a
# screen enlarges it the most, and a low quality shows in it: WHOLE_QUALITY. One that an upscaler
# enlarged is written at the card's own quality, ENLARGED_QUALITY: it is looked at before it is
# taken, and what was looked at is the file.
LARGE_QUALITY = 45
WHOLE_QUALITY = 70
ENLARGED_QUALITY = 80
# Where the scan's cut-out is less than this share of what PAGE_BOX would take, or too little for
# a larger picture at all (WORTH), an upscaler may enlarge it (upscale-plate.py), to PAGE_BOX at
# most and to no more than its own factor.
UPSCALE_BELOW = 0.67
# How close an enlarged picture has to stay to the scan's cut-out when it is made small again to the
# cut-out's size (Lanczos, as everywhere here). A picture that was resized and written as WebP is
# never its cut exactly: the grain of the paper goes. So the measure stands beside the same
# measure of the cut-out enlarged plainly and written the same way (small_again() below), over the
# pixels the cut keeps whole. Differences are of the colour values, 0 to 255, averaged over the
# three colours. `mean`: the picture's mean difference as a share of the plain enlargement's; a
# network that gives back what it was given is closer to the cut than the plain enlargement is,
# and one that repaints is farther. `worst`: the most by which a block of 8 by 8 pixels may be
# farther from the cut than the same block of the plain enlargement; a detail that was repainted
# shows in its block, a pixel of noise does not. Both were set on a sample of eight plates (the
# README has the table): the network that was taken came to 0.66 to 0.79 and to 0.15 to 1.81 there,
# three networks that were not taken to 1.03 and more, and the plain enlargement itself, made
# twice as large first, to 2.30 in its worst block.
SMALL_AGAIN = {"mean": 0.9, "worst": 4.0}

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


def extract(img: Image.Image, threshold=38, min_area=0.004, hole_area=0.003):
    rgb = img.convert("RGB")
    a = np.asarray(rgb).astype(np.float32)
    px0, py0, px1, py1 = page_box(a, threshold)
    if (px0, py0, px1, py1) != (0, 0, a.shape[1], a.shape[0]):
        rgb = rgb.crop((px0, py0, px1, py1))
        a = np.asarray(rgb).astype(np.float32)
    h, w, _ = a.shape
    # the paper is the commonest colour; the border can be paper or the scanner bed around it
    paper = _mode_colour(a)
    border = _paper(a)
    dist = np.minimum(np.sqrt(((a - paper) ** 2).sum(axis=2)),
                      np.sqrt(((a - border) ** 2).sum(axis=2)))
    fg = ndimage.binary_opening(dist > threshold, iterations=1)
    if 1 - fg.mean() < 0.25:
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
    filled = ndimage.binary_fill_holes(mask)
    holes, nh = ndimage.label(filled & ~mask)
    if nh:
        hs = ndimage.sum(np.ones_like(holes), holes, index=np.arange(1, nh + 1))
        small = np.isin(holes, [j + 1 for j, v in enumerate(hs) if v < hole_area * h * w])
        mask = mask | small
    ys, xs = np.nonzero(mask)
    if len(ys):
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    # soft edge: ramp on the distance from the paper colour, so antialiased strokes stay soft
    ramp = np.clip((dist - threshold * 0.4) / (threshold * 0.8), 0, 1)
    alpha = np.where(mask, 1.0, np.where(inside, ramp * ndimage.binary_dilation(mask, iterations=2), 0))
    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    rgba = rgb.copy()
    rgba.putalpha(alpha_img)
    touches = int(y0 <= 2) + int(x0 <= 2) + int(y1 >= h - 2) + int(x1 >= w - 2)
    return {"rgba": rgba, "box": (int(x0), int(y0), int(x1), int(y1)), "size": (w, h),
            "page": [int(px0), int(py0), int(px1), int(py1)],
            "touches_edge": touches, "paper": [round(float(v)) for v in paper],
            "kept_components": len(kept), "coverage": round(float(mask.mean()), 4)}


def card_fit(cw, ch, pad=0.03):
    """How a cut-out of cw by ch pixels is fitted into the art box of the card: the scale and the size."""
    bx0, by0, bx1, by1 = ART_BOX
    bw, bh = bx1 - bx0, by1 - by0
    s = min(bw * (1 - 2 * pad) / cw, bh * (1 - 2 * pad) / ch, 2.0)
    return s, (max(1, round(cw * s)), max(1, round(ch * s)))


def to_card(ex, pad=0.03):
    """Fit the cut-out into the art box of the card, centred, without mirroring it."""
    x0, y0, x1, y1 = ex["box"]
    crop = ex["rgba"].crop((x0, y0, x1, y1))
    cw, ch = crop.size
    bx0, by0, bx1, by1 = ART_BOX
    bw, bh = bx1 - bx0, by1 - by0
    s, (nw, nh) = card_fit(cw, ch, pad)
    crop = crop.resize((nw, nh), Image.LANCZOS)
    card = Image.new("RGBA", (CARD_W, CARD_H), (0, 0, 0, 0))
    card.alpha_composite(crop, (bx0 + (bw - nw) // 2, by0 + (bh - nh) // 2))
    return card, {"scale": round(s, 3), "box_fill": round((nw * nh) / (bw * bh), 3),
                  "art_aspect": round(cw / ch, 3)}


def bird(ex):
    """The cut-out at the scan's own pixels: the box around what was kept, and nothing else."""
    return ex["rgba"].crop(ex["box"])


def page_size(cw, ch, most=1.0):
    """The size of the larger picture for a cut-out of cw by ch pixels of the scan: fitted into
    PAGE_BOX, and at most `most` times the cut-out (1 for a picture that comes from the scan alone)."""
    s = min(PAGE_BOX[0] / cw, PAGE_BOX[1] / ch, most)
    return max(1, round(cw * s)), max(1, round(ch * s))


def share(cw, ch):
    """How much of what PAGE_BOX would take the scan's cut-out has: 1 and more where the scan has it all."""
    return max(cw / PAGE_BOX[0], ch / PAGE_BOX[1])


def worth(size, cw, ch):
    """Whether a larger picture of that size is worth a second file beside the card's picture."""
    return size[0] >= WORTH * card_fit(cw, ch)[1][0]


def small(cw, ch):
    """Whether the scan has too little of the bird for a card's page, so that an upscaler may enlarge
    the cut-out: less than UPSCALE_BELOW of what PAGE_BOX would take, or so little that a larger
    picture of the scan's own pixels is not worth its file."""
    return share(cw, ch) < UPSCALE_BELOW or not worth(page_size(cw, ch), cw, ch)


def to_page(ex):
    """The larger picture from the scan alone: the cut-out fitted into PAGE_BOX and never enlarged.
    None where the scan has hardly more of the bird than the card's picture already shows."""
    crop = bird(ex)
    size = page_size(*crop.size)
    if not worth(size, *crop.size):
        return None
    return crop if size == crop.size else crop.resize(size, Image.LANCZOS)


def quality(size, scan):
    """The WebP quality a larger picture of this size is written at, for a bird of that size in the scan."""
    if size[0] < scan[0] or size[1] < scan[1]:
        return LARGE_QUALITY
    return WHOLE_QUALITY if tuple(size) == tuple(scan) else ENLARGED_QUALITY


def outline(ex, size):
    """The transparency of the cut-out at a size: the cut's own mask, resized as every picture here is."""
    crop = bird(ex)
    return (crop if size == crop.size else crop.resize(size, Image.LANCZOS)).getchannel("A")


def small_again(picture, ex):
    """How far a larger picture is from the scan's cut-out when it is made small again to the
    cut-out's size, beside the cut-out's own plain enlargement: the cut-out resized to the picture's
    size and written as the picture is (WebP, at the quality of that size), made small again the same way.
    `mean` is the picture's mean difference from the cut as a share of the plain enlargement's, and
    `worst` the most by which a block of 8 by 8 pixels is farther from the cut than the same block
    of the plain enlargement (see SMALL_AGAIN). A pixel counts where the cut keeps it and everything
    within three pixels of it whole: at the cut's edge the paper is mixed in."""
    crop = bird(ex)
    scan = np.asarray(crop)
    whole = ndimage.binary_erosion(scan[..., 3] == 255, iterations=3)
    if not whole.any():
        return None

    def apart(larger):
        small = larger.convert("RGBA")
        if small.size != crop.size:
            small = small.resize(crop.size, Image.LANCZOS)
        return np.abs(scan[..., :3].astype(np.float64) - np.asarray(small)[..., :3].astype(np.float64)).mean(axis=2)

    plain = crop if picture.size == crop.size else crop.resize(picture.size, Image.LANCZOS)
    made, base = apart(picture), apart(Image.open(io.BytesIO(webp_bytes(plain, quality(plain.size, crop.size)))))
    if not base[whole].mean() > 0:
        return None
    h, w = (n // 8 * 8 for n in whole.shape)
    blocks = lambda a: a[:h, :w].reshape(h // 8, 8, w // 8, 8).sum(axis=(1, 3))
    counted, farther = blocks(whole.astype(np.float64)), blocks((made - base) * whole)
    full = counted >= 32
    worst = float((farther[full] / counted[full]).max()) if full.any() else float((made - base)[whole].mean())
    return {"mean": round(float(made[whole].mean() / base[whole].mean()), 2), "worst": round(worst, 2)}


def webp_bytes(img, quality=80):
    b = io.BytesIO()
    img.save(b, "WEBP", quality=quality, method=6)
    return b.getvalue()


TURNS = {90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}


def cut_out(scan, settings=None):
    """What the cutter keeps of a scan, with the record's settings: the cut-out both pictures are made from."""
    settings = settings or {}
    img = Image.open(scan).convert("RGB")
    if settings.get("turn"):
        img = img.transpose(TURNS[settings["turn"]])
    if settings.get("box"):
        img = img.crop(tuple(settings["box"]))
    ex = extract(img, threshold=settings.get("threshold", 38), min_area=settings.get("minArea", 0.004),
                 hole_area=settings.get("holeArea", 0.003))
    if ex is None:
        sys.exit(f"{scan}: nothing but paper was found")
    return ex


def cut(scan, settings=None):
    """The picture of a plate, as WebP bytes, from the scan and the record's settings."""
    card, _ = to_card(cut_out(scan, settings))
    return webp_bytes(card)


def pinned(data, ex):
    """The record's entry for a larger picture: its size, its bytes and where the scan stands beside it."""
    crop = bird(ex)
    return {"size": list(Image.open(io.BytesIO(data)).size), "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(), "scan": list(crop.size)}


def large_problems(ex, record, data):
    """What is wrong with a plate's larger picture, as the record pins it. `data` is the file's bytes
    where the picture was enlarged by an upscaler (it is then read, not made), and None otherwise."""
    entry = record.get("large")
    crop = bird(ex)
    plain = to_page(ex)
    if entry is None:
        return []
    if entry.get("scan") != list(crop.size):
        return [f'"large.scan": the bird is {crop.size[0]} by {crop.size[1]} pixels in the scan, not {entry.get("scan")}']
    if "upscaled" not in entry:
        if plain is None:
            return ['"large": the scan has too little for a larger picture, and the record pins one']
        made = webp_bytes(plain, quality(plain.size, crop.size))
        if pinned(made, ex) != entry:
            return ["the larger picture is not what this script cuts from the scan"]
        return []
    # Enlarged by an upscaler: held by what it is, not made again.
    if data is None:
        return ["the larger picture was enlarged by an upscaler and is not in the pack to be read"]
    if {name: value for name, value in pinned(data, ex).items()} != {name: entry.get(name) for name in ("size", "bytes", "sha256", "scan")}:
        return ['"large": the size, the bytes or the SHA-256 are not those of the larger picture in the pack']
    picture = Image.open(io.BytesIO(data)).convert("RGBA")
    found = []
    factor = entry["upscaled"].get("factor")
    if picture.size != page_size(*crop.size, most=factor):
        found.append(f"the larger picture is {picture.size}, and an upscaler of factor {factor} gives {page_size(*crop.size, most=factor)} for this scan")
    elif not np.array_equal(np.asarray(picture.getchannel("A")), np.asarray(outline(ex, picture.size))):
        found.append("the outline of the larger picture is not this cutter's: its transparency is not the cut's own mask at that size")
    apart = small_again(picture, ex)
    if apart != entry["upscaled"].get("small"):
        found.append(f'"large.upscaled.small": made small again the picture is {apart} from the scan, not {entry["upscaled"].get("small")}')
    if apart is None or any(apart[name] > SMALL_AGAIN[name] for name in SMALL_AGAIN):
        found.append(f"made small again the larger picture is {apart} from the scan's cut-out beside its plain enlargement, past the bounds {SMALL_AGAIN}")
    return found


def _cut_again(job):
    key, record, scan, enlarged = job
    ex = cut_out(scan, record.get("cut"))
    data = webp_bytes(to_card(ex)[0])
    found = []
    if [len(data), hashlib.sha256(data).hexdigest()] != [record["picture"]["bytes"], record["picture"]["sha256"]]:
        found.append("the cut is not the picture the record pins")
    found += large_problems(ex, record, enlarged)
    return [f"{key} {record['bird']}: {problem}" for problem in found]


def check(folder, jobs=1, records=None, large=None):
    here = Path(__file__).resolve().parent
    records = json.loads((records or here / "records.json").read_text())["plates"]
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
            continue
        # A larger picture that an upscaler enlarged is read from the pack: it is held, not made again.
        enlarged = None
        if "upscaled" in (record.get("large") or {}):
            path = (large or LARGE) / f"{key}.webp"
            enlarged = path.read_bytes() if path.exists() else None
        work.append((key, record, scan, enlarged))
    if jobs > 1:
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(jobs) as pool:
            problems += [problem for found in pool.map(_cut_again, work, chunksize=4) for problem in found]
    else:
        problems += [problem for found in map(_cut_again, work) for problem in found]
    if problems:
        sys.exit("\n".join(problems) + f"\n{len(problems)} problem(s).")
    larger = [record["large"] for record in records.values() if "large" in record]
    enlarged = sum("upscaled" in entry for entry in larger)
    print(f"{len(records)} pictures are what this script cuts from the fetched files with the records' settings, "
          f"and so are {len(larger) - enlarged} larger pictures; {enlarged} larger pictures that an upscaler enlarged "
          f"are the files the records pin, with this cutter's outline, and are the scan's cut-out when made small again.")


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
    parser.add_argument("--large", metavar="FILE", help="also write the larger picture a card's page draws (a .webp), and print the record's entry for it")
    parser.add_argument("--records", type=Path, help="with --check: another record file than records.json")
    parser.add_argument("--large-in", type=Path, dest="large_in", help="with --check: another folder of larger pictures than the pack's")
    args = parser.parse_args()
    if args.check:
        return check(args.check, args.jobs, args.records, args.large_in)
    if not (args.scan and args.out):
        parser.error("a scan and a place for the picture, or --check <folder>")
    settings = {name: getattr(args, name) for name in ("turn", "threshold", "minArea", "holeArea") if getattr(args, name) is not None}
    if args.box:
        settings["box"] = [int(n) for n in args.box.split(",")]
    ex = cut_out(args.scan, settings)
    Path(args.out).write_bytes(webp_bytes(to_card(ex)[0]))
    if args.large:
        write_large(ex, Path(args.large))


def write_large(ex, path):
    """The larger picture from the scan alone, and what to do where the scan has too little for the page."""
    crop, picture = bird(ex), to_page(ex)
    have = share(*crop.size)
    if picture is None:
        print(f"No larger picture: the bird is {crop.size[0]} by {crop.size[1]} pixels in the scan, which is less than "
              f"{WORTH} times its size in the card's picture.", file=sys.stderr)
    else:
        data = webp_bytes(picture, quality(picture.size, crop.size))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        print('"large": ' + json.dumps(pinned(data, ex)))
    if small(*crop.size):
        print(f"The scan has {have:.2f} of the pixels a card's page draws at two device pixels to a CSS pixel "
              f"({PAGE_BOX[0]} by {PAGE_BOX[1]} at most). Below {UPSCALE_BELOW}, or where it has too little for a larger "
              f"picture at all, an upscaler may enlarge the picture: scripts/plates/upscale-plate.py.", file=sys.stderr)


if __name__ == "__main__":
    main()
