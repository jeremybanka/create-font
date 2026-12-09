/**
 * Kerning between glyphs, resolved from pairs whose sides are glyphs or
 * kerning groups, the way Glyphs and UFO resolve them.
 *
 * Two glyphs take the most specific pair that has a value at the master:
 * glyph and glyph, then glyph and group, then group and glyph, then group
 * and group. A pair with per-master `values` exists only at the masters it
 * lists, so a less specific pair applies at the others.
 */

import type { VariationRegionSource } from "@create-font/target"

import {
	regionScalar,
	solveMasterDeltaVector,
	type MasterScalarMatrix,
	type NormalizedTagLocation,
} from "./variation-model.ts"
import type {
	EditorKerningPairSource,
	EditorKerningSide,
	GlyphId,
	KerningGroupRef,
	MasterId,
} from "./types.ts"

/** The parts of a glyph that kerning reads. */
export interface KerningGlyph {
	readonly id: GlyphId
	readonly kerningGroups?: {
		readonly left?: string
		readonly right?: string
	}
}

export function isKerningGroupRef(
	side: EditorKerningSide,
): side is KerningGroupRef {
	return side.startsWith("@")
}

export function kerningGroupRef(name: string): KerningGroupRef {
	return `@${name}`
}

export function kerningPairKey(
	left: EditorKerningSide,
	right: EditorKerningSide,
): string {
	return `${left}\u0000${right}`
}

/** The pair's value at a master, or undefined when it does not apply there. */
export function kerningPairValue(
	pair: EditorKerningPairSource,
	masterId: MasterId,
): number | undefined {
	return pair.values === undefined ? pair.value : pair.values[masterId]
}

export interface KerningMatch {
	readonly pair: EditorKerningPairSource
	readonly value: number
}

export interface KerningResolver {
	/** The left and right sides a pair between these glyphs may use. */
	sides(
		left: GlyphId,
		right: GlyphId,
	): readonly (readonly [EditorKerningSide, EditorKerningSide])[]
	/** The pair that sets these glyphs' kerning at a master, if any. */
	match(left: GlyphId, right: GlyphId, masterId: MasterId): KerningMatch | null
	/** Every glyph pair that some kerning pair covers. */
	coveredGlyphPairs(): Iterable<readonly [GlyphId, GlyphId]>
}

export function createKerningResolver(
	glyphs: readonly KerningGlyph[],
	pairs: readonly EditorKerningPairSource[],
): KerningResolver {
	const groupsOf = new Map(
		glyphs.map((glyph) => [glyph.id, glyph.kerningGroups] as const),
	)
	const byKey = new Map(
		pairs.map((pair) => [kerningPairKey(pair.left, pair.right), pair]),
	)
	const sides = (
		left: GlyphId,
		right: GlyphId,
	): (readonly [EditorKerningSide, EditorKerningSide])[] => {
		const leftGroup = groupsOf.get(left)?.right
		const rightGroup = groupsOf.get(right)?.left
		const result: (readonly [EditorKerningSide, EditorKerningSide])[] = [
			[left, right],
		]
		if (rightGroup !== undefined)
			result.push([left, kerningGroupRef(rightGroup)])
		if (leftGroup !== undefined)
			result.push([kerningGroupRef(leftGroup), right])
		if (leftGroup !== undefined && rightGroup !== undefined)
			result.push([kerningGroupRef(leftGroup), kerningGroupRef(rightGroup)])
		return result
	}
	return {
		sides,
		match(left, right, masterId) {
			for (const [leftSide, rightSide] of sides(left, right)) {
				const pair = byKey.get(kerningPairKey(leftSide, rightSide))
				if (pair === undefined) continue
				const value = kerningPairValue(pair, masterId)
				if (value !== undefined) return { pair, value }
			}
			return null
		},
		*coveredGlyphPairs() {
			// A group on the left names glyphs' right groups, and vice versa.
			const members = new Map<string, GlyphId[]>()
			const add = (key: string, glyphId: GlyphId) => {
				const list = members.get(key)
				if (list === undefined) members.set(key, [glyphId])
				else list.push(glyphId)
			}
			for (const glyph of glyphs) {
				const { left, right } = glyph.kerningGroups ?? {}
				if (right !== undefined) add(`L${right}`, glyph.id)
				if (left !== undefined) add(`R${left}`, glyph.id)
			}
			const expand = (side: EditorKerningSide, position: "L" | "R") =>
				isKerningGroupRef(side)
					? (members.get(`${position}${side.slice(1)}`) ?? [])
					: groupsOf.has(side)
						? [side]
						: []
			const seen = new Set<string>()
			for (const pair of pairs)
				for (const left of expand(pair.left, "L"))
					for (const right of expand(pair.right, "R")) {
						const key = kerningPairKey(left, right)
						if (seen.has(key)) continue
						seen.add(key)
						yield [left, right] as const
					}
		},
	}
}

export interface ExpandedKerningPair {
	readonly left: GlyphId
	readonly right: GlyphId
	/** One value per requested master, in order. */
	readonly values: readonly number[]
}

/**
 * Glyph pairs with their kerning at each master, for glyph pairs where it
 * is not zero at every master.
 */
export function expandKerning(
	glyphs: readonly KerningGlyph[],
	pairs: readonly EditorKerningPairSource[],
	masterIds: readonly MasterId[],
): ExpandedKerningPair[] {
	const resolver = createKerningResolver(glyphs, pairs)
	const result: ExpandedKerningPair[] = []
	for (const [left, right] of resolver.coveredGlyphPairs()) {
		const values = masterIds.map(
			(masterId) => resolver.match(left, right, masterId)?.value ?? 0,
		)
		if (values.some((value) => value !== 0))
			result.push({ left, right, values })
	}
	return result
}

/** The masters and regions that per-master kerning interpolates over. */
export interface KerningVariationModel {
	/** Nondefault masters, in region order. */
	readonly masterIds: readonly MasterId[]
	readonly regions: readonly VariationRegionSource[]
	readonly scalarMatrix: MasterScalarMatrix
}

/**
 * Two glyphs' kerning at a normalized location, interpolated between the
 * masters as the built font does.
 */
export function kerningAtLocation(
	resolver: KerningResolver,
	left: GlyphId,
	right: GlyphId,
	defaultMasterId: MasterId,
	model: KerningVariationModel | undefined,
	location: NormalizedTagLocation,
): number {
	const base = resolver.match(left, right, defaultMasterId)?.value ?? 0
	if (model === undefined || model.masterIds.length === 0) return base
	const raw = model.masterIds.map(
		(masterId) => (resolver.match(left, right, masterId)?.value ?? 0) - base,
	)
	if (raw.every((delta) => delta === 0)) return base
	const deltas = solveMasterDeltaVector(model.scalarMatrix, raw)
	if (!deltas.ok) return base
	return deltas.value.reduce(
		(total, delta, index) =>
			total + delta * regionScalar(model.regions[index]!, location),
		base,
	)
}
