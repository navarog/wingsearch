#!/usr/bin/env python3
"""The tool held to what it says, on plates the test draws itself.

    python -m unittest test_plate_style -v        (in this folder, with ../requirements.txt installed)

No scan and no model is needed: the test makes a small "scan" (paper, a bird, a trunk that runs to
the page's edge, a painted scene, a frame, a caption) and its masks, and each check is shown a
fault that was planted and has to turn red on it.
"""
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import make_masks as mm  # noqa: E402
import plate_style as ps  # noqa: E402
import plate_view as pv  # noqa: E402

W, H = 620, 820
PAPER = np.array([236, 228, 205], np.float32)


def scan_pixels(scene=False, frame=False, at_edge=False, pale=False, small=False):
    """A plate: a dark bird on a brown trunk. The trunk ends in a straight cut at the bottom of the
    picture area, as a trunk does that the printer's block cut off."""
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.ones((H, W, 3), np.float32) * PAPER + rng.normal(0, 1.5, (H, W, 3))
    if scene:
        block = (xx > 110) & (xx < 510) & (yy > 380) & (yy < 700)
        img[block] = np.array([120, 160, 170]) + rng.normal(0, 4, (int(block.sum()), 3))
    # a frame drawn round the picture stays in the cut when something of the picture touches it
    trunk = (np.abs(xx - 300 - 0.08 * (yy - 400)) < 46) & (yy > 300) & (yy < (722 if frame else 700))
    img[trunk] = np.array([120, 90, 60]) + rng.normal(0, 10, (int(trunk.sum()), 3))
    cx = 80 if at_edge else 290
    rx, ry = (28, 40) if small else (105, 150)
    bird = ((xx - cx) / rx) ** 2 + ((yy - 290) / ry) ** 2 < 1
    img[bird] = np.array([70, 60, 90]) + 25 * np.sin(xx[bird] / 9)[:, None] + rng.normal(0, 6, (int(bird.sum()), 3))
    if pale:
        # a breast of the paper's own colour, open to the paper at the bird's left side
        breast = bird & (xx < cx - 15) & (np.abs(yy - 290) < 100)
        img[breast] = PAPER + rng.normal(0, 1.5, (int(breast.sum()), 3))
    if frame:
        line = ((np.abs(xx - 90) < 3) | (np.abs(xx - 530) < 3) | (np.abs(yy - 90) < 3) | (np.abs(yy - 720) < 3)) \
            & (xx > 86) & (xx < 534) & (yy > 86) & (yy < 724)
        img[line] = [150, 130, 40]
    return np.clip(img, 0, 255).astype(np.uint8), bird, trunk & ~bird


class Plate:
    """A folder with a scan, its masks and a record."""

    def __init__(self, ops, outcome="fade", grow_bird=0, shrink_masks=0, twice=False, half=False, **kind):
        self.folder = Path(tempfile.mkdtemp(prefix="plate-style-test-"))
        pixels, bird, trunk = scan_pixels(**kind)
        if twice:
            # a scan with twice the pixels: more than a card's page draws, so its larger picture is made smaller
            pixels, bird, trunk = (part.repeat(2, axis=0).repeat(2, axis=1) for part in (pixels, bird, trunk))
        if half:
            # a scan with half the pixels: hardly more of the bird than the card's picture has
            pixels, bird, trunk = (part[::2, ::2] for part in (pixels, bird, trunk))
        self.scan = self.folder / "scan.png"
        Image.fromarray(pixels).save(self.scan)
        if grow_bird:
            bird = ndimage.binary_dilation(bird, iterations=grow_bird)
        if shrink_masks:
            # as a model draws them: each mask a little inside its outline, so that where bird and
            # trunk meet a line of pixels is in neither
            self.meeting = ndimage.binary_dilation(bird, iterations=2) & ndimage.binary_dilation(trunk, iterations=2)
            bird = ndimage.binary_erosion(bird, iterations=shrink_masks)
            trunk = ndimage.binary_erosion(trunk, iterations=shrink_masks)
        masks = {}
        for name, mask in (("bird", bird), ("perch", trunk)):
            file = self.folder / f"7.{name}.png"
            Image.fromarray(mask).convert("1").save(file)
            masks[name] = {"file": file.name, "sha256": ps.sha256(file)}
        self.record = {"id": 7, "bird": "Test Bird", "scan": {"sha256": ps.sha256(self.scan), "bytes": self.scan.stat().st_size},
                       "base": {"bytes": 0, "sha256": ""}, "outcome": outcome, "masks": masks, "ops": ops,
                       "credit": "Edited for Wingsearch: edges softened"}

    def make(self):
        return ps.make(self.record, self.scan, self.folder)

    def measure(self, picture=None):
        return ps.measure(self.record, self.scan, self.folder, picture)[0]

    def close(self):
        shutil.rmtree(self.folder)


def repaint(data, change):
    """A picture file with its pixels changed by `change`, encoded as the tool encodes."""
    pixels = ps.decode(data).copy()
    change(pixels)
    return ps.webp(pixels)


FADE = [{"op": "fade", "edge": "bottom", "width": 24}]
SCENE_OFF = [{"op": "remove-background", "keep": ["bird", "perch"]}] + FADE


def paper_mixed_in(true_to_card):
    """The fault the rules forbid, planted in the tool's scaling: the site's paper tone mixed into
    every half-clear pixel, as a fade into a painted paper would do it."""
    def faulty(rgb, alpha, box, gain=None):
        out = true_to_card(rgb, alpha, box, gain).astype(np.float32)
        a = out[..., 3:4] / 255.0
        out[..., :3] = out[..., :3] * a + np.array(ps.PAPER, np.float32) * (1.0 - a)
        return np.round(out).astype(np.uint8)
    return faulty


def times_opacity(pixels):
    return pixels[..., :3].astype(np.float32) * (pixels[..., 3:4].astype(np.float32) / 255.0)


