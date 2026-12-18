import {
	createFontEditorState,
	componentTransform,
	transformPoint,
	createKerningResolver,
	kerningAtLocation,
	kerningPairKey,
	normalizeEditorLocation,
	propagateAnchors,
	type AxisId,
	type ContourId,
	type EditorFontSource,
	type EditorGlyphSource,
	type EditorKerningSide,
	type KerningResolver,
	type FontLoadCoWrite,
	type EditorLayerNode,
	type EditorLocationSource,
	type GlyphCompatibility,
	type GlyphId,
	type InstanceId,
	type MasterId,
	type RuleId,
} from "@create-font/states"
import type { RegularAtomToken } from "atom.io"

import { makeDemoFont } from "./demo-font.ts"
import type { EditorFeatureLayout } from "./browser-api.ts"
import type { CanvasView } from "./canvas-view.ts"
import type { CurvatureSide } from "./curvature-comb.ts"
import { createFontFaviconPreview } from "./document-metadata.ts"
import { createGlyphPreview, type GlyphPreview } from "./glyph-preview.ts"
import {
	prepareFeatureLayout,
	shapePreviewLine,
	type PreparedFeatureLayout,
	type PreviewCluster,
} from "./preview-shaping.ts"
import { createLiveFontCompiler } from "./live-font-compilation.ts"
import { faceSlant } from "./slant-guides.ts"
import {
	contoursToPath,
	resolveVariableGlyph,
	type ResolvedGlyph,
} from "./geometry.ts"
import type { EditorSelectionTarget } from "./outline-selection.ts"
import type { TextareaSelectionRange } from "./textarea-selection.ts"
import { isRoute, type Pathname, type Route, routeName } from "./routing.ts"
import {
	COMPATIBILITY_GHOST_OFFSET,
	DEFAULT_VISUAL_DEBUG_STATE,
	toggleVisualDebug,
	type CompatibilityGhostOffset,
	type VisualDebugState,
	type VisualDebugToggleId,
} from "./visual-debug.ts"

export interface EditorCanvasLayer {
	readonly masterId: MasterId
	readonly glyphId: GlyphId
	readonly contours: readonly EditorCanvasContour[]
	readonly advanceWidth: number
	readonly leftSideBearing: number
	readonly xMin: number
	readonly xMax: number
	readonly outlineWidth: number
	readonly rightSideBearing: number
}

/**
 * An anchor shown on the canvas. `propagated` anchors come from components,
 * as Glyphs propagates them on export, and are not stored in the layer.
 */
export interface EditorCanvasAnchor {
	readonly name: string
	readonly x: number
	readonly y: number
	readonly propagated: boolean
}

export interface EditorCanvasContour {
	readonly id: ContourId
	readonly closed: boolean
	readonly nodes: readonly EditorLayerNode[]
	/** Raw layer vectors used by state when deriving one-sided tangent bounds. */
	readonly tangentNodes?: readonly EditorLayerNode[]
}

export interface PreviewRunGlyph {
	readonly kind: "glyph"
	readonly character: string
	readonly textStart: number
	readonly textEnd: number
	readonly glyphId: GlyphId
	/** Horizontal adjustment applied before this glyph. */
	readonly kerningBefore?: number
	readonly glyph: ResolvedGlyph | null
	/** Authoring geometry used when open contours prevent compiled preview. */
	readonly sourcePreview: GlyphPreview | null
}

interface PreviewRunLineBreak {
	readonly kind: "line-break"
	readonly textStart: number
	readonly textEnd: number
}

export type PreviewRunItem = PreviewRunGlyph | PreviewRunLineBreak
export type EditorToolId =
	| "select"
	| "pen"
	| "rect"
	| "ellipse"
	| "knife"
	| "rule"
	| "transform"

export interface EditorValidationStatus {
	readonly ok: boolean
	readonly issueCount: number
}

type EditorUiTransition =
	| Readonly<{ kind: "select-glyph"; glyphId: GlyphId }>
	| Readonly<{
			kind: "review-glyph"
			glyphId: GlyphId
			character?: string
	  }>
	| Readonly<{
			kind: "enter-glyph-edit"
			glyphId: GlyphId
			textStart: number
	  }>
	| Readonly<{ kind: "exit-glyph-edit" }>
	| Readonly<{ kind: "select-tool"; tool: EditorToolId }>
	| Readonly<{ kind: "select-added-glyph"; glyphId: GlyphId }>

type MasterSelection = Readonly<{
	masterId: MasterId
	comparisonMasterId: MasterId
	previewCoordinates: Readonly<Record<string, number | null>>
}>

function loadCoWrite<Value>(
	atom: RegularAtomToken<Value>,
	value: Value extends PromiseLike<unknown> ? never : Value,
): FontLoadCoWrite<Value> {
	return { atom, value }
}

function validationStatus(
	compilation: ReturnType<
		ReturnType<typeof createFontEditorState>["read"]["compilation"]
	>,
): EditorValidationStatus {
	const issueCount = compilation.ok
		? compilation.projectionWarnings.length +
			compilation.ingestionWarnings.length
		: compilation.stage === "projection-failed"
			? compilation.projectionErrors.length +
				compilation.projectionWarnings.length
			: compilation.projectionWarnings.length +
				compilation.ingestionErrors.length +
				compilation.ingestionWarnings.length
	return Object.freeze({ ok: compilation.ok, issueCount })
}

