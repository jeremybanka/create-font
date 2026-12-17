# @create-font/source

`@create-font/source` is the deterministic file boundary for
[`@create-font/states`](../states/README.md). It defines both:

- a complete-document codec for interchange, migrations, and in-memory
  backends;
- the repository directory contract used by the development server.

Both representations map directly to `EditorFontSource`.
Stable IDs, author ordering, master-local outlines, locations, cmap
references, relative incoming/outgoing handles, soft/hard node modes, and
each contour's explicit `closed` state, plus editor-only note and color fields,
all cross the boundary in the same form emitted by the state graph.

## External source importers

The native directory and document codecs stay format-focused. Glyphs.app text
parsing, its source AST, and explicit lowering into this format live in
[`@create-font/glyphs-app`](../glyphs-app/README.md).

## Project source directory

The directory is deliberately shaped around the state graph's useful remote
loadable identities:

```text
create-font.json
package.json
names.json
metrics.json
style.json
axes/
  index.json
  <indexed path>.json
masters/
  index.json
  <indexed path>.json
instances/
  index.json
  <indexed path>.json
glyphs/
  index.json
  <indexed path>.json
cmap/
  index.json
  <indexed path>.json
```

- `create-font.json` has its own `create-font.source` format/version and separately
  declares the editor snapshot format/version it assembles. Its `createdAt`
  (an ISO 8601 UTC time such as `2020-04-20T16:01:04Z`) is the font's birth
  date: written once when the project is created or imported, it becomes
  `head.created`.
- `package.json` makes the font an npm package, so changesets and other
  release tools can version it. Its `version` is the font's semantic version.
  create-font keeps the file's other fields and only writes `version`, which
  the editor shows but never changes. Builds derive `head.fontRevision`
  (minor × 10 + patch in three decimals, so 0.4.0 is 0.040), the version
  string (`Version 0.040; 0.4.0`), and the unique ID from it.
- `names.json`, `metrics.json`, and `style.json` correspond directly to the
  state graph's compact singleton atoms. `names.json` holds the vendor ID,
  and `"versionInFamilyName": true` adds the version to the family, so Theia
  0.4.0 installs as "Theia 0.4.0" beside other releases. Optional strings
  `copyright`, `designer`, `description`, `designerUrl`, `license` and `licenseUrl`
  populate OpenType name IDs 0, 9, 10, 12, 13 and 14 respectively. Use the
  license notice a font reader should display in `license`. The npm package's
  SPDX expression stays in `package.json`. Glyphs 3 and 4 use the default
  translation and preserve other languages. Glyphs 2 supports import only.
  `metrics.json` holds
  the em size (`unitsPerEm`) and the smallest readable size (`lowestPpem`).
  In `style.json`, `"monospaced": true` says every glyph with a width has
  the same one. Builds set `post.isFixedPitch` and PANOSE's spacing digit
  from it, and warn about any glyph whose width differs. `panose` classifies
  the font by name, for example
  `"panose": { "familyKind": "latinText", "weight": "medium" }`. The family
  kind (`latinText`, `latinHandWritten`, `latinDecorative`, `latinSymbol`,
  or `any`) decides which digits follow, each digit takes the names in the
  PANOSE 2.0 specification, and an omitted digit is `any`. The spacing digit
  is left to `monospaced`, and a monospaced font without `panose` is
  classified as Latin Text.
- `head.modified` is not source. Builds take it from the last commit that
  touched the font's directory, so commits elsewhere don't change the font.
  That needs the history: a shallow clone can't tell, and neither can a font
  outside git or not yet committed, so the build warns and uses `createdAt`.
  A blobless clone (`git clone --filter=blob:none`, or `actions/checkout`
  with `fetch-depth: 0` and `filter: blob:none`) has the history without
  downloading old file contents.
- each entity family has an ordered `index.json` whose entries pair an
  identity with an explicit safe relative path.
