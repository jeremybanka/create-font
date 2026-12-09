/* eslint-disable lasertag/export-own-component-only, lasertag/render-tag-with-own-name -- Shared Konva scene components intentionally return renderer nodes. */
import type { SpaElement } from "@atom.io/spa"

import {
	Circle,
	Group,
	type KonvaEventObject,
	Line,
	Path,
	Rect,
} from "./canvas-renderer.ts"
import { omitProps } from "./jsx-utils.ts"

import type {
	VectorGesturePreview,
	VectorSnapGuide,
	VectorTransformHandle,
} from "./vector-gesture.ts"
import {
	vectorPenSegmentPath,
	vectorObjectPath,
	vectorShapeNodes,
	type VectorBounds,
} from "./vector-scene.ts"
import type { VectorNode, VectorObject, VectorPoint } from "./vector-editing.ts"

export function VectorContourPath(props: {
	readonly object: VectorObject
	readonly name: string
	readonly fill?: string
	readonly stroke?: string
	readonly fillEnabled?: boolean
	readonly fillRule?: "evenodd" | "nonzero"
	readonly opacity?: number
	readonly strokeWidth?: number
	readonly hitStrokeWidth?: number
	readonly dash?: number[]
	readonly dashOffset?: number
	readonly lineCap?: "butt" | "round" | "square"
	readonly lineJoin?: "miter" | "round" | "bevel"
	readonly miterLimit?: number
	readonly listening?: boolean
	readonly selected?: boolean
	readonly selectionStroke?: string
	readonly selectionStrokeWidth?: number
	readonly onPointerDown?: (event: KonvaEventObject<PointerEvent>) => void
	readonly onDoubleClick?: (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	) => void
	readonly onPointerEnter?: (event: KonvaEventObject<PointerEvent>) => void
	readonly onPointerLeave?: (event: KonvaEventObject<PointerEvent>) => void
}): SpaElement {
	const data = (): string => vectorObjectPath(props.object)
	return (
		<>
			<Path
				{...omitProps(
					props,
					"object",
					"name",
					"selected",
					"selectionStroke",
					"selectionStrokeWidth",
					"onDoubleClick",
				)}
				name={`vector-contour-path ${props.name}`}
				data={data()}
				onDblClick={(event) => props.onDoubleClick?.(event)}
				onDblTap={(event) => props.onDoubleClick?.(event)}
			/>
			{props.selected ? (
				<Path
					name="vector-contour-selection"
					data={data()}
					fillEnabled={false}
					stroke={props.selectionStroke ?? "#e17352"}
					strokeWidth={props.selectionStrokeWidth ?? 1}
					listening={false}
				/>
			) : null}
		</>
	)
}

