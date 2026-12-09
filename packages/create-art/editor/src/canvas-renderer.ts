import type { Children, SpaElement } from "@atom.io/spa"
import { onCleanup, onMount } from "@atom.io/spa"
import { jsx, merge } from "@atom.io/spa/jsx-runtime"
import { bindScene, createSceneRenderer } from "@atom.io/spa/renderer"
import type Konva from "konva"
import { Container } from "konva/lib/Container.js"
import "konva/lib/Core.js"
import { Group as KonvaGroup } from "konva/lib/Group.js"
import { Layer as KonvaLayer } from "konva/lib/Layer.js"
import type { KonvaEventObject, Node as KonvaNode } from "konva/lib/Node.js"
import { Circle as KonvaCircle } from "konva/lib/shapes/Circle.js"
import { Image as KonvaImage } from "konva/lib/shapes/Image.js"
import { Line as KonvaLine } from "konva/lib/shapes/Line.js"
import { Path as KonvaPath } from "konva/lib/shapes/Path.js"
import { Rect as KonvaRect } from "konva/lib/shapes/Rect.js"
import { Text as KonvaText } from "konva/lib/shapes/Text.js"
import { Stage as KonvaStage } from "konva/lib/Stage.js"

export type { KonvaEventObject } from "konva/lib/Node.js"

type Handler<E extends Event> = (event: KonvaEventObject<E>) => void

/** Konva events the editors bind; each `on*` property maps to `node.on`. */
export interface CanvasNodeEvents {
	onClick?: Handler<MouseEvent>
	onContextMenu?: Handler<PointerEvent>
	onDblClick?: Handler<MouseEvent>
	onDblTap?: Handler<TouchEvent>
	onDragEnd?: Handler<DragEvent>
	onDragMove?: Handler<DragEvent>
	onDragStart?: Handler<DragEvent>
	onLostPointerCapture?: Handler<PointerEvent>
	onMouseDown?: Handler<MouseEvent>
	onMouseEnter?: Handler<MouseEvent>
	onMouseLeave?: Handler<MouseEvent>
	onMouseMove?: Handler<MouseEvent>
	onMouseOut?: Handler<MouseEvent>
	onMouseOver?: Handler<MouseEvent>
	onMouseUp?: Handler<MouseEvent>
	onPointerCancel?: Handler<PointerEvent>
	onPointerDown?: Handler<PointerEvent>
	onPointerEnter?: Handler<PointerEvent>
	onPointerLeave?: Handler<PointerEvent>
	onPointerMove?: Handler<PointerEvent>
	onPointerOut?: Handler<PointerEvent>
	onPointerOver?: Handler<PointerEvent>
	onPointerUp?: Handler<PointerEvent>
	onTap?: Handler<TouchEvent>
	onTouchEnd?: Handler<TouchEvent>
	onTouchMove?: Handler<TouchEvent>
	onTouchStart?: Handler<TouchEvent>
	onWheel?: Handler<WheelEvent>
}

type NodeProps<Config, Node> = Config &
	CanvasNodeEvents & {
		children?: Children
		key?: string | number
		ref?: (node: Node | null) => void
	}

const constructors: Record<string, new (config: object) => KonvaNode> = {
	Layer: KonvaLayer,
	Group: KonvaGroup,
	Rect: KonvaRect,
	Circle: KonvaCircle,
	Line: KonvaLine,
	Text: KonvaText,
	Image: KonvaImage as unknown as new (config: object) => KonvaNode,
	Path: KonvaPath,
}

function updateNode(
	node: KonvaNode,
	props: Record<string, unknown>,
	previous: Record<string, unknown>,
): void {
	for (const key of new Set([
		...Object.keys(previous),
		...Object.keys(props),
	])) {
		if (key === "key" || key === "children" || key === "ref") continue
		if (Object.is(props[key], previous[key])) continue
		if (key.startsWith("on")) {
			const event = key.slice(2).toLowerCase()
			if (previous[key]) node.off(event, previous[key] as () => void)
			if (props[key]) node.on(event, props[key] as () => void)
		} else node.setAttr(key, props[key])
	}
}

/**
 * The editors' Konva host on SPA's scene renderer. SPA's bundled adapter
 * restacks every child whenever any child is revisited, which is quadratic in
 * Konva for the keyed lists a canvas redraws; this host leaves an unchanged
 * order alone and restacks a changed one in a single pass.
 */