- `masters/index.json` also owns the default-master reference.
- An optional master `stemWidths` object holds `horizontal` and `vertical`
  arrays in design units. Keep slots aligned across masters. Zero marks
  an unused slot. The first active width in each direction is dominant.
- CFF2 hinting reads `metrics.json` overshoot depths from design guides.
  A master can add an `alignmentZones` array. Entries such as
  `{ "name": "xHeight", "position": 840, "overshoot": 30 }` override the
  matching design line. Use a negative overshoot for a bottom zone.
  Give additional zones a unique name in the default master. Other masters
  inherit those zones and can override them by name.
- axes, masters, instances, and character mappings each have one unit per
  atom-family identity.
- each indexed glyph file is one complete glyph timeline unit: glyph facts,
  complete independently authored outlines for all master layers.

### Migrating from source version 1

Version 1 projects had a `metadata.json` and kept the version in
`names.json`. create-font no longer reads them; migrate a project by hand:

1. Add a `package.json` with a `name`, `"private": true`, and a `version`
   read from `fontRevision`: the integer part is the major version, and the
   three decimals are minor × 10 + patch, so 1.1 (1.100) is `1.10.0` and 1.005
   is `1.0.5`.
2. Move `unitsPerEm` and `lowestPpem` from `metadata.json` to `metrics.json`,
   and `vendorId` to `names.json`.
3. Move `createdAt` from `metadata.json` to `create-font.json` as an ISO 8601
   UTC time: the old value is seconds since 1904, so subtract 2082844800 for
   Unix seconds. Without one, use the date the font was first committed.
4. Delete `metadata.json`, its `modifiedAt`, and `uniqueId` and `version` from
   `names.json`.
5. Set `"sourceVersion": 2` in `create-font.json`.
6. In a pnpm workspace, add the font's directory to `pnpm-workspace.yaml` if
   it isn't covered, and run `pnpm install`.

The explicit indexes mean IDs and code points remain application identities
rather than being treated as raw filenames. Existing repositories can retain
arbitrary indexed paths through renames and reordering. The exported
`default*UnitPath` functions are only portable initial-path policies.

`sourceUnitDescriptors` exposes unit kinds, singleton paths, collection
inventory, and validators for server/RPC routing. Each file kind has a named
Zod schema, and `jsonSchemaForSourceUnit(kind)` generates its JSON Schema
Draft 2020-12 representation.

Server and tooling code should import the package root. Browser code should
import `@create-font/source/browser`, which exposes directory assembly, splitting,
path helpers, and structural file types without including Zod or the per-unit
schema implementation. The workspace server validates every unit before the
browser receives it; the browser codec verifies index relationships and runs
the whole-editor-source validator after assembly.

In an `ss01` through `ss20` block, add a single English label for the
stylistic set with `featureNames`. The compiler links the feature to a
Windows English name record. Other languages produce a diagnostic.

```fea
feature ss01 {
  featureNames { name "Alternate 4"; };
  sub four by four.ss01;
} ss01;
```

For a horizontal ligature, place a `caret` anchor in the glyph layer at
the insertion point between characters. For multiple positions, name them
`caret_1`, `caret_2` and so on. Use the same names across masters. The
compiler uses the x coordinates in ascending order and interpolates them
with the other anchors. Only anchors on the ligature itself contribute.
The default master supplies the position when another master lacks one.

Adobe feature source is parsed by upstream `fea-rs` through
`@create-font/fea-rs-wasm`. `parseFeaSyntax(source)` returns a JSON projection
of its complete lossless concrete syntax tree, including trivia and UTF-8 byte
ranges. `parseFea(source)`
projects the substitution forms currently consumed by create-font into the
existing source-located IR, whose ranges use JavaScript UTF-16 offsets. Node
imports initialize the parser synchronously; browser consumers initialize it
once before parsing:

```ts
import {
	initializeFeaParser,
	parseFea,
	parseFeaSyntax,
} from "@create-font/source/browser"

await initializeFeaParser()
const syntax = parseFeaSyntax("feature liga { sub f i by f_i; } liga;")
const substitutions = parseFea("feature liga { sub f i by f_i; } liga;")
```

