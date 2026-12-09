import {
	resolveVerticalMetricGuides,
	resolveVerticalOvershootBandSegments,
	type ContourId,
	type createFontEditorState,
	type EditorFontSource,
	type EditorGlyphSource,
	type EditorHandleKind,
	type EditorLayerNode,
	type EditorRuleSource,
	type MasterId,
	type PointId,
	type RuleId,
	type VerticalMetricLine,
} from "@create-font/states"
import type { ReadableToken } from "atom.io"

import {
	editorControlHitCandidates,
	editorControlHitRadii,
} from "./canvas-hit-testing.ts"
import { BASE_CANVAS_SCALE, type CanvasView } from "./canvas-view.ts"
import { createCurvatureComb, type CurvatureSide } from "./curvature-comb.ts"
import { previewHandleDrag } from "./curve-editing.ts"
import type {
	EditorCanvasContour,
	EditorCanvasLayer,
	PreviewRunItem,
} from "./editor-workspace.ts"
import {
	combinedEditorPathPreview,
	editorContourPaintPaths,
} from "./geometry.ts"
import {
	boundsOfControls,
	resolveSelectionControls,
	selectionKey,
	type EditorSelectionTarget,
	type SelectionTransformResult,
} from "./outline-selection.ts"
import { measureRule, type RuleMeasurement } from "./rule-geometry.ts"
import { projectSelectionTransformPreview } from "./select-editing.ts"
import {
	layoutTextRun,
	PREVIEW_TEXT_WRAP_COLUMNS,
	textSelectionRects,
} from "./text-layout.ts"
import type { TextareaSelectionRange } from "./textarea-selection.ts"
import { visualDebugControlRegions } from "./visual-debug.ts"

/** A node position previewed while one node is dragged. */
export interface DraggedPoint {
	readonly pointId: PointId
	readonly x: number
	readonly y: number
}

/** A handle vector previewed while one handle is dragged. */
export interface DraggedHandle {
	readonly pointId: PointId
	readonly handle: EditorHandleKind
	readonly storageVector: Readonly<{ x: number; y: number }>
	readonly vector: Readonly<{ x: number; y: number }>
}

/** Corner settings previewed while a corner profile handle is dragged. */
interface CornerProfilePreview {
	readonly pointIds: ReadonlySet<PointId>
	readonly draggedPointId: PointId
	readonly handlePosition: Readonly<{ x: number; y: number }>
	readonly settings: ReadonlyMap<
		PointId,
		Readonly<{ profile: "circular" | "squircle"; amount: number }>
	>
}

/** Where one visible node sits in the scene. Identity is stable per contour. */
export interface CanvasNodePlacement {
	readonly contour: EditorCanvasContour
	readonly index: number
}

export interface CanvasRuleMeasurement {
	readonly rule: EditorRuleSource
	readonly measurement: RuleMeasurement
}

/** Bits of the per-node selection state. */
export const NODE_SELECTED = 1
export const INCOMING_HANDLE_SELECTED = 2
export const OUTGOING_HANDLE_SELECTED = 4

type ComparisonContour = Readonly<{
	id: ContourId
	closed: boolean
	nodes: readonly EditorLayerNode[]
}>

const NO_CONTOURS: readonly EditorCanvasContour[] = Object.freeze([])
const NO_RULES: readonly EditorRuleSource[] = Object.freeze([])

/** Project stored contour points to the node shape the canvas draws. */
export function sourceContoursToCanvas(
	contours: EditorGlyphSource["layers"][number]["contours"] | undefined,
): readonly ComparisonContour[] {
	return (
		contours?.map((contour) => ({
			id: contour.id,
			closed: contour.closed,
			nodes: contour.points.map((point) => ({
				pointId: point.id,
				mode: point.mode,
				x: point.x,
				y: point.y,
				...(point.incoming === undefined ? {} : { incoming: point.incoming }),
				...(point.outgoing === undefined ? {} : { outgoing: point.outgoing }),
				...(point.corner === undefined ? {} : { corner: point.corner }),
			})),
		})) ?? []
	)
}

/**
 * Apply the live gesture previews to the committed contours. Contours and
 * nodes that no preview touches keep their identity.
 */
