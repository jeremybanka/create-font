# Theia 0.3

Theia is a monospaced coding family by Jeremy Banka with a weight axis, two
masters, and 717 glyphs. Most of them are built from components and anchors.
Its feature code has contextual alternates for programming ligatures, `ccmp`,
`locl`, and stylistic sets.

The project was imported from Glyphs with
`create-font theia --from=Theia.glyphs`. It keeps the Glyphs-only data under
`interchange/glyphs-app/`, so `pnpm font export theia --glyphs=Theia.glyphs`
writes the original Glyphs file back byte for byte. That makes it the
repository's real-world round-trip and layout fixture.

From the repository root, build the variable TrueType font with
`pnpm font build theia`. The output is written to
`artifacts/theia/Theia03-Medium.ttf`.

Theia is licensed under the Mozilla Public License, version 2.0; see
`fonts/theia.MPL.txt`.
