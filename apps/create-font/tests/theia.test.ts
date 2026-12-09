import { afterAll, describe, expect, it } from "vite-plus/test"

import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative, sep } from "node:path"

import { runCreateFontCli } from "../src/create-font-cli.ts"
import { exportGlyphsProject } from "../src/export-glyphs.ts"
import { runFontCli } from "../src/font-cli.ts"

// Theia is the repository's real-world Glyphs fixture: 717 glyphs, two
// masters, 1,291 components, 350 anchors, and contextual feature code.
const theiaRoot = join(import.meta.dirname, `../../../fonts/theia`)

function quietIo() {
	const stderr: string[] = []
	return {
		io: {
			stderr: { write: (value: string) => void stderr.push(value) },
			stdout: { write: () => undefined },
		},
		stderr,
	}
}

async function projectFiles(root: string): Promise<Map<string, string>> {
	const files = new Map<string, string>()
	async function walk(directory: string): Promise<void> {
		for (const entry of await readdir(directory, { withFileTypes: true })) {
			const absolute = join(directory, entry.name)
			if (entry.isDirectory()) await walk(absolute)
			else
				files.set(
					relative(root, absolute).split(sep).join(`/`),
					await readFile(absolute, `utf8`),
				)
		}
	}
	await walk(root)
	files.delete(`README.md`)
	return files
}

const temporaryRoots: string[] = []

afterAll(async () => {
	await Promise.all(
		temporaryRoots.map((root) => rm(root, { force: true, recursive: true })),
	)
})

describe(`Theia`, () => {
	it(`round-trips the checked-in project through Glyphs and builds`, async () => {
		const cwd = await mkdtemp(join(tmpdir(), `create-font-theia-`))
		temporaryRoots.push(cwd)

		// The checked-in project writes a Glyphs file without warnings.
		const exported = await exportGlyphsProject(
			theiaRoot,
			join(cwd, `theia.glyphs`),
		)
		expect(exported.warnings).toEqual([])
		const text = await readFile(exported.path, `utf8`)

		// Importing that file reproduces the checked-in project file for file.
		const imported = quietIo()
		expect(
			await runCreateFontCli(
				[`node`, `create-font`, `--from`, `theia.glyphs`, `--no-install`],
				imported.io,
				cwd,
			),
		).toBe(0)
		const workspace = join(cwd, `theia`)
		const importedRoot = join(workspace, `fonts/theia`)
		const expected = await projectFiles(theiaRoot)
		const actual = await projectFiles(importedRoot)
		expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort())
		for (const [path, value] of expected)
			expect(actual.get(path) === value, path).toBe(true)

		// And exports the same Glyphs file again.
		const again = await exportGlyphsProject(
			importedRoot,
			join(cwd, `again.glyphs`),
		)
		expect(again.warnings).toEqual([])
		expect((await readFile(again.path, `utf8`)) === text).toBe(true)

		const build = quietIo()
		expect(
			await runFontCli(
				[`node`, `font`, `build`, `theia`, `--root=${workspace}`],
				build.io,
			),
		).toBe(0)
		expect(
			(await stat(join(workspace, `artifacts/theia/Theia03-500.ttf`))).size,
		).toBeGreaterThan(0)
	}, 120_000)
})
