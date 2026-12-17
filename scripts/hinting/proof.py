"""Independent CFF2 reader and native-size grayscale proofs. See docs/hinting.md."""
import csv
from pathlib import Path

import freetype as ft
import uharfbuzz as hb
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageChops, ImageDraw

ROOT = Path("artifacts/hinting")
SAMPLES = ("minimum 520", "Segnavia 4:30")
MODES = (
    ("TTF raw", "ttf", ft.FT_LOAD_NO_HINTING | ft.FT_LOAD_NO_AUTOHINT),
    ("TTF runtime", "ttf", ft.FT_LOAD_FORCE_AUTOHINT),
    ("CFF2 raw", "plain", ft.FT_LOAD_NO_HINTING | ft.FT_LOAD_NO_AUTOHINT),
    ("CFF2 runtime", "plain", ft.FT_LOAD_FORCE_AUTOHINT),
    ("CFF2 native off", "plain", ft.FT_LOAD_NO_AUTOHINT),
    ("CFF2 native on", "hinted", ft.FT_LOAD_NO_AUTOHINT),
)
WIDTH, HEIGHT = 212, 40


def verify_widths(name, weight, private):
    # Check both standard widths and the full snap arrays after avar and blending.
    if name.startswith("segnavia"):
        h, v = {
            100: ([27, 30], [30, 32]), 400: ([120, 130], [130, 140]),
            550: ([155, 173.75], [173.75, 183.75]), 700: ([200, 230], [230, 240]),
        }[weight]
    elif name == "theia":
        h, v = {100: ([27], [30]), 500: ([135], [140])}[weight]
    else:
        h, v = {10: ([9, 10], [10]), 400: ([75.134, 80.656], [85.743]),
                700: ([126, 135], [144])}[weight]
    italic = name.endswith("-italic")
    assert abs(private.StdHW - h[0]) < .001 and abs(private.StdVW - v[0]) < .001
    assert [round(x, 3) for x in private.StemSnapH] == (h[:1] if italic else h)
    assert [round(x, 3) for x in getattr(private, "StemSnapV", [])] == ([] if italic else v)


def verify_zones(name, font):
    # Instantiate the DICT independently, including avar and blended delta arrays.
    if name.startswith("segnavia"):
        expected = {w: [-30, 0, x, x + 30, 1044, 1074, 1152, 1182, 1280, 1310]
                    for w, x in [(100, 768), (400, 768), (550, 800), (700, 840)]}
    elif name == "manufab":
        expected = {10: [-20, 0, 480, 495, 630, 650],
                    400: [-20, 0, 503, 520, 670, 690],
                    700: [-20, 0, 520, 540, 700, 720]}
    else:
        expected = {w: [-30, 0, 864, 894, 1044, 1074, 1152, 1182] for w in (100, 500)}
    for weight, zones in expected.items():
        instance = instantiateVariableFont(font, {"wght": weight})
        private = instance["CFF2"].cff.topDictIndex[0].FDArray[0].Private
        verify_widths(name, weight, private)
        assert private.BlueValues == zones, (name, weight, private.BlueValues)
        if name.startswith("segnavia"):
            assert private.OtherBlues == [-478, -448]
        assert private.BlueScale * max(b - a for a, b in zip(zones[::2], zones[1::2])) < 1


def inspect(files, weights):
    plain, hinted = (TTFont(files[k], checkChecksums=2) for k in ("plain", "hinted"))
    assert plain.keys() == hinted.keys()
    for tag in plain.reader.keys():
        if tag == "CFF2":
            continue
        a, b = plain.reader[tag], hinted.reader[tag]
        if tag == "head":
            a, b = a[:8] + a[12:], b[:8] + b[12:]
        assert a == b, tag
    top = hinted["CFF2"].cff.topDictIndex[0]
    verify_zones(files["plain"].stem, hinted)
    total = 0
    for name in hinted.getGlyphOrder():
        cs = top.CharStrings[name]
        cs.decompile()
        if "hstem" in cs.program or "vstem" in cs.program:
            total += 1
    assert total > 0
    for weight in weights:
        a, b = (f.getGlyphSet(location={"wght": weight}) for f in (plain, hinted))
        for name in a.keys():
            p, q = RecordingPen(), RecordingPen()
            a[name].draw(p)
            b[name].draw(q)
            assert p.value == q.value and a[name].width == b[name].width, (name, weight)
    print(files["plain"].stem, len(hinted.getGlyphOrder()), total,
          [p.stat().st_size for p in files.values()], flush=True)


