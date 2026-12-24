"""Measures the white beside each letter: `node draw.ts 14 cut | python spacing.py`.

For every height within the x-height, light comes in from the edge of the cell and
stops at the ink. It spreads at 45 degrees, so a thin slot lets little of it in, and
it reaches 200 units at most. The average depth is the white on that side.
"""

import json
import sys

import numpy as np

HEIGHT, DEPTH, STEP = 864, 200, 4


def profile(contours, side):
    ys = np.arange(STEP / 2, HEIGHT, STEP)
    ink = np.full(len(ys), 1000.0)
    for contour in contours:
        points = contour["points"]
        for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
            if y0 == y1:
                continue
            hit = (ys >= min(y0, y1)) & (ys < max(y0, y1))
            x = x0 + (ys - y0) / (y1 - y0) * (x1 - x0)
            ink = np.where(hit, np.minimum(ink, x if side == "left" else 1000 - x), ink)
    spread = np.abs(ys[:, None] - ys[None, :]) + ink[None, :]
    return np.minimum(spread.min(axis=1), DEPTH)


def white(letters):
    return {
        letter: tuple(profile(contours, side).mean() for side in ("left", "right"))
        for letter, contours in letters.items()
    }


if __name__ == "__main__":
    sides = white(json.load(sys.stdin))
    print("letter   left  right  both")
    for letter in sorted(sides, key=lambda letter: sum(sides[letter])):
        left, right = sides[letter]
        print(f"{letter:6} {left:6.0f} {right:6.0f} {left + right:5.0f}")
    every = np.array(list(sides.values()))
    gaps = every[:, 1][:, None] + every[:, 0][None, :]
    print(f"gaps   mean {gaps.mean():.0f}, spread {gaps.std():.0f}, from {gaps.min():.0f} to {gaps.max():.0f}")
