/**
 * OpenType layout IR and its GSUB, GPOS and GDEF serializers.
 *
 * The IR is resolved: glyphs are compiled glyph IDs, lookups reference each
 * other by index, and features are already registered per language system.
 * Front ends (the feature-file compiler, anchor-generated mark positioning,
 * kerning) build it; this module only validates and encodes it.
 */

import type { VariationRegionSource } from "./model.ts"

/** A set of compiled glyph IDs; order is irrelevant and duplicates collapse. */
export type LayoutGlyphSet = readonly number[]

export interface LayoutLookupFlags {
	/** OpenType LookupFlag: low byte flags plus mark attachment type in the high byte. */
	readonly flags: number
	/** Index into `OpenTypeLayout.markFilteringSets`, required with flag 0x10. */
	readonly markFilteringSet?: number
}

export interface LayoutChainRule {
	/** Backtrack glyph sets in text order; the encoder reverses them. */
	readonly backtrack: readonly LayoutGlyphSet[]
	readonly input: readonly LayoutGlyphSet[]
	readonly lookahead: readonly LayoutGlyphSet[]
	/** Lookups applied at input positions; empty for `ignore` rules. */
	readonly lookups: readonly {
		readonly sequenceIndex: number
		readonly lookupIndex: number
	}[]
}

export type GsubLookup = LayoutLookupFlags &
	(
		| {
				readonly type: "single"
				readonly mapping: readonly (readonly [number, number])[]
		  }
		| {
				readonly type: "multiple"
				readonly mapping: readonly (readonly [number, readonly number[]])[]
		  }
		| {
				readonly type: "alternate"
				readonly mapping: readonly (readonly [number, readonly number[]])[]
		  }
		| {
				readonly type: "ligature"
				/** Tried in order for each first glyph; put longer ligatures first. */
				readonly ligatures: readonly {
					readonly components: readonly number[]
					readonly glyph: number
				}[]
		  }
		| {
				readonly type: "chain"
				/** Each rule is one subtable, so the first matching rule wins. */
				readonly rules: readonly LayoutChainRule[]
		  }
	)

/** A position; deltas, when present, align with `OpenTypeLayout.variationRegions`. */
export interface LayoutAnchor {
	readonly x: number
	readonly y: number
	readonly xDeltas?: readonly number[]
	readonly yDeltas?: readonly number[]
}

export interface LayoutMarkAttachment {
	readonly classCount: number
	readonly marks: readonly {
		readonly glyph: number
		readonly markClass: number
		readonly anchor: LayoutAnchor
	}[]
	/** Base (or mark2) glyphs with one anchor slot per mark class. */
	readonly bases: readonly {
		readonly glyph: number
		readonly anchors: readonly (LayoutAnchor | null)[]
	}[]
}

/**
 * A glyph pair's advance adjustment. Deltas, when present, align with
 * `OpenTypeLayout.variationRegions`.
 */
export interface LayoutKerningPair {
	readonly left: number
	readonly right: number
	readonly xAdvance: number
	readonly xAdvanceDeltas?: readonly number[]
}

/** An OpenType ValueRecord; omitted fields are zero. */
export interface LayoutValueRecord {
	readonly xPlacement?: number
	readonly yPlacement?: number
	readonly xAdvance?: number
	readonly yAdvance?: number
}

/** A glyph pair with a value record for either glyph, from feature code. */
export interface LayoutValuePair {
	readonly left: number
	readonly right: number
	readonly first?: LayoutValueRecord
	readonly second?: LayoutValueRecord
}

export interface LayoutLigatureAttachment {
	readonly classCount: number
	readonly marks: LayoutMarkAttachment["marks"]
	/** Each ligature has one anchor slot per mark class for every component. */
	readonly ligatures: readonly {
		readonly glyph: number
		readonly components: readonly (readonly (LayoutAnchor | null)[])[]
	}[]
}

export type GposLookup = LayoutLookupFlags &
	(
		| {
				readonly type: "single"
				readonly values: readonly {
					readonly glyph: number
					readonly value: LayoutValueRecord
				}[]
		  }
		| {
				readonly type: "pair"
				readonly pairs: readonly LayoutKerningPair[]
		  }
		| {
				readonly type: "pairValues"
				/** The first pair listed for a glyph pair wins. */
				readonly pairs: readonly LayoutValuePair[]
		  }
		| {
				readonly type: "cursive"
				readonly entries: readonly {
					readonly glyph: number
					readonly entry: LayoutAnchor | null
					readonly exit: LayoutAnchor | null
				}[]
		  }
		| ({ readonly type: "markToBase" } & LayoutMarkAttachment)
		| ({ readonly type: "markToLigature" } & LayoutLigatureAttachment)
		| ({ readonly type: "markToMark" } & LayoutMarkAttachment)
		| {
				readonly type: "chain"
				/** Each rule is one subtable, so the first matching rule wins. */
				readonly rules: readonly LayoutChainRule[]
		  }
	)

export interface LayoutFeature {
	readonly tag: string
	readonly lookups: readonly number[]
}

export interface LayoutLanguageSystem {
	/** Four-character script tag such as `latn` or `DFLT`. */
	readonly script: string
	/** Language tag such as `TRK`; `dflt` is the script's default language. */
	readonly language: string
}

export interface LayoutTable<Lookup> {
	readonly lookups: readonly Lookup[]
	readonly features: readonly LayoutFeature[]
	/** Feature indices enabled for each language system. */
	readonly languageSystems: readonly (LayoutLanguageSystem & {
		readonly features: readonly number[]
	})[]
}

export type GlyphClass = 1 | 2 | 3 | 4

export interface OpenTypeLayout {
	/** Windows English UI labels for ss01 through ss20. */
	readonly stylisticSetNames?: Readonly<Record<string, string>>
	/** Horizontal insertion points measured from the glyph origin. */
	readonly ligatureCarets?: readonly {
		readonly glyph: number
		readonly positions: readonly Pick<LayoutAnchor, "x" | "xDeltas">[]
	}[]
	readonly gsub?: LayoutTable<GsubLookup>
	readonly gpos?: LayoutTable<GposLookup>
	/**
	 * Language systems that generated features (kerning, mark positioning)
	 * register under. Defaults to DFLT/dflt.
	 */
	readonly languageSystems?: readonly LayoutLanguageSystem[]
	/** GDEF glyph classes: 1 base, 2 ligature, 3 mark, 4 component. */
	readonly glyphClasses?: readonly {
		readonly glyph: number
		readonly glyphClass: GlyphClass
	}[]
	readonly markFilteringSets?: readonly LayoutGlyphSet[]
	/** Regions that anchor deltas refer to, in delta order. */
	readonly variationRegions?: readonly VariationRegionSource[]
	/**
	 * Kerning registered as `kern`. When present it replaces the font's
	 * static kerning pairs.
	 */
	readonly kerning?: readonly LayoutKerningPair[]
}

