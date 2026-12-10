---
"@create-font/states": minor
"@create-font/source": minor
"@create-font/glyphs-app": minor
"@create-font/editor": minor
"create-font": minor
---

Font metrics can set `typoAscender` and `typoDescender` apart from the design ascender and descender. Builds write them, with the line gap, to both `hhea` and the `OS/2` typographic fields; the editor's ascender and descender guides stay on the design values, and Font Info edits both. Glyphs import reads the `typoAscender`, `typoDescender`, and `typoLineGap` master parameters (reporting hhea or per-master values that differ), and export writes edited values to the `typo` and `hhea` parameters of every master. Theia now has matching line metrics of 1626, −448, and 474.
