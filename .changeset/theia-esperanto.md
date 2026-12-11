---
"@create-font/theia": patch
---

Theia now covers Esperanto. Ĉ ĉ Ĥ ĥ Ŭ ŭ were missing, so those letters fell
back to another font. They are built from the base letters and the existing
circumflex and breve at the letters' anchors, so each matches the same letter
with a combining mark and sits beside Ĝ ĝ Ĵ ĵ Ŝ ŝ. ĉ takes c's Medium shift,
as ć and č do, and ĥ's circumflex sits over the ascender at ĺ's height. ĥ reaches 1769,
within the 1772 Windows ascent that combining accents over the ascenders
already need.