const renderer = createSceneRenderer<KonvaNode>({
	create(type) {
		const Constructor = constructors[type]
		if (Constructor === undefined)
			throw new Error(`canvas-renderer: unknown node ${type}`)
		return new Constructor({})
	},
	update: updateNode,
	children(parent, children) {
		if (!(parent instanceof Container)) {
			if (children.length > 0)
				throw new Error("canvas-renderer: shapes cannot contain children")
			return
		}
		const current = parent.children as KonvaNode[]
		if (
			current.length === children.length &&
			children.every((child, index) => current[index] === child)
		)
			return
		const wanted = new Set(children)
		for (const child of [...current]) if (!wanted.has(child)) child.remove()
		for (const child of children)
			if (child.getParent() !== parent)
				(parent as Container<KonvaNode>).add(child)
		if (parent instanceof KonvaStage) {
			// Layers own canvases; Konva reorders those elements through zIndex.
			children.forEach((child, index) => child.zIndex(index))
			return
		}
		parent.children = [...children] as typeof parent.children
		parent._setChildrenIndices()
		parent._requestDraw()
	},
	destroy(node) {
		node.off()
		node.destroy()
	},
})

type NodeComponent<Config, Node> = (
	props: NodeProps<Config, Node>,
) => SpaElement
/**
 * Scene tags are passed to JSX as their names. The renderer creates the node
 * for a string type directly; a component wrapper would add an owner per node
 * whose every revisit asks the parent to restack all of its children.
 */
const component = <Config, Node>(type: string) =>
	type as unknown as NodeComponent<Config, Node>

export const Layer = component<Konva.LayerConfig, Konva.Layer>("Layer")
export const Group = component<Konva.ContainerConfig, Konva.Group>("Group")
export const Rect = component<Konva.RectConfig, Konva.Rect>("Rect")
export const Circle = component<Konva.CircleConfig, Konva.Circle>("Circle")
export const Line = component<Konva.LineConfig, Konva.Line>("Line")
export const Text = component<Konva.TextConfig, Konva.Text>("Text")
export const Image = component<Konva.ImageConfig, Konva.Image>("Image")
export const Path = component<Konva.PathConfig, Konva.Path>("Path")

export type StageProps = NodeProps<
	Omit<Konva.StageConfig, "container">,
	Konva.Stage
> & {
	readonly className?: string
	readonly role?: string
	readonly style?: string
	readonly tabIndex?: number
	readonly title?: string
	readonly [attribute: `aria-${string}` | `data-${string}`]: unknown
}

const HOST_ATTRIBUTE =
	/^(?:className|role|style|tabIndex|title|aria-.+|data-.+)$/
const HOST_STYLE = "display:block;height:100%;width:100%;"

function select(
	props: Record<string, unknown>,
	host: boolean,
): Record<string, unknown> {
	const selected: Record<string, unknown> = {}
	for (const key of Object.keys(props))
		if (HOST_ATTRIBUTE.test(key) === host) selected[key] = props[key]
	return selected
}

/**
 * A full-size host for a Konva stage. DOM attributes (`className`, `role`,
 * `style`, `tabIndex`, `title`, `aria-*`, `data-*`) apply to the host element;
 * every other property configures the stage.
 */
export function Stage(props: StageProps): SpaElement {
	let host: HTMLElement | null = null
	onMount(() => {
		// Konva clears its container; SPA keeps markers in the host element.
		const surface = host!.ownerDocument.createElement("div")
		host!.append(surface)
		onCleanup(() => {
			surface.remove()
		})
		const stage = new KonvaStage({
			container: surface,
			width: props.width ?? 300,
			height: props.height ?? 150,
		})
		onCleanup(() => {
			stage.off()
			stage.destroy()
		})
		let previous: Record<string, unknown> = {}
		bindScene(
			() => select(props, false),
			(next) => {
				updateNode(stage, next, previous)
				previous = next
			},
		)
		props.ref?.(stage as unknown as Konva.Stage)
		onCleanup(() => props.ref?.(null))
		renderer.mount(() => props.children, stage)
	})
	return jsx(
		"canvas-stage",
		merge(
			() => select(props, true),
			() => ({ style: `${HOST_STYLE}${props.style ?? ""}` }),
			{
				ref: (element: HTMLElement | null) => {
					host = element
				},
			},
		),
	)
}
