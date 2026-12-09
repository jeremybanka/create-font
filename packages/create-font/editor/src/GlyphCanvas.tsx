import type { Children } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import type {
	ContourId,
	EditorHandleKind,
	EditorLayerNode,
	EditorRuleSource,
	GlyphId,
	MasterId,
	PointId,
	RuleId,
} from "@create-font/states"
import { resolveVerticalMetricAlignment } from "@create-font/states"
import {
	Circle,
	Group,
	type KonvaEventObject,
	Layer,
	Line,
	Path,
	Rect,
	Stage,
	Text,
} from "@create-art/editor"
import { styleString } from "@create-art/editor"

import {
	finalizeGroupDragPreview,
	isCancelledGroupDragEnd,
	restoreCancelledGroupDragTarget,
	type CancelledGroupDrag,
} from "./canvas-group-drag.ts"
import { createAnimationFramePublisher } from "./animation-frame-publisher.ts"
import { transformHandleCursor, type TransformHandle } from "./canvas-cursor.ts"
import { offsetCornerProfileSettings } from "./corner-profile-drag.ts"
import {
	CONTROL_HIT_RADIUS_PX,
	nearestEditorControlHit,
	resolveEditorCanvasHit,
	selectionOwnsEditorSegment,
	SEGMENT_HIT_RADIUS_PX,
} from "./canvas-hit-testing.ts"
import {
	BASE_CANVAS_SCALE,
	initializeCanvasView,
	MAX_CANVAS_ZOOM,
	MIN_CANVAS_ZOOM,
} from "./canvas-view.ts"
import { canvasToolCursor, reduceCanvasWheel } from "@create-art/editor"
import {
	incidentStraightProjectionCandidates,
	orthogonalConstraint,
	projectionGuidePoints,
	resolveGesturePoint,
	snapDraggedPoint,
	snapGroupTranslation,
	type ActiveSnap,
	type DragPositionTarget,
	type SegmentProjectionCandidate,
	type SnappedPoint,
} from "./canvas-snapping.ts"
import {
	resolveHandleEdit,
	segmentPointerAction,
	shouldActivateEditorControl,
	shouldSelectContourOnSegmentDoubleClick,
	toggledNodeMode,
} from "./curve-editing.ts"
import {
	INCOMING_HANDLE_SELECTED,
	NODE_SELECTED,
	OUTGOING_HANDLE_SELECTED,
	sourceContoursToCanvas,
	type CanvasNodePlacement,
	type CanvasRuleMeasurement,
	type DraggedHandle,
	type DraggedPoint,
} from "./canvas-scene.ts"
import {
	glyphCanvasActiveSnapsAtoms,
	glyphCanvasGesturePreviewAtoms,
	glyphCanvasHandleConstraintGuideAtoms,
	glyphCanvasJoinTargetAtoms,
	glyphCanvasMomentaryPreviewAtoms,
	glyphCanvasPenContourAtoms,
	glyphCanvasPenDirectionAtoms,
	glyphCanvasPenGestureAtoms,
	glyphCanvasPenPointerAtoms,
	glyphCanvasPendingRulePointAtoms,
	glyphCanvasRuleHoverPointAtoms,
	glyphCanvasShapeGestureSnapsAtoms,
	glyphCanvasShapeHoverSnapsAtoms,
	glyphCanvasShiftHeldAtoms,
	glyphCanvasStatusAtoms,
	glyphCanvasTangentGuideAtoms,
	glyphCanvasTextareaFocusedAtoms,
	glyphCanvasTransformCursorAtoms,
	type PenEndpointTarget,
	type PenPlacementGesture,
} from "./glyph-canvas-states.ts"
import type {
	EditorCanvasContour,
	EditorWorkspace,
} from "./editor-workspace.ts"
import {
	contourEndpointNormal,
	contoursToPath,
	contourStartDirection,
	editorContourToPath,
	nearestEditorSegment,
} from "./geometry.ts"
import css from "./GlyphCanvas.module.css"
import { IS_MAC_LIKE } from "./editor-tools-and-hotkeys.ts"
import { keyboardStepMultiplier } from "@create-art/editor"
import {
	canStartBoxSelectionOn,
	boundsOfControls,
	combineMarqueeSelection,
	contourSelectionTargets,
	controlsInsideBounds,
	marqueeSelectionMode,
	resolveSelectionControls,
	rotateSelectionControls,
	scaleSelectionControls,
	selectionForRigidTranslation,
	selectionKey,
	translateSelectionControls,
	type EditorSelectionTarget,
	type ResolvedSelectionControl,
	type SelectionBounds,
	type MarqueeSelectionMode,
	type SelectionTransformResult,
} from "./outline-selection.ts"
import {
	directDragOwnsPointer,
	planFixedHandleNodeMove,
	planControlledSelectionDrag,
	planSelectedHardNodeNudge,
	planSelectionNudge,
	rememberedTangentDirection,
	resolveTangentSlide,
	selectedTangentSlideConstraint,
	tangentSlideConstraint,
	type TangentSlideConstraint,
	type TangentDirectionMemory,
	type TangentSlideResolution,
} from "./select-editing.ts"
import {
	penEndpointHandleBeingReplaced,
	penDraggedHandle,
	penGestureHandles,
	penLayerCoordinates,
	penPointerAction,
	resolvePenEndpoint,
	resolvePenEndpointSide,
	type PenEndpointResolution,
	type PenGestureResolution,
	type PenHandleKind,
	type PenPoint,
} from "./pen-gesture.ts"
import {
	shapeGeometry,
	shapeLayerCoordinates,
	type ShapeToolKind,
} from "./shape-gesture.ts"
import {
	reduceVectorGesture,
	type VectorGestureModifiers,
	type VectorGesturePreview,
	type VectorGestureState,
	type VectorSnapGuide,
	type VectorTransformHandle,
} from "@create-art/editor"
import {
	VectorContourPath,
	VectorControlHandles,
	VectorCornerHandle,
	VectorPenPreview,
	VectorSelectionBounds,
	VectorShapePreview,
	VectorSnapGuides,
} from "@create-art/editor"
import {
	createFontVectorAdapter,
	createFontVectorDocumentAdapter,
	fontOutlineClipboardFromVector,
	projectFontContoursVectorObject,
} from "./font-vector-adapter.ts"
import {
	readVectorClipboard,
	writeVectorClipboard,
	type VectorEditIntent,
} from "@create-art/editor"
import {
	finalizePointDragPreview,
	hasSelectedCoincidentEndpointPeer,
	resolveMovedEndpointJoin,
	resolveOpenEndpointTarget,
	type EndpointJoinCandidate,
	type OpenEndpointTarget,
} from "./topology-tools.ts"
import {
	isEditablePreviewTarget,
	isMomentaryPreviewKey,
	shouldStartMomentaryPreview,
} from "./momentary-preview.ts"
import { useCanvasTheme } from "./use-canvas-theme.ts"
import { useElementSize } from "./use-element-size.ts"
import {
	activeTextareaSelectionIndex,
	moveTextareaSelectionVertically,
	normalizedTextareaSelection,
	observeTextareaSelection,
} from "./textarea-selection.ts"
import { layoutTextRun, nearestCaretIndex } from "./text-layout.ts"
import {
	OUTLINE_CLIPBOARD_MIME,
	outlinePasteSelectionTargets,
	parseOutlineClipboard,
	prepareOutlinePaste,
	prepareOutlineClipboardCopy,
	writeOutlineClipboard,
} from "./outline-clipboard.ts"
import {
	createRuleClipboardPayload,
	parseRuleClipboard,
	pastedRules,
	RULE_CLIPBOARD_MIME,
} from "./rule-clipboard.ts"
import {
	constrainRulePointToAngle,
	measureRule,
	RULE_ANGLE_SNAP_DEGREES,
	ruleViewportEndpoints,
} from "./rule-geometry.ts"
import {
	compatibilityNodeTraceStyle,
	compatibilityPathColor,
} from "./visual-debug.ts"
import type { EditorVersionControl } from "./version-control.ts"

export interface GlyphCanvasProps {
	readonly workspace: EditorWorkspace
	readonly disabled?: boolean
	readonly diffView?: boolean
	readonly versionControl?: EditorVersionControl
}

interface PointDrag {
	readonly pointerId: number | null
	readonly captureTarget: HTMLCanvasElement | null
	readonly captureCancelListener: ((event: PointerEvent) => void) | null
	readonly glyphId: GlyphId
	readonly masterId: MasterId
	readonly pointId: PointId
	readonly contourId: ContourId
	readonly joinEligible: boolean
	readonly fixedHandleNode: EditorLayerNode | null
	readonly origin: Readonly<{ x: number; y: number }>
	readonly startPointer: Readonly<{ x: number; y: number }>
	readonly projectionCandidates: readonly SegmentProjectionCandidate[]
	readonly target: DragPositionTarget & {
		getLayer(): Readonly<{ batchDraw(): unknown }> | null
	}
	readonly tangentEligible: boolean
	readonly tangentConstraint: TangentSlideConstraint | null
	lastRawPoint: Readonly<{ x: number; y: number }> | null
	joinTarget: OpenEndpointTarget | null
}

interface CornerProfileDrag {
	readonly pointIds: ReadonlySet<PointId>
	readonly draggedPointId: PointId
	readonly originalSettings: ReadonlyMap<
		PointId,
		Readonly<{ profile: "circular" | "squircle"; amount: number }>
	>
	readonly startDistance: number
}

interface HandleDrag {
	readonly pointerId: number | null
	readonly captureTarget: HTMLCanvasElement | null
	readonly captureCancelListener: ((event: PointerEvent) => void) | null
	readonly pointId: PointId
	readonly handle: EditorHandleKind
	readonly node: EditorLayerNode
	readonly startPointer: Readonly<{ x: number; y: number }>
	readonly startEndpoint: Readonly<{ x: number; y: number }>
	readonly target: DragPositionTarget
	lastRawEndpoint: Readonly<{ x: number; y: number }> | null
}

type PointDragResolution =
	| Readonly<{ kind: "point"; point: DraggedPoint }>
	| Readonly<{
			kind: "fixed-handles"
			resolution: SelectionTransformResult
	  }>
	| Readonly<{ kind: "tangent"; resolution: TangentSlideResolution }>
	| Readonly<{ kind: "blocked" }>

interface PenHoverPreview {
	readonly pointer: PenPoint
	shiftKey: boolean
	altKey: boolean
}

interface ShapeDragSession {
	readonly pointerId: number
	readonly kind: ShapeToolKind
	readonly anchor: PenPoint
	readonly downScreen: PenPoint
	readonly captureTarget: HTMLCanvasElement | null
	readonly captureCancelListener: ((event: PointerEvent) => void) | null
	rawCandidate: PenPoint
	snappedCandidate: PenPoint
	snaps: readonly ActiveSnap[]
	currentScreen: PenPoint
	shiftKey: boolean
	altKey: boolean
}

type PenPreviewFrame =
	| Readonly<{ kind: "hover"; preview: PenHoverPreview }>
	| Readonly<{ kind: "gesture"; gesture: PenPlacementGesture }>

interface SelectionBox {
	readonly startX: number
	readonly startY: number
	readonly endX: number
	readonly endY: number
	readonly mode: MarqueeSelectionMode
}

interface TransformDrag {
	readonly handle: TransformHandle
	readonly controls: readonly ResolvedSelectionControl[]
	readonly bounds: SelectionBounds
	readonly startX: number
	readonly startY: number
	targetX: number
	targetY: number
	shiftKey: boolean
	altKey: boolean
}

interface GroupDrag {
	readonly pointerId: number | null
	readonly captureTarget: HTMLCanvasElement | null
	readonly captureCancelListener: ((event: PointerEvent) => void) | null
	readonly glyphId: GlyphId
	readonly masterId: MasterId
	readonly targetX: number
	readonly targetY: number
	readonly startPointer: Readonly<{ x: number; y: number }> | null
	readonly node: LiveGroupDragTarget["node"]
	readonly controls: readonly ResolvedSelectionControl[]
	readonly selection: readonly EditorSelectionTarget[]
	readonly bounds: SelectionBounds
	readonly selectedPointIds: ReadonlySet<PointId>
	readonly controllerPointId: PointId | null
	readonly tangentDirections: ReadonlyMap<
		PointId,
		Readonly<{ x: number; y: number }>
	>
	readonly restoreTargetAfterCommit: boolean
	lastRawDelta: Readonly<{ x: number; y: number }> | null
	joinCandidate: EndpointJoinCandidate | null
}

interface LiveGroupDragTarget {
	readonly selection: EditorSelectionTarget
	readonly node: {
		position(position: Readonly<{ x: number; y: number }>): unknown
		getLayer(): { batchDraw(): unknown } | null
	}
}

const ARROW_DELTAS: Readonly<Record<string, readonly [number, number]>> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, 1],
	ArrowDown: [0, -1],
}
const TRANSFORM_ROTATION_SNAP_DEGREES = 15
/** Stands in for the endpoint normal of nodes that are not drawn as endpoints. */
const ENDPOINT_NORMAL = Object.freeze({ x: 0, y: 1 })

/** A mutable cell owned by one component instance. */
function mutable<T>(initial: T): { current: T } {
	return { current: initial }
}

/**
 * Setup for one glyph canvas: its state bindings, derived accessors, and the
 * gesture handlers. Runs once; the canvas and its scene components share the
 * result.
 */