export function VectorControlHandles(props: {
	readonly node: VectorNode
	readonly inverseScale: number
	readonly color: string
	readonly selected?: boolean
	readonly selectedHandles?: readonly ("incoming" | "outgoing")[]
	readonly listening?: boolean
	readonly draggable?: boolean
	readonly nodeShape?: "circle" | "square" | "endpoint"
	/** Visible node footprint in physical screen pixels. */
	readonly nodeSize?: number
	/** Visible node stroke width in physical screen pixels. */
	readonly nodeStrokeWidth?: number
	/** Optional selected-node fill; defaults to the ordinary fill. */
	readonly selectedFill?: string
	/** Preserve the legacy selected-node halo unless explicitly disabled. */
	readonly showSelectedNodeHalo?: boolean
	readonly endpointNormal?: VectorPoint
	readonly fill?: string
	readonly stroke?: string
	readonly handleColor?: string
	readonly handleOpacity?: Readonly<
		Partial<Record<"incoming" | "outgoing", number>>
	>
	readonly nodeHitRadius?: number
	readonly handleHitRadius?: Readonly<
		Partial<Record<"incoming" | "outgoing", number>>
	>
	readonly onNodePointerDown?: (event: KonvaEventObject<PointerEvent>) => void
	readonly onNodeDoubleClick?: (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	) => void
	readonly onNodeDragStart?: (event: KonvaEventObject<DragEvent>) => void
	readonly onNodeDragMove?: (event: KonvaEventObject<DragEvent>) => void
	readonly onNodeDragEnd?: (event: KonvaEventObject<DragEvent>) => void
	readonly onHandlePointerDown?: (
		handle: "incoming" | "outgoing",
		event: KonvaEventObject<PointerEvent>,
	) => void
	readonly onHandleDoubleClick?: (
		handle: "incoming" | "outgoing",
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	) => void
	readonly onHandleDragStart?: (
		handle: "incoming" | "outgoing",
		event: KonvaEventObject<DragEvent>,
	) => void
	readonly onHandleDragMove?: (
		handle: "incoming" | "outgoing",
		event: KonvaEventObject<DragEvent>,
	) => void
	readonly onHandleDragEnd?: (
		handle: "incoming" | "outgoing",
		event: KonvaEventObject<DragEvent>,
	) => void
}): SpaElement {
	const selected = (): boolean => props.selected ?? false
	const stroke = (): string => props.stroke ?? props.color
	const handleColor = (): string => props.handleColor ?? props.color
	const draggable = (): boolean => props.draggable ?? false
	// Handlers are created once and read the current callbacks when invoked.
	const nodeHandlers = {
		onPointerDown: (event: KonvaEventObject<PointerEvent>) =>
			props.onNodePointerDown?.(event),
		onDblClick: (event: KonvaEventObject<MouseEvent>) =>
			props.onNodeDoubleClick?.(event),
		onDblTap: (event: KonvaEventObject<MouseEvent | TouchEvent>) =>
			props.onNodeDoubleClick?.(event),
		onDragStart: (event: KonvaEventObject<DragEvent>) =>
			props.onNodeDragStart?.(event),
		onDragMove: (event: KonvaEventObject<DragEvent>) =>
			props.onNodeDragMove?.(event),
		onDragEnd: (event: KonvaEventObject<DragEvent>) =>
			props.onNodeDragEnd?.(event),
	}
	const nodeProps = () => ({
		id: props.node.id,
		name: "vector-node outline-point",
		x: props.node.x,
		y: props.node.y,
		fill: selected()
			? (props.selectedFill ?? props.fill ?? "#fff")
			: (props.fill ?? "#fff"),
		stroke: stroke(),
		strokeWidth:
			(props.nodeStrokeWidth ?? (selected() ? 2 : 1.5)) * props.inverseScale,
		draggable: draggable(),
	})
	return (
		<Group name="vector-controls" listening={props.listening ?? false}>
			{(["incoming", "outgoing"] as const).map((handle) => {
				const vector = props.node[handle]
				if (vector === undefined) return null
				const endpoint = {
					x: props.node.x + vector.x,
					y: props.node.y + vector.y,
				}
				return (
					<Group key={handle}>
						<Line
							name={`vector-handle-line vector-handle-${handle}`}
							points={[props.node.x, props.node.y, endpoint.x, endpoint.y]}
							stroke={props.color}
							strokeWidth={props.inverseScale}
							opacity={props.handleOpacity?.[handle] ?? 1}
							listening={false}
						/>
						{props.handleHitRadius?.[handle] === undefined ? null : (
							<Circle
								name="outline-control-helper"
								x={endpoint.x}
								y={endpoint.y}
								radius={props.handleHitRadius?.[handle]}
								fill="rgb(0 0 0 / 0.001)"
								onPointerDown={(event) =>
									props.onHandlePointerDown?.(handle, event)
								}
							/>
						)}
						<Circle
							name={`vector-handle vector-handle-${handle} bezier-handle`}
							x={endpoint.x}
							y={endpoint.y}
							radius={3.5 * props.inverseScale}
							fill={handleColor()}
							stroke={stroke()}
							strokeWidth={props.inverseScale}
							opacity={props.handleOpacity?.[handle] ?? 1}
							draggable={draggable()}
							onPointerDown={(event) =>
								props.onHandlePointerDown?.(handle, event)
							}
							onDblClick={(event) => props.onHandleDoubleClick?.(handle, event)}
							onDblTap={(event) => props.onHandleDoubleClick?.(handle, event)}
							onDragStart={(event) => props.onHandleDragStart?.(handle, event)}
							onDragMove={(event) => props.onHandleDragMove?.(handle, event)}
							onDragEnd={(event) => props.onHandleDragEnd?.(handle, event)}
						/>
						{(props.selectedHandles ?? []).includes(handle) ? (
							<Circle
								name={`vector-handle-selection vector-handle-selection-${handle}`}
								x={endpoint.x}
								y={endpoint.y}
								radius={8 * props.inverseScale}
								stroke={props.color}
								strokeWidth={2 * props.inverseScale}
								listening={false}
							/>
						) : null}
					</Group>
				)
			})}
			{selected() && (props.showSelectedNodeHalo ?? true) ? (
				<Circle
					name="vector-node-selection"
					x={props.node.x}
					y={props.node.y}
					radius={10 * props.inverseScale}
					stroke={props.color}
					strokeWidth={2 * props.inverseScale}
					listening={false}
				/>
			) : null}
			{props.nodeHitRadius === undefined ? null : (
				<Circle
					name="outline-control-helper"
					x={props.node.x}
					y={props.node.y}
					radius={props.nodeHitRadius}
					fill="rgb(0 0 0 / 0.001)"
					onPointerDown={(event) => props.onNodePointerDown?.(event)}
				/>
			)}
			{(props.nodeShape ?? "circle") === "endpoint" &&
			props.endpointNormal !== undefined ? (
				<Line
					{...nodeHandlers}
					{...nodeProps()}
					points={[
						-(props.endpointNormal?.x ?? 0) * 6 * props.inverseScale,
						-(props.endpointNormal?.y ?? 0) * 6 * props.inverseScale,
						(props.endpointNormal?.x ?? 0) * 6 * props.inverseScale,
						(props.endpointNormal?.y ?? 0) * 6 * props.inverseScale,
					]}
					strokeWidth={2 * props.inverseScale}
					lineCap="round"
				/>
			) : props.nodeShape === "square" ? (
				<Rect
					{...nodeHandlers}
					{...nodeProps()}
					width={(props.nodeSize ?? 9) * props.inverseScale}
					height={(props.nodeSize ?? 9) * props.inverseScale}
					offsetX={((props.nodeSize ?? 9) / 2) * props.inverseScale}
					offsetY={((props.nodeSize ?? 9) / 2) * props.inverseScale}
				/>
			) : (
				<Circle
					{...nodeHandlers}
					{...nodeProps()}
					radius={((props.nodeSize ?? 10) / 2) * props.inverseScale}
				/>
			)}
		</Group>
	)
}

