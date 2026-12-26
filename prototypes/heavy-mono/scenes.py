"""Paints a draft on worn concrete and renders it in perspective.

usage: node draw.ts 21 cut | python scenes.py <set|slow|bay|nogo|weld|notice|code> <out.png> [scale] [word ...]

Words replace those of the scene, in the order of its parameters. letters.py
reads the outlines of a built font instead. `code` takes a picture of text,
white on black, so that ligatures can be set elsewhere.

Needs numpy, pillow and scipy."""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import fft, ndimage as nd

YELLOW, BLACK, WHITE = (0.80, 0.40, 0.012), (0.010, 0.012, 0.016), (0.62, 0.60, 0.54)
rng = np.random.default_rng(7)
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)

def noise(h, w, low, high, beta=2.0, stretch=1.0):
    """Unit-variance noise with features between `low` and `high` pixels."""
    fy = fft.fftfreq(h)[:, None].astype(np.float32) * stretch
    f = np.hypot(fy, fft.rfftfreq(w)[None].astype(np.float32))
    amp = np.where((f > 1 / high) & (f < 1 / low), np.maximum(f, 1e-9) ** (-beta / 2), 0)
    n = fft.irfft2(fft.rfft2(rng.standard_normal((h, w), np.float32), workers=2) * amp.astype(np.float32), (h, w), workers=2)
    return (n / n.std()).astype(np.float32)

def solid(points):
    """Outsides run clockwise, counters the other way."""
    return sum(x * v - u * y for (x, y), (u, v) in zip(points, points[1:] + points[:1])) < 0

