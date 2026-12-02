import {
	contourSvgPath,
	designObjectFillRule,
	projectDesignAlignedStroke,
	projectDesignObjectContours,
	designOutputLayerForEntity,
	projectDesignOutput,
	resolveDesignImages,
	resolvedRgb,
	type DesignOutputEntry,
} from "@create-design/model"
import type {
	DesignArtboard,
	DesignDocument,
	DesignGroup,
	DesignLayer,
	DesignObject,
	DesignSwatch,
} from "@create-design/source"

import type {
	SvgDiagnostic,
	SvgDocumentProjection,
	SvgExportTarget,
	SvgObjectProjection,
	SvgPreflightResult,
	SvgProjectionGraph,
	SvgProjectionNode,
	SvgProjectionOptions,
} from "./types.ts"

const number = (value: number): string => Number(value.toFixed(4)).toString()
const escapeXml = (value: string): string =>
	value
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")

function resolveArtboard(
	document: DesignDocument,
	target?: SvgExportTarget,
): DesignArtboard {
	if (target !== undefined && "width" in target) return target
	const id = target?.artboardId ?? document.artboards[0]?.id
	const artboard = document.artboards.find((candidate) => candidate.id === id)
	if (artboard === undefined)
		throw new Error(`SVG export references unknown artboard ${id ?? "(none)"}.`)
	return artboard
}

const diagnostic = (
	code: string,
	message: string,
	severity: SvgDiagnostic["severity"],
	entityId?: string,
	layer?: DesignLayer,
): SvgDiagnostic =>
	Object.freeze({
		code,
		message,
		severity,
		stage: "preflight",
		...(entityId === undefined ? {} : { entityId }),
		...(layer === undefined
			? {}
			: { layerId: layer.id, layerName: layer.name }),
	})

export function preflightSvgExport(
	document: DesignDocument,
	target?: SvgExportTarget,
	options: SvgProjectionOptions = {},
): SvgPreflightResult {
	let artboard: DesignArtboard | null = null
	const diagnostics: SvgDiagnostic[] = []
	const output = projectDesignOutput(document)
	const outputSwatches = new Map(
		output.swatches.map((swatch) => [swatch.id, swatch]),
	)
	try {
		artboard = resolveArtboard(document, target)
	} catch (error) {
		diagnostics.push(
			diagnostic(
				"svg.scope.unknown-artboard",
				error instanceof Error ? error.message : String(error),
				"error",
			),
		)
	}
	for (const { layer, object } of output.entries) {
		if (object.geometry.kind === "artboard-link")
			diagnostics.push(
				diagnostic(
					"svg.artboard-link.unresolved",
					`${object.name} references ${object.geometry.projectId}/${object.geometry.artboardId}, which is unavailable. Restore the workspace design before export.`,
					"error",
					object.id,
					layer,
				),
			)
		if (object.geometry.kind === "text")
			diagnostics.push(
				diagnostic(
					"svg.text.requires-expansion",
					`${object.name} is editable text. Expand Text before SVG export so the chosen glyph outlines are explicit.`,
					"error",
					object.id,
					layer,
				),
			)
		for (const paint of [object.appearance.fill, object.appearance.stroke]) {
			if (paint === undefined) continue
			const swatch = outputSwatches.get(paint.swatchId)
			if (swatch === undefined) {
				diagnostics.push(
					diagnostic(
						"svg.paint.missing-swatch",
						`${object.name} references missing swatch ${paint.swatchId}.`,
						"error",
						object.id,
						layer,
					),
				)
			} else if (swatch.source.space === "cmyk") {
				diagnostics.push(
					diagnostic(
						"svg.paint.cmyk-converted",
						`${object.name} uses CMYK paint; SVG output uses its deterministic RGB alternate.`,
						"warning",
						object.id,
						layer,
					),
				)
			}
		}
	}
	for (const source of output.diagnostics) {
		const layer =
			designOutputLayerForEntity(output, source.blendId) ?? undefined
		diagnostics.push(
			diagnostic(
				`svg.${source.code}`,
				source.message,
				source.severity,
				source.blendId,
				layer,
			),
		)
	}
	for (const resolution of resolveDesignImages(
		document,
		options.imageResources,
	)) {
		for (const source of resolution.diagnostics) {
			if (
				source.code === "image.missing-resource" &&
				resolution.object.geometry.source.kind === "linked"
			)
				continue
			diagnostics.push(
				diagnostic(
					`svg.${source.code}`,
					source.message,
					source.severity,
					source.objectId,
					designOutputLayerForEntity(output, source.objectId) ?? undefined,
				),
			)
		}
	}
	const frozen = Object.freeze(diagnostics)
	const summary = Object.freeze({
		errors: frozen.filter(({ severity }) => severity === "error").length,
		warnings: frozen.filter(({ severity }) => severity === "warning").length,
		infos: frozen.filter(({ severity }) => severity === "info").length,
	})
	return Object.freeze({
		artboard,
		decision: summary.errors > 0 ? "blocked" : "ready",
		diagnostics: frozen,
		summary,
		target: "svg",
	})
}

