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
})
