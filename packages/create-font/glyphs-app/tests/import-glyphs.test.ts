import { describe, expect, it } from "vite-plus/test"

import { importGlyphsSource } from "../src/index.ts"
import { createFontEditorState } from "@create-font/states"

const glyphsFixture = `{
.appVersion = "3200";
familyName = "Import Test";
customParameters = (
{
name = Axes;
value = ({ Name = Weight; Tag = wght; });
}
);
fontMaster = (
{
ascender = 800;
capHeight = 700;
descender = -200;
id = regular;
weight = Regular;
weightValue = 400;
xHeight = 500;
},
{
ascender = 820;
capHeight = 720;
descender = -210;
id = bold;
weight = Bold;
weightValue = 700;
xHeight = 510;
}
);
glyphs = (
{
glyphname = base;
layers = (
{
layerId = regular;
paths = ({ closed = 1; nodes = ("0 0 LINE", "50 100 OFFCURVE", "100 100 OFFCURVE", "150 0 CURVE SMOOTH"); });
width = 200;
},
{
layerId = bold;
paths = ({ closed = 1; nodes = ("0 0 LINE", "50 110 OFFCURVE", "110 110 OFFCURVE", "160 0 CURVE SMOOTH"); });
width = 220;
}
);
leftKerningGroup = base;
rightKerningGroup = base;
unicode = 0062;
},
{
glyphname = composed;
layers = (
{ components = ({ name = base; transform = "{1, 0, 0, 1, 25, 10}"; }); layerId = regular; width = 250; },
{ components = ({ name = base; transform = "{1, 0, 0, 1, 30, 10}"; }); layerId = bold; width = 270; }
);
unicode = 0063;
}
);
features = ({ code = "sub base by composed;"; name = salt; });
instances = (
{ interpolationWeight = 400; name = Regular; },
{ interpolationWeight = 700; name = Bold; },
{ instanceInterpolations = { regular = 0.5; bold = 0.5; }; name = Medium; }
);
kerning = {
regular = { "@MMK_L_base" = { "@MMK_R_base" = -25; }; };
bold = { base = { composed = -40; }; };
};
unitsPerEm = 1000;
versionMajor = 1;
versionMinor = 23;
}`

// Compact Glyphs 3 fixture using the tuple/path, component, metrics, axis,
// Unicode, feature-tag, and kerningLTR spellings from the published format.
const glyphsV3Fixture = `{
.appVersion = "3210";
.formatVersion = 3;
axes = ({ default = 700; hidden = 1; name = Weight; tag = wght; });
familyName = "V3\\U0020Import";
metrics = (
{ type = ascender; },
{ type = "cap height"; },
{ type = "x-height"; },
{ type = descender; },
{ type = baseline; },
{ type = "italic angle"; }
);
fontMaster = (
{ axesValues = (400); id = regular; metricValues = ({ pos = 800; over = 10; }, { pos = 700; over = 8; }, { pos = 500; over = 6; }, { pos = -200; over = 9; }, { pos = 0; over = 12; }, { pos = 0; }); name = Regular; },
{ axesValues = (700); id = bold; metricValues = ({ pos = 820; over = 11; }, { pos = 720; over = 9; }, { pos = 510; over = 7; }, { pos = -210; over = 10; }, { pos = 0; over = 13; }, { pos = 0; }); name = Bold; }
);
glyphs = (
{
glyphname = nested;
layers = (
{ layerId = regular; shapes = ({ ref = composed; pos = (3, 4); scale = (1, 2); angle = 90; slant = (0, 0); }); width = 400; },
{ layerId = bold; shapes = ({ ref = composed; pos = (3, 4); scale = (1, 2); angle = 90; slant = (0, 0); }); width = 420; }
);
unicode = (110, 241);
},
{
glyphname = base;
kernRight = base;
layers = (
{ layerId = regular; shapes = ({ closed = 1; nodes = ((0, 0, l), (50, 100, o), (100, 100, o), (150, 0, cs, { name = point; })); }); width = 200; },
{ layerId = bold; shapes = ({ closed = 1; nodes = ((0, 0, l), (50, 110, o), (110, 110, o), (160, 0, cs)); }); width = 220; }
);
note = "escape\\a\\e\\v";
unicode = 98;
},
{
glyphname = composed;
kernLeft = base;
layers = (
{ layerId = regular; shapes = ({ ref = base; pos = (10, 20); scale = (2, 1); angle = 0; slant = (45, 0); }); width = 300; },
{ layerId = bold; shapes = ({ ref = base; pos = (10, 20); scale = (2, 1); angle = 0; slant = (45, 0); }); width = 320; }
);
unicode = 99;
},
{
glyphname = .notdef;
layers = ({ layerId = regular; shapes = (); width = 500; }, { layerId = bold; shapes = (); width = 500; });
}
);
classes = ({ code = "this is invalid"; disabled = 1; name = Broken; });
featurePrefixes = ({ code = "this is invalid"; disabled = 1; name = Broken; });
features = ({ code = "sub base by composed;"; tag = salt; });
instances = ({ axesValues = (700); name = Bold; });
kerningLTR = {
regular = {};
bold = {
base = { composed = -30; };
"@MMK_L_base" = { composed = -20; "@MMK_R_base" = -10; };
};
};
customParameters = ({ name = glyphOrder; value = (nested, base, composed, .notdef); });
unitsPerEm = 1000;
}`

