/**
 * Glyphs.app interchange: the data a create-font project keeps so it can be
 * written back to a byte-identical `.glyphs` file.
 *
 * create-font models what it can edit — glyph names, export state, Unicode
 * values, notes, master-layer widths, outlines, components, and anchors — as
 * native editor source. Everything else in the Glyphs document (font info,
 * masters, instances, backgrounds, hints, guides, special layers, user data,
 * feature metadata, and so on) is kept here, per entity, in the
 * {@link GlyphsJson} encoding. Export rebuilds the document from both.
 */
import type {
	EditorAnchorSource,
	EditorComponentSource,
	EditorContourSource,
	EditorFontSource,
	EditorGlyphLayerSource,
	EditorGlyphSource,
	EditorKerningSide,
	EditorMetricsKeys,
	GlyphId,
	MasterId,
	PointId,
} from "@create-font/states"
import { isKerningGroupRef } from "@create-font/states"

import { canonicalJson } from "./canonical-json.ts"
import {
	writeBackFontInfo,
	type ImportedFontInfo,
} from "./font-info-write-back.ts"

import {
	automaticFeatureGlyphs,
	automaticFeatureKey,
	generateGlyphsAlternatesFeature,
	generateGlyphsAutomaticFeatures,
	type AutomaticFeatureGlyph,
} from "./automatic-features.ts"
import {
	decodeGlyphsJson,
	encodeGlyphsJson,
	type GlyphsJson,
} from "./glyphs-json.ts"
import {
	plistDictionary,
	plistList,
	plistNumber,
	plistString,
	plistTuple,
	writeGlyphsPlist,
	type GlyphsPlistDictionary,
	type GlyphsPlistEntry,
	type GlyphsPlistNode,
	type GlyphsWriterFormat,
} from "./glyphs-plist.ts"

export const GLYPHS_INTERCHANGE_FORMAT = "create-font.glyphs-interchange"
export const GLYPHS_INTERCHANGE_VERSION = 1

/** Project-relative directory holding Glyphs interchange files. */
export const GLYPHS_INTERCHANGE_DIRECTORY = "interchange/glyphs-app"

export type GlyphsFeatureKind = "class" | "prefix" | "feature"

export interface GlyphsInterchangeFeature {
	readonly kind: GlyphsFeatureKind
	/** Class name, prefix name, or feature tag. */
	readonly name: string
	/** The entry's Glyphs properties other than its code. */
	readonly properties: GlyphsJson
	/**
	 * Code of an entry create-font does not compile: a disabled entry, or every
	 * entry when the project has no feature file. Other entries keep their
	 * code in the project feature file.
	 */
	readonly code?: string
	/**
	 * Glyphs code of an entry that lives in the project feature file, as
	 * imported. Export writes it back while the project section differs from
	 * it only in whitespace, so formatting the feature file does not rewrite
	 * the Glyphs code.
	 */
	readonly importedCode?: string
}

export interface GlyphsInterchangeFont {
	readonly format: typeof GLYPHS_INTERCHANGE_FORMAT
	readonly version: typeof GLYPHS_INTERCHANGE_VERSION
	readonly glyphsFormatVersion: 2 | 3 | 4
	/** Root dictionary without glyphs, classes, feature prefixes, and features. */
	readonly document: GlyphsJson
	/** Glyph order of the Glyphs file. */
	readonly glyphOrder: readonly GlyphId[]
	/** Glyphs master ID for each native master. */
	readonly masters: Readonly<Record<MasterId, string>>
	/** Classes, prefixes, and features in Glyphs order. */
	readonly features: readonly GlyphsInterchangeFeature[]
	/**
	 * Project feature file holding the code of compiled entries, one marked
	 * section per entry, in Glyphs order.
	 */
	readonly featurePath?: string
	/** Native glyphs that exist only because create-font requires them. */
	readonly synthesizedGlyphs?: readonly GlyphId[]
	/**
	 * Character mappings Glyphs adds when it exports fonts, such as U+00A0 for
	 * `space`, which are native here but not written to the Glyphs file.
	 */
	readonly synthesizedCodePoints?: readonly Readonly<{
		codePoint: number
		glyphId: GlyphId
	}>[]
	/**
	 * Native font info, axes, masters, and instances at import. Export writes
	 * fields that changed since back through their Glyphs keys.
	 */
	readonly importedFont?: ImportedFontInfo
	/** Fingerprint of the native kerning at import. */
	readonly kerningFingerprint?: string
	/**
	 * The glyphs as Glyphs' automatic feature generation saw them at import.
	 * An automatic entry keeps Glyphs' own code while the current glyphs
	 * generate the same code these do; once they generate different code,
	 * the generated code replaces it. Absent when no entry is automatic.
	 */
	readonly automaticFeatureGlyphs?: readonly AutomaticFeatureGlyph[]
}

export interface GlyphsInterchangeGlyph {
	readonly format: typeof GLYPHS_INTERCHANGE_FORMAT
	readonly version: typeof GLYPHS_INTERCHANGE_VERSION
	readonly glyphId: GlyphId
	/** Glyph properties create-font does not model. */
	readonly properties: GlyphsJson
	/**
	 * Every Glyphs layer in order. Master layers omit the properties that
	 * native layers supply (width, shapes, anchors).
	 */
	readonly layers: readonly GlyphsJson[]
	/** Nodes Glyphs marks smooth that create-font keeps as hard nodes. */
	readonly smoothNodes?: readonly PointId[]
	/**
	 * Per native master, the contour (`p`) / component (`c`) order of the
	 * Glyphs shapes when it is not all contours followed by all components.
	 */
	readonly shapeOrder?: Readonly<Record<MasterId, string>>
	/**
	 * The original glyph, used verbatim while the native glyph still has the
	 * fingerprint it had at import. Present only for glyphs whose Glyphs
	 * serialization create-font cannot regenerate exactly.
	 */
	readonly original?: Readonly<{ fingerprint: string; glyph: GlyphsJson }>
}

