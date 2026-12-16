import { afterAll, describe, expect, it } from "vite-plus/test"

import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative, sep } from "node:path"

import { runCreateFontCli } from "../src/create-font-cli.ts"
import { exportGlyphsProject } from "../src/export-glyphs.ts"
import { runFontCli } from "../src/font-cli.ts"

// Theia is the repository's real-world Glyphs fixture: 717 glyphs, two
// masters, 1,291 components, 350 anchors, and contextual feature code.
const theiaRoot = join(import.meta.dirname, `../../../fonts/theia`)

// Changesets bumps Theia's version on every release, so everything the
// version decides is derived here: the font revision is minor × 10 + patch
// in three decimals, and the PostScript names drop a zero major.
const version = (
	JSON.parse(await readFile(join(theiaRoot, `package.json`), `utf8`)) as {
		version: string
	}
).version
const [major = 0, minor = 0, patch = 0] = version
	.split(/[-+]/)[0]!
	.split(`.`)
	.map(Number)
const revision = String(minor * 10 + patch).padStart(3, `0`)
const postScriptFamily = `Theia${major === 0 ? `` : major}${revision}`

/**
 * The Glyphs interchange records the version as of the last import, so after
 * a release a fresh import differs from the checked-in snapshot there. The
 * version is checked through package.json and the built font instead.
 */
function withoutVersion(interchange: string | undefined) {
	const font = JSON.parse(interchange ?? `{}`) as {
		document: {
			userData: { "create-font": { version?: string } }
			versionMajor?: number
			versionMinor?: number
		}
		importedFont: { version?: string }
	}
	delete font.document.userData[`create-font`].version
	delete font.document.versionMajor
	delete font.document.versionMinor
	delete font.importedFont.version
	return font
}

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

/**
 * What a Glyphs import writes: the source format's own directories, the
 * Glyphs-only data under interchange/, and the JSON units at the root. The
 * rest of the directory is Theia's package: its README, license, tests and
 * build output.
 */
const IMPORTED_DIRECTORIES = new Set([
	`axes`,
	`cmap`,
	`features`,
	`glyphs`,
	`instances`,
	`interchange`,
	`masters`,
])

async function projectFiles(root: string): Promise<Map<string, string>> {
	const files = new Map<string, string>()
	async function walk(directory: string): Promise<void> {
		for (const entry of await readdir(directory, { withFileTypes: true })) {
			if (
				directory === root &&
				(entry.isDirectory()
					? !IMPORTED_DIRECTORIES.has(entry.name)
					: !entry.name.endsWith(`.json`))
			)
				continue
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
	return files
}

function verticalMetrics(font: Buffer) {
	const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
	const tables = new Map<string, number>()
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		tables.set(
			font.toString(`latin1`, record, record + 4),
			view.getUint32(record + 8),
		)
	}
	const head = tables.get(`head`) ?? 0
	const hhea = tables.get(`hhea`) ?? 0
	const os2 = tables.get(`OS/2`) ?? 0
	return {
		unitsPerEm: view.getUint16(head + 18),
		hhea: [0, 2, 4].map((offset) => view.getInt16(hhea + 4 + offset)),
		typo: [0, 2, 4].map((offset) => view.getInt16(os2 + 68 + offset)),
		win: [0, 2].map((offset) => view.getUint16(os2 + 74 + offset)),
		useTypoMetrics: (view.getUint16(os2 + 62) & 0x80) !== 0,
		wws: (view.getUint16(os2 + 62) & 0x100) !== 0,
	}
}

function nameStrings(font: Buffer): ReadonlyMap<number, string> {
	const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
	let name = 0
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		if (font.toString(`latin1`, record, record + 4) === `name`)
			name = view.getUint32(record + 8)
	}
	const strings = new Map<number, string>()
	const storage = name + view.getUint16(name + 4)
	for (let index = 0; index < view.getUint16(name + 2); index += 1) {
		const record = name + 6 + index * 12
		const start = storage + view.getUint16(record + 10)
		let value = ``
		for (let byte = 0; byte < view.getUint16(record + 8); byte += 2)
			value += String.fromCharCode(view.getUint16(start + byte))
		strings.set(view.getUint16(record + 6), value)
	}
	return strings
}

