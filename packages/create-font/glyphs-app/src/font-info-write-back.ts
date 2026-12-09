/**
 * Writes font-level edits back into the Glyphs document an import kept.
 *
 * Import derives much of the native font info from Glyphs (Windows metrics,
 * name records, style classes), so export compares each native field with
 * its value at import and writes only fields that changed, through the
 * Glyphs key they came from. Changed fields with no Glyphs counterpart are
 * reported, and the document keeps Glyphs' values for them.
 */

import {
	designToUser,
	fontRevisionOf,
	legacyFontNames,
	parseFontVersion,
	type EditorAxisSource,
	type EditorFontSource,
	type EditorInstanceSource,
	type EditorMasterSource,
	type MasterId,
} from "@create-font/states"

import { canonicalJson } from "./canonical-json.ts"
import {
	plistDictionary,
	plistList,
	plistNumber,
	plistString,
	type GlyphsPlistDictionary,
	type GlyphsPlistEntry,
	type GlyphsPlistNode,
} from "./glyphs-plist.ts"
import { postScriptFamilyName } from "./postscript-names.ts"

/** Native font-level data as imported, compared field by field on export. */
export type ImportedFontInfo = Pick<
	EditorFontSource,
	| "metadata"
	| "names"
	| "metrics"
	| "style"
	| "axes"
	| "masters"
	| "defaultMasterId"
	| "instances"
	| "version"
>

/**
 * The root userData key holding create-font settings that Glyphs has no field
 * for: the font's semantic version and whether it goes in the family name.
 */
export const CREATE_FONT_USER_DATA_KEY = "create-font"

export function importedFontInfo(source: EditorFontSource): ImportedFontInfo {
	return {
		...(source.version === undefined ? {} : { version: source.version }),
		metadata: source.metadata,
		names: source.names,
		metrics: source.metrics,
		style: source.style,
		axes: source.axes,
		masters: source.masters,
		defaultMasterId: source.defaultMasterId,
		instances: source.instances,
	}
}

export interface FontInfoWriteBack {
	readonly document: GlyphsPlistDictionary
	/** Paths of changed native fields that have no Glyphs counterpart. */
	readonly unwritten: readonly string[]
}

/** Equal values, whatever their key order. */
const same = (left: unknown, right: unknown): boolean =>
	canonicalJson(left) === canonicalJson(right)

function entry(
	dictionary: GlyphsPlistDictionary,
	key: string,
): GlyphsPlistNode | undefined {
	return dictionary.entries.find((item) => item.key === key)?.value
}

/** The revision Glyphs stores: from the semantic version when there is one. */
function revisionOf(
	version: string | undefined,
	fontRevision: number | undefined,
): number | undefined {
	if (version === undefined) return fontRevision
	const parsed = parseFontVersion(version)
	return parsed.ok ? fontRevisionOf(parsed.value) : undefined
}

/**
 * Sets the create-font entry in the font's userData, keeping any other
 * entries; an empty entry removes it, and an empty userData goes with it.
 */
function withCreateFontUserData(
	root: GlyphsPlistDictionary,
	value: GlyphsPlistDictionary,
): GlyphsPlistDictionary {
	const current = entry(root, "userData")
	const userData = setEntries(
		current?.kind === "dictionary" ? current : plistDictionary([]),
		[
			[
				CREATE_FONT_USER_DATA_KEY,
				value.entries.length === 0 ? undefined : value,
			],
		],
	)
	return setEntries(root, [
		["userData", userData.entries.length === 0 ? undefined : userData],
	])
}

/** Sets or removes keys, keeping Glyphs' sorted key order. */
function setEntries(
	dictionary: GlyphsPlistDictionary,
	changes: Iterable<readonly [string, GlyphsPlistNode | undefined]>,
): GlyphsPlistDictionary {
	const list = [...changes]
	const replacements = plistDictionary(list)
	const removed = new Set(list.map(([key]) => key))
	const entries: GlyphsPlistEntry[] = [
		...dictionary.entries.filter((item) => !removed.has(item.key)),
		...replacements.entries,
	]
	const sorted = dictionary.entries.every(
		(item, index, all) => index === 0 || all[index - 1]!.key < item.key,
	)
	if (sorted)
		entries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
	return { ...dictionary, entries }
}

