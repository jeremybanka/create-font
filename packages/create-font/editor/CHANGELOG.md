# @create-font/editor

## 0.10.5

### Patch Changes

- 17c3797: Show the active face’s slant on the glyph canvas. Compare component centers and measure the lean between selected nodes or pairs of stroke edges.
- Updated dependencies [9d8921e]
  - @create-font/target@0.1.5
  - @create-font/states@0.8.5

## 0.10.4

### Patch Changes

- Updated dependencies [1a4fdc4]
  - @create-font/target@0.1.4
  - @create-font/states@0.8.4

## 0.10.3

### Patch Changes

- Updated dependencies [7ab5337]
  - @create-font/target@0.1.3
  - @create-font/states@0.8.3

## 0.10.2

### Patch Changes

- 8352a64: Trim open corners with a short return when the overshoot lines up with the
  adjacent straight edge. This removes the spur on the left of Manufab’s 4.
- e01664a: Preview pixel coverage beneath the editable glyph outline. Adjust pixels per em and the horizontal offset from the Canvas toolbar to inspect stems and counters at small sizes.
- Updated dependencies [180c303]
- Updated dependencies [8352a64]
- Updated dependencies [180c303]
- Updated dependencies [0106ba9]
  - @create-font/target@0.1.2
  - @create-font/states@0.8.2
  - @create-art/vector-geometry@0.0.7
  - @create-art/editor@0.2.6

## 0.10.1

### Patch Changes

- Updated dependencies [4a060cb]
- Updated dependencies [f4e7f56]
  - @create-font/states@0.8.1
  - @create-font/target@0.1.1

