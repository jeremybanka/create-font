import { describe, expect, it } from "vite-plus/test"

import {
	applyGsub,
	type GsubLookup,
	type OpenTypeLayout,
	type ShapingGlyph,
} from "../src/index.ts"

const run = (...glyphs: number[]): ShapingGlyph[] =>
	glyphs.map((glyph, index) => ({
		glyph,
		textStart: index,
		textEnd: index + 1,
	}))
const glyphsOf = (shaped: readonly ShapingGlyph[]) =>
	shaped.map(({ glyph }) => glyph)

function layoutOf(
	lookups: readonly GsubLookup[],
	features: readonly { tag: string; lookups: number[] }[] = [
		{ tag: "calt", lookups: lookups.map((_, index) => index) },
	],
	extra: Partial<OpenTypeLayout> = {},
): OpenTypeLayout {
	return {
		gsub: {
			lookups,
			features,
			languageSystems: [
				{
					script: "DFLT",
					language: "dflt",
					features: features.map((_, index) => index),
				},
			],
		},
		...extra,
	}
}

// Glyphs: 1 hyphen, 2 greater, 3 hyphen.inhy, 4 greater.uthy, 5 hyphen.mdhy.
const arrows = layoutOf(
	[
		{
			type: "chain",
			flags: 0,
			rules: [
				// Middle hyphen: sub [hyphen greater] hyphen' [hyphen greater]
				{
					backtrack: [[1, 2, 3, 5]],
					input: [[1]],
					lookahead: [[1, 2]],
					lookups: [{ sequenceIndex: 0, lookupIndex: 3 }],
				},
				// Initial hyphen: sub hyphen' [hyphen greater]
				{
					backtrack: [],
					input: [[1]],
					lookahead: [[1, 2]],
					lookups: [{ sequenceIndex: 0, lookupIndex: 1 }],
				},
				// Out arrowhead: sub [hyphen.inhy hyphen.mdhy] greater'
				{
					backtrack: [[3, 5]],
					input: [[2]],
					lookahead: [],
					lookups: [{ sequenceIndex: 0, lookupIndex: 2 }],
				},
			],
		},
		{ type: "single", flags: 0, mapping: [[1, 3]] },
		{ type: "single", flags: 0, mapping: [[2, 4]] },
		{ type: "single", flags: 0, mapping: [[1, 5]] },
	],
	[{ tag: "calt", lookups: [0] }],
)

