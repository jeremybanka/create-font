"""Decode with FontTools and compare the generated CSS to the companion OTF."""
import io
import os
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path("artifacts/woff2")
FACES = ("manufab", "segnavia", "segnavia-italic", "theia")


def compare_tables(otf, web):
    original, decoded = TTFont(otf), TTFont(web)
    assert decoded.flavor == "woff2" and decoded.sfntVersion == "OTTO"
    assert set(original.reader.keys()) == set(decoded.reader.keys())
    for tag in original.reader.keys():
        expected = bytearray(original.reader[tag])
        if tag == "head":
            expected[16] |= 8  # WOFF2 requires flags bit 11.
        assert decoded.reader[tag] == expected, (web, tag)
    assert {"CFF2", "fvar", "HVAR", "GPOS", "GSUB"} <= set(decoded.reader.keys())
    axis = next(a for a in decoded["fvar"].axes if a.axisTag == "wght")
    return [int(axis.minValue), 400, int(axis.maxValue)]


def compare_page(page, directory, name):
    web = directory / (name + ".woff2")
    otf = web.with_suffix(".otf")
    weights = compare_tables(otf, web)
    css = (directory / "font.css").read_text()
    desktop = css.replace(".woff2", ".otf").replace('format("woff2")', 'format("opentype")')
    italic = "italic" if name.endswith("-italic") else "normal"
    # Reload one document per format so the family names cannot collide.
    samples = [(w, s, "minimum 520 AV fi", "normal") for w in weights for s in (12, 24, 48)]
    if name == "layout":
        for text, feature in [("AV", "kern"), ("fi", "liga")]:
            samples.extend((400, 64, text, f'"{feature}" {on}') for on in (0, 1))
    rows = "".join(
        f"""<div><span style='font-weight:{w};font-size:{s}px;font-feature-settings:{settings}'>{text}</span></div>"""
        for w, s, text, settings in samples
    )
    captures = []
    for ext, rules in [("otf", desktop), ("woff2", css)]:
        html = directory / (ext + ".html")
        family = next(line for line in rules.splitlines() if "font-family:" in line)
        html.write_text(f"""<!doctype html><meta charset="utf-8"><style>
        {rules}body {{ {family} font-style:{italic}; font-synthesis:none; margin:0 }}
        div {{ height:96px; display:flex; align-items:center; white-space:nowrap }}
        </style>{rows}""")
        page.goto(html.resolve().as_uri())
        page.evaluate("() => document.fonts.ready.then(() => true)")
        assert page.evaluate("() => document.fonts.size === 1 && [...document.fonts][0].status === 'loaded'"), html
        advances = page.evaluate("() => Array.from(document.querySelectorAll('span'), e => e.getBoundingClientRect().width)")
        assert 0 < min(advances) <= max(advances) < 1100
        image = Image.open(io.BytesIO(page.screenshot(full_page=True))).convert("L")
        strips = [image.crop((0, i * 96, 1100, (i + 1) * 96)) for i in range(len(samples))]
        assert all(strip.getextrema()[0] < 255 for strip in strips)
        for i in range(3):
            assert len({strips[i + j * 3].tobytes() for j in range(3)}) == 3, (html, i)
        captures.append((advances, strips))
    assert captures[0] == captures[1], web
    if name == "layout":
        assert advances[-4] > advances[-3] and advances[-2] > advances[-1]
        print("AV and fi advances, off then on", advances[-4:])
    print(web, weights, otf.stat().st_size, web.stat().st_size, "matched", len(samples), "rows")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    print("Chromium", browser.version)
    page = browser.new_page(viewport={"width": 1100, "height": 864})
    compare_page(page, ROOT / "none" / "layout", "layout")
    for mode in ("none", "auto"):
        for face in FACES:
            compare_page(page, ROOT / mode / face, face)
    browser.close()
