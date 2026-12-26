---
"@create-font/target": patch
"create-font": patch
---

Hint variable fonts that have a middle master. `font build --hinting=auto` no longer fails with "CFF2 stem width outside the supported range" when two masters on one axis are both much lighter than the default.
