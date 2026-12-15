---
"@create-font/glyphs-app": patch
"@create-font/source": patch
"@create-font/states": patch
"@create-font/target": patch
"@librefonts/brahmin": patch
"@librefonts/brahmin-italic": patch
"@librefonts/theia": patch
"create-font": patch
---

Font builds preserve optional copyright, designer, description and license
metadata from `names.json` and Glyphs. Theia and both Brahmin styles now
display this information in font viewers, including the choice of OFL 1.1
or MPL 2.0.
