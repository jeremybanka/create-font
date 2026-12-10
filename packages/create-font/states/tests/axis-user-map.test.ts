import { describe, expect, it } from "vite-plus/test"

import {
	axisUserMapIssues,
	designToUser,
	userAxisSource,
	userInstanceSource,
} from "../src/axis-user-map.ts"

// Theia's weight axis: stem widths 30–140 shown as weights 100–500.
const userMap = [
	{ design: 30, user: 100 },
	{ design: 70, user: 200 },
	{ design: 100, user: 300 },
	{ design: 120, user: 400 },
	{ design: 140, user: 500 },
]
const axis = {
	tag: "wght",
	name: "Weight",
	min: 30,
	default: 140,
	max: 140,
	userMap,
}

describe("axis user maps", () => {
	it("maps design coordinates to user values piecewise", () => {
		expect(designToUser(userMap, 30)).toBe(100)
		expect(designToUser(userMap, 85)).toBe(250)
		expect(designToUser(userMap, 130)).toBe(450)
		expect(designToUser(userMap, 150)).toBe(550)
		expect(designToUser(undefined, 85)).toBe(85)
	})

	it("derives the fvar range and the avar map", () => {
		const user = userAxisSource(axis)
		expect(user).toMatchObject({ min: 100, default: 500, max: 500 })
		expect(user).not.toHaveProperty("userMap")
		expect(user.map).toEqual([
			{ from: -1, to: -1 },
			{ from: -0.75, to: expect.closeTo(-70 / 110, 3) },
			{ from: -0.5, to: expect.closeTo(-40 / 110, 3) },
			{ from: -0.25, to: expect.closeTo(-20 / 110, 3) },
			{ from: 0, to: 0 },
			{ from: 1, to: 1 },
		])
		for (const entry of user.map ?? [])
			expect(Number.isInteger(entry.to * 16_384)).toBe(true)
	})

	it("omits avar for a linear mapping", () => {
		const linear = userAxisSource({
			...axis,
			userMap: [
				{ design: 30, user: 100 },
				{ design: 140, user: 500 },
			],
		})
		expect(linear).toMatchObject({ min: 100, default: 500, max: 500 })
		expect(linear).not.toHaveProperty("map")
	})

	it("gives instances user coordinates", () => {
		expect(
			userInstanceSource([axis], { name: "300", coordinates: { wght: 100 } }),
		).toEqual({ name: "300", coordinates: { wght: 300 } })
	})

	it("reports maps that don't increase or that conflict with avar", () => {
		expect(axisUserMapIssues(userMap, false)).toEqual([])
		expect(
			axisUserMapIssues(
				[
					{ design: 30, user: 100 },
					{ design: 70, user: 100 },
				],
				true,
			).map((issue) => issue.index),
		).toEqual([null, 1])
	})
})
