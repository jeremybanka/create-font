# create-font

## 0.4.6

### Patch Changes

- Updated dependencies [c260f5b]
  - @create-art/source-format@0.2.23
  - @create-font/source@0.3.6
  - @create-font/glyphs-app@0.1.6

## 0.4.5

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.
- 17c3797: Show the active face’s slant on the glyph canvas. Compare component centers and measure the lean between selected nodes or pairs of stroke edges.
- Updated dependencies [9d8921e]
- Updated dependencies [17c3797]
  - @create-font/target@0.1.5
  - @create-font/states@0.8.5
  - @create-font/source@0.3.5
  - @create-font/editor@0.10.5
  - @create-font/glyphs-app@0.1.5

## 0.4.4

### Patch Changes

- 1a4fdc4: Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.
- Updated dependencies [1a4fdc4]
  - @create-font/target@0.1.4
  - @create-font/server@0.3.3
  - @create-font/editor@0.10.4
  - @create-font/states@0.8.4
  - @create-font/glyphs-app@0.1.4
  - @create-font/source@0.3.4

## 0.4.3

### Patch Changes

- 7ab5337: Export all named styles as static OpenType/CFF fonts with `font build --format=otf`. Select one style with `--instance` or enable automatic CFF hints with `--hinting=auto`.
- Updated dependencies [7ab5337]
  - @create-font/server@0.3.2
  - @create-font/target@0.1.3
  - @create-font/states@0.8.3
  - @create-font/editor@0.10.3
  - @create-font/glyphs-app@0.1.3
  - @create-font/source@0.3.3

## 0.4.2

### Patch Changes

- 8352a64: Trim open corners with a short return when the overshoot lines up with the
  adjacent straight edge. This removes the spur on the left of Manufab’s 4.
- 180c303: Add opt-in stem and alignment hints to variable CFF2 builds with `font build --format=cff2 --hinting=auto` or `POST /api/build?format=cff2&hinting=auto`. Default builds and the editor preview stay unhinted.
- e01664a: Preview pixel coverage beneath the editable glyph outline. Adjust pixels per em and the horizontal offset from the Canvas toolbar to inspect stems and counters at small sizes.
- e3bf292: Use `font build --format=woff2` or `POST /api/build?format=woff2` to generate a compressed variable webfont and its matching CFF2 OpenType file. The generated stylesheet loads the WOFF2 file. Both files honor the same hinting setting.
- 0106ba9: Build a variable OpenType font with `font build --format=cff2` or `POST /api/build?format=cff2`. The new cubic projection preserves Bézier handles through interpolation and exports an `.otf` with variable advances, named instances and OpenType layout. The default build still produces a variable TrueType font.
- Updated dependencies [180c303]
- Updated dependencies [8352a64]
- Updated dependencies [180c303]
- Updated dependencies [e01664a]
- Updated dependencies [e3bf292]
- Updated dependencies [0106ba9]
  - @create-font/target@0.1.2
  - @create-font/states@0.8.2
  - @create-font/source@0.3.2
  - @create-font/glyphs-app@0.1.2
  - @create-font/editor@0.10.2
  - @create-font/server@0.3.1

## 0.4.1

### Patch Changes

- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.
- Updated dependencies [4a060cb]
- Updated dependencies [f4e7f56]
- Updated dependencies [e55e581]
  - @create-font/glyphs-app@0.1.1
  - @create-font/source@0.3.1
  - @create-font/states@0.8.1
  - @create-font/target@0.1.1
  - @create-art/source-format@0.2.22
  - @create-font/editor@0.10.1

## 0.4.0

### Minor Changes

- 8d95d93: Glyphs imports now store what automatic feature generation reads about each glyph instead of fingerprints of the generated code, so a newer create-font that generates slightly different code keeps Glyphs' automatic code until the glyphs themselves change. The new `GET /api/source/features/compiled` route returns feature files as builds compile them, with automatic code regenerated, and the editor preview shapes text with it.
- ee36ab7: Axes can carry a `userMap` of design coordinates and the user values they appear as. With one, an axis's range and every master and instance location stay in design coordinates, such as stem widths. Builds write the user values to `fvar` and derive `avar` from the map, the editor's preview applies the same mapping, and Glyphs import and export read and write the map as Axis Location parameters on masters and instances. Theia's weight axis keeps its masters at stems 30 and 140 and now appears as weights 100–500, with a weight class of 500.
- f81b4e0: `font build` writes a font project's package: the font goes to the project's
  own `dist/`, named after the project, with an `@font-face` stylesheet that
  bundlers resolve and hash, and a typed description of the font's family,
  version, axes, instances, features and metrics. Run inside a font project,
  `font build` builds that project, so a font package's `build` script can be
  `font build`. The source reader skips directories outside the source format,
  such as `node_modules/` and `dist/`.