/** Layout produced from glyph data rather than written feature code. */
export interface GeneratedLayout {
	readonly ligatureCarets?: OpenTypeLayout["ligatureCarets"]
	readonly kerning?: readonly LayoutKerningPair[]
	readonly gposFeatures?: readonly {
		readonly tag: string
		readonly lookups: readonly GposLookup[]
	}[]
	readonly glyphClasses?: OpenTypeLayout["glyphClasses"]
	readonly markFilteringSets?: readonly LayoutGlyphSet[]
	readonly variationRegions?: readonly VariationRegionSource[]
}

export const DEFAULT_LANGUAGE_SYSTEMS: readonly LayoutLanguageSystem[] =
	Object.freeze([Object.freeze({ script: "DFLT", language: "dflt" })])

/**
 * Appends lookups as one feature registered under every given language
 * system. A language system that already has a feature with this tag gets one
 * feature holding both sets of lookups instead, since shapers apply only one
 * feature per tag in a language system.
 */
export function addLayoutFeature<Lookup>(
	table: LayoutTable<Lookup> | undefined,
	tag: string,
	lookups: readonly Lookup[],
	languageSystems: readonly LayoutLanguageSystem[] = DEFAULT_LANGUAGE_SYSTEMS,
): LayoutTable<Lookup> {
	const base = table ?? { lookups: [], features: [], languageSystems: [] }
	if (lookups.length === 0) return base
	const added = lookups.map((_, index) => base.lookups.length + index)
	const features = [...base.features]
	const targets =
		languageSystems.length > 0 ? languageSystems : DEFAULT_LANGUAGE_SYSTEMS
	// One feature for systems without this tag, and one merged feature for
	// each existing same-tag feature that a target system already uses.
	let plain: number | undefined
	const merged = new Map<number, number>()
	const featureFor = (existing: number | undefined) => {
		if (existing === undefined) {
			plain ??= features.push({ tag, lookups: added }) - 1
			return plain
		}
		let index = merged.get(existing)
		if (index === undefined) {
			const combined = {
				tag,
				lookups: [...features[existing]!.lookups, ...added],
			}
			// Extend the feature itself when only target systems use it, so
			// no unused copy is left behind.
			if (
				base.languageSystems.every(
					(system) =>
						!system.features.includes(existing) ||
						targets.some(
							(target) =>
								target.script === system.script &&
								target.language === system.language,
						),
				)
			) {
				features[existing] = combined
				index = existing
			} else index = features.push(combined) - 1
			merged.set(existing, index)
		}
		return index
	}
	const systems = base.languageSystems.map((system) => ({
		...system,
		features: [...system.features],
	}))
	for (const { script, language } of targets) {
		let entry = systems.find(
			(system) => system.script === script && system.language === language,
		)
		if (entry === undefined) {
			entry = { script, language, features: [] }
			systems.push(entry)
		}
		const position = entry.features.findIndex(
			(index) => base.features[index]?.tag === tag,
		)
		if (position === -1) {
			const index = featureFor(undefined)
			if (!entry.features.includes(index)) entry.features.push(index)
		} else entry.features[position] = featureFor(entry.features[position])
	}
	return {
		lookups: [...base.lookups, ...lookups],
		features,
		languageSystems: systems,
	}
}

/** Adds anchor-generated positioning and glyph classes to compiled feature code. */
export function withGeneratedLayout(
	layout: OpenTypeLayout,
	generated: GeneratedLayout,
): OpenTypeLayout {
	const sets = [...(layout.markFilteringSets ?? [])]
	const setKeys = sets.map(glyphSetKey)
	const setIndex = (generated.markFilteringSets ?? []).map((set) => {
		const key = glyphSetKey(set)
		const existing = setKeys.indexOf(key)
		if (existing >= 0) return existing
		sets.push(set)
		setKeys.push(key)
		return sets.length - 1
	})
	let gpos = layout.gpos
	for (const feature of generated.gposFeatures ?? []) {
		gpos = addLayoutFeature(
			gpos,
			feature.tag,
			feature.lookups.map((lookup) =>
				lookup.markFilteringSet === undefined
					? lookup
					: {
							...lookup,
							markFilteringSet: setIndex[lookup.markFilteringSet] ?? -1,
						},
			),
			layout.languageSystems,
		)
	}
	return {
		...layout,
		...(gpos === undefined ? {} : { gpos }),
		...(sets.length === 0 ? {} : { markFilteringSets: sets }),
		...(generated.ligatureCarets === undefined
			? {}
			: { ligatureCarets: generated.ligatureCarets }),
		...(generated.glyphClasses === undefined
			? {}
			: { glyphClasses: generated.glyphClasses }),
		...(generated.variationRegions === undefined
			? {}
			: { variationRegions: generated.variationRegions }),
		...(generated.kerning === undefined ? {} : { kerning: generated.kerning }),
	}
}

function glyphSetKey(set: LayoutGlyphSet): string {
	return sortedUnique(set).join(",")
}

// ---------------------------------------------------------------------------
// Table packing: each table is a byte block with links to child tables.
// 16-bit children are placed depth-first right after their parent, and
// 32-bit children after the whole 16-bit tree, so extension lookups can
// move subtables out of the way when a 16-bit offset would overflow.

class OffsetOverflowError extends Error {}

class OTTable {
	readonly bytes: number[] = []
	readonly links: {
		readonly at: number
		readonly width: 2 | 4
		readonly table: OTTable
	}[] = []

	u16(value: number): this {
		if (!Number.isInteger(value) || value < 0 || value > 0xffff)
			throw new RangeError(`Layout value ${value} does not fit uint16.`)
		this.bytes.push((value >>> 8) & 0xff, value & 0xff)
		return this
	}

	i16(value: number): this {
		if (!Number.isInteger(value) || value < -0x8000 || value > 0x7fff)
			throw new RangeError(`Layout value ${value} does not fit int16.`)
		return this.u16(value & 0xffff)
	}

	u32(value: number): this {
		this.bytes.push(
			(value >>> 24) & 0xff,
			(value >>> 16) & 0xff,
			(value >>> 8) & 0xff,
			value & 0xff,
		)
		return this
	}

	tag(value: string): this {
		const padded = paddedTag(value)
		for (const character of padded) this.bytes.push(character.charCodeAt(0))
		return this
	}

	f2dot14(value: number): this {
		return this.i16(
			Math.max(-0x8000, Math.min(0x7fff, Math.round(value * 0x4000))),
		)
	}

	offset16(table: OTTable | null): this {
		if (table !== null)
			this.links.push({ at: this.bytes.length, width: 2, table })
		return this.u16(0)
	}

	offset32(table: OTTable | null): this {
		if (table !== null)
			this.links.push({ at: this.bytes.length, width: 4, table })
		return this.u32(0)
	}
}