function useGlyphCanvasModel(props: GlyphCanvasProps) {
	const workspace = props.workspace
	const scene = workspace.canvas
	const id = useId()
	const dispose = useDisposal()
	const getDisabled = (): boolean => props.disabled ?? false
	const getDiffView = (): boolean => props.diffView ?? false
	const getVersionControl = (): EditorVersionControl | undefined =>
		props.versionControl
	const getPalette = useCanvasTheme()
	const getText = useGetter(workspace.ui.previewText)
	const setText = useSetter(workspace.ui.previewText)
	const getCaretIndex = useGetter(workspace.ui.caretIndex)
	const setCaretIndex = useSetter(workspace.ui.caretIndex)
	const setTextSelectionCollapsed = useSetter(
		workspace.ui.textSelectionCollapsed,
	)
	const getTextSelectionRange = useGetter(workspace.ui.textSelectionRange)
	const setTextSelectionRange = useSetter(workspace.ui.textSelectionRange)
	const getEditingTextIndex = useGetter(workspace.ui.editingTextIndex)
	const getActiveTool = useGetter(workspace.ui.activeTool)
	const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
	const getActiveMasterId = useGetter(workspace.ui.activeMasterId)
	const getActiveMaster = useGetter(workspace.ui.activeMaster)
	const getGlyph = useGetter(workspace.ui.activeGlyphSource)
	const getCompatibility = useGetter(workspace.ui.activeGlyphCompatibility)
	const getMasterIds = useGetter(workspace.font.atoms.masterIds)
	const getLayer = useGetter(workspace.ui.activeLayer)
	const getSelection = useGetter(workspace.ui.selection)
	const setSelection = useSetter(workspace.ui.selection)
	const getShowNodes = useGetter(workspace.ui.showNodes)
	const setShowNodes = useSetter(workspace.ui.showNodes)
	const getShowMeasures = useGetter(workspace.ui.showMeasures)
	const getCurvatureOpacity = useGetter(workspace.ui.curvatureOpacity)
	const getSelectedRuleIds = useGetter(workspace.ui.selectedRuleIds)
	const setSelectedRuleIds = useSetter(workspace.ui.selectedRuleIds)
	const getVisualDebug = useGetter(workspace.ui.visualDebug)
	const getCompatibilityOffsetPixels = useGetter(
		workspace.ui.compatibilityGhostOffset,
	)
	const getView = useGetter(workspace.ui.canvasView)
	const setView = useSetter(workspace.ui.canvasView)
	const getCanvasViewport = useGetter(workspace.ui.canvasViewport)
	const setCanvasViewport = useSetter(workspace.ui.canvasViewport)

	// Scene state: gesture previews over the outline, and derived geometry.
	const getDraggedHandle = useGetter(scene.draggedHandle)
	const setDraggedPoint = useSetter(scene.draggedPoint)
	const setDraggedHandle = useSetter(scene.draggedHandle)
	const getCornerProfilePreview = useGetter(scene.cornerProfilePreview)
	const setCornerProfilePreview = useSetter(scene.cornerProfilePreview)
	const setTransformPreview = useSetter(scene.transformPreview)
	const getMetrics = useGetter(scene.metrics)
	const getWorldScale = useGetter(scene.worldScale)
	const getInverseScale = useGetter(scene.inverseScale)
	const getLayout = useGetter(scene.textLayout)
	const getSelectionRects = useGetter(scene.textSelectionRects)
	const getMetricGuides = useGetter(scene.metricGuides)
	const getMetricLines = useGetter(scene.metricLines)
	const getOvershootBandSegments = useGetter(scene.overshootBandSegments)
	const getGroupedMetricLines = useGetter(scene.groupedMetricLines)
	const getContours = useGetter(scene.committedContours)
	const getComparisonContours = useGetter(scene.comparisonContours)
	const getVisibleContours = useGetter(scene.visibleContours)
	const getVisibleContourIds = useGetter(scene.visibleContourIds)
	const getAllPoints = useGetter(scene.visiblePoints)
	const getSelectedPoints = useGetter(scene.selectedPoints)
	const getSelectedCornerControls = useGetter(scene.selectedCornerControls)
	const getTangentSelectionIdentity = useGetter(scene.tangentSelectionIdentity)
	const getTransformBounds = useGetter(scene.transformBounds)
	const getCombinedPreview = useGetter(scene.combinedPreview)
	const getContourPaintPaths = useGetter(scene.contourPaintPaths)
	const getCurvatureComb = useGetter(scene.curvatureComb)
	const getRules = useGetter(scene.rules)
	const getSelectedRules = useGetter(scene.selectedRules)
	const getRuleMeasurements = useGetter(scene.ruleMeasurements)
	const getHitControlCandidates = useGetter(scene.hitControlCandidates)
	const getHitControlRadii = useGetter(scene.hitControlRadii)
	const getDebugControlRegions = useGetter(scene.debugControlRegions)

	// Interaction state owned by this canvas instance.
	const getActiveSnaps = useGetter(glyphCanvasActiveSnapsAtoms, id)
	const setActiveSnaps = useSetter(glyphCanvasActiveSnapsAtoms, id)
	const getJoinTarget = useGetter(glyphCanvasJoinTargetAtoms, id)
	const setJoinTarget = useSetter(glyphCanvasJoinTargetAtoms, id)
	const getShiftHeld = useGetter(glyphCanvasShiftHeldAtoms, id)
	const setShiftHeld = useSetter(glyphCanvasShiftHeldAtoms, id)
	const getTextareaFocused = useGetter(glyphCanvasTextareaFocusedAtoms, id)
	const setTextareaFocused = useSetter(glyphCanvasTextareaFocusedAtoms, id)
	const getHandleConstraintGuide = useGetter(
		glyphCanvasHandleConstraintGuideAtoms,
		id,
	)
	const setHandleConstraintGuide = useSetter(
		glyphCanvasHandleConstraintGuideAtoms,
		id,
	)
	const getTangentGuide = useGetter(glyphCanvasTangentGuideAtoms, id)
	const setTangentGuide = useSetter(glyphCanvasTangentGuideAtoms, id)
	const getPenPointer = useGetter(glyphCanvasPenPointerAtoms, id)
	const setPenPointer = useSetter(glyphCanvasPenPointerAtoms, id)
	const getPenGesture = useGetter(glyphCanvasPenGestureAtoms, id)
	const setPenGesture = useSetter(glyphCanvasPenGestureAtoms, id)
	const getPenContour = useGetter(glyphCanvasPenContourAtoms, id)
	const setPenContour = useSetter(glyphCanvasPenContourAtoms, id)
	const getPenDirection = useGetter(glyphCanvasPenDirectionAtoms, id)
	const setPenDirection = useSetter(glyphCanvasPenDirectionAtoms, id)
	const getShapeGestureSnaps = useGetter(glyphCanvasShapeGestureSnapsAtoms, id)
	const setShapeGestureSnaps = useSetter(glyphCanvasShapeGestureSnapsAtoms, id)
	const getShapeHoverSnaps = useGetter(glyphCanvasShapeHoverSnapsAtoms, id)
	const setShapeHoverSnaps = useSetter(glyphCanvasShapeHoverSnapsAtoms, id)
	const getTransformCursor = useGetter(glyphCanvasTransformCursorAtoms, id)
	const setTransformCursor = useSetter(glyphCanvasTransformCursorAtoms, id)
	const getMomentaryPreview = useGetter(glyphCanvasMomentaryPreviewAtoms, id)
	const setMomentaryPreview = useSetter(glyphCanvasMomentaryPreviewAtoms, id)
	const getSharedGesturePreview = useGetter(glyphCanvasGesturePreviewAtoms, id)
	const setSharedGesturePreview = useSetter(glyphCanvasGesturePreviewAtoms, id)
	const getClipboardStatus = useGetter(glyphCanvasStatusAtoms, id)
	const setClipboardStatus = useSetter(glyphCanvasStatusAtoms, id)
	const getPendingRulePoint = useGetter(glyphCanvasPendingRulePointAtoms, id)
	const setPendingRulePoint = useSetter(glyphCanvasPendingRulePointAtoms, id)
	const getRuleHoverPoint = useGetter(glyphCanvasRuleHoverPointAtoms, id)
	const setRuleHoverPoint = useSetter(glyphCanvasRuleHoverPointAtoms, id)

	/**
	 * The open contour the pen is extending. A contour that closes or leaves
	 * the layer stops being extended, and resumes if an undo brings it back.
	 */
	const getPenContourId = (): ContourId | null => {
		const penContour = getPenContour()
		return penContour !== null &&
			getActiveTool() === "pen" &&
			getEditingTextIndex() !== null &&
			getContours().some(
				(contour) => contour.id === penContour && !contour.closed,
			)
			? penContour
			: null
	}

	// Gesture bookkeeping: read by handlers, never rendered.
	const selectionBoxRef = mutable<SelectionBox | null>(null)
	const altHeldRef = mutable(false)
	const transformDragRef = mutable<TransformDrag | null>(null)
	const sharedGestureRef = mutable<VectorGestureState | null>(null)
	const sharedGesturePolicy = {
		yAxis: "up" as const,
		rotationSnapDegrees: TRANSFORM_ROTATION_SNAP_DEGREES,
	}
	const groupDragRef = mutable<GroupDrag | null>(null)
	const penEntitySequence = mutable(0)
	const shapeEntitySequence = mutable(0)
	const clipboardEntitySequence = mutable(0)
	const penGestureRef = mutable<PenPlacementGesture | null>(null)
	const penHoverRef = mutable<PenHoverPreview | null>(null)
	const penPreviewPublisher = createAnimationFramePublisher<PenPreviewFrame>(
		(frame) => {
			if (frame.kind === "gesture") {
				if (penGestureRef.current?.pointerId !== frame.gesture.pointerId) return
				setPenGesture(frame.gesture)
				return
			}
			if (penGestureRef.current !== null || penHoverRef.current === null) return
			setShiftHeld(frame.preview.shiftKey)
			setPenPointer(frame.preview.pointer)
		},
	)
	const shapeGestureRef = mutable<ShapeDragSession | null>(null)
	const shapePreviewPublisher = createAnimationFramePublisher<ShapeDragSession>(
		(gesture) => {
			if (shapeGestureRef.current?.pointerId !== gesture.pointerId) return
			setShapeGestureSnaps(gesture.snaps)
		},
	)
	const shapeHoverPublisher = createAnimationFramePublisher<
		readonly ActiveSnap[]
	>((snaps) => {
		if (shapeGestureRef.current !== null) return
		setShapeHoverSnaps(snaps)
	})
	const clearShapeHoverGuides = (): void => {
		shapeHoverPublisher.cancel()
		setShapeHoverSnaps([])
	}
	const schedulePenGesturePreview = (gesture: PenPlacementGesture): void => {
		penPreviewPublisher.schedule({ kind: "gesture", gesture: { ...gesture } })
	}
	const clearPenHoverPreview = (): void => {
		penPreviewPublisher.cancel()
		penHoverRef.current = null
		setPenPointer(null)
	}
	const pointDragRef = mutable<PointDrag | null>(null)
	const handleDragRef = mutable<HandleDrag | null>(null)
	const cornerProfileDragRef = mutable<CornerProfileDrag | null>(null)
	const directDragPointerRef = mutable<number | null>(null)
	const directDragStartPointerRef = mutable<Readonly<{
		x: number
		y: number
	}> | null>(null)
	const directDragCaptureTargetRef = mutable<HTMLCanvasElement | null>(null)
	const tangentDirectionRef = mutable<TangentDirectionMemory | null>(null)
	const cancelledGroupDrag = mutable<CancelledGroupDrag<
		LiveGroupDragTarget["node"]
	> | null>(null)
	const rootRef = mutable<HTMLElement | null>(null)
	const textareaRef = mutable<HTMLTextAreaElement | null>(null)
	const preferredCaretXRef = mutable<number | null>(null)
	const { ref: surfaceRef, getSize } = useElementSize<HTMLElement>()
	const getEditingPosition = () => {
		const layout = getLayout()
		const editingTextIndex = getEditingTextIndex()
		return layout.glyphs.find(
			(position) => position.item.textStart === editingTextIndex,
		)
	}
	const diffSourceContours = (
		source:
			| NonNullable<EditorVersionControl["comparison"]>["base"]["source"]
			| undefined,
	) => {
		const diffView = getDiffView()
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (!diffView || activeGlyphId === null || source === undefined) return []
		const sourceMasterId = source.masters.some(
			(candidate) => candidate.id === activeMasterId,
		)
			? activeMasterId
			: source.defaultMasterId
		return sourceContoursToCanvas(
			source.glyphs
				.find((candidate) => candidate.id === activeGlyphId)
				?.layers.find((candidate) => candidate.masterId === sourceMasterId)
				?.contours,
		)
	}
	const getDiffBaselineContours = () => {
		const versionControl = getVersionControl()
		return diffSourceContours(versionControl?.comparison?.base.source)
	}
	const getDiffTargetContours = () => {
		const versionControl = getVersionControl()
		return diffSourceContours(versionControl?.comparison?.target.source)
	}
	const getSelectedPoint = () => {
		const selectedPoints = getSelectedPoints()
		return selectedPoints.at(-1)
	}
	const getLiveFontVectorObject = () => {
		const activeGlyphId = getActiveGlyphId()
		const visibleContours = getVisibleContours()
		return activeGlyphId === null
			? null
			: projectFontContoursVectorObject(activeGlyphId, visibleContours)
	}
	const getClosedFontVectorObject = () => {
		const liveFontVectorObject = getLiveFontVectorObject()
		return liveFontVectorObject === null
			? null
			: {
					...liveFontVectorObject,
					contours: liveFontVectorObject.contours.filter(
						(contour) => contour.closed,
					),
				}
	}
	const getOpenFontVectorObject = () => {
		const liveFontVectorObject = getLiveFontVectorObject()
		return liveFontVectorObject === null
			? null
			: {
					...liveFontVectorObject,
					contours: liveFontVectorObject.contours.filter(
						(contour) => !contour.closed,
					),
				}
	}
	const getAdvanceWidth = () => {
		const layer = getLayer()
		return layer?.advanceWidth ?? 1_000
	}
	const getActiveSnapGuideExtent = () => {
		const advanceWidth = getAdvanceWidth()
		const metrics = getMetrics()
		return (
			Math.max(
				advanceWidth + 400,
				metrics.ascender - metrics.descender + metrics.lineGap + 400,
			) * 2
		)
	}
	const resolveRulePoint = (
		origin: Readonly<{ x: number; y: number }> | null,
		candidate: Readonly<{ x: number; y: number }>,
		constrained: boolean,
	): SnappedPoint => {
		const allPoints = getAllPoints()
		const worldScale = getWorldScale()

		if (constrained)
			return {
				...constrainRulePointToAngle(origin ?? candidate, candidate, true),
				snaps: Object.freeze([]),
			}
		return snapDraggedPoint({
			pointId: "point:rule-preview" as PointId,
			x: candidate.x,
			y: candidate.y,
			nodes: allPoints,
			metrics: [],
			worldScale,
		})
	}
	const getInitialRuleResolution = () => {
		const pendingRulePoint = getPendingRulePoint()
		const ruleHoverPoint = getRuleHoverPoint()

		if (pendingRulePoint !== null || ruleHoverPoint === null) return null
		return resolveRulePoint(null, ruleHoverPoint, false)
	}
	const getPendingRuleResolution = () => {
		const pendingRulePoint = getPendingRulePoint()
		const ruleHoverPoint = getRuleHoverPoint()
		const shiftHeld = getShiftHeld()

		if (pendingRulePoint === null || ruleHoverPoint === null) return null
		return resolveRulePoint(pendingRulePoint, ruleHoverPoint, shiftHeld)
	}
	const getPendingRulePreview = () => {
		const pendingRulePoint = getPendingRulePoint()
		const pendingRuleResolution = getPendingRuleResolution()
		const visibleContours = getVisibleContours()

		if (pendingRulePoint === null || pendingRuleResolution === null) return null
		const b = pendingRuleResolution
		if (Math.hypot(b.x - pendingRulePoint.x, b.y - pendingRulePoint.y) <= 1e-6)
			return null
		const rule: EditorRuleSource = {
			id: "rule:pending-preview" as RuleId,
			a: pendingRulePoint,
			b,
		}
		return {
			rule,
			measurement: measureRule(rule, visibleContours),
		}
	}
	const getRuleExtent = () => {
		const width = getSize().width
		const height = getSize().height
		const worldScale = getWorldScale()
		const advanceWidth = getAdvanceWidth()
		const metrics = getMetrics()
		return (
			Math.hypot(width, height) / Math.max(worldScale, 1e-6) +
			Math.max(advanceWidth, metrics.ascender - metrics.descender) * 2
		)
	}
	const getActiveRotation = () => {
		const sharedGesturePreview = getSharedGesturePreview()
		return sharedGesturePreview?.kind === "transform" &&
			sharedGesturePreview.handle === "rotation"
			? sharedGesturePreview
			: null
	}
	const getRotationAngleDegrees = () => {
		const activeRotation = getActiveRotation()
		return activeRotation === null
			? null
			: Math.round(activeRotation.rotationDegrees)
	}
	const getRotationHandlePosition = () => {
		const transformBounds = getTransformBounds()
		const transformDrag = transformDragRef.current
		const inverseScale = getInverseScale()
		return transformBounds === null
			? null
			: transformDrag?.handle === "rotation"
				? { x: transformDrag.targetX, y: transformDrag.targetY }
				: {
						x: (transformBounds.minX + transformBounds.maxX) / 2,
						y: transformBounds.maxY + 28 * inverseScale,
					}
	}
	const getHasRotationAffordance = () => {
		const transformBounds = getTransformBounds()
		return (
			transformBounds !== null &&
			(transformBounds.maxX > transformBounds.minX ||
				transformBounds.maxY > transformBounds.minY)
		)
	}
	const getCompatibilityGhostOffset = () => {
		const compatibilityOffsetPixels = getCompatibilityOffsetPixels()
		const inverseScale = getInverseScale()
		return {
			x: compatibilityOffsetPixels.x * inverseScale,
			y: compatibilityOffsetPixels.y * inverseScale,
		}
	}
	const getDiffGhostOffset = () => {
		const inverseScale = getInverseScale()
		return {
			x: 44 * inverseScale,
			y: 28 * inverseScale,
		}
	}
	const getCompatibilityTraceStyle = () => {
		const inverseScale = getInverseScale()
		return compatibilityNodeTraceStyle(inverseScale)
	}
	const getActiveCompatibilityPoints = () => {
		const visibleContours = getVisibleContours()
		return new Map(
			visibleContours.flatMap((contour) =>
				contour.nodes.map((point) => [point.pointId, point] as const),
			),
		)
	}
	const getComparisonCompatibilityPoints = () => {
		const comparisonContours = getComparisonContours()
		return new Map(
			comparisonContours.flatMap((contour) =>
				contour.nodes.map((point) => [point.pointId, point] as const),
			),
		)
	}
	const getIncompatibleActivePaths = () => {
		const compatibility = getCompatibility()
		return new Set(
			compatibility?.diagnostics.map(
				(diagnostic) => diagnostic.comparison.pathIndex,
			) ?? [],
		)
	}
	const getIncompatibleComparisonPaths = () => {
		const compatibility = getCompatibility()
		return new Set(
			compatibility?.diagnostics.map(
				(diagnostic) => diagnostic.reference.pathIndex,
			) ?? [],
		)
	}
	const getCaret = () => {
		const layout = getLayout()
		const caretIndex = getCaretIndex()
		return (
			layout.carets.find((candidate) => candidate.textIndex === caretIndex) ??
			layout.carets.at(-1)
		)
	}
	const isSelected = (target: EditorSelectionTarget): boolean => {
		const selection = getSelection()

		const key = selectionKey(target)
		return selection.some((candidate) => selectionKey(candidate) === key)
	}
	const selectTarget = (
		target: EditorSelectionTarget,
		event?: MouseEvent | TouchEvent,
	): void => {
		const additive =
			event instanceof MouseEvent &&
			(event.metaKey || event.ctrlKey || event.shiftKey)
		if (!additive) {
			setSelection(Object.freeze([target]))
			return
		}
		const key = selectionKey(target)
		setSelection((current) =>
			Object.freeze(
				current.some((candidate) => selectionKey(candidate) === key)
					? current.filter((candidate) => selectionKey(candidate) !== key)
					: [...current, target],
			),
		)
	}
	const pointerInEditingGlyph = (
		event: KonvaEventObject<MouseEvent | PointerEvent | DragEvent | TouchEvent>,
	): Readonly<{ x: number; y: number }> | null => {
		const editingPosition = getEditingPosition()
		const view = getView()
		const worldScale = getWorldScale()

		if (editingPosition === undefined) return null
		const stagePointer = event.target.getStage()?.getPointerPosition()
		const pointer =
			stagePointer ??
			("offsetX" in event.evt
				? { x: event.evt.offsetX, y: event.evt.offsetY }
				: null)
		if (pointer === null) return null
		return {
			x: (pointer.x - view.x) / worldScale - editingPosition.x,
			y: editingPosition.baseline - (pointer.y - view.y) / worldScale,
		}
	}
	const pointerOnCanvas = (
		event: KonvaEventObject<MouseEvent | PointerEvent | DragEvent>,
	): PenPoint =>
		event.target.getStage()?.getPointerPosition() ?? {
			x: event.evt.offsetX,
			y: event.evt.offsetY,
		}
	const sharedModifiers = (
		event: Pick<MouseEvent, "shiftKey" | "altKey" | "metaKey" | "ctrlKey">,
	): VectorGestureModifiers => ({
		shiftKey: event.shiftKey,
		altKey: event.altKey,
		additive: event.shiftKey || event.metaKey || event.ctrlKey,
	})
	const sharedPointer = (
		event: KonvaEventObject<PointerEvent>,
		world: PenPoint,
		rawWorld: PenPoint = world,
		snaps: readonly VectorSnapGuide[] = [],
	) => ({
		world,
		rawWorld,
		screen: pointerOnCanvas(event),
		modifiers: sharedModifiers(event.evt),
		snaps,
	})
	const sharedMousePointer = (
		event: KonvaEventObject<MouseEvent>,
		world: PenPoint,
	) => ({
		world,
		rawWorld: world,
		screen: event.target.getStage()?.getPointerPosition() ?? {
			x: event.evt.offsetX,
			y: event.evt.offsetY,
		},
		modifiers: sharedModifiers(event.evt),
		snaps: [],
	})
	const getCurrentPenContour = () => {
		const penGesture = getPenGesture()
		const penContourId = getPenContourId()
		const visibleContours = getVisibleContours()
		return (penGesture?.endpoint?.contourId ?? penContourId) === null
			? undefined
			: visibleContours.find(
					(contour) =>
						contour.id === (penGesture?.endpoint?.contourId ?? penContourId),
				)
	}
	const getPenAnchor = () => {
		const penDirection = getPenDirection()
		const currentPenContour = getCurrentPenContour()
		return (
			(penDirection === "prepend"
				? currentPenContour?.nodes[0]
				: currentPenContour?.nodes.at(-1)) ?? null
		)
	}
	const resolveCanvasGesturePoint = (
		pointId: PointId,
		anchor: Readonly<{ x: number; y: number }> | null,
		candidate: Readonly<{ x: number; y: number }>,
		shiftKey: boolean,
		projectionCandidates: readonly SegmentProjectionCandidate[] = [],
	): SnappedPoint =>
		resolveGesturePoint({
			pointId,
			anchor,
			candidate: {
				x: Math.round(candidate.x),
				y: Math.round(candidate.y),
			},
			shiftKey,
			nodes: getAllPoints(),
			metrics: getMetricLines(),
			worldScale: getWorldScale(),
			projectionCandidates,
		})
	const getSharedPenPreview = () => {
		const sharedGesturePreview = getSharedGesturePreview()
		return sharedGesturePreview?.kind === "pen" ? sharedGesturePreview : null
	}
	const getPenGestureResolution = (): PenGestureResolution | null => {
		const sharedPenPreview = getSharedPenPreview()
		return sharedPenPreview === null
			? null
			: sharedPenPreview.handles === null
				? {
						kind: "click",
						mode: "hard",
						handles: null,
						distancePixels: sharedPenPreview.distancePixels,
					}
				: {
						kind: "curve",
						mode: "soft",
						handles: {
							incoming: sharedPenPreview.handles.incoming!,
							outgoing: sharedPenPreview.handles.outgoing!,
						},
						distancePixels: sharedPenPreview.distancePixels,
					}
	}
	const getPenEndpointResolution = (): PenEndpointResolution | null => {
		const penGesture = getPenGesture()
		const penGestureResolution = getPenGestureResolution()
		return penGesture?.endpoint === null ||
			penGesture?.endpoint === undefined ||
			penGestureResolution === null
			? null
			: resolvePenEndpoint({
					side: penGesture.endpoint.side,
					mode: penGesture.endpoint.mode,
					...(penGesture.endpoint.incoming === undefined
						? {}
						: { incoming: penGesture.endpoint.incoming }),
					...(penGesture.endpoint.outgoing === undefined
						? {}
						: { outgoing: penGesture.endpoint.outgoing }),
					gesture: penGestureResolution,
					altKey: penGesture.altKey,
				})
	}
	const getReplacedPenEndpointHandle = () => {
		const penGesture = getPenGesture()
		const penGestureResolution = getPenGestureResolution()
		return penEndpointHandleBeingReplaced(
			penGesture?.endpoint,
			penGestureResolution,
		)
	}
	const getPenAuthoringContext = () => {
		const penGesture = getPenGesture()
		const penDirection = getPenDirection()
		return penGesture?.endpoint !== null && penGesture?.endpoint !== undefined
			? ({ kind: "endpoint", side: penGesture.endpoint.side } as const)
			: penGesture?.closingPointId !== null &&
				  penGesture?.closingPointId !== undefined
				? ({ kind: "closure", direction: penDirection } as const)
				: ({ kind: "point", direction: penDirection } as const)
	}
	const getPenPlacementDraggedHandle = () => {
		const penAuthoringContext = getPenAuthoringContext()
		return penDraggedHandle(penAuthoringContext)
	}
	const getPenPlacement = () => {
		const activeTool = getActiveTool()
		const editingTextIndex = getEditingTextIndex()
		const penGesture = getPenGesture()
		const penPointer = getPenPointer()
		const penAnchor = getPenAnchor()
		const shiftHeld = getShiftHeld()
		return activeTool !== "pen" || editingTextIndex === null
			? null
			: penGesture !== null
				? {
						x: penGesture.point.x,
						y: penGesture.point.y,
						snaps: penGesture.snaps,
					}
				: penPointer === null
					? null
					: resolveCanvasGesturePoint(
							"point:pen-placement-preview" as PointId,
							penAnchor,
							penPointer,
							shiftHeld,
						)
	}
	const getPenHandles = () => {
		const penEndpointResolution = getPenEndpointResolution()
		const penGestureResolution = getPenGestureResolution()
		const penPlacementDraggedHandle = getPenPlacementDraggedHandle()
		return penEndpointResolution === null
			? penGestureHandles(penGestureResolution, penPlacementDraggedHandle)
			: {
					...(penEndpointResolution.incoming === undefined
						? {}
						: { incoming: penEndpointResolution.incoming }),
					...(penEndpointResolution.outgoing === undefined
						? {}
						: { outgoing: penEndpointResolution.outgoing }),
				}
	}
	const getPenCandidateNode = () => {
		const penPlacement = getPenPlacement()
		const penGesture = getPenGesture()
		const penEndpointResolution = getPenEndpointResolution()
		const penGestureResolution = getPenGestureResolution()
		const penHandles = getPenHandles()
		return penPlacement === null
			? null
			: {
					pointId:
						penGesture?.endpoint?.pointId ??
						penGesture?.closingPointId ??
						("point:pen-placement-preview" as PointId),
					x: penPlacement.x,
					y: penPlacement.y,
					mode:
						penEndpointResolution?.mode ??
						penGestureResolution?.mode ??
						("hard" as const),
					...(penHandles === null ? {} : penHandles),
				}
	}
	const getPenPendingPath = () => {
		const penCandidateNode = getPenCandidateNode()
		const penAnchor = getPenAnchor()
		const penGesture = getPenGesture()
		const currentPenContour = getCurrentPenContour()
		const penDirection = getPenDirection()
		let penPendingPath = ""
		if (penCandidateNode !== null && penAnchor !== null) {
			if (penGesture?.endpoint !== null && penGesture?.endpoint !== undefined) {
				penPendingPath = editorContourToPath(
					currentPenContour?.nodes.map((node) =>
						node.pointId === penGesture.endpoint?.pointId
							? { ...node, ...penCandidateNode }
							: node,
					) ?? [],
					false,
				)
			} else if (
				penGesture?.closingPointId !== null &&
				penGesture?.closingPointId !== undefined &&
				currentPenContour !== undefined
			) {
				penPendingPath = editorContourToPath(
					currentPenContour.nodes.map((node) =>
						node.pointId === penGesture.closingPointId
							? { ...node, ...penCandidateNode }
							: node,
					),
					true,
				)
			} else {
				penPendingPath = editorContourToPath(
					penDirection === "prepend"
						? [penCandidateNode, penAnchor]
						: [penAnchor, penCandidateNode],
					false,
				)
			}
		}
		return penPendingPath
	}
	const getActiveShapeKind = (): ShapeToolKind | null => {
		const activeTool = getActiveTool()
		return activeTool === "rect" || activeTool === "ellipse" ? activeTool : null
	}
	const getVisibleSnaps = () => {
		const activeTool = getActiveTool()
		const penPlacement = getPenPlacement()
		const pendingRuleResolution = getPendingRuleResolution()
		const initialRuleResolution = getInitialRuleResolution()
		const activeShapeKind = getActiveShapeKind()
		const shapeGestureSnaps = getShapeGestureSnaps()
		const shapeHoverSnaps = getShapeHoverSnaps()
		const activeSnaps = getActiveSnaps()
		return activeTool === "pen"
			? (penPlacement?.snaps ?? [])
			: activeTool === "rule"
				? (pendingRuleResolution?.snaps ?? initialRuleResolution?.snaps ?? [])
				: activeShapeKind !== null
					? (shapeGestureSnaps ?? shapeHoverSnaps)
					: activeSnaps
	}
	const getSharedVisibleSnapGuides = (): readonly VectorSnapGuide[] => {
		const visibleSnaps = getVisibleSnaps()
		const activeSnapGuideExtent = getActiveSnapGuideExtent()
		return visibleSnaps.map((snap) => ({
			id: `${snap.axis}:${snap.kind}:${snap.id}`,
			axis: snap.axis === "projection" ? "line" : snap.axis,
			points:
				snap.axis === "projection"
					? projectionGuidePoints(snap, activeSnapGuideExtent)
					: snap.axis === "x"
						? [
								snap.value,
								-activeSnapGuideExtent,
								snap.value,
								activeSnapGuideExtent,
							]
						: [
								-activeSnapGuideExtent,
								snap.value,
								activeSnapGuideExtent,
								snap.value,
							],
			label: snap.label,
		}))
	}
	const rememberTangentDirection = (
		constraint: TangentSlideConstraint,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (
			activeGlyphId !== null &&
			constraint.end === null &&
			constraint.direction !== null &&
			(constraint.direction.x !== 0 || constraint.direction.y !== 0)
		) {
			const handle = constraint.handles[0]?.handle
			if (handle === undefined) return
			tangentDirectionRef.current = {
				glyphId: activeGlyphId,
				masterId: activeMasterId,
				pointId: constraint.pointId,
				handle,
				anchor: constraint.start,
				direction: constraint.direction,
			}
		}
	}
	const tangentDirectionFor = (
		node: EditorLayerNode,
	): Readonly<{ pointId: PointId; x: number; y: number }> | undefined => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return undefined
		const direction = rememberedTangentDirection(
			tangentDirectionRef.current,
			{ glyphId: activeGlyphId, masterId: activeMasterId },
			node,
		)
		return direction === undefined
			? undefined
			: { pointId: node.pointId, ...direction }
	}
	const applyPointDrag = (
		drag: PointDrag,
		rawPoint: Readonly<{ x: number; y: number }>,
		shiftKey: boolean,
		altKey: boolean,
	): PointDragResolution => {
		const visibleContours = getVisibleContours()
		const worldScale = getWorldScale()

		drag.lastRawPoint = rawPoint
		if (altKey && drag.tangentEligible) {
			drag.joinTarget = null
			setJoinTarget(null)
			if (drag.tangentConstraint !== null) {
				rememberTangentDirection(drag.tangentConstraint)
				const resolution = resolveTangentSlide(drag.tangentConstraint, rawPoint)
				const point = resolution?.points[0]
				if (resolution !== null && point !== undefined) {
					drag.target.position({ x: point.x, y: point.y })
					setDraggedPoint(null)
					setTransformPreview(resolution)
					setTangentGuide(drag.tangentConstraint)
					setActiveSnaps([])
					return { kind: "tangent", resolution }
				}
			}
			drag.target.position(drag.origin)
			setDraggedPoint(null)
			setTransformPreview(null)
			setTangentGuide(null)
			setActiveSnaps([])
			return { kind: "blocked" }
		}
		const snapped = resolveCanvasGesturePoint(
			drag.pointId,
			drag.origin,
			rawPoint,
			shiftKey,
			drag.projectionCandidates,
		)
		if (altKey && drag.fixedHandleNode !== null) {
			const resolution = planFixedHandleNodeMove(drag.fixedHandleNode, snapped)
			const point = resolution?.points[0]
			if (resolution !== null && point !== undefined) {
				drag.joinTarget = null
				setJoinTarget(null)
				drag.target.position({ x: point.x, y: point.y })
				setDraggedPoint(null)
				setTransformPreview(resolution)
				setTangentGuide(null)
				setActiveSnaps(snapped.snaps)
				return { kind: "fixed-handles", resolution }
			}
		}
		const candidate = drag.joinEligible
			? resolveOpenEndpointTarget(
					visibleContours,
					drag.contourId,
					drag.pointId,
					snapped,
					worldScale,
				)
			: null
		drag.joinTarget = candidate
		setJoinTarget(candidate)
		const point = {
			pointId: drag.pointId,
			x: candidate?.x ?? snapped.x,
			y: candidate?.y ?? snapped.y,
		}
		drag.target.position({ x: point.x, y: point.y })
		setTransformPreview(null)
		setTangentGuide(null)
		setDraggedPoint(point)
		setActiveSnaps(snapped.snaps)
		return { kind: "point", point }
	}
	const applyHandleDrag = (
		drag: HandleDrag,
		rawEndpoint: Readonly<{ x: number; y: number }>,
		shiftKey: boolean,
	): DraggedHandle | null => {
		drag.lastRawEndpoint = rawEndpoint
		const rawVector = {
			x: rawEndpoint.x - drag.node.x,
			y: rawEndpoint.y - drag.node.y,
		}
		const resolution = resolveHandleEdit(
			drag.node,
			drag.handle,
			rawVector,
			shiftKey,
		)
		if (resolution === null) return null
		const vector = resolution.previewVector
		const handle = {
			pointId: drag.pointId,
			handle: drag.handle,
			storageVector: resolution.storageVector,
			vector,
		}
		drag.target.position({
			x: drag.node.x + vector.x,
			y: drag.node.y + vector.y,
		})
		setDraggedHandle(handle)
		setHandleConstraintGuide(
			resolution.constrainedToEightRays && (vector.x !== 0 || vector.y !== 0)
				? { x: drag.node.x, y: drag.node.y, vector }
				: null,
		)
		return handle
	}
	const isCommittableHandle = (
		handle: DraggedHandle | null,
	): handle is DraggedHandle =>
		handle !== null && (handle.vector.x !== 0 || handle.vector.y !== 0)
	const finishCancelledTarget = (
		target: DragPositionTarget,
		position: Readonly<{ x: number; y: number }>,
	): void => {
		target.position(position)
		const live = target as DragPositionTarget & {
			stopDrag?: () => unknown
			getLayer?: () => { batchDraw(): unknown } | null
		}
		live.stopDrag?.()
		live.getLayer?.()?.batchDraw()
	}
	const releaseDirectDragCapture = (
		drag: Pick<
			PointDrag | HandleDrag,
			"captureTarget" | "captureCancelListener"
		>,
	): void => {
		if (drag.captureTarget === null || drag.captureCancelListener === null)
			return
		drag.captureTarget.removeEventListener(
			"pointercancel",
			drag.captureCancelListener,
			true,
		)
		drag.captureTarget.removeEventListener(
			"lostpointercapture",
			drag.captureCancelListener,
			true,
		)
	}
	const cancelPointDrag = (pointerId?: number): boolean => {
		const drag = pointDragRef.current
		if (
			drag === null ||
			(pointerId !== undefined &&
				!directDragOwnsPointer(drag.pointerId, pointerId))
		) {
			return false
		}
		finalizePointDrag(drag, { restoreTarget: true })
		return true
	}
	const cancelHandleDrag = (pointerId?: number): boolean => {
		const drag = handleDragRef.current
		if (
			drag === null ||
			(pointerId !== undefined &&
				!directDragOwnsPointer(drag.pointerId, pointerId))
		) {
			return false
		}
		releaseDirectDragCapture(drag)
		handleDragRef.current = null
		directDragPointerRef.current = null
		directDragStartPointerRef.current = null
		directDragCaptureTargetRef.current = null
		setDraggedHandle(null)
		setHandleConstraintGuide(null)
		finishCancelledTarget(drag.target, drag.startEndpoint)
		return true
	}
	const cancelDirectDrag = (pointerId?: number): boolean =>
		cancelPointDrag(pointerId) || cancelHandleDrag(pointerId)
	const cancelCornerProfileDrag = (): boolean => {
		if (cornerProfileDragRef.current === null) return false
		cornerProfileDragRef.current = null
		setCornerProfilePreview(null)
		return true
	}
	const reportGeometryCommitError = (error: unknown): void => {
		setClipboardStatus(
			error instanceof Error
				? error.message
				: "The outline edit could not be committed.",
		)
	}
	const rememberDirectDragPointer = (
		event: KonvaEventObject<PointerEvent>,
	): void => {
		const activeTool = getActiveTool()

		if (
			activeTool === "select" &&
			event.evt.button === 0 &&
			event.evt.isPrimary
		) {
			directDragPointerRef.current = event.evt.pointerId
			directDragStartPointerRef.current =
				"offsetX" in event.evt && "offsetY" in event.evt
					? pointerInEditingGlyph(event)
					: null
			directDragCaptureTargetRef.current =
				event.evt.target instanceof HTMLCanvasElement ? event.evt.target : null
		}
	}
	const directDragCapture = (): Pick<
		PointDrag,
		"pointerId" | "captureTarget" | "captureCancelListener"
	> => {
		const pointerId = directDragPointerRef.current
		const captureTarget = directDragCaptureTargetRef.current
		const captureCancelListener =
			pointerId === null || captureTarget === null
				? null
				: (event: PointerEvent): void => {
						cancelDirectDrag(event.pointerId)
					}
		if (captureCancelListener !== null) {
			captureTarget?.addEventListener("pointercancel", captureCancelListener, {
				capture: true,
			})
			captureTarget?.addEventListener(
				"lostpointercapture",
				captureCancelListener,
				{ capture: true },
			)
		}
		return { pointerId, captureTarget, captureCancelListener }
	}
	const finalizePointDrag = (
		drag: PointDrag,
		options: Readonly<{ restoreTarget: boolean }>,
	): void => {
		if (pointDragRef.current !== drag) return
		releaseDirectDragCapture(drag)
		if (options.restoreTarget) finishCancelledTarget(drag.target, drag.origin)
		finalizePointDragPreview(drag, false)
		pointDragRef.current = null
		directDragPointerRef.current = null
		directDragStartPointerRef.current = null
		directDragCaptureTargetRef.current = null
		setDraggedPoint(null)
		setTransformPreview(null)
		setTangentGuide(null)
		setJoinTarget(null)
		setActiveSnaps([])
	}
	const targetsInside = (
		box: SelectionBox,
	): readonly EditorSelectionTarget[] => {
		const allPoints = getAllPoints()

		return controlsInsideBounds(allPoints, {
			minX: Math.min(box.startX, box.endX),
			maxX: Math.max(box.startX, box.endX),
			minY: Math.min(box.startY, box.endY),
			maxY: Math.max(box.startY, box.endY),
		})
	}

	const applyActiveFontVectorIntent = (intent: VectorEditIntent): boolean => {
		const activeGlyphId = getActiveGlyphId()
		const layer = getLayer()
		const activeMasterId = getActiveMasterId()
		const selection = getSelection()

		if (activeGlyphId === null || layer === null) return false
		const result = createFontVectorDocumentAdapter(workspace, {
			masterId: activeMasterId,
			glyphId: activeGlyphId,
		}).apply(layer, selection, intent)
		if (result.ok) return true
		reportGeometryCommitError(new TypeError(result.error))
		return false
	}
	const setSelectedFontCornerProfiles = (
		profile: "sharp" | "circular" | "squircle",
		amount: number,
	): boolean => {
		const activeGlyphId = getActiveGlyphId()
		const selectedCornerControls = getSelectedCornerControls()

		if (activeGlyphId === null || selectedCornerControls.length === 0)
			return false
		return applyActiveFontVectorIntent({
			kind: "set-corner-profile",
			objectId: activeGlyphId,
			corners: selectedCornerControls.map(({ contour, point }) => ({
				contourId: contour.id,
				pointId: point.pointId,
				profile,
				amount: profile === "sharp" ? 0 : Math.max(0, amount),
			})),
		})
	}
	const setSelectedFontCornerProfileSettings = (
		settings: ReadonlyMap<
			PointId,
			Readonly<{ profile: "circular" | "squircle"; amount: number }>
		>,
	): boolean => {
		const activeGlyphId = getActiveGlyphId()
		const selectedCornerControls = getSelectedCornerControls()

		if (activeGlyphId === null || selectedCornerControls.length === 0)
			return false
		return applyActiveFontVectorIntent({
			kind: "set-corner-profile",
			objectId: activeGlyphId,
			corners: selectedCornerControls.map(({ contour, point }) => {
				const setting = settings.get(point.pointId) ?? {
					profile: "circular" as const,
					amount: 0,
				}
				return {
					contourId: contour.id,
					pointId: point.pointId,
					...setting,
				}
			}),
		})
	}

	const commitTangentSlide = (resolution: TangentSlideResolution): void => {
		const activeGlyphId = getActiveGlyphId()

		if (activeGlyphId === null) return
		const point = resolution.points[0]
		if (point === undefined) return
		applyActiveFontVectorIntent({
			kind: "slide-node",
			objectId: activeGlyphId,
			pointId: point.pointId,
			x: point.x,
			y: point.y,
			handles: resolution.handles.map(({ handle, x, y }) => ({
				handle,
				x,
				y,
			})),
			...(resolution.constraint.end === null &&
			resolution.constraint.direction !== null
				? { unboundedDirection: resolution.constraint.direction }
				: {}),
		})
	}
	const commitPointOrJoin = (drag: PointDrag, point: DraggedPoint): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()
		const activeTool = getActiveTool()

		if (
			activeGlyphId !== drag.glyphId ||
			activeMasterId !== drag.masterId ||
			activeTool !== "select"
		)
			throw new TypeError("The point drag no longer belongs to this canvas.")
		if (drag.joinTarget === null) {
			applyActiveFontVectorIntent({
				kind: "transform-controls",
				points: [{ pointId: point.pointId, x: point.x, y: point.y }],
				handles: [],
			})
			return
		}
		applyActiveFontVectorIntent({
			kind: "join-contours",
			objectId: drag.glyphId,
			draggedContourId: drag.contourId,
			draggedPointId: drag.pointId,
			targetContourId: drag.joinTarget.contourId,
			targetPointId: drag.joinTarget.pointId,
		})
		setSelection(
			Object.freeze([{ kind: "node", pointId: drag.joinTarget.pointId }]),
		)
	}
	const commitFixedHandleMove = (
		drag: PointDrag,
		resolution: SelectionTransformResult,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()
		const activeTool = getActiveTool()

		if (
			activeGlyphId !== drag.glyphId ||
			activeMasterId !== drag.masterId ||
			activeTool !== "select"
		)
			throw new TypeError("The point drag no longer belongs to this canvas.")
		applyActiveFontVectorIntent({
			kind: "transform-controls",
			...resolution,
		})
	}
	const commitHandle = (handle: DraggedHandle): void => {
		const activeGlyphId = getActiveGlyphId()

		if (activeGlyphId === null) return
		applyActiveFontVectorIntent({
			kind: "move-handle",
			objectId: activeGlyphId,
			pointId: handle.pointId,
			handle: handle.handle,
			vector: handle.storageVector,
		})
	}
	const toggleNodeMode = (pointId: PointId, mode: "soft" | "hard"): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		workspace.font.actions.setNodeMode({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			pointId,
			mode: toggledNodeMode(mode),
		})
	}
	const toggleSelectedNodeModes = (): void => {
		const activeGlyphId = getActiveGlyphId()
		const selection = getSelection()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		const pointIds = selection.flatMap((target) =>
			target.kind === "node" ? [target.pointId] : [],
		)
		const result = workspace.font.actions.toggleNodeModes({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			pointIds,
		})
		if (result.toggled === 0) return
		setClipboardStatus(
			`Toggled ${result.toggled} node${result.toggled === 1 ? "" : "s"}${result.skipped === 0 ? "." : `; skipped ${result.skipped}.`}`,
		)
	}
	const focusTypingAt = (index: number): void => {
		const text = getText()

		const next = Math.max(0, Math.min(text.length, index))
		preferredCaretXRef.current = null
		setCaretIndex(next)
		requestAnimationFrame(() => {
			const textarea = textareaRef.current
			textarea?.focus()
			textarea?.setSelectionRange(next, next)
		})
	}
	const enterGlyphEdit = (textStart: number, glyphId: GlyphId): void => {
		workspace.actions.enterGlyphEdit(textStart, glyphId)
		requestAnimationFrame(() => rootRef.current?.focus())
	}
	const exitGlyphEdit = (): void => {
		const editingPosition = getEditingPosition()
		const caretIndex = getCaretIndex()

		const nextCaret = editingPosition?.item.textEnd ?? caretIndex
		workspace.actions.exitGlyphEdit()
		focusTypingAt(nextCaret)
	}
	const deleteSelected = (breakPaths: boolean): void => {
		const selectedRules = getSelectedRules()
		const activeGlyphId = getActiveGlyphId()
		const rules = getRules()
		const selection = getSelection()
		const layer = getLayer()
		const activeMasterId = getActiveMasterId()

		if (selectedRules.length > 0 && activeGlyphId !== null) {
			const selectedIds = new Set(selectedRules.map((rule) => rule.id))
			workspace.font.actions.setGlyphRules({
				glyphId: activeGlyphId,
				rules: rules.filter((rule) => !selectedIds.has(rule.id)),
			})
			setSelectedRuleIds(Object.freeze([]))
			return
		}
		if (selection.length === 0 || activeGlyphId === null) return
		if (layer === null) return
		const adapter = createFontVectorDocumentAdapter(workspace, {
			masterId: activeMasterId,
			glyphId: activeGlyphId,
		})
		applyActiveFontVectorIntent({
			kind: "delete",
			objectIds: [],
			controls: adapter.project(layer, selection).selection,
			deletePolicy: breakPaths ? "break-paths" : "preserve-paths",
		})
		setSelection(Object.freeze([]))
	}
	const nextRuleId = (): RuleId => {
		const rules = getRules()
		const activeGlyphId = getActiveGlyphId()

		const occupied = new Set(rules.map((rule) => rule.id))
		while (true) {
			const sequence = clipboardEntitySequence.current++
			const id = `rule:${activeGlyphId}:${sequence}` as RuleId
			if (!occupied.has(id)) return id
		}
	}
	const plotRulePoint = (event: KonvaEventObject<PointerEvent>): void => {
		const activeTool = getActiveTool()
		const activeGlyphId = getActiveGlyphId()
		const pendingRulePoint = getPendingRulePoint()
		const rules = getRules()

		if (activeTool !== "rule" || activeGlyphId === null) return
		const point = pointerInEditingGlyph(event)
		if (point === null) return
		event.cancelBubble = true
		if (pendingRulePoint === null) {
			const resolved = resolveRulePoint(null, point, false)
			setPendingRulePoint({ x: resolved.x, y: resolved.y })
			setRuleHoverPoint(null)
			setClipboardStatus(
				`Rule point A at ${resolved.x.toFixed(1)}, ${resolved.y.toFixed(1)}.`,
			)
			return
		}
		const resolved = resolveRulePoint(
			pendingRulePoint,
			point,
			event.evt.shiftKey,
		)
		if (
			Math.hypot(
				resolved.x - pendingRulePoint.x,
				resolved.y - pendingRulePoint.y,
			) <= 1e-6
		) {
			setClipboardStatus("Rule points A and B must be distinct.")
			return
		}
		const id = nextRuleId()
		workspace.font.actions.setGlyphRules({
			glyphId: activeGlyphId,
			rules: [
				...rules,
				{ id, a: pendingRulePoint, b: { x: resolved.x, y: resolved.y } },
			],
		})
		setPendingRulePoint(null)
		setRuleHoverPoint(null)
		setSelection(Object.freeze([]))
		setSelectedRuleIds(Object.freeze([id]))
		setClipboardStatus("Created measuring rule.")
	}
	const updateRuleHover = (
		event: KonvaEventObject<MouseEvent | PointerEvent>,
	): void => {
		const activeTool = getActiveTool()
		const activeGlyphId = getActiveGlyphId()

		if (activeTool !== "rule" || activeGlyphId === null) return
		const point = pointerInEditingGlyph(event)
		if (point === null) return
		setShiftHeld(event.evt.shiftKey)
		setRuleHoverPoint(point)
	}
	const nextPenEntityId = (kind: "contour" | "point") => {
		const contours = getContours()
		const allPoints = getAllPoints()
		const activeGlyphId = getActiveGlyphId()

		const occupied = new Set<string>([
			...contours.map((contour) => contour.id),
			...allPoints.map((point) => point.pointId),
		])
		while (true) {
			const sequence = penEntitySequence.current
			penEntitySequence.current += 1
			const id = `${kind}:${activeGlyphId}:pen:${sequence}`
			if (!occupied.has(id)) {
				return kind === "contour" ? (id as ContourId) : (id as PointId)
			}
		}
	}
	const nextShapeEntityId = (
		kind: "contour" | "point",
		shapeKind: ShapeToolKind,
	) => {
		const contours = getContours()
		const allPoints = getAllPoints()
		const activeGlyphId = getActiveGlyphId()

		const occupied = new Set<string>([
			...contours.map((contour) => contour.id),
			...allPoints.map((point) => point.pointId),
		])
		while (true) {
			const sequence = shapeEntitySequence.current
			shapeEntitySequence.current += 1
			const id = `${kind}:${activeGlyphId}:${shapeKind}:${sequence}`
			if (!occupied.has(id)) {
				return kind === "contour" ? (id as ContourId) : (id as PointId)
			}
		}
	}
	const nextClipboardEntityId = (kind: "contour" | "point") => {
		const activeMasterId = getActiveMasterId()
		const activeGlyphId = getActiveGlyphId()

		const source = workspace.font.read.editorSource()
		const occupied = new Set<string>(
			(source?.glyphs ?? []).flatMap((sourceGlyph) => [
				...(
					sourceGlyph.layers.find((layer) => layer.masterId === activeMasterId)
						?.contours ?? []
				).map((contour) => contour.id),
				...(
					sourceGlyph.layers.find((layer) => layer.masterId === activeMasterId)
						?.contours ?? []
				).flatMap((contour) => contour.points.map((point) => point.id)),
			]),
		)
		while (true) {
			const sequence = clipboardEntitySequence.current
			clipboardEntitySequence.current += 1
			const id = `${kind}:${activeGlyphId}:paste:${sequence}`
			if (!occupied.has(id)) {
				return kind === "contour" ? (id as ContourId) : (id as PointId)
			}
		}
	}
	const getAuthoringLayerTransforms = () => {
		const masterIds = getMasterIds()
		const activeMasterId = getActiveMasterId()
		const master = getActiveMaster()
		return masterIds.map((sourceMasterId) => ({
			masterId: sourceMasterId,
			xScale:
				sourceMasterId === activeMasterId
					? 1
					: master?.kind === "default"
						? 0.94
						: 1 / 0.94,
		}))
	}
	const penCoordinates = (
		point: PenPoint,
		gesture: PenGestureResolution,
		draggedHandle: PenHandleKind,
	) =>
		penLayerCoordinates(
			point,
			gesture,
			getAuthoringLayerTransforms(),
			draggedHandle,
		)
	const commitPenPoint = (
		point: PenPoint,
		gesture: PenGestureResolution,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const penDirection = getPenDirection()
		const penContourId = getPenContourId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		const draggedHandle = penDraggedHandle({
			kind: "point",
			direction: penDirection,
		})
		const pointId = nextPenEntityId("point") as PointId
		const coordinates = penCoordinates(point, gesture, draggedHandle)
		if (penContourId === null) {
			const contourId = nextPenEntityId("contour") as ContourId
			workspace.font.actions.createContour({
				masterId: activeMasterId,
				glyphId: activeGlyphId,
				contourId,
				point: { id: pointId, mode: gesture.mode },
				coordinates,
			})
			setPenContour(contourId)
		} else {
			workspace.font.actions.insertPoint({
				masterId: activeMasterId,
				glyphId: activeGlyphId,
				contourId: penContourId,
				...(penDirection === "prepend" ? { at: 0 } : {}),
				point: { id: pointId, mode: gesture.mode },
				coordinates,
			})
			setPenContour(penContourId)
		}
		setSelection(Object.freeze([{ kind: "node", pointId }]))
		setShowNodes(true)
		setPenPointer(null)
	}
	const commitPenEndpoint = (
		target: PenEndpointTarget,
		gesture: PenGestureResolution,
		altKey: boolean,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		const resolution = resolvePenEndpoint({
			side: target.side,
			mode: target.mode,
			...(target.incoming === undefined ? {} : { incoming: target.incoming }),
			...(target.outgoing === undefined ? {} : { outgoing: target.outgoing }),
			gesture,
			altKey,
		})
		const forwardHandle = penDraggedHandle({
			kind: "endpoint",
			side: target.side,
		})
		if (!(target.mode === "hard" && gesture.kind === "click")) {
			workspace.font.actions.authorPenEndpoint({
				masterId: activeMasterId,
				glyphId: activeGlyphId,
				contourId: target.contourId,
				pointId: target.pointId,
				forwardHandle,
				mode: resolution.mode,
				coordinates: penCoordinates(target, gesture, forwardHandle).map(
					(coordinate) => ({
						masterId: coordinate.masterId,
						forward:
							gesture.kind === "click" ? null : coordinate[forwardHandle]!,
					}),
				),
			})
		}
		setPenContour(target.contourId)
		setPenDirection(target.side === "first" ? "prepend" : "append")
		setSelection(Object.freeze([{ kind: "node", pointId: target.pointId }]))
		setShowNodes(true)
		setPenPointer(null)
	}
	const commitPenClosure = (gesture: PenGestureResolution): void => {
		const activeGlyphId = getActiveGlyphId()
		const penContourId = getPenContourId()
		const currentPenContour = getCurrentPenContour()
		const penDirection = getPenDirection()
		const activeMasterId = getActiveMasterId()

		if (
			activeGlyphId === null ||
			penContourId === null ||
			currentPenContour === undefined ||
			currentPenContour.nodes.length < 3
		)
			return
		const closurePoint =
			penDirection === "prepend"
				? currentPenContour.nodes.at(-1)
				: currentPenContour.nodes[0]
		if (closurePoint === undefined) return
		const draggedHandle = penDraggedHandle({
			kind: "closure",
			direction: penDirection,
		})
		setPenContour(penContourId)
		workspace.font.actions.closeContour({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			contourId: penContourId,
			...(gesture.handles === null
				? {}
				: {
						[penDirection === "prepend" ? "lastPoint" : "firstPoint"]: {
							pointId: closurePoint.pointId,
							mode: "soft" as const,
							coordinates: penCoordinates(
								closurePoint,
								gesture,
								draggedHandle,
							).map(({ masterId, incoming, outgoing }) => ({
								masterId,
								incoming: incoming!,
								outgoing: outgoing!,
							})),
						},
					}),
		})
		setPenDirection("append")
		setPenPointer(null)
		setSelection(
			Object.freeze([{ kind: "node", pointId: closurePoint.pointId }]),
		)
		setShowNodes(true)
	}
	const releasePenCapture = (gesture: PenPlacementGesture): void => {
		if (
			gesture.captureTarget !== null &&
			gesture.captureCancelListener !== null
		) {
			gesture.captureTarget.removeEventListener(
				"pointercancel",
				gesture.captureCancelListener,
			)
			gesture.captureTarget.removeEventListener(
				"lostpointercapture",
				gesture.captureCancelListener,
			)
		}
		if (gesture.captureTarget?.hasPointerCapture(gesture.pointerId)) {
			gesture.captureTarget.releasePointerCapture(gesture.pointerId)
		}
	}
	const cancelPenGesture = (): void => {
		penPreviewPublisher.cancel()
		penHoverRef.current = null
		const gesture = penGestureRef.current
		const shared = sharedGestureRef.current
		if (shared?.tool === "pen") {
			reduceVectorGesture(
				shared,
				{ type: "pointer-cancel", pointerId: shared.pointerId },
				sharedGesturePolicy,
			)
			sharedGestureRef.current = null
			setSharedGesturePreview(null)
		}
		penGestureRef.current = null
		setPenGesture(null)
		setPenPointer(null)
		if (gesture !== null) releasePenCapture(gesture)
	}
	const beginPenGesture = (
		event: KonvaEventObject<PointerEvent>,
		closingPoint?: Readonly<{ pointId: PointId; x: number; y: number }>,
		endpoint?: PenEndpointTarget,
	): void => {
		const editingTextIndex = getEditingTextIndex()
		const activeTool = getActiveTool()
		const penAnchor = getPenAnchor()
		const activeGlyphId = getActiveGlyphId()

		if (editingTextIndex === null || activeTool !== "pen") return
		if (penGestureRef.current !== null) return
		if (event.evt.button !== 0 || !event.evt.isPrimary) return
		event.cancelBubble = true
		penPreviewPublisher.cancel()
		penHoverRef.current = null
		const rawPoint = pointerInEditingGlyph(event)
		if (rawPoint === null) return
		const fixedPoint = endpoint ?? closingPoint
		const placement =
			fixedPoint === undefined
				? resolveCanvasGesturePoint(
						"point:pen-placement-preview" as PointId,
						penAnchor,
						rawPoint,
						event.evt.shiftKey,
					)
				: { x: fixedPoint.x, y: fixedPoint.y, snaps: [] }
		const nativeTarget =
			event.evt.target instanceof HTMLCanvasElement ? event.evt.target : null
		const captureCancelListener = (nativeEvent: PointerEvent): void => {
			if (nativeEvent.pointerId === event.evt.pointerId) cancelPenGesture()
		}
		const gesture: PenPlacementGesture = {
			pointerId: event.evt.pointerId,
			point: { x: placement.x, y: placement.y },
			snaps: placement.snaps,
			downScreen: pointerOnCanvas(event),
			currentScreen: pointerOnCanvas(event),
			closingPointId: closingPoint?.pointId ?? null,
			endpoint: endpoint ?? null,
			captureTarget: nativeTarget,
			captureCancelListener,
			shiftKey: event.evt.shiftKey,
			altKey: event.evt.altKey,
		}
		const shared = reduceVectorGesture(
			null,
			{
				type: "pointer-down",
				tool: "pen",
				pointerId: event.evt.pointerId,
				pointer: sharedPointer(event, gesture.point),
				targetId: activeGlyphId,
			},
			sharedGesturePolicy,
		)
		sharedGestureRef.current = shared.state
		setSharedGesturePreview(shared.preview)
		penGestureRef.current = gesture
		nativeTarget?.addEventListener("pointercancel", captureCancelListener)
		nativeTarget?.addEventListener("lostpointercapture", captureCancelListener)
		nativeTarget?.setPointerCapture(event.evt.pointerId)
		setPenGesture(gesture)
		setPenPointer(null)
	}
	const updatePenPointer = (event: KonvaEventObject<PointerEvent>): void => {
		const gesture = penGestureRef.current
		if (gesture !== null) {
			if (gesture.pointerId !== event.evt.pointerId) return
			gesture.currentScreen = pointerOnCanvas(event)
			gesture.shiftKey = event.evt.shiftKey
			gesture.altKey = event.evt.altKey
			const shared = sharedGestureRef.current
			const world = pointerInEditingGlyph(event) ?? gesture.point
			if (shared?.tool === "pen") {
				const transition = reduceVectorGesture(
					shared,
					{
						type: "pointer-move",
						pointerId: event.evt.pointerId,
						pointer: sharedPointer(event, world),
					},
					sharedGesturePolicy,
				)
				sharedGestureRef.current = transition.state
				setSharedGesturePreview(transition.preview)
			}
			schedulePenGesturePreview(gesture)
			return
		}
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) {
			clearPenHoverPreview()
			return
		}
		const preview: PenHoverPreview = {
			pointer,
			shiftKey: event.evt.shiftKey,
			altKey: event.evt.altKey,
		}
		penHoverRef.current = preview
		penPreviewPublisher.schedule({ kind: "hover", preview })
	}
	const finishPenGesture = (event: KonvaEventObject<PointerEvent>): void => {
		const gesture = penGestureRef.current
		if (gesture === null || gesture.pointerId !== event.evt.pointerId) return
		gesture.currentScreen = pointerOnCanvas(event)
		gesture.shiftKey = event.evt.shiftKey
		gesture.altKey = event.evt.altKey
		schedulePenGesturePreview(gesture)
		const pending = penPreviewPublisher.consume()
		const latestGesture =
			pending?.kind === "gesture" ? pending.gesture : { ...gesture }
		const shared = sharedGestureRef.current
		const world = pointerInEditingGlyph(event) ?? latestGesture.point
		const transition =
			shared?.tool === "pen"
				? reduceVectorGesture(
						shared,
						{
							type: "pointer-up",
							pointerId: event.evt.pointerId,
							pointer: sharedPointer(event, world),
						},
						sharedGesturePolicy,
					)
				: null
		const sharedIntent =
			transition?.intent?.kind === "pen-node" ? transition.intent : null
		sharedGestureRef.current = null
		setSharedGesturePreview(null)
		penGestureRef.current = null
		setPenGesture(null)
		if (sharedIntent === null) {
			releasePenCapture(gesture)
			return
		}
		const resolution: PenGestureResolution =
			sharedIntent.handles === null
				? {
						kind: "click",
						mode: "hard",
						handles: null,
						distancePixels: sharedIntent.distancePixels,
					}
				: {
						kind: "curve",
						mode: "soft",
						handles: {
							incoming: sharedIntent.handles.incoming!,
							outgoing: sharedIntent.handles.outgoing!,
						},
						distancePixels: sharedIntent.distancePixels,
					}
		if (latestGesture.endpoint !== null) {
			commitPenEndpoint(
				latestGesture.endpoint,
				resolution,
				latestGesture.altKey,
			)
		} else if (latestGesture.closingPointId === null) {
			commitPenPoint(sharedIntent.point, resolution)
		} else {
			commitPenClosure(resolution)
		}
		releasePenCapture(gesture)
	}
	const releaseShapeCapture = (gesture: ShapeDragSession): void => {
		if (
			gesture.captureTarget !== null &&
			gesture.captureCancelListener !== null
		) {
			gesture.captureTarget.removeEventListener(
				"pointercancel",
				gesture.captureCancelListener,
			)
			gesture.captureTarget.removeEventListener(
				"lostpointercapture",
				gesture.captureCancelListener,
			)
		}
		if (gesture.captureTarget?.hasPointerCapture(gesture.pointerId)) {
			gesture.captureTarget.releasePointerCapture(gesture.pointerId)
		}
	}
	const cancelShapeGesture = (): void => {
		shapePreviewPublisher.cancel()
		const gesture = shapeGestureRef.current
		const shared = sharedGestureRef.current
		if (shared?.tool === "rect" || shared?.tool === "ellipse") {
			reduceVectorGesture(
				shared,
				{ type: "pointer-cancel", pointerId: shared.pointerId },
				sharedGesturePolicy,
			)
			sharedGestureRef.current = null
			setSharedGesturePreview(null)
		}
		shapeGestureRef.current = null
		setShapeGestureSnaps(null)
		setShapeHoverSnaps([])
		if (gesture !== null) releaseShapeCapture(gesture)
	}
	const beginShapeGesture = (event: KonvaEventObject<PointerEvent>): void => {
		const editingTextIndex = getEditingTextIndex()
		const activeShapeKind = getActiveShapeKind()

		if (editingTextIndex === null || activeShapeKind === null) return
		if (shapeGestureRef.current !== null) return
		if (event.evt.button !== 0 || !event.evt.isPrimary) return
		const rawPoint = pointerInEditingGlyph(event)
		if (rawPoint === null) return
		event.cancelBubble = true
		event.evt.preventDefault()
		const placement = resolveCanvasGesturePoint(
			"point:shape-placement-preview" as PointId,
			null,
			rawPoint,
			false,
		)
		const anchor = { x: placement.x, y: placement.y }
		clearShapeHoverGuides()
		const nativeTarget =
			event.evt.target instanceof HTMLCanvasElement ? event.evt.target : null
		const captureCancelListener = (nativeEvent: PointerEvent): void => {
			if (nativeEvent.pointerId === event.evt.pointerId) cancelShapeGesture()
		}
		const screen = pointerOnCanvas(event)
		const gesture: ShapeDragSession = {
			pointerId: event.evt.pointerId,
			kind: activeShapeKind,
			anchor,
			downScreen: screen,
			captureTarget: nativeTarget,
			captureCancelListener,
			rawCandidate: anchor,
			snappedCandidate: anchor,
			snaps: placement.snaps,
			currentScreen: screen,
			shiftKey: event.evt.shiftKey,
			altKey: event.evt.altKey,
		}
		const shared = reduceVectorGesture(
			null,
			{
				type: "pointer-down",
				tool: activeShapeKind,
				pointerId: event.evt.pointerId,
				pointer: sharedPointer(event, anchor),
			},
			sharedGesturePolicy,
		)
		sharedGestureRef.current = shared.state
		setSharedGesturePreview(shared.preview)
		shapeGestureRef.current = gesture
		nativeTarget?.addEventListener("pointercancel", captureCancelListener)
		nativeTarget?.addEventListener("lostpointercapture", captureCancelListener)
		nativeTarget?.setPointerCapture(event.evt.pointerId)
		setShapeGestureSnaps(gesture.snaps)
	}
	const updateShapePointer = (
		event: KonvaEventObject<PointerEvent>,
	): ShapeDragSession | null => {
		const gesture = shapeGestureRef.current
		const rawPoint = pointerInEditingGlyph(event)
		if (rawPoint === null) {
			if (gesture === null) clearShapeHoverGuides()
			return null
		}
		const snapped = resolveCanvasGesturePoint(
			"point:shape-placement-preview" as PointId,
			null,
			rawPoint,
			false,
		)
		if (gesture === null) {
			shapeHoverPublisher.schedule(snapped.snaps)
			return null
		}
		if (gesture.pointerId !== event.evt.pointerId) return null
		gesture.rawCandidate = rawPoint
		gesture.snappedCandidate = { x: snapped.x, y: snapped.y }
		gesture.snaps = snapped.snaps
		gesture.currentScreen = pointerOnCanvas(event)
		gesture.shiftKey = event.evt.shiftKey
		gesture.altKey = event.evt.altKey
		const shared = sharedGestureRef.current
		if (shared?.tool === "rect" || shared?.tool === "ellipse") {
			const transition = reduceVectorGesture(
				shared,
				{
					type: "pointer-move",
					pointerId: event.evt.pointerId,
					pointer: sharedPointer(
						event,
						gesture.snappedCandidate,
						gesture.rawCandidate,
					),
				},
				sharedGesturePolicy,
			)
			sharedGestureRef.current = transition.state
			setSharedGesturePreview(transition.preview)
		}
		shapePreviewPublisher.schedule({ ...gesture })
		return gesture
	}
	const finishShapeGesture = (event: KonvaEventObject<PointerEvent>): void => {
		const activeGlyphId = getActiveGlyphId()
		const authoringLayerTransforms = getAuthoringLayerTransforms()

		const liveGesture = updateShapePointer(event)
		if (liveGesture === null) return
		const pending = shapePreviewPublisher.consume()
		const gesture = pending ?? { ...liveGesture }
		const shared = sharedGestureRef.current
		const transition =
			shared?.tool === "rect" || shared?.tool === "ellipse"
				? reduceVectorGesture(
						shared,
						{
							type: "pointer-up",
							pointerId: event.evt.pointerId,
							pointer: sharedPointer(
								event,
								gesture.snappedCandidate,
								gesture.rawCandidate,
							),
						},
						sharedGesturePolicy,
					)
				: null
		const sharedIntent =
			transition?.intent?.kind === "shape" ? transition.intent : null
		sharedGestureRef.current = null
		setSharedGesturePreview(null)
		shapeGestureRef.current = null
		setShapeGestureSnaps(null)
		shapeHoverPublisher.schedule(
			resolveCanvasGesturePoint(
				"point:shape-placement-preview" as PointId,
				null,
				gesture.rawCandidate,
				false,
			).snaps,
		)
		releaseShapeCapture(liveGesture)
		if (sharedIntent === null || activeGlyphId === null) return

		const geometry = shapeGeometry(sharedIntent.shape, sharedIntent.bounds)
		if (geometry.length === 0) return
		const contourId = nextShapeEntityId(
			"contour",
			sharedIntent.shape,
		) as ContourId
		const pointIds = geometry.map(
			() => nextShapeEntityId("point", sharedIntent.shape) as PointId,
		)
		const layers = shapeLayerCoordinates(
			geometry,
			pointIds,
			authoringLayerTransforms,
		)
		if (
			!applyActiveFontVectorIntent({
				kind: "create-contour",
				objectId: activeGlyphId,
				contour: {
					id: contourId,
					closed: true,
					nodes: geometry.map((point, index) => ({
						id: pointIds[index]!,
						mode: point.mode,
						x: point.x,
						y: point.y,
						...(point.incoming === undefined
							? {}
							: { incoming: point.incoming }),
						...(point.outgoing === undefined
							? {}
							: { outgoing: point.outgoing }),
					})),
				},
				variants: layers.map((layer) => ({
					variantId: layer.masterId,
					nodes: layer.points.map((point, index) => ({
						id: point.pointId,
						mode: geometry[index]?.mode ?? "hard",
						variantId: layer.masterId,
						x: point.x,
						y: point.y,
						...(point.incoming === undefined
							? {}
							: { incoming: point.incoming }),
						...(point.outgoing === undefined
							? {}
							: { outgoing: point.outgoing }),
					})),
				})),
			})
		)
			return
		setSelection(
			Object.freeze(
				pointIds.map((pointId) => ({ kind: "node" as const, pointId })),
			),
		)
		setShowNodes(true)
	}
	const roundedTransform = (
		result: SelectionTransformResult,
	): SelectionTransformResult => ({
		points: result.points.map((point) => ({
			...point,
			x: Math.round(point.x),
			y: Math.round(point.y),
		})),
		handles: result.handles.map((handle) => ({
			...handle,
			x: Math.round(handle.x),
			y: Math.round(handle.y),
		})),
	})
	const releaseGroupDragCapture = (drag: GroupDrag): void => {
		if (drag.captureTarget === null || drag.captureCancelListener === null)
			return
		drag.captureTarget.removeEventListener(
			"pointercancel",
			drag.captureCancelListener,
			true,
		)
		drag.captureTarget.removeEventListener(
			"lostpointercapture",
			drag.captureCancelListener,
			true,
		)
	}
	const cancelGroupDrag = (pointerId?: number): boolean => {
		const drag = groupDragRef.current
		if (
			drag === null ||
			(pointerId !== undefined &&
				!directDragOwnsPointer(drag.pointerId, pointerId))
		)
			return false
		releaseGroupDragCapture(drag)
		finalizeGroupDragPreview(drag, true)
		drag.node.getLayer()?.batchDraw()
		groupDragRef.current = null
		directDragPointerRef.current = null
		directDragStartPointerRef.current = null
		directDragCaptureTargetRef.current = null
		setTransformPreview(null)
		setDraggedPoint(null)
		setDraggedHandle(null)
		setJoinTarget(null)
		setActiveSnaps([])
		const shared = sharedGestureRef.current
		if (shared?.tool === "select") {
			reduceVectorGesture(
				shared,
				{ type: "pointer-cancel", pointerId: shared.pointerId },
				sharedGesturePolicy,
			)
			sharedGestureRef.current = null
			setSharedGesturePreview(null)
		}
		return true
	}
	const groupDragCapture = (): Pick<
		GroupDrag,
		"pointerId" | "captureTarget" | "captureCancelListener"
	> => {
		const pointerId = directDragPointerRef.current
		const captureTarget = directDragCaptureTargetRef.current
		const captureCancelListener =
			pointerId === null || captureTarget === null
				? null
				: (event: PointerEvent): void => {
						cancelGroupDrag(event.pointerId)
					}
		if (captureCancelListener !== null) {
			captureTarget?.addEventListener("pointercancel", captureCancelListener, {
				capture: true,
			})
			captureTarget?.addEventListener(
				"lostpointercapture",
				captureCancelListener,
				{ capture: true },
			)
		}
		return { pointerId, captureTarget, captureCancelListener }
	}
	const beginGroupDrag = (
		target: EditorSelectionTarget,
		targetX: number,
		targetY: number,
		node: LiveGroupDragTarget["node"],
	): boolean => {
		const activeGlyphId = getActiveGlyphId()
		const contours = getContours()
		const selection = getSelection()
		const allPoints = getAllPoints()
		const activeMasterId = getActiveMasterId()
		const shiftHeld = getShiftHeld()
		const altHeld = altHeldRef.current

		if (!isSelected(target) || activeGlyphId === null) return false
		if (
			target.kind === "node" &&
			hasSelectedCoincidentEndpointPeer(
				contours,
				target.pointId,
				new Set(
					selection
						.filter((item) => item.kind === "node")
						.map((item) => item.pointId),
				),
			)
		)
			return false
		const rigidSelection = selectionForRigidTranslation(allPoints, selection)
		const controls = resolveSelectionControls(allPoints, rigidSelection)
		const bounds = boundsOfControls(controls)
		if (controls.length < 2 || bounds === null) return false
		if (rigidSelection.length !== selection.length) {
			setSelection(rigidSelection)
		}
		const nextGroupDrag = {
			...groupDragCapture(),
			glyphId: activeGlyphId,
			masterId: activeMasterId,
			targetX,
			targetY,
			startPointer: directDragStartPointerRef.current,
			node,
			controls,
			selection: rigidSelection,
			bounds,
			selectedPointIds: new Set(rigidSelection.map((item) => item.pointId)),
			controllerPointId: target.kind === "node" ? target.pointId : null,
			tangentDirections: new Map(
				rigidSelection.flatMap((item) => {
					if (item.kind !== "node") return []
					const point = allPoints.find(
						(candidate) => candidate.pointId === item.pointId,
					)
					if (point === undefined) return []
					const direction = tangentDirectionFor(point)
					return direction === undefined
						? []
						: ([[item.pointId, { x: direction.x, y: direction.y }]] as const)
				}),
			),
			restoreTargetAfterCommit: false,
			lastRawDelta: null,
			joinCandidate: null,
		}
		groupDragRef.current = nextGroupDrag
		const shared = reduceVectorGesture(
			null,
			{
				type: "pointer-down",
				tool: "select",
				pointerId: nextGroupDrag.pointerId ?? -2,
				pointer: {
					world: { x: targetX, y: targetY },
					screen: { x: 0, y: 0 },
					modifiers: {
						shiftKey: shiftHeld,
						altKey: altHeld,
						additive: false,
					},
				},
				targetId: activeGlyphId,
			},
			sharedGesturePolicy,
		)
		sharedGestureRef.current = shared.state
		setSharedGesturePreview(shared.preview)
		return true
	}
	const beginSegmentGroupDrag = (
		contour: EditorCanvasContour,
		event: KonvaEventObject<DragEvent>,
	): boolean => {
		const activeGlyphId = getActiveGlyphId()
		const selection = getSelection()
		const allPoints = getAllPoints()
		const activeMasterId = getActiveMasterId()

		if (event.evt.altKey || activeGlyphId === null) return false
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) return false
		const nearest = nearestEditorSegment(contour.nodes, contour.closed, pointer)
		if (
			nearest === null ||
			!selectionOwnsEditorSegment(contour, nearest.segmentIndex, selection)
		)
			return false
		const rigidSelection = selectionForRigidTranslation(allPoints, selection)
		const controls = resolveSelectionControls(allPoints, rigidSelection)
		const bounds = boundsOfControls(controls)
		if (controls.length < 2 || bounds === null) return false
		if (rigidSelection.length !== selection.length) setSelection(rigidSelection)
		groupDragRef.current = {
			...groupDragCapture(),
			glyphId: activeGlyphId,
			masterId: activeMasterId,
			targetX: 0,
			targetY: 0,
			startPointer: directDragStartPointerRef.current,
			node: event.target,
			controls,
			selection: rigidSelection,
			bounds,
			selectedPointIds: new Set(rigidSelection.map((item) => item.pointId)),
			controllerPointId: null,
			tangentDirections: new Map(),
			restoreTargetAfterCommit: true,
			lastRawDelta: null,
			joinCandidate: null,
		}
		const shared = reduceVectorGesture(
			null,
			{
				type: "pointer-down",
				tool: "select",
				pointerId: directDragPointerRef.current ?? -2,
				pointer: {
					world: { x: 0, y: 0 },
					screen: { x: 0, y: 0 },
					modifiers: sharedModifiers(event.evt),
				},
				targetId: activeGlyphId,
			},
			sharedGesturePolicy,
		)
		sharedGestureRef.current = shared.state
		setSharedGesturePreview(shared.preview)
		return true
	}
	const updateSharedSelectGesture = (
		delta: Readonly<{ x: number; y: number }>,
		shiftKey: boolean,
		altKey: boolean,
	): void => {
		const worldScale = getWorldScale()

		const shared = sharedGestureRef.current
		if (shared?.tool !== "select") return
		const transition = reduceVectorGesture(
			shared,
			{
				type: "pointer-move",
				pointerId: shared.pointerId,
				pointer: {
					world: {
						x: shared.startWorld.x + delta.x,
						y: shared.startWorld.y + delta.y,
					},
					rawWorld: {
						x: shared.startWorld.x + delta.x,
						y: shared.startWorld.y + delta.y,
					},
					screen: {
						x: shared.startScreen.x + delta.x * worldScale,
						y: shared.startScreen.y - delta.y * worldScale,
					},
					modifiers: { shiftKey, altKey, additive: false },
					snaps: [],
				},
			},
			sharedGesturePolicy,
		)
		sharedGestureRef.current = transition.state
		setSharedGesturePreview(transition.preview)
	}
	const applyGroupDrag = (
		currentGroupDrag: GroupDrag,
		rawDelta: Readonly<{ x: number; y: number }>,
		shiftKey: boolean,
		altKey: boolean,
	): Readonly<{
		preview: SelectionTransformResult
		snaps: readonly ActiveSnap[]
	}> => {
		const contours = getContours()
		const allPoints = getAllPoints()
		const metricLines = getMetricLines()
		const worldScale = getWorldScale()

		if (altKey && currentGroupDrag.controllerPointId !== null) {
			const constrained = orthogonalConstraint(
				{ x: 0, y: 0 },
				rawDelta,
				shiftKey,
			)
			const gestureDelta = {
				x: constrained?.axis === "x" ? constrained.value : rawDelta.x,
				y: constrained?.axis === "y" ? constrained.value : rawDelta.y,
			}
			const controlled = planControlledSelectionDrag(
				contours,
				currentGroupDrag.selection,
				currentGroupDrag.controllerPointId,
				gestureDelta,
				currentGroupDrag.tangentDirections,
			)
			currentGroupDrag.joinCandidate = null
			setJoinTarget(null)
			const preview =
				controlled?.result ??
				translateSelectionControls(currentGroupDrag.controls, 0, 0)
			const delta = controlled?.controllerDelta ?? { x: 0, y: 0 }
			currentGroupDrag.node.position({
				x: currentGroupDrag.targetX + delta.x,
				y: currentGroupDrag.targetY + delta.y,
			})
			updateSharedSelectGesture(delta, shiftKey, altKey)
			return { preview, snaps: [] }
		}
		const deltaConstraint = orthogonalConstraint(
			{ x: 0, y: 0 },
			rawDelta,
			shiftKey,
		)
		const snapped = snapGroupTranslation({
			bounds: currentGroupDrag.bounds,
			deltaX: Math.round(rawDelta.x),
			deltaY: Math.round(rawDelta.y),
			selectedPointIds: currentGroupDrag.selectedPointIds,
			nodes: allPoints,
			metrics: metricLines,
			worldScale,
			axisConstraint:
				deltaConstraint === null
					? null
					: {
							axis: deltaConstraint.axis,
							value:
								deltaConstraint.axis === "x"
									? currentGroupDrag.targetX
									: currentGroupDrag.targetY,
						},
		})
		let deltaX = snapped.deltaX
		let deltaY = snapped.deltaY
		let preview = translateSelectionControls(
			currentGroupDrag.controls,
			deltaX,
			deltaY,
		)
		const candidate = resolveMovedEndpointJoin(
			contours,
			preview.points,
			worldScale,
		)
		if (candidate !== null) {
			deltaX += candidate.target.x - candidate.sourceX
			deltaY += candidate.target.y - candidate.sourceY
			preview = translateSelectionControls(
				currentGroupDrag.controls,
				deltaX,
				deltaY,
			)
		}
		currentGroupDrag.joinCandidate = candidate
		setJoinTarget(candidate?.target ?? null)
		currentGroupDrag.node.position({
			x: currentGroupDrag.targetX + deltaX,
			y: currentGroupDrag.targetY + deltaY,
		})
		updateSharedSelectGesture({ x: deltaX, y: deltaY }, shiftKey, altKey)
		return {
			preview,
			snaps: snapped.snaps,
		}
	}
	const resolveGroupDrag = (
		event: KonvaEventObject<DragEvent>,
	): ReturnType<typeof applyGroupDrag> | null => {
		const shiftHeld = getShiftHeld()
		const altHeld = altHeldRef.current

		const currentGroupDrag = groupDragRef.current
		if (currentGroupDrag === null) return null
		const pointer =
			currentGroupDrag.startPointer === null
				? null
				: pointerInEditingGlyph(event)
		const nativeEvent = event.evt as DragEvent | undefined
		const rawDelta =
			currentGroupDrag.startPointer === null || pointer === null
				? {
						x: event.target.x() - currentGroupDrag.targetX,
						y: event.target.y() - currentGroupDrag.targetY,
					}
				: {
						x: pointer.x - currentGroupDrag.startPointer.x,
						y: pointer.y - currentGroupDrag.startPointer.y,
					}
		currentGroupDrag.lastRawDelta = rawDelta
		return applyGroupDrag(
			currentGroupDrag,
			rawDelta,
			nativeEvent?.shiftKey ?? shiftHeld,
			nativeEvent?.altKey ?? altHeld,
		)
	}
	const previewGroupDrag = (event: KonvaEventObject<DragEvent>): boolean => {
		const cancellation = cancelledGroupDrag.current
		if (
			cancellation !== null &&
			restoreCancelledGroupDragTarget(cancellation, event.target)
		) {
			event.target.getLayer()?.batchDraw()
			setJoinTarget(null)
			return true
		}
		const resolved = resolveGroupDrag(event)
		if (resolved === null) return false
		setTransformPreview(resolved.preview)
		setActiveSnaps(resolved.snaps)
		return true
	}
	const commitGroupDrag = (event: KonvaEventObject<DragEvent>): boolean => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()
		const activeTool = getActiveTool()
		const contours = getContours()
		const worldScale = getWorldScale()

		if (isCancelledGroupDragEnd(event.evt) && cancelGroupDrag()) return true
		const cancellation = cancelledGroupDrag.current
		if (
			cancellation !== null &&
			restoreCancelledGroupDragTarget(cancellation, event.target)
		) {
			cancelledGroupDrag.current = null
			setDraggedPoint(null)
			setDraggedHandle(null)
			setJoinTarget(null)
			event.target.getLayer()?.batchDraw()
			return true
		}
		const currentGroupDrag = groupDragRef.current
		if (
			currentGroupDrag !== null &&
			(activeGlyphId !== currentGroupDrag.glyphId ||
				activeMasterId !== currentGroupDrag.masterId ||
				activeTool !== "select")
		) {
			releaseGroupDragCapture(currentGroupDrag)
			directDragPointerRef.current = null
			directDragStartPointerRef.current = null
			directDragCaptureTargetRef.current = null
			currentGroupDrag.node.position({
				x: currentGroupDrag.targetX,
				y: currentGroupDrag.targetY,
			})
			groupDragRef.current = null
			setTransformPreview(null)
			setJoinTarget(null)
			setActiveSnaps([])
			return true
		}
		const resolved = resolveGroupDrag(event)
		if (
			resolved === null ||
			currentGroupDrag === null ||
			activeGlyphId === null
		)
			return false
		const shared = sharedGestureRef.current
		const transition =
			shared?.tool === "select"
				? reduceVectorGesture(
						shared,
						{
							type: "pointer-up",
							pointerId: shared.pointerId,
							pointer: {
								world: shared.currentWorld,
								rawWorld: shared.rawCurrentWorld,
								screen: shared.currentScreen,
								modifiers: shared.modifiers,
								snaps: shared.snaps,
							},
						},
						sharedGesturePolicy,
					)
				: null
		const intent =
			transition?.intent?.kind === "select-move" ? transition.intent : null
		if (intent === null) {
			cancelGroupDrag()
			return true
		}
		const controlled =
			shared?.modifiers.altKey && currentGroupDrag.controllerPointId !== null
				? planControlledSelectionDrag(
						contours,
						currentGroupDrag.selection,
						currentGroupDrag.controllerPointId,
						intent.delta,
						currentGroupDrag.tangentDirections,
					)?.result
				: null
		const finalPreview =
			controlled ??
			translateSelectionControls(
				currentGroupDrag.controls,
				intent.delta.x,
				intent.delta.y,
			)
		const candidate =
			controlled === null
				? resolveMovedEndpointJoin(contours, finalPreview.points, worldScale)
				: null
		let didCommit = false
		try {
			if (candidate === null) {
				applyActiveFontVectorIntent({
					kind: "transform-controls",
					...finalPreview,
				})
			} else {
				applyActiveFontVectorIntent({
					kind: "join-contours",
					objectId: currentGroupDrag.glyphId,
					draggedContourId: candidate.sourceContourId,
					draggedPointId: candidate.sourcePointId,
					targetContourId: candidate.target.contourId,
					targetPointId: candidate.target.pointId,
					transform: {
						...finalPreview,
					},
				})
				setSelection(
					Object.freeze([{ kind: "node", pointId: candidate.target.pointId }]),
				)
			}
			didCommit = true
		} catch (error) {
			reportGeometryCommitError(error)
		} finally {
			releaseGroupDragCapture(currentGroupDrag)
			directDragPointerRef.current = null
			directDragStartPointerRef.current = null
			directDragCaptureTargetRef.current = null
			if (currentGroupDrag.restoreTargetAfterCommit || !didCommit) {
				currentGroupDrag.node.position({
					x: currentGroupDrag.targetX,
					y: currentGroupDrag.targetY,
				})
				currentGroupDrag.node.getLayer()?.batchDraw()
			}
			groupDragRef.current = null
			setTransformPreview(null)
			setDraggedPoint(null)
			setDraggedHandle(null)
			setJoinTarget(null)
			setActiveSnaps([])
			cancelledGroupDrag.current = null
			sharedGestureRef.current = null
			setSharedGesturePreview(null)
		}
		return true
	}
	const cancelTransform = (): boolean => {
		if (transformDragRef.current === null) return false
		const shared = sharedGestureRef.current
		if (shared?.tool === "transform") {
			reduceVectorGesture(
				shared,
				{ type: "pointer-cancel", pointerId: shared.pointerId },
				sharedGesturePolicy,
			)
			sharedGestureRef.current = null
			setSharedGesturePreview(null)
		}
		transformDragRef.current = null
		setTransformPreview(null)
		setTransformCursor(null)
		return true
	}
	const sharedTransformHandle = (
		handle: TransformHandle,
	): VectorTransformHandle =>
		({
			inside: "move",
			rotation: "rotation",
			north: "n",
			"north-east": "ne",
			east: "e",
			"south-east": "se",
			south: "s",
			"south-west": "sw",
			west: "w",
			"north-west": "nw",
		})[handle] as VectorTransformHandle
	const fontTransformHandle = (
		handle: VectorTransformHandle,
	): TransformHandle =>
		({
			move: "inside",
			rotation: "rotation",
			n: "north",
			ne: "north-east",
			e: "east",
			se: "south-east",
			s: "south",
			sw: "south-west",
			w: "west",
			nw: "north-west",
		})[handle] as TransformHandle
	const beginTransform = (
		handle: TransformHandle,
		initialTarget?: Readonly<{ x: number; y: number }>,
	): void => {
		const allPoints = getAllPoints()
		const selection = getSelection()
		const activeGlyphId = getActiveGlyphId()

		const controls = resolveSelectionControls(allPoints, selection)
		const bounds = boundsOfControls(controls)
		if (bounds === null) return
		const targetX =
			initialTarget?.x ??
			(handle === "inside"
				? bounds.minX
				: handle === "north" || handle === "south"
					? (bounds.minX + bounds.maxX) / 2
					: handle.includes("west")
						? bounds.minX
						: bounds.maxX)
		const targetY =
			initialTarget?.y ??
			(handle === "inside"
				? bounds.minY
				: handle === "east" || handle === "west"
					? (bounds.minY + bounds.maxY) / 2
					: handle.includes("south")
						? bounds.minY
						: bounds.maxY)
		const drag = {
			handle,
			controls,
			bounds,
			startX: targetX,
			startY: targetY,
			targetX,
			targetY,
			shiftKey: false,
			altKey: false,
		}
		transformDragRef.current = drag
		const shared = reduceVectorGesture(
			null,
			{
				type: "pointer-down",
				tool: "transform",
				pointerId: -3,
				pointer: {
					world: { x: targetX, y: targetY },
					screen: { x: 0, y: 0 },
					modifiers: {
						shiftKey: false,
						altKey: false,
						additive: false,
					},
				},
				targetId: activeGlyphId ?? "glyph:inactive",
				bounds,
				handle: sharedTransformHandle(handle),
			},
			sharedGesturePolicy,
		)
		sharedGestureRef.current = shared.state
		setSharedGesturePreview(shared.preview)
	}
	const transformControlsFromShared = (
		controls: readonly ResolvedSelectionControl[],
		preview: Extract<VectorGesturePreview, { readonly kind: "transform" }>,
	): SelectionTransformResult => {
		if (preview.handle === "move") {
			return roundedTransform(
				translateSelectionControls(controls, preview.delta.x, preview.delta.y),
			)
		}
		if (preview.handle === "rotation") {
			return roundedTransform(
				rotateSelectionControls(controls, {
					pivotX: preview.anchor.x,
					pivotY: preview.anchor.y,
					angleRadians: (preview.rotationDegrees * Math.PI) / 180,
				}),
			)
		}
		return roundedTransform(
			scaleSelectionControls(controls, {
				anchorX: preview.anchor.x,
				anchorY: preview.anchor.y,
				scaleX: preview.scale.x,
				scaleY: preview.scale.y,
			}),
		)
	}
	const previewTransformDrag = (event: KonvaEventObject<DragEvent>): void => {
		const worldScale = getWorldScale()

		const drag = transformDragRef.current
		if (drag === null) return
		drag.targetX = event.target.x()
		drag.targetY = event.target.y()
		drag.shiftKey = event.evt.shiftKey
		drag.altKey = event.evt.altKey
		const shared = sharedGestureRef.current
		if (shared?.tool === "transform") {
			const transition = reduceVectorGesture(
				shared,
				{
					type: "pointer-move",
					pointerId: shared.pointerId,
					pointer: {
						world: { x: drag.targetX, y: drag.targetY },
						rawWorld: { x: drag.targetX, y: drag.targetY },
						screen: {
							x: (drag.targetX - drag.startX) * worldScale,
							y: -(drag.targetY - drag.startY) * worldScale,
						},
						modifiers: sharedModifiers(event.evt),
						snaps: [],
					},
				},
				sharedGesturePolicy,
			)
			sharedGestureRef.current = transition.state
			setSharedGesturePreview(transition.preview)
			if (transition.preview?.kind === "transform")
				setTransformPreview(
					transformControlsFromShared(drag.controls, transition.preview),
				)
		}
	}
	const commitTransform = (event?: KonvaEventObject<DragEvent>): void => {
		const worldScale = getWorldScale()
		const activeGlyphId = getActiveGlyphId()

		const drag = transformDragRef.current
		if (drag === null) return
		if (event !== undefined && isCancelledGroupDragEnd(event.evt)) {
			cancelTransform()
			return
		}
		if (event !== undefined) {
			drag.targetX = event.target.x()
			drag.targetY = event.target.y()
			drag.shiftKey = event.evt.shiftKey
			drag.altKey = event.evt.altKey
		}
		const shared = sharedGestureRef.current
		const transition =
			shared?.tool === "transform"
				? reduceVectorGesture(
						shared,
						{
							type: "pointer-up",
							pointerId: shared.pointerId,
							pointer: {
								world: { x: drag.targetX, y: drag.targetY },
								rawWorld: { x: drag.targetX, y: drag.targetY },
								screen: {
									x: (drag.targetX - drag.startX) * worldScale,
									y: -(drag.targetY - drag.startY) * worldScale,
								},
								modifiers: {
									shiftKey: drag.shiftKey,
									altKey: drag.altKey,
									additive: false,
								},
								snaps: [],
							},
						},
						sharedGesturePolicy,
					)
				: null
		const intent =
			transition?.intent?.kind === "transform" ? transition.intent : null
		if (activeGlyphId !== null && intent !== null) {
			const finalPreview = transformControlsFromShared(drag.controls, intent)
			applyActiveFontVectorIntent({
				kind: "transform-controls",
				...finalPreview,
			})
		}
		setTransformPreview(null)
		transformDragRef.current = null
		sharedGestureRef.current = null
		setSharedGesturePreview(null)
	}
	const selectWholeContour = (
		contour: EditorCanvasContour,
		event: MouseEvent | TouchEvent,
	): void => {
		const targets = contourSelectionTargets(contour.nodes)
		const additive = event.metaKey || event.ctrlKey || event.shiftKey
		if (!additive) {
			setSelection(Object.freeze(targets))
		} else {
			setSelection((current) => {
				const next = new Map(
					current.map((target) => [selectionKey(target), target]),
				)
				const allSelected = targets.every((target) =>
					next.has(selectionKey(target)),
				)
				for (const target of targets) {
					if (allSelected) next.delete(selectionKey(target))
					else next.set(selectionKey(target), target)
				}
				return Object.freeze([...next.values()])
			})
		}
		setShowNodes(true)
	}
	const selectNearestCanvasControl = (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	): void => {
		const editingTextIndex = getEditingTextIndex()
		const activeTool = getActiveTool()
		const hitControlCandidates = getHitControlCandidates()
		const worldScale = getWorldScale()

		if (
			editingTextIndex === null ||
			activeTool === "pen" ||
			activeTool === "rect" ||
			activeTool === "ellipse" ||
			activeTool === "knife"
		)
			return
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) return
		const hit = nearestEditorControlHit(
			hitControlCandidates,
			pointer,
			worldScale,
		)
		if (hit === null) return
		event.cancelBubble = true
		selectTarget(hit.target, event.evt)
	}
	const activateNearestCanvasDoubleClick = (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	): void => {
		const editingTextIndex = getEditingTextIndex()
		const activeTool = getActiveTool()
		const hitControlCandidates = getHitControlCandidates()
		const visibleContours = getVisibleContours()
		const worldScale = getWorldScale()
		const allPoints = getAllPoints()

		if (
			editingTextIndex === null ||
			activeTool === "pen" ||
			activeTool === "rect" ||
			activeTool === "ellipse" ||
			activeTool === "knife"
		)
			return
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) return
		const hit = resolveEditorCanvasHit({
			controls: hitControlCandidates,
			contours: visibleContours,
			pointer,
			worldScale,
		})
		if (hit === null) return
		event.cancelBubble = true
		if (hit.kind === "control") {
			if (hit.target.kind === "handle") {
				selectTarget(hit.target, event.evt)
				return
			}
			const point = allPoints.find(
				(candidate) => candidate.pointId === hit.target.pointId,
			)
			if (point === undefined) return
			setSelection(Object.freeze([hit.target]))
			toggleNodeMode(point.pointId, point.mode)
			return
		}
		if (!shouldSelectContourOnSegmentDoubleClick(activeTool, event.evt)) return
		const contour = visibleContours.find(
			(candidate) => candidate.id === hit.contourId,
		)
		if (contour !== undefined) selectWholeContour(contour, event.evt)
	}
	const splitContourSegment = (
		contour: EditorCanvasContour,
		event: KonvaEventObject<MouseEvent | PointerEvent>,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) return
		const nearest = nearestEditorSegment(contour.nodes, contour.closed, pointer)
		if (nearest === null || nearest.amount <= 0.001 || nearest.amount >= 0.999)
			return
		const pointId = nextPenEntityId("point") as PointId
		workspace.font.actions.splitSegment({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			contourId: contour.id,
			segmentIndex: nearest.segmentIndex,
			pointId,
			amount: nearest.amount,
		})
		setPenContour(null)
		clearPenHoverPreview()
		setSelection(Object.freeze([{ kind: "node", pointId }]))
		setShowNodes(true)
	}
	const cutContourSegment = (
		contour: EditorCanvasContour,
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) return
		const nearest = nearestEditorSegment(contour.nodes, contour.closed, pointer)
		if (nearest === null || nearest.amount <= 0.001 || nearest.amount >= 0.999)
			return
		const leftPointId = nextPenEntityId("point") as PointId
		const rightPointId = nextPenEntityId("point") as PointId
		const rightContourId = contour.closed
			? undefined
			: (nextPenEntityId("contour") as ContourId)
		workspace.font.actions.cutSegment({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			contourId: contour.id,
			segmentIndex: nearest.segmentIndex,
			leftPointId,
			rightPointId,
			...(rightContourId === undefined ? {} : { rightContourId }),
			amount: nearest.amount,
		})
		setSelection(
			Object.freeze([
				{ kind: "node", pointId: leftPointId },
				{ kind: "node", pointId: rightPointId },
			]),
		)
		setShowNodes(true)
	}
	const addHandlesToSegment = (
		contour: EditorCanvasContour,
		event: KonvaEventObject<MouseEvent>,
	): void => {
		const activeGlyphId = getActiveGlyphId()
		const activeMasterId = getActiveMasterId()

		if (activeGlyphId === null) return
		event.cancelBubble = true
		const pointer = pointerInEditingGlyph(event)
		if (pointer === null) return
		const nearest = nearestEditorSegment(contour.nodes, contour.closed, pointer)
		if (nearest === null) return
		const start = contour.nodes[nearest.segmentIndex]
		const end = contour.closed
			? contour.nodes[(nearest.segmentIndex + 1) % contour.nodes.length]
			: contour.nodes[nearest.segmentIndex + 1]
		if (start === undefined || end === undefined) return
		const changed = workspace.font.actions.addSegmentHandles({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			contourId: contour.id,
			segmentIndex: nearest.segmentIndex,
		})
		if (!changed) return
		setSelection(
			Object.freeze([
				{
					kind: "handle" as const,
					pointId: start.pointId,
					handle: "outgoing" as const,
				},
				{
					kind: "handle" as const,
					pointId: end.pointId,
					handle: "incoming" as const,
				},
			]),
		)
		setShowNodes(true)
	}
	const getStatusMessage = () => {
		const pendingRulePreview = getPendingRulePreview()
		const shiftHeld = getShiftHeld()
		const pendingRuleResolution = getPendingRuleResolution()
		const initialRuleResolution = getInitialRuleResolution()
		const clipboardStatus = getClipboardStatus()
		const momentaryPreview = getMomentaryPreview()
		const glyph = getGlyph()
		const editingTextIndex = getEditingTextIndex()
		const textSelectionRange = getTextSelectionRange()
		const caretIndex = getCaretIndex()
		const joinTarget = getJoinTarget()
		const activeTool = getActiveTool()
		const penPlacement = getPenPlacement()
		const penGestureResolution = getPenGestureResolution()
		const sharedGesturePreview = getSharedGesturePreview()
		const rotationAngleDegrees = getRotationAngleDegrees()
		const transformDrag = transformDragRef.current
		const selection = getSelection()
		const selectedPoint = getSelectedPoint()
		const allPoints = getAllPoints()
		return pendingRulePreview !== null
			? `Rule preview from A ${pendingRulePreview.rule.a.x.toFixed(1)}, ${pendingRulePreview.rule.a.y.toFixed(1)} to B ${pendingRulePreview.rule.b.x.toFixed(1)}, ${pendingRulePreview.rule.b.y.toFixed(1)}${
					shiftHeld
						? `, snapped to ${RULE_ANGLE_SNAP_DEGREES} degree increments`
						: pendingRuleResolution === null ||
							  pendingRuleResolution.snaps.length === 0
							? ""
							: `, snapped to ${pendingRuleResolution.snaps
									.map((snap) => snap.label.toLowerCase())
									.join(" and ")}`
				}.`
			: initialRuleResolution !== null
				? `Rule point A preview at ${initialRuleResolution.x.toFixed(1)}, ${initialRuleResolution.y.toFixed(1)}${
						initialRuleResolution.snaps.length === 0
							? ""
							: `, snapped to ${initialRuleResolution.snaps
									.map((snap) => snap.label.toLowerCase())
									.join(" and ")}`
					}.`
				: (clipboardStatus ??
					(momentaryPreview
						? `Momentary preview of ${glyph?.name ?? "glyph"}.`
						: editingTextIndex === null
							? textSelectionRange.selectionStart ===
								textSelectionRange.selectionEnd
								? `Typing mode at text position ${caretIndex}.`
								: `Typing mode with text positions ${textSelectionRange.selectionStart} through ${textSelectionRange.selectionEnd} selected; focus at ${caretIndex}.`
							: joinTarget !== null
								? `Release to join endpoint ${joinTarget.pointId}.`
								: activeTool === "pen" && penPlacement !== null
									? `Pen ${penGestureResolution?.kind === "curve" ? "curve " : ""}preview at ${penPlacement.x}, ${penPlacement.y}.`
									: sharedGesturePreview?.kind === "shape"
										? `${sharedGesturePreview.shape === "rect" ? "Rect" : "Ellipse"} preview from ${sharedGesturePreview.bounds.minX}, ${sharedGesturePreview.bounds.minY} to ${sharedGesturePreview.bounds.maxX}, ${sharedGesturePreview.bounds.maxY}.`
										: rotationAngleDegrees !== null
											? `Rotation preview ${rotationAngleDegrees} degrees${transformDrag?.shiftKey ? `, snapped to ${TRANSFORM_ROTATION_SNAP_DEGREES} degree increments` : ""}.`
											: selection.length === 0
												? `Editing ${glyph?.name ?? "glyph"}; no outline controls selected.`
												: selection.length === 1 && selectedPoint !== undefined
													? `${selectedPoint.mode === "soft" ? "Soft" : "Hard"} node ${allPoints.indexOf(selectedPoint) + 1} selected at ${selectedPoint.x}, ${selectedPoint.y}.`
													: `${selection.length} outline controls selected.`))
	}

	/** Re-resolve the gestures in flight after Shift or Alt changed. */
	const reapplyHeldModifiers = (): void => {
		const shiftHeld = getShiftHeld()
		const altHeld = altHeldRef.current

		const drag = pointDragRef.current
		if (drag?.lastRawPoint !== null && drag?.lastRawPoint !== undefined) {
			applyPointDrag(drag, drag.lastRawPoint, shiftHeld, altHeld)
		}
		const handleDrag = handleDragRef.current
		if (
			handleDrag?.lastRawEndpoint !== null &&
			handleDrag?.lastRawEndpoint !== undefined
		) {
			applyHandleDrag(handleDrag, handleDrag.lastRawEndpoint, shiftHeld)
		}
		const shared = sharedGestureRef.current
		if (shared !== null) {
			const transition = reduceVectorGesture(
				shared,
				{
					type: "modifiers",
					pointerId: shared.pointerId,
					modifiers: {
						shiftKey: shiftHeld,
						altKey: altHeld,
						additive: shiftHeld,
					},
				},
				sharedGesturePolicy,
			)
			sharedGestureRef.current = transition.state
			setSharedGesturePreview(transition.preview)
		}
		const currentGroupDrag = groupDragRef.current
		if (currentGroupDrag === null || currentGroupDrag.lastRawDelta === null)
			return
		const resolved = applyGroupDrag(
			currentGroupDrag,
			currentGroupDrag.lastRawDelta,
			shiftHeld,
			altHeld,
		)
		setTransformPreview(resolved.preview)
		setActiveSnaps(resolved.snaps)
		currentGroupDrag.node.getLayer()?.batchDraw()
	}
	const holdModifiers = (shiftKey: boolean, altKey: boolean): void => {
		const changed = getShiftHeld() !== shiftKey || altHeldRef.current !== altKey
		setShiftHeld(shiftKey)
		altHeldRef.current = altKey
		if (changed) reapplyHeldModifiers()
	}
	const updateModifier = (event: KeyboardEvent): void => {
		if (event.key !== "Shift" && event.key !== "Alt") return
		const shared = sharedGestureRef.current
		if (shared !== null) {
			const transition = reduceVectorGesture(
				shared,
				{
					type: "modifiers",
					pointerId: shared.pointerId,
					modifiers: {
						shiftKey: event.shiftKey,
						altKey: event.altKey,
						additive: event.shiftKey || event.metaKey || event.ctrlKey,
					},
				},
				sharedGesturePolicy,
			)
			sharedGestureRef.current = transition.state
			setSharedGesturePreview(transition.preview)
			if (
				transition.preview?.kind === "transform" &&
				transformDragRef.current !== null
			)
				setTransformPreview(
					transformControlsFromShared(
						transformDragRef.current.controls,
						transition.preview,
					),
				)
		}
		if (
			shapeGestureRef.current !== null ||
			transformDragRef.current !== null ||
			penGestureRef.current !== null
		)
			return
		const hover = penHoverRef.current
		if (hover !== null) {
			hover.shiftKey = event.shiftKey
			hover.altKey = event.altKey
			penPreviewPublisher.schedule({
				kind: "hover",
				preview: { ...hover },
			})
			return
		}
		holdModifiers(event.shiftKey, event.altKey)
	}
	const resetModifiers = (): void => {
		holdModifiers(false, false)
		if (shapeGestureRef.current !== null) {
			cancelShapeGesture()
			return
		}
		if (penGestureRef.current !== null) {
			cancelPenGesture()
			return
		}
		clearPenHoverPreview()
		clearShapeHoverGuides()
		cancelPointDrag()
		cancelHandleDrag()
	}
	const resetTransformCursor = (): void => setTransformCursor(null)
	const clearMomentaryPreview = (): void => setMomentaryPreview(false)
	const startMomentaryPreview = (event: KeyboardEvent): void => {
		if (
			getEditingTextIndex() === null ||
			!shouldStartMomentaryPreview(event) ||
			isEditablePreviewTarget(event.target) ||
			groupDragRef.current !== null ||
			penGestureRef.current !== null ||
			shapeGestureRef.current !== null ||
			pointDragRef.current !== null ||
			getDraggedHandle() !== null ||
			transformDragRef.current !== null ||
			selectionBoxRef.current !== null
		)
			return
		event.preventDefault()
		setTransformCursor(null)
		setMomentaryPreview(true)
	}
	const endMomentaryPreview = (event: KeyboardEvent): void => {
		if (isMomentaryPreviewKey(event)) clearMomentaryPreview()
	}
	const clearHiddenMomentaryPreview = (): void => {
		if (document.visibilityState !== "visible") clearMomentaryPreview()
	}

	onMount(() => {
		window.addEventListener("keydown", updateModifier)
		window.addEventListener("keyup", updateModifier)
		window.addEventListener("blur", resetModifiers)
		window.addEventListener("blur", resetTransformCursor)
		window.addEventListener("keydown", startMomentaryPreview)
		window.addEventListener("keyup", endMomentaryPreview)
		window.addEventListener("blur", clearMomentaryPreview)
		document.addEventListener("visibilitychange", clearHiddenMomentaryPreview)
		const textarea = textareaRef.current
		setTextareaFocused(textarea !== null && document.activeElement === textarea)
		if (textarea !== null) {
			onCleanup(
				observeTextareaSelection(textarea, () => {
					const range = normalizedTextareaSelection(textarea)
					setCaretIndex(activeTextareaSelectionIndex(textarea))
					setTextSelectionRange(range)
					setTextSelectionCollapsed(range.selectionStart === range.selectionEnd)
				}),
			)
		}
		onCleanup(
			workspace.actions.registerTextCanvasFocusRestorer(() => {
				const focused = textareaRef.current
				if (focused === null || focused.disabled) return
				const start = focused.selectionStart
				const end = focused.selectionEnd
				const direction = focused.selectionDirection
				focused.focus({ preventScroll: true })
				if (start !== null && end !== null)
					focused.setSelectionRange(start, end, direction)
			}),
		)
	})
	onCleanup(() => {
		window.removeEventListener("keydown", updateModifier)
		window.removeEventListener("keyup", updateModifier)
		window.removeEventListener("blur", resetModifiers)
		window.removeEventListener("blur", resetTransformCursor)
		window.removeEventListener("keydown", startMomentaryPreview)
		window.removeEventListener("keyup", endMomentaryPreview)
		window.removeEventListener("blur", clearMomentaryPreview)
		document.removeEventListener(
			"visibilitychange",
			clearHiddenMomentaryPreview,
		)
		penPreviewPublisher.cancel()
		shapePreviewPublisher.cancel()
		shapeHoverPublisher.cancel()
		penHoverRef.current = null
		const shape = shapeGestureRef.current
		shapeGestureRef.current = null
		if (shape !== null) releaseShapeCapture(shape)
		const gesture = penGestureRef.current
		penGestureRef.current = null
		if (gesture !== null) releasePenCapture(gesture)
		cancelDirectDrag()
		// The scene previews live in the workspace and outlive this canvas.
		setDraggedPoint(null)
		setDraggedHandle(null)
		setCornerProfilePreview(null)
		setTransformPreview(null)
		dispose(glyphCanvasActiveSnapsAtoms, id)
		dispose(glyphCanvasJoinTargetAtoms, id)
		dispose(glyphCanvasShiftHeldAtoms, id)
		dispose(glyphCanvasTextareaFocusedAtoms, id)
		dispose(glyphCanvasHandleConstraintGuideAtoms, id)
		dispose(glyphCanvasTangentGuideAtoms, id)
		dispose(glyphCanvasPenPointerAtoms, id)
		dispose(glyphCanvasPenGestureAtoms, id)
		dispose(glyphCanvasPenContourAtoms, id)
		dispose(glyphCanvasPenDirectionAtoms, id)
		dispose(glyphCanvasShapeGestureSnapsAtoms, id)
		dispose(glyphCanvasShapeHoverSnapsAtoms, id)
		dispose(glyphCanvasTransformCursorAtoms, id)
		dispose(glyphCanvasMomentaryPreviewAtoms, id)
		dispose(glyphCanvasGesturePreviewAtoms, id)
		dispose(glyphCanvasStatusAtoms, id)
		dispose(glyphCanvasPendingRulePointAtoms, id)
		dispose(glyphCanvasRuleHoverPointAtoms, id)
	})

	// A different glyph, master, tool, or mode abandons every gesture in flight.
	onCommit(
		() =>
			`${getActiveGlyphId()}|${getActiveMasterId()}|${getActiveTool()}|${getEditingTextIndex()}`,
		() => {
			tangentDirectionRef.current = null
			penPreviewPublisher.cancel()
			shapePreviewPublisher.cancel()
			shapeHoverPublisher.cancel()
			penHoverRef.current = null
			const shape = shapeGestureRef.current
			shapeGestureRef.current = null
			if (shape !== null) releaseShapeCapture(shape)
			const gesture = penGestureRef.current
			penGestureRef.current = null
			if (gesture !== null) releasePenCapture(gesture)
			setPenContour(null)
			setPenDirection("append")
			setPenPointer(null)
			setPenGesture(null)
			setShapeGestureSnaps(null)
			setShapeHoverSnaps([])
			setActiveSnaps([])
			cancelPointDrag()
			cancelHandleDrag()
			cancelGroupDrag()
			setDraggedHandle(null)
			setHandleConstraintGuide(null)
			setTangentGuide(null)
			setTransformPreview(null)
			setJoinTarget(null)
			setTransformCursor(null)
			setMomentaryPreview(false)
			setPendingRulePoint(null)
			setRuleHoverPoint(null)
			cancelledGroupDrag.current = null
		},
	)
	// The measured surface initializes the view and becomes the viewport.
	onCommit(
		() => {
			const size = getSize()
			const viewport = getCanvasViewport()
			return size.usable
				? `${size.width}x${size.height}|${viewport.width}x${viewport.height}`
				: null
		},
		(measured) => {
			if (measured === null) return
			const size = getSize()
			const previousViewport = getCanvasViewport()
			const nextViewport = { width: size.width, height: size.height }
			setView((current) =>
				initializeCanvasView(current, previousViewport, nextViewport),
			)
			setCanvasViewport((current) =>
				current.width === nextViewport.width &&
				current.height === nextViewport.height
					? current
					: nextViewport,
			)
		},
	)
	// Typing mode owns the keyboard: focus the text field when it begins.
	onCommit(
		() => getEditingTextIndex() === null,
		(typing) => {
			if (!typing) return
			const frame = requestAnimationFrame(() => textareaRef.current?.focus())
			return () => cancelAnimationFrame(frame)
		},
	)
	// Text replaced from outside the canvas can leave the caret past its end.
	onCommit(
		() => getCaretIndex() > getText().length,
		(overflowing) => {
			if (!overflowing) return
			preferredCaretXRef.current = null
			setCaretIndex(getText().length)
		},
	)
	onCommit(
		() => getActiveTool() !== "transform" || getTransformBounds() === null,
		(inactive) => {
			if (inactive) setTransformCursor(null)
		},
	)
	// Rules removed from the glyph leave the rule selection.
	onCommit(
		() =>
			getSelectedRules().length === getSelectedRuleIds().length &&
			getSelectedRules().every(
				(rule, index) => rule.id === getSelectedRuleIds()[index],
			),
		(consistent) => {
			if (consistent) return
			setSelectedRuleIds(
				Object.freeze(getSelectedRules().map((rule) => rule.id)),
			)
		},
	)
	onCommit(
		() => getTangentSelectionIdentity(),
		() => {
			tangentDirectionRef.current = null
		},
	)
	return {
		activateNearestCanvasDoubleClick,
		addHandlesToSegment,
		altHeldRef,
		applyActiveFontVectorIntent,
		applyHandleDrag,
		applyPointDrag,
		beginGroupDrag,
		beginPenGesture,
		beginSegmentGroupDrag,
		beginShapeGesture,
		beginTransform,
		cancelCornerProfileDrag,
		cancelDirectDrag,
		cancelHandleDrag,
		cancelPenGesture,
		cancelPointDrag,
		cancelShapeGesture,
		cancelTransform,
		cancelledGroupDrag,
		clearPenHoverPreview,
		clearShapeHoverGuides,
		commitFixedHandleMove,
		commitGroupDrag,
		commitHandle,
		commitPointOrJoin,
		commitTangentSlide,
		commitTransform,
		cornerProfileDragRef,
		cutContourSegment,
		deleteSelected,
		directDragCapture,
		directDragCaptureTargetRef,
		directDragPointerRef,
		directDragStartPointerRef,
		enterGlyphEdit,
		exitGlyphEdit,
		finalizePointDrag,
		finishCancelledTarget,
		finishPenGesture,
		finishShapeGesture,
		focusTypingAt,
		fontTransformHandle,
		getActiveCompatibilityPoints,
		getActiveGlyphId,
		getActiveMasterId,
		getActiveShapeKind,
		getActiveSnapGuideExtent,
		getActiveTool,
		getAdvanceWidth,
		getAllPoints,
		getCaret,
		getClosedFontVectorObject,
		getCombinedPreview,
		getComparisonCompatibilityPoints,
		getComparisonContours,
		getCompatibility,
		getCompatibilityGhostOffset,
		getCompatibilityTraceStyle,
		getContourPaintPaths,
		getContours,
		getCornerProfilePreview,
		getCurvatureComb,
		getCurvatureOpacity,
		getDebugControlRegions,
		getDiffBaselineContours,
		getDiffGhostOffset,
		getDiffTargetContours,
		getDiffView,
		getDisabled,
		getEditingPosition,
		getEditingTextIndex,
		getGlyph,
		getGroupedMetricLines,
		getHandleConstraintGuide,
		getHasRotationAffordance,
		getHitControlRadii,
		getIncompatibleActivePaths,
		getIncompatibleComparisonPaths,
		getInitialRuleResolution,
		getInverseScale,
		getJoinTarget,
		getLayer,
		getLayout,
		getMasterIds,
		getMetricGuides,
		getMetrics,
		getMomentaryPreview,
		getOpenFontVectorObject,
		getOvershootBandSegments,
		getPalette,
		getPenAnchor,
		getPenCandidateNode,
		getPenContourId,
		getPenDirection,
		getPenHandles,
		getPenPendingPath,
		getPendingRulePoint,
		getPendingRulePreview,
		getReplacedPenEndpointHandle,
		getRotationAngleDegrees,
		getRotationHandlePosition,
		getRuleExtent,
		getRuleMeasurements,
		getRules,
		getSelectedCornerControls,
		getSelectedPoint,
		getSelectedRuleIds,
		getSelectedRules,
		getSelection,
		getSelectionRects,
		getSharedGesturePreview,
		getSharedVisibleSnapGuides,
		getShowMeasures,
		getShowNodes,
		getSize,
		getStatusMessage,
		getTangentGuide,
		getText,
		getTextareaFocused,
		getTransformBounds,
		getTransformCursor,
		getVersionControl,
		getView,
		getVisibleContourIds,
		getVisibleContours,
		getVisibleSnaps,
		getVisualDebug,
		getWorldScale,
		groupDragRef,
		handleDragRef,
		isCommittableHandle,
		nextClipboardEntityId,
		nextRuleId,
		penGestureRef,
		plotRulePoint,
		pointDragRef,
		pointerInEditingGlyph,
		preferredCaretXRef,
		previewGroupDrag,
		previewTransformDrag,
		releaseDirectDragCapture,
		releaseGroupDragCapture,
		rememberDirectDragPointer,
		rememberTangentDirection,
		reportGeometryCommitError,
		rootRef,
		scene,
		selectNearestCanvasControl,
		selectTarget,
		selectionBoxRef,
		setActiveSnaps,
		setCaretIndex,
		setClipboardStatus,
		setCornerProfilePreview,
		setDraggedHandle,
		setDraggedPoint,
		setHandleConstraintGuide,
		setJoinTarget,
		setPendingRulePoint,
		setRuleHoverPoint,
		setSelectedFontCornerProfileSettings,
		setSelectedFontCornerProfiles,
		setSelectedRuleIds,
		setSelection,
		setSharedGesturePreview,
		setShiftHeld,
		setShowNodes,
		setText,
		setTextSelectionCollapsed,
		setTextSelectionRange,
		setTextareaFocused,
		setTransformCursor,
		setTransformPreview,
		setView,
		shapeGestureRef,
		sharedGesturePolicy,
		sharedGestureRef,
		sharedMousePointer,
		splitContourSegment,
		surfaceRef,
		tangentDirectionFor,
		targetsInside,
		textareaRef,
		toggleNodeMode,
		toggleSelectedNodeModes,
		transformDragRef,
		updatePenPointer,
		updateRuleHover,
		updateShapePointer,
		workspace,
	}
}

