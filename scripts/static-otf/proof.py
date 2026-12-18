"""Compare every static glyph to its CFF2 instance using independent consumers."""
from pathlib import Path
from string import ascii_letters

import freetype as ft
import uharfbuzz as hb
from fontTools.pens.basePen import NullPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.pointInsidePen import PointInsidePen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import AxisLimits, instantiateOTL
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageStat

FAMILIES = {"manufab": 9, "theia": 5, "segnavia": 8, "segnavia-italic": 8}
OUT = Path("artifacts/static-otf")
SAMPLE = "AV To fi fl 4:30 minimum office WA 0123456789"
PPEM = 144


def load(path, location):
    face = ft.Face(str(path))
    font = hb.Font(hb.Face(path.read_bytes()))
    if location:
        face.set_var_design_coords(list(location.values()))
        font.set_variations(location)
    face.set_pixel_sizes(0, PPEM)
    return face, font


def mask(face, gid, mono=True):
    face.load_glyph(gid, ft.FT_LOAD_RENDER | (ft.FT_LOAD_MONOCHROME if mono else 0) | ft.FT_LOAD_NO_HINTING | ft.FT_LOAD_NO_BITMAP)
    g = face.glyph
    b = g.bitmap
    img = Image.new("L", (b.width, b.rows))
    if b.width and b.rows:
        if mono:
            img = Image.frombytes("1", img.size, bytes(b.buffer), "raw", "1", b.pitch, 1).convert("L")
        else:
            img = Image.frombytes("L", img.size, bytes(b.buffer))
    return img, g.bitmap_left, -g.bitmap_top


def compare(a, b):
    left = min(a[1], b[1])
    top = min(a[2], b[2])
    w = max(x + img.width for img, x, y in (a, b)) - left
    h = max(y + img.height for img, x, y in (a, b)) - top
    if not w or not h:
        return 0, 0
    pair = []
    for img, x, y in (a, b):
        tile = Image.new("L", (w, h))
        tile.paste(img, (x-left, y-top))
        pair.append(tile)
    delta = ImageChops.difference(*pair)
    if delta.getbbox():
        # Allow a one-pixel edge shift, but never a missing stroke or a filled counter.
        for a, b in (pair, pair[::-1]):
            assert not ImageChops.subtract(a, b.filter(ImageFilter.MaxFilter(3))).getbbox()
    return ImageStat.Stat(delta).sum[0], ImageStat.Stat(pair[0]).sum[0]


def shape(font, text):
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    return [(g.codepoint, p.x_advance, p.x_offset, p.y_offset)
            for g, p in zip(buf.glyph_infos, buf.glyph_positions)]