class Surface:
    """A painted concrete rectangle, `w` by `h` metres."""
    def __init__(self, w, h, ppm, seams=None, cracks=4, tone=0.27, holes=True):
        self.w, self.h, self.ppm = w, h, ppm
        H, W = self.shape = round(h * ppm), round(w * ppm)
        m = ppm
        self.big = noise(H, W, 0.15 * m, 3 * m)
        self.fine = noise(H, W, 2, 0.05 * m, 1.0)
        self.mid = noise(H, W, 0.01 * m, 0.4 * m, 2.2)
        g = tone * (1 + 0.16 * self.big + 0.10 * self.mid + 0.09 * self.fine)
        self.height = 0.0007 * self.mid + 0.0003 * self.fine
        pores = self.stamp(int(w * h * 260), 0.0015, 0.007)
        g *= 1 - 0.6 * pores; self.height -= 0.004 * pores
        self.cracks = self.crack(cracks); g *= 1 - 0.8 * self.cracks; self.height -= 0.006 * self.cracks
        if seams:
            sw, sh = seams; image = Image.new("L", (W, H)); d = ImageDraw.Draw(image); t = max(2, int(0.009 * m))
            for x in np.arange(sw, w - 0.01, sw): d.line([(x * m, 0), (x * m, H)], fill=255, width=t)
            for y in np.arange(sh, h - 0.01, sh): d.line([(0, y * m), (W, y * m)], fill=255, width=t)
            if holes:
                for x in np.arange(0, w, sw):
                    for y in np.arange(0, h, sh):
                        for a in (0.2, 0.8):
                            for b in (0.25, 0.75):
                                X, Y, r = (x + a * sw) * m, (y + b * sh) * m, 0.022 * m
                                d.ellipse([X - r, Y - r, X + r, Y + r], fill=255)
            s = nd.gaussian_filter(np.asarray(image, np.float32) / 255, 1.2)
            g *= 1 - 0.72 * s; self.height -= 0.009 * s
        self.albedo = g[..., None] * np.array([1.04, 1.0, 0.93], np.float32)
        self.rough = np.full((H, W), 0.85, np.float32); self.wet = np.zeros((H, W), np.float32)

    def stamp(self, n, lo, hi):
        H, W = self.shape; image = Image.new("L", (W, H)); d = ImageDraw.Draw(image)
        r = lo * (hi / lo) ** (rng.random(n) ** 2.5) * self.ppm
        for x, y, q in zip(rng.random(n) * W, rng.random(n) * H, r): d.ellipse([x - q, y - q * 0.8, x + q, y + q * 0.8], fill=255)
        return nd.gaussian_filter(np.asarray(image, np.float32) / 255, 0.7)

    def crack(self, n):
        H, W = self.shape; image = Image.new("L", (W, H)); d = ImageDraw.Draw(image)
        def walk(x, y, a, length, width):
            step = 0.025 * self.ppm
            for _ in range(int(length * self.ppm / step)):
                a += rng.normal(0, 0.28); nx, ny = x + np.cos(a) * step, y + np.sin(a) * step
                d.line([(x, y), (nx, ny)], fill=255, width=max(1, round(width)))
                if rng.random() < 0.035 and width > 1: walk(nx, ny, a + rng.choice([-1, 1]) * rng.uniform(0.5, 1.2), length * 0.35, width * 0.6)
                x, y = nx, ny
        for _ in range(n): walk(rng.random() * W, rng.random() * H, rng.random() * 6.28, rng.uniform(0.8, 2.6), rng.uniform(0.003, 0.008) * self.ppm)
        return nd.gaussian_filter(np.asarray(image, np.float32) / 255, 0.6)

    def polygons(self, polygons):
        """Rasters outlines given in metres; later holes erase earlier fills."""
        H, W = self.shape; k = 2; image = Image.new("L", (W * k, H * k)); d = ImageDraw.Draw(image)
        for points, fill in polygons: d.polygon([(x * self.ppm * k, y * self.ppm * k) for x, y in points], fill=255 if fill else 0)
        return np.asarray(image.resize((W, H), Image.BOX), np.float32) / 255

    def text(self, text, x, baseline, cell, tall=1.0):
        s = cell / 1000
        return self.polygons([([(x + i * cell + px * s, baseline - py * s * tall) for px, py in c["points"]], solid(c["points"]))
            for i, ch in enumerate(text) if ch != " " for c in LETTERS[ch]])

    def picture(self, path, x, y, w):
        """Places a white on black picture, `w` metres wide."""
        image = Image.open(path).convert("L"); W = round(w * self.ppm); H = round(W * image.height / image.width)
        mask = Image.new("L", self.shape[::-1]); mask.paste(image.resize((W, H), Image.LANCZOS), (round(x * self.ppm), round(y * self.ppm)))
        return np.asarray(mask, np.float32) / 255

    def rect(self, x0, y0, x1, y1): return self.polygons([([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], True)])

    def hazard(self, x0, y0, x1, y1, pitch):
        lean = y1 - y0
        bars = [([(x, y1), (x + pitch / 2, y1), (x + pitch / 2 + lean, y0), (x + lean, y0)], True) for x in np.arange(x0 - lean - pitch, x1 + pitch, pitch)]
        return self.polygons(bars) * self.rect(x0, y0, x1, y1)

    def paint(self, mask, color, wear=0.2, scuff=0.35, thick=0.0016, traffic=None, drips=0.0):
        """Rolls paint over `mask`, then chips `wear` of it and scuffs the rest."""
        H, W = self.shape; m = self.ppm
        dy, dx = (noise(H, W, 0.01 * m, 0.08 * m) * 0.0016 * m for _ in range(2))
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        mask = nd.map_coordinates(mask, [yy + dy, xx + dx], order=1, mode="nearest")
        if drips:
            edge = np.clip(mask[:-1] - mask[1:], 0, 1); out = Image.new("L", (W, H)); d = ImageDraw.Draw(out)
            ys, xs = np.where(edge > 0.5)
            for i in rng.choice(len(ys), min(len(ys), int(drips)), replace=False):
                r = rng.uniform(0.003, 0.006) * m; end = ys[i] + rng.exponential(0.12) * m
                d.line([(xs[i], ys[i] - 3), (xs[i], end)], fill=255, width=max(2, int(r * 1.5))); d.ellipse([xs[i] - r, end - r, xs[i] + r, end + 1.6 * r], fill=255)
            mask = np.maximum(mask, nd.gaussian_filter(np.asarray(out, np.float32) / 255, 0.7))
        rim = np.exp(-nd.distance_transform_edt(mask > 0.5) / (0.03 * m))
        zone = noise(H, W, 0.5 * m, 4 * m)
        if traffic is not None: zone = zone * 0.5 + 2.6 * traffic
        flakes = noise(H, W, 0.008 * m, 0.4 * m, 2.9) + 0.10 * self.fine + 0.6 * rim + 0.7 * zone + 6 * nd.gaussian_filter(self.cracks, 0.006 * m)
        inside = mask > 0.5
        cut = np.quantile(flakes[inside][::7], 1 - wear); kept = 1 - smooth(flakes, cut - 0.03, cut + 0.03)
        rub = 0.8 * self.fine + self.height / 0.0007 * 0.5 + 0.9 * zone + 0.3 * noise(H, W, 2, 0.02 * m, 0.6)
        r = np.quantile(rub[inside][::7], 1 - scuff); thin = 1 - 0.72 * smooth(rub, r, r + 1.4)
        cover = mask * kept * thin * (1 - self.scratches(int(self.w * self.h * 5)))
        roller = 1 + 0.05 * self.mid + 0.04 * self.fine - 0.10 * smooth(self.big, 0.2, 2)
        old = self.albedo.copy()
        # bare concrete under a fresh chip is paler than its weathered surface
        fresh = mask * (1 - kept); old *= (1 + 0.22 * fresh)[..., None]
        self.albedo = old * (1 - cover[..., None]) + np.array(color, np.float32) * roller[..., None] * cover[..., None]
        self.height += thick * mask * kept; self.rough = self.rough * (1 - cover) + 0.42 * cover

    def scratches(self, n):
        H, W = self.shape; image = Image.new("L", (W, H)); d = ImageDraw.Draw(image)
        for _ in range(n):
            x, y, a, l = rng.random() * W, rng.random() * H, rng.normal(0.4, 0.5), rng.exponential(0.16) * self.ppm
            d.line([(x, y), (x + np.cos(a) * l, y + np.sin(a) * l)], fill=int(rng.uniform(90, 255)), width=1)
        return nd.gaussian_filter(np.asarray(image, np.float32) / 255, 0.5)

    def grime(self, amount=0.5, streaks=0.0, low=0.0, rust=()):
        H, W = self.shape; m = self.ppm
        dirt = amount * smooth(noise(H, W, 0.02 * m, 1.6 * m, 2.4), -0.3, 2.2)
        if streaks:
            s = noise(H, W, 0.012 * m, 0.5 * m, 1.6, stretch=14); dirt = np.maximum(dirt, streaks * smooth(s, 0.5, 2.6))
        y = np.linspace(self.h, 0, H, dtype=np.float32)[:, None]
        dirt = 1 - (1 - dirt) * (1 - low * np.exp(-y / 0.28) * (0.75 + 0.25 * np.clip(self.mid, -1, 1)))
        self.albedo *= 1 - np.clip(dirt, 0, 0.95)[..., None] * np.array([0.78, 0.82, 0.88], np.float32)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / m
        for x, y0, l in rust:
            wob = x + 0.01 * nd.gaussian_filter1d(rng.standard_normal(H), 0.05 * m)[:, None] * 6
            t = np.clip((yy - y0) / l, 0, 1); f = np.exp(-((xx - wob) / (0.018 + 0.03 * t)) ** 2) * (yy > y0) * (1 - t) ** 1.2 * (0.65 + 0.25 * np.clip(self.fine, -1, 1))
            f = np.clip(f, 0, 0.85)[..., None]; self.albedo = self.albedo * (1 - f) + self.albedo * f * np.array([0.9, 0.32, 0.12]) * 0.8 + f * np.array([0.05, 0.014, 0.003])

    def tyres(self, tracks, strength=0.75):
        """Lays rubber along `(x0, x1, width)` tracks that run down the surface."""
        H, W = self.shape; m = self.ppm; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / m
        for x0, x1, width in tracks:
            c = x0 + (x1 - x0) * (yy / self.h) ** 1.5; u = (xx - c) / width
            tread = 0.55 + 0.45 * (np.sin(yy * 95 + np.abs(u) * 14) > -0.2)
            f = (np.abs(u) < 0.5) * tread * smooth(self.mid + 0.8 * self.big + 0.5 * self.fine, -1.2, 1.4) * strength
            self.albedo *= (1 - f)[..., None]; self.rough -= 0.15 * f

    def puddles(self, level):
        n = noise(*self.shape, 0.12 * self.ppm, 2.5 * self.ppm, 2.8); w = smooth(n, level, level + 0.35)
        self.wet = w; self.albedo *= (1 - 0.55 * smooth(n, level - 0.5, level + 0.1))[..., None]

    def pack(self):
        gy, gx = np.gradient(self.height * self.ppm)
        f = 1 - self.wet
        t = np.dstack([np.clip(self.albedo, 0.004, 0.95), gx * f, gy * f, self.rough, self.wet]).astype(np.float32); self.mips = [t]
        while min(t.shape[:2]) > 16:
            h, w = t.shape[0] // 2 * 2, t.shape[1] // 2 * 2; t = t[:h, :w]
            t = (t[::2, ::2] + t[1::2, ::2] + t[::2, 1::2] + t[1::2, 1::2]) / 4; self.mips.append(t)
        for a in ("big", "fine", "mid", "height", "albedo", "rough", "wet", "cracks"): delattr(self, a)

