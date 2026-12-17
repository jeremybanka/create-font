---
"@create-font/target": patch
"@create-font/server": patch
"create-font": patch
---

Add opt-in stem and alignment hints to variable CFF2 builds with `font build --format=cff2 --hinting=auto` or `POST /api/build?format=cff2&hinting=auto`. Default builds and the editor preview stay unhinted.
