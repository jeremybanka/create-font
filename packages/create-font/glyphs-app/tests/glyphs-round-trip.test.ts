import { existsSync, readFileSync } from "node:fs"

import {
	assembleEditorFontSource,
	formatSourceUnit,
	parseSourceUnitText,
	sourceUnitKindForPath,
	splitEditorFontSource,
} from "@create-font/source"
import {
	createFontEditorState,
	type EditorFontSource,
	type GlyphId,
	type MasterId,
} from "@create-font/states"
import { describe, expect, it } from "vite-plus/test"

import {
	exportGlyphsSource,
	importGlyphsSource,
	readGlyphsFeatureFile,
	readGlyphsInterchangeFiles,
	writeGlyphsFeatureFile,
	writeGlyphsInterchangeFiles,
	type ImportedGlyphsSource,
} from "../src/index.ts"

// A small font written the way Glyphs 3 writes files: sorted keys, one
// property per line, and inline tuples only for positions and nodes. It
// covers components (automatic, disabled alignment, rotated and mirrored,
// placed before contours), anchors, smooth and approximately smooth nodes,
// a backup layer, a background, a node name, a non-exporting glyph with a
// Unicode value, classes, prefixes, and enabled and disabled features.
const fixture = `{
.appVersion = "3343";
.formatVersion = 3;
axes = (
{
name = Weight;
tag = wght;
}
);
classes = (
{
code = "A
Aacute
";
name = Uppercase;
}
);
familyName = "Round Trip";
featurePrefixes = (
{
code = "languagesystem DFLT dflt;
";
name = Languagesystems;
}
);
features = (
{
code = "sub A by Aacute;";
tag = salt;
},
{
code = "this is not compiled";
disabled = 1;
tag = ss01;
}
);
fontMaster = (
{
axesValues = (
400
);
id = m01;
metricValues = (
{
over = 16;
pos = 800;
},
{
pos = 700;
},
{
over = -16;
}
);
name = Regular;
},
{
axesValues = (
700
);
id = m02;
metricValues = (
{
over = 16;
pos = 800;
},
{
pos = 700;
},
{
over = -16;
}
);
name = Bold;
}
);
glyphs = (
{
glyphname = .notdef;
layers = (
{
layerId = m01;
width = 500;
},
{
layerId = m02;
width = 500;
}
);
},
{
glyphname = A;
kernLeft = A;
lastChange = "2026-01-01 00:00:00 +0000";
layers = (
{
anchors = (
{
name = bottom;
pos = (300,0);
},
{
name = top;
pos = (300,700);
}
);
background = {
shapes = (
{
closed = 1;
nodes = (
(0,0,l),
(300,700,l),
(600,0,l)
);
}
);
};
layerId = m01;
shapes = (
{
closed = 1;
nodes = (
(0,0,l),
(300,700,l),
(600,0,l)
);
}
);
width = 600;
},
{
anchors = (
{
name = bottom;
pos = (320,0);
},
{
name = top;
pos = (320,700);
}
);
layerId = m02;
shapes = (
{
closed = 1;
nodes = (
(0,0,l),
(320,700,l),
(640,0,l)
);
}
);
width = 640;
},
{
associatedMasterId = m01;
layerId = "6A1D4C2B-7E0F-4A8B-9C3D-2E1F0A9B8C7D";
name = "Jan 1 26, 00:00";
shapes = (
{
closed = 1;
nodes = (
(0,0,l),
(290,700,l),
(580,0,l)
);
}
);
width = 580;
}
);
unicode = 65;
},
{
glyphname = acutecomb;
layers = (
{
anchors = (
{
name = _top;
pos = (100,700);
}
);
layerId = m01;
shapes = (
{
closed = 1;
nodes = (
(60,700,l),
(120,760,o),
(160,800,o),
(200,800,cs),
(240,800,o),
(260,790,o),
(260,760,c),
(140,700,l,{name = foot;})
);
}
);
width = 0;
},
{
anchors = (
{
name = _top;
pos = (100,700);
}
);
layerId = m02;
shapes = (
{
closed = 1;
nodes = (
(60,700,l),
(120,770,o),
(160,810,o),
(200,810,cs),
(240,811,o),
(270,790,o),
(270,760,c),
(150,700,l,{name = foot;})
);
}
);
width = 0;
}
);
unicode = 769;
},
{
glyphname = Aacute;
layers = (
{
layerId = m01;
shapes = (
{
ref = A;
},
{
alignment = -1;
pos = (200,0);
ref = acutecomb;
}
);
width = 600;
},
{
layerId = m02;
shapes = (
{
ref = A;
},
{
alignment = -1;
pos = (220,0);
ref = acutecomb;
}
);
width = 640;
}
);
unicode = 193;
},
{
glyphname = turned;
layers = (
{
layerId = m01;
shapes = (
{
angle = 90;
pos = (700,0);
ref = A;
scale = (1,-1);
},
{
closed = 1;
nodes = (
(0,0,l),
(50,0,l),
(50,50,l)
);
}
);
width = 700;
},
{
layerId = m02;
shapes = (
{
angle = 90;
pos = (700,0);
ref = A;
scale = (1,-1);
},
{
closed = 1;
nodes = (
(0,0,l),
(60,0,l),
(60,60,l)
);
}
);
width = 700;
}
);
},
{
export = 0;
glyphname = A.ref;
layers = (
{
layerId = m01;
shapes = (
{
ref = A;
}
);
width = 600;
},
{
layerId = m02;
shapes = (
{
ref = A;
}
);
width = 640;
}
);
unicode = 57344;
}
);
instances = (
{
axesValues = (
550
);
name = Medium;
}
);
metrics = (
{
type = ascender;
},
{
type = "cap height";
},
{
type = baseline;
}
);
unitsPerEm = 1000;
versionMajor = 1;
versionMinor = 0;
}
`

// The same font with only a feature (no classes or prefixes), so its
// feature file holds one section.
const compiledFeatureFixture = fixture
	.replace(/classes = \(\n[\s\S]*?\n\);\n(?=familyName)/u, "")
	.replace(/featurePrefixes = \(\n[\s\S]*?\n\);\n(?=features)/u, "")

