---
"@create-font/theia": patch
---

Theia is marked monospaced, with PANOSE proportion "monospaced" and
`post.isFixedPitch` set. Its two double-width glyphs are replaced: `ij`
(U+0133) is removed and falls back to another font, and the Dutch íj
ligature is now `iacute` followed by a one-cell `jacute.loclNLD`, swapped in
by the same Dutch-only `locl` lookup.
