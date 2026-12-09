---
"@create-font/glyphs-app": minor
"@create-font/server": minor
"create-font": minor
---

Glyphs imports now store what automatic feature generation reads about each glyph instead of fingerprints of the generated code, so a newer create-font that generates slightly different code keeps Glyphs' automatic code until the glyphs themselves change. The new `GET /api/source/features/compiled` route returns feature files as builds compile them, with automatic code regenerated, and the editor preview shapes text with it.
