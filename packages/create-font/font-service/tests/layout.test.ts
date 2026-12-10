import {
	ingestVariableFont,
	serializeVariableFont,
	withVariableFontLayout,
	type GsubLookup,
	type OpenTypeLayout,
	type VariableFontSource,
} from "@create-font/target"
import { describe, expect, test } from "vite-plus/test"

import { createFontService, type FontIdentityDescriptor } from "../src/index.ts"
// Relative, like the fixture: font-service does not depend on the compiler.
import { analyzeFeaProject } from "../../source/src/fea.ts"
import { makeGeometricOFont } from "../../target/tests/fixtures/geometric-o.ts"

const descriptor: FontIdentityDescriptor = {
	source: "test:layout",
	family: "Layout Fixture",
	revision: 1,
}

const O = 1
const f = 2
const i = 3
const f_i = 4
const A = 5
const B = 6
const acutecomb = 7
const idotaccent = 8
const Aalt = 9
const Balt = 10

function fixtureFont(extraGlyphs = 0) {
	const source = makeGeometricOFont()
	const template = source.glyphs[1]!
	const glyph = (name: string, advanceWidth: number) => ({
		...template,
		name,
		advanceWidth,
	})
	const expanded: VariableFontSource = {
		...source,
		names: {
			...source.names,
			family: "Layout Fixture",
			fullName: "Layout Fixture",
			uniqueId: "CRFT:Layout Fixture:1",
			postScriptName: "LayoutFixture",
		},
		glyphs: [
			source.glyphs[0]!,
			glyph("O", 1_000),
			glyph("f", 400),
			glyph("i", 240),
			glyph("f_i", 560),
			glyph("A", 700),
			glyph("B", 680),
			glyph("acutecomb", 0),
			glyph("idotaccent", 240),
			glyph("A.alt", 720),
			glyph("B.alt", 690),
			...Array.from({ length: extraGlyphs }, (_, index) =>
				glyph(`extra${index}`, 500),
			),
		],
		cmap: [
			{ codePoint: 0x4f, glyph: O },
			{ codePoint: 0x66, glyph: f },
			{ codePoint: 0x69, glyph: i },
			{ codePoint: 0x41, glyph: A },
			{ codePoint: 0x42, glyph: B },
			{ codePoint: 0x0301, glyph: acutecomb },
		],
		kerning: [{ left: B, right: O, value: -80 }],
	}
	const ingested = ingestVariableFont(expanded)
	if (!ingested.ok) throw new Error(JSON.stringify(ingested.errors))
	return ingested.value
}

const systems = [
	{ script: "DFLT", language: "dflt" },
	{ script: "latn", language: "dflt" },
	{ script: "latn", language: "TRK " },
] as const

function fixtureLayout(extraCalt: readonly GsubLookup[] = []): OpenTypeLayout {
	const calt: GsubLookup = {
		type: "chain",
		flags: 0,
		rules: [
			{
				backtrack: [],
				input: [[A]],
				lookahead: [[B]],
				lookups: [{ sequenceIndex: 0, lookupIndex: 3 }],
			},
		],
	}
	return {
		gsub: {
			lookups: [
				{ type: "single", flags: 0, mapping: [[i, idotaccent]] },
				// Ligatures skip marks, as Glyphs writes them.
				{
					type: "ligature",
					flags: 0x8,
					ligatures: [{ components: [f, i], glyph: f_i }],
				},
				calt,
				{ type: "single", flags: 0, mapping: [[A, Aalt]] },
				{ type: "alternate", flags: 0, mapping: [[B, [Balt]]] },
				...extraCalt,
			],
			features: [
				{ tag: "locl", lookups: [0] },
				{ tag: "liga", lookups: [1] },
				{
					tag: "calt",
					lookups: [2, ...extraCalt.map((_, index) => 5 + index)],
				},
				{ tag: "salt", lookups: [4] },
			],
			languageSystems: [
				{ ...systems[0], features: [1, 2, 3] },
				{ ...systems[1], features: [1, 2, 3] },
				{ ...systems[2], features: [0, 1, 2, 3] },
			],
		},
		gpos: {
			lookups: [
				{
					type: "markToBase",
					flags: 0,
					classCount: 1,
					marks: [
						{ glyph: acutecomb, markClass: 0, anchor: { x: 100, y: 700 } },
					],
					bases: [
						{
							glyph: A,
							// Moves 50 right and 100 up at the heaviest weight.
							anchors: [{ x: 350, y: 700, xDeltas: [50], yDeltas: [100] }],
						},
					],
				},
			],
			features: [{ tag: "mark", lookups: [0] }],
			languageSystems: systems.map((system) => ({ ...system, features: [0] })),
		},
		languageSystems: systems,
		glyphClasses: [
			{ glyph: O, glyphClass: 1 },
			{ glyph: A, glyphClass: 1 },
			{ glyph: f_i, glyphClass: 2 },
			{ glyph: acutecomb, glyphClass: 3 },
		],
		variationRegions: [{ peak: { wght: 1 } }],
	}
}

