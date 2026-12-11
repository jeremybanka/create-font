---
"@create-font/theia": patch
---

Theia's line gap is folded into its ascender and descender, which now centre
capitals in the line: 1796 / −752 with no gap, in both hhea and OS/2. The
default line height stays 1.475 em, the ascender now clears every accented
capital, and apps that place the line gap differently now agree. Text may
shift by about a pixel at some sizes. The Windows ascent is 1756, enough for h or k
with a combining grave, so renderers that clip to it don't cut accents off.
