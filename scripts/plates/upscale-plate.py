#!/usr/bin/env python3
"""Enlarges the cut of a plate whose scan has too few pixels for a card's page.

    scripts/plates/upscale-plate.py --fetched <folder> --model <folder> [--only 134,369]
                                    [--out <folder>] [--keep <folder>] [--threads 8]

A card's page draws the bird larger than the card does, and cut-plate.py makes a larger picture
for it from the scan's own pixels. Some scans are small: the bird has fewer pixels in them than a
phone draws. For those, and only for those (cut-plate.py's small()), this script enlarges
the cut with a network that was trained to enlarge photographs, and writes the larger picture
out of what the network gives. It is the one place where a picture of the pack holds pixels that
are not the scan's, so what it may do is narrow, and every plate is held to it:

  what goes in     the cut at the scan's own pixels: the box of the bird, with the paper around it
                   as the scan has it. Nothing else: no text, no other picture, no setting that
                   says what the picture shows.
  what comes out   the same picture with twice as many pixels each way (FACTOR), made smaller
                   where that is more than the page draws (cut-plate.py's PAGE_BOX), with the
                   cutter's own resize. Never more than twice the scan.
  made small again the picture, made as small as the cut was, has to be the cut: closer to it
                   than the cut enlarged plainly and written the same way is, over the whole bird
                   and in every block of 8 by 8 pixels (cut-plate.py's small_again() and its
                   bounds, SMALL_AGAIN). A network that paints a detail of its own fails there.
  the outline      is the cutter's, not the network's: the transparency of the picture is the cut's
                   own mask at the larger size (cut-plate.py's outline()), and where that says
                   "nothing", nothing is drawn.
  it has to help   the picture has to be clearly sharper than the cut enlarged plainly, which is
                   what a browser does with the cut: its edges at least HELPS times as strong.
                   Where the network adds nothing to see, the plate keeps the scan's own pixels.
  a look           the numbers do not see everything, so every plate is looked at beside its
                   cut before it goes into the pack (the README says how).
A plate that fails is left without an enlarged picture; this script says which and why.

The network is Swin2SR (Conde, Choi and others, 2022), the "classical image super-resolution"
model for a factor of two: it was trained to give back a photograph that had been made half as
large, and to be as close to it as it can, not to look sharp. Its code and its weights are not in
this repository, and this script asks no server for them. --model names a folder that holds two
files, which this script knows by their SHA-256 and refuses otherwise:

  network_swin2sr.py                  models/network_swin2sr.py of github.com/mv-lab/swin2sr
  Swin2SR_ClassicalSR_X2_64.pth       from that project's release v0.0.1

Both are under the Apache License 2.0 (the README here has the lines). The weights are read as
numbers and nothing else (torch.load with weights_only=True): a weight file can hold a program,
and this way it is never run. The network file is the project's own code and is run: run this
script where it can reach no network (the README has the command).

Needs what scripts/plates/requirements-upscale.txt pins: the cutter's three packages and PyTorch
for a CPU. The files it writes are the same bytes on every run on the machine they were made on
(tried twice for two plates); another processor or another version of PyTorch may round a pixel
another way, which is why cut-plate.py --check holds these files by what they are and does not
make them again.

For every plate it enlarges it prints the entry for the plate's record in records.json
("large": the size, the bytes and the SHA-256 of the file, the bird's size in the scan, and under
"upscaled" the network, its release, the weight file with its SHA-256, the factor and what the
picture is from the cut when made small again).
"""

import argparse
import hashlib
import importlib.util
import io
import json
import sys
import time
import types
from pathlib import Path

HERE = Path(__file__).resolve().parent

# The network: its name, where it is from, and the two files, each known by its SHA-256.
UPSCALER = {
    "by": "Swin2SR",
    "project": "https://github.com/mv-lab/swin2sr",
    "tag": "v0.0.1",
    "weights": "Swin2SR_ClassicalSR_X2_64.pth",
    "sha256": "04834dbf863f00168ece32f9fc34ad1e3ad48ff1bf8098812573ed5810b59fa0",
    "network": "network_swin2sr.py",
    "networkSha256": "7c9cc4de2233870768003963556106bba59c69b42e6d324e5bcb44b3fa6fb6b1",
}
FACTOR = 2
# An enlarged picture has to be clearly sharper than its cut enlarged plainly (with the cutter's
# resize, to the same size): the mean difference between a pixel and its neighbour to the right and
# below, over the pixels both pictures draw whole, at least this many times the plain one's. A
# quarter stronger: on the sample of eight plates the network gave 1.41 to 1.76 (the README has
# the table), and the one plate of the pack that it was tried on and that stayed under the bound came to 1.2.
HELPS = 1.25
# How the project's own test script builds the network for these weights (main_test_swin2sr.py,
# task classical_sr, scale 2, training patch size 64).
NETWORK = dict(upscale=FACTOR, in_chans=3, img_size=64, window_size=8, img_range=1., depths=[6] * 6, embed_dim=180,
               num_heads=[6] * 6, mlp_ratio=2, upsampler="pixelshuffle", resi_connection="1conv")