def verify(path, instance, vf, ps):
    location = instance.coordinates
    static = path.parent / "static" / (ps + ".otf")
    sf = TTFont(static, checkChecksums=2)
    assert sf.sfntVersion == "OTTO" and sf["post"].formatType == 3
    assert not set(sf.keys()) & {"CFF2", "fvar", "gvar", "avar", "HVAR", "MVAR", "VVAR"}
    assert not getattr(sf["GDEF"].table, "VarStore", None)
    assert sf["hhea"].numberOfHMetrics == sf["maxp"].numGlyphs
    assert sf.getGlyphOrder() == vf.getGlyphOrder()
    assert sf.getBestCmap() == vf.getBestCmap()
    assert sf["name"].getDebugName(6) == ps
    assert sf["name"].getBestFamilyName() == vf["name"].getBestFamilyName()
    assert sf["name"].getBestSubFamilyName() == vf["name"].getDebugName(instance.subfamilyNameID)
    assert sf["OS/2"].usWeightClass == round(location["wght"])
    stat = sf["STAT"].table
    axes = stat.DesignAxisRecord.Axis
    assert [a.AxisTag for a in axes] == ["wght", "ital"]
    assert all(sf["name"].getDebugName(a.AxisNameID) for a in axes)
    values = stat.AxisValueArray.AxisValue
    assert len(values) == 2 and all(v.Format == 1 for v in values)
    assert {axes[v.AxisIndex].AxisTag: v.Value for v in values} == {
        "wght": location["wght"], "ital": int(bool(sf["head"].macStyle & 2))}
    assert all(sf["name"].getDebugName(v.ValueNameID) for v in values)
    if ps.startswith("Segnavia-"):
        for font in (vf, sf):
            ss = [r.Feature.FeatureParams for r in font["GSUB"].table.FeatureList.FeatureRecord
                  if r.FeatureTag == "ss01"]
            assert ss and all(font["name"].getDebugName(p.UINameID) == "Alternate 4" for p in ss)
            carets = font["GDEF"].table.LigCaretList
            assert set(carets.Coverage.glyphs) == {"f_i.liga", "f_j.liga", "f_t.liga", "t_t.liga", "interrobang"}
            for name, record in zip(carets.Coverage.glyphs, carets.LigGlyph):
                caret, = record.CaretValue
                assert caret.Format == (1 if font is sf else 3)
                assert 0 < caret.Coordinate < font["hmtx"][name][0]
        if ps.endswith("Italic"):
            # Sample both exports directly. The bar and stem can cancel in
            # both formats and still pass a raster comparison.
            for glyphs in (vf.getGlyphSet(location=location), sf.getGlyphSet()):
                # Manual mark placement must keep the base's advance in
                # both variable and static cuts, including the lightest ones.
                cmap = sf.getBestCmap()
                for base, variants in (
                    ("a", "ã"), ("c", "čĉ"), ("e", "ĕěẽêếềễểệ"), ("h", "ħ"),
                    ("ı", "ĩ"), ("n", "ñ"), ("o", "ŏǒõôốồỗổộ"), ("s", "šŝ"),
                    ("u", "ũ"), ("y", "ỹ"),
                ):
                    width = glyphs[cmap[ord(base)]].width
                    for variant in variants:
                        assert glyphs[cmap[ord(variant)]].width == width, (ps, variant, base)
                for name, center in (("dcroat", 780), ("hbar", 290)):
                    bounds = BoundsPen(glyphs)
                    glyphs[name].draw(bounds)
                    if name == "hbar":
                        # The left tip must clear the dots in Maltese jħ and iħ
                        # at the base advances, even with kerning disabled.
                        for prev in ("j", "i"):
                            dot = BoundsPen(glyphs)
                            glyphs[prev].draw(dot)
                            gap = glyphs[prev].width + bounds.bounds[0] - dot.bounds[2]
                            assert gap > 0, (ps, prev + "ħ", gap)
                    bar_top = bounds.bounds[3] - 128
                    for x in range(center - 240, center + 241, 12):
                        pen = PointInsidePen(glyphs, (x, bar_top - 6))
                        glyphs[name].draw(pen)
                        assert pen.getResult(), (ps, name, "broken bar", x)
                    for x in (center - 200, center + 200):
                        pen = PointInsidePen(glyphs, (x, bar_top + 6))
                        glyphs[name].draw(pen)
                        assert not pen.getResult(), (ps, name, "bar too high")
            # Static overlap removal leaves the two contours of e and one
            # connected hook/circumflex above it.
            outline = RecordingPen()
            sf.getGlyphSet()["ecircumflexhookabove"].draw(outline)
            assert sum(op == "moveTo" for op, _ in outline.value) == 3, ps
    # Normalize both encodings with the same writer. This covers even the
    # positioning pairs, marks and substitutions absent from the samples.
    reference = TTFont(path)
    instantiateOTL(reference, AxisLimits(location).normalize(reference))
    for tag in ("GDEF", "GPOS", "GSUB"):
        assert reference[tag].compile(reference) == sf[tag].compile(sf), (ps, tag)
    cff = sf["CFF "].cff
    assert cff.major == 1 and cff.fontNames == [ps]
    top = cff.topDictIndex[0]
    assert top.CharstringType == 2 and top.Private.BlueValues
    assert top.Private.StdHW and top.Private.StdVW
    va, ha = load(path, location)
    vb, hbfont = load(static, {})
    assert not vb.has_multiple_masters
    diff_total = ink_total = 0
    advances = []
    for gid, name in enumerate(sf.getGlyphOrder()):
        cs = top.CharStrings[name]
        cs.draw(NullPen())
        assert cs.program[-1] == "endchar"
        assert "blend" not in cs.program and "vsindex" not in cs.program
        assert cs.width == sf["hmtx"][name][0]
        if ps == "Manufab-Regular" and name in ("m", "O"):
            # Three overlapping contours in m, one counter in O.
            assert cs.program.count("rmoveto") == {"m": 1, "O": 2}[name]
        advances.append(abs(ha.get_glyph_h_advance(gid) - hbfont.get_glyph_h_advance(gid)))
        try:
            diff, ink = compare(mask(va, gid), mask(vb, gid))
        except AssertionError as exc:
            raise AssertionError((ps, name)) from exc
        diff_total += diff
        ink_total += ink
    if ps.startswith("Segnavia-"):
        # A variable shaper can round the distance between two anchors
        # differently from a static font that rounds each anchor separately.
        for letter in ascii_letters:
            sample = letter + "\u0323"
            variable, fixed = shape(ha, sample), shape(hbfont, sample)
            assert variable == fixed, (ps, sample, variable, fixed)
    offsets = []
    for text in (SAMPLE, "Ta WA Yo LT AT VA V. Te AVATAR", "ff ffi ffl fl fi", "A\u0301 n\u0323 a\u0308"):
        a, b = shape(ha, text), shape(hbfont, text)
        assert [g[0] for g in a] == [g[0] for g in b]
        offsets.extend(abs(x-y) for ga, gb in zip(a, b) for x, y in zip(ga[1:], gb[1:]))
    ratio = diff_total / ink_total
    print(ps, len(advances), max(advances), max(offsets), f"{ratio:.3%}", flush=True)
    assert max(advances) == max(offsets) == 0
    assert ratio < 0.01
    if ps in ("Manufab-Razor", "Manufab-Regular", "Manufab-Bold"):
        assert top.Private.StdVW == {"Manufab-Razor": 10, "Manufab-Regular": 86, "Manufab-Bold": 144}[ps]
    legacy = sf["name"].getDebugName(2)
    expected = (1 if legacy.startswith("Bold") else 0) | (2 if legacy.endswith("Italic") else 0)
    assert sf["head"].macStyle & 3 == expected
    assert sf["OS/2"].fsSelection & 33 == (expected & 1) * 32 + (expected >> 1)
    return (va, ha), (vb, hbfont), ratio


