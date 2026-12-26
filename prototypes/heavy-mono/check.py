"""Measures a draft against Theia Thin and writes it as a TTF and an SVG.

usage: node draw.ts 2 round | python check.py <theia glyphs dir> <out dir>/draft-2-round"""
import json, glob, sys
import numpy as np
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from shapely import affinity
from fontTools.agl import UV2AGL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
src, out = sys.argv[1:3]
ASC, ADV = 1152, 1000
def contours(letter):
    for c in LETTERS[letter]:
        if c["kind"] == "polygon": yield "poly", [tuple(p) for p in c["points"]]
        else: yield "hole", [dict(x=n["at"][0], y=n["at"][1], incoming=n["incoming"], outgoing=n["outgoing"]) for n in c["nodes"]]
LETTERS = json.load(sys.stdin)
WORD = "handgloves"
def bez(a, b, c, d, n=24):
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    a, b, c, d = map(np.array, (a, b, c, d))
    return ((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d).tolist()
def flat(nodes):
    r = []
    g = lambda h: (h["x"], h["y"]) if isinstance(h, dict) else (h or (0, 0))
    for p, q in zip(nodes, nodes[1:]+nodes[:1]):
        P, Q = (p["x"], p["y"]), (q["x"], q["y"]); o, i = p.get("outgoing"), q.get("incoming")
        if not o and not i: r.append(P); continue
        o, i = g(o), g(i); r += bez(P, (P[0]+o[0], P[1]+o[1]), (Q[0]+i[0], Q[1]+i[1]), Q)
    return r
def ours(ch):
    cs = list(contours(ch)); s = Polygon(cs[0][1]); assert s.is_valid, ch
    for k, n in cs[1:]:
        h = Polygon(n if k == "poly" else flat(n)); assert h.is_valid, ch
        if s.disjoint(h): s = s.union(h); continue
        assert s.contains(h), ch; s = s.difference(h)
    return s
def layer(name):
    name = name if len(name) > 1 else UV2AGL[ord(name)]
    g = json.load(open(glob.glob(f"{src}/glyph%3A{name}~*.json")[0]))
    return [l for l in g["layers"] if "75A0" in l["masterId"]][0]
def theia(ch):
    lay = layer(ch)
    if lay.get("components"):
        return unary_union([affinity.translate(affinity.rotate(affinity.scale(theia(c["glyphId"].removeprefix("glyph:")), c.get("scaleX", 1), c.get("scaleY", 1), origin=(0, 0)), c.get("angle", 0), origin=(0, 0)), c["x"], c["y"]) for c in lay["components"]])
    ps = sorted((Polygon(flat(c["points"])).buffer(0) for c in lay["contours"]), key=lambda p: -p.area)
    if ch not in "ogdbpqABDOPQR0469": return unary_union(ps)
    inner = [p for p in ps[1:] if ps[0].buffer(1).contains(p) and p.area > .5*ps[0].area]
    rest = [p for p in ps[1:] if not any(p is q for q in inner)]
    return unary_union([ps[0].difference(unary_union(inner))]+rest)
def pen_glyph(ch):
    tt = TTGlyphPen(None); pen = Cu2QuPen(tt, 0.6)
    for k, pts in contours(ch):
        if k == "poly":
            pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]
        else:
            pen.moveTo((pts[0]["x"], pts[0]["y"]))
            for p, q in zip(pts, pts[1:]+pts[:1]):
                pen.curveTo((p["x"]+p["outgoing"][0], p["y"]+p["outgoing"][1]), (q["x"]+q["incoming"][0], q["y"]+q["incoming"][1]), (q["x"], q["y"]))
        pen.closePath()
    return tt.glyph()
names = [".notdef", "space"]+[UV2AGL[ord(c)] for c in sorted(LETTERS)]; fb = FontBuilder(1728, isTTF=True); fb.setupGlyphOrder(names)
fb.setupCharacterMap({32: "space", **{ord(c): UV2AGL[ord(c)] for c in LETTERS}})
fb.setupGlyf({**{n: TTGlyphPen(None).glyph() for n in names[:2]}, **{UV2AGL[ord(c)]: pen_glyph(c) for c in LETTERS}})
fb.setupHorizontalMetrics({n: (1000, getattr(fb.font["glyf"][n], "xMin", 0) or 0) for n in names})
fb.setupHorizontalHeader(ascent=1796, descent=-752)
fb.setupNameTable(dict(familyName="Heavy Mono Draft", styleName="Regular"))
fb.setupOS2(sTypoAscender=1796, sTypoDescender=-752, usWinAscent=1796, usWinDescent=752, sxHeight=864)
fb.setupPost(isFixedPitch=1); fb.save(f"{out}.ttf")
shapes = {c: ours(c) for c in LETTERS}
print("letter  Theia skeleton inside ink   ink in x-band   thinnest ink   where the skeleton escapes")
for c, s in shapes.items():
    sk = theia(c); miss = sk.difference(s.buffer(1))
    band = s.intersection(box(0, 0, 1000, 864)).area/864000
    parts = lambda g: len(getattr(g, "geoms", [g]))
    thin = next((2*r for r in range(20, 300, 3) if s.buffer(-r).is_empty or parts(s.buffer(-r)) != parts(s)), None)
    where = [[round(v) for v in g.bounds] for g in getattr(miss, "geoms", [miss]) if g.area > 400]
    print(f"  {c}        {100*(1-miss.area/sk.area):5.1f}%              {band:.3f}         {thin}      {where}")
word = [affinity.translate(shapes[c], i*1000) for i, c in enumerate(WORD)]
print("letter gaps", [f"{WORD[i]}{WORD[i+1]}:{word[i].distance(word[i+1]):.0f}" for i in range(9)])

d, f = [], lambda x, y: f"{x} {ASC-y}"
for i, c in enumerate(WORD):
    dx = i*ADV
    for k, p in contours(c):
        if k == "poly": d.append("M"+"L".join(f(x+dx, y) for x, y in p)+"Z"); continue
        s = "M"+f(p[0]["x"]+dx, p[0]["y"])
        for a, b in zip(p, p[1:]+p[:1]):
            (ox, oy), (ix, iy) = a["outgoing"], b["incoming"]
            s += "C"+",".join([f(a["x"]+ox+dx, a["y"]+oy), f(b["x"]+ix+dx, b["y"]+iy), f(b["x"]+dx, b["y"])])
        d.append(s+"Z")
open(f"{out}.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10000 1432"><path d="{"".join(d)}"/></svg>\n')
