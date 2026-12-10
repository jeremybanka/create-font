---
"@create-font/states": minor
"@create-font/source": minor
"@create-font/glyphs-app": minor
"@create-font/editor": minor
---

Glyphs metrics keys are native. Glyph and master-layer keys import from Glyphs (`metricLeft`, `metricRight`, `metricWidth`, and format 2's names), are stored in project files, are edited in the glyph inspector, and export back. "Update glyph" and "Update all" apply them as Glyphs does, references first, and report keys they cannot evaluate. Glyphs export also no longer mistakes reordered font info for an edit.
