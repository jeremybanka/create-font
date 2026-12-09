import { describe, expect, it } from "vite-plus/test"

import {
	createKerningResolver,
	expandKerning,
	kerningAtLocation,
} from "../src/kerning.ts"
import type {
	EditorKerningPairSource,
	GlyphId,
	MasterId,
} from "../src/types.ts"

const light = "master:light" as MasterId
const bold = "master:bold" as MasterId
const A = "glyph:A" as GlyphId
const Aacute = "glyph:Aacute" as GlyphId
const V = "glyph:V" as GlyphId
const W = "glyph:W" as GlyphId
const x = "glyph:x" as GlyphId

const glyphs = [
	{ id: A, kerningGroups: { left: "A", right: "A" } },
	{ id: Aacute, kerningGroups: { left: "A", right: "A" } },
	{ id: V, kerningGroups: { left: "V", right: "V" } },
	{ id: W, kerningGroups: { left: "V", right: "V" } },
	{ id: x },
]

describe("kerning", () => {
	it("prefers glyph pairs, then glyph and group, then group and glyph", () => {
		const pairs: EditorKerningPairSource[] = [
			{ left: "@A", right: "@V", value: -80 },
			{ left: "@A", right: W, value: -70 },
			{ left: Aacute, right: "@V", value: -60 },
			{ left: Aacute, right: W, value: -50 },
		]
		const resolver = createKerningResolver(glyphs, pairs)
		const value = (left: GlyphId, right: GlyphId) =>
			resolver.match(left, right, light)?.value
		expect(value(A, V)).toBe(-80)
		expect(value(A, W)).toBe(-70)
		expect(value(Aacute, V)).toBe(-60)
		expect(value(Aacute, W)).toBe(-50)
		expect(value(A, x)).toBeUndefined()
	})

	it("falls back to a less specific pair at masters an exception lacks", () => {
		const pairs: EditorKerningPairSource[] = [
			{ left: "@A", right: "@V", values: { [light]: -40, [bold]: -100 } },
			{ left: Aacute, right: V, values: { [bold]: -20 } },
		]
		expect(expandKerning(glyphs, pairs, [light, bold])).toEqual([
			{ left: A, right: V, values: [-40, -100] },
			{ left: A, right: W, values: [-40, -100] },
			{ left: Aacute, right: V, values: [-40, -20] },
			{ left: Aacute, right: W, values: [-40, -100] },
		])
	})

	it("drops glyph pairs whose kerning is zero everywhere", () => {
		const pairs: EditorKerningPairSource[] = [
			{ left: "@A", right: "@V", value: -40 },
			{ left: A, right: V, value: 0 },
		]
		expect(
			expandKerning(glyphs, pairs, [light]).map(({ left, right }) => [
				left,
				right,
			]),
		).toEqual([
			[A, W],
			[Aacute, V],
			[Aacute, W],
		])
	})

	it("interpolates kerning between masters", () => {
		const resolver = createKerningResolver(glyphs, [
			{ left: A, right: V, values: { [light]: -40, [bold]: -100 } },
		])
		const model = {
			masterIds: [bold],
			regions: [{ peak: { wght: 1 } }],
			scalarMatrix: { size: 1, matrix: [[1]], inverse: [[1]] },
		}
		const at = (wght: number) =>
			kerningAtLocation(resolver, A, V, light, model, { wght })
		expect(at(0)).toBe(-40)
		expect(at(0.5)).toBe(-70)
		expect(at(1)).toBe(-100)
	})
})