// The fixture with Glyphs' automatic entries: an Uppercase class written the
// way an older Glyphs wrote it, the language systems, and aalt.
const automaticFixture = fixture
	.replace(
		'{\ncode = "A\nAacute\n";\nname = Uppercase;',
		'{\nautomatic = 1;\ncode = "A\nAacute\n";\nname = Uppercase;',
	)
	.replace(
		'{\ncode = "languagesystem DFLT dflt;\n";\nname = Languagesystems;',
		'{\nautomatic = 1;\ncode = "languagesystem DFLT dflt;\n";\nname = Languagesystems;',
	)
	.replace(
		'features = (\n{\ncode = "sub A by Aacute;";',
		'features = (\n{\nautomatic = 1;\ncode = "feature salt;\n";\ntag = aalt;\n},\n{\ncode = "sub A by Aacute;";',
	)

interface ProjectState {
	readonly source: EditorFontSource
	readonly featureFiles: Map<string, string>
	readonly interchange: ImportedGlyphsSource["interchange"]
}

/** Write an import as project files and read them back, as on disk. */
function throughProjectFiles(imported: ImportedGlyphsSource): ProjectState {
	const split = splitEditorFontSource(imported.source)
	if (!split.ok) throw new Error(JSON.stringify(split.errors))
	const units: Record<string, unknown> = {
		...split.value,
		"features/index.json":
			imported.featureFile === undefined
				? []
				: [{ path: imported.featureFile.path }],
	}
	const files: Record<string, unknown> = {}
	for (const [path, value] of Object.entries(units)) {
		const kind = sourceUnitKindForPath(path)
		if (kind === null) throw new Error(`Unknown unit ${path}`)
		const text = formatSourceUnit(kind, value, path)
		if (!text.ok) throw new Error(JSON.stringify(text.errors))
		const parsed = parseSourceUnitText(kind, text.value, path)
		if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors))
		files[path] = parsed.value
	}
	if (imported.featureFile !== undefined)
		files[imported.featureFile.path] = imported.featureFile.text
	const assembled = assembleEditorFontSource(files)
	if (!assembled.ok) throw new Error(JSON.stringify(assembled.errors))
	return {
		source: assembled.value,
		featureFiles: new Map(
			imported.featureFile === undefined
				? []
				: [[imported.featureFile.path, imported.featureFile.text]],
		),
		interchange: readGlyphsInterchangeFiles(
			writeGlyphsInterchangeFiles(imported.interchange),
		),
	}
}

function importOk(text: string): ImportedGlyphsSource {
	const result = importGlyphsSource(text)
	if (!result.ok) throw new Error(JSON.stringify(result.errors, null, 2))
	return result.value
}

function glyph(source: EditorFontSource, name: string) {
	const found = source.glyphs.find((item) => item.name === name)
	if (found === undefined) throw new Error(`No glyph ${name}`)
	return found
}

