#!/usr/bin/env python3
"""Edits a plate to the site's picture style, from a record, and checks the result.

    plate_style.py new     --id <id> --scan <scan> --out <work folder>
    plate_style.py apply   --record <work folder>/<id>.json --scan <scan> --out <folder> [--write] [--base <pack picture>]
    plate_style.py measure --record <work folder>/<id>.json --scan <scan> [--picture <file.webp>]
    plate_style.py pin     --record <work folder>/<id>.json --scan <scan> --picture <folder>/<id>.webp
    plate_style.py large   --id <id> --scan <scan> [--out <folder>] [--pin]
    plate_style.py large   --id <id> --take-out
    plate_style.py check   --scans <folder> [--green]
    plate_style.py check   --records <work folder> --scans <folder> [--green]

A plate is worked on in a record of its own, one JSON file in a folder outside the repository
(the "work folder"). When the edit is decided and looked at, pin writes it into the pack's record
(scripts/plates/records.json, the plate's "edit") and puts the masks into masks/ beside this file
and the edited picture into the pack. check without --records is about the pack: it makes every
edited picture of the pack again from its scan, its record and its masks.

new      begins a plate's record from the pack's own: the scan's and the picture's pins, the pack's
         cut settings, and nothing decided (the outcome is empty). The first step for every plate.
apply    makes the picture of the record, 446 by 684, WebP with transparency, as the pack's cutter
         writes it. --write puts the picture's size and SHA-256 and the checks' numbers into the
         record. A plate that is left as it is has nothing to make; with --base its checks are
         measured on the pack's own file. --write also writes the credit's words, which follow
         from the operations.
measure  the checks, as numbers, on the picture the record makes (or on --picture, a file that
         claims to be it). Exit 1 if a check fails.
pin      puts a decided edit into the pack: the plate's "edit" in scripts/plates/records.json (the
         outcome, the reason, the operations, the masks with their hashes, how the masks were
         made, the credit's words, the edited picture's size and hash), the masks into masks/, and
         the picture into the pack. It first makes the picture again and measures it: a picture
         that is not what the record makes, a red check, a record that is held, or a scan, a cut
         or a base picture that is not the pack's own is refused. A plate that is left as it is
         has no "edit" and nothing to pin. A larger picture that the plate's record pinned
         until then is the plate before the edit, and goes with it. Afterwards run
         scripts/plates/import-plates.py and scripts/plates/plate-boxes.mjs, as after any change
         of a picture.
large    the larger picture of an edited plate of the pack, for a card's page on a screen with more
         device pixels than CSS pixels: the same edit (the scan, the operations and the masks the
         record pins, run once), and then the part of the plate that the card's picture shows,
         scaled to the size the pack's rule gives (the cutter's PAGE_BOX, never larger than that
         part is in the scan, worth a file from the cutter's WORTH) where the card's picture is
         scaled to the card. Scaled the same way, colours weighted by opacity, and not sharpened;
         where the size is the scan's own, nothing is scaled. Written at the WebP quality of its
         kind (the cutter's quality()). It says what the record's entry is, or why the plate gets
         none. --out writes the picture into a folder, to be looked at; --pin puts it into the
         pack (large/<id>.webp) and its entry into the plate's record ("large": the size, the
         bytes, the SHA-256, and the size in the scan of the part it holds), after measuring
         `colours` and `paint` on it at its own size; --take-out takes both away again.
check    without --records: every plate of the pack's record that has an "edit". The picture is
         made again from the scan the record names, the operations and the masks in masks/, and
         compared, byte for byte, with what the record pins and with the pack's file; the credit
         must be the words the operations make; a bird's mask that a model made must have its
         box-cut number; every file in masks/ must be one a record names. A larger picture
         that such a plate's record pins is made again as well and compared the same way; one
         that the rule does not give, one that is another picture (the cutter's cut-out alone,
         which is the plate before its edit) and a file in large/ that the record does not pin
         are named. With --green every plate is measured again as well, its larger picture at
         that picture's own size, and a red check fails.
         With --records <work folder>: the same for the records of a work folder. There a
         "no-change" or "hold" record must pin the pack's own file, and a record whose stored
         checks are red is named and passed (a record may be kept to show a fault) unless
         --green measures it again. It also names every record that is held and every bird's
         mask that was made by hand.

What an operation may do, and nothing else. Every pixel of the result is a pixel of the scan
 - whose opacity was changed (a mask, a fade), or
 - that was scaled to the card with its neighbours, or
 - that went through the one "levels" transform, the same for every pixel of the picture.
No operation paints: nothing here writes a colour that the scan does not have at that place. A
mask (masks are made by make_masks.py, or by hand) says where something is and multiplies
opacity. It never fills.

The record (JSON, one per plate):

  id, bird          the card
  scan              {"sha256", "bytes"}: the file the pack's record names as the rendition
  base              {"sha256", "bytes"}: the picture the pack's record pins, which is the cutter's
  outcome           "no-change" | "fade" | "remove-background" | "recut" | "hold"
  why               one sentence
  cut               the pack's own cut settings for this plate (turn, box, threshold, minArea,
                    holeArea), if it has any
  masks             {"bird": {"file", "sha256"}, "perch": {...}}: 1-bit PNGs beside the record
                    (for a plate of the pack: in masks/ beside this file),
                    the size of the turned scan. make_masks.py adds "cut_at_box" to each (where a
                    prompt box cut the model's mask) and names its model in "maskModel"; a record
                    with masks and no "maskModel" has masks made by hand
  ops               the operations, in order (below)
  picture           {"bytes", "sha256"} of the result
  credit            the words the credit adds: "Edited for Wingsearch: ..." and what was done, as
                    the operations give it (credit_words below): written by apply --write, held by check
  held              {"by", "why"}: an edited picture that is not to be used although its checks
                    are green, and who says so (a verifier who sent it back twice). check
                    prints it, and pin refuses it

Operations ("op"), with their numbers. Lengths called "px" are pixels of the turned scan; "card
px" are pixels of the 446 by 684 picture.

  recut             new settings for the pack's cutter: box, threshold, minArea, holeArea, and
                    "page": false to take the box (or the whole scan) as the page instead of
                    letting the cutter look for one.
  remove-frame      "box": the part of the scan just inside a frame drawn round the picture. The
                    same as a recut's box; a name of its own because the credit says so.
  remove-background "keep": the masks whose pixels stay, e.g. ["bird", "perch"].
                    "region": the part of the scan the scene covers (default: all of it); outside
                    it the cutter's own cut stands.
                    "choke" (px, default 1): the masks are drawn in by this much, against a rim
                    of the scene. "feather" (px, default 1): the softness of the mask's edge.
                    "seam" (px, default 0): a gap of up to twice this width between two kept
                    masks is kept with them; the line drawn between a bird and its perch is in
                    neither mask, and without this a see-through crack opens there. Keep it
                    small (2 to 4): it also keeps the scene in the corners where the two part.
                    "reach" (px): how far from the bird a kept perch reaches before it fades, and
                    "soft" (px): over what distance it fades. Without "reach" the mask is kept whole.
                    "take": "mask": the kept masks stand as they are, also where the cutter took a
                    pale part of the bird for paper (default: a mask only lowers the cut's opacity).
                    "ground": {"box": [x0, y0, x1, y1]}: a patch of ground kept under the bird,
                    an ellipse inside this box, opaque at its middle and fading to nothing at
                    its rim. It shows only what the cutter's cut shows there: never the scan's
                    paper. No wider than the birds together, no taller than a quarter of their
                    height (the ground check).
                    "ground": {"box": [x0, y0, x1, y1], "kind": "oval"}: the same ellipse, drawn
                    the same way, for a painted scene that stays behind the bird or for the
                    water a swimming bird sits on. In the place of a patch's two limits the
                    ground check holds it as an oval: it is the record's one ground, its box
                    lies inside the cutter's window, the picture is clear on its rim, no side
                    of what the cut shows crosses it in a straight line where it still shows,
                    and it lowers no pixel of a bird (RULES.md, rule 3 and the table of checks).
  fade              "edge": "bottom" | "top" | "left" | "right": the side of the picture's content
                    that ends in a straight cut. "width" (card px): the opacity goes from nothing
                    at the edge to full at this distance, smoothly. "span": [a, b] (px along the
                    edge) to fade only part of a side. The bird's mask is never faded.
  levels            "white": [r, g, b], the paper's colour in the scan; every channel of every
                    pixel is multiplied by one factor, the target paper's mean over this white's
                    mean, held within 1 +- LEVELS_LIMIT. One number: the colour cast stays the scan's.

Needs numpy, pillow and scipy in the versions of scripts/plates/requirements.txt, which are the
cutter's, and the cutter itself, scripts/plates/cut-plate.py, one folder up. The cutter is loaded
from that file and not copied: the base cut and the WebP encoding of an edited plate are the
cutter's own functions. Nothing of the cutter is changed, and scripts/plates/cut-plate.py --check
goes on cutting every plate's "picture" byte for byte.
"""
import argparse
import hashlib
import importlib.util
import io
import json
import sys
from contextlib import contextmanager
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).resolve().parent
PLATES = HERE.parent                                   # scripts/plates
REPO = PLATES.parents[1]
PACK_RECORDS = PLATES / "records.json"
PACK = REPO / "src/assets/cards/birds-plates"
MASKS = HERE / "masks"
LARGE = "large"                                        # the pack's folder of larger pictures, and their entry in a plate's record