export interface GlyphsInterchange {
	readonly font: GlyphsInterchangeFont
	readonly glyphs: ReadonlyMap<GlyphId, GlyphsInterchangeGlyph>
}

// ---------------------------------------------------------------------------
// Fingerprints

/** 53-bit string hash (cyrb53), rendered as hex. */
function fingerprint(text: string): string {
	let h1 = 0xdeadbeef
	let h2 = 0x41c6ce57
	for (let index = 0; index < text.length; index += 1) {
		const code = text.charCodeAt(index)
		h1 = Math.imul(h1 ^ code, 2_654_435_761)
		h2 = Math.imul(h2 ^ code, 1_597_334_677)
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2_246_822_507)
	h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3_266_489_909)
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2_246_822_507)
	h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3_266_489_909)
	return (4_294_967_296 * (2_097_151 & h2) + (h1 >>> 0))
		.toString(16)
		.padStart(14, "0")
}

/** Fingerprint of the native data one glyph contributes to a Glyphs file. */
export function glyphFingerprint(
	glyph: EditorGlyphSource,
	codePoints: readonly number[],
): string {
	return fingerprint(
		canonicalJson({
			name: glyph.name,
			export: glyph.export,
			note: glyph.note,
			kerningGroups: glyph.kerningGroups,
			metricsKeys: glyph.metricsKeys,
			codePoints,
			layers: glyph.layers.map(
				({ leftSideBearing: _derived, ...layer }) => layer,
			),
		}),
	)
}

/** Fingerprint of native kerning, which export writes back when it changes. */
export function kerningFingerprint(source: EditorFontSource): string {
	return fingerprint(canonicalJson(source.kerning ?? []))
}

/**
 * Native kerning as Glyphs' `kerningLTR`: per Glyphs master, left side, then
 * right side. A group is `@MMK_L_name` on the left and `@MMK_R_name` on the
 * right. A pair with one value is written at every master.
 */
function glyphsKerning(
	source: EditorFontSource,
	glyphsMasterIds: ReadonlyMap<MasterId, string>,
): GlyphsPlistDictionary | undefined {
	const names = new Map(source.glyphs.map((glyph) => [glyph.id, glyph.name]))
	const key = (side: EditorKerningSide, position: "L" | "R") =>
		isKerningGroupRef(side)
			? `@MMK_${position}_${side.slice(1)}`
			: names.get(side)
	const masters = new Map<string, Map<string, [string, GlyphsPlistNode][]>>()
	for (const pair of source.kerning ?? []) {
		const left = key(pair.left, "L")
		const right = key(pair.right, "R")
		if (left === undefined || right === undefined) continue
		for (const master of source.masters) {
			const value =
				pair.values === undefined ? pair.value : pair.values[master.id]
			const glyphsMasterId = glyphsMasterIds.get(master.id)
			if (value === undefined || glyphsMasterId === undefined) continue
			const lefts = masters.get(glyphsMasterId) ?? new Map()
			masters.set(glyphsMasterId, lefts)
			const rights = lefts.get(left) ?? []
			lefts.set(left, rights)
			rights.push([right, plistNumber(value)])
		}
	}
	if (masters.size === 0) return undefined
	return plistDictionary(
		[...masters].map(([master, lefts]) => [
			master,
			plistDictionary(
				[...lefts].map(([left, rights]) => [left, plistDictionary(rights)]),
			),
		]),
	)
}

// ---------------------------------------------------------------------------
// Lexical helpers

export function residualJson(
	dictionary: GlyphsPlistDictionary,
	omit: ReadonlySet<string>,
	format: GlyphsWriterFormat,
): GlyphsJson {
	return encodeGlyphsJson(
		{
			...dictionary,
			entries: dictionary.entries.filter((entry) => !omit.has(entry.key)),
		},
		"$",
		format,
	)
}

function decodeDictionary(
	json: GlyphsJson,
	format: GlyphsWriterFormat,
): GlyphsPlistDictionary {
	const node = decodeGlyphsJson(json, "$", format)
	if (node.kind !== "dictionary")
		throw new GlyphsExportError("Expected a Glyphs dictionary in interchange.")
	return node
}

/** Merge entries into a dictionary, replacing same-named keys, in sorted order. */
function withEntries(
	dictionary: GlyphsPlistDictionary,
	entries: Iterable<readonly [string, GlyphsPlistNode | undefined]>,
): GlyphsPlistDictionary {
	const replacements = plistDictionary(entries)
	const replaced = new Set(replacements.entries.map((entry) => entry.key))
	const merged: GlyphsPlistEntry[] = [
		...dictionary.entries.filter((entry) => !replaced.has(entry.key)),
		...replacements.entries,
	]
	// Preserve unusual source order when the residual was not sorted (format
	// 2); otherwise keep Glyphs' code-unit order.
	const sorted = dictionary.entries.every(
		(entry, index, all) => index === 0 || all[index - 1]!.key < entry.key,
	)
	if (sorted)
		merged.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
	return { kind: "dictionary", entries: merged, inline: dictionary.inline }
}

export class GlyphsExportError extends Error {}

// ---------------------------------------------------------------------------
// Native → Glyphs (format 3 and 4)

export interface GlyphWriteContext {
	readonly format: GlyphsWriterFormat
	readonly glyphNames: ReadonlyMap<GlyphId, string>
	readonly glyphsMasterIds: ReadonlyMap<MasterId, string>
}

