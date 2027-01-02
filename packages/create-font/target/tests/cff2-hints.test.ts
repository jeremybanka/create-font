import { describe, expect, it } from "vite-plus/test"
import { alignmentZones, hintPlan } from "../src/cff2-hints.ts"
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
	slant = 0,
	count = 2,
	widen = 30,
) {
	const source = makeGeometricOFont()
	const bar = (x: number) => [
		{ x, y: 0, onCurve: true },
		{ x: x + 80, y: 0, onCurve: true },
		{ x: x + 80 + slant, y: 800, onCurve: true },
		{ x: x + slant, y: 800, onCurve: true },
	]
	const contours = Array.from({ length: count }, (_, i) => bar(100 + i * 200))
	const parsed = ingestVariableFont({
		...source,
		style: { ...source.style, italic, italicAngle: italic ? -4 : 0 },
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
						points: contours.flat().map((_, i) => ({
							x:
								i === 0 || i === 3
									? 10
									: i < 4
										? 10 + widen
										: i < 8
											? shift
											: 0,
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
	const plan = () =>
		hintPlan(glyph, glyph.variations, false, alignmentZones(font))
	return {
		font,
		get plan() {
			return plan()
		},
		hints: (axis: "x" | "y") =>
			axis === "x" ? plan().vertical : plan().horizontal,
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

	it("takes the range of a stem width from masters that never peak together", () => {
		// 340 units at the default, 200 in the middle and 32 at the far end
		const stem = (middle: number, far: number) => [
			{
				horizontal: false,
				width: 340,
				variations: [
					{
						region: {
							start: { wght: 0 },
							peak: { wght: 0.5 },
							end: { wght: 1 },
						},
						width: middle,
					},
					{
						region: {
							start: { wght: 0.5 },
							peak: { wght: 1 },
							end: { wght: 1 },
						},
						width: far,
					},
				],
			},
		]
		const zones = (middle: number, far: number) =>
			alignmentZones(bars(0, undefined, stem(middle, far)).font)
		expect(zones(-140, -308).vertical.standard).toEqual([[340, -140, -308]])
		expect(() => zones(-360, -308)).toThrow(/stem width outside/)
		expect(() => zones(-140, -341)).toThrow(/stem width outside/)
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
	it("switches conflicting stems even when the two masters are disjoint", () => {
		// At peak the second bar is entirely to the left. In between,
		// its left edge passes through the first stem.
		const { plan } = bars(-290)
		expect(plan.vertical).toEqual([
			[100, 10],
			[80, 30],
			[120, -330],
			[80, 0],
		])
		// Both alignment edges stay active. Each bar gets just its own vstem.
		expect(plan.masks).toEqual([Uint8Array.of(0xe0), Uint8Array.of(0xd0)])
	})
	it("encodes masks MSB-first across bytes and skips repeated sets", () => {
		const { plan } = bars(-290, undefined, undefined, false, 0, 9)
		// Two ghosts, one of the first pair, and all seven later stems.
		expect(plan.masks.slice(0, 2)).toEqual([
			Uint8Array.of(0xef, 0xe0),
			Uint8Array.of(0xdf, 0xe0),
		])
		expect(plan.masks.slice(3).every((m) => m === undefined)).toBe(true)
	})
	it("ignores contour-local strokes wider than the authored dominant range", () => {
		const widths = [{ horizontal: false, width: 40, variations: [] }]
		expect(bars(-290, undefined, widths).plan.masks).toEqual([])
	})
	it("groups three matching verticals only while both gaps and widths stay similar", () => {
		const triplet = (shift: number, widen = 0) =>
			bars(shift, undefined, undefined, false, 0, 3, widen).plan.counter
		expect(triplet(5)).toEqual(Uint8Array.of(0x38))
		expect(triplet(50)).toBeUndefined()
		expect(triplet(5, 30)).toBeUndefined()
		expect(bars(0).plan.counter).toBeUndefined()
	})
	it("tracks italic stem midpoints and rejects unrelated diagonals", () => {
		const tilted = bars(0, undefined, undefined, true, 56)
		expect(tilted.plan.vertical).toEqual([
			[128, 10],
			[80, 30],
			[120, -40],
			[80, 0],
		])
		expect(bars(0, undefined, undefined, false, 56).plan.vertical).toEqual([])
		expect(bars(0, undefined, undefined, true, 300).plan.vertical).toEqual([])
	})
	it("rejects unavailable TrueType instructions", () => {
		const parsed = ingestVariableFont(makeGeometricOFont())
		if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors))
		expect(() =>
			serializeVariableFont(parsed.value, { hinting: "auto" }),
		).toThrow(/requires CFF2/)
	})
})