function register(layout: OpenTypeLayout, extraGlyphs = 0) {
	const bytes = serializeVariableFont(
		withVariableFontLayout(fixtureFont(extraGlyphs), layout),
	)
	const service = createFontService()
	const result = service.registerFont(descriptor, bytes)
	if (result.value === undefined)
		throw new Error(JSON.stringify(result.diagnostics))
	const font = result.value.identity
	const shape = (
		text: string,
		options: Omit<Parameters<typeof service.shape>[0], "font" | "text"> = {},
	) => service.shape({ font, text, ...options }).value!.glyphs
	return { bytes, shape }
}

/** Lookup types in a serialized GSUB table. */
function gsubLookupTypes(bytes: Uint8Array): number[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const count = view.getUint16(4)
	for (let index = 0; index < count; index += 1) {
		const record = 12 + index * 16
		const tag = String.fromCharCode(...bytes.subarray(record, record + 4))
		if (tag !== "GSUB") continue
		const table = view.getUint32(record + 8)
		const lookupList = table + view.getUint16(table + 8)
		return Array.from({ length: view.getUint16(lookupList) }, (_, lookup) =>
			view.getUint16(lookupList + view.getUint16(lookupList + 2 + lookup * 2)),
		)
	}
	return []
}

describe("compiled OpenType layout", () => {
	test("applies language, ligature, contextual, and alternate substitutions", () => {
		const { shape } = register(fixtureLayout())
		const ids = (glyphs: readonly { glyphId: number }[]) =>
			glyphs.map(({ glyphId }) => glyphId)
		expect(ids(shape("i"))).toEqual([i])
		expect(ids(shape("i", { script: "Latn", language: "tr" }))).toEqual([
			idotaccent,
		])
		expect(ids(shape("fi"))).toEqual([f_i])
		// IgnoreMarks lets the ligature form across the mark.
		expect(ids(shape("f́i"))).toEqual([f_i, acutecomb])
		expect(ids(shape("AB"))).toEqual([Aalt, B])
		expect(ids(shape("AO"))).toEqual([A, O])
		expect(ids(shape("B", { features: [{ tag: "salt", value: 1 }] }))).toEqual([
			Balt,
		])
		expect(gsubLookupTypes(register(fixtureLayout()).bytes)).toEqual([
			1, 4, 6, 1, 3,
		])
	})

	test("kerns and attaches marks at anchors that vary with weight", () => {
		const { shape } = register(fixtureLayout())
		const [b] = shape("BO")
		expect(b!.xAdvance).toBe(680 - 80)
		for (const [wght, x, y] of [
			[100, 350, 700],
			[900, 400, 800],
			[500, 375, 750],
		] as const) {
			const [base, mark] = shape("Á", { variations: { wght } })
			// The mark's anchor (100, 700) lands on the base's anchor.
			expect(mark!.x + mark!.xOffset + 100 - base!.x - base!.xOffset).toBe(x)
			expect(mark!.yOffset + 700 - base!.yOffset).toBe(y)
			expect(mark!.xAdvance).toBe(0)
		}
	})

	test("kerns with values that vary with weight", () => {
		const { shape } = register({
			...fixtureLayout(),
			// Replaces the font's static B/O pair.
			kerning: [
				{ left: A, right: O, xAdvance: -40, xAdvanceDeltas: [-60] },
				{ left: B, right: O, xAdvance: -30 },
			],
		})
		for (const [wght, kern] of [
			[100, -40],
			[500, -70],
			[900, -100],
		] as const) {
			const [a] = shape("AO", { variations: { wght } })
			expect(a!.xAdvance).toBe(700 + kern)
			const [b] = shape("BO", { variations: { wght } })
			expect(b!.xAdvance).toBe(680 - 30)
		}
	})

	test("splits large kerning into subtables", () => {
		// 300 × 300 varying pairs are about a megabyte, far past what one
		// subtable's 16-bit offsets reach.
		const first = Balt + 1
		const glyphs = [
			O,
			A,
			B,
			...Array.from({ length: 297 }, (_, index) => first + index),
		]
		const kerning = glyphs.flatMap((left) =>
			glyphs.map((right) => ({
				left,
				right,
				xAdvance: -(left % 50),
				xAdvanceDeltas: [-(right % 40)],
			})),
		)
		const { shape } = register({ ...fixtureLayout(), kerning }, 297)
		for (const wght of [100, 900]) {
			const [o] = shape("OB", { variations: { wght } })
			expect(o!.xAdvance).toBe(1_000 - O - (wght === 900 ? B : 0))
			const [b] = shape("BA", { variations: { wght } })
			expect(b!.xAdvance).toBe(680 - B - (wght === 900 ? A : 0))
		}
	})

	test("moves lookups to Extension subtables when offsets overflow", () => {
		// Thousands of contextual rules push subtables past 16-bit offsets.
		const filler: GsubLookup = {
			type: "chain",
			flags: 0,
			rules: Array.from({ length: 6_000 }, () => ({
				backtrack: [[O]],
				input: [[B]],
				lookahead: [[O]],
				lookups: [{ sequenceIndex: 0, lookupIndex: 4 }],
			})),
		}
		const { bytes, shape } = register(fixtureLayout([filler]))
		expect(gsubLookupTypes(bytes)).toEqual([7, 7, 7, 7, 7, 7])
		expect(shape("AB").map(({ glyphId }) => glyphId)).toEqual([Aalt, B])
		expect(shape("OBO").map(({ glyphId }) => glyphId)).toEqual([O, Balt, O])
	})
})

