---
"@create-font/source": minor
"@create-font/glyphs-app": minor
"@create-font/server": minor
"create-font": minor
---

Projects not imported from Glyphs get Glyphs' automatic features. Builds, `check`, the feature language server, and the editor generate `liga`, `ss01`–`ss20`, `smcp`, `locl`, `frac`, `aalt`, and the rest from glyph names at every compile and compile them ahead of the project's own feature files. A feature or class the project defines itself replaces its generated version, as a manual feature does in Glyphs. Nothing is written to the project. Feature analysis accepts a `prelude` of files compiled before the entries, and `feaProjectDefinitions` lists what a project's feature files define.
