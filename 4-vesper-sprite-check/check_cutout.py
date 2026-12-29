"""Finds holes that a background remover left inside a painted game character.

    python3 check_cutout.py <folder of original frames> <folder of cut-out frames>

Both folders hold PNG files with the same names. The cut-outs have a transparent background.
"""
import sys
from pathlib import Path

import cv2
import numpy as np

SOLID = 250        # opacity, out of 255, that counts as solid
SEE_THROUGH = 128  # under half solid: you can see the level through him
PAINTED = 8        # how far a pixel must be from the paper color to count as paint
TOO_MANY = 60      # see-through pixels before a frame is reported


def see_through_inside(original: np.ndarray, cutout: np.ndarray) -> int:
    """Counts painted pixels that the character's solid outline encloses and the cut-out made see-through."""
    if original.shape[:2] != cutout.shape[:2]:
        raise ValueError("the two pictures are different sizes")
    raw = original.astype(np.float32)
    alpha = cutout[..., 3]

    # The paper color is the middle color of the top, left and right edges.
    edges = np.vstack([raw[:60].reshape(-1, 3), raw[:, :60].reshape(-1, 3), raw[:, -60:].reshape(-1, 3)])
    painted = np.abs(raw - np.median(edges, axis=0)).max(2) > PAINTED

    # Close small nicks in the outline, then fill from outside. What the fill can't reach is inside him.
    solid = (alpha >= SOLID).astype(np.uint8)
    closed = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    room = cv2.copyMakeBorder(closed, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    cv2.floodFill(room, None, (0, 0), 2)
    inside = room[1:-1, 1:-1] != 2

    return int((inside & painted & (alpha < SEE_THROUGH)).sum())


def check_folder(originals: Path, cutouts: Path) -> dict[str, int]:
    counts = {}
    for path in sorted(cutouts.glob("*.png")):
        if not (originals / path.name).exists():
            raise FileNotFoundError(f"no original frame for {path.name}")
        original = cv2.imread(str(originals / path.name))
        cutout = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
        if cutout is None or cutout.ndim != 3 or cutout.shape[2] != 4:
            raise ValueError(f"{path.name} has no transparency")
        counts[path.name] = see_through_inside(original, cutout)
    if not counts:
        raise FileNotFoundError(f"no PNG files in {cutouts}")
    return counts


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    result = check_folder(Path(sys.argv[1]), Path(sys.argv[2]))
    bad = {name: count for name, count in result.items() if count > TOO_MANY}
    for name, count in sorted(bad.items(), key=lambda entry: -entry[1]):
        print(f"{name}: {count} see-through pixels inside the character")
    print(f"{len(result)} frames checked, {len(bad)} with holes")
    sys.exit(1 if bad else 0)
