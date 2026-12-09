#!/usr/bin/env python3
"""Pictures for whoever looks at a plate: the examiner, the verifier, the site's owner.

    plate_view.py examine --record R.json --scan <scan> --picture <pack picture> --out <folder>
        <id>-scan.png   the scan as the cutter sees it (after the record's quarter turn), with a
                        grid in scan pixels, so that a box or a point can be read off it
        <id>-now.png    the pack's picture as the site draws it: on a card, on the card's page,
                        and enlarged on a dark ground, where paper that was left in shows
    plate_view.py prompts --record R.json --scan <scan> --out <folder> [--longest 1400] [--box x0,y0,x1,y1]
        <id>-prompts.png  the scan with the record's boxes (bird pink, perch orange) and points
                        (green: part of it, red: not), and the masks, tinted, once they are made;
                        --box shows one part of the scan, enlarged, for a close look
    plate_view.py verify --record R.json --scan <scan> --before <picture> --after <picture> --out <folder>
    plate_view.py verify --id <card id> --scan <scan> --before <picture> --out <folder>
        <id>-verify.png before and after, each on a card, on the page and on dark
        <id>-verify-scan.png  the scan with the outlines of the record's masks
        <id>-closer-map.png   the scan with the places of the closer look, numbered
        <id>-closer-<n>.png   the closer look: each place enlarged, the scan beside the result.
                        The places are the outermost points of what is kept (of the whole shape
                        and of each mask), every stretch where a mask's outline runs along a
                        prompt box, and the seams between two masks. A fault that the whole
                        picture hides at the site's size (a toe cut off straight, a crest's tip
                        left out, a crack between a bird and its branch) is at one of these.
        With --id the record is the pack's own (records.json, the masks beside this script) and
        the picture after is the pack's file.
    plate_view.py pair --record R.json --scan <scan> --after <picture> --box x0,y0,x1,y1 --out <folder>
        <id>-pair-<box>.png   any part of the plate (scan pixels), enlarged the same way: for a
                        place the closer look does not go to (--id as for verify)
    plate_view.py large --id <card id> --scan <scan> [--larger <picture>] --out <folder> [--box x0,y0,x1,y1]
        The larger picture of an edited plate, for whoever looks at it before it comes into the pack
        (--larger: the picture as `plate_style.py large --out` wrote it; without it, the pack's file).
        <id>-large.png        the whole: the larger picture as a phone with three device pixels
                        to a CSS pixel draws it in the frame of a card's page, on the frame's white
                        and on a dark ground, beside the card's picture drawn the same way and the
                        part of the scan it comes from. Made smaller to fit one sheet.
        <id>-large-white.png, <id>-large-dark.png   the larger picture in that frame at the phone's
                        own device pixels, one to one (a frame that is very tall in two halves)
        <id>-large-map.png    the scan with a grid in scan pixels, the masks' outlines, the prompt
                        boxes and the places of the closer look, numbered
        <id>-large-closer-<n>.png   the closer look at the larger picture's size: each place as the
                        scan, the scan with the outlines, the larger picture on white and on dark,
                        and the card's picture on white, over the same piece of the plate
        With --box: <id>-large-pair-<box>.png, one part of the plate (scan pixels) drawn the same
        way: for a foot, or any place the closer look does not go to.
    plate_view.py sheet --rows rows.json --out <folder> --name <name>
        one before/after sheet at card size and one at the page's size (rows.json: a list of
        {"bird", "before", "after", "words", "ops"})

How the site draws a plate, as it is copied here:
  on a card      the picture (446 by 684) is the card's background, 85% of the card's width, at
                 its right edge, on the card's paper #f5f6f1. Drawn here for a card 380px wide, the
                 width of the card on a bird's page; the card's title, symbols and power box are
                 not drawn.
  on the page    a white frame with a thin border, shaped to the bird: 5% of the frame's width as
                 margin on every side, the height a whole number of eightieths of the width
                 between 40 and 122 (src/app/page-plate/plate-frame.ts), with the frame's corners
                 rounded by 4px and its shadow (page-plate.component.scss). Drawn here 320px wide,
                 the width of the page's plate column, on this sheet's own ground and not the page's.
Nothing here changes a picture; these are views.
"""
import argparse
import io
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

CARD_PAPER = (245, 246, 241)
FRAME_PAPER = (255, 255, 255)
FRAME_BORDER = (199, 193, 179)
DARK = (58, 58, 58)
SHEET = (232, 230, 222)
INK = (40, 36, 32)
CARD_WIDTH = 380           # the card on a bird's page, from 1200px
PAGE_WIDTH = 320           # the plate's column on a bird's page, from 1424px
MARGIN, STEPS, LEAST, GREATEST = 0.05, 80, 40, 122   # the page's frame (plate-frame.ts)
FRAME_RADIUS = 4           # border-radius: 4px
FRAME_SHADOW = ((40, 30, 20), 0.18, 2, 5)   # box-shadow: 0 2px 10px rgba(40, 30, 20, 0.18): colour, opacity, down, blur (a 10px blur is a sigma of 5)
FRAME_ROOM = 12            # px of the sheet's ground left round a frame for its shadow


def font(size, bold=False):
    for name in (("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"),):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size)          # Pillow's own face, at this size


def rgba(source):
    if isinstance(source, (bytes, bytearray)):
        source = io.BytesIO(source)
    return Image.open(source).convert("RGBA")


