# `@create-font/glyphs-app`

Headless Glyphs.app source support for create-font. The package parses editable
Glyphs 2, 3, and 4 text files into a source-format AST, lowers that AST into a
validated native create-font project, and writes the project back to a
`.glyphs` file.

```ts
import { readFile } from "node:fs/promises"
import { exportGlyphsSource, importGlyphsSource } from "@create-font/glyphs-app"
import { parseGlyphsSource } from "@create-font/glyphs-app/parser"

const text = await readFile("MyFont.glyphs", "utf8")
const parsed = parseGlyphsSource(text)
if (!parsed.ok) console.error(parsed.errors)
else console.log(parsed.value.root)

const imported = importGlyphsSource(text)
if (!imported.ok) console.error(imported.errors)
else {
	const { source, featureFile, interchange } = imported.value
	const featureFiles = new Map(
		featureFile === undefined ? [] : [[featureFile.path, featureFile.text]],
	)
	// An unchanged import writes the original file back byte for byte.
	const exported = exportGlyphsSource({ source, featureFiles, interchange })
	console.log(exported.text === text)
}
```

## Architecture

- `parseGlyphsSource` parses the bounded OpenStep property-list dialect used by
  Glyphs, validates its declared format version, and retains the complete
  dictionary—including unknown and version-specific properties—alongside the
  original source text. The `@create-font/glyphs-app/parser` subpath is
  independent of create-font lowering at runtime.
- `lowerGlyphsSource` translates a parsed Glyphs document into create-font's
  editor model. Components, anchors, axes, instances, cmap, metrics, kerning,
  feature validation, fidelity warnings, and native-source validation belong to
  this stage. It also returns the Glyphs interchange described below.
- `importGlyphsSource` composes parsing and lowering for CLI consumers.
- `exportGlyphsSource` writes native source, the project feature file, and the
  interchange back to Glyphs text.

The lowering boundary maps Glyphs data to editor v6 like this:

| Glyphs data                                                               | Import behavior                                                                                                                                                   |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| family/version, UPM, master metrics and style                             | default-master values become native metrics/style; Windows metrics conservatively cover every master's outline and control bounds                                 |
| axes, masters, and instances                                              | converted to stable native entities and design locations                                                                                                          |
| line and cubic path nodes                                                 | converted to master-local contours with relative handles and smooth/hard modes                                                                                    |
| components                                                                | native per-layer components with position, scale, slant, rotation, and alignment; builds compile them into outlines                                               |
| anchors                                                                   | native per-layer anchors                                                                                                                                          |
| glyph names, export state, notes, widths, and Unicode values              | converted to native glyph/layer/cmap data; U+00A0 maps to `space` when no glyph claims it, as in Glyphs exports                                                   |
| glyph category                                                            | nonspacing marks, from Glyphs' category keys or else from Unicode data and `comb` names, become `category: "nonspacing-mark"` and compile with zero advance width |
| kerning groups and kerning                                                | `kernLeft`/`kernRight` become native glyph `kerningGroups`; every master's pairs stay group pairs with per-master `values`; builds compile variable `kern`        |
| metrics keys                                                              | `metricLeft`/`metricRight`/`metricWidth` on glyphs and master layers become native `metricsKeys`; "Update metrics" applies them                                   |
| classes, prefixes, and features                                           | written to `features/glyphs.fea` when the complete result passes create-font semantic analysis; otherwise kept for Glyphs export only, with a warning             |
| guides, backgrounds, special layers, per-master metrics, instance details | kept for Glyphs export with property-path warnings because editor v6 has no corresponding field                                                                   |

Missing component references, cycles, invalid transforms/nodes, quadratic
curves, and invalid resulting editor state are errors. Nesting beyond 64
component references, or any compiled master layer beyond 10,000 contours or
two million points, is rejected.

Parsing never depends on filesystem state. All stages are bounded and return
structured diagnostics instead of partially publishing a project.

## Round trip

