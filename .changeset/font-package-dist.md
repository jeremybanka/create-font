---
"create-font": minor
---

`font build` writes a font project's package: the font goes to the project's
own `dist/`, named after the project, with an `@font-face` stylesheet that
bundlers resolve and hash, and a typed description of the font's family,
version, axes, instances, features and metrics. Run inside a font project,
`font build` builds that project, so a font package's `build` script can be
`font build`. The source reader skips directories outside the source format,
such as `node_modules/` and `dist/`.
