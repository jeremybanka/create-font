# @create-font/target

## 0.1.5

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.

## 0.1.4

### Patch Changes

- 1a4fdc4: Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.

## 0.1.3

### Patch Changes

- 7ab5337: Export all named styles as static OpenType/CFF fonts with `font build --format=otf`. Select one style with `--instance` or enable automatic CFF hints with `--hinting=auto`.

## 0.1.2

### Patch Changes

- 180c303: Preserve Glyphs alignment zones and stem widths and use these design settings in hinted CFF2 builds. Interpolate zone positions and depths across weights.
- 180c303: Add opt-in stem and alignment hints to variable CFF2 builds with `font build --format=cff2 --hinting=auto` or `POST /api/build?format=cff2&hinting=auto`. Default builds and the editor preview stay unhinted.
- 0106ba9: Build a variable OpenType font with `font build --format=cff2` or `POST /api/build?format=cff2`. The new cubic projection preserves Bézier handles through interpolation and exports an `.otf` with variable advances, named instances and OpenType layout. The default build still produces a variable TrueType font.

## 0.1.1

### Patch Changes

- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.
- f4e7f56: Variable italic fonts with a weight axis now keep the full style names in
  font menus and label weight and italic separately in the OpenType STAT
  table. Text cursors follow the font's slant.

## 0.1.0

### Minor Changes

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
- 0fef293: Builds name every glyph in a format 2 `post` table, falling back to `glyph` plus the glyph index for a name that isn't a valid PostScript glyph name. `fvar` lists named instances in ascending coordinate order, and an instance without a PostScript name gets one: the font's own at the default location, otherwise the font's PostScript family prefix and the instance name, such as `Theia03-300`.
- 8d95d93: Kerning keeps groups and per-master values. Glyphs carry `kerningGroups` (`left`, `right`), a kerning pair's side may name a group as `@name`, and a pair has either one `value` or per-master `values`. Builds resolve the most specific pair at each master and compile variable `kern` values; the editor previews kerning at the preview location, and the kerning tile edits the pair that applies, at the active master when the pair is per master. Glyphs imports keep `kernLeft`/`kernRight` groups and every master's kerning instead of expanding the default master to glyph pairs.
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
- 8d95d93: Compile OpenType layout the way Glyphs exports it. Feature code compiles with feaLib's semantics: named and inline glyph classes, multi-glyph rules, one lookup per feature block split where the type or flags change, `lookupflag` with mark filtering sets, named lookups, `languagesystem`, `script`, and `language`, and `aalt`. Builds add `mark` and `mkmk` positioning from anchors propagated through components, with positions that vary across masters, and a `GDEF` that classes glyphs from their category, anchors, and names. `withVariableFontLayout` attaches an `OpenTypeLayout` to a validated font, and the serializer emits `GSUB`, `GPOS`, and `GDEF` from it, using Extension lookups when offsets overflow. Glyphs imports now regenerate the entries Glyphs marks automatic from the current glyphs at build, validation, and export, keeping Glyphs' own code while the glyph set still produces it.

### Patch Changes

- cd1dd28: Set the WWS bit (`OS/2.fsSelection` bit 8) in every built font. create-font never writes name IDs 21/22, so its family and subfamily names are always the weight/width/slope names.

## 0.0.3

### Patch Changes

- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.

## 0.0.2

### Patch Changes

- 5ff7ace: Add persisted pair kerning, canvas editing controls, and conventional GPOS Pair Adjustment compilation.
- 04000ab: Compile Adobe feature sources into GSUB tables and apply enabled substitutions in the Canvas preview.

## 0.0.1

### Patch Changes

- 84cccb3: Serialize validated target-v1 fonts and make `font build` emit deterministic,
  atomic variable TrueType artifacts with structured diagnostics.
