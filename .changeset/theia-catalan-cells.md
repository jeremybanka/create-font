---
"@librefonts/theia": patch
---

Catalan `l·l` keeps a cell per character: it swaps only the middle dot for
`periodcentered.loclCAT`, raised to the height `ldot` gives it, instead of
merging `l·` into `ldot`. The ⇧⌥ ligature no longer exports, so `dlig` is
empty and Theia has no ligatures that squeeze two characters into one cell.