function previewContours(
	contours: readonly EditorCanvasContour[],
	draggedPoint: DraggedPoint | null,
	draggedHandle: DraggedHandle | null,
	cornerProfilePreview: CornerProfilePreview | null,
	transformPreview: SelectionTransformResult | null,
): readonly EditorCanvasContour[] {
	if (
		draggedPoint === null &&
		draggedHandle === null &&
		cornerProfilePreview === null &&
		transformPreview === null
	)
		return contours
	const transformedPoints = new Map(
		(transformPreview?.points ?? []).map((point) => [point.pointId, point]),
	)
	const transformedHandles = new Map(
		(transformPreview?.handles ?? []).map((handle) => [
			`${handle.pointId}/${handle.handle}`,
			handle,
		]),
	)
	return contours.map((contour) => {
		const projectedTransformNodes =
			transformPreview === null || contour.tangentNodes === undefined
				? null
				: new Map(
						projectSelectionTransformPreview(
							contour.tangentNodes,
							contour.closed,
							transformPreview,
						).map((node) => [node.pointId, node]),
					)
		let changed = false
		const nodes = contour.nodes.map((point): EditorLayerNode => {
			const transformed = transformedPoints.get(point.pointId)
			const dragged = point.pointId === draggedPoint?.pointId
			const incoming = transformedHandles.get(`${point.pointId}/incoming`)
			const outgoing = transformedHandles.get(`${point.pointId}/outgoing`)
			const cornerPreviewed =
				cornerProfilePreview?.pointIds.has(point.pointId) ?? false
			const handleDragged = point.pointId === draggedHandle?.pointId
			if (
				projectedTransformNodes === null &&
				transformed === undefined &&
				!dragged &&
				incoming === undefined &&
				outgoing === undefined &&
				!cornerPreviewed &&
				!handleDragged
			)
				return point
			changed = true
			const x = transformed?.x ?? (dragged ? draggedPoint!.x : point.x)
			const y = transformed?.y ?? (dragged ? draggedPoint!.y : point.y)
			const corner = cornerPreviewed
				? (cornerProfilePreview!.settings.get(point.pointId) ?? point.corner)
				: point.corner
			const { corner: _corner, ...withoutCorner } = point
			let next: EditorLayerNode = {
				...withoutCorner,
				x,
				...(corner === undefined ? {} : { corner }),
				y,
				...(incoming === undefined
					? {}
					: { incoming: { x: incoming.x - x, y: incoming.y - y } }),
				...(outgoing === undefined
					? {}
					: { outgoing: { x: outgoing.x - x, y: outgoing.y - y } }),
			}
			const projected = projectedTransformNodes?.get(point.pointId)
			if (
				next.mode === "soft" &&
				next.incoming !== undefined &&
				next.outgoing === undefined &&
				projected?.incoming !== undefined
			) {
				next = { ...next, incoming: projected.incoming }
			} else if (
				next.mode === "soft" &&
				next.outgoing !== undefined &&
				next.incoming === undefined &&
				projected?.outgoing !== undefined
			) {
				next = { ...next, outgoing: projected.outgoing }
			} else if (
				next.mode === "soft" &&
				incoming !== undefined &&
				next.incoming !== undefined
			) {
				next = previewHandleDrag(next, "incoming", next.incoming)
			} else if (
				next.mode === "soft" &&
				outgoing !== undefined &&
				next.outgoing !== undefined
			) {
				next = previewHandleDrag(next, "outgoing", next.outgoing)
			}
			return handleDragged
				? previewHandleDrag(next, draggedHandle!.handle, draggedHandle!.vector)
				: next
		})
		return changed ? { ...contour, nodes } : contour
	})
}

/**
 * Canvas scene state: the gesture previews laid over the committed outline,
 * and everything the glyph canvas derives from the previewed geometry.
 */
