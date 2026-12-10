# Glyphs 4 round-trip roadmap

Draft, 2026-12-08. Companion to the main [roadmap](roadmap.md); it covers what
create-font needs before a `.glyphs` file can go Glyphs → create-font → Glyphs
without losing work.

## Status

Updated 2026-12-08, measured against the Theia sample: Glyphs 3 and "Glyphs 4"
saves of one font, plus Glyphs' OTF exports at wght 30, 100, and 140.

Done:

- **Lossless round trip of format 3** (phases 0 and 1). `create-font <name>
  --from=<file>.glyphs`, then `font export --glyphs=<out>.glyphs`, writes both
  Theia files back byte for byte. All 717 glyphs regenerate from native state.
  Data create-font does not model is kept in `interchange/glyphs-app/` inside
  the font directory (decision 2: the sidecar).
- **Native components and anchors** (phase 2 model and semantics), in editor
  source v6. Theia imports with 1,291 components and 350 anchors.
  - Nested, rotated, and mirrored components compile.
  - Cycles and masters that disagree on components are projection errors.
  - Alignment values are stored but not acted on yet (phase 3).
- **Feature code.** Entries create-font can compile go to
  `features/glyphs.fea`, one marked section per Glyphs entry. Everything else
  stays in interchange. Running the project formatter over the file does not
  change the exported Glyphs code. All of Theia's feature code compiles.
- **Layout compilation** (phase 7 layout). Shaping the Theia build with
  HarfBuzz matches Glyphs' OTFs for every string tested at wght 30, 100, and
  140: 75,157 contextual-alternate strings, 21,261 mark strings, 286 `locl`
  strings, and 3,600 optional-feature strings. `GDEF` classes match for all
  678 glyphs.
  - Feature code: named and inline classes, multi-glyph rules, feaLib's
    lookup splitting, `lookupflag` and mark filtering sets, named lookups,
    `languagesystem`/`script`/`language`, and `aalt`.
  - Positioning in feature code: single, pair (glyph pairs win over class
    pairs, as in feaLib), cursive, mark-to-base, mark-to-ligature, and
    mark-to-mark with `markClass`, contextual rules and `ignore pos`,
    `anchorDef`, and `valueRecordDef`. Brahmin Roman's automatic `cpsp`
    compiles.
  - `GDEF` from glyph category, anchors, and names; `mark` and `mkmk` from
    anchors propagated through components, with variable positions.
  - Automatic features regenerate from glyph names at build and export, as in
    Glyphs. The generator reproduces Theia's ten automatic entries exactly.
  - Projects not imported from Glyphs get the same automatic features,
    generated at every build from glyph names and compiled ahead of the
    project's own feature files. A feature or class the project defines
    replaces its generated version, and the generated `aalt` also references
    the project's own one-to-one features.
- **Group kerning** (phase 4 kerning). Glyphs' `kernLeft` and `kernRight`
  import as glyph `kerningGroups`, and every master's kerning imports as
  pairs whose sides are glyphs or `@group`s, with a value per master. Builds
  resolve exceptions as Glyphs and UFO do (glyph and glyph, then glyph and
  group, then group and glyph, then group and group) at each master, and
  compile variable `kern` values. The editor previews kerning at the preview
  location and edits the pair that applies at the active master. Brahmin
  Roman imports its 982 kerning values in 5 masters, but does not build yet:
  its intermediate masters solve to non-integer outline deltas.
- **Glyphs' export conventions.**
  - A glyph `category`: nonspacing marks compile with zero advance, as in
    Glyphs.
  - U+00A0 maps to `space`.
  - Open corners collapse only where every master recognizes them, so masters
    stay compatible.
- **Build parity** (phase 7), checked against the Theia OTFs.
  - Every advance and every code point matches at all three weights.
  - Outlines match within 2 units for 669 to 671 of 676 glyphs.
  - The rest is the G family, whose OTFs come from a later revision of the
    source, plus 1 to 4 pixels of interpolation rounding.

Not done:

