import { cp, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { resolve } from "node:path"

import { readPdf } from "mondrian.pdf/testing"
import { parsePdf, validatePdf } from "mondrian.pdf"
import { afterEach, describe, expect, it } from "vite-plus/test"

import { compileProject } from "../src/build.ts"
import { renderSpecimens } from "../src/specimen.ts"

const temporaryRoots: string[] = []

afterEach(async () => {
	await Promise.all(
		temporaryRoots
			.splice(0)
			.map((root) => rm(root, { force: true, recursive: true })),
	)
})

async function compiledWorkbenchSans() {
	const workspace = await mkdtemp(resolve(tmpdir(), `create-font-specimen-`))
	temporaryRoots.push(workspace)
	const root = resolve(workspace, `fonts`, `workbench-sans`)
	await cp(
		resolve(import.meta.dirname, `../../../fonts/workbench-sans`),
		root,
		{
			recursive: true,
		},
	)
	const compiled = await compileProject(root)
	if (!compiled.ok) throw new Error(compiled.errors[0].message)
	return compiled
}

describe(`font specimen`, () => {
	it(`renders the same valid PDFs from the same font`, async () => {
		const compiled = await compiledWorkbenchSans()
		const options = {
			family: compiled.family,
			version: compiled.version,
			theme: { color: `#2255aa`, word: `Workbench` },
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
		const compiled = await compiledWorkbenchSans()
		expect(() =>
			renderSpecimens(compiled.font, {
				family: compiled.family,
				version: compiled.version,
				theme: { color: `orange`, word: `Workbench` },
			}),
		).toThrow(`isn't a #rrggbb color`)
	})
})
