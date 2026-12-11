/**
 * Applies a compiled GSUB table to a glyph run the way a shaper does: the
 * enabled features' lookups in lookup-list order, each walking the run once
 * from the start, with the first matching subtable rule winning at each
 * position. It serves previews that must agree with the built font; it does
 * no positioning and knows no script-specific shaping.
 */

import type {
	GsubLookup,
	LayoutChainRule,
	LayoutTable,
	OpenTypeLayout,
} from "./layout.ts"

/** A glyph and the half-open range of source text it came from. */
export interface ShapingGlyph {
	readonly glyph: number
	readonly textStart: number
	readonly textEnd: number
	/**
	 * The GDEF class to assume when the layout has no glyph class table: 3 for
	 * a nonspacing mark, as HarfBuzz infers from the character, otherwise base.
	 */
	readonly glyphClass?: number
}

export interface GsubShapingOptions {
	/**
	 * OpenType script tag such as `latn`, or candidates in order of preference
	 * such as `["dev2", "deva"]`; defaults to `DFLT`.
	 */
	readonly script?: string | readonly string[]
	/** OpenType language tag such as `NLD`; defaults to `dflt`. */
	readonly language?: string
	/** Feature tags to apply; defaults to `DEFAULT_GSUB_FEATURES`. */
	readonly features?: ReadonlySet<string>
}

/** The substitution features shapers turn on for horizontal text. */
export const DEFAULT_GSUB_FEATURES: ReadonlySet<string> = new Set([
	"rvrn",
	"ccmp",
	"locl",
	"rlig",
	"calt",
	"clig",
	"liga",
	"rclt",
])

/** Nested lookups deeper than this stop applying, as in HarfBuzz. */
const MAX_NESTING = 64

const IGNORE_BASE_GLYPHS = 0x2
const IGNORE_LIGATURES = 0x4
const IGNORE_MARKS = 0x8
const USE_MARK_FILTERING_SET = 0x10

type PreparedLookup =
	| { readonly kind: "single"; readonly map: ReadonlyMap<number, number> }
	| {
			readonly kind: "multiple"
			readonly map: ReadonlyMap<number, readonly number[]>
	  }
	| {
			readonly kind: "ligature"
			readonly map: ReadonlyMap<
				number,
				readonly {
					readonly components: readonly number[]
					readonly glyph: number
				}[]
			>
	  }
	| {
			readonly kind: "chain"
			readonly rules: readonly {
				readonly backtrack: readonly ReadonlySet<number>[]
				readonly input: readonly ReadonlySet<number>[]
				readonly lookahead: readonly ReadonlySet<number>[]
				readonly lookups: LayoutChainRule["lookups"]
			}[]
	  }

interface Lookup {
	readonly prepared: PreparedLookup
	readonly flags: number
	readonly markFilteringSet: ReadonlySet<number> | undefined
}

function prepare(lookup: GsubLookup): PreparedLookup {
	switch (lookup.type) {
		case "single":
			return { kind: "single", map: new Map(lookup.mapping) }
		case "multiple":
			return { kind: "multiple", map: new Map(lookup.mapping) }
		case "alternate":
			// A feature turned on with the value 1 selects the first alternate.
			return {
				kind: "single",
				map: new Map(
					lookup.mapping.flatMap(([from, alternates]) =>
						alternates[0] === undefined ? [] : [[from, alternates[0]] as const],
					),
				),
			}
		case "ligature": {
			const map = new Map<
				number,
				{ readonly components: readonly number[]; readonly glyph: number }[]
			>()
			for (const ligature of lookup.ligatures) {
				const first = ligature.components[0]
				if (first === undefined) continue
				const list = map.get(first) ?? []
				list.push(ligature)
				map.set(first, list)
			}
			return { kind: "ligature", map }
		}
		case "chain":
			return {
				kind: "chain",
				rules: lookup.rules.map((rule) => ({
					backtrack: rule.backtrack.map((set) => new Set(set)),
					input: rule.input.map((set) => new Set(set)),
					lookahead: rule.lookahead.map((set) => new Set(set)),
					lookups: rule.lookups,
				})),
			}
	}
}

/**
 * Chooses the script first, as HarfBuzz does: the first requested script the
 * table has, else `DFLT`, `dflt` or `latn`. Only then is the language looked
 * up within that script, falling back to the script's own default; a script
 * with no default language system applies nothing.
 */