function pack(root: OTTable): Uint8Array {
	const positions = new Map<OTTable, number>()
	const order: OTTable[] = []
	const deferred: OTTable[] = []
	let size = 0
	const visit = (table: OTTable): void => {
		if (positions.has(table)) return
		positions.set(table, size)
		order.push(table)
		size += table.bytes.length
		for (const link of table.links)
			if (link.width === 2) visit(link.table)
			else deferred.push(link.table)
	}
	visit(root)
	for (let index = 0; index < deferred.length; index += 1)
		visit(deferred[index]!)
	const bytes = new Uint8Array(size)
	for (const table of order) {
		const start = positions.get(table)!
		bytes.set(table.bytes, start)
		for (const link of table.links) {
			const offset = positions.get(link.table)! - start
			const limit = link.width === 2 ? 0xffff : 0xffff_ffff
			if (offset <= 0 || offset > limit)
				throw new OffsetOverflowError(
					`Layout offset ${offset} does not fit ${link.width * 8} bits.`,
				)
			const at = start + link.at
			if (link.width === 2) {
				bytes[at] = (offset >>> 8) & 0xff
				bytes[at + 1] = offset & 0xff
			} else {
				bytes[at] = (offset >>> 24) & 0xff
				bytes[at + 1] = (offset >>> 16) & 0xff
				bytes[at + 2] = (offset >>> 8) & 0xff
				bytes[at + 3] = offset & 0xff
			}
		}
	}
	return bytes
}

function paddedTag(value: string): string {
	if (!/^[\x20-\x7e]{1,4}$/u.test(value))
		throw new TypeError(
			`OpenType tag must be one to four ASCII characters: ${value}`,
		)
	return value.padEnd(4, " ")
}

function sortedUnique(glyphs: Iterable<number>): number[] {
	return [...new Set(glyphs)].sort((left, right) => left - right)
}

function glyphRuns(sorted: readonly number[]): [number, number][] {
	const runs: [number, number][] = []
	for (const glyph of sorted) {
		const last = runs.at(-1)
		if (last !== undefined && last[1] + 1 === glyph) last[1] = glyph
		else runs.push([glyph, glyph])
	}
	return runs
}

function coverageTable(glyphs: Iterable<number>): OTTable {
	const sorted = sortedUnique(glyphs)
	const runs = glyphRuns(sorted)
	const table = new OTTable()
	if (6 * runs.length < 2 * sorted.length) {
		table.u16(2).u16(runs.length)
		let index = 0
		for (const [start, end] of runs) {
			table.u16(start).u16(end).u16(index)
			index += end - start + 1
		}
	} else {
		table.u16(1).u16(sorted.length)
		for (const glyph of sorted) table.u16(glyph)
	}
	return table
}

function classDefTable(classes: ReadonlyMap<number, number>): OTTable {
	const entries = [...classes]
		.filter(([, glyphClass]) => glyphClass !== 0)
		.sort(([left], [right]) => left - right)
	const ranges: [number, number, number][] = []
	for (const [glyph, glyphClass] of entries) {
		const last = ranges.at(-1)
		if (last !== undefined && last[1] + 1 === glyph && last[2] === glyphClass)
			last[1] = glyph
		else ranges.push([glyph, glyph, glyphClass])
	}
	const table = new OTTable()
	const first = entries[0]?.[0] ?? 0
	const last = entries.at(-1)?.[0] ?? -1
	const format1Size = 6 + 2 * (last - first + 1)
	const format2Size = 4 + 6 * ranges.length
	if (format2Size < format1Size) {
		table.u16(2).u16(ranges.length)
		for (const [start, end, glyphClass] of ranges)
			table.u16(start).u16(end).u16(glyphClass)
	} else {
		table
			.u16(1)
			.u16(first)
			.u16(last - first + 1)
		for (let glyph = first; glyph <= last; glyph += 1)
			table.u16(classes.get(glyph) ?? 0)
	}
	return table
}

// ---------------------------------------------------------------------------
// Validation

interface LayoutContext {
	readonly featureNameIds: ReadonlyMap<string, number> | undefined
	readonly glyphCount: number
	readonly markFilteringSetCount: number
	readonly regionCount: number
}

function checkGlyph(glyph: number, context: LayoutContext, path: string): void {
	if (!Number.isInteger(glyph) || glyph < 0 || glyph >= context.glyphCount)
		throw new RangeError(`${path}: glyph ${glyph} is not a compiled glyph ID.`)
}

function checkFlags(
	lookup: LayoutLookupFlags,
	context: LayoutContext,
	path: string,
): void {
	if (
		!Number.isInteger(lookup.flags) ||
		lookup.flags < 0 ||
		lookup.flags > 0xffff
	)
		throw new RangeError(`${path}: invalid lookup flags ${lookup.flags}.`)
	if ((lookup.flags & 0x10) !== 0) {
		const set = lookup.markFilteringSet
		if (
			set === undefined ||
			!Number.isInteger(set) ||
			set < 0 ||
			set >= context.markFilteringSetCount
		)
			throw new RangeError(`${path}: missing or invalid mark filtering set.`)
	}
}

function checkTable<Lookup>(table: LayoutTable<Lookup>, path: string): void {
	for (const [index, feature] of table.features.entries()) {
		paddedTag(feature.tag)
		for (const lookup of feature.lookups)
			if (
				!Number.isInteger(lookup) ||
				lookup < 0 ||
				lookup >= table.lookups.length
			)
				throw new RangeError(
					`${path}.features[${index}]: lookup ${lookup} does not exist.`,
				)
	}
	for (const system of table.languageSystems) {
		paddedTag(system.script)
		paddedTag(system.language)
		for (const feature of system.features)
			if (
				!Number.isInteger(feature) ||
				feature < 0 ||
				feature >= table.features.length
			)
				throw new RangeError(
					`${path}: ${system.script}/${system.language} enables missing feature ${feature}.`,
				)
	}
}

// ---------------------------------------------------------------------------
// Common layout structure

function lookupTable(
	type: number,
	lookup: LayoutLookupFlags,
	subtables: readonly OTTable[],
	extensionType: number | undefined,
): OTTable {
	const table = new OTTable()
		.u16(extensionType ?? type)
		.u16(lookup.flags)
		.u16(subtables.length)
	for (const subtable of subtables)
		table.offset16(
			extensionType === undefined
				? subtable
				: new OTTable().u16(1).u16(type).offset32(subtable),
		)
	if ((lookup.flags & 0x10) !== 0) table.u16(lookup.markFilteringSet ?? 0)
	return table
}