describe("positioning compiled from feature code", () => {
	const names = [
		".notdef",
		"O",
		"f",
		"i",
		"f_i",
		"A",
		"B",
		"acutecomb",
		"idotaccent",
		"A.alt",
		"B.alt",
	]

	function compile(code: string): OpenTypeLayout {
		const path = "features/test.fea"
		const analysis = analyzeFeaProject({
			entries: [path],
			glyphs: names.map((name, id) => ({ export: true, id, name })),
			sources: new Map([[path, code]]),
		})
		if (!analysis.ok) throw new Error(JSON.stringify(analysis.diagnostics))
		return {
			...analysis.layout,
			glyphClasses: [
				{ glyph: A, glyphClass: 1 },
				{ glyph: B, glyphClass: 1 },
				{ glyph: f_i, glyphClass: 2 },
				{ glyph: acutecomb, glyphClass: 3 },
			],
		}
	}

	const noLiga = { features: [{ tag: "liga", value: 0 }] }

	test("adjusts single glyphs with value records", () => {
		const { shape } = register(
			compile(`
				valueRecordDef <20 30 40 0> LIFT;
				feature kern { pos A <LIFT>; pos [f i] 5; } kern;
			`),
		)
		const [a] = shape("A")
		expect([a!.xOffset, a!.yOffset, a!.xAdvance]).toEqual([20, 30, 740])
		expect(shape("fi", noLiga).map((glyph) => glyph.xAdvance)).toEqual([
			405, 245,
		])
	})

	test("positions pairs, with glyph pairs ahead of class pairs", () => {
		const { shape } = register(
			compile(`
				@AB = [A B];
				feature kern {
					pos @AB i -99;
					pos A i -10;
					enum pos [f i] A 7;
					pos A <0 0 0 0> B <0 50 0 0>;
				} kern;
			`),
		)
		expect(shape("Ai", noLiga)[0]!.xAdvance).toBe(690)
		expect(shape("Bi", noLiga)[0]!.xAdvance).toBe(581)
		expect(shape("fA", noLiga)[0]!.xAdvance).toBe(407)
		expect(shape("iA", noLiga)[0]!.xAdvance).toBe(247)
		expect(shape("AB")[1]!.yOffset).toBe(50)
	})

	test("joins cursive glyphs at their entry and exit anchors", () => {
		const { shape } = register(
			compile(`
				feature curs {
					pos cursive f <anchor NULL> <anchor 380 100>;
					pos cursive i <anchor 0 0> <anchor NULL>;
				} curs;
			`),
		)
		const [first, second] = shape("fi", noLiga)
		expect(first!.xAdvance).toBe(380)
		expect(second!.yOffset - first!.yOffset).toBe(100)
	})

	test("attaches marks to bases, ligature components and other marks", () => {
		const { shape } = register(
			compile(`
				markClass acutecomb <anchor 100 700> @TOP;
				anchorDef 350 700 A_TOP;
				feature liga { lookupflag IgnoreMarks; sub f i by f_i; } liga;
				feature mark {
					pos base A <anchor A_TOP> mark @TOP;
					pos ligature f_i <anchor 200 700> mark @TOP
						ligComponent <anchor 450 720> mark @TOP;
				} mark;
				feature mkmk { pos mark acutecomb <anchor 100 900> mark @TOP; } mkmk;
			`),
		)
		const attached =
			(base: { x: number; xOffset: number; yOffset: number }) =>
			(mark: { x: number; xOffset: number; yOffset: number }) => [
				mark.x + mark.xOffset + 100 - base.x - base.xOffset,
				mark.yOffset + 700 - base.yOffset,
			]
		const [a, acute] = shape("Á")
		expect(attached(a!)(acute!)).toEqual([350, 700])
		const [ligature, ligatureAcute] = shape("fi\u0301")
		expect(ligature!.glyphId).toBe(f_i)
		expect(attached(ligature!)(ligatureAcute!)).toEqual([450, 720])
		const [, first, second] = shape("Á́")
		// The second acute sits on the first one's mark2 anchor (100, 900).
		expect(second!.yOffset - first!.yOffset).toBe(200)
	})

	test("positions in context, inline and through named lookups", () => {
		const { shape } = register(
			compile(`
				lookup SHIFT { pos B -5; } SHIFT;
				feature kern {
					ignore pos A A';
					pos A' 25 B;
					pos A B' lookup SHIFT;
				} kern;
			`),
		)
		expect(shape("AB").map((glyph) => glyph.xAdvance)).toEqual([725, 675])
		expect(shape("AO")[0]!.xAdvance).toBe(700)
		expect(shape("AAB").map((glyph) => glyph.xAdvance)).toEqual([700, 700, 675])
	})

	test("reports positioning it cannot compile", () => {
		const analysis = analyzeFeaProject({
			entries: ["a.fea"],
			glyphs: names.map((name, id) => ({ export: true, id, name })),
			sources: new Map([
				[
					"a.fea",
					`markClass acutecomb <anchor 100 700> @TOP;
					feature kern {
						pos A <1 2 3 4 <device 11 -1> <device NULL> <device NULL> <device NULL>>;
						pos base A <anchor 1 2> mark @MISSING;
						pos base B <anchor 1 2> mark @TOP;
						lookup L { sub A by B; } L;
						pos A' lookup L B;
					} kern;
					markClass acutecomb <anchor 100 700> @TOP;`,
				],
			]),
		})
		expect(analysis.ok).toBe(false)
		expect(
			analysis.diagnostics.map((diagnostic) => diagnostic.message),
		).toEqual([
			"Device tables and variable values are not supported in value records.",
			"Unknown mark class @MISSING.",
			"Lookup L substitutes glyphs, so a positioning rule cannot apply it.",
			"Mark class @TOP is extended after a rule used it; define all of its marks first.",
		])
	})
})
