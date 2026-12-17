import { randomUUID } from "node:crypto"
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"

import { simpleGit } from "simple-git"

import {
	SourceValidationError,
	type BuildDiagnostic,
	type BuildFormat,
	type BuildHinting,
	type BuildResult,
} from "@create-font/server"
import {
	createFontEditorState,
	type FontCompilation,
	OPENTYPE_EPOCH_OFFSET,
} from "@create-font/states"
import {
	serializeVariableFont,
	withGeneratedLayout,
	withVariableFontLayout,
	withFontTimestamps,
	type VariableFont,
} from "@create-font/target"

import { staticFiles } from "./static-otf.ts"
import { encodeWoff2 } from "./woff2.ts"
import { loadEditorFontSourceDirectory } from "./source-service.ts"
import { glyphsAutomaticFeatureOverrides } from "./glyphs-features.ts"
import { analyzeFontProjectFeatures } from "./fea-project.ts"
import { describeFontPackage, fontPackageFiles } from "./font-package.ts"

export type { BuildResult } from "@create-font/server"

function failure(
	root: string,
	errors: readonly BuildDiagnostic[],
): BuildFailure {
	if (errors.length === 0) throw new Error(`A failed build needs a diagnostic.`)
	return {
		ok: false,
		root,
		errors: errors as [BuildDiagnostic, ...BuildDiagnostic[]],
	}
}

/**
 * A font project is a workspace package, and its build writes to the
 * package's own `dist/`: the font, named after the project so the package's
 * exports stay fixed across versions, and the files that describe it.
 */
function outputDirectory(root: string): string {
	return resolve(root, `dist`)
}

type BuildFailure = Extract<BuildResult, { ok: false }>

/** A font project compiled to the font its build writes, before writing. */
export type CompiledProject = Readonly<{
	ok: true
	root: string
	/** The serialized font's model, with its layout and timestamps. */
	font: VariableFont
	bytes: Uint8Array
	/** The family without the beta version, as `font.css` declares it. */
	family: string
	version: string
	warnings: readonly BuildDiagnostic[]
}>

export async function buildProject(
	rootInput: string = process.cwd(),
	format: BuildFormat = "ttf",
	hinting: BuildHinting = "none",
	instance?: string,
): Promise<BuildResult> {
	if (instance !== undefined && format !== "otf")
		return failure(resolve(rootInput), [
			{
				code: "build.invalid_instance",
				message: "--instance requires --format=otf.",
				path: "instance",
				severity: "error",
			},
		])
	if (format === "otf") {
		const prepared = await prepareProject(rootInput, "cff2")
		if (!prepared.ok) return prepared
		const { root, font, version, warnings } = prepared
		const directory = resolve(outputDirectory(root), "static")
		try {
			const files = await staticFiles(font, version, hinting, instance)
			const outputs = files.map((f) => resolve(directory, f.file)) as [
				string,
				...string[],
			]
			return writeOutputs(
				root,
				directory,
				outputs,
				files.map((f) => f.bytes),
				warnings,
			)
		} catch (error) {
			return failure(root, [
				{
					code: "build.static_otf_failed",
					message: error instanceof Error ? error.message : String(error),
					path: directory,
					severity: "error",
				},
			])
		}
	}
	const compiled = await compileProject(
		rootInput,
		format === "woff2" ? "cff2" : format,
		hinting,
	)
	if (!compiled.ok) return compiled
	const { root, font: built, bytes, warnings } = compiled

	const directory = outputDirectory(root)
	const extension = format === "cff2" ? "otf" : format
	const fontFile = basename(root) + "." + extension
	const outputs: [string, ...string[]] = [resolve(directory, fontFile)]
	const contents: Uint8Array[] = []
	// Finish compression before replacing any last-good font or package file.
	if (format === "woff2") {
		try {
			contents.push(await encodeWoff2(bytes))
		} catch (error) {
			return failure(root, [
				{
					code: "build.woff2_failed",
					message: error instanceof Error ? error.message : String(error),
					path: outputs[0],
					severity: "error",
				},
			])
		}
		outputs.push(resolve(directory, basename(root) + ".otf"))
	}
	contents.push(bytes)
	const description = describeFontPackage(built, bytes, {
		family: compiled.family,
		version: compiled.version,
	})
	const files = fontPackageFiles(
		description,
		fontFile,
		Number(built.style.weightClass),
	)
	for (const [name, text] of [
		[`font.css`, files.css],
		[`font.css.d.ts`, files.cssDts],
		[`index.js`, files.js],
		[`index.d.ts`, files.dts],
	] as const) {
		outputs.push(resolve(directory, name))
		contents.push(new TextEncoder().encode(text))
	}
	return writeOutputs(root, directory, outputs, contents, warnings)
}