function dictionaries(
	node: GlyphsPlistNode | undefined,
): GlyphsPlistDictionary[] {
	return node?.kind === "array"
		? node.items.filter(
				(item): item is GlyphsPlistDictionary => item.kind === "dictionary",
			)
		: []
}

function text(node: GlyphsPlistNode | undefined): string | undefined {
	return node?.kind === "string" ? node.value : undefined
}

function number(node: GlyphsPlistNode | undefined): number | undefined {
	const value = text(node)
	if (value === undefined) return undefined
	const parsed = Number(value)
	return Number.isFinite(parsed) ? parsed : undefined
}

/** Replaces the items of a list entry, keeping the list's layout. */
function withList(
	dictionary: GlyphsPlistDictionary,
	key: string,
	items: readonly GlyphsPlistNode[],
): GlyphsPlistDictionary {
	const current = entry(dictionary, key)
	return setEntries(dictionary, [
		[
			key,
			items.length === 0
				? undefined
				: current?.kind === "array"
					? { ...current, items }
					: plistList(items),
		],
	])
}

/**
 * Sets a custom parameter's value on a font or master, adding the parameter
 * if needed; `undefined` removes it.
 */
function withCustomParameter(
	root: GlyphsPlistDictionary,
	name: string,
	value: GlyphsPlistNode | undefined,
): GlyphsPlistDictionary {
	const parameters = dictionaries(entry(root, "customParameters"))
	const index = parameters.findIndex(
		(parameter) => text(entry(parameter, "name")) === name,
	)
	if (value === undefined)
		return index < 0
			? root
			: withList(
					root,
					"customParameters",
					parameters.filter((_, parameterIndex) => parameterIndex !== index),
				)
	const next =
		index < 0
			? [
					...parameters,
					plistDictionary([
						["name", plistString(name)],
						["value", value],
					]),
				]
			: parameters.map((parameter, parameterIndex) =>
					parameterIndex === index
						? setEntries(parameter, [["value", value]])
						: parameter,
				)
	return withList(root, "customParameters", next)
}

const METRIC_TYPES = {
	ascender: "ascender",
	capHeight: "cap height",
	descender: "descender",
	xHeight: "x-height",
	baseline: "baseline",
} as const

/** Overshoots below the line are negative in Glyphs. */
const OVERSHOOT_SIGN: Record<keyof typeof METRIC_TYPES, 1 | -1> = {
	ascender: 1,
	capHeight: 1,
	descender: -1,
	xHeight: 1,
	baseline: -1,
}

function designLocation(
	axes: readonly EditorAxisSource[],
	location: EditorMasterSource | EditorInstanceSource,
): readonly number[] {
	return axes.map((axis) =>
		"kind" in location && location.kind === "default"
			? axis.default
			: (("kind" in location
					? location.location[axis.id]
					: location.coordinates[axis.id]) ?? axis.default),
	)
}

/**
 * Glyphs' Axis Location parameter: the user value at a master or instance,
 * for each axis with a user map. Undefined removes the parameter.
 */
function axisLocationParameter(
	axes: readonly EditorAxisSource[],
	location: EditorMasterSource | EditorInstanceSource,
): GlyphsPlistNode | undefined {
	const design = designLocation(axes, location)
	const items = axes.flatMap((axis, index) =>
		axis.userMap === undefined
			? []
			: [
					plistDictionary([
						["Axis", plistString(axis.name)],
						[
							"Location",
							plistNumber(designToUser(axis.userMap, design[index] ?? 0)),
						],
					]),
				],
	)
	return items.length === 0 ? undefined : plistList(items)
}

function axesValues(
	axes: readonly EditorAxisSource[],
	master: EditorMasterSource,
): GlyphsPlistNode {
	return plistList(
		axes.map((axis) =>
			plistNumber(
				master.kind === "default"
					? axis.default
					: (master.location[axis.id] ?? axis.default),
			),
		),
	)
}