/** Zoom-invariant direct-manipulation control for one selected hard corner. */
/** @internal Used by implementation tests. */
export function vectorCornerHandlePosition(
	node: VectorNode,
	previous: VectorNode,
	next: VectorNode,
	inverseScale: number,
): Readonly<{ x: number; y: number }> | null {
	if (node.mode !== "hard") return null
	const beforeChord = { x: previous.x - node.x, y: previous.y - node.y }
	const afterChord = { x: next.x - node.x, y: next.y - node.y }
	const beforeChordLength = Math.hypot(beforeChord.x, beforeChord.y)
	const afterChordLength = Math.hypot(afterChord.x, afterChord.y)
	if (beforeChordLength <= 1e-6 || afterChordLength <= 1e-6) return null
	const before =
		node.incoming !== undefined &&
		Math.hypot(node.incoming.x, node.incoming.y) > 1e-6
			? node.incoming
			: beforeChord
	const after =
		node.outgoing !== undefined &&
		Math.hypot(node.outgoing.x, node.outgoing.y) > 1e-6
			? node.outgoing
			: afterChord
	const beforeLength = Math.hypot(before.x, before.y)
	const afterLength = Math.hypot(after.x, after.y)
	const direction = {
		x: before.x / beforeLength + after.x / afterLength,
		y: before.y / beforeLength + after.y / afterLength,
	}
	const directionLength = Math.hypot(direction.x, direction.y)
	if (directionLength <= 1e-4) return null
	const visualInset = Math.min(
		18 * inverseScale,
		beforeChordLength * 0.3,
		afterChordLength * 0.3,
	)
	return {
		x: node.x + (direction.x / directionLength) * visualInset,
		y: node.y + (direction.y / directionLength) * visualInset,
	}
}