- **Format 4** (deferred until there is a real format 4 font). Glyphs 4
  keeps a format 3 file in format 3: a Theia save from build 4208, with glyphs
  deleted, is still `.formatVersion = 3`, and round-trips byte for byte. The
  v4 specification allows both values for `.formatVersion`.
- **Exporting format 2.** This is refused with a message.
- **`table` blocks, device tables, and variable values in feature code.**
  These are `fea.unsupported`, as are contour-point anchors and
  `MarkAttachmentType`.
- **Feature-code positioning in the editor preview.** Builds apply `pos`
  rules; the preview shows kerning and anchor-based marks only.
- **Cursive attachment from `entry` and `exit` anchors.** Feature code can
  write `pos cursive`, but `curs` is not generated from anchors yet. None of
  the samples has these anchors.
- **Previewing optional generated features.** Projects not imported from
  Glyphs compile their generated automatic features in builds, checks, the
  feature language server, and the editor's preview analysis, but the
  preview's feature switch turns all optional features on or off together.
  The preview regenerates automatic code for the saved glyphs, so unsaved
  glyph edits show in it after they are saved.
- **Editing anchors and components.** Anchors propagate for layout, and the
  editor shows them, but neither anchors nor components can be edited on the
  canvas yet. Automatic alignment follows sidebearing, width, and metrics-key
  edits; it will follow anchor edits once they exist.
- **Metrics keys with several glyphs or a measuring height.** Keys such as
  `=H+n` or `=H@200` are kept and exported but not applied; "Update metrics"
  reports them. Keys on non-master layers stay with those Glyphs-only
  layers.
- **Writing back derived font info.** Kerning, the family name, version,
  vertical metrics, axes, masters, and instances are written back. Fields
  import derives (Windows metrics, line gap, name records other than the
  family, style classes, instance PostScript names) and adding, removing, or
  changing the default master are not; export names each one that changed.
- **Brace and bracket layers** (deferred until a real font needs them; none of
  the samples has one). They import as Glyphs-only layers and export
  unchanged, but cannot be edited and are not compiled: a glyph with a brace
  layer builds from its masters alone, and a glyph with a bracket layer builds
  without the alternate. Import warns about both. See phase 5.
- **Editing other special layers.** Backup and background layers are kept for
  export but cannot be edited.

## Where we started

`@create-font/glyphs-app` was a one-way importer:

- The parser accepts format versions 2 and 3 only; a file declaring
  `.formatVersion = 4` is rejected as `glyphs.unsupported_version`.
- `.glyphspackage` directories are refused by the CLI.
- There is no writer of any kind.
- Lowering is deliberately lossy. Components are flattened to contours.
  Anchors, guides, backgrounds, special layers, per-master metrics, per-master
  kerning, and instance parameters are dropped with warnings. Kerning classes
  are expanded to glyph pairs. Quadratic nodes are an error.
- Editor source v5 has no place to put any of that: a layer is
  `advanceWidth`, `leftSideBearing`, and `contours`.
- Target v1 has no composite glyphs and no GPOS mark attachment.

The two checked-in samples show what real files lean on. Both are format 2.

|                                      | `Brahmin Roman.glyphs` | `manufab.glyphs` |
| ------------------------------------ | ---------------------- | ---------------- |
| glyphs                               | 831                    | 121              |
| layers containing components         | 2933                   | 18               |
| components with an `alignment` value | 541                    | 2                |
| layers with anchors                  | 574                    | 10               |
| `leftMetricsKey` / `rightMetricsKey` | 84 / 55                | 26 / 17          |
| left / right kerning groups          | 62 / 45                | 16 / 15          |
| layers with `associatedMasterId`     | 12                     | 0                |

Brahmin Roman is mostly composites. Flattening it turns about 2900 component
layers into copied outlines that no longer follow their base glyphs, which is
why components come first below.

## What "round-trip" should mean

Three levels, each a usable stopping point:

1. **Untouched data survives.** Import then export with no edits reproduces
   the file, ideally byte for byte, so Git diffs of the `.glyphs` file stay
   quiet.
2. **Modelled data survives edits.** Anything create-font can edit (outlines,
   components, anchors, metrics, kerning) is written back in Glyphs' own terms,
   not as a flattened approximation.