`analyzeFeaProject({ entries, sources, glyphs })` is the reusable,
filesystem-independent project analysis boundary used by build, live source
validation, `font check`, and the feature language server. `entries` contains
indexed project-relative paths, `sources` includes entry and include-only source
text, and `glyphs` supplies stable IDs, names, and export state. Its
deterministic result separates source-located diagnostics, analyzed documents,
literal substitutions for the editor's preview shaper, and the compiled
`layout`. The compiler follows feaLib: a feature block gets one lookup, split
where the lookup type or flags change; named lookups are shared by reference;
`languagesystem`, `script`, and `language` select which lookups apply; and
`aalt` collects the single and alternate substitutions of the features it names.
It supports glyph classes and ranges, substitution types 1 to 6 and `ignore`,
`lookupflag` with mark filtering sets, and `subtable`. Positioning rules,
`markClass`, and `table` blocks are `fea.unsupported`; positioning comes from
kerning and anchors instead. `FeaLineIndex` converts the Rust ABI's UTF-8 byte
ranges to JavaScript/LSP UTF-16 offsets and positions.

Includes are preserved by the Wasm syntax tree and resolved only by this host
analysis layer. Missing files, cycles, and project escapes are errors. Syntax
recognized by `fea-rs` but not representable by create-font remains an
actionable `fea.unsupported` semantic diagnostic and is never silently lowered.

```ts
import {
	assembleEditorFontSource,
	jsonSchemaForSourceUnit,
	sourceUnitDescriptors,
	splitEditorFontSource,
} from "@create-font/source"

const directory = splitEditorFontSource(editor.read.editorSource()!)
if (!directory.ok) throw new Error(directory.errors[0].message)

await writeJsonUnits(directory.value)

const glyphSchema = jsonSchemaForSourceUnit("glyph")
const glyphInventoryPath = sourceUnitDescriptors.glyph.inventoryPath
const axisInventoryPath = sourceUnitDescriptors.axis.inventoryPath

const assembled = assembleEditorFontSource(await readJsonUnits())
if (assembled.ok) editor.actions.load(assembled.value)
```

`assembleEditorFontSource` validates every unit, checks inventories for
duplicate identities and paths, rejects missing or orphan units, verifies that
indexed and contained identities agree, then passes the composed snapshot
through the existing whole-document structural and relational validation.

The server owns filesystem discovery, atomic persistence, revisions, and
watching. This package owns the directory's portable data contract.

Every application-owned JSON unit is serialized through the versioned
[`@create-art/source-format`](../../create-art/source-format/README.md) dprint contract after
validation and semantic normalization. Adobe feature writes use the same
contract's FEA plugin. Revisions identify the final formatted bytes written to
disk. Formatting is a trusted Node source-service responsibility; browser
consumers parse, assemble, validate, and submit semantic values without
formatting them. Noncanonical external source remains untouched until that
logical unit is next written.

## Complete-document codec

One JSON document can still represent one complete `EditorFontSource`
snapshot: the JSON root is the state document itself, with
`format: "create-font.editor"` and `editorVersion: 7` discriminants. Version 7
replaces version 6's `metadata` object with `version`, `createdAt`,
`names.vendorId`, `metrics.unitsPerEm` and `metrics.lowestPpem`. Every new
write emits version 7. Directory manifests at versions 3 to 6 are still
migrated on read: version 6 adds per-layer components and anchors and an
optional glyph `category`, version 5 is version 6 without them, version 3
gains zero-depth alignment overshoots, and version 4 shared topology is
joined to each layer by `pointId` (the default layer preserves IDs, other
layers receive deterministic master-qualified IDs, and missing, duplicate,
or unknown joins produce actionable diagnostics). There is no second
envelope and no file-only identity layer. Decoding returns the public type
that can be passed to `createFontEditorState().actions.load`.

### Migrating a document from version 6 or earlier

A complete document with a `metadata` object isn't read. Migrate it by hand,
as for a version 1 project:

