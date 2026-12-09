import type { UiStateTokens, VectorGesturePreview } from "@create-art/editor"
import type { ContourId, PointId } from "@create-font/states"
import { atomFamily } from "atom.io"

import type { ActiveSnap } from "./canvas-snapping.ts"
import type { PenEndpointSide, PenPoint } from "./pen-gesture.ts"
import type { TangentSlideConstraint } from "./select-editing.ts"
import type { OpenEndpointTarget } from "./topology-tools.ts"

/** A pen placement between pointer down and pointer up. */
export interface PenPlacementGesture {
	readonly pointerId: number
	readonly point: PenPoint
	readonly snaps: readonly ActiveSnap[]
	readonly downScreen: PenPoint
	readonly closingPointId: PointId | null
	readonly endpoint: PenEndpointTarget | null
	readonly captureTarget: HTMLCanvasElement | null
	readonly captureCancelListener: ((event: PointerEvent) => void) | null
	currentScreen: PenPoint
	shiftKey: boolean
	altKey: boolean
}

/** The loose endpoint a pen gesture resumes. */
export interface PenEndpointTarget {
	readonly contourId: ContourId
	readonly pointId: PointId
	readonly x: number
	readonly y: number
	readonly side: PenEndpointSide
	readonly mode: "soft" | "hard"
	readonly incoming?: PenPoint
	readonly outgoing?: PenPoint
}

type CanvasPoint = Readonly<{ x: number; y: number }>

const NO_SNAPS: readonly ActiveSnap[] = Object.freeze([])

/*
 * Interaction state of one glyph canvas, keyed by the canvas instance ID and
 * disposed when that canvas is removed. Gesture previews that move the
 * outline live in the workspace's canvas scene instead.
 */
export const glyphCanvasActiveSnapsAtoms = atomFamily<
	readonly ActiveSnap[],
	string
>({ key: "glyphCanvasActiveSnaps", default: NO_SNAPS })
export const glyphCanvasJoinTargetAtoms = atomFamily<
	OpenEndpointTarget | null,
	string
>({ key: "glyphCanvasJoinTarget", default: null })
export const glyphCanvasShiftHeldAtoms = atomFamily<boolean, string>({
	key: "glyphCanvasShiftHeld",
	default: false,
})
export const glyphCanvasTextareaFocusedAtoms = atomFamily<boolean, string>({
	key: "glyphCanvasTextareaFocused",
	default: false,
})
export const glyphCanvasHandleConstraintGuideAtoms = atomFamily<
	Readonly<{ x: number; y: number; vector: CanvasPoint }> | null,
	string
>({ key: "glyphCanvasHandleConstraintGuide", default: null })
export const glyphCanvasTangentGuideAtoms = atomFamily<
	TangentSlideConstraint | null,
	string
>({ key: "glyphCanvasTangentGuide", default: null })
export const glyphCanvasPenPointerAtoms = atomFamily<
	CanvasPoint | null,
	string
>({ key: "glyphCanvasPenPointer", default: null })
export const glyphCanvasPenGestureAtoms = atomFamily<
	PenPlacementGesture | null,
	string
>({ key: "glyphCanvasPenGesture", default: null })
/** The contour the pen extends while it stays open. */
export const glyphCanvasPenContourAtoms = atomFamily<ContourId | null, string>({
	key: "glyphCanvasPenContour",
	default: null,
})
export const glyphCanvasPenDirectionAtoms = atomFamily<
	"append" | "prepend",
	string
>({ key: "glyphCanvasPenDirection", default: "append" })
/** Snap guides of the shape being dragged; null while no shape is dragged. */
export const glyphCanvasShapeGestureSnapsAtoms = atomFamily<
	readonly ActiveSnap[] | null,
	string
>({ key: "glyphCanvasShapeGestureSnaps", default: null })
export const glyphCanvasShapeHoverSnapsAtoms = atomFamily<
	readonly ActiveSnap[],
	string
>({ key: "glyphCanvasShapeHoverSnaps", default: NO_SNAPS })
export const glyphCanvasTransformCursorAtoms = atomFamily<
	string | null,
	string
>({ key: "glyphCanvasTransformCursor", default: null })
export const glyphCanvasMomentaryPreviewAtoms = atomFamily<boolean, string>({
	key: "glyphCanvasMomentaryPreview",
	default: false,
})
export const glyphCanvasGesturePreviewAtoms = atomFamily<
	VectorGesturePreview | null,
	string
>({ key: "glyphCanvasGesturePreview", default: null })
export const glyphCanvasStatusAtoms = atomFamily<string | null, string>({
	key: "glyphCanvasStatus",
	default: null,
})
export const glyphCanvasPendingRulePointAtoms = atomFamily<
	CanvasPoint | null,
	string
>({ key: "glyphCanvasPendingRulePoint", default: null })
export const glyphCanvasRuleHoverPointAtoms = atomFamily<
	CanvasPoint | null,
	string
>({ key: "glyphCanvasRuleHoverPoint", default: null })

/** Module-scope component state defined for the glyph canvas. */
export const glyphCanvasStates: UiStateTokens = [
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
]