function layoutHeader<Lookup>(
	table: LayoutTable<Lookup>,
	featureNameIds: ReadonlyMap<string, number> | undefined,
	lookups: (extension: boolean) => readonly OTTable[],
): Uint8Array {
	// FeatureList and ScriptList records must be sorted by tag.
	const order = table.features
		.map((feature, index) => ({ feature, index }))
		.sort(
			(left, right) =>
				compareTags(left.feature.tag, right.feature.tag) ||
				left.index - right.index,
		)
	const remap = new Map(order.map(({ index }, position) => [index, position]))
	const featureList = new OTTable().u16(order.length)
	for (const { feature } of order)
		featureList.tag(feature.tag).offset16(
			(() => {
				const nameId = featureNameIds?.get(feature.tag)
				const params =
					nameId === undefined ? null : new OTTable().u16(0).u16(nameId)
				const featureTable = new OTTable()
					.offset16(params)
					.u16(feature.lookups.length)
				for (const lookup of feature.lookups) featureTable.u16(lookup)
				return featureTable
			})(),
		)
	const scripts = new Map<string, Map<string, Set<number>>>()
	for (const system of table.languageSystems) {
		const script = paddedTag(system.script)
		const language =
			system.language === "dflt" ? "dflt" : paddedTag(system.language)
		const languages = scripts.get(script) ?? new Map<string, Set<number>>()
		scripts.set(script, languages)
		const features = languages.get(language) ?? new Set<number>()
		languages.set(language, features)
		for (const feature of system.features) features.add(remap.get(feature)!)
	}
	const langSys = (features: ReadonlySet<number>): OTTable => {
		const sorted = sortedUnique(features)
		const result = new OTTable().u16(0).u16(0xffff).u16(sorted.length)
		for (const feature of sorted) result.u16(feature)
		return result
	}
	const scriptList = new OTTable().u16(scripts.size)
	for (const script of [...scripts.keys()].sort(compareTags)) {
		const languages = scripts.get(script)!
		const scriptTable = new OTTable()
		const defaultLanguage = languages.get("dflt")
		scriptTable.offset16(
			defaultLanguage === undefined ? null : langSys(defaultLanguage),
		)
		const others = [...languages.keys()]
			.filter((language) => language !== "dflt")
			.sort(compareTags)
		scriptTable.u16(others.length)
		for (const language of others)
			scriptTable.tag(language).offset16(langSys(languages.get(language)!))
		scriptList.tag(script).offset16(scriptTable)
	}
	const build = (extension: boolean): Uint8Array => {
		const lookupList = new OTTable()
		const built = lookups(extension)
		lookupList.u16(built.length)
		for (const lookup of built) lookupList.offset16(lookup)
		return pack(
			new OTTable()
				.u16(1)
				.u16(0)
				.offset16(scriptList)
				.offset16(featureList)
				.offset16(lookupList),
		)
	}
	try {
		return build(false)
	} catch (error) {
		if (error instanceof OffsetOverflowError) return build(true)
		throw error
	}
}

function compareTags(left: string, right: string): number {
	const a = paddedTag(left)
	const b = paddedTag(right)
	return a < b ? -1 : a > b ? 1 : 0
}

// ---------------------------------------------------------------------------
// GSUB

function singleSubtable(
	mapping: readonly (readonly [number, number])[],
): OTTable {
	const entries = uniqueByInput(mapping)
	const coverage = coverageTable(entries.map(([input]) => input))
	const deltas = entries.map(
		([input, output]) => (output - input + 0x10000) % 0x10000,
	)
	if (entries.length > 0 && deltas.every((delta) => delta === deltas[0]))
		return new OTTable().u16(1).offset16(coverage).u16(deltas[0]!)
	const table = new OTTable().u16(2).offset16(coverage).u16(entries.length)
	for (const [, output] of entries) table.u16(output)
	return table
}

function sequenceSubtable(
	mapping: readonly (readonly [number, readonly number[]])[],
): OTTable {
	const entries = uniqueByInput(mapping)
	const table = new OTTable()
		.u16(1)
		.offset16(coverageTable(entries.map(([input]) => input)))
		.u16(entries.length)
	for (const [, outputs] of entries) {
		const sequence = new OTTable().u16(outputs.length)
		for (const output of outputs) sequence.u16(output)
		table.offset16(sequence)
	}
	return table
}

function uniqueByInput<Output>(
	mapping: readonly (readonly [number, Output])[],
): (readonly [number, Output])[] {
	const seen = new Set<number>()
	for (const [input] of mapping) {
		if (seen.has(input))
			throw new RangeError(`A substitution lookup maps glyph ${input} twice.`)
		seen.add(input)
	}
	return [...mapping].sort(([left], [right]) => left - right)
}

function ligatureSubtable(
	ligatures: readonly {
		readonly components: readonly number[]
		readonly glyph: number
	}[],
): OTTable {
	const sets = new Map<number, (typeof ligatures)[number][]>()
	for (const ligature of ligatures) {
		const first = ligature.components[0]!
		const set = sets.get(first) ?? []
		set.push(ligature)
		sets.set(first, set)
	}
	const firsts = sortedUnique(sets.keys())
	const table = new OTTable()
		.u16(1)
		.offset16(coverageTable(firsts))
		.u16(firsts.length)
	for (const first of firsts) {
		const members = sets.get(first)!
		const set = new OTTable().u16(members.length)
		for (const ligature of members) {
			const entry = new OTTable()
				.u16(ligature.glyph)
				.u16(ligature.components.length)
			for (const component of ligature.components.slice(1)) entry.u16(component)
			set.offset16(entry)
		}
		table.offset16(set)
	}
	return table
}

function chainSubtable(rule: LayoutChainRule): OTTable {
	const table = new OTTable().u16(3).u16(rule.backtrack.length)
	for (const set of rule.backtrack.toReversed())
		table.offset16(coverageTable(set))
	table.u16(rule.input.length)
	for (const set of rule.input) table.offset16(coverageTable(set))
	table.u16(rule.lookahead.length)
	for (const set of rule.lookahead) table.offset16(coverageTable(set))
	table.u16(rule.lookups.length)
	for (const lookup of rule.lookups)
		table.u16(lookup.sequenceIndex).u16(lookup.lookupIndex)
	return table
}

function checkGsubLookup(
	lookup: GsubLookup,
	index: number,
	lookupCount: number,
	context: LayoutContext,
): void {
	const path = `GSUB.lookups[${index}]`
	checkFlags(lookup, context, path)
	const glyph = (value: number) => checkGlyph(value, context, path)
	switch (lookup.type) {
		case "single":
			for (const [input, output] of lookup.mapping) {
				glyph(input)
				glyph(output)
			}
			break
		case "multiple":
		case "alternate":
			for (const [input, outputs] of lookup.mapping) {
				glyph(input)
				if (lookup.type === "alternate" && outputs.length === 0)
					throw new RangeError(`${path}: glyph ${input} has no alternates.`)
				outputs.forEach(glyph)
			}
			break
		case "ligature":
			for (const ligature of lookup.ligatures) {
				if (ligature.components.length === 0)
					throw new RangeError(`${path}: a ligature has no components.`)
				ligature.components.forEach(glyph)
				glyph(ligature.glyph)
			}
			break
		case "chain":
			checkChainRules(lookup.rules, lookupCount, context, path)
			break
	}
}

function checkChainRules(
	rules: readonly LayoutChainRule[],
	lookupCount: number,
	context: LayoutContext,
	path: string,
): void {
	const glyph = (value: number) => checkGlyph(value, context, path)
	for (const rule of rules) {
		if (rule.input.length === 0)
			throw new RangeError(`${path}: a contextual rule has no input.`)
		for (const set of [...rule.backtrack, ...rule.input, ...rule.lookahead])
			set.forEach(glyph)
		for (const reference of rule.lookups) {
			if (
				!Number.isInteger(reference.sequenceIndex) ||
				reference.sequenceIndex < 0 ||
				reference.sequenceIndex >= rule.input.length
			)
				throw new RangeError(`${path}: invalid sequence index.`)
			if (
				!Number.isInteger(reference.lookupIndex) ||
				reference.lookupIndex < 0 ||
				reference.lookupIndex >= lookupCount
			)
				throw new RangeError(
					`${path}: lookup ${reference.lookupIndex} does not exist.`,
				)
		}
	}
}

