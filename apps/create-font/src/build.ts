import { execFile } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises"
import { basename, dirname, resolve } from "node:path"
import { promisify } from "node:util"

import {
	SourceValidationError,
	type BuildDiagnostic,
	type BuildResult,
} from "@create-font/server"
import {
	createFontEditorState,
	type FontCompilation,
} from "@create-font/states"
import {
	serializeVariableFont,
	withGeneratedLayout,
	withVariableFontLayout,
	withFontTimestamps,
	type VariableFont,
} from "@create-font/target"

import { loadEditorFontSourceDirectory } from "./source-service.ts"
import { glyphsAutomaticFeatureOverrides } from "./glyphs-features.ts"
import { analyzeFontProjectFeatures } from "./fea-project.ts"

const execFileAsync = promisify(execFile)

export type { BuildResult } from "@create-font/server"

function failure(
	root: string,
	errors: readonly BuildDiagnostic[],
): BuildResult {
	if (errors.length === 0) throw new Error(`A failed build needs a diagnostic.`)
	return {
		ok: false,
		root,
		errors: errors as [BuildDiagnostic, ...BuildDiagnostic[]],
	}
}

function outputPath(root: string, postScriptName: string): string {
	return resolve(
		root,
		`..`,
		`..`,
		`artifacts`,
		basename(root),
		`${postScriptName}.ttf`,
	)
}

export async function buildProject(
	rootInput: string = process.cwd(),
): Promise<BuildResult> {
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

	let bytes: Uint8Array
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
		bytes = serializeVariableFont(
			await withBuildTimestamps(
				withVariableFontLayout(compilation.font, layout),
				root,
			),
		)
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

	const output = outputPath(root, String(compilation.font.names.postScriptName))
	const temporary = resolve(
		dirname(output),
		`.${basename(output)}.${randomUUID()}.tmp`,
	)
	try {
		await mkdir(dirname(output), { recursive: true })
		await writeFile(temporary, bytes, { flag: `wx` })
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

	return { ok: true, root, outputs: [output] }
}

/** Seconds from the OpenType epoch, 1904-01-01, to the Unix epoch. */
const OPENTYPE_EPOCH_OFFSET = 2_082_844_800n

/**
 * `head.created` is the font's `createdAt`, from create-font.json.
 * `head.modified` is the time of the commit being built (HEAD), which every
 * clone has, even a shallow one, so every build of a commit gets the same
 * date. Outside git, and for a commit older than `createdAt`, it is
 * `createdAt`.
 */
async function withBuildTimestamps(
	font: VariableFont,
	root: string,
): Promise<VariableFont> {
	const { createdAt } = font.metadata
	const committed = await execFileAsync(
		`git`,
		[`log`, `-1`, `--format=%ct`, `HEAD`],
		{ cwd: root },
	).then(
		({ stdout }) =>
			/^\d+$/u.test(stdout.trim())
				? BigInt(stdout.trim()) + OPENTYPE_EPOCH_OFFSET
				: undefined,
		() => undefined,
	)
	const modifiedAt =
		committed === undefined || committed < createdAt ? createdAt : committed
	return withFontTimestamps(font, { createdAt, modifiedAt })
}
