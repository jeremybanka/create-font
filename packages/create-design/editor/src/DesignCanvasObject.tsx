import {
	canvasToolCursor,
	Group,
	Image as CanvasImage,
	type KonvaEventObject,
	Rect,
	Text,
	VectorContourPath,
} from "@create-art/editor"
import type { Children } from "@atom.io/spa"
import { onCleanup, useDisposal, useGetter } from "@atom.io/spa"
import {
	designObjectFillRule,
	IDENTITY_DESIGN_TRANSFORM,
	projectDesignObjectContours,
	swatchCss,
} from "@create-design/model"
import type { DesignTextService } from "@create-design/text"

import type { DesignEditorState } from "./design-editor-state.ts"
import {
	designTextKonvaTransform,
	estimateDesignTextLayout,
} from "./design-text.ts"
import { projectDesignVectorRenderObject } from "./design-vector-adapter.ts"
import type { DesignObject } from "./types.ts"

function imageTransform(object: DesignObject): Readonly<{
	x: number
	y: number
	rotation: number
	scaleX: number
	scaleY: number
	skewX: number
}> {
	const { a, b, c, d, e, f } = object.transform
	const scaleX = Math.hypot(a, b) || 1
	const determinant = a * d - b * c
	return {
		x: e,
		y: f,
		rotation: (Math.atan2(b, a) * 180) / Math.PI,
		scaleX,
		scaleY: determinant / scaleX,
		skewX: (Math.atan2(a * c + b * d, scaleX * scaleX) * 180) / Math.PI,
	}
}

/* eslint-disable lasertag/render-tag-with-own-name -- Konva clipping groups must remain renderer nodes rather than DOM custom elements. */
function designMaskClip(
	mask: DesignObject,
): (
	context: Pick<
		CanvasRenderingContext2D,
		"beginPath" | "bezierCurveTo" | "closePath" | "lineTo" | "moveTo"
	>,
) => void {
	return (context) => {
		context.beginPath()
		for (const contour of projectDesignObjectContours(mask)) {
			const first = contour.points[0]
			if (first === undefined) continue
			context.moveTo(first.x, first.y)
			const segment = (
				from: (typeof contour.points)[number],
				to: (typeof contour.points)[number],
			) => {
				if (from.outgoing === undefined && to.incoming === undefined)
					context.lineTo(to.x, to.y)
				else {
					const outgoing = from.outgoing ?? { x: 0, y: 0 }
					const incoming = to.incoming ?? { x: 0, y: 0 }
					context.bezierCurveTo(
						from.x + outgoing.x,
						from.y + outgoing.y,
						to.x + incoming.x,
						to.y + incoming.y,
						to.x,
						to.y,
					)
				}
			}
			for (
				let pointIndex = 1;
				pointIndex < contour.points.length;
				pointIndex += 1
			)
				segment(contour.points[pointIndex - 1]!, contour.points[pointIndex]!)
			if (contour.closed) {
				segment(contour.points.at(-1)!, first)
				context.closePath()
			}
		}
	}
}

function DesignCanvasMasks(
	props: Readonly<{
		children: Children
		masks: readonly DesignObject[]
		index?: number
	}>,
): Children {
	const index = (): number => props.index ?? 0
	return (
		<>
			{props.masks[index()] === undefined ? (
				props.children
			) : (
				<Group clipFunc={designMaskClip(props.masks[index()]!)}>
					<DesignCanvasMasks masks={props.masks} index={index() + 1}>
						{props.children}
					</DesignCanvasMasks>
				</Group>
			)}
		</>
	)
}
/* eslint-enable lasertag/render-tag-with-own-name */

/* eslint-disable lasertag/render-tag-with-own-name -- Scene components return Konva nodes rather than DOM custom elements. */
/**
 * One object of the canvas output. Its key is the projected object's id, which
 * is also the key of the scene state it renders.
 */