const registeredAxesFixture = `{
.formatVersion = 3;
axes = (
{ default = 700; name = Weight; tag = wght; },
{ default = 75; name = Width; tag = wdth; },
{ default = -12; name = Slant; tag = slnt; },
{ default = 1; name = Italic; tag = ital; }
);
familyName = "Registered Style";
fontMaster = (
{ axesValues = (400, 100, 0, 0); ascender = 800; capHeight = 700; descender = -200; id = regular; name = Regular; xHeight = 500; },
{ axesValues = (700, 75, -12, 1); ascender = 800; capHeight = 700; descender = -200; id = italic; name = "Bold Italic"; xHeight = 500; }
);
glyphs = (
{ glyphname = .notdef; layers = ({ layerId = regular; shapes = (); width = 500; }, { layerId = italic; shapes = (); width = 500; }); },
{ glyphname = A; layers = (
{ layerId = regular; shapes = ({ closed = 1; nodes = ((0, 0, l), (50, 100, l), (100, 0, l)); }); width = 120; },
{ layerId = italic; shapes = ({ closed = 1; nodes = ((0, 0, l), (60, 100, l), (110, 0, l)); }); width = 130; }
); unicode = 65; }
);
unitsPerEm = 1000;
}`

const overflowCornerFixture = `{
familyName = "Open Corner Import";
fontMaster = ({ ascender = 800; descender = -200; id = regular; });
glyphs = (
{
glyphname = overflowCorner;
layers = ({
layerId = regular;
paths = ({ closed = 1; nodes = ("0 0 LINE", "120 0 LINE", "100 -20 LINE", "100 100 LINE", "0 100 LINE"); });
width = 200;
});
unicode = 004F;
}
);
unitsPerEm = 1000;
}`

function componentExpansionFixture(depth: number, references: number): string {
	const glyphs = Array.from({ length: depth + 1 }, (_, index) => {
		const shapes =
			index === 0
				? `paths = ({ closed = 1; nodes = ("0 0 LINE", "50 100 LINE", "100 0 LINE"); });`
				: `components = (${Array.from(
						{ length: references },
						() => `{ name = g${index - 1}; }`,
					).join(",")});`
		return `{ glyphname = g${index}; layers = ({ layerId = master; ${shapes} width = 100; }); }`
	})
		.reverse()
		.join(",")
	return `{ familyName = Limits; fontMaster = ({ id = master; }); glyphs = (${glyphs}); unitsPerEm = 1000; }`
}

