/**
 * Glyphs.app automatic features for font projects imported from a `.glyphs`
 * file: validation and builds compile the feature file with its automatic
 * entries regenerated from the current glyphs.
 */
import { readFile } from "node:fs/promises"
import { join } from "node:path"

import {
	GLYPHS_INTERCHANGE_FONT_PATH,
	readGlyphsInterchangeFont,
	regenerateGlyphsFeatureFile,
	type GlyphsInterchangeFont,
} from "@create-font/glyphs-app"
import type { EditorFontSource } from "@create-font/states"

/** The font-level Glyphs interchange of a font project, if it has one. */
export async function readGlyphsProjectFont(
	fontRoot: string,
): Promise<GlyphsInterchangeFont | undefined> {
	const text = await readFile(
		join(fontRoot, GLYPHS_INTERCHANGE_FONT_PATH),
		`utf8`,
	).catch(() => undefined)
	return text === undefined ? undefined : readGlyphsInterchangeFont(text)
}

/**
 * For a font imported from Glyphs.app, the feature file with its automatic
 * classes, prefixes, and features regenerated from the current glyphs, as
 * Glyphs does on export. Empty when there is nothing to regenerate, so the
 * build compiles the files on disk.
 */
export async function glyphsAutomaticFeatureOverrides(
	fontRoot: string,
	source: EditorFontSource,
): Promise<Map<string, string>> {
	const font = await readGlyphsProjectFont(fontRoot)
	const featurePath = font?.featurePath
	if (font === undefined || featurePath === undefined) return new Map()
	const text = await readFile(join(fontRoot, featurePath), `utf8`).catch(
		() => undefined,
	)
	const regenerated =
		text === undefined
			? undefined
			: regenerateGlyphsFeatureFile(source, font, text)
	return regenerated === undefined
		? new Map()
		: new Map([[featurePath, regenerated]])
}
