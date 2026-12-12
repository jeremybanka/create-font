import { execFile } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { resolve } from "node:path"
import { promisify } from "node:util"

import { afterEach, describe, expect, it } from "vite-plus/test"

import { buildProject } from "../src/build.ts"
import { runCreateFontCli } from "../src/create-font-cli.ts"
import { createFileSystemSourceService } from "../src/source-service.ts"
import { discoverFontProjects } from "../src/workspace.ts"

const execFileAsync = promisify(execFile)
const temporaryRoots: string[] = []

async function copyWorkbenchSans(): Promise<string> {
	const workspaceRoot = await mkdtemp(resolve(tmpdir(), `create-font-build-`))
	temporaryRoots.push(workspaceRoot)
	const projectRoot = resolve(workspaceRoot, `fonts`, `workbench-sans`)
	await cp(
		resolve(import.meta.dirname, `../../../fonts/workbench-sans`),
		projectRoot,
		{
			recursive: true,
		},
	)
	return projectRoot
}

afterEach(async () => {
	await Promise.all(
		temporaryRoots
			.splice(0)
			.map((root) => rm(root, { force: true, recursive: true })),
	)
})

function tableTags(bytes: Uint8Array): readonly string[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	return Array.from({ length: view.getUint16(4) }, (_value, index) => {
		const offset = 12 + index * 16
		return String.fromCharCode(...bytes.slice(offset, offset + 4))
	})
}

/** Distinct feature tags in a font's GSUB FeatureList. */
function gsubFeatureTags(bytes: Uint8Array): readonly string[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		if (String.fromCharCode(...bytes.slice(record, record + 4)) !== `GSUB`)
			continue
		const table = view.getUint32(record + 8)
		const list = table + view.getUint16(table + 6)
		const tags = Array.from({ length: view.getUint16(list) }, (_, feature) =>
			String.fromCharCode(
				...bytes.slice(list + 2 + feature * 6, list + 6 + feature * 6),
			),
		)
		return [...new Set(tags)]
	}
	return []
}

function checksum(bytes: Uint8Array): number {
	let sum = 0
	for (let offset = 0; offset < bytes.length; offset += 4) {
		const value =
			((bytes[offset] ?? 0) << 24) |
			((bytes[offset + 1] ?? 0) << 16) |
			((bytes[offset + 2] ?? 0) << 8) |
			(bytes[offset + 3] ?? 0)
		sum = (sum + (value >>> 0)) >>> 0
	}
	return sum
}

