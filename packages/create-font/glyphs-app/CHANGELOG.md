# @create-font/glyphs-app

## 0.1.6

### Patch Changes

- @create-font/source@0.3.6

## 0.1.5

### Patch Changes

- Updated dependencies [9d8921e]
  - @create-font/states@0.8.5
  - @create-font/source@0.3.5

## 0.1.4

### Patch Changes

- @create-font/states@0.8.4
  - @create-font/source@0.3.4

## 0.1.3

### Patch Changes

- @create-font/states@0.8.3
  - @create-font/source@0.3.3

## 0.1.2

### Patch Changes

- 180c303: Preserve Glyphs alignment zones and stem widths and use these design settings in hinted CFF2 builds. Interpolate zone positions and depths across weights.
- Updated dependencies [180c303]
- Updated dependencies [8352a64]
- Updated dependencies [0106ba9]
  - @create-font/states@0.8.2
  - @create-font/source@0.3.2

## 0.1.1

### Patch Changes

- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.
- Updated dependencies [4a060cb]
  - @create-font/source@0.3.1
  - @create-font/states@0.8.1

## 0.1.0

### Minor Changes

- 8d95d93: Glyphs imports now store what automatic feature generation reads about each glyph instead of fingerprints of the generated code, so a newer create-font that generates slightly different code keeps Glyphs' automatic code until the glyphs themselves change. The new `GET /api/source/features/compiled` route returns feature files as builds compile them, with automatic code regenerated, and the editor preview shapes text with it.
- ee36ab7: Axes can carry a `userMap` of design coordinates and the user values they appear as. With one, an axis's range and every master and instance location stay in design coordinates, such as stem widths. Builds write the user values to `fvar` and derive `avar` from the map, the editor's preview applies the same mapping, and Glyphs import and export read and write the map as Axis Location parameters on masters and instances. Theia's weight axis keeps its masters at stems 30 and 140 and now appears as weights 100–500, with a weight class of 500.
- 89ec9e6: A font's source is now an npm package: its version is the `version` in its `package.json`, so changesets and other npm release tools can bump it. `metadata.json` is gone (source version 2), and complete editor documents are version 7, without a `metadata` object; older documents are rejected with a pointer to the migration steps in the source README. The version is semver, such as `0.4.0`; builds derive `head.fontRevision` from it as minor × 10 + patch in three decimals (0.4.0 is 0.040, 1.12.3 is 1.123), the version string `Version 0.040; 0.4.0`, and the unique ID, so `names.json` no longer has `version` or `uniqueId`. `unitsPerEm` and `lowestPpem` moved to `metrics.json` and `vendorId` to `names.json`. `create-font.json` holds the font's `createdAt`, written once when the project is created or imported (from Glyphs' `date`), which becomes `head.created`. createdAt is read and written with `Temporal` from `@js-temporal/polyfill`, so it also works where there is no native `Temporal`, such as Bun; `createdAtOf` takes a `Temporal.Instant` or a `Date` and returns a branded `ISO8601` string, and `parseCreatedAt` accepts only a time written exactly, to the second. Builds take `head.modified` from the last commit to the font's directory, found with simple-git; when git can't tell (a shallow clone, no repository, or no commit yet), the build warns and uses `createdAt`. Successful build results carry these `warnings`; the target adds `withFontTimestamps` for this. `"versionInFamilyName": true` in `names.json` adds the version to the family names: Theia 0.4.0 builds as family "Theia 0.4.0" with PostScript name `Theia040-Medium`; minor and patch take three digits there after any nonzero major, so 1.20.0 (`1200`) and 12.0.0 (`12000`) stay apart.

  Glyphs import reads Glyphs' version as semver (1.023 is 1.2.3) and keeps a prerelease version and `versionInFamilyName` in the font's `userData`. `create-font` writes a `package.json` for new and imported fonts, and Font Info shows the version read-only.

  Version 1 projects no longer load; the `@create-font/source` README describes how to migrate one by hand.
- 8d95d93: Round-trip Glyphs.app sources. Glyphs imports keep components and anchors as native per-layer data in editor source v6, and keep everything create-font does not model in a Glyphs interchange under `interchange/glyphs-app/`. The new `font export --glyphs=<file>` command writes the project back to Glyphs; an unchanged format 3 import exports byte for byte. Glyphs feature entries live in one sectioned `features/glyphs.fea` file when they compile, and formatting that file does not change the exported Glyphs code. Glyph sources gain an optional `category`: nonspacing marks compile with zero advance width, as Glyphs exports them. Open corners collapse only where every master recognizes them, so masters stay compatible, and `lowerInferredCorners` accepts an optional `accept` predicate for that.
- 8d95d93: Glyphs export writes font-level edits back: kerning and kerning groups, the family name, units per em, version, vendor ID, lowest readable size, underline, the default master's vertical metrics and overshoots, axis names and tags, master names and locations, and instances. Fields import derives rather than reads keep Glyphs' values, and export names each one that changed instead of a general warning.
- 8d95d93: Kerning keeps groups and per-master values. Glyphs carry `kerningGroups` (`left`, `right`), a kerning pair's side may name a group as `@name`, and a pair has either one `value` or per-master `values`. Builds resolve the most specific pair at each master and compile variable `kern` values; the editor previews kerning at the preview location, and the kerning tile edits the pair that applies, at the active master when the pair is per master. Glyphs imports keep `kernLeft`/`kernRight` groups and every master's kerning instead of expanding the default master to glyph pairs.
- 55c8d79: Legacy font names follow the Regular/Italic/Bold/Bold Italic convention older applications use to link styles. Glyphs import puts any other default style in the legacy family, so Theia's Medium is family "Theia 0.3 Medium" with subfamily "Regular", while the typographic names keep "Theia 0.3" and "Medium". Glyphs export writes the typographic family to `familyName`. Builds warn about a legacy subfamily outside those four, and Workbench Sans is now family "Workbench Sans Text" with subfamily "Regular".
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

- cd1dd28: A vendor ID shorter than four characters is padded with spaces only in the
  OS/2 tag: the unique ID (name ID 3) and a Glyphs file's `vendorID` carry it
  unpadded, as fontmake and Glyphs do, and a Glyphs import pads it again.
- 3d6fa41: Glyphs import's Windows ascent also covers combining marks above: the
  highest `top` anchor on an exported base, plus each exported mark that
  attaches there, so a sequence such as k + U+0302 isn't clipped by renderers
  that clip to `usWinAscent`, even when the font has no precomposed glyph for
  it. Marks below and overlays aren't counted.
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
- Updated dependencies [8d95d93]
- Updated dependencies [f81b4e0]
- Updated dependencies [cd1dd28]
- Updated dependencies [31aba2d]
  - @create-font/states@0.8.0
  - @create-font/source@0.3.0

## 0.0.24

### Patch Changes

- @create-font/source@0.2.33

## 0.0.23

### Patch Changes

- @create-font/source@0.2.32

## 0.0.22

### Patch Changes

- @create-font/source@0.2.31

## 0.0.21

### Patch Changes

- @create-font/states@0.7.4
  - @create-font/source@0.2.30

## 0.0.20

### Patch Changes

- @create-font/source@0.2.29

## 0.0.19

### Patch Changes

- @create-font/source@0.2.28

## 0.0.18

### Patch Changes

- @create-font/source@0.2.27

## 0.0.17

### Patch Changes

- Updated dependencies [4170dc3]
  - @create-font/states@0.7.3
  - @create-font/source@0.2.26

## 0.0.16

### Patch Changes

- @create-font/source@0.2.25

## 0.0.15

### Patch Changes

- @create-font/source@0.2.24

## 0.0.14

### Patch Changes

- @create-font/source@0.2.23

## 0.0.13

### Patch Changes

- @create-font/source@0.2.22

## 0.0.12

### Patch Changes

- @create-font/source@0.2.21

## 0.0.11

### Patch Changes

- @create-font/source@0.2.20

## 0.0.10

### Patch Changes

- @create-font/source@0.2.19

## 0.0.9

### Patch Changes

- @create-font/source@0.2.18

## 0.0.8

### Patch Changes

- @create-font/source@0.2.17
  - @create-font/states@0.7.2

## 0.0.7

### Patch Changes

- @create-font/source@0.2.16

## 0.0.6

### Patch Changes

- @create-font/source@0.2.15

## 0.0.5

### Patch Changes

- @create-font/source@0.2.14

## 0.0.4

### Patch Changes

- @create-font/source@0.2.13

## 0.0.3

### Patch Changes

- @create-font/source@0.2.12

## 0.0.2

### Patch Changes

- @create-font/source@0.2.11

## 0.0.1

### Patch Changes

- cdd7a49: Add `@create-font/glyphs-app` with a bounded Glyphs.app 2/3 source parser, preserved source AST, explicit create-font lowering, and a parser-only runtime entry. Import the resulting master-local cubic outlines, recursively expanded components, axes, instances, cmap, default-master kerning, and diagnostics through atomic project creation. Keep `font dev` alive and reliably serve the browser application from source-linked and installed packages.
- Updated dependencies [e56860f]
- Updated dependencies [f99d64d]
  - @create-font/states@0.7.1
  - @create-font/source@0.2.10