def on_card(picture, width=CARD_WIDTH):
    """The card's face, with the picture as the card paints it. Cropped to the part of the card
    between its title and its power box, with a little of both."""
    height = round(width * 43 / 28)
    card = Image.new("RGBA", (width, height), CARD_PAPER + (255,))
    w = round(width * 0.85)
    h = round(w * picture.height / picture.width)
    card.alpha_composite(picture.resize((w, h), Image.LANCZOS), (width - w, (height - h) // 2))
    top, bottom = round(height * 0.14), round(height * 0.72)
    return card.convert("RGB").crop((0, top, width, bottom))


def frame_box(picture):
    alpha = np.asarray(picture)[..., 3]
    ys, xs = np.nonzero(alpha > 0)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1 - int(xs.min()), int(ys.max()) + 1 - int(ys.min())


def on_page(picture, width=PAGE_WIDTH, ground=FRAME_PAPER):
    """The page's frame around the bird, as the frame-fit rule lays it."""
    left, top, bw, bh = frame_box(picture)
    steps = min(GREATEST, max(LEAST, math.ceil(((1 - 2 * MARGIN) * bh / bw + 2 * MARGIN) * STEPS - 1e-9)))
    tall = steps / STEPS
    scale = min((1 - 2 * MARGIN) / bw, (tall - 2 * MARGIN) / bh)       # frame widths per picture pixel
    height = round(width * tall)
    frame = Image.new("RGBA", (width, height), ground + (255,))
    size = (round(picture.width * scale * width), round(picture.height * scale * width))
    x = round(((1 - bw * scale) / 2 - left * scale) * width)
    y = round(((tall - bh * scale) / 2 - top * scale) * width)
    layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    layer.paste(picture.resize(size, Image.LANCZOS), (x, y))
    frame.alpha_composite(layer)
    out = frame.convert("RGB")
    ImageDraw.Draw(out).rounded_rectangle((0, 0, width - 1, height - 1), radius=FRAME_RADIUS, outline=FRAME_BORDER)
    # the frame's rounded corners and its shadow, on the sheet's ground
    room = FRAME_ROOM
    colour, opacity, down, blur = FRAME_SHADOW
    page = Image.new("RGB", (width + 2 * room, height + 2 * room), SHEET)
    shadow = Image.new("L", page.size, 0)
    ImageDraw.Draw(shadow).rounded_rectangle((room, room + down, room + width - 1, room + down + height - 1), radius=FRAME_RADIUS, fill=round(255 * opacity))
    page.paste(Image.new("RGB", page.size, colour), mask=shadow.filter(ImageFilter.GaussianBlur(blur)))
    corners = Image.new("L", (width, height), 0)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, width - 1, height - 1), radius=FRAME_RADIUS, fill=255)
    page.paste(out, (room, room), corners)
    return page


def on_dark(picture, width=PAGE_WIDTH):
    return on_page(picture, width, DARK)


def wrap(draw, text, face, width):
    lines = []
    for paragraph in str(text).split("\n"):
        line = ""
        for word in paragraph.split():
            longer = (line + " " + word).strip()
            if draw.textlength(longer, font=face) <= width or not line:
                line = longer
            else:
                lines.append(line)
                line = word
        lines.append(line)
    return lines


