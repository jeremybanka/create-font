/**
 * Writes font-level edits back into the Glyphs document an import kept.
 *
 * Import derives much of the native font info from Glyphs (Windows metrics,
 * name records, style classes), so export compares each native field with
 * its value at import and writes only fields that changed, through the
 * Glyphs key they came from. Changed fields with no Glyphs counterpart are
 * reported, and the document keeps Glyphs' values for them.
 */

import { glyphsDateOf } from "./glyphs-date.ts"
import {
	designToUser,
	fontRevisionOf,
	legacyFontNames,
	panoseBytes,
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
	| "names"
	| "metrics"
	| "style"
	| "axes"
	| "masters"
	| "defaultMasterId"
	| "instances"
	| "version"
	| "createdAt"
>

/**
 * The root userData key holding create-font settings that Glyphs has no field
 * for: the font's semantic version and whether it goes in the family name.
 */
export const CREATE_FONT_USER_DATA_KEY = "create-font"

export function importedFontInfo(source: EditorFontSource): ImportedFontInfo {
	return {
		version: source.version,
		createdAt: source.createdAt,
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
	// Glyphs ignores disabled parameters, so edits go to the enabled one and a
	// disabled one is kept as it is.
	const index = parameters.findIndex(
		(parameter) =>
			text(entry(parameter, "name")) === name &&
			!["1", "true"].includes(
				text(entry(parameter, "disabled"))?.toLowerCase() ?? "",
			),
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

// Native field, Glyphs 3+ property and legacy Glyphs 2 field.
export const nameProperties = [
	["copyright", "copyrights", "copyright"],
	["designer", "designers", "designer"],
	["description", "descriptions", "description"],
	["designerUrl", "designerURL", "designerURL"],
	["license", "licenses", "license"],
	["licenseUrl", "licenseURL", "licenseURL"],
] as const

function isDefaultTranslation(value: GlyphsPlistDictionary): boolean {
	return text(entry(value, "language")) === "dflt"
}

/** Change only the default value. Keep other languages and the original form. */
function withNameProperty(
	root: GlyphsPlistDictionary,
	property: string,
	value: GlyphsPlistNode | undefined,
) {
	const properties = dictionaries(entry(root, "properties"))
	const index = properties.findIndex((p) => text(entry(p, "key")) === property)
	const current = properties[index]
	if (!current) {
		if (!value) return root
		properties.push(
			plistDictionary([
				["key", plistString(property)],
				["value", value],
			]),
		)
	} else if (entry(current, "values")?.kind === "array") {
		const translations = dictionaries(entry(current, "values"))
		const i = translations.findIndex(isDefaultTranslation)
		const original = translations[i]
		if (!value) {
			if (!original) return root
			translations.splice(i, 1)
		} else if (original)
			translations[i] = setEntries(original, [["value", value]])
		else
			translations.push(
				plistDictionary([
					["language", plistString("dflt")],
					["value", value],
				]),
			)
		if (translations.length === 0) properties.splice(index, 1)
		else properties[index] = withList(current, "values", translations)
	} else if (value) properties[index] = setEntries(current, [["value", value]])
	else properties.splice(index, 1)
	return withList(root, "properties", properties)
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
	// Glyphs stores the revision the build derives from the version. The
	// version itself goes in the font's userData when the revision can't say
	// all of it (a prerelease or build), as does versionInFamilyName.
	const version = parseFontVersion(source.version)
	const versionInFamilyName = names.versionInFamilyName === true
	if (!version.ok) unwritten.push("version")
	else if (source.version !== imported.version) {
		const revision = fontRevisionOf(version.value)
		const major = Math.floor(revision)
		root = setEntries(root, [
			["versionMajor", plistNumber(major)],
			["versionMinor", plistNumber(Math.round((revision - major) * 1000))],
		])
	}
	const versionInRevision =
		version.ok &&
		version.value.prerelease === undefined &&
		version.value.build === undefined
	if (
		source.version !== imported.version ||
		versionInFamilyName !== (imported.names.versionInFamilyName === true)
	)
		root = withCreateFontUserData(
			root,
			plistDictionary([
				[
					"version",
					versionInRevision ? undefined : plistString(source.version),
				],
				[
					"versionInFamilyName",
					versionInFamilyName ? plistNumber(1) : undefined,
				],
			]),
		)
	if (source.createdAt !== imported.createdAt)
		root = setEntries(root, [
			["date", plistString(glyphsDateOf(source.createdAt))],
		])
	if (names.vendorId !== imported.names.vendorId)
		root = withCustomParameter(
			root,
			"vendorID",
			plistString(names.vendorId.trimEnd()),
		)
	for (const [key, property] of nameProperties) {
		if (names[key] === imported.names[key]) continue
		const value = names[key] === undefined ? undefined : plistString(names[key])
		root = withNameProperty(root, property, value)
	}
	for (const key of Object.keys(names) as (keyof typeof names)[]) {
		if (
			nameProperties.some(([field]) => field === key) ||
			key === "typographicFamily" ||
			key === "versionInFamilyName" ||
			key === "vendorId" ||
			names[key] === imported.names[key]
		)
			continue
		if (derived[key] !== undefined && names[key] === derived[key]) continue
		unwritten.push(`names.${key}`)
	}

	// The em and the smallest recommended size.
	const { metrics } = source
	if (metrics.unitsPerEm !== imported.metrics.unitsPerEm)
		root = setEntries(root, [["unitsPerEm", plistNumber(metrics.unitsPerEm)]])
	if (metrics.lowestPpem !== imported.metrics.lowestPpem)
		root = withCustomParameter(
			root,
			"lowestRecPPEM",
			plistNumber(metrics.lowestPpem),
		)

	// Vertical metrics belong to the default master in Glyphs.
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

	const { monospaced = false, panose, ...style } = source.style
	const {
		monospaced: importedMonospaced = false,
		panose: importedPanose,
		...importedStyle
	} = imported.style
	if (!same(style, importedStyle)) unwritten.push("style")
	// Both parameters follow from the two settings, so they're written
	// together and can't disagree.
	if (monospaced !== importedMonospaced || !same(panose, importedPanose)) {
		root = withCustomParameter(
			root,
			"isFixedPitch",
			monospaced ? plistNumber(1) : undefined,
		)
		root = withCustomParameter(
			root,
			"panose",
			monospaced || panose !== undefined
				? plistList(panoseBytes(panose, { monospaced }).map(plistNumber))
				: undefined,
		)
	}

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
	// Axis Location names its axis and gives the user value at that record's
	// location, so it is rewritten when a map changes, a mapped axis is
	// renamed, or a record moves on a mapped axis.
	const userMapsChanged =
		sameAxes &&
		source.axes.some(
			(axis, index) =>
				!same(axis.userMap, imported.axes[index]?.userMap) ||
				(axis.userMap !== undefined &&
					axis.name !== imported.axes[index]?.name),
		)
	const mapped = sameAxes && source.axes.some((axis) => axis.userMap)
	const masterMoved = (master: EditorMasterSource) => {
		const before = imported.masters.find(({ id }) => id === master.id)
		return (
			before !== undefined &&
			!same(axesValues(source.axes, master), axesValues(imported.axes, before))
		)
	}
	const instanceMoved = (instance: EditorInstanceSource) => {
		const before = imported.instances.find(({ id }) => id === instance.id)
		return (
			before === undefined ||
			source.axes.some(
				(axis) =>
					(instance.coordinates[axis.id] ?? axis.default) !==
					(before.coordinates[axis.id] ?? axis.default),
			)
		)
	}
	const recordsMoved =
		mapped &&
		(source.masters.some(masterMoved) || source.instances.some(instanceMoved))
	if (userMapsChanged || recordsMoved)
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
				if (!same(master.stemWidths, before.stemWidths))
					unwritten.push("masters." + master.id + ".stemWidths")
				if (!same(master.alignmentZones, before.alignmentZones))
					unwritten.push("masters." + master.id + ".alignmentZones")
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
				if (sameMasters && (userMapsChanged || (mapped && masterMoved(master))))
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
					userMapsChanged || (mapped && instanceMoved(instance))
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
