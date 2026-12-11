import { cp, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { resolve } from "node:path"

import { readPdf } from "mondrian.pdf/testing"
import { parsePdf, validatePdf } from "mondrian.pdf"
import { afterEach, describe, expect, it } from "vite-plus/test"

import { compileProject } from "../src/build.ts"
import { renderSpecimen } from "../src/specimen.ts"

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
	it(`renders the same valid PDF from the same font`, async () => {
		const compiled = await compiledWorkbenchSans()
		const options = { family: compiled.family, version: compiled.version }
		const first = renderSpecimen(compiled.font, options)
		const second = renderSpecimen(compiled.font, options)

		expect(first).toEqual(second)
		expect(validatePdf(parsePdf(first))).toEqual([])
		// A cover, then every glyph at each end of the weight axis.
		const axes = compiled.font.axes.length
		const pages = (await readPdf(first)).pages
		expect(pages.length).toBeGreaterThanOrEqual(1 + 2 * axes)
		expect(pages[0]).toMatchObject({ width: 612, height: 792 })
	})
})