async function writeOutputs(
	root: string,
	directory: string,
	outputs: [string, ...string[]],
	contents: Uint8Array[],
	warnings: readonly BuildDiagnostic[],
): Promise<BuildResult> {
	for (const [index, output] of outputs.entries()) {
		const temporary = resolve(
			directory,
			`.${basename(output)}.${randomUUID()}.tmp`,
		)
		try {
			await mkdir(directory, { recursive: true })
			await writeFile(temporary, contents[index]!, { flag: `wx` })
			await rename(temporary, output)
		} catch (error) {
			await rm(temporary, { force: true }).catch(() => undefined)
			return failure(root, [
				{
					code: `build.output_failed`,
					message: error instanceof Error ? error.message : String(error),
					path: output,
					severity: `error`,
				},
			])
		}
	}

	return { ok: true, root, outputs, warnings }
}

/**
 * Read, validate and compile a font project to the font `font build` writes,
 * without writing anything.
 */
export async function compileProject(
	rootInput: string = process.cwd(),
	format: "ttf" | "cff2" = "ttf",
	hinting: BuildHinting = "none",
): Promise<CompiledProject | BuildFailure> {
	const result = await prepareProject(rootInput, format)
	if (!result.ok) return result
	try {
		return { ...result, bytes: serializeVariableFont(result.font, { hinting }) }
	} catch (error) {
		return failure(result.root, [
			{
				code: "build.serialization_failed",
				message: error instanceof Error ? error.message : String(error),
				path: "$",
				severity: "error",
			},
		])
	}
}