type GlyphCanvasModel = ReturnType<typeof useGlyphCanvasModel>

export function GlyphCanvas(props: GlyphCanvasProps): Children {
	const canvas = useGlyphCanvasModel(props)
	const {
		activateNearestCanvasDoubleClick,
		applyActiveFontVectorIntent,
		beginPenGesture,
		beginShapeGesture,
		cancelCornerProfileDrag,
		cancelDirectDrag,
		cancelHandleDrag,
		cancelPenGesture,
		cancelPointDrag,
		cancelShapeGesture,
		cancelTransform,
		cancelledGroupDrag,
		clearPenHoverPreview,
		clearShapeHoverGuides,
		commitTangentSlide,
		deleteSelected,
		directDragCaptureTargetRef,
		directDragPointerRef,
		directDragStartPointerRef,
		exitGlyphEdit,
		finishPenGesture,
		finishShapeGesture,
		focusTypingAt,
		getActiveGlyphId,
		getActiveMasterId,
		getActiveShapeKind,
		getActiveTool,
		getAllPoints,
		getCaret,
		getCombinedPreview,
		getContourPaintPaths,
		getDisabled,
		getEditingPosition,
		getEditingTextIndex,
		getGlyph,
		getHasRotationAffordance,
		getInverseScale,
		getLayer,
		getLayout,
		getMasterIds,
		getMetrics,
		getMomentaryPreview,
		getPalette,
		getPendingRulePoint,
		getRuleMeasurements,
		getRules,
		getSelectedCornerControls,
		getSelectedPoint,
		getSelectedRules,
		getSelection,
		getSelectionRects,
		getShowMeasures,
		getSize,
		getStatusMessage,
		getText,
		getTextareaFocused,
		getTransformCursor,
		getView,
		getVisibleContours,
		getWorldScale,
		groupDragRef,
		nextClipboardEntityId,
		nextRuleId,
		penGestureRef,
		plotRulePoint,
		pointerInEditingGlyph,
		preferredCaretXRef,
		releaseGroupDragCapture,
		rememberTangentDirection,
		rootRef,
		selectNearestCanvasControl,
		selectionBoxRef,
		setActiveSnaps,
		setCaretIndex,
		setClipboardStatus,
		setDraggedHandle,
		setDraggedPoint,
		setJoinTarget,
		setPendingRulePoint,
		setRuleHoverPoint,
		setSelectedFontCornerProfiles,
		setSelectedRuleIds,
		setSelection,
		setSharedGesturePreview,
		setShowNodes,
		setText,
		setTextSelectionCollapsed,
		setTextSelectionRange,
		setTextareaFocused,
		setTransformPreview,
		setView,
		shapeGestureRef,
		sharedGesturePolicy,
		sharedGestureRef,
		sharedMousePointer,
		surfaceRef,
		tangentDirectionFor,
		targetsInside,
		textareaRef,
		toggleSelectedNodeModes,
		updatePenPointer,
		updateRuleHover,
		updateShapePointer,
		workspace,
	} = canvas
	return (
		<glyph-canvas
			ref={(node) => {
				rootRef.current = node
			}}
			className={css.class}
			role="application"
			aria-label="Text layout and outline editor"
			aria-describedby="canvas-instructions"
			aria-keyshortcuts="Escape BracketLeft BracketRight Enter Delete Backspace Alt+Delete Alt+Backspace Meta+A Control+A Meta+C Control+C Meta+X Control+X Meta+V Control+V Shift+A E ArrowUp ArrowDown ArrowLeft ArrowRight"
			tabIndex={0}
			onContextMenu={(event) => {
				if (cancelDirectDrag() || cancelCornerProfileDrag())
					event.preventDefault()
			}}
			onCopy={(event) => {
				const editingTextIndex = getEditingTextIndex()
				const activeGlyphId = getActiveGlyphId()
				const glyph = getGlyph()
				const selectedRules = getSelectedRules()
				const activeMasterId = getActiveMasterId()
				const selection = getSelection()
				const layer = getLayer()

				if (
					editingTextIndex === null ||
					activeGlyphId === null ||
					event.target instanceof HTMLInputElement ||
					event.target instanceof HTMLTextAreaElement ||
					(event.target instanceof HTMLElement &&
						event.target.isContentEditable)
				)
					return
				const clipboard = event.clipboardData
				if (clipboard === null) {
					setClipboardStatus("The system clipboard is unavailable.")
					return
				}
				if (glyph === null) {
					setClipboardStatus("The active glyph is unavailable for copying.")
					return
				}
				if (selectedRules.length > 0) {
					const payload = createRuleClipboardPayload(selectedRules)
					const serialized = JSON.stringify(payload)
					try {
						clipboard.setData(RULE_CLIPBOARD_MIME, serialized)
						clipboard.setData("text/plain", serialized)
					} catch {
						setClipboardStatus(
							"The rules could not be written to the clipboard.",
						)
						return
					}
					event.preventDefault()
					setClipboardStatus(
						`Copied ${selectedRules.length} rule${selectedRules.length === 1 ? "" : "s"}.`,
					)
					return
				}
				const copied = prepareOutlineClipboardCopy(
					glyph,
					activeMasterId,
					selection,
				)
				if (!copied.ok) {
					setClipboardStatus(copied.error)
					return
				}
				const written = writeOutlineClipboard(clipboard, copied.value.payload)
				if (!written.ok) {
					setClipboardStatus(written.error)
					return
				}
				if (layer !== null) {
					writeVectorClipboard(
						clipboard,
						createFontVectorAdapter(workspace, {
							masterId: activeMasterId,
							glyphId: activeGlyphId,
						}).clipboard(layer, selection),
					)
				}
				event.preventDefault()
				const pointCount = copied.value.selectedPointIds.length
				setClipboardStatus(
					`Copied ${pointCount} outline node${pointCount === 1 ? "" : "s"}.`,
				)
			}}
			onCut={(event) => {
				const editingTextIndex = getEditingTextIndex()
				const activeGlyphId = getActiveGlyphId()
				const glyph = getGlyph()
				const selectedRules = getSelectedRules()
				const rules = getRules()
				const activeMasterId = getActiveMasterId()
				const selection = getSelection()
				const layer = getLayer()

				if (
					editingTextIndex === null ||
					activeGlyphId === null ||
					event.target instanceof HTMLInputElement ||
					event.target instanceof HTMLTextAreaElement ||
					(event.target instanceof HTMLElement &&
						event.target.isContentEditable)
				)
					return
				const clipboard = event.clipboardData
				if (clipboard === null) {
					setClipboardStatus("The system clipboard is unavailable.")
					return
				}
				if (glyph === null) {
					setClipboardStatus("The active glyph is unavailable for cutting.")
					return
				}
				if (selectedRules.length > 0) {
					const selectedIds = new Set(selectedRules.map((rule) => rule.id))
					const payload = createRuleClipboardPayload(selectedRules)
					const serialized = JSON.stringify(payload)
					try {
						clipboard.setData(RULE_CLIPBOARD_MIME, serialized)
						clipboard.setData("text/plain", serialized)
					} catch {
						setClipboardStatus(
							"The rules could not be written to the clipboard.",
						)
						return
					}
					event.preventDefault()
					workspace.font.actions.setGlyphRules({
						glyphId: activeGlyphId,
						rules: rules.filter((rule) => !selectedIds.has(rule.id)),
					})
					setSelectedRuleIds(Object.freeze([]))
					setClipboardStatus(
						`Cut ${selectedRules.length} rule${selectedRules.length === 1 ? "" : "s"}.`,
					)
					return
				}
				const copied = prepareOutlineClipboardCopy(
					glyph,
					activeMasterId,
					selection,
				)
				if (!copied.ok) {
					setClipboardStatus(copied.error)
					return
				}
				const written = writeOutlineClipboard(clipboard, copied.value.payload)
				if (!written.ok) {
					setClipboardStatus(written.error)
					return
				}
				if (layer !== null) {
					writeVectorClipboard(
						clipboard,
						createFontVectorAdapter(workspace, {
							masterId: activeMasterId,
							glyphId: activeGlyphId,
						}).clipboard(layer, selection),
					)
				}
				event.preventDefault()
				applyActiveFontVectorIntent({
					kind: "delete",
					objectIds: [],
					controls: copied.value.selectedPointIds.map((pointId) => ({
						kind: "node",
						objectId: activeGlyphId,
						contourId: "",
						pointId,
					})),
					deletePolicy: "preserve-paths",
				})
				setSelection(Object.freeze([]))
				const pointCount = copied.value.selectedPointIds.length
				setClipboardStatus(
					`Cut ${pointCount} outline node${pointCount === 1 ? "" : "s"}.`,
				)
			}}
			onPaste={(event) => {
				const momentaryPreview = getMomentaryPreview()
				const editingTextIndex = getEditingTextIndex()
				const activeGlyphId = getActiveGlyphId()
				const rules = getRules()
				const activeMasterId = getActiveMasterId()
				const masterIds = getMasterIds()

				if (momentaryPreview) {
					event.preventDefault()
					return
				}
				if (
					editingTextIndex === null ||
					activeGlyphId === null ||
					event.target instanceof HTMLInputElement ||
					event.target instanceof HTMLTextAreaElement ||
					(event.target instanceof HTMLElement &&
						event.target.isContentEditable)
				)
					return
				const clipboard = event.clipboardData
				if (clipboard === null) {
					setClipboardStatus("The system clipboard is unavailable.")
					return
				}
				const vector = readVectorClipboard(clipboard)
				const serialized =
					clipboard.getData(RULE_CLIPBOARD_MIME) ||
					clipboard.getData(OUTLINE_CLIPBOARD_MIME) ||
					clipboard.getData("text/plain")
				if (vector === null && serialized.length === 0) {
					setClipboardStatus(
						"The clipboard does not contain create-font outlines.",
					)
					return
				}
				if (vector === null && serialized.includes('"create-font.rules"')) {
					const parsedRules = parseRuleClipboard(serialized)
					if (!parsedRules.ok) {
						setClipboardStatus(parsedRules.error)
						return
					}
					const additions = pastedRules(parsedRules.value, () => nextRuleId())
					workspace.font.actions.setGlyphRules({
						glyphId: activeGlyphId,
						rules: [...rules, ...additions],
					})
					event.preventDefault()
					setSelection(Object.freeze([]))
					setSelectedRuleIds(Object.freeze(additions.map((rule) => rule.id)))
					setClipboardStatus(
						`Pasted ${additions.length} rule${additions.length === 1 ? "" : "s"}.`,
					)
					return
				}
				const parsed =
					vector === null
						? parseOutlineClipboard(serialized)
						: {
								ok: true as const,
								value: fontOutlineClipboardFromVector(vector, activeMasterId),
							}
				if (!parsed.ok) {
					setClipboardStatus(parsed.error)
					return
				}
				const paste = prepareOutlinePaste(
					parsed.value,
					activeMasterId,
					activeGlyphId,
					[activeMasterId],
					nextClipboardEntityId,
					masterIds,
				)
				if (!paste.ok) {
					setClipboardStatus(paste.error)
					return
				}
				const pasted = createFontVectorAdapter(workspace, {
					masterId: activeMasterId,
					glyphId: activeGlyphId,
				}).paste(paste.value)
				if (!pasted.ok) {
					setClipboardStatus(pasted.error)
					return
				}
				event.preventDefault()
				const activePasteLayer = paste.value.layers.find(
					(layer) => layer.masterId === activeMasterId,
				)
				setSelection(
					outlinePasteSelectionTargets(
						paste.value.selectedPointIds,
						activePasteLayer?.points ?? [],
					),
				)
				setShowNodes(true)
				setClipboardStatus(
					`Pasted ${paste.value.selectedPointIds.length} outline node${paste.value.selectedPointIds.length === 1 ? "" : "s"}.`,
				)
			}}
			onKeyDown={(event) => {
				const momentaryPreview = getMomentaryPreview()
				const pendingRulePoint = getPendingRulePoint()
				const editingTextIndex = getEditingTextIndex()
				const activeTool = getActiveTool()
				const rules = getRules()
				const allPoints = getAllPoints()
				const selection = getSelection()
				const selectedRules = getSelectedRules()
				const selectedPoint = getSelectedPoint()
				const activeGlyphId = getActiveGlyphId()
				const visibleContours = getVisibleContours()

				if (momentaryPreview) {
					event.preventDefault()
					return
				}
				const currentGroupDrag = groupDragRef.current
				if (event.key === "Escape" && cancelCornerProfileDrag()) {
					event.preventDefault()
					return
				}
				if (
					event.key === "Escape" &&
					(cancelPointDrag() || cancelHandleDrag())
				) {
					event.preventDefault()
					return
				}
				if (event.key === "Escape" && currentGroupDrag !== null) {
					event.preventDefault()
					cancelledGroupDrag.current = {
						target: currentGroupDrag.node,
						x: currentGroupDrag.targetX,
						y: currentGroupDrag.targetY,
					}
					restoreCancelledGroupDragTarget(
						cancelledGroupDrag.current,
						currentGroupDrag.node,
					)
					releaseGroupDragCapture(currentGroupDrag)
					directDragPointerRef.current = null
					directDragStartPointerRef.current = null
					directDragCaptureTargetRef.current = null
					currentGroupDrag.node.getLayer()?.batchDraw()
					groupDragRef.current = null
					setTransformPreview(null)
					setDraggedPoint(null)
					setDraggedHandle(null)
					setJoinTarget(null)
					setActiveSnaps([])
					const shared = sharedGestureRef.current
					if (shared?.tool === "select") {
						reduceVectorGesture(
							shared,
							{ type: "pointer-cancel", pointerId: shared.pointerId },
							sharedGesturePolicy,
						)
						sharedGestureRef.current = null
						setSharedGesturePreview(null)
					}
					return
				}
				if (event.key === "Escape" && cancelPointDrag()) {
					event.preventDefault()
					return
				}
				if (event.key === "Escape" && penGestureRef.current !== null) {
					event.preventDefault()
					cancelPenGesture()
					return
				}
				if (event.key === "Escape" && shapeGestureRef.current !== null) {
					event.preventDefault()
					cancelShapeGesture()
					return
				}
				if (event.key === "Escape" && pendingRulePoint !== null) {
					event.preventDefault()
					setPendingRulePoint(null)
					setRuleHoverPoint(null)
					setClipboardStatus("Canceled rule.")
					return
				}
				if (event.key === "Escape" && cancelTransform()) {
					event.preventDefault()
					return
				}
				if (event.key === "Escape" && editingTextIndex !== null) {
					event.preventDefault()
					exitGlyphEdit()
					return
				}
				if (
					event.target instanceof HTMLInputElement ||
					event.target instanceof HTMLTextAreaElement ||
					event.target instanceof HTMLButtonElement
				)
					return
				if (event.isComposing) return
				if (
					editingTextIndex !== null &&
					(event.metaKey || event.ctrlKey) &&
					event.key.toLowerCase() === "a"
				) {
					event.preventDefault()
					if (activeTool === "rule") {
						setSelection(Object.freeze([]))
						setSelectedRuleIds(Object.freeze(rules.map((rule) => rule.id)))
						return
					}
					setSelection(
						Object.freeze(
							allPoints.flatMap((point): EditorSelectionTarget[] => [
								{ kind: "node", pointId: point.pointId },
								...(point.incoming === undefined
									? []
									: [
											{
												kind: "handle" as const,
												pointId: point.pointId,
												handle: "incoming" as const,
											},
										]),
								...(point.outgoing === undefined
									? []
									: [
											{
												kind: "handle" as const,
												pointId: point.pointId,
												handle: "outgoing" as const,
											},
										]),
							]),
						),
					)
					setShowNodes(true)
					return
				}
				if (
					editingTextIndex !== null &&
					(event.key === "Delete" || event.key === "Backspace") &&
					(selection.length > 0 || selectedRules.length > 0)
				) {
					event.preventDefault()
					deleteSelected(event.altKey)
					return
				}
				if (
					editingTextIndex !== null &&
					(event.key === "[" || event.key === "]") &&
					allPoints.length > 0
				) {
					event.preventDefault()
					const currentIndex = allPoints.findIndex(
						(point) => point.pointId === selectedPoint?.pointId,
					)
					const direction = event.key === "]" ? 1 : -1
					const nextIndex =
						currentIndex === -1
							? direction === 1
								? 0
								: allPoints.length - 1
							: (currentIndex + direction + allPoints.length) % allPoints.length
					const nextPoint = allPoints[nextIndex]
					setSelection(
						nextPoint === undefined
							? Object.freeze([])
							: Object.freeze([{ kind: "node", pointId: nextPoint.pointId }]),
					)
					setShowNodes(true)
					return
				}
				if (
					editingTextIndex !== null &&
					event.key === "Enter" &&
					!event.repeat &&
					!event.altKey &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.shiftKey &&
					selection.some((target) => target.kind === "node")
				) {
					event.preventDefault()
					toggleSelectedNodeModes()
					return
				}
				const delta = ARROW_DELTAS[event.key]
				if (
					editingTextIndex === null ||
					activeGlyphId === null ||
					delta === undefined ||
					selection.length === 0
				)
					return
				const multiplier = keyboardStepMultiplier(event, IS_MAC_LIKE)
				const committedPoints =
					workspace.font.silo
						.getState(workspace.ui.activeLayer)
						?.contours.flatMap((contour) => contour.nodes) ?? allPoints
				if (event.altKey) {
					const tangentSelection = selectedTangentSlideConstraint(
						visibleContours,
						selection,
						selectedPoint === undefined
							? undefined
							: tangentDirectionFor(selectedPoint),
					)
					if (tangentSelection !== null) {
						event.preventDefault()
						const constraint = tangentSelection.constraint
						if (constraint === null) return
						rememberTangentDirection(constraint)
						const resolution = resolveTangentSlide(constraint, {
							x: constraint.origin.x + delta[0] * multiplier,
							y: constraint.origin.y + delta[1] * multiplier,
						})
						const point = resolution?.points[0]
						if (resolution !== null && point !== undefined) {
							if (
								point.x !== constraint.origin.x ||
								point.y !== constraint.origin.y
							) {
								commitTangentSlide(resolution)
							}
							return
						}
						return
					}
					const fixedHandlePlan = planSelectedHardNodeNudge(
						committedPoints,
						selection,
						delta[0] * multiplier,
						delta[1] * multiplier,
					)
					if (fixedHandlePlan !== null) {
						event.preventDefault()
						applyActiveFontVectorIntent({
							kind: "transform-controls",
							...fixedHandlePlan,
						})
						return
					}
				}
				const plan = planSelectionNudge(
					committedPoints,
					selection,
					delta[0] * multiplier,
					delta[1] * multiplier,
				)
				if (plan === null) return
				event.preventDefault()
				const currentKeys = new Set(selection.map(selectionKey))
				if (
					plan.selection.length !== currentKeys.size ||
					plan.selection.some(
						(target) => !currentKeys.has(selectionKey(target)),
					)
				) {
					setSelection(plan.selection)
				}
				applyActiveFontVectorIntent({
					kind: "transform-controls",
					...plan.result,
				})
			}}
		>
			<textarea
				ref={(node) => {
					textareaRef.current = node
				}}
				value={getText()}
				disabled={getDisabled()}
				spellcheck={false}
				aria-label="Text canvas contents"
				onKeyDown={(event) => {
					const layout = getLayout()

					if (
						event.altKey &&
						(event.key === "ArrowLeft" || event.key === "ArrowRight")
					) {
						const pair = workspace.font.silo.getState(
							workspace.ui.activeKerningPair,
						)
						if (pair !== null) {
							event.preventDefault()
							const step =
								event.metaKey || event.ctrlKey ? 100 : event.shiftKey ? 10 : 1
							workspace.actions.setActiveKerning(
								(pair.value ?? 0) + (event.key === "ArrowLeft" ? -step : step),
							)
							return
						}
					}
					if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
						if (
							event.key !== "Shift" &&
							event.key !== "Control" &&
							event.key !== "Alt" &&
							event.key !== "Meta"
						) {
							preferredCaretXRef.current = null
						}
						return
					}
					if (event.metaKey || event.ctrlKey || event.altKey) {
						preferredCaretXRef.current = null
						return
					}
					const movement = moveTextareaSelectionVertically(
						event.currentTarget,
						layout.carets,
						event.key === "ArrowUp" ? -1 : 1,
						{
							extend: event.shiftKey,
							preferredX: preferredCaretXRef.current,
						},
					)
					if (movement === null) return
					event.preventDefault()
					preferredCaretXRef.current = movement.preferredX
					event.currentTarget.setSelectionRange(
						movement.selectionStart,
						movement.selectionEnd,
						movement.selectionDirection,
					)
					setCaretIndex(movement.focus)
					setTextSelectionRange(
						Object.freeze({
							selectionStart: movement.selectionStart,
							selectionEnd: movement.selectionEnd,
							selectionDirection: movement.selectionDirection,
						}),
					)
					setTextSelectionCollapsed(
						movement.selectionStart === movement.selectionEnd,
					)
				}}
				onInput={(event) => {
					const textarea = event.currentTarget
					const range = normalizedTextareaSelection(textarea)
					preferredCaretXRef.current = null
					setText(textarea.value)
					setCaretIndex(activeTextareaSelectionIndex(textarea))
					setTextSelectionRange(range)
					setTextSelectionCollapsed(range.selectionStart === range.selectionEnd)
				}}
				onSelect={(event) => {
					const textarea = event.currentTarget
					const range = normalizedTextareaSelection(textarea)
					setCaretIndex(activeTextareaSelectionIndex(textarea))
					setTextSelectionRange(range)
					setTextSelectionCollapsed(range.selectionStart === range.selectionEnd)
				}}
				onFocus={() => setTextareaFocused(true)}
				onBlur={() => setTextareaFocused(false)}
			/>
			<canvas-surface
				ref={surfaceRef}
				data-tool={getActiveTool()}
				data-editing={getEditingTextIndex() === null ? "false" : "true"}
				style={styleString({
					cursor: getTransformCursor() ?? canvasToolCursor(getActiveTool()),
				})}
			>
				<Stage
					width={getSize().width}
					height={getSize().height}
					onPointerDown={(event: KonvaEventObject<PointerEvent>) => {
						const momentaryPreview = getMomentaryPreview()
						const activeTool = getActiveTool()
						const activeShapeKind = getActiveShapeKind()

						if (momentaryPreview) return
						if (activeTool === "rule") {
							plotRulePoint(event)
							return
						}
						if (activeShapeKind !== null) beginShapeGesture(event)
					}}
					onClick={selectNearestCanvasControl}
					onTap={selectNearestCanvasControl}
					onDblClick={activateNearestCanvasDoubleClick}
					onDblTap={activateNearestCanvasDoubleClick}
					onWheel={(event: KonvaEventObject<WheelEvent>) => {
						event.evt.preventDefault()
						const pointer = event.target.getStage()?.getPointerPosition()
						if (pointer === null || pointer === undefined) return
						setView((current) =>
							reduceCanvasWheel(current, event.evt, pointer, {
								baseScale: BASE_CANVAS_SCALE,
								minZoom: MIN_CANVAS_ZOOM,
								maxZoom: MAX_CANVAS_ZOOM,
							}),
						)
					}}
					onMouseDown={(event: KonvaEventObject<MouseEvent>) => {
						const momentaryPreview = getMomentaryPreview()
						const editingTextIndex = getEditingTextIndex()
						const activeTool = getActiveTool()
						const activeShapeKind = getActiveShapeKind()
						const layout = getLayout()
						const view = getView()
						const worldScale = getWorldScale()

						if (momentaryPreview) return
						if (editingTextIndex !== null) {
							if (activeTool === "pen" || activeShapeKind !== null) return
							if (!canStartBoxSelectionOn(event.target.name())) return
							const point = pointerInEditingGlyph(event)
							if (point === null) return
							const transition = reduceVectorGesture(
								null,
								{
									type: "pointer-down",
									tool: "select",
									pointerId: -1,
									pointer: sharedMousePointer(event, point),
									targetId: null,
								},
								sharedGesturePolicy,
							)
							sharedGestureRef.current = transition.state
							setSharedGesturePreview(transition.preview)
							selectionBoxRef.current = {
								startX: point.x,
								startY: point.y,
								endX: point.x,
								endY: point.y,
								mode: marqueeSelectionMode(event.evt),
							}
							return
						}
						if (event.target.name() !== "canvas-background") return
						const pointer = event.target.getStage()?.getPointerPosition()
						if (pointer === null || pointer === undefined) return
						focusTypingAt(
							nearestCaretIndex(
								layout.carets,
								(pointer.x - view.x) / worldScale,
								(pointer.y - view.y) / worldScale,
							),
						)
					}}
					onMouseMove={(event: KonvaEventObject<MouseEvent>) => {
						const momentaryPreview = getMomentaryPreview()
						const editingTextIndex = getEditingTextIndex()
						const activeTool = getActiveTool()
						const activeShapeKind = getActiveShapeKind()
						const selectionBox = selectionBoxRef.current

						if (momentaryPreview) return
						if (
							editingTextIndex !== null &&
							(activeTool === "pen" || activeShapeKind !== null)
						)
							return
						if (selectionBox === null) return
						const point = pointerInEditingGlyph(event)
						if (point === null) return
						const shared = sharedGestureRef.current
						if (shared?.tool === "select") {
							const transition = reduceVectorGesture(
								shared,
								{
									type: "pointer-move",
									pointerId: -1,
									pointer: sharedMousePointer(event, point),
								},
								sharedGesturePolicy,
							)
							sharedGestureRef.current = transition.state
							setSharedGesturePreview(transition.preview)
						}
						selectionBoxRef.current = {
							...selectionBox,
							endX: point.x,
							endY: point.y,
						}
					}}
					onMouseLeave={() => {
						const activeTool = getActiveTool()
						const activeShapeKind = getActiveShapeKind()
						const selectionBox = selectionBoxRef.current

						if (activeTool === "pen" && penGestureRef.current === null)
							clearPenHoverPreview()
						if (activeShapeKind !== null && shapeGestureRef.current === null)
							clearShapeHoverGuides()
						if (activeTool === "rule") setRuleHoverPoint(null)
						const shared = sharedGestureRef.current
						if (selectionBox !== null && shared?.tool === "select") {
							reduceVectorGesture(
								shared,
								{ type: "pointer-cancel", pointerId: -1 },
								sharedGesturePolicy,
							)
							sharedGestureRef.current = null
							setSharedGesturePreview(null)
							selectionBoxRef.current = null
						}
					}}
					onPointerMove={(event: KonvaEventObject<PointerEvent>) => {
						const momentaryPreview = getMomentaryPreview()
						const editingTextIndex = getEditingTextIndex()
						const activeTool = getActiveTool()
						const activeShapeKind = getActiveShapeKind()

						if (momentaryPreview) return
						if (editingTextIndex !== null && activeTool === "pen")
							updatePenPointer(event)
						else if (editingTextIndex !== null && activeShapeKind !== null)
							updateShapePointer(event)
						else if (editingTextIndex !== null && activeTool === "rule")
							updateRuleHover(event)
					}}
					onPointerUp={(event: KonvaEventObject<PointerEvent>) => {
						const momentaryPreview = getMomentaryPreview()
						const activeTool = getActiveTool()
						const activeShapeKind = getActiveShapeKind()

						if (momentaryPreview) return
						if (activeTool === "pen") finishPenGesture(event)
						else if (activeShapeKind !== null) finishShapeGesture(event)
					}}
					onPointerCancel={(event: KonvaEventObject<PointerEvent>) => {
						if (penGestureRef.current?.pointerId === event.evt.pointerId)
							cancelPenGesture()
						if (shapeGestureRef.current?.pointerId === event.evt.pointerId)
							cancelShapeGesture()
						cancelTransform()
						cancelDirectDrag(event.evt.pointerId)
						cancelCornerProfileDrag()
					}}
					onLostPointerCapture={(event: KonvaEventObject<PointerEvent>) => {
						if (penGestureRef.current?.pointerId === event.evt.pointerId)
							cancelPenGesture()
						if (shapeGestureRef.current?.pointerId === event.evt.pointerId)
							cancelShapeGesture()
						cancelTransform()
						cancelDirectDrag(event.evt.pointerId)
						cancelCornerProfileDrag()
					}}
					onMouseUp={() => {
						const momentaryPreview = getMomentaryPreview()
						const selectionBox = selectionBoxRef.current

						if (momentaryPreview) return
						if (selectionBox === null) return
						const shared = sharedGestureRef.current
						if (shared?.tool === "select") {
							const transition = reduceVectorGesture(
								shared,
								{
									type: "pointer-up",
									pointerId: -1,
									pointer: {
										world: {
											x: selectionBox.endX,
											y: selectionBox.endY,
										},
										rawWorld: {
											x: selectionBox.endX,
											y: selectionBox.endY,
										},
										screen: shared.currentScreen,
										modifiers: shared.modifiers,
										snaps: [],
									},
								},
								sharedGesturePolicy,
							)
							if (transition.intent?.kind !== "select-marquee") return
						}
						const boxed = targetsInside(selectionBox)
						setSelection((current) =>
							combineMarqueeSelection(current, boxed, selectionBox.mode),
						)
						selectionBoxRef.current = null
						sharedGestureRef.current = null
						setSharedGesturePreview(null)
					}}
					onTouchStart={(event: KonvaEventObject<TouchEvent>) => {
						const momentaryPreview = getMomentaryPreview()
						const editingTextIndex = getEditingTextIndex()

						if (momentaryPreview) return
						if (
							editingTextIndex !== null &&
							event.target.name() === "canvas-background"
						)
							setSelection(Object.freeze([]))
					}}
				>
					<Layer>
						<Rect
							name="canvas-background"
							width={getSize().width}
							height={getSize().height}
							fill={getPalette().surface}
							onPointerDown={(event: KonvaEventObject<PointerEvent>) => {
								const momentaryPreview = getMomentaryPreview()
								const editingTextIndex = getEditingTextIndex()
								const activeTool = getActiveTool()

								if (momentaryPreview) return
								if (editingTextIndex !== null && activeTool === "rule") {
									plotRulePoint(event)
									return
								}
								if (editingTextIndex === null || activeTool !== "pen") return
								if (penPointerAction("background") === "place")
									beginPenGesture(event)
							}}
						/>
						<Group
							x={getView().x}
							y={getView().y}
							scaleX={getWorldScale()}
							scaleY={getWorldScale()}
						>
							{getEditingTextIndex() === null
								? getSelectionRects().map((selectionRect, index) => (
										<Rect
											key={`typing-selection:${index}`}
											name="typing-selection"
											x={selectionRect.x}
											y={selectionRect.y}
											width={selectionRect.width}
											height={selectionRect.height}
											fill={getPalette().accent}
											opacity={getTextareaFocused() ? 0.3 : 0.18}
											listening={false}
										/>
									))
								: null}
							{getLayout().glyphs.map((position) => (
								<TypedGlyph
									key={`glyph:${position.item.textStart}`}
									canvas={canvas}
									position={position}
								/>
							))}
							{(() => {
								const editingTextIndex = getEditingTextIndex()
								const caret = getCaret()
								const metrics = getMetrics()
								const palette = getPalette()
								const inverseScale = getInverseScale()

								return editingTextIndex === null && caret !== undefined ? (
									<Line
										points={[
											caret.x,
											caret.baseline - metrics.ascender,
											caret.x,
											caret.baseline - metrics.descender,
										]}
										stroke={palette.accent}
										strokeWidth={2 * inverseScale}
										listening={false}
									/>
								) : null
							})()}
							{(() => {
								const editingPosition = getEditingPosition()
								const layer = getLayer()
								const momentaryPreview = getMomentaryPreview()
								const combinedPreview = getCombinedPreview()
								const palette = getPalette()
								const contourPaintPaths = getContourPaintPaths()
								const inverseScale = getInverseScale()

								return editingPosition === undefined ||
									layer === null ||
									!momentaryPreview ? null : (
									<Group
										x={editingPosition.x}
										y={editingPosition.baseline}
										scaleY={-1}
									>
										<Path
											name="momentary-glyph-preview"
											data={combinedPreview.path}
											fill={palette.previewInk}
											listening={false}
										/>
										<Path
											name="momentary-open-contour-stroke"
											data={contourPaintPaths.openPath}
											fillEnabled={false}
											stroke={palette.outline}
											strokeWidth={1.25 * inverseScale}
											listening={false}
										/>
									</Group>
								)
							})()}
							{getEditingPosition() === undefined ||
							getLayer() === null ||
							getMomentaryPreview() ? null : (
								<GlyphEditLayer canvas={canvas} />
							)}
						</Group>
					</Layer>
				</Stage>
			</canvas-surface>
			{getActiveTool() !== "select" || getSelectedCornerControls().length === 0
				? null
				: (() => {
						const selectedCornerControls = getSelectedCornerControls()

						const first = selectedCornerControls[0]!.point.corner
						const profile = first?.profile ?? "sharp"
						const amount = first?.amount ?? 0
						return (
							<fieldset
								aria-label={`Corner profile controls for ${selectedCornerControls.length} selected corner${selectedCornerControls.length === 1 ? "" : "s"}`}
								data-corner-profile-controls="true"
							>
								<legend>Corner profile</legend>
								<label>
									Profile
									<select
										aria-label="Corner profile"
										value={profile}
										onChange={(event) => {
											const next = event.currentTarget.value as
												| "sharp"
												| "circular"
												| "squircle"
											setSelectedFontCornerProfiles(
												next,
												amount > 0 ? amount : 12,
											)
										}}
									>
										<option value="sharp" selected={profile === "sharp"}>
											Sharp / right angle
										</option>
										<option value="circular" selected={profile === "circular"}>
											Circular
										</option>
										<option value="squircle" selected={profile === "squircle"}>
											Squircle
										</option>
									</select>
								</label>
								<label>
									Amount
									<input
										type="number"
										aria-label="Corner amount in local geometry units"
										min={0}
										step={1}
										value={amount}
										disabled={profile === "sharp"}
										onInput={(event) =>
											setSelectedFontCornerProfiles(
												profile,
												event.currentTarget.valueAsNumber,
											)
										}
									/>
								</label>
							</fieldset>
						)
					})()}
			{getActiveTool() === "transform" && getHasRotationAffordance() ? (
				<span
					className="sr-only"
					tabIndex={0}
					aria-label={`Rotation handle. Drag the circular handle above the selection to rotate around its center. Hold Shift to snap to ${TRANSFORM_ROTATION_SNAP_DEGREES} degree increments.`}
				>
					Rotation handle
				</span>
			) : null}
			{getRuleMeasurements().map(({ rule, measurement }, ruleIndex) => (
				<span
					key={`accessible:${rule.id}`}
					className="sr-only"
					data-rule-summary={rule.id}
				>
					Rule {ruleIndex + 1}, A {rule.a.x.toFixed(1)}, {rule.a.y.toFixed(1)}{" "}
					to B {rule.b.x.toFixed(1)}, {rule.b.y.toFixed(1)}.
					{getShowMeasures()
						? ` Measures: ${measurement.measures.map((measure) => `${measure.label} units`).join(", ") || "none"}.`
						: " Measures hidden."}
				</span>
			))}
			<p id="canvas-instructions">
				Type and add line breaks normally. Scroll to pan; use Command, Control,
				Option, or Alt with the wheel to zoom. Double-click a glyph to edit its
				outline. Double-click an outline segment to select its path; use the
				Knife Tool to break a path at a clicked point, or use the Pen Tool on a
				segment to insert a point, or Option/Alt-click a straight segment to add
				curve handles. Click with the Pen for a corner or press and drag for
				opposite Bézier handles. Drag one loose endpoint onto another path's
				loose endpoint to join them. Hold Shift to constrain node drags, Pen
				placement, or Pen and Select handles; click or drag a loose endpoint to
				resume its path, and Option/Alt-drag to break its tangent. Hold E for a
				clean glyph preview. Use Rect or Ellipse to drag a complete shape, and
				hold Shift for a square or circle. In the Transform tool, drag the
				circular rotation handle above the selection to rotate around its
				center; hold Shift to snap to {TRANSFORM_ROTATION_SNAP_DEGREES} degree
				increments. Press Escape to cancel a Pen or shape gesture, return to
				typing, or cancel a transform. Drag an empty area to box-select
				controls; hold Command or Control to add, or Shift to subtract
				(including when combined with Command or Control). Press Command or
				Control+A to select all, Shift+A to align, and Delete to remove the
				selection. Arrow keys nudge selected nodes and handles; Shift uses 10
				units and Command or Control uses 100. Option or Alt-drag or nudge one
				soft node to slide it between its fixed handles, or one hard node to
				move it without moving its handles. Use Command or Control+C, X, and V
				to copy, cut, and paste outline selections. Hold Option or Alt while
				deleting nodes to break paths open, or while deleting a handle to remove
				its adjoining segment. Use the Rule tool to click points A and B; rules
				persist with the glyph and can be selected, copied, cut, pasted,
				deleted, undone, and redone. Before plotting A, its hover preview snaps
				independently to nearby node x and y coordinates. After plotting A, move
				the pointer to preview the rule and its measures with the same free
				node-space snapping; hold Shift to constrain the rule to{" "}
				{RULE_ANGLE_SNAP_DEGREES} degree increments instead. Click a completed
				rule line with the Rule tool to select it, then press Delete to remove
				it. The View Measures control hides derived intersections and
				one-decimal labels without hiding rules.
			</p>
			<output role="status" aria-live="polite">
				{getStatusMessage()}
			</output>
		</glyph-canvas>
	)
}

