# @create-font/states

## 0.8.5

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.
- Updated dependencies [9d8921e]
  - @create-font/target@0.1.5

## 0.8.4

### Patch Changes

- Updated dependencies [1a4fdc4]
  - @create-font/target@0.1.4
  - @create-font/server@0.3.3

## 0.8.3

### Patch Changes

- Updated dependencies [7ab5337]
  - @create-font/server@0.3.2
  - @create-font/target@0.1.3

## 0.8.2

### Patch Changes

- 180c303: Preserve Glyphs alignment zones and stem widths and use these design settings in hinted CFF2 builds. Interpolate zone positions and depths across weights.
- 8352a64: Trim open corners with a short return when the overshoot lines up with the
  adjacent straight edge. This removes the spur on the left of Manufab’s 4.
- 0106ba9: Build a variable OpenType font with `font build --format=cff2` or `POST /api/build?format=cff2`. The new cubic projection preserves Bézier handles through interpolation and exports an `.otf` with variable advances, named instances and OpenType layout. The default build still produces a variable TrueType font.
- Updated dependencies [180c303]
- Updated dependencies [8352a64]
- Updated dependencies [180c303]
- Updated dependencies [e3bf292]
- Updated dependencies [0106ba9]
  - @create-font/target@0.1.2
  - @create-art/vector-geometry@0.0.7
  - @create-font/server@0.3.1

## 0.8.1

### Patch Changes

- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.
- Updated dependencies [4a060cb]
- Updated dependencies [f4e7f56]
  - @create-font/target@0.1.1

## 0.8.0

### Minor Changes

- ee36ab7: Axes can carry a `userMap` of design coordinates and the user values they appear as. With one, an axis's range and every master and instance location stay in design coordinates, such as stem widths. Builds write the user values to `fvar` and derive `avar` from the map, the editor's preview applies the same mapping, and Glyphs import and export read and write the map as Axis Location parameters on masters and instances. Theia's weight axis keeps its masters at stems 30 and 140 and now appears as weights 100–500, with a weight class of 500.
- 8d95d93: Automatically aligned components follow their bases. A composite whose components sit where Glyphs' automatic alignment puts them stays aligned through edits: when a base is respaced or its width changes, its marks move to its anchors and the composite takes its width, at that master, with undo. Composites placed by hand, such as raised numerators, keep their positions, and a composite whose own width was set keeps it. Changing a left side bearing now moves a glyph's components and anchors with its outlines, and the glyph inspector shows whether a composite is aligned.
- 8d95d93: The glyph canvas shows the active layer's anchors while nodes are visible: the layer's own anchors as solid diamonds, and anchors propagated from components, as builds compute them for mark positioning, with a dashed outline. `propagateAnchors` takes an optional list of glyphs to compute.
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
- 8d95d93: Round-trip Glyphs.app sources. Glyphs imports keep components and anchors as native per-layer data in editor source v6, and keep everything create-font does not model in a Glyphs interchange under `interchange/glyphs-app/`. The new `font export --glyphs=<file>` command writes the project back to Glyphs; an unchanged format 3 import exports byte for byte. Glyphs feature entries live in one sectioned `features/glyphs.fea` file when they compile, and formatting that file does not change the exported Glyphs code. Glyph sources gain an optional `category`: nonspacing marks compile with zero advance width, as Glyphs exports them. Open corners collapse only where every master recognizes them, so masters stay compatible, and `lowerInferredCorners` accepts an optional `accept` predicate for that.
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
- 8d95d93: Compile OpenType layout the way Glyphs exports it. Feature code compiles with feaLib's semantics: named and inline glyph classes, multi-glyph rules, one lookup per feature block split where the type or flags change, `lookupflag` with mark filtering sets, named lookups, `languagesystem`, `script`, and `language`, and `aalt`. Builds add `mark` and `mkmk` positioning from anchors propagated through components, with positions that vary across masters, and a `GDEF` that classes glyphs from their category, anchors, and names. `withVariableFontLayout` attaches an `OpenTypeLayout` to a validated font, and the serializer emits `GSUB`, `GPOS`, and `GDEF` from it, using Extension lookups when offsets overflow. Glyphs imports now regenerate the entries Glyphs marks automatic from the current glyphs at build, validation, and export, keeping Glyphs' own code while the glyph set still produces it.
- 31aba2d: Font metrics can set `typoAscender` and `typoDescender` apart from the design ascender and descender. Builds write them, with the line gap, to both `hhea` and the `OS/2` typographic fields; the editor's ascender and descender guides stay on the design values, and Font Info edits both. Glyphs import reads the `typoAscender`, `typoDescender`, and `typoLineGap` master parameters (reporting hhea or per-master values that differ), and export writes edited values to the `typo` and `hhea` parameters of every master.