export function svgPreflightAllowsOutput(result: SvgPreflightResult): boolean {
	return result.decision === "ready"
}

function projectionNodes(
	document: DesignDocument,
	options: SvgProjectionOptions,
): readonly SvgProjectionNode[] {
	const output = projectDesignOutput(document)
	const groups = new Map(document.groups.map((group) => [group.id, group]))
	const swatches = new Map(output.swatches.map((swatch) => [swatch.id, swatch]))
	const imageResources = options.imageResources ?? new Map()
	const objects = new Map(document.objects.map((object) => [object.id, object]))
	type MutableGroup = {
		kind: "group"
		group: DesignGroup
		children: Array<SvgObjectProjection | MutableGroup>
		clippingObject?: DesignObject
	}
	const root: Array<SvgObjectProjection | MutableGroup> = []
	const append = (entry: DesignOutputEntry): void => {
		let children = root
		for (const groupId of entry.groupIds) {
			const group = groups.get(groupId)
			if (group === undefined) continue
			let node = children.find(
				(candidate): candidate is MutableGroup =>
					candidate.kind === "group" && candidate.group.id === groupId,
			)
			if (node === undefined) {
				const clippingObject =
					group.clippingPathId === undefined
						? undefined
						: objects.get(group.clippingPathId)
				node = {
					kind: "group",
					group,
					children: [],
					...(clippingObject === undefined ? {} : { clippingObject }),
				}
				children.push(node)
			}
			children = node.children
		}
		const object = entry.object
		const fill =
			object.appearance.fill === undefined
				? undefined
				: swatches.get(object.appearance.fill.swatchId)
		const stroke =
			object.appearance.stroke === undefined
				? undefined
				: swatches.get(object.appearance.stroke.swatchId)
		children.push(
			Object.freeze({
				kind: "object",
				object,
				swatches: Object.freeze({
					...(fill === undefined ? {} : { fill }),
					...(stroke === undefined ? {} : { stroke }),
				}),
				...(object.geometry.kind !== "image" ||
				imageResources.get(object.geometry.source.id) === undefined
					? {}
					: {
							imageResource: imageResources.get(object.geometry.source.id),
						}),
			}),
		)
	}
	for (const entry of output.entries) append(entry)
	const freezeNode = (
		node: SvgObjectProjection | MutableGroup,
	): SvgProjectionNode =>
		node.kind === "object"
			? node
			: Object.freeze({
					...node,
					children: Object.freeze(node.children.map(freezeNode)),
				})
	return Object.freeze(root.map(freezeNode))
}

export function createSvgProjectionGraph(
	options: SvgProjectionOptions = {},
): SvgProjectionGraph {
	let previousDocument: DesignDocument | null = null
	let previousArtboard: DesignArtboard | null = null
	let previous: SvgDocumentProjection | null = null
	return {
		project(document, target) {
			const artboard = resolveArtboard(document, target)
			if (
				document === previousDocument &&
				artboard === previousArtboard &&
				previous
			)
				return previous
			const projection = Object.freeze({
				artboard,
				children: projectionNodes(document, options),
				title: document.title,
			}) satisfies SvgDocumentProjection
			previousDocument = document
			previousArtboard = artboard
			previous = projection
			return projection
		},
	}
}

function rgbHex(swatch: DesignSwatch): string {
	const { r, g, b } = resolvedRgb(swatch)
	return `#${[r, g, b]
		.map((component) => Math.round(component).toString(16).padStart(2, "0"))
		.join("")}`
}

function transform(object: DesignObject): string | undefined {
	const { a, b, c, d, e, f } = object.transform
	return a === 1 && b === 0 && c === 0 && d === 1 && e === 0 && f === 0
		? undefined
		: `matrix(${[a, b, c, d, e, f].map(number).join(" ")})`
}

