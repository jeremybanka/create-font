# @create-font/source

## 0.3.6

### Patch Changes

- Updated dependencies [c260f5b]
  - @create-art/source-format@0.2.23

## 0.3.5

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.
- Updated dependencies [9d8921e]
  - @create-font/states@0.8.5

## 0.3.4

### Patch Changes

- @create-font/states@0.8.4

## 0.3.3

### Patch Changes

- @create-font/states@0.8.3

## 0.3.2

### Patch Changes

- 180c303: Preserve Glyphs alignment zones and stem widths and use these design settings in hinted CFF2 builds. Interpolate zone positions and depths across weights.
- Updated dependencies [180c303]
- Updated dependencies [8352a64]
- Updated dependencies [0106ba9]
  - @create-font/states@0.8.2

## 0.3.1

### Patch Changes

- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.
- Updated dependencies [4a060cb]
- Updated dependencies [e55e581]
  - @create-font/states@0.8.1
  - @create-art/source-format@0.2.22

## 0.3.0

### Minor Changes

- ee36ab7: Axes can carry a `userMap` of design coordinates and the user values they appear as. With one, an axis's range and every master and instance location stay in design coordinates, such as stem widths. Builds write the user values to `fvar` and derive `avar` from the map, the editor's preview applies the same mapping, and Glyphs import and export read and write the map as Axis Location parameters on masters and instances. Theia's weight axis keeps its masters at stems 30 and 140 and now appears as weights 100–500, with a weight class of 500.
- 88930ee: The editor's canvas and its live preview font use the font's compiled
  layout, so their ligatures and contextual alternates match the built font.
  Both had used a simplified list of rules that left out class-to-class
  replacements and any rule matching more than 64 glyph sequences, so `->` and
  most of Theia's operator ligatures never formed.

  - `@create-font/target` adds `applyGsub`, which substitutes a glyph run with
    a layout's GSUB as HarfBuzz does (script before language, `rvrn` in its own
    stage, and mark classes from the run when GDEF has none), and `remapLayoutGlyphs`, which renumbers a
    layout's glyphs. It removes `withVariableFontSubstitutions`,
    `applySubstitutions`, `serializeGsub`, `FeatureSubstitution`, the
    `substitutions` font field and `serializeVariableFont`'s options; use
    `withVariableFontLayout`.
  - `@create-font/source` removes `lowerFeaSubstitutions`,
    `FeatureSubstitutionIr` and the analysis's `ir`; use its `layout`.
  - `@create-font/states` replaces `setFeatureSubstitutions` with
    `setFeatureLayout`, which takes the layout and the glyph ID for each of its
    glyph numbers.
  - `@create-font/editor` replaces the `featureSubstitutions` option with
    `featureLayout`. The canvas resolves each run's Unicode script to its OpenType
    tags, such as `kana` for Hiragana and Katakana.
