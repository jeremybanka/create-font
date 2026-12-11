---
"@create-font/target": minor
"@create-font/source": minor
"@create-font/states": minor
"@create-font/editor": minor
"create-font": patch
---

The editor's canvas and its live preview font use the font's compiled
layout, so their ligatures and contextual alternates match the built font.
Both had used a simplified list of rules that left out class-to-class
replacements and any rule matching more than 64 glyph sequences, so `->` and
most of Theia's operator ligatures never formed.

- `@create-font/target` adds `applyGsub`, which substitutes a glyph run with
  a layout's GSUB as HarfBuzz does (script before language, `rvrn` in its own
  stage, and mark classes from the run when GDEF has none), and `remapLayoutGlyphs`, which renumbers a
  layout's glyphs. It removes `withVariableFontSubstitutions`,
  `applySubstitutions`, `serializeGsub`, `FeatureSubstitution`, the
  `substitutions` font field and `serializeVariableFont`'s options; use
  `withVariableFontLayout`.
- `@create-font/source` removes `lowerFeaSubstitutions`,
  `FeatureSubstitutionIr` and the analysis's `ir`; use its `layout`.
- `@create-font/states` replaces `setFeatureSubstitutions` with
  `setFeatureLayout`, which takes the layout and the glyph ID for each of its
  glyph numbers.
- `@create-font/editor` replaces the `featureSubstitutions` option with
  `featureLayout`. The canvas resolves each run's Unicode script to its OpenType
  tags, such as `kana` for Hiragana and Katakana.