def grid(scan, longest=1400, marks=None, box=None):
    """The scan with a grid in its own pixels: the numbers on it are scan pixels, whatever the
    view's size. A small scan is drawn larger (up to three times; a part up to six), a large one smaller, so that
    the longer side is `longest`. `marks` draws a record's masks, boxes and points on it. `box`
    (x0, y0, x1, y1 in scan pixels) shows only that part, for a close look."""
    pixels = np.asarray(scan.convert("RGB")).astype(np.float32)
    for mask, colour in (marks or {}).get("masks", []):
        pixels[mask] = pixels[mask] * 0.5 + np.asarray(colour, np.float32) * 0.5
    bx0, by0, bx1, by1 = (0, 0, scan.width, scan.height) if not box else \
        (max(0, int(box[0])), max(0, int(box[1])), min(scan.width, int(box[2])), min(scan.height, int(box[3])))
    part = Image.fromarray(pixels.astype(np.uint8)).crop((bx0, by0, bx1, by1))
    s = min(6.0 if box else 3.0, longest / max(part.size))
    out = part.resize((max(1, round(part.width * s)), max(1, round(part.height * s))), Image.LANCZOS)
    draw = ImageDraw.Draw(out, "RGBA")
    longer = max(part.size)
    step = 10 if longer <= 150 else 25 if longer <= 350 else 50 if longer <= 700 else 100 if longer <= 2000 else 200
    face = font(11)

    def label(x, y, text):
        area = draw.textbbox((x, y), text, font=face)
        draw.rectangle((area[0] - 1, area[1] - 1, area[2] + 1, area[3] + 1), fill=(255, 255, 255, 215))
        draw.text((x, y), text, fill=(0, 50, 150), font=face)

    xs = [x for x in range(step, scan.width, step) if bx0 < x < bx1]
    ys = [y for y in range(step, scan.height, step) if by0 < y < by1]
    for x in xs:
        draw.line((round((x - bx0) * s), 0, round((x - bx0) * s), out.height), fill=(0, 90, 200, 70 if x % (2 * step) else 140))
    for y in ys:
        draw.line((0, round((y - by0) * s), out.width, round((y - by0) * s)), fill=(0, 90, 200, 70 if y % (2 * step) else 140))
    for x in xs:
        for y in (0, part.height // 2):
            label(round((x - bx0) * s) + 2, round(y * s) + 2, str(x))
    for y in ys:
        for x in (0, part.width // 2):
            label(round(x * s) + 2, round((y - by0) * s) + 2, str(y))
    for area, colour in (marks or {}).get("boxes", []):
        draw.rectangle(((area[0] - bx0) * s, (area[1] - by0) * s, (area[2] - bx0) * s, (area[3] - by0) * s), outline=colour + (255,), width=2)
    for x, y, positive in (marks or {}).get("points", []):
        r = 5
        draw.ellipse(((x - bx0) * s - r, (y - by0) * s - r, (x - bx0) * s + r, (y - by0) * s + r),
                     fill=((0, 200, 0, 255) if positive else (230, 0, 0, 255)), outline=(255, 255, 255, 255))
    return out, s


def turned(scan, record):
    from plate_style import cut_settings, turned as turn
    return turn(scan, cut_settings(record))


def labelled(tiles, title=None, gap=14):
    """Tiles side by side, each with a line over it."""
    face, bold = font(13), font(15, True)
    width = sum(tile.width for _, tile in tiles) + gap * (len(tiles) + 1)
    lines = wrap(ImageDraw.Draw(Image.new("RGB", (4, 4))), title, bold, width - 2 * gap) if title else []
    height = max(tile.height for _, tile in tiles) + 26 + 20 * len(lines) + (6 if lines else 0) + gap
    out = Image.new("RGB", (width, height), SHEET)
    draw = ImageDraw.Draw(out)
    y = 6
    for line in lines:
        draw.text((gap, y), line, fill=INK, font=bold)
        y += 20
    if lines:
        y += 6
    x = gap
    for label, tile in tiles:
        draw.text((x, y), label, fill=INK, font=face)
        out.paste(tile, (x, y + 20))
        x += tile.width + gap
    return out


def stack(parts, gap=0):
    width = max(part.width for part in parts)
    out = Image.new("RGB", (width, sum(part.height for part in parts) + gap * (len(parts) - 1)), SHEET)
    y = 0
    for part in parts:
        out.paste(part, (0, y))
        y += part.height + gap
    return out


def examine(args):
    record = json.loads(Path(args.record).read_text())
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    view, _ = grid(turned(args.scan, record))
    view.save(out / f"{record['id']}-scan.png")
    picture = rgba(args.picture)
    labelled([("on a card (the card's paper)", on_card(picture)), ("on the card's page (white frame)", on_page(picture)),
              ("on a dark ground", on_dark(picture))]).save(out / f"{record['id']}-now.png")


MARK = {"bird": (230, 0, 160), "perch": (255, 140, 0)}


def prompts(args):
    """The scan with the record's boxes and points, and its masks if they are made: what the
    examiner looks at before and after the model runs."""
    record = json.loads(Path(args.record).read_text())
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    scan = turned(args.scan, record)
    marks = {"masks": [], "boxes": [], "points": []}
    for name, entries in (record.get("prompts") or {}).items():
        for entry in entries:
            if entry.get("box"):
                marks["boxes"].append((entry["box"], MARK.get(name, (0, 0, 0))))
            marks["points"] += entry.get("points", [])
    for name, entry in (record.get("masks") or {}).items():
        file = Path(args.record).parent / entry["file"]
        if file.exists():
            marks["masks"].append((np.asarray(Image.open(file).convert("L")) > 127, MARK.get(name, (0, 0, 0))))
    marks["masks"].sort(key=lambda m: m[1] != MARK["perch"])
    box = [int(v) for v in args.box.split(",")] if args.box else None
    view, _ = grid(scan, int(args.longest), marks, box)
    name = f"{record['id']}-prompts" + ("-" + "-".join(str(v) for v in box) if box else "") + ".png"
    view.save(out / name)
    print(out / name, view.size)


def outline(mask):
    from scipy import ndimage
    return mask & ~ndimage.binary_erosion(mask, iterations=2)


# ----------------------------------------------------------------------------------------------
# The closer look. A picture is judged at the site's size, where a card pixel is a card pixel; the
# faults of a mask are smaller than that and lie where a mask ends. So the verifier is shown those
# places enlarged, each as the scan and the result side by side over the same piece of the plate.
# ----------------------------------------------------------------------------------------------

TILE = 250                 # px: a place's tile
PLACES_A_PAGE = 4
SIDE_SHARE = 0.14          # a place's window, as a share of the kept shape's longer side, in scan px
SIDE_LEAST = 40
SEAM_NEAR = 3              # scan px: where two masks both lie within this, there is a seam between them
RUN_LEAST = 2              # scan px: a shorter stretch along a box is a corner, not a cut
BOX_LINE = (0, 190, 255)
DIRECTIONS = (("left", -1, 0), ("upper left", -1, -1), ("top", 0, -1), ("upper right", 1, -1),
              ("right", 1, 0), ("lower right", 1, 1), ("bottom", 0, 1), ("lower left", -1, 1))


def saved_masks(record, folder, size):
    """The record's masks as they are saved, in pixels of the turned scan."""
    from plate_style import sha256
    out = {}
    for name, entry in (record.get("masks") or {}).items():
        path = Path(folder) / entry["file"]
        if sha256(path) != entry["sha256"]:
            sys.exit(f"{path}: not the mask the record pins")
        mask = Image.open(path)
        if mask.size != size:
            sys.exit(f"{path}: {mask.size}, and the turned scan is {size}")
        out[name] = np.asarray(mask.convert("L")) > 127
    return out


def runs(flags):
    """The stretches of true values, as (start, end) with the end left out."""
    ends = np.flatnonzero(np.diff(np.concatenate(([0], np.asarray(flags).astype(np.int8), [0]))))
    return list(zip(ends[::2].tolist(), ends[1::2].tolist()))


def outermost(shape, name):
    """The points of a shape that lie furthest out, in eight directions."""
    ys, xs = np.nonzero(shape)
    if len(ys) == 0:
        return []
    out = []
    for label, dx, dy in DIRECTIONS:
        i = int(np.argmax(xs * dx + ys * dy))
        out.append({"kind": "outermost", "what": f"{name}, furthest {label}", "at": (int(xs[i]), int(ys[i]))})
    return out


def along_boxes(record, masks, step):
    """Where a mask's outline runs along a prompt box: the mask lies on the box's line and nothing
    of it lies beyond. The mask step keeps nothing of an entry outside its box, so a mask that
    wanted to go on (a toe, a bill's tip, a forehead) ends there in a straight line."""
    out = []
    for name, entries in (record.get("prompts") or {}).items():
        mask = masks.get(name)
        if mask is None:
            continue
        h, w = mask.shape
        for entry in entries:
            if not entry.get("box"):
                continue
            x0, y0 = max(0, int(entry["box"][0])), max(0, int(entry["box"][1]))
            x1, y1 = min(w - 1, int(entry["box"][2])), min(h - 1, int(entry["box"][3]))
            if x1 <= x0 or y1 <= y0:
                continue
            nothing_h, nothing_w = np.zeros(y1 + 1 - y0, bool), np.zeros(x1 + 1 - x0, bool)
            sides = (("left", mask[y0:y1 + 1, x0] & ~(mask[y0:y1 + 1, x0 - 1] if x0 > 0 else nothing_h), lambda i: (x0, y0 + i)),
                     ("right", mask[y0:y1 + 1, x1] & ~(mask[y0:y1 + 1, x1 + 1] if x1 + 1 < w else nothing_h), lambda i: (x1, y0 + i)),
                     ("top", mask[y0, x0:x1 + 1] & ~(mask[y0 - 1, x0:x1 + 1] if y0 > 0 else nothing_w), lambda i: (x0 + i, y0)),
                     ("bottom", mask[y1, x0:x1 + 1] & ~(mask[y1 + 1, x0:x1 + 1] if y1 + 1 < h else nothing_w), lambda i: (x0 + i, y1)))
            for side, line, point in sides:
                for start, end in runs(line):
                    if end - start < RUN_LEAST:
                        continue
                    count = max(1, math.ceil((end - start) / step))
                    for k in range(count):
                        middle = start + (end - start) * (2 * k + 1) // (2 * count)
                        out.append({"kind": "box", "at": point(middle),
                                    "what": f"{name}: its outline runs along the {side} side of a prompt box for {end - start} px of the scan"})
    return out


def seams(masks, step):
    """Where two masks meet: the places that lie within SEAM_NEAR px of both."""
    from scipy import ndimage
    out = []
    names = list(masks)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            zone = ndimage.binary_dilation(masks[a], iterations=SEAM_NEAR) & ndimage.binary_dilation(masks[b], iterations=SEAM_NEAR)
            ys, xs = np.nonzero(zone)
            left = np.ones(len(ys), bool)
            while left.any():
                i0 = int(np.flatnonzero(left)[0])
                x, y = int(xs[i0]), int(ys[i0])
                near = left & (np.abs(xs - x) <= step) & (np.abs(ys - y) <= step)
                # the middle of the seam's pixels round the first one found, so that the seam is in the window's middle
                x, y = int(np.median(xs[near])), int(np.median(ys[near]))
                out.append({"kind": "seam", "at": (x, y), "what": f"the seam between {a} and {b}"})
                left &= ~((np.abs(xs - x) <= step) & (np.abs(ys - y) <= step))
                left[i0] = False
    return out


def places_of(record, masks, kept, side):
    """The places of the closer look, in pixels of the turned scan: outermost points, stretches
    along a prompt box, seams. Two places closer than a third of a window are one."""
    found = outermost(kept, "what is kept")
    for name, mask in masks.items():
        found += outermost(mask, f"the {name}'s mask")
    found += along_boxes(record, masks, round(side * 0.8))
    found += seams(masks, round(side * 0.4))
    out = []
    for place in found:
        for other in out:
            reach = side / 3 if place["kind"] == other["kind"] == "outermost" else side / 5
            if max(abs(place["at"][0] - other["at"][0]), abs(place["at"][1] - other["at"][1])) <= reach:
                if place["what"] not in other["what"]:
                    other["what"].append(place["what"])
                other["kinds"].add(place["kind"])
                break
        else:
            out.append({"kind": place["kind"], "kinds": {place["kind"]}, "at": place["at"], "what": [place["what"]]})
    return out


class Closer:
    """A record's places, and each as four tiles over the same piece of the plate: the scan, the
    scan with the masks' outlines and the prompt boxes, the result on the card's paper and on dark."""

    def __init__(self, record, folder, scan_path, after, state=None):
        from plate_style import edit, fit, load_masks
        from scipy import ndimage
        state = state or edit(record, scan_path, folder)
        self.scan = scan = turned(scan_path, record)
        self.width, self.height = width, height = scan.size
        self.origin = state["base"]["origin"]
        self.box = bx0, by0, bx1, by1 = state["box"]
        _, self.card_size, self.corner = fit(state["box"])
        ox, oy = self.origin
        kept = np.zeros((height, width), bool)
        shown = state["alpha"] >= 0.25
        kept[oy:oy + shown.shape[0], ox:ox + shown.shape[1]] = shown
        self.side = int(min(max(SIDE_LEAST, round(SIDE_SHARE * max(bx1 - bx0, by1 - by0))), width, height))
        self.places = places_of(record, saved_masks(record, folder, scan.size), kept, self.side)
        # the scan with the masks' outlines, one scan pixel wide, as the tool reads them (what is bird is not perch)
        pixels = np.asarray(scan).copy()
        used = load_masks(record, folder, scan.size, (0, 0), (height, width)) if record.get("masks") else {}
        for mask_name in sorted(used, key=lambda n: n == "bird"):
            mask = used[mask_name]
            pixels[mask & ~ndimage.binary_erosion(mask)] = MARK.get(mask_name, (0, 0, 0))
        self.marked = Image.fromarray(pixels)
        self.boxes = [entry["box"] for entries in (record.get("prompts") or {}).values() for entry in entries if entry.get("box")]
        self.room = 4 * self.side                     # the card's picture with room round it, so that a window never leaves it
        self.grounds = []
        for ground in (CARD_PAPER, DARK):
            sheet_ = Image.new("RGBA", (after.width + 2 * self.room, after.height + 2 * self.room), ground + (255,))
            sheet_.alpha_composite(after, (self.room, self.room))
            self.grounds.append(sheet_.convert("RGB"))

    def window(self, place):
        """The place's piece of the turned scan, a square of the look's side, moved to lie inside the scan."""
        x0 = min(max(0, place["at"][0] - self.side // 2), self.width - self.side)
        y0 = min(max(0, place["at"][1] - self.side // 2), self.height - self.side)
        return x0, y0, x0 + self.side, y0 + self.side

    def on_card(self, x, y):
        """Where a point of the turned scan lies in the 446 by 684 picture (the cutter's fit)."""
        ox, oy = self.origin
        bx0, by0, bx1, by1 = self.box
        return (self.corner[0] + (x - ox - bx0) * self.card_size[0] / (bx1 - bx0),
                self.corner[1] + (y - oy - by0) * self.card_size[1] / (by1 - by0))

    def tiles(self, place):
        """The four tiles, and how many times its size on a card the result is drawn."""
        return self.tiles_at(self.window(place))

    def tiles_at(self, window, longest=TILE):
        """The four tiles of any part of the turned scan, its longer side drawn `longest` px long."""
        x0, y0 = max(0, int(window[0])), max(0, int(window[1]))
        x1, y1 = min(self.width, int(window[2])), min(self.height, int(window[3]))
        if x1 - x0 < 2 or y1 - y0 < 2 or max(x1 - x0, y1 - y0) > 4 * self.side:
            sys.exit(f"a part of the scan between 2 and {4 * self.side} px a side (the scan is {self.width} by {self.height})")
        k = longest / max(x1 - x0, y1 - y0)
        size = (max(1, round((x1 - x0) * k)), max(1, round((y1 - y0) * k)))
        plain = self.scan.crop((x0, y0, x1, y1)).resize(size, Image.LANCZOS)
        lined = self.marked.crop((x0, y0, x1, y1)).resize(size, Image.NEAREST)
        draw = ImageDraw.Draw(lined)
        for box in self.boxes:
            draw.rectangle(((box[0] - x0) * k, (box[1] - y0) * k, (box[2] + 1 - x0) * k - 1, (box[3] + 1 - y0) * k - 1), outline=BOX_LINE)
        (cx0, cy0), (cx1, cy1) = self.on_card(x0, y0), self.on_card(x1, y1)
        enlarged = size[0] / max(cx1 - cx0, 1e-6)
        results = [ground.resize(size, Image.NEAREST if enlarged >= 3 else Image.LANCZOS,
                                 box=(cx0 + self.room, cy0 + self.room, cx1 + self.room, cy1 + self.room)) for ground in self.grounds]
        return [plain, lined] + results, enlarged


def closer(record, folder, scan_path, after, out, name):
    """The closer look's pages and its map. Returns the places and the pages' files."""
    look = Closer(record, folder, scan_path, after)
    rows = []
    for number, place in enumerate(look.places, 1):
        x0, y0, x1, y1 = look.window(place)
        (plain, lined, on_paper, dark), enlarged = look.tiles(place)
        title = f"{number}. " + "; ".join(place["what"]) + f"\nScan pixels {x0} to {x1} across, {y0} to {y1} down. The result is drawn {enlarged:.1f} times its size on a card."
        rows.append(labelled([("the scan", plain), ("the scan: masks' outlines, prompt boxes", lined),
                              ("the result, on the card's paper", on_paper), ("the result, on dark", dark)], title))
    pages = []
    for i in range(0, len(rows), PLACES_A_PAGE):
        page = stack(rows[i:i + PLACES_A_PAGE])
        file = Path(out) / f"{name}-closer-{i // PLACES_A_PAGE + 1}.png"
        page.save(file)
        pages.append(file)

    s = min(1.0, 1000 / max(look.marked.size))
    small = look.marked.resize((round(look.width * s), round(look.height * s)), Image.LANCZOS)
    draw = ImageDraw.Draw(small)
    face = font(13, True)
    for box in look.boxes:
        draw.rectangle((box[0] * s, box[1] * s, box[2] * s, box[3] * s), outline=BOX_LINE)
    for number, place in enumerate(look.places, 1):
        x0, y0, x1, y1 = look.window(place)
        draw.rectangle((x0 * s, y0 * s, x1 * s, y1 * s), outline=(0, 0, 0))
        area = draw.textbbox((x0 * s + 2, y0 * s + 1), str(number), font=face)
        draw.rectangle((area[0] - 1, area[1] - 1, area[2] + 1, area[3] + 1), fill=(255, 255, 255))
        draw.text((x0 * s + 2, y0 * s + 1), str(number), fill=(0, 0, 0), font=face)
    labelled([("the places of the closer look, numbered: masks' outlines (bird pink, perch orange), prompt boxes (blue)", small)]).save(Path(out) / f"{name}-closer-map.png")
    return look.places, pages


# ----------------------------------------------------------------------------------------------
# The larger picture, looked at. A card's page draws it on a screen with more device pixels than CSS
# pixels, so it is drawn here as such a screen draws it: a phone 390 CSS px wide, whose frame for
# the plate is 358 CSS px wide, with three device pixels to a CSS pixel. The larger picture fills
# the place of the bird's box in that frame; the card's picture, drawn the same way, is the 446 by
# 684 picture scaled so that its bird's box fills the same place. A browser smooths a picture it
# makes larger; these views use Pillow's bilinear filter for that.
# ----------------------------------------------------------------------------------------------

PHONE_FRAME = 358          # CSS px: the plate's frame on a phone 390 px wide
PHONE_PIXELS = 3           # device pixels to a CSS pixel
SHEET_LONGEST = 1500       # px: a sheet's longer side, so that it is seen as it is and not made smaller
ONE_TO_ONE_TALLEST = 1250  # px: a frame taller than this at the phone's device pixels is shown in two halves


def frame_place(card, width):
    """The frame's height for a width, and where the bird's box lies in it (left, top, width, height), by the page's rule."""
    left, top, bw, bh = frame_box(card)
    steps = min(GREATEST, max(LEAST, math.ceil(((1 - 2 * MARGIN) * bh / bw + 2 * MARGIN) * STEPS - 1e-9)))
    tall = steps / STEPS
    scale = min((1 - 2 * MARGIN) / bw, (tall - 2 * MARGIN) / bh) * width          # px of the frame per pixel of the card's picture
    height = round(width * tall)
    w, h = bw * scale, bh * scale
    return height, ((width - w) / 2, (height - h) / 2, w, h), scale


def on_phone(card, larger=None, ground=FRAME_PAPER, width=PHONE_FRAME * PHONE_PIXELS):
    """The plate's frame as the phone draws it, in device pixels: the larger picture in the place
    of the bird's box, or, without one, the card's picture laid so that its bird's box is there."""
    height, (x, y, w, h), scale = frame_place(card, width)
    left, top, _, _ = frame_box(card)
    frame = Image.new("RGBA", (width, height), ground + (255,))
    layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    if larger is not None:
        layer.paste(larger.resize((max(1, round(w)), max(1, round(h))), Image.BILINEAR), (round(x), round(y)))
    else:
        whole = card.resize((max(1, round(card.width * scale)), max(1, round(card.height * scale))), Image.BILINEAR)
        layer.paste(whole, (round(x - left * scale), round(y - top * scale)))
    frame.alpha_composite(layer)
    return frame.convert("RGB")


def fitted(tile, longest):
    s = min(1.0, longest / max(tile.size))
    return tile if s == 1.0 else tile.resize((max(1, round(tile.width * s)), max(1, round(tile.height * s))), Image.LANCZOS)


class LargerLook(Closer):
    """The closer look with the larger picture in it: each place as the scan, the scan with the
    outlines, the larger picture on white and on dark, and the card's picture on white."""

    def __init__(self, record, folder, scan_path, card, larger, plan, state):
        super().__init__(record, folder, scan_path, card, state)
        self.plan, self.larger = plan, larger
        self.card_on_white = Image.new("RGBA", (card.width + 2 * self.room, card.height + 2 * self.room), FRAME_PAPER + (255,))
        self.card_on_white.alpha_composite(card, (self.room, self.room))
        self.card_on_white = self.card_on_white.convert("RGB")
        # room round the larger picture in its own pixels, so that a window never leaves it
        self.times = plan["size"][0] / plan["scan"][0]                  # pixels of the larger picture to a pixel of the scan
        self.large_room = math.ceil(4 * self.side * self.times) + 2
        self.large_grounds = []
        for ground in (FRAME_PAPER, DARK):
            sheet_ = Image.new("RGBA", (larger.width + 2 * self.large_room, larger.height + 2 * self.large_room), ground + (255,))
            sheet_.alpha_composite(larger, (self.large_room, self.large_room))
            self.large_grounds.append(sheet_.convert("RGB"))

    def on_larger(self, x, y):
        """Where a point of the turned scan lies in the larger picture."""
        ox, oy = self.origin
        px0, py0, px1, py1 = self.plan["box"]
        return ((x - ox - px0) * self.plan["size"][0] / (px1 - px0), (y - oy - py0) * self.plan["size"][1] / (py1 - py0))

    def tiles_at(self, window, longest=TILE):
        x0, y0 = max(0, int(window[0])), max(0, int(window[1]))
        x1, y1 = min(self.width, int(window[2])), min(self.height, int(window[3]))
        (plain, lined, _, _), _ = super().tiles_at(window, longest)
        size = plain.size
        (lx0, ly0), (lx1, ly1) = self.on_larger(x0, y0), self.on_larger(x1, y1)
        enlarged = size[0] / max(lx1 - lx0, 1e-6)
        room = self.large_room
        how = Image.NEAREST if enlarged >= 3 else Image.BILINEAR if enlarged > 1 else Image.LANCZOS
        larger = [ground.resize(size, how, box=(lx0 + room, ly0 + room, lx1 + room, ly1 + room)) for ground in self.large_grounds]
        (cx0, cy0), (cx1, cy1) = self.on_card(x0, y0), self.on_card(x1, y1)
        card_enlarged = size[0] / max(cx1 - cx0, 1e-6)
        card = self.card_on_white.resize(size, Image.NEAREST if card_enlarged >= 6 else Image.BILINEAR,
                                         box=(cx0 + self.room, cy0 + self.room, cx1 + self.room, cy1 + self.room))
        return [plain, lined] + larger + [card], enlarged


LARGE_TILES = ("the scan", "the scan: masks' outlines, prompt boxes", "the larger picture, on white", "the larger picture, on dark", "the card's picture, on white")


def large(args):
    """The larger picture of an edited plate of the pack, drawn for a look."""
    import plate_style
    record, folder = record_of(args)
    key = record["id"]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    made = plate_style.make(record, args.scan, folder)
    if made[0] is None:
        sys.exit(f"{key}: the plate was not edited after the cut")
    data, plan, state = plate_style.make_large(record, args.scan, folder, made)
    if data is None:
        sys.exit(f"{key}: the pack's rule gives this plate no larger picture")
    file = args.larger or plate_style.PACK / plate_style.LARGE / f"{key}.webp"
    if not Path(file).exists():
        sys.exit(f"{file}: no such picture (--larger <the picture plate_style.py large --out wrote>)")
    if Path(file).read_bytes() != data:
        print(f"{key}: the picture given as the larger one is not what the record makes: the views show the given picture")
    card, larger = rgba(made[0]), rgba(file)
    look = LargerLook(record, folder, args.scan, card, larger, plan, state)
    if args.box:
        box = [int(v) for v in args.box.split(",")]
        tiles, enlarged = look.tiles_at(box, 2 * TILE)
        title = (f"{key} {record['bird']}. Scan pixels {box[0]} to {box[2]} across, {box[1]} to {box[3]} down. "
                 f"The larger picture is drawn {enlarged:.1f} times its own size.")
        name = out / (f"{key}-large-pair-" + "-".join(str(v) for v in box) + ".png")
        stack([labelled(list(zip(LARGE_TILES[:2], tiles[:2])), title), labelled(list(zip(LARGE_TILES[2:], tiles[2:])))]).save(name)
        print(name)
        return

    # 1. the whole, on one sheet
    width = PHONE_FRAME * PHONE_PIXELS
    frames = [("the larger picture, on white", on_phone(card, larger)), ("the larger picture, on dark", on_phone(card, larger, DARK)),
              ("the card's picture, on white", on_phone(card)), ("the card's picture, on dark", on_phone(card, ground=DARK))]
    ox, oy = look.origin
    px0, py0, px1, py1 = plan["box"]
    part = look.scan.crop((px0 + ox, py0 + oy, px1 + ox, py1 + oy))
    longest = (SHEET_LONGEST - 6 * 14) // 5
    tall = max(frame.height for _, frame in frames) / width
    each = min(longest, int(1000 / max(tall, 1e-6)))
    small = [(label, frame.resize((each, round(each * frame.height / frame.width)), Image.LANCZOS)) for label, frame in frames]
    title = (f"{key} {record['bird']}: {record.get('credit', '')}. The larger picture is {plan['size'][0]} by {plan['size'][1]}, from {plan['scan'][0]} by "
             f"{plan['scan'][1]} px of the scan; the card's picture has that part at {plan['card'][0]} by {plan['card'][1]}. Each frame as a phone 390 CSS px wide "
             f"with {PHONE_PIXELS} device pixels to a CSS pixel draws it ({width} device px wide), here made smaller to {each} px.")
    labelled(small + [("the part of the scan", fitted(part, max(each, small[0][1].height)))], title).save(out / f"{key}-large.png")

    # 2. the larger picture in the frame at the phone's device pixels, one to one, on white and on dark
    files = [out / f"{key}-large.png"]
    for name, (label, frame) in (("white", frames[0]), ("dark", frames[1])):
        halves = [frame] if frame.height <= ONE_TO_ONE_TALLEST else \
            [frame.crop((0, 0, width, frame.height // 2 + 40)), frame.crop((0, frame.height // 2 - 40, width, frame.height))]
        for i, half in enumerate(halves):
            file_ = out / (f"{key}-large-{name}" + (f"-{i + 1}" if len(halves) > 1 else "") + ".png")
            said = f"{key} {record['bird']}: {label}, as the phone draws it, one device pixel to a pixel" + \
                (f" ({('upper', 'lower')[i]} half)" if len(halves) > 1 else "")
            labelled([(said, half)]).save(file_)
            files.append(file_)

    # 3. the map: the scan with a grid, the outlines, the prompt boxes and the numbered places
    marks = {"masks": [], "boxes": [(box, BOX_LINE) for box in look.boxes], "points": []}
    view, s = grid(look.marked, SHEET_LONGEST - 40, marks)
    draw = ImageDraw.Draw(view)
    face = font(14, True)
    for number, place in enumerate(look.places, 1):
        x0, y0, x1, y1 = look.window(place)
        draw.rectangle((x0 * s, y0 * s, x1 * s, y1 * s), outline=(0, 0, 0))
        area = draw.textbbox((x0 * s + 2, y0 * s + 1), str(number), font=face)
        draw.rectangle((area[0] - 1, area[1] - 1, area[2] + 1, area[3] + 1), fill=(255, 255, 255))
        draw.text((x0 * s + 2, y0 * s + 1), str(number), fill=(0, 0, 0), font=face)
    labelled([(f"{key} {record['bird']}: the scan, with a grid in scan pixels, the masks' outlines (bird pink, perch orange), the prompt boxes (blue) "
               "and the places of the closer look, numbered", view)]).save(out / f"{key}-large-map.png")
    files.append(out / f"{key}-large-map.png")

    # 4. the closer look, at the larger picture's size
    rows = []
    for number, place in enumerate(look.places, 1):
        x0, y0, x1, y1 = look.window(place)
        tiles, enlarged = look.tiles_at((x0, y0, x1, y1))
        title = (f"{key}, place {number}. " + "; ".join(place["what"]) + f"\nScan pixels {x0} to {x1} across, {y0} to {y1} down. "
                 f"The larger picture is drawn {enlarged:.1f} times its own size.")
        rows.append(labelled(list(zip(LARGE_TILES, tiles)), title))
    for i in range(0, len(rows), PLACES_A_PAGE):
        file_ = out / f"{key}-large-closer-{i // PLACES_A_PAGE + 1}.png"
        stack(rows[i:i + PLACES_A_PAGE]).save(file_)
        files.append(file_)
    kinds = {kind: sum(kind in place["kinds"] for place in look.places) for kind in ("outermost", "box", "seam")}
    print(f"{key} {record['bird']}: {len(files)} pictures; {len(look.places)} places: {kinds['outermost']} at an outermost point, "
          f"{kinds['box']} where a mask's outline runs along a prompt box, {kinds['seam']} on a seam between two masks")
    for file_ in files:
        print(f"  {file_}")


def record_of(args):
    """The record to look at and the folder its masks are in: a work record's file, or a plate of
    the pack by its card id."""
    if getattr(args, "id", None):
        import plate_style
        theirs = plate_style.pack_plates(plate_style.PACK_RECORDS).get(str(args.id))
        if theirs is None:
            sys.exit(f"{args.id}: the pack has no record of it")
        return plate_style.of_the_pack(str(args.id), theirs), plate_style.MASKS
    if not args.record:
        sys.exit("--record <work record> or --id <card id>")
    return json.loads(Path(args.record).read_text()), Path(args.record).parent


def pair(args):
    """One part of the plate, enlarged, the scan beside the result: a place the closer look does not go to."""
    import plate_style
    record, folder = record_of(args)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    after_file = args.after or (plate_style.PACK / f"{record['id']}.webp" if args.id else None)
    if not after_file:
        sys.exit("--after <picture>")
    box = [int(v) for v in args.box.split(",")]
    look = Closer(record, folder, args.scan, rgba(after_file))
    (plain, lined, on_paper, dark), enlarged = look.tiles_at(box, 2 * TILE)
    title = f"Scan pixels {box[0]} to {box[2]} across, {box[1]} to {box[3]} down. The result is drawn {enlarged:.1f} times its size on a card."
    file = out / (f"{record['id']}-pair-" + "-".join(str(v) for v in box) + ".png")
    stack([labelled([("the scan", plain), ("the scan: masks' outlines, prompt boxes", lined)], title),
           labelled([("the result, on the card's paper", on_paper), ("the result, on dark", dark)])]).save(file)
    print(file)


def verify(args):
    import plate_style
    from plate_style import load_masks
    record, folder = record_of(args)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    after_file = args.after or (plate_style.PACK / f"{record['id']}.webp" if args.id else None)
    if not after_file:
        sys.exit("--after <picture>")
    before, after = rgba(args.before), rgba(after_file)
    rows = [labelled([("before, on a card", on_card(before)), ("after, on a card", on_card(after)),
                      ("before, on the page", on_page(before)), ("after, on the page", on_page(after))]),
            labelled([("before, on dark", on_dark(before, 400)), ("after, on dark", on_dark(after, 400)),
                      ("after, on the page, enlarged", on_page(after, 560))])]
    scan = turned(args.scan, record)
    if record.get("masks"):
        masks = load_masks(record, folder, scan.size, (0, 0), (scan.height, scan.width))
        pixels = np.asarray(scan).copy()
        for name, colour in (("perch", (255, 140, 0)), ("bird", (230, 0, 160))):
            if name in masks:
                pixels[outline(masks[name])] = colour
        marked = Image.fromarray(pixels)
        s = min(1.0, 1000 / max(marked.size))
        labelled([("the scan with the masks' outlines: bird in pink, perch in orange",
                   marked.resize((round(marked.width * s), round(marked.height * s)), Image.LANCZOS))]).save(out / f"{record['id']}-verify-scan.png")
    stack(rows).save(out / f"{record['id']}-verify.png")
    made = plate_style.make(record, args.scan, folder)[0]
    if made is not None and made != Path(after_file).read_bytes():
        print(f"{record['id']}: the picture given as the one after is not what the record makes: the closer look shows the given picture at the record's places")
    places, pages = closer(record, folder, args.scan, after, out, record["id"])
    kinds = {kind: sum(kind in place["kinds"] for place in places) for kind in ("outermost", "box", "seam")}
    print(f"{record['id']}: {len(places)} places in {len(pages)} pictures: {kinds['outermost']} at an outermost point, "
          f"{kinds['box']} where a mask's outline runs along a prompt box, {kinds['seam']} on a seam between two masks")
    for number, place in enumerate(places, 1):
        print(f"  {number}. {'; '.join(place['what'])}, at {place['at'][0]},{place['at'][1]}")


def sheet(args):
    rows = json.loads(Path(args.rows).read_text())
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    gap, edge = 8, 6
    for kind, draw_one, columns in (("card", on_card, 2), ("page", on_page, 2)):
        cells = []
        for row in rows:
            before, after = rgba(row["before"]), rgba(row["after"])
            a, b = draw_one(before), draw_one(after)
            same = row.get("same", False)
            width = a.width + b.width + gap * 3
            face, bold, small = font(13), font(16, True), font(12)
            probe = ImageDraw.Draw(Image.new("RGB", (4, 4)))
            text = [(bold, row["bird"])] + [(face, line) for line in wrap(probe, row.get("label", "The owner's words: ") + row["words"], face, width - 2 * gap)] \
                + [(small, line) for line in wrap(probe, "Done: " + row["ops"], small, width - 2 * gap)]
            text_height = sum(22 if f is bold else 18 for f, _ in text) + 10
            height = 24 + max(a.height, b.height) + text_height + 14
            cell = Image.new("RGB", (width, height), SHEET)
            draw = ImageDraw.Draw(cell)
            draw.text((gap, 4), "before", fill=INK, font=small)
            draw.text((2 * gap + a.width, 4), "after" + (" (the same file, byte for byte)" if same else ""), fill=INK, font=small)
            cell.paste(a, (gap, 22))
            cell.paste(b, (2 * gap + a.width, 22))
            y = 24 + max(a.height, b.height) + 6
            for f, line in text:
                draw.text((gap, y), line, fill=INK, font=f)
                y += 22 if f is bold else 18
            cells.append(cell)
        cell_width = max(cell.width for cell in cells)
        lines = [cells[i:i + columns] for i in range(0, len(cells), columns)]
        heights = [max(cell.height for cell in line) for line in lines]
        head = 46
        page = Image.new("RGB", (cell_width * columns + edge * (columns + 1), head + sum(heights) + edge * (len(lines) + 1)), SHEET)
        draw = ImageDraw.Draw(page)
        title = {"card": "Historical plates, before and after, as a card paints them (card 380px wide; the card's title, symbols and power box are not drawn)",
                 "page": "Historical plates, before and after, in the frame of the card's page (320px wide, white, shaped to the bird)"}[kind]
        draw.text((gap + edge, 14), title, fill=INK, font=font(15, True))
        y = head
        for line, h in zip(lines, heights):
            x = edge
            for cell in line:
                page.paste(cell, (x, y))
                x += cell_width + edge
            y += h + edge
        if page.width > 1600:
            sys.exit(f"the {kind} sheet is {page.width}px wide")
        page.save(out / f"{args.name}-{kind}.png")
        print(out / f"{args.name}-{kind}.png", page.size)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("examine")
    for name in ("record", "scan", "picture", "out"):
        p.add_argument("--" + name, required=True)
    p = sub.add_parser("prompts")
    for name in ("record", "scan", "out"):
        p.add_argument("--" + name, required=True)
    p.add_argument("--longest", default="1400")
    p.add_argument("--box", help="x0,y0,x1,y1 in scan pixels: a close look at that part")
    p = sub.add_parser("verify")
    for name in ("scan", "before", "out"):
        p.add_argument("--" + name, required=True)
    p.add_argument("--record", help="a work record")
    p.add_argument("--id", help="a plate of the pack, by its card id, in the place of --record")
    p.add_argument("--after", help="the picture after; with --id, the pack's file unless this is given")
    p = sub.add_parser("pair")
    for name in ("scan", "box", "out"):
        p.add_argument("--" + name, required=True)
    p.add_argument("--record", help="a work record")
    p.add_argument("--id", help="a plate of the pack, by its card id, in the place of --record")
    p.add_argument("--after", help="the picture after; with --id, the pack's file unless this is given")
    p = sub.add_parser("large")
    for name in ("id", "scan", "out"):
        p.add_argument("--" + name, required=True)
    p.add_argument("--larger", help="the larger picture, as plate_style.py large --out wrote it; without it, the pack's file")
    p.add_argument("--box", help="x0,y0,x1,y1 in scan pixels: that part alone, for a foot or any other place")
    p = sub.add_parser("sheet")
    for name in ("rows", "out", "name"):
        p.add_argument("--" + name, required=True)
    args = parser.parse_args()
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    {"examine": examine, "prompts": prompts, "verify": verify, "pair": pair, "large": large, "sheet": sheet}[args.command](args)


if __name__ == "__main__":
    main()
