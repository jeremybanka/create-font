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
})
