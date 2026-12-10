---
"@create-font/target": minor
"@create-font/states": minor
"@create-font/source": minor
"@create-font/glyphs-app": minor
"create-font": minor
---

`style.json` can set `"monospaced": true` and a PANOSE classification by
name, from the PANOSE 2.0 names for each family kind. Builds write
`post.isFixedPitch` and the OS/2 PANOSE bytes from them (they were always
zero), fill in PANOSE's spacing digit for a monospaced font, and warn about
glyphs whose width differs. Builds now print the font validator's warnings.
Glyphs import and export map them to the `isFixedPitch` and `panose`
parameters.

Theia is marked monospaced, and its two double-width glyphs, `ij` and the
Dutch `iacute_j.loclNLD` ligature, are removed: U+0133 falls back to another
font, and í j no longer join in Dutch text.