### Patch Changes

- cd1dd28: A vendor ID shorter than four characters is padded with spaces only in the
  OS/2 tag: the unique ID (name ID 3) and a Glyphs file's `vendorID` carry it
  unpadded, as fontmake and Glyphs do, and a Glyphs import pads it again.
- Updated dependencies [8d95d93]
- Updated dependencies [88930ee]
- Updated dependencies [8d95d93]
- Updated dependencies [89ec9e6]
- Updated dependencies [0fef293]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [55c8d79]
- Updated dependencies [1468f9a]
- Updated dependencies [8d95d93]
- Updated dependencies [8d95d93]
- Updated dependencies [1468f9a]
- Updated dependencies [cd1dd28]
  - @create-font/server@0.3.0
  - @create-font/target@0.1.0
  - @create-art/vector-geometry@0.0.6

## 0.7.4

### Patch Changes

- Updated dependencies [845d098]
  - @create-art/vector-geometry@0.0.5

## 0.7.3

### Patch Changes

- 4170dc3: Upgrade the font and design editors to atom.io 0.54.0 and its standalone React bindings, preserving their shared state and editor interactions.

## 0.7.2

### Patch Changes

- Updated dependencies [ea25f19]
  - @create-art/vector-geometry@0.0.4
  - @create-font/server@0.2.5

## 0.7.1

### Patch Changes

- e56860f: Add durable circular and squircle corner profiles with shared inset controls,
  deterministic lowering, safe adjacent-corner clamping, accessible numeric
  editing, undoable multi-master font edits, and output/compiler parity.
- f99d64d: Infer conservative same-contour overlap-built corners from geometry and show authored overflow spans as subdued editor guides without changing ordinary overlapping contours.
- Updated dependencies [e56860f]
- Updated dependencies [eed238c]
- Updated dependencies [8818c4f]
- Updated dependencies [f99d64d]
  - @create-art/vector-geometry@0.0.3
  - @create-font/server@0.2.4

## 0.7.0

### Minor Changes

- 27b8d85: Keep editor projections current for direct transactions and isolate point geometry updates. Whole-document replacement now uses `actions.load` exclusively so it can reset glyph and kerning histories safely, with an optional transaction-scoped tuple of validated caller-owned atom co-writes.

## 0.6.8

### Patch Changes

- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- Updated dependencies [8ed890a]
- Updated dependencies [c852f02]
- Updated dependencies [151d54a]
- Updated dependencies [3cbad6c]
- Updated dependencies [7471aca]
  - @create-art/vector-geometry@0.0.2
  - @create-font/server@0.2.3
  - @create-font/target@0.0.3

## 0.6.7

### Patch Changes

- c5b4ace: Back create-font cubic evaluation, subdivision, and bounds with the shared vector geometry kernel while preserving the existing states API contracts.
- 76d6aa0: Add shared revisioned source RPC infrastructure and source-backed create-design workspaces with atomic persistence and reliable live editor synchronization, including active glyph restoration after external filesystem resets. Run both editors and their APIs from the root development command on a configurable four-port block, with the checked-in Workbench Poster as create-design's default development source.
- Updated dependencies [d607691]
- Updated dependencies [05f8226]
- Updated dependencies [76d6aa0]
  - @create-art/vector-geometry@0.0.1
  - @create-font/server@0.2.2

## 0.6.6

### Patch Changes

- 13eda7d: Add shared authoritative vector gesture state machines and interactive scene components for font and design editing, including complete Pen drafts, Bézier handles, cancellation, shape placement, selection, and coordinate-correct transforms in both y-up and y-down canvases. Keep create-design persistence and history in its document adapter while deferring its Rule tool, and preserve create-font's responsive native Pen transactions and unselected preview marker. Add an issue-linked create-font tool itinerary, mounted interaction-lifecycle regressions, and CI-enforced Vitest coverage floors for the font-tool surface. Keep Pen commits responsive by using shallow revision dependencies for mounted font projections, compiling live fonts only while a Preview tile is present, coalescing whole-source persistence after an edit burst, and moving post-save full-font validation into an incremental source worker so edits do not block the renderer. Restore Shift-marquee selection inversion so every covered node or handle toggles its prior selection state, fully select pasted contours including their authored handles, and keep selected-contour fills, outlines, nodes, and screen-constant selection rings aligned with the pointer while controlled Konva nodes rerender. Let the full-width invisible edge hit target initiate the same selected-contour drag as the visible stroke.