export function createEditorWorkspace(
	source: EditorFontSource = makeDemoFont(),
	initialValidation?: EditorValidationStatus,
	initialFeatureLayout?: EditorFeatureLayout,
) {
	const font = createFontEditorState({ key: "create-font/editor/font" })
	font.actions.load(source)
	const document = font.read.editorSource()
	if (document === null)
		throw new TypeError("The editor document did not load.")
	const firstGlyph = document.glyphs[0]?.id
	const firstMaster = document.masters[0]?.id
	if (firstGlyph === undefined || firstMaster === undefined) {
		throw new TypeError(
			"The editor requires at least one glyph and one master.",
		)
	}
	const selectedGlyphIdAtom = font.silo.atom<GlyphId | null>({
		key: "selectedGlyphId",
		default: null,
	})
	const activeMasterIdAtom = font.silo.atom<MasterId>({
		key: "activeMasterId",
		default: document.defaultMasterId,
	})
	const comparisonMasterIdAtom = font.silo.atom<MasterId>({
		key: "comparisonMasterId",
		default:
			document.masters.find((master) => master.id !== document.defaultMasterId)
				?.id ?? document.defaultMasterId,
	})
	const selectionAtom = font.silo.atom<readonly EditorSelectionTarget[]>({
		key: "selection",
		default: Object.freeze([]),
	})
	const previewTextAtom = font.silo.atom<string>({
		key: "previewText",
		default: "AHO\nnon",
	})
	const previewFeatureLayoutAtom = font.silo.atom<PreparedFeatureLayout | null>(
		{
			key: "previewFeatureLayout",
			default:
				initialFeatureLayout === undefined
					? null
					: prepareFeatureLayout(initialFeatureLayout),
		},
	)
	const fontFeaturesEnabledAtom = font.silo.atom<boolean>({
		key: "fontFeaturesEnabled",
		default: true,
	})
	font.actions.setFeatureLayout(
		initialFeatureLayout === undefined
			? null
			: {
					glyphIds: initialFeatureLayout.glyphIds as readonly GlyphId[],
					layout: initialFeatureLayout.layout,
				},
	)
	const caretIndexAtom = font.silo.atom<number>({
		key: "caretIndex",
		default: 0,
	})
	const textSelectionCollapsedAtom = font.silo.atom<boolean>({
		key: "textSelectionCollapsed",
		default: true,
	})
	const textSelectionRangeAtom = font.silo.atom<TextareaSelectionRange>({
		key: "textSelectionRange",
		default: Object.freeze({
			selectionStart: 0,
			selectionEnd: 0,
			selectionDirection: "none",
		}),
	})
	const editingTextIndexAtom = font.silo.atom<number | null>({
		key: "editingTextIndex",
		default: null,
	})
	const activeToolAtom = font.silo.atom<EditorToolId>({
		key: "activeTool",
		default: "select",
	})
	const previewCoordinateAtoms = font.silo.atomFamily<number | null, AxisId>({
		key: "previewCoordinate",
		default: (axisId) =>
			document.axes.find((axis) => axis.id === axisId)?.default ?? null,
	})
	const showNodesAtom = font.silo.atom<boolean>({
		key: "showNodes",
		default: true,
	})
	const showMeasuresAtom = font.silo.atom<boolean>({
		key: "showMeasures",
		default: true,
	})
	const showCurvatureAtom = font.silo.atom<boolean>({
		key: "showCurvature",
		default: false,
	})
	const curvatureGainAtom = font.silo.atom<number>({
		key: "curvatureGain",
		default: 1,
	})
	const curvatureOpacityAtom = font.silo.atom<number>({
		key: "curvatureOpacity",
		default: 0.7,
	})
	const curvatureSideAtom = font.silo.atom<CurvatureSide>({
		key: "curvatureSide",
		default: "outside",
	})
	const selectedRuleIdsAtom = font.silo.atom<readonly RuleId[]>({
		key: "selectedRuleIds",
		default: Object.freeze([]),
	})
	const constrainProportionsAtom = font.silo.atom<boolean>({
		key: "constrainProportions",
		default: false,
	})
	const canvasViewAtom = font.silo.atom<CanvasView>({
		key: "canvasView",
		default: { x: 72, y: 72, zoom: 1 },
	})
	const canvasViewportAtom = font.silo.atom<
		Readonly<{ width: number; height: number }>
	>({
		key: "canvasViewport",
		default: { width: 0, height: 0 },
	})
	const pixelPpemAtom = font.silo.atom<number>({
		key: "pixelPpem",
		default: 12,
	})
	const pixelOffsetAtom = font.silo.atom<number>({
		key: "pixelOffset",
		default: 0,
	})
	const visualDebugAtom = font.silo.atom<VisualDebugState>({
		key: "visualDebug",
		default: DEFAULT_VISUAL_DEBUG_STATE,
	})
	const compatibilityGhostOffsetAtom = font.silo.atom<CompatibilityGhostOffset>(
		{
			key: "compatibilityGhostOffset",
			default: COMPATIBILITY_GHOST_OFFSET,
		},
	)
	const validationAtom = font.silo.atom<EditorValidationStatus>({
		key: "validation",
		default: initialValidation ?? validationStatus(font.read.compilation()),
	})
	const liveFontCompiler = createLiveFontCompiler({
		silo: font.silo,
		documentRevision: font.atoms.documentRevision,
		compilation: font.read.livePreviewCompilation,
	})
	const pathnameAtom = font.silo.atom<string>({
		key: "pathname",
		default: typeof window === "undefined" ? "/" : window.location.pathname,
	})
	const routeSelector = font.silo.selector<Route | 404>({
		key: "route",
		get: ({ get }) => {
			const path = get(pathnameAtom).split(`/`).slice(1).filter(Boolean)
			return isRoute(path) ? path : 404
		},
	})
	const routeNameSelector = font.silo.selector<
		"canvas" | "glyphs" | "info" | "not-found"
	>({
		key: "routeName",
		get: ({ get }) => {
			const route = get(routeSelector)
			return route === 404 ? "not-found" : routeName(route)
		},
	})
	const setLocationTransaction = font.silo.transaction<
		(previewCoordinates: Readonly<Record<string, number | null>>) => void
	>({
		key: "setLocation",
		do: ({ set }, previewCoordinates) => {
			for (const [axisId, value] of Object.entries(previewCoordinates)) {
				set(previewCoordinateAtoms, axisId as AxisId, value)
			}
		},
	})
	const selectMasterTransaction = font.silo.transaction<
		(selection: MasterSelection) => void
	>({
		key: "selectMaster",
		do: ({ set }, selection) => {
			set(activeMasterIdAtom, selection.masterId)
			set(comparisonMasterIdAtom, selection.comparisonMasterId)
			set(selectionAtom, Object.freeze([]))
			for (const [axisId, value] of Object.entries(
				selection.previewCoordinates,
			)) {
				set(previewCoordinateAtoms, axisId as AxisId, value)
			}
		},
	})
	const transitionEditorUiTransaction = font.silo.transaction<
		(transition: EditorUiTransition) => void
	>({
		key: "transitionEditorUi",
		do: ({ set }, transition) => {
			switch (transition.kind) {
				case "select-glyph":
					set(selectedGlyphIdAtom, transition.glyphId)
					set(selectionAtom, Object.freeze([]))
					set(selectedRuleIdsAtom, Object.freeze([]))
					set(editingTextIndexAtom, null)
					set(activeToolAtom, "select")
					return
				case "review-glyph":
					set(selectedGlyphIdAtom, transition.glyphId)
					set(selectionAtom, Object.freeze([]))
					set(selectedRuleIdsAtom, Object.freeze([]))
					set(activeToolAtom, "select")
					if (transition.character === undefined) {
						set(editingTextIndexAtom, null)
					} else {
						set(previewTextAtom, transition.character)
						set(caretIndexAtom, 0)
						set(editingTextIndexAtom, 0)
					}
					set(pathnameAtom, "/")
					return
				case "enter-glyph-edit":
					set(selectedGlyphIdAtom, transition.glyphId)
					set(editingTextIndexAtom, transition.textStart)
					set(selectionAtom, Object.freeze([]))
					set(selectedRuleIdsAtom, Object.freeze([]))
					set(activeToolAtom, "select")
					return
				case "exit-glyph-edit":
					set(editingTextIndexAtom, null)
					set(selectionAtom, Object.freeze([]))
					set(selectedRuleIdsAtom, Object.freeze([]))
					set(activeToolAtom, "select")
					return
				case "select-tool":
					set(activeToolAtom, transition.tool)
					if (transition.tool !== "select" && transition.tool !== "rule") {
						set(selectedRuleIdsAtom, Object.freeze([]))
					}
					return
				case "select-added-glyph":
					set(selectedGlyphIdAtom, transition.glyphId)
					set(editingTextIndexAtom, null)
					set(selectionAtom, Object.freeze([]))
					set(activeToolAtom, "select")
			}
		},
	})
	const runSetLocation = font.silo.runTransaction(setLocationTransaction)
	const runSelectMaster = font.silo.runTransaction(selectMasterTransaction)
	const runEditorUiTransition = font.silo.runTransaction(
		transitionEditorUiTransaction,
	)
	const previewLocationSelector = font.silo.selector<
		Readonly<Record<string, number>>
	>({
		key: "previewLocation",
		get: ({ get }) => {
			const axes = get(font.atoms.axisIds).flatMap((axisId) => {
				const axis = get(font.atoms.axis, axisId)
				return axis === null ? [] : [{ id: axisId, ...axis }]
			})
			return Object.freeze(
				Object.fromEntries(
					axes.map((axis) => [
						axis.id,
						get(previewCoordinateAtoms, axis.id) ?? axis.default,
					]),
				),
			)
		},
	})

	let previewRunCache:
		| Readonly<{
				signature: readonly unknown[]
				value: readonly PreviewRunItem[]
		  }>
		| undefined
	const previewRunSelector = font.silo.selector<readonly PreviewRunItem[]>({
		key: "previewRun",
		get: ({ get }) => {
			// Font mutations are revisioned. Keep the subscribed selector's reactive
			// edge shallow, then read the already memoized document projections
			// directly. Tracking every point/handle selector makes atom.io retrace the
			// entire glyph graph for each atom created by a Pen transaction.
			get(font.atoms.documentRevision)
			const activeMasterId = get(activeMasterIdAtom)
			const metrics = font.silo.getState(font.atoms.metrics) ?? document.metrics
			const unitsPerEm = metrics.unitsPerEm
			const axisIds = font.silo.getState(font.atoms.axisIds)
			const axisSources = axisIds.map((axisId) =>
				font.silo.getState(font.atoms.axis, axisId),
			)
			const axes = axisIds.flatMap((axisId, index) => {
				const axis = axisSources[index]
				if (axis === null) return []
				if (axis === undefined) return []
				return [
					{
						id: axisId,
						tag: axis.tag,
						name: axis.name,
						min: axis.min,
						default: axis.default,
						max: axis.max,
						...(axis.hidden ? { hidden: true } : {}),
						...(axis.map === null ? {} : { map: axis.map }),
						...(axis.userMap === null ? {} : { userMap: axis.userMap }),
					},
				]
			})
			const location = get(previewLocationSelector)
			const previewText = get(previewTextAtom)
			const characters = [...previewText]
			const codePoints = new Set(
				characters.flatMap((character) => {
					const codePoint = character.codePointAt(0)
					return codePoint === undefined ? [] : [codePoint]
				}),
			)
			const byCodePoint = new Map(
				[...codePoints].flatMap((codePoint) => {
					const glyphId = font.silo.getState(font.atoms.cmapGlyph, codePoint)
					return glyphId === null ? [] : [[codePoint, glyphId] as const]
				}),
			)
			const glyphIds = font.silo.getState(font.atoms.glyphIds)
			const glyphMetadata = glyphIds.map((glyphId) =>
				font.silo.getState(font.atoms.glyph, glyphId),
			)
			const fallback = glyphIds.find(
				(_glyphId, index) => glyphMetadata[index]?.name === ".notdef",
			)
			const firstExported = glyphIds.find(
				(_glyphId, index) => glyphMetadata[index]?.export,
			)
			const fallbackId = fallback ?? firstExported
			if (fallbackId === undefined) return []
			const kerningPairs = font.silo.getState(font.atoms.kerning)
			let kerning: KerningResolver | undefined
			const kerningResolver = () =>
				(kerning ??= createKerningResolver(
					glyphIds.map((id, index) => {
						const kerningGroups = glyphMetadata[index]?.kerningGroups
						return kerningGroups == null ? { id } : { id, kerningGroups }
					}),
					kerningPairs,
				))
			const kerningModel = font.silo.getState(font.selectors.variationModel)
			const kerningLocation = normalizeEditorLocation(axes, location)
			const kerningMasterId = font.silo.getState(font.atoms.defaultMasterId)
			const kerningBetween = (left: GlyphId, right: GlyphId): number =>
				kerningMasterId === null || kerningPairs.length === 0
					? 0
					: kerningAtLocation(
							kerningResolver(),
							left,
							right,
							kerningMasterId,
							kerningModel.ok ? kerningModel.value : undefined,
							kerningLocation.ok ? kerningLocation.value : {},
						)
			const fontFeaturesEnabled = get(fontFeaturesEnabledAtom)
			const readGlyphSource = (glyphId: GlyphId) =>
				font.silo.getState(font.selectors.glyphSource, glyphId)
			const readEditorGlyph = (glyphId: GlyphId) =>
				font.silo.getState(font.selectors.editorGlyphSource, glyphId)
			const glyphSourceById = new Map<
				GlyphId,
				ReturnType<typeof readGlyphSource>
			>()
			const editorGlyphById = new Map<
				GlyphId,
				ReturnType<typeof readEditorGlyph>
			>()
			// Shape each line, as a text field would, before reading glyphs.
			const featureLayout = fontFeaturesEnabled
				? get(previewFeatureLayoutAtom)
				: null
			const lines: (readonly PreviewCluster[])[] = []
			const lineBreaks: { textStart: number; textEnd: number }[] = []
			let line: PreviewCluster[] = []
			let textOffset = 0
			for (const character of characters) {
				const textStart = textOffset
				textOffset += character.length
				if (character === "\n") {
					lines.push(shapePreviewLine(previewText, line, featureLayout))
					lineBreaks.push({ textStart, textEnd: textOffset })
					line = []
					continue
				}
				const codePoint = character.codePointAt(0)
				line.push({
					glyphId:
						codePoint === undefined
							? fallbackId
							: (byCodePoint.get(codePoint) ?? fallbackId),
					textStart,
					textEnd: textOffset,
				})
			}
			lines.push(shapePreviewLine(previewText, line, featureLayout))
			for (const cluster of lines.flat()) {
				if (glyphSourceById.has(cluster.glyphId)) continue
				glyphSourceById.set(cluster.glyphId, readGlyphSource(cluster.glyphId))
				editorGlyphById.set(cluster.glyphId, readEditorGlyph(cluster.glyphId))
			}
			const signature = [
				activeMasterId,
				metrics,
				axisIds,
				...axisSources,
				location,
				previewText,
				...[...byCodePoint].flat(),
				glyphIds,
				...glyphMetadata,
				kerningPairs,
				kerningModel,
				kerningMasterId,
				fontFeaturesEnabled,
				featureLayout,
				...[...glyphSourceById].flat(),
				...[...editorGlyphById].flat(),
			]
			if (
				previewRunCache !== undefined &&
				signature.length === previewRunCache.signature.length &&
				signature.every((value, index) =>
					Object.is(value, previewRunCache?.signature[index]),
				)
			) {
				return previewRunCache.value
			}
			const run: PreviewRunItem[] = []
			for (const [lineIndex, shapedLine] of lines.entries()) {
				let previousGlyphId: GlyphId | null = null
				for (const { glyphId, textStart, textEnd } of shapedLine) {
					const result = glyphSourceById.get(glyphId)
					const editorGlyph = editorGlyphById.get(glyphId)
					run.push({
						kind: "glyph",
						character: previewText.slice(textStart, textEnd),
						textStart,
						textEnd,
						glyphId,
						kerningBefore:
							previousGlyphId === null
								? 0
								: kerningBetween(previousGlyphId, glyphId),
						glyph: result?.ok
							? resolveVariableGlyph(glyphId, result.value, axes, location)
							: null,
						sourcePreview:
							editorGlyph === null || editorGlyph === undefined
								? null
								: createGlyphPreview(
										editorGlyph,
										activeMasterId,
										metrics,
										unitsPerEm,
									),
					})
					previousGlyphId = glyphId
				}
				const lineBreak = lineBreaks[lineIndex]
				if (lineBreak !== undefined)
					run.push({ kind: "line-break", ...lineBreak })
			}
			const value = Object.freeze(run)
			previewRunCache = Object.freeze({ signature, value })
			return value
		},
	})
	const activeGlyphIdSelector = font.silo.selector<GlyphId | null>({
		key: "activeGlyphId",
		get: ({ get }) => {
			if (get(editingTextIndexAtom) !== null) return get(selectedGlyphIdAtom)
			if (get(routeNameSelector) !== "canvas") return get(selectedGlyphIdAtom)
			const caretIndex = get(caretIndexAtom)
			// Glyph geometry changes can invalidate the preview projection without
			// changing which glyph contains the caret. Subscribe only to inputs that
			// can change run membership, then read the cached projection directly.
			for (const character of get(previewTextAtom)) {
				const codePoint = character.codePointAt(0)
				if (codePoint !== undefined) get(font.atoms.cmapGlyph, codePoint)
			}
			for (const glyphId of get(font.atoms.glyphIds)) {
				const glyph = get(font.atoms.glyph, glyphId)
				if (glyph?.name === ".notdef") break
			}
			get(fontFeaturesEnabledAtom)
			get(previewFeatureLayoutAtom)
			const previewRun = font.silo.getState(previewRunSelector)
			const containingGlyph = previewRun.find(
				(item): item is PreviewRunGlyph =>
					item.kind === "glyph" &&
					item.textStart <= caretIndex &&
					caretIndex < item.textEnd,
			)
			if (containingGlyph !== undefined) return containingGlyph.glyphId
			const nextGlyph = previewRun.find(
				(item): item is PreviewRunGlyph =>
					item.kind === "glyph" && item.textStart >= caretIndex,
			)
			return nextGlyph?.glyphId ?? null
		},
	})
	const activeGlyphSourceSelector =
		font.silo.selector<EditorGlyphSource | null>({
			key: "activeGlyphSource",
			get: ({ get }) => {
				const glyphId = get(activeGlyphIdSelector)
				return glyphId === null
					? null
					: get(font.selectors.editorGlyphSource, glyphId)
			},
		})
	const activeGlyphCompatibilitySelector =
		font.silo.selector<GlyphCompatibility | null>({
			key: "activeGlyphCompatibility",
			get: ({ get }) => {
				const glyphId = get(activeGlyphIdSelector)
				if (glyphId === null) return null
				return get(font.selectors.glyphCompatibility, [
					get(comparisonMasterIdAtom),
					get(activeMasterIdAtom),
					glyphId,
				])
			},
		})
	const activeKerningPairSelector = font.silo.selector<Readonly<{
		left: GlyphId
		right: GlyphId
		/** The kerning at the active master; null when no pair applies. */
		value: number | null
		/**
		 * The pair that edits change: the one that applies, or else the most
		 * general one these glyphs' kerning groups allow.
		 */
		sides: readonly [EditorKerningSide, EditorKerningSide]
		/** Whether `sides` is a pair that applies now. */
		explicit: boolean
	}> | null>({
		key: "activeKerningPair",
		get: ({ get }) => {
			if (get(editingTextIndexAtom) !== null) return null
			if (!get(textSelectionCollapsedAtom)) return null
			const caret = get(caretIndexAtom)
			const glyphs = get(previewRunSelector).filter(
				(item): item is PreviewRunGlyph => item.kind === "glyph",
			)
			const left = glyphs.find((item) => item.textEnd === caret)
			const right = glyphs.find((item) => item.textStart === caret)
			if (left === undefined || right === undefined) return null
			get(font.atoms.documentRevision)
			const groupsOf = (id: GlyphId) => {
				const kerningGroups = font.silo.getState(
					font.atoms.glyph,
					id,
				)?.kerningGroups
				return kerningGroups == null ? { id } : { id, kerningGroups }
			}
			const resolver = createKerningResolver(
				[groupsOf(left.glyphId), groupsOf(right.glyphId)],
				get(font.atoms.kerning),
			)
			const match = resolver.match(
				left.glyphId,
				right.glyphId,
				get(activeMasterIdAtom),
			)
			return Object.freeze({
				left: left.glyphId,
				right: right.glyphId,
				value: match?.value ?? null,
				sides: Object.freeze(
					match === null
						? resolver.sides(left.glyphId, right.glyphId).at(-1)!
						: ([match.pair.left, match.pair.right] as const),
				),
				explicit: match !== null,
			})
		},
	})
	let activeLayerCache:
		| Readonly<{
				glyph: unknown
				masterId: MasterId
				value: EditorCanvasLayer
		  }>
		| undefined
	const activeAnchorsSelector = font.silo.selector<
		readonly EditorCanvasAnchor[]
	>({
		key: "activeAnchors",
		get: ({ get }) => {
			const glyphId = get(activeGlyphIdSelector)
			if (glyphId === null) return []
			const masterId = get(activeMasterIdAtom)
			const source = get(font.selectors.editorSource)
			if (source === null) return []
			const own = new Map(
				(
					source.glyphs
						.find((glyph) => glyph.id === glyphId)
						?.layers.find((layer) => layer.masterId === masterId)?.anchors ?? []
				).map((anchor) => [anchor.name, anchor]),
			)
			const anchors = propagateAnchors(source, masterId, [glyphId]).get(glyphId)
			return [...(anchors ?? [])]
				.map(([name, point]) => ({
					name,
					x: point.x,
					y: point.y,
					propagated: !own.has(name),
				}))
				.sort((left, right) => left.name.localeCompare(right.name))
		},
	})
	const faceSlantSelector = font.silo.selector<number>({
		key: "faceSlant",
		get: ({ get }) =>
			faceSlant(
				get(font.atoms.style)?.italicAngle ?? 0,
				get(font.selectors.editorAxesSource) ?? [],
				get(font.selectors.editorMasterSource, get(activeMasterIdAtom)),
			),
	})
	// The editable contours omit components. Draw them read-only in the guide
	// overlay using the same master and transforms as the compiled glyph.
	const slantComponentsSelector = font.silo.selector<
		readonly {
			readonly id: string
			readonly path: string
			readonly points: readonly { readonly x: number; readonly y: number }[]
		}[]
	>({
		key: "slantComponents",
		get: ({ get }) => {
			if (!get(visualDebugAtom)["slant-guides"]) return []
			const masterId = get(activeMasterIdAtom)
			const layer = get(activeGlyphSourceSelector)?.layers.find(
				(layer) => layer.masterId === masterId,
			)
			return (layer?.components ?? []).flatMap((component) => {
				const result = get(font.selectors.glyphLayer, [
					masterId,
					component.glyphId,
				])
				if (!result.ok) return []
				const transform = componentTransform(component)
				const contours = result.value.contours.map((contour) =>
					contour.map((point) => ({
						...transformPoint(transform, point),
						onCurve: point.onCurve,
					})),
				)
				return [
					{
						id: component.id,
						path: contoursToPath(contours),
						points: contours.flat().filter((point) => point.onCurve),
					},
				]
			})
		},
	})
	const activeLayerSelector = font.silo.selector<EditorCanvasLayer | null>({
		key: "activeLayer",
		get: ({ get }) => {
			get(font.atoms.documentRevision)
			const masterId = get(activeMasterIdAtom)
			const glyphId = get(activeGlyphIdSelector)
			if (glyphId === null) return null
			const editorGlyph = font.silo.getState(
				font.selectors.editorGlyphSource,
				glyphId,
			)
			if (
				activeLayerCache !== undefined &&
				activeLayerCache.masterId === masterId &&
				Object.is(activeLayerCache.glyph, editorGlyph)
			) {
				return activeLayerCache.value
			}
			const contourIds = font.silo.getState(font.atoms.glyphContourIds, [
				masterId,
				glyphId,
			])
			const advanceWidth = font.silo.getState(font.atoms.advanceWidth, [
				masterId,
				glyphId,
			])
			const bounds = font.silo.getState(font.selectors.layerBounds, [
				masterId,
				glyphId,
			])
			if (contourIds === null || advanceWidth === null || !bounds.ok) {
				return null
			}
			const contours: EditorCanvasContour[] = []
			for (const contourId of contourIds) {
				const pointIds = font.silo.getState(font.atoms.contourPointIds, [
					masterId,
					glyphId,
					contourId,
				])
				const closed = font.silo.getState(font.atoms.contourClosed, [
					masterId,
					glyphId,
					contourId,
				])
				if (pointIds === null || closed === null) return null
				const contour: EditorLayerNode[] = []
				const tangentNodes: EditorLayerNode[] = []
				for (const pointId of pointIds) {
					const node = font.silo.getState(font.selectors.layerNode, [
						masterId,
						glyphId,
						pointId,
					])
					if (!node.ok) return null
					contour.push(node.value)
					const topology = font.silo.getState(font.atoms.point, [
						masterId,
						glyphId,
						pointId,
					])
					const position = font.silo.getState(font.atoms.pointPosition, [
						masterId,
						glyphId,
						pointId,
					])
					if (topology === null || position === null) return null
					const atomKey = [masterId, glyphId, pointId] as const
					const incomingX = font.silo.getState(
						font.atoms.incomingHandleX,
						atomKey,
					)
					const incomingY = font.silo.getState(
						font.atoms.incomingHandleY,
						atomKey,
					)
					const outgoingX = font.silo.getState(
						font.atoms.outgoingHandleX,
						atomKey,
					)
					const outgoingY = font.silo.getState(
						font.atoms.outgoingHandleY,
						atomKey,
					)
					if (
						(incomingX === null) !== (incomingY === null) ||
						(outgoingX === null) !== (outgoingY === null)
					) {
						return null
					}
					tangentNodes.push({
						pointId,
						mode: topology.mode,
						x: position.x,
						y: position.y,
						...(incomingX === null || incomingY === null
							? {}
							: { incoming: { x: incomingX, y: incomingY } }),
						...(outgoingX === null || outgoingY === null
							? {}
							: { outgoing: { x: outgoingX, y: outgoingY } }),
					})
				}
				contours.push(
					Object.freeze({
						id: contourId,
						closed,
						nodes: Object.freeze(contour),
						tangentNodes: Object.freeze(tangentNodes),
					}),
				)
			}
			const { xMin, xMax } = bounds.value
			const outlineWidth = xMax - xMin
			const value = Object.freeze({
				masterId,
				glyphId,
				contours: Object.freeze(contours),
				advanceWidth,
				leftSideBearing: xMin,
				xMin,
				xMax,
				outlineWidth,
				rightSideBearing: advanceWidth - xMax,
			})
			activeLayerCache = Object.freeze({ glyph: editorGlyph, masterId, value })
			return value
		},
	})
	const glyphIndexSelector = font.silo.selector<
		readonly Readonly<{ id: GlyphId; name: string; export: boolean }>[]
	>({
		key: "glyphIndex",
		get: ({ get }) =>
			Object.freeze(
				get(font.atoms.glyphIds).flatMap((glyphId) => {
					const glyph = get(font.atoms.glyph, glyphId)
					return glyph === null
						? []
						: [
								Object.freeze({
									id: glyphId,
									name: glyph.name,
									export: glyph.export,
								}),
							]
				}),
			),
	})
	const faviconPreviewSelector = font.silo.selector<GlyphPreview | null>({
		key: "faviconPreview",
		get: ({ get }) => {
			const glyphId = get(font.atoms.cmapGlyph, 0x61)
			const metrics = get(font.atoms.metrics)
			const defaultMasterId = get(font.atoms.defaultMasterId)
			if (glyphId === null || metrics === null || defaultMasterId === null)
				return null
			const glyph = get(font.selectors.editorGlyphSource, glyphId)
			if (glyph === null) return null
			return createFontFaviconPreview({
				...source,
				metrics,
				defaultMasterId,
				glyphs: [glyph],
				cmap: [{ codePoint: 0x61, glyphId }],
			})
		},
	})
	const loadReconciledSource = (nextSource: EditorFontSource): void => {
		const previousAxisIds = font.silo.getState(font.atoms.axisIds)
		const firstMasterId = nextSource.masters[0]?.id
		if (nextSource.glyphs[0] === undefined || firstMasterId === undefined) {
			throw new TypeError(
				"The editor requires at least one glyph and one master.",
			)
		}
		const masterIds = new Set(nextSource.masters.map((master) => master.id))
		const defaultMasterId = masterIds.has(nextSource.defaultMasterId)
			? nextSource.defaultMasterId
			: firstMasterId
		const currentMasterId = font.silo.getState(activeMasterIdAtom)
		const activeMasterId = masterIds.has(currentMasterId)
			? currentMasterId
			: defaultMasterId
		const currentComparisonMasterId = font.silo.getState(comparisonMasterIdAtom)
		const comparisonMasterId =
			masterIds.has(currentComparisonMasterId) &&
			currentComparisonMasterId !== activeMasterId
				? currentComparisonMasterId
				: (nextSource.masters.find((master) => master.id !== activeMasterId)
						?.id ?? activeMasterId)
		const currentGlyphId = font.silo.getState(selectedGlyphIdAtom)
		const selectedGlyphIsValid = nextSource.glyphs.some(
			(glyph) => glyph.id === currentGlyphId,
		)
		const coWrites = [
			loadCoWrite(
				selectedGlyphIdAtom,
				selectedGlyphIsValid ? currentGlyphId : null,
			),
			loadCoWrite(activeMasterIdAtom, activeMasterId),
			loadCoWrite(comparisonMasterIdAtom, comparisonMasterId),
			loadCoWrite(selectionAtom, Object.freeze([])),
			loadCoWrite(
				editingTextIndexAtom,
				selectedGlyphIsValid ? font.silo.getState(editingTextIndexAtom) : null,
			),
			loadCoWrite(
				activeToolAtom,
				selectedGlyphIsValid ? font.silo.getState(activeToolAtom) : "select",
			),
			loadCoWrite(selectedRuleIdsAtom, Object.freeze([])),
			...previousAxisIds
				.filter((axisId) => !nextSource.axes.some((axis) => axis.id === axisId))
				.map((axisId) =>
					loadCoWrite(
						font.silo.findState(previewCoordinateAtoms, axisId),
						null,
					),
				),
			...nextSource.axes.map((axis) => {
				const current = font.silo.getState(previewCoordinateAtoms, axis.id)
				const value =
					typeof current === "number" && Number.isFinite(current)
						? current
						: axis.default
				return loadCoWrite(
					font.silo.findState(previewCoordinateAtoms, axis.id),
					Math.min(axis.max, Math.max(axis.min, value)),
				)
			}),
		]
		font.actions.load(nextSource, coWrites)
	}

	const setLocation = (location: EditorLocationSource): void => {
		const currentDocument = font.read.editorSource()
		if (currentDocument === null) return
		runSetLocation(
			Object.freeze(
				Object.fromEntries(
					currentDocument.axes.map((axis) => [
						axis.id,
						location[axis.id] ?? axis.default,
					]),
				),
			),
		)
	}
	const selectMaster = (masterId: MasterId): void => {
		const currentDocument = font.read.editorSource()
		if (currentDocument === null) return
		const master = currentDocument.masters.find((item) => item.id === masterId)
		if (master === undefined) return
		const currentComparisonMasterId = font.silo.getState(comparisonMasterIdAtom)
		const comparisonMasterId =
			currentComparisonMasterId === masterId
				? masterId === currentDocument.defaultMasterId
					? (currentDocument.masters.find((item) => item.id !== masterId)?.id ??
						masterId)
					: currentDocument.defaultMasterId
				: currentComparisonMasterId
		const location =
			master.kind === "default"
				? Object.fromEntries(
						currentDocument.axes.map((axis) => [axis.id, axis.default]),
					)
				: master.location
		runSelectMaster({
			masterId,
			comparisonMasterId,
			previewCoordinates: Object.freeze(
				Object.fromEntries(
					currentDocument.axes.map((axis) => [
						axis.id,
						location[axis.id] ?? axis.default,
					]),
				),
			),
		})
	}
	const cycleMaster = (direction: -1 | 1): void => {
		const currentDocument = font.read.editorSource()
		if (currentDocument === null || currentDocument.masters.length < 2) return
		const currentMasterId = font.silo.getState(activeMasterIdAtom)
		const currentIndex = currentDocument.masters.findIndex(
			(master) => master.id === currentMasterId,
		)
		if (currentIndex === -1) return
		const nextIndex =
			(currentIndex + direction + currentDocument.masters.length) %
			currentDocument.masters.length
		const nextMaster = currentDocument.masters[nextIndex]
		if (nextMaster !== undefined) selectMaster(nextMaster.id)
	}
	let restoreTextCanvasFocus: (() => void) | null = null
	let stopBrowserNavigation: (() => void) | null = null
	let workspaceDisposed = false
	const startBrowserNavigation = (): (() => void) => {
		if (workspaceDisposed) return () => {}
		stopBrowserNavigation?.()
		if (
			typeof window === "undefined" ||
			typeof globalThis.document === "undefined"
		) {
			return () => {}
		}
		const syncFromBrowser = (): void => {
			font.silo.setState(pathnameAtom, window.location.pathname)
		}
		const navigateFromClick = (event: MouseEvent): void => {
			if (
				event.defaultPrevented ||
				event.button !== 0 ||
				event.metaKey ||
				event.altKey ||
				event.ctrlKey ||
				event.shiftKey
			) {
				return
			}
			if (!(event.target instanceof Element)) return
			const anchor = event.target.closest(`a`)
			if (!(anchor instanceof HTMLAnchorElement)) return
			if (anchor.target && anchor.target !== `_self`) return
			if (anchor.hasAttribute(`download`)) return
			const url = new URL(anchor.href)
			if (url.origin !== window.location.origin) return
			event.preventDefault()
			const search = url.search || window.location.search
			history.pushState(null, ``, `${url.pathname}${search}${url.hash}`)
			font.silo.setState(pathnameAtom, url.pathname)
		}
		globalThis.document.addEventListener(`click`, navigateFromClick)
		window.addEventListener(`popstate`, syncFromBrowser)
		let active = true
		const stop = (): void => {
			if (!active) return
			active = false
			globalThis.document.removeEventListener(`click`, navigateFromClick)
			window.removeEventListener(`popstate`, syncFromBrowser)
			if (stopBrowserNavigation === stop) stopBrowserNavigation = null
		}
		stopBrowserNavigation = stop
		return stop
	}

	return {
		startBrowserNavigation,
		dispose(): void {
			if (workspaceDisposed) return
			workspaceDisposed = true
			stopBrowserNavigation?.()
			restoreTextCanvasFocus = null
			liveFontCompiler.dispose()
		},
		font,
		liveFont: {
			family: "Create Font Live Preview",
			compilation: liveFontCompiler.state,
			active: liveFontCompiler.active,
			start: liveFontCompiler.start,
			stop: liveFontCompiler.stop,
			retain: liveFontCompiler.retain,
			request: liveFontCompiler.request,
			dispose: liveFontCompiler.dispose,
		},
		document,
		ui: {
			selectedGlyphId: selectedGlyphIdAtom,
			activeGlyphId: activeGlyphIdSelector,
			activeGlyphSource: activeGlyphSourceSelector,
			activeAnchors: activeAnchorsSelector,
			activeGlyphCompatibility: activeGlyphCompatibilitySelector,
			activeMasterId: activeMasterIdAtom,
			comparisonMasterId: comparisonMasterIdAtom,
			selection: selectionAtom,
			previewText: previewTextAtom,
			fontFeaturesEnabled: fontFeaturesEnabledAtom,
			caretIndex: caretIndexAtom,
			textSelectionCollapsed: textSelectionCollapsedAtom,
			textSelectionRange: textSelectionRangeAtom,
			editingTextIndex: editingTextIndexAtom,
			activeTool: activeToolAtom,
			previewCoordinate: previewCoordinateAtoms,
			previewLocation: previewLocationSelector,
			showNodes: showNodesAtom,
			showMeasures: showMeasuresAtom,
			showCurvature: showCurvatureAtom,
			curvatureGain: curvatureGainAtom,
			curvatureOpacity: curvatureOpacityAtom,
			curvatureSide: curvatureSideAtom,
			selectedRuleIds: selectedRuleIdsAtom,
			constrainProportions: constrainProportionsAtom,
			canvasView: canvasViewAtom,
			canvasViewport: canvasViewportAtom,
			visualDebug: visualDebugAtom,
			faceSlant: faceSlantSelector,
			slantComponents: slantComponentsSelector,
			pixelPpem: pixelPpemAtom,
			pixelOffset: pixelOffsetAtom,
			compatibilityGhostOffset: compatibilityGhostOffsetAtom,
			validation: validationAtom,
			pathname: pathnameAtom,
			route: routeSelector,
			routeName: routeNameSelector,
			activeLayer: activeLayerSelector,
			previewRun: previewRunSelector,
			activeKerningPair: activeKerningPairSelector,
			glyphIndex: glyphIndexSelector,
			faviconPreview: faviconPreviewSelector,
		},
		actions: {
			toggleCurvature(): void {
				font.silo.setState(
					showCurvatureAtom,
					!font.silo.getState(showCurvatureAtom),
				)
			},
			registerTextCanvasFocusRestorer(restorer: () => void): () => void {
				restoreTextCanvasFocus = restorer
				return () => {
					if (restoreTextCanvasFocus === restorer) restoreTextCanvasFocus = null
				}
			},
			restoreTextCanvasFocus(): void {
				queueMicrotask(() => restoreTextCanvasFocus?.())
			},
			/**
			 * Sets the active pair's kerning, or removes it with `null`. A pair
			 * with per-master values, or a new pair in a font whose kerning is
			 * per master, changes at the active master only; other pairs have
			 * one value for every master.
			 */
			setActiveKerning(value: number | null): void {
				const pair = font.silo.getState(activeKerningPairSelector)
				if (pair === null || (value === null && !pair.explicit)) return
				const pairs = font.silo.getState(font.atoms.kerning)
				const key = kerningPairKey(pair.sides[0], pair.sides[1])
				const existing = pairs.find(
					(candidate) =>
						kerningPairKey(candidate.left, candidate.right) === key,
				)
				const perMaster =
					existing === undefined
						? pairs.some((candidate) => candidate.values !== undefined)
						: existing.values !== undefined
				font.actions.setKerningPair({
					left: pair.sides[0],
					right: pair.sides[1],
					...(perMaster
						? { masterId: font.silo.getState(activeMasterIdAtom) }
						: {}),
					value,
				})
			},
			setFeatureLayout(featureLayout: EditorFeatureLayout | undefined): void {
				font.silo.setState(
					previewFeatureLayoutAtom,
					featureLayout === undefined
						? null
						: prepareFeatureLayout(featureLayout),
				)
				font.actions.setFeatureLayout(
					featureLayout === undefined
						? null
						: {
								glyphIds: featureLayout.glyphIds as readonly GlyphId[],
								layout: featureLayout.layout,
							},
				)
			},

			toggleFontFeatures(): void {
				font.silo.setState(fontFeaturesEnabledAtom, (enabled) => !enabled)
			},
			toggleConstrainProportions(): void {
				font.silo.setState(constrainProportionsAtom, (enabled) => !enabled)
			},
			toggleVisualDebug(id: VisualDebugToggleId): void {
				font.silo.setState(visualDebugAtom, (state) =>
					toggleVisualDebug(state, id),
				)
			},
			navigate(pathname: Pathname): void {
				if (typeof window !== "undefined") {
					history.pushState(null, ``, `${pathname}${window.location.search}`)
				}
				font.silo.setState(pathnameAtom, pathname)
			},
			selectGlyph(glyphId: GlyphId): void {
				const currentDocument = font.read.editorSource()
				if (!currentDocument?.glyphs.some((glyph) => glyph.id === glyphId))
					return
				runEditorUiTransition({ kind: "select-glyph", glyphId })
			},
			reviewGlyph(glyphId: GlyphId): void {
				const currentDocument = font.read.editorSource()
				if (currentDocument === null) return
				const mapping = currentDocument.cmap.find(
					(entry) => entry.glyphId === glyphId,
				)
				const character =
					mapping === undefined
						? undefined
						: String.fromCodePoint(mapping.codePoint)
				if (typeof window !== "undefined")
					history.pushState(null, ``, `/${window.location.search}`)
				runEditorUiTransition({
					kind: "review-glyph",
					glyphId,
					...(character === undefined ? {} : { character }),
				})
			},
			enterGlyphEdit(textStart: number, glyphId: GlyphId): void {
				const currentDocument = font.read.editorSource()
				if (!currentDocument?.glyphs.some((glyph) => glyph.id === glyphId))
					return
				runEditorUiTransition({ kind: "enter-glyph-edit", glyphId, textStart })
			},
			exitGlyphEdit(): void {
				runEditorUiTransition({ kind: "exit-glyph-edit" })
			},
			selectTool(tool: EditorToolId): void {
				runEditorUiTransition({ kind: "select-tool", tool })
			},
			addGlyphs(names: readonly string[]): readonly GlyphId[] {
				const currentDocument = font.read.editorSource()
				if (currentDocument === null) return []
				const existingNames = new Set(
					currentDocument.glyphs.map((glyph) => glyph.name),
				)
				const existingIds = new Set(
					currentDocument.glyphs.map((glyph) => glyph.id),
				)
				const cmap = [...currentDocument.cmap]
				const mappedCodePoints = new Set(cmap.map((entry) => entry.codePoint))
				const glyphs = [...currentDocument.glyphs]
				const addedIds: GlyphId[] = []
				for (const rawName of names) {
					const name = rawName.trim()
					const id = `glyph:${name}` as GlyphId
					if (
						name.length === 0 ||
						existingNames.has(name) ||
						existingIds.has(id)
					)
						continue
					existingNames.add(name)
					existingIds.add(id)
					glyphs.push({
						id,
						name,
						export: true,
						color: "#d5963f",
						layers: currentDocument.masters.map((master) => ({
							masterId: master.id,
							advanceWidth: currentDocument.metrics.unitsPerEm,
							leftSideBearing: 80,
							contours: [],
						})),
					})
					const characters = Array.from(name)
					const codePoint =
						characters.length === 1 ? name.codePointAt(0) : undefined
					if (codePoint !== undefined && !mappedCodePoints.has(codePoint)) {
						cmap.push({ codePoint, glyphId: id })
						mappedCodePoints.add(codePoint)
					}
					addedIds.push(id)
				}
				if (addedIds.length === 0) return Object.freeze([])
				font.actions.load({ ...currentDocument, glyphs, cmap })
				const selectedId = addedIds.at(-1)
				if (selectedId !== undefined) {
					runEditorUiTransition({
						kind: "select-added-glyph",
						glyphId: selectedId,
					})
				}
				return Object.freeze(addedIds)
			},
			selectMaster,
			selectPreviousMaster(): void {
				cycleMaster(-1)
			},
			selectNextMaster(): void {
				cycleMaster(1)
			},
			selectComparisonMaster(masterId: MasterId): void {
				const currentDocument = font.read.editorSource()
				if (
					currentDocument?.masters.some((master) => master.id === masterId) &&
					masterId !== font.silo.getState(activeMasterIdAtom)
				) {
					font.silo.setState(comparisonMasterIdAtom, masterId)
				}
			},
			selectInstance(instanceId: InstanceId): void {
				const currentDocument = font.read.editorSource()
				const instance = currentDocument?.instances.find(
					(item) => item.id === instanceId,
				)
				if (instance !== undefined) setLocation(instance.coordinates)
			},
			setPreviewCoordinate(axisId: AxisId, value: number): void {
				const axis = font.read
					.editorSource()
					?.axes.find((item) => item.id === axisId)
				if (axis === undefined || !Number.isFinite(value)) return
				font.silo.setState(
					previewCoordinateAtoms,
					axisId,
					Math.min(axis.max, Math.max(axis.min, value)),
				)
			},
			replaceSource(source: EditorFontSource): void {
				loadReconciledSource(source)
			},
		},
	}
}

export type EditorWorkspace = ReturnType<typeof createEditorWorkspace>
