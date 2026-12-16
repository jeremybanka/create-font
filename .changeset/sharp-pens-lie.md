---
"@create-font/target": patch
"@create-font/states": patch
"@create-font/server": patch
"create-font": patch
---

Build a variable OpenType font with `font build --format=cff2` or `POST /api/build?format=cff2`. The new cubic projection preserves Bézier handles through interpolation and exports an `.otf` with variable advances, named instances and OpenType layout. The default build still produces a variable TrueType font.
