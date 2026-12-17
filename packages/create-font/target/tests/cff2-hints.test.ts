import { describe, expect, it } from "vite-plus/test"
import { alignmentZones, stemHints } from "../src/cff2-hints.ts"
import {
	CREATE_CUBIC_FONT_FORMAT,
	type VariableFontSource,
	ingestVariableFont,
	serializeVariableFont,
} from "../src/index.ts"
import { makeGeometricOFont } from "./fixtures/geometric-o.ts"

// The second stem moves through the first as weight increases.
function bars(
	shift: number,
	zones?: VariableFontSource["alignmentZones"],
	stemWidths?: VariableFontSource["stemWidths"],
	italic = false,
) {
	const source = makeGeometricOFont()
	const bar = (x: number) => [
		{ x, y: 0, onCurve: true },
		{ x: x + 80, y: 0, onCurve: true },
		{ x: x + 80, y: 800, onCurve: true },
		{ x, y: 800, onCurve: true },
	]
	const contours = [bar(100), bar(300)]
	const parsed = ingestVariableFont({
		...source,
		style: { ...source.style, italic },
		...(stemWidths ? { stemWidths } : {}),
		...(zones ? { alignmentZones: zones } : {}),
		format: CREATE_CUBIC_FONT_FORMAT,
		glyphs: source.glyphs.map((glyph) => ({
			...glyph,
			contours,
			overlap: true,
			variations: [
				{
					region: { peak: { wght: 1 } },
					deltas: {
						points: contours.flat().map(({ x }) => ({
							x: x === 100 ? 10 : x === 180 ? 40 : shift,
							y: 0,
						})),
						phantom: { left: 0, right: 0, top: 0, bottom: 0 },
					},
				},
			],
		})),
	})
	if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors))
	const font = parsed.value
	const glyph = font.glyphs[1]!
	return {
		font,
		hints: (axis: "x" | "y") =>
			stemHints(glyph, glyph.variations, false, axis, alignmentZones(font)),
	}
}

describe("automatic cubic hinting", () => {
	it("keeps the authored dominant width, sorts snap widths and omits italic vertical snaps", () => {
		const { font } = bars(0)
		const widths = [120, 95, 120].map((width) => ({
			horizontal: false,
			width,
			variations: [],
		}))
		const input = bars(0, undefined, widths).font
		expect(alignmentZones(input).vertical).toEqual({
			standard: [[120]],
			snap: [[95], [120]],
		})
		expect(
			alignmentZones(bars(0, undefined, widths, true).font).vertical,
		).toEqual({ standard: [[120]], snap: [] })
		expect(serializeVariableFont(input)).toEqual(serializeVariableFont(font))
	})

	it("deduplicates coincident design lines and keeps bottom zones separate", () => {
		const zone = (position: number, overshoot: number) => ({
			position,
			overshoot,
			variations: [],
		})
		const { font } = bars(-40, [
			zone(0, -30),
			zone(-200, -30),
			zone(800, 30),
			zone(800, 30),
		])
		expect(alignmentZones(font)).toMatchObject({
			blues: [[-30], [0], [800], [830]],
			otherBlues: [[-230], [-200]],
			maxDepth: 30,
		})
		expect(serializeVariableFont(font, { hinting: "auto" })).not.toEqual(
			serializeVariableFont(font),
		)
	})

	it("fails only hinted output when design zones collide after blending", () => {
		const { font } = bars(0, [
			{ position: 0, overshoot: -20, variations: [] },
			{
				position: 500,
				overshoot: 30,
				variations: [
					{ region: { peak: { wght: 1 } }, position: 269, overshoot: 0 },
				],
			},
			{ position: 800, overshoot: 30, variations: [] },
		])
		expect(() => serializeVariableFont(font)).not.toThrow()
		expect(() => serializeVariableFont(font, { hinting: "auto" })).toThrow(
			/three units apart/,
		)
	})

	it("blends both positions and widths relative to the preceding edge", () => {
		const { font, hints } = bars(-40)
		expect(hints("x")).toEqual([
			[100, 10],
			[80, 30],
			[120, -80],
			[80, 0],
		])
		expect(hints("y")).toEqual([
			[21, 0],
			[-21, 0],
			[800, 0],
			[-20, 0],
		])
		expect(alignmentZones(font).blues.flat()).toEqual([
			-14, 0, 500, 514, 800, 814,
		])
		const plain = serializeVariableFont(font)
		expect(serializeVariableFont(font, { hinting: "none" })).toEqual(plain)
		const hinted = serializeVariableFont(font, { hinting: "auto" })
		expect(hinted).not.toEqual(plain)
		expect(serializeVariableFont(font, { hinting: "auto" })).toEqual(hinted)
	})
	it("drops a conflicting hint even when the two masters are disjoint", () => {
		// At peak the second bar is entirely to the left. In between,
		// its left edge passes through the first stem.
		expect(bars(-290).hints("x")).toEqual([
			[100, 10],
			[80, 30],
		])
	})
	it("rejects unavailable TrueType instructions", () => {
		const parsed = ingestVariableFont(makeGeometricOFont())
		if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors))
		expect(() =>
			serializeVariableFont(parsed.value, { hinting: "auto" }),
		).toThrow(/requires CFF2/)
	})
})
