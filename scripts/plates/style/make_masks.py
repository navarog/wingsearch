#!/usr/bin/env python3
"""Makes the masks of a plate with a segmentation model, from the boxes and points of a record.

    make_masks.py --weights <sam_hq_vit_b.pth> --scan <scan> [<scan> ...] --record <records/ID.json> [...]

This is the one step of the plate post-processing that runs a model, and the only one that is not
held to "same input, same bytes": a model's arithmetic can differ from one machine to the next.
So what it makes is written down. Each mask is saved beside the record as a 1-bit PNG, the size of
the scan after the record's quarter turn, and the record pins its SHA-256. plate_style.py reads
the saved masks and never runs a model.

A mask says where something is. It is never used to draw or fill a pixel: plate_style.py only
multiplies a scan pixel's opacity by it.

The record's "prompts" say what to mask, in pixels of the turned scan:

    "prompts": {
      "bird":  [{"box": [x0, y0, x1, y1], "points": [[x, y, 1], [x, y, 0]]}, ...],   one entry per bird
      "perch": [{"box": [...]}]                                                     what the bird stands on
    }

A point's third number is 1 for "this is part of it" and 0 for "this is not". Each entry is one
object; the entries of a name are joined. The model is run on a window around each entry (its box
and a margin), so that a small bird is seen as large as a big one. Nothing of an entry is kept
outside its box. Where the model's mask goes on past the box it is cut there in a straight line:
the script says so, and the record keeps the longest such run for each side ("cut_at_box").

Model: HQ-SAM, ViT-B (Ke et al., "Segment Anything in High Quality", 2023), Apache-2.0. The
weights are not in this folder; see README.md for their address, size and SHA-256. Needs the
packages of requirements-mask.txt.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

WEIGHTS_SHA256 = "14a9d662cd6f5a9c2dba6d40ab0058d88d287e4a18fd6fdc6ad5fb1a3fdeaa57"
TURNS = {90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}
MARGIN = 0.20          # the window around an entry's box, as a share of the box's longer side
MIN_WINDOW = 256       # and never smaller than this, in scan pixels
SMALL_PIECE = 0.02     # a piece smaller than this share of an entry's largest piece is a speck
SMALL_HOLE = 0.01      # a hole smaller than this share of the object is closed


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def load_predictor(weights):
    import torch
    from segment_anything_hq import SamPredictor, sam_model_registry
    torch.manual_seed(0)
    torch.set_num_threads(4)
    sam = sam_model_registry["vit_b"](checkpoint=None)
    # weights_only: the file is read as numbers, never as code
    state = torch.load(weights, map_location="cpu", weights_only=True)
    sam.load_state_dict(state)
    sam.eval()
    return SamPredictor(sam)


def window(entry, width, height):
    xs, ys = [], []
    if entry.get("box"):
        x0, y0, x1, y1 = entry["box"]
        xs += [x0, x1]
        ys += [y0, y1]
    for x, y, _ in entry.get("points", []):
        xs.append(x)
        ys.append(y)
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    m = max(MARGIN * max(x1 - x0, y1 - y0), (MIN_WINDOW - (x1 - x0)) / 2, (MIN_WINDOW - (y1 - y0)) / 2, 8)
    return (max(0, int(x0 - m)), max(0, int(y0 - m)), min(width, int(x1 + m) + 1), min(height, int(y1 + m) + 1))


def tidy(mask):
    """One object, without the model's specks: the pieces of at least SMALL_PIECE of the largest
    piece are kept, and holes of less than SMALL_HOLE of the object are closed. A piece that hangs
    on the object by a thread two pixels wide is a piece of its own. Plain code."""
    from scipy import ndimage
    opened = ndimage.binary_opening(mask, iterations=2)
    lab, n = ndimage.label(opened)
    if n == 0:
        return mask
    areas = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
    body = np.isin(lab, [i + 1 for i, a in enumerate(areas) if a >= SMALL_PIECE * areas.max()])
    keep = mask & ndimage.binary_dilation(body, iterations=3)
    holes, nh = ndimage.label(ndimage.binary_fill_holes(keep) & ~keep)
    if nh:
        hs = ndimage.sum(np.ones_like(holes), holes, index=np.arange(1, nh + 1))
        keep |= np.isin(holes, [j + 1 for j, v in enumerate(hs) if v < SMALL_HOLE * keep.sum()])
    return keep


def longest(flags):
    """The longest run of true values."""
    if not flags.any():
        return 0
    ends = np.flatnonzero(np.diff(np.concatenate(([0], flags.astype(np.int8), [0]))))
    return int((ends[1::2] - ends[::2]).max())


def cut_at_box(raw, box, kept):
    """Where the model's mask goes on past its entry's box, so that the clip cuts it in a straight
    line: for each side, the longest run in scan pixels along which the mask lies on both sides of
    the box's line and what lies outside is in no kept mask of that name. A toe, a bill's tip, a
    forehead end like this. `raw` is the entry's mask before the clip, `kept` what the name keeps."""
    h, w = raw.shape
    x0, y0 = max(0, int(box[0])), max(0, int(box[1]))
    x1, y1 = min(w - 1, int(box[2])), min(h - 1, int(box[3]))
    lost = raw & ~kept
    out = {"left": 0, "top": 0, "right": 0, "bottom": 0}
    if x0 > 0:
        out["left"] = longest(raw[y0:y1 + 1, x0] & lost[y0:y1 + 1, x0 - 1])
    if x1 + 1 < w:
        out["right"] = longest(raw[y0:y1 + 1, x1] & lost[y0:y1 + 1, x1 + 1])
    if y0 > 0:
        out["top"] = longest(raw[y0, x0:x1 + 1] & lost[y0 - 1, x0:x1 + 1])
    if y1 + 1 < h:
        out["bottom"] = longest(raw[y1, x0:x1 + 1] & lost[y1 + 1, x0:x1 + 1])
    return out


