import type { GlyphId } from "@create-font/states"
import { applyGsub, type OpenTypeLayout } from "@create-font/target"

import type { EditorFeatureLayout } from "./browser-api.ts"

/** An `EditorFeatureLayout` with its glyph numbers indexed by glyph ID. */
export interface PreparedFeatureLayout {
	readonly glyphIds: readonly string[]
	readonly layout: OpenTypeLayout
	readonly numberOf: ReadonlyMap<string, number>
}

export function prepareFeatureLayout(
	featureLayout: EditorFeatureLayout,
): PreparedFeatureLayout {
	return Object.freeze({
		glyphIds: featureLayout.glyphIds,
		layout: featureLayout.layout,
		numberOf: new Map(featureLayout.glyphIds.map((id, index) => [id, index])),
	})
}

export interface PreviewCluster {
	readonly glyphId: GlyphId
	readonly textStart: number
	readonly textEnd: number
}

const SCRIPT_TAGS: readonly (readonly [RegExp, string])[] = [
	[/\p{Script=Latin}/u, "latn"],
	[/\p{Script=Greek}/u, "grek"],
	[/\p{Script=Cyrillic}/u, "cyrl"],
	[/\p{Script=Armenian}/u, "armn"],
	[/\p{Script=Georgian}/u, "geor"],
	[/\p{Script=Hebrew}/u, "hebr"],
	[/\p{Script=Arabic}/u, "arab"],
]
const SHARED_SCRIPT = /[\p{Script=Common}\p{Script=Inherited}]/u

/**
 * The OpenType script tag for a character, `undefined` for punctuation,
 * digits and marks that take their neighbours' script, and `DFLT` otherwise.
 */
function scriptTagOf(character: string): string | undefined {
	for (const [pattern, tag] of SCRIPT_TAGS)
		if (pattern.test(character)) return tag
	return SHARED_SCRIPT.test(character) ? undefined : "DFLT"
}

/** Each character's script, with shared characters joining a neighbour's run. */
function resolveScripts(characters: readonly string[]): string[] {
	const own = characters.map(scriptTagOf)
	const first = own.find((tag) => tag !== undefined) ?? "DFLT"
	let previous = first
	return own.map((tag) => (previous = tag ?? previous))
}

/**
 * Substitutes one line of clusters with the font's GSUB, shaping each run of
 * one script on its own as an application would. Glyphs the layout does not
 * know, such as ones added since it was compiled, pass through unchanged.
 */
export function shapePreviewLine(
	text: string,
	line: readonly PreviewCluster[],
	featureLayout: PreparedFeatureLayout | null,
): readonly PreviewCluster[] {
	if (featureLayout === null || line.length === 0) return line
	const scripts = resolveScripts(
		line.map(({ textStart, textEnd }) => text.slice(textStart, textEnd)),
	)
	// Unknown glyphs get negative numbers, which no lookup matches.
	const unknown: GlyphId[] = []
	const numberOf = (glyphId: GlyphId): number => {
		const known = featureLayout.numberOf.get(glyphId)
		if (known !== undefined) return known
		unknown.push(glyphId)
		return -unknown.length
	}
	const glyphIdOf = (glyph: number): GlyphId =>
		(glyph < 0 ? unknown[-glyph - 1] : featureLayout.glyphIds[glyph]) as GlyphId
	const shaped: PreviewCluster[] = []
	let start = 0
	for (let index = 1; index <= line.length; index += 1) {
		if (index < line.length && scripts[index] === scripts[start]) continue
		const segment = line.slice(start, index).map((cluster) => ({
			glyph: numberOf(cluster.glyphId),
			textStart: cluster.textStart,
			textEnd: cluster.textEnd,
		}))
		for (const glyph of applyGsub(featureLayout.layout, segment, {
			script: scripts[start]!,
		}))
			shaped.push({
				glyphId: glyphIdOf(glyph.glyph),
				textStart: glyph.textStart,
				textEnd: glyph.textEnd,
			})
		start = index
	}
	return shaped
}