/* eslint-disable lasertag/render-tag-with-own-name -- The components below return Konva scene nodes, not DOM custom elements. */
/** One glyph of the typed text, drawn at its layout position. */
function TypedGlyph(props: {
	key: string
	canvas: GlyphCanvasModel
	position: ReturnType<typeof layoutTextRun>["glyphs"][number]
}): Children {
	const {
		beginPenGesture,
		enterGlyphEdit,
		focusTypingAt,
		getActiveTool,
		getEditingTextIndex,
		getInverseScale,
		getMetrics,
		getPalette,
		getView,
		getWorldScale,
	} = props.canvas
	const getIsEditing = () => {
		const position = props.position
		const editingTextIndex = getEditingTextIndex()
		return position.item.textStart === editingTextIndex
	}
	const getTypingFillPath = () => {
		const position = props.position
		return position.item.glyph === null
			? (position.item.sourcePreview?.path ?? "")
			: contoursToPath(position.item.glyph.contours)
	}
	const getTypingOpenPath = () => {
		const position = props.position
		return position.item.sourcePreview?.openPath ?? ""
	}
	const placeCaret = (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	): void => {
		const editingTextIndex = getEditingTextIndex()
		const view = getView()
		const worldScale = getWorldScale()
		const position = props.position

		if (editingTextIndex !== null) return
		const pointer = event.target.getStage()?.getPointerPosition()
		if (pointer === null || pointer === undefined) return
		const worldX = (pointer.x - view.x) / worldScale
		focusTypingAt(
			worldX < position.x + position.advance / 2
				? position.item.textStart
				: position.item.textEnd,
		)
	}
	return (
		<Group x={props.position.x} y={props.position.baseline} scaleY={-1}>
			{getIsEditing() ? null : (
				<>
					<Path
						name="typing-glyph-fill"
						data={getTypingFillPath()}
						fill={getPalette().previewInk}
						opacity={getEditingTextIndex() === null ? 1 : 0.42}
						listening={false}
					/>
					<Path
						name="typing-open-contour-stroke"
						data={getTypingOpenPath()}
						fillEnabled={false}
						stroke={getPalette().outline}
						strokeWidth={1.25 * getInverseScale()}
						opacity={getEditingTextIndex() === null ? 1 : 0.42}
						listening={false}
					/>
				</>
			)}
			{getIsEditing() ? null : (
				<Rect
					name="typed-glyph"
					y={getMetrics().descender}
					width={props.position.advance}
					height={getMetrics().ascender - getMetrics().descender}
					fill="rgb(0 0 0 / 0.001)"
					onPointerDown={(event: KonvaEventObject<PointerEvent>) => {
						const editingTextIndex = getEditingTextIndex()
						const activeTool = getActiveTool()

						if (
							editingTextIndex !== null &&
							activeTool === "pen" &&
							penPointerAction("typed-glyph") === "place"
						)
							beginPenGesture(event)
					}}
					onMouseDown={placeCaret}
					onTouchStart={placeCaret}
					onDblClick={() =>
						enterGlyphEdit(
							props.position.item.textStart,
							props.position.item.glyphId,
						)
					}
					onDblTap={() =>
						enterGlyphEdit(
							props.position.item.textStart,
							props.position.item.glyphId,
						)
					}
				/>
			)}
		</Group>
	)
}

