import { describe, expect, it } from "vite-plus/test"

import { fvarInstances } from "../src/fvar-instances.ts"

const names = {
	family: "Theia 0.3",
	subfamily: "500",
	uniqueId: "Theia 0.3:500:1.000",
	fullName: "Theia 0.3 500",
	version: "Version 1.000",
	postScriptName: "Theia03-500",
	typographicFamily: "Theia 0.3",
	typographicSubfamily: "500",
}
const axes = [{ tag: "wght", name: "Weight", min: 30, default: 140, max: 140 }]

describe("fvarInstances", () => {
	it("orders instances by coordinate and names them for PostScript", () => {
		expect(
			fvarInstances(names, axes, [
				{ name: "500", coordinates: { wght: 140 } },
				{ name: "Semi Light", coordinates: { wght: 70 } },
				{
					name: "100",
					coordinates: { wght: 30 },
					postScriptName: "Theia-Hair",
				},
				{ name: "—", coordinates: { wght: 100 } },
			]),
		).toEqual([
			{ name: "100", coordinates: { wght: 30 }, postScriptName: "Theia-Hair" },
			{
				name: "Semi Light",
				coordinates: { wght: 70 },
				postScriptName: "Theia03-SemiLight",
			},
			{ name: "—", coordinates: { wght: 100 } },
			{
				name: "500",
				coordinates: { wght: 140 },
				postScriptName: "Theia03-500",
			},
		])
	})

	it("gives instances that would share a PostScript name distinct ones", () => {
		const long = "X".repeat(70)
		expect(
			fvarInstances(names, axes, [
				{ name: "Semi Bold", coordinates: { wght: 60 } },
				{ name: "Semi-Bold", coordinates: { wght: 65 } },
				{
					name: "Kept",
					coordinates: { wght: 70 },
					postScriptName: "Theia03-SemiBold3",
				},
				{ name: `${long}A`, coordinates: { wght: 80 } },
				{ name: `${long}B`, coordinates: { wght: 90 } },
			]).map(({ postScriptName }) => postScriptName),
		).toEqual([
			"Theia03-SemiBold",
			"Theia03-SemiBold2",
			"Theia03-SemiBold3",
			`Theia03-${long}`.slice(0, 63),
			`${`Theia03-${long}`.slice(0, 62)}2`,
		])
	})
})