INK = "#19283b"
TEAL = "#067367"
SLATE = "#4d6277"


def label(page, xy, text, size=26, color=INK):
    ImageDraw.Draw(page).text(xy, text, font=ImageFont.load_default(size=size), fill=color)


def specimen(page, pair, x, y, sample):
    face, font = pair
    face.set_pixel_sizes(0, 64)
    scale = 64 / face.units_per_EM
    cursor = x
    for gid, advance, dx, dy in shape(font, sample):
        assert gid
        img, left, top = mask(face, gid, mono=False)
        origin = (round(cursor + dx * scale) + left, round(y - dy * scale) + top)
        page.paste(INK, origin, img)
        cursor += advance * scale
    assert cursor - x < 770


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    names = set()
    pages = []
    for family, count in FAMILIES.items():
        path = Path("fonts") / family / "dist" / (family + ".otf")
        vf = TTFont(path)
        assert len(vf["fvar"].instances) == count
        page = Image.new("RGB", (1980, 2420), "white")
        pages.append(page)
        label(page, (80, 64), "CREATE FONT     /     STATIC OPENTYPE                                      PRINT PROOF     %02d / 04" % len(pages), 26, TEAL)
        title = vf["name"].getBestFamilyName() + ("   Italic" if family.endswith("italic") else "")
        label(page, (76, 115), title, 75)
        glyphs = len(vf.getGlyphOrder())
        label(page, (80, 221), f"{count} named styles     /     {glyphs:,} glyphs per style     /     FreeType at 64 ppem with hinting off", 28, SLATE)
        label(page, (80, 316), "STYLE   /   WEIGHT", 23, SLATE)
        label(page, (366, 310), "Variable   /   CFF2", 32)
        label(page, (1156, 310), "Static   /   CFF", 32, TEAL)
        for i, instance in enumerate(vf["fvar"].instances):
            ps = vf["name"].getDebugName(instance.postscriptNameID)
            assert ps not in names
            names.add(ps)
            variable, static, ratio = verify(path, instance, vf, ps)
            y = 374 + i * (1820 // count)
            ImageDraw.Draw(page).line((80, y, 1900, y), fill="#b2c4cc", width=2)
            label(page, (80, y+36), vf["name"].getDebugName(instance.subfamilyNameID), 28)
            label(page, (80, y+84), f"wght  {instance.coordinates['wght']:.0f}", 24, SLATE)
            label(page, (80, y+130), f"{ratio:.3%}  ink diff", 24, TEAL)
            for x, pair in ((366, variable), (1156, static)):
                specimen(page, pair, x, y+84, "AV To fi minimum")
                specimen(page, pair, x, y+162, "Sphinx 0123456789")
        ImageDraw.Draw(page).line((80, 2205, 1900, 2205), fill=INK, width=3)
        label(page, (80, 2240), "All glyph advances and sampled text positions match. The ink comparison covers every glyph.", 29)
        label(page, (80, 2295), "Ink diff counts changed monochrome pixels at 144 ppem as a share of variable ink. Edges can move when overlaps are removed.", 25, SLATE)
    pages[0].save(OUT / "static-otf.pdf", save_all=True, append_images=pages[1:], resolution=220, quality=96)


if __name__ == "__main__":
    main()
