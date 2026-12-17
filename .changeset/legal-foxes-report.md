---
"@librefonts/segnavia": patch
"@librefonts/theia": patch
---

The existing `font.css` import now loads smaller variable WOFF2 files. Each
style also exports a matching hinted CFF2 desktop font. Use the same filename
as the existing `.ttf` import with `.woff2` or `.otf`, including
`@librefonts/segnavia/segnavia-italic.otf`. TrueType imports still work.
