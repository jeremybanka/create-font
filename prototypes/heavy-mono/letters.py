"""Prints the outlines of a built font for scenes.py.

usage: python letters.py ferox.ttf | python scenes.py <scene> <out.png> [scale] [word ...]

Needs fonttools."""
import json, sys
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1]); glyphs = font.getGlyphSet(); letters = {}
for code, name in font.getBestCmap().items():
    pen = DecomposingRecordingPen(glyphs); glyphs[name].draw(pen); contours = []
    for operator, points in pen.value:
        if operator == "moveTo": contours.append({"points": []})
        # Ferox has straight sides only, so every point is a corner
        if points: contours[-1]["points"] += points
    letters[chr(code)] = contours
json.dump(letters, sys.stdout)