- 8d95d93: Feature code can position glyphs. `pos` rules compile to GPOS: single and pair adjustments (glyph, class, and `enum` pairs, with glyph pairs winning over class pairs), cursive attachment, mark-to-base, mark-to-ligature, and mark-to-mark through `markClass`, and contextual positioning with inline values or named lookups, including `ignore pos`. `anchorDef` and `valueRecordDef` work too. Device tables, variable values, and contour-point anchors are reported as unsupported. Glyphs files whose feature code positions glyphs, such as an automatic `cpsp`, now compile it instead of keeping it out of the build.
- 89ec9e6: A font's source is now an npm package: its version is the `version` in its `package.json`, so changesets and other npm release tools can bump it. `metadata.json` is gone (source version 2), and complete editor documents are version 7, without a `metadata` object; older documents are rejected with a pointer to the migration steps in the source README. The version is semver, such as `0.4.0`; builds derive `head.fontRevision` from it as minor × 10 + patch in three decimals (0.4.0 is 0.040, 1.12.3 is 1.123), the version string `Version 0.040; 0.4.0`, and the unique ID, so `names.json` no longer has `version` or `uniqueId`. `unitsPerEm` and `lowestPpem` moved to `metrics.json` and `vendorId` to `names.json`. `create-font.json` holds the font's `createdAt`, written once when the project is created or imported (from Glyphs' `date`), which becomes `head.created`. createdAt is read and written with `Temporal` from `@js-temporal/polyfill`, so it also works where there is no native `Temporal`, such as Bun; `createdAtOf` takes a `Temporal.Instant` or a `Date` and returns a branded `ISO8601` string, and `parseCreatedAt` accepts only a time written exactly, to the second. Builds take `head.modified` from the last commit to the font's directory, found with simple-git; when git can't tell (a shallow clone, no repository, or no commit yet), the build warns and uses `createdAt`. Successful build results carry these `warnings`; the target adds `withFontTimestamps` for this. `"versionInFamilyName": true` in `names.json` adds the version to the family names: Theia 0.4.0 builds as family "Theia 0.4.0" with PostScript name `Theia040-Medium`; minor and patch take three digits there after any nonzero major, so 1.20.0 (`1200`) and 12.0.0 (`12000`) stay apart.

  Glyphs import reads Glyphs' version as semver (1.023 is 1.2.3) and keeps a prerelease version and `versionInFamilyName` in the font's `userData`. `create-font` writes a `package.json` for new and imported fonts, and Font Info shows the version read-only.

  Version 1 projects no longer load; the `@create-font/source` README describes how to migrate one by hand.
- 8d95d93: Round-trip Glyphs.app sources. Glyphs imports keep components and anchors as native per-layer data in editor source v6, and keep everything create-font does not model in a Glyphs interchange under `interchange/glyphs-app/`. The new `font export --glyphs=<file>` command writes the project back to Glyphs; an unchanged format 3 import exports byte for byte. Glyphs feature entries live in one sectioned `features/glyphs.fea` file when they compile, and formatting that file does not change the exported Glyphs code. Glyph sources gain an optional `category`: nonspacing marks compile with zero advance width, as Glyphs exports them. Open corners collapse only where every master recognizes them, so masters stay compatible, and `lowerInferredCorners` accepts an optional `accept` predicate for that.
- 8d95d93: Kerning keeps groups and per-master values. Glyphs carry `kerningGroups` (`left`, `right`), a kerning pair's side may name a group as `@name`, and a pair has either one `value` or per-master `values`. Builds resolve the most specific pair at each master and compile variable `kern` values; the editor previews kerning at the preview location, and the kerning tile edits the pair that applies, at the active master when the pair is per master. Glyphs imports keep `kernLeft`/`kernRight` groups and every master's kerning instead of expanding the default master to glyph pairs.
- 8d95d93: Glyphs metrics keys are native. Glyph and master-layer keys import from Glyphs (`metricLeft`, `metricRight`, `metricWidth`, and format 2's names), are stored in project files, are edited in the glyph inspector, and export back. "Update glyph" and "Update all" apply them as Glyphs does, references first, and report keys they cannot evaluate. Glyphs export also no longer mistakes reordered font info for an edit.
- 1468f9a: `style.json` can set `"monospaced": true` and a PANOSE classification by
  name, from the PANOSE 2.0 names for each family kind. Builds write
  `post.isFixedPitch` and the OS/2 PANOSE bytes from them (they were always
  zero), fill in PANOSE's spacing digit for a monospaced font, and warn about
  glyphs whose width differs, at the default or anywhere across the axes.
  Builds now print the font validator's warnings. Glyphs import and export map
  them to the `isFixedPitch` and `panose` parameters; on import, an all-zero
  PANOSE beside `isFixedPitch` counts as unspecified, a conflicting spacing
  digit gives way to monospaced with a warning, and a Latin Symbol PANOSE must
  hold the two digits the specification fixes.
- 8d95d93: Projects not imported from Glyphs get Glyphs' automatic features. Builds, `check`, the feature language server, and the editor generate `liga`, `ss01`–`ss20`, `smcp`, `locl`, `frac`, `aalt`, and the rest from glyph names at every compile and compile them ahead of the project's own feature files. A feature or class the project defines itself replaces its generated version, as a manual feature does in Glyphs. Nothing is written to the project. Feature analysis accepts a `prelude` of files compiled before the entries, and `feaProjectDefinitions` lists what a project's feature files define.
- 8d95d93: Compile OpenType layout the way Glyphs exports it. Feature code compiles with feaLib's semantics: named and inline glyph classes, multi-glyph rules, one lookup per feature block split where the type or flags change, `lookupflag` with mark filtering sets, named lookups, `languagesystem`, `script`, and `language`, and `aalt`. Builds add `mark` and `mkmk` positioning from anchors propagated through components, with positions that vary across masters, and a `GDEF` that classes glyphs from their category, anchors, and names. `withVariableFontLayout` attaches an `OpenTypeLayout` to a validated font, and the serializer emits `GSUB`, `GPOS`, and `GDEF` from it, using Extension lookups when offsets overflow. Glyphs imports now regenerate the entries Glyphs marks automatic from the current glyphs at build, validation, and export, keeping Glyphs' own code while the glyph set still produces it.
- 31aba2d: Font metrics can set `typoAscender` and `typoDescender` apart from the design ascender and descender. Builds write them, with the line gap, to both `hhea` and the `OS/2` typographic fields; the editor's ascender and descender guides stay on the design values, and Font Info edits both. Glyphs import reads the `typoAscender`, `typoDescender`, and `typoLineGap` master parameters (reporting hhea or per-master values that differ), and export writes edited values to the `typo` and `hhea` parameters of every master.

### Patch Changes

- f81b4e0: Canonical formatting keeps a package manifest's member order. Node and
  TypeScript take the first matching condition in `exports`, so sorting
  `default` ahead of `types` broke type resolution. Source units are formatted
  under their own paths, so the editor writes a font's `package.json` in the
  form `source-format check` accepts.
- Updated dependencies [ee36ab7]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [88930ee]
- Updated dependencies [8d95d93]
- Updated dependencies [89ec9e6]
- Updated dependencies [0fef293]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [55c8d79]
- Updated dependencies [8d95d93]
- Updated dependencies [1468f9a]
- Updated dependencies [8d95d93]
- Updated dependencies [f81b4e0]
- Updated dependencies [cd1dd28]
- Updated dependencies [d4cec13]
- Updated dependencies [31aba2d]
  - @create-font/states@0.8.0
  - @create-art/source-format@0.2.21

## 0.2.33

### Patch Changes

- Updated dependencies [2e9c8da]
  - @create-art/source-format@0.2.20

## 0.2.32

### Patch Changes

- Updated dependencies [c4c2954]
  - @create-art/source-format@0.2.19

## 0.2.31

### Patch Changes

- Updated dependencies [8305d8a]
  - @create-art/source-format@0.2.18

## 0.2.30

### Patch Changes

- @create-font/states@0.7.4

## 0.2.29

### Patch Changes

- Updated dependencies [f198ec4]
  - @create-art/source-format@0.2.17

## 0.2.28

### Patch Changes

- Updated dependencies [d1886b0]
  - @create-art/source-format@0.2.16

## 0.2.27

### Patch Changes

- Updated dependencies [ee495d0]
  - @create-art/source-format@0.2.15

## 0.2.26

### Patch Changes

- Updated dependencies [4170dc3]
  - @create-font/states@0.7.3

## 0.2.25

### Patch Changes

- Updated dependencies [6e58f16]
  - @create-art/source-format@0.2.14

## 0.2.24

### Patch Changes

- Updated dependencies [6d7f6a7]
  - @create-art/source-format@0.2.13

## 0.2.23

### Patch Changes

- Updated dependencies [a760670]
  - @create-art/source-format@0.2.12

## 0.2.22

### Patch Changes

- Updated dependencies [0af0a7e]
  - @create-art/source-format@0.2.11

## 0.2.21

### Patch Changes

- Updated dependencies [dec6f2b]
  - @create-art/source-format@0.2.10

## 0.2.20

### Patch Changes

- Updated dependencies [07fd260]
  - @create-art/source-format@0.2.9

## 0.2.19

### Patch Changes

- Updated dependencies [1b29078]
  - @create-art/source-format@0.2.8

## 0.2.18

### Patch Changes

- Updated dependencies [5361432]
  - @create-art/source-format@0.2.7

## 0.2.17

### Patch Changes

- Updated dependencies [ea25f19]
  - @create-art/source-format@0.2.6
  - @create-font/states@0.7.2

## 0.2.16

### Patch Changes

- Updated dependencies [c4f9719]
  - @create-art/source-format@0.2.5

## 0.2.15

### Patch Changes

- Updated dependencies [33c891f]
  - @create-art/source-format@0.2.4

## 0.2.14

### Patch Changes

- Updated dependencies [0394bb1]
  - @create-art/source-format@0.2.3

## 0.2.13

### Patch Changes

- Updated dependencies [31b7b49]
  - @create-art/source-format@0.2.2

## 0.2.12

### Patch Changes

- Updated dependencies [20375fa]
  - @create-art/source-format@0.2.1

## 0.2.11

### Patch Changes

- Updated dependencies [1032c7c]
  - @create-art/source-format@0.2.0

## 0.2.10

### Patch Changes

- e56860f: Add durable circular and squircle corner profiles with shared inset controls,
  deterministic lowering, safe adjacent-corner clamping, accessible numeric
  editing, undoable multi-master font edits, and output/compiler parity.
- Updated dependencies [e56860f]
- Updated dependencies [f99d64d]
  - @create-font/states@0.7.1

## 0.2.9

### Patch Changes

- Updated dependencies [27b8d85]
  - @create-font/states@0.7.0

## 0.2.8

### Patch Changes

- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- Updated dependencies [8188be2]
- Updated dependencies [c852f02]
  - @create-font/fea-rs-wasm@0.1.2
  - @create-art/source-format@0.1.2
  - @create-font/states@0.6.8

## 0.2.7

### Patch Changes

- 0d59cb3: Format canonical create-font and create-design source with the pinned,
  published dprint contract before hashing and persistence, and expose matching
  `create-source-format` fmt/check workflows for users, editors, and CI.
- Updated dependencies [c5b4ace]
- Updated dependencies [0d59cb3]
- Updated dependencies [76d6aa0]
  - @create-font/states@0.6.7
  - @create-art/source-format@0.1.1

## 0.2.6

### Patch Changes

- aa926b7: Add shared Adobe feature analysis, checking CLI, language server, and bundled VS Code extension
- 1856b23: Replace the transitional TypeScript Adobe feature parser with upstream fea-rs through shared WebAssembly bindings in Node and browser consumers.
- Updated dependencies [1856b23]
- Updated dependencies [13eda7d]
  - @create-font/fea-rs-wasm@0.1.1
  - @create-font/states@0.6.6

## 0.2.5

### Patch Changes

- @create-font/states@0.6.5

## 0.2.4

### Patch Changes

- Updated dependencies [475f2f7]
  - @create-font/states@0.6.4

## 0.2.3

### Patch Changes

- e610e37: Add persisted glyph measuring rules, derived one-dimensional form and counterform measures, and the Rule canvas tool.
- Updated dependencies [6601452]
- Updated dependencies [e610e37]
  - @create-font/states@0.6.3

## 0.2.2

### Patch Changes

- 5ff7ace: Add persisted pair kerning, canvas editing controls, and conventional GPOS Pair Adjustment compilation.
- 04000ab: Compile Adobe feature sources into GSUB tables and apply enabled substitutions in the Canvas preview.
- Updated dependencies [5ff7ace]
- Updated dependencies [f87a70c]
- Updated dependencies [04000ab]
  - @create-font/states@0.6.2

## 0.2.1

### Patch Changes

- @create-font/states@0.6.1

## 0.2.0

### Minor Changes

- 9f0fe7d: Store outlines independently per master, migrate v3/v4 shared topology to the
  v5 source model, validate interpolation compatibility explicitly, preserve
  authored paths during export, and add master comparison plus path-order tools.

### Patch Changes

- Updated dependencies [9f0fe7d]
  - @create-font/states@0.6.0

## 0.1.4

### Patch Changes

- Updated dependencies [b64038b]
- Updated dependencies [829bcd6]
- Updated dependencies [a325bed]
- Updated dependencies [7dfefd2]
- Updated dependencies [585a2af]
  - @create-font/states@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [7c44ab6]
- Updated dependencies [d2446a5]
  - @create-font/states@0.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [f51bcf5]
- Updated dependencies [0de6bd8]
  - @create-font/states@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [4541636]
- Updated dependencies [4541636]
- Updated dependencies [4541636]
  - @create-font/states@0.2.0

## 0.1.0

### Minor Changes

- 2abe981: Add configurable per-metric overshoot zones and a shared vertical-metric model
  for source round trips, canvas guides, snapping, and node alignment halos.

### Patch Changes

- Updated dependencies [2abe981]
- Updated dependencies [2abe981]
  - @create-font/states@0.1.0
