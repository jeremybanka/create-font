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

// Unicode scripts and their OpenType tags, newest first where OpenType has
// two, as HarfBuzz resolves them. Scripts not listed here shape with `DFLT`.
const SCRIPT_TAGS: readonly (readonly [RegExp, readonly string[]])[] = (
	[
		["Latin", ["latn"]],
		["Greek", ["grek"]],
		["Cyrillic", ["cyrl"]],
		["Armenian", ["armn"]],
		["Georgian", ["geor"]],
		["Hebrew", ["hebr"]],
		["Arabic", ["arab"]],
		["Syriac", ["syrc"]],
		["Thaana", ["thaa"]],
		["Devanagari", ["dev2", "deva"]],
		["Bengali", ["bng2", "beng"]],
		["Gurmukhi", ["gur2", "guru"]],
		["Gujarati", ["gjr2", "gujr"]],
		["Oriya", ["ory2", "orya"]],
		["Tamil", ["tml2", "taml"]],
		["Telugu", ["tel2", "telu"]],
		["Kannada", ["knd2", "knda"]],
		["Malayalam", ["mlm2", "mlym"]],
		["Myanmar", ["mym2", "mymr"]],
		["Sinhala", ["sinh"]],
		["Thai", ["thai"]],
		["Lao", ["lao"]],
		["Tibetan", ["tibt"]],
		["Khmer", ["khmr"]],
		["Mongolian", ["mong"]],
		["Ethiopic", ["ethi"]],
		["Cherokee", ["cher"]],
		["Hiragana", ["kana"]],
		["Katakana", ["kana"]],
		["Han", ["hani"]],
		["Hangul", ["hang"]],
		["Bopomofo", ["bopo"]],
		["Yi", ["yi"]],
	] as const
).map(([name, tags]) => [new RegExp(`\\p{Script=${name}}`, "u"), tags])
const SHARED_SCRIPT = /[\p{Script=Common}\p{Script=Inherited}]/u
const DEFAULT_SCRIPT: readonly string[] = ["DFLT"]
// HarfBuzz treats a nonspacing mark as a mark when GDEF has no glyph classes.
const NONSPACING_MARK = /^(?:(?!\p{Default_Ignorable_Code_Point})\p{Mn})+$/u

/**
 * The OpenType script tags for a character, `undefined` for punctuation,
 * digits and marks that take their neighbours' script, and `DFLT` otherwise.
 */
function scriptTagsOf(character: string): readonly string[] | undefined {
	for (const [pattern, tags] of SCRIPT_TAGS)
		if (pattern.test(character)) return tags
	return SHARED_SCRIPT.test(character) ? undefined : DEFAULT_SCRIPT
}

/** Each character's script, with shared characters joining a neighbour's run. */
function resolveScripts(characters: readonly string[]): (readonly string[])[] {
	const own = characters.map(scriptTagsOf)
	let previous = own.find((tags) => tags !== undefined) ?? DEFAULT_SCRIPT
	return own.map((tags) => (previous = tags ?? previous))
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
	const characters = line.map(({ textStart, textEnd }) =>
		text.slice(textStart, textEnd),
	)
	const scripts = resolveScripts(characters)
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
		if (index < line.length && `${scripts[index]}` === `${scripts[start]}`)
			continue
		const segment = line.slice(start, index).map((cluster, offset) => ({
			glyph: numberOf(cluster.glyphId),
			textStart: cluster.textStart,
			textEnd: cluster.textEnd,
			glyphClass: NONSPACING_MARK.test(characters[start + offset]!) ? 3 : 1,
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