describe("Glyphs round trip", () => {
	it("reads Glyphs 2 root fields and enabled custom parameters", () => {
		const project = throughProjectFiles(
			importOk(`{
familyName = Example;
copyright = "© Example";
designer = Designer;
designerURL = "https://example.org";
customParameters = (
{name = license; disabled = 1; value = Old;},
{name = license; value = Current;},
{name = licenseURL; value = "https://example.org/license";}
);
fontMaster = ({id = regular; ascender = 800; descender = -200;});
glyphs = ({glyphname = A; layers = ({layerId = regular; width = 500;});});
unitsPerEm = 1000;
}`),
		)
		expect(project.source.names).toMatchObject({
			copyright: "© Example",
			designer: "Designer",
			designerUrl: "https://example.org",
			license: "Current",
			licenseUrl: "https://example.org/license",
		})
	})

	it("updates only default name properties through project files", () => {
		const input = fixture.replace(
			"unitsPerEm =",
			`properties = (
{
key = licenses;
values = (
{
language = DEU;
value = Lizenz;
},
{
language = dflt;
value = Original;
}
);
},
{
key = designerURL;
value = "https://old.example";
}
);
unitsPerEm =`,
		)
		const project = throughProjectFiles(importOk(input))
		expect(project.source.names.license).toBe("Original")
		expect(project.source.names.designerUrl).toBe("https://old.example")
		expect(exportGlyphsSource(project).text).toBe(input)
		const { designerUrl, ...other } = project.source.names
		expect(designerUrl).toBeDefined()
		const names = {
			...other,
			license: "New terms",
			designer: "Renée",
			licenseUrl: "https://example.org",
		}
		const updated = exportGlyphsSource({
			...project,
			source: { ...project.source, names },
		})
		expect(updated.warnings).toEqual([])
		expect(updated.text).toContain("value = Lizenz;")
		expect(importOk(updated.text).source.names).toEqual(names)
		const { license, ...removed } = names
		expect(license).toBe("New terms")
		const cleaned = exportGlyphsSource({
			...project,
			source: { ...project.source, names: removed },
		})
		expect(cleaned.text).toContain("value = Lizenz;")
		expect(importOk(cleaned.text).source.names).toEqual(removed)
	})

	it("keeps components and anchors native", () => {
		const { source, interchange } = importOk(fixture)
		expect(source.editorVersion).toBe(7)
		const regular = "master:m01" as MasterId
		const layerOf = (name: string) =>
			glyph(source, name).layers.find((layer) => layer.masterId === regular)!
		expect(layerOf("Aacute").contours).toEqual([])
		expect(layerOf("Aacute").components).toEqual([
			{ id: "component:Aacute:m01:0", glyphId: "glyph:A", x: 0, y: 0 },
			{
				id: "component:Aacute:m01:1",
				glyphId: "glyph:acutecomb",
				x: 200,
				y: 0,
				alignment: "disabled",
			},
		])
		expect(layerOf("A").anchors).toEqual([
			{ id: "anchor:A:m01:bottom", name: "bottom", x: 300, y: 0 },
			{ id: "anchor:A:m01:top", name: "top", x: 300, y: 700 },
		])
		expect(layerOf("turned").components).toEqual([
			expect.objectContaining({ angle: 90, scaleY: -1, x: 700 }),
		])
		// Glyphs data classifies combining marks, which export with no advance.
		expect(glyph(source, "acutecomb").category).toBe("nonspacing-mark")
		expect(glyph(source, "A").category).toBeUndefined()
		// The non-exporting glyph keeps its Unicode value for Glyphs only.
		expect(source.cmap).not.toContainEqual(
			expect.objectContaining({ glyphId: "glyph:A.ref" }),
		)
		// Every glyph except the one with a named node regenerates exactly.
		expect(
			[...interchange.glyphs.values()]
				.filter((record) => record.original !== undefined)
				.map((record) => record.glyphId),
		).toEqual(["glyph:acutecomb"])
		expect(
			interchange.glyphs.get("glyph:turned" as GlyphId)?.shapeOrder,
		).toEqual({ "master:m01": "cp", "master:m02": "cp" })
		expect(
			interchange.glyphs.get("glyph:acutecomb" as GlyphId)?.smoothNodes,
		).toEqual(["point:acutecomb:m02:0:1"])
	})

	it("rotates components counterclockwise and mirrors without reversing fill", () => {
		const { source } = importOk(fixture)
		const editor = createFontEditorState({ key: "glyphs/round-trip/rotation" })
		editor.actions.load(source)
		const layer = editor.read.glyphLayer(
			"master:m01" as MasterId,
			"glyph:turned" as GlyphId,
		)
		expect(layer.ok).toBe(true)
		if (!layer.ok) return
		// scale (1, -1), then 90° counterclockwise, then (700, 0):
		// (x, y) → (700 + y, x).
		expect(layer.value.contours[1]).toEqual(
			expect.arrayContaining([
				{ x: 700, y: 0, onCurve: true },
				{ x: 1400, y: 300, onCurve: true },
				{ x: 700, y: 600, onCurve: true },
			]),
		)
		const compilation = editor.read.compilation()
		expect(compilation.ok).toBe(true)
	})

	it("writes an unchanged import back byte for byte", () => {
		for (const text of [fixture, compiledFeatureFixture]) {
			const exported = exportGlyphsSource(throughProjectFiles(importOk(text)))
			expect(exported.warnings).toEqual([])
			expect(exported.text).toBe(text)
		}
	})

	it("keeps feature code create-font cannot compile yet for Glyphs export", () => {
		// Device tables in feature code are not compiled.
		const device =
			"pos A <0 0 -10 0 <device 11 -1> <device NULL> <device NULL> <device NULL>>;"
		const imported = importOk(
			fixture.replace(
				'code = "sub A by Aacute;";\ntag = salt;',
				`code = "${device}";\ntag = kern;`,
			),
		)
		expect(imported.featureFile).toBeUndefined()
		expect(imported.warnings).toContainEqual(
			expect.objectContaining({ code: "glyphs.unsupported_feature" }),
		)
		expect(
			imported.interchange.font.features.map(({ kind, name, code }) => ({
				kind,
				name,
				code,
			})),
		).toEqual([
			{ kind: "class", name: "Uppercase", code: "A\nAacute\n" },
			{
				kind: "prefix",
				name: "Languagesystems",
				code: "languagesystem DFLT dflt;\n",
			},
			{ kind: "feature", name: "kern", code: device },
			{ kind: "feature", name: "ss01", code: "this is not compiled" },
		])
	})

	it("compiles positioning rules in Glyphs feature code", () => {
		const imported = importOk(
			fixture.replace(
				'code = "sub A by Aacute;";\ntag = salt;',
				'code = "pos A Aacute -10;";\ntag = kern;',
			),
		)
		expect(imported.featureFile?.text).toContain(
			"feature kern {\npos A Aacute -10;\n} kern;",
		)
	})

	it("compiles Glyphs classes and language systems into the feature file", () => {
		const imported = importOk(fixture)
		expect(imported.featureFile?.text).toContain("@Uppercase = [")
		expect(imported.featureFile?.text).toContain("languagesystem DFLT dflt;")
		expect(imported.warnings).not.toContainEqual(
			expect.objectContaining({ code: "glyphs.unsupported_feature" }),
		)
	})

	it("writes create-font edits back to Glyphs", () => {
		const imported = importOk(compiledFeatureFixture)
		expect(imported.featureFile).toEqual({
			path: "features/glyphs.fea",
			text: "# @glyphs feature salt\nfeature salt {\nsub A by Aacute;\n} salt;\n",
		})
		// The disabled feature is not compiled, so it stays in interchange.
		expect(imported.interchange.font.features.at(-1)).toMatchObject({
			name: "ss01",
			code: "this is not compiled",
		})
		const project = throughProjectFiles(imported)
		const source: EditorFontSource = {
			...project.source,
			glyphs: project.source.glyphs.map((item) =>
				item.name !== "Aacute"
					? item
					: {
							...item,
							layers: item.layers.map((layer) => ({
								...layer,
								components: (layer.components ?? []).map((component) =>
									component.glyphId === "glyph:acutecomb"
										? { ...component, x: component.x + 5, y: 12 }
										: component,
								),
							})),
						},
			),
		}
		const featureFiles = new Map(project.featureFiles)
		const [path, text] = [...featureFiles][0]!
		featureFiles.set(path, text.replace("sub A by Aacute;", "sub A by A.ref;"))
		const exported = exportGlyphsSource({ ...project, source, featureFiles })
		const expected = compiledFeatureFixture
			.replace(
				"pos = (200,0);\nref = acutecomb;",
				"pos = (205,12);\nref = acutecomb;",
			)
			.replace(
				"pos = (220,0);\nref = acutecomb;",
				"pos = (225,12);\nref = acutecomb;",
			)
			.replace('code = "sub A by Aacute;";', 'code = "sub A by A.ref;";')
		expect(exported.text).toBe(expected)
	})

	it("writes kerning group edits back to Glyphs", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const source: EditorFontSource = {
			...project.source,
			glyphs: project.source.glyphs.map((item) =>
				item.name === "Aacute"
					? { ...item, kerningGroups: { left: "A", right: "A" } }
					: item,
			),
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.text).toBe(
			compiledFeatureFixture.replace(
				"glyphname = Aacute;\n",
				"glyphname = Aacute;\nkernLeft = A;\nkernRight = A;\n",
			),
		)
	})

	it("keeps metrics keys natively and writes edits to them back", () => {
		const keyed = compiledFeatureFixture.replace(
			"ref = acutecomb;\n}\n);\nwidth = 640;\n}\n);",
			'ref = acutecomb;\n}\n);\nmetricWidth = "=640";\nwidth = 640;\n}\n);\nmetricLeft = A;\nmetricRight = "=|A";',
		)
		expect(keyed).not.toBe(compiledFeatureFixture)
		const project = throughProjectFiles(importOk(keyed))
		const Aacute = project.source.glyphs.find((item) => item.name === "Aacute")!
		expect(Aacute.metricsKeys).toEqual({ left: "A", right: "=|A" })
		expect(Aacute.layers.map((layer) => layer.metricsKeys)).toEqual([
			undefined,
			{ width: "=640" },
		])
		expect(exportGlyphsSource(project).text).toBe(keyed)

		const source: EditorFontSource = {
			...project.source,
			glyphs: project.source.glyphs.map((item) =>
				item === Aacute
					? {
							...item,
							metricsKeys: { left: "=A+10" },
							layers: item.layers.map((layer) => {
								const { metricsKeys: _removed, ...rest } = layer
								return rest
							}),
						}
					: item,
			),
		}
		expect(exportGlyphsSource({ ...project, source }).text).toBe(
			compiledFeatureFixture.replace(
				"ref = acutecomb;\n}\n);\nwidth = 640;\n}\n);",
				'ref = acutecomb;\n}\n);\nwidth = 640;\n}\n);\nmetricLeft = "=A+10";',
			),
		)
	})

	it("removes Glyphs kerning when the last pair is deleted, and renames pairs with their glyphs", () => {
		const base = throughProjectFiles(importOk(compiledFeatureFixture))
		const kerned = exportGlyphsSource({
			...base,
			source: {
				...base.source,
				kerning: [
					{
						left: "glyph:Aacute" as GlyphId,
						right: "glyph:A" as GlyphId,
						value: -40,
					},
				],
			},
		})
		expect(kerned.text).toContain("kerningLTR = {")
		const project = throughProjectFiles(importOk(kerned.text))
		expect(project.source.kerning).toHaveLength(1)

		// Deleting the only pair removes the table, so it doesn't come back.
		const deleted = exportGlyphsSource({
			...project,
			source: { ...project.source, kerning: [] },
		})
		expect(deleted.text).not.toContain("kerningLTR")
		expect(importOk(deleted.text).source.kerning ?? []).toEqual([])

		// Renaming a kerned glyph, even keeping its id, renames it in the pair.
		const renamed = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				glyphs: project.source.glyphs.map((item) =>
					item.name === "A" ? { ...item, name: "Anew" } : item,
				),
			},
		})
		expect(renamed.warnings).toEqual([])
		expect(importOk(renamed.text).source.kerning).toEqual([
			{
				left: "glyph:Aacute",
				right: "glyph:Anew",
				values: { "master:m01": -40, "master:m02": -40 },
			},
		])
	})

	it("writes kerning edits back to Glyphs", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const source: EditorFontSource = {
			...project.source,
			glyphs: project.source.glyphs.map((item) =>
				item.name === "A" || item.name === "Aacute"
					? { ...item, kerningGroups: { right: "A" } }
					: item,
			),
			kerning: [
				{
					left: "@A",
					right: "glyph:Aacute" as GlyphId,
					values: {
						["master:m01" as MasterId]: -40,
						["master:m02" as MasterId]: -90,
					},
				},
				{
					left: "glyph:Aacute" as GlyphId,
					right: "glyph:A" as GlyphId,
					value: 15,
				},
			],
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.warnings).toEqual([])
		expect(exported.text).toContain(`kerningLTR = {
m01 = {
"@MMK_L_A" = {
Aacute = -40;
};
Aacute = {
A = 15;
};
};
m02 = {
"@MMK_L_A" = {
Aacute = -90;
};
Aacute = {
A = 15;
};
};
};
`)
		// Importing the exported file gives the same kerning, per master.
		expect(importOk(exported.text).source.kerning).toEqual([
			source.kerning![0],
			{
				left: "glyph:Aacute",
				right: "glyph:A",
				values: { "master:m01": 15, "master:m02": 15 },
			},
		])
	})

	it("writes font info, metrics, masters, and instances back to Glyphs", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const base = project.source
		const source: EditorFontSource = {
			...base,
			names: {
				...base.names,
				family: "Round Trip Pro",
				typographicFamily: "Round Trip Pro",
			},
			version: "1.0.2",
			metrics: {
				...base.metrics,
				ascender: 810,
				overshoots: { ...base.metrics.overshoots, baseline: 12 },
			},
			masters: base.masters.map((master) =>
				master.kind === "source"
					? {
							...master,
							name: "Heavy",
							location: { ...master.location, "axis:wght": 750 },
						}
					: master,
			),
			instances: [
				{
					...base.instances[0]!,
					name: "Book",
					coordinates: { "axis:wght": 450 },
				},
				{
					id: "instance:black",
					name: "Black",
					coordinates: { "axis:wght": 700 },
				},
			],
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.warnings).toEqual([])
		const expected = compiledFeatureFixture
			.replace('familyName = "Round Trip";', 'familyName = "Round Trip Pro";')
			.replace("versionMinor = 0;", "versionMinor = 2;")
			.replace(
				"id = m01;\nmetricValues = (\n{\nover = 16;\npos = 800;\n},\n{\npos = 700;\n},\n{\nover = -16;\n}",
				"id = m01;\nmetricValues = (\n{\nover = 16;\npos = 810;\n},\n{\npos = 700;\n},\n{\nover = -12;\n}",
			)
			.replace("700\n);\nid = m02;", "750\n);\nid = m02;")
			.replace("name = Bold;", "name = Heavy;")
			.replace(
				"instances = (\n{\naxesValues = (\n550\n);\nname = Medium;\n}\n);",
				"instances = (\n{\naxesValues = (\n450\n);\nname = Book;\n},\n{\naxesValues = (\n700\n);\nname = Black;\n}\n);",
			)
		expect(exported.text).toBe(expected)
	})

	it("does not mistake reordered font info for an edit", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const style = Object.fromEntries(
			Object.entries(project.source.style).toReversed(),
		) as EditorFontSource["style"]
		const source: EditorFontSource = { ...project.source, style }
		expect(Object.keys(style)).not.toEqual(Object.keys(project.source.style))
		expect(exportGlyphsSource({ ...project, source }).warnings).toEqual([])
	})

	it("reports font-level edits that have no Glyphs counterpart", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const source: EditorFontSource = {
			...project.source,
			metrics: { ...project.source.metrics, winAscent: 1234 },
			names: { ...project.source.names, postScriptName: "Custom-Name" },
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.text).toBe(compiledFeatureFixture)
		expect(exported.warnings).toEqual([
			expect.objectContaining({
				code: "glyphs.export_unmapped",
				message: expect.stringContaining(
					"names.postScriptName, metrics.winAscent",
				),
			}),
		])
	})

	it("writes OpenType line metrics to every master and reads them back", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const { metrics } = project.source
		expect(metrics.typoAscender).toBeUndefined()
		const source: EditorFontSource = {
			...project.source,
			metrics: {
				...metrics,
				typoAscender: metrics.ascender + 200,
				typoDescender: metrics.descender - 50,
				lineGap: 120,
			},
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.warnings).toEqual([])
		const masterCount = project.source.masters.length
		for (const [name, value] of [
			["typoAscender", metrics.ascender + 200],
			["hheaAscender", metrics.ascender + 200],
			["typoDescender", metrics.descender - 50],
			["hheaDescender", metrics.descender - 50],
			["typoLineGap", 120],
			["hheaLineGap", 120],
		] as const)
			expect(
				exported.text.split(`name = ${name};\nvalue = ${value};`).length - 1,
			).toBe(masterCount)

		const reimported = importOk(exported.text)
		expect(reimported.source.metrics).toMatchObject({
			ascender: metrics.ascender,
			descender: metrics.descender,
			typoAscender: metrics.ascender + 200,
			typoDescender: metrics.descender - 50,
			lineGap: 120,
		})
		const roundTripped = throughProjectFiles(reimported)
		expect(exportGlyphsSource(roundTripped).text).toBe(exported.text)

		// Removing the typographic ascender removes its parameters.
		const { typoAscender: _typoAscender, ...withoutTypoAscender } =
			roundTripped.source.metrics
		const cleared = exportGlyphsSource({
			...roundTripped,
			source: { ...roundTripped.source, metrics: withoutTypoAscender },
		})
		expect(cleared.text).not.toContain("typoAscender")
		expect(cleared.text).not.toContain("hheaAscender")
		expect(cleared.text).toContain("typoDescender")
	})

	it("moves a non-RIBBI default style into the legacy family", () => {
		const medium = compiledFeatureFixture.replace(
			"name = Regular;\n},\n{\naxesValues = (\n700",
			"name = Medium;\n},\n{\naxesValues = (\n700",
		)
		expect(medium).not.toBe(compiledFeatureFixture)
		const project = throughProjectFiles(importOk(medium))
		expect(project.source.names).toMatchObject({
			family: "Round Trip Medium",
			subfamily: "Regular",
			typographicFamily: "Round Trip",
			typographicSubfamily: "Medium",
			fullName: "Round Trip Medium",
			postScriptName: "RoundTrip-Medium",
		})
		expect(exportGlyphsSource(project).warnings).toEqual([])

		// A legacy family that no longer follows from the typographic names has
		// no Glyphs field to go to.
		const edited = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				names: { ...project.source.names, family: "Round Trip Legacy" },
			},
		})
		expect(JSON.stringify(edited.warnings)).toContain("names.family")
	})

	it("flags style linking from the legacy subfamily, not the weight", () => {
		const base = throughProjectFiles(importOk(compiledFeatureFixture))
		const [weight] = base.source.axes
		// The default master shows as weight 900 and is named Black.
		const black = exportGlyphsSource({
			...base,
			source: {
				...base.source,
				axes: [
					{
						...weight!,
						userMap: [
							{ design: 400, user: 900 },
							{ design: 700, user: 950 },
						],
					},
				],
			},
		}).text.replace(
			"name = Regular;\n},\n{\naxesValues = (\n700",
			"name = Black;\n},\n{\naxesValues = (\n700",
		)
		const { names, style } = importOk(black).source
		expect(names).toMatchObject({
			family: "Round Trip Black",
			subfamily: "Regular",
		})
		// Weight class 900, but the family's Regular isn't flagged bold.
		expect(style).toMatchObject({ weightClass: 900, bold: false })
	})

	it("writes axis user maps as Axis Location and reads them back", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const [weight] = project.source.axes
		expect(weight?.userMap).toBeUndefined()
		expect(project.source.style.weightClass).toBe(400)
		// Masters at 400 and 700 and an instance at 550, shown non-linearly.
		const userMap = [
			{ design: 400, user: 300 },
			{ design: 550, user: 500 },
			{ design: 700, user: 900 },
		]
		const source: EditorFontSource = {
			...project.source,
			axes: [{ ...weight!, userMap }],
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.warnings).toEqual([])
		for (const user of [300, 500, 900])
			expect(exported.text).toContain(
				`name = "Axis Location";\nvalue = (\n{\nAxis = Weight;\nLocation = ${user};\n}\n);`,
			)

		const reimported = importOk(exported.text)
		expect(reimported.source.axes[0]?.userMap).toEqual(userMap)
		// OS/2 classes use the user value of the default.
		expect(reimported.source.style.weightClass).toBe(300)
		const roundTripped = throughProjectFiles(reimported)
		expect(exportGlyphsSource(roundTripped).text).toBe(exported.text)

		// An entry away from every master and instance has nowhere to go.
		const stranded = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				axes: [
					{ ...weight!, userMap: [...userMap, { design: 800, user: 950 }] },
				],
			},
		})
		expect(JSON.stringify(stranded.warnings)).toContain("userMap")

		// Removing the map removes the parameters.
		const cleared = exportGlyphsSource({
			...roundTripped,
			source: {
				...roundTripped.source,
				axes: roundTripped.source.axes.map(
					({ userMap: _userMap, ...axis }) => axis,
				),
			},
		})
		expect(cleared.text).not.toContain("Axis Location")
	})

	it("reads Glyphs' version as semver and keeps the rest in userData", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		// versionMinor holds minor × 10 + patch.
		expect(project.source.version).toBe("1.0.0")
		const plain = exportGlyphsSource({
			...project,
			source: { ...project.source, version: "0.4.1" },
		})
		expect(plain.warnings).toEqual([])
		expect(plain.text).toContain(`versionMajor = 0;\nversionMinor = 41;`)
		expect(plain.text).not.toContain(`"create-font"`)
		expect(importOk(plain.text).source.version).toBe("0.4.1")

		// A prerelease and versionInFamilyName have no Glyphs field.
		const source: EditorFontSource = {
			...project.source,
			version: "0.4.1-beta.2",
			names: { ...project.source.names, versionInFamilyName: true },
		}
		const exported = exportGlyphsSource({ ...project, source })
		expect(exported.warnings).toEqual([])
		expect(exported.text).toContain(`versionMajor = 0;\nversionMinor = 41;`)
		expect(exported.text).toContain(
			`"create-font" = {\nversion = "0.4.1-beta.2";\nversionInFamilyName = 1;\n};`,
		)
		const reimported = importOk(exported.text)
		expect(reimported.source.version).toBe("0.4.1-beta.2")
		expect(reimported.source.names.versionInFamilyName).toBe(true)
		const roundTripped = throughProjectFiles(reimported)
		expect(exportGlyphsSource(roundTripped).text).toBe(exported.text)

		// Glyphs' own version, edited apart from the create-font one, is reported.
		const edited = importGlyphsSource(
			exported.text.replace(`versionMinor = 41;`, `versionMinor = 50;`),
		)
		if (!edited.ok) throw new Error("import failed")
		expect(edited.value.source.version).toBe("0.4.1-beta.2")
		expect(JSON.stringify(edited.value.warnings)).toContain(
			"differs from the create-font version",
		)
	})

	it("reads Glyphs' date as createdAt and writes an edited one back", () => {
		const dated = compiledFeatureFixture.replace(
			`.formatVersion = 3;\n`,
			`.formatVersion = 3;\ndate = "2020-04-20 18:01:04 +0200";\n`,
		)
		const project = throughProjectFiles(importOk(dated))
		expect(project.source.createdAt).toBe("2020-04-20T16:01:04Z")
		// Unchanged, the date is written as Glyphs had it.
		expect(exportGlyphsSource(project).text).toContain(
			`date = "2020-04-20 18:01:04 +0200";`,
		)
		const edited = exportGlyphsSource({
			...project,
			source: { ...project.source, createdAt: "2021-05-06T07:08:09Z" },
		})
		expect(edited.warnings).toEqual([])
		expect(edited.text).toContain(`date = "2021-05-06 07:08:09 +0000";`)
		expect(importOk(edited.text).source.createdAt).toBe("2021-05-06T07:08:09Z")

		// Without a date, the font is dated at the Unix epoch, with a warning.
		const undated = importGlyphsSource(compiledFeatureFixture)
		if (!undated.ok) throw new Error("import failed")
		expect(undated.value.source.createdAt).toBe("1970-01-01T00:00:00Z")
		expect(JSON.stringify(undated.value.warnings)).toContain("$.date")
		// An import that creates a project dates it instead.
		const created = importGlyphsSource(compiledFeatureFixture, {
			createdAt: "2026-12-09T00:00:00Z",
		})
		if (!created.ok) throw new Error("import failed")
		expect(created.value.source.createdAt).toBe("2026-12-09T00:00:00Z")
		expect(JSON.stringify(created.value.warnings)).not.toContain("$.date")
	})

	it("rewrites Axis Location when a mapped axis is renamed or a record moves", () => {
		const base = throughProjectFiles(importOk(compiledFeatureFixture))
		const [weight] = base.source.axes
		const userMap = [
			{ design: 400, user: 300 },
			{ design: 550, user: 500 },
			{ design: 700, user: 900 },
		]
		const project = throughProjectFiles(
			importOk(
				exportGlyphsSource({
					...base,
					source: { ...base.source, axes: [{ ...weight!, userMap }] },
				}).text,
			),
		)
		expect(project.source.axes[0]?.userMap).toEqual(userMap)

		// Renaming the axis renames it in every Axis Location.
		const renamed = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				axes: project.source.axes.map((axis) => ({ ...axis, name: "Mass" })),
			},
		})
		expect(renamed.warnings).toEqual([])
		expect(renamed.text).not.toContain("Axis = Weight;")
		const afterRename = importOk(renamed.text).source
		expect(afterRename.axes[0]).toMatchObject({ name: "Mass", userMap })
		expect(afterRename.style.weightClass).toBe(300)

		// Moving the instance off 550 strands that entry, which is reported,
		// and gives the instance the user value the map has at its new place.
		const [instance] = project.source.instances
		const axisId = project.source.axes[0]!.id
		const moved = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				instances: project.source.instances.map((item) =>
					item === instance
						? { ...item, coordinates: { ...item.coordinates, [axisId]: 600 } }
						: item,
				),
			},
		})
		expect(JSON.stringify(moved.warnings)).toContain("userMap")
		expect(moved.text).not.toContain("Location = 500;")
		expect(moved.text).toMatch(/Location = 633\.3/)

		// Disabled Axis Location parameters don't map the axis.
		const disabled = exportGlyphsSource(project).text.replaceAll(
			'name = "Axis Location";',
			'disabled = 1;\nname = "Axis Location";',
		)
		const unmapped = importOk(disabled).source
		expect(unmapped.axes[0]?.userMap).toBeUndefined()
		expect(unmapped.style.weightClass).toBe(400)
	})

	it("writes monospaced and PANOSE as the isFixedPitch and panose parameters", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		expect(project.source.style.monospaced).toBeUndefined()
		expect(project.source.style.panose).toBeUndefined()

		const exportStyle = (style: EditorFontSource["style"]) =>
			exportGlyphsSource({
				...project,
				source: { ...project.source, style },
			}).text
		const text = exportStyle({ ...project.source.style, monospaced: true })
		expect(text).toContain("name = isFixedPitch;\nvalue = 1;")
		expect(text).toContain(
			"name = panose;\nvalue = (\n2,\n0,\n0,\n9,\n0,\n0,\n0,\n0,\n0,\n0\n);",
		)
		const imported = throughProjectFiles(importOk(text))
		expect(imported.source.style.monospaced).toBe(true)
		expect(imported.source.style.panose).toBeUndefined()
		expect(exportGlyphsSource(imported).text).toBe(text)

		// Other digits are kept, and the spacing digit stays implied.
		const medium = exportStyle({
			...project.source.style,
			monospaced: true,
			panose: { familyKind: "latinText", weight: "medium" },
		})
		expect(medium).toContain("name = panose;\nvalue = (\n2,\n0,\n6,\n9,")
		expect(throughProjectFiles(importOk(medium)).source.style).toMatchObject({
			monospaced: true,
			panose: { familyKind: "latinText", weight: "medium" },
		})

		// A panose parameter alone that says monospaced makes the font so.
		const panoseOnly = text.replace(
			"name = isFixedPitch;\nvalue = 1;",
			"name = isFixedPitch;\nvalue = 0;",
		)
		expect(panoseOnly).not.toBe(text)
		expect(importOk(panoseOnly).source.style.monospaced).toBe(true)

		// Turning it off removes both parameters.
		const cleared = exportStyle(project.source.style)
		expect(cleared).not.toContain("isFixedPitch")
		expect(cleared).not.toContain("name = panose;")
	})

	it("reconciles a fixed-pitch font's panose with isFixedPitch", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const text = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				style: { ...project.source.style, monospaced: true },
			},
		}).text
		const withPanose = (bytes: string) =>
			text.replace(
				"name = panose;\nvalue = (\n2,\n0,\n0,\n9,\n0,\n0,\n0,\n0,\n0,\n0\n);",
				`name = panose;\nvalue = (\n${bytes.split(",").join(",\n")}\n);`,
			)

		// All "any" says nothing beyond isFixedPitch.
		const zeros = withPanose("0,0,0,0,0,0,0,0,0,0")
		expect(zeros).not.toBe(text)
		const unspecified = importOk(zeros)
		expect(unspecified.source.style.monospaced).toBe(true)
		expect(unspecified.source.style.panose).toBeUndefined()
		expect(unspecified.warnings).not.toContainEqual(
			expect.objectContaining({ path: "$.customParameters.panose" }),
		)

		// A conflicting proportion gives way, and the other digits stay.
		const modern = importOk(withPanose("2,0,6,3,0,0,0,0,0,0"))
		expect(modern.source.style).toMatchObject({
			monospaced: true,
			panose: { familyKind: "latinText", weight: "medium" },
		})
		expect(modern.source.style.panose).not.toHaveProperty("proportion")
		expect(modern.warnings).toContainEqual(
			expect.objectContaining({
				path: "$.customParameters.panose",
				message: expect.stringContaining('proportion "modern"'),
			}),
		)
	})

	it("warns about a panose parameter that isn't PANOSE 2.0", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const valid = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				style: {
					...project.source.style,
					panose: { familyKind: "latinText", proportion: "monospaced" },
				},
			},
		}).text
		const invalid = valid.replace(
			"name = panose;\nvalue = (\n2,\n0,\n0,\n9,",
			"name = panose;\nvalue = (\n2,\n0,\n0,\n12,",
		)
		expect(invalid).not.toBe(valid)
		const imported = importOk(invalid)
		expect(imported.source.style.panose).toBeUndefined()
		expect(imported.warnings).toContainEqual(
			expect.objectContaining({ path: "$.customParameters.panose" }),
		)
	})

	it("ignores disabled line-metric parameters and keeps them on export", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const { metrics } = project.source
		const override = metrics.ascender + 200
		const enabled = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				metrics: { ...metrics, typoAscender: override },
			},
		}).text
		const disabled = ["typoAscender", "hheaAscender"].reduce(
			(text, name) =>
				text.replaceAll(
					`name = ${name};\nvalue = ${override};`,
					`disabled = 1;\nname = ${name};\nvalue = ${override};`,
				),
			enabled,
		)
		expect(disabled).not.toBe(enabled)

		// Glyphs ignores them, so the import does too.
		const imported = throughProjectFiles(importOk(disabled))
		expect(imported.source.metrics.typoAscender).toBeUndefined()
		expect(exportGlyphsSource(imported).text).toBe(disabled)

		// An edit adds enabled parameters and leaves the disabled ones alone.
		const edited = exportGlyphsSource({
			...imported,
			source: {
				...imported.source,
				metrics: { ...imported.source.metrics, typoAscender: override + 1 },
			},
		}).text
		const masterCount = project.source.masters.length
		expect(edited.split(`disabled = 1;\nname = typoAscender;`).length - 1).toBe(
			masterCount,
		)
		expect(importOk(edited).source.metrics.typoAscender).toBe(override + 1)
	})

	it("reports hhea metrics that differ from the typographic metrics", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const { metrics } = project.source
		const exported = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				metrics: { ...metrics, typoAscender: metrics.ascender + 200 },
			},
		})
		const text = exported.text.replaceAll(
			`name = hheaAscender;\nvalue = ${metrics.ascender + 200};`,
			`name = hheaAscender;\nvalue = ${metrics.ascender + 300};`,
		)
		const result = importGlyphsSource(text)
		if (!result.ok) throw new Error("import failed")
		expect(result.value.source.metrics.typoAscender).toBe(
			metrics.ascender + 200,
		)
		expect(result.value.warnings).toContainEqual(
			expect.objectContaining({
				message: expect.stringContaining("hhea metrics that differ"),
			}),
		)
	})

	it("keeps Glyphs feature code when the feature file is reformatted", () => {
		const project = throughProjectFiles(importOk(compiledFeatureFixture))
		const [path, text] = [...project.featureFiles][0]!
		// What the project formatter does: indent feature bodies and change the
		// blank lines between sections.
		const formatted = `\n${text.replace("\nsub A by Aacute;\n", "\n  sub A by Aacute;\n")}\n\n`
		expect(formatted).toContain("{\n  sub A by Aacute;\n} salt;")
		const unchanged = exportGlyphsSource({
			...project,
			featureFiles: new Map([[path, formatted]]),
		})
		expect(unchanged.text).toBe(compiledFeatureFixture)
		// An edited section exports without the formatter's indentation.
		const edited = exportGlyphsSource({
			...project,
			featureFiles: new Map([
				[
					path,
					formatted.replace(
						"  sub A by Aacute;",
						"  sub A by A.ref;\n  sub Aacute by A;",
					),
				],
			]),
		})
		expect(edited.text).toContain('code = "sub A by A.ref;\nsub Aacute by A;";')
	})

	it("keeps Glyphs' automatic code while the glyphs generate the same code", () => {
		expect(automaticFixture).toContain('automatic = 1;\ncode = "feature salt;')
		const imported = importOk(automaticFixture)
		// The glyphs as automatic feature generation saw them at import.
		expect(
			imported.interchange.font.automaticFeatureGlyphs?.map(
				(item) => item.name,
			),
		).toEqual(imported.source.glyphs.map((item) => item.name))
		// create-font would write the class on one line, but nothing changed.
		const exported = exportGlyphsSource(throughProjectFiles(imported))
		expect(exported.text).toBe(automaticFixture)
	})

	it("regenerates automatic code when the glyphs change", () => {
		const project = throughProjectFiles(importOk(automaticFixture))
		const capital = glyph(project.source, "A")
		const source: EditorFontSource = {
			...project.source,
			glyphs: [
				...project.source.glyphs,
				{ ...capital, id: "glyph:A.case" as GlyphId, name: "A.case" },
			],
		}
		const { text } = exportGlyphsSource({ ...project, source })
		expect(text).toContain(
			'automatic = 1;\ncode = "A Aacute A.case";\nname = Uppercase;',
		)
		// A new automatic feature, placed in Glyphs' feature order, and
		// referenced from aalt.
		expect(text).toContain(
			'automatic = 1;\ncode = "feature case;\nfeature salt;\n";\ntag = aalt;\n},\n{\nautomatic = 1;\ncode = "sub A by A.case;\n";\ntag = case;\n},\n{\ncode = "sub A by Aacute;";\ntag = salt;',
		)
		// Nothing about the language systems changed.
		expect(text).toContain(
			'automatic = 1;\ncode = "languagesystem DFLT dflt;\n";',
		)
	})

	it("keeps Glyphs' automatic code through edits that leave the glyphs alone", () => {
		const project = throughProjectFiles(importOk(automaticFixture))
		// Glyphs wrote the Uppercase class over two lines; create-font would
		// write it on one, but the glyphs generate what they did at import.
		expect(project.interchange.font.automaticFeatureGlyphs).toBeDefined()
		const renamed: EditorFontSource = {
			...project.source,
			names: { ...project.source.names, typographicFamily: "Renamed" },
		}
		const { text } = exportGlyphsSource({ ...project, source: renamed })
		expect(text).toContain('code = "A\nAacute\n";\nname = Uppercase;')
	})

	it("does not regenerate a project imported without automatic entries", () => {
		const imported = importOk(fixture)
		expect(imported.interchange.font.automaticFeatureGlyphs).toBeUndefined()
	})

	it("makes edited automatic entries manual and keeps deleted ones deleted", () => {
		const project = throughProjectFiles(importOk(automaticFixture))
		const [path, text] = [...project.featureFiles][0]!
		const sections = readGlyphsFeatureFile(text, path)
			.filter((section) => section.name !== "aalt")
			.map((section) =>
				section.name === "Uppercase" ? { ...section, code: "A" } : section,
			)
		const capital = glyph(project.source, "A")
		const exported = exportGlyphsSource({
			...project,
			source: {
				...project.source,
				glyphs: [
					...project.source.glyphs,
					{ ...capital, id: "glyph:A.case" as GlyphId, name: "A.case" },
				],
			},
			featureFiles: new Map([[path, writeGlyphsFeatureFile(sections)]]),
		})
		expect(exported.text).toContain(
			"classes = (\n{\ncode = A;\nname = Uppercase;",
		)
		expect(exported.text).not.toContain("tag = aalt;")
		expect(exported.text).toContain(
			'automatic = 1;\ncode = "sub A by A.case;\n";\ntag = case;',
		)
	})

	it("regenerates a fallback glyph once it is edited natively", () => {
		const project = throughProjectFiles(importOk(fixture))
		const source: EditorFontSource = {
			...project.source,
			glyphs: project.source.glyphs.map((item) =>
				item.name !== "acutecomb" ? item : { ...item, note: "edited" },
			),
		}
		const exported = exportGlyphsSource({ ...project, source })
		// The node name is not modeled, so the regenerated glyph loses it.
		expect(exported.text).toContain("glyphname = acutecomb;\nlayers = (")
		expect(exported.text).toContain("note = edited;\nunicode = 769;")
		expect(exported.text).not.toContain("{name = foot;}")
		expect(exported.text).toContain("(200,810,cs)")
	})
})

