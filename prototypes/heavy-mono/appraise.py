"""Compares capitals, digits and punctuation with the small letters.

usage: node draw.ts 21 cut | python appraise.py

Columns: `gray` is the share of ink in the letter's own height. `stroke` is the
usual stroke thickness. `dark` is the darkest spot in a line of similar letters.
`left` and `right` are the white beside the letter, up to 250 deep, averaged over
its height. A star marks a value outside the range of the small letters.

Needs numpy, pillow and scipy."""
import json, string, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SCALE = 4
TOP = 1280
DEPTH = 250

def raster(contours):
    image = Image.new("L", (1000 // SCALE, 1720 // SCALE), 0)
    draw = ImageDraw.Draw(image)
    for contour in contours:
        points = [(x / SCALE, (TOP - y) / SCALE) for x, y in contour["points"]]
        area = sum(x * v - u * y for (x, y), (u, v) in zip(points, points[1:] + points[:1]))
        draw.polygon(points, fill=0 if area < 0 else 255)
    return np.array(image) > 128

def zone(char):
    if char in string.ascii_lowercase: return 0, 864
    if char.isalnum(): return 0, 1040
    return None

def measure(char, glyph, neighbor):
    span = zone(char)
    if span is None:
        rows = np.flatnonzero(glyph.any(1)); a, b = rows[0], rows[-1] + 1
    else: a, b = (TOP - span[1]) // SCALE, (TOP - span[0]) // SCALE
    band = glyph[a:b]
    distance = ndimage.distance_transform_edt(np.pad(glyph, 2))
    ridge = (distance == ndimage.maximum_filter(distance, 5)) & (distance > 10)
    stroke = 2 * np.median(distance[ridge]) * SCALE
    line = np.hstack([neighbor, neighbor, glyph, neighbor, neighbor]).astype(float)
    width = glyph.shape[1]
    dark = ndimage.gaussian_filter(line, 120 / SCALE)[:, 2 * width : 3 * width].max()
    def side(rows):
        first = np.where(rows.any(1), rows.argmax(1), DEPTH) * SCALE
        return np.minimum(first, DEPTH).mean()
    return band.mean(), stroke, dark, side(band), side(band[:, ::-1])

glyphs = {c: raster(v) for c, v in json.load(sys.stdin).items()}
kinds = [("small", string.ascii_lowercase), ("capital", string.ascii_uppercase), ("digit", string.digits),
    ("mark", "".join(c for c in glyphs if not (c.isascii() and c.isalnum())))]
rows = {c: measure(c, g, glyphs["H" if c.isdigit() or c.isupper() else "n"]) for c, g in glyphs.items()}
small = np.array([rows[c] for c in string.ascii_lowercase])
low, high = small.min(0), small.max(0)
names = ["gray", "stroke", "dark", "left", "right"]
digits = [3, 0, 3, 0, 0]
print(f"{'':10s}" + "".join(f"{n:>10s}" for n in names))
for name, chars in kinds:
    values = np.array([rows[c] for c in chars])
    for label, f in (("median", np.median), ("lowest", np.min), ("highest", np.max)):
        print(f"{name + ' ' + label:17s}" + "".join(f"{v:9.{d}f} " for v, d in zip(f(values, 0), digits)))
for name, chars in kinds:
    print(name)
    for c in chars:
        print(f"  {c:8s}" + "".join(f"{v:9.{d}f}{'*' if v < a - 1e-6 or v > b + 1e-6 else ' '}" for v, d, a, b in zip(rows[c], digits, low, high)))