function serializeGsubTable(
	table: LayoutTable<GsubLookup>,
	context: LayoutContext,
): Uint8Array {
	checkTable(table, "GSUB")
	table.lookups.forEach((lookup, index) =>
		checkGsubLookup(lookup, index, table.lookups.length, context),
	)
	return layoutHeader(table, context.featureNameIds, (extension) =>
		table.lookups.map((lookup) => {
			const ext = extension ? 7 : undefined
			switch (lookup.type) {
				case "single":
					return lookupTable(1, lookup, [singleSubtable(lookup.mapping)], ext)
				case "multiple":
					return lookupTable(2, lookup, [sequenceSubtable(lookup.mapping)], ext)
				case "alternate":
					return lookupTable(3, lookup, [sequenceSubtable(lookup.mapping)], ext)
				case "ligature":
					return lookupTable(
						4,
						lookup,
						[ligatureSubtable(lookup.ligatures)],
						ext,
					)
				case "chain":
					return lookupTable(6, lookup, lookup.rules.map(chainSubtable), ext)
			}
		}),
	)
}

// ---------------------------------------------------------------------------
// GPOS and the variation store shared with GDEF

class ItemVariationStoreBuilder {
	readonly #rows = new Map<string, { outer: number; inner: number }>()
	readonly data: number[][][] = []
	readonly regionCount: number

	readonly scalars: readonly number[] | undefined
	constructor(regionCount: number, scalars?: readonly number[]) {
		this.scalars = scalars
		this.regionCount = regionCount
	}

	value(base: number, deltas?: readonly number[]) {
		const scalars = this.scalars
		const result =
			Math.round(base) +
			(scalars && deltas
				? Math.round(
						deltas.reduce((n, d, i) => n + Math.round(d) * scalars[i]!, 0),
					)
				: 0)
		if (result < -32768 || result > 32767)
			throw new RangeError("Position outside signed 16-bit range.")
		return result
	}
	add(deltas: readonly number[]): { outer: number; inner: number } {
		if (deltas.length !== this.regionCount)
			throw new RangeError(
				`Anchor deltas have ${deltas.length} values for ${this.regionCount} variation regions.`,
			)
		const rounded = deltas.map((delta) => Math.round(delta))
		const key = rounded.join(",")
		const existing = this.#rows.get(key)
		if (existing !== undefined) return existing
		let current = this.data.at(-1)
		if (current === undefined || current.length >= 0xffff) {
			current = []
			this.data.push(current)
		}
		current.push(rounded)
		const index = { outer: this.data.length - 1, inner: current.length - 1 }
		this.#rows.set(key, index)
		return index
	}

	table(
		regions: readonly VariationRegionSource[],
		axes: readonly { readonly tag: string }[],
	): OTTable {
		const regionList = new OTTable().u16(axes.length).u16(regions.length)
		for (const region of regions)
			for (const axis of axes) {
				const peak = region.peak[axis.tag] ?? 0
				regionList
					.f2dot14(region.start?.[axis.tag] ?? Math.min(0, peak))
					.f2dot14(peak)
					.f2dot14(region.end?.[axis.tag] ?? Math.max(0, peak))
			}
		const store = new OTTable()
			.u16(1)
			.offset32(regionList)
			.u16(this.data.length)
		for (const rows of this.data) {
			const data = new OTTable()
				.u16(rows.length)
				.u16(this.regionCount)
				.u16(this.regionCount)
			for (let region = 0; region < this.regionCount; region += 1)
				data.u16(region)
			for (const row of rows) for (const delta of row) data.i16(delta)
			store.offset32(data)
		}
		return store
	}
}

function variationIndex(
	store: ItemVariationStoreBuilder,
	deltas: readonly number[] | undefined,
): OTTable | null {
	if (
		store.scalars !== undefined ||
		deltas === undefined ||
		deltas.every((delta) => Math.round(delta) === 0)
	)
		return null
	const { outer, inner } = store.add(deltas)
	return new OTTable().u16(outer).u16(inner).u16(0x8000)
}

function anchorTable(
	anchor: LayoutAnchor,
	store: ItemVariationStoreBuilder,
): OTTable {
	const x = store.value(anchor.x, anchor.xDeltas)
	const y = store.value(anchor.y, anchor.yDeltas)
	const xDevice = variationIndex(store, anchor.xDeltas)
	const yDevice = variationIndex(store, anchor.yDeltas)
	if (xDevice === null && yDevice === null)
		return new OTTable().u16(1).i16(x).i16(y)
	return new OTTable().u16(3).i16(x).i16(y).offset16(xDevice).offset16(yDevice)
}

function markAttachmentSubtable(
	attachment: LayoutMarkAttachment,
	store: ItemVariationStoreBuilder,
): OTTable {
	const marks = [...attachment.marks].sort(
		(left, right) => left.glyph - right.glyph,
	)
	const bases = [...attachment.bases].sort(
		(left, right) => left.glyph - right.glyph,
	)
	const markArray = new OTTable().u16(marks.length)
	for (const mark of marks)
		markArray.u16(mark.markClass).offset16(anchorTable(mark.anchor, store))
	const baseArray = new OTTable().u16(bases.length)
	for (const base of bases)
		for (let markClass = 0; markClass < attachment.classCount; markClass += 1) {
			const anchor = base.anchors[markClass] ?? null
			baseArray.offset16(anchor === null ? null : anchorTable(anchor, store))
		}
	return new OTTable()
		.u16(1)
		.offset16(coverageTable(marks.map((mark) => mark.glyph)))
		.offset16(coverageTable(bases.map((base) => base.glyph)))
		.u16(attachment.classCount)
		.offset16(markArray)
		.offset16(baseArray)
}

const VALUE_FIELDS = [
	["xPlacement", 0x1],
	["yPlacement", 0x2],
	["xAdvance", 0x4],
	["yAdvance", 0x8],
] as const

/** The ValueFormat covering every nonzero field of the given records. */
function valueFormat(records: Iterable<LayoutValueRecord | undefined>): number {
	let format = 0
	for (const record of records)
		if (record !== undefined)
			for (const [field, bit] of VALUE_FIELDS)
				if (Math.round(record[field] ?? 0) !== 0) format |= bit
	return format
}

function writeValue(
	table: OTTable,
	record: LayoutValueRecord | undefined,
	format: number,
): void {
	for (const [field, bit] of VALUE_FIELDS)
		if ((format & bit) !== 0) table.i16(Math.round(record?.[field] ?? 0))
}

function valueSize(format: number): number {
	let size = 0
	for (const [, bit] of VALUE_FIELDS) if ((format & bit) !== 0) size += 2
	return size
}

/** SinglePos format 2 over every glyph, sharing one ValueFormat. */
function singlePositionSubtable(
	values: readonly {
		readonly glyph: number
		readonly value: LayoutValueRecord
	}[],
): OTTable {
	const byGlyph = new Map<number, LayoutValueRecord>()
	for (const { glyph, value } of values)
		if (!byGlyph.has(glyph)) byGlyph.set(glyph, value)
	const glyphs = sortedUnique(byGlyph.keys())
	const format = valueFormat(byGlyph.values())
	const table = new OTTable()
		.u16(2)
		.offset16(coverageTable(glyphs))
		.u16(format)
		.u16(glyphs.length)
	for (const glyph of glyphs) writeValue(table, byGlyph.get(glyph), format)
	return table
}