const theia = new URL("../../../../samples/theia/", import.meta.url)
const theiaFiles = ["Theia_Glyphs_3.glyphs", "Theia_Glyphs_4.glyphs"].filter(
	(name) => existsSync(new URL(name, theia)),
)

describe.skipIf(theiaFiles.length === 0)("Theia round trip", () => {
	it.each(theiaFiles)(
		"writes %s back byte for byte through project files",
		(name) => {
			const text = readFileSync(new URL(name, theia), "utf8")
			const imported = importOk(text)
			const components = imported.source.glyphs.flatMap((item) =>
				item.layers.flatMap((layer) => layer.components ?? []),
			)
			const anchors = imported.source.glyphs.flatMap((item) =>
				item.layers.flatMap((layer) => layer.anchors ?? []),
			)
			expect(components).toHaveLength(1291)
			expect(anchors).toHaveLength(350)
			// Glyphs' export conventions, made native: no-break space and
			// zero-width combining marks.
			expect(imported.source.cmap).toContainEqual({
				codePoint: 0xa0,
				glyphId: glyph(imported.source, "space").id,
			})
			expect(
				imported.source.glyphs.filter(
					(item) => item.category === "nonspacing-mark",
				),
			).toHaveLength(21)
			expect(
				[...imported.interchange.glyphs.values()].filter(
					(record) => record.original !== undefined,
				),
			).toEqual([])
			const exported = exportGlyphsSource(throughProjectFiles(imported))
			expect(exported.warnings).toEqual([])
			expect(exported.text === text).toBe(true)
		},
		60_000,
	)
})
