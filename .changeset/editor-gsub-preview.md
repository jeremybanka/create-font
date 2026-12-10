---
"@create-font/target": minor
"@create-font/editor": minor
"create-font": patch
---

The editor's canvas shapes text with the font's compiled GSUB, so its
ligatures and contextual alternates match the built font. It had applied a
simplified list of rules that left out class-to-class replacements and any
rule matching more than 64 glyph sequences, so `->` and most of Theia's
operator ligatures never formed. `@create-font/target` exports `applyGsub`,
and the editor takes the layout as its `featureLayout` option.
