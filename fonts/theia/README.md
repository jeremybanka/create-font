# Theia

Theia is a monospaced coding family by Jeremy Banka with a weight axis, two
masters, and 719 glyphs. Most of them are built from components and anchors.
Its feature code has contextual alternates for programming ligatures, `ccmp`,
`locl`, and stylistic sets.

Its Greek is unfinished, so every Greek glyph but π is set not to export and
those characters fall back to another font. The glyphs and their Unicode
values stay in the source for when the lowercase is drawn.

The project was imported from Glyphs with
`create-font theia --from=Theia.glyphs`. It keeps the Glyphs-only data under
`interchange/glyphs-app/`, so `pnpm font export theia --glyphs=Theia.glyphs`
writes the original Glyphs file back byte for byte. That makes it the
repository's real-world round-trip and layout fixture.

From the repository root, build the variable TrueType font with
`pnpm font build theia`. The output is written to
`artifacts/theia/Theia040-Medium.ttf`.

Theia's version is the `version` in `package.json`, so changesets bumps it
like any package in the workspace: add a changeset for `@create-font/theia`,
then run `pnpm release:version`. The build derives the font revision, the
version string, and the unique ID from it. While Theia is in beta,
`versionInFamilyName` in `names.json` adds the version to the family, so
0.4.0 installs as "Theia 0.4.0" beside earlier releases.

Theia is licensed under the Mozilla Public License, version 2.0; see
`fonts/theia.MPL.txt`.