## 0.10.0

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
- 89ec9e6: A font's source is now an npm package: its version is the `version` in its `package.json`, so changesets and other npm release tools can bump it. `metadata.json` is gone (source version 2), and complete editor documents are version 7, without a `metadata` object; older documents are rejected with a pointer to the migration steps in the source README. The version is semver, such as `0.4.0`; builds derive `head.fontRevision` from it as minor × 10 + patch in three decimals (0.4.0 is 0.040, 1.12.3 is 1.123), the version string `Version 0.040; 0.4.0`, and the unique ID, so `names.json` no longer has `version` or `uniqueId`. `unitsPerEm` and `lowestPpem` moved to `metrics.json` and `vendorId` to `names.json`. `create-font.json` holds the font's `createdAt`, written once when the project is created or imported (from Glyphs' `date`), which becomes `head.created`. createdAt is read and written with `Temporal` from `@js-temporal/polyfill`, so it also works where there is no native `Temporal`, such as Bun; `createdAtOf` takes a `Temporal.Instant` or a `Date` and returns a branded `ISO8601` string, and `parseCreatedAt` accepts only a time written exactly, to the second. Builds take `head.modified` from the last commit to the font's directory, found with simple-git; when git can't tell (a shallow clone, no repository, or no commit yet), the build warns and uses `createdAt`. Successful build results carry these `warnings`; the target adds `withFontTimestamps` for this. `"versionInFamilyName": true` in `names.json` adds the version to the family names: Theia 0.4.0 builds as family "Theia 0.4.0" with PostScript name `Theia040-Medium`; minor and patch take three digits there after any nonzero major, so 1.20.0 (`1200`) and 12.0.0 (`12000`) stay apart.

  Glyphs import reads Glyphs' version as semver (1.023 is 1.2.3) and keeps a prerelease version and `versionInFamilyName` in the font's `userData`. `create-font` writes a `package.json` for new and imported fonts, and Font Info shows the version read-only.

  Version 1 projects no longer load; the `@create-font/source` README describes how to migrate one by hand.
- 8d95d93: Kerning keeps groups and per-master values. Glyphs carry `kerningGroups` (`left`, `right`), a kerning pair's side may name a group as `@name`, and a pair has either one `value` or per-master `values`. Builds resolve the most specific pair at each master and compile variable `kern` values; the editor previews kerning at the preview location, and the kerning tile edits the pair that applies, at the active master when the pair is per master. Glyphs imports keep `kernLeft`/`kernRight` groups and every master's kerning instead of expanding the default master to glyph pairs.
- 8d95d93: Glyphs metrics keys are native. Glyph and master-layer keys import from Glyphs (`metricLeft`, `metricRight`, `metricWidth`, and format 2's names), are stored in project files, are edited in the glyph inspector, and export back. "Update glyph" and "Update all" apply them as Glyphs does, references first, and report keys they cannot evaluate. Glyphs export also no longer mistakes reordered font info for an edit.
- 31aba2d: Font metrics can set `typoAscender` and `typoDescender` apart from the design ascender and descender. Builds write them, with the line gap, to both `hhea` and the `OS/2` typographic fields; the editor's ascender and descender guides stay on the design values, and Font Info edits both. Glyphs import reads the `typoAscender`, `typoDescender`, and `typoLineGap` master parameters (reporting hhea or per-master values that differ), and export writes edited values to the `typo` and `hhea` parameters of every master.

### Patch Changes

- 8d95d93: Round-trip Glyphs.app sources. Glyphs imports keep components and anchors as native per-layer data in editor source v6, and keep everything create-font does not model in a Glyphs interchange under `interchange/glyphs-app/`. The new `font export --glyphs=<file>` command writes the project back to Glyphs; an unchanged format 3 import exports byte for byte. Glyphs feature entries live in one sectioned `features/glyphs.fea` file when they compile, and formatting that file does not change the exported Glyphs code. Glyph sources gain an optional `category`: nonspacing marks compile with zero advance width, as Glyphs exports them. Open corners collapse only where every master recognizes them, so masters stay compatible, and `lowerInferredCorners` accepts an optional `accept` predicate for that.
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
- Updated dependencies [cd1dd28]
- Updated dependencies [31aba2d]
- Updated dependencies [cd1dd28]
  - @create-font/states@0.8.0
  - @create-font/target@0.1.0
  - @create-art/vector-geometry@0.0.6
  - @create-art/editor@0.2.5

## 0.9.6

### Patch Changes

- Updated dependencies [845d098]
  - @create-art/vector-geometry@0.0.5
  - @create-art/editor@0.2.4
  - @create-font/states@0.7.4

## 0.9.5

### Patch Changes

- 4170dc3: Upgrade the font and design editors to atom.io 0.54.0 and its standalone React bindings, preserving their shared state and editor interactions.
- Updated dependencies [4170dc3]
  - @create-font/states@0.7.3

## 0.9.4

### Patch Changes

- Updated dependencies [4044e8f]
  - @create-art/editor@0.2.3

## 0.9.3

### Patch Changes

- Updated dependencies [ea25f19]
  - @create-art/vector-geometry@0.0.4
  - @create-art/editor@0.2.2
  - @create-font/states@0.7.2

## 0.9.2

### Patch Changes

- cd55b47: Include the shared editor component styles in the create-font CLI browser stylesheet.
- e56860f: Add durable circular and squircle corner profiles with shared inset controls,
  deterministic lowering, safe adjacent-corner clamping, accessible numeric
  editing, undoable multi-master font edits, and output/compiler parity.
- 7c9c382: Add an Alt/Option alternate hotbar and keep keyboard-selected command and tile options visible.
- 0c0fca5: Crop the generated lowercase-a favicon to a centered square based on exact outline bounds, and visually unite overlapping positive contours without closing genuine counters.
- 207c441: Share accessible rich tooltips and make the create-design Tools tile a compact icon palette with distinct Direct Selection and Artboard shortcuts.
- eed238c: Add an accessible workspace font selector with isolated project RPC routes,
  reloadable project URLs, guarded saving, and project-scoped recovery drafts.
- 8818c4f: Share curvature-comb geometry and compact controls, then add selected-object comb diagnostics to create-design with object fill-topology-aware exterior normals.
- 87ccb07: Add a Moby-Dick preview sample, keep canvas text softly wrapped to 65 columns,
  and reduce the minimum canvas zoom from 25% to 5%.
- ee1891e: Add a live curvature comb visualization with gain, opacity, and side controls.
- 653eb46: Persist versioned named UI layouts from grouped home and project ui.json sources through the tile-management HUD in create-font and create-design, including supported locations reached through filesystem symlinks.
- 7c9c382: Share the configurable action hotbar with Create Design while preserving Create Font behavior.
- f99d64d: Infer conservative same-contour overlap-built corners from geometry and show authored overflow spans as subdued editor guides without changing ordinary overlapping contours.
- Updated dependencies [3fb4abf]
- Updated dependencies [cd55b47]
- Updated dependencies [1a9b87b]
- Updated dependencies [de6ecbb]
- Updated dependencies [cbbd99d]
- Updated dependencies [bd5d86f]
- Updated dependencies [6421beb]
- Updated dependencies [e56860f]
- Updated dependencies [3fb4abf]
- Updated dependencies [7c9c382]
- Updated dependencies [207c441]
- Updated dependencies [00c892a]
- Updated dependencies [8818c4f]
- Updated dependencies [bd38221]
- Updated dependencies [653eb46]
- Updated dependencies [7c9c382]
- Updated dependencies [46d635f]
- Updated dependencies [f99d64d]
- Updated dependencies [85b9bb9]
  - @create-art/editor@0.2.1
  - @create-art/vector-geometry@0.0.3
  - @create-font/states@0.7.1

## 0.9.1

### Patch Changes

- df5f8e6: Store independently established editor interaction facts in granular atom.io atoms, coordinate multi-fact commands and source reconciliation with transactions, require atom.io 0.51.1's commit-settled notifications and safe selector-family composition, use standard React bindings, and clean up browser navigation listeners when an editor unmounts.
- Updated dependencies [27b8d85]
  - @create-font/states@0.7.0

## 0.9.0

### Minor Changes

- a731f3b: Port the browser editors from Preact and the local Konva adapter to React 19 and react-konva.

### Patch Changes

- Updated dependencies [a731f3b]
  - @create-art/editor@0.2.0

## 0.8.0

### Minor Changes

- 8188be2: Separate the create-design browser editor from its CLI and server package,
  move shared editor foundations under create-art ownership, and make font-owned
  package directories explicit throughout the workspace. Move the product-neutral
  Preact Konva bindings into the product-neutral `@create-art` scope. Put
  canonical document initialization in the source package and extract headless
  design-model and PDF packages for browser and CLI consumers. Keep the
  fea-rs-wasm build and benchmark scripts runnable from their scoped directory.

### Patch Changes

- 7205533: Keep create-design rulers clear of tile lanes and theme the canvas for system appearance.
- 7390b70: Add shared tile control primitives and split create-design's Object, Transform,
  and Arrange inspectors into focused tiles. Keep their control layouts stable
  across selection states, use disabled controls for unavailable actions, and use
  a single pressed-button treatment for constrained proportions.
- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- efd3b76: Add full stroke appearance authoring, painted geometry interactions, and faithful vector output.
- dd3321b: Add persistent nested artwork groups with atomic selection, movement, duplication,
  group, ungroup, and stacking commands plus explicit group-content drill-down.
  Shared vector contours now expose the renderer's existing double-click and
  double-tap activation events for group drill-down.
- Updated dependencies [8188be2]
- Updated dependencies [c852f02]
  - @create-art/editor@0.1.1
  - @create-font/states@0.6.8
  - @create-font/target@0.0.3

## 0.7.10

### Patch Changes

- 2b737a0: Expose a product-neutral source review surface with semantic row, navigation adapter, comparison, and guarded selective-commit hooks while preserving create-font glyph review and Diff View.

  Initialize create-font source review in an actionable empty state so the first
  HEAD-to-working comparison can be requested.

- 9e5ee6c: Keep editor tooltips compact by resetting browser popover inset constraints.
- Updated dependencies [c5b4ace]
- Updated dependencies [76d6aa0]
  - @create-font/states@0.6.7

## 0.7.9

### Patch Changes

- 38e7d82: Share Konva canvas foundations and move the create-design canvas to Konva.
- e354211: Add shared font and design vector adapters with a neutral clipboard interchange boundary. Complete create-design Pen authoring with hard and smooth nodes, live Bézier handles, open and closed contour finalization, atomic undo and redo, and persisted vector objects. Defer the create-design Rule tool until it has a complete design-specific interaction.
- 13eda7d: Add shared authoritative vector gesture state machines and interactive scene components for font and design editing, including complete Pen drafts, Bézier handles, cancellation, shape placement, selection, and coordinate-correct transforms in both y-up and y-down canvases. Keep create-design persistence and history in its document adapter while deferring its Rule tool, and preserve create-font's responsive native Pen transactions and unselected preview marker. Add an issue-linked create-font tool itinerary, mounted interaction-lifecycle regressions, and CI-enforced Vitest coverage floors for the font-tool surface. Keep Pen commits responsive by using shallow revision dependencies for mounted font projections, compiling live fonts only while a Preview tile is present, coalescing whole-source persistence after an edit burst, and moving post-save full-font validation into an incremental source worker so edits do not block the renderer. Restore Shift-marquee selection inversion so every covered node or handle toggles its prior selection state, fully select pasted contours including their authored handles, and keep selected-contour fills, outlines, nodes, and screen-constant selection rings aligned with the pointer while controlled Konva nodes rerender. Let the full-width invisible edge hit target initiate the same selected-contour drag as the visible stroke.
- 216946d: Let applications provide tile registries so font and design editors share workspace tiling behavior, and migrate create-design's complete tool and inspector UI into managed tiles.
- Updated dependencies [13eda7d]
  - @create-font/states@0.6.6

## 0.7.8

### Patch Changes

- ccd346e: Build and test the browser and server workflow with Node while retaining Bun runtime compatibility.
  - @create-font/states@0.6.5

## 0.7.7

### Patch Changes

- 475f2f7: Replace SharedWorker source coordination with server-authoritative ordered unit deltas, direct revision-guarded writes, snapshot recovery, and faster dirty-edit persistence.
- Updated dependencies [475f2f7]
  - @create-font/states@0.6.4

## 0.7.6

### Patch Changes

- 6601452: Keep live font previews updating by freezing incompatible glyphs to their default master while preserving strict export validation.
- e610e37: Add persisted glyph measuring rules, derived one-dimensional form and counterform measures, and the Rule canvas tool.
- 1f74d99: Allow whole-contour selection by double-clicking outline segments in Transform mode.
- Updated dependencies [6601452]
- Updated dependencies [e610e37]
  - @create-font/states@0.6.3

## 0.7.5

### Patch Changes

- 9ed0716: Keep glyph undo and redo active while editing an outline at a text caret.

## 0.7.4

### Patch Changes

- 0874e0d: Visualize native textarea selection ranges on the glyph canvas across lines and Unicode text.
- 7d0b55c: Allow marquee selection from outline helper targets and reduce point helper sizes while keeping segment targets forgiving.
- 5ff7ace: Add persisted pair kerning, canvas editing controls, and conventional GPOS Pair Adjustment compilation.
- f87a70c: Compile live editor fonts and render Preview tiles through managed browser FontFace resources.
- 04000ab: Compile Adobe feature sources into GSUB tables and apply enabled substitutions in the Canvas preview.
- eed4136: Add center-pivot rotation with Shift-based 15 degree snapping to the Transform tool.
- Updated dependencies [5ff7ace]
- Updated dependencies [f87a70c]
- Updated dependencies [04000ab]
  - @create-font/target@0.0.2
  - @create-font/states@0.6.2

## 0.7.3

### Patch Changes

- c3ababf: Keep tiled editor columns clear of the action hotbar, pass empty column space through to the canvas, and show measured scroll overflow edges.
- 6670af3: Support tangent-aware Alt/Option dragging for multi-node outline selections
- 07221ff: Paste single-layer outline copies across masters of the same glyph.
- c28c938: Initialize canvas views one-third into their first usable viewport.
- ae3d43e: Prevent loading-screen layout shift and remove obsolete diff overlays that collided with tile management controls.

## 0.7.2

### Patch Changes

- ed751e8: Add bounded Git snapshot comparison, visual diff review, and guided selective commits.
  - @create-font/states@0.6.1

## 0.7.1

### Patch Changes

- 9cc75e0: Add subtractive Shift-marquee selection and safe outline cutting with Mod-X.
- 613f9fb: Select paths from compatibility order and invert exact outline selections
- dde1031: Keep generated favicons in sync with live system color preference

## 0.7.0

### Minor Changes

- 8a36d1f: Add previous and next master commands with wrapping navigation and Action Hotbar support.

### Patch Changes

- 61e9d52: Render additive path overlaps correctly in Glyph Library previews.
- 61e9d52: Propagate Preview Tile color presets to rendered glyph foregrounds.
- 4f41584: Move one hard node with Alt or Option while keeping its authored handle endpoints fixed.

## 0.6.0

### Minor Changes

- 9f0fe7d: Store outlines independently per master, migrate v3/v4 shared topology to the
  v5 source model, validate interpolation compatibility explicitly, preserve
  authored paths during export, and add master comparison plus path-order tools.

### Patch Changes

- Updated dependencies [9f0fe7d]
  - @create-font/states@0.6.0

## 0.5.0

### Minor Changes

- a325bed: Add a point-cut Knife tool and explicit drag-end joining for open contour endpoints, backed by atomic multi-master topology transactions.
- 7dfefd2: Add Rect and Ellipse outline tools with constrained square and circle gestures,
  multi-master projection, and atomic complete-contour history edits.
- abbaed8: Allow editor number fields to evaluate and normalize basic arithmetic expressions when committed.

### Patch Changes

- b64038b: Move every selected outline node together during keyboard nudges, including repeated and modified Arrow presses.
- 80bcc77: Keep the Command Palette open while dragging multiple commands into hotbar slots.
- d946e2e: Coalesce Pen hover and drag previews to the latest input once per animation frame.
- 829bcd6: Constrain Select handle drags, nudge selected handles, and slide soft nodes along fixed tangent controls.
- 2a2f1eb: Draw rectangles and ellipses from their center and resize transform selections around their center while Alt or Option is held.
- 53cfdff: Add independent, vertically filling preview tiles with local proof text, samples, variation controls, typography sizing, and color presets.
- 716ccd1: Render open contours as thin strokes without implicitly filling or closing them.
- 585a2af: Toggle every eligible selected outline node between hard and soft in one atomic Enter action.
- Updated dependencies [b64038b]
- Updated dependencies [829bcd6]
- Updated dependencies [a325bed]
- Updated dependencies [7dfefd2]
- Updated dependencies [585a2af]
  - @create-font/states@0.5.0

## 0.4.0

### Minor Changes

- 4365720: Publish the editor as a standalone browser artifact and load it from create-font's production dependency instead of embedding it in the CLI bundle.
- 7c44ab6: Add modifier-aware Bézier Pen constraints, context-aware pointer-aligned drag-out handles, and atomic bidirectional endpoint handle authoring with clear replacement previews, drawing-direction-aware single-node path resumption, and click-to-harden dangling-handle cancellation for open contours.
- 6f81421: Add a responsive tiling workspace and a persistent, command-backed action hotbar to the canvas editor.

### Patch Changes

- adb48ef: Make canvas Up/Down navigation follow variable-width text lines with native selection semantics, and derive nullable glyph focus from the typing caret instead of defaulting inspector state to O.
- b4028b3: Keep pasted outlines selected, drag selected geometry from owned path segments, add a nine-origin selection dimensions tile with workspace-synchronized proportional scaling controls and command, and let the Command Palette trigger fill the available header space at narrow viewport widths.
- d2446a5: Support reversing open contours and add atomic horizontal and vertical path inversion actions.
- Updated dependencies [7c44ab6]
- Updated dependencies [d2446a5]
  - @create-font/states@0.4.0

## 0.3.0

### Minor Changes

- 2a4acc5: Add larger modifier-based numeric and node steps, explanatory disabled-control
  tooltips, tool-appropriate canvas cursors, and a hold-E momentary glyph preview.
- a5dc666: Make node, handle, and path selection and dragging more forgiving with
  deterministic, zoom-stable hit resolution and a 24-screen-pixel maximum target
  radius, and raise the canvas zoom limit to 1000%. Add an opt-in Visual Debug
  command that overlays the effective selection targets for nodes, handles, and
  paths.
- 0de6bd8: Visualize non-overlapping vertical-metric overshoot bands and distinguish exact
  metric-line alignment from overshoot-only alignment with canonical state
  classifiers and dedicated canvas halos.

### Patch Changes

- Updated dependencies [f51bcf5]
- Updated dependencies [0de6bd8]
  - @create-font/states@0.3.0

## 0.2.0

### Minor Changes

- 4541636: Add conventional cubic Bézier Pen gestures with click-drag handle creation,
  curve previews, pointer capture, contour closure, and atomic multi-master state
  updates.
- 4541636: Add portable outline copy and paste for nodes, handles, and contours across
  glyphs, browser tabs, and windows, with atomic multi-master state updates.
- 4541636: Add Option/Alt-click conversion of straight segments into curves with
  one-third-length handles and atomic multi-master editing history.
- 4541636: Add rigid multi-control dragging that snaps the selected group's edges and
  centers while preserving the selection's internal geometry.
- 4541636: Add straight-segment projection guides so dragged points can interpolate and
  extrapolate along the line shared with an adjacent node.
- 4541636: Add Shift-constrained horizontal and vertical movement for individual nodes,
  multi-node selections, and Pen placement, with live constraint guides.

### Patch Changes

- 4541636: Keep dragged node controls visually synchronized with their committed snapped
  outline positions.
- 4541636: Synchronize the visible canvas caret when keyboard navigation changes the
  selection in the editor's backing textarea.
- Updated dependencies [4541636]
- Updated dependencies [4541636]
- Updated dependencies [4541636]
  - @create-font/states@0.2.0

## 0.1.0

### Minor Changes

- 2abe981: Add precise glyph metrics, node and metric snapping, mixed-control alignment,
  transform-selection bounds, whole-path selection, Pen segment splitting, path
  reversal, and first-node editing with atomic Undo/Redo history.
- 2abe981: Add configurable per-metric overshoot zones and a shared vertical-metric model
  for source round trips, canvas guides, snapping, and node alignment halos.
- 2abe981: Add the polished source bootstrap, dynamic document title and font favicon,
  shortcut tooltips, SharedWorker validation, and entity-scoped editor rendering
  needed for responsive multi-tab editing and fast timeline actions.

### Patch Changes

- Updated dependencies [2abe981]
- Updated dependencies [2abe981]
  - @create-font/preact-konva@0.1.0
  - @create-font/states@0.1.0
