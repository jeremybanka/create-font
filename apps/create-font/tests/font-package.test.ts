import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

import { describe, expect, it } from "vite-plus/test"

import {
	fontPackageFiles,
	layoutFeatureTags,
	type FontPackageDescription,
} from "../src/font-package.ts"

const description: FontPackageDescription = {
	family: `Example Mono`,
	version: `1.2.3`,
	style: `italic`,
	monospaced: true,
	axes: {
		wght: { name: `Weight`, min: 100, default: 400, max: 900 },
		wdth: { name: `Width`, min: 75, default: 100, max: 125 },
	},
	instances: [{ name: `Regular`, coordinates: { wght: 400, wdth: 100 } }],
	features: [`calt`, `ss01`],
	metrics: {
		unitsPerEm: 1000,
		ascender: 800,
		descender: -200,
		lineGap: 0,
		capHeight: 700,
		xHeight: 500,
	},
}

describe(`font package files`, () => {
	it(`writes an @font-face rule that covers the font's axes`, () => {
		expect(fontPackageFiles(description, `example.ttf`, 400).css).toBe(
			[
				`@font-face {`,
				`\tfont-family: "Example Mono";`,
				`\tsrc: url("./example.ttf") format("truetype");`,
				`\tfont-weight: 100 900;`,
				`\tfont-stretch: 75% 125%;`,
				`\tfont-style: italic;`,
				`\tfont-display: swap;`,
				`}`,
				``,
			].join(`\n`),
		)
	})

	it(`uses the weight class when the font has no weight axis`, () => {
		const { wght: _, ...axes } = description.axes
		expect(
			fontPackageFiles({ ...description, axes }, `example.ttf`, 700).css,
		).toContain(`\tfont-weight: 700;\n`)
	})

	it(`describes the font as a module whose types are its literal values`, async () => {
		const files = fontPackageFiles(description, `example.ttf`, 400)
		const module = (await import(
			`data:text/javascript,${encodeURIComponent(files.js)}`
		)) as { default: unknown }
		expect(module.default).toEqual(description)
		expect(files.dts).toContain(`\t\treadonly wght: {\n`)
		expect(files.dts).toContain(`\t\t\treadonly max: 900\n`)
		expect(files.dts).toContain(
			`\treadonly features: readonly [\n\t\t"calt",\n\t\t"ss01",\n\t]\n`,
		)
		expect(files.dts.endsWith(`export default font\n`)).toBe(true)
	})
})

describe(`layout feature tags`, () => {
	it(`lists a built font's layout features`, async () => {
		const { buildProject } = await import(`../src/build.ts`)
		const { cp, mkdtemp, rm } = await import(`node:fs/promises`)
		const { tmpdir } = await import(`node:os`)
		const workspace = await mkdtemp(resolve(tmpdir(), `create-font-package-`))
		try {
			const root = resolve(workspace, `fonts`, `workbench-sans`)
			await cp(
				resolve(import.meta.dirname, `../../../fonts/workbench-sans`),
				root,
				{ recursive: true },
			)
			const built = await buildProject(root)
			expect(built.ok).toBe(true)
			if (!built.ok) return
			expect(
				layoutFeatureTags(new Uint8Array(await readFile(built.outputs[0]!))),
			).toEqual([`liga`])
		} finally {
			await rm(workspace, { force: true, recursive: true })
		}
	})
})