class Plane:
    def __init__(self, surface, corner, right, down, glow=None, solid=True):
        self.glow, self.solid = glow, solid
        self.s, self.o, self.u, self.v = surface, np.asarray(corner, float), unit(right), unit(down)
        self.n = -np.cross(self.u, self.v); surface.pack()
    def hit(self, o, d):
        dn = d @ self.n; t = ((self.o - o) @ self.n) / np.where(np.abs(dn) < 1e-9, 1e-9, dn); q = o + d * t[:, None] - self.o
        a, b = q @ self.u, q @ self.v
        return np.where((t > 1e-4) & (a >= 0) & (a <= self.s.w) & (b >= 0) & (b <= self.s.h), t, np.inf), a, b
    def sample(self, a, b, foot):
        level = np.clip(np.log2(np.maximum(foot * self.s.ppm, 1)), 0, len(self.s.mips) - 1).round().astype(int); out = np.empty((len(a), 7), np.float32)
        for l in np.unique(level):
            k = level == l; m = self.s.mips[l]; H, W = m.shape[:2]; q = self.s.ppm / 2**l
            x, y = np.clip(a[k] * q - 0.5, 0, W - 1.001), np.clip(b[k] * q - 0.5, 0, H - 1.001); i, j = x.astype(int), y.astype(int); fx, fy = (x - i)[:, None], (y - j)[:, None]
            out[k] = (m[j, i] * (1 - fx) + m[j, i + 1] * fx) * (1 - fy) + (m[j + 1, i] * (1 - fx) + m[j + 1, i + 1] * fx) * fy
        return out

