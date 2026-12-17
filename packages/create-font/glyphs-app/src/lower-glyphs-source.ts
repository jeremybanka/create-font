import {
	analyzeFeaProject,
	validateEditorFontSource,
} from "@create-font/source"
import { createdAtOfGlyphsDate } from "./glyphs-date.ts"
import {
	componentTransform,
	createFontEditorState,
	designToUser,
	kerningGroupRef,
	fontRevisionOf,
	legacyFontNames,
	parseFontVersion,
	kerningPairKey,
	transformPoint,
	type AnchorId,
	type ComponentId,
	type EditorAlignmentZone,
	type EditorAnchorSource,
	type EditorAxisSource,
	type EditorAxisUserMapEntry,
	type EditorComponentAlignment,
	type EditorComponentSource,
	panoseFromBytes,
	panoseSpacing,
	type EditorFontSource,
	type EditorGlyphLayerSource,
	type EditorGlyphSource,
	type EditorInstanceSource,
	type EditorKerningGroups,
	type EditorMetricsKeys,
	type EditorKerningPairSource,
	type EditorKerningSide,
	type EditorMasterSource,
	type GlyphId,
	type MasterId,
	type PointId,
	CREATE_FONT_EDITOR_VERSION,
} from "@create-font/states"

import { automaticFeatureGlyphs } from "./automatic-features.ts"
import {
	CREATE_FONT_USER_DATA_KEY,
	importedFontInfo,
	nameProperties,
} from "./font-info-write-back.ts"
import { postScriptFamilyName } from "./postscript-names.ts"
import {
	kerningFingerprint,
	hasAutomaticGlyphsFeatures,
	glyphFingerprint,
	GLYPHS_INTERCHANGE_FORMAT,
	GLYPHS_INTERCHANGE_VERSION,
	residualJson,
	writeGlyphDictionary,
	writeGlyphsFeatureFile,
	type GlyphsFeatureKind,
	type GlyphsFeatureSection,
	type GlyphsInterchange,
	type GlyphsInterchangeFeature,
	type GlyphsInterchangeGlyph,
	type GlyphWriteContext,
} from "./glyphs-interchange.ts"
import { encodeGlyphsJson, type GlyphsJson } from "./glyphs-json.ts"
import {
	plistEntry,
	writeGlyphsPlist,
	type GlyphsPlistDictionary,
	type GlyphsPlistNode,
} from "./glyphs-plist.ts"
import type {
	GlyphsSourceDictionary as PlistDictionary,
	GlyphsSourceDocument,
	GlyphsSourceValue as PlistValue,
} from "./glyphs-source-types.ts"
import type {
	GlyphsImportDiagnostic,
	GlyphsImportOptions,
	GlyphsImportResult,
} from "./types.ts"

/** Project path of the feature file holding imported Glyphs features. */
export const GLYPHS_FEATURE_PATH = "features/glyphs.fea"

function dictionary(
	value: PlistValue | undefined,
): PlistDictionary | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as PlistDictionary)
		: undefined
}

function array(value: PlistValue | undefined): readonly PlistValue[] {
	return Array.isArray(value) ? value : []
}

function string(value: PlistValue | undefined): string | undefined {
	return typeof value === "string" ? value : undefined
}

function number(value: PlistValue | undefined): number | undefined {
	const text = string(value)
	if (text === undefined || text.trim() === "") return undefined
	const parsed = Number(text)
	return Number.isFinite(parsed) ? parsed : undefined
}

function enabled(value: PlistValue | undefined, fallback = true): boolean {
	const text = string(value)
	if (text === undefined) return fallback
	return text !== "0" && text.toLowerCase() !== "false"
}

function dictionaries(
	value: PlistValue | undefined,
): readonly PlistDictionary[] {
	return array(value).flatMap((item) => {
		const record = dictionary(item)
		return record === undefined ? [] : [record]
	})
}

function lexicalDictionaries(
	node: GlyphsPlistNode | undefined,
): readonly GlyphsPlistDictionary[] {
	return node?.kind === "array"
		? node.items.filter(
				(item): item is GlyphsPlistDictionary => item.kind === "dictionary",
			)
		: []
}

function identifier(value: string): string {
	return value.normalize("NFC").replaceAll("/", "_")
}

function sameLineMetrics(
	left: Readonly<Record<string, number | undefined>>,
	right: Readonly<Record<string, number | undefined>> | undefined,
): boolean {
	return Object.keys(left).every((key) => left[key] === right?.[key])
}

/** Axis Location values by axis name, from a master or instance record. */
function axisLocations(record: PlistDictionary): ReadonlyMap<string, number> {
	return new Map(
		dictionaries(customParameters(record).get("Axis Location")).flatMap(
			(location) => {
				const axis = string(location.Axis)
				const value = number(location.Location)
				return axis === undefined || value === undefined
					? []
					: [[axis, value] as const]
			},
		),
	)
}

/**
 * Design-to-user map entries for one axis, from the Axis Location parameters
 * of masters and instances. Returns undefined when none are present.
 */
function axisUserMap(
	axisName: string,
	axisIndex: number,
	records: readonly PlistDictionary[],
	coordinates: readonly (readonly number[])[],
): readonly EditorAxisUserMapEntry[] | undefined {
	const entries = new Map<number, number>()
	for (const [index, record] of records.entries()) {
		const user = axisLocations(record).get(axisName)
		const design = coordinates[index]?.[axisIndex]
		if (user !== undefined && design !== undefined) entries.set(design, user)
	}
	if (entries.size === 0) return undefined
	return [...entries]
		.map(([design, user]) => ({ design, user }))
		.toSorted((left, right) => left.design - right.design)
}

/**
 * The style's `monospaced` and `panose` from the font's `isFixedPitch` and
 * `panose` parameters. Either one saying monospaced makes the font
 * monospaced, and `monospaced` then stands for PANOSE's spacing digit.
 */
function monospacedAndPanose(
	parameters: ReadonlyMap<string, PlistValue>,
	diagnostics: GlyphsImportDiagnostic[],
): Pick<EditorFontSource["style"], "monospaced" | "panose"> {
	const bytes = parameters.get("panose")
	const classified =
		bytes === undefined
			? undefined
			: panoseFromBytes(array(bytes).map((byte) => number(byte) ?? -1))
	if (bytes !== undefined && classified === undefined)
		diagnostics.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.customParameters.panose",
			message:
				"The panose parameter isn't ten PANOSE 2.0 values, so it was not imported.",
		})
	const monospaced =
		enabled(parameters.get("isFixedPitch"), false) ||
		(classified !== undefined &&
			panoseSpacing(classified)?.value === "monospaced")
	// For a monospaced font, all "any" says nothing beyond isFixedPitch.
	let panose =
		monospaced &&
		classified?.familyKind === "any" &&
		Object.keys(classified).length === 1
			? undefined
			: classified
	if (monospaced && panose !== undefined) {
		const spacing = panoseSpacing(panose)
		if (spacing === undefined) {
			diagnostics.push({
				severity: "warning",
				code: "glyphs.unsupported_data",
				path: "$.customParameters.panose",
				message: `The font is monospaced, but PANOSE family kind "${panose.familyKind}" has no spacing digit to say so, so the panose parameter was not imported.`,
			})
			panose = undefined
		} else {
			if (spacing.value !== "any" && spacing.value !== "monospaced")
				diagnostics.push({
					severity: "warning",
					code: "glyphs.unsupported_data",
					path: "$.customParameters.panose",
					message: `isFixedPitch makes the font monospaced, so PANOSE ${spacing.digit} "${spacing.value}" was replaced with monospaced.`,
				})
			// `monospaced` stands for the spacing digit.
			panose = Object.fromEntries(
				Object.entries(panose).filter(([digit]) => digit !== spacing.digit),
			) as typeof panose
		}
	}
	// Latin Text is what a monospaced font is written as without one.
	const implied =
		monospaced &&
		panose !== undefined &&
		Object.keys(panose).length === 1 &&
		panose.familyKind === "latinText"
	return {
		...(monospaced ? { monospaced } : {}),
		...(panose === undefined || implied
			? {}
			: { panose: panose as NonNullable<EditorFontSource["style"]["panose"]> }),
	}
}

/** Enabled custom parameters by name. Glyphs ignores `disabled = 1;` ones. */
function customParameters(root: PlistDictionary): Map<string, PlistValue> {
	return new Map(
		dictionaries(root.customParameters).flatMap((parameter) => {
			const name = string(parameter.name)
			return name === undefined ||
				parameter.value === undefined ||
				enabled(parameter.disabled, false)
				? []
				: [[name, parameter.value] as const]
		}),
	)
}

/** Keep translations in the interchange. Project only the default string. */
function readFontNameProperties(
	root: PlistDictionary,
	format: 2 | 3 | 4,
	parameters: ReadonlyMap<string, PlistValue>,
) {
	const metadata: Partial<Record<(typeof nameProperties)[number][0], string>> =
		{}
	const properties = dictionaries(root.properties)
	for (const [key, property, legacy] of nameProperties) {
		let value: string | undefined
		if (format === 2) {
			value = string(root[legacy] ?? parameters.get(legacy))
		} else {
			const item = properties.find((p) => p.key === property)
			if (!item) continue
			const translated = dictionaries(item.values).find(
				(p) => p.language === "dflt",
			)
			value = string(translated?.value ?? item.value)
		}
		if (value?.trim()) metadata[key] = value
	}
	return metadata
}

function axisDefinitions(root: PlistDictionary): readonly {
	defaultValue?: number
	hidden?: boolean
	name: string
	tag: string
}[] {
	const direct = dictionaries(root.axes)
	const parameters = customParameters(root)
	const legacy = dictionaries(parameters.get("Axes"))
	return (direct.length > 0 ? direct : legacy).flatMap((axis, index) => {
		const name = string(axis.name) ?? string(axis.Name) ?? `Axis ${index + 1}`
		const tag = string(axis.tag) ?? string(axis.Tag)
		const defaultValue = number(axis.default)
		return tag === undefined
			? []
			: [
					{
						name,
						tag,
						...(defaultValue === undefined ? {} : { defaultValue }),
						...(axis.hidden === undefined
							? {}
							: { hidden: enabled(axis.hidden, false) }),
					},
				]
	})
}

