---
"@create-font/server": patch
"create-font": patch
---

Use `font build --format=woff2` or `POST /api/build?format=woff2` to generate a compressed variable webfont and its matching CFF2 OpenType file. The generated stylesheet loads the WOFF2 file. Both files honor the same hinting setting.
