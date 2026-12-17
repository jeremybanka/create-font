import { describe, expect, it } from "vite-plus/test"
import {
	CREATE_CUBIC_FONT_FORMAT,
	getCubicBounds,
	getFontBounds,
	getTableTags,
	ingestVariableFont,
	instantiateGlyph,
	serializeVariableFont,
	type GlyphId,
	type PointSource,
	type VariableFontSource,
} from "../src/index.ts"
import { makeGeometricOFont } from "./fixtures/geometric-o.ts"

const curve = [
	{ x: 100, y: 500, onCurve: true },
	{ x: 0, y: 500, onCurve: false },
	{ x: 0, y: 0, onCurve: false },
	{ x: 100, y: 0, onCurve: true },
]
function fixture(contour: readonly PointSource[] = curve): VariableFontSource {
	const base = makeGeometricOFont()
	return {
		...base,
		format: CREATE_CUBIC_FONT_FORMAT,
		glyphs: base.glyphs.map((glyph) => ({
			...glyph,
			leftSideBearing: 25,
			contours: [contour],
			variations: [],
		})),
	}
}

describe("cubic profile", () => {
	it("uses ink extrema for side bearings even when the controls extend further", () => {
		const parsed = ingestVariableFont(fixture())
		if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors))
		expect(getFontBounds(parsed.value)).toEqual({
			xMin: 25,
			yMin: 0,
			xMax: 100,
			yMax: 500,
		})
		expect(
			instantiateGlyph(parsed.value, 1 as GlyphId, {}).leftSideBearing,
		).toBe(25)
		expect(getTableTags(parsed.value)).toContain("CFF2")
		expect(serializeVariableFont(parsed.value)).toEqual(
			serializeVariableFont(parsed.value),
		)
		const closed = [...curve.slice(3), ...curve.slice(0, 3)]
		expect(getCubicBounds([closed])).toEqual(getCubicBounds([curve]))
	})
	it("rejects stray controls and contours beginning off curve", () => {
		for (const contour of [
			curve.slice(1),
			curve.slice(0, 2),
			[...curve.slice(0, 3), ...curve.slice(1)],
		]) {
			const parsed = ingestVariableFont(fixture(contour))
			expect(parsed.ok).toBe(false)
			if (!parsed.ok)
				expect(parsed.errors).toContainEqual(
					expect.objectContaining({ code: "glyph.cubic", table: "CFF2" }),
				)
		}
	})
	it("fails before returning a truncated CharString", () => {
		const contour = Array.from({ length: 22000 }, (_, i) => ({
			x: 25 + (i % 2),
			y: i % 2,
			onCurve: true,
		}))
		const parsed = ingestVariableFont(fixture(contour))
		if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors))
		expect(() => serializeVariableFont(parsed.value)).toThrow(
			/CharString exceeds/,
		)
	})
})