export function createCanvasScene(
	font: ReturnType<typeof createFontEditorState>,
	document: Pick<EditorFontSource, "metrics" | "metadata">,
	ui: Readonly<{
		activeLayer: ReadableToken<EditorCanvasLayer | null>
		activeGlyphSource: ReadableToken<EditorGlyphSource | null>
		activeMasterId: ReadableToken<MasterId>
		comparisonMasterId: ReadableToken<MasterId>
		selection: ReadableToken<readonly EditorSelectionTarget[]>
		selectedRuleIds: ReadableToken<readonly RuleId[]>
		previewRun: ReadableToken<readonly PreviewRunItem[]>
		textSelectionRange: ReadableToken<TextareaSelectionRange>
		showNodes: ReadableToken<boolean>
		showCurvature: ReadableToken<boolean>
		curvatureGain: ReadableToken<number>
		curvatureSide: ReadableToken<CurvatureSide>
		canvasView: ReadableToken<CanvasView>
	}>,
) {
	const { silo } = font

	const canvasDraggedPointAtom = silo.atom<DraggedPoint | null>({
		key: "canvasDraggedPoint",
		default: null,
	})
	const canvasDraggedHandleAtom = silo.atom<DraggedHandle | null>({
		key: "canvasDraggedHandle",
		default: null,
	})
	const canvasCornerProfilePreviewAtom = silo.atom<CornerProfilePreview | null>(
		{
			key: "canvasCornerProfilePreview",
			default: null,
		},
	)
	const canvasTransformPreviewAtom = silo.atom<SelectionTransformResult | null>(
		{
			key: "canvasTransformPreview",
			default: null,
		},
	)

	const canvasMetricsSelector = silo.selector<EditorFontSource["metrics"]>({
		key: "canvasMetrics",
		get: ({ get }) => get(font.atoms.metrics) ?? document.metrics,
	})
	const canvasUnitsPerEmSelector = silo.selector<number>({
		key: "canvasUnitsPerEm",
		get: ({ get }) =>
			(get(font.atoms.metadata) ?? document.metadata).unitsPerEm,
	})
	const canvasWorldScaleSelector = silo.selector<number>({
		key: "canvasWorldScale",
		get: ({ get }) => BASE_CANVAS_SCALE * get(ui.canvasView).zoom,
	})
	const canvasInverseScaleSelector = silo.selector<number>({
		key: "canvasInverseScale",
		get: ({ get }) => 1 / get(canvasWorldScaleSelector),
	})

	const canvasTextLayoutSelector = silo.selector<
		ReturnType<typeof layoutTextRun>
	>({
		key: "canvasTextLayout",
		get: ({ get }) =>
			layoutTextRun(
				get(ui.previewRun),
				get(canvasMetricsSelector),
				get(canvasUnitsPerEmSelector),
				{ maxColumns: PREVIEW_TEXT_WRAP_COLUMNS },
			),
	})
	const canvasTextSelectionRectsSelector = silo.selector<
		ReturnType<typeof textSelectionRects>
	>({
		key: "canvasTextSelectionRects",
		get: ({ get }) => {
			const range = get(ui.textSelectionRange)
			return textSelectionRects(
				get(canvasTextLayoutSelector),
				get(canvasMetricsSelector),
				range.selectionStart,
				range.selectionEnd,
			)
		},
	})

	const canvasMetricGuidesSelector = silo.selector<
		ReturnType<typeof resolveVerticalMetricGuides>
	>({
		key: "canvasMetricGuides",
		get: ({ get }) => resolveVerticalMetricGuides(get(canvasMetricsSelector)),
	})
	const canvasMetricLinesSelector = silo.selector<
		readonly VerticalMetricLine[]
	>({
		key: "canvasMetricLines",
		get: ({ get }) =>
			get(canvasMetricGuidesSelector).filter(
				(guide): guide is VerticalMetricLine => guide.kind === "line",
			),
	})
	const canvasOvershootBandSegmentsSelector = silo.selector<
		ReturnType<typeof resolveVerticalOvershootBandSegments>
	>({
		key: "canvasOvershootBandSegments",
		get: ({ get }) =>
			resolveVerticalOvershootBandSegments(get(canvasMetricGuidesSelector)),
	})
	const canvasGroupedMetricLinesSelector = silo.selector<
		readonly Readonly<{ y: number; lines: readonly VerticalMetricLine[] }>[]
	>({
		key: "canvasGroupedMetricLines",
		get: ({ get }) => {
			const groups = new Map<number, VerticalMetricLine[]>()
			for (const line of get(canvasMetricLinesSelector)) {
				const group = groups.get(line.y) ?? []
				group.push(line)
				groups.set(line.y, group)
			}
			return [...groups.entries()].map(([y, lines]) => ({ y, lines }))
		},
	})

	const canvasCommittedContoursSelector = silo.selector<
		readonly EditorCanvasContour[]
	>({
		key: "canvasCommittedContours",
		get: ({ get }) => get(ui.activeLayer)?.contours ?? NO_CONTOURS,
	})
	const canvasComparisonContoursSelector = silo.selector<
		readonly ComparisonContour[]
	>({
		key: "canvasComparisonContours",
		get: ({ get }) => {
			const comparisonMasterId = get(ui.comparisonMasterId)
			return sourceContoursToCanvas(
				get(ui.activeGlyphSource)?.layers.find(
					(candidate) => candidate.masterId === comparisonMasterId,
				)?.contours,
			)
		},
	})
	const canvasVisibleContoursSelector = silo.selector<
		readonly EditorCanvasContour[]
	>({
		key: "canvasVisibleContours",
		get: ({ get }) =>
			previewContours(
				get(canvasCommittedContoursSelector),
				get(canvasDraggedPointAtom),
				get(canvasDraggedHandleAtom),
				get(canvasCornerProfilePreviewAtom),
				get(canvasTransformPreviewAtom),
			),
	})
	let knownContourIds: readonly ContourId[] = Object.freeze([])
	const canvasVisibleContourIdsSelector = silo.selector<readonly ContourId[]>({
		key: "canvasVisibleContourIds",
		get: ({ get }) => {
			const ids = get(canvasVisibleContoursSelector).map(
				(contour) => contour.id,
			)
			if (
				ids.length !== knownContourIds.length ||
				ids.some((id, index) => id !== knownContourIds[index])
			)
				knownContourIds = Object.freeze(ids)
			return knownContourIds
		},
	})
	const canvasVisibleContourSelectors = silo.selectorFamily<
		EditorCanvasContour | null,
		ContourId
	>({
		key: "canvasVisibleContour",
		get:
			(contourId) =>
			({ get }) =>
				get(canvasVisibleContoursSelector).find(
					(contour) => contour.id === contourId,
				) ?? null,
	})
	const canvasVisiblePointsSelector = silo.selector<readonly EditorLayerNode[]>(
		{
			key: "canvasVisiblePoints",
			get: ({ get }) =>
				get(canvasVisibleContoursSelector).flatMap((contour) => contour.nodes),
		},
	)
	const placementsByContour = new WeakMap<
		EditorCanvasContour,
		readonly CanvasNodePlacement[]
	>()
	const canvasNodePlacementsSelector = silo.selector<
		ReadonlyMap<PointId, CanvasNodePlacement>
	>({
		key: "canvasNodePlacements",
		get: ({ get }) => {
			const placements = new Map<PointId, CanvasNodePlacement>()
			for (const contour of get(canvasVisibleContoursSelector)) {
				let known = placementsByContour.get(contour)
				if (known === undefined) {
					known = contour.nodes.map((_node, index) => ({ contour, index }))
					placementsByContour.set(contour, known)
				}
				for (const placement of known) {
					const node = contour.nodes[placement.index]
					if (node !== undefined) placements.set(node.pointId, placement)
				}
			}
			return placements
		},
	})
	const canvasNodePlacementSelectors = silo.selectorFamily<
		CanvasNodePlacement | null,
		PointId
	>({
		key: "canvasNodePlacement",
		get:
			(pointId) =>
			({ get }) =>
				get(canvasNodePlacementsSelector).get(pointId) ?? null,
	})
	const canvasSelectedNodeIdsSelector = silo.selector<ReadonlySet<PointId>>({
		key: "canvasSelectedNodeIds",
		get: ({ get }) =>
			new Set(
				get(ui.selection)
					.filter((target) => target.kind === "node")
					.map((target) => target.pointId),
			),
	})
	const canvasSelectionKeysSelector = silo.selector<ReadonlySet<string>>({
		key: "canvasSelectionKeys",
		get: ({ get }) => new Set(get(ui.selection).map(selectionKey)),
	})
	const canvasNodeSelectionSelectors = silo.selectorFamily<number, PointId>({
		key: "canvasNodeSelection",
		get:
			(pointId) =>
			({ get }) => {
				const keys = get(canvasSelectionKeysSelector)
				const has = (target: EditorSelectionTarget): boolean =>
					keys.has(selectionKey(target))
				return (
					(has({ kind: "node", pointId }) ? NODE_SELECTED : 0) |
					(has({ kind: "handle", pointId, handle: "incoming" })
						? INCOMING_HANDLE_SELECTED
						: 0) |
					(has({ kind: "handle", pointId, handle: "outgoing" })
						? OUTGOING_HANDLE_SELECTED
						: 0)
				)
			},
	})
	const canvasTangentSelectionIdentitySelector = silo.selector<string>({
		key: "canvasTangentSelectionIdentity",
		get: ({ get }) => [...get(canvasSelectionKeysSelector)].sort().join("|"),
	})
	const canvasSelectedPointsSelector = silo.selector<
		readonly EditorLayerNode[]
	>({
		key: "canvasSelectedPoints",
		get: ({ get }) => {
			const selectedNodeIds = get(canvasSelectedNodeIdsSelector)
			return get(canvasVisiblePointsSelector).filter((point) =>
				selectedNodeIds.has(point.pointId),
			)
		},
	})
	const canvasSelectedCornerControlsSelector = silo.selector<
		readonly Readonly<{
			contour: EditorCanvasContour
			point: EditorLayerNode
		}>[]
	>({
		key: "canvasSelectedCornerControls",
		get: ({ get }) => {
			const selectedNodeIds = get(canvasSelectedNodeIdsSelector)
			return get(canvasVisibleContoursSelector).flatMap((contour) =>
				!contour.closed || contour.nodes.length < 3
					? []
					: contour.nodes.flatMap((point) =>
							selectedNodeIds.has(point.pointId) && point.mode === "hard"
								? [{ contour, point }]
								: [],
						),
			)
		},
	})
	const canvasTransformBoundsSelector = silo.selector<
		ReturnType<typeof boundsOfControls>
	>({
		key: "canvasTransformBounds",
		get: ({ get }) =>
			boundsOfControls(
				resolveSelectionControls(
					get(canvasVisiblePointsSelector),
					get(ui.selection),
				),
			),
	})

	const canvasCombinedPreviewSelector = silo.selector<
		ReturnType<typeof combinedEditorPathPreview>
	>({
		key: "canvasCombinedPreview",
		get: ({ get }) =>
			combinedEditorPathPreview(get(canvasVisibleContoursSelector)),
	})
	const canvasContourPaintPathsSelector = silo.selector<
		ReturnType<typeof editorContourPaintPaths>
	>({
		key: "canvasContourPaintPaths",
		get: ({ get }) =>
			editorContourPaintPaths(get(canvasVisibleContoursSelector)),
	})
	const canvasCurvatureCombSelector = silo.selector<
		ReturnType<typeof createCurvatureComb>
	>({
		key: "canvasCurvatureComb",
		get: ({ get }) =>
			get(ui.showCurvature)
				? createCurvatureComb(get(canvasVisibleContoursSelector), {
						gain: get(ui.curvatureGain),
						normalDirection:
							get(ui.curvatureSide) === "outside" ? "right" : "curvature",
						referenceUnits: get(canvasUnitsPerEmSelector),
					})
				: [],
	})

	const canvasRulesSelector = silo.selector<readonly EditorRuleSource[]>({
		key: "canvasRules",
		get: ({ get }) => get(ui.activeGlyphSource)?.rules ?? NO_RULES,
	})
	const canvasSelectedRulesSelector = silo.selector<
		readonly EditorRuleSource[]
	>({
		key: "canvasSelectedRules",
		get: ({ get }) => {
			const selectedRuleIds = get(ui.selectedRuleIds)
			return get(canvasRulesSelector).filter((rule) =>
				selectedRuleIds.includes(rule.id),
			)
		},
	})
	const canvasRuleMeasurementsSelector = silo.selector<
		readonly CanvasRuleMeasurement[]
	>({
		key: "canvasRuleMeasurements",
		get: ({ get }) => {
			const visibleContours = get(canvasVisibleContoursSelector)
			return get(canvasRulesSelector).map((rule) => ({
				rule,
				measurement: measureRule(rule, visibleContours),
			}))
		},
	})
	const canvasRuleMeasurementSelectors = silo.selectorFamily<
		CanvasRuleMeasurement | null,
		RuleId
	>({
		key: "canvasRuleMeasurement",
		get:
			(ruleId) =>
			({ get }) =>
				get(canvasRuleMeasurementsSelector).find(
					(candidate) => candidate.rule.id === ruleId,
				) ?? null,
	})
	const canvasRuleSelectedSelectors = silo.selectorFamily<boolean, RuleId>({
		key: "canvasRuleSelected",
		get:
			(ruleId) =>
			({ get }) =>
				get(ui.selectedRuleIds).includes(ruleId),
	})

	const canvasHitControlCandidatesSelector = silo.selector<
		ReturnType<typeof editorControlHitCandidates>
	>({
		key: "canvasHitControlCandidates",
		get: ({ get }) =>
			get(ui.showNodes)
				? editorControlHitCandidates(get(canvasVisibleContoursSelector))
				: [],
	})
	const canvasHitControlRadiiSelector = silo.selector<
		ReadonlyMap<string, number>
	>({
		key: "canvasHitControlRadii",
		get: ({ get }) =>
			editorControlHitRadii(
				get(canvasHitControlCandidatesSelector),
				get(canvasWorldScaleSelector),
			),
	})
	const canvasDebugControlRegionsSelector = silo.selector<
		ReturnType<typeof visualDebugControlRegions>
	>({
		key: "canvasDebugControlRegions",
		get: ({ get }) =>
			visualDebugControlRegions(
				get(canvasHitControlCandidatesSelector),
				get(canvasHitControlRadiiSelector),
			),
	})

	return {
		/** Gesture previews laid over the committed outline. */
		draggedPoint: canvasDraggedPointAtom,
		draggedHandle: canvasDraggedHandleAtom,
		cornerProfilePreview: canvasCornerProfilePreviewAtom,
		transformPreview: canvasTransformPreviewAtom,
		metrics: canvasMetricsSelector,
		worldScale: canvasWorldScaleSelector,
		inverseScale: canvasInverseScaleSelector,
		textLayout: canvasTextLayoutSelector,
		textSelectionRects: canvasTextSelectionRectsSelector,
		metricGuides: canvasMetricGuidesSelector,
		metricLines: canvasMetricLinesSelector,
		overshootBandSegments: canvasOvershootBandSegmentsSelector,
		groupedMetricLines: canvasGroupedMetricLinesSelector,
		committedContours: canvasCommittedContoursSelector,
		comparisonContours: canvasComparisonContoursSelector,
		visibleContours: canvasVisibleContoursSelector,
		/** The visible contour ids in drawing order; identity changes with the ids. */
		visibleContourIds: canvasVisibleContourIdsSelector,
		visibleContour: canvasVisibleContourSelectors,
		visiblePoints: canvasVisiblePointsSelector,
		nodePlacement: canvasNodePlacementSelectors,
		/** Which controls of one node are selected, as `*_SELECTED` bits. */
		nodeSelection: canvasNodeSelectionSelectors,
		tangentSelectionIdentity: canvasTangentSelectionIdentitySelector,
		selectedPoints: canvasSelectedPointsSelector,
		selectedCornerControls: canvasSelectedCornerControlsSelector,
		transformBounds: canvasTransformBoundsSelector,
		combinedPreview: canvasCombinedPreviewSelector,
		contourPaintPaths: canvasContourPaintPathsSelector,
		curvatureComb: canvasCurvatureCombSelector,
		rules: canvasRulesSelector,
		selectedRules: canvasSelectedRulesSelector,
		ruleMeasurements: canvasRuleMeasurementsSelector,
		ruleMeasurement: canvasRuleMeasurementSelectors,
		ruleSelected: canvasRuleSelectedSelectors,
		hitControlCandidates: canvasHitControlCandidatesSelector,
		hitControlRadii: canvasHitControlRadiiSelector,
		debugControlRegions: canvasDebugControlRegionsSelector,
	}
}
