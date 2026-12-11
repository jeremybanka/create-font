---
"@create-font/theia": minor
---

Theia drops ĳ (U+0133), which earlier versions drew as a double-width
glyph: text using that character now falls back to another font. Theia is
marked monospaced, with PANOSE proportion "monospaced" and
`post.isFixedPitch` set. Its other double-width glyph is replaced: the Dutch íj
ligature is now `iacute` followed by a one-cell `jacute.loclNLD`, swapped in
by the same Dutch-only `locl` lookup.