def trace(scene, o, d, pixel, bounce=True):
    planes, lights = scene["planes"], scene["lights"]; best = np.full(len(d), np.inf); which = np.full(len(d), -1); A = np.zeros(len(d)); B = np.zeros(len(d))
    for i, p in enumerate(planes):
        t, a, b = p.hit(o, d); k = t < best; best[k], which[k], A[k], B[k] = t[k], i, a[k], b[k]
    color = np.tile(np.array(scene.get("void", (0.004, 0.005, 0.006))), (len(d), 1)); O = np.broadcast_to(o, d.shape)
    for i, p in enumerate(planes):
        k = which == i
        if not k.any(): continue
        D, t = d[k], best[k]; pos = O[k] + D * t[:, None]; cos = np.abs(D @ p.n)
        tex = p.sample(A[k], B[k], t * pixel / np.sqrt(np.maximum(cos, 0.02))); alb, rough, wet = tex[:, :3], tex[:, 5], tex[:, 6]
        N = p.n - tex[:, 3:4] * p.u - tex[:, 4:5] * p.v; N /= np.linalg.norm(N, axis=1)[:, None]
        ao = np.ones(len(D))
        for j, q in enumerate(planes):
            if j != i:
                r = pos - q.o; h = np.abs(r @ q.n); a, b = r @ q.u, r @ q.v
                e = np.hypot(np.maximum(0, np.maximum(-a, a - q.s.w)), np.maximum(0, np.maximum(-b, b - q.s.h)))
                ao *= 1 - 0.55 * np.exp(-np.hypot(h, e) / 0.3)
        c = alb * np.array(scene["ambient"]) * ao[:, None]
        for L in lights:
            if "sun" in L: l = np.tile(unit(L["sun"]), (len(D), 1)) + rng.normal(0, 0.003, (len(D), 3)); reach = np.full(len(D), 1e3); power = np.ones(len(D))
            else:
                l = np.array(L["at"]) + rng.uniform(-0.5, 0.5, (len(D), 3)) * L.get("size", 0.3) - pos; reach = np.linalg.norm(l, axis=1); l /= reach[:, None]; power = 1 / reach**2
                if "aim" in L: power *= smooth(-(l @ unit(np.array(L["aim"]) - L["at"])), *L["cone"])
            if "mask" in L: power = power * L["mask"](pos, l)
            for q in planes:
                if q is not p and q.solid: h, _, _ = q.hit(pos + p.n * 1e-3, l); power = power * ~(h < reach - 0.02)
            nl = np.clip((N * l).sum(1), 0, 1) * (l @ p.n > 0); h = l - D; h /= np.linalg.norm(h, axis=1)[:, None]; nh = np.clip((N * h).sum(1), 0, 1); a2 = np.clip(rough, 0.2, 1) ** 4
            spec = a2 / (np.pi * (nh**2 * (a2 - 1) + 1) ** 2) * 0.04 * nl * 0.8
            c = c + (alb * nl[:, None] + spec[:, None]) * power[:, None] * np.array(L["color"])
        if bounce and (wet > 0.02).any():
            w = wet > 0.02; R = D[w] - 2 * (D[w] @ p.n)[:, None] * p.n; R += rng.normal(0, 0.004, R.shape)
            f = (0.05 + 0.95 * (1 - cos[w]) ** 4) * wet[w]; c[w] = c[w] * (1 - f[:, None]) + trace(scene, pos[w] + p.n * 1e-3, R, pixel * 2, False) * f[:, None]
        if p.glow: g, tint = p.glow(A[k], B[k]); c = c * (1 - g[:, None]) + np.array(tint) * g[:, None]
        fog = 1 - np.exp(-t * scene.get("haze", 0.02)); color[k] = c * (1 - fog[:, None]) + np.array(scene.get("mist", (0.05, 0.055, 0.06))) * fog[:, None]
    return color

