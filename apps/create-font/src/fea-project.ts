import { access, readFile, readdir } from "node:fs/promises"
import { join, relative, resolve, sep } from "node:path"

import {
	analyzeFeaProject,
	featureIndexFileSchema,
	feaProjectDefinitions,
	type AnalyzeFeaProjectInput,
	type FeaProjectAnalysis,
	type FeaProjectGlyph,
	type FontSourceDirectoryFiles,
} from "@create-font/source"
import {
	automaticFeatureGlyphs,
	generateProjectAutomaticFeatures,
	GLYPHS_INTERCHANGE_FONT_PATH,
	regenerateGlyphsFeatureFile,
	type AutomaticFeatureGlyph,
	type GlyphsInterchangeFont,
} from "@create-font/glyphs-app"
import type { EditorFontSource } from "@create-font/states"

/**
 * Where generated automatic features appear in diagnostics and the editor.
 * Nothing is written there; the code is regenerated for every compile.
 */
export const AUTOMATIC_FEATURES_PATH = `features/automatic.generated.fea`

/**
 * For a project not imported from Glyphs, automatic features generated from
 * its glyph names, as Glyphs does, leaving out what its own files define.
 */
export function nativeAutomaticFeatures(
	input: AnalyzeFeaProjectInput,
	glyphs: readonly AutomaticFeatureGlyph[],
): string | undefined {
	const own = analyzeFeaProject(input)
	return generateProjectAutomaticFeatures(
		glyphs,
		feaProjectDefinitions(own),
		own.layout,
	)
}

/** Adds native automatic features to an analysis input, compiled first. */
function withAutomaticFeatures(
	input: AnalyzeFeaProjectInput,
	glyphs: readonly AutomaticFeatureGlyph[],
): AnalyzeFeaProjectInput {
	if (input.sources.has(AUTOMATIC_FEATURES_PATH)) return input
	const code = nativeAutomaticFeatures(input, glyphs)
	if (code === undefined) return input
	return {
		...input,
		sources: new Map([...input.sources, [AUTOMATIC_FEATURES_PATH, code]]),
		prelude: [AUTOMATIC_FEATURES_PATH],
	}
}

async function collectFeatureSources(
	root: string,
	directory = join(root, `features`),
): Promise<ReadonlyMap<string, string>> {
	const sources = new Map<string, string>()
	for (const entry of await readdir(directory, { withFileTypes: true }).catch(
		() => [],
	)) {
		const absolute = join(directory, entry.name)
		if (entry.isDirectory()) {
			for (const [path, source] of await collectFeatureSources(root, absolute))
				sources.set(path, source)
		} else if (entry.isFile() && entry.name.endsWith(`.fea`)) {
			sources.set(
				relative(root, absolute).split(sep).join(`/`),
				await readFile(absolute, `utf8`),
			)
		}
	}
	return sources
}

function sourceFeatureInput(
	values: FontSourceDirectoryFiles,
	source: EditorFontSource,
	sources: ReadonlyMap<string, string>,
): AnalyzeFeaProjectInput {
	const entries =
		(values[`features/index.json`] as
			| readonly { readonly path: string }[]
			| undefined) ?? []
	return {
		entries: entries.map((entry) => entry.path),
		glyphs: source.glyphs.map((glyph, id) => ({
			export: glyph.export,
			id,
			name: glyph.name,
		})),
		sources,
	}
}

function featureSources(values: FontSourceDirectoryFiles): Map<string, string> {
	return new Map(
		Object.entries(values).flatMap(([path, value]) =>
			path.startsWith(`features/`) &&
			path.endsWith(`.fea`) &&
			typeof value === `string`
				? [[path, value] as const]
				: [],
		),
	)
}

/**
 * A project's generated automatic features, for the editor preview. Pass
 * only projects that were not imported from Glyphs, which have their own.
 */
export function sourceAutomaticFeatures(
	values: FontSourceDirectoryFiles,
	source: EditorFontSource,
): string | undefined {
	return nativeAutomaticFeatures(
		sourceFeatureInput(values, source, featureSources(values)),
		automaticFeatureGlyphs(source),
	)
}

