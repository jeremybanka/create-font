---
"@create-font/target": minor
"@create-font/states": minor
"@create-font/source": minor
"@create-font/glyphs-app": minor
"create-font": minor
---

`style.json` can set `isFixedPitch` and a PANOSE classification by name, from
the PANOSE 2.0 names for each family kind. Builds write them to `post` and
OS/2 (they were always zero), check that a monospaced PANOSE is fixed pitch,
and warn about glyphs whose width differs in a fixed-pitch font. Builds now
print the font validator's warnings. Glyphs import and export map them to
the `isFixedPitch` and `panose` parameters.

Theia is marked monospaced, and its two double-width glyphs, `ij` and the
Dutch `iacute_j.loclNLD` ligature, are removed: U+0133 falls back to another
font, and í j no longer join in Dutch text.