function languageSystem(
	gsub: LayoutTable<GsubLookup>,
	scripts: readonly string[],
	language: string,
): LayoutTable<GsubLookup>["languageSystems"][number] | undefined {
	const script = [...scripts, "DFLT", "dflt", "latn"].find((tag) =>
		gsub.languageSystems.some((system) => system.script === tag),
	)
	if (script === undefined) return undefined
	const of = (tag: string) =>
		gsub.languageSystems.find(
			(system) => system.script === script && system.language === tag,
		)
	return of(language) ?? of("dflt")
}

class GsubShaper {
	readonly #gsub: LayoutTable<GsubLookup>
	readonly #glyphClasses: ReadonlyMap<number, number> | undefined
	readonly #markFilteringSets: readonly ReadonlySet<number>[]
	readonly #lookups = new Map<number, Lookup>()

	constructor(layout: OpenTypeLayout, gsub: LayoutTable<GsubLookup>) {
		this.#gsub = gsub
		// Without a glyph class table, classes come from the characters instead.
		this.#glyphClasses =
			layout.glyphClasses === undefined || layout.glyphClasses.length === 0
				? undefined
				: new Map(
						layout.glyphClasses.map(({ glyph, glyphClass }) => [
							glyph,
							glyphClass,
						]),
					)
		this.#markFilteringSets = (layout.markFilteringSets ?? []).map(
			(set) => new Set(set),
		)
	}

	#lookup(index: number): Lookup | undefined {
		const cached = this.#lookups.get(index)
		if (cached !== undefined) return cached
		const lookup = this.#gsub.lookups[index]
		if (lookup === undefined) return undefined
		const prepared: Lookup = {
			prepared: prepare(lookup),
			flags: lookup.flags,
			markFilteringSet:
				(lookup.flags & USE_MARK_FILTERING_SET) === 0 ||
				lookup.markFilteringSet === undefined
					? undefined
					: this.#markFilteringSets[lookup.markFilteringSet],
		}
		this.#lookups.set(index, prepared)
		return prepared
	}

	#skips(item: ShapingGlyph, lookup: Lookup): boolean {
		const glyph = item.glyph
		switch (
			this.#glyphClasses === undefined
				? item.glyphClass
				: this.#glyphClasses.get(glyph)
		) {
			case 1:
				return (lookup.flags & IGNORE_BASE_GLYPHS) !== 0
			case 2:
				return (lookup.flags & IGNORE_LIGATURES) !== 0
			case 3:
				return (
					(lookup.flags & IGNORE_MARKS) !== 0 ||
					(lookup.markFilteringSet !== undefined &&
						!lookup.markFilteringSet.has(glyph))
				)
			default:
				return false
		}
	}

	#next(
		buffer: ShapingGlyph[],
		from: number,
		lookup: Lookup,
	): number | undefined {
		for (let index = from + 1; index < buffer.length; index += 1)
			if (!this.#skips(buffer[index]!, lookup)) return index
		return undefined
	}

	#previous(
		buffer: ShapingGlyph[],
		from: number,
		lookup: Lookup,
	): number | undefined {
		for (let index = from - 1; index >= 0; index -= 1)
			if (!this.#skips(buffer[index]!, lookup)) return index
		return undefined
	}

	applyEverywhere(buffer: ShapingGlyph[], lookupIndex: number): void {
		const lookup = this.#lookup(lookupIndex)
		if (lookup === undefined) return
		let index = 0
		while (index < buffer.length) {
			if (this.#skips(buffer[index]!, lookup)) {
				index += 1
				continue
			}
			index = this.#applyAt(buffer, lookup, index, 0) ?? index + 1
		}
	}

	/** Applies a lookup at one position, returning where the walk resumes. */
	#applyAt(
		buffer: ShapingGlyph[],
		lookup: Lookup,
		index: number,
		depth: number,
	): number | undefined {
		const current = buffer[index]
		if (current === undefined || depth > MAX_NESTING) return undefined
		const prepared = lookup.prepared
		switch (prepared.kind) {
			case "single": {
				const glyph = prepared.map.get(current.glyph)
				if (glyph === undefined) return undefined
				buffer[index] = { ...current, glyph }
				return index + 1
			}
			case "multiple": {
				const glyphs = prepared.map.get(current.glyph)
				if (glyphs === undefined) return undefined
				buffer.splice(
					index,
					1,
					...glyphs.map((glyph) => ({ ...current, glyph })),
				)
				return index + glyphs.length
			}
			case "ligature": {
				for (const ligature of prepared.map.get(current.glyph) ?? []) {
					const positions = [index]
					for (const component of ligature.components.slice(1)) {
						const next = this.#next(buffer, positions.at(-1)!, lookup)
						if (next === undefined || buffer[next]!.glyph !== component) break
						positions.push(next)
					}
					if (positions.length !== ligature.components.length) continue
					const last = buffer[positions.at(-1)!]!
					buffer[index] = {
						glyph: ligature.glyph,
						textStart: Math.min(current.textStart, last.textStart),
						textEnd: Math.max(current.textEnd, last.textEnd),
						...(current.glyphClass === undefined ? {} : { glyphClass: 2 }),
					}
					for (const position of positions.slice(1).reverse())
						buffer.splice(position, 1)
					return index + 1
				}
				return undefined
			}
			case "chain":
				for (const rule of prepared.rules) {
					const positions = this.#matchChain(buffer, rule, index, lookup)
					if (positions === undefined) continue
					let end = positions.at(-1)! + 1
					for (const { sequenceIndex, lookupIndex } of rule.lookups) {
						const position = positions[sequenceIndex]
						const nested = this.#lookup(lookupIndex)
						if (position === undefined || nested === undefined) continue
						const before = buffer.length
						this.#applyAt(buffer, nested, position, depth + 1)
						let delta = buffer.length - before
						if (delta === 0) continue
						end += delta
						// Later sequence indices address the input as it now is, as in
						// HarfBuzz: glyphs a lookup added take the indices after its
						// own, and the indices of glyphs it removed are dropped.
						if (delta > 0)
							positions.splice(
								sequenceIndex + 1,
								0,
								...Array.from(
									{ length: delta },
									(_, offset) => position + offset + 1,
								),
							)
						else {
							delta = Math.max(delta, sequenceIndex + 1 - positions.length)
							positions.splice(sequenceIndex + 1, -delta)
						}
						for (
							let item = sequenceIndex + 1 + Math.max(delta, 0);
							item < positions.length;
							item += 1
						)
							positions[item] = positions[item]! + delta
					}
					// A rule that removed its input resumes where the input was.
					return Math.max(end, index)
				}
				return undefined
		}
	}

	#matchChain(
		buffer: ShapingGlyph[],
		rule: Extract<PreparedLookup, { kind: "chain" }>["rules"][number],
		index: number,
		lookup: Lookup,
	): number[] | undefined {
		const positions: number[] = []
		let position: number | undefined = index
		for (const set of rule.input) {
			if (positions.length > 0)
				position = this.#next(buffer, positions.at(-1)!, lookup)
			if (position === undefined || !set.has(buffer[position]!.glyph))
				return undefined
			positions.push(position)
		}
		position = index
		for (const set of rule.backtrack.toReversed()) {
			position = this.#previous(buffer, position, lookup)
			if (position === undefined || !set.has(buffer[position]!.glyph))
				return undefined
		}
		position = positions.at(-1)
		for (const set of rule.lookahead) {
			position =
				position === undefined
					? undefined
					: this.#next(buffer, position, lookup)
			if (position === undefined || !set.has(buffer[position]!.glyph))
				return undefined
		}
		return positions
	}
}