function namedInstances(font: Buffer) {
	const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
	const tables = new Map<string, number>()
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		tables.set(
			font.toString(`latin1`, record, record + 4),
			view.getUint32(record + 8),
		)
	}
	const name = tables.get(`name`) ?? 0
	const strings = new Map<number, string>()
	const storage = name + view.getUint16(name + 4)
	for (let index = 0; index < view.getUint16(name + 2); index += 1) {
		const record = name + 6 + index * 12
		const start = storage + view.getUint16(record + 10)
		let value = ``
		for (let byte = 0; byte < view.getUint16(record + 8); byte += 2)
			value += String.fromCharCode(view.getUint16(start + byte))
		strings.set(view.getUint16(record + 6), value)
	}
	const fvar = tables.get(`fvar`) ?? 0
	const axisCount = view.getUint16(fvar + 8)
	const instanceSize = view.getUint16(fvar + 14)
	const first = fvar + view.getUint16(fvar + 4) + axisCount * 20
	return Array.from({ length: view.getUint16(fvar + 12) }, (_, index) => {
		const record = first + index * instanceSize
		return {
			name: strings.get(view.getUint16(record)),
			wght: view.getInt32(record + 4) / 0x10000,
			postScriptName: strings.get(view.getUint16(record + 4 + axisCount * 4)),
		}
	})
}

function weightAxis(font: Buffer) {
	const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
	const tables = new Map<string, number>()
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		tables.set(
			font.toString(`latin1`, record, record + 4),
			view.getUint32(record + 8),
		)
	}
	const fvar = tables.get(`fvar`) ?? 0
	const axis = fvar + view.getUint16(fvar + 4)
	const avar = tables.get(`avar`)
	const avarMap =
		avar === undefined
			? null
			: Array.from({ length: view.getUint16(avar + 8) }, (_, index) =>
					[0, 2].map(
						(offset) => view.getInt16(avar + 10 + index * 4 + offset) / 16_384,
					),
				)
	return {
		min: view.getInt32(axis + 4) / 0x10000,
		default: view.getInt32(axis + 8) / 0x10000,
		max: view.getInt32(axis + 12) / 0x10000,
		avar: avarMap,
		weightClass: view.getUint16((tables.get(`OS/2`) ?? 0) + 4),
	}
}

function postVersion(font: Buffer) {
	const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		if (font.toString(`latin1`, record, record + 4) === `post`)
			return view.getUint32(view.getUint32(record + 8)) / 0x10000
	}
	return null
}

const temporaryRoots: string[] = []

afterAll(async () => {
	await Promise.all(
		temporaryRoots.map((root) => rm(root, { force: true, recursive: true })),
	)
})