function nodeTuple(x: number, y: number, type: string): GlyphsPlistNode {
	return plistTuple([plistNumber(x), plistNumber(y), plistString(type)])
}

function contourNodes(
	contour: EditorContourSource,
	smooth: ReadonlySet<PointId>,
): GlyphsPlistNode {
	const nodes: GlyphsPlistNode[] = []
	const points = contour.points
	for (let index = 0; index < points.length; index += 1) {
		const point = points[index]!
		const smoothFlag = point.mode === "soft" || smooth.has(point.id) ? "s" : ""
		const hasPrevious = contour.closed || index > 0
		const previous = hasPrevious
			? points[(index - 1 + points.length) % points.length]!
			: undefined
		const curved =
			previous !== undefined &&
			(previous.outgoing !== undefined || point.incoming !== undefined)
		if (curved) {
			const first = previous.outgoing ?? { x: 0, y: 0 }
			const second = point.incoming ?? { x: 0, y: 0 }
			nodes.push(
				nodeTuple(previous.x + first.x, previous.y + first.y, "o"),
				nodeTuple(point.x + second.x, point.y + second.y, "o"),
				nodeTuple(point.x, point.y, `c${smoothFlag}`),
			)
		} else nodes.push(nodeTuple(point.x, point.y, `l${smoothFlag}`))
	}
	return plistList(nodes)
}

function pathDictionary(
	contour: EditorContourSource,
	smooth: ReadonlySet<PointId>,
): GlyphsPlistDictionary {
	return plistDictionary([
		["closed", plistNumber(contour.closed ? 1 : 0)],
		["nodes", contourNodes(contour, smooth)],
	])
}

const ALIGNMENT_VALUES = { disabled: -1, forced: 1, horizontal: 3 } as const

function componentDictionary(
	component: EditorComponentSource,
	context: GlyphWriteContext,
): GlyphsPlistDictionary {
	const name = context.glyphNames.get(component.glyphId)
	if (name === undefined)
		throw new GlyphsExportError(
			`Component ${component.id} refers to unknown glyph ${component.glyphId}.`,
		)
	const scaleX = component.scaleX ?? 1
	const scaleY = component.scaleY ?? 1
	const slantX = component.slantX ?? 0
	const slantY = component.slantY ?? 0
	return plistDictionary([
		[
			"alignment",
			component.alignment === undefined
				? undefined
				: plistNumber(ALIGNMENT_VALUES[component.alignment]),
		],
		[
			"anchor",
			component.anchor === undefined
				? undefined
				: plistString(component.anchor),
		],
		[
			"angle",
			(component.angle ?? 0) === 0
				? undefined
				: plistNumber(component.angle ?? 0),
		],
		[
			"pos",
			component.x === 0 && component.y === 0
				? undefined
				: plistTuple([plistNumber(component.x), plistNumber(component.y)]),
		],
		["ref", plistString(name)],
		[
			"scale",
			scaleX === 1 && scaleY === 1
				? undefined
				: plistTuple([plistNumber(scaleX), plistNumber(scaleY)]),
		],
		[
			"slant",
			slantX === 0 && slantY === 0
				? undefined
				: plistTuple([plistNumber(slantX), plistNumber(slantY)]),
		],
	])
}

function anchorDictionary(anchor: EditorAnchorSource): GlyphsPlistDictionary {
	return plistDictionary([
		["name", plistString(anchor.name)],
		[
			"pos",
			anchor.x === 0 && anchor.y === 0
				? undefined
				: plistTuple([plistNumber(anchor.x), plistNumber(anchor.y)]),
		],
	])
}

function layerShapes(
	layer: EditorGlyphLayerSource,
	order: string | undefined,
	smooth: ReadonlySet<PointId>,
	context: GlyphWriteContext,
): GlyphsPlistNode[] {
	const paths = layer.contours.map((contour) => pathDictionary(contour, smooth))
	const components = (layer.components ?? []).map((component) =>
		componentDictionary(component, context),
	)
	if (
		order === undefined ||
		[...order].filter((kind) => kind === "p").length !== paths.length ||
		[...order].filter((kind) => kind === "c").length !== components.length
	)
		return [...paths, ...components]
	let path = 0
	let component = 0
	return [...order].map((kind) =>
		kind === "p" ? paths[path++]! : components[component++]!,
	)
}

/** The Glyphs dictionaries a native master layer supplies. */
function nativeLayerEntries(
	layer: EditorGlyphLayerSource,
	order: string | undefined,
	smooth: ReadonlySet<PointId>,
	context: GlyphWriteContext,
): (readonly [string, GlyphsPlistNode | undefined])[] {
	const shapes = layerShapes(layer, order, smooth, context)
	const anchors = layer.anchors ?? []
	return [
		[
			"anchors",
			anchors.length === 0
				? undefined
				: plistList(anchors.map(anchorDictionary)),
		],
		...metricsKeyEntries(layer.metricsKeys),
		["shapes", shapes.length === 0 ? undefined : plistList(shapes)],
		["width", plistNumber(layer.advanceWidth)],
	]
}

function metricsKeyEntries(
	keys: EditorMetricsKeys | undefined,
): (readonly [string, GlyphsPlistNode | undefined])[] {
	const node = (key: string | undefined) =>
		key === undefined ? undefined : plistString(key)
	return [
		["metricLeft", node(keys?.left)],
		["metricRight", node(keys?.right)],
		["metricWidth", node(keys?.width)],
	]
}