Import also returns a Glyphs interchange: everything create-font does not model,
stored as JSON under `interchange/glyphs-app/` in the font directory, with one
file for the font and one per glyph. Export merges native state into it:

- Glyphs are written from native outlines, components, anchors, widths, and
  Unicode values. A glyph whose Glyphs text native state cannot reproduce, such
  as one with named nodes, keeps that text and uses it until the glyph is
  edited.
- Feature entries in `features/glyphs.fea` are sections that start with a
  `# @glyphs class|prefix|feature <name>` marker, so each maps back to one Glyphs
  entry. A section that differs from the imported code only in whitespace
  exports as the imported code, so formatting the file does not rewrite Glyphs
  code. Removing a section deletes its entry; adding one adds an entry.
- Entries Glyphs marks `automatic` are regenerated from glyph names, as Glyphs
  does when it exports, whenever the project builds, validates, or exports.
  Import stores what generation reads about each glyph: its name, Unicode
  values, export state, and whether it is a mark. While the current glyphs
  generate the same code as the imported ones, the entry keeps Glyphs' own
  text, so a newer create-font generating slightly different code changes
  nothing. When they generate different code, as after adding `A.case` or
  unexporting a glyph, the generated code replaces it, a feature newly generated is added
  in Glyphs' feature order, and one no longer generated is removed. `aalt` is
  rebuilt from the features with single and alternate substitutions. Editing
  an automatic section makes it manual, like unchecking "Generate feature
  automatically" in Glyphs; deleting one keeps it deleted. The generator
  covers the `Uppercase` class, `Languagesystems`, `aalt`, `ccmp`, `locl`,
  ligatures, fractions, figures, `case`, small caps, stylistic sets and
  alternates, and the other suffix features in the [Glyphs Handbook](https://handbook.glyphsapp.com/automatic-feature-generation/), and
  reproduces the Theia sample's ten automatic entries exactly. The editor
  previews the regenerated code for the saved glyphs.
- Font-level edits are written back field by field: the family name, units
  per em, version, vendor ID, lowest readable size, underline, the
  `isFixedPitch` and `panose` parameters (read and written as the style's
  `monospaced` flag and named PANOSE), the default
  master's ascender, cap height, descender, x-height, and their overshoots,
  axis names, tags, and visibility, master names and locations, instance
  names and locations, and added or removed instances. Kerning and kerning
  groups are rewritten from native data when they change. Fields import
  derives rather than reads, such as Windows metrics, name records other than
  the family, and style classes, keep Glyphs' values, and export names each
  one that changed.

Import reads Glyphs 2 `alignmentZones` and Glyphs 3 `metricValues`, including
an implicit zero baseline. Design overshoots become native guide depths.
Master overrides and additional unfiltered zones feed CFF2 export. Editing
those overrides is reported as unsupported on Glyphs write-back.
Master stem widths come from Glyphs 2 horizontal and vertical lists or
Glyphs 3 stem definitions and values. Empty slots keep their positions.
Write-back also reports unsupported changes to those widths.

An unchanged format 3 import exports byte for byte. Format 4 files are parsed
and written with the same rules but have not been checked against a file saved
by Glyphs 4. Exporting format 2 is refused; save the source in Glyphs 3 or later
first. Format 2 imports therefore store no per-glyph Glyphs text.

Builds derive OpenType layout the way Glyphs exports it. Anchors propagate
through components, so `Aacute` takes `top` from its `acutecomb` component. Each
mark class (`_top` on a mark) gets `mark` and `mkmk` lookups. `GDEF` classes
come from the glyph's `category` when set; otherwise a glyph is a base when one
of its anchors takes marks, and an anchorless name that joins glyphs with `_`
is a ligature. Spacing accents, such as `acute` (U+00B4) and its variants, get
no class and are never bases.

## Trademark

This is an independent interoperability package and is not affiliated with or
endorsed by Glyphs GmbH. Glyphs is a trademark of Glyphs GmbH.