## 0.6.5

### Patch Changes

- Updated dependencies [fbd5a2f]
  - @create-font/server@0.2.1

## 0.6.4

### Patch Changes

- 475f2f7: Replace SharedWorker source coordination with server-authoritative ordered unit deltas, direct revision-guarded writes, snapshot recovery, and faster dirty-edit persistence.
- Updated dependencies [475f2f7]
  - @create-font/server@0.2.0

## 0.6.3

### Patch Changes

- 6601452: Keep live font previews updating by freezing incompatible glyphs to their default master while preserving strict export validation.
- e610e37: Add persisted glyph measuring rules, derived one-dimensional form and counterform measures, and the Rule canvas tool.

## 0.6.2

### Patch Changes

- 5ff7ace: Add persisted pair kerning, canvas editing controls, and conventional GPOS Pair Adjustment compilation.
- f87a70c: Compile live editor fonts and render Preview tiles through managed browser FontFace resources.
- 04000ab: Compile Adobe feature sources into GSUB tables and apply enabled substitutions in the Canvas preview.
- Updated dependencies [5ff7ace]
- Updated dependencies [04000ab]
  - @create-font/target@0.0.2

## 0.6.1

### Patch Changes

- Updated dependencies [ed751e8]
  - @create-font/server@0.1.1

## 0.6.0

### Minor Changes

- 9f0fe7d: Store outlines independently per master, migrate v3/v4 shared topology to the
  v5 source model, validate interpolation compatibility explicitly, preserve
  authored paths during export, and add master comparison plus path-order tools.

## 0.5.0

### Minor Changes

- a325bed: Add a point-cut Knife tool and explicit drag-end joining for open contour endpoints, backed by atomic multi-master topology transactions.
- 7dfefd2: Add Rect and Ellipse outline tools with constrained square and circle gestures,
  multi-master projection, and atomic complete-contour history edits.

### Patch Changes

- b64038b: Move every selected outline node together during keyboard nudges, including repeated and modified Arrow presses.
- 829bcd6: Constrain Select handle drags, nudge selected handles, and slide soft nodes along fixed tangent controls.
- 585a2af: Toggle every eligible selected outline node between hard and soft in one atomic Enter action.

## 0.4.0

### Minor Changes

- 7c44ab6: Add modifier-aware Bézier Pen constraints, context-aware pointer-aligned drag-out handles, and atomic bidirectional endpoint handle authoring with clear replacement previews, drawing-direction-aware single-node path resumption, and click-to-harden dangling-handle cancellation for open contours.

### Patch Changes

- d2446a5: Support reversing open contours and add atomic horizontal and vertical path inversion actions.

## 0.3.0

### Minor Changes

- f51bcf5: Add the revision-consistent `SourceProjectSnapshot` service contract and version
  4 bulk snapshot RPC. Switch the editor SharedWorker to load and refresh every
  validated source unit through one atomic snapshot request while preserving the
  legacy manifest and individual-unit endpoints.

  Add correlated browser, SharedWorker, and filesystem source-service startup
  instrumentation, a reproducible profiling workflow, and measured development
  and production baselines.

- 0de6bd8: Visualize non-overlapping vertical-metric overshoot bands and distinguish exact
  metric-line alignment from overshoot-only alignment with canonical state
  classifiers and dedicated canvas halos.

### Patch Changes

- Updated dependencies [f51bcf5]
  - @create-font/server@0.1.0

## 0.2.0

### Minor Changes

- 4541636: Add conventional cubic Bézier Pen gestures with click-drag handle creation,
  curve previews, pointer capture, contour closure, and atomic multi-master state
  updates.
- 4541636: Add portable outline copy and paste for nodes, handles, and contours across
  glyphs, browser tabs, and windows, with atomic multi-master state updates.
- 4541636: Add Option/Alt-click conversion of straight segments into curves with
  one-third-length handles and atomic multi-master editing history.

### Patch Changes

- Updated dependencies [84cccb3]
  - @create-font/server@0.0.1
  - @create-font/target@0.0.1

## 0.1.0

### Minor Changes

- 2abe981: Add precise glyph metrics, node and metric snapping, mixed-control alignment,
  transform-selection bounds, whole-path selection, Pen segment splitting, path
  reversal, and first-node editing with atomic Undo/Redo history.
- 2abe981: Add configurable per-metric overshoot zones and a shared vertical-metric model
  for source round trips, canvas guides, snapping, and node alignment halos.