function unicodeNode(
	codePoints: readonly number[],
	format: GlyphsWriterFormat,
): GlyphsPlistNode | undefined {
	if (codePoints.length === 0) return undefined
	if (format === 2) {
		const text = codePoints
			.map((code) => code.toString(16).toUpperCase().padStart(4, "0"))
			.join(",")
		return { kind: "string", value: text, quoted: codePoints.length > 1 }
	}
	return codePoints.length === 1
		? plistNumber(codePoints[0]!)
		: plistList(codePoints.map(plistNumber))
}

/** Build one Glyphs glyph dictionary from native data and interchange. */
export function writeGlyphDictionary(
	glyph: EditorGlyphSource,
	codePoints: readonly number[],
	interchange: GlyphsInterchangeGlyph | undefined,
	context: GlyphWriteContext,
): GlyphsPlistDictionary {
	const { format } = context
	if (
		interchange?.original !== undefined &&
		interchange.original.fingerprint === glyphFingerprint(glyph, codePoints)
	)
		return decodeDictionary(interchange.original.glyph, format)
	const smooth = new Set(interchange?.smoothNodes ?? [])
	const nativeLayers = new Map(
		glyph.layers.map((layer) => [layer.masterId, layer]),
	)
	const masterIdByGlyphsId = new Map(
		[...context.glyphsMasterIds].map(([native, glyphs]) => [glyphs, native]),
	)
	const layers: GlyphsPlistNode[] = []
	const written = new Set<MasterId>()
	for (const json of interchange?.layers ?? []) {
		const residual = decodeDictionary(json, format)
		const layerId = residual.entries.find((entry) => entry.key === "layerId")
		const masterId =
			layerId?.value.kind === "string"
				? masterIdByGlyphsId.get(layerId.value.value)
				: undefined
		const native =
			masterId === undefined ? undefined : nativeLayers.get(masterId)
		if (
			masterId === undefined ||
			native === undefined ||
			written.has(masterId)
		) {
			layers.push(residual)
			continue
		}
		written.add(masterId)
		layers.push(
			withEntries(
				residual,
				nativeLayerEntries(
					native,
					interchange?.shapeOrder?.[masterId],
					smooth,
					context,
				),
			),
		)
	}
	for (const layer of glyph.layers) {
		if (written.has(layer.masterId)) continue
		const glyphsMasterId = context.glyphsMasterIds.get(layer.masterId)
		if (glyphsMasterId === undefined)
			throw new GlyphsExportError(
				`Master ${layer.masterId} has no Glyphs master identity.`,
			)
		layers.push(
			plistDictionary([
				["layerId", plistString(glyphsMasterId)],
				...nativeLayerEntries(layer, undefined, smooth, context),
			]),
		)
	}
	const properties =
		interchange === undefined
			? plistDictionary([])
			: decodeDictionary(interchange.properties, format)
	// A non-exporting glyph keeps its Glyphs Unicode values in interchange,
	// because exported fonts cannot map characters to it; an exporting glyph
	// takes them from the native character map.
	const residual = glyph.export
		? {
				...properties,
				entries: properties.entries.filter((entry) => entry.key !== "unicode"),
			}
		: properties
	return withEntries(residual, [
		["export", glyph.export ? undefined : plistNumber(0)],
		["glyphname", plistString(glyph.name)],
		[
			"kernLeft",
			glyph.kerningGroups?.left === undefined
				? undefined
				: plistString(glyph.kerningGroups.left),
		],
		[
			"kernRight",
			glyph.kerningGroups?.right === undefined
				? undefined
				: plistString(glyph.kerningGroups.right),
		],
		["layers", plistList(layers)],
		...metricsKeyEntries(glyph.metricsKeys),
		["note", glyph.note === undefined ? undefined : plistString(glyph.note)],
		...(glyph.export
			? ([["unicode", unicodeNode(codePoints, format)]] as const)
			: []),
	])
}

// ---------------------------------------------------------------------------
// Features
//
// Compiled Glyphs entries share one project feature file so that classes and
// prefixes stay visible to every feature, as they are in Glyphs. Each entry
// is one section that starts with a marker comment:
//
//     # @glyphs class eqeq
//     @eqeq = [
//     equal
//     ];
//
//     # @glyphs feature calt
//     feature calt {
//     sub …;
//     } calt;
//
// Sections are separated by one blank line. Prefix code is written as is,
// followed by one newline. Reading accepts the same sections after a
// formatter has indented them or changed the blank lines between them.

const MARKER = /^# @glyphs (class|prefix|feature) (.*)$/u

export interface GlyphsFeatureSection {
	readonly kind: GlyphsFeatureKind
	readonly name: string
	readonly code: string
}

function wrapSection(section: GlyphsFeatureSection): string {
	const { kind, name, code } = section
	const body =
		kind === "class"
			? `@${name} = [\n${code}\n];\n`
			: kind === "feature"
				? `feature ${name} {\n${code}\n} ${name};\n`
				: `${code}\n`
	return `# @glyphs ${kind} ${name}\n${body}`
}

/** Write Glyphs entries as one sectioned feature file. */
export function writeGlyphsFeatureFile(
	sections: readonly GlyphsFeatureSection[],
): string {
	return sections.map(wrapSection).join("\n")
}

const CLASS_BODY = /^@(\S+?)\s*=\s*\[[^\S\n]*\n?([\s\S]*?)\n?[^\S\n]*\];\s*$/u
const FEATURE_BODY =
	/^feature\s+(\S+)\s*\{[^\S\n]*\n?([\s\S]*?)\n?[^\S\n]*\}\s*(\S+)\s*;\s*$/u