/** PairPos format 1 subtables for feature-code pairs; the first pair listed wins. */
function pairValueSubtables(pairs: readonly LayoutValuePair[]): OTTable[] {
	const grouped = new Map<number, Map<number, LayoutValuePair>>()
	for (const pair of pairs) {
		const group = grouped.get(pair.left) ?? new Map<number, LayoutValuePair>()
		if (!group.has(pair.right)) group.set(pair.right, pair)
		grouped.set(pair.left, group)
	}
	const format1 = valueFormat(pairs.map((pair) => pair.first))
	const format2 = valueFormat(pairs.map((pair) => pair.second))
	const record = 2 + valueSize(format1) + valueSize(format2)
	const chunks: number[][] = []
	let chunk: number[] = []
	let size = 0
	for (const left of sortedUnique(grouped.keys())) {
		const cost = 6 + grouped.get(left)!.size * record
		if (chunk.length > 0 && size + cost > PAIR_SUBTABLE_BUDGET) {
			chunks.push(chunk)
			chunk = []
			size = 0
		}
		chunk.push(left)
		size += cost
	}
	if (chunk.length > 0) chunks.push(chunk)
	return chunks.map((lefts) => {
		const table = new OTTable()
			.u16(1)
			.offset16(coverageTable(lefts))
			.u16(format1)
			.u16(format2)
			.u16(lefts.length)
		for (const left of lefts) {
			const group = grouped.get(left)!
			const set = new OTTable().u16(group.size)
			for (const right of sortedUnique(group.keys())) {
				const pair = group.get(right)!
				set.u16(right)
				writeValue(set, pair.first, format1)
				writeValue(set, pair.second, format2)
			}
			table.offset16(set)
		}
		return table
	})
}

function cursiveSubtable(
	entries: (GposLookup & { type: "cursive" })["entries"],
	store: ItemVariationStoreBuilder,
): OTTable {
	const sorted = [...entries].sort((left, right) => left.glyph - right.glyph)
	const table = new OTTable()
		.u16(1)
		.offset16(coverageTable(sorted.map((entry) => entry.glyph)))
		.u16(sorted.length)
	for (const entry of sorted)
		table
			.offset16(entry.entry === null ? null : anchorTable(entry.entry, store))
			.offset16(entry.exit === null ? null : anchorTable(entry.exit, store))
	return table
}

function ligatureAttachmentSubtable(
	attachment: LayoutLigatureAttachment,
	store: ItemVariationStoreBuilder,
): OTTable {
	const marks = [...attachment.marks].sort(
		(left, right) => left.glyph - right.glyph,
	)
	const ligatures = [...attachment.ligatures].sort(
		(left, right) => left.glyph - right.glyph,
	)
	const markArray = new OTTable().u16(marks.length)
	for (const mark of marks)
		markArray.u16(mark.markClass).offset16(anchorTable(mark.anchor, store))
	const ligatureArray = new OTTable().u16(ligatures.length)
	for (const ligature of ligatures) {
		const attach = new OTTable().u16(ligature.components.length)
		for (const component of ligature.components)
			for (
				let markClass = 0;
				markClass < attachment.classCount;
				markClass += 1
			) {
				const anchor = component[markClass] ?? null
				attach.offset16(anchor === null ? null : anchorTable(anchor, store))
			}
		ligatureArray.offset16(attach)
	}
	return new OTTable()
		.u16(1)
		.offset16(coverageTable(marks.map((mark) => mark.glyph)))
		.offset16(coverageTable(ligatures.map((ligature) => ligature.glyph)))
		.u16(attachment.classCount)
		.offset16(markArray)
		.offset16(ligatureArray)
}

/** Keeps each subtable's 16-bit offsets in range. */
const PAIR_SUBTABLE_BUDGET = 48_000

/**
 * PairPos format 1 subtables, split by first glyph so each stays small.
 * Pairs with deltas carry an XAdvDevice VariationIndex table. Its offset
 * counts from the PairSet, as HarfBuzz and fontTools read it.
 */
function pairSubtables(
	pairs: readonly LayoutKerningPair[],
	store: ItemVariationStoreBuilder,
): OTTable[] {
	const grouped = new Map<number, Map<number, LayoutKerningPair>>()
	for (const pair of pairs) {
		const group = grouped.get(pair.left) ?? new Map<number, LayoutKerningPair>()
		group.set(pair.right, pair)
		grouped.set(pair.left, group)
	}
	const varies = (pair: LayoutKerningPair) =>
		store.scalars === undefined &&
		pair.xAdvanceDeltas?.some((delta) => Math.round(delta) !== 0) === true
	const chunks: number[][] = []
	let chunk: number[] = []
	let size = 0
	for (const left of sortedUnique(grouped.keys())) {
		const group = [...grouped.get(left)!.values()]
		const cost =
			6 + group.reduce((total, pair) => total + (varies(pair) ? 12 : 4), 0)
		if (chunk.length > 0 && size + cost > PAIR_SUBTABLE_BUDGET) {
			chunks.push(chunk)
			chunk = []
			size = 0
		}
		chunk.push(left)
		size += cost
	}
	if (chunk.length > 0) chunks.push(chunk)
	return chunks.map((lefts) => {
		const withDevices = lefts.some((left) =>
			[...grouped.get(left)!.values()].some(varies),
		)
		const table = new OTTable()
			.u16(1)
			.offset16(coverageTable(lefts))
			.u16(withDevices ? 0x0044 : 0x0004)
			.u16(0)
			.u16(lefts.length)
		for (const left of lefts) {
			const group = grouped.get(left)!
			const set = new OTTable().u16(group.size)
			for (const right of sortedUnique(group.keys())) {
				const pair = group.get(right)!
				set.u16(right).i16(store.value(pair.xAdvance, pair.xAdvanceDeltas))
				if (!withDevices) continue
				if (!varies(pair)) {
					set.u16(0)
					continue
				}
				const { outer, inner } = store.add(pair.xAdvanceDeltas!)
				set.offset16(new OTTable().u16(outer).u16(inner).u16(0x8000))
			}
			table.offset16(set)
		}
		return table
	})
}

