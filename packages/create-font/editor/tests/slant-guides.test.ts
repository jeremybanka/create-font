import { describe, it, expect } from "vite-plus/test"
import {
	faceSlant,
	slantSlope,
	referenceCenter,
	guideLine,
	selectedAxis,
} from "../src/slant-guides.ts"
import { makeDemoFont } from "../src/demo-font.ts"

describe("slant guides", () => {
	it("projects signed OpenType degrees in the y-up editing group", () => {
		const p = { x: 30, y: 100 }
		const slope = slantSlope(-4)!
		expect(guideLine(p, slope, 100, 1100)[2]).toBeCloseTo(99.927, 3)
		expect(slantSlope(4)).toBe(-slope)
		expect(slantSlope(90)).toBeNull()
		expect(guideLine(p, slantSlope(0)!, 0, 300)).toEqual([30, 0, 30, 300])
	})
	it("reads the active slnt axis in user degrees and otherwise keeps the face angle", () => {
		const font = makeDemoFont()
		const axis = {
			...font.axes[0]!,
			tag: "slnt",
			default: 0,
			userMap: [
				{ design: 0, user: -12 },
				{ design: 100, user: 0 },
			],
		}
		const master = font.masters.find((m) => m.kind === "source")!
		expect(faceSlant(-4, font.axes, master)).toBe(-4)
		expect(
			faceSlant(-4, [axis], { ...master, location: { [axis.id]: 50 } }),
		).toBe(-6)
		expect(
			faceSlant(
				-4,
				[axis],
				font.masters.find((m) => m.kind === "default")!,
			),
		).toBe(-12)
	})
	it("compares projected centers independent of height and order", () => {
		const a = referenceCenter(
			[
				{ x: 100, y: 0 },
				{ x: 280, y: 800 },
			],
			0.1,
		)!
		const b = referenceCenter(
			[
				{ x: 100, y: 1000 },
				{ x: 420, y: 1200 },
			],
			0.1,
		)!
		expect(guideLine(a, 0.1, 0, 1200)).toEqual(guideLine(b, 0.1, 0, 1200))
		expect(referenceCenter([], 0)).toBeNull()
	})
	it("measures a letter axis through paired stroke edges without changing the face angle", () => {
		const pts = [
			{ x: 518, y: 660 },
			{ x: 342, y: -20 },
			{ x: 546, y: 868 },
			{ x: 384, y: 188 },
		]
		const axis = selectedAxis(pts)!
		expect(axis.low).toEqual({ x: 363, y: 84 })
		expect(axis.high).toEqual({ x: 532, y: 764 })
		expect(selectedAxis([axis.high, axis.low])).toEqual(axis)
		expect(axis.angle).toBeCloseTo(-13.96, 1)
		expect(
			selectedAxis([
				{ x: 0, y: 0 },
				{ x: 2, y: 0 },
			]),
		).toBeNull()
	})
})
