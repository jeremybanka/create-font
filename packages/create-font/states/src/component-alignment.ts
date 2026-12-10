/**
 * Glyphs' automatic component alignment.
 *
 * In a layer made only of components, the first component sits at the
 * origin and gives the layer its width. Each later component attaches: its
 * `_name` anchor is placed on the latest `name` anchor of the components
 * before it (or on the anchor its `anchor` property names), so marks stack.
 * A later component with nothing to attach to keeps its authored position,
 * except in a ligature (a name with `_`, such as `f_f`), where it is set
 * after the others and adds its width. Components with `disabled` alignment keep their authored
 * position; `horizontal` ones keep their authored vertical position.
 */

import { componentTransform, transformPoint } from "./components.ts"
import { propagateAnchorsWith } from "./mark-layout.ts"
import type {
	EditorComponentSource,
	EditorFontSource,
	EditorGlyphLayerSource,
	EditorGlyphSource,
	GlyphId,
	MasterId,
} from "./types.ts"

interface Point {
	readonly x: number
	readonly y: number
}

export interface AlignedComponent {
	readonly x: number
	readonly y: number
}

export interface ComponentAlignment {
	/** Positions of every component, in layer order. */
	readonly components: readonly AlignedComponent[]
	/** The layer's advance width. */
	readonly advanceWidth: number
}

/** Whether Glyphs aligns this layer's components automatically. */
export function isAutomaticallyAligned(layer: EditorGlyphLayerSource): boolean {
	const components = layer.components ?? []
	if (components.length === 0) return false
	if (layer.contours.length > 0)
		return components.some((component) => component.alignment === "forced")
	return components.some((component) => component.alignment !== "disabled")
}

const at = (component: EditorComponentSource, x: number, y: number) =>
	componentTransform({ ...component, x, y })

/**
 * Automatic positions and width for one layer, or null when the layer is not
 * automatically aligned.
 */
export function alignComponents(
	source: EditorFontSource,
	masterId: MasterId,
	glyphId: GlyphId,
): ComponentAlignment | null {
	const glyphs = new Map(source.glyphs.map((glyph) => [glyph.id, glyph]))
	return alignLayerComponents((id) => glyphs.get(id), masterId, glyphId)
}

/**
 * {@link alignComponents} over a glyph lookup. Anchors come from
 * `anchorsOf`, which defaults to propagating them on demand.
 */
export function alignLayerComponents(
	glyphOf: (glyphId: GlyphId) => EditorGlyphSource | undefined,
	masterId: MasterId,
	glyphId: GlyphId,
	anchorsOf: (glyphId: GlyphId) => ReadonlyMap<string, Point> = (id) =>
		propagateAnchorsWith(glyphOf, masterId, [id]).get(id) ?? new Map(),
): ComponentAlignment | null {
	const layerOf = (id: GlyphId) =>
		glyphOf(id)?.layers.find((layer) => layer.masterId === masterId)
	const layer = layerOf(glyphId)
	if (layer === undefined || !isAutomaticallyAligned(layer)) return null
	const components = layer.components ?? []
	const name = glyphOf(glyphId)!.name
	const ligature = name.indexOf("_") > 0
	const placed: AlignedComponent[] = []
	const available = new Map<string, Point>()
	let advanceWidth = 0
	for (const [index, component] of components.entries()) {
		const inner = anchorsOf(component.glyphId)
		const width = layerOf(component.glyphId)?.advanceWidth ?? 0
		if (component.alignment === "disabled") {
			placed.push({ x: component.x, y: component.y })
			continue
		}
		let position: Point | undefined
		if (index > 0) {
			// The attaching anchor: the one the component names, else the
			// first `_name` anchor whose `name` is available.
			const candidates = [...inner.keys()].filter(
				(name) => name.startsWith("_") && name.length > 1,
			)
			for (const attaching of candidates) {
				const target =
					component.anchor !== undefined &&
					component.anchor.split("_")[0] === attaching.slice(1)
						? available.get(component.anchor)
						: available.get(attaching.slice(1))
				if (target === undefined) continue
				const offset = transformPoint(
					at(component, 0, 0),
					inner.get(attaching)!,
				)
				position = { x: target.x - offset.x, y: target.y - offset.y }
				break
			}
		}
		if (position === undefined && (index === 0 || ligature)) {
			position = { x: index === 0 ? 0 : advanceWidth, y: 0 }
			advanceWidth += width
		}
		position ??= { x: component.x, y: component.y }
		if (component.alignment === "horizontal")
			position = { x: position.x, y: component.y }
		placed.push(position)
		const transform = at(component, position.x, position.y)
		for (const [name, point] of inner)
			if (!name.startsWith("_"))
				available.set(name, transformPoint(transform, point))
	}
	return { components: placed, advanceWidth }
}