function objectAttributes(projection: SvgObjectProjection): string {
	const { object, swatches } = projection
	const stroke = object.appearance.stroke
	const attributes: [string, string | undefined][] = [
		["fill", swatches.fill === undefined ? "none" : rgbHex(swatches.fill)],
		[
			"fill-rule",
			object.geometry.kind === "path"
				? (object.geometry.fillRule ?? "evenodd")
				: undefined,
		],
		[
			"stroke",
			swatches.stroke === undefined ? undefined : rgbHex(swatches.stroke),
		],
		["stroke-width", stroke === undefined ? undefined : number(stroke.width)],
		["stroke-linecap", stroke?.cap],
		["stroke-linejoin", stroke?.join],
		[
			"stroke-miterlimit",
			stroke === undefined ? undefined : number(stroke.miterLimit),
		],
		[
			"stroke-dasharray",
			stroke === undefined || stroke.dashArray.length === 0
				? undefined
				: stroke.dashArray.map(number).join(" "),
		],
		[
			"stroke-dashoffset",
			stroke === undefined || stroke.dashOffset === 0
				? undefined
				: number(stroke.dashOffset),
		],
		["transform", transform(object)],
	]
	return attributes
		.filter(
			(attribute): attribute is [string, string] => attribute[1] !== undefined,
		)
		.map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
		.join("")
}

function ellipseAttributes(
	geometry: Extract<DesignObject["geometry"], { kind: "ellipse" }>,
): string {
	const { centerX, centerY, radiusX, radiusY } = geometry
	return ` cx="${number(centerX)}" cy="${number(centerY)}" rx="${number(radiusX)}" ry="${number(radiusY)}"`
}

function projectSvgAlignedStroke(object: DesignObject) {
	const alignment = object.appearance.stroke?.alignment
	if (
		object.geometry.kind !== "ellipse" ||
		(alignment !== "inside" && alignment !== "outside")
	)
		return projectDesignAlignedStroke(object)

	// The native SVG ellipse is more precise than the four-cubic canvas
	// outline. Shorter arcs keep its stroke band flush with the native fill.
	const { centerX, centerY, radiusX, radiusY } = object.geometry
	const arcCount = 16
	const step = (2 * Math.PI) / arcCount
	const handleScale = (4 / 3) * Math.tan(step / 4)
	const contourId = `${object.id}:ellipse`
	const points = Array.from({ length: arcCount }, (_, index) => {
		const angle = index * step
		const tangentX = radiusX * Math.cos(angle) * handleScale
		const tangentY = radiusY * Math.sin(angle) * handleScale
		return {
			id: `${contourId}:${index}`,
			x: centerX + radiusX * Math.sin(angle),
			y: centerY - radiusY * Math.cos(angle),
			incoming: { x: -tangentX, y: -tangentY },
			outgoing: { x: tangentX, y: tangentY },
		}
	})
	return projectDesignAlignedStroke({
		...object,
		geometry: {
			kind: "path",
			contours: [{ id: contourId, closed: true, points }],
		},
	})
}

function serializePaintShape(
	object: DesignObject,
	swatch: DesignSwatch,
	indent: string,
): string {
	if (object.geometry.kind === "ellipse") {
		const matrix = transform(object)
		const transformAttribute =
			matrix === undefined ? "" : ` transform="${escapeXml(matrix)}"`
		return `${indent}<ellipse fill="${rgbHex(swatch)}"${transformAttribute}${ellipseAttributes(object.geometry)}/>`
	}
	return serializePaintPath(object, swatch, indent)
}

function serializePaintPath(
	object: DesignObject,
	swatch: DesignSwatch,
	indent: string,
): string {
	const d = projectDesignObjectContours(object)
		.map(contourSvgPath)
		.filter(Boolean)
		.join(" ")
	return `${indent}<path fill="${rgbHex(swatch)}" fill-rule="${designObjectFillRule(object)}" d="${escapeXml(d)}"/>`
}

