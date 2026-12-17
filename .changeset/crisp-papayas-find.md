---
"@librefonts/theia": minor
---

Theia now ships a hinted variable CFF2 OpenType font and a matching WOFF2.
The existing `font.css` import loads WOFF2. Replace direct imports of
`@librefonts/theia/theia.ttf` with `@librefonts/theia/theia.otf` for desktop
use or `@librefonts/theia/theia.woff2` for web use.
