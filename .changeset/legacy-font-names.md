---
"@create-font/states": minor
"@create-font/glyphs-app": minor
"@create-font/target": minor
"create-font": minor
---

Legacy font names follow the Regular/Italic/Bold/Bold Italic convention older applications use to link styles. Glyphs import puts any other default style in the legacy family, so Theia's Medium is family "Theia 0.3 Medium" with subfamily "Regular", while the typographic names keep "Theia 0.3" and "Medium". Glyphs export writes the typographic family to `familyName`. Builds warn about a legacy subfamily outside those four, and Workbench Sans is now family "Workbench Sans Text" with subfamily "Regular".