/** Guides, previews, and controls of the glyph being edited, in glyph units. */
function GlyphEditLayer(props: { canvas: GlyphCanvasModel }): Children {
	const canvas = props.canvas
	const {
		beginTransform,
		commitTransform,
		fontTransformHandle,
		getActiveCompatibilityPoints,
		getActiveSnapGuideExtent,
		getActiveTool,
		getAdvanceWidth,
		getClosedFontVectorObject,
		getCombinedPreview,
		getComparisonCompatibilityPoints,
		getComparisonContours,
		getCompatibility,
		getCompatibilityGhostOffset,
		getCompatibilityTraceStyle,
		getContourPaintPaths,
		getCurvatureComb,
		getCurvatureOpacity,
		getDebugControlRegions,
		getDiffBaselineContours,
		getDiffGhostOffset,
		getDiffTargetContours,
		getDiffView,
		getEditingPosition,
		getGroupedMetricLines,
		getHandleConstraintGuide,
		getHasRotationAffordance,
		getIncompatibleActivePaths,
		getIncompatibleComparisonPaths,
		getInitialRuleResolution,
		getInverseScale,
		getJoinTarget,
		getMetricGuides,
		getMetrics,
		getOpenFontVectorObject,
		getOvershootBandSegments,
		getPalette,
		getPenAnchor,
		getPenCandidateNode,
		getPenHandles,
		getPenPendingPath,
		getPendingRulePoint,
		getPendingRulePreview,
		getRotationAngleDegrees,
		getRotationHandlePosition,
		getRuleExtent,
		getRules,
		getSharedGesturePreview,
		getSharedVisibleSnapGuides,
		getShowMeasures,
		getShowNodes,
		getTangentGuide,
		getTransformBounds,
		getVersionControl,
		getVisibleContourIds,
		getVisibleContours,
		getVisibleSnaps,
		getVisualDebug,
		previewTransformDrag,
		setTransformCursor,
		sharedGestureRef,
		transformDragRef,
	} = canvas
	return (
		<Group
			x={getEditingPosition()?.x ?? 0}
			y={getEditingPosition()?.baseline ?? 0}
			scaleY={-1}
		>
			{getRules().map((rule) => (
				<GlyphRule key={rule.id} canvas={canvas} />
			))}
			{(() => {
				const initialRuleResolution = getInitialRuleResolution()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return initialRuleResolution === null ? null : (
					<Circle
						name="rule-hover-point-a"
						x={initialRuleResolution.x}
						y={initialRuleResolution.y}
						radius={5 * inverseScale}
						fill={palette.surface}
						stroke={palette.accent}
						strokeWidth={1.5 * inverseScale}
						opacity={0.85}
						listening={false}
					/>
				)
			})()}
			{(() => {
				const pendingRulePreview = getPendingRulePreview()
				const ruleExtent = getRuleExtent()
				const palette = getPalette()
				const inverseScale = getInverseScale()
				const showMeasures = getShowMeasures()

				return pendingRulePreview === null ? null : (
					<Group name="rule-hover-preview" listening={false}>
						<Line
							name="rule-hover-preview-line"
							points={[
								...ruleViewportEndpoints(pendingRulePreview.rule, ruleExtent),
							]}
							stroke={palette.accent}
							strokeWidth={1.5 * inverseScale}
							dash={[8 * inverseScale, 5 * inverseScale]}
							opacity={0.72}
						/>
						{showMeasures
							? pendingRulePreview.measurement.measures.map(
									(measure, index) => (
										<Group
											key={`pending-rule:measure:${index}`}
											listening={false}
										>
											<Line
												name="rule-hover-measure"
												points={[
													measure.from.x,
													measure.from.y,
													measure.to.x,
													measure.to.y,
												]}
												stroke={palette.guideStrong}
												strokeWidth={3 * inverseScale}
												opacity={0.6}
											/>
											<Text
												name="rule-hover-measure-label"
												x={(measure.from.x + measure.to.x) / 2}
												y={(measure.from.y + measure.to.y) / 2}
												offsetX={measure.label.length * 3 * inverseScale}
												offsetY={-6 * inverseScale}
												scaleY={-1}
												text={measure.label}
												fontSize={11 * inverseScale}
												fill={palette.guideStrong}
												opacity={0.75}
											/>
										</Group>
									),
								)
							: null}
						{showMeasures
							? pendingRulePreview.measurement.events.map((event, index) => (
									<Circle
										key={`pending-rule:event:${index}`}
										name={`rule-hover-${event.kind}`}
										x={event.x}
										y={event.y}
										radius={3.5 * inverseScale}
										fill={
											event.kind === "entry" ? palette.accent : palette.surface
										}
										stroke={palette.accent}
										strokeWidth={inverseScale}
										opacity={0.72}
									/>
								))
							: null}
						<Circle
							name="rule-hover-point-b"
							x={pendingRulePreview.rule.b.x}
							y={pendingRulePreview.rule.b.y}
							radius={5 * inverseScale}
							fill={palette.accent}
							stroke={palette.surface}
							strokeWidth={inverseScale}
						/>
					</Group>
				)
			})()}
			{(() => {
				const pendingRulePoint = getPendingRulePoint()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return pendingRulePoint === null ? null : (
					<Circle
						name="rule-pending-point-a"
						x={pendingRulePoint.x}
						y={pendingRulePoint.y}
						radius={5 * inverseScale}
						fill={palette.surface}
						stroke={palette.accent}
						strokeWidth={1.5 * inverseScale}
						listening={false}
					/>
				)
			})()}
			{getOvershootBandSegments().map((segment) => {
				const advanceWidth = getAdvanceWidth()
				const palette = getPalette()

				const metricIds = segment.lines.map((line) => line.id)
				return (
					<Rect
						key={`overshoot-band:${segment.minY}:${segment.maxY}:${metricIds.join(":")}`}
						name={`overshoot-band ${metricIds.map((id) => `overshoot-${id}`).join(" ")}`}
						x={-200}
						y={segment.minY}
						width={advanceWidth + 400}
						height={segment.maxY - segment.minY}
						fill={palette.accent}
						opacity={0.09}
						listening={false}
					/>
				)
			})}
			{getMetricGuides().flatMap((guide) =>
				guide.kind === "band"
					? [
							<Group key={`metric-band:${guide.id}`}>
								<Rect
									x={-200}
									y={guide.minY}
									width={getAdvanceWidth() + 400}
									height={Math.max(guide.maxY - guide.minY, getInverseScale())}
									fill={getPalette().guideSoft}
									opacity={0.12}
									listening={false}
								/>
								<Text
									x={getAdvanceWidth() + 12 * getInverseScale()}
									y={guide.maxY - 4 * getInverseScale()}
									scaleY={-1}
									text={guide.label}
									fontSize={9 * getInverseScale()}
									fill={getPalette().guideStrong}
									listening={false}
								/>
							</Group>,
						]
					: [],
			)}
			{getGroupedMetricLines().map(({ y, lines }) => {
				const advanceWidth = getAdvanceWidth()
				const palette = getPalette()
				const inverseScale = getInverseScale()

				const isBaseline = lines.some((line) => line.id === "baseline")
				const isPrimary = lines.some(
					(line) => line.id === "capHeight" || line.id === "xHeight",
				)
				return (
					<Group key={`metric-lines:${y}`}>
						<Line
							points={[-200, y, advanceWidth + 200, y]}
							stroke={
								isBaseline
									? palette.guideStrong
									: isPrimary
										? palette.guideMid
										: palette.guideSoft
							}
							strokeWidth={(isBaseline ? 1.2 : 1) * inverseScale}
							{...(isBaseline || isPrimary
								? {}
								: { dash: [5 * inverseScale, 4 * inverseScale] })}
							listening={false}
						/>
						<Text
							x={-195}
							y={y - 4 * inverseScale}
							scaleY={-1}
							text={lines.map((line) => line.label).join(" · ")}
							fontSize={10 * inverseScale}
							fill={palette.guideStrong}
							listening={false}
						/>
					</Group>
				)
			})}
			{[0, getAdvanceWidth()].map((x) => (
				<Line
					key={`vertical-guide:${x}`}
					points={[x, getMetrics().descender, x, getMetrics().ascender]}
					stroke={getPalette().guideSoft}
					strokeWidth={getInverseScale()}
					listening={false}
				/>
			))}
			{(() => {
				const handleConstraintGuide = getHandleConstraintGuide()
				const activeSnapGuideExtent = getActiveSnapGuideExtent()
				const palette = getPalette()
				const inverseScale = getInverseScale()

				return handleConstraintGuide === null ? null : (
					<Line
						name="handle-constraint-guide"
						points={(() => {
							const length = Math.hypot(
								handleConstraintGuide.vector.x,
								handleConstraintGuide.vector.y,
							)
							return [
								handleConstraintGuide.x,
								handleConstraintGuide.y,
								handleConstraintGuide.x +
									(handleConstraintGuide.vector.x / length) *
										activeSnapGuideExtent,
								handleConstraintGuide.y +
									(handleConstraintGuide.vector.y / length) *
										activeSnapGuideExtent,
							]
						})()}
						stroke={palette.accent}
						strokeWidth={1.5 * inverseScale}
						dash={[7 * inverseScale, 4 * inverseScale]}
						listening={false}
					/>
				)
			})()}
			{(() => {
				const tangentGuide = getTangentGuide()
				const activeSnapGuideExtent = getActiveSnapGuideExtent()
				const palette = getPalette()
				const inverseScale = getInverseScale()

				return tangentGuide === null ? null : (
					<Line
						name="tangent-slide-guide"
						points={(() => {
							if (tangentGuide.end !== null) {
								return [
									tangentGuide.start.x,
									tangentGuide.start.y,
									tangentGuide.end.x,
									tangentGuide.end.y,
								]
							}
							const direction = tangentGuide.direction
							if (direction === null) return []
							const length = Math.hypot(direction.x, direction.y)
							return [
								tangentGuide.start.x,
								tangentGuide.start.y,
								tangentGuide.start.x +
									(direction.x / length) * activeSnapGuideExtent,
								tangentGuide.start.y +
									(direction.y / length) * activeSnapGuideExtent,
							]
						})()}
						stroke={palette.accent}
						strokeWidth={1.5 * inverseScale}
						dash={[7 * inverseScale, 4 * inverseScale]}
						listening={false}
					/>
				)
			})()}
			<VectorSnapGuides
				guides={getSharedVisibleSnapGuides()}
				inverseScale={getInverseScale()}
				color={getPalette().accent}
			/>
			{getVisibleSnaps().map((snap) => {
				const inverseScale = getInverseScale()
				const metrics = getMetrics()
				const palette = getPalette()

				const anchorLabel =
					snap.axis === "projection" || snap.anchor === undefined
						? snap.label
						: `Group ${
								snap.axis === "x"
									? snap.anchor === "min"
										? "left"
										: snap.anchor === "max"
											? "right"
											: "center"
									: snap.anchor === "min"
										? "bottom"
										: snap.anchor === "max"
											? "top"
											: "center"
							} → ${snap.label}`
				return (
					<Group
						key={`active-snap:${snap.axis}:${snap.kind}:${snap.id}`}
						name={`active-snap-label active-snap-label-${snap.axis}`}
					>
						<Text
							x={
								snap.axis === "projection"
									? snap.origin.x + 5 * inverseScale
									: snap.axis === "x"
										? snap.value + 5 * inverseScale
										: -195
							}
							y={
								snap.axis === "projection"
									? snap.origin.y + 5 * inverseScale
									: snap.axis === "x"
										? metrics.ascender + metrics.lineGap + 10 * inverseScale
										: snap.value + 5 * inverseScale
							}
							scaleY={-1}
							text={anchorLabel}
							fontSize={10 * inverseScale}
							fill={palette.accent}
							listening={false}
						/>
					</Group>
				)
			})}
			{!getDiffView() ? null : (
				<Group name="version-control-diff" listening={false}>
					<Group x={getDiffGhostOffset().x} y={getDiffGhostOffset().y}>
						{getDiffBaselineContours().map((contour) => (
							<Path
								key={`diff-baseline:${contour.id}`}
								name="diff-baseline-path"
								data={editorContourToPath(contour.nodes, contour.closed)}
								fill="#c43d4d"
								fillEnabled={contour.closed}
								opacity={0.16}
								stroke="#c43d4d"
								strokeWidth={1.75 * getInverseScale()}
								dash={[6 * getInverseScale(), 4 * getInverseScale()]}
							/>
						))}
						<Text
							x={0}
							y={getMetrics().ascender + 18 * getInverseScale()}
							scaleY={-1}
							text={`Reference · ${getVersionControl()?.comparison?.base.label ?? "ref"}`}
							fontSize={10 * getInverseScale()}
							fill="#c43d4d"
						/>
					</Group>
					{getDiffTargetContours().map((contour) => (
						<Path
							key={`diff-current:${contour.id}`}
							name="diff-current-path"
							data={editorContourToPath(contour.nodes, contour.closed)}
							fill="#16834b"
							fillEnabled={contour.closed}
							opacity={0.08}
							stroke="#16834b"
							strokeWidth={1.5 * getInverseScale()}
						/>
					))}
				</Group>
			)}
			{!getVisualDebug().compatibility || getCompatibility() === null
				? null
				: (() => {
						const compatibility = getCompatibility()
						const comparisonContours = getComparisonContours()
						const compatibilityGhostOffset = getCompatibilityGhostOffset()
						const incompatibleComparisonPaths = getIncompatibleComparisonPaths()
						const inverseScale = getInverseScale()
						const comparisonCompatibilityPoints =
							getComparisonCompatibilityPoints()
						const activeCompatibilityPoints = getActiveCompatibilityPoints()
						const palette = getPalette()
						const compatibilityTraceStyle = getCompatibilityTraceStyle()
						const visibleContours = getVisibleContours()
						const incompatibleActivePaths = getIncompatibleActivePaths()

						if (compatibility === null) return null
						return (
							<Group name="master-compatibility" listening={false}>
								{comparisonContours.map((contour, pathIndex) => (
									<Path
										key={`compatibility-ghost:${contour.id}`}
										name="compatibility-ghost-path"
										x={compatibilityGhostOffset.x}
										y={compatibilityGhostOffset.y}
										data={editorContourToPath(contour.nodes, contour.closed)}
										fill={compatibilityPathColor(pathIndex)}
										fillEnabled={contour.closed}
										opacity={0.24}
										stroke={
											incompatibleComparisonPaths.has(pathIndex)
												? "#ef4444"
												: compatibilityPathColor(pathIndex)
										}
										strokeWidth={
											(incompatibleComparisonPaths.has(pathIndex) ? 3 : 1.5) *
											inverseScale
										}
										dash={[5 * inverseScale, 4 * inverseScale]}
									/>
								))}
								{compatibility.paths.flatMap((path) =>
									path.nodes.map((node) => {
										const reference = comparisonCompatibilityPoints.get(
											node.referencePointId,
										)
										const active = activeCompatibilityPoints.get(
											node.comparisonPointId,
										)
										if (reference === undefined || active === undefined)
											return null
										const points = [
											reference.x + compatibilityGhostOffset.x,
											reference.y + compatibilityGhostOffset.y,
											active.x,
											active.y,
										]
										return (
											<Group
												key={`compatibility-map:${path.pathIndex}:${node.nodeIndex}`}
												name="compatibility-node-trace"
											>
												<Line
													name="compatibility-node-mapping-halo"
													points={points}
													stroke={palette.surface}
													strokeWidth={compatibilityTraceStyle.haloWidth}
													dash={compatibilityTraceStyle.dash}
													lineCap="round"
													opacity={0.95}
												/>
												<Line
													name="compatibility-node-mapping"
													points={points}
													stroke={compatibilityPathColor(path.pathIndex)}
													strokeWidth={compatibilityTraceStyle.strokeWidth}
													dash={compatibilityTraceStyle.dash}
													lineCap="round"
													opacity={0.95}
												/>
											</Group>
										)
									}),
								)}
								{visibleContours.map((contour, pathIndex) => (
									<Path
										key={`compatibility-active:${contour.id}`}
										name="compatibility-active-path"
										data={editorContourToPath(contour.nodes, contour.closed)}
										fill={compatibilityPathColor(pathIndex)}
										fillEnabled={contour.closed}
										opacity={0.2}
										stroke={
											incompatibleActivePaths.has(pathIndex)
												? "#ef4444"
												: compatibilityPathColor(pathIndex)
										}
										strokeWidth={
											(incompatibleActivePaths.has(pathIndex) ? 3 : 1.5) *
											inverseScale
										}
									/>
								))}
								{compatibility.diagnostics.flatMap((diagnostic, index) => {
									const referenceContour =
										comparisonContours[diagnostic.reference.pathIndex]
									const activeContour =
										visibleContours[diagnostic.comparison.pathIndex]
									const reference = referenceContour?.nodes[0]
									const active = activeContour?.nodes[0]
									return [
										reference === undefined ? null : (
											<Circle
												key={`compatibility-error-reference:${index}`}
												x={reference.x + compatibilityGhostOffset.x}
												y={reference.y + compatibilityGhostOffset.y}
												radius={6 * inverseScale}
												fill="#ef4444"
												stroke="#ffffff"
												strokeWidth={1.5 * inverseScale}
											/>
										),
										active === undefined ? null : (
											<Circle
												key={`compatibility-error-active:${index}`}
												x={active.x}
												y={active.y}
												radius={6 * inverseScale}
												fill="#ef4444"
												stroke="#ffffff"
												strokeWidth={1.5 * inverseScale}
											/>
										),
									]
								})}
							</Group>
						)
					})()}
			{getCurvatureComb().length === 0 ? null : (
				<Group
					name="curvature-comb"
					opacity={getCurvatureOpacity()}
					listening={false}
				>
					{getCurvatureComb().map((cell, index) => (
						<Path
							key={`curvature-comb:${index}`}
							name="curvature-comb-cell"
							data={cell.path}
							fill={cell.color}
							strokeEnabled={false}
							listening={false}
						/>
					))}
				</Group>
			)}
			<Path
				name="glyph-fill-preview"
				data={getCombinedPreview().path}
				fill={getPalette().previewInk}
				opacity={0.1}
				listening={false}
			/>
			{(() => {
				const closedFontVectorObject = getClosedFontVectorObject()
				const contourPaintPaths = getContourPaintPaths()
				const palette = getPalette()
				const inverseScale = getInverseScale()

				return closedFontVectorObject ===
					null ? null : contourPaintPaths.overflowPath === "" ? (
					<VectorContourPath
						name="closed-contour-outline"
						object={closedFontVectorObject}
						fillEnabled={false}
						stroke={palette.outline}
						strokeWidth={1.25 * inverseScale}
						listening={false}
					/>
				) : (
					<>
						<Path
							name="closed-contour-outline"
							data={contourPaintPaths.closedPath}
							fillEnabled={false}
							stroke={palette.outline}
							strokeWidth={1.25 * inverseScale}
							listening={false}
						/>
						<Path
							name="open-corner-overflow-guide"
							data={contourPaintPaths.overflowPath}
							fillEnabled={false}
							stroke={palette.guideMid}
							strokeWidth={1.25 * inverseScale}
							listening={false}
						/>
					</>
				)
			})()}
			{(() => {
				const openFontVectorObject = getOpenFontVectorObject()
				const palette = getPalette()
				const inverseScale = getInverseScale()

				return openFontVectorObject === null ? null : (
					<VectorContourPath
						name="open-contour-stroke"
						object={openFontVectorObject}
						fillEnabled={false}
						stroke={palette.outline}
						strokeWidth={1.25 * inverseScale}
						listening={false}
					/>
				)
			})()}
			{(() => {
				const sharedGesturePreview = getSharedGesturePreview()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return sharedGesturePreview?.kind === "shape" ? (
					<VectorShapePreview
						preview={sharedGesturePreview}
						inverseScale={inverseScale}
						color={palette.accent}
					/>
				) : null
			})()}
			{(() => {
				const sharedGesturePreview = getSharedGesturePreview()
				const penAnchor = getPenAnchor()
				const inverseScale = getInverseScale()
				const palette = getPalette()
				const penCandidateNode = getPenCandidateNode()
				const penPendingPath = getPenPendingPath()
				const penHandles = getPenHandles()

				return sharedGesturePreview?.kind === "pen" ? (
					<VectorPenPreview
						preview={sharedGesturePreview}
						preceding={penAnchor === null ? [] : [penAnchor]}
						inverseScale={inverseScale}
						color={palette.accent}
					/>
				) : penCandidateNode === null ? null : (
					<Group listening={false}>
						{penPendingPath === "" ? null : (
							<Path
								name="pen-placement-segment"
								data={penPendingPath}
								fillEnabled={false}
								stroke={palette.accent}
								strokeWidth={1.5 * inverseScale}
								dash={[5 * inverseScale, 4 * inverseScale]}
							/>
						)}
						<VectorControlHandles
							node={{
								id: penCandidateNode.pointId,
								x: penCandidateNode.x,
								y: penCandidateNode.y,
								mode: penCandidateNode.mode,
								...(penHandles?.incoming === undefined
									? {}
									: { incoming: penHandles.incoming }),
								...(penHandles?.outgoing === undefined
									? {}
									: { outgoing: penHandles.outgoing }),
							}}
							inverseScale={inverseScale}
							color={palette.accent}
						/>
					</Group>
				)
			})()}
			{getVisibleContourIds().map((contourId) => (
				<ContourSegment key={["segment", contourId]} canvas={canvas} />
			))}
			{(() => {
				const joinTarget = getJoinTarget()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return joinTarget === null ? null : (
					<Circle
						name="endpoint-join-candidate"
						x={joinTarget.x}
						y={joinTarget.y}
						radius={10 * inverseScale}
						fill="rgb(0 0 0 / 0)"
						stroke={palette.accent}
						strokeWidth={2 * inverseScale}
						listening={false}
					/>
				)
			})()}
			{getShowNodes()
				? getVisibleContourIds().map((contourId) => (
						<ContourControls key={["controls", contourId]} canvas={canvas} />
					))
				: null}
			{(() => {
				const activeTool = getActiveTool()
				const transformBounds = getTransformBounds()
				const inverseScale = getInverseScale()
				const palette = getPalette()
				const hasRotationAffordance = getHasRotationAffordance()
				const rotationAngleDegrees = getRotationAngleDegrees()
				const rotationHandlePosition = getRotationHandlePosition()

				return activeTool !== "transform" || transformBounds === null ? null : (
					<>
						<VectorSelectionBounds
							bounds={transformBounds}
							inverseScale={inverseScale}
							color={palette.accent}
							handles={["nw", "n", "ne", "e", "se", "s", "sw", "w"]}
							rotation={hasRotationAffordance}
							yAxis="up"
							draggable
							onHandleDragStart={(handle, event) => {
								const fontHandle = fontTransformHandle(handle)
								setTransformCursor(
									handle === "rotation"
										? "grabbing"
										: transformHandleCursor(fontHandle),
								)
								beginTransform(
									fontHandle,
									handle === "rotation" ? event.target.position() : undefined,
								)
							}}
							onHandleDragMove={(_handle, event) => previewTransformDrag(event)}
							onHandleDragEnd={(_handle, event) => {
								commitTransform(event)
								setTransformCursor(null)
							}}
							onHandlePointerEnter={(handle) =>
								setTransformCursor(
									handle === "rotation"
										? "grab"
										: transformHandleCursor(fontTransformHandle(handle)),
								)
							}
							onHandlePointerLeave={() => {
								if (transformDragRef.current === null) setTransformCursor(null)
							}}
						/>
						{rotationAngleDegrees === null ||
						rotationHandlePosition === null ? null : (
							<Text
								name="transform-rotation-angle"
								x={rotationHandlePosition.x + 12 * inverseScale}
								y={rotationHandlePosition.y + 6 * inverseScale}
								text={`${rotationAngleDegrees}°${sharedGestureRef.current?.modifiers.shiftKey ? " · snapped" : ""}`}
								fontSize={11 * inverseScale}
								fill={palette.accent}
								scaleY={-1}
								listening={false}
							/>
						)}
					</>
				)
			})()}
			{getVisualDebug()["hit-targets"] && getActiveTool() === "select" ? (
				<Group name="visual-debug-hit-targets" listening={false}>
					{getVisibleContours().map((contour) => (
						<Path
							key={`visual-debug-segment:${contour.id}`}
							name="visual-debug-segment-hit"
							data={editorContourToPath(contour.nodes, contour.closed)}
							fillEnabled={false}
							stroke="#228b22"
							strokeWidth={SEGMENT_HIT_RADIUS_PX * 2 * getInverseScale()}
							opacity={0.12}
							listening={false}
						/>
					))}
					{getDebugControlRegions().flatMap((region) =>
						region.radiusPx === 0
							? []
							: [
									<Circle
										key={`visual-debug-control:${region.key}`}
										name="visual-debug-control-hit"
										x={region.x}
										y={region.y}
										radius={region.radiusPx * getInverseScale()}
										fill="#228b22"
										stroke="#166534"
										strokeWidth={getInverseScale()}
										opacity={0.18}
										listening={false}
									/>,
								],
					)}
				</Group>
			) : null}
			{(() => {
				const sharedGesturePreview = getSharedGesturePreview()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return sharedGesturePreview?.kind !== "select-marquee" ? null : (
					<VectorSelectionBounds
						bounds={sharedGesturePreview.bounds}
						inverseScale={inverseScale}
						color={palette.accent}
						handles={[]}
						listening={false}
					/>
				)
			})()}
		</Group>
	)
}