/** Remove the indentation every non-blank line shares. */
function dedent(code: string): string {
	const lines = code.split("\n")
	const indents = lines
		.filter((line) => line.trim() !== "")
		.map((line) => /^[ \t]*/u.exec(line)![0])
	if (indents.length === 0) return code
	let common = indents[0]!
	for (const indent of indents)
		while (!indent.startsWith(common)) common = common.slice(0, -1)
	return common === ""
		? code
		: lines
				.map((line) =>
					line.slice(Math.min(common.length, line.search(/\S|$/u))),
				)
				.join("\n")
}

/**
 * Whether two pieces of feature code differ only in indentation, blank
 * lines, and runs of spaces. Line breaks still count: they end comments.
 */
/**
 * Whether two feature code snippets differ only in layout. Feature syntax is
 * free-form, so line breaks matter only where they end a comment.
 */
function sameFeatureCode(left: string, right: string): boolean {
	const normalize = (code: string) =>
		code
			.split("\n")
			.map((line) => {
				const comment = line.indexOf("#")
				return comment < 0
					? line
					: `${line.slice(0, comment)}\u0000${line.slice(comment).trim()}\u0001`
			})
			.join(" ")
			.replaceAll(/\s+/gu, " ")
			.replaceAll(/ ?([[\]{}();,<>=]) ?/gu, "$1")
			.trim()
	return normalize(left) === normalize(right)
}

/** Split a sectioned feature file back into Glyphs entries. */
export function readGlyphsFeatureFile(
	text: string,
	path: string,
): GlyphsFeatureSection[] {
	const lines = text.split("\n")
	const starts = lines.flatMap((line, index) =>
		MARKER.test(line) ? [index] : [],
	)
	if (starts[0] !== 0 && lines.slice(0, starts[0]).join("\n").trim() !== "")
		throw new GlyphsExportError(
			`${path} has feature code before its first "# @glyphs" section marker; every Glyphs entry needs a marker.`,
		)
	return starts.map((start, index) => {
		const [, kind, markerName] = MARKER.exec(lines[start]!)! as unknown as [
			string,
			GlyphsFeatureKind,
			string,
		]
		const end = starts[index + 1] ?? lines.length
		// Joining the section's lines restores its trailing newline; the
		// separator before the next section is the line split itself.
		const body = lines.slice(start + 1, end).join("\n")
		if (kind === "prefix")
			return { kind, name: markerName, code: body.replace(/\n$/u, "") }
		const match = (kind === "class" ? CLASS_BODY : FEATURE_BODY).exec(body)
		if (
			match === null ||
			(kind === "feature" && match[1] !== match[3]) ||
			match[1] !== markerName
		)
			throw new GlyphsExportError(
				`${path}: the "${kind} ${markerName}" section must keep the form ${
					kind === "class"
						? `@${markerName} = [ … ];`
						: `feature ${markerName} { … } ${markerName};`
				} so it maps back to one Glyphs ${kind}.`,
			)
		// Sections read back as written; a formatter's indentation is removed.
		return { kind, name: markerName, code: dedent(match[2]!) }
	})
}

// ---------------------------------------------------------------------------
// Export

export interface GlyphsExportInput {
	readonly source: EditorFontSource
	/** Project feature files by path. */
	readonly featureFiles: ReadonlyMap<string, string>
	readonly interchange: GlyphsInterchange
}

export interface GlyphsExportDiagnostic {
	readonly severity: "warning"
	readonly code: "glyphs.export_unmapped"
	readonly message: string
}

export interface GlyphsExportOutput {
	readonly text: string
	readonly warnings: readonly GlyphsExportDiagnostic[]
}

const FEATURE_LIST_KEYS = {
	class: "classes",
	prefix: "featurePrefixes",
	feature: "features",
} as const

function featureEntry(
	properties: GlyphsPlistDictionary,
	section: GlyphsFeatureSection,
): GlyphsPlistDictionary {
	const nameKey =
		section.kind === "feature" &&
		!properties.entries.some((entry) => entry.key === "name")
			? "tag"
			: "name"
	return withEntries(properties, [
		["code", plistString(section.code)],
		[
			nameKey,
			section.kind === "prefix" && section.name === ""
				? undefined
				: plistString(section.name),
		],
	])
}

// ---------------------------------------------------------------------------
// Automatic features

function hasUppercaseClass(sections: readonly GlyphsFeatureSection[]): boolean {
	return sections.some(
		(section) => section.kind === "class" && section.name === "Uppercase",
	)
}

/** Whether Glyphs generates a feature entry's code (`automatic = 1`). */
function isAutomaticEntry(
	entry: GlyphsInterchangeFeature,
	format: GlyphsWriterFormat,
): boolean {
	const automatic = decodeDictionary(entry.properties, format).entries.find(
		(property) => property.key === "automatic",
	)?.value
	return automatic?.kind === "string" && automatic.value === "1"
}

function sectionKey(section: GlyphsFeatureSection): string {
	return automaticFeatureKey(section.kind, section.name)
}

/** Whether any of a font's feature entries is generated by Glyphs. */
export function hasAutomaticGlyphsFeatures(
	features: readonly GlyphsInterchangeFeature[],
	format: GlyphsWriterFormat,
): boolean {
	return features.some((entry) => isAutomaticEntry(entry, format))
}

/** The sections a font's feature file held when it was imported. */
function importedSections(font: GlyphsInterchangeFont): GlyphsFeatureSection[] {
	return font.features.flatMap((entry) =>
		entry.importedCode === undefined
			? []
			: [{ kind: entry.kind, name: entry.name, code: entry.importedCode }],
	)
}

