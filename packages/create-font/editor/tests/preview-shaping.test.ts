import type { GlyphId } from "@create-font/states"
import type { OpenTypeLayout } from "@create-font/target"
import { describe, expect, it } from "vite-plus/test"

import {
	prepareFeatureLayout,
	shapePreviewLine,
	type PreviewCluster,
} from "../src/preview-shaping.ts"

const glyphIds = [
	"glyph:a",
	"glyph:b",
	"glyph:alpha",
	"glyph:ab",
	"glyph:alpha.alt",
]
const layout: OpenTypeLayout = {
	gsub: {
		lookups: [
			{
				type: "ligature",
				flags: 0,
				ligatures: [{ components: [0, 1], glyph: 3 }],
			},
			{ type: "single", flags: 0, mapping: [[2, 4]] },
		],
		features: [
			{ tag: "liga", lookups: [0] },
			{ tag: "calt", lookups: [1] },
		],
		languageSystems: [
			{ script: "latn", language: "dflt", features: [0] },
			{ script: "grek", language: "dflt", features: [1] },
		],
	},
}
const prepared = prepareFeatureLayout({ glyphIds, layout })
const clusters = (text: string, ids: readonly string[]): PreviewCluster[] =>
	[...text].map((_, index) => ({
		glyphId: ids[index] as GlyphId,
		textStart: index,
		textEnd: index + 1,
	}))

describe("shapePreviewLine", () => {
	it("shapes each script's run with that script's features", () => {
		const shaped = shapePreviewLine(
			"ab-α",
			clusters("ab-α", ["glyph:a", "glyph:b", "glyph:hyphen", "glyph:alpha"]),
			prepared,
		)
		expect(shaped).toEqual([
			{ glyphId: "glyph:ab", textStart: 0, textEnd: 2 },
			{ glyphId: "glyph:hyphen", textStart: 2, textEnd: 3 },
			{ glyphId: "glyph:alpha.alt", textStart: 3, textEnd: 4 },
		])
	})

	it("passes through glyphs the layout does not know", () => {
		const line = clusters("ax", ["glyph:a", "glyph:new"])
		expect(shapePreviewLine("ax", line, prepared)).toEqual(line)
	})

	it("leaves text alone without a layout", () => {
		const line = clusters("ab", ["glyph:a", "glyph:b"])
		expect(shapePreviewLine("ab", line, null)).toBe(line)
	})

	it("shapes Hiragana with the kana script", () => {
		const kana = prepareFeatureLayout({
			glyphIds: ["glyph:ka", "glyph:ka.alt"],
			layout: {
				gsub: {
					lookups: [{ type: "single", flags: 0, mapping: [[0, 1]] }],
					features: [{ tag: "calt", lookups: [0] }],
					languageSystems: [
						{ script: "DFLT", language: "dflt", features: [] },
						{ script: "kana", language: "dflt", features: [0] },
					],
				},
			},
		})
		expect(shapePreviewLine("か", clusters("か", ["glyph:ka"]), kana)).toEqual([
			{ glyphId: "glyph:ka.alt", textStart: 0, textEnd: 1 },
		])
	})

	it("treats combining marks as marks when the font has no glyph classes", () => {
		const marks = prepareFeatureLayout({
			glyphIds: ["glyph:a", "glyph:b", "glyph:ab", "glyph:slashlongcomb"],
			layout: {
				gsub: {
					lookups: [
						{
							type: "ligature",
							flags: 0x8,
							ligatures: [{ components: [0, 1], glyph: 2 }],
						},
					],
					features: [{ tag: "liga", lookups: [0] }],
					languageSystems: [
						{ script: "latn", language: "dflt", features: [0] },
					],
				},
			},
		})
		const text = "a\u0338b"
		expect(
			shapePreviewLine(
				text,
				clusters(text, ["glyph:a", "glyph:slashlongcomb", "glyph:b"]),
				marks,
			).map(({ glyphId }) => glyphId),
		).toEqual(["glyph:ab", "glyph:slashlongcomb"])
	})
})
