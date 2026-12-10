---
"@create-font/glyphs-app": minor
---

Glyphs export writes font-level edits back: kerning and kerning groups, the family name, units per em, version, vendor ID, lowest readable size, underline, the default master's vertical metrics and overshoots, axis names and tags, master names and locations, and instances. Fields import derives rather than reads keep Glyphs' values, and export names each one that changed instead of a general warning.
