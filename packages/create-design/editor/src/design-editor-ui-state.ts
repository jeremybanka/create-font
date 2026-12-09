import {
	canvasScale,
	screenToDocument,
	type CanvasCursor,
	type CanvasPoint,
	type CurvatureSide,
	type HotbarSlots,
	type TileCommandRequest,
	type TilingLayout,
	type TilingWorkspaceStatus,
	type UiLayoutRecordV1,
	type VectorGesturePreview,
	type VectorSnapGuide,
} from "@create-art/editor"
import {
	activeDesignArtboard,
	canvasToDocumentPoint,
	designBlendBounds,
	objectBounds,
	projectDesignEffectiveHierarchy,
	projectDesignObjectCornerResolutions,
	projectDesignOutput,
	resolveDesignArtboardLinks,
	resolveDesignBlend,
	type Bounds,
	type DesignEffectiveHierarchyEntry,
} from "@create-design/model"
import type { CurvatureCombCell } from "@create-art/vector-geometry"
import type { DesignTextLayout, DesignTextService } from "@create-design/text"
import type { ReadonlyPureSelectorToken, RegularAtomToken, Silo } from "atom.io"

import {
	defaultDesignAppearance,
	summarizeDesignAppearance,
	validDesignAppearance,
	type AppearancePaintTarget,
	type DesignAppearanceSummary,
} from "./appearance.ts"
import {
	designBlendEligibility,
	type DesignBlendEligibility,
} from "./blend-operations.ts"
import {
	canvasDimmerTokens,
	resolveCanvasDimmer,
	type CanvasDimmerPreference,
	type DesignCanvasDimmerTokens,
} from "./canvas-dimmer.ts"
import {
	DEFAULT_DESIGN_ALTERNATE_HOTBAR_SLOTS,
	DEFAULT_DESIGN_HOTBAR_SLOTS,
} from "./design-action-hotbar.ts"
import type { DesignAlignmentTarget } from "./design-arrangement.ts"
import {
	DEFAULT_DESIGN_SNAP_SETTINGS,
	DESIGN_MAX_ZOOM,
	DESIGN_MIN_ZOOM,
	designBaseScale,
	type DesignSnapSettings,
} from "./design-canvas.ts"
import { createDesignCurvatureComb } from "./design-curvature-comb.ts"
import { designRulerTicks, type DesignRulerTick } from "./design-guides.ts"
import {
	defaultDesignHierarchyScope,
	designHierarchySelectionBounds,
	designLayerIdForObject,
	designSelectionUnitForIds,
	designSelectionUnits,
	type DesignHierarchyScope,
	type DesignSelectionUnit,
} from "./design-hierarchy.ts"
import { designLayerUiColorCss } from "./design-layer-ui-color.ts"
import type {
	DesignPenPoint,
	DesignPenProspectiveSegment,
} from "./design-pen.ts"
import {
	directSelectionDescription,
	type DesignDirectSelectionTarget,
} from "./design-selection.ts"
import {
	designObjectInteractionBounds,
	estimateDesignTextLayout,
} from "./design-text.ts"
import type { DesignTileKind } from "./design-tile-registry.ts"
import type { DesignPathCommandContext } from "./path-commands.ts"
import type {
	DesignPartitionPathfinderCommand,
	PathfinderWorkerProgress,
} from "./pathfinder-worker-protocol.ts"
import { createPdfDownloadManager } from "./pdf-download.ts"
import type { DesignPersistenceState } from "./persistence.ts"
import {
	perspectiveTransformEligibility,
	type PerspectiveEligibility,
	type PerspectiveQuad,
} from "./perspective-transform.ts"
import {
	shapeExpansionEligibility,
	type ShapeExpansionEligibility,
} from "./shape-expansion.ts"
import type { DesignSourceFontResource } from "./source-session.ts"
import {
	strokeExpansionEligibility,
	type StrokeExpansionEligibility,
} from "./stroke-expansion.ts"
import { createSvgDownloadManager } from "./svg-download.ts"
import type {
	DesignAppearance,
	DesignArtboard,
	DesignBlend,
	DesignContour,
	DesignDocument,
	DesignFontReference,
	DesignGuide,
	DesignImageResource,
	DesignLayer,
	DesignLinkedArtboardResource,
	DesignObject,
	DesignPoint,
	DesignSwatch,
	DesignTextGeometry,
	DesignTool,
} from "./types.ts"

/** The duplicate a Select drag will leave behind while Alt is held. */
export interface DesignMoveCopyPlan {
	readonly document: DesignDocument
	readonly selection: readonly string[]
	readonly originals: readonly DesignObject[]
}

type ActivePathfinderOperation = Readonly<{
	cancellationRequested: boolean
	command: DesignPartitionPathfinderCommand
	label: string
	progress: PathfinderWorkerProgress | null
}>

type DesignGuidePlot = Readonly<{
	a: CanvasPoint
	b: CanvasPoint
	rawB: CanvasPoint
	constrained: boolean
}>

/** One displayed canvas object and what the scene needs to paint and hit it. */
type DesignCanvasObjectModel = Readonly<{
	object: DesignObject
	/** Produced by a live blend or a linked artboard rather than authored here. */
	derived: boolean
	linked: boolean
	/** The authored object a pointer gesture on this one acts on. */
	interactionObject: DesignObject
	layerUiColor: string
	masks: readonly DesignObject[]
	derivedBlendId: string | undefined
	fill: DesignSwatch | undefined
	stroke: DesignSwatch | undefined
}>

/** A hard corner of a closed contour that can carry a corner profile. */
type DesignCornerControl = Readonly<{
	object: DesignObject
	contour: DesignContour
	point: DesignPoint
}>

type DesignCornerResolution = ReturnType<
	typeof projectDesignObjectCornerResolutions
>[number]

type DesignCornerProfileControls = Readonly<{
	count: number
	profile: "circular" | "sharp" | "squircle"
	amount: number
	amountWarning: string | null
}>

/** Every state value the command palette entries are built from. */
type DesignPaletteCommandInputs = Readonly<{
	document: DesignDocument
	tool: DesignTool
	selection: readonly string[]
	linkedArtboards: readonly DesignLinkedArtboardResource[]
	directSelection: readonly DesignDirectSelectionTarget[]
	appearanceTarget: AppearancePaintTarget
	curvatureCombEnabled: boolean
	activePathfinder: ActivePathfinderOperation | null
	penPoints: readonly DesignPenPoint[]
	activeArtboard: DesignArtboard
	currentGroupScope: string | null
	activeLayerId: string
	effectivePolicyDocument: DesignDocument
	effectiveEditableObjectIds: ReadonlySet<string>
	activeLayer: DesignLayer
	curvatureCombDisabledReason: string | null
	selectedBlend: DesignBlend | null
	selectedGroup: DesignSelectionUnit | null
	appearanceDisabledReason: string | null
	expansionEligibility: ShapeExpansionEligibility
	strokeEligibility: StrokeExpansionEligibility
	blendEligibility: DesignBlendEligibility
	textToolsDisabledReason: string | null
	textExpansionDisabledReason: string | null
	pathCommandPolicyContext: DesignPathCommandContext
	activeArtboardIndex: number
	activeLayerIndex: number
	selectedGuide: DesignGuide | undefined
}>

/** Why an entry cannot be edited, phrased as the step that makes it editable. */
export function effectiveStateReason(
	entry: DesignEffectiveHierarchyEntry,
	action: string,
): string | null {
	const blocker = entry.hiddenBy ?? entry.lockedBy
	if (blocker === null) return null
	const subject =
		blocker.kind === "layer" ? `${blocker.name} layer` : blocker.name
	return `${entry.hiddenBy === blocker ? "Show" : "Unlock"} ${subject} before ${action}.`
}

/** Starting values the application shell reads from its host and storage. */
export type DesignEditorUiInitial = Readonly<{
	activeTextFontId?: string | null
	alternateHotbarSlots?: HotbarSlots
	announcement?: string
	availableTextFonts?: readonly DesignFontReference[]
	canvasDimmerPreference?: CanvasDimmerPreference
	guidesVisible?: boolean
	hotbarSlots?: HotbarSlots
	imageResources?: readonly DesignImageResource[]
	linkedArtboards?: readonly DesignLinkedArtboardResource[]
	moveArtworkWithArtboard?: boolean
	prefersLightColorScheme?: boolean
	sourceProjectId?: string
	status?: string
	textFontResources?: readonly DesignSourceFontResource[]
	tilingLayout?: TilingLayout<DesignTileKind>
}>

type DesignEditorUiSource = Readonly<{
	document: DesignDocument
	documentSelector: ReadonlyPureSelectorToken<DesignDocument>
	persistenceAtom: RegularAtomToken<DesignPersistenceState>
	textService: DesignTextService
	initial: DesignEditorUiInitial
}>

/**
 * Application state of one design editor: the tool, selection, panels,
 * viewport, and previews its components share, and everything derived from
 * them and the document. Gesture bookkeeping stays in the canvas component.
 */