/** One measuring rule, keyed by its rule ID. */
function GlyphRule(props: { key: RuleId; canvas: GlyphCanvasModel }): Children {
	const {
		getActiveTool,
		getInverseScale,
		getPalette,
		getRuleExtent,
		getSelectedRuleIds,
		getShowMeasures,
		scene,
		setSelectedRuleIds,
		setSelection,
	} = props.canvas
	const getMeasured = useGetter(scene.ruleMeasurement, props.key)
	const getSelected = useGetter(scene.ruleSelected, props.key)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(scene.ruleMeasurement, props.key)
		dispose(scene.ruleSelected, props.key)
	})
	// The rule may leave the glyph a moment before this instance is removed.
	let measured = getMeasured()!
	const getRuleMeasurement = (): CanvasRuleMeasurement =>
		(measured = getMeasured() ?? measured)
	return (
		<Group name="glyph-rule">
			<Line
				name="glyph-rule-line"
				points={[
					...ruleViewportEndpoints(getRuleMeasurement().rule, getRuleExtent()),
				]}
				stroke={getPalette().accent}
				opacity={getSelected() ? 0.3 : 0.1}
				strokeWidth={(getSelected() ? 1.5 : 1) * getInverseScale()}
				hitStrokeWidth={12 * getInverseScale()}
				onPointerDown={(event) => {
					const activeTool = getActiveTool()
					const selected = getSelected()
					const selectedRuleIds = getSelectedRuleIds()
					const rule = getRuleMeasurement().rule

					if (activeTool !== "select" && activeTool !== "rule") return
					event.cancelBubble = true
					setSelection(Object.freeze([]))
					setSelectedRuleIds(
						Object.freeze(
							event.evt.shiftKey
								? selected
									? selectedRuleIds.filter((id) => id !== rule.id)
									: [...selectedRuleIds, rule.id]
								: [rule.id],
						),
					)
				}}
			/>
			{getShowMeasures()
				? getRuleMeasurement().measurement.measures.map((measure, index) => (
						<Group
							key={`${getRuleMeasurement().rule.id}:measure:${index}`}
							listening={false}
						>
							<Line
								name="rule-measure"
								points={[
									measure.from.x,
									measure.from.y,
									measure.to.x,
									measure.to.y,
								]}
								stroke={getPalette().guideStrong}
								strokeWidth={3 * getInverseScale()}
								opacity={0.85}
							/>
							<Text
								name="rule-measure-label"
								x={(measure.from.x + measure.to.x) / 2}
								y={(measure.from.y + measure.to.y) / 2}
								offsetX={measure.label.length * 3 * getInverseScale()}
								offsetY={-6 * getInverseScale()}
								scaleY={-1}
								text={measure.label}
								fontSize={11 * getInverseScale()}
								fill={getPalette().guideStrong}
							/>
						</Group>
					))
				: null}
			{getShowMeasures()
				? getRuleMeasurement().measurement.events.map((event, index) => (
						<Circle
							key={`${getRuleMeasurement().rule.id}:event:${index}`}
							name={`rule-${event.kind}`}
							x={event.x}
							y={event.y}
							radius={3.5 * getInverseScale()}
							fill={
								event.kind === "entry"
									? getPalette().accent
									: getPalette().surface
							}
							stroke={getPalette().accent}
							strokeWidth={getInverseScale()}
							listening={false}
						/>
					))
				: null}
		</Group>
	)
}

