# Theia

Theia is a monospaced coding family by Jeremy Banka with a weight axis, two
masters, and 724 glyphs. Most of them are built from components and anchors.
Its feature code has contextual alternates for programming ligatures, `ccmp`,
`locl`, and stylistic sets.

Its Greek is unfinished, so every Greek glyph but π is set not to export and
those characters fall back to another font. The glyphs and their Unicode
values stay in the source for when the lowercase is drawn.

The project was imported from Glyphs with
`create-font theia --from=Theia.glyphs`. It keeps the Glyphs-only data under
`interchange/glyphs-app/`, so `pnpm font export theia --glyphs=Theia.glyphs`
exports the current project with its updated license notice. That makes it the
repository's real-world round-trip and layout fixture.

## Using Theia

Theia is published to npm as `@librefonts/theia`, so an application depends
on an exact version of the font like any other package, and upgrades it the
same way. The package includes variable and static fonts, a stylesheet and a typed
description of the font:

```ts
import "@librefonts/theia/font.css"
import theia from "@librefonts/theia"

document.body.style.fontFamily = `${theia.family}, monospace`
```

- `@librefonts/theia/font.css` declares `@font-face` for the family "Theia"
  and loads one variable WOFF2 for weights 100 to 500. Its relative URL lets a
  bundler copy the font alongside the stylesheet.
- The default export describes the font: family, version, weight axis, named
  instances, layout features and vertical metrics. Its types are the literal
  values, so a weight outside the axis or a feature the font lacks fails to
  type-check.
- Use `@librefonts/theia/theia.woff2` for a custom web stylesheet.
- Install `@librefonts/theia/theia.otf` for the variable CFF2 desktop font.
- For a single weight, use a hinted static OTF such as
  `@librefonts/theia/static/Theia-Regular.otf`. The other styles are
  `Thin`, `ExtraLight`, `Light` and `Medium`. The import path stays the
  same when the version in the installed family name changes.

The variable OTF and WOFF2 share the same cubic outlines and hints.

The npm version is the font's version: the build writes it into the font
revision and version string, so the version in a lockfile is the version the
font reports.

## Building

Run `pnpm --filter @librefonts/theia build` from the repository root to
write the variable OTF and WOFF2, five static OTFs, the web stylesheet and typed metadata to
`dist/`. The standalone `pnpm font build theia` defaults to TrueType.

## Checks

Theia's package scripts are the model for font CI in this repository; see
[`fonts/README.md`](../README.md#a-font-as-a-package). `pnpm build` writes
`dist/`, `pnpm lint` checks the feature code, `pnpm test` compares the
specimens with the pages in `tests/__pdf_artifacts__`, and
`pnpm fontspector` fails on any FAIL diagnostic. After changing the font, run
`pnpm test` to redraw the specimens and commit the changed pages with them.

Theia's version is the `version` in `package.json`, so changesets bumps it
like any package in the workspace: add a changeset for `@librefonts/theia`,
then run `pnpm release:version`. The build derives the font revision, the
version string, and the unique ID from it. While Theia is in beta,
`versionInFamilyName` in `names.json` adds the version to the family, so
0.4.0 installs as "Theia 0.4.0" beside earlier releases.

## License

You may use Theia and its sources under either the
[Mozilla Public License 2.0](./LICENSE) or the
[SIL Open Font License 1.1](./OFL.txt). No Reserved Font Names are declared.