export function DesignCanvasObject(props: {
	readonly key: string
	readonly editorState: DesignEditorState
	readonly textService: DesignTextService
	readonly onObjectPointerDown: (
		event: KonvaEventObject<PointerEvent>,
		object: DesignObject,
	) => void
	readonly onObjectDoubleClick: (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
		object: DesignObject,
	) => void
	readonly onBlendPointerDown: (
		event: KonvaEventObject<PointerEvent>,
		blendId: string,
	) => void
	readonly onFillPointerDown: (
		event: KonvaEventObject<PointerEvent>,
		object: DesignObject,
	) => void
}): Children {
	const ui = props.editorState.ui.states
	const getCanvasObject = useGetter(ui.canvasObjectSelectors, props.key)
	const getTool = useGetter(ui.toolAtom)
	const getObjectSelection = useGetter(ui.objectSelectionAtom)
	const getCanvasImages = useGetter(ui.canvasImagesAtom)
	const getSelectedBlendId = useGetter(ui.selectedBlendIdAtom)
	const getSelectedGroup = useGetter(ui.selectedGroupSelector)
	const getWorldScale = useGetter(ui.worldScaleSelector)
	const getResolvedCanvasDocument = useGetter(ui.resolvedCanvasDocumentSelector)
	const getSelectionStrokeWidthForObject = useGetter(
		ui.selectionStrokeWidthForObjectSelector,
	)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(ui.canvasObjectSelectors, props.key)
	})
	const textService = props.textService
	const startObjectGesture = props.onObjectPointerDown
	const enterObjectGroup = props.onObjectDoubleClick
	const selectBlendFromCanvas = props.onBlendPointerDown
	const selectObjectNodesFromFill = props.onFillPointerDown

	// The node tree differs by geometry kind, so one function chooses it.
	const scene = (): Children => {
		const canvasObject = getCanvasObject()
		if (canvasObject === null) return null
		const {
			object,
			derived,
			linked,
			interactionObject,
			layerUiColor: objectLayerUiColor,
			masks,
			derivedBlendId,
			fill,
			stroke,
		} = canvasObject
		const tool = getTool()
		const selection = getObjectSelection()
		const canvasImages = getCanvasImages()
		const selectedBlendId = getSelectedBlendId()
		const selectedGroup = getSelectedGroup()
		const worldScale = getWorldScale()
		const resolvedCanvasDocument = getResolvedCanvasDocument()
		const selectionStrokeWidthForObject = getSelectionStrokeWidthForObject()
		const masked = (content: Children) => (
			<DesignCanvasMasks key={object.id} masks={masks}>
				{content}
			</DesignCanvasMasks>
		)
		const strokeStyle = object.appearance.stroke
		const directFillSelectable =
			tool === "direct" &&
			!derived &&
			object.geometry.kind === "path" &&
			interactionObject.geometry.kind === "path" &&
			object.appearance.fill !== undefined &&
			fill !== undefined
		if (object.geometry.kind === "image") {
			if (object.hidden) return null
			const image = canvasImages.get(object.geometry.source.id)
			const transform = imageTransform(object)
			return masked(
				<Group {...transform} listening={!object.locked}>
					{image === undefined ? (
						<Rect
							name={`design-missing-image ${object.id}`}
							width={object.geometry.intrinsicWidth}
							height={object.geometry.intrinsicHeight}
							fill="#f5f5f5"
							stroke="#c62828"
							dash={[8 / worldScale, 6 / worldScale]}
							onPointerDown={(event) =>
								startObjectGesture(event, interactionObject)
							}
						/>
					) : (
						<CanvasImage
							name={`design-image ${object.id}`}
							image={image}
							width={object.geometry.intrinsicWidth}
							height={object.geometry.intrinsicHeight}
							onPointerDown={(event) =>
								startObjectGesture(event, interactionObject)
							}
						/>
					)}
				</Group>,
			)
		}
		if (object.geometry.kind === "text") {
			if (object.hidden) return null
			const geometry = object.geometry
			const canonicalLayout = textService.layout(object)
			const canonicalObject =
				canonicalLayout !== null &&
				!canonicalLayout.diagnostics.some(
					(diagnostic) => diagnostic.severity === "error",
				)
					? {
							...object,
							transform: IDENTITY_DESIGN_TRANSFORM,
							geometry: {
								kind: "path" as const,
								fillRule: "nonzero" as const,
								contours: canonicalLayout.glyphs.flatMap(
									({ contours }) => contours,
								),
							},
						}
					: null
			const estimate = estimateDesignTextLayout(geometry)
			const inset = geometry.frame?.inset ?? {
				top: 0,
				right: 0,
				bottom: 0,
				left: 0,
			}
			const transform = designTextKonvaTransform(object.transform)
			const textY =
				geometry.mode === "point"
					? geometry.y - geometry.typography.size
					: geometry.y
			const textColor = fill === undefined ? "#111" : swatchCss(fill)
			return (
				<Group key={object.id} {...transform} listening={!object.locked}>
					{canonicalLayout === null ||
					canonicalLayout.diagnostics.some(
						(diagnostic) => diagnostic.severity === "error",
					) ? null : (
						<Rect
							name={`design-text-hit ${object.id}`}
							x={canonicalLayout.bounds.x}
							y={canonicalLayout.bounds.y}
							width={canonicalLayout.bounds.width}
							height={canonicalLayout.bounds.height}
							fill="rgba(0, 0, 0, 0)"
							onPointerDown={(event) =>
								startObjectGesture(event, interactionObject)
							}
							onDblClick={(event: KonvaEventObject<MouseEvent | TouchEvent>) =>
								enterObjectGroup(event, interactionObject)
							}
							onDblTap={(event) => enterObjectGroup(event, interactionObject)}
						/>
					)}
					{geometry.frame === undefined ? null : (
						<Rect
							x={geometry.x}
							y={textY}
							width={geometry.frame.width}
							height={geometry.frame.height}
							stroke={
								selection.includes(interactionObject.id)
									? objectLayerUiColor
									: "#999"
							}
							strokeWidth={selectionStrokeWidthForObject(interactionObject.id)}
							dash={[4 / worldScale, 3 / worldScale]}
							listening={false}
						/>
					)}
					{canonicalObject === null ? (
						<Text
							name={`design-object ${object.id}`}
							x={geometry.x + inset.left}
							y={textY + inset.top}
							text={estimate.visibleText}
							fontFamily={geometry.typography.font.family}
							fontSize={geometry.typography.size}
							lineHeight={
								geometry.typography.leading / geometry.typography.size
							}
							letterSpacing={geometry.typography.tracking / 1000}
							fill={textColor}
							align={
								geometry.typography.alignment === "start"
									? "left"
									: geometry.typography.alignment === "end"
										? "right"
										: geometry.typography.alignment
							}
							{...(geometry.frame === undefined
								? {}
								: {
										width: geometry.frame.width - inset.left - inset.right,
										height: geometry.frame.height - inset.top - inset.bottom,
										wrap: "word" as const,
										verticalAlign: geometry.frame.verticalAlignment,
									})}
							onPointerDown={(event) =>
								startObjectGesture(event, interactionObject)
							}
							onDblClick={(event: KonvaEventObject<MouseEvent | TouchEvent>) =>
								enterObjectGroup(event, interactionObject)
							}
							onDblTap={(event) => enterObjectGroup(event, interactionObject)}
						/>
					) : (
						<VectorContourPath
							name={`design-object ${object.id}`}
							object={projectDesignVectorRenderObject(
								resolvedCanvasDocument,
								canonicalObject,
							)}
							{...(fill === undefined ? {} : { fill: textColor })}
							fillEnabled={fill !== undefined}
							selected={selection.includes(interactionObject.id)}
							selectionStroke={objectLayerUiColor}
							selectionStrokeWidth={selectionStrokeWidthForObject(
								interactionObject.id,
							)}
							onPointerDown={(event) =>
								startObjectGesture(event, interactionObject)
							}
							onDoubleClick={(
								event: KonvaEventObject<MouseEvent | TouchEvent>,
							) => enterObjectGroup(event, interactionObject)}
						/>
					)}
					{!estimate.overset || geometry.frame === undefined ? null : (
						<Text
							name={`design-text-overset ${object.id}`}
							x={geometry.x + geometry.frame.width - 12 / worldScale}
							y={textY + geometry.frame.height - 12 / worldScale}
							text="+"
							fontSize={12 / worldScale}
							fill="#c62828"
							listening={false}
						/>
					)}
				</Group>
			)
		}
		return object.hidden ||
			((fill === undefined || object.appearance.fill === undefined) &&
				(stroke === undefined ||
					strokeStyle === undefined ||
					strokeStyle.width === 0))
			? null
			: masked(
					<>
						<VectorContourPath
							key={object.id}
							name={`design-object ${object.id}`}
							object={projectDesignVectorRenderObject(
								resolvedCanvasDocument,
								object,
							)}
							{...(fill === undefined ? {} : { fill: swatchCss(fill) })}
							fillEnabled={fill !== undefined}
							{...(stroke === undefined ||
							strokeStyle === undefined ||
							strokeStyle.width === 0
								? {}
								: {
										stroke: swatchCss(stroke),
										strokeWidth: strokeStyle.width,
										lineCap: strokeStyle.cap,
										lineJoin: strokeStyle.join,
										miterLimit: strokeStyle.miterLimit,
										dash: [...strokeStyle.dashArray],
										dashOffset: strokeStyle.dashOffset,
									})}
							fillRule={designObjectFillRule(object)}
							selected={
								linked
									? selection.includes(interactionObject.id)
									: derived
										? selectedBlendId === derivedBlendId
										: selectedGroup === null && selection.includes(object.id)
							}
							selectionStroke={objectLayerUiColor}
							selectionStrokeWidth={selectionStrokeWidthForObject(
								interactionObject.id,
							)}
							listening={
								!object.locked &&
								!directFillSelectable &&
								(!derived || linked || derivedBlendId !== undefined)
							}
							onPointerDown={(event) =>
								derivedBlendId === undefined
									? startObjectGesture(event, interactionObject)
									: selectBlendFromCanvas(event, derivedBlendId)
							}
							onDoubleClick={(
								event: KonvaEventObject<MouseEvent | TouchEvent>,
							) => enterObjectGroup(event, interactionObject)}
							onPointerEnter={(event) => {
								if (
									object.locked ||
									(tool !== "select" &&
										tool !== "direct" &&
										tool !== "transform" &&
										tool !== "perspective")
								)
									return
								const container = event.target.getStage()?.container()
								if (container !== undefined)
									container.style.cursor = canvasToolCursor(
										tool === "direct"
											? "select"
											: tool === "perspective"
												? "transform"
												: tool,
										{
											overObject: true,
										},
									)
							}}
							onPointerLeave={(event) => {
								const container = event.target.getStage()?.container()
								if (container !== undefined)
									container.style.cursor = canvasToolCursor(
										tool === "direct"
											? "select"
											: tool === "artboard"
												? "rect"
												: tool === "text"
													? "select"
													: tool === "area-text"
														? "rect"
														: tool === "guide"
															? "pen"
															: tool === "perspective"
																? "transform"
																: tool,
									)
							}}
						/>
						{!directFillSelectable ? null : (
							<VectorContourPath
								name={`design-direct-fill ${object.id}`}
								object={projectDesignVectorRenderObject(
									resolvedCanvasDocument,
									object,
								)}
								fill="rgba(0, 0, 0, 0)"
								fillEnabled
								fillRule={designObjectFillRule(object)}
								onPointerDown={(event) =>
									selectObjectNodesFromFill(event, interactionObject)
								}
							/>
						)}
					</>,
				)
	}
	return <>{scene()}</>
}
/* eslint-enable lasertag/render-tag-with-own-name */