3. **Both tools build the same font.** create-font's compiled output matches a
   Glyphs or fontc export of the same source within a stated tolerance.

### Recommended approach: model what matters, carry the rest

- Anything that changes outlines, metrics, or layout becomes native editor
  state.
- Everything else (userData, custom parameters, display strings, hint
  records, editor UI state, unknown keys) is carried per entity in an opaque
  passthrough bag and written back verbatim.
- Glyphs identifiers (master UUIDs, layer IDs, instance IDs) are kept so
  export re-attaches data to the right entity.

The alternative, promoting every Glyphs concept to native state, makes
create-font's model a copy of Glyphs' and still breaks whenever the format
gains a key. The v4 spec's changelog has entries dated July and November 2026,
so that will keep happening.

## Phase 0: fixtures, v4 parsing, and a writer

No model changes. This gets level 1 for the plist layer and makes every later
phase testable.

- Accept `.formatVersion = 4` in the parser. The property-list dialect is the
  same; the differences are in keys and value ranges.
- Write an OpenStep plist serializer that follows Glyphs' conventions:
  alphabetically sorted keys, one element per line, compact one-line tuples,
  trailing commas in multi-line arrays, `1`/`0` booleans, numeric-looking
  strings always quoted.
- Test parse → write byte identity on every fixture.
- Read and write `.glyphspackage`: `fontinfo.plist`, `order.plist`,
  `UIState.plist`, `glyphs/*.glyph`, plus v4's `kerning.plist`, `note.md`, and
  `features/*.fea`.
- **Get real Glyphs 4 files.** The SDK ships no v4 sample, and both of ours are
  format 2. Without fixtures saved by Glyphs 4 itself, byte identity and
  several details below are unverifiable.

Things to settle against real files, because the spec is silent or sources
disagree:

- how a literal `"` is escaped, and float formatting;
- which default values and empty collections are omitted;
- a third-party report that Glyphs 4 writes `:true` / `:false` for some
  booleans, which contradicts the spec;
- whether new Glyphs 4 files default to format 4 (the handbook and the forum
  disagree). Existing format 3 files stay format 3 when Glyphs 4 saves them.

## Phase 1: passthrough and a minimal exporter

- Add a per-entity passthrough store to the source directory, kept apart from
  canonical editor units so native JSON diffs stay readable.
- Record the Glyphs identity of each font, master, instance, glyph, and layer.
- Add `font export --to=glyphs`. It rebuilds the document from native state
  plus passthrough.
- Test the fixpoint: import → export → import yields identical editor state,
  and the exported text matches the original wherever nothing was modelled
  lossily.
- Normalise across versions on import and choose the output version on export.
  Differences the v4 specification marks as starting in version 4:
  - the default family name moves from `familyName` into `properties`
    (`familyNames`);
  - anchor `userData` moves into `attr`;
  - colors go from 0–255 to normalised 0–1;
  - `strokePos` changes range (v3 outside 0 … inside 1; v4 inside −1 …
    outside 1);
  - cap hints may omit `target`;
  - Smart Glyph layers add glyph-local axis values to `coordinates`;
  - the `Color Palettes` parameter has a new structure.

  New keys: `kerningContext`, an optional instance `id`, and radial gradient
  `angle`, `startRadius`, and `endRadius`.

Until phase 2 lands, export must refuse or loudly warn when a flattened
composite would overwrite a component layer.

## Phase 2: components and anchors as native state

This is the core change and needs editor source v6.

### Model

- A layer holds an ordered list of **shapes**: a contour or a component.
- A component has:
  - a referenced glyph by stable `GlyphId`;
  - position, scale, rotation, and slant (Glyphs stores these decomposed, not
    as a matrix; keep them decomposed so they write back exactly);
  - alignment mode (Glyphs: −1 disabled, 0 default, 1 forced, 3 horizontal
    only);
  - an optional named attachment anchor, for bases with several candidates;
  - an optional master override, for pulling a different master's outline;
  - smart-component values, carried opaquely until phase 6.