/** Glyphs' usual feature order, for placing newly generated features. */
const FEATURE_ORDER = [
	"aalt",
	"ccmp",
	"locl",
	"subs",
	"sinf",
	"sups",
	"numr",
	"dnom",
	"frac",
	"ordn",
	"lnum",
	"pnum",
	"tnum",
	"onum",
	"case",
	"c2sc",
	"smcp",
	"c2pc",
	"pcap",
	"liga",
	"dlig",
	"hlig",
	"rlig",
	"calt",
	"salt",
	...Array.from(
		{ length: 20 },
		(_, index) => `ss${String(index + 1).padStart(2, "0")}`,
	),
	...Array.from(
		{ length: 99 },
		(_, index) => `cv${String(index + 1).padStart(2, "0")}`,
	),
	"swsh",
	"titl",
	"hist",
	"init",
	"medi",
	"fina",
	"isol",
	"zero",
	"fwid",
	"hwid",
	"ital",
]

/** Where a newly generated section goes among the existing ones. */
function insertionIndex(
	sections: readonly GlyphsFeatureSection[],
	section: GlyphsFeatureSection,
): number {
	const lastOf = (kinds: readonly GlyphsFeatureKind[]) =>
		sections.findLastIndex((candidate) => kinds.includes(candidate.kind)) + 1
	if (section.kind === "class") return lastOf(["class"])
	if (section.kind === "prefix") {
		const firstPrefix = sections.findIndex(
			(candidate) => candidate.kind === "prefix",
		)
		return firstPrefix < 0 ? lastOf(["class"]) : firstPrefix
	}
	const rank = FEATURE_ORDER.indexOf(section.name)
	if (rank >= 0) {
		const later = sections.findIndex((candidate) => {
			const candidateRank = FEATURE_ORDER.indexOf(candidate.name)
			return candidate.kind === "feature" && candidateRank > rank
		})
		if (later >= 0) return later
	}
	return lastOf(["class", "prefix", "feature"])
}

export interface GlyphsAutomaticFeatureUpdate {
	/** The project's sections with automatic code brought up to date. */
	readonly sections: readonly GlyphsFeatureSection[]
	/** Whether any section was regenerated, added, or removed. */
	readonly changed: boolean
	/** Keys of automatic entries that regeneration created. */
	readonly added: ReadonlySet<string>
	/**
	 * Keys of automatic entries whose code was edited in create-font. As in
	 * Glyphs, editing automatic code makes the entry manual.
	 */
	readonly edited: ReadonlySet<string>
}

/**
 * Regenerate Glyphs' automatic classes, prefixes, and features from the
 * current glyphs, as Glyphs does on export. Entries keep Glyphs' own code
 * while create-font would still generate what it generated at import, so
 * an unchanged glyph set round-trips exactly. Entries edited in the project
 * stay as edited, and entries deleted from the project stay deleted.
 */
export function updateGlyphsAutomaticFeatures(
	source: EditorFontSource,
	font: GlyphsInterchangeFont,
	sections: readonly GlyphsFeatureSection[],
): GlyphsAutomaticFeatureUpdate {
	const baselineGlyphs = font.automaticFeatureGlyphs
	const added = new Set<string>()
	const edited = new Set<string>()
	if (baselineGlyphs === undefined)
		return { sections, changed: false, added, edited }
	const glyphs = automaticFeatureGlyphs(source)
	const options = { uppercaseClass: hasUppercaseClass(sections) }
	const baseline = generateGlyphsAutomaticFeatures(baselineGlyphs, options)
	const entries = new Map(
		font.features.map((entry) => [
			automaticFeatureKey(entry.kind, entry.name),
			entry,
		]),
	)
	const differs = (key: string, code: string | undefined) =>
		baseline.get(key) !== code
	const regenerates = (section: GlyphsFeatureSection): boolean => {
		const entry = entries.get(sectionKey(section))
		if (entry === undefined || entry.code !== undefined) return false
		if (!isAutomaticEntry(entry, font.glyphsFormatVersion)) return false
		if (
			entry.importedCode !== undefined &&
			!sameFeatureCode(section.code, entry.importedCode)
		) {
			edited.add(sectionKey(section))
			return false
		}
		return true
	}

	const generated = generateGlyphsAutomaticFeatures(glyphs, options)
	const aaltKey = automaticFeatureKey("feature", "aalt")
	let changed = false
	let aalt: "regenerate" | "keep" = "keep"
	const result: GlyphsFeatureSection[] = []
	for (const section of sections) {
		const key = sectionKey(section)
		if (!regenerates(section)) result.push(section)
		else if (key === aaltKey) {
			aalt = "regenerate"
			result.push(section)
		} else {
			const code = generated.get(key)
			if (!differs(key, code)) result.push(section)
			else {
				changed = true
				if (code !== undefined) result.push({ ...section, code })
			}
		}
	}
	const present = new Set(result.map(sectionKey))
	for (const [key, code] of generated) {
		if (entries.has(key) || present.has(key) || !differs(key, code)) continue
		const [kind, name] = key.split(/:(.*)/su) as [GlyphsFeatureKind, string]
		const section = { kind, name, code }
		result.splice(insertionIndex(result, section), 0, section)
		added.add(key)
		changed = true
	}

	// `aalt` follows the other features' code. While every section is still
	// the code Glyphs wrote, it is unchanged too, and compiling can be skipped.
	const asImported = result.every((section) => {
		const entry = entries.get(sectionKey(section))
		return (
			entry?.code === undefined &&
			entry?.importedCode !== undefined &&
			sameFeatureCode(section.code, entry.importedCode)
		)
	})
	if (
		!asImported &&
		(aalt === "regenerate" || (!entries.has(aaltKey) && !present.has(aaltKey)))
	) {
		const index = result.findIndex((section) => sectionKey(section) === aaltKey)
		const code = generateGlyphsAlternatesFeature(
			glyphs,
			result.filter((_, position) => position !== index),
		)
		const imported = importedSections(font)
		const importedAalt = generateGlyphsAlternatesFeature(
			baselineGlyphs,
			imported.filter((section) => sectionKey(section) !== aaltKey),
		)
		if (code !== importedAalt) {
			changed = true
			if (index >= 0) {
				if (code === undefined) result.splice(index, 1)
				else result[index] = { ...result[index]!, code }
			} else if (code !== undefined) {
				const section = { kind: "feature" as const, name: "aalt", code }
				result.splice(insertionIndex(result, section), 0, section)
				added.add(aaltKey)
			}
		}
	}
	return { sections: result, changed, added, edited }
}

