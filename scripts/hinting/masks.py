"""Validate the actual, blended Type 2 hint sets independently of the encoder."""
from fontTools.misc.psCharStrings import T2OutlineExtractor
from fontTools.pens.basePen import NullPen


class MaskReader(T2OutlineExtractor):
    def __init__(self, cs, blender):
        private = cs.private
        super().__init__(NullPen(), [], cs.globalSubrs, private.nominalWidthX,
                         private.defaultWidthX, private, blender)
        self.stems = []
        self.masks = []
        self.counters = []
        self.masked = None
        self.execute(cs)
        assert bool(self.masked) == bool(self.masks)
        assert len(self.stems) <= 96
        if not self.masks:
            self.check(self.stems)

    def stems_for(self, vertical, masked):
        assert self.masked in (None, masked)
        self.masked = masked
        args = self.popallWidth()
        assert len(args) % 2 == 0 and args
        self.hintCount += len(args) // 2
        pos = 0
        for offset, width in zip(args[::2], args[1::2]):
            pos += offset
            assert width > 0 or (not vertical and width in (-20, -21))
            low = pos + min(0, width) if width != -20 else pos
            self.stems.append((vertical, low, low + max(0, width), width < 0))
            pos += width

    def op_hstem(self, index):
        self.stems_for(False, False)

    def op_vstem(self, index):
        self.stems_for(True, False)

    def op_hstemhm(self, index):
        self.stems_for(False, True)

    def op_vstemhm(self, index):
        self.stems_for(True, True)

    @staticmethod
    def check(active):
        previous = {}
        for vertical, low, high, _ in active:
            assert vertical not in previous or low > previous[vertical], active
            previous[vertical] = high

    def read(self, index, counter):
        mask, index = super().op_hintmask(index)
        assert len(mask) == (len(self.stems) + 7) // 8 and mask
        bits = int.from_bytes(mask, "big")
        assert not bits & ((1 << (8 * len(mask) - len(self.stems))) - 1)
        active = [stem for i, stem in enumerate(self.stems)
                  if mask[i // 8] & (128 >> (i % 8))]
        self.check(active)
        if counter:
            assert not any(stem[3] for stem in active)
            assert len(active) == 3 and all(s[0] for s in active)
            widths = [hi - lo for _, lo, hi, _ in active]
            gaps = [b[1] - a[2] for a, b in zip(active, active[1:])]
            for measures in (widths, gaps):
                assert max(measures) <= 1.2 * min(measures) + .001
            self.counters.append(mask)
        else:
            assert self.masked
            assert not self.masks or self.masks[-1] != mask
            self.masks.append(mask)
        return mask, index

    def op_hintmask(self, index):
        return self.read(index, False)

    def op_cntrmask(self, index):
        return self.read(index, True)


def verify_masks(font, weights):
    outlines = font["CFF2" if "CFF2" in font else "CFF "].cff.topDictIndex[0].CharStrings
    blenders = [font.getGlyphSet(location={"wght": w}).blender for w in weights] if "fvar" in font else [None]
    counts = [0, 0]
    for glyph in font.getGlyphOrder():
        cs = outlines[glyph]
        cs.decompile()
        p = cs.program
        if "hintmask" in p or "cntrmask" in p:
            counts[0] += p.count("hintmask")
            counts[1] += p.count("cntrmask")
            for i, token in enumerate(p):
                if token == "hintmask":
                    path_op = next(op for op in p[i+2:] if isinstance(op, str) and op != "blend")
                    assert path_op == "rmoveto", glyph
            if "hintmask" in p:
                assert p.index("hintmask") < p.index("rmoveto"), glyph
        for blender in blenders:
            try:
                MaskReader(cs, blender)
            except AssertionError as error:
                raise AssertionError((glyph, error)) from error
    return counts