class Deterministic(unittest.TestCase):
    def test_same_record_same_bytes(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        first, _ = plate.make()
        second, _ = plate.make()
        self.assertEqual(ps.sha256(first), ps.sha256(second))
        picture = Image.open(io.BytesIO(first))
        self.assertEqual((picture.size, picture.mode), ((446, 684), "RGBA"))

    def test_another_number_another_picture(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        first, _ = plate.make()
        plate.record["ops"] = [{"op": "fade", "edge": "bottom", "width": 25}]
        self.assertNotEqual(ps.sha256(first), ps.sha256(plate.make()[0]))

    def test_no_operation_paints(self):
        """Before the encoder, every pixel that shows at all, half-clear ones too, is the scan's own
        colour at that place: colour times opacity, against Pillow's own scaling of the scan under
        the same opacity (the tool's scaling is not asked about itself)."""
        for ops in (FADE, SCENE_OFF):
            plate = Plate(ops, scene=True)
            self.addCleanup(plate.close)
            state = ps.edit(plate.record, plate.scan, plate.folder)
            made = ps.to_card(state["rgb"], state["alpha"], state["box"])
            pillow = ps.scan_under(state, ps.scan_colours(plate.scan, state), None, edited=False)
            # the two scalers differ in opacity where a hard edge rings; everywhere else the colours agree
            same = np.abs(made[..., 3].astype(np.int32) - pillow[..., 3]) <= 1
            self.assertGreater(float(same[made[..., 3] > 0].mean()), 0.97)
            half_clear = same & (made[..., 3] > 0) & (made[..., 3] < 250)
            self.assertGreater(int(half_clear.sum()), 1500)
            apart = np.abs(times_opacity(made) - times_opacity(pillow))
            self.assertLessEqual(float(apart[same].max()), 3.0)
            self.assertLessEqual(float(apart[half_clear].mean()), 0.5)
            # the planted fault, on the same plate: a paper tone in the half-clear pixels
            faulty = paper_mixed_in(ps.to_card)(state["rgb"], state["alpha"], state["box"])
            self.assertGreater(float(np.abs(times_opacity(faulty) - times_opacity(pillow))[half_clear].mean()), 5.0)

    def test_an_unknown_operation_is_refused(self):
        plate = Plate([{"op": "inpaint"}])
        self.addCleanup(plate.close)
        with self.assertRaises(SystemExit):
            plate.make()

    def test_a_changed_mask_is_refused(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        mask = plate.folder / "7.bird.png"
        pixels = np.asarray(Image.open(mask)).copy()
        pixels[5, 5] = True
        Image.fromarray(pixels).convert("1").save(mask)
        with self.assertRaises(SystemExit):
            plate.make()

    def test_a_fade_needs_the_birds_mask(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        del plate.record["masks"]["bird"]
        with self.assertRaises(SystemExit):
            plate.make()


class Edges(unittest.TestCase):
    def test_a_trunk_cut_straight_is_a_hard_line_and_the_fade_mends_it(self):
        plate = Plate([], outcome="no-change")
        self.addCleanup(plate.close)
        before = plate.measure()
        self.assertGreater(before["edges"]["hard_run"]["bottom"], ps.HARD_RUN_MAX)      # the planted fault
        self.assertFalse(before["edges"]["ok"])
        plate.record.update(outcome="fade", ops=FADE)
        after = plate.measure()
        self.assertLessEqual(after["edges"]["hard_run"]["bottom"], ps.HARD_RUN_MAX)
        self.assertGreaterEqual(after["edges"]["fade_width"]["bottom"], ps.FADE_MIN)
        self.assertTrue(after["edges"]["ok"])

    def test_a_fade_too_short_to_see_fails(self):
        plate = Plate([{"op": "fade", "edge": "bottom", "width": 6}])
        self.addCleanup(plate.close)
        self.assertFalse(plate.measure()["edges"]["ok"])

    def test_the_fade_leaves_the_bird_alone(self):
        """A bird that reaches the faded edge keeps its opacity there."""
        plate = Plate([{"op": "fade", "edge": "top", "width": 40}])
        self.addCleanup(plate.close)
        numbers = plate.measure()
        self.assertTrue(numbers["whole_bird"]["ok"], numbers["whole_bird"])
        self.assertLessEqual(numbers["whole_bird"]["lost_to_the_edit"], ps.BIRD_LOST_MAX)


class WholeBird(unittest.TestCase):
    def test_a_bird_at_the_scans_edge_fails(self):
        plate = Plate(FADE, at_edge=True)
        self.addCleanup(plate.close)
        numbers = plate.measure()
        self.assertGreater(numbers["whole_bird"]["mask_pixels_at_the_scan_edge"], 0)
        self.assertFalse(numbers["whole_bird"]["ok"])

    def test_an_edit_that_takes_some_of_the_bird_fails(self):
        plate = Plate([{"op": "remove-background", "keep": ["perch"]}], outcome="remove-background", scene=True)
        self.addCleanup(plate.close)
        numbers = plate.measure()
        self.assertGreater(numbers["whole_bird"]["lost_to_the_edit"], 0.5)
        self.assertFalse(numbers["whole_bird"]["ok"])


    def test_a_picture_that_shows_outside_the_picture_box_fails(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        data, _ = plate.make()
        self.assertTrue(plate.measure(data)["whole_bird"]["inside_the_art_box"])

        def stray(pixels):
            pixels[20:44, 20:44] = [70, 60, 90, 255]         # under the card's own frame, left of the picture box
        numbers = plate.measure(repaint(data, stray))["whole_bird"]
        self.assertFalse(numbers["inside_the_art_box"])
        self.assertEqual(numbers["lost_to_the_edit"], 0.0)   # nothing else is wrong with the bird
        self.assertFalse(numbers["ok"])

    def test_a_bird_whose_mask_was_cut_at_its_prompt_box_fails(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        self.assertIsNone(plate.measure()["whole_bird"]["mask_cut_at_its_box"])       # the mask step did not say
        plate.record["masks"]["bird"]["cut_at_box"] = {"left": 0, "top": 0, "right": 0, "bottom": 0}
        numbers = plate.measure()["whole_bird"]
        self.assertEqual(numbers["mask_cut_at_its_box"], 0.0)
        self.assertTrue(numbers["ok"])
        plate.record["masks"]["bird"]["cut_at_box"]["left"] = 3                       # a tail's tip that grazes the box
        self.assertTrue(plate.measure()["whole_bird"]["ok"])
        plate.record["masks"]["bird"]["cut_at_box"]["bottom"] = 40                    # a toe's width, in scan pixels
        numbers = plate.measure()["whole_bird"]
        self.assertGreater(numbers["mask_cut_at_its_box"], ps.BOX_CUT_MAX)
        self.assertEqual(numbers["lost_to_the_edit"], 0.0)   # no other number sees it: the mask says what the bird is
        self.assertFalse(numbers["ok"])


class FakeModel:
    """Stands in for the mask model: gives back the mask it was made with, in the window it is
    shown (`at` is that window's corner in the scan)."""

    def __init__(self, mask):
        self.mask, self.at = mask, (0, 0)

    def set_image(self, window):
        self.shape = window.shape[:2]

    def predict(self, **prompts):
        return [self.mask[self.at[1]:self.at[1] + self.shape[0], self.at[0]:self.at[0] + self.shape[1]]], [0.9], None


class MaskStep(unittest.TestCase):
    """The step that runs the model, without the model: what it does with the mask the model gives."""

    def masks(self, bird, entries):
        rgb = np.zeros(bird.shape + (3,), np.uint8)
        model = FakeModel(bird)
        true_window = mm.window

        def window(entry, width, height):
            model.at = true_window(entry, width, height)[:2]
            return true_window(entry, width, height)
        with mock.patch.object(mm, "window", window):
            return mm.masks_of(model, rgb, entries)

    def test_a_mask_that_goes_on_past_its_box_is_cut_there_and_the_step_says_so(self):
        yy, xx = np.mgrid[0:400, 0:400]
        bird = ((xx - 200) / 90) ** 2 + ((yy - 200) / 120) ** 2 < 1
        toe = (np.abs(xx - 230) < 9) & (yy >= 300) & (yy < 345)                 # hangs below the body
        whole = bird | toe
        total, _, cut = self.masks(whole, [{"box": [100, 70, 300, 330]}])
        self.assertFalse(total[331:].any())                                     # nothing is kept outside the box
        self.assertEqual(cut, {"left": 0, "top": 0, "right": 0, "bottom": 17})  # the toe's width, cut straight
        # a box that takes the toe in cuts nothing, and a bird that only comes near its box is not cut
        total, _, cut = self.masks(whole, [{"box": [100, 70, 300, 350]}])
        self.assertEqual(max(cut.values()), 0)
        self.assertEqual(int(total.sum()), int(whole.sum()))
        total, _, cut = self.masks(whole, [{"box": [110, 80, 290, 345]}])
        self.assertEqual(max(cut.values()), 0)

    def test_what_another_entry_of_the_name_keeps_is_not_cut(self):
        yy, xx = np.mgrid[0:400, 0:400]
        two = (((xx - 130) / 60) ** 2 + ((yy - 200) / 90) ** 2 < 1) | (((xx - 230) / 60) ** 2 + ((yy - 200) / 90) ** 2 < 1)
        _, _, cut = self.masks(two, [{"box": [60, 100, 180, 300]}])
        self.assertGreater(cut["right"], 90)                                    # one box: the second bird is cut off
        _, _, cut = self.masks(two, [{"box": [60, 100, 180, 300]}, {"box": [180, 100, 300, 300]}])
        self.assertEqual(max(cut.values()), 0)                                  # two boxes: each keeps the other's side


class Size(unittest.TestCase):
    def test_a_small_bird_on_a_large_trunk_fails_on_both_counts(self):
        ordinary = Plate(FADE)
        self.addCleanup(ordinary.close)
        self.assertTrue(ordinary.measure()["size"]["ok"])
        plate = Plate(FADE, small=True)
        self.addCleanup(plate.close)
        numbers = plate.measure()["size"]
        self.assertLess(numbers["bird_side"], ps.BIRD_SIDE_RANGE[0])        # the planted fault: a bird too small
        self.assertGreater(numbers["rest_to_bird"], ps.REST_MAX)            # and too much beside it
        self.assertFalse(numbers["ok"])
        # each half of the rule fails by itself
        with mock.patch.object(ps, "REST_MAX", 1000.0):
            self.assertFalse(plate.measure()["size"]["ok"])
        with mock.patch.object(ps, "BIRD_SIDE_RANGE", (0.0, 1.0)):
            self.assertFalse(plate.measure()["size"]["ok"])
        with mock.patch.object(ps, "REST_MAX", 1000.0), mock.patch.object(ps, "BIRD_SIDE_RANGE", (0.0, 1.0)):
            self.assertTrue(plate.measure()["size"]["ok"])


class Ground(unittest.TestCase):
    BOX = [60, 560, 560, 720]       # wider than the painted scene (110 to 510) and lower (it ends at 700): part of it lies over paper

    def test_a_ground_patch_is_scene_in_its_middle_nothing_at_its_rim_and_never_paper(self):
        for more in ({}, {"take": "mask"}):
            plate = Plate([dict({"op": "remove-background", "keep": ["bird", "perch"], "ground": {"box": self.BOX}}, **more)],
                          outcome="remove-background", scene=True)
            self.addCleanup(plate.close)
            state = ps.edit(plate.record, plate.scan, plate.folder)
            alpha, cut = state["alpha"], state["base"]["alpha"]
            ox, oy = state["base"]["origin"]
            yy, xx = np.mgrid[0:alpha.shape[0], 0:alpha.shape[1]].astype(np.float32)
            x0, y0, x1, y1 = self.BOX
            r = np.sqrt(((xx + ox - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2 + ((yy + oy - (y0 + y1) / 2) / ((y1 - y0) / 2)) ** 2)
            apart = ~ndimage.binary_dilation(state["masks"]["bird"] | state["masks"]["perch"], iterations=6)
            middle = apart & (cut >= 0.99) & (r < 0.3)
            self.assertGreater(int(middle.sum()), 500)
            self.assertGreater(float(alpha[middle].min()), 0.95)        # the scene shows in the patch's middle
            rim = apart & (cut >= 0.99) & (r > 0.97) & (r < 1.0)
            self.assertGreater(int(rim.sum()), 50)
            self.assertLess(float(alpha[rim].max()), 0.05)              # and fades to nothing at its rim
            self.assertLess(float(alpha[apart & (r >= 1.0)].max()), 0.001)      # under half a level of opacity
            paper = apart & (cut < 0.02) & (r < 0.9)                    # the cut is clear here, inside the patch
            self.assertGreater(int(paper.sum()), 500)
            self.assertEqual(float(alpha[paper].max()), 0.0)            # the planted fault would show the scan's paper

    def test_a_ground_patch_too_tall_or_too_wide_for_its_bird_fails(self):
        # the bird is 210 by 300 scan px
        for box, ok in (([200, 640, 400, 700], True), ([200, 600, 400, 700], False), ([150, 640, 450, 700], False)):
            plate = Plate([{"op": "remove-background", "keep": ["bird", "perch"], "ground": {"box": box}}],
                          outcome="remove-background", scene=True)
            self.addCleanup(plate.close)
            numbers = plate.measure()["ground"]
            self.assertEqual(numbers["ok"], ok, numbers)
            self.assertAlmostEqual(numbers["height_to_birds"], (box[3] - box[1]) / 300, delta=0.02)
            self.assertAlmostEqual(numbers["width_to_birds"], (box[2] - box[0]) / 210, delta=0.02)
        self.assertNotIn("ground", Plate(FADE).measure())


class PaleBird(unittest.TestCase):
    def test_a_pale_part_the_cut_loses_is_kept_when_the_mask_is_taken(self):
        plate = Plate([{"op": "remove-background", "keep": ["bird", "perch"]}], outcome="remove-background", pale=True)
        self.addCleanup(plate.close)
        lost = plate.measure()["whole_bird"]["missing_from_the_picture"]
        self.assertGreater(lost, ps.MISSING_MAX)            # the planted fault: the cutter took the breast for paper
        self.assertFalse(plate.measure()["whole_bird"]["ok"])
        def breast_opacity():
            data, state = plate.make()
            breast = ps.mask_to_card(state["bird_as_made"] & (state["base"]["alpha"] < 0.02), state["box"]) >= 0.99
            breast = ndimage.binary_erosion(breast, iterations=3)       # clear of the mask's soft edge
            self.assertGreater(breast.sum(), 300)
            return ps.decode(data)[..., 3][breast], data
        self.assertLess(int(breast_opacity()[0].max()), 8)        # nothing of it shows
        plate.record["ops"] = [{"op": "remove-background", "keep": ["bird", "perch"], "take": "mask"}]
        opacity, data = breast_opacity()
        self.assertEqual(int(opacity.min()), 255)
        self.assertTrue(plate.measure(data)["whole_bird"]["ok"])


class Colours(unittest.TestCase):
    def setUp(self):
        self.plate = Plate(FADE)
        self.addCleanup(self.plate.close)
        self.data, _ = self.plate.make()

    def test_the_tools_own_picture_passes(self):
        numbers = self.plate.measure(self.data)["colours"]
        self.assertTrue(numbers["ok"], numbers)
        self.assertGreater(numbers["pixels"], 5000)

    def test_a_bird_made_lighter_fails(self):
        def lighter(pixels):
            pixels[..., :3] = np.clip(pixels[..., :3].astype(np.int32) + 4, 0, 255)
        numbers = self.plate.measure(repaint(self.data, lighter))["colours"]
        self.assertFalse(numbers["ok"], numbers)

    def test_a_bird_of_another_hue_fails(self):
        def warmer(pixels):
            pixels[..., 0] = np.clip(pixels[..., 0].astype(np.int32) + 6, 0, 255)
            pixels[..., 2] = np.clip(pixels[..., 2].astype(np.int32) - 6, 0, 255)
        numbers = self.plate.measure(repaint(self.data, warmer))["colours"]
        self.assertFalse(numbers["ok"], numbers)

    def test_a_patch_painted_over_fails(self):
        alpha = ps.decode(self.data)[..., 3]
        ys, xs = np.nonzero(alpha == 255)
        y, x = int(np.median(ys)) - 60, int(np.median(xs))       # inside the bird

        def patch(pixels):
            pixels[y:y + 16, x:x + 16, :3] = [200, 40, 40]
        numbers = self.plate.measure(repaint(self.data, patch))["colours"]
        self.assertFalse(numbers["ok"], numbers)

    def test_a_small_bird_is_held_to_the_scan_scaled_its_own_way(self):
        # an encoder mixes colour across a rim, and a small bird is nearly all rim: its own picture
        # measures nothing, edited or not (a reference with the paper beside it read as a shift)
        for ops, outcome in ((SCENE_OFF, "remove-background"), ([], "no-change")):
            plate = Plate(ops, outcome=outcome, scene=bool(ops), small=True)
            self.addCleanup(plate.close)
            numbers = plate.measure()["colours"]
            self.assertGreater(numbers["pixels"], 64)
            self.assertEqual((numbers["bias"], numbers["block"]), ([0.0, 0.0, 0.0], 0.0), (outcome, numbers))
            self.assertEqual(numbers["loss"], numbers["encoder"])

    def test_a_levels_transform_is_the_stated_one(self):
        plate = Plate(FADE + [{"op": "levels", "white": [236, 228, 205]}])
        self.addCleanup(plate.close)
        data, state = plate.make()
        # one factor for all three channels: the mean of the target paper over the mean of this white
        self.assertIsInstance(state["gain"], float)
        self.assertAlmostEqual(state["gain"], (246 + 246 + 242) / (236 + 228 + 205), places=5)
        self.assertEqual(ps.levels_gain({"op": "levels", "white": [200, 200, 200]}), 1.10)      # held at the limit
        self.assertEqual(ps.levels_gain({"op": "levels", "white": [255, 255, 255], "target": [200, 200, 200]}), 0.90)
        self.assertTrue(plate.measure(data)["colours"]["ok"])
        self.assertTrue(plate.measure(data)["paint"]["ok"])
        # the same picture measured against a record that states no transform is a changed bird
        plate.record["ops"] = FADE
        self.assertFalse(plate.measure(data)["colours"]["ok"])


class Paint(unittest.TestCase):
    """Nothing painted: every pixel that shows, not only the bird's core."""

    def setUp(self):
        self.plate = Plate(SCENE_OFF, outcome="remove-background", scene=True)
        self.addCleanup(self.plate.close)
        self.data, _ = self.plate.make()

    def test_the_tools_own_picture_passes(self):
        numbers = self.plate.measure(self.data)["paint"]
        self.assertTrue(numbers["ok"], numbers)
        self.assertGreater(numbers["half_clear"], 1500)
        self.assertEqual(numbers["opacity_off"], 0)

    def test_a_paper_tone_mixed_into_the_half_clear_pixels_fails(self):
        with mock.patch.object(ps, "to_card", paper_mixed_in(ps.to_card)):      # the fault is in the tool itself
            data, _ = self.plate.make()
            numbers = self.plate.measure(data)
        self.assertNotEqual(ps.sha256(data), ps.sha256(self.data))
        self.assertGreater(max(numbers["paint"]["bias"]), ps.PAINT_BIAS_MAX)
        self.assertFalse(numbers["paint"]["ok"], numbers["paint"])
        self.assertTrue(numbers["colours"]["ok"])           # the bird's core does not see it: that check is not enough

    def test_a_fade_baked_into_a_paper_tone_fails(self):
        def baked(pixels):
            a = pixels[..., 3:4].astype(np.float32) / 255.0
            low = pixels[..., 3] > 0
            low[:int(np.nonzero(low.any(axis=1))[0][-1]) - 40] = False      # the faded foot of the trunk
            mixed = pixels[..., :3] * a + np.array(ps.PAPER, np.float32) * (1.0 - a)
            pixels[..., :3][low] = np.round(mixed[low]).astype(np.uint8)
            pixels[..., 3][low] = 255
        numbers = self.plate.measure(repaint(self.data, baked))["paint"]
        self.assertGreater(numbers["opacity_off_share"], ps.OPACITY_OFF_MAX)
        self.assertFalse(numbers["ok"], numbers)

    def test_a_patch_painted_on_the_perch_fails(self):
        _, state = self.plate.make()
        trunk = ndimage.binary_erosion(ps.mask_to_card(state["masks"]["perch"], state["box"]) >= 0.99, iterations=8)
        ys, xs = np.nonzero(trunk & (ps.decode(self.data)[..., 3] == 255))
        y, x = int(np.median(ys)), int(np.median(xs))

        def patch(pixels):
            pixels[y - 6:y + 6, x - 6:x + 6, :3] = [200, 40, 40]
        numbers = self.plate.measure(repaint(self.data, patch))
        self.assertGreater(numbers["paint"]["block"], ps.PAINT_BLOCK_MAX)
        self.assertFalse(numbers["paint"]["ok"], numbers["paint"])

    def test_an_unedited_plate_is_held_to_the_cutters_own_picture(self):
        plate = Plate([], outcome="no-change")
        self.addCleanup(plate.close)
        theirs = ps.cutter.cut(plate.scan)
        numbers = plate.measure(theirs)["paint"]
        self.assertTrue(numbers["ok"], numbers)
        self.assertEqual((numbers["opacity_off"], numbers["loss"], numbers["block"]), (0, 0.0, 0.0))
        self.assertEqual(ps.sha256(ps.measure(plate.record, plate.scan, plate.folder)[1]), ps.sha256(theirs))


def laid(larger, box):
    """A larger picture made small to a box of the card's picture (left, top, right, bottom), as a
    card's page lays it: its opacity on the card."""
    pixels = ps.decode(larger)
    left, top, right, bottom = box
    small = ps.scaled(pixels[..., :3], pixels[..., 3].astype(np.float32) / 255.0, (0, 0, pixels.shape[1], pixels.shape[0]), (right - left, bottom - top))
    out = np.zeros((ps.CARD_H, ps.CARD_W), np.float32)
    out[top:bottom, left:right] = small[..., 3]
    return out


def middle(opacity):
    """Where a picture's opacity has its middle, across and down."""
    ys, xs = np.mgrid[0:opacity.shape[0], 0:opacity.shape[1]]
    return float((opacity * xs).sum() / opacity.sum()), float((opacity * ys).sum() / opacity.sum())


def shown_on(card):
    ys, xs = np.nonzero(card[..., 3] > 0)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


class Larger(unittest.TestCase):
    """The larger picture of an edited plate, for a card's page: the same edit at another size."""

    def test_it_is_the_same_edit_at_the_size_the_packs_rule_gives_and_lies_where_the_cards_picture_has_the_bird(self):
        for ops, kind in ((FADE, {}), (SCENE_OFF, {"scene": True})):
            plate = Plate(ops, twice=True, **kind)
            self.addCleanup(plate.close)
            made = plate.make()
            larger, plan, state = ps.make_large(plate.record, plate.scan, plate.folder, made)
            picture = Image.open(io.BytesIO(larger))
            # the cutter's rule: fitted into its box for a page, and never larger than that part of the scan
            self.assertEqual(list(picture.size), plan["size"])
            self.assertEqual(tuple(plan["size"]), ps.cutter.page_size(*plan["scan"]))
            self.assertEqual(picture.mode, "RGBA")
            self.assertLess(plan["size"][1], plan["scan"][1])
            self.assertEqual(plan["quality"], ps.cutter.LARGE_QUALITY)          # made smaller than the scan has it
            # written as the cutter writes a larger picture of its kind, and at no other quality
            pixels = Image.fromarray(ps.to_page(state["rgb"], state["alpha"], plan["box"], plan["size"], state["gain"]), "RGBA")
            self.assertEqual(ps.sha256(larger), ps.sha256(ps.cutter.webp_bytes(pixels, ps.cutter.LARGE_QUALITY)))
            self.assertNotEqual(ps.sha256(larger), ps.sha256(ps.cutter.webp_bytes(pixels, 80)))
            self.assertGreaterEqual(plan["size"][0], ps.cutter.WORTH * plan["card"][0])
            self.assertEqual(ps.large_entry(larger, plan), {"size": plan["size"], "bytes": len(larger), "sha256": ps.sha256(larger), "scan": plan["scan"]})
            # same scan, record and masks, same bytes; and on its own or with the card's picture, the same
            self.assertEqual(ps.sha256(ps.make_large(plate.record, plate.scan, plate.folder)[0]), ps.sha256(larger))
            # it holds the part of the plate the card's picture shows: the fade begins at nothing, so
            # the card's picture begins inside the box the edit fitted, and so does this one
            card = ps.decode(made[0])
            box, part = state["box"], plan["box"]
            self.assertTrue(box[0] <= part[0] < part[2] <= box[2] and box[1] <= part[1] < part[3] <= box[3])
            self.assertLess(part[3], box[3])
            left, top, right, bottom = shown_on(card)
            self.assertEqual([right - left, bottom - top], plan["card"])
            # laid into that box of the card's picture, as a page lays it, it is the card's picture
            small = laid(larger, (left, top, right, bottom))
            theirs = card[..., 3].astype(np.float32)
            (ax, ay), (bx, by) = middle(small), middle(theirs)
            self.assertLess(max(abs(ax - bx), abs(ay - by)), 0.25, ops)
            self.assertLess(float(np.abs(small - theirs)[(small > 0) | (theirs > 0)].mean()), 2.5, ops)
            # the planted fault: the whole box the edit fitted, laid into the same box, lies lower by the rows the fade hides
            whole = ps.page_webp(ps.to_page(state["rgb"], state["alpha"], box, ps.cutter.page_size(box[2] - box[0], box[3] - box[1])), plan)
            self.assertGreater(abs(middle(laid(whole, (left, top, right, bottom)))[1] - by), 0.25, ops)

    def test_where_the_size_is_the_scans_own_nothing_is_scaled(self):
        plate = Plate(SCENE_OFF, scene=True)
        self.addCleanup(plate.close)
        larger, plan, state = ps.make_large(plate.record, plate.scan, plate.folder)
        self.assertEqual(plan["size"], plan["scan"])
        self.assertEqual(plan["quality"], ps.cutter.WHOLE_QUALITY)
        x0, y0, x1, y1 = plan["box"]
        pixels = ps.to_page(state["rgb"], state["alpha"], plan["box"], plan["size"])
        (ox, oy) = state["base"]["origin"]
        file = np.asarray(Image.open(plate.scan).convert("RGB"))[oy + y0:oy + y1, ox + x0:ox + x1]
        shows = pixels[..., 3] > 0
        self.assertGreater(int(shows.sum()), 20000)
        self.assertTrue(np.array_equal(pixels[..., :3][shows], file[shows]))            # the scan file's own pixels
        self.assertTrue(np.array_equal(pixels[..., 3], np.round(state["alpha"][y0:y1, x0:x1] * 255).astype(np.uint8)))
        self.assertTrue((pixels[..., :3][~shows] == 0).all())
        self.assertEqual(list(Image.open(io.BytesIO(larger)).size), plan["size"])
        # the scan's pixels as they are go into the file at the cutter's quality for that
        self.assertEqual(ps.sha256(larger), ps.sha256(ps.cutter.webp_bytes(Image.fromarray(pixels, "RGBA"), ps.cutter.WHOLE_QUALITY)))

    def test_a_fade_covers_the_same_part_of_the_plate_in_both_pictures(self):
        plate = Plate(FADE, twice=True)
        self.addCleanup(plate.close)
        made = plate.make()
        larger, plan, state = ps.make_large(plate.record, plate.scan, plate.folder, made)
        card, pixels = ps.decode(made[0]), ps.decode(larger)
        times = plan["size"][1] / plan["card"][1]                 # pixels of the larger picture to a pixel of the card's
        self.assertGreater(times, 2.5)
        on_card = ps.fade_width(card[..., 3], "bottom", ps.mask_to_card(state["bird"], state["box"]))
        on_page = ps.fade_width(pixels[..., 3], "bottom", ps.mask_to_page(state["bird"], plan["box"], plan["size"]))
        # 24 card px in the record: the same stretch of the trunk in both, not 24 pixels of the larger picture
        self.assertGreater(on_card, ps.FADE_MIN)
        self.assertAlmostEqual(on_page / times, on_card, delta=1.5)
        self.assertGreater(on_page, 2 * on_card)

        # where the trunk is half faded, in pixels of the scan, read from each picture
        def half_way(alpha, top, rows_of_the_scan):
            column = alpha[:, alpha.shape[1] // 2].astype(np.float32)
            below = np.flatnonzero(column >= 128)
            return top + (below[-1] + 0.5) * rows_of_the_scan / alpha.shape[0]
        left, top, right, bottom = shown_on(card)
        x0, y0, x1, y1 = plan["box"]
        from_card = half_way(card[top:bottom, left:right, 3], y0, y1 - y0)
        from_page = half_way(pixels[..., 3], y0, y1 - y0)
        self.assertLess(abs(from_card - from_page), (y1 - y0) / (bottom - top))        # within a pixel of the card

    def test_a_scan_with_hardly_more_of_the_bird_than_the_card_gets_none(self):
        plate = Plate(FADE, half=True)
        self.addCleanup(plate.close)
        larger, plan, _ = ps.make_large(plate.record, plate.scan, plate.folder)
        self.assertIsNone(larger)
        self.assertFalse(plan["worth"])
        self.assertTrue(plan["small"])                                  # an upscaler's case, and none is run on an edited plate
        self.assertLess(plan["size"][0], ps.cutter.WORTH * plan["card"][0])
        self.assertEqual(ps.measure_large(plate.record, plate.scan, plate.folder), (None, None))
        # a record that pins one all the same
        entry = {"size": plan["size"], "bytes": 1, "sha256": "0" * 64, "scan": plan["scan"]}
        faults = ps.large_faults(dict(plate.record, large=entry), plate.scan, plate.folder, plate.make(), plate.folder / "none.webp")
        self.assertEqual(len(faults), 1)
        self.assertIn("its record pins a larger picture, and the rule gives it none", faults[0])

    def test_a_plate_that_is_left_as_it_is_has_no_larger_picture_of_this_tool(self):
        plate = Plate([], outcome="no-change")
        self.addCleanup(plate.close)
        self.assertEqual(ps.make_large(plate.record, plate.scan, plate.folder), (None, None, None))


def paper_mixed_into_the_page(true_to_page):
    """The same fault as paper_mixed_in, planted in the step that scales to the page."""
    def faulty(rgb, alpha, box, size, gain=None):
        out = true_to_page(rgb, alpha, box, size, gain).astype(np.float32)
        a = out[..., 3:4] / 255.0
        out[..., :3] = out[..., :3] * a + np.array(ps.PAPER, np.float32) * (1.0 - a)
        return np.round(out).astype(np.uint8)
    return faulty


class LargerChecks(unittest.TestCase):
    """Nothing is painted at the larger size either: `colours` and `paint` on the larger picture,
    against the scan file's own pixels under the record's opacity, with a fault planted for each."""

    def setUp(self):
        self.plate = Plate(SCENE_OFF, outcome="remove-background", scene=True, twice=True)
        self.addCleanup(self.plate.close)
        self.larger, self.plan, _ = ps.make_large(self.plate.record, self.plate.scan, self.plate.folder)

    def measure(self, picture=None):
        return ps.measure_large(self.plate.record, self.plate.scan, self.plate.folder, picture)[0]

    def test_the_tools_own_larger_picture_passes(self):
        numbers = self.measure(self.larger)
        self.assertTrue(numbers["ok"], numbers)
        self.assertEqual(numbers["size"]["picture"], self.plan["size"])
        self.assertGreater(numbers["colours"]["pixels"], 50000)
        self.assertEqual((numbers["colours"]["bias"], numbers["colours"]["block"]), ([0.0, 0.0, 0.0], 0.0))
        self.assertGreater(numbers["paint"]["half_clear"], 5000)
        self.assertEqual((numbers["paint"]["opacity_off"], numbers["paint"]["bias"], numbers["paint"]["block"]), (0, [0.0, 0.0, 0.0], 0.0))
        self.assertEqual(self.measure(), numbers)                   # measured on the picture it makes itself, the same

    def test_a_paper_tone_mixed_into_a_fade_fails(self):
        with mock.patch.object(ps, "to_page", paper_mixed_into_the_page(ps.to_page)):       # the fault is in the tool itself
            data = ps.make_large(self.plate.record, self.plate.scan, self.plate.folder)[0]
            numbers = self.measure(data)
        self.assertNotEqual(ps.sha256(data), ps.sha256(self.larger))
        self.assertTrue(np.array_equal(ps.decode(data)[..., 3], ps.decode(self.larger)[..., 3]))    # the opacity is as it was
        self.assertGreater(max(numbers["paint"]["bias"]), ps.PAINT_BIAS_MAX)
        self.assertFalse(numbers["paint"]["ok"], numbers["paint"])
        self.assertFalse(numbers["ok"])
        self.assertTrue(numbers["colours"]["ok"])           # the bird's core does not see it

    def test_a_tone_mixed_in_by_the_fade_itself_fails(self):
        with mock.patch.object(ps, "edit", faulty_edit(tone_where_it_fades)):               # the fault is in an operation
            data = ps.make_large(self.plate.record, self.plate.scan, self.plate.folder)[0]
            numbers = self.measure(data)
        self.assertNotEqual(ps.sha256(data), ps.sha256(self.larger))
        self.assertFalse(numbers["paint"]["ok"], numbers["paint"])

    def test_a_bird_made_a_little_darker_fails(self):
        with mock.patch.object(ps, "edit", faulty_edit(darker_bird)):                       # the fault is in an operation
            data = ps.make_large(self.plate.record, self.plate.scan, self.plate.folder)[0]
            numbers = self.measure(data)
        self.assertLess(max(numbers["colours"]["bias"]), -4.0, numbers["colours"])          # a tenth of a dark bird
        self.assertFalse(numbers["colours"]["ok"])
        self.assertFalse(numbers["ok"])
        # and four levels, painted into the file
        pixels = ps.decode(self.larger).copy()
        pixels[..., :3] = np.clip(pixels[..., :3].astype(np.int32) + 4, 0, 255)
        self.assertFalse(self.measure(ps.page_webp(pixels, self.plan))["colours"]["ok"])

    def test_another_mask_fails(self):
        other = Plate(SCENE_OFF, outcome="remove-background", scene=True, twice=True, grow_bird=8)
        self.addCleanup(other.close)
        # the picture that mask makes has a rim of the scene round the bird; where the rim makes the part
        # the card shows another one, the picture is another size than the record's, and that alone is red
        data, plan, state = ps.make_large(other.record, other.scan, other.folder)
        numbers = self.measure(data)
        self.assertFalse(numbers["ok"])
        if plan["size"] != self.plan["size"]:
            self.assertFalse(numbers["size"]["ok"])
            self.assertEqual(numbers["size"]["rule"], self.plan["size"])
        # the same part of the plate at the record's size, with that mask's opacity
        same = ps.page_webp(ps.to_page(state["rgb"], state["alpha"], self.plan["box"], self.plan["size"]), self.plan)
        numbers = self.measure(same)
        self.assertTrue(numbers["size"]["ok"])
        self.assertGreater(numbers["paint"]["opacity_off_share"], ps.OPACITY_OFF_MAX)
        self.assertFalse(numbers["paint"]["ok"], numbers["paint"])
        self.assertFalse(numbers["ok"])

    def test_the_cutters_cut_out_alone_fails(self):
        # the plate before its edit, as the cutter makes a larger picture of it: the scene is still behind the bird
        ex, _ = ps.cutter.cut_out(self.plate.scan)
        plain = ps.cutter.to_page(ex)
        theirs = ps.cutter.webp_bytes(plain, ps.cutter.quality(plain.size, ps.cutter.bird(ex).size))
        numbers = self.measure(theirs)
        self.assertFalse(numbers["ok"], numbers)
        # the cutter's own check says so of a record that pins it beside an edit, and passes the tool's own
        record = {"edit": {"outcome": "remove-background"}, "large": ps.cutter.pinned(theirs, ex)}
        self.assertIn("the picture is the cut-out alone, which is the plate before its edit", ps.cutter.large_problems(ex, record, None)[0])
        self.assertEqual(ps.cutter.large_problems(ex, dict(record, large=ps.large_entry(self.larger, self.plan)), None), [])
        self.assertIn("is made by style/plate_style.py", ps.cutter.large_problems(ex, dict(record, large=dict(record["large"], upscaled={})), None)[0])


def faulty_edit(change):
    """A fault planted in the operations: `edit` as the tool has it, but for the colours it
    returns, which `change` alters as an operation would that does more than change opacity."""
    true_edit = ps.edit

    def edit(record, scan, folder):
        state = true_edit(record, scan, folder)
        changed = change(state["rgb"].astype(np.float32), state)
        state["rgb"] = np.clip(np.round(changed), 0, 255).astype(np.uint8)
        return state
    return edit


def tone_where_it_fades(rgb, state):
    """The fault the rules forbid: the site's paper tone mixed into what a fade fades, by as much
    as the fade took of the opacity. The opacity itself is as the record says."""
    base = state["base"]["alpha"]
    kept = np.where(base > 0, state["alpha"] / np.maximum(base, 1e-6), 1.0)[..., None]
    return rgb * kept + np.array(ps.PAPER, np.float32) * (1.0 - kept)


def darker_bird(rgb, state):
    rgb[state["bird"]] *= 0.9
    return rgb


def a_gain_no_record_states(rgb, state):
    state["gain"] = 0.9
    return rgb


class Operations(unittest.TestCase):
    """What an operation may do to a colour: nothing. `colours` and `paint` hold a picture to the
    scan file's own pixels, not to the colours the operations hand on, so a fault inside an
    operation cannot hide in what the picture is held to."""

    def test_the_colours_the_operations_hand_on_are_the_scan_files_own(self):
        ground = {"op": "remove-background", "keep": ["bird", "perch"], "take": "mask", "seam": 3, "ground": {"box": [200, 640, 400, 700]}}
        for ops, kind in ((FADE, {}), (SCENE_OFF, {"scene": True}), ([ground], {"scene": True}),
                          ([{"op": "remove-frame", "box": [96, 96, 524, 714]}] + FADE, {"frame": True}),
                          ([{"op": "recut", "threshold": 30}], {}), (FADE + [{"op": "levels", "white": [236, 228, 205]}], {}), ([], {})):
            plate = Plate(ops, **kind)
            self.addCleanup(plate.close)
            state = ps.edit(plate.record, plate.scan, plate.folder)
            (ox, oy), (h, w) = state["base"]["origin"], state["alpha"].shape
            file = np.asarray(Image.open(plate.scan).convert("RGB"))[oy:oy + h, ox:ox + w]
            self.assertTrue(np.array_equal(state["rgb"], file), ops)
            self.assertTrue(np.array_equal(ps.scan_colours(plate.scan, state), file), ops)

    def test_a_fade_that_mixes_a_tone_into_what_it_fades_fails(self):
        plate = Plate(FADE)
        self.addCleanup(plate.close)
        true, _ = plate.make()
        self.assertTrue(plate.measure(true)["paint"]["ok"])
        with mock.patch.object(ps, "edit", faulty_edit(tone_where_it_fades)):       # the fault is in the tool itself
            data, _ = plate.make()
            numbers = plate.measure(data)
        self.assertNotEqual(ps.sha256(data), ps.sha256(true))
        self.assertTrue(np.array_equal(ps.decode(data)[..., 3], ps.decode(true)[..., 3]))   # the opacity is as it was
        self.assertEqual(numbers["paint"]["opacity_off"], 0)
        self.assertGreater(max(numbers["paint"]["bias"]), ps.PAINT_BIAS_MAX)        # lighter where it fades
        self.assertGreater(numbers["paint"]["loss"], ps.PAINT_LOSS_MAX)
        self.assertFalse(numbers["paint"]["ok"], numbers["paint"])
        self.assertFalse(numbers["ok"])
        self.assertTrue(numbers["colours"]["ok"])           # the bird is not faded: its core does not see it

    def test_an_operation_that_makes_the_bird_darker_fails(self):
        for ops, kind, fault in ((SCENE_OFF[:1], {"scene": True}, darker_bird), (FADE, {}, darker_bird),
                                 (FADE, {}, a_gain_no_record_states)):
            plate = Plate(ops, **kind)
            self.addCleanup(plate.close)
            true, _ = plate.make()
            self.assertEqual(plate.measure(true)["colours"]["bias"], [0.0, 0.0, 0.0])
            with mock.patch.object(ps, "edit", faulty_edit(fault)):                 # the fault is in the tool itself
                data, _ = plate.make()
                numbers = plate.measure(data)
            self.assertNotEqual(ps.sha256(data), ps.sha256(true))
            self.assertLess(max(numbers["colours"]["bias"]), -4.0, (ops, numbers["colours"]))      # a tenth of a dark bird
            self.assertFalse(numbers["colours"]["ok"])
            self.assertFalse(numbers["ok"])

    def test_a_levels_factor_is_held_to_what_the_record_states(self):
        self.assertIsNone(ps.stated_gain({"ops": FADE}))
        for op in ({"op": "levels", "white": [236, 228, 205]}, {"op": "levels", "white": [200, 200, 200]},
                   {"op": "levels", "white": [255, 255, 255], "target": [200, 200, 200]}):
            self.assertEqual(ps.stated_gain({"ops": FADE + [op]}), ps.levels_gain(op))


class Halo(unittest.TestCase):
    OPS = SCENE_OFF

    def test_a_scene_removed_by_a_true_mask_leaves_no_rim(self):
        plate = Plate(self.OPS, outcome="remove-background", scene=True)
        self.addCleanup(plate.close)
        numbers = plate.measure()
        self.assertGreater(numbers["halo"]["rim"], 100)
        self.assertTrue(numbers["halo"]["ok"], numbers["halo"])
        self.assertTrue(numbers["ok"], numbers)

    def test_a_mask_drawn_too_wide_leaves_a_rim(self):
        plate = Plate(self.OPS, outcome="remove-background", scene=True, grow_bird=7)
        self.addCleanup(plate.close)
        numbers = plate.measure()
        self.assertGreater(numbers["halo"]["bird_share"], ps.HALO_MAX)
        self.assertFalse(numbers["halo"]["ok"])


class Seam(unittest.TestCase):
    def kept_where_bird_meets_trunk(self, op):
        plate = Plate([op], outcome="remove-background", scene=True, shrink_masks=2)
        self.addCleanup(plate.close)
        state = ps.edit(plate.record, plate.scan, plate.folder)
        ox, oy = state["base"]["origin"]
        h, w = state["alpha"].shape
        meeting = plate.meeting[oy:oy + h, ox:ox + w]
        self.assertGreater(int(meeting.sum()), 200)
        return float(state["alpha"][meeting].mean())

    def test_a_crack_opens_between_two_masks_and_the_seam_closes_it(self):
        op = {"op": "remove-background", "keep": ["bird", "perch"], "choke": 2}
        self.assertLess(self.kept_where_bird_meets_trunk(op), 0.5)
        self.assertGreater(self.kept_where_bird_meets_trunk(dict(op, seam=3)), 0.85)

    def test_the_seam_keeps_nothing_of_the_scene_beside_one_mask(self):
        plates = []
        for op in ({"op": "remove-background", "keep": ["bird", "perch"]}, {"op": "remove-background", "keep": ["bird", "perch"], "seam": 3}):
            plate = Plate([op] + FADE, outcome="remove-background", scene=True)
            self.addCleanup(plate.close)
            plates.append(plate.measure())
        self.assertTrue(plates[1]["halo"]["ok"], plates[1]["halo"])
        # a seam is narrow: it keeps the scene only in the corners where bird and trunk part
        self.assertLess(abs(plates[1]["halo"]["bird_share"] - plates[0]["halo"]["bird_share"]), 0.05)


class Frame(unittest.TestCase):
    def test_a_frame_left_in_fails_and_the_box_takes_it_out(self):
        plate = Plate([], outcome="no-change", frame=True)
        self.addCleanup(plate.close)
        before = plate.measure()
        self.assertGreaterEqual(max(before["frame"]["thin_line"].values()), ps.LINE_SHARE)
        self.assertFalse(before["frame"]["ok"])
        plate.record.update(outcome="fade", ops=[{"op": "remove-frame", "box": [96, 96, 524, 714]}] + FADE)
        after = plate.measure()
        self.assertLess(max(after["frame"]["thin_line"].values()), ps.LINE_SHARE)
        self.assertTrue(after["frame"]["ok"], after["frame"])

    def test_lettering(self):
        alpha = np.zeros((684, 446), np.uint8)
        alpha[150:400, 150:350] = 255                       # the picture
        self.assertEqual(ps.lettering(alpha), {"apart": 0, "in_a_row": 0, "in_a_corner": 0})
        caption = alpha.copy()
        for x in range(180, 320, 14):                       # a row of letters under it
            caption[412:420, x:x + 8] = 255
        self.assertGreaterEqual(ps.lettering(caption)["in_a_row"], 3)
        number = alpha.copy()
        number[140:147, 362:368] = 255                      # a plate number off its top right corner
        number[140:147, 371:377] = 255
        self.assertGreaterEqual(ps.lettering(number)["in_a_corner"], 1)
        leaf = alpha.copy()
        leaf[260:268, 362:372] = 255                        # one small thing beside the picture: no lettering
        self.assertEqual(ps.lettering(leaf), {"apart": 1, "in_a_row": 0, "in_a_corner": 0})


# The Python a test starts the tool with: -B, so that a child writes no bytecode beside the tool. A __pycache__ in
# this folder is a file of another kind to test/plate-style.test.mjs, which fails on it.
PYTHON = [sys.executable, "-B"]


def run(*arguments):
    return subprocess.run([*PYTHON, str(HERE / "plate_style.py"), *map(str, arguments)], capture_output=True, text=True)


class Check(unittest.TestCase):
    def setUp(self):
        self.plate = plate = Plate(FADE)
        self.addCleanup(plate.close)
        self.records, self.pack = plate.folder / "records", plate.folder / "pack"
        self.records.mkdir()
        self.pack.mkdir()
        self.data, _ = plate.make()
        plate.record["picture"] = {"bytes": len(self.data), "sha256": ps.sha256(self.data)}
        for mask in plate.folder.glob("7.*.png"):
            shutil.copy(mask, self.records / mask.name)
        self.write(plate.record)

    def write(self, record):
        (self.records / f"{record['id']}.json").write_text(json.dumps(record))

    def check(self, *more):
        return run("check", "--records", self.records, "--scans", self.plate.folder, "--pack", self.pack, *more)

    def test_check_remakes_the_pictures_and_holds_unchanged_plates_to_the_pack(self):
        plate, data, pack = self.plate, self.data, self.pack
        (pack / "8.webp").write_bytes(data)                 # any file: a plate that is left as it is
        same = {"id": 8, "bird": "Other Bird", "scan": plate.record["scan"], "outcome": "no-change", "ops": [],
                "base": {"bytes": len(data), "sha256": ps.sha256(data)}, "picture": {"bytes": len(data), "sha256": ps.sha256(data)}}
        self.write(same)
        ok = self.check()
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("2 records", ok.stdout)
        # a number of an operation changed, and the pinned picture left as it was
        self.write(dict(plate.record, ops=[{"op": "fade", "edge": "bottom", "width": 30}]))
        self.assertIn("not the one the record pins", self.check().stderr)
        # an edited plate whose credit does not say so
        self.write(dict(plate.record, credit=""))
        self.assertIn("says so in its credit", self.check().stderr)
        self.write(plate.record)
        # a plate "left as it is" whose picture is not the pack's
        (pack / "8.webp").write_bytes(data + b"0")
        self.assertIn("the pack's picture is not the one the record pins", self.check().stderr)
        (pack / "8.webp").write_bytes(data)
        self.write(dict(same, ops=FADE))
        self.assertIn("has operations", self.check().stderr)
        # a record in which nothing is decided yet
        self.write(dict(same, outcome=""))
        self.assertIn("nothing is not an outcome", self.check().stderr)

    def test_the_credits_words_follow_from_the_operations(self):
        said = "Edited for Wingsearch: "
        scene = {"op": "remove-background", "keep": ["bird"]}
        self.assertEqual(ps.credit_words(FADE), said + "edges softened")
        self.assertEqual(ps.credit_words([scene]), said + "background removed")
        self.assertEqual(ps.credit_words([dict(scene, ground={"box": [0, 0, 9, 9]})]), said + "background removed, edges softened")
        self.assertEqual(ps.credit_words([{"op": "levels", "white": [236, 228, 205]}] + FADE + [scene, {"op": "remove-frame", "box": [1, 1, 9, 9]},
                                          {"op": "recut", "threshold": 30}]),
                         said + "recut, frame removed, background removed, edges softened, levels matched")
        self.assertEqual(ps.credit_words([]), "")
        # the planted fault: a faded plate whose credit says another thing was done
        self.write(dict(self.plate.record, credit=said + "recut"))
        wrong = self.check()
        self.assertNotEqual(wrong.returncode, 0)
        self.assertIn('its credit says "recut", and its operations are "edges softened"', wrong.stderr)
        self.write(dict(self.plate.record, credit=said + "edges softened, levels matched"))
        self.assertIn("its credit says", self.check().stderr)
        # apply --write puts the words in
        self.write(dict(self.plate.record, credit=said + "recut"))
        made = run("apply", "--record", self.records / "7.json", "--scan", self.plate.scan, "--out", self.plate.folder / "made", "--write")
        self.assertEqual(made.returncode, 0, made.stderr)
        self.assertEqual(json.loads((self.records / "7.json").read_text())["credit"], said + "edges softened")
        self.assertEqual(self.check().returncode, 0)

    def test_a_red_check_is_named_and_fails_when_green_is_asked_for(self):
        # checks stored red: named, and passed (a record may be kept to show a fault)
        self.write(dict(self.plate.record, checks={"edges": {"ok": False}, "ok": False}))
        stored = self.check()
        self.assertEqual(stored.returncode, 0, stored.stderr)
        self.assertIn("1 record(s) with a red check as stored: 7 Test Bird (edges)", stored.stdout)
        # --green measures again: the stored numbers were not this picture's
        again = self.check("--green")
        self.assertEqual(again.returncode, 0, again.stderr)
        self.assertNotIn("red check", again.stdout)
        # a fade too short to see: the bytes are the record's, and a check is red
        self.plate.record["ops"] = [{"op": "fade", "edge": "bottom", "width": 6}]
        data, _ = self.plate.make()
        self.write(dict(self.plate.record, picture={"bytes": len(data), "sha256": ps.sha256(data)}))
        self.assertEqual(self.check().returncode, 0)
        red = self.check("--green")
        self.assertNotEqual(red.returncode, 0)
        self.assertIn("7 Test Bird (edges)", red.stdout)
        self.assertIn("1 record(s) with a red check", red.stderr)


    def test_a_models_mask_needs_its_box_cut_number_and_a_mask_made_by_hand_is_named(self):
        # the test's masks are made by hand: the record names no model, and check says so
        by_hand = self.check()
        self.assertEqual(by_hand.returncode, 0, by_hand.stderr)
        self.assertIn("1 record(s) whose bird's mask was made by hand, so no box-cut number holds it: 7 Test Bird", by_hand.stdout)
        # a record that names a mask model: the bird's mask must say where its box cut it
        model = {"name": "HQ-SAM ViT-B", "weights": "0" * 64}
        self.write(dict(self.plate.record, maskModel=model))
        refused = self.check()
        self.assertNotEqual(refused.returncode, 0)
        self.assertIn("7 Test Bird: its bird's mask names a model and has no box-cut number", refused.stderr)
        masks = dict(self.plate.record["masks"])
        masks["bird"] = dict(masks["bird"], cut_at_box={"left": 0, "top": 0, "right": 0, "bottom": 0})
        said = self.check_with(masks=masks, maskModel=model)
        self.assertEqual(said.returncode, 0, said.stderr)
        self.assertNotIn("made by hand", said.stdout)

    def test_a_held_record_is_named(self):
        self.assertNotIn("held", self.check().stdout)
        held = self.check_with(held={"by": "verifier", "why": "sent back twice: a claw outside the mask"})
        self.assertEqual(held.returncode, 0, held.stderr)
        self.assertIn("1 record(s) held, not to be used: 7 Test Bird (by verifier: sent back twice: a claw outside the mask)", held.stdout)

    def check_with(self, **fields):
        self.write(dict(self.plate.record, **fields))
        return self.check()


class Record(unittest.TestCase):
    """The first step: a record is begun from the pack's own, and can be measured before anything is decided."""

    def test_a_record_is_begun_from_the_packs_and_measured_before_anything_is_decided(self):
        plate = Plate([], outcome="no-change")
        self.addCleanup(plate.close)
        records, pack = plate.folder / "records", plate.folder / "pack"
        pack.mkdir()
        theirs = ps.cutter.cut(plate.scan, {"threshold": 38})
        (pack / "7.webp").write_bytes(theirs)
        pin = {"bytes": len(theirs), "sha256": ps.sha256(theirs)}
        (plate.folder / "records.json").write_text(json.dumps({"plates": {"7": {
            "bird": "Test Bird", "fetched": {"rendition": {"sha256": ps.sha256(plate.scan)}}, "picture": pin, "cut": {"threshold": 38}}}}))
        new = ("new", "--id", 7, "--pack-records", plate.folder / "records.json", "--scan", plate.scan, "--pack", pack, "--out", records)
        begun = run(*new)
        self.assertEqual(begun.returncode, 0, begun.stderr)
        record = json.loads((records / "7.json").read_text())
        self.assertEqual(record, {"id": 7, "bird": "Test Bird", "scan": {"sha256": ps.sha256(plate.scan), "bytes": plate.scan.stat().st_size},
                                  "base": pin, "outcome": "", "why": "", "cut": {"threshold": 38}, "ops": [], "picture": pin, "prompts": {}})
        self.assertIn("is there already", run(*new).stderr)             # it does not write over a record
        # measured as it is, with nothing decided: numbers, and no fall
        measured = run("measure", "--record", records / "7.json", "--scan", plate.scan, "--picture", pack / "7.webp")
        self.assertIn(measured.returncode, (0, 1), measured.stderr)
        numbers = json.loads(measured.stdout)
        self.assertFalse(numbers["edges"]["ok"])                        # the trunk's straight cut
        self.assertTrue(numbers["paint"]["ok"])
        applied = run("apply", "--record", records / "7.json", "--scan", plate.scan, "--out", plate.folder / "made", "--write")
        self.assertEqual(applied.returncode, 0, applied.stderr)
        self.assertIn("nothing decided, nothing to make", applied.stdout)
        # a record written by hand may lack "outcome", "why", "ops" and "prompts" altogether: still no fall
        bare = {key: value for key, value in record.items() if key not in ("outcome", "why", "ops", "prompts")}
        (records / "7.json").write_text(json.dumps(bare))
        measured = run("measure", "--record", records / "7.json", "--scan", plate.scan, "--picture", pack / "7.webp")
        self.assertIn(measured.returncode, (0, 1), measured.stderr)
        self.assertFalse(json.loads(measured.stdout)["edges"]["ok"])
        applied = run("apply", "--record", records / "7.json", "--scan", plate.scan, "--out", plate.folder / "made", "--write")
        self.assertEqual(applied.returncode, 0, applied.stderr)
        self.assertIn("nothing decided, nothing to make", applied.stdout)
        # a scan or a picture that is not the pack's is refused
        other = plate.folder / "other.png"
        Image.new("RGB", (40, 40), "white").save(other)
        self.assertIn("not the scan the pack's record names", run(*new[:6], other, *new[7:-1], plate.folder / "elsewhere").stderr)
        (pack / "7.webp").write_bytes(theirs + b"0")
        self.assertIn("not the picture the pack's record pins", run(*new[:-1], plate.folder / "elsewhere").stderr)


class Pack(unittest.TestCase):
    """An edit is pinned into the pack's record, and the pack is held to it."""

    def setUp(self):
        self.plate = plate = Plate(FADE)
        self.addCleanup(plate.close)
        folder = plate.folder
        self.work, self.pack, self.masks, self.records = folder / "work", folder / "pack", folder / "masks", folder / "records.json"
        self.pack.mkdir()
        theirs = ps.cutter.cut(plate.scan, {"threshold": 38})
        (self.pack / "7.webp").write_bytes(theirs)
        (self.pack / "8.webp").write_bytes(theirs)
        self.cut = {"bytes": len(theirs), "sha256": ps.sha256(theirs)}
        ours = {"bird": "Test Bird", "fetched": {"rendition": {"sha256": ps.sha256(plate.scan)}}, "picture": self.cut, "cut": {"threshold": 38}}
        other = dict(ours, bird="Öther Bird")
        # the pack's record, as the pack writes it: one plate a line
        self.records.write_text('{\n"about": "a pack of two",\n"plates": {\n "7": ' + json.dumps(ours, ensure_ascii=False) + ',\n "8": '
                                + json.dumps(other, ensure_ascii=False) + '\n}\n}\n')
        self.where = ("--pack-records", self.records, "--pack", self.pack, "--masks", self.masks)
        begun = run("new", "--id", 7, "--scan", plate.scan, "--out", self.work, *self.where)
        self.assertEqual(begun.returncode, 0, begun.stderr)
        for mask in folder.glob("7.*.png"):
            shutil.copy(mask, self.work / mask.name)
        self.record = dict(json.loads((self.work / "7.json").read_text()), outcome="fade", why="the trunk ends in a straight cut",
                           ops=FADE, masks=plate.record["masks"])
        self.write(self.record)
        self.made = folder / "made"

    def write(self, record):
        (self.work / "7.json").write_text(json.dumps(record))

    def apply(self):
        applied = run("apply", "--record", self.work / "7.json", "--scan", self.plate.scan, "--out", self.made, "--write")
        self.assertEqual(applied.returncode, 0, applied.stderr)
        return json.loads((self.work / "7.json").read_text())

    def pin(self):
        return run("pin", "--record", self.work / "7.json", "--scan", self.plate.scan, "--picture", self.made / "7.webp", *self.where)

    def check(self, *more):
        return run("check", "--scans", self.plate.folder, *self.where, *more)

    def plates(self):
        return json.loads(self.records.read_text())["plates"]

    def change(self, alter):
        """The pack's record with plate 7's edit changed."""
        whole = json.loads(self.records.read_text())
        alter(whole["plates"]["7"]["edit"])
        self.records.write_text(json.dumps(whole))

    def test_an_edit_is_pinned_and_the_pack_is_held_to_it(self):
        before = self.records.read_text().split("\n")
        self.assertIn("0 edited plates", self.check().stdout)
        record = self.apply()
        pinned = self.pin()
        self.assertEqual(pinned.returncode, 0, pinned.stderr)
        after = self.records.read_text().split("\n")
        # one line of the pack's record is written again, the plate's, and every other byte is as it was
        self.assertEqual([i for i, (a, b) in enumerate(zip(before, after)) if a != b], [3])
        self.assertEqual(len(before), len(after))
        edit = self.plates()["7"]["edit"]
        self.assertEqual(sorted(edit), ["credit", "masks", "ops", "outcome", "picture", "why"])
        self.assertEqual(edit["credit"], "Edited for Wingsearch: edges softened")
        self.assertEqual(self.plates()["7"]["picture"], self.cut)           # the cutter's cut stays the record's picture
        data = (self.made / "7.webp").read_bytes()
        self.assertEqual(edit["picture"], {"bytes": len(data), "sha256": ps.sha256(data)})
        self.assertEqual((self.pack / "7.webp").read_bytes(), data)
        self.assertEqual(sorted(path.name for path in self.masks.glob("*")), ["7.bird.png", "7.perch.png"])
        ok = self.check("--green")
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("1 edited plates: every picture is made again byte for byte", ok.stdout)
        # a plate that is edited is not begun again
        self.assertIn("is edited already", run("new", "--id", 7, "--scan", self.plate.scan, "--out", self.plate.folder / "again", *self.where).stderr)

        # the planted faults, one at a time
        good = self.records.read_text()
        (self.pack / "7.webp").write_bytes(data + b"0")                    # the pack's file is another picture
        self.assertIn("7 Test Bird: the pack's picture is not the edited picture the record pins", self.check().stderr)
        (self.pack / "7.webp").write_bytes((self.pack / "8.webp").read_bytes())     # the cutter's own picture, where the record has an edit
        self.assertIn("the pack's picture is not the edited picture the record pins", self.check().stderr)
        (self.pack / "7.webp").write_bytes(data)
        mask = np.asarray(Image.open(self.masks / "7.bird.png").convert("L")) > 127
        other = mask.copy()
        other[0, 0] = True
        Image.fromarray(other).convert("1").save(self.masks / "7.bird.png")         # a mask with one pixel more
        self.assertIn("7 Test Bird: not the mask the record pins: 7.bird.png", self.check().stderr)
        (self.masks / "7.bird.png").unlink()                                 # a mask that is gone
        self.assertIn("not the mask the record pins: 7.bird.png", self.check().stderr)
        shutil.copy(self.work / "7.bird.png", self.masks / "7.bird.png")
        self.assertEqual(self.check().returncode, 0)
        self.change(lambda edit: edit["ops"][0].update(width=30))            # an operation's number, and the picture left as it was
        self.assertIn("7 Test Bird: the picture made now is not the one the record pins", self.check().stderr)
        self.records.write_text(good)
        self.change(lambda edit: edit.update(credit="Edited for Wingsearch: background removed"))
        self.assertIn('its credit says "background removed", and its operations are "edges softened"', self.check().stderr)
        self.records.write_text(good)
        self.change(lambda edit: edit.update(held={"by": "verifier", "why": "sent back twice"}))
        self.assertIn("an edit that is held is not in the pack's record", self.check().stderr)
        self.records.write_text(good)
        self.change(lambda edit: edit.update(outcome="no-change"))
        self.assertIn('no-change makes no picture, so the pack\'s record has no "edit" for it', self.check().stderr)
        self.records.write_text(good)
        (self.masks / "9.bird.png").write_bytes(b"left over")
        self.assertIn("9.bird.png: a file in masks/ that no record names", self.check().stderr)
        (self.masks / "9.bird.png").unlink()
        self.assertEqual(self.check().returncode, 0)
        self.assertEqual(record["picture"], edit["picture"])

        # One line of the pack's held list takes a plate's picture out of the pack; its record keeps
        # the edit, and the picture is still made again from it.
        decisions = self.records.with_name("decisions.json")
        decisions.write_text(json.dumps({"held": {"about": "the plates that are held back", "7": {"why": "for this test"}}}))
        self.assertIn("7 Test Bird: the plate is held back, and the pack has a picture of it", self.check().stderr)
        (self.pack / "7.webp").unlink()
        away = self.check()
        self.assertEqual(away.returncode, 0, away.stderr)
        self.assertIn("is the pack's file (1 held back, with no file there)", away.stdout)
        self.change(lambda edit: edit["ops"][0].update(width=30))
        self.assertIn("7 Test Bird: the picture made now is not the one the record pins", self.check().stderr)
        self.records.write_text(good)
        decisions.unlink()
        self.assertIn("the pack's picture is not the edited picture the record pins", self.check().stderr)

    def large(self, *more):
        return run("large", "--id", 7, "--scan", self.plate.scan, *self.where, *more)

    def test_the_larger_picture_of_an_edit_is_pinned_and_the_pack_is_held_to_it(self):
        self.apply()
        self.assertEqual(self.pin().returncode, 0)
        before = self.records.read_text()
        file = self.pack / "large" / "7.webp"
        # made, to be looked at: nothing of the pack changes
        looked = self.large("--out", self.plate.folder / "larger")
        self.assertEqual(looked.returncode, 0, looked.stderr)
        self.assertIn('"large": {"size": [', looked.stdout)
        self.assertIn("checks pass", looked.stdout)
        data = (self.plate.folder / "larger" / "7.webp").read_bytes()
        self.assertEqual((self.records.read_text(), file.exists()), (before, False))
        # pinned: the file, and one line of the pack's record
        pinned = self.large("--pin")
        self.assertEqual(pinned.returncode, 0, pinned.stderr)
        after = self.records.read_text()
        self.assertEqual([i for i, (a, b) in enumerate(zip(before.split("\n"), after.split("\n"))) if a != b], [3])
        plate = self.plates()["7"]
        self.assertEqual(list(plate)[-2:], ["edit", "large"])           # at the plate's level, as every other plate's
        entry = plate["large"]
        self.assertEqual(sorted(entry), ["bytes", "scan", "sha256", "size"])
        self.assertEqual((entry["bytes"], entry["sha256"]), (len(data), ps.sha256(data)))
        self.assertEqual(tuple(entry["size"]), ps.cutter.page_size(*entry["scan"]))
        self.assertEqual(file.read_bytes(), data)
        self.assertEqual(plate["edit"], json.loads(before)["plates"]["7"]["edit"])
        ok = self.check("--green")
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("1 of them have a larger picture for a card's page: each is made again byte for byte", ok.stdout)
        self.assertIn("its colours and its opacity are the scan file's own at that size", ok.stdout)
        # a plate that was not edited has the cutter's larger picture, not this tool's
        self.assertIn("was not edited after the cut", run("large", "--id", 8, "--scan", self.plate.scan, *self.where).stderr)

        # the planted faults, one at a time
        good = self.records.read_text()

        def change(alter):
            whole = json.loads(good)
            alter(whole["plates"]["7"])
            self.records.write_text(json.dumps(whole))

        file.write_bytes(data + b"0")                                       # the pack's file is another picture
        self.assertIn("7 Test Bird: the pack's larger picture is not the one the record pins", self.check().stderr)
        file.unlink()                                                       # the file is gone
        self.assertIn("the pack's larger picture is not the one the record pins", self.check().stderr)
        # the cutter's cut-out alone, the plate before its edit, with its own pins in the record
        ex, _ = ps.cutter.cut_out(self.plate.scan, {"threshold": 38})
        plain = ps.cutter.to_page(ex)
        theirs = ps.cutter.webp_bytes(plain, ps.cutter.quality(plain.size, ps.cutter.bird(ex).size))
        self.assertNotEqual(theirs, data)
        file.write_bytes(theirs)
        change(lambda plate: plate.update(large=ps.cutter.pinned(theirs, ex)))
        refused = self.check()
        self.assertNotEqual(refused.returncode, 0)
        # it holds the whole box of the cut where the edit's holds the part the card shows, so it is another
        # size for other pixels of the scan; were it the same, it would be other bytes
        self.assertTrue("7 Test Bird: its \"large\" is [" in refused.stderr
                        or "7 Test Bird: the larger picture made now is not the one the record pins" in refused.stderr, refused.stderr)
        # the edit's own size and pixels of the scan, with the cut-out's bytes
        change(lambda plate: plate.update(large=dict(entry, bytes=len(theirs), sha256=ps.sha256(theirs))))
        refused = self.check()
        self.assertNotEqual(refused.returncode, 0)
        self.assertIn("7 Test Bird: the larger picture made now is not the one the record pins", refused.stderr)
        self.assertIn("the cutter's cut-out alone is the plate before its edit", refused.stderr)
        file.write_bytes(data)
        change(lambda plate: plate["large"].update(size=[entry["size"][0] - 1, entry["size"][1]]))      # a size the rule does not give
        self.assertIn(f"its \"large\" is [{entry['size'][0] - 1}, {entry['size'][1]}]", self.check().stderr)
        change(lambda plate: plate["large"].update(upscaled={"by": "an upscaler"}))
        self.assertIn("its \"large\" names an upscaler", self.check().stderr)
        change(lambda plate: plate.pop("large"))                            # a file that no record pins
        self.assertIn("7 Test Bird: large/7.webp is in the pack, and the plate's record has no \"large\" that pins it", self.check().stderr)
        change(lambda plate: plate["edit"]["ops"][0].update(width=30))      # an operation's number, and both pictures left as they were
        both = self.check().stderr
        self.assertIn("7 Test Bird: the picture made now is not the one the record pins", both)
        self.assertIn("7 Test Bird: the larger picture made now is not the one the record pins", both)
        self.records.write_text(good)
        self.assertEqual(self.check().returncode, 0)
        # another file given as the scan
        other = self.plate.folder / "other.png"
        Image.new("RGB", (40, 40), "white").save(other)
        refused = run("large", "--id", 7, "--scan", other, "--pin", *self.where)
        self.assertIn("the scan is not the file the pack's record names", refused.stderr)
        self.assertEqual(self.records.read_text(), good)

        # held back: the record keeps the larger picture's pins, and the pack has no file
        decisions = self.records.with_name("decisions.json")
        decisions.write_text(json.dumps({"held": {"about": "the plates that are held back", "7": {"why": "for this test"}}}))
        (self.pack / "7.webp").unlink()
        self.assertIn("7 Test Bird: the plate is held back, and the pack has a larger picture of it", self.check().stderr)
        file.unlink()
        self.assertEqual(self.check().returncode, 0)
        decisions.unlink()
        (self.pack / "7.webp").write_bytes((self.made / "7.webp").read_bytes())
        file.write_bytes(data)

        # taken out again: the file and the entry, and nothing else of the record
        away = self.large("--take-out")
        self.assertEqual(away.returncode, 0, away.stderr)
        self.assertEqual((self.records.read_text(), file.exists()), (before, False))
        ok = self.check()
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("0 of them have a larger picture", ok.stdout)
        self.assertIn("it has no larger picture", self.large("--take-out").stdout)

    def test_an_edit_that_is_pinned_takes_the_larger_picture_of_the_plate_before_it_away(self):
        # the plate had the cutter's larger picture while it was not edited
        ex, _ = ps.cutter.cut_out(self.plate.scan, {"threshold": 38})
        plain = ps.cutter.to_page(ex)
        theirs = ps.cutter.webp_bytes(plain, ps.cutter.quality(plain.size, ps.cutter.bird(ex).size))
        (self.pack / "large").mkdir()
        (self.pack / "large" / "7.webp").write_bytes(theirs)
        whole = json.loads(self.records.read_text())
        whole["plates"]["7"]["large"] = ps.cutter.pinned(theirs, ex)
        text = self.records.read_text().split("\n")
        text[3] = ' "7": ' + json.dumps(whole["plates"]["7"], ensure_ascii=False) + ","
        self.records.write_text("\n".join(text))
        self.apply()
        pinned = self.pin()
        self.assertEqual(pinned.returncode, 0, pinned.stderr)
        self.assertIn("Its larger picture was the plate before this edit and is taken out of the pack", pinned.stdout)
        self.assertNotIn("large", self.plates()["7"])
        self.assertFalse((self.pack / "large" / "7.webp").exists())
        self.assertEqual(self.check().returncode, 0)

    def test_the_import_writes_the_same_words_as_the_tool(self):
        """The pack's import writes what a credit adds from the operations, by a table of its own:
        the import reads no file of this folder. The two tables say the same for every set of
        operations the import takes."""
        import importlib.util
        import itertools
        spec = importlib.util.spec_from_file_location("import_plates", ps.PLATES / "import-plates.py")
        theirs = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(theirs)
        self.assertEqual(theirs.EDITED, ps.CREDIT)
        self.assertEqual(set(theirs.EDIT_OPS), set(ps.OPS) - {"levels"})
        self.assertEqual(set(theirs.EDIT_OUTCOMES), set(ps.EDITED))
        kinds = [{"op": "recut"}, {"op": "remove-frame"}, {"op": "remove-background"}, {"op": "fade"},
                 {"op": "remove-background", "ground": {"box": [0, 0, 1, 1]}}]
        tried = 0
        for count in range(1, len(kinds) + 1):
            for ops in itertools.combinations(kinds, count):
                self.assertEqual(theirs.EDITED + ", ".join(theirs.edited_words(list(ops))), ps.credit_words(list(ops)), ops)
                tried += 1
        self.assertEqual(tried, 31)

    def refused(self, words, begin=None, **fields):
        self.write(begin or self.record)
        record = self.apply()
        self.write(dict(record, **fields))
        before = self.records.read_text()
        answer = self.pin()
        self.assertNotEqual(answer.returncode, 0)
        self.assertIn(words, answer.stderr)
        self.assertIn("nothing", answer.stderr)
        self.assertEqual(self.records.read_text(), before)
        self.assertFalse(self.masks.exists())
        self.assertEqual(ps.sha256(self.pack / "7.webp"), self.cut["sha256"])

    def test_what_is_not_pinned(self):
        self.refused("a plate that is left as it is has no \"edit\"", outcome="no-change")
        self.refused("a plate that is left as it is has no \"edit\"", outcome="hold", ops=[])
        self.refused("the record is held (by verifier): sent back twice", held={"by": "verifier", "why": "sent back twice"})
        self.refused("the record's base is not the picture the pack's record pins", base={"bytes": 1, "sha256": "0" * 64})
        self.refused("the record's cut settings are not the pack's", cut={"threshold": 30})
        self.refused("a levels operation changes colours", ops=FADE + [{"op": "levels", "white": [236, 228, 205]}])
        self.refused("the credit is not the words the operations make", credit="Edited for Wingsearch: recut")
        self.refused("the bird's mask names a model and has no box-cut number", maskModel={"name": "HQ-SAM ViT-B", "weights": "0" * 64})
        # a number changed after the picture was made and looked at
        self.refused("the picture is not what the record makes now", ops=[{"op": "fade", "edge": "bottom", "width": 30}])
        # a fade too short to see: the picture is the record's, and a check is red
        self.refused("7 Test Bird: red: edges", begin=dict(self.record, ops=[{"op": "fade", "edge": "bottom", "width": 6}]))
        # another file given as the scan
        other = self.plate.folder / "other.png"
        Image.new("RGB", (40, 40), "white").save(other)
        self.write(self.record)
        self.apply()
        wrong = run("pin", "--record", self.work / "7.json", "--scan", other, "--picture", self.made / "7.webp", *self.where)
        self.assertIn("the scan is not the file the pack's record names", wrong.stderr)


class CloserLook(unittest.TestCase):
    """The verifier's enlarged pairs: where they are, and that the scan and the result of a pair are the same piece of the plate."""

    def setUp(self):
        self.plate = plate = Plate(SCENE_OFF, outcome="remove-background", scene=True, shrink_masks=2)
        self.addCleanup(plate.close)
        # the bird's mask as a prompt box cuts it: nothing of it left of x = 200
        self.box = [200, 100, 420, 460]
        file = plate.folder / "7.bird.png"
        bird = np.asarray(Image.open(file).convert("L")) > 127
        bird[:, :200] = False
        Image.fromarray(bird).convert("1").save(file)
        plate.record["masks"]["bird"]["sha256"] = ps.sha256(file)
        plate.record["prompts"] = {"bird": [{"box": self.box}]}
        self.bird = bird
        self.perch = np.asarray(Image.open(plate.folder / "7.perch.png").convert("L")) > 127

    def test_the_places_are_the_outermost_points_the_box_cuts_and_the_seams(self):
        bird, perch = self.bird, self.perch
        side = 60
        places = pv.places_of(self.plate.record, {"bird": bird, "perch": perch}, bird | perch, side)
        said = [what for place in places for what in place["what"]]
        # outermost: the trunk's foot, the bird's crown
        ys, xs = np.nonzero(bird | perch)
        bottom = [place for place in places if "what is kept, furthest bottom" in place["what"]]
        self.assertEqual(bottom[0]["at"][1], int(ys.max()))
        top = [place for place in places if "the bird's mask, furthest top" in place["what"]]
        self.assertEqual(top[0]["at"][1], int(np.nonzero(bird)[0].min()))
        for direction in ("left", "upper left", "top", "upper right", "right", "lower right", "bottom", "lower left"):
            for shape in ("what is kept", "the bird's mask", "the perch's mask"):
                self.assertIn(f"{shape}, furthest {direction}", said)
        # the box: the mask lies along the box's left side, and nowhere along its other sides
        run_ = int(bird[:, 200].sum())
        self.assertGreater(run_, 100)
        along = [place for place in places if "box" in place["kinds"]]
        self.assertTrue(along)
        for place in along:
            self.assertEqual(place["at"][0], 200)
            self.assertTrue(bird[place["at"][1], 200])
        self.assertIn(f"bird: its outline runs along the left side of a prompt box for {run_} px of the scan", said)
        self.assertFalse([what for what in said if "prompt box" in what and "left side" not in what])
        # every pixel of the cut lies in some place's window
        covered = np.zeros(bird.shape[0], bool)
        for place in along:
            covered[max(0, place["at"][1] - side // 2):place["at"][1] + side // 2] = True
        self.assertTrue(covered[bird[:, 200]].all())
        # the seam: where the bird sits on the trunk, and every pixel of it in some place's window
        seam = [place for place in places if "seam" in place["kinds"]]
        self.assertTrue(seam)
        self.assertIn("the seam between bird and perch", said)
        zone = ndimage.binary_dilation(bird, iterations=pv.SEAM_NEAR) & ndimage.binary_dilation(perch, iterations=pv.SEAM_NEAR)
        self.assertTrue(zone.any())
        for y, x in zip(*np.nonzero(zone)):
            self.assertTrue(any(abs(x - place["at"][0]) <= side // 2 and abs(y - place["at"][1]) <= side // 2 for place in places), (x, y))
        # a mask that keeps clear of its box, and no second mask: outermost points only
        whole = np.asarray(Image.fromarray(scan_pixels()[1]))
        alone = pv.places_of({"prompts": {"bird": [{"box": [150, 100, 440, 480]}]}}, {"bird": whole}, whole, side)
        self.assertEqual({kind for place in alone for kind in place["kinds"]}, {"outermost"})

    def test_a_pair_shows_the_same_piece_of_the_plate(self):
        plate = self.plate
        data, _ = plate.make()
        look = pv.Closer(plate.record, plate.folder, plate.scan, pv.rgba(data))
        self.assertGreaterEqual(look.side, pv.SIDE_LEAST)
        for wanted in ("the bird's mask, furthest top", "the bird's mask, furthest right", "what is kept, furthest bottom"):
            place = [place for place in look.places if wanted in place["what"]][0]
            (plain, lined, on_paper, dark), enlarged = look.tiles(place)
            self.assertEqual({tile.size for tile in (plain, lined, on_paper, dark)}, {(pv.TILE, pv.TILE)})
            self.assertGreater(enlarged, 1)
            # what is dark in the scan (the bird, the trunk) is what is dark in the result, at the same place
            in_scan = np.asarray(plain.convert("L")) < 120
            in_result = np.asarray(on_paper.convert("L")) < 120
            if wanted.startswith("what is kept"):
                continue                                         # the trunk's foot fades: the result has less of it than the scan
            both, either = (in_scan & in_result).sum(), (in_scan | in_result).sum()
            self.assertGreater(both / either, 0.85, wanted)
            # the fourth tile is the third on another ground: the same where the picture is solid, dark where it is clear
            paper, on_dark = np.asarray(on_paper).astype(int), np.asarray(dark).astype(int)
            clear = (np.abs(paper - np.array(pv.CARD_PAPER)).sum(axis=2) < 6) & ~ndimage.binary_dilation(in_scan, iterations=12)
            self.assertGreater(clear.sum(), 500)
            self.assertLess(np.abs(on_dark[clear] - np.array(pv.DARK)).sum(axis=1).mean(), 6)
            solid = ndimage.binary_erosion(in_scan & in_result, iterations=12)
            self.assertGreater(solid.sum(), 500)
            self.assertLess(np.abs(on_dark[solid] - paper[solid]).sum(axis=1).mean(), 6)
        # the box's line is drawn on the second tile of a place on the cut
        place = [place for place in look.places if "box" in place["kinds"]][0]
        lined = np.asarray(look.tiles(place)[0][1])
        self.assertTrue((lined == np.array(pv.BOX_LINE)).all(axis=2).any())

    def test_verify_writes_the_pages_and_the_map(self):
        plate = self.plate
        data, _ = plate.make()
        (plate.folder / "after.webp").write_bytes(data)
        (plate.folder / "7.json").write_text(json.dumps(plate.record))
        before = ps.cutter.cut(plate.scan, {})
        (plate.folder / "before.webp").write_bytes(before)
        out = plate.folder / "views"
        done = subprocess.run([*PYTHON, str(HERE / "plate_view.py"), "verify", "--record", str(plate.folder / "7.json"), "--scan", str(plate.scan),
                               "--before", str(plate.folder / "before.webp"), "--after", str(plate.folder / "after.webp"), "--out", str(out)],
                              capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)
        first = done.stdout.splitlines()[0]
        self.assertRegex(first, r"^7: \d+ places in \d+ pictures: \d+ at an outermost point, [1-9]\d* where a mask's outline runs along a prompt box, [1-9]\d* on a seam between two masks$")
        places, pages = int(first.split()[1]), int(first.split()[4])
        self.assertEqual(pages, -(-places // pv.PLACES_A_PAGE))
        self.assertEqual(sorted(path.name for path in out.glob("7-closer-*.png")),
                         sorted([f"7-closer-{n}.png" for n in range(1, pages + 1)] + ["7-closer-map.png"]))
        self.assertTrue((out / "7-verify.png").exists())
        self.assertNotIn("not what the record makes", done.stdout)
        # another picture given as the one after: said
        (plate.folder / "after.webp").write_bytes(before)
        other = subprocess.run([*PYTHON, str(HERE / "plate_view.py"), "verify", "--record", str(plate.folder / "7.json"), "--scan", str(plate.scan),
                                "--before", str(plate.folder / "before.webp"), "--after", str(plate.folder / "after.webp"), "--out", str(out)],
                               capture_output=True, text=True)
        self.assertIn("is not what the record makes", other.stdout)


if __name__ == "__main__":
    unittest.main()
