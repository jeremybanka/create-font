---
"@create-font/states": minor
"@create-font/source": minor
"@create-font/glyphs-app": minor
"@create-font/editor": minor
"create-font": minor
---

A font can take its version from a `package.json` beside its source, so changesets and other npm release tools can bump it. The version is semver, such as `0.4.0`; builds derive `head.fontRevision` from it as minor × 10 + patch in three decimals (0.4.0 is 0.040, 1.12.3 is 1.123), write the version string as `Version 0.040; 0.4.0`, and build the unique ID from it, so `metadata.json` and `names.json` leave those fields out. `"versionInFamilyName": true` in `names.json` adds the version to the family names: Theia 0.4.0 builds as family "Theia 0.4.0" with PostScript name `Theia040-Medium`. Glyphs export keeps both settings in the font's `userData`, and `create-font --from` writes the font's `package.json` when the Glyphs file has a version. Font Info shows the version instead of the fields it sets.