describe("Glyphs.app import", () => {
	it("preserves Glyphs overflow nodes in source and infers their corner at export", () => {
		const result = importGlyphsSource(overflowCornerFixture)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		const importedGlyph = result.value.source.glyphs.find(
			(glyph) => glyph.name === "overflowCorner",
		)!
		expect(importedGlyph.layers[0]?.contours[0]?.points).toHaveLength(5)

		const editor = createFontEditorState({ key: "glyphs/open-corner-import" })
		editor.actions.load(result.value.source)
		const compilation = editor.read.compilation()
		expect(compilation.stage).not.toBe("projection-failed")
		if (compilation.stage === "projection-failed")
			throw new Error("Imported fixture did not project.")
		const exported = compilation.source.glyphs.find(
			(glyph) => glyph.name === "overflowCorner",
		)!
		expect(exported.contours[0]).toEqual([
			{ x: 0, y: 0, onCurve: true },
			{ x: 100, y: 0, onCurve: true },
			{ x: 100, y: 100, onCurve: true },
			{ x: 0, y: 100, onCurve: true },
		])
	})

	it("keeps Glyphs 2 and interleaved Glyphs 3 stem slots including unused widths", () => {
		const legacy = importGlyphsSource(
			glyphsFixture.replace(
				"id = regular;",
				"horizontalStems = (120,0); verticalStems = (130,140); id = regular;",
			),
		)
		const modern = importGlyphsSource(
			glyphsV3Fixture
				.replace(
					"fontMaster =",
					"stems = ({horizontal=1;},{name=v0;},{horizontal=1;},{name=v1;}); fontMaster =",
				)
				.replace(
					"id = regular;",
					"stemValues = (120,130,0,140); id = regular;",
				),
		)
		for (const result of [legacy, modern]) {
			if (!result.ok) throw new Error(JSON.stringify(result.errors))
			expect(result.value.source.masters[0]?.stemWidths).toEqual({
				horizontal: [120, 0],
				vertical: [130, 140],
			})
			expect(result.value.source.masters[1]?.stemWidths).toBeUndefined()
		}
	})

	it("reads signed Glyphs 2 zones, including a changing x-height and an extra top", () => {
		const result = importGlyphsSource(
			glyphsFixture
				.replace(
					"id = regular;",
					'alignmentZones = ("{0, -30}", "{500, 30}", "{650, 30}", "{700, 30}", "{-200, -30}"); id = regular;',
				)
				.replace(
					"id = bold;",
					'alignmentZones = ("{0, -30}", "{510, 20}", "{650, 30}", "{720, 30}", "{-210, -30}"); id = bold;',
				),
		)
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		const { source } = result.value
		expect(source.metrics.overshoots).toMatchObject({
			baseline: 30,
			xHeight: 30,
			capHeight: 30,
			descender: 30,
		})
		expect(source.masters[0]?.alignmentZones).toContainEqual({
			name: "zone 1",
			position: 650,
			overshoot: 30,
		})
		expect(source.masters[1]?.alignmentZones).toContainEqual({
			name: "xHeight",
			position: 510,
			overshoot: 20,
		})
	})

	it("preserves an implicit zero baseline and master-specific Glyphs 3 zones", () => {
		const result = importGlyphsSource(
			glyphsV3Fixture.replace("pos = 0; over = 13;", "over = -13;"),
		)
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		const { source } = result.value
		expect(source.metrics.overshoots.baseline).toBe(13)
		expect(source.masters[0]?.alignmentZones).toContainEqual({
			name: "baseline",
			position: 0,
			overshoot: -12,
		})
		expect(source.masters[0]?.alignmentZones).toContainEqual({
			name: "xHeight",
			position: 500,
			overshoot: 6,
		})
	})

	it("lowers masters, cubic paths, components, cmap, kerning, and features", () => {
		const result = importGlyphsSource(glyphsFixture)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		const { source } = result.value
		expect(source.names).toMatchObject({
			family: "Import Test",
			subfamily: "Regular",
		})
		// Glyphs' 1.023 is minor 2, patch 3.
		expect(source.version).toBe("1.2.3")
		expect(source.axes).toEqual([
			{
				id: "axis:wght",
				tag: "wght",
				name: "Weight",
				min: 400,
				default: 400,
				max: 700,
			},
		])
		expect(source.masters).toHaveLength(2)
		expect(source.instances[1]?.coordinates).toEqual({ "axis:wght": 700 })
		expect(source.instances[2]?.coordinates).toEqual({ "axis:wght": 550 })
		expect(source.cmap).toEqual([
			{ codePoint: 0x62, glyphId: "glyph:base" },
			{ codePoint: 0x63, glyphId: "glyph:composed" },
		])
		expect(source.glyphs[0]?.name).toBe(".notdef")
		const base = source.glyphs.find((glyph) => glyph.name === "base")
		const composed = source.glyphs.find((glyph) => glyph.name === "composed")
		expect(base?.layers[0]?.contours[0]?.points[0]?.outgoing).toEqual({
			x: 50,
			y: 100,
		})
		expect(base?.layers[0]?.contours[0]?.points[1]).toMatchObject({
			incoming: { x: -50, y: 100 },
			mode: "soft",
		})
		expect(composed?.layers[0]?.contours).toEqual([])
		expect(composed?.layers[0]?.components).toEqual([
			expect.objectContaining({ glyphId: "glyph:base", x: 25, y: 10 }),
		])
		expect(source.kerning).toContainEqual({
			left: "@base",
			right: "@base",
			values: { "master:regular": -25 },
		})
		expect(result.value.featureFile?.text).toContain("feature salt {")
		expect(result.value.warnings).not.toContainEqual(
			expect.objectContaining({
				message: expect.stringContaining("expanded to contours"),
			}),
		)
		expect(result.value.warnings).not.toContainEqual(
			expect.objectContaining({ code: "glyphs.unsupported_kerning" }),
		)
	})

	it("imports authentic Glyphs 3 records and composes nested affine components", () => {
		const result = importGlyphsSource(glyphsV3Fixture)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		const { source } = result.value
		expect(source.names).toMatchObject({
			family: "V3 Import",
			subfamily: "Bold",
		})
		expect(source.defaultMasterId).toBe("master:bold")
		expect(source.axes).toEqual([
			{
				id: "axis:wght",
				tag: "wght",
				name: "Weight",
				min: 400,
				default: 700,
				max: 700,
				hidden: true,
			},
		])
		expect(source.style).toMatchObject({ weightClass: 700, bold: true })
		expect(source.metrics).toMatchObject({
			ascender: 820,
			descender: -210,
			winAscent: 820,
			// Counterclockwise component rotation keeps every outline above
			// the descender, so the descender sets winDescent.
			winDescent: 210,
			overshoots: {
				baseline: 13,
				ascender: 11,
				descender: 10,
				xHeight: 7,
				capHeight: 9,
			},
		})
		expect(source.glyphs[0]?.name).toBe(".notdef")
		const base = source.glyphs.find((glyph) => glyph.name === "base")
		const nested = source.glyphs.find((glyph) => glyph.name === "nested")
		expect(base?.note).toBe("escape\x07\x1b\v")
		expect(base?.layers[0]?.contours[0]?.points[0]?.outgoing).toEqual({
			x: 50,
			y: 100,
		})
		expect(nested?.layers[0]?.components).toEqual([
			expect.objectContaining({
				glyphId: "glyph:composed",
				x: 3,
				y: 4,
				scaleY: 2,
				angle: 90,
			}),
		])
		// composed: scale (2, 1) and a 45° slant place base's (0, 0) and
		// (150, 0) at (10, 20) and (310, 20); nested then scales by (1, 2) and
		// turns 90° counterclockwise: (x, y) → (3 - 2y, 4 + x).
		const editor = createFontEditorState({ key: "glyphs/v3-nested" })
		editor.actions.load(source)
		const compiled = editor.read.glyphLayer("master:regular", "glyph:nested")
		expect(compiled.ok).toBe(true)
		if (!compiled.ok) return
		expect(compiled.value.contours[0]).toEqual(
			expect.arrayContaining([
				{ x: -37, y: 14, onCurve: true },
				{ x: -37, y: 314, onCurve: true },
			]),
		)
		expect(source.cmap).toEqual(
			expect.arrayContaining([
				{ codePoint: 98, glyphId: "glyph:base" },
				{ codePoint: 110, glyphId: "glyph:nested" },
				{ codePoint: 241, glyphId: "glyph:nested" },
			]),
		)
		// Groups stay groups, and each master keeps its own kerning.
		expect(source.kerning).toEqual([
			{
				left: "glyph:base",
				right: "glyph:composed",
				values: { "master:bold": -30 },
			},
			{
				left: "@base",
				right: "glyph:composed",
				values: { "master:bold": -20 },
			},
			{ left: "@base", right: "@base", values: { "master:bold": -10 } },
		])
		expect(
			source.glyphs.find((glyph) => glyph.name === "base")?.kerningGroups,
		).toEqual({ right: "base" })
		expect(
			source.glyphs.find((glyph) => glyph.name === "composed")?.kerningGroups,
		).toEqual({ left: "base" })
		expect(result.value.featureFile?.text).toContain("feature salt {")
	})

	it("derives registered-axis style defaults accepted by target ingestion", () => {
		const result = importGlyphsSource(registeredAxesFixture)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.value.source.defaultMasterId).toBe("master:italic")
		expect(result.value.source.style).toEqual({
			weightClass: 700,
			widthClass: 3,
			italic: true,
			bold: true,
			oblique: false,
			italicAngle: -12,
		})
		const editor = createFontEditorState({ key: "glyphs/registered-style" })
		editor.actions.load(result.value.source)
		expect(editor.read.compilation().ok).toBe(true)
	})

	it("rejects declared defaults that do not exactly match a complete master", () => {
		const result = importGlyphsSource(
			registeredAxesFixture.replace("default = 700", "default = 550"),
		)

		expect(result).toEqual({
			ok: false,
			errors: [
				expect.objectContaining({
					code: "glyphs.invalid_value",
					path: "$.axes",
					message: expect.stringContaining("exactly match one font master"),
				}),
			],
		})
	})

	it("returns a source position for malformed property lists", () => {
		const result = importGlyphsSource("{\nfamilyName = MissingSemicolon\n}")

		expect(result).toEqual({
			ok: false,
			errors: [
				expect.objectContaining({
					code: "glyphs.parse",
					line: 3,
					column: 1,
				}),
			],
		})
	})

	it("rejects quadratic outlines instead of silently changing them", () => {
		const result = importGlyphsSource(
			glyphsFixture.replace(
				'"50 100 OFFCURVE", "100 100 OFFCURVE", "150 0 CURVE SMOOTH"',
				'"75 100 OFFCURVE", "150 0 QCURVE SMOOTH"',
			),
		)

		expect(result).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({ code: "glyphs.unsupported_curve" }),
			]),
		})
	})

	it("omits feature text that would invalidate the native project", () => {
		const result = importGlyphsSource(
			glyphsFixture.replace("sub base by composed;", "pos base 10;"),
		)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.value.featureFile).toBeUndefined()
		expect(result.value.warnings).toContainEqual(
			expect.objectContaining({ code: "glyphs.unsupported_feature" }),
		)
	})

	it("covers off-curve control bounds in Windows metrics", () => {
		const result = importGlyphsSource(
			glyphsFixture.replaceAll("50 100 OFFCURVE", "50 1200 OFFCURVE"),
		)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.value.source.metrics.winAscent).toBe(1210)
	})

	it("covers a mark above the highest top anchor in Windows metrics", () => {
		const withAnchor = (layer: string) =>
			`layerId = ${layer};\nanchors = ({ name = top; position = "{75, 790}"; });\npaths = ({ closed = 1; nodes = ("0 0 LINE", "50 1`
		const mark = (layer: string) =>
			`{ anchors = ({ name = _top; position = "{50, 500}"; }); layerId = ${layer}; paths = ({ closed = 1; nodes = ("0 600 LINE", "100 600 LINE", "50 900 LINE"); }); width = 0; }`
		const result = importGlyphsSource(
			glyphsFixture
				.replace(
					'layerId = regular;\npaths = ({ closed = 1; nodes = ("0 0 LINE", "50 1',
					withAnchor("regular"),
				)
				.replace(
					'layerId = bold;\npaths = ({ closed = 1; nodes = ("0 0 LINE", "50 1',
					withAnchor("bold"),
				)
				.replace(
					"{\nglyphname = composed;",
					`{ glyphname = acutecomb; layers = (${mark("regular")}, ${mark("bold")}); unicode = 0301; },\n{\nglyphname = composed;`,
				),
		)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		// 790 − 500 + 900: the base's top anchor, less the mark's, plus its top.
		expect(result.value.source.metrics.winAscent).toBe(1190)
	})

	it("does not map Unicode to non-exporting glyphs", () => {
		const result = importGlyphsSource(
			glyphsFixture.replace(
				"glyphname = base;",
				"export = 0; glyphname = base;",
			),
		)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.value.source.cmap).not.toContainEqual(
			expect.objectContaining({ glyphId: "glyph:base" }),
		)
		expect(result.value.warnings).toContainEqual(
			expect.objectContaining({
				code: "glyphs.unsupported_data",
				message: expect.stringContaining("non-exporting glyphs"),
			}),
		)
	})

	it("bounds parser nesting and rejects unsupported and binary formats", () => {
		const nested = `${"(".repeat(257)}value${")".repeat(257)}`
		expect(importGlyphsSource(nested)).toEqual({
			ok: false,
			errors: [
				expect.objectContaining({
					code: "glyphs.resource_limit",
					message: expect.stringContaining("nesting depth"),
				}),
			],
		})
		expect(
			importGlyphsSource(`{ value = "${"x".repeat(1_048_577)}"; }`),
		).toEqual({
			ok: false,
			errors: [
				expect.objectContaining({
					code: "glyphs.resource_limit",
					message: expect.stringContaining("token limit"),
				}),
			],
		})
		expect(importGlyphsSource("bplist00payload")).toEqual({
			ok: false,
			errors: [
				expect.objectContaining({
					code: "glyphs.parse",
					message: expect.stringContaining("Binary property lists"),
				}),
			],
		})
		expect(importGlyphsSource("é".repeat(16_777_217))).toEqual({
			ok: false,
			errors: [
				expect.objectContaining({
					code: "glyphs.resource_limit",
					message: expect.stringContaining("32 MiB"),
				}),
			],
		})
		expect(importGlyphsSource("{ .formatVersion = 5; }")).toEqual({
			ok: false,
			errors: [expect.objectContaining({ code: "glyphs.unsupported_version" })],
		})
	})

	it("rejects missing component geometry, cycles, identifier collisions, and v3 hexadecimal Unicode", () => {
		const missing = glyphsV3Fixture.replace("ref = base", "ref = absent")
		expect(importGlyphsSource(missing)).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({ code: "glyphs.missing_component" }),
			]),
		})

		const cycle = glyphsV3Fixture.replace(
			"ref = composed; pos = (3, 4)",
			"ref = nested; pos = (3, 4)",
		)
		expect(importGlyphsSource(cycle)).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({ code: "glyphs.component_cycle" }),
			]),
		})

		const invalidUnicode = glyphsV3Fixture.replace(
			"unicode = 98;",
			"unicode = ABC;",
		)
		expect(importGlyphsSource(invalidUnicode)).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({
					code: "glyphs.invalid_value",
					message: expect.stringContaining("decimal"),
				}),
			]),
		})

		const collision = glyphsV3Fixture
			.replace("glyphname = composed;", "glyphname = base/;")
			.replace("glyphname = .notdef;", "glyphname = base_;")
		expect(importGlyphsSource(collision)).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({
					code: "glyphs.invalid_value",
					message: expect.stringContaining("same create-font ID"),
				}),
			]),
		})
	})

	it("bounds component nesting and expanded output", () => {
		expect(importGlyphsSource(componentExpansionFixture(65, 1))).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({
					code: "glyphs.resource_limit",
					message: expect.stringContaining("maximum depth"),
				}),
			]),
		})
		expect(importGlyphsSource(componentExpansionFixture(14, 2))).toEqual({
			ok: false,
			errors: expect.arrayContaining([
				expect.objectContaining({
					code: "glyphs.resource_limit",
					message: expect.stringContaining("contours"),
				}),
			]),
		})
	})
})