/**
 * The project feature file with Glyphs' automatic code regenerated, or
 * `undefined` when nothing changes (or the file no longer splits into Glyphs
 * entries, in which case it compiles as written).
 */
export function regenerateGlyphsFeatureFile(
	source: EditorFontSource,
	font: GlyphsInterchangeFont,
	text: string,
): string | undefined {
	if (
		font.featurePath === undefined ||
		font.automaticFeatureGlyphs === undefined
	)
		return undefined
	let sections: GlyphsFeatureSection[]
	try {
		sections = readGlyphsFeatureFile(text, font.featurePath)
	} catch {
		return undefined
	}
	const update = updateGlyphsAutomaticFeatures(source, font, sections)
	return update.changed ? writeGlyphsFeatureFile(update.sections) : undefined
}

/** Read the font-level Glyphs interchange file, if a project has one. */
export function readGlyphsInterchangeFont(text: string): GlyphsInterchangeFont {
	return interchangeRecord(
		text,
		GLYPHS_INTERCHANGE_FONT_PATH,
	) as unknown as GlyphsInterchangeFont
}

/** Write a create-font project with Glyphs interchange as a `.glyphs` file. */
export function exportGlyphsSource(
	input: GlyphsExportInput,
): GlyphsExportOutput {
	const { source, interchange } = input
	const format = interchange.font.glyphsFormatVersion
	if (format === 2)
		throw new GlyphsExportError(
			"Exporting Glyphs format 2 is not supported; open and save the source in Glyphs 3 or later before importing.",
		)
	const warnings: GlyphsExportDiagnostic[] = []

	const context: GlyphWriteContext = {
		format,
		glyphNames: new Map(source.glyphs.map((glyph) => [glyph.id, glyph.name])),
		glyphsMasterIds: new Map(
			Object.entries(interchange.font.masters) as [MasterId, string][],
		),
	}
	const synthesizedCodePoints = new Set(
		(interchange.font.synthesizedCodePoints ?? []).map(
			(entry) => `${entry.codePoint}\0${entry.glyphId}`,
		),
	)
	const codePoints = new Map<GlyphId, number[]>()
	for (const entry of source.cmap) {
		if (synthesizedCodePoints.has(`${entry.codePoint}\0${entry.glyphId}`))
			continue
		const list = codePoints.get(entry.glyphId) ?? []
		list.push(entry.codePoint)
		codePoints.set(entry.glyphId, list)
	}
	const nativeById = new Map(source.glyphs.map((glyph) => [glyph.id, glyph]))
	const imported = new Set(interchange.font.glyphOrder)
	const synthesized = new Set(interchange.font.synthesizedGlyphs ?? [])
	const order = [
		...interchange.font.glyphOrder.filter((id) => nativeById.has(id)),
		...source.glyphs
			.map((glyph) => glyph.id)
			.filter((id) => !synthesized.has(id) && !imported.has(id)),
	]
	const glyphs = order.map((id) =>
		writeGlyphDictionary(
			nativeById.get(id)!,
			(codePoints.get(id) ?? []).toSorted((a, b) => a - b),
			interchange.glyphs.get(id),
			context,
		),
	)

	const featurePath = interchange.font.featurePath
	const featureText =
		featurePath === undefined ? undefined : input.featureFiles.get(featurePath)
	if (featurePath !== undefined && featureText === undefined)
		warnings.push({
			severity: "warning",
			code: "glyphs.export_unmapped",
			message: `${featurePath} is missing; its Glyphs classes, prefixes, and features were not exported.`,
		})
	// Automatic entries are regenerated from the current glyphs, as Glyphs
	// does on export.
	const update =
		featureText === undefined
			? undefined
			: updateGlyphsAutomaticFeatures(
					source,
					interchange.font,
					readGlyphsFeatureFile(featureText, featurePath!),
				)
	const sections = update?.sections ?? []
	const remaining = [...sections]
	const takeSection = (
		kind: GlyphsFeatureKind,
		name: string,
	): GlyphsFeatureSection | undefined => {
		const index = remaining.findIndex(
			(section) => section.kind === kind && section.name === name,
		)
		return index < 0 ? undefined : remaining.splice(index, 1)[0]
	}
	interface PlacedEntry {
		readonly section?: GlyphsFeatureSection
		readonly node: GlyphsPlistNode
	}
	const featureLists: Record<GlyphsFeatureKind, PlacedEntry[]> = {
		class: [],
		prefix: [],
		feature: [],
	}
	for (const entry of interchange.font.features) {
		let properties = decodeDictionary(entry.properties, format)
		if (entry.code !== undefined) {
			featureLists[entry.kind].push({
				node: withEntries(properties, [["code", plistString(entry.code)]]),
			})
			continue
		}
		const section = takeSection(entry.kind, entry.name)
		// An entry whose section was removed from the project is deleted.
		if (section === undefined) continue
		if (update?.edited.has(sectionKey(section)) === true)
			properties = {
				...properties,
				entries: properties.entries.filter(
					(property) => property.key !== "automatic",
				),
			}
		featureLists[entry.kind].push({
			section,
			node: featureEntry(
				properties,
				entry.importedCode !== undefined &&
					sameFeatureCode(section.code, entry.importedCode)
					? { ...section, code: entry.importedCode }
					: section,
			),
		})
	}
	// Sections new to the project go before the next section, in project
	// order, that is already placed.
	for (const section of remaining) {
		const list = featureLists[section.kind]
		const placed = new Set(list.map((item) => item.section))
		const next = sections
			.slice(sections.indexOf(section) + 1)
			.find((candidate) => placed.has(candidate))
		const index =
			next === undefined
				? list.length
				: list.findIndex((item) => item.section === next)
		list.splice(index, 0, {
			section,
			node: featureEntry(
				plistDictionary(
					update?.added.has(sectionKey(section)) === true
						? [["automatic", plistNumber(1)]]
						: [],
				),
				section,
			),
		})
	}

	const importedDocument = decodeDictionary(interchange.font.document, format)
	const fontInfo =
		interchange.font.importedFont === undefined
			? { document: importedDocument, unwritten: [] }
			: writeBackFontInfo(
					importedDocument,
					interchange.font.importedFont,
					source,
					context.glyphsMasterIds,
				)
	if (fontInfo.unwritten.length > 0)
		warnings.push({
			severity: "warning",
			code: "glyphs.export_unmapped",
			message: `These font-level edits have no Glyphs counterpart and were not exported, so the file keeps Glyphs' values: ${fontInfo.unwritten.join(", ")}.`,
		})
	const document = fontInfo.document
	// Kerning is regenerated only when it changed, so an unchanged import
	// keeps Glyphs' own text.
	const kerningKey = document.entries.some((entry) => entry.key === "kerning")
		? "kerning"
		: "kerningLTR"
	const kerningEntries =
		interchange.font.kerningFingerprint === undefined ||
		kerningFingerprint(source) === interchange.font.kerningFingerprint
			? []
			: [[kerningKey, glyphsKerning(source, context.glyphsMasterIds)] as const]
	const root = withEntries(document, [
		["glyphs", plistList(glyphs)],
		...kerningEntries,
		...(Object.entries(FEATURE_LIST_KEYS) as [GlyphsFeatureKind, string][]).map(
			([kind, key]) =>
				[
					key,
					featureLists[kind].length === 0
						? undefined
						: plistList(featureLists[kind].map((item) => item.node)),
				] as const,
		),
	])
	return { text: writeGlyphsPlist(root, format), warnings }
}

