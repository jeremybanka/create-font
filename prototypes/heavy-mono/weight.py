"""Reports how dark each letter of a draft looks in text.

usage: node draw.ts 20 cut | python weight.py

Needs numpy, pillow and scipy."""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SCALE = 4  # font units per pixel

def raster(contours):
    image = Image.new("L", (1000 // SCALE, 1720 // SCALE), 0)
    draw = ImageDraw.Draw(image)
    for contour in contours:
        if contour["kind"] != "polygon":
            sys.exit("weight.py only reads the cut counters")
        points = [(x / SCALE, (1280 - y) / SCALE) for x, y in contour["points"]]
        counter = sum(x * v - u * y for (x, y), (u, v) in zip(points, points[1:] + points[:1])) < 0
        draw.polygon(points, fill=0 if counter else 255)
    return np.array(image) > 128

def measure(glyph, n):
    ink = glyph.sum() * SCALE**2 / 1e4
    mass = 2 * ndimage.distance_transform_edt(np.pad(glyph, 2)).max() * SCALE
    line = np.hstack([n, n, glyph, n, n]).astype(float)
    width = glyph.shape[1]
    blurred = ndimage.gaussian_filter(line, 120 / SCALE)[:, 2 * width : 3 * width]
    return ink, mass, blurred.max()

letters = {c: raster(v) for c, v in json.load(sys.stdin).items()}
rows = {c: measure(g, letters["n"]) for c, g in letters.items()}
print("letter   ink   widest mass   darkest spot")
for c, (ink, mass, dark) in [*rows.items(), ("median", np.median([*rows.values()], 0))]:
    print(f"{c:6s} {ink:5.1f} {mass:10.0f} {dark:14.3f}")