export function writeBackFontInfo(
	document: GlyphsPlistDictionary,
	imported: ImportedFontInfo,
	source: EditorFontSource,
	glyphsMasterIds: ReadonlyMap<MasterId, string>,
): FontInfoWriteBack {
	const unwritten: string[] = []
	let root = document

	// Names: Glyphs' family name is the typographic family. The legacy family
	// and subfamily derive from it and the default master's name, and the
	// rest from those.
	const { names } = source
	if (names.typographicFamily !== imported.names.typographicFamily)
		root = setEntries(root, [
			["familyName", plistString(names.typographicFamily)],
		])
	// Glyphs derives these from the family name and the default style, so a
	// value that matches what it would derive is written by familyName.
	const derived: Partial<Record<keyof typeof names, string>> = {
		...legacyFontNames(names.typographicFamily, names.typographicSubfamily),
		fullName: `${names.typographicFamily} ${names.typographicSubfamily}`,
		postScriptName: `${postScriptFamilyName(names.typographicFamily)}-${postScriptFamilyName(names.typographicSubfamily)}`,
	}
	// With a semantic version, Glyphs derives the version string and unique ID
	// from versionMajor and versionMinor, as the build does. The version itself
	// and versionInFamilyName go in the font's userData.
	const version =
		source.version === undefined ? null : parseFontVersion(source.version)
	const versionInFamilyName = names.versionInFamilyName === true
	if (
		source.version !== imported.version ||
		versionInFamilyName !== (imported.names.versionInFamilyName === true)
	)
		root = withCreateFontUserData(
			root,
			plistDictionary([
				[
					"version",
					source.version === undefined
						? undefined
						: plistString(source.version),
				],
				[
					"versionInFamilyName",
					versionInFamilyName ? plistNumber(1) : undefined,
				],
			]),
		)
	for (const key of Object.keys(names) as (keyof typeof names)[]) {
		if (
			key === "typographicFamily" ||
			key === "versionInFamilyName" ||
			names[key] === imported.names[key]
		)
			continue
		if (version !== null && (key === "version" || key === "uniqueId")) continue
		if (derived[key] !== undefined && names[key] === derived[key]) continue
		unwritten.push(`names.${key}`)
	}

	// Metadata.
	const { metadata } = source
	if (metadata.unitsPerEm !== imported.metadata.unitsPerEm)
		root = setEntries(root, [["unitsPerEm", plistNumber(metadata.unitsPerEm)]])
	const fontRevision = revisionOf(source.version, metadata.fontRevision)
	if (version !== null && !version.ok) unwritten.push("version")
	if (
		fontRevision !== undefined &&
		fontRevision !==
			revisionOf(imported.version, imported.metadata.fontRevision)
	) {
		const major = Math.floor(fontRevision)
		const minor = Math.round((fontRevision - major) * 1000)
		root = setEntries(root, [
			["versionMajor", plistNumber(major)],
			["versionMinor", plistNumber(minor)],
		])
	}
	if (metadata.vendorId !== imported.metadata.vendorId)
		root = withCustomParameter(root, "vendorID", plistString(metadata.vendorId))
	if (metadata.lowestPpem !== imported.metadata.lowestPpem)
		root = withCustomParameter(
			root,
			"lowestRecPPEM",
			plistNumber(metadata.lowestPpem),
		)

	// Vertical metrics belong to the default master in Glyphs.
	const { metrics } = source
	const metricTypes = dictionaries(entry(root, "metrics")).map((metric) =>
		text(entry(metric, "type"))?.trim().toLowerCase(),
	)
	const metricChanges = new Map<
		number,
		{ pos?: number; over?: number; sign: 1 | -1 }
	>()
	for (const key of Object.keys(
		METRIC_TYPES,
	) as (keyof typeof METRIC_TYPES)[]) {
		const position =
			key === "baseline"
				? undefined
				: metrics[key as Exclude<typeof key, "baseline">]
		const importedPosition =
			key === "baseline"
				? undefined
				: imported.metrics[key as Exclude<typeof key, "baseline">]
		const overshoot = metrics.overshoots[key]
		const positionChanged = position !== importedPosition
		const overshootChanged = overshoot !== imported.metrics.overshoots[key]
		if (!positionChanged && !overshootChanged) continue
		const index = metricTypes.indexOf(METRIC_TYPES[key])
		if (index < 0) {
			if (positionChanged) unwritten.push(`metrics.${key}`)
			if (overshootChanged) unwritten.push(`metrics.overshoots.${key}`)
			continue
		}
		metricChanges.set(index, {
			...(positionChanged && position !== undefined ? { pos: position } : {}),
			...(overshootChanged ? { over: overshoot } : {}),
			sign: OVERSHOOT_SIGN[key],
		})
	}
	for (const key of ["winAscent", "winDescent"] as const)
		if (metrics[key] !== imported.metrics[key]) unwritten.push(`metrics.${key}`)

	// OpenType line metrics are master parameters in Glyphs. create-font has
	// one set for the font, written to both tables, so every master gets the
	// same typo and hhea values.
	const lineParameters = (
		[
			["typoAscender", "Ascender"],
			["typoDescender", "Descender"],
			["lineGap", "LineGap"],
		] as const
	).filter(([key]) => metrics[key] !== imported.metrics[key])
	if (lineParameters.length > 0) {
		const masterKey =
			entry(root, "fontMaster") === undefined ? "masters" : "fontMaster"
		root = withList(
			root,
			masterKey,
			dictionaries(entry(root, masterKey)).map((raw) =>
				lineParameters.reduce((master, [key, suffix]) => {
					const value = metrics[key]
					const node = value === undefined ? undefined : plistNumber(value)
					return withCustomParameter(
						withCustomParameter(master, `typo${suffix}`, node),
						`hhea${suffix}`,
						node,
					)
				}, raw),
			),
		)
	}
	for (const key of ["winAscent", "winDescent", "underlinePosition"] as const)
		if (metrics.overshoots[key] !== imported.metrics.overshoots[key])
			unwritten.push(`metrics.overshoots.${key}`)
	if (metrics.underlinePosition !== imported.metrics.underlinePosition)
		root = withCustomParameter(
			root,
			"underlinePosition",
			plistNumber(metrics.underlinePosition),
		)
	if (metrics.underlineThickness !== imported.metrics.underlineThickness)
		root = withCustomParameter(
			root,
			"underlineThickness",
			plistNumber(metrics.underlineThickness),
		)

	if (!same(source.style, imported.style)) unwritten.push("style")

	// Axes: names, tags, and visibility of the axes Glyphs already has.
	const axesChanged = !same(source.axes, imported.axes)
	const sameAxes =
		source.axes.length === imported.axes.length &&
		source.axes.every((axis, index) => axis.id === imported.axes[index]?.id)
	if (axesChanged && !sameAxes) unwritten.push("axes")
	else if (axesChanged) {
		const rawAxes = dictionaries(entry(root, "axes"))
		root = withList(
			root,
			"axes",
			rawAxes.map((raw, index) => {
				const axis = source.axes[index]
				const before = imported.axes[index]
				if (axis === undefined || before === undefined) return raw
				for (const key of ["min", "default", "max", "map"] as const)
					if (!same(axis[key], before[key]))
						unwritten.push(`axes.${axis.id}.${key}`)
				return setEntries(raw, [
					...(axis.name === before.name
						? []
						: [["name", plistString(axis.name)] as const]),
					...(axis.tag === before.tag
						? []
						: [["tag", plistString(axis.tag)] as const]),
					...(axis.hidden === before.hidden
						? []
						: [
								[
									"hidden",
									axis.hidden === true ? plistNumber(1) : undefined,
								] as const,
							]),
				])
			}),
		)
	}

	// User maps: Glyphs keeps them as Axis Location parameters on every master
	// and instance, so an entry away from those locations can't be written.
	const userMapsChanged =
		sameAxes &&
		source.axes.some(
			(axis, index) => !same(axis.userMap, imported.axes[index]?.userMap),
		)
	if (userMapsChanged)
		for (const [axisIndex, axis] of source.axes.entries()) {
			const designs = new Set(
				[...source.masters, ...source.instances].map(
					(location) => designLocation(source.axes, location)[axisIndex],
				),
			)
			if (axis.userMap?.some((entry) => !designs.has(entry.design)))
				unwritten.push(`axes.${axis.id}.userMap`)
		}

	// Masters: names and locations of the masters Glyphs already has.
	if (source.defaultMasterId !== imported.defaultMasterId)
		unwritten.push("defaultMasterId")
	const sameMasters =
		source.masters.length === imported.masters.length &&
		source.masters.every(
			(master, index) => master.id === imported.masters[index]?.id,
		)
	if (!sameMasters) unwritten.push("masters")
	const defaultMaster = source.masters.find(
		(master) => master.id === source.defaultMasterId,
	)
	const glyphsDefaultMasterId =
		defaultMaster === undefined
			? undefined
			: glyphsMasterIds.get(defaultMaster.id)
	if (
		(sameMasters && !same(source.masters, imported.masters)) ||
		metricChanges.size > 0 ||
		(sameMasters && axesChanged && sameAxes)
	) {
		const masterKey =
			entry(root, "fontMaster") === undefined ? "masters" : "fontMaster"
		root = withList(
			root,
			masterKey,
			dictionaries(entry(root, masterKey)).map((raw) => {
				const glyphsId = text(entry(raw, "id"))
				const master = source.masters.find(
					(candidate) => glyphsMasterIds.get(candidate.id) === glyphsId,
				)
				const before = imported.masters.find(
					(candidate) => candidate.id === master?.id,
				)
				if (master === undefined || before === undefined) return raw
				const changes: [string, GlyphsPlistNode | undefined][] = []
				if (sameMasters && master.name !== before.name)
					changes.push(["name", plistString(master.name)])
				if (
					sameMasters &&
					!same(
						axesValues(source.axes, master),
						axesValues(imported.axes, before),
					)
				)
					changes.push(["axesValues", axesValues(source.axes, master)])
				if (sameMasters && userMapsChanged)
					changes.push([
						"customParameters",
						entry(
							withCustomParameter(
								raw,
								"Axis Location",
								axisLocationParameter(source.axes, master),
							),
							"customParameters",
						),
					])
				if (glyphsId === glyphsDefaultMasterId && metricChanges.size > 0) {
					const values = entry(raw, "metricValues")
					const items = values?.kind === "array" ? [...values.items] : []
					for (const [index, change] of metricChanges) {
						while (items.length <= index) items.push(plistDictionary([]))
						const current =
							items[index]?.kind === "dictionary"
								? (items[index] as GlyphsPlistDictionary)
								: plistDictionary([])
						const currentOver = number(entry(current, "over"))
						const sign =
							currentOver === undefined || currentOver === 0
								? change.sign
								: Math.sign(currentOver)
						items[index] = setEntries(current, [
							...(change.pos === undefined
								? []
								: [
										[
											"pos",
											change.pos === 0 ? undefined : plistNumber(change.pos),
										] as const,
									]),
							...(change.over === undefined
								? []
								: [
										[
											"over",
											change.over === 0
												? undefined
												: plistNumber(sign * change.over),
										] as const,
									]),
						])
					}
					changes.push([
						"metricValues",
						values?.kind === "array" ? { ...values, items } : plistList(items),
					])
				}
				return changes.length === 0 ? raw : setEntries(raw, changes)
			}),
		)
	}

	// Instances: Glyphs' instance records, matched to native instances by
	// import order; new instances get a minimal record.
	if (!same(source.instances, imported.instances) || userMapsChanged) {
		const rawInstances = dictionaries(entry(root, "instances"))
		const importedIndex = new Map(
			imported.instances.map((instance, index) => [instance.id, index]),
		)
		const coordinates = (
			instance: EditorInstanceSource,
			axes: readonly EditorAxisSource[],
		) =>
			plistList(
				axes.map((axis) =>
					plistNumber(instance.coordinates[axis.id] ?? axis.default),
				),
			)
		root = withList(
			root,
			"instances",
			source.instances.map((instance) => {
				const index = importedIndex.get(instance.id)
				const raw = index === undefined ? undefined : rawInstances[index]
				const before =
					index === undefined ? undefined : imported.instances[index]
				const axisLocation = axisLocationParameter(source.axes, instance)
				if (raw === undefined || before === undefined)
					return withCustomParameter(
						plistDictionary([
							["axesValues", coordinates(instance, source.axes)],
							["name", plistString(instance.name)],
						]),
						"Axis Location",
						axisLocation,
					)
				if (instance.postScriptName !== before.postScriptName)
					unwritten.push(`instances.${instance.id}.postScriptName`)
				if (instance.elidable !== before.elidable)
					unwritten.push(`instances.${instance.id}.elidable`)
				return setEntries(
					userMapsChanged
						? withCustomParameter(raw, "Axis Location", axisLocation)
						: raw,
					[
						...(instance.name === before.name
							? []
							: [["name", plistString(instance.name)] as const]),
						...(same(
							coordinates(instance, source.axes),
							coordinates(before, imported.axes),
						)
							? []
							: [["axesValues", coordinates(instance, source.axes)] as const]),
					],
				)
			}),
		)
	}

	return { document: root, unwritten: [...new Set(unwritten)] }
}
