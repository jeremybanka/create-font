---
"@librefonts/segnavia": minor
---

Segnavia now ships hinted variable CFF2 OpenType and WOFF2 files for both
styles. The existing `font.css` import loads WOFF2. Replace direct imports of
`segnavia.ttf` and `segnavia-italic.ttf` with the same filenames ending in
`.otf` for desktop use or `.woff2` for web use. Both editions of the field
manual now use the CFF2 fonts.
