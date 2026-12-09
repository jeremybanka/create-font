import {
	ActionHotbar,
	assignPaletteCommandToHotbar,
	canvasToolCursor,
	CommandPalette,
	parseTilingLayout,
	TilingWorkspace,
	UiLayoutControl,
	isCurvatureShortcut,
	isCommandPaletteKeyboardEvent,
	keyboardStepMultiplier,
	parseHotbarSlots,
	readVectorClipboard,
	reduceVectorGesture,
	reduceCanvasWheel,
	screenToDocument,
	VectorControlHandles,
	VectorCornerHandle,
	VectorContourPath,
	VectorPenPreview,
	VectorSelectionBounds,
	VectorShapePreview,
	VectorSnapGuides,
	tileRegistryCommands,
	type PaletteCommand,
	type CanvasCursor,
	type CanvasPoint,
	type VectorGestureDown,
	type VectorGestureDownInput,
	type VectorGesturePreview,
	type VectorGestureState,
	type VectorEditIntent,
	type VectorSnapGuide,
	type VectorTransformHandle,
	type HotbarSlots,
	type TilingWorkspaceStatus,
	type TilingLayout,
	type UiLayoutControlHandle,
	type UiLayoutRecordV1,
} from "@create-art/editor"
import {
	Group,
	type KonvaEventObject,
	Layer,
	Line,
	Path,
	Rect,
	Stage,
	Text,
} from "@create-art/editor"
import {
	Cross2Icon,
	MagnifyingGlassIcon,
	QuestionMarkCircledIcon,
	installUiStates,
	styleString,
	type StageProps,
} from "@create-art/editor"
import type { Children, SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	Root,
	useGetter,
	useRef,
	useTimeline,
} from "@atom.io/spa"
import type { TargetedEvent } from "@atom.io/spa/jsx-runtime"

import { designEditorUiStates } from "./ui-states.ts"

import {
	setDesignAppearancePaint,
	swapDesignAppearancePaints,
	updateDesignStroke,
	type AppearancePaintTarget,
} from "./appearance.ts"

import {
	activeDesignArtboard,
	copyDesignBlendSelection,
	pasteDesignBlendSelection,
	resolveDesignBlend,
} from "@create-design/model"
import {
	allDesignArtboardsBounds,
	createDesignArtboard,
	deleteDesignArtboard,
	designArtboardsAtPoint,
	duplicateDesignArtboard,
	reorderDesignArtboard,
	updateDesignArtboard,
	type DesignArtboardProperties,
} from "./artboard-operations.ts"
import { designArtboardCanvasChrome } from "./artboard-canvas-appearance.ts"
import {
	duplicateDesignObjects,
	readDesignClipboard,
	writeDesignClipboard,
} from "./clipboard.ts"
import { swatchCss } from "@create-design/model"
import { canvasToDocumentPoint } from "@create-design/model"
import { useDesignCanvasTheme } from "./design-canvas-theme.ts"
import {
	canvasDimmerPercent,
	browserPrefersLightColorScheme,
	normalizeCanvasDimmer,
	readCanvasDimmerPreference,
	resolveCanvasDimmer,
	subscribeToPreferredColorScheme,
	writeCanvasDimmerPreference,
} from "./canvas-dimmer.ts"

import {
	createInitialDocument,
	DESIGN_STORAGE_KEY,
	readStoredDesignDocument,
} from "./document.ts"
import {
	clearDesignRecoveryDraft,
	createDesignPersistenceState,
	isDesignRecoveryDraftNewer,
	persistenceNeedsUnloadWarning,
	readDesignRecoveryDraft,
	reduceDesignPersistence,
	writeDesignRecoveryDraft,
	type DesignPersistenceState,
} from "./persistence.ts"
import {
	captureDesignPointer,
	initialDesignCanvasView,
	nearestDesignObject,
	releaseDesignPointer,
	snapDesignObject,
	snapDesignObjects,
	snapDesignPoint,
	type DesignPointSnapResult,
	type DesignSnapSettings,
	type DesignSnapMatch,
} from "./design-canvas.ts"
import {
	addDesignGuide,
	axisDesignGuide,
	clipDesignGuideToBounds,
	constrainGuidePointToAngle,
	deleteDesignGuide,
	DESIGN_GUIDES_VISIBLE_STORAGE_KEY,
	designGuideAngle,
	setDesignGuidesLocked,
	translateDesignGuide,
	updateDesignGuide,
} from "./design-guides.ts"
import {
	createDesignEditorState,
	type DesignEditorState,
} from "./design-editor-state.ts"
import {
	effectiveStateReason,
	type DesignMoveCopyPlan,
} from "./design-editor-ui-state.ts"
import {
	alignDesignObjects,
	distributeDesignObjects,
	transformDesignSelection,
	type DesignAlignment,
	type DesignAlignmentTarget,
} from "./design-arrangement.ts"
import {
	appendDesignHierarchyObjects,
	designGroupSelectionUnit,
	designHierarchySelectionBounds,
	designLayerIdForObject,
	designParentGroupId,
	designSelectInteraction,
	designSelectionUnitAtObject,
	groupDesignSelection,
	makeDesignClippingMask,
	moveDesignHierarchyNode,
	normalizeDesignSelection,
	replaceDesignHierarchyObject,
	stackDesignSelection,
	ungroupDesignSelection,
	releaseDesignClippingMask,
	type DesignStackCommand,
} from "./design-hierarchy.ts"
import { designStackShortcutCommand } from "./design-stack-shortcut.ts"
import {
	DEFAULT_DESIGN_ALTERNATE_HOTBAR_SLOTS,
	DEFAULT_DESIGN_HOTBAR_SLOTS,
	DESIGN_ALTERNATE_HOTBAR_STORAGE_KEY,
	DESIGN_HOTBAR_STORAGE_KEY,
} from "./design-action-hotbar.ts"
import {
	createDesignLayer,
	deleteDesignLayer,
	duplicateDesignLayer,
	renameDesignLayer,
	reorderDesignLayer,
	setDesignLayerLocked,
	setDesignLayerUiColor,
	setDesignLayerVisibility,
	toggleOtherDesignLayers,
} from "./design-layer-operations.ts"
import {
	createDesignPenObject,
	DESIGN_PEN_DRAG_THRESHOLD_PIXELS,
	DESIGN_VECTOR_GESTURE_POLICY,
	resolveDesignPenProspectiveSegment,
} from "./design-pen.ts"
import { placeDesignImage } from "./placed-images.ts"
import { placeDesignLinkedArtboard } from "./linked-artboards.ts"
import {
	directSelectionDescription,
	directSelectionForTranslation,
	directSelectionKey,
	directSelectionVectorControls,
	designCornerAmountFromInwardDrag,
	designInwardDistances,
	isDirectSelectionNodeSelected,
	marqueeDirectSelection,
	marqueeObjectIds,
	nearestDirectSelectionHit,
	selectableObjectIds,
	reconcileDesignKeyObject,
	shouldPromoteDesignKeyObject,
	toggleDirectSelection,
	toggleDirectObjectSelection,
	translateDirectSelection,
	type DesignDirectSelectionTarget,
} from "./design-selection.ts"
import {
	addDesignSegmentHandles,
	cutDesignSegment,
	type DesignSegmentReference,
} from "./design-segment-operations.ts"
import { DESIGN_TOOLS } from "./design-tools.ts"
import {
	type DesignSourceReviewChange,
	useDesignVersionControl,
} from "./design-version-control.ts"
import css from "./DesignApplication.module.css"
import {
	IDENTITY_DESIGN_TRANSFORM,
	designObjectFillRule,
	rotateObject,
	scaleObject,
	translateObject,
	type Bounds,
	type DesignEffectiveHierarchyEntry,
} from "@create-design/model"
import { expandDesignShape } from "./shape-expansion.ts"
import {
	applyDesignPathCommand,
	designPathCommandEligibility,
	type DesignPathCommand,
} from "./path-commands.ts"
import {
	createPathfinderWorkerClient,
	type PathfinderWorkerClient,
	type PathfinderWorkerTask,
} from "./pathfinder-worker-client.ts"
import {
	isDesignPartitionPathfinderCommand,
	type DesignPartitionPathfinderCommand,
} from "./pathfinder-worker-protocol.ts"
import { expandDesignStroke } from "./stroke-expansion.ts"
import {
	applyDesignVectorIntent,
	createDesignVectorAdapter,
	importDesignVectorClipboard,
	importDesignObjects,
	projectDesignVectorObject,
	projectDesignVectorRenderObject,
} from "./design-vector-adapter.ts"

import { createPngDownloadManager } from "./png-download.ts"
import type { PngExportRequest } from "@create-design/png"
import {
	DESIGN_BLEND_MIME,
	expandDesignBlend,
	makeDesignBlend,
	reverseDesignBlendEndpoint,
	setDesignBlendFirstPoint,
	updateDesignBlend,
} from "./blend-operations.ts"
import type { PdfExportTarget } from "@create-design/pdf"
import {
	createDesignTextService,
	type DesignTextService,
} from "@create-design/text"
import {
	exportPreflightAllowsOutput,
	type ExportPreflightPreferences,
} from "@create-design/pdf"
import {
	importSvg,
	type SvgExportTarget,
	type SvgImportResult,
} from "@create-design/svg"
import type {
	DesignExternalSourceUpdate,
	DesignSourceFontResource,
	DesignSourceSession,
} from "./source-session.ts"
import {
	DEFAULT_DESIGN_TILING_LAYOUT,
	DESIGN_TILE_REGISTRY,
	DESIGN_TILING_STORAGE_KEY,
	type DesignTileContext,
	type DesignTileKind,
} from "./design-tile-registry.ts"
import type {
	DesignAppearance,
	DesignArtboard,
	DesignBlend,
	DesignDocument,
	DesignFontReference,
	DesignGeometry,
	DesignGuide,
	DesignImageResource,
	DesignLinkedArtboardResource,
	DesignObject,
	DesignStroke,
	DesignSwatch,
	DesignTextGeometry,
	DesignTextTypography,
	DesignTool,
} from "./types.ts"
import { DesignCanvasObject } from "./DesignCanvasObject.tsx"
import { TextEditingSurface } from "./TextEditingSurface.tsx"
import {
	createDesignTextObject,
	DEFAULT_DESIGN_TEXT_TYPOGRAPHY,
	DESIGN_TEXT_INITIAL_DRAFT,
	designTextBrowserFontFamily,
	designTextCssFontFamily,
	designTextFamilyId,
	scaleDesignTextObject,
	updateDesignAreaTextFrame,
	updateDesignText,
	updateDesignTextTypography,
} from "./design-text.ts"
import {
	bakePerspectiveObjects,
	perspectiveHandlePoint,
	perspectiveQuadFromBounds,
	isPerspectiveCornerHandle,
	resolvePerspectiveCornerAcquisition,
	resolvePerspectiveQuad,
	type PerspectiveCornerAcquisitionState,
	type PerspectiveHandle,
	type PerspectiveQuad,
} from "./perspective-transform.ts"

const svg = {
	Cross2Icon,
	MagnifyingGlassIcon,
	QuestionMarkCircledIcon,
}

const MAC_LIKE =
	typeof navigator !== "undefined" &&
	/Mac|iPhone|iPad|iPod/i.test(navigator.platform)
const MOD_KEY_LABEL = MAC_LIKE ? "⌘" : "Ctrl"
const ALT_KEY_LABEL = MAC_LIKE ? "⌥" : "Alt"

/* eslint-disable lasertag/render-tag-with-own-name -- This renderer guard must return the shared Konva Stage rather than a DOM custom element. */
function MeasuredStage(props: StageProps): Children {
	const measured = (): boolean =>
		props.width !== undefined &&
		props.height !== undefined &&
		props.width > 0 &&
		props.height > 0
	return <>{measured() ? <Stage {...props} /> : null}</>
}
/* eslint-enable lasertag/render-tag-with-own-name */

const div = {
	Stage: MeasuredStage,
}

type CanvasGesture =
	| {
			readonly kind: "artboard"
			readonly pointerId: number
			readonly mode: "create" | "move" | "resize"
			readonly start: CanvasPoint
			readonly original: DesignArtboard
			readonly resizeX: -1 | 0 | 1
			readonly resizeY: -1 | 0 | 1
	  }
	| {
			readonly kind: "move"
			readonly originals: readonly DesignObject[]
			readonly copy: DesignMoveCopyPlan | null
			readonly state: VectorGestureState
	  }
	| {
			readonly kind: "pan"
			readonly pointerId: number
			readonly start: CanvasPoint
			readonly original: Readonly<{ x: number; y: number; zoom: number }>
	  }
	| {
			readonly kind: "vector"
			readonly state: VectorGestureState
	  }
	| {
			readonly kind: "transform"
			readonly originals: readonly DesignObject[]
			readonly state: VectorGestureState
	  }
	| {
			readonly kind: "perspective"
			readonly pointerId: number
			readonly originals: readonly DesignObject[]
			readonly bounds: Bounds
			readonly sourceQuad: PerspectiveQuad
			readonly handle: PerspectiveHandle
			readonly start: CanvasPoint
			readonly rawCurrent: CanvasPoint
			readonly current: CanvasPoint
			readonly modifiers: Readonly<{ shiftKey: boolean; altKey: boolean }>
			readonly cornerAcquisition: PerspectiveCornerAcquisitionState | null
	  }
	| {
			readonly kind: "direct"
			readonly pointerId: number
			readonly start: CanvasPoint
			readonly current: CanvasPoint
			readonly original: DesignDocument
			readonly selection: readonly DesignDirectSelectionTarget[]
			readonly captureTarget: unknown
			readonly controller: Readonly<{
				objectId: string
				pointId: string
			}> | null
			readonly altKey: boolean
	  }
	| {
			readonly kind: "segment-action"
			readonly action: "add-handles" | "cut"
			readonly pointerId: number
			readonly startScreen: CanvasPoint
			readonly original: DesignDocument
			readonly reference: DesignSegmentReference
	  }
	| {
			readonly kind: "corner"
			readonly pointerId: number
			readonly start: CanvasPoint
			readonly anchor: CanvasPoint
			readonly original: DesignDocument
			readonly objectId: string
			readonly corners: readonly Readonly<{
				readonly contourId: string
				readonly pointId: string
				readonly amount: number
				readonly profile: "circular" | "squircle"
			}>[]
	  }
	| {
			readonly kind: "guide"
			readonly pointerId: number
			readonly id: string
			readonly original: DesignDocument
			readonly start: CanvasPoint
			readonly guide: DesignGuide
	  }

type DesignObjectGesture = Extract<
	CanvasGesture,
	{ readonly kind: "move" | "transform" }
>

const GROUP_DOUBLE_CLICK_MS = 500
const GROUP_DOUBLE_CLICK_SLOP_PIXELS = 8
const GROUP_DRAG_THRESHOLD_PIXELS = 4

interface GroupClickCandidate {
	readonly groupId: string
	readonly screen: CanvasPoint
	readonly timeStamp: number
}

interface GroupPointerPress {
	readonly pointerId: number
	readonly groupId: string
	readonly startScreen: CanvasPoint
	readonly secondClick: boolean
	dragged: boolean
}

interface DesignGestureObjectPreview {
	readonly objects: readonly DesignObject[]
	readonly snap: {
		readonly x: number | null
		readonly y: number | null
		readonly matches: readonly DesignSnapMatch[]
	}
}

function resolveDesignGestureObject(
	document: DesignDocument,
	gesture: DesignObjectGesture,
	preview: VectorGesturePreview | null,
	worldScale: number,
	snapSettings: DesignSnapSettings,
	boundsForObject: (object: DesignObject) => Bounds | null,
): DesignGestureObjectPreview | null {
	if (gesture.kind === "move" && preview?.kind === "select-move") {
		const rawObjects = gesture.originals.map((object) =>
			translateObject(object, preview.delta.x, preview.delta.y),
		)
		const snapped =
			rawObjects.length === 1
				? snapDesignObject(
						rawObjects[0]!,
						document,
						worldScale,
						snapSettings,
						boundsForObject(rawObjects[0]!),
					)
				: snapDesignObjects(
						rawObjects,
						document,
						worldScale,
						snapSettings,
						designHierarchySelectionBounds(
							document,
							rawObjects,
							boundsForObject,
						),
					)
		const movedObjects =
			"object" in snapped ? [snapped.object] : snapped.objects
		const copyObjects = gesture.copy?.originals
		const objects =
			gesture.state.modifiers.altKey &&
			copyObjects !== undefined &&
			copyObjects.length === movedObjects.length
				? copyObjects.map((object, index) => {
						const original = gesture.originals[index]!
						const moved = movedObjects[index]!
						return translateObject(
							object,
							moved.transform.e - original.transform.e,
							moved.transform.f - original.transform.f,
						)
					})
				: movedObjects
		return {
			objects,
			snap: { x: snapped.x, y: snapped.y, matches: snapped.matches ?? [] },
		}
	}
	if (gesture.kind !== "transform" || preview?.kind !== "transform") return null
	let scaleX = preview.scale.x
	let scaleY = preview.scale.y
	if (
		preview.handle !== "rotation" &&
		preview.handle !== "move" &&
		gesture.originals.some(({ geometry }) => geometry.kind === "text")
	) {
		const factor =
			preview.handle === "n" || preview.handle === "s"
				? scaleY
				: preview.handle === "e" || preview.handle === "w"
					? scaleX
					: Math.abs(scaleX - 1) >= Math.abs(scaleY - 1)
						? scaleX
						: scaleY
		scaleX = factor
		scaleY = factor
	}
	const transformed = gesture.originals.map((object) =>
		preview.handle === "rotation"
			? rotateObject(object, preview.anchor, preview.rotationDegrees)
			: preview.handle === "move"
				? translateObject(object, preview.delta.x, preview.delta.y)
				: object.geometry.kind === "text"
					? scaleDesignTextObject(object, preview.anchor, scaleX)
					: scaleObject(object, preview.anchor, scaleX, scaleY),
	)
	return {
		objects: transformed,
		snap: { x: null, y: null, matches: [] },
	}
}

function designSnapGuides(
	snap: Readonly<{
		x: number | null
		y: number | null
		matches?: readonly DesignSnapMatch[]
	}>,
	artboard: Readonly<{ x: number; y: number; width: number; height: number }>,
): readonly VectorSnapGuide[] {
	const xLabel = snap.matches?.find(({ axis }) => axis === "x")?.label
	const yLabel = snap.matches?.find(({ axis }) => axis === "y")?.label
	return [
		...(snap.x === null
			? []
			: [
					{
						id: `design-snap-x:${snap.x}`,
						axis: "x" as const,
						points: [
							snap.x,
							artboard.y,
							snap.x,
							artboard.y + artboard.height,
						] as const,
						...(xLabel === undefined ? {} : { label: xLabel }),
					},
				]),
		...(snap.y === null
			? []
			: [
					{
						id: `design-snap-y:${snap.y}`,
						axis: "y" as const,
						points: [
							artboard.x,
							snap.y,
							artboard.x + artboard.width,
							snap.y,
						] as const,
						...(yLabel === undefined ? {} : { label: yLabel }),
					},
				]),
	]
}

function shapeAlignedPointSnap(
	snap: DesignPointSnapResult,
	preview: Extract<VectorGesturePreview, { readonly kind: "shape" }>,
): DesignPointSnapResult {
	const matches = snap.matches.filter(({ axis, target }) => {
		const bounds = preview.bounds
		return axis === "x"
			? Math.abs(bounds.minX - target) < 1e-7 ||
					Math.abs(bounds.maxX - target) < 1e-7
			: Math.abs(bounds.minY - target) < 1e-7 ||
					Math.abs(bounds.maxY - target) < 1e-7
	})
	return {
		...snap,
		x: matches.find(({ axis }) => axis === "x")?.target ?? null,
		y: matches.find(({ axis }) => axis === "y")?.target ?? null,
		matches,
	}
}

function initialDesignLoad(
	initialDocument?: DesignDocument,
): InitialDesignLoad {
	if (initialDocument !== undefined)
		return { document: initialDocument, preserveInvalidStorage: false }
	const storage = browserLocalStorage()
	if (storage !== null) {
		const stored = readStoredDesignDocument(storage)
		if (stored.status === "loaded")
			return { document: stored.document, preserveInvalidStorage: false }
		if (stored.status === "invalid")
			return {
				document: createInitialDocument(),
				preserveInvalidStorage: true,
			}
	}
	return {
		document: createInitialDocument(),
		preserveInvalidStorage: false,
	}
}

function initialDesignPersistence(
	initialDocument: DesignDocument | undefined,
	sourceSession: DesignSourceSession | undefined,
): DesignPersistenceState {
	const state = createDesignPersistenceState(
		sourceSession?.initialRevision ?? null,
	)
	if (sourceSession === undefined) return state
	const namespace =
		sourceSession.projectId === undefined
			? undefined
			: `${sourceSession.workspaceId ?? "legacy-workspace"}:${sourceSession.projectId}`
	const storage = browserLocalStorage(namespace)
	if (storage === null) return state
	let draft = readDesignRecoveryDraft(storage)
	if (draft === null && sourceSession.allowLegacyRecovery) {
		const legacyStorage = browserLocalStorage()
		if (legacyStorage !== null) {
			const legacyDraft = readDesignRecoveryDraft(legacyStorage)
			if (legacyDraft !== null) {
				draft = legacyDraft
				writeDesignRecoveryDraft(storage, legacyDraft)
				clearDesignRecoveryDraft(legacyStorage)
			}
		}
	}
	if (draft === null) return state
	const durableDocument = initialDocument ?? createInitialDocument()
	if (!isDesignRecoveryDraftNewer(draft, durableDocument)) {
		clearDesignRecoveryDraft(storage)
		return state
	}
	return reduceDesignPersistence(state, { type: "recovery-found", draft })
}

function browserLocalStorage(namespace?: string): Storage | null {
	try {
		if (typeof localStorage === "undefined") return null
		if (namespace === undefined) return localStorage
		const prefix = `create-design:project:${encodeURIComponent(namespace)}:`
		return {
			get length() {
				return localStorage.length
			},
			clear: () => undefined,
			getItem: (key) => localStorage.getItem(prefix + key),
			key: (index) => localStorage.key(index),
			removeItem: (key) => localStorage.removeItem(prefix + key),
			setItem: (key, value) => localStorage.setItem(prefix + key, value),
		}
	} catch {
		return null
	}
}

const DESIGN_MOVE_ARTWORK_WITH_ARTBOARD_KEY =
	"create-design:move-artwork-with-artboard:v1"
function initialDesignGuidesVisible(): boolean {
	try {
		return (
			browserLocalStorage()?.getItem(DESIGN_GUIDES_VISIBLE_STORAGE_KEY) !==
			"false"
		)
	} catch {
		return true
	}
}

function initialMoveArtworkWithArtboard(): boolean {
	try {
		return (
			browserLocalStorage()?.getItem(DESIGN_MOVE_ARTWORK_WITH_ARTBOARD_KEY) ===
			"true"
		)
	} catch {
		return false
	}
}

function editableTarget(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLInputElement ||
		target instanceof HTMLTextAreaElement ||
		target instanceof HTMLSelectElement ||
		(target instanceof HTMLElement && target.isContentEditable)
	)
}

function persistenceLabel(state: DesignPersistenceState): string {
	switch (state.status) {
		case "saved":
			return state.durableRevision === null
				? "Saved locally."
				: `Saved at source revision ${state.durableRevision}.`
		case "dirty":
			return "Unsaved changes."
		case "queued":
			return "Changes queued to save."
		case "saving":
			return "Saving changes."
		case "conflicted":
			return state.message ?? "Save conflict. Your local design is preserved."
		case "invalid-external-source":
			return "External source is invalid. The last valid design remains open."
		case "recoverable-draft":
			return "A recovery draft is available. It has not been saved."
	}
}

function contextualHelp(tool: DesignTool, editingGroup: boolean): string {
	if (tool === "guide")
		return "Click point A, then point B · Shift constrains to 15° increments · Escape cancels"
	if (tool === "pen")
		return "Click for corners · Drag for curves · Click start to close · Enter or Escape finishes open"
	if (tool === "knife")
		return "Click an authored path segment to cut it · Cuts preserve straight and cubic geometry · K activates Knife"
	if (tool === "rect" || tool === "ellipse")
		return "Drag to draw · Shift constrains · Alt draws from center"
	if (tool === "transform")
		return "Drag corner handles to resize both axes · Drag side handles to resize one axis · Shift preserves proportions · Alt resizes from center · Use numeric Transform controls for keyboard access"
	if (tool === "perspective")
		return "Click or marquee to select · Shift/Command/Ctrl-click toggles selection · Drag corners for perspective · Alt/Option resizes the acquired whole side about its midpoint: horizontal motion chooses the top/bottom side, vertical motion chooses the left/right side · Shift constrains and latches that side until release · Edge controls skew; Alt/Option mirrors edge skew · Escape cancels"
	if (tool === "text")
		return "Click to insert point text · Type in the native editor · Escape exits text editing"
	if (tool === "area-text")
		return "Drag to create a text frame · Type in the native editor · Escape exits text editing"
	if (tool === "direct")
		return "Click path nodes or handles to edit them · Alt/Option-click a straight edge to add Bézier handles · Double-click an edge to select its contour · Select a live rectangle to convert it explicitly before editing its corners"
	if (editingGroup)
		return "Editing group contents · Double-click nested groups · Escape exits group"
	return `Drag objects to move · Alt/Option-drag to copy · ${MOD_KEY_LABEL}+D duplicates with offset · ${MOD_KEY_LABEL}+[ / ] changes stacking · ${ALT_KEY_LABEL}+${MOD_KEY_LABEL}+[ / ] sends to back/front · Double-click a group to edit contents · F shows transform handles · X targets fill or stroke · Shift-X swaps one object's paints · ${MOD_KEY_LABEL}+X cuts`
}

const DESIGN_TRANSFORM_HANDLES = [
	"nw",
	"n",
	"ne",
	"e",
	"se",
	"s",
	"sw",
	"w",
] as const satisfies readonly Exclude<
	VectorTransformHandle,
	"move" | "rotation"
>[]

const DESIGN_PERSPECTIVE_HANDLES = [
	"nw",
	"n",
	"ne",
	"e",
	"se",
	"s",
	"sw",
	"w",
] as const satisfies readonly PerspectiveHandle[]

const PERSPECTIVE_HANDLE_LABELS: Readonly<Record<PerspectiveHandle, string>> = {
	nw: "top-left perspective corner",
	n: "top skew edge",
	ne: "top-right perspective corner",
	e: "right skew edge",
	se: "bottom-right perspective corner",
	s: "bottom skew edge",
	sw: "bottom-left perspective corner",
	w: "left skew edge",
}

/* eslint-disable lasertag/render-tag-with-own-name -- This component returns a Konva Group, not a DOM custom element. */
function PerspectiveSelectionCage(props: {
	readonly quad: PerspectiveQuad
	readonly inverseScale: number
	readonly color: string
	readonly onHandlePointerDown: (
		handle: PerspectiveHandle,
		event: KonvaEventObject<PointerEvent>,
	) => void
	readonly onHandlePointerEnter: (handle: PerspectiveHandle) => void
	readonly onHandlePointerLeave: () => void
}): SpaElement {
	return (
		<Group name="perspective-transform-cage">
			<Line
				name="perspective-cage-outline"
				points={props.quad.flatMap(({ x, y }) => [x, y])}
				closed
				fill={props.color}
				opacity={0.06}
				stroke={props.color}
				strokeWidth={1.5 * props.inverseScale}
				listening={false}
			/>
			{DESIGN_PERSPECTIVE_HANDLES.map((handle) => {
				const point = perspectiveHandlePoint(props.quad, handle)
				return (
					<Rect
						key={handle}
						name={`perspective-handle perspective-handle-${handle}`}
						x={point.x}
						y={point.y}
						width={(handle.length === 1 ? 12 : 10) * props.inverseScale}
						height={(handle.length === 1 ? 7 : 10) * props.inverseScale}
						offsetX={(handle.length === 1 ? 6 : 5) * props.inverseScale}
						offsetY={(handle.length === 1 ? 3.5 : 5) * props.inverseScale}
						fill="#fff"
						stroke={props.color}
						strokeWidth={1.5 * props.inverseScale}
						onPointerDown={(event) => props.onHandlePointerDown(handle, event)}
						onMouseEnter={() => props.onHandlePointerEnter(handle)}
						onMouseLeave={() => props.onHandlePointerLeave()}
					/>
				)
			})}
		</Group>
	)
}
/* eslint-enable lasertag/render-tag-with-own-name */

/** The shared canvas cursor that stands for a design tool over empty canvas. */
function stageCursorTool(
	tool: DesignTool,
): Parameters<typeof canvasToolCursor>[0] {
	switch (tool) {
		case "direct":
		case "text":
			return "select"
		case "artboard":
		case "area-text":
			return "rect"
		case "perspective":
			return "transform"
		case "guide":
			return "pen"
		default:
			return tool
	}
}

function designTransformHandleCursor(
	handle: VectorTransformHandle,
): CanvasCursor {
	switch (handle) {
		case "n":
		case "s":
			return "ns-resize"
		case "e":
		case "w":
			return "ew-resize"
		case "nw":
		case "se":
			return "nwse-resize"
		case "ne":
		case "sw":
			return "nesw-resize"
		case "rotation":
			return "grab"
		case "move":
			return "move"
	}
}

function perspectiveHandleCursor(handle: PerspectiveHandle): CanvasCursor {
	if (handle === "n" || handle === "s") return "ew-resize"
	if (handle === "e" || handle === "w") return "ns-resize"
	return designTransformHandleCursor(handle)
}

function uniqueTextFonts(
	fonts: readonly DesignFontReference[],
): readonly DesignFontReference[] {
	return [
		...new Map(
			fonts.map((font) => [font.id, Object.freeze({ ...font })]),
		).values(),
	].toSorted((left, right) =>
		left.family.localeCompare(right.family, undefined, { sensitivity: "base" }),
	)
}

function registerDesignTextFontResources(
	textService: DesignTextService,
	resources: readonly DesignSourceFontResource[],
): Readonly<{
	resources: readonly DesignSourceFontResource[]
	errors: readonly string[]
}> {
	const errors: string[] = []
	const registered = resources.filter(({ bytes, reference }) => {
		const error = textService
			.registerFont(reference, bytes)
			.find(({ severity }) => severity === "error")
		if (error === undefined) return true
		errors.push(`Could not load ${reference.family}: ${error.message}`)
		return false
	})
	return { resources: registered, errors }
}

/** The effect behind the canvas image map: decode, publish, and release. */
function loadDesignCanvasImages(
	document: DesignDocument,
	resources: readonly DesignImageResource[],
	setImages: (images: ReadonlyMap<string, HTMLImageElement>) => void,
): () => void {
	const next = new Map<string, HTMLImageElement>()
	const urls: string[] = []
	let active = true
	const resourcesById = new Map(
		resources.map((resource) => [resource.id, resource]),
	)
	const sources = new Map(
		document.objects.flatMap((object) =>
			object.geometry.kind === "image"
				? [[object.geometry.source.id, object.geometry.source] as const]
				: [],
		),
	)
	for (const [id, source] of sources) {
		const resource = resourcesById.get(id)
		const url =
			resource === undefined
				? source.kind === "linked"
					? source.href
					: null
				: URL.createObjectURL(
						new Blob([resource.bytes.slice().buffer], {
							type: resource.mediaType,
						}),
					)
		if (url === null) continue
		if (resource !== undefined) urls.push(url)
		const image = new globalThis.Image()
		image.onload = () => {
			if (!active) return
			next.set(id, image)
			setImages(new Map(next))
		}
		image.src = url
	}
	return () => {
		active = false
		for (const url of urls) URL.revokeObjectURL(url)
	}
}

export type DesignApplicationProps = Readonly<{
	children?: Children
	imageResources?: readonly DesignImageResource[]
	initialDocument?: DesignDocument
	pathfinderWorkerClient?: PathfinderWorkerClient
	sourceSession?: DesignSourceSession
	onProjectChange?: (projectId: string) => void
	textService?: DesignTextService
}>

type InitialDesignLoad = Readonly<{
	document: DesignDocument
	preserveInvalidStorage: boolean
}>

function pathfinderOperationLabel(
	command: DesignPartitionPathfinderCommand,
): string {
	switch (command) {
		case "pathfinder-divide":
			return "Divide"
		case "pathfinder-trim":
			return "Trim"
		case "pathfinder-merge":
			return "Merge"
		case "pathfinder-crop":
			return "Crop"
		case "pathfinder-outline":
			return "Outline"
	}
}

const sameStringSelection = (
	left: readonly string[],
	right: readonly string[],
): boolean =>
	left.length === right.length &&
	left.every((value, index) => value === right[index])

const sameDirectSelection = (
	left: readonly DesignDirectSelectionTarget[],
	right: readonly DesignDirectSelectionTarget[],
): boolean =>
	left.length === right.length &&
	left.every(
		(value, index) =>
			directSelectionKey(value) === directSelectionKey(right[index]!),
	)

export function DesignApplication(props: DesignApplicationProps): SpaElement {
	const initialLoad = initialDesignLoad(props.initialDocument)
	const textRuntime = ((): Readonly<{
		service: DesignTextService
		registration: ReturnType<typeof registerDesignTextFontResources>
	}> => {
		const service = props.textService ?? createDesignTextService()
		const registration = registerDesignTextFontResources(
			service,
			props.sourceSession?.fonts ?? [],
		)
		return { service, registration }
	})()
	const persistence = initialDesignPersistence(
		props.initialDocument,
		props.sourceSession,
	)
	const storage = browserLocalStorage()
	const browserFontLoadingSupported =
		typeof globalThis.FontFace !== "undefined" &&
		globalThis.document?.fonts !== undefined
	const initialTextFonts = uniqueTextFonts(
		textRuntime.registration.resources.map(({ reference }) => reference),
	)
	const editorState = createDesignEditorState({
		document: initialLoad.document,
		persistence,
		textService: textRuntime.service,
		ui: {
			// Browser faces load asynchronously; fonts become available as they do.
			activeTextFontId: browserFontLoadingSupported
				? null
				: (initialTextFonts[0]?.id ?? null),
			alternateHotbarSlots:
				parseHotbarSlots(
					storage?.getItem(DESIGN_ALTERNATE_HOTBAR_STORAGE_KEY) ?? null,
				) ?? DEFAULT_DESIGN_ALTERNATE_HOTBAR_SLOTS,
			announcement: persistenceLabel(persistence),
			availableTextFonts: browserFontLoadingSupported ? [] : initialTextFonts,
			canvasDimmerPreference: readCanvasDimmerPreference(storage),
			guidesVisible: initialDesignGuidesVisible(),
			hotbarSlots:
				parseHotbarSlots(storage?.getItem(DESIGN_HOTBAR_STORAGE_KEY) ?? null) ??
				DEFAULT_DESIGN_HOTBAR_SLOTS,
			imageResources: props.imageResources ?? props.sourceSession?.images ?? [],
			linkedArtboards: props.sourceSession?.linkedArtboards ?? [],
			moveArtworkWithArtboard: initialMoveArtworkWithArtboard(),
			prefersLightColorScheme: browserPrefersLightColorScheme(),
			...(props.sourceSession?.projectId === undefined
				? {}
				: { sourceProjectId: props.sourceSession.projectId }),
			status: `Ready — draw a shape or press ${MOD_KEY_LABEL}+Shift+P for commands.`,
			textFontResources: textRuntime.registration.resources,
			tilingLayout:
				(parseTilingLayout(
					storage?.getItem(`${DESIGN_TILING_STORAGE_KEY}:draft:v1`) ?? null,
				) as TilingLayout<DesignTileKind> | null) ??
				DEFAULT_DESIGN_TILING_LAYOUT,
		},
	})
	installUiStates(editorState.silo, designEditorUiStates)
	return (
		// The boundary is an implementation wrapper; the child owns the custom root.
		// eslint-disable-next-line lasertag/render-tag-with-own-name
		<Root store={editorState.silo.store}>
			<DesignApplicationContent
				{...props}
				editorState={editorState}
				initialLoad={initialLoad}
				initialTextFontRegistration={textRuntime.registration}
				textService={textRuntime.service}
			/>
		</Root>
	)
}

type DesignApplicationContentProps = Omit<
	DesignApplicationProps,
	"textService"
> &
	Readonly<{
		editorState: DesignEditorState
		initialLoad: InitialDesignLoad
		initialTextFontRegistration: ReturnType<
			typeof registerDesignTextFontResources
		>
		textService: DesignTextService
	}>