function checkGposLookup(
	lookup: GposLookup,
	index: number,
	lookupCount: number,
	context: LayoutContext,
): void {
	const path = `GPOS.lookups[${index}]`
	checkFlags(lookup, context, path)
	const glyph = (value: number) => checkGlyph(value, context, path)
	const deltas = (anchor: LayoutAnchor | null) => {
		if (anchor === null) return
		for (const values of [anchor.xDeltas, anchor.yDeltas])
			if (values !== undefined && values.length !== context.regionCount)
				throw new RangeError(
					`${path}: anchor deltas do not match the variation regions.`,
				)
	}
	const unique = (glyphs: readonly number[], role: string) => {
		const seen = new Set<number>()
		for (const value of glyphs) {
			glyph(value)
			if (seen.has(value))
				throw new RangeError(`${path}: ${role} glyph ${value} appears twice.`)
			seen.add(value)
		}
	}
	const marks = (list: LayoutMarkAttachment["marks"], classCount: number) => {
		unique(
			list.map((mark) => mark.glyph),
			"mark",
		)
		for (const mark of list) {
			if (
				!Number.isInteger(mark.markClass) ||
				mark.markClass < 0 ||
				mark.markClass >= classCount
			)
				throw new RangeError(`${path}: invalid mark class ${mark.markClass}.`)
			deltas(mark.anchor)
		}
	}
	switch (lookup.type) {
		case "single":
			for (const value of lookup.values) glyph(value.glyph)
			return
		case "pair":
			for (const pair of lookup.pairs) {
				glyph(pair.left)
				glyph(pair.right)
				if (
					pair.xAdvanceDeltas !== undefined &&
					pair.xAdvanceDeltas.length !== context.regionCount
				)
					throw new RangeError(
						`${path}: kerning deltas do not match the variation regions.`,
					)
			}
			return
		case "pairValues":
			for (const pair of lookup.pairs) {
				glyph(pair.left)
				glyph(pair.right)
			}
			return
		case "cursive":
			unique(
				lookup.entries.map((entry) => entry.glyph),
				"cursive",
			)
			for (const entry of lookup.entries) {
				deltas(entry.entry)
				deltas(entry.exit)
			}
			return
		case "markToBase":
		case "markToMark":
			marks(lookup.marks, lookup.classCount)
			unique(
				lookup.bases.map((base) => base.glyph),
				"base",
			)
			for (const base of lookup.bases) base.anchors.forEach(deltas)
			return
		case "markToLigature":
			marks(lookup.marks, lookup.classCount)
			unique(
				lookup.ligatures.map((ligature) => ligature.glyph),
				"ligature",
			)
			for (const ligature of lookup.ligatures) {
				if (ligature.components.length === 0)
					throw new RangeError(`${path}: a ligature has no components.`)
				for (const component of ligature.components) component.forEach(deltas)
			}
			return
		case "chain":
			checkChainRules(lookup.rules, lookupCount, context, path)
	}
}

function serializeGposTable(
	table: LayoutTable<GposLookup>,
	context: LayoutContext,
	store: ItemVariationStoreBuilder,
): Uint8Array {
	checkTable(table, "GPOS")
	table.lookups.forEach((lookup, index) =>
		checkGposLookup(lookup, index, table.lookups.length, context),
	)
	return layoutHeader(table, context.featureNameIds, (extension) =>
		table.lookups.map((lookup) => {
			const ext = extension ? 9 : undefined
			switch (lookup.type) {
				case "single":
					return lookupTable(
						1,
						lookup,
						[singlePositionSubtable(lookup.values)],
						ext,
					)
				case "pair":
					return lookupTable(2, lookup, pairSubtables(lookup.pairs, store), ext)
				case "pairValues":
					return lookupTable(2, lookup, pairValueSubtables(lookup.pairs), ext)
				case "cursive":
					return lookupTable(
						3,
						lookup,
						[cursiveSubtable(lookup.entries, store)],
						ext,
					)
				case "markToBase":
					return lookupTable(
						4,
						lookup,
						[markAttachmentSubtable(lookup, store)],
						ext,
					)
				case "markToLigature":
					return lookupTable(
						5,
						lookup,
						[ligatureAttachmentSubtable(lookup, store)],
						ext,
					)
				case "markToMark":
					return lookupTable(
						6,
						lookup,
						[markAttachmentSubtable(lookup, store)],
						ext,
					)
				case "chain":
					return lookupTable(8, lookup, lookup.rules.map(chainSubtable), ext)
			}
		}),
	)
}

// ---------------------------------------------------------------------------
// GDEF

function ligatureCaretList(
	layout: OpenTypeLayout,
	context: LayoutContext,
	store: ItemVariationStoreBuilder,
) {
	const entries = [...(layout.ligatureCarets ?? [])].sort(
		(a, b) => a.glyph - b.glyph,
	)
	if (!entries.length) return null
	const result = new OTTable()
		.offset16(coverageTable(entries.map((e) => e.glyph)))
		.u16(entries.length)
	for (const [i, { glyph, positions }] of entries.entries()) {
		checkGlyph(glyph, context, "GDEF.ligatureCarets")
		if (!positions.length || entries[i - 1]?.glyph === glyph)
			throw new RangeError("Expected one non-empty caret list per ligature.")
		const ligature = new OTTable().u16(positions.length)
		const resolved = positions
			.map(({ x, xDeltas }) => {
				if (xDeltas && xDeltas.length !== context.regionCount)
					throw new RangeError(
						"Caret deltas do not match the variation regions.",
					)
				return { coordinate: store.value(x, xDeltas), xDeltas }
			})
			.sort((a, b) => a.coordinate - b.coordinate)
		for (const [index, { coordinate, xDeltas }] of resolved.entries()) {
			if (resolved[index - 1]?.coordinate === coordinate)
				throw new RangeError("Duplicate ligature caret position.")
			const device = variationIndex(store, xDeltas)
			const caret = new OTTable().u16(device ? 3 : 1).i16(coordinate)
			if (device) caret.offset16(device)
			ligature.offset16(caret)
		}
		result.offset16(ligature)
	}
	return result
}

function serializeGdefTable(
	layout: OpenTypeLayout,
	context: LayoutContext,
	store: ItemVariationStoreBuilder,
	axes: readonly { readonly tag: string }[],
): Uint8Array | undefined {
	const classes = new Map<number, number>()
	for (const entry of layout.glyphClasses ?? []) {
		checkGlyph(entry.glyph, context, "GDEF.glyphClasses")
		if (![1, 2, 3, 4].includes(entry.glyphClass))
			throw new RangeError(`GDEF glyph class ${entry.glyphClass} is invalid.`)
		classes.set(entry.glyph, entry.glyphClass)
	}
	const sets = layout.markFilteringSets ?? []
	for (const set of sets)
		for (const glyph of set)
			checkGlyph(glyph, context, "GDEF.markFilteringSets")
	const carets = ligatureCaretList(layout, context, store)
	const hasStore = store.data.length > 0
	if (classes.size === 0 && sets.length === 0 && !carets && !hasStore)
		return undefined
	const minor = hasStore ? 3 : sets.length > 0 ? 2 : 0
	const header = new OTTable()
		.u16(1)
		.u16(minor)
		.offset16(classes.size === 0 ? null : classDefTable(classes))
		.offset16(null)
		.offset16(carets)
		.offset16(null)
	if (minor >= 2) {
		let markSets: OTTable | null = null
		if (sets.length > 0) {
			markSets = new OTTable().u16(1).u16(sets.length)
			for (const set of sets) markSets.offset32(coverageTable(set))
		}
		header.offset16(markSets)
	}
	if (minor >= 3)
		header.offset32(store.table(layout.variationRegions ?? [], axes))
	return pack(header)
}

// ---------------------------------------------------------------------------

export interface SerializedLayout {
	readonly GDEF?: Uint8Array
	readonly GPOS?: Uint8Array
	readonly GSUB?: Uint8Array
}

