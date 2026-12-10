---
"@create-font/theia": patch
---

Theia stops exporting its Greek, which has every capital but only ten
lowercase letters, and 27 lowercase letters and signs mapped to empty glyphs.
Those characters now fall back to another font instead of showing as blank
space. π still exports. The Greek glyphs and their Unicode values stay in the
source, and the automatic `ccmp` and `case` features drop their `tonos` rules
as Glyphs regenerates them.