def render(scene, out, scale):
    W, H = (round(v * scale) for v in scene.get("size", (1920, 1200))); ss = 2; w, h = W * ss, H * ss
    eye, f = np.array(scene["eye"], float), unit(np.subtract(scene["look"], scene["eye"])); r = unit(np.cross(f, (np.sin(scene.get("roll", 0)), np.cos(scene.get("roll", 0)), 0))); u = np.cross(r, f); k = np.tan(np.radians(scene["fov"]) / 2)
    image = np.empty((h, w, 3), np.float32); xs = ((np.arange(w) + 0.5) / w * 2 - 1) * k
    for y0 in range(0, h, 100):
        ys = (1 - (np.arange(y0, min(h, y0 + 100)) + 0.5) / h * 2) * k * h / w; d = f + xs[None, :, None] * r + ys[:, None, None] * u; d /= np.linalg.norm(d, axis=2)[..., None]
        image[y0 : y0 + 100] = trace(scene, eye, d.reshape(-1, 3), 2 * k / w).reshape(d.shape)
    image = image.reshape(H, ss, W, ss, 3).mean((1, 3)) * scene.get("exposure", 1)
    light = image.mean(2, keepdims=True); glow = nd.gaussian_filter(image * np.clip(1 - 0.9 / np.maximum(light, 1e-6), 0, 1), (W / 60, W / 60, 0)); image = image + 0.3 * glow
    y, x = np.mgrid[-1:1:H * 1j, -1:1:W * 1j]; image *= (1 - 0.42 * np.clip((x * x + y * y) / 2, 0, 1) ** 1.2)[..., None]
    image = image * (2.51 * image + 0.03) / (image * (2.43 * image + 0.59) + 0.14); image = np.clip(image, 0, 1) ** (1 / 2.2)
    image += nd.gaussian_filter(rng.standard_normal((H, W)), 0.6)[..., None] * 0.022
    Image.fromarray((np.clip(image, 0, 1) * 255).astype(np.uint8)).save(out)

def floor(s, x, z): return Plane(s, (x, 0, z), (1, 0, 0), (0, 0, 1))

def scene_set(*rows):
    rows = rows or ("abcdefghi", "jklmnopqr", "stuvwxyz")
    s = Surface(9.0, 5.6, 400, seams=(3.0, 1.87), cracks=5)
    s.paint(s.rect(0, 1.9, 9.0, 3.74), YELLOW, wear=0.10, scuff=0.28)
    s.paint(s.text(rows[0], 0.315, 1.45, 0.93) + s.text(rows[2], (9 - 0.93 * len(rows[2])) / 2, 5.18, 0.93), YELLOW, wear=0.06, scuff=0.28, drips=14)
    s.paint(s.text(rows[1], 0.315, 3.31, 0.93 * 9 / max(9, len(rows[1]))), BLACK, wear=0.06, scuff=0.1, drips=10)
    s.grime(0.42, streaks=0.5, low=0.35, rust=[(0.6, 0.47, 1.4), (8.4, 2.34, 1.3)])
    return flat(s)

