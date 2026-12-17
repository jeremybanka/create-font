import { resolve } from "node:path"

import { readPdf } from "mondrian.pdf/testing"
import { parsePdf, validatePdf } from "mondrian.pdf"
import { describe, expect, it } from "vite-plus/test"

import { instantiateGlyph } from "@create-font/target"

import { compileProject } from "../src/build.ts"
import { renderSpecimens } from "../src/specimen.ts"

async function compileManufab() {
	const root = resolve(import.meta.dirname, "../../../fonts/manufab")
	const compiled = await compileProject(root)
	if (!compiled.ok) throw new Error(compiled.errors[0].message)
	return compiled
}

describe(`font specimen`, () => {
	it("joins Manufab’s 4 cleanly at the crossbar in both masters and Regular", async () => {
		const { font } = await compileManufab()
		const four = font.cmap.find((entry) => entry.codePoint === 0x34)
		if (!four) throw new Error("Manufab has no 4.")
		for (const [wght, x, y] of [
			[10, 50, 135],
			[400, 47.17, 185.87],
			[700, 45, 225],
		] as const) {
			const instance = instantiateGlyph(font, four.glyph, { wght })
			const contour = instance.contours[0]!
			expect(contour).toHaveLength(12)
			// The diagonal and the bottom of the crossbar meet via a vertical return.
			const join = contour.at(-2)!
			const heel = contour.at(-1)!
			expect(join.x).toBeCloseTo(x, 1)
			expect(join.y).toBeCloseTo(y, 1)
			expect(heel.x).toBe(join.x)
			expect(heel.y).toBe(130)
			expect(instance.leftSideBearing).toBeCloseTo(x, 1)
		}
	})

	it(`renders the same valid PDFs from the same font`, async () => {
		const compiled = await compileManufab()
		const options = {
			family: compiled.family,
			version: compiled.version,
			theme: { color: `#2255aa`, word: `Manufab` },
		}
		const first = renderSpecimens(compiled.font, options)
		const second = renderSpecimens(compiled.font, options)

		expect(first).toEqual(second)
		expect(Object.keys(first)).toEqual([
			`sample`,
			`pangram`,
			`nato`,
			`cicero`,
			`glyphs`,
		])
		for (const pdf of Object.values(first))
			expect(validatePdf(parsePdf(pdf))).toEqual([])
		// The text specimens are one page each, as tall as their content.
		const [cicero] = (await readPdf(first.cicero)).pages
		expect(cicero).toMatchObject({ width: 720 })
		// Every glyph at each end of the weight axis.
		const axes = compiled.font.axes.length
		const glyphs = (await readPdf(first.glyphs)).pages
		expect(glyphs.length).toBeGreaterThanOrEqual(2 * axes)
		expect(glyphs[0]).toMatchObject({ width: 612, height: 792 })
	})

	it(`rejects a theme color that isn't #rrggbb`, async () => {
		const compiled = await compileManufab()
		expect(() =>
			renderSpecimens(compiled.font, {
				family: compiled.family,
				version: compiled.version,
				theme: { color: `orange`, word: `Manufab` },
			}),
		).toThrow(`isn't a #rrggbb color`)
	})
})
