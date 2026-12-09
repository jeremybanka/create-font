---
"@create-font/glyphs-app": minor
"@create-font/states": minor
"@create-font/source": minor
"create-font": minor
"@create-art/vector-geometry": patch
"@create-font/editor": patch
---

Round-trip Glyphs.app sources. Glyphs imports keep components and anchors as native per-layer data in editor source v6, and keep everything create-font does not model in a Glyphs interchange under `interchange/glyphs-app/`. The new `font export --glyphs=<file>` command writes the project back to Glyphs; an unchanged format 3 import exports byte for byte. Glyphs feature entries live in one sectioned `features/glyphs.fea` file when they compile, and formatting that file does not change the exported Glyphs code. Glyph sources gain an optional `category`: nonspacing marks compile with zero advance width, as Glyphs exports them. Open corners collapse only where every master recognizes them, so masters stay compatible, and `lowerInferredCorners` accepts an optional `accept` predicate for that.
