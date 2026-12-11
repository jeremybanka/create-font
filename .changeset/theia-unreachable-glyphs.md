---
"@create-font/theia": patch
---

Theia drops glyphs that no character or feature rule could reach: the
unused paren pair `parenleft.plbc` and `parenright.bcpr`, the equals-medial
`less.mdeq` and `greater.mdeq`, `i.li`, a stray copy of `^`
(`asciicircum.001`), `less.slsh`, and `kcircumflex`, which no character maps
to and which k followed by a combining circumflex renders the same.
`asciitilde.uthy` stays in the source but no longer exports, and neither
does `caroncomb.alt`, the vertical caron that Ľ ď ľ ť are built from and
still show. Shaping is unchanged, and the Windows ascent still leaves room
for k followed by a combining accent.