export function createDesignEditorUiState(
	silo: Silo,
	source: DesignEditorUiSource,
) {
	const { documentSelector, initial, persistenceAtom, textService } = source
	const initialAppearance = defaultDesignAppearance(source.document.swatches)

	const canvasDimmerPreferenceAtom = silo.atom<CanvasDimmerPreference>({
		key: "canvasDimmerPreference",
		default: initial.canvasDimmerPreference ?? { kind: "system" },
	})
	const prefersLightColorSchemeAtom = silo.atom<boolean>({
		key: "prefersLightColorScheme",
		default: initial.prefersLightColorScheme ?? false,
	})
	const applicationElementAtom = silo.atom<HTMLElement | null>({
		key: "applicationElement",
		default: null,
	})
	const canvasImagesAtom = silo.atom<ReadonlyMap<string, HTMLImageElement>>({
		key: "canvasImages",
		default: new Map(),
	})
	const toolAtom = silo.atom<DesignTool>({ key: "tool", default: "select" })
	const objectSelectionAtom = silo.atom<readonly string[]>({
		key: "objectSelection",
		default: [],
	})
	const keyObjectIdAtom = silo.atom<string | null>({
		key: "keyObjectId",
		default: null,
	})
	const alignmentTargetAtom = silo.atom<DesignAlignmentTarget>({
		key: "alignmentTarget",
		default: "selection",
	})
	const imageResourcesAtom = silo.atom<readonly DesignImageResource[]>({
		key: "imageResources",
		default: initial.imageResources ?? [],
	})
	const linkedArtboardsAtom = silo.atom<
		readonly DesignLinkedArtboardResource[]
	>({
		key: "linkedArtboards",
		default: initial.linkedArtboards ?? [],
	})
	const selectedBlendIdAtom = silo.atom<string | null>({
		key: "selectedBlendId",
		default: null,
	})
	const editingTextIdAtom = silo.atom<string | null>({
		key: "editingTextId",
		default: null,
	})
	const textSelectionRangeAtom = silo.atom<Readonly<{
		start: number
		end: number
	}> | null>({ key: "textSelectionRange", default: null })
	const groupScopeAtom = silo.atom<readonly string[]>({
		key: "groupScope",
		default: [],
	})
	const selectedLayerIdAtom = silo.atom<string>({
		key: "selectedLayerId",
		default: defaultDesignHierarchyScope(source.document).layerId,
	})
	const activeArtboardIdAtom = silo.atom<string>({
		key: "activeArtboardId",
		default: activeDesignArtboard(source.document).id,
	})
	const directSelectionAtom = silo.atom<readonly DesignDirectSelectionTarget[]>(
		{ key: "directSelection", default: [] },
	)
	const moveArtworkWithArtboardAtom = silo.atom<boolean>({
		key: "moveArtworkWithArtboard",
		default: initial.moveArtworkWithArtboard ?? false,
	})
	const previewArtboardDocumentAtom = silo.atom<DesignDocument | null>({
		key: "previewArtboardDocument",
		default: null,
	})
	const currentAppearanceAtom = silo.atom<DesignAppearance>({
		key: "currentAppearance",
		default: initialAppearance,
	})
	const appearanceTargetAtom = silo.atom<AppearancePaintTarget>({
		key: "appearanceTarget",
		default: "fill",
	})
	const selectedSwatchIdAtom = silo.atom<string>({
		key: "selectedSwatchId",
		default: initialAppearance.fill?.swatchId ?? "",
	})
	const paletteOpenAtom = silo.atom<boolean>({
		key: "paletteOpen",
		default: false,
	})
	const hotbarSlotsAtom = silo.atom<HotbarSlots>({
		key: "hotbarSlots",
		default: initial.hotbarSlots ?? DEFAULT_DESIGN_HOTBAR_SLOTS,
	})
	const alternateHotbarSlotsAtom = silo.atom<HotbarSlots>({
		key: "alternateHotbarSlots",
		default:
			initial.alternateHotbarSlots ?? DEFAULT_DESIGN_ALTERNATE_HOTBAR_SLOTS,
	})
	const tilingLayoutAtom = silo.atom<TilingLayout<DesignTileKind>>({
		key: "tilingLayout",
		default: initial.tilingLayout ?? { version: 3, columns: [] },
	})
	const helpOpenAtom = silo.atom<boolean>({ key: "helpOpen", default: false })
	const curvatureCombEnabledAtom = silo.atom<boolean>({
		key: "curvatureCombEnabled",
		default: false,
	})
	const curvatureCombSizeAtom = silo.atom<number>({
		key: "curvatureCombSize",
		default: 1,
	})
	const curvatureCombIntensityAtom = silo.atom<number>({
		key: "curvatureCombIntensity",
		default: 0.7,
	})
	const curvatureCombSideAtom = silo.atom<CurvatureSide>({
		key: "curvatureCombSide",
		default: "outside",
	})
	const transformCursorAtom = silo.atom<CanvasCursor | null>({
		key: "transformCursor",
		default: null,
	})
	const tileCommandRequestAtom =
		silo.atom<TileCommandRequest<DesignTileKind> | null>({
			key: "tileCommandRequest",
			default: null,
		})
	const tilingStatusAtom = silo.atom<TilingWorkspaceStatus>({
		key: "tilingStatus",
		default: { dirty: false, management: false },
	})
	const statusAtom = silo.atom<string>({
		key: "status",
		default: initial.status ?? "",
	})
	const activePathfinderAtom = silo.atom<ActivePathfinderOperation | null>({
		key: "activePathfinder",
		default: null,
	})
	const announcementAtom = silo.atom<string>({
		key: "announcement",
		default: initial.announcement ?? "",
	})
	const previewObjectsAtom = silo.atom<readonly DesignObject[]>({
		key: "previewObjects",
		default: [],
	})
	const gesturePreviewAtom = silo.atom<VectorGesturePreview | null>({
		key: "gesturePreview",
		default: null,
	})
	const perspectiveCageAtom = silo.atom<PerspectiveQuad | null>({
		key: "perspectiveCage",
		default: null,
	})
	const committedPerspectiveCageAtom = silo.atom<Readonly<{
		quad: PerspectiveQuad
		objectSignature: string
	}> | null>({ key: "committedPerspectiveCage", default: null })
	const penPointsAtom = silo.atom<readonly DesignPenPoint[]>({
		key: "penPoints",
		default: [],
	})
	const penProspectiveSegmentAtom =
		silo.atom<DesignPenProspectiveSegment | null>({
			key: "penProspectiveSegment",
			default: null,
		})
	const canvasViewportAtom = silo.atom<
		Readonly<{ width: number; height: number }>
	>({ key: "canvasViewport", default: { width: 0, height: 0 } })
	const canvasViewAtom = silo.atom<
		Readonly<{ x: number; y: number; zoom: number }>
	>({ key: "canvasView", default: { x: 0, y: 0, zoom: 1 } })
	const activeSnapGuidesAtom = silo.atom<readonly VectorSnapGuide[]>({
		key: "activeSnapGuides",
		default: [],
	})
	const snapSettingsAtom = silo.atom<DesignSnapSettings>({
		key: "snapSettings",
		default: DEFAULT_DESIGN_SNAP_SETTINGS,
	})
	const selectedGuideIdAtom = silo.atom<string | null>({
		key: "selectedGuideId",
		default: null,
	})
	const guidesVisibleAtom = silo.atom<boolean>({
		key: "guidesVisible",
		default: initial.guidesVisible ?? true,
	})
	const guidePreviewAtom = silo.atom<DesignGuide | null>({
		key: "guidePreview",
		default: null,
	})
	const guidePlotAtom = silo.atom<DesignGuidePlot | null>({
		key: "guidePlot",
		default: null,
	})
	const textFontResourcesAtom = silo.atom<readonly DesignSourceFontResource[]>({
		key: "textFontResources",
		default: initial.textFontResources ?? [],
	})
	const availableTextFontsAtom = silo.atom<readonly DesignFontReference[]>({
		key: "availableTextFonts",
		default: initial.availableTextFonts ?? [],
	})
	const activeTextFontIdAtom = silo.atom<string | null>({
		key: "activeTextFontId",
		default: initial.activeTextFontId ?? null,
	})
	const textFontRevisionAtom = silo.atom<number>({
		key: "textFontRevision",
		default: 0,
	})
	const sourceProjectIdAtom = silo.atom<string | undefined>({
		key: "sourceProjectId",
		default: initial.sourceProjectId,
	})
	// What the scene shows of the pointer gesture in flight.
	const moveCopyPlanAtom = silo.atom<DesignMoveCopyPlan | null>({
		key: "moveCopyPlan",
		default: null,
	})
	const creatingArtboardIdAtom = silo.atom<string | null>({
		key: "creatingArtboardId",
		default: null,
	})
	const panningAtom = silo.atom<boolean>({ key: "panning", default: false })
	// The self-link resource is keyed by the durable revision alone; the rest
	// of the persistence state changes several times per edit.
	const durableRevisionAtom = silo.atom<string | null>({
		key: "durableRevision",
		default: silo.getState(persistenceAtom).durableRevision,
	})
	silo.subscribe(
		persistenceAtom,
		({ newValue }) => {
			if (silo.getState(durableRevisionAtom) !== newValue.durableRevision)
				silo.setState(durableRevisionAtom, newValue.durableRevision)
		},
		"durableRevision",
	)

	/** A writer that leaves the atom alone when the next value is identical. */
	const writer =
		<T>(token: RegularAtomToken<T>) =>
		(next: T | ((current: T) => T)): void => {
			const current = silo.getState(token) as T
			const value =
				typeof next === "function" ? (next as (current: T) => T)(current) : next
			if (!Object.is(current, value)) silo.setState(token, value)
		}

	const canvasDimmerSelector = silo.selector<number>({
		key: "canvasDimmer",
		get: ({ get }) => {
			const canvasDimmerPreference = get(canvasDimmerPreferenceAtom)
			const prefersLightColorScheme = get(prefersLightColorSchemeAtom)
			return resolveCanvasDimmer(
				canvasDimmerPreference,
				prefersLightColorScheme,
			)
		},
	})
	const dimmerTokensSelector = silo.selector<DesignCanvasDimmerTokens>({
		key: "dimmerTokens",
		get: ({ get }) => {
			const canvasDimmer = get(canvasDimmerSelector)
			return canvasDimmerTokens(canvasDimmer)
		},
	})
	const linkedArtboardRevisionKeySelector = silo.selector<string>({
		key: "linkedArtboardRevisionKey",
		get: ({ get }) => {
			const linkedArtboards = get(linkedArtboardsAtom)
			return linkedArtboards
				.map(({ projectId, revision }) => `${projectId}:${revision}`)
				.join("\0")
		},
	})
	const linkResourcesSelector = silo.selector<
		readonly DesignLinkedArtboardResource[]
	>({
		key: "linkResources",
		get: ({ get }) => {
			const sourceProjectId = get(sourceProjectIdAtom)
			const document = get(documentSelector)
			const durableRevision = get(durableRevisionAtom)
			const linkedArtboards = get(linkedArtboardsAtom)
			get(linkedArtboardRevisionKeySelector)
			return [
				...linkedArtboards,
				...(sourceProjectId === undefined
					? []
					: [
							{
								projectId: sourceProjectId,
								revision: durableRevision ?? "local",
								document,
							},
						]),
			]
		},
	})
	const linkedResolutionSelector = silo.selector<
		ReturnType<typeof resolveDesignArtboardLinks>
	>({
		key: "linkedResolution",
		get: ({ get }) => {
			const document = get(documentSelector)
			const linkResources = get(linkResourcesSelector)
			get(linkedArtboardRevisionKeySelector)
			return resolveDesignArtboardLinks(document, linkResources)
		},
	})
	const exportableDocumentSelector = silo.selector<DesignDocument>({
		key: "exportableDocument",
		get: ({ get }) => {
			const linkedResolution = get(linkedResolutionSelector)
			return linkedResolution.document
		},
	})
	const runtimeImageResourcesSelector = silo.selector<
		readonly DesignImageResource[]
	>({
		key: "runtimeImageResources",
		get: ({ get }) => {
			const imageResources = get(imageResourcesAtom)
			const linkedResolution = get(linkedResolutionSelector)
			return [...imageResources, ...linkedResolution.imageResources]
		},
	})
	const uiLayoutSelector = silo.selector<UiLayoutRecordV1>({
		key: "uiLayout",
		get: ({ get }) => {
			const canvasDimmerPreference = get(canvasDimmerPreferenceAtom)
			const hotbarSlots = get(hotbarSlotsAtom)
			const alternateHotbarSlots = get(alternateHotbarSlotsAtom)
			const tilingLayout = get(tilingLayoutAtom)
			return {
				version: 1,
				id: "local",
				name: "My layout",
				product: "create-design",
				state: {
					tiling: tilingLayout,
					hotbars: { primary: hotbarSlots, alternate: alternateHotbarSlots },
					preferences: {
						canvasDimmer:
							canvasDimmerPreference.kind === "explicit"
								? canvasDimmerPreference.value
								: null,
					},
				},
			} satisfies UiLayoutRecordV1
		},
	})
	const runtimeTextFontResourcesSelector = silo.selector<
		readonly DesignSourceFontResource[]
	>({
		key: "runtimeTextFontResources",
		get: ({ get }) => {
			const linkedResolution = get(linkedResolutionSelector)
			const textFontResources = get(textFontResourcesAtom)
			return [...textFontResources, ...linkedResolution.fontResources]
		},
	})
	const pdfDownloadManagerSelector = silo.selector<
		ReturnType<typeof createPdfDownloadManager>
	>({
		key: "pdfDownloadManager",
		get: ({ get }) => {
			const runtimeImageResources = get(runtimeImageResourcesSelector)
			return createPdfDownloadManager(undefined, {
				textService,
				imageResources: new Map(
					runtimeImageResources.map((resource) => [resource.id, resource]),
				),
			})
		},
	})
	const svgDownloadManagerSelector = silo.selector<
		ReturnType<typeof createSvgDownloadManager>
	>({
		key: "svgDownloadManager",
		get: ({ get }) => {
			const runtimeImageResources = get(runtimeImageResourcesSelector)
			return createSvgDownloadManager(undefined, {
				imageResources: new Map(
					runtimeImageResources.map((resource) => [resource.id, resource]),
				),
			})
		},
	})
	const activeArtboardSelector = silo.selector<DesignArtboard>({
		key: "activeArtboard",
		get: ({ get }) => {
			const document = get(documentSelector)
			const activeArtboardId = get(activeArtboardIdAtom)
			return activeDesignArtboard(document, activeArtboardId)
		},
	})
	const currentGroupScopeSelector = silo.selector<string | null>({
		key: "currentGroupScope",
		get: ({ get }) => {
			const groupScope = get(groupScopeAtom)
			return groupScope.at(-1) ?? null
		},
	})
	const activeLayerIdSelector = silo.selector<string>({
		key: "activeLayerId",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedLayerId = get(selectedLayerIdAtom)
			return document.layers.some((layer) => layer.id === selectedLayerId)
				? selectedLayerId
				: defaultDesignHierarchyScope(document).layerId
		},
	})
	const activeHierarchyScopeSelector = silo.selector<DesignHierarchyScope>({
		key: "activeHierarchyScope",
		get: ({ get }) => {
			const currentGroupScope = get(currentGroupScopeSelector)
			const activeLayerId = get(activeLayerIdSelector)
			return { layerId: activeLayerId, groupId: currentGroupScope }
		},
	})
	const effectiveHierarchySelector = silo.selector<
		ReturnType<typeof projectDesignEffectiveHierarchy>
	>({
		key: "effectiveHierarchy",
		get: ({ get }) => {
			const document = get(documentSelector)
			return projectDesignEffectiveHierarchy(document)
		},
	})
	const effectivePolicyDocumentSelector = silo.selector<DesignDocument>({
		key: "effectivePolicyDocument",
		get: ({ get }) => {
			const document = get(documentSelector)
			const guidesVisible = get(guidesVisibleAtom)
			const effectiveHierarchy = get(effectiveHierarchySelector)
			return {
				...document,
				guides: guidesVisible ? document.guides : [],
				objects: effectiveHierarchy.entries.map((entry) =>
					entry.visible && entry.locked === Boolean(entry.object.locked)
						? entry.object
						: {
								...entry.object,
								...(entry.visible ? {} : { hidden: true }),
								...(entry.locked ? { locked: true } : {}),
							},
				),
			}
		},
	})
	const effectiveEditableObjectIdsSelector = silo.selector<ReadonlySet<string>>(
		{
			key: "effectiveEditableObjectIds",
			get: ({ get }) => {
				const effectiveHierarchy = get(effectiveHierarchySelector)
				return new Set(
					effectiveHierarchy.editableObjects.map((object) => object.id),
				)
			},
		},
	)
	const activeLayerSelector = silo.selector<DesignLayer>({
		key: "activeLayer",
		get: ({ get }) => {
			const document = get(documentSelector)
			const activeLayerId = get(activeLayerIdSelector)
			return document.layers.find((layer) => layer.id === activeLayerId)!
		},
	})
	const activeLayerUnavailableReasonSelector = silo.selector<string | null>({
		key: "activeLayerUnavailableReason",
		get: ({ get }) => {
			const activeLayer = get(activeLayerSelector)
			return activeLayer.hidden
				? `Show ${activeLayer.name} layer before adding artwork to it.`
				: activeLayer.locked
					? `Unlock ${activeLayer.name} layer before adding artwork to it.`
					: null
		},
	})
	const activeLayerPasteUnavailableReasonSelector = silo.selector<
		string | null
	>({
		key: "activeLayerPasteUnavailableReason",
		get: ({ get }) => {
			const activeLayer = get(activeLayerSelector)
			return activeLayer.hidden
				? `Show ${activeLayer.name} layer before pasting into it.`
				: activeLayer.locked
					? `Unlock ${activeLayer.name} layer before pasting into it.`
					: null
		},
	})
	const selectedUnitSelector = silo.selector<DesignSelectionUnit | null>({
		key: "selectedUnit",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selection = get(objectSelectionAtom)
			const currentGroupScope = get(currentGroupScopeSelector)
			return designSelectionUnitForIds(document, selection, currentGroupScope)
		},
	})
	const selectedObjectsSelector = silo.selector<readonly DesignObject[]>({
		key: "selectedObjects",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selection = get(objectSelectionAtom)
			return document.objects.filter((object) => selection.includes(object.id))
		},
	})
	const retainedPerspectiveCageSelector = silo.selector<PerspectiveQuad | null>(
		{
			key: "retainedPerspectiveCage",
			get: ({ get }) => {
				const tool = get(toolAtom)
				const committedPerspectiveCage = get(committedPerspectiveCageAtom)
				const selectedObjects = get(selectedObjectsSelector)
				return committedPerspectiveCage !== null &&
					tool === "perspective" &&
					committedPerspectiveCage.objectSignature ===
						JSON.stringify(selectedObjects)
					? committedPerspectiveCage.quad
					: null
			},
		},
	)
	const curvatureCombObjectsSelector = silo.selector<readonly DesignObject[]>({
		key: "curvatureCombObjects",
		get: ({ get }) => {
			const effectiveHierarchy = get(effectiveHierarchySelector)
			const selectedObjects = get(selectedObjectsSelector)
			return selectedObjects.filter((object) => {
				const entry = effectiveHierarchy.byObjectId.get(object.id)
				return (
					entry?.visible === true &&
					!entry.locked &&
					object.geometry.kind !== "image" &&
					object.geometry.kind !== "text"
				)
			})
		},
	})
	const curvatureCombDisabledReasonSelector = silo.selector<string | null>({
		key: "curvatureCombDisabledReason",
		get: ({ get }) => {
			const selectedObjects = get(selectedObjectsSelector)
			const curvatureCombObjects = get(curvatureCombObjectsSelector)
			return curvatureCombObjects.length > 0
				? null
				: selectedObjects.length === 0
					? "Select one or more visible vector objects."
					: "The selection has no visible, editable vector objects."
		},
	})
	const cornerControlsForObjectSelector = silo.selector<
		(object: DesignObject) => readonly DesignCornerControl[]
	>({
		key: "cornerControlsForObject",
		get: ({ get }) => {
			const effectiveEditableObjectIds = get(effectiveEditableObjectIdsSelector)
			return (object: DesignObject) =>
				object.geometry.kind !== "path" ||
				object.hidden ||
				object.locked ||
				!effectiveEditableObjectIds.has(object.id)
					? []
					: object.geometry.contours.flatMap((contour) =>
							!contour.closed || contour.points.length < 3
								? []
								: contour.points.flatMap((point) =>
										(point.mode ??
											(point.incoming === undefined &&
											point.outgoing === undefined
												? "hard"
												: "soft")) === "hard"
											? [{ object, contour, point }]
											: [],
									),
						)
		},
	})
	const directCornerControlsSelector = silo.selector<
		readonly DesignCornerControl[]
	>({
		key: "directCornerControls",
		get: ({ get }) => {
			const document = get(documentSelector)
			const directSelection = get(directSelectionAtom)
			const cornerControlsForObject = get(cornerControlsForObjectSelector)
			return directSelection.flatMap((target) => {
				if (target.kind !== "node") return []
				const object = document.objects.find(({ id }) => id === target.objectId)
				return object === undefined
					? []
					: cornerControlsForObject(object).filter(
							({ contour, point }) =>
								contour.id === target.contourId && point.id === target.pointId,
						)
			})
		},
	})
	const objectCornerControlsSelector = silo.selector<
		readonly DesignCornerControl[]
	>({
		key: "objectCornerControls",
		get: ({ get }) => {
			const selectedObjects = get(selectedObjectsSelector)
			const cornerControlsForObject = get(cornerControlsForObjectSelector)
			return selectedObjects.length === 1
				? cornerControlsForObject(selectedObjects[0]!)
				: []
		},
	})
	const selectedCornerControlsSelector = silo.selector<
		readonly DesignCornerControl[]
	>({
		key: "selectedCornerControls",
		get: ({ get }) => {
			const tool = get(toolAtom)
			const directCornerControls = get(directCornerControlsSelector)
			const objectCornerControls = get(objectCornerControlsSelector)
			return tool === "direct" && directCornerControls.length > 0
				? directCornerControls
				: objectCornerControls
		},
	})
	const cornerResolutionByTargetSelector = silo.selector<
		ReadonlyMap<string, DesignCornerResolution>
	>({
		key: "cornerResolutionByTarget",
		get: ({ get }) => {
			const selectedCornerControls = get(selectedCornerControlsSelector)
			const resolutions = new Map<
				string,
				ReturnType<typeof projectDesignObjectCornerResolutions>[number]
			>()
			const resolvedCornerObjectIds = new Set<string>()
			for (const { object } of selectedCornerControls) {
				if (resolvedCornerObjectIds.has(object.id)) continue
				resolvedCornerObjectIds.add(object.id)
				for (const resolution of projectDesignObjectCornerResolutions(object))
					resolutions.set(
						`${object.id}/${resolution.contourId}/${resolution.pointId}`,
						resolution,
					)
			}
			return resolutions
		},
	})
	const clampedCornerControlsSelector = silo.selector<
		readonly DesignCornerResolution[]
	>({
		key: "clampedCornerControls",
		get: ({ get }) => {
			const selectedCornerControls = get(selectedCornerControlsSelector)
			const cornerResolutionByTarget = get(cornerResolutionByTargetSelector)
			return selectedCornerControls.flatMap(({ object, contour, point }) => {
				const resolution = cornerResolutionByTarget.get(
					`${object.id}/${contour.id}/${point.id}`,
				)
				return resolution?.clamped ? [resolution] : []
			})
		},
	})
	const minimumAppliedCornerAmountSelector = silo.selector<number>({
		key: "minimumAppliedCornerAmount",
		get: ({ get }) => {
			const clampedCornerControls = get(clampedCornerControlsSelector)
			return Math.min(
				...clampedCornerControls.map(({ appliedAmount }) => appliedAmount),
			)
		},
	})
	const cornerAmountWarningSelector = silo.selector<string | null>({
		key: "cornerAmountWarning",
		get: ({ get }) => {
			const clampedCornerControls = get(clampedCornerControlsSelector)
			const minimumAppliedCornerAmount = get(minimumAppliedCornerAmountSelector)
			return clampedCornerControls.length === 0
				? null
				: clampedCornerControls.length === 1
					? `Limited by this contour: renders at ${Number(minimumAppliedCornerAmount.toFixed(2))} units. Intended size is retained.`
					: `Limited by this contour: ${clampedCornerControls.length} corners render as small as ${Number(minimumAppliedCornerAmount.toFixed(2))} units. Intended sizes are retained.`
		},
	})
	const selectedUnavailableEntrySelector = silo.selector<
		DesignEffectiveHierarchyEntry | undefined
	>({
		key: "selectedUnavailableEntry",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const effectiveHierarchy = get(effectiveHierarchySelector)
			return selection
				.map((id) => effectiveHierarchy.byObjectId.get(id))
				.find(
					(entry): entry is DesignEffectiveHierarchyEntry =>
						entry !== undefined && (!entry.visible || entry.locked),
				)
		},
	})
	const selectedInheritedUnavailableEntrySelector = silo.selector<
		DesignEffectiveHierarchyEntry | undefined
	>({
		key: "selectedInheritedUnavailableEntry",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const effectiveHierarchy = get(effectiveHierarchySelector)
			return selection
				.map((id) => effectiveHierarchy.byObjectId.get(id))
				.find(
					(entry): entry is DesignEffectiveHierarchyEntry =>
						entry?.hiddenBy?.kind === "layer" ||
						entry?.lockedBy?.kind === "layer",
				)
		},
	})
	const selectedBlendSelector = silo.selector<DesignBlend | null>({
		key: "selectedBlend",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedBlendId = get(selectedBlendIdAtom)
			return document.blends?.find(({ id }) => id === selectedBlendId) ?? null
		},
	})
	const selectedBlendUnavailableEntrySelector = silo.selector<
		DesignEffectiveHierarchyEntry | undefined
	>({
		key: "selectedBlendUnavailableEntry",
		get: ({ get }) => {
			const effectiveHierarchy = get(effectiveHierarchySelector)
			const selectedBlend = get(selectedBlendSelector)
			return selectedBlend === null
				? undefined
				: [selectedBlend.startObjectId, selectedBlend.endObjectId]
						.map((id) => effectiveHierarchy.byObjectId.get(id))
						.find(
							(entry): entry is DesignEffectiveHierarchyEntry =>
								entry !== undefined && (!entry.visible || entry.locked),
						)
		},
	})
	const selectedObjectSelector = silo.selector<DesignObject | null>({
		key: "selectedObject",
		get: ({ get }) => {
			const selectedUnit = get(selectedUnitSelector)
			const selectedObjects = get(selectedObjectsSelector)
			return selectedUnit?.kind === "group"
				? null
				: (selectedObjects[0] ?? null)
		},
	})
	const selectedObjectEffectiveEntrySelector = silo.selector<
		DesignEffectiveHierarchyEntry | undefined
	>({
		key: "selectedObjectEffectiveEntry",
		get: ({ get }) => {
			const effectiveHierarchy = get(effectiveHierarchySelector)
			const selectedObject = get(selectedObjectSelector)
			return selectedObject === null
				? undefined
				: effectiveHierarchy.byObjectId.get(selectedObject.id)
		},
	})
	const editingTextObjectSelector = silo.selector<
		(DesignObject & { readonly geometry: DesignTextGeometry }) | null
	>({
		key: "editingTextObject",
		get: ({ get }) => {
			const document = get(documentSelector)
			const editingTextId = get(editingTextIdAtom)
			return editingTextId === null
				? null
				: ((document.objects.find(
						(object) =>
							object.id === editingTextId && object.geometry.kind === "text",
					) as
						| (DesignObject & { readonly geometry: DesignTextGeometry })
						| undefined) ?? null)
		},
	})
	const editingTextLayoutSelector = silo.selector<DesignTextLayout | null>({
		key: "editingTextLayout",
		get: ({ get }) => {
			const editingTextObject = get(editingTextObjectSelector)
			get(textFontRevisionAtom)
			return editingTextObject === null
				? null
				: textService.layout(editingTextObject)
		},
	})
	const selectedGroupSelector = silo.selector<DesignSelectionUnit | null>({
		key: "selectedGroup",
		get: ({ get }) => {
			const selectedUnit = get(selectedUnitSelector)
			return selectedUnit?.kind === "group" ? selectedUnit : null
		},
	})
	const selectedLockedObjectSelector = silo.selector<DesignObject | undefined>({
		key: "selectedLockedObject",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const effectiveHierarchy = get(effectiveHierarchySelector)
			return selection
				.map((id) => effectiveHierarchy.byObjectId.get(id))
				.find((entry) => entry?.locked)?.object
		},
	})
	const selectionArrangementUnitCountSelector = silo.selector<number>({
		key: "selectionArrangementUnitCount",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selection = get(objectSelectionAtom)
			return designSelectionUnits(document, selection).length
		},
	})
	const selectionTransformDisabledReasonSelector = silo.selector<string | null>(
		{
			key: "selectionTransformDisabledReason",
			get: ({ get }) => {
				const selectedObjects = get(selectedObjectsSelector)
				const selectedUnavailableEntry = get(selectedUnavailableEntrySelector)
				return selectedObjects.length === 0
					? "Select one or more objects to transform or arrange."
					: selectedUnavailableEntry === undefined
						? null
						: effectiveStateReason(
								selectedUnavailableEntry,
								"transforming the selection",
							)
			},
		},
	)
	const perspectiveEligibilitySelector = silo.selector<PerspectiveEligibility>({
		key: "perspectiveEligibility",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedObjects = get(selectedObjectsSelector)
			const selectionTransformDisabledReason = get(
				selectionTransformDisabledReasonSelector,
			)
			return selectionTransformDisabledReason === null
				? perspectiveTransformEligibility(document, selectedObjects)
				: { eligible: false as const, reason: selectionTransformDisabledReason }
		},
	})
	const selectionDescriptionSelector = silo.selector<string>({
		key: "selectionDescription",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const selectedBlend = get(selectedBlendSelector)
			const selectedGroup = get(selectedGroupSelector)
			const selectedLockedObject = get(selectedLockedObjectSelector)
			return selectedBlend !== null
				? `${selectedBlend.name}, live blend with ${selectedBlend.steps} specified step${selectedBlend.steps === 1 ? "" : "s"}, selected.`
				: selectedGroup === null
					? selection.length === 0
						? "No objects selected."
						: `${selection.length} object${selection.length === 1 ? "" : "s"} selected.`
					: `${selectedGroup.name}, group with ${selectedGroup.objectIds.length} object${selectedGroup.objectIds.length === 1 ? "" : "s"}, selected${selectedLockedObject === undefined ? "" : "; contains locked artwork"}.`
		},
	})
	const selectionAnnouncementSelector = silo.selector<string>({
		key: "selectionAnnouncement",
		get: ({ get }) => {
			const tool = get(toolAtom)
			const directSelection = get(directSelectionAtom)
			const selectionDescription = get(selectionDescriptionSelector)
			return tool === "direct" ||
				(tool === "knife" && directSelection.length > 0)
				? directSelectionDescription(directSelection)
				: selectionDescription
		},
	})
	const authoredAppearanceSelector = silo.selector<DesignAppearance>({
		key: "authoredAppearance",
		get: ({ get }) => {
			const document = get(documentSelector)
			const currentAppearance = get(currentAppearanceAtom)
			return validDesignAppearance(currentAppearance, document.swatches)
		},
	})
	const fallbackSwatchIdSelector = silo.selector<string | undefined>({
		key: "fallbackSwatchId",
		get: ({ get }) => {
			const document = get(documentSelector)
			const authoredAppearance = get(authoredAppearanceSelector)
			return (
				authoredAppearance.fill?.swatchId ??
				authoredAppearance.stroke?.swatchId ??
				document.swatches[0]?.id
			)
		},
	})
	const appearanceSummarySelector = silo.selector<DesignAppearanceSummary>({
		key: "appearanceSummary",
		get: ({ get }) => {
			const selectedObjects = get(selectedObjectsSelector)
			const authoredAppearance = get(authoredAppearanceSelector)
			return summarizeDesignAppearance(selectedObjects, authoredAppearance)
		},
	})
	const appearanceDisabledReasonSelector = silo.selector<string | null>({
		key: "appearanceDisabledReason",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedUnavailableEntry = get(selectedUnavailableEntrySelector)
			return selectedUnavailableEntry === undefined
				? document.swatches.length === 0
					? "Add a document swatch before assigning paint."
					: null
				: effectiveStateReason(
						selectedUnavailableEntry,
						"editing the selection appearance",
					)
		},
	})
	const strokePropertiesDisabledReasonSelector = silo.selector<string | null>({
		key: "strokePropertiesDisabledReason",
		get: ({ get }) => {
			const selectedObjects = get(selectedObjectsSelector)
			const authoredAppearance = get(authoredAppearanceSelector)
			const appearanceDisabledReason = get(appearanceDisabledReasonSelector)
			return (
				appearanceDisabledReason ??
				((
					selectedObjects.length === 0
						? authoredAppearance.stroke === undefined
						: selectedObjects.some(
								(object) => object.appearance.stroke === undefined,
							)
				)
					? "Assign a stroke paint to the complete selection before editing stroke properties."
					: null)
			)
		},
	})
	const selectedSwatchSelector = silo.selector<DesignSwatch | undefined>({
		key: "selectedSwatch",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedSwatchId = get(selectedSwatchIdAtom)
			return (
				document.swatches.find((swatch) => swatch.id === selectedSwatchId) ??
				document.swatches[0]
			)
		},
	})
	const expansionEligibilitySelector = silo.selector<ShapeExpansionEligibility>(
		{
			key: "expansionEligibility",
			get: ({ get }) => {
				const selection = get(objectSelectionAtom)
				const effectivePolicyDocument = get(effectivePolicyDocumentSelector)
				const selectedUnavailableEntry = get(selectedUnavailableEntrySelector)
				return selectedUnavailableEntry === undefined
					? shapeExpansionEligibility(effectivePolicyDocument, selection)
					: {
							eligible: false as const,
							reason:
								effectiveStateReason(
									selectedUnavailableEntry,
									"expanding the selected shape",
								) ?? "The selected shape is unavailable.",
						}
			},
		},
	)
	const strokeEligibilitySelector = silo.selector<StrokeExpansionEligibility>({
		key: "strokeEligibility",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const effectivePolicyDocument = get(effectivePolicyDocumentSelector)
			const selectedUnavailableEntry = get(selectedUnavailableEntrySelector)
			return selectedUnavailableEntry === undefined
				? strokeExpansionEligibility(effectivePolicyDocument, selection)
				: {
						eligible: false as const,
						reason:
							effectiveStateReason(
								selectedUnavailableEntry,
								"expanding the selected stroke",
							) ?? "The selected stroke is unavailable.",
					}
		},
	})
	const blendEligibilitySelector = silo.selector<DesignBlendEligibility>({
		key: "blendEligibility",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const effectivePolicyDocument = get(effectivePolicyDocumentSelector)
			const selectedUnavailableEntry = get(selectedUnavailableEntrySelector)
			return selectedUnavailableEntry === undefined
				? designBlendEligibility(effectivePolicyDocument, selection)
				: {
						eligible: false as const,
						reason:
							effectiveStateReason(
								selectedUnavailableEntry,
								"making a live blend",
							) ?? "The selection is unavailable.",
					}
		},
	})
	const blendDiagnosticsSelector = silo.selector<readonly string[]>({
		key: "blendDiagnostics",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedBlend = get(selectedBlendSelector)
			return selectedBlend === null
				? []
				: resolveDesignBlend(document, selectedBlend).diagnostics.map(
						({ message }) => message,
					)
		},
	})
	const selectedTextObjectSelector = silo.selector<
		| (DesignObject & {
				readonly geometry: DesignTextGeometry
		  })
		| null
	>({
		key: "selectedTextObject",
		get: ({ get }) => {
			const selectedObject = get(selectedObjectSelector)
			return selectedObject?.geometry.kind === "text"
				? (selectedObject as DesignObject & {
						readonly geometry: DesignTextGeometry
					})
				: null
		},
	})
	const selectedTextEffectiveEntrySelector = silo.selector<
		DesignEffectiveHierarchyEntry | undefined
	>({
		key: "selectedTextEffectiveEntry",
		get: ({ get }) => {
			const effectiveHierarchy = get(effectiveHierarchySelector)
			const selectedTextObject = get(selectedTextObjectSelector)
			return selectedTextObject === null
				? undefined
				: effectiveHierarchy.byObjectId.get(selectedTextObject.id)
		},
	})
	const textToolsDisabledReasonSelector = silo.selector<string | null>({
		key: "textToolsDisabledReason",
		get: ({ get }) => {
			const availableTextFonts = get(availableTextFontsAtom)
			return availableTextFonts.length === 0
				? "Add an OpenType font to this workspace before using Point Type or Area Type."
				: null
		},
	})
	const activeTextFontSelector = silo.selector<DesignFontReference | null>({
		key: "activeTextFont",
		get: ({ get }) => {
			const availableTextFonts = get(availableTextFontsAtom)
			const activeTextFontId = get(activeTextFontIdAtom)
			return (
				availableTextFonts.find(({ id }) => id === activeTextFontId) ??
				availableTextFonts[0] ??
				null
			)
		},
	})
	const selectedTextLayoutSelector = silo.selector<DesignTextLayout | null>({
		key: "selectedTextLayout",
		get: ({ get }) => {
			const selectedTextObject = get(selectedTextObjectSelector)
			get(textFontRevisionAtom)
			return selectedTextObject === null
				? null
				: textService.layout(selectedTextObject)
		},
	})
	const interactionBoundsForObjectSelector = silo.selector<
		(object: DesignObject) => Bounds | null
	>({
		key: "interactionBoundsForObject",
		get: ({ get }) => {
			const effectiveHierarchy = get(effectiveHierarchySelector)
			get(textFontRevisionAtom)
			return (object: DesignObject) =>
				(effectiveHierarchy.byObjectId.get(object.id)?.clippingForGroupId ??
					null) === null
					? designObjectInteractionBounds(object, textService)
					: objectBounds(object)
		},
	})
	const selectedTextEstimateSelector = silo.selector<ReturnType<
		typeof estimateDesignTextLayout
	> | null>({
		key: "selectedTextEstimate",
		get: ({ get }) => {
			const selectedTextObject = get(selectedTextObjectSelector)
			return selectedTextObject === null
				? null
				: estimateDesignTextLayout(selectedTextObject.geometry)
		},
	})
	const textOversetSelector = silo.selector<boolean>({
		key: "textOverset",
		get: ({ get }) => {
			const selectedTextLayout = get(selectedTextLayoutSelector)
			const selectedTextEstimate = get(selectedTextEstimateSelector)
			return (
				selectedTextLayout?.overset ?? selectedTextEstimate?.overset ?? false
			)
		},
	})
	const textExpansionDisabledReasonSelector = silo.selector<string | null>({
		key: "textExpansionDisabledReason",
		get: ({ get }) => {
			const availableTextFonts = get(availableTextFontsAtom)
			const selectedTextObject = get(selectedTextObjectSelector)
			const selectedTextEffectiveEntry = get(selectedTextEffectiveEntrySelector)
			return selectedTextObject === null
				? "Select one text object to expand it."
				: selectedTextEffectiveEntry !== undefined &&
					  (!selectedTextEffectiveEntry.visible ||
							selectedTextEffectiveEntry.locked)
					? effectiveStateReason(
							selectedTextEffectiveEntry,
							"expanding the text object",
						)
					: availableTextFonts.some(
								({ id }) =>
									id === selectedTextObject.geometry.typography.font.id,
						  )
						? null
						: `Load ${selectedTextObject.geometry.typography.font.family} into this workspace before expanding it.`
		},
	})
	const pathCommandContextSelector = silo.selector<DesignPathCommandContext>({
		key: "pathCommandContext",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selection = get(objectSelectionAtom)
			const directSelection = get(directSelectionAtom)
			const currentGroupScope = get(currentGroupScopeSelector)
			const selectedUnavailableEntry = get(selectedUnavailableEntrySelector)
			return {
				document,
				objectSelection: selection,
				directSelection,
				scopeGroupId: currentGroupScope,
				editingDisabledReason:
					selectedUnavailableEntry === undefined
						? null
						: effectiveStateReason(
								selectedUnavailableEntry,
								"editing the selected paths",
							),
			}
		},
	})
	const pathCommandPolicyContextSelector =
		silo.selector<DesignPathCommandContext>({
			key: "pathCommandPolicyContext",
			get: ({ get }) => {
				const effectivePolicyDocument = get(effectivePolicyDocumentSelector)
				const pathCommandContext = get(pathCommandContextSelector)
				return {
					...pathCommandContext,
					document: effectivePolicyDocument,
				}
			},
		})
	const baseScaleSelector = silo.selector<number>({
		key: "baseScale",
		get: ({ get }) => {
			const canvasViewport = get(canvasViewportAtom)
			const activeArtboard = get(activeArtboardSelector)
			return designBaseScale(canvasViewport, activeArtboard)
		},
	})
	const viewOptionsSelector = silo.selector<
		Readonly<{ baseScale: number; minZoom: number; maxZoom: number }>
	>({
		key: "viewOptions",
		get: ({ get }) => {
			const baseScale = get(baseScaleSelector)
			return {
				baseScale,
				minZoom: DESIGN_MIN_ZOOM,
				maxZoom: DESIGN_MAX_ZOOM,
			}
		},
	})
	const worldScaleSelector = silo.selector<number>({
		key: "worldScale",
		get: ({ get }) => {
			const canvasView = get(canvasViewAtom)
			const viewOptions = get(viewOptionsSelector)
			return canvasScale(canvasView, viewOptions)
		},
	})
	const visibleDocumentBoundsSelector = silo.selector<Bounds>({
		key: "visibleDocumentBounds",
		get: ({ get }) => {
			const canvasViewport = get(canvasViewportAtom)
			const canvasView = get(canvasViewAtom)
			const viewOptions = get(viewOptionsSelector)
			const minimum = canvasToDocumentPoint(
				screenToDocument({ x: 0, y: 0 }, canvasView, viewOptions),
			)
			const maximum = canvasToDocumentPoint(
				screenToDocument(
					{ x: canvasViewport.width, y: canvasViewport.height },
					canvasView,
					viewOptions,
				),
			)
			return {
				minX: minimum.x,
				minY: minimum.y,
				maxX: maximum.x,
				maxY: maximum.y,
			}
		},
	})
	const horizontalRulerTicksSelector = silo.selector<
		readonly DesignRulerTick[]
	>({
		key: "horizontalRulerTicks",
		get: ({ get }) => {
			const worldScale = get(worldScaleSelector)
			const visibleDocumentBounds = get(visibleDocumentBoundsSelector)
			return designRulerTicks(
				visibleDocumentBounds.minX,
				visibleDocumentBounds.maxX,
				worldScale,
			)
		},
	})
	const verticalRulerTicksSelector = silo.selector<readonly DesignRulerTick[]>({
		key: "verticalRulerTicks",
		get: ({ get }) => {
			const worldScale = get(worldScaleSelector)
			const visibleDocumentBounds = get(visibleDocumentBoundsSelector)
			return designRulerTicks(
				visibleDocumentBounds.minY,
				visibleDocumentBounds.maxY,
				worldScale,
			)
		},
	})
	const areaTextConversionDisabledReasonSelector = silo.selector<string | null>(
		{
			key: "areaTextConversionDisabledReason",
			get: ({ get }) => {
				const selectedObject = get(selectedObjectSelector)
				const selectedObjectEffectiveEntry = get(
					selectedObjectEffectiveEntrySelector,
				)
				const textToolsDisabledReason = get(textToolsDisabledReasonSelector)
				return (
					textToolsDisabledReason ??
					(selectedObject === null
						? "Select one live rectangle to convert it to Area Type."
						: selectedObjectEffectiveEntry !== undefined &&
							  (!selectedObjectEffectiveEntry.visible ||
									selectedObjectEffectiveEntry.locked)
							? effectiveStateReason(
									selectedObjectEffectiveEntry,
									"converting the object",
								)
							: selectedObject.geometry.kind !== "rectangle"
								? "Initial Area Type conversion supports live rectangular frames; concave and compound paths are explicitly unsupported."
								: null)
				)
			},
		},
	)
	const activeArtboardIndexSelector = silo.selector<number>({
		key: "activeArtboardIndex",
		get: ({ get }) => {
			const document = get(documentSelector)
			const activeArtboard = get(activeArtboardSelector)
			return document.artboards.findIndex(({ id }) => id === activeArtboard.id)
		},
	})
	const activeLayerIndexSelector = silo.selector<number>({
		key: "activeLayerIndex",
		get: ({ get }) => {
			const document = get(documentSelector)
			const activeLayerId = get(activeLayerIdSelector)
			return document.layers.findIndex(({ id }) => id === activeLayerId)
		},
	})
	const selectedGuideSelector = silo.selector<DesignGuide | undefined>({
		key: "selectedGuide",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedGuideId = get(selectedGuideIdAtom)
			return selectedGuideId === null
				? undefined
				: document.guides.find(({ id }) => id === selectedGuideId)
		},
	})
	const copyingPlanSelector = silo.selector<DesignMoveCopyPlan | null>({
		key: "copyingPlan",
		get: ({ get }) => {
			const previewObjects = get(previewObjectsAtom)
			const moveCopyPlan = get(moveCopyPlanAtom)
			return moveCopyPlan !== null && previewObjects.length > 0
				? moveCopyPlan
				: null
		},
	})
	const canvasDocumentSelector = silo.selector<DesignDocument>({
		key: "canvasDocument",
		get: ({ get }) => {
			const document = get(documentSelector)
			const previewArtboardDocument = get(previewArtboardDocumentAtom)
			const copyingPlan = get(copyingPlanSelector)
			return previewArtboardDocument ?? copyingPlan?.document ?? document
		},
	})
	const layerUiColorForObjectSelector = silo.selector<
		(objectId: string) => string
	>({
		key: "layerUiColorForObject",
		get: ({ get }) => {
			const canvasDocument = get(canvasDocumentSelector)
			return (objectId: string): string => {
				const layerId = designLayerIdForObject(canvasDocument, objectId)
				const layerIndex = canvasDocument.layers.findIndex(
					({ id }) => id === layerId,
				)
				return designLayerUiColorCss(
					canvasDocument.layers[layerIndex]?.uiColor,
					layerIndex,
				)
			}
		},
	})
	const canvasActiveArtboardIdSelector = silo.selector<string>({
		key: "canvasActiveArtboardId",
		get: ({ get }) => {
			const activeArtboardId = get(activeArtboardIdAtom)
			const creatingArtboardId = get(creatingArtboardIdAtom)
			return creatingArtboardId ?? activeArtboardId
		},
	})
	const canvasActiveArtboardSelector = silo.selector<
		DesignArtboard | undefined
	>({
		key: "canvasActiveArtboard",
		get: ({ get }) => {
			const canvasDocument = get(canvasDocumentSelector)
			const canvasActiveArtboardId = get(canvasActiveArtboardIdSelector)
			return canvasDocument.artboards.find(
				({ id }) => id === canvasActiveArtboardId,
			)
		},
	})
	const previewByIdSelector = silo.selector<ReadonlyMap<string, DesignObject>>({
		key: "previewById",
		get: ({ get }) => {
			const previewObjects = get(previewObjectsAtom)
			return new Map(previewObjects.map((object) => [object.id, object]))
		},
	})
	const canvasAuthoredObjectsSelector = silo.selector<readonly DesignObject[]>({
		key: "canvasAuthoredObjects",
		get: ({ get }) => {
			const canvasDocument = get(canvasDocumentSelector)
			const previewById = get(previewByIdSelector)
			return canvasDocument.objects.map(
				(object) => previewById.get(object.id) ?? object,
			)
		},
	})
	const canvasCurvatureCombSelector = silo.selector<
		readonly CurvatureCombCell[]
	>({
		key: "canvasCurvatureComb",
		get: ({ get }) => {
			const selection = get(objectSelectionAtom)
			const curvatureCombEnabled = get(curvatureCombEnabledAtom)
			const curvatureCombSize = get(curvatureCombSizeAtom)
			const curvatureCombSide = get(curvatureCombSideAtom)
			const activeArtboard = get(activeArtboardSelector)
			const effectiveHierarchy = get(effectiveHierarchySelector)
			const canvasAuthoredObjects = get(canvasAuthoredObjectsSelector)
			return curvatureCombEnabled
				? createDesignCurvatureComb(
						canvasAuthoredObjects.flatMap((object) => {
							const entry = effectiveHierarchy.byObjectId.get(object.id)
							if (
								!selection.includes(object.id) ||
								entry?.visible !== true ||
								entry.locked ||
								object.geometry.kind === "image" ||
								object.geometry.kind === "text"
							)
								return []
							return [object]
						}),
						{
							gain: curvatureCombSize,
							side: curvatureCombSide,
							referenceUnits: Math.max(
								activeArtboard.width,
								activeArtboard.height,
							),
						},
					)
				: []
		},
	})
	const resolvedCanvasResolutionSelector = silo.selector<
		ReturnType<typeof resolveDesignArtboardLinks>
	>({
		key: "resolvedCanvasResolution",
		get: ({ get }) => {
			const linkResources = get(linkResourcesSelector)
			const canvasDocument = get(canvasDocumentSelector)
			const canvasAuthoredObjects = get(canvasAuthoredObjectsSelector)
			return resolveDesignArtboardLinks(
				{
					...canvasDocument,
					objects: canvasAuthoredObjects,
				},
				linkResources,
			)
		},
	})
	const resolvedCanvasDocumentSelector = silo.selector<DesignDocument>({
		key: "resolvedCanvasDocument",
		get: ({ get }) => {
			const resolvedCanvasResolution = get(resolvedCanvasResolutionSelector)
			return resolvedCanvasResolution.document
		},
	})
	const canvasOutputProjectionSelector = silo.selector<
		ReturnType<typeof projectDesignOutput>
	>({
		key: "canvasOutputProjection",
		get: ({ get }) => {
			const resolvedCanvasDocument = get(resolvedCanvasDocumentSelector)
			return projectDesignOutput(resolvedCanvasDocument)
		},
	})
	const displayedObjectsSelector = silo.selector<readonly DesignObject[]>({
		key: "displayedObjects",
		get: ({ get }) => {
			const canvasOutputProjection = get(canvasOutputProjectionSelector)
			return canvasOutputProjection.objects
		},
	})
	const derivedBlendByObjectIdSelector = silo.selector<
		ReadonlyMap<string, string>
	>({
		key: "derivedBlendByObjectId",
		get: ({ get }) => {
			const canvasOutputProjection = get(canvasOutputProjectionSelector)
			return new Map(
				canvasOutputProjection.entries.flatMap((entry) =>
					entry.source.kind === "blend"
						? [[entry.object.id, entry.source.blendId] as const]
						: [],
				),
			)
		},
	})
	const authoredCanvasObjectIdsSelector = silo.selector<ReadonlySet<string>>({
		key: "authoredCanvasObjectIds",
		get: ({ get }) => {
			const canvasAuthoredObjects = get(canvasAuthoredObjectsSelector)
			return new Set(canvasAuthoredObjects.map(({ id }) => id))
		},
	})
	const previewSwatchSelector = silo.selector<DesignSwatch | undefined>({
		key: "previewSwatch",
		get: ({ get }) => {
			const document = get(documentSelector)
			const authoredAppearance = get(authoredAppearanceSelector)
			return document.swatches.find(
				(swatch) =>
					swatch.id ===
					(authoredAppearance.fill?.swatchId ??
						authoredAppearance.stroke?.swatchId),
			)
		},
	})
	const penPreviewFillSelector = silo.selector<DesignSwatch | undefined>({
		key: "penPreviewFill",
		get: ({ get }) => {
			const document = get(documentSelector)
			const authoredAppearance = get(authoredAppearanceSelector)
			return document.swatches.find(
				(swatch) => swatch.id === authoredAppearance.fill?.swatchId,
			)
		},
	})
	const penPreviewStrokeSelector = silo.selector<DesignSwatch | undefined>({
		key: "penPreviewStroke",
		get: ({ get }) => {
			const document = get(documentSelector)
			const authoredAppearance = get(authoredAppearanceSelector)
			return document.swatches.find(
				(swatch) => swatch.id === authoredAppearance.stroke?.swatchId,
			)
		},
	})
	const penPreviewLayerColorSelector = silo.selector<string>({
		key: "penPreviewLayerColor",
		get: ({ get }) => {
			const activeLayer = get(activeLayerSelector)
			const activeLayerIndex = get(activeLayerIndexSelector)
			return designLayerUiColorCss(activeLayer.uiColor, activeLayerIndex)
		},
	})
	const selectionBoundsSelector = silo.selector<Bounds | null>({
		key: "selectionBounds",
		get: ({ get }) => {
			const tool = get(toolAtom)
			const selectedObjects = get(selectedObjectsSelector)
			const selectedBlend = get(selectedBlendSelector)
			const interactionBoundsForObject = get(interactionBoundsForObjectSelector)
			const copyingPlan = get(copyingPlanSelector)
			const canvasDocument = get(canvasDocumentSelector)
			const previewById = get(previewByIdSelector)
			return tool !== "select" && tool !== "transform" && tool !== "perspective"
				? null
				: selectedBlend !== null
					? designBlendBounds(canvasDocument, selectedBlend)
					: selectedObjects.length > 0
						? designHierarchySelectionBounds(
								canvasDocument,
								copyingPlan === null
									? selectedObjects.map(
											(object) => previewById.get(object.id) ?? object,
										)
									: copyingPlan.selection.flatMap((id) => {
											const object = previewById.get(id)
											return object === undefined ? [] : [object]
										}),
								interactionBoundsForObject,
							)
						: null
		},
	})
	const selectionVisualObjectsSelector = silo.selector<readonly DesignObject[]>(
		{
			key: "selectionVisualObjects",
			get: ({ get }) => {
				const selectedObjects = get(selectedObjectsSelector)
				const selectedBlend = get(selectedBlendSelector)
				const copyingPlan = get(copyingPlanSelector)
				const previewById = get(previewByIdSelector)
				const selectionBounds = get(selectionBoundsSelector)
				return selectionBounds === null || selectedBlend !== null
					? []
					: copyingPlan === null
						? selectedObjects.map(
								(object) => previewById.get(object.id) ?? object,
							)
						: copyingPlan.selection.flatMap((id) => {
								const object = previewById.get(id)
								return object === undefined ? [] : [object]
							})
			},
		},
	)
	const selectionLayerColorsSelector = silo.selector<readonly string[]>({
		key: "selectionLayerColors",
		get: ({ get }) => {
			const layerUiColorForObject = get(layerUiColorForObjectSelector)
			const selectionVisualObjects = get(selectionVisualObjectsSelector)
			return selectionVisualObjects.map(({ id }) => layerUiColorForObject(id))
		},
	})
	const uniqueSelectionLayerColorsSelector = silo.selector<ReadonlySet<string>>(
		{
			key: "uniqueSelectionLayerColors",
			get: ({ get }) => {
				const selectionLayerColors = get(selectionLayerColorsSelector)
				return new Set(selectionLayerColors)
			},
		},
	)
	const selectionStrokeWidthForObjectSelector = silo.selector<
		(objectId: string) => number
	>({
		key: "selectionStrokeWidthForObject",
		get: ({ get }) => {
			const keyObjectId = get(keyObjectIdAtom)
			const worldScale = get(worldScaleSelector)
			return (objectId: string): number =>
				(keyObjectId === objectId ? 3 : 1) / worldScale
		},
	})
	// Every state value the palette commands are built from, gathered so the
	// command list is rebuilt once per change rather than once per reader.
	const paletteCommandInputsSelector =
		silo.selector<DesignPaletteCommandInputs>({
			key: "paletteCommandInputs",
			get: ({ get }) => ({
				document: get(documentSelector),
				tool: get(toolAtom),
				selection: get(objectSelectionAtom),
				linkedArtboards: get(linkedArtboardsAtom),
				directSelection: get(directSelectionAtom),
				appearanceTarget: get(appearanceTargetAtom),
				curvatureCombEnabled: get(curvatureCombEnabledAtom),
				activePathfinder: get(activePathfinderAtom),
				penPoints: get(penPointsAtom),
				activeArtboard: get(activeArtboardSelector),
				currentGroupScope: get(currentGroupScopeSelector),
				activeLayerId: get(activeLayerIdSelector),
				effectivePolicyDocument: get(effectivePolicyDocumentSelector),
				effectiveEditableObjectIds: get(effectiveEditableObjectIdsSelector),
				activeLayer: get(activeLayerSelector),
				curvatureCombDisabledReason: get(curvatureCombDisabledReasonSelector),
				selectedBlend: get(selectedBlendSelector),
				selectedGroup: get(selectedGroupSelector),
				appearanceDisabledReason: get(appearanceDisabledReasonSelector),
				expansionEligibility: get(expansionEligibilitySelector),
				strokeEligibility: get(strokeEligibilitySelector),
				blendEligibility: get(blendEligibilitySelector),
				textToolsDisabledReason: get(textToolsDisabledReasonSelector),
				textExpansionDisabledReason: get(textExpansionDisabledReasonSelector),
				pathCommandPolicyContext: get(pathCommandPolicyContextSelector),
				activeArtboardIndex: get(activeArtboardIndexSelector),
				activeLayerIndex: get(activeLayerIndexSelector),
				selectedGuide: get(selectedGuideSelector),
			}),
		})

	// What the Transform and Object tiles measure: the whole selection in every
	// tool, unlike the canvas selection box.
	const tileSelectionBoundsSelector = silo.selector<Bounds | null>({
		key: "tileSelectionBounds",
		get: ({ get }) => {
			const document = get(documentSelector)
			const selectedBlend = get(selectedBlendSelector)
			return selectedBlend === null
				? designHierarchySelectionBounds(
						document,
						get(selectedObjectsSelector),
						get(interactionBoundsForObjectSelector),
					)
				: designBlendBounds(document, selectedBlend)
		},
	})
	const selectedObjectBoundsSelector = silo.selector<Bounds | null>({
		key: "selectedObjectBounds",
		get: ({ get }) => {
			const selectedObject = get(selectedObjectSelector)
			return selectedObject === null
				? null
				: get(interactionBoundsForObjectSelector)(selectedObject)
		},
	})
	const cornerProfileControlsSelector =
		silo.selector<DesignCornerProfileControls | null>({
			key: "cornerProfileControls",
			get: ({ get }) => {
				const selectedCornerControls = get(selectedCornerControlsSelector)
				return selectedCornerControls.length === 0
					? null
					: {
							count: selectedCornerControls.length,
							profile:
								selectedCornerControls[0]!.point.corner?.profile ??
								("sharp" as const),
							amount: selectedCornerControls[0]!.point.corner?.amount ?? 0,
							amountWarning: get(cornerAmountWarningSelector),
						}
			},
		})

	const canvasObjectIdsSelector = silo.selector<readonly string[]>({
		key: "canvasObjectIds",
		get: ({ get }) => get(displayedObjectsSelector).map(({ id }) => id),
	})
	const canvasObjectByIdSelector = silo.selector<
		ReadonlyMap<string, DesignObject>
	>({
		key: "canvasObjectById",
		get: ({ get }) =>
			new Map(
				get(displayedObjectsSelector).map((object) => [object.id, object]),
			),
	})
	const canvasAuthoredObjectByIdSelector = silo.selector<
		ReadonlyMap<string, DesignObject>
	>({
		key: "canvasAuthoredObjectById",
		get: ({ get }) =>
			new Map(
				get(canvasAuthoredObjectsSelector).map((object) => [object.id, object]),
			),
	})
	// One displayed object and what the scene needs to paint and hit it. The key
	// is the projected object id, which the canvas object component is keyed by.
	const canvasObjectSelectors = silo.selectorFamily<
		DesignCanvasObjectModel | null,
		string
	>({
		key: "canvasObject",
		get:
			(id) =>
			({ get }) => {
				const object = get(canvasObjectByIdSelector).get(id)
				if (object === undefined) return null
				const resolvedCanvasDocument = get(resolvedCanvasDocumentSelector)
				const canvasOutputProjection = get(canvasOutputProjectionSelector)
				const outputEntry = canvasOutputProjection.byObjectId.get(id)
				const linkedObjectId = get(
					resolvedCanvasResolutionSelector,
				).linkObjectIdByProjectedId.get(id)
				const outputLayerIndex =
					outputEntry === undefined
						? -1
						: resolvedCanvasDocument.layers.findIndex(
								(layer) => layer.id === outputEntry.layer.id,
							)
				return {
					object,
					derived: !get(authoredCanvasObjectIdsSelector).has(id),
					linked: linkedObjectId !== undefined,
					interactionObject:
						(linkedObjectId === undefined
							? undefined
							: get(canvasAuthoredObjectByIdSelector).get(linkedObjectId)) ??
						object,
					layerUiColor: designLayerUiColorCss(
						outputEntry?.layer.uiColor,
						outputLayerIndex,
					),
					masks: (outputEntry?.maskGroupIds ?? []).flatMap((groupId) => {
						const clippingPathId = resolvedCanvasDocument.groups.find(
							(group) => group.id === groupId,
						)?.clippingPathId
						const mask = resolvedCanvasDocument.objects.find(
							(candidate) => candidate.id === clippingPathId,
						)
						return mask === undefined ? [] : [mask]
					}),
					derivedBlendId: get(derivedBlendByObjectIdSelector).get(id),
					fill: canvasOutputProjection.swatches.find(
						(candidate) => candidate.id === object.appearance.fill?.swatchId,
					),
					stroke: canvasOutputProjection.swatches.find(
						(candidate) => candidate.id === object.appearance.stroke?.swatchId,
					),
				}
			},
	})

	return {
		states: {
			canvasDimmerPreferenceAtom,
			prefersLightColorSchemeAtom,
			applicationElementAtom,
			canvasImagesAtom,
			toolAtom,
			objectSelectionAtom,
			keyObjectIdAtom,
			alignmentTargetAtom,
			imageResourcesAtom,
			linkedArtboardsAtom,
			selectedBlendIdAtom,
			editingTextIdAtom,
			textSelectionRangeAtom,
			groupScopeAtom,
			selectedLayerIdAtom,
			activeArtboardIdAtom,
			directSelectionAtom,
			moveArtworkWithArtboardAtom,
			previewArtboardDocumentAtom,
			currentAppearanceAtom,
			appearanceTargetAtom,
			selectedSwatchIdAtom,
			paletteOpenAtom,
			hotbarSlotsAtom,
			alternateHotbarSlotsAtom,
			tilingLayoutAtom,
			helpOpenAtom,
			curvatureCombEnabledAtom,
			curvatureCombSizeAtom,
			curvatureCombIntensityAtom,
			curvatureCombSideAtom,
			transformCursorAtom,
			tileCommandRequestAtom,
			tilingStatusAtom,
			statusAtom,
			activePathfinderAtom,
			announcementAtom,
			previewObjectsAtom,
			gesturePreviewAtom,
			perspectiveCageAtom,
			committedPerspectiveCageAtom,
			penPointsAtom,
			penProspectiveSegmentAtom,
			canvasViewportAtom,
			canvasViewAtom,
			activeSnapGuidesAtom,
			snapSettingsAtom,
			selectedGuideIdAtom,
			guidesVisibleAtom,
			guidePreviewAtom,
			guidePlotAtom,
			textFontResourcesAtom,
			availableTextFontsAtom,
			activeTextFontIdAtom,
			textFontRevisionAtom,
			sourceProjectIdAtom,
			moveCopyPlanAtom,
			creatingArtboardIdAtom,
			panningAtom,
			canvasDimmerSelector,
			dimmerTokensSelector,
			linkedArtboardRevisionKeySelector,
			linkResourcesSelector,
			linkedResolutionSelector,
			exportableDocumentSelector,
			runtimeImageResourcesSelector,
			uiLayoutSelector,
			runtimeTextFontResourcesSelector,
			pdfDownloadManagerSelector,
			svgDownloadManagerSelector,
			activeArtboardSelector,
			currentGroupScopeSelector,
			activeLayerIdSelector,
			activeHierarchyScopeSelector,
			effectiveHierarchySelector,
			effectivePolicyDocumentSelector,
			effectiveEditableObjectIdsSelector,
			activeLayerSelector,
			activeLayerUnavailableReasonSelector,
			activeLayerPasteUnavailableReasonSelector,
			selectedUnitSelector,
			selectedObjectsSelector,
			retainedPerspectiveCageSelector,
			curvatureCombObjectsSelector,
			curvatureCombDisabledReasonSelector,
			cornerControlsForObjectSelector,
			directCornerControlsSelector,
			objectCornerControlsSelector,
			selectedCornerControlsSelector,
			cornerResolutionByTargetSelector,
			clampedCornerControlsSelector,
			minimumAppliedCornerAmountSelector,
			cornerAmountWarningSelector,
			selectedUnavailableEntrySelector,
			selectedInheritedUnavailableEntrySelector,
			selectedBlendSelector,
			selectedBlendUnavailableEntrySelector,
			selectedObjectSelector,
			selectedObjectEffectiveEntrySelector,
			editingTextObjectSelector,
			editingTextLayoutSelector,
			selectedGroupSelector,
			selectedLockedObjectSelector,
			selectionArrangementUnitCountSelector,
			selectionTransformDisabledReasonSelector,
			perspectiveEligibilitySelector,
			selectionDescriptionSelector,
			selectionAnnouncementSelector,
			authoredAppearanceSelector,
			fallbackSwatchIdSelector,
			appearanceSummarySelector,
			appearanceDisabledReasonSelector,
			strokePropertiesDisabledReasonSelector,
			selectedSwatchSelector,
			expansionEligibilitySelector,
			strokeEligibilitySelector,
			blendEligibilitySelector,
			blendDiagnosticsSelector,
			selectedTextObjectSelector,
			selectedTextEffectiveEntrySelector,
			textToolsDisabledReasonSelector,
			activeTextFontSelector,
			selectedTextLayoutSelector,
			interactionBoundsForObjectSelector,
			selectedTextEstimateSelector,
			textOversetSelector,
			textExpansionDisabledReasonSelector,
			pathCommandContextSelector,
			pathCommandPolicyContextSelector,
			baseScaleSelector,
			viewOptionsSelector,
			worldScaleSelector,
			visibleDocumentBoundsSelector,
			horizontalRulerTicksSelector,
			verticalRulerTicksSelector,
			areaTextConversionDisabledReasonSelector,
			activeArtboardIndexSelector,
			activeLayerIndexSelector,
			selectedGuideSelector,
			copyingPlanSelector,
			canvasDocumentSelector,
			layerUiColorForObjectSelector,
			canvasActiveArtboardIdSelector,
			canvasActiveArtboardSelector,
			previewByIdSelector,
			canvasAuthoredObjectsSelector,
			canvasCurvatureCombSelector,
			resolvedCanvasResolutionSelector,
			resolvedCanvasDocumentSelector,
			canvasOutputProjectionSelector,
			displayedObjectsSelector,
			derivedBlendByObjectIdSelector,
			authoredCanvasObjectIdsSelector,
			previewSwatchSelector,
			penPreviewFillSelector,
			penPreviewStrokeSelector,
			penPreviewLayerColorSelector,
			selectionBoundsSelector,
			selectionVisualObjectsSelector,
			selectionLayerColorsSelector,
			uniqueSelectionLayerColorsSelector,
			selectionStrokeWidthForObjectSelector,
			paletteCommandInputsSelector,
			tileSelectionBoundsSelector,
			selectedObjectBoundsSelector,
			cornerProfileControlsSelector,
			canvasObjectIdsSelector,
			canvasObjectSelectors,
		},
		actions: {
			setCanvasDimmerPreference: writer(canvasDimmerPreferenceAtom),
			setPrefersLightColorScheme: writer(prefersLightColorSchemeAtom),
			setApplicationElement: writer(applicationElementAtom),
			setCanvasImages: writer(canvasImagesAtom),
			setTool: writer(toolAtom),
			setSelection: writer(objectSelectionAtom),
			setKeyObjectId: writer(keyObjectIdAtom),
			setAlignmentTargetState: writer(alignmentTargetAtom),
			setImageResources: writer(imageResourcesAtom),
			setLinkedArtboards: writer(linkedArtboardsAtom),
			setSelectedBlendId: writer(selectedBlendIdAtom),
			setEditingTextId: writer(editingTextIdAtom),
			setTextSelectionRange: writer(textSelectionRangeAtom),
			setGroupScope: writer(groupScopeAtom),
			setSelectedLayerId: writer(selectedLayerIdAtom),
			setActiveArtboardId: writer(activeArtboardIdAtom),
			setDirectSelection: writer(directSelectionAtom),
			setMoveArtworkWithArtboardState: writer(moveArtworkWithArtboardAtom),
			setPreviewArtboardDocument: writer(previewArtboardDocumentAtom),
			setCurrentAppearance: writer(currentAppearanceAtom),
			setAppearanceTarget: writer(appearanceTargetAtom),
			setSelectedSwatchId: writer(selectedSwatchIdAtom),
			setPaletteOpen: writer(paletteOpenAtom),
			setHotbarSlots: writer(hotbarSlotsAtom),
			setAlternateHotbarSlots: writer(alternateHotbarSlotsAtom),
			setTilingLayout: writer(tilingLayoutAtom),
			setHelpOpen: writer(helpOpenAtom),
			setCurvatureCombEnabled: writer(curvatureCombEnabledAtom),
			setCurvatureCombSize: writer(curvatureCombSizeAtom),
			setCurvatureCombIntensity: writer(curvatureCombIntensityAtom),
			setCurvatureCombSide: writer(curvatureCombSideAtom),
			setTransformCursor: writer(transformCursorAtom),
			setTileCommandRequest: writer(tileCommandRequestAtom),
			setTilingStatus: writer(tilingStatusAtom),
			setStatus: writer(statusAtom),
			setActivePathfinder: writer(activePathfinderAtom),
			setAnnouncement: writer(announcementAtom),
			setPreviewObjects: writer(previewObjectsAtom),
			setGesturePreview: writer(gesturePreviewAtom),
			setPerspectiveCage: writer(perspectiveCageAtom),
			setCommittedPerspectiveCage: writer(committedPerspectiveCageAtom),
			setPenPoints: writer(penPointsAtom),
			setPenProspectiveSegment: writer(penProspectiveSegmentAtom),
			setCanvasViewport: writer(canvasViewportAtom),
			setCanvasView: writer(canvasViewAtom),
			setActiveSnapGuides: writer(activeSnapGuidesAtom),
			setSnapSettings: writer(snapSettingsAtom),
			setSelectedGuideId: writer(selectedGuideIdAtom),
			setGuidesVisible: writer(guidesVisibleAtom),
			setGuidePreview: writer(guidePreviewAtom),
			setGuidePlot: writer(guidePlotAtom),
			setTextFontResources: writer(textFontResourcesAtom),
			setAvailableTextFonts: writer(availableTextFontsAtom),
			setActiveTextFontId: writer(activeTextFontIdAtom),
			setTextFontRevision: writer(textFontRevisionAtom),
			setMoveCopyPlan: writer(moveCopyPlanAtom),
			setCreatingArtboardId: writer(creatingArtboardIdAtom),
			setPanning: writer(panningAtom),
		},
	}
}