def shape(path, weight, text):
    font = hb.Font(hb.Face(path.read_bytes()))
    font.set_variations({"wght": weight})
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    run = []
    x = 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        assert info.codepoint
        run.append((info.codepoint, (x + pos.x_offset) / font.face.upem,
                    pos.y_offset / font.face.upem))
        x += pos.x_advance
    return run


def render(face, run, size, flags):
    face.set_pixel_sizes(0, size)
    ink = Image.new("L", (WIDTH, HEIGHT))
    for gid, dx, dy in run:
        face.load_glyph(gid, ft.FT_LOAD_RENDER | ft.FT_LOAD_NO_BITMAP | flags)
        slot = face.glyph
        bmp = slot.bitmap
        if not bmp.width:
            continue
        assert bmp.pixel_mode == ft.FT_PIXEL_MODE_GRAY
        mask = Image.frombytes("L", (bmp.width, bmp.rows), bytes(bmp.buffer),
                               "raw", "L", bmp.pitch)
        x = 4 + round(dx * size) + slot.bitmap_left
        y = 29 - round(dy * size) - slot.bitmap_top
        assert x >= 0 and y >= 0 and x + bmp.width <= WIDTH and y + bmp.rows <= HEIGHT
        ink.paste(255, (x, y, x + bmp.width, y + bmp.rows), mask)
    assert ink.getbbox()
    return ImageChops.invert(ink)


def proof(name, writer, plans):
    files = {k: ROOT / (name + suffix) for k, suffix in
             (("ttf", ".ttf"), ("plain", ".otf"), ("hinted", "-hinted.otf"))}
    faces = {k: ft.Face(str(v)) for k, v in files.items()}
    weights = [10 if name == "manufab" else 100, 275, 400, 500 if name == "theia" else 700]
    inspect(files, weights)
    for weight in weights:
        for face in faces.values():
            face.set_var_design_coords([weight])
        sheet = Image.new("L", (48 + WIDTH * len(MODES), 34 + HEIGHT * 32), 255)
        draw = ImageDraw.Draw(sheet)
        draw.text((6, 2), f"{name}   /   {weight}   /   FreeType {ft.version()}", 0)
        for i, (label, _, _) in enumerate(MODES):
            draw.text((52 + i * WIDTH, 18), label, 0)
        for j, text in enumerate(SAMPLES):
            run = shape(files["plain"], weight, text)
            assert run == shape(files["hinted"], weight, text)
            print(name, weight, len(run), file=plans)
            for glyph in run:
                print(*glyph, file=plans)
            tt = shape(files["ttf"], weight, text)
            for size in range(9, 25):
                y = 34 + (2 * (size - 9) + j) * HEIGHT
                draw.text((6, y + 18), str(size), 0)
                row = []
                for i, (_, k, flags) in enumerate(MODES):
                    im = render(faces[k], tt if k == "ttf" else run, size, flags)
                    row.append(im)
                    sheet.paste(im, (48 + i * WIDTH, y))
                assert row[2] == render(faces["hinted"], run, size, MODES[2][2])
                writer.writerow([name, weight, size, text, *[
                    round(sum(ImageChops.invert(im).tobytes()) / 255, 3) for im in row],
                    row[-1] != row[-2]])
        sheet.save(ROOT / f"{name}-{weight}.png")


if __name__ == "__main__":
    print("FreeType", ft.version(), "HarfBuzz", hb.version_string())
    with (ROOT / "ink.csv").open("w", newline="") as stream, (ROOT / "runs.txt").open("w") as plans:
        writer = csv.writer(stream)
        writer.writerow(["face", "weight", "ppem", "sample", *[m[0] for m in MODES], "changed"])
        for name in ("segnavia", "segnavia-italic", "theia", "manufab"):
            proof(name, writer, plans)