def mask_of(predictor, rgb, entry):
    """An entry's mask, clipped to its box; the mask before the clip; the model's score."""
    h, w, _ = rgb.shape
    wx0, wy0, wx1, wy1 = window(entry, w, h)
    predictor.set_image(np.ascontiguousarray(rgb[wy0:wy1, wx0:wx1]))
    box = None
    if entry.get("box"):
        x0, y0, x1, y1 = entry["box"]
        box = np.array([x0 - wx0, y0 - wy0, x1 - wx0, y1 - wy0], dtype=np.float32)
    points = labels = None
    if entry.get("points"):
        points = np.array([[x - wx0, y - wy0] for x, y, _ in entry["points"]], dtype=np.float32)
        labels = np.array([int(label) for _, _, label in entry["points"]], dtype=np.int32)
    masks, scores, _ = predictor.predict(point_coords=points, point_labels=labels, box=box,
                                         multimask_output=False, hq_token_only=False)
    raw = np.zeros((h, w), bool)
    raw[wy0:wy1, wx0:wx1] = tidy(masks[0].astype(bool))
    out = raw
    if box is not None and entry.get("clip", True):
        # nothing of an entry lies outside its own box: the box is the examiner's word
        x0, y0, x1, y1 = entry["box"]
        keep = np.zeros((h, w), bool)
        keep[max(0, int(y0)):int(y1) + 1, max(0, int(x0)):int(x1) + 1] = True
        out = raw & keep
    return out, raw, float(scores[0])


def masks_of(predictor, rgb, entries):
    """The joined mask of a name, the scores, and where a box cut a mask that went on past it."""
    total = np.zeros(rgb.shape[:2], bool)
    raws, scores = [], []
    for entry in entries:
        mask, raw, score = mask_of(predictor, rgb, entry)
        total |= mask
        raws.append(raw)
        scores.append(round(score, 3))
    cut = {"left": 0, "top": 0, "right": 0, "bottom": 0}
    for entry, raw in zip(entries, raws):
        if entry.get("box") and entry.get("clip", True):
            for side, run in cut_at_box(raw, entry["box"], total).items():
                cut[side] = max(cut[side], run)
    return total, scores, cut


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--weights", required=True)
    parser.add_argument("--scan", required=True, nargs="+", help="one scan for each record, in the same order")
    parser.add_argument("--record", required=True, nargs="+")
    args = parser.parse_args()
    if len(args.scan) != len(args.record):
        sys.exit("one scan for each record")
    digest = sha256(args.weights)
    if digest != WEIGHTS_SHA256:
        sys.exit(f"{args.weights}: not the weights this script names (SHA-256 {digest})")
    predictor = load_predictor(args.weights)
    for scan, record_file in zip(args.scan, args.record):
        record_path = Path(record_file)
        record = json.loads(record_path.read_text())
        if sha256(scan) != record["scan"]["sha256"]:
            sys.exit(f"{scan}: not the scan the record names")
        img = Image.open(scan).convert("RGB")
        turn = (record.get("cut") or {}).get("turn")
        for op in record.get("ops", []):
            turn = op.get("turn", turn) if op["op"] == "recut" else turn
        if turn:
            img = img.transpose(TURNS[turn])
        rgb = np.asarray(img)
        record["masks"] = {}
        for name, entries in record.get("prompts", {}).items():
            total, scores, cut = masks_of(predictor, rgb, entries)
            file = f"{record_path.stem}.{name}.png"
            Image.fromarray(total).convert("1").save(record_path.with_name(file), optimize=False)
            record["masks"][name] = {"file": file, "sha256": sha256(record_path.with_name(file)),
                                     "pixels": int(total.sum()), "scores": scores, "cut_at_box": cut}
            print(f"{record_path.stem} {name}: {int(total.sum())} pixels, scores {scores}")
            if max(cut.values()):
                where = ", ".join(f"{side} {run} px" for side, run in cut.items() if run)
                print(f"{record_path.stem} {name}: the mask goes on past its box and is cut there in a straight line ({where}): "
                      "if that is a part of it, widen the box; if it is something else, say so with a point")
        record["maskModel"] = {"name": "HQ-SAM ViT-B", "weights": WEIGHTS_SHA256}
        record_path.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