// ---------------------------------------------------------------------------
// Project files

/** Project path of the interchange file for the whole font. */
export const GLYPHS_INTERCHANGE_FONT_PATH = `${GLYPHS_INTERCHANGE_DIRECTORY}/font.json`

/** Project path of the interchange file for one glyph. */
export function glyphsInterchangeGlyphPath(glyphId: GlyphId): string {
	const name = glyphId.slice("glyph:".length)
	return `${GLYPHS_INTERCHANGE_DIRECTORY}/glyphs/${encodeURIComponent(
		name,
	).replaceAll(
		/[!'()*]/gu,
		(character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
	)}.json`
}

function stableJson(value: unknown): string {
	return `${JSON.stringify(value, null, "\t")}\n`
}

/** Serialize interchange as project-relative files. */
export function writeGlyphsInterchangeFiles(
	interchange: GlyphsInterchange,
): Map<string, string> {
	const files = new Map<string, string>([
		[GLYPHS_INTERCHANGE_FONT_PATH, stableJson(interchange.font)],
	])
	for (const glyph of interchange.glyphs.values())
		files.set(glyphsInterchangeGlyphPath(glyph.glyphId), stableJson(glyph))
	return files
}

function interchangeRecord(
	text: string,
	path: string,
): Record<string, unknown> {
	let value: unknown
	try {
		value = JSON.parse(text)
	} catch (error) {
		throw new GlyphsExportError(
			`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
	if (
		typeof value !== "object" ||
		value === null ||
		Array.isArray(value) ||
		(value as Record<string, unknown>).format !== GLYPHS_INTERCHANGE_FORMAT ||
		(value as Record<string, unknown>).version !== GLYPHS_INTERCHANGE_VERSION
	)
		throw new GlyphsExportError(
			`${path} is not ${GLYPHS_INTERCHANGE_FORMAT} version ${GLYPHS_INTERCHANGE_VERSION}.`,
		)
	return value as Record<string, unknown>
}

/** Read interchange from project-relative files. */
export function readGlyphsInterchangeFiles(
	files: ReadonlyMap<string, string>,
): GlyphsInterchange {
	const fontText = files.get(GLYPHS_INTERCHANGE_FONT_PATH)
	if (fontText === undefined)
		throw new GlyphsExportError(
			`This project has no Glyphs interchange (${GLYPHS_INTERCHANGE_FONT_PATH}); it was not imported from a .glyphs file.`,
		)
	const font = interchangeRecord(
		fontText,
		GLYPHS_INTERCHANGE_FONT_PATH,
	) as unknown as GlyphsInterchangeFont
	const glyphs = new Map<GlyphId, GlyphsInterchangeGlyph>()
	const prefix = `${GLYPHS_INTERCHANGE_DIRECTORY}/glyphs/`
	for (const [path, text] of files) {
		if (!path.startsWith(prefix) || !path.endsWith(".json")) continue
		const glyph = interchangeRecord(
			text,
			path,
		) as unknown as GlyphsInterchangeGlyph
		glyphs.set(glyph.glyphId, glyph)
	}
	return { font, glyphs }
}
