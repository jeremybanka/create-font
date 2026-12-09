---
"@create-font/target": minor
"@create-font/states": minor
"create-font": minor
---

Builds name every glyph in a format 2 `post` table, falling back to `glyph` plus the glyph index for a name that isn't a valid PostScript glyph name. `fvar` lists named instances in ascending coordinate order, and an instance without a PostScript name gets one: the font's own at the default location, otherwise the font's PostScript family prefix and the instance name, such as `Theia03-300`.