describe(`buildProject`, () => {
	it(`compiles feature files into a conventional GSUB table`, async () => {
		const root = await copyWorkbenchSans()
		await mkdir(resolve(root, `features`, `nested`), { recursive: true })
		await writeFile(
			resolve(root, `features`, `nested`, `layout.fea`),
			`feature calt { sub A' O by O; } calt;\n`,
		)
		const featurePath = resolve(root, `features`, `layout.fea`)
		const featureSource = await readFile(featurePath, `utf8`)
		await writeFile(
			featurePath,
			`include(nested/layout.fea);\n${featureSource}`,
		)
		const featureIndexPath = resolve(root, `features`, `index.json`)
		const featureIndex = JSON.parse(
			await readFile(featureIndexPath, `utf8`),
		) as { path: string }[]
		featureIndex.push({ path: `features/nested/layout.fea` })
		await writeFile(
			featureIndexPath,
			`${JSON.stringify(featureIndex, null, `\t`)}\n`,
		)
		const result = await buildProject(root)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		const bytes = new Uint8Array(await readFile(result.outputs[0]!))
		expect(tableTags(bytes)).toContain(`GSUB`)
		expect(checksum(bytes)).toBe(0xb1b0_afba)
	})
	it(`generates automatic features from glyph names in native projects`, async () => {
		const root = await copyWorkbenchSans()
		const indexPath = resolve(root, `glyphs`, `index.json`)
		const index = JSON.parse(await readFile(indexPath, `utf8`)) as {
			id: string
			path: string
		}[]
		const a = index.find((entry) => entry.id === `glyph:a`)!
		const glyph = JSON.parse(
			await readFile(resolve(root, a.path), `utf8`),
		) as Record<string, unknown>
		const path = `glyphs/glyph%3Aa.ss01.json`
		await writeFile(
			resolve(root, path),
			`${JSON.stringify({ ...glyph, id: `glyph:a.ss01`, name: `a.ss01` }, null, `\t`)}\n`,
		)
		index.push({ id: `glyph:a.ss01`, path })
		await writeFile(indexPath, `${JSON.stringify(index, null, `\t`)}\n`)

		const result = await buildProject(root)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		const bytes = new Uint8Array(await readFile(result.outputs[0]!))
		// The project's own liga stays; ss01, salt and aalt are generated.
		expect(gsubFeatureTags(bytes)).toEqual([`aalt`, `liga`, `salt`, `ss01`])
	})

	it(`builds Workbench Sans deterministically through the complete pipeline`, async () => {
		const root = await copyWorkbenchSans()
		const first = await buildProject(root)
		expect(first.ok).toBe(true)
		if (!first.ok) return
		// The build writes to the font package's own dist/: the font, named
		// after the project, and the files that describe it.
		expect(first.outputs).toEqual(
			[
				`workbench-sans.ttf`,
				`font.css`,
				`font.css.d.ts`,
				`index.js`,
				`index.d.ts`,
			].map((name) => resolve(root, `dist`, name)),
		)
		const firstBytes = new Uint8Array(await readFile(first.outputs[0]!))
		const second = await buildProject(root)
		expect(second.ok).toBe(true)
		if (!second.ok) return
		const secondBytes = new Uint8Array(await readFile(second.outputs[0]!))

		expect(firstBytes).toEqual(secondBytes)
		expect(checksum(firstBytes)).toBe(0xb1b0_afba)
		// GDEF classes `f_i` as a ligature, from its name.
		expect(tableTags(firstBytes)).toEqual([
			`GDEF`,
			`GSUB`,
			`OS/2`,
			`STAT`,
			`cmap`,
			`fvar`,
			`glyf`,
			`gvar`,
			`head`,
			`hhea`,
			`hmtx`,
			`loca`,
			`maxp`,
			`name`,
			`post`,
		])
	})

	it(`dates head.modified from the last commit to the font's directory`, async () => {
		const root = await copyWorkbenchSans()
		const headDates = async (fontRoot = root) => {
			const result = await buildProject(fontRoot)
			if (!result.ok) throw new Error(`build failed`)
			const bytes = new Uint8Array(await readFile(result.outputs[0]!))
			const view = new DataView(bytes.buffer, bytes.byteOffset)
			const index = tableTags(bytes).indexOf(`head`)
			const offset = view.getUint32(12 + index * 16 + 8)
			return {
				created: view.getBigUint64(offset + 20),
				modified: view.getBigUint64(offset + 28),
				warnings: result.warnings
					.map(({ code }) => code)
					.filter((code) => code.startsWith(`build.`)),
			}
		}
		// Seconds since 1904 for a Unix time.
		const opentype = (unix: number) => BigInt(unix) + 2_082_844_800n
		const manifest = JSON.parse(
			await readFile(resolve(root, `create-font.json`), `utf8`),
		) as { createdAt: string }
		const created = opentype(Date.parse(manifest.createdAt) / 1000)
		const unknown = {
			created,
			modified: created,
			warnings: [`build.modified_date_unknown`],
		}
		// Outside git, the build warns and uses createdAt.
		expect(await headDates()).toEqual(unknown)

		const workspace = resolve(root, `..`, `..`)
		const git = (date: number, ...args: string[]) =>
			execFileAsync(
				`git`,
				[`-c`, `user.name=Test`, `-c`, `user.email=test@example.com`, ...args],
				{
					cwd: workspace,
					env: {
						...process.env,
						GIT_AUTHOR_DATE: `@${date} +0000`,
						GIT_COMMITTER_DATE: `@${date} +0000`,
					},
				},
			)
		const committed = (unix: number) => ({
			created,
			modified: opentype(unix),
			warnings: [],
		})
		// So does a repository with no commit to the font yet.
		await git(0, `init`, `-q`)
		expect(await headDates()).toEqual(unknown)
		// 2027-01-01: the font is committed.
		await git(1_798_761_600, `add`, `fonts`)
		await git(1_798_761_600, `commit`, `-qm`, `Add the font`)
		expect(await headDates()).toEqual(committed(1_798_761_600))
		// 2027-01-02: a commit elsewhere leaves the date alone.
		await writeFile(resolve(workspace, `other.txt`), `Elsewhere.\n`)
		await git(1_798_848_000, `add`, `other.txt`)
		await git(1_798_848_000, `commit`, `-qm`, `Edit something else`)
		expect(await headDates()).toEqual(committed(1_798_761_600))
		// 2027-01-03: a commit to the font moves it.
		await writeFile(resolve(root, `README.md`), `Workbench Sans.\n`)
		await git(1_798_934_400, `add`, `fonts`)
		await git(1_798_934_400, `commit`, `-qm`, `Edit the font`)
		expect(await headDates()).toEqual(committed(1_798_934_400))

		// A shallow clone can't tell, so the build warns and uses createdAt.
		const shallow = resolve(
			await mkdtemp(resolve(tmpdir(), `create-font-shallow-`)),
			`repo`,
		)
		temporaryRoots.push(resolve(shallow, `..`))
		await git(0, `clone`, `-q`, `--depth=1`, `file://${workspace}`, shallow)
		expect(
			await headDates(resolve(shallow, root.slice(workspace.length + 1))),
		).toEqual(unknown)
	})

	it(`preserves the last successful artifact when source validation fails`, async () => {
		const root = await copyWorkbenchSans()
		const built = await buildProject(root)
		expect(built.ok).toBe(true)
		if (!built.ok) return
		const before = await readFile(built.outputs[0]!)
		const namesPath = resolve(root, `names.json`)
		const names = await readFile(namesPath, `utf8`)
		await writeFile(
			namesPath,
			names.replace(`"family": "Workbench Sans Text"`, `"family": ""`),
		)

		const failed = await buildProject(root)
		expect(failed.ok).toBe(false)
		if (failed.ok) return
		expect(failed.errors).toContainEqual(
			expect.objectContaining({
				code: `name.empty`,
				path: `$.names.family`,
				severity: `error`,
				table: `name`,
			}),
		)
		expect(await readFile(built.outputs[0]!)).toEqual(before)
	})

	it(`regenerates Glyphs automatic features as glyphs stop exporting`, async () => {
		const workspaceRoot = await mkdtemp(resolve(tmpdir(), `create-font-build-`))
		temporaryRoots.push(workspaceRoot)
		const layers = (width: number) =>
			["m01", "m02"]
				.map(
					(master) =>
						`{ layerId = ${master}; shapes = ({ closed = 1; nodes = ((0,0,l),(50,100,l),(100,0,l)); }); width = ${width}; }`,
				)
				.join(", ")
		await writeFile(
			resolve(workspaceRoot, `auto.glyphs`),
			`{
.formatVersion = 3;
axes = ({ name = Weight; tag = wght; });
familyName = Auto;
features = ({ automatic = 1; code = "sub period by period.case;\n"; tag = case; });
fontMaster = ({ axesValues = (400); id = m01; name = Regular; }, { axesValues = (700); id = m02; name = Bold; });
glyphs = (
{ glyphname = .notdef; layers = (${layers(500)}); },
{ glyphname = period; layers = (${layers(120)}); unicode = 46; },
{ glyphname = period.case; layers = (${layers(120)}); }
);
unitsPerEm = 1000;
}`,
		)
		const exitCode = await runCreateFontCli(
			[`node`, `create-font`, `--from`, `auto.glyphs`, `--no-install`],
			{ stderr: { write: () => {} }, stdout: { write: () => {} } },
			workspaceRoot,
		)
		expect(exitCode).toBe(0)
		const [project] = await discoverFontProjects(resolve(workspaceRoot, `auto`))
		const root = project!.root
		const built = await buildProject(root)
		expect(built.ok).toBe(true)
		if (!built.ok) return
		expect(
			tableTags(new Uint8Array(await readFile(built.outputs[0]!))),
		).toContain(`GSUB`)

		// Glyphs would drop the rule from its automatic feature, so the
		// project stays valid even though its feature file names the glyph.
		const source = await createFileSystemSourceService(root)
		const path = (await source.readManifest()).units.find((unit) =>
			unit.path.includes(`period.case`),
		)!.path
		const unit = await source.readUnit(path)
		// The file on disk is what Glyphs wrote, so nothing is regenerated yet.
		expect((await source.readCompiledFeatures?.())?.sources).toEqual({})
		await source.writeUnits({
			idempotencyKey: `unexport-period-case`,
			writes: [
				{
					expectedRevision: unit.revision,
					path,
					value: { ...(unit.value as object), export: false },
				},
			],
		})
		// The editor preview gets the feature file as the build compiles it.
		const compiled = await source.readCompiledFeatures?.()
		expect(compiled?.revision).toBe((await source.readManifest()).revision)
		// `case` was the only feature, and nothing generates it now.
		expect(compiled?.sources[`features/glyphs.fea`]).toBe(``)
		const rebuilt = await buildProject(root)
		expect(rebuilt.ok).toBe(true)
		if (!rebuilt.ok) return
		expect(
			tableTags(new Uint8Array(await readFile(rebuilt.outputs[0]!))),
		).not.toContain(`GSUB`)
	})

	it(`reports a missing project root without throwing`, async () => {
		const result = await buildProject(
			resolve(tmpdir(), `missing-create-font-project`),
		)

		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.errors).toEqual([
			expect.objectContaining({
				code: `workspace.not_directory`,
				severity: `error`,
			}),
		])
	})
})
