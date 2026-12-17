/**
 * Mark positioning and glyph classes generated from anchors, the way Glyphs
 * builds `mark`, `mkmk` and GDEF on export.
 *
 * Composite glyphs inherit their components' anchors (Glyphs' anchor
 * propagation), so `Aacute` can carry marks above its acute. A mark glyph
 * with `_top` attaches to any base with `top`; a mark that has both `_top`
 * and `top` also stacks onto other top marks. Anchor positions vary with
 * the masters through the same variation model as outlines.
 */

import type {
	GeneratedLayout,
	GlyphClass,
	GposLookup,
	LayoutAnchor,
	LayoutKerningPair,
	VariationRegionSource,
} from "@create-font/target"

import { expandKerning } from "./kerning.ts"
import {
	componentTransform,
	transformPoint,
	type AffineTransform,
} from "./components.ts"
import type {
	EditorFontSource,
	EditorGlyphSource,
	GlyphId,
	MasterId,
} from "./types.ts"
import {
	solveMasterDeltaVectors,
	type MasterScalarMatrix,
} from "./variation-model.ts"

export interface MarkLayoutModel {
	/** Nondefault masters, in region order. */
	readonly masterIds: readonly MasterId[]
	readonly regions: readonly VariationRegionSource[]
	readonly scalarMatrix: MasterScalarMatrix
}

interface Point {
	readonly x: number
	readonly y: number
}

type AnchorMap = Map<string, Point>

/** Anchors that never take part in mark attachment. */
function isSpecialAnchor(name: string): boolean {
	const bare = name.startsWith("_") ? name.slice(1) : name
	return (
		bare === "" ||
		bare === "entry" ||
		bare === "exit" ||
		bare.startsWith("caret") ||
		bare.startsWith("*")
	)
}

function isMarkCategory(glyph: EditorGlyphSource): boolean {
	return glyph.category === "mark" || glyph.category === "nonspacing-mark"
}

function swapName(name: string, first: string, second: string): string {
	if (name.includes(first)) return name.replace(first, second)
	if (name.includes(second)) return name.replace(second, first)
	return name
}

/** A flipped component turns `top` into `bottom` and `left` into `right`. */
function renameForTransform(name: string, transform: AffineTransform): string {
	let result = name
	if (transform.d < 0) result = swapName(result, "bottom", "top")
	if (transform.a < 0) {
		result = swapName(result, "left", "right")
		result = swapName(result, "exit", "entry")
	}
	return result
}

/**
 * Every glyph's anchors at one master, including anchors from components.
 * With `glyphIds`, only those glyphs and the components they use.
 */
export function propagateAnchors(
	source: EditorFontSource,
	masterId: MasterId,
	glyphIds: Iterable<GlyphId> = source.glyphs.map((glyph) => glyph.id),
): ReadonlyMap<GlyphId, ReadonlyMap<string, Point>> {
	const glyphs = new Map(source.glyphs.map((glyph) => [glyph.id, glyph]))
	return propagateAnchorsWith((id) => glyphs.get(id), masterId, glyphIds)
}

/** {@link propagateAnchors} over a glyph lookup, for callers without a font. */
export function propagateAnchorsWith(
	glyphOf: (glyphId: GlyphId) => EditorGlyphSource | undefined,
	masterId: MasterId,
	glyphIds: Iterable<GlyphId>,
): Map<GlyphId, ReadonlyMap<string, Point>> {
	const glyphs = { get: glyphOf }
	const done = new Map<GlyphId, AnchorMap>()
	const visiting = new Set<GlyphId>()
	const anchorsOf = (glyphId: GlyphId): AnchorMap => {
		const cached = done.get(glyphId)
		if (cached !== undefined) return cached
		const glyph = glyphs.get(glyphId)
		const layer = glyph?.layers.find(
			(candidate) => candidate.masterId === masterId,
		)
		if (glyph === undefined || layer === undefined || visiting.has(glyphId))
			return new Map()
		const own = layer.anchors ?? []
		const components = layer.components ?? []
		let result: AnchorMap
		if (components.length === 0 || (own.length > 0 && isMarkCategory(glyph))) {
			result = new Map(
				own.map((anchor) => [anchor.name, { x: anchor.x, y: anchor.y }]),
			)
		} else {
			visiting.add(glyphId)
			result = new Map()
			let hasUnderscore = own.some((anchor) => anchor.name.startsWith("_"))
			components.forEach((component, index) => {
				const inner = anchorsOf(component.glyphId)
				if (inner.size === 0) return
				const names = [...inner.keys()]
				const innerHasUnderscore = names.some(
					(name) => name.length >= 2 && name.startsWith("_"),
				)
				const innerHasExit = names.some((name) => name.endsWith("exit"))
				// A glyph has one exit, at its end.
				if (!innerHasUnderscore && !innerHasExit)
					for (const name of result.keys())
						if (name.endsWith("exit")) result.delete(name)
				const transform = componentTransform(component)
				for (const [name, point] of inner) {
					const underscore = name.startsWith("_")
					if ((index > 0 || hasUnderscore) && underscore) continue
					if (index > 0 && name.endsWith("entry")) continue
					result.set(
						renameForTransform(name, transform),
						transformPoint(transform, point),
					)
					hasUnderscore ||= underscore
				}
			})
			for (const anchor of own)
				result.set(anchor.name, { x: anchor.x, y: anchor.y })
			if (own.some((anchor) => anchor.name === "_bottom")) {
				result.delete("top")
				result.delete("_top")
			}
			if (own.some((anchor) => anchor.name === "_top")) {
				result.delete("bottom")
				result.delete("_bottom")
			}
			visiting.delete(glyphId)
		}
		done.set(glyphId, result)
		return result
	}
	for (const glyphId of glyphIds) anchorsOf(glyphId)
	return done
}