function legacyCoordinate(
	record: PlistDictionary,
	tag: string,
): number | undefined {
	const suffix =
		tag === "wght"
			? "Weight"
			: tag === "wdth"
				? "Width"
				: tag === "opsz"
					? "Custom"
					: undefined
	if (suffix === undefined) return undefined
	return (
		number(record[`interpolation${suffix}`]) ??
		number(record[`${suffix.toLowerCase()}Value`])
	)
}

function widthClassForWidth(width: number): number {
	const stops = [50, 62.5, 75, 87.5, 100, 112.5, 125, 150, 200]
	if (width <= (stops[0] ?? 50)) return 1
	if (width >= (stops[stops.length - 1] ?? 200)) return 9
	for (let index = 0; index < stops.length - 1; index += 1) {
		const left = stops[index]
		const right = stops[index + 1]
		if (left !== undefined && right !== undefined && width <= right)
			return Math.round(index + 1 + (width - left) / (right - left))
	}
	return 5
}

function coordinates(
	record: PlistDictionary,
	definitions: readonly { name: string; tag: string }[],
): readonly number[] {
	const values = array(record.axesValues ?? record.axisValues).map(number)
	return definitions.map(
		(definition, index) =>
			values[index] ?? legacyCoordinate(record, definition.tag) ?? 0,
	)
}

function resolvedInstanceCoordinates(
	record: PlistDictionary,
	definitions: readonly { name: string; tag: string }[],
	rawMasters: readonly PlistDictionary[],
	masterCoordinates: readonly (readonly number[])[],
): readonly number[] {
	const values = array(record.axesValues ?? record.axisValues).map(number)
	const recipe = dictionary(record.instanceInterpolations)
	return definitions.map((definition, axisIndex) => {
		const direct = values[axisIndex] ?? legacyCoordinate(record, definition.tag)
		if (direct !== undefined) return direct
		if (recipe !== undefined) {
			let weighted = 0
			let total = 0
			for (
				let masterIndex = 0;
				masterIndex < rawMasters.length;
				masterIndex += 1
			) {
				const masterId = string(rawMasters[masterIndex]?.id)
				const factor =
					masterId === undefined ? undefined : number(recipe[masterId])
				if (factor === undefined) continue
				weighted += factor * (masterCoordinates[masterIndex]?.[axisIndex] ?? 0)
				total += factor
			}
			if (total !== 0) return weighted / total
		}
		return masterCoordinates[0]?.[axisIndex] ?? 0
	})
}

function masterMetric(
	root: PlistDictionary,
	master: PlistDictionary,
	type: string,
	legacyKey: string,
): { over: number; pos: number } | undefined {
	const metrics = dictionaries(root.metrics)
	const index = metrics.findIndex(
		(metric) => string(metric.type)?.trim().toLowerCase() === type,
	)
	const store =
		index < 0 ? undefined : dictionary(array(master.metricValues)[index])
	// Glyphs 3 omits the baseline position when it is zero. Glyphs 2
	// stores signed zones separately, matched to the design line.
	const position =
		number(store?.pos) ??
		number(master[legacyKey]) ??
		(type === "baseline" ? 0 : undefined)
	if (position === undefined) return undefined
	const legacy =
		type === "italic angle"
			? undefined
			: legacyZones(master).find(([pos]) => pos === position)
	return {
		pos: position,
		over: Math.abs(number(store?.over) ?? legacy?.[1] ?? 0),
	}
}

function masterStemWidths(root: PlistDictionary, master: PlistDictionary) {
	const slots = dictionaries(root.stems)
	const values = array(master.stemValues)
	const width = (value: PlistValue | undefined) =>
		Math.max(0, Math.min(32767, Math.round(number(value) ?? 0)))
	const horizontal = array(master.horizontalStems).map(width)
	const vertical = array(master.verticalStems).map(width)
	if (values.length && slots.length) {
		horizontal.length = 0
		vertical.length = 0
		for (const [i, slot] of slots.entries()) {
			const group = enabled(slot.horizontal, false) ? horizontal : vertical
			group.push(width(values[i]))
		}
	}
	return horizontal.length || vertical.length
		? { stemWidths: { horizontal, vertical } }
		: {}
}

function legacyZones(master: PlistDictionary) {
	return array(master.alignmentZones).flatMap((value) => {
		const pair = legacyPoint(value) ?? tupleNumbers(value, 2)
		return pair ? [pair] : []
	})
}

function extraZones(
	root: PlistDictionary,
	master: PlistDictionary,
	lines: readonly number[],
) {
	const extra: EditorAlignmentZone[] = []
	for (const [i, metric] of dictionaries(root.metrics).entries()) {
		// Filtered metrics apply to a glyph subset, not the whole font.
		if (metric.type !== undefined || metric.filter !== undefined) continue
		const value = dictionary(array(master.metricValues)[i])
		const position = number(value?.pos)
		const over = number(value?.over)
		if (position !== undefined && over)
			extra.push({
				name: string(metric.name) || "zone " + i,
				position,
				overshoot: Math.round(over),
			})
	}
	for (const pair of legacyZones(master)) {
		const position = pair[0]!
		const overshoot = Math.round(pair[1]!)
		if (
			!overshoot ||
			lines.includes(position) ||
			extra.some((z) => z.position === position)
		)
			continue
		extra.push({ name: "zone " + (extra.length + 1), position, overshoot })
	}
	return extra
}

interface RawNode {
	readonly x: number
	readonly y: number
	readonly type: string
	readonly smooth: boolean
}

