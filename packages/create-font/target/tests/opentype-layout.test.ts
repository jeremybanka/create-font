import { describe, expect, test } from "vite-plus/test"
import { withVariableFontLayout } from "../src/opentype-layout.ts"
import {
	addLayoutFeature,
	remapLayoutGlyphs,
	type OpenTypeLayout,
} from "../src/layout.ts"
import { serializeVariableFont } from "../src/serialization.ts"
import { ingestVariableFont } from "../src/validation.ts"
import { makeGeometricOFont } from "./fixtures/geometric-o.ts"

const ligatureLayout = (from: number[], to: number): OpenTypeLayout => ({
	gsub: {
		lookups: [
			{
				type: "ligature",
				flags: 0,
				ligatures: [{ components: from, glyph: to }],
			},
		],
		features: [{ tag: "liga", lookups: [0] }],
		languageSystems: [{ script: "DFLT", language: "dflt", features: [0] }],
	},
})

function tableTags(bytes: Uint8Array): string[] {
	const count = new DataView(bytes.buffer).getUint16(4, false)
	return Array.from({ length: count }, (_, index) =>
		new TextDecoder().decode(bytes.slice(12 + index * 16, 16 + index * 16)),
	)
}

describe("withVariableFontLayout", () => {
	test("writes the layout's GSUB and keeps the font's kerning", () => {
		const ingested = ingestVariableFont({
			...makeGeometricOFont(),
			kerning: [{ left: 1, right: 1, value: -20 }],
		})
		if (!ingested.ok) throw new Error("fixture failed ingestion")
		const bytes = serializeVariableFont(
			withVariableFontLayout(ingested.value, ligatureLayout([1, 1], 1)),
		)
		expect(tableTags(bytes)).toEqual(expect.arrayContaining(["GSUB", "GPOS"]))
	})
})

describe("remapLayoutGlyphs", () => {
	test("renumbers glyphs and drops what refers to a missing glyph", () => {
		// Source glyphs 0..4 compile to 0..3 without glyph 2.
		const glyphOf = (glyph: number) =>
			glyph === 2 ? undefined : glyph > 2 ? glyph - 1 : glyph
		const layout: OpenTypeLayout = {
			gsub: {
				lookups: [
					{
						type: "single",
						flags: 0,
						mapping: [
							[1, 3],
							[2, 4],
						],
					},
					{
						type: "ligature",
						flags: 0,
						ligatures: [
							{ components: [3, 4], glyph: 1 },
							{ components: [2, 4], glyph: 1 },
						],
					},
					{
						type: "chain",
						flags: 0,
						rules: [
							{
								backtrack: [[2, 3]],
								input: [[1]],
								lookahead: [],
								lookups: [{ sequenceIndex: 0, lookupIndex: 0 }],
							},
							{
								backtrack: [[2]],
								input: [[1]],
								lookahead: [],
								lookups: [{ sequenceIndex: 0, lookupIndex: 0 }],
							},
						],
					},
				],
				features: [{ tag: "calt", lookups: [0, 1, 2] }],
				languageSystems: [{ script: "DFLT", language: "dflt", features: [0] }],
			},
			glyphClasses: [
				{ glyph: 2, glyphClass: 3 },
				{ glyph: 4, glyphClass: 3 },
			],
		}
		const remapped = remapLayoutGlyphs(layout, glyphOf)
		expect(remapped.gsub?.lookups).toEqual([
			{ type: "single", flags: 0, mapping: [[1, 2]] },
			{
				type: "ligature",
				flags: 0,
				ligatures: [{ components: [2, 3], glyph: 1 }],
			},
			{
				type: "chain",
				flags: 0,
				rules: [
					{
						backtrack: [[2]],
						input: [[1]],
						lookahead: [],
						lookups: [{ sequenceIndex: 0, lookupIndex: 0 }],
					},
				],
			},
		])
		expect(remapped.glyphClasses).toEqual([{ glyph: 3, glyphClass: 3 }])
	})
})

describe("addLayoutFeature", () => {
	test("merges lookups into a language system's existing feature with the same tag", () => {
		const authored = {
			lookups: ["authored kern", "authored mark"],
			features: [
				{ tag: "kern", lookups: [0] },
				{ tag: "mark", lookups: [1] },
			],
			languageSystems: [
				{ script: "DFLT", language: "dflt", features: [0, 1] },
				{ script: "latn", language: "dflt", features: [0] },
			],
		}
		const table = addLayoutFeature(
			authored,
			"kern",
			["native kern"],
			[
				{ script: "DFLT", language: "dflt" },
				{ script: "grek", language: "dflt" },
			],
		)
		expect(table.lookups).toEqual([
			"authored kern",
			"authored mark",
			"native kern",
		])
		const kernLookups = (script: string) =>
			table.languageSystems
				.find((system) => system.script === script)!
				.features.map((index) => table.features[index]!)
				.filter((feature) => feature.tag === "kern")
				.map((feature) => feature.lookups)
		// One kern feature per language system, holding both where both apply.
		expect(kernLookups("DFLT")).toEqual([[0, 2]])
		expect(kernLookups("grek")).toEqual([[2]])
		// A language system the new lookups don't target keeps its own.
		expect(kernLookups("latn")).toEqual([[0]])

		// When only target systems use the feature, it is extended in place.
		const inPlace = addLayoutFeature(
			{ ...authored, languageSystems: [authored.languageSystems[0]!] },
			"kern",
			["native kern"],
		)
		expect(inPlace.features).toEqual([
			{ tag: "kern", lookups: [0, 2] },
			{ tag: "mark", lookups: [1] },
		])
		expect(inPlace.languageSystems[0]!.features).toEqual([0, 1])
	})
})