- 89ec9e6: A font's source is now an npm package: its version is the `version` in its `package.json`, so changesets and other npm release tools can bump it. `metadata.json` is gone (source version 2), and complete editor documents are version 7, without a `metadata` object; older documents are rejected with a pointer to the migration steps in the source README. The version is semver, such as `0.4.0`; builds derive `head.fontRevision` from it as minor × 10 + patch in three decimals (0.4.0 is 0.040, 1.12.3 is 1.123), the version string `Version 0.040; 0.4.0`, and the unique ID, so `names.json` no longer has `version` or `uniqueId`. `unitsPerEm` and `lowestPpem` moved to `metrics.json` and `vendorId` to `names.json`. `create-font.json` holds the font's `createdAt`, written once when the project is created or imported (from Glyphs' `date`), which becomes `head.created`. createdAt is read and written with `Temporal` from `@js-temporal/polyfill`, so it also works where there is no native `Temporal`, such as Bun; `createdAtOf` takes a `Temporal.Instant` or a `Date` and returns a branded `ISO8601` string, and `parseCreatedAt` accepts only a time written exactly, to the second. Builds take `head.modified` from the last commit to the font's directory, found with simple-git; when git can't tell (a shallow clone, no repository, or no commit yet), the build warns and uses `createdAt`. Successful build results carry these `warnings`; the target adds `withFontTimestamps` for this. `"versionInFamilyName": true` in `names.json` adds the version to the family names: Theia 0.4.0 builds as family "Theia 0.4.0" with PostScript name `Theia040-Medium`; minor and patch take three digits there after any nonzero major, so 1.20.0 (`1200`) and 12.0.0 (`12000`) stay apart.

  Glyphs import reads Glyphs' version as semver (1.023 is 1.2.3) and keeps a prerelease version and `versionInFamilyName` in the font's `userData`. `create-font` writes a `package.json` for new and imported fonts, and Font Info shows the version read-only.

  Version 1 projects no longer load; the `@create-font/source` README describes how to migrate one by hand.
- cd1dd28: `create-font/specimen` renders a font project's standard specimens as PDFs: a
  Wikipedia-style typeface specimen in the developer's theme color and word, the pangram
  "The five boxing wizards jump quickly." at each named instance, the NATO
  phonetic alphabet, Rackham's translation of the Cicero passage behind Lorem
  ipsum, and every glyph at each end of every axis, all drawn from the compiled
  font at each location. The same font always renders the same bytes, so a
  font package can check its specimens in and fail CI when they are out of
  date.
- 0fef293: Builds name every glyph in a format 2 `post` table, falling back to `glyph` plus the glyph index for a name that isn't a valid PostScript glyph name. `fvar` lists named instances in ascending coordinate order, and an instance without a PostScript name gets one: the font's own at the default location, otherwise the font's PostScript family prefix and the instance name, such as `Theia03-300`.
- 8d95d93: Round-trip Glyphs.app sources. Glyphs imports keep components and anchors as native per-layer data in editor source v6, and keep everything create-font does not model in a Glyphs interchange under `interchange/glyphs-app/`. The new `font export --glyphs=<file>` command writes the project back to Glyphs; an unchanged format 3 import exports byte for byte. Glyphs feature entries live in one sectioned `features/glyphs.fea` file when they compile, and formatting that file does not change the exported Glyphs code. Glyph sources gain an optional `category`: nonspacing marks compile with zero advance width, as Glyphs exports them. Open corners collapse only where every master recognizes them, so masters stay compatible, and `lowerInferredCorners` accepts an optional `accept` predicate for that.
- 55c8d79: Legacy font names follow the Regular/Italic/Bold/Bold Italic convention older applications use to link styles. Glyphs import puts any other default style in the legacy family, so Theia's Medium is family "Theia 0.3 Medium" with subfamily "Regular", while the typographic names keep "Theia 0.3" and "Medium". Glyphs export writes the typographic family to `familyName`. Builds warn about a legacy subfamily outside those four, and Workbench Sans is now family "Workbench Sans Text" with subfamily "Regular".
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
- 1468f9a: The editor keeps source values exactly as they are written. The RPC client
  had been reviving JSON strings that look like dates, numbers or booleans, so
  a font family named "1984" arrived as a number and a date-like string as a
  `Date`; successful JSON responses are now parsed as written.
- 55c8d79: Theia's instances are named Thin, ExtraLight, Light, Regular, and Medium (weights 100–500), and its default style is Medium, so the build is `Theia03-Medium.ttf`.
- Updated dependencies [8d95d93]
- Updated dependencies [ee36ab7]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [88930ee]
- Updated dependencies [8d95d93]
- Updated dependencies [89ec9e6]
- Updated dependencies [0fef293]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [55c8d79]
- Updated dependencies [8d95d93]
- Updated dependencies [1468f9a]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [f81b4e0]
- Updated dependencies [1468f9a]
- Updated dependencies [cd1dd28]
- Updated dependencies [d4cec13]
- Updated dependencies [31aba2d]
- Updated dependencies [3d6fa41]
- Updated dependencies [cd1dd28]
  - @create-font/glyphs-app@0.1.0
  - @create-font/server@0.3.0
  - @create-font/states@0.8.0
  - @create-font/source@0.3.0
  - @create-font/editor@0.10.0
  - @create-font/target@0.1.0
  - @create-art/source-format@0.2.21

## 0.3.43

### Patch Changes

- Updated dependencies [2e9c8da]
  - @create-art/source-format@0.2.20
  - @create-font/source@0.2.33
  - @create-font/glyphs-app@0.0.24

## 0.3.42

### Patch Changes

- Updated dependencies [c4c2954]
  - @create-art/source-format@0.2.19
  - @create-font/source@0.2.32
  - @create-font/glyphs-app@0.0.23

## 0.3.41

### Patch Changes

- Updated dependencies [8305d8a]
  - @create-art/source-format@0.2.18
  - @create-font/source@0.2.31
  - @create-font/glyphs-app@0.0.22

## 0.3.40

### Patch Changes

- @create-font/editor@0.9.6
  - @create-font/states@0.7.4
  - @create-font/glyphs-app@0.0.21
  - @create-font/source@0.2.30

## 0.3.39

### Patch Changes

- 9eb0806: Move Vite to development dependencies because it is only used to build the browser editor.
- Updated dependencies [f198ec4]
  - @create-art/source-format@0.2.17
  - @create-font/source@0.2.29
  - @create-font/glyphs-app@0.0.20

## 0.3.38

### Patch Changes

- Updated dependencies [d1886b0]
  - @create-art/source-format@0.2.16
  - @create-font/source@0.2.28
  - @create-font/glyphs-app@0.0.19

## 0.3.37

### Patch Changes

- Updated dependencies [ee495d0]
  - @create-art/source-format@0.2.15
  - @create-font/source@0.2.27
  - @create-font/glyphs-app@0.0.18

## 0.3.36

### Patch Changes

- 4170dc3: Upgrade the font and design editors to atom.io 0.54.0 and its standalone React bindings, preserving their shared state and editor interactions.
- Updated dependencies [4170dc3]
  - @create-font/editor@0.9.5
  - @create-font/states@0.7.3
  - @create-font/glyphs-app@0.0.17
  - @create-font/source@0.2.26

## 0.3.35

### Patch Changes

- ac9bd67: Improve the OpenType feature VS Code extension's language server startup, shutdown, document synchronization, and file watcher cleanup by updating the language client and server to v11.

## 0.3.34

### Patch Changes

- Updated dependencies [6e58f16]
  - @create-art/source-format@0.2.14
  - @create-font/source@0.2.25
  - @create-font/glyphs-app@0.0.16

## 0.3.33

### Patch Changes

- Updated dependencies [6d7f6a7]
  - @create-art/source-format@0.2.13
  - @create-font/source@0.2.24
  - @create-font/glyphs-app@0.0.15

## 0.3.32

### Patch Changes

- Updated dependencies [a760670]
  - @create-art/source-format@0.2.12
  - @create-font/source@0.2.23
  - @create-font/glyphs-app@0.0.14

## 0.3.31

### Patch Changes

- Updated dependencies [0af0a7e]
  - @create-art/source-format@0.2.11
  - @create-font/source@0.2.22
  - @create-font/glyphs-app@0.0.13

## 0.3.30

### Patch Changes

- Updated dependencies [dec6f2b]
  - @create-art/source-format@0.2.10
  - @create-font/source@0.2.21
  - @create-font/glyphs-app@0.0.12

## 0.3.29

### Patch Changes

- Updated dependencies [07fd260]
  - @create-art/source-format@0.2.9
  - @create-font/source@0.2.20
  - @create-font/glyphs-app@0.0.11

## 0.3.28

### Patch Changes

- Updated dependencies [1b29078]
  - @create-art/source-format@0.2.8
  - @create-font/source@0.2.19
  - @create-font/glyphs-app@0.0.10

## 0.3.27

### Patch Changes

- @create-font/editor@0.9.4

## 0.3.26

### Patch Changes

- Updated dependencies [5361432]
  - @create-art/source-format@0.2.7
  - @create-font/source@0.2.18
  - @create-font/glyphs-app@0.0.9

## 0.3.25

### Patch Changes

- d32bd8a: Update comline to 0.9.0 to remove the positional-input deprecation warning from native Nushell completion while preserving delegation to other completion providers. Native Nushell completion now requires Nushell 0.116.0 or newer. After upgrading, reinstall or regenerate existing native Nushell completion files with the updated CLI, then start a new shell.
- Updated dependencies [ea25f19]
  - @create-art/source-format@0.2.6
  - @create-art/source-rpc@0.1.4
  - @create-font/source@0.2.17
  - @create-font/server@0.2.5
  - @create-font/editor@0.9.3
  - @create-font/states@0.7.2
  - @create-font/glyphs-app@0.0.8

## 0.3.24

### Patch Changes

- 4315871: Restore CLI argument parsing with Comline 0.8, report ignored options, and add shell completion for commands, projects, paths, and enumerated values.
- Updated dependencies [c4f9719]
  - @create-art/source-format@0.2.5
  - @create-font/source@0.2.16
  - @create-font/glyphs-app@0.0.7

## 0.3.23

### Patch Changes

- Updated dependencies [33c891f]
  - @create-art/source-format@0.2.4
  - @create-font/source@0.2.15
  - @create-font/glyphs-app@0.0.6

## 0.3.22

### Patch Changes

- Updated dependencies [0394bb1]
  - @create-art/source-format@0.2.3
  - @create-font/source@0.2.14
  - @create-font/glyphs-app@0.0.5

## 0.3.21

### Patch Changes

- Updated dependencies [31b7b49]
  - @create-art/source-format@0.2.2
  - @create-font/source@0.2.13
  - @create-font/glyphs-app@0.0.4

## 0.3.20

### Patch Changes

- Updated dependencies [20375fa]
  - @create-art/source-format@0.2.1
  - @create-font/source@0.2.12
  - @create-font/glyphs-app@0.0.3

## 0.3.19

### Patch Changes

- Updated dependencies [1032c7c]
  - @create-art/source-format@0.2.0
  - @create-font/source@0.2.11
  - @create-font/glyphs-app@0.0.2

## 0.3.18

### Patch Changes

- cd55b47: Include the shared editor component styles in the create-font CLI browser stylesheet.
- 350ae8c: Give the Create Art CLI servers distinctive default ports and shut down CLI and repository development process trees cleanly on Ctrl-C.
- cdd7a49: Add `@create-font/glyphs-app` with a bounded Glyphs.app 2/3 source parser, preserved source AST, explicit create-font lowering, and a parser-only runtime entry. Import the resulting master-local cubic outlines, recursively expanded components, axes, instances, cmap, default-master kerning, and diagnostics through atomic project creation. Keep `font dev` alive and reliably serve the browser application from source-linked and installed packages.
- eed238c: Add an accessible workspace font selector with isolated project RPC routes,
  reloadable project URLs, guarded saving, and project-scoped recovery drafts.
- 653eb46: Persist versioned named UI layouts from grouped home and project ui.json sources through the tile-management HUD in create-font and create-design, including supported locations reached through filesystem symlinks.
- f99d64d: Infer conservative same-contour overlap-built corners from geometry and show authored overflow spans as subdued editor guides without changing ordinary overlapping contours.
- Updated dependencies [3275452]
- Updated dependencies [cd55b47]
- Updated dependencies [e56860f]
- Updated dependencies [7c9c382]
- Updated dependencies [0c0fca5]
- Updated dependencies [cdd7a49]
- Updated dependencies [207c441]
- Updated dependencies [bbf22f4]
- Updated dependencies [eed238c]
- Updated dependencies [8818c4f]
- Updated dependencies [87ccb07]
- Updated dependencies [ee1891e]
- Updated dependencies [653eb46]
- Updated dependencies [7c9c382]
- Updated dependencies [f99d64d]
  - @create-art/source-rpc@0.1.3
  - @create-font/editor@0.9.2
  - @create-font/states@0.7.1
  - @create-font/source@0.2.10
  - @create-font/glyphs-app@0.0.1
  - @create-font/server@0.2.4
  - @create-art/ui-layout@0.1.1

## 0.3.17

### Patch Changes

- Updated dependencies [df5f8e6]
- Updated dependencies [27b8d85]
  - @create-font/editor@0.9.1
  - @create-font/states@0.7.0
  - @create-font/source@0.2.9

## 0.3.16

### Patch Changes

- a114bac: Load the shared tiling editor styles correctly during development.
- a731f3b: Port the browser editors from Preact and the local Konva adapter to React 19 and react-konva.
- Updated dependencies [a731f3b]
  - @create-font/editor@0.9.0

## 0.3.15

### Patch Changes

- 8188be2: Separate the create-design browser editor from its CLI and server package,
  move shared editor foundations under create-art ownership, and make font-owned
  package directories explicit throughout the workspace. Move the product-neutral
  Preact Konva bindings into the product-neutral `@create-art` scope. Put
  canonical document initialization in the source package and extract headless
  design-model and PDF packages for browser and CLI consumers. Keep the
  fea-rs-wasm build and benchmark scripts runnable from their scoped directory.
- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- Updated dependencies [7205533]
- Updated dependencies [8188be2]
- Updated dependencies [7390b70]
- Updated dependencies [c852f02]
- Updated dependencies [efd3b76]
- Updated dependencies [dd3321b]
  - @create-font/editor@0.8.0
  - @create-font/fea-rs-wasm@0.1.2
  - @create-art/source-format@0.1.2
  - @create-art/source-rpc@0.1.2
  - @create-font/server@0.2.3
  - @create-font/source@0.2.8
  - @create-font/states@0.6.8
  - @create-font/target@0.0.3

## 0.3.14

### Patch Changes

- 2b737a0: Expose a product-neutral source review surface with semantic row, navigation adapter, comparison, and guarded selective-commit hooks while preserving create-font glyph review and Diff View.

  Initialize create-font source review in an actionable empty state so the first
  HEAD-to-working comparison can be requested.

- 0d59cb3: Format canonical create-font and create-design source with the pinned,
  published dprint contract before hashing and persistence, and expose matching
  `create-source-format` fmt/check workflows for users, editors, and CI.
- 05f8226: Generalize bounded source comparison and selective Git commits with adapter-defined semantic change groups, and enable design-aware version control.
- 76d6aa0: Add shared revisioned source RPC infrastructure and source-backed create-design workspaces with atomic persistence and reliable live editor synchronization, including active glyph restoration after external filesystem resets. Run both editors and their APIs from the root development command on a configurable four-port block, with the checked-in Workbench Poster as create-design's default development source.
- Updated dependencies [c5b4ace]
- Updated dependencies [2b737a0]
- Updated dependencies [0d59cb3]
- Updated dependencies [05f8226]
- Updated dependencies [05f8226]
- Updated dependencies [76d6aa0]
- Updated dependencies [9e5ee6c]
  - @create-font/states@0.6.7
  - @create-font/editor@0.7.10
  - @create-font/source@0.2.7
  - @create-art/source-format@0.1.1
  - @create-art/source-rpc@0.1.1
  - @create-font/server@0.2.2

## 0.3.13

### Patch Changes

- aa926b7: Add shared Adobe feature analysis, checking CLI, language server, and bundled VS Code extension
- 1856b23: Replace the transitional TypeScript Adobe feature parser with upstream fea-rs through shared WebAssembly bindings in Node and browser consumers.
- 13eda7d: Add shared authoritative vector gesture state machines and interactive scene components for font and design editing, including complete Pen drafts, Bézier handles, cancellation, shape placement, selection, and coordinate-correct transforms in both y-up and y-down canvases. Keep create-design persistence and history in its document adapter while deferring its Rule tool, and preserve create-font's responsive native Pen transactions and unselected preview marker. Add an issue-linked create-font tool itinerary, mounted interaction-lifecycle regressions, and CI-enforced Vitest coverage floors for the font-tool surface. Keep Pen commits responsive by using shallow revision dependencies for mounted font projections, compiling live fonts only while a Preview tile is present, coalescing whole-source persistence after an edit burst, and moving post-save full-font validation into an incremental source worker so edits do not block the renderer. Restore Shift-marquee selection inversion so every covered node or handle toggles its prior selection state, fully select pasted contours including their authored handles, and keep selected-contour fills, outlines, nodes, and screen-constant selection rings aligned with the pointer while controlled Konva nodes rerender. Let the full-width invisible edge hit target initiate the same selected-contour drag as the visible stroke.
- Updated dependencies [aa926b7]
- Updated dependencies [38e7d82]
- Updated dependencies [1856b23]
- Updated dependencies [1856b23]
- Updated dependencies [e354211]
- Updated dependencies [13eda7d]
- Updated dependencies [216946d]
  - @create-font/source@0.2.6
  - @create-font/editor@0.7.9
  - @create-font/fea-rs-wasm@0.1.1
  - @create-font/states@0.6.6

## 0.3.12

### Patch Changes

- fbd5a2f: Run the workspace HTTP and WebSocket server under Node with Elysia's native runtime adapters.
- fbd5a2f: Remove Bun-specific globals from installed runtime code and add an explicit package-manager and process adapter boundary.
- ccd346e: Build and test the browser and server workflow with Node while retaining Bun runtime compatibility.
- Updated dependencies [fbd5a2f]
- Updated dependencies [ccd346e]
  - @create-font/server@0.2.1
  - @create-font/editor@0.7.8
  - @create-font/states@0.6.5
  - @create-font/source@0.2.5

## 0.3.11

### Patch Changes

- 475f2f7: Replace SharedWorker source coordination with server-authoritative ordered unit deltas, direct revision-guarded writes, snapshot recovery, and faster dirty-edit persistence.
- Updated dependencies [475f2f7]
  - @create-font/editor@0.7.7
  - @create-font/server@0.2.0
  - @create-font/states@0.6.4
  - @create-font/source@0.2.4

## 0.3.10

### Patch Changes

- Updated dependencies [6601452]
- Updated dependencies [e610e37]
- Updated dependencies [1f74d99]
  - @create-font/editor@0.7.6
  - @create-font/states@0.6.3
  - @create-font/source@0.2.3

## 0.3.9

### Patch Changes

- Updated dependencies [9ed0716]
  - @create-font/editor@0.7.5

## 0.3.8

### Patch Changes

- 04000ab: Compile Adobe feature sources into GSUB tables and apply enabled substitutions in the Canvas preview.
- Updated dependencies [0874e0d]
- Updated dependencies [7d0b55c]
- Updated dependencies [5ff7ace]
- Updated dependencies [f87a70c]
- Updated dependencies [04000ab]
- Updated dependencies [eed4136]
  - @create-font/editor@0.7.4
  - @create-font/target@0.0.2
  - @create-font/states@0.6.2
  - @create-font/source@0.2.2

## 0.3.7

### Patch Changes

- ae3d43e: Prevent loading-screen layout shift and remove obsolete diff overlays that collided with tile management controls.
- Updated dependencies [c3ababf]
- Updated dependencies [6670af3]
- Updated dependencies [07221ff]
- Updated dependencies [c28c938]
- Updated dependencies [ae3d43e]
  - @create-font/editor@0.7.3

## 0.3.6

### Patch Changes

- ed751e8: Add bounded Git snapshot comparison, visual diff review, and guided selective commits.
- Updated dependencies [ed751e8]
  - @create-font/editor@0.7.2
  - @create-font/server@0.1.1
  - @create-font/states@0.6.1
  - @create-font/source@0.2.1

## 0.3.5

### Patch Changes

- Updated dependencies [9cc75e0]
- Updated dependencies [613f9fb]
- Updated dependencies [dde1031]
  - @create-font/editor@0.7.1

## 0.3.4

### Patch Changes

- Updated dependencies [61e9d52]
- Updated dependencies [61e9d52]
- Updated dependencies [4f41584]
- Updated dependencies [8a36d1f]
  - @create-font/editor@0.7.0

## 0.3.3

### Patch Changes

- 9f0fe7d: Store outlines independently per master, migrate v3/v4 shared topology to the
  v5 source model, validate interpolation compatibility explicitly, preserve
  authored paths during export, and add master comparison plus path-order tools.
- Updated dependencies [9f0fe7d]
  - @create-font/states@0.6.0
  - @create-font/source@0.2.0
  - @create-font/editor@0.6.0

## 0.3.2

### Patch Changes

- Updated dependencies [b64038b]
- Updated dependencies [80bcc77]
- Updated dependencies [d946e2e]
- Updated dependencies [829bcd6]
- Updated dependencies [a325bed]
- Updated dependencies [2a2f1eb]
- Updated dependencies [7dfefd2]
- Updated dependencies [53cfdff]
- Updated dependencies [716ccd1]
- Updated dependencies [abbaed8]
- Updated dependencies [585a2af]
  - @create-font/editor@0.5.0
  - @create-font/states@0.5.0
  - @create-font/source@0.1.4

## 0.3.1

### Patch Changes

- 4365720: Publish the editor as a standalone browser artifact and load it from create-font's production dependency instead of embedding it in the CLI bundle.
- Updated dependencies [adb48ef]
- Updated dependencies [4365720]
- Updated dependencies [b4028b3]
- Updated dependencies [7c44ab6]
- Updated dependencies [d2446a5]
- Updated dependencies [6f81421]
  - @create-font/editor@0.4.0
  - @create-font/states@0.4.0
  - @create-font/source@0.1.3

## 0.3.0

### Minor Changes

- f51bcf5: Add the revision-consistent `SourceProjectSnapshot` service contract and version
  4 bulk snapshot RPC. Switch the editor SharedWorker to load and refresh every
  validated source unit through one atomic snapshot request while preserving the
  legacy manifest and individual-unit endpoints.

  Add correlated browser, SharedWorker, and filesystem source-service startup
  instrumentation, a reproducible profiling workflow, and measured development
  and production baselines.

### Patch Changes

- Updated dependencies [f51bcf5]
- Updated dependencies [0de6bd8]
  - @create-font/server@0.1.0
  - @create-font/states@0.3.0
  - @create-font/source@0.1.2

## 0.2.1

### Patch Changes

- 84cccb3: Serialize validated target-v1 fonts and make `font build` emit deterministic,
  atomic variable TrueType artifacts with structured diagnostics.
- Updated dependencies [4541636]
- Updated dependencies [4541636]
- Updated dependencies [4541636]
- Updated dependencies [84cccb3]
  - @create-font/states@0.2.0
  - @create-font/server@0.0.1
  - @create-font/target@0.0.1
  - @create-font/source@0.1.1

## 0.2.0

### Minor Changes

- 2abe981: Add the polished source bootstrap, dynamic document title and font favicon,
  shortcut tooltips, SharedWorker validation, and entity-scoped editor rendering
  needed for responsive multi-tab editing and fast timeline actions.

### Patch Changes

- Updated dependencies [2abe981]
- Updated dependencies [2abe981]
  - @create-font/states@0.1.0
  - @create-font/source@0.1.0

## 0.1.0

### Minor Changes

- 9f40a1d: Add separate `create-font` workspace initialization and repository-local `font`
  development entrypoints.