- A layer holds named **anchors** with positions.
- Migration from v5 is mechanical: every existing contour becomes a contour
  shape.

### Semantics

- Resolution moves from the importer into `@create-font/states`. The importer
  already has cycle detection, depth and size limits, and per-master
  expansion; that logic becomes a projection step.
- Interpolation compatibility extends to shapes: shape _n_ maps to shape _n_,
  kinds must match, and a component must reference the same glyph in every
  master.
- A glyph file stays one undo timeline. Editing a base glyph re-projects its
  dependents without rewriting their files, which fits the existing
  one-unit-per-glyph contract.
- Projection flattens components for target v1, so builds keep working before
  the target learns composites.

### Editor

- Insert, replace, reorder, and decompose components.
- Double-click a component to edit its base glyph in place.
- Show, add, move, and rename anchors.
- Show which glyphs use the current glyph before a destructive edit.

## Phase 3: automatic alignment, metrics keys, and recipes

This is what makes diacritics maintainable rather than merely representable.

- **Automatic alignment** (done). The base sits at the origin and gives the
  width; each later component attaches its `_name` anchor to the latest
  `name` anchor before it, so marks stack; unattached components keep their
  place, except in ligatures, which are set side by side. Against the Theia,
  Brahmin Roman, and manufab corpus, every multi-component layer whose base
  sits at the origin matches Glyphs' saved positions. Glyphs does not flag
  the layers it leaves alone (raised numerators, a rotated `n`), so a layer
  counts as aligned while it matches, and edits keep matching layers
  matched. Widths follow only where they matched too; composites widened by
  metrics keys or by hand keep theirs. Respacing a base moves its outlines,
  components, and anchors together.
- **Metrics keys** (done). `metricLeft`, `metricRight`, and `metricWidth`
  (v2: `leftMetricsKey` and friends) on glyphs and master layers are native
  `metricsKeys`, edited in the glyph inspector. "Update metrics" applies
  them, references first: a glyph name, `=|` for the opposite side, a number,
  and one arithmetic step. A layer's own key takes precedence over the
  glyph's, and a width key over the right side.
- **Glyph recipes.** Glyphs builds `aacute` from `a + acutecomb` using its
  glyph database. create-font needs its own recipe source (an AGL-derived
  table plus per-project overrides) to offer "add missing composites". This is
  the "arbitrary reuse" entry point for anything that is not a diacritic.
- **Glyph facts.** Category, subcategory, script, production name, tags, and
  sort name. They drive automatic features and export naming.

## Phase 4: per-master metrics and group kerning

Both are currently flattened on import and would corrupt a file on export.

- Per-master vertical metrics, including custom metrics, with font-level
  definitions and per-master values (`metrics` / `metricValues`). Same shape
  for stems and numbers. Numbers are referenced from feature code as tokens.
- Kerning groups on glyphs (`kernLeft`, `kernRight`, `kernTop`,
  `kernBottom`) and group-to-group, group-to-glyph, and exception pairs, per
  master. The build expands; the source must not. Done for `kernLeft` and
  `kernRight`: glyphs carry `kerningGroups`, pairs name a group as `@name`
  and hold a value per master, and the build compiles variable `kern`.
  Vertical groups stay in passthrough.
- `kerningRTL` and `kerningVertical` as separate tables.
- v4 `kerningContext`: carry it in passthrough. The spec lists the key without
  explaining what a context is.
- Features: keep the `automatic` flag, `disabled` state, and notes per
  feature, class, and prefix. An automatic feature is regenerated by Glyphs,
  so exporting stale code as manual would silently freeze it.

## Phase 5: special layers

- **Intermediate ("brace") layers.** A per-glyph extra master at a location
  given by layer `attr.coordinates`. create-font has font-wide intermediate
  masters; this needs per-glyph sparse sources and sparse variation data,
  which target v1 explicitly excludes.
- **Alternate ("bracket") layers.** `attr.axisRules` swaps outlines over an
  axis range. This needs feature variations (`rvrn`) or generated alternate
  glyphs.
- **Backup layers, backgrounds, guides, annotations.** Editor-only. Model
  backgrounds and guides if the editor wants them; otherwise passthrough.