export function analyzeFontSourceFeatures(
	values: FontSourceDirectoryFiles,
	source: EditorFontSource,
	/**
	 * Glyphs interchange; its automatic features are checked regenerated.
	 * Without it the project generates its own automatic features.
	 */
	glyphsFont: GlyphsInterchangeFont | undefined,
): FeaProjectAnalysis {
	const sources = featureSources(values)
	const featurePath = glyphsFont?.featurePath
	const featureText =
		featurePath === undefined ? undefined : sources.get(featurePath)
	if (glyphsFont !== undefined && featureText !== undefined) {
		const regenerated = regenerateGlyphsFeatureFile(
			source,
			glyphsFont,
			featureText,
		)
		if (regenerated !== undefined) sources.set(featurePath!, regenerated)
	}
	const input = sourceFeatureInput(values, source, sources)
	return analyzeFeaProject(
		glyphsFont === undefined
			? withAutomaticFeatures(input, automaticFeatureGlyphs(source))
			: input,
	)
}

/**
 * What automatic feature generation reads about each glyph, from the glyph
 * and character map files, for callers without a loaded font source.
 */
async function readAutomaticFeatureGlyphs(
	root: string,
): Promise<AutomaticFeatureGlyph[]> {
	const index = JSON.parse(
		await readFile(join(root, `glyphs`, `index.json`), `utf8`),
	) as readonly { readonly path: string }[]
	const codePoints = new Map<string, number[]>()
	for (const entry of await readdir(join(root, `cmap`)).catch(() => [])) {
		if (!entry.endsWith(`.json`)) continue
		const mapping = JSON.parse(
			await readFile(join(root, `cmap`, entry), `utf8`),
		) as { readonly codePoint: number; readonly glyphId: string }
		const list = codePoints.get(mapping.glyphId) ?? []
		list.push(mapping.codePoint)
		codePoints.set(mapping.glyphId, list)
	}
	return Promise.all(
		index.map(async (entry) => {
			const glyph = JSON.parse(
				await readFile(join(root, entry.path), `utf8`),
			) as {
				readonly id: string
				readonly name: string
				readonly export?: boolean
				readonly category?: string
			}
			const values = codePoints.get(glyph.id)?.toSorted((a, b) => a - b)
			return {
				name: glyph.name,
				...(values === undefined ? {} : { codePoints: values }),
				...(glyph.export === false ? { unexported: true as const } : {}),
				...(glyph.category === `mark` || glyph.category === `nonspacing-mark`
					? { mark: true as const }
					: {}),
			}
		}),
	)
}

export async function analyzeFontProjectFeatures(
	rootInput: string,
	source?: EditorFontSource,
	overrides: ReadonlyMap<string, string> = new Map(),
	/** Glyph IDs to compile against; defaults to source order. */
	compiledGlyphs?: readonly FeaProjectGlyph[],
): Promise<FeaProjectAnalysis> {
	const root = resolve(rootInput)
	const indexText = await readFile(join(root, `features`, `index.json`), `utf8`)
	const entries = featureIndexFileSchema.parse(JSON.parse(indexText))
	const sources = new Map(await collectFeatureSources(root))
	const openEntries: string[] = []
	for (const [inputPath, text] of overrides) {
		const path = inputPath.startsWith(root)
			? relative(root, inputPath).split(sep).join(`/`)
			: inputPath
		if (path.startsWith(`features/`) && path.endsWith(`.fea`)) {
			sources.set(path, text)
			openEntries.push(path)
		}
	}
	const native = !(await access(join(root, GLYPHS_INTERCHANGE_FONT_PATH)).then(
		() => true,
		() => false,
	))
	const automaticGlyphs = native
		? source === undefined
			? await readAutomaticFeatureGlyphs(root)
			: automaticFeatureGlyphs(source)
		: undefined
	const glyphs =
		compiledGlyphs ??
		source?.glyphs.map((glyph, id) => ({
			export: glyph.export,
			id,
			name: glyph.name,
		})) ??
		(automaticGlyphs ?? (await readAutomaticFeatureGlyphs(root))).map(
			(glyph, id) => ({
				export: glyph.unexported !== true,
				id,
				name: glyph.name,
			}),
		)
	const input: AnalyzeFeaProjectInput = {
		entries: [...entries.map((entry) => entry.path), ...openEntries],
		glyphs,
		sources,
	}
	return analyzeFeaProject(
		automaticGlyphs === undefined
			? input
			: withAutomaticFeatures(input, automaticGlyphs),
	)
}