const EXPLICIT_CLASSES: Readonly<Record<string, GlyphClass>> = {
	base: 1,
	ligature: 2,
	mark: 3,
	"nonspacing-mark": 3,
	component: 4,
}

/** Builds `mark`, `mkmk` and GDEF classes for the exported glyphs. */
export function buildGeneratedLayout(
	source: EditorFontSource,
	exported: readonly GlyphId[],
	model: MarkLayoutModel | undefined,
): GeneratedLayout {
	const glyphs = new Map(source.glyphs.map((glyph) => [glyph.id, glyph]))
	const compiled = new Map(exported.map((glyphId, index) => [glyphId, index]))
	const defaults = propagateAnchors(source, source.defaultMasterId)
	const masters = (model?.masterIds ?? []).map((masterId) =>
		propagateAnchors(source, masterId),
	)

	// Spacing accents are Unicode modifier symbols (Sk), or suffixed
	// alternates of one, like `dieresis.case`.
	const codePoints = new Map<GlyphId, number[]>()
	for (const entry of source.cmap) {
		const list = codePoints.get(entry.glyphId) ?? []
		list.push(entry.codePoint)
		codePoints.set(entry.glyphId, list)
	}
	const byName = new Map(source.glyphs.map((glyph) => [glyph.name, glyph.id]))
	const isSpacingAccent = (glyph: EditorGlyphSource): boolean => {
		const own = codePoints.get(glyph.id)
		const baseId = byName.get(glyph.name.split(".")[0]!)
		const points =
			own ?? (baseId === undefined ? undefined : codePoints.get(baseId))
		return (points ?? []).some((codePoint) =>
			/\p{Sk}/u.test(String.fromCodePoint(codePoint)),
		)
	}

	// GDEF classes. An explicit category wins. Otherwise, as in Glyphs, a
	// glyph is a base when one of its anchors takes a mark, and an anchorless
	// `a_b` name is a ligature. Spacing accents such as `dieresis` inherit
	// anchors from their combining components but stay unclassified, and are
	// never bases.
	const classOf = new Map<GlyphId, GlyphClass>()
	const notBases = new Set<GlyphId>()
	for (const glyphId of exported) {
		const glyph = glyphs.get(glyphId)
		if (glyph?.category === undefined) continue
		const glyphClass = EXPLICIT_CLASSES[glyph.category]!
		classOf.set(glyphId, glyphClass)
		if (glyphClass === 3) notBases.add(glyphId)
	}
	const marks = exported.filter((glyphId) => classOf.get(glyphId) === 3)
	const markClasses = new Map<string, GlyphId[]>()
	for (const glyphId of marks)
		for (const name of defaults.get(glyphId)?.keys() ?? [])
			if (name.startsWith("_") && !isSpecialAnchor(name)) {
				const members = markClasses.get(name.slice(1)) ?? []
				members.push(glyphId)
				markClasses.set(name.slice(1), members)
			}
	for (const glyphId of exported) {
		const glyph = glyphs.get(glyphId)
		if (glyph === undefined || glyph.category !== undefined) continue
		if (isSpacingAccent(glyph)) {
			notBases.add(glyphId)
			continue
		}
		const takesMarks = [...(defaults.get(glyphId)?.keys() ?? [])].some((name) =>
			markClasses.has(name),
		)
		if (takesMarks) classOf.set(glyphId, 1)
		else if (/^[^_.][^.]*_/u.test(glyph.name)) classOf.set(glyphId, 2)
	}

	const anchor = (glyphId: GlyphId, name: string): LayoutAnchor => {
		const base = defaults.get(glyphId)!.get(name)!
		const x = Math.round(base.x)
		const y = Math.round(base.y)
		if (model === undefined || masters.length === 0) return { x, y }
		const raw = masters.map((anchors) => {
			const point = anchors.get(glyphId)?.get(name) ?? base
			return { x: Math.round(point.x) - x, y: Math.round(point.y) - y }
		})
		const solved = solveMasterDeltaVectors(model.scalarMatrix, [
			raw.map((delta) => delta.x),
			raw.map((delta) => delta.y),
		])
		if (!solved.ok) return { x, y }
		return { x, y, xDeltas: solved.value[0]!, yDeltas: solved.value[1]! }
	}

	// Caret anchors belong to the ligature itself. A composite must not
	// inherit insertion points from one of its components.
	const ligatureCarets = exported.flatMap((glyphId) => {
		const layer = glyphs
			.get(glyphId)
			?.layers.find((l) => l.masterId === source.defaultMasterId)
		const positions = (layer?.anchors ?? [])
			.filter(({ name }) => /^caret(?:_?[1-9][0-9]*)?$/u.test(name))
			.map(({ name }) => {
				const { x, xDeltas } = anchor(glyphId, name)
				return xDeltas ? { x, xDeltas } : { x }
			})
			.sort((a, b) => a.x - b.x)
		return positions.length
			? [{ glyph: compiled.get(glyphId)!, positions }]
			: []
	})

	const markLookups: GposLookup[] = []
	const mkmkLookups: GposLookup[] = []
	const markFilteringSets: number[][] = []
	for (const name of [...markClasses.keys()].sort()) {
		const attaching = markClasses.get(name)!
		const markRecords = attaching.map((glyphId) => ({
			glyph: compiled.get(glyphId)!,
			markClass: 0,
			anchor: anchor(glyphId, `_${name}`),
		}))
		const bases = exported.filter(
			(glyphId) =>
				!notBases.has(glyphId) && defaults.get(glyphId)?.has(name) === true,
		)
		if (bases.length > 0)
			markLookups.push({
				type: "markToBase",
				flags: 0,
				classCount: 1,
				marks: markRecords,
				bases: bases.map((glyphId) => ({
					glyph: compiled.get(glyphId)!,
					anchors: [anchor(glyphId, name)],
				})),
			})
		const stacking = marks.filter(
			(glyphId) => defaults.get(glyphId)?.has(name) === true,
		)
		if (stacking.length > 0) {
			markFilteringSets.push(
				[...new Set([...attaching, ...stacking])].map((glyphId) =>
					compiled.get(glyphId)!,
				),
			)
			mkmkLookups.push({
				type: "markToMark",
				flags: 0x10,
				markFilteringSet: markFilteringSets.length - 1,
				classCount: 1,
				marks: markRecords,
				bases: stacking.map((glyphId) => ({
					glyph: compiled.get(glyphId)!,
					anchors: [anchor(glyphId, name)],
				})),
			})
		}
	}

	const kerning: LayoutKerningPair[] = []
	if ((source.kerning?.length ?? 0) > 0) {
		const nondefault = model?.masterIds ?? []
		for (const pair of expandKerning(source.glyphs, source.kerning ?? [], [
			source.defaultMasterId,
			...nondefault,
		])) {
			const left = compiled.get(pair.left)
			const right = compiled.get(pair.right)
			if (left === undefined || right === undefined) continue
			const xAdvance = pair.values[0]!
			const raw = pair.values.slice(1).map((value) => value - xAdvance)
			const solved =
				model === undefined || raw.every((delta) => delta === 0)
					? undefined
					: solveMasterDeltaVectors(model.scalarMatrix, [raw])
			kerning.push(
				solved?.ok === true
					? { left, right, xAdvance, xAdvanceDeltas: solved.value[0]! }
					: { left, right, xAdvance },
			)
		}
	}

	return {
		...((source.kerning?.length ?? 0) > 0 ? { kerning } : {}),
		...(ligatureCarets.length ? { ligatureCarets } : {}),
		gposFeatures: [
			...(markLookups.length === 0
				? []
				: [{ tag: "mark", lookups: markLookups }]),
			...(mkmkLookups.length === 0
				? []
				: [{ tag: "mkmk", lookups: mkmkLookups }]),
		],
		glyphClasses: exported.flatMap((glyphId) => {
			const glyphClass = classOf.get(glyphId)
			return glyphClass === undefined
				? []
				: [{ glyph: compiled.get(glyphId)!, glyphClass }]
		}),
		...(markFilteringSets.length === 0 ? {} : { markFilteringSets }),
		...(model === undefined || model.regions.length === 0
			? {}
			: { variationRegions: model.regions }),
	}
}
