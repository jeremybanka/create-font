---
"@create-font/target": patch
"create-font": patch
"@create-font/server": patch
"@librefonts/segnavia": patch
"@librefonts/theia": patch
"@librefonts/manufab": patch
---

Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.