function parseNode(value: PlistValue): RawNode | undefined {
	if (Array.isArray(value)) {
		const x = number(value[0])
		const y = number(value[1])
		const configuration = string(value[2])
		if (
			x === undefined ||
			y === undefined ||
			configuration === undefined ||
			(value[3] !== undefined && dictionary(value[3]) === undefined)
		)
			return undefined
		const type =
			configuration[0] === "m"
				? "MOVE"
				: configuration[0] === "l"
					? "LINE"
					: configuration[0] === "c"
						? "CURVE"
						: configuration[0] === "q"
							? "QCURVE"
							: configuration[0] === "o"
								? "OFFCURVE"
								: undefined
		return type === undefined
			? undefined
			: { x, y, type, smooth: configuration.includes("s") }
	}
	const text = string(value)
	if (text === undefined) return undefined
	const match =
		/^\s*(-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s+(-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s+([A-Za-z]+)(?:\s+(SMOOTH))?\s*$/iu.exec(
			text,
		)
	if (match === null) return undefined
	return {
		x: Number(match[1]),
		y: Number(match[2]),
		type: match[3]?.toUpperCase() ?? "",
		smooth: match[4] !== undefined,
	}
}

type NativePoint = EditorGlyphLayerSource["contours"][number]["points"][number]
type NativeContour = EditorGlyphLayerSource["contours"][number]

interface SoftDowngrade {
	readonly path: string
	readonly pointId: PointId
}

function convertPath(
	path: PlistDictionary,
	idPrefix: string,
	diagnosticPath: string,
	errors: GlyphsImportDiagnostic[],
	softDowngrades: SoftDowngrade[],
): NativeContour | undefined {
	const rawNodes = array(path.nodes).map(parseNode)
	if (rawNodes.some((node) => node === undefined)) {
		errors.push({
			severity: "error",
			code: "glyphs.invalid_node",
			path: `${diagnosticPath}.nodes`,
			message:
				"Every path node must contain finite x/y coordinates and a node type.",
		})
		return undefined
	}
	const nodes = rawNodes as RawNode[]
	const closed = enabled(path.closed, true)
	const onCurveIndices = nodes.flatMap((node, index) =>
		node.type === "OFFCURVE" ? [] : [index],
	)
	if (onCurveIndices.length === 0) {
		errors.push({
			severity: "error",
			code: "glyphs.invalid_node",
			path: `${diagnosticPath}.nodes`,
			message: "A contour must contain at least one on-curve node.",
		})
		return undefined
	}
	const points: NativePoint[] = onCurveIndices.map((nodeIndex, pointIndex) => {
		const node = nodes[nodeIndex] as RawNode
		return {
			id: `point:${idPrefix}:${pointIndex}`,
			mode: node.smooth ? "soft" : "hard",
			x: node.x,
			y: node.y,
		}
	})
	const segmentStart = closed ? 0 : 1
	for (
		let destinationIndex = segmentStart;
		destinationIndex < onCurveIndices.length;
		destinationIndex += 1
	) {
		const previousIndex =
			(destinationIndex - 1 + onCurveIndices.length) % onCurveIndices.length
		const fromNodeIndex = onCurveIndices[previousIndex] as number
		const toNodeIndex = onCurveIndices[destinationIndex] as number
		const controls: RawNode[] = []
		let cursor = (fromNodeIndex + 1) % nodes.length
		while (cursor !== toNodeIndex) {
			const control = nodes[cursor]
			if (control !== undefined) controls.push(control)
			cursor = (cursor + 1) % nodes.length
			if (!closed && cursor === 0) break
		}
		const from = points[previousIndex]
		const to = points[destinationIndex]
		const toNode = nodes[toNodeIndex]
		if (from === undefined || to === undefined || toNode === undefined) continue
		if (toNode.type === "CURVE" && controls.length === 2) {
			const first = controls[0] as RawNode
			const second = controls[1] as RawNode
			points[previousIndex] = {
				...from,
				outgoing: { x: first.x - from.x, y: first.y - from.y },
			}
			points[destinationIndex] = {
				...to,
				incoming: { x: second.x - to.x, y: second.y - to.y },
			}
		} else if (controls.length > 0 || !["LINE", "MOVE"].includes(toNode.type)) {
			errors.push({
				severity: "error",
				code: "glyphs.unsupported_curve",
				path: `${diagnosticPath}.nodes[${toNodeIndex}]`,
				message:
					"Only line segments and cubic curves with exactly two off-curve controls can be imported.",
			})
		}
	}
	// Glyphs permits approximately smooth handles. Native soft nodes have an
	// exact geometric invariant, so keep their geometry and relax only the
	// mode; interchange remembers the Glyphs flag for export.
	for (let pointIndex = 0; pointIndex < points.length; pointIndex += 1) {
		const point = points[pointIndex]
		if (point === undefined || point.mode !== "soft") continue
		const { incoming, outgoing } = point
		const valid =
			incoming === undefined && outgoing === undefined
				? false
				: incoming === undefined || outgoing === undefined
					? true
					: (() => {
							const scale = Math.max(
								1,
								Math.hypot(incoming.x, incoming.y) *
									Math.hypot(outgoing.x, outgoing.y),
							)
							const cross = incoming.x * outgoing.y - incoming.y * outgoing.x
							const dot = incoming.x * outgoing.x + incoming.y * outgoing.y
							return Math.abs(cross) <= Number.EPSILON * 32 * scale && dot <= 0
						})()
		if (valid) continue
		points[pointIndex] = { ...point, mode: "hard" }
		softDowngrades.push({
			path: `${diagnosticPath}.nodes[${onCurveIndices[pointIndex] ?? pointIndex}]`,
			pointId: point.id,
		})
	}
	return { id: `contour:${idPrefix}`, closed, points }
}

function tupleNumbers(
	value: PlistValue | undefined,
	length: number,
): readonly number[] | undefined {
	const values = array(value).map(number)
	return values.length === length && values.every((item) => item !== undefined)
		? (values as number[])
		: undefined
}

/** Parse a Glyphs 2 `"{x, y}"` point string. */
function legacyPoint(
	value: PlistValue | undefined,
): readonly number[] | undefined {
	const text = string(value)
	if (text === undefined) return undefined
	const values = text
		.replace(/[{}]/gu, "")
		.split(",")
		.map((part) => Number(part.trim()))
	return values.length === 2 && values.every(Number.isFinite)
		? values
		: undefined
}

const DEGREES = 180 / Math.PI

/** Round away floating-point noise from decomposition. */
function clean(value: number): number {
	const rounded = Math.round(value * 1e9) / 1e9
	return Object.is(rounded, -0) ? 0 : rounded
}

/**
 * Decompose a Glyphs 2 affine component transform into the native
 * scale → horizontal slant → counterclockwise rotation order.
 */
function decomposeLegacyTransform(
	value: PlistValue | undefined,
): Omit<EditorComponentSource, "id" | "glyphId"> | undefined {
	const text = string(value)
	if (text === undefined) return undefined
	const values = text
		.replace(/[{}()]/gu, "")
		.split(",")
		.map((part) => Number(part.trim()))
	if (values.length !== 6 || values.some((item) => !Number.isFinite(item)))
		return undefined
	const [a, b, c, d, tx, ty] = values as [
		number,
		number,
		number,
		number,
		number,
		number,
	]
	if (b === 0 && c === 0) return { x: tx, y: ty, scaleX: a, scaleY: d }
	const scaleX = Math.hypot(a, b)
	if (scaleX === 0) return undefined
	const angle = Math.atan2(b, a) * DEGREES
	const cosine = a / scaleX
	const sine = b / scaleX
	const shear = cosine * c + sine * d
	const scaleY = -sine * c + cosine * d
	if (scaleY === 0) return undefined
	return {
		x: tx,
		y: ty,
		scaleX: clean(scaleX),
		scaleY: clean(scaleY),
		angle: clean(angle),
		slantX: clean(Math.atan(shear / scaleY) * DEGREES),
	}
}

const ALIGNMENTS: ReadonlyMap<number, EditorComponentAlignment> = new Map([
	[-1, "disabled"],
	[1, "forced"],
	[3, "horizontal"],
])

function convertComponent(
	shape: PlistDictionary,
	id: ComponentId,
	glyphId: GlyphId,
	diagnosticPath: string,
	errors: GlyphsImportDiagnostic[],
): EditorComponentSource | undefined {
	let geometry: Omit<EditorComponentSource, "id" | "glyphId"> | undefined
	if (shape.transform !== undefined)
		geometry = decomposeLegacyTransform(shape.transform)
	else {
		const position = tupleNumbers(shape.pos, 2) ?? [0, 0]
		const scale = tupleNumbers(shape.scale, 2) ?? [1, 1]
		const slant = tupleNumbers(shape.slant, 2) ?? [0, 0]
		const angle = number(shape.angle) ?? 0
		const valid =
			(shape.pos === undefined || tupleNumbers(shape.pos, 2) !== undefined) &&
			(shape.scale === undefined ||
				tupleNumbers(shape.scale, 2) !== undefined) &&
			(shape.slant === undefined ||
				tupleNumbers(shape.slant, 2) !== undefined) &&
			(shape.angle === undefined || number(shape.angle) !== undefined)
		geometry = valid
			? {
					x: position[0]!,
					y: position[1]!,
					scaleX: scale[0]!,
					scaleY: scale[1]!,
					angle,
					slantX: slant[0]!,
					slantY: slant[1]!,
				}
			: undefined
	}
	if (geometry === undefined) {
		errors.push({
			severity: "error",
			code: "glyphs.invalid_value",
			path: `${diagnosticPath}.transform`,
			message:
				"A component transform must contain finite legacy affine values or finite v3 position, scale, angle, and slant values.",
		})
		return undefined
	}
	const alignment = ALIGNMENTS.get(number(shape.alignment) ?? 0)
	const anchor = string(shape.anchor)
	return {
		id,
		glyphId,
		...geometry,
		...(alignment === undefined ? {} : { alignment }),
		...(anchor === undefined ? {} : { anchor }),
	}
}

function layerShapes(layer: PlistDictionary): readonly PlistDictionary[] {
	const shapes = dictionaries(layer.shapes)
	return shapes.length > 0
		? shapes
		: [...dictionaries(layer.paths), ...dictionaries(layer.components)]
}

function isComponentShape(shape: PlistDictionary): boolean {
	return (
		shape.nodes === undefined && string(shape.ref ?? shape.name) !== undefined
	)
}

/** A glyph's kerning groups: `kernLeft` / `kernRight`, or format 2's names. */
function kerningGroupsOf(glyph: PlistDictionary): {
	kerningGroups?: EditorKerningGroups
} {
	const left = string(glyph.kernLeft ?? glyph.leftKerningGroup)
	const right = string(glyph.kernRight ?? glyph.rightKerningGroup)
	const kerningGroups = {
		...(left === undefined || left === "" ? {} : { left }),
		...(right === undefined || right === "" ? {} : { right }),
	}
	return Object.keys(kerningGroups).length === 0 ? {} : { kerningGroups }
}

/**
 * Metrics keys of a glyph or layer: `metricLeft`, `metricRight`, and
 * `metricWidth`, or format 2's `leftMetricsKey`, `rightMetricsKey`, and
 * `widthMetricsKey`.
 */
function metricsKeysOf(record: PlistDictionary): {
	metricsKeys?: EditorMetricsKeys
} {
	const keys: Record<string, string> = {}
	for (const [side, key, legacy] of [
		["left", "metricLeft", "leftMetricsKey"],
		["right", "metricRight", "rightMetricsKey"],
		["width", "metricWidth", "widthMetricsKey"],
	] as const) {
		const value = string(record[key] ?? record[legacy])
		if (value !== undefined && value.trim() !== "") keys[side] = value
	}
	return Object.keys(keys).length === 0 ? {} : { metricsKeys: keys }
}

const METRICS_KEY_PROPERTIES = [
	"metricLeft",
	"metricRight",
	"metricWidth",
	"leftMetricsKey",
	"rightMetricsKey",
	"widthMetricsKey",
]

/** Glyph properties native create-font glyph data supplies. */
const NATIVE_GLYPH_KEYS = new Set([
	"glyphname",
	"layers",
	"export",
	"note",
	"kernLeft",
	"kernRight",
	"leftKerningGroup",
	"rightKerningGroup",
	...METRICS_KEY_PROPERTIES,
])
/** Master-layer properties native create-font layers supply. */
const NATIVE_LAYER_KEYS = new Set([
	"width",
	"shapes",
	"anchors",
	"paths",
	"components",
	...METRICS_KEY_PROPERTIES,
])
/** Root properties held natively or in their own interchange records. */
const SEPARATE_ROOT_KEYS = new Set([
	"glyphs",
	"classes",
	"featurePrefixes",
	"features",
])
const FEATURE_LISTS: readonly (readonly [GlyphsFeatureKind, string])[] = [
	["class", "classes"],
	["prefix", "featurePrefixes"],
	["feature", "features"],
]

/**
 * Whether Glyphs treats a glyph as a nonspacing mark, which it exports with
 * zero advance width. Explicit category keys win; otherwise Glyphs' glyph
 * data classifies combining characters, their suffixed variants, and glyphs
 * named like `acutecomb`.
 */
function isNonspacingMark(
	name: string,
	glyph: PlistDictionary,
	glyphByName: ReadonlyMap<string, PlistDictionary>,
	codePointsOf: (glyph: PlistDictionary) => readonly number[],
	seen = new Set<string>(),
): boolean {
	const category = string(glyph.category)
	if (category !== undefined)
		return category === "Mark" && string(glyph.subCategory) === "Nonspacing"
	if (
		codePointsOf(glyph).some((codePoint) =>
			/\p{Mn}|\p{Me}/u.test(String.fromCodePoint(codePoint)),
		)
	)
		return true
	const base = name.split(".")[0] ?? name
	const baseGlyph = glyphByName.get(base)
	if (base !== name && baseGlyph !== undefined && !seen.has(base)) {
		seen.add(name)
		return isNonspacingMark(base, baseGlyph, glyphByName, codePointsOf, seen)
	}
	return /comb$/u.test(base)
}

const MAXIMUM_COMPONENT_DEPTH = 64
const MAXIMUM_LAYER_CONTOURS = 10_000
const MAXIMUM_LAYER_POINTS = 2_000_000

/** Copy left side bearings as create-font derives them from loaded outlines. */
let sideBearingEditorCount = 0
function withDerivedSideBearings(source: EditorFontSource): EditorFontSource {
	sideBearingEditorCount += 1
	const editor = createFontEditorState({
		key: `glyphs-import/side-bearings/${sideBearingEditorCount}`,
	})
	editor.actions.load(source)
	const derived = editor.read.editorSource()
	if (derived === null) return source
	const bearings = new Map(
		derived.glyphs.flatMap((glyph) =>
			glyph.layers.map(
				(layer) =>
					[`${glyph.id}\0${layer.masterId}`, layer.leftSideBearing] as const,
			),
		),
	)
	return {
		...source,
		glyphs: source.glyphs.map((glyph) => ({
			...glyph,
			layers: glyph.layers.map((layer) => ({
				...layer,
				leftSideBearing:
					bearings.get(`${glyph.id}\0${layer.masterId}`) ??
					layer.leftSideBearing,
			})),
		})),
	}
}

interface GlyphDraft {
	readonly name: string
	readonly lexical: GlyphsPlistDictionary
	properties: GlyphsJson
	readonly layers: GlyphsJson[]
	readonly smoothNodes: PointId[]
	readonly shapeOrder: Record<MasterId, string>
}

/** Lower one parsed Glyphs source document into validated create-font data. */
export function lowerGlyphsSource(
	document: GlyphsSourceDocument,
	options: GlyphsImportOptions = {},
): GlyphsImportResult {
	const { formatVersion, root, tree } = document
	const errors: GlyphsImportDiagnostic[] = []
	const warnings: GlyphsImportDiagnostic[] = []
	const softDowngrades: SoftDowngrade[] = []
	const family = string(root.familyName)?.trim() || "Imported Font"
	const rawMasters = dictionaries(root.fontMaster ?? root.masters)
	if (rawMasters.length === 0) {
		return {
			ok: false,
			errors: [
				{
					severity: "error",
					code: "glyphs.invalid_value",
					path: "$.fontMaster",
					message: "The Glyphs source contains no font masters.",
				},
			],
		}
	}
	const definitions = axisDefinitions(root)
	const rawInstances = dictionaries(root.instances)
	const masterCoordinates = rawMasters.map((master) =>
		coordinates(master, definitions),
	)
	const instanceCoordinates = rawInstances.map((instance) =>
		resolvedInstanceCoordinates(
			instance,
			definitions,
			rawMasters,
			masterCoordinates,
		),
	)
	const declaredDefaults = definitions.map(
		(definition) => definition.defaultValue,
	)
	const namedRegularIndex = rawMasters.findIndex(
		(master) => (string(master.name) ?? string(master.weight)) === "Regular",
	)
	let defaultMasterIndex = namedRegularIndex >= 0 ? namedRegularIndex : 0
	if (declaredDefaults.some((value) => value !== undefined)) {
		const matchingMasterIndices = masterCoordinates.flatMap((location, index) =>
			declaredDefaults.every(
				(target, axisIndex) =>
					target === undefined || (location[axisIndex] ?? 0) === target,
			)
				? [index]
				: [],
		)
		if (matchingMasterIndices.length === 0)
			return {
				ok: false,
				errors: [
					{
						severity: "error",
						code: "glyphs.invalid_value",
						path: "$.axes",
						message:
							"Declared axis defaults must exactly match one font master; interpolating a complete default source is not supported.",
					},
				],
			}
		defaultMasterIndex = matchingMasterIndices.includes(namedRegularIndex)
			? namedRegularIndex
			: (matchingMasterIndices[0] as number)
	}
	const masterIds = rawMasters.map(
		(master, index) =>
			`master:${identifier(string(master.id) ?? `master-${index + 1}`)}` as MasterId,
	)
	const axes: EditorAxisSource[] = definitions.map((definition, axisIndex) => {
		const values = [...masterCoordinates, ...instanceCoordinates].map(
			(location) => location[axisIndex] ?? 0,
		)
		const defaultValue =
			definition.defaultValue ?? values[defaultMasterIndex] ?? 0
		const userMap = axisUserMap(
			definition.name,
			axisIndex,
			[...rawMasters, ...rawInstances],
			[...masterCoordinates, ...instanceCoordinates],
		)
		return {
			id: `axis:${identifier(definition.tag)}`,
			tag: definition.tag,
			name: definition.name,
			min: Math.min(defaultValue, ...values),
			default: defaultValue,
			max: Math.max(defaultValue, ...values),
			...(definition.hidden === undefined ? {} : { hidden: definition.hidden }),
			...(userMap === undefined ? {} : { userMap }),
		}
	})
	const masters: EditorMasterSource[] = rawMasters.map((master, index) => {
		const id = masterIds[index] as MasterId
		const name =
			string(master.name) ?? string(master.weight) ?? `Master ${index + 1}`
		if (index === defaultMasterIndex) return { id, kind: "default", name }
		return {
			id,
			kind: "source",
			name,
			location: Object.fromEntries(
				axes.map((axis, axisIndex) => [
					axis.id,
					masterCoordinates[index]?.[axisIndex] ?? 0,
				]),
			),
			support: { kind: "non-intermediate" },
		}
	})
	const glyphsMasterIds = rawMasters.map((master) => string(master.id))
	const knownMasterIds = new Set(glyphsMasterIds.flatMap((id) => id ?? []))

	// -------------------------------------------------------------------------
	// Glyph inventory

	const rawGlyphs = dictionaries(root.glyphs)
	const lexicalGlyphs = lexicalDictionaries(plistEntry(tree, "glyphs"))
	const glyphByName = new Map<string, PlistDictionary>()
	const glyphIndexByName = new Map<string, number>()
	const lexicalByName = new Map<string, GlyphsPlistDictionary>()
	let firstGuidePath: string | undefined
	let firstBackgroundPath: string | undefined
	let firstSpecialLayerPath: string | undefined
	let firstAlternateLayerPath: string | undefined
	for (const [index, glyph] of rawGlyphs.entries()) {
		const name = string(glyph.glyphname ?? glyph.glyphName)
		if (name === undefined || name === "") {
			errors.push({
				severity: "error",
				code: "glyphs.invalid_value",
				path: `$.glyphs[${index}].glyphname`,
				message: "Every glyph must have a non-empty glyph name.",
			})
			continue
		}
		if (glyphByName.has(name)) {
			errors.push({
				severity: "error",
				code: "glyphs.invalid_value",
				path: `$.glyphs[${index}].glyphname`,
				message: `Glyph name ${JSON.stringify(name)} is duplicated.`,
			})
			continue
		}
		glyphByName.set(name, glyph)
		glyphIndexByName.set(name, index)
		const lexical = lexicalGlyphs[index]
		if (lexical !== undefined) lexicalByName.set(name, lexical)
		for (const [layerIndex, layer] of dictionaries(glyph.layers).entries()) {
			const layerPath = `$.glyphs[${index}].layers[${layerIndex}]`
			if (
				array(layer.guides ?? layer.guideLines).length > 0 &&
				firstGuidePath === undefined
			)
				firstGuidePath = `${layerPath}.guides`
			if (layer.background !== undefined && firstBackgroundPath === undefined)
				firstBackgroundPath = `${layerPath}.background`
			const layerId = string(layer.layerId)
			if (layerId === undefined || knownMasterIds.has(layerId)) continue
			const attributes = dictionary(layer.attr)
			const alternate =
				attributes?.coordinates !== undefined ||
				attributes?.axisRules !== undefined ||
				/[[{]/u.test(string(layer.name) ?? "")
			if (alternate) firstAlternateLayerPath ??= layerPath
			else firstSpecialLayerPath ??= layerPath
		}
	}
	for (const [path, message] of [
		[
			firstGuidePath,
			"Layer guides are kept for Glyphs export but are not shown or edited in create-font.",
		],
		[
			firstBackgroundPath,
			"Layer backgrounds are kept for Glyphs export but are not shown or edited in create-font.",
		],
		[
			firstSpecialLayerPath,
			"Backup and other non-master layers are kept for Glyphs export but are not shown or edited in create-font.",
		],
		[
			firstAlternateLayerPath,
			"Brace and bracket layers are kept for Glyphs export, but create-font does not compile them, so built fonts lack their intermediate or alternate designs.",
		],
	] as const) {
		if (path !== undefined)
			warnings.push({
				severity: "warning",
				code: "glyphs.unsupported_data",
				path,
				message,
			})
	}
	const glyphIdByName = new Map(
		[...glyphByName.keys()].map(
			(name) => [name, `glyph:${identifier(name)}` as GlyphId] as const,
		),
	)

	// -------------------------------------------------------------------------
	// Component graph: references must exist, be acyclic, and stay bounded.

	const masterLayerOf = (
		glyph: PlistDictionary,
		glyphsMasterId: string,
	):
		| { readonly layer: PlistDictionary; readonly index: number }
		| undefined => {
		const layers = dictionaries(glyph.layers)
		const index = layers.findIndex(
			(item) =>
				string(item.layerId ?? item.associatedMasterId) === glyphsMasterId,
		)
		return index < 0 ? undefined : { layer: layers[index]!, index }
	}
	const references = new Map<string, Set<string>>()
	for (const [name, glyph] of glyphByName) {
		const refs = new Set<string>()
		for (const glyphsMasterId of knownMasterIds) {
			const found = masterLayerOf(glyph, glyphsMasterId)
			if (found === undefined) continue
			for (const [shapeIndex, shape] of layerShapes(found.layer).entries()) {
				if (!isComponentShape(shape)) continue
				const reference = string(shape.ref ?? shape.name) as string
				if (glyphByName.has(reference)) refs.add(reference)
				else
					errors.push({
						severity: "error",
						code: "glyphs.missing_component",
						path: `$.glyphs[${glyphIndexByName.get(name) ?? 0}].layers[${found.index}].shapes[${shapeIndex}]`,
						message: `Component ${JSON.stringify(reference)} does not refer to an imported glyph.`,
					})
			}
		}
		references.set(name, refs)
	}
	const depthByName = new Map<string, number>()
	const visiting: string[] = []
	let graphFailed = false
	const componentDepth = (name: string): number => {
		const known = depthByName.get(name)
		if (known !== undefined) return known
		const cycleStart = visiting.indexOf(name)
		if (cycleStart >= 0) {
			graphFailed = true
			errors.push({
				severity: "error",
				code: "glyphs.component_cycle",
				path: `$.glyphs[${glyphIndexByName.get(name) ?? 0}]`,
				message: `Component cycle detected: ${[...visiting.slice(cycleStart), name].join(" -> ")}.`,
			})
			return 0
		}
		if (visiting.length > MAXIMUM_COMPONENT_DEPTH) return 0
		visiting.push(name)
		let depth = 0
		for (const reference of references.get(name) ?? [])
			depth = Math.max(depth, componentDepth(reference) + 1)
		visiting.pop()
		depthByName.set(name, depth)
		return depth
	}
	for (const name of glyphByName.keys()) {
		if (componentDepth(name) < MAXIMUM_COMPONENT_DEPTH) continue
		graphFailed = true
		errors.push({
			severity: "error",
			code: "glyphs.resource_limit",
			path: `$.glyphs[${glyphIndexByName.get(name) ?? 0}]`,
			message: `Component nesting exceeds the maximum depth of ${MAXIMUM_COMPONENT_DEPTH}.`,
		})
		break
	}

	// -------------------------------------------------------------------------
	// Native glyphs and interchange drafts

	const unicodeStrings = (glyph: PlistDictionary): readonly string[] => {
		const rawUnicode = glyph.unicode ?? glyph.unicodes
		return Array.isArray(rawUnicode)
			? rawUnicode.flatMap((item) => string(item) ?? [])
			: string(rawUnicode) === undefined
				? []
				: formatVersion >= 3
					? [string(rawUnicode) as string]
					: (string(rawUnicode) as string).split(",")
	}
	const glyphCodePoints = (glyph: PlistDictionary): readonly number[] =>
		unicodeStrings(glyph).flatMap((unicode) => {
			const value = Number.parseInt(unicode, formatVersion >= 3 ? 10 : 16)
			return Number.isInteger(value) && value >= 0 && value <= 0x10ffff
				? [value]
				: []
		})

	const glyphs: EditorGlyphSource[] = []
	const drafts = new Map<GlyphId, GlyphDraft>()
	const cmap: EditorFontSource["cmap"][number][] = []
	const glyphNameById = new Map<string, string>()
	let omittedUnexportedUnicodeCount = 0
	let firstUnexportedUnicodePath: string | undefined
	for (const [name, glyph] of glyphByName) {
		const glyphIndex = glyphIndexByName.get(name) ?? 0
		const glyphPath = `$.glyphs[${glyphIndex}]`
		const id = glyphIdByName.get(name) as GlyphId
		const collidingName = glyphNameById.get(id)
		if (collidingName !== undefined) {
			errors.push({
				severity: "error",
				code: "glyphs.invalid_value",
				path: `${glyphPath}.glyphname`,
				message: `Glyph names ${JSON.stringify(collidingName)} and ${JSON.stringify(name)} map to the same create-font ID ${JSON.stringify(id)}.`,
			})
			continue
		}
		glyphNameById.set(id, name)
		const lexical = lexicalByName.get(name)
		const lexicalLayers = lexicalDictionaries(
			lexical === undefined ? undefined : plistEntry(lexical, "layers"),
		)
		const nativeLayerIndices = new Set<number>()
		const firstDowngrade = softDowngrades.length
		const draft: GlyphDraft = {
			name,
			lexical: lexical ?? { kind: "dictionary", entries: [], inline: false },
			properties: {},
			layers: [],
			smoothNodes: [],
			shapeOrder: {},
		}
		const layers: EditorGlyphLayerSource[] = []
		for (
			let masterIndex = 0;
			masterIndex < rawMasters.length;
			masterIndex += 1
		) {
			const glyphsMasterId = glyphsMasterIds[masterIndex]
			const masterId = masterIds[masterIndex]
			if (glyphsMasterId === undefined || masterId === undefined) continue
			const found = masterLayerOf(glyph, glyphsMasterId)
			if (found === undefined) {
				errors.push({
					severity: "error",
					code: "glyphs.missing_layer",
					path: `${glyphPath}.layers`,
					message: `Glyph ${JSON.stringify(name)} has no geometry for master ${JSON.stringify(glyphsMasterId)}.`,
				})
				continue
			}
			nativeLayerIndices.add(found.index)
			const { layer } = found
			const layerPath = `${glyphPath}.layers[${found.index}]`
			const prefix = `${identifier(name)}:${identifier(glyphsMasterId)}`
			const contours: NativeContour[] = []
			const components: EditorComponentSource[] = []
			let order = ""
			for (const [shapeIndex, shape] of layerShapes(layer).entries()) {
				const shapePath = `${layerPath}.shapes[${shapeIndex}]`
				if (isComponentShape(shape)) {
					order += "c"
					const reference = string(shape.ref ?? shape.name) as string
					const referenceId = glyphIdByName.get(reference)
					if (referenceId === undefined) continue
					const component = convertComponent(
						shape,
						`component:${prefix}:${shapeIndex}`,
						referenceId,
						shapePath,
						errors,
					)
					if (component !== undefined) components.push(component)
					continue
				}
				if (shape.nodes === undefined) continue
				order += "p"
				const contour = convertPath(
					shape,
					`${prefix}:${shapeIndex}`,
					shapePath,
					errors,
					softDowngrades,
				)
				if (contour !== undefined) contours.push(contour)
			}
			if (!/^p*c*$/u.test(order)) draft.shapeOrder[masterId] = order
			const anchors: EditorAnchorSource[] = []
			const anchorNames = new Set<string>()
			for (const [anchorIndex, anchor] of dictionaries(
				layer.anchors,
			).entries()) {
				const anchorName = string(anchor.name)
				const position =
					anchor.pos === undefined
						? (legacyPoint(anchor.position) ?? [0, 0])
						: tupleNumbers(anchor.pos, 2)
				if (
					anchorName === undefined ||
					position === undefined ||
					anchorNames.has(anchorName)
				) {
					errors.push({
						severity: "error",
						code: "glyphs.invalid_value",
						path: `${layerPath}.anchors[${anchorIndex}]`,
						message:
							anchorName !== undefined && anchorNames.has(anchorName)
								? `Anchor ${JSON.stringify(anchorName)} appears more than once in this layer.`
								: "An anchor must have a name and a finite position.",
					})
					continue
				}
				anchorNames.add(anchorName)
				anchors.push({
					id: `anchor:${prefix}:${identifier(anchorName)}` as AnchorId,
					name: anchorName,
					x: position[0]!,
					y: position[1]!,
				})
			}
			layers.push({
				masterId,
				advanceWidth: number(layer.width) ?? 0,
				leftSideBearing: 0,
				contours,
				...(components.length === 0 ? {} : { components }),
				...(anchors.length === 0 ? {} : { anchors }),
				...metricsKeysOf(layer),
			})
		}
		draft.smoothNodes.push(
			...softDowngrades.slice(firstDowngrade).map((item) => item.pointId),
		)
		const glyphExports = enabled(glyph.export, true)
		const note = string(glyph.note)
		const nonspacingMark = isNonspacingMark(
			name,
			glyph,
			glyphByName,
			glyphCodePoints,
		)
		glyphs.push({
			id,
			name,
			export: glyphExports,
			...(nonspacingMark ? { category: "nonspacing-mark" as const } : {}),
			...kerningGroupsOf(glyph),
			...metricsKeysOf(glyph),
			...(note === undefined ? {} : { note }),
			layers,
		})
		const format = formatVersion
		const omitGlyph = new Set(NATIVE_GLYPH_KEYS)
		if (glyphExports) omitGlyph.add("unicode")
		draft.properties = residualJson(draft.lexical, omitGlyph, format)
		draft.layers.push(
			...lexicalLayers.map((layer, layerIndex) =>
				residualJson(
					layer,
					nativeLayerIndices.has(layerIndex)
						? NATIVE_LAYER_KEYS
						: new Set<string>(),
					format,
				),
			),
		)
		drafts.set(id, draft)

		for (const unicode of unicodeStrings(glyph)) {
			const syntax = formatVersion >= 3 ? /^[0-9]+$/u : /^[0-9A-Fa-f]+$/u
			const codePoint = syntax.test(unicode)
				? Number.parseInt(unicode, formatVersion >= 3 ? 10 : 16)
				: Number.NaN
			if (
				!Number.isInteger(codePoint) ||
				codePoint < 0 ||
				codePoint > 0x10ffff ||
				(codePoint >= 0xd800 && codePoint <= 0xdfff)
			) {
				errors.push({
					severity: "error",
					code: "glyphs.invalid_value",
					path: `${glyphPath}.unicode`,
					message: `Unicode value ${JSON.stringify(unicode)} is not a valid ${formatVersion >= 3 ? "decimal" : "hexadecimal"} scalar value for Glyphs format ${formatVersion}.`,
				})
				continue
			}
			if (!glyphExports) {
				omittedUnexportedUnicodeCount += 1
				firstUnexportedUnicodePath ??= `${glyphPath}.unicode`
				continue
			}
			cmap.push({ codePoint, glyphId: id })
		}
	}

	// Component expansion stays bounded so compiled layers stay tractable.
	if (!graphFailed) {
		const glyphById = new Map(glyphs.map((glyph) => [glyph.id, glyph]))
		const sizes = new Map<string, { contours: number; points: number }>()
		const layerSize = (
			glyphId: GlyphId,
			masterId: MasterId,
		): { contours: number; points: number } => {
			const key = `${glyphId}\0${masterId}`
			const known = sizes.get(key)
			if (known !== undefined) return known
			const layer = glyphById
				.get(glyphId)
				?.layers.find((item) => item.masterId === masterId)
			const size = { contours: 0, points: 0 }
			for (const contour of layer?.contours ?? []) {
				size.contours += 1
				size.points += contour.points.length
			}
			for (const component of layer?.components ?? []) {
				const nested = layerSize(component.glyphId, masterId)
				size.contours += nested.contours
				size.points += nested.points
			}
			sizes.set(key, size)
			return size
		}
		search: for (const glyph of glyphs)
			for (const layer of glyph.layers) {
				const size = layerSize(glyph.id, layer.masterId)
				if (
					size.contours <= MAXIMUM_LAYER_CONTOURS &&
					size.points <= MAXIMUM_LAYER_POINTS
				)
					continue
				errors.push({
					severity: "error",
					code: "glyphs.resource_limit",
					path: `$.glyphs[${glyphIndexByName.get(glyph.name) ?? 0}]`,
					message:
						size.contours > MAXIMUM_LAYER_CONTOURS
							? `Expanded component layer exceeds ${MAXIMUM_LAYER_CONTOURS.toLocaleString("en-US")} contours.`
							: `Expanded component layer exceeds ${MAXIMUM_LAYER_POINTS.toLocaleString("en-US")} points.`,
				})
				break search
			}
	}

	if (firstUnexportedUnicodePath !== undefined)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: firstUnexportedUnicodePath,
			message: `${omittedUnexportedUnicodeCount} Unicode mapping${omittedUnexportedUnicodeCount === 1 ? " was" : "s were"} left out of the character map because exported fonts cannot map characters to non-exporting glyphs; Glyphs export keeps them.`,
		})
	// Glyphs maps U+00A0 to `space` on export when no glyph claims it.
	const synthesizedCodePoints: { codePoint: number; glyphId: GlyphId }[] = []
	const spaceGlyph = glyphs.find(
		(glyph) => glyph.name === "space" && glyph.export,
	)
	if (
		spaceGlyph !== undefined &&
		!cmap.some((entry) => entry.codePoint === 0xa0) &&
		![...glyphByName.values()].some((glyph) =>
			glyphCodePoints(glyph).includes(0xa0),
		)
	) {
		cmap.push({ codePoint: 0xa0, glyphId: spaceGlyph.id })
		synthesizedCodePoints.push({ codePoint: 0xa0, glyphId: spaceGlyph.id })
	}
	const fileGlyphOrder = glyphs.map((glyph) => glyph.id)
	const glyphOrder = array(customParameters(root).get("glyphOrder")).flatMap(
		(item) => string(item) ?? [],
	)
	if (glyphOrder.length > 0) {
		const order = new Map(glyphOrder.map((name, index) => [name, index]))
		glyphs.sort(
			(a, b) =>
				(order.get(a.name) ?? Number.MAX_SAFE_INTEGER) -
				(order.get(b.name) ?? Number.MAX_SAFE_INTEGER),
		)
	}
	const synthesizedGlyphs: GlyphId[] = []
	const notdefIndex = glyphs.findIndex((glyph) => glyph.name === ".notdef")
	if (notdefIndex < 0) {
		glyphs.unshift({
			id: "glyph:.notdef",
			name: ".notdef",
			export: true,
			layers: masterIds.map((masterId) => ({
				masterId,
				advanceWidth: Math.round((number(root.unitsPerEm) ?? 1000) / 2),
				leftSideBearing: 0,
				contours: [],
			})),
		})
		synthesizedGlyphs.push("glyph:.notdef")
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.glyphs",
			message:
				"A minimal .notdef glyph was synthesized at glyph ID 0 because the Glyphs source did not contain one; Glyphs export leaves it out.",
		})
	} else if (notdefIndex > 0) {
		const [notdef] = glyphs.splice(notdefIndex, 1)
		if (notdef !== undefined) glyphs.unshift(notdef)
	}
	if (softDowngrades.length > 0)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: softDowngrades[0]!.path,
			message: `${softDowngrades.length} approximately smooth node${softDowngrades.length === 1 ? " was" : "s were"} preserved geometrically and imported as hard because create-font soft handles must be exactly collinear and opposed; Glyphs export keeps them smooth.`,
		})

	// -------------------------------------------------------------------------
	// Font-level data

	const defaultMaster = rawMasters[defaultMasterIndex] as PlistDictionary
	const kerning: EditorKerningPairSource[] = []
	const kerningSource = dictionary(root.kerningLTR ?? root.kerning)
	const kerningKey = root.kerningLTR === undefined ? "kerning" : "kerningLTR"
	const masterIdOfGlyphsId = new Map(
		rawMasters.map((master, index) => [
			string(master.id) ?? "",
			masterIds[index]!,
		]),
	)
	const glyphIdOfName = new Map(glyphs.map((glyph) => [glyph.name, glyph.id]))
	const kerningSide = (key: string): EditorKerningSide | undefined => {
		const match = /^@MMK_[LR]_(.+)$/u.exec(key)
		if (match !== null) return kerningGroupRef(match[1]!)
		return glyphIdOfName.get(key)
	}
	const pairIndex = new Map<string, number>()
	for (const [glyphsMasterId, masterKerning] of Object.entries(
		kerningSource ?? {},
	)) {
		const masterId = masterIdOfGlyphsId.get(glyphsMasterId)
		const path = `$.${kerningKey}[${JSON.stringify(glyphsMasterId)}]`
		if (masterId === undefined) {
			warnings.push({
				severity: "warning",
				code: "glyphs.unsupported_kerning",
				path,
				message: "Kerning for an unknown master was omitted.",
			})
			continue
		}
		for (const [leftKey, rightValue] of Object.entries(
			dictionary(masterKerning) ?? {},
		)) {
			for (const [rightKey, rawValue] of Object.entries(
				dictionary(rightValue) ?? {},
			)) {
				const amount = number(rawValue)
				const left = kerningSide(leftKey)
				const right = kerningSide(rightKey)
				if (amount === undefined || left === undefined || right === undefined) {
					warnings.push({
						severity: "warning",
						code: "glyphs.unsupported_kerning",
						path: `${path}[${JSON.stringify(leftKey)}][${JSON.stringify(rightKey)}]`,
						message:
							"Kerning with an unknown glyph or a non-numeric value was omitted.",
					})
					continue
				}
				const value = Math.max(-32_768, Math.min(32_767, Math.round(amount)))
				const key = kerningPairKey(left, right)
				const index = pairIndex.get(key)
				if (index === undefined) {
					pairIndex.set(key, kerning.length)
					kerning.push({ left, right, values: { [masterId]: value } })
				} else {
					const pair = kerning[index]!
					kerning[index] = {
						left,
						right,
						values: { ...pair.values, [masterId]: value },
					}
				}
			}
		}
	}

	const instances: EditorInstanceSource[] = rawInstances.map(
		(instance, index) => {
			const postScriptName = string(
				instance.postscriptFontName ?? instance.postScriptName,
			)
			return {
				id: `instance:${identifier(string(instance.name) ?? `instance-${index + 1}`)}`,
				name: string(instance.name) ?? `Instance ${index + 1}`,
				coordinates: Object.fromEntries(
					axes.map((axis, axisIndex) => [
						axis.id,
						instanceCoordinates[index]?.[axisIndex] ?? axis.default,
					]),
				),
				...(postScriptName === undefined ? {} : { postScriptName }),
			}
		},
	)
	const parameterizedInstanceIndex = rawInstances.findIndex(
		(instance) =>
			[...customParameters(instance).keys()].some(
				(name) => name !== "Axis Location",
			) || instance.instanceInterpolations !== undefined,
	)
	if (parameterizedInstanceIndex >= 0)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: `$.instances[${parameterizedInstanceIndex}]`,
			message:
				"Instance export parameters and interpolation recipes are not represented by create-font; design coordinates were preserved.",
		})
	const metricsByMaster = rawMasters.map((master) => ({
		baseline: masterMetric(root, master, "baseline", "baseline"),
		ascender: masterMetric(root, master, "ascender", "ascender"),
		capHeight: masterMetric(root, master, "cap height", "capHeight"),
		descender: masterMetric(root, master, "descender", "descender"),
		italicAngle: masterMetric(root, master, "italic angle", "italicAngle"),
		xHeight: masterMetric(root, master, "x-height", "xHeight"),
	}))
	if (
		metricsByMaster.some((metrics) =>
			(["ascender", "capHeight", "descender", "xHeight"] as const).some(
				(key) =>
					metrics[key]?.pos !== metricsByMaster[defaultMasterIndex]?.[key]?.pos,
			),
		)
	)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.fontMaster",
			message:
				"Line metrics use the default master. CFF2 hints retain master-specific alignment zones.",
		})
	// OpenType line metrics are master custom parameters in Glyphs. create-font
	// writes one set to both hhea and OS/2, so differences are reported.
	const lineMetricsByMaster = rawMasters.map((master) => {
		const masterParameters = customParameters(master)
		const value = (name: string) => number(masterParameters.get(name))
		return {
			typoAscender: value("typoAscender"),
			typoDescender: value("typoDescender"),
			typoLineGap: value("typoLineGap"),
			hheaAscender: value("hheaAscender"),
			hheaDescender: value("hheaDescender"),
			hheaLineGap: value("hheaLineGap"),
		}
	})
	const defaultLineMetrics = lineMetricsByMaster[defaultMasterIndex]
	if (
		lineMetricsByMaster.some(
			(lineMetrics) => !sameLineMetrics(lineMetrics, defaultLineMetrics),
		)
	)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.fontMaster",
			message:
				"Per-master typographic and hhea metrics are not represented by create-font; the default master's values were used.",
		})
	if (
		defaultLineMetrics !== undefined &&
		(["Ascender", "Descender", "LineGap"] as const).some((suffix) => {
			const hhea = defaultLineMetrics[`hhea${suffix}`]
			return hhea !== undefined && hhea !== defaultLineMetrics[`typo${suffix}`]
		})
	)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: `$.fontMaster[${defaultMasterIndex}].customParameters`,
			message:
				"hhea metrics that differ from the typographic metrics are not represented by create-font; builds write the typographic values to both tables, and Glyphs export keeps the hhea parameters.",
		})
	const parameters = customParameters(root)
	const defaultMetrics = metricsByMaster[defaultMasterIndex]
	const subfamily =
		string(defaultMaster.name) ?? string(defaultMaster.weight) ?? "Regular"
	const major = number(root.versionMajor) ?? 1
	const minor = number(root.versionMinor) ?? 0
	const revision = major + minor / 1000
	// Glyphs' versionMinor holds the revision's three decimals, which
	// create-font reads as minor × 10 + patch: 1.005 is 1.0.5, 0.040 is 0.4.0.
	const glyphsVersion = parseFontVersion(
		Number.isInteger(major) &&
			Number.isInteger(minor) &&
			minor >= 0 &&
			minor < 1000
			? `${major}.${Math.floor(minor / 10)}.${minor % 10}`
			: "",
	)
	if (!glyphsVersion.ok)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.versionMinor",
			message: `Glyphs' version ${major}.${minor} has no semantic version; the font uses 1.0.0.`,
		})
	// create-font settings Glyphs has no field for, kept in the font's userData.
	const createFontData = dictionary(
		dictionary(root.userData)?.[CREATE_FONT_USER_DATA_KEY],
	)
	const versionText = string(createFontData?.version)
	const parsedVersion =
		versionText === undefined ? undefined : parseFontVersion(versionText)
	if (parsedVersion !== undefined && !parsedVersion.ok)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: `$.userData.${CREATE_FONT_USER_DATA_KEY}.version`,
			message: `The create-font version was ignored: ${parsedVersion.message}`,
		})
	const userDataVersion =
		parsedVersion?.ok === true ? parsedVersion.value : undefined
	if (
		userDataVersion !== undefined &&
		fontRevisionOf(userDataVersion) !== revision
	)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.versionMinor",
			message: `Glyphs' version ${major}.${String(minor).padStart(3, "0")} differs from the create-font version ${userDataVersion.text}; the font uses ${userDataVersion.text}.`,
		})
	const version =
		userDataVersion?.text ??
		(glyphsVersion.ok ? glyphsVersion.value.text : "1.0.0")
	const glyphsDate = string(root.date)
	const createdAt =
		(glyphsDate === undefined
			? undefined
			: createdAtOfGlyphsDate(glyphsDate)) ?? options.createdAt
	if (createdAt === undefined)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.date",
			message: `The font has no readable creation date${glyphsDate === undefined ? "" : ` ("${glyphsDate}")`}; it uses the Unix epoch.`,
		})
	const versionInFamilyName =
		createFontData !== undefined &&
		enabled(createFontData.versionInFamilyName, false)
	const ascender = defaultMetrics?.ascender?.pos ?? 800
	const descender = defaultMetrics?.descender?.pos ?? -200
	const xHeight = defaultMetrics?.xHeight?.pos ?? Math.round(ascender * 0.625)
	const capHeight =
		defaultMetrics?.capHeight?.pos ?? Math.round(ascender * 0.875)
	// The user value: OS/2 classes and slant angles are in user coordinates.
	const axisDefault = (tag: string): number | undefined => {
		const axis = axes.find((candidate) => candidate.tag === tag)
		return axis === undefined
			? undefined
			: designToUser(axis.userMap, axis.default)
	}
	const slantDefault = axisDefault("slnt")
	const italicDefault = axisDefault("ital")
	const italicAngle =
		slantDefault ??
		number(root.italicAngle) ??
		defaultMetrics?.italicAngle?.pos ??
		0

	// Windows metrics cover every control point of every resolved outline,
	// including components placed by their transforms.
	const glyphById = new Map(glyphs.map((glyph) => [glyph.id, glyph]))
	const yExtents = new Map<string, readonly [number, number] | null>()
	const layerYExtent = (
		glyphId: GlyphId,
		masterId: MasterId,
	): readonly [number, number] | null => {
		const key = `${glyphId}\0${masterId}`
		if (yExtents.has(key)) return yExtents.get(key)!
		yExtents.set(key, null)
		const layer = glyphById
			.get(glyphId)
			?.layers.find((item) => item.masterId === masterId)
		let minimum = Number.POSITIVE_INFINITY
		let maximum = Number.NEGATIVE_INFINITY
		const include = (y: number): void => {
			minimum = Math.min(minimum, y)
			maximum = Math.max(maximum, y)
		}
		for (const contour of layer?.contours ?? [])
			for (const point of contour.points) {
				include(point.y)
				if (point.incoming !== undefined) include(point.y + point.incoming.y)
				if (point.outgoing !== undefined) include(point.y + point.outgoing.y)
			}
		for (const component of layer?.components ?? []) {
			const transform = componentTransform(component)
			const nested = resolvedControlPoints(component.glyphId, masterId)
			for (const point of nested) include(transformPoint(transform, point).y)
		}
		const extent: readonly [number, number] | null =
			minimum <= maximum ? [minimum, maximum] : null
		yExtents.set(key, extent)
		return extent
	}
	const controlPoints = new Map<string, readonly { x: number; y: number }[]>()
	const resolvedControlPoints = (
		glyphId: GlyphId,
		masterId: MasterId,
	): readonly { x: number; y: number }[] => {
		const key = `${glyphId}\0${masterId}`
		const known = controlPoints.get(key)
		if (known !== undefined) return known
		controlPoints.set(key, [])
		const layer = glyphById
			.get(glyphId)
			?.layers.find((item) => item.masterId === masterId)
		const points: { x: number; y: number }[] = []
		for (const contour of layer?.contours ?? [])
			for (const point of contour.points) {
				points.push({ x: point.x, y: point.y })
				if (point.incoming !== undefined)
					points.push({
						x: point.x + point.incoming.x,
						y: point.y + point.incoming.y,
					})
				if (point.outgoing !== undefined)
					points.push({
						x: point.x + point.outgoing.x,
						y: point.y + point.outgoing.y,
					})
			}
		for (const component of layer?.components ?? []) {
			const transform = componentTransform(component)
			for (const point of resolvedControlPoints(component.glyphId, masterId))
				points.push(transformPoint(transform, point))
		}
		controlPoints.set(key, points)
		return points
	}
	let outlineMaximumY = 0
	let outlineMinimumY = 0
	if (errors.length === 0)
		for (const glyph of glyphs)
			for (const layer of glyph.layers) {
				const extent = layerYExtent(glyph.id, layer.masterId)
				if (extent === null) continue
				outlineMinimumY = Math.min(outlineMinimumY, extent[0])
				outlineMaximumY = Math.max(outlineMaximumY, extent[1])
			}
	// A mark above reaches beyond its base's outline, so the highest exported
	// `top` anchor on a base, with each exported mark that attaches there,
	// counts too: k + U+0302 must fit even without a precomposed k̂. Marks
	// below and overlays are left out, since pairs such as g + U+0327 would
	// widen the metrics for text nobody writes.
	if (errors.length === 0) {
		const isMark = (glyph: (typeof glyphs)[number]): boolean =>
			glyph.layers.some((layer) =>
				(layer.anchors ?? []).some((anchor) => anchor.name.startsWith("_")),
			)
		const exported = glyphs.filter((glyph) => glyph.export)
		const marks = exported.filter(isMark)
		const bases = exported.filter((glyph) => !isMark(glyph))
		for (const masterId of new Set(
			glyphs.flatMap((glyph) => glyph.layers.map((layer) => layer.masterId)),
		)) {
			const anchorOf = (
				glyph: (typeof glyphs)[number],
				name: string,
			): number | undefined =>
				glyph.layers
					.find((layer) => layer.masterId === masterId)
					?.anchors?.find((anchor) => anchor.name === name)?.y
			const tops = bases.flatMap((glyph) => anchorOf(glyph, "top") ?? [])
			if (tops.length === 0) continue
			const highest = Math.max(...tops)
			for (const mark of marks) {
				const attach = anchorOf(mark, "_top")
				const extent = layerYExtent(mark.id, masterId)
				if (attach === undefined || extent === null) continue
				outlineMaximumY = Math.max(
					outlineMaximumY,
					highest - attach + extent[1],
				)
			}
		}
	}
	const metricAscenders = metricsByMaster.flatMap((metrics) =>
		metrics.ascender === undefined ? [] : [metrics.ascender.pos],
	)
	const metricDescenders = metricsByMaster.flatMap((metrics) =>
		metrics.descender === undefined ? [] : [metrics.descender.pos],
	)
	const winAscent = Math.ceil(
		Math.max(0, ascender, ...metricAscenders, outlineMaximumY),
	)
	const winDescent = Math.ceil(
		Math.max(
			0,
			-descender,
			...metricDescenders.map((value) => -value),
			-outlineMinimumY,
		),
	)
	const weightAxisIndex = definitions.findIndex(
		(definition) => definition.tag === "wght",
	)
	const defaultWeight =
		axisDefault("wght") ??
		number(defaultMaster.weightValue) ??
		(weightAxisIndex < 0
			? 400
			: (masterCoordinates[defaultMasterIndex]?.[weightAxisIndex] ?? 400))
	const widthDefault = axisDefault("wdth")
	const italic =
		italicDefault === undefined
			? slantDefault === undefined && italicAngle !== 0
			: italicDefault !== 0
	const overshootDepth = (value: number | undefined): number =>
		Math.min(16_383, Math.max(0, Math.round(Math.abs(value ?? 0))))
	const zoneKeys = [
		"baseline",
		"ascender",
		"capHeight",
		"descender",
		"xHeight",
	] as const
	const extraByMaster = rawMasters.map((master, i) =>
		extraZones(
			root,
			master,
			zoneKeys.flatMap((k) => metricsByMaster[i]?.[k]?.pos ?? []),
		),
	)
	const defaultExtra = extraByMaster[defaultMasterIndex] ?? []
	const mastersWithZones = masters.map((master, i) => {
		const zones: EditorAlignmentZone[] = []
		for (const key of zoneKeys) {
			const current = metricsByMaster[i]?.[key]
			const base = defaultMetrics?.[key]
			if (
				!current ||
				!base ||
				(!current.over && !base.over) ||
				(current.pos === base.pos && current.over === base.over)
			)
				continue
			zones.push({
				name: key,
				position: current.pos,
				overshoot:
					(key === "baseline" || key === "descender" ? -1 : 1) *
					overshootDepth(current.over),
			})
		}
		for (const zone of extraByMaster[i] ?? []) {
			const base = defaultExtra.find((z) => z.name === zone.name)
			if (
				i === defaultMasterIndex ||
				(base &&
					(base.position !== zone.position ||
						base.overshoot !== zone.overshoot))
			)
				zones.push(zone)
		}
		return {
			...master,
			...masterStemWidths(root, rawMasters[i]!),
			...(zones.length ? { alignmentZones: zones } : {}),
		}
	})
	const legacy = legacyFontNames(family, subfamily)
	const source: EditorFontSource = {
		format: "create-font.editor",
		editorVersion: CREATE_FONT_EDITOR_VERSION,
		version,
		createdAt: createdAt ?? "1970-01-01T00:00:00Z",
		names: {
			...legacy,
			...readFontNameProperties(root, formatVersion, parameters),
			...(versionInFamilyName ? { versionInFamilyName } : {}),
			fullName: `${family} ${subfamily}`,
			// Glyphs keeps a short vendor ID unpadded; OS/2 pads it to four bytes.
			vendorId: (string(parameters.get("vendorID")) ?? "NONE").padEnd(4, " "),
			postScriptName: `${postScriptFamilyName(family)}-${postScriptFamilyName(subfamily)}`,
			typographicFamily: family,
			typographicSubfamily: subfamily,
		},
		metrics: {
			unitsPerEm: number(root.unitsPerEm) ?? 1000,
			lowestPpem: number(parameters.get("lowestRecPPEM")) ?? 8,
			ascender,
			descender,
			lineGap: defaultLineMetrics?.typoLineGap ?? 0,
			...(defaultLineMetrics?.typoAscender === undefined
				? {}
				: { typoAscender: defaultLineMetrics.typoAscender }),
			...(defaultLineMetrics?.typoDescender === undefined
				? {}
				: { typoDescender: defaultLineMetrics.typoDescender }),
			winAscent,
			winDescent,
			xHeight,
			capHeight,
			underlinePosition: number(parameters.get("underlinePosition")) ?? -100,
			underlineThickness: number(parameters.get("underlineThickness")) ?? 50,
			overshoots: {
				baseline: overshootDepth(defaultMetrics?.baseline?.over),
				ascender: overshootDepth(defaultMetrics?.ascender?.over),
				descender: overshootDepth(defaultMetrics?.descender?.over),
				winAscent: 0,
				winDescent: 0,
				xHeight: overshootDepth(defaultMetrics?.xHeight?.over),
				capHeight: overshootDepth(defaultMetrics?.capHeight?.over),
				underlinePosition: 0,
			},
		},
		style: {
			weightClass: defaultWeight,
			widthClass:
				widthDefault === undefined ? 5 : widthClassForWidth(widthDefault),
			italic,
			// Style linking follows the legacy subfamily: a Black default is
			// the Regular of "Family Black", so it isn't flagged bold.
			bold: legacy.subfamily.startsWith("Bold"),
			oblique: slantDefault !== undefined && slantDefault !== 0 && !italic,
			italicAngle,
			...monospacedAndPanose(parameters, warnings),
		},
		axes,
		masters: mastersWithZones,
		defaultMasterId: masterIds[defaultMasterIndex] as MasterId,
		instances,
		glyphs,
		cmap,
		...(kerning.length === 0 ? {} : { kerning }),
	}
	if (errors.length > 0)
		return {
			ok: false,
			errors: errors as [GlyphsImportDiagnostic, ...GlyphsImportDiagnostic[]],
		}
	const validated = validateEditorFontSource(source)
	if (!validated.ok) {
		return {
			ok: false,
			errors: validated.errors.map((error) => ({
				severity: "error",
				code: "glyphs.invalid_value",
				path: error.path,
				message: `Imported source is invalid: ${error.message}`,
			})) as [GlyphsImportDiagnostic, ...GlyphsImportDiagnostic[]],
		}
	}
	const imported = withDerivedSideBearings(validated.value)

	// -------------------------------------------------------------------------
	// Features: compiled entries share one project file; the rest stay in
	// interchange.

	const featureEntries: {
		readonly kind: GlyphsFeatureKind
		readonly name: string
		readonly code: string
		readonly disabled: boolean
		readonly lexical: GlyphsPlistDictionary
	}[] = []
	for (const [kind, key] of FEATURE_LISTS) {
		const semantic = dictionaries(root[key])
		const lexical = lexicalDictionaries(plistEntry(tree, key))
		for (const [index, item] of semantic.entries()) {
			featureEntries.push({
				kind,
				name:
					(kind === "feature"
						? string(item.tag ?? item.name)
						: string(item.name)) ?? "",
				code: string(item.code) ?? "",
				disabled: enabled(item.disabled, false),
				lexical: lexical[index] ?? {
					kind: "dictionary",
					entries: [],
					inline: false,
				},
			})
		}
	}
	const compiledSections: GlyphsFeatureSection[] = featureEntries
		.filter((entry) => !entry.disabled)
		.map(({ kind, name, code }) => ({ kind, name, code }))
	let featureText: string | undefined
	if (compiledSections.length > 0) {
		const candidate = writeGlyphsFeatureFile(compiledSections)
		const analysis = analyzeFeaProject({
			entries: [GLYPHS_FEATURE_PATH],
			glyphs: imported.glyphs.map((glyph, id) => ({
				id,
				name: glyph.name,
				export: glyph.export,
			})),
			sources: new Map([[GLYPHS_FEATURE_PATH, candidate]]),
		})
		if (analysis.ok) featureText = candidate
		else {
			const first = analysis.diagnostics.find(
				(diagnostic) => diagnostic.severity === "error",
			)
			warnings.push({
				severity: "warning",
				code: "glyphs.unsupported_feature",
				path: "$.features",
				message: `Glyphs feature code is not in create-font's supported subset yet, so it is kept for Glyphs export but not compiled into built fonts${first === undefined ? "." : `: ${first.message}`}`,
			})
		}
	}
	const features: GlyphsInterchangeFeature[] = featureEntries.map((entry) => ({
		kind: entry.kind,
		name: entry.name,
		properties: residualJson(entry.lexical, new Set(["code"]), formatVersion),
		...(entry.disabled || featureText === undefined
			? { code: entry.code }
			: { importedCode: entry.code }),
	}))

	// -------------------------------------------------------------------------
	// Interchange: keep each glyph's original serialization wherever native
	// data cannot regenerate it exactly.

	const masterMap = Object.fromEntries(
		masterIds.flatMap((masterId, index) =>
			glyphsMasterIds[index] === undefined
				? []
				: [[masterId, glyphsMasterIds[index]] as const],
		),
	) as Record<MasterId, string>
	const context: GlyphWriteContext = {
		format: formatVersion,
		glyphNames: new Map(imported.glyphs.map((glyph) => [glyph.id, glyph.name])),
		glyphsMasterIds: new Map(Object.entries(masterMap)) as ReadonlyMap<
			MasterId,
			string
		>,
	}
	// Code points as the Glyphs file records them, without those Glyphs adds
	// on export; export reads the native character map the same way.
	const codePointsByGlyph = new Map<GlyphId, number[]>()
	for (const entry of imported.cmap) {
		if (
			synthesizedCodePoints.some(
				(item) =>
					item.codePoint === entry.codePoint && item.glyphId === entry.glyphId,
			)
		)
			continue
		const list = codePointsByGlyph.get(entry.glyphId) ?? []
		list.push(entry.codePoint)
		codePointsByGlyph.set(entry.glyphId, list)
	}
	const interchangeGlyphs = new Map<GlyphId, GlyphsInterchangeGlyph>()
	let regeneratedCount = 0
	for (const glyph of imported.glyphs) {
		const draft = drafts.get(glyph.id)
		if (draft === undefined) continue
		const codePoints = (codePointsByGlyph.get(glyph.id) ?? []).toSorted(
			(a, b) => a - b,
		)
		const record: GlyphsInterchangeGlyph = {
			format: GLYPHS_INTERCHANGE_FORMAT,
			version: GLYPHS_INTERCHANGE_VERSION,
			glyphId: glyph.id,
			properties: draft.properties,
			layers: draft.layers,
			...(draft.smoothNodes.length === 0
				? {}
				: { smoothNodes: draft.smoothNodes }),
			...(Object.keys(draft.shapeOrder).length === 0
				? {}
				: { shapeOrder: draft.shapeOrder }),
		}
		// Exporting format 2 is refused, so its glyphs need no fallback.
		if (formatVersion === 2) {
			regeneratedCount += 1
			interchangeGlyphs.set(glyph.id, record)
			continue
		}
		const original = writeGlyphsPlist(draft.lexical, formatVersion)
		let regenerated: string | undefined
		try {
			regenerated = writeGlyphsPlist(
				writeGlyphDictionary(glyph, codePoints, record, context),
				formatVersion,
			)
		} catch {
			regenerated = undefined
		}
		if (regenerated === original) {
			regeneratedCount += 1
			interchangeGlyphs.set(glyph.id, record)
		} else
			interchangeGlyphs.set(glyph.id, {
				...record,
				original: {
					fingerprint: glyphFingerprint(glyph, codePoints),
					glyph: encodeGlyphsJson(draft.lexical, "$", formatVersion),
				},
			})
	}
	const fallbackCount = interchangeGlyphs.size - regeneratedCount
	if (fallbackCount > 0)
		warnings.push({
			severity: "warning",
			code: "glyphs.unsupported_data",
			path: "$.glyphs",
			message: `${fallbackCount} glyph${fallbackCount === 1 ? " uses" : "s use"} Glyphs data create-font cannot regenerate exactly; ${fallbackCount === 1 ? "it is" : "they are"} exported exactly as imported until edited in create-font.`,
		})
	const interchange: GlyphsInterchange = {
		font: {
			format: GLYPHS_INTERCHANGE_FORMAT,
			version: GLYPHS_INTERCHANGE_VERSION,
			glyphsFormatVersion: formatVersion,
			document: residualJson(tree, SEPARATE_ROOT_KEYS, formatVersion),
			glyphOrder: fileGlyphOrder,
			masters: masterMap,
			features,
			...(featureText === undefined
				? {}
				: { featurePath: GLYPHS_FEATURE_PATH }),
			...(synthesizedGlyphs.length === 0 ? {} : { synthesizedGlyphs }),
			...(synthesizedCodePoints.length === 0 ? {} : { synthesizedCodePoints }),
			importedFont: importedFontInfo(imported),
			kerningFingerprint: kerningFingerprint(imported),
			...(featureText === undefined ||
			!hasAutomaticGlyphsFeatures(features, formatVersion)
				? {}
				: { automaticFeatureGlyphs: automaticFeatureGlyphs(imported) }),
		},
		glyphs: interchangeGlyphs,
	}
	return {
		ok: true,
		value: {
			source: imported,
			...(featureText === undefined
				? {}
				: { featureFile: { path: GLYPHS_FEATURE_PATH, text: featureText } }),
			interchange,
			warnings,
		},
	}
}