/**
 * Substitutes a run with a layout's GSUB for one script and language, like a
 * shaper with the given features on. Glyphs keep the text range they came
 * from; a ligature spans its components' ranges.
 */
export function applyGsub(
	layout: OpenTypeLayout,
	glyphs: readonly ShapingGlyph[],
	options: GsubShapingOptions = {},
): ShapingGlyph[] {
	const buffer = glyphs.map((glyph) => ({ ...glyph }))
	const gsub = layout.gsub
	if (gsub === undefined) return buffer
	const system = languageSystem(
		gsub,
		typeof options.script === "string"
			? [options.script]
			: (options.script ?? ["DFLT"]),
		options.language ?? "dflt",
	)
	if (system === undefined) return buffer
	const enabled = options.features ?? DEFAULT_GSUB_FEATURES
	// HarfBuzz applies `rvrn` in a stage of its own before the other features;
	// within a stage, lookups run once each in lookup-list order.
	const stages = [new Set<number>(), new Set<number>()] as const
	for (const featureIndex of system.features) {
		const feature = gsub.features[featureIndex]
		if (feature !== undefined && enabled.has(feature.tag))
			for (const lookupIndex of feature.lookups)
				stages[feature.tag === "rvrn" ? 0 : 1].add(lookupIndex)
	}
	const shaper = new GsubShaper(layout, gsub)
	for (const stage of stages)
		for (const lookupIndex of [...stage].toSorted((a, b) => a - b))
			shaper.applyEverywhere(buffer, lookupIndex)
	return buffer
}