export function VectorCornerHandle(props: {
	readonly node: VectorNode
	readonly previous: VectorNode
	readonly next: VectorNode
	readonly position?: Readonly<{ x: number; y: number }>
	readonly inverseScale: number
	readonly color: string
	readonly listening?: boolean
	readonly draggable?: boolean
	readonly onPointerDown?: (event: KonvaEventObject<PointerEvent>) => void
	readonly onPointerCancel?: (event: KonvaEventObject<PointerEvent>) => void
	readonly onLostPointerCapture?: (
		event: KonvaEventObject<PointerEvent>,
	) => void
	readonly onDragStart?: (event: KonvaEventObject<DragEvent>) => void
	readonly onDragMove?: (event: KonvaEventObject<DragEvent>) => void
	readonly onDragEnd?: (event: KonvaEventObject<DragEvent>) => void
}): SpaElement {
	const point = (): Readonly<{ x: number; y: number }> | null =>
		props.position ??
		vectorCornerHandlePosition(
			props.node,
			props.previous,
			props.next,
			props.inverseScale,
		)
	const handle = (at: Readonly<{ x: number; y: number }> | null) =>
		at === null ? null : (
			<Circle
				id={`corner-profile:${props.node.id}`}
				name="vector-corner-profile-handle"
				x={at.x}
				y={at.y}
				radius={5 * props.inverseScale}
				fill="#fff"
				stroke={props.color}
				strokeWidth={1.5 * props.inverseScale}
				hitStrokeWidth={16 * props.inverseScale}
				listening={props.listening ?? false}
				draggable={props.draggable ?? false}
				onPointerDown={(event) => props.onPointerDown?.(event)}
				onPointerCancel={(event) => props.onPointerCancel?.(event)}
				onLostPointerCapture={(event: KonvaEventObject<PointerEvent>) =>
					props.onLostPointerCapture?.(event)
				}
				onDragStart={(event) => props.onDragStart?.(event)}
				onDragMove={(event) => props.onDragMove?.(event)}
				onDragEnd={(event) => props.onDragEnd?.(event)}
			/>
		)
	return <>{handle(point())}</>
}

export function VectorPenPreview(props: {
	readonly preview: Extract<VectorGesturePreview, { readonly kind: "pen" }>
	readonly preceding?: readonly (VectorPoint &
		Partial<Pick<VectorNode, "incoming" | "outgoing" | "mode">>)[]
	readonly inverseScale: number
	readonly color: string
	readonly fill?: string
	readonly fillEnabled?: boolean
	readonly stroke?: string
	readonly strokeWidth?: number
	readonly lineCap?: "butt" | "round" | "square"
	readonly lineJoin?: "miter" | "round" | "bevel"
	readonly miterLimit?: number
	readonly dash?: number[]
	readonly dashOffset?: number
	/** When present, paints the complete draft's editing indication separately. */
	readonly selectionStroke?: string
	readonly selectionStrokeWidth?: number
	/** Prospective endpoint, including the incoming handle used if committed. */
	readonly hangingPoint?: VectorPoint & Partial<Pick<VectorNode, "incoming">>
	/** Indicates that clicking the prospective endpoint will connect the draft. */
	readonly hangingConnected?: boolean
	readonly handleFill?: string
}): SpaElement {
	const preceding = () => props.preceding ?? []
	const selectionStrokeWidth = (): number =>
		props.selectionStrokeWidth ?? props.inverseScale
	const handleFill = (): string => props.handleFill ?? "#fff"
	const node = (): VectorNode => ({
		id: "pen-preview",
		x: props.preview.point.x,
		y: props.preview.point.y,
		mode: props.preview.mode,
		...(props.preview.handles?.incoming === undefined
			? {}
			: { incoming: props.preview.handles.incoming }),
		...(props.preview.handles?.outgoing === undefined
			? {}
			: { outgoing: props.preview.handles.outgoing }),
	})
	const nodes = (): readonly VectorNode[] => [
		...preceding().map((point, index) => ({
			id: `pen-preview:${index}`,
			mode:
				point.mode ??
				(point.incoming === undefined && point.outgoing === undefined
					? ("hard" as const)
					: ("soft" as const)),
			x: point.x,
			y: point.y,
			...(point.incoming === undefined ? {} : { incoming: point.incoming }),
			...(point.outgoing === undefined ? {} : { outgoing: point.outgoing }),
		})),
		node(),
	]
	const renderedStroke = (): string | undefined =>
		props.stroke ??
		(props.selectionStroke === undefined ? props.color : undefined)
	const hanging = (
		point: (VectorPoint & Partial<Pick<VectorNode, "incoming">>) | undefined,
	) =>
		point === undefined ? null : (
			<Path
				name="pen-preview-hanging"
				data={vectorPenSegmentPath(node(), point)}
				stroke={props.selectionStroke ?? props.color}
				strokeWidth={selectionStrokeWidth()}
				listening={false}
			/>
		)
	const connection = (
		point: (VectorPoint & Partial<Pick<VectorNode, "incoming">>) | undefined,
	) =>
		point === undefined || !props.hangingConnected ? null : (
			<Circle
				name="pen-preview-connection"
				x={point.x}
				y={point.y}
				radius={5 * props.inverseScale}
				fill={handleFill()}
				stroke={props.selectionStroke ?? props.color}
				strokeWidth={2 * props.inverseScale}
				listening={false}
			/>
		)
	return (
		<Group name="vector-pen-preview" listening={false}>
			{preceding().length === 0 ? null : (
				<VectorContourPath
					name="pen-preview-path"
					object={{
						id: "pen-preview",
						name: "Pen preview",
						style: { kind: "neutral" },
						contours: [
							{
								id: "pen-preview:contour",
								closed: false,
								nodes: nodes(),
							},
						],
					}}
					{...(props.fill === undefined ? {} : { fill: props.fill })}
					fillEnabled={props.fillEnabled ?? false}
					{...(renderedStroke() === undefined
						? {}
						: { stroke: renderedStroke() as string })}
					strokeWidth={props.strokeWidth ?? 1.5 * props.inverseScale}
					{...(props.lineCap === undefined ? {} : { lineCap: props.lineCap })}
					{...(props.lineJoin === undefined
						? {}
						: { lineJoin: props.lineJoin })}
					{...(props.miterLimit === undefined
						? {}
						: { miterLimit: props.miterLimit })}
					{...(props.dash === undefined ? {} : { dash: props.dash })}
					{...(props.dashOffset === undefined
						? {}
						: { dashOffset: props.dashOffset })}
					selected={props.selectionStroke !== undefined}
					{...(props.selectionStroke === undefined
						? {}
						: { selectionStroke: props.selectionStroke })}
					selectionStrokeWidth={selectionStrokeWidth()}
					listening={false}
				/>
			)}
			{hanging(props.hangingPoint)}
			{connection(props.hangingPoint)}
			<VectorControlHandles
				node={node()}
				inverseScale={props.inverseScale}
				color={props.color}
				fill={handleFill()}
			/>
		</Group>
	)
}