def scene_capitals(): return scene_set("ABCDEFGHI", "JKLMNOPQR", "STUVWXYZ")

def scene_digits(): return scene_set("SECTOR 7", "0123456789", "No Entry!")

def scene_marks(): return scene_set(".,:;!?'\"“", "()[]{}<>/", "*#$%&@+=~")

def flat(s, **scene):
    """Looks straight at a wall 9 metres wide."""
    return dict(planes=[Plane(s, (-4.5, 5.6, 0), (1, 0, 0), (0, -1, 0))], eye=(0, 2.8, 9), look=(0, 2.8, 0), fov=51.5, ambient=(0.34, 0.37, 0.42),
        lights=[dict(at=(-6, 8.5, 3.0), color=(105, 98, 86), size=0.3)], haze=0.0, exposure=1.15) | scene

def scene_notice(*lines):
    s = Surface(9.0, 5.6, 400, seams=(3.0, 1.87), cracks=5); y = 0.3
    for i, line in enumerate(lines or ("DANGER", "keep clear")):
        cell = min(0.98, 8.3 / len(line)); x = (9 - cell * len(line)) / 2; base = y + 1.5 * cell
        if i == 0: s.paint(s.rect(0, 0, 9, base + 0.32), YELLOW, wear=0.10, scuff=0.28)
        s.paint(s.text(line, x, base, cell), YELLOW if i else BLACK, wear=0.025 if i else 0.06, scuff=0.12 if i else 0.1, drips=10); y = base + (0.32 if i == 0 else 0.26 * cell)
    s.grime(0.42, streaks=0.5, low=0.35, rust=[(0.5, 0.3, 1.4), (8.5, 2.3, 1.3)]); return flat(s)

def scene_code(path):
    s = Surface(9.0, 5.6, 400, seams=(3.0, 1.87), cracks=5)
    s.paint(s.rect(0.25, 0.25, 8.75, 5.35), BLACK, wear=0.07, scuff=0.1); s.paint(s.picture(path, 0.5, 0.5, 8.0), YELLOW, wear=0.02, scuff=0.14, drips=6)
    s.grime(0.4, streaks=0.5, low=0.35, rust=[(0.6, 0.47, 1.4), (8.4, 2.34, 1.3)]); return flat(s)

def scene_slow(ground="slow", sign="eleven"):
    s = Surface(9, 15, 230, seams=(4.5, 5), cracks=9, tone=0.2, holes=False)
    xx = (np.arange(s.shape[1]) / 230)[None]; lanes = np.exp(-((xx - 2.9) / 0.5) ** 2) + np.exp(-((xx - 4.5) / 0.5) ** 2) - 0.35
    s.paint(s.text(ground, 1.3, 11.6, 1.6, tall=2.4), YELLOW, wear=0.13, scuff=0.35, traffic=np.broadcast_to(lanes, s.shape))
    for x in (0.25, 8.05):
        s.paint(s.rect(x, 0, x + 0.7, 15), YELLOW, wear=0.12, scuff=0.35)
        t = s.polygons([([(x, y), (x + 0.7, y - 0.7), (x + 0.7, y - 0.25), (x, y + 0.45)], True) for y in np.arange(-0.5, 16.5, 0.9)]); s.paint(t, BLACK, wear=0.12, scuff=0.1)
    s.tyres([(2.7, 3.1, 0.3), (4.4, 4.5, 0.3), (3.5, 2.5, 0.24)], 0.72); s.grime(0.5); s.puddles(1.5)
    wall = Surface(9, 5, 180, seams=(3, 1.67), cracks=2, tone=0.22)
    wall.paint(wall.text(sign, 1.65, 3.0, 0.95), YELLOW, wear=0.09, scuff=0.3, drips=10); wall.grime(0.5, streaks=0.7, low=0.7)
    def panes(y, z):
        q = np.abs((z / 3.4) % 1 - 0.5); return (1 - smooth(q, 0.36, 0.365)) * smooth(y, 0.95, 0.97) * (1 - smooth(y, 4.3, 4.32)) * smooth(np.abs((z / 0.62) % 1 - 0.5), 0.02, 0.035) * smooth(np.abs((y / 0.93) % 1 - 0.5), 0.02, 0.035)
    def windows(p, l):
        t = (4.5 - p[:, 0]) / np.where(np.abs(l[:, 0]) < 1e-6, 1e-6, l[:, 0]); return (t > 0) * panes(p[:, 1] + l[:, 1] * t, p[:, 2] + l[:, 2] * t)
    left = Surface(15, 5, 150, seams=(3, 1.67), cracks=3, tone=0.22); left.paint(left.rect(0, 3.7, 15, 5), BLACK, wear=0.15, scuff=0.1); left.paint(left.rect(0, 3.55, 15, 3.75), YELLOW, wear=0.15, scuff=0.3); left.grime(0.5, streaks=0.7, low=0.7)
    right = Surface(15, 5, 110, seams=(3, 1.67), cracks=2, tone=0.2); right.grime(0.6, streaks=0.7, low=0.7)
    roof = Surface(9, 15, 80, seams=(3, 1.5), cracks=0, tone=0.12, holes=False)
    return dict(planes=[floor(s, -4.5, -11), Plane(wall, (-4.5, 5, -11), (1, 0, 0), (0, -1, 0)), Plane(left, (-4.5, 5, 4), (0, 0, -1), (0, -1, 0)), Plane(right, (4.5, 5, -11), (0, 0, 1), (0, -1, 0), glow=lambda a, b: (panes(5 - b, a - 11), (2.2, 2.1, 1.9)), solid=False), Plane(roof, (-4.5, 5, 4), (1, 0, 0), (0, 0, -1))],
        eye=(0.4, 2.35, 3.9), look=(-0.3, 0.7, -3.6), fov=74, roll=0.015, ambient=(0.27, 0.295, 0.34), lights=[dict(sun=(0.8, 0.46, -0.12), color=(2.3, 1.95, 1.45), mask=windows), dict(at=(0, 4.8, -7.5), color=(15, 16, 17), size=0.6)], haze=0.022, mist=(0.12, 0.12, 0.115), exposure=1.3)

