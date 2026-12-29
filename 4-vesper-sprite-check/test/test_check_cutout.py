"""Every picture here is drawn by the test. None of the game's art is in this repo."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
from check_cutout import check_folder, see_through_inside  # noqa: E402

PAPER = (200, 215, 220)


def figure():
    """A grey figure with a ring-shaped arm. Paper shows through the ring, as it should."""
    original = np.full((400, 400, 3), PAPER, np.uint8)
    cv2.ellipse(original, (200, 220), (70, 120), 0, 0, 360, (70, 80, 90), -1)
    cv2.circle(original, (290, 200), 40, (70, 80, 90), 14)
    alpha = np.where((original != PAPER).any(2), 255, 0).astype(np.uint8)
    return original, np.dstack([original, alpha])


class CutoutTest(unittest.TestCase):
    def test_a_clean_cutout_has_no_holes(self):
        self.assertEqual(see_through_inside(*figure()), 0)

    def test_the_gap_in_the_ring_is_paper_and_is_not_counted(self):
        original, cutout = figure()
        self.assertEqual(cutout[200, 290, 3], 0)
        self.assertEqual(see_through_inside(original, cutout), 0)

    def test_a_hole_in_the_chest_is_counted_to_the_pixel(self):
        original, cutout = figure()
        cutout[200:220, 190:210, 3] = 0
        self.assertEqual(see_through_inside(original, cutout), 400)

    def test_half_faded_paint_counts_and_slightly_soft_paint_does_not(self):
        original, cutout = figure()
        cutout[200:220, 190:210, 3] = 100
        self.assertEqual(see_through_inside(original, cutout), 400)
        cutout[200:220, 190:210, 3] = 200
        self.assertEqual(see_through_inside(original, cutout), 0)

    def test_a_bite_out_of_the_edge_is_a_known_blind_spot(self):
        original, cutout = figure()
        cutout[200:240, 100:180, 3] = 0  # open to the outside, so nothing encloses it
        self.assertLess(see_through_inside(original, cutout), 10)

    def test_a_missing_original_is_an_error_not_a_pass(self):
        with tempfile.TemporaryDirectory() as folder:
            cuts = Path(folder, "cut")
            cuts.mkdir()
            cv2.imwrite(str(cuts / "f_0001.png"), figure()[1])
            with self.assertRaises(FileNotFoundError):
                check_folder(Path(folder), cuts)

    def test_the_command_names_the_bad_frame(self):
        with tempfile.TemporaryDirectory() as folder:
            raws, cuts = Path(folder, "raw"), Path(folder, "cut")
            raws.mkdir()
            cuts.mkdir()
            for name in ("f_0001.png", "f_0002.png"):
                original, cutout = figure()
                if name == "f_0002.png":
                    cutout[200:220, 190:210, 3] = 0
                cv2.imwrite(str(raws / name), original)
                cv2.imwrite(str(cuts / name), cutout)
            run = subprocess.run([sys.executable, str(HERE / "check_cutout.py"), str(raws), str(cuts)], capture_output=True, text=True)
            self.assertEqual(run.returncode, 1, run.stderr)
            self.assertIn("f_0002.png: 400", run.stdout)
            self.assertIn("2 frames checked, 1 with holes", run.stdout)


if __name__ == "__main__":
    unittest.main()