export function VectorShapePreview(props: {
	readonly preview: Extract<VectorGesturePreview, { readonly kind: "shape" }>
	readonly inverseScale: number
	readonly color: string
	readonly fill?: string
}): SpaElement {
	const object = (): VectorObject => ({
		id: "shape-preview",
		name: "Shape preview",
		style: { kind: "neutral" },
		contours: [
			{
				id: "shape-preview:contour",
				closed: true,
				nodes: vectorShapeNodes(props.preview.shape, props.preview.bounds),
			},
		],
	})
	return (
		<VectorContourPath
			name="shape-placement-preview"
			object={object()}
			fill={props.fill ?? props.color}
			opacity={0.12}
			stroke={props.color}
			strokeWidth={1.5 * props.inverseScale}
			dash={[5 * props.inverseScale, 4 * props.inverseScale]}
			listening={false}
		/>
	)
}

const DEFAULT_SELECTION_HANDLES = ["nw", "ne", "se", "sw"] as const

const handlePoint = (
	bounds: VectorBounds,
	handle: Exclude<VectorTransformHandle, "move" | "rotation">,
): VectorPoint => ({
	x: handle.includes("w")
		? bounds.minX
		: handle.includes("e")
			? bounds.maxX
			: (bounds.minX + bounds.maxX) / 2,
	y: handle.includes("n")
		? bounds.minY
		: handle.includes("s")
			? bounds.maxY
			: (bounds.minY + bounds.maxY) / 2,
})

