---
"@create-font/theia": minor
---

Theia stops exporting its unfinished Greek, so 72 characters now fall back
to another font. 45 of them were drawn and change how existing text looks:
every capital (Α–Ω, with Ϊ Ϋ and the tonos capitals Ά Έ Ή Ί Ό Ύ Ώ), the nine
lowercase letters α ε θ ι κ λ ρ ς ί, and the Greek question mark, ano
teleia and tonos. The other 27 (such as β γ δ ω and the accented lowercase)
mapped to empty glyphs and showed as blank space. π still exports. The Greek
glyphs and their Unicode values stay in the source, and the automatic `ccmp`
and `case` features drop their `tonos` rules as Glyphs regenerates them.
