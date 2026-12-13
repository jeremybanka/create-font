---
"@create-art/source-format": patch
"@create-font/source": patch
---

Canonical formatting keeps a package manifest's member order. Node and
TypeScript take the first matching condition in `exports`, so sorting
`default` ahead of `types` broke type resolution. Source units are formatted
under their own paths, so the editor writes a font's `package.json` in the
form `source-format check` accepts.
