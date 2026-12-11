---
"@create-font/glyphs-app": patch
---

Glyphs import's Windows ascent also covers combining marks above: the
highest `top` anchor on an exported base, plus each exported mark that
attaches there, so a sequence such as k + U+0302 isn't clipped by renderers
that clip to `usWinAscent`, even when the font has no precomposed glyph for
it. Marks below and overlays aren't counted.