describe(`Theia`, () => {
	it(`gives each contextual capital alternate its base letter's anchors`, async () => {
		// `calt` turns H after E into H.l, so EĤ (H + U+0302 after ccmp) needs
		// H.l to have a top anchor, or the circumflex is left unpositioned.
		const files = await projectFiles(theiaRoot)
		const glyphs = new Map<
			string,
			{
				readonly layers: readonly {
					readonly masterId: string
					readonly anchors?: readonly { readonly name: string }[]
				}[]
			}
		>()
		for (const [path, text] of files)
			if (path.startsWith(`glyphs/glyph%3A`)) {
				const glyph = JSON.parse(text)
				glyphs.set(glyph.id.slice(`glyph:`.length), glyph)
			}
		const anchorNames = (name: string) =>
			glyphs
				.get(name)
				?.layers.map((layer) =>
					(layer.anchors ?? []).map((anchor) => anchor.name).sort(),
				)
		const alternates = [...glyphs.keys()].filter((name) =>
			/^[A-Z]\.[lrw]$/.test(name),
		)
		expect(alternates).toHaveLength(30)
		for (const alternate of alternates)
			expect(anchorNames(alternate), alternate).toEqual(
				anchorNames(alternate.slice(0, 1)),
			)
	})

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
		// The import writes its own package.json for the version, which the
		// Glyphs file carries as versionMajor and versionMinor.
		const packageVersion = (text: string | undefined) =>
			(JSON.parse(text ?? `{}`) as { version?: string }).version
		expect(packageVersion(actual.get(`package.json`))).toBe(version)
		expected.delete(`package.json`)
		actual.delete(`package.json`)
		expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort())
		const interchange = `interchange/glyphs-app/font.json`
		expect(withoutVersion(actual.get(interchange))).toEqual(
			withoutVersion(expected.get(interchange)),
		)
		expected.delete(interchange)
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
		// Browsers agree on line placement when hhea and the OS/2 typographic
		// metrics match (jeremybanka/create-font#1041).
		const font = await readFile(join(workspace, `fonts/theia/dist/theia.ttf`))
		expect(verticalMetrics(font)).toEqual({
			unitsPerEm: 1728,
			hhea: [1796, -752, 0],
			typo: [1796, -752, 0],
			win: [1756, 498],
			useTypoMetrics: true,
			wws: true,
		})
		// fvar lists instances in ascending order, each with a PostScript name,
		// and post names every glyph.
		expect(namedInstances(font)).toEqual([
			{ name: `Thin`, wght: 100, postScriptName: `${postScriptFamily}-Thin` },
			{
				name: `ExtraLight`,
				wght: 200,
				postScriptName: `${postScriptFamily}-ExtraLight`,
			},
			{ name: `Light`, wght: 300, postScriptName: `${postScriptFamily}-Light` },
			{
				name: `Regular`,
				wght: 400,
				postScriptName: `${postScriptFamily}-Regular`,
			},
			{
				name: `Medium`,
				wght: 500,
				postScriptName: `${postScriptFamily}-Medium`,
			},
		])
		expect(postVersion(font)).toBe(2)
		// Legacy names link Regular/Italic/Bold/Bold Italic, so Medium moves into
		// the legacy family; the typographic names keep the style. The version in
		// package.json joins the family, and sets the unique ID and version string.
		const names = nameStrings(font)
		const notice = (await readFile(join(theiaRoot, "OFL.txt"), "utf8")).split(
			"\n",
		)[0]
		expect(names.get(0)).toBe(notice)
		expect(names.get(9)).toBe("Jeremy Banka")
		expect(names.get(10)).toContain("Mozilla Public License 2.0")
		expect(names.get(12)).toBe("https://jeremybanka.com")
		expect(names.get(13)).toContain("SIL Open Font License, Version 1.1.")
		expect(names.get(14)).toBe("https://openfontlicense.org")
		expect([1, 2, 3, 4, 5, 6, 16, 17].map((id) => names.get(id))).toEqual([
			`Theia ${version} Medium`,
			`Regular`,
			`${version};LF;${postScriptFamily}-Medium`,
			`Theia ${version} Medium`,
			`Version ${major}.${revision}; ${version}`,
			`${postScriptFamily}-Medium`,
			`Theia ${version}`,
			`Medium`,
		])
		// Masters sit at stem widths 30 and 140; users see weights 100–500, and
		// avar takes those back to the stems.
		expect(weightAxis(font)).toEqual({
			min: 100,
			default: 500,
			max: 500,
			avar: [
				[-1, -1],
				[-0.75, expect.closeTo(-70 / 110, 3)],
				[-0.5, expect.closeTo(-40 / 110, 3)],
				[-0.25, expect.closeTo(-20 / 110, 3)],
				[0, 0],
				[1, 1],
			],
			weightClass: 500,
		})
		// The package describes the font for the web: an @font-face rule over
		// the weight range, and the features GSUB and GPOS carry.
		const dist = join(workspace, `fonts/theia/dist`)
		expect(await readFile(join(dist, `font.css`), `utf8`)).toContain(
			`\tfont-family: "Theia";\n\tsrc: url("./theia.ttf") format("truetype");\n\tfont-weight: 100 500;\n`,
		)
		const description = JSON.parse(
			(await readFile(join(dist, `index.js`), `utf8`)).replace(
				/^export default /,
				``,
			),
		) as { version: string; features: string[] }
		expect(description.version).toBe(version)
		expect(description.features).toEqual(
			expect.arrayContaining([`calt`, `ccmp`, `locl`, `mark`, `mkmk`]),
		)
	}, 120_000)
})