/** The hit targets along one visible contour, keyed by its contour ID. */
function ContourSegment(props: {
	key: readonly ["segment", ContourId]
	canvas: GlyphCanvasModel
}): Children {
	const {
		addHandlesToSegment,
		beginSegmentGroupDrag,
		commitGroupDrag,
		cutContourSegment,
		getActiveTool,
		getInverseScale,
		previewGroupDrag,
		rememberDirectDragPointer,
		scene,
		splitContourSegment,
	} = props.canvas
	const getVisibleContour = useGetter(scene.visibleContour, props.key[1])
	// The contour may leave the layer a moment before this instance is removed.
	let known = getVisibleContour()!
	const getContour = (): EditorCanvasContour =>
		(known = getVisibleContour() ?? known)
	const getPath = () => {
		const contour = getContour()
		return editorContourToPath(contour.nodes, contour.closed)
	}
	const getListening = () => {
		const activeTool = getActiveTool()
		return (
			activeTool === "select" || activeTool === "pen" || activeTool === "knife"
		)
	}
	const onPointerDown = (event: KonvaEventObject<PointerEvent>): void => {
		const activeTool = getActiveTool()
		const contour = getContour()

		rememberDirectDragPointer(event)
		if (activeTool !== "pen") return
		event.cancelBubble = true
		if (penPointerAction("segment") === "split")
			splitContourSegment(contour, event)
	}
	const onClick = (event: KonvaEventObject<MouseEvent>): void => {
		const activeTool = getActiveTool()
		const contour = getContour()

		if (activeTool !== "knife") return
		event.cancelBubble = true
		cutContourSegment(contour, event)
	}
	const onTap = (event: KonvaEventObject<MouseEvent | TouchEvent>): void => {
		const activeTool = getActiveTool()
		const contour = getContour()

		if (activeTool !== "knife") return
		event.cancelBubble = true
		cutContourSegment(contour, event)
	}
	const onMouseDown = (event: KonvaEventObject<MouseEvent>): void => {
		const activeTool = getActiveTool()
		const contour = getContour()

		if (activeTool !== "select") return
		const action = segmentPointerAction(activeTool, event.evt)
		if (action === "add-handles") addHandlesToSegment(contour, event)
	}
	const onDragStart = (event: KonvaEventObject<DragEvent>): void => {
		const activeTool = getActiveTool()
		const contour = getContour()

		if (activeTool !== "select" || !beginSegmentGroupDrag(contour, event)) {
			event.target.stopDrag()
			event.target.position({ x: 0, y: 0 })
		}
	}
	const onDragMove = (event: KonvaEventObject<DragEvent>): void => {
		previewGroupDrag(event)
	}
	const onDragEnd = (event: KonvaEventObject<DragEvent>): void => {
		commitGroupDrag(event)
	}
	return (
		<>
			<Path
				name="outline-segment-helper"
				data={getPath()}
				fillEnabled={false}
				stroke="rgb(0 0 0 / 0.001)"
				strokeWidth={getInverseScale()}
				listening={getListening()}
				draggable={getActiveTool() === "select"}
				onPointerDown={onPointerDown}
				onClick={onClick}
				onTap={onTap}
				onMouseDown={onMouseDown}
				onDragStart={onDragStart}
				onDragMove={onDragMove}
				onDragEnd={onDragEnd}
				hitStrokeWidth={SEGMENT_HIT_RADIUS_PX * 2 * getInverseScale()}
			/>
			<Path
				name="outline-segment"
				data={getPath()}
				fillEnabled={false}
				stroke="rgb(0 0 0 / 0.001)"
				strokeWidth={getInverseScale()}
				listening={getListening()}
				draggable={getActiveTool() === "select"}
				onPointerDown={onPointerDown}
				onClick={onClick}
				onTap={onTap}
				onMouseDown={onMouseDown}
				onDragStart={onDragStart}
				onDragMove={onDragMove}
				onDragEnd={onDragEnd}
				hitStrokeWidth={2.5 * getInverseScale()}
			/>
		</>
	)
}