export function VectorSelectionBounds(props: {
	readonly bounds: VectorBounds
	readonly inverseScale: number
	readonly color: string
	readonly handles?: readonly Exclude<
		VectorTransformHandle,
		"move" | "rotation"
	>[]
	readonly rotation?: boolean
	readonly listening?: boolean
	readonly yAxis?: "up" | "down"
	readonly draggable?: boolean
	readonly fillOpacity?: number
	readonly strokeWidth?: number
	readonly onHandlePointerDown?: (
		handle: VectorTransformHandle,
		event: KonvaEventObject<PointerEvent>,
	) => void
	readonly onHandleDragStart?: (
		handle: VectorTransformHandle,
		event: KonvaEventObject<DragEvent>,
	) => void
	readonly onHandleDragMove?: (
		handle: VectorTransformHandle,
		event: KonvaEventObject<DragEvent>,
	) => void
	readonly onHandleDragEnd?: (
		handle: VectorTransformHandle,
		event: KonvaEventObject<DragEvent>,
	) => void
	readonly onHandlePointerEnter?: (handle: VectorTransformHandle) => void
	readonly onHandlePointerLeave?: (handle: VectorTransformHandle) => void
}): SpaElement {
	const yAxis = (): "up" | "down" => props.yAxis ?? "down"
	const draggable = (): boolean => props.draggable ?? false
	const orientedBounds = (): VectorBounds =>
		yAxis() === "down"
			? props.bounds
			: {
					minX: props.bounds.minX,
					maxX: props.bounds.maxX,
					minY: props.bounds.maxY,
					maxY: props.bounds.minY,
				}
	const rotationPoint = (): VectorPoint => ({
		x: (props.bounds.minX + props.bounds.maxX) / 2,
		y:
			yAxis() === "down"
				? props.bounds.minY - 28 * props.inverseScale
				: props.bounds.maxY + 28 * props.inverseScale,
	})
	return (
		<Group name="vector-selection-bounds" listening={props.listening ?? true}>
			<Rect
				name="transform-selection-box"
				x={props.bounds.minX}
				y={props.bounds.minY}
				width={props.bounds.maxX - props.bounds.minX}
				height={props.bounds.maxY - props.bounds.minY}
				fill={props.color}
				opacity={props.fillOpacity ?? 0.06}
				stroke={props.color}
				strokeWidth={props.strokeWidth ?? 1.5 * props.inverseScale}
				draggable={draggable()}
				onPointerDown={(event) => props.onHandlePointerDown?.("move", event)}
				onDragStart={(event) => props.onHandleDragStart?.("move", event)}
				onDragMove={(event) => props.onHandleDragMove?.("move", event)}
				onDragEnd={(event) => props.onHandleDragEnd?.("move", event)}
				onMouseEnter={() => props.onHandlePointerEnter?.("move")}
				onMouseLeave={() => props.onHandlePointerLeave?.("move")}
			/>
			{(props.handles ?? DEFAULT_SELECTION_HANDLES).map((handle) => {
				const point = handlePoint(orientedBounds(), handle)
				return (
					<Rect
						key={handle}
						name={`transform-handle transform-handle-${handle}`}
						x={point.x}
						y={point.y}
						width={10 * props.inverseScale}
						height={10 * props.inverseScale}
						offsetX={5 * props.inverseScale}
						offsetY={5 * props.inverseScale}
						fill="#fff"
						stroke={props.color}
						strokeWidth={1.5 * props.inverseScale}
						draggable={draggable()}
						onPointerDown={(event) =>
							props.onHandlePointerDown?.(handle, event)
						}
						onDragStart={(event) => props.onHandleDragStart?.(handle, event)}
						onDragMove={(event) => props.onHandleDragMove?.(handle, event)}
						onDragEnd={(event) => props.onHandleDragEnd?.(handle, event)}
						onMouseEnter={() => props.onHandlePointerEnter?.(handle)}
						onMouseLeave={() => props.onHandlePointerLeave?.(handle)}
					/>
				)
			})}
			{props.rotation ? (
				<Line
					key="rotation-stem"
					name="transform-rotation-stem"
					points={[
						(props.bounds.minX + props.bounds.maxX) / 2,
						yAxis() === "down" ? props.bounds.minY : props.bounds.maxY,
						rotationPoint().x,
						rotationPoint().y,
					]}
					stroke={props.color}
					strokeWidth={1.5 * props.inverseScale}
					listening={false}
				/>
			) : null}
			{props.rotation ? (
				<Circle
					key="rotation"
					name="transform-rotation"
					x={rotationPoint().x}
					y={rotationPoint().y}
					radius={7 * props.inverseScale}
					fill="#fff"
					stroke={props.color}
					strokeWidth={1.5 * props.inverseScale}
					draggable={draggable()}
					onPointerDown={(event) =>
						props.onHandlePointerDown?.("rotation", event)
					}
					onDragStart={(event) => props.onHandleDragStart?.("rotation", event)}
					onDragMove={(event) => props.onHandleDragMove?.("rotation", event)}
					onDragEnd={(event) => props.onHandleDragEnd?.("rotation", event)}
					onMouseEnter={() => props.onHandlePointerEnter?.("rotation")}
					onMouseLeave={() => props.onHandlePointerLeave?.("rotation")}
				/>
			) : null}
		</Group>
	)
}

export function VectorSnapGuides(props: {
	readonly guides: readonly VectorSnapGuide[]
	readonly inverseScale: number
	readonly color: string
}): SpaElement {
	return (
		<Group name="vector-snap-guides" listening={false}>
			{props.guides.map((guide) => (
				<Line
					key={guide.id}
					name={`active-snap active-snap-${guide.axis}`}
					points={[...guide.points]}
					stroke={props.color}
					strokeWidth={props.inverseScale}
					dash={[4 * props.inverseScale, 3 * props.inverseScale]}
				/>
			))}
		</Group>
	)
}