def scene_bay(side="engage", end="load", lane="hold"):
    left = Surface(12, 4.2, 240, seams=(3, 1.4), cracks=5, tone=0.25)
    left.paint(left.rect(0, 1.0, 12, 3.1), YELLOW, wear=0.13, scuff=0.3)
    left.paint(left.text(side, 3.1, 2.62, 1.36), BLACK, wear=0.07, scuff=0.1, drips=12); left.paint(left.hazard(0, 3.82, 12, 4.2, 0.6), YELLOW, wear=0.28, scuff=0.4)
    left.grime(0.5, streaks=0.65, low=0.75, rust=[(0.6, 0.35, 1.5), (6.6, 0.35, 1.7), (11.4, 0.35, 1.4)])
    back = Surface(6, 4.2, 260, seams=(3, 1.4), cracks=2, tone=0.23)
    back.paint(back.rect(0.8, 0.7, 5.2, 4.2), BLACK, wear=0.12, scuff=0.1); back.paint(back.text(end, 1.08, 2.55, 0.96), YELLOW, wear=0.06, scuff=0.3, drips=8)
    back.paint(back.hazard(0.8, 3.3, 5.2, 3.8, 0.7), YELLOW, wear=0.16, scuff=0.4); back.grime(0.45, streaks=0.6, low=0.6)
    ground = Surface(6, 12, 230, seams=(3, 4), cracks=7, tone=0.17, holes=False)
    ground.paint(ground.rect(0.55, 0, 0.75, 12), YELLOW, wear=0.25, scuff=0.45); ground.paint(ground.rect(5.25, 0, 5.45, 12), YELLOW, wear=0.25, scuff=0.45)
    ground.paint(ground.text(lane, 1.32, 8.6, 0.84, tall=1.9), YELLOW, wear=0.09, scuff=0.35)
    ground.tyres([(2.1, 2.5, 0.26), (3.9, 4.0, 0.26)], 0.65); ground.grime(0.5); ground.puddles(1.35)
    right = Surface(12, 4.2, 150, seams=(3, 1.4), cracks=4, tone=0.22); right.grime(0.6, streaks=0.7, low=0.7)
    roof = Surface(6, 12, 90, seams=(3, 1.5), cracks=0, tone=0.15, holes=False)
    return dict(planes=[Plane(left, (-3, 4.2, 0), (0, 0, -1), (0, -1, 0)), Plane(back, (-3, 4.2, -12), (1, 0, 0), (0, -1, 0)), floor(ground, -3, -12), Plane(right, (3, 4.2, -12), (0, 0, 1), (0, -1, 0)), Plane(roof, (-3, 4.2, 0), (1, 0, 0), (0, 0, -1), glow=lambda a, b: ((np.abs(a - 3.4) < 0.11) * sum(np.abs(b - z) < 0.75 for z in (3.4, 7, 10.4)), (3.2, 3.0, 2.6)), solid=False)],
        eye=(2.2, 1.6, -0.2), look=(-1.3, 1.5, -6), fov=80, roll=-0.015, ambient=(0.13, 0.15, 0.18),
        lights=[dict(at=(0.4, 4.25, z), color=c, size=0.08) for z, c in ((-3.4, (14, 11.5, 8)), (-7, (3, 2.6, 2)), (-10.4, (13, 13.5, 14)))], haze=0.028, mist=(0.055, 0.06, 0.065), exposure=1.45)

