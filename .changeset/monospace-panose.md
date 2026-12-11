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
glyphs whose width differs, at the default or anywhere across the axes.
Builds now print the font validator's warnings. Glyphs import and export map
them to the `isFixedPitch` and `panose` parameters; on import, an all-zero
PANOSE beside `isFixedPitch` counts as unspecified, a conflicting spacing
digit gives way to monospaced with a warning, and a Latin Symbol PANOSE must
hold the two digits the specification fixes.