describe("applyGsub", () => {
	it("walks a contextual lookup once, so earlier results feed later contexts", () => {
		expect(glyphsOf(applyGsub(arrows, run(1, 2)))).toEqual([3, 4])
		expect(glyphsOf(applyGsub(arrows, run(1, 1, 2)))).toEqual([3, 5, 4])
		expect(glyphsOf(applyGsub(arrows, run(2, 1)))).toEqual([2, 1])
	})

	it("applies only enabled features", () => {
		expect(
			glyphsOf(applyGsub(arrows, run(1, 2), { features: new Set(["liga"]) })),
		).toEqual([1, 2])
	})

	it("forms ligatures across their components' text", () => {
		const layout = layoutOf(
			[
				{
					type: "ligature",
					flags: 0,
					ligatures: [
						{ components: [1, 2, 3], glyph: 8 },
						{ components: [1, 2], glyph: 9 },
					],
				},
			],
			[{ tag: "liga", lookups: [0] }],
		)
		expect(applyGsub(layout, run(1, 2, 3, 1, 2, 4))).toEqual([
			{ glyph: 8, textStart: 0, textEnd: 3 },
			{ glyph: 9, textStart: 3, textEnd: 5 },
			{ glyph: 4, textStart: 5, textEnd: 6 },
		])
	})

	it("expands multiple substitutions within the source glyph's text", () => {
		const layout = layoutOf(
			[{ type: "multiple", flags: 0, mapping: [[1, [5, 6]]] }],
			[{ tag: "ccmp", lookups: [0] }],
		)
		expect(applyGsub(layout, run(2, 1))).toEqual([
			{ glyph: 2, textStart: 0, textEnd: 1 },
			{ glyph: 5, textStart: 1, textEnd: 2 },
			{ glyph: 6, textStart: 1, textEnd: 2 },
		])
	})

	it("skips marks for lookups that ignore them", () => {
		const layout = layoutOf(
			[
				{
					type: "ligature",
					flags: 0x8,
					ligatures: [{ components: [1, 2], glyph: 9 }],
				},
			],
			[{ tag: "liga", lookups: [0] }],
			{ glyphClasses: [{ glyph: 7, glyphClass: 3 }] },
		)
		expect(glyphsOf(applyGsub(layout, run(1, 7, 2)))).toEqual([9, 7])
	})

	it("uses the language system's own features, falling back to the script default", () => {
		const layout: OpenTypeLayout = {
			gsub: {
				lookups: [
					{ type: "single", flags: 0, mapping: [[1, 2]] },
					{ type: "single", flags: 0, mapping: [[1, 3]] },
				],
				features: [
					{ tag: "locl", lookups: [0] },
					{ tag: "locl", lookups: [1] },
				],
				languageSystems: [
					{ script: "latn", language: "dflt", features: [0] },
					{ script: "latn", language: "NLD", features: [1] },
				],
			},
		}
		const shape = (language?: string) =>
			glyphsOf(
				applyGsub(layout, run(1), {
					script: "latn",
					...(language === undefined ? {} : { language }),
				}),
			)
		expect(shape("NLD")).toEqual([3])
		expect(shape("ESP")).toEqual([2])
		expect(shape()).toEqual([2])
	})

	it("selects the script before the language, as HarfBuzz does", () => {
		// latn has only NLD, so Latin text in the default language gets nothing;
		// DFLT is a fallback for scripts the table lacks, not for languages.
		const layout: OpenTypeLayout = {
			gsub: {
				lookups: [{ type: "single", flags: 0, mapping: [[1, 2]] }],
				features: [{ tag: "locl", lookups: [0] }],
				languageSystems: [
					{ script: "DFLT", language: "dflt", features: [0] },
					{ script: "latn", language: "NLD", features: [] },
				],
			},
		}
		expect(glyphsOf(applyGsub(layout, run(1), { script: "latn" }))).toEqual([1])
		expect(glyphsOf(applyGsub(layout, run(1), { script: "cyrl" }))).toEqual([2])
		expect(
			glyphsOf(applyGsub(layout, run(1), { script: ["dev2", "DFLT"] })),
		).toEqual([2])
	})

	it("applies rvrn in its own stage before the other features", () => {
		const layout = layoutOf(
			[
				{ type: "single", flags: 0, mapping: [[2, 3]] },
				{ type: "single", flags: 0, mapping: [[1, 2]] },
			],
			[
				{ tag: "liga", lookups: [0] },
				{ tag: "rvrn", lookups: [1] },
			],
		)
		expect(glyphsOf(applyGsub(layout, run(1)))).toEqual([3])
	})

	it("addresses later sequence indices in the input as earlier lookups left it", () => {
		// Glyphs 1 A, 2 B, 3 C, 4 D, 5 E: sub A' lookup 1 B' lookup 3 … where
		// lookup 1 expands A to C D, so index 1 then means D.
		const layout = layoutOf(
			[
				{
					type: "chain",
					flags: 0,
					rules: [
						{
							backtrack: [],
							input: [[1], [2]],
							lookahead: [],
							lookups: [
								{ sequenceIndex: 0, lookupIndex: 1 },
								{ sequenceIndex: 1, lookupIndex: 2 },
								{ sequenceIndex: 1, lookupIndex: 3 },
							],
						},
					],
				},
				{ type: "multiple", flags: 0, mapping: [[1, [3, 4]]] },
				{ type: "single", flags: 0, mapping: [[4, 5]] },
				{ type: "single", flags: 0, mapping: [[2, 3]] },
			],
			[{ tag: "calt", lookups: [0] }],
		)
		expect(glyphsOf(applyGsub(layout, run(1, 2)))).toEqual([3, 5, 2])
	})

	it("resumes where a contextual lookup removed its input", () => {
		// sub A' A by NULL
		const layout = layoutOf(
			[
				{
					type: "chain",
					flags: 0,
					rules: [
						{
							backtrack: [],
							input: [[1]],
							lookahead: [[1]],
							lookups: [{ sequenceIndex: 0, lookupIndex: 1 }],
						},
					],
				},
				{ type: "multiple", flags: 0, mapping: [[1, []]] },
			],
			[{ tag: "calt", lookups: [0] }],
		)
		expect(glyphsOf(applyGsub(layout, run(1, 1, 1)))).toEqual([1])
	})

	it("takes glyph classes from the run when GDEF has none", () => {
		const layout = layoutOf(
			[
				{
					type: "ligature",
					flags: 0x8,
					ligatures: [{ components: [1, 2], glyph: 9 }],
				},
			],
			[{ tag: "liga", lookups: [0] }],
		)
		const marked = run(1, 7, 2).map((glyph) => ({
			...glyph,
			glyphClass: glyph.glyph === 7 ? 3 : 1,
		}))
		expect(applyGsub(layout, marked)).toEqual([
			{ glyph: 9, textStart: 0, textEnd: 3, glyphClass: 2 },
			{ glyph: 7, textStart: 1, textEnd: 2, glyphClass: 3 },
		])
	})
})