def load_cutter():
    """The pack's cutter, scripts/plates/cut-plate.py: loaded from its own file (its name has a
    hyphen, so it cannot be imported by name), never copied."""
    spec = importlib.util.spec_from_file_location("cut_plate", PLATES / "cut-plate.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules["cut_plate"] = module
    spec.loader.exec_module(module)
    return module


cutter = load_cutter()

CARD_W, CARD_H, ART_BOX = cutter.CARD_W, cutter.CARD_H, cutter.ART_BOX
PAD = 0.03                      # the cutter's margin inside the art box, on each side
PAPER = (246, 246, 242)         # the paper of the site's silhouettes and drawings (measured)
LEVELS_LIMIT = 0.10             # a levels factor is held within 0.90 to 1.10
OUTCOMES = ("no-change", "fade", "remove-background", "recut", "hold")
OPS = ("recut", "remove-frame", "remove-background", "fade", "levels")
CREDIT = "Edited for Wingsearch: "
CUT_KEYS = ("turn", "box", "threshold", "minArea", "holeArea", "page")

# ---- the checks' limits (RULES.md says where each number comes from) ----
HARD_RUN_MAX = 34       # card px: a straight opaque-to-nothing step longer than this is a hard line
FADE_MIN = 8            # card px: a fade's 10%-to-90% distance is at least this
BOX_CUT_MAX = 4.0       # card px: the bird's mask, cut straight at its prompt box, along at most this
LINE_SHARE = 0.40       # a thin straight line longer than this share of the content's side is a frame line
LINE_THICK = 9          # card px: "thin"
BIRD_LOST_MAX = 0.005   # share of the bird's pixels that the edit may take from the base cut
MISSING_MAX = 0.20      # share of the bird, as its mask outlines it, that the picture does not show (pale parts cut away with the paper)
BIAS_MAX = 0.5          # levels: mean signed difference, per channel, inside the bird, from the encoder's own
EXTRA_LOSS_MAX = 0.75   # levels: mean absolute difference beyond the encoder's own on the same content
BLOCK_MAX = 12.0        # levels: the worst 8 by 8 block's mean signed difference from that encoding
HALO_MAX = 0.30         # share of the rim along removed paint that is the removed paint's colour
BIRD_SIDE_RANGE = (0.33, 0.94)  # the bird's longer side, as a share of the art box's side it lies along
REST_MAX = 7.0          # what shows beside the bird (perch, leaves, ground), as a multiple of the bird's own area
GROUND_HEIGHT_MAX = 0.25  # a ground patch's height, as a share of the birds' height
GROUND_WIDTH_MAX = 1.0    # a ground patch's width, as a share of the birds' width together
OVAL = "oval"             # a ground's "kind": a scene, or the water a swimming bird sits on, kept inside an ellipse
OVAL_RIM_MAX = 3          # levels of opacity: on the oval's rim, and just outside it, the picture is clear
OVAL_SHOWS = 0.05         # the oval's own opacity above which it shows: a straight step of what it shows counts from here
OVAL_TILT_MAX = 15        # degrees from level or from upright: a straight step of what an oval shows is followed along its line up to this tilt
OVAL_LINE_RUN_MAX = 80    # card px: along such a line the step counts as a side of the scene from a longer run than this (a level or upright one from HARD_RUN_MAX)
OVAL_LINE_SOFT = 3        # card px: along such a line the picture goes from opaque to nothing within this (a slanted edge is a pixel softer than a level one)
OVAL_LINE_BAND = 1.5      # card px: an edge keeps to a line while it lies within this of it
OVAL_LINE_HOLE = 2        # card px: a hole of up to this length in an edge along a line is bridged
OVAL_BIRD_STEP = 3        # levels of opacity: a bird's pixel that the edit made clearer by more than this is lowered
OPACITY_STEP = 3        # levels of opacity: the picture's and the record's differ where they are further apart than this
OPACITY_OFF_MAX = 0.002   # share of the picture's pixels whose opacity is not the record's
PAINT_BIAS_MAX = 0.5    # nothing painted: mean signed difference of colour times opacity, per channel, over the half-clear pixels
PAINT_LOSS_MAX = 1.0    # nothing painted: the mean absolute difference there
PAINT_BLOCK_MAX = 6.0   # nothing painted: the worst 8 by 8 block's mean signed difference, anywhere on the card


def sha256(data):
    if isinstance(data, (str, Path)):
        data = Path(data).read_bytes()
    return hashlib.sha256(data).hexdigest()


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


@contextmanager
def whole_page():
    """Inside: the cutter takes what it is given as the page and looks for no page edge."""
    found = cutter.page_box
    cutter.page_box = lambda a, threshold=38: (0, 0, a.shape[1], a.shape[0])
    try:
        yield
    finally:
        cutter.page_box = found


def cut_settings(record):
    settings = dict(record.get("cut") or {})
    for op in record.get("ops", []):
        if op["op"] in ("recut", "remove-frame"):
            settings.update({key: op[key] for key in CUT_KEYS if key in op})
    return settings


def turned(scan, settings):
    img = Image.open(scan).convert("RGB")
    if settings.get("turn"):
        img = img.transpose(cutter.TURNS[settings["turn"]])
    return img


def base_cut(full, settings):
    """The pack's cutter on the turned scan: colours, opacity, and where its window lies in the scan."""
    img = full.crop(tuple(settings["box"])) if settings.get("box") else full
    arguments = dict(threshold=settings.get("threshold", 38), min_area=settings.get("minArea", 0.004),
                     hole_area=settings.get("holeArea", 0.003))
    if settings.get("page", True):
        ex = cutter.extract(img, **arguments)
    else:
        with whole_page():
            ex = cutter.extract(img, **arguments)
    if ex is None:
        sys.exit("nothing but paper was found")
    rgba = np.asarray(ex["rgba"])
    x0, y0 = (settings["box"][0], settings["box"][1]) if settings.get("box") else (0, 0)
    origin = (x0 + ex["page"][0], y0 + ex["page"][1])
    return {"rgb": rgba[..., :3].copy(), "alpha": rgba[..., 3].astype(np.float32) / 255.0, "origin": origin,
            "content": ex["box"], "scene": bool(ex.get("scene")), "paper": ex["paper"]}


def load_masks(record, folder, size, origin, shape):
    """The record's masks, cut to the cutter's window. Each is checked against its pinned hash."""
    masks = {}
    for name, entry in (record.get("masks") or {}).items():
        path = Path(folder) / entry["file"]
        if sha256(path) != entry["sha256"]:
            sys.exit(f"{path}: not the mask the record pins")
        mask = Image.open(path)
        if mask.size != size:
            sys.exit(f"{path}: {mask.size}, and the turned scan is {size}")
        whole = np.asarray(mask.convert("L")) > 127
        masks[name] = whole[origin[1]:origin[1] + shape[0], origin[0]:origin[0] + shape[1]]
    if "bird" in masks:
        for name in masks:
            if name != "bird":
                masks[name] = masks[name] & ~masks["bird"]      # what is bird is not perch
    return masks


def content_box(alpha):
    ys, xs = np.nonzero(alpha >= 0.02)
    if len(ys) == 0:
        sys.exit("nothing is left of the picture")
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def fit(box):
    """Where the content's box lies on the card: its scale and its top left corner (the cutter's rule)."""
    x0, y0, x1, y1 = box
    cw, ch = x1 - x0, y1 - y0
    bx0, by0, bx1, by1 = ART_BOX
    bw, bh = bx1 - bx0, by1 - by0
    s = min(bw * (1 - 2 * PAD) / cw, bh * (1 - 2 * PAD) / ch, 2.0)
    nw, nh = max(1, round(cw * s)), max(1, round(ch * s))
    return s, (nw, nh), (bx0 + (bw - nw) // 2, by0 + (bh - nh) // 2)


def levels_gain(op):
    """One factor for every channel of every pixel: a picture gets lighter or darker, never another cast."""
    white = float(np.mean(np.asarray(op["white"], dtype=np.float64)))
    target = float(np.mean(np.asarray(op.get("target", PAPER), dtype=np.float64)))
    return float(np.clip(target / white, 1 - LEVELS_LIMIT, 1 + LEVELS_LIMIT))


def credit_words(ops):
    """What an edited plate's credit adds, from its operations: the words and their order are the spec's."""
    did = {op["op"] for op in ops}
    soft = "fade" in did or any(op["op"] == "remove-background" and op.get("ground") for op in ops)
    words = [word for word, said in (("recut", "recut" in did), ("frame removed", "remove-frame" in did),
                                     ("background removed", "remove-background" in did), ("edges softened", soft),
                                     ("levels matched", "levels" in did)) if said]
    return CREDIT + ", ".join(words) if words else ""


def edit(record, scan, folder):
    """Everything up to the scaling: the scan's colours, the edited opacity, the masks, the box."""
    settings = cut_settings(record)
    full = turned(scan, settings)
    base = base_cut(full, settings)
    rgb, alpha = base["rgb"], base["alpha"].copy()
    ox, oy = base["origin"]
    h, w = alpha.shape
    as_made = load_masks(record, folder, full.size, base["origin"], alpha.shape)
    ops = [op for op in record.get("ops", [])]
    for op in ops:
        if op["op"] not in OPS:
            sys.exit(f"{op['op']}: not an operation")
    # A mask does not claim paper: what the cutter left out as paper is no part of a bird or a perch.
    # The one exception is a record that says "take": "mask", for a pale bird that the cutter loses
    # with the paper: there the mask's own outline stands.
    drawn = ndimage.binary_dilation(base["alpha"] >= 0.5, iterations=2)
    by_mask = any(op["op"] == "remove-background" and op.get("take") == "mask" for op in ops)
    masks = as_made if by_mask else {name: mask & drawn for name, mask in as_made.items()}
    if any(op["op"] in ("remove-background", "fade") for op in ops) and "bird" not in masks:
        sys.exit("a fade or a removed background needs the bird's mask: the bird is what they leave alone")
    bird = masks.get("bird", np.zeros((h, w), bool))
    gain = None
    # the cutter's own box, so that a plate whose content does not change stays where it is on the card
    box = tuple(base["content"])
    for op in ops:
        if op["op"] == "remove-background":
            keep = np.zeros((h, w), bool)
            for name in op["keep"]:
                keep |= masks[name]
            seam = int(op.get("seam", 0))
            if seam:
                # the line drawn between a bird and its perch belongs to neither mask: a gap of up
                # to twice "seam" px between two kept masks is kept with them, so that no crack
                # opens there. A gap inside one mask (between two tail feathers) stays a gap.
                closed = ndimage.binary_closing(keep, iterations=seam)
                near = [ndimage.binary_dilation(masks[name], iterations=2 * seam) for name in op["keep"]]
                for i in range(len(near)):
                    for j in range(i + 1, len(near)):
                        keep |= closed & near[i] & near[j]
            choke = int(op.get("choke", 1))
            drawn_in = ndimage.binary_erosion(keep, iterations=choke) if choke else keep
            soft = ndimage.gaussian_filter(drawn_in.astype(np.float32), float(op.get("feather", 1.0)))
            if op.get("reach") is not None:
                far = ndimage.distance_transform_edt(~bird).astype(np.float32)
                near = 1.0 - smoothstep((far - float(op["reach"])) / float(op.get("soft", 1.0)))
                soft = soft * np.maximum(near, bird.astype(np.float32))
            ground = np.zeros((h, w), np.float32)
            if op.get("ground"):
                if op["ground"].get("kind") not in (None, OVAL):
                    sys.exit(f"{op['ground']['kind']}: not a kind of ground")
                gx0, gy0, gx1, gy1 = op["ground"]["box"]
                if not (gx0 < gx1 and gy0 < gy1):
                    # written backwards, a box would read as no width and no height at all, under every limit
                    sys.exit(f"{op['ground']['box']}: a ground's box has a width and a height")
                yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
                cx, cy = (gx0 + gx1) / 2 - ox, (gy0 + gy1) / 2 - oy
                r = np.sqrt(((xx - cx) / ((gx1 - gx0) / 2)) ** 2 + ((yy - cy) / ((gy1 - gy0) / 2)) ** 2)
                ground = smoothstep((1.0 - r) / 0.6)
            inside = np.ones((h, w), bool)
            if op.get("region"):
                rx0, ry0, rx1, ry1 = op["region"]
                inside[:] = False
                inside[max(0, ry0 - oy):max(0, ry1 - oy), max(0, rx0 - ox):max(0, rx1 - ox)] = True
            if op.get("take") == "mask":
                # the mask's own opacity, also where the cutter took a pale part for paper
                kept = np.maximum(soft, alpha * ground)
            else:
                kept = alpha * np.maximum(soft, ground)
            alpha = np.where(inside, kept, alpha)
            box = content_box(alpha)
        elif op["op"] == "fade":
            scale = fit(box)[0]
            width = float(op["width"]) / scale
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            edge = op["edge"]
            distance = {"bottom": box[3] - 1 - yy, "top": yy - box[1], "left": xx - box[0], "right": box[2] - 1 - xx}[edge]
            ramp = smoothstep(distance / width)
            if op.get("span"):
                a, b = op["span"]
                along = (xx + ox) if edge in ("bottom", "top") else (yy + oy)
                within = smoothstep((along - a) / width + 0.5) * smoothstep((b - along) / width + 0.5)
                ramp = 1.0 - (1.0 - ramp) * within
            spared = np.clip(ndimage.gaussian_filter(bird.astype(np.float32), 1.0) * 2.0, 0.0, 1.0)
            alpha = alpha * (ramp + (1.0 - ramp) * spared)
        elif op["op"] == "levels":
            if gain is not None:
                sys.exit("one levels transform for a picture, not two")
            gain = levels_gain(op)
    return {"rgb": rgb, "alpha": np.clip(alpha, 0.0, 1.0), "base": base, "masks": masks, "bird": bird,
            "bird_as_made": as_made.get("bird", bird),
            "box": box, "gain": gain, "size": full.size, "settings": settings}


def resize(channel, size):
    return np.asarray(Image.fromarray(np.ascontiguousarray(channel, dtype=np.float32), "F").resize(size, Image.LANCZOS))


def scaled(rgb, alpha, box, size, gain=None):
    """A box of the cutter's window at a size, as RGBA. Colours are weighted by opacity, so that a
    pixel that was left out gives nothing to its neighbours. Where the size is the box's own,
    nothing is scaled: the pixels are the scan's, under the opacity."""
    x0, y0, x1, y1 = box
    a = alpha[y0:y1, x0:x1]
    colours = rgb[y0:y1, x0:x1].astype(np.float32)
    if gain is not None:
        colours = np.clip(np.round(colours * gain), 0, 255)
    out = np.zeros((size[1], size[0], 4), np.uint8)
    if tuple(size) == (x1 - x0, y1 - y0):
        level = np.round(np.clip(a, 0.0, 1.0) * 255).astype(np.uint8)
        out[..., :3] = np.where(level[..., None] >= 1, np.clip(np.round(colours), 0, 255), 0).astype(np.uint8)
        out[..., 3] = level
        return out
    small_a = np.clip(resize(a, size), 0.0, 1.0)
    seen = small_a >= 0.5 / 255
    for c in range(3):
        weighted = resize(colours[..., c] * a, size)
        value = np.where(seen, weighted / np.maximum(small_a, 1e-6), 0.0)
        out[..., c] = np.clip(np.round(value), 0, 255).astype(np.uint8)
    out[..., 3] = np.round(small_a * 255).astype(np.uint8)
    return out


def to_card(rgb, alpha, box, gain=None):
    """Scale the box to the card, and lay it where the cutter lays a cut-out."""
    _, size, corner = fit(box)
    out = np.zeros((CARD_H, CARD_W, 4), np.uint8)
    out[corner[1]:corner[1] + size[1], corner[0]:corner[0] + size[0]] = scaled(rgb, alpha, box, size, gain)
    return out


def mask_to_card(mask, box):
    """A mask of the cutter's window as a 0-to-1 picture on the card."""
    x0, y0, x1, y1 = box
    _, size, corner = fit(box)
    out = np.zeros((CARD_H, CARD_W), np.float32)
    out[corner[1]:corner[1] + size[1], corner[0]:corner[0] + size[0]] = np.clip(resize(mask[y0:y1, x0:x1].astype(np.float32), size), 0, 1)
    return out


def webp(pixels):
    return cutter.webp_bytes(Image.fromarray(pixels, "RGBA"))


def make(record, scan, folder):
    """The picture of a record, as WebP bytes, and what the checks need to know of how it was made."""
    if record.get("outcome") in ("no-change", "hold") or not record.get("ops"):
        return None, None
    state = edit(record, scan, folder)
    pixels = to_card(state["rgb"], state["alpha"], state["box"], state["gain"])
    return webp(pixels), state


# ----------------------------------------------------------------------------------------------
# The larger picture of an edited plate, for a card's page on a screen with more device pixels than
# CSS pixels (large/<id>.webp in the pack). It is the same edit: one edit(), and then the step that
# scales to the card scales the same part of the plate to the page's size instead. So a mask, a
# removed background and a fade are in both pictures at the same places of the plate: a fade is a
# width in pixels of the scan once the edit has run, not a number of pixels of either picture.
# The cutter's own larger picture of such a plate would be the cut-out alone, the plate before its
# edit. The size, what is worth a file and the WebP quality are the cutter's rule and numbers.
# ----------------------------------------------------------------------------------------------

def shown_box(card, box):
    """The part of the plate that the card's picture shows, in whole pixels of the cutter's window,
    and its size on the card. It is the box the edit fitted to the card, less what lies outside the
    card's first and last pixel that is not fully clear: a fade begins at nothing, so the card's
    picture can begin a row or two inside the box. A card's page lays the larger picture into the
    box round those pixels of the card's picture (plate-boxes.json), so this is the part of the
    plate the larger picture holds. `card` is the card's picture, decoded."""
    x0, y0, x1, y1 = box
    _, (nw, nh), (cx, cy) = fit(box)
    seen = card[cy:cy + nh, cx:cx + nw, 3] > 0
    across, down = np.flatnonzero(seen.any(axis=0)), np.flatnonzero(seen.any(axis=1))
    if len(across) == 0:
        sys.exit("nothing is left of the picture")
    left, right, top, bottom = int(across[0]), int(across[-1]) + 1, int(down[0]), int(down[-1]) + 1
    kx, ky = (x1 - x0) / nw, (y1 - y0) / nh
    part = (x0 + round(left * kx), y0 + round(top * ky), x0 + round(right * kx), y0 + round(bottom * ky))
    return part, (right - left, bottom - top)


def page_plan(state, card):
    """Where a plate's larger picture comes from and how large it is, by the pack's rule: the part
    of the plate the card shows, fitted into the cutter's PAGE_BOX and never larger than it is in
    the scan; worth a file where it is at least WORTH times as wide as that part is on the card;
    and the WebP quality of its kind."""
    part, on_card = shown_box(card, state["box"])
    cw, ch = part[2] - part[0], part[3] - part[1]
    size = cutter.page_size(cw, ch)
    worth = size[0] >= cutter.WORTH * on_card[0]
    return {"box": [int(v) for v in part], "scan": [int(cw), int(ch)], "size": [int(v) for v in size], "card": [int(v) for v in on_card],
            "worth": bool(worth), "small": bool(cutter.share(cw, ch) < cutter.UPSCALE_BELOW or not worth),
            "quality": cutter.quality(tuple(size), (cw, ch))}


def to_page(rgb, alpha, box, size, gain=None):
    """The larger picture's pixels: the step that to_card is for the card, for the part of the plate
    the card shows and at the page's size, with no canvas round it. Nothing is sharpened."""
    return scaled(rgb, alpha, box, tuple(size), gain)


def mask_to_page(mask, box, size):
    """A mask of the cutter's window as a 0-to-1 picture at the larger picture's size."""
    x0, y0, x1, y1 = box
    return np.clip(resize(mask[y0:y1, x0:x1].astype(np.float32), tuple(size)), 0, 1)


def page_webp(pixels, plan):
    return cutter.webp_bytes(Image.fromarray(pixels, "RGBA"), plan["quality"])


def large_entry(data, plan):
    """The record's entry for a larger picture, as the cutter writes one: its size, its bytes and
    its SHA-256, and the size in the scan of the part of the plate it holds."""
    return {"size": list(plan["size"]), "bytes": len(data), "sha256": sha256(data), "scan": list(plan["scan"])}


def make_large(record, scan, folder, made=None):
    """The larger picture of a record, as WebP bytes (None where the pack's rule gives none), with
    where it comes from and what the checks need to know. `made` is what make() returned, where the
    card's picture was made already: the two pictures come from one edit."""
    data, state = made if made is not None else make(record, scan, folder)
    if state is None:
        return None, None, None
    plan = page_plan(state, decode(data))
    if not plan["worth"]:
        return None, plan, state
    pixels = to_page(state["rgb"], state["alpha"], plan["box"], plan["size"], state["gain"])
    return page_webp(pixels, plan), plan, state


# ----------------------------------------------------------------------------------------------
# The checks. Each takes the decoded picture (446 x 684 RGBA) and, where it needs them, the scan
# and the masks as the record names them, and returns numbers and a verdict.
# ----------------------------------------------------------------------------------------------

def decode(data):
    return np.asarray(Image.open(io.BytesIO(data)).convert("RGBA"))


def longest_run(flags):
    """The longest unbroken run along the second axis, over all rows."""
    best = 0
    for row in flags:
        if not row.any():
            continue
        edges = np.flatnonzero(np.diff(np.concatenate(([0], row.astype(np.int8), [0]))))
        best = max(best, int((edges[1::2] - edges[::2]).max()))
    return best


def hard_steps(alpha, bird=None):
    """Per side, where the picture goes from opaque to nothing within two pixels going out to that
    side: a hard cut. Each is laid so that its rows run along the side. The bird's own outline does
    not count."""
    opaque = alpha >= 200
    if bird is not None:
        opaque = opaque & ~(bird >= 0.5)
    clear = alpha <= 40
    out = {}
    for side, (o, c) in {"bottom": (opaque, clear), "top": (opaque[::-1], clear[::-1]),
                         "right": (opaque.T, clear.T), "left": (opaque.T[::-1], clear.T[::-1])}.items():
        step = np.zeros_like(o)
        step[:-1] |= o[:-1] & c[1:]
        step[:-2] |= o[:-2] & c[2:]
        out[side] = step
    return out


def hard_runs(alpha, bird=None):
    """Per side, the longest straight run (card px), in one row or column of the picture, along
    which it goes from opaque to nothing within two pixels: a hard cut. The bird's own outline
    does not count."""
    return {side: longest_run(step) for side, step in hard_steps(alpha, bird).items()}


def edge_traces(alpha, bird=None):
    """Per side, the edge where the picture goes from opaque to nothing within OVAL_LINE_SOFT pixels
    going out to that side, one pixel deep: the last opaque pixel of each such crossing. Laid as
    hard_steps lays its steps, with the rows along the side. The bird's own outline does not count."""
    opaque = alpha >= 200
    if bird is not None:
        opaque = opaque & ~(bird >= 0.5)
    clear = alpha <= 40
    out = {}
    for side, (o, c) in {"bottom": (opaque, clear), "top": (opaque[::-1], clear[::-1]),
                         "right": (opaque.T, clear.T), "left": (opaque.T[::-1], clear.T[::-1])}.items():
        trace = np.zeros_like(o)
        trace[:-1] = o[:-1] & ~o[1:]
        near = np.zeros_like(o)
        for k in range(1, OVAL_LINE_SOFT + 1):
            near[:-k] |= c[k:]
        out[side] = trace & near
    return out


def straight_runs(alpha, bird=None):
    """As hard_runs, for a side that need not lie level or upright: per side, the longest stretch
    (card px, counted along the row or column) over which the picture's edge keeps to one straight
    line, a line that is tilted by up to OVAL_TILT_MAX degrees. The edge is edge_traces' (a slanted
    edge crosses from one row to the next, and is a pixel softer there than a level one). It keeps
    to a line while it lies within OVAL_LINE_BAND px of it, and a hole of up to OVAL_LINE_HOLE px in
    it is bridged. The lines tried lie so close (a pixel of rise more in 140, a quarter of a pixel
    apart) that a straight side is followed whole for 140 px and more. Never less than hard_runs
    says."""
    spacing, per_px = 1.0 / 140, 4
    most = int(np.floor(np.tan(np.radians(OVAL_TILT_MAX)) / spacing))
    deep = int(round(OVAL_LINE_BAND * per_px))
    out = hard_runs(alpha, bird)
    for side, trace in edge_traces(alpha, bird).items():
        rows, cols = np.nonzero(trace)
        if not len(rows):
            continue
        wide = trace.shape[1] + OVAL_LINE_HOLE + 2
        for rise in range(-most, most + 1):
            # how far each pixel of the edge lies from the line through the picture's middle, in quarter pixels
            off = np.floor((rows - rise * spacing * (cols - trace.shape[1] / 2.0)) * per_px).astype(np.int64)
            off -= off.min()
            # one number for every (line, column) in which the edge lies: a run is a stretch of numbers that follow each other
            held = np.unique(((off[:, None] + np.arange(deep)[None, :]) * wide + cols[:, None]).ravel())
            breaks = np.flatnonzero(np.diff(held) > 1 + OVAL_LINE_HOLE)
            first = np.concatenate(([0], breaks + 1))
            last = np.concatenate((breaks, [len(held) - 1]))
            out[side] = max(out[side], int((held[last] - held[first]).max()) + 1)
    return out


def fade_width(alpha, edge, bird=None):
    """The median distance (card px) between 10% and 90% opacity, going in from an edge, over the
    lines that begin at the content's edge on that side (within 4 px of it) outside the bird: the
    lines the cut ran through. Lines that begin further in are the picture's own outline."""
    a = alpha.astype(np.float32) / 255.0
    b = np.zeros(a.shape, bool) if bird is None else bird >= 0.5
    if edge in ("left", "right"):
        a, b = a.T, b.T
    if edge in ("bottom", "right"):
        a, b = a[::-1], b[::-1]
    seen = a > 0.02
    if not seen.any():
        return None
    first = np.where(seen.any(axis=0), seen.argmax(axis=0), a.shape[0])
    widths = []
    for x in np.flatnonzero(first <= first.min() + 4):
        start = first[x]
        if b[start:start + 3, x].any():
            continue
        rest = a[start:, x]
        low, high = np.flatnonzero(rest >= 0.1), np.flatnonzero(rest >= 0.9)
        if len(low) and len(high):
            widths.append(high[0] - low[0])
    return float(np.median(widths)) if widths else None


def frame_lines(alpha):
    """Thin straight lines: the longest, as a share of the content's side it runs along."""
    opaque = alpha >= 128
    ys, xs = np.nonzero(opaque)
    if len(ys) == 0:
        return {"horizontal": 0.0, "vertical": 0.0}
    w, h = xs.max() + 1 - xs.min(), ys.max() + 1 - ys.min()
    out = {}
    for name, o, side in (("horizontal", opaque, w), ("vertical", opaque.T, h)):
        # a pixel is thin if the run of opaque pixels across the line through it is short
        across = np.zeros(o.shape, np.int32)
        run = np.zeros(o.shape[1], np.int32)
        for y in range(o.shape[0]):
            run = np.where(o[y], run + 1, 0)
            across[y] = run
        for y in range(o.shape[0] - 2, -1, -1):
            across[y] = np.where(o[y] & o[y + 1], np.maximum(across[y], across[y + 1]), across[y])
        thin = o & (across <= LINE_THICK)
        band = thin.copy()
        band[:-1] |= thin[1:]
        out[name] = round(float(longest_run(band) / max(1, side)), 3)
    return out


def lettering(alpha):
    """Small things that stand apart from the picture: how many, and how many of them stand in a
    row of three or more (a caption) or in an outer corner of the content (a plate number)."""
    opaque = alpha >= 128
    lab, n = ndimage.label(ndimage.binary_closing(opaque, iterations=1) | opaque)
    if n <= 1:
        return {"apart": 0, "in_a_row": 0, "in_a_corner": 0}
    areas = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
    objects = ndimage.find_objects(lab)
    ys, xs = np.nonzero(opaque)
    cx0, cx1, cy0, cy1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    main = np.isin(lab, [i + 1 for i, a in enumerate(areas) if a >= 0.02 * areas.sum()])
    far = ndimage.distance_transform_edt(~main)
    small = []
    for i, sl in enumerate(objects):
        if areas[i] >= 0.004 * areas.sum() or areas[i] < 3:
            continue
        if far[lab == i + 1].min() < 5:
            continue
        small.append(((sl[0].start + sl[0].stop) / 2, (sl[1].start + sl[1].stop) / 2, sl[0].stop - sl[0].start))
    rows = 0
    for y, x, height in small:
        level = [s for s in small if abs(s[0] - y) <= max(3, height)]
        if len(level) >= 3:
            rows += 1
    corners = 0
    for y, x, _ in small:
        fx, fy = (x - cx0) / max(1, cx1 - cx0), (y - cy0) / max(1, cy1 - cy0)
        if (fx < 0.15 or fx > 0.85) and (fy < 0.10 or fy > 0.90):
            corners += 1
    return {"apart": len(small), "in_a_row": rows, "in_a_corner": corners}


def block_worst(difference, where, block=8):
    """The largest mean signed difference over the blocks that lie wholly inside `where`."""
    h, w = where.shape
    hh, ww = h - h % block, w - w % block
    inside = where[:hh, :ww].reshape(hh // block, block, ww // block, block).all(axis=(1, 3))
    if not inside.any():
        return 0.0
    means = difference[:hh, :ww].reshape(hh // block, block, ww // block, block, 3).mean(axis=(1, 3))
    return float(np.abs(means[inside]).max())


def colours_kept(picture, reference, where, encode=webp):
    """How far the picture's colours are from the scan's inside `where`, and how far an encoding of
    the scan's own colours under the same opacity is: the encoder's loss on the same content.
    `encode` is how the picture was written (a larger picture has a WebP quality of its own)."""
    if where.sum() < 64:
        return {"pixels": int(where.sum()), "ok": True, "note": "too few pixels to measure"}
    null = reference.copy()
    null[..., 3] = picture[..., 3]
    null = decode(encode(null))
    d_out = picture[..., :3].astype(np.float32) - reference[..., :3].astype(np.float32)
    d_null = null[..., :3].astype(np.float32) - reference[..., :3].astype(np.float32)
    apart = picture[..., :3].astype(np.float32) - null[..., :3].astype(np.float32)
    bias = [round(float(apart[..., c][where].mean()), 2) for c in range(3)]
    loss, encoder = float(np.abs(d_out[where]).mean()), float(np.abs(d_null[where]).mean())
    block = block_worst(apart, where)
    ok = max(abs(b) for b in bias) <= BIAS_MAX and loss - encoder <= EXTRA_LOSS_MAX and block <= BLOCK_MAX
    return {"pixels": int(where.sum()), "bias": bias, "loss": round(loss, 2), "encoder": round(encoder, 2),
            "block": round(block, 2), "ok": bool(ok)}


def scan_colours(scan, state):
    """The scan file's own pixels in the cutter's window, read from the file here. What a picture's
    colours are held to must not come from what the operations returned: a fault in an operation
    that changes a colour would then be in the picture and in what it is held to, and hide."""
    full = np.asarray(turned(scan, state["settings"]))
    ox, oy = state["base"]["origin"]
    h, w = state["alpha"].shape
    return full[oy:oy + h, ox:ox + w]


def stated_gain(record):
    """The one factor a record's "levels" states, worked out from the record here, for the same
    reason (None: the record states no transform, so no pixel may be lighter or darker)."""
    stated = [op for op in record.get("ops", []) if op["op"] == "levels"]
    if not stated:
        return None
    white = sum(float(v) for v in stated[0]["white"]) / 3.0
    target = sum(float(v) for v in stated[0].get("target", PAPER)) / 3.0
    return min(max(target / white, 1 - LEVELS_LIMIT), 1 + LEVELS_LIMIT)


def scan_under(state, colours, gain, edited=True, page=None):
    """The picture the record's opacity makes of `colours`, a window of the scan (in measure: the
    scan file's own pixels, from scan_colours, and the record's stated levels factor). It takes the
    opacity and the box from the state and no colour, and it is worked out here and not by to_card,
    so that neither a fault in an operation nor one in the scaling can hide in what a picture is
    held to. An edited picture: every channel times the opacity, scaled, over the scaled opacity. A
    picture that was not edited is the pack's cutter's, and the cutter leaves the scaling to Pillow
    (an RGBA picture, resized in 8 bits); the two ways differ where a hard edge rings, so each kind
    of picture is held to its own. `page` is a larger picture's plan: the same for the part of the
    plate that picture holds, at its size and with no canvas round it."""
    if page is not None:
        x0, y0, x1, y1 = page["box"]
        size, corner, canvas = tuple(page["size"]), (0, 0), (page["size"][1], page["size"][0])
    else:
        x0, y0, x1, y1 = state["box"]
        _, size, corner = fit(state["box"])
        canvas = (CARD_H, CARD_W)
    colours = colours[y0:y1, x0:x1].astype(np.float32)
    if gain is not None:
        colours = np.clip(np.round(colours * gain), 0, 255)
    opacity = np.clip(state["alpha"][y0:y1, x0:x1], 0.0, 1.0)
    if edited:
        scaled = np.clip(resize(opacity, size), 0.0, 1.0)
        small = np.zeros((size[1], size[0], 4), np.float32)
        for c in range(3):
            small[..., c] = resize(colours[..., c] * opacity, size) / np.maximum(scaled, 1e-6)
        small[scaled < 0.5 / 255, :3] = 0.0
        small[..., 3] = scaled * 255.0
        small = np.clip(np.round(small), 0, 255).astype(np.uint8)
    else:
        whole = np.dstack([colours, np.round(opacity * 255)]).astype(np.uint8)
        small = np.asarray(Image.fromarray(whole, "RGBA").resize(size, Image.LANCZOS)).copy()
        small[small[..., 3] == 0] = 0       # as the cutter's composite leaves a clear pixel
    out = np.zeros(canvas + (4,), np.uint8)
    out[corner[1]:corner[1] + size[1], corner[0]:corner[0] + size[0]] = small
    return out


def nothing_painted(picture, expected, encode=webp):
    """Every pixel that shows at all, not only the bird: its opacity is the record's, and its colour
    times its opacity is the scan file's (`expected`, from scan_under), encoded as the tool encodes
    (`encode`: a larger picture has a WebP quality of its own).
    Colour is weighted by opacity because that is what reaches the page: a tone mixed into a
    half-clear pixel shows as much as the pixel does."""
    a = picture[..., 3].astype(np.float32)
    shown = (picture[..., 3] >= 1) | (expected[..., 3] >= 1)
    off = shown & (np.abs(a - expected[..., 3].astype(np.float32)) > OPACITY_STEP)
    off_share = float(off.sum() / max(1, shown.sum()))
    null = expected.copy()
    null[..., 3] = picture[..., 3]
    null = decode(encode(null))
    apart = (picture[..., :3].astype(np.float32) - null[..., :3].astype(np.float32)) * (a[..., None] / 255.0)
    soft = (picture[..., 3] >= 1) & (picture[..., 3] < 250)
    out = {"pixels": int(shown.sum()), "opacity_off": int(off.sum()), "opacity_off_share": round(off_share, 4),
           "half_clear": int(soft.sum())}
    bias, loss = [0.0, 0.0, 0.0], 0.0
    if soft.sum() >= 64:
        bias = [round(float(apart[..., c][soft].mean()), 2) for c in range(3)]
        loss = float(np.abs(apart[soft]).mean())
    block = block_worst(apart, np.ones(a.shape, bool))
    out.update({"bias": bias, "loss": round(loss, 2), "block": round(block, 2),
                "ok": bool(off_share <= OPACITY_OFF_MAX and max(abs(b) for b in bias) <= PAINT_BIAS_MAX
                           and loss <= PAINT_LOSS_MAX and block <= PAINT_BLOCK_MAX)})
    return out


def grounds_of(record, oval):
    """The grounds a record's removed backgrounds keep: the ovals, or the patches (a ground that names no kind)."""
    return [op["ground"] for op in record.get("ops", []) if op["op"] == "remove-background" and op.get("ground")
            and (op["ground"].get("kind") == OVAL) == oval]


def ground_patches(record, state):
    """A ground patch against the birds it lies under: its box's width over theirs together, its
    height over theirs (scan px, the bird's mask as it was made)."""
    boxes = [ground["box"] for ground in grounds_of(record, oval=False)]
    ys, xs = np.nonzero(state["bird_as_made"])
    if not boxes or len(ys) == 0:
        return None
    bw, bh = xs.max() + 1 - xs.min(), ys.max() + 1 - ys.min()
    width = max((b[2] - b[0]) / bw for b in boxes)
    height = max((b[3] - b[1]) / bh for b in boxes)
    return {"width_to_birds": round(float(width), 2), "height_to_birds": round(float(height), 2),
            "ok": bool(width <= GROUND_WIDTH_MAX and height <= GROUND_HEIGHT_MAX)}


def oval_on_card(ground, state):
    """An oval as the record states it, on the card: for every pixel of the card r, its distance from
    the middle of the oval's box in units of the box's half width and half height (1 on the ellipse),
    the oval's own opacity there (1 in its middle, nothing from its rim on), and the shorter half
    axis in card px. Worked out here from the box, and not taken from what the operation drew."""
    gx0, gy0, gx1, gy1 = ground["box"]
    ox, oy = state["base"]["origin"]
    x0, y0, x1, y1 = state["box"]
    _, (nw, nh), (left, top) = fit(state["box"])
    kx, ky = nw / (x1 - x0), nh / (y1 - y0)
    # the middle of a pixel of the cutter's window lies where the middle of its part of the card's picture lies
    cx, cy = left + ((gx0 + gx1) / 2 - ox + 0.5 - x0) * kx - 0.5, top + ((gy0 + gy1) / 2 - oy + 0.5 - y0) * ky - 0.5
    ax, ay = (gx1 - gx0) / 2 * kx, (gy1 - gy0) / 2 * ky
    yy, xx = np.mgrid[0:CARD_H, 0:CARD_W].astype(np.float32)
    r = np.sqrt(((xx - cx) / ax) ** 2 + ((yy - cy) / ay) ** 2)
    return r, smoothstep((1.0 - r) / 0.6), float(min(ax, ay))


def ground_oval(record, state, alpha, bird, placed, core):
    """An oval ("kind": "oval"): a scene, or the water a swimming bird sits on, kept inside an ellipse
    that is solid in its middle and clear at its rim. It is held in the place of a patch's two limits:
      - it is the record's one ground;
      - its box lies inside the cutter's window, so that no side of the scan cuts the ellipse;
      - on its rim, and just outside it, the picture is clear, but where the bird's own mask crosses
        the rim (a perch is no exception: it ends inside the oval, or fades with it);
      - under it the picture goes nowhere from showing to clear along a straight run: where a side of
        what the cut shows crosses the oval, the oval's own opacity is next to nothing there (a
        twentieth at the most). Measured as a hard run is, on the picture's opacity over the oval's
        own: in one row or column against HARD_RUN_MAX, as a level or upright side lies, and along
        one straight line of any tilt up to OVAL_TILT_MAX degrees (straight_runs) against
        OVAL_LINE_RUN_MAX, which is longer, because what a scene draws against bare paper (a
        mound's outline, a branch, a leaf) runs nearly straight for a stretch too;
      - it lowers no pixel of a bird: a bird lies in its solid middle or is kept by its own mask.
    `alpha` is the picture's opacity, `bird` the bird's mask on the card, `placed` the cut's opacity
    on the card and `core` the bird's core there (as the whole-bird check takes them)."""
    ovals = grounds_of(record, oval=True)
    if not ovals:
        return None
    ox, oy = state["base"]["origin"]
    h, w = state["alpha"].shape
    window = [int(ox), int(oy), int(ox + w), int(oy + h)]
    inside = all(b[0] >= window[0] and b[1] >= window[1] and b[2] <= window[2] and b[3] <= window[3]
                 for b in (ground["box"] for ground in ovals))
    beside = ndimage.binary_dilation(bird >= 0.5, iterations=3)
    rim, shows = 0, np.zeros((CARD_H, CARD_W), np.float32)
    for ground in ovals:
        r, own, least = oval_on_card(ground, state)
        ring = (r >= 1.0 - min(1.0 / least, 0.02)) & (r <= 1.0 + 2.0 / least) & ~beside
        rim = max(rim, int(alpha[ring].max()) if ring.any() else 0)
        shows = np.maximum(shows, own)
    for ground in grounds_of(record, oval=False):
        shows = np.maximum(shows, oval_on_card(ground, state)[1])
    # what the cut shows under the oval: the picture's opacity over the oval's own. Where the oval
    # shows nothing it is neither opaque nor clear, so no run is counted there.
    under = np.where(shows > OVAL_SHOWS, np.clip(alpha.astype(np.float32) / np.maximum(shows, 1e-6), 0, 255), 128.0)
    runs, lines = hard_runs(under, bird), straight_runs(under, bird)
    lowered = int(((alpha.astype(np.float32) < placed - OVAL_BIRD_STEP) & core).sum())
    ys, xs = np.nonzero(state["bird_as_made"])
    out = {"kind": OVAL, "grounds": len(ovals) + len(grounds_of(record, oval=False)), "box": list(ovals[0]["box"]),
           "window": window, "inside_the_window": bool(inside)}
    if len(ys):
        bw, bh = xs.max() + 1 - xs.min(), ys.max() + 1 - ys.min()
        out.update({"width_to_birds": round(float(max((g["box"][2] - g["box"][0]) / bw for g in ovals)), 2),
                    "height_to_birds": round(float(max((g["box"][3] - g["box"][1]) / bh for g in ovals)), 2)})
    out.update({"rim": rim, "cut_by_a_side": runs, "cut_along_a_line": lines, "birds_lowered": lowered,
                "ok": bool(out["grounds"] == 1 and inside and rim <= OVAL_RIM_MAX and max(runs.values()) <= HARD_RUN_MAX
                           and max(lines.values()) <= OVAL_LINE_RUN_MAX and lowered == 0)})
    return out


def halo(state, colours):
    """Along paint that was removed: the share of the kept rim (two scan pixels deep) whose colour
    is nearer to the removed paint beside it than to the kept picture behind it. `colours`: the
    scan file's own pixels in the cutter's window."""
    before, after = state["base"]["alpha"], state["alpha"]
    removed = (before >= 0.5) & (after < 0.05)
    kept = after >= 0.5
    if removed.sum() < 50:
        return {"rim": 0, "share": 0.0, "ok": True}
    near = ndimage.distance_transform_edt(~removed)
    rim = kept & (near <= 3.5)
    deep = kept & (near >= 6) & (near <= 12)
    rgb = colours.astype(np.float32)

    def local_mean(where, size=17):
        weight = ndimage.uniform_filter(where.astype(np.float32), size)
        total = np.stack([ndimage.uniform_filter(rgb[..., c] * where, size) for c in range(3)], axis=-1)
        return total / np.maximum(weight[..., None], 1e-6), weight > 1e-3

    outside, has_out = local_mean(removed)
    behind, has_in = local_mean(deep)
    judged = rim & has_out & has_in
    if judged.sum() < 20:
        return {"rim": int(judged.sum()), "share": 0.0, "ok": True}
    to_out = np.sqrt(((rgb - outside) ** 2).sum(axis=-1))
    to_in = np.sqrt(((rgb - behind) ** 2).sum(axis=-1))
    apart = np.sqrt(((outside - behind) ** 2).sum(axis=-1))
    # only where the two sides differ can a rim be told from the picture
    told = judged & (apart >= 30)
    if told.sum() < 20:
        return {"rim": int(judged.sum()), "share": 0.0, "ok": True, "note": "the removed paint has the picture's own colour here: left to the eye"}
    like_removed = (to_out + 8 < to_in) & told
    share = float(like_removed.sum() / told.sum())
    out = {"rim": int(told.sum()), "share": round(share, 3)}
    # the bird's own rim is judged by itself, so that a long clean perch does not hide a ring round the bird
    by_bird = told & ndimage.binary_dilation(state["bird"], iterations=4)
    if by_bird.sum() >= 20:
        out["bird_rim"] = int(by_bird.sum())
        out["bird_share"] = round(float((like_removed & by_bird).sum() / by_bird.sum()), 3)
    out["ok"] = bool(max(share, out.get("bird_share", 0.0)) <= HALO_MAX)
    return out


def measure(record, scan, folder, picture=None):
    """Every check on the picture of a record. `picture` is the file's bytes; without it the
    picture is made here."""
    data, state = make(record, scan, folder)
    if state is None:
        # nothing was edited: measure the pack's picture as it is, with whatever masks the record has
        state = edit({**record, "ops": []}, scan, folder)
    # what the picture is held to: the scan file's own pixels and the levels factor the record
    # states. Neither is taken from the state: the operations give opacity and a box, no colour.
    from_file = scan_colours(scan, state)
    gain = stated_gain(record) if data is not None else None
    if picture is None:
        # a picture that was not edited is the cutter's own: its scaling, not to_card's
        picture = data if data is not None else webp(scan_under(state, state["rgb"], state["gain"], edited=False))
    pixels = decode(picture)
    alpha = pixels[..., 3]
    box = state["box"]
    has_bird = "bird" in state["masks"]
    bird = mask_to_card(state["bird"], box) if has_bird else None
    out = {}

    # 1. whole bird
    if has_bird:
        h, w = state["bird"].shape
        m = state["bird"]
        touches = int(m[:2].sum() + m[-2:].sum() + m[:, :2].sum() + m[:, -2:].sum())
        base_alpha = np.round(np.clip(resize(state["base"]["alpha"][box[1]:box[3], box[0]:box[2]], fit(box)[1]), 0, 1) * 255)
        placed = np.zeros((CARD_H, CARD_W), np.float32)
        _, size, corner = fit(box)
        placed[corner[1]:corner[1] + size[1], corner[0]:corner[0] + size[0]] = base_alpha
        # the bird, less the soft edge a removed background gives its mask (choke and feather, at card size)
        rim = max([op.get("choke", 1) + 2 * op.get("feather", 1.0) for op in record.get("ops", []) if op["op"] == "remove-background"], default=0)
        core = ndimage.binary_erosion(bird >= 0.99, iterations=1 + int(np.ceil(rim * fit(box)[0])))
        lost = float(((alpha.astype(np.float32) < placed - 26) & core).sum() / max(1, core.sum()))
        # the bird as its mask was made, paper-pale parts and all: how much of it the picture does not show
        whole = ndimage.binary_erosion(mask_to_card(state["bird_as_made"], box) >= 0.99, iterations=1 + int(np.ceil(rim * fit(box)[0])))
        missing = float(((alpha < 128) & whole).sum() / max(1, whole.sum()))
        # nothing of the picture shows outside the card's picture box (the card's own frame covers what does)
        ys, xs = np.nonzero(alpha >= 13)
        inside = bool(len(ys) and xs.min() >= ART_BOX[0] and xs.max() < ART_BOX[2] and ys.min() >= ART_BOX[1] and ys.max() < ART_BOX[3])
        # the mask step keeps nothing of a bird outside its prompt box: where the model's mask went on
        # past the box, the bird is cut there in a straight line (None: the mask step did not say)
        cut = (record.get("masks", {}).get("bird") or {}).get("cut_at_box")
        box_cut = None if cut is None else round(max(cut.values()) * fit(box)[0], 1)
        ys, xs = np.nonzero(bird >= 0.5)
        side = max((xs.max() + 1 - xs.min()) / (ART_BOX[2] - ART_BOX[0]), (ys.max() + 1 - ys.min()) / (ART_BOX[3] - ART_BOX[1])) if len(ys) else 0.0
        out["whole_bird"] = {"mask_pixels_at_the_scan_edge": touches, "lost_to_the_edit": round(lost, 4),
                             "missing_from_the_picture": round(missing, 3), "inside_the_art_box": inside,
                             "mask_cut_at_its_box": box_cut,
                             "ok": bool(touches == 0 and lost <= BIRD_LOST_MAX and missing <= MISSING_MAX and inside
                                        and (box_cut is None or box_cut <= BOX_CUT_MAX))}
        shown = alpha >= 128
        rest = float((shown & (bird < 0.5)).sum() / max(1, (shown & (bird >= 0.5)).sum()))
        out["size"] = {"bird_side": round(float(side), 3), "range": list(BIRD_SIDE_RANGE),
                       "rest_to_bird": round(rest, 2), "rest_max": REST_MAX,
                       "ok": bool(BIRD_SIDE_RANGE[0] <= side <= BIRD_SIDE_RANGE[1] and rest <= REST_MAX)}
        kept = ground_oval(record, state, alpha, bird, placed, core) or ground_patches(record, state)
        if kept:
            out["ground"] = kept

    # 2. the bird's colours are the scan file's. The scan is scaled the picture's own way and under
    # the record's opacity: an encoder mixes colour across a rim, so a reference with other neighbours
    # (the scan's paper at full opacity) reads as a shift on a small bird that is nearly all rim.
    expected = scan_under(state, from_file, gain, edited=data is not None)
    if has_bird:
        where = ndimage.binary_erosion(bird >= 0.99, iterations=2) & (alpha >= 250)
    else:
        where = ndimage.binary_erosion(alpha >= 250, iterations=3)
    out["colours"] = colours_kept(pixels, expected, where)

    # 2b. nothing painted anywhere: every pixel that shows, against the scan file under the record's opacity
    out["paint"] = nothing_painted(pixels, expected)

    # 3. no rim of removed paint
    out["halo"] = halo(state, from_file)

    # 4. no hard line
    runs = hard_runs(alpha, bird)
    fades = {}
    for op in record.get("ops", []):
        if op["op"] == "fade":
            fades[op["edge"]] = fade_width(alpha, op["edge"], bird)
    ys, xs = np.nonzero(alpha >= 128)
    sides = {"bottom": xs.max() + 1 - xs.min(), "top": xs.max() + 1 - xs.min(),
             "left": ys.max() + 1 - ys.min(), "right": ys.max() + 1 - ys.min()} if len(ys) else {}
    out["edges"] = {"hard_run": runs, "share_of_side": {k: round(runs[k] / max(1, int(sides.get(k, 1))), 2) for k in runs},
                    "fade_width": fades,
                    "ok": bool(max(runs.values()) <= HARD_RUN_MAX and all(v is None or v >= FADE_MIN for v in fades.values()))}

    # 5. no frame, caption or number
    lines, letters = frame_lines(alpha), lettering(alpha)
    out["frame"] = {"thin_line": lines, **letters,
                    "ok": bool(max(lines.values()) < LINE_SHARE and letters["in_a_row"] == 0 and letters["in_a_corner"] == 0)}

    out["placing"] = {"scale": round(fit(box)[0], 4), "content": [int(v) for v in np.concatenate([np.nonzero((alpha > 5).any(axis=0))[0][[0, -1]], np.nonzero((alpha > 5).any(axis=1))[0][[0, -1]]])]}
    out["ok"] = all(part.get("ok", True) for part in out.values() if isinstance(part, dict))
    return out, picture


def measure_large(record, scan, folder, picture=None, made=None):
    """The two checks that hold colour, on the larger picture of a record and at its own size:
    `colours` and `paint` against the scan file's own pixels under the record's opacity, for the
    part of the plate that picture holds, worked out apart from the tool's own scaling as they are
    for the card. `picture` is a file's bytes that claim to be it; without it the picture is made
    here. (None, None) where the pack's rule gives the record no larger picture."""
    data, plan, state = make_large(record, scan, folder, made)
    if data is None:
        return None, None
    picture = data if picture is None else picture
    pixels = decode(picture)
    size = [int(pixels.shape[1]), int(pixels.shape[0])]
    out = {"size": {"picture": size, "rule": plan["size"], "of_the_scan": plan["scan"], "ok": size == plan["size"]}}
    if size == plan["size"]:
        def encode(p):
            return page_webp(p, plan)
        expected = scan_under(state, scan_colours(scan, state), stated_gain(record), page=plan)
        alpha = pixels[..., 3]
        if "bird" in state["masks"]:
            where = ndimage.binary_erosion(mask_to_page(state["bird"], plan["box"], plan["size"]) >= 0.99, iterations=2) & (alpha >= 250)
        else:
            where = ndimage.binary_erosion(alpha >= 250, iterations=3)
        out["colours"] = colours_kept(pixels, expected, where, encode)
        out["paint"] = nothing_painted(pixels, expected, encode)
    out["ok"] = all(part.get("ok", True) for part in out.values() if isinstance(part, dict))
    return out, picture


# ----------------------------------------------------------------------------------------------

def find_scans(folder, records):
    wanted = {record["scan"]["sha256"]: record["scan"].get("bytes") for record in records}
    sizes = {size for size in wanted.values() if size}
    known = all(wanted.values())
    found = {}
    for path in Path(folder).rglob("*"):
        if path.is_file() and not path.is_symlink() and (not known or path.stat().st_size in sizes):
            digest = sha256(path)
            if digest in wanted:
                found.setdefault(digest, path)
    return found


EDITED = ("fade", "remove-background", "recut")       # the outcomes that make a picture
EDIT_KEYS = ("outcome", "why", "ops", "masks", "maskModel", "prompts", "credit", "picture")


def pack_plates(pack_records):
    return json.loads(Path(pack_records).read_text())["plates"]


def of_the_pack(key, theirs):
    """An edited plate of the pack's record, as the record this tool works on."""
    record = {"id": int(key), "bird": theirs["bird"], "scan": {"sha256": theirs["fetched"]["rendition"]["sha256"]},
              "base": dict(theirs["picture"])}
    if theirs.get("cut"):
        record["cut"] = theirs["cut"]
    record.update({name: value for name, value in theirs["edit"].items() if name in EDIT_KEYS + ("held",)})
    if theirs.get(LARGE) is not None:
        record[LARGE] = theirs[LARGE]           # the plate's larger picture, pinned beside its "edit"
    return record


def held_back(pack_records):
    """The plates the pack holds back: the "held" list of decisions.json beside the pack's record.
    One line there takes a plate's picture out of the pack; its record, and its edit, stay."""
    path = Path(pack_records).with_name("decisions.json")
    if not path.is_file():
        return set()
    return {key for key in json.loads(path.read_text()).get("held", {}) if key != "about"}


def large_faults(record, scan, folder, made, file, held=False):
    """What is wrong with an edited plate's larger picture, as its record pins it and as the pack
    has it. `made` is what make() gave for the record; `file` is where the pack keeps the picture."""
    entry = record.get(LARGE)
    if entry is None:
        return [f"{LARGE}/{file.name} is in the pack, and the plate's record has no \"{LARGE}\" that pins it"] if file.exists() else []
    if not isinstance(entry, dict) or "upscaled" in entry:
        return [f"its \"{LARGE}\" names an upscaler: the larger picture of an edited plate is made by this tool, from the scan's own pixels"]
    data, plan, _ = make_large(record, scan, folder, made)
    about = f"the part of the plate its card shows is {plan['scan'][0]} by {plan['scan'][1]} px of the scan and {plan['card'][0]} px wide on the card"
    if data is None:
        return [f"its record pins a larger picture, and the rule gives it none: {about}, and a larger picture would be "
                f"{plan['size'][0]} px wide, under {cutter.WORTH} times that"]
    if [entry.get("size"), entry.get("scan")] != [plan["size"], plan["scan"]]:
        return [f"its \"{LARGE}\" is {entry.get('size')} for {entry.get('scan')} px of the scan, and the rule gives {plan['size']}: {about}"]
    if large_entry(data, plan) != entry:
        return ["the larger picture made now is not the one the record pins: it is the edit's picture at the page's size, "
                "made from the same scan, operations and masks (the cutter's cut-out alone is the plate before its edit)"]
    if held:
        return ["the plate is held back, and the pack has a larger picture of it: run scripts/plates/import-plates.py"] if file.exists() else []
    if not file.exists() or [file.stat().st_size, sha256(file)] != [entry["bytes"], entry["sha256"]]:
        return ["the pack's larger picture is not the one the record pins"]
    return []


def check(records, scans, pack, green=False, of_pack=False, masks=MASKS, out=()):
    """`records` is a list of (record, the folder its masks are in). With `of_pack` they are the
    pack's edited plates, and the pack's file of each is held to the record as well; `out` are
    the plates the pack holds back, which have no file there."""
    found = find_scans(scans, [record for record, _ in records])
    problems, red, held, by_hand, larger = [], [], [], [], 0

    def checks_of(record, numbers, of="", only=None):
        if numbers is None:
            return
        failed = [of + key for key, part in numbers.items() if isinstance(part, dict) and not part.get("ok", True) and (only is None or key in only)]
        if failed:
            red.append(f"{record['id']} {record['bird']} ({', '.join(failed)})")

    for record, folder in records:
        name = f"{record['id']} {record['bird']}"
        if record.get("held"):
            held.append(f"{name} (by {record['held'].get('by', 'nobody named')}: {record['held'].get('why', 'no reason given')})")
            if of_pack:
                problems.append(f"{name}: an edit that is held is not in the pack's record")
        bird = (record.get("masks") or {}).get("bird")
        if bird is not None and not record.get("maskModel"):
            by_hand.append(name)
        elif bird is not None and bird.get("cut_at_box") is None:
            # the mask step keeps nothing outside a prompt box; without its number nothing says
            # whether the bird was cut there
            problems.append(f"{name}: its bird's mask names a model and has no box-cut number: make the mask again with make_masks.py")
        if record.get("outcome") not in OUTCOMES:
            problems.append(f"{name}: {record.get('outcome') or 'nothing'} is not an outcome")
            continue
        if of_pack and record["outcome"] not in EDITED:
            problems.append(f"{name}: {record['outcome']} makes no picture, so the pack's record has no \"edit\" for it")
            continue
        if record["outcome"] in ("no-change", "hold"):
            if record.get("ops"):
                problems.append(f"{name}: {record['outcome']} has operations")
            if record["picture"] != record["base"]:
                problems.append(f"{name}: {record['outcome']} must pin the pack's own picture")
            file = Path(pack) / f"{record['id']}.webp"
            if not file.exists() or sha256(file) != record["base"]["sha256"]:
                problems.append(f"{name}: the pack's picture is not the one the record pins")
            elif green and record.get("masks") and record["outcome"] == "no-change":
                scan = found.get(record["scan"]["sha256"])
                if scan is None:
                    problems.append(f"{name}: its scan is not in {scans}")
                else:
                    checks_of(record, measure(record, scan, folder, file.read_bytes())[0])
            elif record["outcome"] == "no-change":
                checks_of(record, record.get("checks"))
            continue
        scan = found.get(record["scan"]["sha256"])
        if scan is None:
            problems.append(f"{name}: its scan is not in {scans}")
            continue
        if not str(record.get("credit", "")).startswith(CREDIT):
            problems.append(f"{name}: an edited plate says so in its credit")
        elif record["credit"] != credit_words(record.get("ops", [])):
            problems.append(f"{name}: its credit says \"{record['credit'][len(CREDIT):]}\", and its operations are \"{credit_words(record.get('ops', []))[len(CREDIT):]}\"")
        missing = [entry.get("file") for entry in (record.get("masks") or {}).values()
                   if not (Path(folder) / str(entry.get("file"))).is_file() or sha256(Path(folder) / entry["file"]) != entry.get("sha256")]
        if missing:
            problems.append(f"{name}: not the mask the record pins: {', '.join(map(str, missing))}")
            continue
        data, state = make(record, scan, folder)
        if data is None:
            problems.append(f"{name}: {record['outcome']} has no operations")
            continue
        pinned = [(record.get("picture") or {}).get("bytes"), (record.get("picture") or {}).get("sha256")]
        if [len(data), sha256(data)] != pinned:
            problems.append(f"{name}: the picture made now is not the one the record pins")
        if of_pack:
            file = Path(pack) / f"{record['id']}.webp"
            if str(record["id"]) in out:
                if file.exists():
                    problems.append(f"{name}: the plate is held back, and the pack has a picture of it: run scripts/plates/import-plates.py")
            elif not file.exists() or [file.stat().st_size, sha256(file)] != pinned:
                problems.append(f"{name}: the pack's picture is not the edited picture the record pins")
        checks_of(record, measure(record, scan, folder, data)[0] if green else record.get("checks"))
        if of_pack:
            # The larger picture of an edited plate is this tool's: the cutter's would be the plate before its edit.
            wrong = large_faults(record, scan, folder, (data, state), Path(pack) / LARGE / f"{record['id']}.webp", str(record["id"]) in out)
            problems += [f"{name}: {fault}" for fault in wrong]
            if record.get(LARGE) is not None and not wrong:
                larger += 1
                if green:
                    checks_of(record, measure_large(record, scan, folder, None, (data, state))[0], "the larger picture's ", ("size", "colours", "paint"))
    if of_pack:
        named = {entry.get("file") for record, _ in records for entry in (record.get("masks") or {}).values()}
        problems += [f"{path.name}: a file in {Path(masks).name}/ that no record names" for path in sorted(Path(masks).glob("*"))
                     if path.name not in named]
    if held:
        print(f"{len(held)} record(s) held, not to be used: " + "; ".join(held))
    if by_hand:
        print(f"{len(by_hand)} record(s) whose bird's mask was made by hand, so no box-cut number holds it: " + "; ".join(by_hand))
    if red:
        print(f"{len(red)} record(s) with a red check{'' if green else ' as stored'}: " + "; ".join(red))
        if green:
            problems.append(f"{len(red)} record(s) with a red check")
    if problems:
        sys.exit("\n".join(problems) + f"\n{len(problems)} problem(s).")
    if of_pack:
        away = sum(str(record["id"]) in out for record, _ in records)
        print(f"{len(records)} edited plates: every picture is made again byte for byte from its scan, its operations and its masks, "
              f"is the pack's file{f' ({away} held back, with no file there)' if away else ''}, and its credit says what its operations did"
              + ("; every check is green." if green else "."))
        print(f"{larger} of them have a larger picture for a card's page: each is made again byte for byte from the same scan, operations "
              f"and masks, is the size the pack's rule gives for the part of the plate its card shows, and is the pack's file"
              + ("; its colours and its opacity are the scan file's own at that size." if green else "."))
    else:
        print(f"{len(records)} records: every edited picture is made again byte for byte, every plate left as it is pins the pack's file, and every credit says what its operations did.")


def check_folder(folder, scans, pack, green=False):
    paths = sorted(Path(folder).glob("*.json"), key=lambda p: (len(p.stem), p.stem))
    return check([(json.loads(path.read_text()), path.parent) for path in paths], scans, pack, green)


def check_pack(pack_records, scans, pack, masks, green=False):
    plates = pack_plates(pack_records)
    records = [(of_the_pack(key, theirs), masks) for key, theirs in plates.items() if theirs.get("edit") is not None]
    return check(records, scans, pack, green, of_pack=True, masks=masks, out=held_back(pack_records))


def new(key, pack_records, scan, pack, out):
    """A plate's record, begun from the pack's own record: the pins and the cut, nothing decided."""
    plates = pack_plates(pack_records)
    if str(key) not in plates:
        sys.exit(f"{pack_records}: no plate {key}")
    theirs = plates[str(key)]
    if theirs.get("edit") is not None:
        sys.exit(f"plate {key} is edited already: the pack's record has its \"edit\"")
    pin = theirs["fetched"]["rendition"]["sha256"]
    if sha256(scan) != pin:
        sys.exit(f"{scan}: not the scan the pack's record names for plate {key}")
    picture = Path(pack) / f"{key}.webp"
    if picture.exists() and sha256(picture) != theirs["picture"]["sha256"]:
        sys.exit(f"{picture}: not the picture the pack's record pins")
    # A plate that is held back has no picture in the pack; its record still pins the cut.
    base = dict(theirs["picture"])
    record = {"id": int(key), "bird": theirs["bird"], "scan": {"sha256": pin, "bytes": Path(scan).stat().st_size},
              "base": base, "outcome": "", "why": ""}
    if theirs.get("cut"):
        record["cut"] = theirs["cut"]
    record.update({"ops": [], "picture": dict(base), "prompts": {}})
    path = Path(out) / f"{key}.json"
    if path.exists():
        sys.exit(f"{path}: is there already")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")
    print(f"{path}: {record['id']} {record['bird']}, nothing decided")


def pin(path, scan, picture, pack_records, pack, masks):
    """A decided edit goes into the pack: the plate's "edit" in the pack's record, its masks, its picture."""
    path = Path(path)
    record = json.loads(path.read_text())
    key, name = str(record["id"]), f"{record['id']} {record['bird']}"
    text = Path(pack_records).read_text()
    theirs = json.loads(text)["plates"].get(key)
    refused = []
    if theirs is None:
        sys.exit(f"{pack_records}: no plate {key}")
    if record.get("outcome") not in EDITED or not record.get("ops"):
        sys.exit(f"{name}: {record.get('outcome') or 'nothing decided'}: a plate that is left as it is has no \"edit\", and nothing is pinned")
    if record.get("held"):
        refused.append(f"the record is held (by {record['held'].get('by', 'nobody named')}): {record['held'].get('why', 'no reason given')}")
    if sha256(scan) != theirs["fetched"]["rendition"]["sha256"] or record["scan"]["sha256"] != theirs["fetched"]["rendition"]["sha256"]:
        refused.append("the scan is not the file the pack's record names (fetched.rendition)")
    if record.get("base", {}).get("sha256") != theirs["picture"]["sha256"]:
        refused.append("the record's base is not the picture the pack's record pins")
    if (record.get("cut") or None) != (theirs.get("cut") or None):
        refused.append("the record's cut settings are not the pack's")
    if any(op.get("op") == "levels" for op in record["ops"]):
        refused.append("a levels operation changes colours: the site says that nothing is recoloured, and the import takes no such plate")
    if record.get("credit") != credit_words(record["ops"]):
        refused.append("the credit is not the words the operations make: run apply --write")
    bird = (record.get("masks") or {}).get("bird")
    if bird is not None and record.get("maskModel") and bird.get("cut_at_box") is None:
        refused.append("the bird's mask names a model and has no box-cut number: make it again with make_masks.py")
    if refused:
        sys.exit(f"{name}: " + "\n".join(refused) + "\nnothing pinned.")
    data, _ = make(record, scan, path.parent)
    numbers, _ = measure(record, scan, path.parent, data)
    made = {"bytes": len(data), "sha256": sha256(data)}
    if record.get("picture") != made or Path(picture).read_bytes() != data:
        sys.exit(f"{name}: the picture is not what the record makes now: run apply --write, look at the result, and pin that\nnothing pinned.")
    if not numbers["ok"]:
        failed = [check for check, part in numbers.items() if isinstance(part, dict) and not part.get("ok", True)]
        sys.exit(f"{name}: red: {', '.join(failed)}\nnothing pinned.")

    edit = {name_: record[name_] for name_ in EDIT_KEYS if record.get(name_)}
    theirs = dict(theirs, edit=edit)
    # A larger picture that the record pinned is the plate before this edit: it goes, and
    # `large` makes the edit's own.
    before = theirs.pop(LARGE, None)
    Path(masks).mkdir(parents=True, exist_ok=True)
    for entry in (record.get("masks") or {}).values():
        (Path(masks) / entry["file"]).write_bytes((path.parent / entry["file"]).read_bytes())
    write_plate(pack_records, text, key, theirs)
    (Path(pack) / f"{key}.webp").write_bytes(data)
    larger = Path(pack) / LARGE / f"{key}.webp"
    if before is not None and larger.exists():
        larger.unlink()
    print(f"{name}: pinned. {made['bytes']} bytes, {record['credit']}. "
          + ("Its larger picture was the plate before this edit and is taken out of the pack. " if before is not None else "")
          + f"Now make its larger picture (plate_style.py large --id {key}), have it looked at and pin it, "
          f"and run scripts/plates/import-plates.py and node scripts/plates/plate-boxes.mjs.")


def write_plate(pack_records, text, key, theirs):
    """The pack's record has one plate a line; this plate's line is written again, and no other."""
    lines = text.split("\n")
    at = [i for i, line in enumerate(lines) if line.startswith(f' "{key}": ')]
    if len(at) != 1:
        sys.exit(f"{pack_records}: plate {key} is not on one line of its own")
    comma = "," if lines[at[0]].endswith(",") else ""
    lines[at[0]] = f' "{key}": {json.dumps(theirs, ensure_ascii=False)}{comma}'
    # in one step, so that nothing that reads the record meanwhile finds half of it
    whole = Path(pack_records).with_name(Path(pack_records).name + ".writing")
    whole.write_text("\n".join(lines))
    whole.replace(pack_records)


def large(key, scan, pack_records, pack, masks, out=None, pin=False, take_out=False):
    """The larger picture of an edited plate of the pack: made (and written into `out`, to be
    looked at), pinned into the pack, or taken out of it."""
    key = str(key)
    text = Path(pack_records).read_text()
    theirs = json.loads(text)["plates"].get(key)
    if theirs is None:
        sys.exit(f"{pack_records}: no plate {key}")
    name, file = f"{key} {theirs['bird']}", Path(pack) / LARGE / f"{key}.webp"
    if theirs.get("edit") is None:
        sys.exit(f"{name}: the plate was not edited after the cut, so its larger picture is the cutter's (scripts/plates/cut-plate.py --large)")

    def without():
        if LARGE in theirs:
            write_plate(pack_records, text, key, {name_: value for name_, value in theirs.items() if name_ != LARGE})
        if file.exists():
            file.unlink()

    if take_out:
        had = LARGE in theirs or file.exists()
        without()
        print(f"{name}: " + ("its larger picture is taken out of the pack and of its record. Now run scripts/plates/import-plates.py."
                             if had else "it has no larger picture."))
        return
    if not scan:
        sys.exit("--scan <the file the pack's record names>")
    if sha256(scan) != theirs["fetched"]["rendition"]["sha256"]:
        sys.exit(f"{name}: the scan is not the file the pack's record names (fetched.rendition)\nnothing written.")
    record = of_the_pack(key, theirs)
    made = make(record, scan, masks)
    if made[0] is None or {"bytes": len(made[0]), "sha256": sha256(made[0])} != record.get("picture"):
        sys.exit(f"{name}: the picture made now is not the edited picture the record pins: the larger picture is made from the same edit\nnothing written.")
    data, plan, _ = make_large(record, scan, masks, made)
    about = (f"the part of the plate its card shows is {plan['scan'][0]} by {plan['scan'][1]} px of the scan "
             f"and {plan['card'][0]} by {plan['card'][1]} px of the card's picture")
    if data is None:
        if pin:
            without()
        print(f"{name}: no larger picture: {about}, and a picture of {plan['size'][0]} by {plan['size'][1]} is under {cutter.WORTH} times "
              f"as wide as that{' (the scan is small: an upscaler is not run on an edited plate)' if plan['small'] else ''}."
              + (" Its record pins none." if pin else ""))
        return
    numbers, _ = measure_large(record, scan, masks, data, made)
    entry = large_entry(data, plan)
    if out:
        Path(out).mkdir(parents=True, exist_ok=True)
        (Path(out) / f"{key}.webp").write_bytes(data)
    print(f"{name}: {about}; WebP quality {plan['quality']}; checks {'pass' if numbers['ok'] else 'FAIL'}\n\"{LARGE}\": {json.dumps(entry)}")
    if not numbers["ok"]:
        failed = [check for check, part in numbers.items() if isinstance(part, dict) and not part.get("ok", True)]
        sys.exit(f"{name}: red at the larger picture's size: {', '.join(failed)}\nnothing pinned.")
    if pin:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
        write_plate(pack_records, text, key, {**{name_: value for name_, value in theirs.items() if name_ != LARGE}, LARGE: entry})
        print(f"{name}: its larger picture is pinned. Now run scripts/plates/import-plates.py.")


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("apply", "measure", "pin"):
        p = sub.add_parser(name)
        p.add_argument("--record", required=True)
        p.add_argument("--scan", required=True)
        if name == "apply":
            p.add_argument("--out", required=True)
            p.add_argument("--write", action="store_true")
            p.add_argument("--base", help="the pack's picture, for a plate that is left as it is: its checks are measured on that file")
        elif name == "measure":
            p.add_argument("--picture")
        else:
            p.add_argument("--picture", required=True, help="the edited picture, as apply wrote it")
    p = sub.add_parser("check")
    p.add_argument("--records", help="a work folder of records; without it, the edited plates of the pack's record")
    p.add_argument("--scans", required=True)
    p.add_argument("--green", action="store_true", help="measure every plate again; a red check fails")
    p = sub.add_parser("new")
    p.add_argument("--id", required=True)
    p.add_argument("--scan", required=True)
    p.add_argument("--out", required=True)
    p = sub.add_parser("large")
    p.add_argument("--id", required=True, help="an edited plate of the pack, by its card id")
    p.add_argument("--scan", help="the file the pack's record names for the plate")
    p.add_argument("--out", help="write the larger picture into this folder, to be looked at")
    p.add_argument("--pin", action="store_true", help="put the larger picture into the pack and its entry into the plate's record")
    p.add_argument("--take-out", action="store_true", dest="take_out", help="take the plate's larger picture out of the pack and of its record")
    for p in sub.choices.values():
        # Where the pack is. The tests point these at a pack of their own.
        p.add_argument("--pack-records", default=str(PACK_RECORDS), help="the pack's records.json (default: the repository's)")
        p.add_argument("--pack", default=str(PACK), help="the pack's pictures (default: the repository's)")
        p.add_argument("--masks", default=str(MASKS), help="the masks of the pack's edited plates (default: masks/ beside this file)")
    args = parser.parse_args()
    if args.command == "check":
        if args.records:
            return check_folder(args.records, args.scans, args.pack, args.green)
        return check_pack(args.pack_records, args.scans, args.pack, args.masks, args.green)
    if args.command == "new":
        return new(args.id, args.pack_records, args.scan, args.pack, args.out)
    if args.command == "pin":
        return pin(args.record, args.scan, args.picture, args.pack_records, args.pack, args.masks)
    if args.command == "large":
        return large(args.id, args.scan, args.pack_records, args.pack, args.masks, args.out, args.pin, args.take_out)
    path = Path(args.record)
    record = json.loads(path.read_text())
    if sha256(args.scan) != record["scan"]["sha256"]:
        sys.exit(f"{args.scan}: not the scan the record names")
    if args.command == "apply":
        data, _ = make(record, args.scan, path.parent)
        if data is None:
            if args.write and record.get("masks"):
                picture = None
                if args.base:
                    picture = Path(args.base).read_bytes()
                    if sha256(picture) != record["base"]["sha256"]:
                        sys.exit(f"{args.base}: not the pack's picture the record names")
                record["checks"] = measure(record, args.scan, path.parent, picture)[0]      # the pack's picture, measured as it is
                path.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")
            print(f"{record['id']} {record['bird']}: {record.get('outcome') or 'nothing decided'}, nothing to make")
            return
        out = Path(args.out)
        out.mkdir(parents=True, exist_ok=True)
        (out / f"{record['id']}.webp").write_bytes(data)
        numbers, _ = measure(record, args.scan, path.parent, data)
        if args.write:
            record["picture"] = {"bytes": len(data), "sha256": sha256(data)}
            record["credit"] = credit_words(record["ops"])
            record["checks"] = numbers
            path.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")
        print(f"{record['id']} {record['bird']}: {len(data)} bytes, checks {'pass' if numbers['ok'] else 'FAIL'}")
        return
    picture = Path(args.picture).read_bytes() if args.picture else None
    numbers, _ = measure(record, args.scan, path.parent, picture)
    print(json.dumps(numbers, indent=2))
    sys.exit(0 if numbers["ok"] else 1)


if __name__ == "__main__":
    main()