function serializeObject(
	projection: SvgObjectProjection,
	indent: string,
): string {
	const { object } = projection
	const attributes = ` id="${escapeXml(object.id)}"${objectAttributes(projection)}`
	const title = `${indent}  <title>${escapeXml(object.name)}</title>`
	if (object.geometry.kind === "image") {
		const href =
			object.geometry.source.kind === "linked"
				? object.geometry.source.href
				: projection.imageResource === undefined
					? ""
					: `data:${projection.imageResource.mediaType};base64,${base64(projection.imageResource.bytes)}`
		return `${indent}<image${attributes} width="${number(object.geometry.intrinsicWidth)}" height="${number(object.geometry.intrinsicHeight)}" href="${escapeXml(href)}" preserveAspectRatio="none">\n${title}\n${indent}</image>`
	}
	const aligned =
		projection.swatches.stroke === undefined
			? null
			: projectSvgAlignedStroke(object)
	if (aligned !== null && projection.swatches.stroke !== undefined) {
		const fill = projection.swatches.fill
		const fillPath =
			fill === undefined
				? []
				: [serializePaintShape(object, fill, indent + "  ")]
		const strokePath = serializePaintPath(
			aligned.object,
			projection.swatches.stroke,
			indent + "  ",
		)
		return [
			`${indent}<g id="${escapeXml(object.id)}">`,
			title,
			...(aligned.alignment === "outside"
				? [strokePath, ...fillPath]
				: [...fillPath, strokePath]),
			`${indent}</g>`,
		].join("\n")
	}
	if (object.geometry.kind === "rectangle") {
		const { x, y, width, height } = object.geometry
		return `${indent}<rect${attributes} x="${number(x)}" y="${number(y)}" width="${number(width)}" height="${number(height)}">\n${title}\n${indent}</rect>`
	}
	if (object.geometry.kind === "ellipse")
		return `${indent}<ellipse${attributes}${ellipseAttributes(object.geometry)}>\n${title}\n${indent}</ellipse>`
	if (object.geometry.kind === "text")
		throw new Error(
			`Editable text ${object.id} must be expanded before SVG export.`,
		)
	if (object.geometry.kind === "artboard-link")
		throw new Error(
			`Linked artboard ${object.id} must be expanded before SVG export.`,
		)
	const d = object.geometry.contours
		.map(contourSvgPath)
		.filter(Boolean)
		.join(" ")
	return `${indent}<path${attributes} d="${escapeXml(d)}">\n${title}\n${indent}</path>`
}

function base64(bytes: Uint8Array): string {
	let binary = ""
	for (let offset = 0; offset < bytes.length; offset += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
	return btoa(binary)
}

function serializeClipObject(object: DesignObject, indent: string): string {
	const transformAttribute = transform(object)
	const attributes =
		transformAttribute === undefined
			? ""
			: ` transform="${escapeXml(transformAttribute)}"`
	if (object.geometry.kind === "rectangle") {
		const { x, y, width, height } = object.geometry
		return `${indent}<rect${attributes} x="${number(x)}" y="${number(y)}" width="${number(width)}" height="${number(height)}"/>`
	}
	if (object.geometry.kind === "ellipse")
		return `${indent}<ellipse${attributes}${ellipseAttributes(object.geometry)}/>`
	if (object.geometry.kind !== "path") return ""
	const d = object.geometry.contours
		.map(contourSvgPath)
		.filter(Boolean)
		.join(" ")
	return `${indent}<path${attributes} fill-rule="${object.geometry.fillRule ?? "evenodd"}" d="${escapeXml(d)}"/>`
}

function serializeNode(node: SvgProjectionNode, indent: string): string {
	if (node.kind === "object") return serializeObject(node, indent)
	const children = node.children.map((child) =>
		serializeNode(child, `${indent}  `),
	)
	const clippingObject = node.clippingObject
	const clipId = `${node.group.id}:clip`
	return [
		...(clippingObject === undefined
			? []
			: [
					`${indent}<defs><clipPath id="${escapeXml(clipId)}">`,
					serializeClipObject(clippingObject, `${indent}  `),
					`${indent}</clipPath></defs>`,
				]),
		`${indent}<g id="${escapeXml(node.group.id)}" aria-label="${escapeXml(node.group.name)}"${clippingObject === undefined ? "" : ` clip-path="url(#${escapeXml(clipId)})"`}>`,
		...children,
		`${indent}</g>`,
	].join("\n")
}

export function serializeSvg(projection: SvgDocumentProjection): string {
	const { artboard } = projection
	const clipId = "create-design-artboard-clip"
	const children = projection.children.map((node) =>
		serializeNode(node, "    "),
	)
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		`<svg xmlns="http://www.w3.org/2000/svg" width="${number(artboard.width)}" height="${number(artboard.height)}" viewBox="${[artboard.x, artboard.y, artboard.width, artboard.height].map(number).join(" ")}">`,
		`  <title>${escapeXml(projection.title)}</title>`,
		`  <defs><clipPath id="${clipId}"><rect x="${number(artboard.x)}" y="${number(artboard.y)}" width="${number(artboard.width)}" height="${number(artboard.height)}"/></clipPath></defs>`,
		`  <g clip-path="url(#${clipId})">`,
		...(artboard.backgroundColor === undefined
			? []
			: [
					`    <rect data-create-design-artboard-background="true" x="${number(artboard.x)}" y="${number(artboard.y)}" width="${number(artboard.width)}" height="${number(artboard.height)}" fill="${artboard.backgroundColor}"/>`,
				]),
		...children,
		"  </g>",
		"</svg>",
		"",
	].join("\n")
}

export function exportSvg(
	document: DesignDocument,
	target?: SvgExportTarget,
	options: SvgProjectionOptions = {},
): Uint8Array {
	return new TextEncoder().encode(
		serializeSvg(createSvgProjectionGraph(options).project(document, target)),
	)
}