async function prepareProject(
	rootInput: string,
	format: "ttf" | "cff2",
): Promise<Omit<CompiledProject, "bytes"> | BuildFailure> {
	const root = resolve(rootInput)
	const rootStats = await stat(root).catch(() => undefined)

	if (!rootStats?.isDirectory()) {
		return failure(root, [
			{
				code: `workspace.not_directory`,
				message: `The workspace root is not a readable directory.`,
				path: root,
				severity: `error`,
			},
		])
	}

	let source
	try {
		source = await loadEditorFontSourceDirectory(root)
	} catch (error) {
		if (error instanceof SourceValidationError) {
			return failure(
				root,
				error.issues.map((issue) => ({
					code: issue.code,
					message: issue.message,
					path: issue.path,
					severity: `error`,
					...(issue.unitPath === undefined ? {} : { unitPath: issue.unitPath }),
				})),
			)
		}
		return failure(root, [
			{
				code: `source.read_failed`,
				message: error instanceof Error ? error.message : String(error),
				path: root,
				severity: `error`,
			},
		])
	}

	let compilation: FontCompilation
	let state: ReturnType<typeof createFontEditorState>
	try {
		state = createFontEditorState({
			key: `create-font/build/${randomUUID()}`,
			outlines: format === "cff2" ? "cubic" : "quadratic",
		})
		state.actions.load(source)
		compilation = state.read.compilation()
	} catch (error) {
		return failure(root, [
			{
				code: `build.projection_failed`,
				message: error instanceof Error ? error.message : String(error),
				path: `$`,
				severity: `error`,
			},
		])
	}
	if (!compilation.ok) {
		if (compilation.stage === `projection-failed`) {
			return failure(
				root,
				compilation.projectionErrors.map((issue) => ({
					code: issue.code,
					message: issue.message,
					path: issue.path,
					severity: `error`,
					...(issue.entityId === undefined ? {} : { entityId: issue.entityId }),
				})),
			)
		}
		return failure(
			root,
			compilation.ingestionErrors.map((issue) => ({
				code: issue.code,
				message: issue.message,
				path: issue.path,
				severity: `error`,
				table: issue.table,
			})),
		)
	}

	let built: VariableFont
	const warnings: BuildDiagnostic[] = compilation.ingestionWarnings.map(
		(issue) => ({
			code: issue.code,
			message: issue.message,
			path: issue.path,
			severity: `warning`,
			table: issue.table,
		}),
	)
	try {
		// Feature code addresses glyphs by name; resolve names to the compiled
		// glyph order, which leaves out glyphs that do not export.
		const glyphs = [
			...compilation.font.glyphs.map((glyph, id) => ({
				export: true,
				id,
				name: String(glyph.name),
			})),
			...source.glyphs
				.filter((glyph) => !glyph.export)
				.map((glyph) => ({ export: false, id: -1, name: glyph.name })),
		]
		const analysis = await analyzeFontProjectFeatures(
			root,
			source,
			await glyphsAutomaticFeatureOverrides(root, source),
			glyphs,
		)
		if (!analysis.ok)
			throw new Error(
				analysis.diagnostics
					.map(
						(diagnostic) =>
							`${diagnostic.path}:${diagnostic.range.line}:${diagnostic.range.column}: ${diagnostic.message}`,
					)
					.join(`\n`),
			)
		const generated = state.read.generatedLayout()
		const layout =
			generated === null
				? analysis.layout
				: withGeneratedLayout(analysis.layout, generated)
		const timestamped = await withBuildTimestamps(
			withVariableFontLayout(compilation.font, layout),
			root,
		)
		warnings.push(...timestamped.warnings)
		built = timestamped.font
	} catch (error) {
		return failure(root, [
			{
				code: `build.serialization_failed`,
				message: error instanceof Error ? error.message : String(error),
				path: `$`,
				severity: `error`,
			},
		])
	}
	return {
		ok: true,
		root,
		font: built,
		family: source.names.typographicFamily,
		version: source.version,
		warnings,
	}
}

/**
 * `head.created` is the font's `createdAt`, from create-font.json.
 * `head.modified` is the time of the last commit that touched the font's
 * directory. When git can't say (no repository, a shallow clone, or no
 * commit yet), the build warns and uses `createdAt`, as it does for a commit
 * older than `createdAt`.
 */
async function withBuildTimestamps(
	font: VariableFont,
	root: string,
): Promise<{ font: VariableFont; warnings: BuildDiagnostic[] }> {
	const { createdAt } = font.metadata
	const committed = await lastCommitTime(root)
	const warnings: BuildDiagnostic[] =
		typeof committed === `string`
			? [
					{
						code: `build.modified_date_unknown`,
						message: `${committed}, so head.modified is createdAt.`,
						path: root,
						severity: `warning`,
					},
				]
			: []
	const modifiedAt =
		typeof committed === `string` || committed < createdAt
			? createdAt
			: committed
	return {
		font: withFontTimestamps(font, { createdAt, modifiedAt }),
		warnings,
	}
}

/**
 * When the last commit that touched `root` was made, in OpenType seconds, or
 * why git can't tell.
 */
async function lastCommitTime(root: string): Promise<bigint | string> {
	try {
		const git = simpleGit(root)
		if (!(await git.checkIsRepo())) return `${root} is not in a git repository`
		const shallow = await git.revparse([`--is-shallow-repository`])
		if (shallow.trim() === `true`)
			return `The git history is shallow, so the last commit to ${root} is unknown; fetch the history (a blobless clone is enough)`
		const seconds = (
			await git.raw([`log`, `-1`, `--format=%ct`, `--`, `.`])
		).trim()
		if (!/^\d+$/u.test(seconds)) return `No commit touches ${root} yet`
		return BigInt(seconds) + OPENTYPE_EPOCH_OFFSET
	} catch (error) {
		return `git failed: ${error instanceof Error ? error.message : String(error)}`
	}
}