def scene_nogo(near="no", far_side="go"):
    def side(word, seed):
        s = Surface(2.6, 2.6, 640, cracks=3, tone=0.27)
        s.paint(s.rect(0, 0.42, 2.6, 2.0), YELLOW, wear=0.15, scuff=0.3); s.paint(s.text(word, 0.13, 1.72, 1.17), BLACK, wear=0.11, scuff=0.1, drips=6)
        s.paint(s.hazard(0, 2.18, 2.6, 2.6, 0.5), YELLOW, wear=0.24, scuff=0.35); s.grime(0.45, streaks=0.6, low=0.8, rust=[(seed, 0.02, 1.6)]); return s
    c = np.sqrt(0.5) * 2.6; top = Surface(2.6, 2.6, 120, cracks=1); g = Surface(14, 14, 190, seams=(3.5, 3.5), cracks=10, tone=0.17, holes=False)
    g.tyres([(5, 3.2, 0.3), (10.4, 11.6, 0.3)], 0.6); g.grime(0.55); g.puddles(0.7)
    far = Surface(14, 6, 110, seams=(3.5, 1.5), cracks=4, tone=0.2); far.paint(far.rect(0, 4.6, 14, 5.3), YELLOW, wear=0.25, scuff=0.4); far.grime(0.6, streaks=0.8, low=0.7)
    return dict(planes=[Plane(side(near, 0.5), (-c, 2.6, -c), (1, 0, 1), (0, -1, 0)), Plane(side(far_side, 2.2), (0, 2.6, 0), (1, 0, -1), (0, -1, 0)), Plane(top, (-c, 2.6, -c), (1, 0, -1), (1, 0, 1)), floor(g, -7, -8), Plane(far, (-7, 6, -6.5), (1, 0, 0), (0, -1, 0))],
        eye=(-0.35, 1.15, 4.1), look=(0, 1.22, 0), fov=58, roll=0.02, ambient=(0.2, 0.23, 0.29), void=(0.05, 0.056, 0.064),
        lights=[dict(at=(-5.5, 5.5, 4.5), color=(88, 76, 58), size=0.5), dict(at=(5.5, 4, 2.0), color=(9, 12, 17), size=1)], haze=0.05, mist=(0.055, 0.062, 0.07), exposure=1.2)

def scene_weld(word="weld"):
    s = Surface(14.0, 4.4, 370, seams=(2.25, 2.2), cracks=9, tone=0.28)
    s.paint(s.rect(0, 1.5, 14, 3.95), WHITE, wear=0.2, scuff=0.3); s.paint(s.rect(0, 1.5, 14, 3.8), YELLOW, wear=0.2, scuff=0.2, thick=0.003)
    s.paint(s.text(word, 2.0, 3.35, 1.2), BLACK, wear=0.06, scuff=0.1, thick=0.0026, drips=6); s.grime(0.35, streaks=0.4, rust=[(2.7, 0.55, 1.9), (4.95, 0.55, 2.2)])
    return dict(planes=[Plane(s, (-4.5, 4.4, 0), (1, 0, 0), (0, -1, 0))], eye=(-2.5, 1.0, 2.45), look=(-0.75, 1.72, 0), fov=76, roll=0.05, ambient=(0.16, 0.18, 0.22),
        lights=[dict(at=(-4.6, 3.6, 1.2), color=(27, 24, 19), size=0.12), dict(at=(4.5, 1.6, 2.4), color=(8, 9, 11.5), size=0.5)], haze=0.0, exposure=1.35)

LETTERS = json.load(sys.stdin)
if __name__ == "__main__":
    name, out = sys.argv[1:3]; render(globals()[f"scene_{name}"](*sys.argv[4:]), out, float(sys.argv[3]) if len(sys.argv) > 3 else 1)
