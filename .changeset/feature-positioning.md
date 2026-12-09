---
"@create-font/target": minor
"@create-font/states": minor
"@create-font/source": minor
---

Feature code can position glyphs. `pos` rules compile to GPOS: single and pair adjustments (glyph, class, and `enum` pairs, with glyph pairs winning over class pairs), cursive attachment, mark-to-base, mark-to-ligature, and mark-to-mark through `markClass`, and contextual positioning with inline values or named lookups, including `ignore pos`. `anchorDef` and `valueRecordDef` work too. Device tables, variable values, and contour-point anchors are reported as unsupported. Glyphs files whose feature code positions glyphs, such as an automatic `cpsp`, now compile it instead of keeping it out of the build.