- **Color layers** (`color`, `colorPalette`, `svg`, `sbixSize`). Passthrough
  until a color profile exists.

## Phase 6: smart components and v4-only constructs

Preserve first; model only where there is demand.

- **Smart components.** A glyph declares local axes, extra layers sit at the
  poles, and each component picks values in `piece`. v4 adds a glyph-level
  `axes` array and puts glyph-local coordinates in layer `attr.coordinates`.
  How that relates to the older `partsSettings` is not stated. This is
  effectively a per-glyph design space, so it should reuse the phase 5 sparse
  source machinery.
- **Corner, cap, segment, and brush components.** Stored as `hints` with a
  `type`. create-font already has live-corner metadata on nodes; map where the
  meaning matches and pass the rest through.
- **Shape groups** (`shapeGroup`, `attr.group`), **image shapes**, and
  **variable strokes** (`strokeWidth` may be an expression in v4).
- **Higher-order interpolation** (`hoi` node attributes) and the newer node
  types (Hobby, spiral, quartic).
- **Quadratic nodes**, which are an import error today.

Any of these that create-font cannot evaluate should block a build with a
clear diagnostic rather than produce wrong outlines. Passthrough alone is
enough for export.

## Phase 7: build parity

Level 3. This can proceed in parallel after phase 2.

- Composite `glyf` records with component deltas in `gvar`, falling back to
  flattening when a transform cannot be expressed.
- GPOS `mark` and `mkmk` from anchors, `kern` from group kerning, and a GDEF
  with glyph classes. Done. `kern` expands groups to glyph pairs with
  per-master values in the build; the source keeps the groups.
- Sparse `gvar` and feature variations, for phase 5.
- A comparison harness: build the same source with create-font and with fontc
  or a Glyphs export, then diff glyph outlines, advances, and shaped sample
  text. Note that glyphsLib has declined to add v4 reading and points to
  fontc.

## Also missing

- **Instances.** Custom parameters, `instanceInterpolations`, name
  properties, style linking, and export flags are dropped today. Variable-font
  settings live on a `type = variable` instance in Glyphs 3 and later.
- **Localized names** and the rest of `properties` (designer, license, and
  so on).
- **Glyph order.** v2 keeps it in a custom parameter, packages in
  `order.plist`.
- **A manual verification step.** Glyphs runs only on macOS and the
  development machine is NixOS, so "opens cleanly in Glyphs 4" cannot be
  automated here. Someone has to open exported files in the app before each
  phase is called done.

## Decisions needed

1. **One-shot or ongoing?** If a designer keeps working in Glyphs while others
   use create-font, level 1 byte stability and phase 1 passthrough are
   essential. If this is a migration path with an escape hatch, levels 2 and 3
   matter more and byte identity can be dropped.
2. **Where passthrough lives.** A sidecar tree inside the font directory
   (recommended) or foreign fields inside each native unit.
3. **Which format the exporter writes.** Format 4 only, or format 3 as well
   for collaborators still on Glyphs 3. Glyphs 3 cannot open format 4 files.
4. **How far to chase Glyphs' automatic alignment.** Exact parity, or a
   documented subset with stored positions as a fallback.

## Sources

- Glyphs file format v4 and v3 specifications, GlyphsSDK `Glyphs4` branch:
  <https://github.com/schriftgestalt/GlyphsSDK/tree/Glyphs4/GlyphsFileFormat>
- glyphsLib issue 1189, "Support reading Glyphs 4 sources":
  <https://github.com/googlefonts/glyphsLib/issues/1189>
- glyphs4to3, a third-party v4 → v3 reader shim (unverified claims are marked
  as such above): <https://github.com/displaay/glyphs4to3>
- Glyphs Handbook, automatic feature generation:
  <https://handbook.glyphsapp.com/automatic-feature-generation/>
- Glyphs Handbook, source formats:
  <https://handbook.glyphsapp.com/source-formats/>
- Glyphs forum, "Glyphs 4 and backward compatibility":
  <https://forum.glyphsapp.com/t/glyphs-4-and-backward-compatibility/36824>