1. Add a `version` read from `metadata.fontRevision` (1.023 is `1.2.3`).
2. Add `createdAt` as an ISO 8601 UTC time: `metadata.createdAt` is seconds
   since 1904, so subtract 2082844800 for Unix seconds.
3. Move `vendorId` to `names`, and `unitsPerEm` and `lowestPpem` to
   `metrics`.
4. Delete `metadata`, and `uniqueId` and `version` from `names`.
5. Set `"editorVersion": 7`. A version 3 to 5 document also needs the
   geometry changes above, which loading it as a directory project applies.
   No other state field is transformed.

## API

The codec is result-based. Malformed external data never needs to be caught as
an exception:

```ts
import {
	decodeEditorFontSource,
	encodeEditorFontSource,
} from "@create-font/source"
import { createFontEditorState } from "@create-font/states"

const decoded = decodeEditorFontSource(await response.text())

if (!decoded.ok) {
	for (const error of decoded.errors) {
		console.error(error.code, error.path, error.message)
	}
} else {
	const editor = createFontEditorState({ key: "document/geometric-o" })
	editor.actions.load(decoded.value)

	const encoded = encodeEditorFontSource(decoded.value)
	if (encoded.ok) await sendToServer(encoded.value)
}
```

`decodeEditorFontSource` accepts JSON text. `fromEditorFontFile` validates an
already parsed value. In the other direction, `validateEditorFontSource`
checks and clones an in-memory snapshot, `toEditorFontFile` produces the
JSON-compatible object type, and `encodeEditorFontSource` emits text.
`canonicalizeEditorFontSource` accepts any valid property layout and returns
the canonical one.

All successful object values and result records are deeply frozen. They do not
share mutable arrays or objects with caller-owned input.

## Canonical text

Canonical encoding has deliberately small rules:

- object properties are sorted recursively by JavaScript string order;
- array order is preserved exactly;
- each glyph layer preserves its authored contour and point order;
- strings use the platform's well-formed `JSON.stringify` escaping;
- finite numbers use JSON's shortest round-tripping representation, with
  negative zero explicitly retained as `-0`;
- there is no insignificant whitespace;
- the document ends with one line feed.

Thus the same state snapshot has exactly one encoded representation, useful
for content hashes, optimistic concurrency, diffs, and server-side caching.

The state graph intentionally erases some explicit defaults. Canonical source
does the same: `hidden: false`, `elidable: false`, `overlap: false`, and
`note: ""` are omitted. Distinctions retained by state are
retained here too, including an empty color string, an empty axis map, and an
empty PostScript name. Consequently, encoding a source before and after
`load(source) -> read.editorSource()` produces identical bytes.

## Validation boundary

Versions 3 and 4 are closed legacy schemas. Earlier versions are rejected explicitly rather
than silently reinterpreted: version 2 did not record whether contours were
open or closed and allowed handleless soft nodes. The decoder rejects invalid syntax, duplicate object keys,
prototype-sensitive keys, unknown properties, missing or wrongly typed fields,
non-finite in-memory numbers, noncanonical timestamp strings, wrong ID kinds,
duplicate identities, dangling references, handleless or non-collinear
soft nodes, and topology that cannot be loaded into the state graph.
Diagnostics have stable codes and
JSONPath-like paths. Lexical key inspection is iterative, and array inspection
walks actual own entries rather than trusting or iterating a hostile declared
length, so untrusted depth and sparse inputs fail as data instead of exhausting
the JavaScript call stack.

This is structural source validation, not font compilation. An editor must be
able to persist work in progress, so values that are structurally sound may
still contain open contours, invalid OpenType ranges, incomplete master
coverage, or other projection and ingestion errors. Open contours are
deliberately accepted for broken-path editing and must be closed before export.
Those export constraints remain the responsibility of
`@create-font/states` selectors and `@create-font/target` ingestion. A decoded value proves
that it can be represented and addressed safely by the editor state model, not
that it is already exportable.
