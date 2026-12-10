---
"@create-font/theia": patch
---

Theia drops glyphs that no character or feature rule could reach: the
unused paren pair `parenleft.plbc` and `parenright.bcpr`, and the
equals-medial `less.mdeq` and `greater.mdeq`. `asciitilde.uthy` and
`less.slsh` stay in the source but no longer export. Shaping is unchanged.