function DesignApplicationContent(
	props: DesignApplicationContentProps,
): Children {
	const ui = props.editorState.ui.states
	const {
		setCanvasDimmerPreference,
		setPrefersLightColorScheme,

		setCanvasImages,
		setTool,
		setSelection,
		setKeyObjectId,
		setAlignmentTargetState,
		setImageResources,
		setLinkedArtboards,
		setSelectedBlendId,
		setEditingTextId,
		setTextSelectionRange,
		setGroupScope,
		setSelectedLayerId,
		setActiveArtboardId,
		setDirectSelection,
		setMoveArtworkWithArtboardState,
		setPreviewArtboardDocument,
		setCurrentAppearance,
		setAppearanceTarget,
		setSelectedSwatchId,
		setPaletteOpen,
		setHotbarSlots,
		setAlternateHotbarSlots,
		setTilingLayout,
		setHelpOpen,
		setCurvatureCombEnabled,
		setCurvatureCombSize,
		setCurvatureCombIntensity,
		setCurvatureCombSide,
		setTransformCursor,
		setTileCommandRequest,
		setTilingStatus,
		setStatus,
		setActivePathfinder,
		setAnnouncement,
		setPreviewObjects,
		setGesturePreview,
		setPerspectiveCage,
		setCommittedPerspectiveCage,
		setPenPoints,
		setPenProspectiveSegment,
		setCanvasViewport,
		setCanvasView,
		setActiveSnapGuides,
		setSnapSettings,
		setSelectedGuideId,
		setGuidesVisible,
		setGuidePreview,
		setGuidePlot,
		setTextFontResources,
		setAvailableTextFonts,
		setActiveTextFontId,
		setTextFontRevision,
		setMoveCopyPlan,
		setCreatingArtboardId,
		setPanning,
	} = props.editorState.ui.actions
	const getCanvasDimmerPreference = useGetter(ui.canvasDimmerPreferenceAtom)
	const getPrefersLightColorScheme = useGetter(ui.prefersLightColorSchemeAtom)
	const getApplicationElement = useGetter(ui.applicationElementAtom)
	const applicationElementRef = useRef(ui.applicationElementAtom)
	const getCanvasTheme = useDesignCanvasTheme(getApplicationElement, () =>
		resolveCanvasDimmer(
			getCanvasDimmerPreference(),
			getPrefersLightColorScheme(),
		),
	)
	const { editorState, initialLoad } = props
	const getVersionControl = useDesignVersionControl(
		() => props.sourceSession?.versionControl,
	)
	const updatePersistence = editorState.actions.updatePersistence
	const getDocument = useGetter(editorState.states.documentSelector)
	const getPersistence = useGetter(editorState.states.persistenceAtom)
	const documentHistory = useTimeline(editorState.documentTimeline)
	const redoDocument = documentHistory.redo
	const undoDocument = documentHistory.undo
	const getTool = useGetter(ui.toolAtom)
	const getObjectSelection = useGetter(ui.objectSelectionAtom)
	const getKeyObjectId = useGetter(ui.keyObjectIdAtom)
	const getAlignmentTarget = useGetter(ui.alignmentTargetAtom)
	const getLinkedArtboards = useGetter(ui.linkedArtboardsAtom)
	const getSelectedBlendId = useGetter(ui.selectedBlendIdAtom)
	const getEditingTextId = useGetter(ui.editingTextIdAtom)
	const getTextSelectionRange = useGetter(ui.textSelectionRangeAtom)
	const getGroupScope = useGetter(ui.groupScopeAtom)
	const getActiveArtboardId = useGetter(ui.activeArtboardIdAtom)
	const getDirectSelection = useGetter(ui.directSelectionAtom)
	const getMoveArtworkWithArtboard = useGetter(ui.moveArtworkWithArtboardAtom)
	const getPreviewArtboardDocument = useGetter(ui.previewArtboardDocumentAtom)
	const pathCommandSelections = new WeakMap<
		DesignDocument,
		Readonly<{
			objectSelection: readonly string[]
			directSelection: readonly DesignDirectSelectionTarget[]
			blendId?: string
			layerId?: string
			groupScope?: readonly string[]
		}>
	>()
	const historySelections = new Map<
		number,
		Readonly<{
			objectSelection: readonly string[]
			directSelection: readonly DesignDirectSelectionTarget[]
			blendId?: string
			layerId?: string
			groupScope?: readonly string[]
		}>
	>()
	let pendingHistorySelection: number | null = null
	let restoringHistorySelection = false
	const getAppearanceTarget = useGetter(ui.appearanceTargetAtom)
	const getSelectedSwatchId = useGetter(ui.selectedSwatchIdAtom)
	const getPaletteOpen = useGetter(ui.paletteOpenAtom)
	const getHotbarSlots = useGetter(ui.hotbarSlotsAtom)
	const getAlternateHotbarSlots = useGetter(ui.alternateHotbarSlotsAtom)
	const getTilingLayout = useGetter(ui.tilingLayoutAtom)
	const getHelpOpen = useGetter(ui.helpOpenAtom)
	const getCurvatureCombEnabled = useGetter(ui.curvatureCombEnabledAtom)
	const getCurvatureCombSize = useGetter(ui.curvatureCombSizeAtom)
	const getCurvatureCombIntensity = useGetter(ui.curvatureCombIntensityAtom)
	const getCurvatureCombSide = useGetter(ui.curvatureCombSideAtom)
	const getTransformCursor = useGetter(ui.transformCursorAtom)
	const getTileCommandRequest = useGetter(ui.tileCommandRequestAtom)
	const getTilingStatus = useGetter(ui.tilingStatusAtom)
	let uiLayoutControl: UiLayoutControlHandle | null = null
	const getStatus = useGetter(ui.statusAtom)
	const getActivePathfinder = useGetter(ui.activePathfinderAtom)
	const getAnnouncement = useGetter(ui.announcementAtom)
	let announcedStatus = getStatus()
	const getGesturePreview = useGetter(ui.gesturePreviewAtom)
	const getPerspectiveCage = useGetter(ui.perspectiveCageAtom)
	const getPenPoints = useGetter(ui.penPointsAtom)
	const getPenProspectiveSegment = useGetter(ui.penProspectiveSegmentAtom)
	const getCanvasViewport = useGetter(ui.canvasViewportAtom)
	const getCanvasView = useGetter(ui.canvasViewAtom)
	const getActiveSnapGuides = useGetter(ui.activeSnapGuidesAtom)
	const getSnapSettings = useGetter(ui.snapSettingsAtom)
	const getSelectedGuideId = useGetter(ui.selectedGuideIdAtom)
	const getGuidesVisible = useGetter(ui.guidesVisibleAtom)
	const getGuidePreview = useGetter(ui.guidePreviewAtom)
	const getGuidePlot = useGetter(ui.guidePlotAtom)
	let artboardWrap: HTMLElement | null = null
	let commandCenter: HTMLButtonElement | null = null
	let helpButton: HTMLButtonElement | null = null
	let activeGesture: CanvasGesture | null = null
	let creationSnapStatus = false
	let groupClickCandidate: GroupClickCandidate | null = null
	let groupPointerPress: GroupPointerPress | null = null
	let pendingGroupEntry: string | null = null
	let announcedPersistenceStatus = getPersistence().status
	let serializedDocument = JSON.stringify(getDocument())
	let preserveInvalidStorage = initialLoad.preserveInvalidStorage
	const saveDocuments = new Map<number, DesignDocument>()
	let pathfinderTask: Readonly<{
		generation: number
		sourceDocument: DesignDocument
		task: PathfinderWorkerTask
	}> | null = null
	let pathfinderGeneration = 0
	let idSequence = 0
	let tileCommandSequence = 0
	const textService = props.textService
	const initialTextFontResources = props.initialTextFontRegistration.resources
	const browserFontLoadingSupported =
		typeof globalThis.FontFace !== "undefined" &&
		globalThis.document?.fonts !== undefined
	const getTextFontResources = useGetter(ui.textFontResourcesAtom)
	const getAvailableTextFonts = useGetter(ui.availableTextFontsAtom)
	const getActiveTextFontId = useGetter(ui.activeTextFontIdAtom)
	let registeredTextFontIds: ReadonlySet<string> = new Set(
		initialTextFontResources.map(({ reference }) => reference.id),
	)
	const browserTextFonts = new Map<
		string,
		Readonly<{
			cssFamily: string
			face: FontFace
			fontSet: FontFaceSet
			revision: string
		}>
	>()
	let sourceTextFontResources = props.sourceSession?.fonts
	let browserTextFontGeneration = 0
	const getTextFontRevision = useGetter(ui.textFontRevisionAtom)
	const getPanning = useGetter(ui.panningAtom)
	// The scene renders three facts about the gesture in flight; the gesture
	// itself is bookkeeping.
	const setGesture = (next: CanvasGesture | null): void => {
		activeGesture = next
		setMoveCopyPlan(
			next?.kind === "move" && next.state.modifiers.altKey ? next.copy : null,
		)
		setCreatingArtboardId(
			next?.kind === "artboard" && next.mode === "create"
				? next.original.id
				: null,
		)
		setPanning(next?.kind === "pan")
	}
	const pathfinderClient =
		props.pathfinderWorkerClient ?? createPathfinderWorkerClient()
	const pngDownloadManager = createPngDownloadManager()
	onCleanup(() => pngDownloadManager.dispose())
	const gesturePolicy = DESIGN_VECTOR_GESTURE_POLICY
	const getSourceSession = (): DesignSourceSession | undefined =>
		props.sourceSession
	const getCanvasDimmer = useGetter(ui.canvasDimmerSelector)
	const getDimmerTokens = useGetter(ui.dimmerTokensSelector)
	const getProjectStorage = () => {
		const sourceSession = getSourceSession()
		return browserLocalStorage(
			sourceSession?.projectId === undefined
				? undefined
				: `${sourceSession.workspaceId ?? "legacy-workspace"}:${sourceSession.projectId}`,
		)
	}
	const getHistoryAt = (): number => documentHistory.getCursor()
	const getHistoryLength = (): number => documentHistory.getLength()
	const getHistory = () => {
		const historyAt = getHistoryAt()
		const historyLength = getHistoryLength()
		return {
			canRedo: historyAt < historyLength,
			canUndo: historyAt > 0,
		}
	}
	const getLinkedResolution = useGetter(ui.linkedResolutionSelector)
	const getExportableDocument = useGetter(ui.exportableDocumentSelector)
	const getRuntimeImageResources = useGetter(ui.runtimeImageResourcesSelector)
	// The runtime resources are rederived with the linked document, so one
	// identity stands for both.
	onCommit(getRuntimeImageResources, (runtimeImageResources) =>
		loadDesignCanvasImages(
			getExportableDocument(),
			runtimeImageResources,
			setCanvasImages,
		),
	)
	onMount(() => {
		onCleanup(subscribeToPreferredColorScheme(setPrefersLightColorScheme))
	})
	onCommit(getCanvasDimmerPreference, (canvasDimmerPreference) => {
		writeCanvasDimmerPreference(browserLocalStorage(), canvasDimmerPreference)
	})
	const getUiLayout = useGetter(ui.uiLayoutSelector)
	const applyUiLayout = (record: UiLayoutRecordV1) => {
		if (record.product !== "create-design") return
		setTilingLayout(record.state.tiling as TilingLayout<DesignTileKind>)
		setHotbarSlots(record.state.hotbars.primary as HotbarSlots)
		setAlternateHotbarSlots(record.state.hotbars.alternate as HotbarSlots)
		setCanvasDimmerPreference(
			record.state.preferences.canvasDimmer === null
				? { kind: "system" }
				: { kind: "explicit", value: record.state.preferences.canvasDimmer },
		)
	}
	onCommit(getHotbarSlots, (hotbarSlots) => {
		try {
			browserLocalStorage()?.setItem(
				DESIGN_HOTBAR_STORAGE_KEY,
				JSON.stringify(hotbarSlots),
			)
		} catch {
			// Hotbar persistence is best-effort in restricted browsing contexts.
		}
	})
	onCommit(getAlternateHotbarSlots, (alternateHotbarSlots) => {
		try {
			browserLocalStorage()?.setItem(
				DESIGN_ALTERNATE_HOTBAR_STORAGE_KEY,
				JSON.stringify(alternateHotbarSlots),
			)
		} catch {
			// Hotbar persistence is best-effort in restricted browsing contexts.
		}
	})
	onCommit(getStatus, (status) => {
		if (announcedStatus === status) return
		announcedStatus = status
		setAnnouncement(status)
	})
	onCommit(getGuidesVisible, (guidesVisible) => {
		try {
			browserLocalStorage()?.setItem(
				DESIGN_GUIDES_VISIBLE_STORAGE_KEY,
				String(guidesVisible),
			)
		} catch {
			// Guide visibility persistence is best-effort in restricted contexts.
		}
	})
	const getRuntimeTextFontResources = useGetter(
		ui.runtimeTextFontResourcesSelector,
	)
	const unregisterBrowserTextFont = (fontId: string): void => {
		const browserFont = browserTextFonts.get(fontId)
		if (browserFont === undefined) return
		browserFont.fontSet.delete(browserFont.face)
		browserTextFonts.delete(fontId)
	}
	const loadBrowserTextFont = async (
		reference: DesignFontReference,
		bytes: Uint8Array,
	): Promise<Readonly<{
		cssFamily: string
		face: FontFace
		fontSet: FontFaceSet
		revision: string
	}> | null> => {
		const FontFaceConstructor = globalThis.FontFace
		const fontSet = globalThis.document?.fonts
		if (typeof FontFaceConstructor === "undefined" || fontSet === undefined)
			return null
		const cssFamily = designTextBrowserFontFamily(reference)
		const face = new FontFaceConstructor(cssFamily, bytes.slice().buffer, {
			style: "normal",
			weight: "1 1000",
		})
		const loadedFace = await face.load()
		return {
			cssFamily: loadedFace.family,
			face: loadedFace,
			fontSet,
			revision: String(reference.revision ?? "unversioned"),
		}
	}
	const activateBrowserTextFont = (
		reference: DesignFontReference,
		browserFont: Awaited<ReturnType<typeof loadBrowserTextFont>>,
	): void => {
		if (browserFont === null) return
		unregisterBrowserTextFont(reference.id)
		browserFont.fontSet.add(browserFont.face)
		const declaration = `1px ${designTextCssFontFamily(browserFont.cssFamily)}`
		if (
			typeof browserFont.fontSet.check === "function" &&
			!browserFont.fontSet.check(declaration, "Hamburgefontsiv")
		) {
			browserFont.fontSet.delete(browserFont.face)
			throw new Error(
				`The browser did not make ${reference.family} ready for text rendering.`,
			)
		}
		browserTextFonts.set(reference.id, browserFont)
	}
	const registerHeadlessTextFontResources = (
		resources: readonly DesignSourceFontResource[],
	): void => {
		const registration = registerDesignTextFontResources(textService, resources)
		const nextIds = new Set(
			registration.resources.map(({ reference }) => reference.id),
		)
		for (const fontId of registeredTextFontIds) {
			if (nextIds.has(fontId)) continue
			textService.unregisterFont(fontId)
			unregisterBrowserTextFont(fontId)
		}
		registeredTextFontIds = nextIds
		setTextFontResources(registration.resources)
		if (!browserFontLoadingSupported) {
			const references = uniqueTextFonts(
				registration.resources.map(({ reference }) => reference),
			)
			setAvailableTextFonts(references)
			setActiveTextFontId((current) =>
				references.some(({ id }) => id === current)
					? current
					: (references[0]?.id ?? null),
			)
		}
		setTextFontRevision((revision) => revision + 1)
		if (registration.errors.length > 0) setStatus(registration.errors.join(" "))
	}
	onCommit(
		() => props.sourceSession?.fonts,
		(resources) => {
			if (sourceTextFontResources === resources) return
			sourceTextFontResources = resources
			registerHeadlessTextFontResources(resources ?? [])
		},
	)
	onCommit(
		() => getLinkedResolution().fontResources,
		(fontResources) => {
			const registered = fontResources.flatMap((resource) =>
				textService
					.registerFont(resource.reference, resource.bytes)
					.some(({ severity }) => severity === "error")
					? []
					: [resource.reference.id],
			)
			setTextFontRevision((revision) => revision + 1)
			return () => {
				for (const fontId of registered) textService.unregisterFont(fontId)
			}
		},
	)
	// Rederived whenever the authored or the linked font resources change.
	onCommit(getRuntimeTextFontResources, (runtimeTextFontResources) => {
		const textFontResources = getTextFontResources()

		if (!browserFontLoadingSupported) return
		const generation = browserTextFontGeneration + 1
		browserTextFontGeneration = generation
		const authoredFontIds = new Set(
			textFontResources.map(({ reference }) => reference.id),
		)
		const resourceKeys = new Map(
			runtimeTextFontResources.map(({ reference }) => [
				reference.id,
				String(reference.revision ?? "unversioned"),
			]),
		)
		const alreadyReady = uniqueTextFonts(
			runtimeTextFontResources.flatMap(({ reference }) => {
				const browserFont = browserTextFonts.get(reference.id)
				return browserFont?.revision === resourceKeys.get(reference.id)
					? authoredFontIds.has(reference.id)
						? [reference]
						: []
					: []
			}),
		)
		setAvailableTextFonts(alreadyReady)
		setActiveTextFontId((current) =>
			alreadyReady.some(({ id }) => id === current)
				? current
				: (alreadyReady[0]?.id ?? null),
		)
		void (async () => {
			const readyResources = await Promise.all(
				runtimeTextFontResources.map(async (resource) => {
					const current = browserTextFonts.get(resource.reference.id)
					if (
						current?.revision ===
						String(resource.reference.revision ?? "unversioned")
					)
						return { resource, browserFont: current, alreadyActive: true }
					try {
						const browserFont = await loadBrowserTextFont(
							resource.reference,
							resource.bytes,
						)
						return { resource, browserFont, alreadyActive: false }
					} catch (error) {
						return { resource, error }
					}
				}),
			)
			if (generation !== browserTextFontGeneration) return
			const failures: string[] = []
			const activated: typeof readyResources = []
			for (const result of readyResources) {
				if ("error" in result) {
					failures.push(
						`Could not load ${result.resource.reference.family} in the browser: ${result.error instanceof Error ? result.error.message : String(result.error)}`,
					)
					continue
				}
				try {
					if (!result.alreadyActive)
						activateBrowserTextFont(
							result.resource.reference,
							result.browserFont,
						)
					activated.push(result)
				} catch (error) {
					failures.push(
						`Could not load ${result.resource.reference.family} in the browser: ${error instanceof Error ? error.message : String(error)}`,
					)
				}
			}
			for (const fontId of [...browserTextFonts.keys()])
				if (!resourceKeys.has(fontId)) unregisterBrowserTextFont(fontId)
			const references = uniqueTextFonts(
				activated.flatMap(({ resource }) =>
					authoredFontIds.has(resource.reference.id)
						? [resource.reference]
						: [],
				),
			)
			setAvailableTextFonts(references)
			setActiveTextFontId((current) =>
				references.some(({ id }) => id === current)
					? current
					: (references[0]?.id ?? null),
			)
			setTextFontRevision((revision) => revision + 1)
			if (failures.length > 0) setStatus(failures.join(" "))
		})()
	})
	onMount(() => {
		if (props.initialTextFontRegistration.errors.length > 0)
			setStatus(props.initialTextFontRegistration.errors.join(" "))
	})
	onCleanup(() => {
		for (const fontId of browserTextFonts.keys())
			unregisterBrowserTextFont(fontId)
	})
	const getPdfDownloadManager = useGetter(ui.pdfDownloadManagerSelector)
	const getSvgDownloadManager = useGetter(ui.svgDownloadManagerSelector)

	// Each manager is rederived with its image resources; retire the old one.
	onCommit(getPdfDownloadManager, (manager) => () => manager.dispose())
	onCommit(getSvgDownloadManager, (manager) => () => manager.dispose())
	onCleanup(() => {
		pathfinderGeneration += 1
		pathfinderTask?.task.cancel()
		pathfinderTask = null
	})
	onCommit(getPersistence, (persistence) => {
		if (announcedPersistenceStatus === persistence.status) return
		announcedPersistenceStatus = persistence.status
		if (
			persistence.status === "saved" ||
			persistence.status === "conflicted" ||
			persistence.status === "invalid-external-source" ||
			persistence.status === "recoverable-draft"
		)
			setAnnouncement(persistenceLabel(persistence))
	})
	const openTile = (kind: DesignTileKind): void => {
		tileCommandSequence += 1
		setTileCommandRequest({ id: tileCommandSequence, kind })
	}
	const updateTilingStatus = (next: TilingWorkspaceStatus) => {
		setTilingStatus((current) =>
			current.dirty === next.dirty && current.management === next.management
				? current
				: next,
		)
	}
	const openCommandPalette = (): void => {
		setHelpOpen(false)
		setPaletteOpen(true)
	}
	const closeCommandPalette = (): void => {
		setPaletteOpen(false)
		requestAnimationFrame(() => commandCenter?.focus())
	}
	const closeHelp = (): void => {
		setHelpOpen(false)
		requestAnimationFrame(() => helpButton?.focus())
	}
	const nextId = () => {
		idSequence += 1
		return `${Date.now().toString(36)}:${idSequence.toString(36)}`
	}

	const getActiveArtboard = useGetter(ui.activeArtboardSelector)
	const getCurrentGroupScope = useGetter(ui.currentGroupScopeSelector)
	const getActiveLayerId = useGetter(ui.activeLayerIdSelector)
	const getActiveHierarchyScope = useGetter(ui.activeHierarchyScopeSelector)
	const getEffectiveHierarchy = useGetter(ui.effectiveHierarchySelector)
	const getEffectivePolicyDocument = useGetter(
		ui.effectivePolicyDocumentSelector,
	)
	const getEffectiveEditableObjectIds = useGetter(
		ui.effectiveEditableObjectIdsSelector,
	)
	const reconciledKeyObjectId = (): string | null =>
		reconcileDesignKeyObject(
			getKeyObjectId(),
			getObjectSelection(),
			getEffectiveEditableObjectIds(),
		)
	onCommit(
		() => reconciledKeyObjectId() === getKeyObjectId(),
		(reconciled) => {
			if (reconciled) return
			setKeyObjectId(reconciledKeyObjectId())
			setAlignmentTargetState((current) =>
				current === "key-object" ? "selection" : current,
			)
		},
	)
	const changeAlignmentTarget = (target: DesignAlignmentTarget): void => {
		const keyObjectId = getKeyObjectId()

		if (target === "key-object" && keyObjectId === null) {
			setStatus("Click an already-selected object to make it the key object.")
			return
		}
		if (target !== "key-object") setKeyObjectId(null)
		setAlignmentTargetState(target)
	}
	const getActiveLayer = useGetter(ui.activeLayerSelector)
	const getActiveLayerUnavailableReason = useGetter(
		ui.activeLayerUnavailableReasonSelector,
	)
	const getActiveLayerPasteUnavailableReason = useGetter(
		ui.activeLayerPasteUnavailableReasonSelector,
	)

	const getSelectedObjects = useGetter(ui.selectedObjectsSelector)
	const getRetainedPerspectiveCage = useGetter(
		ui.retainedPerspectiveCageSelector,
	)
	const getCurvatureCombDisabledReason = useGetter(
		ui.curvatureCombDisabledReasonSelector,
	)
	const getCornerControlsForObject = useGetter(
		ui.cornerControlsForObjectSelector,
	)
	const getSelectedCornerControls = useGetter(ui.selectedCornerControlsSelector)
	const getSelectedUnavailableEntry = useGetter(
		ui.selectedUnavailableEntrySelector,
	)
	const getSelectedInheritedUnavailableEntry = useGetter(
		ui.selectedInheritedUnavailableEntrySelector,
	)
	const getSelectedBlend = useGetter(ui.selectedBlendSelector)
	const getSelectedBlendUnavailableEntry = useGetter(
		ui.selectedBlendUnavailableEntrySelector,
	)
	onCommit(getObjectSelection, (selection) => {
		if (selection.length > 0) setSelectedBlendId(null)
	})
	onCommit(
		() => getSelectedBlendId() !== null && getSelectedBlend() === null,
		(missing) => {
			if (missing) setSelectedBlendId(null)
		},
	)
	onCommit(
		() => [getDocument(), getObjectSelection()],
		() => {
			const document = getDocument()
			const selection = getObjectSelection()

			const layerIds = new Set(
				selection.flatMap((objectId) => {
					const layerId = designLayerIdForObject(document, objectId)
					return layerId === null ? [] : [layerId]
				}),
			)
			if (layerIds.size === 1) setSelectedLayerId([...layerIds][0]!)
		},
	)
	const getSelectedObject = useGetter(ui.selectedObjectSelector)
	const getSelectedObjectEffectiveEntry = useGetter(
		ui.selectedObjectEffectiveEntrySelector,
	)
	const getEditingTextObject = useGetter(ui.editingTextObjectSelector)
	const getEditingTextLayout = useGetter(ui.editingTextLayoutSelector)
	const getEditingTextRegisteredFamily = () => {
		const editingTextObject = getEditingTextObject()
		return editingTextObject === null
			? null
			: (browserTextFonts.get(editingTextObject.geometry.typography.font.id)
					?.cssFamily ??
					(browserFontLoadingSupported
						? null
						: editingTextObject.geometry.typography.font.family))
	}
	const getSelectedGroup = useGetter(ui.selectedGroupSelector)
	const getSelectedLockedObject = useGetter(ui.selectedLockedObjectSelector)
	const getSelectionArrangementUnitCount = useGetter(
		ui.selectionArrangementUnitCountSelector,
	)
	const getSelectionTransformDisabledReason = useGetter(
		ui.selectionTransformDisabledReasonSelector,
	)
	const getPerspectiveEligibility = useGetter(ui.perspectiveEligibilitySelector)
	const getSelectionDescription = useGetter(ui.selectionDescriptionSelector)
	const getSelectionAnnouncement = useGetter(ui.selectionAnnouncementSelector)
	// A selection change is announced unless the same update changed the status,
	// which is announced instead.
	let announcedSelection = getSelectionAnnouncement()
	let selectionStatus = getStatus()
	onCommit(
		() => `${getSelectionAnnouncement()}\0${getStatus()}`,
		() => {
			const status = getStatus()
			const selectionAnnouncement = getSelectionAnnouncement()
			const statusChanged = selectionStatus !== status
			selectionStatus = status
			if (announcedSelection === selectionAnnouncement) return
			announcedSelection = selectionAnnouncement
			if (!statusChanged) setAnnouncement(selectionAnnouncement)
		},
	)
	onCommit(
		() => getDocument().groups,
		() => {
			const document = getDocument()

			setGroupScope((current) => {
				const validIds = new Set(document.groups?.map(({ id }) => id) ?? [])
				const valid = current.filter((id) => validIds.has(id))
				return valid.length === current.length ? current : valid
			})
		},
	)
	onCommit(
		() => getDocument().objects,
		() => {
			const document = getDocument()

			const objectIds = new Set(document.objects.map(({ id }) => id))
			setSelection((current) => {
				const valid = current.filter((id) => objectIds.has(id))
				return valid.length === current.length ? current : valid
			})
			setDirectSelection((current) => {
				const valid = current.filter((target) => objectIds.has(target.objectId))
				return valid.length === current.length ? current : valid
			})
		},
	)
	onCommit(
		() => getEditingTextId() !== null && getEditingTextObject() === null,
		(missing) => {
			if (!missing) return
			setEditingTextId(null)
			setTextSelectionRange(null)
		},
	)
	const getAuthoredAppearance = useGetter(ui.authoredAppearanceSelector)
	const getFallbackSwatchId = useGetter(ui.fallbackSwatchIdSelector)
	const getAppearanceSummary = useGetter(ui.appearanceSummarySelector)
	const getAppearanceDisabledReason = useGetter(
		ui.appearanceDisabledReasonSelector,
	)
	const getStrokePropertiesDisabledReason = useGetter(
		ui.strokePropertiesDisabledReasonSelector,
	)
	const getSelectedSwatch = useGetter(ui.selectedSwatchSelector)
	const getExpansionEligibility = useGetter(ui.expansionEligibilitySelector)
	const getStrokeEligibility = useGetter(ui.strokeEligibilitySelector)
	const getBlendEligibility = useGetter(ui.blendEligibilitySelector)
	const getBlendDiagnostics = useGetter(ui.blendDiagnosticsSelector)
	const getSelectedTextObject = useGetter(ui.selectedTextObjectSelector)
	const getSelectedTextEffectiveEntry = useGetter(
		ui.selectedTextEffectiveEntrySelector,
	)
	const getTextToolsDisabledReason = useGetter(
		ui.textToolsDisabledReasonSelector,
	)
	const getActiveTextFont = useGetter(ui.activeTextFontSelector)
	const getInteractionBoundsForObject = useGetter(
		ui.interactionBoundsForObjectSelector,
	)
	const getTextOverset = useGetter(ui.textOversetSelector)
	const getTextExpansionDisabledReason = useGetter(
		ui.textExpansionDisabledReasonSelector,
	)
	const getPathCommandContext = useGetter(ui.pathCommandContextSelector)
	const getPathCommandPolicyContext = useGetter(
		ui.pathCommandPolicyContextSelector,
	)
	const getViewOptions = useGetter(ui.viewOptionsSelector)
	const getWorldScale = useGetter(ui.worldScaleSelector)
	const focusActiveArtboard = (): void => {
		const canvasViewport = getCanvasViewport()
		const activeArtboard = getActiveArtboard()

		artboardWrap?.focus()
		if (!(canvasViewport.width > 0) || !(canvasViewport.height > 0)) return
		setCanvasView(initialDesignCanvasView(canvasViewport, activeArtboard))
	}
	const fitAllArtboards = (): void => {
		const document = getDocument()
		const canvasViewport = getCanvasViewport()

		artboardWrap?.focus()
		if (!(canvasViewport.width > 0) || !(canvasViewport.height > 0)) return
		setCanvasView(
			initialDesignCanvasView(
				canvasViewport,
				allDesignArtboardsBounds(document.artboards),
			),
		)
	}
	const setMoveArtworkWithArtboard = (enabled: boolean): void => {
		setMoveArtworkWithArtboardState(enabled)
		try {
			browserLocalStorage()?.setItem(
				DESIGN_MOVE_ARTWORK_WITH_ARTBOARD_KEY,
				String(enabled),
			)
		} catch {
			// The preference remains effective for this session when storage is blocked.
		}
	}

	const commit = (next: DesignDocument): void => {
		editorState.actions.commitDocument(next)
	}
	const placeImageFile = async (file: File): Promise<void> => {
		const sourceSession = getSourceSession()
		const activeArtboard = getActiveArtboard()
		const activeHierarchyScope = getActiveHierarchyScope()

		const mediaType =
			file.type === "image/png" || /\.png$/iu.test(file.name)
				? "image/png"
				: file.type === "image/jpeg" || /\.jpe?g$/iu.test(file.name)
					? "image/jpeg"
					: null
		if (mediaType === null) {
			setStatus("Place Image supports PNG and JPEG files.")
			return
		}
		if (sourceSession?.installImage === undefined) {
			setStatus("Connect a source workspace before placing an image.")
			return
		}
		try {
			const [bytes, bitmap] = await Promise.all([
				file.arrayBuffer().then((buffer) => new Uint8Array(buffer)),
				globalThis.createImageBitmap(file),
			])
			const intrinsicWidth = bitmap.width
			const intrinsicHeight = bitmap.height
			bitmap.close()
			const id = `asset:${nextId()}`
			const resource = await sourceSession.installImage(
				id,
				bytes,
				file.name,
				mediaType,
			)
			const scale = Math.min(
				1,
				activeArtboard.width / intrinsicWidth,
				activeArtboard.height / intrinsicHeight,
			)
			const placed = placeDesignImage(
				getDocument(),
				{
					name: file.name.replace(/\.[^.]+$/u, "") || "Placed image",
					source: { kind: "embedded", id },
					mediaType,
					intrinsicWidth,
					intrinsicHeight,
					scale,
					x:
						activeArtboard.x +
						(activeArtboard.width - intrinsicWidth * scale) / 2,
					y:
						activeArtboard.y +
						(activeArtboard.height - intrinsicHeight * scale) / 2,
				},
				activeHierarchyScope,
				nextId,
			)
			setImageResources((current) => [
				...current.filter((candidate) => candidate.id !== resource.id),
				resource,
			])
			commit(placed.document)
			setSelectedBlendId(null)
			setDirectSelection([])
			setSelection([placed.object.id])
			setStatus(`Placed ${file.name} as an embedded image.`)
		} catch (error) {
			setStatus(
				`Could not place ${file.name}: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}
	const placeLinkedArtboard = (
		resource: DesignLinkedArtboardResource,
		artboard: DesignArtboard,
	): void => {
		const activeArtboard = getActiveArtboard()
		const activeHierarchyScope = getActiveHierarchyScope()

		const placed = placeDesignLinkedArtboard(
			getDocument(),
			resource,
			artboard,
			activeArtboard,
			activeHierarchyScope,
			nextId,
		)
		commit(placed.document)
		setSelectedBlendId(null)
		setDirectSelection([])
		setSelection([placed.object.id])
		setStatus(
			`Placed live artboard ${artboard.name} from ${resource.projectId}.`,
		)
	}
	const chooseImageFile = (): void => {
		const input = globalThis.document.createElement("input")
		input.type = "file"
		input.accept = ".jpg,.jpeg,.png,image/jpeg,image/png"
		input.addEventListener(
			"change",
			() => {
				const file = input.files?.[0]
				if (file !== undefined) void placeImageFile(file)
			},
			{ once: true },
		)
		input.click()
	}
	const beginTextEditing = (object: DesignObject, selectAll = false): void => {
		const availableTextFonts = getAvailableTextFonts()
		const effectiveHierarchy = getEffectiveHierarchy()

		if (object.geometry.kind !== "text") return
		const geometry = object.geometry
		const effective = effectiveHierarchy.byObjectId.get(object.id)
		if (effective !== undefined && (!effective.visible || effective.locked)) {
			setStatus(
				effectiveStateReason(effective, "editing its text") ??
					"The text object is unavailable.",
			)
			return
		}
		if (
			!availableTextFonts.some(({ id }) => id === geometry.typography.font.id)
		) {
			setStatus(
				`Load ${geometry.typography.font.family} into this workspace before editing ${object.name}.`,
			)
			return
		}
		setSelection([object.id])
		setDirectSelection([])
		setEditingTextId(object.id)
		setTextSelectionRange({
			start: selectAll ? 0 : geometry.text.length,
			end: geometry.text.length,
		})
		setStatus(`Editing ${object.name}. Escape returns to object selection.`)
	}
	const finishTextEditing = (): void => {
		const editingTextId = getEditingTextId()

		if (editingTextId === null) return
		setEditingTextId(null)
		setTextSelectionRange(null)
		setTool("select")
		requestAnimationFrame(() => artboardWrap?.focus())
		setStatus("Finished editing text.")
	}
	const setEditingText = (text: string): void => {
		const document = getDocument()
		const editingTextId = getEditingTextId()

		if (editingTextId === null) return
		const object = document.objects.find(
			(candidate) => candidate.id === editingTextId,
		)
		if (object?.geometry.kind !== "text" || object.geometry.text === text)
			return
		commit({
			...document,
			objects: document.objects.map((candidate) =>
				candidate.id === object.id
					? updateDesignText(candidate, text)
					: candidate,
			),
		})
	}
	const activateArtboard = (artboard: DesignArtboard, focus = false): void => {
		const canvasViewport = getCanvasViewport()

		setActiveArtboardId(artboard.id)
		setSelection([])
		if (focus && canvasViewport.width > 0 && canvasViewport.height > 0)
			setCanvasView(initialDesignCanvasView(canvasViewport, artboard))
	}
	const createArtboard = (): void => {
		const document = getDocument()

		const result = createDesignArtboard(document, `artboard:${nextId()}`)
		commit(result.document)
		setActiveArtboardId(result.activeArtboardId)
		setSelection([])
		setTool("artboard")
		setStatus("Created a new artboard.")
	}
	const duplicateArtboard = (): void => {
		const document = getDocument()
		const activeArtboard = getActiveArtboard()

		const result = duplicateDesignArtboard(
			document,
			activeArtboard.id,
			`artboard:${nextId()}`,
		)
		commit(result.document)
		setActiveArtboardId(result.activeArtboardId)
		setSelection([])
		setStatus(`Duplicated ${activeArtboard.name}.`)
	}
	const deleteArtboard = (): void => {
		const document = getDocument()
		const activeArtboard = getActiveArtboard()

		const result = deleteDesignArtboard(document, activeArtboard.id)
		if (result === null) {
			setStatus("A document must keep at least one artboard.")
			return
		}
		commit(result.document)
		setActiveArtboardId(result.activeArtboardId)
		setStatus(`Deleted ${activeArtboard.name}; global artwork was preserved.`)
	}
	const setArtboardProperty = (property: DesignArtboardProperties): void => {
		const document = getDocument()
		const moveArtworkWithArtboard = getMoveArtworkWithArtboard()
		const activeArtboard = getActiveArtboard()

		try {
			commit(
				updateDesignArtboard(document, activeArtboard.id, property, {
					moveIntersectingArtwork: moveArtworkWithArtboard,
				}),
			)
			setStatus(`Updated ${activeArtboard.name}.`)
		} catch (error) {
			setStatus(error instanceof Error ? error.message : "Invalid artboard.")
		}
	}
	const reorderArtboard = (direction: -1 | 1): void => {
		const document = getDocument()
		const activeArtboard = getActiveArtboard()

		const index = document.artboards.findIndex(
			({ id }) => id === activeArtboard.id,
		)
		const next = reorderDesignArtboard(
			document,
			activeArtboard.id,
			index + direction,
		)
		if (next !== document) commit(next)
	}
	const commitVectorIntent = (intent: VectorEditIntent): boolean => {
		const document = getDocument()
		const selection = getObjectSelection()
		const activeHierarchyScope = getActiveHierarchyScope()
		const activeLayerUnavailableReason = getActiveLayerUnavailableReason()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()
		const selectedInheritedUnavailableEntry =
			getSelectedInheritedUnavailableEntry()

		if (
			intent.kind === "create-object" &&
			activeLayerUnavailableReason !== null
		) {
			setStatus(activeLayerUnavailableReason)
			return false
		}
		const authoredStateIntent =
			intent.kind === "set-object-properties" &&
			intent.name === undefined &&
			(intent.hidden !== undefined || intent.locked !== undefined)
		if (
			intent.kind !== "create-object" &&
			selectedUnavailableEntry !== undefined &&
			(!authoredStateIntent || selectedInheritedUnavailableEntry !== undefined)
		) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"editing the selection",
				) ?? "The selection is unavailable.",
			)
			return false
		}
		const result = applyDesignVectorIntent(
			document,
			selection,
			intent,
			activeHierarchyScope,
		)
		if (!result.ok) {
			setStatus(result.error)
			return false
		}
		commit(result.document)
		setSelection(result.selection)
		return true
	}
	const setSelectedCornerProfiles = (
		profile: "sharp" | "circular" | "squircle",
		amount: number,
	): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const activeHierarchyScope = getActiveHierarchyScope()
		const selectedCornerControls = getSelectedCornerControls()

		let next = document
		for (const [objectId, controls] of Map.groupBy(
			selectedCornerControls,
			({ object }) => object.id,
		)) {
			const result = applyDesignVectorIntent(
				next,
				selection,
				{
					kind: "set-corner-profile",
					objectId,
					corners: controls.map(({ contour, point }) => ({
						contourId: contour.id,
						pointId: point.id,
						profile,
						amount: profile === "sharp" ? 0 : Math.max(0, amount),
					})),
				},
				activeHierarchyScope,
			)
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			next = result.document
		}
		if (next !== document) {
			commit(next)
			setStatus(
				profile === "sharp"
					? "Restored selected corners to sharp."
					: `Applied ${profile} corners at ${Math.max(0, amount)} units.`,
			)
		}
	}

	const pagePoint = (
		event: KonvaEventObject<PointerEvent | MouseEvent>,
	): CanvasPoint => {
		const canvasView = getCanvasView()
		const viewOptions = getViewOptions()

		const pointer = event.target.getStage()?.getPointerPosition() ?? {
			x: 0,
			y: 0,
		}
		return canvasToDocumentPoint(
			screenToDocument(pointer, canvasView, viewOptions),
		)
	}
	const documentPointFromClient = (
		point: Readonly<{ clientX: number; clientY: number }>,
	): CanvasPoint => {
		const canvasView = getCanvasView()
		const viewOptions = getViewOptions()

		const bounds = artboardWrap?.getBoundingClientRect()
		const screen = {
			x: point.clientX - (bounds?.left ?? 0),
			y: point.clientY - (bounds?.top ?? 0),
		}
		return canvasToDocumentPoint(
			screenToDocument(screen, canvasView, viewOptions),
		)
	}
	const screenPointFromClient = (
		point: Readonly<{ clientX: number; clientY: number }>,
	): CanvasPoint => {
		const bounds = artboardWrap?.getBoundingClientRect()
		return {
			x: point.clientX - (bounds?.left ?? 0),
			y: point.clientY - (bounds?.top ?? 0),
		}
	}
	const createGuideFromRuler = (
		axis: "x" | "y",
		event: Readonly<{ clientX: number; clientY: number }>,
	): void => {
		const document = getDocument()

		const point = documentPointFromClient(event)
		const guide = axisDesignGuide(
			`guide:${nextId()}`,
			axis,
			axis === "x" ? point.x : point.y,
		)
		commit(addDesignGuide(document, guide))
		setSelectedGuideId(guide.id)
		setStatus(
			`Created ${axis === "x" ? "vertical" : "horizontal"} guide at ${Number((axis === "x" ? guide.a.x : guide.a.y).toFixed(2))} pt.`,
		)
	}
	const getVisibleDocumentBounds = useGetter(ui.visibleDocumentBoundsSelector)
	const getHorizontalRulerTicks = useGetter(ui.horizontalRulerTicksSelector)
	const getVerticalRulerTicks = useGetter(ui.verticalRulerTicksSelector)

	const cancelCanvasGesture = (): void => {
		const gesture = activeGesture
		if (gesture?.kind === "direct") {
			setGesture(null)
			releaseDesignPointer(gesture.captureTarget, gesture.pointerId)
		}
		if (
			gesture !== null &&
			gesture.kind !== "pan" &&
			gesture.kind !== "direct" &&
			gesture.kind !== "segment-action" &&
			gesture.kind !== "corner" &&
			gesture.kind !== "artboard" &&
			gesture.kind !== "guide" &&
			gesture.kind !== "perspective"
		)
			reduceVectorGesture(
				gesture.state,
				{
					type: "pointer-cancel",
					pointerId: gesture.state.pointerId,
				},
				gesturePolicy,
			)
		setGesture(null)
		setPreviewObjects([])
		setPenPoints([])
		setPenProspectiveSegment(null)
		setGesturePreview(null)
		setPerspectiveCage(null)
		setActiveSnapGuides([])
		creationSnapStatus = false
		setPreviewArtboardDocument(null)
		setGuidePreview(null)
		setGuidePlot(null)
		setTransformCursor(null)
	}
	const finishPen = (closed = false): DesignObject | null => {
		const document = getDocument()
		const activeHierarchyScope = getActiveHierarchyScope()
		const activeLayerUnavailableReason = getActiveLayerUnavailableReason()
		const authoredAppearance = getAuthoredAppearance()

		if (activeLayerUnavailableReason !== null) {
			cancelCanvasGesture()
			setStatus(activeLayerUnavailableReason)
			return null
		}
		const points = getPenPoints()
		const object = createDesignPenObject({
			id: `object:${nextId()}`,
			name: `Pen path ${document.objects.length + 1}`,
			appearance: authoredAppearance,
			points,
			closed,
		})
		if (object === null) {
			cancelCanvasGesture()
			return null
		}
		commit(
			appendDesignHierarchyObjects(
				{ ...document, objects: [...document.objects, object] },
				[object.id],
				activeHierarchyScope,
			),
		)
		setSelection([object.id])
		setPenPoints([])
		setPenProspectiveSegment(null)
		setGesturePreview(null)
		setGesture(null)
		setStatus(
			`Created ${closed ? "closed" : "open"} ${object.name.toLowerCase()}.`,
		)
		return object
	}
	onCommit(
		() => [
			getActiveLayer().hidden,
			getActiveLayer().locked,
			getActiveLayerUnavailableReason(),
			getCurrentGroupScope(),
			getEditingTextId(),
			getEffectiveHierarchy(),
			getSelectedBlendUnavailableEntry(),
			getSelectedInheritedUnavailableEntry(),
		],
		() => {
			const editingTextId = getEditingTextId()
			const currentGroupScope = getCurrentGroupScope()
			const effectiveHierarchy = getEffectiveHierarchy()
			const activeLayer = getActiveLayer()
			const activeLayerUnavailableReason = getActiveLayerUnavailableReason()
			const selectedInheritedUnavailableEntry =
				getSelectedInheritedUnavailableEntry()
			const selectedBlendUnavailableEntry = getSelectedBlendUnavailableEntry()

			const activeScopeUnavailable =
				(activeLayer.hidden || activeLayer.locked) &&
				(currentGroupScope !== null ||
					activeGesture !== null ||
					getPenPoints().length > 0)
			if (
				selectedInheritedUnavailableEntry === undefined &&
				selectedBlendUnavailableEntry === undefined &&
				!activeScopeUnavailable
			)
				return
			cancelCanvasGesture()
			const activeTask = pathfinderTask
			if (activeTask !== null) {
				pathfinderGeneration += 1
				activeTask.task.cancel()
				pathfinderTask = null
				setActivePathfinder(null)
			}
			setSelection((current) =>
				current.filter((id) => {
					const entry = effectiveHierarchy.byObjectId.get(id)
					return entry?.visible === true && !entry.locked
				}),
			)
			setDirectSelection((current) =>
				current.filter((target) => {
					const entry = effectiveHierarchy.byObjectId.get(target.objectId)
					return entry?.visible === true && !entry.locked
				}),
			)
			if (selectedBlendUnavailableEntry !== undefined) setSelectedBlendId(null)
			if (activeScopeUnavailable) setGroupScope([])
			const editingEntry =
				editingTextId === null
					? undefined
					: effectiveHierarchy.byObjectId.get(editingTextId)
			if (
				editingEntry !== undefined &&
				(!editingEntry.visible || editingEntry.locked)
			) {
				setEditingTextId(null)
				setTextSelectionRange(null)
			}
			setStatus(
				(selectedInheritedUnavailableEntry === undefined
					? selectedBlendUnavailableEntry === undefined
						? activeLayerUnavailableReason
						: effectiveStateReason(
								selectedBlendUnavailableEntry,
								"editing the live blend",
							)
					: effectiveStateReason(
							selectedInheritedUnavailableEntry,
							"continuing the edit",
						)) ?? "The active hierarchy scope is unavailable.",
			)
		},
	)

	const selectTool = (nextTool: DesignTool): void => {
		const document = getDocument()
		const tool = getTool()
		const editingTextId = getEditingTextId()
		const currentGroupScope = getCurrentGroupScope()
		const effectiveEditableObjectIds = getEffectiveEditableObjectIds()
		const textToolsDisabledReason = getTextToolsDisabledReason()

		if (
			(nextTool === "text" || nextTool === "area-text") &&
			textToolsDisabledReason !== null
		) {
			setStatus(textToolsDisabledReason)
			return
		}
		const finishedPen =
			tool === "pen" && nextTool !== "pen" && getPenPoints().length >= 2
				? finishPen(false)
				: null
		if (finishedPen === null) cancelCanvasGesture()
		if (editingTextId !== null) {
			setEditingTextId(null)
			setTextSelectionRange(null)
		}
		if (nextTool !== "direct") setDirectSelection([])
		if (
			finishedPen === null &&
			(nextTool === "select" ||
				nextTool === "transform" ||
				nextTool === "perspective")
		)
			setSelection((current) =>
				normalizeDesignSelection(
					document,
					current,
					currentGroupScope,
					effectiveEditableObjectIds,
				),
			)
		setTool(nextTool)
		setStatus(
			finishedPen === null
				? `${DESIGN_TOOLS[nextTool].label} tool`
				: `Created open ${finishedPen.name.toLowerCase()}; ${DESIGN_TOOLS[nextTool].label} tool.`,
		)
	}
	onCommit(
		() => [getTextToolsDisabledReason(), getTool()],
		() => {
			const tool = getTool()
			const textToolsDisabledReason = getTextToolsDisabledReason()

			if (
				textToolsDisabledReason === null ||
				(tool !== "text" && tool !== "area-text")
			)
				return
			cancelCanvasGesture()
			setTool("select")
			setStatus(textToolsDisabledReason)
		},
	)
	onCommit(
		() => [getAvailableTextFonts(), getEditingTextObject()],
		() => {
			const availableTextFonts = getAvailableTextFonts()
			const editingTextObject = getEditingTextObject()

			if (
				editingTextObject === null ||
				editingTextObject.geometry.kind !== "text"
			)
				return
			const geometry = editingTextObject.geometry
			if (
				availableTextFonts.some(({ id }) => id === geometry.typography.font.id)
			)
				return
			setEditingTextId(null)
			setTextSelectionRange(null)
			setTool("select")
			setStatus(
				`Text editing stopped because ${geometry.typography.font.family} is no longer available in this workspace.`,
			)
		},
	)

	const deleteSelection = (): void => {
		const document = getDocument()
		const tool = getTool()
		const selection = getObjectSelection()
		const directSelection = getDirectSelection()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()
		const selectedBlend = getSelectedBlend()

		if (selectedBlend !== null) {
			if (selectedBlend.locked) {
				setStatus(`Unlock ${selectedBlend.name} before deleting it.`)
				return
			}
			const next = {
				...document,
				blends: (document.blends ?? []).filter(
					({ id }) => id !== selectedBlend.id,
				),
			}
			pathCommandSelections.set(document, {
				objectSelection: [],
				directSelection: [],
				blendId: selectedBlend.id,
			})
			pathCommandSelections.set(next, {
				objectSelection: [],
				directSelection: [],
			})
			commit(next)
			setSelectedBlendId(null)
			setStatus("Deleted live blend; endpoint objects were retained.")
			return
		}
		if (tool === "direct" && directSelection.length > 0) {
			const controls = directSelectionVectorControls(document, directSelection)
			if (
				controls.length > 0 &&
				commitVectorIntent({
					kind: "delete",
					objectIds: [],
					controls,
					deletePolicy: "break-paths",
				})
			) {
				setDirectSelection([])
				setStatus(
					`Deleted ${controls.length} selected path control${controls.length === 1 ? "" : "s"}.`,
				)
			}
			return
		}
		if (selection.length === 0) return
		if (selectedUnavailableEntry !== undefined) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"deleting the complete selection",
				) ?? "The selection is unavailable.",
			)
			return
		}
		if (
			commitVectorIntent({
				kind: "delete",
				objectIds: selection,
			})
		)
			setStatus("Deleted selection.")
	}

	const duplicateSelection = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()
		const selectedGroup = getSelectedGroup()

		if (selectedUnavailableEntry !== undefined) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"duplicating the selection",
				) ?? "The selection is unavailable.",
			)
			return
		}
		const result = duplicateDesignObjects(document, selection, nextId)
		if (result === null) return
		commit(result.document)
		setSelection(result.selection)
		setDirectSelection([])
		setStatus(
			`Duplicated ${selectedGroup?.name ?? `${result.selection.length} object${result.selection.length === 1 ? "" : "s"}`} with offset.`,
		)
	}

	const groupSelection = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()

		if (selectedUnavailableEntry !== undefined) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"grouping the selection",
				) ?? "The selection is unavailable.",
			)
			return
		}
		const result = groupDesignSelection(document, selection, nextId)
		if (result === null) {
			setStatus("Select at least two sibling objects to group.")
			return
		}
		commit(result.document)
		setSelection(result.selection)
		setDirectSelection([])
		setStatus("Grouped selection.")
	}

	const ungroupSelection = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()

		if (selectedUnavailableEntry !== undefined) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"ungrouping the selection",
				) ?? "The selection is unavailable.",
			)
			return
		}
		const result = ungroupDesignSelection(document, selection)
		if (result === null) {
			setStatus("Select every object in one group to ungroup it.")
			return
		}
		commit(result.document)
		setSelection(result.selection)
		setDirectSelection([])
		setStatus("Ungrouped selection.")
	}

	const makeClippingMask = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()

		const result = makeDesignClippingMask(document, selection, nextId)
		if (result === null) {
			setStatus(
				"Select sibling artwork with a topmost vector object to make a clipping mask.",
			)
			return
		}
		commit(result.document)
		setSelection(result.selection)
		setDirectSelection([])
		setStatus(
			"Created clipping mask; double-click it to edit the path and contents separately.",
		)
	}

	const releaseClippingMask = (): void => {
		const document = getDocument()
		const selectedGroup = getSelectedGroup()

		if (selectedGroup === null) return
		const result = releaseDesignClippingMask(document, selectedGroup.id)
		if (result === null) {
			setStatus("Select a clipping-mask group to release it.")
			return
		}
		commit(result.document)
		setSelection(result.selection)
		setStatus("Released clipping mask; the path is ordinary artwork again.")
	}

	const stackSelection = (command: DesignStackCommand): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()

		if (selectedUnavailableEntry !== undefined) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"changing the selection stacking order",
				) ?? "The selection is unavailable.",
			)
			return
		}
		const result = stackDesignSelection(document, selection, command)
		if (result === null) {
			setStatus("The selection is already at that stacking position.")
			return
		}
		commit(result.document)
		setSelection(result.selection)
		setStatus("Changed selection stacking order.")
	}

	const alignSelection = (
		alignment: DesignAlignment,
		target: DesignAlignmentTarget,
		keyObjectId?: string,
	): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const activeArtboard = getActiveArtboard()
		const selectionTransformDisabledReason =
			getSelectionTransformDisabledReason()

		if (selectionTransformDisabledReason !== null) {
			setStatus(selectionTransformDisabledReason)
			return
		}
		const next = alignDesignObjects(
			document,
			selection,
			alignment,
			target,
			activeArtboard,
			keyObjectId,
		)
		if (next === null) return
		commit(next)
		setStatus(`Aligned selection ${alignment}.`)
	}

	const distributeSelection = (axis: "x" | "y"): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectionTransformDisabledReason =
			getSelectionTransformDisabledReason()

		if (selectionTransformDisabledReason !== null) {
			setStatus(selectionTransformDisabledReason)
			return
		}
		const next = distributeDesignObjects(document, selection, axis)
		if (next === null) return
		commit(next)
		setStatus(
			`Distributed selection ${axis === "x" ? "horizontally" : "vertically"}.`,
		)
	}

	const transformSelection = (
		input: Parameters<typeof transformDesignSelection>[2],
	): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectionTransformDisabledReason =
			getSelectionTransformDisabledReason()

		if (selectionTransformDisabledReason !== null) {
			setStatus(selectionTransformDisabledReason)
			return
		}
		const next = transformDesignSelection(document, selection, input)
		if (next === null) return
		commit(next)
		setStatus("Transformed selection numerically.")
	}

	const expandSelection = (): void => {
		const document = getDocument()
		const tool = getTool()
		const expansionEligibility = getExpansionEligibility()

		if (!expansionEligibility.eligible) {
			setStatus(expansionEligibility.reason)
			return
		}
		const expanded = expandDesignShape(expansionEligibility.object, nextId)
		const expandedLiveCorners =
			expansionEligibility.object.geometry.kind === "path"
		commit({
			...document,
			objects: document.objects.map((object) =>
				object.id === expanded.id ? expanded : object,
			),
		})
		setSelection([expanded.id])
		setDirectSelection(
			tool === "direct" && expanded.geometry.kind === "path"
				? expanded.geometry.contours.flatMap((contour) =>
						contour.points.map((point): DesignDirectSelectionTarget => ({
							kind: "node",
							objectId: expanded.id,
							contourId: contour.id,
							pointId: point.id,
						})),
					)
				: [],
		)
		setStatus(
			expandedLiveCorners
				? `Expanded ${expanded.name} live corners to ordinary editable cubic path geometry.`
				: `Expanded ${expanded.name} to ordinary path geometry.`,
		)
	}

	const expandStrokeSelection = (): void => {
		const document = getDocument()
		const strokeEligibility = getStrokeEligibility()

		if (!strokeEligibility.eligible) {
			setStatus(strokeEligibility.reason)
			return
		}
		const result = expandDesignStroke(strokeEligibility.object, nextId)
		if (!result.ok) {
			setStatus(result.error)
			return
		}
		const index = document.objects.findIndex(
			(object) => object.id === strokeEligibility.object.id,
		)
		if (index < 0) {
			setStatus("The selected object is unavailable.")
			return
		}
		commit(
			replaceDesignHierarchyObject(
				{
					...document,
					objects: [
						...document.objects.slice(0, index),
						...result.objects,
						...document.objects.slice(index + 1),
					],
				},
				strokeEligibility.object.id,
				result.objects.map((object) => object.id),
			),
		)
		setSelection([result.selectedObjectId])
		setDirectSelection([])
		setStatus(
			`Expanded ${strokeEligibility.object.name}'s stroke to filled contours.`,
		)
	}

	const makeBlend = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const directSelection = getDirectSelection()
		const blendEligibility = getBlendEligibility()

		if (!blendEligibility.eligible) {
			setStatus(blendEligibility.reason)
			return
		}
		const result = makeDesignBlend(document, selection, nextId)
		if (result === null) return
		pathCommandSelections.set(document, {
			objectSelection: selection,
			directSelection,
		})
		pathCommandSelections.set(result.document, {
			objectSelection: [],
			directSelection: [],
			blendId: result.blendId,
		})
		commit(result.document)
		setSelection([])
		setDirectSelection([])
		setSelectedBlendId(result.blendId)
		setStatus(
			blendEligibility.warnings.length === 0
				? "Created live blend with 5 specified steps."
				: `Created live blend. ${blendEligibility.warnings.join(" ")}`,
		)
	}

	const setBlendProperty = (
		blend: DesignBlend,
		property: Partial<Pick<DesignBlend, "name" | "steps">>,
	): void => {
		const document = getDocument()

		const next = updateDesignBlend(document, blend.id, property)
		if (next === null) {
			setStatus("Specified steps must be an integer from 1 through 10000.")
			return
		}
		pathCommandSelections.set(document, {
			objectSelection: [],
			directSelection: [],
			blendId: blend.id,
		})
		pathCommandSelections.set(next, {
			objectSelection: [],
			directSelection: [],
			blendId: blend.id,
		})
		commit(next)
		setStatus(
			property.steps === undefined
				? "Renamed live blend."
				: `Updated live blend to ${property.steps} specified steps.`,
		)
	}

	const reverseBlendEndpoint = (endpoint: "start" | "end"): void => {
		const document = getDocument()
		const selectedBlend = getSelectedBlend()

		if (selectedBlend === null) return
		const next = reverseDesignBlendEndpoint(
			document,
			selectedBlend.id,
			endpoint,
		)
		if (next === null) {
			setStatus("Direction editing requires an unlocked path endpoint.")
			return
		}
		pathCommandSelections.set(document, {
			objectSelection: [],
			directSelection: [],
			blendId: selectedBlend.id,
		})
		pathCommandSelections.set(next, {
			objectSelection: [],
			directSelection: [],
			blendId: selectedBlend.id,
		})
		commit(next)
		setStatus(`Reversed ${endpoint} endpoint direction.`)
	}

	const setBlendFirstPoint = (
		endpoint: "start" | "end",
		contourId: string,
		pointId: string,
	): void => {
		const document = getDocument()
		const selectedBlend = getSelectedBlend()

		if (selectedBlend === null) return
		const next = setDesignBlendFirstPoint(
			document,
			selectedBlend.id,
			endpoint,
			contourId,
			pointId,
		)
		if (next === null) {
			setStatus("First-point editing requires an unlocked closed path contour.")
			return
		}
		pathCommandSelections.set(document, {
			objectSelection: [],
			directSelection: [],
			blendId: selectedBlend.id,
		})
		pathCommandSelections.set(next, {
			objectSelection: [],
			directSelection: [],
			blendId: selectedBlend.id,
		})
		commit(next)
		setStatus(`Updated ${endpoint} endpoint correspondence first point.`)
	}

	const expandBlend = (): void => {
		const document = getDocument()
		const selectedBlend = getSelectedBlend()

		if (selectedBlend === null) return
		const result = expandDesignBlend(document, selectedBlend.id, nextId)
		if (result === null) {
			setStatus("Resolve blend diagnostics before expanding the live blend.")
			return
		}
		pathCommandSelections.set(document, {
			objectSelection: [],
			directSelection: [],
			blendId: selectedBlend.id,
		})
		pathCommandSelections.set(result.document, {
			objectSelection: result.selection,
			directSelection: [],
		})
		commit(result.document)
		setSelectedBlendId(null)
		setSelection(result.selection)
		setDirectSelection([])
		setStatus(
			`Expanded ${selectedBlend.name} into ${result.selection.length} selected ordinary path${result.selection.length === 1 ? "" : "s"}; endpoints were retained.`,
		)
	}
	const applyTextTypography = (
		properties: Partial<DesignTextTypography>,
	): void => {
		const document = getDocument()
		const selectedTextObject = getSelectedTextObject()
		const selectedTextEffectiveEntry = getSelectedTextEffectiveEntry()

		if (selectedTextObject === null) {
			setStatus("Select one text object before editing typography.")
			return
		}
		if (
			selectedTextEffectiveEntry !== undefined &&
			(!selectedTextEffectiveEntry.visible || selectedTextEffectiveEntry.locked)
		) {
			setStatus(
				effectiveStateReason(
					selectedTextEffectiveEntry,
					"editing typography",
				) ?? "The text object is unavailable.",
			)
			return
		}
		const merged = {
			...selectedTextObject.geometry.typography,
			...properties,
		}
		if (
			!Number.isFinite(merged.size) ||
			merged.size <= 0 ||
			!Number.isFinite(merged.leading) ||
			merged.leading <= 0 ||
			!Number.isFinite(merged.tracking) ||
			(merged.kerning !== "auto" && !Number.isFinite(merged.kerning))
		) {
			setStatus(
				"Type size and leading must be positive; all typography values must be finite.",
			)
			return
		}
		commit({
			...document,
			objects: document.objects.map((object) =>
				object.id === selectedTextObject.id
					? updateDesignTextTypography(object, properties)
					: object,
			),
		})
		setStatus(
			`Updated typography for the complete ${selectedTextObject.name} object.`,
		)
	}
	const selectTextFont = (fontId: string): void => {
		const availableTextFonts = getAvailableTextFonts()
		const selectedTextObject = getSelectedTextObject()

		const font = availableTextFonts.find(({ id }) => id === fontId)
		if (font === undefined) {
			setStatus("Choose a font that is loaded in this workspace.")
			return
		}
		setActiveTextFontId(font.id)
		if (selectedTextObject !== null) applyTextTypography({ font })
		else setStatus(`${font.family} will be used for new text.`)
	}
	const registerTextFont = async (file: File): Promise<void> => {
		const selectedTextObject = getSelectedTextObject()

		const family =
			file.name.replace(/\.(?:otf|ttf|woff2?)$/iu, "").trim() || "Font"
		const requestedReference = {
			id: designTextFamilyId(family),
			family,
			revision: file.lastModified || file.size,
		}
		const bytes = new Uint8Array(await file.arrayBuffer())
		const wasRegistered = registeredTextFontIds.has(requestedReference.id)
		const diagnostics = textService.registerFont(requestedReference, bytes)
		const error = diagnostics.find(({ severity }) => severity === "error")
		if (error !== undefined) {
			setStatus(`Could not load ${file.name}: ${error.message}`)
			return
		}
		let reference: DesignFontReference
		try {
			reference =
				props.sourceSession?.installFont === undefined
					? requestedReference
					: await props.sourceSession.installFont(
							requestedReference,
							bytes,
							file.name,
							file.type,
						)
		} catch (error) {
			if (!wasRegistered) textService.unregisterFont(requestedReference.id)
			setStatus(
				`Could not add ${file.name} to the workspace: ${error instanceof Error ? error.message : String(error)}`,
			)
			return
		}
		if (reference.id !== requestedReference.id)
			textService.unregisterFont(requestedReference.id)
		const persistedDiagnostics = textService.registerFont(reference, bytes)
		const persistedError = persistedDiagnostics.find(
			({ severity }) => severity === "error",
		)
		if (persistedError !== undefined) {
			setStatus(`Could not load ${file.name}: ${persistedError.message}`)
			return
		}
		registeredTextFontIds = new Set([...registeredTextFontIds, reference.id])
		let browserFont: Awaited<ReturnType<typeof loadBrowserTextFont>>
		try {
			browserFont = await loadBrowserTextFont(reference, bytes)
			activateBrowserTextFont(reference, browserFont)
		} catch (error) {
			setTextFontResources((current) => [
				...current.filter(({ reference: item }) => item.id !== reference.id),
				{ reference, bytes },
			])
			setTextFontRevision((revision) => revision + 1)
			setStatus(
				`Installed ${file.name}, but could not load it in the browser: ${error instanceof Error ? error.message : String(error)}`,
			)
			return
		}
		setTextFontResources((current) => [
			...current.filter(({ reference: item }) => item.id !== reference.id),
			{ reference, bytes },
		])
		setAvailableTextFonts((current) => uniqueTextFonts([...current, reference]))
		setActiveTextFontId(reference.id)
		setTextFontRevision((revision) => revision + 1)
		if (selectedTextObject !== null) applyTextTypography({ font: reference })
		setStatus(
			`Loaded ${family} for canonical canvas, PDF, and expansion output.`,
		)
	}
	const applyAreaTextFrame = (
		properties: Partial<NonNullable<DesignTextGeometry["frame"]>>,
	): void => {
		const document = getDocument()
		const selectedTextObject = getSelectedTextObject()
		const selectedTextEffectiveEntry = getSelectedTextEffectiveEntry()

		if (
			selectedTextObject?.geometry.mode !== "area" ||
			selectedTextObject.geometry.frame === undefined
		)
			return
		if (
			selectedTextEffectiveEntry !== undefined &&
			(!selectedTextEffectiveEntry.visible || selectedTextEffectiveEntry.locked)
		) {
			setStatus(
				effectiveStateReason(
					selectedTextEffectiveEntry,
					"resizing the text frame",
				) ?? "The text object is unavailable.",
			)
			return
		}
		const frame = { ...selectedTextObject.geometry.frame, ...properties }
		if (
			!Number.isFinite(frame.width) ||
			!Number.isFinite(frame.height) ||
			frame.width <= 0 ||
			frame.height <= 0
		) {
			setStatus("Area text frame dimensions must be positive finite values.")
			return
		}
		commit({
			...document,
			objects: document.objects.map((object) =>
				object.id === selectedTextObject.id
					? updateDesignAreaTextFrame(object, properties)
					: object,
			),
		})
		setStatus(
			`Resized ${selectedTextObject.name}; source text was preserved and reflowed.`,
		)
	}
	const getAreaTextConversionDisabledReason = useGetter(
		ui.areaTextConversionDisabledReasonSelector,
	)
	const convertSelectionToAreaText = (): void => {
		const document = getDocument()
		const selectedObject = getSelectedObject()
		const selectedObjectEffectiveEntry = getSelectedObjectEffectiveEntry()
		const activeTextFont = getActiveTextFont()
		const areaTextConversionDisabledReason =
			getAreaTextConversionDisabledReason()

		if (
			activeTextFont === null ||
			selectedObject?.geometry.kind !== "rectangle" ||
			(selectedObjectEffectiveEntry !== undefined &&
				(!selectedObjectEffectiveEntry.visible ||
					selectedObjectEffectiveEntry.locked))
		) {
			setStatus(
				areaTextConversionDisabledReason ?? "Cannot convert this object.",
			)
			return
		}
		const rectangle = selectedObject.geometry
		const converted = createDesignTextObject({
			id: selectedObject.id,
			name: `${selectedObject.name} area text`,
			mode: "area",
			x: rectangle.x,
			y: rectangle.y,
			width: rectangle.width,
			height: rectangle.height,
			appearance: selectedObject.appearance,
			text: DESIGN_TEXT_INITIAL_DRAFT,
			typography: {
				...DEFAULT_DESIGN_TEXT_TYPOGRAPHY,
				font: activeTextFont,
			},
		})
		const object = { ...converted, transform: selectedObject.transform }
		commit({
			...document,
			objects: document.objects.map((candidate) =>
				candidate.id === selectedObject.id ? object : candidate,
			),
		})
		beginTextEditing(object, true)
		setStatus(
			`Converted ${selectedObject.name} to a rectangular Area Type frame.`,
		)
	}
	const expandTextSelection = (): void => {
		const document = getDocument()
		const selectedTextObject = getSelectedTextObject()
		const selectedTextEffectiveEntry = getSelectedTextEffectiveEntry()

		if (selectedTextObject === null) {
			setStatus("Select one text object to expand it.")
			return
		}
		if (
			selectedTextEffectiveEntry !== undefined &&
			(!selectedTextEffectiveEntry.visible || selectedTextEffectiveEntry.locked)
		) {
			setStatus(
				effectiveStateReason(
					selectedTextEffectiveEntry,
					"expanding the text object",
				) ?? "The text object is unavailable.",
			)
			return
		}
		const expanded = textService.expand(
			selectedTextObject,
			`expanded:${nextId()}`,
		)
		if (expanded === null || expanded.objects.length === 0) {
			setStatus(
				"Could not expand text. Register its font and resolve every missing glyph or unavailable outline first.",
			)
			return
		}
		const index = document.objects.findIndex(
			(object) => object.id === selectedTextObject.id,
		)
		if (index < 0) return
		const replacement = replaceDesignHierarchyObject(
			{
				...document,
				objects: [
					...document.objects.slice(0, index),
					...expanded.objects,
					...document.objects.slice(index + 1),
				],
			},
			selectedTextObject.id,
			expanded.objects.map(({ id }) => id),
		)
		const grouped =
			expanded.objects.length > 1
				? groupDesignSelection(
						replacement,
						expanded.objects.map(({ id }) => id),
						nextId,
					)
				: null
		commit(grouped?.document ?? replacement)
		setSelection(grouped?.selection ?? expanded.objects.map(({ id }) => id))
		setEditingTextId(null)
		setTextSelectionRange(null)
		setStatus(`Expanded ${selectedTextObject.name} to editable glyph paths.`)
	}

	const executePartitionPathfinder = (
		command: DesignPartitionPathfinderCommand,
	): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const directSelection = getDirectSelection()
		const currentGroupScope = getCurrentGroupScope()
		const pathCommandContext = getPathCommandContext()

		if (pathfinderTask !== null) {
			setStatus(
				"Cancel the active Pathfinder operation before starting another.",
			)
			return
		}
		const sourceDocument = document
		const sourceScopeGroupId = currentGroupScope
		const label = pathfinderOperationLabel(command)
		const generation = ++pathfinderGeneration
		setActivePathfinder({
			cancellationRequested: false,
			command,
			label,
			progress: null,
		})
		setStatus(`${label}: preparing off-thread geometry…`)
		let task: PathfinderWorkerTask
		try {
			task = pathfinderClient.run(
				{
					command,
					context: pathCommandContext,
					idSeed: nextId(),
				},
				(progress) => {
					if (generation !== pathfinderGeneration) return
					setActivePathfinder((current) =>
						current?.command !== command ? current : { ...current, progress },
					)
					setStatus(
						progress.phase === "materializing"
							? `${label}: materializing from ${progress.pieceCount} partition pieces…`
							: `${label}: partitioning ${progress.completedRegions} of ${progress.totalRegions} regions · ${progress.pieceCount} pieces…`,
					)
				},
			)
		} catch (error) {
			setActivePathfinder(null)
			setStatus(
				error instanceof Error
					? error.message
					: "Pathfinder worker could not start.",
			)
			return
		}
		pathfinderTask = { generation, sourceDocument, task }
		void task.result.then((outcome) => {
			if (generation !== pathfinderGeneration) return
			pathfinderTask = null
			setActivePathfinder(null)
			if (outcome.status === "cancelled") {
				setStatus(`${label} was cancelled; the document was not changed.`)
				return
			}
			if (outcome.status === "failed") {
				setStatus(outcome.error)
				return
			}
			if (
				getDocument() !== sourceDocument ||
				!sameStringSelection(getObjectSelection(), selection) ||
				!sameDirectSelection(getDirectSelection(), directSelection) ||
				getCurrentGroupScope() !== sourceScopeGroupId
			) {
				setStatus(
					`${label} finished, but its result was discarded because the document, selection, or editing scope changed.`,
				)
				return
			}
			const result = outcome.result
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			pathCommandSelections.set(sourceDocument, {
				objectSelection: selection,
				directSelection,
			})
			pathCommandSelections.set(result.document, {
				objectSelection: result.objectSelection,
				directSelection: result.directSelection,
			})
			commit(result.document)
			setSelection(result.objectSelection)
			setDirectSelection(result.directSelection)
			setStatus(result.message)
		})
	}

	const cancelPartitionPathfinder = (): void => {
		const active = pathfinderTask
		if (active === null) return
		active.task.cancel()
		setActivePathfinder((current) =>
			current === null ? null : { ...current, cancellationRequested: true },
		)
		setStatus("Cancelling Pathfinder; the document remains unchanged…")
	}

	const executePathCommand = (command: DesignPathCommand): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const directSelection = getDirectSelection()
		const pathCommandContext = getPathCommandContext()
		const pathCommandPolicyContext = getPathCommandPolicyContext()

		const eligibility = designPathCommandEligibility(
			command,
			pathCommandPolicyContext,
		)
		if (!eligibility.eligible) {
			setStatus(eligibility.reason)
			return
		}
		if (isDesignPartitionPathfinderCommand(command)) {
			executePartitionPathfinder(command)
			return
		}
		const result = applyDesignPathCommand(command, pathCommandContext, {
			nextId,
		})
		if (!result.ok) {
			setStatus(result.error)
			return
		}
		pathCommandSelections.set(document, {
			objectSelection: selection,
			directSelection,
		})
		pathCommandSelections.set(result.document, {
			objectSelection: result.objectSelection,
			directSelection: result.directSelection,
		})
		commit(result.document)
		setSelection(result.objectSelection)
		setDirectSelection(result.directSelection)
		setStatus(result.message)
	}

	const navigateDesignHistory = (type: "redo" | "undo"): void => {
		const historyAt = getHistoryAt()
		const historyLength = getHistoryLength()

		if (type === "undo") {
			if (historyAt === 0) return
			pendingHistorySelection = historyAt - 1
			undoDocument()
		} else {
			if (historyAt === historyLength) return
			pendingHistorySelection = historyAt + 1
			redoDocument()
		}
	}
	onCommit(
		() => [getDocument(), getHistoryAt()],
		() => {
			const document = getDocument()
			const historyAt = getHistoryAt()

			if (pendingHistorySelection !== historyAt) return
			restoringHistorySelection = true
			pendingHistorySelection = null
			const recorded =
				historySelections.get(historyAt) ?? pathCommandSelections.get(document)
			if (recorded === undefined) return
			setSelection(recorded.objectSelection)
			setDirectSelection(recorded.directSelection)
			setSelectedBlendId(recorded.blendId ?? null)
			if (
				recorded.layerId !== undefined &&
				document.layers.some((layer) => layer.id === recorded.layerId)
			)
				setSelectedLayerId(recorded.layerId)
			if (recorded.groupScope !== undefined) setGroupScope(recorded.groupScope)
		},
	)
	onCommit(
		() => [
			getActiveLayerId(),
			getDirectSelection(),
			getGroupScope(),
			getHistoryAt(),
			getSelectedBlendId(),
			getObjectSelection(),
		],
		() => {
			const historyAt = getHistoryAt()
			const selection = getObjectSelection()
			const selectedBlendId = getSelectedBlendId()
			const groupScope = getGroupScope()
			const directSelection = getDirectSelection()
			const activeLayerId = getActiveLayerId()

			if (restoringHistorySelection) {
				restoringHistorySelection = false
				return
			}
			if (pendingHistorySelection !== null) return
			historySelections.set(historyAt, {
				objectSelection: selection,
				directSelection,
				...(selectedBlendId === null ? {} : { blendId: selectedBlendId }),
				layerId: activeLayerId,
				groupScope,
			})
		},
	)

	const exportDocument = (
		target: PdfExportTarget = getActiveArtboard(),
		preferences: ExportPreflightPreferences = {},
	): void => {
		const document = getDocument()
		const exportableDocument = getExportableDocument()
		const pdfDownloadManager = getPdfDownloadManager()

		const preflight = pdfDownloadManager.preflight(
			exportableDocument,
			target,
			preferences,
		)
		if (!exportPreflightAllowsOutput(preflight)) {
			// A refused request still supersedes any older async serialization.
			void pdfDownloadManager.request(exportableDocument, target, preferences)
			openTile("export")
			setStatus(
				`PDF export blocked by ${preflight.summary.errors} preflight error${preflight.summary.errors === 1 ? "" : "s"}.`,
			)
			return
		}
		setStatus(`Preparing ${document.title}.pdf…`)
		void pdfDownloadManager
			.request(exportableDocument, target, preferences)
			.then(
				(downloaded) => {
					if (downloaded)
						setStatus(
							`Exported ${document.title}.pdf with ${document.objects.length} vector objects.`,
						)
				},
				(error) =>
					setStatus(
						`PDF export failed: ${error instanceof Error ? error.message : String(error)}`,
					),
			)
	}
	const exportSvgDocument = (target: SvgExportTarget): void => {
		const document = getDocument()
		const exportableDocument = getExportableDocument()
		const svgDownloadManager = getSvgDownloadManager()

		const preflight = svgDownloadManager.preflight(exportableDocument, target)
		if (preflight.decision === "blocked") {
			void svgDownloadManager.request(exportableDocument, target)
			openTile("export")
			setStatus(
				`SVG export blocked by ${preflight.summary.errors} preflight error${preflight.summary.errors === 1 ? "" : "s"}.`,
			)
			return
		}
		setStatus(`Preparing ${document.title}.svg…`)
		void svgDownloadManager.request(exportableDocument, target).then(
			(downloaded) => {
				if (downloaded)
					setStatus(
						`Exported ${document.title}.svg with ${document.objects.length} vector objects.`,
					)
			},
			(error) =>
				setStatus(
					`SVG export failed: ${error instanceof Error ? error.message : String(error)}`,
				),
		)
	}
	const exportPngDocument = (request: PngExportRequest): void => {
		const exportableDocument = getExportableDocument()

		const preflight = pngDownloadManager.preflight(exportableDocument, request)
		if (preflight.decision === "blocked") {
			void pngDownloadManager.request(exportableDocument, request)
			openTile("export")
			setStatus(
				`PNG export blocked by ${preflight.summary.errors} preflight error${preflight.summary.errors === 1 ? "" : "s"}.`,
			)
			return
		}
		setStatus(
			`Rasterizing ${preflight.artboards.length} PNG ${preflight.artboards.length === 1 ? "image" : "images"}…`,
		)
		void pngDownloadManager.request(exportableDocument, request).then(
			(downloaded) => {
				if (downloaded)
					setStatus(
						`Exported ${preflight.artboards.length} PNG ${preflight.artboards.length === 1 ? "image" : "images"}.`,
					)
			},
			(error) =>
				setStatus(
					`PNG export failed: ${error instanceof Error ? error.message : String(error)}`,
				),
		)
	}
	const importSvgDocument = (source: string): SvgImportResult => {
		const document = getDocument()
		const activeArtboard = getActiveArtboard()
		const activeHierarchyScope = getActiveHierarchyScope()
		const activeLayerUnavailableReason = getActiveLayerUnavailableReason()

		if (activeLayerUnavailableReason !== null) {
			setStatus(activeLayerUnavailableReason)
			return {
				diagnostics: [
					{
						code: "svg.import.active-layer",
						message: activeLayerUnavailableReason,
						severity: "error",
						stage: "import",
					},
				],
				document,
				importedObjectIds: [],
				ok: false,
			}
		}
		const result = importSvg(source, document, {
			artboardId: activeArtboard.id,
			hierarchyScope: activeHierarchyScope,
			nextId,
		})
		if (result.ok && result.importedObjectIds.length > 0) {
			// The complete import is one document commit and therefore one history entry.
			commit(result.document)
			setSelection(result.importedObjectIds)
		}
		const warnings = result.diagnostics.filter(
			({ severity }) => severity === "warning",
		).length
		setStatus(
			result.ok
				? `Imported ${result.importedObjectIds.length} SVG object${result.importedObjectIds.length === 1 ? "" : "s"}${warnings === 0 ? "." : ` with ${warnings} warning${warnings === 1 ? "" : "s"}.`}`
				: `SVG import failed: ${result.diagnostics[0]?.message ?? "No supported content was found."}`,
		)
		return result
	}

	const setObjectProperty = (
		object: DesignObject,
		property: Partial<DesignObject>,
	): void => {
		const committed = commitVectorIntent({
			kind: "set-object-properties",
			objectId: object.id,
			...(property.name === undefined ? {} : { name: property.name }),
			...(property.hidden === undefined ? {} : { hidden: property.hidden }),
			...(property.locked === undefined ? {} : { locked: property.locked }),
		})
		if (committed && (property.hidden === true || property.locked === true))
			setDirectSelection((current) =>
				current.filter((target) => target.objectId !== object.id),
			)
	}

	const setObjectGeometry = (
		object: DesignObject,
		geometry: DesignGeometry,
	): void => {
		const document = getDocument()
		const effectiveHierarchy = getEffectiveHierarchy()

		const effective = effectiveHierarchy.byObjectId.get(object.id)
		if (effective !== undefined && (!effective.visible || effective.locked)) {
			setStatus(
				effectiveStateReason(effective, "editing its shape parameters") ??
					"The shape is unavailable.",
			)
			return
		}
		if (
			geometry.kind === "path" ||
			!Object.values(geometry)
				.filter((value): value is number => typeof value === "number")
				.every(Number.isFinite) ||
			(geometry.kind === "rectangle" &&
				(geometry.width < 0 || geometry.height < 0)) ||
			(geometry.kind === "ellipse" &&
				(geometry.radiusX < 0 || geometry.radiusY < 0))
		) {
			setStatus("Shape parameters must be finite and non-negative in size.")
			return
		}
		commit({
			...document,
			objects: document.objects.map((candidate) =>
				candidate.id === object.id ? { ...candidate, geometry } : candidate,
			),
		})
		setStatus(`Updated exact parameters for ${object.name}.`)
	}

	const updateSwatch = (swatch: DesignSwatch): void => {
		const document = getDocument()

		commit({
			...document,
			swatches: document.swatches.map((candidate) =>
				candidate.id === swatch.id ? swatch : candidate,
			),
		})
	}

	const applyAppearancePaint = (
		target: AppearancePaintTarget,
		swatchId: string | undefined,
	): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedObjects = getSelectedObjects()
		const appearanceDisabledReason = getAppearanceDisabledReason()

		if (appearanceDisabledReason !== null) {
			setStatus(appearanceDisabledReason)
			return
		}
		if (
			swatchId !== undefined &&
			!document.swatches.some((swatch) => swatch.id === swatchId)
		) {
			setStatus(`Unknown design swatch ${swatchId}.`)
			return
		}
		const update = (appearance: DesignAppearance): DesignAppearance =>
			setDesignAppearancePaint(appearance, target, swatchId)
		setCurrentAppearance(update)
		if (selectedObjects.length > 0)
			commit({
				...document,
				objects: document.objects.map((object) =>
					selection.includes(object.id)
						? { ...object, appearance: update(object.appearance) }
						: object,
				),
			})
		setStatus(
			`${target === "fill" ? "Fill" : "Stroke"} paint set to ${
				swatchId === undefined
					? "none"
					: (document.swatches.find((swatch) => swatch.id === swatchId)?.name ??
						swatchId)
			}${selectedObjects.length === 0 ? " for new objects" : ""}.`,
		)
	}

	const swapAppearance = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedObjects = getSelectedObjects()
		const appearanceDisabledReason = getAppearanceDisabledReason()

		if (appearanceDisabledReason !== null) {
			setStatus(appearanceDisabledReason)
			return
		}
		setCurrentAppearance(swapDesignAppearancePaints)
		if (selectedObjects.length > 0)
			commit({
				...document,
				objects: document.objects.map((object) =>
					selection.includes(object.id)
						? {
								...object,
								appearance: swapDesignAppearancePaints(object.appearance),
							}
						: object,
				),
			})
		setStatus(
			`Swapped fill and stroke${selectedObjects.length === 0 ? " for new objects" : ""}.`,
		)
	}

	const activateAppearanceTarget = (target: AppearancePaintTarget): void => {
		const appearanceSummary = getAppearanceSummary()

		setAppearanceTarget(target)
		const value = appearanceSummary[target]
		if (value !== null && value !== "mixed") setSelectedSwatchId(value)
		setStatus(`${target === "fill" ? "Fill" : "Stroke"} paint target active.`)
	}

	const swapSingleObjectAppearance = (): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedObjects = getSelectedObjects()
		const selectedUnavailableEntry = getSelectedUnavailableEntry()

		if (activeGesture !== null || getPenPoints().length > 0) {
			setStatus("Finish the active canvas gesture before swapping paints.")
			return
		}
		if (selection.length !== 1 || selectedObjects.length !== 1) {
			setStatus(
				"Select exactly one complete object to swap its fill and stroke.",
			)
			return
		}
		const object = selectedObjects[0]!
		if (selectedUnavailableEntry !== undefined) {
			setStatus(
				effectiveStateReason(
					selectedUnavailableEntry,
					"swapping its fill and stroke",
				) ?? "The object is unavailable.",
			)
			return
		}
		const swatchIds = new Set(document.swatches.map(({ id }) => id))
		const unavailable = [
			object.appearance.fill?.swatchId,
			object.appearance.stroke?.swatchId,
		].find((id) => id !== undefined && !swatchIds.has(id))
		if (unavailable !== undefined) {
			setStatus(
				`Paint ${unavailable} is unavailable; fill and stroke were not swapped.`,
			)
			return
		}
		const appearance = swapDesignAppearancePaints(object.appearance)
		if (JSON.stringify(appearance) === JSON.stringify(object.appearance)) {
			setStatus(
				object.appearance.fill === undefined &&
					object.appearance.stroke === undefined
					? `${object.name} has no fill or stroke to swap.`
					: `${object.name}'s fill and stroke are already the same.`,
			)
			return
		}
		commit({
			...document,
			objects: document.objects.map((candidate) =>
				candidate.id === object.id ? { ...candidate, appearance } : candidate,
			),
		})
		setStatus(`Swapped fill and stroke for ${object.name}.`)
	}

	const applyStrokeProperties = (
		properties: Partial<Omit<DesignStroke, "swatchId">>,
	): void => {
		const document = getDocument()
		const selection = getObjectSelection()
		const selectedObjects = getSelectedObjects()
		const authoredAppearance = getAuthoredAppearance()
		const strokePropertiesDisabledReason = getStrokePropertiesDisabledReason()

		if (strokePropertiesDisabledReason !== null) {
			setStatus(strokePropertiesDisabledReason)
			return
		}
		const sourceStroke =
			authoredAppearance.stroke ?? selectedObjects[0]?.appearance.stroke
		if (sourceStroke === undefined) return
		const stroke = { ...sourceStroke, ...properties }
		const validDash =
			stroke.dashArray.length === 0 ||
			(stroke.dashArray.every(
				(value) => Number.isFinite(value) && value >= 0,
			) &&
				stroke.dashArray.some((value) => value > 0))
		if (
			!Number.isFinite(stroke.width) ||
			stroke.width < 0 ||
			!Number.isFinite(stroke.miterLimit) ||
			stroke.miterLimit < 1 ||
			!Number.isFinite(stroke.dashOffset) ||
			!validDash
		) {
			setStatus(
				"Stroke values must be finite; width and dashes non-negative; miter limit at least 1; and a dash pattern cannot be all zero.",
			)
			return
		}
		setCurrentAppearance((appearance) =>
			appearance.stroke === undefined
				? { ...appearance, stroke }
				: updateDesignStroke(appearance, properties),
		)
		if (selectedObjects.length > 0)
			commit({
				...document,
				objects: document.objects.map((object) =>
					selection.includes(object.id)
						? {
								...object,
								appearance: updateDesignStroke(object.appearance, properties),
							}
						: object,
				),
			})
		setStatus(
			`Updated stroke properties${selectedObjects.length === 0 ? " for new objects" : ""}.`,
		)
	}

	const addSwatch = (): void => {
		const document = getDocument()

		const swatch: DesignSwatch = {
			id: `swatch:${nextId()}`,
			name: `Color ${document.swatches.length + 1}`,
			source: { space: "rgb", r: 128, g: 128, b: 128 },
		}
		commit({ ...document, swatches: [...document.swatches, swatch] })
		setSelectedSwatchId(swatch.id)
	}

	const canReviewSourceChange = (change: DesignSourceReviewChange): boolean => {
		const document = getDocument()

		switch (change.kind) {
			case "object":
				return (
					change.change !== "deleted" &&
					document.objects.some((object) => object.id === change.id)
				)
			case "artboard":
				return (
					change.change !== "deleted" &&
					document.artboards.some((artboard) => artboard.id === change.id)
				)
			case "document":
			case "palette":
			case "structure":
				return true
			default:
				return false
		}
	}

	const reviewSourceChange = (change: DesignSourceReviewChange): void => {
		const document = getDocument()
		const currentGroupScope = getCurrentGroupScope()

		if (!canReviewSourceChange(change)) return
		switch (change.kind) {
			case "object": {
				const object = document.objects.find(
					(candidate) => candidate.id === change.id,
				)
				if (object === undefined) return
				setSelection(
					normalizeDesignSelection(document, [object.id], currentGroupScope),
				)
				selectTool("select")
				requestAnimationFrame(() => artboardWrap?.focus())
				setStatus(`Reviewing ${object.name}.`)
				return
			}
			case "palette":
				openTile("appearance")
				setStatus("Reviewing the document palette.")
				return
			case "structure":
				openTile("layers")
				setStatus("Reviewing coordinated layer and object structure.")
				return
			case "artboard":
				setActiveArtboardId(change.id)
				openTile("pages")
				setStatus(`Reviewing ${change.label}.`)
				return
			case "document":
				openTile("canvas")
				setStatus("Reviewing document details.")
		}
	}

	// One context for the editor's lifetime. Its data fields are live accessors,
	// so a tile that reads one inside its view follows that state alone.
	const getCanvasObjectIds = useGetter(ui.canvasObjectIdsSelector)
	const getTileSelectionBounds = useGetter(ui.tileSelectionBoundsSelector)
	const getSelectedObjectBounds = useGetter(ui.selectedObjectBoundsSelector)
	const getCornerProfileControls = useGetter(ui.cornerProfileControlsSelector)
	const designTileContext: DesignTileContext = Object.defineProperty(
		{
			get curvatureCombEnabled() {
				return getCurvatureCombEnabled()
			},
			get curvatureCombDisabledReason() {
				return getCurvatureCombDisabledReason()
			},
			get curvatureCombSize() {
				return getCurvatureCombSize()
			},
			get curvatureCombIntensity() {
				return getCurvatureCombIntensity()
			},
			get curvatureCombSide() {
				return getCurvatureCombSide()
			},
			setCurvatureCombEnabled,
			setCurvatureCombSize,
			setCurvatureCombIntensity,
			setCurvatureCombSide,
			get activeLayerId() {
				return getActiveLayerId()
			},
			get activeGroupScope() {
				const groupScope = getGroupScope()
				return groupScope
			},
			get selectedGroupId() {
				const selectedGroup = getSelectedGroup()
				return selectedGroup?.id ?? null
			},
			createLayer: () => {
				const document = getDocument()

				const layerId = `layer:${nextId()}`
				const name = `Layer ${document.layers.length + 1}`
				commit(createDesignLayer(document, { id: layerId, name }))
				setSelectedLayerId(layerId)
				setGroupScope([])
				setSelection([])
				setDirectSelection([])
				setSelectedBlendId(null)
				setStatus(`${name} created and made the target layer.`)
			},
			deleteLayer: (layerId) => {
				const document = getDocument()
				const activeLayerId = getActiveLayerId()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined) return
				try {
					const deleted = deleteDesignLayer(document, layerId)
					commit(deleted.document)
					setSelection((current) =>
						current.filter((id) => !deleted.removedObjectIds.includes(id)),
					)
					setDirectSelection((current) =>
						current.filter(
							(target) => !deleted.removedObjectIds.includes(target.objectId),
						),
					)
					setSelectedBlendId(null)
					if (layerId === activeLayerId) {
						setSelectedLayerId(deleted.fallbackLayerId)
						setGroupScope([])
					}
					setStatus(
						`${layer.name} and ${deleted.removedObjectIds.length} descendant object${deleted.removedObjectIds.length === 1 ? "" : "s"} deleted.`,
					)
				} catch (error) {
					setStatus(error instanceof Error ? error.message : String(error))
				}
			},
			duplicateLayer: (layerId) => {
				const document = getDocument()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined) return
				const duplicated = duplicateDesignLayer(
					document,
					layerId,
					(kind) => `${kind}:${nextId()}`,
				)
				commit(duplicated.document)
				setSelectedLayerId(duplicated.layerId)
				setGroupScope([])
				setSelection([])
				setDirectSelection([])
				setSelectedBlendId(null)
				setStatus(`${layer.name} duplicated as the target top layer.`)
			},
			renameLayer: (layerId, name) => {
				const document = getDocument()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined || layer.name === name.trim()) return
				try {
					const renamed = renameDesignLayer(document, layerId, name)
					commit(renamed)
					setStatus(`${layer.name} renamed to ${name.trim()}.`)
				} catch (error) {
					setStatus(error instanceof Error ? error.message : String(error))
				}
			},
			reorderLayer: (layerId, direction) => {
				const document = getDocument()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined) return
				const reordered = reorderDesignLayer(document, layerId, direction)
				if (reordered === document) {
					setStatus(
						`${layer.name} is already at the ${direction === "up" ? "top" : "bottom"}.`,
					)
					return
				}
				commit(reordered)
				setStatus(`${layer.name} moved ${direction}.`)
			},
			moveHierarchyNode: (node, parent, index) => {
				const document = getDocument()

				const name =
					node.kind === "group"
						? document.groups.find(({ id }) => id === node.id)?.name
						: document.objects.find(({ id }) => id === node.id)?.name
				try {
					const moved = moveDesignHierarchyNode(document, node, parent, index)
					if (moved === null) {
						setStatus(`${name ?? node.id} is already in that position.`)
						return
					}
					const parentScope: string[] = []
					if (parent.kind === "group") {
						let groupId: string | null = parent.id
						while (groupId !== null) {
							parentScope.unshift(groupId)
							groupId = designParentGroupId(moved.document, groupId)
						}
					}
					commit(moved.document)
					setSelectedLayerId(moved.layerId)
					setGroupScope(parentScope)
					setSelection(moved.selection)
					setDirectSelection([])
					setSelectedBlendId(null)
					const destinationName =
						parent.kind === "layer"
							? moved.document.layers.find(({ id }) => id === parent.id)?.name
							: moved.document.groups.find(({ id }) => id === parent.id)?.name
					setStatus(
						`${name ?? node.id} moved into ${destinationName ?? parent.id}.`,
					)
				} catch (error) {
					setStatus(error instanceof Error ? error.message : String(error))
				}
			},
			setLayerLocked: (layerId, locked) => {
				const document = getDocument()
				const activeLayerId = getActiveLayerId()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined || Boolean(layer.locked) === locked) return
				commit(setDesignLayerLocked(document, layerId, locked))
				if (locked) {
					setSelection((current) =>
						current.filter(
							(id) => designLayerIdForObject(document, id) !== layerId,
						),
					)
					setDirectSelection((current) =>
						current.filter(
							(target) =>
								designLayerIdForObject(document, target.objectId) !== layerId,
						),
					)
					if (layerId === activeLayerId) setGroupScope([])
				}
				setStatus(`${layer.name} ${locked ? "locked" : "unlocked"}.`)
			},
			toggleOtherLayerLocks: (layerId) => {
				const document = getDocument()
				const activeLayerId = getActiveLayerId()

				const target = document.layers.find(({ id }) => id === layerId)
				if (target === undefined) return
				const next = toggleOtherDesignLayers(document, layerId, "locked")
				if (next === document) {
					setStatus(`No other layers to change beside ${target.name}.`)
					return
				}
				const newlyLocked = new Set(
					next.layers.flatMap((layer) =>
						layer.id !== layerId && layer.locked ? [layer.id] : [],
					),
				)
				commit(next)
				setSelection((current) =>
					current.filter(
						(id) =>
							!newlyLocked.has(designLayerIdForObject(document, id) ?? ""),
					),
				)
				setDirectSelection((current) =>
					current.filter(
						(target) =>
							!newlyLocked.has(
								designLayerIdForObject(document, target.objectId) ?? "",
							),
					),
				)
				if (newlyLocked.has(activeLayerId)) setGroupScope([])
				setStatus(
					`Lock state inverted for ${document.layers.length - 1} other layer${document.layers.length === 2 ? "" : "s"}.`,
				)
			},
			setLayerUiColor: (layerId, uiColor) => {
				const document = getDocument()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined || layer.uiColor === uiColor) return
				commit(setDesignLayerUiColor(document, layerId, uiColor))
				setStatus(`${layer.name} UI color changed to ${uiColor}.`)
			},
			setLayerVisibility: (layerId, visible) => {
				const document = getDocument()
				const activeLayerId = getActiveLayerId()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined || !layer.hidden === visible) return
				commit(setDesignLayerVisibility(document, layerId, visible))
				if (!visible) {
					setSelection((current) =>
						current.filter(
							(id) => designLayerIdForObject(document, id) !== layerId,
						),
					)
					setDirectSelection((current) =>
						current.filter(
							(target) =>
								designLayerIdForObject(document, target.objectId) !== layerId,
						),
					)
					if (layerId === activeLayerId) setGroupScope([])
				}
				setStatus(`${layer.name} ${visible ? "shown" : "hidden"}.`)
			},
			toggleOtherLayerVisibility: (layerId) => {
				const document = getDocument()
				const activeLayerId = getActiveLayerId()

				const target = document.layers.find(({ id }) => id === layerId)
				if (target === undefined) return
				const next = toggleOtherDesignLayers(document, layerId, "visible")
				if (next === document) {
					setStatus(`No other layers to change beside ${target.name}.`)
					return
				}
				const newlyHidden = new Set(
					next.layers.flatMap((layer) =>
						layer.id !== layerId && layer.hidden ? [layer.id] : [],
					),
				)
				commit(next)
				setSelection((current) =>
					current.filter(
						(id) =>
							!newlyHidden.has(designLayerIdForObject(document, id) ?? ""),
					),
				)
				setDirectSelection((current) =>
					current.filter(
						(target) =>
							!newlyHidden.has(
								designLayerIdForObject(document, target.objectId) ?? "",
							),
					),
				)
				if (newlyHidden.has(activeLayerId)) setGroupScope([])
				setStatus(
					`Visibility inverted for ${document.layers.length - 1} other layer${document.layers.length === 2 ? "" : "s"}.`,
				)
			},
			selectLayer: (layerId) => {
				const document = getDocument()

				const layer = document.layers.find(({ id }) => id === layerId)
				if (layer === undefined) return
				setSelectedLayerId(layer.id)
				setGroupScope([])
				setSelection([])
				setDirectSelection([])
				setSelectedBlendId(null)
				setStatus(`${layer.name} is now the target layer.`)
			},
			selectHierarchyGroup: (groupId, layerId, parentScope) => {
				const document = getDocument()
				const effectiveHierarchy = getEffectiveHierarchy()

				const unit = designGroupSelectionUnit(document, groupId)
				if (unit === null) return
				const unavailable = unit.objectIds
					.map((id) => effectiveHierarchy.byObjectId.get(id))
					.find(
						(entry): entry is DesignEffectiveHierarchyEntry =>
							entry?.hiddenBy?.kind === "layer" ||
							entry?.lockedBy?.kind === "layer",
					)
				if (unavailable !== undefined) {
					setStatus(
						effectiveStateReason(unavailable, "selecting the group") ??
							"The group is unavailable.",
					)
					return
				}
				setSelectedLayerId(layerId)
				setGroupScope(parentScope)
				setSelection(unit.objectIds)
				setDirectSelection([])
				setSelectedBlendId(null)
				setStatus(
					`${unit.name} selected as one group with ${unit.objectIds.length} descendant object${unit.objectIds.length === 1 ? "" : "s"}.`,
				)
			},
			selectHierarchyObject: (
				object,
				layerId,
				parentScope,
				additive = false,
			) => {
				const selection = getObjectSelection()
				const groupScope = getGroupScope()
				const effectiveHierarchy = getEffectiveHierarchy()

				const effective = effectiveHierarchy.byObjectId.get(object.id)
				if (
					effective?.hiddenBy?.kind === "layer" ||
					effective?.lockedBy?.kind === "layer"
				) {
					setStatus(
						effectiveStateReason(effective, "selecting the object") ??
							"The object is unavailable.",
					)
					return
				}
				const sameScope =
					parentScope.length === groupScope.length &&
					parentScope.every((id, index) => groupScope[index] === id)
				setSelectedLayerId(layerId)
				setGroupScope(parentScope)
				setSelectedBlendId(null)
				if (!additive && sameScope && selection.includes(object.id)) {
					setKeyObjectId(object.id)
					setAlignmentTargetState("key-object")
					setStatus(`${object.name} is the key object for alignment.`)
				} else
					setSelection((current) =>
						additive && sameScope
							? current.includes(object.id)
								? current.filter((id) => id !== object.id)
								: [...current, object.id]
							: [object.id],
					)
				setDirectSelection([])
			},
			setHierarchyScope: (nextScope) => {
				const document = getDocument()
				const groupScope = getGroupScope()

				if (
					nextScope.length === groupScope.length &&
					nextScope.every((id, index) => groupScope[index] === id)
				)
					return
				if (nextScope.length > groupScope.length) {
					const entered = designGroupSelectionUnit(document, nextScope.at(-1)!)
					setGroupScope(nextScope)
					setSelection([])
					setDirectSelection([])
					setSelectedBlendId(null)
					setStatus(
						`Editing inside ${entered?.name ?? "group"}. Use the Layers breadcrumb or Escape to exit.`,
					)
					return
				}
				const exitedGroupId = groupScope[nextScope.length]
				setGroupScope(nextScope)
				setDirectSelection([])
				setSelectedBlendId(null)
				if (exitedGroupId === undefined) {
					setSelection([])
					setStatus("Editing at the document layer level.")
					return
				}
				const unit = designGroupSelectionUnit(document, exitedGroupId)
				setSelection(unit?.objectIds ?? [])
				setStatus(`Exited ${unit?.name ?? "group"}; group selected.`)
			},
			activateArtboard,
			addSwatch,
			get appearanceDisabledReason() {
				return getAppearanceDisabledReason()
			},
			get appearanceSummary() {
				return getAppearanceSummary()
			},
			get appearanceTarget() {
				return getAppearanceTarget()
			},
			applyAppearancePaint,
			applyStrokeProperties,
			alignSelection,
			get alignmentTarget() {
				return getAlignmentTarget()
			},
			get keyObjectId() {
				return getKeyObjectId()
			},
			setAlignmentTarget: changeAlignmentTarget,
			canReviewSourceChange,
			createArtboard,
			deleteArtboard,
			deleteSelection,
			get blendCreationDisabledReason() {
				const blendEligibility = getBlendEligibility()
				return blendEligibility.eligible ? null : blendEligibility.reason
			},
			makeBlend,
			get selectedBlend() {
				return getSelectedBlend()
			},
			selectBlend: (blend) => {
				const effectiveHierarchy = getEffectiveHierarchy()

				const unavailable = [blend.startObjectId, blend.endObjectId]
					.map((id) => effectiveHierarchy.byObjectId.get(id))
					.find(
						(entry): entry is DesignEffectiveHierarchyEntry =>
							entry?.hiddenBy?.kind === "layer" ||
							entry?.lockedBy?.kind === "layer",
					)
				if (unavailable !== undefined) {
					setStatus(
						effectiveStateReason(unavailable, "selecting the live blend") ??
							"The live blend is unavailable.",
					)
					return
				}
				setSelection([])
				setDirectSelection([])
				setSelectedBlendId(blend.id)
				setStatus(`${blend.name} selected as one live blend.`)
			},
			setBlendProperty,
			reverseBlendEndpoint,
			setBlendFirstPoint,
			expandBlend,
			get blendDiagnosticMessages() {
				const blendDiagnostics = getBlendDiagnostics()
				return blendDiagnostics
			},
			distributeSelection,
			get document() {
				return getDocument()
			},
			get linkedArtboardResources() {
				const linkedArtboards = getLinkedArtboards()
				return linkedArtboards
			},
			placeLinkedArtboard,
			get exportDocumentSnapshot() {
				const exportableDocument = getExportableDocument()
				return exportableDocument
			},
			expandSelection,
			get expansionDisabledReason() {
				const expansionEligibility = getExpansionEligibility()
				return expansionEligibility.eligible
					? null
					: expansionEligibility.reason
			},
			expandStrokeSelection,
			expandTextSelection,
			get textExpansionDisabledReason() {
				return getTextExpansionDisabledReason()
			},
			exportDocument,
			exportPngDocument,
			exportSvgDocument,
			importSvgDocument,
			fitAllArtboards,
			focusCanvas: focusActiveArtboard,
			get activeArtboard() {
				return getActiveArtboard()
			},
			duplicateArtboard,
			get moveArtworkWithArtboard() {
				return getMoveArtworkWithArtboard()
			},
			reorderArtboard,
			reviewSourceChange,
			selectObject: (object, additive = false) => {
				const document = getDocument()
				const selection = getObjectSelection()
				const currentGroupScope = getCurrentGroupScope()
				const effectiveHierarchy = getEffectiveHierarchy()

				const effective = effectiveHierarchy.byObjectId.get(object.id)
				if (
					effective?.hiddenBy?.kind === "layer" ||
					effective?.lockedBy?.kind === "layer"
				) {
					setStatus(
						effectiveStateReason(effective, "selecting the object") ??
							"The object is unavailable.",
					)
					return
				}
				setSelectedBlendId(null)
				const unit = designSelectionUnitAtObject(
					document,
					object.id,
					currentGroupScope,
				)
				if (unit === null) return
				const complete = unit.objectIds.every((id) => selection.includes(id))
				if (!additive && complete && selection.includes(object.id)) {
					setKeyObjectId(object.id)
					setAlignmentTargetState("key-object")
					setStatus(`${object.name} is the key object for alignment.`)
				} else
					setSelection((current) => {
						const unitIds = new Set(unit.objectIds)
						if (!additive) return unit.objectIds
						return complete
							? current.filter((id) => !unitIds.has(id))
							: normalizeDesignSelection(
									document,
									[...current, ...unit.objectIds],
									currentGroupScope,
								)
					})
				setDirectSelection([])
			},
			selectSwatch: (swatch) => setSelectedSwatchId(swatch.id),
			selectTool,
			get selectedObject() {
				return getSelectedObject()
			},
			get selectedObjectCount() {
				const selectedObjects = getSelectedObjects()
				return selectedObjects.length
			},
			get selectedObjectIds() {
				const selection = getObjectSelection()
				return selection
			},
			get textSelectionRange() {
				return getTextSelectionRange()
			},
			get textOverset() {
				return getTextOverset()
			},
			get availableTextFonts() {
				return getAvailableTextFonts()
			},
			get activeTextFontId() {
				const activeTextFontId = getActiveTextFontId()
				const selectedTextObject = getSelectedTextObject()
				return selectedTextObject === null
					? activeTextFontId
					: selectedTextObject.geometry.typography.font.id
			},
			get textToolsDisabledReason() {
				return getTextToolsDisabledReason()
			},
			textService,
			get textFontRevision() {
				return getTextFontRevision()
			},
			beginTextEditing,
			applyTextTypography,
			selectTextFont,
			registerTextFont,
			applyAreaTextFrame,
			convertSelectionToAreaText,
			get areaTextConversionDisabledReason() {
				return getAreaTextConversionDisabledReason()
			},
			get selectionBounds() {
				return getTileSelectionBounds()
			},
			get selectedObjectBounds() {
				return getSelectedObjectBounds()
			},
			get selectionArrangementUnitCount() {
				return getSelectionArrangementUnitCount()
			},
			get selectionTransformDisabledReason() {
				const selectedBlend = getSelectedBlend()
				const selectionTransformDisabledReason =
					getSelectionTransformDisabledReason()
				return selectedBlend === null
					? selectionTransformDisabledReason
					: "Edit a live blend through its endpoints or expand it before transforming."
			},
			get directSelectionSummary() {
				const directSelection = getDirectSelection()
				return directSelectionDescription(directSelection)
			},
			get cornerProfileControls() {
				return getCornerProfileControls()
			},
			setCornerProfiles: setSelectedCornerProfiles,
			get selectedSwatch() {
				return getSelectedSwatch()
			},
			get selectedSwatchId() {
				return getSelectedSwatchId()
			},
			get selectedGuideId() {
				return getSelectedGuideId()
			},
			get guidesVisible() {
				return getGuidesVisible()
			},
			get snapSettings() {
				return getSnapSettings()
			},
			setSnapCategory: (category, enabled) =>
				setSnapSettings((current) => ({
					...current,
					enabled: { ...current.enabled, [category]: enabled },
				})),
			setSnapThreshold: (thresholdPixels) =>
				setSnapSettings((current) => ({
					...current,
					thresholdPixels: Math.max(1, Math.min(24, thresholdPixels)),
				})),
			selectGuide: setSelectedGuideId,
			toggleGuideLock: (id) => {
				const document = getDocument()

				const guide = document.guides.find((candidate) => candidate.id === id)
				if (guide !== undefined) {
					commit(updateDesignGuide(document, id, { locked: !guide.locked }))
					setStatus(guide.locked ? "Guide unlocked." : "Guide locked.")
				}
			},
			setAllGuidesLocked: (locked) => {
				const document = getDocument()

				const next = setDesignGuidesLocked(document, locked)
				if (next === document) {
					setStatus(
						document.guides.length === 0
							? "Create a guide before changing guide locks."
							: `All guides are already ${locked ? "locked" : "unlocked"}.`,
					)
					return
				}
				cancelCanvasGesture()
				commit(next)
				setStatus(
					`${document.guides.length} guide${document.guides.length === 1 ? "" : "s"} ${locked ? "locked" : "unlocked"}.`,
				)
			},
			setGuidesVisible: (visible) => {
				const document = getDocument()
				const guidesVisible = getGuidesVisible()

				if (document.guides.length === 0) {
					setStatus("Create a guide before changing guide visibility.")
					return
				}
				if (guidesVisible === visible) return
				cancelCanvasGesture()
				setGuidesVisible(visible)
				if (!visible) setSelectedGuideId(null)
				setStatus(
					`${document.guides.length} guide${document.guides.length === 1 ? "" : "s"} ${visible ? "shown" : "hidden"}.`,
				)
			},
			deleteGuide: (id) => {
				const document = getDocument()

				const next = deleteDesignGuide(document, id)
				if (next !== document) {
					commit(next)
					setSelectedGuideId((current) => (current === id ? null : current))
				}
			},
			setObjectProperty,
			setObjectGeometry,
			setArtboardProperty,
			setDocumentTitle: (title) => {
				const document = getDocument()
				return commit({ ...document, title })
			},
			setMoveArtworkWithArtboard,
			setAppearanceTarget: activateAppearanceTarget,
			swapAppearancePaints: swapAppearance,
			get strokePropertiesDisabledReason() {
				return getStrokePropertiesDisabledReason()
			},
			get strokeExpansionDisabledReason() {
				const strokeEligibility = getStrokeEligibility()
				return strokeEligibility.eligible ? null : strokeEligibility.reason
			},
			get tool() {
				return getTool()
			},
			transformSelection,
			updateSwatch,

			get zoom() {
				const canvasView = getCanvasView()
				return canvasView.zoom
			},
		},
		"versionControl",
		{ enumerable: true, get: getVersionControl },
	)

	const getPaletteCommandInputs = useGetter(ui.paletteCommandInputsSelector)
	const buildCommands = (
		inputs: ReturnType<typeof getPaletteCommandInputs>,
		sourceSession: DesignSourceSession | undefined,
		history: ReturnType<typeof getHistory>,
	): readonly PaletteCommand[] => {
		const {
			document,
			tool,
			selection,
			linkedArtboards,
			directSelection,
			appearanceTarget,
			curvatureCombEnabled,
			activePathfinder,
			penPoints,
			activeArtboard,
			currentGroupScope,
			activeLayerId,
			effectivePolicyDocument,
			effectiveEditableObjectIds,
			activeLayer,
			curvatureCombDisabledReason,
			selectedBlend,
			selectedGroup,
			appearanceDisabledReason,
			expansionEligibility,
			strokeEligibility,
			blendEligibility,
			textToolsDisabledReason,
			textExpansionDisabledReason,
			pathCommandPolicyContext,
			activeArtboardIndex,
			activeLayerIndex,
			selectedGuide,
		} = inputs
		return [
			...(
				Object.entries(DESIGN_TOOLS) as readonly [
					DesignTool,
					(typeof DESIGN_TOOLS)[DesignTool],
				][]
			).map(([id, definition]) => {
				const disabledReason =
					id === "text" || id === "area-text" ? textToolsDisabledReason : null
				return {
					id: `tool-${id}`,
					displayName: definition.label,
					category: "Tools",
					description: `Activate the ${definition.label.toLowerCase()} tool.`,
					icon: definition.paletteIcon,
					shortcut: definition.key,
					checked: tool === id,
					...(disabledReason === null
						? {}
						: { disabled: true, disabledReason }),
					do: () => selectTool(id),
				}
			}),
			{
				id: "toggle-curvature-comb",
				displayName: "Toggle Curvature Comb",
				category: "View",
				description:
					"Show a perpendicular, color-mapped diagnostic for selected cubic contours.",
				icon: "Half2Icon",
				keywords: ["speed punk", "bezier", "continuity", "comb"],
				shortcut: `${MOD_KEY_LABEL}+Shift+X`,
				checked: curvatureCombEnabled,
				disabled: curvatureCombDisabledReason !== null,
				...(curvatureCombDisabledReason === null
					? {}
					: { disabledReason: curvatureCombDisabledReason }),
				do: () => setCurvatureCombEnabled((enabled) => !enabled),
			},
			{
				id: "artboard-create",
				displayName: "Create Artboard",
				category: "Artboard",
				description: "Create and activate a new artboard.",
				icon: "PlusIcon",
				do: createArtboard,
			},
			{
				id: "artboard-duplicate",
				displayName: "Duplicate Artboard",
				category: "Artboard",
				description: "Duplicate the active artboard and its settings.",
				icon: "SquareIcon",
				do: duplicateArtboard,
			},
			{
				id: "artboard-delete",
				displayName: "Delete Artboard",
				category: "Artboard",
				description:
					"Delete the active artboard while preserving global artwork.",
				icon: "HobbyKnifeIcon",
				disabled: document.artboards.length === 1,
				...(document.artboards.length === 1
					? { disabledReason: "A document must keep at least one artboard." }
					: {}),
				do: deleteArtboard,
			},
			...(
				[
					[-1, "Move Artboard Up"],
					[1, "Move Artboard Down"],
				] as const
			).map(([direction, displayName]) => ({
				id: `artboard-move-${direction === -1 ? "up" : "down"}`,
				displayName,
				category: "Artboard",
				description: "Change the active artboard order.",
				icon: "ShuffleIcon" as const,
				disabled:
					direction === -1
						? activeArtboardIndex === 0
						: activeArtboardIndex === document.artboards.length - 1,
				...((
					direction === -1
						? activeArtboardIndex === 0
						: activeArtboardIndex === document.artboards.length - 1
				)
					? {
							disabledReason: `The active artboard is already at the ${direction === -1 ? "top" : "bottom"}.`,
						}
					: {}),
				do: () => reorderArtboard(direction),
			})),
			{
				id: "canvas-focus-active-artboard",
				displayName: "Fit Active Artboard",
				category: "Canvas",
				description: "Center and fit the active artboard in the canvas.",
				icon: "TransformIcon",
				do: focusActiveArtboard,
			},
			{
				id: "canvas-fit-all-artboards",
				displayName: "Fit All Artboards",
				category: "Canvas",
				description: "Center and fit every artboard in the canvas.",
				icon: "TransformIcon",
				do: fitAllArtboards,
			},
			{
				id: "layer-create",
				displayName: "Create Layer",
				category: "Layer",
				description: "Create a new top layer and make it the active target.",
				icon: "PlusIcon",
				do: designTileContext.createLayer,
			},
			{
				id: "layer-duplicate",
				displayName: "Duplicate Active Layer",
				category: "Layer",
				description: "Duplicate the active layer and all of its descendants.",
				icon: "SquareIcon",
				do: () => designTileContext.duplicateLayer(activeLayerId),
			},
			...(
				[
					["up", "Move Active Layer Up"],
					["down", "Move Active Layer Down"],
				] as const
			).map(([direction, displayName]) => ({
				id: `layer-move-${direction}`,
				displayName,
				category: "Layer",
				description: "Change the active layer order.",
				icon: "ShuffleIcon" as const,
				disabled:
					direction === "up"
						? activeLayerIndex === document.layers.length - 1
						: activeLayerIndex === 0,
				...((
					direction === "up"
						? activeLayerIndex === document.layers.length - 1
						: activeLayerIndex === 0
				)
					? {
							disabledReason: `${activeLayer.name} is already at the ${direction === "up" ? "top" : "bottom"}.`,
						}
					: {}),
				do: () => designTileContext.reorderLayer(activeLayerId, direction),
			})),
			{
				id: "layer-delete",
				displayName: "Delete Active Layer",
				category: "Layer",
				description: "Delete the active layer and its descendant artwork.",
				icon: "HobbyKnifeIcon",
				disabled: document.layers.length === 1,
				...(document.layers.length === 1
					? { disabledReason: "A document must keep at least one layer." }
					: {}),
				do: () => designTileContext.deleteLayer(activeLayerId),
			},
			...(
				[
					["left", "Align Left"],
					["center", "Align Center"],
					["right", "Align Right"],
					["top", "Align Top"],
					["middle", "Align Middle"],
					["bottom", "Align Bottom"],
				] as const
			).map(([alignment, displayName]) => ({
				id: `align-${alignment}`,
				displayName,
				category: "Object",
				description: "Align selected objects within their combined bounds.",
				icon: "AlignCenterVerticallyIcon" as const,
				disabled: selection.length < 2,
				disabledReason: "Select at least two objects.",
				do: () => alignSelection(alignment, "selection"),
			})),
			...(["x", "y"] as const).map((axis) => ({
				id: `distribute-${axis}`,
				displayName: `Distribute ${axis === "x" ? "Horizontally" : "Vertically"}`,
				category: "Object",
				description: "Distribute selected objects with stable equal gaps.",
				icon: "ShuffleIcon" as const,
				disabled: selection.length < 3,
				disabledReason: "Select at least three objects.",
				do: () => distributeSelection(axis),
			})),
			{
				id: "place-image",
				displayName: "Place Image",
				category: "File",
				description:
					"Install and place an embedded PNG or JPEG in the active layer.",
				icon: "PlusIcon",
				disabled: sourceSession?.installImage === undefined,
				disabledReason: "Connect a source workspace before placing an image.",
				do: chooseImageFile,
			},
			...linkedArtboards.flatMap((resource) =>
				resource.document.artboards.map((artboard) => ({
					id: `place-linked-artboard-${resource.projectId}-${artboard.id}`,
					displayName: `Place ${artboard.name} from ${resource.projectId}`,
					category: "File",
					description:
						"Place a portable live object that follows its source artboard.",
					icon: "Link1Icon" as const,
					do: () => placeLinkedArtboard(resource, artboard),
				})),
			),
			{
				id: "export-pdf",
				displayName: "Export PDF",
				category: "File",
				description: "Export the artboard as editable vector PDF content.",
				icon: "DoubleArrowRightIcon",
				shortcut: "⌘ E",
				do: exportDocument,
			},
			{
				id: "export-svg",
				displayName: "Export SVG",
				category: "File",
				description:
					"Export the active artboard as deterministic editable SVG.",
				icon: "DoubleArrowRightIcon",
				do: () => exportSvgDocument({ artboardId: activeArtboard.id }),
			},
			{
				id: "export-png",
				displayName: "Export PNG",
				category: "File",
				description: "Export the active artboard as a PNG image at 1× scale.",
				icon: "DoubleArrowRightIcon",
				do: () =>
					exportPngDocument({
						scope: { kind: "active", artboardId: activeArtboard.id },
					}),
			},
			...(["fill", "stroke"] as const).map((target) => ({
				id: `appearance-target-${target}`,
				displayName: `Activate ${target === "fill" ? "Fill" : "Stroke"}`,
				category: "Appearance",
				description: `Make ${target} the active paint target.`,
				icon: "Half2Icon" as const,
				checked: appearanceTarget === target,
				do: () => activateAppearanceTarget(target),
			})),
			{
				id: "appearance-swap-fill-stroke",
				displayName: "Swap Fill and Stroke",
				category: "Appearance",
				description:
					"Swap fill and stroke on the selection or for newly created objects.",
				icon: "ShuffleIcon",
				disabled: appearanceDisabledReason !== null,
				...(appearanceDisabledReason === null
					? {}
					: { disabledReason: appearanceDisabledReason }),
				do: designTileContext.swapAppearancePaints,
			},
			{
				id: "guide-toggle-lock",
				displayName: selectedGuide?.locked ? "Unlock Guide" : "Lock Guide",
				category: "Guide",
				description: "Toggle editing for the selected guide.",
				icon: "Link1Icon",
				checked: selectedGuide?.locked === true,
				disabled: selectedGuide === undefined,
				...(selectedGuide === undefined
					? { disabledReason: "Select a guide first." }
					: {}),
				do: () => {
					if (selectedGuide !== undefined)
						designTileContext.toggleGuideLock(selectedGuide.id)
				},
			},
			{
				id: "guide-delete",
				displayName: "Delete Guide",
				category: "Guide",
				description: "Delete the selected unlocked guide.",
				icon: "HobbyKnifeIcon",
				disabled: selectedGuide === undefined || selectedGuide.locked === true,
				...(selectedGuide === undefined || selectedGuide.locked === true
					? {
							disabledReason:
								selectedGuide?.locked === true
									? "Unlock the selected guide before deleting it."
									: "Select a guide first.",
						}
					: {}),
				do: () => {
					if (selectedGuide !== undefined)
						designTileContext.deleteGuide(selectedGuide.id)
				},
			},
			{
				id: "group-selection",
				displayName: "Group",
				category: "Object",
				description:
					"Group selected sibling objects without changing their appearance.",
				icon: "Link1Icon",
				shortcut: "⌘ G",
				disabled: selection.length < 2,
				disabledReason: "Select at least two objects.",
				do: groupSelection,
			},
			{
				id: "ungroup-selection",
				displayName: "Ungroup",
				category: "Object",
				description: "Release the selected group's children in place.",
				icon: "LinkBreak1Icon",
				shortcut: "⇧⌘ G",
				disabled: selection.length === 0,
				disabledReason: "Select a complete group first.",
				do: ungroupSelection,
			},
			{
				id: "make-clipping-mask",
				displayName: "Make Clipping Mask",
				category: "Object",
				description:
					"Use the topmost selected vector object to clip its selected siblings.",
				icon: "Link1Icon",
				disabled: selection.length < 2,
				disabledReason: "Select artwork and a topmost vector clipping path.",
				do: makeClippingMask,
			},
			{
				id: "release-clipping-mask",
				displayName: "Release Clipping Mask",
				category: "Object",
				description: "Restore the clipping path as ordinary grouped artwork.",
				icon: "LinkBreak1Icon",
				disabled:
					selectedGroup === null ||
					document.groups.find(({ id }) => id === selectedGroup.id)
						?.clippingPathId === undefined,
				disabledReason: "Select a clipping-mask group.",
				do: releaseClippingMask,
			},
			...(
				[
					["forward", "Bring Forward", `${MOD_KEY_LABEL}+]`],
					["backward", "Send Backward", `${MOD_KEY_LABEL}+[`],
					["front", "Bring to Front", `${ALT_KEY_LABEL}+${MOD_KEY_LABEL}+]`],
					["back", "Send to Back", `${ALT_KEY_LABEL}+${MOD_KEY_LABEL}+[`],
				] as const
			).map(([command, displayName, shortcut]) => ({
				id: `stack-${command}`,
				displayName,
				category: "Object",
				description:
					"Change stacking only among siblings in the current group or layer.",
				icon: "ShuffleIcon" as const,
				shortcut,
				disabled: selection.length === 0,
				disabledReason: "Select an object first.",
				do: () => stackSelection(command),
			})),
			{
				id: "expand-shape",
				displayName: "Expand Shape",
				category: "Object",
				description:
					"Convert the selected live shape or live corner profiles to ordinary cubic path geometry.",
				icon: "HobbyKnifeIcon",
				disabled: !expansionEligibility.eligible,
				...(expansionEligibility.eligible
					? {}
					: { disabledReason: expansionEligibility.reason }),
				do: expandSelection,
			},
			{
				id: "expand-stroke",
				displayName: "Expand Stroke",
				category: "Object",
				description:
					"Convert the selected visible stroke to ordinary editable filled contours.",
				icon: "HobbyKnifeIcon",
				disabled: !strokeEligibility.eligible,
				...(strokeEligibility.eligible
					? {}
					: { disabledReason: strokeEligibility.reason }),
				do: expandStrokeSelection,
			},
			{
				id: "make-blend",
				displayName: "Make Blend",
				category: "Object",
				description:
					"Create a live contour blend from exactly two compatible selected objects.",
				icon: "Link1Icon",
				disabled: !blendEligibility.eligible,
				...(blendEligibility.eligible
					? {}
					: { disabledReason: blendEligibility.reason }),
				do: makeBlend,
			},
			{
				id: "expand-blend",
				displayName: "Expand Blend",
				category: "Object",
				description:
					"Replace the selected live blend with ordinary editable intermediate paths while retaining endpoints.",
				icon: "HobbyKnifeIcon",
				disabled:
					selectedBlend === null ||
					selectedBlend.locked === true ||
					resolveDesignBlend(document, selectedBlend).status !== "ready",
				disabledReason: "Select a ready, unlocked live blend.",
				do: expandBlend,
			},
			{
				id: "expand-text",
				displayName: "Expand Text",
				category: "Object",
				description:
					"Convert the selected live text to grouped editable glyph paths.",
				icon: "HobbyKnifeIcon",
				disabled: textExpansionDisabledReason !== null,
				...(textExpansionDisabledReason === null
					? {}
					: { disabledReason: textExpansionDisabledReason }),
				do: expandTextSelection,
			},
			...(
				[
					[
						"pathfinder-unite",
						"Pathfinder: Unite",
						"Merge selected filled regions using the topmost appearance.",
					],
					[
						"pathfinder-subtract-front",
						"Pathfinder: Subtract Front",
						"Subtract selected front fills from the backmost filled object.",
					],
					[
						"pathfinder-intersect",
						"Pathfinder: Intersect",
						"Keep only regions shared by every selected filled object.",
					],
					[
						"pathfinder-exclude",
						"Pathfinder: Exclude",
						"Keep regions covered by an odd number of selected filled objects.",
					],
					[
						"pathfinder-divide",
						"Pathfinder: Divide",
						"Split selected fills into independently selectable coverage pieces.",
					],
					[
						"pathfinder-trim",
						"Pathfinder: Trim",
						"Keep topmost visible fill pieces and remove their strokes.",
					],
					[
						"pathfinder-merge",
						"Pathfinder: Merge",
						"Trim hidden coverage and unite visible pieces with the same fill.",
					],
					[
						"pathfinder-crop",
						"Pathfinder: Crop",
						"Use the topmost selected fill as a mask for the artwork below it.",
					],
					[
						"pathfinder-outline",
						"Pathfinder: Outline",
						"Convert unique selected-region boundaries into editable open paths.",
					],
				] as const
			).map(([id, displayName, description]) => {
				const eligibility = designPathCommandEligibility(
					id,
					pathCommandPolicyContext,
				)
				const workerBusy =
					activePathfinder !== null && isDesignPartitionPathfinderCommand(id)
				return {
					id,
					displayName,
					category: "Path",
					description,
					icon: "HobbyKnifeIcon" as const,
					disabled: workerBusy || !eligibility.eligible,
					...(workerBusy
						? { disabledReason: "A Pathfinder operation is already running." }
						: eligibility.eligible
							? {}
							: { disabledReason: eligibility.reason }),
					do: () => executePathCommand(id),
				}
			}),
			...(
				[
					[
						"reverse",
						"Reverse Path",
						"Reverse selected contour direction without changing its shape.",
					],
					[
						"join",
						"Join Paths",
						"Join exactly two selected open-path endpoints.",
					],
					["close", "Close Path", "Close the exact selected open contours."],
					[
						"simplify",
						"Simplify Path",
						"Remove redundant points and refit curves within 0.25 document units.",
					],
					[
						"make-compound",
						"Make Compound Path",
						"Combine selected closed path objects under the topmost appearance.",
					],
					[
						"release-compound",
						"Release Compound Path",
						"Split the selected compound into independently painted paths.",
					],
					[
						"normalize-winding",
						"Normalize Compound Winding",
						"Explicitly orient outer contours and nested holes.",
					],
				] as const
			).map(([id, displayName, description]) => {
				const eligibility = designPathCommandEligibility(
					id,
					pathCommandPolicyContext,
				)
				return {
					id: `path-${id}`,
					displayName,
					category: "Path",
					description,
					icon: "HobbyKnifeIcon" as const,
					disabled: !eligibility.eligible,
					...(eligibility.eligible
						? {}
						: { disabledReason: eligibility.reason }),
					do: () => executePathCommand(id),
				}
			}),
			{
				id: "select-all",
				displayName: "Select All",
				category: "Edit",
				description: "Select every visible unlocked object.",
				icon: "CursorArrowIcon",
				shortcut: "⌘ A",
				disabled:
					selectableObjectIds(effectivePolicyDocument.objects).length === 0,
				do: () => {
					setSelectedBlendId(null)
					const objectIds = normalizeDesignSelection(
						document,
						selectableObjectIds(effectivePolicyDocument.objects),
						currentGroupScope,
						effectiveEditableObjectIds,
					)
					setSelection(objectIds)
					setDirectSelection(
						tool === "direct"
							? document.objects.flatMap((object) =>
									objectIds.includes(object.id) &&
									object.geometry.kind === "path"
										? object.geometry.contours.map((contour) => ({
												kind: "contour" as const,
												objectId: object.id,
												contourId: contour.id,
											}))
										: [],
								)
							: [],
					)
				},
			},
			{
				id: "duplicate-offset",
				displayName: "Duplicate Offset",
				category: "Edit",
				description:
					"Duplicate the selected objects twelve points down and right.",
				icon: "PlusIcon",
				shortcut: "⌘ D",
				disabled: selection.length === 0,
				disabledReason: "Select an object first.",
				do: duplicateSelection,
			},
			{
				id: "deselect-all",
				displayName: "Deselect All",
				category: "Edit",
				description: "Clear object, point, blend, and guide selection.",
				icon: "CursorArrowIcon",
				disabled:
					selection.length === 0 &&
					directSelection.length === 0 &&
					selectedBlend === null &&
					selectedGuide === undefined,
				...(selection.length === 0 &&
				directSelection.length === 0 &&
				selectedBlend === null &&
				selectedGuide === undefined
					? { disabledReason: "Nothing is selected." }
					: {}),
				do: () => {
					setSelection([])
					setDirectSelection([])
					setSelectedBlendId(null)
					setSelectedGuideId(null)
					setStatus("Selection cleared.")
				},
			},
			{
				id: "pen-finish-open",
				displayName: "Finish Open Pen Path",
				category: "Path",
				description: "Commit the active Pen draft as an open path.",
				icon: "Pencil1Icon",
				shortcut: "Enter",
				disabled: tool !== "pen" || penPoints.length < 2,
				...(tool !== "pen" || penPoints.length < 2
					? {
							disabledReason:
								tool !== "pen"
									? "Activate the Pen tool first."
									: "Place at least two Pen points.",
						}
					: {}),
				do: () => finishPen(false),
			},
			{
				id: "pen-finish-closed",
				displayName: "Finish Closed Pen Path",
				category: "Path",
				description: "Commit the active Pen draft as a closed path.",
				icon: "Pencil1Icon",
				disabled: tool !== "pen" || penPoints.length < 3,
				...(tool !== "pen" || penPoints.length < 3
					? {
							disabledReason:
								tool !== "pen"
									? "Activate the Pen tool first."
									: "Place at least three Pen points.",
						}
					: {}),
				do: () => finishPen(true),
			},
			{
				id: "pathfinder-cancel",
				displayName: "Cancel Pathfinder",
				category: "Path",
				description: "Cancel the active partitioning Pathfinder operation.",
				icon: "HobbyKnifeIcon",
				disabled:
					activePathfinder === null || activePathfinder.cancellationRequested,
				...(activePathfinder === null || activePathfinder.cancellationRequested
					? {
							disabledReason:
								activePathfinder?.cancellationRequested === true
									? "Pathfinder cancellation is already in progress."
									: "No cancellable Pathfinder operation is active.",
						}
					: {}),
				do: cancelPartitionPathfinder,
			},
			{
				id: "delete-selection",
				displayName: "Delete selection",
				category: "Edit",
				icon: "HobbyKnifeIcon",
				shortcut: "⌫",
				disabled: selection.length === 0 && selectedBlend === null,
				disabledReason: "Select an object or live blend first.",
				do: deleteSelection,
			},
			{
				id: "undo",
				displayName: "Undo",
				category: "Edit",
				icon: "DoubleArrowLeftIcon",
				shortcut: "⌘ Z",
				disabled: !history.canUndo,
				do: () => navigateDesignHistory("undo"),
			},
			{
				id: "redo",
				displayName: "Redo",
				category: "Edit",
				icon: "DoubleArrowRightIcon",
				shortcut: "⇧⌘ Z",
				disabled: !history.canRedo,
				do: () => navigateDesignHistory("redo"),
			},
			...tileRegistryCommands(DESIGN_TILE_REGISTRY, designTileContext).map(
				(command): PaletteCommand => ({
					...command,
					do: () => openTile(command.kind),
				}),
			),
		]
	}
	// The palette and both hotbars read the list several times per update; it
	// is rebuilt only when one of its inputs changed.
	let commands: readonly PaletteCommand[] = []
	let commandsBuiltFrom: readonly unknown[] = []
	const getCommands = (): readonly PaletteCommand[] => {
		const inputs = getPaletteCommandInputs()
		const sourceSession = getSourceSession()
		const history = getHistory()
		const builtFrom = [
			inputs,
			sourceSession,
			getVersionControl(),
			history.canUndo,
			history.canRedo,
		]
		if (builtFrom.some((value, index) => value !== commandsBuiltFrom[index])) {
			commandsBuiltFrom = builtFrom
			commands = buildCommands(inputs, sourceSession, history)
		}
		return commands
	}

	onCommit(
		() => [getDocument(), getSourceSession()],
		() => {
			const sourceSession = getSourceSession()
			const projectStorage = getProjectStorage()
			const document = getDocument()

			const serialized = JSON.stringify(document)
			if (serialized === serializedDocument) {
				if (sourceSession === undefined && !preserveInvalidStorage)
					browserLocalStorage()?.setItem(DESIGN_STORAGE_KEY, serialized)
				window.document.title = `${document.title} — create-design`
				return
			}
			serializedDocument = serialized
			if (sourceSession === undefined) {
				preserveInvalidStorage = false
				browserLocalStorage()?.setItem(
					DESIGN_STORAGE_KEY,
					JSON.stringify(document),
				)
			} else {
				const revision = getPersistence().localRevision + 1
				saveDocuments.set(revision, document)
				const recoveryDraft = {
					version: 1 as const,
					baseRevision: getPersistence().durableRevision,
					document,
					updatedAt: Date.now(),
				}
				updatePersistence({ type: "edit", recoveryDraft })
				const storage = projectStorage
				if (storage !== null) writeDesignRecoveryDraft(storage, recoveryDraft)
			}
			window.document.title = `${document.title} — create-design`
		},
	)

	onCommit(
		() => [getPersistence().status, getSourceSession()],
		() => {
			const sourceSession = getSourceSession()
			const persistence = getPersistence()

			if (sourceSession === undefined || persistence.status !== "dirty") return
			updatePersistence({ type: "queue" })
		},
	)

	onCommit(
		() => [
			getPersistence().queuedRevision,
			getPersistence().status,
			getSourceSession(),
		],
		() => {
			const sourceSession = getSourceSession()
			const persistence = getPersistence()

			if (
				sourceSession === undefined ||
				persistence.status !== "queued" ||
				persistence.queuedRevision === null
			)
				return
			const revision = persistence.queuedRevision
			const pendingDocument = saveDocuments.get(revision) ?? getDocument()
			updatePersistence({ type: "save-started", revision })
			void sourceSession.save(pendingDocument).then(
				(result) => {
					updatePersistence({
						type: "save-succeeded",
						revision,
						durableRevision: result.revision,
					})
					saveDocuments.delete(revision)
				},
				(error: unknown) => {
					updatePersistence({
						type: "save-failed",
						revision,
						message:
							error instanceof Error
								? error.message
								: "The source write failed.",
					})
				},
			)
		},
	)

	onCommit(
		() => [
			getPersistence().durableRevision,
			getPersistence().localRevision,
			getPersistence().status,
			getSourceSession(),
		],
		() => {
			const sourceSession = getSourceSession()
			const projectStorage = getProjectStorage()
			const persistence = getPersistence()

			if (sourceSession === undefined) return
			const storage = projectStorage
			if (storage === null) return
			if (persistence.status === "saved") {
				clearDesignRecoveryDraft(storage)
				return
			}
			if (!persistenceNeedsUnloadWarning(persistence)) return
			writeDesignRecoveryDraft(storage, {
				version: 1,
				baseRevision: persistence.durableRevision,
				document: getDocument(),
				updatedAt: Date.now(),
			})
		},
	)

	onCommit(
		() => getSourceSession(),
		() => {
			const sourceSession = getSourceSession()

			return sourceSession?.subscribeLinkedArtboards?.(setLinkedArtboards)
		},
	)

	onCommit(
		() => getSourceSession(),
		() => {
			const sourceSession = getSourceSession()
			const projectStorage = getProjectStorage()

			if (sourceSession === undefined) return
			const applyExternalUpdate = (
				update: DesignExternalSourceUpdate,
				force = false,
			): void => {
				if (!update.ok) {
					updatePersistence({
						type: "external-invalid",
						diagnostics: update.diagnostics,
					})
					return
				}
				if (!force && persistenceNeedsUnloadWarning(getPersistence())) {
					updatePersistence({
						type: "external-conflict",
						message: "Source changed on disk while local work was pending.",
					})
					return
				}
				registerHeadlessTextFontResources(update.fonts)
				setImageResources(update.images ?? [])
				if (update.linkedArtboards !== undefined)
					setLinkedArtboards(update.linkedArtboards)
				serializedDocument = JSON.stringify(update.document)
				editorState.actions.loadExternalDocument({
					document: update.document,
					durableRevision: update.revision,
				})
				setSelection([])
				const storage = projectStorage
				if (storage !== null) clearDesignRecoveryDraft(storage)
			}
			return sourceSession.subscribeDocument((update) =>
				applyExternalUpdate(update),
			)
		},
	)

	onCommit(
		() => [getPersistence(), getSourceSession()],
		() => {
			const sourceSession = getSourceSession()
			const projectStorage = getProjectStorage()
			const persistence = getPersistence()

			if (
				sourceSession === undefined ||
				!persistenceNeedsUnloadWarning(persistence)
			)
				return
			const beforeUnload = (event: BeforeUnloadEvent): void => {
				event.preventDefault()
				event.returnValue = ""
			}
			const pageHide = (): void => {
				const storage = projectStorage
				if (storage === null) return
				writeDesignRecoveryDraft(storage, {
					version: 1,
					baseRevision: getPersistence().durableRevision,
					document: getDocument(),
					updatedAt: Date.now(),
				})
			}
			window.addEventListener("beforeunload", beforeUnload)
			window.addEventListener("pagehide", pageHide)
			return () => {
				window.removeEventListener("beforeunload", beforeUnload)
				window.removeEventListener("pagehide", pageHide)
			}
		},
	)

	onMount(() => {
		const element = artboardWrap
		if (element === null) return
		const observer = new ResizeObserver(([entry]) => {
			if (entry === undefined) return
			const width = Math.round(entry.contentRect.width)
			const height = Math.round(entry.contentRect.height)
			if (!(width > 0) || !(height > 0)) return
			setCanvasViewport((current) =>
				current.width === width && current.height === height
					? current
					: { width, height },
			)
		})
		observer.observe(element)
		onCleanup(() => observer.disconnect())
	})

	// Fit the view when the active artboard or the viewport size changes, and
	// not when the artboard is merely edited.
	onCommit(
		() =>
			`${getActiveArtboard().id}\0${getCanvasViewport().width}\0${getCanvasViewport().height}`,
		() => {
			const canvasViewport = getCanvasViewport()
			const activeArtboard = getActiveArtboard()

			if (!(canvasViewport.width > 0) || !(canvasViewport.height > 0)) return
			setCanvasView(initialDesignCanvasView(canvasViewport, activeArtboard))
		},
	)

	onCommit(
		() => [getActiveArtboardId(), getDocument()],
		() => {
			const document = getDocument()
			const activeArtboardId = getActiveArtboardId()

			if (document.artboards.some(({ id }) => id === activeArtboardId)) return
			setActiveArtboardId(activeDesignArtboard(document).id)
		},
	)

	// Shortcuts and held modifiers. The handlers read the state current at the
	// event, so one registration serves the editor's lifetime.
	onMount(() => {
		const updateGestureModifiers = (event: KeyboardEvent): void => {
			const snapSettings = getSnapSettings()
			const activeArtboard = getActiveArtboard()
			const effectivePolicyDocument = getEffectivePolicyDocument()
			const interactionBoundsForObject = getInteractionBoundsForObject()
			const worldScale = getWorldScale()

			if (event.key !== "Shift" && event.key !== "Alt") return
			const plotted = getGuidePlot()
			if (event.key === "Shift" && plotted !== null) {
				const next = {
					...plotted,
					b: event.shiftKey
						? constrainGuidePointToAngle(plotted.a, plotted.rawB)
						: plotted.rawB,
					constrained: event.shiftKey,
				}
				setGuidePlot(next)
			}
			const gesture = activeGesture
			if (gesture?.kind === "direct") {
				if (event.key !== "Alt" || gesture.controller === null) return
				const nextGesture = { ...gesture, altKey: event.altKey }
				setGesture(nextGesture)
				const preview = translateDirectSelection(
					nextGesture.original,
					nextGesture.selection,
					{
						x: nextGesture.current.x - nextGesture.start.x,
						y: nextGesture.current.y - nextGesture.start.y,
					},
					{
						fixedHandles: nextGesture.altKey,
						...(nextGesture.controller === null
							? {}
							: { controller: nextGesture.controller }),
					},
				)
				const changed = preview.objects.filter(
					(object, index) => object !== nextGesture.original.objects[index],
				)
				setPreviewObjects(changed)
				return
			}
			if (
				gesture === null ||
				gesture.kind === "pan" ||
				gesture.kind === "segment-action" ||
				gesture.kind === "corner" ||
				gesture.kind === "artboard" ||
				gesture.kind === "guide"
			)
				return
			if (gesture.kind === "perspective") {
				const resolved = resolvePerspectiveGesture(
					gesture,
					gesture.rawCurrent,
					{ shiftKey: event.shiftKey, altKey: event.altKey },
				)
				setGesture(resolved.gesture)
				setPerspectiveCage(resolved.quad)
				const baked = bakePerspectiveObjects(
					gesture.originals,
					gesture.bounds,
					resolved.quad,
					gesture.sourceQuad,
				)
				if (baked.ok) {
					setPreviewObjects(baked.objects)
					setActiveSnapGuides(designSnapGuides(resolved.snap, activeArtboard))
				}
				return
			}
			const transition = reduceVectorGesture(
				gesture.state,
				{
					type: "modifiers",
					pointerId: gesture.state.pointerId,
					modifiers: {
						shiftKey: event.shiftKey,
						altKey: event.altKey,
						additive: event.shiftKey || event.metaKey || event.ctrlKey,
					},
				},
				gesturePolicy,
			)
			if (transition.state === null) return
			setGesture({ ...gesture, state: transition.state })
			setGesturePreview(transition.preview)
			if (gesture.kind === "move" || gesture.kind === "transform") {
				const nextGesture = { ...gesture, state: transition.state }
				const resolved = resolveDesignGestureObject(
					effectivePolicyDocument,
					nextGesture,
					transition.preview,
					worldScale,
					snapSettings,
					interactionBoundsForObject,
				)
				if (resolved !== null) {
					setPreviewObjects(resolved.objects)
					setActiveSnapGuides(designSnapGuides(resolved.snap, activeArtboard))
				}
			}
		}
		const keydown = (event: KeyboardEvent): void => {
			const document = getDocument()
			const tool = getTool()
			const selection = getObjectSelection()
			const groupScope = getGroupScope()
			const directSelection = getDirectSelection()
			const appearanceTarget = getAppearanceTarget()
			const paletteOpen = getPaletteOpen()
			const helpOpen = getHelpOpen()
			const curvatureCombEnabled = getCurvatureCombEnabled()
			const tilingStatus = getTilingStatus()
			const penPoints = getPenPoints()
			const selectedGuideId = getSelectedGuideId()
			const currentGroupScope = getCurrentGroupScope()
			const effectivePolicyDocument = getEffectivePolicyDocument()
			const effectiveEditableObjectIds = getEffectiveEditableObjectIds()
			const curvatureCombDisabledReason = getCurvatureCombDisabledReason()
			const selectedLockedObject = getSelectedLockedObject()

			updateGestureModifiers(event)
			if (event.defaultPrevented) return
			if (
				isCommandPaletteKeyboardEvent(
					event,
					/Mac|iPhone|iPad/.test(navigator.platform),
				)
			) {
				event.preventDefault()
				openCommandPalette()
				return
			}
			if (
				paletteOpen ||
				tilingStatus.management ||
				editableTarget(event.target)
			)
				return
			if (helpOpen && event.key === "Escape") {
				event.preventDefault()
				closeHelp()
				return
			}
			const mod = event.metaKey || event.ctrlKey
			const key = event.key.toLowerCase()
			if (isCurvatureShortcut(event, MAC_LIKE)) {
				event.preventDefault()
				if (curvatureCombDisabledReason === null || curvatureCombEnabled)
					setCurvatureCombEnabled((enabled) => !enabled)
				else setStatus(curvatureCombDisabledReason)
				return
			}
			const stackCommand = designStackShortcutCommand(event, MAC_LIKE)
			if (stackCommand !== null) {
				event.preventDefault()
				stackSelection(stackCommand)
				return
			}
			// Leave Mod-X to the browser so it can dispatch the `cut` event.
			if (mod && key === "x") return
			if (mod && event.key.toLowerCase() === "a") {
				event.preventDefault()
				const objectIds = normalizeDesignSelection(
					document,
					selectableObjectIds(effectivePolicyDocument.objects),
					currentGroupScope,
					effectiveEditableObjectIds,
				)
				setSelection(objectIds)
				if (tool === "direct")
					setDirectSelection(
						document.objects.flatMap((object) =>
							objectIds.includes(object.id) && object.geometry.kind === "path"
								? object.geometry.contours.map((contour) => ({
										kind: "contour" as const,
										objectId: object.id,
										contourId: contour.id,
									}))
								: [],
						),
					)
				setStatus(`Selected ${objectIds.length} visible unlocked objects.`)
				return
			}
			if (mod && event.key.toLowerCase() === "e") {
				event.preventDefault()
				exportDocument()
				return
			}
			if (mod && event.key.toLowerCase() === "d") {
				event.preventDefault()
				duplicateSelection()
				return
			}
			if (mod && event.key.toLowerCase() === "g") {
				event.preventDefault()
				if (event.shiftKey) ungroupSelection()
				else groupSelection()
				return
			}
			if (mod && event.key.toLowerCase() === "z") {
				event.preventDefault()
				navigateDesignHistory(event.shiftKey ? "redo" : "undo")
				return
			}
			if (key === "x" && !mod && !event.altKey) {
				event.preventDefault()
				if (event.shiftKey) swapSingleObjectAppearance()
				else
					activateAppearanceTarget(
						appearanceTarget === "fill" ? "stroke" : "fill",
					)
				return
			}
			if (event.key === "Enter" && tool === "pen") {
				event.preventDefault()
				finishPen()
				return
			}
			if (event.key === "Escape") {
				if (tool === "pen" && getPenPoints().length >= 2) {
					event.preventDefault()
					finishPen()
					return
				}
				const canceledGesture =
					activeGesture !== null || getGuidePlot() !== null
				cancelCanvasGesture()
				if (canceledGesture) {
					event.preventDefault()
					setStatus("Canceled canvas gesture.")
					return
				}
				const exitedGroupId = groupScope.at(-1)
				if (exitedGroupId !== undefined) {
					const parentScope = groupScope.at(-2) ?? null
					const group = designGroupSelectionUnit(document, exitedGroupId)
					const descendantId = group?.objectIds[0]
					const unit =
						descendantId === undefined
							? null
							: designSelectionUnitAtObject(document, descendantId, parentScope)
					setGroupScope((current) => current.slice(0, -1))
					setSelection(unit?.objectIds ?? [])
					setDirectSelection([])
					setStatus(`Exited ${group?.name ?? "group"}; group selected.`)
					return
				}
				setSelection([])
				setSelectedBlendId(null)
				setDirectSelection([])
				setSelectedGuideId(null)
				setStatus("Selection cleared.")
				return
			}
			if (
				["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
			) {
				const amount = keyboardStepMultiplier(event, MAC_LIKE)
				const delta = {
					x:
						event.key === "ArrowLeft"
							? -amount
							: event.key === "ArrowRight"
								? amount
								: 0,
					y:
						event.key === "ArrowUp"
							? -amount
							: event.key === "ArrowDown"
								? amount
								: 0,
				}
				const effectiveDirectSelection =
					tool === "direct"
						? directSelectionForTranslation(document, directSelection)
						: directSelection
				if (
					tool === "direct" &&
					!sameDirectSelection(effectiveDirectSelection, directSelection)
				)
					setDirectSelection(effectiveDirectSelection)
				const next =
					tool === "direct"
						? translateDirectSelection(
								document,
								effectiveDirectSelection,
								delta,
							)
						: selectedLockedObject !== undefined
							? document
							: {
									...document,
									objects: document.objects.map((object) =>
										selection.includes(object.id) && !object.locked
											? translateObject(object, delta.x, delta.y)
											: object,
									),
								}
				if (selectedLockedObject !== undefined && tool !== "direct") {
					event.preventDefault()
					setStatus(
						`Unlock ${selectedLockedObject.name} before nudging the complete selection.`,
					)
					return
				}
				if (
					next !== document &&
					(selection.length > 0 || effectiveDirectSelection.length > 0)
				) {
					event.preventDefault()
					commit(next)
					setStatus("Nudged selection.")
				}
				return
			}
			if (event.key === "Backspace" || event.key === "Delete") {
				if (tool === "pen" && penPoints.length > 0) {
					event.preventDefault()
					const points = getPenPoints().slice(0, -1)
					setPenPoints(points)
				} else if (tool === "artboard") {
					event.preventDefault()
					deleteArtboard()
				} else if (selectedGuideId !== null) {
					event.preventDefault()
					const next = deleteDesignGuide(document, selectedGuideId)
					if (next === document) setStatus("Locked guides cannot be deleted.")
					else {
						commit(next)
						setSelectedGuideId(null)
						setStatus("Guide deleted.")
					}
				} else {
					event.preventDefault()
					deleteSelection()
				}
				return
			}
			const entry = Object.entries(DESIGN_TOOLS).find(
				([, definition]) =>
					definition.key.toLowerCase() === event.key.toLowerCase(),
			)
			if (entry !== undefined && !mod && !event.altKey) {
				event.preventDefault()
				selectTool(entry[0] as DesignTool)
			}
		}
		window.addEventListener("keydown", keydown)
		window.addEventListener("keyup", updateGestureModifiers)
		onCleanup(() => {
			window.removeEventListener("keydown", keydown)
			window.removeEventListener("keyup", updateGestureModifiers)
		})
	})

	onMount(() => {
		const writeSelection = (
			clipboard: DataTransfer,
			objectIds: readonly string[],
		): number =>
			writeDesignClipboard(
				clipboard,
				getDocument(),
				objectIds,
				createDesignVectorAdapter(getActiveHierarchyScope()).clipboard(
					getDocument(),
					objectIds,
				),
			)
		const copy = (event: ClipboardEvent): void => {
			const document = getDocument()
			const selection = getObjectSelection()
			const paletteOpen = getPaletteOpen()
			const selectedBlend = getSelectedBlend()

			if (
				paletteOpen ||
				editableTarget(event.target) ||
				event.clipboardData === null
			)
				return
			if (selectedBlend !== null) {
				const payload = copyDesignBlendSelection(document, [selectedBlend.id])
				if (payload === null) return
				event.clipboardData.setData(DESIGN_BLEND_MIME, JSON.stringify(payload))
				event.preventDefault()
				setStatus(`Copied ${selectedBlend.name} with both endpoints.`)
				return
			}
			let count: number
			try {
				count = writeSelection(event.clipboardData, selection)
			} catch {
				setStatus("Could not write the selection to the clipboard.")
				return
			}
			if (count === 0) return
			event.preventDefault()
			setStatus(`Copied ${count} vector object${count === 1 ? "" : "s"}.`)
		}
		const cut = (event: ClipboardEvent): void => {
			const document = getDocument()
			const historyAt = getHistoryAt()
			const selection = getObjectSelection()
			const groupScope = getGroupScope()
			const directSelection = getDirectSelection()
			const paletteOpen = getPaletteOpen()
			const activeLayerId = getActiveLayerId()
			const activeHierarchyScope = getActiveHierarchyScope()
			const selectedUnavailableEntry = getSelectedUnavailableEntry()

			if (paletteOpen || editableTarget(event.target)) return
			if (activeGesture !== null || getPenPoints().length > 0) {
				setStatus(
					"Finish the active canvas gesture before cutting the selection.",
				)
				return
			}
			if (event.clipboardData === null) {
				setStatus("Clipboard access is unavailable; the selection was not cut.")
				return
			}
			const capturedSelection = [...selection]
			if (capturedSelection.length === 0) {
				setStatus("Select one or more complete objects to cut.")
				return
			}
			if (selectedUnavailableEntry !== undefined) {
				setStatus(
					effectiveStateReason(
						selectedUnavailableEntry,
						"cutting the selection",
					) ?? "The selection is unavailable.",
				)
				return
			}
			const result = applyDesignVectorIntent(
				document,
				capturedSelection,
				{
					kind: "delete",
					objectIds: capturedSelection,
				},
				activeHierarchyScope,
			)
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			let count: number
			try {
				count = writeSelection(event.clipboardData, capturedSelection)
			} catch {
				setStatus(
					"Could not write the selection to the clipboard; nothing was cut.",
				)
				return
			}
			if (count === 0) {
				setStatus("The selection could not be copied; nothing was cut.")
				return
			}
			event.preventDefault()
			const deletedIds = new Set(capturedSelection)
			pathCommandSelections.set(document, {
				objectSelection: capturedSelection,
				directSelection,
			})
			historySelections.set(historyAt, {
				objectSelection: capturedSelection,
				directSelection,
				layerId: activeLayerId,
				groupScope,
			})
			const nextDirectSelection = directSelection.filter(
				(target) => !deletedIds.has(target.objectId),
			)
			const remainingGroupIds = new Set(
				result.document.groups.map((group) => group.id),
			)
			const nextGroupScope = groupScope.filter((id) =>
				remainingGroupIds.has(id),
			)
			pathCommandSelections.set(result.document, {
				objectSelection: result.selection,
				directSelection: nextDirectSelection,
			})
			historySelections.set(historyAt + 1, {
				objectSelection: result.selection,
				directSelection: nextDirectSelection,
				layerId: activeLayerId,
				groupScope: nextGroupScope,
			})
			commit(result.document)
			setSelection(result.selection)
			setDirectSelection(nextDirectSelection)
			setStatus(`Cut ${count} vector object${count === 1 ? "" : "s"}.`)
		}
		const paste = (event: ClipboardEvent): void => {
			const document = getDocument()
			const selection = getObjectSelection()
			const paletteOpen = getPaletteOpen()
			const activeArtboard = getActiveArtboard()
			const activeHierarchyScope = getActiveHierarchyScope()
			const activeLayerPasteUnavailableReason =
				getActiveLayerPasteUnavailableReason()
			const fallbackSwatchId = getFallbackSwatchId()

			if (
				paletteOpen ||
				editableTarget(event.target) ||
				event.clipboardData === null
			)
				return
			if (activeLayerPasteUnavailableReason !== null) {
				setStatus(activeLayerPasteUnavailableReason)
				return
			}
			const serializedBlend = event.clipboardData.getData(DESIGN_BLEND_MIME)
			if (serializedBlend.length > 0) {
				try {
					const payload = JSON.parse(serializedBlend) as Parameters<
						typeof pasteDesignBlendSelection
					>[1]
					const result = pasteDesignBlendSelection(
						document,
						payload,
						nextId,
						undefined,
						activeHierarchyScope,
					)
					if (result !== null) {
						event.preventDefault()
						commit(result.document)
						setSelection([])
						setDirectSelection([])
						setSelectedBlendId(result.blendIds[0] ?? null)
						setStatus(
							"Pasted live blend with fresh endpoint and blend identities.",
						)
						return
					}
				} catch {
					setStatus("The clipboard live blend payload is invalid.")
					return
				}
			}
			const nativeAddition = readDesignClipboard(
				event.clipboardData,
				document,
				nextId,
				{
					activeArtboard,
					nativeOnly: true,
				},
			)
			if (nativeAddition !== null && nativeAddition.objects.length > 0) {
				const result = importDesignObjects(
					document,
					selection,
					nativeAddition,
					activeHierarchyScope,
				)
				if (!result.ok) {
					setStatus(result.error)
					return
				}
				event.preventDefault()
				commit(result.document)
				setSelection(result.selection)
				setStatus(
					`Pasted ${nativeAddition.objects.length} vector object${nativeAddition.objects.length === 1 ? "" : "s"}.`,
				)
				return
			}
			const vector = readVectorClipboard(event.clipboardData)
			if (vector !== null) {
				if (fallbackSwatchId === undefined) {
					setStatus("Add a document swatch before pasting vector artwork.")
					return
				}
				const result = importDesignVectorClipboard(
					document,
					selection,
					vector,
					nextId,
					fallbackSwatchId,
					activeHierarchyScope,
				)
				if (!result.ok) {
					setStatus(result.error)
					return
				}
				event.preventDefault()
				commit(result.document)
				setSelection(result.selection)
				setStatus(
					`Pasted ${result.selection.length} vector object${result.selection.length === 1 ? "" : "s"}.`,
				)
				return
			}
			const fallbackAddition = readDesignClipboard(
				event.clipboardData,
				document,
				nextId,
				{
					activeArtboard,
				},
			)
			if (fallbackAddition === null || fallbackAddition.objects.length === 0)
				return
			const result = importDesignObjects(
				document,
				selection,
				fallbackAddition,
				activeHierarchyScope,
			)
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			event.preventDefault()
			commit(result.document)
			setSelection(result.selection)
			setStatus(
				`Pasted ${fallbackAddition.objects.length} vector object${fallbackAddition.objects.length === 1 ? "" : "s"}.`,
			)
		}
		window.addEventListener("copy", copy)
		window.addEventListener("cut", cut)
		window.addEventListener("paste", paste)
		onCleanup(() => {
			window.removeEventListener("copy", copy)
			window.removeEventListener("cut", cut)
			window.removeEventListener("paste", paste)
		})
	})

	const gestureModifiers = (
		event: Pick<PointerEvent, "shiftKey" | "altKey" | "metaKey" | "ctrlKey">,
	) => ({
		shiftKey: event.shiftKey,
		altKey: event.altKey,
		additive: event.shiftKey || event.metaKey || event.ctrlKey,
	})
	const gesturePointer = (
		event: KonvaEventObject<PointerEvent>,
		snaps: readonly VectorSnapGuide[] = [],
		worldOverride?: CanvasPoint,
		rawWorldOverride?: CanvasPoint,
		screenOverride?: CanvasPoint,
	) => {
		const screen = screenOverride ??
			event.target.getStage()?.getPointerPosition() ?? {
				x: event.evt.offsetX,
				y: event.evt.offsetY,
			}
		const rawWorld = pagePoint(event)
		const world = worldOverride ?? rawWorld
		return {
			world,
			rawWorld: rawWorldOverride ?? rawWorld,
			screen,
			modifiers: gestureModifiers(event.evt),
			snaps,
		}
	}
	const resolveCreationPoint = (point: CanvasPoint): DesignPointSnapResult => {
		const snapSettings = getSnapSettings()
		const effectivePolicyDocument = getEffectivePolicyDocument()
		const worldScale = getWorldScale()
		return snapDesignPoint(
			point,
			effectivePolicyDocument,
			worldScale,
			snapSettings,
		)
	}
	const resolvePerspectiveGesture = (
		gesture: Extract<CanvasGesture, { readonly kind: "perspective" }>,
		rawCurrent: CanvasPoint,
		modifiers = gesture.modifiers,
	) => {
		const snapSettings = getSnapSettings()
		const effectivePolicyDocument = getEffectivePolicyDocument()
		const worldScale = getWorldScale()

		const cornerAcquisition = isPerspectiveCornerHandle(gesture.handle)
			? resolvePerspectiveCornerAcquisition(
					gesture.cornerAcquisition,
					gesture.sourceQuad,
					gesture.handle,
					{
						x: rawCurrent.x - gesture.start.x,
						y: rawCurrent.y - gesture.start.y,
					},
					modifiers.shiftKey,
				)
			: null
		const resolvedModifiers =
			cornerAcquisition?.choice === null || cornerAcquisition === null
				? modifiers
				: { ...modifiers, cornerAcquisition: cornerAcquisition.choice }
		const rawQuad = resolvePerspectiveQuad(
			gesture.bounds,
			gesture.handle,
			gesture.start,
			rawCurrent,
			resolvedModifiers,
			gesture.sourceQuad,
		)
		const rawHandle = perspectiveHandlePoint(rawQuad, gesture.handle)
		const snap = snapDesignPoint(
			rawHandle,
			{
				...effectivePolicyDocument,
				objects: effectivePolicyDocument.objects.filter(
					({ id }) => !gesture.originals.some((object) => object.id === id),
				),
			},
			worldScale,
			snapSettings,
		)
		const current = {
			x: rawCurrent.x + snap.point.x - rawHandle.x,
			y: rawCurrent.y + snap.point.y - rawHandle.y,
		}
		const quad = resolvePerspectiveQuad(
			gesture.bounds,
			gesture.handle,
			gesture.start,
			current,
			resolvedModifiers,
			gesture.sourceQuad,
		)
		return {
			gesture: {
				...gesture,
				rawCurrent,
				current,
				modifiers,
				cornerAcquisition,
			},
			quad,
			snap,
		}
	}
	const clearCreationSnapHint = (restoreToolStatus = true): void => {
		const tool = getTool()

		setActiveSnapGuides([])
		if (restoreToolStatus && creationSnapStatus)
			setStatus(`${DESIGN_TOOLS[tool].label} tool`)
		creationSnapStatus = false
	}
	const showCreationSnapHint = (
		snap: DesignPointSnapResult,
		preview?: Extract<VectorGesturePreview, { readonly kind: "shape" }>,
	): void => {
		const tool = getTool()
		const activeArtboard = getActiveArtboard()

		const displayed =
			preview === undefined ? snap : shapeAlignedPointSnap(snap, preview)
		const guides = designSnapGuides(displayed, activeArtboard)
		setActiveSnapGuides(guides)
		if (guides.length === 0) {
			if (creationSnapStatus) setStatus(`${DESIGN_TOOLS[tool].label} tool`)
			creationSnapStatus = false
			return
		}
		const labels = [
			...new Set(
				displayed.matches
					.filter(({ axis }) => guides.some((guide) => guide.axis === axis))
					.map(({ label }) => label),
			),
		]
		setStatus(`Snap: ${labels.join(" · ")}.`)
		creationSnapStatus = true
	}
	const beginVectorGesture = (
		event: KonvaEventObject<PointerEvent>,
		down: VectorGestureDownInput,
		originals?: readonly DesignObject[],
		copySelection?: readonly string[],
		creationSnap?: DesignPointSnapResult,
	): void => {
		const document = getDocument()
		const activeArtboard = getActiveArtboard()

		const creationGuides =
			creationSnap === undefined
				? []
				: designSnapGuides(creationSnap, activeArtboard)
		const transition = reduceVectorGesture(
			null,
			{
				...down,
				type: "pointer-down",
				pointerId: event.evt.pointerId,
				pointer:
					creationSnap === undefined
						? gesturePointer(event)
						: gesturePointer(event, creationGuides, creationSnap.point),
			} as VectorGestureDown,
			gesturePolicy,
		)
		if (transition.state === null) return
		const duplicate =
			originals === undefined || copySelection === undefined
				? null
				: duplicateDesignObjects(document, copySelection, nextId, 0, 0)
		const duplicateSelection = new Set(duplicate?.selection ?? [])
		const copy =
			duplicate === null
				? null
				: {
						document: duplicate.document,
						selection: duplicate.selection,
						originals: duplicate.document.objects.filter((object) =>
							duplicateSelection.has(object.id),
						),
					}
		setGesture(
			originals === undefined
				? { kind: "vector", state: transition.state }
				: down.tool === "transform"
					? { kind: "transform", originals, state: transition.state }
					: { kind: "move", originals, copy, state: transition.state },
		)
		setGesturePreview(transition.preview)
		if (creationSnap !== undefined) showCreationSnapHint(creationSnap)
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}

	const startObjectGesture = (
		event: KonvaEventObject<PointerEvent>,
		object: DesignObject,
	): void => {
		const document = getDocument()
		const tool = getTool()
		const selection = getObjectSelection()
		const currentGroupScope = getCurrentGroupScope()
		const effectiveHierarchy = getEffectiveHierarchy()
		const effectiveEditableObjectIds = getEffectiveEditableObjectIds()

		if (tool !== "select" && tool !== "transform" && tool !== "perspective")
			return
		const effective = effectiveHierarchy.byObjectId.get(object.id)
		if (effective !== undefined && (!effective.visible || effective.locked)) {
			event.cancelBubble = true
			setStatus(
				effectiveStateReason(effective, "selecting the object") ??
					"The object is unavailable.",
			)
			return
		}
		const interaction = designSelectInteraction(
			document,
			selection,
			object.id,
			currentGroupScope,
			gestureModifiers(event.evt).additive,
			effectiveEditableObjectIds,
		)
		if (interaction === null) return
		const { unit } = interaction
		event.cancelBubble = true
		if (unit.kind === "group") {
			const screen = gesturePointer(event).screen
			const candidate = groupClickCandidate
			const elapsed =
				candidate === null
					? Number.POSITIVE_INFINITY
					: event.evt.timeStamp - candidate.timeStamp
			const secondClick =
				candidate?.groupId === unit.id &&
				elapsed >= 0 &&
				elapsed <= GROUP_DOUBLE_CLICK_MS &&
				Math.hypot(
					screen.x - candidate.screen.x,
					screen.y - candidate.screen.y,
				) <= GROUP_DOUBLE_CLICK_SLOP_PIXELS
			groupPointerPress = {
				pointerId: event.evt.pointerId,
				groupId: unit.id,
				startScreen: screen,
				secondClick,
				dragged: false,
			}
			if (secondClick) groupClickCandidate = null
			else {
				groupClickCandidate = null
				pendingGroupEntry = null
			}
		} else {
			groupClickCandidate = null
			groupPointerPress = null
			pendingGroupEntry = null
		}
		const additive = gestureModifiers(event.evt).additive
		const promotesKey = shouldPromoteDesignKeyObject(
			selection,
			interaction.selection,
			object.id,
			additive,
		)
		setSelection(interaction.selection)
		setDirectSelection([])
		if (promotesKey) {
			setKeyObjectId(object.id)
			setAlignmentTargetState("key-object")
			setStatus(`${object.name} is the key object for alignment.`)
		} else
			setStatus(
				unit.kind === "group"
					? `${unit.name} selected as one group. Double-click to edit its contents.`
					: `${unit.name} selected.`,
			)
		if (additive) return
		const originals = interaction.objects
		const locked = interaction.lockedObject
		if (locked !== null) {
			setStatus(
				`Selected ${unit.name}, but ${locked.name} is locked; unlock it to move the complete unit.`,
			)
			return
		}
		beginVectorGesture(
			event,
			{ tool: "select", targetId: object.id },
			originals,
			interaction.selection,
		)
	}

	const selectBlendFromCanvas = (
		event: KonvaEventObject<PointerEvent>,
		blendId: string,
	): void => {
		const document = getDocument()
		const tool = getTool()
		const effectiveHierarchy = getEffectiveHierarchy()

		if (tool !== "select" && tool !== "transform" && tool !== "perspective")
			return
		const blend = document.blends?.find(({ id }) => id === blendId)
		if (blend === undefined || blend.hidden || blend.locked) return
		const unavailable = [blend.startObjectId, blend.endObjectId]
			.map((id) => effectiveHierarchy.byObjectId.get(id))
			.find(
				(entry): entry is DesignEffectiveHierarchyEntry =>
					entry !== undefined && (!entry.visible || entry.locked),
			)
		if (unavailable !== undefined) {
			setStatus(
				effectiveStateReason(unavailable, "selecting the live blend") ??
					"The live blend is unavailable.",
			)
			return
		}
		event.cancelBubble = true
		setSelection([])
		setDirectSelection([])
		setSelectedBlendId(blend.id)
		setStatus(`${blend.name} selected as one live blend.`)
	}

	const enterObjectGroup = (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
		object: DesignObject,
	): void => {
		const document = getDocument()
		const tool = getTool()
		const currentGroupScope = getCurrentGroupScope()

		if (tool !== "select" && tool !== "transform" && tool !== "perspective")
			return
		const unit = designSelectionUnitAtObject(
			document,
			object.id,
			currentGroupScope,
		)
		if (object.geometry.kind === "text" && unit?.kind !== "group") {
			event.cancelBubble = true
			cancelCanvasGesture()
			beginTextEditing(object)
			return
		}
		if (unit?.kind !== "group" || pendingGroupEntry !== unit.id) return
		event.cancelBubble = true
		pendingGroupEntry = null
		groupClickCandidate = null
		groupPointerPress = null
		const child = designSelectionUnitAtObject(document, object.id, unit.id)
		setGroupScope((current) => [...current, unit.id])
		setSelection(child?.objectIds ?? unit.objectIds)
		setDirectSelection([])
		setStatus(`Editing inside ${unit.name}. Press Escape to select the group.`)
	}

	const startDirectGesture = (
		event: KonvaEventObject<PointerEvent>,
		target: DesignDirectSelectionTarget,
	): void => {
		const document = getDocument()
		const directSelection = getDirectSelection()

		event.cancelBubble = true
		const additive = gestureModifiers(event.evt).additive
		const alreadySelected = directSelection.some(
			(candidate) =>
				directSelectionKey(candidate) === directSelectionKey(target),
		)
		const next =
			!additive && alreadySelected
				? directSelection
				: toggleDirectSelection(directSelection, target, additive)
		const effective = directSelectionForTranslation(document, next)
		setDirectSelection(effective)
		setSelection([...new Set(effective.map((candidate) => candidate.objectId))])
		if (additive || effective.length === 0) return
		const start = pagePoint(event)
		setGesture({
			kind: "direct",
			pointerId: event.evt.pointerId,
			start,
			current: start,
			original: document,
			selection: effective,
			captureTarget: event.evt.currentTarget,
			controller:
				target.kind === "node"
					? { objectId: target.objectId, pointId: target.pointId }
					: null,
			altKey: event.evt.altKey,
		})
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}
	const selectObjectNodesFromFill = (
		event: KonvaEventObject<PointerEvent>,
		object: DesignObject,
	): void => {
		const document = getDocument()
		const tool = getTool()
		const directSelection = getDirectSelection()
		const effectiveHierarchy = getEffectiveHierarchy()

		if (tool !== "direct" || object.geometry.kind !== "path") return
		const effective = effectiveHierarchy.byObjectId.get(object.id)
		if (effective === undefined || !effective.visible || effective.locked)
			return
		event.cancelBubble = true
		const contours = projectDesignVectorObject(document, object).contours
		const next = toggleDirectObjectSelection(
			directSelection,
			object.id,
			contours.map(({ id }) => id),
			gestureModifiers(event.evt).additive,
		)
		setDirectSelection(next)
		setSelection([...new Set(next.map((target) => target.objectId))])
		setSelectedBlendId(null)
		setStatus(
			next.some((target) => target.objectId === object.id)
				? `All nodes in ${object.name} selected.`
				: `${object.name} removed from direct selection.`,
		)
	}
	const startSegmentAction = (
		event: KonvaEventObject<PointerEvent>,
		action: "add-handles" | "cut",
		reference: DesignSegmentReference,
	): void => {
		const document = getDocument()

		event.cancelBubble = true
		setGesture({
			kind: "segment-action",
			action,
			pointerId: event.evt.pointerId,
			startScreen: gesturePointer(event).screen,
			original: document,
			reference,
		})
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}
	const selectDirectContour = (event: KonvaEventObject<MouseEvent>): void => {
		const tool = getTool()
		const directSelection = getDirectSelection()
		const effectivePolicyDocument = getEffectivePolicyDocument()
		const worldScale = getWorldScale()

		if (tool !== "direct") return
		const hit = nearestDirectSelectionHit(
			effectivePolicyDocument,
			effectivePolicyDocument.objects,
			pagePoint(event),
			worldScale,
			{ contour: true },
		)
		if (hit?.target.kind !== "contour") return
		event.cancelBubble = true
		const next = toggleDirectSelection(
			directSelection,
			hit.target,
			gestureModifiers(event.evt).additive,
		)
		setDirectSelection(next)
		setSelection([...new Set(next.map(({ objectId }) => objectId))])
		setStatus(`Selected contour ${hit.target.contourId}.`)
	}
	const startCornerGesture = (
		event: KonvaEventObject<PointerEvent>,
		objectId: string,
		fallback: Readonly<{
			readonly contourId: string
			readonly pointId: string
		}>,
		anchor: CanvasPoint,
	): void => {
		const document = getDocument()
		const tool = getTool()
		const directSelection = getDirectSelection()
		const cornerControlsForObject = getCornerControlsForObject()

		event.cancelBubble = true
		const object = document.objects.find(({ id }) => id === objectId)
		if (object?.geometry.kind !== "path") return
		const selected = directSelection.flatMap((target) =>
			target.kind === "node" && target.objectId === objectId
				? [{ contourId: target.contourId, pointId: target.pointId }]
				: [],
		)
		const targets =
			tool === "select"
				? cornerControlsForObject(object).map(({ contour, point }) => ({
						contourId: contour.id,
						pointId: point.id,
					}))
				: selected.length === 0
					? [fallback]
					: selected
		const contours = object.geometry.contours
		const corners = targets.flatMap((target) => {
			const contour = contours.find(
				(candidate) => candidate.id === target.contourId,
			)
			const point = contour?.points.find(({ id }) => id === target.pointId)
			return point === undefined ||
				(point.mode ??
					(point.incoming === undefined && point.outgoing === undefined
						? "hard"
						: "soft")) !== "hard"
				? []
				: [
						{
							contourId: target.contourId,
							pointId: target.pointId,
							amount: point.corner?.amount ?? 0,
							profile: point.corner?.profile ?? ("circular" as const),
						},
					]
		})
		if (corners.length === 0) return
		setGesture({
			kind: "corner",
			pointerId: event.evt.pointerId,
			start: pagePoint(event),
			anchor,
			original: document,
			objectId,
			corners,
		})
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}
	const beginArtboardGesture = (
		event: KonvaEventObject<PointerEvent>,
		point: CanvasPoint,
	): void => {
		const document = getDocument()
		const activeArtboard = getActiveArtboard()
		const worldScale = getWorldScale()

		const hits = designArtboardsAtPoint(document.artboards, point)
		let hit = hits.find(({ id }) => id === activeArtboard.id) ?? hits.at(-1)
		if (event.evt.altKey && hits.length > 1) {
			const current = hits.findIndex(({ id }) => id === activeArtboard.id)
			hit = hits[(current + 1) % hits.length]
		}
		if (hit === undefined) {
			const snap = resolveCreationPoint(point)
			const start = snap.point
			const id = `artboard:${nextId()}`
			setGesture({
				kind: "artboard",
				pointerId: event.evt.pointerId,
				mode: "create",
				start,
				original: {
					id,
					name: `Artboard ${document.artboards.length + 1}`,
					x: start.x,
					y: start.y,
					width: 1,
					height: 1,
				},
				resizeX: 1,
				resizeY: 1,
			})
			showCreationSnapHint(snap)
		} else {
			clearCreationSnapHint(false)
			setActiveArtboardId(hit.id)
			const tolerance = 8 / worldScale
			const resizeX =
				Math.abs(point.x - hit.x) <= tolerance
					? -1
					: Math.abs(point.x - (hit.x + hit.width)) <= tolerance
						? 1
						: 0
			const resizeY =
				Math.abs(point.y - hit.y) <= tolerance
					? -1
					: Math.abs(point.y - (hit.y + hit.height)) <= tolerance
						? 1
						: 0
			setGesture({
				kind: "artboard",
				pointerId: event.evt.pointerId,
				mode: resizeX === 0 && resizeY === 0 ? "move" : "resize",
				start: point,
				original: hit,
				resizeX,
				resizeY,
			})
		}
		setSelection([])
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}
	const previewArtboardGesture = (
		gesture: Extract<CanvasGesture, { readonly kind: "artboard" }>,
		point: CanvasPoint,
	): void => {
		const document = getDocument()
		const moveArtworkWithArtboard = getMoveArtworkWithArtboard()

		const delta = {
			x: point.x - gesture.start.x,
			y: point.y - gesture.start.y,
		}
		if (gesture.mode === "create") {
			const bounds = {
				x: Math.min(gesture.start.x, point.x),
				y: Math.min(gesture.start.y, point.y),
				width: Math.max(1, Math.abs(delta.x)),
				height: Math.max(1, Math.abs(delta.y)),
			}
			const preview = createDesignArtboard(
				document,
				gesture.original.id,
				bounds,
			).document
			setPreviewArtboardDocument(preview)
			return
		}
		let { x, y, width, height } = gesture.original
		if (gesture.mode === "move") {
			x += delta.x
			y += delta.y
		} else {
			if (gesture.resizeX < 0) {
				x = Math.min(
					gesture.original.x + gesture.original.width - 1,
					x + delta.x,
				)
				width = gesture.original.width - (x - gesture.original.x)
			} else if (gesture.resizeX > 0) width = Math.max(1, width + delta.x)
			if (gesture.resizeY < 0) {
				y = Math.min(
					gesture.original.y + gesture.original.height - 1,
					y + delta.y,
				)
				height = gesture.original.height - (y - gesture.original.y)
			} else if (gesture.resizeY > 0) height = Math.max(1, height + delta.y)
		}
		const preview = updateDesignArtboard(
			document,
			gesture.original.id,
			{ x, y, width, height },
			{ moveIntersectingArtwork: moveArtworkWithArtboard },
		)
		setPreviewArtboardDocument(preview)
	}
	const startGuideGesture = (
		event: KonvaEventObject<PointerEvent>,
		guide: DesignGuide,
	): void => {
		const document = getDocument()
		const tool = getTool()

		if (
			tool === "pen" ||
			tool === "knife" ||
			tool === "rect" ||
			tool === "ellipse" ||
			tool === "artboard" ||
			tool === "guide" ||
			tool === "perspective"
		)
			return
		event.cancelBubble = true
		setSelectedGuideId(guide.id)
		if (guide.locked) {
			setStatus("Guide is locked. Unlock it in Canvas settings to move it.")
			return
		}
		setGesture({
			kind: "guide",
			pointerId: event.evt.pointerId,
			id: guide.id,
			original: document,
			start: pagePoint(event),
			guide,
		})
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}
	const finishOpenPenOnDoubleClick = (
		event: KonvaEventObject<MouseEvent | TouchEvent>,
	): void => {
		const tool = getTool()
		const worldScale = getWorldScale()

		if (tool !== "pen" || getPenPoints().length < 2) return
		event.cancelBubble = true
		const points = getPenPoints()
		const previous = points.at(-2)
		const last = points.at(-1)
		if (
			previous === undefined ||
			last === undefined ||
			Math.hypot(last.x - previous.x, last.y - previous.y) * worldScale >
				DESIGN_PEN_DRAG_THRESHOLD_PIXELS
		)
			return
		const deduplicated = points.slice(0, -1)
		setPenPoints(deduplicated)
		finishPen(false)
	}
	const handleStageDoubleClick = (
		event: KonvaEventObject<MouseEvent>,
	): void => {
		finishOpenPenOnDoubleClick(event)
		selectDirectContour(event)
	}
	const handleStageDoubleTap = (event: KonvaEventObject<TouchEvent>): void =>
		finishOpenPenOnDoubleClick(event)

	const pointerDown = (event: KonvaEventObject<PointerEvent>): void => {
		const document = getDocument()
		const tool = getTool()
		const canvasView = getCanvasView()
		const activeHierarchyScope = getActiveHierarchyScope()
		const effectivePolicyDocument = getEffectivePolicyDocument()
		const activeLayerUnavailableReason = getActiveLayerUnavailableReason()
		const authoredAppearance = getAuthoredAppearance()
		const textToolsDisabledReason = getTextToolsDisabledReason()
		const activeTextFont = getActiveTextFont()
		const interactionBoundsForObject = getInteractionBoundsForObject()
		const worldScale = getWorldScale()
		const displayedObjects = getDisplayedObjects()

		setPenProspectiveSegment(null)
		if (event.evt.button === 1) {
			const pointer = event.target.getStage()?.getPointerPosition()
			if (pointer === null || pointer === undefined) return
			setGesture({
				kind: "pan",
				pointerId: event.evt.pointerId,
				start: pointer,
				original: canvasView,
			})
			captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
			return
		}
		const point = pagePoint(event)
		if (tool === "guide") {
			const snap = resolveCreationPoint(point)
			const pending = getGuidePlot()
			if (pending === null) {
				const next = {
					a: snap.point,
					b: snap.point,
					rawB: snap.point,
					constrained: false,
				}
				setGuidePlot(next)
				showCreationSnapHint(snap)
				setStatus(
					`Guide point A at ${Number(snap.point.x.toFixed(2))}, ${Number(snap.point.y.toFixed(2))} pt. Click point B; hold Shift for 15° angles.`,
				)
				return
			}
			// Endpoint snapping is resolved first. Shift then constrains that
			// candidate, making the 15° direction authoritative.
			const b = event.evt.shiftKey
				? constrainGuidePointToAngle(pending.a, snap.point)
				: snap.point
			if (Math.hypot(b.x - pending.a.x, b.y - pending.a.y) <= 1e-7) {
				setGuidePlot(null)
				clearCreationSnapHint(false)
				setStatus("Guide canceled: point B must be distinct from point A.")
				return
			}
			const guide: DesignGuide = {
				id: `guide:${nextId()}`,
				a: pending.a,
				b,
			}
			commit(addDesignGuide(document, guide))
			setSelectedGuideId(guide.id)
			setGuidePlot(null)
			clearCreationSnapHint(false)
			setStatus(
				`Created guide from ${Number(guide.a.x.toFixed(2))}, ${Number(guide.a.y.toFixed(2))} to ${Number(guide.b.x.toFixed(2))}, ${Number(guide.b.y.toFixed(2))} pt at ${Number(designGuideAngle(guide).toFixed(1))}°${event.evt.shiftKey ? " (constrained)" : ""}.`,
			)
			return
		}
		if (tool === "artboard") {
			beginArtboardGesture(event, point)
			return
		}
		if (
			activeLayerUnavailableReason !== null &&
			(tool === "rect" ||
				tool === "ellipse" ||
				tool === "text" ||
				tool === "area-text" ||
				tool === "pen")
		) {
			setStatus(activeLayerUnavailableReason)
			return
		}
		if (tool === "rect" || tool === "ellipse") {
			beginVectorGesture(
				event,
				{ tool },
				undefined,
				undefined,
				resolveCreationPoint(point),
			)
			return
		}
		if (tool === "text") {
			if (activeTextFont === null) {
				setStatus(
					textToolsDisabledReason ??
						"Choose a workspace font before creating text.",
				)
				return
			}
			const object = createDesignTextObject({
				id: `object:${nextId()}`,
				name: `Point text ${document.objects.length + 1}`,
				mode: "point",
				x: point.x,
				y: point.y,
				appearance: authoredAppearance,
				text: DESIGN_TEXT_INITIAL_DRAFT,
				typography: {
					...DEFAULT_DESIGN_TEXT_TYPOGRAPHY,
					font: activeTextFont,
				},
			})
			commit(
				appendDesignHierarchyObjects(
					{ ...document, objects: [...document.objects, object] },
					[object.id],
					activeHierarchyScope,
				),
			)
			beginTextEditing(object, true)
			return
		}
		if (tool === "area-text") {
			if (activeTextFont === null) {
				setStatus(
					textToolsDisabledReason ??
						"Choose a workspace font before creating text.",
				)
				return
			}
			beginVectorGesture(event, { tool: "rect" })
			return
		}
		if (tool === "pen") {
			const snap = resolveCreationPoint(point)
			const prospective = resolveDesignPenProspectiveSegment(
				getPenPoints(),
				snap.point,
				worldScale,
			)
			if (prospective.closesDraft) {
				finishPen(true)
				return
			}
			beginVectorGesture(event, { tool: "pen" }, undefined, undefined, snap)
			return
		}
		if (tool === "knife" || tool === "direct") {
			const hit = nearestDirectSelectionHit(
				effectivePolicyDocument,
				effectivePolicyDocument.objects,
				point,
				worldScale,
			)
			if (
				hit?.target.kind === "segment" &&
				hit.parameter !== undefined &&
				(tool === "knife" || event.evt.altKey)
			) {
				startSegmentAction(event, tool === "knife" ? "cut" : "add-handles", {
					objectId: hit.target.objectId,
					contourId: hit.target.contourId,
					segmentIndex: hit.target.segmentIndex,
					parameter: hit.parameter,
				})
				return
			}
			if (tool === "knife") {
				setStatus(
					hit === null
						? "Knife did not find an editable path segment."
						: "Knife cuts segment interiors; nodes and handles take precedence.",
				)
				return
			}
			const target = hit?.target ?? null
			if (target === null) {
				const liveShape = nearestDesignObject(
					displayedObjects,
					point,
					worldScale,
					0,
					interactionBoundsForObject,
				)
				if (liveShape?.object.geometry.kind === "rectangle") {
					setSelection([liveShape.object.id])
					setDirectSelection([])
					setStatus(
						`${liveShape.object.name} is a live rectangle. Choose Convert to Path & Edit Corners to reveal its inset corner handles.`,
					)
					return
				}
				if (!gestureModifiers(event.evt).additive) {
					setSelection([])
					setDirectSelection([])
				}
				beginVectorGesture(event, { tool: "select", targetId: null })
			} else startDirectGesture(event, target)
			return
		}
		const hit = nearestDesignObject(
			displayedObjects,
			point,
			worldScale,
			tool === "select" || tool === "transform" || tool === "perspective"
				? 12
				: 0,
			interactionBoundsForObject,
		)
		if (hit === null)
			beginVectorGesture(event, { tool: "select", targetId: null })
		else startObjectGesture(event, hit.object)
	}

	const resolveCornerGesture = (
		gesture: Extract<CanvasGesture, { readonly kind: "corner" }>,
		current: CanvasPoint,
	) => {
		const selection = getObjectSelection()
		const activeHierarchyScope = getActiveHierarchyScope()

		const distances = designInwardDistances(
			gesture.anchor,
			gesture.start,
			current,
		) ?? { start: 0, current: 0 }
		return applyDesignVectorIntent(
			gesture.original,
			selection,
			{
				kind: "set-corner-profile",
				objectId: gesture.objectId,
				corners: gesture.corners.map((corner) => ({
					...corner,
					amount: designCornerAmountFromInwardDrag(
						corner.amount,
						distances.start,
						distances.current,
					),
				})),
			},
			activeHierarchyScope,
		)
	}

	const pointerMove = (event: KonvaEventObject<PointerEvent>): void => {
		const tool = getTool()
		const snapSettings = getSnapSettings()
		const activeArtboard = getActiveArtboard()
		const effectivePolicyDocument = getEffectivePolicyDocument()
		const activeLayerUnavailableReason = getActiveLayerUnavailableReason()
		const interactionBoundsForObject = getInteractionBoundsForObject()
		const worldScale = getWorldScale()

		const gesture = activeGesture
		if (gesture === null) {
			const pendingGuide = getGuidePlot()
			if (tool === "guide" && pendingGuide !== null) {
				const snap = resolveCreationPoint(pagePoint(event))
				const b = event.evt.shiftKey
					? constrainGuidePointToAngle(pendingGuide.a, snap.point)
					: snap.point
				const next = {
					a: pendingGuide.a,
					b,
					rawB: snap.point,
					constrained: event.evt.shiftKey,
				}
				setGuidePlot(next)
				if (event.evt.shiftKey) clearCreationSnapHint(false)
				else showCreationSnapHint(snap)
				setStatus(
					`Guide point B at ${Number(b.x.toFixed(2))}, ${Number(b.y.toFixed(2))} pt${event.evt.shiftKey ? ` · constrained ${Number(designGuideAngle(next).toFixed(1))}°` : snap.line === undefined ? "" : ` · snap: ${snap.line.label}`}.`,
				)
				return
			}
			const creationTool =
				tool === "pen" ||
				tool === "rect" ||
				tool === "ellipse" ||
				tool === "artboard" ||
				tool === "guide"
			if (
				!creationTool ||
				(tool !== "artboard" && activeLayerUnavailableReason)
			) {
				setPenProspectiveSegment(null)
				clearCreationSnapHint()
				return
			}
			const snap = resolveCreationPoint(pagePoint(event))
			showCreationSnapHint(snap)
			setPenProspectiveSegment(
				tool === "pen" && getPenPoints().length > 0
					? resolveDesignPenProspectiveSegment(
							getPenPoints(),
							snap.point,
							worldScale,
						)
					: null,
			)
			return
		}
		if (gesture.kind === "pan") {
			if (gesture.pointerId !== event.evt.pointerId) return
			const pointer = event.target.getStage()?.getPointerPosition()
			if (pointer === null || pointer === undefined) return
			setCanvasView({
				...gesture.original,
				x: gesture.original.x + pointer.x - gesture.start.x,
				y: gesture.original.y + pointer.y - gesture.start.y,
			})
			return
		}
		if (gesture.kind === "segment-action") return
		if (gesture.kind === "direct") {
			if (gesture.pointerId !== event.evt.pointerId) return
			const current = pagePoint(event)
			const nextGesture = { ...gesture, current, altKey: event.evt.altKey }
			setGesture(nextGesture)
			const preview = translateDirectSelection(
				nextGesture.original,
				nextGesture.selection,
				{
					x: current.x - nextGesture.start.x,
					y: current.y - nextGesture.start.y,
				},
				{
					fixedHandles: nextGesture.altKey && nextGesture.controller !== null,
					...(nextGesture.controller === null
						? {}
						: { controller: nextGesture.controller }),
				},
			)
			const changed = preview.objects.filter(
				(object, index) => object !== gesture.original.objects[index],
			)
			setPreviewObjects(changed)
			return
		}
		if (gesture.kind === "corner") {
			if (gesture.pointerId !== event.evt.pointerId) return
			const result = resolveCornerGesture(gesture, pagePoint(event))
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			const changed = result.document.objects.filter(
				(object, index) => object !== gesture.original.objects[index],
			)
			setPreviewObjects(changed)
			return
		}
		if (gesture.kind === "artboard") {
			if (gesture.pointerId !== event.evt.pointerId) return
			const point = pagePoint(event)
			if (gesture.mode === "create") {
				const snap = resolveCreationPoint(point)
				previewArtboardGesture(gesture, snap.point)
				showCreationSnapHint(snap)
			} else previewArtboardGesture(gesture, point)
			return
		}
		if (gesture.kind === "guide") {
			if (gesture.pointerId !== event.evt.pointerId) return
			const current = pagePoint(event)
			const moved = translateDesignGuide(gesture.guide, {
				x: current.x - gesture.start.x,
				y: current.y - gesture.start.y,
			})
			setGesture({ ...gesture, start: current, guide: moved })
			setGuidePreview(moved)
			return
		}
		if (gesture.kind === "perspective") {
			if (gesture.pointerId !== event.evt.pointerId) return
			const resolved = resolvePerspectiveGesture(
				gesture,
				pagePoint(event),
				gestureModifiers(event.evt),
			)
			setGesture(resolved.gesture)
			setPerspectiveCage(resolved.quad)
			setActiveSnapGuides(designSnapGuides(resolved.snap, activeArtboard))
			const baked = bakePerspectiveObjects(
				gesture.originals,
				gesture.bounds,
				resolved.quad,
				gesture.sourceQuad,
			)
			if (!baked.ok) {
				setStatus(baked.error)
				return
			}
			setPreviewObjects(baked.objects)
			const labels = [
				...new Set(resolved.snap.matches.map(({ label }) => label)),
			]
			setStatus(
				labels.length === 0
					? "Perspective Transform preview."
					: `Snap: ${labels.join(" · ")}.`,
			)
			return
		}
		const groupPress = groupPointerPress
		if (groupPress?.pointerId === event.evt.pointerId) {
			const screen = event.target.getStage()?.getPointerPosition() ?? {
				x: event.evt.offsetX,
				y: event.evt.offsetY,
			}
			const threshold = groupPress.secondClick
				? GROUP_DOUBLE_CLICK_SLOP_PIXELS
				: GROUP_DRAG_THRESHOLD_PIXELS
			if (
				Math.hypot(
					screen.x - groupPress.startScreen.x,
					screen.y - groupPress.startScreen.y,
				) >= threshold
			) {
				groupPress.dragged = true
				groupClickCandidate = null
				pendingGroupEntry = null
			}
			if (groupPress.secondClick && !groupPress.dragged) return
		}
		if (gesture.state.pointerId !== event.evt.pointerId) return
		const creationSnap =
			(tool === "rect" || tool === "ellipse") &&
			gesture.kind === "vector" &&
			(gesture.state.tool === "rect" || gesture.state.tool === "ellipse")
				? resolveCreationPoint(pagePoint(event))
				: undefined
		const creationGuides =
			creationSnap === undefined
				? []
				: designSnapGuides(creationSnap, activeArtboard)
		const transition = reduceVectorGesture(
			gesture.state,
			{
				type: "pointer-move",
				pointerId: event.evt.pointerId,
				pointer:
					creationSnap === undefined
						? gesturePointer(event)
						: gesturePointer(event, creationGuides, creationSnap.point),
			},
			gesturePolicy,
		)
		if (transition.state === null) return
		const nextGesture = { ...gesture, state: transition.state }
		setGesture(nextGesture)
		setGesturePreview(transition.preview)
		if (creationSnap !== undefined && transition.preview?.kind === "shape")
			showCreationSnapHint(creationSnap, transition.preview)
		if (nextGesture.kind !== "move" && nextGesture.kind !== "transform") return
		const resolved = resolveDesignGestureObject(
			effectivePolicyDocument,
			nextGesture,
			transition.preview,
			worldScale,
			snapSettings,
			interactionBoundsForObject,
		)
		if (resolved === null) return
		setPreviewObjects(resolved.objects)
		setActiveSnapGuides(designSnapGuides(resolved.snap, activeArtboard))
	}

	const finishPointer = (event: PointerEvent, captureTarget: unknown): void => {
		const document = getDocument()
		const historyAt = getHistoryAt()
		const tool = getTool()
		const selection = getObjectSelection()
		const groupScope = getGroupScope()
		const directSelection = getDirectSelection()
		const activeSnapGuides = getActiveSnapGuides()
		const snapSettings = getSnapSettings()
		const activeArtboard = getActiveArtboard()
		const currentGroupScope = getCurrentGroupScope()
		const activeLayerId = getActiveLayerId()
		const activeHierarchyScope = getActiveHierarchyScope()
		const effectivePolicyDocument = getEffectivePolicyDocument()
		const effectiveEditableObjectIds = getEffectiveEditableObjectIds()
		const selectedGroup = getSelectedGroup()
		const authoredAppearance = getAuthoredAppearance()
		const textToolsDisabledReason = getTextToolsDisabledReason()
		const activeTextFont = getActiveTextFont()
		const interactionBoundsForObject = getInteractionBoundsForObject()
		const worldScale = getWorldScale()

		// Successful branches must detach first: explicit capture release can
		// synchronously emit lostpointercapture into the cancellation listener.
		const gesture = activeGesture
		const groupPress = groupPointerPress
		// Konva's stage pointer cache can still contain pointerdown or an earlier
		// pointermove when a press, drag, and release land in one browser frame.
		// The native release event is authoritative for the final sample.
		const releaseScreen = screenPointFromClient(event)
		const releasePoint = documentPointFromClient(event)
		if (gesture === null) {
			if (groupPress?.pointerId !== event.pointerId) return
			if (groupPress.secondClick) pendingGroupEntry = groupPress.groupId
			else
				groupClickCandidate = {
					groupId: groupPress.groupId,
					screen: groupPress.startScreen,
					timeStamp: event.timeStamp,
				}
			groupPointerPress = null
			return
		}
		if (gesture.kind === "pan") {
			if (gesture.pointerId !== event.pointerId) return
			setCanvasView({
				...gesture.original,
				x: gesture.original.x + releaseScreen.x - gesture.start.x,
				y: gesture.original.y + releaseScreen.y - gesture.start.y,
			})
			setGesture(null)
			releaseDesignPointer(captureTarget, event.pointerId)
			return
		}
		if (gesture.kind === "segment-action") {
			if (gesture.pointerId !== event.pointerId) return
			setGesture(null)
			releaseDesignPointer(captureTarget, event.pointerId)
			if (
				Math.hypot(
					releaseScreen.x - gesture.startScreen.x,
					releaseScreen.y - gesture.startScreen.y,
				) > GROUP_DOUBLE_CLICK_SLOP_PIXELS
			) {
				setStatus(
					gesture.action === "cut"
						? "Knife cut cancelled because the pointer moved."
						: "Bézier handle insertion cancelled because the pointer moved.",
				)
				return
			}
			if (getDocument() !== gesture.original) {
				setStatus("The path changed before the segment edit completed.")
				return
			}
			const result =
				gesture.action === "cut"
					? cutDesignSegment(gesture.original, gesture.reference, nextId)
					: addDesignSegmentHandles(gesture.original, gesture.reference)
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			const beforeSelection = {
				objectSelection: selection,
				directSelection,
				layerId: activeLayerId,
				groupScope,
			}
			const afterSelection = {
				objectSelection: result.objectSelection,
				directSelection: result.directSelection,
				layerId: activeLayerId,
				groupScope,
			}
			pathCommandSelections.set(gesture.original, beforeSelection)
			pathCommandSelections.set(result.document, afterSelection)
			historySelections.set(historyAt, beforeSelection)
			historySelections.set(historyAt + 1, afterSelection)
			commit(result.document)
			setSelection(result.objectSelection)
			setDirectSelection(result.directSelection)
			setStatus(result.message)
			return
		}
		if (gesture.kind === "direct") {
			if (gesture.pointerId !== event.pointerId) return
			const changed = translateDirectSelection(
				gesture.original,
				gesture.selection,
				{
					x: releasePoint.x - gesture.start.x,
					y: releasePoint.y - gesture.start.y,
				},
				{
					fixedHandles: event.altKey && gesture.controller !== null,
					...(gesture.controller === null
						? {}
						: { controller: gesture.controller }),
				},
			).objects.filter(
				(object, index) => object !== gesture.original.objects[index],
			)
			setGesture(null)
			setPreviewObjects([])
			releaseDesignPointer(gesture.captureTarget, event.pointerId)
			if (changed.length > 0) {
				const byId = new Map(changed.map((object) => [object.id, object]))
				commit({
					...document,
					objects: document.objects.map(
						(object) => byId.get(object.id) ?? object,
					),
				})
				setStatus(`Edited ${directSelectionDescription(gesture.selection)}.`)
			}
			return
		}
		if (gesture.kind === "corner") {
			if (gesture.pointerId !== event.pointerId) return
			const result = resolveCornerGesture(gesture, releasePoint)
			setGesture(null)
			setPreviewObjects([])
			releaseDesignPointer(captureTarget, event.pointerId)
			if (!result.ok) {
				setStatus(result.error)
				return
			}
			const changed = result.document.objects.filter(
				(object, index) => object !== gesture.original.objects[index],
			)
			if (changed.length > 0) {
				const byId = new Map(changed.map((object) => [object.id, object]))
				commit({
					...document,
					objects: document.objects.map(
						(object) => byId.get(object.id) ?? object,
					),
				})
				setStatus(
					`Adjusted ${gesture.corners.length} corner profile${gesture.corners.length === 1 ? "" : "s"}.`,
				)
			}
			return
		}
		if (gesture.kind === "artboard") {
			if (gesture.pointerId !== event.pointerId) return
			if (getPreviewArtboardDocument() !== null) {
				if (gesture.mode === "create") {
					const snap = resolveCreationPoint(releasePoint)
					previewArtboardGesture(gesture, snap.point)
				} else previewArtboardGesture(gesture, releasePoint)
			}
			const preview = getPreviewArtboardDocument()
			setGesture(null)
			creationSnapStatus = false
			setActiveSnapGuides([])
			setPreviewArtboardDocument(null)
			releaseDesignPointer(captureTarget, event.pointerId)
			if (preview !== null && preview !== document) {
				commit(preview)
				setActiveArtboardId(gesture.original.id)
				setStatus(
					gesture.mode === "create"
						? "Created an artboard."
						: `${gesture.mode === "move" ? "Moved" : "Resized"} ${gesture.original.name}.`,
				)
			} else if (gesture.mode !== "create")
				setStatus(`Selected ${gesture.original.name}.`)
			return
		}
		if (gesture.kind === "guide") {
			if (gesture.pointerId !== event.pointerId) return
			const moved = translateDesignGuide(gesture.guide, {
				x: releasePoint.x - gesture.start.x,
				y: releasePoint.y - gesture.start.y,
			})
			setGesture(null)
			releaseDesignPointer(captureTarget, event.pointerId)
			setGuidePreview(null)
			commit(
				updateDesignGuide(gesture.original, gesture.id, {
					a: moved.a,
					b: moved.b,
				}),
			)
			setStatus(
				`Moved ${Number(designGuideAngle(moved).toFixed(1))}° guide through ${Number(moved.a.x.toFixed(2))}, ${Number(moved.a.y.toFixed(2))} pt.`,
			)
			return
		}
		if (gesture.kind === "perspective") {
			if (gesture.pointerId !== event.pointerId) return
			const resolved = resolvePerspectiveGesture(gesture, releasePoint, {
				shiftKey: event.shiftKey,
				altKey: event.altKey,
			})
			setGesture(null)
			setPreviewObjects([])
			releaseDesignPointer(captureTarget, event.pointerId)
			setPerspectiveCage(null)
			setActiveSnapGuides([])
			setTransformCursor(null)
			if (
				Math.hypot(
					releasePoint.x - gesture.start.x,
					releasePoint.y - gesture.start.y,
				) *
					worldScale <
				4
			) {
				setStatus("Perspective Transform canceled: no change.")
				return
			}
			const baked = bakePerspectiveObjects(
				gesture.originals,
				gesture.bounds,
				resolved.quad,
				gesture.sourceQuad,
			)
			if (!baked.ok) {
				setStatus(baked.error)
				return
			}
			const byId = new Map(baked.objects.map((object) => [object.id, object]))
			setCommittedPerspectiveCage({
				quad: resolved.quad,
				objectSignature: JSON.stringify(baked.objects),
			})
			commit({
				...document,
				objects: document.objects.map(
					(object) => byId.get(object.id) ?? object,
				),
			})
			setStatus(
				`Applied Perspective Transform to ${baked.objects.length} object${baked.objects.length === 1 ? "" : "s"}.`,
			)
			return
		}
		if (
			groupPress?.pointerId === event.pointerId &&
			Math.hypot(
				releaseScreen.x - groupPress.startScreen.x,
				releaseScreen.y - groupPress.startScreen.y,
			) >=
				(groupPress.secondClick
					? GROUP_DOUBLE_CLICK_SLOP_PIXELS
					: GROUP_DRAG_THRESHOLD_PIXELS)
		)
			groupPress.dragged = true
		if (
			groupPress?.pointerId === event.pointerId &&
			groupPress.secondClick &&
			!groupPress.dragged
		) {
			setGesture(null)
			releaseDesignPointer(captureTarget, event.pointerId)
			groupPointerPress = null
			pendingGroupEntry = groupPress.groupId
			setPreviewObjects([])
			setGesturePreview(null)
			setActiveSnapGuides([])
			creationSnapStatus = false
			return
		}
		if (gesture.state.pointerId !== event.pointerId) return
		if (gesture.kind === "transform") setTransformCursor(null)
		const creationSnap =
			(tool === "rect" || tool === "ellipse") &&
			gesture.kind === "vector" &&
			(gesture.state.tool === "rect" || gesture.state.tool === "ellipse")
				? resolveCreationPoint(releasePoint)
				: undefined
		const creationGuides =
			creationSnap === undefined
				? activeSnapGuides
				: designSnapGuides(creationSnap, activeArtboard)
		const transition = reduceVectorGesture(
			gesture.state,
			{
				type: "pointer-up",
				pointerId: event.pointerId,
				pointer:
					creationSnap === undefined
						? {
								world: releasePoint,
								rawWorld: releasePoint,
								screen: releaseScreen,
								modifiers: gestureModifiers(event),
								snaps: activeSnapGuides,
							}
						: {
								world: creationSnap.point,
								rawWorld: releasePoint,
								screen: releaseScreen,
								modifiers: gestureModifiers(event),
								snaps: creationGuides,
							},
			},
			gesturePolicy,
		)
		setGesture(null)
		releaseDesignPointer(captureTarget, event.pointerId)
		setGesturePreview(null)
		clearCreationSnapHint()
		if (transition.intent?.kind === "pen-node") {
			const intent = transition.intent
			const points = [
				...getPenPoints(),
				{
					...intent.point,
					id: `point:${nextId()}`,
					...(intent.handles === null ? {} : intent.handles),
				},
			]
			setPenPoints(points)
			setPenProspectiveSegment(null)
			return
		}
		if (transition.intent?.kind === "shape") {
			const bounds = transition.intent.bounds
			if (tool === "area-text") {
				if (activeTextFont === null) {
					setStatus(
						textToolsDisabledReason ??
							"Choose a workspace font before creating text.",
					)
					return
				}
				const object = createDesignTextObject({
					id: `object:${nextId()}`,
					name: `Area text ${document.objects.length + 1}`,
					mode: "area",
					x: bounds.minX,
					y: bounds.minY,
					width: bounds.maxX - bounds.minX,
					height: bounds.maxY - bounds.minY,
					appearance: authoredAppearance,
					text: DESIGN_TEXT_INITIAL_DRAFT,
					typography: {
						...DEFAULT_DESIGN_TEXT_TYPOGRAPHY,
						font: activeTextFont,
					},
				})
				commit(
					appendDesignHierarchyObjects(
						{ ...document, objects: [...document.objects, object] },
						[object.id],
						activeHierarchyScope,
					),
				)
				beginTextEditing(object, true)
				return
			}
			const object: DesignObject = {
				id: `object:${nextId()}`,
				name: `${transition.intent.shape === "rect" ? "Rectangle" : "Ellipse"} ${document.objects.length + 1}`,
				geometry:
					transition.intent.shape === "rect"
						? {
								kind: "rectangle",
								x: bounds.minX,
								y: bounds.minY,
								width: bounds.maxX - bounds.minX,
								height: bounds.maxY - bounds.minY,
							}
						: {
								kind: "ellipse",
								centerX: (bounds.minX + bounds.maxX) / 2,
								centerY: (bounds.minY + bounds.maxY) / 2,
								radiusX: (bounds.maxX - bounds.minX) / 2,
								radiusY: (bounds.maxY - bounds.minY) / 2,
							},
				transform: IDENTITY_DESIGN_TRANSFORM,
				appearance: authoredAppearance,
			}
			commit(
				appendDesignHierarchyObjects(
					{ ...document, objects: [...document.objects, object] },
					[object.id],
					activeHierarchyScope,
				),
			)
			setSelection([object.id])
			setStatus(`Created ${object.name}.`)
			return
		}
		if (transition.intent?.kind === "select-marquee") {
			const intent = transition.intent
			if (tool === "direct") {
				const targets = marqueeDirectSelection(
					effectivePolicyDocument,
					intent.bounds,
				)
				setDirectSelection((current) => {
					const next = intent.additive
						? [
								...new Map(
									[...current, ...targets].map((target) => [
										directSelectionKey(target),
										target,
									]),
								).values(),
							]
						: targets
					setSelection([...new Set(next.map((target) => target.objectId))])
					return next
				})
				return
			}
			const ids = normalizeDesignSelection(
				document,
				marqueeObjectIds(
					effectivePolicyDocument.objects,
					intent.bounds,
					interactionBoundsForObject,
				),
				currentGroupScope,
				effectiveEditableObjectIds,
			)
			setSelection((current) =>
				intent.additive
					? normalizeDesignSelection(
							document,
							[...current, ...ids],
							currentGroupScope,
							effectiveEditableObjectIds,
						)
					: ids,
			)
			setDirectSelection([])
			return
		}
		const finalGesture =
			gesture.kind === "move" || gesture.kind === "transform"
				? {
						...gesture,
						state: {
							...gesture.state,
							modifiers: gestureModifiers(event),
						},
					}
				: null
		const finalResolved =
			finalGesture === null || transition.intent === null
				? null
				: resolveDesignGestureObject(
						effectivePolicyDocument,
						finalGesture,
						transition.intent,
						worldScale,
						snapSettings,
						interactionBoundsForObject,
					)
		const committedPreviews = finalResolved?.objects ?? []
		setPreviewObjects([])
		if (committedPreviews.length > 0) {
			const byId = new Map(
				committedPreviews.map((object) => [object.id, object]),
			)
			const copyPlan =
				finalGesture?.kind === "move" && finalGesture.state.modifiers.altKey
					? finalGesture.copy
					: null
			const commitDocument = copyPlan?.document ?? document
			commit({
				...commitDocument,
				objects: commitDocument.objects.map(
					(object) => byId.get(object.id) ?? object,
				),
			})
			if (copyPlan !== null) {
				setSelection(copyPlan.selection)
				setDirectSelection([])
				setStatus(
					`Copied ${copyPlan.selection.length} object${copyPlan.selection.length === 1 ? "" : "s"} with Alt/Option-drag.`,
				)
			} else
				setStatus(
					selectedGroup === null
						? "Moved selection."
						: `Moved ${selectedGroup.name} as one group.`,
				)
		}
		if (groupPress?.pointerId === event.pointerId) {
			if (!groupPress.dragged && !groupPress.secondClick)
				groupClickCandidate = {
					groupId: groupPress.groupId,
					screen: groupPress.startScreen,
					timeStamp: event.timeStamp,
				}
			groupPointerPress = null
		}
	}

	const pointerUp = (event: KonvaEventObject<PointerEvent>): void => {
		finishPointer(event.evt, event.evt.currentTarget)
	}
	const cancelPointer = (pointerId: number, captureTarget: unknown): void => {
		const gesture = activeGesture
		if (gesture === null) return
		const activePointerId =
			gesture.kind === "pan" ||
			gesture.kind === "direct" ||
			gesture.kind === "segment-action" ||
			gesture.kind === "corner" ||
			gesture.kind === "artboard" ||
			gesture.kind === "guide" ||
			gesture.kind === "perspective"
				? gesture.pointerId
				: gesture.state.pointerId
		if (activePointerId !== pointerId) return
		setGesture(null)
		groupPointerPress = null
		pendingGroupEntry = null
		if (
			gesture.kind !== "pan" &&
			gesture.kind !== "direct" &&
			gesture.kind !== "segment-action" &&
			gesture.kind !== "corner" &&
			gesture.kind !== "artboard" &&
			gesture.kind !== "guide" &&
			gesture.kind !== "perspective"
		)
			reduceVectorGesture(
				gesture.state,
				{ type: "pointer-cancel", pointerId },
				gesturePolicy,
			)
		releaseDesignPointer(captureTarget, pointerId)
		setPreviewObjects([])
		setGesturePreview(null)
		setPerspectiveCage(null)
		setActiveSnapGuides([])
		creationSnapStatus = false
		setPreviewArtboardDocument(null)
		setGuidePreview(null)
		setTransformCursor(null)
		if (gesture.kind === "vector" && gesture.state.tool === "pen") {
			setPenPoints([])
			setPenProspectiveSegment(null)
		}
	}
	const pointerCancel = (event: KonvaEventObject<PointerEvent>): void => {
		if (getGuidePlot() !== null) {
			setGuidePlot(null)
			clearCreationSnapHint(false)
			setStatus("Guide creation canceled.")
		}
		cancelPointer(event.evt.pointerId, event.evt.currentTarget)
	}
	const pointerLeave = (): void => {
		setPenProspectiveSegment(null)
		clearCreationSnapHint(activeGesture === null)
	}
	onMount(() => {
		const listener = (event: PointerEvent): void => {
			if (activeGesture === null) return
			finishPointer(event, event.target)
		}
		// Konva normally forwards pointer-up from its canvas. A window listener is
		// the native fallback for high-velocity releases that do not get routed
		// through the Stage before the browser retires the pointer stream.
		window.addEventListener("pointerup", listener, { capture: true })
		onCleanup(() =>
			window.removeEventListener("pointerup", listener, { capture: true }),
		)
	})
	onMount(() => {
		const element = artboardWrap
		if (element === null) return
		const cancelListener = (event: PointerEvent): void => {
			cancelPointer(event.pointerId, event.currentTarget)
		}
		const lostCaptureListener = (event: PointerEvent): void => {
			const gesture = activeGesture
			if (
				event.buttons === 0 &&
				gesture?.kind === "vector" &&
				gesture.state.tool === "pen" &&
				gesture.state.pointerId === event.pointerId
			) {
				// Some browsers retire capture before their native pointer-up reaches
				// Konva on a same-frame Pen drag. Capture loss still carries the
				// authoritative release coordinates, so finish synchronously before a
				// cancellation path can clear the already-authored draft points.
				finishPointer(event, event.currentTarget)
				return
			}
			cancelListener(event)
		}
		element.addEventListener("pointercancel", cancelListener, {
			capture: true,
		})
		element.addEventListener("lostpointercapture", lostCaptureListener, {
			capture: true,
		})
		onCleanup(() => {
			element.removeEventListener("pointercancel", cancelListener, {
				capture: true,
			})
			element.removeEventListener("lostpointercapture", lostCaptureListener, {
				capture: true,
			})
		})
	})

	const startScale = (
		handle: VectorTransformHandle,
		event: KonvaEventObject<PointerEvent>,
	): void => {
		const document = getDocument()
		const selectedObjects = getSelectedObjects()
		const selectionTransformDisabledReason =
			getSelectionTransformDisabledReason()
		const interactionBoundsForObject = getInteractionBoundsForObject()

		if (selectedObjects.length === 0) return
		if (selectionTransformDisabledReason !== null) {
			setStatus(selectionTransformDisabledReason)
			return
		}
		const bounds = designHierarchySelectionBounds(
			document,
			selectedObjects,
			interactionBoundsForObject,
		)
		if (bounds === null) return
		event.cancelBubble = true
		setTransformCursor(
			handle === "rotation" ? "grabbing" : designTransformHandleCursor(handle),
		)
		beginVectorGesture(
			event,
			{
				tool: "transform",
				targetId: selectedObjects[0]!.id,
				bounds,
				handle,
			},
			selectedObjects,
		)
	}

	const startPerspective = (
		handle: PerspectiveHandle,
		event: KonvaEventObject<PointerEvent>,
	): void => {
		const document = getDocument()
		const selectedObjects = getSelectedObjects()
		const retainedPerspectiveCage = getRetainedPerspectiveCage()
		const perspectiveEligibility = getPerspectiveEligibility()
		const interactionBoundsForObject = getInteractionBoundsForObject()

		if (!perspectiveEligibility.eligible) {
			setStatus(perspectiveEligibility.reason)
			return
		}
		const bounds = designHierarchySelectionBounds(
			document,
			selectedObjects,
			interactionBoundsForObject,
		)
		if (bounds === null) {
			setStatus(
				"Perspective Transform needs a non-degenerate vector selection.",
			)
			return
		}
		const width = bounds.maxX - bounds.minX
		const height = bounds.maxY - bounds.minY
		if (!(width > 1e-6) || !(height > 1e-6)) {
			setStatus(
				"Perspective Transform needs a selection with width and height.",
			)
			return
		}
		event.cancelBubble = true
		const sourceQuad =
			retainedPerspectiveCage ?? perspectiveQuadFromBounds(bounds)
		const start = perspectiveHandlePoint(sourceQuad, handle)
		const gesture: Extract<CanvasGesture, { readonly kind: "perspective" }> = {
			kind: "perspective",
			pointerId: event.evt.pointerId,
			originals: selectedObjects,
			bounds,
			sourceQuad,
			handle,
			start,
			rawCurrent: start,
			current: start,
			modifiers: gestureModifiers(event.evt),
			cornerAcquisition: null,
		}
		setGesture(gesture)
		setPerspectiveCage(sourceQuad)
		setTransformCursor(perspectiveHandleCursor(handle))
		captureDesignPointer(event.evt.currentTarget, event.evt.pointerId)
	}

	const keyboardPerspective = (
		handle: PerspectiveHandle,
		event: TargetedEvent<HTMLButtonElement, KeyboardEvent>,
	): void => {
		const document = getDocument()
		const selectedObjects = getSelectedObjects()
		const retainedPerspectiveCage = getRetainedPerspectiveCage()
		const perspectiveEligibility = getPerspectiveEligibility()
		const worldScale = getWorldScale()
		const selectionBounds = getSelectionBounds()

		if (!perspectiveEligibility.eligible || selectionBounds === null) return
		const arrowDelta =
			event.key === "ArrowLeft"
				? { x: -1 / worldScale, y: 0 }
				: event.key === "ArrowRight"
					? { x: 1 / worldScale, y: 0 }
					: event.key === "ArrowUp"
						? { x: 0, y: -1 / worldScale }
						: event.key === "ArrowDown"
							? { x: 0, y: 1 / worldScale }
							: null
		if (arrowDelta === null) return
		if (
			((handle === "n" || handle === "s") && arrowDelta.x === 0) ||
			((handle === "e" || handle === "w") && arrowDelta.y === 0)
		)
			return
		event.preventDefault()
		const sourceQuad =
			retainedPerspectiveCage ?? perspectiveQuadFromBounds(selectionBounds)
		const start = perspectiveHandlePoint(sourceQuad, handle)
		const gesture: Extract<CanvasGesture, { readonly kind: "perspective" }> = {
			kind: "perspective",
			pointerId: -1,
			originals: selectedObjects,
			bounds: selectionBounds,
			sourceQuad,
			handle,
			start,
			rawCurrent: start,
			current: start,
			modifiers: { shiftKey: event.shiftKey, altKey: event.altKey },
			cornerAcquisition: null,
		}
		const resolved = resolvePerspectiveGesture(gesture, {
			x: start.x + arrowDelta.x,
			y: start.y + arrowDelta.y,
		})
		const baked = bakePerspectiveObjects(
			selectedObjects,
			selectionBounds,
			resolved.quad,
			sourceQuad,
		)
		if (!baked.ok) {
			setStatus(baked.error)
			return
		}
		const byId = new Map(baked.objects.map((object) => [object.id, object]))
		setCommittedPerspectiveCage({
			quad: resolved.quad,
			objectSignature: JSON.stringify(baked.objects),
		})
		commit({
			...document,
			objects: document.objects.map((object) => byId.get(object.id) ?? object),
		})
		setStatus(
			`Adjusted ${PERSPECTIVE_HANDLE_LABELS[handle]} with the keyboard.`,
		)
	}
	const getCanvasDocument = useGetter(ui.canvasDocumentSelector)
	const getLayerUiColorForObject = useGetter(ui.layerUiColorForObjectSelector)
	const getCanvasActiveArtboardId = useGetter(ui.canvasActiveArtboardIdSelector)
	const getCanvasActiveArtboard = useGetter(ui.canvasActiveArtboardSelector)
	const getPreviewById = useGetter(ui.previewByIdSelector)
	const getCanvasAuthoredObjects = useGetter(ui.canvasAuthoredObjectsSelector)
	const getCanvasCurvatureComb = useGetter(ui.canvasCurvatureCombSelector)
	const getDisplayedObjects = useGetter(ui.displayedObjectsSelector)
	const getPreviewSwatch = useGetter(ui.previewSwatchSelector)
	const getPenPreviewFill = useGetter(ui.penPreviewFillSelector)
	const getPenPreviewStroke = useGetter(ui.penPreviewStrokeSelector)
	const getPenPreviewLayerColor = useGetter(ui.penPreviewLayerColorSelector)
	const getSelectionBounds = useGetter(ui.selectionBoundsSelector)
	const getSelectionVisualObjects = useGetter(ui.selectionVisualObjectsSelector)
	const getSelectionLayerColors = useGetter(ui.selectionLayerColorsSelector)
	const getUniqueSelectionLayerColors = useGetter(
		ui.uniqueSelectionLayerColorsSelector,
	)
	const getAggregateSelectionColor = () => {
		const canvasTheme = getCanvasTheme()
		const selectionLayerColors = getSelectionLayerColors()
		const uniqueSelectionLayerColors = getUniqueSelectionLayerColors()
		return uniqueSelectionLayerColors.size === 1
			? selectionLayerColors[0]!
			: canvasTheme.marquee
	}
	const getSelectionStrokeWidthForObject = useGetter(
		ui.selectionStrokeWidthForObjectSelector,
	)

	const recoverDraft = (): void => {
		const persistence = getPersistence()

		const draft = persistence.recoveryDraft
		if (draft === null) return
		const revision = persistence.localRevision + 1
		serializedDocument = JSON.stringify(draft.document)
		saveDocuments.set(revision, draft.document)
		editorState.actions.recoverDocument(draft.document)
		setSelection([])
	}
	const discardDraft = (): void => {
		const sourceSession = getSourceSession()
		const projectStorage = getProjectStorage()

		const storage = projectStorage
		if (storage !== null) clearDesignRecoveryDraft(storage)
		if (sourceSession === undefined)
			updatePersistence({ type: "discard-draft" })
		else void reloadExternal()
	}
	const reloadExternal = async (): Promise<void> => {
		const sourceSession = getSourceSession()
		const projectStorage = getProjectStorage()

		if (sourceSession === undefined) return
		try {
			const update = await sourceSession.reload()
			if (!update.ok) {
				updatePersistence({
					type: "external-invalid",
					diagnostics: update.diagnostics,
				})
				return
			}
			registerHeadlessTextFontResources(update.fonts)
			setImageResources(update.images ?? [])
			if (update.linkedArtboards !== undefined)
				setLinkedArtboards(update.linkedArtboards)
			serializedDocument = JSON.stringify(update.document)
			editorState.actions.loadExternalDocument({
				document: update.document,
				durableRevision: update.revision,
			})
			setSelection([])
			const storage = projectStorage
			if (storage !== null) clearDesignRecoveryDraft(storage)
		} catch (error) {
			updatePersistence({
				type: "external-conflict",
				message:
					error instanceof Error
						? error.message
						: "Could not reload external source.",
			})
		}
	}
	const saveLocalCopy = (): void => {
		const document = getDocument()

		const url = URL.createObjectURL(
			new Blob([JSON.stringify(document, null, 2)], {
				type: "application/json",
			}),
		)
		const link = window.document.createElement("a")
		link.href = url
		link.download = `${document.title.replaceAll(/[^a-z0-9]+/gi, "-").replaceAll(/^-|-$/g, "") || "untitled"}-conflicted-copy.json`
		link.click()
		URL.revokeObjectURL(url)
	}
	const switchWorkspaceProject = (projectId: string): void => {
		const sourceSession = getSourceSession()
		const persistence = getPersistence()

		if (projectId === sourceSession?.projectId) return
		if (
			persistenceNeedsUnloadWarning(persistence) &&
			!window.confirm(
				"This design still has unsaved work. Switch designs and keep its recovery draft?",
			)
		)
			return
		props.onProjectChange?.(projectId)
	}

	// Resize handles of the active artboard while the Artboard tool is active.
	const renderArtboardHandles = (): Children => {
		const canvasActiveArtboard = getCanvasActiveArtboard()
		return (
			<>
				{getTool() !== "artboard" || canvasActiveArtboard === undefined
					? null
					: (
							[
								[canvasActiveArtboard.x, canvasActiveArtboard.y],
								[
									canvasActiveArtboard.x + canvasActiveArtboard.width,
									canvasActiveArtboard.y,
								],
								[
									canvasActiveArtboard.x,
									canvasActiveArtboard.y + canvasActiveArtboard.height,
								],
								[
									canvasActiveArtboard.x + canvasActiveArtboard.width,
									canvasActiveArtboard.y + canvasActiveArtboard.height,
								],
							] as const
						).map(([x, y], index) => (
							<Rect
								key={`artboard-handle:${index}`}
								name="design-artboard-handle"
								x={x - 4 / getWorldScale()}
								y={y - 4 / getWorldScale()}
								width={8 / getWorldScale()}
								height={8 / getWorldScale()}
								fill={getCanvasTheme().handleFill}
								stroke={getCanvasTheme().selection}
								strokeWidth={1 / getWorldScale()}
								listening={false}
							/>
						))}
			</>
		)
	}

	// The shape being drawn, or the Pen draft and its prospective segment.
	const renderGesturePreview = (): Children => {
		const gesturePreview = getGesturePreview()
		const previewSwatch = getPreviewSwatch()
		const penPreviewFill = getPenPreviewFill()
		const penPreviewStroke = getPenPreviewStroke()
		const authoredAppearance = getAuthoredAppearance()
		const penProspectiveSegment = getPenProspectiveSegment()
		const penPoints = getPenPoints()
		return (
			<>
				{gesturePreview?.kind !== "shape" ? null : (
					<VectorShapePreview
						preview={gesturePreview}
						inverseScale={1 / getWorldScale()}
						color={getCanvasTheme().selection}
						{...(previewSwatch === undefined
							? {}
							: { fill: swatchCss(previewSwatch) })}
					/>
				)}
				{gesturePreview?.kind === "pen" ? (
					<VectorPenPreview
						preview={gesturePreview}
						preceding={penPoints}
						inverseScale={1 / getWorldScale()}
						color={getPenPreviewLayerColor()}
						{...(penPreviewFill === undefined
							? {}
							: {
									fill: swatchCss(penPreviewFill),
									fillEnabled: true,
								})}
						{...(penPreviewStroke === undefined ||
						authoredAppearance.stroke === undefined
							? {}
							: {
									stroke: swatchCss(penPreviewStroke),
									strokeWidth: authoredAppearance.stroke.width,
									lineCap: authoredAppearance.stroke.cap,
									lineJoin: authoredAppearance.stroke.join,
									miterLimit: authoredAppearance.stroke.miterLimit,
									dash: [...authoredAppearance.stroke.dashArray],
									dashOffset: authoredAppearance.stroke.dashOffset,
								})}
						selectionStroke={getPenPreviewLayerColor()}
						selectionStrokeWidth={1 / getWorldScale()}
						handleFill={getCanvasTheme().handleFill}
					/>
				) : penPoints.length === 0 ? null : (
					<VectorPenPreview
						preview={{
							kind: "pen",
							point: penPoints.at(-1)!,
							mode:
								penPoints.at(-1)?.incoming === undefined &&
								penPoints.at(-1)?.outgoing === undefined
									? "hard"
									: "soft",
							handles: {
								...(penPoints.at(-1)?.incoming === undefined
									? {}
									: { incoming: penPoints.at(-1)!.incoming }),
								...(penPoints.at(-1)?.outgoing === undefined
									? {}
									: { outgoing: penPoints.at(-1)!.outgoing }),
							},
							distancePixels: 0,
							snaps: [],
						}}
						preceding={penPoints.slice(0, -1)}
						inverseScale={1 / getWorldScale()}
						color={getPenPreviewLayerColor()}
						{...(penPreviewFill === undefined
							? {}
							: {
									fill: swatchCss(penPreviewFill),
									fillEnabled: true,
								})}
						{...(penPreviewStroke === undefined ||
						authoredAppearance.stroke === undefined
							? {}
							: {
									stroke: swatchCss(penPreviewStroke),
									strokeWidth: authoredAppearance.stroke.width,
									lineCap: authoredAppearance.stroke.cap,
									lineJoin: authoredAppearance.stroke.join,
									miterLimit: authoredAppearance.stroke.miterLimit,
									dash: [...authoredAppearance.stroke.dashArray],
									dashOffset: authoredAppearance.stroke.dashOffset,
								})}
						selectionStroke={getPenPreviewLayerColor()}
						selectionStrokeWidth={1 / getWorldScale()}
						{...(penProspectiveSegment === null
							? {}
							: {
									hangingPoint: penProspectiveSegment.point,
									hangingConnected: penProspectiveSegment.closesDraft,
								})}
						handleFill={getCanvasTheme().handleFill}
					/>
				)}
			</>
		)
	}

	// The Select marquee.
	const renderMarquee = (): Children => {
		const gesturePreview = getGesturePreview()
		return (
			<>
				{gesturePreview?.kind === "select-marquee" ? (
					<VectorSelectionBounds
						bounds={gesturePreview.bounds}
						inverseScale={1 / getWorldScale()}
						color={getCanvasTheme().marquee}
						strokeWidth={1 / getWorldScale()}
						handles={[]}
					/>
				) : null}
			</>
		)
	}

	// The selection box, its transform or perspective handles, and the group label.
	const renderSelectionBounds = (): Children => {
		const selectionBounds = getSelectionBounds()
		const selectedGroup = getSelectedGroup()
		return (
			<>
				{selectionBounds === null ? null : (
					<>
						{getTool() === "perspective" &&
						getPerspectiveEligibility().eligible ? (
							<PerspectiveSelectionCage
								quad={
									getPerspectiveCage() ??
									getRetainedPerspectiveCage() ??
									perspectiveQuadFromBounds(selectionBounds)
								}
								inverseScale={1 / getWorldScale()}
								color={getAggregateSelectionColor()}
								onHandlePointerDown={startPerspective}
								onHandlePointerEnter={(handle) =>
									setTransformCursor(perspectiveHandleCursor(handle))
								}
								onHandlePointerLeave={() => {
									if (activeGesture?.kind !== "perspective")
										setTransformCursor(null)
								}}
							/>
						) : (
							<VectorSelectionBounds
								bounds={selectionBounds}
								inverseScale={1 / getWorldScale()}
								color={getAggregateSelectionColor()}
								strokeWidth={1 / getWorldScale()}
								fillOpacity={getSelectionVisualObjects().length > 1 ? 0 : 0.06}
								rotation={getTool() === "transform"}
								{...(getTool() === "transform"
									? {
											handles: DESIGN_TRANSFORM_HANDLES,
											onHandlePointerDown: startScale,
											onHandlePointerEnter: (handle: VectorTransformHandle) =>
												setTransformCursor(designTransformHandleCursor(handle)),
											onHandlePointerLeave: () => {
												if (activeGesture?.kind !== "transform")
													setTransformCursor(null)
											},
										}
									: { handles: [], listening: false })}
							/>
						)}
						{selectedGroup === null ? null : (
							<Text
								name="design-group-selection-label"
								x={selectionBounds.minX}
								y={selectionBounds.minY - 20 / getWorldScale()}
								text={`${selectedGroup.name} · ${selectedGroup.objectIds.length} objects`}
								fontSize={12 / getWorldScale()}
								fill={getAggregateSelectionColor()}
								listening={false}
							/>
						)}
					</>
				)}
			</>
		)
	}

	// The native text editor over the text object being edited.
	const renderTextEditingSurface = (): Children => {
		const editingTextObject = getEditingTextObject()
		const editingTextLayout = getEditingTextLayout()
		const editingTextRegisteredFamily = getEditingTextRegisteredFamily()
		const textSelectionRange = getTextSelectionRange()
		return (
			<>
				{editingTextObject === null ||
				editingTextLayout === null ||
				editingTextRegisteredFamily === null ? null : (
					<TextEditingSurface
						key={`${editingTextObject.id}:${editingTextObject.geometry.typography.font.id}:${String(editingTextObject.geometry.typography.font.revision ?? "unversioned")}:${editingTextRegisteredFamily}`}
						object={editingTextObject}
						layout={editingTextLayout}
						registeredFamily={editingTextRegisteredFamily}
						view={getCanvasView()}
						worldScale={getWorldScale()}
						onChange={setEditingText}
						onExit={finishTextEditing}
						onSelectionChange={setTextSelectionRange}
						{...(textSelectionRange === null
							? {}
							: { initialSelection: textSelectionRange })}
					/>
				)}
			</>
		)
	}

	// Progress and cancellation of the Pathfinder operation in flight.
	const renderPathfinderProgress = (): Children => {
		const activePathfinder = getActivePathfinder()
		return (
			<>
				{activePathfinder === null ? null : (
					<span
						data-pathfinder-progress
						data-phase={activePathfinder.progress?.phase ?? "preparing"}
					>
						<span>
							{activePathfinder.label}:{" "}
							{activePathfinder.cancellationRequested
								? "cancelling"
								: (activePathfinder.progress?.phase ?? "preparing")}
						</span>
						{activePathfinder.progress === null ? null : (
							<progress
								aria-label={`${activePathfinder.label} Pathfinder progress`}
								value={activePathfinder.progress.completedRegions}
								max={Math.max(1, activePathfinder.progress.totalRegions)}
							/>
						)}
						<button
							type="button"
							aria-label={`Cancel ${activePathfinder.label}`}
							disabled={activePathfinder.cancellationRequested}
							onClick={cancelPartitionPathfinder}
						>
							Cancel
						</button>
					</span>
				)}
			</>
		)
	}

	return (
		// The store boundary's child renders the public component root.
		// eslint-disable-next-line lasertag/render-tag-with-own-name
		<design-application
			className={css.class}
			ref={applicationElementRef}
			data-canvas-dimmer={getCanvasDimmer()}
			data-canvas-dimmer-source={getCanvasDimmerPreference().kind}
			style={styleString({
				"--design-canvas-surface": getDimmerTokens().surface,
				"--design-canvas-grid-line": getDimmerTokens().gridLine,
				"--design-canvas-ruler-surface": getDimmerTokens().rulerSurface,
				"--design-canvas-ruler-line": getDimmerTokens().rulerLine,
				"--design-canvas-ruler-ink": getDimmerTokens().rulerInk,
				"--design-canvas-hud-surface": getDimmerTokens().hudSurface,
				"--design-canvas-hud-line": getDimmerTokens().hudLine,
				"--design-canvas-hud-ink": getDimmerTokens().hudInk,
				"--design-canvas-artboard-label": getDimmerTokens().artboardLabel,
				"--design-canvas-guide": getDimmerTokens().guide,
				"--design-canvas-marquee": getDimmerTokens().marquee,
				"--design-canvas-selection": getDimmerTokens().selection,
				"--design-canvas-handle-fill": getDimmerTokens().handleFill,
			})}
		>
			<header>
				<brand-lockup>
					<svg viewBox="0 0 28 28" aria-hidden="true">
						<path d="M4 4h20v20H4z" />
						<circle cx="18" cy="10" r="5" />
					</svg>
					<project-identity>
						{(getSourceSession()?.workspaceProjects?.length ?? 0) < 2 ? (
							<strong
								title={getSourceSession()?.displayName ?? "Untitled design"}
							>
								{getSourceSession()?.displayName ?? "Untitled design"}
							</strong>
						) : (
							<label>
								<select
									aria-label="Active workspace design"
									value={getSourceSession()?.projectId}
									onChange={(event) => {
										const sourceSession = getSourceSession()

										const select = event.currentTarget
										const projectId = select.value
										// The session owns the selection until it changes.
										select.value = sourceSession?.projectId ?? ""
										switchWorkspaceProject(projectId)
									}}
								>
									{getSourceSession()?.workspaceProjects?.map((project) => (
										<option
											key={project.id}
											value={project.id}
											selected={project.id === getSourceSession()?.projectId}
										>
											{project.name}
										</option>
									))}
								</select>
							</label>
						)}
						<span>
							{getSourceSession()?.workspaceProjects?.length ?? 1} design
							{(getSourceSession()?.workspaceProjects?.length ?? 1) === 1
								? ""
								: "s"}{" "}
							· create-design
						</span>
					</project-identity>
				</brand-lockup>
				<command-center>
					<button
						ref={(node) => {
							commandCenter = node
						}}
						type="button"
						aria-label="Open Command Palette"
						aria-keyshortcuts="Meta+Shift+P Control+Shift+P"
						onClick={openCommandPalette}
					>
						<svg.MagnifyingGlassIcon aria-hidden="true" />
						<strong>Commands</strong>
						<kbd>{MOD_KEY_LABEL}+Shift+P</kbd>
					</button>
				</command-center>
				<header-actions>
					<dimmer-control>
						<label htmlFor="design-canvas-dimmer">Dimmer</label>
						<span aria-hidden="true">Dark</span>
						<input
							id="design-canvas-dimmer"
							type="range"
							min={0}
							max={255}
							step={1}
							value={getCanvasDimmer()}
							aria-valuetext={`${canvasDimmerPercent(getCanvasDimmer())}%, ${getDimmerTokens().surface}`}
							onInput={(event) =>
								setCanvasDimmerPreference({
									kind: "explicit",
									value: normalizeCanvasDimmer(
										event.currentTarget.valueAsNumber,
									),
								})
							}
						/>
						<span aria-hidden="true">Light</span>
						<output htmlFor="design-canvas-dimmer">
							{canvasDimmerPercent(getCanvasDimmer())}%
						</output>
					</dimmer-control>
				</header-actions>
			</header>

			<main>
				{getLinkedResolution().diagnostics.length === 0 ? null : (
					<link-diagnostics
						role="status"
						aria-label="Linked artboard diagnostics"
					>
						<strong>Linked artwork needs attention</strong>
						<ul>
							{getLinkedResolution().diagnostics.map((diagnostic) => (
								<li key={`${diagnostic.objectId}:${diagnostic.code}`}>
									{diagnostic.message}
								</li>
							))}
						</ul>
					</link-diagnostics>
				)}
				{getSourceSession() === undefined ||
				(getPersistence().status !== "recoverable-draft" &&
					getPersistence().status !== "conflicted" &&
					getPersistence().status !== "invalid-external-source") ? null : (
					<persistence-alert role="region" aria-label="Document recovery">
						<strong>{persistenceLabel(getPersistence())}</strong>
						{getPersistence().status !== "invalid-external-source" ? null : (
							<ul>
								{getPersistence().diagnostics.map((diagnostic) => (
									<li key={`${diagnostic.unitPath}:${diagnostic.path}`}>
										<code>
											{diagnostic.unitPath ?? "source"} {diagnostic.path}
										</code>
										: {diagnostic.message}
									</li>
								))}
							</ul>
						)}
						<alert-actions>
							{getPersistence().status !== "recoverable-draft" ? null : (
								<>
									<button type="button" onClick={recoverDraft}>
										Recover draft
									</button>
									<button type="button" onClick={discardDraft}>
										Discard draft
									</button>
								</>
							)}
							{getPersistence().status !== "conflicted" ? null : (
								<button
									type="button"
									onClick={() => updatePersistence({ type: "retry" })}
								>
									Retry save
								</button>
							)}
							{getPersistence().status === "recoverable-draft" ? null : (
								<>
									<button type="button" onClick={() => void reloadExternal()}>
										Reload external source
									</button>
									<button type="button" onClick={saveLocalCopy}>
										{getPersistence().status === "conflicted"
											? "Save conflicted copy"
											: "Save local copy"}
									</button>
								</>
							)}
						</alert-actions>
					</persistence-alert>
				)}
				<design-canvas>
					<artboard-wrap
						ref={(node) => {
							artboardWrap = node
						}}
						role="application"
						aria-label="Design artboard"
						aria-describedby="design-selection-status"
						aria-keyshortcuts="X Shift+X Meta+X Control+X Meta+] Control+] Meta+[ Control+[ Alt+Meta+] Alt+Control+] Alt+Meta+[ Alt+Control+["
						tabIndex={-1}
					>
						<span id="design-selection-status" data-screen-reader>
							{getTool() === "direct" ||
							(getTool() === "knife" && getDirectSelection().length > 0)
								? directSelectionDescription(getDirectSelection())
								: getSelectionDescription()}
						</span>
						<div.Stage
							width={getCanvasViewport().width}
							height={getCanvasViewport().height}
							style={styleString({
								cursor:
									getTransformCursor() ??
									canvasToolCursor(stageCursorTool(getTool()), {
										dragging: getPanning(),
									}),
							})}
							onPointerDown={pointerDown}
							onPointerMove={pointerMove}
							onPointerUp={pointerUp}
							onPointerLeave={pointerLeave}
							onPointerCancel={pointerCancel}
							onLostPointerCapture={pointerCancel}
							onDblClick={handleStageDoubleClick}
							onDblTap={handleStageDoubleTap}
							onWheel={(event: KonvaEventObject<WheelEvent>) => {
								const viewOptions = getViewOptions()

								event.evt.preventDefault()
								const pointer =
									event.target.getStage()?.getPointerPosition() ?? null
								if (pointer === null) return
								setCanvasView((current) =>
									reduceCanvasWheel(current, event.evt, pointer, viewOptions),
								)
							}}
						>
							<Layer>
								<Group
									x={getCanvasView().x}
									y={getCanvasView().y}
									scaleX={getWorldScale()}
									scaleY={getWorldScale()}
								>
									{getCanvasDocument().artboards.map((artboard) => {
										const canvasTheme = getCanvasTheme()
										const worldScale = getWorldScale()
										const canvasActiveArtboardId = getCanvasActiveArtboardId()

										const chrome = designArtboardCanvasChrome(
											artboard,
											worldScale,
											artboard.id === canvasActiveArtboardId,
										)
										return (
											<Group key={artboard.id}>
												<Rect
													name={`design-paper ${artboard.id}`}
													x={artboard.x}
													y={artboard.y}
													width={artboard.width}
													height={artboard.height}
													{...(chrome.background === undefined
														? {}
														: { fill: chrome.background })}
												/>
												<Rect
													{...chrome.border}
													name="design-artboard-border"
													listening={false}
												/>
												{chrome.selection === undefined ? null : (
													<Rect
														{...chrome.selection}
														stroke={canvasTheme.selection}
														listening={false}
													/>
												)}
												<Text
													{...chrome.label}
													fill={
														artboard.id === canvasActiveArtboardId
															? canvasTheme.selection
															: canvasTheme.artboardLabel
													}
													fontStyle={
														artboard.id === canvasActiveArtboardId
															? "bold"
															: "normal"
													}
													ellipsis
													wrap="none"
													listening={false}
												/>
											</Group>
										)
									})}
									{renderArtboardHandles()}
									{getCanvasObjectIds().map((id) => (
										<DesignCanvasObject
											key={id}
											editorState={editorState}
											textService={textService}
											onObjectPointerDown={startObjectGesture}
											onObjectDoubleClick={enterObjectGroup}
											onBlendPointerDown={selectBlendFromCanvas}
											onFillPointerDown={selectObjectNodesFromFill}
										/>
									))}
									{getCanvasCurvatureComb().length === 0 ? null : (
										<Group
											name="design-curvature-comb"
											opacity={getCurvatureCombIntensity()}
											listening={false}
										>
											{getCanvasCurvatureComb().map((cell, index) => (
												<Path
													key={`design-curvature-comb:${index}`}
													name="design-curvature-comb-cell"
													data={cell.path}
													fill={cell.color}
													strokeEnabled={false}
													listening={false}
												/>
											))}
										</Group>
									)}
									{getCanvasAuthoredObjects().flatMap((object) => {
										const selection = getObjectSelection()
										const currentGroupScope = getCurrentGroupScope()
										const effectiveHierarchy = getEffectiveHierarchy()
										const worldScale = getWorldScale()
										const canvasDocument = getCanvasDocument()
										const layerUiColorForObject = getLayerUiColorForObject()
										const selectionStrokeWidthForObject =
											getSelectionStrokeWidthForObject()

										const entry = effectiveHierarchy.byObjectId.get(object.id)
										const selected = selection.includes(object.id)
										const editingClippingGroup =
											entry?.clippingForGroupId === currentGroupScope
										if (
											entry?.clippingForGroupId === null ||
											entry?.clippingForGroupId === undefined ||
											!entry.visible ||
											(!selected && !editingClippingGroup) ||
											object.geometry.kind === "image" ||
											object.geometry.kind === "text"
										)
											return []
										return [
											<VectorContourPath
												key={`clipping-selection:${object.id}`}
												name={`${selected ? "design-clipping-selection" : "design-clipping-hit"} ${object.id}`}
												object={projectDesignVectorRenderObject(
													canvasDocument,
													object,
												)}
												fillEnabled={false}
												fillRule={designObjectFillRule(object)}
												{...(selected ? {} : { stroke: "rgb(0 0 0 / 0.001)" })}
												strokeWidth={1 / worldScale}
												hitStrokeWidth={12 / worldScale}
												selected={selected}
												selectionStroke={layerUiColorForObject(object.id)}
												selectionStrokeWidth={selectionStrokeWidthForObject(
													object.id,
												)}
												listening={!entry.locked}
												onPointerDown={(event) =>
													startObjectGesture(event, object)
												}
												onDoubleClick={(event) =>
													enterObjectGroup(event, object)
												}
											/>,
										]
									})}
									{(getGuidesVisible() ? getDocument().guides : []).flatMap(
										(guide) => {
											const canvasTheme = getCanvasTheme()
											const document = getDocument()
											const selectedGuideId = getSelectedGuideId()
											const guidePreview = getGuidePreview()
											const worldScale = getWorldScale()
											const visibleDocumentBounds = getVisibleDocumentBounds()

											const displayed =
												guidePreview?.id === guide.id ? guidePreview : guide
											const points = clipDesignGuideToBounds(
												displayed,
												visibleDocumentBounds,
											)
											return points === null
												? []
												: [
														<Line
															key={guide.id}
															name={`design-guide ${guide.id}`}
															points={[...points]}
															stroke={
																selectedGuideId === guide.id
																	? canvasTheme.selection
																	: canvasTheme.guide
															}
															strokeWidth={1 / worldScale}
															{...(guide.locked
																? { dash: [4 / worldScale, 3 / worldScale] }
																: {})}
															hitStrokeWidth={12 / worldScale}
															onPointerDown={(event) =>
																startGuideGesture(event, guide)
															}
															onDblClick={(event) => {
																event.cancelBubble = true
																commit(
																	updateDesignGuide(document, guide.id, {
																		locked: !guide.locked,
																	}),
																)
																setStatus(
																	guide.locked
																		? "Guide unlocked."
																		: "Guide locked.",
																)
															}}
														/>,
													]
										},
									)}
									{(() => {
										const canvasTheme = getCanvasTheme()
										const guidePlot = getGuidePlot()
										const worldScale = getWorldScale()
										const visibleDocumentBounds = getVisibleDocumentBounds()
										if (
											guidePlot === null ||
											Math.hypot(
												guidePlot.b.x - guidePlot.a.x,
												guidePlot.b.y - guidePlot.a.y,
											) <= 1e-7
										)
											return null

										const points = clipDesignGuideToBounds(
											guidePlot,
											visibleDocumentBounds,
										)
										return points === null ? null : (
											<Line
												name="design-guide-preview"
												points={[...points]}
												stroke={canvasTheme.selection}
												strokeWidth={1 / worldScale}
												dash={[6 / worldScale, 4 / worldScale]}
												listening={false}
											/>
										)
									})()}
									{getTool() !== "select" &&
									getTool() !== "transform" &&
									getTool() !== "knife"
										? null
										: getSelectedObjects().flatMap((selected) => {
												const document = getDocument()
												const worldScale = getWorldScale()
												const layerUiColorForObject = getLayerUiColorForObject()
												const previewById = getPreviewById()

												const object = previewById.get(selected.id) ?? selected
												if (
													object.hidden ||
													object.locked ||
													object.geometry.kind !== "path"
												)
													return []
												const color = layerUiColorForObject(object.id)
												return projectDesignVectorObject(
													document,
													object,
												).contours.flatMap((contour) =>
													contour.nodes.map((node) => (
														<Rect
															key={`selected-node:${object.id}:${contour.id}:${node.id}`}
															name="design-contour-node design-contour-node-selected"
															x={node.x - 1.5 / worldScale}
															y={node.y - 1.5 / worldScale}
															width={3 / worldScale}
															height={3 / worldScale}
															fill={color}
															stroke={color}
															strokeWidth={1 / worldScale}
															listening={false}
														/>
													)),
												)
											})}
									{getTool() !== "direct" && getTool() !== "select"
										? null
										: getSelectedObjects().flatMap((selected) => {
												const canvasTheme = getCanvasTheme()
												const document = getDocument()
												const tool = getTool()
												const directSelection = getDirectSelection()
												const worldScale = getWorldScale()
												const layerUiColorForObject = getLayerUiColorForObject()
												const previewById = getPreviewById()

												const object = previewById.get(selected.id) ?? selected
												if (
													object.hidden ||
													object.locked ||
													object.geometry.kind !== "path"
												)
													return []
												return projectDesignVectorObject(
													document,
													object,
												).contours.flatMap((contour) =>
													contour.nodes.map((node, nodeIndex) => {
														const nodeTarget = {
															kind: "node" as const,
															objectId: object.id,
															contourId: contour.id,
															pointId: node.id,
														}
														const selectedHandles = (
															["incoming", "outgoing"] as const
														).filter((handle) =>
															directSelection.some(
																(target) =>
																	target.kind === "handle" &&
																	target.objectId === object.id &&
																	target.contourId === contour.id &&
																	target.pointId === node.id &&
																	target.handle === handle,
															),
														)
														const nodeSelected = directSelection.some(
															(target) =>
																target.objectId === object.id &&
																target.contourId === contour.id &&
																target.kind === "node" &&
																target.pointId === node.id,
														)
														return (
															<Group key={`${object.id}:${node.id}`}>
																{tool !== "direct" ? null : (
																	<VectorControlHandles
																		node={node}
																		inverseScale={1 / worldScale}
																		color={layerUiColorForObject(object.id)}
																		fill={canvasTheme.handleFill}
																		listening
																		nodeShape={
																			node.mode === "soft" ? "circle" : "square"
																		}
																		nodeSize={5}
																		nodeStrokeWidth={1}
																		selectedFill={layerUiColorForObject(
																			object.id,
																		)}
																		showSelectedNodeHalo={false}
																		nodeHitRadius={9 / worldScale}
																		handleHitRadius={{
																			incoming: 9 / worldScale,
																			outgoing: 9 / worldScale,
																		}}
																		selected={isDirectSelectionNodeSelected(
																			directSelection,
																			object.id,
																			contour.id,
																			node.id,
																			nodeIndex,
																			contour.nodes.length,
																		)}
																		selectedHandles={selectedHandles}
																		onNodePointerDown={(event) =>
																			startDirectGesture(event, nodeTarget)
																		}
																		onHandlePointerDown={(handle, event) =>
																			startDirectGesture(event, {
																				kind: "handle",
																				objectId: object.id,
																				contourId: contour.id,
																				pointId: node.id,
																				handle,
																			})
																		}
																	/>
																)}
																{(tool === "direct" && !nodeSelected) ||
																!contour.closed ||
																node.mode !== "hard"
																	? null
																	: (() => {
																			const previous =
																				contour.nodes[
																					(nodeIndex -
																						1 +
																						contour.nodes.length) %
																						contour.nodes.length
																				]
																			const next =
																				contour.nodes[
																					(nodeIndex + 1) % contour.nodes.length
																				]
																			return previous === undefined ||
																				next === undefined ? null : (
																				<VectorCornerHandle
																					node={node}
																					previous={previous}
																					next={next}
																					inverseScale={1 / worldScale}
																					color={layerUiColorForObject(
																						object.id,
																					)}
																					listening
																					onPointerDown={(event) =>
																						startCornerGesture(
																							event,
																							object.id,
																							nodeTarget,
																							node,
																						)
																					}
																				/>
																			)
																		})()}
															</Group>
														)
													}),
												)
											})}
									{renderGesturePreview()}
									<VectorSnapGuides
										guides={getActiveSnapGuides()}
										inverseScale={1 / getWorldScale()}
										color={getCanvasTheme().guide}
									/>
									{renderMarquee()}
									{getSelectionVisualObjects().length <= 1
										? null
										: getSelectionVisualObjects().map((object, index) => {
												const interactionBoundsForObject =
													getInteractionBoundsForObject()
												const worldScale = getWorldScale()
												const selectionLayerColors = getSelectionLayerColors()

												const bounds = interactionBoundsForObject(object)
												return bounds === null ? null : (
													<VectorSelectionBounds
														key={`layer-selection:${object.id}`}
														bounds={bounds}
														inverseScale={1 / worldScale}
														color={selectionLayerColors[index]!}
														strokeWidth={1 / worldScale}
														handles={[]}
														listening={false}
													/>
												)
											})}
									{(() => {
										const keyObjectId = getKeyObjectId()
										if (keyObjectId === null) return null
										const interactionBoundsForObject =
											getInteractionBoundsForObject()
										const worldScale = getWorldScale()
										const layerUiColorForObject = getLayerUiColorForObject()
										const selectionVisualObjects = getSelectionVisualObjects()

										const keyObject = selectionVisualObjects.find(
											({ id }) => id === keyObjectId,
										)
										const bounds =
											keyObject === undefined
												? null
												: interactionBoundsForObject(keyObject)
										return bounds === null ? null : (
											<VectorSelectionBounds
												bounds={bounds}
												inverseScale={1 / worldScale}
												color={layerUiColorForObject(keyObjectId)}
												strokeWidth={3 / worldScale}
												handles={[]}
												listening={false}
											/>
										)
									})()}
									{renderSelectionBounds()}
								</Group>
							</Layer>
						</div.Stage>
						{renderTextEditingSurface()}
					</artboard-wrap>
					{getTool() !== "perspective" ||
					getSelectionBounds() === null ||
					!getPerspectiveEligibility().eligible ? null : (
						<perspective-keyboard-controls
							data-screen-reader
							role="group"
							aria-label="Perspective Transform cage controls"
						>
							<p>
								Use arrow keys on a corner to distort it, or horizontal/vertical
								arrows on the corresponding edge to skew. Shift constrains. On a
								corner, Alt or Option resizes the acquired whole side about its
								midpoint: horizontal motion chooses the top or bottom side, and
								vertical motion chooses the left or right side. Shift constrains
								and latches that side until released; on an edge Alt or Option
								mirrors the skew.
							</p>
							{DESIGN_PERSPECTIVE_HANDLES.map((handle) => (
								<button
									key={handle}
									type="button"
									aria-label={`Adjust ${PERSPECTIVE_HANDLE_LABELS[handle]}`}
									disabled={!getPerspectiveEligibility().eligible}
									onKeyDown={(event) => keyboardPerspective(handle, event)}
								>
									{PERSPECTIVE_HANDLE_LABELS[handle]}
								</button>
							))}
						</perspective-keyboard-controls>
					)}
					<canvas-help-controls>
						<button
							ref={(node) => {
								helpButton = node
							}}
							type="button"
							aria-controls="design-contextual-help"
							aria-expanded={getHelpOpen()}
							aria-label={`Help for the ${DESIGN_TOOLS[getTool()].label} tool`}
							onClick={() => setHelpOpen((open) => !open)}
						>
							<svg.QuestionMarkCircledIcon aria-hidden="true" />
							<span>{DESIGN_TOOLS[getTool()].label} help</span>
						</button>
						{getHelpOpen() ? (
							<canvas-help
								id="design-contextual-help"
								role="dialog"
								aria-label="Canvas help"
							>
								<canvas-help-heading>
									<strong>{DESIGN_TOOLS[getTool()].label} tool</strong>
									<button
										type="button"
										aria-label="Close Help"
										onClick={closeHelp}
									>
										<svg.Cross2Icon aria-hidden="true" />
									</button>
								</canvas-help-heading>
								<p>
									{contextualHelp(getTool(), getCurrentGroupScope() !== null)}
								</p>
							</canvas-help>
						) : null}
					</canvas-help-controls>
				</design-canvas>
				<canvas-rulers>
					<ruler-corner aria-hidden="true" />
					<ruler-horizontal
						role="button"
						tabIndex={0}
						aria-label="Horizontal ruler; click to create a vertical guide"
						onPointerDown={(event) => createGuideFromRuler("x", event)}
					>
						{getHorizontalRulerTicks().map((tick) => (
							<i
								key={tick.value}
								data-major={tick.major || undefined}
								style={styleString({
									left: getCanvasView().x + tick.value * getWorldScale() - 20,
								})}
							>
								{tick.major ? Number(tick.value.toFixed(2)) : ""}
							</i>
						))}
					</ruler-horizontal>
					<ruler-vertical
						role="button"
						tabIndex={0}
						aria-label="Vertical ruler; click to create a horizontal guide"
						onPointerDown={(event) => createGuideFromRuler("y", event)}
					>
						{getVerticalRulerTicks().map((tick) => (
							<i
								key={tick.value}
								data-major={tick.major || undefined}
								style={styleString({
									top: getCanvasView().y + tick.value * getWorldScale() - 20,
								})}
							>
								{tick.major ? Number(tick.value.toFixed(2)) : ""}
							</i>
						))}
					</ruler-vertical>
				</canvas-rulers>
				<TilingWorkspace
					context={designTileContext}
					registry={DESIGN_TILE_REGISTRY}
					defaultLayout={DEFAULT_DESIGN_TILING_LAYOUT}
					storageKey={DESIGN_TILING_STORAGE_KEY}
					commandRequest={getTileCommandRequest()}
					enabled={!getPaletteOpen()}
					onStatusChange={updateTilingStatus}
					layout={getTilingLayout()}
					onLayoutChange={setTilingLayout}
					layoutManagement={
						<UiLayoutControl
							handleRef={(handle) => {
								uiLayoutControl = handle
							}}
							product="create-design"
							current={getUiLayout()}
							onApply={applyUiLayout}
						/>
					}
					onSaveLayout={() => void uiLayoutControl?.save()}
				/>
				<ActionHotbar
					alternateSlots={getAlternateHotbarSlots()}
					commands={getCommands()}
					enabled={!getPaletteOpen() && !getTilingStatus().management}
					paletteOpen={getPaletteOpen()}
					slots={getHotbarSlots()}
					onAssignCommand={(commandId, slotIndex) => {
						setHotbarSlots(
							(current) =>
								assignPaletteCommandToHotbar(
									current,
									slotIndex,
									commandId,
									"drag",
								).slots,
						)
					}}
					onAlternateAssignCommand={(commandId, slotIndex) => {
						setAlternateHotbarSlots(
							(current) =>
								assignPaletteCommandToHotbar(
									current,
									slotIndex,
									commandId,
									"drag",
								).slots,
						)
					}}
					onAlternateSlotsChange={setAlternateHotbarSlots}
					onOpenCommands={openCommandPalette}
					onSlotsChange={setHotbarSlots}
				/>
			</main>

			<footer
				data-pathfinder-active={
					getActivePathfinder() === null ? undefined : true
				}
			>
				<span
					data-screen-reader
					role="status"
					aria-live="polite"
					aria-atomic="true"
				>
					{getAnnouncement()}
				</span>
				<span data-footer-status title={getStatus()}>
					{getStatus()}
				</span>
				{renderPathfinderProgress()}
				<span
					data-footer-persistence
					title={persistenceLabel(getPersistence())}
				>
					{persistenceLabel(getPersistence())}
				</span>
				<span data-footer-canvas>
					{getActiveArtboard().width} × {getActiveArtboard().height} pt ·{" "}
					{Math.round(getCanvasView().zoom * 100)}%
				</span>
				<span data-footer-counts>
					{getDocument().objects.length} objects ·{" "}
					{getDocument().swatches.length} swatches
				</span>
			</footer>

			{getPaletteOpen() ? (
				<CommandPalette
					commands={getCommands()}
					onCancel={closeCommandPalette}
					onExecute={(command) => {
						command.do()
						closeCommandPalette()
					}}
					onAssign={(command, slotIndex) => {
						const hotbarSlots = getHotbarSlots()

						const assignment = assignPaletteCommandToHotbar(
							hotbarSlots,
							slotIndex,
							command.id,
							"keyboard",
						)
						setHotbarSlots(assignment.slots)
						if (assignment.closePalette) closeCommandPalette()
					}}
				/>
			) : null}
		</design-application>
	)
}
