#!/usr/bin/env python3
"""Cuts a scan of a plate to the card: finds the bird, drops the paper, fits the card frame.

    scripts/plates/cut-plate.py <scan> <out.webp> [--turn 90] [--box x0,y0,x1,y1]
                                [--threshold 38] [--min-area 0.004] [--hole-area 0.003]
    scripts/plates/cut-plate.py --check <folder> [--jobs 8]
                                # cut every plate again from the fetched files and compare
                                # with the picture its record pins

This is the cutter of the plate survey that picked the pack's first plates, as it is at the
survey's commit that records.json names, less two options the pack never used (a mirror image, a
frame of another size); every picture of the pack was cut by it, and --check shows that it still
makes each cut byte for byte. No model of any kind is involved, and no pixel of a scan is
redrawn, recoloured or mirrored: a pixel of the scan is kept or left out, and the kept part is
scaled to the card. A plate that was edited afterwards is that cut with its opacity changed by
style/plate_style.py, which loads this file as a module and has a check of its own. Steps:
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

--check needs the folder that holds the fetched files (they are not in the repository; a file is
known by its SHA-256, as in check-fetched.py). It reads records.json and decisions.json, cuts
every plate from the rendition its record names and fails where the bytes are not the picture the
record pins, for the plates of the pack and for those that are held back.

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


def webp_bytes(img, quality=80):
    b = io.BytesIO()
    img.save(b, "WEBP", quality=quality, method=6)
    return b.getvalue()


TURNS = {90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}


def cut(scan, settings=None):
    """The picture of a plate, as WebP bytes, from the scan and the record's settings."""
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
    card, _ = to_card(ex)
    return webp_bytes(card)


def _cut_again(job):
    key, bird, scan, settings, pinned = job
    data = cut(scan, settings)
    if [len(data), hashlib.sha256(data).hexdigest()] != pinned:
        return f"{key} {bird}: the cut is not the picture the record pins"
    return None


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
            work.append((key, record["bird"], scan, record.get("cut"), [record["picture"]["bytes"], record["picture"]["sha256"]]))
    if jobs > 1:
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(jobs) as pool:
            problems += [problem for problem in pool.map(_cut_again, work, chunksize=4) if problem]
    else:
        problems += [problem for problem in map(_cut_again, work) if problem]
    if problems:
        sys.exit("\n".join(problems) + f"\n{len(problems)} problem(s).")
    print(f"{len(records)} pictures are what this script cuts from the fetched files with the records' settings.")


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
    args = parser.parse_args()
    if args.check:
        return check(args.check, args.jobs)
    if not (args.scan and args.out):
        parser.error("a scan and a place for the picture, or --check <folder>")
    settings = {name: getattr(args, name) for name in ("turn", "threshold", "minArea", "holeArea") if getattr(args, name) is not None}
    if args.box:
        settings["box"] = [int(n) for n in args.box.split(",")]
    Path(args.out).write_bytes(cut(args.scan, settings))


if __name__ == "__main__":
    main()