def cutter():
    """cut-plate.py as a module: the cut, the sizes, the outline and the bounds are its own."""
    spec = importlib.util.spec_from_file_location("cut_plate", HERE / "cut-plate.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def known(path, digest):
    if not path.is_file():
        sys.exit(f"{path}: not there. --model names a folder that holds {UPSCALER['network']} and {UPSCALER['weights']}.")
    found = hashlib.sha256(path.read_bytes()).hexdigest()
    if found != digest:
        sys.exit(f"{path}: its SHA-256 is {found}, not {digest}: not the file this script was written for.")
    return path


def network(folder):
    """The project's network with the project's weights. The weights are loaded as numbers only."""
    import torch
    from torch import nn

    # The network file imports three names from the package timm, which is not installed for it:
    # a layer that does nothing outside training, a helper that makes a pair, and an initialiser
    # of weights that are then loaded anyway. They are written out here.
    class DropPath(nn.Module):
        def __init__(self, drop_prob=0.):
            super().__init__()

        def forward(self, x):
            return x

    layers = types.ModuleType("timm.models.layers")
    layers.DropPath = DropPath
    layers.to_2tuple = lambda x: tuple(x) if isinstance(x, (tuple, list)) else (x, x)
    layers.trunc_normal_ = nn.init.trunc_normal_
    for name in ("timm", "timm.models"):
        sys.modules.setdefault(name, types.ModuleType(name))
    sys.modules["timm.models.layers"] = layers

    spec = importlib.util.spec_from_file_location("network_swin2sr", known(folder / UPSCALER["network"], UPSCALER["networkSha256"]))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    net = module.Swin2SR(**NETWORK)
    state = torch.load(known(folder / UPSCALER["weights"], UPSCALER["sha256"]), map_location="cpu", weights_only=True)
    # The file is the table of weights itself, each by its name; every name has to be the network's.
    net.load_state_dict(state, strict=True)
    net.eval()
    return net


def enlarge(net, crop):
    """The cut's colours with FACTOR times the pixels each way, as the network gives them."""
    import numpy as np
    import torch
    from PIL import Image

    rgb = torch.from_numpy(np.asarray(crop.convert("RGB")).astype(np.float32) / 255).permute(2, 0, 1)[None]
    with torch.no_grad():
        out = net(rgb).clamp_(0, 1)[0].permute(1, 2, 0).numpy()
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGB")


def picture(cut, ex, enlarged):
    """The larger picture: the network's colours at the page's size, inside the cutter's outline and nowhere else."""
    import numpy as np
    from PIL import Image

    crop = cut.bird(ex)
    size = cut.page_size(*crop.size, most=FACTOR)
    colours = enlarged if enlarged.size == size else enlarged.resize(size, Image.LANCZOS)
    alpha = cut.outline(ex, size)
    pixels = np.dstack([np.asarray(colours), np.asarray(alpha)])
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA")


def edges(picture):
    """How strong the edges of a picture are: the mean difference between a pixel and its neighbour to
    the right and below, over the pixels that are drawn whole and whose two neighbours are."""
    import numpy as np

    pixels = np.asarray(picture.convert("RGBA")).astype(np.float64)
    whole = pixels[..., 3] == 255
    grey = pixels[..., :3].mean(axis=2)
    counted = whole[:-1, :-1] & whole[1:, :-1] & whole[:-1, 1:]
    if not counted.any():
        return 0.0
    return float((np.abs(grey[:-1, 1:] - grey[:-1, :-1]) + np.abs(grey[1:, :-1] - grey[:-1, :-1]))[counted].mean())


def sharper(cut, ex, made):
    """How many times as strong the edges of the enlarged picture are as those of the cut enlarged plainly to its size."""
    from PIL import Image

    plain = cut.bird(ex).resize(made.size, Image.LANCZOS)
    return round(edges(made) / max(edges(plain), 1e-9), 2)


def problems(cut, ex, data):
    """What keeps an enlarged picture out, by what a number can hold; and the numbers."""
    import numpy as np
    from PIL import Image

    made = Image.open(io.BytesIO(data)).convert("RGBA")
    found = []
    if not np.array_equal(np.asarray(made.getchannel("A")), np.asarray(cut.outline(ex, made.size))):
        found.append("the file's transparency is not the cutter's outline")
    small = cut.small_again(made, ex)
    if small is None or any(small[name] > cut.SMALL_AGAIN[name] for name in cut.SMALL_AGAIN):
        found.append(f"made small again it is {small} from the cut beside the cut's plain enlargement, past {cut.SMALL_AGAIN}")
    gain = sharper(cut, ex, made)
    if gain < HELPS:
        found.append(f"its edges are {gain} times as strong as the plain enlargement's, under {HELPS}: it does not clearly help")
    return found, small, gain


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--fetched", type=Path, required=True, help="the folder that holds the fetched files (a scan is known by its SHA-256)")
    parser.add_argument("--model", type=Path, required=True, help="the folder that holds the network file and the weight file")
    parser.add_argument("--only", help="card ids, with commas between them; without it every plate of the pack whose scan is too small")
    parser.add_argument("--out", type=Path, help="where the pictures are written (default: the pack's folder of larger pictures)")
    parser.add_argument("--keep", type=Path, help="a folder for the pictures that fail, to look at them; they are not for the pack")
    parser.add_argument("--threads", type=int, default=8)
    args = parser.parse_args()

    cut = cutter()
    records = json.loads((HERE / "records.json").read_text())["plates"]
    held = json.loads((HERE / "decisions.json").read_text()).get("held") or {}
    keys = args.only.split(",") if args.only else [key for key in records if key not in held]
    missing = [key for key in keys if key not in records]
    if missing:
        sys.exit(f"no record: {', '.join(missing)}")
    wanted = {records[key]["fetched"]["rendition"]["sha256"] for key in keys}
    # The fetch table has the size of every file: only a file of the size of a wanted scan is read.
    rows = [row.split("\t") for row in (HERE / "fetched.tsv").read_text().split("\n")[1:] if row]
    sizes = {int(row[4]) for row in rows if row[5] in wanted}
    scans = {}
    for path in args.fetched.rglob("*"):
        if path.is_file() and not path.is_symlink() and path.stat().st_size in sizes:
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if digest in wanted:
                scans.setdefault(digest, path)

    import torch
    torch.set_num_threads(args.threads)
    net = None
    out = args.out or cut.LARGE
    failed = 0
    for key in keys:
        record = records[key]
        scan = scans.get(record["fetched"]["rendition"]["sha256"])
        if scan is None:
            print(f"{key} {record['bird']}: the file its picture was cut from is not in {args.fetched}", file=sys.stderr)
            failed += 1
            continue
        ex, _ = cut.cut_out(scan, record.get("cut"))
        crop = cut.bird(ex)
        have = cut.share(*crop.size)
        if not cut.small(*crop.size):
            print(f"{key} {record['bird']}: the scan has {have:.2f} of the pixels the page draws, which is enough for a larger "
                  f"picture of its own pixels; nothing to enlarge (below {cut.UPSCALE_BELOW}, or where the scan has too little "
                  f"for a larger picture of its own, only)", file=sys.stderr)
            continue
        if record.get("licence") is not None:
            print(f"{key} {record['bird']}: its scan is under a licence that asks for credit, and its credit says that the picture was "
                  f"cut from the scan and nothing in it redrawn; such a plate is not enlarged", file=sys.stderr)
            continue
        net = net or network(args.model)
        started = time.time()
        made = picture(cut, ex, enlarge(net, crop))
        data = cut.webp_bytes(made, cut.quality(made.size, crop.size))
        found, small, gain = problems(cut, ex, data)
        if found:
            print(f"{key} {record['bird']}: no enlarged picture: {'; '.join(found)}", file=sys.stderr)
            if args.keep:
                args.keep.mkdir(parents=True, exist_ok=True)
                (args.keep / f"{key}.webp").write_bytes(data)
            failed += 1
            continue
        out.mkdir(parents=True, exist_ok=True)
        (out / f"{key}.webp").write_bytes(data)
        entry = dict(cut.pinned(data, ex), upscaled={"by": UPSCALER["by"], "tag": UPSCALER["tag"], "weights": UPSCALER["weights"],
                                                     "sha256": UPSCALER["sha256"], "factor": FACTOR, "small": small})
        print(f'{json.dumps(key)}: {{"large": {json.dumps(entry)}}}', flush=True)
        print(f"{key} {record['bird']}: {crop.size[0]} by {crop.size[1]} in the scan, {entry['size'][0]} by {entry['size'][1]} "
              f"enlarged, edges {gain} times the plain enlargement's, in {time.time() - started:.0f} s", file=sys.stderr)
    if failed:
        sys.exit(f"{failed} plate(s) without an enlarged picture.")


if __name__ == "__main__":
    main()