export interface SerializeLayoutContext {
	/** Name IDs allocated by the surrounding SFNT writer. */
	readonly featureNameIds?: ReadonlyMap<string, number>
	/** For a static cut, fold each region into its anchor or pair value. */
	readonly regionScalars?: readonly number[]
	readonly glyphCount: number
	readonly axes: readonly { readonly tag: string }[]
	/** Kerning pairs, registered as `kern` under the layout's language systems. */
	readonly kerning?: readonly {
		readonly left: number
		readonly right: number
		readonly value: number
	}[]
}

/** Encodes GSUB, GPOS and GDEF for a resolved layout. */
export function serializeLayout(
	layout: OpenTypeLayout,
	context: SerializeLayoutContext,
): SerializedLayout {
	const regionCount = layout.variationRegions?.length ?? 0
	const validation: LayoutContext = {
		featureNameIds: context.featureNameIds,
		glyphCount: context.glyphCount,
		markFilteringSetCount: layout.markFilteringSets?.length ?? 0,
		regionCount,
	}
	if (context.regionScalars && context.regionScalars.length !== regionCount)
		throw new RangeError("Wrong number of layout scalars.")
	const store = new ItemVariationStoreBuilder(
		regionCount,
		context.regionScalars,
	)
	let gpos = layout.gpos
	const kerning: readonly LayoutKerningPair[] =
		layout.kerning ??
		(context.kerning ?? []).map((pair) => ({
			left: pair.left,
			right: pair.right,
			xAdvance: pair.value,
		}))
	if (kerning.length > 0)
		gpos = addLayoutFeature(
			gpos,
			"kern",
			[{ type: "pair", flags: 0, pairs: kerning }],
			layout.languageSystems,
		)
	const result: { GDEF?: Uint8Array; GPOS?: Uint8Array; GSUB?: Uint8Array } = {}
	if (layout.gsub !== undefined && layout.gsub.lookups.length > 0)
		result.GSUB = serializeGsubTable(layout.gsub, validation)
	if (gpos !== undefined && gpos.lookups.length > 0)
		result.GPOS = serializeGposTable(gpos, validation, store)
	const gdef = serializeGdefTable(layout, validation, store, context.axes)
	if (gdef !== undefined) result.GDEF = gdef
	return result
}

/**
 * Renumbers a layout's glyphs, as when a source's glyph order becomes a
 * compiled one that leaves glyphs out. References to a glyph `glyphOf` maps
 * to `undefined` are dropped: from glyph sets and mappings, and whole
 * ligatures, pairs and chain rules that need it.
 */
export function remapLayoutGlyphs(
	layout: OpenTypeLayout,
	glyphOf: (glyph: number) => number | undefined,
): OpenTypeLayout {
	const set = (glyphs: LayoutGlyphSet): number[] =>
		glyphs.flatMap((glyph) => {
			const mapped = glyphOf(glyph)
			return mapped === undefined ? [] : [mapped]
		})
	const all = (glyphs: readonly number[]): number[] | undefined => {
		const mapped = set(glyphs)
		return mapped.length === glyphs.length ? mapped : undefined
	}
	const rules = (chainRules: readonly LayoutChainRule[]): LayoutChainRule[] =>
		chainRules.flatMap((rule) => {
			const backtrack = rule.backtrack.map(set)
			const input = rule.input.map(set)
			const lookahead = rule.lookahead.map(set)
			return [...backtrack, ...input, ...lookahead].some(
				(glyphs) => glyphs.length === 0,
			)
				? []
				: [{ ...rule, backtrack, input, lookahead }]
		})
	const withGlyph = <Entry extends { readonly glyph: number }>(
		entries: readonly Entry[],
	): Entry[] =>
		entries.flatMap((entry) => {
			const glyph = glyphOf(entry.glyph)
			return glyph === undefined ? [] : [{ ...entry, glyph }]
		})
	const pairs = <
		Pair extends { readonly left: number; readonly right: number },
	>(
		entries: readonly Pair[],
	): Pair[] =>
		entries.flatMap((pair) => {
			const left = glyphOf(pair.left)
			const right = glyphOf(pair.right)
			return left === undefined || right === undefined
				? []
				: [{ ...pair, left, right }]
		})
	const gsubLookup = (lookup: GsubLookup): GsubLookup => {
		switch (lookup.type) {
			case "single":
				return {
					...lookup,
					mapping: lookup.mapping.flatMap(([from, to]) => {
						const glyphs = all([from, to])
						return glyphs === undefined
							? []
							: [[glyphs[0]!, glyphs[1]!] as const]
					}),
				}
			case "multiple":
				return {
					...lookup,
					mapping: lookup.mapping.flatMap(([from, to]) => {
						const glyph = glyphOf(from)
						const glyphs = all(to)
						return glyph === undefined || glyphs === undefined
							? []
							: [[glyph, glyphs] as const]
					}),
				}
			case "alternate":
				return {
					...lookup,
					mapping: lookup.mapping.flatMap(([from, alternates]) => {
						const glyph = glyphOf(from)
						const glyphs = set(alternates)
						return glyph === undefined || glyphs.length === 0
							? []
							: [[glyph, glyphs] as const]
					}),
				}
			case "ligature":
				return {
					...lookup,
					ligatures: lookup.ligatures.flatMap((ligature) => {
						const glyph = glyphOf(ligature.glyph)
						const components = all(ligature.components)
						return glyph === undefined || components === undefined
							? []
							: [{ components, glyph }]
					}),
				}
			case "chain":
				return { ...lookup, rules: rules(lookup.rules) }
		}
	}
	const marks = (attachment: LayoutMarkAttachment["marks"]) =>
		withGlyph(attachment)
	const gposLookup = (lookup: GposLookup): GposLookup => {
		switch (lookup.type) {
			case "single":
				return { ...lookup, values: withGlyph(lookup.values) }
			case "pair":
				return { ...lookup, pairs: pairs(lookup.pairs) }
			case "pairValues":
				return { ...lookup, pairs: pairs(lookup.pairs) }
			case "cursive":
				return { ...lookup, entries: withGlyph(lookup.entries) }
			case "markToBase":
			case "markToMark":
				return {
					...lookup,
					marks: marks(lookup.marks),
					bases: withGlyph(lookup.bases),
				}
			case "markToLigature":
				return {
					...lookup,
					marks: marks(lookup.marks),
					ligatures: withGlyph(lookup.ligatures),
				}
			case "chain":
				return { ...lookup, rules: rules(lookup.rules) }
		}
	}
	return {
		...layout,
		...(layout.gsub === undefined
			? {}
			: {
					gsub: {
						...layout.gsub,
						lookups: layout.gsub.lookups.map(gsubLookup),
					},
				}),
		...(layout.gpos === undefined
			? {}
			: {
					gpos: {
						...layout.gpos,
						lookups: layout.gpos.lookups.map(gposLookup),
					},
				}),
		...(layout.ligatureCarets === undefined
			? {}
			: { ligatureCarets: withGlyph(layout.ligatureCarets) }),
		...(layout.glyphClasses === undefined
			? {}
			: { glyphClasses: withGlyph(layout.glyphClasses) }),
		...(layout.markFilteringSets === undefined
			? {}
			: { markFilteringSets: layout.markFilteringSets.map(set) }),
		...(layout.kerning === undefined ? {} : { kerning: pairs(layout.kerning) }),
	}
}