/** The node controls of one visible contour, keyed by its contour ID. */
function ContourControls(props: {
	key: readonly ["controls", ContourId]
	canvas: GlyphCanvasModel
}): Children {
	const getVisibleContour = useGetter(
		props.canvas.scene.visibleContour,
		props.key[1],
	)
	// The contour may leave the layer a moment before this instance is removed.
	let known = getVisibleContour()!
	const getContour = (): EditorCanvasContour =>
		(known = getVisibleContour() ?? known)
	return (
		<Group>
			{getContour().nodes.map((node) => (
				<OutlineNode key={node.pointId} canvas={props.canvas} />
			))}
		</Group>
	)
}

/** One outline node with its handles, keyed by its point ID. */
function OutlineNode(props: {
	key: PointId
	canvas: GlyphCanvasModel
}): Children {
	const {
		altHeldRef,
		applyHandleDrag,
		applyPointDrag,
		beginGroupDrag,
		beginPenGesture,
		cancelCornerProfileDrag,
		commitFixedHandleMove,
		commitGroupDrag,
		commitHandle,
		commitPointOrJoin,
		commitTangentSlide,
		cornerProfileDragRef,
		directDragCapture,
		directDragCaptureTargetRef,
		directDragPointerRef,
		directDragStartPointerRef,
		finalizePointDrag,
		finishCancelledTarget,
		getActiveGlyphId,
		getActiveMasterId,
		getActiveTool,
		getContours,
		getCornerProfilePreview,
		getHitControlRadii,
		getInverseScale,
		getMetricGuides,
		getPalette,
		getPenContourId,
		getPenDirection,
		getReplacedPenEndpointHandle,
		getSelectedCornerControls,
		handleDragRef,
		isCommittableHandle,
		pointDragRef,
		pointerInEditingGlyph,
		previewGroupDrag,
		releaseDirectDragCapture,
		rememberDirectDragPointer,
		reportGeometryCommitError,
		scene,
		selectTarget,
		setCornerProfilePreview,
		setDraggedHandle,
		setHandleConstraintGuide,
		setSelectedFontCornerProfileSettings,
		setSelection,
		setShiftHeld,
		tangentDirectionFor,
		toggleNodeMode,
	} = props.canvas
	const getNodePlacement = useGetter(scene.nodePlacement, props.key)
	const nodeTarget: EditorSelectionTarget = { kind: "node", pointId: props.key }
	const getSelectionBits = useGetter(scene.nodeSelection, props.key)
	const getNodeSelected = (): boolean =>
		(getSelectionBits() & NODE_SELECTED) !== 0
	const getIncomingSelected = (): boolean =>
		(getSelectionBits() & INCOMING_HANDLE_SELECTED) !== 0
	const getOutgoingSelected = (): boolean =>
		(getSelectionBits() & OUTGOING_HANDLE_SELECTED) !== 0
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(scene.nodePlacement, props.key)
		dispose(scene.nodeSelection, props.key)
	})
	// The node may leave the layer a moment before this instance is removed.
	let placement = getNodePlacement()!
	const getPlacement = (): CanvasNodePlacement =>
		(placement = getNodePlacement() ?? placement)
	const getContour = (): EditorCanvasContour => getPlacement().contour
	const getPointIndex = (): number => getPlacement().index
	const getPoint = (): EditorLayerNode => {
		const { contour, index } = getPlacement()
		return contour.nodes[index]!
	}
	/** The committed node, without the gesture previews laid over it. */
	const getSourcePoint = (): EditorLayerNode => {
		for (const committed of getContours()) {
			const node = committed.nodes.find(
				(candidate) => candidate.pointId === props.key,
			)
			if (node !== undefined) return node
		}
		return getPoint()
	}
	const getIsPathEndpoint = (): boolean => {
		const { contour, index } = getPlacement()
		return (
			!contour.closed && (index === 0 || index === contour.nodes.length - 1)
		)
	}
	const getEndpointNormal = (): Readonly<{ x: number; y: number }> | null => {
		const { contour, index } = getPlacement()
		return !contour.closed &&
			(index === 0 || index === contour.nodes.length - 1)
			? (contourEndpointNormal(contour.nodes, index, contour.closed) ??
					ENDPOINT_NORMAL)
			: null
	}
	const getMetricAlignment = () =>
		resolveVerticalMetricAlignment(getPoint().y, getMetricGuides())
	const getDirection = () => {
		const contour = getContour()
		return contourStartDirection(contour.nodes)
	}
	const getDirectionRadians = () => {
		const direction = getDirection()
		return ((direction?.angle ?? 0) * Math.PI) / 180
	}
	const controlHitRadius = (
		target: EditorSelectionTarget,
		penRadiusPx: number,
	): number =>
		(getActiveTool() === "pen"
			? penRadiusPx
			: (getHitControlRadii().get(selectionKey(target)) ??
				CONTROL_HIT_RADIUS_PX)) * getInverseScale()
	const selectPoint = (
		event?: KonvaEventObject<MouseEvent | PointerEvent | TouchEvent>,
	): void => {
		const activeTool = getActiveTool()

		if (!shouldActivateEditorControl(activeTool)) {
			if (event !== undefined) event.cancelBubble = true
			return
		}
		selectTarget(nodeTarget, event?.evt)
	}
	const selectHandle = (
		handle: EditorHandleKind,
		event?: KonvaEventObject<MouseEvent | PointerEvent | TouchEvent>,
	): void => {
		const activeTool = getActiveTool()
		const point = getPoint()

		if (!shouldActivateEditorControl(activeTool)) {
			if (event !== undefined) event.cancelBubble = true
			return
		}
		selectTarget(
			{
				kind: "handle",
				pointId: point.pointId,
				handle,
			},
			event?.evt,
		)
	}
	const togglePointMode = (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	): void => {
		const activeTool = getActiveTool()
		const point = getPoint()

		event.cancelBubble = true
		if (!shouldActivateEditorControl(activeTool)) return
		setSelection(Object.freeze([nodeTarget]))
		toggleNodeMode(point.pointId, point.mode)
	}
	const rawHandleEndpoint = (
		drag: HandleDrag,
		event: KonvaEventObject<DragEvent>,
	): Readonly<{ x: number; y: number }> => {
		const pointer = pointerInEditingGlyph(event)
		return pointer === null
			? {
					x: event.target.x(),
					y: event.target.y(),
				}
			: {
					x: drag.startEndpoint.x + (pointer.x - drag.startPointer.x),
					y: drag.startEndpoint.y + (pointer.y - drag.startPointer.y),
				}
	}
	const beginHandleDrag = (
		handle: EditorHandleKind,
		vector: Readonly<{ x: number; y: number }>,
		event: KonvaEventObject<DragEvent>,
	): void => {
		const point = getPoint()

		selectHandle(handle, event)
		const startEndpoint = {
			x: point.x + vector.x,
			y: point.y + vector.y,
		}
		const capture = directDragCapture()
		handleDragRef.current = {
			...capture,
			pointId: point.pointId,
			handle,
			node: point,
			startEndpoint,
			startPointer: pointerInEditingGlyph(event) ?? startEndpoint,
			target: event.target,
			lastRawEndpoint: null,
		}
		setShiftHeld(event.evt.shiftKey)
	}
	const rawPointForDrag = (
		drag: PointDrag,
		event: KonvaEventObject<DragEvent>,
	): Readonly<{ x: number; y: number }> => {
		const pointer = pointerInEditingGlyph(event)
		return pointer === null
			? {
					x: event.target.x(),
					y: event.target.y(),
				}
			: {
					x: drag.origin.x + (pointer.x - drag.startPointer.x),
					y: drag.origin.y + (pointer.y - drag.startPointer.y),
				}
	}
	const beginPointDrag = (event: KonvaEventObject<DragEvent>): void => {
		const activeGlyphId = getActiveGlyphId()
		const point = getPoint()
		const activeMasterId = getActiveMasterId()
		const contour = getContour()
		const isPathEndpoint = getIsPathEndpoint()
		const contours = getContours()
		const pointIndex = getPointIndex()

		if (activeGlyphId === null) {
			event.target.stopDrag()
			return
		}
		selectPoint(event)
		const startPointer = pointerInEditingGlyph(event) ?? {
			x: point.x,
			y: point.y,
		}
		const capture = directDragCapture()
		pointDragRef.current = {
			...capture,
			glyphId: activeGlyphId,
			masterId: activeMasterId,
			pointId: point.pointId,
			contourId: contour.id,
			joinEligible: isPathEndpoint,
			fixedHandleNode:
				point.mode === "hard" &&
				(point.incoming !== undefined || point.outgoing !== undefined)
					? point
					: null,
			origin: { x: point.x, y: point.y },
			startPointer,
			projectionCandidates: incidentStraightProjectionCandidates(
				contours,
				point.pointId,
			),
			target: event.target,
			tangentEligible:
				point.mode === "soft" &&
				(point.incoming !== undefined || point.outgoing !== undefined),
			tangentConstraint: tangentSlideConstraint(
				contour.nodes,
				pointIndex,
				contour.closed,
				tangentDirectionFor(point),
				contour.tangentNodes,
			),
			lastRawPoint: null,
			joinTarget: null,
		}
		setShiftHeld(event.evt.shiftKey)
		altHeldRef.current = event.evt.altKey
	}
	const nodeProps = {
		onPointerDown: (event: KonvaEventObject<PointerEvent>) => {
			const activeTool = getActiveTool()
			const contour = getContour()
			const penContourId = getPenContourId()
			const pointIndex = getPointIndex()
			const penDirection = getPenDirection()
			const isPathEndpoint = getIsPathEndpoint()
			const point = getPoint()
			const sourcePoint = getSourcePoint()

			rememberDirectDragPointer(event)
			if (activeTool !== "pen") return
			event.cancelBubble = true
			const isClosureTarget =
				contour.id === penContourId &&
				pointIndex ===
					(penDirection === "prepend" ? contour.nodes.length - 1 : 0) &&
				contour.nodes.length >= 3
			const action = penPointerAction(
				isClosureTarget
					? "first-node"
					: isPathEndpoint
						? "open-endpoint"
						: "control",
			)
			if (action === "close") {
				beginPenGesture(event, {
					pointId: point.pointId,
					x: point.x,
					y: point.y,
				})
			} else if (action === "resume") {
				beginPenGesture(event, undefined, {
					contourId: contour.id,
					pointId: point.pointId,
					x: point.x,
					y: point.y,
					side: resolvePenEndpointSide({
						pointIndex,
						pointCount: contour.nodes.length,
						direction: penDirection,
					}),
					mode: sourcePoint.mode,
					...(sourcePoint.incoming === undefined
						? {}
						: { incoming: sourcePoint.incoming }),
					...(sourcePoint.outgoing === undefined
						? {}
						: { outgoing: sourcePoint.outgoing }),
				})
			}
		},
		onDblClick: togglePointMode,
		onDblTap: togglePointMode,
		onDragStart: (event: KonvaEventObject<DragEvent>) => {
			const point = getPoint()

			if (!beginGroupDrag(nodeTarget, point.x, point.y, event.target)) {
				beginPointDrag(event)
			}
		},
		onDragMove: (event: KonvaEventObject<DragEvent>) => {
			const point = getPoint()

			if (previewGroupDrag(event)) return
			const drag = pointDragRef.current
			if (drag?.pointId !== point.pointId) return
			applyPointDrag(
				drag,
				rawPointForDrag(drag, event),
				event.evt.shiftKey,
				event.evt.altKey,
			)
		},
		onDragEnd: (event: KonvaEventObject<DragEvent>) => {
			const point = getPoint()
			const activeGlyphId = getActiveGlyphId()
			const activeMasterId = getActiveMasterId()
			const activeTool = getActiveTool()

			if (commitGroupDrag(event)) return
			const drag = pointDragRef.current
			if (drag?.pointId !== point.pointId) return
			if (
				event.evt === undefined ||
				activeGlyphId !== drag.glyphId ||
				activeMasterId !== drag.masterId ||
				activeTool !== "select"
			) {
				finalizePointDrag(drag, {
					restoreTarget: true,
				})
				return
			}
			let didCommit = false
			try {
				const committed = applyPointDrag(
					drag,
					rawPointForDrag(drag, event),
					event.evt.shiftKey,
					event.evt.altKey,
				)
				if (committed.kind === "tangent") {
					commitTangentSlide(committed.resolution)
					didCommit = true
				} else if (committed.kind === "fixed-handles") {
					commitFixedHandleMove(drag, committed.resolution)
					didCommit = true
				} else if (committed.kind === "point") {
					commitPointOrJoin(drag, committed.point)
					didCommit = true
				}
			} catch (error) {
				reportGeometryCommitError(error)
			} finally {
				finalizePointDrag(drag, {
					restoreTarget: !didCommit,
				})
			}
		},
	}
	const beginSharedHandleDrag = (
		handle: EditorHandleKind,
		event: KonvaEventObject<DragEvent>,
	): void => {
		const point = getPoint()

		const vector = point[handle]
		if (vector === undefined) return
		const startedGroup = beginGroupDrag(
			{
				kind: "handle",
				pointId: point.pointId,
				handle,
			},
			point.x + vector.x,
			point.y + vector.y,
			event.target,
		)
		if (!startedGroup) beginHandleDrag(handle, vector, event)
	}
	const moveSharedHandle = (
		handle: EditorHandleKind,
		event: KonvaEventObject<DragEvent>,
	): void => {
		const point = getPoint()

		if (previewGroupDrag(event)) return
		const drag = handleDragRef.current
		if (drag?.pointId !== point.pointId || drag.handle !== handle) return
		applyHandleDrag(drag, rawHandleEndpoint(drag, event), event.evt.shiftKey)
	}
	const finishSharedHandle = (
		handle: EditorHandleKind,
		event: KonvaEventObject<DragEvent>,
	): void => {
		const point = getPoint()

		if (commitGroupDrag(event)) return
		const drag = handleDragRef.current
		if (drag?.pointId !== point.pointId || drag.handle !== handle) return
		let committedSuccessfully = false
		try {
			const committed = applyHandleDrag(
				drag,
				rawHandleEndpoint(drag, event),
				event.evt.shiftKey,
			)
			if (isCommittableHandle(committed)) commitHandle(committed)
			committedSuccessfully = isCommittableHandle(committed)
		} catch (error) {
			reportGeometryCommitError(error)
		} finally {
			releaseDirectDragCapture(drag)
			handleDragRef.current = null
			directDragPointerRef.current = null
			directDragStartPointerRef.current = null
			directDragCaptureTargetRef.current = null
			setDraggedHandle(null)
			setHandleConstraintGuide(null)
			if (!committedSuccessfully)
				finishCancelledTarget(drag.target, drag.startEndpoint)
		}
	}
	const replacedHandleOpacity = (): Partial<
		Record<EditorHandleKind, number>
	> => {
		const replacedPenEndpointHandle = getReplacedPenEndpointHandle()
		const point = getPoint()

		return replacedPenEndpointHandle?.pointId === point.pointId
			? { [replacedPenEndpointHandle.handle]: 0.55 }
			: {}
	}
	const vectorNode = () => {
		const point = getPoint()

		return {
			id: point.pointId,
			x: point.x,
			y: point.y,
			mode: point.mode,
			...(point.incoming === undefined ? {} : { incoming: point.incoming }),
			...(point.outgoing === undefined ? {} : { outgoing: point.outgoing }),
		}
	}
	const handleHitRadius = () => {
		const point = getPoint()

		return {
			...(point.incoming === undefined
				? {}
				: {
						incoming: controlHitRadius(
							{
								kind: "handle",
								pointId: point.pointId,
								handle: "incoming",
							},
							3.5,
						),
					}),
			...(point.outgoing === undefined
				? {}
				: {
						outgoing: controlHitRadius(
							{
								kind: "handle",
								pointId: point.pointId,
								handle: "outgoing",
							},
							3.5,
						),
					}),
		}
	}
	return (
		<Group>
			{(() => {
				const metricAlignment = getMetricAlignment()
				const point = getPoint()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return metricAlignment?.kind === "line" ? (
					<Rect
						name={`metric-alignment metric-alignment-line ${metricAlignment.lines
							.map((match) => `metric-${match.id}`)
							.join(" ")}`}
						x={point.x}
						y={point.y}
						width={14 * inverseScale}
						height={14 * inverseScale}
						offsetX={7 * inverseScale}
						offsetY={7 * inverseScale}
						rotation={45}
						stroke={palette.accent}
						strokeWidth={1.5 * inverseScale}
						opacity={0.82}
						listening={false}
					/>
				) : metricAlignment?.kind === "overshoot" ? (
					<Circle
						name={`metric-alignment metric-alignment-overshoot ${metricAlignment.lines
							.map((match) => `metric-${match.id}`)
							.join(" ")}`}
						x={point.x}
						y={point.y}
						radius={7.5 * inverseScale}
						stroke={palette.accent}
						strokeWidth={1.5 * inverseScale}
						opacity={0.82}
						listening={false}
					/>
				) : null
			})()}
			<VectorControlHandles
				node={vectorNode()}
				inverseScale={getInverseScale()}
				color={getPalette().accent}
				fill={getPalette().nodeFill}
				stroke={getPalette().nodeStroke}
				handleColor={getPalette().accent}
				handleOpacity={replacedHandleOpacity()}
				nodeHitRadius={controlHitRadius(nodeTarget, 6.5)}
				handleHitRadius={handleHitRadius()}
				selected={getNodeSelected()}
				selectedHandles={(["incoming", "outgoing"] as const).filter((handle) =>
					handle === "incoming" ? getIncomingSelected() : getOutgoingSelected(),
				)}
				listening
				draggable={getActiveTool() === "select"}
				nodeShape={
					getEndpointNormal() !== null
						? "endpoint"
						: getPoint().mode === "soft"
							? "circle"
							: "square"
				}
				endpointNormal={getEndpointNormal() ?? ENDPOINT_NORMAL}
				onNodePointerDown={nodeProps.onPointerDown}
				onNodeDoubleClick={togglePointMode}
				onNodeDragStart={nodeProps.onDragStart}
				onNodeDragMove={nodeProps.onDragMove}
				onNodeDragEnd={nodeProps.onDragEnd}
				onHandlePointerDown={(handle, event) => {
					const activeTool = getActiveTool()

					rememberDirectDragPointer(event)
					if (activeTool === "pen") selectHandle(handle, event)
				}}
				onHandleDoubleClick={(handle, event) => {
					const activeTool = getActiveTool()

					event.cancelBubble = true
					if (activeTool === "select") selectHandle(handle, event)
				}}
				onHandleDragStart={beginSharedHandleDrag}
				onHandleDragMove={moveSharedHandle}
				onHandleDragEnd={finishSharedHandle}
			/>
			{getActiveTool() === "select" &&
			getNodeSelected() &&
			getContour().closed &&
			getPoint().mode === "hard"
				? (() => {
						const contour = getContour()
						const pointIndex = getPointIndex()
						const point = getPoint()
						const cornerProfilePreview = getCornerProfilePreview()
						const inverseScale = getInverseScale()
						const palette = getPalette()
						const selectedCornerControls = getSelectedCornerControls()

						const previous =
							contour.nodes[
								(pointIndex - 1 + contour.nodes.length) % contour.nodes.length
							]
						const next = contour.nodes[(pointIndex + 1) % contour.nodes.length]
						if (previous === undefined || next === undefined) return null
						return (
							<VectorCornerHandle
								node={{
									id: point.pointId,
									...point,
								}}
								previous={{
									id: previous.pointId,
									...previous,
								}}
								next={{
									id: next.pointId,
									...next,
								}}
								{...(cornerProfilePreview?.draggedPointId === point.pointId
									? {
											position: cornerProfilePreview.handlePosition,
										}
									: {})}
								inverseScale={inverseScale}
								color={palette.accent}
								listening
								draggable
								onPointerDown={(event) => {
									event.cancelBubble = true
								}}
								onPointerCancel={() => {
									cancelCornerProfileDrag()
								}}
								onLostPointerCapture={() => {
									cancelCornerProfileDrag()
								}}
								onDragStart={(event) => {
									const pointIds = new Set(
										selectedCornerControls.map(
											({ point: selectedPoint }) => selectedPoint.pointId,
										),
									)
									const handlePosition = {
										x: event.target.x(),
										y: event.target.y(),
									}
									const originalSettings = new Map(
										selectedCornerControls.map(
											({ point: selectedPoint }) =>
												[
													selectedPoint.pointId,
													{
														profile:
															selectedPoint.corner?.profile ?? "circular",
														amount: selectedPoint.corner?.amount ?? 0,
													},
												] as const,
										),
									)
									const drag: CornerProfileDrag = {
										pointIds,
										draggedPointId: point.pointId,
										originalSettings,
										startDistance: Math.hypot(
											handlePosition.x - point.x,
											handlePosition.y - point.y,
										),
									}
									cornerProfileDragRef.current = drag
									setCornerProfilePreview({
										...drag,
										handlePosition,
										settings: drag.originalSettings,
									})
								}}
								onDragMove={(event) => {
									const drag = cornerProfileDragRef.current
									if (drag === null) return
									const handlePosition = {
										x: event.target.x(),
										y: event.target.y(),
									}
									const delta =
										Math.hypot(
											handlePosition.x - point.x,
											handlePosition.y - point.y,
										) - drag.startDistance
									setCornerProfilePreview({
										...drag,
										handlePosition,
										settings: offsetCornerProfileSettings(
											drag.originalSettings,
											delta,
										),
									})
								}}
								onDragEnd={(event) => {
									const drag = cornerProfileDragRef.current
									cornerProfileDragRef.current = null
									setCornerProfilePreview(null)
									if (drag === null) return
									const delta =
										Math.hypot(
											event.target.x() - point.x,
											event.target.y() - point.y,
										) - drag.startDistance
									setSelectedFontCornerProfileSettings(
										offsetCornerProfileSettings(drag.originalSettings, delta),
									)
								}}
							/>
						)
					})()
				: null}
			{(() => {
				const pointIndex = getPointIndex()
				const direction = getDirection()
				const point = getPoint()
				const directionRadians = getDirectionRadians()
				const inverseScale = getInverseScale()
				const palette = getPalette()

				return pointIndex === 0 && direction !== null ? (
					<Line
						x={point.x + Math.cos(directionRadians) * 9 * inverseScale}
						y={point.y + Math.sin(directionRadians) * 9 * inverseScale}
						points={[
							4 * inverseScale,
							0,
							-3 * inverseScale,
							3 * inverseScale,
							-3 * inverseScale,
							-3 * inverseScale,
						]}
						rotation={direction.angle}
						closed
						fill={palette.accent}
						stroke={palette.nodeStroke}
						strokeWidth={1.25 * inverseScale}
						listening={false}
					/>
				) : null
			})()}
		</Group>
	)
}
/* eslint-enable lasertag/render-tag-with-own-name */
