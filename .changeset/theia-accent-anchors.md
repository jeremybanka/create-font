---
"@create-font/theia": patch
---

Theia's lowercase accents sit higher, and accents over ascenders sit on the
stem. Every x-height letter now takes marks at 960 instead of 900 (a, i, c
and w, which were lower still at 860–864, now match the rest), and every
precomposed lowercase accent moves with its anchor: á â ä ã å ć ŵ and the
rest. On b d f h k l t the top anchor is centred on the ascending stem
instead of the letter, so ĥ, ĺ and combining marks such as ḃ ḋ ḱ sit over
the stem. The dots of i, į and j don't move.
